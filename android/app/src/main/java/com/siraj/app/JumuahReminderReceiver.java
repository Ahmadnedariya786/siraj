package com.siraj.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.os.Build;
import android.util.Log;

import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;

/**
 * Receives weekly Friday Sunnah reminder alarms (ID 5101 Surah Al-Kahf morning,
 * ID 5201 Friday After-Asr 80x Durood Shareef), verifies native completion state
 * so already-ticked Fridays stay silent, and rolls the alarm to next Friday.
 */
public class JumuahReminderReceiver extends BroadcastReceiver {

    private static final String TAG = "JumuahReminderReceiver";
    private static final String CHANNEL_ID = "siraj_reminders_v3";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;

        String kind = intent.getStringExtra(JumuahReminderScheduler.EXTRA_KIND);
        if (kind == null) {
            kind = JumuahReminderScheduler.KIND_KAHF;
        }
        boolean isKahf = JumuahReminderScheduler.KIND_KAHF.equals(kind);
        long triggerMs = intent.getLongExtra(
                JumuahReminderScheduler.EXTRA_TRIGGER_MS,
                System.currentTimeMillis()
        );
        String targetFridayYmd = intent.getStringExtra(JumuahReminderScheduler.EXTRA_TARGET_FRIDAY);
        if (targetFridayYmd == null || targetFridayYmd.isEmpty()) {
            targetFridayYmd = JumuahReminderScheduler.formatEpochYmd(System.currentTimeMillis());
        }

        SharedPreferences prefs = context.getSharedPreferences(
                JumuahReminderScheduler.PREFS_NAME,
                Context.MODE_PRIVATE
        );

        boolean enabled = prefs.getBoolean("enabled", false);
        if (!enabled) {
            JumuahReminderScheduler.cancelAll(context);
            return;
        }

        String completedFriday = prefs.getString("friday_date", "");
        boolean alreadyDone = completedFriday != null
                && completedFriday.equals(targetFridayYmd)
                && (isKahf
                    ? prefs.getBoolean("kahf_done", false)
                    : prefs.getBoolean("durood_done", false));

        if (!alreadyDone) {
            postNotification(context, prefs, isKahf);
        } else {
            Log.d(TAG, "Skipping Jumu'ah reminder (" + kind + ") — already completed for " + targetFridayYmd);
        }

        JumuahReminderScheduler.armNextFridayAfterFire(context, kind, triggerMs);
    }

    private void postNotification(Context context, SharedPreferences prefs, boolean isKahf) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                if (ActivityCompat.checkSelfPermission(
                        context,
                        Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED) {
                    return;
                }
            }

            NotificationManager nm =
                    (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel existing = nm.getNotificationChannel(CHANNEL_ID);
                if (existing == null) {
                    NotificationChannel channel = new NotificationChannel(
                            CHANNEL_ID,
                            "Siraj Reminders",
                            NotificationManager.IMPORTANCE_HIGH
                    );
                    channel.setDescription("Reminders and daily Islamic guidance");
                    channel.enableLights(true);
                    channel.enableVibration(true);
                    nm.createNotificationChannel(channel);
                }
            }

            String title = isKahf
                    ? prefs.getString(
                            JumuahReminderScheduler.KEY_KAHF_TITLE,
                            "Jumu'ah Mubarak · Surah Al-Kahf"
                    )
                    : prefs.getString(
                            JumuahReminderScheduler.KEY_DUROOD_TITLE,
                            "Friday After-Asr · 80x Durood Shareef"
                    );
            String body = isKahf
                    ? prefs.getString(
                            JumuahReminderScheduler.KEY_KAHF_BODY,
                            "Recite or listen to Surah Al-Kahf today for light from one Friday to the next."
                    )
                    : prefs.getString(
                            JumuahReminderScheduler.KEY_DUROOD_BODY,
                            "Special Asr-to-Maghrib window on Jumu'ah — tap to open your 80x Tasbeeh."
                    );
            String subtext = prefs.getString(JumuahReminderScheduler.KEY_SUBTEXT, "Siraj Jumu'ah");

            String route = isKahf
                    ? "/quran/18"
                    : "/tasbih?dhikr=salawat&goal=80&source=jumuah";
            int notifId = isKahf
                    ? JumuahReminderScheduler.KAHF_ALARM_ID
                    : JumuahReminderScheduler.DUROOD_ALARM_ID;

            Intent openIntent = new Intent(context, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            openIntent.putExtra("siraj_target_route", route);

            PendingIntent contentIntent = PendingIntent.getActivity(
                    context,
                    notifId,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );

            int smallIcon = SirajIconHelper.getNotificationSmallIconRes(context);
            Bitmap largeIcon = SirajIconHelper.getNotificationLargeIconBitmap(context);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(smallIcon)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setSubText(subtext)
                    .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                    .setAutoCancel(true)
                    .setColor(0xFFD4AF37)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(contentIntent);

            if (largeIcon != null) {
                builder.setLargeIcon(largeIcon);
            }

            Notification notification = builder.build();
            nm.notify(notifId, notification);
        } catch (Throwable t) {
            Log.e(TAG, "Failed to post Jumu'ah notification", t);
        }
    }
}
