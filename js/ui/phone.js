// Phones and tablets: the "turn your phone sideways" screen, fullscreen on the first Play, pausing in the background,
// and the browser gestures a game must not trigger (pinch zoom, pull to refresh, double-tap zoom). Also the two tap
// stand-ins for things a mouse does by hovering: tooltips and the subscriber-badge glint.
// The <html> classes `mobile` and `tablet` are set by the inline script in index.html before anything is drawn.
import { input } from '../core/input.js';
import { audio } from '../audio/audio.js';

const html = document.documentElement;
const ua = navigator.userAgent || '';
const IOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
const SCROLLS = '.panel, .unitlist, .unitinfo, .scoreboard, [data-scroll]';
let app = null, tip = null, tipT = 0, lastType = 'mouse', glintN = 0;

export const phone = {
  ios: IOS,
  get mobile() { return html.classList.contains('mobile'); },
  get tablet() { return html.classList.contains('tablet'); },
  portrait: false, rotPaused: false,
  init(a) {
    app = a;
    const text = document.getElementById('rotate-what'); if (text && this.tablet) text.textContent = 'TABLET';
    const check = () => this.check();
    addEventListener('resize', check); addEventListener('orientationchange', () => setTimeout(check, 120));
    if (screen.orientation && screen.orientation.addEventListener) screen.orientation.addEventListener('change', check);
    check();
    // leaving the page (the app switcher, another tab, the lock button): the battle pauses and the sound stops.
    // Coming back shows the pause menu; the sound returns with Resume.
    addEventListener('pagehide', () => { if (app.state === 'battle') app.pause(); audio.suspend(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) input.releaseTouch(); });
    // fullscreen and a landscape lock on the first tap of Play, where the browser has them (Android Chrome). iPhones have
    // no fullscreen for pages and iPads make a poor job of it, so nothing here depends on it: there the game simply fills
    // the page, and Add to Home Screen gives the full screen.
    addEventListener('click', (e) => {
      const t = e.target.closest && e.target.closest('[data-go="nation"], [data-deploy], [data-resume]');
      if (t && this.mobile && !IOS && !input.noLock) this.fullscreen();
    }, true);
    // the browser's own gestures
    for (const g of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(g, (e) => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1) { if (e.cancelable) e.preventDefault(); return; }                  // pinch zoom
      const t = e.target; if (t && t.tagName === 'INPUT') return;                                  // sliders drag
      if (!(t && t.closest && t.closest(SCROLLS)) && e.cancelable) e.preventDefault();             // pull to refresh, rubber-banding
    }, { passive: false });
    document.addEventListener('dblclick', (e) => e.preventDefault());
    // tap stand-ins for hover
    addEventListener('pointerdown', (e) => { lastType = e.pointerType; }, true);
    addEventListener('click', (e) => { if (lastType === 'touch' || lastType === 'pen') this.tapped(e.target); }, true);
  },
  check() {
    const p = this.mobile && innerHeight > innerWidth;
    if (p === this.portrait) return p;
    this.portrait = p; html.classList.toggle('portrait', p);
    if (!app) return p;
    if (p) { input.releaseTouch(); if (app.state === 'battle') { app.pause(); this.rotPaused = true; } }
    else if (this.rotPaused) { this.rotPaused = false; if (app.state === 'paused') app.resume(); } // turned back: straight on with the battle
    return p;
  },
  fullscreen() {
    const d = html, req = d.requestFullscreen || d.webkitRequestFullscreen; if (!req || document.fullscreenElement || document.webkitFullscreenElement) return;
    try {
      const p = req.call(d, { navigationUI: 'hide' });
      const lock = () => { try { const l = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (l && l.catch) l.catch(() => {}); } catch { /* not allowed here */ } };
      if (p && p.then) p.then(lock, () => {}); else lock();
    } catch { /* not allowed here */ }
  },
  // A tap on something that only says more on hover: a `title` (or `data-tip`) shows as a small bubble for a moment, and
  // a subscriber badge or name (or anything marked data-glint) replays its glint. A hover effect written later should
  // also apply under the class `tapped`, which is put on the element for 2.5 s.
  tapped(t) {
    if (!t || !t.closest) return;
    const g = t.closest('[data-glint], .badge-sub, .name-legend, .name-champion');
    if (g) {
      g.classList.remove('tapped'); void g.offsetWidth; g.classList.add('tapped'); setTimeout(() => g.classList.remove('tapped'), 2500);
      if (g.tagName === 'IMG' && g.src) { const u = new URL(g.src); u.searchParams.set('g', String(++glintN)); g.src = u.href; } // a badge picture starts its animation again when it is loaded afresh
    }
    const h = t.closest('[data-tip], [title]'); if (!h || h.closest('button, a, input, select')) return;
    const text = h.dataset.tip || h.getAttribute('title'); if (!text) return;
    if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip); }
    const b = h.getBoundingClientRect(); tip.textContent = text; tip.hidden = false;
    tip.style.left = Math.max(8, Math.min(innerWidth - 8 - tip.offsetWidth, b.left + b.width / 2 - tip.offsetWidth / 2)) + 'px';
    tip.style.top = (b.top > 48 ? b.top - tip.offsetHeight - 6 : b.bottom + 6) + 'px';
    clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, 2500);
  },
};
