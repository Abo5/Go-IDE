package com.codex.files

import android.content.ContentResolver
import android.net.Uri
import android.webkit.MimeTypeMap
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import java.io.File
import java.util.UUID

/**
 * Stages a shared file into app-private storage so handlers can read it
 * later without re-asking the OS for a content:// URI. Mirrors
 * `ios-bridge/CodexFiles/CodexFilesModule.swift`.
 */
class CodexFilesModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = "CodexFilesNative"

    @ReactMethod
    fun stageSharedFile(sourcePath: String, promise: Promise) {
        try {
            val pointer = stage(Uri.parse(sourcePath))
            promise.resolve(pointer)
        } catch (e: Exception) {
            promise.reject("stage_failed", e.message, e)
        }
    }

    @ReactMethod
    fun listWorkspaceFiles(workspaceID: String, dirPath: String, promise: Promise) {
        // Workspace files are managed by the JS layer; native side just
        // returns an empty array for now. Full integration is Phase 2.
        promise.resolve(Arguments.createArray() as WritableArray)
    }

    /** Internal helper, also called by the share router. */
    fun stageBlocking(uri: Uri): WritableMap = stage(uri)

    private fun stage(uri: Uri): WritableMap {
        val stagingDir = File(ctx.cacheDir, "share-staging").apply { mkdirs() }
        val resolver: ContentResolver = ctx.contentResolver
        val displayName = queryDisplayName(uri) ?: uri.lastPathSegment ?: "shared"
        val mime = mimeTypeFor(uri, displayName)
        val id = "fp_" + UUID.randomUUID().toString().lowercase()
        val target = File(stagingDir, "${id}_${sanitize(displayName)}")

        resolver.openInputStream(uri).use { input ->
            requireNotNull(input) { "could not open content stream for $uri" }
            target.outputStream().use { output -> input.copyTo(output) }
        }

        return Arguments.createMap().apply {
            putString("id", id)
            putString("path", target.absolutePath)
            putString("mime", mime)
            putDouble("sizeBytes", target.length().toDouble())
            putString("displayName", displayName)
            putDouble("stagedAt", System.currentTimeMillis().toDouble())
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        if (uri.scheme != "content") return null
        ctx.contentResolver.query(uri, null, null, null, null)?.use { c ->
            val idx = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME)
            if (idx >= 0 && c.moveToFirst()) return c.getString(idx)
        }
        return null
    }

    private fun mimeTypeFor(uri: Uri, displayName: String): String {
        if (uri.scheme == "content") {
            val r = ctx.contentResolver.getType(uri)
            if (r != null) return r
        }
        val ext = displayName.substringAfterLast('.', "").lowercase()
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
    }

    private fun sanitize(name: String): String = name.replace(Regex("[^A-Za-z0-9._-]"), "_")
}
