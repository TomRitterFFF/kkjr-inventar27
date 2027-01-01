package de.verleih.starter;

import android.app.Activity;
import android.content.Intent;

/** Startbildschirm des Tablets: Android ruft ihn nach dem Einschalten und bei jeder Home-Taste auf. Er holt den Starter nach vorn, mit allem, was darin offen ist */
public class Heim extends Activity {
    @Override protected void onResume() {
        super.onResume();
        startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClass(this, Starter.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        overridePendingTransition(0, 0);
    }
}
