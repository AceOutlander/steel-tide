// Pictures and numbers for recoil (a ?devtest page on the local test server, in a battle as a marine). It only LOOKS: it
// fires the player's gun out to sea and writes down where each round goes, with no sound (devtest pages are muted).
//   const r = await import('./tools/tests/recoilshots.js')
//   await r.spray('m4a1', 'i6b-spray-m4a1')         a burst held down (aimed, nobody pulling the mouse) as it lands on a target
//                                                   15 m away: each round a numbered dot, the aim's own path a line
//   await r.first('m4a1')                           how far single, rested shots land from the aim at 15 m (cm, mean and worst)
//   await r.sheet('i6b-spray-before', ['m4a1', 'aug', 'mp5', 'glock17'])   the sprays side by side
// Pictures go through the test server's /__save into C:\dev\steel-tide-covers\<dir>\ (dir defaults to mega-phase2).
const S = () => window.__steelTide;
const DIR = 'mega-phase2', STEP = 1 / 60, D = 15;

async function post(canvas, name, dir = DIR, q = 0.9) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
const V = () => new (S().THREE.Vector3)();
/** the player's marine with this gun in hand (the battle's own loadout is put back by a fresh page), facing out to sea */
export async function arm(id, fit = {}) {
  const s = S(), u = s.player.unit, A = await import('../../js/core/arsenal.js'); if (s.app.state === 'paused') s.app.resume();
  u.invuln = s.world.t + 1e6; s.player.mode = 'first';
  const side = A.defaultGun(u.nation, 'side').id; u.setLoadout({ main: { id, fit }, side: { id: side, fit: {} }, ret: 'red', shield: '', melee: A.MELEE_DEFAULT });
  if (u.on && u.on.type === 'carrier') { u.local.set(-30, u.local.y, 60); }
  s.player.yaw = u.look = (u.on ? u.on.yaw : 0) + Math.PI / 2; s.player.pitch = 0; s.input.mlmb = false; s.input.mrmb = false;
  s.app.advance(0.8); return u;
}
// every round fired by the player: its true direction (the spread drawn the same way js/sim/weapons.js draws it)
function tap(list) {
  const s = S(), W = s.weapons || null; return import('../../js/sim/weapons.js').then(({ weapons }) => {
    const orig = weapons.fireGun;
    weapons.fireGun = function (owner, def, pos, dir) {
      if (!owner.isPlayer) return orig.apply(this, arguments);
      const R = Math.random, got = []; Math.random = () => { const v = R(); got.push(v); return v; };
      try { return orig.apply(this, arguments); } finally {
        Math.random = R; const sp = def.spread, d = V().copy(dir);
        if (got.length >= 3) { d.x += -sp + 2 * sp * got[0]; d.y += -sp + 2 * sp * got[1]; d.z += -sp + 2 * sp * got[2]; } d.normalize();
        list.push({ d, aim: V().copy(dir), spread: sp });
      }
    };
    return () => { weapons.fireGun = orig; };
  });
}
// a direction -> where it meets a wall D metres ahead of the first aim (cm: x right, y up)
function onWall(d, F, R, U) { const f = d.dot(F); return { x: (d.dot(R) / f) * D * 100, y: (d.dot(U) / f) * D * 100 }; }
/**
 * Hold the trigger (an automatic) or tap it as fast as it fires (a pistol) for n rounds, aimed, without pulling against the
 * recoil. -> { pts: [{ x, y }], aims: [{ x, y }] } in cm on a wall 15 m away, from the first aim.
 */
export async function burst(id, n = 30, fit = {}) {
  const s = S(), u = await arm(id, fit), I = s.input, list = [], undo = await tap(list);
  I.mrmb = true; s.app.advance(0.7);
  const yaw = s.player.yaw, pitch = s.player.pitch, F = V().set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const R = V().set(Math.cos(yaw), 0, -Math.sin(yaw)), U = V().crossVectors(R, F).normalize();
  n = Math.min(n, u.w.st.mag);
  const auto = u.w.st.auto;
  try {
    const per = Math.max(2, Math.ceil(60 / u.w.st.rof));   // a pistol: one press each time it can fire again
    for (let i = 0; i < 900 && list.length < n; i++) { I.mlmb = auto || i % per === 0; s.app.advance(STEP); I.endFrame(); }
  } finally { I.mlmb = false; undo(); }
  s.app.advance(0.1); const after = { yaw: s.player.yaw, pitch: s.player.pitch };
  s.app.advance(1.2); const rest = { yaw: s.player.yaw, pitch: s.player.pitch };
  I.mrmb = false; s.app.advance(0.3);
  const deg = (a) => +(a * 57.2958).toFixed(2);
  return { id, auto, pts: list.map((q) => onWall(q.d, F, R, U)), aims: list.map((q) => onWall(q.aim, F, R, U)), climb: deg(after.pitch - pitch), drift: deg(-(after.yaw - yaw)), back: deg(after.pitch - rest.pitch) };
}
/** single rested aimed shots: how far each lands from where the sight points (cm at 15 m) */
export async function first(id, n = 16, fit = {}) {
  const s = S(), u = await arm(id, fit), I = s.input, list = [], undo = await tap(list); I.mrmb = true; s.app.advance(0.7);
  try { for (let i = 0; i < n; i++) { I.mlmb = true; s.app.advance(STEP); I.endFrame(); I.mlmb = false; s.app.advance(1.5); I.endFrame(); } } finally { I.mlmb = false; undo(); }
  I.mrmb = false; s.app.advance(0.3);
  const off = list.map((q) => q.d.angleTo(q.aim) * D * 100);
  return { id, mean: +(off.reduce((a, b) => a + b, 0) / off.length).toFixed(1), worst: +Math.max(...off).toFixed(1), spread: +(list[0].spread * 1000).toFixed(2) };
}
// one target, drawn: rings every 25 cm, the rounds numbered in order (light to dark), the aim's own path a line
function draw(g, x0, y0, W, H, r, title) {
  const k = W / 300, cx = x0 + W / 2, cy = y0 + H - 70 * k;   // 3 m across; the first aim 70 cm above the bottom
  g.fillStyle = '#e9e4d6'; g.fillRect(x0, y0, W, H); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1;
  for (let rr = 25; rr < 400; rr += 25) { g.beginPath(); g.arc(cx, cy, rr * k, 0, 7); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(x0, cy); g.lineTo(x0 + W, cy); g.moveTo(cx, y0); g.lineTo(cx, y0 + H); g.stroke();
  const P = (p) => [cx + p.x * k, cy - p.y * k];
  g.strokeStyle = '#2c6cff'; g.lineWidth = 2; g.beginPath(); r.aims.forEach((p, i) => { const [x, y] = P(p); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
  g.font = '600 10px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  r.pts.forEach((p, i) => { const [x, y] = P(p), t = i / Math.max(1, r.pts.length - 1); g.fillStyle = `rgb(${Math.round(230 - 200 * t)},${Math.round(60 - 40 * t)},${Math.round(40 + 20 * t)})`; g.beginPath(); g.arc(Math.min(x0 + W - 6, Math.max(x0 + 6, x)), Math.min(y0 + H - 6, Math.max(y0 + 6, y)), 7, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(String(i + 1), Math.min(x0 + W - 6, Math.max(x0 + 6, x)), Math.min(y0 + H - 6, Math.max(y0 + 6, y))); });
  g.textAlign = 'left'; g.textBaseline = 'top'; g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(x0, y0, W, 38); g.fillStyle = '#fff'; g.font = '600 12px system-ui, sans-serif';
  g.fillText(title, x0 + 6, y0 + 3); g.font = '11px system-ui, sans-serif'; g.fillText(`${r.pts.length} rounds, aimed, 15 m. Climb ${r.climb}°, drift ${r.drift}°, back down ${r.back}° in 1.2 s`, x0 + 6, y0 + 20);
}
/** the sprays of several guns side by side (each fired on its own, from the same place) */
export async function sheet(name, ids, n = 30, dir = DIR) {
  const W = 360, H = 480, out = document.createElement('canvas'); out.width = ids.length * (W + 6) + 6; out.height = H + 12; const g = out.getContext('2d');
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); const res = [];
  const A = await import('../../js/core/arsenal.js');
  for (let i = 0; i < ids.length; i++) { const r = await burst(ids[i], n); res.push({ id: r.id, climb: r.climb, drift: r.drift, back: r.back }); draw(g, 6 + i * (W + 6), 6, W, H, r, A.GUN[ids[i]].name + (r.auto ? '' : ' (rapid taps)')); }
  await post(out, name, dir); return res;
}
/** first person: n frames (one a frame, 60 a second) from the first round of a short burst, from the hip or aimed */
export async function kick(id, name, n = 10, ads = false, every = 1, dir = DIR, hold = 4) {
  const s = S(), u = await arm(id), I = s.input, src = s.gfx.renderer.domElement, frames = [];
  I.mrmb = ads; s.app.advance(0.7); I.mlmb = true;
  for (let i = 0; i < n * every; i++) { s.app.advance(STEP); I.endFrame(); if (i === hold - 1) I.mlmb = false; s.app.present(STEP, true, false); if (i % every === 0) { const c = document.createElement('canvas'); c.width = src.width / 2; c.height = src.height / 2; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); frames.push({ c, t: (i + 1) * STEP, shots: u.shots }); } }
  I.mlmb = false; I.mrmb = false; s.app.advance(0.5);
  const cw = frames[0].c.width, ch = frames[0].c.height, cols = 5, rows = Math.ceil(frames.length / cols), out = document.createElement('canvas');
  out.width = cols * (cw + 4) + 4; out.height = rows * (ch + 4) + 4; const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.font = '600 13px system-ui, sans-serif'; g.textBaseline = 'top';
  const s0 = frames[0].shots - 1;
  frames.forEach((f, i) => { const x = 4 + (i % cols) * (cw + 4), y = 4 + Math.floor(i / cols) * (ch + 4); g.drawImage(f.c, x, y); const l = `${(f.t * 1000).toFixed(0)} ms  round ${f.shots - s0}`; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(l).width + 10, 19); g.fillStyle = '#fff'; g.fillText(l, x + 5, y + 3); });
  return post(out, name, dir);
}
