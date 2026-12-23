"""Exercise FoodWidget and WidgetArt with a deterministic fake launcher.

Run with ANDROID_JSON set to android-json-0.0.20131108.vaadin1.jar and a JDK.
No classes generated here are used by the application or the APK build.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess

ROOT = Path(__file__).resolve().parents[2]
CODE = ROOT/'app/src/main/java/app/foodrings/local'
mock = {
'android.content.Context': '''
public class Context {
 public static final int MODE_PRIVATE=0;
 private final SharedPreferences prefs=new SharedPreferences();
 private final android.content.res.Resources resources=new android.content.res.Resources();
 public Context getApplicationContext(){return this;}
 public String getPackageName(){return "app.foodrings.local";}
 public SharedPreferences getSharedPreferences(String s,int mode){return prefs;}
 public <T> T getSystemService(Class<T> c){return null;}
 public android.content.res.Resources getResources(){return resources;}
}''',
'android.content.SharedPreferences': '''
public class SharedPreferences {
 private java.util.Map<String,String> cache=new java.util.HashMap<>();
 public String getString(String k,String v){return cache.getOrDefault(k,v);}
 public boolean contains(String k){return cache.containsKey(k);}
 public Editor edit(){return new Editor();}
 public class Editor {
  public Editor putString(String k,String v){cache.put(k,v);return this;}
  public Editor remove(String k){cache.remove(k);return this;}
  public void apply(){}
 }
}''',
'android.content.res.Configuration': '''
public class Configuration {
 public static final int UI_MODE_NIGHT_MASK=48,UI_MODE_NIGHT_YES=32,ORIENTATION_LANDSCAPE=2;
 public int uiMode,orientation;
}''',
'android.content.res.Resources': '''
public class Resources {
 private final Configuration c=new Configuration();
 public Configuration getConfiguration(){return c;}
 public Resources getDisplayMetrics(){return this;}
 public float density=4;
}''',
'android.content.Intent': '''
public class Intent {
 public static final String ACTION_TIMEZONE_CHANGED="tz",ACTION_TIME_CHANGED="tm",ACTION_BOOT_COMPLETED="boot",
 ACTION_MY_PACKAGE_REPLACED="replace",ACTION_DATE_CHANGED="date",ACTION_CONFIGURATION_CHANGED="config";
 public static final int FLAG_ACTIVITY_CLEAR_TOP=1,FLAG_ACTIVITY_SINGLE_TOP=2;
 public Intent(Context c, Class<?> k){}
 public Intent setAction(String a){return this;}
 public Intent addFlags(int n){return this;}
 public final java.util.Map<String,Object> extras=new java.util.HashMap<>();
 public Intent putExtra(String s,Object v){extras.put(s,v);return this;}
 public String getAction(){return "";}
}''',
'android.content.ComponentName': 'public class ComponentName {public ComponentName(Context c,Class<?> t){}}',
'android.app.AlarmManager': '''
public class AlarmManager {
 public static final int RTC=1;
 public void setAndAllowWhileIdle(int a,long b,PendingIntent c){}
 public void cancel(PendingIntent i){}
}''',
'android.app.PendingIntent': '''
public class PendingIntent {
 public static final int FLAG_IMMUTABLE=1,FLAG_UPDATE_CURRENT=2;
 public static PendingIntent getBroadcast(Object... o){return new PendingIntent();}
 public android.content.Intent intent;
 public static PendingIntent getActivity(android.content.Context c, int id, android.content.Intent i, int mode){
    PendingIntent p=new PendingIntent();p.intent=i;return p;
 }
}''',
'android.appwidget.AppWidgetProvider': '''
import android.content.*;
public class AppWidgetProvider {
 public void onUpdate(Context c,AppWidgetManager m,int[] ids){}
 public void onAppWidgetOptionsChanged(Context c,AppWidgetManager m,int id,android.os.Bundle b){}
 public void onDeleted(Context c,int[] ids){}
 public void onRestored(Context c,int[] before,int[] after){}
 public void onReceive(Context c,Intent i){}
 public void onDisabled(Context c){}
}''',
'android.appwidget.AppWidgetManager': '''
import android.os.Bundle;
import android.widget.RemoteViews;
import java.util.*;
public class AppWidgetManager {
 public static final String OPTION_APPWIDGET_MIN_WIDTH="minw",OPTION_APPWIDGET_MAX_WIDTH="maxw",
 OPTION_APPWIDGET_MIN_HEIGHT="minh",OPTION_APPWIDGET_MAX_HEIGHT="maxh",OPTION_APPWIDGET_SIZES="sizes";
 public static final AppWidgetManager manager=new AppWidgetManager();
 public static AppWidgetManager getInstance(Object c){return manager;}
 public int[] ids={3,4};
 public int[] getAppWidgetIds(Object c){return ids;}
 public final Bundle options=new Bundle();
 public Bundle getAppWidgetOptions(int id){return options;}
 public Map<Integer,RemoteViews> visible=new HashMap<>();
 public int calls=0, maxPixels=150000, blockedId=-1;
 public void updateAppWidget(int id,RemoteViews views){
  calls++;
  if (id==blockedId || (views.bmp!=null && views.bmp.pixels>maxPixels)) throw new IllegalArgumentException();
  visible.put(id,views);
 }
}''',
'android.os.Bundle': '''
public class Bundle {
 public static final Bundle EMPTY=new Bundle();
 public final java.util.ArrayList<Object> sizes=new java.util.ArrayList<>();
 public int getInt(String key,int fallback){return fallback;}
 public java.util.ArrayList<?> getParcelableArrayList(String key){return sizes;}
}''',
'android.os.Build': 'public class Build {public static class VERSION {public static int SDK_INT=35;}}',
'android.os.Looper': 'public class Looper {public static Looper getMainLooper(){return new Looper();}}',
'android.os.Handler': '''
public class Handler {
 private static final java.util.List<Runnable> jobs=new java.util.ArrayList<>();
 public Handler(Looper main){}
 public void postDelayed(Runnable r,long ms){jobs.add(r);}
 public static void runAll(){for(Runnable r:jobs)r.run();jobs.clear();}
}''',
'android.util.SizeF': '''
public class SizeF {
 float w,h; public SizeF(float w,float h){this.w=w;this.h=h;}
 public float getWidth(){return w;} public float getHeight(){return h;}
}''',
'android.util.Log': 'public class Log {public static void w(Object... o){}}',
'android.view.View': 'public class View {public static final int VISIBLE=0,GONE=8;}',
'android.widget.RemoteViews': '''
import android.graphics.Bitmap;
public class RemoteViews {
 public Bitmap bmp; public String text="",desc="";
 public RemoteViews(String pkg,int id){}
 public void setImageViewBitmap(int i,Bitmap b){bmp=b;}
 public void setContentDescription(int id,String s){desc+=s;}
 public android.content.Intent shortcut=null;
 public void setOnClickPendingIntent(int id,android.app.PendingIntent pi){if(id==3||id==4||id==7)shortcut=pi.intent;}
 public void setViewVisibility(int i,int v){}
 public void setTextViewText(int i,String s){text+=s;}
}''',
'android.graphics.Bitmap': '''
public class Bitmap {
 public int pixels; public String words="";
 public enum Config {ARGB_8888}
 public static Bitmap createBitmap(int w,int h,Config cfg){
  if(w<=0||h<=0)throw new AssertionError();
  Bitmap b=new Bitmap();b.pixels=w*h;return b;
 }
}''',
'android.graphics.Shader': 'public class Shader {public enum TileMode {CLAMP}}',
'android.graphics.LinearGradient': 'public class LinearGradient extends Shader {public LinearGradient(Object... x){}}',
'android.graphics.RadialGradient': 'public class RadialGradient extends Shader {public RadialGradient(Object... x){}}',
'android.graphics.Canvas': '''
public class Canvas {
 Bitmap b; public Canvas(Bitmap b){this.b=b;}
 public void drawText(String s,float x,float y,Paint p){b.words+=s+" ";}
 public void drawPath(Object... o){} public void drawRoundRect(Object... o){}
 public void drawLine(Object... o){} public void drawArc(Object... o){} public void drawCircle(Object... o){}
 public void scale(float x,float y){} public void save(){} public void restore(){} public void translate(float x,float y){}
}''',
'android.graphics.Typeface': '''
public class Typeface {
 public static final int NORMAL=0,BOLD=1;
 public static Typeface create(String name,int i){return new Typeface();}
}''',
'android.graphics.Color': '''
public class Color {
 public static final int WHITE=-1;
 public static int red(int c){return 0;} public static int green(int c){return 0;} public static int blue(int c){return 0;}
 public static float luminance(int c){return 0;} public static int parseColor(String c){return 0;}
 public static int rgb(int r,int g,int b){return 0;}
}''',
'android.graphics.Path': '''
public class Path {
 public void moveTo(float x,float y){} public void lineTo(float x,float y){} public void quadTo(Object... o){} public void close(){}
}''',
'android.graphics.Paint': '''
public class Paint {
 public enum Align{LEFT,RIGHT,CENTER} public enum Cap{ROUND} public enum Join{ROUND} public enum Style{FILL,STROKE}
 public static final int ANTI_ALIAS_FLAG=1,SUBPIXEL_TEXT_FLAG=2;
 public Paint(int flags){} public void setShader(Shader s){}
 public void setStyle(Style s){} public void setColor(int c){} public void setStrokeWidth(float n){}
 public void setStrokeCap(Cap c){} public void setStrokeJoin(Join c){} public void setTextSize(float n){}
 public void setTextAlign(Align a){} public void setTypeface(Typeface t){} public void setShadowLayer(Object... o){}
 public void clearShadowLayer(){} public float ascent(){return -8;} public float descent(){return 1;}
 public float measureText(String s){return s.length()*7;}
}''',
'app.foodrings.local.MainActivity': 'class MainActivity {}',
'app.foodrings.local.JournalCleanup': 'class JournalCleanup {static final Object LOCK=new Object();}',
'app.foodrings.local.R': '''
class R {
 static class layout {static final int food_widget=1,food_widget_readout=2;}
 static class id {static final int fr_widget_art=1,fr_widget_config=2,fr_widget_quick_top=3,fr_widget_quick_side=4,
 fr_simple_title=5,fr_simple_totals=6,fr_simple_ask=7;}
}'''
}
with TemporaryDirectory() as folder:
    out=Path(folder)
    for path,text in mock.items():
        package,name=path.rsplit('.',1)
        file=out/(path.replace('.','/')+'.java')
        file.parent.mkdir(exist_ok=True,parents=True)
        file.write_text('package '+package+';\n'+text)
    dep=os.environ['ANDROID_JSON']
    src=[str(f) for f in out.rglob('*.java')]
    src += [str(CODE/'WidgetArt.java'),str(CODE/'FoodWidget.java'),str(Path(__file__).with_name('WidgetChecks.java'))]
    subprocess.run(['java','com.sun.tools.javac.Main','-proc:none','-encoding','UTF-8','-cp',dep,'-d',folder]+src,check=True)
    subprocess.run(['java','-cp',folder+os.pathsep+dep,'app.foodrings.local.WidgetChecks'],check=True)
