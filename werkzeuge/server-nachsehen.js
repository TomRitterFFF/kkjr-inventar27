/* Nach dem Hochladen: Läuft die neue Fassung wirklich, und sind die Daten von außen gesperrt? Aufruf: node werkzeuge/server-nachsehen.js <https://Server> <Fassung> [App-Adresse] */
const [server, fassung, app] = process.argv.slice(2);
const holen = (p, o = {}) => fetch(`${server}/${p}`, { signal: AbortSignal.timeout(15000), redirect: 'manual', ...o });
let stand;
for (let i = 0; i < 10; i++) {
  try { const r = await holen('v1'); const t = await r.text(); try { stand = JSON.parse(t); } catch { stand = { fehler: `Antwort ${r.status}, aber nicht vom Verleih` }; } } catch (e) { stand = { fehler: e.cause?.code ?? e.name }; }
  if (stand.fassung === fassung) break;
  await new Promise((r) => setTimeout(r, 3000));
}
const probleme = [];
if (stand.fassung !== fassung) probleme.push(`Die neue Fassung antwortet nicht: ${stand.fehler ?? stand.fassung}`);
for (const p of ['daten/', 'daten/EINRICHTUNGSCODE.txt', 'daten/.htaccess', `programm/${fassung}/einstellungen.php`, 'aktuell.txt']) {
  const r = await holen(p).catch(() => null);
  if (!r) probleme.push(`${p}: keine Antwort`); else if (r.status < 400) probleme.push(`${p} ist von außen erreichbar (${r.status})! Den Server erst benutzen, wenn das behoben ist.`);
}
if (app) { const r = await holen('v1', { headers: { Origin: app } }).catch(() => null); if (r?.headers.get('access-control-allow-origin') !== app) probleme.push(`Die App unter ${app} darf den Server nicht fragen.`); }
if (probleme.length) { console.error(probleme.join('\n')); process.exit(1); }
console.log(`Server ${fassung} läuft, Daten und Programm sind von außen gesperrt.${stand.bereit ? '' : ' Er muss noch eingerichtet werden (docs/einrichten.md, Schritt 5).'}`);
