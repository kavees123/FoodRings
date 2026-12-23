package app.foodrings.local;

import org.json.JSONObject;
import java.util.TimeZone;
import java.util.Calendar;

/** Pure response fixtures. No network, Android context, files, or user data accessed. */
public final class NetworkChecks {
    private static int count;
    private static void check(boolean ok) {
        count++;
        if(!ok) throw new AssertionError("Case "+count);
    }
    private static JSONObject entry(String result) throws Exception {
        return new JSONObject(result).getJSONArray("items").getJSONObject(0);
    }
    private static String analyzeFixture(String raw)throws Exception{
        return FoodNetwork.parseVision(new JSONObject().put("success",true).put("response",raw));
    }
    private static String lookup(JSONObject product) throws Exception {
        return FoodNetwork.parseProduct(new JSONObject().put("status",1).put("product",product),"3017620422003");
    }
    public static void main(String[] args)throws Exception {
        check(FoodNetwork.validCode("3017620422003"));
        check(FoodNetwork.validCode("036000291452"));
        check(FoodNetwork.validCode("96385074"));
        check(FoodNetwork.validCode("10012345678902"));
        check(!FoodNetwork.validCode("3017620422004"));
        check(!FoodNetwork.validCode("30176204aa2003"));
        check(!FoodNetwork.validCode("000000000000"));
        check(!FoodNetwork.validCode("366"));
        long now=1_500_000_000_000L;
        check(FoodNetwork.retryAt("30",null,now)==now+30_000L);
        check(FoodNetwork.retryAt(null,"1500000120",now)==now+120_000L);
        check(FoodNetwork.retryAt("garbled",null,now)==0);
        Calendar date=Calendar.getInstance(TimeZone.getTimeZone("GMT"));
        date.clear();
        date.set(2026,11,21,20,45,0);
        check(FoodNetwork.retryAt("Mon, 21 Dec 2026 20:45:00 GMT",null,now)==date.getTimeInMillis());
        String one="{\"name\":\"Café &(soup)\",\"grams\":150,\"kcal\":195,\"protein\":4.5,\"fat\":0,\"carbs\":30,\"fiber\":0.4}";
        JSONObject food=entry(analyzeFixture("Here you go: "+(char)96+(char)96+(char)96+"json\n{\"items\":["+one+"]}\n"));
        check(food.getInt("grams")==150&&food.getDouble("protein")==4.5);
        check(food.getDouble("fibre")==0.4&&food.getInt("fat")==0);
        check(food.isNull("sodium")&&food.isNull("sugar"));
        check(food.getBoolean("estimated"));
        check(new JSONObject(analyzeFixture("["+one+","+one+"]")).getJSONArray("items").length()==2);
        check(new JSONObject(analyzeFixture("{\"items\":[]}")).has("error"));
        for(String bad:new String[]{"No result","{\"name\":\"meal\"}",one.replace("195","-10"),one.replace("150","0"),one.replace("195","5000")}) {
            boolean rejected=false;
            try {analyzeFixture(bad);}catch(Exception expected){rejected=true;}
            check(rejected);
        }
        JSONObject named=entry(analyzeFixture("{\"name\":\"hyderabadi biryani\",\"lookup\":\"chicken biryani\",\"grams\":null,\"kcal\":null}"));
        check(named.getString("lookup").equals("chicken biryani"));
        check(!named.has("grams")&&!named.has("kcal"));
        check(named.getBoolean("estimated")&&named.getString("source").equals("FreeAPI Vision"));
        JSONObject mixed=new JSONObject(analyzeFixture("{\"items\":[null,42,{},\"Masala dosa\",{\"name\":\"total\",\"kcal\":123},"
                +"{\"name\":\"bogus\",\"grams\":100,\"kcal\":9999},"+one+",{\"name\":\"curry\",\"grams\":\"133 g\"}]}"));
        check(mixed.getJSONArray("items").length()==3);
        check(mixed.getJSONArray("items").getJSONObject(0).getString("name").equals("Masala dosa"));
        check(mixed.getJSONArray("items").getJSONObject(1).getInt("kcal")==195);
        check(mixed.getJSONArray("items").getJSONObject(2).getInt("grams")==133);
        check(!mixed.getJSONArray("items").getJSONObject(2).has("kcal"));
        check(mixed.getString("warning").contains("missing foods"));
        food=entry(analyzeFixture("{\"foods\":[{\"food\":\"rice\",\"weight_g\":\"120 grams\",\"protein_g\":\"3.1 g\","
                +"\"fiber_g\":\"1.1\",\"carbohydrates\":27,\"sugars_g\":0.7,\"calories\":\"152 kcal\",\"sodium_mg\":\"85 mg\"}]}"));
        check(food.getString("name").equals("rice")&&food.getDouble("grams")==120);
        check(food.getDouble("protein")==3.1&&food.getDouble("fibre")==1.1);
        check(food.getInt("carbs")==27&&food.getDouble("sugar")==0.7&&food.getInt("kcal")==152);
        check(food.getInt("sodium")==85&&!food.has("fat"));
        food=entry(analyzeFixture("{\"name\":\"pasta\",\"calories\":430,\"carbs\":\"50-65 g\",\"fat\":\"12%\",\"sodium\":\"300 g\"}"));
        check(food.getInt("kcal")==430&&!food.has("grams"));
        check(!food.has("fat")&&!food.has("sodium")&&!food.has("carbs"));
        food=entry(analyzeFixture("{\"name\":\"rice\",\"grams\":100,\"protein\":60,\"carbs\":60,\"kcal\":480}"));
        check(food.getInt("grams")==100&&!food.has("kcal")&&!food.has("carbs")&&!food.has("protein"));
        check(entry(analyzeFixture("Dish: chicken korma")).getString("name").equals("chicken korma"));
        check(entry(analyzeFixture("[\"Gobi Manchurian\"]")).getString("name").equals("Gobi Manchurian"));
        for(String bad:new String[]{"[\"unknown\"]","[\"https://example.org/\"]","[{\"name\":\"no food detected\"}]",
                "{\"name\":\"Meal total calories\",\"lookup\":\"chicken and rice\",\"kcal\":600}",
                "[] broken [", "[\"rice\"", "[1,2,3,4,5,6,7,8,9,10,11,12,\"rice\"]",
                "{\"name\":\"rice\",\"grams\":5001}","{\"name\":\"rice\",\"kcal\":99999}",
                "{\"name\":\"rice\"}"+new String(new char[24000]).replace('\0','x')}) {
            boolean rejected=false;
            try {rejected=new JSONObject(analyzeFixture(bad)).has("error");}catch(org.json.JSONException expected){rejected=true;}
            check(rejected);
        }
        String backup=FoodNetwork.parseBackup(new JSONObject("{\"data\":[{\"label\":\"fried_rice\",\"confidences\":[{\"label\":\"fried_rice\",\"confidence\":0.21},{\"label\":\"risotto\",\"confidence\":0.18}]}]}"));
        check("fried rice".equals(entry(backup).getString("name")));
        check(!entry(backup).has("kcal")&&!entry(backup).has("grams"));
        check(new JSONObject(backup).getString("warning").startsWith("Low confidence"));
        check("risotto".equals(new JSONObject(backup).getJSONArray("alternatives").getString(0)));
        JSONObject nutrients=new JSONObject().put("energy-kcal_100g",539).put("sodium_100g",0.0428)
            .put("sodium_unit","mg").put("calcium_100g",0.134).put("vitamin-d_100g",0.0000041)
            .put("proteins_100g",6.3).put("sugars_100g",56.3).put("fiber_100g",0);
        JSONObject product=new JSONObject().put("code","03017620422003").put("product_name","Chocolate spread")
            .put("brands","Test brand").put("nutriments",nutrients);
        food=entry(lookup(product));
        check(food.getString("name").equals("Test brand Chocolate spread"));
        check(food.getDouble("kcal")==539&&food.getDouble("protein")==6.3&&food.getDouble("sugar")==56.3);
        check(food.getDouble("sodium")==42.8&&food.getDouble("calcium")==134&&food.getDouble("vitaminD")==4.1);
        check(food.isNull("fat")&&food.getDouble("fibre")==0);
        check(food.getString("unit").equals("100 g"));
        nutrients.remove("energy-kcal_100g");
        nutrients.put("energy_100g",418.4);
        nutrients.remove("sodium_100g");
        nutrients.put("salt_100g",1.25);
        product.put("product_quantity_unit","ml");
        food=entry(lookup(product));
        check(food.getDouble("kcal")==100&&food.getDouble("sodium")==500);
        check(food.getString("measure").equals("mL"));
        product.put("code","not valid");
        check(new JSONObject(lookup(product)).has("error"));
        check(new JSONObject(FoodNetwork.parseProduct(new JSONObject().put("status",0),"3017620422003")).has("error"));
        System.out.println("NetworkChecks passed "+count+" cases.");
    }
}
