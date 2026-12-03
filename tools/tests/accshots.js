// Pictures and measurements of the accessories as worn (a ?devtest page on the local test server, in a battle). Only
// LOOKS: it builds its own figures in its own scene, opens no lock, touches no save and makes no sound.
//   const a = await import('./tools/tests/accshots.js')
//   await a.sheet('acc-binoculars-uniforms', ['binoculars'], { at: [0, 1.4, 0], dist: 1.5, views: [[0.5, 0.1]] })
//       one cell per outfit (COMBOS, or o.combos: [nation, uniform, helmet]) and view ([yaw, pitch]: 0 = from the front),
//       o.state: the animation state ('stand', 'crouch', 'run', 'aim'...), o.rifle: with the rifle
//   a.fitAll()  -> window.__fit: every accessory against every uniform and helmet (see fit()); a.closeups(name, nation, uniform, helmet): one cell an accessory
//   await a.probe('fatigues', 'combat', rays)     -> where each ray [origin, direction] first meets the figure in its
//       bind pose (distance in metres, null: a miss): the body's surface under an accessory, vest included
import * as THREE from 'three';
import { buildSoldier, animateSoldier } from '../../js/units/v2/human.js';
import { gear, accFiles } from '../../js/units/v2/gear.js';

const S = () => window.__steelTide, DIR = 'mega-phase2', wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(canvas, name, dir = DIR, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name; }
export const COMBOS = [['aethia', 'fatigues', 'combat'], ['extro', 'fatigues', 'combat'], ['aethia', 'drysuit', 'diver'], ['extro', 'drysuit', 'tacops'], ['aethia', 'heavy', 'heavy'], ['extro', 'heavy', 'heavy'],
  ['aethia', 'arctic', 'arctic'], ['extro', 'flightsuit', 'flight'], ['aethia', 'working', 'peaked'], ['extro', 'battle', 'combat'], ['aethia', 'jersey', 'cranial'], ['extro', 'khaki', 'peaked']];

export async function figure(nation, uniform, helmet, acc = [], o = {}) {
  const f = buildSoldier(nation, { uniform, helmet, acc, rifle: !!o.rifle, gun: o.gun || undefined, shadow: false }), rig = f.userData.rig2;   // (o.gun: { id, fit }, another gun than the nation's rifle)
  await Promise.all([gear.load(rig.S.helmet), gear.load('uniform.' + rig.S.ukey), ...accFiles(rig.S.acc).map((k) => gear.load('acc.' + k))]); await wait(30);
  return f;
}

export async function probe(uniform, helmet, rays, nation = 'aethia', acc = []) {
  const f = await figure(nation, uniform, helmet, acc), rig = f.userData.rig2, m = rig.meshes[0], rc = new THREE.Raycaster();
  rig.skeleton.pose(); f.updateMatrixWorld(true);
  for (const mat of [].concat(m.material)) if (mat) mat.side = THREE.DoubleSide;
  return rays.map(([o, d, all]) => { rc.set(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize()); const h = rc.intersectObject(m, false); return all ? h.map((q) => +q.distance.toFixed(4)) : h[0] ? +h[0].distance.toFixed(4) : null; }); // (all: every crossing along the ray)
}

export async function sheet(name, acc, o = {}) {
  const s = S(), R = s.gfx.renderer, cw = o.cw || 380, ch = o.ch || 440, combos = o.combos || COMBOS, views = o.views || [[0.5, 0.1]], at = o.at || [0, 1.38, 0], dist = o.dist || 1.5;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(o.bg ?? 0x66727e); scene.environment = s.gfx.scene.environment; scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff2e0, 3.0), hemi = new THREE.HemisphereLight(0xcfe0f2, 0x30363c, 1.0); scene.add(sun, hemi);
  const cam = new THREE.PerspectiveCamera(o.fov || 20, cw / ch, 0.05, 60), n = combos.length * views.length, cols = o.cols || Math.min(n, 6);
  const out = document.createElement('canvas'); out.width = cols * cw; out.height = Math.ceil(n / cols) * ch; const c = out.getContext('2d'); let i = 0;
  const keep = { cs: R.outputColorSpace, tm: R.toneMapping, te: R.toneMappingExposure, rt: R.getRenderTarget() }, src = R.domElement;
  for (const [nation, uniform, helmet] of combos) {
    const f = await figure(nation, uniform, helmet, acc, o); scene.add(f);
    animateSoldier(f, o.state || 'stand', 10, o.moving || 0, o.pitch || 0, { snap: true }); if (o.t) animateSoldier(f, o.state || 'stand', 10 + o.t, o.moving || 0, o.pitch || 0);
    f.updateMatrixWorld(true);
    for (const [yaw, pitch] of views) {
      cam.position.set(at[0] + dist * Math.sin(yaw) * Math.cos(pitch), at[1] + dist * Math.sin(pitch), at[2] - dist * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(at[0], at[1], at[2]);
      sun.position.set(cam.position.x - 0.8, cam.position.y + 1.6, cam.position.z - 0.2 * Math.sign(Math.cos(yaw)));
      R.setRenderTarget(null); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
      R.render(scene, cam);
      const sh = src.height, sw = Math.min(src.width, (sh * cw) / ch), x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
      c.drawImage(src, (src.width - sw) / 2, 0, sw, sh, x, y, cw, ch);
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y, cw, 20); c.fillStyle = '#fff'; c.font = '13px sans-serif'; c.fillText(`${nation} ${uniform} ${helmet}`, x + 6, y + 15); i++;
    }
    scene.remove(f);
  }
  R.outputColorSpace = keep.cs; R.toneMapping = keep.tm; R.toneMappingExposure = keep.te; R.setRenderTarget(keep.rt);
  await post(out, name, o.dir || DIR);
  return { name, cells: i, w: out.width, h: out.height };
}

// ---- the combination check: every accessory against every uniform (and the head items against every helmet)
export const UNIFORM_KEYS = ['fatigues', 'drysuit', 'heavy', 'working', 'khaki', 'battle', 'flightsuit', 'jersey', 'arctic', 'tacops', 'dress'];
export const HELMET_KEYS = ['combat', 'cap', 'cranial', 'flight', 'none', 'arctic', 'tacops', 'peaked', 'diver', 'heavy'];
export const ACC_KEYS = ['tacpack', 'parachute', 'oxygen', 'dualoxygen', 'magpouches', 'radio', 'grenades', 'flaregun', 'diveknife', 'sidearm', 'gasmask', 'binoculars', 'kneepads', 'shoulderpads', 'padset', 'dogtags', 'chemlights'];
// How one accessory sits on one outfit, in the bind pose: up to `n` of its vertices each send a ray out along their
// normal against the rest of the figure (uniform, vest, helmet, head; nearby triangles only).
//   covered: the share (%) of them lying more than 10 mm UNDER a surface of the figure (a clip), deep: the deepest (mm)
//   gap: the smallest distance (mm) from a vertex that faces the figure to the figure (over 10: the item floats)
//   drawn: false when the figure draws no file for it (a code-built stand-in, or left off under this helmet / uniform)
export async function fit(acc, nation, uniform, helmet, n = 360) {
  const f = await figure(nation, uniform, helmet, [acc]), m = f.userData.rig2.meshes[0], g = m.geometry, mats = [].concat(m.material), P = g.attributes.position, N = g.attributes.normal, I = g.index;
  const isAcc = new Uint8Array(P.count), body = []; let any = false; const box = new THREE.Box3(), v = new THREE.Vector3();
  const mine = (gr) => !!mats[gr.materialIndex] && mats[gr.materialIndex].name.startsWith('hk_item_acc.');
  for (const gr of g.groups) { if (!mine(gr)) continue; any = true; for (let i = gr.start; i < gr.start + gr.count; i++) { const k = I.getX(i); if (!isAcc[k]) { isAcc[k] = 1; box.expandByPoint(v.fromBufferAttribute(P, k)); } } }
  if (!any) return { drawn: false };
  box.expandByScalar(0.06); const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const gr of g.groups) { if (mine(gr)) continue; for (let i = gr.start; i < gr.start + gr.count; i += 3) { a.fromBufferAttribute(P, I.getX(i)); b.fromBufferAttribute(P, I.getX(i + 1)); c.fromBufferAttribute(P, I.getX(i + 2)); if (box.containsPoint(a) || box.containsPoint(b) || box.containsPoint(c)) body.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); } }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(body, 3)); const bm = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); bm.updateMatrixWorld(true);
  const ids = []; for (let k = 0; k < P.count; k++) if (isAcc[k]) ids.push(k); const step = Math.max(1, Math.floor(ids.length / n)), rc = new THREE.Raycaster(), d = new THREE.Vector3(); rc.far = 0.06;
  let cov = 0, deep = 0, gap = Infinity, tot = 0, at = null;
  for (let j = 0; j < ids.length; j += step) {
    const k = ids[j]; v.fromBufferAttribute(P, k); d.fromBufferAttribute(N, k).normalize(); rc.set(v.clone().addScaledVector(d, 0.0005), d); const h = rc.intersectObject(bm, false)[0]; tot++;
    if (!h) continue; const same = h.face.normal.dot(d) > 0;
    if (same) { if (h.distance > 0.01) { cov++; if (h.distance > deep) { deep = h.distance; at = [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]; } } } else if (h.distance < gap) gap = h.distance;
  }
  bg.dispose();
  return { drawn: true, covered: Math.round((cov / tot) * 100), deep: Math.round(deep * 1000), gap: gap === Infinity ? null : Math.round(gap * 1000), at };
}
// Every accessory on every uniform of both nations (helmet: the combat helmet), then the head items (the Gas Mask, the
// strobe of the Chemlights) under every helmet. Progress and results are kept in window.__fit ({ done, total, rows }).
export async function fitAll(o = {}) {
  const R = (window.__fit = { done: 0, total: 0, rows: [] }), jobs = [];
  const NN = ['aethia', 'extro'], nat = (i) => o.nations || (o.alt === undefined ? NN : [NN[(i + o.alt) % 2]]); // (o.alt 0 or 1: one nation an outfit, taking turns: half the work)
  for (const acc of o.acc || ACC_KEYS) (o.uniforms || UNIFORM_KEYS).forEach((u, i) => { for (const nation of nat(i)) jobs.push([acc, nation, u, 'combat']); });
  for (const acc of ['gasmask', 'chemlights']) if (!o.acc || o.acc.includes(acc)) HELMET_KEYS.forEach((h, i) => { for (const nation of nat(i)) jobs.push([acc, nation, 'fatigues', h]); });
  R.total = jobs.length;
  for (const [acc, nation, u, h] of jobs) { try { R.rows.push([acc, nation, u, h, await fit(acc, nation, u, h)]); } catch (e) { R.rows.push([acc, nation, u, h, { error: String(e) }]); } R.done++; if (R.done % 4 === 0) await wait(0); }
  return R;
}
// One close-up cell per accessory on one outfit: where to look for each ([at, distance, yaw, pitch]).
const LOOK = { tacpack: [[0, 1.28, 0.1], 2.6, 2.6, 0.15], parachute: [[0, 1.15, 0.05], 3.4, 2.5, 0.15], oxygen: [[0, 1.28, 0.1], 2.6, 2.6, 0.15], dualoxygen: [[0, 1.28, 0.1], 2.6, 2.6, 0.15], magpouches: [[0, 1.26, -0.1], 1.9, 0.4, 0.1], radio: [[0.05, 1.42, -0.1], 2.0, 0.5, 0.1], grenades: [[0, 1.26, -0.1], 1.9, 0.4, 0.1],
  flaregun: [[-0.18, 0.95, 0], 1.7, -0.9, 0.1], diveknife: [[-0.12, 0.36, 0], 1.7, -0.9, 0.1], sidearm: [[0.15, 0.8, 0], 1.7, 0.9, 0.1], gasmask: [[0, 1.67, 0], 1.25, 0.55, 0.05], binoculars: [[0, 1.36, -0.1], 1.9, 0.4, 0.1], kneepads: [[0, 0.52, 0], 1.9, 0.5, 0.1],
  shoulderpads: [[0, 1.42, 0], 2.3, 0.6, 0.15], padset: [[0, 1.0, 0], 4.6, 0.5, 0.1], dogtags: [[0, 1.43, -0.1], 1.3, 0.35, 0.1], chemlights: [[0, 1.52, 0], 2.2, 0.45, 0.12] };
export async function closeups(name, nation, uniform, helmet, o = {}) {
  const s = S(), R = s.gfx.renderer, cw = o.cw || 300, ch = o.ch || 340, list = o.acc || ACC_KEYS, cols = o.cols || 6;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x66727e); scene.environment = s.gfx.scene.environment; scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff2e0, 3.0), hemi = new THREE.HemisphereLight(0xcfe0f2, 0x30363c, 1.0); scene.add(sun, hemi);
  const cam = new THREE.PerspectiveCamera(20, cw / ch, 0.05, 60), out = document.createElement('canvas'); out.width = cols * cw; out.height = Math.ceil(list.length / cols) * ch; const c = out.getContext('2d');
  const keep = { cs: R.outputColorSpace, tm: R.toneMapping, te: R.toneMappingExposure, rt: R.getRenderTarget() }, src = R.domElement; let i = 0;
  for (const acc of list) {
    const [at, dist, yaw, pitch] = LOOK[acc], f = await figure(nation, uniform, helmet, [acc], o); scene.add(f); animateSoldier(f, o.state || 'stand', 10, 0, 0, { snap: true }); f.updateMatrixWorld(true);
    cam.position.set(at[0] + dist * Math.sin(yaw) * Math.cos(pitch), at[1] + dist * Math.sin(pitch), at[2] - dist * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(at[0], at[1], at[2]);
    sun.position.set(cam.position.x - 0.8, cam.position.y + 1.6, cam.position.z - 0.2 * Math.sign(Math.cos(yaw)));
    R.setRenderTarget(null); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0; R.render(scene, cam);
    const sh = src.height, sw = Math.min(src.width, (sh * cw) / ch), x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    c.drawImage(src, (src.width - sw) / 2, 0, sw, sh, x, y, cw, ch); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y, cw, 18); c.fillStyle = '#fff'; c.font = '12px sans-serif'; c.fillText(acc + ' / ' + nation + ' ' + uniform + ' ' + helmet, x + 5, y + 13); i++;
    scene.remove(f);
  }
  R.outputColorSpace = keep.cs; R.toneMapping = keep.tm; R.toneMappingExposure = keep.te; R.setRenderTarget(keep.rt);
  await post(out, name, o.dir || DIR); return { name, cells: i };
}
