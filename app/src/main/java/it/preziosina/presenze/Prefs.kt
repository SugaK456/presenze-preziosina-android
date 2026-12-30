package it.preziosina.presenze

import android.content.Context
import android.content.SharedPreferences
import android.net.Uri

/** Dati salvati sul telefono: collegamento (codice pulsante) e ultimo invio. */
object Prefs {
    private const val FILE = "presenze"

    fun sp(c: Context): SharedPreferences = c.getSharedPreferences(FILE, Context.MODE_PRIVATE)

    fun codice(c: Context): String? = sp(c).getString("codice", null)
    fun progetto(c: Context): String? = sp(c).getString("progetto", null)
    fun chiave(c: Context): String? = sp(c).getString("chiave", null)
    fun stanza(c: Context): String? = sp(c).getString("stanza", null)
    fun nome(c: Context): String? = sp(c).getString("nome", null)
    fun cognome(c: Context): String? = sp(c).getString("cognome", null)
    fun piano(c: Context): String? = sp(c).getString("piano", null)

    /** Lingua scelta nell'app: vale anche per widget e notifiche */
    fun t(c: Context, it: String, en: String): String = if (sp(c).getString("lingua", "it") == "en") en else it
    fun collegato(c: Context): Boolean = codice(c) != null && progetto(c) != null

    fun salvaCollegamento(c: Context, l: Collegamento) {
        val e = sp(c).edit()
            .putString("codice", l.codice)
            .putString("progetto", l.progetto)
            .putString("chiave", l.chiave)
            .putString("stanza", l.stanza)
            .putString("nome", l.nome).putString("cognome", l.cognome).putString("piano", l.piano)
            .remove("stato").remove("esito").remove("ora")
        // lo stato che il sito conosceva al momento del collegamento
        if (l.stato != null) e.putString("stato", l.stato).putString("esito", "ok").putLong("ora", l.ora ?: System.currentTimeMillis())
        e.apply()
    }

    fun scollega(c: Context) {
        val lingua = sp(c).getString("lingua", "it")
        sp(c).edit().clear().putString("lingua", lingua).apply()
    }

    /** esito: "invio" | "coda" | "ok" | "codice" (codice non valido) */
    fun setUltimo(c: Context, stato: String, esito: String) {
        sp(c).edit()
            .putString("stato", stato)
            .putString("esito", esito)
            .putLong("ora", System.currentTimeMillis())
            .remove("da_direzione")
            .apply()
    }

    /** La direzione ha corretto lo stato: il telefono si allinea, altrimenti al rientro mostrerebbe il pulsante sbagliato. */
    fun daDirezione(c: Context, stato: String, ora: Long) {
        sp(c).edit().putString("stato", stato).putString("esito", "ok").putLong("ora", ora).putBoolean("da_direzione", true).apply()
    }

    fun stato(c: Context): String? = sp(c).getString("stato", null)
    fun esito(c: Context): String? = sp(c).getString("esito", null)
    fun ora(c: Context): Long = sp(c).getLong("ora", 0L)
}

data class Collegamento(val codice: String, val progetto: String, val chiave: String?, val stanza: String?,
    val nome: String? = null, val cognome: String? = null, val piano: String? = null, val stato: String? = null, val ora: Long? = null
) {
    companion object {
        private val CODICE_OK = Regex("^[A-Za-z0-9]{20,64}$")
        private val PROGETTO_OK = Regex("^[a-z0-9-]{4,40}$")
        private val CHIAVE_OK = Regex("^[A-Za-z0-9_-]{10,80}$")
        private val STANZA_OK = Regex("^[A-Za-z0-9 ./-]{1,8}$")

        /** Accetta il link preziosina://collega?c=...&p=...&k=...&s=STANZA&n=NOME&g=COGNOME&f=PIANO&t=STATO&a=ORA (anche incollato con spazi attorno). */
        fun daTesto(testo: String?): Collegamento? {
            if (testo.isNullOrBlank()) return null
            val inizio = testo.indexOf("preziosina://")
            if (inizio < 0) return null
            val link = testo.substring(inizio).trim().split(Regex("\\s"))[0]
            return daUri(Uri.parse(link))
        }

        fun daUri(u: Uri?): Collegamento? {
            if (u == null || u.scheme != "preziosina" || u.host != "collega") return null
            val c = u.getQueryParameter("c") ?: return null
            val p = u.getQueryParameter("p") ?: return null
            val k = u.getQueryParameter("k")
            if (!CODICE_OK.matches(c) || !PROGETTO_OK.matches(p)) return null
            if (k != null && !CHIAVE_OK.matches(k)) return null
            val st = u.getQueryParameter("s")?.trim()?.takeIf { STANZA_OK.matches(it) }
            fun testo(k2: String) = u.getQueryParameter(k2)?.filter { !it.isISOControl() }?.trim()?.take(60)?.takeIf { it.isNotEmpty() }
            val stato = u.getQueryParameter("t")?.takeIf { it == "dentro" || it == "fuori" }
            val ora = u.getQueryParameter("a")?.toLongOrNull()?.takeIf { it in 1..System.currentTimeMillis() }
            return Collegamento(c, p, k, st, testo("n"), testo("g"), testo("f")?.take(6), stato, ora)
        }
    }
}
