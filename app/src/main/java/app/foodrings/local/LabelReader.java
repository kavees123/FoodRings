package app.foodrings.local;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Matrix;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.NotFoundException;
import com.google.zxing.RGBLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.GlobalHistogramBinarizer;
import com.google.zxing.common.HybridBinarizer;
import com.googlecode.tesseract.android.TessBaseAPI;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Offline only. Input is an upright, cropped JPEG. Run off the main thread. */
public final class LabelReader {
    private LabelReader() {}

    private static Bitmap decode(byte[] image) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inJustDecodeBounds = true;
        BitmapFactory.decodeByteArray(image, 0, image.length, o);
        o.inSampleSize = 1;
        while (Math.max(o.outWidth,o.outHeight) / o.inSampleSize > 2540) o.inSampleSize *= 2;
        o.inJustDecodeBounds = false;
        o.inPreferredConfig = Bitmap.Config.ARGB_8888;
        Bitmap bmp = BitmapFactory.decodeByteArray(image, 0, image.length, o);
        if (bmp == null) throw new IllegalArgumentException("Cannot decode image");
        return bmp;
    }

    /** UPC-A, UPC-E, EAN-8, and EAN-13 are checksum-verified by ZXing. */
    public static String barcode(byte[] jpeg) {
        Bitmap bmp = null;
        try {
            bmp = decode(jpeg);
            for (int pass=0; pass < 2; pass++) {
                if (pass == 1) {
                    Matrix m=new Matrix();
                    m.postRotate(90f);
                    Bitmap rotated=Bitmap.createBitmap(bmp,0,0,bmp.getWidth(),bmp.getHeight(),m,false);
                    if (rotated != bmp) bmp.recycle();
                    bmp=rotated;
                }
                int width=bmp.getWidth(), height=bmp.getHeight();
                int[] pixels=new int[width*height];
                bmp.getPixels(pixels,0,width,0,0,width,height);
                String value=decodePixels(width, height, pixels);
                if (value.length()>0) return value;
            }
        } catch (RuntimeException | LinkageError | OutOfMemoryError ignored) {
            // A blank result lets the app offer manual entry.
        } finally { if (bmp != null) bmp.recycle(); }
        return "";
    }

    static String decodePixels(int width,int height,int[] pixels) {
        Map<DecodeHintType,Object> hints=new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.TRY_HARDER, Boolean.TRUE);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Arrays.asList(
                BarcodeFormat.EAN_13,BarcodeFormat.UPC_A,BarcodeFormat.EAN_8,BarcodeFormat.UPC_E));
        MultiFormatReader reader=new MultiFormatReader();
        LuminanceSource image=new RGBLuminanceSource(width,height,pixels);
        for (int pass=0;pass<3;pass++) {
            try {
                LuminanceSource src=pass==2 ? image.invert() : image;
                BinaryBitmap source=new BinaryBitmap(pass==1 ? new GlobalHistogramBinarizer(src) : new HybridBinarizer(src));
                Result result=reader.decode(source,hints);
                String code=result.getText();
                if (result.getBarcodeFormat()==BarcodeFormat.UPC_E)
                    code=com.google.zxing.oned.UPCEReader.convertUPCEtoUPCA(code);
                if (code.matches("[0-9]{8}|[0-9]{12,13}")) return code;
            } catch (NotFoundException ignored) {
                // Try a different binarization or orientation.
            } finally { reader.reset(); }
        }
        return "";
    }

    static synchronized String model(Context ctx) throws IOException {
        File root=new File(ctx.getNoBackupFilesDir(),"label-v1");
        File data=new File(root,"tessdata");
        if(!data.isDirectory() && !data.mkdirs()) throw new IOException("OCR directory unavailable");
        File target=new File(data,"eng.traineddata");
        if (target.length()!=4113088L) {
            File tmp=new File(data,"eng.part");
            try (InputStream source=ctx.getAssets().open("ocr/eng.traineddata");
                    FileOutputStream out=new FileOutputStream(tmp)) {
                byte[] buffer=new byte[65536];
                int count;
                while ((count=source.read(buffer))!=-1) out.write(buffer,0,count);
            }
            if (tmp.length()!=4113088L || !tmp.renameTo(target)) throw new IOException("OCR data unavailable");
        }
        return root.getAbsolutePath();
    }

    private static synchronized String text(Context ctx,byte[] jpeg) throws IOException {
        String root=model(ctx);
        TessBaseAPI tess=new TessBaseAPI();
        Bitmap bmp=null;
        try {
            if (!tess.init(root,"eng")) throw new IOException("Cannot load label reader");
            bmp=decode(jpeg);
            tess.setPageSegMode(TessBaseAPI.PageSegMode.PSM_SINGLE_BLOCK);
            tess.setImage(bmp);
            String raw=tess.getUTF8Text();
            if (raw==null) return "";
            return raw.substring(0,Math.min(raw.length(),6000)).trim();
        } finally {
            if(bmp!=null) bmp.recycle();
            tess.recycle();
        }
    }

    public static String read(Context ctx,byte[] jpeg) {
        try { return parseLabel(text(ctx,jpeg)).toString(); }
        catch (IOException | JSONException | LinkageError | RuntimeException | OutOfMemoryError e) {
            return "{\"error\":\"Could not read this label. Try a sharp, upright photo or enter the values manually.\"}";
        }
    }

    public static String receipt(Context ctx,byte[] jpeg) {
        try { return parseReceipt(text(ctx,jpeg)).toString(); }
        catch (IOException | JSONException | LinkageError | RuntimeException | OutOfMemoryError e) {
            return "{\"error\":\"Could not read this receipt. Photograph only the item list, or search manually.\"}";
        }
    }

    private static final int FLAGS=Pattern.CASE_INSENSITIVE|Pattern.UNICODE_CASE;
    private static final String NUMBER="([0-9]{1,4}(?:[.,][0-9]{1,3})?)";
    private static double number(String s){ return Double.parseDouble(s.replace(',','.')); }

    private static Double servingSize(String[] lines) {
        Pattern amount=Pattern.compile(NUMBER+"\\s*(?:g|grams?|grammes?)\\b", FLAGS);
        Pattern per=Pattern.compile("\\b(?:per|pour|serving(?: size)?|portion)\\b",FLAGS);
        boolean subsequent=false;
        for (String line:lines) {
            Matcher header=per.matcher(line);
            boolean first=header.find();
            if (first || (subsequent && !line.matches("(?i).*\\b(?:fat|lipides|sugars?|sodium|protein|carbs?|fibres?|calories?|total|saturated)\\b.*"))) {
                Matcher match=amount.matcher(first?line.substring(header.end()):line);
                if(match.find()){
                    double grams=number(match.group(1));
                    if(grams>0 && grams<=5000) return grams;
                }
            }
            subsequent=first && !line.matches("(?i).*\\b(?:fat|sugars?|sodium|protein|servings)\\b.*");
        }
        return null;
    }

    private static Double energy(String[] lines) {
        Pattern cals=Pattern.compile("\\b(?:calories?|kcal)\\b(?:\\s*/\\s*calories?)?(?: per serving)?[ :|.~_-]*"+NUMBER+"(?![0-9.,]|\\s*[%g])", FLAGS);
        Pattern kcal=Pattern.compile(NUMBER+"\\s*kcal\\b", FLAGS);
        boolean readNext=false;
        for(String line:lines) {
            if(readNext && line.trim().matches("[0-9]{1,4}")&&number(line.trim())<=5000) return number(line.trim());
            readNext=line.trim().matches("(?i)calories?(?: per serving)?[ :]*");
            Matcher m=kcal.matcher(line);
            if(!m.find()) {m=cals.matcher(line); if(!m.find()) continue;}
            double calories=number(m.group(1));
            if(calories<=5000) return calories;
        }
        return null;
    }

    /** Only quantified nutrients count. A missing field stays absent, never zero. */
    private static void nutrient(JSONObject food,String[] lines,String key,String name,String target,String skip)
            throws JSONException {
        Pattern label=Pattern.compile("\\b(?:"+name+")\\b",FLAGS);
        Pattern value=Pattern.compile(NUMBER+"\\s*(mg|mcg|µg|μg|g)(?![a-z])",FLAGS);
        Pattern ignore=skip==null?null:Pattern.compile("\\b(?:"+skip+")\\b",FLAGS);
        for(String line:lines) {
            Matcher m=label.matcher(line);
            if(!m.find())continue;
            if(ignore!=null && ignore.matcher(line.substring(0,m.start())).find()) continue;
            String tail=line.substring(m.end());
            Matcher v=value.matcher(tail);
            if(!v.find())continue;
            String between=tail.substring(0,v.start());
            if(between.length()>30 || between.matches(".*[0-9%<].*"))continue;
            double n=number(v.group(1));
            String unit=v.group(2);
            if(unit.equalsIgnoreCase("g")) n*=1000;
            else if (!unit.equalsIgnoreCase("mg")) n/=1000;
            if(target.equals("g")) n/=1000;
            else if(target.equals("mcg")) n*=1000;
            if(n<0 || n>(target.equals("g")?1000:20000))continue;
            food.put(key,Math.round(n*1000.0)/1000.0);
            return;
        }
    }

    static JSONObject parseLabel(String raw) throws JSONException {
        String[] lines=raw.replaceAll("[\\t ]+"," ").replaceAll("(?i)(?<![a-z])O\\s*(mg|g)\\b","0 $1")
                .split("[\\r\\n]+");
        JSONObject result=new JSONObject().put("text",raw);
        Double calories=energy(lines);
        if(calories==null) return result.put("error","No calorie value found. Fill the frame with the Nutrition Facts panel or enter it manually.");
        Double grams=servingSize(lines);
        JSONObject item=new JSONObject().put("name","Scanned label").put("unit","1 serving")
                .put("kcal",calories).put("grams",grams==null?JSONObject.NULL:grams)
                .put("source","Nutrition label");
        nutrient(item,lines,"protein","protein[s]?|prot[eé]ines?","g",null);
        nutrient(item,lines,"fat","(?:total )?fat|lipides","g","saturated|trans|mono(?:un)?saturated|poly(?:un)?saturated|from");
        nutrient(item,lines,"carbs","(?:total )?carbohydrates?|carbs?|glucides","g",null);
        nutrient(item,lines,"fibre","(?:dietary )?fib(?:er|re)s?","g",null);
        nutrient(item,lines,"sugar","(?:total )?sugars?|sucres?","g","added|includes");
        nutrient(item,lines,"addedSugar","added sugars?","g",null);
        if (!item.has("addedSugar")) {
            Pattern added=Pattern.compile("\\bincludes?\\s+"+NUMBER+"\\s*g\\s+added sugars?", FLAGS);
            for(String line:lines) {
                Matcher m=added.matcher(line);
                if(m.find() && number(m.group(1))<=1000) {
                    item.put("addedSugar",number(m.group(1)));
                    break;
                }
            }
        }
        nutrient(item,lines,"sodium","sodium","mg",null);
        nutrient(item,lines,"satFat","saturated(?: fat)?|satur[eé]s","g",null);
        nutrient(item,lines,"transFat","trans(?: fat)?","g",null);
        nutrient(item,lines,"potassium","potassium","mg",null);
        nutrient(item,lines,"calcium","calcium","mg",null);
        nutrient(item,lines,"iron","iron|fer","mg",null);
        nutrient(item,lines,"cholesterol","cholesterol|cholest[eé]rol","mg",null);
        nutrient(item,lines,"magnesium","magnesium|magn[eé]sium","mg",null);
        nutrient(item,lines,"vitaminD","vitamin[e]? D","mcg",null);
        String note="Confirm each value against the printed panel before saving.";
        if (grams==null) note+=" No serving weight was recognized. Values are per printed serving.";
        return result.put("items",new JSONArray().put(item)).put("source","Nutrition label").put("warning",note);
    }

    static JSONObject parseReceipt(String raw) throws JSONException {
        JSONArray priced=new JSONArray(),others=new JSONArray();
        Pattern costs=Pattern.compile("(?:\\s|^)(?:CAD|USD|\\$)?\\s*-?\\d{1,4}[.,]\\d{2}\\s*(?:[A-Z]{1,3})?\\s*$",FLAGS);
        Pattern discard=Pattern.compile("\\b(?:sub ?total|subtotal|total|cash|change|gst|hst|pst|tax|tps|tvq|taxes|gratuity|tip|tips|restaurant|order|tender|payment|discounts?|visa|interac|mastercard|amex|debit|credit|charge|card|approval|transaction|reference|customer|guest|loyalty|points|cashier|server|employee|register|auth|balance|refund|thank|merci|dine|takeout|delivery|address|street|st|road|rd|ave|avenue|phone|tel|location|terminal|table|subtotal|taxable|savings|receipt|invoice|service|store|member|client|amount|date|account|paid|qty|price|bill|fee|offer|coupon|welcome|www|https?)\\b|[@*#]|[0-9]{4,}",FLAGS);
        for(String row:raw.split("[\\r\\n]+")) {
            String line=row.replaceAll("\\s+"," ").trim();
            if (line.length()>96 || discard.matcher(line).find())continue;
            Matcher price=costs.matcher(line);
            boolean hasPrice=price.find();
            if(hasPrice)line=line.substring(0,price.start());
            line=line.replaceFirst("^[-+.* ]+","").replaceAll("[. $|:~-]+$","").trim();
            if(line.length()<3 || line.length()>65 || !line.matches(".*[a-zA-Z]{2,}.*"))continue;
            if(hasPrice)priced.put(line); else others.put(line);
            if(priced.length()>=30) break;
        }
        JSONArray found=priced.length()>0?priced:others;
        if(found.length()==0)return new JSONObject().put("error","No food lines found. Use a clear photo of the items and prices.");
        return new JSONObject().put("lines",found);
    }
}
