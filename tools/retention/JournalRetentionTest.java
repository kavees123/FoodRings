package app.foodrings.local;

import java.time.LocalDate;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Host-side regression tests with synthetic diaries. No phone data or external calls. */
public final class JournalRetentionTest {
    private static int count;
    private static void check(boolean condition) {
        count++;
        if (!condition) throw new AssertionError("Failed check " + count);
    }

    private static JSONObject diary() throws JSONException {
        JSONObject goals = new JSONObject().put("kcal",2000).put("protein",130).put("carbs",210)
                .put("fat",67).put("sugar",80).put("sodium",2100).put("fibre",25);
        return new JSONObject().put("format","FoodRings1").put("goals",goals)
                .put("saved",new JSONArray()).put("meals",new JSONArray())
                .put("pref",new JSONObject().put("online",false).put("theme","dark"))
                .put("products",new JSONObject()).put("custom",new JSONArray())
                .put("rev","original");
    }
    private static JSONObject food(String name, int calories) throws JSONException {
        return new JSONObject().put("name",name).put("grams",125).put("unit","one bowl")
                .put("kcal",calories).put("protein",12.5).put("sodium",360).put("estimated",true)
                .put("vitaminB12",1.3).put("fat",JSONObject.NULL).put("source","Recipe")
                .put("foodCode",85).put("privateNote","remove this").put("thumb","TWFu");
    }
    private static JSONObject meal(LocalDate date, String id, int calories) throws JSONException {
        return new JSONObject().put("date",date.toString()).put("id",id).put("name","Breakfast")
                .put("restaurant","Corner shop").put("time","08:30").put("warning","Test meal")
                .put("thumb","TWFu").put("items",new JSONArray().put(food("Porridge",calories)));
    }
    private static void rejected(String s, LocalDate now) {
        try {
            JournalRetention.prepare(s,now);
            throw new AssertionError("Invalid diary accepted");
        } catch (JSONException expected) { count++; }
    }
    private static JSONObject prepare(JSONObject db, LocalDate now) throws JSONException {
        String clean = JournalRetention.prepare(db.toString(),now);
        check(clean.equals(JournalRetention.prepare(clean,now)));
        return new JSONObject(clean);
    }
    private static void boundaries(LocalDate now) throws JSONException {
        JSONObject db = diary();
        for (int days = 0; days < 13; days++) {
            db.getJSONArray("meals").put(meal(now.minusDays(days),"m"+days,300+days).put("name","Breakfast "+days));
        }
        JSONObject kept = prepare(db,now);
        check(!"original".equals(kept.getString("rev")));
        JSONArray meals = kept.getJSONArray("meals"), recent = kept.getJSONArray("recent");
        check(meals.length() == 7);
        check(meals.getJSONObject(6).getString("thumb").equals("TWFu"));
        check(recent.length() == 3);
        check(!recent.toString().contains("thumb") && !recent.toString().contains("privateNote"));
        for (int i = 0; i < 3; i++) {
            JSONObject r = recent.getJSONObject(i);
            check(r.length() == 4 && !r.has("date") && !r.has("time") && !r.has("id"));
            check(r.getString("expires").equals(now.plusDays(3-i).toString()));
            check(r.getString("name").equals("Breakfast "+(7+i)));
            JSONObject item = r.getJSONArray("items").getJSONObject(0);
            check(item.getInt("kcal") == 307+i && item.getDouble("protein") == 12.5);
            check(item.getBoolean("estimated") && item.getDouble("vitaminB12") == 1.3);
            check(item.getInt("sodium") == 360 && item.getInt("grams") == 125);
        }
        JSONObject tomorrow = prepare(kept,now.plusDays(1));
        check(tomorrow.getJSONArray("meals").length() == 6);
        check(tomorrow.getJSONArray("recent").getJSONObject(0).getString("name").equals("Breakfast 6"));
        check(!tomorrow.toString().contains("Breakfast 9"));
        JSONObject after = prepare(tomorrow,now.plusDays(10));
        check(after.getJSONArray("meals").length() == 0 && after.getJSONArray("recent").length() == 0);
        check(!after.toString().contains("TWFu"));
    }
    public static void main(String[] args) throws JSONException {
        LocalDate now = LocalDate.of(2026,12,21);
        boundaries(now);
        boundaries(LocalDate.of(2026,3,12));  // North American spring DST transition
        boundaries(LocalDate.of(2026,11,5));  // North American autumn DST transition
        boundaries(LocalDate.of(2024,3,7));   // leap day
        boundaries(LocalDate.of(2026,1,3));   // year boundary
        JSONObject db = diary();
        db.getJSONArray("saved").put(meal(now.minusYears(1),"star",145));
        db.getJSONArray("custom").put(food("My yogurt",120));
        db.getJSONObject("products").put("12345678",food("My barcode",240));
        JSONObject kept = prepare(db,now);
        JSONObject fav = kept.getJSONArray("saved").getJSONObject(0);
        check(fav.getString("id").equals("star") && fav.getString("name").equals("Breakfast"));
        check(fav.length() == 4 && !fav.has("date") && !fav.has("time") && !fav.has("thumb"));
        check(!fav.toString().contains("privateNote") && !fav.toString().contains("thumb"));
        check(fav.getJSONArray("items").getJSONObject(0).getInt("kcal") == 145);
        check(prepare(kept,now.plusYears(4)).getJSONArray("saved").length() == 1);
        for (String key : new String[]{"custom","products","goals","pref"})
            check(db.get(key).toString().equals(kept.get(key).toString()));

        db = diary();
        JSONArray meals = db.getJSONArray("meals");
        meals.put(meal(now.minusDays(9),"abc",119));
        meals.put(meal(now.minusDays(7),"b",125).put("name","  BREAKFAST   ").put("restaurant","corner  Shop"));
        meals.put(meal(now.minusDays(7),"c",127).put("time","10:05"));
        meals.put(meal(now.minusDays(7),"d",129).put("time","10:05"));
        meals.put(meal(now.minusDays(8),"e",130).put("restaurant","Another shop"));
        meals.put(meal(now.minusDays(9),"f",131).put("name","Dinner"));
        JSONArray recent = prepare(db,now).getJSONArray("recent");
        check(recent.length()==3);
        check(recent.getJSONObject(0).getJSONArray("items").getJSONObject(0).getInt("kcal")==129);
        check(recent.getJSONObject(2).getString("name").equals("Dinner"));

        db = diary();
        db.getJSONArray("meals").put(meal(now.plusDays(2),"later",130));
        check(prepare(db,now).getJSONArray("meals").length() == 1);
        rejected("{}",now);
        rejected(diary()+" garbage",now);
        rejected(diary().put("meals",JSONObject.NULL).toString(),now);
        rejected(diary().put("format","FutureFormat").toString(),now);
        db = diary();
        JSONObject bad = meal(now.minusYears(2),"old",100);
        db.getJSONArray("meals").put(bad);
        bad.put("date","2026-02-29");
        rejected(db.toString(),now);
        bad.put("date","2025-04-01").put("time","75:32");
        rejected(db.toString(),now);
        bad.put("time","16:15").getJSONArray("items").getJSONObject(0).put("kcal",-1);
        rejected(db.toString(),now);
        db = diary();
        JSONArray completed = new JSONArray(), drinks = new JSONArray();
        for(int day : new int[]{9,7,6,0}){
            String date = now.minusDays(day).toString();
            completed.put(date);
            drinks.put(new JSONObject().put("date",date).put("id","water"+day)
               .put("time","12:15").put("ml",250));
        }
        db.put("completeDays",completed).put("drinks",drinks);
        JSONObject latest = prepare(db,now);
        check(latest.getJSONArray("drinks").length()==2);
        check(latest.getJSONArray("completeDays").length()==2);
        check(latest.getJSONArray("drinks").getJSONObject(0).getString("id").equals("water6"));
        check(prepare(latest,now.plusDays(7)).getJSONArray("drinks").length()==0);
        check(prepare(latest,now.plusDays(7)).getJSONArray("completeDays").length()==0);
        drinks.getJSONObject(3).put("ml",-1);
        rejected(db.toString(),now);
        JSONObject a = diary().put("drinks",new JSONArray()).put("recent",new JSONArray());
        a.getJSONArray("meals").put(meal(now,"a",230));
        a.getJSONArray("drinks").put(new JSONObject().put("id","w1").put("ml",250)
            .put("date",now.toString()).put("time","08:31"));
        String original=a.toString();
        check(prepare(new JSONObject(JournalRetention.protectTransfer("",original,"")),now).getJSONArray("meals").length()==1);
        JSONObject b = new JSONObject(original);
        b.getJSONArray("meals").getJSONObject(0).put("name","Incorrect replacement");
        b.getJSONArray("drinks").getJSONObject(0).put("ml",777);
        b.getJSONArray("meals").put(meal(now,"b",320));
        String post = JournalRetention.protectTransfer(original,b.toString(),"original");
        JSONObject combined=prepare(new JSONObject(post),now);
        check(combined.getJSONArray("meals").length()==2);
        check(combined.getJSONArray("meals").getJSONObject(0).getString("name").equals("Breakfast"));
        check(combined.getJSONArray("meals").getJSONObject(0).getString("thumb").equals("TWFu"));
        check(combined.getJSONArray("drinks").getJSONObject(0).getInt("ml")==250);
        try {
            JournalRetention.protectTransfer(original,b.toString(),"stale");
            throw new AssertionError("Accepted a stale preview");
        } catch(JSONException expected) {count++;}
        b.getJSONArray("meals").put(meal(now,"b",410));
        try {
            JournalRetention.protectTransfer(original,b.toString(),"original");
            throw new AssertionError("Duplicate import");
        } catch(JSONException expected) {count++;}
        b.put("meals",new JSONArray());
        try {
            JournalRetention.protectTransfer(original,b.toString(),"original");
            throw new AssertionError("Removed existing meal");
        } catch(JSONException expected) {count++;}
        b=new JSONObject(original).put("drinks",new JSONArray());
        try {
            JournalRetention.protectTransfer(original,b.toString(),"original");
            throw new AssertionError("Removed existing drink");
        } catch(JSONException expected) {count++;}
        System.out.println("Journal retention checks passed: " + count);
    }
}
