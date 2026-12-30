package it.preziosina.presenze

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.widget.Toast
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

/** Richiesta a Firestore: cambia SOLO lo stato del proprio pulsante (pulsanti/{codice}). */
object Rete {
    const val FIRESTORE = "https://firestore.googleapis.com"

    /** Aggiorna solo i campi indicati di un documento che esiste già. */
    @Throws(IOException::class)
    fun scrivi(progetto: String, chiave: String?, documento: String, campi: org.json.JSONObject, maschera: List<String>): Int {
        val q = if (chiave.isNullOrBlank()) "" else "?key=" + URLEncoder.encode(chiave, "UTF-8")
        val base = "projects/$progetto/databases/(default)/documents"
        val scrittura = org.json.JSONObject()
            .put("update", org.json.JSONObject().put("name", "$base/$documento").put("fields", campi))
            .put("updateMask", org.json.JSONObject().put("fieldPaths", org.json.JSONArray(maschera)))
            .put("currentDocument", org.json.JSONObject().put("exists", true))
        val con = URL("$FIRESTORE/v1/$base:commit$q").openConnection() as HttpURLConnection
        try {
            con.requestMethod = "POST"
            con.connectTimeout = 8000
            con.readTimeout = 8000
            con.doOutput = true
            con.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            con.outputStream.use { it.write(org.json.JSONObject().put("writes", org.json.JSONArray().put(scrittura)).toString().toByteArray(Charsets.UTF_8)) }
            return con.responseCode
        } finally { con.disconnect() }
    }

    @Throws(IOException::class)
    fun invia(progetto: String, chiave: String?, codice: String, stato: String): Int {
        val q = if (chiave.isNullOrBlank()) "" else "?key=" + URLEncoder.encode(chiave, "UTF-8")
        val url = URL("$FIRESTORE/v1/projects/$progetto/databases/(default)/documents:commit$q")
        val nome = "projects/$progetto/databases/(default)/documents/pulsanti/$codice"
        val body = "{\"writes\":[{" +
            "\"update\":{\"name\":\"$nome\",\"fields\":{\"stato\":{\"stringValue\":\"$stato\"}}}," +
            "\"updateMask\":{\"fieldPaths\":[\"stato\"]}," +
            "\"updateTransforms\":[{\"fieldPath\":\"aggiornato\",\"setToServerValue\":\"REQUEST_TIME\"}]," +
            "\"currentDocument\":{\"exists\":true}" +
            "}]}"
        val con = url.openConnection() as HttpURLConnection
        try {
            con.requestMethod = "POST"
            con.connectTimeout = 8000
            con.readTimeout = 8000
            con.doOutput = true
            con.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            con.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
            val code = con.responseCode
            try { (if (code < 400) con.inputStream else con.errorStream)?.close() } catch (_: IOException) {}
            return code
        } finally {
            con.disconnect()
        }
    }
}

object Azioni {
    private const val LAVORO = "invio-stato"
    val TURNO = Any()
    private val numero = java.util.concurrent.atomic.AtomicInteger()

    /**
     * Prova a inviare subito. Se manca la rete, mette l'invio in coda (WorkManager)
     * e lo spedisce appena il telefono torna online. Va chiamata FUORI dal thread principale.
     */
    fun inviaOraOInCoda(c: Context, stato: String, messaggi: Boolean = true) {
        val ctx = c.applicationContext
        val codice = Prefs.codice(ctx) ?: return
        val progetto = Prefs.progetto(ctx) ?: return
        val mio = numero.incrementAndGet()
        Wifi.togliAvviso(ctx)
        Promemoria.chiudi(ctx)   // premere un pulsante = stato controllato: la tessera torna del suo colore
        Prefs.setUltimo(ctx, stato, "invio")
        PresenzeWidget.aggiornaTutti(ctx)
        // Un invio alla volta e in ordine: con due tocchi ravvicinati deve restare l'ultimo.
        synchronized(TURNO) {
            if (mio != numero.get()) return
            try {
                val code = Rete.invia(progetto, Prefs.chiave(ctx), codice, stato)
                if (mio != numero.get()) return   // nel frattempo è stato toccato altro: ci pensa quell'invio
                gestisciRisposta(ctx, stato, code, messaggi)
                if (code >= 500 || code == 429) accoda(ctx, stato) else WorkManager.getInstance(ctx).cancelUniqueWork(LAVORO)
            } catch (e: IOException) {
                if (mio != numero.get()) return
                Prefs.setUltimo(ctx, stato, "coda")
                PresenzeWidget.aggiornaTutti(ctx)
                accoda(ctx, stato)
                if (messaggi) avviso(ctx, Prefs.t(ctx, "Senza rete: lo invio appena torna", "Offline: it will be sent once you reconnect"))
            }
        }
    }

    /** @return true se l'invio è riuscito */
    fun gestisciRisposta(ctx: Context, stato: String, code: Int, mostraMessaggi: Boolean): Boolean {
        return when {
            code in 200..299 -> {
                Prefs.setUltimo(ctx, stato, "ok")
                PresenzeWidget.aggiornaTutti(ctx)
                if (mostraMessaggi) avviso(ctx, if (stato == "fuori") Prefs.t(ctx, "Registrato: sei fuori", "Saved: you are out") else Prefs.t(ctx, "Registrato: sei dentro", "Saved: you are in"))
                true
            }
            code == 400 || code == 403 || code == 404 || code == 412 -> {
                // codice rigenerato/eliminato o residente rimosso dall'elenco
                Prefs.setUltimo(ctx, stato, "codice")
                PresenzeWidget.aggiornaTutti(ctx)
                if (mostraMessaggi) avviso(ctx, Prefs.t(ctx, "Codice non valido: ricollega l'app", "Code not valid: link the app again"))
                false
            }
            else -> {
                Prefs.setUltimo(ctx, stato, "coda")
                PresenzeWidget.aggiornaTutti(ctx)
                false
            }
        }
    }

    fun accoda(c: Context, stato: String) {
        val req = OneTimeWorkRequestBuilder<InvioWorker>()
            .setInputData(workDataOf("stato" to stato))
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS)
            .build()
        // REPLACE: conta solo l'ultimo pulsante premuto
        WorkManager.getInstance(c).enqueueUniqueWork(LAVORO, ExistingWorkPolicy.REPLACE, req)
    }

    fun avviso(c: Context, testo: String) {
        Handler(Looper.getMainLooper()).post { Toast.makeText(c, testo, Toast.LENGTH_SHORT).show() }
    }
}

/** Invio rimandato: parte quando torna la connessione. */
class InvioWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val c = applicationContext
        val stato = inputData.getString("stato") ?: return Result.failure()
        val codice = Prefs.codice(c) ?: return Result.failure()
        val progetto = Prefs.progetto(c) ?: return Result.failure()
        return try {
            withContext(Dispatchers.IO) { synchronized(Azioni.TURNO) {
            // vale solo se è ancora l'ultimo stato scelto e non è già partito
            if (Prefs.stato(c) != stato || Prefs.esito(c) == "ok") return@synchronized Result.success()
            val code = Rete.invia(progetto, Prefs.chiave(c), codice, stato)
            if (Prefs.stato(c) != stato) return@synchronized Result.success()
            when {
                Azioni.gestisciRisposta(c, stato, code, mostraMessaggi = false) -> Result.success()
                code >= 500 || code == 429 -> Result.retry()
                else -> Result.failure()
            }
            } }
        } catch (e: IOException) {
            Result.retry()
        }
    }
}
