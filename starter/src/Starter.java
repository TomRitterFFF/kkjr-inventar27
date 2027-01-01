package de.verleih.starter;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.SystemClock;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Startbildschirm des Tablets: Android ruft ihn nach dem Einschalten und bei jeder Home-Taste auf. Er holt die App nach vorn und zeigt selbst nichts.
 * Läuft sie schon, wird sie nicht neu geladen: Eine angefangene Ausleihe bleibt stehen.
 */
public class Starter extends Activity {
    private final Handler uhr = new Handler();
    private long zuletzt;
    private int schnell;
    private TextView text;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setBackgroundColor(Color.parseColor("#131200"));
        text = new TextView(this); text.setTextColor(Color.WHITE); text.setTextSize(22); text.setGravity(Gravity.CENTER); text.setPadding(40, 40, 40, 40); text.setText("Der Verleih startet …");
        Button k = new Button(this); k.setText("Verleih öffnen"); k.setTextSize(22); k.setPadding(60, 30, 60, 30);
        k.setOnClickListener(v -> { schnell = 0; oeffnen(); });
        l.addView(text); l.addView(k, new LinearLayout.LayoutParams(-2, -2));
        setContentView(l);
    }

    /** Auch wenn jemand die App schließt oder sie abstürzt, landet Android wieder hier */
    @Override protected void onResume() { super.onResume(); uhr.removeCallbacksAndMessages(null); uhr.postDelayed(this::vonSelbst, 300); }
    @Override protected void onPause() { super.onPause(); uhr.removeCallbacksAndMessages(null); }

    /** Kommt die App fünfmal kurz nacheinander nicht hoch, wartet der Starter eine halbe Minute, statt zu flackern */
    private void vonSelbst() {
        long jetzt = SystemClock.elapsedRealtime();
        schnell = jetzt - zuletzt < 5000 ? schnell + 1 : 0;
        zuletzt = jetzt;
        if (schnell < 5) { oeffnen(); return; }
        schnell = 0; text.setText("Der Verleih lässt sich gerade nicht öffnen.\nEr versucht es gleich noch einmal.");
        uhr.postDelayed(this::oeffnen, 30000);
    }

    private void oeffnen() {
        String adresse = getString(R.string.adresse);
        Intent i = app(adresse);
        if (i == null) { i = new Intent(Intent.ACTION_VIEW, Uri.parse(adresse)).setPackage("com.android.chrome"); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); }
        try { startActivity(i); overridePendingTransition(0, 0); }
        catch (Exception e) { text.setText("Auf diesem Tablet fehlt Chrome.\nInstalliert es bitte und tippt dann auf „Verleih öffnen“."); }
    }

    /** Die App, wie Chrome sie auf den Startbildschirm gelegt hat. Nur sie läuft ohne Adresszeile */
    private Intent app(String adresse) {
        for (ResolveInfo r : getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)) {
            String paket = r.activityInfo.packageName;
            if (!paket.startsWith("org.chromium.webapk")) continue;
            try {
                Bundle m = getPackageManager().getApplicationInfo(paket, 128 /* GET_META_DATA */).metaData;
                String start = m == null ? null : m.getString("org.chromium.webapk.shell_apk.startUrl");
                if (start != null && start.startsWith(adresse)) return getPackageManager().getLaunchIntentForPackage(paket);
            } catch (Exception e) { /* gerade entfernt */ }
        }
        return null;
    }
}
