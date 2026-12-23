package app.foodrings.local;
import android.app.*;
import android.content.Context;
import android.graphics.*;
import android.media.FaceDetector;
import android.net.Uri;
import android.view.*;
import android.widget.*;
import java.io.*;
import java.util.*;

/** Explicit, local-only review for every photo that could leave the app. */
final class PhotoGuard {
    interface Callback {void done(boolean started,String message);}
    private final Activity activity;
    private final Callback callback;
    private int generation;
    private Dialog dialog;
    private static final int MINT=0xff8cf6bd, BG=0xff0c1416, PANEL=0xff1e2c30;
    PhotoGuard(Activity activity,Callback cb){this.activity=activity;callback=cb;}
    private int dp(int v){return Math.round(v*activity.getResources().getDisplayMetrics().density);}
    private boolean current(int id){return generation==id&&!activity.isDestroyed()&&!activity.isFinishing();}
    void cancel(){generation++;if(dialog!=null)dialog.dismiss();dialog=null;}
    void prepare(Uri source,boolean retry,boolean backup,String hint){
        cancel();
        final int id=generation;final long permission=PrivacyLog.permit();
        final Context app=activity.getApplicationContext();
        Toast.makeText(activity,"Preparing private preview…",Toast.LENGTH_SHORT).show();
        new Thread(()->{
            try{
                byte[] data;
                if(retry){
                    try(InputStream s=new FileInputStream(Scans.shot(app))){data=MainActivity.bytes(s,6*1024*1024);}
                }else data=Scans.decode(app,source,1152,90);
                BitmapFactory.Options o=new BitmapFactory.Options();o.inMutable=true;o.inPreferredConfig=Bitmap.Config.ARGB_8888;
                Bitmap image=BitmapFactory.decodeByteArray(data,0,data.length,o);
                if(image==null)throw new IOException();
                ArrayList<Rect> faces=proposals(image);
                activity.runOnUiThread(()->{
                    if(!current(id)){image.recycle();return;}
                    try{show(id,permission,image,faces,backup,hint);}
                    catch(RuntimeException|OutOfMemoryError error){
                        cancel();callback.done(false,"Could not open the preview. No upload was made.");
                    }
                });
            }catch(Exception|OutOfMemoryError problem){
                activity.runOnUiThread(()->{if(current(id))callback.done(false,"Could not prepare the photo. Nothing was uploaded.");});
            }finally{if(source==null&&!retry)Capture.file(app).delete();}
        },"FoodRings-private-preview").start();
    }
    private static ArrayList<Rect> proposals(Bitmap img){
        ArrayList<Rect> areas=new ArrayList<>();
        if(img.getWidth()<20||img.getHeight()<20)return areas;
        Bitmap tmp=null;
        try{
            int w=img.getWidth()&~1,h=img.getHeight();
            tmp=Bitmap.createBitmap(w,h,Bitmap.Config.RGB_565);
            new Canvas(tmp).drawBitmap(img,0,0,null);
            FaceDetector.Face[] found=new FaceDetector.Face[12];
            int count=new FaceDetector(w,h,found.length).findFaces(tmp,found);
            for(int i=0;i<count;i++){
                PointF p=new PointF();found[i].getMidPoint(p);
                float a=Math.max(15,found[i].eyesDistance()*1.75f);
                Rect r=new Rect((int)(p.x-a),(int)(p.y-a*1.18f),(int)(p.x+a),(int)(p.y+a*1.47f));
                if(r.intersect(0,0,w,h))areas.add(r);
            }
        }catch(RuntimeException|LinkageError|OutOfMemoryError ignored){}finally{if(tmp!=null)tmp.recycle();}
        return areas;
    }
    /** Coarse resampling followed by bilinear interpolation is baked into sent pixels. */
    static void obscure(Bitmap img,Rect area){
        Rect clip=new Rect(area);
        if(!clip.intersect(0,0,img.getWidth(),img.getHeight()))return;
        Bitmap small=Bitmap.createBitmap(4,4,Bitmap.Config.ARGB_8888);
        Paint f=new Paint(Paint.FILTER_BITMAP_FLAG);
        new Canvas(small).drawBitmap(img,clip,new Rect(0,0,4,4),f);
        new Canvas(img).drawBitmap(small,null,clip,f);
        small.recycle();
    }
    private TextView text(String content,int size,int color){
        TextView t=new TextView(activity);t.setTextSize(size);t.setTextColor(color);t.setText(content);
        t.setPadding(dp(4),dp(4),dp(4),dp(4));return t;
    }
    private Button button(String text,boolean bright){
        Button b=new Button(activity);b.setAllCaps(false);b.setTextSize(14);
        b.setText(text);b.setTextColor(bright?BG:MINT);b.setBackgroundColor(bright?MINT:PANEL);
        b.setPadding(dp(5),dp(6),dp(5),dp(6));b.setMinHeight(dp(45));return b;
    }
    private void show(int id,long permit,Bitmap original,ArrayList<Rect> faces,boolean backup,String hint){
        if(!current(id))return;
        Dialog d=dialog=new Dialog(activity,android.R.style.Theme_Material_NoActionBar);
        ScrollView scroll=new ScrollView(activity);
        LinearLayout v=new LinearLayout(activity);v.setOrientation(LinearLayout.VERTICAL);v.setBackgroundColor(BG);
        v.setPadding(dp(16),dp(14),dp(16),dp(24));scroll.setBackgroundColor(BG);scroll.addView(v);
        v.addView(text("Review photo",23,Color.WHITE));
        v.addView(text("Original metadata removed. Tap faces or drag over private details to blur them. Detection can miss faces.",14,0xffc2d3d1));
        Bitmap edited=original.copy(Bitmap.Config.ARGB_8888,true);
        if(edited==null){callback.done(false,"Could not open preview.");return;}
        ImageView pic=new ImageView(activity);pic.setImageBitmap(edited);pic.setScaleType(ImageView.ScaleType.FIT_CENTER);
        pic.setContentDescription("Preview. Tap or drag to blur an area.");
        int high=Math.max(dp(174),Math.min(dp(380),Math.round(activity.getResources().getDisplayMetrics().heightPixels*.39f)));
        v.addView(pic,new LinearLayout.LayoutParams(-1,high));
        TextView count=text("",13,MINT);v.addView(count);
        ArrayList<Rect> masks=new ArrayList<>(faces);
        Runnable render=()->{
            new Canvas(edited).drawBitmap(original,0,0,null);
            for(Rect r:masks)obscure(edited,r);
            count.setText(masks.isEmpty()?"No areas blurred. Check the preview.":masks.size()+" blurred · check coverage");
            pic.invalidate();
        };
        render.run();
        final float[] start=new float[2];
        pic.setOnTouchListener((view,e)->{
            Matrix inv=new Matrix();if(!pic.getImageMatrix().invert(inv))return false;
            float[] p={e.getX(),e.getY()};inv.mapPoints(p);
            if(e.getAction()==MotionEvent.ACTION_DOWN){
                if(p[0]<0||p[1]<0||p[0]>=edited.getWidth()||p[1]>=edited.getHeight())return false;
                start[0]=p[0];start[1]=p[1];view.getParent().requestDisallowInterceptTouchEvent(true);
            }else if(e.getAction()==MotionEvent.ACTION_UP){
                view.getParent().requestDisallowInterceptTouchEvent(false);
                int rad=Math.max(12,Math.round(.1f*Math.min(edited.getWidth(),edited.getHeight())));
                Rect area=new Rect((int)Math.min(start[0],p[0]),(int)Math.min(start[1],p[1]),(int)Math.max(start[0],p[0]),(int)Math.max(start[1],p[1]));
                if(area.width()<rad/2||area.height()<rad/2)area.inset(-rad,-rad);
                if(masks.size()<96&&area.intersect(0,0,edited.getWidth(),edited.getHeight())){masks.add(area);render.run();}
            }else if(e.getAction()==MotionEvent.ACTION_CANCEL)view.getParent().requestDisallowInterceptTouchEvent(false);
            return true;
        });
        LinearLayout tools=new LinearLayout(activity);
        Button undo=button("Undo blur",false),auto=button("Blur detected ("+faces.size()+")",false);
        tools.addView(undo,new LinearLayout.LayoutParams(0,-2,1));tools.addView(auto,new LinearLayout.LayoutParams(0,-2,1.25f));
        undo.setOnClickListener(x->{if(!masks.isEmpty())masks.remove(masks.size()-1);render.run();});
        auto.setOnClickListener(x->{for(Rect f:faces)if(!masks.contains(f))masks.add(f);render.run();});v.addView(tools);
        v.addView(text("FreeAPI Vision receives this picture"+(hint==null||hint.isEmpty()?".":" and the hint “"+hint+"”.")+" It forwards requests to an AI provider."+(backup?" Food-101 may receive the picture on failure.":"")+" Retention is unverified.",13,0xffd4e3e2));
        Button send=button("Send reviewed photo",true),local=button("Analyse on this phone",false),stop=button("Cancel",false);
        v.addView(send);v.addView(local);v.addView(stop);
        send.setEnabled(PrivacyLog.allowed(permit));
        if(!send.isEnabled())send.setText("Offline only");
        d.setContentView(scroll);
        d.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        d.setOnCancelListener(x->{if(current(id))callback.done(false,"No photo sent.");});
        stop.setOnClickListener(x->d.cancel());
        View.OnClickListener submit=x->{
            boolean online=x==send;
            if(!current(id))return;
            if(online&&!PrivacyLog.allowed(permit)){callback.done(false,"Offline mode is on. No photo sent.");d.dismiss();return;}
            send.setEnabled(false);local.setEnabled(false);
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            boolean ok=false;
            try{
                if(edited.compress(Bitmap.CompressFormat.JPEG,85,bytes))
                    ok=Scans.startReviewed(activity,bytes.toByteArray(),online,online&&backup,online?hint:"");
            }catch(RuntimeException|OutOfMemoryError error){}
            dialog=null;d.dismiss();
            callback.done(ok,ok?"":"Could not start this scan. Try again.");
        };
        send.setOnClickListener(submit);local.setOnClickListener(submit);d.show();
    }
}
