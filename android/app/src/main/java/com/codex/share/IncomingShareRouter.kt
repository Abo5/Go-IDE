package com.codex.share

import android.app.Activity
import android.content.Intent
import android.net.Uri
import com.codex.files.CodexFilesModule
import com.facebook.react.ReactApplication
import com.facebook.react.modules.core.DeviceEventManagerModule
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * Receives `ACTION_SEND` / `ACTION_SEND_MULTIPLE` intents and forwards
 * them to JS. Stages each item via `CodexFilesModule.stage`, mints a
 * one-shot share token, and emits a Linking event so the JS-side
 * `useDeepLinkRouter` opens `ShareImportScreen` with that token.
 *
 * Production wires a small in-memory token store inside RN via
 * `DeviceEventEmitter`. We pass the staged file pointers along with the
 * token so JS can resolve them without an extra round-trip.
 */
object IncomingShareRouter {
    private const val EVENT = "codex.shareReceived"

    fun consume(activity: Activity, intent: Intent?) {
        if (intent == null) return
        val items = extractStreams(intent) ?: return
        if (items.isEmpty()) return

        val app = activity.application as? ReactApplication ?: return
        val reactCtx = app.reactNativeHost.reactInstanceManager.currentReactContext ?: return

        val files = JSONArray()
        val filesModule = reactCtx.getNativeModule(CodexFilesModule::class.java)
        for (uri in items) {
            try {
                val pointer = filesModule?.stageBlocking(uri) ?: continue
                files.put(pointer.toJSON())
            } catch (_: Exception) {
                // skip files we can't stage; one bad item shouldn't kill the share
            }
        }

        if (files.length() == 0) return
        val token = "tok_" + UUID.randomUUID().toString().lowercase()
        val payload = JSONObject().apply {
            put("token", token)
            put("files", files)
        }
        reactCtx
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit(EVENT, payload.toString())
    }

    @Suppress("DEPRECATION")
    private fun extractStreams(intent: Intent): List<Uri>? {
        // Note: the type-safe IntentCompat.getParcelableExtra(intent, key,
        // Uri::class.java) only landed in androidx.core 1.10. We pin to
        // an older transitive version (via core-splashscreen 1.0.1), so
        // fall back to the legacy untyped getParcelableExtra. The
        // unchecked-cast is safe — Android always returns a Uri here.
        return when (intent.action) {
            Intent.ACTION_SEND -> {
                val one = intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
                if (one != null) listOf(one) else null
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
                    ?.toList()
            }
            else -> null
        }
    }

    /** Tiny extension to convert a WritableMap to JSON shape we agreed on. */
    private fun com.facebook.react.bridge.WritableMap.toJSON(): JSONObject {
        // The bridge emits JSON-serializable maps already; but
        // `WritableMap` doesn't implement Map<>, so we project field-by-
        // field. Keep this in sync with `CodexFilesModule.stage`'s output.
        val o = JSONObject()
        o.put("id", getString("id"))
        o.put("path", getString("path"))
        o.put("mime", getString("mime"))
        o.put("sizeBytes", getDouble("sizeBytes").toLong())
        o.put("displayName", getString("displayName"))
        o.put("stagedAt", getDouble("stagedAt").toLong())
        return o
    }
}
