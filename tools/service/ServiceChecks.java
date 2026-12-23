package app.foodrings.local;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import java.nio.file.Files;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class ServiceChecks {
    private static final Context app = Context.app;
    private static final int SHORT = ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE;
    private static int checks, startId = 100;
    private static ScanService service;
    private static String scenario;

    private static void check(boolean ok, String description) {
        if (!ok) throw new AssertionError(scenario + " – " + description);
        checks++;
    }

    private static void setup(String name) throws Exception {
        scenario = name;
        Handler.drain();
        check(Context.pending == null, "unclaimed service start");
        check(Context.power.acquired == Context.power.released, "leaked wake lock");
        Scans.clear(app);
        check(result().length()==0, "scan state persisted after cleanup");
        service = new ScanService();
        Build.VERSION.SDK_INT = 35;
        PrivacyLog.permission=1;
        Context.permission = 0;
        Context.restricted = Context.missing = Context.power.reject = false;
        Context.manager.enabled = true;
        Context.manager.denyOnPost = false;
        ImageDecoder.unreadable = false;
        MainActivity.visible = true;
        MainActivity.failWrite = false;
        MainActivity.attempts = FoodLookup.calls = FoodNetwork.calls = 0;
    }

    private static JSONObject result() throws Exception { return new JSONObject(Scans.result(app)); }

    private static FoodNetwork.Request start(String hint, boolean online, boolean reuse) throws Exception {
        MainActivity.wrote = new CountDownLatch(1);
        FoodNetwork.next = new FoodNetwork.Request();
        if (!reuse) Files.write(Capture.file(app).toPath(),new byte[]{1,2,3});
        boolean accepted=online&&!ImageDecoder.unreadable?
                Scans.startReviewed(app,reuse?Files.readAllBytes(Scans.shot(app).toPath()):new byte[]{-1,-40,42,-1,-39},true,false,hint):
                Scans.start(app,null,"meal",false,false,hint,reuse,null);
        check(accepted, "start rejected");
        check(Context.manager.alerts.isEmpty(), "old notification not cleared");
        if (online && !ImageDecoder.unreadable) check("meal".equals(result().getString("busy")), "not busy");
        return FoodNetwork.next;
    }

    private static FoodNetwork.Request start() throws Exception { return start("sample",true,false); }

    private static void dispatch() {
        Intent intent = Context.pending;
        Context.pending = null;
        check(intent!=null && intent.target==ScanService.class, "incorrect service intent");
        check(intent.getIntExtra("job",0)>0, "missing job token");
        check(service.onStartCommand(intent,0,++startId)==Service.START_NOT_STICKY, "sticky service");
    }

    private static void promoted() {
        check(service.promoted==ScanAlerts.PROGRESS_ID && service.progress!=null
                && service.progress.ongoing, "missing foreground progress");
        check(service.type==(Build.VERSION.SDK_INT>=34 ? SHORT : 0), "wrong service type");
        check(Context.power.acquired-Context.power.released==1, "no CPU lock during scan");
        check(Context.power.timeout>=Scans.MAX_MILLIS && Context.power.timeout<180_000L, "CPU lock duration");
    }

    private static void stopped() {
        Handler.drain();
        check(service.stoppedId==startId && service.stops==1, "wrong or duplicate stop");
        check(service.removals==1 && service.progress==null, "progress left behind");
        check(Context.power.released==Context.power.acquired, "CPU lock held after exit");
    }

    private static void alert(String title) {
        if (title==null) {
            check(Context.manager.alerts.isEmpty(), "unexpected completion alert");
        } else {
            check(Context.manager.alerts.size()==1, "expected a single completion alert");
            Notification n = Context.manager.alerts.values().iterator().next();
            check(title.equals(n.title), "wrong completion alert " + n.title);
        }
    }

    private static JSONObject stored() throws Exception {
        check(MainActivity.wrote.await(3,TimeUnit.SECONDS), "missing persistence");
        JSONObject data = result(); // waits for synchronized finish() to exit
        check(MainActivity.attempts==1, "stale worker wrote a second result");
        check(data.has("id") && "meal".equals(data.getString("kind")), "wrong result identity");
        check(!Capture.file(app).exists(), "temporary capture retained");
        return data;
    }

    private static void cold(boolean background) throws Exception {
        setup(background ? "background completion" : "visible completion");
        if (!background) Build.VERSION.SDK_INT=30;
        FoodNetwork.Request pending = start();
        check(FoodNetwork.calls==0, "work ran before cold service was promoted");
        int job = Context.pending.getIntExtra("job",0);
        dispatch();
        pending.await();
        promoted();
        int attempts = Context.launches;
        check(!Scans.start(app,new Uri(),"meal",true,false,"duplicate",false,null), "second scan accepted");
        check(Context.launches==attempts && !Scans.launch(job,null), "duplicate service launch");
        check(Scans.shot(app).isFile(), "no private review file");
        Scans.clear(app);
        check(Scans.shot(app).isFile(), "active scan cleared");
        MainActivity.visible=!background;
        pending.complete();
        JSONObject data = stored();
        check("sample".equals(data.getString("hint")) && !data.getString("thumb").isEmpty(), "missing review metadata");
        check("nutrition for test meal".equals(data.getString("match")), "nutrition missing before notification");
        check(FoodLookup.calls==1 && FoodNetwork.calls==1, "lookup count");
        alert(background ? "Possible match ready" : null);
        stopped();
        service.onDestroy();
        check(MainActivity.attempts==1, "destroy repeated completion");
    }

    private static void restrictions() throws Exception {
        for (String mode : new String[]{"start rejected","missing service","promotion denied","lock denied",
                                        "permission denied","notifications disabled","permission revoked at post"}) {
            setup(mode);
            boolean dispatchable = true;
            switch (mode) {
                case "start rejected": Context.restricted=true; dispatchable=false; break;
                case "missing service": Context.missing=true; dispatchable=false; break;
                case "promotion denied": service.denyForeground=true; break;
                case "lock denied": Context.power.reject=true; break;
                case "permission denied": Context.permission=-1; break;
                case "notifications disabled": Context.manager.enabled=false; break;
                case "permission revoked at post": Context.manager.denyOnPost=true; break;
            }
            int locks = Context.power.acquired;
            FoodNetwork.Request pending = start();
            if (dispatchable) dispatch();
            pending.await();
            if (dispatchable && !service.denyForeground && !Context.power.reject) promoted();
            else check(Context.power.acquired==locks, "unexpected lock");
            if (service.denyForeground) service.onDestroy();
            MainActivity.visible=false;
            pending.complete();
            check("test meal".equals(stored().getString("food")), "result lost under restriction");
            boolean allowed = Context.permission==0 && Context.manager.enabled && !Context.manager.denyOnPost;
            alert(allowed ? "Possible match ready" : null);
            if (dispatchable) stopped();
            else check(service.progress==null && service.stops==0, "phantom service");
        }
    }

    // Fire the actual scheduled task on demand without sleeping for 150 seconds.
    private static ScheduledFuture<?> deadline() throws Exception {
        var current = Scans.class.getDeclaredField("current");
        current.setAccessible(true);
        Object job = current.get(null);
        var field = job.getClass().getDeclaredField("deadline");
        field.setAccessible(true);
        ScheduledFuture<?> timer = (ScheduledFuture<?>)field.get(job);
        check(timer.getDelay(TimeUnit.MILLISECONDS)>0 && timer.getDelay(TimeUnit.MILLISECONDS)<180_000L,
                "deadline outside short-service window");
        return timer;
    }

    private static void timeout(String mode) throws Exception {
        setup(mode);
        FoodNetwork.Request pending=start();
        int job=Context.pending.getIntExtra("job",0);
        ScheduledFuture<?> timer=deadline();
        dispatch();
        pending.await();
        promoted();
        MainActivity.visible=false;
        switch (mode) {
            case "deadline": ((Runnable)timer).run(); break;
            case "API 34 timeout": service.onTimeout(startId); break;
            case "API 35 timeout": service.onTimeout(startId,SHORT); break;
            case "service destroyed": service.onDestroy(); break;
            default: throw new AssertionError();
        }
        JSONObject timed=stored();
        check(timed.getString("error").contains("timed out") && timed.has("thumb"), "no timeout review");
        check(timer.isDone(), "deadline still pending");
        alert("Scan timed out");
        stopped();
        String before = Scans.result(app);
        Scans.interrupt(job);
        service.onTimeout(startId,SHORT);
        pending.complete();
        check(pending.interrupted, "worker was never interrupted");
        check(before.equals(Scans.result(app)) && MainActivity.attempts==1, "late reply replaced timeout");
        check(FoodLookup.calls==0, "timed-out worker still searched online");
        stopped();
    }

    private static void staleCallbacks() throws Exception {
        setup("new scan before old stop callback");
        FoodNetwork.Request old=start();
        int oldJob=Context.pending.getIntExtra("job",0);
        dispatch();
        int oldStart=startId;
        old.await();
        MainActivity.visible=false;
        ((Runnable)deadline()).run();
        stored();
        alert("Scan timed out");
        int decodes=ImageDecoder.decodes;
        FoodNetwork.Request fresh=start("retry",true,true);
        dispatch();
        fresh.await();
        Handler.drain();
        Scans.interrupt(oldJob);
        service.onTimeout(oldStart,SHORT);
        check(result().has("busy") && service.stops==0, "old callback stopped new scan");
        check(decodes==ImageDecoder.decodes, "retry decoded the original capture again");
        promoted();
        fresh.complete();
        stopped();
        String before=Scans.result(app);
        old.complete();
        Handler.drain();
        check(before.equals(Scans.result(app)) && "retry".equals(result().getString("hint")), "stale reply replaced retry");
        check(MainActivity.attempts==2 && FoodLookup.calls==1 && service.stops==1, "duplicate completion");
        alert("Possible match ready");
    }

    private static void delayedLaunch() throws Exception {
        setup("deadline before service creation");
        start();
        ((Runnable)deadline()).run();
        check(stored().has("error"), "launch delay left busy state");
        dispatch();
        stopped();
        check(FoodNetwork.calls==0 && MainActivity.attempts==1, "expired scan restarted");
        setup("null service intent");
        check(service.onStartCommand(null,0,++startId)==Service.START_NOT_STICKY, "null intent restart");
        stopped();
        check(MainActivity.attempts==0, "orphan intent wrote data");
    }

    private static void failures() throws Exception {
        setup("online error falls back to local");
        FoodNetwork.Request pending=start();
        dispatch();
        pending.await();
        pending.response="{\"error\":\"network unavailable\"}";
        pending.complete();
        JSONObject fallback=stored();
        check(fallback.has("warning") && "local meal".equals(fallback.getString("food")), "no local fallback");
        stopped();

        setup("offline photo");
        start("local scan",false,false);
        dispatch();
        check(stored().has("match") && FoodNetwork.calls==0, "offline scan uploaded photo");
        stopped();

        setup("unreadable photo");
        MainActivity.visible=false;
        ImageDecoder.unreadable=true;
        start();
        dispatch();
        check(stored().has("error") && FoodNetwork.calls==0, "decode failure ignored");
        alert("Scan could not finish");
        stopped();

        setup("write failure");
        MainActivity.visible=false;
        MainActivity.failWrite=true;
        pending=start();
        dispatch();
        pending.await();
        pending.complete();
        check(result().has("error") && Scans.shot(app).isFile(), "no recovery after storage failure");
        alert("Scan could not finish");
        stopped();
    }

    private static void privacy() throws Exception {
        setup("unreviewed photo rejected");
        check(!Scans.start(app,null,"meal",true,false,"",false,null),"raw upload accepted");
        check(!Scans.start(app,null,"meal",true,true,"",true,null),"raw retry accepted");
        check(!Scans.startReviewed(app,new byte[]{1,2,3},true,true,""),"invalid reviewed image accepted");
        check(Context.pending==null&&FoodNetwork.calls==0,"invalid upload launched");
        setup("offline before worker launch");
        start();
        PrivacyLog.permission=-1;
        dispatch();
        check("local meal".equals(stored().getString("food")),"local result lost");
        check(FoodNetwork.calls==0&&FoodLookup.calls==0,"offline transmitted");
        stopped();
        setup("offline then online restores no old jobs");
        start();
        PrivacyLog.permission=2;
        dispatch();
        check("local meal".equals(stored().getString("food")),"stale local result lost");
        check(FoodNetwork.calls==0&&FoodLookup.calls==0,"old permit reactivated");
        stopped();
        setup("emergency deletion during request");
        FoodNetwork.Request pending=start();
        dispatch();pending.await();
        check(java.util.Arrays.equals(Files.readAllBytes(Scans.shot(app).toPath()),new byte[]{-1,-40,42,-1,-39}),"reviewed bytes changed");
        PrivacyLog.permission=-1;
        Scans.emergencyClear(app);
        pending.complete();
        stopped();
        check(!Scans.shot(app).exists()&&!Capture.file(app).exists(),"photo survived wipe");
        check(result().length()==0&&MainActivity.attempts==0,"late write after wipe");
        alert(null);
    }

    public static void main(String[] args) throws Exception {
        try {
            cold(true);
            cold(false);
            restrictions();
            for (String mode:new String[]{"deadline","API 34 timeout","API 35 timeout","service destroyed"})
                timeout(mode);
            staleCallbacks();
            delayedLaunch();
            failures();
            privacy();
            System.out.println("Scan service checks passed: "+checks);
        } finally {
            // Production keeps its scheduler alive for the app process lifetime.
            var clock=Scans.class.getDeclaredField("CLOCK");
            clock.setAccessible(true);
            ((ScheduledExecutorService)clock.get(null)).shutdownNow();
            FoodNetwork.Request last=FoodNetwork.next;
            if (last!=null) last.resume.countDown();
        }
    }
}
