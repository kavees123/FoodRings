package app.foodrings.local;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Paint;
import android.graphics.Rect;
import com.googlecode.tesseract.android.ResultIterator;
import com.googlecode.tesseract.android.TessBaseAPI;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

import static com.googlecode.tesseract.android.TessBaseAPI.PageIteratorLevel.RIL_PARA;
import static com.googlecode.tesseract.android.TessBaseAPI.PageIteratorLevel.RIL_TEXTLINE;
import static com.googlecode.tesseract.android.TessBaseAPI.PageIteratorLevel.RIL_WORD;

/** Recognizes a user-selected, upright screenshot crop in memory on a worker thread. */
final class ScreenshotOcr {
    private static final int BORDER = 24;
    private static final int MAX_TEXT = 12000;

    private ScreenshotOcr() {}

    /** The caller owns the software bitmap. Only the packaged English model is cached. */
    static JSONObject read(Context context, Bitmap cropped) throws IOException, JSONException {
        if (cropped == null || cropped.isRecycled()) throw new IOException("Missing screenshot");
        String model = LabelReader.model(context);
        boolean dark = isDark(cropped);
        TessBaseAPI tess = new TessBaseAPI();
        Bitmap page = null;
        try {
            if (!tess.init(model, "eng")) throw new IOException("Cannot load screenshot reader");
            tess.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_BLOCK);
            tess.setVariable("preserve_interword_spaces", "1");
            page = prepare(cropped, dark);
            tess.setImage(page);
            String raw = tess.getUTF8Text();
            String text = raw == null || raw.isEmpty() ? "" : layout(tess, raw);
            int confidence = text.isEmpty() ? 0 : tess.meanConfidence();
            return new JSONObject().put("text", limit(text)).put("confidence", confidence)
                    .put("darkBackground", dark).put("truncated", text.length() > MAX_TEXT);
        } finally {
            if (page != null) page.recycle();
            tess.recycle();
        }
    }

    private static boolean isDark(Bitmap src) {
        // A majority of interior pixels approximates the background even with coloured headings.
        int dark = 0;
        for (int y = 1; y < 64; y += 2) {
            for (int x = 1; x < 64; x += 2) {
                int c = src.getPixel(src.getWidth() * x / 64, src.getHeight() * y / 64);
                int luma = 77 * ((c >> 16) & 255) + 150 * ((c >> 8) & 255) + 29 * (c & 255);
                if ((c >>> 24) >= 128 && luma < 128 * 256) dark++;
            }
        }
        return dark > 512;
    }

    static double scale(int width, int height) {
        // Enlarge small text without multiplying the native OCR buffers for long captures.
        double preferred = Math.min(2.0, Math.max(1.0, 1320.0 / width));
        double cap = Math.min(3600.0 / Math.max(width, height),
                Math.sqrt(5000000.0 / ((double) width * height)));
        return Math.min(preferred, cap);
    }

    private static Bitmap prepare(Bitmap src, boolean dark) {
        double s = scale(src.getWidth(), src.getHeight());
        int w = Math.max(1, (int) (s * src.getWidth()));
        int h = Math.max(1, (int) (s * src.getHeight()));
        // Grayscale, a small contrast boost and optional inversion in one filtered draw.
        float gain = dark ? -1.12f : 1.12f;
        float r = .299f * gain, g = .587f * gain, b = .114f * gain, offset = dark ? 270 : -15;
        Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG);
        paint.setColorFilter(new ColorMatrixColorFilter(new float[] {
            r,g,b,0,offset, r,g,b,0,offset, r,g,b,0,offset, 0,0,0,1,0
        }));
        Bitmap page = Bitmap.createBitmap(w + 2 * BORDER, h + 2 * BORDER, Bitmap.Config.ARGB_8888);
        try {
            Canvas canvas = new Canvas(page);
            canvas.drawColor(0xffffffff);
            canvas.drawBitmap(src, null, new Rect(BORDER, BORDER, BORDER + w, BORDER + h), paint);
            return page;
        } catch (RuntimeException | Error ex) {
            page.recycle();
            throw ex;
        }
    }

    private static String layout(TessBaseAPI tess, String raw) {
        if (raw.length() > MAX_TEXT) return raw;
        ResultIterator it = tess.getResultIterator();
        if (it == null) return raw;
        try {
            Layout result = new Layout();
            it.begin();
            do {
                String word = it.getUTF8Text(RIL_WORD);
                int[] box = it.getBoundingBox(RIL_WORD);
                if (word == null || word.trim().isEmpty() || box == null || box.length < 4) return raw;
                result.add(word.trim(), box[0], box[2], box[3] - box[1],
                        it.isAtBeginningOf(RIL_TEXTLINE), it.isAtBeginningOf(RIL_PARA));
            } while (it.next(RIL_WORD));
            String text = result.toString();
            // If the iterator omitted anything, keep the complete original text.
            return raw.replaceAll("\\s+", "").equals(text.replaceAll("\\s+", "")) ? text : raw;
        } finally {
            it.delete();
        }
    }

    static final class Layout {
        private final StringBuilder text = new StringBuilder();
        private int lastRight, lastHeight;

        void add(String word, int left, int right, int height, boolean newLine, boolean newParagraph) {
            if (text.length() != 0) {
                if (newParagraph) text.append("\n\n");
                else if (newLine) text.append('\n');
                else {
                    // A physical gap well beyond ordinary word spacing separates table cells.
                    int gap = left - lastRight;
                    text.append(gap > 1.4 * Math.max(lastHeight, height) ? '\t' : ' ');
                }
            }
            text.append(word);
            lastRight = right;
            lastHeight = height;
        }

        @Override public String toString() { return text.toString(); }
    }

    static String limit(String text) {
        if (text.length() <= MAX_TEXT) return text;
        // Do not cut a quantity or its unit in half at the paste limit.
        int end = text.lastIndexOf('\n', MAX_TEXT);
        return end < 0 ? "" : text.substring(0, end).trim();
    }
}
