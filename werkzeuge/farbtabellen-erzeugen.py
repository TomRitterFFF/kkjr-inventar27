# -*- coding: utf-8 -*-
"""
Erzeugt farbtabellen.js (Graffiti-Dosen: Montana Cans, Loop Colors, Molotow) aus öffentlichen Produktseiten.

Aufruf (Python 3, nur Standardbibliothek):
    python werkzeuge/farbtabellen-erzeugen.py <arbeitsordner> [molotow]
Mit „molotow“ wird nur Molotow neu erzeugt; Montana und Loop bleiben aus der vorhandenen farbtabellen.js.
Der Arbeitsordner nimmt die heruntergeladenen Seiten auf (wird bei erneutem Aufruf wiederverwendet).

Quellen (öffentliche Produktseiten der Hersteller, Stand siehe Datei):
  - Montana Cans: je Dosenlinie eine Produktseite von montana-cans.com – jede Farbvariante steht dort mit
    Code + Name (data-color-title), Farbwert (data-hex / background-color), Strichcode (data-ean) und Artikelnummer.
    Fehlt die EAN oder ist sie im Shop für mehrere Farben gleich, gilt "4048500" + Artikelnummer, sofern die
    Prüfziffer stimmt (bei allen 251 Dosen mit angegebener EAN ist sie genau so aufgebaut).
  - Loop Colors: Produktseiten von loopcolors.com – Farbkacheln mit Code, Name, Farbwert, Deckkraft, UV.
    Strichcode: "802102500" + dreistellige LP-Nummer + Prüfziffer (an 100 von 101 Händler-Einträgen geprüft);
    "802102508…" vermutlich LOOP MAXI 600 ml. Die App rechnet das selbst aus – hier stehen nur die Farben.
  - Molotow: molotow.com und shop.molotow.com sperren automatische Abrufe (robots.txt, Bot-Prüfung) – deshalb Händlerseiten:
    Farbwerte und Namen von molotow.co.uk (Farbfelder der Produktseiten), Strichcodes von thebutchershop.au (Shopify-JSON,
    Zuordnung über die Farbnummer). Dort nicht geführte Farben (meist ausgelaufen) haben keinen Strichcode.
    I LOVE GRAFFITI Subway Series: 24 Farben ohne Farbnummer; 16 Farbwerte von molotow.co.uk, 8 von molotow.com.pl (Farbfelder).
    Strichcodes je Farbe sind nirgends veröffentlicht – die App erkennt dort nur die Marke.
Farbwerte sind Herstellerangaben am Bildschirm, keine exakten Lackfarben (Montana: „zur Orientierung“).
"""
import collections
import html
import json
import os
import re
import sys
import time
import urllib.request

UA = {'User-Agent': 'Mozilla/5.0 (KKJR Inventar Farbtabelle)'}


def holen(url, ziel):
    if os.path.exists(ziel) and os.path.getsize(ziel) > 5000:
        return open(ziel, encoding='utf-8', errors='replace').read()
    daten = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40).read()
    open(ziel, 'wb').write(daten)
    time.sleep(1.5)  # Server schonen
    return daten.decode('utf-8', 'replace')


def ean_ok(e):
    if not re.fullmatch(r'\d{13}', e or ''):
        return False
    s = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(e[:12]))
    return (10 - s % 10) % 10 == int(e[12])


CODE = re.compile(r'^((?:BLK|BLU|SHOCK|CLASSIC|CH|IN|M|METALLIC|Stencil)\s(?:TR\s|F)?\d{3,4}|BLU\sF\d{4}|[A-Z]{1,5}\d{3,4}|EMGOLD|EMSILVER|EMCOP|\d{4}(?=\s\d+%))\s+(.+)$')


def montana(arbeit):
    os.makedirs(os.path.join(arbeit, 'montana'), exist_ok=True)
    sm = holen('https://www.montana-cans.com/sitemap.xml', os.path.join(arbeit, 'montana', 'sitemap.xml'))
    teil = re.search(r'<loc>([^<]+\.xml\.gz)</loc>', sm).group(1)
    gz = os.path.join(arbeit, 'montana', 'sm.xml.gz')
    if not os.path.exists(gz):
        open(gz, 'wb').write(urllib.request.urlopen(urllib.request.Request(teil, headers=UA), timeout=40).read())
    import gzip
    urls = re.findall(r'<loc>([^<]+)</loc>', gzip.open(gz).read().decode('utf-8'))
    linien = collections.OrderedDict()
    for u in urls:
        m = re.search(r'/(?:en/|de/)?(Montana-[^/]+)/(\d+)$', u)
        if m and re.search(r'\d+ml', m.group(1), re.I) and not re.search(r'ACRYLIC|Empty|Marker|Crusher|ACETONE', m.group(1), re.I):
            linien.setdefault(m.group(1), u)
    roh = []
    for name, u in linien.items():
        s = holen(u, os.path.join(arbeit, 'montana', name + '.html'))
        for m in re.finditer(r'<label\b[^>]*class="color--option--label[^"]*"[^>]*>', s):
            tag = m.group(0)
            a = lambda k: html.unescape((re.search(k + r'="([^"]*)"', tag) or [None, ''])[1]).strip()
            farbe = a('data-hex') or (re.search(r'background-color:\s*(#[0-9a-fA-F]{6})', tag) or [None, ''])[1]
            roh.append({'ean': a('data-ean'), 'nr': a('data-ordernumber'), 'linie': re.sub(r'\s+', ' ', a('data-title')),
                        'titel': a('data-color-title').replace('´', '’'), 'hex': farbe.lower() if re.fullmatch(r'#[0-9a-fA-F]{6}', farbe or '') else '',
                        'deck': a('data-coverage')})
    doppelt = {e for e, n in collections.Counter(r['ean'] for r in roh).items() if n > 1}
    aus = collections.OrderedDict()
    for r in roh:
        e = r['ean'] if ean_ok(r['ean']) and r['ean'] not in doppelt else ''
        if not e and re.fullmatch(r'\d{6}', r['nr']) and ean_ok('4048500' + r['nr']):
            e = '4048500' + r['nr']
        m = CODE.match(r['titel'])
        code, name = (m.group(1), m.group(2)) if m else ('', r['titel'])
        schluessel = e or (r['linie'] + '|' + r['titel'])
        aus[schluessel] = (e, r['linie'], code, name, r['hex'], r['deck'])
    return list(aus.values())


def loop(arbeit):
    os.makedirs(os.path.join(arbeit, 'loop'), exist_ok=True)
    sm = holen('https://loopcolors.com/wp-sitemap-posts-product-1.xml', os.path.join(arbeit, 'loop', 'produkte.xml'))
    urls = [u for u in re.findall(r'<loc>([^<]+)</loc>', sm)
            if re.search(r'ml|hydro|neon|metal|maxi|asphalt|varnish|eraser|cleaner|primer', u, re.I)
            and not re.search(r'cap|display|fat|skinny|needle|booster|limited', u, re.I)]
    aus = collections.OrderedDict()
    for u in urls:
        name = u.rstrip('/').split('/')[-1]
        s = holen(u, os.path.join(arbeit, 'loop', name + '.html'))
        t = re.search(r'<h1[^>]*>(.*?)</h1>', s, re.S)
        linie = re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', '', t.group(1)))).strip() if t else name
        for m in re.finditer(r'<div class="color-item"(.*?)>', s, re.S):
            a = lambda k: html.unescape((re.search(r'data-' + k + r'="([^"]*)"', m.group(1)) or [None, ''])[1]).strip()
            code = a('code')
            if code and (linie, code) not in aus:
                h = a('hex').lower()
                aus[(linie, code)] = (linie, code, a('name').title(), h if re.fullmatch(r'#[0-9a-f]{6}', h) else '', a('opacity'), a('uv'))
    return list(aus.values())


ILG_LINIE = 'I LOVE GRAFFITI Subway Series 400ml'
# Farben, die molotow.co.uk nicht führt: Farbfelder von molotow.com.pl (https://molotow.com.pl/421-1840-ilg-400ml, Stand 06.11.2026)
ILG_WEITERE = [('Glasgow Orange', '#eb7206'), ('Helsinki Red', '#d83533'), ('Metro Purple', '#471e35'), ('Shenzhen Violet', '#dd6b9c'),
               ('Kyiv Blue', '#0089c1'), ('Madrid Blue', '#0f5196'), ('Osaka Green', '#008e3d'), ('Yerevan Green', '#b8d049')]


def farbfelder(arbeit, url, datei):
    """Produktseite von molotow.co.uk → [(Name, #rrggbb)] aus den Farbfeldern"""
    ziel = os.path.join(arbeit, 'molotow', datei)
    s = holen(url, ziel)
    aus = []
    for zeile in s.split('<!-- Main Product Row -->')[1:]:
        n = re.search(r'product-name">\s*<span class="[^"]*">\s*([^<]+?)\s*<', zeile)
        h = re.search(r'swatch" style="background-color:#([0-9a-fA-F]{3,6});', zeile)
        if not n:
            continue
        x = h.group(1).lower() if h else ''
        aus.append((re.sub(r'\s+', ' ', html.unescape(n.group(1))), '#' + (''.join(c * 2 for c in x) if len(x) == 3 else x) if x else ''))
    return aus


def varianten(arbeit, url, datei):
    """Shopify-JSON → {Farbnummer: (Strichcode, Name)}"""
    s = holen(url, os.path.join(arbeit, 'molotow', datei))
    aus = collections.OrderedDict()
    for v in json.loads(s)['product']['variants']:
        m = re.match(r'(\d{3}(?:-\d)?)\s+(.+)$', v['title'])
        if m:
            aus[m.group(1)] = (v['barcode'] if ean_ok(v.get('barcode')) else '', m.group(2).strip())
    return aus


def molotow(arbeit):
    os.makedirs(os.path.join(arbeit, 'molotow'), exist_ok=True)
    uk = 'https://www.molotow.co.uk/spray-paint-c128/spray-paint-cans-c76/'
    premium = varianten(arbeit, 'https://thebutchershop.au/products/molotowtm-premium.json', 'premium.json')
    transparent = varianten(arbeit, 'https://thebutchershop.au/products/molotowtm-premium-transparent.json', 'transparent.json')
    aus = []
    gesehen = set()
    for titel, hexwert in farbfelder(arbeit, uk + 'molotow-belton-premium-spray-paint-400ml-p92', 'premium.html'):
        m = re.match(r'(\d{3}(?:-\d)?)\s*-\s*(.+)$', titel)
        if not m:
            continue
        code, name = m.groups()
        ean, name2 = premium.get(code, ('', ''))
        gesehen.add(code)
        aus.append([ean, 'Molotow Premium 400ml', code, name2 if '(' in name2 else name, hexwert, ''])
    aus += [[ean, 'Molotow Premium 400ml', code, name, '', ''] for code, (ean, name) in premium.items() if code not in gesehen]
    aus += [[ean, 'Molotow Premium Transparent 400ml', code, name, '', 'transparent'] for code, (ean, name) in transparent.items()]
    ilg = farbfelder(arbeit, uk + 'i-love-graffiti-spray-paint-subway-series-p6350', 'ilg.html')
    aus += [['', ILG_LINIE, '', name, hexwert, ''] for name, hexwert in ilg]
    aus += [['', ILG_LINIE, '', name, hexwert, ''] for name, hexwert in ILG_WEITERE if name not in {n for n, _ in ilg}]
    return aus


def main():
    arbeit = sys.argv[1]
    ziel = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'farbtabellen.js')
    if sys.argv[2:] == ['molotow']:
        alt = json.loads(re.search(r'window\.KKJR_FARBEN = (.*);\s*$', open(ziel, encoding='utf-8').read(), re.S).group(1))
        m, l = alt['montana'], alt['loop']
    else:
        m, l = montana(arbeit), loop(arbeit)
    mo = molotow(arbeit)
    kopf = ('/* Farbtabellen für Graffiti-Dosen (Montana Cans, Loop Colors, Molotow) – erzeugt von werkzeuge/farbtabellen-erzeugen.py\n'
            ' * am %s aus öffentlichen Produktseiten (Molotow: Händlerseiten). Farbwerte sind Bildschirm-Angaben\n'
            ' * (zur Orientierung, keine exakte Lackfarbe). Nicht von Hand ändern – Skript neu laufen lassen.\n'
            ' * montana: [EAN | "", Linie, Code, Name, Farbe #rrggbb | "", Deckkraft]\n'
            ' * loop:    [Linie, Code, Name, Farbe #rrggbb | "", Deckkraft 1–4, UV 1–4]\n'
            ' * molotow: [EAN | "", Linie, Code | "", Name, Farbe #rrggbb | "", Deckkraft] */\n') % time.strftime('%d.%m.%Y')
    daten = {'stand': time.strftime('%Y-%m-%d'), 'montana': m, 'loop': l, 'molotow': mo}
    open(ziel, 'w', encoding='utf-8').write(kopf + 'window.KKJR_FARBEN = ' + json.dumps(daten, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print('Montana:', len(m), 'Farben,', sum(1 for x in m if x[0]), 'mit Strichcode;', 'Loop:', len(l), 'Farben;', os.path.getsize(ziel) // 1024, 'KB ->', ziel)
    print('Montana-Linien:', collections.Counter(x[1] for x in m).most_common())
    print('Loop-Linien:', collections.Counter(x[0] for x in l).most_common())
    print('Molotow:', len(mo), 'Farben,', sum(1 for x in mo if x[0]), 'mit Strichcode,', sum(1 for x in mo if x[4]), 'mit Farbwert;', collections.Counter(x[1] for x in mo).most_common())


if __name__ == '__main__':
    main()
