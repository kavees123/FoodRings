package app.foodrings.local;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.AtomicFile;
import android.util.Log;
import java.io.File;
import java.io.FileNotFoundException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONObject;

/** One diary lock for the activity, exports and independent background cleanup. */
public final class JournalCleanup extends BroadcastReceiver {
    static final Object LOCK = new Object();
    private static final String ALARM = "app.foodrings.local.CLEAN_DIARY";

    static void schedule(Context ctx) {
        try {
            AlarmManager alarms = ctx.getSystemService(AlarmManager.class);
            if (alarms == null) return;
            PendingIntent alarm = PendingIntent.getBroadcast(ctx, 0,
                    new Intent(ctx, JournalCleanup.class).setAction(ALARM),
                    PendingIntent.FLAG_IMMUTABLE);
            ZoneId zone = ZoneId.systemDefault();
            long next = LocalDate.now(zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
            // Inexact non-wakeup alarm. Recompute after each run to handle DST.
            alarms.setAndAllowWhileIdle(AlarmManager.RTC, next, alarm);
        } catch (RuntimeException ignored) {
            // Always apply the policy on access, even if Android restricts alarms.
        }
    }

    @Override public void onReceive(Context context, Intent intent) {
        Context ctx = context.getApplicationContext();
        schedule(ctx);
        PendingResult task = goAsync();
        new Thread(() -> {
            try {
                PrivacyLog.init(ctx); PrivacyLog.prune(); ChatDiary.messages(ctx);
                if ("!".equals(load(ctx))) Log.w("FoodRings", "Diary cleanup deferred.");
            } finally {
                task.finish();
            }
        }, "FoodRings-cleanup").start();
    }

    static boolean wipe(Context ctx){
        synchronized(LOCK){
            AtomicFile f=journal(ctx);f.delete();
            boolean ok=ctx.getSharedPreferences("fr",Context.MODE_PRIVATE).edit().remove("summary").commit();
            return ok&&!f.getBaseFile().exists()&&!new File(f.getBaseFile()+".bak").exists();
        }
    }
    private static AtomicFile journal(Context ctx) {
        return new AtomicFile(new File(ctx.getNoBackupFilesDir(), "journal.json"));
    }

    private static boolean fits(String raw) {
        return raw != null && raw.length() <= MainActivity.LIMIT
                && raw.getBytes(StandardCharsets.UTF_8).length <= MainActivity.LIMIT;
    }

    /** Previewing an import never touches the user's current diary. */
    static String prepare(String value) {
        try {
            if (!fits(value)) return "!";
            String result = JournalRetention.prepare(value, LocalDate.now());
            if (result == value || fits(result)) return result;
        } catch (Exception | StackOverflowError | OutOfMemoryError invalid) {
            // Reject invalid or oversized imports without replacing any data.
        }
        return "!";
    }

    private static void expireSummary(Context ctx, LocalDate today) {
        // A widget can be removed years before the next launch. Keep goals only.
        try {
            SharedPreferences prefs = ctx.getSharedPreferences("fr", Context.MODE_PRIVATE);
            JSONObject old = new JSONObject(prefs.getString("summary", "{}"));
            if (!old.has("date")) return;
            if (LocalDate.parse(old.getString("date")).isBefore(JournalRetention.firstDay(today))) {
                String clean = new JSONObject().put("goals", old.optJSONObject("goals")).toString();
                prefs.edit().putString("summary", clean).apply();
            }
        } catch (Exception ignored) {
            // A corrupt widget cache must never prevent diary cleanup.
        }
    }

    static String load(Context ctx) {
        synchronized (LOCK) {
            try {
                LocalDate today = LocalDate.now();
                Scans.expire(ctx, JournalRetention.firstDay(today));
                expireSummary(ctx, today);
                AtomicFile ledger = journal(ctx);
                String original = new String(ledger.readFully(), StandardCharsets.UTF_8);
                String clean = JournalRetention.prepare(original, today);
                if (!clean.equals(original) && (!fits(clean) || !MainActivity.write(ledger, clean)))
                    return "!";
                return clean;
            } catch (FileNotFoundException absent) {
                return journal(ctx).getBaseFile().exists() ? "!" : "";
            } catch (Exception | StackOverflowError | OutOfMemoryError failure) {
                // A damaged diary must not be silently treated as an empty diary.
                return "!";
            }
        }
    }

    static boolean save(Context ctx, String value) {
        synchronized (LOCK) {
            String clean = prepare(value);
            return !"!".equals(clean) && MainActivity.write(journal(ctx), clean);
        }
    }
}
