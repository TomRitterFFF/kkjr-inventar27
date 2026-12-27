import { render } from 'preact';
import '../bausteine/gestaltung.css';
import { themaAnwenden } from '../bausteine/themen.ts';
import { dauerlaufAufnehmen } from '../geraet/laufen.ts';
import { App } from './App.tsx';

themaAnwenden();
if (dauerlaufAufnehmen()) location.hash = '#/geraeteprobe'; // nach einem Neustart gleich dort weitermachen
render(<App />, document.getElementById('app')!);
