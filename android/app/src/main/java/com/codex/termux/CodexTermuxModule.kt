package com.codex.termux

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.atomic.AtomicInteger

/**
 * Bridge to the Termux app on Android. Provides four operations:
 *
 *   - `isInstalled()` — true if `com.termux` is on the device.
 *   - `open()` — launches Termux's main activity (foreground).
 *   - `runCommand(...)` — fire-and-forget RUN_COMMAND intent. Useful
 *     when the user just wants to drop into a command they can
 *     interact with manually inside Termux.
 *   - `runCommandAndCapture(...)` — same intent, plus a PendingIntent
 *     so Termux ships back stdout/stderr/exitCode when the command
 *     finishes. Requires Termux 0.118+. The result is delivered as
 *     a `codex.termuxResult` `DeviceEventEmitter` event keyed by the
 *     `runId` returned synchronously, so the JS layer can correlate.
 *
 * Caller must hold `com.termux.permission.RUN_COMMAND` (declared in
 * the manifest) and the Termux user must enable
 * `allow-external-apps=true` in `~/.termux/termux.properties`.
 *
 * See https://github.com/termux/termux-app for upstream contracts.
 */
class CodexTermuxModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = "CodexTermuxNative"

    private val termuxPkg = "com.termux"
    private val runCommandClass = "com.termux.app.RunCommandService"
    private val runCommandAction = "com.termux.RUN_COMMAND"

    /** Action we register with our own BroadcastReceiver so Termux can
     * deliver results back. The runId discriminator goes into the
     * intent's data Uri so multiple in-flight commands don't collide. */
    private val resultActionPrefix = "com.codex.termux.RESULT"

    /** Monotonic counter so each call gets a unique correlation key. */
    private val runIdCounter = AtomicInteger(1)

    /** Outstanding receivers, keyed by runId, so we can unregister
     * when the result arrives (or on a timeout fallback). */
    private val pending = mutableMapOf<Int, BroadcastReceiver>()

    @ReactMethod
    fun isInstalled(promise: Promise) {
        try {
            ctx.packageManager.getPackageInfo(termuxPkg, 0)
            promise.resolve(true)
        } catch (_: PackageManager.NameNotFoundException) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun open(promise: Promise) {
        val pm = ctx.packageManager
        val intent = pm.getLaunchIntentForPackage(termuxPkg)
        if (intent != null) {
            intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK
            ctx.startActivity(intent)
            promise.resolve("opened")
            return
        }
        val fdroid = Intent(
            Intent.ACTION_VIEW,
            Uri.parse("https://f-droid.org/packages/$termuxPkg/"),
        ).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
        try {
            ctx.startActivity(fdroid)
            promise.resolve("install_redirect")
        } catch (e: Exception) {
            promise.reject("termux_unavailable", "Termux is not installed and F-Droid couldn't be opened", e)
        }
    }

    @ReactMethod
    fun runCommand(
        command: String,
        commandArgs: ReadableArray?,
        background: Boolean,
        promise: Promise,
    ) {
        try {
            val intent = buildRunIntent(command, commandArgs, background)
            startTermuxService(intent)
            val result: WritableMap = Arguments.createMap()
            result.putString("status", "dispatched")
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("run_command_failed", e.message ?: "unknown error", e)
        }
    }

    /**
     * Fire RUN_COMMAND with a result PendingIntent so Termux replies
     * with stdout/stderr/exitCode. Returns the runId to correlate the
     * future `codex.termuxResult` event with the call site.
     *
     * `background = true` is implied — Termux only echoes stdout when
     * running headless. If you want the user to see the command in a
     * Termux session, use `runCommand(...)` instead.
     */
    @ReactMethod
    fun runCommandAndCapture(
        command: String,
        commandArgs: ReadableArray?,
        workdir: String?,
        promise: Promise,
    ) {
        try {
            val runId = runIdCounter.getAndIncrement()
            val resultAction = "$resultActionPrefix.$runId"
            registerResultReceiver(runId, resultAction)

            val intent = buildRunIntent(command, commandArgs, true)
            if (workdir != null && workdir.isNotEmpty()) {
                intent.putExtra("com.termux.RUN_COMMAND_WORKDIR", workdir)
            }
            // Tell Termux to broadcast the result back to us. The
            // receiving intent is built via getBroadcast so Termux
            // (running in a different UID) is allowed to fire it.
            val resultIntent = Intent(resultAction).setPackage(ctx.packageName)
            val flags =
                if (Build.VERSION.SDK_INT >= 23) {
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                } else {
                    PendingIntent.FLAG_UPDATE_CURRENT
                }
            val pi = PendingIntent.getBroadcast(ctx, runId, resultIntent, flags)
            intent.putExtra("com.termux.RUN_COMMAND_PENDING_INTENT", pi)

            startTermuxService(intent)
            val out: WritableMap = Arguments.createMap()
            out.putInt("runId", runId)
            out.putString("status", "dispatched")
            promise.resolve(out)
        } catch (e: Exception) {
            promise.reject("run_command_failed", e.message ?: "unknown error", e)
        }
    }

    // --- internal -------------------------------------------------------

    /**
     * Start Termux's RunCommandService. On Android 8+ a plain `startService`
     * to another app's service throws "Not allowed to start service … app is
     * in background" because of background-execution limits. Termux's
     * RunCommandService immediately promotes itself with `startForeground`,
     * so the correct call is `startForegroundService` on API 26+.
     */
    private fun startTermuxService(intent: Intent) {
        if (Build.VERSION.SDK_INT >= 26) {
            ctx.startForegroundService(intent)
        } else {
            ctx.startService(intent)
        }
    }

    private fun buildRunIntent(
        command: String,
        commandArgs: ReadableArray?,
        background: Boolean,
    ): Intent {
        val intent = Intent(runCommandAction)
        intent.component = ComponentName(termuxPkg, runCommandClass)
        intent.putExtra("com.termux.RUN_COMMAND_PATH", command)
        if (commandArgs != null) {
            val arr = Array(commandArgs.size()) { i -> commandArgs.getString(i) ?: "" }
            intent.putExtra("com.termux.RUN_COMMAND_ARGUMENTS", arr)
        }
        intent.putExtra("com.termux.RUN_COMMAND_BACKGROUND", background)
        intent.putExtra("com.termux.RUN_COMMAND_SESSION_ACTION", "0")
        return intent
    }

    private fun registerResultReceiver(runId: Int, action: String) {
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(_ctx: Context?, intent: Intent?) {
                if (intent == null) return
                val map = Arguments.createMap()
                map.putInt("runId", runId)

                // Termux ships the result inside a Bundle keyed by
                // `com.termux.service.result_data_bundle`. The exact
                // sub-keys are stable across recent versions.
                val bundle: Bundle? = intent.getBundleExtra("result")
                    ?: intent.getBundleExtra("com.termux.service.result_data_bundle")
                if (bundle != null) {
                    map.putString("stdout", bundle.getString("stdout", ""))
                    map.putString("stderr", bundle.getString("stderr", ""))
                    map.putInt("exitCode", bundle.getInt("exitCode", -1))
                    val errMsg = bundle.getString("errmsg")
                    if (!errMsg.isNullOrEmpty()) {
                        map.putString("errorMessage", errMsg)
                    }
                } else {
                    // Fallback: some older builds put fields on the
                    // intent root.
                    map.putString("stdout", intent.getStringExtra("stdout") ?: "")
                    map.putString("stderr", intent.getStringExtra("stderr") ?: "")
                    map.putInt("exitCode", intent.getIntExtra("exitCode", -1))
                }

                ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    .emit("codex.termuxResult", map)

                val r = pending.remove(runId)
                if (r != null) {
                    try {
                        ctx.unregisterReceiver(r)
                    } catch (_: IllegalArgumentException) {
                        // already unregistered
                    }
                }
            }
        }
        pending[runId] = receiver
        val filter = IntentFilter(action)
        if (Build.VERSION.SDK_INT >= 33) {
            // RECEIVER_NOT_EXPORTED so only our own PendingIntent (and
            // by extension Termux firing it via that PI) can deliver.
            ctx.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        } else {
            ctx.registerReceiver(receiver, filter)
        }
    }
}
