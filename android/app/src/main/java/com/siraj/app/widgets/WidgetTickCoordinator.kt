package com.siraj.app.widgets

import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import com.siraj.app.widgets.circularclock.NoorCircularClockWidget
import com.siraj.app.widgets.compactstrip.NoorCompactStripWidget
import com.siraj.app.widgets.nextprayer.NextPrayerWidget
import com.siraj.app.widgets.qiblacompass.QiblaCompassWidget
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Adaptive Tick Coordinator for Siraj Home Screen Widgets.
 *
 * Tick modes:
 *  - "premium_1s" : 1s cadence regardless of power state (3600/hr)
 *  - "adaptive"   : 1s while screenOn && (charging || interactive), 15s screen-on battery,
 *                   60s screen-off (<= 60/hr)
 *  - "saver_1m"   : 60s cadence always (<= 60/hr)
 *
 * All countdown values are recomputed from wall-clock System.currentTimeMillis()
 * on every tick so there is zero drift.
 */
object WidgetTickCoordinator {

    private const val TAG = "WidgetTickCoordinator"
    private const val INTERACTIVE_WINDOW_MS = 30_000L

    private val handler = Handler(Looper.getMainLooper())
    private val receiverRegistered = AtomicBoolean(false)
    private var pendingTickRunnable: Runnable? = null
    private var lastTickAtMs = 0L
    private var lastQiblaTickAtMs = 0L

    @JvmStatic
    fun resolveIntervalMs(
        tickMode: String,
        screenOn: Boolean,
        charging: Boolean,
        interactive: Boolean
    ): Long {
        return when (tickMode) {
            "premium_1s" -> 1_000L
            "saver_1m" -> 60_000L
            else -> {
                if (screenOn && (charging || interactive)) {
                    1_000L
                } else if (screenOn) {
                    15_000L
                } else {
                    60_000L
                }
            }
        }
    }

    @JvmStatic
    fun isScreenOn(context: Context): Boolean {
        return try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            pm?.isInteractive ?: true
        } catch (e: Exception) {
            Log.w(TAG, "isScreenOn check failed", e)
            true
        }
    }

    @JvmStatic
    fun isCharging(context: Context): Boolean {
        return try {
            val batteryStatus = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val plugged = batteryStatus?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0
            val status = batteryStatus?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            plugged != 0 ||
                status == BatteryManager.BATTERY_STATUS_CHARGING ||
                status == BatteryManager.BATTERY_STATUS_FULL
        } catch (e: Exception) {
            Log.w(TAG, "isCharging check failed", e)
            false
        }
    }

    @JvmStatic
    fun isInteractive(context: Context): Boolean {
        val last = WidgetPrefs.lastInteractiveMs(context)
        return last > 0L && (System.currentTimeMillis() - last) < INTERACTIVE_WINDOW_MS
    }

    @JvmStatic
    fun ensureScreenPowerReceiver(context: Context) {
        if (!receiverRegistered.compareAndSet(false, true)) return
        try {
            val appCtx = context.applicationContext ?: context
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_POWER_CONNECTED)
                addAction(Intent.ACTION_POWER_DISCONNECTED)
            }
            val receiver = object : BroadcastReceiver() {
                override fun onReceive(ctx: Context, intent: Intent) {
                    val act = intent.action ?: return
                    if (act == Intent.ACTION_SCREEN_OFF) {
                        // Immediately stop rapid 1s/15s ticks when screen turns off
                        cancelPendingTick()
                    }
                    scheduleNextTick(ctx)
                }
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
                appCtx.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                appCtx.registerReceiver(receiver, filter)
            }
        } catch (e: Exception) {
            receiverRegistered.set(false)
            Log.w(TAG, "Failed registering screen/power receiver", e)
        }
    }

    @JvmStatic
    fun cancelPendingTick() {
        pendingTickRunnable?.let { handler.removeCallbacks(it) }
        pendingTickRunnable = null
    }

    @JvmStatic
    fun scheduleNextTick(context: Context) {
        val appCtx = context.applicationContext ?: context
        ensureScreenPowerReceiver(appCtx)
        cancelPendingTick()

        if (!WidgetSyncScheduler.hasAnyActiveWidgets(appCtx)) {
            return
        }

        val tickMode = WidgetPrefs.getTickMode(appCtx)
        val screenOn = isScreenOn(appCtx)
        val charging = isCharging(appCtx)
        val interactive = isInteractive(appCtx)
        val intervalMs = resolveIntervalMs(tickMode, screenOn, charging, interactive)

        // When screen is OFF in adaptive or saver_1m, never spin a 1s/15s handler loop;
        // rely on 60s+ cadence and transition alarms so screen-off stays <= 60/hr.
        if (!screenOn && tickMode != "premium_1s") {
            val runnable = Runnable {
                val now = System.currentTimeMillis()
                if (now - lastTickAtMs >= 60_000L) {
                    performWallClockTick(appCtx)
                }
                scheduleNextTick(appCtx)
            }
            pendingTickRunnable = runnable
            handler.postDelayed(runnable, 60_000L)
            return
        }

        val runnable = Runnable {
            performWallClockTick(appCtx)
            scheduleNextTick(appCtx)
        }
        pendingTickRunnable = runnable
        handler.postDelayed(runnable, intervalMs)
    }

    @JvmStatic
    fun performWallClockTick(context: Context) {
        val now = System.currentTimeMillis()
        val tickMode = WidgetPrefs.getTickMode(context)
        val screenOn = isScreenOn(context)

        // Hard rate guard: when screen is off in adaptive/saver_1m, enforce >= 60s spacing
        if (!screenOn && tickMode != "premium_1s" && (now - lastTickAtMs) < 59_500L) {
            return
        }

        lastTickAtMs = now
        WidgetPrefs.recordWidgetUpdateTimestamp(context, screenOn)

        try {
            val mgr = AppWidgetManager.getInstance(context) ?: return
            listOf(
                NextPrayerWidget::class.java,
                NoorCircularClockWidget::class.java,
                NoorCompactStripWidget::class.java
            ).forEach { cls ->
                val ids = mgr.getAppWidgetIds(ComponentName(context, cls))
                if (ids != null && ids.isNotEmpty()) {
                    when (cls) {
                        NextPrayerWidget::class.java -> ids.forEach {
                            NextPrayerWidget.updateWidget(context, mgr, it, partialOnly = true)
                        }
                        NoorCircularClockWidget::class.java -> ids.forEach {
                            NoorCircularClockWidget.updateWidget(context, mgr, it, partialOnly = true)
                        }
                        NoorCompactStripWidget::class.java -> ids.forEach {
                            NoorCompactStripWidget.updateWidget(context, mgr, it, partialOnly = true)
                        }
                    }
                }
            }
            // Qibla Compass updates every 30s (battery-safe) when screen is on (60s when off)
            val qiblaIds = mgr.getAppWidgetIds(ComponentName(context, QiblaCompassWidget::class.java))
            if (qiblaIds != null && qiblaIds.isNotEmpty() && (now - lastQiblaTickAtMs) >= 30_000L) {
                lastQiblaTickAtMs = now
                qiblaIds.forEach {
                    QiblaCompassWidget.updateWidget(context, mgr, it, partialOnly = true)
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "performWallClockTick error", e)
        }
    }

    @JvmStatic
    fun getStatsJson(context: Context): String {
        val tickMode = WidgetPrefs.getTickMode(context)
        val screenOn = isScreenOn(context)
        val charging = isCharging(context)
        val interactive = isInteractive(context)
        val intervalMs = resolveIntervalMs(tickMode, screenOn, charging, interactive)
        val (totalHour, screenOffHour) = WidgetPrefs.getMeasuredUpdatesLastHour(context)

        return JSONObject().apply {
            put("tickMode", tickMode)
            put("intervalMs", intervalMs)
            put("screenOn", screenOn)
            put("charging", charging)
            put("interactive", interactive)
            put("updatesLastHour", totalHour)
            put("screenOffUpdatesLastHour", screenOffHour)
        }.toString()
    }
}
