// Loaded by its own <script type="module"> in index.html, ahead of the engine: it needs only a few small files, so it runs
// while the engine's hundred-odd modules are still arriving. It (1) moves the loading bar as those modules land,
// (2) starts fetching the people files at once instead of after the engine, (3) remembers any start-up error for the
// ?diag page, and (4) opens that page when the address asks for it. The game starts without this file too (main.js does
// its own loading); only the early start and the first part of the bar are lost.
import { save } from './core/save.js';
import { loading } from './core/loading.js';
import { loadPeople } from './units/v2/people.js';

// about how many script files the engine is made of (js/ + vendor/three): the bar's first stage counts them in. The ?diag
// page shows the real number beside this one, so it cannot drift far unnoticed (a wrong number only makes this first
// sixth of the bar end a little early or late).
export const SCRIPT_COUNT = 86;

const errors = (window.__steelTideErrors = window.__steelTideErrors || []);
addEventListener('error', (e) => { if (errors.length < 12) errors.push(String(e.message || e.error || 'error') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')); });
addEventListener('unhandledrejection', (e) => { if (errors.length < 12) errors.push('rejected: ' + String((e.reason && e.reason.message) || e.reason)); });

if (!window.__steelTideBlocked) {
  save.load();
  let n = 0;
  const seen = (list) => { for (const e of list) if (/\.js(\?|$)/.test(e.name)) n++; loading.set('scripts', n / SCRIPT_COUNT, 'Raising steam'); };
  try {
    seen(performance.getEntriesByType('resource'));
    const po = new PerformanceObserver((l) => { if (loading.stage.scripts >= 1) po.disconnect(); else seen(l.getEntries()); });
    po.observe({ type: 'resource', buffered: false });
  } catch { /* no resource timing: the bar starts at the files stage */ }
  loadPeople(); // (main.js asks again and gets the same load)
}
if (new URLSearchParams(location.search).has('diag')) import('./diag.js').then((m) => m.openDiag()).catch((e) => { errors.push('diag: ' + e.message); });
