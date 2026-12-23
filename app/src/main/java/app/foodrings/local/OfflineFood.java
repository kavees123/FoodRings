package app.foodrings.local;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Rect;
import org.json.JSONArray;
import org.json.JSONObject;
import org.tensorflow.lite.Interpreter;
import java.io.BufferedReader;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.FileChannel;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Private, offline suggestions for a single centred food. Uses two bundled,
 * quantized image classifiers. Never supplies weights, ingredient or nutrient
 * guesses. The caller uses the selected food to look up a separate local record.
 */
public final class OfflineFood {
    private OfflineFood() {}
    private static final String PATH = "offline/";
    private static final int PRODUCE_BYTES = 5434517;
    private static final int DISH_BYTES = 21151551;
    private static final String NO_MATCH =
            "{\"error\":\"No clear food match. Try a closer photo of one dish or search by name.\"}";
    private static final String UNAVAILABLE =
            "{\"error\":\"Offline recognition is unavailable. Try food search or enter a food manually.\"}";

    /** Pass an upright JPEG on a worker thread. Serial access limits native memory. */
    public static synchronized String analyze(Context ctx, byte[] jpeg) {
        Bitmap image = null;
        try {
            if (jpeg == null || jpeg.length == 0) return NO_MATCH;
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, opts);
            if (Math.min(opts.outWidth, opts.outHeight) < 40) return NO_MATCH;
            opts.inJustDecodeBounds = false;
            opts.inSampleSize = 1;
            while (Math.max(opts.outWidth, opts.outHeight) / opts.inSampleSize > 1536) {
                opts.inSampleSize *= 2;
            }
            opts.inPreferredConfig = Bitmap.Config.ARGB_8888;
            image = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length, opts);
            if (image == null) return NO_MATCH;

            // Food AIY is trained on prepared dishes, so an unadorned banana
            // can be called a banana split. Only use a narrow, high-scoring
            // subset of the general classifier for plain produce and dishes
            // where the user is better served by a generic category.
            final byte[] general = run(ctx, "produce", PRODUCE_BYTES, 224, 1000, image);
            int first = 0;
            for (int n = 1; n < general.length; n++) {
                if ((general[n] & 255) > (general[first] & 255)) first = n;
            }
            String tag = labels(ctx, "produce", 1000)[first];
            Map<String, Integer> choices = new LinkedHashMap<>();
            if ((general[first] & 255) >= 166 && isBasicFood(tag)) {
                choices.put(canonical(tag), general[first] & 255);
            } else {
                // High-confidence general labels for inanimate scenes, pets,
                // etc. give a way to abstain on a non-food photo.
                if ((general[first] & 255) >= 230 && first < 923 && !isKitchen(tag))
                    return NO_MATCH;
                byte[] scores = run(ctx, "dishes", DISH_BYTES, 192, 2024, image);
                String[] names = labels(ctx, "dishes", scores.length);
                for (int n = 1; n < scores.length; n++) {
                    int value = scores[n] & 255;
                    if (value == 0 || names[n].startsWith("/")) continue;
                    String label = canonical(names[n]);
                    Integer old = choices.get(label);
                    choices.put(label, value + (old == null ? 0 : old));
                }
                if (choices.isEmpty() || Collections.max(choices.values()) <= (scores[0] & 255))
                    return NO_MATCH;
            }
            if (choices.isEmpty()) return NO_MATCH;
            String dish = best(choices);
            int score = choices.remove(dish);
            // Scores are quantised softmax values, not calibrated accuracy.
            if (score < 12) return NO_MATCH;
            JSONArray alternatives = new JSONArray();
            // Very weak labels can be useful as local search shortcuts.
            // They never become meal entries or automatic online queries.
            if (score < 26) alternatives.put(dish);
            for (int count = 0; count < 2 && !choices.isEmpty(); count++) {
                String other = best(choices);
                if (choices.remove(other) < 12) break;
                alternatives.put(other);
            }
            if (score < 26) return new JSONObject(NO_MATCH)
                    .put("alternatives", alternatives).toString();
            String warning = score < 116
                    ? "Uncertain match. Check the food name and serving, or search by name."
                    : "One food suggested. Check the serving and add any missing ingredients.";
            return new JSONObject()
                    .put("items", new JSONArray().put(new JSONObject().put("name", dish)))
                    .put("alternatives", alternatives)
                    .put("source", "Offline photo match")
                    .put("estimated", true)
                    .put("warning", warning).toString();
        } catch (Exception | LinkageError | OutOfMemoryError failure) {
            return UNAVAILABLE;
        } finally {
            if (image != null) image.recycle();
        }
    }

    private static String best(Map<String, Integer> choices) {
        String result = "";
        int max = -1;
        for (Map.Entry<String, Integer> e : choices.entrySet()) {
            if (e.getValue() > max) { result = e.getKey(); max = e.getValue(); }
        }
        return result;
    }

    private static boolean isBasicFood(String name) {
        switch (name) {
            case "head cabbage": case "broccoli": case "cauliflower": case "zucchini":
            case "spaghetti squash": case "acorn squash": case "butternut squash":
            case "cucumber": case "artichoke": case "bell pepper": case "Granny Smith":
            case "strawberry": case "orange": case "lemon": case "fig": case "pineapple":
            case "banana": case "jackfruit": case "custard apple": case "pomegranate":
            case "corn": case "pizza": case "bagel": case "ice cream": return true;
            default: return false;
        }
    }

    private static boolean isKitchen(String name) {
        return Arrays.asList("plate", "coffee mug", "frying pan", "soup bowl",
                "tray", "ladle", "wok", "measuring cup", "mixing bowl", "wooden spoon",
                "dining table", "saucepan", "rotisserie", "pot", "beaker").contains(name);
    }

    private static String canonical(String label) {
        String s = label.trim().toLowerCase(Locale.ROOT);
        if (s.endsWith(" pizza")) return "Pizza";
        if (s.endsWith(" biryani")) return "Biryani";
        if (s.equals("granny smith")) return "Apple";
        if (s.equals("head cabbage")) return "Cabbage";
        if (s.equals("home fries")) return "Fries";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static String[] labels(Context ctx, String model, int count) throws IOException {
        String[] list = new String[count];
        try (BufferedReader in = new BufferedReader(new InputStreamReader(
                ctx.getAssets().open(PATH + model + ".txt"), "UTF-8"))) {
            for (int j = 0; j < count; j++) {
                list[j] = in.readLine();
                if (list[j] == null || list[j].trim().isEmpty()) throw new IOException("Missing label");
            }
        }
        return list;
    }

    private static ByteBuffer model(Context ctx, String key, int size) throws IOException {
        String path = PATH + key + ".tflite";
        try (AssetFileDescriptor fd = ctx.getAssets().openFd(path);
             FileInputStream input = new FileInputStream(fd.getFileDescriptor())) {
            if (fd.getLength() != size) throw new IOException("Invalid model length");
            return input.getChannel().map(FileChannel.MapMode.READ_ONLY, fd.getStartOffset(), size)
                    .order(ByteOrder.nativeOrder());
        } catch (IOException compressed) {
            // An APK builder can either deflate the model or store it directly.
            ByteBuffer b = ByteBuffer.allocateDirect(size).order(ByteOrder.nativeOrder());
            try (InputStream in = ctx.getAssets().open(path)) {
                byte[] chunk = new byte[65536];
                int n;
                while ((n = in.read(chunk)) > 0) b.put(chunk, 0, n);
                if (b.hasRemaining()) throw new IOException("Incomplete model");
                b.rewind();
                return b;
            }
        }
    }

    private static byte[] run(Context ctx, String key, int size, int side,
                              int outputs, Bitmap input) throws IOException {
        int crop = Math.min(input.getWidth(), input.getHeight());
        int x = (input.getWidth() - crop) / 2;
        int y = (input.getHeight() - crop) / 2;
        int[] pixels = new int[side * side];
        Bitmap square = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        try {
            new Canvas(square).drawBitmap(input, new Rect(x, y, x + crop, y + crop),
                    new Rect(0, 0, side, side), new Paint(Paint.FILTER_BITMAP_FLAG));
            square.getPixels(pixels, 0, side, 0, 0, side, side);
        } finally {
            square.recycle();
        }
        // Both bundled models take uint8 RGB pixels and emit a uint8 softmax.
        ByteBuffer rgb = ByteBuffer.allocateDirect(side * side * 3).order(ByteOrder.nativeOrder());
        for (int p : pixels) {
            rgb.put((byte)(p >>> 16)).put((byte)(p >>> 8)).put((byte)p);
        }
        rgb.rewind();
        ByteBuffer network = model(ctx, key, size);
        Interpreter.Options options = new Interpreter.Options();
        options.setNumThreads(2);
        try (Interpreter interpreter = new Interpreter(network, options)) {
            byte[][] answer = new byte[1][outputs];
            interpreter.run(rgb, answer);
            return answer[0];
        }
    }
}
