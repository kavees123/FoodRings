package app.foodrings.local;

import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Run with a JDK and a host Android JSON jar, without Android or network access. */
public final class MealTimesTest {
    private static int checks;
    private static void check(boolean ok){
        checks++;if(!ok)throw new AssertionError("Failed "+checks);
    }
    private static JSONArray food(String day,String time) throws Exception{
        return new JSONArray().put(new JSONObject().put("date",day).put("time",time)
                .put("items",new JSONArray().put(new JSONObject().put("name","Oats"))));
    }
    private static void invalid(String json) throws Exception{
        try{new MealTimes(json);throw new AssertionError("Invalid settings accepted");}
        catch(JSONException expected){checks++;}
    }
    private static final ZoneId zone=ZoneId.of("America/Toronto");
    private static ZonedDateTime at(String iso){return java.time.LocalDateTime.parse(iso).atZone(zone);}
    private static ZonedDateTime date(long when){return Instant.ofEpochMilli(when).atZone(zone);}
    public static void main(String[] args) throws Exception{
        MealTimes off = new MealTimes(MealTimes.DEFAULTS);
        check(!off.active());
        String json=MealTimes.DEFAULTS.replace("false","true");
        MealTimes all=new MealTimes(json);
        check(all.active());
        invalid(json.replace("09:30","8:73"));
        invalid(json.replace("09:30","24:00"));
        invalid(json.replace("09:30","09:60"));
        invalid(json.replace("hours\":4","hours\":0"));
        invalid("{\"hours\":4,\"slots\":[]}");
        for(String broken:new String[]{null,"","1234","03:03:31","7:15","-5:50","12:6a","03:72"})check(MealTimes.minute(broken)<0);
        for(int m=0;m<1440;m++)check(MealTimes.minute(String.format(java.util.Locale.ROOT,"%02d:%02d",m/60,m%60))==m);
        String day="2026-12-21";
        ZonedDateTime now=at(day+"T09:30");
        long due=all.next(0,now.minusMinutes(3));
        check(date(due).equals(now));
        check(date(all.next(0,now)).equals(now.plusDays(1)));
        check(!off.due(0,now,due));
        check(!all.due(0,now.minusMinutes(1),due));
        check(all.due(0,now,due));
        check(all.due(0,now.plusMinutes(119),due));
        check(!all.due(0,now.plusMinutes(120),due));
        check(!all.due(0,now.plusDays(1),due));
        check(!all.due(1,now,due));
        check(!all.hasMeal(0,new JSONArray(),now));
        check(!all.hasMeal(0,food(day,"05:29"),now));
        check(all.hasMeal(0,food(day,"05:30"),now));
        check(all.hasMeal(0,food(day,"09:30"),now));
        check(!all.hasMeal(0,food(day,"09:31"),now));
        check(all.hasMeal(0,food(day,"09:49"),now.plusMinutes(19)));
        check(!all.hasMeal(0,food("2026-12-20","09:30"),now));
        check(!all.hasMeal(0,food("2026-12-22","09:30"),now));
        check(!all.hasMeal(1,food(day,"09:30"),at(day+"T14:00")));
        check(all.hasMeal(1,food(day,"12:40"),at(day+"T14:00")));
        JSONArray empty=food(day,"18:10");empty.getJSONObject(0).put("items",new JSONArray());
        check(!all.hasMeal(2,empty,at(day+"T20:00")));
        MealTimes early=new MealTimes(json.replace("09:30","01:30"));
        check(early.hasMeal(0,food(day,"00:01"),at(day+"T01:30")));
        check(!early.hasMeal(0,food("2026-12-20","23:02"),at(day+"T01:30")));
        MealTimes shortWindow=new MealTimes(json.replace("hours\":4","hours\":2"));
        check(!shortWindow.hasMeal(0,food(day,"07:29"),now));
        check(shortWindow.hasMeal(0,food(day,"07:30"),now));
        // The clock moves forward in March and repeats an hour in November.
        check(date(all.next(0,at("2026-03-07T10:00"))).equals(at("2026-03-08T09:30")));
        check(date(all.next(0,at("2026-10-31T10:00"))).equals(at("2026-11-01T09:30")));
        check(date(early.next(0,at("2026-11-01T01:30"))).equals(at("2026-11-02T01:30")));
        MealTimes spring=new MealTimes(json.replace("09:30","02:30"));
        long moved=spring.next(0,at("2026-03-07T04:00"));
        check(date(moved).equals(at("2026-03-08T03:30")));
        check(spring.due(0,date(moved),moved));
        System.out.println("Reminder schedule checks passed: "+checks);
    }
}
