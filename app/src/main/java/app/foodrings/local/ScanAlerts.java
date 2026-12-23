package app.foodrings.local;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.widget.Toast;

/** Notifications carry a route only. The activity reads the scan from private storage. */
public final class ScanAlerts {
    public static final int PROGRESS_ID = 3101;
    private static final int RESULT_ID = 3102;
    private static final String RUNNING = "scan_progress";
    private static final String RESULTS = "scan_results";

    private ScanAlerts() {}

    private static NotificationManager channels(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return null;
        // Preserve sound, vibration, lock-screen and importance choices made in Settings.
        if (manager.getNotificationChannel(RUNNING) == null) {
            NotificationChannel running = new NotificationChannel(
                    RUNNING, "Scans in progress", NotificationManager.IMPORTANCE_LOW);
            running.setDescription("Silent progress while a scan runs.");
            running.setSound(null, null);
            running.enableVibration(false);
            running.enableLights(false);
            running.setShowBadge(false);
            manager.createNotificationChannel(running);
        }
        if (manager.getNotificationChannel(RESULTS) == null) {
            NotificationChannel done = new NotificationChannel(
                    RESULTS, "Scan results", NotificationManager.IMPORTANCE_DEFAULT);
            done.setDescription("Let me know when a scan is ready or needs attention.");
            manager.createNotificationChannel(done);
        }
        return manager;
    }

    private static boolean allowed(Context c, NotificationManager manager) {
        return manager != null && (Build.VERSION.SDK_INT < 33 ||
                c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) ==
                        PackageManager.PERMISSION_GRANTED) && manager.areNotificationsEnabled();
    }

    private static boolean visible(NotificationManager manager, String id) {
        NotificationChannel channel = manager.getNotificationChannel(id);
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /** Completion alerts are independent of the user's progress channel preference. */
    public static boolean enabled(Context c) {
        try {
            NotificationManager manager = channels(c);
            return allowed(c, manager) && visible(manager, RESULTS);
        } catch (RuntimeException unavailable) {
            return false;
        }
    }

    private static Notification.Builder base(Context c, String channel) {
        Intent target = new Intent(c, MainActivity.class)
                .setAction(c.getPackageName() + ".scanResult")
                .putExtra("action", "scanResult")
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent open = PendingIntent.getActivity(c, RESULT_ID, target,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification redacted = new Notification.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_scan_alert)
                .setContentTitle("FoodRings")
                .setContentText("Open the app for details.")
                .setContentIntent(open)
                .build();
        return new Notification.Builder(c, channel)
                .setSmallIcon(R.drawable.ic_scan_alert)
                .setColor(0xff14694d)
                .setContentIntent(open)
                .setVisibility(Notification.VISIBILITY_PRIVATE)
                .setPublicVersion(redacted);
    }

    /** startForeground needs a notification even when POST_NOTIFICATIONS is denied. */
    public static Notification progress(Context c) {
        channels(c);
        Notification.Builder builder = base(c, RUNNING)
                .setCategory(Notification.CATEGORY_PROGRESS)
                .setContentTitle("Scan in progress")
                .setContentText("You can turn off the screen while the scan runs.")
                .setProgress(0, 0, true)
                .setShowWhen(false)
                .setOnlyAlertOnce(true)
                .setOngoing(true);
        if (Build.VERSION.SDK_INT >= 31) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        }
        return builder.build();
    }

    /** Use a fixed set of messages. Never include raw recognition results or error text. */
    public static void finished(Context c, String outcome) {
        try {
            NotificationManager manager = channels(c);
            if (!allowed(c, manager) || !visible(manager, RESULTS)) return;
            String title;
            String detail;
            switch (outcome == null ? "" : outcome) {
                case "found":
                    title = "Possible match ready";
                    detail = "Tap to check the result before saving.";
                    break;
                case "partial":
                    title = "Partial match";
                    detail = "Tap to review and add any missing items.";
                    break;
                case "suggestions":
                    title = "Suggestions ready";
                    detail = "Tap to choose the closest match.";
                    break;
                case "none":
                    title = "No clear match";
                    detail = "Tap to search by name or try again.";
                    break;
                case "timeout":
                    title = "Scan timed out";
                    detail = "Tap to try again or search by name.";
                    break;
                case "error":
                default:
                    title = "Scan could not finish";
                    detail = "Tap to review your options.";
                    break;
            }
            manager.notify(RESULT_ID, base(c, RESULTS)
                    .setContentTitle(title)
                    .setContentText(detail)
                    .setAutoCancel(true)
                    .build());
        } catch (RuntimeException unavailable) {
            // Permission can change during a scan. The result is still available in the app.
        }
    }

    /** Only the service owns the ongoing notification and its lifecycle. */
    public static void clear(Context c) {
        try {
            NotificationManager manager = c.getSystemService(NotificationManager.class);
            if (manager != null) manager.cancel(RESULT_ID);
        } catch (RuntimeException ignored) { }
    }

    private static boolean launch(Activity activity, Intent intent) {
        try {
            activity.startActivity(intent);
            return true;
        } catch (RuntimeException unsupported) {
            return false;
        }
    }

    public static void openSettings(Activity activity) {
        String pkg = activity.getPackageName();
        try {
            NotificationManager manager = channels(activity);
            if (allowed(activity, manager)) {
                String blocked = !visible(manager, RESULTS) ? RESULTS :
                        (!visible(manager, RUNNING) ? RUNNING : null);
                if (blocked != null && launch(activity, new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, pkg)
                        .putExtra(Settings.EXTRA_CHANNEL_ID, blocked))) return;
            }
        } catch (RuntimeException ignored) { }
        if (launch(activity, new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE, pkg))) return;
        if (launch(activity, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", pkg, null)))) return;
        Toast.makeText(activity, "Open Settings, then Apps, FoodRings and Notifications.",
                Toast.LENGTH_LONG).show();
    }
}
