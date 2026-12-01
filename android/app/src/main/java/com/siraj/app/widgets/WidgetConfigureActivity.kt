package com.siraj.app.widgets

import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import android.util.Log
import androidx.appcompat.app.AppCompatActivity

/**
 * Widget Configuration Activity (Per-Instance Long-Press Reconfigure)
 *
 * When the user long-presses any Siraj home-screen widget and taps "Configure"
 * (or pins a widget that invokes APPWIDGET_CONFIGURE), this activity derives the
 * widgetType + instanceId and opens MainActivity -> /settings/widgets with that
 * exact instance pre-selected so every widget instance can hold its own swatch,
 * surface, opacity, tick mode, and layout toggles.
 */
class WidgetConfigureActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "WidgetConfigureActivity"
        const val EXTRA_WIDGET_ID = "widget_id"
        const val EXTRA_WIDGET_TYPE = "widget_type"

        fun normalizeProviderToTypeKey(providerSimpleName: String): String {
            val raw = providerSimpleName.removeSuffix("Widget").lowercase()
            return when {
                raw.contains("nextprayer") -> "next_prayer"
                raw.contains("circularclock") -> "circular_clock"
                raw.contains("compactstrip") -> "compact_strip"
                raw.contains("qiblacompass") || raw.contains("qibla") -> "qibla_compass"
                raw.contains("ramadan") -> "ramadan_countdown"
                raw.contains("dailynames") || raw.contains("names") -> "daily_names"
                raw.contains("dailyayah") -> "daily_ayah"
                raw.contains("dailyhadith") -> "daily_hadith"
                raw.contains("quranprogress") -> "quran_progress"
                raw.contains("tasbeeh") -> "tasbeeh"
                else -> "next_prayer"
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        var widgetId = intent.getIntExtra(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        )
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            widgetId = intent.getIntExtra(EXTRA_WIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        }

        val rawType = intent.getStringExtra(EXTRA_WIDGET_TYPE)
            ?: deriveWidgetType(widgetId)
            ?: "next_prayer"
        val normalizedType = normalizeProviderToTypeKey(rawType)

        if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
            try {
                // Ensure the launcher commits/keeps the widget while handing off to React WidgetSettings
                val result = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
                setResult(RESULT_OK, result)

                // Ensure an initial instance entry exists so WidgetSettings sees it immediately
                if (WidgetPrefs.getInstanceConfig(this, widgetId) == null) {
                    val base = WidgetPrefs.getWidgetStyleConfig(this) ?: "{}"
                    WidgetPrefs.saveInstanceConfig(this, widgetId, normalizedType, base)
                }

                startActivity(WidgetDeeplink.toConfigureInstanceIntent(this, widgetId, normalizedType))
                Log.i(TAG, "Opened WidgetSettings for instanceId=$widgetId type=$normalizedType")
            } catch (t: Throwable) {
                Log.e(TAG, "Failed launching per-instance WidgetSettings", t)
            }
        }
        finish()
    }

    private fun deriveWidgetType(appWidgetId: Int): String? {
        if (appWidgetId <= 0) return null
        val info = AppWidgetManager.getInstance(this).getAppWidgetInfo(appWidgetId) ?: return null
        return info.provider.className.substringAfterLast('.')
    }
}
