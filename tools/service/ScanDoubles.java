package app.foodrings.local;

import android.content.Context;
import android.util.AtomicFile;
import java.io.*;
import java.nio.file.Files;
import java.util.concurrent.*;
import org.json.JSONObject;

/** Only dependencies outside the lifecycle under test are simulated. */
final class MainActivity extends android.app.Activity {
    static volatile boolean visible, failWrite;
    static int attempts;
    static CountDownLatch wrote;
    static boolean isViewing(Context c) { return visible; }
    static byte[] bytes(InputStream in, int limit) throws IOException { return in.readNBytes(limit); }
    static boolean write(AtomicFile file, String text) throws IOException {
        attempts++;
        try {
            if (failWrite) return false;
            Files.writeString(file.getBaseFile().toPath(),text);
            return true;
        } finally { wrote.countDown(); }
    }
}

final class Capture {
    static File file(Context c) { return new File(c.getNoBackupFilesDir(),"test-capture.jpg"); }
}

final class FoodNetwork {
    static final class Request {
        final CountDownLatch entered = new CountDownLatch(1), resume = new CountDownLatch(1);
        volatile Thread worker;
        volatile boolean interrupted;
        volatile String response = "{\"food\":\"test meal\"}";
        void await() throws Exception {
            if (!entered.await(3,TimeUnit.SECONDS)) throw new AssertionError("no request");
        }
        void complete() throws Exception {
            resume.countDown();
            worker.join(3000);
            if (worker.isAlive()) throw new AssertionError("worker did not exit");
        }
    }
    static volatile Request next;
    static int calls;
    static String analyze(Context c,byte[] b,boolean fallback,String hint,long permit) {
        if (!PrivacyLog.allowed(permit)) throw new AssertionError("offline upload");
        Request r = next;
        r.worker = Thread.currentThread();
        calls++;
        r.entered.countDown();
        // Model a remote reply that arrives even if interrupt() already returned.
        for (;;) {
            try { r.resume.await(); break; }
            catch (InterruptedException ignored) { r.interrupted = true; }
        }
        return r.response;
    }
    static String barcode(String code,long permit) { throw new AssertionError("unexpected barcode lookup"); }
}

final class PrivacyLog {
    static volatile long permission=1;
    static long permit(){ return permission; }
    static boolean allowed(long id){ return id>0 && permission==id; }
}
final class RestaurantSearch { static void forget(){} }

final class OfflineFood {
    static String analyze(Context c,byte[] b) { return "{\"food\":\"local meal\"}"; }
}

final class JournalCleanup {
    static String load(Context c) { return "{\"enabled\":true}"; }
}

final class FoodLookup {
    static int calls;
    static void forget(){}
    static String search(String query,boolean fromPhoto,long permit) {
        if(!fromPhoto||!PrivacyLog.allowed(permit))throw new AssertionError("offline lookup");
        calls++; return "nutrition for " + query;
    }
}

final class PhotoSearch {
    interface Lookup { String search(String name); }
    static boolean needsName(JSONObject result) { return true; }
    static String enrich(JSONObject result,JSONObject journal,InputStream labels,Lookup lookup,boolean allowed) throws Exception {
        if(!allowed)return "none";
        if (journal==null || !journal.getBoolean("enabled") || labels.read()!=42) return "none";
        result.put("match",lookup.search(result.getString("food")));
        return "found";
    }
}

final class LabelReader {
    static String barcode(byte[] b) { throw new AssertionError("unexpected barcode"); }
    static String receipt(Context c,byte[] b) { throw new AssertionError("unexpected receipt"); }
    static String read(Context c,byte[] b) { throw new AssertionError("unexpected label"); }
}
