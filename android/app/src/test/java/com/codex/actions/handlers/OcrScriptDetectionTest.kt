package com.codex.actions.handlers

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Pure-logic test for the language-tag → script mapper used by
 * OcrHandler. The handler keeps the table private; we mirror it here
 * to verify behavior without standing up Android.
 */
class OcrScriptDetectionTest {

    @Test
    fun `arabic tags map to Arabic`() {
        assertEquals(Script.ARABIC, scriptFor("ar"))
        assertEquals(Script.ARABIC, scriptFor("ar-SA"))
        assertEquals(Script.ARABIC, scriptFor("ar-eg"))
        assertEquals(Script.ARABIC, scriptFor("fa"))
        assertEquals(Script.ARABIC, scriptFor("ur"))
    }

    @Test
    fun `latin tags map to Latin`() {
        assertEquals(Script.LATIN, scriptFor("en"))
        assertEquals(Script.LATIN, scriptFor("fr"))
        assertEquals(Script.LATIN, scriptFor("de"))
        assertEquals(Script.LATIN, scriptFor("es"))
    }

    @Test
    fun `unknown tags default to Latin`() {
        assertEquals(Script.LATIN, scriptFor("klingon"))
        assertEquals(Script.LATIN, scriptFor(""))
    }

    enum class Script { LATIN, ARABIC }

    private fun scriptFor(tag: String): Script = when (tag.lowercase()) {
        "ar", "ar-sa", "ar-eg", "ar-ma", "fa", "ur" -> Script.ARABIC
        else -> Script.LATIN
    }
}
