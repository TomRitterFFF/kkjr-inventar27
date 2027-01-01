import { render } from 'preact';
import '../bausteine/gestaltung.css';
import { themaAnwenden } from '../bausteine/themen.ts';
import { dauerlaufAufnehmen } from '../geraet/laufen.ts';
import { probeZurueckholen } from '../geraet/merken.ts';
import { keineUebersetzungsleiste, zurueckTasteFangen } from '../geraet/starter.ts';
import { App } from './App.tsx';
import { offlineBereit } from './offline.ts';
import { vonAussen } from '../unterwegs/Unterwegs.tsx';

themaAnwenden(); keineUebersetzungsleiste(); zurueckTasteFangen();
await Promise.race([probeZurueckholen().catch(() => undefined), new Promise((ok) => setTimeout(ok, 3000))]); // ein klemmender Speicher darf den Start nicht aufhalten
if (dauerlaufAufnehmen()) location.hash = '#/geraeteprobe'; // nach einem Neustart gleich dort weitermachen
const ort = document.getElementById('app')!; ort.textContent = ''; render(<App />, ort);
document.documentElement.dataset.gestartet = ''; try { sessionStorage.removeItem('startversuch'); } catch { /* gesperrt */ } // der Wächter (waechter.js) kann aufhören
if (!vonAussen(location.hash)) offlineBereit(); // wer nur den Katalog ansieht, soll nicht die ganze App laden
