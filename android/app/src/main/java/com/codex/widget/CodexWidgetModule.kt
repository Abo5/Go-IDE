package com.codex.widget

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * RN bridge that lets the JS layer keep the home-screen widget in sync.
 *
 * The widget itself is a `RemoteViews`-based provider (no JS at run
 * time). JS calls `updateRecentWorkspace(id, name)` whenever the user's
 * active workspace changes; we persist the metadata into the widget's
 * SharedPreferences and trigger an `APPWIDGET_UPDATE` so any installed
 * widgets re-render with the new content.
 *
 * The widget intentionally stores **only** id + display name — nothing
 * the user wouldn't want surfaced on a lock-screen widget peek.
 */
class CodexWidgetModule(private val ctx: ReactApplicationContext) :
    ReactContextBaseJavaModule(ctx) {

    override fun getName(): String = "CodexWidgetNative"

    @ReactMethod
    fun updateRecentWorkspace(id: String, name: String, promise: Promise) {
        try {
            val prefs = ctx.getSharedPreferences(
                RecentWorkspaceWidget.PREFS_NAME, Context.MODE_PRIVATE,
            )
            prefs.edit().apply {
                putString(RecentWorkspaceWidget.KEY_ID, id)
                putString(RecentWorkspaceWidget.KEY_NAME, name)
                putLong(RecentWorkspaceWidget.KEY_UPDATED_AT, System.currentTimeMillis())
                apply()
            }
            triggerWidgetUpdate(ctx)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("widget_update_failed", e.message, e)
        }
    }

    @ReactMethod
    fun clearRecentWorkspace(promise: Promise) {
        try {
            val prefs = ctx.getSharedPreferences(
                RecentWorkspaceWidget.PREFS_NAME, Context.MODE_PRIVATE,
            )
            prefs.edit().clear().apply()
            triggerWidgetUpdate(ctx)
            promise.resolve(null)
        } catch (e: Exception) {
            promise.reject("widget_clear_failed", e.message, e)
        }
    }

    private fun triggerWidgetUpdate(context: Context) {
        val mgr = AppWidgetManager.getInstance(context)
        val ids = mgr.getAppWidgetIds(
            ComponentName(context, RecentWorkspaceWidget::class.java),
        )
        if (ids.isNotEmpty()) {
            // Use the broadcast path so the provider's onUpdate runs in
            // its own process if it had been killed.
            val intent = android.content.Intent(context, RecentWorkspaceWidget::class.java)
            intent.action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
            intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            context.sendBroadcast(intent)
        }
    }
}
