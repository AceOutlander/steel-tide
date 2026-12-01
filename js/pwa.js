// "Add to Home Screen": a small hint on the title screen of a phone or tablet, so the game can be started like an app
// (full screen, its own icon; the manifest is manifest.webmanifest, the icons assets/icons/). There is no service worker.
//   Android (Chrome and its relatives): the browser offers an install prompt (beforeinstallprompt); the hint's button opens it.
//   iPhone and iPad: Safari has no prompt, so the hint is one line saying where the command is.
// Never on a PC (main.js loads this file on phones and tablets only), never when already running from the home screen,
// and never again once it has been closed or the game installed (one small localStorage key, kept on this device).
import { device } from './gfx/perf.js';

const KEY = 'steelTide.a2hs';
const get = () => { try { return localStorage.getItem(KEY); } catch { return 'x'; } }; // no storage: do not nag every visit
const put = (v) => { try { localStorage.setItem(KEY, v); } catch { /* ignore */ } };

export const pwa = { prompt: null, el: null, shown: false, state: () => get() };

// onTitle(): true while the title screen is up (the hint is only ever shown there)
export function initPwa(onTitle) {
  if (!device.mobile || device.standalone || get()) return false;
  addEventListener('appinstalled', () => { put('installed'); hide(); });
  if (device.ios) setTimeout(() => show(onTitle), 2500);
  else addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pwa.prompt = e; show(onTitle); });
  return true;
}

function hide() { if (pwa.el) { pwa.el.remove(); pwa.el = null; } clearInterval(pwa.timer); }

function show(onTitle) {
  if (pwa.el || get()) return;
  const ios = device.ios && !pwa.prompt;
  const el = (pwa.el = document.createElement('div'));
  el.id = 'a2hs'; el.setAttribute('role', 'status');
  el.style.cssText = 'position:fixed;left:calc(env(safe-area-inset-left, 0px) + 10px);bottom:calc(env(safe-area-inset-bottom, 0px) + 6px);z-index:60;display:flex;align-items:center;gap:.6em;max-width:min(43vw,23em);' + // bottom left: clear of the menu column
    'padding:.3em .3em .3em .6em;background:rgba(11,26,38,.94);color:#e8f1f7;border:1px solid rgba(160,200,230,.35);border-radius:.6em;font:13px/1.25 "Segoe UI",Roboto,Arial,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.45)';
  const btn = 'min-width:44px;min-height:44px;padding:0 .8em;border-radius:.45em;font:inherit;font-weight:600;cursor:pointer;';
  // the iOS share symbol, drawn (a box with an arrow leaving it)
  const share = '<svg viewBox="0 0 20 24" width="15" height="18" style="vertical-align:-3px;margin:0 2px" aria-label="Share"><path d="M10 15V2M5.5 6 10 1.5 14.5 6M6 9H3v13h14V9h-3" fill="none" stroke="#5aa9ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  el.innerHTML = `<img src="./assets/icons/icon-192.png" alt="" width="30" height="30" style="border-radius:22%;flex:none">` +
    (ios ? `<span>Play it like an app: tap ${share} then <b>Add to Home Screen</b>.</span>`
      : `<button data-a="add" style="${btn}background:#5aa9ff;color:#06101a;border:0;white-space:nowrap;flex:none" title="Play it like an app">Add to Home Screen</button>`) +
    `<button data-a="close" aria-label="Close" style="${btn}background:transparent;color:#9fb4c4;border:0;font-size:20px;padding:0;flex:none">&#215;</button>`;
  el.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') { put('dismissed'); hide(); return; }
    const p = pwa.prompt; pwa.prompt = null; hide(); if (!p) return;
    try { p.prompt(); const c = await p.userChoice; put(c && c.outcome === 'accepted' ? 'installed' : 'dismissed'); } catch { put('dismissed'); }
  });
  // only on the title screen: it steps aside for every other menu and for the battle
  const sync = () => { const on = !!onTitle(); if (on && !el.isConnected) { document.body.appendChild(el); pwa.shown = true; } else if (!on && el.isConnected) el.remove(); };
  sync(); pwa.timer = setInterval(sync, 400);
}
