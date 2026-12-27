/* Drucken auf Papier: legt die Blätter neben die App in die Seite und öffnet das Druckfenster. Nur diese Blätter kommen auf das Papier */
import { render, type ComponentChildren } from 'preact';

let blatt: CSSStyleSheet | undefined;
/** seite: Größe und Rand für @page, z. B. „A4; margin: 0“. Wartet, bis alle Bilder da sind */
export async function drucken(inhalt: ComponentChildren, seite = 'A4; margin: 14mm'): Promise<void> {
  document.getElementById('druck')?.remove();
  const d = document.createElement('div'); d.id = 'druck'; document.body.append(d);
  render(inhalt, d);
  blatt ??= new CSSStyleSheet(); await blatt.replace(`@page { size: ${seite}; }`);
  if (!document.adoptedStyleSheets.includes(blatt)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, blatt];
  await Promise.all([...d.querySelectorAll('img')].map((b) => b.decode().catch(() => undefined)));
  document.body.classList.add('druckt');
  addEventListener('afterprint', () => { document.body.classList.remove('druckt'); render(null, d); d.remove(); }, { once: true });
  print();
}
/** Datei auf dem Gerät speichern */
export function speichern(name: string, inhalt: Blob | string): void {
  const a = document.createElement('a'); a.href = URL.createObjectURL(inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: 'text/csv;charset=utf-8' })); a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
/** „Gegenstaende_2026-12-27.csv“ */
export const dateiname = (was: string, endung: string) => `${was}_${new Date().toLocaleDateString('sv-SE')}.${endung}`;
