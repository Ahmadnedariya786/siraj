package com.siraj.app;

import android.app.AlarmManager;
import android.app.DownloadManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.webkit.ConsoleMessage;
import android.webkit.GeolocationPermissions;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.io.BufferedInputStream;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import org.json.JSONObject;

import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;
import com.getcapacitor.WebViewListener;
import com.siraj.app.widgets.WidgetBridge;
import com.siraj.app.widgets.WidgetForegroundService;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "MainActivity";
    private static final int EXACT_ALARM_PERMISSION_REQUEST = 9001;
    private static final int BATTERY_OPTIMIZATION_REQUEST = 9002;
    private static final int WEBVIEW_LOCATION_REQUEST_CODE = 9003;
    private static final String PREFS_ONBOARDING = "noor_permission_flow_prefs";
    private static final String KEY_EXACT_ALARM_REDIRECTED = "exact_alarm_redirected";
    private static final String KEY_BATTERY_PROMPTED = "battery_whitelist_prompted";
    private static final String EXTRA_SIRAJ_TARGET_ROUTE = "siraj_target_route";

    private volatile String pendingNativeRoute = null;
    private String mPendingGeoOrigin = null;
    private GeolocationPermissions.Callback mPendingGeoCallback = null;

    // Standard Android Chrome User-Agent prevents GitHub CDN / Fastly rate-limiting and connection throttling
    private static final String CHROME_USER_AGENT =
            "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0.0.0 Mobile Safari/537.36";

    // Guard so setDataDirectorySuffix is called at most once per process lifetime
    private static boolean sDataDirectorySuffixSet = false;

    // Guard against multiple simultaneous renderer crash recovery attempts
    private final java.util.concurrent.atomic.AtomicBoolean isHandlingRendererCrash =
            new java.util.concurrent.atomic.AtomicBoolean(false);

    // State for in-app native dual-engine OTA updater
    private volatile boolean isDownloadingApk = false;
    private volatile boolean isUserCancelled = false;
    private volatile String otaState = "idle"; // idle, connecting, downloading, verifying, installing, permission_required, cancelled, error
    private volatile String otaEngine = "stream"; // stream or system
    private volatile long otaDownloadedBytes = 0L;
    private volatile long otaTotalBytes = 0L;
    private volatile int otaPercent = 0;
    private volatile long otaSpeedBps = 0L;
    private volatile double otaSpeedMBps = 0.0;
    private volatile int otaActiveStreams = 0;
    private volatile int otaEtaSeconds = -1;
    private volatile String otaActiveMirror = "";
    private volatile String otaError = "";
    private volatile File otaReadyApkFile = null;

    private Thread activeStreamThread = null;
    private volatile ApkParallelDownloader activeParallelDownloader = null;
    private volatile HttpURLConnection activeStreamConn = null;
    private volatile long activeDownloadManagerId = -1L;
    private Thread activeDmPollingThread = null;
    private BroadcastReceiver downloadManagerReceiver = null;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Versioned WebView data directory prevents cache corruption across installs/updates
        // Must only be called once per process and before any WebView initialization
        if (!sDataDirectorySuffixSet) {
            try {
                WebView.setDataDirectorySuffix(BuildConfig.VERSION_NAME);
                sDataDirectorySuffixSet = true;
            } catch (Throwable t) {
                Log.w(TAG, "WebView.setDataDirectorySuffix already configured or failed", t);
            }
        }

        registerPlugin(WidgetBridge.class);
        registerPlugin(NativeAdhanPlugin.class);
        registerPlugin(BatteryOptimizationPlugin.class);
        registerPlugin(NoorMediaBridgePlugin.class);
        registerPlugin(LauncherAliasPlugin.class);
        super.onCreate(savedInstanceState);

        // Extract and consume widget/native route extra & deep-link URI BEFORE rotation can replay them
        Intent coldIntent = getIntent();
        String coldRoute = extractAndConsumeNativeRoute(coldIntent);
        if (coldRoute != null && !coldRoute.isEmpty()) {
            pendingNativeRoute = coldRoute;
            setIntent(coldIntent);
        }

        // Apply persisted native theme background color immediately to eliminate cold-start flash
        try {
            String bgHex = getSharedPreferences("noor_native_theme", MODE_PRIVATE).getString("bg_hex", "#050914");
            final int color = android.graphics.Color.parseColor(bgHex);
            getWindow().getDecorView().setBackgroundColor(color);
            getWindow().setStatusBarColor(color);
            getWindow().setNavigationBarColor(color);
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().setBackgroundColor(color);
            }
        } catch (Exception ignored) {
            // Ignore invalid color strings safely on cold start
        }

        // Create default notification channel for Capacitor LocalNotifications
        createDefaultNotificationChannel();

        // Ensure user-selected launcher icon alias matches persisted preference
        applyPersistedLauncherIcon();

        // First-launch permission sequence (Step A: background dialog -> Step B: exact alarm settings)
        // is now explicitly coordinated by runFirstLaunchPermissionOnboarding() in the UI layer.

        // Enable Motion Event Splitting and allow immediate audio playback on the WebView
        WebView webView = (this.getBridge() != null) ? this.getBridge().getWebView() : null;
        if (webView != null) {
            try {
                String bgHex = getSharedPreferences("noor_native_theme", MODE_PRIVATE).getString("bg_hex", "#050914");
                final int color = android.graphics.Color.parseColor(bgHex);
                webView.setBackgroundColor(color);
            } catch (Exception ignored) {
                // Ignore invalid color strings safely
            }
            try {
                Bridge bridge = getBridge();
                if (bridge != null) {
                    webView.setWebChromeClient(new BridgeWebChromeClient(bridge) {
                        @Override
                        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                            try {
                                if (ContextCompat.checkSelfPermission(MainActivity.this, android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                                    ContextCompat.checkSelfPermission(MainActivity.this, android.Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                                    callback.invoke(origin, true, false);
                                } else {
                                    mPendingGeoOrigin = origin;
                                    mPendingGeoCallback = callback;
                                    ActivityCompat.requestPermissions(MainActivity.this,
                                        new String[]{android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.ACCESS_COARSE_LOCATION},
                                        WEBVIEW_LOCATION_REQUEST_CODE);
                                }
                            } catch (Throwable t) {
                                Log.w(TAG, "Error handling WebView geolocation permission prompt", t);
                                try {
                                    callback.invoke(origin, false, false);
                                } catch (Throwable ignored) {}
                            }
                        }

                        @Override
                        public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                            if (consoleMessage != null) {
                                String msg = consoleMessage.message() + " ["
                                        + consoleMessage.sourceId() + ":"
                                        + consoleMessage.lineNumber() + "]";
                                if (consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                                    Log.e("WebViewConsole", msg);
                                } else if (consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.WARNING) {
                                    Log.w("WebViewConsole", msg);
                                } else {
                                    Log.d("WebViewConsole", msg);
                                }
                            }
                            return super.onConsoleMessage(consoleMessage);
                        }
                    });
                }
            } catch (Throwable t) {
                Log.w(TAG, "Failed to set BridgeWebChromeClient with console logging", t);
            }
            try {
                webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            } catch (Throwable t) {
                Log.w(TAG, "Failed to set setMediaPlaybackRequiresUserGesture(false)", t);
            }
            try {
                webView.setMotionEventSplittingEnabled(true);
            } catch (Throwable t) {
                Log.w(TAG, "Failed to set setMotionEventSplittingEnabled", t);
            }
            try {
                webView.addJavascriptInterface(new Object() {
                    @android.webkit.JavascriptInterface
                    public void setNativeThemeBg(String hexColor) {
                        try {
                            final int color = android.graphics.Color.parseColor(hexColor);
                            getSharedPreferences("noor_native_theme", MODE_PRIVATE)
                                .edit()
                                .putString("bg_hex", hexColor)
                                .apply();
                            runOnUiThread(() -> {
                                getWindow().getDecorView().setBackgroundColor(color);
                                getWindow().setStatusBarColor(color);
                                getWindow().setNavigationBarColor(color);
                                if (getBridge() != null && getBridge().getWebView() != null) {
                                    getBridge().getWebView().setBackgroundColor(color);
                                }
                            });
                        } catch (Exception ignored) {
                            // Ignore invalid color strings safely
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public String consumePendingNativeRoute() {
                        String route = MainActivity.this.pendingNativeRoute;
                        MainActivity.this.pendingNativeRoute = null;
                        return route != null ? route : "";
                    }

                    @android.webkit.JavascriptInterface
                    public void closeApp() {
                        runOnUiThread(() -> {
                            Log.i(TAG, "AndroidBridge.closeApp() invoked from JS: finishing activity affinity");
                            finishAffinity();
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public String getOtaStatusJson() {
                        return MainActivity.this.getOtaStatusJson();
                    }

                    @android.webkit.JavascriptInterface
                    public void startUpdateDownload(String apkUrl, long expectedBytes) {
                        MainActivity.this.startUpdateDownload(apkUrl, expectedBytes);
                    }

                    @android.webkit.JavascriptInterface
                    public void startUpdateDownloadWithMirrors(String urlsJson, long expectedBytes, String commitSha, String expectedSha256) {
                        MainActivity.this.startUpdateDownloadWithMirrors(urlsJson, expectedBytes, commitSha, expectedSha256);
                    }

                    @android.webkit.JavascriptInterface
                    public void startUpdateDownload(String apkUrl) {
                        MainActivity.this.startUpdateDownload(apkUrl, 0L);
                    }

                    @android.webkit.JavascriptInterface
                    public void downloadAndInstallApk(String apkUrl) {
                        MainActivity.this.startUpdateDownload(apkUrl, 0L);
                    }

                    @android.webkit.JavascriptInterface
                    public void downloadAndInstallApk(String apkUrl, long expectedBytes) {
                        MainActivity.this.startUpdateDownload(apkUrl, expectedBytes);
                    }

                    @android.webkit.JavascriptInterface
                    public void cancelApkDownload() {
                        MainActivity.this.cancelApkDownload();
                    }

                    @android.webkit.JavascriptInterface
                    public void installReadyApk() {
                        MainActivity.this.installReadyApk();
                    }

                    @android.webkit.JavascriptInterface
                    public void installDownloadedApk() {
                        MainActivity.this.installReadyApk();
                    }

                    @android.webkit.JavascriptInterface
                    public void openExternalBrowser(String url) {
                        MainActivity.this.openExternalBrowser(url);
                    }

                    @android.webkit.JavascriptInterface
                    public void printTimetablePdf(String jobName) {
                        runOnUiThread(() -> {
                            try {
                                WebView wv = (getBridge() != null) ? getBridge().getWebView() : null;
                                if (wv == null) {
                                    Log.w(TAG, "printTimetablePdf: WebView is null");
                                    return;
                                }
                                android.print.PrintManager printManager = (android.print.PrintManager) getSystemService(Context.PRINT_SERVICE);
                                if (printManager == null) {
                                    Log.w(TAG, "printTimetablePdf: PrintManager not available on this device");
                                    return;
                                }
                                String printJobName = (jobName != null && !jobName.trim().isEmpty())
                                        ? jobName.trim()
                                        : "Siraj-Timetable";
                                android.print.PrintDocumentAdapter adapter = wv.createPrintDocumentAdapter(printJobName);
                                android.print.PrintAttributes attrs = new android.print.PrintAttributes.Builder()
                                        .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                                        .setColorMode(android.print.PrintAttributes.COLOR_MODE_COLOR)
                                        .build();
                                printManager.print(printJobName, adapter, attrs);
                            } catch (Throwable t) {
                                Log.e(TAG, "Failed to launch native print manager", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void shareTimetablePng(String base64DataUrl, String fileName) {
                        runOnUiThread(() -> {
                            try {
                                if (base64DataUrl == null || base64DataUrl.isEmpty()) {
                                    Log.w(TAG, "shareTimetablePng: base64DataUrl is empty");
                                    return;
                                }
                                String pureBase64 = base64DataUrl;
                                if (pureBase64.contains(",")) {
                                    pureBase64 = pureBase64.substring(pureBase64.indexOf(",") + 1);
                                }
                                byte[] imageBytes = android.util.Base64.decode(pureBase64, android.util.Base64.DEFAULT);
                                String targetName = (fileName != null && !fileName.trim().isEmpty())
                                        ? fileName.trim()
                                        : "siraj-timetable.png";
                                File imageFile = new File(getCacheDir(), targetName);
                                try (FileOutputStream fos = new FileOutputStream(imageFile)) {
                                    fos.write(imageBytes);
                                    fos.flush();
                                }

                                Uri contentUri = androidx.core.content.FileProvider.getUriForFile(
                                        MainActivity.this,
                                        getPackageName() + ".fileprovider",
                                        imageFile
                                );

                                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                                sendIntent.setType("image/png");
                                sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                                sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                                Intent chooser = Intent.createChooser(sendIntent, "Share Prayer Timetable");
                                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(chooser);
                            } catch (Throwable t) {
                                Log.e(TAG, "Failed to share timetable image natively", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void shareBase64Pdf(final String base64Pdf, final String fileName, final String shareTitle) {
                        runOnUiThread(() -> {
                            try {
                                if (base64Pdf == null || base64Pdf.isEmpty()) {
                                    Log.w(TAG, "shareBase64Pdf: base64Pdf is empty");
                                    return;
                                }
                                String pureBase64 = base64Pdf;
                                if (pureBase64.contains(",")) {
                                    pureBase64 = pureBase64.substring(pureBase64.indexOf(",") + 1);
                                }
                                byte[] pdfBytes = android.util.Base64.decode(pureBase64, android.util.Base64.DEFAULT);
                                String targetName = (fileName != null && !fileName.trim().isEmpty())
                                        ? fileName.trim()
                                        : "Siraj_Zakat_Report.pdf";
                                if (!targetName.toLowerCase().endsWith(".pdf")) {
                                    targetName += ".pdf";
                                }
                                File pdfFile = new File(getCacheDir(), targetName);
                                try (FileOutputStream fos = new FileOutputStream(pdfFile)) {
                                    fos.write(pdfBytes);
                                    fos.flush();
                                }

                                Uri contentUri = androidx.core.content.FileProvider.getUriForFile(
                                        MainActivity.this,
                                        getPackageName() + ".fileprovider",
                                        pdfFile
                                );

                                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                                sendIntent.setType("application/pdf");
                                sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                                sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                                String title = (shareTitle != null && !shareTitle.trim().isEmpty())
                                        ? shareTitle.trim()
                                        : "Share Zakat Report (PDF)";
                                Intent chooser = Intent.createChooser(sendIntent, title);
                                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(chooser);
                            } catch (Throwable t) {
                                Log.e(TAG, "Failed to share PDF document natively", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public boolean requestPinWidget(String widgetType) {
                        try {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(MainActivity.this);
                                if (appWidgetManager != null && appWidgetManager.isRequestPinAppWidgetSupported()) {
                                    String type = (widgetType != null) ? widgetType.toLowerCase().trim() : "next_prayer";
                                    Class<?> widgetClass;
                                    switch (type) {
                                        case "circular_clock":
                                        case "circular":
                                        case "clock":
                                            widgetClass = com.siraj.app.widgets.circularclock.NoorCircularClockWidget.class;
                                            break;
                                        case "compact_strip":
                                        case "strip":
                                        case "prayer_strip":
                                            widgetClass = com.siraj.app.widgets.compactstrip.NoorCompactStripWidget.class;
                                            break;
                                        case "daily_ayah":
                                        case "ayah":
                                            widgetClass = com.siraj.app.widgets.dailyayah.DailyAyahWidget.class;
                                            break;
                                        case "daily_hadith":
                                        case "hadith":
                                            widgetClass = com.siraj.app.widgets.dailyhadith.DailyHadithWidget.class;
                                            break;
                                        case "quran_progress":
                                        case "quran":
                                            widgetClass = com.siraj.app.widgets.quranprogress.QuranProgressWidget.class;
                                            break;
                                        case "tasbeeh":
                                        case "dhikr":
                                            widgetClass = com.siraj.app.widgets.tasbeeh.TasbeehWidget.class;
                                            break;
                                        case "qibla_compass":
                                        case "qibla":
                                            widgetClass = com.siraj.app.widgets.qiblacompass.QiblaCompassWidget.class;
                                            break;
                                        case "ramadan_countdown":
                                        case "ramadan":
                                            widgetClass = com.siraj.app.widgets.ramadancountdown.RamadanCountdownWidget.class;
                                            break;
                                        case "daily_names":
                                        case "asma_ul_husna":
                                        case "names":
                                            widgetClass = com.siraj.app.widgets.dailynames.DailyNamesWidget.class;
                                            break;
                                        case "next_prayer":
                                        case "prayer":
                                        case "prayer_times":
                                        case "nextprayer":
                                        default:
                                            widgetClass = com.siraj.app.widgets.nextprayer.NextPrayerWidget.class;
                                            break;
                                    }
                                    ComponentName provider = new ComponentName(MainActivity.this, widgetClass);
                                    boolean requested = appWidgetManager.requestPinAppWidget(provider, null, null);
                                    Log.i(TAG, "requestPinWidget: type=" + widgetType + " -> " + widgetClass.getSimpleName() + " result=" + requested);
                                    return requested;
                                } else {
                                    Log.w(TAG, "requestPinAppWidget is not supported on this launcher");
                                }
                            }
                        } catch (Throwable t) {
                            Log.e(TAG, "requestPinWidget failed for type: " + widgetType, t);
                        }
                        return false;
                    }

                    @android.webkit.JavascriptInterface
                    public void syncWidgetCustomization(String jsonConfig) {
                        runOnUiThread(() -> {
                            try {
                                if (jsonConfig == null || jsonConfig.trim().isEmpty()) {
                                    return;
                                }
                                com.siraj.app.widgets.WidgetPrefs.INSTANCE.saveWidgetStyleConfig(MainActivity.this, jsonConfig);
                                com.siraj.app.widgets.WidgetPrefs.INSTANCE.markInteractiveNow(MainActivity.this);
                                com.siraj.app.widgets.WidgetTickCoordinator.INSTANCE.scheduleNextTick(MainActivity.this);

                                AppWidgetManager appWidgetManager = AppWidgetManager.getInstance(MainActivity.this);
                                if (appWidgetManager == null) return;

                                // Update Next Prayer Widgets
                                ComponentName nextPrayerCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.nextprayer.NextPrayerWidget.class);
                                int[] nextPrayerIds = appWidgetManager.getAppWidgetIds(nextPrayerCn);
                                if (nextPrayerIds != null && nextPrayerIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(nextPrayerCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, nextPrayerIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : nextPrayerIds) {
                                        com.siraj.app.widgets.nextprayer.NextPrayerWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Circular Clock Widgets
                                ComponentName circularClockCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.circularclock.NoorCircularClockWidget.class);
                                int[] circularClockIds = appWidgetManager.getAppWidgetIds(circularClockCn);
                                if (circularClockIds != null && circularClockIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(circularClockCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, circularClockIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : circularClockIds) {
                                        com.siraj.app.widgets.circularclock.NoorCircularClockWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Compact 6-Prayer Strip Widgets
                                ComponentName compactStripCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.compactstrip.NoorCompactStripWidget.class);
                                int[] compactStripIds = appWidgetManager.getAppWidgetIds(compactStripCn);
                                if (compactStripIds != null && compactStripIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(compactStripCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, compactStripIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : compactStripIds) {
                                        com.siraj.app.widgets.compactstrip.NoorCompactStripWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Daily Ayah Widgets
                                ComponentName dailyAyahCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.dailyayah.DailyAyahWidget.class);
                                int[] dailyAyahIds = appWidgetManager.getAppWidgetIds(dailyAyahCn);
                                if (dailyAyahIds != null && dailyAyahIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(dailyAyahCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, dailyAyahIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : dailyAyahIds) {
                                        com.siraj.app.widgets.dailyayah.DailyAyahWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Daily Hadith Widgets
                                ComponentName dailyHadithCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.dailyhadith.DailyHadithWidget.class);
                                int[] dailyHadithIds = appWidgetManager.getAppWidgetIds(dailyHadithCn);
                                if (dailyHadithIds != null && dailyHadithIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(dailyHadithCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, dailyHadithIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : dailyHadithIds) {
                                        com.siraj.app.widgets.dailyhadith.DailyHadithWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Quran Progress Widgets
                                ComponentName quranProgressCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.quranprogress.QuranProgressWidget.class);
                                int[] quranProgressIds = appWidgetManager.getAppWidgetIds(quranProgressCn);
                                if (quranProgressIds != null && quranProgressIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(quranProgressCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, quranProgressIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : quranProgressIds) {
                                        com.siraj.app.widgets.quranprogress.QuranProgressWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Tasbeeh Widgets
                                ComponentName tasbeehCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.tasbeeh.TasbeehWidget.class);
                                int[] tasbeehIds = appWidgetManager.getAppWidgetIds(tasbeehCn);
                                if (tasbeehIds != null && tasbeehIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(tasbeehCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, tasbeehIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : tasbeehIds) {
                                        com.siraj.app.widgets.tasbeeh.TasbeehWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Qibla Compass Widgets
                                ComponentName qiblaCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.qiblacompass.QiblaCompassWidget.class);
                                int[] qiblaIds = appWidgetManager.getAppWidgetIds(qiblaCn);
                                if (qiblaIds != null && qiblaIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(qiblaCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, qiblaIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : qiblaIds) {
                                        com.siraj.app.widgets.qiblacompass.QiblaCompassWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id, false);
                                    }
                                }

                                // Update Ramadan Countdown Widgets
                                ComponentName ramadanCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.ramadancountdown.RamadanCountdownWidget.class);
                                int[] ramadanIds = appWidgetManager.getAppWidgetIds(ramadanCn);
                                if (ramadanIds != null && ramadanIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(ramadanCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ramadanIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : ramadanIds) {
                                        com.siraj.app.widgets.ramadancountdown.RamadanCountdownWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                // Update Daily Names Widgets
                                ComponentName namesCn = new ComponentName(MainActivity.this, com.siraj.app.widgets.dailynames.DailyNamesWidget.class);
                                int[] namesIds = appWidgetManager.getAppWidgetIds(namesCn);
                                if (namesIds != null && namesIds.length > 0) {
                                    Intent updateIntent = new Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                                    updateIntent.setComponent(namesCn);
                                    updateIntent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, namesIds);
                                    sendBroadcast(updateIntent);
                                    for (int id : namesIds) {
                                        com.siraj.app.widgets.dailynames.DailyNamesWidget.Companion.updateWidget(MainActivity.this, appWidgetManager, id);
                                    }
                                }

                                com.siraj.app.widgets.WidgetRefreshWorker.Companion.enqueueImmediate(MainActivity.this);
                                Log.i(TAG, "syncWidgetCustomization: synced all widgets successfully");
                            } catch (Throwable t) {
                                Log.e(TAG, "Error syncing widget customization", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public String getWidgetTickStatsJson() {
                        try {
                            return com.siraj.app.widgets.WidgetTickCoordinator.INSTANCE.getStatsJson(MainActivity.this);
                        } catch (Throwable t) {
                            Log.w(TAG, "getWidgetTickStatsJson failed", t);
                            return "{}";
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public boolean hasDndPolicyAccess() {
                        try {
                            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                            if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                return nm.isNotificationPolicyAccessGranted();
                            }
                        } catch (Throwable t) {
                            Log.w(TAG, "Error checking DND policy access", t);
                        }
                        return true;
                    }

                    @android.webkit.JavascriptInterface
                    public void openDndPolicySettings() {
                        runOnUiThread(() -> {
                            try {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                    Intent intent = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                    startActivity(intent);
                                }
                            } catch (Throwable t) {
                                Log.e(TAG, "Failed to launch DND policy settings", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void configurePrayerAutoDnd(String jsonConfig) {
                        runOnUiThread(() -> {
                            try {
                                PrayerDndReceiver.configureAutoDnd(MainActivity.this, jsonConfig);
                            } catch (Throwable t) {
                                Log.e(TAG, "Failed configuring Prayer Auto-DND", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void setAlarmStreamEnabled(boolean enabled) {
                        try {
                            getSharedPreferences("noor_smart_salah", MODE_PRIVATE)
                                    .edit()
                                    .putBoolean("alarm_stream_enabled", enabled)
                                    .apply();
                        } catch (Throwable t) {
                            Log.w(TAG, "Error saving alarm_stream_enabled", t);
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void setFullScreenAlertsEnabled(boolean enabled) {
                        try {
                            getSharedPreferences("noor_smart_salah", MODE_PRIVATE)
                                    .edit()
                                    .putBoolean("fullscreen_alerts_enabled", enabled)
                                    .apply();
                        } catch (Throwable t) {
                            Log.w(TAG, "Error saving fullscreen_alerts_enabled", t);
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void updateLivePrayerCountdown(String jsonPayload) {
                        runOnUiThread(() -> {
                            try {
                                LiveCountdownNotificationHelper.updateCountdown(MainActivity.this, jsonPayload);
                            } catch (Throwable t) {
                                Log.w(TAG, "Error updating live prayer countdown", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void setLiveCountdownEnabled(boolean enabled) {
                        runOnUiThread(() -> {
                            try {
                                getSharedPreferences("noor_smart_salah", MODE_PRIVATE)
                                        .edit()
                                        .putBoolean("live_countdown_enabled", enabled)
                                        .apply();
                                if (!enabled) {
                                    LiveCountdownNotificationHelper.cancel(MainActivity.this);
                                }
                            } catch (Throwable t) {
                                Log.w(TAG, "Error setting live countdown enabled", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void setScreenOrientation(final String mode) {
                        runOnUiThread(() -> {
                            try {
                                if ("landscape".equalsIgnoreCase(mode)) {
                                    setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                                } else {
                                    setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                                }
                            } catch (Throwable t) {
                                Log.w(TAG, "Failed to set screen orientation: " + mode, t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public void openAppSettings() {
                        runOnUiThread(() -> {
                            try {
                                android.content.Intent intent = new android.content.Intent(
                                    android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    android.net.Uri.fromParts("package", getPackageName(), null)
                                );
                                intent.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(intent);
                            } catch (Throwable t) {
                                try {
                                    android.content.Intent fallback = new android.content.Intent(android.provider.Settings.ACTION_SETTINGS);
                                    fallback.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                                    startActivity(fallback);
                                } catch (Throwable ignored) {}
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public boolean checkLocationPermission() {
                        try {
                            int fine = androidx.core.content.ContextCompat.checkSelfPermission(
                                MainActivity.this,
                                android.Manifest.permission.ACCESS_FINE_LOCATION
                            );
                            int coarse = androidx.core.content.ContextCompat.checkSelfPermission(
                                MainActivity.this,
                                android.Manifest.permission.ACCESS_COARSE_LOCATION
                            );
                            return fine == android.content.pm.PackageManager.PERMISSION_GRANTED ||
                                   coarse == android.content.pm.PackageManager.PERMISSION_GRANTED;
                        } catch (Throwable t) {
                            return false;
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void setLauncherIconEdition(final int editionIndex) {
                        try {
                            final int target = (editionIndex >= 0 && editionIndex <= 4) ? editionIndex : 0;
                            android.content.SharedPreferences prefs = getSharedPreferences("noor_connect_prefs", MODE_PRIVATE);
                            prefs.edit().putInt("selected_logo_edition", target).apply();

                            android.content.pm.PackageManager pm = getPackageManager();
                            String pkg = getPackageName();
                            String[] aliasNames = LauncherAliasPlugin.ALIAS_NAMES;
                            for (int i = 0; i < aliasNames.length; i++) {
                                android.content.ComponentName cn = new android.content.ComponentName(pkg, aliasNames[i]);
                                int newState = (i == target)
                                    ? android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                                    : android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
                                pm.setComponentEnabledSetting(cn, newState, android.content.pm.PackageManager.DONT_KILL_APP);
                            }
                            Log.i(TAG, "Switched launcher icon to edition: " + target);
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to switch launcher icon edition", t);
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void setPrayerNotificationLang(final String lang) {
                        try {
                            PrayerHadithHelper.setHadithLanguage(MainActivity.this, lang);
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to update prayer notification Hadith language", t);
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void triggerTestPrayerNotification(final String prayerName, final String prayerTime12h) {
                        runOnUiThread(() -> {
                            try {
                                final String pName = (prayerName != null && !prayerName.trim().isEmpty()) ? prayerName : "Fajr";
                                final String pTime = (prayerTime12h != null && !prayerTime12h.trim().isEmpty()) ? prayerTime12h : "";
                                final String channelId = "siraj_prayers_v3";

                                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                                if (nm == null) return;

                                createDefaultNotificationChannel();

                                Intent openAppIntent = new Intent(MainActivity.this, MainActivity.class);
                                openAppIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                                PendingIntent contentPi = PendingIntent.getActivity(
                                        MainActivity.this,
                                        9901,
                                        openAppIntent,
                                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                                );

                                String arabic = AdhanPlaybackService.getPrayerArabicName(pName);
                                String displayTime = (pTime != null && !pTime.isEmpty()) ? pTime : new java.text.SimpleDateFormat("hh:mm a", java.util.Locale.getDefault()).format(new java.util.Date());
                                String title = "🕌 " + pName + " • " + arabic + " (" + displayTime + ")";
                                String rakah = AdhanPlaybackService.getPrayerRakahSummary(pName);
                                String hadith = PrayerHadithHelper.getPrayerHadith(MainActivity.this, pName);
                                String bigText = "✨ Hayya 'alas-Salah • Hayya 'ala-l-Falah\n"
                                        + "📿 Rak'aat: " + rakah + "\n"
                                        + hadith;

                                android.graphics.Bitmap largeIconBitmap = AdhanPlaybackService.createPrayerEmblemBitmap(pName);

                                NotificationCompat.Builder builder = new NotificationCompat.Builder(MainActivity.this, channelId)
                                        .setSmallIcon(R.drawable.ic_stat_siraj)
                                        .setLargeIcon(largeIconBitmap)
                                        .setColor(0xFFD4AF37)
                                        .setColorized(true)
                                        .setContentTitle(title)
                                        .setContentText(rakah + " — Tap to log prayer")
                                        .setStyle(new NotificationCompat.BigTextStyle().bigText(bigText))
                                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                                        .setAutoCancel(true)
                                        .setContentIntent(contentPi)
                                        .addAction(R.drawable.ic_stat_siraj, "✓ Log Prayer", contentPi);

                                nm.notify(9901, builder.build());
                                Log.i(TAG, "Triggered test prayer notification for: " + pName + " (ID 9901)");
                            } catch (Throwable t) {
                                Log.w(TAG, "Failed to trigger test prayer notification", t);
                            }
                        });
                    }

                    @android.webkit.JavascriptInterface
                    public boolean areNotificationsEnabled() {
                        try {
                            return NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled();
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to check areNotificationsEnabled", t);
                            return true;
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public boolean canScheduleExactAlarms() {
                        try {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                                if (am != null && am.canScheduleExactAlarms()) {
                                    return true;
                                }
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                    return androidx.core.content.ContextCompat.checkSelfPermission(
                                            MainActivity.this, "android.permission.USE_EXACT_ALARM") == PackageManager.PERMISSION_GRANTED;
                                }
                                return false;
                            }
                            return true;
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to check canScheduleExactAlarms", t);
                            return true;
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void openNotificationSettings() {
                        try {
                            Intent intent = new Intent();
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                                intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                                intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                            } else {
                                intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                                intent.setData(Uri.fromParts("package", getPackageName(), null));
                            }
                            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(intent);
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to open notification settings", t);
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void openExactAlarmSettings() {
                        try {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                                intent.setData(Uri.fromParts("package", getPackageName(), null));
                                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                startActivity(intent);
                            }
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to open exact alarm settings", t);
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public int getNativeScheduledAlarmCount() {
                        try {
                            return NativeAdhanScheduler.getScheduledCount(MainActivity.this);
                        } catch (Throwable t) {
                            return 0;
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void scheduleTest5sAlarm(final String prayerName, final String prayerTime12h) {
                        scheduleTest60sAlarm(prayerName, prayerTime12h);
                    }

                    @android.webkit.JavascriptInterface
                    public long scheduleTest60sAlarm(final String prayerName, final String prayerTime12h) {
                        try {
                            long triggerMs = NativeAdhanScheduler.scheduleTest60sAlarm(
                                    MainActivity.this,
                                    prayerName,
                                    prayerTime12h,
                                    true
                            );
                            Log.i(TAG, "Scheduled 60-second OS AlarmClock test for: " + prayerName + " at " + triggerMs);
                            return triggerMs;
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to schedule 60s test alarm", t);
                            return 0L;
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public String getAlarmKernelDiagnostics() {
                        try {
                            return NativeAdhanScheduler.getAlarmKernelDiagnostics(MainActivity.this).toString();
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to read alarm kernel diagnostics", t);
                            return "{}";
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public String getOemGuidance() {
                        try {
                            return BatteryOptimizationPlugin.getOemGuidanceJson(MainActivity.this).toString();
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to read OEM guidance", t);
                            return "{}";
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public boolean openOemBackgroundSettings(final String mode) {
                        try {
                            return BatteryOptimizationPlugin.openOemBackgroundSettings(MainActivity.this, mode);
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to open OEM background settings", t);
                            return false;
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public String getNativeNotificationHistory() {
                        try {
                            android.content.SharedPreferences histPrefs = getSharedPreferences(
                                    PrayerAlarmReceiver.HISTORY_PREFS_NAME, MODE_PRIVATE);
                            return histPrefs.getString(PrayerAlarmReceiver.HISTORY_KEY_ITEMS, "[]");
                        } catch (Throwable t) {
                            return "[]";
                        }
                    }

                    @android.webkit.JavascriptInterface
                    public void clearNativeNotificationHistory() {
                        try {
                            getSharedPreferences(PrayerAlarmReceiver.HISTORY_PREFS_NAME, MODE_PRIVATE)
                                    .edit()
                                    .remove(PrayerAlarmReceiver.HISTORY_KEY_ITEMS)
                                    .apply();
                        } catch (Throwable t) {
                            Log.w(TAG, "Failed to clear native notification history", t);
                        }
                    }
                }, "AndroidBridge");
            } catch (Throwable t) {
                Log.w(TAG, "Failed to register AndroidBridge JavascriptInterface", t);
            }

            try {
                // Enable WebView geolocation and configure database storage so standard navigator.geolocation resolves smoothly
                webView.getSettings().setGeolocationEnabled(true);
                webView.getSettings().setGeolocationDatabasePath(getFilesDir().getPath());
            } catch (Throwable t) {
                Log.w(TAG, "Failed to configure WebView geolocation settings", t);
            }

        }

        // Install renderer process crash handler via Capacitor's bridge listener
        installRenderProcessCrashHandler();

        // Install native GitHub Release E-Book stream proxy on BridgeWebViewClient
        installGhEbookStreamProxy();

        // No persistent foreground service needed.
        // Adhan alarms use setAlarmClock() which is Doze-immune.
        // Adhan playback uses a short-lived foreground service started
        // by AdhanAlarmReceiver only when it's time to play.
    }

    private void applyPersistedLauncherIcon() {
        try {
            android.content.SharedPreferences prefs = getSharedPreferences("noor_connect_prefs", MODE_PRIVATE);
            int target = prefs.getInt("selected_logo_edition", -1);
            if (target < 0 || target > 4) return;

            android.content.pm.PackageManager pm = getPackageManager();
            String pkg = getPackageName();
            String[] aliasNames = LauncherAliasPlugin.ALIAS_NAMES;
            for (int i = 0; i < aliasNames.length; i++) {
                android.content.ComponentName cn = new android.content.ComponentName(pkg, aliasNames[i]);
                int desired = (i == target)
                    ? android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                    : android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED;
                if (pm.getComponentEnabledSetting(cn) != desired) {
                    pm.setComponentEnabledSetting(cn, desired, android.content.pm.PackageManager.DONT_KILL_APP);
                }
            }
        } catch (Throwable t) {
            Log.w(TAG, "Failed to apply persisted launcher icon", t);
        }
    }

    /**
     * Register a render-process crash handler.
     *
     * When the WebView renderer process dies (OOM / low memory kill, heavy JS,
     * or internal WebView bugs) the default Android behavior is to tear down the whole
     * application — resulting in "Siraj keeps stopping" or a silent drop to launcher.
     *
     * By returning {@code true} from onRenderProcessGone, we signal to Android that the
     * crash is handled and prevent the OS from terminating the application process.
     *
     * Once the renderer dies, the dead WebView instance can NEVER be reused. We cleanly
     * detach and destroy the dead WebView, then recreate the Activity so that Capacitor
     * instantiates a fresh Bridge and WebView cleanly from splash.
     */
    private void installRenderProcessCrashHandler() {
        try {
            if (getBridge() == null) {
                Log.w(TAG, "Bridge is null; cannot install render process crash handler");
                return;
            }

            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    boolean didCrash = detail != null && detail.didCrash();
                    int priority = -1;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && detail != null) {
                        try {
                            priority = detail.rendererPriorityAtExit();
                        } catch (Throwable ignored) {
                            // Ignored: rendererPriorityAtExit may throw or be unsupported on custom ROMs
                        }
                    }

                    String reason = didCrash ? "RENDERER_CRASHED" : "KILLED_BY_SYSTEM_LOW_MEMORY";
                    Log.w(TAG, "WebView renderer gone: " + reason + " (priority=" + priority + "). Recovering cleanly.");

                    // If the Activity is already finishing or destroyed, nothing to recover
                    if (isFinishing() || isDestroyed()) {
                        return true;
                    }

                    // Guard against re-entrant calls or duplicate renderer termination events
                    if (isHandlingRendererCrash.compareAndSet(false, true)) {
                        runOnUiThread(() -> {
                            try {
                                // 1. Cleanly detach and destroy the dead WebView to prevent memory leaks and zombie calls
                                if (view != null) {
                                    try {
                                        android.view.ViewParent parent = view.getParent();
                                        if (parent instanceof android.view.ViewGroup) {
                                            ((android.view.ViewGroup) parent).removeView(view);
                                        }
                                        view.destroy();
                                    } catch (Throwable t) {
                                        Log.w(TAG, "Error cleaning up dead WebView instance", t);
                                    }
                                }

                                // 2. Recreate Activity so Capacitor rebuilds a fresh Bridge and WebView from splash
                                Log.i(TAG, "Recreating MainActivity to restore WebView state after renderer termination");
                                recreate();
                            } catch (Throwable t) {
                                Log.e(TAG, "Failed to recreate activity after renderer termination", t);
                                try {
                                    // Fallback: try restarting the launcher intent
                                    Intent restartIntent = getIntent();
                                    finish();
                                    startActivity(restartIntent);
                                } catch (Throwable fallbackErr) {
                                    Log.e(TAG, "Fallback activity restart also failed", fallbackErr);
                                }
                            } finally {
                                // Reset the guard after a safe delay
                                new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                                    isHandlingRendererCrash.set(false);
                                }, 3000);
                            }
                        });
                    }

                    // CRITICAL: Returning true tells the Android framework that the crash was handled.
                    // This is what suppresses "Siraj keeps stopping" and process kill.
                    return true;
                }
            });
        } catch (Throwable t) {
            Log.w(TAG, "Could not install render process crash handler", t);
        }
    }

    /**
     * Intercepts `/__gh_ebook__/` URLs inside the WebView to stream large PDF volumes
     * directly from GitHub Releases (`ebooks-library-v1`) with native HttpURLConnection,
     * following cross-domain redirects (github.com -> AWS S3) and injecting CORS headers
     * so JavaScript `fetch()` receives the exact Content-Length without CORS blocks.
     */
    private void installGhEbookStreamProxy() {
        try {
            Bridge bridge = getBridge();
            if (bridge == null) {
                Log.w(TAG, "Bridge is null; cannot install GitHub ebook stream proxy");
                return;
            }

            bridge.setWebViewClient(new BridgeWebViewClient(bridge) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    if (request != null && request.getUrl() != null) {
                        String path = request.getUrl().getPath();
                        if (path != null && path.startsWith("/__gh_ebook__/")) {
                            WebResourceResponse resp = handleGhEbookRequest(request);
                            if (resp != null) {
                                return resp;
                            }
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }
            });
            Log.i(TAG, "Installed custom BridgeWebViewClient with GitHub release ebook stream proxy");
        } catch (Throwable t) {
            Log.e(TAG, "Failed to install GitHub release ebook stream proxy", t);
        }
    }

    private WebResourceResponse handleGhEbookRequest(WebResourceRequest request) {
        if (request == null || request.getUrl() == null) return null;
        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) {
            Map<String, String> corsHeaders = new HashMap<>();
            corsHeaders.put("Access-Control-Allow-Origin", "*");
            corsHeaders.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            corsHeaders.put("Access-Control-Allow-Headers", "*");
            corsHeaders.put("Access-Control-Max-Age", "86400");
            return new WebResourceResponse("text/plain", "UTF-8", 200, "OK", corsHeaders, new ByteArrayInputStream(new byte[0]));
        }

        String path = request.getUrl().getPath();
        if (path == null) return null;
        String fileName = path.substring(path.lastIndexOf('/') + 1);
        if (!fileName.matches("^AnwarulBayan-Volume[1-5]\\.pdf$|^[A-Za-z0-9._-]+\\.pdf$")) {
            Log.w(TAG, "handleGhEbookRequest: invalid fileName rejected: " + fileName);
            return null;
        }

        String targetUrl = "https://github.com/Ahmadnedariya786/siraj/releases/download/ebooks-library-v1/" + fileName;
        Log.i(TAG, "handleGhEbookRequest: streaming " + fileName + " from " + targetUrl);

        HttpURLConnection conn = null;
        try {
            String currentUrl = targetUrl;
            int redirects = 0;
            final int maxRedirects = 5;

            while (redirects < maxRedirects) {
                URL u = new URL(currentUrl);
                conn = (HttpURLConnection) u.openConnection();
                conn.setConnectTimeout(20000);
                conn.setReadTimeout(45000);
                conn.setInstanceFollowRedirects(false);
                conn.setRequestProperty("User-Agent", "Siraj-Android/3.0.0");

                if (request.getRequestHeaders() != null) {
                    for (Map.Entry<String, String> entry : request.getRequestHeaders().entrySet()) {
                        if ("Range".equalsIgnoreCase(entry.getKey()) || "If-Range".equalsIgnoreCase(entry.getKey())) {
                            conn.setRequestProperty(entry.getKey(), entry.getValue());
                        }
                    }
                }

                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                    code == HttpURLConnection.HTTP_MOVED_TEMP ||
                    code == HttpURLConnection.HTTP_SEE_OTHER ||
                    code == 307 || code == 308) {
                    String loc = conn.getHeaderField("Location");
                    if (loc == null || loc.trim().isEmpty()) {
                        break;
                    }
                    URL base = new URL(currentUrl);
                    currentUrl = new URL(base, loc).toExternalForm();
                    conn.disconnect();
                    redirects++;
                    continue;
                }
                break;
            }

            if (conn == null) {
                return null;
            }

            int statusCode = conn.getResponseCode();
            String statusMsg = conn.getResponseMessage();
            if (statusMsg == null || statusMsg.trim().isEmpty()) {
                statusMsg = (statusCode >= 200 && statusCode < 300) ? "OK" : "Error";
            }

            Map<String, String> responseHeaders = new HashMap<>();
            responseHeaders.put("Access-Control-Allow-Origin", "*");
            responseHeaders.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            responseHeaders.put("Access-Control-Allow-Headers", "*");
            responseHeaders.put("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, Content-Type");
            responseHeaders.put("Content-Type", "application/pdf");

            long contentLength = conn.getContentLengthLong();
            if (contentLength <= 0) {
                String clHeader = conn.getHeaderField("Content-Length");
                if (clHeader != null && !clHeader.trim().isEmpty()) {
                    try {
                        contentLength = Long.parseLong(clHeader.trim());
                    } catch (Exception ignored) {}
                }
            }
            if (contentLength <= 0) {
                if (fileName.contains("Volume1")) contentLength = 165044224L;
                else if (fileName.contains("Volume2")) contentLength = 162214912L;
                else if (fileName.contains("Volume3")) contentLength = 146486272L;
                else if (fileName.contains("Volume4")) contentLength = 168296448L;
                else if (fileName.contains("Volume5")) contentLength = 155189248L;
            }
            if (contentLength > 0) {
                responseHeaders.put("Content-Length", String.valueOf(contentLength));
            }
            String contentRange = conn.getHeaderField("Content-Range");
            if (contentRange != null) {
                responseHeaders.put("Content-Range", contentRange);
            }
            String acceptRanges = conn.getHeaderField("Accept-Ranges");
            if (acceptRanges != null) {
                responseHeaders.put("Accept-Ranges", acceptRanges);
            }

            InputStream is = (statusCode >= 200 && statusCode < 400) ? conn.getInputStream() : conn.getErrorStream();
            return new WebResourceResponse("application/pdf", null, statusCode, statusMsg, responseHeaders, is);
        } catch (Exception e) {
            Log.e(TAG, "handleGhEbookRequest exception for " + fileName, e);
            if (conn != null) {
                try { conn.disconnect(); } catch (Throwable ignored) {}
            }
            return null;
        }
    }

    /**
     * Step 1: Request SCHEDULE_EXACT_ALARM permission on Android 12+ (API 31+).
     * If NOT granted, immediately redirect the user to system "Alarms & reminders" settings screen.
     */
    private void requestExactAlarmPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (!canScheduleExactAlarms()) {
                android.content.SharedPreferences prefs = getSharedPreferences(PREFS_ONBOARDING, MODE_PRIVATE);
                boolean alreadyRedirected = prefs.getBoolean(KEY_EXACT_ALARM_REDIRECTED, false);
                if (!alreadyRedirected) {
                    prefs.edit().putBoolean(KEY_EXACT_ALARM_REDIRECTED, true).apply();
                    try {
                        Intent intent = new Intent(android.provider.Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                    } catch (Exception e) {
                        Log.w(TAG, "Failed to launch ACTION_REQUEST_SCHEDULE_EXACT_ALARM intent", e);
                    }
                }
            }
        }
    }

    /**
     * Step 2: Once the user returns from settings (or exact alarm is granted),
     * ask for the "Background execution" / battery optimization permission via standard dialog.
     */
    private void requestBatteryOptimizationWhitelist() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            android.content.SharedPreferences prefs = getSharedPreferences(PREFS_ONBOARDING, MODE_PRIVATE);
            boolean alreadyPrompted = prefs.getBoolean(KEY_BATTERY_PROMPTED, false);
            if (!alreadyPrompted) {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
                    prefs.edit().putBoolean(KEY_BATTERY_PROMPTED, true).apply();
                    try {
                        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                        startActivity(intent);
                    } catch (Exception e) {
                        Log.w(TAG, "Failed to launch ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS intent", e);
                    }
                }
            }
        }
    }

    private boolean canScheduleExactAlarms() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            return am != null && am.canScheduleExactAlarms();
        }
        return true;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == EXACT_ALARM_PERMISSION_REQUEST) {
            WidgetForegroundService.stop(this);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        // Ensure noisy persistent widget monitor foreground service is stopped
        WidgetForegroundService.stop(this);

        // Auto-resume APK installation if returning from "Install unknown apps" settings
        if (otaReadyApkFile != null && otaReadyApkFile.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getPackageManager().canRequestPackageInstalls()) {
                File toInstall = otaReadyApkFile;
                launchPackageInstallerIntent(toInstall);
            }
        }
    }

    /**
     * Pollable volatile state JSON synchronously returned to JS bridge
     */
    public String getOtaStatusJson() {
        try {
            JSONObject json = new JSONObject();
            json.put("state", otaState);
            json.put("engine", otaEngine);
            json.put("downloadedBytes", otaDownloadedBytes);
            json.put("totalBytes", otaTotalBytes);
            json.put("percent", otaPercent);
            json.put("speedBps", otaSpeedBps);
            json.put("speedMBps", Math.round(otaSpeedMBps * 1000.0) / 1000.0);
            json.put("activeStreams", otaActiveStreams);
            json.put("etaSeconds", otaEtaSeconds);
            json.put("activeMirror", otaActiveMirror != null ? otaActiveMirror : "");
            json.put("error", otaError != null ? otaError : "");
            return json.toString();
        } catch (Throwable t) {
            return "{\"state\":\"error\",\"engine\":\"none\",\"downloadedBytes\":0,\"totalBytes\":0,\"percent\":0,\"speedBps\":0,\"speedMBps\":0.0,\"error\":\"E_BRIDGE\"}";
        }
    }

    /**
     * Start Multi-Mirror 6-Stream Parallel Range APK download (Engine A) with DownloadManager failover (Engine B)
     */
    public void startUpdateDownload(String apkUrl, long expectedBytes) {
        org.json.JSONArray arr = new org.json.JSONArray();
        if (apkUrl != null && !apkUrl.trim().isEmpty()) {
            arr.put(apkUrl.trim());
        }
        startUpdateDownloadWithMirrors(arr.toString(), expectedBytes, "", "");
    }

    public void startUpdateDownloadWithMirrors(String urlsJson, long expectedBytes, String commitSha, String expectedSha256) {
        if ("connecting".equals(otaState) || "downloading".equals(otaState) || "verifying".equals(otaState)) {
            Log.w(TAG, "startUpdateDownload called while download is already in progress");
            return;
        }

        final List<String> mirrorList = new ArrayList<>();
        try {
            if (urlsJson != null && urlsJson.trim().startsWith("[")) {
                org.json.JSONArray arr = new org.json.JSONArray(urlsJson);
                for (int i = 0; i < arr.length(); i++) {
                    String u = arr.optString(i, "").trim();
                    if (!u.isEmpty() && !mirrorList.contains(u)) {
                        mirrorList.add(u);
                    }
                }
            } else if (urlsJson != null && !urlsJson.trim().isEmpty()) {
                mirrorList.add(urlsJson.trim());
            }
        } catch (Throwable t) {
            Log.w(TAG, "Failed to parse mirror list JSON, using fallback URL", t);
        }

        final String fallbackUrl = "https://github.com/Ahmadnedariya786/siraj/releases/download/nightly/siraj-nightly.apk";
        if (!mirrorList.contains(fallbackUrl)) {
            mirrorList.add(fallbackUrl);
        }
        final String primaryMirror = mirrorList.get(0);

        isDownloadingApk = true;
        isUserCancelled = false;
        otaState = "connecting";
        otaEngine = "stream";
        otaPercent = 0;
        otaSpeedBps = 0L;
        otaSpeedMBps = 0.0;
        otaActiveStreams = 0;
        otaEtaSeconds = -1;
        otaActiveMirror = primaryMirror;
        otaError = "";
        otaReadyApkFile = null;
        otaTotalBytes = (expectedBytes > 15_000_000L) ? expectedBytes : 0L;
        otaDownloadedBytes = 0L;
        dispatchDownloadProgress();

        File storageDir = getExternalFilesDir(null);
        if (storageDir == null) {
            storageDir = getCacheDir();
        }
        if (!storageDir.exists()) {
            storageDir.mkdirs();
        }
        final File targetStorageDir = storageDir;

        final ApkParallelDownloader downloader = new ApkParallelDownloader(
                targetStorageDir,
                mirrorList,
                expectedBytes,
                commitSha,
                expectedSha256,
                new ApkParallelDownloader.Listener() {
                    @Override
                    public void onProgress(String state, long downloadedBytes, long totalBytes, int percent,
                                           long speedBps, double speedMBps, int activeStreams, int etaSeconds, String activeMirror) {
                        if (isUserCancelled) return;
                        otaState = state;
                        otaEngine = "stream";
                        otaDownloadedBytes = downloadedBytes;
                        if (totalBytes > 0) otaTotalBytes = totalBytes;
                        otaPercent = percent;
                        otaSpeedBps = speedBps;
                        otaSpeedMBps = speedMBps;
                        otaActiveStreams = activeStreams;
                        otaEtaSeconds = etaSeconds;
                        otaActiveMirror = activeMirror != null ? activeMirror : primaryMirror;
                        dispatchDownloadProgress();
                    }

                    @Override
                    public void onCompleted(File apkFile, long totalBytes) {
                        if (isUserCancelled) return;
                        isDownloadingApk = false;
                        otaDownloadedBytes = totalBytes;
                        otaTotalBytes = totalBytes;
                        otaPercent = 100;
                        otaActiveStreams = 0;
                        otaEtaSeconds = 0;
                        dispatchDownloadProgress();
                        verifyAndInstall(apkFile, totalBytes);
                    }

                    @Override
                    public void onPaused(long downloadedBytes, long totalBytes, int percent) {
                        isDownloadingApk = false;
                        otaDownloadedBytes = downloadedBytes;
                        if (totalBytes > 0) otaTotalBytes = totalBytes;
                        otaPercent = percent;
                        otaSpeedBps = 0L;
                        otaSpeedMBps = 0.0;
                        otaActiveStreams = 0;
                        otaState = "cancelled";
                        dispatchDownloadProgress();
                    }

                    @Override
                    public void onError(String errorCode, long downloadedBytes, long totalBytes, boolean shouldFallbackToSystemDm) {
                        if (isUserCancelled) return;
                        otaDownloadedBytes = downloadedBytes;
                        if (totalBytes > 0) otaTotalBytes = totalBytes;
                        otaSpeedBps = 0L;
                        otaSpeedMBps = 0.0;
                        otaActiveStreams = 0;
                        if (shouldFallbackToSystemDm) {
                            File dmPlaceholder = new File(targetStorageDir, "siraj-update.apk");
                            triggerFailoverToEngineB(primaryMirror, expectedBytes, dmPlaceholder, errorCode);
                        } else {
                            isDownloadingApk = false;
                            otaState = "error";
                            otaError = errorCode;
                            dispatchDownloadProgress();
                        }
                    }
                }
        );

        activeParallelDownloader = downloader;
        activeStreamThread = new Thread(downloader::run, "siraj-ota-parallel");
        activeStreamThread.start();
    }

    /**
     * Backward-compatible alias for downloadAndInstallApk
     */
    public void downloadAndInstallApk(String apkUrl) {
        startUpdateDownload(apkUrl, 0L);
    }

    /**
     * Automatic failover trigger to Engine B (DownloadManager)
     */
    private void triggerFailoverToEngineB(String apkUrl, long expectedBytes, File targetApk, String reason) {
        if (isUserCancelled) return;
        Log.i(TAG, "Failing over to Engine B (DownloadManager) due to: " + reason);

        // Delete partial Engine A file before switching
        if (targetApk != null && targetApk.exists()) {
            try { targetApk.delete(); } catch (Throwable ignored) {}
        }

        otaEngine = "system";
        otaState = "connecting";
        otaDownloadedBytes = 0L;
        otaPercent = 0;
        otaSpeedMBps = 0.0;
        if (expectedBytes > 15_000_000L) {
            otaTotalBytes = expectedBytes;
        }
        dispatchDownloadProgress();

        runDownloadManagerEngine(apkUrl, expectedBytes);
    }

    /**
     * Engine B: Android OS DownloadManager with 200ms background polling
     */
    private void runDownloadManagerEngine(String apkUrl, long expectedBytes) {
        if (isUserCancelled) return;

        DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
        if (dm == null) {
            isDownloadingApk = false;
            otaState = "error";
            otaError = "E_DM_UNAVAILABLE";
            dispatchDownloadProgress();
            return;
        }

        final File dmDestFile = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "siraj-update.apk");
        if (dmDestFile.exists()) {
            try { dmDestFile.delete(); } catch (Throwable ignored) {}
        }

        try {
            DownloadManager.Request request = new DownloadManager.Request(Uri.parse(apkUrl));
            request.setTitle("Siraj Update");
            request.setDescription("Downloading official update package...");
            request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE);
            request.setAllowedOverMetered(true);
            request.setAllowedOverRoaming(true);
            request.setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "siraj-update.apk");

            final long downloadId = dm.enqueue(request);
            activeDownloadManagerId = downloadId;

            activeDmPollingThread = new Thread(() -> {
                long lastPollTime = System.currentTimeMillis();
                long lastPollBytes = 0L;
                boolean polling = true;

                while (polling && !isUserCancelled) {
                    try {
                        Thread.sleep(200);
                    } catch (InterruptedException e) {
                        break;
                    }
                    if (isUserCancelled) break;

                    DownloadManager.Query query = new DownloadManager.Query().setFilterById(downloadId);
                    Cursor cursor = null;
                    try {
                        cursor = dm.query(query);
                        if (cursor != null && cursor.moveToFirst()) {
                            int statusIdx = cursor.getColumnIndex(DownloadManager.COLUMN_STATUS);
                            int downloadedIdx = cursor.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR);
                            int totalIdx = cursor.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES);
                            int reasonIdx = cursor.getColumnIndex(DownloadManager.COLUMN_REASON);

                            int status = (statusIdx != -1) ? cursor.getInt(statusIdx) : -1;
                            long downloaded = (downloadedIdx != -1) ? cursor.getLong(downloadedIdx) : 0L;
                            long total = (totalIdx != -1) ? cursor.getLong(totalIdx) : 0L;
                            int dmReason = (reasonIdx != -1) ? cursor.getInt(reasonIdx) : 0;

                            if (total > 0) {
                                otaTotalBytes = total;
                            } else if (expectedBytes > 15_000_000L && otaTotalBytes <= 0) {
                                otaTotalBytes = expectedBytes;
                            }

                            otaDownloadedBytes = downloaded;
                            long now = System.currentTimeMillis();
                            long timeDelta = now - lastPollTime;
                            long bytesDelta = downloaded - lastPollBytes;
                            if (timeDelta >= 200) {
                                otaSpeedMBps = (timeDelta > 0)
                                        ? ((double) bytesDelta / (1024.0 * 1024.0)) / ((double) timeDelta / 1000.0)
                                        : 0.0;
                                lastPollTime = now;
                                lastPollBytes = downloaded;
                            }

                            if (status == DownloadManager.STATUS_RUNNING) {
                                otaState = "downloading";
                                if (otaTotalBytes > 0) {
                                    otaPercent = Math.min(99, (int) ((downloaded * 100) / otaTotalBytes));
                                } else {
                                    otaPercent = 0;
                                }
                                dispatchDownloadProgress();
                            } else if (status == DownloadManager.STATUS_PENDING) {
                                otaState = "connecting";
                                dispatchDownloadProgress();
                            } else if (status == DownloadManager.STATUS_SUCCESSFUL) {
                                polling = false;
                                isDownloadingApk = false;
                                otaPercent = 100;
                                otaDownloadedBytes = (total > 0) ? total : downloaded;
                                if (otaTotalBytes <= 0) otaTotalBytes = otaDownloadedBytes;
                                dispatchDownloadProgress();

                                File readyFile = dmDestFile;
                                if (!readyFile.exists() || readyFile.length() <= 15_000_000L) {
                                    int uriIdx = cursor.getColumnIndex(DownloadManager.COLUMN_LOCAL_URI);
                                    if (uriIdx != -1) {
                                        String uriStr = cursor.getString(uriIdx);
                                        if (uriStr != null && uriStr.startsWith("file://")) {
                                            readyFile = new File(Uri.parse(uriStr).getPath());
                                        }
                                    }
                                }
                                verifyAndInstall(readyFile, otaTotalBytes);
                            } else if (status == DownloadManager.STATUS_FAILED) {
                                polling = false;
                                isDownloadingApk = false;
                                otaState = "error";
                                otaError = "E_DM_FAILED_" + dmReason;
                                dispatchDownloadProgress();
                            }
                        }
                    } catch (Throwable t) {
                        Log.w(TAG, "Error polling DownloadManager", t);
                    } finally {
                        if (cursor != null) {
                            try { cursor.close(); } catch (Throwable ignored) {}
                        }
                    }
                }
            }, "siraj-ota-dm-poll");
            activeDmPollingThread.start();

        } catch (Throwable t) {
            isDownloadingApk = false;
            otaState = "error";
            otaError = "E_DM_ENQUEUE_" + t.getClass().getSimpleName();
            dispatchDownloadProgress();
        }
    }

    /**
     * Integrity check before installation (state: verifying)
     */
    private void verifyAndInstall(File apkFile, long expectedTotalBytes) {
        if (isUserCancelled) return;
        otaState = "verifying";
        dispatchDownloadProgress();

        // 1. File must exist and be > 15_000_000 bytes
        if (apkFile == null || !apkFile.exists() || apkFile.length() <= 15_000_000L) {
            Log.e(TAG, "Integrity check failed: file missing or size <= 15 MB");
            if (apkFile != null && apkFile.exists()) {
                try { apkFile.delete(); } catch (Throwable ignored) {}
            }
            otaState = "error";
            otaError = "E_INTEGRITY";
            dispatchDownloadProgress();
            return;
        }

        // 2. If otaTotalBytes > 0 came from server, verify file length
        if (expectedTotalBytes > 15_000_000L && Math.abs(apkFile.length() - expectedTotalBytes) > 1024L) {
            Log.e(TAG, "Integrity check failed: length mismatch: " + apkFile.length() + " != " + expectedTotalBytes);
            try { apkFile.delete(); } catch (Throwable ignored) {}
            otaState = "error";
            otaError = "E_INTEGRITY";
            dispatchDownloadProgress();
            return;
        }

        otaReadyApkFile = apkFile;
        triggerApkInstall(apkFile);
    }

    /**
     * Check unknown sources permission and launch package installer
     */
    public void triggerApkInstall(File apkFile) {
        if (apkFile == null || !apkFile.exists()) {
            otaState = "error";
            otaError = "E_APK_NOT_FOUND";
            dispatchDownloadProgress();
            return;
        }

        otaReadyApkFile = apkFile;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            otaState = "permission_required";
            dispatchDownloadProgress();
            Log.i(TAG, "REQUEST_INSTALL_PACKAGES not granted yet, launching unknown app sources settings");
            try {
                Intent settingsIntent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                settingsIntent.setData(Uri.parse("package:" + getPackageName()));
                settingsIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(settingsIntent);
            } catch (Throwable t) {
                Log.e(TAG, "Failed to launch unknown app sources settings", t);
            }
            return;
        }

        launchPackageInstallerIntent(apkFile);
    }

    /**
     * Launch Android OS PackageInstaller Intent with FileProvider and clear top flags
     */
    public void launchPackageInstallerIntent(File apkFile) {
        if (apkFile == null || !apkFile.exists()) {
            otaState = "error";
            otaError = "E_APK_NOT_FOUND";
            dispatchDownloadProgress();
            return;
        }

        runOnUiThread(() -> {
            try {
                otaState = "installing";
                otaPercent = 100;
                dispatchDownloadProgress();

                Uri apkUri = androidx.core.content.FileProvider.getUriForFile(
                        this,
                        getPackageName() + ".fileprovider",
                        apkFile
                );
                Log.i(TAG, "Launching PackageInstaller for APK: " + apkFile.getAbsolutePath() + " with URI: " + apkUri);
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(installIntent);
            } catch (Throwable t) {
                Log.e(TAG, "Failed to launch PackageInstaller intent", t);
                otaState = "error";
                otaError = "E_INSTALL_FAILED";
                dispatchDownloadProgress();
            }
        });
    }

    /**
     * Expose installReadyApk() so user can re-open installer if dismissed
     */
    public void installReadyApk() {
        if (otaReadyApkFile != null && otaReadyApkFile.exists() && otaReadyApkFile.length() > 15_000_000L) {
            launchPackageInstallerIntent(otaReadyApkFile);
            return;
        }
        File storageDir = getExternalFilesDir(null) != null ? getExternalFilesDir(null) : getCacheDir();
        if (storageDir != null && storageDir.exists()) {
            File[] candidates = storageDir.listFiles();
            if (candidates != null) {
                File newestApk = null;
                for (File f : candidates) {
                    if (f.isFile() && f.getName().startsWith("siraj-update") && f.getName().endsWith(".apk") && f.length() > 15_000_000L) {
                        if (newestApk == null || f.lastModified() > newestApk.lastModified()) {
                            newestApk = f;
                        }
                    }
                }
                if (newestApk != null) {
                    otaReadyApkFile = newestApk;
                    launchPackageInstallerIntent(newestApk);
                    return;
                }
            }
        }
        File dmFile = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "siraj-update.apk");
        if (dmFile.exists() && dmFile.length() > 15_000_000L) {
            otaReadyApkFile = dmFile;
            launchPackageInstallerIntent(dmFile);
            return;
        }
        otaState = "error";
        otaError = "E_NO_APK_READY";
        dispatchDownloadProgress();
    }

    /**
     * Backward-compatible alias for installDownloadedApk()
     */
    public void installDownloadedApk() {
        installReadyApk();
    }

    /**
     * Real user pause/cancel - halts active streams cleanly while KEEPING .part + .meta.json for byte-level resume!
     */
    public void cancelApkDownload() {
        Log.i(TAG, "cancelApkDownload: pausing active transfer while keeping resume metadata");
        isUserCancelled = true;
        isDownloadingApk = false;
        otaState = "cancelled";
        otaSpeedBps = 0L;
        otaSpeedMBps = 0.0;
        otaActiveStreams = 0;

        if (activeParallelDownloader != null) {
            try {
                activeParallelDownloader.cancel();
            } catch (Throwable ignored) {}
            activeParallelDownloader = null;
        }
        dispatchDownloadProgress();

        if (activeStreamConn != null) {
            try {
                activeStreamConn.disconnect();
            } catch (Throwable ignored) {}
            activeStreamConn = null;
        }

        if (activeStreamThread != null && activeStreamThread.isAlive()) {
            try {
                activeStreamThread.interrupt();
            } catch (Throwable ignored) {}
            activeStreamThread = null;
        }

        if (activeDownloadManagerId != -1L) {
            try {
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                if (dm != null) {
                    dm.remove(activeDownloadManagerId);
                }
            } catch (Throwable ignored) {}
            activeDownloadManagerId = -1L;
        }

        if (activeDmPollingThread != null && activeDmPollingThread.isAlive()) {
            try {
                activeDmPollingThread.interrupt();
            } catch (Throwable ignored) {}
            activeDmPollingThread = null;
        }
    }

    /**
     * Fallback to open URL in standard external browser (NOT Chrome Custom Tab).
     * Aborts any active background download first to prevent bandwidth contention!
     */
    public void openExternalBrowser(String url) {
        if (url == null || url.trim().isEmpty()) return;
        if (isDownloadingApk || "downloading".equals(otaState) || "connecting".equals(otaState)) {
            cancelApkDownload();
        }
        runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Throwable t) {
                Log.e(TAG, "Failed to open external browser for: " + url, t);
            }
        });
    }

    /**
     * Dispatch live download and install progress events to the JS WebView
     */
    private void dispatchDownloadProgress() {
        runOnUiThread(() -> {
            try {
                WebView webView = (getBridge() != null) ? getBridge().getWebView() : null;
                if (webView != null) {
                    JSONObject detail = new JSONObject();
                    detail.put("percent", otaPercent);
                    double dlMB = (double) otaDownloadedBytes / (1024.0 * 1024.0);
                    double totMB = (otaTotalBytes > 0) ? (double) otaTotalBytes / (1024.0 * 1024.0) : 0.0;
                    detail.put("downloadedMB", Math.round(dlMB * 10.0) / 10.0);
                    detail.put("totalMB", Math.round(totMB * 10.0) / 10.0);
                    detail.put("downloadedBytes", otaDownloadedBytes);
                    detail.put("totalBytes", otaTotalBytes);
                    detail.put("speedBps", otaSpeedBps);
                    detail.put("speedMBps", Math.round(otaSpeedMBps * 1000.0) / 1000.0);
                    detail.put("activeStreams", otaActiveStreams);
                    detail.put("etaSeconds", otaEtaSeconds);
                    detail.put("activeMirror", otaActiveMirror != null ? otaActiveMirror : "");
                    detail.put("state", otaState);
                    detail.put("engine", otaEngine);
                    detail.put("error", otaError != null ? otaError : "");

                    String legacyStatus = "downloading";
                    if ("idle".equals(otaState)) legacyStatus = "idle";
                    else if ("connecting".equals(otaState)) legacyStatus = "downloading";
                    else if ("downloading".equals(otaState)) legacyStatus = "downloading";
                    else if ("verifying".equals(otaState)) legacyStatus = "verifying";
                    else if ("installing".equals(otaState)) legacyStatus = "installing";
                    else if ("permission_required".equals(otaState)) legacyStatus = "permission_required";
                    else if ("cancelled".equals(otaState)) legacyStatus = "cancelled";
                    else if ("error".equals(otaState)) legacyStatus = "error";
                    detail.put("status", legacyStatus);
                    detail.put("message", otaError != null && !otaError.isEmpty() ? otaError : null);

                    String script = "window.dispatchEvent(new CustomEvent('apkDownloadProgress', { detail: " + detail.toString() + " }));";
                    webView.evaluateJavascript(script, null);
                }
            } catch (Throwable t) {
                Log.w(TAG, "Failed to dispatch apkDownloadProgress event", t);
            }
        });
    }

    /**
     * Extract target React route from `siraj_target_route` extra or `siraj://route/...` URI
     * and strip them from the Intent so configuration changes (e.g. screen rotation) never replay it.
     */
    private String extractAndConsumeNativeRoute(Intent intent) {
        if (intent == null) return null;
        String route = null;
        try {
            String extraRoute = intent.getStringExtra(EXTRA_SIRAJ_TARGET_ROUTE);
            if (extraRoute != null && !extraRoute.trim().isEmpty()) {
                route = extraRoute.trim();
                intent.removeExtra(EXTRA_SIRAJ_TARGET_ROUTE);
            }
            Uri data = intent.getData();
            if (data != null && "siraj".equals(data.getScheme())) {
                if (route == null) {
                    String path = data.getPath();
                    String query = data.getEncodedQuery();
                    if (path != null && !path.isEmpty()) {
                        route = path + (query != null && !query.isEmpty() ? "?" + query : "");
                    }
                }
                intent.setData(null);
            }
        } catch (Throwable t) {
            Log.w(TAG, "extractAndConsumeNativeRoute failed", t);
        }
        if (route != null && !route.isEmpty() && !route.startsWith("/")) {
            route = "/" + route;
        }
        return route;
    }

    /**
     * Forward widget deep-link / target route intents to the live JS router cleanly on warm resume.
     * With launchMode="singleTask", widget taps while the app is running arrive here.
     */
    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        final String route = extractAndConsumeNativeRoute(intent);
        if (route != null && !route.isEmpty()) {
            pendingNativeRoute = route;
            setIntent(intent);
            runOnUiThread(() -> {
                try {
                    WebView webView = (getBridge() != null) ? getBridge().getWebView() : null;
                    if (webView != null) {
                        JSONObject detail = new JSONObject();
                        detail.put("route", route);
                        String script = "window.dispatchEvent(new CustomEvent('siraj-native-route', { detail: " + detail.toString() + " }));";
                        webView.evaluateJavascript(script, null);
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "Failed to dispatch siraj-native-route event", t);
                }
            });
        }
    }

    /**
     * Create default notification channel for Capacitor LocalNotifications
     * Required for Android 8.0+ (API 26+)
     */
    private void createDefaultNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            String channelId = "default";
            String channelName = "Default";
            String channelDescription = "Default notification channel for Siraj";

            NotificationChannel channel = new NotificationChannel(
                    channelId,
                    channelName,
                    NotificationManager.IMPORTANCE_DEFAULT);
            channel.setDescription(channelDescription);
            channel.enableLights(true);
            channel.enableVibration(true);
            channel.setShowBadge(true);

            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);

                // High importance channel for Prayer Notifications
                NotificationChannel prayerChannel = new NotificationChannel(
                        "siraj_prayers_v3",
                        "Prayer Notifications",
                        NotificationManager.IMPORTANCE_HIGH);
                prayerChannel.setDescription("Authentic prayer time alerts and daily Hadith guidance for all 5 prayers");
                prayerChannel.enableLights(true);
                prayerChannel.enableVibration(true);
                prayerChannel.setShowBadge(true);
                prayerChannel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);
                manager.createNotificationChannel(prayerChannel);

                // Default importance channel for reminders & general notifications
                NotificationChannel reminderChannel = new NotificationChannel(
                        "siraj_reminders_v3",
                        "Siraj Reminders",
                        NotificationManager.IMPORTANCE_DEFAULT);
                reminderChannel.setDescription("Reminders and daily Islamic guidance");
                reminderChannel.enableLights(true);
                reminderChannel.enableVibration(true);
                reminderChannel.setShowBadge(true);
                manager.createNotificationChannel(reminderChannel);

                // Silent ongoing Live Countdown channel
                LiveCountdownNotificationHelper.createNotificationChannel(this);
            }
        }
    }

    /**
     * Override hardware/gesture back press to dispatch custom nativeBackPressed event to WebView
     * and allow Capacitor's App.addListener('backButton') to coordinate root navigation / exit.
     */
    @Override
    public void onBackPressed() {
        Log.d(TAG, "onBackPressed intercepted: dispatching nativeBackPressed DOM event to WebView");
        WebView webView = (this.getBridge() != null) ? this.getBridge().getWebView() : null;
        if (webView != null) {
            webView.post(() -> {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('nativeBackPressed'));", null);
            });
        }
        super.onBackPressed();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == WEBVIEW_LOCATION_REQUEST_CODE) {
            boolean granted = false;
            if (grantResults != null && grantResults.length > 0) {
                for (int res : grantResults) {
                    if (res == PackageManager.PERMISSION_GRANTED) {
                        granted = true;
                        break;
                    }
                }
            }
            if (mPendingGeoCallback != null) {
                try {
                    mPendingGeoCallback.invoke(mPendingGeoOrigin, granted, false);
                } catch (Throwable t) {
                    Log.w(TAG, "Failed to invoke pending geolocation callback", t);
                }
                mPendingGeoCallback = null;
                mPendingGeoOrigin = null;
            }
        }
    }

    @Override
    public void onDestroy() {
        if (isDownloadingApk) {
            cancelApkDownload();
        }
        if (downloadManagerReceiver != null) {
            try {
                unregisterReceiver(downloadManagerReceiver);
            } catch (Throwable ignored) {
                // Handled receiver unregister on destroy
            }
            downloadManagerReceiver = null;
        }
        super.onDestroy();
    }
}
