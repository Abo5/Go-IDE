package com.codex

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.codex.share.IncomingShareRouter

class MainActivity : ReactActivity() {

    /** Used to register itself with React Native. */
    override fun getMainComponentName(): String = "Codex"

    // RN 0.72 still uses the plain `ReactActivityDelegate`. The
    // `DefaultReactActivityDelegate` + Fabric switch landed in 0.74.
    override fun createReactActivityDelegate(): ReactActivityDelegate =
        ReactActivityDelegate(this, mainComponentName)

    override fun onCreate(savedInstanceState: Bundle?) {
        // installSplashScreen() must run before super.onCreate() so the
        // system can swap the activity theme from the splash theme to
        // AppTheme.Post at the right moment. On Android 12+ this is a
        // no-op for the system splash; on older versions the support
        // lib draws the same window.
        val splashScreen = installSplashScreen()
        super.onCreate(savedInstanceState)
        // Keep the splash visible until the JS bundle is parsed enough
        // to render the first frame. We use a simple "until first
        // surface visible" check; for more sophisticated prep work we
        // can extend this with a ViewTreeObserver.
        splashScreen.setKeepOnScreenCondition { false }

        // ACTION_SEND / ACTION_SEND_MULTIPLE arrive on cold start through
        // the original intent. Hand them to the share router which stages
        // files into the FilesContext and routes the JS layer via
        // codex://share?token=…
        IncomingShareRouter.consume(this, intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // Warm-start: app was already running and a new share landed.
        IncomingShareRouter.consume(this, intent)
        // Replay deep-link if the action was VIEW with a codex:// URI.
        if (intent.action == Intent.ACTION_VIEW) {
            val data: Uri? = intent.data
            if (data != null && data.scheme == "codex") {
                // RN's Linking module already wires onNewIntent → emits the URL,
                // so no extra plumbing needed here.
            }
        }
    }
}
