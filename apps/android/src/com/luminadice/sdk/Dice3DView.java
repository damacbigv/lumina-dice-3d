package com.luminadice.sdk;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Color;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.AttributeSet;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Reusable, drop-in 3D Dice View for Android apps & games.
 * Wraps the zero-dependency offline Lumina Dice WebGL engine with a native Java API
 * and synchronized haptic feedback.
 *
 * Usage:
 *   Dice3DView dice = new Dice3DView(context);
 *   dice.configure(20, "#b83227", "#f7f1e3", "glossy");
 *   dice.setOnRollResultListener((value, sides) -> { ... });
 *   parent.addView(dice, new FrameLayout.LayoutParams(sizePx, sizePx));
 *   dice.roll();
 */
public class Dice3DView extends FrameLayout {

    public interface OnRollResultListener {
        void onRollComplete(int value, int sides);
    }

    public interface OnRollStartListener {
        void onRollStart(int sides);
    }

    private WebView webView;
    private boolean pageReady = false;
    private boolean hapticsEnabled = true;
    private int sides = 6;
    private String color = "#b83227";
    private String textColor = "#f7f1e3";
    private String finish = "glossy";
    private String faceStyle = "auto";
    private boolean soundEnabled = true;
    private boolean shadowEnabled = true;
    private OnRollResultListener resultListener;
    private OnRollStartListener startListener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public Dice3DView(Context context) {
        super(context);
        init(context);
    }

    public Dice3DView(Context context, AttributeSet attrs) {
        super(context, attrs);
        init(context);
    }

    public Dice3DView(Context context, AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
        init(context);
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void init(Context context) {
        webView = new WebView(context);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        webView.addJavascriptInterface(new Bridge(), "LuminaNativeBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                applyOptions();
            }
        });

        addView(webView, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT));

        String html =
                "<!doctype html><html><head><meta charset='utf-8'>"
                + "<meta name='viewport' content='width=device-width,initial-scale=1,user-scalable=no'>"
                + "<style>html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;"
                + "background:transparent;display:grid;place-items:center;}</style>"
                + "</head><body>"
                + "<dice-3d id='die' size='100vmin'></dice-3d>"
                + "<script src='file:///android_asset/www/dice-3d.umd.js'></script>"
                + "</body></html>";

        webView.loadDataWithBaseURL("file:///android_asset/www/", html, "text/html", "UTF-8", null);
    }

    public void configure(int sides, String bodyColorHex, String textColorHex, String finish) {
        this.sides = Math.max(2, Math.min(100, sides));
        this.color = bodyColorHex != null ? bodyColorHex : "#b83227";
        this.textColor = textColorHex != null ? textColorHex : "#f7f1e3";
        this.finish = finish != null ? finish : "glossy";
        applyOptions();
    }

    public void setSides(int sides) {
        this.sides = Math.max(2, Math.min(100, sides));
        applyOptions();
    }

    public void setColor(String hex) {
        this.color = hex;
        applyOptions();
    }

    public void setTextColor(String hex) {
        this.textColor = hex;
        applyOptions();
    }

    public void setFinish(String finish) {
        this.finish = finish;
        applyOptions();
    }

    public void setFaceStyle(String faceStyle) {
        this.faceStyle = faceStyle;
        applyOptions();
    }

    public void setSoundEnabled(boolean enabled) {
        this.soundEnabled = enabled;
        applyOptions();
    }

    public void setShadowEnabled(boolean enabled) {
        this.shadowEnabled = enabled;
        applyOptions();
    }

    public void setHapticsEnabled(boolean enabled) {
        this.hapticsEnabled = enabled;
    }

    public void setOnRollResultListener(OnRollResultListener listener) {
        this.resultListener = listener;
    }

    public void setOnRollStartListener(OnRollStartListener listener) {
        this.startListener = listener;
    }

    /** Trigger a random 3D roll animation. */
    public void roll() {
        evalJs("var d=document.getElementById('die');if(d)d.roll();");
    }

    /** Trigger a deterministic 3D roll landing on targetValue (ideal for multiplayer games). */
    public void roll(int targetValue) {
        int clamped = Math.max(1, Math.min(sides, targetValue));
        evalJs("var d=document.getElementById('die');if(d)d.roll(" + clamped + ");");
    }

    private void applyOptions() {
        if (!pageReady) return;
        String js = String.format(
                "var d=document.getElementById('die');if(d){"
                + "d.setAttribute('sides','%d');"
                + "d.setAttribute('color','%s');"
                + "d.setAttribute('text-color','%s');"
                + "d.setAttribute('finish','%s');"
                + "d.setAttribute('face-style','%s');"
                + "d.setAttribute('sound','%s');"
                + "d.setAttribute('shadow','%s');"
                + "}",
                sides, escapeJs(color), escapeJs(textColor), escapeJs(finish),
                escapeJs(faceStyle), soundEnabled, shadowEnabled
        );
        evalJs(js);
    }

    private void evalJs(final String js) {
        mainHandler.post(() -> webView.evaluateJavascript(js, null));
    }

    private String escapeJs(String s) {
        return s == null ? "" : s.replace("\\", "\\\\").replace("'", "\\'");
    }

    private void triggerHaptic(int durationMs, int amplitude) {
        if (!hapticsEnabled) return;
        mainHandler.post(() -> {
            try {
                Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null && v.hasVibrator()) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createOneShot(durationMs, amplitude));
                    } else {
                        v.vibrate(durationMs);
                    }
                    return;
                }
            } catch (SecurityException ignored) {
            }
            performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY);
        });
    }

    private class Bridge {
        @JavascriptInterface
        public void onRollStart(int s) {
            triggerHaptic(18, 90);
            if (startListener != null) {
                mainHandler.post(() -> startListener.onRollStart(s));
            }
        }

        @JavascriptInterface
        public void onRollComplete(int value, int s) {
            triggerHaptic(32, 160);
            if (resultListener != null) {
                mainHandler.post(() -> resultListener.onRollComplete(value, s));
            }
        }
    }

    @Override
    protected void onDetachedFromWindow() {
        super.onDetachedFromWindow();
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
    }
}
