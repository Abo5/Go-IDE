package com.codex

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactNativeHost
import com.facebook.react.ReactPackage
import com.facebook.soloader.SoLoader
import com.codex.actions.CodexActionsPackage
import com.codex.build.CodexCloudBuildPackage
import com.codex.files.CodexFilesPackage
import com.codex.shell.CodexShellPackage
import com.codex.terminal.CodexTerminalPackage
import com.codex.termux.CodexTermuxPackage
import com.codex.widget.CodexWidgetPackage

/**
 * Application bootstrap.
 *
 * RN 0.72 still uses the old `ReactApplication.getReactNativeHost()`
 * Java contract — `DefaultReactNativeHost` (and the kotlin property
 * `reactNativeHost`) only landed in 0.74. We provide the host as a
 * lazy field and expose it through the Java getter.
 */
class MainApplication : Application(), ReactApplication {

    private val mReactNativeHost: ReactNativeHost = object : ReactNativeHost(this) {
        override fun getPackages(): List<ReactPackage> =
            PackageList(this).packages.apply {
                // Codex-specific native modules. Order is irrelevant.
                add(CodexActionsPackage())
                add(CodexCloudBuildPackage())
                add(CodexFilesPackage())
                add(CodexShellPackage())
                add(CodexTerminalPackage())
                add(CodexTermuxPackage())
                add(CodexWidgetPackage())
            }

        override fun getJSMainModuleName(): String = "index"
        override fun getUseDeveloperSupport(): Boolean = BuildConfig.DEBUG
    }

    override fun getReactNativeHost(): ReactNativeHost = mReactNativeHost

    override fun onCreate() {
        super.onCreate()
        SoLoader.init(this, false)
    }
}
