package de.kkjr.inventar;

import android.app.Activity;
import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.util.Log;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/**
 * Drucken für die Webseite: In der App (Chrome Custom Tab / TWA) ist window.print() von Chrome abgeschaltet.
 *
 * Ablauf: Die Seite schickt den fertigen Druckinhalt (HTML) über die ChromeBruecke (geprüfte Herkunft) und öffnet
 * danach selbst den Link „intent://drucken#Intent;scheme=kkjrdruck;…“ – so startet Chrome (im Vordergrund, nach
 * dem Antippen) diese Aktivität. Aus dem Hintergrund dürfte die App das seit Android 10 nicht.
 * Die Aktivität baut den Inhalt in einer WebView auf und öffnet den Android-Druckdialog (Netzwerkdrucker,
 * „Als PDF speichern“). Danach schließt sie sich und die App ist wieder vorn.
 *
 * Wer den Link sonst öffnet, bekommt nichts: gedruckt wird nur, was die eigene Seite über die Brücke geschickt hat.
 */
public class DruckActivity extends Activity {
    private static final String TAG = "KKJR-Druck";
    private static final long WARTEN_MS = 8000; // Inhalt kann kurz nach dem Link ankommen

    private static String inhalt;
    private static String titel;
    private static long inhaltZeit;
    private static Runnable wartend;

    /** Von der ChromeBruecke: Druckinhalt ist vollständig angekommen. */
    static void inhaltBereit(String html, String t) {
        inhalt = html;
        titel = t;
        inhaltZeit = System.currentTimeMillis();
        Runnable w = wartend;
        wartend = null;
        if (w != null) w.run();
    }

    private final Handler haupt = new Handler(Looper.getMainLooper());
    private WebView ansicht;
    private boolean gedruckt;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // nur frischen Inhalt (höchstens 1 Minute alt) nehmen, sonst kurz warten
        if (inhalt != null && System.currentTimeMillis() - inhaltZeit < 60000) { aufbauen(); return; }
        wartend = this::aufbauen;
        haupt.postDelayed(() -> {
            if (wartend == null) return;
            wartend = null;
            Toast.makeText(this, "Druckinhalt kam nicht an – bitte nochmal „Drucken“ tippen.", Toast.LENGTH_LONG).show();
            finish();
        }, WARTEN_MS);
    }

    private void aufbauen() {
        if (isFinishing() || ansicht != null) return;
        final String html = inhalt;
        final String name = titel != null && !titel.isEmpty() ? titel : "KKJR Inventar";
        inhalt = null; // jeder Inhalt wird genau einmal gedruckt
        if (html == null) { finish(); return; }

        ansicht = new WebView(this);
        ansicht.getSettings().setJavaScriptEnabled(false); // reiner Druckinhalt, kein Skript nötig
        ansicht.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                if (gedruckt) return;
                gedruckt = true;
                // kurz warten, bis Bilder (data:-URLs) dekodiert und gezeichnet sind
                v.postDelayed(() -> drucken(name), 400);
            }
        });
        setContentView(ansicht);
        // Basis = Herkunft der App, damit relative Bilder (z. B. Logo) geladen werden
        ansicht.loadDataWithBaseURL(ChromeBruecke.HERKUNFT.toString() + "/", html, "text/html", "utf-8", null);
    }

    private void drucken(String name) {
        try {
            PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
            final PrintDocumentAdapter innen = ansicht.createPrintDocumentAdapter(name);
            // Hülle: nach dem Drucken (oder Abbrechen) diese Aktivität schließen
            PrintDocumentAdapter adapter = new PrintDocumentAdapter() {
                @Override public void onStart() { innen.onStart(); }
                @Override public void onLayout(PrintAttributes alt, PrintAttributes neu, CancellationSignal abbruch,
                                               LayoutResultCallback rueck, Bundle extras) {
                    innen.onLayout(alt, neu, abbruch, rueck, extras);
                }
                @Override public void onWrite(PageRange[] seiten, ParcelFileDescriptor ziel, CancellationSignal abbruch,
                                              WriteResultCallback rueck) {
                    innen.onWrite(seiten, ziel, abbruch, rueck);
                }
                @Override public void onFinish() { innen.onFinish(); finish(); }
            };
            PrintAttributes a4 = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                    .build();
            pm.print(name, adapter, a4);
        } catch (Exception e) {
            Log.w(TAG, "Drucken fehlgeschlagen", e);
            finish();
        }
    }

    @Override
    protected void onDestroy() {
        haupt.removeCallbacksAndMessages(null);
        if (wartend != null) wartend = null;
        if (ansicht != null) { ansicht.destroy(); ansicht = null; }
        super.onDestroy();
    }
}
