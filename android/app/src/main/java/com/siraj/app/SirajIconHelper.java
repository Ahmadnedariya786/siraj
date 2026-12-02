package com.siraj.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.service.quicksettings.TileService;
import android.util.Log;

/**
 * Single native coordinator for Siraj's 5 logo editions across:
 *  - Standard Adaptive Launcher Aliases (jewel + gold)
 *  - Android 13+ Monochrome Themed Launcher Aliases (<monochrome> enabled)
 *  - 24dp Notification Small Icons (ic_stat_siraj_ed0..4)
 *  - 24dp Quick Settings Tile Icons (ic_qs_siraj_ed0..4)
 */
public final class SirajIconHelper {
    private static final String TAG = "SirajIconHelper";
    public static final String PREFS_NAME = "noor_connect_prefs";
    public static final String KEY_LOGO_EDITION = "selected_logo_edition";
    public static final String KEY_THEMED_ICONS = "follow_system_themed_icons";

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

        requestQuickSettingsTileSync(context);
        Log.i(TAG, "Applied launcher icon alias=" + desiredAlias + " (edition=" + safeIndex + ", themed=" + themedEnabled + ")");
        return desiredAlias;
    }

    public static void applyPersistedLauncherIcon(Context context) {
        if (context == null) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            int target = prefs.getInt(KEY_LOGO_EDITION, -1);
            boolean themed = prefs.getBoolean(KEY_THEMED_ICONS, false);
            if (target < 0 && !themed) return;
            applyLauncherIcon(context, Math.max(0, target), themed);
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

    public static int getQsTileIconRes(Context context) {
        int edition = getPersistedEdition(context);
        return QS_ICON_RES[edition];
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
