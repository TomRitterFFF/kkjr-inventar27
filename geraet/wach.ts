/* Hält den Bildschirm am Tablet an, solange die App zu sehen ist. Nachts gilt, was in Android eingestellt ist */
export const tagsueber = (d = new Date()): boolean => d.getHours() >= 6 && d.getHours() < 22;
/** Bleibt an, bis die zurückgegebene Funktion aufgerufen wird */
export function wachHalten(): () => void {
  let sperre: WakeLockSentinel | undefined; let laeuft = false; let ende = false;
  const pruefen = async () => {
    if (!navigator.wakeLock || laeuft) return; laeuft = true;
    try {
      const soll = !ende && tagsueber() && document.visibilityState === 'visible';
      if (soll && (!sperre || sperre.released)) sperre = await navigator.wakeLock.request('screen');
      if ((!soll || ende) && sperre) { await sperre.release(); sperre = undefined; }
    } catch { /* z. B. Energiesparen: Dann gilt die Einstellung von Android */ } finally { laeuft = false; }
  };
  const h = () => void pruefen(); const u = setInterval(h, 30000); // Beim Wechsel in eine andere App gibt Android die Sperre von selbst frei
  document.addEventListener('visibilitychange', h); h();
  return () => { ende = true; clearInterval(u); document.removeEventListener('visibilitychange', h); if (!laeuft) h(); else setTimeout(h, 2000); };
}
