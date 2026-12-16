package com.siraj.app;

import android.annotation.SuppressLint;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Exact non-colliding weekly scheduler for Friday Sunnah reminders:
 *  - ID 5101: Surah Al-Kahf morning reminder
 *  - ID 5201: Friday After-Asr 80x Durood Shareef reminder
 *
 * Mirrors WebView completion state (`fridayDate`, `kahfDone`, `duroodDone`) in
 * SharedPreferences ("siraj_jumuah_prefs") so BootReceiver and ticks never
 * re-arm an already completed reminder for the active Friday while keeping
 * future Fridays armed indefinitely.
 *
 * Uses AlarmManager.setExactAndAllowWhileIdle (never setAlarmClock) so Fard
 * OS Kernel NextAlarmClock reporting stays dedicated to the 5 daily prayers.
 */
public final class JumuahReminderScheduler {

    private static final String TAG = "JumuahReminderScheduler";
    public static final String PREFS_NAME = "siraj_jumuah_prefs";

    public static final int KAHF_ALARM_ID = 5101;
    public static final int DUROOD_ALARM_ID = 5201;

    public static final String KIND_KAHF = "kahf";
    public static final String KIND_DUROOD = "durood";

    public static final String EXTRA_KIND = "jumuah_kind";
    public static final String EXTRA_TARGET_FRIDAY = "jumuah_friday_date";
    public static final String EXTRA_TRIGGER_MS = "jumuah_trigger_ms";

    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_FRIDAY_DATE = "friday_date";
    private static final String KEY_KAHF_DONE = "kahf_done";
    private static final String KEY_DUROOD_DONE = "durood_done";
    private static final String KEY_KAHF_THIS_MS = "kahf_this_ms";
    private static final String KEY_KAHF_NEXT_MS = "kahf_next_ms";
    private static final String KEY_DUROOD_THIS_MS = "durood_this_ms";
    private static final String KEY_DUROOD_NEXT_MS = "durood_next_ms";
    private static final String KEY_THIS_FRIDAY_YMD = "this_friday_ymd";
    private static final String KEY_NEXT_FRIDAY_YMD = "next_friday_ymd";
    private static final String KEY_KAHF_ARMED_MS = "kahf_armed_ms";
    private static final String KEY_DUROOD_ARMED_MS = "durood_armed_ms";

    public static final String KEY_KAHF_TITLE = "kahf_title";
    public static final String KEY_KAHF_BODY = "kahf_body";
    public static final String KEY_DUROOD_TITLE = "durood_title";
    public static final String KEY_DUROOD_BODY = "durood_body";
    public static final String KEY_SUBTEXT = "subtext";

    private static final long ONE_WEEK_MS = 7L * 24L * 60L * 60L * 1000L;
    private static final Object LOCK = new Object();

    private JumuahReminderScheduler() {}

    public static String formatEpochYmd(long epochMs) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(epochMs));
    }

    public static void syncFromBridge(
            Context context,
            boolean enabled,
            String fridayDate,
            boolean kahfDone,
            boolean duroodDone,
            long kahfThisMs,
            long kahfNextMs,
            long duroodThisMs,
            long duroodNextMs,
            String thisFridayYmd,
            String nextFridayYmd,
            String kahfTitle,
            String kahfBody,
            String duroodTitle,
            String duroodBody,
            String subtext
    ) {
        if (context == null) return;
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            SharedPreferences.Editor ed = prefs.edit();
            ed.putBoolean(KEY_ENABLED, enabled);
            ed.putString(KEY_FRIDAY_DATE, fridayDate != null ? fridayDate : "");
            ed.putBoolean(KEY_KAHF_DONE, kahfDone);
            ed.putBoolean(KEY_DUROOD_DONE, duroodDone);
            ed.putLong(KEY_KAHF_THIS_MS, kahfThisMs);
            ed.putLong(KEY_KAHF_NEXT_MS, kahfNextMs);
            ed.putLong(KEY_DUROOD_THIS_MS, duroodThisMs);
            ed.putLong(KEY_DUROOD_NEXT_MS, duroodNextMs);
            ed.putString(KEY_THIS_FRIDAY_YMD, thisFridayYmd != null ? thisFridayYmd : "");
            ed.putString(KEY_NEXT_FRIDAY_YMD, nextFridayYmd != null ? nextFridayYmd : "");
            if (kahfTitle != null && !kahfTitle.isEmpty()) ed.putString(KEY_KAHF_TITLE, kahfTitle);
            if (kahfBody != null && !kahfBody.isEmpty()) ed.putString(KEY_KAHF_BODY, kahfBody);
            if (duroodTitle != null && !duroodTitle.isEmpty()) ed.putString(KEY_DUROOD_TITLE, duroodTitle);
            if (duroodBody != null && !duroodBody.isEmpty()) ed.putString(KEY_DUROOD_BODY, duroodBody);
            if (subtext != null && !subtext.isEmpty()) ed.putString(KEY_SUBTEXT, subtext);
            ed.apply();

            applyScheduleFromPrefsLocked(context, prefs);
        }
    }

    public static void applyScheduleFromPrefs(Context context) {
        if (context == null) return;
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            applyScheduleFromPrefsLocked(context, prefs);
        }
    }

    public static void armNextFridayAfterFire(Context context, String kind, long firedMs) {
        if (context == null || kind == null) return;
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            if (!prefs.getBoolean(KEY_ENABLED, false)) {
                cancelAllLocked(context, prefs);
                return;
            }

            long now = System.currentTimeMillis();
            boolean isKahf = KIND_KAHF.equals(kind);
            long candidate = isKahf ? prefs.getLong(KEY_KAHF_NEXT_MS, 0L) : prefs.getLong(KEY_DUROOD_NEXT_MS, 0L);
            if (candidate <= now + 5_000L) {
                long base = firedMs > 0L ? firedMs : now;
                candidate = base + ONE_WEEK_MS;
                while (candidate <= now + 5_000L) {
                    candidate += ONE_WEEK_MS;
                }
            }

            String nextYmd = formatEpochYmd(candidate);
            SharedPreferences.Editor ed = prefs.edit();
            if (isKahf) {
                ed.putLong(KEY_KAHF_THIS_MS, candidate);
                ed.putLong(KEY_KAHF_NEXT_MS, candidate + ONE_WEEK_MS);
                ed.putLong(KEY_KAHF_ARMED_MS, candidate);
                ed.putString(KEY_THIS_FRIDAY_YMD, nextYmd);
                ed.putString(KEY_NEXT_FRIDAY_YMD, formatEpochYmd(candidate + ONE_WEEK_MS));
            } else {
                ed.putLong(KEY_DUROOD_THIS_MS, candidate);
                ed.putLong(KEY_DUROOD_NEXT_MS, candidate + ONE_WEEK_MS);
                ed.putLong(KEY_DUROOD_ARMED_MS, candidate);
            }
            ed.apply();

            scheduleExact(
                    context,
                    isKahf ? KAHF_ALARM_ID : DUROOD_ALARM_ID,
                    kind,
                    nextYmd,
                    candidate
            );
        }
    }

    public static void cancelAll(Context context) {
        if (context == null) return;
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            cancelAllLocked(context, prefs);
        }
    }

    public static JSONObject getDiagnosticsSnapshot(Context context) {
        JSONObject obj = new JSONObject();
        if (context == null) return obj;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            obj.put("enabled", prefs.getBoolean(KEY_ENABLED, false));
            obj.put("fridayDate", prefs.getString(KEY_FRIDAY_DATE, ""));
            obj.put("kahfDone", prefs.getBoolean(KEY_KAHF_DONE, false));
            obj.put("duroodDone", prefs.getBoolean(KEY_DUROOD_DONE, false));
            obj.put("kahfArmedMs", prefs.getLong(KEY_KAHF_ARMED_MS, 0L));
            obj.put("duroodArmedMs", prefs.getLong(KEY_DUROOD_ARMED_MS, 0L));
        } catch (Throwable t) {
            Log.w(TAG, "Failed to read Jumu'ah diagnostics snapshot", t);
        }
        return obj;
    }

    private static void applyScheduleFromPrefsLocked(Context context, SharedPreferences prefs) {
        boolean enabled = prefs.getBoolean(KEY_ENABLED, false);
        if (!enabled) {
            cancelAllLocked(context, prefs);
            return;
        }

        long now = System.currentTimeMillis();
        String completedFriday = prefs.getString(KEY_FRIDAY_DATE, "");
        String thisFridayYmd = prefs.getString(KEY_THIS_FRIDAY_YMD, "");
        String nextFridayYmd = prefs.getString(KEY_NEXT_FRIDAY_YMD, "");

        boolean kahfDone = prefs.getBoolean(KEY_KAHF_DONE, false);
        boolean duroodDone = prefs.getBoolean(KEY_DUROOD_DONE, false);

        long kahfThisMs = prefs.getLong(KEY_KAHF_THIS_MS, 0L);
        long kahfNextMs = prefs.getLong(KEY_KAHF_NEXT_MS, 0L);
        long duroodThisMs = prefs.getLong(KEY_DUROOD_THIS_MS, 0L);
        long duroodNextMs = prefs.getLong(KEY_DUROOD_NEXT_MS, 0L);

        boolean sameFridayCompletedKahf =
                kahfDone && completedFriday != null && !completedFriday.isEmpty() && completedFriday.equals(thisFridayYmd);
        boolean sameFridayCompletedDurood =
                duroodDone && completedFriday != null && !completedFriday.isEmpty() && completedFriday.equals(thisFridayYmd);

        long kahfTargetMs = pickTargetTimestamp(now, kahfThisMs, kahfNextMs, sameFridayCompletedKahf);
        long duroodTargetMs = pickTargetTimestamp(now, duroodThisMs, duroodNextMs, sameFridayCompletedDurood);

        SharedPreferences.Editor ed = prefs.edit();
        if (kahfTargetMs > 0L) {
            String targetYmd = (kahfTargetMs == kahfThisMs && !thisFridayYmd.isEmpty())
                    ? thisFridayYmd
                    : (!nextFridayYmd.isEmpty() && kahfTargetMs == kahfNextMs
                        ? nextFridayYmd
                        : formatEpochYmd(kahfTargetMs));
            scheduleExact(context, KAHF_ALARM_ID, KIND_KAHF, targetYmd, kahfTargetMs);
            ed.putLong(KEY_KAHF_ARMED_MS, kahfTargetMs);
        } else {
            cancelAlarmId(context, KAHF_ALARM_ID, KIND_KAHF);
            ed.putLong(KEY_KAHF_ARMED_MS, 0L);
        }

        if (duroodTargetMs > 0L) {
            String targetYmd = (duroodTargetMs == duroodThisMs && !thisFridayYmd.isEmpty())
                    ? thisFridayYmd
                    : (!nextFridayYmd.isEmpty() && duroodTargetMs == duroodNextMs
                        ? nextFridayYmd
                        : formatEpochYmd(duroodTargetMs));
            scheduleExact(context, DUROOD_ALARM_ID, KIND_DUROOD, targetYmd, duroodTargetMs);
            ed.putLong(KEY_DUROOD_ARMED_MS, duroodTargetMs);
        } else {
            cancelAlarmId(context, DUROOD_ALARM_ID, KIND_DUROOD);
            ed.putLong(KEY_DUROOD_ARMED_MS, 0L);
        }
        ed.apply();
    }

    private static long pickTargetTimestamp(long nowMs, long thisMs, long nextMs, boolean doneForThisFriday) {
        if (!doneForThisFriday && thisMs > nowMs + 5_000L) {
            return thisMs;
        }
        if (nextMs > nowMs + 5_000L) {
            return nextMs;
        }
        long base = nextMs > 0L ? nextMs : thisMs;
        if (base <= 0L) return 0L;
        while (base <= nowMs + 5_000L) {
            base += ONE_WEEK_MS;
        }
        return base;
    }

    private static void cancelAllLocked(Context context, SharedPreferences prefs) {
        cancelAlarmId(context, KAHF_ALARM_ID, KIND_KAHF);
        cancelAlarmId(context, DUROOD_ALARM_ID, KIND_DUROOD);
        prefs.edit()
                .putLong(KEY_KAHF_ARMED_MS, 0L)
                .putLong(KEY_DUROOD_ARMED_MS, 0L)
                .apply();
    }

    private static PendingIntent buildReceiverPendingIntent(
            Context context,
            int alarmId,
            String kind,
            String targetFridayYmd,
            long triggerMs,
            int flags
    ) {
        Intent intent = new Intent(context, JumuahReminderReceiver.class);
        intent.setAction("com.siraj.app.JUMUAH_REMINDER_" + kind.toUpperCase(Locale.US));
        intent.putExtra(EXTRA_KIND, kind);
        if (targetFridayYmd != null) {
            intent.putExtra(EXTRA_TARGET_FRIDAY, targetFridayYmd);
        }
        intent.putExtra(EXTRA_TRIGGER_MS, triggerMs);
        return PendingIntent.getBroadcast(context, alarmId, intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void cancelAlarmId(Context context, int alarmId, String kind) {
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            PendingIntent pi = buildReceiverPendingIntent(
                    context,
                    alarmId,
                    kind,
                    null,
                    0L,
                    PendingIntent.FLAG_NO_CREATE
            );
            if (pi != null) {
                if (am != null) {
                    am.cancel(pi);
                }
                pi.cancel();
            }
        } catch (Throwable t) {
            Log.w(TAG, "Cancel failed for alarm " + alarmId, t);
        }
    }

    @SuppressLint("MissingPermission")
    private static void scheduleExact(
            Context context,
            int alarmId,
            String kind,
            String targetFridayYmd,
            long triggerMs
    ) {
        if (triggerMs <= System.currentTimeMillis() + 5_000L) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;

        PendingIntent pi = buildReceiverPendingIntent(
                context,
                alarmId,
                kind,
                targetFridayYmd,
                triggerMs,
                PendingIntent.FLAG_UPDATE_CURRENT
        );

        try {
            boolean canExact = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                canExact = am.canScheduleExactAlarms();
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                if (canExact) {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi);
                } else {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi);
                }
            } else if (canExact) {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerMs, pi);
            }
        } catch (SecurityException se) {
            Log.w(TAG, "Exact Jumu'ah alarm fell back to inexact idle", se);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerMs, pi);
            }
        } catch (Throwable t) {
            Log.e(TAG, "Failed scheduling Jumu'ah alarm " + alarmId, t);
        }
    }
}
