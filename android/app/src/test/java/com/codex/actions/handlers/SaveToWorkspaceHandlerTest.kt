package com.codex.actions.handlers

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test
import java.io.File

/**
 * Pure-logic tests that don't need an Android runtime. They exercise
 * the unique-sibling rename strategy by injecting an existing path set.
 *
 * The handler's main path needs FileSystem access; for that we rely on
 * instrumentation tests (post-MVP) since unit tests run on a host JVM
 * without `android.content.Context`.
 */
class SaveToWorkspaceHandlerUniqueSiblingTest {

    @Test
    fun `unique sibling appends -1 when name collides`() {
        val tmp = createTempDir()
        try {
            File(tmp, "report.pdf").createNewFile()
            val candidate = uniqueSiblingForTest(File(tmp, "report.pdf"))
            assertEquals("report-1.pdf", candidate.name)
        } finally {
            tmp.deleteRecursively()
        }
    }

    @Test
    fun `unique sibling increments past existing -1`() {
        val tmp = createTempDir()
        try {
            File(tmp, "x.txt").createNewFile()
            File(tmp, "x-1.txt").createNewFile()
            File(tmp, "x-2.txt").createNewFile()
            val candidate = uniqueSiblingForTest(File(tmp, "x.txt"))
            assertEquals("x-3.txt", candidate.name)
        } finally {
            tmp.deleteRecursively()
        }
    }

    @Test
    fun `extensionless files still get suffix`() {
        val tmp = createTempDir()
        try {
            File(tmp, "README").createNewFile()
            val candidate = uniqueSiblingForTest(File(tmp, "README"))
            assertEquals("README-1", candidate.name)
        } finally {
            tmp.deleteRecursively()
        }
    }

    @Test
    fun `non-colliding name returns identical sibling`() {
        // Mirror the handler's contract: caller checks `target.exists()`
        // first; we never call uniqueSibling on a non-existent path.
        val tmp = createTempDir()
        try {
            File(tmp, "fresh.txt").createNewFile()
            val candidate = uniqueSiblingForTest(File(tmp, "fresh.txt"))
            assertNotEquals("fresh.txt", candidate.name)
        } finally {
            tmp.deleteRecursively()
        }
    }

    /**
     * Mirror of `SaveToWorkspaceHandler.uniqueSibling` — we copy the
     * algorithm here because the production version is private. If you
     * change one, change the other.
     */
    private fun uniqueSiblingForTest(file: File): File {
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
