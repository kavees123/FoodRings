package app.foodrings.local;

import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** One renderer for the in-app preview and the launcher, using dp as drawing units. */
final class WidgetArt {
    private static final String[] DEFAULT_METRICS = {"protein", "carbs", "fat"};
    private static final int[] DARK = {0xff94f5c5, 0xffd2b9ff, 0xffffbe85};
    private static final int[] LIGHT = {0xff006444, 0xff67449a, 0xff944006};
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final Typeface regular = Typeface.create("sans-serif", Typeface.NORMAL);
    private final Typeface bold = Typeface.create("sans-serif", Typeface.BOLD);
    private final DecimalFormat fmt = new DecimalFormat("#,##0", DecimalFormatSymbols.getInstance(Locale.CANADA));
    private final String style;
    private final String stamp;
    final String shortcut, favouriteId;
    private final boolean dark, privacy, remaining, square;
    private final int transparency, text, muted, mint, track;
    private final float density;
    private final Nutrient energy;
    private final Nutrient[] rows = new Nutrient[3];
    private Canvas canvas;
    private float w, h, pad, limit;
    private boolean side;

    private static JSONObject object(String raw) {
        if (raw != null) {
            try { return new JSONObject(raw); } catch (JSONException ignored) {}
        }
        return new JSONObject();
    }

    private static String choose(String value, String fallback, String... valid) {
        for (String s : valid) if (s.equals(value)) return s;
        return fallback;
    }

    WidgetArt(Context context, String summary, String config) {
        this(context, summary, config, false);
    }

    WidgetArt(Context context, String summary, String config, boolean showTime) {
        JSONObject data = object(summary);
        JSONObject options = object(config);
        String theme = options.optString("theme", "dark");
        style = choose(options.optString("style"), "orbit", "rings", "bars", "detailed", "compact");
        shortcut = choose(options.optString("shortcut"), "ask", "photo", "barcode", "search", "favourites",
                "none", "screenshot", "paste", "voice", "quickFav", "water", "outside");
        String fav = options.optString("favouriteId");
        favouriteId = fav.matches("[a-z0-9]{1,96}") ? fav : "";
        density = Math.max(1, context.getResources().getDisplayMetrics().density);
        int night = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        dark = "auto".equals(theme) ? night == Configuration.UI_MODE_NIGHT_YES : !"light".equals(theme);
        text = dark ? 0xfffafffe : 0xff102622;
        muted = dark ? 0xffdaebe8 : 0xff25443e;
        mint = dark ? DARK[0] : LIGHT[0];
        track = dark ? 0x35e6fff5 : 0x30124437;
        transparency = Math.max(0, Math.min(100, options.optInt("transparency", 30)));
        privacy = options.optBoolean("privacy");
        stamp = showTime && !privacy ? LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm", Locale.CANADA)) : "";
        remaining = options.optBoolean("remaining");
        square = options.optBoolean("square");
        boolean today = LocalDate.now().toString().equals(data.optString("date"));
        energy = new Nutrient("kcal", data, today, dark ? 0xffa5d6ff : 0xff1c597f);
        JSONArray metrics = options.optJSONArray("metrics");
        JSONArray colors = options.optJSONArray("colors");
        for (int i = 0; i < rows.length; i++) {
            String metric = choose(metrics == null ? "" : metrics.optString(i), DEFAULT_METRICS[i],
                    "protein", "carbs", "fat", "fibre", "sugar", "sodium");
            int next = DARK[i];
            if (colors != null && colors.optString(i).matches("#[0-9a-fA-F]{6}"))
                next = Color.parseColor(colors.optString(i));
            if (!dark) {
                if (next == DARK[0]) next = LIGHT[0];
                else if (next == DARK[1]) next = LIGHT[1];
                else if (next == DARK[2]) next = LIGHT[2];
                else if (Color.luminance(next) > .38f)
                    next = Color.rgb((int)(.56f * Color.red(next)), (int)(.56f * Color.green(next)),
                            (int)(.56f * Color.blue(next)));
            }
            rows[i] = new Nutrient(metric, data, today, next);
        }
    }

    private final class Nutrient {
        final String key, title, unit;
        final int color;
        final double value, target;
        final float fraction;
        final boolean known, partial;
        Nutrient(String key, JSONObject todayData, boolean today, int color) {
            this.key = key;
            this.color = color;
            title = "kcal".equals(key) ? "Calories" : key.substring(0, 1).toUpperCase(Locale.CANADA) + key.substring(1);
            unit = "kcal".equals(key) ? "kcal" : ("sodium".equals(key) ? "mg" : "g");
            JSONObject goals = todayData.optJSONObject("goals");
            double goal = goals == null ? 0 : goals.optDouble(key, 0);
            target = Double.isFinite(goal) && goal > 0 ? goal : 0;
            double eaten = today ? todayData.optDouble(key, Double.NaN) : 0;
            JSONObject flags = todayData.optJSONObject("partial");
            partial = today && flags != null && flags.optBoolean(key);
            // When a nutrient is missing, only the known subtotal can be shown.
            // A remaining target calculated from an incomplete total is misleading.
            known = Double.isFinite(eaten) && (!remaining || (target > 0 && !partial));
            value = remaining ? target - eaten : eaten;
            fraction = known && target > 0 ? (float) Math.min(1, Math.max(0, value / target)) : 0;
        }
        String number() {
            if (!known) return "—";
            return partial ? "≥" + fmt.format(Math.floor(value)) : fmt.format(Math.round(value));
        }
        String amount() { return number() + " " + unit; }
        String withGoal() {
            return known && target > 0 ? number() + " / " + fmt.format(target) + " " + unit : amount();
        }
    }

    int preferredHeight() {
        if (privacy) return 78;
        if ("orbit".equals(style)) return 174;
        if ("bars".equals(style)) return 198;
        if ("rings".equals(style)) return 165;
        return "detailed".equals(style) ? 100 : 78;
    }

    boolean sideShortcut() { return side; }

    String heading() { return stamp.isEmpty() ? "FoodRings" : "FoodRings  ·  " + stamp; }

    String shortText() {
        return privacy ? "Open diary" : energy.amount() + (remaining ? " left" : " eaten")
                + "  ·  " + rows[0].amount() + " " + rows[0].key;
    }

    String describe() {
        if (privacy) return "FoodRings. Open diary. Nutrition details hidden.";
        StringBuilder result = new StringBuilder(heading()).append(". ");
        result.append(remaining ? "Left today. " : "Eaten today. ").append(energy.amount());
        for (Nutrient row : rows) {
            result.append(", ").append(row.title).append(" ").append(row.amount());
            if ("compact".equals(style)) break;
        }
        return result.toString();
    }

    String quickDescription() {
        switch (shortcut) {
            case "ask": return "Ask AI";
            case "outside": return "Paste external nutrition";
            case "screenshot": return "Scan a nutrition screenshot";
            case "paste": return "Paste nutrition text";
            case "voice": return "Describe a meal by voice";
            case "quickFav": return "Review a favourite meal";
            case "water": return "Log water";
            case "barcode": return "Scan a food barcode";
            case "search": return "Search foods";
            case "favourites": return "Open favourite meals";
            default: return "Log a meal with a photo";
        }
    }

    Bitmap draw(int width, int height, int pixelBudget) {
        w = Math.max(150, width);
        h = Math.max(45, height);
        float ratio = Math.min(density, (float) Math.sqrt(Math.max(1, pixelBudget) / (w * h)));
        int bw = Math.max(1, (int) (w * ratio)), bh = Math.max(1, (int) (h * ratio));
        Bitmap output = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888);
        canvas = new Canvas(output);
        canvas.scale(bw / w, bh / h);
        pad = clamp(w * .045f, 9, 18);
        boolean isOrbit = "orbit".equals(style);
        float radius = square ? 0 : Math.min(h / 3, isOrbit ? 24 : 20);
        int alpha = Math.round(255 * (100 - transparency) / 100f);
        if (alpha > 0) {
            int fill = (dark ? 0x0f1918 : 0xfafffd) | (alpha << 24);
            if (isOrbit) {
                solid(0xffffffff);
                int a = (dark ? 0x18372f : 0xe9fcf5) | (alpha << 24);
                int b = (dark ? 0x0a1717 : 0xfffefd) | (alpha << 24);
                paint.setShader(new android.graphics.LinearGradient(0,0,w,h,a,b,android.graphics.Shader.TileMode.CLAMP));
                canvas.drawRoundRect(0,0,w,h,radius,radius,paint);
                paint.setShader(null);
            } else rounded(0, 0, w, h, radius, fill);
            if (!square) {
                stroke((Math.round(alpha * .20f) << 24) | 0xffffff, .8f);
                canvas.drawRoundRect(.5f, .5f, w - .5f, h - .5f, radius, radius, paint);
            }
        }
        boolean small = "compact".equals(style);
        side = small || privacy || h < 84 || ("bars".equals(style) && h < 122)
                || ("rings".equals(style) && h < 104) || (isOrbit && (h < 109 || w < 224));
        boolean action = !"none".equals(shortcut);
        float circle = Math.min(Math.min(w * .125f, h * .59f), 34);
        float actionX = w - Math.min(29, pad + circle / 2);
        limit = action ? actionX - circle / 2 - 6 : w - pad;
        if (privacy || small || "detailed".equals(style)) summary(small || privacy);
        else if (isOrbit) orbit();
        else if ("bars".equals(style)) bars();
        else rings();
        if (action) icon(actionX, side ? h / 2 : Math.min(27, h * .24f), circle / 2);
        canvas = null;
        return output;
    }

    private void summary(boolean small) {
        float x = pad + 8;
        float top = Math.min(24, h * (small ? .32f : .22f));
        float ruleInset = Math.min(16, h * .17f);
        rounded(pad - 1, ruleInset, pad + 2, h - ruleInset, 1.5f, mint);
        label(limit - x >= 145 ? heading() : "FoodRings", x, top, clamp(h * .22f, 11, 16), limit - x, mint, true, Paint.Align.LEFT);
        if (privacy) {
            label("Open diary", x, Math.max(h * .52f, top + Math.min(h * .40f, 26)), 16,
                    limit - x, text, true, Paint.Align.LEFT);
            return;
        }
        String total = energy.amount() + (remaining ? " left" : " eaten");
        String metric = rows[0].amount() + " " + rows[0].key;
        if (small) {
            float space = limit - x;
            if ((space < 190 && h >= 56) || h >= 110) {
                float middle = h >= 110 ? Math.max(top + 29, h * .47f) : top + Math.min(h * .27f, 23);
                float bottom = h >= 110 ? Math.max(middle + 29, h * .72f) : top + Math.min(h * .51f, 46);
                label(total, x, middle, clamp(h * .18f, 12, 30), space, text, true, Paint.Align.LEFT);
                label(metric, x, bottom, clamp(h * .165f, 11, 24), space, rows[0].color, true, Paint.Align.LEFT);
            } else {
                float y = top + Math.min(h * .40f, 27);
                float split = x + space * .55f;
                float fs = clamp(w * .05f, 11, 19);
                label(total, x, y, fs, split - x - 5, text, true, Paint.Align.LEFT);
                rounded(split - .4f, y - fs * .45f, split + .4f, y + fs * .45f, 1, muted);
                label(metric, split + 6, y, fs, limit - split - 6, rows[0].color, true, Paint.Align.LEFT);
            }
            return;
        }
        float end = side ? limit : w - pad;
        float fs = clamp(h * .20f, 10, 14);
        label(total, x, top + h * .29f, clamp(h * .24f, 12, 25),
                limit - x, text, true, Paint.Align.LEFT);
        float gap = (end - x) / 3;
        for (int i = 0; i < 3; i++) {
            Nutrient n = rows[i];
            if ((gap < 79 && h >= 64) || h > 116) {
                float y = h * .777f;
                float fs2 = clamp(h * .155f, 10, 20);
                label(n.amount(), x + i * gap, y - fs2 * .45f, fs2, gap - 4, n.color, true, Paint.Align.LEFT);
                label(n.title, x + i * gap, y + fs2 * .55f, clamp(h * .11f, 9, 14), gap - 4,
                        text, false, Paint.Align.LEFT);
            } else {
                String part = n.amount() + " " + n.title;
                label(part, x + i * gap, top + Math.min(h * .56f, 55), fs, gap - 3, n.color, true, Paint.Align.LEFT);
            }
        }
    }

    private void rings() {
        String energyText = energy.amount() + (remaining ? " left" : " eaten");
        boolean single = h < 122;
        float top = single ? clamp(h * .18f, 9, 19) : 18;
        float y0;
        if (single) {
            float divide = pad + .41f * (limit - pad);
            label(divide - pad >= 134 ? heading() : "FoodRings", pad, top, 15, divide - pad - 3, mint, true, Paint.Align.LEFT);
            label(energyText, limit, top, 15, limit - divide - 2, text, true, Paint.Align.RIGHT);
            y0 = 2 * top;
        } else {
            label(limit - pad >= 140 ? heading() : "FoodRings", pad, top, 15, limit - pad, mint, true, Paint.Align.LEFT);
            label(energyText, pad, 39, 19, limit - pad, text, true, Paint.Align.LEFT);
            y0 = 52;
        }
        float contentEnd = side ? limit : w - pad;
        float col = (contentEnd - pad) / 3;
        float area = h - y0 - Math.min(13, h * .08f);
        float cy = y0 + area / 2;
        float diameter = Math.min(area, col - 6);
        for (int i = 0; i < rows.length; i++) {
            Nutrient n = rows[i];
            float start = pad + col * i;
            float cx = start + col / 2;
            if (diameter < 49 && col > 57) {
                float d = Math.min(diameter, col * .36f);
                arc(start + d / 2, cy, d, n);
                float tx = start + d + 4, span = col - d - 7;
                label(n.amount(), tx, cy - 5, 11, span, text, true, Paint.Align.LEFT);
                label(n.title, tx, cy + 6, 10, span, muted, false, Paint.Align.LEFT);
            } else {
                arc(cx, cy, diameter, n);
                float space = .74f * diameter;
                label(n.amount(), cx, cy - diameter * .066f, clamp(diameter * .20f, 7, 23),
                        space, text, true, Paint.Align.CENTER);
                label(n.title, cx, cy + diameter * .13f, clamp(diameter * .147f, 6, 14),
                        space, muted, false, Paint.Align.CENTER);
            }
        }
    }

    private void arc(float x, float y, float diameter, Nutrient n) {
        float sw = clamp(diameter * .079f, 2, 11);
        float radius = (diameter - sw) / 2;
        stroke(track, sw);
        canvas.drawCircle(x, y, radius, paint);
        if (n.fraction > 0) {
            stroke(n.color, sw);
            canvas.drawArc(x-radius, y-radius, x+radius, y+radius, -90, 360*n.fraction, false, paint);
        }
    }

    private void bars() {
        Nutrient[] all = {energy, rows[0], rows[1], rows[2]};
        boolean shortRows = h < 104;
        float cy = shortRows ? clamp(.16f * h, 8, 16) : 22;
        String title = (limit - pad >= (remaining ? 194 : 146) ? heading() : "FoodRings") + (remaining ? "  ·  Left" : "");
        label(title, pad, cy, clamp(h * .23f, 10, 16), limit - pad, mint, true, Paint.Align.LEFT);
        float top = shortRows ? cy * 2 : (side ? 33 : 46);
        float rh = (h - top - Math.min(9, .055f * h)) / (shortRows ? 2 : 4);
        float end = side ? limit : w - pad;
        for (int i = 0; i < all.length; i++) {
            Nutrient n = all[i];
            float y = top + rh * (shortRows ? i / 2 : i);
            float step = (end - pad) / 2;
            float wRow = shortRows ? step - 6 : end - pad;
            float x = pad + (shortRows ? i % 2 * step : 0);
            float fs = clamp(rh * .44f, 8, 16);
            float mid = y + rh * .32f;
            label(n.title, x, mid, fs, wRow * .39f, text, true, Paint.Align.LEFT);
            label(wRow > 155 ? n.withGoal() : n.amount(), x + wRow, mid,
                    fs, wRow * .59f, muted, false, Paint.Align.RIGHT);
            float base = y + .72f * rh, sw = clamp(rh * .17f, 2, 8);
            rounded(x, base, x + wRow, base + sw, sw / 2, track);
            if (n.fraction > 0) rounded(x, base, x + wRow * n.fraction, base + sw, sw / 2, n.color);
        }
    }

    // Orbit uses a single proportioned gauge beside three independently scaled rows.
    // The original 4 x 1 footprint falls back to a full four-value summary.
    private void orbit() {
        if (h < 109 || w < 224) {
            if (h < 70) bars();
            else summary(false);
            return;
        }
        int sub = dark ? 0xffb3c8c3 : 0xff405e54;
        float top = clamp(h * .133f, 17, 26);
        float markX = pad + 8;
        stroke(mint, 2.4f);
        canvas.drawArc(markX-7,top-7,markX+7,top+7,-90,282,false,paint);
        stroke(dark ? 0xffc7afff : 0xff7451ad, 2.2f);
        canvas.drawArc(markX-3,top-3,markX+3,top+3,-90,217,false,paint);
        label("FoodRings", markX+15, top, 14.5f, Math.min(92,limit-markX-15), text, true, Paint.Align.LEFT);
        if (!stamp.isEmpty() && limit-markX>150)
            label(stamp, markX+102, top+.5f, 11, limit-markX-104, sub, false, Paint.Align.LEFT);

        float startY = Math.max(top+16, Math.min(45, h*.24f));
        // Reserve the top shortcut on short two-row host sizes as well.
        if (!"none".equals(shortcut)) startY=Math.max(44,startY);
        float bottom = Math.max(8, Math.min(16, h*.075f));
        float slot = h-startY-bottom;
        float cx=pad+(w-pad*2)*.197f, cy=startY+slot*.5f;
        float radius=Math.min(slot*.438f,(w-pad*2)*.179f);
        float line=radius*.144f;
        float lo = 129, span = 282;
        float active = energy.fraction * span;
        if (radius>35 && transparency<100) {
            solid(0xffffffff);
            float halo=Math.min(radius*1.65f,Math.min(h-cy,cx)-1);
            paint.setShader(new android.graphics.RadialGradient(cx,cy,halo,
                    (dark?0x57ffd0:0x219576)|(Math.round((100-transparency)*.27f)<<24),
                    dark?0x0057ffd0:0x00219576,android.graphics.Shader.TileMode.CLAMP));
            canvas.drawCircle(cx,cy,halo,paint);
            paint.setShader(null);
        }
        stroke(track,line);
        canvas.drawArc(cx-radius,cy-radius,cx+radius,cy+radius,lo,span,false,paint);
        if (active>0) {
            stroke(mint,line);
            paint.setShader(new android.graphics.LinearGradient(cx-radius,cy+radius,cx+radius,cy-radius,
                    dark?0xff28c9aa:0xff01624e,dark?0xffb4ffd6:0xff14a873,android.graphics.Shader.TileMode.CLAMP));
            canvas.drawArc(cx-radius,cy-radius,cx+radius,cy+radius,lo,active,false,paint);
            paint.setShader(null);
            double angle=Math.toRadians(lo+active);
            float ex=cx+radius*(float)Math.cos(angle), ey=cy+radius*(float)Math.sin(angle);
            solid(dark?0xffbcffde:0xff006e4e);
            canvas.drawCircle(ex,ey,line*.74f,paint);
            solid(dark?0xff095947:0xffecfff6);
            canvas.drawCircle(ex,ey,line*.32f,paint);
        }
        if(radius>=40)for(int i=0;i<=36;i++){
            float a=(float)Math.toRadians(lo+span*i/36);
            float vx=(float)Math.cos(a), vy=(float)Math.sin(a);
            float tick=(i%6==0 ? .075f : .035f);
            stroke((i*span/36<=active&&active>0)?mint:track,i%6==0?1.25f:1f);
            canvas.drawLine(cx+vx*radius*1.13f,cy+vy*radius*1.13f,
                cx+vx*radius*(1.13f+tick),cy+vy*radius*(1.13f+tick),paint);
        }
        label(energy.number(),cx,cy-radius*.11f,clamp(.515f*radius,14,32),1.56f*radius,text,true,Paint.Align.CENTER);
        label(remaining?"kcal left":"kcal eaten",cx,cy+radius*.26f,clamp(radius*.205f,8,13),1.43f*radius,sub,false,Paint.Align.CENTER);
        if (energy.known && energy.target>0 && radius>28) {
            String pct = fmt.format(Math.round(energy.value*100/energy.target))+"%";
            label(pct,cx,cy+radius*.86f,clamp(radius*.247f,8.5f,15),.85f*radius,mint,true,Paint.Align.CENTER);
        }
        float left=pad+(w-pad*2)*.465f, right=w-pad-1;
        float available=right-left, step=Math.min(50,slot/3f);
        float fs = clamp(step*.34f,9,15);
        for(int i=0;i<3;i++){
            Nutrient n=rows[i];
            float y=cy+(i-1)*step-step*.157f;
            label(n.title,left,y,fs,available*.38f,text,true,Paint.Align.LEFT);
            String value=available>=134 ? n.withGoal() : n.amount();
            label(value,right,y,fs,available*.60f,n.color,true,Paint.Align.RIGHT);
            float mid=y+step*.375f, sw=clamp(step*.145f,3,7);
            rounded(left,mid-sw/2,right,mid+sw/2,sw/2,track);
            if(n.fraction>0)rounded(left,mid-sw/2,left+n.fraction*available,mid+sw/2,sw/2,n.color);
        }
    }

    private void shortcutPath(Path p) {
        switch(shortcut) {
            case "screenshot":
                for(int x:new int[]{-1,1}) for(int y:new int[]{-1,1}){
                    p.moveTo(4*x,8*y);p.lineTo(7*x,8*y);p.quadTo(8*x,8*y,8*x,7*y);p.lineTo(8*x,4*y);
                }
                p.moveTo(-4,-2);p.lineTo(4,-2);p.moveTo(-4,2);p.lineTo(1,2);break;
            case "ask":
                p.moveTo(-1,-8);p.quadTo(-1,-1,7,0);p.quadTo(-1,1,-1,9);
                p.quadTo(-2,1,-9,0);p.quadTo(-2,-1,-1,-8);p.close();
                p.moveTo(6,-9);p.lineTo(6,-4);p.moveTo(3.5f,-6.5f);p.lineTo(8.5f,-6.5f);break;
            case "outside":
            case "paste":
                canvas.drawRoundRect(-6,-6,6,8,1.8f,1.8f,paint);
                canvas.drawRoundRect(-3,-8,3,-4,1.2f,1.2f,paint);
                p.moveTo(-3,0);p.lineTo(3,0);p.moveTo(-3,4);p.lineTo(1,4);break;
            case "voice":
                canvas.drawRoundRect(-3,-8,3,2,3,3,paint);
                canvas.drawArc(-6.7f,-8,6.7f,6,-5,190,false,paint);
                p.moveTo(0,6);p.lineTo(0,9);break;
            case "water":
                p.moveTo(0,-9);p.quadTo(7,-1,6.5f,2);p.quadTo(6,8,0,8);
                p.quadTo(-6,8,-6.5f,2);p.quadTo(-7,-1,0,-9);p.close();
                p.moveTo(-3,2);p.quadTo(-3,4,-1,4.5f);break;
            case "quickFav":
                for(int j=0;j<10;j++){
                    double a=j*Math.PI/5;
                    int radius=j%2==0?9:4;
                    float x=(float)Math.sin(a)*radius,y=-(float)Math.cos(a)*radius;
                    if(j==0)p.moveTo(x,y);else p.lineTo(x,y);
                }
                p.close();break;
        }
        canvas.drawPath(p,paint);
    }
    private void icon(float x, float y, float radius) {
        solid(mint);
        canvas.drawCircle(x, y, radius, paint);
        canvas.save();
        canvas.translate(x, y);
        canvas.scale(radius / 16, radius / 16);
        stroke(dark ? 0xff0c392d : Color.WHITE, 1.65f);
        Path path = new Path();
        switch (shortcut) {
            case "ask": case "outside": case "screenshot": case "paste": case "voice": case "water": case "quickFav":
                shortcutPath(path);
                break;
            case "barcode":
                for (int dx : new int[]{-8, -5, -3, 1, 5, 8}) {
                    paint.setStrokeWidth(dx == 1 ? 2.4f : 1.25f);
                    canvas.drawLine(dx, -6, dx, 6, paint);
                }
                break;
            case "search":
                canvas.drawCircle(-1.8f, -1.8f, 5.8f, paint);
                canvas.drawLine(2.4f, 2.4f, 7, 7, paint);
                break;
            case "favourites":
                path.moveTo(-5.5f, -7); path.lineTo(5.5f, -7); path.lineTo(5.5f, 8);
                path.lineTo(0, 4); path.lineTo(-5.5f, 8); path.close();
                canvas.drawPath(path, paint);
                break;
            default:
                path.moveTo(-6.5f, -4.5f); path.lineTo(-4.5f, -4.5f);
                path.lineTo(-2.9f, -7); path.lineTo(2.9f, -7);
                path.lineTo(4.5f, -4.5f); path.lineTo(6.5f, -4.5f);
                path.quadTo(8.5f, -4.5f, 8.5f, -2.5f); path.lineTo(8.5f, 4.5f);
                path.quadTo(8.5f, 6.5f, 6.5f, 6.5f); path.lineTo(-6.5f, 6.5f);
                path.quadTo(-8.5f, 6.5f, -8.5f, 4.5f); path.lineTo(-8.5f, -2.5f);
                path.quadTo(-8.5f, -4.5f, -6.5f, -4.5f); path.close();
                canvas.drawPath(path, paint);
                canvas.drawCircle(0, .65f, 3.1f, paint);
                break;
        }
        canvas.restore();
    }

    private void label(String content, float x, float mid, float size, float width, int color,
                       boolean strong, Paint.Align align) {
        if (width <= 0) return;
        solid(color);
        paint.setTextAlign(align);
        paint.setTypeface(strong ? bold : regular);
        paint.setTextSize(size);
        float measured = paint.measureText(content);
        if (measured > width) paint.setTextSize(size * width / measured);
        if (transparency > 45) paint.setShadowLayer(2, 0, .5f, dark ? 0xc0000000 : 0xdfffffff);
        canvas.drawText(content, x, mid - (paint.ascent() + paint.descent()) / 2, paint);
        paint.clearShadowLayer();
    }

    private void rounded(float x1, float y1, float x2, float y2, float radius, int color) {
        solid(color);
        canvas.drawRoundRect(x1, y1, x2, y2, radius, radius, paint);
    }

    private void solid(int color) {
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(color);
    }

    private void stroke(int color, float sw) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setColor(color);
        paint.setStrokeWidth(sw);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
    }

    private static float clamp(float n, float lo, float hi) { return Math.min(hi, Math.max(lo,n)); }
}
