// Rearming. Jets, helicopters and submarines carry a fixed load; when it is gone they have to go back for more:
//   jets        trap on their own side's carrier (the recon plane, which has no weapons, refuels there)
//   helicopters land on a friendly ship that has a helipad (the carrier, anywhere on its deck, or a Super Destroyer)
//   submarines  reload their tubes from the torpedoes they carry; when those are gone they dock with a friendly ship
// The work takes time. While it runs the unit has `service = { t, total, host, label }` and stays where it is; when it
// ends the unit is fully loaded, and an aircraft is repaired too. Leaving early (lifting off, casting off) throws the
// work away.
//   surface ships have big magazines of their own (see Mount in weapons.js). They are not serviced like the others: within
//               1.5 km of their own side's Carrier or Super Destroyer the magazines are slowly topped up (resupply, below)
// Crews of both sides follow the same rules (js/sim/ai.js).
import { world } from '../world/world.js';
import { REARM } from '../core/config.js';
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

/** the first thing this unit has run out of (a weapon key, or 'flares'), or null. For a submarine: tubes and store both empty.
 *  For a surface ship that can be resupplied: a weapon group with no rounds left in any of its mounts. */
export function emptyKey(u) {
  if (u.canSupply) { for (const m of u.mounts) if (m.full !== Infinity && m.rounds() <= 0 && !u.mounts.some((o) => o.key === m.key && o.rounds() > 0)) return m.key; return null; }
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
  if (u.kind === 'ship') {   // a surface ship: the nearest supply ship of its side that is afloat
    for (const s of world.units) { if (!s.alive || s.nation !== u.nation || !SUPPLY[s.type] || s === u) continue; const d = Math.hypot(s.pos.x - u.pos.x, s.pos.z - u.pos.z); if (d < bd) { bd = d; best = s; } }
    return best ? { ship: best, pos: new V3(best.pos.x, 25, best.pos.z), d: bd, busy: false } : null;
  }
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

// ---- surface ships: slow resupply beside the Carrier or the Super Destroyer ------------------------------------------------
// The numbers are REARM.ship in js/core/config.js. Every half second each mount of a ship in range that is short of rounds
// and has not fired for REARM.ship.pause seconds gets rate x time more (a heavy turret: salvos), up to what it started the
// battle with. unit.supply = { from: the supply ship or null, d, keys: groups being filled, held: groups kept waiting
// because they are firing, pct: 0..1 of all magazines, on } is what the HUD shows (supplyText).
const SUPPLY = { carrier: 1, superdestroyer: 1 };
const SUPPLY_NOUN = { mg: 'machine-gun rounds', ciws: 'AA rounds', deckgun: 'deck-gun shells', heavy: 'heavy shells', sam: 'SAMs' };
/** can this unit be resupplied at sea? Surface ships only, and not the two supply ships themselves. */
export const takesSupply = (u) => u.kind === 'ship' && !SUPPLY[u.type];
/** call every step for a ship that takesSupply */
export function resupply(u, dt) {
  u.supT = (u.supT || 0) + dt; if (u.supT < 0.5) return; const step = u.supT; u.supT = 0;
  const R = REARM.ship, S = u.supply || (u.supply = { from: null, d: 0, keys: [], held: [], pct: 1, on: false, sayT: -99 });
  let from = null, bd = R.range;
  for (const s of world.units) { if (!s.alive || s.nation !== u.nation || !SUPPLY[s.type]) continue; const d = Math.hypot(s.pos.x - u.pos.x, s.pos.z - u.pos.z); if (d <= bd) { bd = d; from = s; } }
  S.from = from; S.d = bd; S.keys.length = 0; S.held.length = 0;
  let have = 0, n = 0;
  for (const m of u.mounts) {
    if (m.full === Infinity) continue;
    const short = m.full - m.rounds(); n++; have += 1 - short / m.full;
    if (!from || short <= 0) continue;
    if (world.t - (m.firedT ?? -1e9) < R.pause) { if (!S.held.includes(m.key)) S.held.push(m.key); continue; }   // its crew are busy firing
    if (!S.keys.includes(m.key)) S.keys.push(m.key);
    m.sup = (m.sup || 0) + (R.rate[m.key] || 0) * step; const add = Math.min(Math.floor(m.sup), short); m.sup -= Math.floor(m.sup); if (add <= 0) continue;
    if (!m.def.mag) { m.ammo += add; continue; }   // no magazine below (a heavy turret): straight to the gun
    m.store += add;
    // a mount that had run dry goes back to work once a quarter of a magazine has come aboard (or all it was short of)
    if (m.ammo <= 0 && !(m.loading > world.t) && m.store >= Math.min(m.def.mag * 0.25, short)) { const k = Math.min(m.def.mag, m.store); m.store -= k; m.ammo = k; m.cd = Math.max(m.cd, m.def.magReload); m.loading = world.t + m.def.magReload; }
  }
  S.pct = n ? have / n : 1;
  const on = !!from && (S.keys.length > 0 || S.held.length > 0);
  // the player is told once when a real top-up begins (more than a few rounds short) and once when it is complete
  if (u.isPlayer) {
    if (on && !S.told && S.pct < 0.97 && world.t - S.sayT > 30) { S.told = true; S.sayT = world.t; world.say(`In resupply range of ${from.def.label} ${from.name}: topping up the magazines`, 'info'); }
    else if (!on && S.told) { S.told = false; if (from && S.pct > 0.999) world.say('Magazines full', 'good'); }
  }
  S.on = on;
}
/** the HUD line while a ship is being resupplied ('' when it is not): where from, a bar with how full the magazines are, and what is filling */
export function supplyText(u) {
  const S = u.supply; if (!S || !S.on || !S.from) return '';
  const bar = `<b class="bar"><i style="width:${Math.round(S.pct * 50) * 2}%"></i></b> ${Math.floor(S.pct * 100)}%`, names = (l) => l.map((k) => SUPPLY_NOUN[k] || k).join(', ');
  return S.keys.length ? `Resupplying from ${S.from.name} ${bar}  ${names(S.keys)}` + (S.held.length ? `  (not while firing: ${names(S.held)})` : '') : `Resupply from ${S.from.name} waits while you fire ${bar}  ${names(S.held)}`;
}

const NOUN = { missile: 'missiles', bomb: 'bombs', gun: 'cannon rounds', torpedo: 'torpedoes' };
/** what to tell the player when something has run out (sp: the result of spot) */
export function outText(u, key, sp, defs) {
  if (u.kind === 'ship') return `Out of ${SUPPLY_NOUN[key] || 'ammunition'}. ` + (sp ? `Close to within ${(REARM.ship.range / 1000).toFixed(1)} km of ${sp.ship.def.label} ${sp.ship.name} to resupply` : 'There is no Carrier or Super Destroyer left to resupply from');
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
