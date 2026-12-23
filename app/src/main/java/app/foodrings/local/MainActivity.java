package app.foodrings.local;
import android.app.*;
import android.appwidget.AppWidgetManager;
import android.os.*;
import android.content.*;
import android.content.res.Configuration;
import android.graphics.Color;
import android.webkit.*;
import android.net.Uri;
import android.provider.MediaStore;
import android.view.*;
import android.widget.*;
import android.util.AtomicFile;
import java.io.*;
import java.nio.charset.StandardCharsets;
import org.json.*;

public final class MainActivity extends Activity {
    private static final int TAKE=31,PICK=32,EXPORT=33,IMPORT=34,ALERTS=35,TRANSFER=36;
    private static volatile int resumed;
    private volatile boolean inFront;

    private Qwen qwen;
    private PhotoGuard guard;
    private static volatile int generation;
    // Serialize the deletion boundary with writes from other live activities.
    private static final Object WRITES=new Object();
    private int started;
    private boolean live(){return started==generation&&!isFinishing()&&!isDestroyed();}
    /** The browser is isolated from the diary WebView and its native bridge. */
    private void launchBrowser(Uri url){
        Intent browse=new Intent(Intent.ACTION_VIEW,url).addCategory(Intent.CATEGORY_BROWSABLE);
        Bundle options=new Bundle();
        options.putBinder("android.support.customtabs.extra.SESSION",null);
        options.putInt("android.support.customtabs.extra.TOOLBAR_COLOR",0xff14221e);
        browse.putExtras(options);
        Intent generic=new Intent(Intent.ACTION_VIEW,Uri.parse("https://example.org/")).addCategory(Intent.CATEGORY_BROWSABLE);
        android.content.pm.ResolveInfo match=getPackageManager().resolveActivity(generic,android.content.pm.PackageManager.MATCH_DEFAULT_ONLY);
        if(match!=null&&match.activityInfo!=null&&!"android".equals(match.activityInfo.packageName))
            browse.setPackage(match.activityInfo.packageName);
        startActivity(browse);
    }
    private void eraseDiary(){
        if(!live()||!inFront)return;
        new AlertDialog.Builder(this)
            .setTitle("Delete local food and chat history?")
            .setMessage("Permanently remove this app’s diary, photos, scans, water, goals, recipes, favourites, restaurant orders, corrections, local chats and network log. FoodRings AI will close in offline mode. This will not delete gallery originals, exported backups, online chats or another installation.")
            .setNegativeButton("Cancel",null)
            .setPositiveButton("Delete local data",(dialog,which)->{
                if(!live())return;
                synchronized(WRITES){generation++;}
                guard.cancel();discardIncoming();
                if(screenshot!=null){screenshot.close();screenshot=null;}
                speech.close();Qwen.reset(ctx);
                PrivacyLog.reset();Scans.emergencyClear(ctx);
                ChatDiary.clear(ctx);Capture.file(ctx).delete();
                boolean ok=JournalCleanup.wipe(ctx);
                getSharedPreferences("fr_vision_status",MODE_PRIVATE).edit().clear().commit();
                try{getSystemService(NotificationManager.class).cancelAll();FoodWidget.refresh(ctx);}catch(Exception ignored){}
                Toast.makeText(ctx,ok?"Local history deleted. Offline only is on.":"Deletion incomplete. Check app storage.",Toast.LENGTH_LONG).show();
                finishAndRemoveTask();
            }).show();
    }
    private boolean aiBrowser(String name,String prompt){
        if(!live()||!inFront||name==null||prompt==null||prompt.trim().isEmpty()||prompt.length()>6000)return false;
        final String address;
        switch(name){
            case "ChatGPT":address="https://chatgpt.com/";break;
            case "Gemini":address="https://gemini.google.com/app";break;
            case "Claude":address="https://claude.ai/";break;
            case "Qwen":address="https://chat.qwen.ai/";break;
            default:return false;
        }
        final long ticket=PrivacyLog.permit();
        if(ticket<0)return false;
        runOnUiThread(()->{
            if(!live()||!inFront||!PrivacyLog.allowed(ticket))return;
            Uri url=Uri.parse(address);
            boolean ok=PrivacyLog.openBrowser(url.getHost(),"AI website","Opened the site only. Your question was copied locally. Pasting and sending happen in the browser.",()->{
                ClipData clip=ClipData.newPlainText("Meal question",prompt);
                PersistableBundle flags=new PersistableBundle();
                flags.putBoolean("android.content.extra.IS_SENSITIVE",true);
                clip.getDescription().setExtras(flags);
                getSystemService(ClipboardManager.class).setPrimaryClip(clip);
                launchBrowser(url);
            });
            if(!ok)event("info","Could not open the site. Check offline mode or your browser.");
        });
        return true;
    }
    private int afterPermission;
    static boolean isViewing(Context c) {
        try {
            PowerManager power=c.getSystemService(PowerManager.class);
            KeyguardManager lock=c.getSystemService(KeyguardManager.class);
            return resumed>0&&power!=null&&power.isInteractive()&&(lock==null||!lock.isKeyguardLocked());
        }catch(RuntimeException unavailable){return false;}
    }
    private static final String LOCAL="https://foodrings.invalid/";
    static final int LIMIT=40*1024*1024;
    private WebView web;
    private boolean ready,cloud,alt;
    private String kind="",hint="";
    private volatile String action="home",favouriteId="";
    private final Object shareLock=new Object();
    private IncomingShare incoming;
    private Uri sharedImage;
    private VoiceInput speech;
    private int configure=-1;
    private Context ctx;
    private String waiting="";
    private ScreenshotSession screenshot;
    private int screenshotRequest=0x4000;
    private final java.util.concurrent.atomic.AtomicBoolean lookingForFood=new java.util.concurrent.atomic.AtomicBoolean();
    private final java.util.concurrent.atomic.AtomicBoolean lookingForPlace=new java.util.concurrent.atomic.AtomicBoolean();

    static byte[] bytes(InputStream in,int limit)throws IOException{
        if(in==null)throw new IOException();
        ByteArrayOutputStream out=new ByteArrayOutputStream(); byte[] b=new byte[8192];int n;
        while((n=in.read(b))!=-1){if(out.size()+n>limit)throw new IOException();out.write(b,0,n);}
        return out.toByteArray();
    }
    static boolean write(AtomicFile file,String value){
        FileOutputStream out=null;
        try{out=file.startWrite();out.write(value.getBytes(StandardCharsets.UTF_8));file.finishWrite(out);return true;}
        catch(Exception ex){if(out!=null)file.failWrite(out);return false;}
    }
    @Override public void onCreate(Bundle s){
        super.onCreate(s);ctx=getApplicationContext();started=generation;
        PrivacyLog.init(ctx);ChatDiary.messages(ctx);
        qwen=new Qwen(this,json->event("qwen",json));
        guard=new PhotoGuard(this,(ok,message)->{if(ok)event("scan","");else event("info",message);});
        JournalCleanup.schedule(ctx);
        try{MealReminders.ensure(ctx);}catch(RuntimeException unavailable){}
        speech=new VoiceInput(this,json->event("voice",json));
        applyIntent(getIntent());
        if(s!=null){action="home";discardIncoming();kind=s.getString("kind","");cloud=s.getBoolean("cloud");alt=s.getBoolean("alt");hint=s.getString("hint","");afterPermission=s.getInt("after",0);}
        LinearLayout holder=new LinearLayout(this);holder.setBackgroundColor(Color.rgb(11,20,17));
        if(Build.VERSION.SDK_INT>=35)holder.setOnApplyWindowInsetsListener((v,i)->{
            android.graphics.Insets p=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
            v.setPadding(p.left,p.top,p.right,p.bottom);return WindowInsets.CONSUMED;
        });
        web=new WebView(this);web.setBackgroundColor(Color.rgb(11,20,17));
        holder.addView(web,new LinearLayout.LayoutParams(-1,-1));setContentView(holder);
        WebSettings opt=web.getSettings();
        opt.setJavaScriptEnabled(true);opt.setDomStorageEnabled(false);
        opt.setAllowContentAccess(false);opt.setAllowFileAccess(false);
        opt.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        opt.setCacheMode(WebSettings.LOAD_NO_CACHE);
        opt.setSupportMultipleWindows(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                String url=req.getUrl().toString();
                if(url.startsWith("data:image/"))return null;
                if(url.startsWith(LOCAL)){
                    String f=url.substring(LOCAL.length());
                    if(f.matches("[a-zA-Z0-9_-]+\\.(js|css|html)")){
                        String mime=f.endsWith(".js")?"application/javascript":f.endsWith(".css")?"text/css":"text/html";
                        try{return new WebResourceResponse(mime,"UTF-8",getAssets().open(f));}catch(Exception ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(),"Android");
        web.loadUrl(LOCAL+"index.html");
    }
    @Override protected void onSaveInstanceState(Bundle b){super.onSaveInstanceState(b);b.putInt("after",afterPermission);b.putString("kind",kind);b.putString("hint",hint);b.putBoolean("cloud",cloud);b.putBoolean("alt",alt);}
    private void discardIncoming(){
        synchronized(shareLock){
            incoming=null;sharedImage=null;
            if("share".equals(action))action="home";
        }
    }
    private void applyIntent(Intent i){
        configure=-1;action="home";favouriteId="";
        discardIncoming();
        if(i!=null&&Intent.ACTION_SEND.equals(i.getAction())){
            // A share never inherits camera, widget, or network-related extras.
            IncomingShare share=IncomingShare.receive(ctx,i);
            synchronized(shareLock){incoming=share;action="share";}
            setIntent(new Intent(this,MainActivity.class));
            return;
        }
        try{
            int id=i.getIntExtra("configure",-1);
            if(AppWidgetManager.ACTION_APPWIDGET_CONFIGURE.equals(i.getAction()))id=i.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,-1);
            if(id>0){configure=id;setResult(RESULT_CANCELED,new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));}
            String a=i.getStringExtra("action");
            if(a!=null&&a.matches("home|photo|search|favourites|barcode|scanResult|screenshot|paste|voice|water|quickFav|ask|outside|log")){
                if("quickFav".equals(a)){
                    String key=i.getStringExtra("favouriteId");
                    if(key!=null&&key.matches("[a-z0-9]{1,96}"))favouriteId=key;
                }
                action=a;
            }
        }catch(Exception ignored){}
    }
    @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);applyIntent(i);if(ready)event("intent","");}
    @Override protected void onResume(){
        super.onResume();if(!live()){finish();return;} ChatDiary.messages(ctx);PrivacyLog.prune();
        if(!inFront){inFront=true;resumed++;}
        speech.resume();
        if(ready)event("resume","");
    }
    @Override public void onWindowFocusChanged(boolean hasFocus){
        super.onWindowFocusChanged(hasFocus);
        if(hasFocus&&inFront&&speech!=null)speech.resume();
    }
    @Override protected void onPause(){
        if(inFront){inFront=false;resumed--;}
        speech.pause();
        super.onPause();
    }
    private void requestAlerts(int next){
        boolean needs=Build.VERSION.SDK_INT>=33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                !=android.content.pm.PackageManager.PERMISSION_GRANTED;
        SharedPreferences prefs=ctx.getSharedPreferences("scan_alerts",MODE_PRIVATE);
        boolean asked=prefs.getBoolean("asked",false);
        if(needs&&(!asked||(next==0&&shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS)))){
            afterPermission=next;
            try{
                prefs.edit().putBoolean("asked",true).apply();
                requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS},ALERTS);
                return;
            }catch(RuntimeException e){ afterPermission=0; }
        }
        if(next==TAKE||next==PICK)choose(next);
        else ScanAlerts.openSettings(this);
    }
    @Override public void onRequestPermissionsResult(int request,String[] names,int[] grants){
        super.onRequestPermissionsResult(request,names,grants);
        if(request==VoiceInput.REQUEST){
            speech.permission(grants.length>0&&grants[0]==android.content.pm.PackageManager.PERMISSION_GRANTED);
            return;
        }
        if(request==785){if(ready)event("alerts","");return;}
        if(request!=ALERTS)return;
        int next=afterPermission;afterPermission=0;
        if(next==TAKE||next==PICK)choose(next);
        else if(ready)event("alerts","");
    }
    // An explicit user action only. The URL contains the displayed food search
    // and fixed nutrition terms. No photo, branches or other diary fields.
    private void browserSearch(String name){
        if(name==null)return;
        String q=name.trim();
        if(q.length()<2||q.length()>80||q.contains("://")||q.contains("@")||q.matches(".*[0-9]{7,}.*"))return;
        Uri address=Uri.parse("https://www.google.com/search").buildUpon()
                .appendQueryParameter("q",q+" nutrition calories protein").build();
        try{
            if(!PrivacyLog.openBrowser("www.google.com","Google Search",q+" nutrition calories protein",()->launchBrowser(address)))event("info","Browser unavailable or offline only is on.");
        }catch(RuntimeException noBrowser){event("info","Unable to open a browser. Try the in-app search.");}
    }
    @Override public void onConfigurationChanged(Configuration c){super.onConfigurationChanged(c);try{FoodWidget.refresh(ctx);}catch(Exception ignored){}if(ready)event("resume","");}
    @Override public void onBackPressed(){if(!ready)finish();else event("back","");}
    @Override protected void onDestroy(){
        ready=false;
        if(guard!=null)guard.cancel();if(qwen!=null)qwen.close();
        if(speech!=null)speech.close();
        discardIncoming();
        if(screenshot!=null){screenshot.close();screenshot=null;}
        if(web!=null){web.removeJavascriptInterface("Android");web.destroy();web=null;}
        super.onDestroy();
    }
    private void event(String tag,String payload){
        runOnUiThread(()->{
            if(!live()||web==null)return;
            String js="window.frEvent("+JSONObject.quote(tag)+","+JSONObject.quote(payload)+");";
            if(ready)web.evaluateJavascript(js,null);else waiting=js;
        });
    }
    private void choose(int request){
        try{
            Intent i;
            if(request==TAKE){
                Capture.file(this).delete();
                i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT,Capture.URI)
                    .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("Food photo",Capture.URI));
            }else if(request==EXPORT){
                i=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE,"FoodRings-AI-"+java.time.LocalDate.now()+".json");
            }else{
                i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(request==PICK?"image/*":"*/*");
            }
            if(PrivacyLog.offline()&&request!=TAKE)i.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
            startActivityForResult(i,request);
        }catch(Exception e){event("info","Could not open that tool. Choose another option.");}
    }
    @Override protected void onActivityResult(int req,int result,Intent i){
        super.onActivityResult(req,result,i);
        if(!live())return;
        if(req==Qwen.IMPORT){qwen.selected(result,i);return;}
        if(req>=0x4000&&req<=0x7fff){
            if(screenshot!=null&&req==screenshotRequest)screenshot.selected(result,i);
            return;
        }
        if(req==TAKE)revokeUriPermission(Capture.URI,Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        if(result!=RESULT_OK){if(req==TAKE)Capture.file(this).delete();return;}
        Uri uri=i==null?null:i.getData();
        if(req!=TAKE&&(uri==null||!"content".equals(uri.getScheme())||Capture.URI.getAuthority().equals(uri.getAuthority())))return;
        if(req==PICK||req==TAKE){
            if("meal".equals(kind)&&cloud&&!PrivacyLog.offline()){
                guard.prepare(req==TAKE?null:uri,false,alt,hint);return;
            }
            if(Scans.start(ctx,req==TAKE?null:uri,kind,false,false,"",false,null))event("scan","");else event("info","A scan is already running.");
        }else if(req==EXPORT||req==IMPORT||req==TRANSFER){
            new Thread(()->{
                try{
                    if(req==EXPORT){
                        String clean=JournalCleanup.load(ctx);
                        if(clean.isEmpty()||"!".equals(clean))throw new IOException();
                        byte[] b=clean.getBytes(StandardCharsets.UTF_8);
                        try(OutputStream o=getContentResolver().openOutputStream(uri,"wt")){o.write(b);}
                        event("info","Backup saved.");
                    }else{
                        try(InputStream in=getContentResolver().openInputStream(uri)){
                            byte[] b=bytes(in,LIMIT);String value=new String(b,StandardCharsets.UTF_8);
                            value=JournalCleanup.prepare(value);
                            if("!".equals(value))throw new IOException();
                            event(req==TRANSFER?"transfer":"restore",value);
                        }
                    }
                }catch(Exception e){event("info","Could not read or write the FoodRings backup.");}
            }).start();
        }
    }
    public final class Bridge {
        @JavascriptInterface public boolean offline(){return PrivacyLog.offline();}
        @JavascriptInterface public boolean setOffline(boolean value){return live()&&PrivacyLog.setOffline(value);}
        @JavascriptInterface public String networkHistory(){return PrivacyLog.snapshot();}
        @JavascriptInterface public void clearNetwork(){PrivacyLog.clear();}
        @JavascriptInterface public void eraseLocal(){runOnUiThread(()->eraseDiary());}
        @JavascriptInterface public String askMessages(){return live()?ChatDiary.messages(ctx):"[]";}
        @JavascriptInterface public boolean askRemember(String role,String text){synchronized(WRITES){return live()&&ChatDiary.add(ctx,role,text);}}
        @JavascriptInterface public void askClear(){ChatDiary.clear(ctx);}
        @JavascriptInterface public boolean askWeb(String name,String question){return aiBrowser(name,question);}
        @JavascriptInterface public String qwenStatus(){return qwen.status();}
        @JavascriptInterface public void qwenAction(String action){if(live())qwen.action(action);}
        @JavascriptInterface public void qwenAsk(String text,int token){if(live())qwen.ask(text,token);}

        @JavascriptInterface public String favouriteId(){return favouriteId;}
        @JavascriptInterface public String reminders(){return MealReminders.settings(ctx);}
        @JavascriptInterface public boolean saveReminders(String settings){return MealReminders.save(ctx,settings);}
        @JavascriptInterface public boolean reminderAlerts(){return MealReminders.allowed(ctx);}
        @JavascriptInterface public void reminderPermission(){runOnUiThread(()->MealReminders.request(MainActivity.this));}
        @JavascriptInterface public boolean voiceAvailable(){return VoiceInput.available(ctx);}
        @JavascriptInterface public void startVoice(int token){runOnUiThread(()->{if(ready)speech.start(token);});}
        @JavascriptInterface public void stopVoice(int token){runOnUiThread(()->speech.stop(token));}
        @JavascriptInterface public void cancelVoice(int token){runOnUiThread(()->speech.cancel(token));}
        @JavascriptInterface public String consumeShare(){
            synchronized(shareLock){
                if(incoming==null)return "{}";
                IncomingShare share=incoming;
                incoming=null;sharedImage=share.image;action="home";
                return share.json();
            }
        }
        @JavascriptInterface public void discardShare(){discardIncoming();}
        @JavascriptInterface public void ready(){runOnUiThread(()->{ready=true;if(!waiting.isEmpty()&&web!=null){web.evaluateJavascript(waiting,null);waiting="";}});}
        @JavascriptInterface public String prepare(String raw){return JournalCleanup.prepare(raw);}
        @JavascriptInterface public String load(){return JournalCleanup.load(ctx);}
        @JavascriptInterface public boolean save(String value,String summary){
            synchronized(WRITES){
                if(!live()||!JournalCleanup.save(ctx,value))return false;
                try{MealReminders.saved(ctx,value);}catch(RuntimeException ignored){}
                update(summary);return true;
            }
        }
        @JavascriptInterface public void update(String summary){
            synchronized(WRITES){
                if(!live()||summary==null||summary.length()>10000)return;
                try{FoodWidget.publish(ctx,summary);}catch(RuntimeException ignored){}
            }
        }
        @JavascriptInterface public int refreshWidgets(){
            try{return FoodWidget.refresh(ctx);}catch(RuntimeException failed){return -1;}
        }
        @JavascriptInterface public void sharedScreenshot(int token){
            Uri shared;
            synchronized(shareLock){shared=sharedImage;sharedImage=null;}
            openScreenshot(token,true,shared);
        }
        @JavascriptInterface public void pickScreenshot(int token){openScreenshot(token,false,null);}
        private void openScreenshot(int token,boolean fromShare,Uri image){
            runOnUiThread(()->{
                // Initial ACTION_SEND can arrive before the WebView's ready() callback.
                if(isFinishing()||web==null)return;
                if(screenshot!=null)screenshot.close();
                // A late picker reply must never become the next session's image.
                screenshotRequest=screenshotRequest==0x7fff?0x4000:screenshotRequest+1;
                screenshot=new ScreenshotSession(ctx,token,json->event("screenshot",json));
                if(fromShare)screenshot.open(image);
                else screenshot.pick(MainActivity.this,screenshotRequest);
            });
        }
        @JavascriptInterface public void readScreenshot(int token,double left,double top,double right,double bottom){
            runOnUiThread(()->{
                if(screenshot!=null&&screenshot.token==token)screenshot.read(left,top,right,bottom);
            });
        }
        @JavascriptInterface public void clearScreenshot(int token){
            runOnUiThread(()->{
                if(screenshot!=null&&screenshot.token==token){screenshot.close();screenshot=null;}
            });
        }
        /** Both bridge methods are invoked only by explicit Paste buttons. */
        private ClipboardAnswer readPaste(){
            return ClipboardAnswer.read(MainActivity.this,()->live()&&inFront&&isViewing(ctx)&&hasWindowFocus());
        }
        @JavascriptInterface public String clipboardText(){return readPaste().text;}
        @JavascriptInterface public String pasteAnswer(){return readPaste().json();}
        /** Only user-submitted text or an opted-in dish name goes to the fixed endpoints. */
        @JavascriptInterface public boolean lookupText(String scope,String text,int request){
            final long permit=PrivacyLog.permit();if(permit<0||!live())return false;
            boolean global="worldPlace".equals(scope),place=global||"place".equals(scope);
            if((!place&&!"food".equals(scope))||text==null||request<=0)return false;
            String q=text.trim();
            if(q.length()<2||q.length()>90||q.contains("://")||q.contains("@")||q.matches(".*[0-9]{7,}.*"))return false;
            java.util.concurrent.atomic.AtomicBoolean lock=place?lookingForPlace:lookingForFood;
            if(!lock.compareAndSet(false,true))return false;
            new Thread(()->{
                String result;
                try{result=place?RestaurantSearch.search(q,global,permit):FoodLookup.search(q,false,permit);}
                catch(Exception e){result="{\"error\":\"Search unavailable. Try a local match.\"}";}
                finally{lock.set(false);}
                if(result==null||result.length()>180000)result="{}";
                event("lookup",new JSONArray().put(request).put(scope).put(result).toString());
            },"FoodRings-lookup").start();
            return true;
        }
        @JavascriptInterface public boolean alertsEnabled(){return ScanAlerts.enabled(ctx);}
        @JavascriptInterface public void manageAlerts(){runOnUiThread(()->requestAlerts(0));}
        @JavascriptInterface public boolean canReview(){return isViewing(ctx);}
        @JavascriptInterface public void searchWeb(String text){runOnUiThread(()->browserSearch(text));}
        @JavascriptInterface public boolean isDark(){return (ctx.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)==Configuration.UI_MODE_NIGHT_YES;}
        @JavascriptInterface public String action(){return action;}
        @JavascriptInterface public int configureId(){return configure;}
        @JavascriptInterface public void exit(){runOnUiThread(()->finish());}
        @JavascriptInterface public String ids(){return FoodWidget.ids(ctx);}
        @JavascriptInterface public String config(int id){return FoodWidget.config(ctx,id);}
        @JavascriptInterface public String previewWidget(String config,String summary){return WidgetPreview.render(MainActivity.this,config,summary);}
        @JavascriptInterface public boolean setWidget(int id,String conf){
            try{
                if(configure>0&&configure!=id)return false;
                FoodWidget.configure(ctx,id,conf); FoodWidget.refresh(ctx);
                if(configure>0)runOnUiThread(()->{setResult(RESULT_OK,new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id));finish();});
                return true;
            }catch(Exception ex){return false;}
        }
        @JavascriptInterface public void pick(String type,boolean camera,boolean online,boolean backup,String restaurant){
            if(!type.matches("meal|label|barcode|receipt"))return;
            runOnUiThread(()->{kind=type;cloud=online;alt=backup;hint=restaurant;int next=camera?TAKE:PICK;if(type.equals("meal"))requestAlerts(next);else choose(next);});
        }
        @JavascriptInterface public void reviewRetry(boolean backup,String restaurant){
            runOnUiThread(()->{if(live())guard.prepare(null,true,backup,restaurant);});
        }
        @JavascriptInterface public boolean retry(boolean online,boolean backup,String restaurant){return live()&&Scans.start(ctx,null,"meal",false,false,"",true,null);}
        @JavascriptInterface public boolean product(String code){return live()&&!PrivacyLog.offline()&&Scans.start(ctx,null,"barcode",false,false,"",false,code);}
        @JavascriptInterface public String status(){return FoodNetwork.status(ctx);}
        @JavascriptInterface public String result(){return Scans.result(ctx);}
        @JavascriptInterface public void discard(){Scans.clear(ctx);}
        @JavascriptInterface public void exportData(){runOnUiThread(()->choose(EXPORT));}
        @JavascriptInterface public void importDiary(){
            runOnUiThread(()->{if(live())choose(TRANSFER);});
        }
        // Keep both the new diary and the read-only export intact if the
        // selected file is stale, or a second activity adds food during review.
        @JavascriptInterface public boolean saveTransfer(String value,String summary,String expectedRev,String today){
            synchronized(WRITES){
                if(!live()||!java.time.LocalDate.now().toString().equals(today))return false;
                try{
                    String current=JournalCleanup.load(ctx);
                    if("!".equals(current))return false;
                    String merged=JournalRetention.protectTransfer(current,value,expectedRev);
                    return save(merged,summary);
                }catch(Exception|StackOverflowError|OutOfMemoryError e){return false;}
            }
        }
        @JavascriptInterface public void importData(){runOnUiThread(()->choose(IMPORT));}
        @JavascriptInterface public String notices(){
            StringBuilder result=new StringBuilder();
            for(String name:new String[]{"credits.txt","qwen-license.txt","lucide-license.txt","apache-2.txt"})try(InputStream in=getAssets().open(name)){result.append(new String(bytes(in,1024*1024),StandardCharsets.UTF_8)).append("\n\n");}catch(Exception ignored){}
            return result.toString();
        }
    }
}
