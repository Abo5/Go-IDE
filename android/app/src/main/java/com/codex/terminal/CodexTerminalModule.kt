package com.codex.terminal

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * React Native bridge for the Android terminal session.
 *
 * Mirrors `ios-bridge/CodexTerminal/CodexTerminalModule.swift` 1:1: same
 * promise-based API, same event payload shape. The TS side
 * (`src/native/types.ts → CodexTerminalNative`) couples to neither —
 * it sees the same JSON either way.
 *
 * Implementation note: a real Kotlin `TerminalCore` mirroring
 * `swift-packages/TerminalKit` is the next step; for now we ship a small
 * built-in command set so the JS UI has something to drive in dev. The
 * registry is closed (per ADR-0002) — adding a command requires editing
 * the `dispatch()` switch.
 */
class CodexTerminalModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "CodexTerminalNative"

    private data class Session(
        val id: String,
        val workspaceId: String?,
        val history: MutableList<String> = mutableListOf(),
        val pendingEvents: MutableList<WritableMap> = mutableListOf(),
    )

    private val sessions = ConcurrentHashMap<String, Session>()

    @ReactMethod
    fun startSession(workspaceID: String?, promise: Promise) {
        val id = "term_" + UUID.randomUUID().toString().lowercase()
        sessions[id] = Session(id, workspaceID)
        promise.resolve(id)
    }

    @ReactMethod
    fun executeCommand(sessionID: String, line: String, promise: Promise) {
        val s = sessions[sessionID]
        if (s == null) {
            promise.reject("no_session", "session not found")
            return
        }
        val trimmed = line.trim()
        if (trimmed.isNotEmpty()) s.history.add(trimmed)

        when {
            trimmed.isEmpty() -> {
                s.pendingEvents.add(exitEvent(0))
            }
            trimmed == "clear" -> {
                s.pendingEvents.add(clearEvent())
                s.pendingEvents.add(exitEvent(0))
            }
            trimmed == "history" -> {
                for (h in s.history.dropLast(1)) {
                    s.pendingEvents.add(stdoutEvent(h))
                }
                s.pendingEvents.add(exitEvent(0))
            }
            trimmed.startsWith("echo ") -> {
                s.pendingEvents.add(stdoutEvent(trimmed.removePrefix("echo ")))
                s.pendingEvents.add(exitEvent(0))
            }
            trimmed == "echo" -> {
                s.pendingEvents.add(stdoutEvent(""))
                s.pendingEvents.add(exitEvent(0))
            }
            trimmed == "pwd" -> {
                s.pendingEvents.add(stdoutEvent("/"))
                s.pendingEvents.add(exitEvent(0))
            }
            trimmed == "help" -> {
                s.pendingEvents.add(stdoutEvent("echo, pwd, history, clear, help"))
                s.pendingEvents.add(exitEvent(0))
            }
            else -> {
                s.pendingEvents.add(unknownEvent(trimmed.substringBefore(' ')))
                s.pendingEvents.add(exitEvent(127))
            }
        }
        promise.resolve(null)
    }

    @ReactMethod
    fun pollEvents(sessionID: String, promise: Promise) {
        val s = sessions[sessionID]
        if (s == null) {
            promise.resolve(Arguments.createArray())
            return
        }
        val out: WritableArray = Arguments.createArray()
        synchronized(s) {
            for (evt in s.pendingEvents) {
                out.pushMap(evt)
            }
            s.pendingEvents.clear()
        }
        promise.resolve(out)
    }

    @ReactMethod
    fun cancel(sessionID: String, promise: Promise) {
        // Best-effort: clear pending so the next poll sees nothing.
        sessions[sessionID]?.pendingEvents?.clear()
        promise.resolve(null)
    }

    @ReactMethod
    fun closeSession(sessionID: String, promise: Promise) {
        sessions.remove(sessionID)
        promise.resolve(null)
    }

    // ----- helpers -----
    private fun stdoutEvent(text: String): WritableMap = Arguments.createMap().apply {
        putString("type", "stdout"); putString("text", text)
    }
    private fun clearEvent(): WritableMap = Arguments.createMap().apply {
        putString("type", "clear")
    }
    private fun exitEvent(code: Int): WritableMap = Arguments.createMap().apply {
        putString("type", "exit"); putInt("exitCode", code)
    }
    private fun unknownEvent(name: String): WritableMap = Arguments.createMap().apply {
        putString("type", "unknownCommand"); putString("text", name)
    }
}
