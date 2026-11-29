package com.siraj.app.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Build
import android.util.Log
import org.json.JSONObject

object WidgetStyleHelper {
    private const val TAG = "WidgetStyleHelper"

    data class ResolvedStyle(
        val surfaceStyle: String,
        val opacity: Int,
        val accentPreset: String,
        val showCity: Boolean,
        val showCountdown: Boolean,
        val showFivePrayerStrip: Boolean,
        val showQazaEndTime: Boolean,
        val fontScale: Int,
        val themeHex: String,
        val city: String,
        val hijriDateFormatted: String,
        val hijriScript: String,
        val accentHex: String,
        val textHex: String,
        val subHex: String
    )

    fun parseConfig(context: Context): ResolvedStyle {
        val configJson = WidgetPrefs.getWidgetStyleConfig(context)
        var surfaceStyle = "theme"
        var opacity = 85
        var accentPreset = "ivory"
        var showCity = true
        var showCountdown = true
        var showFivePrayerStrip = true
        var showQazaEndTime = true
        var fontScale = 100
        var themeHex = "#0B101B"
        var city = ""
        var hijriDateFormatted = ""
        var hijriScript = "arabic"

        if (!configJson.isNullOrEmpty()) {
            try {
                val json = JSONObject(configJson)
                surfaceStyle = json.optString("surfaceStyle", "theme")
                opacity = json.optInt("opacity", 85)
                accentPreset = json.optString("accentPreset", "ivory")
                showCity = json.optBoolean("showCity", true)
                showCountdown = json.optBoolean("showCountdown", true)
                showFivePrayerStrip = json.optBoolean("showFullStrip", json.optBoolean("showFivePrayerStrip", true))
                showQazaEndTime = json.optBoolean("showQazaEndTime", true)
                fontScale = json.optInt("fontScale", 100)
                themeHex = json.optString("themeHex", "#0B101B")
                city = json.optString("city", "")
                hijriDateFormatted = json.optString("hijriDateFormatted", "")
                hijriScript = json.optString("hijriScript", "arabic").ifBlank { "arabic" }
            } catch (t: Throwable) {
                Log.w(TAG, "Error parsing widget style config", t)
            }
        }

        val (accentHex, textHex, subHex) = resolveSwatchColors(accentPreset)

        return ResolvedStyle(
            surfaceStyle = surfaceStyle,
            opacity = opacity.coerceIn(0, 100),
            accentPreset = accentPreset,
            showCity = showCity,
            showCountdown = showCountdown,
            showFivePrayerStrip = showFivePrayerStrip,
            showQazaEndTime = showQazaEndTime,
            fontScale = fontScale.coerceIn(85, 120),
            themeHex = themeHex,
            city = city,
            hijriDateFormatted = hijriDateFormatted,
            hijriScript = hijriScript,
            accentHex = accentHex,
            textHex = textHex,
            subHex = subHex
        )
    }

    fun resolveSwatchColors(preset: String): Triple<String, String, String> {
        return when (preset.lowercase()) {
            "white", "pure-white" -> Triple("#FFFFFF", "#FFFFFF", "#CBD5E1")
            "parchment", "warm-parchment" -> Triple("#E6C280", "#FDF6E2", "#C2A268")
            "mint", "madinah-mint" -> Triple("#10B981", "#ECFDF5", "#34D399")
            "sapphire", "sapphire-ice" -> Triple("#38BDF8", "#F0F9FF", "#7DD3FC")
            "rose", "velvet-rose" -> Triple("#F43F5E", "#FFF1F2", "#FB7185")
            else -> Triple("#D4AF37", "#FDFBF7", "#C5A059") // Ivory & Gold default
        }
    }

    @JvmStatic
    fun createRoundedBackgroundBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String
    ): Bitmap = renderBackgroundBitmap(surfaceStyle, themeHex, opacityPercent, accentHex)

    @JvmStatic
    fun renderBackgroundBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String
    ): Bitmap {
        val width = 320
        val height = 160
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val clampedOpacity = opacityPercent.coerceIn(0, 100)
        val fillAlpha = Math.round((clampedOpacity / 100f) * 255f)

        val baseColor = when (surfaceStyle.lowercase()) {
            "oled" -> Color.BLACK
            "frosted" -> Color.parseColor("#141B29")
            else -> try {
                Color.parseColor(themeHex)
            } catch (t: Throwable) {
                Color.parseColor("#0B101B")
            }
        }

        val cornerRadius = 26f
        val rect = RectF(2.5f, 2.5f, width - 2.5f, height - 2.5f)

        // 1. Draw fill background if opacity > 0 (when 0%, fill is 100% crystal-clear transparent)
        if (fillAlpha > 0) {
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = baseColor
                alpha = fillAlpha
            }
            canvas.drawRoundRect(rect, cornerRadius, cornerRadius, fillPaint)
        }

        // 2. Draw subtle 1.5f - 2f stroke border in accentHex (alpha = Math.max(60, fillAlpha))
        try {
            val parsedAccent = Color.parseColor(accentHex)
            val strokeAlpha = if (fillAlpha == 0) 75 else Math.max(60, (fillAlpha * 0.45f).toInt()).coerceIn(40, 220)
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2.0f
                color = parsedAccent
                alpha = strokeAlpha
            }
            canvas.drawRoundRect(rect, cornerRadius, cornerRadius, strokePaint)
        } catch (t: Throwable) {
            Log.w(TAG, "Error drawing border", t)
        }

        return bitmap
    }

    /**
     * High-DPI 20dp-rounded luxury container surface for the 6-Prayer Strip widget,
     * with subtle 1dp hairline accent border respecting surfaceStyle, opacity, and swatch.
     */
    @JvmStatic
    fun renderStripBackgroundBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String
    ): Bitmap {
        val width = 640
        val height = 220
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val clampedOpacity = opacityPercent.coerceIn(0, 100)
        val fillAlpha = Math.round((clampedOpacity / 100f) * 255f)

        val baseColor = when (surfaceStyle.lowercase()) {
            "oled" -> Color.BLACK
            "frosted" -> Color.parseColor("#141B29")
            else -> try {
                Color.parseColor(themeHex)
            } catch (_: Throwable) {
                Color.parseColor("#0B101B")
            }
        }

        val cornerRadius = 34f
        val rect = RectF(2f, 2f, width - 2f, height - 2f)

        if (fillAlpha > 0) {
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = baseColor
                alpha = fillAlpha
            }
            canvas.drawRoundRect(rect, cornerRadius, cornerRadius, fillPaint)
        }

        try {
            val parsedAccent = Color.parseColor(accentHex)
            val strokeAlpha = if (fillAlpha == 0) 80 else Math.max(48, (fillAlpha * 0.28f).toInt()).coerceIn(36, 140)
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2.0f
                color = parsedAccent
                alpha = strokeAlpha
            }
            canvas.drawRoundRect(rect, cornerRadius, cornerRadius, strokePaint)
        } catch (t: Throwable) {
            Log.w(TAG, "Error drawing strip border", t)
        }

        return bitmap
    }

    /**
     * Crisp 2.5dp bottom prayer progress track + active accent fill bar.
     */
    @JvmStatic
    fun renderStripProgressBitmap(
        progressPercent: Float,
        accentHex: String
    ): Bitmap {
        val width = 480
        val height = 8
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val parsedAccent = try {
            Color.parseColor(accentHex)
        } catch (_: Throwable) {
            Color.parseColor("#D4AF37")
        }

        val radius = height / 2f
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = parsedAccent
            alpha = 40
        }
        canvas.drawRoundRect(RectF(0f, 0f, width.toFloat(), height.toFloat()), radius, radius, trackPaint)

        val fillW = (width * progressPercent.coerceIn(0.03f, 1f)).coerceAtLeast(height.toFloat())
        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = parsedAccent
            alpha = 235
        }
        canvas.drawRoundRect(RectF(0f, 0f, fillW, height.toFloat()), radius, radius, fillPaint)

        return bitmap
    }

    /**
     * Resolves today's pre-computed DayPrayerSchedule by exact local YYYY-MM-DD key.
     */
    @JvmStatic
    fun resolveTodaySchedule(payload: PrayerPayload): DayPrayerSchedule? {
        if (payload.upcomingDays.isEmpty()) return null
        val todayKey = try {
            java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        } catch (_: Throwable) {
            ""
        }
        return if (todayKey.isNotEmpty()) {
            payload.upcomingDays.firstOrNull { it.dateKey == todayKey }
        } else {
            null
        }
    }

    /**
     * Resolves the authoritative pre-computed Hijri date verbatim from the JS 7-day payload
     * (never recomputing or double-applying Hilal offset in Java when payload is present).
     */
    @JvmStatic
    fun resolveSyncedHijri(
        payload: PrayerPayload,
        activeDay: DayPrayerSchedule?,
        style: ResolvedStyle
    ): String {
        val todayDay = resolveTodaySchedule(payload) ?: activeDay
        val preferArabic = !style.hijriScript.equals("latin", ignoreCase = true)

        if (todayDay != null) {
            val picked = if (preferArabic) {
                todayDay.hijriArabic.ifBlank { todayDay.hijriDate.ifBlank { todayDay.hijriLatin } }
            } else {
                todayDay.hijriLatin.ifBlank { todayDay.hijriDate.ifBlank { todayDay.hijriArabic } }
            }
            if (picked.isNotBlank() && !picked.contains("Siraj", ignoreCase = true)) {
                return if (preferArabic) formatArabicHijriRtl(picked) else formatHijriDate(picked)
            }
        }

        val payloadPicked = if (preferArabic) {
            payload.hijriArabic.ifBlank { payload.hijriDate.ifBlank { payload.hijriLatin } }
        } else {
            payload.hijriLatin.ifBlank { payload.hijriDate.ifBlank { payload.hijriArabic } }
        }
        if (payloadPicked.isNotBlank() && !payloadPicked.contains("Siraj", ignoreCase = true)) {
            return if (preferArabic) formatArabicHijriRtl(payloadPicked) else formatHijriDate(payloadPicked)
        }

        if (style.hijriDateFormatted.isNotBlank() && !style.hijriDateFormatted.contains("Siraj", ignoreCase = true)) {
            return if (preferArabic) formatArabicHijriRtl(style.hijriDateFormatted) else formatHijriDate(style.hijriDateFormatted)
        }
        return if (preferArabic) computeFallbackArabicHijri() else computeFallbackHijri()
    }

    /**
     * Resolves authoritative city from the latest PrayerPayload first (prevents stale style.city
     * shadowing updated location), falling back to style.city only if payload is blank.
     */
    @JvmStatic
    fun resolveSyncedCity(payload: PrayerPayload, style: ResolvedStyle): String {
        val raw = when {
            payload.locationLabel.isNotBlank() -> payload.locationLabel
            style.city.isNotBlank() -> style.city
            else -> "Chhapi, India"
        }
        return raw.split(',')[0].trim().ifBlank { "Chhapi" }
    }

    /**
     * WCAG 2.1 relative luminance for sRGB color (0.0 .. 1.0).
     */
    @JvmStatic
    fun relativeLuminance(color: Int): Double {
        fun linearize(channel: Int): Double {
            val s = channel / 255.0
            return if (s <= 0.03928) s / 12.92 else Math.pow((s + 0.055) / 1.055, 2.4)
        }
        return 0.2126 * linearize(Color.red(color)) +
            0.7152 * linearize(Color.green(color)) +
            0.0722 * linearize(Color.blue(color))
    }

    /**
     * Returns high-contrast ink (#0B0E14 for bright accents, #FFFFFF for darker accents).
     */
    @JvmStatic
    fun resolveContrastInk(bgColor: Int): Int {
        return if (relativeLuminance(bgColor) > 0.30) Color.parseColor("#0B0E14") else Color.WHITE
    }

    /**
     * Returns the solid pill fill color for the Current Ongoing Prayer across all 6 swatches.
     */
    @JvmStatic
    fun resolveAccentPillFillColor(preset: String): Int {
        return when (preset.lowercase()) {
            "white", "pure-white" -> Color.parseColor("#FFFFFFFF")
            "parchment", "warm-parchment" -> Color.parseColor("#FFE6C280")
            "mint", "madinah-mint" -> Color.parseColor("#FF10B981")
            "sapphire", "sapphire-ice" -> Color.parseColor("#FF0369A1")
            "rose", "velvet-rose" -> Color.parseColor("#FFE11D48")
            else -> Color.parseColor("#FFD4AF37")
        }
    }

    /**
     * Returns the XML rounded pill drawable resource ID for the Current Ongoing Prayer.
     */
    @JvmStatic
    fun resolveAccentPillDrawable(preset: String): Int {
        return when (preset.lowercase()) {
            "white", "pure-white" -> com.siraj.app.R.drawable.widget_strip_pill_accent_white
            "parchment", "warm-parchment" -> com.siraj.app.R.drawable.widget_strip_pill_accent_parchment
            "mint", "madinah-mint" -> com.siraj.app.R.drawable.widget_strip_pill_accent_mint
            "sapphire", "sapphire-ice" -> com.siraj.app.R.drawable.widget_strip_pill_accent_sapphire
            "rose", "velvet-rose" -> com.siraj.app.R.drawable.widget_strip_pill_accent_rose
            else -> com.siraj.app.R.drawable.widget_strip_pill_accent_ivory
        }
    }

    @JvmStatic
    fun renderCircularDialBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String,
        progressPercent: Float
    ): Bitmap {
        val size = 260
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val clampedOpacity = opacityPercent.coerceIn(0, 100)
        val fillAlpha = Math.round((clampedOpacity / 100f) * 255f)

        val baseColor = when (surfaceStyle.lowercase()) {
            "oled" -> Color.BLACK
            "frosted" -> Color.parseColor("#141B29")
            else -> try {
                Color.parseColor(themeHex)
            } catch (t: Throwable) {
                Color.parseColor("#0B101B")
            }
        }

        val cx = size / 2f
        val cy = size / 2f
        val radius = (size / 2f) - 12f

        // 1. Draw circular background disc
        if (fillAlpha > 0) {
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = baseColor
                alpha = fillAlpha
            }
            canvas.drawCircle(cx, cy, radius, fillPaint)
        }

        val parsedAccent = try { Color.parseColor(accentHex) } catch (_: Throwable) { Color.parseColor("#D4AF37") }

        // 2. 360-degree track ring (subtle low-opacity)
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 3.5f
            color = parsedAccent
            alpha = if (fillAlpha == 0) 55 else 40
        }
        canvas.drawCircle(cx, cy, radius - 2f, trackPaint)

        // 3. Glowing Progress Arc sweeping clockwise from 12 o'clock (-90 degrees)
        val clampedProgress = progressPercent.coerceIn(0.01f, 1f)
        val sweepAngle = clampedProgress * 360f
        val arcRect = RectF(cx - radius + 2f, cy - radius + 2f, cx + radius - 2f, cy + radius - 2f)

        val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 5.5f
            strokeCap = Paint.Cap.ROUND
            color = parsedAccent
            alpha = 255
        }
        canvas.drawArc(arcRect, -90f, sweepAngle, false, arcPaint)

        // 4. Luminous tip dot at the leading tip of the progress arc
        val angleRad = Math.toRadians((-90f + sweepAngle).toDouble())
        val dotRadius = radius - 2f
        val dotX = (cx + dotRadius * Math.cos(angleRad)).toFloat()
        val dotY = (cy + dotRadius * Math.sin(angleRad)).toFloat()

        val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.WHITE
        }
        canvas.drawCircle(dotX, dotY, 4.0f, dotPaint)

        return bitmap
    }

    /**
     * Canonical & Concise Islamic Month Names
     */
    val CANONICAL_ISLAMIC_MONTHS = arrayOf(
        "Muharram",
        "Safar",
        "Rabīʿ I",
        "Rabīʿ II",
        "Jumādā I",
        "Jumādā II",
        "Rajab",
        "Shaʿbān",
        "Ramadān",
        "Shawwāl",
        "Dhul-Qaʿdah",
        "Dhul-Hijjah"
    )

    /**
     * Concise Hijri date formatter ("17 Jumādā I 1448") that NEVER emits "BC",
     * removes trailing " AH" to prevent top-bar countdown clipping, and standardizes
     * long month suffixes.
     */
    fun formatHijriDate(rawHijri: String?): String {
        if (!rawHijri.isNullOrBlank()) {
            val trimmed = rawHijri.trim()
            val normalized = trimmed
                .replace("[\u014d\u014c\u00f4\u00d4]".toRegex(), "ū")
                .replace("(?i)Jum[aā]d[aā]\\s*(al-)?(ula|ūlā|ōlā|ola|1|i)\\b".toRegex(), "Jumādā I")
                .replace("(?i)Jum[aā]d[aā]\\s*(al-)?(akhirah|ākhirah|akhira|thani|thānī|2|ii)\\b".toRegex(), "Jumādā II")
                .replace("(?i)Rab[iī]ʿ?\\s*(al-)?(awwal|1|i)\\b".toRegex(), "Rabīʿ I")
                .replace("(?i)Rab[iī]ʿ?\\s*(al-)?(thani|thānī|akhir|ākhir|2|ii)\\b".toRegex(), "Rabīʿ II")
                .replace("(?i)\\s+(AH|هـ)\\.?$".toRegex(), "")
                .replace("(?i)\\bBC\\b".toRegex(), "")
                .replace("(?i)\\bBCE\\b".toRegex(), "")
                .trim()

            if (normalized.isNotBlank()) {
                return normalized
            }
        }
        return computeFallbackHijri()
    }

    val CANONICAL_ISLAMIC_MONTHS_AR = arrayOf(
        "محرم",
        "صفر",
        "ربيع الأول",
        "ربيع الثاني",
        "جمادى الأولى",
        "جمادى الثانية",
        "رجب",
        "شعبان",
        "رمضان",
        "شوال",
        "ذو القعدة",
        "ذو الحجة"
    )

    @JvmStatic
    fun toEasternArabicDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            if (ch in '0'..'9') {
                sb.append(('\u0660'.code + (ch.code - '0'.code)).toChar())
            } else {
                sb.append(ch)
            }
        }
        return sb.toString()
    }

    /**
     * Converts all digits to Eastern Arabic-Indic (٠..٩) and anchors with RLM (\u200F)
     * so BiDi rendering keeps `<day> <Arabic month> <year>` in strict right-to-left order.
     */
    @JvmStatic
    fun formatArabicHijriRtl(rawHijri: String?): String {
        if (rawHijri.isNullOrBlank()) return computeFallbackArabicHijri()
        val cleaned = rawHijri.trim()
            .replace("\u200E", "")
            .replace("(?i)\\s+(AH|هـ)\\.?$".toRegex(), "")
            .trim()
        if (cleaned.isBlank()) return computeFallbackArabicHijri()
        val converted = toEasternArabicDigits(cleaned)
        return if (converted.startsWith("\u200F")) converted else "\u200F$converted"
    }

    fun computeFallbackArabicHijri(): String {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                val hijrah = java.time.chrono.HijrahDate.now()
                val day = hijrah.get(java.time.temporal.ChronoField.DAY_OF_MONTH)
                val month = hijrah.get(java.time.temporal.ChronoField.MONTH_OF_YEAR)
                val year = hijrah.get(java.time.temporal.ChronoField.YEAR)
                val mName = if (month in 1..12) CANONICAL_ISLAMIC_MONTHS_AR[month - 1] else "جمادى الثانية"
                return formatArabicHijriRtl("$day $mName $year")
            } catch (t: Throwable) {
                Log.w(TAG, "HijrahDate Arabic error", t)
            }
        }
        return "\u200F١٨ جمادى الثانية ١٤٤٨"
    }

    fun computeFallbackHijri(): String {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                val hijrah = java.time.chrono.HijrahDate.now()
                val day = hijrah.get(java.time.temporal.ChronoField.DAY_OF_MONTH)
                val month = hijrah.get(java.time.temporal.ChronoField.MONTH_OF_YEAR)
                val year = hijrah.get(java.time.temporal.ChronoField.YEAR)
                val mName = if (month in 1..12) CANONICAL_ISLAMIC_MONTHS[month - 1] else "Jumādā I"
                return "$day $mName $year"
            } catch (t: Throwable) {
                Log.w(TAG, "HijrahDate error", t)
            }
        }
        return computeKuwaitiTabularHijri(System.currentTimeMillis())
    }

    private fun computeKuwaitiTabularHijri(timeMs: Long): String {
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = timeMs }
        val day = cal.get(java.util.Calendar.DAY_OF_MONTH)
        val month = cal.get(java.util.Calendar.MONTH) // 0-based
        var year = cal.get(java.util.Calendar.YEAR)

        var m = month + 1
        var y = year
        if (m < 3) {
            y -= 1
            m += 12
        }

        val a = Math.floor(y / 100.0)
        val b = 2 - a + Math.floor(a / 4.0)
        val jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5

        val z = jd - 1948440 + 10632
        val n = Math.floor((z - 1) / 10631.0)
        val zMod = z - 10631 * n + 354
        val j = (Math.floor((10985 - zMod) / 5316.0)) * (Math.floor((50 * zMod) / 17719.0)) +
                (Math.floor(zMod / 5670.0)) * (Math.floor((43 * zMod) / 15238.0))
        val zMod2 = zMod - (Math.floor((30 - j) / 15.0)) * (Math.floor((17719 * j) / 50.0)) -
                (Math.floor(j / 16.0)) * (Math.floor((15238 * j) / 43.0)) + 29
        val mHijri = Math.floor((24 * zMod2) / 709.0).toInt()
        val dHijri = (zMod2 - Math.floor((709 * mHijri) / 24.0)).toInt()
        val yHijri = (30 * n + j - 30).toInt()

        val mName = if (mHijri in 1..12) CANONICAL_ISLAMIC_MONTHS[mHijri - 1] else "Jumādā I"
        return "$dHijri $mName $yHijri"
    }
}

