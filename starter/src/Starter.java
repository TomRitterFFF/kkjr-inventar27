package de.verleih.starter;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

/**
 * Liegt immer unter der App. Kommt er nach vorn, ist sie zu: nach dem Einschalten, nach einem Absturz oder wenn jemand sie schließt.
 * Dann sperrt er das Tablet und öffnet sie wieder. Läuft sie, rührt er sie nicht an: Eine angefangene Ausleihe bleibt stehen.
 */
public class Starter extends Activity {
    private static final int TAKT = 300, AUF_ANTWORT = 30000, NOCHMAL_FRAGEN = 8000;
    private final Handler uhr = new Handler(Looper.getMainLooper());
    private Sperre sperre;
    private Chrome chrome;
    private Bild bild;
    private long zuletzt, seit, gefragt;
    private int schnell;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        sperre = new Sperre(this); chrome = new Chrome(this);
        bild = new Bild(this, ""); bild.knopf("Verleih öffnen", () -> { schnell = 0; beginnen(); }); setContentView(bild);
    }
    @Override protected void onResume() { super.onResume(); beginnen(); }
    @Override protected void onPause() { super.onPause(); uhr.removeCallbacksAndMessages(null); }
    @Override protected void onDestroy() { super.onDestroy(); chrome.trennen(); }

    private void beginnen() {
        bild.text.setText("Der Verleih startet …"); gefragt = 0; seit = SystemClock.elapsedRealtime();
        uhr.removeCallbacksAndMessages(null); uhr.postDelayed(this::weiter, TAKT);
    }

    /** Erst sperren, dann öffnen. Läuft alle 300 ms, bis beides soweit ist */
    private void weiter() {
        long jetzt = SystemClock.elapsedRealtime();
        // Kurz nach dem Einschalten verschluckt Android die Nachfrage manchmal. Deshalb fragt der Starter wieder, bis gesperrt ist
        if (gefragt == 0 || !sperre.zu() && jetzt - gefragt > NOCHMAL_FRAGEN) { gefragt = jetzt; try { sperre.schliessen(); } catch (RuntimeException e) { /* dann eben ohne Sperre, Hauptsache der Verleih geht */ } }
        if (!sperre.zu() && jetzt - seit < AUF_ANTWORT) { bild.text.setText("Der Verleih startet.\nFragt das Tablet, ob es die App anpinnen soll? Tippt bitte auf „Ok“."); nochmal(TAKT); return; }
        if (!chrome.verbinden()) { bild.text.setText("Auf diesem Tablet fehlt Chrome.\nInstalliert es bitte und tippt dann auf „Verleih öffnen“."); nochmal(30000); return; }
        if (!chrome.bereit) { bild.text.setText(jetzt - seit < AUF_ANTWORT ? "Der Verleih startet …" : "Chrome antwortet nicht.\nSchaltet das Tablet bitte aus und wieder ein."); nochmal(TAKT); return; }
        // Kommt die App fünfmal kurz nacheinander nicht hoch, wartet der Starter eine halbe Minute, statt zu flackern
        schnell = jetzt - zuletzt < 5000 ? schnell + 1 : 0; zuletzt = jetzt;
        if (schnell >= 5) { schnell = 0; bild.text.setText("Der Verleih lässt sich gerade nicht öffnen. Er versucht es gleich noch einmal.\n\nIst das Tablet neu? Dann verlasst den Kiosk, öffnet Chrome einmal\nund tippt dort die Begrüßung weg. Erst danach geht es hier weiter."); nochmal(30000); return; }
        try { chrome.oeffnen(this, getString(R.string.adresse) + "?starter"); /* daran erkennt die App ihn sicher, Chrome nennt ihn nach einem Neustart nicht immer */ } catch (RuntimeException e) { nochmal(5000); }
    }
    private void nochmal(int ms) { uhr.postDelayed(this::weiter, ms); }
}
