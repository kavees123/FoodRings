package app.foodrings.local;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import java.util.function.BooleanSupplier;
import org.json.JSONObject;

/** A single, bounded, user-requested read. Never coerce items or load HTML, intents or URIs. */
final class ClipboardAnswer {
    private static final int LIMIT=12000;
    private final String status;
    final String text;

    private ClipboardAnswer(String status){this(status,"");}
    private ClipboardAnswer(String status,String text){this.status=status;this.text=text;}

    String json(){
        String value="ok".equals(status)?",\"text\":"+JSONObject.quote(text):"";
        return "{\"status\":"+JSONObject.quote(status)+value+"}";
    }

    private static boolean supported(ClipDescription desc){
        if(desc==null)return false;
        for(int i=0;i<desc.getMimeTypeCount();i++){
            String type=desc.getMimeType(i);
            if(type==null)continue;
            int end=type.indexOf(';');
            type=(end<0?type:type.substring(0,end)).trim();
            if("text/plain".equalsIgnoreCase(type)||"text/html".equalsIgnoreCase(type)
                    ||"text/markdown".equalsIgnoreCase(type)||"text/tab-separated-values".equalsIgnoreCase(type))
                return true;
        }
        return false;
    }

    static ClipboardAnswer read(Context context,BooleanSupplier canRead){
        try{
            if(!canRead.getAsBoolean())return new ClipboardAnswer("focus");
            ClipboardManager manager=context.getSystemService(ClipboardManager.class);
            if(manager==null)return new ClipboardAnswer("denied");
            ClipDescription desc=manager.getPrimaryClipDescription();
            if(!canRead.getAsBoolean())return new ClipboardAnswer("focus");
            if(desc==null)return new ClipboardAnswer("empty");
            if(!supported(desc))return new ClipboardAnswer("unsupported");
            ClipData clip=manager.getPrimaryClip();
            if(!canRead.getAsBoolean())return new ClipboardAnswer("focus");
            if(clip==null||clip.getItemCount()==0)return new ClipboardAnswer("empty");
            // Another app may have replaced the clipboard since we checked its description.
            if(!supported(clip.getDescription()))return new ClipboardAnswer("unsupported");
            CharSequence raw=clip.getItemAt(0).getText();
            if(raw==null)return new ClipboardAnswer("unsupported");
            // Legacy clipboardText() callers use the extra character to reject oversized pastes.
            String text=raw.subSequence(0,Math.min(raw.length(),LIMIT+1)).toString();
            if(!canRead.getAsBoolean())return new ClipboardAnswer("focus");
            if(text.length()>LIMIT)return new ClipboardAnswer("long",text);
            for(int i=0;i<text.length();i++){
                char c=text.charAt(i);
                if(!Character.isWhitespace(c)&&!Character.isSpaceChar(c)&&Character.getType(c)!=Character.FORMAT)
                    return new ClipboardAnswer("ok",text);
            }
            return new ClipboardAnswer("empty",text);
        }catch(RuntimeException unavailable){return new ClipboardAnswer("denied");}
    }
}
