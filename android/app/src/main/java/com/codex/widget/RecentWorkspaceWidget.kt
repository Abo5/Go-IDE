package com.codex.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.widget.RemoteViews
import com.codex.MainActivity
import com.codex.R

/**
 * "Recent Workspace" home-screen widget.
 *
 * The JS layer writes the current workspace name + id into a shared
 * preferences file (`codex.widget`) whenever the active workspace
 * changes. Calling `AppWidgetManager.notifyAppWidgetViewDataChanged`
 * from JS triggers `onUpdate` here, which renders the cached state.
 *
 * Tapping the widget opens the app at `codex://workspace?id=<id>`,
 * routed by `useDeepLinkRouter` to the Workspace screen. We avoid
 * keeping any of the workspace contents in widget storage — only the
 * id + display name — to keep the widget process light and
 * background-restart safe.
 */
class RecentWorkspaceWidget : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        val prefs: SharedPreferences = context.getSharedPreferences(
            PREFS_NAME, Context.MODE_PRIVATE,
        )
        val name = prefs.getString(KEY_NAME, null) ?: "No workspace yet"
        val id = prefs.getString(KEY_ID, "") ?: ""
        val updatedAt = prefs.getLong(KEY_UPDATED_AT, 0L)

        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_recent_workspace).apply {
                setTextViewText(R.id.widget_workspace_name, name)
                setTextViewText(
                    R.id.widget_workspace_meta,
                    if (updatedAt == 0L) "Tap to open Codex"
                    else "Updated " + relativeTime(updatedAt),
                )
                setOnClickPendingIntent(
                    R.id.widget_root,
                    openAppPendingIntent(context, id),
                )
            }
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }

    /**
     * Builds a PendingIntent that opens MainActivity with the
     * `codex://workspace?id=<id>` deep link. We use FLAG_IMMUTABLE
     * (Android 12+ requirement) and a unique requestCode per id so
     * multiple widgets pointing at different workspaces don't collide.
     */
    private fun openAppPendingIntent(context: Context, id: String): PendingIntent {
        val data = Uri.parse("codex://workspace?id=" + Uri.encode(id))
        val intent = Intent(Intent.ACTION_VIEW, data, context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        return PendingIntent.getActivity(
            context,
            id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /** Coarse "X minutes ago" formatter. We avoid per-locale plurals
     *  for now — refine when JS-side i18n table is wired into native. */
    private fun relativeTime(updatedAtMs: Long): String {
        val deltaMs = (System.currentTimeMillis() - updatedAtMs).coerceAtLeast(0)
        val minutes = deltaMs / 60_000
        return when {
            minutes < 1   -> "just now"
            minutes < 60  -> "${minutes}m ago"
            minutes < 1440 -> "${minutes / 60}h ago"
            else          -> "${minutes / 1440}d ago"
        }
    }

    companion object {
        const val PREFS_NAME = "codex.widget"
        const val KEY_ID = "workspace.id"
        const val KEY_NAME = "workspace.name"
        const val KEY_UPDATED_AT = "workspace.updatedAt"
    }
}
