/* Tabellen für Excel und LibreOffice: Strichpunkt als Trenner, Umlaute lesbar */
export type Zelle = string | number | boolean | null | undefined;
/** Ein Name wie „=1+1“ oder „-Kiste“ würde sonst als Rechnung ausgeführt. Ein Apostroph davor macht daraus Text */
const feld = (v: Zelle): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  if (typeof v === 'boolean') return v ? 'ja' : 'nein';
  const t = /^[\s]*[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
export const alsTabelle = (kopf: string[], zeilen: Zelle[][]): string => `\uFEFF${[kopf, ...zeilen].map((z) => z.map(feld).join(';')).join('\r\n')}\r\n`;
