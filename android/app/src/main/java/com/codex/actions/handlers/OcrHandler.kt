package com.codex.actions.handlers

import android.content.Context
import android.graphics.BitmapFactory
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

/**
 * Native handler for `com.codex.actions.ocr_text`.
 *
 * Currently runs ML Kit's Latin text recognizer for all input. Google
 * does not publish a script-specific Arabic recognizer artifact (the
 * family includes Latin/Chinese/Devanagari/Japanese/Korean as of
 * 2026); Arabic OCR support is tracked as a post-MVP item — likely a
 * Tesseract JNI wrapper or wait for ML Kit to ship Arabic. The
 * `languages` param is currently a hint that the JS layer can use to
 * decide whether to even attempt OCR; the native handler ignores it.
 *
 * `autoDetect` is also accepted but a no-op until we have a second
 * recognizer to fall through to.
 */
class OcrHandler(private val ctx: Context) {

    fun run(inputs: ReadableMap, params: ReadableMap): WritableMap {
        val src = inputs.getMap("source")
            ?: throw IllegalArgumentException("ocr: 'source' input is required")
        val path = src.getString("path")
            ?: throw IllegalArgumentException("ocr: source.path is required")

        val bitmap = BitmapFactory.decodeFile(path)
            ?: throw IllegalArgumentException("ocr: cannot decode $path")
        val image = InputImage.fromBitmap(bitmap, 0)

        val text = recognize(image)

        bitmap.recycle()
        return Arguments.createMap().apply { putString("text", text) }
    }

    private fun recognize(image: InputImage): String {
        val recognizer: TextRecognizer =
            TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        return runBlocking {
            suspendCancellableCoroutine { cont ->
                recognizer.process(image)
                    .addOnSuccessListener { result -> cont.resume(result.text) }
                    .addOnFailureListener { e -> cont.resumeWithException(e) }
            }
        }
    }
}
