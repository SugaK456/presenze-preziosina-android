package it.preziosina.presenze

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.ClipboardManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** Pagine e caratteri contenuti nell'APK (assets/app). */
object Risorse {
    const val HOST = "appassets.androidplatform.net"

    fun dallApp(c: Context, u: Uri): WebResourceResponse {
        val nome = u.path?.removePrefix("/").orEmpty()
        if (u.host == HOST && !nome.contains("..")) try {
            val tipo = when (nome.substringAfterLast('.')) {
                "html" -> "text/html"
                "js" -> "text/javascript"
                "css" -> "text/css"
                "woff2" -> "font/woff2"
                else -> "application/octet-stream"
            }
            return WebResourceResponse(tipo, if (tipo.startsWith("text")) "utf-8" else null, c.assets.open("app/$nome"))
        } catch (_: IOException) { }
        return WebResourceResponse("text/plain", "utf-8", 404, "Non trovato", emptyMap(), ByteArrayInputStream(ByteArray(0)))
    }
}

/**
 * L'app: mostra le pagine contenute nell'APK (assets/app), le stesse schermate della web app.
 * Nessuna pagina arriva da internet. Invio, promemoria e widget restano codice Android.
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private lateinit var sopra: View
    private lateinit var sotto: View
    private var pronta = false

    private val ascolta = SharedPreferences.OnSharedPreferenceChangeListener { _, _ -> aggiorna() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        sopra = View(this)
        sotto = View(this)
        web = WebView(this)
        val radice = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(sopra, LinearLayout.LayoutParams(MATCH_PARENT, 0))
            addView(web, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
            addView(sotto, LinearLayout.LayoutParams(MATCH_PARENT, 0))
        }
        setContentView(radice)
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            window.isNavigationBarContrastEnforced = false
            radice.setOnApplyWindowInsetsListener { v, i ->
                val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                sopra.layoutParams = sopra.layoutParams.apply { height = b.top }
                sotto.layoutParams = sotto.layoutParams.apply { height = b.bottom }
                v.setPadding(b.left, 0, b.right, 0)
                WindowInsets.CONSUMED
            }
        }
        barra(getColor(R.color.verde), Color.WHITE)

        web.setBackgroundColor(getColor(R.color.verde))
        web.isVerticalScrollBarEnabled = false
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportZoom(false)
        }
        web.webViewClient = Pagine()
        web.addJavascriptInterface(Telefono(), "Presenze")

        Promemoria.creaCanale(this)
        Promemoria.programma(this)
        Aggiorna.programma(this)
        if (Aggiorna.fase(this) == "scarico") Aggiorna.setFase(this, "")   // interrotto a metà
        if (savedInstanceState == null) gestisciLink(intent)
        // chi ha usato l'area staff su un telefono non collegato a una stanza ci torna direttamente
        if (savedInstanceState == null && intent?.action == Intent.ACTION_MAIN && !Prefs.collegato(this) && Prefs.sp(this).getBoolean("staff", false)) {
            apriStaff()
            return
        }
        web.loadUrl(INDIRIZZO + "index.html")
        scaricaResidenza()
    }

    /** Richiesta "dove sei?" sfuggita (notifiche spente, telefono senza rete): si vede aprendo l'app. */
    private fun controllaRichiesta() {
        val c = applicationContext
        Thread {
            try { Richiesta.controlla(c) } catch (_: Exception) { }
            try { Wifi.avvia(c); Wifi.controlla(c) } catch (_: Exception) { }
            try { Notifiche.scarica(c) } catch (_: Exception) { }
            try { Notifiche.permessi(c) } catch (_: Exception) { }
            aggiorna()
        }.start()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        gestisciLink(intent)
    }

    override fun onResume() {
        super.onResume()
        visibile = true
        web.onResume()
        Prefs.sp(this).registerOnSharedPreferenceChangeListener(ascolta)
        aggiorna()
        riprendiAggiornamento()
        controllaRichiesta()
    }

    override fun onPause() {
        visibile = false
        Prefs.sp(this).unregisterOnSharedPreferenceChangeListener(ascolta)
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else @Suppress("DEPRECATION") super.onBackPressed()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        aggiorna()
    }

    private fun t(it: String, en: String) = Prefs.t(this, it, en)
    private fun messaggio(testo: String) = Toast.makeText(this, testo, Toast.LENGTH_LONG).show()
    private fun esegui(js: String) = runOnUiThread { if (pronta && !isDestroyed) web.evaluateJavascript(js, null) }
    private fun aggiorna() = esegui("window.aggiornaApp && aggiornaApp()")

    /** Colori delle barre di sistema, uguali a quelli della schermata */
    private fun barra(alto: Int, basso: Int) {
        sopra.setBackgroundColor(alto)
        sotto.setBackgroundColor(basso)
        val scure = Color.luminance(basso) > .5f   // icone scure su fondo chiaro
        if (Build.VERSION.SDK_INT >= 30) {
            @Suppress("DEPRECATION")
            window.statusBarColor = Color.TRANSPARENT
            @Suppress("DEPRECATION")
            window.navigationBarColor = Color.TRANSPARENT
            val nav = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
            window.insetsController?.setSystemBarsAppearance(if (scure) nav else 0, nav or WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS)
        } else {
            @Suppress("DEPRECATION")
            window.statusBarColor = alto
            @Suppress("DEPRECATION")
            window.navigationBarColor = basso
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = if (scure) View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR else 0
        }
    }

    // ---------------- pagine dell'APK ----------------

    private inner class Pagine : WebViewClient() {
        /** Tutto quello che la pagina chiede viene preso dall'APK: niente va in rete. */
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse {
            return Risorse.dallApp(this@MainActivity, r.url)
        }

        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
            if (r.url.host == HOST) return false
            if (r.url.scheme == "tel") apri(Intent(Intent.ACTION_DIAL, r.url))
            return true
        }

        override fun onPageFinished(v: WebView, url: String) {
            pronta = true
            aggiorna()
        }
    }

    private fun apri(i: Intent) {
        try { startActivity(i) } catch (_: Exception) { messaggio(t("Nessuna app può aprirlo", "No app can open this")) }
    }

    /** Area staff: il sito a schermo intero in Chrome (Google non permette l'accesso dentro una WebView) */
    private fun apriStaff() {
        Prefs.sp(this).edit().putBoolean("staff", true).apply()
        apri(Intent(this, com.google.androidbrowserhelper.trusted.LauncherActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        if (!Prefs.collegato(this)) finish()   // riaprendo l'app si torna subito qui
    }

    /** Indirizzo, punto di raccolta e reception: si compilano una volta sola nel sito (residenza.js). */
    private fun scaricaResidenza() {
        val c = applicationContext
        Thread {
            try {
                val con = URL(getString(R.string.url_web) + "residenza.js").openConnection() as HttpURLConnection
                con.connectTimeout = 8000
                con.readTimeout = 8000
                val testo = try {
                    if (con.responseCode != 200) return@Thread
                    con.inputStream.bufferedReader().use { val b = CharArray(20_000); val n = it.read(b); if (n > 0) String(b, 0, n) else "" }
                } finally { con.disconnect() }
                if (!testo.contains("export const RESIDENZA") || testo == Prefs.sp(c).getString("residenza", null)) return@Thread
                Prefs.sp(c).edit().putString("residenza", testo).apply()
                esegui("window.aggiornaResidenza && aggiornaResidenza()")
            } catch (_: IOException) { /* senza rete resta quella salvata */ }
        }.start()
    }

    // ---------------- collegamento ----------------

    private fun gestisciLink(i: Intent?) {
        if (i?.action == Aggiorna.AZ_APRI) { i.action = null; aggiornaApp(); return }
        if (i?.action != Intent.ACTION_VIEW) return
        val l = Collegamento.daUri(i.data)
        if (l == null) messaggio(t("Link di collegamento non valido", "This link is not valid")) else salva(l)
    }

    private fun salva(l: Collegamento) {
        Prefs.salvaCollegamento(this, l)
        PresenzeWidget.aggiornaTutti(this)
        Promemoria.programma(this)
        Notifiche.avvia(this)
        messaggio(t("App collegata", "App linked"))
        aggiorna()
    }

    private fun incolla() {
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val testo = cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()
        val l = Collegamento.daTesto(testo)
        if (l == null) messaggio(t("Non trovo il link copiato. Copialo dal sito, sezione Widget.", "No copied link found. Copy it from the website, Widget section.")) else salva(l)
    }

    // ---------------- aggiornamenti ----------------

    /** Un tocco: se manca il permesso apre la pagina giusta delle impostazioni, poi continua da sola al ritorno. */
    private fun aggiornaApp() {
        if (!Aggiorna.permesso(this)) {
            Prefs.sp(this).edit().putLong("agg_attende", System.currentTimeMillis()).apply()
            messaggio(t("Attiva l'interruttore, poi torna indietro", "Turn on the switch, then go back"))
            apri(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.fromParts("package", packageName, null)))
            return
        }
        if (Aggiorna.fase(this) == "scarico") return
        Aggiorna.setFase(this, "scarico")
        val c = applicationContext
        Thread {
            try { Aggiorna.esegui(c, ancheUguale = !Aggiorna.automatica(c)) } catch (_: Exception) { Aggiorna.setFase(c, "errore") }
        }.start()
    }

    /** Alcuni Android chiudono l'app quando si dà il permesso: per questo l'attesa è salvata. */
    private fun riprendiAggiornamento() {
        val da = Prefs.sp(this).getLong("agg_attende", 0L)
        if (da == 0L) return
        val valida = System.currentTimeMillis() - da < 10 * 60_000L
        Prefs.sp(this).edit().remove("agg_attende").apply()
        if (valida && Aggiorna.permesso(this)) aggiornaApp()
    }

    // ---------------- widget e notifiche ----------------

    private fun aggiungiWidget() {
        val m = getSystemService(AppWidgetManager::class.java)
        if (m != null && m.isRequestPinAppWidgetSupported) m.requestPinAppWidget(ComponentName(this, PresenzeWidget::class.java), null, null)
        else messaggio(t("Tieni premuto sulla Home, tocca Widget e scegli Presenze", "Hold the Home screen, tap Widgets and choose Presenze"))
    }

    private fun notificheConsentite(): Boolean {
        if (Build.VERSION.SDK_INT >= 33 &&
            checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false
        return getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() ?: true
    }

    private fun chiediPermessoNotifiche(forza: Boolean) {
        if (notificheConsentite()) return
        val giaChiesto = Prefs.sp(this).getBoolean("notifiche_chieste", false)
        val puoChiedere = Build.VERSION.SDK_INT >= 33 &&
            (!giaChiesto || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))
        when {
            puoChiedere && (forza || !giaChiesto) -> {
                Prefs.sp(this).edit().putBoolean("notifiche_chieste", true).apply()
                requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7)
            }
            forza -> apri(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
        }
    }

    // ---------------- quello che la pagina può chiedere al telefono ----------------

    @Suppress("unused")
    private inner class Telefono {
        private val c = applicationContext

        @JavascriptInterface
        fun stato(): String = JSONObject().apply {
            put("collegato", Prefs.collegato(c))
            put("stanza", Prefs.stanza(c)); put("nome", Prefs.nome(c)); put("cognome", Prefs.cognome(c)); put("piano", Prefs.piano(c))
            put("stato", Prefs.stato(c)); put("esito", Prefs.esito(c)); put("ora", Prefs.ora(c))
            put("chiesta", Richiesta.aperta(c)); put("inCorso", Promemoria.inCorso(c)); put("promemoria", Promemoria.attivi(c))
            put("orari", JSONArray(Promemoria.ORARI.map { (h, m) -> "%02d:%02d".format(h, m) }))
            put("versione", Aggiorna.nome(c)); put("nuova", Aggiorna.disponibile(c)); put("autoAgg", Aggiorna.automatica(c))
            put("autoPossibile", Aggiorna.possibile()); put("faseAgg", Aggiorna.fase(c)); put("nonOra", Prefs.sp(c).getBoolean("agg_non_ora", false))
            put("wifi", Wifi.stato(c))
            put("daDirezione", Prefs.sp(c).getBoolean("da_direzione", false))
            put("chiamate", Notifiche.diagnosi(c)); put("microfonoSi", checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            put("serveMicrofono", Notifiche.serveMicrofono(c))
            put("microfono", !Notifiche.serveMicrofono(c) || Prefs.sp(c).getBoolean("microfono_chiesto", false) || checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
            put("notifiche", notificheConsentite()); put("widget", PresenzeWidget.presente(c))
        }.toString()

        @JavascriptInterface
        fun residenza(): String = Prefs.sp(c).getString("residenza", "") ?: ""

        @JavascriptInterface
        fun segna(stato: String) {
            if (stato != "dentro" && stato != "fuori") return
            runOnUiThread { web.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY) }
            Thread { Azioni.inviaOraOInCoda(c, stato, messaggi = false) }.start()
        }

        @JavascriptInterface fun conferma() {
            if (Richiesta.aperta(c)) Thread { Richiesta.conferma(c, messaggi = false) }.start()
            else runOnUiThread { Promemoria.chiudi(c); aggiorna() }
        }
        @JavascriptInterface fun apriSito() = runOnUiThread { apri(Intent(Intent.ACTION_VIEW, Uri.parse(getString(R.string.url_web)))) }
        @JavascriptInterface fun apriStaff() = runOnUiThread { this@MainActivity.apriStaff() }
        @JavascriptInterface fun aggiornaApp() = runOnUiThread { this@MainActivity.aggiornaApp() }
        @JavascriptInterface fun nonOra() = Prefs.sp(c).edit().putBoolean("agg_non_ora", true).apply()
        @JavascriptInterface fun incolla() = runOnUiThread { this@MainActivity.incolla() }
        @JavascriptInterface fun aggiungiWidget() = runOnUiThread { this@MainActivity.aggiungiWidget() }
        @JavascriptInterface fun permesso() = runOnUiThread { chiediPermessoNotifiche(forza = true) }
        /** La prima volta, finita la guida: chiede il permesso una volta sola */
        @JavascriptInterface fun chiediNotifiche() = runOnUiThread { chiediPermessoNotifiche(forza = false) }
        @JavascriptInterface fun microfono() = runOnUiThread {
            // già rifiutato per sempre: Android non mostra più la domanda, si passa dalle impostazioni
            if (Prefs.sp(c).getBoolean("microfono_chiesto", false) && !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO)) impostazioni()
            else {
                Prefs.sp(c).edit().putBoolean("microfono_chiesto", true).apply()
                requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 8)
            }
        }
        @JavascriptInterface fun wifi(si: Boolean) { Thread { Wifi.setAttivo(c, si); runOnUiThread { aggiorna() } }.start() }
        @JavascriptInterface fun wifiImpara() { Thread {
            if (!Wifi.impara(c)) Azioni.avviso(c, Prefs.t(c, "Non sei collegato a un Wi-Fi", "You are not on Wi-Fi"))
            else if (!Wifi.attivo(c)) Wifi.setAttivo(c, true)
            runOnUiThread { aggiorna() }
        }.start() }
        @JavascriptInterface fun wifiDimentica() { Wifi.setAttivo(c, false); Wifi.dimentica(c); runOnUiThread { aggiorna() } }
        @JavascriptInterface fun riprovaNotifiche() {
            Thread { Notifiche.riprova(c); for (i in 1..8) { Thread.sleep(1500); runOnUiThread { aggiorna() }; if (Notifiche.diagnosi(c) != "attesa") break } }.start()
        }
        @JavascriptInterface fun impostazioni() = runOnUiThread {
            apri(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)))
        }

        @JavascriptInterface
        fun promemoria(attivi: Boolean) = runOnUiThread {
            Promemoria.setAttivi(c, attivi)
            if (attivi) chiediPermessoNotifiche(forza = false)
            aggiorna()
        }

        @JavascriptInterface
        fun scollega() = runOnUiThread {
            Promemoria.annulla(c)
            Promemoria.chiudi(c)
            Notifiche.spegni(c)
            Prefs.scollega(c)
            PresenzeWidget.aggiornaTutti(c)
            aggiorna()
        }

        @JavascriptInterface
        fun lingua(l: String) {
            val nuova = if (l == "en") "en" else "it"
            if (Prefs.sp(c).getString("lingua", null) == nuova) return
            Prefs.sp(c).edit().putString("lingua", nuova).apply()
            PresenzeWidget.aggiornaTutti(c)
        }

        @JavascriptInterface
        fun barra(alto: String, basso: String) = runOnUiThread {
            try { barra(Color.parseColor(alto), Color.parseColor(basso)) } catch (_: IllegalArgumentException) { }
        }
    }

    companion object {
        /** L'app è sullo schermo: niente aggiornamenti automatici in questo momento */
        @Volatile var visibile = false
            private set

        private const val HOST = Risorse.HOST
        private const val INDIRIZZO = "https://$HOST/"
    }
}
