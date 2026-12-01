package com.siraj.app.widgets.qiblacompass

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.widget.RemoteViews
import com.siraj.app.R
import com.siraj.app.widgets.WidgetDeeplink
import com.siraj.app.widgets.WidgetForegroundService
import com.siraj.app.widgets.WidgetPrefs
import com.siraj.app.widgets.WidgetRefreshWorker
import com.siraj.app.widgets.WidgetStyleHelper
import com.siraj.app.widgets.WidgetSyncScheduler
import com.siraj.app.widgets.WidgetTickCoordinator
import com.siraj.app.widgets.WidgetWatchdogWorker
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Qibla Compass Widget (4×2)
 *
 * Shows a live compass needle pointing toward Qibla (e.g., 272° W from user's location),
 * a gold "Aligned ✓" badge within ±5° or "Turn X° Left/Right" guidance when offset > 5°,
 * battery-safe 30s cadence updates, and deep-links to /qibla on tap.
 */
class QiblaCompassWidget : AppWidgetProvider() {

    companion object {
        private const val TAG = "QiblaCompassWidget"
        private const val ACTION_WIDGET_REFRESH = "com.siraj.app.WIDGET_REFRESH"
        private const val KAABA_LAT = 21.4225
        private const val KAABA_LNG = 39.8262
        private const val ALIGNED_THRESHOLD_DEG = 5.0

        fun calculateBearingDeg(lat: Double, lon: Double): Double {
            val phi1 = Math.toRadians(lat)
            val phi2 = Math.toRadians(KAABA_LAT)
            val dLon = Math.toRadians(KAABA_LNG - lon)
            val y = sin(dLon)
            val x = cos(phi1) * Math.tan(phi2) - sin(phi1) * cos(dLon)
            var deg = Math.toDegrees(atan2(y, x)) % 360.0
            if (deg < 0) deg += 360.0
            return deg
        }

        fun calculateDistanceKm(lat: Double, lon: Double): Int {
            val r = 6371.0
            val phi1 = Math.toRadians(lat)
            val phi2 = Math.toRadians(KAABA_LAT)
            val dPhi = Math.toRadians(KAABA_LAT - lat)
            val dLon = Math.toRadians(KAABA_LNG - lon)
            val a = sin(dPhi / 2) * sin(dPhi / 2) +
                cos(phi1) * cos(phi2) * sin(dLon / 2) * sin(dLon / 2)
            return (r * 2.0 * atan2(sqrt(a), sqrt(1.0 - a))).roundToInt()
        }

        fun cardinalLabel(deg: Double): String {
            val dirs = arrayOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")
            val norm = ((deg % 360.0) + 360.0) % 360.0
            return dirs[((norm / 45.0).roundToInt()) % 8]
        }

        fun shortestSignedAngle(fromDeg: Double, toDeg: Double): Double {
            val diff = (((toDeg - fromDeg) % 360.0) + 360.0) % 360.0
            return if (diff > 180.0) diff - 360.0 else diff
        }

        private fun sampleOneShotHeading(context: Context, onComplete: () -> Unit) {
            try {
                val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
                val rotSensor = sm?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
                if (sm == null || rotSensor == null) {
                    onComplete()
                    return
                }
                val handler = Handler(Looper.getMainLooper())
                var finished = false
                val listener = object : SensorEventListener {
                    override fun onSensorChanged(event: SensorEvent) {
                        if (finished) return
                        finished = true
                        sm.unregisterListener(this)
                        val rMat = FloatArray(9)
                        val orient = FloatArray(3)
                        SensorManager.getRotationMatrixFromVector(rMat, event.values)
                        SensorManager.getOrientation(rMat, orient)
                        var deg = Math.toDegrees(orient[0].toDouble()).toFloat()
                        if (deg < 0f) deg += 360f
                        WidgetPrefs.saveLastCompassHeading(context, deg)
                        onComplete()
                    }
                    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
                }
                sm.registerListener(listener, rotSensor, SensorManager.SENSOR_DELAY_UI)
                handler.postDelayed({
                    if (!finished) {
                        finished = true
                        sm.unregisterListener(listener)
                        onComplete()
                    }
                }, 450L)
            } catch (t: Throwable) {
                Log.w(TAG, "One-shot compass heading failed", t)
                onComplete()
            }
        }

        fun updateWidget(
            context: Context,
            mgr: AppWidgetManager,
            appWidgetId: Int,
            partialOnly: Boolean = false
        ) {
            try {
                val views = RemoteViews(context.packageName, R.layout.widget_qibla_compass)
                val now = System.currentTimeMillis()
                val payload = WidgetPrefs.getPrayerPayload(context)
                val style = WidgetStyleHelper.parseConfig(context, payload, now, appWidgetId)

                val lat = payload?.latitude ?: 24.034072
                val lon = payload?.longitude ?: 72.401621
                val bearing = payload?.qiblaBearingDeg?.toDouble() ?: calculateBearingDeg(lat, lon)
                val bearingRounded = bearing.roundToInt()
                val cardinal = cardinalLabel(bearing)
                val distKm = payload?.qiblaDistanceKm ?: calculateDistanceKm(lat, lon)

                val heading = WidgetPrefs.getLastCompassHeading(context).toDouble()
                val signedDelta = shortestSignedAngle(heading, bearing)
                val absDelta = abs(signedDelta)
                val aligned = absDelta <= ALIGNED_THRESHOLD_DEG

                if (!partialOnly) {
                    val bgBitmap = WidgetStyleHelper.renderBackgroundBitmap(
                        surfaceStyle = style.surfaceStyle,
                        themeHex = style.themeHex,
                        opacityPercent = style.opacity,
                        accentHex = style.accentHex,
                        contrastGuardActive = style.contrastGuardActive
                    )
                    views.setImageViewBitmap(R.id.widget_bg_image, bgBitmap)
                }

                views.setImageViewBitmap(
                    R.id.widget_qibla_dial,
                    WidgetStyleHelper.renderQiblaDialBitmap(
                        sizePx = 240,
                        qiblaBearingDeg = bearing.toFloat(),
                        headingDeg = heading.toFloat(),
                        aligned = aligned,
                        accentHex = style.accentHex
                    )
                )

                val accentCol = Color.parseColor(style.accentHex)
                val textCol = Color.parseColor(style.textHex)
                val subCol = Color.parseColor(style.subHex)

                views.setTextColor(R.id.widget_qibla_tag, accentCol)
                views.setTextColor(R.id.widget_qibla_bearing, textCol)
                views.setTextColor(R.id.widget_qibla_cardinal, subCol)
                views.setTextColor(R.id.widget_qibla_location, subCol)

                views.setTextViewText(R.id.widget_qibla_bearing, "${bearingRounded}°")
                views.setTextViewText(R.id.widget_qibla_cardinal, "$cardinal • ${distKm} km")

                val guidanceText = if (aligned) {
                    "Aligned ✓"
                } else {
                    val dirWord = if (signedDelta > 0) "Right" else "Left"
                    "Turn ${absDelta.roundToInt()}° $dirWord"
                }
                views.setTextViewText(R.id.widget_qibla_guidance, guidanceText)
                if (aligned) {
                    val pillRes = WidgetStyleHelper.resolveAccentPillDrawable(style.accentPreset, style.circadianWindow)
                    val pillFill = WidgetStyleHelper.resolveAccentPillFillColor(style.accentPreset, style.circadianWindow, context)
                    val ink = WidgetStyleHelper.resolveContrastInk(pillFill)
                    views.setInt(R.id.widget_qibla_guidance, "setBackgroundResource", pillRes)
                    views.setTextColor(R.id.widget_qibla_guidance, ink)
                } else {
                    views.setInt(R.id.widget_qibla_guidance, "setBackgroundResource", R.drawable.widget_chip_shape)
                    views.setTextColor(R.id.widget_qibla_guidance, textCol)
                }

                val cityLabel = style.city.ifBlank { payload?.locationLabel ?: "Makkah" }
                views.setTextViewText(R.id.widget_qibla_location, "$cityLabel • 30s compass sync")

                val refreshIntent = Intent(context, QiblaCompassWidget::class.java).apply {
                    action = ACTION_WIDGET_REFRESH
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                }
                val refreshPi = PendingIntent.getBroadcast(
                    context,
                    700 + appWidgetId,
                    refreshIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                views.setOnClickPendingIntent(R.id.widget_btn_refresh, refreshPi)
                views.setOnClickPendingIntent(
                    R.id.widget_root,
                    WidgetDeeplink.toQiblaPendingIntent(context, 710 + appWidgetId)
                )

                if (partialOnly) {
                    mgr.partiallyUpdateAppWidget(appWidgetId, views)
                } else {
                    mgr.updateAppWidget(appWidgetId, views)
                }
            } catch (t: Throwable) {
                Log.e(TAG, "Error updating QiblaCompassWidget $appWidgetId", t)
            }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_WIDGET_REFRESH) {
            sampleOneShotHeading(context) {
                val mgr = AppWidgetManager.getInstance(context)
                val appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
                if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                    updateWidget(context, mgr, appWidgetId)
                } else {
                    val ids = mgr.getAppWidgetIds(ComponentName(context, QiblaCompassWidget::class.java))
                    ids.forEach { updateWidget(context, mgr, it) }
                }
            }
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        appWidgetIds.forEach { updateWidget(context, appWidgetManager, it) }
        WidgetTickCoordinator.scheduleNextTick(context)
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        WidgetRefreshWorker.enqueuePeriodic(context)
        WidgetRefreshWorker.enqueueImmediate(context)
        WidgetSyncScheduler.scheduleNextTransition(context)
        WidgetTickCoordinator.scheduleNextTick(context)
        WidgetForegroundService.start(context)
        WidgetWatchdogWorker.enqueuePeriodic(context)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        if (!WidgetForegroundService.hasActiveWidgets(context)) {
            WidgetForegroundService.stop(context)
        }
    }
}
