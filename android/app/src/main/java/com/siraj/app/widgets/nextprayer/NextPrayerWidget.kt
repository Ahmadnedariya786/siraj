package com.siraj.app.widgets.nextprayer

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
import com.siraj.app.widgets.WidgetSyncScheduler
import com.siraj.app.widgets.WidgetWatchdogWorker
import java.util.concurrent.TimeUnit

/**
 * Next Prayer Flagship Card Widget (4×2)
 *
 * - Top Row: "سِراج" + City pill | Synced Hijri + Native <TextClock> Gregorian date
 * - Middle Hero Row: Prayer Badge + Bold Prayer Name & Time + Ends | Live <Chronometer> Pill + <TextClock>
 * - Bottom Row: Hairline Divider + 6-Prayer Mini Strip (Fajr -> Isha) + Progress Bar
 */
class NextPrayerWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "NextPrayerWidget"
        const val ACTION_WIDGET_REFRESH = "com.siraj.app.WIDGET_REFRESH"

        private data class SlotViewIds(
            val slotId: String,
            val titleCase: String,
            val colId: Int,
            val nameId: Int,
            val timeId: Int
        )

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
                PrayerEntry("Fajr", makePrayerTime(5, 28), "05:28 AM"),
                PrayerEntry("Sunrise", makePrayerTime(6, 45), "06:45 AM"),
                PrayerEntry("Dhuhr", makePrayerTime(12, 24), "12:24 PM"),
                PrayerEntry("Asr", makePrayerTime(16, 16), "04:16 PM"),
                PrayerEntry("Maghrib", makePrayerTime(17, 55), "05:55 PM"),
                PrayerEntry("Isha", makePrayerTime(19, 12), "07:12 PM")
            )

            var nextIdx = 0
            for (i in prayers.indices) {
                if (prayers[i].time > now) {
                    nextIdx = i
                    break
                }
            }

            return PrayerPayload(
                prayers = prayers,
                nextPrayerIndex = nextIdx,
                hijriDate = WidgetStyleHelper.computeFallbackHijri(),
                gregorianDate = "Mon, Nov 30",
                locationLabel = "Chhāpi, India",
                madhab = "HANAFI",
                calculationMethod = "MWL",
                currentTime24h = "",
                lastUpdated = now
            )
        }

        @JvmOverloads
        fun updateWidget(
            context: Context,
            mgr: AppWidgetManager,
            appWidgetId: Int,
            partialOnly: Boolean = false
        ) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_next_prayer)

                val rawPayload = WidgetPrefs.getPrayerPayload(context)
                val payload = if (rawPayload == null || rawPayload.prayers.isEmpty()) {
                    getDefaultPrayerPayload()
                } else {
                    rawPayload
                }

                val now = System.currentTimeMillis()
                val style = WidgetStyleHelper.parseConfig(context, payload, now, appWidgetId)

                // ─── 1. Luxury Rounded Surface Bitmap ───
                if (!partialOnly) {
                    val bgBitmap = WidgetStyleHelper.renderBackgroundBitmap(
                        surfaceStyle = style.surfaceStyle,
                        themeHex = style.themeHex,
                        opacityPercent = style.opacity,
                        accentHex = style.accentHex,
                        contrastGuardActive = style.contrastGuardActive
                    )
                    views.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)
                }

                // ─── 2. Resolve Today Schedule & Next Prayer ───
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

                // ─── 3. Makruh Window Check ───
                var isMakruh = false
                var makruhWindowLabel = ""
                var makruhEndFormatted = ""
                var makruhStartMs = 0L
                var makruhEndMs = 0L
                if (activeDay != null) {
                    when {
                        activeDay.makruhSunriseStartMs > 0L && now in activeDay.makruhSunriseStartMs until activeDay.makruhSunriseEndMs -> {
                            isMakruh = true; makruhWindowLabel = "Sunrise"; makruhEndFormatted = activeDay.makruhSunriseEndFormatted
                            makruhStartMs = activeDay.makruhSunriseStartMs; makruhEndMs = activeDay.makruhSunriseEndMs
                        }
                        activeDay.makruhZawaalStartMs > 0L && now in activeDay.makruhZawaalStartMs until activeDay.makruhZawaalEndMs -> {
                            isMakruh = true; makruhWindowLabel = "Zawaal"; makruhEndFormatted = activeDay.makruhZawaalEndFormatted
                            makruhStartMs = activeDay.makruhZawaalStartMs; makruhEndMs = activeDay.makruhZawaalEndMs
                        }
                        activeDay.makruhSunsetStartMs > 0L && now in activeDay.makruhSunsetStartMs until activeDay.makruhSunsetEndMs -> {
                            isMakruh = true; makruhWindowLabel = "Sunset"; makruhEndFormatted = activeDay.makruhSunsetEndFormatted
                            makruhStartMs = activeDay.makruhSunsetStartMs; makruhEndMs = activeDay.makruhSunsetEndMs
                        }
                    }
                } else {
                    when {
                        payload.makruhSunriseStartMs > 0L && now in payload.makruhSunriseStartMs until payload.makruhSunriseEndMs -> {
                            isMakruh = true; makruhWindowLabel = "Sunrise"; makruhEndFormatted = payload.makruhSunriseEndFormatted
                            makruhStartMs = payload.makruhSunriseStartMs; makruhEndMs = payload.makruhSunriseEndMs
                        }
                        payload.makruhZawaalStartMs > 0L && now in payload.makruhZawaalStartMs until payload.makruhZawaalEndMs -> {
                            isMakruh = true; makruhWindowLabel = "Zawaal"; makruhEndFormatted = payload.makruhZawaalEndFormatted
                            makruhStartMs = payload.makruhZawaalStartMs; makruhEndMs = payload.makruhZawaalEndMs
                        }
                        payload.makruhSunsetStartMs > 0L && now in payload.makruhSunsetStartMs until payload.makruhSunsetEndMs -> {
                            isMakruh = true; makruhWindowLabel = "Sunset"; makruhEndFormatted = payload.makruhSunsetEndFormatted
                            makruhStartMs = payload.makruhSunsetStartMs; makruhEndMs = payload.makruhSunsetEndMs
                        }
                    }
                }

                // ─── 4. Top Row: Brand Seal + Wordmark + City | Hijri + Gregorian ───
                views.setImageViewResource(R.id.widget_brand_seal, com.siraj.app.SirajIconHelper.getWidgetSealIconRes(context))
                views.setTextViewText(R.id.widget_header_title, "سِراج")
                val cityShort = WidgetStyleHelper.resolveSyncedCity(payload, style)
                views.setTextViewText(R.id.widget_location, cityShort)
                views.setViewVisibility(R.id.widget_city_container, if (style.showCity) View.VISIBLE else View.GONE)

                val hijriDisplay = WidgetStyleHelper.resolveSyncedHijri(payload, activeDay, style)
                views.setTextViewText(R.id.widget_hijri_date, hijriDisplay)

                // ─── 5. Middle Hero Row ───
                val activeAccentHex = if (isMakruh) "#EF4444" else style.accentHex
                val accentCol = try { Color.parseColor(activeAccentHex) } catch (_: Throwable) { Color.parseColor("#D4AF37") }
                val textCol = try { Color.parseColor(style.textHex) } catch (_: Throwable) { Color.WHITE }
                val subCol = try { Color.parseColor(style.subHex) } catch (_: Throwable) { Color.parseColor("#94A3B8") }

                views.setTextViewText(
                    R.id.widget_section_label,
                    if (isMakruh) "MAKRUH · ${makruhWindowLabel.uppercase()}" else context.getString(R.string.widget_next_prayer_section)
                )
                views.setTextViewText(R.id.widget_prayer_name, nextPrayer.name)
                views.setTextViewText(R.id.widget_prayer_time, nextPrayer.formattedTime)

                val qazaEndTime = if (nextPrayer.formattedEndTime.isNotBlank()) {
                    nextPrayer.formattedEndTime
                } else if (activeDay != null) {
                    when (nextPrayer.name.lowercase()) {
                        "fajr" -> activeDay.fajrEndFormatted
                        "dhuhr", "jumu'ah" -> activeDay.dhuhrEndFormatted
                        "asr" -> activeDay.asrEndFormatted
                        "maghrib" -> activeDay.maghribEndFormatted
                        "isha" -> activeDay.ishaEndFormatted
                        else -> ""
                    }
                } else when (nextPrayer.name.lowercase()) {
                    "fajr" -> payload.fajrEndFormatted
                    "dhuhr", "jumu'ah" -> payload.dhuhrEndFormatted
                    "asr" -> payload.asrEndFormatted
                    "maghrib" -> payload.maghribEndFormatted
                    "isha" -> payload.ishaEndFormatted
                    else -> ""
                }

                if (isMakruh && makruhEndFormatted.isNotBlank()) {
                    views.setTextViewText(R.id.widget_qaza_end_time, "Makruh ends $makruhEndFormatted")
                    views.setViewVisibility(R.id.widget_qaza_end_time, View.VISIBLE)
                } else if (style.showQazaEndTime && qazaEndTime.isNotBlank()) {
                    views.setTextViewText(R.id.widget_qaza_end_time, "Ends $qazaEndTime")
                    views.setViewVisibility(R.id.widget_qaza_end_time, View.VISIBLE)
                } else {
                    views.setViewVisibility(R.id.widget_qaza_end_time, View.GONE)
                }

                // Live <Chronometer countDown="true" />
                if (style.showCountdown) {
                    val targetMs = if (isMakruh && makruhEndMs > now) makruhEndMs else nextPrayer.time
                    val remainingMs = (targetMs - now).coerceAtLeast(0L)
                    views.setChronometerCountDown(R.id.widget_countdown_chrono, true)
                    views.setChronometer(R.id.widget_countdown_chrono, SystemClock.elapsedRealtime() + remainingMs, "%s", true)
                    views.setViewVisibility(R.id.widget_countdown_pill_container, View.VISIBLE)
                } else {
                    views.setViewVisibility(R.id.widget_countdown_pill_container, View.GONE)
                }

                // Colors & Font Scale
                views.setTextColor(R.id.widget_header_title, accentCol)
                views.setTextColor(R.id.widget_hijri_date, accentCol)
                views.setTextColor(R.id.widget_gregorian_clock, if (isMakruh) accentCol else subCol)
                views.setTextColor(R.id.widget_location, textCol)
                views.setTextColor(R.id.widget_section_label, accentCol)
                views.setTextColor(R.id.widget_prayer_name, textCol)
                views.setTextColor(R.id.widget_prayer_time, subCol)
                views.setTextColor(R.id.widget_qaza_end_time, if (isMakruh) accentCol else subCol)
                views.setTextColor(R.id.widget_countdown_chrono, accentCol)
                views.setTextColor(R.id.widget_clock, if (isMakruh) Color.WHITE else textCol)
                views.setInt(R.id.widget_header_divider, "setColorFilter", Color.parseColor("#24FFFFFF"))

                val scaledHeroSp = (22f * style.fontScale / 100f).coerceIn(18f, 28f)
                views.setTextViewTextSize(R.id.widget_prayer_name, TypedValue.COMPLEX_UNIT_SP, scaledHeroSp)
                val scaledTimeSp = (16f * style.fontScale / 100f).coerceIn(13f, 20f)
                views.setTextViewTextSize(R.id.widget_prayer_time, TypedValue.COMPLEX_UNIT_SP, scaledTimeSp)

                // ─── 6. Bottom 6-Prayer Mini Strip ───
                updateSixPrayerMiniStrip(context, views, activeDay?.prayers ?: payload.prayers, payload.gregorianDate, now, style)
                views.setViewVisibility(R.id.widget_five_prayer_strip, if (style.showFivePrayerStrip) View.VISIBLE else View.GONE)

                // ─── 7. Bottom Progress Bar Bitmap ───
                val progressPercent = if (isMakruh && makruhEndMs > makruhStartMs) {
                    ((now - makruhStartMs).toFloat() / (makruhEndMs - makruhStartMs).toFloat()).coerceIn(0.05f, 1f)
                } else {
                    val prevTime = prevPrayer?.time ?: (nextPrayer.time - (3 * 3600 * 1000L))
                    val total = nextPrayer.time - prevTime
                    if (total > 0) ((now - prevTime).toFloat() / total.toFloat()).coerceIn(0.05f, 1f) else 0.5f
                }
                views.setImageViewBitmap(
                    R.id.widget_progress_bar_img,
                    WidgetStyleHelper.renderStripProgressBitmap(progressPercent, activeAccentHex)
                )

                views.setViewVisibility(R.id.widget_stale_badge, View.GONE)

                // ─── 8. Accessibility & Deep Link -> Home Screen Widgets Customisation ───
                val remainingStr = formatCountdown(nextPrayer.time - now)
                views.setContentDescription(
                    R.id.widget_root,
                    context.getString(R.string.widget_a11y_next_prayer, nextPrayer.name, remainingStr)
                )
                views.setOnClickPendingIntent(R.id.widget_root, WidgetDeeplink.toWidgetSettingsPendingIntent(context, 101))

                if (partialOnly) {
                    mgr.partiallyUpdateAppWidget(appWidgetId, views)
                } else {
                    mgr.updateAppWidget(appWidgetId, views)
                }
            } catch (t: Throwable) {
                Log.e(TAG, "Critical error updating NextPrayerWidget $appWidgetId", t)
            }
        }

        private fun updateSixPrayerMiniStrip(
            context: Context,
            views: RemoteViews,
            prayerEntries: List<PrayerEntry>,
            gregorianDate: String,
            now: Long,
            style: WidgetStyleHelper.ResolvedStyle
        ) {
            try {
                fun findSlotEntry(slotId: String): PrayerEntry? {
                    return prayerEntries.firstOrNull { entry ->
                        entry.name.contains(slotId, ignoreCase = true) ||
                            (slotId.equals("dhuhr", ignoreCase = true) &&
                                (entry.name.contains("jumu", ignoreCase = true) || entry.name.contains("juma", ignoreCase = true)))
                    }
                }

                val isFriday = gregorianDate.contains("Fri", ignoreCase = true)
                val dhuhrTitle = if (isFriday) "Juma" else "Dhuhr"

                val slots = listOf(
                    SlotViewIds("fajr", "Fajr", R.id.widget_col_fajr, R.id.widget_name_fajr, R.id.widget_time_fajr),
                    SlotViewIds("sunrise", "Sunrise", R.id.widget_col_sunrise, R.id.widget_name_sunrise, R.id.widget_time_sunrise),
                    SlotViewIds("dhuhr", dhuhrTitle, R.id.widget_col_dhuhr, R.id.widget_name_dhuhr, R.id.widget_time_dhuhr),
                    SlotViewIds("asr", "Asr", R.id.widget_col_asr, R.id.widget_name_asr, R.id.widget_time_asr),
                    SlotViewIds("maghrib", "Maghrib", R.id.widget_col_maghrib, R.id.widget_name_maghrib, R.id.widget_time_maghrib),
                    SlotViewIds("isha", "Isha", R.id.widget_col_isha, R.id.widget_name_isha, R.id.widget_time_isha)
                )

                val slotTimes = slots.map { findSlotEntry(it.slotId)?.time ?: Long.MAX_VALUE }
                val nextSlotIdx = slotTimes.indexOfFirst { it > now }.let { if (it == -1) 0 else it }
                val ongoingSlotIdx = when {
                    slotTimes.all { it <= now } -> 5
                    nextSlotIdx == 0 -> 5
                    nextSlotIdx == 2 -> -1
                    else -> nextSlotIdx - 1
                }

                val accentDrawableRes = WidgetStyleHelper.resolveAccentPillDrawable(style.accentPreset, style.circadianWindow)
                val accentPillFill = WidgetStyleHelper.resolveAccentPillFillColor(style.accentPreset, style.circadianWindow, context)
                val accentContrastInk = WidgetStyleHelper.resolveContrastInk(accentPillFill)
                val nextPillInk = Color.parseColor("#0B0E14")

                slots.forEachIndexed { idx, slot ->
                    val entry = findSlotEntry(slot.slotId)
                    val timeStr = toCompactTime(entry?.formattedTime ?: "--:--")
                    views.setTextViewText(slot.nameId, slot.titleCase)
                    views.setTextViewText(slot.timeId, timeStr)

                    val isOngoing = idx == ongoingSlotIdx
                    val isNext = idx == nextSlotIdx
                    val isSunrise = slot.slotId == "sunrise"
                    val isPassed = entry != null && entry.time <= now && !isOngoing

                    when {
                        isOngoing -> {
                            views.setInt(slot.colId, "setBackgroundResource", accentDrawableRes)
                            views.setTextColor(slot.nameId, accentContrastInk)
                            views.setTextColor(slot.timeId, accentContrastInk)
                        }
                        isNext -> {
                            views.setInt(slot.colId, "setBackgroundResource", R.drawable.widget_strip_pill_next)
                            views.setTextColor(slot.nameId, nextPillInk)
                            views.setTextColor(slot.timeId, nextPillInk)
                        }
                        isSunrise -> {
                            views.setInt(slot.colId, "setBackgroundResource", R.drawable.widget_strip_pill_sunrise)
                            views.setTextColor(slot.nameId, Color.parseColor("#FDE68A"))
                            views.setTextColor(slot.timeId, Color.WHITE)
                        }
                        isPassed -> {
                            views.setInt(slot.colId, "setBackgroundResource", 0)
                            views.setTextColor(slot.nameId, Color.parseColor("#8CFFFFFF"))
                            views.setTextColor(slot.timeId, Color.parseColor("#99FFFFFF"))
                        }
                        else -> {
                            views.setInt(slot.colId, "setBackgroundResource", 0)
                            views.setTextColor(slot.nameId, Color.parseColor("#E6FFFFFF"))
                            views.setTextColor(slot.timeId, Color.WHITE)
                        }
                    }
                }
            } catch (t: Throwable) {
                Log.w(TAG, "Error updating six prayer mini strip", t)
            }
        }

        private fun toCompactTime(timeStr: String): String {
            return timeStr.replace(Regex("(?i)\\s*[AP]M"), "").trim()
        }

        private fun formatCountdown(remainingMs: Long): String {
            return when {
                remainingMs <= 0 -> "Now"
                remainingMs > 3_600_000L -> {
                    val hours = TimeUnit.MILLISECONDS.toHours(remainingMs)
                    val minutes = TimeUnit.MILLISECONDS.toMinutes(remainingMs) - hours * 60
                    "in ${hours}h ${minutes}m"
                }
                else -> {
                    val minutes = TimeUnit.MILLISECONDS.toMinutes(remainingMs)
                    if (minutes > 0) "in ${minutes}m" else "in <1m"
                }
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
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                updateWidget(context, appWidgetManager, appWidgetId)
            } else {
                val componentName = android.content.ComponentName(context, NextPrayerWidget::class.java)
                val ids = appWidgetManager.getAppWidgetIds(componentName)
                ids.forEach { updateWidget(context, appWidgetManager, it) }
            }
            WidgetPrefs.getPrayerPayload(context)?.let {
                WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
            }
            WidgetSyncScheduler.scheduleNextTransition(context)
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
            WidgetPrefs.getPrayerPayload(context)?.let {
                WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
            }
            WidgetSyncScheduler.scheduleNextTransition(context)
            WidgetWatchdogWorker.enqueuePeriodic(context)
        } catch (t: Throwable) {
            Log.e(TAG, "onEnabled error", t)
        }
    }

    override fun onDisabled(context: Context) {
        try {
            WidgetWatchdogWorker.cancelIfNoWidgets(context)
            if (!WidgetForegroundService.hasActiveWidgets(context)) {
                WidgetAlarmScheduler.cancelAllAlarms(context)
                WidgetForegroundService.stop(context)
            }
        } catch (t: Throwable) {
            Log.e(TAG, "onDisabled error", t)
        }
    }
}
