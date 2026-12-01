// Phones and tablets: how the game tells it is on one, which graphics preset and which asset files it starts with, and
// the quality guard that lowers the graphics when the frame rate stays low. No rendering code here (renderer.js uses it).
// This file imports NOTHING, on purpose: js/boot.js runs it while the engine (three.js and a hundred modules) is still
// arriving, and one import of config.js or save.js would make it wait for all of that.

// Settings: the game's live ones once the renderer starts (renderer.js hands the save over with useSave); before that,
// a read-only look at the stored save (the same key and shape as js/core/save.js).
let live = null;
export function useSave(save) { live = save; }
let peek = null;
function stored() {
  if (peek) return peek; peek = { fast: false, quality: 'auto', resScale: 1, autoQuality: true, guardStep: 0 };
  try { const d = JSON.parse(localStorage.getItem('steelTide.save.v1') || 'null'); if (d && d.v === 1 && d.settings) Object.assign(peek, d.settings); } catch { /* no storage: the defaults */ }
  return peek;
}
const save = { get settings() { return live ? live.settings : stored(); }, write() { if (live) live.write(); } };
const QUALITY = { mobile: 1, fast: 1, low: 1, medium: 1, high: 1, ultra: 1 }; // the preset names (the values are in js/core/config.js)

const Q = new URLSearchParams(location.search);
const mm = (q) => { try { return !!(window.matchMedia && matchMedia(q).matches); } catch { return false; } };

// A phone or tablet is decided by what the device says about its input, not by its name alone:
//   touch    it has a touch screen (navigator.maxTouchPoints)
//   coarse   its main pointer is a finger (pointer: coarse) and it cannot hover (hover: none)
//   uaMobile the browser says it is a mobile one (userAgentData.mobile, or the user-agent text; an iPad says "Macintosh"
//            but has touch points)
// mobile = touch AND (coarse-without-hover OR uaMobile). A laptop with a touch screen has a mouse as its main pointer and
// a desktop browser, so it stays a PC. `?mobile=1` / `?mobile=0` in the address forces it either way (for checks on a PC).
export const device = (() => {
  const nav = navigator, ua = nav.userAgent || '', tp = nav.maxTouchPoints || 0, touch = tp > 0;
  const coarse = mm('(pointer: coarse)'), noHover = mm('(hover: none)');
  const uad = nav.userAgentData && typeof nav.userAgentData.mobile === 'boolean' ? nav.userAgentData.mobile : null;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && tp > 1), android = /Android/i.test(ua);
  const uaMobile = uad === true || ios || android || /Mobile|Silk|Kindle/i.test(ua);
  let mobile = touch && ((coarse && noHover) || uaMobile);
  if (Q.has('mobile')) mobile = Q.get('mobile') !== '0';
  const standalone = mm('(display-mode: standalone)') || mm('(display-mode: fullscreen)') || nav.standalone === true;
  return { mobile, ios, android, standalone, signals: { touchPoints: tp, coarse, noHover, uaMobile, forced: Q.has('mobile') } };
})();

// Preset order, best first. The guard walks down it; `mobile` is the floor.
export const PRESET_ORDER = ['ultra', 'high', 'medium', 'low', 'fast', 'mobile'];

// The preset the player's settings ask for. auto: the PC guess from the graphics card (renderer.js detectPreset).
// On a phone or tablet "Auto" and Fast Graphics both mean Mobile; a preset picked by name in Settings is used as picked.
// `?preset=<name>` in the address uses that preset for this page load (for checks; nothing is saved).
export function wantedPreset(auto = 'medium') {
  if (QUALITY[Q.get('preset')]) return Q.get('preset');
  const s = save.settings, named = QUALITY[s.quality] && s.quality !== 'fast' ? s.quality : '';
  if (device.mobile) return s.fast || !named ? 'mobile' : named;
  if (s.fast) return 'fast';
  return named || (auto === 'fast' ? 'low' : auto);
}

// Which copy of the people and cosmetics files this page load uses: 'm' (the small ones in assets/*/m/: no near level,
// half-size textures) on the Mobile and Fast presets, '' (the full ones) on every other. Decided once, before anything is
// fetched; raising the quality later takes the full files at the next start (main.js says so).
let tier = null;
export function assetTier() {
  if (tier === null) { const p = wantedPreset('medium'); tier = Q.get('assets') === 'full' ? '' : Q.get('assets') === 'm' || p === 'mobile' || p === 'fast' ? 'm' : ''; }
  return tier;
}

// ---- the quality guard --------------------------------------------------------------------------------------------------
// Once a second main.js reports the frame rate. While a battle is being played and the page is in view, the guard keeps
// the last WINDOW seconds; when NEED of them were under the preset's floor (QUALITY[...].fpsMin) it goes down ONE notch,
// then waits COOL seconds before it looks again. A single hitch, a pause, a hidden tab or the loading screen never count.
// Notches, in order: 1 render resolution x 0.85, 2 x 0.7, 3 fewer crew and particles and a shorter view, 4+ the next
// preset down (as far as Mobile). It never goes back up by itself; changing a graphics setting (or switching the guard off)
// starts again from the top. On a phone the notch reached is remembered, and the next visit starts one notch above it.
const WINDOW = 12, NEED = 10, COOL = 6, SETTLE = 5;
const sig = () => { const s = save.settings; return [s.fast, s.quality, s.resScale, s.autoQuality !== false].join('|'); };
export const guard = {
  level: 0, told: false, test: false, win: [], cool: SETTLE, _sig: null, onChange: null, onNotice: null, log: [],
  get enabled() { return save.settings.autoQuality !== false && (!(Q.has('devtest') || Q.has('debugtest')) || this.test); },
  res() { return this.level >= 2 ? 0.7 : this.level === 1 ? 0.85 : 1; },
  detail() { return this.level >= 3; },
  drop() { return Math.max(0, this.level - 3); },
  // the preset actually drawn: the wanted one, lowered by the guard
  preset(auto) { this.sync(); const want = wantedPreset(auto), i = PRESET_ORDER.indexOf(want); return PRESET_ORDER[Math.min(PRESET_ORDER.length - 1, i + this.drop())]; },
  floor(auto) { return 3 + PRESET_ORDER.length - 1 - PRESET_ORDER.indexOf(wantedPreset(auto)); }, // the lowest notch there is
  // a graphics setting changed by the player: forget the notches
  sync() { const s = sig(); if (this._sig === null) { this._sig = s; this.restore(); } else if (s !== this._sig) { this._sig = s; this.level = 0; this.win.length = 0; this.remember(); } },
  restore() { const m = save.settings.guardStep | 0; if (device.mobile && m > 1 && save.settings.autoQuality !== false) this.level = m - 1; },
  remember() { if (device.mobile && (save.settings.guardStep | 0) !== this.level) { save.settings.guardStep = this.level; save.write(); } },
  settle(secs = SETTLE) { this.cool = Math.max(this.cool, secs); this.win.length = 0; },
  // fps: frames drawn in the last second; playing: a battle is on screen and running; auto: gfx.auto; floorFps: the preset's floor
  second(fps, playing, auto, floorFps = 27) {
    if (!this.enabled) { if (this.level) { this.level = 0; this.remember(); if (this.onChange) this.onChange(); } this.win.length = 0; return false; }
    if (!playing || document.hidden) { this.settle(3); return false; }
    if (this.cool > 0) { this.cool--; return false; }
    this.win.push(fps < floorFps ? 1 : 0); if (this.win.length > WINDOW) this.win.shift();
    if (this.win.length < WINDOW || this.win.reduce((a, b) => a + b, 0) < NEED) return false;
    return this.step(auto, fps);
  },
  step(auto, fps = 0) {
    if (this.level >= this.floor(auto)) { this.win.length = 0; this.cool = 30; return false; } // nothing lower: look again later
    this.level++; this.settle(COOL); this.remember(); this.log.push({ level: this.level, fps: Math.round(fps) });
    if (this.onChange) this.onChange();
    if (!this.told) { this.told = true; if (this.onNotice) this.onNotice(); }
    return true;
  },
  reset() { this.level = 0; this.win.length = 0; this.remember(); if (this.onChange) this.onChange(); },
};
