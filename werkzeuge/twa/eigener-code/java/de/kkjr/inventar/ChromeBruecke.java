package de.kkjr.inventar;

import android.content.ComponentName;
import android.content.Context;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Brücke zur Webseite in Chrome: hält die Verbindung zu Chrome (Custom-Tabs-Sitzung), mit der die App geöffnet wird,
 * und schickt Nachrichten (z. B. den Scanner-Status als JSON) per postMessage an die Seite.
 *
 * Ablauf (offizieller Weg für Trusted Web Activities), noch bevor die Seite geöffnet wird:
 *   Herkunft prüfen lassen (assetlinks.json: "delegate_permission/common.use_as_origin")
 *   -> Nachrichtenkanal anfordern -> Seite öffnen -> Kanal bereit -> postMessage.
 * Chrome nimmt die Anforderung nur an, solange die App im Vordergrund ist; den Kanal baut Chrome nach jedem
 * Neuladen der Seite (z. B. App-Update) selbst wieder auf (dann kommt erneut onMessageChannelReady).
 *
 * Die Verbindung hängt am Anwendungs-Kontext, nicht an der Start-Aktivität (die beendet sich nach dem Öffnen);
 * der ScannerDienst (Vordergrunddienst) hält den Prozess am Leben.
 */
final class ChromeBruecke {
    private static final String TAG = "KKJR-Bruecke";
    static final Uri HERKUNFT = Uri.parse("https://inventar.beispiel.de");

    interface SitzungBereit { void bereit(CustomTabsSession sitzung); }

    private static ChromeBruecke instanz;

    static synchronized ChromeBruecke get(Context c) {
        if (instanz == null) instanz = new ChromeBruecke(c.getApplicationContext());
        return instanz;
    }

    private final Context ctx;
    private final Handler haupt = new Handler(Looper.getMainLooper());
    private final List<SitzungBereit> wartend = new ArrayList<>();
    private CustomTabsSession sitzung;
    private boolean gebunden;
    private boolean kanalBereit;
    private String letzteNachricht;

    private ChromeBruecke(Context ctx) { this.ctx = ctx; }

    /** Liefert die Sitzung (bindet Chrome beim ersten Mal); null, wenn Chrome nicht erreichbar ist. */
    void sitzungHolen(String anbieter, SitzungBereit rueckruf) {
        if (sitzung != null) { rueckruf.bereit(sitzung); return; }
        wartend.add(rueckruf);
        if (gebunden) return;
        gebunden = CustomTabsClient.bindCustomTabsService(ctx, anbieter, new CustomTabsServiceConnection() {
            @Override
            public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
                client.warmup(0);
                sitzung = client.newSession(rueckmeldung);
                Log.d(TAG, "Sitzung mit " + name.getPackageName() + (sitzung != null ? " bereit" : " fehlgeschlagen"));
                alleBenachrichtigen();
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {
                Log.d(TAG, "Chrome-Verbindung getrennt");
                sitzung = null;
                gebunden = false;
                kanalBereit = false;
            }
        });
        if (!gebunden) alleBenachrichtigen();
    }

    private void alleBenachrichtigen() {
        List<SitzungBereit> kopie = new ArrayList<>(wartend);
        wartend.clear();
        for (SitzungBereit w : kopie) w.bereit(sitzung);
    }

    private Runnable nachPruefung; // wartet auf das Prüfergebnis (Start der App)

    /**
     * Vor dem Öffnen der Seite aufrufen, solange die App noch im Vordergrund ist: Chrome nimmt die Anforderung des
     * Nachrichtenkanals nur von einer sichtbaren App an. Der Kanal wird dann beim Laden der Seite (und nach jedem
     * Neuladen) von Chrome selbst aufgebaut. „danach“ läuft nach der Anforderung – spätestens nach 2 Sekunden.
     */
    void vorbereiten(Runnable danach) {
        if (sitzung == null) { danach.run(); return; }
        nachPruefung = danach;
        boolean ok = sitzung.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, HERKUNFT, null);
        Log.d(TAG, "Herkunft prüfen angefordert: " + ok);
        if (!ok) { pruefungFertig(); return; }
        haupt.postDelayed(this::pruefungFertig, 2000);
    }

    private void pruefungFertig() {
        Runnable r = nachPruefung;
        nachPruefung = null;
        if (r != null) r.run();
    }

    private final CustomTabsCallback rueckmeldung = new CustomTabsCallback() {
        @Override
        public void onNavigationEvent(int ereignis, Bundle extras) {
            // Seite neu geladen (z. B. nach einem Update): Chrome baut den Kanal nicht von selbst wieder auf
            if (ereignis == NAVIGATION_FINISHED) {
                Log.d(TAG, "Seite geladen – Kanal neu anfordern");
                haupt.post(() -> { kanalBereit = false; if (nachPruefung == null) vorbereiten(() -> { }); });
                // Fernverwaltung: neue Seite = neuer Stand; sie startet den Server selbst wieder, wenn das Modul an ist
                if (FernServer.get(ctx).laeuft()) FernServer.get(ctx).stoppen();
            }
        }

        @Override
        public void onRelationshipValidationResult(int relation, Uri herkunft, boolean ok, Bundle extras) {
            Log.d(TAG, "Herkunft " + herkunft + " geprüft: " + ok);
            haupt.post(() -> {
                // Chrome meldet die Prüfung bei jeder Kanal-Anforderung erneut – nur beim Start anfordern (sonst Schleife)
                if (nachPruefung == null) return;
                if (ok && sitzung != null) {
                    boolean angefordert = sitzung.requestPostMessageChannel(HERKUNFT, HERKUNFT, new Bundle());
                    Log.d(TAG, "Nachrichtenkanal angefordert: " + angefordert);
                }
                pruefungFertig();
            });
        }

        @Override
        public void onMessageChannelReady(Bundle extras) {
            Log.d(TAG, "Nachrichtenkanal bereit");
            haupt.post(() -> {
                kanalBereit = true;
                senden(faehigkeiten());
                if (letzteNachricht != null) senden(letzteNachricht);
                else ScannerDienst.statusMelden();
            });
        }

        @Override
        public void onPostMessage(String nachricht, Bundle extras) {
            if (nachricht == null) return;
            if (nachricht.startsWith("{")) { haupt.post(() -> auftrag(nachricht)); return; }
            // Die Seite fragt nach dem aktuellen Stand (z. B. nach dem Laden): Scanner + was die App kann
            if (nachricht.contains("status")) haupt.post(() -> { senden(faehigkeiten()); ScannerDienst.statusMelden(); });
        }
    };

    /** Teilt der Seite mit, was diese App-Version kann (ältere Apps schicken das nicht → Seite weiß Bescheid). */
    private String faehigkeiten() {
        try {
            android.content.pm.PackageInfo p = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            return new JSONObject().put("typ", "app").put("drucken", true).put("fern", true).put("update", true).put("mail", true)
                    .put("version", p.versionName).put("code", UpdateActivity.eigenerCode(p)).toString();
        } catch (Exception e) {
            return "{\"typ\":\"app\",\"drucken\":true,\"fern\":true,\"update\":true}";
        }
    }

    // Druckinhalt kommt in Stücken (eine Nachricht darf nicht beliebig groß sein)
    private String druckNr;
    private StringBuilder druckDaten;

    /** Aufträge der Seite als JSON, z. B. {"typ":"druck","nr":"…","teil":0,"von":3,"titel":"…","daten":"…"} */
    private void auftrag(String json) {
        try {
            JSONObject o = new JSONObject(json);
            String typ = o.optString("typ");
            // Modul Fernverwaltung: Server an/aus bzw. Antwort auf eine weitergeleitete Anfrage
            if ("fern".equals(typ)) {
                if (o.optBoolean("an")) FernServer.get(ctx).starten(); else FernServer.get(ctx).stoppen();
                return;
            }
            if ("fern-antwort".equals(typ)) { FernServer.get(ctx).antwortTeil(o); return; }
            // Modul Mail-Versand: Antworten kommen aus einem anderen Thread
            if (typ.startsWith("mail-")) { MailDienst.get(ctx).auftrag(o, this::fern); return; }
            if (!"druck".equals(typ)) return;
            String nr = o.getString("nr");
            int teil = o.getInt("teil");
            int von = o.getInt("von");
            if (teil == 0 || !nr.equals(druckNr)) { druckNr = nr; druckDaten = new StringBuilder(); }
            druckDaten.append(o.getString("daten"));
            if (teil == von - 1) {
                String html = druckDaten.toString();
                druckNr = null;
                druckDaten = null;
                Log.d(TAG, "Druckauftrag " + nr + ": " + html.length() + " Zeichen");
                DruckActivity.inhaltBereit(html, o.optString("titel")); // die Seite öffnet danach den Link kkjrdruck
            }
        } catch (Exception e) {
            Log.w(TAG, "Auftrag der Seite nicht verstanden", e);
        }
    }

    /** Status an die Seite schicken (wird gemerkt und nach einem Neuladen erneut geschickt). */
    void nachricht(String json) {
        haupt.post(() -> {
            letzteNachricht = json;
            senden(json);
        });
    }

    /** Modul Fernverwaltung: Nachricht an die Seite (wird nicht gemerkt; aus jedem Thread aufrufbar). */
    void fern(String json) {
        haupt.post(() -> senden(json));
    }

    private void senden(String json) {
        if (sitzung == null || !kanalBereit) return;
        int ergebnis = sitzung.postMessage(json, null);
        Log.d(TAG, "an die Seite: " + (json.length() > 200 ? json.substring(0, 200) + "…" : json) + " -> " + ergebnis);
        if (ergebnis != CustomTabsService.RESULT_SUCCESS) {
            Log.d(TAG, "postMessage fehlgeschlagen: " + ergebnis);
            kanalBereit = false;
        }
    }
}
