// Touch controls: the on-screen joystick, look-drag, buttons and sliders, one layout per unit class, and the screen that
// lets the player move, resize and fade them. Everything here feeds js/core/input.js (the same actions, axes, look and
// buttons the keyboard and mouse feed), so nothing in the simulation knows which hand it came from.
//
// To add a button: describe it once in CONTROLS (icon, label, what it drives, hold / tap / toggle, when it shows), then
// add a row for it to each unit class that should have it in LAYOUTS (where it sits by default). Nothing else.
import { input } from '../core/input.js';
import { save } from '../core/save.js';
import { WEAPONS } from '../core/config.js';
import { el, clamp } from '../core/util.js';
import { gfx } from '../gfx/renderer.js';
import { world } from '../world/world.js';
import { player } from '../sim/player.js';
import { hud } from './hud.js';

// ---- saved per device (not in the account save): options and where the player put the buttons ----
const KEY = 'steelTide.touch.v1';
const store = { opts: { gyro: false, assist: false, haptics: true, sens: 1, opacity: 0.8 }, layouts: {} };
function load() { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.v === 1) { Object.assign(store.opts, d.opts || {}); store.layouts = d.layouts || {}; } } catch { /* private mode: defaults */ } }
function write() { try { localStorage.setItem(KEY, JSON.stringify({ v: 1, opts: store.opts, layouts: store.layouts })); } catch { /* ignore */ } }

// ---- icons: drawn here, 24 x 24, in the colour of the text ----
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  fire: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>',
  torpedo: '<path d="M5 10h10q5 0 6 2-1 2-6 2H5zM5 10 2.5 7M5 14l-2.5 3M2 12h3"/>',
  ads: '<circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 21 21M10 7v6M7 10h6"/>',
  swap: '<path d="M4 9h14l-3.5-3.5M20 15H6l3.5 3.5"/>',
  reload: '<path d="M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4"/>',
  use: '<path d="M13 4h6v16h-6M4 12h10M10 8l4 4-4 4"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.4"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14" stroke-width="3"/>',
  map: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  up: '<path d="M5 15l7-7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>',
  dive: '<path d="M3 6q3-2 6 0t6 0 6 0M12 10v10M8 16l4 4 4-4"/>',
  rise: '<path d="M3 6q3-2 6 0t6 0 6 0M12 21V11M8 15l4-4 4 4"/>',
  periscope: '<path d="M10 21V5h7v4h-3M6 21h8"/>',
  ping: '<circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M8 8a5.6 5.6 0 0 0 0 8M16 8a5.6 5.6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
  flares: '<path d="M12 21V12M12 12 6.5 5.5M12 12l5.5-6.5M12 12V4"/><circle cx="6" cy="4.6" r="1.1" fill="currentColor"/><circle cx="18" cy="4.6" r="1.1" fill="currentColor"/><circle cx="12" cy="3" r="1.1" fill="currentColor"/>',
  gear: '<circle cx="12" cy="16" r="4"/><path d="M12 3v9M7 3h10"/>',
  lock: '<path d="M12 3l9 9-9 9-9-9z"/><circle cx="12" cy="12" r="2.2"/>',
  cloak: '<circle cx="12" cy="12" r="9" stroke-dasharray="3 3"/><path d="M12 6l1.6 4.6L18 13l-4.4.6L12 18l-1.6-4.4L6 13l4.4-2.4z"/>',
  jump: '<path d="M12 20V8M6 13l6-6 6 6M5 3.5h14"/>',
  crouch: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  prone: '<path d="M3 17h18M5 13.5h9l3-2.5h3M7 13.5l-1.5-3"/>',
  leanL: '<path d="M14 20l-5-15M9 5L5 9M9 5l4 2.5"/>',
  leanR: '<path d="M10 20l5-15M15 5l4 4M15 5l-4 2.5"/>',
  sprint: '<path d="M5 6l6 6-6 6M13 6l6 6-6 6"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
  light: '<path d="M3 9h9l5-3v12l-5-3H3zM20 8l2-1M20 12h2.5M20 16l2 1"/>',
  knife: '<path d="M21 3c-6 1-10.5 5-13 10.5l2.5 2.5C16 13.5 20 9 21 3zM8 13.5l-4.5 4.5 2.5 2.5 4.5-4.5M6.5 11.5l6 6"/>',
  eye: '<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  controls: '<path d="M4 13V9a8 8 0 0 1 16 0v4h-4V9M4 13h4V9M12 12v8"/>',
  sub: '<path d="M3 15q0-3 4-3h9q5 0 5 3t-5 3H7q-4 0-4-3zM10 12V8h4v4"/>',
  ship: '<path d="M3 15h18l-3 5H6zM8 15v-5h6v5M11 10V6"/>',
};

// ---- the controls: what each one is and does ------------------------------------------------------------------------------
// type: 'hold' (the action is down while a finger is on it), 'tap' (one press), 'toggle' (press on, press off),
//       'fire' (the trigger: held, and dragging it aims), 'slider', 'call' (runs fn).
// act: the input action it drives (the same names the key bindings use), or 'lmb' / 'rmb' / 'wheel'.
// when(c): shown only while this is true (c = { u, keys, prompt, k: prompt keys }). sys: shown even when the unit is lost.
const onFoot = (c) => c.u.kind === 'soldier' && !c.u.aboard;
const CONTROLS = {
  fire: { type: 'fire', icon: 'fire', label: 'FIRE', when: (c) => (c.u.kind === 'sub' ? !!c.u.tubes && !c.u.dockedTo : c.u.kind === 'soldier' ? !c.u.aboard : c.u.kind === 'ship' ? true : c.keys.length > 0) },
  ads: { type: 'toggle', act: 'rmb', icon: 'ads', label: 'AIM', when: (c) => c.u.kind !== 'soldier' || !c.u.aboard },
  weapon: { type: 'tap', act: 'wheel', icon: 'swap', label: 'WEAPON', when: (c) => c.keys.length > 1 },
  reload: { type: 'tap', act: 'reload', icon: 'reload', label: 'RELOAD', when: (c) => onFoot(c) && !c.u.gun },
  use: { type: 'tap', act: 'use', icon: 'use', label: 'USE', when: (c) => c.k.has('E') },
  camera: { type: 'tap', act: 'camera', icon: 'camera', label: 'VIEW', sys: true, when: (c) => c.u.alive && !(c.u.kind === 'soldier' && (c.u.inside || c.u.aboard)) },
  pause: { type: 'call', fn: (t) => t.app.pause(), icon: 'pause', label: '', sys: true },
  map: { type: 'toggle', act: 'map', icon: 'map', label: 'SCORE', sys: true },
  // ships
  thrUp: { type: 'hold', act: 'throttleUp', icon: 'up', label: 'AHEAD' },
  thrDown: { type: 'hold', act: 'throttleDown', icon: 'down', label: 'ASTERN' },
  // turret groups: one button per weapon group the ship's captain can take in hand, named after the weapon
  g1: { type: 'tap', act: 'weapon1', group: 0, when: (c) => c.keys.length > 1 }, g2: { type: 'tap', act: 'weapon2', group: 1, when: (c) => !!c.keys[1] },
  g3: { type: 'tap', act: 'weapon3', group: 2, when: (c) => !!c.keys[2] }, g4: { type: 'tap', act: 'weapon4', group: 3, when: (c) => !!c.keys[3] },
  launchSub: { type: 'tap', act: 'launchSub', icon: 'sub', label: 'SUB', when: (c) => c.k.has('U') },
  // submarines
  dive: { type: 'hold', act: 'dive', icon: 'dive', label: 'DIVE', when: (c) => !c.u.dockedTo && !c.u.transit },
  rise: { type: 'hold', act: 'rise', icon: 'rise', label: 'SURFACE', when: (c) => !c.u.dockedTo && !c.u.transit },
  periscope: { type: 'tap', act: 'periscope', icon: 'periscope', label: 'SCOPE', when: (c) => !c.u.dockedTo && !c.u.transit },
  ping: { type: 'tap', act: 'ping', icon: 'ping', label: 'PING', when: (c) => !c.u.dockedTo && !c.u.transit },
  returnShip: { type: 'tap', act: 'returnShip', icon: 'ship', label: 'SHIP', when: (c) => !!(c.u.homeShip && c.u.homeShip.alive) },
  // aircraft
  thr: { type: 'slider', mode: 'thr', label: 'THR', len: 46 },
  coll: { type: 'slider', mode: 'coll', label: 'COLL', len: 46 },
  flares: { type: 'tap', act: 'flares', icon: 'flares', label: 'FLARES' },
  gear: { type: 'tap', act: 'gear', icon: 'gear', label: 'GEAR', when: (c) => c.u.state === 'fly', lit: (c) => !!c.u.gearDown },
  lock: { type: 'call', fn: (t) => t.nextMissile(), icon: 'lock', label: 'LOCK', when: (c) => c.keys.some((k) => WEAPONS[k] && WEAPONS[k].type === 'missile'), lit: (c) => !!c.u.locked },
  cloak: { type: 'tap', act: 'cloak', icon: 'cloak', label: 'CLOAK', when: (c) => !!c.u.def.cloak, lit: (c) => !!c.u.cloaked },
  // marines
  jump: { type: 'tap', act: 'jump', icon: 'jump', label: 'JUMP', when: (c) => onFoot(c) && !c.u.gun },
  crouch: { type: 'toggle', act: 'crouch', icon: 'crouch', label: 'CROUCH', when: (c) => onFoot(c) && !c.u.gun },
  // lying down (a tap down, a tap up) and the lean (held): the keys are B and Z / X (Q and E are taken)
  prone: { type: 'tap', act: 'prone', icon: 'prone', label: 'PRONE', when: (c) => onFoot(c) && !c.u.gun && !c.u.swim, lit: (c) => !!c.u.ctl.prone },
  leanL: { type: 'hold', act: 'leanLeft', icon: 'leanL', label: 'LEAN L', when: (c) => onFoot(c) && !c.u.gun && !c.u.swim && c.u.slot !== 2 },
  leanR: { type: 'hold', act: 'leanRight', icon: 'leanR', label: 'LEAN R', when: (c) => onFoot(c) && !c.u.gun && !c.u.swim && c.u.slot !== 2 },
  sprint: { type: 'toggle', act: 'run', icon: 'sprint', label: 'SPRINT', when: (c) => onFoot(c) && !c.u.gun },
  // the shield: shown only while the marine carries one (Armory, Loadout); one tap raises it, the next puts it away. Lit while it is up or on its way up
  shield: { type: 'tap', act: 'shield', icon: 'shield', label: 'SHIELD', when: (c) => !!c.u.shield && onFoot(c) && !c.u.gun, lit: (c) => !!(c.u.shield && c.u.shield.want) },
  takeControls: { type: 'tap', act: 'takeControls', icon: 'controls', label: 'FLY', when: (c) => c.k.has('T') },
  // the flashlight: shown only while the gun in hand has one fitted (Gunsmith), lit while it is on
  light: { type: 'tap', act: 'light', icon: 'light', label: 'LIGHT', when: (c) => onFoot(c) && !c.u.gun && !!(c.u.w && c.u.w.st.light) && !c.u.meleeOn, lit: (c) => !!c.u.lightOn },
  // melee: MELEE is the quick strike from either gun (with the melee weapon in hand, a swing); WEAPON takes the melee
  // weapon in hand as the third weapon, and then FIRE swings, AIM stabs or chops (a tap each) and INSPECT looks at it
  melee: { type: 'tap', act: 'melee', icon: 'knife', label: 'MELEE', when: (c) => onFoot(c) && !c.u.gun && !!c.u.melee, lit: (c) => !!(c.u.melee && c.u.melee.held) },
  inspect: { type: 'tap', act: 'inspect', icon: 'eye', label: 'INSPECT', when: (c) => onFoot(c) && !c.u.gun && (!!(c.u.melee && c.u.melee.held) || (!!c.u.w && !c.u.ads && !c.u.meleeOn)) },   // (with a gun in hand: the gun inspect, item 13)
};

// ---- the layouts: unit class -> where each control sits by default --------------------------------------------------------
// [control, anchor, x, y, size]: the centre is x, y away from that corner of the safe area (br = bottom right, tr = top
// right, bl, tl), in units of 1% of the screen height (capped, see unit()); size is the diameter in the same units.
const SYS = [['pause', 'tr', 42, 8, 12.5], ['map', 'tr', 42, 22, 12.5], ['camera', 'tr', 42, 36, 12.5]];
export const LAYOUTS = {
  ship: [...SYS, ['fire', 'br', 17, 31, 22], ['ads', 'br', 24, 9, 13], ['weapon', 'br', 39, 9, 13], ['launchSub', 'br', 39, 24, 13], ['thrUp', 'br', 54, 36.5, 13], ['thrDown', 'br', 54, 22, 13],
    ['g1', 'br', 54, 51, 13], ['g2', 'br', 39, 51, 13], ['g3', 'br', 24, 51, 13], ['g4', 'br', 9, 51, 13]],
  sub: [...SYS, ['fire', 'br', 17, 31, 22], ['ads', 'br', 24, 9, 13], ['use', 'br', 39, 24, 13], ['returnShip', 'br', 39, 39, 13], ['rise', 'br', 54, 39, 13], ['dive', 'br', 54, 24, 13],
    ['periscope', 'br', 9, 54, 13], ['ping', 'br', 24, 54, 13]],
  jet: [...SYS, ['thr', 'br', 8, 38, 12.5], ['fire', 'br', 31, 31, 22], ['gear', 'br', 22, 9, 13], ['flares', 'br', 37, 9, 13], ['weapon', 'br', 53, 22, 13], ['lock', 'br', 53, 36.5, 13],
    ['use', 'br', 23, 51, 13], ['cloak', 'br', 38, 51, 13], ['ads', 'br', 53, 51, 13]],
  heli: [...SYS, ['coll', 'br', 8, 38, 12.5], ['fire', 'br', 31, 31, 22], ['ads', 'br', 22, 9, 13], ['flares', 'br', 37, 9, 13], ['weapon', 'br', 53, 24, 13], ['use', 'br', 53, 39, 13]],
  soldier: [...SYS, ['fire', 'br', 17, 31, 22], ['ads', 'br', 24, 9, 13], ['crouch', 'br', 39, 9, 13], ['jump', 'br', 39, 24, 13], ['sprint', 'br', 54, 24, 13], ['use', 'br', 39, 37.5, 13],
    ['takeControls', 'br', 54, 39, 13], ['reload', 'br', 9, 51, 13], ['shield', 'br', 24, 51, 13], ['weapon', 'br', 39, 51, 13], ['light', 'br', 54, 52.5, 13],
    ['melee', 'br', 9, 9, 13], ['inspect', 'br', 54, 9, 13], ['prone', 'br', 84, 39, 13], ['leanR', 'br', 69, 39, 13], ['leanL', 'br', 69, 54, 13]],
};
export const CLASS_NAMES = { ship: 'Ship', sub: 'Submarine', jet: 'Plane', heli: 'Helicopter', soldier: 'Marine' };
// how the joystick reads for each class: ships and submarines need a firm push for the throttle, so steering does not nudge it
const STICKS = { ship: { yDead: 0.5 }, sub: { yDead: 0.5 }, jet: {}, heli: {}, soldier: {} };
// what a turret-group button is called: a weapon may give its own `short` in WEAPONS; else these, else its calibre or first word
const SHORT = { mg: 'MG', ciws: 'AA GUN', sam: 'SAM', chin: 'GUN', aam_ir: 'HEAT', aam_rad: 'RADAR', agm: 'MISSILE', torpedo: 'TORPEDO' };
const shortName = (key) => { const d = WEAPONS[key]; if (!d) return ''; const m = /^[\d.]+ ?(mm|kg)/i.exec(d.name); return d.short || SHORT[key] || (m ? m[0].toUpperCase() : d.name.split(' ')[0].toUpperCase()); };
const USE_WORD = { GET: 'GET OUT', CAST: 'CAST OFF', MAN: 'MAN GUN' };
const PROMPT = { E: 'USE', T: 'FLY', U: 'SUB', B: 'SHIP', Shift: 'THROTTLE', W: 'COLLECTIVE' };

let layer = null, stickEl = null, knobEl = null, tipEl = null, klass = '', unitRef = null, rows = [], accT = 1, shown = false, W = 1, H = 1, U = 3.6;
const ptrs = new Map(); // pointerId -> { role: 'stick' | 'look' | 'btn' | 'fire' | 'slider', ... }
const gy = { on: false, asked: false, q: null, dx: 0, dy: 0 };
const hap = { hitT: 0, hp: 0, unit: null, fireT: 0 };
const ed = { on: false, klass: 'ship', sel: '', drag: null };

const unit = () => Math.min(H, 480) / 100;
const lookGain = () => (2.6 / Math.max(W, 560)) * store.opts.sens; // radians a pixel: a swipe across the screen is about 150 degrees
function ctx() { const u = player.unit, p = player.prompt || '', k = new Set(); p.replace(/<kbd>(\w+)<\/kbd>/g, (m, a) => { k.add(a); return m; }); return { u, keys: player.keys || [], prompt: p, k }; }

function spec(kl, id) { const r = LAYOUTS[kl].find((x) => x[0] === id), o = (store.layouts[kl] || {})[id] || {}; return { a: o.a || r[1], x: o.x ?? r[2], y: o.y ?? r[3], s: r[4], k: o.k || 1 }; }
function centre(p) { return [p.a[1] === 'r' ? W - p.x * U : p.x * U, p.a[0] === 'b' ? H - p.y * U : p.y * U]; }
function placeRow(r) {
  const p = spec(r.kl, r.id), d = Math.max(44, p.s * p.k * U), st = r.el.style, len = r.c.type === 'slider' ? r.c.len * p.k * U : d;
  let [cx, cy] = centre(p); cx = clamp(cx, d / 2, Math.max(d / 2, W - d / 2)); cy = clamp(cy, len / 2, Math.max(len / 2, H - len / 2)); // always whole on the screen, whatever phone the layout was made on
  r.d = d; r.cx = cx; r.cy = cy;
  if (r.c.type === 'slider') { r.len = len; st.width = d + 'px'; st.height = len + 'px'; st.left = cx - d / 2 + 'px'; st.top = cy - len / 2 + 'px'; }
  else { st.width = st.height = d + 'px'; st.left = cx - d / 2 + 'px'; st.top = cy - d / 2 + 'px'; st.fontSize = Math.max(8, d * 0.19) + 'px'; }
}
function measure() { if (!layer) return; W = layer.clientWidth || innerWidth; H = layer.clientHeight || innerHeight; U = unit(); layer.style.setProperty('--tb-r', Math.max(40, 13 * U) + 'px'); for (const r of rows) placeRow(r); placeRadar(); }
function placeRadar() { const z = layer && layer.querySelector('.tb-radar'), rd = el('h-radar'); if (!z || !rd) return; const a = rd.getBoundingClientRect(), b = layer.getBoundingClientRect(); z.style.left = a.left - b.left + 'px'; z.style.top = a.top - b.top + 'px'; z.style.width = a.width + 'px'; z.style.height = a.height + 'px'; z.hidden = !a.width || ed.on; }

// build the controls of one unit class (edit: every control of the class is shown, for the customise screen)
function build(kl, edit) {
  releaseAll(); klass = kl; rows = [];
  layer.innerHTML = '<div class="tb-zone l"><span>MOVE<br><small>thumb anywhere on this side</small></span></div><div class="tb-zone r"><span>LOOK AND AIM<br><small>drag anywhere on this side</small></span></div><div class="tb-stick" hidden><i></i></div><div class="tb-radar" hidden></div>';
  stickEl = layer.querySelector('.tb-stick'); knobEl = stickEl.firstChild;
  for (const row of LAYOUTS[kl]) {
    const id = row[0], c = CONTROLS[id];
    if (edit && c.future && c.future(null)) continue;
    const d = document.createElement('div'); d.dataset.tb = id; d.setAttribute('role', 'button'); d.setAttribute('aria-label', c.label || id);
    if (c.type === 'slider') { d.className = 'tb tb-slider s-' + c.mode; d.innerHTML = `<i class="trk"></i>${c.mode === 'thr' ? '<i class="ab">AB</i>' : '<i class="mid"></i>'}<b class="hdl"></b><span>${c.label}</span>`; }
    else { d.className = 'tb' + (c.type === 'fire' ? ' tb-fire' : '') + (c.sys ? ' tb-sys' : ''); d.innerHTML = (c.group !== undefined ? `<em>${c.group + 1}</em>` : svg(ICON[c.icon])) + `<span>${c.label || (edit && c.group !== undefined ? 'GROUP' : '')}</span>`; }
    layer.appendChild(d); rows.push({ id, kl, c, el: d, on: false, vis: true, txt: null });
  }
  layer.classList.toggle('edit', !!edit); layer.style.setProperty('--tb-op', store.opts.opacity);
  measure(); accT = 1;
}

// ---- letting go ----
function releaseRow(r) { const c = r.c; if (c.type === 'hold') input.act(c.act, false); else if (c.type === 'fire') input.tlmb = false; r.el.classList.remove('down'); }
function setToggle(r, on) { r.on = on; r.el.classList.toggle('on', on); if (r.c.act === 'rmb') input.trmb = on; else input.act(r.c.act, on); if (r.c.act === 'map') layer.classList.toggle('map-open', on); }
function releaseAll() {
  for (const r of rows) { if (r.c.type === 'toggle' && r.on) setToggle(r, false); else releaseRow(r); }
  ptrs.clear(); input.fingers = 0; input.releaseTouch(); if (stickEl) stickEl.hidden = true;
}
function buzz(ms) { if (store.opts.haptics && navigator.vibrate && input.mode === 'touch' && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(ms); } catch { /* ignore */ } } }

// ---- pointers ----
function rowOf(t) { const d = t && t.closest && t.closest('.tb'); return d ? rows.find((r) => r.el === d) : null; }
function isTouch(e) { return e.pointerType === 'touch' || e.pointerType === 'pen'; }
function down(e) {
  if (ed.on) return editDown(e);
  if (!shown || ptrs.has(e.pointerId)) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const r = rowOf(e.target), b = layer.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  let p = null;
  if (r) {
    const c = r.c; p = { role: 'btn', r, x: e.clientX, y: e.clientY };
    if (c.type === 'hold') { input.act(c.act, true); r.el.classList.add('down'); }
    else if (c.type === 'tap') { if (c.act === 'wheel') input.wheel += 1; else input.hitAct(c.act); flash(r); }
    else if (c.type === 'toggle') setToggle(r, !r.on);
    else if (c.type === 'call') { flash(r); c.fn(touch); }
    else if (c.type === 'fire') { p.role = 'fire'; input.tlmb = true; input.lmbHit = true; r.el.classList.add('down'); hap.fireT = 0; }
    else if (c.type === 'slider') { p.role = 'slider'; slide(r, e.clientY); }
    buzz(c.type === 'fire' ? 14 : 8);
  } else if (e.target.closest && e.target.closest('.tb-radar')) { hud.radarTap(); buzz(6); p = { role: 'none' }; }
  else if (isTouch(e)) {
    const has = (role) => { for (const q of ptrs.values()) if (q.role === role) return true; return false; };
    if (x < W * 0.45 && !has('stick')) { p = { role: 'stick', ox: x, oy: y }; stickEl.hidden = false; stickEl.style.transform = `translate(${x}px, ${y}px)`; knobEl.style.transform = ''; input.stickOn = true; input.sx = input.sy = 0; }
    else if (!has('look')) p = { role: 'look', x: e.clientX, y: e.clientY };
    else p = { role: 'none' };
  }
  if (!p) return;
  ptrs.set(e.pointerId, p); if (isTouch(e)) input.fingers++; p.touch = isTouch(e);
  if (e.cancelable) e.preventDefault(); // (also stops the browser making up mouse events for this finger)
  try { layer.setPointerCapture(e.pointerId); } catch { /* a made-up pointer in a test */ }
}
function move(e) {
  if (ed.on) return editMove(e);
  const p = ptrs.get(e.pointerId); if (!p) return;
  if (p.role === 'stick') {
    const b = layer.getBoundingClientRect(), R = Math.max(40, 13 * U), S = STICKS[klass] || {};
    let dx = e.clientX - b.left - p.ox, dy = e.clientY - b.top - p.oy; const d = Math.hypot(dx, dy);
    if (d > R) { p.ox += dx * (1 - R / d); p.oy += dy * (1 - R / d); dx *= R / d; dy *= R / d; stickEl.style.transform = `translate(${p.ox}px, ${p.oy}px)`; } // the base follows a thumb that slides past the rim
    knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
    const dz = (v, z) => (Math.abs(v) <= z ? 0 : Math.sign(v) * (Math.abs(v) - z) / (1 - z));
    input.sx = dz(dx / R, 0.12); input.sy = dz(-dy / R, S.yDead || 0.12);
  } else if (p.role === 'look' || p.role === 'fire') {
    const g = lookGain() * assist.slow; input.tx += (e.clientX - p.x) * g; input.ty += (e.clientY - p.y) * g; p.x = e.clientX; p.y = e.clientY; assist.moved = 0.35;
  } else if (p.role === 'slider') slide(p.r, e.clientY);
}
function up(e) {
  if (ed.on) return editUp(e);
  const p = ptrs.get(e.pointerId); if (!p) return; ptrs.delete(e.pointerId); if (p.touch) input.fingers = Math.max(0, input.fingers - 1);
  if (p.role === 'stick') { input.sx = input.sy = 0; input.stickOn = false; stickEl.hidden = true; }
  else if (p.role === 'slider') { if (p.r.c.mode === 'thr') input.thr = null; }
  else if (p.r) releaseRow(p.r);
}
function flash(r) { r.el.classList.add('down'); setTimeout(() => r.el.classList.remove('down'), 130); }
// sliders. Plane throttle: the bottom is idle, the mark near the top is 100%, above it the afterburner (fighter).
// Helicopter collective: the middle holds height, up climbs, down descends; it stays where it is left.
const AB_ZONE = 0.14;
function slide(r, clientY) {
  const b = r.el.getBoundingClientRect(), v = clamp(1 - (clientY - b.top) / b.height, 0, 1);
  if (r.c.mode === 'thr') { input.thr = clamp(v / (1 - AB_ZONE), 0, 1); input.ab = v > 1 - AB_ZONE * 0.6; const u = player.unit; if (u && u.kind === 'jet') u.ctl.throttle = input.thr; } // (set at once too: a quick tap can be over before the next frame)
  else { const c = (v - 0.5) * 2; input.coll = Math.abs(c) < 0.14 ? 0 : clamp((c - Math.sign(c) * 0.14) / 0.8, -1, 1); }
}
function drawSlider(r, u) {
  let v; if (r.c.mode === 'thr') v = input.ab && u.ctl.throttle >= 0.99 ? 1 : clamp(u.ctl.throttle, 0, 1) * (1 - AB_ZONE);
  else v = 0.5 + (input.coll ? Math.sign(input.coll) * (0.14 + Math.abs(input.coll) * 0.8) : 0) / 2;
  const t = (1 - v) * 100; if (r.txt !== t) { r.txt = t; r.el.querySelector('.hdl').style.top = t.toFixed(1) + '%'; }
  if (r.c.mode === 'thr') { const ab = u.type === 'fighter'; if (r.ab !== ab) { r.ab = ab; r.el.querySelector('.ab').hidden = !ab; } }
}

// ---- aim assist (touch only, off by default): slower near a target, and a slight pull toward it while the thumb is aiming ----
const assist = { slow: 1, moved: 0 };
function aimAssist(dt, u) {
  assist.slow = 1; assist.moved = Math.max(0, assist.moved - dt);
  if (!store.opts.assist || !(u.kind === 'ship' || u.kind === 'sub' || u.kind === 'soldier') || !u.alive) return;
  const t = player.aimTarget; if (!t || !t.alive) return;
  assist.slow = 0.55;
  if (assist.moved <= 0) return; // it never aims by itself: only while a finger is moving the view
  const cam = gfx.camera, v = aimV.copy(t.pos); if (t.kind === 'ship') v.y += 2; else if (t.kind === 'soldier') v.y += 1.1; v.project(cam);
  if (v.z > 1 || Math.abs(v.x) > 0.3 || Math.abs(v.y) > 0.3) return;
  const vf = (cam.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * cam.aspect), k = Math.min(1, dt * 1.5), zk = 1 - player.zoom * 0.7 || 1;
  input.tx += (v.x * hf * k) / zk; input.ty -= ((v.y * vf * k) / zk) * (save.settings.invertY ? -1 : 1);
}
let aimV = null;

// ---- gyro aiming (off by default): tilting the phone turns the view by the same angle ----
function quat(a, b, g) { // device orientation (degrees, Z-X'-Y'') -> quaternion
  const k = Math.PI / 360, cz = Math.cos(a * k), sz = Math.sin(a * k), cx = Math.cos(b * k), sx = Math.sin(b * k), cy = Math.cos(g * k), sy = Math.sin(g * k);
  return [cz * sx * cy - sz * cx * sy, cz * cx * sy + sz * sx * cy, cz * sx * sy + sz * cx * cy, cz * cx * cy - sz * sx * sy]; // x, y, z, w
}
function onOrient(e) {
  if (e.alpha === null || e.beta === null || e.gamma === null) return;
  const q = quat(e.alpha, e.beta, e.gamma), p = gy.q; gy.q = q; if (!p) return;
  // the turn since the last reading, about the device's own axes (x: to its right, y: to its top, z: out of the screen)
  let w = p[3] * q[3] + p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  let rx = p[3] * q[0] - p[0] * q[3] - p[1] * q[2] + p[2] * q[1], ry = p[3] * q[1] + p[0] * q[2] - p[1] * q[3] - p[2] * q[0];
  if (w < 0) { rx = -rx; ry = -ry; } rx *= 2; ry *= 2;
  if (Math.abs(rx) > 0.5 || Math.abs(ry) > 0.5) return; // a jump (the sensor waking up): not a turn of the hand
  const a = (((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  gy.dx -= s * rx + c * ry;   // about the screen's up axis: turning left is a look to the left
  gy.dy -= c * rx - s * ry;   // about the screen's right axis: tipping the top back is a look up
}
function gyroListen(on) { if (on === gy.on) return; gy.on = on; gy.q = null; gy.dx = gy.dy = 0; if (on) addEventListener('deviceorientation', onOrient); else removeEventListener('deviceorientation', onOrient); }

export const touch = {
  app: null, opts: store.opts, LAYOUTS, CONTROLS,
  get supported() { return input.hasTouch; },
  get hapticsOk() { return typeof navigator.vibrate === 'function'; },
  get gyroOk() { return typeof DeviceOrientationEvent !== 'undefined'; },
  init(app) {
    this.app = app; load();
    layer = document.createElement('div'); layer.id = 'touch'; layer.hidden = true;
    const ui = el('ui'); ui.insertBefore(layer, el('screens'));
    tipEl = null; aimV = player.aimPoint.clone();
    layer.addEventListener('pointerdown', down);
    addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    addEventListener('blur', () => { if (!ed.on) releaseAll(); }); addEventListener('resize', () => setTimeout(measure, 60));
    document.addEventListener('visibilitychange', () => { if (document.hidden && !ed.on) releaseAll(); });
    input.onMode = () => this.sync();
    // on touch the prompts name the on-screen buttons, not keys
    hud.promptFilter = (html) => (input.mode === 'touch' ? html.replace(/<kbd>(\w+)<\/kbd>/g, (m, k) => (PROMPT[k] ? `<kbd class="tk">${PROMPT[k]}</kbd>` : m)).replace('Hold <kbd class="tk">THROTTLE</kbd> to full throttle', 'Push the <kbd class="tk">THROTTLE</kbd> slider to the top').replace('Hold <kbd class="tk">COLLECTIVE</kbd> to spin up', 'Raise the <kbd class="tk">COLLECTIVE</kbd> slider to spin up') : html);
    this.sync();
    // gyro left on from an earlier visit: iPhones want to be asked again, and only from a tap
    if (store.opts.gyro) { if (this.gyroNeedsAsk) addEventListener('pointerup', () => this.setGyro(true), { once: true }); else gyroListen(true); }
  },
  sync() { document.documentElement.classList.toggle('touch-on', input.mode === 'touch'); accT = 1; },
  // once a frame, before the player's controls are read
  update(dt) {
    if (ed.on) return;
    const st = this.app.state, u = player.unit, want = input.mode === 'touch' && (st === 'battle' || st === 'dead') && !!u;
    if (want !== shown) { shown = want; layer.hidden = !want; if (!want) { releaseAll(); unitRef = null; input.coll = 0; input.ab = false; } }
    if (!want) return;
    if (u !== unitRef || u.kind !== klass) { unitRef = u; input.coll = 0; input.ab = false; build(u.kind, false); }
    if (input.ab && u.kind === 'jet' && u.ctl.throttle < 0.99) input.ab = false;
    // gyro and aim assist feed the look
    if (gy.on && st === 'battle') { input.tx += gy.dx; input.ty += gy.dy * (save.settings.invertY ? -1 : 1); } gy.dx = gy.dy = 0;
    aimAssist(dt, u);
    this.haptics(dt, u);
    for (const r of rows) if (r.c.type === 'slider' && r.vis) drawSlider(r, u);
    accT += dt; if (accT < 0.1) return; accT = 0;
    const c = ctx();
    for (const r of rows) {
      const k = r.c, vis = (u.alive || !!k.sys) && (!k.when || !!k.when(c));
      if (vis !== r.vis) { r.vis = vis; r.el.hidden = !vis; if (!vis) { if (k.type === 'toggle' && r.on) setToggle(r, false); else releaseRow(r); } }
      if (!vis) continue;
      if (k.group !== undefined) { // a turret group: named after its weapon, lit while it is the one in hand
        const key = c.keys[k.group], t = shortName(key); if (r.txt !== t) { r.txt = t; r.el.lastChild.textContent = t; } r.el.classList.toggle('on', u.selKey === key);
      } else if (k.lit) r.el.classList.toggle('on', !!k.lit(c));
      else if (k.type === 'fire') { const ic = u.kind === 'sub' ? 'torpedo' : 'fire'; if (r.txt !== ic) { r.txt = ic; r.el.innerHTML = svg(ICON[ic]) + `<span>${u.kind === 'sub' ? 'TORPEDO' : 'FIRE'}</span>`; } }
      else if (k.act === 'use') { const m = /<kbd>E<\/kbd>\s*([A-Za-z]+)/.exec(c.prompt), w = m ? m[1].toUpperCase() : 'USE', t = USE_WORD[w] || w; if (r.txt !== t) { r.txt = t; r.el.lastChild.textContent = t; } }
    }
    if (!this._rz || this._rz !== el('h-radar').offsetWidth) { this._rz = el('h-radar').offsetWidth; placeRadar(); }
  },
  // vibration: a tick on our own hits, a thump when we are hit, a light rattle while the trigger is held
  haptics(dt, u) {
    if (!store.opts.haptics || !navigator.vibrate) return;
    const h = world.hits; if (h.t !== hap.hitT) { hap.hitT = h.t; if (world.t - h.t < 0.3) buzz(h.big ? 28 : 12); }
    const veh = u.kind === 'soldier' && u.aboard ? u.aboard : u;
    if (hap.unit !== veh) { hap.unit = veh; hap.hp = veh.hp; } else if (veh.hp < hap.hp - 0.5) { buzz(Math.min(90, 25 + (hap.hp - veh.hp) * 0.4)); } hap.hp = veh.hp;
    if (input.tlmb && player.lmb) { hap.fireT -= dt; if (hap.fireT <= 0) { hap.fireT = 0.16; buzz(9); } }
  },
  // the LOCK button: take the next guided missile in hand (the lock itself is made by holding the target near the nose)
  nextMissile() { const u = player.unit, keys = (player.keys || []).filter((k) => WEAPONS[k] && WEAPONS[k].type === 'missile'); if (!u || !keys.length) return; u.selKey = keys[(keys.indexOf(u.selKey) + 1) % keys.length]; },
  // ---- options (Settings) ----
  setOpt(k, v) { store.opts[k] = v; write(); if (k === 'opacity' && layer) layer.style.setProperty('--tb-op', v); },
  get gyroNeedsAsk() { return typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function'; },
  // returns a promise of true (listening) or false (refused or not there); on iPhones this must run inside a tap
  setGyro(on) {
    if (!on) { store.opts.gyro = false; write(); gyroListen(false); return Promise.resolve(false); }
    const ok = () => { store.opts.gyro = true; write(); gyroListen(true); return true; }, no = () => { store.opts.gyro = false; write(); gyroListen(false); return false; };
    if (!this.gyroOk) return Promise.resolve(no());
    if (this.gyroNeedsAsk) { try { return DeviceOrientationEvent.requestPermission().then((s) => (s === 'granted' ? ok() : no()), no); } catch { return Promise.resolve(no()); } }
    return Promise.resolve(ok());
  },
  // ---- Customize controls ----
  customizeHtml() {
    return `<div class="screen cz"><div class="panel czp"><div class="seg czk">${Object.keys(CLASS_NAMES).map((k) => `<button data-czk="${k}" class="${ed.klass === k ? 'on' : ''}">${CLASS_NAMES[k]}</button>`).join('')}</div>
      <div class="czr"><label>Opacity <input type="range" data-cz="opacity" min="0.25" max="1" step="0.05" value="${store.opts.opacity}"></label><label>Size <input type="range" data-cz="size" min="0.7" max="1.8" step="0.05" value="1" disabled></label></div>
      <p class="czn" id="cz-note">Drag a button to move it. Drag its corner handle, pinch it, or use Size to resize it.</p>
      <div class="actions"><button class="btn small" data-czreset>Reset to default</button><button class="btn primary small" data-back>Done</button></div></div></div>`;
  },
  customizeOpen(kl) {
    if (kl) ed.klass = kl; else if (!ed.on && player.unit && this.app.state === 'paused') ed.klass = player.unit.kind;
    ed.on = true; ed.sel = ''; ed.drag = null; shown = false; unitRef = null; layer.hidden = false; build(ed.klass, true);
    document.documentElement.classList.add('customizing');
  },
  customizeClose() { if (!ed.on) return; ed.on = false; layer.hidden = true; layer.classList.remove('edit'); document.documentElement.classList.remove('customizing'); klass = ''; rows = []; layer.innerHTML = ''; write(); },
  customizeSet(k, v) {
    if (k === 'opacity') return this.setOpt('opacity', v);
    if (k === 'size' && ed.sel) { editSave(ed.sel, { k: v }); placeRow(rows.find((r) => r.id === ed.sel)); placeHandle(); }
  },
  customizeReset() { delete store.layouts[ed.klass]; write(); ed.sel = ''; build(ed.klass, true); syncSize(); },
  get editing() { return ed.on; },
  // (checks) where a control is on the screen now, and the state the layer is in
  rect(id) { const r = rows.find((x) => x.id === id); if (!r) return null; const b = r.el.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height, hidden: r.el.hidden, on: r.on }; },
  get state() { return { shown, klass, mode: input.mode, rows: rows.map((r) => r.id + (r.el.hidden ? '-' : '')), fingers: input.fingers, gyro: gy.on, edit: ed.on, sel: ed.sel }; },
  spec, _store: store,
  _gyro: gyroListen, // (checks) listen to the motion sensor without asking, where a made-up reading is all there is
};

// ---- editing: drag to move, the corner handle or a pinch to resize ----
function editSave(id, o) { const L = store.layouts[ed.klass] || (store.layouts[ed.klass] = {}); L[id] = { ...spec(ed.klass, id), ...L[id], ...o }; delete L[id].s; }
function placeHandle() { let h = layer.querySelector('.tb-h'); const r = rows.find((x) => x.id === ed.sel); if (!r) { if (h) h.remove(); return; } if (!h) { h = document.createElement('div'); h.className = 'tb-h'; layer.appendChild(h); } const hw = r.c.type === 'slider' ? r.d / 2 : r.d * 0.36, hh = r.c.type === 'slider' ? r.len / 2 : r.d * 0.36; h.style.left = r.cx - hw + 'px'; h.style.top = r.cy - hh + 'px'; }
function syncSize() { const s = document.querySelector('[data-cz="size"]'); if (!s) return; s.disabled = !ed.sel; if (ed.sel) s.value = spec(ed.klass, ed.sel).k; const n = el('cz-note'); if (n) n.textContent = ed.sel ? `${CONTROLS[ed.sel].label || (CONTROLS[ed.sel].group !== undefined ? 'Turret group ' + (CONTROLS[ed.sel].group + 1) : 'Pause')}: drag to move, drag the corner handle or pinch to resize.` : 'Drag a button to move it. Drag its corner handle, pinch it, or use Size to resize it.'; }
function select(id) { ed.sel = id; for (const r of rows) r.el.classList.toggle('sel', r.id === id); placeHandle(); syncSize(); }
function editDown(e) {
  const b = layer.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
  if (e.target.classList && e.target.classList.contains('tb-h') && ed.sel) { const r = rows.find((q) => q.id === ed.sel); ed.drag = { id: e.pointerId, mode: 'size', r, d0: Math.max(12, Math.hypot(x - r.cx, y - r.cy)), k0: spec(ed.klass, r.id).k }; }
  else {
    const r = rowOf(e.target);
    if (ed.drag && ed.drag.mode === 'move' && e.pointerId !== ed.drag.id) { const q = ed.drag.r; ed.drag = { ...ed.drag, mode: 'pinch', id2: e.pointerId, x2: x, y2: y, d0: Math.max(12, Math.hypot(x - ed.drag.px, y - ed.drag.py)), k0: spec(ed.klass, q.id).k }; return; } // a second finger: pinch
    if (!r) { select(''); return; }
    select(r.id); ed.drag = { id: e.pointerId, mode: 'move', r, dx: x - r.cx, dy: y - r.cy, px: x, py: y };
  }
  if (e.cancelable) e.preventDefault(); try { layer.setPointerCapture(e.pointerId); } catch { /* a made-up pointer */ }
}
function editMove(e) {
  const g = ed.drag; if (!g || (e.pointerId !== g.id && e.pointerId !== g.id2)) return;
  const b = layer.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, r = g.r;
  if (g.mode === 'move') {
    g.px = x; g.py = y; const hw = r.d / 2, hh = (r.c.type === 'slider' ? r.len : r.d) / 2, cx = clamp(x - g.dx, hw, W - hw), cy = clamp(y - g.dy, hh, H - hh);
    const a = (cy > H / 2 ? 'b' : 't') + (cx > W / 2 ? 'r' : 'l'); // kept relative to the nearest corner of the safe area, so it survives another phone
    editSave(r.id, { a, x: +((a[1] === 'r' ? W - cx : cx) / U).toFixed(2), y: +((a[0] === 'b' ? H - cy : cy) / U).toFixed(2) });
  } else {
    if (g.mode === 'pinch') { if (e.pointerId === g.id) { g.px = x; g.py = y; } else { g.x2 = x; g.y2 = y; } }
    const d = g.mode === 'pinch' ? Math.hypot(g.x2 - g.px, g.y2 - g.py) : Math.hypot(x - r.cx, y - r.cy);
    editSave(r.id, { k: +clamp(g.k0 * d / g.d0, 0.7, 1.8).toFixed(2) }); syncSize();
  }
  placeRow(r); placeHandle();
}
function editUp(e) { const g = ed.drag; if (!g || (e.pointerId !== g.id && e.pointerId !== g.id2)) return; ed.drag = null; write(); }
