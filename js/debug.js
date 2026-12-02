// Developer checks. Loaded only when the address has ?devtest or ?debugtest; players never see any of this.
// Two kinds of helper live here. Pictures, spawning, benches, surveys and sound measurements work on any ?devtest page
// (unattended checks need them). Anything that changes what a player owns (Credits today; unlocks, the store switch or
// edits to the save if they are ever added) works only once the passcode lock is open (js/core/devlock.js): put every
// such helper behind `devlock.open`, and its button in buildPanel(), which is only built after the right code.
import * as THREE from 'three';
import { gfx } from './gfx/renderer.js';
import { ocean, waveHeight } from './gfx/ocean.js';
import { econ, fmtCredits } from './core/economy.js';
import { rankOf } from './core/ranks.js';
import { store } from './core/store.js';
import { devlock, codeHash } from './core/devlock.js';
import { save } from './core/save.js';
import { fx } from './gfx/effects.js';
import { world } from './world/world.js';
import { menus } from './ui/menus.js';
import { LOG as LANDINGS } from './sim/rearm.js';
import { SHUTTLE } from './sim/ai.js';

const S = () => window.__steelTide;
const _look = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3(), _m3 = new THREE.Matrix3();
const BOTH = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
const DIRS = [];
for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) { const n = Math.abs(x) + Math.abs(y) + Math.abs(z); if (n === 1 || n === 3) DIRS.push(new THREE.Vector3(x, y, z).normalize()); }

function canvas(cols, rows) {
  let c = document.getElementById('dev-mosaic');
  if (!c) { c = document.createElement('canvas'); c.id = 'dev-mosaic'; c.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:99999;background:#000'; document.body.appendChild(c); }
  c.width = innerWidth; c.height = innerHeight;
  return { ctx: c.getContext('2d'), w: c.width / cols, h: c.height / rows };
}
function label(ctx, x, y, text, bad) { ctx.font = '12px sans-serif'; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(x, y, ctx.measureText(text).width + 10, 17); ctx.fillStyle = bad ? '#ff6b5e' : '#fff'; ctx.fillText(text, x + 5, y + 13); }

export const dev = {
  // Render several camera views of the live scene into one picture (a grid), so they can be judged side by side.
  // views: [{ p: [x, y, z], l: [x, y, z], fov, t }]
  mosaic(views, cols = 2) {
    const src = gfx.renderer.domElement, cam = gfx.camera, { ctx, w, h } = canvas(cols, Math.ceil(views.length / cols));
    const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
    views.forEach((v, i) => {
      cam.position.set(...v.p); cam.lookAt(_look.set(...v.l)); cam.fov = v.fov || 70; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      S().app.present(0, false, true);
      ctx.drawImage(src, (i % cols) * w, Math.floor(i / cols) * h, w, h);
      if (v.t) label(ctx, (i % cols) * w + 4, Math.floor(i / cols) * h + 4, v.t);
    });
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.updateProjectionMatrix();
    return views.length;
  },
  clear() { document.getElementById('dev-mosaic')?.remove(); },
  // the ocean views: deck height, low flight, straight down from high up, and a long look
  sea(x = 0, z = 0) {
    const s = gfx.sunDir;
    return this.mosaic([
      { t: 'deck height, sun behind', p: [x, 9, z], l: [x - s.x * 200, 0, z - s.z * 200] },
      { t: 'deck height, into the sun', p: [x, 9, z], l: [x + s.x * 200, 2, z + s.z * 200] },
      { t: 'low flight 120 m', p: [x, 120, z], l: [x + 500, 0, z - 600] },
      { t: 'low flight into the sun', p: [x, 120, z], l: [x + s.x * 700, 0, z + s.z * 700] },
      { t: 'straight down from 2500 m', p: [x, 2500, z], l: [x + 1, 0, z + 1], fov: 60 },
      { t: 'distance, 400 m up', p: [x, 400, z], l: [x - 4000, 0, z + 3000], fov: 50 },
    ], 3);
  },

  // ---- cameras ---------------------------------------------------------------------------------------------------------------
  // Is the camera inside a model, or is anything closer than it can draw? Rays go out in 14 directions against the real
  // meshes (both faces): `back` counts directions whose first hit is the INSIDE of a surface (most of them = the camera is
  // inside something), `near` is the distance to the closest surface and `what` names its material.
  inside() {
    const cam = gfx.camera, o = cam.getWorldPosition(new THREE.Vector3()), rc = new THREE.Raycaster(), list = [];
    const walk = (n) => {
      if (!n.visible) return;
      if (n.isMesh && !n.isInstancedMesh && n !== ocean.mesh && n.geometry && n.material && !n.material.isShaderMaterial && n.material.blending !== THREE.AdditiveBlending) {
        if (!n.geometry.boundingSphere) n.geometry.computeBoundingSphere();
        const bs = n.geometry.boundingSphere; _c.copy(bs.center).applyMatrix4(n.matrixWorld);
        if (_c.distanceTo(o) < bs.radius * n.matrixWorld.getMaxScaleOnAxis() + 40) list.push(n);
      }
      for (const k of n.children) walk(k);
    };
    gfx.scene.updateMatrixWorld(); walk(gfx.scene);
    let back = 0, near = 1e9, what = '', under = o.y < waveHeight(o.x, o.z) ? 1 : 0;
    for (const d of DIRS) {
      rc.set(o, d); rc.far = 40; let best = null;
      for (const m of list) { const keep = m.material; m.material = BOTH; const hits = rc.intersectObject(m, false); m.material = keep; if (hits.length && (!best || hits[0].distance < best.distance)) { best = hits[0]; best.mat = keep; } }
      if (!best) continue;
      if (best.distance < near) { near = best.distance; what = best.mat.name || best.object.name || best.mat.type; }
      if (best.face) { _n.copy(best.face.normal).applyMatrix3(_m3.getNormalMatrix(best.object.matrixWorld)); if (_n.dot(d) > 0) back++; }
    }
    return { back, near: near > 1e8 ? null : +near.toFixed(2), what, camNear: cam.near, fov: +cam.fov.toFixed(0), y: +o.y.toFixed(1), under };
  },
  // ---- the passcode lock (js/core/devlock.js) ---------------------------------------------------------------------------------
  // unlock(code): 'ok' | 'wrong' | 'wait'. Open for this page load only. lockState() says where it stands.
  // lockHash(hash): LOCAL TEST SERVER ONLY (false anywhere else): compare against another hash, so a check can open the
  // lock with a throwaway code: dev.lockHash(dev.codeHash('<any throwaway text>')), then dev.unlock('<the same text>').
  unlock(code) { const r = devlock.submit(code); if (r === 'ok') openPanel(); return r; },
  // Marine guns, for looking and for checks. Behind the passcode lock: it hands the player's marine parts that may not be
  // owned (for this battle only; the save is not touched). dev.gun({ sight: 'holo_a', under: 'laser', muzzle: 'supp' },
  // { sight: 'reflex_a' }, 'ocean') fits the main gun and the sidearm and sets the reticle colour; dev.aim(true) brings the
  // sight up and runs the game on until it is there.
  gun(main = {}, side = {}, ret = 'red') {
    if (!devlock.open) return false; const S = window.__steelTide, u = S.player.unit; if (!u || u.kind !== 'soldier') return false;
    u.setLoadout({ main: { id: u.guns[0].id, fit: main }, side: { id: u.guns[1].id, fit: side }, ret }); S.app.advance(0.6); return u.guns.map((g) => g.id + ' ' + JSON.stringify(g.fit));
  },
  aim(on = true, secs = 0.8) { const S = window.__steelTide; S.input.mrmb = !!on; S.app.advance(secs); return S.player.zoom; },
  // Behind the passcode lock: dev.shield('tactical' | 'heavy' | '', up) gives the player's marine a shield (or takes it away)
  // without buying it; up = true raises it at once. dev.shieldHits(n, glass, unit) lands n rounds on a shield's face (glass:
  // on its window), on the player's or on the given marine's.
  shield(id = 'tactical', up = false) {
    if (!devlock.open) return false; const S = window.__steelTide, u = S.player.unit; if (!u || u.kind !== 'soldier') return false;
    u.setShield(id); if (up && u.shield) { u.toggleShield(true); S.app.advance(u.shield.cfg.up + 0.3); } return u.shield ? { id: u.shield.id, up: u.shield.up } : null;
  },
  shieldHits(n = 6, glass = false, unit = null) {
    if (!devlock.open) return false; const u = unit || window.__steelTide.player.unit, S = u && u.shield; if (!S) return false;
    const c = S.cfg, W = c.win; let seed = 11 + S.marks.length; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) { if (glass) u.shieldStruck((r() - 0.5) * W.w * 0.8, W.y + (r() - 0.5) * W.h * 0.7); else u.shieldStruck((r() - 0.5) * c.w * 0.8, c.h * (0.08 + r() * 0.84)); }
    return { marks: S.marks.length, stage: S.stage };
  },
  lockState() { return { open: devlock.open, wait: devlock.wait, fails: devlock.fails, local: devlock.local }; },
  lockHash(hash) { return devlock.useHash(hash); },
  codeHash(code) { return codeHash(code); },
  // Developer Credits: needs the passcode. LOCAL SAVE ONLY: with an account the server holds the Credits and nothing in the
  // game can add to them. A save that has used this is marked (econ.dev) and is not moved into an account at sign-in.
  grant(n = 500000) {
    if (!devlock.open) return false;
    n = Math.floor(Number(n)); if (store.signedIn || !(n > 0)) return false;
    econ.add(n); save.data.econ.dev = true; save.write();
    if (document.querySelector('.screen')) menus.refresh();
    return true;
  },
  // Developer XP: needs the passcode, like grant(). LOCAL SAVE ONLY (with an account the server holds XP). xp(n) adds n
  // rank XP through the game's own path, so ranks are reached, their rewards paid once and PROMOTED shown exactly as in
  // play; xp(n, true) puts the save at exactly n XP with the rewards up to that rank marked as paid and nothing paid by
  // the call itself (going down, the ranks above can be earned, and paid, again: that is what a check wants).
  xp(n = 1000, set = false) {
    if (!devlock.open) return false;
    n = Math.floor(Number(n)); if (store.signedIn || !(n >= 0)) return false;
    if (set) { save.data.econ.xp = n; save.data.econ.rankPaid = rankOf(n); } else econ.addXp(n);
    save.data.econ.dev = true; save.write();
    if (document.querySelector('.screen')) menus.refresh();
    return { xp: econ.xp, rankPaid: save.data.econ.rankPaid, credits: econ.credits };
  },
  // A measured battle without a person at the keys (needs the passcode: it earns Credits and XP on the local save).
  // mode 'captain' (ships): a scripted captain on the player's own controls steers for the nearest enemy in sight (or the
  //   enemy carrier), keeps the reticle on it and holds the trigger for `duty` of every 12 s (1 = always: far deadlier
  //   than a person; a third is nearer to one). mode 'crew' (anything): the unit is worked by its own crew and counted as
  //   the player's; a jet is launched first. A lost unit is replaced after 3 s. The battle runs until a carrier sinks or
  //   for `cap` seconds; at the cap it is closed for the side whose carrier is in better shape, or as lost when level.
  // Call it again with the same arguments until it returns the summary: one call runs for at most about 20 s.
  sortie(type = 'corvette', mode = 'captain', duty = 0.33, cap = 720, nation = 'aethia') {
    if (!devlock.open) return false;
    const s = S(), P = s.player, I = s.input, foe = nation === 'aethia' ? 'extro' : 'aethia', wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x)), t0 = performance.now();
    const take = () => { s.app.state = 'select'; s.app.play(nation, type); if (mode !== 'crew') return; if (P.unit.kind === 'jet') this.fly(6); const u = P.unit; s.battle.releasePlayer(u); u.isPlayer = true; world.player = u; };
    const tick = (fire) => {
      const u = P.unit; let best = null, bd = 1e9;
      for (const e of world.units) { if (!e.alive || e.nation === u.nation || !e.seen || e.kind === 'soldier' || (e.kind === 'sub' && e.depth > 3)) continue; const d = e.pos.distanceTo(u.pos); if (d > 9000) continue; const w = e.isAir ? d * 2.5 : d; if (w < bd) { bd = w; best = e; } }
      const goal = best || world.carriers[foe], dx = goal.pos.x - u.pos.x, dz = goal.pos.z - u.pos.z;
      let want = Math.atan2(-dx, -dz); if (best && Math.hypot(dx, dz) < 2500) want += 1.2; // close in, then turn to open the arcs
      const err = wrap(want - u.yaw); for (const k of ['KeyA', 'KeyD', 'KeyW']) I._release(k);
      if (err > 0.06) I._press('KeyA'); else if (err < -0.06) I._press('KeyD'); if (u.ctl.throttle < 0.85) I._press('KeyW');
      if (best && fire) { const c = gfx.camera.position, ax = best.pos.x - c.x, ay = best.pos.y + 2 - c.y, az = best.pos.z - c.z; P.yaw = Math.atan2(-ax, -az); P.pitch = Math.atan2(ay, Math.hypot(ax, az)); I.lmb = true; I.lmbHit = true; } else I.lmb = false;
      s.app.advance(0.25);
    };
    let o = this._so; if (!o || o.key !== type + mode + nation) { s.battle.start(nation); o = this._so = { key: type + mode + nation, lost: 0, timeUp: false }; take(); }
    while (s.battle.active && performance.now() - t0 < 20000) {
      if (world.t >= cap) { const c = world.carriers, mine = c[nation].hp / c[nation].maxHp, theirs = c[foe].hp / c[foe].maxHp; o.timeUp = true; s.battle.finish(mine > theirs ? nation : foe); break; }
      const u = P.unit; if (!u || !u.alive || s.app.state !== 'battle') { o.lost++; for (let i = 0; i < 180; i++) s.app.step(1 / 60); if (s.battle.active) take(); continue; }
      if (mode === 'captain' && (u.kind === 'ship')) tick((world.t % 12) < 12 * duty); else for (let i = 0; i < 30; i++) s.app.step(1 / 60);
    }
    if (s.battle.active) return { running: Math.round(world.t) };
    I.lmb = false; for (const k of ['KeyA', 'KeyD', 'KeyW']) I._release(k);
    const q = econ.last, out = { type, mode, duty, lost: o.lost, timeUp: o.timeUp, secs: Math.round(world.t), won: q.won, kills: q.kills, assists: q.assists, ships: q.ships, aircraft: q.aircraft, infantry: q.infantry, credits: q.total, bonus: q.bonus, xp: q.xp.total };
    this._so = null; for (let i = 0; i < 600; i++) s.app.step(1 / 60); // on to the results screen
    return out;
  },
  // Sound checks without speakers: renders what fn() plays through the game's whole output chain and measures it.
  // Returns peak (1 = full scale), the time the sound starts, loudness every 0.1 s (dB), and loudness per band:
  // sub 30-80 Hz, low 80-250, mid 250-2000, high above 2000. listen(fn, secs, true) also returns the samples.
  async listen(fn, secs = 6, raw = false) {
    const s = S(), buf = await s.audio.offline(secs, fn); if (!buf) return null;
    const sr = buf.sampleRate, L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, m = new Float32Array(n);
    let peak = 0, over = 0, start = -1; for (let i = 0; i < n; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > peak) peak = a; if (a >= 0.999) over++; if (start < 0 && a > 0.01) start = i / sr; m[i] = (L[i] + R[i]) * 0.5; }
    const db = (x) => Math.round(20 * Math.log10(x + 1e-6)), w = Math.floor(sr * 0.1), env = [];
    for (let i = 0; i < n; i += w) { let e = 0; const j1 = Math.min(n, i + w); for (let j = i; j < j1; j++) e += m[j] * m[j]; env.push(db(Math.sqrt(e / (j1 - i)))); }
    const band = async (lo, hi) => { const c = new OfflineAudioContext(1, n, sr), src = c.createBufferSource(), b = c.createBuffer(1, n, sr); b.copyToChannel(m, 0); src.buffer = b; let node = src; for (let k = 0; k < 2; k++) { if (lo) { const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = lo; node.connect(f); node = f; } if (hi) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hi; node.connect(f); node = f; } } node.connect(c.destination); src.start(); const d = (await c.startRendering()).getChannelData(0); let pk = 0, e = 0; const i0 = Math.max(0, Math.floor((start < 0 ? 0 : start) * sr)), i1 = Math.min(n, i0 + sr); for (let i = i0; i < i1; i++) { e += d[i] * d[i]; if (Math.abs(d[i]) > pk) pk = Math.abs(d[i]); } return db(Math.sqrt(e / (i1 - i0))); };
    const out = { peak: +peak.toFixed(3), samplesAtFullScale: over, start: +start.toFixed(3), env: env.join(' '), firstSecond: { sub: await band(30, 80), low: await band(80, 250), mid: await band(250, 2000), high: await band(2000, 0) } };
    if (raw) out.buf = buf;
    return out;
  },
  // ---- before / after pictures --------------------------------------------------------------------------------------------
  // The same named views every time, each saved as a JPEG by the local test server (POST /__save), so a "before" set and
  // an "after" set can be laid side by side. Local test server only. dir: folder name; only: name prefixes to take.
  // Views: every ship, submarine and aircraft of both nations, the marine (face and full body), the open sea, an island,
  // a wake, an explosion, a burning ship, and the Super Destroyer's rooms.
  async gallery(dir = 'shots', only = null) {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return 'local test server only';
    const s = S(), cam = gfx.camera, src = gfx.renderer.domElement, tmp = document.createElement('canvas'), done = [], skipped = [], V = THREE.Vector3;
    let clk = performance.now();
    const step = (n, fn) => { for (let i = 0; i < n; i++) { clk += 1000 / 60; if (fn) fn(); s.app.frame(clk); } };
    const keepShot = async (name) => { tmp.width = src.width; tmp.height = src.height; tmp.getContext('2d').drawImage(src, 0, 0); const blob = await new Promise((r) => tmp.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); done.push(name); };
    const view = async (name, p, l, fov = 50) => { cam.position.copy(p); cam.lookAt(l); cam.fov = fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); s.app.present(0, false, true); await keepShot(name); };
    const want = (n) => !only || only.some((o) => n.startsWith(o));
    const fwdOf = (u) => { const f = new V(); if (u.fwd) u.fwd(f); else f.set(-Math.sin(u.yaw || 0), 0, -Math.cos(u.yaw || 0)); f.y = 0; return f.normalize(); };
    // a camera position round a unit: ang from the bow, on the sunlit side; distance and height as multiples of its size
    const orbit = (u, ang, distK, hK) => {
      const f = fwdOf(u), r = new V(-f.z, 0, f.x), size = Math.max(u.dims.length, u.dims.span || 0, u.dims.beam || 0), side = r.dot(gfx.sunDir) >= 0 ? 1 : -1;
      const p = new V().copy(u.pos).addScaledVector(f, Math.cos(ang) * size * distK).addScaledVector(r, side * Math.sin(ang) * size * distK); p.y = Math.max(u.pos.y, 0) + size * hK + 1.5;
      return [p, new V(u.pos.x, Math.max(u.pos.y, 0) + size * 0.03, u.pos.z)];
    };
    const AIRK = ['fighter', 'bomber', 'recon', 'transport', 'attackheli'];
    for (const nation of ['aethia', 'extro']) {
      for (const type of ['patrol', 'corvette', 'battlecruiser', 'carrier', 'superdestroyer', 'reconsub', 'attacksub', ...AIRK]) {
        const name = `${type}-${nation}`; if (!want(name)) continue;
        const u = this.spawn(type, nation), air = AIRK.includes(type); s.player.mode = 'chase'; step(40);
        await view(name, ...orbit(u, 0.65, air ? 1.5 : 0.8, air ? 0.3 : 0.2), 45);
        await view(name + '-close', ...orbit(u, 1.15, air ? 0.8 : 0.3, air ? 0.2 : 0.09), 55);
      }
      if (want('marine-' + nation)) {
        const u = this.spawn('marine', nation); s.player.mode = 'chase'; step(40);
        const e = u.eye(new V()), f = u.aimDir(new V()); f.y = 0; f.normalize();
        await view(`marine-${nation}-face`, new V().copy(e).addScaledVector(f, 0.62), new V(e.x, e.y - 0.03, e.z), 30);
        await view(`marine-${nation}-body`, new V().copy(e).addScaledVector(f, 3.3).add(new V(0, -0.45, 0)), new V(e.x, e.y - 0.78, e.z), 40);
      }
    }
    if (want('ocean') || want('island')) {
      const u = this.spawn('corvette', 'aethia'); s.player.mode = 'chase'; step(40);
      const x = u.pos.x + 900, z = u.pos.z + 900, sd = gfx.sunDir, at = (px, py, pz) => new V(px, py, pz);
      if (want('ocean')) {
        await view('ocean-deck-sun-behind', at(x, 9, z), at(x - sd.x * 200, 0, z - sd.z * 200), 70);
        await view('ocean-deck-into-sun', at(x, 9, z), at(x + sd.x * 200, 2, z + sd.z * 200), 70);
        await view('ocean-low-flight', at(x, 120, z), at(x + 500, 0, z - 600), 70);
        await view('ocean-straight-down', at(x, 400, z), at(x + 1, 0, z + 1), 60);
        await view('ocean-distance', at(x, 400, z), at(x - 4000, 0, z + 3000), 50);
        s.input._press('KeyW'); step(1500); s.input._release('KeyW');
        await view('ocean-wake', ...orbit(u, Math.PI * 0.86, 1.5, 0.55), 50);
        await view('ocean-bow-wave', ...orbit(u, 0.5, 0.75, 0.1), 50);
      }
      if (want('island')) {
        const is = world.islands[0];
        if (is) { await view('island-beach', at(is.x + is.r * 1.25, 12, is.z), at(is.x, 6, is.z), 60); await view('island-high', at(is.x + is.r * 1.3, 260, is.z + is.r * 1.3), at(is.x, 0, is.z), 50); } else skipped.push('island: none in the world');
      }
    }
    if (want('explosion') || want('burning')) {
      const u = this.spawn('corvette', 'extro'); s.player.mode = 'chase'; step(40);
      if (want('explosion')) {
        const q = new V(u.pos.x + 400, 12, u.pos.z + 400), c = new V(q.x - 85, 14, q.z - 20);
        fx.explosion(q, 16, false); step(10); await view('explosion-early', c, q, 55); step(55); await view('explosion-late', c, q, 55);
      }
      if (want('burning')) {
        const t = world.units.filter((o) => o.alive && o.kind === 'ship' && !o.isPlayer).sort((a, b) => b.maxHp - a.maxHp)[0];
        if (t) { for (let k = 0; k < 3; k++) t.damage(t.maxHp * 0.26, null, new V(t.pos.x + (k - 1) * t.dims.length * 0.22, 8, t.pos.z)); step(420); await view('burning-ship', ...orbit(t, 0.75, 0.85, 0.22), 45); await view('burning-ship-close', ...orbit(t, 1.3, 0.3, 0.1), 55); }
        else skipped.push('burning: no other ship');
      }
    }
    if (want('interior')) {
      const m = this.spawn('marine', 'aethia', { sd: true }); step(30);
      let ship = m.on && m.on.def.key === 'superdestroyer' ? m.on : world.units.find((o) => o.alive && o.def.key === 'superdestroyer' && o.nation === 'aethia') || world.units.find((o) => o.alive && o.def.key === 'superdestroyer');
      if (!ship && s.battle.spawnSD) { ship = s.battle.spawnSD('aethia'); step(30); }   // the battle did not bring one: add one
      if (!ship) skipped.push('interior: no Super Destroyer in this battle');
      else for (const [name, x, y, z, yaw] of [['corridor-upper', 0, 8, -20, Math.PI], ['mess', 8, 8, -30, Math.PI], ['bunks', -5, 8, -30.7, Math.PI / 2], ['armoury', 5, 8, -5, -Math.PI / 2], ['wardroom', -5, 8, 23, Math.PI / 2],
        ['corridor-lower', 0, 4, -10, Math.PI], ['engine-room', 4.4, 4, -30, Math.PI], ['generators', -5, 4, -27, Math.PI / 2], ['dock-bay', -7.5, -7.6, 66, Math.PI], ['bridge', 0, 24, -55, 0], ['stair-tower', 0, 8, -53, Math.PI]]) {
        m.placeOn(ship, new V(x, y, z)); s.player.mode = 'first'; step(25, () => { s.player.yaw = ship.yaw + yaw; s.player.pitch = -0.04; }); await keepShot('interior-' + name);
      }
    }
    return { dir, saved: done.length, skipped };
  },
  // Frame time in a battle on every preset (and Fast Graphics): average and worst-in-twenty milliseconds per frame, with
  // the draw calls and triangles of the last frame. Each frame is forced to finish on the graphics card before the clock
  // is read. In a hidden browser pane these are for comparing presets and before / after, not real frames per second.
  bench(frames = 240) {
    const s = S(), gl = gfx.renderer.getContext(), px = new Uint8Array(4), out = {}, keep = { q: save.settings.quality, f: save.settings.fast };
    let clk = performance.now();
    // (on a phone or tablet, or a page emulating one, Fast Graphics means Mobile: add ?mobile=0 to compare the two there)
    for (const preset of ['mobile', 'fast', 'low', 'medium', 'high', 'ultra']) {
      save.settings.fast = preset === 'fast'; if (preset !== 'fast') save.settings.quality = preset; gfx.applyQuality();
      this.spawn('battlecruiser', 'aethia'); s.player.mode = 'chase';
      for (let i = 0; i < 180; i++) { clk += 1000 / 60; s.app.frame(clk); }
      const ts = [];
      for (let i = 0; i < frames; i++) { clk += 1000 / 60; const t0 = performance.now(); s.app.frame(clk); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - t0); }
      ts.sort((a, b) => a - b); const info = gfx.renderer.info.render;   // with post-processing on, this counts only the last pass
      const cv = gfx.renderer.domElement;
      out[preset] = { avgMs: +(ts.reduce((a, b) => a + b, 0) / ts.length).toFixed(2), p95Ms: +ts[Math.floor(ts.length * 0.95)].toFixed(2), calls: info.calls, triangles: info.triangles, units: world.units.length, size: gfx.w + 'x' + gfx.h, drawn: gfx.qName, pixels: cv.width + 'x' + cv.height, textures: gfx.renderer.info.memory.textures, geometries: gfx.renderer.info.memory.geometries };
    }
    save.settings.quality = keep.q; save.settings.fast = keep.f; gfx.applyQuality();
    return out;
  },
  // One figure, eight views (whole body from four sides, face, face three-quarter, torso, boots), saved as one JPEG by the
  // local test server. o: buildSoldier options plus { nation, state, t, pitch, moving, dist, turn, lookAt: 'hands' }.
  async person(o = {}, name = 'person', dir = 'people') {
    const s = S(), cam = gfx.camera, src = gfx.renderer.domElement, V = THREE.Vector3, H = await import('./units/v2/human.js');
    if (this._fig) gfx.scene.remove(this._fig);
    const fig = H.buildSoldier(o.nation || 'aethia', o); this._fig = fig;
    const u = s.player.unit, sd = gfx.sunDir; fig.position.set(u ? u.pos.x : 0, 420, u ? u.pos.z : 0); fig.rotation.y = Math.atan2(-sd.x, -sd.z) + (o.turn ?? 0.5); gfx.scene.add(fig);
    H.animateSoldier(fig, o.state || 'idle', o.t ?? 1.3, o.moving || 0, o.pitch || 0, { snap: true, dist: o.dist ?? 0, phase: o.phase, shield: H.shieldEx(o) }); fig.updateMatrixWorld(true);
    const tw = 400, th = 450, out = document.createElement('canvas'); out.width = tw * 4; out.height = th * 2; const ctx = out.getContext('2d');
    const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near }; cam.near = 0.05;
    const views = o.views || [[[0, 0.93, -3.3], [0, 0.93, 0], 34], [[-2.0, 1.15, -2.65], [0, 0.93, 0], 34], [[3.3, 0.93, 0], [0, 0.93, 0], 34], [[0, 0.93, 3.3], [0, 0.93, 0], 34],
      [[0, 1.69, -0.68], [0, 1.675, 0], 30], [[-0.42, 1.7, -0.52], [0, 1.675, -0.02], 30], [[0.45, 1.32, -1.05], [0, 1.24, 0], 40], o.lookAt === 'hands' ? [[-0.55, 0.95, -0.45], [-0.2, 0.84, -0.03], 30] : [[0.5, 0.3, -0.75], [0.03, 0.13, -0.06], 34]];
    views.forEach((v, i) => {
      cam.position.copy(fig.localToWorld(new V(...v[0]))); cam.lookAt(fig.localToWorld(new V(...v[1]))); cam.fov = v[2]; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      s.app.present(0, false, true);
      const sh = src.height, sw = Math.min(src.width, sh * tw / th); ctx.drawImage(src, (src.width - sw) / 2, 0, sw, sh, (i % 4) * tw, Math.floor(i / 4) * th, tw, th);
    });
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix();
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
    return { name, tris: fig.userData.tris };
  },
  // One figure in many poses, one tile each (a deformation check): poses = [{ state, t, phase, moving, pitch, head: [yaw,
  // pitch] (turns the head after the pose), view: [[camera], [target], fov] (figure space), opts (buildSoldier options for
  // this tile only), label }]. o: buildSoldier options.
  async poses(o = {}, poses = [], name = 'poses', dir = 'people', cols = 6) {
    const s = S(), cam = gfx.camera, src = gfx.renderer.domElement, V = THREE.Vector3, H = await import('./units/v2/human.js'), sd = gfx.sunDir, u = s.player.unit;
    const tw = 300, th = 400, rows = Math.ceil(poses.length / cols), out = document.createElement('canvas'); out.width = tw * cols; out.height = th * rows; const ctx = out.getContext('2d');
    const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near }; cam.near = 0.05;
    poses.forEach((P, i) => {
      if (this._fig) gfx.scene.remove(this._fig);
      const fo = { ...o, ...(P.opts || {}) }, fig = H.buildSoldier(fo.nation || 'aethia', fo); this._fig = fig; fig.position.set(u ? u.pos.x : 0, 420, u ? u.pos.z : 0); fig.rotation.y = Math.atan2(-sd.x, -sd.z) + (P.turn ?? o.turn ?? 0.5); gfx.scene.add(fig);
      H.animateSoldier(fig, P.state || 'idle', P.t ?? 1.3, P.moving || 0, P.pitch || 0, { snap: true, dist: 0, phase: P.phase, dead: P.dead });
      if (P.head) { const b = fig.userData.rig2.bones; b[4].rotation.y += P.head[0]; b[4].rotation.x += P.head[1]; b[3].rotation.y += P.head[0] * 0.4; }
      fig.updateMatrixWorld(true);
      const v = P.view || [[-1.6, 1.25, -2.6], [0, 0.85, 0], 36];
      cam.position.copy(fig.localToWorld(new V(...v[0]))); cam.lookAt(fig.localToWorld(new V(...v[1]))); cam.fov = v[2]; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); s.app.present(0, false, true);
      const sh = src.height, sw = Math.min(src.width, sh * tw / th); ctx.drawImage(src, (src.width - sw) / 2, 0, sw, sh, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect((i % cols) * tw, Math.floor(i / cols) * th, tw, 18); ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText(P.label || P.state, (i % cols) * tw + 4, Math.floor(i / cols) * th + 13);
    });
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix();
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
    return { name, n: poses.length };
  },
  // Several figures side by side: each gets a whole-body and a face view. list: buildSoldier options (+ nation, state, t).
  async lineup(list, name = 'lineup', dir = 'people') {
    const s = S(), cam = gfx.camera, src = gfx.renderer.domElement, V = THREE.Vector3, H = await import('./units/v2/human.js'), n = list.length;
    const tw = Math.floor(1600 / n), th = 450, out = document.createElement('canvas'); out.width = tw * n; out.height = th * 2; const ctx = out.getContext('2d');
    const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near }; cam.near = 0.05; const u = s.player.unit, sd = gfx.sunDir, tris = [];
    list.forEach((o, i) => {
      if (this._fig) gfx.scene.remove(this._fig);
      const fig = H.buildSoldier(o.nation || 'aethia', o); this._fig = fig; fig.position.set(u ? u.pos.x : 0, 420, u ? u.pos.z : 0); fig.rotation.y = Math.atan2(-sd.x, -sd.z) + (o.turn ?? 0.45); gfx.scene.add(fig);
      H.animateSoldier(fig, o.state || 'idle', o.t ?? 1.3, o.moving || 0, o.pitch || 0, { snap: true, dist: o.dist ?? 0, phase: o.phase, shield: H.shieldEx(o) }); fig.updateMatrixWorld(true); tris.push(fig.userData.tris[0]);
      (o.views || [[[-0.9, 1.05, -3.2], [0, 0.93, 0], 34], [[-0.2, 1.7, -0.74], [0, 1.66, 0], 30]]).forEach((v, r) => {
        cam.position.copy(fig.localToWorld(new V(...v[0]))); cam.lookAt(fig.localToWorld(new V(...v[1]))); cam.fov = v[2]; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); s.app.present(0, false, true);
        const sh = src.height, sw = Math.min(src.width, sh * tw / th); ctx.drawImage(src, (src.width - sw) / 2, 0, sw, sh, i * tw, r * th, tw, th);
      });
    });
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix();
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.92)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
    return { name, tris };
  },
  // save what the game canvas shows now (after drawing one frame) as a JPEG through the local test server
  async snap(name = 'snap', dir = 'people', draw = true) {
    const src = gfx.renderer.domElement, c = document.createElement('canvas'); if (draw) S().app.present(0, false, true);
    c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
  },
  // Pictures of a ship's walk-in compartments (js/units/v2/cabins.js): the door from the deck, then views inside. Saved as
  // one JPEG of six tiles by the local test server.
  async cabins(type = 'corvette', nation = 'aethia', name = null, dir = 'interiors') {
    const s = S(), cam = gfx.camera, src = gfx.renderer.domElement, V = THREE.Vector3, u = this.spawn(type, nation), inn = u.model.interior; if (!inn || !inn.door) return { type, interior: !!inn };
    let clk = performance.now(); for (let i = 0; i < 20; i++) { clk += 1000 / 60; s.app.frame(clk); }
    const h = inn.hole, d = inn.door, y = d.y + 1.62, xc = (h.x0 + h.x1) / 2, zc = (h.z0 + h.z1) / 2, L = h.z1 - h.z0, W = h.x1 - h.x0, wide = W >= 7.4;
    const views = [[[d.x + d.side * 4.5, y + 0.6, d.z + 3.5], [d.x - d.side * 0.9, y - 0.4, d.z], 50], [[d.x - d.side * 2.6, y, d.z + 0.05], [d.x + d.side * 3, y - 0.3, d.z], 70],
      [[xc, y, h.z0 + 0.6], [xc, y - 0.25, h.z1], 75], [[xc, y, h.z1 - 0.6], [xc, y - 0.25, h.z0], 75],
      wide ? [[xc + 1.2, y, zc - L * 0.3], [h.x1 - 0.3, y - 0.5, zc - L * 0.34], 80] : [[xc, y, zc - L * 0.2], [h.x1, y - 0.6, zc - L * 0.3], 85],
      wide ? [[xc - 1.2, y, zc + L * 0.3], [h.x0 + 0.3, y - 0.5, zc + L * 0.26], 80] : [[xc, y, zc + L * 0.25], [h.x0, y - 0.6, zc + L * 0.1], 85]];
    const tw = 534, th = 400, out = document.createElement('canvas'); out.width = tw * 3; out.height = th * 2; const ctx = out.getContext('2d'), keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near };
    cam.near = 0.08; inn.group.visible = true;
    views.forEach((v, i) => { cam.position.copy(u.toWorld(new V(...v[0]), new V())); cam.lookAt(u.toWorld(new V(...v[1]), new V())); cam.fov = v[2]; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (i > 0) { gfx.setUnderwater(0); } s.app.present(0, false, true); ctx.drawImage(src, (i % 3) * tw, Math.floor(i / 3) * th, tw, th); });
    cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.near = keep.near; cam.updateProjectionMatrix();
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${dir}&name=${name || type + '-' + nation}.jpg`, { method: 'POST', body: blob });
    return { type, rooms: inn.rooms, door: d, size: [+(W).toFixed(1), +(L).toFixed(1)], on: u.interiorOn, visible: inn.group.visible };
  },
  // Helicopter landings (js/sim/rearm.js keeps the log): one entry per touchdown with where it came down relative to the
  // nearest pad (dx, dz, dist against the pad radius r, dy = deck height against the pad's), speed over the sea and over
  // the deck (rel), vertical speed, what held the deck crew back (block), and when the work started, ended, or was left.
  // The first call switches the log on (it is off in normal play). rearmLog(n): the last n; rearmLog('clear'): empty it.
  rearmLog(n = 40) { LANDINGS.on = true; if (n === 'clear') { LANDINGS.list.length = 0; return 0; } return LANDINGS.list.slice(-n); },
  // The marine shuttle (the transport helicopter flown by its own crew): every leg of every trip, both nations:
  // takeoff, landed at the island, leaving the island, back on the carrier, landed short, lost. The first call switches
  // the log on (it is off in normal play). shuttleLog(n): the last n lines; shuttleLog('clear'): empty it.
  shuttleLog(n = 60) { SHUTTLE.on = true; if (n === 'clear') { SHUTTLE.list.length = 0; return 0; } return SHUTTLE.list.slice(-n); },
  tapKey(code, hold = 0.12) { const s = S(); s.input._press(code); s.app.advance(hold); s.input._release(code); },
  spawn(type, nation = 'aethia', opts = {}) { const s = S(); s.app.play(nation, type, opts); s.app.advance(0.5); return s.player.unit; },
  // put a freshly spawned jet in the air: taxi, launch, climb away for `secs`
  fly(secs = 8) { const s = S(), u = s.player.unit; if (u.kind === 'jet') { if (u.state === 'deck') { this.tapKey('KeyE'); s.input._press('ShiftLeft'); s.app.advance(4); } s.app.advance(secs); s.input._release('ShiftLeft'); } else if (u.kind === 'heli') { s.input._press('KeyW'); s.app.advance(secs + 6); s.input._release('KeyW'); } return u.state; },
  // Run camera scenarios and tile the results. Each scenario: { t: label, run(dev, S): set the game up; may return false to skip }
  shots(list, cols = 3) {
    const s = S(), src = gfx.renderer.domElement, { ctx, w, h } = canvas(cols, Math.ceil(list.length / cols)), out = [];
    list.forEach((sc, i) => {
      let err = '';
      try { sc.run(this, s); } catch (e) { err = String(e.message || e); }
      for (let k = 0; k < 20; k++) s.player.camera(1 / 60);
      s.app.present(0, false, true);
      const r = err ? { err } : this.inside(), x = (i % cols) * w, y = Math.floor(i / cols) * h;
      ctx.drawImage(src, x, y, w, h);
      const bad = err || r.back >= (sc.inside ? 99 : 8) || (r.near !== null && r.near < r.camNear * 1.3) || (r.under && !sc.wet);
      label(ctx, x + 4, y + 4, `${sc.t}  ${err || `in ${r.back}/14  near ${r.near} ${r.what}`}`, bad);
      out.push({ t: sc.t, bad: !!bad, ...r });
    });
    return out;
  },
  // ---- model survey -----------------------------------------------------------------------------------------------------------
  // One model on its own over the sea, Ultra preset, sun on its starboard (+X) side: a labelled mosaic of a fixed set of views,
  // saved by the local test server as <dir>/<name>.jpg, plus what was drawn (triangles, draw calls of the colour pass, textures).
  // type: a unit type ('battlecruiser', 'fighter', ...), 'turret:<kind>' (heavy, deckgun, ciws, sam, mg), 'ord:<AAM|SAM|AGM|Bomb|Torpedo>',
  //       or 'world' (no model; o.views are world coordinates).
  // o: { set: 'overview' | 'close' (default overview), views: [[label, [x, y, z] camera, [x, y, z] look, fov]] in model-local
  //      coordinates (bow towards -Z), cols, tw, th, name, dir ('survey'), elev (turret elevation), turn (extra yaw), keep (leave it in the scene) }
  async survey(type, nation = 'aethia', o = {}) {
    const s = S(), cam = gfx.camera, src = gfx.renderer.domElement, V = THREE.Vector3, sd = gfx.sunDir, dir = o.dir || 'survey';
    if (save.settings.quality !== 'ultra' || save.settings.fast) { save.settings.quality = 'ultra'; save.settings.fast = false; gfx.applyQuality(); }
    if (!s.player.unit) this.spawn('corvette', nation);
    if (this._sv) { gfx.scene.remove(this._sv); this._sv = null; }
    const u = s.player.unit, base = new V(u.pos.x + 2600, 0, u.pos.z + 2600);
    let g = null, m = {}, kind = 'world';
    if (type.startsWith('turret:')) {
      const T = await import('./units/v2/turrets.js'), t = T.makeTurretV2(type.slice(7), nation); g = new THREE.Group(); g.add(t.node); t.pitch.rotation.x = o.elev ?? 0.12;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(40, 4, 40), new THREE.MeshStandardMaterial({ color: 0x6d747a, roughness: 0.85 })); slab.position.y = -2; slab.name = 'survey-stand'; g.add(slab);
      m = { turrets: [t] }; kind = 'turret'; base.y = 4;
    } else if (type.startsWith('ord:')) {
      const O = await import('./units/v2/ordnance.js'); g = new THREE.Group(); for (const p of O['build' + type.slice(4)]()) g.add(new THREE.Mesh(p.geo, p.mat)); kind = 'ord'; base.y = 40;
    } else if (type !== 'world') {
      const F = await import('./sim/factory.js'); g = F.BUILDERS[type](nation, 0); m = g.userData.model || {};
      kind = m.gearHeight ? 'air' : m.sailTop != null ? 'sub' : 'ship'; if (kind === 'air') base.y = 120;
      if (m.gear) for (const gr of m.gear) gr.visible = true; if (m.burners) for (const b of m.burners) b.visible = false;
      if (m.interior && m.interior.group) m.interior.group.visible = false;
      if (m.mast && m.mast.userData.up != null) m.mast.position.y = m.mast.userData.up;
    }
    base.y += o.lift || 0;   // e.g. lift a submarine clear of the water to see the whole hull
    // what is drawn: triangles, draw calls (one per mesh or material group), textures
    const stats = { tris: 0, calls: 0, meshes: 0, tex: {}, texMB: 0 };
    if (g) {
      const walk = (n) => { if (!n.visible || n.name === 'survey-stand') return; if (n.isMesh) { const gm = n.geometry, c = (gm.index ? gm.index.count : gm.attributes.position.count) / 3, mats = Array.isArray(n.material) ? n.material : [n.material]; stats.meshes++; stats.tris += c * (n.isInstancedMesh ? n.count : 1); stats.calls += Array.isArray(n.material) && gm.groups.length ? gm.groups.length : 1;
        for (const mt of mats) for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'bumpMap', 'alphaMap', 'clearcoatNormalMap']) { const t = mt && mt[key]; if (t && t.image && t.image.width && !stats.tex[t.uuid]) stats.tex[t.uuid] = `${key} ${t.image.width}x${t.image.height}`; } }
        for (const k of n.children) walk(k); };
      walk(g); stats.tris = Math.round(stats.tris);
      for (const v of Object.values(stats.tex)) { const [w, h] = v.split(' ')[1].split('x').map(Number); stats.texMB += w * h * 4 * 1.33 / 1048576; }
      stats.texMB = +stats.texMB.toFixed(1); stats.tex = Object.values(stats.tex);
      g.updateMatrixWorld(true); this._box = new THREE.Box3().setFromObject(kind === 'turret' ? m.turrets[0].node : g, false);
      g.position.copy(base); g.rotation.y = Math.atan2(-sd.z, sd.x) + (o.turn || 0); gfx.scene.add(g); g.updateMatrixWorld(true); this._sv = g;
    }
    const bmin = g ? this._box.min.clone() : new V(), bmax = g ? this._box.max.clone() : new V();
    const ctr = bmin.clone().add(bmax).multiplyScalar(0.5), ext = bmax.clone().sub(bmin), L = ext.z, B = ext.x, R = ext.length() / 2;
    const loc = (obj) => { const b = new THREE.Box3().setFromObject(obj, false); return g.worldToLocal(b.isEmpty() ? obj.getWorldPosition(new V()) : b.getCenter(new V())); };
    const P = (a) => new V(...a), add = (a, b) => [a.x + b[0], a.y + b[1], a.z + b[2]], arr = (v) => [v.x, v.y, v.z];
    let views = o.views, cols = o.cols, tw = o.tw, th = o.th;
    if (!views && (o.set || 'overview') === 'overview' && g) {
      const fov = 30, asp = 16 / 9, D = (1.08 * Math.max(R, 0.5)) / (Math.tan((fov * Math.PI) / 360) * Math.min(asp, 1.4)), at = arr(ctr);
      const dirv = (x, y, z) => { const d = new V(x, y, z).normalize().multiplyScalar(D); return arr(ctr.clone().add(d)); };
      views = [['front three-quarter', dirv(0.7, 0.3, -0.85), at, fov], ['side', dirv(1, 0.1, 0), at, fov], ['rear three-quarter', dirv(0.7, 0.35, 0.85), at, fov], ['top-down', dirv(0, 1, 0.0001), at, fov, 'top']];
      cols = cols || 2; tw = tw || 800; th = th || 450;
    } else if (!views && kind === 'ship') {
      const decks = (m.decks || []).filter((d) => !d.in), area = (d) => (d.x1 - d.x0) * (d.z1 - d.z0), main = decks.slice().sort((a, b) => area(b) - area(a))[0] || { y: bmax.y * 0.3, x0: -2, x1: 2, z0: -5, z1: 5 }, dY = main.y;
      const fore = decks.filter((d) => area(d) > area(main) * 0.15 && Math.abs(d.y - dY) < 3).sort((a, b) => a.z0 - b.z0)[0] || main;
      const RK = { heavy: 9, deckgun: 3.2, sam: 3, ciws: 2.4, mg: 1.3 }, kinds = ['heavy', 'deckgun', 'sam', 'ciws', 'mg'].filter((k) => (m.turrets || []).some((t) => t.kind === k));
      const tv = (t, label) => { const tp = g.worldToLocal(t.node.getWorldPosition(new V())), r = RK[t.kind] || 2, yaw = t.node.rotation.y, f = new V(-Math.sin(yaw), 0, -Math.cos(yaw)), rt = new V(-f.z, 0, f.x);
        const off = (a, b, c) => arr(tp.clone().addScaledVector(rt, a).addScaledVector(new V(0, 1, 0), b).addScaledVector(f, c));
        return [[`${label} (${t.kind}) close three-quarter`, off(r * 1.7, r * 0.9, r * 1.9), off(0, r * 0.35, r * 0.3), 50], [`${label} (${t.kind}) gunner's eye`, t.kind === 'mg' ? off(0, 1.6, 0.85) : off(r * 0.2, t.pitch.position.y + r * 0.45, -r * 0.85), off(0, t.pitch.position.y, r * 4), 60]]; };
      const sp = (m.spinners || []).map((x) => loc(x.node)).sort((a, b) => b.y - a.y)[0], fn = (m.smoke || [])[0], br = m.view && m.view.bridge;
      views = [['bow', [B * 0.8 + 5, dY + 0.05 * L, bmin.z - 0.06 * L], [0, dY + 0.012 * L, bmin.z + 0.2 * L], 50]];
      if (kinds[0]) views.push(...tv(m.turrets.find((t) => t.kind === kinds[0]), 'main gun'));
      if (br) views.push(['bridge and superstructure', [B * 0.5 + 0.1 * L, br.y + 0.02 * L, br.z - 0.12 * L], arr(br), 50]);
      if (sp) views.push(['mast and sensors', add(sp, [0.06 * L + 6, -0.02 * L - 2, -0.05 * L - 4]), arr(sp), 45]);
      if (fn) views.push(['funnel', [B * 0.5 + 0.05 * L + 3, fn.y + 0.01 * L, fn.z + 0.06 * L], [fn.x, fn.y - 0.02 * L, fn.z], 50]);
      views.push(['stern', [B * 0.8 + 5, dY + 0.04 * L, bmax.z + 0.08 * L], [0, dY, bmax.z - 0.15 * L], 50]);
      const deckAt = (x, z) => decks.filter((d) => x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1).reduce((a, d) => Math.max(a, d.y), -99), ex = B * 0.17, ez1 = bmin.z + 0.2 * L, ez2 = bmin.z + 0.09 * L, y1 = deckAt(ex, ez1), y2 = deckAt(ex * 0.5, ez2);
      views.push(['deck 1.7 m, looking forward', [ex, (y1 > -99 ? y1 : dY) + 1.7, ez1], [0, (y1 > -99 ? y1 : dY) + 1.2, bmin.z], 70]);
      views.push(['deck 1.7 m, looking aft', [ex * 0.5, (y2 > -99 ? y2 : dY) + 1.7, ez2], [0, (y2 > -99 ? y2 : dY) + 4, 0], 70]);
      views.push(['waterline', [B / 2 + 0.05 * L + 4, 2.2 + 0.006 * L, 0.05 * L], [B / 2 - 0.5, 0.3, -0.3 * L], 50]);
      views.push(['hull plating', [B / 2 + 0.03 * L + 3, dY * 0.55, -0.1 * L], [B / 2, dY * 0.5, -0.13 * L], 50]);
      if (kinds[1]) views.push(...tv(m.turrets.find((t) => t.kind === kinds[1]), 'second mount'));
      views = views.slice(0, 12); cols = cols || 3; tw = tw || 533; th = th || 300;
    } else if (!views && kind === 'sub') {
      const st = m.sailTop, br = m.view.bridge, d = (m.decks || [])[0], spn = m.spinners && m.spinners[0] ? loc(m.spinners[0].node) : new V(0, m.axisY, bmax.z);
      views = [['sail', [B * 0.9 + 4, st * 0.8, br.z - 0.12 * L], [0, st * 0.7, br.z], 45], ['sail top and masts', [B * 0.5 + 2, st + 3, br.z - 6], [0, st + 1, br.z + 1], 55], ['bow', [B * 0.8 + 3, 1.5, bmin.z - 0.12 * L], [0, 0, bmin.z + 0.12 * L], 50],
        ['propulsor and stern planes', [B * 0.9 + 3, 0.5, spn.z + 4], arr(spn), 55], ['casing 1.7 m, looking forward', d ? [0.6, d.y + 1.7, (d.z0 + d.z1) / 2 + 6] : [0.6, 3, 6], d ? [0, d.y + 1, d.z0] : [0, 2, bmin.z], 70], ['casing 1.7 m, looking aft', d ? [0.6, d.y + 1.7, d.z0 + 3] : [0.6, 3, -6], d ? [0, d.y + 2.5, d.z1] : [0, 2, bmax.z], 70]];
      cols = cols || 3; tw = tw || 533; th = th || 300;
    } else if (!views && kind === 'air') {
      const ck = m.cockpit ? (m.cockpit.isVector3 ? m.cockpit : m.cockpit.pos || m.cockpit) : new V(0, 1, bmin.z + L * 0.25), e = (m.engines || [])[0] || new V(0, 0, bmax.z * 0.8);
      views = [['cockpit and canopy', [ck.x + 0.12 * L + 1, ck.y + 0.05 * L + 0.8, ck.z - 0.15 * L - 1], arr(ck), 45], ['nose and intakes, low front', [0.3 * B, -0.4, bmin.z - 0.35 * L], [0, 0, bmin.z + 0.3 * L], 45],
        ['engine / exhaust', [e.x + 0.15 * L + 1, e.y + 0.06 * L, e.z + 0.3 * L], arr(e), 45]];
      for (const [i, gr] of (m.gear || []).slice(0, 2).entries()) { const gp = loc(gr); views.push([i ? 'main gear down' : 'nose gear down', [gp.x + 0.15 * L + 1, gp.y - 0.2, gp.z - 0.15 * L], arr(gp), 45]); }
      if (m.spinners && m.spinners[0]) { const hp = loc(m.spinners[0].node); views.push(['rotor hub / propeller', [hp.x + 0.1 * L + 1, hp.y + 0.07 * L + 0.5, hp.z - 0.12 * L], arr(hp), 45]); }
      if (m.pylons && m.pylons[0]) { const p = m.pylons[0]; views.push(['weapons on pylons, from below', [p.x * 1.4 + (p.x < 0 ? -2.5 : 2.5), p.y - 2.2, p.z - 4.5], arr(p), 50]); }
      if (m.turrets && m.turrets[0]) { const tp = loc(m.turrets[0].node); views.push(['gun turret', [tp.x + 2.5, tp.y - 1.2, tp.z - 2.5], arr(tp), 45]); }
      views.push(['underside', [0.25 * B, bmin.y - 0.5 * L, ctr.z + 0.1 * L], arr(ctr), 45]);
      views = views.slice(0, 9); cols = cols || 3; tw = tw || 533; th = th || 300;
    } else if (!views && kind === 'turret') {
      const t = m.turrets[0], pz = t.pitch.position, r = Math.max(R, 1.2), y0 = pz.y * 0.6, mu = t.muzzles[0] ? loc(t.muzzles[0]) : new V(0, pz.y, -r);
      views = [['three-quarter front', [r * 1.3, r * 0.7, -r * 1.4], [0, y0, -r * 0.2], 45], ['three-quarter rear', [r * 1.3, r * 0.8, r * 1.4], [0, y0, 0], 45], ['side', [r * 2, y0 + 0.2 * r, 0], [0, y0, -r * 0.2], 45],
        [t.gunner ? "gunner's eye" : "gunner's eye (over the roof)", t.gunner ? [t.gunner.x, t.gunner.y + 1.62, t.gunner.z] : [r * 0.12, pz.y + r * 0.45, r * 0.55], t.gunner ? [0, pz.y + 0.1, -6] : [0, pz.y, -r * 3], 65],
        ['muzzles close', add(mu, [r * 0.35 + 0.6, r * 0.15, -r * 0.35 - 0.6]), arr(mu), 40], ['top', [0.001, r * 2.4, 0.3 * r], [0, 0, 0], 45]];
      cols = cols || 3; tw = tw || 533; th = th || 300;
    } else if (!views && kind === 'ord') {
      const l = L || 3;
      views = [['three-quarter', [l * 0.55, l * 0.18, -l * 0.6], arr(ctr), 40], ['side', [l * 1.05, 0, 0], arr(ctr), 40], ['nose close', [l * 0.22, l * 0.06, bmin.z - l * 0.2], [0, 0, bmin.z + l * 0.05], 40], ['tail close', [l * 0.25, l * 0.1, bmax.z + l * 0.2], [0, 0, bmax.z - l * 0.08], 40]];
      cols = cols || 2; tw = tw || 800; th = th || 450;
    }
    cols = cols || 3; tw = tw || 533; th = th || 300;
    const rows = Math.ceil(views.length / cols), out = document.createElement('canvas'); out.width = tw * cols; out.height = th * rows; const ctx = out.getContext('2d');
    const keep = { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, near: cam.near, up: cam.up.clone() }, fs = gfx.focusShadow;
    const W = (a) => (g && type !== 'world' ? g.localToWorld(P(a)) : P(a));
    views.forEach((v, i) => {
      const cp = W(v[1]), lp = W(v[2]), dist = cp.distanceTo(lp);
      gfx.focusShadow = (p, r) => fs.call(gfx, lp, Math.max(dist * 0.9, R * 0.6, 40));
      cam.near = Math.max(0.03, Math.min(1, dist * 0.01)); cam.up.set(0, 1, 0);
      if (v[4] === 'top' && g) cam.up.copy(new V(0, 0, -1).applyQuaternion(g.quaternion)).applyAxisAngle(new V(0, 1, 0), -Math.PI / 2);
      cam.position.copy(cp); cam.lookAt(lp); cam.fov = v[3] || 50; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      s.app.present(0, false, true);
      const sh0 = src.height, sw0 = src.width, sw = Math.min(sw0, sh0 * tw / th), sh = Math.min(sh0, sw0 * th / tw);
      ctx.drawImage(src, (sw0 - sw) / 2, (sh0 - sh) / 2, sw, sh, (i % cols) * tw, Math.floor(i / cols) * th, tw, th);
      label(ctx, (i % cols) * tw + 4, Math.floor(i / cols) * th + 4, v[0]);
    });
    gfx.focusShadow = fs; cam.position.copy(keep.p); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.near = keep.near; cam.up.copy(keep.up); cam.updateProjectionMatrix();
    if (g && !o.keep) { gfx.scene.remove(g); this._sv = null; }
    const name = o.name || `${type.replace(':', '-')}-${nation}-${o.set || 'overview'}`;
    const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
    return { name, kind, size: [+B.toFixed(1), +ext.y.toFixed(1), +L.toFixed(1)], views: views.length, src: src.width + 'x' + src.height, ...stats };
  },
};

// ---- the debug panel: only when the address has ?debugtest AND the passcode has been typed. Developer helpers that want a
// button. Until then the page holds only the passcode prompt: no grant button exists to be found or clicked.
const BOX = 'position:fixed;left:10px;bottom:10px;z-index:100000;background:rgba(8,14,20,.94);border:1px solid #ffcf4a;border-radius:6px;padding:8px 10px;font:12px/1.4 system-ui,sans-serif;color:#e8eef2;max-width:270px';
const BTN = 'font:inherit;padding:4px 8px;background:#1d2a35;color:#fff;border:1px solid #47607a;border-radius:4px;cursor:pointer';
const PANEL = /[?&]debugtest/.test(location.search);
function openPanel() { document.getElementById('dev-lock')?.remove(); if (PANEL && devlock.open && !document.getElementById('dev-panel')) buildPanel(); }
function buildPrompt() {
  const box = document.createElement('form'); box.id = 'dev-lock'; box.autocomplete = 'off'; box.style.cssText = BOX;
  box.innerHTML = '<b style="color:#ffcf4a;letter-spacing:.08em">DEBUG</b> <span style="color:#9fb0bb">locked</span><div style="margin-top:6px;display:flex;gap:6px"><input type="password" maxlength="64" placeholder="Passcode" aria-label="Passcode" autocomplete="off" spellcheck="false" style="font:inherit;width:130px;padding:4px 6px;background:#0c141b;color:#fff;border:1px solid #47607a;border-radius:4px"><button type="submit">Unlock</button></div><div id="dev-lock-note" style="margin-top:6px;color:#ff8f80;min-height:1.4em"></div>';
  const inp = box.querySelector('input'), btn = box.querySelector('button'), note = box.querySelector('#dev-lock-note'); btn.style.cssText = BTN;
  let said = '', timer = 0;
  const sync = () => { const w = devlock.wait; inp.disabled = btn.disabled = w > 0; btn.style.opacity = w > 0 ? '.4' : '1'; note.textContent = w > 0 ? `Wrong code. Wait ${w} s.` : said; if (w <= 0) { clearInterval(timer); timer = 0; } };
  // typing here must not steer the game (its key handlers listen on the window)
  for (const ev of ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'click']) box.addEventListener(ev, (e) => e.stopPropagation());
  box.addEventListener('submit', (e) => {
    e.preventDefault(); if (devlock.wait > 0) return;
    const r = devlock.submit(inp.value); inp.value = '';
    if (r === 'ok') { openPanel(); return; }
    said = 'Wrong code.'; sync(); if (devlock.wait > 0 && !timer) timer = setInterval(sync, 500);
  });
  document.body.appendChild(box);
}
function buildPanel() {
  if (!devlock.open) return;
  const box = document.createElement('div'); box.id = 'dev-panel'; box.style.cssText = BOX;
  box.innerHTML = '<b style="color:#ffcf4a;letter-spacing:.08em">DEBUG</b> <span id="dev-credits"></span><div style="margin-top:6px;display:flex;gap:6px"><button data-grant="50000">Grant 50,000</button><button data-grant="500000">Grant 500,000</button></div><div id="dev-note" style="margin-top:6px;color:#9fb0bb"></div>';
  for (const b of box.querySelectorAll('button')) b.style.cssText = BTN;
  const sync = () => {
    const local = !store.signedIn;
    box.querySelector('#dev-credits').textContent = 'Credits: ' + fmtCredits(econ.credits);
    box.querySelector('#dev-note').textContent = local ? 'Grant Credits: local save only. Nothing from a local save is ever moved into an account.' : 'Signed in: Credits are held by the server and cannot be granted here.';
    for (const b of box.querySelectorAll('button')) { b.disabled = !local; b.style.opacity = local ? '1' : '.4'; b.style.cursor = local ? 'pointer' : 'not-allowed'; }
  };
  box.addEventListener('click', (e) => { const n = Number(e.target.dataset && e.target.dataset.grant); if (!n) return; e.stopPropagation(); dev.grant(n); sync(); });
  document.body.appendChild(box); sync(); setInterval(sync, 1000);
}
if (PANEL) buildPrompt();
// the first-person arms' pose test: every named hand pose, the range-of-motion sweeps, every uniform of both nations (js/sim/v2/handtest.js)
dev.hands = async (o, name, dir) => (await import('./sim/v2/handtest.js')).handTest(gfx, o, name, dir);
