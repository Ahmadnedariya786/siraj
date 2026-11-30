package com.siraj.app.widgets;

import android.content.Context;
import android.util.Log;

import androidx.annotation.NonNull;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import java.util.concurrent.TimeUnit;

/**
 * Layer 2: 15-Minute Self-Healing WorkManager Watchdog.
 *
 * Runs every 15 minutes while at least one Siraj widget is pinned:
 *  1. Smoothly advances Circular Clock, Next Prayer, and 6-Prayer Strip progress arcs/bars.
 *  2. Self-heals if ColorOS / Xiaomi / Samsung Doze ever deferred or dropped an exact alarm.
 *  3. Re-arms the next exact transition alarm via WidgetSyncScheduler.
 */
public class WidgetWatchdogWorker extends Worker {

    private static final String TAG = "WidgetWatchdogWorker";
    public static final String UNIQUE_WORK_NAME = "siraj_widget_watchdog_15m";

    public WidgetWatchdogWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        try {
            if (!WidgetSyncScheduler.hasAnyActiveWidgets(ctx)) {
                Log.d(TAG, "No active widgets remain — cancelling 15m watchdog");
                cancelPeriodic(ctx);
                WidgetSyncScheduler.cancelTransitionAlarm(ctx);
                return Result.success();
            }

            // 1. Refresh all 7 widgets (advances progress arcs/bars & checks date rollover)
            WidgetRefreshWorker.refreshAllWidgetsNow(ctx);

            // 2. Self-heal exact transition alarm chain
            WidgetSyncScheduler.scheduleNextTransition(ctx);

            Log.d(TAG, "15m watchdog sync completed successfully");
            return Result.success();
        } catch (Throwable t) {
            Log.e(TAG, "15m watchdog sync failed", t);
            return Result.retry();
        }
    }

    public static void enqueuePeriodic(Context context) {
        if (context == null) return;
        try {
            PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                WidgetWatchdogWorker.class,
                15,
                TimeUnit.MINUTES
            ).build();

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            );
            Log.d(TAG, "Enqueued 15m WidgetWatchdogWorker (KEEP)");
        } catch (Throwable t) {
            Log.e(TAG, "Failed to enqueue WidgetWatchdogWorker", t);
        }
    }

    public static void cancelIfNoWidgets(Context context) {
        if (context == null) return;
        if (!WidgetSyncScheduler.hasAnyActiveWidgets(context)) {
            cancelPeriodic(context);
            WidgetSyncScheduler.cancelTransitionAlarm(context);
        }
    }

    public static void cancelPeriodic(Context context) {
        if (context == null) return;
        try {
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME);
            Log.d(TAG, "Cancelled 15m WidgetWatchdogWorker");
        } catch (Throwable t) {
            Log.w(TAG, "Failed to cancel WidgetWatchdogWorker", t);
        }
    }
}
