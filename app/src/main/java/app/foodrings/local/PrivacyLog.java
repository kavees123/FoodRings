package app.foodrings.local;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.IOException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Single-process network gate. An open ticket represents an attempted connection,
 * not proof of what reached the server. Never retain photos, responses, signed
 * URLs, request headers, clipboard contents or what happens inside the browser.
 */
final class PrivacyLog {
    private PrivacyLog() {}
    static final long DAY=24L*60*60*1000;
    static final int MAX_EVENTS=128;
    private static final ArrayList<JSONObject> history=new ArrayList<>();
    private static final HashSet<Ticket> active=new HashSet<>();
    private static SharedPreferences prefs;
    private static Context app;
    private static long nextExpiry;
    private static volatile boolean blocked=true;
    private static volatile long epoch=1;

    static synchronized void init(Context context) {
        if (prefs!=null) { prune(); return; }
        SharedPreferences p=context.getSharedPreferences("fr_network_privacy",Context.MODE_PRIVATE);
        try {
            JSONArray saved=new JSONArray(p.getString("events","[]"));
            for(int i=0;i<Math.min(saved.length(),MAX_EVENTS);i++){
                JSONObject row=saved.optJSONObject(i);
                if(row==null)continue;
                if("Started".equals(row.optString("status")))row.put("status","Interrupted");
                history.add(row);
            }
        } catch (Exception corrupt) { history.clear(); }
        boolean setting=p.getBoolean("offline",false);
        app=context.getApplicationContext();
        prefs=p;
        blocked=setting;
        trim();
        save();
    }
    static boolean offline(){return blocked;}
    // Work admitted before an offline period must not resume if the setting
    // changes back. Pass this permit to delayed workers and fallback requests.
    static long permit(){long id=epoch;return blocked?-1:id;}
    static boolean allowed(long id){return !blocked&&id==epoch;}

    private static boolean trim(){
        long now=System.currentTimeMillis();
        int before=history.size();
        for(Iterator<JSONObject> it=history.iterator();it.hasNext();){
            long at=it.next().optLong("at",0L);
            if(at<=now-DAY||at>now)it.remove();
        }
        while(history.size()>MAX_EVENTS)history.remove(history.size()-1);
        return before!=history.size();
    }
    private static void save(){
        if(prefs!=null)prefs.edit().putString("events",new JSONArray(history).toString()).apply();
        long when=history.isEmpty()?0:history.get(history.size()-1).optLong("at",0)+DAY;
        if(nextExpiry!=when){nextExpiry=when;PrivacyExpiry.schedule(app,when);}
    }
    static synchronized void prune(){if(trim())save();}
    static synchronized void clear(){
        history.clear();
        nextExpiry=0;
        PrivacyExpiry.schedule(app,0);
        if(prefs!=null)prefs.edit().remove("events").commit();
    }
    static synchronized void reset(){
        setOffline(true);
        clear();
    }
    static synchronized boolean setOffline(boolean value){
        if(prefs==null)return false;
        if(value){
            blocked=true;
            epoch++;
            for(Ticket ticket:new ArrayList<>(active)){
                ticket.finish("Stopped");
                // Some implementations of disconnect() block until the current
                // socket read is released. Never hold the UI for that operation.
                new Thread(()->{
                    try{ticket.h.disconnect();}catch(RuntimeException ignored){}
                },"FoodRings-stop-request").start();
            }
        }
        // If storage fails stay offline for this process and notify the caller.
        boolean stored=prefs.edit().putBoolean("offline",value).commit();
        blocked=value||!stored;
        return stored;
    }

    static synchronized String snapshot(){
        prune();
        try{
            return new JSONObject().put("offline",blocked).put("events",new JSONArray(history)).toString();
        }catch(Exception e){return "{\"offline\":"+blocked+",\"events\":[]}";}
    }
    private static String clean(String input,int max){
        String t=input==null?"":input.replaceAll("[\\p{Cntrl}\\p{Cf}]"," ").trim();
        return t.substring(0,Math.min(t.length(),max));
    }
    private static JSONObject begin(String host,String kind,String detail) throws IOException {
        try{
            JSONObject row=new JSONObject()
                .put("at",System.currentTimeMillis())
                .put("host",clean(host,253).toLowerCase(Locale.ROOT))
                .put("kind",clean(kind,64)).put("detail",clean(detail,320))
                .put("status","Started");
            history.add(0,row);
            trim();
            save();
            return row;
        }catch(Exception problem){throw new IOException("Activity history unavailable.");}
    }
    private static void end(JSONObject row,String status){
        if(!history.contains(row))return; // Expiry or user cleared history during the request.
        try{row.put("status",status);}catch(Exception ignored){}
        trim();
        save();
    }
    static synchronized boolean openBrowser(String host,String kind,String detail,Runnable open){
        if(blocked)return false;
        JSONObject row;
        try{row=begin(host,kind,detail);}catch(IOException e){return false;}
        try{open.run();}
        catch(RuntimeException failure){end(row,"Open failed");return false;}
        end(row,"Browser opened");
        return true;
    }
    static Ticket start(HttpsURLConnection h,String kind,String detail) throws IOException {
        return start(h,kind,detail,permit());
    }
    static synchronized Ticket start(HttpsURLConnection h,String kind,String detail,long id) throws IOException {
        if(!allowed(id)||Thread.currentThread().isInterrupted())throw new IOException("Offline only");
        h.setInstanceFollowRedirects(false);
        Ticket t=new Ticket(h,begin(h.getURL().getHost(),kind,detail),id);
        active.add(t);
        return t;
    }
    static final class Ticket implements AutoCloseable {
        private final HttpsURLConnection h;
        private final JSONObject row;
        private final long id;
        private volatile boolean finished;
        private Ticket(HttpsURLConnection conn,JSONObject event,long token){h=conn;row=event;id=token;}
        void check() throws IOException {
            if(finished||!allowed(id)||Thread.currentThread().isInterrupted())throw new IOException("Request cancelled");
        }
        // Called once all request and response bytes have transferred.
        void success(){
            synchronized(PrivacyLog.class){finish(allowed(id)?"Completed":"Stopped");}
        }
        @Override public void close(){
            synchronized(PrivacyLog.class){
                finish(!allowed(id)||Thread.currentThread().isInterrupted()?"Stopped":"Failed");
            }
        }
        private void finish(String status){
            if(finished)return;
            finished=true;active.remove(this);
            end(row,status);
        }
    }
}
