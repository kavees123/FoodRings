package app.foodrings.local;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import android.service.notification.StatusBarNotification;
import java.time.ZonedDateTime;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/** Local and opt-in. No food details are put in alarms, notifications or preferences. */
public final class MealReminders extends BroadcastReceiver {
    private static final String CHANNEL="meal_reminders";
    private static final String CHECK="app.foodrings.local.REMIND";
    private static final String[] NAMES={"Breakfast","Lunch","Dinner"};
    private static final int FIRST=3911;
    private static final ExecutorService JOBS=Executors.newSingleThreadExecutor(
            r->new Thread(r,"FoodRings-reminders"));

    private static SharedPreferences preferences(Context c){
        return c.getSharedPreferences(CHANNEL,Context.MODE_PRIVATE);
    }
    static String settings(Context c){
        return preferences(c).getString("schedule",MealTimes.DEFAULTS);
    }
    static boolean allowed(Context c){
        try{
            NotificationManager n=c.getSystemService(NotificationManager.class);
            if(n==null||!n.areNotificationsEnabled()||(Build.VERSION.SDK_INT>=33&&
                c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED))return false;
            NotificationChannel channel=n.getNotificationChannel(CHANNEL);
            return channel==null||channel.getImportance()!=NotificationManager.IMPORTANCE_NONE;
        }catch(RuntimeException unavailable){return false;}
    }
    static void request(Activity a){
        try{
            if(Build.VERSION.SDK_INT>=33&&a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED&&
                (!preferences(a).getBoolean("asked",false)||a.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))){
                preferences(a).edit().putBoolean("asked",true).apply();
                a.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},785);
                return;
            }
            NotificationManager n=a.getSystemService(NotificationManager.class);
            boolean channel=n!=null&&n.areNotificationsEnabled()&&n.getNotificationChannel(CHANNEL)!=null;
            Intent open=new Intent(channel?Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS:Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                .putExtra(Settings.EXTRA_APP_PACKAGE,a.getPackageName());
            if(channel)open.putExtra(Settings.EXTRA_CHANNEL_ID,CHANNEL);
            a.startActivity(open);
        }catch(RuntimeException unavailable){ScanAlerts.openSettings(a);}
    }

    static synchronized boolean save(Context c,String raw){
        try{
            MealTimes updated=new MealTimes(raw);
            String before=settings(c);
            preferences(c).edit().putString("schedule",raw).apply();
            if(!reschedule(c,updated,true)){
                preferences(c).edit().putString("schedule",before).apply();
                reschedule(c,new MealTimes(before),true);
                return false;
            }
            return true;
        }catch(Exception invalid){return false;}
    }
    private static PendingIntent alarm(Context c,int i){
        Intent check=new Intent(c,MealReminders.class).setAction(CHECK).putExtra("slot",i);
        return PendingIntent.getBroadcast(c,FIRST+i,check,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
    }
    private static boolean reschedule(Context c,MealTimes plan,boolean clear){
        AlarmManager manager=c.getSystemService(AlarmManager.class);
        NotificationManager notes=c.getSystemService(NotificationManager.class);
        ZonedDateTime now=ZonedDateTime.now();
        SharedPreferences prefs=preferences(c);
        boolean success=true;
        for(int i=0;i<MealTimes.COUNT;i++){
            try{
                if(clear&&notes!=null)notes.cancel(FIRST+i);
                if(!plan.enabled[i]){
                    if(manager!=null)manager.cancel(alarm(c,i));
                    prefs.edit().remove("due"+i).apply();
                    continue;
                }
                // Don't replace a delayed alarm with tomorrow's just because the app reopened.
                if(!clear&&plan.due(i,now,prefs.getLong("due"+i,0)))continue;
                if(manager==null){success=false;continue;}
                long due=plan.next(i,now);
                manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,due,alarm(c,i));
                prefs.edit().putLong("due"+i,due).apply();
            }catch(RuntimeException unavailable){success=false;}
        }
        return success;
    }
    static void ensure(Context c){
        if(!preferences(c).contains("schedule"))return;
        JOBS.execute(()->reset(c,false));
    }
    private static synchronized void reset(Context c,boolean clear){
        try{
            MealTimes times=new MealTimes(settings(c));
            if(times.active())reschedule(c,times,clear);
        }catch(Exception unavailable){/* Retry at next launch. */}
    }
    private static JSONArray meals(String raw)throws Exception{
        if(raw.isEmpty())return new JSONArray();
        return new JSONObject(raw).getJSONArray("meals");
    }

    /** If the user logs after a reminder, clear it. Never retain a diary string in the queue. */
    static void saved(Context c,String ignored){
        if(!preferences(c).contains("schedule"))return;
        JOBS.execute(()->clearLogged(c));
    }
    private static synchronized void clearLogged(Context c){
        try{
            MealTimes plan=new MealTimes(settings(c));
            if(!plan.active())return;
            NotificationManager n=c.getSystemService(NotificationManager.class);
            if(n==null)return;
            ZonedDateTime now=ZonedDateTime.now();
            JSONArray items=null;
            for(StatusBarNotification note:n.getActiveNotifications()){
                int i=note.getId()-FIRST;
                if(i<0||i>=MealTimes.COUNT)continue;
                if(items==null)items=meals(JournalCleanup.load(c));
                if(plan.hasMeal(i,items,now))n.cancel(note.getId());
            }
        }catch(Exception|OutOfMemoryError ignored){}
    }
    @Override public void onReceive(Context context,Intent intent){
        Context c=context.getApplicationContext();
        if(!preferences(c).contains("schedule"))return;
        int i=CHECK.equals(intent.getAction())?intent.getIntExtra("slot",-1):-1;
        PendingResult pending=goAsync();
        JOBS.execute(()->{
            try{
                if(i>=0&&i<MealTimes.COUNT)check(c,i);
                else reset(c,true);
            }finally{pending.finish();}
        });
    }
    private static void check(Context c,int i){
        try{
            final MealTimes plan;
            final ZonedDateTime now=ZonedDateTime.now();
            final String raw;
            synchronized(MealReminders.class){
                SharedPreferences prefs=preferences(c);
                raw=settings(c);
                plan=new MealTimes(raw);
                long due=prefs.getLong("due"+i,0L);
                boolean ready=plan.due(i,now,due);
                // Advancing this slot also prevents duplicate broadcasts.
                prefs.edit().remove("due"+i).apply();
                reschedule(c,plan,false);
                String today=now.toLocalDate().toString();
                if(!ready||today.equals(prefs.getString("checked"+i,"")))return;
                prefs.edit().putString("checked"+i,today).apply();
            }
            if(!allowed(c))return;
            JSONArray records=meals(JournalCleanup.load(c));
            if(plan.hasMeal(i,records,now))return;
            synchronized(MealReminders.class){
                if(raw.equals(settings(c))&&allowed(c))notifyMissing(c,i);
            }
        }catch(Exception|OutOfMemoryError ignored){/* No speculative alerts on a diary read failure. */}
    }
    private static void notifyMissing(Context c,int i){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        if(n==null)return;
        if(n.getNotificationChannel(CHANNEL)==null){
            NotificationChannel ch=new NotificationChannel(CHANNEL,"Meal reminders",NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("Optional check-ins for meals you haven't logged.");
            n.createNotificationChannel(ch);
        }
        Intent target=new Intent(c,MainActivity.class).setAction(CHECK+".OPEN")
                .putExtra("action","home").addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=PendingIntent.getActivity(c,FIRST+i,target,PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        Notification publicNote=new Notification.Builder(c,CHANNEL).setSmallIcon(R.drawable.ic_scan_alert)
                .setContentTitle("FoodRings").setContentText("Tap to open your diary.").build();
        Notification note=new Notification.Builder(c,CHANNEL)
                .setCategory(Notification.CATEGORY_REMINDER).setColor(0xff14694d)
                .setSmallIcon(R.drawable.ic_scan_alert).setContentTitle(NAMES[i]+" check-in")
                .setContentText("Already ate? Tap to log your meal.").setContentIntent(open)
                .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(publicNote)
                .setAutoCancel(true).setTimeoutAfter(MealTimes.GRACE_MS).build();
        n.notify(FIRST+i,note);
    }
}
