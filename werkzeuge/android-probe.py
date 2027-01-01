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

def baum(alles=False): # alles: auch Fenster, die Android über die App legt
    for _ in range(4):
        t = adb('exec-out', 'uiautomator dump ' + ('--windows ' if alles else '') + '/dev/tty', zeit=40, roh=True).decode('utf8', 'replace')
        ende = '</displays>' if alles else '</hierarchy>'
        if ende in t:
            return [dict(n.attrib) for n in ET.fromstring(t[t.index('<?xml'):t.index(ende) + len(ende)]).iter('node')]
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
def protokoll(): # Was hat Android mit dem Starter gemacht?
    try: print('  | Seite:', im_browser("JSON.stringify({titel: document.title, stand: document.readyState, gestartet: 'gestartet' in document.documentElement.dataset, versuch: sessionStorage.getItem('startversuch'), dienst: !!navigator.serviceWorker?.controller, text: document.body?.innerText.slice(0, 120), dateien: performance.getEntries().filter((e) => e.name.includes('/')).map((e) => [e.name.split('/').pop(), Math.round(e.startTime), Math.round(e.duration), e.transferSize])})"))
    except Exception as e: print('  | Seite nicht lesbar:', e)
    suche = r'verleih|ActivityTaskManager|wm_(create|finish|destroy|on_(resume|stop|destroy)|restart)|[Ll]ock_?[Tt]ask|am_(kill|proc_died|crash|proc_start)|cr_(Custom|Launch|First|Trusted|Intent)|BlockedApp|PowerManagerService|power_|screen_toggled'
    for z in sh('dumpsys power').splitlines(): # schlief der Bildschirm ein, und warum?
        if re.search(r'mWakefulness=|SleepReason|SleepTimeReason|ScreenOffTimeout|mStayOn|mIsPowered|UserActivityTime', z): print('  | Strom:', z.strip()[:200])
    for z in [z for z in adb('logcat', '-d', '-b', 'main,system,events').splitlines() if re.search(suche, z)][-150:]: print('  |', z[:260])
def schritt(titel, tun):
    try: r = tun() or 'ok'; ok = True
    except Exception as e: r = f'{type(e).__name__}: {e}'; ok = False
    try: bild(f'{len(ergebnis) + 1:02d}-{re.sub(r"[^a-z0-9]+", "-", titel.lower())}')
    except Exception as e: print('Bild fehlt', e)
    ergebnis.append((ok, titel, r)); print(f'{"OK    " if ok else "FEHLER"} {titel}: {r}', flush=True)
    if not ok and titel in ('Verleih-Starter', 'Feste Sperre'): protokoll() # gleich hier: Ein Neustart löscht es

def hochfahren(warten=420, menuetaste=True, entsperren=True):
    subprocess.run(['adb', 'wait-for-device'], timeout=warten)
    ende = time.time() + warten
    while sh('getprop sys.boot_completed') != '1':
        if time.time() > ende: raise TimeoutError('Android startet nicht')
        time.sleep(2)
    time.sleep(8)
    if entsperren: sh('wm dismiss-keyguard')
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
    for versuch in range(4):
        if CHROME not in vorn(): # kam in der Nachbildung vor: Chrome ist weg, ohne Absturz
            print('  Chrome war nicht vorn, sondern', vorn(), '| wird wieder geöffnet', flush=True); oeffnen('#/geraeteprobe'); finden('Geöffnet als', 60)
        tippen(r'^(Weitere Optionen|More options|Google Chrome anpassen.*|Customize and control.*|Update verfügbar.*)$')
        n = finden(eintrag, 6, False)
        if not n: sh('input swipe 1100 600 1100 200'); n = finden(eintrag, 20, versuch == 3)
        if n: break
        sh('input keyevent 4'); time.sleep(3); oeffnen('#/geraeteprobe'); finden('Geöffnet als', 60); time.sleep(5) # Chrome hat noch nicht gemerkt, dass sich die App installieren lässt: Menü zu, Seite neu öffnen und noch einmal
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

def im_browser(ausdruck, angetippt=True): # führt etwas in der offenen Seite aus, auf Wunsch wie nach einem Antippen
    import json, urllib.request, websocket
    adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote')
    seiten = [x for x in json.load(urllib.request.urlopen('http://localhost:9222/json', timeout=20)) if x.get('type') == 'page' and x['url'].startswith(ADRESSE)]
    for x in seiten:
        w = websocket.create_connection(x['webSocketDebuggerUrl'], timeout=20, suppress_origin=True)
        def frage(a): w.send(json.dumps({'id': 1, 'method': 'Runtime.evaluate', 'params': {'expression': a, 'userGesture': angetippt}})); return json.loads(w.recv())['result'].get('result', {}).get('value')
        try:
            if frage('document.visibilityState') == 'visible': return frage(ausdruck)
        finally: w.close()
    raise AssertionError(f'keine sichtbare Seite unter {len(seiten)}')
def gesperrt(): return (re.search(r'mLockTaskModeState=(\w+)', sh('dumpsys activity activities')) or ['', '?'])[1]
def warten(was, soll, zeit=40):
    ende = time.time() + zeit
    while (ist := was()) != soll:
        if time.time() > ende: raise AssertionError(f'{ist} statt {soll}, vorn: {vorn()}')
        time.sleep(1)
OFFEN = 'Was ist passiert|Willkommen zurück|Geräteprobe|Geöffnet als|Dieses Gerät anmelden|Eine Woche Dauerlauf'
def app_da(zeit): # Chrome liegt vorn, und die Seite sagt selbst, dass sie sichtbar ist und was darin steht. uiautomator bekommt manchmal nur den leeren Rahmen
    ende = time.time() + zeit; text = ''
    while True:
        try:
            if CHROME in vorn() and re.search(OFFEN, text := im_browser('document.body.innerText', False) or ''): return
        except Exception as e: text = f'{type(e).__name__}: {e}'
        if time.time() > ende: raise AssertionError(f'Die App ist nicht da, vorn: {vorn()}. Zu lesen: {text[:200]}')
        time.sleep(1)
def beruehren(): # Erst eine Berührung schaltet den Schutz vor der Zurück-Taste ein. Kam sie nicht an, ist noch nichts geprüft: melden und noch einmal
    for n in range(3):
        sh('input tap 640 38'); time.sleep(1)
        if im_browser('history.state?.bleib ?? 0', False) == 8: return
        print(f'  Berührung {n + 1} kam nicht in der App an', flush=True); bild(f'beruehrung-{n + 1}'); time.sleep(3)
    raise AssertionError('Nach drei Berührungen fängt die App die Zurück-Taste nicht ab')
def kein_entkommen(): # alles, was am Tablet hinausführen könnte
    assert im_browser("sessionStorage.getItem('starter')", False) == 'ja', 'Die App erkennt den Starter nicht, der Schutz vor der Zurück-Taste fehlt'
    # Nachsehen ohne „angetippt“: Sonst hülfe die Probe dem Schutz vor der Zurück-Taste selbst nach
    print('  Seite davor:', im_browser("JSON.stringify([document.referrer, sessionStorage.getItem('starter'), history.length, 'gestartet' in document.documentElement.dataset, matchMedia('(display-mode: fullscreen)').matches, location.hash])", False), flush=True)
    im_browser("window.spur = []; for (const w of ['pointerup', 'click', 'keydown', 'popstate']) addEventListener(w, (e) => spur.push([w, e.key ?? '', history.state?.bleib ?? 0, navigator.userActivation.isActive]), true)", False)
    beruehren(); vorher = im_browser('performance.timeOrigin', False); spur = im_browser('JSON.stringify([history.length, history.state?.bleib ?? 0, spur])', False) # genau einmal: eine Berührung auf der leeren Leiste, wie bei jeder angefangenen Ausleihe
    for was, befehl in (('Home', 'keyevent 3'), ('Übersicht', 'keyevent 187'), ('Zurück', 'keyevent 4'), ('noch einmal Zurück', 'keyevent 4'), ('ein drittes Mal Zurück', 'keyevent 4'), ('noch einmal Home', 'keyevent 3'), ('Wischen vom oberen Rand', 'swipe 640 2 640 700 300'), ('Wischen vom unteren Rand', 'swipe 640 798 640 200 300'), ('Ziehen zum Aktualisieren', 'swipe 640 150 640 750 600')):
        sh(f'input {befehl}'); time.sleep(3); jetzt = im_browser('performance.timeOrigin', False); assert jetzt == vorher, f'{was}: Die App wurde neu geladen. Davor: {spur}'
        spur = im_browser('JSON.stringify([history.length, history.state?.bleib ?? 0, spur])', False)
    print('  Tasten in der Seite:', spur, flush=True)
    assert CHROME in vorn(), f'herausgekommen: {vorn()}'
    # uiautomator bekommt nach dem Wischen manchmal nur den leeren Rahmen der Seite. Die Seite selbst sagt, ob sie sichtbar ist und was darin steht
    text = im_browser('document.body.innerText', False); assert re.search(OFFEN, text), f'In der App steht etwas anderes: {text[:200]}'
    assert not finden('Weitere Optionen|More options|localhost:5173|Schnelleinstellungen|Quick settings', 1, False), 'Adresszeile oder Einstellungen zu sehen'
def anpinnen():
    # Die Nachfrage von Android steht in einem eigenen Fenster, das die übliche Abfrage nicht zeigt
    finden('Tippt bitte auf', 40); ende = time.time() + 30; ok = None
    while not ok and time.time() < ende: ok = next((n for n in baum(True) if re.search('^(Ok|Verstanden|Got it)$', name(n), re.I)), None) or time.sleep(1)
    bild('starter-nachfrage'); assert ok, 'Android fragt nicht, ob es anpinnen soll'
    x1, y1, x2, y2 = map(int, re.findall(r'-?\d+', ok['bounds'])); sh(f'input tap {(x1 + x2) // 2} {(y1 + y2) // 2}'); warten(gesperrt, 'PINNED')
def starter():
    # Ohne Computer: Der Starter sperrt das Tablet selbst, Android fragt nach jedem Einschalten einmal nach
    r = adb('install', 'starter.apk'); assert 'Success' in r, r
    # Der Nachweis per assetlinks.json geht nur über https, hier wird er Chrome erlassen. Live prüft ihn die Veröffentlichung
    sh(f"echo '_ --disable-fre --no-first-run --disable-digital-asset-link-verification-for-url=\"{ADRESSE}\"' > /data/local/tmp/chrome-command-line"); sh(f'am force-stop {CHROME}')
    sh('cmd package set-home-activity de.verleih.starter/.Heim'); verbindung(); sh('input keyevent 3'); anpinnen(); app_da(60)
    if finden('Nur die App war zu', 8, False): tippen('Nur die App war zu') # der Dauerlauf fragt nach
    bild('starter-angepinnt'); assert im_browser("sessionStorage.getItem('starter')", False) == 'ja', 'Die App erkennt den Starter nicht'
    if not finden('^Papierdrucker', 5, False): tippen('^Geräteprobe$') # lief der Dauerlauf vorher nicht, steht hier die Anmeldung
    tippen('^Papierdrucker'); finden('Testblatt drucken'); kein_entkommen()
    finden('Testblatt drucken'); bild('starter-tasten')
    adb('reboot'); time.sleep(15); hochfahren(menuetaste=False); verbindung(); anpinnen(); app_da(90); bild('starter-neustart')
    return 'Vollbild ohne Adresszeile, angepinnt, keine Taste führt hinaus oder lädt neu, nach dem Einschalten mit einem „Ok“ wieder da'
def sperre():
    # Mit Computer: Recht erteilen, dann sperrt der Starter ohne Nachfrage
    r = sh('dpm set-device-owner de.verleih.starter/.Recht'); assert 'Success' in r, r
    adb('reboot'); time.sleep(15); hochfahren(menuetaste=False, entsperren=False); verbindung(); app_da(120); warten(gesperrt, 'LOCKED'); bild('sperre-neustart') # ohne zu entsperren: An der Wand wischt auch niemand die Sperranzeige weg
    if finden('Nur die App war zu', 8, False): tippen('Nur die App war zu')
    kein_entkommen(); bild('sperre-tasten'); pannen = [] # Manches geht nur ab und zu schief. Wer nur diesen Schritt startet (NUR), bekommt deshalb mehrere Neustarts
    for n in range(5 if os.environ.get('NUR') else 0):
        try:
            print(f'  Neustart {n + 2}', flush=True); adb('reboot'); time.sleep(15); hochfahren(menuetaste=False, entsperren=False); verbindung(); app_da(120); warten(gesperrt, 'LOCKED')
            if finden('Nur die App war zu', 8, False): tippen('Nur die App war zu')
            kein_entkommen()
        except Exception as e: pannen.append(f'Neustart {n + 2}: {e}'[:400]); print('  PANNE', pannen[-1], flush=True); bild(f'panne-{n + 2}'); protokoll()
    for n in range(12 if os.environ.get('NUR') else 0): # ohne Neustart geht es schneller: Chrome beenden, der Starter öffnet die App wieder. Dann einmal tippen und dreimal „Zurück“
        try:
            sh(f'am force-stop {CHROME}'); time.sleep(6); app_da(60); time.sleep(2); im_browser("window.spur = []; for (const w of ['pointerup', 'popstate']) addEventListener(w, () => spur.push([w, history.state?.bleib ?? 0]), true)", False)
            lage = im_browser("JSON.stringify([document.referrer, history.length])", False); beruehren(); vorher = im_browser('performance.timeOrigin', False)
            for z in range(3):
                spur = im_browser('JSON.stringify([history.length, history.state?.bleib ?? 0, spur])', False); sh('input keyevent 4'); time.sleep(1.5)
                assert im_browser('performance.timeOrigin', False) == vorher, f'Zurück {z + 1}: neu geladen. Davor: {lage} {spur}'
            print(f'  Runde {n + 1}:', lage, im_browser('JSON.stringify([history.length, history.state?.bleib ?? 0, spur])', False), flush=True)
        except Exception as e: pannen.append(f'Runde {n + 1}: {e}'[:400]); print('  PANNE', pannen[-1], flush=True)
    assert not pannen, pannen
    sh('input tap 640 38') # wer den Kiosk verlässt, tippt
    im_browser("(() => { const a = document.createElement('a'); a.href = 'intent://ausgang#Intent;scheme=verleih-starter;package=de.verleih.starter;end'; a.click(); })()")
    finden('Der Kiosk ist aus', 20); warten(gesperrt, 'NONE'); bild('sperre-ausgang')
    # Kommt die Sperranzeige von Android zurück, räumt der Starter sie weg. Hier wird sie mit Absicht geholt
    zahl = lambda: sh('logcat -d -s verleih.starter').count('Sperranzeige von Android weg'); vorher = zahl()
    sh('locksettings set-disabled false; input keyevent 3; sleep 1; input keyevent 223; sleep 1; input keyevent 224'); finden('Der Kiosk ist aus', 20); weg = zahl()
    assert weg > vorher, 'Die Sperranzeige kam gar nicht, die Probe prüft hier nichts'
    sh('input keyevent 3'); time.sleep(3); finden('Der Kiosk ist aus'); tippen('Android-Einstellungen'); time.sleep(3); assert 'settings' in vorn(), vorn()
    sh('input keyevent 3'); tippen('Zurück in den Kiosk'); app_da(60); warten(gesperrt, 'LOCKED')
    sh('am start -n de.verleih.starter/.Ausgang'); tippen('Starter entfernen vorbereiten'); finden('nicht mehr fest sperren'); r = adb('uninstall', 'de.verleih.starter'); assert 'Success' in r, r
    return f'Sperranzeige {weg}-mal weggeräumt, ' + 'nach dem Einschalten ohne Antippen gesperrt da, keine Taste führt hinaus, Ausgang aus der App und vom Computer geht, Starter ließ sich wieder entfernen'

for titel, f in (('Tablet starten', start), ('App laden', laden), ('Auf den Startbildschirm', startbildschirm), ('Als App öffnen', als_app), ('Scanner', scanner), ('Bildschirmtastatur', tastatur), ('Etikettendrucker', etiketten), ('Papierdrucker', papier), ('Kamera', kamera), ('Neustart', neustart), ('Dauerlauf', dauerlauf), ('Verleih-Starter', starter), ('Feste Sperre', sperre)):
    if titel not in ('Tablet starten', 'App laden') and not re.search(os.environ.get('NUR') or '', titel): continue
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
