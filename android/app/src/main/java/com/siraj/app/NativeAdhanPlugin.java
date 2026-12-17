package com.siraj.app;

import android.content.Context;
import android.util.Log;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Capacitor bridge for native prayer alarm scheduling, kernel diagnostics, and playback controls.
 * Uses 64-bit long epoch timestamps throughout (zero 32-bit int truncation).
 */
@CapacitorPlugin(name = "NativeAdhanPlugin")
public class NativeAdhanPlugin extends Plugin {
    private static final String TAG = "NativeAdhanPlugin";

    @PluginMethod
    public void schedule(PluginCall call) {
        Context context = getContext();
        JSArray alarms = call.getArray("alarms");
        boolean enabled = call.getBoolean("enabled", true);
        JSObject prayerAlertsObj = call.getObject("prayerAlerts");

        if (alarms == null) {
            call.reject("Missing 'alarms' array");
            return;
        }

        if (prayerAlertsObj != null) {
            NativeAdhanScheduler.setPrayerAlerts(context, enabled, extractPrayerAlertMap(prayerAlertsObj));
        }

        List<NativeAdhanScheduler.ScheduledAdhan> parsedList = new ArrayList<>();
        for (int i = 0; i < alarms.length(); i++) {
            try {
                JSONObject alarmObject = alarms.getJSONObject(i);

                int id = alarmObject.optInt("id", -1);
                // Strictly parse epoch milliseconds as 64-bit double -> long (NEVER 32-bit int!)
                long triggerAt = -1L;
                if (alarmObject.has("triggerAt") && !alarmObject.isNull("triggerAt")) {
                    double rawTrigger = alarmObject.optDouble("triggerAt", -1.0);
                    if (!Double.isNaN(rawTrigger) && !Double.isInfinite(rawTrigger) && rawTrigger > 0.0) {
                        triggerAt = Math.round(rawTrigger);
                    }
                }

                String prayerName = alarmObject.optString("prayerName", "Prayer");
                if (prayerAlertsObj != null && !NativeAdhanScheduler.isPrayerAlertEnabled(context, prayerName)) {
                    continue;
                }
                String prayerTime = alarmObject.optString("prayerTime", "");
                String adhanUrl = alarmObject.optString("adhanUrl", "/audio/adhan-makkah.mp3");
                boolean overrideSilent = alarmObject.optBoolean("overrideSilent", false);
                boolean maxVolume = alarmObject.optBoolean("maxVolume", false);
                boolean playAdhanAudio = alarmObject.optBoolean("playAdhanAudio", true);

                if (id < 0 || triggerAt <= 0L) {
                    continue;
                }

                parsedList.add(new NativeAdhanScheduler.ScheduledAdhan(
                        id, triggerAt, prayerName, prayerTime, adhanUrl, overrideSilent, maxVolume, playAdhanAudio));
            } catch (JSONException parseError) {
                Log.w(TAG, "Skipping invalid native adhan alarm item at index " + i, parseError);
            }
        }

        int scheduled = NativeAdhanScheduler.replaceAllAlarms(context, parsedList, enabled);

        JSObject result = new JSObject();
        result.put("scheduled", scheduled);
        result.put("enabled", enabled);
        call.resolve(result);
    }

    @PluginMethod
    public void clear(PluginCall call) {
        Context context = getContext();
        JSObject prayerAlertsObj = call.getObject("prayerAlerts");
        Boolean disableMaster = call.getBoolean("disableMaster");
        if (prayerAlertsObj != null) {
            boolean master = disableMaster != null ? !disableMaster : NativeAdhanScheduler.isEnabled(context);
            NativeAdhanScheduler.setPrayerAlerts(context, master, extractPrayerAlertMap(prayerAlertsObj));
        } else if (Boolean.TRUE.equals(disableMaster)) {
            NativeAdhanScheduler.setEnabled(context, false);
        }
        NativeAdhanScheduler.clearAll(context);

        JSObject result = new JSObject();
        result.put("status", "cleared");
        result.put("count", NativeAdhanScheduler.getScheduledCount(context));
        call.resolve(result);
    }

    @PluginMethod
    public void setPrayerAlerts(PluginCall call) {
        Context context = getContext();
        boolean masterEnabled = call.getBoolean("masterEnabled", NativeAdhanScheduler.isEnabled(context));
        JSObject alertsObj = call.getObject("alerts");
        if (alertsObj == null) {
            alertsObj = call.getObject("prayerAlerts");
        }
        Map<String, Boolean> map = alertsObj != null ? extractPrayerAlertMap(alertsObj) : extractPrayerAlertMap(call.getData());
        NativeAdhanScheduler.setPrayerAlerts(context, masterEnabled, map);
        if (!masterEnabled) {
            NativeAdhanScheduler.clearAll(context);
        }

        JSObject result = new JSObject();
        result.put("synced", true);
        result.put("masterEnabled", masterEnabled);
        result.put("count", NativeAdhanScheduler.getScheduledCount(context));
        result.put("prayerAlerts", mapToJSObject(NativeAdhanScheduler.getPrayerAlertsMap(context)));
        call.resolve(result);
    }

    private static Map<String, Boolean> extractPrayerAlertMap(JSONObject obj) {
        Map<String, Boolean> map = new HashMap<>();
        if (obj == null) return map;
        String[] keys = {"fajr", "dhuhr", "asr", "maghrib", "isha"};
        for (String key : keys) {
            if (obj.has(key) && !obj.isNull(key)) {
                map.put(key, obj.optBoolean(key, true));
            }
        }
        return map;
    }

    private static JSObject mapToJSObject(Map<String, Boolean> map) {
        JSObject out = new JSObject();
        for (Map.Entry<String, Boolean> entry : map.entrySet()) {
            out.put(entry.getKey(), entry.getValue());
        }
        return out;
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", true);
        NativeAdhanScheduler.setEnabled(getContext(), enabled);

        JSObject result = new JSObject();
        result.put("enabled", enabled);
        result.put("count", NativeAdhanScheduler.getScheduledCount(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("enabled", NativeAdhanScheduler.isEnabled(getContext()));
        result.put("count", NativeAdhanScheduler.getScheduledCount(getContext()));
        result.put("prayerAlerts", mapToJSObject(NativeAdhanScheduler.getPrayerAlertsMap(getContext())));
        call.resolve(result);
    }

    @PluginMethod
    public void scheduleTest60sAlarm(PluginCall call) {
        String prayerName = call.getString("prayerName", "Fajr");
        String prayerTime = call.getString("prayerTime", "");
        boolean playAudio = call.getBoolean("playAudio", true);

        long triggerAtMs = NativeAdhanScheduler.scheduleTest60sAlarm(getContext(), prayerName, prayerTime, playAudio);
        JSObject result = new JSObject();
        result.put("scheduled", triggerAtMs > 0L);
        result.put("triggerAtMs", triggerAtMs);
        call.resolve(result);
    }

    @PluginMethod
    public void getAlarmKernelDiagnostics(PluginCall call) {
        try {
            JSONObject diag = NativeAdhanScheduler.getAlarmKernelDiagnostics(getContext());
            call.resolve(JSObject.fromJSONObject(diag));
        } catch (Exception e) {
            Log.e(TAG, "Failed reading alarm kernel diagnostics", e);
            call.reject("Failed reading alarm kernel diagnostics: " + e.getMessage());
        }
    }

    @PluginMethod
    public void clearTraceLog(PluginCall call) {
        NativeAdhanScheduler.clearTraceLog(getContext());
        call.resolve(new JSObject().put("cleared", true));
    }

    @PluginMethod
    public void canScheduleExactAlarms(PluginCall call) {
        JSObject result = new JSObject();
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
            android.app.AlarmManager alarmManager = (android.app.AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
            boolean canSchedule = NativeAdhanScheduler.canUseExactAlarms(getContext(), alarmManager);
            result.put("canSchedule", canSchedule);
        } else {
            result.put("canSchedule", true);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void requestExactAlarmPermission(PluginCall call) {
        JSObject result = new JSObject();
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
            try {
                android.app.AlarmManager alarmManager = (android.app.AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
                if (alarmManager != null && !alarmManager.canScheduleExactAlarms()) {
                    android.content.Intent intent = new android.content.Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                    intent.setData(android.net.Uri.parse("package:" + getContext().getPackageName()));
                    intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                    result.put("opened", true);
                    call.resolve(result);
                    return;
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed to launch ACTION_REQUEST_SCHEDULE_EXACT_ALARM intent", e);
                try {
                    android.content.Intent intent = new android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(android.net.Uri.parse("package:" + getContext().getPackageName()));
                    intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                    getContext().startActivity(intent);
                    result.put("opened", true);
                    call.resolve(result);
                    return;
                } catch (Exception ex) {
                    Log.e(TAG, "Failed to launch app details settings", ex);
                    call.reject("Could not open settings: " + ex.getMessage());
                    return;
                }
            }
        }
        result.put("opened", false);
        result.put("alreadyGranted", true);
        call.resolve(result);
    }

    @PluginMethod
    public void syncJumuahReminders(PluginCall call) {
        Context context = getContext();
        boolean enabled = call.getBoolean("enabled", true);
        String fridayDate = call.getString("fridayDate", "");
        boolean kahfDone = call.getBoolean("kahfDone", false);
        boolean duroodDone = call.getBoolean("duroodDone", false);

        Double kahfThisDouble = call.getDouble("kahfThisMs", 0.0);
        Double kahfNextDouble = call.getDouble("kahfNextMs", 0.0);
        Double duroodThisDouble = call.getDouble("duroodThisMs", 0.0);
        Double duroodNextDouble = call.getDouble("duroodNextMs", 0.0);

        long kahfThisMs = kahfThisDouble != null ? kahfThisDouble.longValue() : 0L;
        long kahfNextMs = kahfNextDouble != null ? kahfNextDouble.longValue() : 0L;
        long duroodThisMs = duroodThisDouble != null ? duroodThisDouble.longValue() : 0L;
        long duroodNextMs = duroodNextDouble != null ? duroodNextDouble.longValue() : 0L;

        String thisFridayYmd = call.getString("thisFridayYmd", "");
        String nextFridayYmd = call.getString("nextFridayYmd", "");
        String kahfTitle = call.getString("kahfTitle", "");
        String kahfBody = call.getString("kahfBody", "");
        String duroodTitle = call.getString("duroodTitle", "");
        String duroodBody = call.getString("duroodBody", "");
        String subtext = call.getString("subtext", "");

        JumuahReminderScheduler.syncFromBridge(
                context,
                enabled,
                fridayDate,
                kahfDone,
                duroodDone,
                kahfThisMs,
                kahfNextMs,
                duroodThisMs,
                duroodNextMs,
                thisFridayYmd,
                nextFridayYmd,
                kahfTitle,
                kahfBody,
                duroodTitle,
                duroodBody,
                subtext
        );

        try {
            JSONObject snap = JumuahReminderScheduler.getDiagnosticsSnapshot(context);
            call.resolve(JSObject.fromJSONObject(snap));
        } catch (JSONException e) {
            JSObject fallback = new JSObject();
            fallback.put("synced", true);
            call.resolve(fallback);
        }
    }

    @PluginMethod
    public void getJumuahReminderStatus(PluginCall call) {
        try {
            JSONObject snap = JumuahReminderScheduler.getDiagnosticsSnapshot(getContext());
            call.resolve(JSObject.fromJSONObject(snap));
        } catch (JSONException e) {
            call.resolve(new JSObject());
        }
    }
}
