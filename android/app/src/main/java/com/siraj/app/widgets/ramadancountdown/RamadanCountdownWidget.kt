package com.siraj.app.widgets.ramadancountdown

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.util.Log
import android.view.View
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
import java.time.LocalDate
import java.time.chrono.HijrahChronology
import java.time.chrono.HijrahDate
import java.time.temporal.ChronoField
import java.time.temporal.ChronoUnit

/**
 * Ramadan Countdown Widget (4×1)
 *
 * 100% offline Hijri calendar countdown:
 *  - Shows "Ramadan YYYY • N days" with radial progress arc outside Ramadan
 *  - Shows "Ramadan Day D/30" with today's Suhoor & Iftar times during Ramadan
 *  - Shows upcoming Eid al-Fitr / Eid al-Adha chip within 60 days
 *  - Deep-links to /ramadan on tap
 */
class RamadanCountdownWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "RamadanCountdownWidget"
        private const val ACTION_WIDGET_REFRESH = "com.siraj.app.WIDGET_REFRESH"

        data class OfflineRamadanState(
            val isRamadan: Boolean,
            val ramadanDay: Int,
            val ramadanGregorianYear: Int,
            val daysUntilRamadan: Int,
            val progress: Float,
            val upcomingEidLabel: String
        )

        fun computeOfflineState(payload: PrayerPayload?): OfflineRamadanState {
            // Single Source of Truth: when today's web Hijri engine payload is synced, use its canonical
            // daysUntilRamadan() count (whole days from tomorrow to 1 Ramadan inclusive) so widget & /ramadan match 100%.
            if (payload != null && payload.daysUntilRamadan >= 0 && payload.lastUpdated > 0L) {
                val syncedCal = java.util.Calendar.getInstance().apply { timeInMillis = payload.lastUpdated }
                val todayCal = java.util.Calendar.getInstance()
                val sameLocalDay =
                    syncedCal.get(java.util.Calendar.YEAR) == todayCal.get(java.util.Calendar.YEAR) &&
                    syncedCal.get(java.util.Calendar.DAY_OF_YEAR) == todayCal.get(java.util.Calendar.DAY_OF_YEAR)
                if (sameLocalDay) {
                    val eid = if (!payload.upcomingEidName.isNullOrBlank() && payload.daysUntilEid in 0..60) {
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
                    // Whole days from tomorrow to 1 Ramadan inclusive
                    val daysUntil = if (isRamadan) 0 else (ChronoUnit.DAYS.between(tomorrowG, nextRamadanG).toInt() + 1).coerceAtLeast(0)
                    val progress = if (isRamadan) {
                        (hDay / 30f).coerceIn(0.04f, 1f)
                    } else {
                        ((354f - daysUntil.coerceAtMost(354)) / 354f).coerceIn(0.04f, 1f)
                    }

                    // Check Eid al-Fitr (10/1) & Eid al-Adha (12/10) within next 60 days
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

            // Pre-API 26 or fallback: consume payload snapshot synced from web Hijri engine
            val days = if ((payload?.daysUntilRamadan ?: -1) >= 0) payload!!.daysUntilRamadan else 142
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
                views.setImageViewBitmap(
                    R.id.widget_ramadan_arc,
                    WidgetStyleHelper.renderRamadanArcBitmap(128, state.progress, style.accentHex)
                )

                val accentCol = Color.parseColor(style.accentHex)
                val textCol = Color.parseColor(style.textHex)
                val subCol = Color.parseColor(style.subHex)

                val rawFajr = payload?.prayers?.firstOrNull { it.name.contains("fajr", true) }?.formattedTime ?: "05:46"
                val rawMaghrib = payload?.prayers?.firstOrNull { it.name.contains("maghrib", true) }?.formattedTime ?: "05:55"
                val stripAmPm = Regex("\\s*(AM|PM)", RegexOption.IGNORE_CASE)
                val fajrStr = rawFajr.replace(stripAmPm, "").trim()
                val maghribStr = rawMaghrib.replace(stripAmPm, "").trim()

                if (state.isRamadan) {
                    views.setTextViewText(R.id.widget_ramadan_arc_label, "${state.ramadanDay}/30")
                    views.setTextViewText(R.id.widget_ramadan_headline, "Ramadan Day ${state.ramadanDay}/30")
                    views.setTextViewText(R.id.widget_ramadan_subline, "Suhoor $fajrStr • Iftar $maghribStr")
                } else {
                    val unit = if (state.daysUntilRamadan == 1) "day" else "days"
                    views.setTextViewText(R.id.widget_ramadan_arc_label, "${state.daysUntilRamadan}d")
                    views.setTextViewText(
                        R.id.widget_ramadan_headline,
                        "Ramadan ${state.ramadanGregorianYear} • ${state.daysUntilRamadan} $unit"
                    )
                    views.setTextViewText(
                        R.id.widget_ramadan_subline,
                        "Suhoor $fajrStr • Iftar $maghribStr"
                    )
                }

                views.setTextColor(R.id.widget_ramadan_arc_label, accentCol)
                views.setTextColor(R.id.widget_ramadan_headline, textCol)
                views.setTextColor(R.id.widget_ramadan_subline, subCol)

                if (state.upcomingEidLabel.isNotBlank()) {
                    views.setViewVisibility(R.id.widget_eid_chip, View.VISIBLE)
                    views.setTextViewText(R.id.widget_eid_chip, state.upcomingEidLabel)
                    views.setTextColor(R.id.widget_eid_chip, accentCol)
                } else {
                    views.setViewVisibility(R.id.widget_eid_chip, View.GONE)
                }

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
        if (act == ACTION_WIDGET_REFRESH || act == Intent.ACTION_DATE_CHANGED || act == Intent.ACTION_TIME_CHANGED) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, RamadanCountdownWidget::class.java))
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
