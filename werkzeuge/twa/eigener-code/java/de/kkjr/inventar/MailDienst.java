package de.kkjr.inventar;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Modul Mail-Versand (versand.js): Die Seite kann selbst keine Mails schicken, die App schon.
 * Aufträge kommen über die ChromeBruecke (geprüfte Herkunft):
 *   {"typ":"mail-konto","server":…,"port":…,"adresse":…,"passwort":…} · {"typ":"mail-konto-weg"} · {"typ":"mail-status-frage"}
 *   {"typ":"mail-senden","nr":…,"teil":0,"von":1,"daten":"{an,betreff,text,html}"}
 * Antworten: {"typ":"mail-status","eingerichtet":…,"adresse":…,"server":…} · {"typ":"mail-ergebnis","nr":…,"ok":…,"fehler":…}
 *
 * Das Passwort liegt nur hier: verschlüsselt mit einem Schlüssel aus dem Android-Schlüsselspeicher, der das Gerät nicht
 * verlässt. Die Seite bekommt es nie zurück. Grenze je Stunde und Tag, falls die Seite einmal Unsinn schickt.
 */
final class MailDienst {
    private static final String TAG = "KKJR-Mail";
    private static final String SCHLUESSEL = "kkjr-mail";
    private static final int JE_STUNDE = 30;
    private static final int JE_TAG = 100;
    private static MailDienst instanz;

    static synchronized MailDienst get(Context c) {
        if (instanz == null) instanz = new MailDienst(c.getApplicationContext());
        return instanz;
    }

    interface Antwort { void senden(String json); }

    private final SharedPreferences daten;
    private final ExecutorService arbeiter = Executors.newSingleThreadExecutor();
    private final List<Long> gesendet = new ArrayList<>();
    private String nr;
    private StringBuilder teile;

    private MailDienst(Context c) { daten = c.getSharedPreferences("kkjr-mail", Context.MODE_PRIVATE); }

    void auftrag(JSONObject o, Antwort antwort) throws Exception {
        switch (o.optString("typ")) {
            case "mail-konto":
                kontoSpeichern(o);
                antwort.senden(status());
                break;
            case "mail-konto-weg":
                daten.edit().clear().apply();
                antwort.senden(status());
                break;
            case "mail-status-frage":
                antwort.senden(status());
                break;
            case "mail-senden":
                String n = o.getString("nr");
                int teil = o.getInt("teil");
                if (teil == 0 || !n.equals(nr)) { nr = n; teile = new StringBuilder(); }
                teile.append(o.getString("daten"));
                if (teil == o.getInt("von") - 1) {
                    String inhalt = teile.toString();
                    nr = null;
                    teile = null;
                    arbeiter.execute(() -> versenden(n, inhalt, antwort));
                }
                break;
            default:
        }
    }

    private String status() throws Exception {
        boolean da = daten.contains("passwort");
        JSONObject o = new JSONObject().put("typ", "mail-status").put("eingerichtet", da);
        if (da) o.put("adresse", daten.getString("adresse", "")).put("server", daten.getString("server", "")).put("port", daten.getInt("port", 587));
        return o.toString();
    }

    private void kontoSpeichern(JSONObject o) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, schluessel());
        byte[] geheim = c.doFinal(o.getString("passwort").getBytes(StandardCharsets.UTF_8));
        daten.edit().putString("server", o.getString("server")).putInt("port", o.optInt("port", 587)).putString("adresse", o.getString("adresse"))
                .putString("passwort", Base64.encodeToString(geheim, Base64.NO_WRAP))
                .putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP)).apply();
    }

    private String passwort() throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, schluessel(), new GCMParameterSpec(128, Base64.decode(daten.getString("iv", ""), Base64.NO_WRAP)));
        return new String(c.doFinal(Base64.decode(daten.getString("passwort", ""), Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }

    private static SecretKey schluessel() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(SCHLUESSEL)) return (SecretKey) ks.getKey(SCHLUESSEL, null);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(SCHLUESSEL, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return g.generateKey();
    }

    private boolean grenzeErreicht() {
        long jetzt = System.currentTimeMillis();
        gesendet.removeIf((t) -> jetzt - t > 86400000L);
        long stunde = gesendet.stream().filter((t) -> jetzt - t < 3600000L).count();
        return stunde >= JE_STUNDE || gesendet.size() >= JE_TAG;
    }

    private void versenden(String n, String inhalt, Antwort antwort) {
        JSONObject r = new JSONObject();
        try {
            r.put("typ", "mail-ergebnis").put("nr", n);
            if (!daten.contains("passwort")) throw new SmtpVersand.Fehler("Kein Postfach eingerichtet");
            if (grenzeErreicht()) throw new SmtpVersand.Fehler("Zu viele Mails in kurzer Zeit – später noch einmal");
            JSONObject m = new JSONObject(inhalt);
            SmtpVersand.senden(daten.getString("server", ""), daten.getInt("port", 587), daten.getString("adresse", ""), passwort(),
                    m.getString("an"), m.getString("betreff"), m.getString("text"), m.optString("html"));
            gesendet.add(System.currentTimeMillis());
            r.put("ok", true);
        } catch (Exception e) {
            Log.w(TAG, "Mail nicht verschickt: " + e.getClass().getSimpleName());
            try { r.put("ok", false).put("fehler", e instanceof SmtpVersand.Fehler ? e.getMessage() : "Keine Verbindung zum Mail-Server"); } catch (Exception x) { /* egal */ }
        }
        antwort.senden(r.toString());
    }
}
