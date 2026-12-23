package app.foodrings.local;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

/** Best-effort disk cleanup while FoodRings is closed. JournalCleanup also
 * prunes on boot and clock changes. Reads always apply the expiry check. */
final class PrivacyExpiry {
    private PrivacyExpiry(){}
    static void schedule(Context ctx,long when){
        if(ctx==null)return;
        try{
            AlarmManager alarms=ctx.getSystemService(AlarmManager.class);
            PendingIntent alarm=PendingIntent.getBroadcast(ctx,182,
                    new Intent(ctx,JournalCleanup.class).setAction("app.foodrings.ai.EXPIRE_ACTIVITY"),
                    PendingIntent.FLAG_IMMUTABLE);
            if(when==0)alarms.cancel(alarm);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC,when,alarm);
        }catch(RuntimeException ignored){/* A delayed alarm never bypasses expiry on access. */}
    }
}
