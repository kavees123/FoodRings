package app.foodrings.local;

import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Process;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * A single in-memory handoff from the Android Sharesheet to the review UI.
 * Do not coerce a ClipData item to text, dereference a link or persist a URI.
 * No caller-controlled extras are passed on to a camera or other activity.
 */
final class IncomingShare {
    private static final int TEXT_LIMIT=12000;
    private static final String BAD_IMAGE="Choose one screenshot you can open on this phone.";
    private static final String BAD_INPUT="Share one screenshot or plain nutrition text.";
    private final String payload;
    final Uri image;

    private IncomingShare(String kind,String value,Uri uri) {
        JSONObject data=new JSONObject();
        try {
            data.put("kind",kind);
            if(value!=null)data.put("text".equals(kind)?"text":"message",value);
        } catch(JSONException impossible) { throw new AssertionError(impossible); }
        payload=data.toString();
        image=uri;
    }

    private static IncomingShare invalid(String message) {
        return new IncomingShare("error",message,null);
    }

    String json(){return payload;}

    static IncomingShare receive(Context ctx,Intent intent) {
        try{
            if(intent==null||!Intent.ACTION_SEND.equals(intent.getAction()))return invalid(BAD_INPUT);
            String type=intent.getType();
            if(type==null)return invalid(BAD_INPUT);
            type=type.split(";",2)[0].trim().toLowerCase(Locale.ROOT);
            ClipData clip=intent.getClipData();
            if(clip!=null&&clip.getItemCount()!=1)return invalid(BAD_INPUT);
            ClipData.Item item=clip==null?null:clip.getItemAt(0);
            if("text/plain".equals(type)){
                CharSequence raw=intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if(raw==null&&item!=null)raw=item.getText();
                if(raw==null)return invalid(BAD_INPUT);
                if(raw.length()>TEXT_LIMIT)return invalid("Share just the nutrition section, up to 12,000 characters.");
                // Use only the text content. Spans, links and HTML are not rendered.
                String text=raw.toString().trim();
                if(text.isEmpty()||text.length()>TEXT_LIMIT)return invalid(BAD_INPUT);
                return new IncomingShare("text",text,null);
            }
            if(!type.startsWith("image/")||type.length()==6)return invalid(BAD_INPUT);
            Uri stream=intent.getParcelableExtra(Intent.EXTRA_STREAM);
            Uri clipUri=item==null?null:item.getUri();
            if(stream!=null&&clipUri!=null&&!stream.equals(clipUri))return invalid(BAD_IMAGE);
            if(stream==null)stream=clipUri;
            if(stream==null||stream.toString().length()>8192)return invalid(BAD_IMAGE);
            Uri uri=Uri.parse(stream.toString());
            String authority=uri.getAuthority();
            if(!"content".equals(uri.getScheme())||authority==null||authority.isEmpty()||
                Capture.URI.getAuthority().equalsIgnoreCase(authority.substring(authority.lastIndexOf('@')+1)))
                return invalid(BAD_IMAGE);
            // A sender must provide an actual read grant. Never use FoodRings'
            // own permissions as a substitute for that per-document grant.
            if(ctx.checkUriPermission(uri,Process.myPid(),Process.myUid(),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION)!=PackageManager.PERMISSION_GRANTED)
                return invalid("FoodRings could not open this image. Choose it using Screenshot.");
            return new IncomingShare("image",null,uri);
        }catch(RuntimeException badParcel){
            return invalid(BAD_INPUT);
        }
    }
}
