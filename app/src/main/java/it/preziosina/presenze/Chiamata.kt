package it.preziosina.presenze

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlarmManager
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Person
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject

/**
 * Chiamata vocale dalla residenza, senza numero di telefono.
 * La notifica porta solo il codice della chiamata; l'audio passa direttamente tra i due dispositivi (WebRTC, assets/app/chiamata.js).
 */
object Chiamata {
    const val CANALE = "chiamate"
    const val NOTIFICA_ID = 43
    const val SQUILLO_MS = 40_000L
    const val AZ_RIFIUTA = "it.preziosina.presenze.RIFIUTA"
    const val AZ_PERSA = "it.preziosina.presenze.PERSA"
    private val ID_OK = Regex("^[A-Za-z0-9]{20,64}$")

    private fun nm(c: Context) = c.getSystemService(NotificationManager::class.java)
    private fun attuale(c: Context) = Prefs.sp(c).getString("chiamata", null)

    fun creaCanale(c: Context) {
        val ch = NotificationChannel(CANALE, Prefs.t(c, "Chiamate della residenza", "Calls from the residence"), NotificationManager.IMPORTANCE_HIGH)
        ch.description = Prefs.t(c, "Quando la residenza ti chiama nell'app", "When the residence calls you in the app")
        ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
        ch.enableVibration(true)
        ch.vibrationPattern = longArrayOf(0, 900, 700, 900, 700)
        ch.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        nm(c)?.createNotificationChannel(ch)
    }

    private fun schermata(c: Context, id: String, nome: String, rispondi: Boolean): PendingIntent = PendingIntent.getActivity(
        c, if (rispondi) 121 else 120,
        Intent(c, ChiamataActivity::class.java).putExtra("id", id).putExtra("nome", nome).putExtra("rispondi", rispondi)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun azione(c: Context, az: String, id: String, req: Int): PendingIntent = PendingIntent.getBroadcast(
        c, req, Intent(c, ChiamataReceiver::class.java).setAction(az).putExtra("id", id), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun arriva(c: Context, id: String, nome: String) {
        if (!Prefs.collegato(c) || !ID_OK.matches(id) || attuale(c) == id) return
        if (ChiamataActivity.inLinea) { Thread { rifiuta(c, id) }.start(); return }   // già al telefono con la residenza
        Prefs.sp(c).edit().putString("chiamata", id).apply()
        creaCanale(c)
        val chi = nome.take(40).ifBlank { Prefs.t(c, "La residenza", "The residence") }
        val apri = schermata(c, id, chi, false)
        val si = schermata(c, id, chi, true)
        val no = azione(c, AZ_RIFIUTA, id, 122)
        val b = Notification.Builder(c, CANALE)
            .setSmallIcon(R.drawable.ic_notifica).setColor(0xFF1C6E52.toInt())
            .setContentTitle(chi)
            .setContentText(Prefs.t(c, "Ti sta chiamando nell'app", "Is calling you in the app"))
            .setCategory(Notification.CATEGORY_CALL)
            .setContentIntent(apri).setFullScreenIntent(apri, true)
            .setOngoing(true).setTimeoutAfter(SQUILLO_MS).setVisibility(Notification.VISIBILITY_PUBLIC)
        if (Build.VERSION.SDK_INT >= 31) b.setStyle(Notification.CallStyle.forIncomingCall(Person.Builder().setName(chi).setImportant(true).build(), no, si))
        else {
            val icona = Icon.createWithResource(c, R.drawable.ic_notifica)
            b.addAction(Notification.Action.Builder(icona, Prefs.t(c, "Rifiuta", "Decline"), no).build())
            b.addAction(Notification.Action.Builder(icona, Prefs.t(c, "Rispondi", "Answer"), si).build())
        }
        val n = b.build()
        n.flags = n.flags or Notification.FLAG_INSISTENT   // squilla finché non si risponde
        try { nm(c)?.notify(NOTIFICA_ID, n) } catch (_: Exception) { }
        c.getSystemService(AlarmManager::class.java)?.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + SQUILLO_MS + 2000L, azione(c, AZ_PERSA, id, 123))
    }

    /** Risposto, rifiutato o finito: smette di squillare e non risulta persa. */
    fun gestita(c: Context, id: String) {
        if (attuale(c) != id) return
        Prefs.sp(c).edit().putString("chiamata", "").apply()
        nm(c)?.cancel(NOTIFICA_ID)
        c.getSystemService(AlarmManager::class.java)?.cancel(azione(c, AZ_PERSA, id, 123))
    }

    /** La residenza ha riagganciato, oppure nessuno ha risposto in tempo. */
    fun persa(c: Context, id: String) {
        if (attuale(c) != id) return
        gestita(c, id)
        Richiesta.creaCanale(c)
        val b = Notification.Builder(c, Richiesta.CANALE).setSmallIcon(R.drawable.ic_notifica).setColor(0xFF1C6E52.toInt()).setAutoCancel(true)
            .setContentTitle(Prefs.t(c, "La residenza ti ha cercato", "The residence tried to reach you"))
            .setContentText(Prefs.t(c, "Apri l'app e controlla se risulti dentro o fuori.", "Open the app and check if you are marked in or out."))
            .setContentIntent(PendingIntent.getActivity(c, 102, Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        telefona(c)?.let { b.addAction(it) }
        try { nm(c)?.notify(NOTIFICA_ID + 1, b.build()) } catch (_: Exception) { }
    }

    fun rifiuta(c: Context, id: String) {
        val p = Prefs.progetto(c) ?: return
        try { Rete.scrivi(p, Prefs.chiave(c), "chiamate/$id", JSONObject().put("stato", JSONObject().put("stringValue", "rifiutata")), listOf("stato")) } catch (_: Exception) { }
    }

    /** "Chiama la residenza": apre il telefono col numero della reception (residenza.js). Assente finché il numero non è compilato. */
    fun telefona(c: Context): Notification.Action? {
        val num = Regex("telefonoReception\\s*:\\s*['\"]([+0-9 ()./-]{5,25})['\"]").find(Prefs.sp(c).getString("residenza", "") ?: "")?.groupValues?.get(1) ?: return null
        val pi = PendingIntent.getActivity(c, 124, Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + num.filter { it.isDigit() || it == '+' })).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        return Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_notifica), Prefs.t(c, "Chiama la residenza", "Call the residence"), pi).build()
    }
}

class ChiamataReceiver : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val id = i.getStringExtra("id") ?: return
        when (i.action) {
            Chiamata.AZ_PERSA -> Chiamata.persa(c, id)
            Chiamata.AZ_RIFIUTA -> {
                Chiamata.gestita(c, id)
                ChiamataActivity.chiudi(id)
                val pr = goAsync()
                Thread { try { Chiamata.rifiuta(c, id) } finally { pr.finish() } }.start()
            }
        }
    }
}

/** Schermata della chiamata, anche a telefono bloccato. */
class ChiamataActivity : Activity() {
    private lateinit var web: WebView
    private var id = ""
    private var pronta = false
    private var rispondi = false
    private val audio by lazy { getSystemService(AudioManager::class.java) }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(s: Bundle?) {
        super.onCreate(s)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) }
        else @Suppress("DEPRECATION") window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        volumeControlStream = AudioManager.STREAM_VOICE_CALL
        web = WebView(this)
        setContentView(web)
        web.setBackgroundColor(Color.parseColor("#0D3A2B"))
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            web.setOnApplyWindowInsetsListener { v, i -> val b = i.getInsets(WindowInsets.Type.systemBars()); v.setPadding(0, b.top, 0, b.bottom); (v.parent as? View)?.setBackgroundColor(Color.parseColor("#0D3A2B")); i }
        }
        web.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; allowFileAccess = false; allowContentAccess = false; mediaPlaybackRequiresUserGesture = false }
        web.webViewClient = object : WebViewClient() {
            /** Le pagine vengono dall'APK; in rete va solo lo scambio della chiamata con Firestore. */
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? =
                if (r.url.host == Uri.parse(Rete.FIRESTORE).host) null else Risorse.dallApp(this@ChiamataActivity, r.url)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
            override fun onPageFinished(v: WebView, url: String) { pronta = true; if (rispondi) provaRisposta() }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(r: PermissionRequest) = runOnUiThread {
                if (r.origin.host == Risorse.HOST && microfono() && r.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) r.grant(arrayOf(PermissionRequest.RESOURCE_AUDIO_CAPTURE)) else r.deny()
            }
        }
        web.addJavascriptInterface(Linea(), "Linea")
        apri(intent)
    }

    private fun apri(i: Intent) {
        id = i.getStringExtra("id").orEmpty()
        rispondi = i.getBooleanExtra("rispondi", false)
        if (id.isEmpty() || !Prefs.collegato(this)) { finish(); return }
        aperta = this
        pronta = false
        web.loadUrl("https://${Risorse.HOST}/chiamata.html")
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        setIntent(i)
        if (i.getStringExtra("id") == id) { if (i.getBooleanExtra("rispondi", false) && !inLinea) { rispondi = true; if (pronta) provaRisposta() } }
        else if (!inLinea) apri(i)
    }

    private fun microfono() = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private fun provaRisposta() {
        rispondi = false
        if (microfono()) { parti(); return }
        // a telefono bloccato la domanda sul permesso non si vede: prima si sblocca
        getSystemService(KeyguardManager::class.java)?.let { if (it.isKeyguardLocked) it.requestDismissKeyguard(this, null) }
        Prefs.sp(this).edit().putBoolean("microfono_chiesto", true).apply()
        requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), 9)
    }

    override fun onRequestPermissionsResult(q: Int, p: Array<out String>, g: IntArray) {
        super.onRequestPermissionsResult(q, p, g)
        if (microfono()) parti() else js("window.senzaMicrofono && senzaMicrofono()")
    }

    private fun parti() {
        inLinea = true
        Chiamata.gestita(this, id)   // da qui non squilla più
        audio.mode = AudioManager.MODE_IN_COMMUNICATION
        altoparlante(true)
        js("window.rispondi && rispondi()")
    }

    private fun js(s: String) = runOnUiThread { if (pronta && !isDestroyed) web.evaluateJavascript(s, null) }

    @Suppress("DEPRECATION")
    private fun altoparlante(si: Boolean) {
        if (Build.VERSION.SDK_INT >= 31) {
            val d = audio.availableCommunicationDevices
            // cuffie o auricolari collegati vincono sull'orecchio del telefono
            val esterne = listOf(AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_BLE_HEADSET, AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
            val scelto = if (si) d.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
                else d.firstOrNull { it.type in esterne } ?: d.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }
            scelto?.let { audio.setCommunicationDevice(it) }
        } else audio.isSpeakerphoneOn = si
    }

    override fun onDestroy() {
        if (aperta === this) { aperta = null; inLinea = false }
        if (Build.VERSION.SDK_INT >= 31) audio.clearCommunicationDevice()
        audio.mode = AudioManager.MODE_NORMAL
        web.destroy()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() { if (!inLinea) @Suppress("DEPRECATION") super.onBackPressed() }   // in chiamata si chiude solo con il pulsante

    @Suppress("unused")
    private inner class Linea {
        private val c = applicationContext
        @JavascriptInterface fun dati(): String = JSONObject().put("id", id).put("nome", intent.getStringExtra("nome")).put("progetto", Prefs.progetto(c)).put("chiave", Prefs.chiave(c) ?: "")
            .put("firestore", Rete.FIRESTORE).put("lingua", Prefs.t(c, "it", "en")).toString()
        @JavascriptInterface fun rispondi() = runOnUiThread { provaRisposta() }
        @JavascriptInterface fun rifiuta() = runOnUiThread { Chiamata.gestita(c, id); val x = id; Thread { Chiamata.rifiuta(c, x) }.start(); finishAndRemoveTask() }
        @JavascriptInterface fun altoparlante(si: Boolean) = runOnUiThread { this@ChiamataActivity.altoparlante(si) }
        /** riagganciato prima della risposta */
        @JavascriptInterface fun persa() = runOnUiThread { Chiamata.persa(c, id); finishAndRemoveTask() }
        @JavascriptInterface fun chiudi() = runOnUiThread { Chiamata.gestita(c, id); finishAndRemoveTask() }
    }

    companion object {
        @Volatile var inLinea = false
            private set
        @SuppressLint("StaticFieldLeak") private var aperta: ChiamataActivity? = null
        fun chiudi(id: String) { aperta?.let { a -> a.runOnUiThread { if (a.id == id && !inLinea) a.finishAndRemoveTask() } } }
    }
}
