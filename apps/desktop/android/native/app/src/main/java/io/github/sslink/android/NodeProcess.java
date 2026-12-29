package io.github.sslink.android;

import android.app.Activity;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetManager;
import android.os.LocaleList;
import android.util.Log;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.Map;
import java.util.TimeZone;
import java.util.concurrent.TimeUnit;

/** El Node de la app (src/node/main.ts): un proceso aparte, que vive mientras tenga abierta su entrada. */
class NodeProcess {
    interface Events {
        void ready(String url);

        /** Ha terminado sin que nadie se lo pida; `output`: lo último que escribió. */
        void ended(String output);
    }

    private static final String READY = "SSLINK_READY ";
    /** El de la pantalla anterior, si la había: dos a la vez se pelearían por el puerto y por las partidas. */
    private static Process previous;
    private static final Object TURN = new Object();

    private final Activity app;
    private final Events events;
    private final File root;
    private Process process;
    private boolean stopped;

    NodeProcess(Activity app, Events events) {
        this.app = app;
        this.events = events;
        root = new File(app.getFilesDir(), "data");
    }

    File root() {
        return root;
    }

    void start() {
        new Thread(this::run, "node").start();
    }

    /** Al cerrar su entrada, guarda la partida y termina solo. */
    synchronized void stop() {
        stopped = true;
        if (process == null) return;
        try {
            process.getOutputStream().close();
        } catch (IOException e) {
            process.destroy();
        }
    }

    private void run() {
        ArrayDeque<String> last = new ArrayDeque<>();
        try {
            Process mine;
            synchronized (TURN) {
                if (previous != null && !previous.waitFor(5, TimeUnit.SECONDS)) previous.destroyForcibly().waitFor();
                File code = unpack();
                synchronized (this) {
                    if (stopped) return;
                    mine = previous = process = launch(code);
                }
            }
            try (BufferedReader out = new BufferedReader(new InputStreamReader(mine.getInputStream(), StandardCharsets.UTF_8))) {
                for (String line; (line = out.readLine()) != null; ) {
                    if (line.startsWith(READY)) {
                        events.ready(line.substring(READY.length()).trim());
                        continue;
                    }
                    Log.i(MainActivity.TAG, line);
                    if (last.size() == 30) last.removeFirst();
                    last.add(line);
                }
            }
            last.add("(" + mine.waitFor() + ")");
        } catch (IOException | InterruptedException | PackageManager.NameNotFoundException e) {
            Log.e(MainActivity.TAG, "Node no arranca", e);
            last.add(String.valueOf(e));
        }
        synchronized (this) {
            if (stopped) return;
        }
        events.ended(String.join("\n", last));
    }

    private Process launch(File code) throws IOException, PackageManager.NameNotFoundException {
        String libs = app.getApplicationInfo().nativeLibraryDir;
        if (!root.isDirectory() && !root.mkdirs()) throw new IOException(root.getPath());
        ProcessBuilder builder = new ProcessBuilder(libs + "/libsslink.so", new File(code, "main.js").getPath());
        builder.directory(root).redirectErrorStream(true);
        Map<String, String> env = builder.environment();
        env.put("LD_LIBRARY_PATH", libs);
        // Koffi usa funciones de libnode.so sin declararla, y Android solo busca en lo que carga el propio ejecutable.
        env.put("LD_PRELOAD", "libnode.so");
        env.put("HOME", root.getPath());
        env.put("TMPDIR", app.getCacheDir().getPath());
        env.put("TZ", TimeZone.getDefault().getID());
        env.put("SSLINK_ROOT", root.getPath());
        env.put("SSLINK_CORES", libs);
        env.put("SSLINK_KOFFI", libs + "/libkoffi.so");
        env.put("SSLINK_TOKEN", token());
        env.put("SSLINK_VERSION", version().versionName);
        env.put("SSLINK_LANGUAGES", LocaleList.getDefault().toLanguageTags());
        return builder.start();
    }

    /** Sin él, cualquier otra app del teléfono podría hablar con este Node. */
    private static String token() {
        byte[] bytes = new byte[24];
        new SecureRandom().nextBytes(bytes);
        StringBuilder hex = new StringBuilder();
        for (byte b : bytes) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    private PackageInfo version() throws PackageManager.NameNotFoundException {
        return app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
    }

    /** Node lee archivos, no lo que va dentro del APK: se copia una vez por instalación. */
    private File unpack() throws IOException, PackageManager.NameNotFoundException {
        File parent = new File(app.getNoBackupFilesDir(), "node");
        File code = new File(parent, String.valueOf(version().lastUpdateTime));
        if (code.isDirectory()) return code;
        delete(parent);
        File temp = new File(parent, "tmp");
        copy(app.getAssets(), "node", temp);
        if (!temp.renameTo(code)) throw new IOException(code.getPath());
        return code;
    }

    private static void copy(AssetManager assets, String from, File to) throws IOException {
        String[] children = assets.list(from);
        if (children != null && children.length > 0) {
            Files.createDirectories(to.toPath());
            for (String child : children) copy(assets, from + "/" + child, new File(to, child));
            return;
        }
        try (InputStream in = assets.open(from)) {
            Files.copy(in, to.toPath(), StandardCopyOption.REPLACE_EXISTING);
        }
    }

    private static void delete(File file) throws IOException {
        File[] children = file.listFiles();
        if (children != null) for (File child : children) delete(child);
        Files.deleteIfExists(file.toPath());
    }
}
