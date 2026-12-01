package com.siraj.app.widgets

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Build
import android.util.Log
import androidx.core.content.ContextCompat
import com.siraj.app.R
import org.json.JSONObject

object WidgetStyleHelper {
    private const val TAG = "WidgetStyleHelper"
    private const val CONTRAST_GUARD_OPACITY_THRESHOLD = 40
    private const val WCAG_AA_BODY_RATIO = 4.5
    private const val CONTRAST_SCRIM_ALPHA = 219 // ~86% of 255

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
        val subHex: String,
        val tickMode: String = "adaptive",
        val fluidAnimations: Boolean = true,
        val circadianWindow: String = "dhuhr",
        val contrastGuardActive: Boolean = false
    )

    @JvmOverloads
    fun parseConfig(
        context: Context,
        payload: PrayerPayload? = null,
        nowMs: Long = System.currentTimeMillis(),
        appWidgetId: Int = -1
    ): ResolvedStyle {
        val globalJson = WidgetPrefs.getWidgetStyleConfig(context)
        val instanceJson = if (appWidgetId > 0) WidgetPrefs.getInstanceConfig(context, appWidgetId) else null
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
        var tickMode = WidgetPrefs.getTickMode(context)
        var fluidAnimations = WidgetPrefs.isFluidAnimationsEnabled(context)

        fun applyJson(rawJson: String?) {
            if (rawJson.isNullOrEmpty()) return
            try {
                val json = JSONObject(rawJson)
                if (json.has("surfaceStyle")) surfaceStyle = json.optString("surfaceStyle", surfaceStyle)
                if (json.has("opacity")) opacity = json.optInt("opacity", opacity)
                if (json.has("accentPreset")) accentPreset = json.optString("accentPreset", accentPreset)
                if (json.has("showCity")) showCity = json.optBoolean("showCity", showCity)
                if (json.has("showCountdown")) showCountdown = json.optBoolean("showCountdown", showCountdown)
                if (json.has("showFullStrip") || json.has("showFivePrayerStrip")) {
                    showFivePrayerStrip = json.optBoolean("showFullStrip", json.optBoolean("showFivePrayerStrip", showFivePrayerStrip))
                }
                if (json.has("showQazaEndTime")) showQazaEndTime = json.optBoolean("showQazaEndTime", showQazaEndTime)
                if (json.has("fontScale")) fontScale = json.optInt("fontScale", fontScale)
                if (json.has("themeHex")) themeHex = json.optString("themeHex", themeHex)
                if (json.has("city")) city = json.optString("city", city)
                if (json.has("hijriDateFormatted")) hijriDateFormatted = json.optString("hijriDateFormatted", hijriDateFormatted)
                if (json.has("hijriScript")) hijriScript = json.optString("hijriScript", hijriScript).ifBlank { "arabic" }
                if (json.has("tickMode")) tickMode = json.optString("tickMode", tickMode).ifBlank { "adaptive" }
                if (json.has("fluidAnimations")) {
                    fluidAnimations = json.optBoolean("fluidAnimations", fluidAnimations)
                }
            } catch (t: Throwable) {
                Log.w(TAG, "Error parsing widget style config", t)
            }
        }

        applyJson(globalJson)
        applyJson(instanceJson)

        val clampedOpacity = opacity.coerceIn(0, 100)
        val circadianWindow = resolveCircadianWindow(payload, nowMs)
        val (accentHex, textHex, subHex) = when {
            accentPreset.equals("circadian", ignoreCase = true) ->
                resolveCircadianColors(context, circadianWindow)
            accentPreset.equals("material_you", ignoreCase = true) ->
                resolveMaterialYouColors(context)
            else ->
                resolveSwatchColors(accentPreset)
        }

        val contrastGuardActive = evaluateContrastGuard(
            surfaceStyle = surfaceStyle,
            themeHex = themeHex,
            opacityPercent = clampedOpacity,
            textHex = textHex,
            subHex = subHex
        )

        return ResolvedStyle(
            surfaceStyle = surfaceStyle,
            opacity = clampedOpacity,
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
            subHex = subHex,
            tickMode = tickMode,
            fluidAnimations = fluidAnimations,
            circadianWindow = circadianWindow,
            contrastGuardActive = contrastGuardActive
        )
    }

    @JvmStatic
    fun resolveCircadianWindow(payload: PrayerPayload?, nowMs: Long = System.currentTimeMillis()): String {
        val prayers = payload?.let { resolveTodaySchedule(it)?.prayers } ?: payload?.prayers
        if (!prayers.isNullOrEmpty()) {
            fun findMs(key: String): Long? = prayers.firstOrNull {
                val n = it.name.lowercase()
                if (key == "dhuhr") n.contains("dhuhr") || n.contains("jumu") || n.contains("juma")
                else n.contains(key)
            }?.time

            val fajr = findMs("fajr")
            val dhuhr = findMs("dhuhr")
            val asr = findMs("asr")
            val maghrib = findMs("maghrib")
            val isha = findMs("isha")

            if (fajr != null && dhuhr != null && asr != null && maghrib != null && isha != null) {
                return when {
                    nowMs >= isha || nowMs < fajr -> "isha"
                    nowMs >= maghrib -> "maghrib"
                    nowMs >= asr -> "asr"
                    nowMs >= dhuhr -> "dhuhr"
                    else -> "fajr"
                }
            }
        }
        val cal = java.util.Calendar.getInstance().apply { timeInMillis = nowMs }
        val mins = cal.get(java.util.Calendar.HOUR_OF_DAY) * 60 + cal.get(java.util.Calendar.MINUTE)
        return when {
            mins >= 19 * 60 + 30 || mins < 4 * 60 + 30 -> "isha"
            mins >= 18 * 60 -> "maghrib"
            mins >= 15 * 60 + 45 -> "asr"
            mins >= 12 * 60 -> "dhuhr"
            else -> "fajr"
        }
    }

    @JvmStatic
    fun resolveCircadianColors(context: Context, window: String): Triple<String, String, String> {
        val accentRes = when (window.lowercase()) {
            "fajr" -> R.color.widget_circadian_fajr
            "asr" -> R.color.widget_circadian_asr
            "maghrib" -> R.color.widget_circadian_maghrib
            "isha" -> R.color.widget_circadian_isha
            else -> R.color.widget_circadian_dhuhr
        }
        val accentColor = ContextCompat.getColor(context, accentRes)
        val textColor = ContextCompat.getColor(context, R.color.widget_circadian_text)
        val subColor = ContextCompat.getColor(context, R.color.widget_circadian_sub)
        fun toHex(c: Int): String = String.format("#%06X", 0xFFFFFF and c)
        return Triple(toHex(accentColor), toHex(textColor), toHex(subColor))
    }

    /**
     * Resolve Material You ("System Accent") via 3-step fallback chain:
     * 1) Android 12+ (API 31+): dynamic ?attr/colorAccent / system_accent1_200
     * 2) Theme accent (@color/widget_accent_gold)
     * 3) @color/accent_fallback (#E6C255)
     */
    @JvmStatic
    fun resolveMaterialYouColors(context: Context): Triple<String, String, String> {
        fun toHex(c: Int): String = String.format("#%06X", 0xFFFFFF and c)
        var resolvedAccent: Int? = null

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                // Step 1a: Resolve ?attr/colorAccent from active Context theme
                val tv = android.util.TypedValue()
                if (context.theme.resolveAttribute(android.R.attr.colorAccent, tv, true)) {
                    val col = if (tv.resourceId != 0) ContextCompat.getColor(context, tv.resourceId) else tv.data
                    if ((col ushr 24) > 0) resolvedAccent = col
                }
            } catch (t: Throwable) {
                Log.w(TAG, "colorAccent attribute lookup skipped", t)
            }
            if (resolvedAccent == null) {
                try {
                    // Step 1b: Direct system dynamic accent resource on Android 12+
                    resolvedAccent = ContextCompat.getColor(context, android.R.color.system_accent1_200)
                } catch (t: Throwable) {
                    Log.w(TAG, "system_accent1_200 lookup skipped", t)
                }
            }
        }

        // Step 2: Active theme accent fallback
        if (resolvedAccent == null) {
            try {
                resolvedAccent = ContextCompat.getColor(context, R.color.widget_accent_gold)
            } catch (t: Throwable) {
                Log.w(TAG, "widget_accent_gold fallback skipped", t)
            }
        }

        // Step 3: @color/accent_fallback (#E6C255)
        val finalAccent = resolvedAccent ?: try {
            ContextCompat.getColor(context, R.color.accent_fallback)
        } catch (t: Throwable) {
            Color.parseColor("#E6C255")
        }

        val textColor = ContextCompat.getColor(context, R.color.widget_circadian_text)
        val subColor = ContextCompat.getColor(context, R.color.widget_circadian_sub)
        return Triple(toHex(finalAccent), toHex(textColor), toHex(subColor))
    }

    @JvmStatic
    fun renderQiblaDialBitmap(
        sizePx: Int = 240,
        qiblaBearingDeg: Float,
        headingDeg: Float,
        aligned: Boolean,
        accentHex: String
    ): Bitmap {
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val cx = sizePx / 2f
        val cy = sizePx / 2f
        val radius = sizePx * 0.41f
        val parsedAccent = try { Color.parseColor(accentHex) } catch (_: Throwable) { Color.parseColor("#E6C255") }
        val activeColor = if (aligned) parsedAccent else parsedAccent

        // Outer compass bezel
        val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = if (aligned) 5.5f else 3.5f
            color = if (aligned) activeColor else Color.argb(120, Color.red(activeColor), Color.green(activeColor), Color.blue(activeColor))
        }
        canvas.drawCircle(cx, cy, radius, ringPaint)

        // Degree ticks every 30 deg
        val tickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = Paint.Cap.ROUND
        }
        for (i in 0 until 12) {
            val angle = Math.toRadians(i * 30.0 - 90.0)
            val isCardinal = i % 3 == 0
            val innerR = radius * if (isCardinal) 0.80f else 0.88f
            val outerR = radius * 0.96f
            tickPaint.strokeWidth = if (isCardinal) 3.2f else 1.8f
            tickPaint.color = if (isCardinal) activeColor else Color.argb(140, 255, 255, 255)
            canvas.drawLine(
                (cx + innerR * Math.cos(angle)).toFloat(),
                (cy + innerR * Math.sin(angle)).toFloat(),
                (cx + outerR * Math.cos(angle)).toFloat(),
                (cy + outerR * Math.sin(angle)).toFloat(),
                tickPaint
            )
        }

        // Fixed top Lubber mark
        val lubberPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = if (aligned) Color.parseColor("#34D399") else Color.WHITE
        }
        canvas.drawCircle(cx, cy - radius - 8f, 4.5f, lubberPaint)

        // Rotating Qibla needle pointing along (qiblaBearingDeg - headingDeg)
        val relRad = Math.toRadians((qiblaBearingDeg - headingDeg - 90f).toDouble())
        val tipX = (cx + radius * 0.72f * Math.cos(relRad)).toFloat()
        val tipY = (cy + radius * 0.72f * Math.sin(relRad)).toFloat()
        val tailX = (cx - radius * 0.32f * Math.cos(relRad)).toFloat()
        val tailY = (cy - radius * 0.32f * Math.sin(relRad)).toFloat()

        val needleGlow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 9f
            strokeCap = Paint.Cap.ROUND
            color = Color.argb(if (aligned) 95 else 55, Color.red(activeColor), Color.green(activeColor), Color.blue(activeColor))
        }
        canvas.drawLine(cx, cy, tipX, tipY, needleGlow)

        val needlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 4.8f
            strokeCap = Paint.Cap.ROUND
            color = activeColor
        }
        canvas.drawLine(cx, cy, tipX, tipY, needlePaint)

        val tailPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 3f
            strokeCap = Paint.Cap.ROUND
            color = Color.argb(120, 203, 213, 225)
        }
        canvas.drawLine(cx, cy, tailX, tailY, tailPaint)

        // Kaaba marker dot at needle tip & pivot
        val tipDot = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = if (aligned) Color.parseColor("#FFD700") else Color.WHITE
        }
        canvas.drawCircle(tipX, tipY, 5.5f, tipDot)
        canvas.drawCircle(cx, cy, 5f, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.WHITE
        })

        return bitmap
    }

    @JvmStatic
    fun renderRamadanArcBitmap(
        sizePx: Int = 128,
        progress: Float,
        accentHex: String
    ): Bitmap {
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val strokeW = 9f
        val pad = strokeW + 6f
        val rect = RectF(pad, pad, sizePx - pad, sizePx - pad)
        val parsedAccent = try { Color.parseColor(accentHex) } catch (_: Throwable) { Color.parseColor("#E6C255") }

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeW
            color = Color.argb(65, 255, 255, 255)
        }
        canvas.drawArc(rect, 0f, 360f, false, trackPaint)

        val progPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeW
            strokeCap = Paint.Cap.ROUND
            color = parsedAccent
        }
        val sweep = (progress.coerceIn(0.04f, 1f) * 360f)
        canvas.drawArc(rect, -90f, sweep, false, progPaint)
        return bitmap
    }

    @JvmStatic
    fun evaluateContrastGuard(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        textHex: String,
        subHex: String
    ): Boolean {
        if (opacityPercent < CONTRAST_GUARD_OPACITY_THRESHOLD) return true
        val baseColor = when (surfaceStyle.lowercase()) {
            "oled" -> Color.BLACK
            "frosted" -> try { Color.parseColor("#141B29") } catch (t: Throwable) { Color.BLACK }
            else -> try { Color.parseColor(themeHex) } catch (t: Throwable) { Color.parseColor("#0B101B") }
        }
        val alpha = opacityPercent.coerceIn(0, 100) / 100.0
        val blendedR = (Color.red(baseColor) * alpha + 255.0 * (1.0 - alpha)).toInt().coerceIn(0, 255)
        val blendedG = (Color.green(baseColor) * alpha + 255.0 * (1.0 - alpha)).toInt().coerceIn(0, 255)
        val blendedB = (Color.blue(baseColor) * alpha + 255.0 * (1.0 - alpha)).toInt().coerceIn(0, 255)
        val unguardedBg = Color.rgb(blendedR, blendedG, blendedB)

        val textCol = try { Color.parseColor(textHex) } catch (t: Throwable) { Color.WHITE }
        val subCol = try { Color.parseColor(subHex) } catch (t: Throwable) { Color.LTGRAY }

        val minCr = Math.min(
            Math.min(contrastRatio(textCol, unguardedBg), contrastRatio(subCol, unguardedBg)),
            Math.min(contrastRatio(textCol, baseColor), contrastRatio(subCol, baseColor))
        )
        return minCr < WCAG_AA_BODY_RATIO
    }

    @JvmStatic
    fun contrastRatio(fgColor: Int, bgColor: Int): Double {
        val l1 = relativeLuminance(fgColor)
        val l2 = relativeLuminance(bgColor)
        val lighter = Math.max(l1, l2)
        val darker = Math.min(l1, l2)
        return (lighter + 0.05) / (darker + 0.05)
    }

    private fun drawScrimBands(canvas: Canvas, bands: List<RectF>, radius: Float) {
        val scrimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.rgb(6, 10, 20)
            alpha = CONTRAST_SCRIM_ALPHA
        }
        for (band in bands) {
            canvas.drawRoundRect(band, radius, radius, scrimPaint)
        }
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
    @JvmOverloads
    fun renderBackgroundBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String,
        contrastGuardActive: Boolean = false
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
                Log.w(TAG, "Invalid themeHex in renderBackgroundBitmap", t)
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

        // 1b. Contrast Guard scrim bands behind text rows when opacity < 40% or AA fails
        if (contrastGuardActive) {
            drawScrimBands(
                canvas,
                listOf(
                    RectF(10f, 10f, width - 10f, 40f),
                    RectF(10f, 46f, width - 10f, 104f),
                    RectF(10f, 110f, width - 10f, height - 10f)
                ),
                12f
            )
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
    @JvmOverloads
    fun renderStripBackgroundBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String,
        contrastGuardActive: Boolean = false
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
            } catch (t: Throwable) {
                Log.w(TAG, "Invalid themeHex in renderStripBackgroundBitmap", t)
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

        if (contrastGuardActive) {
            drawScrimBands(
                canvas,
                listOf(
                    RectF(14f, 12f, width - 14f, 64f),
                    RectF(14f, 82f, width - 14f, height - 22f)
                ),
                18f
            )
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
     * Returns the solid pill fill color for the Current Ongoing Prayer across all swatches + Circadian.
     */
    @JvmStatic
    @JvmOverloads
    fun resolveAccentPillFillColor(
        preset: String,
        circadianWindow: String = "dhuhr",
        context: Context? = null
    ): Int {
        if (preset.equals("circadian", ignoreCase = true)) {
            if (context != null) {
                val res = when (circadianWindow.lowercase()) {
                    "fajr" -> R.color.widget_circadian_fajr
                    "asr" -> R.color.widget_circadian_asr
                    "maghrib" -> R.color.widget_circadian_maghrib
                    "isha" -> R.color.widget_circadian_isha
                    else -> R.color.widget_circadian_dhuhr
                }
                return ContextCompat.getColor(context, res)
            }
            return when (circadianWindow.lowercase()) {
                "fajr" -> Color.parseColor("#FF34D399")
                "asr" -> Color.parseColor("#FFFBBF24")
                "maghrib" -> Color.parseColor("#FFFB7185")
                "isha" -> Color.parseColor("#FF818CF8")
                else -> Color.parseColor("#FFE6C255")
            }
        }
        if (preset.equals("material_you", ignoreCase = true) && context != null) {
            return try {
                Color.parseColor(resolveMaterialYouColors(context).first)
            } catch (_: Throwable) {
                Color.parseColor("#FFE6C255")
            }
        }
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
    @JvmOverloads
    fun resolveAccentPillDrawable(preset: String, circadianWindow: String = "dhuhr"): Int {
        if (preset.equals("circadian", ignoreCase = true)) {
            return when (circadianWindow.lowercase()) {
                "fajr" -> com.siraj.app.R.drawable.widget_strip_pill_accent_mint
                "asr" -> com.siraj.app.R.drawable.widget_strip_pill_accent_amber
                "maghrib" -> com.siraj.app.R.drawable.widget_strip_pill_accent_rose
                "isha" -> com.siraj.app.R.drawable.widget_strip_pill_accent_indigo
                else -> com.siraj.app.R.drawable.widget_strip_pill_accent_ivory
            }
        }
        return when (preset.lowercase()) {
            "white", "pure-white" -> com.siraj.app.R.drawable.widget_strip_pill_accent_white
            "parchment", "warm-parchment" -> com.siraj.app.R.drawable.widget_strip_pill_accent_parchment
            "mint", "madinah-mint" -> com.siraj.app.R.drawable.widget_strip_pill_accent_mint
            "sapphire", "sapphire-ice" -> com.siraj.app.R.drawable.widget_strip_pill_accent_sapphire
            "rose", "velvet-rose" -> com.siraj.app.R.drawable.widget_strip_pill_accent_rose
            else -> com.siraj.app.R.drawable.widget_strip_pill_accent_ivory
        }
    }

    /**
     * Renders a dynamic rounded pill bitmap tinted with the active swatch accent color
     * (including Material You / Rose / Circadian / Ivory), eliminating static hardcoded fills.
     */
    @JvmStatic
    @JvmOverloads
    fun renderStripCellPillBitmap(
        accentHex: String,
        fillAlpha: Int = 56,
        strokeAlpha: Int = 148
    ): Bitmap {
        val w = 144
        val h = 112
        val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val parsed = try { Color.parseColor(accentHex) } catch (_: Throwable) { Color.parseColor("#E6C255") }
        val r = Color.red(parsed)
        val g = Color.green(parsed)
        val b = Color.blue(parsed)
        val radius = 24f

        val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.argb(fillAlpha.coerceIn(0, 255), r, g, b)
        }
        canvas.drawRoundRect(RectF(2f, 2f, w - 2f, h - 2f), radius, radius, fillPaint)

        if (strokeAlpha > 0) {
            val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = 2.5f
                color = Color.argb(strokeAlpha.coerceIn(0, 255), r, g, b)
            }
            canvas.drawRoundRect(RectF(2f, 2f, w - 2f, h - 2f), radius, radius, strokePaint)
        }
        return bitmap
    }

    /**
     * Editorial luxury card surface (20dp radius, 1dp subtle accent border, 3dp vertical manuscript accent bar on start edge).
     */
    @JvmStatic
    @JvmOverloads
    fun renderEditorialBackgroundBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String,
        contrastGuardActive: Boolean = false
    ): Bitmap {
        val width = 480
        val height = 240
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
                Log.w(TAG, "Invalid themeHex in renderEditorialBackgroundBitmap", t)
                Color.parseColor("#0B101B")
            }
        }

        val cornerRadius = 36f
        val rect = RectF(2f, 2f, width - 2f, height - 2f)

        if (fillAlpha > 0) {
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = baseColor
                alpha = fillAlpha
            }
            canvas.drawRoundRect(rect, cornerRadius, cornerRadius, fillPaint)
        }

        if (contrastGuardActive) {
            drawScrimBands(
                canvas,
                listOf(
                    RectF(28f, 14f, width - 16f, 54f),
                    RectF(28f, 62f, width - 16f, 152f),
                    RectF(28f, 160f, width - 16f, height - 14f)
                ),
                16f
            )
        }

        val parsedAccent = try { Color.parseColor(accentHex) } catch (_: Throwable) { Color.parseColor("#D4AF37") }
        val strokeAlpha = if (fillAlpha == 0) 80 else Math.max(55, (fillAlpha * 0.40f).toInt()).coerceIn(40, 200)
        val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.2f
            color = parsedAccent
            alpha = strokeAlpha
        }
        canvas.drawRoundRect(rect, cornerRadius, cornerRadius, strokePaint)

        // 3dp vertical manuscript accent bar on start edge (inset cleanly inside rounded corners)
        val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = parsedAccent
            alpha = 225
        }
        val barRect = RectF(16f, 28f, 22f, height - 28f)
        canvas.drawRoundRect(barRect, 3f, 3f, barPaint)

        return bitmap
    }

    @JvmStatic
    @JvmOverloads
    fun renderCircularDialBitmap(
        surfaceStyle: String,
        themeHex: String,
        opacityPercent: Int,
        accentHex: String,
        progressPercent: Float,
        contrastGuardActive: Boolean = false
    ): Bitmap {
        val size = 540 // 3x high-DPI for 180dp dial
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
                Log.w(TAG, "Invalid themeHex in renderCircularDialBitmap", t)
                Color.parseColor("#0B101B")
            }
        }

        val parsedAccent = try { Color.parseColor(accentHex) } catch (t: Throwable) { Color.parseColor("#D4AF37") }
        val cx = size / 2f
        val cy = size / 2f
        val outerRadius = (size / 2f) - 16f

        // 1. Deep layered circular watch face disc with subtle radial depth
        if (fillAlpha > 0) {
            val centerShade = Color.argb(
                fillAlpha,
                Math.min(255, Color.red(baseColor) + 12),
                Math.min(255, Color.green(baseColor) + 14),
                Math.min(255, Color.blue(baseColor) + 18)
            )
            val edgeShade = Color.argb(fillAlpha, Color.red(baseColor), Color.green(baseColor), Color.blue(baseColor))
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                shader = android.graphics.RadialGradient(
                    cx, cy * 0.85f, outerRadius,
                    centerShade, edgeShade, android.graphics.Shader.TileMode.CLAMP
                )
            }
            canvas.drawCircle(cx, cy, outerRadius, fillPaint)
        }

        if (contrastGuardActive) {
            val scrimDiscPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.rgb(6, 10, 20)
                alpha = CONTRAST_SCRIM_ALPHA
            }
            canvas.drawCircle(cx, cy, outerRadius - 36f, scrimDiscPaint)
        }

        // 2. Subtle metallic outer rim (1.5dp -> 4.5px) & inner hairline bezel
        val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 4.5f
            color = parsedAccent
            alpha = if (fillAlpha == 0) 110 else 75
        }
        canvas.drawCircle(cx, cy, outerRadius, rimPaint)

        val innerBezelRadius = outerRadius - 32f
        val innerBezelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.5f
            color = Color.WHITE
            alpha = 32
        }
        canvas.drawCircle(cx, cy, innerBezelRadius, innerBezelPaint)

        // 3. 60 crisp watch-dial micro-ticks with bolder 12-hour cardinal markers
        val tickOuter = outerRadius - 10f
        val minorTickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 2.0f
            strokeCap = Paint.Cap.ROUND
            color = Color.WHITE
            alpha = 65
        }
        val majorTickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 4.0f
            strokeCap = Paint.Cap.ROUND
            color = parsedAccent
            alpha = 195
        }
        for (i in 0 until 60) {
            val isMajor = (i % 5 == 0)
            val tickLen = if (isMajor) 14f else 7f
            val angle = Math.toRadians((i * 6.0) - 90.0)
            val cosA = Math.cos(angle).toFloat()
            val sinA = Math.sin(angle).toFloat()
            val startR = tickOuter - tickLen
            canvas.drawLine(
                cx + startR * cosA, cy + startR * sinA,
                cx + tickOuter * cosA, cy + tickOuter * sinA,
                if (isMajor) majorTickPaint else minorTickPaint
            )
        }

        // 4. 360-degree track ring
        val arcRadius = outerRadius - 24f
        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 12.0f
            color = parsedAccent
            alpha = if (fillAlpha == 0) 60 else 42
        }
        canvas.drawCircle(cx, cy, arcRadius, trackPaint)

        // 5. Smooth anti-aliased SweepGradient Progress Arc (4.5dp -> 13.5px)
        val clampedProgress = progressPercent.coerceIn(0.02f, 1f)
        val sweepAngle = clampedProgress * 360f
        val arcRect = RectF(cx - arcRadius, cy - arcRadius, cx + arcRadius, cy + arcRadius)

        val softAccent = Color.argb(
            140,
            Color.red(parsedAccent),
            Color.green(parsedAccent),
            Color.blue(parsedAccent)
        )
        val brightAccent = Color.argb(
            255,
            Math.min(255, Color.red(parsedAccent) + 30),
            Math.min(255, Color.green(parsedAccent) + 30),
            Math.min(255, Color.blue(parsedAccent) + 30)
        )
        val sweepShader = android.graphics.SweepGradient(
            cx, cy,
            intArrayOf(softAccent, parsedAccent, brightAccent, parsedAccent),
            floatArrayOf(0f, 0.4f, 0.85f, 1f)
        )
        val matrix = android.graphics.Matrix()
        matrix.postRotate(-90f, cx, cy)
        sweepShader.setLocalMatrix(matrix)

        val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 13.5f
            strokeCap = Paint.Cap.ROUND
            shader = sweepShader
        }
        canvas.drawArc(arcRect, -90f, sweepAngle, false, arcPaint)

        // 6. Luminous leading indicator dot
        val angleRad = Math.toRadians((-90f + sweepAngle).toDouble())
        val dotX = (cx + arcRadius * Math.cos(angleRad)).toFloat()
        val dotY = (cy + arcRadius * Math.sin(angleRad)).toFloat()

        val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = parsedAccent
            alpha = 120
        }
        canvas.drawCircle(dotX, dotY, 12.0f, glowPaint)

        val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.FILL
            color = Color.WHITE
        }
        canvas.drawCircle(dotX, dotY, 6.5f, dotPaint)

        return bitmap
    }

    /**
     * High-DPI anti-aliased circular progress ring for Quran Progress & Tasbeeh 2x2 widgets.
     */
    @JvmStatic
    fun renderProgressRingBitmap(
        sizePx: Int,
        progressPercent: Float,
        accentHex: String
    ): Bitmap {
        val size = sizePx.coerceIn(160, 400)
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)

        val parsedAccent = try { Color.parseColor(accentHex) } catch (_: Throwable) { Color.parseColor("#D4AF37") }
        val cx = size / 2f
        val cy = size / 2f
        val strokeW = size * 0.085f
        val radius = (size / 2f) - strokeW - 4f

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokeW
            color = parsedAccent
            alpha = 42
        }
        canvas.drawCircle(cx, cy, radius, trackPaint)

        val clamped = progressPercent.coerceIn(0f, 1f)
        if (clamped > 0.005f) {
            val sweep = clamped * 360f
            val arcRect = RectF(cx - radius, cy - radius, cx + radius, cy + radius)
            val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokeW
                strokeCap = Paint.Cap.ROUND
                color = parsedAccent
                alpha = 255
            }
            canvas.drawArc(arcRect, -90f, sweep, false, arcPaint)

            val angleRad = Math.toRadians((-90f + sweep).toDouble())
            val dotX = (cx + radius * Math.cos(angleRad)).toFloat()
            val dotY = (cy + radius * Math.sin(angleRad)).toFloat()
            val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.WHITE
            }
            canvas.drawCircle(dotX, dotY, strokeW * 0.38f, dotPaint)
        }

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

