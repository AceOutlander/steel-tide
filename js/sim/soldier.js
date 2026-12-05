// A person on foot: walks ship decks (moving with the ship), islands, swims, mans gun mounts and rides helicopters.
import * as THREE from 'three';
import { fx } from '../gfx/effects.js';
import { waveHeight } from '../gfx/ocean.js';
import { audio } from '../audio/audio.js';
import { world } from '../world/world.js';
import { V3, clamp, lerp, wrapPi, rand, inZones } from '../core/util.js';
import { GUN_SOUND_RULES } from '../core/soundcfg.js';
import { GUN, ATT, gunStats, HANDLING, RECOIL_RULES, LIGHT, AWARE, CLASS_NAMES, SHIELD, shieldRect, shieldRound, MELEE_BY, MELEE_DEFAULT, MELEE_RULES, meleeHits, meleeBlocked } from '../core/arsenal.js';
import { loadout } from '../core/loadout.js';
import { MOVE, GAIT } from '../core/movecfg.js';
import { animOf, strikeArc } from './v2/meleeanim.js';
import { Unit } from './unit.js';
import { weapons } from './weapons.js';
import { buildSoldier, animateSoldier } from '../units/human.js';
import { setFigureGun, figureLamp, setFigureShield, setFigureMelee } from '../units/v2/human.js';
import { skinInv } from '../core/skininv.js';
import { surfaceBelow, deckUnder, blocked, blockedWorld, slide } from './surface.js';

const _a = new V3(), _b = new V3(), _l = new V3(), _q = new THREE.Quaternion(), YA = new V3(0, 1, 0);
const _sa = [0, 0, 0], _sd = [0, 0, 0], _so = {};
const _mv = { x: 0, z: 0 }, _test = { ship: null, fn: (x, y, z, pad) => blocked(_test.ship, x, y, z, pad) };
const surf = { y: 0, ship: null, type: 'water', localY: 0 };
// With ?v2 the new figure is in use: it has its own death, jump and reload animations, sprinting lowers the rifle, and the
// first-person view (js/sim/v2/fpview.js) reads shots / landN / landV / sprintT from here. Without it nothing below changes.
const V2 = true, _qs = new THREE.Quaternion();
// One carried gun: its id, its attachments, its stats as fitted (js/core/arsenal.js gunStats), its own magazine and reload,
// and "def": the round it fires, in the shape js/sim/weapons.js fireGun wants (spread is set shot by shot).
const SOUND = { rifle: ['rifle', 'rifleSup'], pistol: ['pistol', 'pistolSup'], smg: ['pistol', 'pistolSup'], mpistol: ['pistol', 'pistolSup'], lmg: ['rifle', 'rifleSup'], dmr: ['rifle', 'rifleSup'], sniper: ['rifle', 'rifleSup'] };
// a Gunsmith challenge finished in battle: say so in the feed
loadout.onUnlock = (ids) => { for (const id of ids) { const [g, a] = id.split(':'); if (GUN[g]) world.say(`Challenge complete: ${a && ATT[a] ? ATT[a].name + ' for the ' + GUN[g].name : GUN[g].name} unlocked in the Gunsmith`, 'good'); } };
function carried(g) {
  const st = gunStats(g.id, g.fit), G = GUN[st.id], w = { id: st.id, fit: st.fit, st, mag: st.mag, reloadT: 0, lightOn: false, shotAds: false, def: null };
  w.def = { key: 'small', gun: st.id, name: G.name, cls: CLASS_NAMES[G.class], type: 'gun', rof: st.rof, speed: st.vel, dmg: st.dmg, pen: 0, range: st.rangeFar, spread: st.ads / 1000, sound: SOUND[G.class][st.suppressed ? 1 : 0], tracer: st.suppressed ? 0.15 : 0.5, life: (st.rangeFar * 1.5) / st.vel, st, flash: st.flash, state: w };
  return w;
}

export class Soldier extends Unit {
  constructor(nation, name = '') {
    super('marine', nation, name);
    // the guns: a main gun and a sidearm (computer-controlled marines: their nation's default rifle and pistol with a mix of attachments)
    this.guns = null; this.slot = 0; this.w = null; this.ret = 'red'; this.swapT = 0; this.ads = 0; this.spreadNow = 0; this.noiseT = -99; this.noiseR = 0; this.flashT = -99; this.flashR = 0; this.dazzT = -99; this._dz = 0; this._lamp = false; this._held = false;
    this.shield = null; this.kx = 0; this.kz = 0;   // the shield carried (see setShield), and the shove an explosion has given (m/s, dying away)
    this.melee = null;   // the melee weapon carried (see setMelee)
    const lo0 = loadout.crew(nation); this.setLoadout(lo0, true);
    this.lod0 = buildSoldier(nation, { role: 'marine', gun: this.w }); this.lod1 = new THREE.Group(); this.root.add(this.lod0);
    if (lo0.shield) this.setShield(lo0.shield);
    this.setMelee(lo0.melee);
    this.model = { dims: { length: 0.6, beam: 0.6, height: 1.8, draft: 0 }, turrets: [], spinners: [], decks: [], blocks: [], posts: [], smoke: [] }; this.dims = this.model.dims;
    this.radius = 1.3; this.lodDist = 700; this.box = { x: 0.4, y0: 0, y1: 1.85, z: 0.4 };
    this.ctl = { mx: 0, mz: 0, run: false, crouch: false, prone: false, lean: 0, jump: false, fire: false }; this.look = 0; this.lookPitch = 0;
    this.on = null; this.local = new V3(); this.vy = 0; this.grounded = false; this.state = 'idle'; this.swim = false;
    this.aboard = null; this.gun = null; this.cd = 0; this.moving = 0;
    // shots: rounds fired so far. burstN: rounds in the current burst (RECOIL_RULES.rest apart at most). shotT: own clock at the last shot. landN / landV: landings so far and the speed of the last one (m/s).
    // sprintT > 0: sprinting or still bringing the rifle back up (no firing). airT: seconds off the ground. land: 0..1 knee dip.
    // mvx / mvz: his own velocity over what he stands on (m/s, world axes; movement eases toward the wanted one), ownV its size.
    // crouchK: 0 standing .. 1 crouched, eased (the eye goes down and up smoothly). jumpPen: the scatter a jump leaves, dying away.
    this.mvx = 0; this.mvz = 0; this.ownV = 0; this.crouchK = 0; this.jumpPen = 0;
    // proneK: 0 up .. 1 lying down, eased (ctl.prone asks for it). leanK: -1 leaning left .. 1 right, eased (ctl.lean asks for it).
    this.proneK = 0; this.leanK = 0;
    this.shots = 0; this.burstN = 0; this.shotT = -9; this.landN = 0; this.landV = 0; this.sprintT = 0; this.airT = 0; this.land = 0; this._ex = { fire: 9, reload: -1, vy: 0, land: 0, dead: 0, dist: 0, back: false, strafe: 0 };
  }
  // ---- the guns ----
  // lo: { main: { id, fit }, side: { id, fit }, ret, shield } (js/core/loadout.js carry / crew). Fresh guns, full magazines.
  setLoadout(lo, quiet = false) {
    this.guns = [carried(lo.main), carried(lo.side)]; this.ret = lo.ret || 'red'; this.slot = 0; this.w = this.guns[0]; this.swapT = 0;
    if (this.melee) { this.melee.held = false; this.melee.quick = false; this.melee.anim = ''; this.melee.hitAt = -1; }
    if (!quiet && this.lod0) { setFigureGun(this.lod0, this.figGun(this.w)); if (lo.shield !== undefined) this.setShield(lo.shield); if (lo.melee !== undefined) this.setMelee(lo.melee); }   // (a loadout that does not speak of a shield or a melee weapon leaves the one carried)
  }
  // the weapon in hand, as the rest of the game reads it: 'main' | 'side' | 'melee'; the magazine and the reload are the
  // gun's (with the melee weapon in hand, `w` stays the gun that was put away: it is the one that comes back)
  get selKey() { return this.slot === 2 ? 'melee' : this.slot ? 'side' : 'main'; }
  set selKey(k) { if (this.guns) this.switchTo(k === 'melee' ? 2 : k === 'side' ? 1 : 0); }
  get mag() { return this.w.mag; } set mag(v) { this.w.mag = v; }
  get reloadT() { return this.w.reloadT; } set reloadT(v) { this.w.reloadT = v; }
  get lightOn() { return this.w.lightOn && this.w.st.light && this.alive && !this.aboard && !this.gun && !this.swim && !this.meleeOn; }
  // how much further computer-controlled marines spot this one (a laser's beam, a flashlight that is on)
  get seenK() { return this.w.st.seen * (this.lightOn ? LIGHT.seen : 1); }
  // ---- the shield (js/core/arsenal.js SHIELDS holds every number) ----
  // u.shield: null, or { id, cfg, want (raised is wanted), k (0 on the back .. 1 raised), up (fully raised: it covers),
  //   busy (being raised or put away: no cover, no firing), aim (the Tactical: 0 hip .. 1 aiming over the corner),
  //   rect (where the slab is now, shieldRect), marks [{ x, y, r, a, glass }], glassHits, stage (0..3 cracks), ver (bumped
  //   whenever marks or stage change: the models repaint), hitT, back (the gun to go back to when it is put away) }
  setShield(id) {
    const cfg = SHIELD[id] && SHIELD[id].ready ? SHIELD[id] : null;
    this.shield = cfg ? { id: cfg.id, cfg, want: false, k: 0, up: false, busy: false, aim: 0, rect: shieldRect(cfg.id, false, 0), marks: [], glassHits: 0, stage: 0, ver: 0, hitT: -99, back: -1, hits: 0 } : null;
    if (this.lod0) setFigureShield(this.lod0, cfg ? { id: cfg.id, nation: this.nation } : null);
  }
  get shieldUp() { return !!this.shield && this.shield.up; }
  // G / SHIELD: raise it, or put it away. Not while swimming, aboard or on a gun mount.
  toggleShield(on) {
    const S = this.shield; if (!S || !this.alive || this.aboard || this.gun || this.swim) return false;
    S.want = on === undefined ? !S.want : !!on;
    if (S.want && S.cfg.pistolOnly && this.slot !== 1) { S.back = this.slot; this.switchTo(1, true); }   // the Tactical: the pistol comes out with it (and the gun or the blade that was in hand comes back after)
    else if (S.want && this.slot === 2) this.meleeClear();                                                 // the Heavy takes both hands: a blade in hand is put away
    if (S.want && this.melee && this.melee.quick && !S.cfg.fire) this.meleeClear();
    return true;
  }
  // every frame: how far it is up, what it forbids, where the slab stands
  shieldStep(dt, c) {
    const S = this.shield, cfg = S.cfg, was = S.k;
    if (this.swim) S.want = false;
    S.k = clamp(S.k + (S.want ? dt / cfg.up : -dt / cfg.down), 0, 1); S.up = S.k >= 1; S.busy = S.k > 0 && S.k < 1;
    if (S.k > 0) { c.run = false; if (!cfg.jump) c.jump = false; if (!cfg.canCrouch) c.crouch = false; }
    if (S.k <= 0 && was > 0 && (S.back === 0 || S.back === 2)) { const b = S.back; S.back = -1; this.switchTo(b); }   // put away: the main gun (or the blade) comes back to hand
    const want = S.up && cfg.aim && this.ads > 0.5 ? 1 : 0;
    S.aim = !cfg.aim || !S.up ? 0 : this.isPlayer ? clamp(this.ads, 0, 1) : clamp(S.aim + (want ? 1 : -1) * dt / cfg.aimTime, 0, 1);
    shieldRect(cfg.id, !!c.crouch, S.aim, S.rect);
  }
  // A round that would hit this marine (p0 -> p1, world): 0 = the shield plays no part (the hit stands), 1 = the slab stops
  // it (`hit` is set to where), 2 = it goes past (he is behind the slab and the round finds no open part of him).
  shieldTest(p0, p1, def, hit) {
    const S = this.shield; if (!S || !S.up || this.aboard || this.gun || (def && (def.type !== 'gun' || def.dmg > S.cfg.stops))) return 0;
    const s = Math.sin(this.look), c = Math.cos(this.look), ax = p0.x - this.pos.x, az = p0.z - this.pos.z, dx = p1.x - p0.x, dz = p1.z - p0.z;
    _sa[0] = ax * c - az * s; _sa[1] = p0.y - this.pos.y; _sa[2] = -ax * s - az * c; _sd[0] = dx * c - dz * s; _sd[1] = p1.y - p0.y; _sd[2] = -dx * s - dz * c;
    const r = shieldRound(S.id, !!this.ctl.crouch, S.aim, _sa, _sd, this.box.y1, _so);
    if (r === 'open' || r === 'hit') return 0; if (r === 'past') return 2;
    const t = (S.cfg.fwd - _sa[2]) / _sd[2]; hit.copy(p0).addScaledVector(_l.copy(p1).sub(p0), t);
    this.shieldStruck(_so.x, _so.y); return 1;
  }
  // the slab has stopped a round at (x, y) of its own face: a mark is left, and the Tactical's window cracks
  shieldStruck(x, y) {
    const S = this.shield, cfg = S.cfg, W = cfg.win, glass = Math.abs(x) < W.w / 2 && Math.abs(y - W.y) < W.h / 2;
    S.marks.push({ x, y, r: glass ? 0.035 : rand(0.045, 0.075), a: rand(0, 6.28), glass }); if (S.marks.length > cfg.marks) S.marks.shift();
    S.hits++; S.hitT = world.t; S.ver++;
    if (glass && cfg.glass) { S.glassHits++; S.stage = cfg.glass.cracks.filter((n) => S.glassHits >= n).length; }
  }
  // an explosion `d` metres away of reach `radius`: behind a raised shield it still shoves the marine back
  knock(from, k) {
    const S = this.shield; if (!S || S.k <= 0 || !(k > 0)) return;
    _l.set(this.pos.x - from.x, 0, this.pos.z - from.z); const n = _l.length() || 1, v = S.cfg.knock * clamp(k, 0, 1);
    this.kx += (_l.x / n) * v; this.kz += (_l.z / n) * v; S.hitT = world.t;
  }
  // ---- the melee weapon (js/core/arsenal.js MELEE and MELEE_RULES hold every number) ----
  // u.melee: { id, cfg, held (it is the weapon in hand: slot 2), quick (a quick strike from a gun is running), anim ('' =
  //   held still, or 'equip' | 'inspect' | 'swing1' | 'swing2' | 'second' | 'quick'), t (seconds into it), len (how long it
  //   runs), hitAt (when its strike lands; -1 = it has none), hit (it has landed), next (when another attack may start),
  //   n (strikes landed or swung so far), seq (bumped whenever an animation starts: the views start it too), last (what
  //   the last strike met: 'kill' | 'shield' | 'hard' | 'miss'), swing (which way the last swing went), cue (sounds played) }
  // Every strike that reaches an enemy marine kills (MELEE_RULES.kills), the player as surely as anyone. A raised shield
  // stops a strike that comes from its front (meleeBlocked: the same slab test as for a round); from the side or from
  // behind the strike lands. A marine behind a raised or moving Heavy shield cannot strike at all; the Tactical's carrier can
  // quick-strike, and asking for the melee slot puts the Tactical away first.
  setMelee(id) {
    const cfg = MELEE_BY[id] && MELEE_BY[id].ready ? MELEE_BY[id] : MELEE_BY[MELEE_DEFAULT], was = !!this.melee && this.melee.held;
    this.melee = { id: cfg.id, cfg, held: false, quick: false, anim: '', t: 0, len: 0, hitAt: -1, hit: false, next: 0, n: 0, seq: (this.melee ? this.melee.seq : 0) + 1, last: '', swing: 0, cue: 0,
      def: { key: 'melee', melee: cfg.id, name: cfg.name, cls: 'Melee', type: 'melee', dmg: MELEE_RULES.damage } };
    if (was) { this.slot = 0; this.w = this.guns[0]; }
    if (this.lod0) { setFigureMelee(this.lod0, { id: cfg.id }); if (was) setFigureGun(this.lod0, this.figGun(this.w)); }
  }
  get meleeOn() { const M = this.melee; return !!M && (M.held || M.quick); }
  meleePlay(anim, len, hitAt = -1, next = 0) { const M = this.melee; M.anim = anim; M.t = 0; M.len = len; M.hitAt = hitAt; M.hit = false; M.next = next; M.cue = 0; M.seq++; }
  // may he use it now? (not swimming, aboard or on a gun mount; never behind a raised or moving Heavy shield)
  meleeCan() { const S = this.shield; return !!this.melee && this.alive && !this.aboard && !this.gun && !this.swim && !(S && S.k > 0 && !S.cfg.fire); }
  // put it away at once and take the gun back (swimming, boarding, the Heavy shield going up)
  meleeClear() {
    const M = this.melee; if (!M) return; M.anim = ''; M.t = 0; M.hitAt = -1; M.quick = false;
    if (M.held) { M.held = false; this.slot = 0; this.w = this.guns[0]; this.swapT = HANDLING.swap; if (this.lod0) setFigureGun(this.lod0, this.figGun(this.w)); }
  }
  // an attack with the melee weapon in hand: 'swing' (the primary: alternating left and right) or 'second' (a stab; a chop
  // for the two heavy blades). It cuts an inspect short at once, and a draw once MELEE_RULES.drawLock has passed.
  strike(kind = 'swing') {
    const M = this.melee; if (!this.meleeCan() || !M.held) return false;
    if (M.anim === 'equip') { if (M.t < Math.min(MELEE_RULES.drawLock, M.len)) return false; } else if (M.anim && M.anim !== 'inspect' && M.t < M.next) return false;
    const c = M.cfg, T = kind === 'second' ? c.stab : c.swing;
    if (kind === 'second') this.meleePlay('second', T[1], T[0], T[2]); else { M.swing ^= 1; this.meleePlay(M.swing ? 'swing1' : 'swing2', T[1], T[0], T[2]); }
    return true;
  }
  // Q / MELEE: from a gun, one fast strike with the melee weapon carried and straight back to the gun (never the draw).
  // With the melee weapon already in hand it is simply a swing.
  quickMelee() {
    const M = this.melee; if (!this.meleeCan()) return false;
    if (M.held) return this.strike('swing');
    if (M.quick) return false;
    const T = M.cfg.quick; M.quick = true; this.w.reloadT = 0; this.meleePlay('quick', T[1], T[0], T[2]); return true;
  }
  // X / INSPECT: a look at the weapon in hand. Attacking, switching or sprinting ends it at once.
  /** the gun as the figure draws it: the player's own carries the skin equipped on it (item 13, js/core/skininv.js) */
  figGun(w) { const l = this.isPlayer && w ? skinInv.look(w.id) : null; return l ? { id: w.id, fit: w.fit, skin: l.skin, kc: l.kc } : w; }
  inspect() {
    const M = this.melee; if (!this.meleeCan() || !M.held || (M.anim && M.anim !== 'inspect') || (this.ctl.run && this.moving > 0.1)) return false;
    this.meleePlay('inspect', M.cfg.inspect); return true;
  }
  // every step: the animation's clock, its sounds, the strike landing at its moment, the end
  meleeStep(dt) {
    const M = this.melee;
    if (this.aboard || this.gun || this.swim) { if (M.held || M.quick || M.anim) this.meleeClear(); return; }
    if (!M.anim) return;
    if (M.anim === 'inspect' && this.ctl.run && this.moving > 0.1) { M.anim = ''; M.t = 0; return; }
    M.t += dt;
    // the animation's own sounds (js/sim/v2/meleeanim.js `sounds`: [seconds, name, pitch, volume]), heard from where he stands
    const A = animOf(M.id, M.anim), cues = A && A.sounds;
    if (cues) { const k = A.len / M.len; while (M.cue < cues.length && M.t * k >= cues[M.cue][0]) { const q = cues[M.cue++]; audio.play(q[1], { pos: this.pos, pitch: q[2] || 1, vol: q[3] ?? 1 }); } }
    if (M.hitAt >= 0 && !M.hit && M.t >= M.hitAt) { M.hit = true; M.n++; this.meleeLand(); }
    if (M.t >= M.len) { const q = M.anim === 'quick'; M.anim = ''; M.t = 0; M.hitAt = -1; if (q) { M.quick = false; this.swapT = HANDLING.swap * MELEE_RULES.back; } }
  }
  // the strike lands: the nearest enemy marine within the weapon's reach and width dies, unless his raised shield is in the way
  meleeLand() {
    const M = this.melee, s = Math.sin(this.look), c = Math.cos(this.look), arc = strikeArc(M.id, M.anim); let best = null, bd = 1e9;
    for (const e of world.units) {
      if (e.kind !== 'soldier' || e === this || !e.alive || e.nation === this.nation || e.aboard) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, f = -s * dx - c * dz, x = c * dx - s * dz;
      if (!meleeHits(M.id, x, f, e.pos.y - this.pos.y, arc)) continue;
      const d = Math.hypot(x, f); if (d < bd) { bd = d; best = e; }
    }
    if (!(world.t - this.noiseT < AWARE.heard && this.noiseR > 12)) { this.noiseT = world.t; this.noiseR = 12; }   // a scuffle is heard close by (a shot just fired still carries further)
    if (best) {
      const e = best, es = Math.sin(e.look), ec = Math.cos(e.look), rx = this.pos.x - e.pos.x, rz = this.pos.z - e.pos.z;
      _a.copy(e.pos); _a.y += Math.min(e.box.y1 - 0.2, MELEE_RULES.hand);
      if (e.shield && e.shield.up && meleeBlocked(e.shield.id, !!e.ctl.crouch, e.shield.aim, ec * rx - es * rz, -es * rx - ec * rz, this.pos.y - e.pos.y, e.box.y1, _so)) {
        e.shieldStruck(_so.x, _so.y); _a.addScaledVector(_b.set(-es, 0, -ec), e.shield.cfg.fwd); fx.spark(_a, _b); audio.play('meleeHard', { pos: _a }); M.last = 'shield'; return;
      }
      audio.play('meleeBody', { pos: _a }); M.last = 'kill';
      e.damage(MELEE_RULES.damage, this, _a, M.def); if (e.alive && e.hp > 0 && !(e.invuln > world.t)) e.kill(this);   // one strike kills, whatever the difficulty does to the sum
      return;
    }
    // nobody there: steel on steel if a wall, a fitting or a rock is right in front
    _a.set(this.pos.x - s * MELEE_RULES.hard, this.pos.y + MELEE_RULES.hand, this.pos.z - c * MELEE_RULES.hard);
    let hard = false;
    if (this.on && this.on.alive !== undefined) { this.on.toLocal(_a, _l); hard = blocked(this.on, _l.x, _l.y - 0.2, _l.z, 0.1); } else if (!this.on) hard = blockedWorld(_a.x, _a.y - 0.2, _a.z, 0.1);
    if (hard) { fx.spark(_a, _b.set(s, 0.3, c)); audio.play('meleeHard', { pos: _a, vol: 0.8 }); M.last = 'hard'; } else M.last = 'miss';
  }
  switchTo(i, forShield = false) {
    const S = this.shield, M = this.melee;
    if (i === 2) {   // the melee slot: the gun is put away and the weapon drawn (its own draw animation; the Karambit's and the Butterfly Knife's are long)
      if (!M || this.slot === 2 || !this.meleeCan()) return false;
      if (S && S.k > 0) { if (S.want) { S.want = false; S.back = 2; } return false; }   // behind the Tactical: it is put away first, then the weapon comes out
      this.w.reloadT = 0; M.quick = false; M.held = true; this.slot = 2; this.swapT = 0; this._held = true; this._lamp = false; this.meleePlay('equip', M.cfg.equip);
      setFigureGun(this.lod0, this.figGun(this.guns[0]));   // (the long gun hangs on its sling while the blade is out)
      return true;
    }
    if (i === this.slot || !this.guns[i]) return false;
    // behind a shield: the Heavy leaves no hand for a gun; the Tactical takes the pistol only, so asking for the main gun puts it away
    if (S && S.k > 0 && !forShield) { if (!S.cfg.fire) return false; if (S.cfg.pistolOnly && i === 0 && S.want) { S.want = false; S.back = 0; return false; } if (S.cfg.pistolOnly && i === 0) return false; }
    this.w.reloadT = 0; // a magazine change that was not finished starts again
    if (M) { M.held = false; M.quick = false; M.anim = ''; M.t = 0; M.hitAt = -1; }
    this.slot = i; this.w = this.guns[i]; this.swapT = HANDLING.swap; this._held = true; setFigureGun(this.lod0, this.figGun(this.w)); this._lamp = false; audio.play('equip', { pos: this.pos });
    return true;
  }
  toggleLight() { if (!this.w.st.light || this.meleeOn) return false; this.w.lightOn = !this.w.lightOn; return true; }
  // a flashlight shining into the face of a computer-controlled marine at short range: they shoot worse for a moment
  dazzle() {
    this.eye(_a); this.aimDir(_b);
    for (const e of world.units) {
      if (e.kind !== 'soldier' || e.nation === this.nation || !e.alive || e.isPlayer || e.aboard) continue;
      _l.copy(e.pos); _l.y += 1.5; _l.sub(_a); const d = _l.length(); if (d > LIGHT.dazzle || d < 0.01) continue; _l.multiplyScalar(1 / d);
      if (_l.dot(_b) < Math.cos(LIGHT.dazzleCone)) continue;                                    // the beam is not on them
      if (Math.sin(e.look) * _l.x + Math.cos(e.look) * _l.z < 0.3) continue;                    // they are not looking toward it
      e.dazzT = world.t + LIGHT.dazzleSecs;
    }
  }
  // Looks only: rebuild the figure wearing { helmet, uniform, acc } (keys from js/core/cosmetics.js). The first-person view
  // reads the uniform back from the model, so the sleeves and gloves follow.
  setOutfit(outfit) {
    if (!V2 || !outfit) return;
    const o = { role: 'marine', helmet: outfit.helmet, uniform: outfit.uniform, acc: outfit.acc }, key = JSON.stringify(o); if (key === this._outfit) return; this._outfit = key; this.outfit = outfit;
    const old = this.lod0; this.lod0 = buildSoldier(this.nation, { ...o, gun: this.w }); this._lamp = false; this.root.remove(old); this.root.add(this.lod0);
    if (this.shield) setFigureShield(this.lod0, { id: this.shield.id, nation: this.nation });
    if (this.melee) setFigureMelee(this.lod0, { id: this.melee.id });
  }
  updateLod(cam) { this.camDist = this.pos.distanceTo(cam); this.root.visible = !this.aboard && this.camDist < this.lodDist * 1.5 && !this.hideBody; }
  // the eyes: crouching, lying down and standing up ease them down and up (crouchK, proneK); a lean puts them out to the side
  eye(out) {
    if (this.swim) return out.set(this.pos.x, this.pos.y + 0.25, this.pos.z);
    const k = this.crouchK, p = this.proneK, e = k * k * (3 - 2 * k), q = p * p * (3 - 2 * p), l = this.leanK, ls = l * MOVE.leanSide * (1 - 0.2 * e);
    return out.set(this.pos.x + Math.cos(this.look) * ls, this.pos.y + lerp(1.68 - (1.68 - 1.15) * e, MOVE.proneEye, q) - Math.abs(l) * MOVE.leanDown, this.pos.z - Math.sin(this.look) * ls);
  }
  jumped() { this.jumpPen = Math.min(MOVE.jumpMax, this.jumpPen + MOVE.jumpAdd); }   // each jump widens the scatter a little more (no accurate spam-jumping)
  // the lean (ctl.lean -1 .. 1): not swimming, lying down, sprinting, with the melee weapon in hand or behind a shield; it
  // stops short where the eyes would go into a wall (half way, or not at all)
  leanStep(dt, c) {
    const S = this.shield; let want = this.swim || c.prone || this.proneK > 0 || this.slot === 2 || (S && S.k > 0) || (c.run && this.moving > 0.3) ? 0 : clamp(c.lean || 0, -1, 1);
    if (want) {
      const was = this.leanK; for (const f of [1, 0.5, 0]) { this.leanK = want * f; this.eye(_a); if (!f) break; let hit;
        if (this.on && this.on.toLocal) { this.on.toLocal(_a, _l); hit = blocked(this.on, _l.x, _l.y - 0.4, _l.z, 0.12); } else hit = blockedWorld(_a.x, _a.y - 0.4, _a.z, 0.12);   // (the tests look 0.4 m above the height given)
        if (!hit) break; }
      want = this.leanK; this.leanK = was;
    }
    const r = dt / MOVE.leanTime; this.leanK += clamp(want - this.leanK, -r, r);
  }
  aimDir(out) { const cp = Math.cos(this.lookPitch); return out.set(-Math.sin(this.look) * cp, Math.sin(this.lookPitch), -Math.cos(this.look) * cp); }
  // Where a round is seen to leave this marine's gun, in the world: the player in first person, the muzzle of the gun in
  // his view (js/sim/v2/fpview.js); anyone else, the muzzle of the gun in the figure's hands. null: not known (then the
  // round is drawn from where it really starts).
  muzzleAt(out) {
    if (this.hideBody) return this.isPlayer && weapons.fpMuzzle ? weapons.fpMuzzle(out) : null;
    const r = this.lod0 && this.lod0.userData.rifle, m = r && r.userData && r.userData.muzzle; if (!m) return null;
    this.sync(); r.updateWorldMatrix(true, false); return out.copy(m).applyMatrix4(r.matrixWorld);
  }
  placeOn(ship, local) { this.on = ship; this.local.copy(local); this.vy = 0; this.mvx = this.mvz = 0; ship.toWorld(this.local, this.pos); }
  placeAt(x, y, z) { this.on = null; this.pos.set(x, y, z); this.vy = 0; this.mvx = this.mvz = 0; }
  board(heli, asPilot) { this.leaveGun(); this.aboard = heli; this.on = null; if (asPilot) heli.pilot = this; else heli.passengers.push(this); }
  alight(heli) {
    this.mvx = this.mvz = 0;
    if (heli.pilot === this) heli.pilot = null; else { const i = heli.passengers.indexOf(this); if (i >= 0) heli.passengers.splice(i, 1); }
    this.aboard = null; this.look = heli.yaw;
    _a.copy(heli.model.door || _b.set(2.5, -heli.model.gearHeight, 0)); _a.y = -heli.model.gearHeight + 0.05; heli.toWorld(_a, this.pos);
    if (heli.on) { heli.on.toLocal(this.pos, this.local); const d = deckUnder(heli.on, this.local, 2); if (d) { this.local.y = d.y; this.on = heli.on; } else this.on = null; } else this.on = null;
    this.vy = 0;
  }
  takeGun(m) { this.gun = m; m.manned = this; this.on = m.unit; }
  leaveGun() {
    if (!this.gun) return; this.mvx = this.mvz = 0; const m = this.gun; m.manned = null; this.gun = null; const u = m.unit; _a.copy(m.t.node.position); _a.z += 1.4; this.local.copy(_a); const d = deckUnder(u, this.local, 2.5); if (d) this.local.y = d.y; this.on = u;
    if (!blocked(u, this.local.x, this.local.y, this.local.z)) return;
    // that spot is inside the mount or something beside it: step off on the first clear side, a body's width outside the mount
    const p = m.t.node.position, ring = (u.model.rings || []).find((r) => u.model.turrets[r.ti] === m.t), r0 = (ring ? ring.r : 1) + 0.5;
    for (let r = r0; r < r0 + 2.5; r += 0.5) for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + m.t.rest + m.t.yaw; _b.set(p.x + Math.sin(a) * r, p.y, p.z + Math.cos(a) * r);
      const dk = deckUnder(u, _b, 2.5); if (!dk || Math.abs(dk.y - p.y) > 2.5) continue; _b.y = dk.y;
      if (!blocked(u, _b.x, _b.y, _b.z)) { this.local.copy(_b); return; }
    }
  }

  update(dt) {
    this.t += dt; this.cd -= dt; this.stepDt = dt; this.inside = false; // inside: within a ship's interior (hidden from the outside world)
    if (!this.alive) {
      this.deadT = (this.deadT || 0) + dt;
      if (this.shield) { this.shield.want = false; this.shield.k = 0; this.shield.up = false; }
      if (this.melee) { this.melee.anim = ''; this.melee.quick = false; this.melee.hitAt = -1; }
      if (V2) { const e = this._ex; e.melee = this.melee; e.dead = this.deadT; e.dist = this.camDist || 0; e.fire = 9; e.reload = -1; e.land = 0; e.shield = this.shield; animateSoldier(this.lod0, 'dead', this.t, 0, 0, e); this.groundShadow(); } // falls and stays down
      else this.lod0.rotation.x = Math.max(-1.5, this.lod0.rotation.x - dt * 4);
      if (this.on && this.on.alive !== undefined) this.on.toWorld(this.local, this.pos); if (this.deadT > (V2 ? 14 : 6)) world.remove(this); this.sync(); return;
    }
    if (this.ai) this.ai.update(dt);
    const w = this.w;
    if (w.reloadT > 0) { const k0 = 1 - w.reloadT / w.st.reload; w.reloadT -= dt; const k1 = 1 - w.reloadT / w.st.reload; for (const [k, cue] of GUN_SOUND_RULES.reload) if (k0 < k && k1 >= k) audio.play(cue, { pos: this.pos }); if (w.reloadT <= 0) w.mag = w.st.mag; }   // the reload's sounds: magazine out, in, the bolt or slide
    if (this.swapT > 0) this.swapT -= dt;
    if (!this.ctl.fire) this._held = false;
    if (!this.isPlayer) this.ads = this.ctl.fire ? 1 : 0;   // (the player's is set by js/sim/player.js from the aim button and the gun's aim time)
    const lit = this.lightOn; if (lit !== this._lamp) { this._lamp = lit; figureLamp(this.lod0, lit); }
    if (lit && (this._dz -= dt) <= 0) { this._dz = 0.2; this.dazzle(); }
    if (this.shield && (this.aboard || this.gun)) { this.shield.want = false; this.shield.k = 0; this.shield.up = false; this.shield.busy = false; }
    if (this.melee) this.meleeStep(dt);
    if (this.aboard) { const h = this.aboard; if (!h.alive) { this.aboard = null; this.kill(h.lastHitBy || null); return; } this.pos.copy(h.pos); this.vel.copy(h.vel); this.quat.copy(h.quat); return; }
    const c = this.ctl;
    if (this.gun) {
      const m = this.gun, u = m.unit; if (!u.alive) { this.gun = null; m.manned = null; this.on = null; } else {
        const t = m.t, y = t.rest + t.yaw; _a.copy(t.gunner || _b.set(0, 0, 0.9)).applyAxisAngle(YA, y).add(t.node.position); u.toWorld(_a, this.pos);
        this.look = wrapPi(u.yaw + y); _q.setFromAxisAngle(YA, y); this.quat.copy(u.quat).multiply(_q); this.vel.copy(u.vel);
        if (V2) { const e = this._ex; e.dist = this.camDist || 0; e.fire = 9; e.reload = -1; e.land = 0; animateSoldier(this.lod0, 'gun', this.t, 0, 0, e); this.grounded = true; this.groundShadow(); } else animateSoldier(this.lod0, 'gun', this.t, 0, 0);
        this.local.copy(_a); this.on = u; return;
      }
    }
    const S = this.shield; if (S) this.shieldStep(dt, c);
    // lying down: not in the water or behind a shield; it rules out running, jumping and the crouch
    if (this.swim || (S && S.k > 0)) c.prone = false;
    if (c.prone) { c.crouch = false; c.run = false; c.jump = false; }
    this.proneK = clamp(this.proneK + (c.prone ? 1 : -1) * dt / MOVE.proneTime, 0, 1);
    this.leanStep(dt, c);
    this.crouchK =clamp(this.crouchK + (c.crouch && !this.swim ? 1 : -1) * dt / MOVE.crouchTime, 0, 1);
    if (this.grounded) this.jumpPen = Math.max(0, this.jumpPen - dt * MOVE.jumpDecay);
    // movement in the horizontal plane, relative to where the soldier is looking
    const sp = (this.swim ? 1.6 : this.proneK > 0 ? MOVE.proneSpeed : c.crouch ? 1.4 : c.run ? this.def.speed : 2.6) * (this.swim ? 1 : (this.slot === 2 ? MELEE_RULES.move : w.st.move) * (S && S.k > 0 ? S.cfg.walk * (S.aim > 0.5 ? S.cfg.aimWalk : 1) : this.ads > 0.5 && !c.run ? HANDLING.adsMove : 1));
    const len = Math.hypot(c.mx, c.mz) || 1, mx = (c.mx / len) * (Math.abs(c.mx) > 0 || Math.abs(c.mz) > 0 ? 1 : 0), mz = (c.mz / len) * (Math.abs(c.mx) > 0 || Math.abs(c.mz) > 0 ? 1 : 0);
    const s = Math.sin(this.look), co = Math.cos(this.look);
    // the wanted velocity (mz forward, mx right) is reached over a short time (MOVE in js/core/movecfg.js): a little
    // momentum, lazier with a heavier gun, hardly any steering in the air. mvx / mvz: his own velocity over the deck or ground.
    const tx = (-s * mz + co * mx) * sp, tz = (-co * mz - s * mx) * sp, ws = Math.hypot(tx, tz), hs = Math.hypot(this.mvx, this.mvz);
    const heavy = 1 - Math.max(0, 1 - (this.slot === 2 ? 1 : w.st.move)) * MOVE.heavy;
    const rate = (this.swim ? MOVE.swimAccel : !this.grounded && this.airT > 0.09 ? MOVE.airAccel : (ws >= hs - 1e-6 ? (c.run ? MOVE.sprintAccel : MOVE.accel) : MOVE.decel) * heavy) * dt;
    const dvx = tx - this.mvx, dvz = tz - this.mvz, dv = Math.hypot(dvx, dvz);
    if (dv <= rate) { this.mvx = tx; this.mvz = tz; } else { this.mvx += (dvx / dv) * rate; this.mvz += (dvz / dv) * rate; }
    let wx = this.mvx, wz = this.mvz;
    this.ownV = Math.hypot(wx, wz);
    if (this.kx || this.kz) { wx += this.kx; wz += this.kz; const kd = Math.exp(-5 * dt); this.kx *= kd; this.kz *= kd; if (Math.abs(this.kx) + Math.abs(this.kz) < 0.05) this.kx = this.kz = 0; }   // shoved by an explosion
    this.moving = Math.min(1, this.ownV / sp) || 0;
    if (this.on) {
      const ship = this.on;
      if (!ship.alive && ship.sinkT > 6) { this.on = null; } else {
        // move in the ship's frame so the deck carries us along
        const sy = Math.sin(-ship.yaw), cy = Math.cos(-ship.yaw), lx = wx * cy + wz * sy, lz = -wx * sy + wz * cy;
        // walls, turrets and the rest (js/sim/surface.js): slide along them; bumped = the step was cut short (marines steer round)
        _test.ship = ship;
        if (lx || lz) { if (!slide(_test.fn, this.local.x, this.local.z, this.local.x + lx * dt, this.local.z + lz * dt, this.local.y, _mv)) this.bumpT = this.t; this.local.x = _mv.x; this.local.z = _mv.z; }
        if (c.jump && this.grounded) { this.vy = 4.6; this.grounded = false; this.jumped(); }
        this.vy -= 9.81 * dt; this.local.y += this.vy * dt;
        _l.copy(this.local); const d = deckUnder(ship, _l, 0.7);
        if (d && this.local.y <= d.y) { if (!this.grounded) this.landed(-this.vy); this.local.y = d.y; this.vy = 0; this.grounded = true; }
        else if (d && this.grounded && this.vy <= 0 && this.local.y - d.y < 0.45) { this.local.y = d.y; this.vy = 0; } // walking down stairs: the feet stay on the treads
        else if (!d) { // walked off the edge: now in free fall in the world
          ship.toWorld(this.local, this.pos); this.on = null; this.grounded = false; this.vel.copy(ship.vel);
        } else this.grounded = false;
        if (this.on) { ship.toWorld(this.local, this.pos); this.vel.copy(ship.vel); if (ship.model.interior) this.inside = inZones(ship.model.interior.zones, this.local, 0.05); }
      }
    }
    if (!this.on) {
      // on an island: bunkers and trees stop people too (swimmers and those standing still need no test)
      if (this.swim || (!wx && !wz)) { this.pos.x += wx * dt; this.pos.z += wz * dt; }
      else { if (!slide(blockedWorld, this.pos.x, this.pos.z, this.pos.x + wx * dt, this.pos.z + wz * dt, this.pos.y, _mv)) this.bumpT = this.t; this.pos.x = _mv.x; this.pos.z = _mv.z; }
      if (c.jump && this.grounded && !this.swim) { this.vy = 4.6; this.grounded = false; this.jumped(); }
      this.vy -= 9.81 * dt; this.pos.y += this.vy * dt;
      surfaceBelow(this.pos, surf, 0.7);
      const wy = waveHeight(this.pos.x, this.pos.z);
      if (surf.type === 'water' || (surf.type === 'ground' && surf.y < wy - 1.2)) {
        if (this.pos.y <= wy - 1.25) { if (!this.swim && this.vy < -4) fx.splash(this.pos, 2.5); this.pos.y = wy - 1.25; this.vy = 0; this.swim = true; this.grounded = false; }
        else if (this.pos.y > wy) this.swim = false;
      } else {
        this.swim = false;
        if (this.pos.y <= surf.y) {
          if (this.vy < -13) this.damage((-this.vy - 13) * 9, null, null, null);
          if (!this.grounded) this.landed(-this.vy);
          this.pos.y = surf.y; this.vy = 0; this.grounded = true;
          if (surf.type === 'deck') { this.on = surf.ship; surf.ship.toLocal(this.pos, this.local); this.local.y = surf.localY; }
        } else this.grounded = false;
      }
      this.vel.set(wx, this.vy, wz);
    }
    if (!this.alive) return;
    this.footsteps(dt, c);
    this.yaw = this.look; _q.setFromAxisAngle(YA, this.look); this.quat.copy(_q);
    this.state = this.swim ? 'swim' : this.proneK > 0.5 ? (this.moving > 0.1 ? 'crawl' : 'prone') : c.crouch ? 'crouch' : this.moving > 0.1 ? (c.run ? 'run' : 'walk') : c.fire || this.isPlayer ? 'aim' : 'idle';
    this.box.y1 = this.proneK > 0.5 ? MOVE.proneBox : c.crouch ? 1.25 : 1.85;
    if (V2) {
      // sprinting carries the rifle low: no firing until it has come back up. Off the ground for a moment = jumping or falling.
      this.airT = this.grounded || this.swim ? 0 : this.airT + dt; this.land = Math.max(0, this.land - dt * 3.2);
      if (this.state === 'run') this.sprintT = MOVE.sprintOut * (1 + Math.max(0, 1 - w.st.move) * MOVE.sprintOutHeavy); else this.sprintT = Math.max(0, this.sprintT - dt);
      if (this.airT > 0.09 && !this.swim) this.state = 'air';
      if ((this.camDist || 0) < 500) {
        const e = this._ex; e.fire = this.t - this.shotT; e.reload = w.reloadT > 0 ? 1 - w.reloadT / w.st.reload : -1; e.vy = this.vy; e.land = this.land; e.dist = this.camDist || 0;
        e.lean = this.leanK; e.speed = this.ownV; e.vx = co * this.mvx - s * this.mvz; e.vf = -s * this.mvx - co * this.mvz; e.back = c.mz < -0.3; e.strafe = e.back ? 0 : clamp(c.mx, -1, 1) * (Math.abs(c.mz) > 0.3 ? 0.6 : 1); e.shield = S; e.melee = this.melee;
        animateSoldier(this.lod0, this.state, this.t, this.moving, this.lookPitch, e); this.groundShadow();
      }
    } else if ((this.camDist || 0) < 500) animateSoldier(this.lod0, this.state, this.t, this.moving, this.lookPitch);
    if (c.fire && !this.swim) this.shoot();
  }
  // Footsteps (MOVE.steps in js/core/movecfg.js): one a half stride of the figure's own gait, so the sound keeps time with the
  // feet. The sound is the surface's (a ship's deck: steel, or wood on a deck that says so; on an island sand near the water,
  // grass above; water when swimming), louder at a run; and enemy marines within the gait's reach hear it (noiseT / noiseR,
  // as a shot: js/sim/ai.js knows()), so a sprint gives him away and a crawl hardly does.
  footsteps(dt, c) {
    const k = this.swim ? 'swim' : this.proneK > 0.5 ? 'crawl' : c.crouch ? 'crouchwalk' : c.run && this.moving > 0.5 ? 'run' : 'walk', S = MOVE.steps[k], g = GAIT[k];
    const len = g ? (g.front + g.back) / g.stance / 2 : S.len;
    if ((!this.grounded && !this.swim) || this.ownV < 0.3) { this._stepD = len * 0.6; return; }   // (the first step after a stop comes soon)
    this._stepD = (this._stepD || 0) + this.ownV * dt; if (this._stepD < len) return; this._stepD -= len;
    if (!(world.t - this.noiseT < AWARE.heard && this.noiseR > S.heard)) { this.noiseT = world.t; this.noiseR = S.heard; }   // (a shot just fired still carries further)
    if (!this.isPlayer && (this.camDist || 1e9) > MOVE.stepAudible) return;
    let snd = 'stepWater';
    if (!this.swim) { if (this.on) snd = this.on.model && this.on.model.woodDeck ? 'stepWood' : 'stepSteel'; else snd = this.pos.y - waveHeight(this.pos.x, this.pos.z) < MOVE.sandUp ? 'stepSand' : 'stepGrass'; }
    audio.play(snd, { pos: this.pos, vol: S.vol * (this.isPlayer ? MOVE.ownSteps : 1), pitch: rand(0.9, 1.1) });
  }
  // a landing: how hard (m/s), for the knees of the figure and the dip of the first-person rifle
  landed(v) { if (v < 1.2) return; this.landV = v; this.landN++; this.land = clamp(v / 9, 0.15, 1); }
  // the soft shadow under the feet lies in the plane of the deck the soldier stands on
  groundShadow() {
    const sh = this.lod0.userData.shadow; if (!sh) return;
    if (this.on && this.on.quat) { _qs.copy(this.quat).invert().multiply(this.on.quat); sh.quaternion.copy(_qs); } else sh.quaternion.identity();
    if (!this.grounded && this.alive) sh.visible = false;
  }
  // how wide the next round scatters, in radians: hip or aimed (by how far the sight is up), wider on the move and in the
  // air, tighter crouched. Computer-controlled marines fire shouldered but hurried, and far wider while dazzled.
  // The player's aimed share is tight on the first round of a burst and opens round by round (RECOIL_RULES: bloomNow).
  spread() {
    const st = this.w.st, c = this.ctl, a = this.ads, bip = c.crouch && st.crouch ? st.crouch.ads || 1 : 1;
    const S = this.shield, sh = S && S.k > 0 ? S.cfg : null;   // behind the Tactical: wider from the hip beside its edge
    if (!this.isPlayer) return (st.ads / 1000) * HANDLING.aiSpread * (this.dazzT > world.t ? LIGHT.dazzleSpread : 1) * (sh ? lerp(sh.hip, sh.aimSpread, S.aim) : 1);
    const R = RECOIL_RULES, n = this.t - this.shotT <= R.rest ? this.burstN | 0 : 0; this.bloomNow = Math.min(R.bloomMax, R.firstShot + R.bloom * n);
    let s = lerp(st.hip * (sh ? sh.hip : 1), st.ads * bip * (sh ? sh.aimSpread : 1) * this.bloomNow, a) / 1000;
    s *= 1 + (1 - a) * HANDLING.moveSpread * this.moving * (c.run || !this.grounded ? 2 : 1); if (c.crouch) s *= HANDLING.crouchSpread;
    s *= 1 + this.jumpPen; if (this.proneK > 0.5) s *= MOVE.proneSpread;
    return s;
  }
  shoot() {
    const w = this.w, st = w.st;
    if (this.cd > 0 || w.reloadT > 0 || this.swapT > 0 || this.meleeOn) return false;   // (a blade in hand, or a quick strike on its way: no round is fired)
    if (V2 && this.sprintT > 0) return false;
    if (this.proneK > 0 && this.proneK < 1) return false;   // getting down or up: the gun is not on target
    const S = this.shield; if (S && S.k > 0 && (!S.cfg.fire || !S.up || (S.cfg.pistolOnly && this.slot !== 1))) return false;   // the Heavy: never; the Tactical: the pistol, once it is up
    if (!st.auto && this.isPlayer) { if (this._held) return false; this._held = true; }   // one round a press
    if (w.mag <= 0) { if (!this._dry) { this._dry = true; audio.play('dryFire', { pos: this.pos }); } this.reload(); return false; }
    this._dry = false;
    this.eye(_a); this.aimDir(_b); _a.addScaledVector(_b, 0.8);
    const burst = this.t - this.shotT <= RECOIL_RULES.rest ? this.burstN | 0 : 0;   // rounds already fired in this burst (RECOIL_RULES)
    w.def.spread = this.spreadNow = this.spread(); this.bloomShot = this.bloomNow;   // (bloomShot: the bloom this round was fired with)
    // The cool-down: the gun's interval, plus what was left over when it ran out within this very step (the trigger held
    // through). The simulation steps in whole 1/60 s, so without the carry every gun fired slower than its stated rate
    // (9 a second as 8.57, 12 as 10). After a pause nothing is carried: no faster first round, no faster tapping.
    const iv = (1 / st.rof) * (!st.auto && !this.isPlayer ? 1.6 : 1);
    // The round flies the line from the eye (it goes where the crosshair is) but is drawn leaving the gun's muzzle, and
    // never touches this marine: it starts ahead of him and his own rounds pass him by (js/sim/weapons.js).
    const from = this.muzzleAt(_l), fpv = this.isPlayer && this.hideBody;
    weapons.fireGun(this, w.def, _a, _b, null, true, from, !fpv); this.cd = iv + (this.cd > -(this.stepDt || 0) ? this.cd : 0); w.mag--; this.shots++; this.burstN = burst + 1; this.shotT = this.t; w.shotAds = this.ads > 0.5;
    // the report: computer-controlled marines within the gun's noise radius know where it came from, and (unless it is
    // suppressed) the shooter flashes on enemy radar
    this.noiseT = world.t; this.noiseR = st.noise;
    if (st.reveal > 0) { this.flashT = world.t + AWARE.radarFlash; this.flashR = AWARE.flashRange * st.reveal; }
    return true;
  }
  reload() { const w = this.w; if (this.meleeOn) return false; if (w.reloadT <= 0 && w.mag < w.st.mag) { w.reloadT = w.st.reload; return true; } return false; }
  onKilled() { if (this.gun) { this.gun.manned = null; this.gun = null; } if (this.aboard) { world.remove(this); return; } /* body stays a few seconds, see update */ }
}
