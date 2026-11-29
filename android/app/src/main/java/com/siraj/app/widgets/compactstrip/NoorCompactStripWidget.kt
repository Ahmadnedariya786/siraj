package com.siraj.app.widgets.compactstrip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.SystemClock
import android.util.Log
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import com.siraj.app.R
import com.siraj.app.widgets.DayPrayerSchedule
import com.siraj.app.widgets.PrayerEntry
import com.siraj.app.widgets.PrayerPayload
import com.siraj.app.widgets.WidgetAlarmScheduler
import com.siraj.app.widgets.WidgetDeeplink
import com.siraj.app.widgets.WidgetForegroundService
import com.siraj.app.widgets.WidgetPrefs
import com.siraj.app.widgets.WidgetStyleHelper
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * NoorCompactStripWidget (4×1 / 4×2 Resizable Flagship 6-Prayer Strip)
 *
 * - 20dp rounded container with subtle 1dp hairline border (Pure OLED / Frosted / Theme)
 * - 3-zone header: Bold Gregorian Date + City | Live <Chronometer> countdown pill | Synced Hijri + ↻
 * - Architectural 1dp hairline divider
 * - 6 equal-weight slots (Fajr | Sunrise | Dhuhr | Asr | Maghrib | Isha) with luminous Active Pill,
 *   high-contrast Sunrise/Makruh pill, 68% dimmed passed slots & bottom 2.5dp progress bar
 */
class NoorCompactStripWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "NoorCompactStripWidget"
        const val ACTION_WIDGET_REFRESH = "com.siraj.app.WIDGET_REFRESH"

        private data class SlotViewIds(
            val slotId: String,
            val titleCase: String,
            val pillBgId: Int,
            val dotId: Int,
            val nameId: Int,
            val timeId: Int
        )

        private data class LuminousPillColors(
            val pillBgColor: Int,
            val inkColor: Int,
            val dotColor: Int
        )

        private fun resolveActivePillColors(preset: String): LuminousPillColors {
            return when (preset.lowercase()) {
                "white", "pure-white" -> LuminousPillColors(
                    pillBgColor = Color.parseColor("#F8FAFC"),
                    inkColor = Color.parseColor("#090D16"),
                    dotColor = Color.parseColor("#0F172A")
                )
                "parchment", "warm-parchment" -> LuminousPillColors(
                    pillBgColor = Color.parseColor("#FDF6E2"),
                    inkColor = Color.parseColor("#140F08"),
                    dotColor = Color.parseColor("#A87C32")
                )
                "mint", "madinah-mint" -> LuminousPillColors(
                    pillBgColor = Color.parseColor("#ECFDF5"),
                    inkColor = Color.parseColor("#06281E"),
                    dotColor = Color.parseColor("#059669")
                )
                "sapphire", "sapphire-ice" -> LuminousPillColors(
                    pillBgColor = Color.parseColor("#F0F9FF"),
                    inkColor = Color.parseColor("#082032"),
                    dotColor = Color.parseColor("#0284C7")
                )
                "rose", "velvet-rose" -> LuminousPillColors(
                    pillBgColor = Color.parseColor("#FFF1F2"),
                    inkColor = Color.parseColor("#2A0812"),
                    dotColor = Color.parseColor("#E11D48")
                )
                else -> LuminousPillColors(
                    pillBgColor = Color.parseColor("#FDF8EB"),
                    inkColor = Color.parseColor("#0B101B"),
                    dotColor = Color.parseColor("#B48914")
                )
            }
        }

        private fun withAlpha(color: Int, alphaFraction: Float): Int {
            val a = (alphaFraction.coerceIn(0f, 1f) * 255f).toInt()
            return Color.argb(a, Color.red(color), Color.green(color), Color.blue(color))
        }

        private fun getDefaultPrayerPayload(): PrayerPayload {
            val now = System.currentTimeMillis()
            fun makePrayerTime(hour: Int, min: Int): Long {
                val c = java.util.Calendar.getInstance()
                c.set(java.util.Calendar.HOUR_OF_DAY, hour)
                c.set(java.util.Calendar.MINUTE, min)
                c.set(java.util.Calendar.SECOND, 0)
                c.set(java.util.Calendar.MILLISECOND, 0)
                return c.timeInMillis
            }

            val prayers = listOf(
                PrayerEntry("Fajr", makePrayerTime(5, 45), "05:45"),
                PrayerEntry("Sunrise", makePrayerTime(7, 5), "07:05"),
                PrayerEntry("Dhuhr", makePrayerTime(12, 29), "12:29"),
                PrayerEntry("Asr", makePrayerTime(16, 16), "04:16"),
                PrayerEntry("Maghrib", makePrayerTime(17, 55), "05:55"),
                PrayerEntry("Isha", makePrayerTime(19, 12), "07:12")
            )

            var nextIdx = 0
            for (i in prayers.indices) {
                if (prayers[i].time > now) {
                    nextIdx = i
                    break
                }
            }

            val greg = try {
                SimpleDateFormat("EEE, MMM d", Locale.US).format(Date(now))
            } catch (_: Throwable) {
                "Sun, Nov 29"
            }

            return PrayerPayload(
                prayers = prayers,
                nextPrayerIndex = nextIdx,
                hijriDate = WidgetStyleHelper.computeFallbackHijri(),
                gregorianDate = greg,
                locationLabel = "Chhāpi, India",
                madhab = "HANAFI",
                calculationMethod = "Karachi",
                currentTime24h = "12:29",
                lastUpdated = now
            )
        }

        fun updateWidget(context: Context, mgr: AppWidgetManager, appWidgetId: Int) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_compact_strip)

                val rawPayload = WidgetPrefs.getPrayerPayload(context)
                val payload = if (rawPayload == null || rawPayload.prayers.isEmpty()) {
                    getDefaultPrayerPayload()
                } else {
                    rawPayload
                }

                val style = WidgetStyleHelper.parseConfig(context)
                val now = System.currentTimeMillis()

                // 1. Luxury 20dp Rounded Surface Bitmap
                val bgBitmap = WidgetStyleHelper.renderStripBackgroundBitmap(
                    surfaceStyle = style.surfaceStyle,
                    themeHex = style.themeHex,
                    opacityPercent = style.opacity,
                    accentHex = style.accentHex
                )
                views.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)

                // 2. Resolve Active Prayer & Today's Pre-computed Schedule
                val allDayPrayers = mutableListOf<Pair<PrayerEntry, DayPrayerSchedule?>>()
                if (payload.upcomingDays.isNotEmpty()) {
                    for (day in payload.upcomingDays) {
                        for (p in day.prayers) {
                            allDayPrayers.add(Pair(p, day))
                        }
                    }
                } else {
                    for (p in payload.prayers) {
                        allDayPrayers.add(Pair(p, null))
                    }
                }

                val nextPair = allDayPrayers.firstOrNull { it.first.time > now }
                    ?: allDayPrayers.lastOrNull()
                    ?: Pair(payload.prayers[0], null)
                val nextPairIdx = allDayPrayers.indexOf(nextPair)
                val prevPrayer = if (nextPairIdx > 0) allDayPrayers[nextPairIdx - 1].first else null

                val nextPrayer = nextPair.first
                val todaySchedule = WidgetStyleHelper.resolveTodaySchedule(payload)
                val activeDay = todaySchedule ?: nextPair.second
                val targetPrayerName = nextPrayer.name.lowercase(Locale.US)

                // Check active Makruh windows on today's schedule
                val sunriseMakruhActive = activeDay?.let {
                    it.makruhSunriseStartMs > 0L && now in it.makruhSunriseStartMs until it.makruhSunriseEndMs
                } ?: (payload.makruhSunriseStartMs > 0L && now in payload.makruhSunriseStartMs until payload.makruhSunriseEndMs)

                val zawalMakruhActive = activeDay?.let {
                    it.makruhZawaalStartMs > 0L && now in it.makruhZawaalStartMs until it.makruhZawaalEndMs
                } ?: (payload.makruhZawaalStartMs > 0L && now in payload.makruhZawaalStartMs until payload.makruhZawaalEndMs)

                val sunsetMakruhActive = activeDay?.let {
                    it.makruhSunsetStartMs > 0L && now in it.makruhSunsetStartMs until it.makruhSunsetEndMs
                } ?: (payload.makruhSunsetStartMs > 0L && now in payload.makruhSunsetStartMs until payload.makruhSunsetEndMs)

                // 3. Header Zone Left: Bold Gregorian Date ("Sun, Nov 29") + City ("Chhāpi")
                val gregDisplay = try {
                    SimpleDateFormat("EEE, MMM d", Locale.US).format(Date(now))
                } catch (_: Throwable) {
                    activeDay?.gregorianDate?.ifBlank { payload.gregorianDate } ?: "Sun, Nov 29"
                }
                views.setTextViewText(R.id.widget_date_line, gregDisplay)

                val cityDisplay = WidgetStyleHelper.resolveSyncedCity(payload, style)
                views.setTextViewText(R.id.widget_city_name, cityDisplay)
                views.setViewVisibility(R.id.widget_city_name, if (style.showCity) View.VISIBLE else View.GONE)

                // 4. Header Zone Right: Exact Pre-computed Synced Hijri Date (Zero double-offset!)
                val hijriDisplay = WidgetStyleHelper.resolveSyncedHijri(payload, activeDay, style)
                views.setTextViewText(R.id.widget_hijri_date, hijriDisplay)

                // 5. Swatch Colors & Header Styling
                val accentCol = try { Color.parseColor(style.accentHex) } catch (_: Throwable) { Color.parseColor("#D4AF37") }
                val textCol = try { Color.parseColor(style.textHex) } catch (_: Throwable) { Color.parseColor("#FDFBF7") }
                val subCol = try { Color.parseColor(style.subHex) } catch (_: Throwable) { Color.parseColor("#C5A059") }

                views.setTextColor(R.id.widget_date_line, textCol)
                views.setTextColor(R.id.widget_city_name, withAlpha(textCol, 0.72f))
                views.setTextColor(R.id.widget_hijri_date, textCol)
                views.setTextColor(R.id.widget_btn_refresh, accentCol)

                // Architectural 1dp Hairline Divider (14% accent tint)
                views.setInt(R.id.widget_header_divider, "setColorFilter", withAlpha(accentCol, 0.18f))

                // 6. Header Zone Center: Zero-Battery Native <Chronometer android:countDown="true" />
                if (style.showCountdown) {
                    views.setViewVisibility(R.id.widget_countdown_pill_container, View.VISIBLE)
                    val remainingMs = (nextPrayer.time - now).coerceAtLeast(0L)
                    val baseElapsed = SystemClock.elapsedRealtime() + remainingMs
                    views.setChronometerCountDown(R.id.widget_countdown_chrono, true)
                    views.setChronometer(R.id.widget_countdown_chrono, baseElapsed, "%s", true)

                    val isAnyMakruh = sunriseMakruhActive || zawalMakruhActive || sunsetMakruhActive
                    val pillBgTint = if (isAnyMakruh) Color.argb(48, 245, 158, 11) else withAlpha(accentCol, 0.16f)
                    val chronoColor = if (isAnyMakruh) Color.parseColor("#FDE68A") else accentCol
                    views.setInt(R.id.widget_countdown_pill_bg, "setColorFilter", pillBgTint)
                    views.setTextColor(R.id.widget_countdown_chrono, chronoColor)

                    val scaledChronoSp = (14.5f * style.fontScale / 100f).coerceIn(12f, 17f)
                    views.setTextViewTextSize(R.id.widget_countdown_chrono, TypedValue.COMPLEX_UNIT_SP, scaledChronoSp)
                } else {
                    views.setViewVisibility(R.id.widget_countdown_pill_container, View.GONE)
                }

                // 7. 6-Column Prayer Strip with Title Case, Bold Tabular Times & Luminous Active Pill
                val prayerEntries = (nextPair.second ?: activeDay)?.prayers ?: payload.prayers
                fun findSlotEntry(slotId: String): PrayerEntry? {
                    return prayerEntries.firstOrNull { entry ->
                        entry.name.contains(slotId, ignoreCase = true) ||
                            (slotId.equals("dhuhr", ignoreCase = true) &&
                                (entry.name.contains("jumu", ignoreCase = true) || entry.name.contains("juma", ignoreCase = true)))
                    }
                }

                val isFriday = gregDisplay.startsWith("Fri", ignoreCase = true) ||
                    payload.gregorianDate.startsWith("Fri", ignoreCase = true)
                // Friday JUMA label kept cleanly in Title Case ("Juma") while retaining JUMA semantic match
                val dhuhrTitle = if (isFriday) "Juma" else "Dhuhr"

                val slots = listOf(
                    SlotViewIds("fajr", "Fajr", R.id.widget_pill_bg_fajr, R.id.widget_dot_fajr, R.id.widget_name_fajr, R.id.widget_time_fajr),
                    SlotViewIds("sunrise", "Sunrise", R.id.widget_pill_bg_sunrise, R.id.widget_dot_sunrise, R.id.widget_name_sunrise, R.id.widget_time_sunrise),
                    SlotViewIds("dhuhr", dhuhrTitle, R.id.widget_pill_bg_dhuhr, R.id.widget_dot_dhuhr, R.id.widget_name_dhuhr, R.id.widget_time_dhuhr),
                    SlotViewIds("asr", "Asr", R.id.widget_pill_bg_asr, R.id.widget_dot_asr, R.id.widget_name_asr, R.id.widget_time_asr),
                    SlotViewIds("maghrib", "Maghrib", R.id.widget_pill_bg_maghrib, R.id.widget_dot_maghrib, R.id.widget_name_maghrib, R.id.widget_time_maghrib),
                    SlotViewIds("isha", "Isha", R.id.widget_pill_bg_isha, R.id.widget_dot_isha, R.id.widget_name_isha, R.id.widget_time_isha)
                )

                val activeColors = resolveActivePillColors(style.accentPreset)
                val sunriseSoftBg = Color.argb(38, 16, 185, 129) // High-contrast soft emerald tint
                val sunriseNameCol = Color.parseColor("#A7F3D0")
                val sunriseTimeCol = Color.parseColor("#ECFDF5")

                val makruhAmberBg = Color.argb(60, 245, 158, 11) // High-contrast warm amber tint (zero dark-red-on-black)
                val makruhNameCol = Color.parseColor("#FDE68A")
                val makruhTimeCol = Color.parseColor("#FFFBEB")

                val scaledNameSp = (10.5f * style.fontScale / 100f).coerceIn(9f, 12.5f)
                val scaledTimeSp = (13.5f * style.fontScale / 100f).coerceIn(11.5f, 16f)

                for (slot in slots) {
                    val entry = findSlotEntry(slot.slotId)
                    val timeStr = entry?.formattedTime
                        ?.replace(" AM", "")
                        ?.replace(" PM", "")
                        ?.replace(" am", "")
                        ?.replace(" pm", "")
                        ?.trim()
                        ?: "--:--"

                    views.setTextViewText(slot.nameId, slot.titleCase)
                    views.setTextViewText(slot.timeId, timeStr)
                    views.setTextViewTextSize(slot.nameId, TypedValue.COMPLEX_UNIT_SP, scaledNameSp)
                    views.setTextViewTextSize(slot.timeId, TypedValue.COMPLEX_UNIT_SP, scaledTimeSp)

                    val isTarget = targetPrayerName.contains(slot.slotId) ||
                        (slot.slotId == "dhuhr" && (targetPrayerName.contains("jumu") || targetPrayerName.contains("juma")))

                    val isSlotMakruh = (slot.slotId == "sunrise" && sunriseMakruhActive) ||
                        (slot.slotId == "dhuhr" && zawalMakruhActive) ||
                        (slot.slotId == "maghrib" && sunsetMakruhActive)

                    val isPassed = entry != null && entry.time <= now && !isTarget && !isSlotMakruh

                    when {
                        isTarget -> {
                            views.setViewVisibility(slot.pillBgId, View.VISIBLE)
                            views.setInt(slot.pillBgId, "setColorFilter", activeColors.pillBgColor)
                            views.setViewVisibility(slot.dotId, View.VISIBLE)
                            views.setInt(slot.dotId, "setColorFilter", activeColors.dotColor)
                            views.setTextColor(slot.nameId, activeColors.inkColor)
                            views.setTextColor(slot.timeId, activeColors.inkColor)
                        }
                        isSlotMakruh -> {
                            views.setViewVisibility(slot.pillBgId, View.VISIBLE)
                            views.setInt(slot.pillBgId, "setColorFilter", makruhAmberBg)
                            views.setViewVisibility(slot.dotId, View.VISIBLE)
                            views.setInt(slot.dotId, "setColorFilter", Color.parseColor("#FBBF24"))
                            views.setTextColor(slot.nameId, makruhNameCol)
                            views.setTextColor(slot.timeId, makruhTimeCol)
                        }
                        slot.slotId == "sunrise" -> {
                            views.setViewVisibility(slot.pillBgId, View.VISIBLE)
                            views.setInt(slot.pillBgId, "setColorFilter", sunriseSoftBg)
                            views.setViewVisibility(slot.dotId, View.INVISIBLE)
                            views.setTextColor(slot.nameId, if (isPassed) withAlpha(sunriseNameCol, 0.72f) else sunriseNameCol)
                            views.setTextColor(slot.timeId, if (isPassed) withAlpha(sunriseTimeCol, 0.72f) else sunriseTimeCol)
                        }
                        isPassed -> {
                            views.setViewVisibility(slot.pillBgId, View.GONE)
                            views.setViewVisibility(slot.dotId, View.INVISIBLE)
                            views.setTextColor(slot.nameId, withAlpha(subCol, 0.68f))
                            views.setTextColor(slot.timeId, withAlpha(textCol, 0.68f))
                        }
                        else -> {
                            views.setViewVisibility(slot.pillBgId, View.GONE)
                            views.setViewVisibility(slot.dotId, View.INVISIBLE)
                            views.setTextColor(slot.nameId, subCol)
                            views.setTextColor(slot.timeId, textCol)
                        }
                    }
                }

                // 8. Subtle 2.5dp Bottom Prayer Progress Bar
                val prevTime = prevPrayer?.time ?: (nextPrayer.time - (3L * 3600L * 1000L))
                val totalWindow = (nextPrayer.time - prevTime).toFloat()
                val elapsedProgress = if (totalWindow > 0f) {
                    ((now - prevTime).toFloat() / totalWindow).coerceIn(0.04f, 1f)
                } else {
                    0.5f
                }
                val progressBitmap = WidgetStyleHelper.renderStripProgressBitmap(elapsedProgress, style.accentHex)
                views.setImageViewBitmap(R.id.widget_strip_progress, progressBitmap)

                // 9. Root Tap -> Deep Link to Prayers
                val deeplink = WidgetDeeplink.buildPrayers(focus = "next")
                val openIntent = WidgetDeeplink.toIntent(context, deeplink)
                val openPi = PendingIntent.getActivity(
                    context,
                    103,
                    openIntent,
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
                )
                views.setOnClickPendingIntent(R.id.widget_root, openPi)

                // 10. On-Widget ↻ Refresh PendingIntent (Explicit broadcast)
                val refreshIntent = Intent(context, NoorCompactStripWidget::class.java).apply {
                    action = ACTION_WIDGET_REFRESH
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                }
                val refreshPi = PendingIntent.getBroadcast(
                    context,
                    1000 + appWidgetId,
                    refreshIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_btn_refresh, refreshPi)

                mgr.updateAppWidget(appWidgetId, views)
            } catch (t: Throwable) {
                Log.e(TAG, "Error updating NoorCompactStripWidget $appWidgetId", t)
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val action = intent.action ?: return
        if (action == ACTION_WIDGET_REFRESH ||
            action == Intent.ACTION_TIME_CHANGED ||
            action == Intent.ACTION_TIMEZONE_CHANGED ||
            action == Intent.ACTION_DATE_CHANGED) {
            val appWidgetManager = AppWidgetManager.getInstance(context) ?: return
            val appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                updateWidget(context, appWidgetManager, appWidgetId)
            } else {
                val componentName = android.content.ComponentName(context, NoorCompactStripWidget::class.java)
                val ids = appWidgetManager.getAppWidgetIds(componentName)
                ids.forEach { updateWidget(context, appWidgetManager, it) }
            }
            WidgetPrefs.getPrayerPayload(context)?.let {
                WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
            }
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        try {
            appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
        } catch (t: Throwable) {
            Log.e(TAG, "onUpdate error", t)
        }
    }

    override fun onEnabled(context: Context) {
        try {
            WidgetForegroundService.start(context)
            WidgetPrefs.getPrayerPayload(context)?.let {
                WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
            }
        } catch (t: Throwable) {
            Log.e(TAG, "onEnabled error", t)
        }
    }

    override fun onDisabled(context: Context) {
        try {
            if (!WidgetForegroundService.hasActiveWidgets(context)) {
                WidgetAlarmScheduler.cancelAllAlarms(context)
                WidgetForegroundService.stop(context)
            }
        } catch (t: Throwable) {
            Log.e(TAG, "onDisabled error", t)
        }
    }
}
