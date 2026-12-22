package com.luminadice.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.graphics.Color;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;

/**
 * Sample Android app showcasing Lumina Dice offline in a hardware-accelerated WebGL WebView.
 * Properly respects Android 15/16 edge-to-edge system bars (notification clock, camera cutout,
 * and bottom navigation bar) with dynamic light/dark theme bar syncing and haptic feedback.
 */
public class MainActivity extends Activity {

    private static final int DARK_TOP_BG = Color.parseColor("#191b20");
    private static final int DARK_BOTTOM_BG = Color.parseColor("#121316");
    private static final int LIGHT_TOP_BG = Color.parseColor("#f7f4ee");
    private static final int LIGHT_BOTTOM_BG = Color.parseColor("#ece8e0");

    private LinearLayout rootLayout;
    private View statusBarSpacer;
    private View navBarSpacer;
    private WebView webView;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        rootLayout = new LinearLayout(this);
        rootLayout.setOrientation(LinearLayout.VERTICAL);
        rootLayout.setBackgroundColor(DARK_BOTTOM_BG);

        // Top spacer matching notification clock / display cutout height
        statusBarSpacer = new View(this);
        statusBarSpacer.setBackgroundColor(DARK_TOP_BG);
        rootLayout.addView(statusBarSpacer, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0
        ));

        webView = new WebView(this);
        webView.setBackgroundColor(DARK_BOTTOM_BG);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);

        webView.addJavascriptInterface(new NativeBridge(this), "LuminaNativeBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient());

        LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f
        );
        rootLayout.addView(webView, webParams);

        // Bottom spacer matching 3-button or gesture navigation bar height
        navBarSpacer = new View(this);
        navBarSpacer.setBackgroundColor(DARK_BOTTOM_BG);
        rootLayout.addView(navBarSpacer, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0
        ));

        // Handle WindowInsets reliably across Android 7 through Android 16 (API 24-35+)
        rootLayout.setOnApplyWindowInsetsListener((view, windowInsets) -> {
            int top = 0;
            int bottom = 0;
            int left = 0;
            int right = 0;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Insets bars = windowInsets.getInsets(
                        WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                );
                top = bars.top;
                bottom = bars.bottom;
                left = bars.left;
                right = bars.right;
            } else {
                top = windowInsets.getSystemWindowInsetTop();
                bottom = windowInsets.getSystemWindowInsetBottom();
                left = windowInsets.getSystemWindowInsetLeft();
                right = windowInsets.getSystemWindowInsetRight();
            }

            ViewGroup.LayoutParams topParams = statusBarSpacer.getLayoutParams();
            if (topParams.height != top) {
                topParams.height = top;
                statusBarSpacer.setLayoutParams(topParams);
            }

            ViewGroup.LayoutParams botParams = navBarSpacer.getLayoutParams();
            if (botParams.height != bottom) {
                botParams.height = bottom;
                navBarSpacer.setLayoutParams(botParams);
            }

            view.setPadding(left, 0, right, 0);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowInsets.CONSUMED
                    : windowInsets.consumeSystemWindowInsets();
        });

        setContentView(rootLayout);
        applySystemBarTheme(false);
        rootLayout.requestApplyInsets();

        webView.loadUrl("file:///android_asset/www/index.html");
    }

    private void applySystemBarTheme(boolean isLight) {
        int topBg = isLight ? LIGHT_TOP_BG : DARK_TOP_BG;
        int botBg = isLight ? LIGHT_BOTTOM_BG : DARK_BOTTOM_BG;

        rootLayout.setBackgroundColor(botBg);
        statusBarSpacer.setBackgroundColor(topBg);
        navBarSpacer.setBackgroundColor(botBg);
        if (webView != null) {
            webView.setBackgroundColor(botBg);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                controller.setSystemBarsAppearance(isLight ? mask : 0, mask);
            }
        } else {
            int flags = getWindow().getDecorView().getSystemUiVisibility();
            if (isLight) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            } else {
                flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            }
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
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

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    private class NativeBridge {
        private final Context context;

        NativeBridge(Context context) {
            this.context = context.getApplicationContext();
        }

        @JavascriptInterface
        public void onRollStart(int sides) {
            vibrate(16, 85);
        }

        @JavascriptInterface
        public void onRollComplete(int value, int sides) {
            vibrate(28, 155);
        }

        @JavascriptInterface
        public void setTheme(boolean isLight) {
            mainHandler.post(() -> applySystemBarTheme(isLight));
        }

        private void vibrate(int ms, int amp) {
            try {
                Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createOneShot(ms, amp));
                    } else {
                        v.vibrate(ms);
                    }
                }
            } catch (Exception ignored) {
            }
        }
    }
}
