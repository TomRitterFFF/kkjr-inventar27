/* Gestaltungsregeln als Prüfung. Läuft im Browser gegen jede Seite, siehe test/gestaltung.test.ts. Verstöße verhindern das Veröffentlichen. */
/** Läuft im Browser; wurzel = die sichtbare Seite. Liefert eine Liste von Verstößen */
export function messen(wurzel, { kiosk = true, breit = true } = {}) {
  const fehler = [];
  const name = (e) => (e.getAttribute('aria-label') || e.textContent || e.getAttribute('class') || e.tagName).trim().slice(0, 40);
  const farbe = (t) => { const z = (t.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number); if (t.startsWith('color(srgb')) for (let i = 0; i < 3; i++) z[i] *= 255; /* gemischte Farben meldet der Browser von 0 bis 1 */ return z.length < 4 ? [...z, 1] : z; };
  const mischen = (o, u) => [0, 1, 2].map((i) => o[i] * o[3] + u[i] * (1 - o[3])).concat(1);
  const grund = (e) => { const s = []; for (let x = e; x; x = x.parentElement) { const f = farbe(getComputedStyle(x).backgroundColor); s.push(f); if (f[3] === 1) break; } return s.reduceRight((u, o) => mischen(o, u), [255, 255, 255, 1]); };
  const hell = (f) => { const [r, g, b] = f.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const kontrast = (a, b) => { const [x, y] = [hell(a), hell(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const rahmen = wurzel.getBoundingClientRect(); const wischt = (e) => !breit && e.closest('.filter') && !e.matches('.filter'); // am Handy rollt diese Zeile zur Seite
  for (const e of wurzel.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const stil = getComputedStyle(e);
    const rollt = e.closest('.liste, .menue, .inhalt') && !e.matches('.liste, .menue, .inhalt');
    if (breit && !rollt && r.bottom > rahmen.bottom + 1) fehler.push(`ragt unten heraus: ${name(e)}`);
    if (e.tagName === 'IMG' && e.closest('.bild') && r.height > e.closest('.bild').getBoundingClientRect().height + 1) fehler.push('Foto ragt über seinen Rahmen');
    if (r.right > rahmen.right + 1 && !wischt(e) && !e.closest('.menue') && !(e.closest('.kabelplan, .farbtafel') && !e.matches('.kabelplan, .farbtafel'))) // ein breiter Plan rollt in seinem eigenen Kasten
       fehler.push(`ragt rechts heraus: ${name(e)}`);
    // Was links aus einem Fenster oder einer Karte ragt, zählt nicht als Überlauf und fiele sonst nicht auf
    const kasten = e.parentElement && e.parentElement.closest('.fenster, .karte, .fuss');
    if (kasten && r.left < kasten.getBoundingClientRect().left - 1) fehler.push(`ragt links heraus: ${name(e)}`);
    if (breit && e.matches('.inhalt, .karte, .fenster, .seite') && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1)) fehler.push(`Inhalt passt nicht: ${e.className}`);
    if (!breit && e.matches('.karte, .inhalt > *') && e.scrollHeight > e.clientHeight + 1 && getComputedStyle(e).overflowY === 'visible') fehler.push(`Inhalt läuft unten heraus: ${name(e)}`); // am Handy rollt die Seite, kein Kasten darf schrumpfen und seinen Inhalt auf den nächsten schieben
    if (e.matches('button') && e.scrollWidth > e.clientWidth + 1) fehler.push(`Text passt nicht in den Knopf: ${name(e)}`);
    if (e.matches('button, input, textarea, select, a')) {
      const min = kiosk ? 48 : 44;
      if (Math.round(r.height) < min) fehler.push(`zu klein zum Antippen (${Math.round(r.height)} px): ${name(e)}`);
      const text = e.getAttribute('aria-label') || e.textContent.trim() || (e.closest('label') && e.closest('label').textContent.trim());
      if (!text) fehler.push(`ohne Namen: ${e.outerHTML.slice(0, 60)}`);
    }
    if (e.matches('input[type="search"]') && r.width < 140) fehler.push(`Suchfeld zu schmal (${Math.round(r.width)} px)`);
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      if (parseFloat(stil.fontSize) < 13.5) fehler.push(`Schrift zu klein (${stil.fontSize}): ${name(e)}`);
      const g = grund(e);
      const k = kontrast(mischen(farbe(stil.color), g), g);
      if (k < 4.5) fehler.push(`Schrift schlecht lesbar (${k.toFixed(1)}:1): ${name(e)}`);
    }
  }
  if (wurzel.querySelectorAll('.haupt').length > 1) fehler.push('mehr als ein Hauptknopf');
  return [...new Set(fehler)];
}

