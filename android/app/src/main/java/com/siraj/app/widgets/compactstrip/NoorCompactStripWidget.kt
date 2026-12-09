package com.siraj.app.widgets.compactstrip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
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
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * NoorCompactStripWidget (Strict <=91dp 4×1 / 4×2 Resizable Flagship 6-Prayer Strip)
 *
 * - Single-line 3-zone header on 4×1 (Nov 29 · Chhāpi | <Chronometer> | Full Synced Hijri + ↻)
 *   with optional 2nd city line only when resized to 4×2 (minHeight >= 130dp)
 * - 1dp hairline divider
 * - 6-Column equal-weight strip (Fajr | Sunrise | Dhuhr | Asr | Maghrib | Isha)
 *   * Current Ongoing Prayer: Accent Swatch pill + WCAG auto-luminance dark/white ink
 *   * Next Upcoming Prayer: Crisp White #F8FAFC pill + #0B0E14 jet-black ink
 *   * Sunrise: Subtle dark-tinted amber pill (#1AF59E0B + #4DF59E0B border) with #FDE68A / #FFFFFF text
 *   * Passed Prayers: 68% light text (#ADFFFFFF); Later Upcoming: #F2FFFFFF / #FFFFFF
 * - 2.5dp bottom prayer progress bar
 */
class NoorCompactStripWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "NoorCompactStripWidget"
        const val ACTION_WIDGET_REFRESH = "com.siraj.app.WIDGET_REFRESH"
        const val ACTION_TOGGLE_CHECKIN = "com.siraj.app.WIDGET_STRIP_TOGGLE_CHECKIN"
        const val EXTRA_PRAYER_KEY = "prayer_key"

        private data class SlotViewIds(
            val slotId: String,
            val titleCase: String,
            val colId: Int,
            val bgId: Int?,
            val nameId: Int,
            val timeId: Int,
            val checkId: Int?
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
                SimpleDateFormat("MMM d EEE", Locale.US).format(Date(now))
            } catch (_: Throwable) {
                "Nov 29 Sun"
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

        @JvmOverloads
        fun updateWidget(
            context: Context,
            mgr: AppWidgetManager,
            appWidgetId: Int,
            partialOnly: Boolean = false
        ) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_compact_strip)

                val rawPayload = WidgetPrefs.getPrayerPayload(context)
                val payload = if (rawPayload == null || rawPayload.prayers.isEmpty()) {
                    getDefaultPrayerPayload()
                } else {
                    rawPayload
                }

                val now = System.currentTimeMillis()
                val style = WidgetStyleHelper.parseConfig(context, payload, now, appWidgetId)
                val options = try {
                    mgr.getAppWidgetOptions(appWidgetId)
                } catch (e: Throwable) {
                    Log.w(TAG, "getAppWidgetOptions failed", e)
                    null
                }
                val minHeightDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0) ?: 0
                val isTallLayout = minHeightDp >= 130

                // 1. Container Surface (18dp rounded with subtle 1dp hairline border + Contrast Guard scrim)
                if (!partialOnly) {
                    val bgBitmap = WidgetStyleHelper.renderStripBackgroundBitmap(
                        surfaceStyle = style.surfaceStyle,
                        themeHex = style.themeHex,
                        opacityPercent = style.opacity,
                        accentHex = style.accentHex,
                        contrastGuardActive = style.contrastGuardActive
                    )
                    views.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)
                }

                // 2. Resolve Today's Schedule, Next Prayer & Current Ongoing Prayer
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

                // 2b. Resolve Active Makruh Window (Sunrise / Zawaal / Sunset)
                var isMakruh = false
                var makruhWindowLabel = ""
                var makruhEndFormatted = ""
                var makruhEndMs = 0L
                val makruhSource = activeDay
                if (makruhSource != null) {
                    when {
                        makruhSource.makruhSunriseStartMs > 0L && now in makruhSource.makruhSunriseStartMs until makruhSource.makruhSunriseEndMs -> {
                            isMakruh = true; makruhWindowLabel = "SUNRISE"; makruhEndFormatted = makruhSource.makruhSunriseEndFormatted; makruhEndMs = makruhSource.makruhSunriseEndMs
                        }
                        makruhSource.makruhZawaalStartMs > 0L && now in makruhSource.makruhZawaalStartMs until makruhSource.makruhZawaalEndMs -> {
                            isMakruh = true; makruhWindowLabel = "ZAWAAL"; makruhEndFormatted = makruhSource.makruhZawaalEndFormatted; makruhEndMs = makruhSource.makruhZawaalEndMs
                        }
                        makruhSource.makruhSunsetStartMs > 0L && now in makruhSource.makruhSunsetStartMs until makruhSource.makruhSunsetEndMs -> {
                            isMakruh = true; makruhWindowLabel = "SUNSET"; makruhEndFormatted = makruhSource.makruhSunsetEndFormatted; makruhEndMs = makruhSource.makruhSunsetEndMs
                        }
                    }
                } else {
                    when {
                        payload.makruhSunriseStartMs > 0L && now in payload.makruhSunriseStartMs until payload.makruhSunriseEndMs -> {
                            isMakruh = true; makruhWindowLabel = "SUNRISE"; makruhEndFormatted = payload.makruhSunriseEndFormatted; makruhEndMs = payload.makruhSunriseEndMs
                        }
                        payload.makruhZawaalStartMs > 0L && now in payload.makruhZawaalStartMs until payload.makruhZawaalEndMs -> {
                            isMakruh = true; makruhWindowLabel = "ZAWAAL"; makruhEndFormatted = payload.makruhZawaalEndFormatted; makruhEndMs = payload.makruhZawaalEndMs
                        }
                        payload.makruhSunsetStartMs > 0L && now in payload.makruhSunsetStartMs until payload.makruhSunsetEndMs -> {
                            isMakruh = true; makruhWindowLabel = "SUNSET"; makruhEndFormatted = payload.makruhSunsetEndFormatted; makruhEndMs = payload.makruhSunsetEndMs
                        }
                    }
                }

                // 3. Row 1 Header Left: Concise Single-Line Date (or Active Makruh Chip) & 2nd Line on 4x2
                val conciseDate = try {
                    SimpleDateFormat("MMM d EEE", Locale.US).format(Date(now))
                } catch (_: Throwable) {
                    "Nov 29 Sun"
                }
                val cityShort = WidgetStyleHelper.resolveSyncedCity(payload, style)

                if (isMakruh) {
                    views.setTextViewText(R.id.widget_date_line, "MAKRUH · $makruhWindowLabel")
                    views.setTextViewTextSize(R.id.widget_date_line, TypedValue.COMPLEX_UNIT_SP, 9.5f)
                    if (isTallLayout && makruhEndFormatted.isNotBlank()) {
                        views.setTextViewText(R.id.widget_city_name, "Ends $makruhEndFormatted")
                        views.setViewVisibility(R.id.widget_city_name, View.VISIBLE)
                    } else {
                        views.setViewVisibility(R.id.widget_city_name, View.GONE)
                    }
                } else if (isTallLayout) {
                    views.setTextViewText(R.id.widget_date_line, conciseDate)
                    views.setTextViewTextSize(R.id.widget_date_line, TypedValue.COMPLEX_UNIT_SP, 11f)
                    views.setTextViewText(R.id.widget_city_name, cityShort)
                    views.setViewVisibility(R.id.widget_city_name, if (style.showCity) View.VISIBLE else View.GONE)
                } else {
                    val singleLineLeft = if (style.showCity && cityShort.isNotBlank() && cityShort.length <= 12) {
                        SimpleDateFormat("MMM d", Locale.US).format(Date(now)) + " · " + cityShort
                    } else {
                        conciseDate
                    }
                    views.setTextViewText(R.id.widget_date_line, singleLineLeft)
                    views.setTextViewTextSize(R.id.widget_date_line, TypedValue.COMPLEX_UNIT_SP, 11f)
                    views.setViewVisibility(R.id.widget_city_name, View.GONE)
                }

                // 4. Row 1 Header Right: Full Synced Hijri Date (never truncated)
                val hijriDisplay = WidgetStyleHelper.resolveSyncedHijri(payload, activeDay, style)
                views.setTextViewText(R.id.widget_hijri_date, hijriDisplay)

                val accentCol = try { Color.parseColor(if (isMakruh) "#EF4444" else style.accentHex) } catch (_: Throwable) { Color.parseColor("#D4AF37") }
                views.setTextColor(R.id.widget_date_line, if (isMakruh) Color.parseColor("#FCA5A5") else Color.WHITE)
                views.setTextColor(R.id.widget_city_name, if (isMakruh) Color.parseColor("#EF4444") else Color.parseColor("#B3FFFFFF"))
                views.setTextColor(R.id.widget_hijri_date, Color.parseColor("#FFF5F2EB"))
                views.setTextColor(R.id.widget_btn_refresh, Color.parseColor("#B3FFFFFF"))

                // Row 2 Divider: #24FFFFFF subtle hairline
                views.setInt(R.id.widget_header_divider, "setColorFilter", Color.parseColor("#24FFFFFF"))

                // 5. Row 1 Header Center: Compact Zero-Battery Chronometer Countdown Pill
                if (style.showCountdown) {
                    views.setViewVisibility(R.id.widget_countdown_pill_container, View.VISIBLE)
                    val targetMs = if (isMakruh && makruhEndMs > now) makruhEndMs else nextPrayer.time
                    val remainingMs = (targetMs - now).coerceAtLeast(0L)
                    val baseElapsed = SystemClock.elapsedRealtime() + remainingMs
                    views.setChronometerCountDown(R.id.widget_countdown_chrono, true)
                    views.setChronometer(R.id.widget_countdown_chrono, baseElapsed, "%s", true)
                    views.setTextColor(R.id.widget_countdown_chrono, accentCol)
                } else {
                    views.setViewVisibility(R.id.widget_countdown_pill_container, View.GONE)
                }

                // 6. Row 3: 6-Column Prayer Strip with Guaranteed High-Contrast 3-Tier Pill Hierarchy
                val prayerEntries = (activeDay ?: nextPair.second)?.prayers ?: payload.prayers
                fun findSlotEntry(slotId: String): PrayerEntry? {
                    return prayerEntries.firstOrNull { entry ->
                        entry.name.contains(slotId, ignoreCase = true) ||
                            (slotId.equals("dhuhr", ignoreCase = true) &&
                                (entry.name.contains("jumu", ignoreCase = true) || entry.name.contains("juma", ignoreCase = true)))
                    }
                }

                val isFriday = conciseDate.contains("Fri", ignoreCase = true) ||
                    payload.gregorianDate.contains("Fri", ignoreCase = true)
                // Friday JUMA label kept cleanly in Title Case ("Juma") while retaining JUMA semantic match
                val dhuhrTitle = if (isFriday) "Juma" else "Dhuhr"

                val slots = listOf(
                    SlotViewIds("fajr", "Fajr", R.id.widget_col_fajr, R.id.widget_col_bg_fajr, R.id.widget_name_fajr, R.id.widget_time_fajr, R.id.widget_check_fajr),
                    SlotViewIds("sunrise", "Sunrise", R.id.widget_col_sunrise, null, R.id.widget_name_sunrise, R.id.widget_time_sunrise, null),
                    SlotViewIds("dhuhr", dhuhrTitle, R.id.widget_col_dhuhr, R.id.widget_col_bg_dhuhr, R.id.widget_name_dhuhr, R.id.widget_time_dhuhr, R.id.widget_check_dhuhr),
                    SlotViewIds("asr", "Asr", R.id.widget_col_asr, R.id.widget_col_bg_asr, R.id.widget_name_asr, R.id.widget_time_asr, R.id.widget_check_asr),
                    SlotViewIds("maghrib", "Maghrib", R.id.widget_col_maghrib, R.id.widget_col_bg_maghrib, R.id.widget_name_maghrib, R.id.widget_time_maghrib, R.id.widget_check_maghrib),
                    SlotViewIds("isha", "Isha", R.id.widget_col_isha, R.id.widget_col_bg_isha, R.id.widget_name_isha, R.id.widget_time_isha, R.id.widget_check_isha)
                )

                val todayDateKey = try {
                    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))
                } catch (e: Throwable) {
                    Log.w(TAG, "Date format fallback", e)
                    ""
                }
                val todayCheckIns = if (todayDateKey.isNotEmpty()) {
                    WidgetPrefs.getTodayCheckIns(context, todayDateKey)
                } else {
                    emptyMap()
                }

                // Determine today's next upcoming slot index (0..5) and current ongoing Fard slot index
                val slotTimes = slots.map { findSlotEntry(it.slotId)?.time ?: Long.MAX_VALUE }
                val nextSlotIdx = slotTimes.indexOfFirst { it > now }.let { if (it == -1) 0 else it }
                val ongoingSlotIdx = when {
                    slotTimes.all { it <= now } -> 5 // After Isha -> Isha is ongoing
                    nextSlotIdx == 0 -> 5 // Before Fajr -> Isha (night) is ongoing
                    nextSlotIdx == 2 -> -1 // Between Sunrise and Dhuhr -> Duha (no ongoing Fard)
                    else -> nextSlotIdx - 1
                }

                val accentDrawableRes = WidgetStyleHelper.resolveAccentPillDrawable(style.accentPreset, style.circadianWindow)
                val accentPillFill = WidgetStyleHelper.resolveAccentPillFillColor(style.accentPreset, style.circadianWindow, context)
                val accentContrastInk = WidgetStyleHelper.resolveContrastInk(accentPillFill)
                val nextPillInk = Color.parseColor("#0B0E14")
                val isDynamicMaterialYou = style.accentPreset.equals("material_you", ignoreCase = true)
                val checkedPillBitmap = WidgetStyleHelper.renderStripCellPillBitmap(style.accentHex, 56, 148)
                val dynamicOngoingBitmap = if (isDynamicMaterialYou) {
                    WidgetStyleHelper.renderStripCellPillBitmap(style.accentHex, 255, 0)
                } else null

                val sunriseNameCol = Color.parseColor("#FDE68A")
                val sunriseTimeCol = Color.WHITE
                val passedCol = Color.parseColor("#ADFFFFFF")
                val upcomingNameCol = Color.parseColor("#F2FFFFFF")
                val upcomingTimeCol = Color.WHITE

                val scaledNameSp = (9.5f * style.fontScale / 100f).coerceIn(8.5f, if (isTallLayout) 11.5f else 10.5f)
                val scaledTimeSp = (12.5f * style.fontScale / 100f).coerceIn(10.5f, if (isTallLayout) 14.5f else 13f)

                for (idx in slots.indices) {
                    val slot = slots[idx]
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
                    if (isTallLayout) {
                        views.setTextViewTextSize(slot.timeId, TypedValue.COMPLEX_UNIT_SP, scaledTimeSp)
                    }

                    val isSunrise = slot.slotId == "sunrise"
                    val isNextUpcoming = idx == nextSlotIdx && !isSunrise
                    val isCurrentOngoing = idx == ongoingSlotIdx && !isSunrise
                    val isChecked = !isSunrise && (todayCheckIns[slot.slotId] == true || payload.todayCheckIns[slot.slotId] == true)
                    val isPassed = entry != null && entry.time <= now && !isCurrentOngoing && !isNextUpcoming

                    if (slot.checkId != null) {
                        views.setViewVisibility(slot.checkId, if (isChecked) View.VISIBLE else View.GONE)
                    }

                    when {
                        isSunrise -> {
                            // Sunrise: Subtle dark-tinted amber pill + border, bright gold name + crisp white time
                            views.setInt(slot.colId, "setBackgroundResource", R.drawable.widget_strip_pill_sunrise)
                            views.setTextColor(slot.nameId, sunriseNameCol)
                            views.setTextColor(slot.timeId, sunriseTimeCol)
                        }
                        isNextUpcoming -> {
                            // Next Upcoming Prayer: Elevated Pure White pill + jet-black #0B0E14 ink
                            if (slot.bgId != null) views.setViewVisibility(slot.bgId, View.GONE)
                            views.setInt(slot.colId, "setBackgroundResource", R.drawable.widget_strip_pill_next)
                            views.setTextColor(slot.nameId, nextPillInk)
                            views.setTextColor(slot.timeId, nextPillInk)
                            if (slot.checkId != null) views.setTextColor(slot.checkId, accentCol)
                        }
                        isCurrentOngoing -> {
                            // Current Ongoing Prayer: Active Accent Swatch pill + WCAG luminance auto-contrast ink
                            if (dynamicOngoingBitmap != null && slot.bgId != null) {
                                views.setInt(slot.colId, "setBackgroundResource", 0)
                                views.setViewVisibility(slot.bgId, View.VISIBLE)
                                views.setImageViewBitmap(slot.bgId, dynamicOngoingBitmap)
                            } else {
                                if (slot.bgId != null) views.setViewVisibility(slot.bgId, View.GONE)
                                views.setInt(slot.colId, "setBackgroundResource", accentDrawableRes)
                            }
                            views.setTextColor(slot.nameId, accentContrastInk)
                            views.setTextColor(slot.timeId, accentContrastInk)
                            if (slot.checkId != null) views.setTextColor(slot.checkId, accentContrastInk)
                        }
                        isChecked -> {
                            // Checked-in Fard prayer: Active swatch accent token pill (dynamic Material You / Velvet Rose / Ivory / Mint / etc.)
                            views.setInt(slot.colId, "setBackgroundResource", 0)
                            if (slot.bgId != null) {
                                views.setViewVisibility(slot.bgId, View.VISIBLE)
                                views.setImageViewBitmap(slot.bgId, checkedPillBitmap)
                            } else {
                                views.setInt(slot.colId, "setBackgroundResource", R.drawable.widget_strip_pill_checked)
                            }
                            views.setTextColor(slot.nameId, Color.WHITE)
                            views.setTextColor(slot.timeId, Color.WHITE)
                            if (slot.checkId != null) views.setTextColor(slot.checkId, accentCol)
                        }
                        isPassed -> {
                            if (slot.bgId != null) views.setViewVisibility(slot.bgId, View.GONE)
                            views.setInt(slot.colId, "setBackgroundResource", 0)
                            views.setTextColor(slot.nameId, passedCol)
                            views.setTextColor(slot.timeId, passedCol)
                        }
                        else -> {
                            if (slot.bgId != null) views.setViewVisibility(slot.bgId, View.GONE)
                            views.setInt(slot.colId, "setBackgroundResource", 0)
                            views.setTextColor(slot.nameId, upcomingNameCol)
                            views.setTextColor(slot.timeId, upcomingTimeCol)
                        }
                    }

                    // Interactive tap target for every cell in the 6-Prayer Strip
                    if (!partialOnly) {
                        if (isSunrise) {
                            views.setOnClickPendingIntent(
                                slot.colId,
                                WidgetDeeplink.toHomePendingIntent(context, 108)
                            )
                        } else {
                            val toggleIntent = Intent(context, NoorCompactStripWidget::class.java).apply {
                                action = ACTION_TOGGLE_CHECKIN
                                putExtra(EXTRA_PRAYER_KEY, slot.slotId)
                                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                            }
                            val togglePi = PendingIntent.getBroadcast(
                                context,
                                2000 + appWidgetId * 10 + idx,
                                toggleIntent,
                                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                            )
                            views.setOnClickPendingIntent(slot.colId, togglePi)
                        }
                    }
                }

                // 7. Row 4: Ultra-Thin 2.5dp Bottom Prayer Progress Bar
                val prevTime = prevPrayer?.time ?: (nextPrayer.time - (3L * 3600L * 1000L))
                val totalWindow = (nextPrayer.time - prevTime).toFloat()
                val elapsedProgress = if (totalWindow > 0f) {
                    ((now - prevTime).toFloat() / totalWindow).coerceIn(0.04f, 1f)
                } else {
                    0.5f
                }
                val progressBitmap = WidgetStyleHelper.renderStripProgressBitmap(elapsedProgress, style.accentHex)
                views.setImageViewBitmap(R.id.widget_strip_progress, progressBitmap)

                // 8. Root Tap -> Direct Deep Link to Home Screen Widgets Customisation
                val openPi = WidgetDeeplink.toWidgetSettingsPendingIntent(context, 103)
                views.setOnClickPendingIntent(R.id.widget_root, openPi)

                // 9. On-Widget ↻ Refresh PendingIntent (Explicit broadcast)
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

                if (partialOnly) {
                    mgr.partiallyUpdateAppWidget(appWidgetId, views)
                } else {
                    mgr.updateAppWidget(appWidgetId, views)
                }
            } catch (t: Throwable) {
                Log.e(TAG, "Error updating NoorCompactStripWidget $appWidgetId", t)
            }
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle?
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        updateWidget(context, appWidgetManager, appWidgetId)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val action = intent.action ?: return
        if (action == ACTION_TOGGLE_CHECKIN) {
            val prayerKey = intent.getStringExtra(EXTRA_PRAYER_KEY)?.lowercase()?.trim()
            if (prayerKey in listOf("fajr", "dhuhr", "asr", "maghrib", "isha")) {
                com.siraj.app.widgets.WidgetPrefs.markInteractiveNow(context)
                val todayKey = try {
                    SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
                } catch (e: Throwable) {
                    Log.w(TAG, "Date format error in ACTION_TOGGLE_CHECKIN", e)
                    ""
                }
                if (todayKey.isNotEmpty() && prayerKey != null) {
                    WidgetPrefs.togglePrayerCheckInFromStrip(context, todayKey, prayerKey)
                    val appWidgetManager = AppWidgetManager.getInstance(context) ?: return
                    val componentName = android.content.ComponentName(context, NoorCompactStripWidget::class.java)
                    val ids = appWidgetManager.getAppWidgetIds(componentName)
                    ids.forEach { updateWidget(context, appWidgetManager, it) }
                    com.siraj.app.widgets.WidgetTickCoordinator.scheduleNextTick(context)
                }
            }
            return
        }
        if (action == ACTION_WIDGET_REFRESH ||
            action == Intent.ACTION_TIME_CHANGED ||
            action == Intent.ACTION_TIMEZONE_CHANGED ||
            action == Intent.ACTION_DATE_CHANGED) {
            com.siraj.app.widgets.WidgetPrefs.markInteractiveNow(context)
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
            com.siraj.app.widgets.WidgetTickCoordinator.scheduleNextTick(context)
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
