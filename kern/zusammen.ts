/* Zwei Geräte haben dasselbe geändert: Was nur einer geändert hat, gilt. Haben beide dieselbe Angabe geändert, gilt erst einmal die gespeicherte, und die eigene wird als strittig gemeldet */
export interface Strittig { pfad: string[]; meins: unknown }

const schluessel = (x: unknown): string | null => { if (typeof x === 'string') return x; const o = x as { typ?: string; id?: unknown } | null; return o && typeof o === 'object' && o.id !== undefined ? `${o.typ ?? ''}:${String(o.id)}` : null; };
const liste = (x: unknown): x is unknown[] => Array.isArray(x) && x.every((y) => schluessel(y) !== null);
const ding = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Gleich, auch wenn die Angaben anders sortiert sind. undefined zählt wie „fehlt“ */
export function gleich(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => gleich(x, b[i]));
  return ding(a) && ding(b) && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => gleich(a[k], b[k]));
}

/** alt: Stand beim Öffnen, meins: im Formular, neu: jetzt gespeichert */
export function zusammenfuehren<T>(alt: T, meins: T, neu: T): { ergebnis: T; strittig: Strittig[] } {
  const strittig: Strittig[] = [];
  const weiter = (a: unknown, m: unknown, n: unknown, pfad: string[]): unknown => {
    if (gleich(m, n) || gleich(n, a)) return m;
    if (gleich(m, a)) return n;
    if (liste(m) && liste(n)) {
      const nach = (l: unknown) => new Map((liste(l) ? l : []).map((x) => [schluessel(x)!, x])); const A = nach(a); const M = nach(m); const N = nach(n);
      return [...new Set([...M.keys(), ...N.keys()])].flatMap((k) => { const x = weiter(A.get(k), M.get(k), N.get(k), [...pfad, k]); return x === undefined ? [] : [x]; });
    }
    if (ding(m) && ding(n)) return Object.fromEntries([...new Set([...Object.keys(m), ...Object.keys(n)])].flatMap((k) => { const x = weiter(ding(a) ? a[k] : undefined, m[k], n[k], [...pfad, k]); return x === undefined ? [] : [[k, x]]; }));
    strittig.push({ pfad, meins: m });
    return n;
  };
  const ergebnis = weiter(alt, meins, neu, []) as T;
  return { ergebnis, strittig };
}
/** Trägt die eigene Angabe doch ein */
export function einsetzen<T>(form: T, { pfad, meins }: Strittig): T {
  const [k, ...rest] = pfad; if (k === undefined) return meins as T;
  if (Array.isArray(form)) {
    const i = form.findIndex((x) => schluessel(x) === k); const x = einsetzen<unknown>(form[i], { pfad: rest, meins });
    return (i < 0 ? [...form, x] : form.flatMap((y, j) => (j !== i ? [y] : x === undefined ? [] : [x]))) as T;
  }
  const o = { ...(form as Record<string, unknown>) }; const x = einsetzen(o[k], { pfad: rest, meins });
  if (x === undefined) delete o[k]; else o[k] = x;
  return o as T;
}
