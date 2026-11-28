package com.animegamenight.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.View;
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

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    private static final String HOME_URL = "https://anime-tier-night.onrender.com/";
    private static final String HOST = "anime-tier-night.onrender.com";

    private WebView webView;
    private ValueCallback<Uri[]> fileCallback;
    private ActivityResultLauncher<Intent> filePickerLauncher;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        filePickerLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (fileCallback == null) return;
                Uri[] uris = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getData() != null) {
                        uris = new Uri[]{ data.getData() };
                    } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        uris = new Uri[]{ data.getClipData().getItemAt(0).getUri() };
                    }
                }
                fileCallback.onReceiveValue(uris);
                fileCallback = null;
            }
        );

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

        webView.setWebViewClient(new WebViewClient() {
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
                    filePickerLauncher.launch(Intent.createChooser(pick, "Pick a photo"));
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

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    finish();
                }
            }
        });

        webView.loadUrl(extractStartUrl(getIntent()));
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

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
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
