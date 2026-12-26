package de.kkjr.inventar;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;

import org.json.JSONObject;

import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Überwacht den Bluetooth-Handscanner (als Tastatur verbunden, Bluetooth Low Energy) und meldet
 * Verbindung + Akkustand über die ChromeBruecke an die Webseite.
 *
 * - Verbindung: Android-Profil „HID-Host“ (Eingabegeräte), dazu die Systemmeldungen bei Verbinden/Trennen.
 * - Akku: der Standard-Akkudienst des Scanners (Battery Service 0x180F, Wert 0x2A19) – direkt beim Scanner gelesen;
 *   zusätzlich die Akku-Meldung, die Android selbst verschickt.
 * - Läuft als Vordergrunddienst („verbundenes Gerät“), damit Android den Prozess nicht beendet, solange die App läuft.
 */
@SuppressLint("MissingPermission") // gestartet wird nur mit Erlaubnis „Geräte in der Nähe“ (siehe starten())
public class ScannerDienst extends Service {
    private static final String TAG = "KKJR-Scanner";
    private static final String KANAL = "scanner";
    private static final int MELDUNG_ID = 1;
    private static final int PROFIL_HID_HOST = 4; // BluetoothProfile.HID_HOST (in der öffentlichen API nicht benannt)
    private static final String HID_STATUS = "android.bluetooth.input.profile.action.CONNECTION_STATE_CHANGED";
    private static final String AKKU_GEAENDERT = "android.bluetooth.device.action.BATTERY_LEVEL_CHANGED";
    private static final String AKKU_WERT = "android.bluetooth.device.extra.BATTERY_LEVEL";
    private static final UUID AKKU_DIENST = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb");
    private static final UUID AKKU_STAND = UUID.fromString("00002a19-0000-1000-8000-00805f9b34fb");
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final long PRUEF_ABSTAND = 10 * 60 * 1000L; // alle 10 Minuten Akku neu lesen

    private static ScannerDienst laufend;

    private final Handler haupt = new Handler(Looper.getMainLooper());
    private BluetoothAdapter adapter;
    private BluetoothProfile hid;
    private BluetoothDevice scanner;
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic akkuWert;
    private boolean verbunden;
    private Integer akku;
    private long akkuZeit;
    private String letzterText;

    static boolean hatErlaubnis(Context c) {
        return Build.VERSION.SDK_INT < 31
                || c.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
    }

    /** Startet die Überwachung (nur mit Erlaubnis, sonst meldet die Seite „keine Erlaubnis“). */
    static void starten(Context c) {
        if (!hatErlaubnis(c)) {
            ChromeBruecke.get(c).nachricht("{\"typ\":\"scanner\",\"erlaubnis\":false}");
            return;
        }
        try {
            Intent i = new Intent(c, ScannerDienst.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) {
            Log.w(TAG, "Dienst ließ sich nicht starten", e);
        }
    }

    /** Aktuellen Stand erneut an die Seite schicken (z. B. wenn die Seite danach fragt). */
    static void statusMelden() {
        if (laufend != null) laufend.pruefen();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        laufend = this;
        vordergrund("Scanner wird gesucht …");
        BluetoothManager bm = (BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
        adapter = bm != null ? bm.getAdapter() : null;
        if (adapter != null) {
            try {
                adapter.getProfileProxy(this, new BluetoothProfile.ServiceListener() {
                    @Override public void onServiceConnected(int profil, BluetoothProfile proxy) { hid = proxy; pruefen(); }
                    @Override public void onServiceDisconnected(int profil) { hid = null; }
                }, PROFIL_HID_HOST);
            } catch (Exception e) {
                Log.w(TAG, "HID-Profil nicht verfügbar", e);
            }
        }
        IntentFilter f = new IntentFilter();
        f.addAction(BluetoothDevice.ACTION_ACL_CONNECTED);
        f.addAction(BluetoothDevice.ACTION_ACL_DISCONNECTED);
        f.addAction(BluetoothAdapter.ACTION_STATE_CHANGED);
        f.addAction(HID_STATUS);
        f.addAction(AKKU_GEAENDERT);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(empfaenger, f, Context.RECEIVER_EXPORTED);
        else registerReceiver(empfaenger, f);
        haupt.postDelayed(regelmaessig, PRUEF_ABSTAND);
        pruefen();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        pruefen();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        laufend = null;
        haupt.removeCallbacks(regelmaessig);
        try { unregisterReceiver(empfaenger); } catch (Exception ignored) { }
        gattSchliessen();
        if (adapter != null && hid != null) adapter.closeProfileProxy(PROFIL_HID_HOST, hid);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    private final Runnable regelmaessig = new Runnable() {
        @Override public void run() {
            if (gatt != null && akkuWert != null) {
                try { gatt.readCharacteristic(akkuWert); } catch (Exception ignored) { }
            }
            pruefen();
            haupt.postDelayed(this, PRUEF_ABSTAND);
        }
    };

    private final BroadcastReceiver empfaenger = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            String a = i.getAction();
            BluetoothDevice d = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE);
            if (AKKU_GEAENDERT.equals(a) && d != null && istScanner(d)) {
                int w = i.getIntExtra(AKKU_WERT, -1);
                if (w >= 0 && w <= 100) { akku = w; akkuZeit = System.currentTimeMillis(); }
            }
            // kurz warten, bis Android den neuen Zustand übernommen hat
            haupt.postDelayed(ScannerDienst.this::pruefen, 800);
        }
    };

    private boolean istScanner(BluetoothDevice d) {
        return scanner == null || scanner.getAddress().equals(d.getAddress());
    }

    /** Scanner bestimmen, Verbindung feststellen, Akku-Verbindung auf-/abbauen und melden. */
    private void pruefen() {
        if (adapter == null) { melden(); return; }
        SharedPreferences prefs = getSharedPreferences("scanner", MODE_PRIVATE);
        List<BluetoothDevice> verbundeneHid = Collections.emptyList();
        try { if (hid != null) verbundeneHid = hid.getConnectedDevices(); } catch (Exception ignored) { }
        if (!verbundeneHid.isEmpty()) {
            scanner = verbundeneHid.get(0);
            prefs.edit().putString("adresse", scanner.getAddress()).apply();
        } else if (scanner == null) {
            String adr = prefs.getString("adresse", null);
            if (adr != null && BluetoothAdapter.checkBluetoothAddress(adr)) scanner = adapter.getRemoteDevice(adr);
            else {
                Set<BluetoothDevice> gekoppelt = adapter.getBondedDevices();
                if (gekoppelt != null && gekoppelt.size() == 1) scanner = gekoppelt.iterator().next();
            }
        }
        boolean jetzt = adapter.isEnabled() && scanner != null && verbundeneHid.contains(scanner);
        if (jetzt != verbunden) Log.d(TAG, "Scanner " + (jetzt ? "verbunden" : "getrennt"));
        verbunden = jetzt;
        if (verbunden && gatt == null) gattOeffnen();
        if (!verbunden) gattSchliessen();
        melden();
    }

    private void gattOeffnen() {
        try {
            gatt = Build.VERSION.SDK_INT >= 23
                    ? scanner.connectGatt(this, false, gattRueckmeldung, BluetoothDevice.TRANSPORT_LE)
                    : scanner.connectGatt(this, false, gattRueckmeldung);
        } catch (Exception e) {
            Log.w(TAG, "Akku-Verbindung fehlgeschlagen", e);
            gatt = null;
        }
    }

    private void gattSchliessen() {
        akkuWert = null;
        if (gatt != null) {
            try { gatt.close(); } catch (Exception ignored) { }
            gatt = null;
        }
    }

    private final BluetoothGattCallback gattRueckmeldung = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int neu) {
            if (neu == BluetoothProfile.STATE_CONNECTED) g.discoverServices();
            else if (neu == BluetoothProfile.STATE_DISCONNECTED) haupt.post(() -> { if (gatt == g) gattSchliessen(); pruefen(); });
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            BluetoothGattService s = g.getService(AKKU_DIENST);
            BluetoothGattCharacteristic c = s != null ? s.getCharacteristic(AKKU_STAND) : null;
            if (c == null) { Log.d(TAG, "Scanner hat keinen Akkudienst"); return; }
            akkuWert = c;
            g.readCharacteristic(c);
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            if (Build.VERSION.SDK_INT < 33) akkuGelesen(g, c, c.getValue(), status);
        }

        @Override
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] wert, int status) {
            akkuGelesen(g, c, wert, status);
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            if (Build.VERSION.SDK_INT < 33) akkuGeaendert(c.getValue());
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] wert) {
            akkuGeaendert(wert);
        }
    };

    @SuppressWarnings("deprecation")
    private void akkuGelesen(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] wert, int status) {
        if (status == BluetoothGatt.GATT_SUCCESS) akkuGeaendert(wert);
        // danach Benachrichtigungen einschalten, damit Änderungen von selbst kommen
        try {
            g.setCharacteristicNotification(c, true);
            BluetoothGattDescriptor d = c.getDescriptor(CCCD);
            if (d != null) {
                if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                else { d.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE); g.writeDescriptor(d); }
            }
        } catch (Exception ignored) { }
    }

    private void akkuGeaendert(byte[] wert) {
        if (wert == null || wert.length < 1) return;
        int w = wert[0] & 0xff;
        if (w > 100) return;
        haupt.post(() -> { akku = w; akkuZeit = System.currentTimeMillis(); melden(); });
    }

    private void melden() {
        String name = null;
        try { if (scanner != null) name = scanner.getName(); } catch (Exception ignored) { }
        try {
            JSONObject o = new JSONObject();
            o.put("typ", "scanner");
            o.put("erlaubnis", true);
            o.put("bluetooth", adapter != null && adapter.isEnabled());
            o.put("bekannt", scanner != null);
            if (name != null) o.put("name", name);
            o.put("verbunden", verbunden);
            if (akku != null) { o.put("akku", akku); o.put("akkuZeit", akkuZeit); }
            ChromeBruecke.get(this).nachricht(o.toString());
        } catch (Exception e) {
            Log.w(TAG, "Status nicht gemeldet", e);
        }
        String text = scanner == null ? "Kein Scanner gekoppelt"
                : verbunden ? ("Scanner verbunden" + (akku != null ? " · Akku " + akku + " %" : ""))
                : "Scanner getrennt";
        if (!text.equals(letzterText)) { letzterText = text; vordergrund(text); }
    }

    /** Dauer-Benachrichtigung des Vordergrunddienstes (zeigt zugleich den Scanner-Stand). */
    private void vordergrund(String text) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        Notification.Builder b;
        if (Build.VERSION.SDK_INT >= 26) {
            if (nm != null && nm.getNotificationChannel(KANAL) == null) {
                nm.createNotificationChannel(new NotificationChannel(KANAL, "Scanner-Überwachung", NotificationManager.IMPORTANCE_MIN));
            }
            b = new Notification.Builder(this, KANAL);
        } else {
            b = new Notification.Builder(this);
        }
        Notification n = b.setSmallIcon(android.R.drawable.stat_sys_data_bluetooth)
                .setContentTitle("KKJR Inventar")
                .setContentText(text)
                .setOngoing(true)
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(MELDUNG_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            else startForeground(MELDUNG_ID, n);
        } catch (Exception e) {
            Log.w(TAG, "Vordergrund nicht möglich", e);
        }
    }
}
