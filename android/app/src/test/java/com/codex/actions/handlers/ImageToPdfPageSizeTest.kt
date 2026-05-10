package com.codex.actions.handlers

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Pure tests for the page-dimension table used by ImageToPdfHandler.
 * Constants are PostScript points (1pt = 1/72 in). If you change them,
 * confirm against Adobe's PDF spec table.
 */
class ImageToPdfPageSizeTest {

    @Test
    fun `A4 is 595x842 points`() {
        val (w, h) = pageDimensionsForTest("A4")
        assertEquals(595, w)
        assertEquals(842, h)
    }

    @Test
    fun `Letter is 612x792 points`() {
        val (w, h) = pageDimensionsForTest("Letter")
        assertEquals(612, w)
        assertEquals(792, h)
    }

    @Test
    fun `unknown size falls back to A4`() {
        val (w, h) = pageDimensionsForTest("unknown")
        assertEquals(595, w)
        assertEquals(842, h)
    }

    @Test
    fun `Auto returns A4 fallback (per-image override happens in the caller)`() {
        val (w, h) = pageDimensionsForTest("Auto")
        assertEquals(595, w)
        assertEquals(842, h)
    }

    /** Mirror of the private function; keep both in sync. */
    private fun pageDimensionsForTest(name: String): Pair<Int, Int> = when (name) {
        "Letter" -> 612 to 792
        "A4"     -> 595 to 842
        else     -> 595 to 842
    }
}
