package it.preziosina.presenze

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Widget: la tessera sul colore dello stato e i pulsanti Esco / Rientro. */
class PresenzeWidget : AppWidgetProvider() {

    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val v = vista(c)
        ids.forEach { m.updateAppWidget(it, v) }
        Promemoria.programma(c)
    }

    override fun onReceive(c: Context, intent: Intent) {
        super.onReceive(c, intent)
        val stato = when (intent.action) {
            AZ_ESCO -> "fuori"
            AZ_RIENTRO -> "dentro"
            else -> return
        }
        if (!Prefs.collegato(c)) return
        val pr = goAsync()   // tiene vivo il receiver durante l'invio in rete
        Thread {
            try { Azioni.inviaOraOInCoda(c, stato) } finally { pr.finish() }
        }.start()
    }

    private data class Testi(val titolo: String, val sotto: String)

    companion object {
        const val AZ_ESCO = "it.preziosina.presenze.ESCO"
        const val AZ_RIENTRO = "it.preziosina.presenze.RIENTRO"

        fun presente(c: Context): Boolean =
            AppWidgetManager.getInstance(c).getAppWidgetIds(ComponentName(c, PresenzeWidget::class.java)).isNotEmpty()

        fun aggiornaTutti(c: Context) {
            val m = AppWidgetManager.getInstance(c)
            val ids = m.getAppWidgetIds(ComponentName(c, PresenzeWidget::class.java))
            if (ids.isEmpty()) return
            val v = vista(c)
            ids.forEach { m.updateAppWidget(it, v) }
        }

        private fun azione(c: Context, az: String, req: Int): PendingIntent {
            val i = Intent(c, PresenzeWidget::class.java).setAction(az)
            return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        private fun apriApp(c: Context): PendingIntent {
            val i = Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            return PendingIntent.getActivity(c, 3, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        private fun oraUltimo(c: Context): String {
            val d = Date(Prefs.ora(c))
            val giorno = SimpleDateFormat("yyyyMMdd", Locale.ITALY)
            val oggi = giorno.format(d) == giorno.format(Date())
            val ora = SimpleDateFormat("HH:mm", Locale.ITALY).format(d)
            return if (oggi) Prefs.t(c, "da oggi alle $ora", "since today at $ora")
            else SimpleDateFormat("d/M", Locale.ITALY).format(d).let { Prefs.t(c, "dal $it alle $ora", "since $it at $ora") }
        }

        fun nomeStato(c: Context, stato: String?) =
            if (stato == "fuori") Prefs.t(c, "Sei fuori", "You're out") else Prefs.t(c, "Sei dentro", "You're in")

        private fun testi(c: Context): Testi {
            fun t(it: String, en: String) = Prefs.t(c, it, en)
            if (!Prefs.collegato(c)) return Testi(t("Collega l'app", "Link the app"), t("Tocca per aprirla", "Tap to open it"))
            val stato = Prefs.stato(c) ?: return Testi(t("Dove sei?", "Where are you?"), t("Tocca un pulsante", "Tap a button"))
            val nome = nomeStato(c, stato)
            return when {
                Prefs.esito(c) == "codice" -> Testi(t("Codice non valido", "Code not valid"), t("Tocca per ricollegare", "Tap to link again"))
                Richiesta.aperta(c) -> Testi(t("Dove sei adesso?", "Where are you now?"), t("Risulti ${if (stato == "fuori") "fuori" else "dentro"}", "You are marked as ${if (stato == "fuori") "out" else "in"}"))
                Promemoria.inCorso(c) -> Testi(t("Il tuo status è giusto?", "Is your status right?"), t("Risulti ${if (stato == "fuori") "fuori" else "dentro"}", "You are marked as ${if (stato == "fuori") "out" else "in"}"))
                Prefs.esito(c) == "invio" -> Testi(nome, t("Invio in corso…", "Sending…"))
                Prefs.esito(c) == "coda" -> Testi(nome, t("Senza rete, lo invio dopo", "Offline, will send later"))
                else -> Testi(nome, oraUltimo(c))
            }
        }

        private fun attenta(c: Context) = Promemoria.inCorso(c) || Prefs.esito(c) == "codice"

        /** La tessera con "Stanza" e il numero scritti con gli stessi caratteri dell'app */
        private fun tessera(c: Context): Bitmap {
            val res = when {
                Prefs.collegato(c) && attenta(c) -> R.drawable.tessera_attenta
                Prefs.stato(c) == "fuori" -> R.drawable.tessera_fuori
                else -> R.drawable.tessera_dentro
            }
            val b = BitmapFactory.decodeResource(c.resources, res, BitmapFactory.Options().apply { inMutable = true; inScaled = false })
            val s = b.width / 208f
            val numero = if (Prefs.collegato(c)) Prefs.stanza(c)?.takeIf { it.isNotBlank() } ?: "–" else "?"
            val corpo = when (numero.length) { in 0..3 -> 38f; 4 -> 31f; 5 -> 25f; else -> 17f }
            val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
            val tela = Canvas(b)
            p.typeface = Typeface.createFromAsset(c.assets, "etichetta.ttf"); p.color = 0xFF55605B.toInt(); p.textSize = 13f * s
            tela.drawText(Prefs.t(c, "Stanza", "Room"), 137f * s, 34f * s, p)
            p.typeface = Typeface.createFromAsset(c.assets, "numero.ttf"); p.color = 0xFF121212.toInt(); p.textSize = corpo * s
            tela.drawText(numero, 137f * s, (58f + corpo * .35f) * s, p)
            return b
        }

        fun vista(c: Context): RemoteViews {
            val v = RemoteViews(c.packageName, R.layout.widget_presenze)
            val collegato = Prefs.collegato(c)
            val stato = if (collegato) Prefs.stato(c) else null
            val t = testi(c)

            v.setImageViewBitmap(R.id.w_tessera, tessera(c))
            v.setInt(R.id.w_tessera, "setBackgroundResource", when {
                collegato && attenta(c) -> R.drawable.lato_attenta
                stato == "fuori" -> R.drawable.lato_fuori
                else -> R.drawable.lato_dentro
            })
            v.setTextViewText(R.id.w_titolo, t.titolo)
            v.setTextViewText(R.id.w_sotto, t.sotto)

            // pieno = cosa puoi fare adesso, chiaro = lo stato in cui sei già
            v.setTextViewText(R.id.w_esco, Prefs.t(c, "Esco", "Leaving"))
            v.setTextViewText(R.id.w_rientro, Prefs.t(c, "Rientro", "Back"))
            v.setInt(R.id.w_esco, "setBackgroundResource", if (stato == "fuori") R.drawable.btn_esco_gia else R.drawable.btn_esco)
            v.setTextColor(R.id.w_esco, if (stato == "fuori") 0xFFC2372E.toInt() else Color.WHITE)
            v.setInt(R.id.w_rientro, "setBackgroundResource", if (stato == "dentro") R.drawable.btn_rientro_gia else R.drawable.btn_rientro)
            v.setTextColor(R.id.w_rientro, if (stato == "dentro") 0xFF1C6E52.toInt() else Color.WHITE)

            v.setOnClickPendingIntent(R.id.w_esco, if (collegato) azione(c, AZ_ESCO, 1) else apriApp(c))
            v.setOnClickPendingIntent(R.id.w_rientro, if (collegato) azione(c, AZ_RIENTRO, 2) else apriApp(c))
            v.setOnClickPendingIntent(R.id.w_testi, apriApp(c))
            v.setOnClickPendingIntent(R.id.w_tessera, apriApp(c))
            return v
        }
    }
}
