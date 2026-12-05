// Computer-controlled crews: ship captains, submarine commanders, pilots, helicopter crews and marines.
import { world } from '../world/world.js';
import { MAP } from '../core/config.js';
import { V3, clamp, rand, wrapPi, angDiff, pick } from '../core/util.js';
import { weapons } from './weapons.js';
import { spot, makeWay } from './rearm.js';
import { flyToward, seekLock } from './jet.js';
import { WEAPONS, REARM } from '../core/config.js';
import { AWARE, HANDLING, LIGHT, SHIELD_AI, MELEE_AI } from '../core/arsenal.js';

const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3();
const sgn = (nation) => (nation === 'aethia' ? 1 : -1);
const enemyCarrier = (u) => world.carriers[u.nation === 'aethia' ? 'extro' : 'aethia'];
const ownCarrier = (u) => world.carriers[u.nation];

function nearestEnemy(u, filter, maxD = 1e9) {
  let best = null, bd = maxD;
  for (const e of world.units) { if (!e.alive || e.nation === u.nation || !e.seen || !filter(e)) continue; const d = e.pos.distanceTo(u.pos); if (d < bd) { bd = d; best = e; } }
  return best;
}

// ---- ships -----------------------------------------------------------------------------------------------------------------
class ShipAI {
  constructor(u, slot) { this.u = u; this.slot = slot || new V3(); this.think = rand(0, 1); this.target = null; this.side = Math.random() < 0.5 ? 1 : -1; this.heading = u.yaw; this.thr = 0.6; this.orbit = rand(0, 6.28); }
  update(dt) {
    const u = this.u; this.think -= dt;
    if (this.think <= 0) { this.think = 1 + Math.random() * 0.5; this.plan(); }
    // steer toward the planned heading
    const err = angDiff(u.yaw, this.heading);
    u.ctl.rudder = clamp(err * 2.2, -1, 1); u.ctl.throttle = this.thr * (Math.abs(err) > 1.2 ? 0.7 : 1);
    if (u.slowFor > world.t) u.ctl.throttle = Math.min(u.ctl.throttle, 0.2);   // one of our submarines is coming to the dock (rearm.js)
    // ...and on its run in astern: hold the course steady so it can line up (unless land or the edge of the area is close ahead)
    if (u.steadyFor > world.t && world.terrain(u.pos.x - Math.sin(u.yaw) * 350, u.pos.z - Math.cos(u.yaw) * 350) < -30 && Math.max(Math.abs(u.pos.x), Math.abs(u.pos.z)) < MAP.half - 900) u.ctl.rudder = 0;
  }
  plan() {
    const u = this.u, def = u.def, type = u.type, home = ownCarrier(u), foe = enemyCarrier(u);
    const isSurf = (e) => e.kind === 'ship' || (e.kind === 'sub' && e.depth < 4);
    const big = type === 'battlecruiser' || type === 'superdestroyer';
    let tg = nearestEnemy(u, isSurf, big ? 12000 : 7000);
    if (big && foe && foe.alive && foe.seen && foe.pos.distanceTo(u.pos) < 6500 && (!tg || tg.def.armor < 2)) tg = foe;
    this.target = tg; u.aiTarget = tg;
    let gx, gz, thr = 0.7;
    if (type === 'carrier') {
      // the flagship keeps to its own waters on a slow racetrack, and turns away from anything that gets close
      this.orbit += 0.012; gx = Math.sin(this.orbit) * 1100; gz = sgn(u.nation) * (MAP.carrierZ + Math.cos(this.orbit) * 500); thr = 0.5;
      if (tg && tg.pos.distanceTo(u.pos) < 3200) { gx = u.pos.x + (u.pos.x - tg.pos.x); gz = u.pos.z + (u.pos.z - tg.pos.z); thr = 1; }
    } else if (tg) {
      const d = tg.pos.distanceTo(u.pos), pref = big ? 4800 : type === 'corvette' ? 2600 : 800;
      const brg = Math.atan2(-(tg.pos.x - u.pos.x), -(tg.pos.z - u.pos.z));
      // close to gun range, then turn broadside so every turret bears
      let h; if (d > pref * 1.25) h = brg; else if (d < pref * 0.6) h = brg + this.side * 2.0; else h = brg + this.side * 1.25;
      gx = u.pos.x - Math.sin(h) * 1000; gz = u.pos.z - Math.cos(h) * 1000; thr = d > pref * 1.25 ? 1 : 0.75;
      if (Math.random() < 0.03) this.side *= -1;
    } else if (home && home.alive && type !== 'patrol') {
      // screen formation around the carrier, pushed toward the enemy
      _a.copy(this.slot).applyAxisAngle(_b.set(0, 1, 0), home.yaw).add(home.pos); gx = _a.x; gz = _a.z - sgn(u.nation) * 900;
      thr = Math.hypot(gx - u.pos.x, gz - u.pos.z) > 600 ? 0.9 : 0.45;
    } else {
      // patrol boats range ahead toward the enemy fleet
      const fz = foe && foe.alive ? foe.pos.z : -sgn(u.nation) * MAP.carrierZ, fxp = foe && foe.alive ? foe.pos.x : 0;
      gx = fxp + this.slot.x * 2; gz = fz + sgn(u.nation) * 1500; thr = 0.9;
    }
    let h = Math.atan2(-(gx - u.pos.x), -(gz - u.pos.z));
    h = this.avoid(h);
    this.heading = h; this.thr = thr;
  }
  // steer around islands, other ships and the map edge
  avoid(h) {
    const u = this.u, L = u.dims.length, look = L * 4 + 250;
    for (const is of world.avoid.length ? world.avoid : world.islands) { // (the islands and the oil platforms: world.setMap)
      const dx = is.x - u.pos.x, dz = is.z - u.pos.z, d = Math.hypot(dx, dz), R = is.r * 1.3 + L * 0.8;
      if (d > R + look) continue;
      const brg = Math.atan2(-dx, -dz), off = angDiff(h, brg), half = Math.asin(clamp(R / Math.max(d, R + 1), 0, 1));
      if (Math.abs(off) < half + 0.25) { const side = off >= 0 ? -1 : 1; h = brg + side * (half + 0.45); if (d < R) h = brg + Math.PI; }
    }
    for (const o of world.units) {
      if (o === u || (o.kind !== 'ship' && o.kind !== 'sub') || !o.alive) continue;
      const dx = o.pos.x - u.pos.x, dz = o.pos.z - u.pos.z, d = Math.hypot(dx, dz), R = (L + o.dims.length) * 0.75;
      if (d > R + L * 2) continue;
      const brg = Math.atan2(-dx, -dz), off = angDiff(h, brg);
      if (Math.abs(off) < 0.9) h = brg + (off >= 0 ? -1 : 1) * 1.2;
    }
    const m = MAP.half - 900;
    if (Math.abs(u.pos.x) > m || Math.abs(u.pos.z) > m) h = Math.atan2(u.pos.x, u.pos.z);
    return h;
  }
}

class SubAI extends ShipAI {
  constructor(u, slot) { super(u, slot); this.evade = 0; this.fireT = rand(4, 10); this.launchT = rand(40, 90); }
  update(dt) {
    const u = this.u;
    if (u.transit) return;
    if (u.dockedTo) { if (u.service) return; if (u.makeWay) { u.makeWay = false; u.undock(); return; }   // another of ours needs the dock
      this.launchT -= dt; if (this.launchT <= 0 && !u.dockedTo.isPlayer) u.undock(); return; }   // restocking: wait for it
    // just cast off from a dock at the surface: straight astern until the bow is well clear of the dock arms, and under again
    // as soon as the boat has backed half its length (bow: metres from the dock point to the bow)
    const left = u.leftShip;
    if (left) {
      const bow = left.alive ? left.toWorld(left.model.dock.pos, _d).sub(u.pos).setY(0).length() - u.dims.length / 2 : 1e9;
      if (bow < 25 && world.t < u.undockT + 12) { u.ctl.throttle = -0.35; u.ctl.rudder = 0; u.depthT = bow > 0 ? REARM.sub.near : 0; return; }
      u.leftShip = null; u.undockT = 0;
    }
    if (u.undockT > world.t) { u.ctl.throttle = -0.35; u.ctl.rudder = 0; return; }
    // sent home by the player: make for the ship's dock unless there is a fight close by, and dock when in position
    let home = this.returnTo;
    if (home && (!home.alive || !home.model.dock || (home.docked && home.docked !== u && !(u.tubes && u.tubes.ready <= 0 && u.tubes.stock <= 0)))) { home = this.returnTo = null; u.returnTo = null; }
    if (home && u.canDock(home)) { u.dock(home); this.homing = false; return; }
    super.update(dt);
    if (home && this.homing) {
      // Going to a dock: under water all the way. Deep for the run home, periscope depth close in, and up to the surface only
      // in the last stretch astern of a dock that is at the surface, once it is lined up with the ship and the dock is free.
      // A dock under the waterline is entered submerged.
      const dk = home.model.dock, R = REARM.sub, d = home.toWorld(dk.under ? dk.exit : dk.pos, _a).sub(u.pos).setY(0).length();
      const up = !dk.under && this.final && d <= R.surfaceAt && !home.docked && !home.dockBusy && (u.depth < 3 || Math.abs(angDiff(u.yaw, home.yaw)) < 0.5);
      u.scope = false; u.depthT = d > R.nearAt ? R.transit : up ? 0 : R.near;
      // on the run in: steer for the ship's centreline 60 m ahead of the boat, re-aimed every step, so it comes up the wake
      // straight and the dock takes it at the first pass (aiming at the dock itself made it weave when close)
      if (this.final) { home.toWorld(_c.set(0, 0, home.toLocal(u.pos, _d).z - 60), _b); u.ctl.rudder = clamp(angDiff(u.yaw, Math.atan2(-(_b.x - u.pos.x), -(_b.z - u.pos.z))) * 2.2, -1, 1); }
      return;
    }
    this.fireT -= dt; this.evade -= dt;
    if (u.lastHitT && world.t - u.lastHitT < 1) this.evade = 30;
    const tg = this.target;
    u.scope = false;
    if (this.evade > 0) { u.depthT = 90; u.ctl.throttle = 1; return; }
    u.depthT = 13;
    if (tg && u.tubes) {
      const d = tg.pos.distanceTo(u.pos), brg = Math.atan2(-(tg.pos.x - u.pos.x), -(tg.pos.z - u.pos.z));
      u.scope = d < 4000;
      if (d < 2600 && Math.abs(angDiff(u.yaw, brg)) < 0.3 && this.fireT <= 0 && u.depth < 20) { if (u.fireTorpedo(tg)) this.fireT = rand(5, 9); }
      if (d < 500) this.evade = 20;
    }
  }
  plan() {
    const u = this.u, foe = enemyCarrier(u);
    const isSurf = (e) => e.kind === 'ship' && e.type !== 'patrol';
    let tg = nearestEnemy(u, isSurf, 9000); this.target = tg; u.aiTarget = tg;
    let gx, gz, thr = 0.6;
    // nothing left to fire: go to the nearest friendly dock and restock
    if (u.tubes && u.tubes.ready <= 0 && u.tubes.stock <= 0) { const sp = spot(u); if (sp) { if (!this.returnTo) { this.returnTo = sp.ship; u.returnTo = sp.ship; } makeWay(sp, u); } }
    const home = this.returnTo; this.homing = false; this.final = false;
    if (home && home.alive && !(tg && u.tubes && u.tubes.ready > 0 && tg.pos.distanceTo(u.pos) < 2200)) {
      // come up astern of the ship, then run in along its wake to the dock
      const dk = home.model.dock, zc = dk.under ? dk.exit.z + 20 : dk.pos.z + 20; home.toWorld(_c.set(0, 0, zc + 230), _a); home.toWorld(_c.set(0, 0, zc), _b);
      // on final: in the wake astern of the dock and heading roughly the ship's way (a boat that arrives pointing the other
      // way goes round by the gate first)
      const lx = home.toLocal(u.pos, _d).x, lz = _d.z, onFinal = lz > zc - 10 && Math.abs(lx) < 60 + (lz - zc) * 0.5 && Math.abs(angDiff(u.yaw, home.yaw)) < 1.2;
      if (onFinal) {
        gx = _b.x; gz = _b.z; thr = lz - zc > 150 ? 1 : 0.7;
        if (lz - zc < 300 && home.slowFor > world.t) home.steadyFor = world.t + 3;   // a ship that has slowed down for the boat (rearm.js makeWay) also stops turning while it lines up
        // The last 100 m: no more than 6 m/s faster than the ship (the dock does not take a boat coming in faster). While
        // another boat is in the dock it keeps station astern, and while it is still coming up it only creeps closer,
        // instead of running in under the ship.
        if (lz - zc < 100) {
          const busy = home.docked || home.dockBusy, closing = busy ? 0 : !dk.under && u.depth > 1.5 && lz - zc < 30 ? 1.5 : 6;
          thr = Math.min(thr, clamp((home.speed + closing) / u.def.speed, busy ? 0 : 0.1, 1));
        }
      } else { gx = _a.x; gz = _a.z; thr = 1; }
      // (off final the way to the gate goes round every ship, the one it is going home to as well: never under its keel)
      this.homing = true; this.final = onFinal; this.heading = Math.atan2(-(gx - u.pos.x), -(gz - u.pos.z)); if (!onFinal) this.heading = this.avoid(this.heading); this.thr = thr; return;
    }
    if (this.evade > 0 && tg) { gx = u.pos.x * 2 - tg.pos.x; gz = u.pos.z * 2 - tg.pos.z; thr = 1; }
    else if (tg) { const d = tg.pos.distanceTo(u.pos); if (u.tubes || d > 2600) { gx = tg.pos.x + tg.vel.x * 20; gz = tg.pos.z + tg.vel.z * 20; } else { gx = u.pos.x; gz = u.pos.z + sgn(u.nation) * 100; thr = 0.2; } thr = d > 2000 ? 0.9 : 0.4; }
    else { gx = (foe && foe.alive ? foe.pos.x : 0) + this.slot.x; gz = (foe && foe.alive ? foe.pos.z : -sgn(u.nation) * MAP.carrierZ) + sgn(u.nation) * 2500; thr = 0.8; }
    this.heading = this.avoid(Math.atan2(-(gx - u.pos.x), -(gz - u.pos.z))); this.thr = thr;
  }
}

// ---- fixed-wing pilots -----------------------------------------------------------------------------------------------------
class JetAI {
  constructor(u) { this.u = u; this.state = 'patrol'; this.think = rand(0, 1); this.wp = new V3(); this.target = null; this.evadeT = 0; this.dir = new V3(0, 0, -1); this.newWp(); this.runT = 0; this.cloakT = 0; }
  newWp() {
    const u = this.u, s = sgn(u.nation), t = u.type;
    if (t === 'recon') this.wp.set(rand(-3000, 3000), rand(1500, 2200), s * rand(3200, 5600));
    else if (t === 'bomber') this.wp.set(rand(-4000, 4000), rand(900, 1400), s * rand(3000, 6000));
    else this.wp.set(rand(-4500, 4500), rand(450, 1300), s * rand(-1500, 4200));
  }
  update(dt) {
    const u = this.u, c = u.ctl;
    if (u.state !== 'fly') {
      // back on deck after a trip home: when the deck crew have finished, taxi to a catapult and go again
      if (this.state === 'rtb' && u.state === 'deck' && !u.service) { const cv = u.carrier, cat = cv.model.catapults[Math.random() < 0.5 ? 0 : 1]; this.state = 'patrol'; this.final = false; this.newWp(); u.park(cv, cat.pos, cat.yaw); u.launch(cat); }
      c.throttle = u.state === 'deck' || u.state === 'arrest' ? 0 : 1; return;
    }
    if (u.gearDown && this.state !== 'rtb' && world.t - (u.launchT || 0) > 2) u.gearDown = false;
    this.think -= dt; this.evadeT -= dt;
    if (this.think <= 0) { this.think = 0.4 + Math.random() * 0.3; this.plan(); }
    // missile defence: flares and a hard break across the missile's path
    if (u.incoming > 0) { if (u.flareCd <= 0 && Math.random() < 0.05) weapons.dropFlares(u); if (this.evadeT <= 0) { this.evadeT = 3.5; u.fwd(_a); this.breakDir = _b.set(-_a.z, rand(-0.5, 0.3), _a.x).multiplyScalar(Math.random() < 0.5 ? 1 : -1).normalize().clone(); } }
    let dir = this.dir, ab = false, thr = 0.85, rtbFloor = 0;   // rtbFloor: on final approach the usual "stay 110 m up" rule gives way to the deck height
    if (this.evadeT > 0 && this.breakDir) { dir = _d.copy(this.breakDir); ab = true; thr = 1; }
    else if (this.state === 'engage' && this.target) {
      const tg = this.target; _a.copy(tg.pos).sub(u.pos); const d = _a.length(), tof = d / 1000;
      _a.addScaledVector(tg.vel, tof).addScaledVector(u.vel, -tof * 0.3).normalize(); dir = _d.copy(_a); thr = 1; ab = d > 2500;
      u.fwd(_b); const ang = Math.acos(clamp(_b.dot(_a), -1, 1));
      // missiles when locked, guns when close and lined up
      const key = d > 3500 && u.fw.aam_rad && u.fw.aam_rad.ammo > 0 ? 'aam_rad' : u.fw.aam_ir && u.fw.aam_ir.ammo > 0 ? 'aam_ir' : null;
      if (key) { u.selKey = key; if (seekLock(u, WEAPONS[key], _b, dt + 0.35, true) && (u.lockTarget.incoming || 0) < 1 && Math.random() < 0.3) u.fire(key); }
      if (d < 1100 && ang < 0.05 && u.fw.cannon) u.fire('cannon');
      if (d < 350) { dir.y += 0.6; dir.normalize(); }
    } else if (this.state === 'rtb') {
      // Going home to rearm: out to a gate astern of the carrier, then down the line of the landing strip.
      const cv = ownCarrier(u);
      if (!cv || !cv.alive) { this.state = 'patrol'; this.final = false; u.gearDown = false; }
      else {
        const L = cv.model.landing, yawL = cv.yaw + L.yaw, bx = Math.sin(yawL), bz = Math.cos(yawL);   // (bx, bz): pointing astern along the strip
        cv.toWorld(L.touch, _a); const deckY = _a.y, dx = u.pos.x - _a.x, dz = u.pos.z - _a.z, along = dx * bx + dz * bz, across = dz * bx - dx * bz;
        if (!this.final) {
          dir = _d.set(_a.x + bx * 2200 - u.pos.x, deckY + 260 - u.pos.y, _a.z + bz * 2200 - u.pos.z); const dg = dir.length(); dir.normalize(); thr = 0.9; u.gearDown = false;
          if (dg < 600 || (along > 1200 && Math.abs(across) < 300 && u.pos.y < deckY + 500)) this.final = true;
        } else {
          const ahead = Math.max(0, along - 400); dir = _d.set(_a.x + bx * ahead - u.pos.x, deckY + 8 + along * 0.075 - u.pos.y, _a.z + bz * ahead - u.pos.z).normalize();
          thr = u.speed > u.def.stall * 1.55 ? 0.15 : 0.95; u.gearDown = along < 1500; rtbFloor = deckY + 4;
          // over the stern, lined up and low: the wires take it (the same arrest a player's trap ends in)
          if (along < 170 && along > -40 && Math.abs(across) < 45 && u.pos.y - deckY < 40) { u.carrier = cv; u.deckLocal.copy(L.touch); u.deckYaw = L.yaw; u.catV = Math.min(u.speed, 78); u.state = 'arrest'; u.gearDown = true; u.throttle = 0; c.throttle = 0; c.ab = false; this.final = false; return; }
          if (along < -40 || Math.abs(across) > 500) { this.final = false; u.gearDown = false; }   // missed: go round again
        }
      }
    } else if (this.state === 'strike' && this.target) {
      const tg = this.target; _a.set(tg.pos.x + tg.vel.x * 8, 0, tg.pos.z + tg.vel.z * 8);
      const d = Math.hypot(_a.x - u.pos.x, _a.z - u.pos.z); const alt = d > 1500 ? 650 : 480;
      dir = _d.set(_a.x - u.pos.x, (alt - u.pos.y) * 0.6, _a.z - u.pos.z).normalize(); thr = 1; ab = d < 5000;
      if (u.def.cloak && d < 6500 && !u.cloaked && u.cloakCd <= 0) u.toggleCloak();
      u.bombImpact(_b); const miss = Math.hypot(_b.x - _a.x, _b.z - _a.z);
      if (miss < 70 + tg.dims.length * 0.3 || this.runT > 0) { if (this.runT <= 0) this.runT = 1.5; u.fire('bomb'); }
      if (this.runT > 0) { this.runT -= dt; if (this.runT <= 0) { this.state = 'egress'; this.egT = 14; this.newWp(); } }
    } else {
      _a.copy(this.wp).sub(u.pos); if (_a.length() < 900) this.newWp(); dir = _d.copy(_a).normalize();
      if (this.state === 'egress') { this.egT -= dt; ab = true; thr = 1; if (this.egT <= 0) this.state = 'patrol'; }
    }
    // never fly into the sea, the islands or out of the area
    const floor = rtbFloor || Math.max(0, world.terrain(u.pos.x + u.vel.x * 3, u.pos.z + u.vel.z * 3)) + 110;
    const ahead = u.pos.y + u.vel.y * 3.5;
    if (ahead < floor) { dir.y = Math.max(dir.y, 0.5 + (floor - ahead) * 0.01); dir.normalize(); }
    if (u.pos.y > 3200) { dir.y = Math.min(dir.y, -0.15); }
    const lim = MAP.half + 1500; if (Math.abs(u.pos.x) > lim || Math.abs(u.pos.z) > lim) { dir.set(-u.pos.x, 0.05, -u.pos.z).normalize(); }
    if (u.speed < u.def.stall * (rtbFloor ? 1.2 : 1.5)) { thr = 1; ab = true; dir.y = Math.min(dir.y, 0.1); }
    flyToward(u, dir, c); c.throttle = thr; c.ab = ab; this.dir.copy(dir);
  }
  plan() {
    const u = this.u, t = u.type;
    // Out of what it fights with, or badly damaged: home to the carrier to rearm (js/sim/rearm.js). No carrier: carry on.
    if (this.state === 'rtb') return;
    const fw = u.fw, none = (k) => !fw[k] || fw[k].ammo <= 0, out = t === 'fighter' ? none('aam_ir') && none('aam_rad') : t === 'bomber' ? none('bomb') : false;
    if ((out || u.hp < u.maxHp * 0.35) && this.state !== 'strike' && this.evadeT <= 0) { const cv = ownCarrier(u); if (cv && cv.alive) { this.state = 'rtb'; this.final = false; this.target = null; return; } }
    if (t === 'fighter') {
      const tg = nearestEnemy(u, (e) => e.isAir, 9000);
      if (tg) { this.state = 'engage'; this.target = tg; } else if (this.state === 'engage') { this.state = 'patrol'; this.target = null; }
    } else if (t === 'bomber') {
      if (this.state === 'patrol' && u.fw.bomb.ammo > 0) {
        const tg = nearestEnemy(u, (e) => e.kind === 'ship' && e.def.armor >= 1, 16000) || (enemyCarrier(u) && enemyCarrier(u).alive && Math.random() < 0.1 ? enemyCarrier(u) : null);
        if (tg) { this.state = 'strike'; this.target = tg; this.runT = 0; }
      } else if (this.state === 'strike' && (!this.target || !this.target.alive)) { this.state = 'patrol'; this.target = null; }
    }
  }
}

// ---- helicopter crews ------------------------------------------------------------------------------------------------------
// The marine shuttle's numbers. padR: how near the island pad (metres) a landing on the ground counts as "arrived".
// unload: seconds on the island while the marines get out. load: seconds on the carrier before the next trip [least, most].
// liftoff: seconds allowed for the rotor to spool up and the wheels to leave before "still landed" means anything.
const SHUTTLE_CFG = { padR: 80, unload: 7, load: [14, 22], liftoff: 8 };
// The shuttle log (a developer check: dev.shuttleLog() in js/debug.js). Off in normal play; when on, every leg of every
// computer-flown shuttle is noted: { t, id, unit, nation, what, note }. The newest SHUTTLE.max are kept.
export const SHUTTLE = { on: false, max: 400, list: [] };
export function shuttleNote(u, what, note = '') {
  if (!SHUTTLE.on) return;
  SHUTTLE.list.push({ t: Math.round(world.t * 10) / 10, id: u.id, unit: `${u.nation} ${u.type} ${u.name}`, nation: u.nation, what, note }); if (SHUTTLE.list.length > SHUTTLE.max) SHUTTLE.list.shift();
}
class HeliAI {
  constructor(u) { this.u = u; this.think = rand(0, 1); this.goal = new V3(); this.alt = 110; this.target = null; this.state = u.type === 'transport' ? 'load' : 'patrol'; this.wait = rand(8, 16); this.face = null; this.cruise = 1; this.goal.copy(u.pos); this.padShip = null; this.padLocal = new V3(); this.padPrev = new V3(); this.padSeen = null; this.legT = 0; this.strayT = 0; this.trips = 0; }
  update(dt) {
    const u = this.u, c = u.ctl; this.think -= dt;
    if (this.think <= 0) { this.think = 0.5; if (u.type === 'transport') this.planTransport(); else this.planAttack(); }
    if (u.incoming > 0 && u.flareCd <= 0 && Math.random() < 0.04) weapons.dropFlares(u);
    if (this.state === 'load' || this.state === 'unload' || this.state === 'idle' || this.state === 'service') { c.collective = -1; c.pitch = c.roll = c.yaw = 0; u.spool = false; this.wait -= dt; this.padSeen = null; return; }
    u.spool = true;
    if (u.state === 'landed') { c.collective = 1; c.pitch = c.roll = 0; this.padSeen = null; return; }
    // Going to a pad on a ship (padShip, padLocal: set by the plan): aim at where the pad is now, every step, and keep up
    // with the pad itself. A pad far from the ship's pivot moves sideways as she turns, which the ship's own velocity does
    // not show; a helicopter that only chased the pad's place hung astern of it and never came down.
    let gv = null; const ps = this.padShip;
    if (ps && ps.alive) { ps.toWorld(this.padLocal, _a); gv = this.padSeen === ps ? _b.subVectors(_a, this.padPrev).divideScalar(dt) : ps.vel; this.padPrev.copy(_a); this.padSeen = ps; this.goal.copy(_a); } else this.padSeen = null;
    // fly to the goal: lean toward it, hold height, point the nose
    const dx = this.goal.x - u.pos.x, dz = this.goal.z - u.pos.z, d = Math.hypot(dx, dz);
    const wantSp = Math.min(u.def.speed * this.cruise, d * 0.22 + (this.landing ? 0 : 2));
    const vx = (dx / (d || 1)) * wantSp + (gv ? gv.x : 0) - u.vel.x, vz = (dz / (d || 1)) * wantSp + (gv ? gv.z : 0) - u.vel.z;
    const s = Math.sin(u.yaw), co = Math.cos(u.yaw), af = -s * vx - co * vz, ar = co * vx - s * vz;
    c.pitch = clamp(af * 0.09, -1, 1); c.roll = clamp(ar * 0.09, -1, 1);
    const hd = this.face ? Math.atan2(-(this.face.x - u.pos.x), -(this.face.z - u.pos.z)) : d > 60 ? Math.atan2(-dx, -dz) : u.yaw;
    c.yaw = clamp(angDiff(u.yaw, hd) * 1.6, -1, 1);
    let alt = this.alt; const gy = Math.max(0, world.terrain(u.pos.x + u.vel.x * 2, u.pos.z + u.vel.z * 2));
    if (this.landing) { alt = d < 14 ? this.goal.y - 3 : this.goal.y + Math.min(45, 8 + d * 0.35); c.collective = clamp((alt - u.pos.y) * 0.1, d < 14 ? -0.4 : -0.8, 1); }
    else c.collective = clamp((Math.max(alt, gy + 45) - u.pos.y) * 0.08, -0.8, 1);
  }
  planAttack() {
    const u = this.u;
    // on the deck being rearmed: wait for the deck crew, then go back out
    this.padShip = null;
    if (this.state === 'service') { if (!u.service) { this.state = 'patrol'; this.landing = false; } return; }
    // missiles gone or badly damaged: land on the nearest friendly helipad
    const pad = (u.fw.agm && u.fw.agm.ammo <= 0) || u.hp < u.maxHp * 0.4 ? spot(u) : null;
    if (pad) {
      this.target = null; u.aiTarget = null; this.face = null; this.cruise = 0.9; this.alt = 120;
      this.goal.copy(pad.pos); this.padShip = pad.ship; pad.ship.toLocal(pad.pos, this.padLocal); this.landing = pad.d < 300;
      if (u.state === 'landed' && u.on === pad.ship) this.state = 'service';
      return;
    }
    const tg = nearestEnemy(u, (e) => (e.kind === 'ship' && e.def.armor <= 1) || e.kind === 'heli' || (e.kind === 'sub' && e.depth < 3) || (e.kind === 'soldier' && !e.aboard), 8000);
    this.target = tg; u.aiTarget = tg; this.landing = false;
    if (tg) {
      const d = Math.hypot(tg.pos.x - u.pos.x, tg.pos.z - u.pos.z), stand = 1500;
      _a.set(u.pos.x - tg.pos.x, 0, u.pos.z - tg.pos.z).normalize().multiplyScalar(stand); this.goal.set(tg.pos.x + _a.x, 0, tg.pos.z + _a.z); this.alt = 90; this.face = tg.pos; this.cruise = 0.9;
      if (u.fw.agm && u.fw.agm.ammo > 0 && !tg.isAir && tg.kind !== 'soldier') { u.fwd(_b); if (seekLock(u, WEAPONS.agm, _b, 0.5, false) && (u.lockTarget.incoming || 0) < 1 && d < 5200) u.fire('agm'); }
    } else {
      this.face = null; this.cruise = 0.6;
      if (Math.hypot(this.goal.x - u.pos.x, this.goal.z - u.pos.z) < 200 || Math.random() < 0.01) this.goal.set(rand(-3500, 3500), 0, sgn(u.nation) * rand(300, 3200));
      this.alt = 120;
    }
  }
  // the marine shuttle: carrier helipad -> island landing zone -> back
  planTransport() {
    const u = this.u, home = ownCarrier(u), pad = world.pads[u.nation === 'aethia' ? 0 : 1];
    this.face = null; this.cruise = 0.85; this.padShip = null;
    if (this.state === 'load') {
      if (u.state !== 'landed') { this.state = 'return'; return; }
      // marines waiting on the deck climb in
      if (u.on) for (const m of world.units) { if (m.kind === 'soldier' && m.alive && m.nation === u.nation && !m.isPlayer && !m.aboard && !m.gun && m.on === u.on && u.passengers.length < u.def.seats && m.pos.distanceTo(u.pos) < 40) { m.board(u, false); } }
      if (this.wait <= 0 && !u.service) { this.state = 'outbound'; this.alt = 140; this.landing = false; this.goal.set(pad.x, pad.y, pad.z); this.legT = world.t; this.strayT = 0; world.onHeliDepart && world.onHeliDepart(u); shuttleNote(u, 'takeoff', `${u.passengers.length} marines aboard`); }
    } else if (this.state === 'outbound') {
      const d = Math.hypot(pad.x - u.pos.x, pad.z - u.pos.z); this.goal.set(pad.x, pad.y, pad.z); this.landing = d < 260;
      // Down at the landing zone: on the ground (not on a deck) and near the pad. The old test was only "landed and more
      // than 2 m up", which the carrier's own deck (22 m up) met while the rotor was still spooling up for the lift-off:
      // the marines were put straight back on the deck and the shuttle never left the ship.
      if (u.state === 'landed' && !u.on && d < SHUTTLE_CFG.padR) { this.state = 'unload'; this.wait = SHUTTLE_CFG.unload; let n = 0; for (const m of [...u.passengers]) { if (!m.isPlayer) { m.alight(u); m.pos.x += rand(-4, 4); m.pos.z += rand(-4, 4); n++; } } shuttleNote(u, 'landed at the island', `${n} marines off, ${Math.round(d)} m from the pad, ${Math.round(world.t - this.legT)} s flight`); }
      // down somewhere else on the way (a deck under it, a slope short of the pad): noted once; the rotor is kept turning
      // (update below) so it lifts off again and carries on to the pad
      else if (u.state === 'landed' && u.on !== home && world.t - this.legT > SHUTTLE_CFG.liftoff && !this.strayT) { this.strayT = world.t; shuttleNote(u, 'landed short', `${Math.round(d)} m from the pad: lifting off again`); }
      if (u.state !== 'landed') this.strayT = 0;
    } else if (this.state === 'unload') {
      if (this.wait <= 0) { this.state = 'return'; this.landing = false; this.alt = 140; this.legT = world.t; shuttleNote(u, 'leaving the island'); }
    } else if (this.state === 'return') {
      if (!home || !home.alive) { this.goal.set(pad.x + 60, pad.y, pad.z); this.landing = true; if (u.state === 'landed' && world.t - this.legT > SHUTTLE_CFG.liftoff) { this.state = 'idle'; shuttleNote(u, 'no carrier left', 'waiting at the island'); } return; }
      const hp = home.model.helipads[0]; home.toWorld(hp.pos, _a); const d = Math.hypot(_a.x - u.pos.x, _a.z - u.pos.z); this.goal.copy(_a); this.padShip = home; this.padLocal.copy(hp.pos); this.landing = d < 300;
      if (u.state === 'landed' && u.on === home) { this.state = 'load'; this.wait = rand(SHUTTLE_CFG.load[0], SHUTTLE_CFG.load[1]); shuttleNote(u, 'back on the carrier', `${Math.round(world.t - this.legT)} s flight, trip ${++this.trips}`); }   // the deck crew rearm it while it loads (heli.js), and it does not leave before they have finished
    }
  }
}

// ---- marines on foot -------------------------------------------------------------------------------------------------------
// Whom a marine knows about (numbers: AWARE in js/core/arsenal.js): an enemy marine in plain sight (further if it shows a
// laser or a lit flashlight), one whose shot was heard (inside the gun's noise radius, so a suppressor matters), or the
// one who has just hit them.
// He sees only what is ahead of him (AWARE.cone) or right beside him (AWARE.near): an enemy behind him is known by ear (footsteps,
// a shot) or by the hit he takes, so a careful approach from behind works and a sprint is heard.
const sees = (u, e, d) => d < AWARE.sight * e.seenK && (d < AWARE.near || (-Math.sin(u.look) * (e.pos.x - u.pos.x) - Math.cos(u.look) * (e.pos.z - u.pos.z)) > AWARE.cone * d);
const knows = (u, e, d) => sees(u, e, d) || (world.t - e.noiseT < AWARE.heard && d < e.noiseR) || (u.lastHitBy === e && world.t - (u.lastHitT ?? -99) < 6);
function marineTarget(u) {
  let b = null, bd = 420;
  for (const e of world.units) {
    if (!e.alive || e.nation === u.nation) continue;
    if (e.kind === 'soldier') { if (e.aboard) continue; } else if (!(e.kind === 'heli' && e.state === 'landed' && e.seen)) continue;
    const d = e.pos.distanceTo(u.pos); if (d < bd && (e.kind !== 'soldier' || knows(u, e, d))) { bd = d; b = e; }
  }
  return b;
}
class MarineAI {
  constructor(u) { this.u = u; this.think = rand(0, 1); this.target = null; this.goal = null; this.burst = 0; this.err = 0; this.detour = 0; this.side = 0; this.sideT = -9; this.dT = 0; }
  update(dt) {
    const u = this.u, c = u.ctl; this.think -= dt; this.burst -= dt;
    if (u.aboard || u.gun) { c.fire = false; return; }
    if (this.think <= 0) {
      this.think = 0.6 + Math.random() * 0.5;
      this.target = marineTarget(u);
      // the guns: with the rifle empty and the enemy close, the sidearm comes out instead of a magazine change; back to the
      // rifle (and a fresh magazine) when it is quiet or the pistol is empty too. The flashlight goes on below decks.
      const near = this.target && this.target.pos.distanceTo(u.pos) < HANDLING.aiPistol;
      const S = u.shield;
      if (S) {
        // A shield carrier: the Tactical goes up when a known enemy is near or rounds come in from the front, and the marine fights
        // on with the pistol; the Heavy (no firing behind it) goes up only while rounds are coming in from the front, and comes
        // down again to shoot back once it has been quiet. Either stays up SHIELD_AI.hold seconds after the last reason.
        const by = u.lastHitBy, hot = Math.max(u.lastHitT ?? -99, S.hitT) > world.t - SHIELD_AI.hold;
        const front = !by || !by.pos || -Math.sin(u.look) * (by.pos.x - u.pos.x) - Math.cos(u.look) * (by.pos.z - u.pos.z) > 0;
        const reason = !u.swim && ((hot && front) || (S.cfg.fire && !!this.target && this.target.kind === 'soldier' && this.target.pos.distanceTo(u.pos) < SHIELD_AI.raise));
        if (reason) this.shT = world.t;
        const up = world.t - (this.shT ?? -99) < SHIELD_AI.hold * (S.cfg.fire ? 1 : 0.6); if (up !== S.want) u.toggleShield(up);
      }
      if (S && S.k > 0) { /* behind a shield the gun in hand is the shield's business (js/sim/soldier.js) */ }
      else if (u.slot === 0 && u.guns[0].mag <= 0 && near && u.guns[1].mag > 0) u.switchTo(1);
      else if (u.slot === 1 && (!near || u.guns[1].mag <= 0)) { u.switchTo(0); u.reload(); }
      u.w.lightOn = !!u.inside;
      if (!u.on && !this.target) { const pad = world.pads[u.nation === 'aethia' ? 1 : 0]; this.goal = _c.set(pad.x + rand(-25, 25), 0, pad.z + rand(-25, 25)).clone(); } else if (u.on) this.goal = null;
      this.err = rand(-0.05, 0.05) * (u.dazzT > world.t ? LIGHT.dazzleSpread : 1); if (this.target && this.burst < -1) this.burst = rand(0.5, 1.2);   // (dazzled by a flashlight: the aim wanders)
      c.crouch = !!this.target && Math.random() < 0.4;
      this.mlRoll = Math.random() < MELEE_AI.chance;   // (whether he would use the knife, should an enemy come within reach before he thinks again)
    }
    c.mx = 0; c.mz = 0; c.run = false; c.fire = false;
    const tg = this.target;
    if (tg && tg.alive) {
      _a.copy(tg.pos).sub(u.pos); _a.y += 1.0 - (u.ctl.crouch ? 1.1 : 1.6); const d = _a.length();
      u.look = Math.atan2(-_a.x, -_a.z) + this.err; u.lookPitch = Math.atan2(_a.y, Math.hypot(_a.x, _a.z)) + this.err * 0.5;
      if (d > 120 && !u.on) { c.mz = 1; c.run = d > 200; } else if (d < 250) c.fire = this.burst > 0;
      // Close quarters (MELEE_AI in js/core/arsenal.js): an enemy marine within the blade's reach, and the gun empty, being
      // reloaded, or the enemy right up against him: he turns square on and strikes with the knife (a quick strike, with
      // its wind-up, so it can be seen coming), by the chance rolled when he last thought, and not again for a while.
      const M = u.melee;
      if (M && this.mlRoll && tg.kind === 'soldier' && !tg.aboard && world.t - (this.mlT ?? -99) > MELEE_AI.cool) {
        const hd = Math.hypot(tg.pos.x - u.pos.x, tg.pos.z - u.pos.z);
        if (hd <= M.cfg.reach * 0.92 && Math.abs(tg.pos.y - u.pos.y) < 1.2 && (u.w.mag <= 0 || u.w.reloadT > 0 || hd < MELEE_AI.touch)) { u.look = Math.atan2(u.pos.x - tg.pos.x, u.pos.z - tg.pos.z); c.fire = false; if (u.quickMelee()) { this.mlT = world.t; this.mlRoll = false; } }
      }
    } else if (this.goal && !u.on) {
      const dx = this.goal.x - u.pos.x, dz = this.goal.z - u.pos.z; if (Math.hypot(dx, dz) > 12) { u.look = Math.atan2(-dx, -dz); c.mz = 1; c.run = !u.swim; }
      u.lookPitch = 0;
    } else {
      // nobody known and nowhere to go: he looks about him, a new way every few seconds (he sees only ahead: AWARE.cone),
      // so nobody stays unseen behind him for long
      if (!(this.scanT > world.t)) { this.scanT = world.t + rand(1.5, 3); this.scan = wrapPi(u.look + rand(1.2, 2.4) * (Math.random() < 0.5 ? -1 : 1)); }
      u.look = wrapPi(u.look + clamp(wrapPi(this.scan - u.look), -2.5 * dt, 2.5 * dt)); u.lookPitch = 0;
    }
    // walked into something (a bunker, a tree, a wall): sidestep round it for a moment, the other way if that side is shut too
    const bumped = u.bumpT !== undefined && u.t - u.bumpT < 0.12;
    if (c.mz > 0 && bumped && this.detour <= 0) { this.detour = rand(0.9, 1.5); if (!this.side || u.t - this.sideT > 4) this.side = Math.random() < 0.5 ? -1 : 1; this.sideT = u.t; this.dT = 0; this.dP = (this.dP || u.pos.clone()).copy(u.pos); }
    else if (this.detour > 0 && this.dT > 0.5) { if (u.pos.distanceTo(this.dP) < 0.3) { this.side = -this.side; this.detour = rand(1.2, 2); } this.dT = 0; this.dP.copy(u.pos); } // not getting anywhere: try the other way
    if (this.detour > 0) { this.detour -= dt; this.dT += dt; if (c.mz > 0) { c.mx = this.side; c.mz = 0.3; } }
  }
}

export function attachAI(u, slot) {
  if (u.kind === 'ship') u.ai = new ShipAI(u, slot); else if (u.kind === 'sub') u.ai = new SubAI(u, slot);
  else if (u.kind === 'jet') u.ai = new JetAI(u); else if (u.kind === 'heli') u.ai = new HeliAI(u); else if (u.kind === 'soldier') u.ai = new MarineAI(u);
  return u.ai;
}
