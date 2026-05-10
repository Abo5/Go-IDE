package com.codex.actions.handlers

import android.content.Context
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import java.io.File

/**
 * Native handler for `com.codex.actions.save_to_workspace`.
 *
 * Workspaces live in JS-managed storage; on Android we keep a parallel
 * file under app-private storage so handlers that need a file path
 * (PDF, OCR) can find them. JS-side `WorkspaceStore` is the source of
 * truth for metadata.
 */
class SaveToWorkspaceHandler(private val ctx: Context) {
    fun run(inputs: ReadableMap, params: ReadableMap): WritableMap {
        val src = inputs.getMap("file")
            ?: throw IllegalArgumentException("saveToWorkspace: 'file' input is required")
        val srcPath = src.getString("path")
            ?: throw IllegalArgumentException("saveToWorkspace: file.path is required")
        val displayName = src.getString("displayName") ?: File(srcPath).name

        val subfolder = params.getString("subfolder")
        val overwrite = params.hasKey("overwrite") && params.getBoolean("overwrite")

        val workspaceRoot = File(ctx.filesDir, "workspaces").apply { mkdirs() }
        val targetDir = if (subfolder.isNullOrEmpty())
            workspaceRoot
        else
            File(workspaceRoot, subfolder).apply { mkdirs() }

        var target = File(targetDir, displayName)
        if (target.exists() && !overwrite) {
            target = uniqueSibling(target)
        }
        File(srcPath).copyTo(target, overwrite = overwrite)

        return Arguments.createMap().apply {
            putMap("savedFile", Arguments.createMap().apply {
                putString("id", src.getString("id") ?: "fp_saved")
                putString("path", target.absolutePath)
                putString("mime", src.getString("mime") ?: "application/octet-stream")
                putDouble("sizeBytes", target.length().toDouble())
                putString("displayName", target.name)
                putDouble("stagedAt", System.currentTimeMillis().toDouble())
            })
        }
    }

    private fun uniqueSibling(file: File): File {
        val base = file.nameWithoutExtension
        val ext = if (file.extension.isEmpty()) "" else "." + file.extension
        var n = 1
        var candidate: File
        do {
            candidate = File(file.parentFile, "$base-$n$ext")
            n++
        } while (candidate.exists() && n < 1000)
        return candidate
    }
}
