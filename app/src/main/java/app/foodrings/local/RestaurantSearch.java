package app.foodrings.local;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Occasional explicit searches only. No keystroke, background or photo requests. */
public final class RestaurantSearch {
    private RestaurantSearch() {}
    private static final String URL = "https://photon.komoot.io/api/?q=";
    private static final String FILTER = "&lang=en&limit=20"
            + "&osm_tag=amenity:restaurant&osm_tag=amenity:fast_food&osm_tag=amenity:cafe"
            + "&osm_tag=amenity:food_court&osm_tag=amenity:ice_cream&osm_tag=amenity:pub"
            + "&osm_tag=amenity:bar&osm_tag=shop";
    private static final Set<String> DINING = new HashSet<>(Arrays.asList(
            "restaurant", "fast_food", "cafe", "food_court", "ice_cream", "bar", "pub"));
    private static final Set<String> STORES = new HashSet<>(Arrays.asList(
            "bakery", "convenience", "supermarket", "grocery", "greengrocer", "butcher",
            "deli", "pastry", "confectionery", "coffee", "tea", "chocolate", "farm", "dairy",
            "seafood", "ice_cream", "frozen_food", "cheese", "health_food", "food", "beverages"));
    private static final String SOURCE = "Photon · © OpenStreetMap contributors (ODbL)";
    private static final int MAX_BYTES = 96 * 1024;
    private static final LinkedHashMap<String, String> cache = new LinkedHashMap<>();
    private static long cacheStarted, nextSearch;
    private static boolean throttled;

    static String cleanQuery(String raw) {
        if (raw == null || raw.length() > 100 || raw.matches("(?s).*[@:/=?#<>\\\\].*")) return "";
        String q = raw.replaceAll("[^\\p{L}\\p{M}\\p{N} .,‘’'&()–+\\-]", " ")
                .replaceAll("\\s+", " ").trim();
        // Reject digit-heavy text such as phone numbers or explicit coordinates.
        if (q.length() < 2 || !q.matches(".*\\p{L}.*") || q.replaceAll("[^\\p{N}]", "").length() > 6)
            return "";
        return q;
    }
    static String endpoint(String q) throws IOException {
        return endpoint(q, false);
    }
    static String endpoint(String q, boolean worldwide) throws IOException {
        return URL + URLEncoder.encode(q, "UTF-8") + (worldwide ? "" : "&countrycode=CA") + FILTER;
    }
    static String cacheKey(String q, boolean worldwide) {
        return (worldwide ? "world:" : "ca:") + q.toLowerCase(Locale.ROOT);
    }
    private static String field(JSONObject p, String key) {
        Object value = p.opt(key);
        if (!(value instanceof String)) return "";
        String text = ((String)value).replaceAll("[<>\\p{C}]", " ").replaceAll("\\s+", " ").trim();
        return text.length() > 100 ? "" : text;
    }
    static String parse(String raw) throws JSONException {
        return parse(raw, false);
    }
    static String parse(String raw, boolean worldwide) throws JSONException {
        JSONArray features = new JSONObject(raw).getJSONArray("features"), results = new JSONArray();
        HashSet<String> seen = new HashSet<>();
        for (int i = 0; i < features.length() && results.length() < 12; i++) {
            JSONObject feature = features.optJSONObject(i);
            JSONObject p = feature == null ? null : feature.optJSONObject("properties");
            if (p == null) continue;
            String code = field(p, "countrycode");
            if (!worldwide && !"CA".equalsIgnoreCase(code)) continue;
            String key = field(p, "osm_key"), value = field(p, "osm_value");
            if (!("amenity".equals(key) && DINING.contains(value))
                    && !("shop".equals(key) && STORES.contains(value))) continue;
            String name = field(p, "name");
            if (name.isEmpty()) continue;
            String street = field(p, "street"), city = field(p, "city"), state = field(p, "state");
            if (city.isEmpty()) city = field(p, "district");
            if (city.isEmpty()) city = field(p, "county");
            if (!street.isEmpty()) street = (field(p, "housenumber") + " " + street).trim();
            else street = field(p, "locality");
            String location = "";
            for (String part : new String[]{street, city, state}) {
                if (!part.isEmpty() && !part.equalsIgnoreCase(location))
                    location += (location.isEmpty() ? "" : ", ") + part;
            }
            if (worldwide) {
                String country = field(p, "country");
                if (country.isEmpty() && code.matches("[A-Za-z]{2}"))
                    country = new Locale.Builder().setRegion(code).build().getDisplayCountry(Locale.ENGLISH);
                if (country.isEmpty()) continue;
                if (location.isEmpty()) location = country;
                else if (!country.equalsIgnoreCase(location) && !country.equalsIgnoreCase(state)
                        && !(state.isEmpty() && country.equalsIgnoreCase(city)))
                    location += ", " + country;
            } else if (location.isEmpty()) location = "Canada";
            if (seen.add((name + "\n" + location).toLowerCase(Locale.ROOT)))
                results.put(new JSONObject().put("name", name).put("location", location));
        }
        return new JSONObject().put("results", results).put("source", SOURCE).toString();
    }
    private static String error(String detail) {
        return "{\"error\":" + JSONObject.quote(detail) + "}";
    }

    /** Call on a worker. Only the submitted search term and scope enter the privacy log. */
    static synchronized void forget(){cache.clear();}
    public static String search(String query) {
        return search(query, false);
    }
    public static String search(String query, boolean worldwide) {
        return search(query,worldwide,PrivacyLog.permit());
    }
    static String search(String query, boolean worldwide,long permit) {
        String q = cleanQuery(query);
        if (q.isEmpty()) return error(worldwide
                ? "Enter a restaurant or food store name and optionally a city and country."
                : "Enter a restaurant or food store name and optionally a Canadian city.");
        if(!PrivacyLog.allowed(permit))return error("Offline only. Choose a saved restaurant or enter the name manually.");
        String key=cacheKey(q, worldwide);
        synchronized (RestaurantSearch.class) {
            long now = System.nanoTime();
            if (cache.isEmpty() || now - cacheStarted >= TimeUnit.HOURS.toNanos(1)) {
                cache.clear();
                cacheStarted = now;
            }
            String cached = cache.get(key);
            if (cached != null) return cached;
            if (throttled && nextSearch - now > 0)
                return error("Place search is paused. Try again later or enter a restaurant name manually.");
            nextSearch = now + TimeUnit.SECONDS.toNanos(4);
            throttled = true;
        }
        HttpsURLConnection h = null;
        PrivacyLog.Ticket ticket=null;
        try {
            h = (HttpsURLConnection)URI.create(endpoint(q, worldwide)).toURL().openConnection();
            h.setInstanceFollowRedirects(false);
            h.setUseCaches(false);
            h.setConnectTimeout(6500);
            h.setReadTimeout(8500);
            h.setRequestProperty("Accept", "application/json");
            h.setRequestProperty("User-Agent", "FoodRings/1.8 (Android personal nutrition diary)");
            ticket=PrivacyLog.start(h,worldwide?"Worldwide place search":"Canadian place search",q,permit);
            ticket.check();
            int status = h.getResponseCode();
            if (status == 429 || status == 503) {
                long pause = Math.max(60L, h.getHeaderFieldInt("Retry-After", 600));
                synchronized(RestaurantSearch.class){nextSearch = System.nanoTime() + TimeUnit.SECONDS.toNanos(pause);}
                return error("Place search is busy. Try later or enter the restaurant name manually.");
            }
            if (status != 200 || h.getContentLengthLong() > MAX_BYTES) throw new IOException();
            try (InputStream in = h.getInputStream(); ByteArrayOutputStream buf = new ByteArrayOutputStream()) {
                byte[] chunk = new byte[4096];
                int n;
                while ((n = in.read(chunk)) != -1) {
                    ticket.check();
                    if (buf.size() + n > MAX_BYTES) throw new IOException();
                    buf.write(chunk, 0, n);
                }
                ticket.check();
                ticket.success();
                String results = parse(new String(buf.toByteArray(), StandardCharsets.UTF_8), worldwide);
                synchronized(RestaurantSearch.class){
                    if(!PrivacyLog.allowed(permit))return error("Place search cancelled.");
                    if (cache.size() >= 24) cache.remove(cache.keySet().iterator().next());
                    cache.put(key, results);
                    return results;
                }
            }
        } catch (Exception | StackOverflowError failure) {
            return error("Could not search places. Check your connection or enter a restaurant name manually.");
        } finally {
            if (ticket!=null) ticket.close();
            if (h != null) h.disconnect();
        }
    }
}
