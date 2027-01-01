package de.verleih.starter;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Settings;

/** Der Kiosk ist aus, bis jemand ihn wieder einschaltet oder das Tablet neu startet. Solange zeigt auch die Home-Taste diese Seite */
public class Ausgang extends Activity {
    private Sperre sperre;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        sperre = new Sperre(this); sperre.oeffnen();
        Bild s = new Bild(this, "Der Kiosk ist aus.\nIhr kommt jetzt an alles auf dem Tablet.");
        s.knopf("Zurück in den Kiosk", this::zurueck);
        s.knopf("Android-Einstellungen", () -> startActivity(new Intent(Settings.ACTION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)));
        if (sperre.fest()) s.knopf("Starter entfernen vorbereiten", () -> { sperre.rechtAbgeben(); s.text.setText("Der Starter darf das Tablet nicht mehr fest sperren.\nEntfernen könnt ihr ihn in den Android-Einstellungen unter „Apps“."); });
        setContentView(s);
    }
    @Override public void onBackPressed() { zurueck(); }
    private void zurueck() { startActivity(new Intent(this, Starter.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)); }
}
