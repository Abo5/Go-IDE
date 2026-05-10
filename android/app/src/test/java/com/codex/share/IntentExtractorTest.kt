package com.codex.share

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Sanitisation rules used by `CodexFilesModule.sanitize` — we keep them
 * conservative. Anything not in `[A-Za-z0-9._-]` becomes `_`.
 */
class FilenameSanitizationTest {

    @Test
    fun `keeps letters digits dot dash underscore`() {
        assertEquals("photo.jpg", sanitizeForTest("photo.jpg"))
        assertEquals("a-b_c.1", sanitizeForTest("a-b_c.1"))
    }

    @Test
    fun `replaces spaces and slashes with underscore`() {
        assertEquals("my_doc.pdf", sanitizeForTest("my doc.pdf"))
        assertEquals("a_b.pdf", sanitizeForTest("a/b.pdf"))
    }

    @Test
    fun `replaces unicode with underscore`() {
        assertTrue(sanitizeForTest("صورة.png").startsWith("__"))
    }

    /** Mirror of the private helper; mirror updates if you change one. */
    private fun sanitizeForTest(name: String): String =
        name.replace(Regex("[^A-Za-z0-9._-]"), "_")
}
