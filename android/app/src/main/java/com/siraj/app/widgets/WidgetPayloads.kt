package com.siraj.app.widgets

import android.util.Log
import org.json.JSONArray
import org.json.JSONObject

/**
 * Data contracts for the Siraj widget suite.
 *
 * The web side (TypeScript / Capacitor) pushes JSON payloads that map
 * directly to these data classes. Native code never recomputes prayer
 * times — it only consumes and renders.
 *
 * The classes are intentionally simple POJOs so that (de)serialization
 * is a single-line `JSONObject(...)` call.
 */

// ─────────────────────────────────────────────────────────────
// 1) PRAYER PAYLOAD
//    Pushed on app launch, prayer-time change, every 30 min.
// ─────────────────────────────────────────────────────────────

data class DayPrayerSchedule(
    val dateKey: String = "",              // "2026-11-24"
    val hijriDate: String = "",            // "9 Jumādā II 1448"
    val hijriLatin: String = "",           // "18 Jumādā II 1448"
    val hijriArabic: String = "",          // "18 جمادى الثانية ١٤٤٨"
    val gregorianDate: String = "",        // "Sun, Nov 29"
    val prayers: List<PrayerEntry> = emptyList(), // exactly 6 entries
    val fajrEndFormatted: String = "",
    val dhuhrEndFormatted: String = "",
    val asrEndFormatted: String = "",
    val maghribEndFormatted: String = "",
    val ishaEndFormatted: String = "",
    val makruhSunriseStartMs: Long = 0L,
    val makruhSunriseEndMs: Long = 0L,
    val makruhSunriseEndFormatted: String = "",
    val makruhZawaalStartMs: Long = 0L,
    val makruhZawaalEndMs: Long = 0L,
    val makruhZawaalEndFormatted: String = "",
    val makruhSunsetStartMs: Long = 0L,
    val makruhSunsetEndMs: Long = 0L,
    val makruhSunsetEndFormatted: String = "",
    val suhoorEpochMs: Long = 0L,
    val iftarEpochMs: Long = 0L,
    val suhoorFormatted: String = "",
    val iftarFormatted: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("dateKey", dateKey)
        put("hijriDate", hijriDate)
        put("hijriLatin", hijriLatin)
        put("hijriArabic", hijriArabic)
        put("gregorianDate", gregorianDate)
        put("prayers", JSONArray().also { arr -> prayers.forEach { arr.put(it.toJson()) } })
        put("fajrEndFormatted", fajrEndFormatted)
        put("dhuhrEndFormatted", dhuhrEndFormatted)
        put("asrEndFormatted", asrEndFormatted)
        put("maghribEndFormatted", maghribEndFormatted)
        put("ishaEndFormatted", ishaEndFormatted)
        put("makruhSunriseStartMs", makruhSunriseStartMs)
        put("makruhSunriseEndMs", makruhSunriseEndMs)
        put("makruhSunriseEndFormatted", makruhSunriseEndFormatted)
        put("makruhZawaalStartMs", makruhZawaalStartMs)
        put("makruhZawaalEndMs", makruhZawaalEndMs)
        put("makruhZawaalEndFormatted", makruhZawaalEndFormatted)
        put("makruhSunsetStartMs", makruhSunsetStartMs)
        put("makruhSunsetEndMs", makruhSunsetEndMs)
        put("makruhSunsetEndFormatted", makruhSunsetEndFormatted)
        put("suhoorEpochMs", suhoorEpochMs)
        put("iftarEpochMs", iftarEpochMs)
        put("suhoorFormatted", suhoorFormatted)
        put("iftarFormatted", iftarFormatted)
    }

    companion object {
        fun fromJson(o: JSONObject): DayPrayerSchedule {
            val prayers = mutableListOf<PrayerEntry>()
            val arr = o.optJSONArray("prayers")
            if (arr != null) {
                for (i in 0 until arr.length()) {
                    try {
                        prayers.add(PrayerEntry.fromJson(arr.getJSONObject(i)))
                    } catch (_: Exception) {}
                }
            }
            return DayPrayerSchedule(
                dateKey = o.optString("dateKey", ""),
                hijriDate = o.optString("hijriDate", ""),
                hijriLatin = o.optString("hijriLatin", ""),
                hijriArabic = o.optString("hijriArabic", ""),
                gregorianDate = o.optString("gregorianDate", ""),
                prayers = prayers,
                fajrEndFormatted = o.optString("fajrEndFormatted", ""),
                dhuhrEndFormatted = o.optString("dhuhrEndFormatted", ""),
                asrEndFormatted = o.optString("asrEndFormatted", ""),
                maghribEndFormatted = o.optString("maghribEndFormatted", ""),
                ishaEndFormatted = o.optString("ishaEndFormatted", ""),
                makruhSunriseStartMs = o.optLong("makruhSunriseStartMs", 0L),
                makruhSunriseEndMs = o.optLong("makruhSunriseEndMs", 0L),
                makruhSunriseEndFormatted = o.optString("makruhSunriseEndFormatted", ""),
                makruhZawaalStartMs = o.optLong("makruhZawaalStartMs", 0L),
                makruhZawaalEndMs = o.optLong("makruhZawaalEndMs", 0L),
                makruhZawaalEndFormatted = o.optString("makruhZawaalEndFormatted", ""),
                makruhSunsetStartMs = o.optLong("makruhSunsetStartMs", 0L),
                makruhSunsetEndMs = o.optLong("makruhSunsetEndMs", 0L),
                makruhSunsetEndFormatted = o.optString("makruhSunsetEndFormatted", ""),
                suhoorEpochMs = o.optLong("suhoorEpochMs", 0L),
                iftarEpochMs = o.optLong("iftarEpochMs", 0L),
                suhoorFormatted = o.optString("suhoorFormatted", ""),
                iftarFormatted = o.optString("iftarFormatted", "")
            )
        }
    }
}

data class PrayerPayload(
    val prayers: List<PrayerEntry>,    // exactly 6: Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha
    val nextPrayerIndex: Int,           // 0..5
    val hijriDate: String,              // "5 Rajab 1447"
    val hijriLatin: String = "",        // "18 Jumādā II 1448"
    val hijriArabic: String = "",       // "18 جمادى الثانية ١٤٤٨"
    val gregorianDate: String,          // "Sun, Nov 29"
    val locationLabel: String,          // "Karachi, Pakistan"
    val madhab: String,                 // "HANAFI" | "SHAFI"
    val calculationMethod: String,      // "KARACHI" | "MWL" | "ISNA" | ...
    val currentTime24h: String,         // "14:35" — for initial clock render
    val lastUpdated: Long,             // epoch millis
    val dstOffset: Double = 0.0,       // DST offset in hours (0 or usually 1)
    val fajrEndFormatted: String = "",
    val dhuhrEndFormatted: String = "",
    val asrEndFormatted: String = "",
    val maghribEndFormatted: String = "",
    val ishaEndFormatted: String = "",
    val showQazaEndTime: Boolean = true,
    val makruhSunriseStartMs: Long = 0L,
    val makruhSunriseEndMs: Long = 0L,
    val makruhSunriseEndFormatted: String = "",
    val makruhZawaalStartMs: Long = 0L,
    val makruhZawaalEndMs: Long = 0L,
    val makruhZawaalEndFormatted: String = "",
    val makruhSunsetStartMs: Long = 0L,
    val makruhSunsetEndMs: Long = 0L,
    val makruhSunsetEndFormatted: String = "",
    val upcomingDays: List<DayPrayerSchedule> = emptyList(),
    val surfaceStyle: String = "theme",
    val opacity: Int = 85,
    val accentColorHex: String = "#D4AF37",
    val bgColorHex: String = "#0B101B",
    val fontScale: Int = 100,
    val showCity: Boolean = true,
    val showCountdown: Boolean = true,
    val showStrip: Boolean = true,
    val hijriScript: String = "arabic",
    val tickMode: String = "adaptive",
    val fluidAnimations: Boolean = true,
    val todayCheckIns: Map<String, Boolean> = emptyMap(),
    val latitude: Double = 24.034072,
    val longitude: Double = 72.401621,
    val qiblaBearingDeg: Int = 272,
    val qiblaDistanceKm: Int = 3450,
    val ramadanYear: Int = 2027,
    val daysUntilRamadan: Int = 142,
    val ramadanDay: Int = 0,
    val isRamadanNow: Boolean = false,
    val ramadanProgress: Float = 0.6f,
    val upcomingEidName: String = "",
    val daysUntilEid: Int = -1,
    val eidProgress: Float = 0f,
    val suhoorTime: String = "",
    val iftarTime: String = "",
    val suhoorEpochMs: Long = 0L,
    val iftarEpochMs: Long = 0L,
    val tomorrowSuhoorEpochMs: Long = 0L,
    val suhoorPrecautionMin: Int = 10
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("prayers", JSONArray().also { arr ->
            prayers.forEach { arr.put(it.toJson()) }
        })
        put("nextPrayerIndex", nextPrayerIndex)
        put("hijriDate", hijriDate)
        put("hijriLatin", hijriLatin)
        put("hijriArabic", hijriArabic)
        put("gregorianDate", gregorianDate)
        put("locationLabel", locationLabel)
        put("madhab", madhab)
        put("calculationMethod", calculationMethod)
        put("currentTime24h", currentTime24h)
        put("lastUpdated", lastUpdated)
        put("dstOffset", dstOffset)
        put("fajrEndFormatted", fajrEndFormatted)
        put("dhuhrEndFormatted", dhuhrEndFormatted)
        put("asrEndFormatted", asrEndFormatted)
        put("maghribEndFormatted", maghribEndFormatted)
        put("ishaEndFormatted", ishaEndFormatted)
        put("showQazaEndTime", showQazaEndTime)
        put("makruhSunriseStartMs", makruhSunriseStartMs)
        put("makruhSunriseEndMs", makruhSunriseEndMs)
        put("makruhSunriseEndFormatted", makruhSunriseEndFormatted)
        put("makruhZawaalStartMs", makruhZawaalStartMs)
        put("makruhZawaalEndMs", makruhZawaalEndMs)
        put("makruhZawaalEndFormatted", makruhZawaalEndFormatted)
        put("makruhSunsetStartMs", makruhSunsetStartMs)
        put("makruhSunsetEndMs", makruhSunsetEndMs)
        put("makruhSunsetEndFormatted", makruhSunsetEndFormatted)
        put("upcomingDays", JSONArray().also { arr -> upcomingDays.forEach { arr.put(it.toJson()) } })
        put("surfaceStyle", surfaceStyle)
        put("opacity", opacity)
        put("accentColorHex", accentColorHex)
        put("bgColorHex", bgColorHex)
        put("fontScale", fontScale)
        put("showCity", showCity)
        put("showCountdown", showCountdown)
        put("showStrip", showStrip)
        put("hijriScript", hijriScript)
        put("tickMode", tickMode)
        put("fluidAnimations", fluidAnimations)
        if (todayCheckIns.isNotEmpty()) {
            put("todayCheckIns", JSONObject().apply {
                todayCheckIns.forEach { (k, v) -> put(k, v) }
            })
        }
        put("latitude", latitude)
        put("longitude", longitude)
        put("qiblaBearingDeg", qiblaBearingDeg)
        put("qiblaDistanceKm", qiblaDistanceKm)
        put("ramadanYear", ramadanYear)
        put("daysUntilRamadan", daysUntilRamadan)
        put("ramadanDay", ramadanDay)
        put("isRamadanNow", isRamadanNow)
        put("ramadanProgress", ramadanProgress.toDouble())
        put("upcomingEidName", upcomingEidName)
        put("daysUntilEid", daysUntilEid)
        put("eidProgress", eidProgress.toDouble())
        put("suhoorTime", suhoorTime)
        put("iftarTime", iftarTime)
        put("suhoorEpochMs", suhoorEpochMs)
        put("iftarEpochMs", iftarEpochMs)
        put("tomorrowSuhoorEpochMs", tomorrowSuhoorEpochMs)
        put("suhoorPrecautionMin", suhoorPrecautionMin)
    }

    companion object {
        private const val TAG = "WidgetPayloads"
        
        fun fromJson(json: String): PrayerPayload? {
            try {
                val o = JSONObject(json)
                val prayers = mutableListOf<PrayerEntry>()
                val arr = o.getJSONArray("prayers")
                
                // Validate prayers array
                if (arr.length() != 6) {
                    Log.w(TAG, "Invalid prayer payload: expected 6 prayers, got ${arr.length()}")
                    return null
                }
                
                for (i in 0 until arr.length()) {
                    try {
                        prayers.add(PrayerEntry.fromJson(arr.getJSONObject(i)))
                    } catch (e: Exception) {
                        Log.w(TAG, "Failed to parse prayer entry at index $i", e)
                        return null
                    }
                }
                
                // Validate next prayer index
                val nextPrayerIndex = o.optInt("nextPrayerIndex", 0)
                if (nextPrayerIndex < 0 || nextPrayerIndex >= prayers.size) {
                    Log.w(TAG, "Invalid nextPrayerIndex: $nextPrayerIndex")
                    return null
                }
                
                // Validate prayer times are reasonable (not in far past/future)
                val now = System.currentTimeMillis()
                val oneYearMs = 365L * 24 * 60 * 60 * 1000
                for (prayer in prayers) {
                    if (prayer.time < now - oneYearMs || prayer.time > now + oneYearMs) {
                        Log.w(TAG, "Invalid prayer time: ${prayer.time}")
                        return null
                    }
                }

                val upcomingDays = mutableListOf<DayPrayerSchedule>()
                val upcomingArr = o.optJSONArray("upcomingDays")
                if (upcomingArr != null) {
                    for (i in 0 until upcomingArr.length()) {
                        try {
                            upcomingDays.add(DayPrayerSchedule.fromJson(upcomingArr.getJSONObject(i)))
                        } catch (_: Exception) {}
                    }
                }
                
                return PrayerPayload(
                    prayers = prayers,
                    nextPrayerIndex = nextPrayerIndex,
                    hijriDate = o.optString("hijriDate", ""),
                    hijriLatin = o.optString("hijriLatin", ""),
                    hijriArabic = o.optString("hijriArabic", ""),
                    gregorianDate = o.optString("gregorianDate", ""),
                    locationLabel = o.optString("locationLabel", ""),
                    madhab = o.optString("madhab", "HANAFI"),
                    calculationMethod = o.optString("calculationMethod", "MWL"),
                    currentTime24h = o.optString("currentTime24h", ""),
                    lastUpdated = o.optLong("lastUpdated", System.currentTimeMillis()),
                    dstOffset = o.optDouble("dstOffset", 0.0),
                    fajrEndFormatted = o.optString("fajrEndFormatted", ""),
                    dhuhrEndFormatted = o.optString("dhuhrEndFormatted", ""),
                    asrEndFormatted = o.optString("asrEndFormatted", ""),
                    maghribEndFormatted = o.optString("maghribEndFormatted", ""),
                    ishaEndFormatted = o.optString("ishaEndFormatted", ""),
                    showQazaEndTime = o.optBoolean("showQazaEndTime", true),
                    makruhSunriseStartMs = o.optLong("makruhSunriseStartMs", 0L),
                    makruhSunriseEndMs = o.optLong("makruhSunriseEndMs", 0L),
                    makruhSunriseEndFormatted = o.optString("makruhSunriseEndFormatted", ""),
                    makruhZawaalStartMs = o.optLong("makruhZawaalStartMs", 0L),
                    makruhZawaalEndMs = o.optLong("makruhZawaalEndMs", 0L),
                    makruhZawaalEndFormatted = o.optString("makruhZawaalEndFormatted", ""),
                    makruhSunsetStartMs = o.optLong("makruhSunsetStartMs", 0L),
                    makruhSunsetEndMs = o.optLong("makruhSunsetEndMs", 0L),
                    makruhSunsetEndFormatted = o.optString("makruhSunsetEndFormatted", ""),
                    upcomingDays = upcomingDays,
                    surfaceStyle = o.optString("surfaceStyle", "theme"),
                    opacity = o.optInt("opacity", 85),
                    accentColorHex = o.optString("accentColorHex", "#D4AF37"),
                    bgColorHex = o.optString("bgColorHex", "#0B101B"),
                    fontScale = o.optInt("fontScale", 100),
                    showCity = o.optBoolean("showCity", true),
                    showCountdown = o.optBoolean("showCountdown", true),
                    showStrip = o.optBoolean("showStrip", true),
                    hijriScript = o.optString("hijriScript", "arabic"),
                    tickMode = o.optString("tickMode", "adaptive"),
                    fluidAnimations = o.optBoolean("fluidAnimations", true),
                    todayCheckIns = o.optJSONObject("todayCheckIns")?.let { obj ->
                        val map = mutableMapOf<String, Boolean>()
                        obj.keys().forEach { k -> map[k] = obj.optBoolean(k, false) }
                        map
                    } ?: emptyMap(),
                    latitude = o.optDouble("latitude", 24.034072),
                    longitude = o.optDouble("longitude", 72.401621),
                    qiblaBearingDeg = o.optInt("qiblaBearingDeg", 272),
                    qiblaDistanceKm = o.optInt("qiblaDistanceKm", 3450),
                    ramadanYear = o.optInt("ramadanYear", 2027),
                    daysUntilRamadan = o.optInt("daysUntilRamadan", -1),
                    ramadanDay = o.optInt("ramadanDay", 0),
                    isRamadanNow = o.optBoolean("isRamadanNow", false),
                    ramadanProgress = o.optDouble("ramadanProgress", 0.6).toFloat(),
                    upcomingEidName = o.optString("upcomingEidName", ""),
                    daysUntilEid = o.optInt("daysUntilEid", -1),
                    eidProgress = o.optDouble("eidProgress", 0.0).toFloat(),
                    suhoorTime = o.optString("suhoorTime", ""),
                    iftarTime = o.optString("iftarTime", ""),
                    suhoorEpochMs = o.optLong("suhoorEpochMs", 0L),
                    iftarEpochMs = o.optLong("iftarEpochMs", 0L),
                    tomorrowSuhoorEpochMs = o.optLong("tomorrowSuhoorEpochMs", 0L),
                    suhoorPrecautionMin = o.optInt("suhoorPrecautionMin", 10)
                )
            } catch (e: Exception) {
                Log.e(TAG, "Failed to parse PrayerPayload", e)
                return null
            }
        }
    }
}

data class PrayerEntry(
    val name: String,           // "Fajr" | "Sunrise" | "Dhuhr" | "Asr" | "Maghrib" | "Isha"
    val time: Long,             // epoch millis
    val formattedTime: String,  // "05:15" (already localized)
    val endTime: Long = 0L,
    val formattedEndTime: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("name", name)
        put("time", time)
        put("formattedTime", formattedTime)
        put("endTime", endTime)
        put("formattedEndTime", formattedEndTime)
    }

    companion object {
        private const val TAG = "WidgetPayloads"
        
        fun fromJson(o: JSONObject): PrayerEntry {
            val entry = PrayerEntry(
                name = o.optString("name", "—"),
                time = o.optLong("time", 0L),
                formattedTime = o.optString("formattedTime", "--:--"),
                endTime = o.optLong("endTime", 0L),
                formattedEndTime = o.optString("formattedEndTime", "")
            )
            // Validate prayer entry
            if (entry.name.isBlank()) {
                Log.w(TAG, "Invalid prayer entry: blank name")
            }
            if (entry.time <= 0) {
                Log.w(TAG, "Invalid prayer entry: invalid time ${entry.time}")
            }
            return entry
        }
    }
}

// ─────────────────────────────────────────────────────────────
// 2) DAILY CONTENT PAYLOAD (Ayah + Hadith)
//    Pushed once per app launch + on day rollover.
// ─────────────────────────────────────────────────────────────

data class DailyContentPayload(
    val ayah: AyahContent,
    val hadith: HadithContent,
    val locale: String,       // "en" | "ur"
    val dailyAyahs: List<AyahContent> = emptyList(),
    val dailyHadiths: List<HadithContent> = emptyList()
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("ayah", ayah.toJson())
        put("hadith", hadith.toJson())
        put("locale", locale)
        put("dailyAyahs", JSONArray().also { arr -> dailyAyahs.forEach { arr.put(it.toJson()) } })
        put("dailyHadiths", JSONArray().also { arr -> dailyHadiths.forEach { arr.put(it.toJson()) } })
    }

    fun resolveTodayAyah(todayKey: String): AyahContent {
        if (dailyAyahs.isEmpty()) return ayah
        return dailyAyahs.firstOrNull { it.dateKey == todayKey } ?: dailyAyahs.first()
    }

    fun resolveTodayHadith(todayKey: String): HadithContent {
        if (dailyHadiths.isEmpty()) return hadith
        return dailyHadiths.firstOrNull { it.dateKey == todayKey } ?: dailyHadiths.first()
    }

    companion object {
        private const val TAG = "WidgetPayloads"
        
        fun fromJson(json: String): DailyContentPayload? = try {
            val o = JSONObject(json)
            val ayahs = mutableListOf<AyahContent>()
            val ayahArr = o.optJSONArray("dailyAyahs")
            if (ayahArr != null) {
                for (i in 0 until ayahArr.length()) {
                    try { ayahs.add(AyahContent.fromJson(ayahArr.getJSONObject(i))) } catch (_: Exception) {}
                }
            }
            val hadiths = mutableListOf<HadithContent>()
            val hadithArr = o.optJSONArray("dailyHadiths")
            if (hadithArr != null) {
                for (i in 0 until hadithArr.length()) {
                    try { hadiths.add(HadithContent.fromJson(hadithArr.getJSONObject(i))) } catch (_: Exception) {}
                }
            }
            DailyContentPayload(
                ayah = AyahContent.fromJson(o.getJSONObject("ayah")),
                hadith = HadithContent.fromJson(o.getJSONObject("hadith")),
                locale = o.optString("locale", "en"),
                dailyAyahs = ayahs,
                dailyHadiths = hadiths
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse DailyContentPayload", e)
            null
        }
    }
}

data class AyahContent(
    val arabic: String,
    val translation: String,
    val transliteration: String,
    val reference: String,           // "Al-Baqarah 2:255"
    val surahNumber: Int,
    val ayahNumber: Int,
    val dateKey: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("arabic", arabic)
        put("translation", translation)
        put("transliteration", transliteration)
        put("reference", reference)
        put("surahNumber", surahNumber)
        put("ayahNumber", ayahNumber)
        if (dateKey.isNotEmpty()) put("dateKey", dateKey)
    }

    companion object {
        fun fromJson(o: JSONObject): AyahContent {
            var ref = o.optString("reference", "").trim()
            if (ref.isEmpty() || ref == "-" || ref == "—") {
                ref = "Al-Inshirah 94:5-6"
            }
            var arabic = o.optString("arabic", "").trim()
            if (arabic.isEmpty()) {
                arabic = "فَإِنَّ مَعَ الْعُسْرِ يُسْرًا • إِنَّ مَعَ الْعُسْرِ يُسْرًا"
            }
            var trans = o.optString("translation", "").trim()
            if (trans.isEmpty()) {
                trans = "For indeed, with hardship [will be] ease. Indeed, with hardship [will be] ease."
            }
            return AyahContent(
                arabic = arabic,
                translation = trans,
                transliteration = o.optString("transliteration", ""),
                reference = ref,
                surahNumber = o.optInt("surahNumber", 94),
                ayahNumber = o.optInt("ayahNumber", 5),
                dateKey = o.optString("dateKey", "")
            )
        }
    }
}

data class HadithContent(
    val arabic: String,
    val translation: String,
    val narrator: String,            // "Umar ibn al-Khattab (RA)"
    val source: String,              // "Sahih Bukhari 1:1"
    val grade: String,               // "Sahih" | "Hasan" | "Daif"
    val collection: String,          // "bukhari" | "muslim" | ...
    val bookNumber: Int,
    val hadithNumber: Int,
    val dateKey: String = ""
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("arabic", arabic)
        put("translation", translation)
        put("narrator", narrator)
        put("source", source)
        put("grade", grade)
        put("collection", collection)
        put("bookNumber", bookNumber)
        put("hadithNumber", hadithNumber)
        if (dateKey.isNotEmpty()) put("dateKey", dateKey)
    }

    companion object {
        fun fromJson(o: JSONObject) = HadithContent(
            arabic = o.optString("arabic", ""),
            translation = o.optString("translation", ""),
            narrator = o.optString("narrator", ""),
            source = o.optString("source", ""),
            grade = o.optString("grade", "Sahih"),
            collection = o.optString("collection", ""),
            bookNumber = o.optInt("bookNumber", 0),
            hadithNumber = o.optInt("hadithNumber", 0),
            dateKey = o.optString("dateKey", "")
        )
    }
}

// ─────────────────────────────────────────────────────────────
// 3) QURAN PROGRESS PAYLOAD
//    Pushed when user reads in-app.
// ─────────────────────────────────────────────────────────────

data class QuranProgressPayload(
    val currentSurah: Int,           // 1-114
    val currentAyah: Int,
    val currentJuz: Int,             // 1-30
    val totalPagesRead: Int,         // 0-604
    val totalPercent: Float,         // 0.0 - 100.0
    val dailyStreak: Int,
    val lastReadTimestamp: Long,
    val lastReadLabel: String,       // "Al-Baqarah 2:255"
    val goalPercent: Float
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("currentSurah", currentSurah)
        put("currentAyah", currentAyah)
        put("currentJuz", currentJuz)
        put("totalPagesRead", totalPagesRead)
        put("totalPercent", totalPercent)
        put("dailyStreak", dailyStreak)
        put("lastReadTimestamp", lastReadTimestamp)
        put("lastReadLabel", lastReadLabel)
        put("goalPercent", goalPercent)
    }

    companion object {
        private const val TAG = "WidgetPayloads"
        
        fun fromJson(json: String): QuranProgressPayload? = try {
            val o = JSONObject(json)
            QuranProgressPayload(
                currentSurah = o.optInt("currentSurah", 1),
                currentAyah = o.optInt("currentAyah", 1),
                currentJuz = o.optInt("currentJuz", 1),
                totalPagesRead = o.optInt("totalPagesRead", 0),
                totalPercent = o.optDouble("totalPercent", 0.0).toFloat(),
                dailyStreak = o.optInt("dailyStreak", 0),
                lastReadTimestamp = o.optLong("lastReadTimestamp", 0L),
                lastReadLabel = o.optString("lastReadLabel", ""),
                goalPercent = o.optDouble("goalPercent", 0.0).toFloat()
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse QuranProgressPayload", e)
            null
        }
    }
}

// ─────────────────────────────────────────────────────────────
// 4) TASBEEH STATE (lives entirely on native side)
// ─────────────────────────────────────────────────────────────

data class TasbeehState(
    val totalCount: Long,
    val sessionCount: Int,
    val currentDhikr: String,
    val targetPerSession: Int,
    val lastIncrementAt: Long
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("totalCount", totalCount)
        put("sessionCount", sessionCount)
        put("currentDhikr", currentDhikr)
        put("targetPerSession", targetPerSession)
        put("lastIncrementAt", lastIncrementAt)
    }

    companion object {
        private const val TAG = "WidgetPayloads"
        
        val DEFAULT = TasbeehState(
            totalCount = 0L,
            sessionCount = 0,
            currentDhikr = "SubhanAllah",
            targetPerSession = 33,
            lastIncrementAt = 0L
        )

        val DHIKR_CYCLE = listOf(
            "SubhanAllah",
            "Alhamdulillah",
            "Allahu Akbar"
        )

        fun fromJson(json: String): TasbeehState? = try {
            val o = JSONObject(json)
            TasbeehState(
                totalCount = o.optLong("totalCount", 0L),
                sessionCount = o.optInt("sessionCount", 0),
                currentDhikr = o.optString("currentDhikr", "SubhanAllah"),
                targetPerSession = o.optInt("targetPerSession", 33),
                lastIncrementAt = o.optLong("lastIncrementAt", 0L)
            )
        } catch (e: Exception) {
            Log.e(TAG, "Failed to parse TasbeehState", e)
            DEFAULT
        }
    }
}
