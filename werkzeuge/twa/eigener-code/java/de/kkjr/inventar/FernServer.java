package de.kkjr.inventar;

import android.content.Context;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Modul „Fernverwaltung“: kleiner HTTP-Server im WLAN (Port 8080), damit ein Laptop die Verwaltung nutzen kann.
 *
 * Der Server weiß NICHTS über das Inventar: Er reicht jede Anfrage über die ChromeBruecke an die Webseite weiter
 * ({"typ":"fern-anfrage",…}) und gibt deren Antwort ({"typ":"fern-antwort",…}) unverändert zurück. Die Daten und
 * alle Regeln (Kopplung, Erlaubt-Liste) liegen in der Seite (fern.js). So bleibt die App dumm und sicher.
 *
 * Läuft nur, solange die Seite es will ({"typ":"fern","an":true}); bei jedem Neuladen der Seite wird er gestoppt
 * (die Seite startet ihn wieder, wenn das Modul eingeschaltet ist). Nur Geräte aus dem lokalen Netz werden bedient.
 */
final class FernServer {
    private static final String TAG = "KKJR-Fern";
    static final int PORT = 8080;
    private static final int MAX_KOPF = 16 * 1024;
    private static final int MAX_INHALT = 20 * 1024 * 1024;
    private static final int STUECK = 90000;
    private static final long WARTEN_S = 45;

    private static FernServer instanz;

    static synchronized FernServer get(Context c) {
        if (instanz == null) instanz = new FernServer(c.getApplicationContext());
        return instanz;
    }

    private final Context ctx;
    private ServerSocket server;
    private ExecutorService arbeiter;
    private final AtomicInteger naechsteId = new AtomicInteger(1);
    private final ConcurrentHashMap<Integer, Antwort> offen = new ConcurrentHashMap<>();

    private FernServer(Context ctx) { this.ctx = ctx; }

    /** Antwort der Seite (kommt evtl. in Stücken) */
    private static final class Antwort {
        final CountDownLatch fertig = new CountDownLatch(1);
        String[] teile;
        int status = 500;
        String typ = "text/plain; charset=utf-8";
        boolean b64;
    }

    synchronized boolean laeuft() { return server != null && !server.isClosed(); }

    synchronized void starten() {
        if (laeuft()) { statusMelden(null); return; }
        try {
            ServerSocket s = new ServerSocket();
            s.setReuseAddress(true);
            s.bind(new InetSocketAddress(PORT));
            server = s;
            arbeiter = Executors.newFixedThreadPool(12);
            Thread annahme = new Thread(() -> annehmen(s), "KKJR-Fern-Annahme");
            annahme.setDaemon(true);
            annahme.start();
            Log.d(TAG, "Server läuft auf Port " + PORT);
            statusMelden(null);
        } catch (Exception e) {
            Log.w(TAG, "Server startet nicht", e);
            server = null;
            statusMelden(e.getMessage() != null ? e.getMessage() : e.toString());
        }
    }

    synchronized void stoppen() {
        if (server != null) {
            try { server.close(); } catch (IOException e) { /* egal */ }
            server = null;
        }
        if (arbeiter != null) { arbeiter.shutdownNow(); arbeiter = null; }
        for (Antwort a : offen.values()) a.fertig.countDown();
        offen.clear();
        Log.d(TAG, "Server gestoppt");
        statusMelden(null);
    }

    private void annehmen(ServerSocket s) {
        while (!s.isClosed()) {
            try {
                Socket k = s.accept();
                if (!lokal(k.getInetAddress())) { k.close(); continue; } // nur das eigene WLAN
                ExecutorService a = arbeiter;
                if (a == null) { k.close(); continue; }
                a.execute(() -> bedienen(k));
            } catch (Exception e) {
                if (!s.isClosed()) Log.w(TAG, "Annahme", e);
            }
        }
    }

    private static boolean lokal(InetAddress a) {
        return a.isSiteLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress();
    }

    /** eine HTTP-Anfrage lesen, an die Seite weiterreichen, Antwort zurückschreiben */
    private void bedienen(Socket k) {
        try (Socket sock = k) {
            sock.setSoTimeout(30000);
            InputStream in = new BufferedInputStream(sock.getInputStream());
            String kopf = kopfLesen(in);
            if (kopf == null) return;
            String[] zeilen = kopf.split("\r\n");
            String[] erste = zeilen[0].split(" ");
            if (erste.length < 2) { schreiben(sock, 400, "text/plain", "Ungültige Anfrage".getBytes(StandardCharsets.UTF_8)); return; }
            String methode = erste[0].toUpperCase(Locale.ROOT);
            String pfad = erste[1];
            JSONObject h = new JSONObject();
            int laenge = 0;
            for (int i = 1; i < zeilen.length; i++) {
                int p = zeilen[i].indexOf(':');
                if (p <= 0) continue;
                String name = zeilen[i].substring(0, p).trim().toLowerCase(Locale.ROOT);
                String wert = zeilen[i].substring(p + 1).trim();
                if (name.equals("content-length")) laenge = Integer.parseInt(wert);
                if (name.startsWith("x-fern-") || name.equals("content-type")) h.put(name, wert);
            }
            if (laenge < 0 || laenge > MAX_INHALT) { schreiben(sock, 413, "text/plain", "Zu groß".getBytes(StandardCharsets.UTF_8)); return; }
            byte[] inhalt = new byte[laenge];
            int gelesen = 0;
            while (gelesen < laenge) {
                int n = in.read(inhalt, gelesen, laenge - gelesen);
                if (n < 0) break;
                gelesen += n;
            }
            String b = new String(inhalt, 0, gelesen, StandardCharsets.UTF_8);

            int id = naechsteId.getAndIncrement();
            Antwort a = new Antwort();
            offen.put(id, a);
            ChromeBruecke bruecke = ChromeBruecke.get(ctx);
            int von = Math.max(1, (b.length() + STUECK - 1) / STUECK);
            for (int i = 0; i < von; i++) {
                JSONObject o = new JSONObject();
                o.put("typ", "fern-anfrage").put("id", id).put("m", methode).put("p", pfad).put("h", h)
                        .put("teil", i).put("von", von).put("b", b.substring(i * STUECK, Math.min(b.length(), (i + 1) * STUECK)));
                bruecke.fern(o.toString());
            }
            boolean ok = a.fertig.await(WARTEN_S, TimeUnit.SECONDS);
            offen.remove(id);
            if (!ok || a.teile == null) {
                schreiben(sock, 504, "text/plain; charset=utf-8",
                        "Das Tablet antwortet nicht – ist die App „KKJR Inventar“ vorne und das Tablet wach?".getBytes(StandardCharsets.UTF_8));
                return;
            }
            StringBuilder sb = new StringBuilder();
            for (String t : a.teile) if (t != null) sb.append(t);
            byte[] daten = a.b64 ? Base64.decode(sb.toString(), Base64.DEFAULT) : sb.toString().getBytes(StandardCharsets.UTF_8);
            schreiben(sock, a.status, a.typ, daten);
        } catch (Exception e) {
            Log.w(TAG, "Anfrage", e);
        }
    }

    private static String kopfLesen(InputStream in) throws IOException {
        ByteArrayOutputStream puffer = new ByteArrayOutputStream();
        int z, ende = 0;
        while ((z = in.read()) >= 0) {
            puffer.write(z);
            ende = (z == '\r' || z == '\n') ? ende + 1 : 0;
            if (ende == 4) return puffer.toString("UTF-8").trim();
            if (puffer.size() > MAX_KOPF) return null;
        }
        return null;
    }

    private static void schreiben(Socket sock, int status, String typ, byte[] daten) throws IOException {
        String text = status == 200 ? "OK" : status == 204 ? "No Content" : status == 401 ? "Unauthorized" : status == 403 ? "Forbidden"
                : status == 404 ? "Not Found" : status == 409 ? "Conflict" : status == 413 ? "Payload Too Large" : status == 504 ? "Gateway Timeout" : "Error";
        String kopf = "HTTP/1.1 " + status + " " + text + "\r\n"
                + "Content-Type: " + typ + "\r\n"
                + "Content-Length: " + daten.length + "\r\n"
                + "Cache-Control: no-store\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "Referrer-Policy: no-referrer\r\n"
                + "Connection: close\r\n\r\n";
        OutputStream out = sock.getOutputStream();
        out.write(kopf.getBytes(StandardCharsets.UTF_8));
        out.write(daten);
        out.flush();
    }

    /** Stück einer Antwort der Seite: {"typ":"fern-antwort","id":…,"s":200,"t":"…","b64":false,"teil":0,"von":1,"b":"…"} */
    void antwortTeil(JSONObject o) {
        Antwort a = offen.get(o.optInt("id"));
        if (a == null) return;
        int von = Math.max(1, o.optInt("von", 1));
        synchronized (a) {
            if (a.teile == null || a.teile.length != von) a.teile = new String[von];
            a.teile[Math.min(von - 1, Math.max(0, o.optInt("teil")))] = o.optString("b");
            a.status = o.optInt("s", 200);
            a.typ = o.optString("t", a.typ);
            a.b64 = o.optBoolean("b64");
            for (String t : a.teile) if (t == null) return;
        }
        a.fertig.countDown();
    }

    /** Zustand an die Seite: läuft? unter welcher Adresse? */
    void statusMelden(String fehler) {
        try {
            JSONObject o = new JSONObject();
            o.put("typ", "fern-status").put("laeuft", laeuft()).put("ip", wlanAdresse()).put("port", PORT);
            if (fehler != null) o.put("fehler", fehler);
            ChromeBruecke.get(ctx).fern(o.toString());
        } catch (Exception e) {
            Log.w(TAG, "Status", e);
        }
    }

    /** IPv4-Adresse im WLAN (bevorzugt wlan*), z. B. 192.168.178.23 */
    static String wlanAdresse() {
        String ersatz = "";
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback()) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) {
                    if (!(a instanceof Inet4Address) || !a.isSiteLocalAddress()) continue;
                    if (n.getName().startsWith("wlan")) return a.getHostAddress();
                    if (ersatz.isEmpty()) ersatz = a.getHostAddress();
                }
            }
        } catch (Exception e) { /* egal */ }
        return ersatz;
    }
}
