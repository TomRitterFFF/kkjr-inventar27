package de.verleih.starter;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

/** Der Kiosk ist aus, bis jemand ihn wieder einschaltet oder das Tablet neu startet. Solange zeigt auch die Home-Taste diese Seite */
public class Ausgang extends Activity {
    private final Handler uhr = new Handler(Looper.getMainLooper());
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
    @Override protected void onResume() { super.onResume(); oeffnen(20); }
    @Override protected void onPause() { super.onPause(); uhr.removeCallbacksAndMessages(null); }
    /** Android lässt erst los, wenn diese Seite wirklich vorn ist. Deshalb nachsehen und bis zu sechs Sekunden lang wiederholen */
    private void oeffnen(int mal) { if (mal > 0 && sperre.zu()) { sperre.oeffnen(); uhr.postDelayed(() -> oeffnen(mal - 1), 300); } }
    @Override public void onBackPressed() { zurueck(); }
    private void zurueck() { uhr.removeCallbacksAndMessages(null); startActivity(new Intent(this, Starter.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)); }
}
