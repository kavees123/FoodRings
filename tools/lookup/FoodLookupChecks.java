package app.foodrings.local;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;
import org.json.JSONArray;

public final class FoodLookupChecks {
    static int checks;
    static void check(boolean test) {
        if (!test) throw new AssertionError("Check " + (checks+1));
        checks++;
    }
    private static JSONObject product(String code,String name,double kcal) throws Exception {
        return new JSONObject().put("code",code).put("product_name",name)
            .put("brands",new JSONArray().put("xx:Sample-brand"))
            .put("nutriments",new JSONObject().put("energy-kcal_100g",kcal)
            .put("sodium_100g",0.23).put("carbohydrates_100g",26).put("proteins_100g",13));
    }
    public static void main(String[] argv) throws Exception {
        check(FoodLookup.clean("  Crème  BRÛLÉE & apple  ").equals("crème brûlée apple"));
        check(FoodLookup.clean("apple&fields=private").equals("apple fields private"));
        check(FoodLookup.clean("no@example.org").isEmpty());
        check(FoodLookup.clean("https://example.org/name").isEmpty());
        check(FoodLookup.clean("3017620422003").isEmpty());
        check(FoodLookup.clean(null).isEmpty());
        check(new JSONObject(FoodLookup.search("   ")).has("error"));
        JSONArray hits=new JSONArray()
            .put(product("036000291452","Greek Yogurt",145))
            .put(product("3017620422003","Greek Yogurt",147)
               .put("countries",new JSONArray().put("en:canada")))
            .put(product("3017620422003","Greek Yogurt",147))
            .put(product("96385074","Other",103))
            .put(product("3017620422004","Greek Yogurt",100))
            .put(new JSONObject().put("code","10012345678902").put("product_name","Greek Yogurt"));
        JSONObject result=new JSONObject(FoodLookup.parse(new JSONObject().put("hits",hits),"greek yogurt"));
        check(result.getString("source").equals("Open Food Facts"));
        JSONArray list=result.getJSONArray("results");
        check(list.length()==2);
        JSONObject item=list.getJSONObject(0);
        check(item.getString("name").equals("Sample brand Greek Yogurt"));
        check(item.getDouble("grams")==100 && item.getDouble("kcal")==145);
        check(item.getDouble("carbs")==26 && item.getDouble("protein")==13);
        check(item.getDouble("sodium")==230);
        check(item.isNull("fat"));
        check(item.getString("barcode").equals("036000291452"));
        check(new JSONObject(FoodLookup.parse(new JSONObject().put("hits",new JSONArray()),"x")).getJSONArray("results").length()==0);
        check(list.getJSONObject(1).getString("matchNote").startsWith("Canada · "));
        JSONArray multilingual=new JSONArray()
            .put(product("036000291452","Greek Yogurt",145).put("product_name_en","Greek yogurt")
              .put("product_name_fr","Yaourt grec").put("product_name_es","Yogur griego")
              .put("product_name_ta","தயிர்").put("product_name_zh","酸奶"))
            .put(product("3017620422003","Greek Biscuits",147).put("product_name_fr","Biscuit grec"));
        JSONObject doc = new JSONObject().put("hits",multilingual);
        for(String q : new String[]{"Yaourt grec","Yogur griego","தயிர்","酸奶"}) {
            JSONArray choices = new JSONObject(FoodLookup.parse(doc,q)).getJSONArray("results");
            check(choices.length() == 1);
            check(choices.getJSONObject(0).getString("name").endsWith(q));
        }
        JSONArray wide=new JSONArray();
        for(int i=0;i<50;i++)wide.put("broken");
        wide.put(product("96385074","Käsespätzle",245));
        check(new JSONObject(FoodLookup.parse(new JSONObject().put("hits",wide),"kasespatzle"))
              .getJSONArray("results").length()==1);
        for (int idx=0; idx<argv.length; idx+=2) {
            JSONObject response=new JSONObject(new String(Files.readAllBytes(Paths.get(argv[idx+1])),StandardCharsets.UTF_8));
            JSONArray foods=new JSONObject(FoodLookup.parse(response,argv[idx])).getJSONArray("results");
            check(foods.length()>0 && foods.length()<=20);
            for (int i=0;i<foods.length();i++) {
                JSONObject f=foods.getJSONObject(i);
                check(f.getDouble("grams")==100 && f.getDouble("kcal")>=0);
                check(FoodNetwork.validCode(f.getString("barcode")));
            }
            System.out.println(argv[idx]+" -> "+foods.length()+" items; first: "+foods.getJSONObject(0).getString("name"));
        }
        System.out.println("Product lookup checks passed: "+checks);
    }
}
