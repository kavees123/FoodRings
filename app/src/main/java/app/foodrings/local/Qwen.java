package app.foodrings.local;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Process;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.atomic.AtomicLong;

import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;

/** Optional model installation and on-device inference. No query enters a URL. */
final class Qwen {
    static final int IMPORT = 1381;
    private static final String NAME = "qwen2.5-1.5b-instruct-q4_k_m.gguf";
    private static final String URL_MODEL =
        "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/" + NAME;
    private static final long BYTES = 1117320736L;
    private static final String DIGEST = "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e";
    private static final Object LOCK = new Object();
    private static final AtomicLong serial = new AtomicLong();
    private static volatile long generation;
    private static volatile Job current;
    private static volatile boolean linked;
    private static native byte[] complete(byte[] file, byte[] question, long serial);
    private static native void halt(long serial);

    interface Listener { void send(String json); }
    private final Activity activity;
    private final Listener listener;
    private final File model, partial;
    private volatile boolean closed;
    private volatile long selection = -1;

    Qwen(Activity activity, Listener listener) {
        this.activity = activity;
        this.listener = listener;
        File files = activity.getNoBackupFilesDir();
        model = new File(files, NAME);
        partial = new File(files, NAME + ".part");
        synchronized (LOCK) {
            if (current == null) partial.delete();
        }
    }

    private boolean ready() { return model.isFile() && model.length() == BYTES; }
    private String state(String stage, int token, String message, String text) {
        Job job = current;
        try {
            return new JSONObject().put("ready", ready()).put("busy", job != null)
                .put("stage", stage == null ? (job == null ? "idle" : job.stage) : stage)
                .put("progress", job == null ? 0 : job.progress)
                .put("token", token).put("message", message).put("text", text).toString();
        } catch (Exception ignored) { return "{}"; }
    }
    String status() { return state(null, 0, "", ""); }

    private void send(String stage, int token, String message, String text, long epoch) {
        String data = state(stage, token, message, text);
        activity.runOnUiThread(() -> {
            if (!closed && generation == epoch && !activity.isFinishing()) listener.send(data);
        });
    }
    private void fail(String message, int token) { send("error", token, message, "", generation); }

    void action(String action) {
        if (closed || action == null) return;
        if ("cancel".equals(action)) {
            synchronized (LOCK) {
                selection = -1;
                if (current != null) current.stop();
            }
            return;
        }
        if ("import".equals(action)) {
            long epoch = generation;
            activity.runOnUiThread(() -> {
                if (closed || epoch != generation) return;
                if (current != null) { fail("A model task is already running.", 0); return; }
                try {
                    selection = epoch;
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                        .putExtra(Intent.EXTRA_LOCAL_ONLY, true);
                    activity.startActivityForResult(i, IMPORT);
                } catch (RuntimeException unavailable) {
                    selection = -1;
                    fail("Open the Files app to check local storage.", 0);
                }
            });
        } else if ("download".equals(action)) {
            if (PrivacyLog.offline()) { fail("Downloads are off. Import the model from your phone.", 0); return; }
            start(new Job("download", 0, "", null));
        } else if ("remove".equals(action)) {
            synchronized (LOCK) {
                if (current != null) { fail("Wait for the model task to stop first.", 0); return; }
                selection = -1;
                if ((model.exists() && !model.delete()) || (partial.exists() && !partial.delete())) {
                    fail("Could not remove the local model.", 0); return;
                }
            }
            send("done", 0, "Local model removed.", "", generation);
        }
    }

    void selected(int result, Intent data) {
        long epoch = selection;
        selection = -1;
        if (closed || epoch < 0 || epoch != generation) return;
        Uri uri = data == null ? null : data.getData();
        if (result != Activity.RESULT_OK || uri == null) {
            send("done", 0, "Model import cancelled.", "", epoch); return;
        }
        String host = uri.getAuthority();
        // Do not invoke third-party or cloud-backed document providers.
        if (!"content".equals(uri.getScheme()) ||
            !("com.android.externalstorage.documents".equals(host) ||
              "com.android.providers.downloads.documents".equals(host) ||
              "com.android.providers.media.documents".equals(host))) {
            fail("Select the GGUF file from Internal storage or Downloads on this phone.", 0);
            return;
        }
        start(new Job("import", 0, "", uri));
    }
    void ask(String question, int token) {
        if (closed) return;
        if (token <= 0 || question == null || question.trim().isEmpty() || question.length() > 2000) {
            fail("Enter a shorter meal description, up to 2,000 characters.", token); return;
        }
        if (!ready()) { fail("Download or import the Qwen model first.", token); return; }
        String body = question.trim().replace("<|", "< |");
        // A small model may answer a calorie question with one number only.
        // Request the fields explicitly without filling unknowns in the parser.
        String lower = body.toLowerCase(Locale.ROOT);
        if (lower.contains("calorie") || lower.contains("kcal") || lower.contains("nutrition")
                || lower.contains("macros")) {
            body += " Include the meal name, serving size, calories, protein, carbs and fat.";
        }
        start(new Job("thinking", token, body, null));
    }
    private void start(Job job) {
        synchronized (LOCK) {
            if (closed || job.epoch != generation) return;
            if (current != null) { fail("A model task is already running. Try again shortly.", job.token); return; }
            current = job;
            send(job.stage, job.token, "", "", job.epoch);
            job.thread.start();
        }
    }
    void close() {
        closed = true;
        selection = -1;
        synchronized (LOCK) {
            if (current != null && current.owner == this) current.stop();
        }
    }
    /** Drop pending answers and cancel work. Model weights contain no diary data. */
    static void reset(Context ignored) {
        synchronized (LOCK) {
            ++generation;
            if (current != null) current.stop();
        }
    }

    static boolean trusted(URL target) {
        String h = target.getHost().toLowerCase(Locale.ROOT);
        return "https".equalsIgnoreCase(target.getProtocol())
            && target.getUserInfo() == null && (target.getPort() == -1 || target.getPort() == 443)
            && ("huggingface.co".equals(h) || h.endsWith(".huggingface.co") || h.endsWith(".hf.co"));
    }
    private static final class ModelIssue extends IOException {
        ModelIssue(String reason) { super(reason); }
    }

    private final class Job implements Runnable {
        final long id = serial.incrementAndGet();
        final long epoch = generation;
        final long permit = PrivacyLog.permit();
        final Qwen owner = Qwen.this;
        final String stage, prompt;
        final int token;
        final Uri uri;
        final Thread thread = new Thread(this, "FoodRings-Qwen");
        volatile boolean stopped;
        volatile int progress;
        volatile HttpsURLConnection connection;
        Job(String stage, int token, String question, Uri uri) {
            this.stage = stage;
            this.token = token;
            this.prompt = question;
            this.uri = uri;
        }
        void stop() {
            stopped = true;
            thread.interrupt();
            if (linked && token != 0) halt(id);
            final HttpsURLConnection h = connection;
            if (h != null) new Thread(() -> {
                try { h.disconnect(); } catch (RuntimeException ignored) {}
            }, "FoodRings-stop-model").start();
        }
        void check() throws IOException {
            if (closed || stopped || epoch != generation || thread.isInterrupted()) throw new IOException();
        }
        void ensureSpace() throws IOException {
            if (partial.exists() && !partial.delete()) throw new IOException();
            if (partial.getParentFile().getUsableSpace() < BYTES + 67108864L)
                throw new ModelIssue("Free at least 1.2 GB on this phone before installing Qwen.");
        }
        void receive(InputStream in, PrivacyLog.Ticket ticket) throws Exception {
            if (in == null) throw new IOException();
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (FileOutputStream out = new FileOutputStream(partial)) {
                byte[] block = new byte[128 * 1024];
                long size = 0;
                for (;;) {
                    check();
                    if (ticket != null) ticket.check();
                    int n = in.read(block);
                    if (n < 0) break;
                    size += n;
                    if (size > BYTES) throw new ModelIssue("Wrong model size. Select " + NAME + ".");
                    out.write(block, 0, n);
                    digest.update(block, 0, n);
                    int percent = (int)(size * 100L / BYTES);
                    if (percent >= progress + 2) {
                        progress = percent;
                        send(stage, 0, "", "", epoch);
                    }
                }
                if (size != BYTES || !MessageDigest.isEqual(digest.digest(), expected()))
                    throw new ModelIssue("Incomplete or different file. Use the official " + NAME + ".");
                out.getFD().sync();
            }
            if (ticket != null) ticket.check();
            synchronized (LOCK) {
                check();
                if (!partial.renameTo(model)) throw new IOException();
            }
        }
        void download() throws Exception {
            URL target = new URL(URL_MODEL);
            for (int i = 0; i < 7; ++i) {
                check();
                if (!trusted(target) || !PrivacyLog.allowed(permit)) throw new IOException();
                HttpsURLConnection h = (HttpsURLConnection)target.openConnection();
                connection = h;
                h.setUseCaches(false);
                h.setInstanceFollowRedirects(false);
                h.setRequestProperty("Accept-Encoding", "identity");
                h.setConnectTimeout(25000);
                h.setReadTimeout(45000);
                try (PrivacyLog.Ticket audit = PrivacyLog.start(h, "Model download", "Qwen 1.5B", permit)) {
                    check();
                    audit.check();
                    int code = h.getResponseCode();
                    if (code==301 || code==302 || code==303 || code==307 || code==308) {
                        String next = h.getHeaderField("Location");
                        if (next == null) throw new IOException();
                        target = new URL(target, next);
                        audit.success();
                        continue;
                    }
                    if (code!=200 || (h.getContentLengthLong()>0 && h.getContentLengthLong()!=BYTES))
                        throw new IOException();
                    try (InputStream in = h.getInputStream()) { receive(in, audit); }
                    audit.success();
                    return;
                } finally {
                    connection = null;
                    h.disconnect();
                }
            }
            throw new IOException();
        }
        String infer() throws IOException {
            if (!ready()) throw new IOException();
            if (!linked) {
                System.loadLibrary("foodqwen");
                linked = true;
            }
            check();
            byte[] bytes = complete(model.getAbsolutePath().getBytes(StandardCharsets.UTF_8),
                prompt.getBytes(StandardCharsets.UTF_8), id);
            check();
            String reply = bytes == null ? "" : new String(bytes, StandardCharsets.UTF_8).trim();
            if (reply.isEmpty()) throw new ModelIssue("Qwen could not finish. Try a shorter question or use Food search.");
            return reply;
        }
        @Override public void run() {
            String reply = "", message = "", end = "done";
            try {
                Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND);
                check();
                if (token != 0) {
                    reply = infer();
                    end = "result";
                } else {
                    ensureSpace();
                    if (uri != null) {
                        try (InputStream in = activity.getContentResolver().openInputStream(uri)) { receive(in, null); }
                    } else download();
                    message = "Qwen verified. You can now ask questions offline.";
                }
            } catch (ModelIssue problem) {
                end = "error";
                message = problem.getMessage();
            } catch (Exception | LinkageError | OutOfMemoryError problem) {
                end = "error";
                message = token != 0 ? "Qwen could not run on this device. Try Food search."
                    : uri != null ? "Could not import this file. Choose the official GGUF in Downloads."
                    : !PrivacyLog.allowed(permit) ? "Model download stopped by privacy settings."
                    : "Check your connection or import the model from your phone.";
            } finally {
                synchronized (LOCK) {
                    if (token == 0) partial.delete();
                    if (current == this) current = null;
                    if (stopped) { end = "error"; reply = ""; message = "Qwen task cancelled."; }
                    send(end, token, message, reply, epoch);
                }
            }
        }
    }
    static byte[] expected() {
        byte[] hash = new byte[32];
        for (int i=0; i<hash.length; ++i)
            hash[i] = (byte)Integer.parseInt(DIGEST.substring(i*2, i*2+2), 16);
        return hash;
    }
}
