package com.siraj.app.widgets;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/**
 * Layer 1 Native Exact Transition Alarm Scheduler.
 *
 * Computes the exact next transition timestamp strictly in native Java from the
 * 7-day cached SharedPreferences JSON payload:
 *  - Next Fard prayer / Sunrise start across upcomingDays
 *  - Next Makruh window start/end (Sunrise+15m, Zawal, Sunset-15m)
 *  - Next local Midnight (00:00:05) for Hijri, Gregorian, Daily Ayah & Daily Hadith rollover
 *
 * Uses requestCode 9101 (isolated from Adhan setAlarmClock requestCodes).
 */
public final class WidgetSyncScheduler {

    private static final String TAG = "WidgetSyncScheduler";
    public static final String ACTION_TRANSITION_ALARM = "com.siraj.app.WIDGET_TRANSITION_ALARM";
    private static final int TRANSITION_REQUEST_CODE = 9101;
    private static final long BOUNDARY_BUFFER_MS = 1000L; // +1s so countdown flips cleanly at 00:00

    private WidgetSyncScheduler() {}

    public static void scheduleNextTransition(Context context) {
        if (context == null) return;
        try {
            if (!hasAnyActiveWidgets(context)) {
                cancelTransitionAlarm(context);
                return;
            }

            AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (alarmManager == null) return;

            long now = System.currentTimeMillis();
            PrayerPayload payload = WidgetPrefs.INSTANCE.getPrayerPayload(context);
            long triggerAtMs = computeNextTransitionMs(now, payload);

            PendingIntent pendingIntent = buildTransitionPendingIntent(context);
            alarmManager.cancel(pendingIntent);

            boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms();
            if (canExact) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent);
                Log.d(TAG, "Scheduled exact widget transition alarm at " + formatTime(triggerAtMs));
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent);
                Log.w(TAG, "Exact alarm permission denied; scheduled inexact widget transition at " + formatTime(triggerAtMs));
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed to schedule next widget transition", t);
        }
    }

    public static long computeNextTransitionMs(long nowMs, PrayerPayload payload) {
        List<Long> candidates = new ArrayList<>();

        // 1. Always include next local Midnight (00:00:05) for date/Hijri/Ayah/Hadith rollover
        Calendar midnight = Calendar.getInstance();
        midnight.setTimeInMillis(nowMs);
        midnight.add(Calendar.DAY_OF_YEAR, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 5);
        midnight.set(Calendar.MILLISECOND, 0);
        candidates.add(midnight.getTimeInMillis());

        // 2. Include all prayer starts & Makruh start/end boundaries from 7-day cached JSON
        if (payload != null) {
            List<DayPrayerSchedule> days = payload.getUpcomingDays();
            if (days != null && !days.isEmpty()) {
                for (DayPrayerSchedule day : days) {
                    if (day.getPrayers() != null) {
                        for (PrayerEntry entry : day.getPrayers()) {
                            long t = entry.getTime();
                            if (t + BOUNDARY_BUFFER_MS > nowMs) {
                                candidates.add(t + BOUNDARY_BUFFER_MS);
                            }
                        }
                    }
                    addIfFuture(candidates, day.getMakruhSunriseStartMs(), nowMs);
                    addIfFuture(candidates, day.getMakruhSunriseEndMs(), nowMs);
                    addIfFuture(candidates, day.getMakruhZawaalStartMs(), nowMs);
                    addIfFuture(candidates, day.getMakruhZawaalEndMs(), nowMs);
                    addIfFuture(candidates, day.getMakruhSunsetStartMs(), nowMs);
                    addIfFuture(candidates, day.getMakruhSunsetEndMs(), nowMs);
                    addIfFuture(candidates, day.getSuhoorEpochMs(), nowMs);
                    addIfFuture(candidates, day.getIftarEpochMs(), nowMs);
                }
            } else if (payload.getPrayers() != null) {
                for (PrayerEntry entry : payload.getPrayers()) {
                    long t = entry.getTime();
                    if (t + BOUNDARY_BUFFER_MS > nowMs) {
                        candidates.add(t + BOUNDARY_BUFFER_MS);
                    }
                }
                addIfFuture(candidates, payload.getMakruhSunriseStartMs(), nowMs);
                addIfFuture(candidates, payload.getMakruhSunriseEndMs(), nowMs);
                addIfFuture(candidates, payload.getMakruhZawaalStartMs(), nowMs);
                addIfFuture(candidates, payload.getMakruhZawaalEndMs(), nowMs);
                addIfFuture(candidates, payload.getMakruhSunsetStartMs(), nowMs);
                addIfFuture(candidates, payload.getMakruhSunsetEndMs(), nowMs);
                addIfFuture(candidates, payload.getSuhoorEpochMs(), nowMs);
                addIfFuture(candidates, payload.getIftarEpochMs(), nowMs);
                addIfFuture(candidates, payload.getTomorrowSuhoorEpochMs(), nowMs);
            }
        }

        Collections.sort(candidates);
        for (Long candidate : candidates) {
            if (candidate != null && candidate > nowMs) {
                return candidate;
            }
        }
        return nowMs + 15 * 60 * 1000L;
    }

    private static void addIfFuture(List<Long> candidates, long tsMs, long nowMs) {
        if (tsMs > 0L && tsMs + BOUNDARY_BUFFER_MS > nowMs) {
            candidates.add(tsMs + BOUNDARY_BUFFER_MS);
        }
    }

    public static void cancelTransitionAlarm(Context context) {
        try {
            AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (alarmManager != null) {
                alarmManager.cancel(buildTransitionPendingIntent(context));
            }
        } catch (Throwable t) {
            Log.w(TAG, "Failed to cancel widget transition alarm", t);
        }
    }

    public static boolean hasAnyActiveWidgets(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            if (mgr == null) return false;
            for (Object provider : WidgetRefreshWorker.Companion.getWIDGET_PROVIDERS()) {
                ComponentName cn = new ComponentName(context, provider.getClass());
                int[] ids = mgr.getAppWidgetIds(cn);
                if (ids != null && ids.length > 0) {
                    return true;
                }
            }
        } catch (Throwable t) {
            Log.w(TAG, "hasAnyActiveWidgets check failed", t);
        }
        return false;
    }

    private static PendingIntent buildTransitionPendingIntent(Context context) {
        Intent intent = new Intent(context, WidgetTransitionReceiver.class);
        intent.setAction(ACTION_TRANSITION_ALARM);
        return PendingIntent.getBroadcast(
            context,
            TRANSITION_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
    }

    private static String formatTime(long ms) {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date(ms));
    }
}
