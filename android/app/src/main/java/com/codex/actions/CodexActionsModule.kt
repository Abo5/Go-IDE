package com.codex.actions

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.codex.actions.handlers.ImageToPdfHandler
import com.codex.actions.handlers.OcrHandler
import com.codex.actions.handlers.SaveToWorkspaceHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * RN bridge for action dispatch on Android.
 *
 * Mirrors `ios-bridge/CodexActions/CodexActionsModule.swift` 1:1 in JSON
 * shape. Manifests live in JS (`src/core/manifests/`); this module
 * just dispatches by `actionID` to a Kotlin handler when one exists.
 *
 * For actions that the JS side handles (stub handlers for unfamiliar
 * IDs), JS resolves them itself — the native side is only consulted when
 * a handler is registered here. JS never falls through here for stubs.
 */
class CodexActionsModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = "CodexActionsNative"

    private val scope = CoroutineScope(Dispatchers.IO)

    private val handlers: Map<String, (ReadableMap, ReadableMap) -> WritableMap> = mapOf(
        "com.codex.actions.image_to_pdf" to {
            inputs, params -> ImageToPdfHandler(ctx).run(inputs, params)
        },
        "com.codex.actions.ocr_text" to {
            inputs, params -> OcrHandler(ctx).run(inputs, params)
        },
        "com.codex.actions.save_to_workspace" to {
            inputs, params -> SaveToWorkspaceHandler(ctx).run(inputs, params)
        },
    )

    @ReactMethod
    fun list(promise: Promise) {
        // Manifests are JS-side; this endpoint mirrors the iOS bridge,
        // returning an empty list. JS uses BUNDLED_MANIFESTS directly.
        promise.resolve(Arguments.createArray() as WritableArray)
    }

    @ReactMethod
    fun run(
        actionID: String,
        inputs: ReadableMap,
        params: ReadableMap,
        workspaceID: String?,
        promise: Promise,
    ) {
        val handler = handlers[actionID]
        if (handler == null) {
            promise.reject(
                "action_not_native",
                "Action $actionID has no native handler on Android",
            )
            return
        }
        val started = System.currentTimeMillis()
        scope.launch {
            try {
                val outputs = handler(inputs, params)
                val response = Arguments.createMap().apply {
                    putMap("outputs", outputs)
                    putDouble("durationMs", (System.currentTimeMillis() - started).toDouble())
                }
                promise.resolve(response)
            } catch (e: Exception) {
                promise.reject("action_failed", e.message ?: "unknown error", e)
            }
        }
    }
}
