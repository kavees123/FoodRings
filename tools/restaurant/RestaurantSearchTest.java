package app.foodrings.local;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import org.json.JSONArray;
import org.json.JSONObject;

/** Offline tests. Optional local fixture can be a public Photon GeoJSON response. */
public final class RestaurantSearchTest {
    private static int count;
    private static void check(boolean pass) {
        if (!pass) throw new AssertionError("Failed check " + (count+1));
        count++;
    }
    private static JSONObject place(String country, String kind, String value, String name) throws Exception {
        return new JSONObject().put("properties", new JSONObject().put("countrycode", country)
            .put("osm_key", kind).put("osm_value", value).put("name", name)
            .put("housenumber", "24").put("street", "Sample Street").put("city", "Toronto")
            .put("state", "Ontario").put("postcode","private_postcode"))
            .put("geometry", new JSONObject().put("coordinates","private_coordinates"));
    }
    public static void main(String[] args) throws Exception {
        check("A&W, Montréal".equals(RestaurantSearch.cleanQuery("  A&W,  Montréal  ")));
        check("7-Eleven".equals(RestaurantSearch.cleanQuery("7-Eleven")));
        check("St. John's".equals(RestaurantSearch.cleanQuery("St. John's")));
        for (String raw : new String[]{null, " ", "24.5554,-54.5554", "test@example.org",
                "https://example.org", "Phone 416 555 0000", "x?extra=true", "name\\store",
                "Test&countrycode=US", "<tag>", "1122334455"}) {
            check(RestaurantSearch.cleanQuery(raw).isEmpty());
            check(new JSONObject(RestaurantSearch.search(raw)).has("error"));
        }
        URI target = URI.create(RestaurantSearch.endpoint("A&W, Montréal"));
        check("https".equals(target.getScheme()));
        check("photon.komoot.io".equals(target.getHost()));
        check(target.getRawQuery().startsWith("q=A%26W%2C+Montr%C3%A9al&countrycode=CA&"));
        String query = "Pret A Manger, London, UK";
        URI global = URI.create(RestaurantSearch.endpoint(query, true));
        check("https".equals(global.getScheme()) && "photon.komoot.io".equals(global.getHost()));
        check(!global.getRawQuery().contains("countrycode="));
        check(!global.getRawQuery().contains("lat=") && !global.getRawQuery().contains("lon="));
        check(RestaurantSearch.endpoint(query, false).equals(RestaurantSearch.endpoint(query)));
        check(!RestaurantSearch.cacheKey(query, true).equals(RestaurantSearch.cacheKey(query, false)));
        check(RestaurantSearch.cacheKey(query, true).equals(RestaurantSearch.cacheKey("PRET A MANGER, LONDON, UK", true)));
        check(new JSONObject(RestaurantSearch.search("invalid@input", true)).has("error"));
        JSONArray body = new JSONArray().put(place("CA","amenity","restaurant","Lunch"))
                .put(place("ca","amenity","restaurant","Lunch"))
                .put(place("CA","shop","bakery","French Buns"))
                .put(place("CA","shop","convenience","Quick snacks"))
                .put(place("CA","amenity","cafe","  Café   Five  "))
                .put(place("CA","amenity","fast_food","Pita"))
                .put(place("CA","highway","service","Drive-Thru"))
                .put(place("US","amenity","fast_food","Out of Canada"))
                .put(place("CA","shop","clothes","Apparel"))
                .put(place("CA","amenity","restaurant","")).put(new JSONObject());
        String response = RestaurantSearch.parse(new JSONObject().put("features",body).toString());
        JSONObject parsed = new JSONObject(response);
        check(parsed.getString("source").contains("OpenStreetMap contributors"));
        JSONArray rows = parsed.getJSONArray("results");
        check(rows.length()==5);
        check(rows.getJSONObject(0).length()==2);
        check(rows.getJSONObject(0).getString("location").equals("24 Sample Street, Toronto, Ontario"));
        check(rows.getJSONObject(3).getString("name").equals("Café Five"));
        check(!response.contains("private_"));
        check(!response.contains("Apparel"));
        check(!response.contains("Out of Canada"));
        check(!response.contains("Drive-Thru"));
        JSONObject cafe = place("GB","amenity","cafe","Coffee shop");
        cafe.getJSONObject("properties").put("country","United Kingdom").put("state","England")
            .put("city","London").put("street","High Street");
        JSONObject bakery = place("fr","shop","bakery","Boulangerie");
        bakery.getJSONObject("properties").put("city","Paris").remove("state");
        JSONObject unnamed = place("","amenity","cafe","No country");
        JSONObject cityState = place("SG","shop","convenience","Quick shop");
        cityState.getJSONObject("properties").put("city","Singapore").put("country","Singapore").remove("state");
        JSONArray mixed = new JSONArray().put(cafe).put(bakery).put(cafe).put(unnamed)
            .put(place("CA","shop","bakery","French Buns")).put(cityState)
            .put(place("JP","highway","service","Wrong type"));
        String fixture = new JSONObject().put("features",mixed).toString();
        check(RestaurantSearch.parse(fixture).equals(RestaurantSearch.parse(fixture, false)));
        check(new JSONObject(RestaurantSearch.parse(fixture)).getJSONArray("results").length() == 1);
        String globalResult = RestaurantSearch.parse(fixture, true);
        JSONArray international = new JSONObject(globalResult).getJSONArray("results");
        check(international.length()==4);
        check(international.getJSONObject(0).getString("location").equals("24 High Street, London, England, United Kingdom"));
        check(international.getJSONObject(1).getString("location").endsWith("Paris, France"));
        check(international.getJSONObject(2).getString("location").endsWith("Toronto, Ontario, Canada"));
        check(international.getJSONObject(3).getString("location").equals("24 Sample Street, Singapore"));
        check(!globalResult.contains("private_") && !globalResult.contains("Wrong type"));
        for (int i=0; i<30; i++) body.put(place("ca","shop","supermarket","Food shop "+i));
        check(new JSONObject(RestaurantSearch.parse(new JSONObject().put("features",body).toString()))
                .getJSONArray("results").length()==12);
        check(new JSONObject(RestaurantSearch.parse("{\"features\":[]}")).getJSONArray("results").length()==0);
        System.out.println("Restaurant checks passed: "+count);
        if (args.length>=1) {
            String raw = new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8);
            boolean worldwide = args.length>1 && args[1].equals("--worldwide");
            JSONArray hits = new JSONObject(RestaurantSearch.parse(raw, worldwide)).getJSONArray("results");
            System.out.println("Fixture returned "+hits.length()+" matched places");
            for (int i=0;i<Math.min(3,hits.length());i++) System.out.println(hits.getJSONObject(i));
        }
    }
}
