package app.foodrings.local;
import android.content.*;
import android.graphics.*;
import android.net.Uri;
import android.util.*;
import java.io.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

final class Scans {
    private static final ExecutorService POOL=Executors.newSingleThreadExecutor();
    private static volatile String busy="";
    static File shot(Context c){return new File(c.getNoBackupFilesDir(),"review.jpg");}
    static AtomicFile data(Context c){return new AtomicFile(new File(c.getNoBackupFilesDir(),"scan-result.json"));}
    static boolean send(Context c,String label,JSONObject reply){
        try{
            reply.put("kind",label);reply.put("id",Long.toHexString(System.currentTimeMillis()));
            return MainActivity.write(data(c),reply.toString());
        }catch(Exception ignored){return false;}
    }
    static synchronized void clear(Context c){
        if(!busy.isEmpty())return;
        data(c).delete(); shot(c).delete(); ScanAlerts.clear(c);
    }
    /** Invalidate running scans before removing results. A late worker must not
     * recreate a thumbnail, scan result, alert or cache after the user's wipe. */
    static synchronized void emergencyClear(Context c){
        ++sequence;
        Job t=current;
        current=null;
        if(t!=null){
            if(t.deadline!=null)t.deadline.cancel(false);
            if(t.thread!=null)t.thread.interrupt();
            if(t.done!=null)t.done.run();
        }
        busy="";
        clear(c);
        Capture.file(c).delete();
        FoodLookup.forget();
        RestaurantSearch.forget();
    }
    /** Delete only FoodRings-owned temporary files, never a gallery original. */
    static synchronized void expire(Context c,java.time.LocalDate firstDay){
        if(!busy.isEmpty())return;
        long cutoff=firstDay.atStartOfDay(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli();
        File result=data(c).getBaseFile();
        for(File file:new File[]{shot(c), Capture.file(c), result,
                new File(result.getPath()+".bak"),new File(result.getPath()+".new")}){
            if(file.isFile()&&file.lastModified()<cutoff){file.delete();ScanAlerts.clear(c);}
        }
    }
    static synchronized String result(Context c){
        if(!busy.isEmpty())return "{\"busy\":"+JSONObject.quote(busy)+"}";
        try{return new String(data(c).readFully(),StandardCharsets.UTF_8);}
        catch(Exception e){if(shot(c).isFile())return "{\"id\":\"interrupted\",\"kind\":\"meal\",\"error\":\"Scan interrupted. Recheck this photo, or search for the food.\"}";return "{}";}
    }
    static byte[] decode(Context c,Uri uri,int size,int quality)throws IOException{
        ImageDecoder.Source source=uri==null?ImageDecoder.createSource(Capture.file(c)):ImageDecoder.createSource(c.getContentResolver(),uri);
        Bitmap b=ImageDecoder.decodeBitmap(source,(d,inf,s)->{
            int w=inf.getSize().getWidth(), h=inf.getSize().getHeight();
            double scale=Math.min(1.0,(double)size/Math.max(w,h));
            d.setTargetSize(Math.max(1,(int)(w*scale)),Math.max(1,(int)(h*scale)));
            d.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
        });
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        try{if(!b.compress(Bitmap.CompressFormat.JPEG,quality,out))throw new IOException();}finally{b.recycle();}
        return out.toByteArray();
    }
    static String thumb(byte[] bytes){
        try{
            BitmapFactory.Options opt=new BitmapFactory.Options();opt.inSampleSize=4;
            Bitmap big=BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt);
            int side=Math.min(big.getWidth(),big.getHeight());
            Bitmap crop=Bitmap.createBitmap(big,(big.getWidth()-side)/2,(big.getHeight()-side)/2,side,side);
            Bitmap t=Bitmap.createScaledBitmap(crop,108,108,true);
            ByteArrayOutputStream b=new ByteArrayOutputStream();
            t.compress(Bitmap.CompressFormat.JPEG,72,b);
            t.recycle();crop.recycle();big.recycle();
            return Base64.encodeToString(b.toByteArray(),Base64.NO_WRAP);
        }catch(Exception ex){return "";}
    }
    static synchronized boolean start(Context c,Uri gallery,String kind,boolean online,boolean fallback,String hint,boolean reuse,String code){
        // A source URI or an old photo must never go straight to the network.
        if("meal".equals(kind)&&online)return false;
        return begin(c,gallery,kind,false,false,hint,reuse,code,null);
    }
    static synchronized boolean startReviewed(Context c,byte[] jpeg,boolean online,boolean fallback,String hint){
        if(jpeg==null||jpeg.length<4||jpeg.length>5*1024*1024||jpeg[0]!=(byte)0xff||
           jpeg[1]!=(byte)0xd8||!busy.isEmpty())return false;
        return begin(c,null,"meal",online,fallback,hint,false,null,jpeg.clone());
    }
    private static boolean begin(Context c,Uri gallery,String kind,boolean online,boolean fallback,String hint,
                                 boolean reuse,String code,byte[] reviewed){
        if(!busy.isEmpty())return false;
        busy=kind;
        if("meal".equals(kind)) {
            Job task=new Job(c.getApplicationContext(),gallery,online,fallback,hint,reuse,reviewed);
            current=task;
            ScanAlerts.clear(c);
            data(c).delete();
            if(!reuse)shot(c).delete();
            task.deadline=CLOCK.schedule(()->interrupt(task.id),MAX_MILLIS,TimeUnit.MILLISECONDS);
            try {
                if(c.startForegroundService(new Intent(c,ScanService.class).putExtra("job",task.id))==null) launch(task.id,null);
            }catch(RuntimeException restricted){launch(task.id,null);}
            return true;
        }
        final int token=++sequence;
        final long permit=PrivacyLog.permit();
        data(c).delete();
        POOL.execute(()->{
            JSONObject out=new JSONObject();
            try{
                synchronized(Scans.class){if(sequence!=token)return;}
                if(code!=null){out=new JSONObject(FoodNetwork.barcode(code,permit)).put("code",code);}
                else {
                    byte[] bytes=decode(c,gallery,2100,94);
                    if("barcode".equals(kind)){
                        String found=LabelReader.barcode(bytes);
                        if(found==null||found.isEmpty())out.put("error","No readable barcode. Try a closer photo in bright light or type the number.");
                        else out.put("code",found);
                    }else if("receipt".equals(kind))out=new JSONObject(LabelReader.receipt(c,bytes));
                    else if("label".equals(kind))out=new JSONObject(LabelReader.read(c,bytes));
                    else out.put("error","Unknown scan type.");
                }
            }catch(Throwable ex){
                try{out=new JSONObject().put("error","Could not read this image. Try a clearer photo or enter the food manually.");}catch(Exception ignored){}
            }finally{
                synchronized(Scans.class){
                    if(sequence==token){Capture.file(c).delete();send(c,kind,out);busy="";}
                }
            }
        });
        return true;
    }

    // The service has a shorter deadline than Android's shortService limit.
    static final long MAX_MILLIS=150_000L;
    private static final ScheduledExecutorService CLOCK=Executors.newSingleThreadScheduledExecutor();
    private static int sequence=0;
    private static Job current;
    private static final class Job {
        final int id=++sequence;
        final Context app;
        final Uri gallery;
        final boolean online, fallback, reuse;
        final byte[] reviewed;
        final long permit=PrivacyLog.permit();
        final String hint;
        ScheduledFuture<?> deadline;
        Thread thread;
        Runnable done;
        volatile String preview="";
        Job(Context c,Uri g,boolean upload,boolean backup,String text,boolean again,byte[] approved) {
            app=c;gallery=g;online=upload&&approved!=null;fallback=backup;hint=text==null?"":text;reuse=again;
            reviewed=approved;
        }
    }

    static synchronized boolean launch(int id,Runnable onComplete){
        Job task=current;
        if(task==null||task.id!=id||task.thread!=null)return false;
        task.done=onComplete;
        task.thread=new Thread(()->process(task),"FoodRings-meal");
        task.thread.start();
        return true;
    }

    private static synchronized boolean active(Job task){return task==current;}

    private static void process(Job t) {
        Context c=t.app;
        JSONObject out=new JSONObject();
        String outcome="error";
        try {
            byte[] bytes;
            if(t.reuse) {
                try(InputStream in=new FileInputStream(shot(c))){bytes=MainActivity.bytes(in,6*1024*1024);}
            }else{
                bytes=t.reviewed==null?decode(c,t.gallery,1152,85):t.reviewed;
                synchronized(Scans.class) {
                    if(!active(t))return;
                    try(OutputStream stream=new FileOutputStream(shot(c))){stream.write(bytes);}
                }
            }
            if(!active(t))return;
            t.preview=thumb(bytes);
            boolean sendPhoto=t.online&&PrivacyLog.allowed(t.permit)&&active(t);
            if(sendPhoto)out=new JSONObject(FoodNetwork.analyze(c,bytes,t.fallback,t.hint,t.permit));
            if(!active(t))return;
            if(!sendPhoto||out.has("error")||!PrivacyLog.allowed(t.permit)){
                String reason=out.optString("error","");
                JSONObject local=new JSONObject(OfflineFood.analyze(c,bytes));
                if(!local.has("error")&&!reason.isEmpty())local.put("warning","Online scan unavailable. "+local.optString("warning","Check the offline suggestion."));
                out=local;
            }
            if(!active(t))return;
            out.put("thumb",t.preview).put("hint",t.hint);
            JSONObject journal=null;
            if(PhotoSearch.needsName(out)){
                try {journal=new JSONObject(JournalCleanup.load(c));}catch(Exception unavailable){}
            }
            // Resolve nutrition before notifying, even with no visible activity.
            try(InputStream labels=c.getAssets().open("scan-labels.tsv")){
                outcome=PhotoSearch.enrich(out,journal,labels,q->active(t)?FoodLookup.search(q,true,t.permit):"{}",PrivacyLog.allowed(t.permit));
            }catch(Exception missing){
                // WebView can still offer all local matches for this photo.
                outcome=out.has("error")?"none":"suggestions";
            }
        }catch(Throwable failure) {
            try{out=new JSONObject().put("error","Could not read this photo. Try a clearer picture or search by name.");}
            catch(Exception ignored){}
        }finally{finish(t,out,outcome);}
    }

    static synchronized void interrupt(int id){
        Job task=current;
        if(task==null||task.id!=id)return;
        if(task.thread!=null)task.thread.interrupt();
        JSONObject timeout=new JSONObject();
        try{timeout.put("error","Scan timed out. Try again or type a food name.")
                .put("thumb",task.preview).put("hint",task.hint);}
        catch(Exception ignored){}
        finish(task,timeout,"timeout");
    }

    private static synchronized void finish(Job task,JSONObject result,String outcome) {
        if(current!=task)return; // A late HTTP response cannot replace a newer scan.
        current=null;
        task.deadline.cancel(false);
        try {
            Capture.file(task.app).delete();
            if(!send(task.app,"meal",result))outcome="error";
            if(!MainActivity.isViewing(task.app))ScanAlerts.finished(task.app,outcome);
        }finally{
            busy="";
            if(task.done!=null)task.done.run();
        }
    }
}

