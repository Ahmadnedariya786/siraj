package com.siraj.app.widgets

import android.app.NotificationChannel
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.ForegroundInfo
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.siraj.app.R
import com.siraj.app.widgets.circularclock.NoorCircularClockWidget
import com.siraj.app.widgets.compactstrip.NoorCompactStripWidget
import com.siraj.app.widgets.dailyayah.DailyAyahWidget
import com.siraj.app.widgets.dailyhadith.DailyHadithWidget
import com.siraj.app.widgets.dailynames.DailyNamesWidget
import com.siraj.app.widgets.nextprayer.NextPrayerWidget
import com.siraj.app.widgets.qiblacompass.QiblaCompassWidget
import com.siraj.app.widgets.quranprogress.QuranProgressWidget
import com.siraj.app.widgets.ramadancountdown.RamadanCountdownWidget
import com.siraj.app.widgets.tasbeeh.TasbeehWidget
import java.util.concurrent.TimeUnit

/**
 * Single WorkManager worker that refreshes all 10 widgets.
 *
 * Runs:
 *  - Periodic (every 30 minutes) via [enqueuePeriodic]
 *  - One-shot (expedited) via [enqueueImmediate]
 *
 * Motion-based refresh is handled by WidgetForegroundService.
 * This is the ONLY refresh trigger besides the prayer-time alarm.
 * No broadcasts, no Capacitor callbacks. Single source of truth.
 */
class WidgetRefreshWorker(
    ctx: Context,
    params: WorkerParameters
) : CoroutineWorker(ctx, params) {

    companion object {
        private const val TAG = "WidgetRefreshWorker"
        private const val NOTIFICATION_ID = 9901
        private const val CHANNEL_ID = "widget_sync_channel"
        private const val WORK_TAG = "noor_widget_periodic"

        val WIDGET_PROVIDERS = listOf(
            NextPrayerWidget(),
            NoorCircularClockWidget(),
            NoorCompactStripWidget(),
            QiblaCompassWidget(),
            RamadanCountdownWidget(),
            DailyNamesWidget(),
            DailyAyahWidget(),
            DailyHadithWidget(),
            QuranProgressWidget(),
            TasbeehWidget()
        )

        /**
         * Enqueue (or keep) the 30-minute periodic refresh.
         * Safe to call multiple times — KEEP policy preserves existing schedule.
         */
        fun enqueuePeriodic(context: Context) {
            val periodicWork = PeriodicWorkRequestBuilder<WidgetRefreshWorker>(
                30, TimeUnit.MINUTES
            ).build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_TAG,
                ExistingPeriodicWorkPolicy.KEEP,
                periodicWork
            )
            Log.d(TAG, "Periodic refresh enqueued (30 min interval)")
        }

        /**
         * Enqueue an immediate expedited refresh.
         */
        private const val IMMEDIATE_WORK_TAG = "widget_immediate"

        fun enqueueImmediate(context: Context) {
            val workRequest = OneTimeWorkRequestBuilder<WidgetRefreshWorker>()
                .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
                .build()
            WorkManager.getInstance(context).enqueueUniqueWork(
                IMMEDIATE_WORK_TAG,
                ExistingWorkPolicy.REPLACE,
                workRequest
            )
        }

        /**
         * Immediately updates and broadcasts ACTION_APPWIDGET_UPDATE to every single
         * registered Siraj AppWidgetProvider class (all 7 widgets including NoorCompactStripWidget).
         */
        @JvmStatic
        fun refreshAllWidgetsNow(context: Context) {
            try {
                val screenOn = WidgetTickCoordinator.isScreenOn(context)
                WidgetPrefs.recordWidgetUpdateTimestamp(context, screenOn)
                WidgetTickCoordinator.scheduleNextTick(context)
                val mgr = AppWidgetManager.getInstance(context) ?: return
                WIDGET_PROVIDERS.forEach { provider ->
                    try {
                        val cn = ComponentName(context, provider::class.java)
                        val ids = mgr.getAppWidgetIds(cn)
                        if (ids != null && ids.isNotEmpty()) {
                            val updateIntent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
                                component = cn
                                putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
                            }
                            context.sendBroadcast(updateIntent)
                            provider.onUpdate(context, mgr, ids)
                        }
                    } catch (e: Exception) {
                        Log.w(TAG, "refreshAllWidgetsNow failed for ${provider::class.java.simpleName}", e)
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "refreshAllWidgetsNow error", e)
            }
        }

        // NOTE: motion-based refresh lives in WidgetForegroundService (StepListener).
        // The duplicated sensor registration that used to live here was never
        // invoked and has been removed.
    }

    override suspend fun doWork(): Result {
        return try {
            val ctx = applicationContext
            val mgr = AppWidgetManager.getInstance(ctx)

            // Refresh each widget with individual error isolation
            var anySuccess = false
            WIDGET_PROVIDERS.forEach { provider ->
                try {
                    refreshWidget(ctx, mgr, provider)
                    anySuccess = true
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to refresh ${provider::class.java.simpleName}, continuing with others", e)
                }
            }

            // Self-cancel the periodic worker when no widget instances remain.
            val hasAnyInstances = WIDGET_PROVIDERS.any { provider ->
                val cls = provider::class.java
                mgr.getAppWidgetIds(ComponentName(ctx, cls)).isNotEmpty()
            }
            if (!hasAnyInstances) {
                Log.d(TAG, "No widget instances remain — cancelling periodic worker")
                WorkManager.getInstance(ctx).cancelUniqueWork(WORK_TAG)
            }

            // If ALL widgets failed, retry. If some succeeded, consider it a partial success.
            if (!anySuccess) {
                Log.e(TAG, "All widget refreshes failed")
                Result.retry()
            } else {
                Log.d(TAG, "Widget refresh completed (partial success ok)")
                Result.success()
            }
        } catch (e: Exception) {
            Log.e(TAG, "Worker failed unexpectedly", e)
            Result.retry()
        }
    }

    override suspend fun getForegroundInfo(): ForegroundInfo {
        ensureChannel(applicationContext)
        val notification = NotificationCompat.Builder(applicationContext, CHANNEL_ID)
            .setSmallIcon(com.siraj.app.SirajIconHelper.getNotificationSmallIconRes(applicationContext))
            .setLargeIcon(com.siraj.app.SirajIconHelper.getNotificationLargeIconBitmap(applicationContext))
            .setColor(0xFFD4AF37.toInt())
            .setContentTitle(applicationContext.getString(R.string.notif_widget_sync_text))
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build()
        return ForegroundInfo(NOTIFICATION_ID, notification)
    }

    private fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return
        if (nm.getNotificationChannel(CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                context.getString(R.string.notif_channel_widget_sync),
                NotificationManager.IMPORTANCE_MIN
            ).apply {
                description = context.getString(R.string.notif_channel_widget_sync_desc)
                setShowBadge(false)
                enableVibration(false)
                setSound(null, null)
            }
            nm.createNotificationChannel(channel)
        }
    }

    private fun refreshWidget(
        context: Context,
        mgr: AppWidgetManager,
        provider: android.appwidget.AppWidgetProvider
    ) {
        try {
            val ids = mgr.getAppWidgetIds(ComponentName(context, provider::class.java))
            if (ids.isEmpty()) return

            // Dispatch to onUpdate via the standard AppWidgetProvider mechanism.
            // We call onUpdate directly so we don't need to broadcast an intent.
            provider.onUpdate(context, mgr, ids)
        } catch (e: Exception) {
            Log.w(TAG, "Failed to refresh ${provider::class.java.simpleName}", e)
        }
    }
}
