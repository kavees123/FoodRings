package app.foodrings.local;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Name searches only, opt-in on the caller side. Run on a worker. No photos, meal records, or location. */
public final class FoodLookup {
    private FoodLookup() {}
    private static final String PROVIDER = "Open Food Facts";
    private static final String SERVER = "https://search.openfoodfacts.org/search?q=";
    private static final int CANDIDATES = 60;
    private static final int RESULT_LIMIT = 20;
    // A fixed, common language list avoids sending device locale, country or GPS.
    private static final String[] LANGS = "en fr es de it pt nl pl tr ar hi ta ja ko zh ru".split(" ");
    private static final String FIELDS = fields();
    private static String fields() {
        StringBuilder params = new StringBuilder();
        for (String lang : LANGS) params.append("&langs=").append(lang);
        params.append("&page_size=").append(CANDIDATES).append("&fields=code,product_name");
        for (String lang : LANGS) params.append(",product_name_").append(lang);
        return params.append(",brands,nutriments,serving_size,quantity,product_quantity_unit,countries").toString();
    }
    // A socket timeout alone cannot bound DNS, redirects or repeated slow reads.
    // No pending queue and no more than two requests in progress at a time.
    private static final ThreadPoolExecutor IO = new ThreadPoolExecutor(0, 2, 15, TimeUnit.SECONDS,
            new SynchronousQueue<Runnable>(), task -> {
                Thread t = new Thread(task, "FoodRings-products");
                t.setDaemon(true);
                return t;
            });
    private static final int MAX_BYTES = 256 * 1024;
    private static final ArrayDeque<Long> requests = new ArrayDeque<>();
    private static final LinkedHashMap<String, Cached> answers = new LinkedHashMap<>();
    private static long resumeAt;

    private static final class Cached {
        final long saved;
        final String data;
        Cached(String data, long saved) { this.data = data; this.saved = saved; }
    }
    private static String error(String message) {
        return "{\"error\":" + JSONObject.quote(message) + "}";
    }

    static String clean(String text) {
        if (text == null || text.length() > 100 || text.contains("@") || text.contains("://")
                || text.matches("(?s).*\\d{7,}.*")) return "";
        String q = text.replaceAll("[^\\p{L}\\p{N}\\p{M} ]", " ").replaceAll(" +", " ").trim();
        return q.length() >= 2 && q.length() <= 80 && q.matches(".*\\p{L}.*")
                ? q.toLowerCase(Locale.ROOT) : "";
    }

    private static String flat(String name) {
        // Fold Latin accents while retaining the vowel signs in South Asian scripts.
        return Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("[\\u0300-\\u036f]", "")
                .toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}\\p{M}]+", " ").trim();
    }

    private static String label(Object raw) {
        if (!(raw instanceof String)) return "";
        String s = (String)raw;
        return s.substring(0, Math.min(128, s.length()))
                .replaceAll("[^\\p{L}\\p{N}\\p{M} ,.'()+%/-]", " ").replaceAll(" +", " ").trim();
    }

    private static int rank(String candidate, String brand, String phrase, String[] terms) {
        if (candidate.isEmpty()) return -1;
        String name = flat(candidate), whole = brand.isEmpty() ? name : brand + " " + name;
        if (name.equals(phrase) || whole.equals(phrase)) return 300;
        if ((" " + whole + " ").contains(" " + phrase + " ")) return 240;
        if (whole.contains(phrase)) return 190;
        int matched = 0, total = 0;
        String padded = " " + whole + " ";
        for (String word : terms) {
            if (word.length() < 2 || " a la le de du del et and the of with con ".contains(" " + word + " ")) continue;
            total++;
            if (padded.contains(" " + word + " ")) matched++;
        }
        if (matched == 0 || matched * 2 <= total) return -1;
        return 130 * matched / total;
    }

    private static String market(JSONObject record) {
        JSONArray countries = record.optJSONArray("countries");
        if (countries == null) return "";
        for (int i = 0; i < Math.min(8, countries.length()); i++) {
            String place = label(countries.optString(i).replaceFirst("^[a-z]{2}:", "")).replace('-', ' ');
            if (!place.isEmpty() && place.length() <= 40 && !place.equals("world")) {
                return Character.toUpperCase(place.charAt(0)) + place.substring(1) + " · ";
            }
        }
        return "";
    }

    private static final class Hit {
        final JSONObject data;
        final int score;
        Hit(JSONObject data, int score) { this.data = data; this.score = score; }
    }

    static String parse(JSONObject response, String query) throws JSONException {
        JSONArray hits = response.getJSONArray("hits");
        String phrase = flat(query);
        String[] words = phrase.split(" ");
        ArrayList<Hit> ranked = new ArrayList<>();
        for (int i = 0; i < Math.min(hits.length(), CANDIDATES); i++) {
            JSONObject p = hits.optJSONObject(i);
            if (p == null || p.optJSONObject("nutriments") == null) continue;
            String code = p.optString("code", "");
            if (!FoodNetwork.validCode(code)) continue;
            JSONArray brands = p.optJSONArray("brands");
            String brand = brands == null ? p.optString("brands", "") : brands.optString(0, "");
            brand = label(brand.replaceFirst("^[a-z]{2}:", "").replace('-', ' '));
            final String brandKey = flat(brand);
            // The translated field matching the search may differ from the
            // English or primary label. Pick the most relevant actual label.
            String best = "";
            int score = -1;
            for (int k = -1; k < LANGS.length; k++) {
                String name = label(p.opt(k < 0 ? "product_name" : "product_name_" + LANGS[k]));
                int value = rank(name, brandKey, phrase, words);
                if (value > score) { score = value; best = name; }
                if (score == 300) break;
            }
            if (score < 0) continue;
            if (!brandKey.isEmpty() && !flat(best).contains(brandKey)) best = label(brand + " " + best);
            JSONObject record = new JSONObject().put("code", code).put("product_name", best)
                    .put("nutriments", p.getJSONObject("nutriments"));
            for (String field : new String[]{"product_quantity_unit", "quantity", "serving_size"})
                if (p.opt(field) instanceof String) record.put(field, label(p.opt(field)));
            String parsed = FoodNetwork.parseProduct(new JSONObject().put("product", record), code);
            JSONArray products = new JSONObject(parsed).optJSONArray("items");
            if (products == null || products.length() == 0) continue;
            JSONObject found = products.getJSONObject(0);
            found.put("name", best);
            for (String key : new String[]{"protein", "carbs", "fat"})
                if (!found.isNull(key)) score += 3;
            found.put("matchNote", market(p) + "Barcode " + code);
            ranked.add(new Hit(found, score));
        }
        ranked.sort((a, b) -> Integer.compare(b.score, a.score));
        JSONArray results = new JSONArray();
        Set<String> codes = new HashSet<>();
        Set<String> portions = new HashSet<>();
        for (Hit hit : ranked) {
            JSONObject item = hit.data;
            String identity = flat(item.getString("name")) + "|" + item.getString("measure")
                    + "|" + item.getString("kcal") + "|" + item.optString("protein")
                    + "|" + item.optString("carbs") + "|" + item.optString("fat");
            if (codes.add(item.getString("barcode")) && portions.add(identity)) results.put(item);
            if (results.length() == RESULT_LIMIT) break;
        }
        return new JSONObject().put("source", PROVIDER).put("results", results).toString();
    }

    private static JSONObject read(HttpsURLConnection c) throws IOException, JSONException {
        if (c.getContentLengthLong() > MAX_BYTES) throw new IOException();
        long start = System.nanoTime();
        try (InputStream in = c.getInputStream(); ByteArrayOutputStream buffer = new ByteArrayOutputStream()) {
            byte[] part = new byte[8192];
            int n;
            while ((n = in.read(part)) >= 0) {
                if (Thread.currentThread().isInterrupted() || buffer.size() + n > MAX_BYTES || System.nanoTime() - start > 8_000_000_000L)
                    throw new IOException();
                buffer.write(part, 0, n);
            }
            String raw = new String(buffer.toByteArray(), StandardCharsets.UTF_8);
            int depth = 0;
            boolean inside = false;
            for (int i = 0; i < raw.length(); i++) {
                char ch = raw.charAt(i);
                if (inside && ch == '\\') { i++; continue; }
                if (ch == '"') inside = !inside;
                if (inside) continue;
                if (ch == '[' || ch == '{') depth++;
                if (ch == ']' || ch == '}') depth--;
                if (depth < 0 || depth > 20) throw new IOException();
            }
            if (depth != 0 || inside) throw new IOException();
            return new JSONObject(raw);
        }
    }

    static synchronized void forget(){answers.clear();}
    public static String search(String query) {
        return search(query,false,PrivacyLog.permit());
    }
    static String search(String query,boolean fromPhoto,long permit) {
        String q = clean(query);
        if (q.isEmpty()) return error("Enter a food or brand name from 2 to 80 characters.");
        if (!PrivacyLog.allowed(permit)) return error("Offline only. Use local matches or enter the food manually.");
        Future<String> job;
        synchronized (FoodLookup.class) {
            long now = System.currentTimeMillis();
            Cached cached = answers.get(q);
            if (cached != null && now >= cached.saved && now - cached.saved < 900000L) return cached.data;
            while (!requests.isEmpty() && now - requests.peekFirst() >= 60000L) requests.removeFirst();
            if (now < resumeAt || requests.size() >= 10)
                return error("Product search is temporarily limited. Try again later or use a local match.");
            try {
                job = IO.submit(() -> fetch(q,fromPhoto,permit));
                requests.addLast(now);
            } catch (RejectedExecutionException busy) {
                return error("Another product search is still running. Please wait or use a local match.");
            }
        }
        try {
            return job.get(12, TimeUnit.SECONDS);
        } catch (InterruptedException interrupted) {
            job.cancel(true);
            Thread.currentThread().interrupt();
            return error("Product search cancelled.");
        } catch (TimeoutException timeout) {
            job.cancel(true);
            return error("Online search timed out. Try local search or the package label.");
        } catch (Exception failed) {
            return error("Online products are temporarily unavailable. Try local search.");
        }
    }

    private static String fetch(String q,boolean fromPhoto,long permit) {
        HttpsURLConnection connection = null;
        PrivacyLog.Ticket ticket=null;
        try {
            String name = URLEncoder.encode(q, "UTF-8").replace("+", "%20");
            connection = (HttpsURLConnection) URI.create(SERVER + name + FIELDS).toURL().openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(4000);
            connection.setReadTimeout(6500);
            connection.setUseCaches(false);
            connection.setRequestProperty("Accept", "application/json");
            connection.setRequestProperty("User-Agent", "FoodRings/1.8 (Android personal food diary)");
            ticket=PrivacyLog.start(connection,fromPhoto?"Photo label lookup":"Food lookup",q,permit);
            ticket.check();
            int status = connection.getResponseCode();
            if (status == 429 || status == 503) {
                long time = System.currentTimeMillis();
                long retry = FoodNetwork.retryAt(connection.getHeaderField("Retry-After"),
                        connection.getHeaderField("X-RateLimit-Reset"), time);
                synchronized (FoodLookup.class) {
                    resumeAt = Math.max(resumeAt, Math.max(time + 60000L, retry));
                }
                return error("Open Food Facts is busy. Try a local match or retry later.");
            }
            if (status != 200) throw new IOException();
            JSONObject response=read(connection);
            ticket.check();
            ticket.success();
            String result = parse(response, q);
            synchronized (FoodLookup.class) {
                if(!PrivacyLog.allowed(permit))return error("Product search cancelled.");
                answers.put(q, new Cached(result, System.currentTimeMillis()));
                if (answers.size() > 16) answers.remove(answers.keySet().iterator().next());
            }
            return result;
        } catch (Exception | StackOverflowError ignored) {
            return error("Online products unavailable. Try local search, a barcode or a nutrition label.");
        } finally {
            if (ticket!=null) ticket.close();
            if (connection != null) connection.disconnect();
        }
    }
}
