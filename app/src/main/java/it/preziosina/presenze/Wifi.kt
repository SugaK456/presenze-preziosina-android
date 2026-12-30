package it.preziosina.presenze

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Build
import android.os.PowerManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.Inet4Address

/**
 * PROVA. Dentro quando il telefono si collega al Wi-Fi della residenza, fuori quando manca da 10 minuti.
 *
 * Agisce solo quando ci si collega o ci si stacca: in mezzo vale il pulsante toccato dalla persona.
 * La rete si riconosce dai suoi indirizzi interni, senza chiedere la posizione (il nome del Wi-Fi la richiederebbe).
 */
object Wifi {
    const val AZ_RETE = "it.preziosina.presenze.WIFI_RETE"
    const val AZ_CONTROLLO = "it.preziosina.presenze.WIFI_CONTROLLO"
    private const val CANALE = "wifi"
    const val NOTIFICA_ID = 46
    private const val ATTESA_MS = 10L * 60L * 1000L
    private const val GIRO_MS = 15L * 60L * 1000L
    private val TURNO = Any()

    private data class Rete(val gateway: String, val prefisso: Int, val dns: List<String>, val dominio: String) {
        val impronta get() = "$gateway/$prefisso|${dns.joinToString(",")}|$dominio"
        /** Indirizzi da router di casa: la stessa impronta può esistere anche altrove. */
        val comune get() = gateway.startsWith("192.168.") && dominio.length < 4 && dns.all { it == gateway || it in PUBBLICI }
    }
    private val PUBBLICI = setOf("8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1")

    fun attivo(c: Context) = Prefs.sp(c).getBoolean("wifi_attivo", false)
    private fun reti(c: Context): Set<String> = Prefs.sp(c).getStringSet("wifi_reti", emptySet()) ?: emptySet()

    private fun descrivi(lp: LinkProperties): Rete? {
        val gw = lp.routes.firstOrNull { it.isDefaultRoute && it.gateway is Inet4Address }?.gateway?.hostAddress ?: return null
        val pre = lp.linkAddresses.firstOrNull { it.address is Inet4Address }?.prefixLength ?: 0
        return Rete(gw, pre, lp.dnsServers.filterIsInstance<Inet4Address>().mapNotNull { it.hostAddress }.sorted(), lp.domains.orEmpty().trim())
    }

    /** Il Wi-Fi a cui il telefono è collegato adesso, anche se l'accesso dal browser è scaduto. */
    private fun adesso(c: Context): Rete? {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return null
        @Suppress("DEPRECATION")
        for (n in cm.allNetworks) {
            val nc = cm.getNetworkCapabilities(n) ?: continue
            if (!nc.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || nc.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) continue
            cm.getLinkProperties(n)?.let { lp -> descrivi(lp)?.let { return it } }
        }
        return null
    }

    private fun intento(c: Context, azione: String, req: Int, modificabile: Boolean): PendingIntent =
        PendingIntent.getBroadcast(c, req, Intent(c, WifiReceiver::class.java).setAction(azione), PendingIntent.FLAG_UPDATE_CURRENT or
            // è Android ad aggiungere la rete trovata. L'intent è esplicito, verso questa app.
            (if (!modificabile) PendingIntent.FLAG_IMMUTABLE else if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0))

    /** All'apertura, dopo un riavvio, dopo un aggiornamento: poi [controlla] rimette avviso e sveglia. */
    fun avvia(c: Context) {
        if (attivo(c) && Prefs.collegato(c)) return
        togliAttesa(c)
        c.getSystemService(AlarmManager::class.java)?.cancel(intento(c, AZ_CONTROLLO, 121, false))
    }

    private fun togliAttesa(c: Context) {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return
        for (n in 0..1) try { cm.unregisterNetworkCallback(intento(c, AZ_RETE, 130 + n, true)) } catch (_: Exception) { }
    }

    /**
     * Chiede ad Android di avvisare al prossimo Wi-Fi, anche ad app chiusa. Vale per un solo avviso, poi Android la toglie
     * qualche secondo dopo: per questo ogni volta si usa l'altro dei due intenti, che quella pulizia non tocca.
     */
    private fun aspettaWifi(c: Context) {
        val cm = c.getSystemService(ConnectivityManager::class.java) ?: return
        val n = 1 - Prefs.sp(c).getInt("wifi_turno", 0)
        Prefs.sp(c).edit().putInt("wifi_turno", n).apply()
        togliAttesa(c)
        try { cm.registerNetworkCallback(NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), intento(c, AZ_RETE, 130 + n, true)) }
        catch (e: Exception) { scrivi(c, "Errore: ${e.message}") }
    }

    fun setAttivo(c: Context, si: Boolean) {
        Prefs.sp(c).edit().putBoolean("wifi_attivo", si).remove("wifi_dentro").remove("wifi_perso").apply()
        scrivi(c, if (si) "Acceso" else "Spento")
        avvia(c)
        if (si) controlla(c)
    }

    /** "Questa è la rete della residenza". */
    fun impara(c: Context): Boolean {
        val r = adesso(c) ?: return false
        Prefs.sp(c).edit().putStringSet("wifi_reti", reti(c) + r.impronta).apply()
        scrivi(c, "Rete memorizzata")
        if (attivo(c)) controlla(c)
        return true
    }

    fun dimentica(c: Context) {
        Prefs.sp(c).edit().remove("wifi_reti").remove("wifi_dentro").remove("wifi_perso").apply()
        scrivi(c, "Reti dimenticate")
    }

    /** Fuori dal thread principale. */
    fun controlla(c: Context) = synchronized(TURNO) {
        if (!attivo(c) || !Prefs.collegato(c) || reti(c).isEmpty()) return@synchronized
        val sp = Prefs.sp(c); val ora = System.currentTimeMillis()
        val rete = adesso(c)
        val qui = rete != null && rete.impronta in reti(c)
        val era = sp.getBoolean("wifi_dentro", false)
        // la residenza ha appena chiesto "dove sei?": deve rispondere la persona, non il Wi-Fi
        val chiesta = Richiesta.aperta(c)
        if (rete == null) aspettaWifi(c)
        when {
            qui -> {
                sp.edit().remove("wifi_perso").apply()
                if (!era && !chiesta) { sp.edit().putBoolean("wifi_dentro", true).apply(); segna(c, "dentro") }
                sveglia(c, ora + ATTESA_MS)
            }
            era -> {
                val perso = sp.getLong("wifi_perso", 0L)
                val fermo = c.getSystemService(PowerManager::class.java)?.isDeviceIdleMode == true
                when {
                    perso == 0L -> { sp.edit().putLong("wifi_perso", ora).apply(); scrivi(c, "Wi-Fi perso, aspetto 10 minuti"); sveglia(c, ora + ATTESA_MS) }
                    ora - perso < ATTESA_MS - 5000 -> sveglia(c, perso + ATTESA_MS)
                    // telefono immobile da tempo: più facile che il Wi-Fi dorma che la persona sia uscita
                    fermo || chiesta -> sveglia(c, ora + ATTESA_MS)
                    else -> { sp.edit().putBoolean("wifi_dentro", false).remove("wifi_perso").apply(); segna(c, "fuori"); sveglia(c, ora + GIRO_MS) }
                }
            }
            // lontano dalla residenza: su un altro Wi-Fi Android non avvisa del cambio di rete, quindi si riguarda ogni tanto
            else -> sveglia(c, ora + GIRO_MS)
        }
    }

    private fun sveglia(c: Context, quando: Long) {
        c.getSystemService(AlarmManager::class.java)?.let { Promemoria.sveglia(it, quando, intento(c, AZ_CONTROLLO, 121, false)) }
    }

    private fun segna(c: Context, stato: String) {
        val motivo = if (stato == "dentro") "Collegato al Wi-Fi" else "Senza Wi-Fi da 10 minuti"
        if (Prefs.stato(c) == stato && Prefs.esito(c) != "codice") return scrivi(c, "$motivo: eri già $stato")
        scrivi(c, "$motivo: segnato $stato")
        Azioni.inviaOraOInCoda(c, stato, messaggi = false)
        avvisa(c, stato)
    }

    private fun avvisa(c: Context, stato: String) {
        fun t(it: String, en: String) = Prefs.t(c, it, en)
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        nm.createNotificationChannel(NotificationChannel(CANALE, t("Wi-Fi automatico", "Automatic Wi-Fi"), NotificationManager.IMPORTANCE_LOW))
        val altro = if (stato == "dentro") "fuori" else "dentro"
        val cambia = PendingIntent.getBroadcast(c, 122, Intent(c, PromemoriaReceiver::class.java).setAction(Promemoria.AZ_CAMBIA).putExtra("stato", altro),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val apri = PendingIntent.getActivity(c, 123, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val b = Notification.Builder(c, CANALE).setSmallIcon(R.drawable.ic_notifica).setColor(0xFF1C6E52.toInt()).setAutoCancel(true).setContentIntent(apri)
            .setContentTitle(if (stato == "dentro") t("Ti ho segnato dentro", "Marked as in") else t("Ti ho segnato fuori", "Marked as out"))
            .setContentText(if (stato == "dentro") t("Sei collegato al Wi-Fi della residenza.", "You are on the residence Wi-Fi.") else t("Se sei ancora dentro, segnalo qui.", "If you are still in, tell us here."))
            .addAction(Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_notifica), if (altro == "dentro") t("Sono dentro", "I'm in") else t("Sono fuori", "I'm out"), cambia).build())
        try { nm.notify(NOTIFICA_ID, b.build()) } catch (_: SecurityException) { }
    }

    fun togliAvviso(c: Context) { c.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICA_ID) }

    /** Diario della prova: resta solo su questo telefono, ultime 40 righe. */
    private fun scrivi(c: Context, testo: String) = synchronized(TURNO) {
        val v = diario(c); val n = JSONArray().put(JSONObject().put("ora", System.currentTimeMillis()).put("t", testo))
        for (i in 0 until minOf(v.length(), 39)) n.put(v.get(i))
        Prefs.sp(c).edit().putString("wifi_diario", n.toString()).apply()
    }
    private fun diario(c: Context) = try { JSONArray(Prefs.sp(c).getString("wifi_diario", "[]")) } catch (_: Exception) { JSONArray() }

    fun stato(c: Context): JSONObject {
        val r = adesso(c)
        return JSONObject().put("attivo", attivo(c)).put("reti", reti(c).size)
            .put("ora", if (r == null) "no" else if (r.impronta in reti(c)) "casa" else "altro")
            .put("comune", r?.comune == true).put("dati", r?.impronta ?: "").put("diario", diario(c))
    }
}

class WifiReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val pr = goAsync()
        Thread {
            try {
                if (i.action == Wifi.AZ_RETE) Thread.sleep(3000)   // il tempo di ricevere gli indirizzi dalla rete
                Wifi.controlla(c.applicationContext)
            } catch (_: Exception) { } finally { pr.finish() }
        }.start()
    }
}
