package com.codex.shell

import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Embedded shell sessions backed by the Android system `sh`
 * (`/system/bin/sh`, mksh on AOSP). Runs entirely inside Codex's
 * process — no IPC to the Termux app, no separate sandbox. This is
 * Phase 1 of ADR-0008 (embedded-shell strategy):
 *
 *   - Phase 1 (this module): mksh + everything in `/system/bin/`
 *     (ls, cat, mkdir, echo, kill, etc.). No `go`, no `pkg`. Adequate
 *     for browsing the workspace, running scripts that don't need the
 *     toolchain.
 *   - Phase 2 (next): download the Termux bootstrap zip
 *     (`bootstrap-aarch64.zip`, ~4 MB, Apache-2.0 / BSD / GPLv3 mix
 *     per upstream NOTICE) on first use, extract under
 *     `/data/data/com.codex/files/usr/`, and prefer that prefix when
 *     spawning. `pkg install golang` then becomes available.
 *   - Phase 3 (iOS): port iSH's user-mode x86 emulator so the same
 *     Codex shell tab works on iPhone with an Alpine rootfs bundled
 *     in the app target. Tracked separately because of App Store
 *     guideline 2.5.2 implications.
 *
 * The module exposes:
 *   - `start(workdir)` → returns a sessionId. Spawns a `sh -i` (we
 *     intentionally drop `-i` and `--login` to avoid mksh's job-
 *     control quirks; we want a plain interactive shell).
 *   - `write(sessionId, data)` → forwards bytes to the child's stdin.
 *   - `close(sessionId)` → destroys the child + unblocks reader
 *     threads.
 *
 * Output is fanned out via `DeviceEventEmitter` events:
 *   - `codex.shell.stdout`  : `{sessionId, text}`
 *   - `codex.shell.stderr`  : `{sessionId, text}`
 *   - `codex.shell.exit`    : `{sessionId, exitCode}`
 *
 * No PTY yet. Programs that need a TTY (vim, top) will misbehave.
 * The Termux bootstrap path in Phase 2 will pull in libutil's
 * `forkpty(3)` via JNI for that.
 */
class CodexShellModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = "CodexShellNative"

    private val nextId = AtomicInteger(1)
    private val sessions = ConcurrentHashMap<Int, ShellSession>()

    @ReactMethod
    fun start(workdir: String?, promise: Promise) {
        try {
            val id = nextId.getAndIncrement()
            val pb = ProcessBuilder("/system/bin/sh")
                .redirectErrorStream(false)
            if (!workdir.isNullOrEmpty()) {
                pb.directory(java.io.File(workdir))
            }
            // PATH defaults to the Android system PATH. Apps run under
            // a SELinux domain that already grants exec on /system/bin
            // and /system/xbin, so this just works.
            pb.environment()["TERM"] = "dumb"
            pb.environment()["HOME"] = ctx.filesDir.absolutePath

            val proc = pb.start()
            val sess = ShellSession(id, proc)
            sessions[id] = sess

            // Spin up reader threads that fan out to JS. We daemon
            // them so app shutdown doesn't hang on a blocked read.
            startReader(sess, proc.inputStream, "codex.shell.stdout")
            startReader(sess, proc.errorStream, "codex.shell.stderr")
            startWaiter(sess, proc)

            promise.resolve(id)
        } catch (e: Exception) {
            promise.reject("shell_start_failed", e.message ?: "unknown error", e)
        }
    }

    @ReactMethod
    fun write(sessionId: Int, data: String, promise: Promise) {
        try {
            val sess = sessions[sessionId]
                ?: return promise.reject("no_session", "session $sessionId not found")
            // Each call appends a newline so submitting "ls" really runs
            // `ls` instead of waiting for more input. JS callers that want
            // raw bytes (e.g. heredoc bodies) should pre-newline the
            // string themselves.
            sess.writer.write(data)
            if (!data.endsWith("\n")) sess.writer.write("\n")
            sess.writer.flush()
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("shell_write_failed", e.message ?: "unknown error", e)
        }
    }

    @ReactMethod
    fun close(sessionId: Int, promise: Promise) {
        try {
            val sess = sessions.remove(sessionId)
            if (sess == null) {
                promise.resolve(null)
                return
            }
            try {
                sess.writer.close()
            } catch (_: Exception) {}
            sess.process.destroy()
            // SDK 26+: graceful destroy then forcible. Older devices
            // get just destroy() — fine for our use case.
            if (Build.VERSION.SDK_INT >= 26) {
                try {
                    sess.process.destroyForcibly()
                } catch (_: Exception) {}
            }
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("shell_close_failed", e.message ?: "unknown error", e)
        }
    }

    // --- internal -------------------------------------------------------

    private fun startReader(sess: ShellSession, stream: java.io.InputStream, event: String) {
        Thread({
            val reader = BufferedReader(InputStreamReader(stream, Charsets.UTF_8))
            try {
                val buf = CharArray(2048)
                while (true) {
                    val n = reader.read(buf, 0, buf.size)
                    if (n < 0) break
                    val text = String(buf, 0, n)
                    val map = Arguments.createMap()
                    map.putInt("sessionId", sess.id)
                    map.putString("text", text)
                    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit(event, map)
                }
            } catch (_: Exception) {
                // Either closed or process died; let the waiter emit exit.
            }
        }, "codex-shell-${sess.id}-${event.substringAfterLast('.')}")
            .also { it.isDaemon = true }
            .start()
    }

    private fun startWaiter(sess: ShellSession, proc: Process) {
        Thread({
            val code = try {
                proc.waitFor()
            } catch (_: Exception) {
                -1
            }
            val map = Arguments.createMap()
            map.putInt("sessionId", sess.id)
            map.putInt("exitCode", code)
            ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("codex.shell.exit", map)
            sessions.remove(sess.id)
        }, "codex-shell-${sess.id}-waiter")
            .also { it.isDaemon = true }
            .start()
    }

    private class ShellSession(val id: Int, val process: Process) {
        val writer = OutputStreamWriter(process.outputStream, Charsets.UTF_8)
    }
}
