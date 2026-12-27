/* Meldet den Dienst an, der die App ohne Internet startet, und merkt, wenn eine neue Fassung bereitliegt */
let neu = false;
export const neueFassung = () => neu;
export function offlineBereit(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const vorher = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (vorher) neu = true; });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((r) => { setInterval(() => void r.update().catch(() => undefined), 30 * 60 * 1000); }).catch((e) => console.warn('Start ohne Internet geht hier nicht:', e));
}
