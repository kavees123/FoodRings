package app.foodrings.local;

import java.util.*;
import java.io.*;
import org.json.*;

/** Exercises the actual service resolver, compiled label file and output hand-off. */
public final class PhotoSearchTest {
    static String file;
    static int count;
    static final List<String> sent = new ArrayList<>();
    static void check(boolean b){ if(!b)throw new AssertionError("At check "+(count+1));count++; }
    static JSONObject diary(boolean auto)throws Exception {
        return new JSONObject().put("pref", new JSONObject().put("autoNames",auto))
            .put("goals",new JSONObject().put("kcal",2200)).put("meals",new JSONArray().put("private diary data"));
    }
    static JSONObject meal(String... foods)throws Exception {
        JSONArray items=new JSONArray();
        for(String f:foods)items.put(new JSONObject().put("name",f));
        return new JSONObject().put("items",items).put("thumb","private data").put("hint","private hint");
    }
    static String run(JSONObject input,JSONObject prefs)throws Exception {
        sent.clear();
        try(InputStream stream=new FileInputStream(file)){
            String outcome=PhotoSearch.enrich(input,prefs,stream,q->{
                sent.add(q);
                if("Kitchen test".equals(q))throw new RuntimeException();
                if("No candidates".equals(q))return "{\"results\":[]}";
                return "{\"results\":[{\"name\":\"Test product\",\"kcal\":150,\"grams\":100}]}";
            });
            check(input.getBoolean("lookupHandled"));
            check(sent.size()<=1);
            return outcome;
        }
    }
    public static void main(String[] args)throws Exception{
        file=args[0];
        JSONObject yes=diary(true),no=diary(false);
        check(run(meal("Chicken korma"),yes).equals("found")&&sent.isEmpty());
        check(run(meal("Pizza","Banana"),yes).equals("found")&&sent.isEmpty());
        check(run(meal("Majboos"),no).equals("suggestions")&&sent.isEmpty());
        check(run(meal("Majboos"),null).equals("suggestions")&&sent.isEmpty());
        JSONObject scan=meal("Majboos","Test unknown");
        check(run(scan,yes).equals("suggestions")&&sent.equals(Arrays.asList("Majboos")));
        check(scan.getJSONObject("publicLookup").getString("query").equals("Majboos"));
        check(scan.getJSONObject("publicLookup").getJSONObject("result").getJSONArray("results").length()==1);
        check(run(meal("Pizza","Majboos"),yes).equals("partial")&&sent.equals(Arrays.asList("Majboos")));
        check(run(meal("牛乳"),yes).equals("suggestions")&&sent.equals(Arrays.asList("牛乳")));
        check(run(meal("Kitchen test"),yes).equals("error"));
        check(run(meal("No candidates"),yes).equals("none"));
        check(run(meal("Unknown dish").put("hint","Unknown dish"),yes).equals("none")&&sent.isEmpty());
        check(run(meal("user@example.com","Name of another"),yes).equals("none")&&sent.isEmpty());
        check(run(meal("https://food.invalid"),yes).equals("none")&&sent.isEmpty());
        check(run(meal("Food 1234567890"),yes).equals("none")&&sent.isEmpty());
        check(run(meal().put("error","No clear food match"),yes).equals("none")&&sent.isEmpty());
        check(run(meal().put("alternatives",new JSONArray().put("Milk")),yes).equals("suggestions")&&sent.isEmpty());
        JSONObject hasKcal=meal("Test curry");hasKcal.getJSONArray("items").getJSONObject(0).put("kcal",260);
        check(run(hasKcal,yes).equals("found")&&sent.isEmpty());
        yes.put("custom",new JSONArray().put(new JSONObject().put("name","Family recipe").put("kcal",213)));
        check(run(meal("Family recipe"),yes).equals("found")&&sent.isEmpty());
        System.out.println("Photo nutrition handoff passed "+count+" checks");
    }
}
