package app.foodrings.local;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.util.SizeF;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONObject;

public final class WidgetChecks {
    static int count;
    static void check(boolean ok) {
        count++;
        if (!ok) throw new AssertionError("Failed check " + count);
    }
    static String day(int calories) throws Exception {
        return new JSONObject().put("date",LocalDate.now().toString())
                .put("goals",new JSONObject().put("kcal",2000).put("protein",100).put("carbs",200))
                .put("kcal",calories).put("protein",27.6).put("fat",12)
                .put("partial",new JSONObject().put("protein",true)).toString();
    }

    public static void main(String[] args) throws Exception {
        Context c = new Context();
        AppWidgetManager host = AppWidgetManager.getInstance(c);
        host.options.sizes.add(null);
        host.options.sizes.add("bad");
        host.options.sizes.add(new SizeF(Float.NaN,Float.POSITIVE_INFINITY));
        host.options.sizes.add(new SizeF(308,130));
        host.options.sizes.add(new SizeF(650,360));
        host.options.sizes.add(new SizeF(82,1));
        host.options.sizes.add(new SizeF(380,150));

        check("ask".equals(new JSONObject(FoodWidget.config(c,0)).getString("shortcut")));
        check("ask".equals(new WidgetArt(c,day(900),"{\"shortcut\":\"bad input\"}").shortcut));
        FoodWidget.publish(c,new JSONObject(day(900)).put("carbs",84).toString());
        RemoteViews initial = host.visible.get(3);
        check(initial.desc.contains("Carbs 84 g") && initial.desc.contains("Ask AI"));
        check(initial.shortcut.extras.get("action").equals("ask"));
        check(initial.shortcut.extras.get("widgetId").equals(3));
        FoodWidget.configure(c,3,"{\"style\":\"rings\"}");
        FoodWidget.configure(c,4,"{\"style\":\"bars\",\"remaining\":true}");
        FoodWidget.publish(c,day(600));
        RemoteViews v=host.visible.get(3);
        check(v.desc.contains("600 kcal")&&v.bmp.words.contains("600 kcal"));
        check(v.desc.contains("≥27 g")&&v.bmp.words.contains("≥27 g"));
        check(v.desc.contains("Carbs — g"));
        check(host.visible.get(4).desc.contains("1,400 kcal"));
        check(host.visible.get(4).desc.contains("Protein — g"));
        check(v.bmp.pixels<=150000);
        int before=host.calls;
        FoodWidget.publish(c,day(600));
        check(host.calls==before+2);
        FoodWidget.publish(c,day(730));
        int beforeDrain=host.calls;
        Handler.runAll();
        check(host.calls==beforeDrain+2);
        check(host.visible.get(3).desc.contains("730 kcal"));
        check(host.visible.get(4).desc.contains("1,270 kcal"));
        host.maxPixels=48000;
        check(FoodWidget.refresh(c)==2);
        check(host.visible.get(3).bmp.pixels<=48000);
        host.maxPixels=0;
        check(FoodWidget.refresh(c)==2);
        check(host.visible.get(3).bmp==null&&host.visible.get(3).text.contains("730 kcal"));
        check(host.visible.get(3).shortcut.extras.get("action").equals("ask"));
        FoodWidget.configure(c,3,"{\"shortcut\":\"none\"}");
        check(host.visible.get(3).shortcut==null);
        FoodWidget.configure(c,3,"{\"style\":\"compact\",\"privacy\":true}");
        check(!host.visible.get(3).text.contains("730")&&!host.visible.get(3).desc.contains("27"));
        host.blockedId=3;
        FoodWidget.publish(c,day(910));
        check(FoodWidget.refresh(c)==-1);
        check(host.visible.get(4).text.contains("1,090 kcal"));
        host.blockedId=-1;
        host.maxPixels=150000;
        Handler.runAll();
        check(host.visible.get(3).bmp.words.contains("Open diary"));
        check(!host.visible.get(3).bmp.words.contains("910"));
        check(FoodWidget.config(c,3).contains("privacy")&&FoodWidget.config(c,4).contains("remaining"));
        FoodWidget.publish(c,new JSONObject(day(910)).put("date",LocalDate.now().minusDays(1).toString()).toString());
        check(host.visible.get(4).desc.contains("2,000 kcal"));
        for(int sdk : new int[]{28,31,35}) for(String style : new String[]{"orbit","rings","bars","compact","detailed"}) {
            Build.VERSION.SDK_INT=sdk;
            FoodWidget.configure(c,3,"{\"style\":\""+style+"\"}");
            FoodWidget.publish(c,day(1150));
            check(host.visible.get(3).shortcut.extras.get("action").equals("ask"));
            check(host.visible.get(3).bmp.words.contains("1,150"));
            check(host.visible.get(3).bmp.words.contains("≥27"));
            check(host.visible.get(3).bmp.pixels<=150000);
        }
        check("orbit".equals(new JSONObject(FoodWidget.config(c,0)).getString("style")));
        for(String action : new String[]{"ask","outside","screenshot","paste","voice","quickFav","water","search","favourites","photo","barcode","none"}){
            String json = new JSONObject().put("style","orbit").put("shortcut",action)
                    .put("favouriteId","toast1").toString();
            FoodWidget.configure(c,3,json);
            FoodWidget.publish(c,day(1270));
            RemoteViews placed=host.visible.get(3);
            check(placed.bmp.words.contains("1,270"));
            check(placed.bmp.words.contains("≥27"));
            if(action.equals("none"))check(placed.shortcut==null);
            else {
                check(placed.shortcut.extras.get("action").equals(action));
                check(action.equals("quickFav")==("toast1".equals(placed.shortcut.extras.get("favouriteId"))));
            }
            for(int height : new int[]{45,75,108,109,174,310})for(int width:new int[]{150,225,330,510}){
                android.graphics.Bitmap frame=new WidgetArt(c,day(1510),json).draw(width,height,150000);
                check(frame.words.contains("1,510")&&frame.pixels<=150000);
            }
        }
        FoodWidget.configure(c,3,new JSONObject().put("style","orbit").put("privacy",true).toString());
        check(host.visible.get(3).bmp.words.contains("Open diary")&&!host.visible.get(3).bmp.words.contains("1,270"));
        host.ids=new int[0];
        check(FoodWidget.refresh(c)==0);
        System.out.println("Widget host checks passed: " + count);
    }
}
