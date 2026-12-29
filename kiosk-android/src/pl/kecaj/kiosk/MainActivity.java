package pl.kecaj.kiosk;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.net.http.SslCertificate;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.HttpAuthHandler;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * Kiosk — aplikacja do panelu kiosku kecaj (kiosk-setup).
 * Panel WWW kiosku w pełnym ekranie, fizyczne przyciski głośności telefonu sterują głośnością
 * kiosku, wyszukiwanie kiosków w sieci, zapamiętany token, własny certyfikat HTTPS kiosku
 * (zaufanie po potwierdzeniu odcisku SHA-256, tylko dla tego adresu).
 */
public class MainActivity extends Activity {
    static final int BG = 0xFF0B0F17, CARD = 0xFF141B29, FIELD = 0xFF0F1623, INK = 0xFFF1F5F9, TEXT = 0xFFCBD5E1,
            MUTED = 0xFF94A3B8, AMBER = 0xFFF59E0B, AMBERBG = 0xFF2B210B, LINE = 0xFF263248, BAD = 0xFFF87171;
    static final int FILE_REQ = 7;

    final Handler ui = new Handler(Looper.getMainLooper());
    final ExecutorService io = Executors.newCachedThreadPool();
    ExecutorService scanPool;
    int scanGen = 0;
    final List<SslErrorHandler> pendingSsl = new ArrayList<SslErrorHandler>();
    String pendingSslKey = null;
    SharedPreferences prefs;
    WebView web;
    FrameLayout webRoot;        // web + ewentualny widok pełnoekranowy (HTML5 fullscreen z panelu)
    View fsCustomView;
    WebChromeClient.CustomViewCallback fsCallback;
    JSONObject kiosk;           // {url, name, user, token}
    String base;                // http(s)://host:port/
    volatile boolean volKeys = true;
    int volAcc = 0, authTries = 0;
    long lastBackMs = 0;
    ValueCallback<Uri[]> fileCb;
    final Runnable volSend = new Runnable() { public void run() { sendVolume(); } };

    // ------------------------------------------------------------------ cykl życia

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("kiosk", MODE_PRIVATE);
        getWindow().setStatusBarColor(BG);
        getWindow().setNavigationBarColor(BG);
        volKeys = prefs.getBoolean("volkeys", true);
        JSONObject cur = current();
        if (cur == null) showSetup(null);
        else openKiosk(cur);
        if (System.currentTimeMillis() - prefs.getLong("updcheck", 0) > 24L * 3600 * 1000) checkUpdate(false);
    }

    @Override
    protected void onDestroy() {
        ui.removeCallbacksAndMessages(null);
        scanGen++;
        if (scanPool != null) { scanPool.shutdownNow(); scanPool = null; }
        io.shutdownNow();
        for (SslErrorHandler sh : pendingSsl) { try { sh.cancel(); } catch (Exception ignored) { } }
        pendingSsl.clear();
        pendingSslKey = null;
        if (web != null) {
            try {
                ViewGroup p = (ViewGroup) web.getParent();
                if (p != null) p.removeView(web);
                web.stopLoading();
                web.destroy();
            } catch (Exception ignored) { }
            web = null;
        }
        webRoot = null;
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (!INSTALL_ACTION.equals(i.getAction())) return;
        int st = i.getIntExtra(android.content.pm.PackageInstaller.EXTRA_STATUS, -999);
        if (st == android.content.pm.PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { startActivity(confirm); } catch (Exception e) { openInBrowser(); }
            }
        } else if (st == android.content.pm.PackageInstaller.STATUS_SUCCESS) {
            toast("Aplikacja zaktualizowana");
        } else {
            String m = i.getStringExtra(android.content.pm.PackageInstaller.EXTRA_STATUS_MESSAGE);
            toast("Instalacja nieudana" + (m == null ? "" : ": " + m) + " — otwieram pobieranie w przeglądarce");
            openInBrowser();
        }
    }

    // ------------------------------------------------------------------ aktualizacja aplikacji z GitHuba

    static final String UPDATE_URL = "https://raw.githubusercontent.com/kecajtop/Kiosk/main/android.json";
    static final String INSTALL_ACTION = "pl.kecaj.kiosk.INSTALL";
    volatile String updApk = "https://github.com/kecajtop/Kiosk/tree/main/releases";

    int myVersionCode() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    String myVersionName() {
        try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; } catch (Exception e) { return "?"; }
    }

    static byte[] download(String url, int limit) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        InputStream in = null;
        try {
            c.setConnectTimeout(10000);
            c.setReadTimeout(30000);
            c.setInstanceFollowRedirects(true);
            int code = c.getResponseCode();
            if (code != 200) throw new Exception("HTTP " + code);
            in = c.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) {
                buf.write(b, 0, n);
                if (buf.size() > limit) throw new Exception("plik za duży");
            }
            return buf.toByteArray();
        } finally {
            if (in != null) try { in.close(); } catch (Exception ignored) { }
            c.disconnect();
        }
    }

    /** Sprawdza android.json w repozytorium; manual = przycisk (pokazuje też „masz najnowszą”). */
    void checkUpdate(final boolean manual) {
        if (manual) toast("Sprawdzam aktualizację…");
        io.execute(new Runnable() { public void run() {
            try {
                final JSONObject m = new JSONObject(new String(download(UPDATE_URL + "?t=" + System.currentTimeMillis(), 65536), "UTF-8"));
                prefs.edit().putLong("updcheck", System.currentTimeMillis()).apply();
                if (m.optString("url").length() > 0) updApk = m.optString("url");
                final boolean newer = m.optInt("versionCode") > myVersionCode();
                ui.post(new Runnable() { public void run() {
                    if (isFinishing() || isDestroyed()) return;
                    if (newer && !manual && prefs.getBoolean("autoupd", true)) installUpdate(m);
                    else if (newer) updateDialog(m);
                    else if (manual) toast("Masz najnowszą wersję aplikacji (" + myVersionName() + ")");
                } });
            } catch (final Exception e) {
                if (manual) ui.post(new Runnable() { public void run() {
                    if (!isFinishing() && !isDestroyed()) toast("Nie udało się sprawdzić aktualizacji: " + e.getMessage());
                } });
            }
        } });
    }

    void updateDialog(final JSONObject m) {
        if (isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this)
                .setTitle("Nowa wersja aplikacji Kiosk")
                .setMessage("Wersja " + m.optString("versionName") + " (masz " + myVersionName() + ").\n\n" + m.optString("notes"))
                .setPositiveButton("Zaktualizuj", new android.content.DialogInterface.OnClickListener() {
                    public void onClick(android.content.DialogInterface d, int w) { installUpdate(m); } })
                .setNegativeButton("Później", null)
                .show();
    }

    /** Pobiera APK, sprawdza SHA-256 i instaluje przez systemowy instalator (PackageInstaller). */
    void installUpdate(final JSONObject m) {
        toast("Pobieram wersję " + m.optString("versionName") + "…");
        io.execute(new Runnable() { public void run() {
            android.content.pm.PackageInstaller.Session ses = null;
            boolean committed = false;
            try {
                byte[] apk = download(m.getString("url"), 30 * 1024 * 1024);
                String sha = hex(MessageDigest.getInstance("SHA-256").digest(apk));
                if (!sha.equalsIgnoreCase(m.optString("sha256"))) throw new Exception("zła suma SHA-256 pobranego pliku");
                android.content.pm.PackageInstaller pi = getPackageManager().getPackageInstaller();
                android.content.pm.PackageInstaller.SessionParams sp = new android.content.pm.PackageInstaller.SessionParams(
                        android.content.pm.PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(getPackageName());
                if (android.os.Build.VERSION.SDK_INT >= 31) {   // Android 12+: aktualizacja własnej aplikacji bez pytania (gdy system pozwala)
                    try { sp.getClass().getMethod("setRequireUserAction", int.class).invoke(sp, 2); } catch (Exception ignored) { }
                }
                int sid = pi.createSession(sp);
                ses = pi.openSession(sid);
                OutputStream o = ses.openWrite("kiosk.apk", 0, apk.length);
                try {
                    o.write(apk);
                    ses.fsync(o);
                } finally {
                    o.close();
                }
                Intent it = new Intent(MainActivity.this, MainActivity.class).setAction(INSTALL_ACTION);
                int flags = android.app.PendingIntent.FLAG_UPDATE_CURRENT
                        | (android.os.Build.VERSION.SDK_INT >= 31 ? 0x02000000 /* FLAG_MUTABLE */ : 0);
                android.app.PendingIntent pend = android.app.PendingIntent.getActivity(MainActivity.this, 7, it, flags);
                ses.commit(pend.getIntentSender());
                committed = true;
            } catch (final Exception e) {
                ui.post(new Runnable() { public void run() {
                    if (isFinishing() || isDestroyed()) return;
                    toast("Aktualizacja nieudana: " + e.getMessage() + " — otwieram pobieranie w przeglądarce");
                    openInBrowser();
                } });
            } finally {
                if (ses != null) {
                    if (!committed) try { ses.abandon(); } catch (Exception ignored) { }
                    try { ses.close(); } catch (Exception ignored) { }
                }
            }
        } });
    }

    void openInBrowser() {
        try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(updApk))); } catch (Exception ignored) { }
    }

    boolean isWebVisible() {
        return web != null && webRoot != null && webRoot.getParent() != null;
    }

    @Override
    public void onBackPressed() {
        if (fsCustomView != null) { fsCallback.onCustomViewHidden(); return; }   // najpierw wyjdź z pełnego ekranu
        if (isWebVisible()) {
            if (web.canGoBack()) {
                web.goBack();
                return;
            }
            long now = System.currentTimeMillis();
            if (now - lastBackMs < 2000L) {
                super.onBackPressed();
            } else {
                lastBackMs = now;
                toast("Naciśnij Wstecz ponownie, aby zamknąć aplikację");
            }
            return;
        }
        if (current() != null) { openKiosk(current(), false); return; }
        super.onBackPressed();
    }

    // ------------------------------------------------------------------ pełny ekran (HTML5 fullscreen z panelu)

    void hideSystemUi() {
        int f = View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        getWindow().getDecorView().setSystemUiVisibility(f);
    }

    void showSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int c = e.getKeyCode();
        if (volKeys && isWebVisible()
                && (c == KeyEvent.KEYCODE_VOLUME_UP || c == KeyEvent.KEYCODE_VOLUME_DOWN)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN) {
                volAcc += c == KeyEvent.KEYCODE_VOLUME_UP ? 5 : -5;
                ui.removeCallbacks(volSend);
                ui.postDelayed(volSend, 250);   // szybkie naciśnięcia = jeden krok
            }
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == FILE_REQ && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
        }
    }

    // ------------------------------------------------------------------ zapisane kioski

    JSONArray saved() {
        try { return new JSONArray(prefs.getString("kiosks", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    JSONObject current() { return currentKiosk(prefs); }

    static JSONObject currentKiosk(SharedPreferences prefs) {
        String u = prefs.getString("current", null);
        JSONArray a;
        try { a = new JSONArray(prefs.getString("kiosks", "[]")); } catch (Exception e) { a = new JSONArray(); }
        for (int i = 0; i < a.length(); i++) {
            JSONObject k = a.optJSONObject(i);
            if (k != null && k.optString("url").equals(u)) return k;
        }
        return null;
    }

    void save(JSONObject k) {
        JSONArray a = saved(), out = new JSONArray();
        out.put(k);
        for (int i = 0; i < a.length() && out.length() < 8; i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && !o.optString("url").equals(k.optString("url"))) out.put(o);
        }
        prefs.edit().putString("kiosks", out.toString()).putString("current", k.optString("url")).apply();
    }

    void forget(String url) {
        JSONArray a = saved(), out = new JSONArray();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null && !o.optString("url").equals(url)) out.put(o);
        }
        SharedPreferences.Editor ed = prefs.edit().putString("kiosks", out.toString());
        if (url.equals(prefs.getString("current", ""))) ed.remove("current");
        ed.apply();
    }

    static String normalize(String in) {
        String s = in.trim();
        if (s.isEmpty()) return "";
        if (!s.matches("(?i)^https?://.*")) s = "http://" + s;
        Uri u = Uri.parse(s);
        String host = u.getHost();
        if (host == null || host.isEmpty()) return "";
        if (host.startsWith("[") && host.endsWith("]")) host = host.substring(1, host.length() - 1);
        int port = u.getPort();
        String sch = u.getScheme().toLowerCase();
        if (port < 0) port = sch.equals("https") ? 8443 : 8088;
        String path = u.getPath() == null ? "" : u.getPath();
        if (!path.endsWith("/")) path += "/";
        return sch + "://" + (host.contains(":") ? "[" + host + "]" : host) + ":" + port + path;
    }

    static String authHeader(JSONObject k) {
        String user = k.optString("user", "kiosk");
        if (user.isEmpty()) user = "kiosk";
        String raw = user + ":" + k.optString("token");
        return "Basic " + Base64.encodeToString(raw.getBytes(java.nio.charset.StandardCharsets.UTF_8), Base64.NO_WRAP);
    }

    // ------------------------------------------------------------------ panel w WebView

    void openKiosk(JSONObject k) {
        openKiosk(k, true);
    }

    void openKiosk(JSONObject k, boolean forceReload) {
        String prevBase = base;
        kiosk = k;
        base = k.optString("url");
        authTries = 0;
        if (web == null) {
            web = new WebView(this);
            web.setBackgroundColor(BG);
            WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true);
            s.setDomStorageEnabled(true);
            s.setMediaPlaybackRequiresUserGesture(false);
            s.setSupportMultipleWindows(false);
            s.setUserAgentString(s.getUserAgentString() + " KioskApp/1.8");
            // Zoom (pinch) ekranu kiosku/podglądu: domyślnie WebView ma to wyłączone,
            // trzeba włączyć wprost; kontrolki na ekranie zbędne (gest wystarcza).
            s.setSupportZoom(true);
            s.setBuiltInZoomControls(true);
            s.setDisplayZoomControls(false);
            web.addJavascriptInterface(new Bridge(), "KioskApp");
            web.setWebChromeClient(new WebChromeClient() {
                @Override
                public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                    if (fileCb != null) fileCb.onReceiveValue(null);
                    fileCb = cb;
                    try {
                        startActivityForResult(p.createIntent(), FILE_REQ);
                    } catch (Exception e) {
                        fileCb = null;
                        toast("Brak aplikacji do wyboru plików");
                        return false;
                    }
                    return true;
                }

                // Pełny ekran z panelu (przycisk ⛶ podglądu/sterowania, Element.requestFullscreen()):
                // bez tego WebView nie ma gdzie wyświetlić widoku pełnoekranowego i JS dostaje błąd.
                @Override
                public void onShowCustomView(View view, WebChromeClient.CustomViewCallback callback) {
                    if (fsCustomView != null) { callback.onCustomViewHidden(); return; }
                    fsCustomView = view;
                    fsCallback = callback;
                    web.setVisibility(View.GONE);
                    webRoot.addView(fsCustomView, new FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
                    hideSystemUi();
                }

                @Override
                public void onHideCustomView() {
                    if (fsCustomView == null) return;
                    webRoot.removeView(fsCustomView);
                    fsCustomView = null;
                    fsCallback = null;
                    web.setVisibility(View.VISIBLE);
                    showSystemUi();
                }
            });
            web.setWebViewClient(new WebViewClient() {
                @Override
                public void onReceivedHttpAuthRequest(WebView v, HttpAuthHandler h, String host, String realm) {
                    String baseHost = base == null ? null : Uri.parse(base).getHost();
                    if (baseHost == null || host == null || !baseHost.equalsIgnoreCase(host)) {
                        h.cancel();
                        return;
                    }
                    if (++authTries > 2) {
                        h.cancel();
                        showSetup("Kiosk odrzucił token lub hasło — sprawdź dane logowania.");
                        return;
                    }
                    String user = kiosk.optString("user", "kiosk");
                    h.proceed(user.isEmpty() ? "kiosk" : user, kiosk.optString("token"));
                }

                @Override
                public void onPageFinished(WebView v, String url) {
                    if (url != null && url.startsWith(base)) authTries = 0;
                }

                @Override
                public void onReceivedSslError(WebView v, final SslErrorHandler h, SslError err) {
                    final String baseHost = base == null ? null : Uri.parse(base).getHost();
                    final String errHost = err.getUrl() == null ? null : Uri.parse(err.getUrl()).getHost();
                    if (baseHost == null || errHost == null || !baseHost.equalsIgnoreCase(errHost)) {
                        h.cancel();
                        return;
                    }
                    final String fp = fingerprint(err.getCertificate());
                    if (fp != null && fp.equals(prefs.getString("pin:" + baseHost, null))) {
                        h.proceed();
                        return;
                    }
                    final String key = baseHost + "|" + fp;
                    if (key.equals(pendingSslKey)) {
                        pendingSsl.add(h);
                        return;
                    }
                    pendingSslKey = key;
                    pendingSsl.add(h);
                    trustDialog(baseHost, fp, new Runnable() { public void run() {
                        List<SslErrorHandler> hs = new ArrayList<SslErrorHandler>(pendingSsl);
                        pendingSsl.clear();
                        pendingSslKey = null;
                        for (SslErrorHandler sh : hs) sh.proceed();
                    } }, new Runnable() { public void run() {
                        List<SslErrorHandler> hs = new ArrayList<SslErrorHandler>(pendingSsl);
                        pendingSsl.clear();
                        pendingSslKey = null;
                        for (SslErrorHandler sh : hs) sh.cancel();
                        if (!isFinishing() && !isDestroyed()) showSetup("Połączenie HTTPS odrzucone.");
                    } });
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView v, String url) {
                    if (url == null) return false;
                    if (base != null && url.startsWith(base)) return false;
                    try {
                        String bHost = base == null ? null : Uri.parse(base).getHost();
                        String uHost = Uri.parse(url).getHost();
                        if (bHost != null && uHost != null && bHost.equalsIgnoreCase(uHost)) return false;
                    } catch (Exception ignored) { }
                    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
                    return true;
                }

                @Override
                public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                    if (req == null || !req.isForMainFrame()) return;
                    CharSequence desc = err == null ? "błąd połączenia" : err.getDescription();
                    showError("Nie mogę połączyć się z kioskiem " + kiosk.optString("name", base) + ".\n\n" + desc
                            + "\n\nSprawdź, czy kiosk jest włączony i czy telefon jest w tej samej sieci Wi-Fi.");
                }

                @Override
                @SuppressWarnings("deprecation")
                public void onReceivedError(WebView v, int code, String desc, String url) {
                    if (android.os.Build.VERSION.SDK_INT >= 23) return;
                    if (url != null && base != null && !url.equals(base) && !url.startsWith(base + "#")) return;
                    showError("Nie mogę połączyć się z kioskiem " + kiosk.optString("name", base) + ".\n\n" + desc
                            + "\n\nSprawdź, czy kiosk jest włączony i czy telefon jest w tej samej sieci Wi-Fi.");
                }
            });
            web.setDownloadListener(new android.webkit.DownloadListener() { public void onDownloadStart(String url, String ua, String cd, String mime, long len) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception ignored) { }
            } });
        }
        if (webRoot == null) {
            webRoot = new FrameLayout(this);
            webRoot.setBackgroundColor(BG);
            webRoot.addView(web, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        }
        if (webRoot.getParent() == null) setContentView(webRoot);
        startPlayer();
        boolean sameLoaded = !forceReload && prevBase != null && prevBase.equals(base)
                && web.getUrl() != null && web.getUrl().startsWith(base);
        if (!sameLoaded) {
            web.loadUrl(base + "#/" + prefs.getString("start", "start"));   // widok startowy (domyślnie Pilot: radio i głośność)
        }
    }

    /** Odtwarzacz w powiadomieniu (MediaService): okładka, ⏮ ⏯ ⏭, głośność kiosku z przycisków telefonu w tle. */
    void startPlayer() {
        if (!prefs.getBoolean("player", true)) return;
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            try {
                if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED
                        && !prefs.getBoolean("askedNotif", false)) {
                    prefs.edit().putBoolean("askedNotif", true).apply();
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 5);
                }
            } catch (Exception ignored) { }
        }
        MediaService.start(this);
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == 5) MediaService.start(this);
    }

    void showError(String msg) {
        LinearLayout box = column();
        box.setGravity(Gravity.CENTER_VERTICAL);
        box.addView(title("Brak połączenia"));
        TextView t = text(msg, TEXT, 15);
        box.addView(t);
        Button retry = button("Spróbuj ponownie", true);
        retry.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { openKiosk(kiosk); } });
        box.addView(retry);
        Button set = button("Ustawienia aplikacji", false);
        set.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { showSetup(null); } });
        box.addView(set);
        setContentView(scroll(box));
    }

    /** Dostęp z panelu: window.KioskApp. */
    class Bridge {
        @JavascriptInterface public void settings() { ui.post(new Runnable() { public void run() { showSetup(null); } }); }
        @JavascriptInterface public boolean volumeKeys() { return volKeys; }
        @JavascriptInterface public void setVolumeKeys(boolean on) {
            volKeys = on;
            prefs.edit().putBoolean("volkeys", on).apply();
            if (prefs.getBoolean("player", true) && current() != null) MediaService.start(MainActivity.this);
        }
        @JavascriptInterface public String version() { return myVersionName(); }
    }

    // ------------------------------------------------------------------ głośność przyciskami

    void sendVolume() {
        final int step = Math.max(-50, Math.min(50, volAcc));
        volAcc = 0;
        if (step == 0 || kiosk == null) return;
        final JSONObject k = kiosk;
        io.execute(new Runnable() { public void run() {
            String msg;
            try {
                JSONObject r = http(k, "api/audio", "{\"volume_step\":" + step + "}", 6000);
                msg = r.optString("output", r.optString("error", "Głośność"));
            } catch (Exception e) {
                msg = "Głośność: " + e.getMessage();
            }
            final String m = msg;
            ui.post(new Runnable() { public void run() {
                toast("Kiosk — " + m);
                if (web != null) web.evaluateJavascript("window.loadStatus&&loadStatus()", null);
            } });
        } });
    }

    // ------------------------------------------------------------------ HTTP (API kiosku)

    JSONObject http(JSONObject k, String path, String body, int timeout) throws Exception {
        return httpS(prefs, k, path, body, timeout);
    }

    /** Surowe bajty z API kiosku (np. okładka); null przy błędzie HTTP. */
    static byte[] getBytes(SharedPreferences prefs, JSONObject k, String path, int timeout, int limit) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(k.optString("url") + path).openConnection();
        InputStream in = null;
        try {
            pinTls(prefs, c, Uri.parse(k.optString("url")).getHost());
            c.setConnectTimeout(timeout);
            c.setReadTimeout(timeout);
            if (k.has("token")) c.setRequestProperty("Authorization", authHeader(k));
            if (c.getResponseCode() != 200) return null;
            in = c.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) { buf.write(b, 0, n); if (buf.size() > limit) break; }
            return buf.size() > limit ? null : buf.toByteArray();
        } finally {
            if (in != null) try { in.close(); } catch (Exception ignored) { }
            c.disconnect();
        }
    }

    static JSONObject httpS(SharedPreferences prefs, JSONObject k, String path, String body, int timeout) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(k.optString("url") + path).openConnection();
        InputStream in = null;
        OutputStream o = null;
        try {
            pinTls(prefs, c, Uri.parse(k.optString("url")).getHost());
            c.setConnectTimeout(timeout);
            c.setReadTimeout(timeout);
            if (k.has("token")) c.setRequestProperty("Authorization", authHeader(k));
            if (body != null) {
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                o = c.getOutputStream();
                o.write(body.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                o.close();
                o = null;
            }
            int code = c.getResponseCode();
            in = code < 400 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            if (in != null) {
                byte[] b = new byte[8192];
                int n;
                while ((n = in.read(b)) > 0) buf.write(b, 0, n);
            }
            String s = buf.toString("UTF-8");
            if (code == 401) throw new SecurityException("zły token lub hasło");
            JSONObject j;
            try { j = new JSONObject(s); } catch (Exception e) { j = new JSONObject(); }
            j.put("_code", code);
            if (code >= 400 && !j.has("error")) j.put("error", "błąd " + code);
            return j;
        } finally {
            if (o != null) try { o.close(); } catch (Exception ignored) { }
            if (in != null) try { in.close(); } catch (Exception ignored) { }
            c.disconnect();
        }
    }

    /** HTTPS z własnym certyfikatem kiosku: przyjmuj tylko certyfikat o zapamiętanym odcisku. */
    static void pinTls(SharedPreferences prefs, HttpURLConnection c, final String host) throws Exception {
        if (!(c instanceof HttpsURLConnection)) return;
        final String pin = prefs.getString("pin:" + host, null);
        if (pin == null) return;   // bez zapamiętanego odcisku: zwykła weryfikacja systemowa
        X509TrustManager tm = new X509TrustManager() {
            public void checkClientTrusted(X509Certificate[] ch, String a) { }
            public void checkServerTrusted(X509Certificate[] ch, String a) throws java.security.cert.CertificateException {
                try {
                    if (!pin.equals(hex(MessageDigest.getInstance("SHA-256").digest(ch[0].getEncoded()))))
                        throw new java.security.cert.CertificateException("inny certyfikat niż zapamiętany");
                } catch (java.security.NoSuchAlgorithmException e) {
                    throw new java.security.cert.CertificateException(e);
                }
            }
            public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
        };
        SSLContext ctx = SSLContext.getInstance("TLS");
        ctx.init(null, new TrustManager[]{tm}, null);
        HttpsURLConnection h = (HttpsURLConnection) c;
        h.setSSLSocketFactory(ctx.getSocketFactory());
        h.setHostnameVerifier(new javax.net.ssl.HostnameVerifier() { public boolean verify(String hn, javax.net.ssl.SSLSession sess) { return hn.equalsIgnoreCase(host); } });
    }

    static String fingerprint(SslCertificate cert) {
        try {
            Bundle b = SslCertificate.saveState(cert);
            byte[] der = b == null ? null : b.getByteArray("x509-certificate");
            if (der == null) return null;
            X509Certificate x = (X509Certificate) CertificateFactory.getInstance("X.509")
                    .generateCertificate(new ByteArrayInputStream(der));
            return hex(MessageDigest.getInstance("SHA-256").digest(x.getEncoded()));
        } catch (Exception e) {
            return null;
        }
    }

    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < b.length; i++) s.append(String.format("%02X", b[i]));
        return s.toString();
    }

    void trustDialog(final String host, final String fp, final Runnable yes, final Runnable no) {
        if (fp == null || isFinishing() || isDestroyed()) { no.run(); return; }
        StringBuilder pretty = new StringBuilder();
        for (int i = 0; i < 32 && i < fp.length(); i += 2) pretty.append(fp, i, i + 2).append(i % 16 == 14 ? "\n" : ":");
        new AlertDialog.Builder(this)
                .setTitle("Certyfikat kiosku")
                .setMessage("Kiosk " + host + " używa własnego certyfikatu HTTPS.\n\nPoczątek odcisku SHA-256:\n" + pretty
                        + "…\n\nPorównaj z panelem kiosku (System → Konta i dostęp) albo poleceniem na kiosku:\n"
                        + "openssl x509 -in /etc/kiosk-setup/tls/cert.pem -noout -fingerprint -sha256\n\n"
                        + "Zaufać temu certyfikatowi dla tego adresu?")
                .setPositiveButton("Zaufaj", new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int w) { prefs.edit().putString("pin:" + host, fp).apply(); yes.run(); } })
                .setNegativeButton("Anuluj", new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int w) { no.run(); } })
                .setOnCancelListener(new android.content.DialogInterface.OnCancelListener() { public void onCancel(android.content.DialogInterface d) { no.run(); } })
                .show();
    }

    // ------------------------------------------------------------------ ekran ustawień (3 zakładki)

    EditText addr, user, token;
    TextView status;
    LinearLayout found;
    Button goBtn;
    int setupTab = 0;   // 0 = Kioski, 1 = Sterowanie, 2 = Aplikacja

    void showSetup(String err) {
        if (err != null && !err.isEmpty()) setupTab = 0;
        LinearLayout box = column();
        final JSONObject cur = current();

        if (cur != null) {
            Button back = button("← Wróć do kiosku (" + cur.optString("name", "Kiosk") + ")", true);
            back.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { openKiosk(cur, false); } });
            box.addView(back);
        }

        box.addView(title("Ustawienia aplikacji"));
        box.addView(text("Kiosk " + myVersionName() + (cur != null ? " · aktywny: " + cur.optString("name", "Kiosk") : " · brak połączenia"), MUTED, 13));

        // Segmentowany pasek 3 zakładek zamiast jednej długiej listy
        LinearLayout tabs = new LinearLayout(this);
        tabs.setOrientation(LinearLayout.HORIZONTAL);
        tabs.setPadding(dp(4), dp(4), dp(4), dp(4));
        tabs.setBackground(box(CARD, LINE, 14));
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tlp.topMargin = dp(12);
        tabs.setLayoutParams(tlp);

        final String[] tabNames = {"Kioski", "Sterowanie", "Aplikacja"};
        for (int i = 0; i < tabNames.length; i++) {
            final int idx = i;
            boolean active = (setupTab == i);
            Button tb = new Button(this);
            tb.setText(tabNames[i]);
            tb.setAllCaps(false);
            tb.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
            tb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
            tb.setTextColor(active ? BG : MUTED);
            tb.setBackground(active ? box(AMBER, AMBER, 10) : box(0x00000000, 0x00000000, 10));
            tb.setMinHeight(dp(40));
            tb.setPadding(dp(8), dp(6), dp(8), dp(6));
            LinearLayout.LayoutParams blp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            if (i > 0) blp.leftMargin = dp(4);
            tb.setLayoutParams(blp);
            tb.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    if (setupTab != idx) {
                        setupTab = idx;
                        showSetup(null);
                    }
                }
            });
            tabs.addView(tb);
        }
        box.addView(tabs);

        if (setupTab == 0) {
            JSONArray a = saved();
            if (a.length() > 0) {
                LinearLayout sec = card();
                sec.addView(cardLabel("Zapisane kioski"));
                String curUrl = cur == null ? "" : cur.optString("url");
                for (int i = 0; i < a.length(); i++) {
                    final JSONObject k = a.optJSONObject(i);
                    if (k == null) continue;
                    boolean isCur = curUrl.equals(k.optString("url"));
                    Button b = button((isCur ? "● " : "") + k.optString("name", "Kiosk") + "\n" + k.optString("url"), isCur);
                    b.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { save(k); openKiosk(k, true); } });
                    b.setOnLongClickListener(new View.OnLongClickListener() { public boolean onLongClick(View v) {
                        new AlertDialog.Builder(MainActivity.this).setMessage("Usunąć z listy: " + k.optString("name") + "?")
                                .setPositiveButton("Usuń", new android.content.DialogInterface.OnClickListener() { public void onClick(android.content.DialogInterface d, int w) { forget(k.optString("url")); showSetup(null); } })
                                .setNegativeButton("Anuluj", null).show();
                        return true;
                    } });
                    sec.addView(b);
                }
                sec.addView(text("Przytrzymaj kiosk, aby usunąć go z listy.", MUTED, 12));
                box.addView(sec);
            }

            LinearLayout connSec = card();
            connSec.addView(cardLabel("Połącz z kioskiem"));
            Button scan = button("🔍 Szukaj kiosków w sieci Wi-Fi", false);
            found = new LinearLayout(this);
            found.setOrientation(LinearLayout.VERTICAL);
            scan.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { scan(); } });
            connSec.addView(scan);
            connSec.addView(found);

            addr = field("Adres, np. 192.168.0.214 albo https://192.168.0.214:8443", InputType.TYPE_TEXT_VARIATION_URI);
            user = field("Użytkownik (konto domownika; puste = administrator)", InputType.TYPE_CLASS_TEXT);
            token = field("Token lub hasło", InputType.TYPE_TEXT_VARIATION_PASSWORD);
            if (cur != null) {
                addr.setText(cur.optString("url"));
                user.setText(cur.optString("user").equals("kiosk") ? "" : cur.optString("user"));
                token.setText(cur.optString("token"));
            }
            connSec.addView(addr);
            connSec.addView(user);
            connSec.addView(token);
            final CheckBox showTok = new CheckBox(this);
            showTok.setText("Pokaż token");
            showTok.setTextColor(MUTED);
            showTok.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
                public void onCheckedChanged(android.widget.CompoundButton cb, boolean on) {
                    int pos = token.getSelectionEnd();
                    token.setInputType(InputType.TYPE_CLASS_TEXT | (on ? InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD : InputType.TYPE_TEXT_VARIATION_PASSWORD));
                    token.setTypeface(Typeface.MONOSPACE);
                    if (pos >= 0) token.setSelection(Math.min(pos, token.getText().length()));
                }
            });
            connSec.addView(showTok);
            connSec.addView(text("Token administratora: na kiosku sudo kiosk-mode api-token (lub System → Konta).", MUTED, 12));

            goBtn = button("Połącz", true);
            goBtn.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { connect(); } });
            connSec.addView(goBtn);
            status = text(err == null ? "" : err, err == null ? MUTED : BAD, 14);
            connSec.addView(status);
            box.addView(connSec);
        } else if (setupTab == 1) {
            LinearLayout ctrlSec = card();
            ctrlSec.addView(cardLabel("Przyciski i odtwarzacz"));
            final CheckBox vk = new CheckBox(this);
            vk.setText("Przyciski głośności telefonu sterują kioskiem");
            vk.setTextColor(TEXT);
            vk.setChecked(volKeys);
            vk.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() { public void onCheckedChanged(android.widget.CompoundButton cb, boolean on) {
                volKeys = on;
                prefs.edit().putBoolean("volkeys", on).apply();
                if (prefs.getBoolean("player", true) && current() != null) MediaService.start(MainActivity.this);
            } });
            ctrlSec.addView(vk);

            final CheckBox pl = new CheckBox(this);
            pl.setText("Odtwarzacz w powiadomieniu i na ekranie blokady (okładka, ⏮ ⏯ ⏭, głośność w tle)");
            pl.setTextColor(TEXT);
            pl.setChecked(prefs.getBoolean("player", true));
            pl.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
                public void onCheckedChanged(android.widget.CompoundButton cb, boolean on) {
                    prefs.edit().putBoolean("player", on).apply();
                    if (on) { if (current() != null) startPlayer(); } else MediaService.stop(MainActivity.this);
                } });
            ctrlSec.addView(pl);
            box.addView(ctrlSec);

            LinearLayout viewSec = card();
            viewSec.addView(cardLabel("Widok po otwarciu aplikacji"));
            final String[][] views = {
                {"start", "Pilot — radio, głośność, ekran"},
                {"kamery", "Kamery — podgląd na żywo"},
                {"radio", "Audio — radio i muzyka"},
                {"ustawienia", "Ustawienia — kategorie funkcji"}
            };
            android.widget.RadioGroup rg = new android.widget.RadioGroup(this);
            String curStart = prefs.getString("start", "start");
            for (int i = 0; i < views.length; i++) {
                android.widget.RadioButton rb = new android.widget.RadioButton(this);
                rb.setId(1000 + i);
                rb.setText(views[i][1]);
                rb.setTextColor(TEXT);
                rb.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
                rb.setMinHeight(dp(44));
                rg.addView(rb);
                if (views[i][0].equals(curStart)) rg.check(1000 + i);
            }
            rg.setOnCheckedChangeListener(new android.widget.RadioGroup.OnCheckedChangeListener() {
                public void onCheckedChanged(android.widget.RadioGroup g, int id) {
                    int i = id - 1000;
                    if (i >= 0 && i < views.length) prefs.edit().putString("start", views[i][0]).apply();
                }
            });
            viewSec.addView(rg);
            box.addView(viewSec);
        } else {
            LinearLayout appSec = card();
            appSec.addView(cardLabel("Wersja i aktualizacje"));
            appSec.addView(text("Kiosk " + myVersionName() + " — aktualizacje z github.com/kecajtop/Kiosk (sprawdzane raz dziennie).", MUTED, 13));
            final CheckBox au = new CheckBox(this);
            au.setText("Aktualizuj aplikację automatycznie");
            au.setTextColor(TEXT);
            au.setChecked(prefs.getBoolean("autoupd", true));
            au.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
                public void onCheckedChanged(android.widget.CompoundButton cb, boolean on) { prefs.edit().putBoolean("autoupd", on).apply(); } });
            appSec.addView(au);
            Button upd = button("Sprawdź aktualizację aplikacji", true);
            upd.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { checkUpdate(true); } });
            appSec.addView(upd);
            box.addView(appSec);

            LinearLayout secInfo = card();
            secInfo.addView(cardLabel("Bezpieczeństwo"));
            secInfo.addView(text("Połączenia HTTPS z własnym certyfikatem kiosku są przypinane (SHA-256) wyłącznie dla konkretnego adresu po pierwszym zatwierdzeniu.", MUTED, 13));
            box.addView(secInfo);
        }

        setContentView(scroll(box));
    }

    void connect() {
        final String url = normalize(addr.getText().toString());
        if (url.isEmpty()) { status.setTextColor(BAD); status.setText("Podaj adres kiosku."); return; }
        final JSONObject k = new JSONObject();
        try {
            k.put("url", url);
            String u = user.getText().toString().trim();
            k.put("user", u.isEmpty() ? "kiosk" : u);
            k.put("token", token.getText().toString().trim());
        } catch (Exception ignored) { }
        if (goBtn != null) { goBtn.setEnabled(false); goBtn.setText("Łączę…"); }
        status.setTextColor(MUTED);
        status.setText("Łączę z " + url + " …");
        io.execute(new Runnable() { public void run() {
            String err = null;
            try {
                JSONObject ping = http(k, "api/ping", null, 5000);
                if (!ping.optBoolean("kecaj")) throw new Exception("pod tym adresem nie ma kiosku kecaj");
                k.put("name", ping.optString("name", ping.optString("hostname", "Kiosk")));
                JSONObject me = http(k, "api/me", null, 5000);
                if (me.optInt("_code") != 200) throw new Exception(me.optString("error"));
                k.put("role", me.optString("role"));
            } catch (javax.net.ssl.SSLException e) {
                err = "SSL";
            } catch (SecurityException e) {
                err = "Kiosk odrzucił token lub hasło.";
            } catch (Exception e) {
                err = "Nie udało się połączyć: " + e.getMessage();
            }
            final String fe = err;
            ui.post(new Runnable() { public void run() {
                if (isFinishing() || isDestroyed()) return;
                if (goBtn != null) { goBtn.setEnabled(true); goBtn.setText("Połącz"); }
                if (fe == null) {
                    save(k);
                    toast("Połączono: " + k.optString("name"));
                    openKiosk(k, true);
                } else if (fe.equals("SSL")) {
                    tlsFirstUse(k);
                } else {
                    status.setTextColor(BAD);
                    status.setText(fe);
                }
            } });
        } });
    }

    /** Pierwsze połączenie HTTPS: pobierz certyfikat kiosku, pokaż odcisk, po zgodzie zapamiętaj i połącz. */
    void tlsFirstUse(final JSONObject k) {
        final String host = Uri.parse(k.optString("url")).getHost();
        io.execute(new Runnable() { public void run() {
            String fp = null;
            try {
                final X509Certificate[] got = new X509Certificate[1];
                X509TrustManager tm = new X509TrustManager() {
                    public void checkClientTrusted(X509Certificate[] ch, String a) { }
                    public void checkServerTrusted(X509Certificate[] ch, String a) { got[0] = ch[0]; }
                    public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                };
                SSLContext ctx = SSLContext.getInstance("TLS");
                ctx.init(null, new TrustManager[]{tm}, null);
                HttpsURLConnection c = (HttpsURLConnection) new URL(k.optString("url") + "api/ping").openConnection();
                c.setSSLSocketFactory(ctx.getSocketFactory());
                c.setHostnameVerifier(new javax.net.ssl.HostnameVerifier() { public boolean verify(String hn, javax.net.ssl.SSLSession s) { return true; } });
                c.setConnectTimeout(5000);
                c.setReadTimeout(5000);
                c.getResponseCode();
                c.disconnect();
                if (got[0] != null) fp = hex(MessageDigest.getInstance("SHA-256").digest(got[0].getEncoded()));
            } catch (Exception ignored) { }
            final String f = fp;
            ui.post(new Runnable() { public void run() { trustDialog(host, f, new Runnable() { public void run() { connect(); } }, new Runnable() { public void run() {
                status.setTextColor(BAD);
                status.setText("Certyfikat HTTPS nie został zaakceptowany.");
            } }); } });
        } });
    }

    /** Szuka kiosków w sieci /24 telefonu (port 8088, /api/ping — bez logowania). */
    void scan() {
        final int gen = ++scanGen;
        if (scanPool != null) { scanPool.shutdownNow(); scanPool = null; }
        found.removeAllViews();
        final TextView info = text("Szukam…", MUTED, 14);
        found.addView(info);
        final ExecutorService pool = Executors.newFixedThreadPool(48);
        scanPool = pool;
        io.execute(new Runnable() { public void run() {
            final List<String[]> hits = Collections.synchronizedList(new ArrayList<String[]>());
            List<String> prefixes = new ArrayList<>();
            try {
                for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!ni.isUp() || ni.isLoopback()) continue;
                    for (InetAddress ad : Collections.list(ni.getInetAddresses())) {
                        if (ad instanceof Inet4Address && ad.isSiteLocalAddress()) {
                            String ip = ad.getHostAddress();
                            String p = ip.substring(0, ip.lastIndexOf('.') + 1);
                            if (!prefixes.contains(p)) prefixes.add(p);
                        }
                    }
                }
            } catch (Exception ignored) { }
            for (final String p : prefixes) {
                for (int i = 1; i < 255; i++) {
                    final String ip = p + i;
                    try {
                        pool.execute(new Runnable() { public void run() {
                            HttpURLConnection c = null;
                            InputStream in = null;
                            try {
                                c = (HttpURLConnection) new URL("http://" + ip + ":8088/api/ping").openConnection();
                                c.setConnectTimeout(600);
                                c.setReadTimeout(1500);
                                if (c.getResponseCode() == 200) {
                                    ByteArrayOutputStream buf = new ByteArrayOutputStream();
                                    in = c.getInputStream();
                                    byte[] b = new byte[4096];
                                    int n;
                                    while ((n = in.read(b)) > 0) {
                                        buf.write(b, 0, n);
                                        if (buf.size() > 65536) break;
                                    }
                                    if (buf.size() <= 65536) {
                                        JSONObject j = new JSONObject(buf.toString("UTF-8"));
                                        if (j.optBoolean("kecaj"))
                                            hits.add(new String[]{ip, j.optString("name", j.optString("hostname", ip)), j.optString("version")});
                                    }
                                }
                            } catch (Exception ignored) { }
                            finally {
                                if (in != null) try { in.close(); } catch (Exception ignored) { }
                                if (c != null) c.disconnect();
                            }
                        } });
                    } catch (Exception ignored) { break; }
                }
            }
            pool.shutdown();
            try { pool.awaitTermination(30, TimeUnit.SECONDS); } catch (InterruptedException ignored) { pool.shutdownNow(); }
            ui.post(new Runnable() { public void run() {
                if (gen != scanGen || isFinishing() || isDestroyed()) return;
                found.removeAllViews();
                if (prefixes.isEmpty()) { found.addView(text("Telefon nie jest w sieci Wi-Fi.", BAD, 14)); return; }
                if (hits.isEmpty()) { found.addView(text("Nie znaleziono kiosków w sieci " + prefixes.get(0) + "0/24. Wpisz adres ręcznie.", MUTED, 14)); return; }
                for (final String[] h : hits) {
                    Button b = button(h[1] + " — " + h[0] + (h[2].isEmpty() ? "" : "  (" + h[2] + ")"), false);
                    b.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { addr.setText(h[0]); token.requestFocus(); } });
                    found.addView(b);
                }
            } });
        } });
    }

    // ------------------------------------------------------------------ widoki (bez plików XML)

    int dp(int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics());
    }

    LinearLayout column() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(20), dp(28), dp(20), dp(28));
        l.setBackgroundColor(BG);
        return l;
    }

    ScrollView scroll(View v) {
        ScrollView s = new ScrollView(this);
        s.setFillViewport(true);
        s.setBackgroundColor(BG);
        s.addView(v);
        return s;
    }

    TextView title(String t) {
        TextView v = text(t, INK, 24);
        v.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        v.setPadding(0, dp(8), 0, dp(2));
        return v;
    }

    TextView label(String t) {
        TextView v = text(t.toUpperCase(), MUTED, 12);
        v.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        v.setLetterSpacing(0.08f);
        v.setPadding(0, dp(16), 0, dp(6));
        return v;
    }

    TextView text(String t, int color, int sp) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextColor(color);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        v.setTypeface(Typeface.SANS_SERIF);
        v.setPadding(0, dp(4), 0, dp(4));
        return v;
    }

    LinearLayout card() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setPadding(dp(16), dp(14), dp(16), dp(16));
        l.setBackground(box(CARD, LINE, 14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(14);
        l.setLayoutParams(lp);
        return l;
    }

    TextView cardLabel(String t) {
        TextView v = text(t.toUpperCase(), AMBER, 12);
        v.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        v.setLetterSpacing(0.08f);
        v.setPadding(0, dp(2), 0, dp(8));
        return v;
    }

    GradientDrawable box(int fill, int stroke) {
        return box(fill, stroke, 12);
    }

    GradientDrawable box(int fill, int stroke, int radiusDp) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(fill);
        g.setStroke(dp(1), stroke);
        g.setCornerRadius(dp(radiusDp));
        return g;
    }

    Button button(String t, boolean primary) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTypeface(Typeface.SANS_SERIF, Typeface.BOLD);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        b.setTextColor(primary ? AMBER : INK);
        b.setBackground(box(primary ? AMBERBG : FIELD, primary ? 0xFF8C6310 : LINE, 12));
        b.setMinHeight(dp(50));
        b.setGravity(Gravity.CENTER_VERTICAL | Gravity.START);
        b.setPadding(dp(16), dp(10), dp(16), dp(10));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        b.setLayoutParams(lp);
        return b;
    }

    EditText field(String hint, int variation) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setHintTextColor(MUTED);
        e.setTextColor(INK);
        e.setTypeface(Typeface.MONOSPACE);
        e.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        e.setSingleLine(true);
        e.setInputType(InputType.TYPE_CLASS_TEXT | variation);
        e.setBackground(box(FIELD, LINE));
        e.setPadding(dp(14), dp(12), dp(14), dp(12));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(8);
        e.setLayoutParams(lp);
        return e;
    }

    void toast(String t) {
        Toast.makeText(this, t, Toast.LENGTH_SHORT).show();
    }
}
