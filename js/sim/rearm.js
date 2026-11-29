// Rearming. Jets, helicopters and submarines carry a fixed load; when it is gone they have to go back for more:
//   jets        trap on their own side's carrier (the recon plane, which has no weapons, refuels there)
//   helicopters land on a friendly ship that has a helipad (the carrier, anywhere on its deck, or a Super Destroyer)
//   submarines  reload their tubes from the torpedoes they carry; when those are gone they dock with a friendly ship
// The work takes time. While it runs the unit has `service = { t, total, host, label }` and stays where it is; when it
// ends the unit is fully loaded, and an aircraft is repaired too. Leaving early (lifting off, casting off) throws the
// work away. Ships do not rearm: their mounts have big magazines of their own (see Mount in weapons.js).
// Crews of both sides follow the same rules (js/sim/ai.js).
import { world } from '../world/world.js';
import { V3, clamp } from '../core/util.js';
import { crew } from './crew.js';

// seconds for the work, [nearly full, completely empty]
export const TIMES = { jet: [20, 40], heli: [15, 30], sub: [10, 30] };
const _l = new V3();

/** how much of its full load a unit is missing: 0 (full) to 1 (everything gone). Damage to an aircraft counts too. */
export function missing(u) {
  let have = 0, full = 0;
  if (u.fw) for (const k in u.fw) { const w = u.fw[k], f = w.def.ammo; if (f) { full++; have += clamp(w.ammo / f, 0, 1); } }
  if (u.isAir && u.mounts) for (const m of u.mounts) if (m.full !== Infinity) { full++; have += clamp(m.rounds() / m.full, 0, 1); }
  if (u.def.flares) { full += 0.5; have += 0.5 * clamp(u.flares / u.def.flares, 0, 1); }
  if (u.tubes) { const tb = u.tubes; full++; have += clamp((tb.ready + tb.stock) / (tb.def.tubes + tb.def.stock), 0, 1); }
  let miss = full ? 1 - have / full : 0;
  if (u.isAir && u.hp < u.maxHp) miss = Math.max(miss, 0.2 + 0.8 * (1 - u.hp / u.maxHp));
  return clamp(miss, 0, 1);
}

/** start the work if anything is missing. Returns the service, or null when the unit is already full. */
export function begin(u, host, label) {
  const m = missing(u); if (m < 0.01) return null;
  const [a, b] = TIMES[u.kind] || TIMES.heli;
  u.service = { t: 0, total: a + (b - a) * m, host, label };
  // the deck crew walk over to an aircraft and stand by it while they work
  if (u.isAir && host && host.crewList) { host.toLocal(u.pos, _l); crew.attend(host, _l.x, _l.z, Math.max(3.5, (u.dims.span || 10) * 0.42), u.service.total, u.kind === 'jet' ? 4 : 3); }
  return u.service;
}
/** advance the work. True on the step it finishes (the unit has just been reloaded). */
export function tick(u, dt) {
  const s = u.service; if (!s) return false;
  if (!s.host || !s.host.alive) { u.service = null; return false; }
  s.t += dt; if (s.t < s.total) return false;
  u.service = null; u.rearm(); return true;
}
export const left = (u) => (u.service ? Math.max(0, u.service.total - u.service.t) : 0);

/** the first thing this unit has run out of (a weapon key, or 'flares'), or null. For a submarine: tubes and store both empty. */
export function emptyKey(u) {
  if (u.tubes) return u.tubes.ready <= 0 && u.tubes.stock <= 0 ? 'torpedo' : null;
  if (u.fw) for (const k in u.fw) if (u.fw[k].def.ammo && u.fw[k].ammo <= 0) return k;
  if (u.isAir && u.mounts) for (const m of u.mounts) if (m.full !== Infinity && m.rounds() <= 0) return m.key;
  if (u.isAir && u.def.flares && u.flares <= 0) return 'flares';
  return null;
}

/** the nearest place this unit can rearm: { ship, pos (world, a new vector), d, busy } or null when there is none left.
 *  busy: a dock that holds another submarine which will cast off to make way (see makeWay). A free dock always wins. */
export function spot(u) {
  let best = null, bd = Infinity;
  const take = (ship, local, busy = false) => { const p = ship.toWorld(local, new V3()), d = Math.hypot(p.x - u.pos.x, p.z - u.pos.z) + (busy ? 1e6 : 0); if (d < bd) { bd = d; best = { ship, pos: p, d: d - (busy ? 1e6 : 0), busy }; } };
  if (u.kind === 'jet') { const cv = world.carriers[u.nation]; if (cv && cv.alive) take(cv, cv.model.landing.touch); return best; }
  for (const s of world.units) {
    if (!s.alive || s.kind !== 'ship' || s.nation !== u.nation) continue;
    if (u.kind === 'heli') { for (const h of s.model.helipads || []) take(s, h.pos); }
    else if (u.kind === 'sub') {
      const dk = s.model.dock; if (!dk || (dk.only && dk.only !== u.type)) continue;
      if (!s.docked || s.docked === u) take(s, dk.pos); else if (s.docked.ai && !s.isPlayer) take(s, dk.pos, true);   // a submarine with its own crew can cast off
    }
  }
  return best;
}
/** A submarine coming to a dock for torpedoes: a ship under its own crew slows right down so it can be caught, and a
 *  submarine sitting in that dock is asked to cast off (it does once its own restocking is done). */
export function makeWay(sp, u) {
  if (!sp || !u || u.kind !== 'sub') return;
  if (sp.d < 2500 && !sp.ship.isPlayer) sp.ship.slowFor = world.t + 3;
  if (sp.busy && sp.d < 1500 && sp.ship.docked) sp.ship.docked.makeWay = true;
}

/** Why the deck crew are not starting work on a landed helicopter: '' (they may start), or the first rule that is not met.
 *  The one test of "may rearming start" (js/sim/heli.js asks it every step a helicopter is down; the landing log quotes it). */
export function heliBlock(u) {
  const s = u.on;
  if (!s) return 'not on a ship';
  if (s.nation !== u.nation) return 'not a friendly ship';
  if (!s.model.helipads || !s.model.helipads.length) return 'this ship has no helipad';
  if (u.ctl.collective > 0.05) return 'the pilot is pulling up to lift off';   // (not "the rotor is still turning": a rotor left spinning on the deck used to keep the deck crew away for good)
  if (missing(u) < 0.01) return 'nothing to rearm or repair';
  return '';
}

// ---- landing log (a developer check: dev.rearmLog() in js/debug.js) --------------------------------------------------------
// One entry per helicopter touchdown, the newest LOG.max kept: who flew it, where it came down relative to the nearest pad,
// how fast, what the "may rearming start" test said, and when the work started and ended. It is off until dev.rearmLog()
// is first called, so in normal play it costs one test of LOG.on per touchdown and nothing while a helicopter sits on a deck.
export const LOG = { on: false, max: 80, n: 0, list: [] };
const r1 = (v) => Math.round(v * 10) / 10;
/** a helicopter has just come down (call before it is put on the deck: its speeds are still the ones it arrived with).
 *  surf: what surfaceBelow found; crash: why it broke up instead of landing, if it did */
export function logTouchdown(u, surf, crash = '') {
  if (!LOG.on) return;
  const ship = surf.type === 'deck' ? surf.ship : null, t = Math.round(world.t * 100) / 100;
  const e = { n: ++LOG.n, id: u.id, t, unit: `${u.nation} ${u.type} ${u.name}`, by: u.isPlayer ? (u.pilot ? 'player (marine pilot)' : 'player') : u.ai ? 'crew' : 'nobody',
    where: ship ? `${ship.nation} ${ship.type} ${ship.name}` : surf.type, pad: -1, dx: null, dz: null, dist: null, r: null, onPad: false,
    speed: r1(Math.hypot(u.vel.x, u.vel.z)), rel: null, vy: r1(u.vel.y), dy: null, sink: r1(surf.y - (u.pos.y - u.model.gearHeight)),
    rpm: r1(u.rpm), missing: Math.round(missing(u) * 100) / 100, block: '', start: null, wait: null, end: null, left: null, result: crash ? 'crashed: ' + crash : '' };
  if (ship) {
    // speed over the deck: the deck under it moves with the ship and swings round her centre as she turns
    const w = ship.yawRate || 0, rx = u.pos.x - ship.pos.x, rz = u.pos.z - ship.pos.z;
    e.rel = r1(Math.hypot(u.vel.x - ship.vel.x - w * rz, u.vel.z - ship.vel.z + w * rx)); ship.toLocal(u.pos, _l);
    (ship.model.helipads || []).forEach((h, i) => { const d = Math.hypot(_l.x - h.pos.x, _l.z - h.pos.z); if (e.dist === null || d < e.dist) { e.pad = i; e.dx = r1(_l.x - h.pos.x); e.dz = r1(_l.z - h.pos.z); e.dist = r1(d); e.r = h.r; e.onPad = d <= h.r; e.dy = r1(surf.localY - h.pos.y); } });
  }
  LOG.list.push(e); if (LOG.list.length > LOG.max) LOG.list.shift();
  if (!crash) u._land = e;
}
/** while it is down and the work has not started: what is holding the deck crew back right now */
export function logLanded(u) { const e = u._land; if (e.start === null) { e.block = heliBlock(u); e.rpm = r1(u.rpm); } }
/** what: 'start' (the deck crew begin), 'end' (rearmed), 'left' (it lifted off, or the ship under it was lost) */
export function logEvent(u, what) {
  const e = u._land, t = Math.round(world.t * 100) / 100;
  if (what === 'start') { if (e.start !== null) { e.again = (e.again || 0) + 1; return; } e.start = t; e.wait = r1(t - e.t); e.block = ''; }   // again: more work begun later in the same stay (hit on the deck, say)
  else if (what === 'end') { if (e.end === null) { e.end = t; e.result = 'rearmed'; } }
  else {
    e.left = t; u._land = null;
    if (!e.result) e.result = e.start !== null ? 'lifted off during the work: thrown away' : 'left without rearming: ' + (e.block || 'lifted off at once');
    else if (u.service) e.result += ', then lifted off during further work';
  }
}

const NOUN = { missile: 'missiles', bomb: 'bombs', gun: 'cannon rounds', torpedo: 'torpedoes' };
/** what to tell the player when something has run out (sp: the result of spot) */
export function outText(u, key, sp, defs) {
  const what = key === 'flares' ? 'flares' : NOUN[(defs[key] || {}).type] || 'ammunition';
  const where = u.kind === 'jet' ? (sp ? 'Land on the carrier to rearm' : 'There is no carrier left to rearm on')
    : u.kind === 'heli' ? (sp ? 'Land on a friendly helipad or the carrier deck to rearm' : 'There is no friendly helipad left to rearm on')
      : sp ? `Dock with ${sp.ship.def.label} ${sp.ship.name} to restock` + (sp.busy ? ' (the submarine in its dock will cast off as you come up astern)' : '') : 'There is no friendly dock left to restock at';
  return `Out of ${what}. ${where}`;
}
/** the line shown while the work goes on: a label, a progress bar and the seconds left */
export function serviceText(u) {
  const s = u.service; if (!s) return '';
  return `${s.label} <b class="bar"><i style="width:${Math.round((s.t / s.total) * 50) * 2}%"></i></b> ${Math.ceil(s.total - s.t)} s`;
}
