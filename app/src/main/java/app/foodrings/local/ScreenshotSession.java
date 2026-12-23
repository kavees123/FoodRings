package app.foodrings.local;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.ColorSpace;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;
import org.json.JSONException;
import org.json.JSONObject;

/** One in-memory document selection. Only the screenshot worker owns the bitmaps. */
final class ScreenshotSession {
    private static final ExecutorService WORK=Executors.newSingleThreadExecutor(
            r->new Thread(r,"FoodRings-screenshot"));
    private static final int MAX_EDGE=6000,MAX_PIXELS=6000000,PREVIEW_EDGE=1300;
    private final Context ctx;
    private final Handler main=new Handler(Looper.getMainLooper());
    final int token;
    private Consumer<String> listener;
    private boolean picking,ready;
    private volatile boolean closed;
    private volatile int revision;
    private Bitmap image;

    ScreenshotSession(Context context,int token,Consumer<String> listener){
        ctx=context.getApplicationContext();
        this.token=token;
        this.listener=listener;
    }

    void pick(Activity activity,int request){
        picking=true;
        try{
            Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("image/*").putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            activity.startActivityForResult(intent,request);
        }catch(RuntimeException unavailable){
            picking=false;
            error(0,"Could not open the image picker. Try again or paste the text.");
        }
    }

    void selected(int result,Intent data){
        if(closed||!picking)return;
        picking=false;
        if(result!=Activity.RESULT_OK){send(0,"cancel",new JSONObject());return;}
        Uri uri=data==null?null:data.getData();
        open(uri);
    }

    /** For picker results or validated, read-granted image shares only. */
    void open(Uri uri){
        if(closed)return;
        if(uri==null||!"content".equals(uri.getScheme())||Capture.URI.getAuthority().equals(uri.getAuthority())){
            error(0,"Choose a screenshot saved on your phone.");
            return;
        }
        send(0,"loading",new JSONObject());
        WORK.execute(()->load(uri));
    }

    private static Bitmap decode(Context ctx,Uri uri)throws IOException{
        ImageDecoder.Source source=ImageDecoder.createSource(ctx.getContentResolver(),uri);
        Bitmap decoded=ImageDecoder.decodeBitmap(source,(decoder,info,s)->{
            int w=info.getSize().getWidth(),h=info.getSize().getHeight();
            double ratio=Math.min(1.0,Math.min((double)MAX_EDGE/Math.max(w,h),
                    Math.sqrt(MAX_PIXELS/((double)w*h))));
            decoder.setTargetSize(Math.max(1,(int)(w*ratio)),Math.max(1,(int)(h*ratio)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
        });
        int w=decoded.getWidth(),h=decoded.getHeight();
        if(Math.max(w,h)>MAX_EDGE||(long)w*h>MAX_PIXELS){decoded.recycle();throw new IOException();}
        if(decoded.getConfig()==Bitmap.Config.ARGB_8888)return decoded;
        try{
            Bitmap color=decoded.copy(Bitmap.Config.ARGB_8888,false);
            if(color==null)throw new IOException();
            return color;
        }finally{decoded.recycle();}
    }

    private static String preview(Bitmap src)throws IOException{
        int w=src.getWidth(),h=src.getHeight();
        double ratio=Math.min(1.0,(double)PREVIEW_EDGE/Math.max(w,h));
        Bitmap small=Bitmap.createScaledBitmap(src,Math.max(1,(int)(w*ratio)),Math.max(1,(int)(h*ratio)),true);
        try{
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            if(!small.compress(Bitmap.CompressFormat.JPEG,88,bytes))throw new IOException();
            return Base64.encodeToString(bytes.toByteArray(),Base64.NO_WRAP);
        }finally{if(small!=src)small.recycle();}
    }

    private void load(Uri uri){
        if(closed)return;
        try{
            image=decode(ctx,uri);
            if(closed)return;
            send(0,"preview",new JSONObject().put("width",image.getWidth()).put("height",image.getHeight())
                    .put("preview",preview(image)));
        }catch(Exception|OutOfMemoryError failed){
            release();
            error(0,"Could not open this screenshot. Try a smaller PNG or JPEG.");
        }
    }

    void read(double left,double top,double right,double bottom){
        if(closed||!ready)return;
        int job=++revision;
        if(!(0<=left&&left<right&&right<=1&&0<=top&&top<bottom&&bottom<=1)){
            error(job,"Choose an area inside the screenshot.");
            return;
        }
        WORK.execute(()->{
            if(closed||job!=revision)return;
            Bitmap crop=null;
            try{
                int w=image.getWidth(),h=image.getHeight();
                int x=(int)Math.floor(left*w),y=(int)Math.floor(top*h);
                int width=(int)Math.ceil(right*w)-x,height=(int)Math.ceil(bottom*h)-y;
                crop=Bitmap.createBitmap(image,x,y,width,height);
                if(closed||job!=revision)return;
                JSONObject result=ScreenshotOcr.read(ctx,crop);
                if(result==null)throw new IOException();
                send(job,"result",result);
            }catch(Exception|OutOfMemoryError|LinkageError failed){
                error(job,"Could not read this area. Try a closer crop or paste the text.");
            }finally{
                // createBitmap can return its input for a full-frame selection.
                if(crop!=null&&crop!=image)crop.recycle();
            }
        });
    }

    private void error(int job,String message){
        try{send(job,"error",new JSONObject().put("message",message));}
        catch(JSONException ignored){}
    }

    private void send(int job,String stage,JSONObject data){
        if(closed||job!=revision)return;
        final String json;
        try{json=data.put("token",token).put("stage",stage).toString();}
        catch(JSONException invalid){return;}
        main.post(()->{
            if(closed||job!=revision)return;
            if("preview".equals(stage))ready=true;
            listener.accept(json);
        });
    }

    private void release(){
        if(image!=null){image.recycle();image=null;}
    }

    void close(){
        if(closed)return;
        closed=true;
        listener=null;
        // Queue behind any active OCR so its input cannot be recycled mid-read.
        WORK.execute(this::release);
    }
}
