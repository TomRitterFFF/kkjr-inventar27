package de.verleih.starter;

import android.app.Activity;
import android.app.ActivityManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;

/**
 * Hält das Tablet in der App fest. Zwei Stufen:
 * angepinnt: geht ohne Computer. Android fragt nach jedem Einschalten einmal nach, und die Tasten „Zurück“ und „Übersicht“ zusammen lösen es
 * fest: Hat jemand dem Starter am Computer das Recht gegeben, sperrt er ohne Nachfrage, und nur das Team kommt heraus
 */
final class Sperre {
    private final Activity a;
    private final DevicePolicyManager d;
    private final ComponentName recht;
    Sperre(Activity a) { this.a = a; d = (DevicePolicyManager) a.getSystemService(Context.DEVICE_POLICY_SERVICE); recht = new ComponentName(a, Recht.class); }

    boolean fest() { return d.isDeviceOwnerApp(a.getPackageName()); }
    boolean zu() { return ((ActivityManager) a.getSystemService(Context.ACTIVITY_SERVICE)).getLockTaskModeState() != ActivityManager.LOCK_TASK_MODE_NONE; }

    void schliessen() {
        if (fest()) {
            // In der Sperre öffnet sich nur, was hier steht: Chrome für die App, dazu Nachfragen und Druckfenster von Android
            d.setLockTaskPackages(recht, new String[] { a.getPackageName(), Chrome.PAKET, "com.android.printspooler", "com.android.permissioncontroller", "com.google.android.permissioncontroller" });
            if (Build.VERSION.SDK_INT >= 28) d.setLockTaskFeatures(recht, DevicePolicyManager.LOCK_TASK_FEATURE_GLOBAL_ACTIONS); // ausschalten darf man es noch
            d.setKeyguardDisabled(recht, true);
            IntentFilter heim = new IntentFilter(Intent.ACTION_MAIN); heim.addCategory(Intent.CATEGORY_HOME); heim.addCategory(Intent.CATEGORY_DEFAULT);
            d.clearPackagePersistentPreferredActivities(recht, a.getPackageName());
            d.addPersistentPreferredActivity(recht, heim, new ComponentName(a, Heim.class));
        }
        if (!zu()) a.startLockTask();
    }
    /** Die Liste der erlaubten Apps bleibt stehen. Nähme man sie weg, solange Android noch sperrt, schlösse es alles in der Sperre, auch die Seite „Der Kiosk ist aus“ */
    void oeffnen() { if (zu()) try { a.stopLockTask(); } catch (RuntimeException e) { /* der Ausgang versucht es gleich noch einmal */ } }
    /** Danach lässt sich der Starter wieder entfernen */
    @SuppressWarnings("deprecation") void rechtAbgeben() {
        d.clearPackagePersistentPreferredActivities(recht, a.getPackageName()); d.setKeyguardDisabled(recht, false); d.clearDeviceOwnerApp(a.getPackageName());
    }
}
