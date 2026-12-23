package app.foodrings.local;

import android.content.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.json.JSONObject;

public final class ClipboardChecks {
    static void check(ClipboardAnswer answer,String status,String legacy) throws Exception {
        JSONObject payload=new JSONObject(answer.json());
        assert payload.getString("status").equals(status):payload;
        assert answer.text.equals(legacy);
        if(status.equals("ok"))assert legacy.equals(payload.getString("text"));
        else assert !payload.has("text");
    }
    public static void main(String[] args) throws Exception {
        Context context=new Context();
        ClipboardManager m=context.manager;
        check(ClipboardAnswer.read(context,()->false),"focus","");
        assert m.descriptions==0&&m.reads==0;
        check(ClipboardAnswer.read(context,()->true),"empty","");
        m.desc=new ClipDescription("text/uri-list");
        check(ClipboardAnswer.read(context,()->true),"unsupported","");
        assert m.reads==0;
        String meal="\"Yogurt\" ☀\nProtein\t42 g\nCarbs\t19 g\nhttps://example.invalid/";
        for(String mime:new String[]{"text/plain","text/markdown","text/html","text/tab-separated-values","TEXT/PLAIN; charset=UTF-8"}){
            m.desc=new ClipDescription("image/png",mime);
            m.clip=new ClipData(m.desc,new StringBuilder(meal));
            int n=m.reads;
            check(ClipboardAnswer.read(context,()->true),"ok",meal);
            assert m.reads==n+1;
        }
        m.desc=new ClipDescription("text/html");
        m.clip=new ClipData(m.desc,null);
        check(ClipboardAnswer.read(context,()->true),"unsupported","");
        m.clip=new ClipData(new ClipDescription("image/png"),meal);
        check(ClipboardAnswer.read(context,()->true),"unsupported","");
        String blank="\n\t\u200B\uFEFF\u00A0";
        m.clip=new ClipData(m.desc,blank);
        check(ClipboardAnswer.read(context,()->true),"empty",blank);
        String max="x".repeat(12000);
        m.clip=new ClipData(m.desc,max);
        check(ClipboardAnswer.read(context,()->true),"ok",max);
        m.clip=new ClipData(m.desc,max+"abc");
        check(ClipboardAnswer.read(context,()->true),"long",max+"a");
        AtomicInteger checks=new AtomicInteger();
        check(ClipboardAnswer.read(context,()->checks.incrementAndGet()<3),"focus","");
        m.blocked=true;
        check(ClipboardAnswer.read(context,()->true),"denied","");
        context.manager=null;
        check(ClipboardAnswer.read(context,()->true),"denied","");
        System.out.println("Clipboard checks passed");
    }
}
