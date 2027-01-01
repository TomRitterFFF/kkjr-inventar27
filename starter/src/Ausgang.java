package de.verleih.starter;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;

/** Der Kiosk ist aus, bis jemand ihn wieder einschaltet oder das Tablet neu startet. Solange zeigt auch die Home-Taste diese Seite */
public class Ausgang extends Activity {
    private final Handler uhr = new Handler(Looper.getMainLooper()), sperranzeige = new Handler(Looper.getMainLooper());
    private Sperre sperre;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        sperre = new Sperre(this);
        Bild s = new Bild(this, "Der Kiosk ist aus.\nIhr kommt jetzt an alles auf dem Tablet.");
        s.knopf("Zurück in den Kiosk", this::zurueck);
        s.knopf("Android-Einstellungen", () -> startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)));
        if (sperre.fest()) s.knopf("Starter entfernen vorbereiten", () -> { sperre.rechtAbgeben(); s.text.setText("Der Starter darf das Tablet nicht mehr fest sperren.\nEntfernen könnt ihr ihn in den Android-Einstellungen unter „Apps“."); });
        setContentView(s);
    }
    @Override protected void onResume() { super.onResume(); oeffnen(20); sperranzeige.removeCallbacksAndMessages(null); wegraeumen(20); }
    @Override protected void onPause() { super.onPause(); uhr.removeCallbacksAndMessages(null); }
    /** Android lässt erst los, wenn diese Seite wirklich vorn ist. Deshalb nachsehen und bis zu sechs Sekunden lang wiederholen */
    private void oeffnen(int mal) { if (mal > 0 && sperre.zu()) { sperre.oeffnen(); uhr.postDelayed(() -> oeffnen(mal - 1), 300); } }
    @Override protected void onDestroy() { super.onDestroy(); sperranzeige.removeCallbacksAndMessages(null); }
    /**
     * Lag beim Sperren noch die Sperranzeige von Android davor, holt Android sie beim Öffnen zurück und legt sie über diese Seite.
     * Ohne Passwort räumt der Starter sie weg. Mit Passwort bleibt sie: Das gibt nur ein Mensch ein
     */
    private void wegraeumen(int mal) {
        if (mal <= 0) return;
        KeyguardManager k = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
        if (k.isKeyguardLocked() && !k.isKeyguardSecure()) { Log.i("verleih.starter", "Sperranzeige von Android weggeräumt"); k.requestDismissKeyguard(this, null); }
        sperranzeige.postDelayed(() -> wegraeumen(mal - 1), 300);
    }
    @Override public void onBackPressed() { zurueck(); }
    private void zurueck() { uhr.removeCallbacksAndMessages(null); sperranzeige.removeCallbacksAndMessages(null); startActivity(new Intent(this, Starter.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)); }
}
