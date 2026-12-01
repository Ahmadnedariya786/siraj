package com.siraj.app.widgets.dailynames

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.util.Log
import android.util.TypedValue
import android.widget.RemoteViews
import com.siraj.app.R
import com.siraj.app.widgets.PrayerPayload
import com.siraj.app.widgets.WidgetDeeplink
import com.siraj.app.widgets.WidgetForegroundService
import com.siraj.app.widgets.WidgetPrefs
import com.siraj.app.widgets.WidgetRefreshWorker
import com.siraj.app.widgets.WidgetStyleHelper
import com.siraj.app.widgets.WidgetSyncScheduler
import com.siraj.app.widgets.WidgetTickCoordinator
import com.siraj.app.widgets.WidgetWatchdogWorker
import org.json.JSONArray
import java.util.Calendar
import java.util.TimeZone

/**
 * Daily Asma-ul-Husna Widget (2×2)
 *
 * Rotates daily through the 99 Names of Allah (loaded offline from assets/widget_names.json)
 * anchored to Fajr prayer time rather than midnight, displaying Arabic calligraphy,
 * transliteration, meaning, and deep-linking to /names-of-allah on tap.
 */
class DailyNamesWidget : AppWidgetProvider() {

    data class NameItem(
        val number: Int,
        val arabic: String,
        val transliteration: String,
        val meaning: String
    )

    companion object {
        private const val TAG = "DailyNamesWidget"
        private var cachedNames: List<NameItem>? = null

        private val FALLBACK_NAME = NameItem(
            number = 1,
            arabic = "الرَّحْمَنُ",
            transliteration = "Ar-Rahman",
            meaning = "The Most Gracious"
        )

        private fun loadNames(context: Context): List<NameItem> {
            cachedNames?.let { if (it.isNotEmpty()) return it }
            return try {
                val raw = context.assets.open("widget_names.json").bufferedReader().use { it.readText() }
                val arr = JSONArray(raw)
                val list = ArrayList<NameItem>(arr.length())
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    list.add(
                        NameItem(
                            number = obj.optInt("number", i + 1),
                            arabic = obj.optString("arabic", ""),
                            transliteration = obj.optString("transliteration", ""),
                            meaning = obj.optString("meaning", "")
                        )
                    )
                }
                if (list.isNotEmpty()) {
                    cachedNames = list
                    list
                } else {
                    listOf(FALLBACK_NAME)
                }
            } catch (t: Throwable) {
                Log.w(TAG, "Failed reading widget_names.json fallback", t)
                listOf(FALLBACK_NAME)
            }
        }

        /**
         * Selects the daily Name rotated strictly at Fajr.
         * Before today's Fajr timestamp, keeps yesterday's Name active.
         */
        fun resolveFajrRotatedIndex(payload: PrayerPayload?, totalCount: Int, nowMs: Long = System.currentTimeMillis()): Int {
            if (totalCount <= 1) return 0
            val tz = TimeZone.getDefault()
            val localDays = (nowMs + tz.getOffset(nowMs)) / 86_400_000L
            val fajrMs = payload?.prayers?.firstOrNull { it.name.contains("fajr", true) }?.time
            val effectiveDay = if (fajrMs != null && nowMs < fajrMs) localDays - 1 else localDays
            return (((effectiveDay % totalCount) + totalCount) % totalCount).toInt()
        }

        fun updateWidget(context: Context, mgr: AppWidgetManager, appWidgetId: Int) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_daily_names)
                val now = System.currentTimeMillis()
                val payload = WidgetPrefs.getPrayerPayload(context)
                val style = WidgetStyleHelper.parseConfig(context, payload, now, appWidgetId)

                views.setImageViewBitmap(
                    R.id.widget_bg_image,
                    WidgetStyleHelper.renderBackgroundBitmap(
                        surfaceStyle = style.surfaceStyle,
                        themeHex = style.themeHex,
                        opacityPercent = style.opacity,
                        accentHex = style.accentHex,
                        contrastGuardActive = style.contrastGuardActive
                    )
                )

                val names = loadNames(context)
                val idx = resolveFajrRotatedIndex(payload, names.size, now)
                val item = names.getOrElse(idx) { FALLBACK_NAME }

                val accentCol = Color.parseColor(style.accentHex)
                val textCol = Color.parseColor(style.textHex)
                val subCol = Color.parseColor(style.subHex)

                views.setTextViewText(R.id.widget_name_number, "#${item.number} / 99")
                views.setTextViewText(R.id.widget_name_arabic, item.arabic)
                views.setTextViewText(R.id.widget_name_translit, item.transliteration)
                views.setTextViewText(R.id.widget_name_meaning, item.meaning)
                views.setTextViewText(R.id.widget_name_cta, "Tap to open 99 Names")

                views.setTextColor(R.id.widget_name_number, accentCol)
                views.setTextColor(R.id.widget_names_header, subCol)
                views.setTextColor(R.id.widget_name_arabic, accentCol)
                views.setTextColor(R.id.widget_name_translit, textCol)
                views.setTextColor(R.id.widget_name_meaning, subCol)
                views.setTextColor(R.id.widget_name_cta, accentCol)

                val scaledArSp = (25f * style.fontScale / 100f).coerceIn(20f, 30f)
                views.setTextViewTextSize(R.id.widget_name_arabic, TypedValue.COMPLEX_UNIT_SP, scaledArSp)

                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetDeeplink.toNamesPendingIntent(context, 910 + appWidgetId)
                )

                mgr.updateAppWidget(appWidgetId, views)
            } catch (t: Throwable) {
                Log.e(TAG, "Error updating DailyNamesWidget $appWidgetId", t)
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val act = intent.action ?: return
        if (act == "com.siraj.app.WIDGET_REFRESH" || act == Intent.ACTION_DATE_CHANGED || act == Intent.ACTION_TIME_CHANGED) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, DailyNamesWidget::class.java))
            ids.forEach { updateWidget(context, mgr, it) }
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetRefreshWorker.enqueuePeriodic(context)
        WidgetRefreshWorker.enqueueImmediate(context)
        WidgetSyncScheduler.scheduleNextTransition(context)
        WidgetTickCoordinator.scheduleNextTick(context)
        WidgetForegroundService.start(context)
        WidgetWatchdogWorker.enqueuePeriodic(context)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        if (!WidgetForegroundService.hasActiveWidgets(context)) {
            WidgetForegroundService.stop(context)
        }
    }
}
