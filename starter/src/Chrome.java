package de.verleih.starter;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.ServiceConnection;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.IBinder;
import android.os.Parcel;
import android.os.RemoteException;

/**
 * Öffnet die App in Chrome als Vollbild ohne Adresszeile („Trusted Web Activity“). Chrome verlangt dafür eine angemeldete Sitzung.
 * Die Nummern und Namen stehen in ICustomTabsService.aidl von androidx.browser. Gebraucht werden nur zwei Aufrufe, dafür lohnt der ganze Baustein nicht.
 */
final class Chrome implements ServiceConnection {
    static final String PAKET = "com.android.chrome";
    private static final String DIENST = "android.support.customtabs.ICustomTabsService", ANTWORT = "android.support.customtabs.ICustomTabsCallback";
    private static final int WARMUP = 2, NEW_SESSION = 3; // in der Datei stehen 1 und 2, Android zählt beim Aufruf ab FIRST_CALL_TRANSACTION
    private final Context c;
    private boolean gebunden;
    boolean bereit;

    /** Hierüber meldet Chrome, was gerade passiert. Der Starter braucht nichts davon, muss aber höflich antworten */
    private final Binder sitzung = new Binder() {
        { attachInterface(null, ANTWORT); }
        @Override protected boolean onTransact(int nr, Parcel an, Parcel zurueck, int flags) throws RemoteException {
            if (nr < FIRST_CALL_TRANSACTION || nr > LAST_CALL_TRANSACTION) return super.onTransact(nr, an, zurueck, flags);
            if (zurueck != null) { zurueck.writeNoException(); zurueck.writeInt(0); }
            return true;
        }
    };
    Chrome(Context c) { this.c = c; }

    /** false: Chrome fehlt oder ist abgeschaltet */
    boolean verbinden() {
        if (!gebunden) gebunden = c.bindService(new Intent("android.support.customtabs.action.CustomTabsService").setPackage(PAKET), this, Context.BIND_AUTO_CREATE);
        if (!gebunden) c.unbindService(this);
        return gebunden;
    }
    void trennen() { if (gebunden) c.unbindService(this); gebunden = false; bereit = false; }

    @Override public void onServiceConnected(ComponentName n, IBinder b) {
        try { rufen(b, WARMUP, false); bereit = rufen(b, NEW_SESSION, true); } catch (RemoteException | RuntimeException e) { bereit = false; }
    }
    /** Chrome ist abgestürzt oder wird gerade erneuert. Android verbindet von selbst wieder */
    @Override public void onServiceDisconnected(ComponentName n) { bereit = false; }
    @Override public void onBindingDied(ComponentName n) { trennen(); }

    private boolean rufen(IBinder b, int nr, boolean mitSitzung) throws RemoteException {
        Parcel an = Parcel.obtain(), zurueck = Parcel.obtain();
        try {
            an.writeInterfaceToken(DIENST);
            if (mitSitzung) an.writeStrongBinder(sitzung); else an.writeLong(0);
            b.transact(nr, an, zurueck, 0); zurueck.readException(); return zurueck.readInt() != 0;
        } finally { an.recycle(); zurueck.recycle(); }
    }

    void oeffnen(Activity a, String adresse) {
        Bundle voll = new Bundle(); voll.putInt("androidx.browser.trusted.displaymode.KEY_ID", 1); voll.putBoolean("androidx.browser.trusted.displaymode.KEY_STICKY", true); voll.putInt("androidx.browser.trusted.displaymode.KEY_CUTOUT_MODE", 0);
        Bundle b = new Bundle(); b.putBinder("android.support.customtabs.extra.SESSION", sitzung);
        b.putBoolean("android.support.customtabs.extra.LAUNCH_AS_TRUSTED_WEB_ACTIVITY", true); b.putBundle("androidx.browser.trusted.extra.DISPLAY_MODE", voll);
        a.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(adresse)).setPackage(PAKET).putExtras(b)); // ohne neue Aufgabe: Nur so bleibt die App in der Sperre
        a.overridePendingTransition(0, 0);
    }
}
