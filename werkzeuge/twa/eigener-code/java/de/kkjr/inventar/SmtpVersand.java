package de.kkjr.inventar;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;

import javax.net.ssl.SSLParameters;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.SSLSocketFactory;

/**
 * Schickt eine Mail über ein Postfach (SMTP). Nur verschlüsselt: Port 465 von Anfang an, sonst STARTTLS – bietet der Server
 * das nicht an, wird abgebrochen, bevor das Passwort übertragen wird. Das Zertifikat muss zum Servernamen passen.
 * Kommt ohne Android-Klassen aus, damit es sich am PC gegen einen Testserver prüfen lässt.
 */
final class SmtpVersand {
    static final int ZEITLIMIT_MS = 20000;

    static final class Fehler extends IOException {
        Fehler(String text) { super(text); }
    }

    private BufferedReader ein;
    private OutputStream aus;

    /** text = Klartext, html = optional (dann multipart/alternative) */
    static void senden(String server, int port, String adresse, String passwort, String an, String betreff, String text, String html) throws IOException {
        if (hatZeilenumbruch(an) || hatZeilenumbruch(betreff) || !an.matches("[^\\s@<>,;]+@[^\\s@<>,;]+\\.[^\\s@<>,;]{2,}")) throw new Fehler("Ungültige Empfänger-Adresse");
        new SmtpVersand().ablauf(server, port, adresse, passwort, an, betreff, text, html);
    }

    private static boolean hatZeilenumbruch(String s) { return s.indexOf('\r') >= 0 || s.indexOf('\n') >= 0; }

    private void ablauf(String server, int port, String adresse, String passwort, String an, String betreff, String text, String html) throws IOException {
        SSLSocketFactory tls = (SSLSocketFactory) SSLSocketFactory.getDefault();
        Socket s = new Socket();
        s.connect(new InetSocketAddress(server, port), ZEITLIMIT_MS);
        try {
            if (port == 465) s = verschluesseln(tls, s, server, port);
            s.setSoTimeout(ZEITLIMIT_MS);
            verbinden(s);
            antwort(220);
            String faehig = befehl("EHLO kkjr-inventar", 250);
            if (port != 465) {
                if (!faehig.toUpperCase(Locale.ROOT).contains("STARTTLS")) throw new Fehler("Der Mail-Server bietet keine Verschlüsselung an");
                befehl("STARTTLS", 220);
                s = verschluesseln(tls, s, server, port);
                verbinden(s);
                faehig = befehl("EHLO kkjr-inventar", 250);
            }
            anmelden(faehig, adresse, passwort);
            befehl("MAIL FROM:<" + adresse + ">", 250);
            befehl("RCPT TO:<" + an + ">", 250, 251);
            befehl("DATA", 354);
            zeile(nachricht(adresse, an, betreff, text, html).replace("\r\n.", "\r\n..") + "\r\n.");
            antwort(250);
            zeile("QUIT");
        } finally {
            try { s.close(); } catch (IOException e) { /* egal */ }
        }
    }

    private static Socket verschluesseln(SSLSocketFactory tls, Socket roh, String server, int port) throws IOException {
        SSLSocket s = (SSLSocket) tls.createSocket(roh, server, port, true);
        SSLParameters p = s.getSSLParameters();
        p.setEndpointIdentificationAlgorithm("HTTPS"); // Zertifikat muss auf den Servernamen ausgestellt sein
        s.setSSLParameters(p);
        s.setSoTimeout(ZEITLIMIT_MS);
        s.startHandshake();
        return s;
    }

    private void verbinden(Socket s) throws IOException {
        ein = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8));
        aus = s.getOutputStream();
    }

    private void anmelden(String faehig, String adresse, String passwort) throws IOException {
        String f = faehig.toUpperCase(Locale.ROOT);
        try {
            if (f.matches("(?s).*AUTH[ =][^\\n]*\\bPLAIN\\b.*")) {
                befehl("AUTH PLAIN " + base64(("\0" + adresse + "\0" + passwort).getBytes(StandardCharsets.UTF_8)), 235);
            } else {
                befehl("AUTH LOGIN", 334);
                befehl(base64(adresse.getBytes(StandardCharsets.UTF_8)), 334);
                befehl(base64(passwort.getBytes(StandardCharsets.UTF_8)), 235);
            }
        } catch (Fehler e) {
            throw new Fehler("Anmeldung abgelehnt – Adresse oder Passwort stimmt nicht");
        }
    }

    private void zeile(String t) throws IOException {
        aus.write((t + "\r\n").getBytes(StandardCharsets.UTF_8));
        aus.flush();
    }

    private String befehl(String t, int... erwartet) throws IOException {
        zeile(t);
        return antwort(erwartet);
    }

    /** Liest die ganze (auch mehrzeilige) Antwort; das Passwort steht nie darin, also darf die Meldung weitergegeben werden */
    private String antwort(int... erwartet) throws IOException {
        StringBuilder alles = new StringBuilder();
        String z;
        do {
            z = ein.readLine();
            if (z == null) throw new Fehler("Der Mail-Server hat die Verbindung beendet");
            alles.append(z).append('\n');
        } while (z.length() > 3 && z.charAt(3) == '-');
        int code = z.length() >= 3 && z.substring(0, 3).matches("\\d{3}") ? Integer.parseInt(z.substring(0, 3)) : 0;
        for (int e : erwartet) if (e == code) return alles.toString();
        throw new Fehler("Der Mail-Server meldet: " + z);
    }

    static String nachricht(String von, String an, String betreff, String text, String html) {
        String grenze = "kkjr-" + UUID.randomUUID();
        StringBuilder m = new StringBuilder();
        m.append("From: KKJR Inventar <").append(von).append(">\r\n");
        m.append("To: <").append(an).append(">\r\n");
        m.append("Subject: =?UTF-8?B?").append(base64(betreff.getBytes(StandardCharsets.UTF_8))).append("?=\r\n");
        m.append("Date: ").append(new SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss Z", Locale.ENGLISH).format(new Date())).append("\r\n");
        m.append("Message-ID: <").append(UUID.randomUUID()).append('@').append(von.substring(von.indexOf('@') + 1)).append(">\r\n");
        m.append("MIME-Version: 1.0\r\n");
        if (html == null || html.isEmpty()) return m.append(teil("text/plain", text)).toString();
        m.append("Content-Type: multipart/alternative; boundary=\"").append(grenze).append("\"\r\n\r\n");
        m.append("--").append(grenze).append("\r\n").append(teil("text/plain", text));
        m.append("\r\n--").append(grenze).append("\r\n").append(teil("text/html", html));
        return m.append("\r\n--").append(grenze).append("--").toString();
    }

    private static String teil(String art, String inhalt) {
        String b = base64(inhalt.getBytes(StandardCharsets.UTF_8));
        StringBuilder t = new StringBuilder("Content-Type: " + art + "; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n");
        for (int i = 0; i < b.length(); i += 76) t.append(b, i, Math.min(i + 76, b.length())).append("\r\n");
        return t.toString();
    }

    private static final char[] ZEICHEN = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".toCharArray();

    /** Eigenes Base64: java.util.Base64 gibt es erst ab Android 8, die App läuft ab Android 7 */
    static String base64(byte[] d) {
        StringBuilder s = new StringBuilder((d.length + 2) / 3 * 4);
        for (int i = 0; i < d.length; i += 3) {
            int n = (d[i] & 255) << 16 | (i + 1 < d.length ? (d[i + 1] & 255) << 8 : 0) | (i + 2 < d.length ? d[i + 2] & 255 : 0);
            s.append(ZEICHEN[n >> 18 & 63]).append(ZEICHEN[n >> 12 & 63]);
            s.append(i + 1 < d.length ? ZEICHEN[n >> 6 & 63] : '=').append(i + 2 < d.length ? ZEICHEN[n & 63] : '=');
        }
        return s.toString();
    }
}
