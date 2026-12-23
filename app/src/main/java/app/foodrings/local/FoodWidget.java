package app.foodrings.local;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.util.SizeF;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The provider only reads a locally cached summary. Album images, individual meals and
 * network calls are deliberately outside this process path, including at midnight.
 */
public final class FoodWidget extends AppWidgetProvider {
    // One bitmap per host update, with space for the rest of the RemoteViews parcel.
    private static final int NORMAL_PIXELS = 150000;
    private static final int SMALL_PIXELS = 48000;
    private static final AtomicInteger generation = new AtomicInteger();
    private static final String RESET = "app.foodrings.local.ROLLOVER";
    private static final String DEFAULTS =
        "{\"style\":\"orbit\",\"theme\":\"dark\",\"transparency\":30," +
        "\"remaining\":false,\"shortcut\":\"ask\",\"privacy\":false,\"square\":false," +
        "\"metrics\":[\"protein\",\"carbs\",\"fat\"],\"colors\":[\"#94f5c5\",\"#d2b9ff\",\"#ffbe85\"]}";

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("fr", Context.MODE_PRIVATE);
    }

    private static String key(int id) { return "widget." + Math.max(0, id); }

    private static int[] installed(Context c) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);
        return manager == null ? new int[0] :
            manager.getAppWidgetIds(new ComponentName(c, FoodWidget.class));
    }

    public static String ids(Context c) {
        JSONArray ids = new JSONArray();
        for (int id : installed(c)) ids.put(id);
        return ids.toString();
    }

    public static String config(Context c, int id) {
        SharedPreferences p = prefs(c);
        return p.getString(key(id), p.getString(key(0), DEFAULTS));
    }

    /** Widget zero holds defaults only. Each installed widget snapshots its own settings. */
    public static void configure(Context c, int id, String json) {
        if (json == null || json.length() > 8192 || id < 0) return;
        try {
            String normalized = new JSONObject(json).toString();
            prefs(c).edit().putString(key(id), normalized).apply();
            if (id > 0) {
                render(c, AppWidgetManager.getInstance(c), id);
                midnight(c);
            }
        } catch (JSONException ignored) {
            // A malformed edit must not replace a previously valid setting.
        }
    }

    /**
     * A matching cache entry says nothing about what the launcher displayed.
     * Republish even when the summary is unchanged. Only the newest delayed
     * pass in a burst runs, and it always reads the latest summary.
     */
    public static void publish(Context c, String summary) {
        if (summary == null || summary.length() > 10000) return;
        try {
            Context app = c.getApplicationContext();
            synchronized (JournalCleanup.LOCK) {
                SharedPreferences p = prefs(app);
                if (!summary.equals(p.getString("summary", ""))) {
                    p.edit().putString("summary", summary).apply();
                }
            }
            int token = generation.incrementAndGet();
            if (refresh(app) != 0) {
                new Handler(Looper.getMainLooper()).postDelayed(() -> {
                    if (token == generation.get()) refresh(app);
                }, 1250L);
            }
        } catch (RuntimeException ex) {
            // A host problem must not report a failed meal after the diary was saved.
            Log.w("FoodRings", "Widget update deferred.");
        }
    }

    /** Number of widgets handed to Android. -1 indicates at least one failure. */
    public static int refresh(Context c) {
        try {
            return deliver(c, AppWidgetManager.getInstance(c), installed(c));
        } catch (RuntimeException ex) {
            Log.w("FoodRings", "Could not enumerate installed widgets.");
            return -1;
        }
    }

    private static int deliver(Context c, AppWidgetManager manager, int[] ids) {
        if (ids == null || ids.length == 0) return 0;
        boolean success = true;
        for (int id : ids) {
            if (!render(c, manager, id)) success = false;
        }
        midnight(c);
        return success ? ids.length : -1;
    }

    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        deliver(c, manager, ids);
    }

    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager manager, int id, Bundle options) {
        render(c, manager, id, options);
    }

    @Override public void onDeleted(Context c, int[] ids) {
        SharedPreferences.Editor edit = prefs(c).edit();
        for (int id : ids) if (id > 0) edit.remove(key(id));
        edit.apply();
    }

    @Override public void onRestored(Context c, int[] oldIds, int[] newIds) {
        SharedPreferences.Editor edit = prefs(c).edit();
        for (int id : oldIds) edit.remove(key(id));
        for (int i = 0; i < Math.min(oldIds.length, newIds.length); i++) {
            edit.putString(key(newIds[i]), config(c, oldIds[i]));
        }
        edit.apply();
    }

    @Override public void onReceive(Context c, Intent i) {
        String action = i.getAction();
        if (RESET.equals(action) || Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action) || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action) || Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_CONFIGURATION_CHANGED.equals(action)) {
            refresh(c);
            return;
        }
        super.onReceive(c, i);
    }

    private static PendingIntent rollover(Context c) {
        return PendingIntent.getBroadcast(c, 0,
            new Intent(c, FoodWidget.class).setAction(RESET), PendingIntent.FLAG_IMMUTABLE);
    }

    private static void midnight(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        ZoneId zone = ZoneId.systemDefault();
        long nextDay = LocalDate.now(zone).plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli();
        // Inexact, non-wakeup. No exact-alarm permission and no waking a sleeping phone.
        try {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC, nextDay, rollover(c));
        } catch (RuntimeException ignored) {
            // Date-change broadcasts and normal app widget refreshes still clear stale data.
        }
    }

    @Override public void onDisabled(Context c) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (alarms != null) alarms.cancel(rollover(c));
    }

    private static PendingIntent launch(Context c, int id, String action) {
        return launch(c,id,action,"");
    }

    private static PendingIntent launch(Context c, int id, String action, String favouriteId) {
        Intent i = new Intent(c, MainActivity.class)
            .setAction(c.getPackageName() + ".widget." + action)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("widgetId", id)
            .putExtra("action", action);
        if ("configure".equals(action)) i.putExtra("configure", id);
        if ("quickFav".equals(action)) i.putExtra("favouriteId", favouriteId);
        return PendingIntent.getActivity(c, id, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static int size(Bundle options, String key, int min, int max, int fallback) {
        try {
            int n = options.getInt(key, 0);
            if (n > 0) return Math.max(min, Math.min(max, n));
        } catch (RuntimeException ignored) { }
        return fallback;
    }

    // Some hosts retain the previous member of a multi-size RemoteViews when the
    // content changes. Choose one size per update and redraw on resize/rotation.
    @SuppressWarnings("deprecation")
    private static int[] bounds(Bundle b, boolean landscape, int preferredHeight) {
        int w = size(b, landscape ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH :
                AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 150, 650, 318);
        int h = size(b, landscape ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT :
                AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 45, 350, preferredHeight);
        int[] result = {w, h};
        if (Build.VERSION.SDK_INT < 31) return result;
        try {
            ArrayList<?> sizes = b.getParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES);
            if (sizes == null) return result;
            double best = Double.POSITIVE_INFINITY;
            for (Object entry : sizes) {
                if (!(entry instanceof SizeF)) continue;
                SizeF s = (SizeF) entry;
                float width = s.getWidth(), height = s.getHeight();
                if (!(width >= 100 && width <= 1200 && height >= 30 && height <= 800)) continue;
                double d = Math.abs(width - w) / w + Math.abs(height - h) / h;
                if (d < best) {
                    result[0] = Math.max(150, Math.min(650, Math.round(width)));
                    result[1] = Math.max(45, Math.min(350, Math.round(height)));
                    best = d;
                }
            }
        } catch (RuntimeException ignored) { }
        return result;
    }

    private static boolean render(Context c, AppWidgetManager manager, int id) {
        return render(c, manager, id, null);
    }

    // Serialize launcher callbacks and WebView bridge updates. A late retry
    // must read the new summary instead of posting an old rendered bitmap.
    private static synchronized boolean render(Context c, AppWidgetManager manager, int id, Bundle options) {
        if (id <= 0 || manager == null) return false;
        try {
            SharedPreferences p = prefs(c);
            String config = config(c, id);
            if (!p.contains(key(id))) p.edit().putString(key(id), config).apply();
            WidgetArt art = new WidgetArt(c, p.getString("summary", "{}"), config, true);
            if (options == null) {
                try { options = manager.getAppWidgetOptions(id); }
                catch (RuntimeException ignored) { }
            }
            boolean landscape = c.getResources().getConfiguration().orientation ==
                    Configuration.ORIENTATION_LANDSCAPE;
            int[] dp = bounds(options == null ? Bundle.EMPTY : options, landscape, art.preferredHeight());
            for (int budget : new int[]{NORMAL_PIXELS, SMALL_PIXELS}) {
                try {
                    manager.updateAppWidget(id, layout(c, id, art, dp[0], dp[1], budget));
                    return true;
                } catch (RuntimeException rejected) {
                    // Shrink once before falling back to a bitmap-free summary.
                }
            }
            RemoteViews plain = new RemoteViews(c.getPackageName(), R.layout.food_widget_readout);
            plain.setTextViewText(R.id.fr_simple_title, art.heading());
            plain.setTextViewText(R.id.fr_simple_totals, art.shortText());
            plain.setContentDescription(R.id.fr_simple_totals, art.describe());
            plain.setOnClickPendingIntent(R.id.fr_simple_title, launch(c, id, "configure"));
            plain.setOnClickPendingIntent(R.id.fr_simple_totals, launch(c, id, "home"));
            // Keep Ask AI available even when the host rejects both bitmap sizes.
            boolean showAsk = "ask".equals(art.shortcut);
            plain.setViewVisibility(R.id.fr_simple_ask, showAsk ? View.VISIBLE : View.GONE);
            if (showAsk) {
                plain.setContentDescription(R.id.fr_simple_ask, art.quickDescription());
                plain.setOnClickPendingIntent(R.id.fr_simple_ask, launch(c, id, "ask"));
            }
            manager.updateAppWidget(id, plain);
            return true;
        } catch (RuntimeException failed) {
            Log.w("FoodRings", "Widget host declined this update.");
            return false;
        }
    }

    private static RemoteViews layout(Context c, int id, WidgetArt art, int w, int h, int budget) {
        RemoteViews views = new RemoteViews(c.getPackageName(), R.layout.food_widget);
        views.setImageViewBitmap(R.id.fr_widget_art, art.draw(w, h, budget));
        views.setContentDescription(R.id.fr_widget_art, art.describe());
        views.setOnClickPendingIntent(R.id.fr_widget_art, launch(c, id, "home"));
        views.setOnClickPendingIntent(R.id.fr_widget_config, launch(c, id, "configure"));
        // Launchers can reapply a layout. Remove any old shortcut hit areas.
        views.setViewVisibility(R.id.fr_widget_quick_top, View.GONE);
        views.setViewVisibility(R.id.fr_widget_quick_side, View.GONE);
        if (!art.shortcut.equals("none")) {
            int quick = art.sideShortcut() ? R.id.fr_widget_quick_side : R.id.fr_widget_quick_top;
            views.setViewVisibility(quick, View.VISIBLE);
            views.setContentDescription(quick, art.quickDescription());
            views.setOnClickPendingIntent(quick, launch(c, id, art.shortcut, art.favouriteId));
        }
        return views;
    }
}
