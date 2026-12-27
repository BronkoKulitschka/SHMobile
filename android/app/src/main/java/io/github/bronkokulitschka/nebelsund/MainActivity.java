package io.github.bronkokulitschka.nebelsund;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.util.Arrays;
import java.util.Collections;

/** Zeigt das mitgelieferte Spiel in einer WebView. Alle Dateien kommen aus der App, nicht aus dem Netz. */
public class MainActivity extends Activity {
    // Die Adresse darf sich nie ändern, denn an ihr hängen die Spielstände.
    static final String START = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN + "/index.html";
    private static final int ASK_CAMERA = 1;

    WebView web;
    private PermissionRequest cameraRequest;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);

        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(getColor(R.color.sea));
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
        frame.addView(web);
        setContentView(frame);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        // Kamera-Aussparung, eingeblendete Leisten und Tastatur dürfen nichts verdecken
        ViewCompat.setOnApplyWindowInsetsListener(frame, (v, insets) -> {
            Insets i = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                    | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        // Wischen am Bildrand dreht das Periskop und soll nicht „Zurück“ auslösen
        web.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) ->
                ViewCompat.setSystemGestureExclusionRects(v, Collections.singletonList(new Rect(0, 0, r - l, b - t))));

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setTextZoom(100);
        // Daran erkennt das Spiel, dass es in der App läuft (app/main.js)
        settings.setUserAgentString(settings.getUserAgentString() + " NebelsundApp/" + BuildConfig.VERSION_NAME);

        WebViewAssetLoader files = new WebViewAssetLoader.Builder()
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return files.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (WebViewAssetLoader.DEFAULT_DOMAIN.equals(request.getUrl().getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                } catch (ActivityNotFoundException e) { /* kein Browser installiert */ }
                return true;
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                recreate(); // die Fahrt ist gespeichert, das Hauptmenü bietet „Weiterfahren“ an
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                boolean ours = WebViewAssetLoader.DEFAULT_DOMAIN.equals(request.getOrigin().getHost());
                if (!ours || !Arrays.asList(request.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                    request.deny();
                } else if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    grantCamera(request);
                } else {
                    if (cameraRequest != null) cameraRequest.deny();
                    cameraRequest = request;
                    requestPermissions(new String[] {Manifest.permission.CAMERA}, ASK_CAMERA);
                }
            }
        });
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web.loadUrl(START);
    }

    private static void grantCamera(PermissionRequest request) {
        request.grant(new String[] {PermissionRequest.RESOURCE_VIDEO_CAPTURE});
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != ASK_CAMERA || cameraRequest == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) grantCamera(cameraRequest);
        else cameraRequest.deny();
        cameraRequest = null;
    }

    /** Das Spiel entscheidet, was „Zurück“ bedeutet. Im Hauptmenü geht die App in den Hintergrund. */
    void back() {
        web.evaluateJavascript("!!(window.NEBELSUND && NEBELSUND.back())", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    @SuppressLint("GestureBackNavigation") // nur bis Android 12, danach gilt der Callback aus onCreate
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        back();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (!focused) return;
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), web);
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }

    @Override
    protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
