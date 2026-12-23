"""Exercise real Scans, ScanService and ScanAlerts with Android host doubles.

Use JDK 17+ and set ANDROID_JSON to android-json-0.0.20131108.vaadin1.jar.
The included alert suite runs first. No image or network services are used.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import runpy
import subprocess

HERE = Path(__file__).resolve().parent
CODE = HERE.parents[1] / 'app/src/main/java/app/foodrings/local'
JAR = Path(os.environ['ANDROID_JSON']).resolve(strict=True)
# Reuse the notification framework from the dedicated permission/channel tests.
STUBS = runpy.run_path(str(HERE.parent / 'alerts/host_test.py'))['STUBS']
del STUBS['app.foodrings.local.MainActivity']
STUBS.update({
    'android.content.Context': '''
    import android.app.NotificationManager;
    import android.os.PowerManager;
    public class Context {
        public static final Context app = new Context();
        public static final PowerManager power = new PowerManager();
        public static final NotificationManager manager = new NotificationManager();
        public static int permission, launches;
        public static boolean restricted, missing;
        public static Intent pending;
        public String getPackageName(){ return "app.foodrings.local"; }
        public Context getApplicationContext(){ return app; }
        public java.io.File getNoBackupFilesDir(){ return new java.io.File("."); }
        public android.content.res.AssetManager getAssets(){ return new android.content.res.AssetManager(); }
        public int checkSelfPermission(String name){ return permission; }
        public <T> T getSystemService(Class<T> type){
            return type.cast(type==PowerManager.class ? power : manager);
        }
        public ContentResolver getContentResolver(){ return new ContentResolver(); }
        public ComponentName startForegroundService(Intent i){
            launches++;
            if(restricted) throw new IllegalStateException("start restricted");
            if(missing) return null;
            if(pending!=null) throw new AssertionError("unexpected concurrent launch");
            pending=i;
            return new ComponentName();
        }
    }''',
    'android.content.Intent': '''
    public class Intent {
        public static final int FLAG_ACTIVITY_CLEAR_TOP=1, FLAG_ACTIVITY_SINGLE_TOP=2;
        public Class<?> target;
        private final java.util.Map<String,Object> extras = new java.util.HashMap<>();
        public Intent(Context c, Class<?> type){ target=type; }
        public Intent(String action){}
        public Intent(String action, android.net.Uri uri){}
        public Intent setAction(String action){ return this; }
        public Intent addFlags(int flags){ return this; }
        public Intent putExtra(String name,Object v){ extras.put(name,v); return this; }
        public int getIntExtra(String name,int def){ return (int)extras.getOrDefault(name,def); }
    }''',
    'android.content.ComponentName': 'public class ComponentName {}',
    'android.content.ContentResolver': 'public class ContentResolver {}',
    'android.content.pm.ServiceInfo': 'public class ServiceInfo {public static final int FOREGROUND_SERVICE_TYPE_SHORT_SERVICE=2048;}',
    'android.content.res.AssetManager': '''
    public class AssetManager {
        public java.io.InputStream open(String name) throws java.io.IOException {
            if(!"scan-labels.tsv".equals(name)) throw new java.io.FileNotFoundException(name);
            return new java.io.ByteArrayInputStream(new byte[]{42});
        }
    }''',
    'android.app.Service': '''
    import android.content.*;
    public abstract class Service extends Context {
        public static final int STOP_FOREGROUND_REMOVE=1, START_NOT_STICKY=2;
        public boolean denyForeground;
        public int promoted, type, stops, stoppedId, removals;
        public Notification progress;
        public abstract android.os.IBinder onBind(Intent intent);
        public abstract int onStartCommand(Intent i,int flags,int startId);
        public void onTimeout(int id){}
        public void onTimeout(int id,int type){}
        public void onDestroy(){}
        public void startForeground(int id,Notification n){ startForeground(id,n,0); }
        public void startForeground(int id,Notification n,int t){
            if(denyForeground) throw new SecurityException("could not promote");
            promoted=id; progress=n; type=t;
        }
        public void stopForeground(int flags){
            if(flags!=STOP_FOREGROUND_REMOVE) throw new AssertionError("progress left behind");
            removals++; progress=null;
        }
        public void stopSelf(int id){ stops++; stoppedId=id; }
    }''',
    'android.os.IBinder': 'public interface IBinder {}',
    'android.os.Looper': 'public class Looper {public static Looper getMainLooper(){ return new Looper(); }}',
    'android.os.Handler': '''
    public class Handler {
        private static final java.util.Queue<Runnable> queue=new java.util.concurrent.ConcurrentLinkedQueue<>();
        public Handler(Looper main){}
        public boolean post(Runnable r){ return queue.offer(r); }
        public static void drain(){ Runnable r; while((r=queue.poll())!=null) r.run(); }
    }''',
    'android.os.PowerManager': '''
    public class PowerManager {
        public static final int PARTIAL_WAKE_LOCK=1;
        public boolean reject;
        public int acquired, released;
        public long timeout;
        public WakeLock newWakeLock(int level,String tag){
            if(level!=PARTIAL_WAKE_LOCK) throw new AssertionError("screen or unbounded lock");
            return new WakeLock();
        }
        public class WakeLock {
            private boolean held;
            public void setReferenceCounted(boolean value){}
            public boolean isHeld(){ return held; }
            public void acquire(long duration){
                if(reject) throw new SecurityException("no wake lock");
                if(held) throw new AssertionError("duplicate acquire");
                timeout=duration; held=true; acquired++;
            }
            public void release(){
                if(!held) throw new AssertionError("duplicate release");
                held=false; released++;
            }
        }
    }''',
    'android.util.AtomicFile': '''
    public class AtomicFile {
        private final java.io.File file;
        public AtomicFile(java.io.File file){ this.file=file; }
        public java.io.File getBaseFile(){ return file; }
        public void delete(){ file.delete(); }
        public byte[] readFully() throws java.io.IOException { return java.nio.file.Files.readAllBytes(file.toPath()); }
    }''',
    'android.util.Base64': '''
    public class Base64 {
        public static final int NO_WRAP=2;
        public static String encodeToString(byte[] b,int flags){return java.util.Base64.getEncoder().encodeToString(b);}
    }''',
    'android.graphics.Bitmap': '''
    public class Bitmap {
        public enum CompressFormat { JPEG }
        public boolean compress(CompressFormat format,int q,java.io.OutputStream out){
            try { out.write(new byte[]{1,2,3}); return true; } catch(java.io.IOException e){return false;}
        }
        public void recycle(){}
        public int getWidth(){ return 2048; }
        public int getHeight(){ return 1024; }
        public static Bitmap createScaledBitmap(Bitmap b,int w,int h,boolean filter){ return new Bitmap(); }
        public static Bitmap createBitmap(Bitmap b,int x,int y,int w,int h){ return new Bitmap(); }
    }''',
    'android.graphics.ImageDecoder': '''
    public class ImageDecoder {
        public static int decodes;
        public static boolean unreadable;
        public static final int ALLOCATOR_SOFTWARE=1;
        public static class Source {}
        public static class ImageInfo { public Bitmap getSize(){return new Bitmap();} }
        public interface OnHeaderDecodedListener { void onHeaderDecoded(ImageDecoder d,ImageInfo i,Source s); }
        public static Source createSource(java.io.File f){return new Source();}
        public static Source createSource(android.content.ContentResolver c,android.net.Uri uri){return new Source();}
        public static Bitmap decodeBitmap(Source s,OnHeaderDecodedListener callback) throws java.io.IOException {
            decodes++;
            if(unreadable) throw new java.io.IOException("bad photo");
            callback.onHeaderDecoded(new ImageDecoder(),new ImageInfo(),s);
            return new Bitmap();
        }
        public void setAllocator(int allocator){}
        public void setTargetSize(int width,int height){}
    }''',
    'android.graphics.BitmapFactory': '''
    public class BitmapFactory {
        public static class Options { public int inSampleSize; }
        public static Bitmap decodeByteArray(byte[] data,int start,int length,Options options){return new Bitmap();}
    }'''
})

with TemporaryDirectory() as folder:
    out = Path(folder)
    for name, text in STUBS.items():
        package, _ = name.rsplit('.', 1)
        source = out / (name.replace('.', '/') + '.java')
        source.parent.mkdir(parents=True, exist_ok=True)
        source.write_text('package ' + package + ';\n' + text, encoding='utf-8')
    src = [str(f) for f in out.rglob('*.java')]
    src += [str(CODE / f) for f in ('Scans.java', 'ScanService.java', 'ScanAlerts.java')]
    src += [str(HERE / f) for f in ('ScanDoubles.java', 'ServiceChecks.java')]
    subprocess.run(['java', 'com.sun.tools.javac.Main', '-proc:none', '-encoding', 'UTF-8',
                    '-cp', str(JAR), '-d', folder] + src, cwd=out, check=True)
    subprocess.run(['java', '-cp', folder + os.pathsep + str(JAR), 'app.foodrings.local.ServiceChecks'],
                   cwd=out, timeout=30, check=True)
