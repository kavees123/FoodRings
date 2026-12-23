"""Run ScanAlerts on simulated API levels and channel configurations using JDK 17+."""
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree

HERE = Path(__file__).resolve().parent
APP = HERE.parents[1] / 'app/src/main'
ElementTree.parse(APP / 'res/drawable/ic_scan_alert.xml')
STUBS = {
    'android.Manifest': '''public class Manifest { public static class permission {
        public static String POST_NOTIFICATIONS="android.permission.POST_NOTIFICATIONS";
    }}''',
    'android.os.Build': 'public class Build { public static class VERSION { public static int SDK_INT; }}',
    'android.content.pm.PackageManager': 'public class PackageManager { public static int PERMISSION_GRANTED=0; }',
    'android.provider.Settings': '''public class Settings {
        public static final String ACTION_CHANNEL_NOTIFICATION_SETTINGS="channel", EXTRA_APP_PACKAGE="pkg",
            EXTRA_CHANNEL_ID="channelId", ACTION_APP_NOTIFICATION_SETTINGS="app",
            ACTION_APPLICATION_DETAILS_SETTINGS="details";
    }''',
    'android.net.Uri': 'public class Uri {public static Uri fromParts(String a,String b,String c){return new Uri();}}',
    'android.widget.Toast': '''public class Toast {
        public static final int LENGTH_LONG=1;
        public static Toast makeText(Object... args){return new Toast();} public void show(){}
    }''',
    'android.content.Context': '''public class Context {
        public final android.app.NotificationManager manager=new android.app.NotificationManager();
        public int permission=-1;
        public int checkSelfPermission(String permission){return this.permission;}
        public String getPackageName(){return "app.foodrings.local";}
        public <T> T getSystemService(Class<T> service){return service.cast(manager);}
    }''',
    'android.content.Intent': '''public class Intent {
        public static final int FLAG_ACTIVITY_CLEAR_TOP=1,FLAG_ACTIVITY_SINGLE_TOP=2;
        public String action;
        public Class<?> target;
        public int flags;
        public final java.util.Map<String,String> extras=new java.util.HashMap<>();
        public Intent(Context c,Class<?> target){this.target=target;}
        public Intent(String s){action=s;}
        public Intent(String s,android.net.Uri u){action=s;}
        public Intent setAction(String s){action=s;return this;}
        public Intent putExtra(String name,String value){extras.put(name,value);return this;}
        public Intent addFlags(int flags){this.flags|=flags;return this;}
    }''',
    'android.app.Activity': '''public class Activity extends android.content.Context {
        public android.content.Intent settings;
        public int reject;
        public void startActivity(android.content.Intent intent){
            if (reject-->0) throw new RuntimeException("Missing activity");
            settings=intent;
        }
    }''',
    'android.app.PendingIntent': '''public class PendingIntent {
        public static final int FLAG_IMMUTABLE=1,FLAG_UPDATE_CURRENT=2;
        public android.content.Intent intent;
        public int flags;
        public static PendingIntent getActivity(android.content.Context c,int code,android.content.Intent i,int flags){
            PendingIntent pi=new PendingIntent();pi.intent=i;pi.flags=flags;return pi;
        }
    }''',
    'android.app.NotificationChannel': '''public class NotificationChannel {
        public String id;public int importance;
        public boolean silent=false,vibrate=true,lights=true,badge=true;
        public NotificationChannel(String id,String title,int importance){this.id=id;this.importance=importance;}
        public int getImportance(){return importance;}
        public void setSound(Object s,Object a){silent=s==null;}
        public void setDescription(String s){}
        public void enableVibration(boolean b){vibrate=b;}
        public void enableLights(boolean b){lights=b;}
        public void setShowBadge(boolean b){badge=b;}
    }''',
    'android.app.NotificationManager': '''public class NotificationManager {
        public static final int IMPORTANCE_NONE=0,IMPORTANCE_LOW=2,IMPORTANCE_DEFAULT=3;
        public boolean enabled=true,denyOnPost;
        public java.util.Map<String,NotificationChannel> channels=new java.util.HashMap<>();
        public java.util.Map<Integer,Notification> alerts=new java.util.HashMap<>();
        public void createNotificationChannel(NotificationChannel c){channels.put(c.id,c);}
        public NotificationChannel getNotificationChannel(String id){return channels.get(id);}
        public boolean areNotificationsEnabled(){return enabled;}
        public void notify(int id,Notification n){
            if(denyOnPost) throw new SecurityException("Permission changed");
            alerts.put(id,n);
        }
        public void cancel(int id){alerts.remove(id);}
    }''',
    'android.app.Notification': '''public class Notification {
        public static final int VISIBILITY_PRIVATE=1,FOREGROUND_SERVICE_IMMEDIATE=1;
        public static final String CATEGORY_PROGRESS="progress";
        public boolean ongoing,cancel,immediate;
        public String channel,title,detail;
        public Notification redacted;
        public int visibility,icon;
        public PendingIntent click;
        public static class Builder {
            Notification n=new Notification();
            public Builder(android.content.Context c,String channel){n.channel=channel;}
            public Builder setSmallIcon(int icon){n.icon=icon;return this;}
            public Builder setContentTitle(String s){n.title=s;return this;}
            public Builder setContentText(String s){n.detail=s;return this;}
            public Builder setContentIntent(PendingIntent p){n.click=p;return this;}
            public Builder setVisibility(int v){n.visibility=v;return this;}
            public Builder setPublicVersion(Notification v){n.redacted=v;return this;}
            public Builder setCategory(String s){return this;}
            public Builder setProgress(int a,int b,boolean c){return this;}
            public Builder setShowWhen(boolean b){return this;}
            public Builder setOnlyAlertOnce(boolean b){return this;}
            public Builder setOngoing(boolean b){n.ongoing=b;return this;}
            public Builder setForegroundServiceBehavior(int b){n.immediate=true;return this;}
            public Builder setColor(int c){return this;}
            public Builder setAutoCancel(boolean b){n.cancel=b;return this;}
            public Notification build(){return n;}
        }
    }''',
    'app.foodrings.local.R': 'class R { static class drawable {static final int ic_scan_alert=10;}}',
    'app.foodrings.local.MainActivity': 'class MainActivity extends android.app.Activity {}'
}

with TemporaryDirectory() as tmp:
    work = Path(tmp)
    for cls, code in STUBS.items():
        package, _ = cls.rsplit('.', 1)
        path = work / (cls.replace('.', '/') + '.java')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('package ' + package + ';\n' + code)
    src = [str(f) for f in work.rglob('*.java')]
    src += [str(APP / 'java/app/foodrings/local/ScanAlerts.java'), str(HERE / 'AlertChecks.java')]
    subprocess.run(['java', 'com.sun.tools.javac.Main', '-proc:none', '-encoding', 'UTF-8',
                    '-d', tmp] + src, check=True)
    subprocess.run(['java', '-cp', tmp, 'app.foodrings.local.AlertChecks'], check=True)
