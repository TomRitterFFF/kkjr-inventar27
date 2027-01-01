const WEGE = {
  hoch: 'M12 20V5M5 12l7-7 7 7', runter: 'M12 4v15M5 12l7 7 7-7', x: 'M6 6l12 12M18 6L6 18', ok: 'M5 13l5 5L20 7', zurueck: 'M20 12H5M11 5l-7 7 7 7', weiter: 'M4 12h15M13 5l7 7-7 7',
  box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9', teil: 'M4 4h8l8 8-8 8-8-8zM8 8h.01', kalender: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', buch: 'M5 4h14v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12',
  film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.7h4M4 14.3h4M16 9.7h4M16 14.3h4',
  team: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z', lupe: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L21 21', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
  regal: 'M4 3v18M20 3v18M4 8h16M4 14h16M4 20h16', haus: 'M4 11l8-7 8 7v9H4z', druck: 'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z', geraet: 'M4 5h16v12H4zM9 21h6M12 17v4',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6', tuer: 'M5 21V3h10v18M3 21h18M15 12h6M18 9l3 3-3 3', farbe: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  liste: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', zahlen: 'M5 20V11M10 20V5M15 20v-7M20 20V8', etikett: 'M5 4.5h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM7 8.5v7M10 8.5v7M13.5 8.5v7M17 8.5v7', werkzeug: 'M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17l3 3 5.2-5.2a4 4 0 0 0 5.3-5.3L15 12l-3-3z', plan: 'M4 4h16v16H4zM4 12h7M14 4v9M14 17v3', regler: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  welt: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c4 4 4 14 0 18M12 3c-4 4-4 14 0 18',
  ton: 'M4 9v6h4l5 5V4L8 9zM16 9a4 4 0 0 1 0 6M18.5 6a8 8 0 0 1 0 12', frage: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.7a2.5 2.5 0 1 1 3.7 2.2c-.8.4-1.2.9-1.2 1.7M12 16.7h.01',
  menue: 'M4 6h16M4 12h16M4 18h16', einlesen: 'M12 3v11M7 10l5 5 5-5M4 16v4h16v-4', code: 'M4 5v14M8 5v14M11 5v14M15 5v14M20 5v14M17.5 5v14', tasten: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M18 10h.01M8 14h8', kamera: 'M3 7h5l2-3h4l2 3h5v13H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', raus: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  strom: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4', musik: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', ball: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM5.5 5.8c4 3.5 4 9 0 12.4M18.5 5.8c-4 3.5-4 9 0 12.4', basteln: 'M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM8.2 8L20 19M8.2 16L20 5', zelt: 'M12 4L3 20h18zM12 11l-4 9M12 11l4 9', moebel: 'M3 9h18M5 9v10M19 9v10M5 14h14',
  licht: 'M9 18h6M10 21h4M8.5 14.6a6 6 0 1 1 7 0c-.6.5-1 1.3-1 2.4h-5c0-1.1-.4-1.9-1-2.4z',
  neu: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5',
} as const;
export type SymbolName = keyof typeof WEGE;
export const Symbol = ({ name }: { name: SymbolName }) => <svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={WEGE[name]} /></svg>;
