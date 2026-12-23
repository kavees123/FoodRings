package app.foodrings.local;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.os.Build;
import java.util.HashSet;
import java.util.Set;

/** A fake notification manager handles every post locally. */
public final class AlertChecks {
    private static int count;
    private static void check(boolean success) {
        if (!success) throw new AssertionError("Check failed at " + (count + 1));
        count++;
    }

    private static void checkRoute(Notification n) {
        check(n.icon != 0);
        check(n.redacted != null && n.visibility == Notification.VISIBILITY_PRIVATE);
        check("FoodRings".equals(n.redacted.title));
        check((n.click.flags & PendingIntent.FLAG_IMMUTABLE) != 0);
        Intent i = n.click.intent;
        check(i.target == MainActivity.class && i.extras.size() == 1);
        check("scanResult".equals(i.extras.get("action")));
        check(i.flags == (Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP));
    }

    public static void main(String[] args) {
        for (int sdk : new int[]{28, 30, 31, 32, 33, 34, 35}) {
            Build.VERSION.SDK_INT = sdk;
            Activity c = new Activity();
            NotificationManager m = c.manager;
            Notification progress = ScanAlerts.progress(c);
            checkRoute(progress);
            check(progress.ongoing && progress.immediate == (sdk >= 31));
            check(m.channels.size() == 2);
            NotificationChannel running = m.channels.get(progress.channel);
            check(running.importance == NotificationManager.IMPORTANCE_LOW);
            check(running.silent && !running.vibrate && !running.badge && !running.lights);
            check(ScanAlerts.enabled(c) == (sdk < 33));
            ScanAlerts.finished(c, "found");
            check(m.alerts.size() == (sdk < 33 ? 1 : 0));
            if (sdk >= 33) {
                ScanAlerts.openSettings(c);
                check(c.settings.action.equals("app"));
            }
            c.permission = 0;
            m.notify(ScanAlerts.PROGRESS_ID, progress);
            Set<String> titles = new HashSet<>();
            for (String outcome : new String[]{"found", "partial", "suggestions", "none", "timeout", "error"}) {
                ScanAlerts.finished(c, outcome);
                Notification result = m.alerts.get(3102);
                check(m.alerts.size() == 2 && result.cancel && !result.ongoing);
                checkRoute(result);
                titles.add(result.title);
                if ("found".equals(outcome)) check(result.title.contains("Possible"));
            }
            check(titles.size() == 6);
            ScanAlerts.finished(c, "private details");
            Notification result = m.alerts.get(3102);
            check(!result.title.contains("private details") && !result.detail.contains("private details"));
            NotificationChannel done = m.channels.get(result.channel);
            check(done.importance == NotificationManager.IMPORTANCE_DEFAULT);
            ScanAlerts.clear(c);
            check(m.alerts.size() == 1 && m.alerts.containsKey(3101));
            running.importance = 0;
            check(ScanAlerts.enabled(c));
            done.importance = 0;
            check(!ScanAlerts.enabled(c));
            ScanAlerts.finished(c, "found");
            check(m.alerts.size() == 1);
            ScanAlerts.openSettings(c);
            check("channel".equals(c.settings.action) && done.id.equals(c.settings.extras.get("channelId")));
            m.enabled = false;
            check(!ScanAlerts.enabled(c));
            ScanAlerts.openSettings(c);
            check("app".equals(c.settings.action));
            c.reject = 1;
            ScanAlerts.openSettings(c);
            check("details".equals(c.settings.action));
            m.enabled = true;
            done.importance = 3;
            m.denyOnPost = true;
            ScanAlerts.finished(c, "suggestions");
            check(m.alerts.size() == 1);
        }
        System.out.println("Scan notification checks passed: " + count);
    }
}
