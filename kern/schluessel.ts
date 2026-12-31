/*
 * Schlüssel für Namen und Freitexte. Alles hier läuft auf dem Gerät, der Server sieht nur Ergebnisse, mit denen er nichts öffnen kann.
 *
 *   Schloss     öffentlicher Schlüssel (ECDH P-256): damit lässt sich verschlüsseln
 *   Schlüssel   der private Teil: damit lässt sich öffnen. Verlässt die Geräte nur verpackt im Tresor
 *   Tresor      Schlüssel und Schloss, verpackt mit dem Passwort eines Zugangs
 *   Not-Tresor  dasselbe, verpackt mit dem Wiederherstellungsschlüssel vom Papier
 *   Geheim      ein verschlüsselter Text: G1.<Kennung des Schlosses>.<Einmal-Schlüssel + IV + Inhalt>
 */
const RUNDEN = 600_000; // PBKDF2: macht Raten langsam, falls jemand den Webspace kopiert
const s = crypto.subtle;
const bytes = (t: string) => new TextEncoder().encode(t);
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const zuB64 = (b: Uint8Array) => { let t = ''; for (const x of b) t += String.fromCharCode(x); return btoa(t); };
export const vonB64 = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const zuUrl = (b: Uint8Array) => zuB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const vonUrl = (t: string) => vonB64(t.replace(/-/g, '+').replace(/_/g, '/'));
const zusammen = (...t: Uint8Array[]) => { const r = new Uint8Array(t.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of t) { r.set(x, i); i += x.length; } return r; };
type Puffer = Uint8Array<ArrayBuffer>;

async function hkdf(basis: Uint8Array, zweck: string, salz: Uint8Array = new Uint8Array(32)): Promise<Uint8Array> {
  const k = await s.importKey('raw', basis as Puffer, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await s.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salz as Puffer, info: bytes(`Verleih ${zweck}`) }, k, 256));
}
const aes = (roh: Uint8Array) => s.importKey('raw', roh as Puffer, 'AES-GCM', false, ['encrypt', 'decrypt']);

export interface Schluessel { oeffnen: CryptoKey; schloss: string }
export interface Anmeldung { beweis: string; tresorSchluessel: Uint8Array }

/** Aus Benutzername und Passwort: ein Beweis für den Server und ein Schlüssel für den Tresor. Aus dem einen folgt nicht der andere */
export async function ausPasswort(name: string, passwort: string, salz: string): Promise<Anmeldung> {
  const p = await s.importKey('raw', bytes(passwort.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  const haupt = new Uint8Array(await s.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(`${salz}|${name.trim().toLowerCase()}`), iterations: RUNDEN }, p, 256));
  return { beweis: hex(await hkdf(haupt, 'Anmeldung')), tresorSchluessel: await hkdf(haupt, 'Tresor') };
}

const ZEICHEN = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1
/** 160 Bit, zum Aufschreiben: XXXX-XXXX-XXXX-XXXX-XXXX (5 Blöcke à 4 Zeichen, ohne I, O, 0, 1) */
export function wiederherstellungNeu(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return [...b].map((x) => ZEICHEN[x % 32]).join('').replace(/.{4}(?=.)/g, '$&-');
}
/** Gruppen-Code fürs Reservieren: kurz genug zum Abtippen. Raten bremst der Server */
export const codeNeu = (): string => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => ZEICHEN[x % 32]).join('').replace(/^.{4}/, '$&-');
/** Geheimes Zeichen für den eigenen Link, 160 Bit */
export const zeichenNeu = (): string => hex(crypto.getRandomValues(new Uint8Array(20)));
export const pruefwert = async (t: string): Promise<string> => hex(await s.digest('SHA-256', bytes(t)));
export const codeKennwert = (code: string): Promise<string> => pruefwert(code.toUpperCase().replace(/[^A-Z0-9]/g, ''));
export const ausWiederherstellung = (t: string) => hkdf(bytes(t.toUpperCase().replace(/[^A-Z0-9]/g, '')), 'Wiederherstellung');

/** Ein neues Paar. Der private Teil bleibt nur so lange lesbar, bis er in die Tresore gepackt ist */
export async function paarNeu(): Promise<{ schloss: string; privat: Uint8Array }> {
  const p = await s.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  return { schloss: zuB64(new Uint8Array(await s.exportKey('raw', p.publicKey))), privat: new Uint8Array(await s.exportKey('pkcs8', p.privateKey)) };
}

export async function tresorPacken(privat: Uint8Array, schloss: string, mit: Uint8Array): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return zuB64(zusammen(iv, new Uint8Array(await s.encrypt({ name: 'AES-GCM', iv }, await aes(mit), zusammen(vonB64(schloss), privat) as Puffer))));
}
/** Wirft, wenn der Schlüssel nicht passt. Das Schloss kommt aus dem Tresor, nie vom Server: So kann er kein fremdes unterschieben */
export async function tresorOeffnen(tresor: string, mit: Uint8Array): Promise<{ schloss: string; privat: Uint8Array }> {
  const b = vonB64(tresor);
  const r = new Uint8Array(await s.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, await aes(mit), b.slice(12)));
  return { schloss: zuB64(r.slice(0, 65)), privat: r.slice(65) };
}
/** Schlüssel zum Benutzen. Nicht auslesbar, auch nicht für ein eingeschleustes Skript */
export const schluesselLaden = async ({ schloss, privat }: { schloss: string; privat: Uint8Array }): Promise<Schluessel> => ({
  schloss, oeffnen: await s.importKey('pkcs8', privat as Puffer, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']),
});

export const kennung = async (schloss: string) => hex(await s.digest('SHA-256', bytes(schloss))).slice(0, 16);

/** zu: woran der Text gebunden ist (Auftragsnummer). So lässt sich ein Name nicht heimlich an eine andere Ausleihe hängen */
export async function verschliessen(inhalt: unknown, schloss: string, zu: string): Promise<string> {
  const offen = vonB64(schloss);
  const einmal = await s.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const vorn = new Uint8Array(await s.exportKey('raw', einmal.publicKey));
  const ziel = await s.importKey('raw', offen, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const k = await aes(await hkdf(new Uint8Array(await s.deriveBits({ name: 'ECDH', public: ziel }, einmal.privateKey, 256)), 'Geheim', vorn));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // Auf volle 128 Zeichen auffüllen: Aus der Länge soll niemand auf den Namen schließen
  const klar = bytes(JSON.stringify(inhalt));
  const voll = new Uint8Array(Math.ceil((klar.length + 1) / 128) * 128).fill(32);
  voll.set(klar);
  const c = new Uint8Array(await s.encrypt({ name: 'AES-GCM', iv, additionalData: bytes(zu) }, k, voll));
  return `G1.${await kennung(schloss)}.${zuUrl(zusammen(vorn, iv, c))}`;
}
export async function oeffnen<T>(geheim: string, schluessel: Schluessel, zu: string): Promise<T> {
  const [art, , inhalt] = geheim.split('.');
  if (art !== 'G1' || !inhalt) throw new Error('Unbekannte Verschlüsselung');
  const b = vonUrl(inhalt);
  const vorn = b.slice(0, 65);
  const von = await s.importKey('raw', vorn, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const k = await aes(await hkdf(new Uint8Array(await s.deriveBits({ name: 'ECDH', public: von }, schluessel.oeffnen, 256)), 'Geheim', vorn));
  return JSON.parse(new TextDecoder().decode(await s.decrypt({ name: 'AES-GCM', iv: b.slice(65, 77), additionalData: bytes(zu) }, k, b.slice(77)))) as T;
}
