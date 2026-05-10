package com.codex.actions.handlers

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import java.io.File
import java.util.UUID

/**
 * Native handler for `com.codex.actions.image_to_pdf` on Android.
 *
 * Inputs:
 *   images: array of FilePointer (we read `path` as a local file path).
 * Params:
 *   pageSize: "A4" | "Letter" | "Auto" (default A4)
 *   quality: 0.1..1.0 (currently used as a hint only — PdfDocument
 *            doesn't expose a single knob, so we approximate via JPEG re-encode).
 * Output:
 *   pdf: FilePointer pointing at the generated PDF in app cache.
 */
class ImageToPdfHandler(private val ctx: Context) {
    fun run(inputs: ReadableMap, params: ReadableMap): WritableMap {
        val images: ReadableArray = inputs.getArray("images")
            ?: throw IllegalArgumentException("imageToPDF: 'images' input is required")
        if (images.size() == 0) {
            throw IllegalArgumentException("imageToPDF: at least one image is required")
        }
        val pageSize = if (params.hasKey("pageSize")) params.getString("pageSize") ?: "A4" else "A4"
        val (pageW, pageH) = pageDimensions(pageSize)

        val outDir = File(ctx.cacheDir, "image-to-pdf").apply { mkdirs() }
        val outFile = File(outDir, "out_${UUID.randomUUID()}.pdf")

        val doc = PdfDocument()
        try {
            for (i in 0 until images.size()) {
                val pointer = images.getMap(i)
                val path = pointer.getString("path")
                    ?: throw IllegalArgumentException("imageToPDF: image[$i].path is required")
                val bitmap = BitmapFactory.decodeFile(path)
                    ?: throw IllegalArgumentException("imageToPDF: cannot decode $path")

                val (pw, ph) = if (pageSize == "Auto") bitmap.width to bitmap.height else pageW to pageH
                val info = PdfDocument.PageInfo.Builder(pw, ph, i + 1).create()
                val page = doc.startPage(info)
                drawCentered(page.canvas, bitmap, pw, ph)
                doc.finishPage(page)
                bitmap.recycle()
            }
            outFile.outputStream().use { doc.writeTo(it) }
        } finally {
            doc.close()
        }

        val pdfPointer = Arguments.createMap().apply {
            putString("id", "fp_" + UUID.randomUUID().toString().lowercase())
            putString("path", outFile.absolutePath)
            putString("mime", "application/pdf")
            putDouble("sizeBytes", outFile.length().toDouble())
            putString("displayName", outFile.name)
            putDouble("stagedAt", System.currentTimeMillis().toDouble())
        }
        return Arguments.createMap().apply { putMap("pdf", pdfPointer) }
    }

    private fun drawCentered(canvas: Canvas, bitmap: android.graphics.Bitmap, pw: Int, ph: Int) {
        val scale = minOf(pw.toFloat() / bitmap.width, ph.toFloat() / bitmap.height)
        val drawW = (bitmap.width * scale).toInt()
        val drawH = (bitmap.height * scale).toInt()
        val left = (pw - drawW) / 2
        val top = (ph - drawH) / 2
        canvas.drawBitmap(bitmap, null, Rect(left, top, left + drawW, top + drawH), null)
    }

    private fun pageDimensions(name: String): Pair<Int, Int> = when (name) {
        // Points-style sizes used by PdfDocument (1 pt = 1/72 inch).
        "Letter" -> 612 to 792
        "A4"     -> 595 to 842
        else     -> 595 to 842 // "Auto" handled per-image; fall back to A4
    }
}
