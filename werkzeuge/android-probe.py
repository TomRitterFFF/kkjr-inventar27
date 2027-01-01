"""
Geht die Geräteprobe auf einem nachgebildeten Android-Tablet durch, in echtem Chrome, mit echtem Antippen.
Aufruf (Emulator und werkzeuge/android-server.js laufen, adb ist im Pfad, Pillow ist installiert): APP_ADRESSE=http://localhost:5173 python3 werkzeuge/android-probe.py
Getippt wird nur auf Stellen, die Android selbst in seinem Bedienbaum nennt.
"""
import base64, io, os, re, subprocess, sys, time
import xml.etree.ElementTree as ET
from PIL import Image

ADRESSE = os.environ['APP_ADRESSE'].rstrip('/')
ORDNER = 'android-bilder'
CHROME = 'com.android.chrome'
os.makedirs(ORDNER, exist_ok=True)
ergebnis = []

def adb(*a, zeit=60, roh=False):
    r = subprocess.run(['adb', *a], capture_output=True, timeout=zeit)
    return r.stdout if roh else (r.stdout + r.stderr).decode('utf8', 'replace').strip()
sh = lambda t, zeit=60: adb('shell', t, zeit=zeit)

def baum():
    for _ in range(4):
        t = adb('exec-out', 'uiautomator dump /dev/tty', zeit=40, roh=True).decode('utf8', 'replace')
        if '<hierarchy' in t:
            return [dict(n.attrib) for n in ET.fromstring(t[t.index('<?xml'):t.index('</hierarchy>') + 12]).iter('node')]
        time.sleep(1)
    return []
name = lambda n: (n.get('text') or n.get('content-desc') or '').strip()
def finden(muster, warten=20, pflicht=True):
    ende = time.time() + warten
    while True:
        alle = baum()
        if any('Vollbildmodus' in name(n) or 'full screen' in name(n) for n in alle): # fragt Android einmal je App
            ok = next((n for n in alle if re.search('^(Ok|Got it)$', name(n), re.I)), None)
            if ok:
                x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', ok['bounds'])); print('  Android-Hinweis zum Vollbild mit „Ok“ bestätigt', flush=True)
                sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}'); time.sleep(2); continue
        if any('Taskleiste zu sehen' in name(n) or 'see the taskbar' in name(n) for n in alle): # Android 15 erklärt einmal seine Taskleiste und liegt über allem
            print('  Android-Erklärung zur Taskleiste: wische wie gewünscht', flush=True); sh('input swipe 640 798 640 640 900'); time.sleep(3); sh('input tap 60 420'); time.sleep(2); continue
        for n in alle:
            if re.search(muster, name(n)): return n
        if time.time() > ende:
            if pflicht: raise AssertionError(f'nicht gefunden: {muster}. Zu sehen: ' + ' | '.join(filter(None, map(name, baum())))[:700])
            return None
        time.sleep(0.5)
def tippen(muster, warten=20):
    x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', finden(muster, warten)['bounds']))
    sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}'); time.sleep(1)
def bild(n):
    png = adb('exec-out', 'screencap', '-p', roh=True)
    with open(f'{ORDNER}/{n}.png', 'wb') as f: f.write(png)
def schritt(titel, tun):
    try: r = tun() or 'ok'; ok = True
    except Exception as e: r = f'{type(e).__name__}: {e}'; ok = False
    try: bild(f'{len(ergebnis) + 1:02d}-{re.sub(r"[^a-z0-9]+", "-", titel.lower())}')
    except Exception as e: print('Bild fehlt', e)
    ergebnis.append((ok, titel, r)); print(f'{"OK    " if ok else "FEHLER"} {titel}: {r}', flush=True)

def hochfahren(warten=420, menuetaste=True):
    subprocess.run(['adb', 'wait-for-device'], timeout=warten)
    ende = time.time() + warten
    while sh('getprop sys.boot_completed') != '1':
        if time.time() > ende: raise TimeoutError('Android startet nicht')
        time.sleep(2)
    time.sleep(8); sh('wm dismiss-keyguard')
    if menuetaste: sh('input keyevent 82') # nicht, wenn die App schon von selbst vorn ist: Dort öffnet die Taste das Menü von Chrome
def verbindung(): # „adb root“ und jeder Neustart trennen sie
    for t in ('tcp:5173', 'tcp:8787'): adb('reverse', t, t)
def oeffnen(weg=''):
    verbindung()
    for _ in range(4): # kurz nach dem Hochfahren schluckt Android den Start manchmal
        t = sh(f"am start -W -a android.intent.action.VIEW -d '{ADRESSE}/{weg}' {CHROME}", 90); time.sleep(5)
        for _ in range(3):
            n = finden(r'^(Nein, danke|No thanks|Ohne Konto verwenden|Use without an account)$', 1, False)
            if n: tippen('^' + re.escape(name(n)) + '$')
        if CHROME in vorn(): return
        print('  Start wiederholt:', ' '.join(t.split())[:300], '| vorn:', vorn(), '|', sh('logcat -d -b crash | tail -5')[:600], flush=True)
        time.sleep(10)
    raise AssertionError('Chrome kommt nicht nach vorn')
def scannen(code): sh(f"input keyboard text '{code}'"); sh('input keyboard keyevent 66'); time.sleep(1)
tastatur_offen = lambda: 'mInputShown=true' in sh('dumpsys input_method')
vorn = lambda: re.search(r'(?:topResumedActivity|mResumedActivity)=?:? ?ActivityRecord\{\S+ \S+ (\S+)', sh('dumpsys activity activities')).group(1)

def start():
    hochfahren(); adb('root'); time.sleep(3); adb('wait-for-device')
    sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line")
    sh(f'am set-debug-app --persistent {CHROME}')
    sh(f'pm grant {CHROME} android.permission.POST_NOTIFICATIONS')
    sh('settings put system screen_off_timeout 1800000; svc power stayon true')
    return f"Android {sh('getprop ro.build.version.release')}, Chrome {sh(f'dumpsys package {CHROME} | grep -m1 versionName')}, {sh('wm size')}, Sprache {sh('getprop persist.sys.locale')}"
def laden():
    oeffnen(); finden('Dieses Gerät anmelden', 60)
    assert not tastatur_offen(), 'Tastatur geht ungefragt auf'; bild('anmelden')
    tippen('^Geräteprobe$'); finden('Geöffnet als')
    return ' | '.join(filter(None, map(name, baum())))[-420:]
def startbildschirm():
    eintrag = '^(App installieren|Zum Startbildschirm.*|Install app|Add to Home screen)$' # nicht nur „Startbildschirm“: So heißt auch der von Android selbst
    for versuch in range(3):
        if CHROME not in vorn(): # kam in der Nachbildung vor: Chrome ist weg, ohne Absturz
            print('  Chrome war nicht vorn, sondern', vorn(), '| wird wieder geöffnet', flush=True); oeffnen('#/geraeteprobe'); finden('Geöffnet als', 60)
        tippen(r'^(Weitere Optionen|More options|Google Chrome anpassen.*|Customize and control.*|Update verfügbar.*)$')
        n = finden(eintrag, 6, False)
        if not n: sh('input swipe 1100 600 1100 200'); n = finden(eintrag, 20, versuch == 2)
        if n: break
    menue = name(n); tippen(re.escape(menue)); time.sleep(2); bild('startbildschirm-fenster')
    wege = [menue]
    for _ in range(4):
        n = finden(r'^(Installieren|Install|Hinzufügen|Add|Automatisch hinzufügen|Zum Startbildschirm hinzufügen|Add to home screen|Add automatically)$', 6, False)
        if not n: break
        wege.append(name(n)); tippen('^' + re.escape(name(n)) + '$'); time.sleep(3)
    time.sleep(8); return ' → '.join(wege) + ' · Pakete: ' + (sh('pm list packages | grep webapk') or 'keine WebAPK, nur Verknüpfung')
def symbol():
    verbindung()
    sh('input keyevent 3'); time.sleep(3)
    if not finden('^(Inventar|KKJR Inventar|Verleih.*)$', 8, False): sh('input swipe 1000 400 200 400'); time.sleep(2)
    tippen('^(Inventar|KKJR Inventar|Verleih.*)$'); time.sleep(6)
def als_app():
    symbol()
    da = finden('Geräteprobe|Geöffnet als', 30); voll = not finden('Weitere Optionen|More options', 2, False)
    if name(da) == 'Geräteprobe' and not finden('Geöffnet als', 2, False): tippen('^Geräteprobe$')
    finden('Geöffnet als'); t = [name(n) for n in baum()]; i = t.index('Geöffnet als')
    return f"Geöffnet als: {t[i + 1]}, ohne Adresszeile: {voll}, vorn: {vorn()}"
def scanner():
    tippen('^Scanner'); scannen('BOX-0001'); finden('BOX-0001'); scannen('TEIL-0042'); finden('TEIL-0042')
    assert not tastatur_offen(), 'Tastatur geht beim Scannen auf'
    ms = [name(n) for n in baum() if 'Millisekunden' in name(n)]
    tippen('Ja, klappt'); return f'beide Codes richtig, keine Tastatur · {ms}'
def tastatur():
    aus = []
    for wert, was in ((0, 'Scanner angeschlossen, Android-Standard'), (1, 'mit Android-Einstellung „Bildschirmtastatur einblenden“')):
        sh(f'settings put secure show_ime_with_hard_keyboard {wert}'); tippen('^Bildschirmtastatur')
        n = next(n for n in baum() if n.get('class') == 'android.widget.EditText'); x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', n['bounds']))
        sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}'); time.sleep(3); bild(f'tastatur-{wert}')
        aus.append(f"{was}: {'geht auf' if tastatur_offen() else 'bleibt zu'}")
        if tastatur_offen(): sh('input keyevent 4')
        time.sleep(1); tippen('^Scanner')
    tippen('^Bildschirmtastatur'); tippen('^Nein$'); return ' · '.join(aus)
def etiketten():
    tippen('^Etikettendrucker'); tippen('Drucker verbinden'); time.sleep(4); bild('bluetooth')
    t = ' | '.join(filter(None, map(name, baum())))[-500:]
    sh('input keyevent 4'); time.sleep(2); return 'nur das Auswahlfenster, kein Drucker da: ' + t
def papier():
    tippen('^Papierdrucker'); tippen('Testblatt drucken'); time.sleep(8); v = vorn(); bild('druckfenster')
    t = ' | '.join(filter(None, map(name, baum())))[:400]
    assert 'printspooler' in v, f'kein Druckfenster, vorn ist {v}: {t}'
    sh('input keyevent 4'); time.sleep(2); tippen('Ja, klappt'); return f'Druckfenster geht auf: {t}'
def kamera():
    tippen('^Kamera'); tippen('Kamera öffnen')
    for _ in range(3):
        n = finden(r'^(Beim Besuch der Website zulassen|Allow while visiting the site|Zulassen|Allow|Bei Nutzung der App|While using the app)$', 6, False)
        if n: tippen('^' + re.escape(name(n)) + '$')
    time.sleep(4); tippen('Foto machen', 30); finden('Noch ein Foto'); bild('foto'); tippen('Ja, klappt'); return 'Foto gemacht'
def neustart():
    tippen('^Neustart'); tippen('Neustart ausprobieren'); finden('Jetzt neu starten'); time.sleep(6)
    adb('reboot'); time.sleep(15); hochfahren(); verbindung(); time.sleep(20)
    selbst = 'ja' if finden('Willkommen zurück', 5, False) else 'nein'
    if selbst == 'nein':
        symbol()
    finden('Willkommen zurück', 60); bild('willkommen'); tippen('Ganz von selbst' if selbst == 'ja' else 'Ich habe sie angetippt')
    return f'gemerkte Antworten noch da, App startete von selbst: {selbst}'
def dauerlauf():
    if finden('^Eine Woche Dauerlauf', 5, False): tippen('^Eine Woche Dauerlauf')
    tippen('^(Schon jetzt starten|Dauerlauf starten)$'); finden('Alles läuft')
    # Bleibt der Bildschirm von selbst an? Android dürfte ihn hier nach 15 Sekunden ausschalten
    sh('svc power stayon false; settings put system screen_off_timeout 15000'); time.sleep(75)
    wach = 'mWakefulness=Awake' in sh('dumpsys power')
    sh('input keyevent 224; svc power stayon true; settings put system screen_off_timeout 1800000'); sh('wm dismiss-keyguard'); time.sleep(2)
    sh(f'am force-stop {CHROME}'); time.sleep(3); oeffnen(); finden('Was ist passiert', 60); bild('ausfall'); tippen('Nur die App war zu'); finden('von selbst ausgegangen')
    assert wach, 'Der Bildschirm ging im Dauerlauf aus'
    return 'Ausfall erkannt, Bildschirm blieb von selbst an · ' + ' | '.join(filter(None, map(name, baum())))[-330:]

def starter():
    # Verleih-Starter als Startbildschirm: Nach dem Einschalten muss die App ohne Antippen da sein, und die Home-Taste darf nichts neu laden
    r = adb('install', 'starter.apk'); assert 'Success' in r, r
    sh('cmd package set-home-activity de.verleih.starter/.Starter'); verbindung()
    sh('input keyevent 3'); finden('Geräteprobe|Geöffnet als', 60); bild('starter-home')
    if finden('Nur die App war zu', 8, False): tippen('Nur die App war zu') # der Dauerlauf fragt nach
    tippen('^Papierdrucker'); finden('Testblatt drucken'); sh('input keyevent 3'); time.sleep(5)
    bild('starter-home-2'); assert finden('Testblatt drucken', 15, False), 'Die Home-Taste hat die Seite neu geladen'
    adb('reboot'); time.sleep(15); hochfahren(menuetaste=False); verbindung()
    finden('Willkommen zurück|Geräteprobe|Geöffnet als|Dieses Gerät anmelden|Eine Woche Dauerlauf', 90); bild('starter-neustart'); v = vorn()
    assert 'webapk' in v or 'chrome' in v, f'vorn ist {v}'
    voll = not finden('Weitere Optionen|More options', 2, False)
    return f'nach dem Einschalten von selbst da, ohne Adresszeile: {voll}, Home-Taste lädt nicht neu, vorn: {v}'

for titel, f in (('Tablet starten', start), ('App laden', laden), ('Auf den Startbildschirm', startbildschirm), ('Als App öffnen', als_app), ('Scanner', scanner), ('Bildschirmtastatur', tastatur), ('Etikettendrucker', etiketten), ('Papierdrucker', papier), ('Kamera', kamera), ('Neustart', neustart), ('Dauerlauf', dauerlauf), ('Verleih-Starter', starter)):
    schritt(titel, f)
    if titel in ('Tablet starten', 'App laden') and not ergebnis[-1][0]: break
with open(f'{ORDNER}/chrome.txt', 'w') as f: f.write(adb('logcat', '-d', '-s', 'chromium:*', 'AndroidRuntime:E'))
with open(f'{ORDNER}/absturz.txt', 'w') as f: f.write(adb('logcat', '-b', 'crash', '-d'))
print('Abstürze:', sum(1 for _ in open(f'{ORDNER}/absturz.txt')), 'Zeilen')
# Verkleinerte Bilder ins Protokoll, damit sie sich ohne Herunterladen ansehen lassen. Zu sehen ist nur die Testseite
for d in sorted(os.listdir(ORDNER)):
    if d.endswith('.png'):
        j = io.BytesIO(); b = Image.open(f'{ORDNER}/{d}').convert('RGB'); b.thumbnail((960, 960)); b.save(j, 'JPEG', quality=55)
        print(f'BILD {d} {base64.b64encode(j.getvalue()).decode()}')
fehler = [t for ok, t, _ in ergebnis if not ok]
print('\nErgebnis:', 'alles geklappt' if not fehler else 'nicht geklappt: ' + ', '.join(fehler))
sys.exit(bool(fehler))
