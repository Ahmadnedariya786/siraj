package com.siraj.app.widgets.dailyhadith

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.util.Log
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import com.siraj.app.R
import com.siraj.app.widgets.dailyhadith.HadithBundle
import com.siraj.app.widgets.WidgetDeeplink
import com.siraj.app.widgets.WidgetForegroundService
import com.siraj.app.widgets.WidgetPrefs
import com.siraj.app.widgets.WidgetRefreshWorker
import com.siraj.app.widgets.WidgetStyleHelper
import com.siraj.app.widgets.WidgetSyncScheduler
import com.siraj.app.widgets.WidgetWatchdogWorker

/**
 * Daily Hadith Widget (4×2)
 *
 * Shows:
 *  - Source chip ("Sahih Bukhari 1:1")
 *  - Grade badge (color-coded: Sahih=emerald, Hasan=gold, Daif=red)
 *  - Arabic hadith (RTL, Amiri Quran font)
 *  - Translation
 *  - Narrator row
 *
 * Tap → deep-link to /hadith?collection=X&book=N&number=N
 */
class DailyHadithWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "DailyHadithWidget"
        const val ACTION_CYCLE_HADITH = "com.siraj.app.widgets.CYCLE_HADITH"

        fun cycleNextHadith(context: Context) {
            try {
                val list = HadithBundle.loadAll(context)
                if (list.isEmpty()) return
                val currentIdx = WidgetPrefs.getHadithIndex(context)
                val baseIdx = if (currentIdx >= 0) currentIdx else (java.util.Calendar.getInstance().get(java.util.Calendar.DAY_OF_YEAR) % list.size)
                val nextIdx = (baseIdx + 1) % list.size
                WidgetPrefs.saveHadithIndex(context, nextIdx)

                val nextHadith = list[nextIdx]
                val oldPayload = WidgetPrefs.getDailyContent(context)
                val newPayload = if (oldPayload != null) {
                    oldPayload.copy(hadith = nextHadith)
                } else {
                    com.siraj.app.widgets.DailyContentPayload(
                        ayah = com.siraj.app.widgets.AyahContent(
                            arabic = "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا • إِنَّ مَعَ الْعُسْرِ يُسْرًا",
                            translation = "For indeed, with hardship [will be] ease. Indeed, with hardship [will be] ease.",
                            transliteration = "",
                            reference = "Al-Inshirah 94:5-6",
                            surahNumber = 94,
                            ayahNumber = 5
                        ),
                        hadith = nextHadith,
                        locale = "en"
                    )
                }
                WidgetPrefs.saveDailyContent(context, newPayload)

                val mgr = AppWidgetManager.getInstance(context)
                val ids = mgr.getAppWidgetIds(android.content.ComponentName(context, DailyHadithWidget::class.java))
                ids.forEach { updateWidget(context, mgr, it) }
            } catch (t: Throwable) {
                Log.e(TAG, "cycleNextHadith error", t)
            }
        }

        fun updateWidget(context: Context, mgr: AppWidgetManager, appWidgetId: Int) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_daily_hadith)

                // ─── 1. Customizer Styles (Editorial Luxury Card) ───
                val prayerPayload = WidgetPrefs.getPrayerPayload(context)
                val style = WidgetStyleHelper.parseConfig(context, prayerPayload, System.currentTimeMillis(), appWidgetId)
                val bgBitmap = WidgetStyleHelper.renderEditorialBackgroundBitmap(
                    surfaceStyle = style.surfaceStyle,
                    themeHex = style.themeHex,
                    opacityPercent = style.opacity,
                    accentHex = style.accentHex,
                    contrastGuardActive = style.contrastGuardActive
                )
                views.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)

                // ─── 2. Data Content (Auto-rotates at Midnight via 7-day dateKey queue) ───
                val payload = WidgetPrefs.getDailyContent(context)
                val todayKey = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
                val hadith = payload?.resolveTodayHadith(todayKey) ?: HadithBundle.getFallbackHadith(context)

                // Source + grade
                views.setTextViewText(R.id.widget_hadith_source, hadith.source.ifEmpty { context.getString(R.string.widget_hadith_source_default) })
                views.setTextViewText(R.id.widget_hadith_grade, hadith.grade.ifEmpty { context.getString(R.string.widget_hadith_grade_default) })
                applyGradeColor(context, views, hadith.grade)

                // Arabic + translation + narrator
                views.setTextViewText(R.id.widget_hadith_arabic, hadith.arabic.ifEmpty { context.getString(R.string.widget_hadith_arabic_default) })
                views.setTextViewText(R.id.widget_hadith_translation, hadith.translation.ifEmpty { context.getString(R.string.widget_hadith_translation_default) })

                val narratorDisplay = if (hadith.narrator.isBlank()) {
                    context.getString(R.string.widget_hadith_narrator_default)
                } else {
                    context.getString(R.string.widget_hadith_narrator_format, hadith.narrator)
                }
                views.setTextViewText(R.id.widget_hadith_narrator, narratorDisplay)

                // ─── 3. Swatches & Colors ───
                try {
                    val accentCol = Color.parseColor(style.accentHex)
                    val textCol = Color.parseColor(style.textHex)
                    val subCol = Color.parseColor(style.subHex)

                    views.setTextColor(R.id.widget_hadith_title_bar, accentCol)
                    views.setTextColor(R.id.widget_hadith_source, accentCol)
                    views.setTextColor(R.id.widget_hadith_arabic, textCol)
                    views.setTextColor(R.id.widget_hadith_translation, subCol)
                    views.setTextColor(R.id.widget_hadith_narrator, subCol)
                } catch (_: Throwable) {}
                views.setImageViewResource(R.id.widget_brand_seal, com.siraj.app.SirajIconHelper.getWidgetSealIconRes(context))

                // Stale badge permanently gone
                views.setViewVisibility(R.id.widget_stale_badge, View.GONE)
                views.setViewVisibility(R.id.widget_hadith_grade, View.GONE)

                // ─── 4. Font Scaling ───
                val scaledArabic = (19f * style.fontScale / 100f).coerceIn(15f, 26f)
                views.setTextViewTextSize(R.id.widget_hadith_arabic, TypedValue.COMPLEX_UNIT_SP, scaledArabic)

                val scaledTrans = (12f * style.fontScale / 100f).coerceIn(10f, 16f)
                views.setTextViewTextSize(R.id.widget_hadith_translation, TypedValue.COMPLEX_UNIT_SP, scaledTrans)

                // ─── 5. Tap → Home Screen Widgets Customisation ───
                val pi = WidgetDeeplink.toWidgetSettingsPendingIntent(context, 105)
                views.setOnClickPendingIntent(R.id.widget_root, pi)

                // ─── 6. 1-Tap ↻ Refresh / Cycle Hadith Button ───
                val cycleIntent = Intent(context, DailyHadithWidget::class.java).apply {
                    action = ACTION_CYCLE_HADITH
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, intArrayOf(appWidgetId))
                }
                val cyclePi = PendingIntent.getBroadcast(
                    context,
                    appWidgetId * 10 + 4,
                    cycleIntent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
                views.setOnClickPendingIntent(R.id.widget_btn_refresh, cyclePi)

                mgr.updateAppWidget(appWidgetId, views)
            } catch (t: Throwable) {
                Log.e(TAG, "Critical error updating DailyHadithWidget $appWidgetId", t)
            }
        }

        private fun applyGradeColor(context: Context, views: RemoteViews, grade: String) {
            try {
                val colorRes = when (grade.lowercase()) {
                    "sahih" -> R.color.widget_grade_sahih
                    "hasan" -> R.color.widget_grade_hasan
                    "daif", "da'if" -> R.color.widget_grade_daif
                    else -> R.color.widget_grade_sahih
                }
                views.setTextColor(R.id.widget_hadith_grade, androidx.core.content.ContextCompat.getColor(context, colorRes))
            } catch (t: Throwable) {
                Log.w(TAG, "Failed to apply grade color", t)
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_CYCLE_HADITH) {
            cycleNextHadith(context)
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        try {
            appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
        } catch (t: Throwable) {
            Log.e(TAG, "onUpdate fatal error", t)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: android.os.Bundle
    ) {
        try {
            val minWidth = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)
            val minHeight = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)
            val maxWidth = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)
            val maxHeight = newOptions.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)

            Log.d(TAG, "Widget resized: min=${minWidth}x${minHeight}, max=${maxWidth}x${maxHeight}")
            updateWidget(context, appWidgetManager, appWidgetId)
        } catch (t: Throwable) {
            Log.e(TAG, "onAppWidgetOptionsChanged error", t)
        }
    }

    override fun onEnabled(context: Context) {
        try {
            WidgetForegroundService.start(context)
            WidgetRefreshWorker.enqueuePeriodic(context)
            WidgetSyncScheduler.scheduleNextTransition(context)
            WidgetWatchdogWorker.enqueuePeriodic(context)
            Log.d(TAG, "Widget enabled")
        } catch (t: Throwable) {
            Log.e(TAG, "onEnabled error", t)
        }
    }

    override fun onDisabled(context: Context) {
        try {
            WidgetWatchdogWorker.cancelIfNoWidgets(context)
            if (!WidgetForegroundService.hasActiveWidgets(context)) {
                WidgetForegroundService.stop(context)
            }
            Log.d(TAG, "Widget disabled")
        } catch (t: Throwable) {
            Log.e(TAG, "onDisabled error", t)
        }
    }
}
