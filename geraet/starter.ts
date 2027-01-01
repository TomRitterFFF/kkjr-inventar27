/* Läuft die App im Verleih-Starter (starter/)? Dann hält er das Tablet in ihr fest, und nur das Team kommt heraus */

/** Chrome nennt beim Öffnen, welche Android-App es war. Gemerkt für diese Sitzung, falls die Seite neu lädt */
export function imStarter(): boolean {
  try { if (document.referrer.startsWith('android-app://de.verleih.starter')) sessionStorage.setItem('starter', 'ja'); return sessionStorage.getItem('starter') === 'ja'; } catch { return false; }
}
/** Öffnet die Seite „Der Kiosk ist aus“ im Starter. Geht nur direkt nach einem Tippen, sonst verweigert Chrome es */
export const AUSGANG = 'intent://ausgang#Intent;scheme=verleih-starter;package=de.verleih.starter;end';
export function kioskVerlassen(): void { const a = document.createElement('a'); a.href = AUSGANG; a.click(); }
/** Die Zurück-Taste von Android würde die App schließen und eine angefangene Ausleihe verwerfen. Ein Eintrag im Verlauf fängt sie ab */
export function zurueckTasteFangen(): void {
  if (!imStarter()) return;
  const bleib = () => { if (history.state !== 'bleib') history.pushState('bleib', ''); };
  addEventListener('pointerdown', bleib, true); addEventListener('popstate', bleib);
}
