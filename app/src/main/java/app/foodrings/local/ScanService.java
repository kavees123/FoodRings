package app.foodrings.local;

import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/** One short, user-initiated scan at a time. No scan is restarted on reboot. */
public final class ScanService extends Service {
    private final Handler main = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock cpu;
    private int active, job;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override public int onStartCommand(Intent i, int flags, int startId) {
        active = startId;
        job = i == null ? 0 : i.getIntExtra("job", 0);
        try {
            if (Build.VERSION.SDK_INT >= 34)
                startForeground(ScanAlerts.PROGRESS_ID, ScanAlerts.progress(this),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE);
            else startForeground(ScanAlerts.PROGRESS_ID, ScanAlerts.progress(this));
        } catch (RuntimeException backgroundRestricted) {
            // A foreground-only attempt can still be made if the OS refuses promotion.
            int requested = job;
            job = 0;
            end(startId);
            Scans.launch(requested, null);
            return START_NOT_STICKY;
        }
        releaseCpu();
        try {
            PowerManager power = getSystemService(PowerManager.class);
            cpu = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "FoodRings:PhotoScan");
            cpu.setReferenceCounted(false);
            cpu.acquire(Scans.MAX_MILLIS + 2000L);
        } catch (RuntimeException unavailable) { releaseCpu(); }
        if (!Scans.launch(job, () -> main.post(() -> end(startId)))) end(startId);
        return START_NOT_STICKY;
    }

    private void releaseCpu() {
        try { if (cpu != null && cpu.isHeld()) cpu.release(); }
        catch (RuntimeException ignored) {}
        cpu = null;
    }
    private void end(int id) {
        if (id != active) return;
        active = 0;
        job = 0;
        releaseCpu();
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf(id);
    }
    @Override public void onTimeout(int id) {
        if (id == active) {
            Scans.interrupt(job);
            end(id);
        }
    }
    @Override public void onTimeout(int id, int type) { onTimeout(id); }
    @Override public void onDestroy() {
        if (job != 0) Scans.interrupt(job);
        releaseCpu();
        super.onDestroy();
    }
}
