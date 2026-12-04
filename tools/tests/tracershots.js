// Tracers and rounds: do they start at the muzzle, only go forward, and never pass through the shooter? (a ?devtest page)
//   const t = await import('./tools/tests/tracershots.js')
//   await t.marines()                  every marine gun, first person and third person (the player's own marine)
//   await t.vehicle('corvette')        a ship's turret; 'attackheli' the helicopter's chin gun; 'fighter' the jet's cannon
//   await t.sheet('i6c-tracers', ...)  the same, each case a picture with its numbers, on one contact sheet
// It forces every round to be a tracer, fires, and reads the tracer streaks the game draws (weapons.js tracerMesh) frame
// by frame: each streak's two ends against where the round left the muzzle and the way the gun pointed.
const S = () => window.__steelTide;
const STEP = 1 / 60, DIR = 'mega-phase2';
const V = () => new (S().THREE.Vector3)();
function tracerMesh() { let m = null; S().gfx.scene.traverse((o) => { if (!m && o.isInstancedMesh && o.renderOrder === 9 && o.material && o.material.color && o.material.color.r > 2) m = o; }); return m; }
// every streak drawn now: { head, tail }
function streaks() {
  const m = tracerMesh(), T = S().THREE, out = [], M = new T.Matrix4(), p = V(), q = new T.Quaternion(), s = V(); if (!m) return out;
  for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); M.decompose(p, q, s); const back = V().set(0, 0, 1).applyQuaternion(q); out.push({ head: p.clone(), tail: p.clone().addScaledVector(back, s.z) }); }
  return out;
}
// distance from point p to segment a-b
function segDist(p, a, b) { const ab = V().subVectors(b, a), t = Math.max(0, Math.min(1, V().subVectors(p, a).dot(ab) / Math.max(1e-9, ab.lengthSq()))); return p.distanceTo(V().copy(a).addScaledVector(ab, t)); }
// closest distance between two segments (sampled finely: good to a centimetre here)
function segSeg(a, b, c, d) { let m = 1e9; for (let i = 0; i <= 40; i++) { const p = V().lerpVectors(a, b, i / 40); m = Math.min(m, segDist(p, c, d)); } return m; }
/**
 * Fire `n` rounds as the player (fire() presses the trigger) with every round a tracer, and follow their streaks for
 * `frames` frames. -> { shots, seen, startGap (m: nearest a streak's back end came to the muzzle line's start), behind (m:
 * furthest any streak end was behind the muzzle, along the gun), side (m: furthest off the line it was fired along), body
 * (m: nearest a streak came to the marine's own body axis; null for vehicles), ok }
 */
async function follow(fire, n = 3, frames = 10, cap = null, hold = 6) {
  const s = S(), u = s.player.unit, shots = [], W = (await import('../../js/sim/weapons.js')).weapons, orig = W.fireGun;
  W.fireGun = function (owner, def, pos, dir, inherit, sound, from) { if (owner === u) { owner._tracers = {}; shots.push({ m: V().copy(from || pos), d: V().copy(dir).normalize(), vel: V().copy(inherit || V()), sp: def.speed, t0: -1 }); } return orig.apply(this, arguments); };
  let seen = 0, startGap = 1e9, behind = 0, side = 0, body = u.kind === 'soldier' ? 1e9 : null, shot = null;
  try {
    for (let k = 0; k < n; k++) {
      const n0 = shots.length; fire(true); for (let i = 0; i < hold && shots.length === n0; i++) { s.app.advance(STEP); s.input.endFrame(); } fire(false);
      for (let f = -1; f < frames; f++) {   // (f = -1: the frame the round was fired in)
        if (f >= 0) { s.app.advance(STEP); s.input.endFrame(); } s.app.present(STEP, true, false);
        if (cap && k === 0 && f === -1) shot = cap();   // (the picture: the frame the round was fired in)
        for (const sh of shots.slice(n0)) {
          // the muzzle and the line now (the shooter may be moving: a jet carries its rounds along at its own speed)
          const t = (f + 2) * STEP, M = V().copy(sh.m).addScaledVector(sh.vel, t), far = sh.sp * (t + STEP * 2);
          for (const st of streaks()) {
            const a = V().subVectors(st.head, M), along = a.dot(sh.d), off = V().copy(a).addScaledVector(sh.d, -along).length();
            if (along < -2 || along > far + 5 || off > 3 + along * 0.03) continue;   // (not this round's streak)
            seen++; const bt = V().subVectors(st.tail, M), bAlong = bt.dot(sh.d), bOff = V().copy(bt).addScaledVector(sh.d, -bAlong).length();
            startGap = Math.min(startGap, Math.max(0, bAlong)); behind = Math.max(behind, -Math.min(along, bAlong)); side = Math.max(side, Math.max(off, bOff) - Math.max(along, 0) * 0.03);
            if (body !== null) { const f0 = V().copy(u.pos), f1 = V().copy(u.pos).setY(u.pos.y + (u.proneK > 0.5 ? 0.4 : 1.6)); body = Math.min(body, segSeg(st.tail, st.head, f0, f1)); }
          }
        }
      }
      s.app.advance(0.3);
    }
  } finally { W.fireGun = orig; s.input.mlmb = false; }
  const r = { shots: shots.length, seen, startGap: +startGap.toFixed(2), behind: +behind.toFixed(3), side: +side.toFixed(3), body: body === null ? null : +body.toFixed(2) };
  r.ok = r.shots > 0 && seen > 0 && r.behind < 0.05 && r.startGap < 2.5 && r.side < 0.35 && (body === null || body > 0.25);
  return { r, shot };
}
function grab(label) { const src = S().gfx.renderer.domElement, c = document.createElement('canvas'); c.width = 320; c.height = Math.round((320 * src.height) / src.width); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c.label = label; return c; }
/** every marine gun, first and third person */
export async function marines(pics = false) {
  const s = S(), A = await import('../../js/core/arsenal.js'), R = await import('./recoilshots.js'), out = [], caps = [];
  for (const g of A.GUNS.filter((x) => x.ready)) for (const mode of ['first', 'chase']) {
    await R.arm(g.id); s.player.mode = mode; s.app.advance(0.6);
    const { r, shot } = await follow((on) => { s.input.mlmb = on; }, 3, 10, pics ? () => grab(`${g.name}, ${mode === 'first' ? 'first person' : 'third person'}`) : null);
    out.push({ gun: g.id, view: mode, ...r }); if (shot) { shot.r = r; caps.push(shot); }
  }
  return { out, caps };
}
/** a vehicle the player drives: its gun fired with the trigger (a ship: its main guns) */
export async function vehicle(type, pics = false) {
  const s = S(), u = s.dev.spawn(type, 'aethia'); s.player.mode = u.kind === 'ship' ? 'gunner' : 'chase'; s.app.advance(1);
  if (u.kind === 'jet' || u.kind === 'heli') s.dev.fly(4);   // off the deck first
  if (u.isAir) { s.player.pitch = 0; }
  if (u.fw) { const k = Object.keys(u.fw).find((x) => u.fw[x] && u.fw[x].def && u.fw[x].def.type !== 'missile'); if (k) u.selKey = k; }   // the jet: its cannon
  const { r, shot } = await follow((on) => { s.input.mlmb = on; s.input.lmbHit = on; }, 2, 14, pics ? () => grab(`${u.def.label || type}`) : null, 240);
  if (shot) shot.r = r; return { out: { unit: type, ...r }, caps: shot ? [shot] : [] };
}
/** the contact sheet: every case's picture (the third frame after the trigger) with its numbers */
export async function sheet(name = 'i6c-tracers', types = ['corvette', 'attackheli', 'fighter'], dir = DIR) {
  const m = await marines(true), rows = [...m.out], caps = [...m.caps];
  for (const t of types) { const v = await vehicle(t, true); rows.push(v.out); caps.push(...v.caps); }
  const cols = 6, W = 320, H = caps.length ? caps[0].height : 180, out = document.createElement('canvas'); out.width = cols * (W + 4) + 4; out.height = Math.ceil(caps.length / cols) * (H + 4) + 4;
  const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.textBaseline = 'top';
  caps.forEach((c, i) => {
    const x = 4 + (i % cols) * (W + 4), y = 4 + Math.floor(i / cols) * (H + 4), r = c.r; g.drawImage(c, x, y);
    g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x, y, W, 32); g.fillStyle = r.ok ? '#8affa0' : '#ff8a7a'; g.font = '600 12px system-ui, sans-serif'; g.fillText((r.ok ? 'OK  ' : 'FAIL  ') + c.label, x + 4, y + 2);
    g.fillStyle = '#fff'; g.font = '10px system-ui, sans-serif'; g.fillText(`starts ${r.startGap} m ahead · behind ${r.behind} m · off line ${r.side} m${r.body === null ? '' : ' · body ' + r.body + ' m'}`, x + 4, y + 18);
  });
  const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.88)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
  return rows;
}
