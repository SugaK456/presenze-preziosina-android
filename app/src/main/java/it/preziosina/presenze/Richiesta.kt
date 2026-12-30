package it.preziosina.presenze

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant

/**
 * Lo staff chiede a tutti "dove sei?": notifica con risposta in un tocco e, per mezz'ora, tessera gialla.
 * A differenza dei promemoria, anche "Sì, sono dentro" viene inviato: lo staff deve vedere chi ha risposto.
 */
object Richiesta {
    const val CANALE = "richieste"
    const val DURATA_MS = 30L * 60L * 1000L

    fun aperta(c: Context): Boolean = Prefs.sp(c).getBoolean("richiesta_aperta", false) && Promemoria.inCorso(c)

    fun creaCanale(c: Context) {
        val ch = NotificationChannel(CANALE, Prefs.t(c, "Richieste della residenza", "Requests from the residence"), NotificationManager.IMPORTANCE_HIGH)
        ch.description = Prefs.t(c, "Quando la residenza ha bisogno di sapere dove sei", "When the residence needs to know where you are")
        c.getSystemService(NotificationManager::class.java)?.createNotificationChannel(ch)
    }

    /** quando = ora del server, identifica la richiesta. La stessa può tornare per chi non ha ancora risposto. */
    @Synchronized
    fun arriva(c: Context, quando: Long, conNotifica: Boolean) {
        if (!Prefs.collegato(c) || quando <= 0L) return
        val vista = Prefs.sp(c).getLong("richiesta_vista", 0L)
        if (quando < vista || (quando == vista && !aperta(c))) return   // vecchia, oppure già risposta
        if (quando == vista && !conNotifica) return
        Prefs.sp(c).edit().putLong("richiesta_vista", quando).apply()
        Promemoria.accendi(c, DURATA_MS, richiesta = true)
        if (conNotifica) Promemoria.mostraNotifica(c)
    }

    /** "Sì, è giusto": manda di nuovo lo stato attuale. Fuori dal thread principale. */
    fun conferma(c: Context, messaggi: Boolean = true) {
        Azioni.inviaOraOInCoda(c, Prefs.stato(c) ?: return, messaggi)
    }

    internal fun leggi(indirizzo: String): String? {
        val con = URL(indirizzo).openConnection() as HttpURLConnection
        con.connectTimeout = 8000
        con.readTimeout = 8000
        return try {
            if (con.responseCode != 200) null else con.inputStream.bufferedReader().use { it.readText().take(20_000) }
        } finally { con.disconnect() }
    }

    /** Aprendo l'app: c'è una richiesta recente a cui non ho risposto? */
    @Throws(IOException::class)
    fun controlla(c: Context) {
        if (!Prefs.collegato(c)) return
        val q = Prefs.chiave(c)?.let { "?key=" + URLEncoder.encode(it, "UTF-8") } ?: ""
        val testo = leggi("${Rete.FIRESTORE}/v1/projects/${Prefs.progetto(c)}/databases/(default)/documents/richieste/ultima$q") ?: return
        val quando = try {
            Instant.parse(JSONObject(testo).getJSONObject("fields").getJSONObject("quando").getString("timestampValue")).toEpochMilli()
        } catch (_: Exception) { return }
        if (System.currentTimeMillis() - quando < DURATA_MS && Prefs.ora(c) < quando) arriva(c, quando, conNotifica = false)
    }

    @Throws(IOException::class)
    fun leggiConfigurazione(c: Context): String? = leggi(c.getString(R.string.url_web) + "notifiche.js")
}

/** Collegamento a Firebase Cloud Messaging. L'ID dell'app arriva da notifiche.js del sito: finché manca, resta spento. */
object Notifiche {
    private const val ARGOMENTO = "residenti"
    private val ID = Regex("appAndroid\\s*:\\s*['\"](1:\\d{6,20}:android:[0-9a-f]{10,40})['\"]")
    private fun sp(c: Context) = c.getSharedPreferences("notifiche", Context.MODE_PRIVATE)

    /** Va richiamata a ogni avvio del processo, anche quando lo sveglia una notifica. */
    fun avvia(c: Context) {
        if (!Prefs.collegato(c)) return
        val id = sp(c).getString("app", null) ?: return motivo(c, "sito")
        val chiave = Prefs.chiave(c) ?: return motivo(c, "link")
        val progetto = Prefs.progetto(c) ?: return motivo(c, "link")
        try {
            synchronized(this) {
                if (FirebaseApp.getApps(c).isEmpty()) FirebaseApp.initializeApp(c.applicationContext, FirebaseOptions.Builder()
                    .setApplicationId(id).setApiKey(chiave).setProjectId(progetto).setGcmSenderId(id.split(":")[1]).build())
            }
            if (sp(c).getString("iscritta", null) != id)
                FirebaseMessaging.getInstance().subscribeToTopic(ARGOMENTO)
                    .addOnSuccessListener { sp(c).edit().putString("iscritta", id).apply() }
            // il codice del telefono va accanto al proprio pulsante: serve per la domanda a una sola persona e per le chiamate
            FirebaseMessaging.getInstance().token.addOnSuccessListener { mandaToken(c, it) }
                .addOnFailureListener { motivo(c, "google " + (it.message ?: it.javaClass.simpleName).take(160)) }
        } catch (e: Exception) { motivo(c, "google " + (e.message ?: e.javaClass.simpleName).take(160)) }   // per esempio un telefono senza servizi Google
    }

    private fun motivo(c: Context, m: String) { sp(c).edit().putString("motivo", m).apply() }

    /** Vuoto: questo telefono è pronto per domande e chiamate. Altrimenti il motivo, che si legge nel Profilo. */
    fun diagnosi(c: Context): String = sp(c).getString("motivo", null) ?: if (sp(c).getString("token", null) != null) "" else "attesa"

    /** Rifà tutto da capo. Fuori dal thread principale. */
    fun riprova(c: Context) {
        sp(c).edit().remove("token").remove("iscritta").putString("motivo", "attesa").apply()
        try { scarica(c) } catch (_: Exception) { motivo(c, "rete") }
    }

    /** Il microfono si chiede solo a chi non ha dato il numero. Finché non si sa, non si chiede. */
    fun serveMicrofono(c: Context): Boolean = attive(c) && sp(c).getBoolean("senzaNumero", false)

    /** Legge se la persona ha dato il numero e dice allo staff se notifiche e microfono sono consentiti (due sì/no). Fuori dal thread principale. */
    fun permessi(c: Context) {
        val codice = Prefs.codice(c) ?: return
        val progetto = Prefs.progetto(c) ?: return
        val q = Prefs.chiave(c)?.let { "?key=" + URLEncoder.encode(it, "UTF-8") } ?: ""
        val prima = Prefs.ora(c)
        Richiesta.leggi("${Rete.FIRESTORE}/v1/projects/$progetto/databases/(default)/documents/pulsanti/$codice$q")?.let {
            val campi = JSONObject(it).optJSONObject("fields")
            val stato = campi?.optJSONObject("stato")?.optString("stringValue")
            val quando = try { Instant.parse(campi?.optJSONObject("aggiornato")?.optString("timestampValue")).toEpochMilli() } catch (_: Exception) { 0L }
            // vale solo se nel frattempo su questo telefono non è stato toccato niente e non c'è niente in attesa di partire
            synchronized(Azioni.TURNO) {
                if ((stato == "dentro" || stato == "fuori") && quando > 0L && stato != Prefs.stato(c) && Prefs.esito(c) == "ok" && Prefs.ora(c) == prima && Prefs.codice(c) == codice) {
                    Prefs.daDirezione(c, stato, quando)
                    PresenzeWidget.aggiornaTutti(c)
                }
            }
            val campo = campi?.optJSONObject("conNumero")
            if (campo != null) sp(c).edit().putBoolean("senzaNumero", !campo.optBoolean("booleanValue", true)).apply()
        }
        if (!attive(c)) return
        val n = c.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() ?: true
        val m = c.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == android.content.pm.PackageManager.PERMISSION_GRANTED
        val segno = "$codice|$n|$m"
        if (sp(c).getString("permessi", null) == segno) return
        val r = Rete.scrivi(progetto, Prefs.chiave(c), "pulsanti/$codice", JSONObject()
            .put("notifiche", JSONObject().put("booleanValue", n)).put("microfono", JSONObject().put("booleanValue", m)), listOf("notifiche", "microfono"))
        if (r in 200..299) sp(c).edit().putString("permessi", segno).apply()
    }

    /** Le notifiche sono configurate: ha senso chiedere il microfono per le chiamate */
    fun attive(c: Context): Boolean = sp(c).getString("app", null) != null

    fun mandaToken(c: Context, token: String) {
        val codice = Prefs.codice(c) ?: return
        val progetto = Prefs.progetto(c) ?: return
        val segno = "$codice|$token"
        if (sp(c).getString("token", null) == segno) return motivo(c, "")
        Thread {
            try {
                val r = Rete.scrivi(progetto, Prefs.chiave(c), "pulsanti/$codice", JSONObject().put("token", JSONObject().put("stringValue", token)), listOf("token"))
                if (r in 200..299) sp(c).edit().putString("token", segno).putString("motivo", "").apply() else motivo(c, "dati $r")
            } catch (_: Exception) { motivo(c, "rete") }   // si riprova alla prossima apertura
        }.start()
    }

    fun spegni(c: Context) {
        if (sp(c).getString("token", null) != null) { mandaToken(c, ""); sp(c).edit().remove("token").apply() }
        try { if (FirebaseApp.getApps(c).isNotEmpty()) FirebaseMessaging.getInstance().unsubscribeFromTopic(ARGOMENTO) } catch (_: Exception) { }
        sp(c).edit().remove("iscritta").remove("motivo").remove("permessi").remove("senzaNumero").apply()
    }

    /** Legge notifiche.js dal sito. Fuori dal thread principale. */
    @Throws(IOException::class)
    fun scarica(c: Context) {
        val id = ID.find(Richiesta.leggiConfigurazione(c) ?: return)?.groupValues?.get(1) ?: return motivo(c, "sito")
        if (id != sp(c).getString("app", null)) sp(c).edit().putString("app", id).apply()
        avvia(c)
    }

    /** Codice del telefono cambiato: l'iscrizione va rifatta. */
    fun rinnova(c: Context) {
        sp(c).edit().remove("iscritta").apply()
        avvia(c)
    }
}

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        Notifiche.avvia(this)
    }
}

class RicezioneNotifiche : FirebaseMessagingService() {
    override fun onMessageReceived(m: RemoteMessage) {
        when (m.data["tipo"]) {
            "dove" -> Richiesta.arriva(this, m.data["quando"]?.toLongOrNull() ?: return, conNotifica = true)
            "chiama" -> Chiamata.arriva(this, m.data["id"] ?: return, m.data["nome"].orEmpty())
            "fine" -> { val id = m.data["id"] ?: return; Chiamata.persa(this, id); ChiamataActivity.chiudi(id) }
        }
    }

    override fun onNewToken(token: String) = Notifiche.rinnova(this)
}
