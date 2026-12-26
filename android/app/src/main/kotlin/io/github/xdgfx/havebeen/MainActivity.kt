package io.github.xdgfx.havebeen

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.view.WindowInsets
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import java.io.File
import java.io.InputStream

/** Trips are stored against this origin, so changing it loses them. Nothing is ever fetched from it. */
private const val HOME = "https://have-been.invalid/"

class MainActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.webChromeClient = WebChromeClient()
        web.webViewClient = Page()

        val frame = FrameLayout(this)
        frame.addView(web)
        frame.setOnApplyWindowInsetsListener { v, insets ->
            val i = insets.getInsets(
                WindowInsets.Type.ime()
            )
            v.setPadding(i.left, i.top, i.right, i.bottom)
            WindowInsets.CONSUMED
        }
        setContentView(frame)

        onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) {
            web.evaluateJavascript(CLOSE_SHEET) { closed -> if (closed != "true") moveTaskToBack(true) }
        }
        web.loadUrl(HOME)
    }

    private inner class Page : WebViewClient() {
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
            if (request.url.toString() == HOME) WebResourceResponse("text/html", "utf-8", page())
            else WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), "".byteInputStream())

        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            try {
                startActivity(Intent(Intent.ACTION_VIEW, request.url))
            } catch (_: ActivityNotFoundException) {
            }
            return true
        }
    }

    /** Debug builds prefer a page pushed over USB, so trying a new look needs no reinstall. */
    private fun page(): InputStream {
        val pushed = File(filesDir, "index.html")
        return if (BuildConfig.DEBUG && pushed.exists()) pushed.inputStream() else assets.open("index.html")
    }

    private companion object {
        const val CLOSE_SHEET =
            "window.goBack()"
    }
}
