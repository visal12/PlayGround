package com.arcade.poker;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        enterImmersiveMode();
        webView = new WebView(this);
        webView.setBackgroundColor(0xFF050B18);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setDefaultTextEncodingName("UTF-8");
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private void enterImmersiveMode() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    private boolean sendKey(String key) {
        if (webView == null) return false;
        String safe = key.replace("\\", "\\\\").replace("'", "\\'");
        webView.evaluateJavascript("window.dispatchEvent(new KeyboardEvent('keydown',{key:'" + safe + "',bubbles:true}));", null);
        return true;
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (event.getRepeatCount() == 0) {
            switch (keyCode) {
                case KeyEvent.KEYCODE_DPAD_LEFT: return sendKey("ArrowLeft");
                case KeyEvent.KEYCODE_DPAD_RIGHT: return sendKey("ArrowRight");
                case KeyEvent.KEYCODE_DPAD_UP: return sendKey("ArrowUp");
                case KeyEvent.KEYCODE_DPAD_DOWN: return sendKey("ArrowDown");
                case KeyEvent.KEYCODE_BUTTON_A: return sendKey("x");
                case KeyEvent.KEYCODE_BUTTON_B: return sendKey("Enter");
                case KeyEvent.KEYCODE_BUTTON_X: return sendKey("r");
                case KeyEvent.KEYCODE_BUTTON_Y: return sendKey("b");
                case KeyEvent.KEYCODE_BACK: return sendKey("Escape");
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) enterImmersiveMode();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        sendKey("Escape");
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
