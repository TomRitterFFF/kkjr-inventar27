/* Läuft die App im Verleih-Starter (starter/)? Dann hält er das Tablet in ihr fest, und nur das Team kommt heraus */

/** Der Starter hängt „?starter“ an die Adresse. Ältere Starter tun das nicht, dort nennt Chrome beim Öffnen die Android-App, nach einem Neustart aber nicht immer. Gemerkt für diese Sitzung, falls die Seite neu lädt */
export function imStarter(): boolean {
  try { if (location.search === '?starter' || document.referrer.startsWith('android-app://de.verleih.starter')) sessionStorage.setItem('starter', 'ja'); return sessionStorage.getItem('starter') === 'ja'; } catch { return false; }
}
/** Chrome legt sonst manchmal seine Übersetzungsleiste über die Knöpfe unten. Nur als App auf dem ganzen Bildschirm: Am eigenen Handy darf jeder übersetzen lassen */
export function keineUebersetzungsleiste(): void {
  if (!imStarter() && !matchMedia('(display-mode: fullscreen)').matches) return;
  document.documentElement.translate = false; const m = document.createElement('meta'); m.name = 'google'; m.content = 'notranslate'; document.head.append(m);
}
/** Öffnet die Seite „Der Kiosk ist aus“ im Starter. Geht nur direkt nach einem Tippen, sonst verweigert Chrome es */
export const AUSGANG = 'intent://ausgang#Intent;scheme=verleih-starter;package=de.verleih.starter;end';
export function kioskVerlassen(): void { const a = document.createElement('a'); a.href = AUSGANG; a.click(); }
const VORRAT = 8;
/**
 * Die Zurück-Taste von Android würde die App schließen und eine angefangene Ausleihe verwerfen. Einträge im Verlauf fangen sie ab.
 * Chrome überspringt Einträge, die ohne Antippen oder Taste entstanden sind. Deshalb füllt jede Berührung und jeder Scan den Vorrat wieder auf
 */
export function zurueckTasteFangen(): void {
  if (!imStarter()) return;
  const auffuellen = () => { for (let n = Number(history.state?.bleib ?? 0) + 1; n <= VORRAT; n++) history.pushState({ bleib: n }, ''); };
  for (const was of ['pointerup', 'click', 'keydown']) addEventListener(was, auffuellen, true);
}
