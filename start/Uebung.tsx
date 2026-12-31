/* Übungsmodus nach der Einführung: Ein Streifen über jeder Seite sagt, dass nichts zählt. Vergisst jemand, ihn zu beenden, endet er von selbst */
import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';
import { UEBEN, ueben, uebenAbgelaufen, uebenVerlaengern } from '../abgleich/server.ts';
import { UebungsStreifen } from '../bausteine/index.tsx';

export function Uebung({ children }: { children: ComponentChildren }) {
  useEffect(() => {
    if (!UEBEN) return;
    addEventListener('pointerdown', uebenVerlaengern, true); addEventListener('keydown', uebenVerlaengern, true);
    const u = setInterval(() => { if (uebenAbgelaufen()) ueben(false); }, 5000);
    return () => { clearInterval(u); removeEventListener('pointerdown', uebenVerlaengern, true); removeEventListener('keydown', uebenVerlaengern, true); };
  }, []);
  return UEBEN ? <UebungsStreifen beenden={() => ueben(false)}>{children}</UebungsStreifen> : <>{children}</>;
}
