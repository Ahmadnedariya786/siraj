package com.siraj.app.widgets

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/**
 * Builds and parses deep-link URIs for the Siraj app.
 *
 * URI scheme: `siraj://app/<route>?<query>` and `siraj://route<exact_route>`
 */
object WidgetDeeplink {

    const val SCHEME = "siraj"
    const val HOST = "app"
    const val ROUTE_HOST = "route"
    const val EXTRA_TARGET_ROUTE = "siraj_target_route"
    const val WIDGET_SETTINGS_ROUTE = "/settings/widgets"

    fun buildWidgetSettings(): Uri =
        Uri.parse("$SCHEME://$ROUTE_HOST$WIDGET_SETTINGS_ROUTE")

    fun toWidgetSettingsIntent(context: Context): Intent =
        Intent(Intent.ACTION_VIEW).apply {
            data = buildWidgetSettings()
            setClassName(context.packageName, "com.siraj.app.MainActivity")
            putExtra(EXTRA_TARGET_ROUTE, WIDGET_SETTINGS_ROUTE)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
        }

    fun toWidgetSettingsPendingIntent(context: Context, requestCode: Int): PendingIntent =
        PendingIntent.getActivity(
            context,
            requestCode,
            toWidgetSettingsIntent(context),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

    fun toHomePendingIntent(context: Context, requestCode: Int): PendingIntent =
        PendingIntent.getActivity(
            context,
            requestCode,
            Intent(Intent.ACTION_VIEW).apply {
                data = buildPrayers()
                setClassName(context.packageName, "com.siraj.app.MainActivity")
                putExtra(EXTRA_TARGET_ROUTE, "/")
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

    fun toConfigureInstanceIntent(context: Context, widgetId: Int, widgetType: String): Intent {
        val encodedType = Uri.encode(widgetType)
        val route = "$WIDGET_SETTINGS_ROUTE?instanceId=$widgetId&widgetType=$encodedType"
        return Intent(Intent.ACTION_VIEW).apply {
            data = Uri.parse("$SCHEME://$ROUTE_HOST$route")
            setClassName(context.packageName, "com.siraj.app.MainActivity")
            putExtra(EXTRA_TARGET_ROUTE, route)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
    }

    fun toRoutePendingIntent(context: Context, route: String, requestCode: Int): PendingIntent =
        PendingIntent.getActivity(
            context,
            requestCode,
            Intent(Intent.ACTION_VIEW).apply {
                data = Uri.parse("$SCHEME://$ROUTE_HOST$route")
                setClassName(context.packageName, "com.siraj.app.MainActivity")
                putExtra(EXTRA_TARGET_ROUTE, route)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

    fun toQiblaPendingIntent(context: Context, requestCode: Int): PendingIntent =
        toRoutePendingIntent(context, "/qibla", requestCode)

    fun toRamadanPendingIntent(context: Context, requestCode: Int): PendingIntent =
        toRoutePendingIntent(context, "/ramadan", requestCode)

    fun toNamesPendingIntent(context: Context, requestCode: Int): PendingIntent =
        toRoutePendingIntent(context, "/names-of-allah", requestCode)

    fun buildPrayers(focus: String = "next"): Uri =
        Uri.Builder()
            .scheme(SCHEME)
            .authority(HOST)
            .appendPath("dashboard")
            .build()

    fun buildQuran(surah: Int = 1, ayah: Int = 1): Uri =
        Uri.Builder()
            .scheme(SCHEME)
            .authority(HOST)
            .appendPath("quran")
            .build()

    fun buildHadith(collection: String = "", book: Int = 0, number: Int = 0): Uri =
        Uri.Builder()
            .scheme(SCHEME)
            .authority(HOST)
            .appendPath("hadith")
            .build()

    fun buildQuranReading(): Uri =
        Uri.Builder()
            .scheme(SCHEME)
            .authority(HOST)
            .appendPath("quran-progress")
            .build()

    fun buildTasbeeh(dhikrId: String? = null): Uri {
        val builder = Uri.Builder()
            .scheme(SCHEME)
            .authority(HOST)
            .appendPath("tasbeeh")
        if (!dhikrId.isNullOrBlank()) {
            builder.appendQueryParameter("dhikr", dhikrId)
        }
        return builder.build()
    }

    /**
     * Build a launcher Intent that opens MainActivity with the deep-link URI.
     * Uses FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_SINGLE_TOP to bring existing
     * MainActivity to the front smoothly without cold-rebooting or flashing.
     */
    fun toIntent(context: Context, uri: Uri): Intent =
        Intent(Intent.ACTION_VIEW).apply {
            data = uri
            setClassName(context.packageName, "com.siraj.app.MainActivity")
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
}
