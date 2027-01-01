/*
 * Steht als Erstes in der Seite und hängt von keiner anderen Datei ab. Kommt das Programm nicht hoch, etwa weil gleich nach dem Einschalten
 * eine Datei hängen bleibt, bliebe der Bildschirm sonst weiß. Der Wächter holt dann die Programmdateien frisch und lädt die Seite neu.
 * Er wartet jedes Mal länger, damit auch langsames Internet reicht. Buchungen und Bestand fasst er nicht an.
 */
(() => {
  const da = () => 'gestartet' in document.documentElement.dataset;
  let lauf = 0; try { lauf = Number(sessionStorage.getItem('startversuch')) || 0; } catch { /* gesperrt: dann ohne längere Pausen */ }
  const reparieren = async () => {
    const lager = (await caches.keys()).filter((k) => k.startsWith('verleih-app-'));
    await Promise.all([...document.querySelectorAll('script[src], link[rel="stylesheet"]')].map(async (e) => {
      const u = e.src || e.href; const r = await fetch(u, { cache: 'reload' }); if (!r.ok) return;
      for (const k of lager) { const c = await caches.open(k); if (await c.match(u)) await c.put(u, r.clone()); }
    }));
  };
  const neu = async () => {
    if (da()) return;
    await Promise.race([reparieren().catch(() => {}), new Promise((ok) => setTimeout(ok, 15000))]);
    if (da()) return;
    try { sessionStorage.setItem('startversuch', String(lauf + 1)); } catch { /* siehe oben */ }
    location.reload();
  };
  const nach = (s) => Math.min(s * 2 ** lauf, 300) * 1000;
  let uhr = setTimeout(neu, nach(30)); let gemeldet = false;
  addEventListener('error', (e) => { if (da() || gemeldet || e.target.tagName === 'IMG') return; gemeldet = true; clearTimeout(uhr); uhr = setTimeout(neu, nach(5)); }, true);
  setTimeout(() => { const app = document.getElementById('app'); if (!da() && app) app.textContent = 'Einen Moment …'; }, 3000);
})();
