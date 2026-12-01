package com.siraj.app.widgets.tasbeeh

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import android.util.TypedValue
import android.widget.RemoteViews
import com.siraj.app.R
import com.siraj.app.widgets.WidgetDeeplink
import com.siraj.app.widgets.WidgetForegroundService
import com.siraj.app.widgets.WidgetPrefs
import com.siraj.app.widgets.WidgetStyleHelper
import com.siraj.app.widgets.WidgetSyncScheduler
import com.siraj.app.widgets.WidgetWatchdogWorker

/**
 * Interactive Tasbeeh Counter Widget (2×2)
 *
 * Behavior:
 *  - Tap center counter / "+1" button -> atomic native increment via [TasbeehReceiver]
 *  - Tap corner "↺" button -> reset session count via [TasbeehReceiver]
 *  - Tap top Dhikr chip or outer card -> open Siraj Home Screen Widgets Customisation
 */
class TasbeehWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "TasbeehWidget"

        const val ACTION_INCREMENT = "com.siraj.app.TASBEEH_INCREMENT"
        const val ACTION_RESET = "com.siraj.app.TASBEEH_RESET"
        const val ACTION_OPEN_APP = "com.siraj.app.TASBEEH_OPEN_APP"

        const val EXTRA_APPWIDGET_IDS = "appWidgetIds"

        fun updateWidget(context: Context, mgr: AppWidgetManager, appWidgetId: Int) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_tasbeeh)

                // ─── 1. Customizer Styles (Background & High-DPI Ring) ───
                val prayerPayload = WidgetPrefs.getPrayerPayload(context)
                val style = WidgetStyleHelper.parseConfig(context, prayerPayload, System.currentTimeMillis(), appWidgetId)
                val bgBitmap = WidgetStyleHelper.renderBackgroundBitmap(
                    surfaceStyle = style.surfaceStyle,
                    themeHex = style.themeHex,
                    opacityPercent = style.opacity,
                    accentHex = style.accentHex,
                    contrastGuardActive = style.contrastGuardActive
                )
                views.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)

                // ─── 2. Data State ───
                val state = WidgetPrefs.getTasbeehState(context)
                val target = state.targetPerSession.coerceAtLeast(1)
                val progressFraction = (state.sessionCount.toFloat() / target.toFloat()).coerceIn(0f, 1f)

                val ringBitmap = WidgetStyleHelper.renderProgressRingBitmap(
                    sizePx = 280,
                    progressPercent = progressFraction,
                    accentHex = style.accentHex
                )
                views.setImageViewBitmap(R.id.widget_target_ring, ringBitmap)

                views.setTextViewText(R.id.widget_dhikr_name, arabicDhikr(state.currentDhikr))
                views.setTextViewText(R.id.widget_count, state.sessionCount.toString())
                views.setTextViewText(R.id.widget_target, "/ $target")
                views.setTextViewText(R.id.widget_total_today, context.getString(R.string.widget_tasbeeh_total_today_format, state.totalCount))

                // ─── 3. Swatches & Colors ───
                try {
                    val accentCol = Color.parseColor(style.accentHex)
                    val textCol = Color.parseColor(style.textHex)
                    val subCol = Color.parseColor(style.subHex)

                    views.setTextColor(R.id.widget_dhikr_name, accentCol)
                    views.setTextColor(R.id.widget_count, textCol)
                    views.setTextColor(R.id.widget_target, subCol)
                    views.setTextColor(R.id.widget_btn_increment, accentCol)
                    views.setTextColor(R.id.widget_total_today, subCol)
                    views.setTextColor(R.id.widget_reset, subCol)
                } catch (_: Throwable) {}

                // ─── 4. Font Scaling ───
                val scaledCount = (24f * style.fontScale / 100f).coerceIn(18f, 28f)
                views.setTextViewTextSize(R.id.widget_count, TypedValue.COMPLEX_UNIT_SP, scaledCount)

                // ─── 5. Tap-to-open Siraj Widget Settings on outer card & top dhikr title ───
                val widgetSettingsPi = WidgetDeeplink.toWidgetSettingsPendingIntent(context, 107)
                views.setOnClickPendingIntent(R.id.widget_root, widgetSettingsPi)
                views.setOnClickPendingIntent(R.id.widget_dhikr_name, widgetSettingsPi)

                // ─── 6. Interactive "+1" Increment Intent on counter area & "+1" pill ───
                val incIntent = Intent(context, TasbeehReceiver::class.java).apply {
                    action = ACTION_INCREMENT
                    putExtra(EXTRA_APPWIDGET_IDS, intArrayOf(appWidgetId))
                }
                val incPi = PendingIntent.getBroadcast(
                    context,
                    appWidgetId * 10 + 1,
                    incIntent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
                views.setOnClickPendingIntent(R.id.widget_count_area, incPi)
                views.setOnClickPendingIntent(R.id.widget_btn_increment, incPi)

                // ─── 7. Corner "↺" Reset Intent ───
                val resetIntent = Intent(context, TasbeehReceiver::class.java).apply {
                    action = ACTION_RESET
                    putExtra(EXTRA_APPWIDGET_IDS, intArrayOf(appWidgetId))
                }
                val resetPi = PendingIntent.getBroadcast(
                    context,
                    appWidgetId * 10 + 2,
                    resetIntent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
                views.setOnClickPendingIntent(R.id.widget_reset, resetPi)

                mgr.updateAppWidget(appWidgetId, views)
            } catch (t: Throwable) {
                Log.e(TAG, "Critical error updating TasbeehWidget $appWidgetId", t)
            }
        }

        fun updateAllWidgets(context: Context) {
            try {
                val mgr = AppWidgetManager.getInstance(context)
                val ids = mgr.getAppWidgetIds(ComponentName(context, TasbeehWidget::class.java))
                ids.forEach { updateWidget(context, mgr, it) }
            } catch (t: Throwable) {
                Log.e(TAG, "updateAllWidgets failed", t)
            }
        }

        fun hapticTick(context: Context, completed: Boolean = false) {
            try {
                if (completed) {
                    vibrate(context, longArrayOf(0, 50, 30, 50), -1)
                } else {
                    vibrate(context, longArrayOf(0, 20), -1)
                }
            } catch (e: Exception) {
                Log.w(TAG, "Haptic failed", e)
            }
        }

        private fun vibrate(context: Context, pattern: LongArray, repeat: Int) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                    val effect = VibrationEffect.createWaveform(pattern, repeat)
                    vm?.defaultVibrator?.vibrate(effect)
                } else {
                    @Suppress("DEPRECATION")
                    val v = context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        val effect = VibrationEffect.createWaveform(pattern, repeat)
                        v?.vibrate(effect)
                    } else {
                        @Suppress("DEPRECATION")
                        v?.vibrate(pattern, repeat)
                    }
                }
            } catch (t: Throwable) {
                Log.w(TAG, "Vibrate exception", t)
            }
        }

        private fun arabicDhikr(dhikr: String): String {
            return when {
                dhikr.contains("Subhan", ignoreCase = true) -> "سُبْحَانَ اللهِ"
                dhikr.contains("Hamd", ignoreCase = true) -> "الْحَمْدُ لِلَّهِ"
                dhikr.contains("Akbar", ignoreCase = true) -> "اللهُ أَكْبَرُ"
                dhikr.contains("ilaha", ignoreCase = true) -> "لَا إِلٰهَ إِلَّا اللهُ"
                else -> "سُبْحَانَ اللهِ"
            }
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        try {
            appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
        } catch (t: Throwable) {
            Log.e(TAG, "onUpdate fatal error", t)
        }
    }

    override fun onEnabled(context: Context) {
        try {
            WidgetForegroundService.start(context)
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
