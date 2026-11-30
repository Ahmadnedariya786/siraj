package com.siraj.app.widgets;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Self-Chaining Native Transition & OS Lifecycle Receiver.
 *
 * Fires on:
 *  - Exact prayer / Makruh / Midnight transition alarms
 *  - BOOT_COMPLETED / LOCKED_BOOT_COMPLETED
 *  - MY_PACKAGE_REPLACED
 *  - TIME_SET / TIMEZONE_CHANGED / DATE_CHANGED
 *  - SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED
 *
 * On every trigger:
 *  1. Immediately re-renders ALL active instances of ALL 7 Siraj AppWidgetProviders
 *     from the cached 7-day JSON payload (NO WebView required).
 *  2. Immediately schedules the NEXT boundary transition alarm in the chain.
 *  3. Ensures the 15-minute WorkManager watchdog is armed if widgets are active.
 */
public class WidgetTransitionReceiver extends BroadcastReceiver {

    private static final String TAG = "WidgetTransitionRx";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        Log.d(TAG, "onReceive: " + action);

        PendingResult pendingResult = goAsync();
        try {
            // Keep noisy persistent foreground service stopped
            WidgetForegroundService.stop(context);

            // 1. Re-render ALL active instances of ALL 7 Siraj AppWidgetProviders
            WidgetRefreshWorker.refreshAllWidgetsNow(context);

            // 2. Self-chain the NEXT exact transition alarm (prayer / Makruh / midnight)
            WidgetSyncScheduler.scheduleNextTransition(context);

            // 3. Ensure 15-minute WorkManager watchdog is active while any widget is pinned
            if (WidgetSyncScheduler.hasAnyActiveWidgets(context)) {
                WidgetWatchdogWorker.enqueuePeriodic(context);
            } else {
                WidgetWatchdogWorker.cancelPeriodic(context);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Error handling widget transition broadcast", t);
        } finally {
            pendingResult.finish();
        }
    }
}
