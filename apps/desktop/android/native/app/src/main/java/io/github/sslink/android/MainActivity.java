package io.github.sslink.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/** La única pantalla: un WebView a pantalla completa con la página que sirve el Node de la app (ver NodeProcess). */
public class MainActivity extends Activity {
    static final String TAG = "ss-link";
    /** Guarda uno por petición: `PICK + 2 * id` y `SAVE + 2 * id`, para saber a quién se contesta. */
    private static final int PICK = 0;
    private static final int SAVE = 1;

    private FrameLayout frame;
    private WebView web;
    private NodeProcess node;
    /** El archivo que se está guardando fuera. */
    private String saving;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        frame = new FrameLayout(this);
        setContentView(frame);
        // El teclado tapa la página si nadie la encoge.
        frame.setOnApplyWindowInsetsListener((v, insets) -> {
            int keyboard = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                keyboard = ime.bottom;
            }
            v.setPadding(0, 0, 0, keyboard);
            return insets;
        });
        message(getString(R.string.starting));
        node = new NodeProcess(this, new NodeProcess.Events() {
            @Override
            public void ready(String url) {
                runOnUiThread(() -> open(url));
            }

            @Override
            public void ended(String output) {
                runOnUiThread(() -> {
                    if (!isDestroyed()) message(getString(R.string.failed) + "\n\n" + output);
                });
            }
        });
        node.start();
    }

    private void message(String text) {
        dropWeb();
        frame.removeAllViews();
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextColor(Color.WHITE);
        view.setGravity(Gravity.CENTER);
        view.setPadding(48, 48, 48, 48);
        view.setTextIsSelectable(true);
        frame.addView(view);
    }

    private void dropWeb() {
        if (web == null) return;
        frame.removeView(web);
        web.destroy();
        web = null;
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void open(String url) {
        if (isDestroyed()) return;
        dropWeb();
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setTextZoom(100); // la letra grande del sistema descuadra los botones
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "SslinkAndroid");
        String origin = url.substring(0, url.indexOf("/?") + 1);
        web.setWebViewClient(new WebViewClient() {
            /** Aquí dentro solo se abre la app: lo demás (un enlace), en el navegador. */
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request.getUrl().toString().startsWith(origin)) return false;
                if ("https".equals(request.getUrl().getScheme())) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
                    } catch (RuntimeException e) {
                        Log.w(TAG, "Nadie abre " + request.getUrl(), e);
                    }
                }
                return true;
            }

            /** Android ha cerrado el proceso de la página, por falta de memoria: se abre otra, y Node guarda el juego. */
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                open(url);
                return true;
            }
        });
        frame.removeAllViews();
        frame.addView(web);
        web.loadUrl(url);
        web.requestFocus();
        fullscreen();
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) fullscreen();
    }

    @SuppressWarnings("deprecation")
    private void fullscreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars == null) return;
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    /** Atrás no cierra el juego: un gesto sin querer lo haría a mitad de partida. */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        dropWeb();
        node.stop();
        super.onDestroy();
    }

    /** Lo que la página puede pedir (src/page/bridge.ts). Llega en otro hilo. */
    private class Bridge {
        @JavascriptInterface
        public void pickFile(int id) {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            launch(intent, PICK, id);
        }

        @JavascriptInterface
        public void saveFile(int id, String path, String name) {
            saving = path;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name);
            launch(intent, SAVE, id);
        }
    }

    private void launch(Intent intent, int kind, int id) {
        runOnUiThread(() -> {
            try {
                startActivityForResult(intent, id * 2 + kind);
            } catch (RuntimeException e) {
                fail(id, e);
            }
        });
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        int id = request / 2;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri == null) {
            answer(id, "null");
            return;
        }
        String from = saving;
        new Thread(() -> {
            try {
                if (request % 2 == PICK) bring(id, uri);
                else take(id, uri, from);
            } catch (IOException | JSONException | RuntimeException e) {
                fail(id, e);
            }
        }).start();
    }

    private void bring(int id, Uri uri) throws IOException, JSONException {
        File copy = new File(node.root(), "imports/" + System.nanoTime());
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException(uri.toString());
            Files.copy(in, copy.toPath(), StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException | RuntimeException e) {
            copy.delete(); // lo que se haya copiado antes de quedarse sin sitio
            throw e;
        }
        answer(id, new JSONObject().put("path", copy.getPath()).put("name", nameOf(uri)).toString());
    }

    private void take(int id, Uri uri, String path) throws IOException {
        File file = new File(path).getCanonicalFile();
        if (!file.getPath().startsWith(new File(node.root(), "saves").getCanonicalPath() + File.separator)) throw new IOException(path);
        try (InputStream in = new FileInputStream(file); OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
            if (out == null) throw new IOException(uri.toString());
            byte[] buffer = new byte[1 << 16];
            for (int n; (n = in.read(buffer)) > 0; ) out.write(buffer, 0, n);
        }
        answer(id, "{\"done\":true}");
    }

    private String nameOf(Uri uri) {
        try (Cursor row = getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (row != null && row.moveToFirst() && row.getString(0) != null) return row.getString(0);
        }
        return "archivo";
    }

    private void fail(int id, Exception e) {
        Log.w(TAG, "No se pudo con el archivo", e);
        answer(id, "{\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}");
    }

    private void answer(int id, String json) {
        runOnUiThread(() -> {
            if (web != null) web.evaluateJavascript("window.sslinkAnswer(" + id + "," + JSONObject.quote(json) + ")", null);
        });
    }
}
