package app.foodrings.local;

import android.content.Context;
import android.graphics.Bitmap;
import android.util.Base64;
import java.io.ByteArrayOutputStream;

/** Render the same local bitmap as the widget provider without writing settings. */
public final class WidgetPreview {
    private WidgetPreview() {}

    public static String render(Context context, String config, String summary) {
        if (config == null || summary == null || config.length() > 8192 || summary.length() > 8192) return "";
        Bitmap bitmap = null;
        try {
            WidgetArt art = new WidgetArt(context, summary, config);
            bitmap = art.draw(330, art.preferredHeight(), 250000);
            ByteArrayOutputStream output = new ByteArrayOutputStream();
            if (!bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)) return "";
            return "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP);
        } catch (RuntimeException invalidPreview) {
            return "";
        } finally {
            if (bitmap != null) bitmap.recycle();
        }
    }
}
