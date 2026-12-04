// Pictures and numbers for the marine's movement (a ?devtest page on the local test server, in a battle as a marine).
// Everything here only LOOKS: it drives the player's marine through the same input the keys and the joystick feed, opens
// no lock and makes no sound (devtest pages are muted).
//   const m = await import('./tools/tests/moveshots.js')
//   await m.gait('walk')                     numbers: how far the hips rise and fall over a stride (cm) and how fast a planted
//                                            foot slides (cm/s), measured on the third-person figure ('walk' | 'run' | 'crouch')
//   await m.tpStrip('walk', 'i6a-tp-walk')   8 frames of the third-person figure walking past a camera standing still, a red
//                                            line at the first frame's hip height, the hips' rise and the feet's slide written in
//   await m.fpStrip('i6a-sprint-stop', ...)  frames of the first-person view: sprint, let go, stop
// Pictures go through the test server's /__save into C:\dev\steel-tide-covers\<dir>\ (dir defaults to mega-phase2).
const S = () => window.__steelTide;
const DIR = 'mega-phase2', STEP = 1 / 60;

async function post(canvas, name, dir = DIR, q = 0.9) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
const KEYS = ['throttleUp', 'throttleDown', 'left', 'right', 'run', 'crouch', 'prone', 'leanLeft', 'leanRight', 'jump'];
/** let go of every movement control */
export function release() { const I = S().input; for (const k of KEYS) I.act(k, false); }
/** hold these movement controls (and let go of the others) */
export function hold(...on) { const I = S().input; for (const k of KEYS) I.act(k, on.includes(k)); }
export function setup(mode = 'third') {
  const s = S(), u = s.player.unit; if (s.app.state === 'paused') s.app.resume();
  u.invuln = s.world.t + 1e6; s.player.mode = mode; s.player.pitch = 0; release(); u.ctl.prone = false;
  // on the carrier: the same clear stretch of flight deck every time, facing the bow
  if (u.on && u.on.type === 'carrier') { u.local.set(-15, u.local.y, 80); s.player.yaw = u.look = u.on.yaw; }
  s.app.advance(1); return u;
}
const _v = () => new (S().THREE.Vector3)();
// the world height of the hips, and of both ankles (x, y, z), of the player's figure now
function bones(u) {
  const rig = u.lod0.userData.rig2, b = rig.bones; u.lod0.updateWorldMatrix(true, true);
  const h = _v(), r = _v(), l = _v(); b[0].getWorldPosition(h); b[19].getWorldPosition(r); b[22].getWorldPosition(l);
  // the measures: from the rig's own model-space matrices, turned by the marine's heading and set at his place on the deck
  // (or in the world): the ship's own motion is no slide, and no stale matrix gets in. y: the ankle above his feet.
  const M = rig.M, a = u.look - (u.on && u.on.toLocal ? u.on.yaw : 0), base = u.on && u.on.toLocal ? u.local : u.pos, ca = Math.cos(a), sa = Math.sin(a);
  const at = (i) => { const e = M[i].elements, x = e[12], z = e[14]; return _v().set(base.x + x * ca + z * sa, e[13], base.z - x * sa + z * ca); };
  return { h, r, l, mh: M[0].elements[13], dr: at(19), dl: at(22) };
}
/**
 * Walk (or run, or crouch-walk) straight ahead for a while and measure: hip = how far the hips rise and fall against the
 * marine's own height (cm, top to bottom), slide = how fast a foot that is down moves over the deck (cm/s, the mean of the
 * frames where the ankle is within 6 mm of its lowest at both ends of the frame), speed (m/s).
 */
export async function gait(kind = 'walk', secs = 2) {
  const s = S(), u = setup();
  hold('throttleUp', ...(kind === 'run' ? ['run'] : kind === 'crouch' ? ['crouch'] : []));
  s.app.advance(1);   // up to speed and into the cycle
  const n = Math.round(secs / STEP), H = [], F = [[], []];
  let p = bones(u), d = 0; const l0 = (u.on ? u.local : u.pos).clone();
  for (let i = 0; i < n; i++) {
    const was = p; s.app.advance(STEP); p = bones(u); d = (u.on ? u.local : u.pos).distanceTo(l0);
    H.push(p.mh);
    [[was.dr, p.dr], [was.dl, p.dl]].forEach(([a, b], k) => F[k].push({ y: Math.max(a.y, b.y), v: Math.hypot(b.x - a.x, b.z - a.z) / STEP }));
  }
  release(); s.app.advance(0.5);
  const lo = (a) => Math.min(...a.map((f) => f.y)), slides = [];
  for (const f of F) { const m = lo(f); for (const q of f) if (q.y < m + 0.006) slides.push(q.v); }
  return { kind, hip: +((Math.max(...H) - Math.min(...H)) * 100).toFixed(1), slide: +((slides.reduce((a, b) => a + b, 0) / Math.max(1, slides.length)) * 100).toFixed(1), speed: +(d / secs).toFixed(2) };
}
/** 8 frames of the third-person figure moving past a camera that stands still beside the path */
export async function tpStrip(kind, name, n = 8, every = 0, dir = DIR) {
  const s = S(), T = s.THREE, u = setup(), r = s.gfx.renderer, scene = s.gfx.scene, g0 = await gait(kind, 1.2);
  hold('throttleUp', ...(kind === 'run' ? ['run'] : kind === 'crouch' ? ['crouch'] : [])); s.app.advance(0.8);
  // the camera: 5 m to the marine's right, at hip height, looking across his path a little ahead of him
  if (!every) every = kind === 'run' ? 3 : 5;   // steps between frames: about one stride across the strip
  const fw = _v().set(-Math.sin(u.look), 0, -Math.cos(u.look)), rt = _v().set(Math.cos(u.look), 0, -Math.sin(u.look)), sp = g0.speed || 2;
  const mid = u.pos.clone().addScaledVector(fw, sp * (n * every * STEP) / 2), cam = new T.PerspectiveCamera(38, 4 / 3, 0.05, 500);
  const cp = mid.clone().addScaledVector(rt, 5.5); cp.y += 0.95; const ct = mid.clone(); ct.y += 0.95;
  const ship = u.on && u.on.toLocal ? u.on : null, lp = _v(), lt = _v(); if (ship) { ship.toLocal(cp, lp); ship.toLocal(ct, lt); }   // on a ship the camera rides with the deck
  const place = () => { if (ship) { ship.toWorld(lp, cp); ship.toWorld(lt, ct); } cam.position.copy(cp); cam.lookAt(ct); cam.updateMatrixWorld(); }; place();
  const W = 400, Hh = 300, out = document.createElement('canvas'); out.width = W * 4 + 20; out.height = Hh * Math.ceil(n / 4) + (Math.ceil(n / 4) + 1) * 4 + 30; const g = out.getContext('2d');
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.font = '600 14px system-ui, sans-serif'; g.textBaseline = 'top';
  const was = { w: r.domElement.width, h: r.domElement.height }; let hip0 = null;
  for (let i = 0; i < n; i++) {
    s.app.advance(every * STEP); s.app.present(0, false, false);
    const p = bones(u); u.hideBody = false; u.root.visible = true; place();
    r.render(scene, cam);
    const src = r.domElement, k = Math.min(src.width / 4, src.height / 3), sx = (src.width - 4 * k) / 2, sy = (src.height - 3 * k) / 2;
    const x = 4 + (i % 4) * (W + 4), y = 30 + Math.floor(i / 4) * (Hh + 4); g.drawImage(src, sx, sy, 4 * k, 3 * k, x, y, W, Hh);
    // the first frame's hip height (and the deck under the feet), drawn as lines across every cell
    const hp = p.h.clone().project(cam), hy = y + (1 - (hp.y * 0.5 + 0.5)) * Hh * (src.height / (3 * k)) - (sy / (3 * k)) * Hh;
    if (hip0 === null) hip0 = p.h.y - u.pos.y; const h0 = _v().copy(p.h); h0.y = u.pos.y + hip0; const hq = h0.project(cam), y0 = y + ((1 - (hq.y * 0.5 + 0.5)) * src.height - sy) / (3 * k) * Hh;
    g.strokeStyle = '#ff3b3b'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y0); g.lineTo(x + W, y0); g.stroke();
    g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(x + (((hp.x * 0.5 + 0.5) * src.width - sx) / (4 * k)) * W, y + ((1 - (hp.y * 0.5 + 0.5)) * src.height - sy) / (3 * k) * Hh, 3, 0, 7); g.fill();
    const label = `${i + 1}/${n}  hips ${((p.h.y - u.pos.y - hip0) * 100).toFixed(1)} cm`; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(label).width + 12, 20); g.fillStyle = '#fff'; g.fillText(label, x + 6, y + 3);
  }
  release(); s.app.advance(0.5);
  g.fillStyle = '#fff'; g.fillText(`${kind}: hips rise and fall ${g0.hip} cm a stride, a planted foot slides ${g0.slide} cm/s at ${g0.speed} m/s (red line: frame 1's hip height)`, 8, 8);
  await post(out, name, dir); return g0;
}
/** grab the game canvas as it is now */
function grab(scale = 0.5) {
  const s = S(), src = s.gfx.renderer.domElement, c = document.createElement('canvas'); s.app.present(0, false, false);
  c.width = Math.round(src.width * scale); c.height = Math.round(src.height * scale); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}
/**
 * A strip of first-person (or `mode`) frames while a script of controls plays: plan = [[secs, [controls held]], ...];
 * a frame is taken every `every` seconds. Each cell says its time, the speed (m/s) and the eye height (m).
 */
export async function fpStrip(name, plan, every = 0.15, cols = 5, mode = 'first', dir = DIR) {
  const s = S(), u = setup(mode), frames = []; let t = 0;
  const here = () => (u.on ? u.local : u.pos).clone();
  for (const [secs, on] of plan) {
    hold(...on.filter((k) => k !== 'prone')); u.ctl.prone = on.includes('prone'); let left = secs;   // (lying down is a toggle: set it straight)
    while (left > 1e-6) {
      const d = Math.min(STEP, left), p0 = here(); s.app.advance(d); s.input.endFrame();   // (one step at a time: the taps must be cleared as a frame would)
      left -= d; t += d; const v = Math.hypot(here().x - p0.x, here().z - p0.z) / d;
      if (Math.abs(t / every - Math.round(t / every)) < 1e-3) { const e = _v(); s.player.unit.eye(e); frames.push({ c: grab(), t, v, eye: e.y - u.pos.y, on: on.join('+') || 'none' }); }
    }
  }
  release();
  const cw = frames[0].c.width, ch = frames[0].c.height, rows = Math.ceil(frames.length / cols), out = document.createElement('canvas');
  out.width = cw * cols + (cols + 1) * 4; out.height = ch * rows + (rows + 1) * 4; const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.font = '600 13px system-ui, sans-serif'; g.textBaseline = 'top';
  frames.forEach((f, i) => { const x = 4 + (i % cols) * (cw + 4), y = 4 + Math.floor(i / cols) * (ch + 4); g.drawImage(f.c, x, y); const l = `${f.t.toFixed(2)} s  ${f.on}  ${f.v.toFixed(2)} m/s  eye ${f.eye.toFixed(2)} m`; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(l).width + 10, 19); g.fillStyle = '#fff'; g.fillText(l, x + 5, y + 3); });
  await post(out, name, dir); return frames.map((f) => [+f.t.toFixed(2), +f.v.toFixed(2), +f.eye.toFixed(2)]);
}
/** a before / after pair, before on top: two pictures the page can load (copy them under the game's folder first) */
export async function pair(before, after, name, dir = DIR) {
  const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src + '?v=' + Date.now(); });
  const [a, b] = await Promise.all([load(before), load(after)]), w = Math.max(a.width, b.width), out = document.createElement('canvas');
  out.width = w; out.height = a.height + b.height + 60; const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height);
  g.font = '700 18px system-ui, sans-serif'; g.textBaseline = 'top'; g.fillStyle = '#ff8a7a'; g.fillText('BEFORE', 8, 6); g.drawImage(a, 0, 30);
  g.fillStyle = '#8affa0'; g.fillText('AFTER', 8, a.height + 36); g.drawImage(b, 0, a.height + 60);
  return post(out, name, dir);
}
/**
 * Stances side by side: for each [label, controls held, seconds], the figure from the side (a camera standing still 4 m to
 * his right, or `side` = [right, up, ahead] metres) and the first-person view at that moment, one column each.
 */
export async function stances(name, list, side = [4, 0.8, 0], dir = DIR) {
  const s = S(), T = s.THREE, r = s.gfx.renderer, W = 420, H = 315, out = document.createElement('canvas'); out.width = list.length * (W + 4) + 4; out.height = 2 * H + 12 + 24;
  const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.font = '600 14px system-ui, sans-serif'; g.textBaseline = 'top';
  for (let i = 0; i < list.length; i++) {
    const [label, on, secs] = list[i], u = setup('first'); s.player.unit.ctl.prone = false; release(); s.app.advance(0.8);
    hold(...on.filter((k) => k !== 'prone')); if (on.includes('prone')) { s.input.act('prone', true); s.app.advance(0.05); s.input.act('prone', false); }
    s.app.advance(secs);
    const fp = grab(1), src = r.domElement, k = Math.min(src.width / 4, src.height / 3), sx = (src.width - 4 * k) / 2, sy = (src.height - 3 * k) / 2, x = 4 + i * (W + 4);
    g.drawImage(fp, sx, sy, 4 * k, 3 * k, x, 24 + H + 8, W, H);
    // the figure from the side, at this same moment
    const fw = _v().set(-Math.sin(u.look), 0, -Math.cos(u.look)), rt = _v().set(Math.cos(u.look), 0, -Math.sin(u.look)), cam = new T.PerspectiveCamera(36, 4 / 3, 0.05, 500), at = u.pos.clone();
    cam.position.copy(at).addScaledVector(rt, side[0]).addScaledVector(fw, side[2]); cam.position.y += side[1]; at.y += 0.75; cam.lookAt(at); cam.updateMatrixWorld();
    u.hideBody = false; u.root.visible = true; r.render(s.gfx.scene, cam); g.drawImage(src, sx, sy, 4 * k, 3 * k, x, 24, W, H);
    const e = _v(); u.eye(e); const l = `${label}  eye ${(e.y - u.pos.y).toFixed(2)} m  ${u.state}`; g.fillStyle = '#fff'; g.fillText(l, x + 4, 5);
    release(); s.player.unit.ctl.prone = false; s.app.advance(0.8);
  }
  return post(out, name, dir);
}
/**
 * Who hears whom: an enemy marine 9 m ahead of the player, his back to him. Standing still and crouch-walking he is not
 * noticed (he is behind the enemy and too quiet); walking and running his footsteps give him away.
 * -> { still: false, crouch: false, walk: true, run: true } when it works
 */
export async function hearing() {
  const s = S(), res = {};
  const enemy = () => s.world.units.find((e) => e.kind === 'soldier' && e.alive && e.nation !== s.player.unit.nation && !e.aboard && e.ai);
  for (const mode of ['still', 'crouch', 'walk', 'run']) {
    const u = setup('first'); u.noiseT = -99; const e = enemy(); if (!e || !u.on) return { err: 'no enemy marine, or not on a deck' };
    const ship = u.on, place = () => { e.gun = null; e.swim = false; e.placeOn(ship, _v().set(u.local.x, u.local.y, u.local.z - 9)); e.look = ship.yaw; e.ai.target = null; e.invuln = s.world.t + 99; };
    if (mode !== 'still') hold('throttleUp', ...(mode === 'crouch' ? ['crouch'] : mode === 'run' ? ['run'] : []));
    let heard = false; for (let i = 0; i < 40 && !heard; i++) { place(); e.ai.think = 0; s.app.advance(STEP); heard = e.ai.target === u; }
    release(); res[mode] = heard;
  }
  return res;
}
