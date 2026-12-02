package com.siraj.app;

import android.content.Context;
import android.util.Log;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LauncherAlias")
public class LauncherAliasPlugin extends Plugin {
    private static final String TAG = "LauncherAliasPlugin";

    public static final String[] ALIAS_NAMES = SirajIconHelper.STANDARD_ALIASES;

    public static final String[] ALIAS_KEYS = {
        "royal-mihrab",
        "kaaba-orbit",
        "haramain-crest",
        "mamluk-star",
        "siraj-star"
    };

    @PluginMethod
    public void setLauncherIcon(PluginCall call) {
        try {
            Context context = getContext();
            if (context == null) {
                call.reject("Context is null");
                return;
            }

            int targetIndex = 0;
            if (call.hasOption("edition")) {
                targetIndex = call.getInt("edition", 0);
            } else if (call.hasOption("alias")) {
                String alias = call.getString("alias", "royal-mihrab").toLowerCase().trim();
                for (int i = 0; i < ALIAS_KEYS.length; i++) {
                    if (alias.contains(ALIAS_KEYS[i]) || alias.contains(String.valueOf(i))) {
                        targetIndex = i;
                        break;
                    }
                }
            }

            final int safeIndex = SirajIconHelper.clampEdition(targetIndex);
            boolean themed = call.hasOption("themed")
                ? Boolean.TRUE.equals(call.getBoolean("themed", false))
                : SirajIconHelper.isThemedIconsEnabled(context);

            String activeAlias = SirajIconHelper.applyLauncherIcon(context, safeIndex, themed);

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("activeAlias", activeAlias);
            ret.put("edition", safeIndex);
            ret.put("themed", themed);
            call.resolve(ret);
        } catch (Throwable t) {
            Log.e(TAG, "Failed to switch launcher icon alias", t);
            call.reject("Failed to switch launcher icon: " + t.getMessage());
        }
    }

    @PluginMethod
    public void getActiveLauncherIcon(PluginCall call) {
        try {
            Context context = getContext();
            if (context == null) {
                call.reject("Context is null");
                return;
            }

            int current = SirajIconHelper.getPersistedEdition(context);
            boolean themed = SirajIconHelper.isThemedIconsEnabled(context);
            String activeAlias = themed
                ? SirajIconHelper.THEMED_ALIASES[current]
                : SirajIconHelper.STANDARD_ALIASES[current];

            JSObject ret = new JSObject();
            ret.put("activeAlias", activeAlias);
            ret.put("aliasKey", ALIAS_KEYS[current]);
            ret.put("edition", current);
            ret.put("themed", themed);
            call.resolve(ret);
        } catch (Throwable t) {
            call.reject("Failed to get active launcher icon: " + t.getMessage());
        }
    }

    @PluginMethod
    public void setThemedIconsEnabled(PluginCall call) {
        try {
            Context context = getContext();
            if (context == null) {
                call.reject("Context is null");
                return;
            }
            boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
            int current = SirajIconHelper.getPersistedEdition(context);
            String activeAlias = SirajIconHelper.applyLauncherIcon(context, current, enabled);

            JSObject ret = new JSObject();
            ret.put("success", true);
            ret.put("enabled", enabled);
            ret.put("activeAlias", activeAlias);
            ret.put("edition", current);
            call.resolve(ret);
        } catch (Throwable t) {
            Log.e(TAG, "Failed to toggle themed icons", t);
            call.reject("Failed to toggle themed icons: " + t.getMessage());
        }
    }

    @PluginMethod
    public void getThemedIconsEnabled(PluginCall call) {
        try {
            Context context = getContext();
            if (context == null) {
                call.reject("Context is null");
                return;
            }
            JSObject ret = new JSObject();
            ret.put("enabled", SirajIconHelper.isThemedIconsEnabled(context));
            call.resolve(ret);
        } catch (Throwable t) {
            call.reject("Failed to read themed icons preference: " + t.getMessage());
        }
    }

    @PluginMethod
    public void getPropagationStatus(PluginCall call) {
        try {
            Context context = getContext();
            if (context == null) {
                call.reject("Context is null");
                return;
            }
            int edition = SirajIconHelper.getPersistedEdition(context);
            boolean themed = SirajIconHelper.isThemedIconsEnabled(context);
            String liveAlias = SirajIconHelper.queryActiveLauncherAlias(context);
            int shortcutEdition = SirajIconHelper.getActiveShortcutEdition(context);
            int shortcutCount = SirajIconHelper.getActiveShortcutCount(context);
            int widgetEdition = com.siraj.app.widgets.WidgetPrefs.INSTANCE.getLogoEdition(context);

            String notifSmallIcon = context.getResources().getResourceEntryName(
                SirajIconHelper.getNotificationSmallIconRes(context)
            );
            String notifLargeIconRes = context.getResources().getResourceEntryName(
                SirajIconHelper.getNotificationForegroundRes(context)
            );
            String qsTileIcon = context.getResources().getResourceEntryName(
                SirajIconHelper.getQsTileIconRes(context)
            );
            String widgetSealIcon = context.getResources().getResourceEntryName(
                SirajIconHelper.getWidgetSealIconRes(context)
            );

            JSObject ret = new JSObject();
            ret.put("edition", edition);
            ret.put("themed", themed);
            ret.put("activeAlias", liveAlias);
            ret.put("shortcutEdition", shortcutEdition);
            ret.put("shortcutCount", shortcutCount);
            ret.put("notifSmallIcon", notifSmallIcon);
            ret.put("notifLargeIconRes", notifLargeIconRes);
            ret.put("qsTileIcon", qsTileIcon);
            ret.put("widgetSealIcon", widgetSealIcon);
            ret.put("widgetEdition", widgetEdition);
            call.resolve(ret);
        } catch (Throwable t) {
            call.reject("Failed to query icon propagation status: " + t.getMessage());
        }
    }
}
