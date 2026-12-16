package com.siraj.app.widgets.ramadancountdown

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import com.siraj.app.R
import com.siraj.app.widgets.PrayerPayload
import com.siraj.app.widgets.WidgetAlarmScheduler
import com.siraj.app.widgets.WidgetDeeplink
import com.siraj.app.widgets.WidgetForegroundService
import com.siraj.app.widgets.WidgetPrefs
import com.siraj.app.widgets.WidgetRefreshWorker
import com.siraj.app.widgets.WidgetStyleHelper
import com.siraj.app.widgets.WidgetSyncScheduler
import com.siraj.app.widgets.WidgetTickCoordinator
import com.siraj.app.widgets.WidgetWatchdogWorker
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.time.chrono.HijrahChronology
import java.time.chrono.HijrahDate
import java.time.temporal.ChronoField
import java.time.temporal.ChronoUnit
import java.util.Date
import java.util.Locale

/**
 * Kashkol-Inspired Live Ramadan Widget (4×1)
 *
 * 3-column horizontal pill card synchronized with Siraj's single-source
 * Fiqh-safe fasting rules (`Suhoor = Home Fajr - precautionMin`, `Iftar = Home Maghrib`):
 *  - Left column: Iftar pill (highlighted with active theme accent when Iftar is next)
 *  - Center column: `Left` + zero-battery native `<Chronometer android:countDown="true">`
 *    + `Ramadan · {N}d` / `Ramadan · Day {X}/30` + city/Hijri micro-footer
 *  - Right column: Sahri pill (highlighted when Suhoor is next)
 *  - Deep-links to /ramadan on tap + refresh button
 */
class RamadanCountdownWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "RamadanCountdownWidget"
        private const val ACTION_WIDGET_REFRESH = "com.siraj.app.WIDGET_REFRESH"
        private const val DEFAULT_PRECAUTION_MIN = 10

        data class OfflineRamadanState(
            val isRamadan: Boolean,
            val ramadanDay: Int,
            val ramadanGregorianYear: Int,
            val daysUntilRamadan: Int,
            val progress: Float,
            val upcomingEidLabel: String
        )

        data class FastingWidgetWindow(
            val suhoorMs: Long,
            val iftarMs: Long,
            val targetMs: Long,
            val isIftarNext: Boolean,
            val suhoorDisplay: String,
            val iftarDisplay: String,
            val hijriLabel: String
        )

        private fun readStoredPrecautionMinutes(context: Context, payload: PrayerPayload?): Int {
            try {
                val capPrefs = context.getSharedPreferences("CapacitorStorage", Context.MODE_PRIVATE)
                val raw = capPrefs.getString("suhoor_precaution_min", null)
                if (raw != null) {
                    val parsed = raw.toIntOrNull()
                    if (parsed != null) return parsed.coerceIn(0, 15)
                }
            } catch (_: Throwable) {
            }
            return (payload?.suhoorPrecautionMin ?: DEFAULT_PRECAUTION_MIN).coerceIn(0, 15)
        }

        private fun formatShortClock(epochMs: Long): String {
            return SimpleDateFormat("hh:mm", Locale.US).format(Date(epochMs))
        }

        fun resolveFastingWindow(
            context: Context,
            payload: PrayerPayload?,
            now: Long,
            hijriScript: String
        ): FastingWidgetWindow {
            val stripAmPm = Regex("\\s*(AM|PM)", RegexOption.IGNORE_CASE)
            val todayKey = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now))
            val tomorrowKey = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date(now + 86_400_000L))
            val todaySchedule = payload?.upcomingDays?.firstOrNull { it.dateKey == todayKey }
            val tomorrowSchedule = payload?.upcomingDays?.firstOrNull { it.dateKey == tomorrowKey }

            val hijriLabel = when {
                todaySchedule != null -> {
                    if (hijriScript == "latin" && todaySchedule.hijriLatin.isNotBlank()) todaySchedule.hijriLatin
                    else if (todaySchedule.hijriArabic.isNotBlank() && hijriScript != "latin") todaySchedule.hijriArabic
                    else todaySchedule.hijriDate
                }
                payload != null -> {
                    if (hijriScript == "latin" && payload.hijriLatin.isNotBlank()) payload.hijriLatin
                    else if (payload.hijriArabic.isNotBlank() && hijriScript != "latin") payload.hijriArabic
                    else payload.hijriDate
                }
                else -> ""
            }

            if (todaySchedule != null && todaySchedule.suhoorEpochMs > 0L && todaySchedule.iftarEpochMs > 0L) {
                val suhoorMs = todaySchedule.suhoorEpochMs
                val iftarMs = todaySchedule.iftarEpochMs
                val tomorrowSuhoorMs = if ((tomorrowSchedule?.suhoorEpochMs ?: 0L) > iftarMs) {
                    tomorrowSchedule!!.suhoorEpochMs
                } else {
                    suhoorMs + 86_400_000L
                }
                val isIftarNext = now in suhoorMs until iftarMs
                val targetMs = when {
                    now < suhoorMs -> suhoorMs
                    now < iftarMs -> iftarMs
                    else -> tomorrowSuhoorMs
                }
                val suhoorDisp = todaySchedule.suhoorFormatted.ifBlank { formatShortClock(suhoorMs) }
                    .replace(stripAmPm, "").trim()
                val iftarDisp = todaySchedule.iftarFormatted.ifBlank { formatShortClock(iftarMs) }
                    .replace(stripAmPm, "").trim()

                return FastingWidgetWindow(
                    suhoorMs = suhoorMs,
                    iftarMs = iftarMs,
                    targetMs = targetMs,
                    isIftarNext = isIftarNext,
                    suhoorDisplay = suhoorDisp,
                    iftarDisplay = iftarDisp,
                    hijriLabel = hijriLabel
                )
            }

            if (payload != null && payload.suhoorEpochMs > 0L && payload.iftarEpochMs > 0L) {
                val suhoorMs = payload.suhoorEpochMs
                val iftarMs = payload.iftarEpochMs
                val tomorrowSuhoorMs = if (payload.tomorrowSuhoorEpochMs > iftarMs) {
                    payload.tomorrowSuhoorEpochMs
                } else {
                    suhoorMs + 86_400_000L
                }
                val isIftarNext = now in suhoorMs until iftarMs
                val targetMs = when {
                    now < suhoorMs -> suhoorMs
                    now < iftarMs -> iftarMs
                    else -> tomorrowSuhoorMs
                }
                val suhoorDisp = payload.suhoorTime.ifBlank { formatShortClock(suhoorMs) }
                    .replace(stripAmPm, "").trim()
                val iftarDisp = payload.iftarTime.ifBlank { formatShortClock(iftarMs) }
                    .replace(stripAmPm, "").trim()

                return FastingWidgetWindow(
                    suhoorMs = suhoorMs,
                    iftarMs = iftarMs,
                    targetMs = targetMs,
                    isIftarNext = isIftarNext,
                    suhoorDisplay = suhoorDisp,
                    iftarDisplay = iftarDisp,
                    hijriLabel = hijriLabel
                )
            }

            // Fallback cleanly from PrayerEntries honoring Home Fajr - precautionMinutes & Home Maghrib
            val precautionMin = readStoredPrecautionMinutes(context, payload)
            val fajrEntry = payload?.prayers?.firstOrNull { it.name.contains("fajr", true) }
            val maghribEntry = payload?.prayers?.firstOrNull { it.name.contains("maghrib", true) }

            val suhoorMs = if (fajrEntry != null && fajrEntry.time > 0L) {
                fajrEntry.time - precautionMin * 60_000L
            } else {
                now + 4 * 3_600_000L
            }
            val iftarMs = if (maghribEntry != null && maghribEntry.time > 0L) {
                maghribEntry.time
            } else {
                suhoorMs + 12 * 3_600_000L
            }
            val tomorrowSuhoorMs = suhoorMs + 86_400_000L
            val isIftarNext = now in suhoorMs until iftarMs
            val targetMs = when {
                now < suhoorMs -> suhoorMs
                now < iftarMs -> iftarMs
                else -> tomorrowSuhoorMs
            }

            val suhoorDisp = if (fajrEntry != null && fajrEntry.time > 0L) {
                formatShortClock(suhoorMs)
            } else {
                "05:44"
            }
            val iftarDisp = (maghribEntry?.formattedTime ?: "06:01").replace(stripAmPm, "").trim()

            return FastingWidgetWindow(
                suhoorMs = suhoorMs,
                iftarMs = iftarMs,
                targetMs = targetMs,
                isIftarNext = isIftarNext,
                suhoorDisplay = suhoorDisp,
                iftarDisplay = iftarDisp,
                hijriLabel = hijriLabel
            )
        }

        fun computeOfflineState(payload: PrayerPayload?): OfflineRamadanState {
            if (payload != null && payload.daysUntilRamadan >= 0 && payload.lastUpdated > 0L) {
                val syncedCal = java.util.Calendar.getInstance().apply { timeInMillis = payload.lastUpdated }
                val todayCal = java.util.Calendar.getInstance()
                val sameLocalDay =
                    syncedCal.get(java.util.Calendar.YEAR) == todayCal.get(java.util.Calendar.YEAR) &&
                        syncedCal.get(java.util.Calendar.DAY_OF_YEAR) == todayCal.get(java.util.Calendar.DAY_OF_YEAR)
                if (sameLocalDay) {
                    val eid = if (payload.upcomingEidName.isNotBlank() && payload.daysUntilEid in 0..60) {
                        "${payload.upcomingEidName} • ${payload.daysUntilEid}d"
                    } else {
                        ""
                    }
                    return OfflineRamadanState(
                        isRamadan = payload.isRamadanNow,
                        ramadanDay = payload.ramadanDay,
                        ramadanGregorianYear = payload.ramadanYear,
                        daysUntilRamadan = payload.daysUntilRamadan,
                        progress = payload.ramadanProgress.coerceIn(0.04f, 1f),
                        upcomingEidLabel = eid
                    )
                }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    val todayG = LocalDate.now()
                    val tomorrowG = todayG.plusDays(1)
                    val todayH = HijrahDate.now()
                    val hYear = todayH.get(ChronoField.YEAR)
                    val hMonth = todayH.get(ChronoField.MONTH_OF_YEAR)
                    val hDay = todayH.get(ChronoField.DAY_OF_MONTH)

                    val isRamadan = hMonth == 9
                    val targetRamYear = if (hMonth <= 9) hYear else hYear + 1
                    val nextRamadan = HijrahChronology.INSTANCE.date(targetRamYear, 9, 1)
                    val nextRamadanG = LocalDate.from(nextRamadan)
                    val daysUntil = if (isRamadan) 0 else (ChronoUnit.DAYS.between(tomorrowG, nextRamadanG).toInt() + 1).coerceAtLeast(0)
                    val progress = if (isRamadan) {
                        (hDay / 30f).coerceIn(0.04f, 1f)
                    } else {
                        ((354f - daysUntil.coerceAtMost(354)) / 354f).coerceIn(0.04f, 1f)
                    }

                    var eidLabel = ""
                    var minEidDays = Int.MAX_VALUE
                    val candidates = listOf(
                        Triple("Eid al-Fitr", hYear, Pair(10, 1)),
                        Triple("Eid al-Fitr", hYear + 1, Pair(10, 1)),
                        Triple("Eid al-Adha", hYear, Pair(12, 10)),
                        Triple("Eid al-Adha", hYear + 1, Pair(12, 10))
                    )
                    for ((label, yr, md) in candidates) {
                        val hd = HijrahChronology.INSTANCE.date(yr, md.first, md.second)
                        val gd = LocalDate.from(hd)
                        val diff = ChronoUnit.DAYS.between(todayG, gd).toInt()
                        if (diff in 0..60 && diff < minEidDays) {
                            minEidDays = diff
                            eidLabel = if (diff == 0) "$label Today!" else "$label • ${diff}d"
                        }
                    }

                    return OfflineRamadanState(
                        isRamadan = isRamadan,
                        ramadanDay = if (isRamadan) hDay else 0,
                        ramadanGregorianYear = if (isRamadan) todayG.year else nextRamadanG.year,
                        daysUntilRamadan = daysUntil,
                        progress = progress,
                        upcomingEidLabel = eidLabel
                    )
                } catch (t: Throwable) {
                    Log.w(TAG, "HijrahChronology offline calculation fallback", t)
                }
            }

            val days = if ((payload?.daysUntilRamadan ?: -1) >= 0) payload!!.daysUntilRamadan else 55
            val isRam = payload?.isRamadanNow ?: false
            val dayNum = payload?.ramadanDay ?: 0
            val year = payload?.ramadanYear ?: 2027
            val prog = payload?.ramadanProgress ?: 0.6f
            val eid = if (!payload?.upcomingEidName.isNullOrBlank() && (payload?.daysUntilEid ?: -1) in 0..60) {
                "${payload!!.upcomingEidName} • ${payload.daysUntilEid}d"
            } else {
                ""
            }
            return OfflineRamadanState(isRam, dayNum, year, days, prog, eid)
        }

        fun updateWidget(context: Context, mgr: AppWidgetManager, appWidgetId: Int) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_ramadan_countdown)
                val now = System.currentTimeMillis()
                val payload = WidgetPrefs.getPrayerPayload(context)
                val style = WidgetStyleHelper.parseConfig(context, payload, now, appWidgetId)

                views.setImageViewBitmap(
                    R.id.widget_bg_image,
                    WidgetStyleHelper.renderStripBackgroundBitmap(
                        surfaceStyle = style.surfaceStyle,
                        themeHex = style.themeHex,
                        opacityPercent = style.opacity,
                        accentHex = style.accentHex,
                        contrastGuardActive = style.contrastGuardActive
                    )
                )

                val state = computeOfflineState(payload)
                val fastingWindow = resolveFastingWindow(context, payload, now, style.hijriScript)

                val accentCol = Color.parseColor(style.accentHex)
                val textCol = Color.parseColor(style.textHex)
                val subCol = Color.parseColor(style.subHex)

                val accentDrawableRes = WidgetStyleHelper.resolveAccentPillDrawable(style.accentPreset, style.circadianWindow)
                val accentPillFill = WidgetStyleHelper.resolveAccentPillFillColor(style.accentPreset, style.circadianWindow, context)
                val accentContrastInk = WidgetStyleHelper.resolveContrastInk(accentPillFill)

                // Left Column: Iftar Pill
                views.setTextViewText(R.id.widget_iftar_label, "Iftar")
                views.setTextViewText(R.id.widget_iftar_time, fastingWindow.iftarDisplay)
                if (fastingWindow.isIftarNext) {
                    views.setInt(R.id.widget_iftar_pill, "setBackgroundResource", accentDrawableRes)
                    views.setTextColor(R.id.widget_iftar_label, accentContrastInk)
                    views.setTextColor(R.id.widget_iftar_time, accentContrastInk)
                } else {
                    views.setInt(R.id.widget_iftar_pill, "setBackgroundResource", R.drawable.widget_strip_pill_base)
                    views.setTextColor(R.id.widget_iftar_label, subCol)
                    views.setTextColor(R.id.widget_iftar_time, textCol)
                }

                // Right Column: Sahri / Suhoor Pill
                views.setTextViewText(R.id.widget_suhoor_label, "Sahri")
                views.setTextViewText(R.id.widget_suhoor_time, fastingWindow.suhoorDisplay)
                if (!fastingWindow.isIftarNext) {
                    views.setInt(R.id.widget_suhoor_pill, "setBackgroundResource", accentDrawableRes)
                    views.setTextColor(R.id.widget_suhoor_label, accentContrastInk)
                    views.setTextColor(R.id.widget_suhoor_time, accentContrastInk)
                } else {
                    views.setInt(R.id.widget_suhoor_pill, "setBackgroundResource", R.drawable.widget_strip_pill_base)
                    views.setTextColor(R.id.widget_suhoor_label, subCol)
                    views.setTextColor(R.id.widget_suhoor_time, textCol)
                }

                // Center Column: "Left" + Native <Chronometer android:countDown="true"> + Ramadan status + Micro-footer
                views.setTextColor(R.id.widget_countdown_label, subCol)
                val remainingMs = (fastingWindow.targetMs - now).coerceAtLeast(0L)
                views.setChronometerCountDown(R.id.widget_countdown_chrono, true)
                views.setChronometer(
                    R.id.widget_countdown_chrono,
                    SystemClock.elapsedRealtime() + remainingMs,
                    "%s",
                    true
                )
                views.setTextColor(R.id.widget_countdown_chrono, accentCol)

                val statusText = if (state.isRamadan) {
                    "Ramadan · Day ${state.ramadanDay}/30"
                } else {
                    "Ramadan · ${state.daysUntilRamadan}d"
                }
                views.setTextViewText(R.id.widget_ramadan_status, statusText)
                views.setTextColor(R.id.widget_ramadan_status, textCol)

                val cityPart = if (style.showCity && !payload?.locationLabel.isNullOrBlank()) {
                    payload!!.locationLabel.substringBefore(",").trim()
                } else {
                    ""
                }
                val secondaryPart = if (state.upcomingEidLabel.isNotBlank()) {
                    state.upcomingEidLabel
                } else {
                    fastingWindow.hijriLabel
                }
                val footerText = listOf(cityPart, secondaryPart).filter { it.isNotBlank() }.joinToString(" • ")
                if (footerText.isNotBlank()) {
                    views.setViewVisibility(R.id.widget_ramadan_footer, View.VISIBLE)
                    views.setTextViewText(R.id.widget_ramadan_footer, footerText)
                    views.setTextColor(R.id.widget_ramadan_footer, subCol)
                } else {
                    views.setViewVisibility(R.id.widget_ramadan_footer, View.GONE)
                }

                views.setTextColor(R.id.widget_btn_refresh, subCol)

                val refreshIntent = Intent(context, RamadanCountdownWidget::class.java).apply {
                    action = ACTION_WIDGET_REFRESH
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                }
                views.setOnClickPendingIntent(
                    R.id.widget_btn_refresh,
                    PendingIntent.getBroadcast(
                        context,
                        800 + appWidgetId,
                        refreshIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                )
                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetDeeplink.toRamadanPendingIntent(context, 810 + appWidgetId)
                )

                mgr.updateAppWidget(appWidgetId, views)
            } catch (t: Throwable) {
                Log.e(TAG, "Error updating RamadanCountdownWidget $appWidgetId", t)
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val act = intent.action ?: return
        if (act == ACTION_WIDGET_REFRESH ||
            act == Intent.ACTION_DATE_CHANGED ||
            act == Intent.ACTION_TIME_CHANGED ||
            act == Intent.ACTION_TIMEZONE_CHANGED
        ) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, RamadanCountdownWidget::class.java))
            ids.forEach { updateWidget(context, mgr, it) }
            WidgetSyncScheduler.scheduleNextTransition(context)
            WidgetPrefs.getPrayerPayload(context)?.let {
                WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
            }
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
        WidgetSyncScheduler.scheduleNextTransition(context)
        WidgetPrefs.getPrayerPayload(context)?.let {
            WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
        }
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetRefreshWorker.enqueuePeriodic(context)
        WidgetRefreshWorker.enqueueImmediate(context)
        WidgetSyncScheduler.scheduleNextTransition(context)
        WidgetPrefs.getPrayerPayload(context)?.let {
            WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, it)
        }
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
