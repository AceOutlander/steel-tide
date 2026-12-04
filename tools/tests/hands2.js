// Close-ups of the first-person hands in every grip type, in first person and in the Armory's melee preview (a ?devtest page on
// the local test server, in a battle as a marine). Only LOOKS: no lock, no save, no sound. Made for hands run 2 (the owner's
// before / after pairs).
//   const h = await import('./tools/tests/hands2.js')
//   await h.all('before')          every picture below as h2-before-<what>.jpg in C:\dev\steel-tide-covers\mega-phase2\
//   (the h2-pair-<what>.jpg pictures, before left and after right, are put together by tools/tests/h2pairs.ps1)
//   await h.one('fp-butterfly', 'after')   one of them
// Each picture is two panels: LEFT the hand as the player sees it (from the eyes, or from the Armory's own camera), zoomed
// in on the hand; RIGHT the same hand from the thumb side, the camera on the hand (handshots.handcam), so a finger standing
// off the handle or cutting into it shows.
import * as H from './handshots.js';
import * as K from './meleeshots.js';

const S = () => window.__steelTide, DIR = 'mega-phase2';
async function post(canvas, name, dir = DIR, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name; }
const settle = (t = 0.6) => { const s = S(); s.app.advance(t); for (let i = 0; i < 14; i++) s.app.present(0.05, true, false); };
const W = 520, HT = 420;
/** the arm model loaded (a fresh page draws the code-built arms until it is) */
export async function ready() { const { fparms } = await import('../../js/units/v2/fparms.js'); fparms.need(); for (let i = 0; i < 100 && !fparms.ready; i++) await new Promise((r) => setTimeout(r, 100)); settle(0.2); }

/** the scene from `pos` looking at the right (s = 1) or left hand's palm, fov narrow -> a W x HT canvas */
function zoom(scene, arms, s, pos, fov = 20, bgc = 0x4a5560) {
  const st = S(), T = st.THREE, r = st.gfx.renderer; arms.updateMatrixWorld(true);
  const hand = arms.userData.fp.sides[s].B.hand, at = hand.localToWorld(new T.Vector3(-s * 0.012, -0.06, -0.004));
  const cam = new T.PerspectiveCamera(fov, W / HT, 0.01, 10); cam.position.copy(pos); cam.lookAt(at); cam.updateMatrixWorld();
  const bg = scene.background; scene.background = new T.Color(bgc); r.setRenderTarget(null);
  const src = r.domElement, sw = src.width, sh = src.height; r.render(scene, cam); scene.background = bg;
  const c = document.createElement('canvas'); c.width = W; c.height = HT; const w = Math.min(sw, sh * W / HT), h = w * HT / W;
  c.getContext('2d').drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, W, HT); return c;
}
/** the side view on the hand (the thumb side), into a W x HT canvas */
async function side(s, view = 'thumb', o = {}) { const c0 = await H.handcam(s, view, { dist: 0.24, fov: 34, ...o }), c = document.createElement('canvas'); c.width = W; c.height = HT; c.getContext('2d').drawImage(c0, 0, 0, W, HT); return c; }
function two(a, b, label) {
  const c = document.createElement('canvas'); c.width = W * 2 + 6; c.height = HT; const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(a, 0, 0); g.drawImage(b, W + 6, 0); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, c.width, 22); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(label, 8, 16); return c;
}
// ---- the Armory's melee preview, built here the way js/ui/menus.js meleePreview builds it (the same arms, the same
// meleeView, the same tracks, the same camera point and lights): the menu itself cannot be stepped frame by frame ----
let AP = null;
async function armory(id) {
  const st = S(), T = st.THREE, { buildSoldier } = await import('../../js/units/v2/human.js'), { meleeView } = await import('../../js/sim/v2/meleeview.js'), { melee } = await import('../../js/units/v2/melee.js');
  const { cosmetics } = await import('../../js/core/cosmetics.js').catch(() => ({ cosmetics: null }));
  if (!AP) {
    const scene = new T.Scene(), sun = new T.DirectionalLight(0xffe6c8, 1.7); sun.position.set(-0.5, 1, 0.8); scene.add(sun, new T.HemisphereLight(0xcfd8e2, 0x2a2622, 0.6));
    const nat = st.player.unit.nation, uni = cosmetics ? cosmetics.outfit(nat).uniform : undefined;
    const arms = buildSoldier(nat, { parts: 'arms', lod: -1, uniform: uni }); arms.userData.rig2.bones[2].rotation.y = 0.2; arms.position.set(0, -1.68, -0.1);
    arms.traverse((o) => { o.frustumCulled = false; o.castShadow = false; }); scene.add(arms); AP = { scene, arms, view: meleeView() };
  }
  AP.scene.environment = st.gfx.scene.environment; AP.scene.environmentIntensity = 0.6;
  const { fparms } = await import('../../js/units/v2/fparms.js'); fparms.need(); for (let i = 0; i < 100 && !fparms.ready; i++) await new Promise((r) => setTimeout(r, 100));
  melee.need(); await melee.ready; AP.view.set(AP.arms, id); AP.view.pose('', 0, 0, null); AP.view.set(AP.arms, id); return AP;
}
async function armoryShot(id, anim, t, label) {
  const st = S(), T = st.THREE, A = await import('../../js/sim/v2/meleeanim.js'), ap = await armory(id), an = anim ? A.animOf(id, anim) : null;
  ap.view.pose(anim, t, an ? an.len : 0, null); ap.view.pose(anim, t, an ? an.len : 0, null);
  const a = zoom(ap.scene, ap.arms, 1, new T.Vector3(0.015, -0.03, 0.5), 15, 0x5a5048);
  // the side view: the camera on the preview's own hand
  const hand = ap.arms.userData.fp.sides[1].B.hand, q = hand.getWorldQuaternion(new T.Quaternion()), at = hand.localToWorld(new T.Vector3(-0.012, -0.075, -0.004));
  const cam = new T.PerspectiveCamera(34, W / HT, 0.02, 10); cam.position.copy(new T.Vector3(0, 0, -1).multiplyScalar(0.24).applyQuaternion(q).add(at)); cam.up.copy(new T.Vector3(1, 0, 0).applyQuaternion(q)); cam.lookAt(at); cam.updateMatrixWorld();
  const r = st.gfx.renderer, bg = ap.scene.background; ap.scene.background = new T.Color(0x4a5560); r.render(ap.scene, cam); ap.scene.background = bg;
  const b = document.createElement('canvas'); b.width = W; b.height = HT; const src = r.domElement, w = Math.min(src.width, src.height * W / HT), h = w * HT / W; b.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, W, HT);
  return two(a, b, label);
}
// ---- first person, in the battle ----
async function fpShot(what, label, o = {}) {
  const st = S(), T = st.THREE, fp = (await import('../../js/sim/v2/fpview.js')).fpview, Hd = await H.hold(what);
  if (o.aim) { st.input.mrmb = true; settle(1.2); }
  if (o.anim) { const A = await import('../../js/sim/v2/meleeanim.js'), M = st.player.unit.melee, an = A.animOf(M.id || what, o.anim); M.anim = o.anim; M.t = o.t; M.len = an.len; M.hitAt = -1; M.seq++; }
  st.app.present(0, false, false); const arms = Hd.arms;
  const a = o.views ? await side(Hd.s, o.views[0], { noShield: Hd.shield }) : zoom(fp.scene, arms, Hd.s, new T.Vector3(0, 0, 0), o.fov || 24);
  const b = await side(Hd.s, o.views ? o.views[1] : 'thumb', { noShield: Hd.shield });
  if (o.anim) { const M = st.player.unit.melee; M.anim = ''; M.t = 0; }
  if (o.aim) { st.input.mrmb = false; settle(0.5); }
  if (Hd.shield) { st.player.unit.toggleShield(false); settle(1.5); }
  return two(a, b, label);
}
export const LIST = {
  'armory-butterfly-rest': ['Armory, Butterfly Knife, at rest', () => armoryShot('butterfly', '', 0, 'Armory - Butterfly Knife at rest (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect1': ['', () => armoryShot('butterfly', 'inspect', 0.6, 'Armory - Butterfly Knife inspect 0.60 s: closing flick (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect2': ['', () => armoryShot('butterfly', 'inspect', 1.25, 'Armory - Butterfly Knife inspect 1.25 s: the fan (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect3': ['', () => armoryShot('butterfly', 'inspect', 2.15, 'Armory - Butterfly Knife inspect 2.15 s: open-and-close (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect4': ['', () => armoryShot('butterfly', 'inspect', 3.95, 'Armory - Butterfly Knife inspect 3.95 s: snap open (left: Armory camera, right: thumb side)')],
  'armory-navyknife': ['', () => armoryShot('navyknife', '', 0, 'Armory - Navy Knife at rest (left: Armory camera, right: thumb side)')],
  'armory-karambit': ['', () => armoryShot('karambit', '', 0, 'Armory - Karambit at rest (left: Armory camera, right: thumb side)')],
  'armory-karambit-inspect-end': ['', () => armoryShot('karambit', 'inspect', 3.9, 'Armory - Karambit inspect 3.90 s: the end (left: Armory camera, right: thumb side)')],
  'fp-butterfly': ['', () => fpShot('butterfly', 'First person - Butterfly Knife held (left: from the eyes, zoomed; right: thumb side)')],
  'fp-navyknife': ['', () => fpShot('navyknife', 'First person - Navy Knife held (left: from the eyes, zoomed; right: thumb side)')],
  'fp-karambit': ['', () => fpShot('karambit', 'First person - Karambit held (left: from the eyes, zoomed; right: thumb side)')],
  'fp-m4a1-hip': ['', () => fpShot('rifleR', 'First person - M4A1 at the hip, firing hand (left: from the back of the hand, right: from the little-finger end, along the grip)', { views: ['back', 'pinky'] })],
  'fp-m4a1-aimed': ['', () => fpShot('rifleR', 'First person - M4A1 aimed, firing hand (left: from the back of the hand, right: from the little-finger end, along the grip)', { aim: true, views: ['back', 'pinky'] })],
  'fp-pistol': ['', () => fpShot('pistolR', 'First person - USP .45, firing hand (left: from the back of the hand, right: from the little-finger end, along the grip)', { views: ['back', 'pinky'] })],
  'fp-mp5': ['', () => fpShot('mp5R', 'First person - MP5, firing hand (left: from the back of the hand, right: from the little-finger end, along the grip)', { views: ['back', 'pinky'] })],
  'fp-tec9': ['', () => fpShot('tec9R', 'First person - TEC-9, firing hand (left: from the back of the hand, right: from the little-finger end, along the grip)', { views: ['back', 'pinky'] })],
  'fp-tactical': ['', () => fpShot('tactical', 'First person - Tactical shield handle, left hand (left: from the eyes, zoomed; right: thumb side)', { fov: 30 })],
};
// ---- measuring: how far each finger pad stands off the grip's surface ------------------------------------------------------
// For each finger the end bone's axis (and the thumb's), sampled at five points: the distance to the nearest surface of the
// weapon held (rays in 26 directions, the first hit), less the gloved finger's radius. Inside the weapon (an odd number of
// crossings) counts as a negative distance. -> { idx, mid, rng, pnk, th } in millimetres (+ = air, - = cutting in)
const FR = { idx: [0.041, 0.025, 0.022], mid: [0.045, 0.028, 0.023], rng: [0.041, 0.026, 0.022], pnk: [0.033, 0.020, 0.020] }, RAD = 0.0112, THR = 0.0118;
export function measure(arms, s, scene, segs = [2]) {
  const st = S(), T = st.THREE, B = arms.userData.fp.sides[s].B; arms.updateMatrixWorld(true); const hp = B.hand.getWorldPosition(new T.Vector3());
  const meshes = [], vis = (m) => { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; };
  scene.traverse((m) => { if (!m.isMesh || m.isSkinnedMesh || !vis(m) || !m.geometry.attributes.position || (m.material && m.material.transparent)) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld); if (c.distanceTo(hp) - m.geometry.boundingSphere.radius * m.getWorldScale(new T.Vector3()).x < 0.25) meshes.push(m); });
  const keep = meshes.map((m) => m.material.side); meshes.forEach((m) => { m.material.side = T.DoubleSide; });
  const rc = new T.Raycaster(), D = []; for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) if (x || y || z) D.push(new T.Vector3(x, y, z).normalize());
  const sd = (p, r) => {
    let best = Infinity; for (const d of D) { rc.set(p, d); rc.far = 0.08; const h = rc.intersectObjects(meshes, false)[0]; if (h && h.distance < best) best = h.distance; }
    let ins = 0; for (const d of [D[4], D[12], D[21]]) { rc.set(p, d); rc.far = 1; if (rc.intersectObjects(meshes, false).length % 2) ins++; }
    return ins >= 2 ? -(best === Infinity ? 0 : best) - r : best - r;
  };
  const seg = (bone, tip, r) => { let m = Infinity; const a = bone.getWorldPosition(new T.Vector3()), b = tip.clone().applyMatrix4(bone.matrixWorld), p = new T.Vector3(); for (const k of [0.4, 0.6, 0.8, 0.95]) { m = Math.min(m, sd(p.lerpVectors(a, b, k), r)); } return m; };
  const out = {};
  for (const f of ['idx', 'mid', 'rng', 'pnk']) out[f] = Math.round(1000 * Math.min(...segs.map((j) => seg(B[f + (j + 1)], new T.Vector3(0, -FR[f][j], 0), RAD))));
  out.th = Math.round(1000 * seg(B.th3, new T.Vector3(-s * 0.007, -0.024, -0.014), THR));
  meshes.forEach((m, i) => { m.material.side = keep[i]; });
  return out;
}
/** the finger pads of hold `what` (handshots HOLDS name) against its grip, in millimetres */
export async function pads(what, segs = [2]) {
  await ready(); const Hd = await H.hold(what); const r = measure(Hd.arms, Hd.s, Hd.fp.scene, segs); if (Hd.shield) { S().player.unit.toggleShield(false); settle(1.5); } return r; }
/**
 * Search the thumb of hold `what` for the pose that lays its last two bones on the grip (0 to 3 mm, never inside) without
 * passing through the index finger (their axes kept a finger and a thumb radius apart). -> { th, gap, idx } (degrees, mm)
 */
export async function thumbFit(what, o = {}) {
  await ready();
  const st = S(), T = st.THREE, Hd = await H.hold(what), { fparms } = await import('../../js/units/v2/fparms.js'), arms = Hd.arms, s = Hd.s, side = arms.userData.fp.sides[s], tg = side.tgt, B = side.B, D = Math.PI / 180;
  const set = (t) => { for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) tg[16 + j * 3 + k] = t[j][k] * D; fparms.apply(arms, 0); arms.updateMatrixWorld(true); };
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3(), segD = (p0, p1, q0, q1) => { let m = Infinity; const x = new T.Vector3(), y = new T.Vector3(); for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) m = Math.min(m, x.lerpVectors(p0, p1, i / 6).distanceTo(y.lerpVectors(q0, q1, j / 6))); return m; };
  const clearIdx = () => { B.th3.getWorldPosition(a); b.set(-s * 0.007, -0.024, -0.014).applyMatrix4(B.th3.matrixWorld); let m = Infinity; for (const j of [2, 3]) { B['idx' + j].getWorldPosition(c); d.set(0, -[0, 0.025, 0.022][j - 1], 0).applyMatrix4(B['idx' + j].matrixWorld); m = Math.min(m, segD(a, b, c, d)); } return m; };
  let best = null; const X = o.x || [-30, -15, 0, 15, 30], Y = o.y || [30, 45, 60, 75, 90], Z = o.z || [-60, -45, -30, -15], E = o.e || [-20, -35, -50, -65];
  for (const x of X) for (const y of Y) for (const z of Z) for (const e of E) {
    const t = [[x, y, z], [0, 0, e], [0, 0, e]]; set(t); const ci = clearIdx(); if (ci < (o.clear || 0.0215)) continue;
    const g = measure(arms, s, Hd.fp.scene).th; if (g < -1) continue; const score = Math.abs(g - 1.5) + (ci > 0.03 ? (ci - 0.03) * 300 : 0);
    if (!best || score < best.score) best = { th: t, gap: g, idx: Math.round(ci * 1000), score };
  }
  return best;
}
/**
 * Wrap each finger of hold `what` round its grip as a hand does: all three joints bend together (the knuckle, the middle
 * joint and the end joint in the ratio `K`), more and more, until the finger first comes within 1.5 mm of the grip
 * anywhere along its length. -> { idx, mid, rng, pnk: [knuckle, middle, end, spread] (degrees), pad: mm per finger }
 * o.skip: fingers left as they are (a trigger finger); o.K: the ratio; o.max: the most curl tried.
 */
export async function wrapFit(what, o = {}) {
  await ready();
  const Hd = await H.hold(what), { fparms } = await import('../../js/units/v2/fparms.js'), arms = Hd.arms, s = Hd.s, tg = arms.userData.fp.sides[s].tgt, D = Math.PI / 180;
  const K = o.K || [1, 1.12, 0.78], res = {}, pad = {}, sc = Hd.fp.scene;
  if (o.th) { for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) tg[16 + j * 3 + k] = o.th[j][k] * D; }
  ['idx', 'mid', 'rng', 'pnk'].forEach((f, fi) => {
    const i0 = fi * 4; if ((o.skip || []).includes(f)) { res[f] = [0, 1, 2, 3].map((j) => Math.round(tg[i0 + j] / D)); return; }
    let c = 30, ok = false; for (; c <= (o.max || 100); c += 2) { tg[i0] = c * K[0] * D; tg[i0 + 1] = Math.min(105, c * K[1]) * D; tg[i0 + 2] = Math.min(80, c * K[2]) * D; fparms.apply(arms, 0); const m = measure(arms, s, sc, [0, 1, 2]); if (m[f] <= 1.5) { ok = true; break; } }
    if (ok) c -= 1; tg[i0] = c * K[0] * D; tg[i0 + 1] = Math.min(105, c * K[1]) * D; tg[i0 + 2] = Math.min(80, c * K[2]) * D; fparms.apply(arms, 0);
    // then, if the pad is still off the grip (the finger met it nearer the knuckle), the two outer joints go on alone
    if (measure(arms, s, sc, [2])[f] > 3) for (let e = 2; e <= 60; e += 2) {
      const a1 = tg[i0 + 1], a2 = tg[i0 + 2]; tg[i0 + 1] = Math.min(108, tg[i0 + 1] / D + 2) * D; tg[i0 + 2] = Math.min(85, tg[i0 + 2] / D + 2) * D; fparms.apply(arms, 0);
      const m = measure(arms, s, sc, [1, 2]); if (m[f] < -1) { tg[i0 + 1] = a1; tg[i0 + 2] = a2; fparms.apply(arms, 0); break; } if (measure(arms, s, sc, [2])[f] <= 2) break;
    }
    res[f] = [0, 1, 2, 3].map((j) => Math.round(tg[i0 + j] / D)); res[f + 'ok'] = ok;
  });
  const m = measure(arms, s, sc, [2]), all = measure(arms, s, sc, [0, 1, 2]); for (const f of ['idx', 'mid', 'rng', 'pnk', 'th']) pad[f] = [m[f], all[f]];
  res.pad = pad; return res;
}
/**
 * The trigger finger laid straight along the side of the frame (rifle and pistol holds): knuckle, end joints and the sideways
 * lean searched so the whole finger lies on the frame (0 to 3 mm), never in it. -> { idx: [knuckle, middle, end, spread], gap }
 */
export async function triggerFit(what, o = {}) {
  await ready();
  const Hd = await H.hold(what), { fparms } = await import('../../js/units/v2/fparms.js'), arms = Hd.arms, s = Hd.s, tg = arms.userData.fp.sides[s].tgt, D = Math.PI / 180, sc = Hd.fp.scene;
  let best = null;
  for (const k of o.k || [0, 6, 12, 18, 24]) for (const sp of o.sp || [-16, -10, -4, 2, 8, 14, 20]) for (const e of o.e || [4, 10, 16]) {
    tg[0] = k * D; tg[1] = e * D; tg[2] = e * 0.6 * D; tg[3] = sp * D; fparms.apply(arms, 0);
    const g = measure(arms, s, sc, [0, 1, 2]).idx; if (g < -1) continue; const score = Math.abs(g - 1.5) + Math.abs(k - 10) * 0.02;
    if (!best || score < best.score) best = { idx: [k, e, Math.round(e * 0.6), sp], gap: g, score };
  }
  return best;
}
/**
 * For a grip under a receiver, where a finger cannot be swept closed from open (it meets the receiver first): each finger's
 * knuckle and middle joint searched on a grid (the end joint 0.6 of the middle), for the pose nearest the one it has whose
 * whole finger lies on the grip (pad 0 to 3 mm, nothing more than 1.5 mm in). -> { mid: [...], ..., gaps }
 */
export async function gridFit(what, fingers = ['mid', 'rng', 'pnk'], o = {}) {
  await ready();
  const Hd = await H.hold(what), { fparms } = await import('../../js/units/v2/fparms.js'), arms = Hd.arms, s = Hd.s, tg = arms.userData.fp.sides[s].tgt, D = Math.PI / 180, sc = Hd.fp.scene, res = { gaps: {} };
  for (const f of fingers) {
    const i0 = ['idx', 'mid', 'rng', 'pnk'].indexOf(f) * 4, was = [tg[i0] / D, tg[i0 + 1] / D, tg[i0 + 2] / D]; let best = null;
    for (let k = o.k0 || 40; k <= (o.k1 || 90); k += o.ks || 5) for (let m = o.m0 || 40; m <= 105; m += o.ms || 5) {
      tg[i0] = k * D; tg[i0 + 1] = m * D; tg[i0 + 2] = Math.min(80, m * 0.6) * D; fparms.apply(arms, 0);
      const all = measure(arms, s, sc, [0, 1, 2])[f]; if (all < -1.5) continue; const pad = measure(arms, s, sc, [2])[f]; if (pad > 3) continue;
      const score = Math.abs(k - was[0]) + Math.abs(m - was[1]) * 0.5; if (!best || score < best.score) best = { p: [k, m, Math.round(Math.min(80, m * 0.6)), Math.round(tg[i0 + 3] / D)], all, pad, score };
    }
    if (best) { res[f] = best.p; res.gaps[f] = [best.pad, best.all]; tg[i0] = best.p[0] * D; tg[i0 + 1] = best.p[1] * D; tg[i0 + 2] = best.p[2] * D; } else { res[f] = null; tg[i0] = was[0] * D; tg[i0 + 1] = was[1] * D; tg[i0 + 2] = was[2] * D; }
    fparms.apply(arms, 0);
  }
  return res;
}
// ---- for tuning: a hold as it is (top row) and with a trial pose or seat (bottom row), seen from four sides ----
async function sheet4(what, change, undo, name, views = ['thumb', 'palm', 'back', 'tips']) {
  await ready();
  const st = S(), Hd = await H.hold(what), out = document.createElement('canvas'); out.width = 420 * views.length; out.height = 700; const g = out.getContext('2d');
  for (let row = 0; row < 2; row++) {
    if (row) change(); st.app.advance(0.4); st.app.present(0, false, false);
    for (let i = 0; i < views.length; i++) { g.drawImage(await H.handcam(Hd.s, views[i], { noShield: Hd.shield && views[i] !== 'thumb' }), i * 420, row * 350); g.fillStyle = '#000'; g.fillRect(i * 420, row * 350, 420, 18); g.fillStyle = '#fff'; g.fillText((row ? 'trial ' : 'now ') + views[i], i * 420 + 4, row * 350 + 13); }
  }
  const m = measure(Hd.arms, Hd.s, Hd.fp.scene, [2]); undo(); if (Hd.shield) { st.player.unit.toggleShield(false); settle(1.5); }
  await post(out, name); return m;
}
/** a trial pose p ({ idx, mid, rng, pnk, th, cup } as handposes.js writes them) for the named pose pn, seen in hold `what` */
export async function poseView(what, pn, p, name, seat) {
  const P = await import('../../js/sim/v2/handposes.js'), M = await import('../../js/units/v2/melee.js'), a = P.handPose(pn), old = Array.from(a), D = Math.PI / 180, os = M.MOUNT.seat[what];
  return sheet4(what, () => { ['idx', 'mid', 'rng', 'pnk'].forEach((f, i) => { if (p[f]) for (let j = 0; j < 4; j++) a[i * 4 + j] = p[f][j] * D; }); if (p.th) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) a[16 + j * 3 + k] = p.th[j][k] * D; if (p.cup !== undefined) a[25] = p.cup * D; if (seat) M.MOUNT.seat[what] = seat; },
    () => { for (let i = 0; i < old.length; i++) a[i] = old[i]; if (os) M.MOUNT.seat[what] = os; else delete M.MOUNT.seat[what]; }, name);
}
/** put a trial pose into the named pose for the rest of this page's life (to fit or to take pictures with) */
export async function setPose(pn, p) { const P = await import('../../js/sim/v2/handposes.js'), a = P.handPose(pn), D = Math.PI / 180; ['idx', 'mid', 'rng', 'pnk'].forEach((f, i) => { if (p[f]) for (let j = 0; j < 4; j++) a[i * 4 + j] = p[f][j] * D; }); if (p.th) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) a[16 + j * 3 + k] = p.th[j][k] * D; if (p.cup !== undefined) a[25] = p.cup * D; }
export async function one(what, tag = 'before', dir = DIR) { const c = await LIST[what][1](); return post(c, `h2-${tag}-${what}`, dir); }
export async function all(tag = 'before', only = Object.keys(LIST), dir = DIR) {
  await ready(); const out = []; for (const k of only) out.push(await one(k, tag, dir)); return out; }
/** the first-person frame time (ms): N frames drawn with the rifle in hand at the hip, each finished on the GPU (a 1-pixel read) */
export async function frameTime(n = 120, what = 'rifleR') {
  await ready(); await H.hold(what); const st = S(), r = st.gfx.renderer, gl = r.getContext(), px = new Uint8Array(4); for (let i = 0; i < 20; i++) st.app.present(1 / 60, true, false);
  const t0 = performance.now(); for (let i = 0; i < n; i++) { st.app.present(1 / 60, true, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return Math.round((performance.now() - t0) / n * 100) / 100;
}
/**
 * Where on the grip the firing hand should sit: the gun's wristR moved by each offset of a small grid (metres, in the gun's
 * frame: x across, y up, z back), the pose kept, and every finger and the thumb measured along its whole length. -> the
 * offsets ranked by how far anything cuts in (worst first counted) and how far the pads stand off.
 */
export async function seatSearch(what, o = {}) {
  await ready(); const st = S(), Hd = await H.hold(what), fp = Hd.fp; let gun = null;
  fp.scene.traverse((m) => { if (!gun && m.userData && m.userData.wristR && m.visible) gun = m; });
  const w0 = gun.userData.wristR.clone(), out = [];
  for (const dx of o.x || [0]) for (const dy of o.y || [-0.006, -0.003, 0, 0.003]) for (const dz of o.z || [-0.004, 0, 0.004, 0.008, 0.012]) {
    gun.userData.wristR.set(w0.x + dx, w0.y + dy, w0.z + dz); st.app.present(0, false, false); st.app.present(0, false, false);
    const all = measure(Hd.arms, Hd.s, fp.scene, [0, 1, 2]), pad = measure(Hd.arms, Hd.s, fp.scene, [2]), F = o.f || ['mid', 'rng', 'pnk', 'th'];
    const cut = F.reduce((a, f) => a + Math.max(0, -2 - all[f]), 0), air = F.reduce((a, f) => a + Math.max(0, pad[f] - 3), 0);
    out.push({ d: [dx, dy, dz], cut, air, all, pad });
  }
  gun.userData.wristR.copy(w0); st.app.present(0, false, false);
  return out.sort((a, b) => a.cut + a.air * 0.5 - b.cut - b.air * 0.5).slice(0, 4);
}
/** the firing hand's turn on a long gun's grip (about the gun's x, radians) and its seat along the gun, searched together */
export async function turnSearch(what, o = {}) {
  await ready(); const st = S(), T = st.THREE, Hd = await H.hold(what), fp = Hd.fp; let gun = null;
  fp.scene.traverse((m) => { if (!gun && m.userData && m.userData.wristR && m.visible) gun = m; });
  const w0 = gun.userData.wristR.clone(), q0 = gun.userData.gripQ, out = [], F = o.f || ['mid', 'rng', 'pnk', 'th'];
  for (const rx of o.rx || [1.74, 1.83, 1.92, 2.01, 2.1]) for (const dy of o.y || [-0.004, 0, 0.004]) for (const dz of o.z || [-0.006, 0, 0.006]) {
    gun.userData.gripQ = new T.Quaternion().setFromEuler(new T.Euler(rx, 0, 0)); gun.userData.wristR.set(w0.x, w0.y + dy, w0.z + dz); st.app.present(0, false, false); st.app.present(0, false, false);
    const all = measure(Hd.arms, Hd.s, fp.scene, [0, 1, 2]), pad = measure(Hd.arms, Hd.s, fp.scene, [2]);
    out.push({ rx, d: [0, dy, dz], cut: F.reduce((a, f) => a + Math.max(0, -2 - all[f]), 0), air: F.reduce((a, f) => a + Math.max(0, pad[f] - 3), 0), all, pad });
  }
  gun.userData.wristR.copy(w0); gun.userData.gripQ = q0; st.app.present(0, false, false);
  return out.sort((a, b) => a.cut + a.air * 0.5 - b.cut - b.air * 0.5).slice(0, 4);
}
/** the left hand on a shield's handle: its turn (cfg.gripRoll) and the wrist's offset from the handle (cfg.handOff), searched */
export async function shieldSearch(what = 'tactical', o = {}) {
  await ready(); const st = S(), Hd = await H.hold(what), u = st.player.unit, cfg = u.shield.cfg, r0 = cfg.gripRoll, h0 = cfg.handOff, out = [];
  for (const roll of o.roll || [0, Math.PI / 2, -Math.PI / 2]) for (const dx of o.x || [0]) for (const dy of o.y || [-0.04, -0.02, 0, 0.02, 0.04]) for (const dz of o.z || [0.03, 0.05, 0.07]) {
    cfg.gripRoll = roll; cfg.handOff = [dx, dy, dz]; st.app.advance(0.05); st.app.present(0, false, false);
    const all = measure(Hd.arms, Hd.s, Hd.fp.scene, [0, 1, 2]), pad = measure(Hd.arms, Hd.s, Hd.fp.scene, [2]), F = ['idx', 'mid', 'rng', 'pnk', 'th'];
    out.push({ roll: Math.round(roll * 100) / 100, d: [dx, dy, dz], cut: F.reduce((a, f) => a + Math.max(0, -2 - all[f]), 0), air: F.reduce((a, f) => a + Math.max(0, pad[f] - 3), 0), all, pad });
  }
  cfg.gripRoll = r0; cfg.handOff = h0; u.toggleShield(false); settle(1.5);
  return out.sort((a, b) => a.cut + a.air * 0.5 - b.cut - b.air * 0.5).slice(0, 4);
}
