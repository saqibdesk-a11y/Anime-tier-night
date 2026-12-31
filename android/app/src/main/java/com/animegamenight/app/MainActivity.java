package com.animegamenight.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.Display;
import android.view.View;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.util.ArrayDeque;

public class MainActivity extends Activity {
    private static final String HOME_URL = "https://anime-tier-night.onrender.com/";
    private static final String HOST = "anime-tier-night.onrender.com";
    private static final int FILE_REQ_CODE = 1042;

    private WebView webView;
    private MotionBridge motion;
    private AppBridge appBridge;
    private boolean inMatch = false;
    private ValueCallback<Uri[]> fileCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0A0D18"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0A0D18"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        // Native Android hardware Vibrator bridge -> window.AndroidHaptic
        webView.addJavascriptInterface(new HapticBridge(this), "AndroidHaptic");

        // The phone's own gyro -> window.AndroidMotion, and full screen sideways during a match -> window.AndroidApp
        motion = new MotionBridge(this);
        webView.addJavascriptInterface(motion, "AndroidMotion");
        appBridge = new AppBridge();
        webView.addJavascriptInterface(appBridge, "AndroidApp");
        smoothestScreen();

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap icon) {
                appBridge.play(false);  // a page left in the middle of a match can't say goodbye itself
                motion.stop();
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String host = uri.getHost();
                if (HOST.equalsIgnoreCase(host)) {
                    return false; // Stay inside the Anime Game Night app!
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>"
                        + "<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0A0D18;color:#F4F6FF;font-family:system-ui,sans-serif;text-align:center;padding:24px}"
                        + ".box{max-width:340px;display:grid;gap:14px}h2{margin:0;font-size:24px}p{margin:0;color:#97A3C6;font-size:15px;line-height:1.5}"
                        + "button{border:0;border-radius:999px;padding:13px 24px;background:linear-gradient(135deg,#FF3E78,#FFC83D);color:#fff;font-weight:800;font-size:16px}</style></head>"
                        + "<body><div class='box'><h2>Waking up Game Night...</h2>"
                        + "<p>Server is starting up or connection dropped. Tap retry in a few seconds.</p>"
                        + "<button onclick='location.href=\"" + HOME_URL + "\"'>Retry</button></div></body></html>";
                    view.loadDataWithBaseURL(HOME_URL, html, "text/html", "UTF-8", null);
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    Intent pick = new Intent(Intent.ACTION_GET_CONTENT);
                    pick.addCategory(Intent.CATEGORY_OPENABLE);
                    pick.setType("image/*");
                    startActivityForResult(Intent.createChooser(pick, "Pick a photo"), FILE_REQ_CODE);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });

        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);
        webView.loadUrl(extractStartUrl(getIntent()));
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_REQ_CODE && fileCallback != null) {
            Uri[] uris = null;
            if (resultCode == RESULT_OK && data != null) {
                if (data.getData() != null) {
                    uris = new Uri[]{ data.getData() };
                } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                    uris = new Uri[]{ data.getClipData().getItemAt(0).getUri() };
                }
            }
            fileCallback.onReceiveValue(uris);
            fileCallback = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String url = extractStartUrl(intent);
        if (webView != null && url != null && !url.isEmpty()) {
            webView.loadUrl(url);
        }
    }

    private String extractStartUrl(Intent intent) {
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction())) {
            Uri data = intent.getData();
            if (data != null && HOST.equalsIgnoreCase(data.getHost())) {
                return data.toString();
            }
        }
        return HOME_URL;
    }

    /** Phones with a 90 or 120 Hz screen often hold apps at 60 unless asked. Keeps the current resolution. */
    @SuppressWarnings("deprecation")
    private void smoothestScreen() {
        Display d = getWindowManager().getDefaultDisplay();
        Display.Mode now = d.getMode(), best = now;
        for (Display.Mode m : d.getSupportedModes()) {
            if (m.getPhysicalWidth() == now.getPhysicalWidth() && m.getPhysicalHeight() == now.getPhysicalHeight()
                    && m.getRefreshRate() > best.getRefreshRate()) best = m;
        }
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.preferredDisplayModeId = best.getModeId();
        getWindow().setAttributes(p);
    }

    /** In a match: sideways, no system bars, and the screen stays on. */
    @SuppressWarnings("deprecation")
    private void matchView(boolean on) {
        inMatch = on;
        setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(on
            ? View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            : View.SYSTEM_UI_FLAG_VISIBLE);
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused && inMatch) matchView(true);  // Android brings the bars back after a pop-up
    }

    @Override
    protected void onDestroy() {
        if (motion != null) motion.close();
        super.onDestroy();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (motion != null) motion.resume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (motion != null) motion.pause();
        if (webView != null) webView.onPause();
        super.onPause();
    }

    /** The page calls these from its own thread, so the work is handed to the screen's thread. */
    public class AppBridge {
        private boolean asked = false;

        @JavascriptInterface
        public synchronized void play(final boolean on) {
            if (on == asked) return;
            asked = on;
            runOnUiThread(new Runnable() {
                @Override
                public void run() { matchView(on); }
            });
        }
    }

    /** Collects gyro readings on a thread of its own. The page picks them up once per frame. */
    public static class MotionBridge implements SensorEventListener {
        private static final float DEG = (float) (180.0 / Math.PI);
        private static final int STEP_US = 8000;  // 125 readings a second
        private static final int KEEP = 40;       // about a third of a second, if the page is busy

        private final SensorManager sensors;
        private final Sensor gyro, gravity;
        private final HandlerThread thread = new HandlerThread("motion");
        private final Handler handler;
        private final ArrayDeque<String> waiting = new ArrayDeque<>();
        private final float[] g = {0f, 0f, 0f};
        private long last = 0;
        private boolean wanted = false, running = false;

        MotionBridge(Context ctx) {
            sensors = (SensorManager) ctx.getApplicationContext().getSystemService(Context.SENSOR_SERVICE);
            gyro = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_GYROSCOPE);
            gravity = sensors == null ? null : sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            thread.start();
            handler = new Handler(thread.getLooper());
        }

        /** false: this phone has no gyro */
        @JavascriptInterface
        public synchronized boolean start() {
            if (gyro == null) return false;
            wanted = true;
            resume();
            return running;
        }

        @JavascriptInterface
        public synchronized void stop() {
            wanted = false;
            pause();
        }

        /** Everything since the last call: "x,y,z,gx,gy,gz,seconds" per reading, split by ";", turning in degrees a second */
        @JavascriptInterface
        public synchronized String read() {
            StringBuilder s = new StringBuilder();
            for (String r : waiting) {
                if (s.length() > 0) s.append(';');
                s.append(r);
            }
            waiting.clear();
            return s.toString();
        }

        synchronized void resume() {
            if (!wanted || running) return;
            last = 0;
            waiting.clear();
            running = sensors.registerListener(this, gyro, STEP_US, handler);
            if (running && gravity != null) sensors.registerListener(this, gravity, SensorManager.SENSOR_DELAY_GAME, handler);
        }

        synchronized void pause() {
            if (running) sensors.unregisterListener(this);
            running = false;
            waiting.clear();
        }

        void close() {
            stop();
            thread.quitSafely();
        }

        @Override
        public synchronized void onSensorChanged(SensorEvent e) {
            if (!running) return;
            if (e.sensor.getType() == Sensor.TYPE_ACCELEROMETER) {
                g[0] = e.values[0];
                g[1] = e.values[1];
                g[2] = e.values[2];
                return;
            }
            float dt = last == 0 ? 0f : (e.timestamp - last) / 1e9f;
            last = e.timestamp;
            if (dt <= 0f || dt > 0.1f) return;
            if (waiting.size() >= KEEP) waiting.pollFirst();
            waiting.addLast(e.values[0] * DEG + "," + e.values[1] * DEG + "," + e.values[2] * DEG + ","
                + g[0] + "," + g[1] + "," + g[2] + "," + dt);
        }

        @Override
        public void onAccuracyChanged(Sensor s, int accuracy) {}
    }

    public static class HapticBridge {
        private final Context ctx;

        HapticBridge(Context ctx) {
            this.ctx = ctx.getApplicationContext();
        }

        private Vibrator getVibrator() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                return vm != null ? vm.getDefaultVibrator() : null;
            }
            return (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
        }

        @JavascriptInterface
        public void vibrate(int ms) {
            Vibrator v = getVibrator();
            if (v == null || !v.hasVibrator()) return;
            long dur = Math.max(10, Math.min(500, ms));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE));
            } else {
                v.vibrate(dur);
            }
        }

        @JavascriptInterface
        public void pattern(String csv) {
            Vibrator v = getVibrator();
            if (v == null || !v.hasVibrator() || csv == null) return;
            String[] parts = csv.split(",");
            long[] timings = new long[parts.length];
            for (int i = 0; i < parts.length; i++) {
                try {
                    timings[i] = Math.max(0, Math.min(500, Long.parseLong(parts[i].trim())));
                } catch (NumberFormatException e) {
                    timings[i] = 0;
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createWaveform(timings, -1));
            } else {
                v.vibrate(timings, -1);
            }
        }
    }
}
