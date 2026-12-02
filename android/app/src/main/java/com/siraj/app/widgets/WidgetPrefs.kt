package com.siraj.app.widgets

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit

/**
 * Typed wrapper around SharedPreferences for all widget data.
 *
 * Single source of truth: one prefs file (`NoorConnectWidgetPrefs`),
 * one set of keys, all reads/writes go through this object.
 *
 * Concurrency: SharedPreferences is process-safe and thread-safe.
 * For Tasbeeh increments (which can fire rapidly), use [TasbeehLock].
 */
object WidgetPrefs {

    private const val PREFS_NAME = "NoorConnectWidgetPrefs"

    // Keys for raw JSON payloads (each is one of the WidgetPayloads data classes)
    private const val KEY_PRAYER_PAYLOAD = "prayer_payload"
    private const val KEY_DAILY_CONTENT_PAYLOAD = "daily_content_payload"
    private const val KEY_QURAN_PROGRESS_PAYLOAD = "quran_progress_payload"
    private const val KEY_TASBEEH_STATE = "tasbeeh_state"
    private const val KEY_WIDGET_STYLE_CONFIG = "widget_style_config"

    // Sync metadata
    private const val KEY_LAST_PRAYER_SYNC = "last_prayer_sync_ms"
    private const val KEY_LAST_CONTENT_SYNC = "last_content_sync_ms"
    private const val KEY_LAST_PROGRESS_SYNC = "last_progress_sync_ms"

    // Strip Check-In Sync (Bidirectional with 'salah-tracker')
    private const val KEY_PRAYER_CHECKINS_BY_DATE = "prayer_checkins_by_date"
    private const val KEY_PENDING_WIDGET_CHECKINS = "pending_widget_checkins"

    // Adaptive Tick & Motion Metadata
    private const val KEY_TICK_MODE = "widget_tick_mode"
    private const val KEY_FLUID_ANIMATIONS = "widget_fluid_animations"
    private const val KEY_UPDATE_TIMESTAMPS = "widget_update_timestamps_json"
    private const val KEY_LAST_INTERACTIVE_MS = "widget_last_interactive_ms"

    // Widget Pass W2: Per-Instance Config & Qibla Compass Sensor Snapshot
    private const val KEY_INSTANCE_CONFIGS = "widget_instance_configs_v1"
    private const val KEY_LAST_COMPASS_HEADING = "widget_last_compass_heading_deg"
    private const val KEY_LOGO_EDITION = "siraj_widget_logo_edition"

    fun privatePrefs(context: Context): SharedPreferences {
        val targetContext = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N && !context.isDeviceProtectedStorage) {
            context.createDeviceProtectedStorageContext()
        } else {
            context
        }
        return targetContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    // ─────────── Prayer ───────────

    fun savePrayerPayload(context: Context, payload: PrayerPayload) {
        privatePrefs(context).edit(commit = true) {
            putString(KEY_PRAYER_PAYLOAD, payload.toJson().toString())
            putLong(KEY_LAST_PRAYER_SYNC, System.currentTimeMillis())
        }
    }

    fun getPrayerPayload(context: Context): PrayerPayload? {
        val json = privatePrefs(context).getString(KEY_PRAYER_PAYLOAD, null) ?: return null
        return PrayerPayload.fromJson(json)
    }

    fun lastPrayerSyncMs(context: Context): Long =
        privatePrefs(context).getLong(KEY_LAST_PRAYER_SYNC, 0L)

    // ─────────── Widget Customizer Style ───────────

    fun saveWidgetStyleConfig(context: Context, jsonConfig: String) {
        privatePrefs(context).edit(commit = true) {
            putString(KEY_WIDGET_STYLE_CONFIG, jsonConfig)
            try {
                val o = org.json.JSONObject(jsonConfig)
                val tm = o.optString("tickMode", "adaptive")
                if (tm in listOf("premium_1s", "adaptive", "saver_1m")) {
                    putString(KEY_TICK_MODE, tm)
                }
                if (o.has("fluidAnimations")) {
                    putBoolean(KEY_FLUID_ANIMATIONS, o.optBoolean("fluidAnimations", true))
                }
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "Failed extracting tickMode/fluidAnimations", e)
            }
        }
    }

    fun getWidgetStyleConfig(context: Context): String? =
        privatePrefs(context).getString(KEY_WIDGET_STYLE_CONFIG, null)

    fun getTickMode(context: Context): String =
        privatePrefs(context).getString(KEY_TICK_MODE, "adaptive") ?: "adaptive"

    fun saveTickMode(context: Context, tickMode: String) {
        val valid = if (tickMode in listOf("premium_1s", "adaptive", "saver_1m")) tickMode else "adaptive"
        privatePrefs(context).edit(commit = true) {
            putString(KEY_TICK_MODE, valid)
        }
    }

    fun isFluidAnimationsEnabled(context: Context): Boolean =
        privatePrefs(context).getBoolean(KEY_FLUID_ANIMATIONS, true)

    fun markInteractiveNow(context: Context) {
        privatePrefs(context).edit {
            putLong(KEY_LAST_INTERACTIVE_MS, System.currentTimeMillis())
        }
    }

    fun lastInteractiveMs(context: Context): Long =
        privatePrefs(context).getLong(KEY_LAST_INTERACTIVE_MS, 0L)

    // ─────────── Bidirectional Strip Check-Ins ───────────

    fun savePrayerCheckIns(context: Context, dateKey: String, checkInsJson: String) {
        synchronized(CheckInLock) {
            try {
                val prefs = privatePrefs(context)
                val rootStr = prefs.getString(KEY_PRAYER_CHECKINS_BY_DATE, null)
                val root = if (!rootStr.isNullOrBlank()) org.json.JSONObject(rootStr) else org.json.JSONObject()
                val dayObj = org.json.JSONObject(checkInsJson)
                root.put(dateKey, dayObj)
                // Keep only most recent 7 days to avoid unbounded growth
                val keys = root.keys().asSequence().toList().sorted()
                if (keys.size > 7) {
                    keys.take(keys.size - 7).forEach { root.remove(it) }
                }
                prefs.edit(commit = true) {
                    putString(KEY_PRAYER_CHECKINS_BY_DATE, root.toString())
                }
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "savePrayerCheckIns failed", e)
            }
        }
    }

    fun getTodayCheckIns(context: Context, dateKey: String): Map<String, Boolean> {
        synchronized(CheckInLock) {
            val result = mutableMapOf(
                "fajr" to false,
                "dhuhr" to false,
                "asr" to false,
                "maghrib" to false,
                "isha" to false
            )
            try {
                val rootStr = privatePrefs(context).getString(KEY_PRAYER_CHECKINS_BY_DATE, null) ?: return result
                val root = org.json.JSONObject(rootStr)
                val day = root.optJSONObject(dateKey) ?: return result
                for (k in result.keys.toList()) {
                    result[k] = day.optBoolean(k, false)
                }
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "getTodayCheckIns failed", e)
            }
            return result
        }
    }

    fun togglePrayerCheckInFromStrip(
        context: Context,
        dateKey: String,
        prayer: String
    ): Pair<Boolean, Boolean> {
        synchronized(CheckInLock) {
            val current = getTodayCheckIns(context, dateKey).toMutableMap()
            val key = prayer.lowercase()
            val prev = current[key] ?: false
            val next = !prev
            current[key] = next

            val dayObj = org.json.JSONObject().apply {
                current.forEach { (k, v) -> put(k, v) }
            }
            savePrayerCheckIns(context, dateKey, dayObj.toString())

            // Enqueue pending event for app-open 5s undo toast + journal sync
            try {
                val prefs = privatePrefs(context)
                val arrStr = prefs.getString(KEY_PENDING_WIDGET_CHECKINS, null)
                val arr = if (!arrStr.isNullOrBlank()) org.json.JSONArray(arrStr) else org.json.JSONArray()
                val now = System.currentTimeMillis()
                val ev = org.json.JSONObject().apply {
                    put("id", "$dateKey-$key-$now")
                    put("dateKey", dateKey)
                    put("prayer", key)
                    put("previousCompleted", prev)
                    put("newCompleted", next)
                    put("timestamp", now)
                }
                arr.put(ev)
                prefs.edit(commit = true) {
                    putString(KEY_PENDING_WIDGET_CHECKINS, arr.toString())
                }
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "Failed enqueueing pending widget check-in", e)
            }

            return Pair(prev, next)
        }
    }

    fun consumePendingWidgetCheckInsJson(context: Context): String {
        synchronized(CheckInLock) {
            val prefs = privatePrefs(context)
            val arrStr = prefs.getString(KEY_PENDING_WIDGET_CHECKINS, null) ?: "[]"
            prefs.edit(commit = true) {
                putString(KEY_PENDING_WIDGET_CHECKINS, "[]")
            }
            return arrStr
        }
    }

    // ─────────── Update Telemetry (Adaptive Tick Rate Audit) ───────────

    fun recordWidgetUpdateTimestamp(context: Context, screenOn: Boolean) {
        synchronized(TickStatsLock) {
            try {
                val prefs = privatePrefs(context)
                val raw = prefs.getString(KEY_UPDATE_TIMESTAMPS, null)
                val arr = if (!raw.isNullOrBlank()) org.json.JSONArray(raw) else org.json.JSONArray()
                val now = System.currentTimeMillis()
                val cutoff = now - 3_600_000L
                val pruned = org.json.JSONArray()
                val startIdx = Math.max(0, arr.length() - 3600)
                for (i in startIdx until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    if (obj.optLong("t", 0L) >= cutoff) {
                        pruned.put(obj)
                    }
                }
                pruned.put(org.json.JSONObject().apply {
                    put("t", now)
                    put("s", screenOn)
                })
                prefs.edit {
                    putString(KEY_UPDATE_TIMESTAMPS, pruned.toString())
                }
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "recordWidgetUpdateTimestamp failed", e)
            }
        }
    }

    fun getMeasuredUpdatesLastHour(context: Context): Pair<Int, Int> {
        synchronized(TickStatsLock) {
            try {
                val raw = privatePrefs(context).getString(KEY_UPDATE_TIMESTAMPS, null) ?: return Pair(0, 0)
                val arr = org.json.JSONArray(raw)
                val cutoff = System.currentTimeMillis() - 3_600_000L
                var total = 0
                var screenOff = 0
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    if (obj.optLong("t", 0L) >= cutoff) {
                        total++
                        if (!obj.optBoolean("s", true)) {
                            screenOff++
                        }
                    }
                }
                return Pair(total, screenOff)
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "getMeasuredUpdatesLastHour failed", e)
                return Pair(0, 0)
            }
        }
    }

    // ─────────── Daily Content ───────────

    fun lastContentSyncMs(context: Context): Long =
        privatePrefs(context).getLong(KEY_LAST_CONTENT_SYNC, 0L)

    fun saveDailyContent(context: Context, payload: DailyContentPayload) {
        privatePrefs(context).edit {
            putString(KEY_DAILY_CONTENT_PAYLOAD, payload.toJson().toString())
            putLong(KEY_LAST_CONTENT_SYNC, System.currentTimeMillis())
        }
    }

    fun getDailyContent(context: Context): DailyContentPayload? {
        val json = privatePrefs(context).getString(KEY_DAILY_CONTENT_PAYLOAD, null) ?: return null
        return DailyContentPayload.fromJson(json)
    }

    fun getHadithIndex(context: Context): Int =
        privatePrefs(context).getInt("active_hadith_index", -1)

    fun saveHadithIndex(context: Context, index: Int) {
        privatePrefs(context).edit { putInt("active_hadith_index", index) }
    }

    fun getAyahIndex(context: Context): Int =
        privatePrefs(context).getInt("active_ayah_index", -1)

    fun saveAyahIndex(context: Context, index: Int) {
        privatePrefs(context).edit { putInt("active_ayah_index", index) }
    }

    // ─────────── Quran Progress ───────────

    fun saveQuranProgress(context: Context, payload: QuranProgressPayload) {
        privatePrefs(context).edit {
            putString(KEY_QURAN_PROGRESS_PAYLOAD, payload.toJson().toString())
            putLong(KEY_LAST_PROGRESS_SYNC, System.currentTimeMillis())
        }
    }

    fun getQuranProgress(context: Context): QuranProgressPayload? {
        val json = privatePrefs(context).getString(KEY_QURAN_PROGRESS_PAYLOAD, null) ?: return null
        return QuranProgressPayload.fromJson(json)
    }

    // ─────────── Tasbeeh ───────────

    fun saveTasbeehState(context: Context, state: TasbeehState) {
        privatePrefs(context).edit {
            putString(KEY_TASBEEH_STATE, state.toJson().toString())
        }
    }

    fun getTasbeehState(context: Context): TasbeehState {
        val json = privatePrefs(context).getString(KEY_TASBEEH_STATE, null) ?: return TasbeehState.DEFAULT
        return TasbeehState.fromJson(json) ?: TasbeehState.DEFAULT
    }

    /**
     * Atomically increment tasbeeh count and rotate dhikr when target reached.
     * Uses a synchronized block to handle rapid taps with debouncing.
     */
    fun atomicIncrementTasbeeh(context: Context): TasbeehState {
        synchronized(TasbeehLock) {
            val now = System.currentTimeMillis()
            val current = getTasbeehState(context)
            
            // Debounce: ignore rapid taps within 100ms
            if (now - current.lastIncrementAt < 100) {
                return current
            }
            
            val newSessionCount = current.sessionCount + 1
            val newTotal = current.totalCount + 1

            val newState = if (newSessionCount >= current.targetPerSession) {
                // Cycle to next dhikr
                val cycle = TasbeehState.DHIKR_CYCLE
                val idx = cycle.indexOf(current.currentDhikr).let { if (it < 0) 0 else it }
                val next = cycle[(idx + 1) % cycle.size]
                current.copy(
                    totalCount = newTotal,
                    sessionCount = 0,
                    currentDhikr = next,
                    lastIncrementAt = now
                )
            } else {
                current.copy(
                    totalCount = newTotal,
                    sessionCount = newSessionCount,
                    lastIncrementAt = now
                )
            }
            saveTasbeehState(context, newState)
            return newState
        }
    }

    fun atomicResetTasbeeh(context: Context): TasbeehState {
        synchronized(TasbeehLock) {
            val current = getTasbeehState(context)
            val now = System.currentTimeMillis()
            val newState = current.copy(
                sessionCount = 0,
                lastIncrementAt = now
            )
            saveTasbeehState(context, newState)
            return newState
        }
    }

    /**
     * Used by the bridge to bump the count when the user finishes a session
     * in the web app. Just adds to total — doesn't touch sessionCount.
     */
    fun addTasbeehTotal(context: Context, count: Long) {
        synchronized(TasbeehLock) {
            val now = System.currentTimeMillis()
            val current = getTasbeehState(context)
            val newState = current.copy(
                totalCount = current.totalCount + count,
                lastIncrementAt = now
            )
            saveTasbeehState(context, newState)
        }
    }

    // ─────────── Per-Instance Widget Config & Qibla Snapshot (W2) ───────────

    fun saveInstanceConfig(context: Context, appWidgetId: Int, widgetType: String, configJson: String) {
        if (appWidgetId <= 0) return
        synchronized(InstanceLock) {
            try {
                val prefs = privatePrefs(context)
                val raw = prefs.getString(KEY_INSTANCE_CONFIGS, null)
                val root = if (!raw.isNullOrBlank()) org.json.JSONObject(raw) else org.json.JSONObject()
                val cfgObj = org.json.JSONObject(configJson)
                val rec = org.json.JSONObject().apply {
                    put("widgetId", appWidgetId)
                    put("widgetType", widgetType)
                    put("config", cfgObj)
                    put("updatedAt", System.currentTimeMillis())
                }
                root.put(appWidgetId.toString(), rec)
                prefs.edit(commit = true) {
                    putString(KEY_INSTANCE_CONFIGS, root.toString())
                }
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "saveInstanceConfig failed", e)
            }
        }
    }

    fun getInstanceConfig(context: Context, appWidgetId: Int): String? {
        if (appWidgetId <= 0) return null
        synchronized(InstanceLock) {
            return try {
                val raw = privatePrefs(context).getString(KEY_INSTANCE_CONFIGS, null) ?: return null
                val root = org.json.JSONObject(raw)
                val rec = root.optJSONObject(appWidgetId.toString()) ?: return null
                val cfg = rec.optJSONObject("config") ?: rec
                cfg.toString()
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "getInstanceConfig failed", e)
                null
            }
        }
    }

    fun getAllInstanceRecordsJson(context: Context): org.json.JSONObject {
        synchronized(InstanceLock) {
            return try {
                val raw = privatePrefs(context).getString(KEY_INSTANCE_CONFIGS, null)
                if (!raw.isNullOrBlank()) org.json.JSONObject(raw) else org.json.JSONObject()
            } catch (e: Exception) {
                android.util.Log.w("WidgetPrefs", "getAllInstanceRecordsJson failed", e)
                org.json.JSONObject()
            }
        }
    }

    fun applyConfigToWidgetIds(
        context: Context,
        widgetIds: IntArray,
        widgetType: String,
        configJson: String
    ): Int {
        var count = 0
        for (id in widgetIds) {
            saveInstanceConfig(context, id, widgetType, configJson)
            count++
        }
        return count
    }

    fun saveLastCompassHeading(context: Context, headingDeg: Float) {
        privatePrefs(context).edit {
            putFloat(KEY_LAST_COMPASS_HEADING, headingDeg)
        }
    }

    fun getLastCompassHeading(context: Context): Float =
        privatePrefs(context).getFloat(KEY_LAST_COMPASS_HEADING, 0f)

    fun saveLogoEdition(context: Context, edition: Int) {
        val safe = edition.coerceIn(0, 4)
        privatePrefs(context).edit(commit = true) {
            putInt(KEY_LOGO_EDITION, safe)
        }
    }

    fun getLogoEdition(context: Context): Int =
        privatePrefs(context).getInt(KEY_LOGO_EDITION, 0).coerceIn(0, 4)
}

private object TasbeehLock
private object CheckInLock
private object TickStatsLock
private object InstanceLock
