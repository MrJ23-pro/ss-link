package io.github.sslink.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.Presentation;
import android.content.Context;
import android.graphics.Color;
import android.hardware.display.DisplayManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.view.Display;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * La otra pantalla de una consola de dos (una AYN Thor), con la ventana que abre la página para la táctil de la DS
 * (src/android/page/second-screen.ts). Todo en el hilo de la interfaz, menos `available`.
 */
class SecondScreen {
    private final Activity activity;
    private final Runnable changed;
    private final DisplayManager displays;
    private Panel panel;
    /** La app está delante. */
    private boolean front = true;
    /** La pantalla en la que está la app. */
    private volatile int own;

    private final DisplayManager.DisplayListener listener = new DisplayManager.DisplayListener() {
        @Override
        public void onDisplayAdded(int id) {
            changed.run();
        }

        @Override
        public void onDisplayRemoved(int id) {
            changed.run();
        }

        @Override
        public void onDisplayChanged(int id) {
        }
    };

    SecondScreen(Activity activity, Runnable changed) {
        this.activity = activity;
        this.changed = changed;
        displays = (DisplayManager) activity.getSystemService(Context.DISPLAY_SERVICE);
        own = displayOf(activity);
        displays.registerDisplayListener(listener, new Handler(Looper.getMainLooper()));
    }

    @SuppressWarnings("deprecation")
    static int displayOf(Activity activity) {
        return activity.getWindowManager().getDefaultDisplay().getDisplayId();
    }

    /** Se llama también desde la página, en otro hilo. */
    boolean available() {
        return find() != null;
    }

    private Display find() {
        for (Display display : displays.getDisplays(DisplayManager.DISPLAY_CATEGORY_PRESENTATION)) {
            if (display.getDisplayId() != own) return display;
        }
        return null;
    }

    /** La app puede haber pasado de una pantalla a otra: nunca se tapa a sí misma. */
    void moved() {
        int now = displayOf(activity);
        if (now == own) return;
        own = now;
        close();
        changed.run();
    }

    /** Un WebView en la otra pantalla para la ventana que pide la página; null si no se puede. */
    WebView open() {
        close();
        Display display = find();
        if (display == null) return null;
        try {
            panel = new Panel(display);
            if (front) panel.show(); // si no, al volver
            return panel.web;
        } catch (RuntimeException e) { // InvalidDisplayException: se ha ido mientras tanto, o Android no deja
            Log.w(MainActivity.TAG, "No se pudo usar la otra pantalla", e);
            close();
            return null;
        }
    }

    void close() {
        Panel old = panel;
        panel = null;
        if (old != null) old.end();
    }

    /** Con la app en segundo plano, la otra pantalla es de quien esté delante. */
    void visible(boolean on) {
        front = on;
        if (panel == null) return;
        if (on) panel.show();
        else panel.hide();
    }

    void destroy() {
        displays.unregisterDisplayListener(listener);
        close();
    }

    private class Panel extends Presentation {
        private WebView web;

        @SuppressLint("SetJavaScriptEnabled")
        Panel(Display display) {
            super(activity, display);
            web = new WebView(getContext());
            web.setBackgroundColor(Color.BLACK);
            web.setOverScrollMode(View.OVER_SCROLL_NEVER);
            MainActivity.configure(web.getSettings());
            // Solo enseña lo que dibuja la página principal: no va a ningún otro sitio.
            web.setWebViewClient(new WebViewClient() {
                /** Las dos páginas comparten proceso: la principal vuelve a empezar, y pedirá otra. */
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    if (panel == Panel.this) close();
                    return true;
                }
            });
            web.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onCloseWindow(WebView window) {
                    window.post(() -> { // no se puede destruir mientras avisa
                        if (panel == Panel.this) close();
                    });
                }
            });
            setCancelable(false);
            // Android la cierra solo si se quita la pantalla.
            setOnDismissListener((dialog) -> {
                if (panel != this) return;
                close();
                changed.run();
            });
        }

        @Override
        protected void onCreate(Bundle state) {
            super.onCreate(state);
            setContentView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            Window window = getWindow();
            if (window == null) return;
            window.setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
            // Sin foco: tocarla se lo quitaría a la app, y los botones de la consola y el de inicio irían a esta pantalla.
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON | WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
        }

        @Override
        protected void onStart() {
            super.onStart();
            if (getWindow() != null) MainActivity.fullscreen(getWindow());
        }

        void end() {
            WebView old = web;
            web = null;
            dismiss();
            if (old == null) return;
            if (old.getParent() instanceof ViewGroup) ((ViewGroup) old.getParent()).removeView(old);
            old.destroy();
        }
    }
}
