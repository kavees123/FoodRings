package app.foodrings.local;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** Match the on-device labels without an activity, sending at most one opted-in label. */
final class PhotoSearch {
    private PhotoSearch(){}
    interface Lookup {String search(String query);}
    static boolean needsName(JSONObject scan){
        JSONArray items=scan.optJSONArray("items");
        for(int i=0;items!=null&&i<items.length();i++){
            JSONObject x=items.optJSONObject(i);
            if(x!=null&&x.isNull("kcal"))return true;
        }
        return false;
    }
    private static String key(String v){
        return v.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+"," ");
    }
    static String enrich(JSONObject scan,JSONObject diary,InputStream vocabulary,Lookup network)throws Exception{
        return enrich(scan,diary,vocabulary,network,true);
    }
    static String enrich(JSONObject scan,JSONObject diary,InputStream vocabulary,Lookup network,boolean allowLookup)throws Exception{
        scan.put("lookupHandled",true);
        JSONArray items=scan.optJSONArray("items");
        if(items==null||items.length()==0){
            if(scan.optJSONArray("alternatives")!=null&&scan.optJSONArray("alternatives").length()>0)return "suggestions";
            if(scan.optString("error","").toLowerCase(Locale.ROOT).contains("unavailable"))return "error";
            return "none";
        }
        Map<String,Character> known=new HashMap<>();
        JSONObject prefs=diary==null?null:diary.optJSONObject("pref");
        boolean enabled=allowLookup&&prefs!=null&&Boolean.TRUE.equals(prefs.opt("autoNames"));
        if(needsName(scan)){
            try(BufferedReader reader=new BufferedReader(new InputStreamReader(vocabulary,StandardCharsets.UTF_8))){
                String line;
                while((line=reader.readLine())!=null){
                    if(line.length()>2&&line.charAt(1)=='\t')known.put(line.substring(2),line.charAt(0));
                }
            }
            JSONArray custom=diary==null?null:diary.optJSONArray("custom");
            for(int i=0;custom!=null&&i<custom.length();i++){
                JSONObject f=custom.optJSONObject(i);
                if(f!=null&&!f.isNull("kcal"))known.put(key(f.optString("name","")),'+');
            }
        }
        int found=0, missing=0;
        boolean suggestions=false;
        String first="";
        for(int i=0;i<items.length();i++){
            JSONObject x=items.optJSONObject(i);
            if(x==null)continue;
            String label=x.optString("name","").trim();
            if(label.isEmpty())continue;
            Character match=known.get(key(label));
            if(!x.isNull("kcal")||Character.valueOf('+').equals(match)){found++;continue;}
            if(Character.valueOf('~').equals(match))suggestions=true;
            if(missing++==0)first=label;
        }
        // Only a model label can be submitted. Never use hint, metadata, OCR or diary values.
        boolean failed=false;
        if(enabled&&first.matches("[\\p{L}][\\p{L}\\p{M} .,'()’\\-]{1,60}")
                &&!key(first).equals(key(scan.optString("hint","")))&&!Thread.currentThread().isInterrupted()){
            JSONObject result;
            try{ result=new JSONObject(network.search(first)); }
            catch(Exception unavailable){result=new JSONObject().put("error","Online lookup unavailable. Try another search.");}
            JSONArray choices=result.optJSONArray("results");
            if(choices!=null&&choices.length()>0)suggestions=true;
            failed=result.has("error");
            scan.put("publicLookup",new JSONObject().put("query",first).put("result",result));
        }
        if(found>0)return missing==0?"found":"partial";
        return suggestions?"suggestions":failed?"error":"none";
    }
}
