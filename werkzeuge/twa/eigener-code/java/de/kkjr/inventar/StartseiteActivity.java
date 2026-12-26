package de.kkjr.inventar;

import android.app.Activity;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.util.Log;

import java.util.List;

/**
 * Startbildschirm (Home) des Tablets: Android ruft diese unsichtbare Aktivität beim Einschalten und bei jeder
 * Home-Taste auf (wenn „KKJR Inventar“ als Startbildschirm-App gewählt ist).
 *  - Läuft die App schon, wird sie nur nach vorn geholt – die Seite wird NICHT neu geladen (eine angefangene
 *    Ausleihe bleibt erhalten).
 *  - Sonst wird sie wie über das App-Symbol gestartet (LauncherActivity).
 * Danach schließt sich diese Aktivität sofort wieder.
 */
public class StartseiteActivity extends Activity {
    private static final String TAG = "KKJR-Startseite";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        weiter();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        weiter();
    }

    private void weiter() {
        if (!laufendeAppNachVorn()) {
            Intent i = new Intent(this, LauncherActivity.class);
            i.setAction(Intent.ACTION_MAIN);
            i.addCategory(Intent.CATEGORY_LAUNCHER);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        }
        finish();
        overridePendingTransition(0, 0);
    }

    /** Aufgabe (Task) der laufenden App suchen – darin liegt das Chrome-Fenster der Seite – und nach vorn holen. */
    private boolean laufendeAppNachVorn() {
        try {
            ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
            List<ActivityManager.AppTask> aufgaben = am.getAppTasks();
            for (ActivityManager.AppTask t : aufgaben) {
                ActivityManager.RecentTaskInfo info = t.getTaskInfo();
                if (info == null || info.taskId == getTaskId()) continue;
                if (info.numActivities > 0 && info.topActivity != null
                        && !info.topActivity.getClassName().equals(StartseiteActivity.class.getName())) {
                    Log.d(TAG, "App läuft schon (" + info.topActivity.flattenToShortString() + ") – nach vorn");
                    t.moveToFront();
                    return true;
                }
            }
        } catch (Exception e) {
            Log.w(TAG, "Laufende App nicht gefunden", e);
        }
        return false;
    }
}
