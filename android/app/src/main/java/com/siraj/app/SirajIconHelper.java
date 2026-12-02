package com.siraj.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.content.pm.ShortcutInfo;
import android.content.pm.ShortcutManager;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.Icon;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.service.quicksettings.TileService;
import android.util.Log;
import androidx.core.content.ContextCompat;
import com.siraj.app.widgets.WidgetPrefs;
import com.siraj.app.widgets.WidgetRefreshWorker;
import java.util.Arrays;
import java.util.List;

/**
 * Single native coordinator for Siraj's 5 logo editions across:
 *  - Standard Adaptive Launcher Aliases (jewel + gold)
 *  - Android 13+ Monochrome Themed Launcher Aliases (<monochrome> enabled)
 *  - 48dp Dynamic App Shortcuts (Qibla, Tasbeeh, Today's Prayers)
 *  - 24dp Notification Small Icons (ic_stat_siraj_ed0..4) & Large Foreground Icons
 *  - 24dp Quick Settings Tile Icons (ic_qs_siraj_ed0..4)
 *  - 16dp Home Screen Widget Wordmark Seals (ic_widget_seal_ed0..4)
 */
public final class SirajIconHelper {
    private static final String TAG = "SirajIconHelper";
    public static final String PREFS_NAME = "noor_connect_prefs";
    public static final String KEY_LOGO_EDITION = "selected_logo_edition";
    public static final String KEY_THEMED_ICONS = "follow_system_themed_icons";
    private static final String SHORTCUT_EXTRA_EDITION = "siraj_logo_edition";

    public static final String[] STANDARD_ALIASES = {
        "com.siraj.app.LauncherAliasRoyalMihrab",
        "com.siraj.app.LauncherAliasKaabaOrbit",
        "com.siraj.app.LauncherAliasHaramainCrest",
        "com.siraj.app.LauncherAliasMamlukStar",
        "com.siraj.app.LauncherAliasSirajStar"
    };

    public static final String[] THEMED_ALIASES = {
        "com.siraj.app.LauncherAliasRoyalMihrabThemed",
        "com.siraj.app.LauncherAliasKaabaOrbitThemed",
        "com.siraj.app.LauncherAliasHaramainCrestThemed",
        "com.siraj.app.LauncherAliasMamlukStarThemed",
        "com.siraj.app.LauncherAliasSirajStarThemed"
    };

    private static final int[] BACKGROUND_ICON_RES = {
        R.drawable.ic_launcher_logo_1_background,
        R.drawable.ic_launcher_logo_2_background,
        R.drawable.ic_launcher_logo_3_background,
        R.drawable.ic_launcher_logo_4_background,
        R.drawable.ic_launcher_logo_5_background
    };

    private static final int[] FOREGROUND_ICON_RES = {
        R.drawable.ic_launcher_logo_1_foreground,
        R.drawable.ic_launcher_logo_2_foreground,
        R.drawable.ic_launcher_logo_3_foreground,
        R.drawable.ic_launcher_logo_4_foreground,
        R.drawable.ic_launcher_logo_5_foreground
    };

    private static final int[] STAT_ICON_RES = {
        R.drawable.ic_stat_siraj_ed0,
        R.drawable.ic_stat_siraj_ed1,
        R.drawable.ic_stat_siraj_ed2,
        R.drawable.ic_stat_siraj_ed3,
        R.drawable.ic_stat_siraj_ed4
    };

    private static final int[] QS_ICON_RES = {
        R.drawable.ic_qs_siraj_ed0,
        R.drawable.ic_qs_siraj_ed1,
        R.drawable.ic_qs_siraj_ed2,
        R.drawable.ic_qs_siraj_ed3,
        R.drawable.ic_qs_siraj_ed4
    };

    private static final int[] SHORTCUT_ICON_RES = {
        R.drawable.ic_shortcut_siraj_ed0,
        R.drawable.ic_shortcut_siraj_ed1,
        R.drawable.ic_shortcut_siraj_ed2,
        R.drawable.ic_shortcut_siraj_ed3,
        R.drawable.ic_shortcut_siraj_ed4
    };

    private static final int[] WIDGET_SEAL_RES = {
        R.drawable.ic_widget_seal_ed0,
        R.drawable.ic_widget_seal_ed1,
        R.drawable.ic_widget_seal_ed2,
        R.drawable.ic_widget_seal_ed3,
        R.drawable.ic_widget_seal_ed4
    };

    private static final int[] ACCENT_BORDER_COLORS = {
        0xFFF7DF7A,
        0xFFF6D96B,
        0xFFFCE892,
        0xFFF8DD70,
        0xFFFBE786
    };

    private SirajIconHelper() {}

    public static int clampEdition(int edition) {
        return (edition >= 0 && edition < STANDARD_ALIASES.length) ? edition : 0;
    }

    public static int getPersistedEdition(Context context) {
        if (context == null) return 0;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return clampEdition(prefs.getInt(KEY_LOGO_EDITION, 0));
    }

    public static boolean isThemedIconsEnabled(Context context) {
        if (context == null) return false;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_THEMED_ICONS, false);
    }

    public static synchronized String applyLauncherIcon(Context context, int editionIndex, boolean themedEnabled) {
        int safeIndex = clampEdition(editionIndex);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putInt(KEY_LOGO_EDITION, safeIndex)
            .putBoolean(KEY_THEMED_ICONS, themedEnabled)
            .apply();

        String desiredAlias = themedEnabled ? THEMED_ALIASES[safeIndex] : STANDARD_ALIASES[safeIndex];
        PackageManager pm = context.getPackageManager();
        String pkg = context.getPackageName();

        // Enable target first so launcher always retains a valid MAIN/LAUNCHER component
        ComponentName targetCn = new ComponentName(pkg, desiredAlias);
        int targetState = pm.getComponentEnabledSetting(targetCn);
        boolean targetAlreadyActive =
            targetState == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
            (targetState == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && desiredAlias.equals(STANDARD_ALIASES[0]));

        if (!targetAlreadyActive) {
            pm.setComponentEnabledSetting(targetCn, PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
        }

        // Disable only aliases that are actually active (skip manifest-disabled DEFAULT components)
        for (int i = 0; i < STANDARD_ALIASES.length; i++) {
            String std = STANDARD_ALIASES[i];
            if (!std.equals(desiredAlias)) {
                ComponentName cn = new ComponentName(pkg, std);
                int state = pm.getComponentEnabledSetting(cn);
                if (state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED ||
                    (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && std.equals(STANDARD_ALIASES[0]))) {
                    pm.setComponentEnabledSetting(cn, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                }
            }
            String thm = THEMED_ALIASES[i];
            if (!thm.equals(desiredAlias)) {
                ComponentName cn = new ComponentName(pkg, thm);
                if (pm.getComponentEnabledSetting(cn) == PackageManager.COMPONENT_ENABLED_STATE_ENABLED) {
                    pm.setComponentEnabledSetting(cn, PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                }
            }
        }

        WidgetPrefs.INSTANCE.saveLogoEdition(context, safeIndex);
        syncAppShortcuts(context, safeIndex, desiredAlias);
        requestQuickSettingsTileSync(context);
        try {
            final Context appCtx = context.getApplicationContext() != null ? context.getApplicationContext() : context;
            new Handler(Looper.getMainLooper()).post(() -> WidgetRefreshWorker.refreshAllWidgetsNow(appCtx));
        } catch (Throwable ignored) {
            // Non-fatal outside main thread
        }
        Log.i(TAG, "Applied launcher icon alias=" + desiredAlias + " (edition=" + safeIndex + ", themed=" + themedEnabled + ")");
        return desiredAlias;
    }

    public static void applyPersistedLauncherIcon(Context context) {
        if (context == null) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            int target = prefs.getInt(KEY_LOGO_EDITION, 0);
            boolean themed = prefs.getBoolean(KEY_THEMED_ICONS, false);
            applyLauncherIcon(context, clampEdition(target), themed);
        } catch (Throwable t) {
            Log.w(TAG, "Failed to apply persisted launcher icon", t);
        }
    }

    public static void setThemedIconsEnabled(Context context, boolean enabled) {
        if (context == null) return;
        int edition = getPersistedEdition(context);
        applyLauncherIcon(context, edition, enabled);
    }

    public static int getNotificationSmallIconRes(Context context) {
        int edition = getPersistedEdition(context);
        return STAT_ICON_RES[edition];
    }

    public static int getNotificationForegroundRes(Context context) {
        int edition = getPersistedEdition(context);
        return FOREGROUND_ICON_RES[edition];
    }

    public static Bitmap getNotificationLargeIconBitmap(Context context) {
        if (context == null) return null;
        int edition = getPersistedEdition(context);
        int size = 192;
        Bitmap bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bmp);
        try {
            Path clip = new Path();
            clip.addCircle(size / 2f, size / 2f, size / 2f, Path.Direction.CW);
            canvas.save();
            canvas.clipPath(clip);

            Drawable bg = ContextCompat.getDrawable(context, BACKGROUND_ICON_RES[edition]);
            if (bg != null) {
                bg.setBounds(0, 0, size, size);
                bg.draw(canvas);
            }
            Drawable fg = ContextCompat.getDrawable(context, FOREGROUND_ICON_RES[edition]);
            if (fg != null) {
                // Scale slightly inside circle so full 108dp foreground safe zone is crisp
                int pad = -Math.round(size * 0.14f);
                fg.setBounds(pad, pad, size - pad, size - pad);
                fg.draw(canvas);
            }
            canvas.restore();

            Paint rim = new Paint(Paint.ANTI_ALIAS_FLAG);
            rim.setStyle(Paint.Style.STROKE);
            rim.setStrokeWidth(4f);
            rim.setColor(ACCENT_BORDER_COLORS[edition]);
            rim.setAlpha(180);
            canvas.drawCircle(size / 2f, size / 2f, size / 2f - 2f, rim);
        } catch (Throwable t) {
            Log.w(TAG, "Failed to render large notification icon", t);
        }
        return bmp;
    }

    public static int getQsTileIconRes(Context context) {
        int edition = getPersistedEdition(context);
        return QS_ICON_RES[edition];
    }

    public static int getShortcutIconRes(Context context) {
        int edition = getPersistedEdition(context);
        return SHORTCUT_ICON_RES[edition];
    }

    public static int getWidgetSealIconRes(Context context) {
        int edition = getPersistedEdition(context);
        return WIDGET_SEAL_RES[edition];
    }

    public static String queryActiveLauncherAlias(Context context) {
        if (context == null) return STANDARD_ALIASES[0];
        try {
            Intent intent = new Intent(Intent.ACTION_MAIN);
            intent.addCategory(Intent.CATEGORY_LAUNCHER);
            intent.setPackage(context.getPackageName());
            List<ResolveInfo> resolved = context.getPackageManager().queryIntentActivities(intent, 0);
            if (resolved != null && !resolved.isEmpty() && resolved.get(0).activityInfo != null) {
                return resolved.get(0).activityInfo.name;
            }
        } catch (Throwable t) {
            Log.w(TAG, "Failed querying active launcher alias", t);
        }
        int ed = getPersistedEdition(context);
        return isThemedIconsEnabled(context) ? THEMED_ALIASES[ed] : STANDARD_ALIASES[ed];
    }

    public static void syncAppShortcuts(Context context, int editionIndex, String desiredAlias) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return;
        try {
            ShortcutManager sm = context.getSystemService(ShortcutManager.class);
            if (sm == null) return;
            int safeIndex = clampEdition(editionIndex);
            int iconRes = SHORTCUT_ICON_RES[safeIndex];
            ComponentName activityCn = new ComponentName(
                context.getPackageName(),
                desiredAlias != null && !desiredAlias.isEmpty() ? desiredAlias : queryActiveLauncherAlias(context)
            );
            PersistableBundle extras = new PersistableBundle();
            extras.putInt(SHORTCUT_EXTRA_EDITION, safeIndex);

            ShortcutInfo qibla = new ShortcutInfo.Builder(context, "shortcut_qibla")
                .setActivity(activityCn)
                .setShortLabel(context.getString(R.string.shortcut_qibla_short))
                .setLongLabel(context.getString(R.string.shortcut_qibla_long))
                .setIcon(Icon.createWithResource(context, iconRes))
                .setExtras(extras)
                .setRank(0)
                .setIntent(new Intent(Intent.ACTION_VIEW, Uri.parse("siraj://app/qibla"), context, MainActivity.class)
                    .putExtra("siraj_target_route", "/qibla"))
                .build();

            ShortcutInfo tasbeeh = new ShortcutInfo.Builder(context, "shortcut_tasbeeh")
                .setActivity(activityCn)
                .setShortLabel(context.getString(R.string.shortcut_tasbeeh_short))
                .setLongLabel(context.getString(R.string.shortcut_tasbeeh_long))
                .setIcon(Icon.createWithResource(context, iconRes))
                .setExtras(extras)
                .setRank(1)
                .setIntent(new Intent(Intent.ACTION_VIEW, Uri.parse("siraj://app/tasbeeh"), context, MainActivity.class)
                    .putExtra("siraj_target_route", "/tasbeeh"))
                .build();

            ShortcutInfo prayers = new ShortcutInfo.Builder(context, "shortcut_prayers")
                .setActivity(activityCn)
                .setShortLabel(context.getString(R.string.shortcut_prayers_short))
                .setLongLabel(context.getString(R.string.shortcut_prayers_long))
                .setIcon(Icon.createWithResource(context, iconRes))
                .setExtras(extras)
                .setRank(2)
                .setIntent(new Intent(Intent.ACTION_VIEW, Uri.parse("siraj://app/dashboard"), context, MainActivity.class)
                    .putExtra("siraj_target_route", "/"))
                .build();

            sm.setDynamicShortcuts(Arrays.asList(qibla, tasbeeh, prayers));
        } catch (Throwable t) {
            Log.w(TAG, "Failed to sync dynamic app shortcuts", t);
        }
    }

    public static int getActiveShortcutEdition(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) {
            return getPersistedEdition(context);
        }
        try {
            ShortcutManager sm = context.getSystemService(ShortcutManager.class);
            if (sm != null) {
                List<ShortcutInfo> list = sm.getDynamicShortcuts();
                if (list != null && !list.isEmpty()) {
                    int minEd = Integer.MAX_VALUE;
                    int expectedCount = 0;
                    for (ShortcutInfo info : list) {
                        PersistableBundle b = info.getExtras();
                        if (b != null && b.containsKey(SHORTCUT_EXTRA_EDITION)) {
                            int ed = b.getInt(SHORTCUT_EXTRA_EDITION, -1);
                            if (expectedCount == 0) minEd = ed;
                            else if (ed != minEd) return -1;
                            expectedCount++;
                        }
                    }
                    if (expectedCount == 3) return minEd;
                }
            }
        } catch (Throwable ignored) {}
        return -1;
    }

    public static int getActiveShortcutCount(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N_MR1) return 3;
        try {
            ShortcutManager sm = context.getSystemService(ShortcutManager.class);
            if (sm != null && sm.getDynamicShortcuts() != null) {
                return sm.getDynamicShortcuts().size();
            }
        } catch (Throwable ignored) {}
        return 0;
    }

    public static void requestQuickSettingsTileSync(Context context) {
        if (context == null) return;
        try {
            TileService.requestListeningState(context, new ComponentName(context, SirajTileService.class));
        } catch (Throwable ignored) {
            // Non-fatal on older launchers or background restrictions
        }
    }
}
