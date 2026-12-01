// Keyboard + mouse with pointer lock, and the state the touch layer (js/ui/touch.js) feeds: the same actions, axes, look
// and buttons, so a touch-screen computer can use all three at once. Actions are looked up through the (remappable)
// key bindings in the save.
import { save } from './save.js';

const down = new Set(), hit = new Set();
const vdown = new Set(), vhit = new Set(); // actions held or tapped on the touch controls (by action name, not by key)
// what the touch joystick stands in for: [axis, sign] for each action that has an analogue reading
const STICK = { throttleUp: ['sy', 1], throttleDown: ['sy', -1], left: ['sx', -1], right: ['sx', 1], jetPitchDown: ['sy', 1], jetPitchUp: ['sy', -1], jetLeft: ['sx', -1], jetRight: ['sx', 1] };
const mm = (q) => typeof matchMedia === 'function' && matchMedia(q).matches;
const clamp1 = (v) => (v < -1 ? -1 : v > 1 ? 1 : v);

export const input = {
  mx: 0, my: 0, wheel: 0, mlmb: false, mrmb: false, tlmb: false, trmb: false, lmbHit: false, rmbHit: false, locked: false, canvas: null,
  // ---- fed by the touch layer ----
  tx: 0, ty: 0,      // look this frame, in radians (drag, gyro and aim assist; added to the mouse's)
  sx: 0, sy: 0,      // the joystick, -1..1 (sy: up is +1)
  stickOn: false,    // a thumb is on the joystick
  thr: null,         // plane throttle slider while it is being dragged (0..1), else null
  ab: false,         // plane throttle slider left in the afterburner zone
  coll: 0,           // helicopter collective slider, -1..1 (stays where it is put)
  mode: 'mouse',     // 'mouse' | 'touch': which controls are on screen. Touch shows on the first touch, mouse after sustained mouse or keyboard use
  hasTouch: false, sawKey: false, onMode: null, _tt: -9e9, _tapX: -99, _tapY: -99, _mk: 0, _mk0: 0,
  noLock: new URLSearchParams(location.search).has('nolock'), // automated tests: play without pointer lock
  onLockChange: null, capture: null, // capture(code): used by the key-remap UI
  get lmb() { return this.mlmb || this.tlmb; }, set lmb(v) { this.mlmb = v; if (!v) this.tlmb = false; },
  get rmb() { return this.mrmb || this.trmb; }, set rmb(v) { this.mrmb = v; if (!v) this.trmb = false; },
  init(canvas) {
    this.canvas = canvas;
    const mobile = document.documentElement.classList.contains('mobile'); // (set by index.html; ?mobile=1 forces it for checks)
    this.hasTouch = mobile || (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
    // a phone or tablet starts with the touch controls; a computer starts with mouse and keyboard, touch-screen or not
    if (mobile || (this.hasTouch && mm('(pointer: coarse)') && !mm('(any-pointer: fine)'))) this.mode = 'touch';
    addEventListener('keydown', (e) => {
      // typing in a text box (the callsign, a unit name, the account email): the keys are the text's, not the game's
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return;
      if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; }
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow') || (this.locked && (e.ctrlKey || e.code === 'F1'))) e.preventDefault();
      if (!e.repeat) { down.add(e.code); hit.add(e.code); this.sawKey = true; this.evidence(4); }
    });
    addEventListener('keyup', (e) => down.delete(e.code));
    addEventListener('blur', () => { down.clear(); this.lmb = this.rmb = false; });
    addEventListener('mousemove', (e) => { if (this.locked && !this.ghost(e)) { this.mx += e.movementX || 0; this.my += e.movementY || 0; } });
    addEventListener('mousedown', (e) => {
      if (!this.locked || this.ghost(e)) return;
      if (e.button === 0) { this.mlmb = true; this.lmbHit = true; } if (e.button === 2) { this.mrmb = true; this.rmbHit = true; }
      // back on the mouse after playing by touch: the first click on the game takes the pointer again
      if (this.mode === 'mouse' && !this.noLock && e.target === canvas && document.pointerLockElement !== canvas) this.grab();
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mlmb = false; if (e.button === 2) this.mrmb = false; });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    // which controls to show: a touch pointer shows the touch controls at once; real mouse movement or keys, kept up for a
    // moment with no finger on the screen, put them away again
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') this.touched(e); }, true);
    addEventListener('pointerup', (e) => { if (e.pointerType === 'touch' || e.pointerType === 'pen') { this._tt = performance.now(); this._tapX = e.clientX; this._tapY = e.clientY; } }, true);
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (Math.abs(e.movementX) + Math.abs(e.movementY) > 2)) this.evidence(1); }, true);
    document.addEventListener('pointerlockchange', () => {
      const l = document.pointerLockElement === canvas;
      if (this.noLock) return;
      if (!l && this._virt && !this._had) return; // no real lock was held (touch play): nothing was lost
      this._had = l; this.locked = l; if (!l) { down.clear(); this.lmb = this.rmb = false; }
      this.onLockChange && this.onLockChange(l);
    });
  },
  // a finger (or pen) is on the screen
  touched(e) {
    this.hasTouch = true; this._tt = performance.now(); this._tapX = e.clientX; this._tapY = e.clientY; this._mk = 0;
    if (this.mode !== 'touch') { this.mode = 'touch'; this.onMode && this.onMode('touch'); }
  },
  // the mouse events a browser makes up after a tap (same place, a moment later) are not the mouse
  ghost(e) { return performance.now() - this._tt < 800 && Math.abs(e.clientX - this._tapX) < 32 && Math.abs(e.clientY - this._tapY) < 32; },
  // real mouse or keyboard use while the touch controls are up
  evidence(n) {
    if (this.mode !== 'touch' || this.fingers > 0) return;
    const now = performance.now(); if (now - this._tt < 1500) return;
    if (now - this._mk0 > 4000) { this._mk0 = now; this._mk = 0; }
    this._mk += n;
    if (this._mk >= 12 && now - this._mk0 > 700 && !document.documentElement.classList.contains('mobile')) { this.mode = 'mouse'; this._mk = 0; this.releaseTouch(); this.onMode && this.onMode('mouse'); }
  },
  fingers: 0, // touch pointers down on the game's touch layer (kept by js/ui/touch.js)
  // everything the touch layer was holding is let go (a pause, a new unit, the page going to the background)
  releaseTouch() { vdown.clear(); vhit.clear(); this.tlmb = this.trmb = false; this.sx = this.sy = 0; this.stickOn = false; this.tx = this.ty = 0; this.thr = null; },
  grab() { try { const p = this.canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* ignore */ } },
  lock() {
    // by touch there is no pointer to take: the game simply runs (the pointer lock is never asked for a touch pointer)
    this._virt = this.noLock || this.mode === 'touch';
    if (this._virt) { this.locked = true; this.onLockChange && this.onLockChange(true); return; }
    this.grab();
  },
  unlock() { if (this.noLock) { this.locked = false; return; } this._virt = false; this._had = false; if (document.pointerLockElement) document.exitPointerLock(); else this.locked = false; },
  key(code) { return down.has(code); },
  keyHit(code) { return hit.has(code); },
  stick(action) { const s = STICK[action]; return s ? Math.max(0, this[s[0]] * s[1]) : 0; },
  on(action) { if (vdown.has(action) || this.stick(action) > 0.05) return true; for (const c of save.keysFor(action)) if (down.has(c)) return true; return false; },
  tap(action) { if (vhit.has(action)) return true; for (const c of save.keysFor(action)) if (hit.has(c)) return true; return false; },
  // keys and touch buttons give -1, 0 or 1; the joystick adds its own reading in between
  held(action) { if (vdown.has(action)) return true; for (const c of save.keysFor(action)) if (down.has(c)) return true; return false; },
  axis(neg, pos) { return clamp1((this.held(pos) ? 1 : 0) - (this.held(neg) ? 1 : 0) + this.stick(pos) - this.stick(neg)); },
  endFrame() { hit.clear(); vhit.clear(); this.mx = 0; this.my = 0; this.tx = 0; this.ty = 0; this.wheel = 0; this.lmbHit = false; this.rmbHit = false; },
  // ---- the touch layer's way in ----
  act(action, on) { if (on) { if (!vdown.has(action)) vhit.add(action); vdown.add(action); } else vdown.delete(action); },
  hitAct(action) { vhit.add(action); },
  acting(action) { return vdown.has(action); },
  // test helpers
  _press(code) { down.add(code); hit.add(code); }, _release(code) { down.delete(code); },
};
