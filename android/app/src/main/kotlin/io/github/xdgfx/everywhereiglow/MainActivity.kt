package io.github.xdgfx.everywhereiglow

import android.app.Activity
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.graphics.Insets
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.JsResult
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.window.OnBackInvokedDispatcher
import java.io.File
import java.io.IOException
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread

/** The page's made-up address. Nothing is ever fetched from it. */
private const val HOME = "https://everywhere-i-glow.invalid/"
private const val EXPORT = 1
private const val IMPORT = 2
private const val EXPORTING = "exporting"

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var files: TripFiles

    /** The backup waiting for the person to choose where it goes. */
    private var exporting: String? = null
    private var importing: ValueCallback<Array<Uri>>? = null

    /** A map from the web version that the page hasn't taken yet. */
    private val arriving = AtomicReference<String?>()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        exporting = savedInstanceState?.getString(EXPORTING)
        files = TripFiles(File(filesDir, "trips"))
        // Reopening from recent apps repeats the last intent, which has been dealt with.
        val again = savedInstanceState != null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
        if (!again) arriving.set(mapIn(intent))
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.page))
        web.settings.javaScriptEnabled = true
        // Only for whether sounds are on, as the map is kept in files.
        web.settings.domStorageEnabled = true
        // So the opening can be heard.
        web.settings.mediaPlaybackRequiresUserGesture = false
        web.addJavascriptInterface(Bridge(), "Android")
        web.webChromeClient = Chrome()
        web.webViewClient = Page()

        val frame = FrameLayout(this)
        frame.addView(web)
        val version = if (BuildConfig.DEBUG) version().also(frame::addView) else null
        frame.setOnApplyWindowInsetsListener { v, insets ->
            // The page draws behind the system bars and is told how big they are. Only the keyboard shrinks it.
            val keyboard = insets.getInsets(WindowInsets.Type.ime()).bottom
            v.setPadding(0, 0, 0, keyboard)
            version?.translationY = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout()).top.toFloat()
            WindowInsets.Builder(insets).setInsets(WindowInsets.Type.ime(), Insets.NONE).build()
        }
        setContentView(frame)

        onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) {
            web.evaluateJavascript("goBack()") { went -> if (went != "true") moveTaskToBack(true) }
        }
        web.loadUrl(HOME)
    }

    private fun mapIn(intent: Intent) = intent.data?.takeIf { it.scheme == "everywhereiglow" }?.lastPathSegment

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        arriving.set(mapIn(intent) ?: return)
        web.evaluateJavascript("dispatchEvent(new Event('arrived'))", null)
    }

    /** Which debug build this is, faintly in the top corner. Touches go through it to the page. */
    private fun version() = TextView(this).apply {
        text = "${BuildConfig.VERSION_NAME} debug"
        textSize = 10f
        setTextColor(Color.argb(110, 253, 240, 234))
        importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
        val side = (14 * resources.displayMetrics.density).toInt()
        setPadding(side, 0, side, 0)
        layoutParams = FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(EXPORTING, exporting)
    }

    @Deprecated("The replacement needs a library")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        val uri = data?.data?.takeIf { resultCode == RESULT_OK }
        when (requestCode) {
            EXPORT -> {
                val text = exporting
                exporting = null
                if (uri != null && text != null) save(text, uri)
            }
            IMPORT -> {
                importing?.onReceiveValue(uri?.let { arrayOf(it) })
                importing = null
            }
        }
    }

    /** Off the main thread, because the chosen place can be a slow one such as Drive. */
    private fun save(text: String, uri: Uri) = thread {
        val saved = try {
            (contentResolver.openOutputStream(uri, "wt") ?: throw IOException("No stream for the chosen file"))
                .use { it.write(text.toByteArray()) }
            true
        } catch (_: Exception) {
            // The file stays, because it may be an older backup that is still good.
            false
        }
        exported(saved)
    }

    private fun exported(saved: Boolean) = runOnUiThread {
        web.evaluateJavascript("dispatchEvent(new CustomEvent('exported', { detail: $saved }))", null)
    }

    /** What the page can call, as `window.Android`; its shape is in src/trips.ts. Exceptions reach the page as errors. */
    private inner class Bridge {
        @JavascriptInterface
        fun read(slot: String): String? = files.read(slot)

        @JavascriptInterface
        fun write(text: String) = files.write(text)

        @JavascriptInterface
        fun setAside(slot: String) = files.setAside(slot)

        /** Whether the phone is on silent, which by itself only quietens calls and notifications. */
        @JavascriptInterface
        fun silent(): Boolean = getSystemService(AudioManager::class.java).ringerMode == AudioManager.RINGER_MODE_SILENT

        /** Whether anything is already playing, such as their own music. */
        @JavascriptInterface
        fun playing(): Boolean = getSystemService(AudioManager::class.java).isMusicActive

        /** Taps along with the page, if the phone's touch feedback is on. */
        @JavascriptInterface
        fun feel(what: String) = runOnUiThread {
            web.performHapticFeedback(
                when (what) {
                    "tick" -> HapticFeedbackConstants.CLOCK_TICK
                    "light" -> HapticFeedbackConstants.LONG_PRESS
                    "sticker" -> HapticFeedbackConstants.CONFIRM
                    "land" -> HapticFeedbackConstants.CONTEXT_CLICK
                    "dark" -> HapticFeedbackConstants.REJECT
                    else -> return@runOnUiThread
                }
            )
        }

        @JavascriptInterface
        fun arrived(): String? = arriving.getAndSet(null)

        @JavascriptInterface
        fun export(name: String, text: String) = runOnUiThread {
            if (exporting != null) return@runOnUiThread
            exporting = text
            val create = Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json")
                .putExtra(Intent.EXTRA_TITLE, name)
            try {
                startActivityForResult(create, EXPORT)
            } catch (_: ActivityNotFoundException) {
                exporting = null
                exported(false)
            }
        }
    }

    private inner class Chrome : WebChromeClient() {
        /** Android's own version is titled with the page's made-up address. */
        override fun onJsConfirm(view: WebView, url: String, message: String, result: JsResult): Boolean {
            AlertDialog.Builder(this@MainActivity)
                .setMessage(message)
                .setPositiveButton(android.R.string.ok) { _, _ -> result.confirm() }
                .setNegativeButton(android.R.string.cancel) { _, _ -> result.cancel() }
                .setOnCancelListener { result.cancel() }
                .show()
            return true
        }

        override fun onShowFileChooser(
            view: WebView, chosen: ValueCallback<Array<Uri>>, params: FileChooserParams
        ): Boolean {
            importing?.onReceiveValue(null)
            importing = chosen
            // Any type, because some places lose a backup's JSON type and it would be greyed out.
            val open = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
            try {
                startActivityForResult(open, IMPORT)
            } catch (_: ActivityNotFoundException) {
                importing = null
                return false
            }
            return true
        }
    }

    private inner class Page : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
            if (request.url.toString() == HOME) WebResourceResponse("text/html", "utf-8", assets.open("index.html"))
            else WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), "".byteInputStream())

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
            } catch (_: ActivityNotFoundException) {
            }
            return true
        }
    }
}
