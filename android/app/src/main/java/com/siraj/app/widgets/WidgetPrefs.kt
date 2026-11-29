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
        }
    }

    fun getWidgetStyleConfig(context: Context): String? =
        privatePrefs(context).getString(KEY_WIDGET_STYLE_CONFIG, null)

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
}

private object TasbeehLock
