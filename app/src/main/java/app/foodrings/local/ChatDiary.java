package app.foodrings.local;
import android.app.*;
import android.content.*;
import android.util.AtomicFile;
import java.io.File;
import java.nio.charset.StandardCharsets;
import org.json.*;

/** The local transcript lives outside the diary and any exported backup. */
final class ChatDiary {
    static final long TTL=24*60*60*1000L;
    private static AtomicFile file(Context c){
        return new AtomicFile(new File(c.getNoBackupFilesDir(),"local-chat.json"));
    }
    static synchronized void clear(Context c){file(c).delete();schedule(c,0);}
    static JSONArray retained(JSONArray src,long now){
        JSONArray out=new JSONArray();
        for(int i=Math.max(0,src.length()-80);i<src.length();i++){
            JSONObject m=src.optJSONObject(i);if(m==null)continue;
            long t=m.optLong("time",0);
            if(t>now-TTL&&t<=now)out.put(m);
        }
        return out;
    }
    static synchronized String messages(Context c){return read(c,null,null);}
    static synchronized boolean add(Context c,String role,String text){
        if(!("assistant".equals(role)||"user".equals(role))||text==null||text.trim().isEmpty())return false;
        return read(c,role,text.substring(0,Math.min(12000,text.length())))!=null;
    }
    private static String read(Context c,String role,String text){
        long now=System.currentTimeMillis();AtomicFile store=file(c);
        JSONArray before=new JSONArray();
        try{before=new JSONArray(new String(store.readFully(),StandardCharsets.UTF_8));}
        catch(Exception absent){if(store.getBaseFile().exists())store.delete();}
        int n=before.length();
        if(role!=null)try{before.put(new JSONObject().put("time",now).put("role",role).put("text",text));}
        catch(Exception bad){return null;}
        JSONArray after=retained(before,now);
        if(after.length()==0){clear(c);return "[]";}
        String result=after.toString();
        boolean ok=(role==null&&n==after.length())||MainActivity.write(store,result);
        schedule(c,after.optJSONObject(0).optLong("time")+TTL);
        return ok||role==null?result:null;
    }
    private static void schedule(Context c,long expiry){
        try{
            AlarmManager alarms=c.getSystemService(AlarmManager.class);
            PendingIntent i=PendingIntent.getBroadcast(c,181,new Intent(c,JournalCleanup.class)
                    .setAction("app.foodrings.ai.EXPIRE_CHAT"),PendingIntent.FLAG_IMMUTABLE);
            if(expiry==0)alarms.cancel(i);
            else alarms.setAndAllowWhileIdle(AlarmManager.RTC,expiry,i);
        }catch(RuntimeException e){/* Always expire on read and when the app resumes. */}
    }
}
