import { render } from 'preact';
import '../bausteine/gestaltung.css';
import { themaAnwenden } from '../bausteine/themen.ts';
import { App } from './App.tsx';

themaAnwenden();
render(<App />, document.getElementById('app')!);
