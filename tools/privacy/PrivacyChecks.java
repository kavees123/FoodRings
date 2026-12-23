package app.foodrings.local;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.cert.Certificate;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

final class PrivacyExpiry {
    static long due;
    static void schedule(Context ctx,long when){due=when;}
}

/** All hosts and user data in these tests are synthetic. No network requests. */
final class PrivacyChecks {
    static int checks;
    static void check(boolean ok) { if(!ok)throw new AssertionError("check "+(checks+1)); checks++; }
    static JSONArray events() throws Exception {return new JSONObject(PrivacyLog.snapshot()).getJSONArray("events");}
    static JSONObject latest() throws Exception {return events().getJSONObject(0);}
    static String status() throws Exception {return latest().getString("status");}

    static final class FakeConnection extends HttpsURLConnection {
        CountDownLatch stopped=new CountDownLatch(1);
        FakeConnection() throws Exception {super(new URL("https://photos.invalid/private-path?credential=secret"));}
        public void connect(){throw new AssertionError("real network");}
        public boolean usingProxy(){return false;}
        public void disconnect(){stopped.countDown();}
        public String getCipherSuite(){return null;}
        public Certificate[] getLocalCertificates(){return null;}
        public Certificate[] getServerCertificates(){return null;}
    }
    static JSONObject saved(long at,String label)throws Exception{
        return new JSONObject().put("at",at).put("detail",label).put("kind","lookup")
            .put("host","photos.invalid").put("status","Started");
    }
    static void blocked(long permit) throws Exception{
        try{
            PrivacyLog.start(new FakeConnection(),"Food lookup","oatmeal",permit);
            throw new AssertionError("stale permit allowed");
        }catch(IOException expected){checks++;}
    }
    public static void main(String[] args)throws Exception{
        Context ctx=new Context();
        check(PrivacyLog.offline());
        blocked(PrivacyLog.permit());
        long now=System.currentTimeMillis();
        SharedPreferences prefs=ctx.getSharedPreferences("fr_network_privacy",0);
        prefs.edit().putBoolean("offline",true).putString("events",new JSONArray()
                .put(saved(now-100,"fresh")).put(saved(now-PrivacyLog.DAY,"expired"))
                .put(saved(now+120000,"future")).toString()).commit();
        PrivacyLog.init(ctx);
        check(PrivacyLog.offline());
        check(events().length()==1);
        check("Interrupted".equals(status()));
        check(PrivacyExpiry.due==now-100+PrivacyLog.DAY);
        check(!prefs.getString("events","").contains("expired"));
        check(!prefs.getString("events","").contains("future"));
        int[] launches={0};
        check(!PrivacyLog.openBrowser("photos.invalid","Browser","Meal",()->launches[0]++));
        check(launches[0]==0);
        check(FoodLookup.search("oatmeal").contains("Offline only"));
        check(RestaurantSearch.search("cafe").contains("Offline only"));
        check(FoodNetwork.barcode("3017620422003",PrivacyLog.permit()).contains("Offline only"));
        check(FoodNetwork.analyze(ctx,new byte[]{-1,-40,42,-1,-39},true,"apple",PrivacyLog.permit()).contains("Offline only"));
        check(events().length()==1);
        JSONObject diary=new JSONObject("{\"pref\":{\"autoNames\":true}}");
        JSONObject scan=new JSONObject("{\"items\":[{\"name\":\"Unmatched dish\"}]}");
        try(ByteArrayInputStream labels=new ByteArrayInputStream("~\tapple\n".getBytes(StandardCharsets.UTF_8))){
            PhotoSearch.enrich(scan,diary,labels,q->{throw new AssertionError("offline photo lookup");},false);
            check(!scan.has("publicLookup"));
        }
        check(PrivacyLog.setOffline(false));
        check(!prefs.getBoolean("offline",true));
        check(PrivacyLog.openBrowser("ai.invalid","AI site","No meal",()->launches[0]++));
        check(launches[0]==1&&"Browser opened".equals(status()));
        check(!PrivacyLog.openBrowser("ai.invalid","AI site","No meal",()->{throw new IllegalStateException();}));
        check("Open failed".equals(status()));
        long permit=PrivacyLog.permit();
        FakeConnection h=new FakeConnection();
        try(PrivacyLog.Ticket t=PrivacyLog.start(h,"Food lookup","oatmeal")){
            check(!h.getInstanceFollowRedirects());
            t.check();
            check("Started".equals(status()));
            check("photos.invalid".equals(latest().getString("host")));
            check("oatmeal".equals(latest().getString("detail")));
            check(!PrivacyLog.snapshot().contains("secret")&&!PrivacyLog.snapshot().contains("private-path"));
            t.success();
        }
        check("Completed".equals(status()));
        try(PrivacyLog.Ticket t=PrivacyLog.start(new FakeConnection(),"Food lookup","corn")){t.check();}
        check("Failed".equals(status()));
        h=new FakeConnection();
        try(PrivacyLog.Ticket t=PrivacyLog.start(h,"Model","Qwen")){
            check(PrivacyLog.setOffline(true));
            check(h.stopped.await(2,TimeUnit.SECONDS));
            check(PrivacyLog.setOffline(false));
            blocked(permit);
            try{t.check();throw new AssertionError("canceled ticket usable");}catch(IOException expected){checks++;}
            t.success();
        }
        check("Stopped".equals(status()));
        try(PrivacyLog.Ticket t=PrivacyLog.start(new FakeConnection(),"Food lookup","rice")){
            PrivacyLog.clear();
            t.success();
        }
        check(events().length()==0&&prefs.getString("events","").isEmpty());
        for(int i=1;i<=PrivacyLog.MAX_EVENTS+5;i++){
            try(PrivacyLog.Ticket t=PrivacyLog.start(new FakeConnection(),"Food lookup","rice "+i)){t.success();}
        }
        check(events().length()==PrivacyLog.MAX_EVENTS);
        check(("rice "+(PrivacyLog.MAX_EVENTS+5)).equals(latest().getString("detail")));
        check("rice 6".equals(events().getJSONObject(PrivacyLog.MAX_EVENTS-1).getString("detail")));
        try(PrivacyLog.Ticket t=PrivacyLog.start(new FakeConnection(),"Food lookup","rice")){
            PrivacyLog.reset();
            t.success();
        }
        check(PrivacyLog.offline()&&events().length()==0);
        check(PrivacyExpiry.due==0);
        check(prefs.getString("events","").isEmpty()&&prefs.getBoolean("offline",false));
        System.out.println("Privacy guard checks passed: "+checks);
    }
}
