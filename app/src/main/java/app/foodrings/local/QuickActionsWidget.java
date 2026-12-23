package app.foodrings.local;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

/** Static shortcuts only. No diary access, periodic jobs or widget configuration. */
public final class QuickActionsWidget extends AppWidgetProvider {
    private static void bind(Context c, RemoteViews views, int button, String action) {
        Intent launch = new Intent(c, MainActivity.class)
                .setAction(c.getPackageName() + ".quick." + action)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
                .putExtra("action", action);
        views.setOnClickPendingIntent(button, PendingIntent.getActivity(c, button, launch,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    @Override public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        if (ids == null || ids.length == 0) return;
        RemoteViews bar = new RemoteViews(c.getPackageName(), R.layout.quick_actions);
        bind(c, bar, R.id.qa_ask, "ask");
        bind(c, bar, R.id.qa_paste, "outside");
        bind(c, bar, R.id.qa_photo, "photo");
        bind(c, bar, R.id.qa_saved, "favourites");
        bind(c, bar, R.id.qa_water, "water");
        manager.updateAppWidget(ids, bar);
    }

    @Override public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            AppWidgetManager manager = AppWidgetManager.getInstance(c);
            if (manager != null) onUpdate(c, manager,
                    manager.getAppWidgetIds(new ComponentName(c, QuickActionsWidget.class)));
            return;
        }
        super.onReceive(c, intent);
    }
}
