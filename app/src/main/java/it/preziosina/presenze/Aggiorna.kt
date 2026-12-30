package it.preziosina.presenze

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.os.PowerManager
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/**
 * Aggiornamenti dalle Release di GitHub, senza Play Store.
 *
 * Android installa senza chiedere conferma solo se (Android 12+) la versione presente è stata installata
 * dall'app stessa. Per questo la prima volta serve un tocco; da lì in poi va da sola.
 * Android accetta soltanto APK firmati con la stessa chiave: un file diverso viene rifiutato.
 */
object Aggiorna {
    private const val PAGINA = "https://github.com/SugaK456/presenze-preziosina-android/releases"
    private const val LAVORO = "aggiornamenti"
    private const val CANALE = "aggiornamenti"
    private const val NOTIFICA_ID = 43
    const val AZ_APRI = "it.preziosina.presenze.AGGIORNA"
    const val AZ_ESITO = "it.preziosina.presenze.ESITO_INSTALLAZIONE"
    private val TURNO = Any()

    fun installata(c: Context): Int = c.packageManager.getPackageInfo(c.packageName, 0).longVersionCode.toInt()
    fun nome(c: Context): String = c.packageManager.getPackageInfo(c.packageName, 0).versionName ?: ""

    /** L'ultima versione vista online è più nuova di questa? */
    fun disponibile(c: Context): Boolean = Prefs.sp(c).getInt("agg_versione", 0) > installata(c)

    fun permesso(c: Context): Boolean = c.packageManager.canRequestPackageInstalls()

    /** Questo Android può aggiornare senza conferma? */
    fun possibile(): Boolean = Build.VERSION.SDK_INT >= 31

    /** Tutto pronto per aggiornarsi da sola */
    fun automatica(c: Context): Boolean = possibile() && permesso(c) && try {
        c.packageManager.getInstallSourceInfo(c.packageName).installingPackageName == c.packageName
    } catch (_: Exception) { false }

    /** "" | "scarico" | "errore" */
    fun fase(c: Context): String = Prefs.sp(c).getString("agg_fase", "") ?: ""
    fun setFase(c: Context, f: String) = Prefs.sp(c).edit().putString("agg_fase", f).apply()

    /** Controllo due volte al giorno, con qualsiasi rete (l'APK pesa circa 3 MB). */
    fun programma(c: Context) {
        val r = PeriodicWorkRequestBuilder<AggiornaWorker>(12, TimeUnit.HOURS)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .setBackoffCriteria(BackoffPolicy.LINEAR, 20, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(LAVORO, ExistingPeriodicWorkPolicy.KEEP, r)
    }

    private fun apri(url: String, segui: Boolean) = (URL(url).openConnection() as HttpURLConnection).apply {
        connectTimeout = 15_000
        readTimeout = 30_000
        instanceFollowRedirects = segui
    }

    /** Numero dell'ultima versione pubblicata: si legge dall'indirizzo a cui rimanda /releases/latest. */
    @Throws(IOException::class)
    fun cerca(c: Context): Int {
        val con = apri("$PAGINA/latest", segui = false)
        val dove = try { con.responseCode; con.getHeaderField("Location") } finally { con.disconnect() }
        val n = Regex("/tag/v1\\.0\\.(\\d{1,8})$").find(dove.orEmpty())?.groupValues?.get(1)?.toInt()
            ?: throw IOException("versione non trovata")
        Prefs.sp(c).edit().putInt("agg_versione", n).apply()
        return n
    }

    @Throws(IOException::class)
    private fun scarica(c: Context, n: Int): File {
        val cartella = File(c.cacheDir, "agg").apply { deleteRecursively(); mkdirs() }
        val f = File(cartella, "presenze-$n.apk")
        val con = apri("$PAGINA/download/v1.0.$n/presenze-preziosina.apk", segui = true)
        try {
            if (con.responseCode != 200) throw IOException("HTTP ${con.responseCode}")
            con.inputStream.use { da -> f.outputStream().use { da.copyTo(it) } }
        } finally { con.disconnect() }
        val info = c.packageManager.getPackageArchiveInfo(f.path, 0)
        if (info?.packageName != c.packageName || info.longVersionCode != n.toLong()) throw IOException("file non valido")
        return f
    }

    @Throws(IOException::class)
    private fun installa(c: Context, f: File) {
        val pi = c.packageManager.packageInstaller
        pi.mySessions.forEach { try { pi.abandonSession(it.sessionId) } catch (_: Exception) { } }
        val p = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        p.setAppPackageName(c.packageName)
        p.setSize(f.length())
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
        val id = pi.createSession(p)
        pi.openSession(id).use { s ->
            s.openWrite("presenze.apk", 0, f.length()).use { out -> f.inputStream().use { it.copyTo(out) }; s.fsync(out) }
            // modificabile: è Android ad aggiungere l'esito. L'intent è esplicito, verso questa app.
            val mut = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            val esito = Intent(c, AggiornaReceiver::class.java).setAction(AZ_ESITO)
            s.commit(PendingIntent.getBroadcast(c, id, esito, PendingIntent.FLAG_UPDATE_CURRENT or mut).intentSender)
        }
    }

    /**
     * Scarica e installa. Con [ancheUguale] reinstalla anche la stessa versione: serve ad attivare gli
     * aggiornamenti automatici, perché da quel momento è l'app stessa ad averla installata.
     */
    @Throws(IOException::class)
    fun esegui(c: Context, ancheUguale: Boolean) = synchronized(TURNO) {
        val n = cerca(c)
        if (n > installata(c) || (ancheUguale && n == installata(c))) installa(c, scarica(c, n))
    }

    /** Momento tranquillo: schermo spento, nessun invio in sospeso, lontano dai promemoria. */
    fun momentoBuono(c: Context): Boolean {
        val acceso = c.getSystemService(PowerManager::class.java)?.isInteractive ?: true
        val invio = Prefs.esito(c) == "invio" || Prefs.esito(c) == "coda"
        val vicino = Promemoria.inCorso(c) || Promemoria.prossimo() - System.currentTimeMillis() < 5 * 60_000L
        return !acceso && !invio && !vicino && !MainActivity.visibile
    }

    /** Quando serve un tocco: una sola notifica per versione. */
    fun avvisa(c: Context) {
        val n = Prefs.sp(c).getInt("agg_versione", 0)
        if (n <= installata(c) || Prefs.sp(c).getInt("agg_avvisata", 0) == n) return
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CANALE, Prefs.t(c, "Aggiornamenti", "Updates"), NotificationManager.IMPORTANCE_DEFAULT))
        val i = Intent(c, MainActivity::class.java).setAction(AZ_APRI).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val b = Notification.Builder(c, CANALE)
            .setSmallIcon(R.drawable.ic_notifica)
            .setColor(0xFF1C6E52.toInt())
            .setContentTitle(Prefs.t(c, "C'è una versione nuova", "A new version is available"))
            .setContentText(Prefs.t(c, "Tocca per aggiornare Presenze.", "Tap to update Presenze."))
            .setContentIntent(PendingIntent.getActivity(c, 106, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            .setAutoCancel(true)
        try {
            nm.notify(NOTIFICA_ID, b.build())
            Prefs.sp(c).edit().putInt("agg_avvisata", n).apply()
        } catch (_: SecurityException) { /* senza notifiche resta l'avviso dentro l'app */ }
    }

    fun togliAvviso(c: Context) { c.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICA_ID) }

    /** Dopo un aggiornamento riuscito */
    fun fatto(c: Context) {
        setFase(c, "")
        togliAvviso(c)
        File(c.cacheDir, "agg").deleteRecursively()
    }
}

class AggiornaWorker(c: Context, p: WorkerParameters) : CoroutineWorker(c, p) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val c = applicationContext
        try { Wifi.avvia(c); Wifi.controlla(c) } catch (_: Exception) { }
        try { Notifiche.scarica(c); Notifiche.permessi(c) } catch (_: Exception) { /* al prossimo giro */ }
        try {
            Aggiorna.cerca(c)
            when {
                !Aggiorna.disponibile(c) -> Result.success()
                !Aggiorna.automatica(c) -> { Aggiorna.avvisa(c); Result.success() }
                !Aggiorna.momentoBuono(c) -> Result.retry()
                else -> { Aggiorna.esegui(c, ancheUguale = false); Result.success() }
            }
        } catch (_: IOException) { Result.retry() }
    }
}

/** Risposta di Android all'installazione. */
class AggiornaReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action != Aggiorna.AZ_ESITO) return
        when (i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val conferma = i.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                Aggiorna.setFase(c, "")
                if (MainActivity.visibile && conferma != null) c.startActivity(conferma.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                else Aggiorna.avvisa(c)
            }
            PackageInstaller.STATUS_SUCCESS -> Aggiorna.fatto(c)
            PackageInstaller.STATUS_FAILURE_ABORTED -> Aggiorna.setFase(c, "")   // annullato dalla persona
            else -> Aggiorna.setFase(c, "errore")
        }
    }
}
