package de.kkjr.inventar;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.core.content.FileProvider;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * App-Update ohne Kabel: holt die neue App von der eigenen Internet-Adresse und öffnet den Android-Installer.
 *
 * Ablauf: Die Seite öffnet nach dem Antippen den Link „intent://update#Intent;scheme=kkjrupdate;…“ (wie beim Drucken –
 * aus dem Hintergrund dürfte die App das nicht). Beim ersten Mal muss „Apps aus dieser Quelle zulassen“ erlaubt werden.
 * Wer den Link sonst öffnet, kann nichts unterschieben: Adresse und Prüfsumme stehen in version.json der eigenen Seite,
 * und Android installiert ein Update nur mit demselben Signaturschlüssel. Installieren bestätigt immer ein Mensch.
 */
public class UpdateActivity extends Activity {
    private static final String TAG = "KKJR-Update";
    private static final String BASIS = "https://inventar.beispiel.de/";

    private TextView text;
    private ProgressBar balken;
    private Button knopf;
    private boolean wartetAufErlaubnis;
    private volatile boolean abgebrochen;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setFinishOnTouchOutside(false);
        setTitle("App aktualisieren");
        int rand = (int) (24 * getResources().getDisplayMetrics().density);
        LinearLayout inhalt = new LinearLayout(this);
        inhalt.setOrientation(LinearLayout.VERTICAL);
        inhalt.setPadding(rand, rand, rand, rand);
        text = new TextView(this);
        text.setTextSize(18);
        inhalt.addView(text);
        balken = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        balken.setMax(100);
        inhalt.addView(balken);
        knopf = new Button(this);
        knopf.setVisibility(View.GONE);
        LinearLayout.LayoutParams lage = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        lage.gravity = Gravity.END;
        lage.topMargin = rand / 2;
        inhalt.addView(knopf, lage);
        setContentView(inhalt);
        weiter();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (wartetAufErlaubnis) weiter(); // zurück aus den Android-Einstellungen
    }

    @Override
    protected void onDestroy() {
        abgebrochen = true;
        super.onDestroy();
    }

    private void weiter() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getPackageManager().canRequestPackageInstalls()) {
            wartetAufErlaubnis = true;
            zeigen("Einmalig nötig: Android muss erlauben, dass diese App Updates installiert. "
                    + "Tippe auf „Erlauben“ und schalte „Aus dieser Quelle zulassen“ ein.", "Erlauben", v -> startActivity(
                    new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName()))));
            return;
        }
        wartetAufErlaubnis = false;
        knopf.setVisibility(View.GONE);
        balken.setVisibility(View.VISIBLE);
        balken.setIndeterminate(true);
        text.setText("Suche nach der neuen Version …");
        new Thread(this::laden, "KKJR-Update").start();
    }

    private void zeigen(String nachricht, String knopfText, View.OnClickListener aktion) {
        balken.setVisibility(View.GONE);
        text.setText(nachricht);
        knopf.setText(knopfText);
        knopf.setOnClickListener(aktion);
        knopf.setVisibility(View.VISIBLE);
    }

    private void fertig(String nachricht) {
        runOnUiThread(() -> zeigen(nachricht, "Schließen", v -> finish()));
    }

    static long eigenerCode(PackageInfo p) {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? p.getLongVersionCode() : p.versionCode;
    }

    private void laden() {
        try {
            JSONObject app = new JSONObject(textHolen(BASIS + "version.json?t=" + System.currentTimeMillis())).optJSONObject("app");
            long installiert = eigenerCode(getPackageManager().getPackageInfo(getPackageName(), 0));
            if (app == null || app.optLong("code") <= installiert) { fertig("Die App ist aktuell."); return; }
            String name = app.getString("datei");
            if (!name.matches("KKJR-Inventar-[0-9.]+\\.apk")) throw new IOException("Unerwarteter Dateiname");
            String version = app.optString("version");
            runOnUiThread(() -> { text.setText("Lade Version " + version + " …"); balken.setIndeterminate(false); balken.setProgress(0); });

            File ordner = new File(getFilesDir(), "update");
            if (!ordner.isDirectory() && !ordner.mkdirs()) throw new IOException("Kein Speicherplatz");
            File datei = new File(ordner, "KKJR-Inventar.apk");
            String summe = dateiHolen(BASIS + "app/" + name, datei);
            if (abgebrochen) return;
            if (!summe.equalsIgnoreCase(app.getString("sha256"))) { datei.delete(); throw new IOException("Prüfsumme stimmt nicht"); }
            PackageInfo neu = getPackageManager().getPackageArchiveInfo(datei.getPath(), 0);
            if (neu == null || !getPackageName().equals(neu.packageName) || eigenerCode(neu) <= installiert) {
                datei.delete();
                throw new IOException("Datei ist kein Update dieser App");
            }
            runOnUiThread(() -> installieren(datei));
        } catch (Exception e) {
            Log.w(TAG, "Update fehlgeschlagen", e);
            if (!abgebrochen) fertig("Das Update hat nicht geklappt: " + e.getMessage() + ". Ist das Tablet online? Später noch einmal versuchen.");
        }
    }

    private void installieren(File datei) {
        if (abgebrochen) return;
        Uri adresse = FileProvider.getUriForFile(this, getString(R.string.providerAuthority), datei);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(adresse, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        startActivity(i);
        finish();
    }

    private static HttpURLConnection oeffnen(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new IOException("Server antwortet " + c.getResponseCode());
        return c;
    }

    private static String textHolen(String url) throws IOException {
        HttpURLConnection c = oeffnen(url);
        try (InputStream ein = c.getInputStream()) {
            ByteArrayOutputStream aus = new ByteArrayOutputStream();
            byte[] puffer = new byte[8192];
            for (int n; (n = ein.read(puffer)) > 0; ) aus.write(puffer, 0, n);
            return aus.toString("UTF-8");
        } finally { c.disconnect(); }
    }

    /** Lädt die Datei und liefert ihre SHA-256-Prüfsumme */
    private String dateiHolen(String url, File ziel) throws Exception {
        HttpURLConnection c = oeffnen(url);
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        long gesamt = c.getContentLength();
        long geladen = 0;
        try (InputStream ein = c.getInputStream(); FileOutputStream aus = new FileOutputStream(ziel)) {
            byte[] puffer = new byte[65536];
            for (int n; (n = ein.read(puffer)) > 0 && !abgebrochen; ) {
                aus.write(puffer, 0, n);
                sha.update(puffer, 0, n);
                geladen += n;
                if (gesamt > 0) { int prozent = (int) (geladen * 100 / gesamt); runOnUiThread(() -> balken.setProgress(prozent)); }
            }
        } finally { c.disconnect(); }
        StringBuilder hex = new StringBuilder();
        for (byte b : sha.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }
}
