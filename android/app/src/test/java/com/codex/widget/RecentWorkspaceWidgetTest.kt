package com.codex.widget

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Pure-logic test for the relative-time formatter the widget uses.
 * The widget itself isn't testable on the host JVM (it needs Android
 * services); we extract the algorithm into a mirrored function.
 */
class RecentWorkspaceWidgetRelativeTimeTest {

    @Test
    fun `under one minute is just now`() {
        assertEquals("just now", relativeTimeForTest(now() - 30_000))
        assertEquals("just now", relativeTimeForTest(now()))
    }

    @Test
    fun `minutes resolution`() {
        assertEquals("5m ago", relativeTimeForTest(now() - 5 * 60_000))
        assertEquals("59m ago", relativeTimeForTest(now() - 59 * 60_000))
    }

    @Test
    fun `hours resolution`() {
        assertEquals("1h ago", relativeTimeForTest(now() - 60 * 60_000))
        assertEquals("23h ago", relativeTimeForTest(now() - 23L * 60 * 60_000))
    }

    @Test
    fun `days resolution`() {
        assertEquals("1d ago", relativeTimeForTest(now() - 24L * 60 * 60_000))
        assertEquals("3d ago", relativeTimeForTest(now() - 3L * 24 * 60 * 60_000))
    }

    @Test
    fun `future timestamps clamp to just now`() {
        assertEquals("just now", relativeTimeForTest(now() + 60_000))
    }

    private fun now(): Long = System.currentTimeMillis()

    /** Mirror of `RecentWorkspaceWidget.relativeTime`. */
    private fun relativeTimeForTest(updatedAtMs: Long): String {
        val deltaMs = (System.currentTimeMillis() - updatedAtMs).coerceAtLeast(0)
        val minutes = deltaMs / 60_000
        return when {
            minutes < 1   -> "just now"
            minutes < 60  -> "${minutes}m ago"
            minutes < 1440 -> "${minutes / 60}h ago"
            else          -> "${minutes / 1440}d ago"
        }
    }
}
