package app.foodrings.local;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

/** Pure calendar-day policy, shared by local storage, migration and restore. */
final class JournalRetention {
    private JournalRetention() {}
    static final int HISTORY_DAYS = 7;
    private static final int REPEAT_DAYS = 10;
    private static final String[] NUTRIENTS = (
        "kcal protein carbs fat fibre sugar sodium satFat transFat monoFat polyFat addedSugar "
        + "cholesterol potassium calcium iron magnesium phosphorus zinc vitaminA vitaminB1 "
        + "vitaminB2 vitaminB3 vitaminB5 vitaminB6 vitaminB12 vitaminC vitaminD vitaminE "
        + "vitaminK folate caffeine water grams"
    ).split(" ");
    private static final String[] DESCRIPTION = {
        "name", "restaurant", "source", "unit", "measure", "servingNote"
    };

    /** Compare against the revision which was actually previewed. Keep
     * all local meals and water entries, including any earlier edits.
     * Only previously unseen IDs are allowed beyond the original lists. */
    static String protectTransfer(String stored, String proposed, String expectedRev) throws JSONException {
        JSONObject before = stored.isEmpty() ? new JSONObject() : new JSONObject(stored);
        require(before.optString("rev","").equals(expectedRev));
        JSONObject after = new JSONObject(proposed);
        for (String key : new String[]{"meals", "drinks"}) {
            JSONArray local = before.optJSONArray(key);
            JSONArray updated = after.getJSONArray(key);
            int n = local == null ? 0 : local.length();
            require(updated.length() >= n);
            Set<String> ids = new HashSet<>();
            for (int i=0; i<updated.length(); i++) {
                String id = text(updated.getJSONObject(i), "id");
                require(ids.add(id));
                if (i<n) {
                    require(id.equals(text(local.getJSONObject(i), "id")));
                    updated.put(i, local.getJSONObject(i));
                }
            }
        }
        return after.toString();
    }

    static LocalDate firstDay(LocalDate today) {
        return today.minusDays(HISTORY_DAYS - 1);
    }

    private static void require(boolean valid) throws JSONException {
        if (!valid) throw new JSONException("Invalid FoodRings diary");
    }

    private static LocalDate date(JSONObject x, String field) throws JSONException {
        String value = x.getString(field);
        require(value.length() == 10);
        try {
            return LocalDate.parse(value);
        } catch (DateTimeException badDate) {
            throw new JSONException("Invalid calendar date");
        }
    }

    private static String text(JSONObject x, String field) throws JSONException {
        require(x.opt(field) instanceof String);
        return x.getString(field);
    }

    private static double number(Object value) throws JSONException {
        require(value instanceof Number);
        double n = ((Number) value).doubleValue();
        require(Double.isFinite(n) && n >= 0);
        return n;
    }

    /** Only fields needed to identify, edit, scale and total a serving may survive. */
    private static JSONObject food(JSONObject source, boolean copy) throws JSONException {
        JSONObject result = copy ? new JSONObject() : null;
        require(text(source, "name").length() <= 400);
        require(number(source.get("kcal")) <= 1000000);
        for (String field : DESCRIPTION) {
            if (source.isNull(field)) continue;
            String value = text(source, field);
            if (copy) result.put(field, value);
        }
        for (String field : NUTRIENTS) {
            if (source.isNull(field)) continue;
            Object value = source.get(field);
            number(value);
            if (copy) result.put(field, value);
        }
        for (String field : new String[]{"code", "barcode"}) {
            if (source.isNull(field)) continue;
            String code = source.getString(field);
            if (code.isEmpty()) continue;
            require(code.matches("[0-9]{8,14}"));
            if (copy) result.put(field, code);
        }
        if (copy && source.opt("estimated") instanceof Boolean)
            result.put("estimated", source.getBoolean("estimated"));
        if (copy && source.opt("carbsExcludeFibre") instanceof Boolean)
            result.put("carbsExcludeFibre", source.getBoolean("carbsExcludeFibre"));
        if (copy && source.opt("foodCode") instanceof Number)
            result.put("foodCode", source.get("foodCode"));
        return result;
    }

    private static String norm(String s) {
        return s.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static String identity(JSONObject meal) throws JSONException {
        ArrayList<String> names = new ArrayList<>();
        JSONArray items = meal.getJSONArray("items");
        for (int i = 0; i < items.length(); i++) {
            JSONObject f = items.getJSONObject(i);
            String code = f.optString("code", f.optString("barcode", ""));
            names.add(new JSONArray().put(norm(f.getString("name"))).put(code).toString());
        }
        Collections.sort(names);
        return new JSONArray().put(norm(meal.getString("name")))
                .put(norm(meal.getString("restaurant"))).put(new JSONArray(names)).toString();
    }

    private static JSONObject meal(JSONObject original, boolean copy, boolean withId) throws JSONException {
        String name = text(original, "name");
        String restaurant = original.isNull("restaurant") ? "" : text(original, "restaurant");
        String id = withId ? text(original, "id") : "";
        if (withId) require(id.matches("[a-z0-9]+"));
        JSONArray items = original.getJSONArray("items");
        require(items.length() > 0);
        JSONArray foods = copy ? new JSONArray() : null;
        for (int i = 0; i < items.length(); i++) {
            JSONObject f = food(items.getJSONObject(i), copy);
            if (copy) foods.put(f);
        }
        if (!copy) return null;
        JSONObject result = new JSONObject();
        if (withId) result.put("id", id);
        return result.put("name", name).put("restaurant", restaurant).put("items", foods);
    }

    private static final class Suggestion {
        final JSONObject fields;
        final String sortKey;
        Suggestion(JSONObject fields, LocalDate expires, String time) throws JSONException {
            this.fields = fields.put("expires", expires.toString());
            this.sortKey = expires.toString() + time;
        }
    }

    /**
     * Never mutates the caller's source. Validate before returning any replacement.
     * Unchanged data retain their revision and original byte representation.
     */
    static String prepare(String raw, LocalDate today) throws JSONException {
        JSONTokener input = new JSONTokener(raw);
        JSONObject db = new JSONObject(input);
        require(input.nextClean() == 0 && "FoodRings1".equals(db.optString("format")));
        db.getJSONObject("pref");
        JSONObject goals = db.getJSONObject("goals");
        for (int i = 0; i < 7; i++) {
            double goal = number(goals.get(NUTRIENTS[i]));
            require(goal > 0 && goal < 100000);
        }
        JSONObject products = db.getJSONObject("products");
        for (Iterator<?> it = products.keys(); it.hasNext(); )
            food(products.getJSONObject((String)it.next()), false);
        JSONArray custom = db.getJSONArray("custom");
        for (int i = 0; i < custom.length(); i++) food(custom.getJSONObject(i), false);

        JSONArray diary = db.getJSONArray("meals");
        JSONArray saved = db.getJSONArray("saved");
        JSONArray recent = db.has("recent") ? db.getJSONArray("recent") : new JSONArray();
        LocalDate first = firstDay(today);
        boolean changed = !db.has("recent");
        // Water is a drink log, distinct from the water content of food.
        // Completion markers follow the diary window, never the longer repeat list.
        for (String field : new String[]{"drinks", "completeDays"}) {
            if (!db.has(field)) continue;
            JSONArray values = db.getJSONArray(field), retained = new JSONArray();
            boolean drinks = field.equals("drinks");
            for (int j=0; j<values.length(); j++) {
                JSONObject entry = drinks ? values.getJSONObject(j) :
                        new JSONObject().put("date", values.get(j));
                LocalDate logged = date(entry, "date");
                if (drinks) {
                    require(text(entry, "id").matches("[a-z0-9]+"));
                    double amount = number(entry.get("ml"));
                    require(amount > 0 && amount <= 10000);
                    require(text(entry, "time").matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"));
                }
                if (logged.isBefore(first)) changed = true;
                else retained.put(values.get(j));
            }
            if (retained.length()!=values.length()) db.put(field, retained);
        }
        ArrayList<Suggestion> candidates = new ArrayList<>();
        JSONArray kept = new JSONArray();
        for (int i = 0; i < diary.length(); i++) {
            JSONObject m = diary.getJSONObject(i);
            LocalDate logged = date(m, "date");
            String time = text(m, "time");
            require(time.matches("(?:[01][0-9]|2[0-3]):[0-5][0-9]"));
            if (!m.isNull("thumb")) {
                String thumb = text(m, "thumb");
                require(thumb.length() <= 60000 && thumb.matches("[a-zA-Z0-9+/=]*"));
            }
            boolean aged = logged.isBefore(first);
            boolean repeat = aged && logged.isAfter(today.minusDays(REPEAT_DAYS));
            JSONObject fields = meal(m, repeat, true);
            if (!aged) {
                // Clock rollback or travel must never silently delete a later date.
                kept.put(m);
            } else {
                changed = true;
                if (repeat) {
                    fields.remove("id");
                    candidates.add(new Suggestion(fields, logged.plusDays(REPEAT_DAYS), time));
                }
            }
        }
        // Latest appended entry wins a tie for the same minute.
        Collections.reverse(candidates);
        for (int i = 0; i < recent.length(); i++) {
            JSONObject r = recent.getJSONObject(i);
            LocalDate expires = date(r, "expires");
            JSONObject fields = meal(r, true, false);
            if (today.isBefore(expires)) candidates.add(new Suggestion(fields, expires, ""));
        }
        candidates.sort((a, b) -> b.sortKey.compareTo(a.sortKey));
        Set<String> seen = new HashSet<>();
        JSONArray suggestions = new JSONArray();
        for (Suggestion s : candidates) {
            if (seen.add(identity(s.fields))) suggestions.put(s.fields);
        }
        changed |= !suggestions.toString().equals(recent.toString());

        // Legacy favourites are full meal copies. Preserve their reusable content only.
        JSONArray favourites = new JSONArray();
        for (int i = 0; i < saved.length(); i++) {
            JSONObject old = saved.getJSONObject(i);
            JSONObject f = meal(old, true, true);
            if (!old.isNull("customizations")) {
                String notes = text(old, "customizations");
                require(notes.length() <= 180);
                if (!notes.isEmpty()) f.put("customizations", notes);
            }
            favourites.put(f);
            if (old.length() != f.length() || !old.toString().equals(f.toString())) changed = true;
        }
        if (!changed) return raw;
        db.put("meals", kept).put("saved", favourites).put("recent", suggestions)
                .put("rev", UUID.randomUUID().toString());
        String output = db.toString();
        require(output != null);
        return output;
    }
}
