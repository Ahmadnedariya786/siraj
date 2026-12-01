package com.siraj.app.widgets

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

/**
 * WidgetBridge — the single Capacitor plugin that the React/TypeScript side
 * uses to push data to the native Android widgets.
 *
 * Exposes exactly four methods:
 *  - syncPrayerData(payload)
 *  - syncDailyContent(payload)
 *  - syncQuranProgress(payload)
 *  - pushTasbeehIncrement(count)
 *
 * Each method:
 *  1. Validates the payload.
 *  2. Writes to [WidgetPrefs] (background-thread-safe via SharedPreferences).
 *  3. Triggers an expedited [WidgetRefreshWorker].
 *  4. For prayer data: also reschedules the next prayer alarm.
 *
 * Replaces the deleted `WidgetPlugin.java` which had multiple overlapping methods.
 */
@CapacitorPlugin(name = "WidgetBridge")
class WidgetBridge : Plugin() {

    companion object {
        private const val TAG = "WidgetBridge"
    }

    // ─────────────────────────────────────────────────────────
    // 1) syncPrayerData
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun syncPrayerData(call: PluginCall) {
        try {
            val prayerDataStr = call.getString("payload")
            if (prayerDataStr.isNullOrEmpty()) {
                call.reject("payload is required")
                return
            }

            val payload = PrayerPayload.fromJson(prayerDataStr)
            if (payload == null) {
                call.reject("invalid prayer payload")
                return
            }

            // Validate exactly 6 prayers (Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha)
            if (payload.prayers.size != 6) {
                call.reject("invalid prayer payload: expected 6 prayers, got ${payload.prayers.size}")
                return
            }

            // Validate nextPrayerIndex is in valid range
            if (payload.nextPrayerIndex < 0 || payload.nextPrayerIndex >= 6) {
                call.reject("invalid prayer payload: nextPrayerIndex out of range")
                return
            }

            // Validate nextPrayerIndex matches an existing prayer entry
            if (payload.prayers.getOrNull(payload.nextPrayerIndex) == null) {
                call.reject("invalid prayer payload: nextPrayerIndex has no matching prayer")
                return
            }

            val context = getContext()
            WidgetPrefs.savePrayerPayload(context, payload)
            WidgetPrefs.saveTickMode(context, payload.tickMode)
            if (payload.todayCheckIns.isNotEmpty()) {
                val todayKey = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
                val obj = JSONObject().apply {
                    payload.todayCheckIns.forEach { (k, v) -> put(k, v) }
                }
                WidgetPrefs.savePrayerCheckIns(context, todayKey, obj.toString())
            }
            WidgetAlarmScheduler.scheduleNextPrayerAlarm(context, payload)
            WidgetSyncScheduler.scheduleNextTransition(context)
            WidgetTickCoordinator.scheduleNextTick(context)
            if (WidgetSyncScheduler.hasAnyActiveWidgets(context)) {
                WidgetWatchdogWorker.enqueuePeriodic(context)
            }
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(context)
            }
            WidgetRefreshWorker.enqueueImmediate(context)

            Log.d(TAG, "Prayer data synced: ${payload.prayers.size} prayers, next=${payload.nextPrayerIndex}")
            call.resolve(JSObject().put("status", "ok"))
        } catch (e: Exception) {
            Log.e(TAG, "syncPrayerData error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 2) syncDailyContent
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun syncDailyContent(call: PluginCall) {
        try {
            val contentStr = call.getString("payload")
            if (contentStr.isNullOrEmpty()) {
                call.reject("payload is required")
                return
            }

            val payload = DailyContentPayload.fromJson(contentStr)
            if (payload == null) {
                call.reject("invalid daily content payload")
                return
            }

            val context = getContext()
            WidgetPrefs.saveDailyContent(context, payload)
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(context)
            }
            WidgetRefreshWorker.enqueueImmediate(context)

            Log.d(TAG, "Daily content synced: ayah=${payload.ayah.reference}, hadith=${payload.hadith.source}")
            call.resolve(JSObject().put("status", "ok"))
        } catch (e: Exception) {
            Log.e(TAG, "syncDailyContent error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 3) syncQuranProgress
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun syncQuranProgress(call: PluginCall) {
        try {
            val progressStr = call.getString("payload")
            if (progressStr.isNullOrEmpty()) {
                call.reject("payload is required")
                return
            }

            val payload = QuranProgressPayload.fromJson(progressStr)
            if (payload == null) {
                call.reject("invalid quran progress payload")
                return
            }

            val context = getContext()
            WidgetPrefs.saveQuranProgress(context, payload)
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(context)
            }
            WidgetRefreshWorker.enqueueImmediate(context)

            Log.d(TAG, "Quran progress synced: ${payload.totalPercent}%")
            call.resolve(JSObject().put("status", "ok"))
        } catch (e: Exception) {
            Log.e(TAG, "syncQuranProgress error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 4) pushTasbeehIncrement
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun pushTasbeehIncrement(call: PluginCall) {
        try {
            val count = call.getLong("count") ?: 0L
            if (count <= 0) {
                call.reject("count must be > 0")
                return
            }

            val context = getContext()
            WidgetPrefs.addTasbeehTotal(context, count)
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(context)
            }
            WidgetRefreshWorker.enqueueImmediate(context)

            Log.d(TAG, "Tasbeeh total bumped by $count")
            call.resolve(JSObject().put("status", "ok"))
        } catch (e: Exception) {
            Log.e(TAG, "pushTasbeehIncrement error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 5) getTasbeehState (two-way sync from native widget -> web)
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun getTasbeehState(call: PluginCall) {
        try {
            val state = WidgetPrefs.getTasbeehState(getContext())
            call.resolve(JSObject().apply {
                put("totalCount", state.totalCount)
                put("sessionCount", state.sessionCount)
                put("currentDhikr", state.currentDhikr)
                put("targetPerSession", state.targetPerSession)
                put("lastIncrementAt", state.lastIncrementAt)
            })
        } catch (e: Exception) {
            Log.e(TAG, "getTasbeehState error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 6) syncPrayerCheckIns (two-way strip check-in sync)
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun syncPrayerCheckIns(call: PluginCall) {
        try {
            val dateKey = call.getString("dateKey")
            val checkInsJson = call.getString("checkInsJson")
            if (dateKey.isNullOrBlank() || checkInsJson.isNullOrBlank()) {
                call.reject("dateKey and checkInsJson are required")
                return
            }
            val context = getContext()
            WidgetPrefs.savePrayerCheckIns(context, dateKey, checkInsJson)
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(context)
            }
            call.resolve(JSObject().put("status", "ok"))
        } catch (e: Exception) {
            Log.e(TAG, "syncPrayerCheckIns error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 7) consumePendingWidgetCheckIns (drain native taps for 5s undo toast)
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun consumePendingWidgetCheckIns(call: PluginCall) {
        try {
            val itemsJson = WidgetPrefs.consumePendingWidgetCheckInsJson(getContext())
            call.resolve(JSObject().put("itemsJson", itemsJson))
        } catch (e: Exception) {
            Log.e(TAG, "consumePendingWidgetCheckIns error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 8) getWidgetTickStats (Adaptive Tick X-Ray telemetry)
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun getWidgetTickStats(call: PluginCall) {
        try {
            val json = JSONObject(WidgetTickCoordinator.getStatsJson(getContext()))
            call.resolve(JSObject().apply {
                put("tickMode", json.optString("tickMode", "adaptive"))
                put("intervalMs", json.optLong("intervalMs", 60000L))
                put("screenOn", json.optBoolean("screenOn", true))
                put("charging", json.optBoolean("charging", false))
                put("interactive", json.optBoolean("interactive", false))
                put("updatesLastHour", json.optInt("updatesLastHour", 0))
                put("screenOffUpdatesLastHour", json.optInt("screenOffUpdatesLastHour", 0))
            })
        } catch (e: Exception) {
            Log.e(TAG, "getWidgetTickStats error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    // ─────────────────────────────────────────────────────────
    // 9) Per-Instance Config & Apply-to-All (Widget Pass W2)
    // ─────────────────────────────────────────────────────────
    @PluginMethod
    fun getWidgetInstanceConfig(call: PluginCall) {
        try {
            val widgetId = call.getInt("widgetId") ?: -1
            if (widgetId <= 0) {
                call.reject("valid widgetId is required")
                return
            }
            val cfg = WidgetPrefs.getInstanceConfig(getContext(), widgetId) ?: WidgetPrefs.getWidgetStyleConfig(getContext())
            call.resolve(JSObject().put("configJson", cfg ?: ""))
        } catch (e: Exception) {
            Log.e(TAG, "getWidgetInstanceConfig error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    @PluginMethod
    fun saveWidgetInstanceConfig(call: PluginCall) {
        try {
            val widgetId = call.getInt("widgetId") ?: -1
            val widgetType = call.getString("widgetType") ?: "next_prayer"
            val configJson = call.getString("configJson")
            if (widgetId <= 0 || configJson.isNullOrBlank()) {
                call.reject("widgetId and configJson are required")
                return
            }
            val ctx = getContext()
            WidgetPrefs.saveInstanceConfig(ctx, widgetId, widgetType, configJson)
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(ctx)
            }
            call.resolve(JSObject().put("status", "ok"))
        } catch (e: Exception) {
            Log.e(TAG, "saveWidgetInstanceConfig error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    @PluginMethod
    fun applyConfigToWidgetType(call: PluginCall) {
        try {
            val widgetType = call.getString("widgetType")
            val configJson = call.getString("configJson")
            if (widgetType.isNullOrBlank() || configJson.isNullOrBlank()) {
                call.reject("widgetType and configJson are required")
                return
            }
            val ctx = getContext()
            val mgr = android.appwidget.AppWidgetManager.getInstance(ctx)
            val providerCls: Class<*> = when (widgetType.lowercase()) {
                "circular_clock" -> com.siraj.app.widgets.circularclock.NoorCircularClockWidget::class.java
                "compact_strip" -> com.siraj.app.widgets.compactstrip.NoorCompactStripWidget::class.java
                "qibla_compass" -> com.siraj.app.widgets.qiblacompass.QiblaCompassWidget::class.java
                "ramadan_countdown" -> com.siraj.app.widgets.ramadancountdown.RamadanCountdownWidget::class.java
                "daily_names" -> com.siraj.app.widgets.dailynames.DailyNamesWidget::class.java
                "daily_ayah" -> com.siraj.app.widgets.dailyayah.DailyAyahWidget::class.java
                "daily_hadith" -> com.siraj.app.widgets.dailyhadith.DailyHadithWidget::class.java
                "quran_progress" -> com.siraj.app.widgets.quranprogress.QuranProgressWidget::class.java
                "tasbeeh" -> com.siraj.app.widgets.tasbeeh.TasbeehWidget::class.java
                else -> com.siraj.app.widgets.nextprayer.NextPrayerWidget::class.java
            }
            val ids = mgr.getAppWidgetIds(android.content.ComponentName(ctx, providerCls)) ?: intArrayOf()
            val updated = WidgetPrefs.applyConfigToWidgetIds(ctx, ids, widgetType, configJson)
            Handler(Looper.getMainLooper()).post {
                WidgetRefreshWorker.refreshAllWidgetsNow(ctx)
            }
            call.resolve(JSObject().put("updatedCount", updated))
        } catch (e: Exception) {
            Log.e(TAG, "applyConfigToWidgetType error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    @PluginMethod
    fun listWidgetInstances(call: PluginCall) {
        try {
            val ctx = getContext()
            val mgr = android.appwidget.AppWidgetManager.getInstance(ctx)
            val arr = org.json.JSONArray()
            val customMap = WidgetPrefs.getAllInstanceRecordsJson(ctx)
            val providers = listOf(
                "next_prayer" to com.siraj.app.widgets.nextprayer.NextPrayerWidget::class.java,
                "circular_clock" to com.siraj.app.widgets.circularclock.NoorCircularClockWidget::class.java,
                "compact_strip" to com.siraj.app.widgets.compactstrip.NoorCompactStripWidget::class.java,
                "qibla_compass" to com.siraj.app.widgets.qiblacompass.QiblaCompassWidget::class.java,
                "ramadan_countdown" to com.siraj.app.widgets.ramadancountdown.RamadanCountdownWidget::class.java,
                "daily_names" to com.siraj.app.widgets.dailynames.DailyNamesWidget::class.java,
                "daily_ayah" to com.siraj.app.widgets.dailyayah.DailyAyahWidget::class.java,
                "daily_hadith" to com.siraj.app.widgets.dailyhadith.DailyHadithWidget::class.java,
                "quran_progress" to com.siraj.app.widgets.quranprogress.QuranProgressWidget::class.java,
                "tasbeeh" to com.siraj.app.widgets.tasbeeh.TasbeehWidget::class.java
            )
            for ((typeKey, cls) in providers) {
                val ids = mgr.getAppWidgetIds(android.content.ComponentName(ctx, cls)) ?: intArrayOf()
                for (id in ids) {
                    arr.put(JSONObject().apply {
                        put("widgetId", id)
                        put("widgetType", typeKey)
                        put("hasCustomConfig", customMap.has(id.toString()))
                    })
                }
            }
            call.resolve(JSObject().put("instancesJson", arr.toString()))
        } catch (e: Exception) {
            Log.e(TAG, "listWidgetInstances error", e)
            call.reject("Failed: ${e.message}")
        }
    }

    @PluginMethod
    fun getMaterialYouAccentColor(call: PluginCall) {
        try {
            val (accentHex, _, _) = WidgetStyleHelper.resolveMaterialYouColors(getContext())
            call.resolve(JSObject().put("accentHex", accentHex))
        } catch (e: Exception) {
            Log.e(TAG, "getMaterialYouAccentColor error", e)
            call.resolve(JSObject().put("accentHex", "#E6C255"))
        }
    }
}
