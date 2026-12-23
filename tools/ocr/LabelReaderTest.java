package app.foodrings.local;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;

public class LabelReaderTest {
    static int checks;
    static void assertOk(boolean b, String msg) { if(!b) throw new AssertionError(msg); checks++; }
    static JSONObject nutrients(String text) throws Exception {
        JSONObject result=LabelReader.parseLabel(text);
        assertOk(!result.has("error"),result.toString());
        return result.getJSONArray("items").getJSONObject(0);
    }
    static void eq(JSONObject item, String name, double expected) throws Exception {
        assertOk(item.has(name) && Math.abs(item.getDouble(name)-expected)<.0001,name+" expected "+expected+" from "+item);
    }
    static void code(String digits, BarcodeFormat type, String expected) throws Exception {
        int w=740,h=260;
        BitMatrix bars=new MultiFormatWriter().encode(digits,type,w,h,java.util.Collections.singletonMap(com.google.zxing.EncodeHintType.MARGIN,24));
        int[] pixels=new int[w*h];
        for(int y=0;y<h;y++) for(int x=0;x<w;x++)
            pixels[w*y+x]=bars.get(x,y)?0xff101010:0xfffafafa;
        String read=LabelReader.decodePixels(w,h,pixels);
        assertOk(read.equals(expected),"Expected "+expected+", got "+read);
    }
    public static void main(String[] args) throws Exception {
        JSONObject ca=nutrients("Nutrition Facts\nValeur nutritive\nPer 3/4 cup (175 g)\npour 3/4 tasse (175 g)\nCalories 170\nFat / Lipides 3 g 4%\nSaturated / satures 1.5 g\n+ Trans / trans 0 g 8 %\nCarbohydrate / Glucides 25 g\nFibre / Fibres 0 g 0 %\nSugars / Sucres 15 g 15%\nProtein / Proteines 12 g\nCholesterol / Cholesterol 10 mg\nSodium 120 mg 5%\nPotassium 420 mg 10%\nCalcium 200 mg 15%\nIron / Fer 0,8 mg 4 %");
        eq(ca,"grams",175); eq(ca,"kcal",170); eq(ca,"fat",3); eq(ca,"satFat",1.5); eq(ca,"transFat",0);
        eq(ca,"carbs",25);eq(ca,"fibre",0);eq(ca,"sugar",15);eq(ca,"protein",12);eq(ca,"cholesterol",10);
        eq(ca,"sodium",120);eq(ca,"potassium",420);eq(ca,"calcium",200);eq(ca,"iron",.8);
        assertOk(!ca.has("vitaminD"),"Missing vitamin D must remain unknown");
        JSONObject us=nutrients("Serving size 2 cookies (32g)\nAmount per serving\nCalories 190\nTotal Fat 8g 10%\nSaturated Fat 3g 15%\nTotal Carbohydrate 25g\nDietary Fiber 1g\nTotal Sugars 20g\nIncludes 6g Added Sugars\nProtein 3g\nVitamin D 2mcg 10%");
        eq(us,"grams",32);eq(us,"kcal",190);eq(us,"fat",8);eq(us,"satFat",3);
        eq(us,"carbs",25);eq(us,"fibre",1);eq(us,"sugar",20);eq(us,"protein",3);eq(us,"vitaminD",2);eq(us,"addedSugar",6);
        JSONObject wrap=nutrients("Serving size\n1 package (56 g)\nCalories per serving\n125\nProtein 7g");
        eq(wrap,"grams",56);eq(wrap,"kcal",125);
        JSONObject liquid=nutrients("Per 1 cup (250 mL)\nCalories 150\nSaturated fat 2 g\nProtein 7g\nSodium 0.05g\nCarbohydrates 7%");
        assertOk(liquid.isNull("grams"),liquid.toString());assertOk(!liquid.has("fat"),liquid.toString());
        assertOk(!liquid.has("carbs"),liquid.toString());eq(liquid,"sodium",50);eq(liquid,"protein",7);
        JSONObject mixed=nutrients("Calories per serving 250\nFat 4 g");
        assertOk(mixed.isNull("grams"),mixed.toString());
        assertOk(LabelReader.parseLabel("2000 calories a day is used for general nutrition advice").has("error"),"Do not use footer calories");
        assertOk(LabelReader.parseLabel("Nutrition facts\nProtein 7g").has("error"),"No calorie source");
        JSONArray receipt=LabelReader.parseReceipt("THE CAFE\n111 Main Street\nTel 999 333 1234\nTable 11\nServer Kevin\n1 Chicken Wrap    12.99 H\n2 Iced Latte   $7.65\nSubtotal 20.64\nHST 2.68\nTotal $23.32\nVisa **** 1234\nTHANK YOU").getJSONArray("lines");
        assertOk(receipt.length()==2 && receipt.getString(0).equals("1 Chicken Wrap")&&receipt.getString(1).equals("2 Iced Latte"),receipt.toString());
        code("4006381333931",BarcodeFormat.EAN_13,"4006381333931");
        code("036000291452",BarcodeFormat.UPC_A,"036000291452");
        code("96385074",BarcodeFormat.EAN_8,"96385074");
        code("04252614",BarcodeFormat.UPC_E,"042100005264");
        assertOk(LabelReader.decodePixels(100,50,new int[5000]).isEmpty(),"No invented code");
        if (args.length>0) {
            String text=new String(Files.readAllBytes(new File(args[0]).toPath()),StandardCharsets.UTF_8);
            JSONObject fixture=nutrients(text);
            eq(fixture,"grams",175);eq(fixture,"kcal",170);eq(fixture,"protein",12);
            eq(fixture,"fat",3);eq(fixture,"carbs",25);eq(fixture,"sodium",120);
        }
        System.out.println("LabelReader tests passed: "+checks);
    }
}
