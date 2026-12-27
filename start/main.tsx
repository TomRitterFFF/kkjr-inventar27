import { render } from 'preact';
import '../bausteine/gestaltung.css';
import { themaAnwenden } from '../bausteine/themen.ts';
import { dauerlaufAufnehmen } from '../geraet/laufen.ts';
import { probeZurueckholen } from '../geraet/merken.ts';
import { App } from './App.tsx';
import { offlineBereit } from './offline.ts';

themaAnwenden();
await Promise.race([probeZurueckholen().catch(() => undefined), new Promise((ok) => setTimeout(ok, 3000))]); // ein klemmender Speicher darf den Start nicht aufhalten
if (dauerlaufAufnehmen()) location.hash = '#/geraeteprobe'; // nach einem Neustart gleich dort weitermachen
render(<App />, document.getElementById('app')!);
offlineBereit();
