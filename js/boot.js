// Loaded by its own <script type="module"> in index.html, ahead of the engine: it needs only three small files (loading.js,
// perf.js, people.js: none of them may import config.js, save.js, util.js or three, or this file waits for the engine), so it runs
// while the engine's hundred-odd modules are still arriving. It (1) moves the loading bar as those modules land,
// (2) starts fetching the people files at once instead of after the engine, (3) remembers any start-up error for the
// ?diag page, and (4) opens that page when the address asks for it. The game starts without this file too (main.js does
// its own loading); only the early start and the first part of the bar are lost.
import { loading } from './core/loading.js';
import { loadPeople } from './units/v2/people.js';
import { assetTier } from './gfx/perf.js';

// about how many script files the engine is made of (js/ + vendor/three): the bar's first stage counts them in. The ?diag
// page shows the real number beside this one, so it cannot drift far unnoticed (a wrong number only makes this first
// sixth of the bar end a little early or late).
export const SCRIPT_COUNT = 86;

const errors = (window.__steelTideErrors = window.__steelTideErrors || []);
addEventListener('error', (e) => { if (errors.length < 12) errors.push(String(e.message || e.error || 'error') + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : '')); });
addEventListener('unhandledrejection', (e) => { if (errors.length < 12) errors.push('rejected: ' + String((e.reason && e.reason.message) || e.reason)); });

if (!window.__steelTideBlocked) {
  let n = 0;
  const seen = (list) => { if (loading.stage.scripts >= 1) return; for (const e of list) if (/\.js(\?|$)/.test(e.name)) n++; loading.set('scripts', Math.min(0.98, n / SCRIPT_COUNT)); }; // (main.js ends this stage when it starts)
  try {
    seen(performance.getEntriesByType('resource'));
    const po = new PerformanceObserver((l) => { if (loading.stage.scripts >= 1) po.disconnect(); else seen(l.getEntries()); });
    po.observe({ type: 'resource', buffered: false });
  } catch { /* no resource timing: the bar starts at the files stage */ }
  loadPeople(); // (main.js asks again and gets the same load)
  loading.track('reserve:gear', 0, assetTier() ? 800000 : 2050000); // the standard cosmetics the engine will ask for (gear.js swaps this for the real files)
}
if (new URLSearchParams(location.search).has('diag')) import('./diag.js').then((m) => m.openDiag()).catch((e) => { errors.push('diag: ' + e.message); });
