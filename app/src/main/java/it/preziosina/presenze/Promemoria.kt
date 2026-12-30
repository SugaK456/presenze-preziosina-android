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
import android.os.Build
import java.util.Calendar

/**
 * Promemoria agli orari stabiliti: notifica "Sei ancora DENTRO/FUORI?"
 * e, per un'ora, la tessera sul widget diventa gialla e chiede di controllare lo stato.
 */
object Promemoria {
    /** Orari (ora, minuti). Per cambiarli basta modificare questa lista. */
    val ORARI = listOf(9 to 0, 13 to 0, 18 to 30, 22 to 0)
    const val DURATA_MS = 60L * 60L * 1000L

    const val CANALE = "promemoria"
    const val NOTIFICA_ID = 42

    const val AZ_SCATTA = "it.preziosina.presenze.PROMEMORIA"
    const val AZ_FINE = "it.preziosina.presenze.FINE_PROMEMORIA"
    const val AZ_CONFERMA = "it.preziosina.presenze.CONFERMA"
    const val AZ_CAMBIA = "it.preziosina.presenze.CAMBIA"

    fun attivi(c: Context): Boolean = Prefs.sp(c).getBoolean("promemoria", true)

    fun setAttivi(c: Context, attivi: Boolean) {
        Prefs.sp(c).edit().putBoolean("promemoria", attivi).apply()
        if (attivi) programma(c) else { annulla(c); chiudi(c) }
    }

    /** true durante l'ora successiva a un promemoria */
    fun inCorso(c: Context): Boolean = System.currentTimeMillis() < Prefs.sp(c).getLong("promemoria_fino", 0L)

    /** Prossimo orario della lista (oggi o domani). */
    fun prossimo(adesso: Long = System.currentTimeMillis()): Long {
        var migliore = Long.MAX_VALUE
        for ((h, m) in ORARI) {
            val cal = Calendar.getInstance().apply {
                timeInMillis = adesso
                set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, m)
                set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
            }
            if (cal.timeInMillis <= adesso + 1_000L) cal.add(Calendar.DAY_OF_YEAR, 1)
            if (cal.timeInMillis < migliore) migliore = cal.timeInMillis
        }
        return migliore
    }

    private fun intento(c: Context, azione: String, req: Int, stato: String? = null): PendingIntent {
        val i = Intent(c, PromemoriaReceiver::class.java).setAction(azione)
        if (stato != null) i.putExtra("stato", stato)
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    /** Sveglia puntuale; se il telefono non la concede, una normale (può arrivare in ritardo). */
    internal fun sveglia(am: AlarmManager, quando: Long, pi: PendingIntent) {
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, pi)
                return
            }
        } catch (_: SecurityException) { }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, quando, pi)
    }

    /** Programma il prossimo promemoria. */
    fun programma(c: Context) {
        val am = c.getSystemService(AlarmManager::class.java) ?: return
        val pi = intento(c, AZ_SCATTA, 100)
        if (!attivi(c) || !Prefs.collegato(c)) { am.cancel(pi); return }
        sveglia(am, prossimo(), pi)
    }

    fun annulla(c: Context) {
        c.getSystemService(AlarmManager::class.java)?.cancel(intento(c, AZ_SCATTA, 100))
    }

    /** Arriva l'orario: notifica + tessera gialla per un'ora. */
    fun scatta(c: Context) {
        programma(c)   // prima di tutto il prossimo
        if (!attivi(c) || !Prefs.collegato(c)) return
        if (Richiesta.aperta(c)) return   // la residenza lo sta già chiedendo
        accendi(c, DURATA_MS)
        mostraNotifica(c)
    }

    /** Tessera gialla per un po', poi torna del suo colore. */
    fun accendi(c: Context, durata: Long, richiesta: Boolean = false) {
        val fino = System.currentTimeMillis() + durata
        Prefs.sp(c).edit().putLong("promemoria_fino", fino).putBoolean("richiesta_aperta", richiesta).apply()
        c.getSystemService(AlarmManager::class.java)
            ?.let { sveglia(it, fino + 1000L, intento(c, AZ_FINE, 101)) }
        PresenzeWidget.aggiornaTutti(c)
    }

    /** Fine anticipata: l'utente ha confermato o ha premuto un pulsante. */
    fun chiudi(c: Context) {
        val eraInCorso = inCorso(c)
        Prefs.sp(c).edit().putLong("promemoria_fino", 0L).putBoolean("richiesta_aperta", false).apply()
        c.getSystemService(NotificationManager::class.java)?.cancel(NOTIFICA_ID)
        c.getSystemService(AlarmManager::class.java)?.cancel(intento(c, AZ_FINE, 101))
        if (eraInCorso) PresenzeWidget.aggiornaTutti(c)
    }

    fun creaCanale(c: Context) {
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        val ch = NotificationChannel(CANALE, c.getString(R.string.canale_nome), NotificationManager.IMPORTANCE_HIGH)
        ch.description = c.getString(R.string.canale_desc)
        nm.createNotificationChannel(ch)
    }

    private fun azione(c: Context, testo: String, pi: PendingIntent): Notification.Action =
        Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_notifica), testo, pi).build()

    fun mostraNotifica(c: Context) {
        val chiesta = Richiesta.aperta(c)
        if (chiesta) Richiesta.creaCanale(c) else creaCanale(c)
        fun t(it: String, en: String) = Prefs.t(c, it, en)
        val apri = PendingIntent.getActivity(
            c, 102, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val b = Notification.Builder(c, if (chiesta) Richiesta.CANALE else CANALE)
            .setSmallIcon(R.drawable.ic_notifica)
            .setColor(0xFF1C6E52.toInt())
            .setContentIntent(apri)
            .setAutoCancel(true)
            .setTimeoutAfter(if (chiesta) Richiesta.DURATA_MS else DURATA_MS)
            .setCategory(Notification.CATEGORY_REMINDER)
        when (Prefs.stato(c)) {
            "fuori" -> b.setContentTitle(t("Sei ancora fuori?", "Are you still out?"))
                .setContentText(t("Se sei rientrato, segnalo con un tocco.", "If you are back, tell us with one tap."))
                .addAction(azione(c, t("Sì, sono fuori", "Yes, I'm out"), intento(c, AZ_CONFERMA, 103)))
                .addAction(azione(c, t("Sono dentro", "I'm in"), intento(c, AZ_CAMBIA, 104, "dentro")))
            "dentro" -> b.setContentTitle(t("Sei ancora dentro?", "Are you still in?"))
                .setContentText(t("Se sei uscito, segnalo con un tocco.", "If you have left, tell us with one tap."))
                .addAction(azione(c, t("Sì, sono dentro", "Yes, I'm in"), intento(c, AZ_CONFERMA, 103)))
                .addAction(azione(c, t("Sono fuori", "I'm out"), intento(c, AZ_CAMBIA, 105, "fuori")))
            else -> b.setContentTitle(t("Dove sei adesso?", "Where are you now?"))
                .setContentText(t("Segna se sei dentro o fuori dalla residenza.", "Tell us if you are in or out of the residence."))
                .addAction(azione(c, t("Sono dentro", "I'm in"), intento(c, AZ_CAMBIA, 104, "dentro")))
                .addAction(azione(c, t("Sono fuori", "I'm out"), intento(c, AZ_CAMBIA, 105, "fuori")))
        }
        if (chiesta) {
            b.setContentTitle(t("La residenza chiede: dove sei?", "The residence asks: where are you?"))
            b.setContentText(when (Prefs.stato(c)) {
                "fuori" -> t("Risulti fuori. Rispondi con un tocco.", "You are marked as out. Answer with one tap.")
                "dentro" -> t("Risulti dentro. Rispondi con un tocco.", "You are marked as in. Answer with one tap.")
                else -> t("Rispondi con un tocco.", "Answer with one tap.")
            })
            Chiamata.telefona(c)?.let { b.addAction(it) }
        }
        try {
            c.getSystemService(NotificationManager::class.java)?.notify(NOTIFICA_ID, b.build())
        } catch (_: SecurityException) { /* notifiche non consentite: resta comunque la tessera gialla sul widget */ }
    }
}

/** Azioni interne (sveglie e pulsanti della notifica). */
class PromemoriaReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        when (i.action) {
            Promemoria.AZ_SCATTA -> {
                Promemoria.programma(c)
                val pr = goAsync()
                Thread {
                    // prima guarda se la direzione ha corretto lo stato, ma al massimo 4 secondi: il promemoria parte comunque
                    try { Thread { try { Notifiche.permessi(c) } catch (_: Exception) { } }.apply { start(); join(4000) }; Promemoria.scatta(c) } finally { pr.finish() }
                }.start()
            }
            Promemoria.AZ_FINE -> PresenzeWidget.aggiornaTutti(c)
            Promemoria.AZ_CONFERMA -> if (Richiesta.aperta(c)) {
                val pr = goAsync()
                Thread { try { Richiesta.conferma(c) } finally { pr.finish() } }.start()
            } else {
                Promemoria.chiudi(c)
                Azioni.avviso(c, Prefs.t(c, "Grazie, stato confermato", "Thanks, status confirmed"))
            }
            Promemoria.AZ_CAMBIA -> {
                val stato = i.getStringExtra("stato") ?: return
                Promemoria.chiudi(c); Wifi.togliAvviso(c)
                val pr = goAsync()
                Thread { try { Azioni.inviaOraOInCoda(c, stato) } finally { pr.finish() } }.start()
            }
        }
    }
}

/** Dopo riavvio, aggiornamento dell'app o cambio d'ora: riprogramma i promemoria. */
class AvvioReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        if (i.action == Intent.ACTION_MY_PACKAGE_REPLACED) Aggiorna.fatto(c)
        Aggiorna.programma(c)
        Promemoria.programma(c)
        PresenzeWidget.aggiornaTutti(c)
        val pr = goAsync()
        Thread { try { Wifi.avvia(c); Wifi.controlla(c) } catch (_: Exception) { } finally { pr.finish() } }.start()
    }
}
