/* Nachgebildeter Niimbot B1 für die Tests. Läuft im Browser, spricht das Protokoll des Druckers und sammelt, was gedruckt würde */
export function druckerNachbauen() {
  const d = window.drucker = { zeilen: [], fertig: 0, dichte: 0, breite: 0, hoehe: 0 };
  let empfang = () => {};
  const antworten = (cmd, daten) => { const s = daten.reduce((a, b) => a ^ b, cmd ^ daten.length); const p = new Uint8Array([0x55, 0x55, cmd, daten.length, ...daten, s, 0xaa, 0xaa]); setTimeout(() => empfang({ target: { value: new DataView(p.buffer) } }), 1); };
  const EINFACH = { 0x21: 49, 0x23: 51, 0x01: 2, 0x03: 4, 0x13: 20, 0xe3: 228, 0xf3: 244 };
  const INFO = { 8: [72, [0x10, 0x00]], 9: [73, [5, 10]], 10: [74, [3]], 11: [75, [0x4e, 0x31]], 12: [76, [5, 10]], 13: [77, [1, 2, 3, 4, 5, 6]], 7: [71, [1]] };
  const paket = (cmd, x) => {
    if (cmd === 0x21) d.dichte = x[0];
    if (cmd === 0x13) { d.hoehe = x[0] * 256 + x[1]; d.breite = x[2] * 256 + x[3]; }
    if (cmd === 0xc1) return antworten(194, [2]);
    if (cmd === 0x40) return INFO[x[0]] ? antworten(...INFO[x[0]]) : antworten(0, [0]);
    if (cmd === 0xdc) return x[0] === 1 ? antworten(221, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 1]) : antworten(0, [0]);
    if (cmd === 0xa3) return antworten(179, [0, 1, 100, 100]);
    if (cmd === 0x1a) return antworten(27, [0]);
    if (cmd === 0x85 || cmd === 0x83) {
      const y = x[0] * 256 + x[1]; const zeile = Array(d.breite).fill(0); const rest = x.slice(6);
      if (cmd === 0x85) rest.forEach((b, i) => { for (let k = 0; k < 8; k++) if (b & (128 >> k)) zeile[i * 8 + k] = 1; });
      else for (let i = 0; i < rest.length; i += 2) zeile[rest[i] * 256 + rest[i + 1]] = 1;
      for (let k = 0; k < x[5]; k++) d.zeilen[y + k] = zeile;
      return;
    }
    if (cmd === 0x84) return;
    if (cmd === 0xf3) d.fertig++;
    antworten(EINFACH[cmd] ?? 0, [1]);
  };
  const kanal = Object.assign(new EventTarget(), { uuid: 'nachbau', properties: { notify: true, writeWithoutResponse: true }, startNotifications: async () => {},
    writeValueWithoutResponse: async (puffer) => { const b = new Uint8Array(puffer); let i = 0; while (i < b.length) { if (b[i] === 0x55 && b[i + 1] === 0x55) { const n = b[i + 3]; paket(b[i + 2], [...b.slice(i + 4, i + 4 + n)]); i += 7 + n; } else i++; } } });
  kanal.addEventListener = (_, f) => { empfang = f; };
  const geraet = Object.assign(new EventTarget(), { name: 'B1-TEST' });
  geraet.gatt = { connect: async () => geraet.gatt, disconnect: () => geraet.dispatchEvent(new Event('gattserverdisconnected')), getPrimaryServices: async () => [{ uuid: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', getCharacteristics: async () => [kanal] }] };
  Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { getDevices: async () => (window.druckerBekannt ? [geraet] : []), requestDevice: async () => { if (window.keinDrucker) throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError'); return geraet; } } });
}
