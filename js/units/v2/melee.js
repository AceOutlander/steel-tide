// The marines' melee weapons as models: first person, third person and the Armory all build them here.
//
//   buildMelee(id, { lod: 0..2, fp: true (first person: never culled, no shadow) })
//     -> Group in the weapon's own frame (docs/WEAPONS.md, "Melee weapons"): metres, the blade toward -Z, +Y the back of
//        the blade (the edge faces -Y), +X to the holder's right when it is held point forward; origin the middle of the
//        grip. userData: { id, cfg, file (true = from a file), lod, pivot (Vector3: the point the weapon turns about in a
//        twirl: the Karambit's ring, the middle of the Butterfly's safe handle, else the grip), ring ({ pos, r } or null),
//        parts (the Butterfly Knife: { blade, handle_bite, latch } pivot groups, each with its origin on its pin), tip }
//   setButterfly(group, a, b, latch) turns the Butterfly Knife's parts about their pins: a = the blade against the safe
//        handle, b = the bite handle against the blade, both 0 (closed) .. 1 (open, half a turn); latch 0 (home) .. 1.
//
// Where a model comes from: assets/weapons/melee/<id>.glb when assets/weapons/index.json lists it under "melee" (made by
// tools/weapons/melee.py), else the code-built stand-in below, which is also what is drawn while a file is on its way or
// if it fails. As with the guns and the shields, NOTHING is fetched at game start: files are asked for at the first real
// need (melee.need(): the player is a marine, the Armory shows a melee weapon, or a marine is drawn near the camera
// after the player has deployed). Phones and Fast Graphics take assets/weapons/m/melee/.
// Every number of play (reach, timings, prices) is the config's: js/core/arsenal.js MELEE. The measures here are looks only.
import * as THREE from 'three';
import { MELEE_BY, MELEE_DEFAULT } from '../../core/arsenal.js';
import { assetTier } from '../../gfx/perf.js';
import { dressKnife } from './skinlook.js';

const ROOT = new URL('../../../', import.meta.url).href, FILES = new Map(), ASKED = new Set(), NOTED = [], LISTEN = [];
let loader = null, listP = null, pending = 0, arrived = 0, waiters = [];
const index = () => listP || (listP = (typeof fetch === 'function' && typeof document !== 'undefined' ? fetch(ROOT + 'assets/weapons/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null)));
const PARTS = ['handle_safe', 'blade', 'handle_bite', 'latch'];
// The stand-ins' measures, and where each weapon turns (the same numbers as DIMS in tools/weapons/melee.py: change both).
//   ring: the Karambit's finger ring [y, z of its middle, inner radius];  pins: the Butterfly Knife's two tang pins
//   [y of the safe pin, y of the bite pin, z of both], latch: [y, z] of the latch's pin on the bite handle's end
export const MELEE_DIMS = {
  navyknife: { blade: 0.172, handle: 0.112, tip: -0.236 },
  machete: { blade: 0.41, handle: 0.13, tip: -0.48 },
  hatchet: { handle: 0.13, tip: -0.3 },
  karambit: { ring: [0.0, 0.063, 0.0122], tip: -0.0795 },
  butterfly: { pins: [0.0056, -0.0056, -0.058], latch: [-0.0056, 0.057], blade: 0.106, handle: 0.118, tip: -0.164 },
};

// a loaded file, taken apart once: per detail level, the one-piece body or the Butterfly's parts; the pins; the ring
function parse(scene) {
  scene.updateMatrixWorld(true);
  const rec = { lods: [], pins: {}, ring: null, tip: null }, v = new THREE.Vector3(), q = new THREE.Quaternion();
  scene.traverse((o) => {
    const nm = o.name.replace(/_\d+$/, '');
    if (o.isMesh) {
      for (const k of ['map', 'normalMap', 'aoMap']) { const t = o.material[k]; if (t) t.anisotropy = 4; }
      const m = /^(.*?)_lod(\d)$/.exec(o.name) || /^(.*?)_lod(\d)$/.exec(nm); if (!m) return;
      const L = rec.lods[+m[2]] || (rec.lods[+m[2]] = {}); L[PARTS.includes(m[1]) ? m[1] : 'body'] = o;
    } else if (PARTS.includes(o.name)) rec.pins[o.name] = o.getWorldPosition(new THREE.Vector3());
    else if (o.name === 'ap_ring') { o.getWorldQuaternion(q); rec.ring = { pos: o.getWorldPosition(new THREE.Vector3()), axis: v.set(0, 0, 1).applyQuaternion(q).clone(), r: (o.userData && o.userData.r) || 0 }; }
    else if (o.name === 'ap_tip') rec.tip = o.getWorldPosition(new THREE.Vector3());
  });
  return rec.lods.some((L) => L && (L.body || L.blade)) ? rec : null;
}
async function loadFile(id) {
  if (!loader) { const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]); const d = new DRACOLoader(); d.setDecoderPath(ROOT + 'vendor/three/addons/libs/draco/gltf/'); d.setDecoderConfig({ type: typeof WebAssembly === 'object' ? 'wasm' : 'js' }); loader = new GLTFLoader(); loader.setDRACOLoader(d); }
  const g = await loader.loadAsync(`${ROOT}assets/weapons/${assetTier() ? assetTier() + '/' : ''}melee/${id}.glb`), rec = parse(g.scene); if (!rec) return;
  FILES.set(id, rec); arrived++; if (melee.warm) { const L = rec.lods.find(Boolean); melee.warm((L.body || L.blade).material); }
}
function want(id) {
  if (ASKED.has(id)) return; ASKED.add(id);
  if (!melee.open) { NOTED.push(id); return; }
  pending++;
  index().then((list) => (list && (list.melee || []).includes(id) ? loadFile(id) : null)).catch((e) => console.warn('melee model not loaded: ' + id + ' (' + e.message + ')')).then(() => {
    if (--pending > 0) return;
    if (arrived) { arrived = 0; melee.version++; for (const fn of LISTEN) { try { fn(); } catch (e) { console.warn(e); } } }
    const w = waiters; waiters = []; for (const fn of w) fn();
  });
}
export const melee = {
  version: 0, open: false, warm: null,
  /** the first real need of a melee model: from now on files are fetched, starting with every weapon built so far */
  need() { if (this.open) return; this.open = true; for (const k of NOTED.splice(0)) { ASKED.delete(k); want(k); } },
  onLoad(fn) { LISTEN.push(fn); },
  get ready() { return pending ? new Promise((res) => waiters.push(res)) : Promise.resolve(); },
  hasFile(id) { return FILES.has(id); },
  /** hand a loaded glTF scene in directly, in place of a fetch (checks) */
  adopt(id, scene) { const rec = parse(scene); if (rec) { FILES.set(id, rec); ASKED.add(id); this.version++; for (const fn of LISTEN) fn(); } return !!rec; },
};

// ---- the stand-ins: flat plates cut from side outlines, a few hundred triangles each ------------------------------------------
// An outline is [[f, y], ...]: f = metres toward the point (so it reads as a drawing with the point to the right).
const COL = { steel: 0x8d9299, dark: 0x2a2d31, grip: 0x1b1c1e, olive: 0x343b2a, wrap: 0x26221c, edge: 0xc9ced4 };
let standMat = null;
const mat = () => standMat || (standMat = new THREE.MeshStandardMaterial({ name: 'meleestand', vertexColors: true, roughness: 0.42, metalness: 0.7 }));
function plate(pts, th, hex, x = 0, holes = []) {
  const sh = new THREE.Shape(pts.map(([f, y]) => new THREE.Vector2(-f, y)));
  for (const [f, y, r] of holes) { const h = new THREE.Path(); h.absarc(-f, y, r, 0, Math.PI * 2, true); sh.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: th > 0.002, bevelThickness: Math.min(0.0008, th * 0.2), bevelSize: 0.0007, bevelSegments: 1, curveSegments: 10 });
  // the shape lies in (u = z, v = y), pushed along +Z: turn it so u is the weapon's Z and the thickness runs along X
  g.translate(0, 0, -th / 2); g.rotateY(-Math.PI / 2); g.translate(x, 0, 0);
  const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g;
}
function merged(list) {
  let n = 0; for (const g of list) n += (g.index ? g.toNonIndexed() : g).attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g0 of list) { const g = g0.index ? g0.toNonIndexed() : g0; P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); C.set(g.attributes.color.array, o); o += g.attributes.position.count * 3; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
const arc = (cf, cy, r, a0, a1, n) => Array.from({ length: n }, (_, i) => { const a = (a0 + (a1 - a0) * i / (n - 1)) * Math.PI / 180; return [cf + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const STAND = new Map();
function standIn(id) {
  let s = STAND.get(id); if (s) return s; const D = MELEE_DIMS[id]; s = {};
  if (id === 'navyknife') {
    s.body = merged([plate([[0.06, -0.016], [0.2, -0.016], [0.236, 0.003], [0.205, 0.016], [0.06, 0.016]], 0.0045, COL.steel),
      plate([[0.054, -0.03], [0.062, -0.03], [0.062, 0.027], [0.054, 0.027]], 0.016, COL.dark), plate([[-0.056, -0.013], [0.054, -0.015], [0.054, 0.014], [-0.056, 0.013]], 0.022, COL.grip), plate([[-0.066, -0.014], [-0.056, -0.015], [-0.056, 0.015], [-0.066, 0.014]], 0.02, COL.dark)]);
  } else if (id === 'machete') {
    s.body = merged([plate([[0.066, -0.02], [0.3, -0.03], [0.42, -0.036], [0.465, -0.02], [0.48, 0.012], [0.44, 0.026], [0.066, 0.02]], 0.003, COL.steel),
      plate([[-0.07, -0.02], [-0.05, -0.022], [0.05, -0.016], [0.066, -0.024], [0.066, 0.02], [-0.07, 0.018]], 0.024, COL.grip, 0, [[-0.058, 0, 0.004]])]);
  } else if (id === 'hatchet') {
    s.body = merged([plate([[-0.065, -0.012], [0.25, -0.01], [0.255, -0.05], [0.3, -0.062], [0.31, 0.03], [0.285, 0.022], [0.262, 0.016], [0.262, 0.03], [0.28, 0.07], [0.262, 0.07], [0.24, 0.016], [-0.065, 0.012]], 0.006, COL.steel, 0, [[0.276, -0.012, 0.007], [0.29, -0.036, 0.005]]),
      plate([[-0.065, -0.014], [0.065, -0.013], [0.065, 0.013], [-0.065, 0.014]], 0.02, COL.wrap)]);
  } else if (id === 'karambit') {
    const [ry, rz, rr] = D.ring, ring = arc(-rz, ry, rr + 0.0053, 60, 420, 22), hole = [[-rz, ry, rr]];
    s.body = merged([plate(ring, 0.009, COL.steel, 0, hole),
      plate([[-0.05, 0.007], [-0.02, 0.013], [0.02, 0.0126], [0.039, 0.004], [0.039, -0.012], [0.02, -0.012], [-0.02, -0.012], [-0.048, -0.009]], 0.014, COL.grip),
      plate([[0.036, 0.0108], [0.062, 0.004], [0.078, -0.0195], [0.0795, -0.047], [0.068, -0.04], [0.054, -0.024], [0.036, -0.0118]], 0.0038, COL.steel)]);
  } else {   // the Butterfly Knife, in its open pose: each part's vertices about its own pin
    const [ys, yb, zp] = D.pins, f0 = -zp, hl = D.handle, bl = D.blade;
    const handle = (y) => plate([[-hl + 0.006, -0.0052], [0.007, -0.0052], [0.007, 0.0052], [-hl + 0.006, 0.0052]].map(([f, v]) => [f, v]), 0.0125, COL.dark, 0, [[-0.03, 0, 0.0028], [-0.055, 0, 0.0028], [-0.08, 0, 0.0028]]);
    s.handle_safe = handle(ys); s.handle_bite = handle(yb);
    // the blade about the SAFE pin (its own origin): the tang carries both pins
    s.blade = merged([plate([[-0.006, -0.0165], [0.012, -0.0165], [0.03, -0.0152], [bl - 0.02, -0.0152], [bl, -0.0045], [bl - 0.03, 0.004], [0.012, 0.004], [-0.006, 0.0052]], 0.003, COL.steel)]);
    s.latch = plate([[-0.004, -0.003], [0.004, -0.003], [0.004, 0.012], [-0.004, 0.012]], 0.004, COL.steel);
    s.pins = { handle_safe: new THREE.Vector3(0, ys, zp), blade: new THREE.Vector3(0, ys, zp), handle_bite: new THREE.Vector3(0, yb, zp), latch: new THREE.Vector3(0, D.latch[0], D.latch[1]) };
    void f0;
  }
  STAND.set(id, s); return s;
}

const meshOf = (geo, material, fp, lod) => { const m = new THREE.Mesh(geo, material); m.castShadow = !fp && lod < 2; if (fp) m.frustumCulled = false; return m; };
const fromFile = (src, fp, lod, off) => { const m = meshOf(src.geometry, src.material, fp, lod); src.matrixWorld.decompose(m.position, m.quaternion, m.scale); if (off) m.position.sub(off); return m; };
const pickLod = (rec, lod) => rec.lods[lod] || rec.lods.slice(0, lod).reverse().find(Boolean) || rec.lods.find(Boolean);

/** A melee weapon as a Group (see the top of this file). */
export function buildMelee(id, o = {}) {
  if (o.skin) { const sk = o.skin; return dressKnife(buildMelee(id, { ...o, skin: null }), sk, o); }   // a knife finish (item 13): js/units/v2/skinlook.js
  const cfg = MELEE_BY[id] && MELEE_DIMS[id] ? MELEE_BY[id] : MELEE_BY[MELEE_DEFAULT], lod = o.lod ?? 0, fp = !!o.fp, rec = FILES.get(cfg.id), g = new THREE.Group(), D = MELEE_DIMS[cfg.id]; want(cfg.id);
  const ud = g.userData = { id: cfg.id, cfg, file: !!rec, lod, pivot: new THREE.Vector3(), ring: null, parts: null, tip: new THREE.Vector3(0, 0, D.tip), a: 1, b: 1, tris: 0 };
  const src = rec ? pickLod(rec, lod) : null, S = rec ? null : standIn(cfg.id);
  if (cfg.id === 'butterfly') {
    // the safe handle is the part held: fixed in the group. The blade turns about the safe pin, the bite handle about its
    // own pin on the blade's tang, the latch about its pin on the bite handle's end.
    const pins = rec ? rec.pins : S.pins, P = {}, mk = (k) => { const pv = new THREE.Group(); pv.name = k; const m = rec ? (src[k] ? fromFile(src[k], fp, lod, pins[k]) : null) : meshOf(S[k], mat(), fp, lod); if (m) pv.add(m); P[k] = pv; return pv; };
    const hs = mk('handle_safe'), bl = mk('blade'), hb = mk('handle_bite'), la = mk('latch');
    hs.position.copy(pins.handle_safe); g.add(hs); bl.position.copy(pins.blade); g.add(bl);
    hb.position.copy(pins.handle_bite).sub(pins.blade); bl.add(hb); la.position.copy(pins.latch).sub(pins.handle_bite); hb.add(la);
    ud.parts = P; ud.pivot.set(0, pins.handle_safe.y, 0);
  } else {
    g.add(rec ? fromFile(src.body, fp, lod) : meshOf(S.body, mat(), fp, lod));
    if (rec && src.blade) g.add(fromFile(src.blade, fp, lod));   // (the Karambit: its blade and ring are a mesh of their own, with their own material for skins)
    if (cfg.id === 'karambit') { const R = rec && rec.ring ? rec.ring : null; ud.ring = { pos: R ? R.pos.clone() : new THREE.Vector3(0, D.ring[0], D.ring[1]), r: (R && R.r) || D.ring[2] }; ud.pivot.copy(ud.ring.pos); }
  }
  g.traverse((m) => { if (m.isMesh) { m.name = m.name || 'melee'; const gg = m.geometry; ud.tris += gg.index ? gg.index.count / 3 : gg.attributes.position.count / 3; } });
  return g;
}
/** the Butterfly Knife's parts about their pins: a, b = 0 (closed) .. 1 (open); latch 0 (home) .. 1 (swung out) */
export function setButterfly(g, a = 1, b = 1, latch = 0) {
  const P = g.userData.parts; if (!P) return; g.userData.a = a; g.userData.b = b;
  P.blade.rotation.x = Math.PI * (1 - a); P.handle_bite.rotation.x = Math.PI * (1 - b); P.latch.rotation.x = -latch * 2.2;
}
export const MELEE_MODELS = Object.keys(MELEE_DIMS);

// ---- how a weapon sits in a hand (the "mounts"), and on the body when it is not in use ------------------------------------------
// All in the RIGHT hand's own frame: the fingers point along -Y, the palm faces -X, the thumb side is -Z; metres, degrees.
// A later run that gives the arms real fingers changes these numbers, not the animation tracks (js/sim/v2/meleeanim.js).
//   * In the palm (every weapon but the first-person Karambit): the weapon's pivot (the middle of its grip; the Butterfly
//     Knife: the middle of its safe handle) lies in the closed fist at `palm`, the weapon turned by `grip`.
//   * On the index finger (the first-person Karambit, whose arms have an index finger of their own): the weapon hangs on
//     the finger's own bone, the middle of its ring ON the finger's first joint (`finger`) and the ring's axis ALONG the
//     finger (`ring`), always; the `knife.spin` track turns it about that axis. The reverse grip is simply the turn at
//     which the handle lies in the palm with the fingers closed on it. The ring is a little wider than the finger
//     (`fingerR`), so it rides out from the finger on the side the weapon's weight is.
//   * A figure seen from outside has no such finger: its Karambit turns about `far`, where that finger would be.
export const MOUNT = {
  palm: [-0.03, -0.083, 0.002],
  seat: { navyknife: [-0.022, -0.083, 0.002], machete: [-0.022, -0.083, 0.002], hatchet: [-0.022, -0.083, 0.002], butterfly: [-0.010, -0.083, 0.002] },
  // (hands run 2) in the first-person hands (seatMelee with fp) these handles sit in the palm itself, not 8 to 20 mm off it:
  // the Blender-built fist closes round them with the pads on the handle (tools/tests/hands2.js wrapFit). Hand-typed, fitted.
  grip: { navyknife: [0, 180, 8], machete: [0, 180, 8], hatchet: [0, 180, 6], butterfly: [0, 180, 188], karambit: [0, 0, 60] },
  // (wrist run, 4 Dec 2026: the four held in the fist turned half round about the fingers' line, so the blade comes out of the
  // thumb side: held in front, the knuckles up and out and the palm toward the other hand, the blade stands up out of the top
  // of the fist with the wrist straight. Before, it came out of the little-finger side and every hold rolled the hand over.)
  finger: [-0.015, -0.017, -0.047], fingerR: 0.0105, ring: [0, 0, -90],
  finger2: [0, -0.004, 0], fingerR2: 0.0102,   // (Karambit run: the ring at the finger's root, 4 mm below the knuckle, so the handle lies in the palm)
                // on the Blender-built hand (js/units/v2/fparms.js): the ring's middle ON the index finger's own axis, in that finger's first bone (knife.userData.seat)
  thumb: [-0.95, 0.35, 0],                                 // the thumb's turn (radians) at `thumb` = 1: closed over the fingers
  far: [-0.034, -0.112, -0.047],
  // IN A HAND the small knives are drawn larger than their files (which are real size): the game's gloved hand is a
  // quarter to a third larger than life (its fist is 12 cm across), and a knife at its true size all but vanishes in it.
  scale: { navyknife: 1.12, karambit: 1.0, butterfly: 1.25 },   // (the Karambit at its true size since the Karambit run: it sits small in the fist)
  left: { pos: [-0.3, -0.62, -0.12], rot: [20, 0, 0] },   // the empty left hand in first person: low, out of the picture
};
// On the body: which bone, where from that bone's joint (the figure's own axes: x to its right, y up, -z ahead), turned how.
export const CARRY = {
  navyknife: { bone: 'hips', pos: [-0.172, 0.03, -0.035], rot: [-96, 0, 6] },      // on the left hip, point down
  karambit: { bone: 'hips', pos: [-0.172, 0.02, -0.03], rot: [-100, 0, 6] },
  butterfly: { bone: 'hips', pos: [0.168, 0.05, -0.05], rot: [-90, 0, 0], closed: true },   // closed, clipped at the right hip
  machete: { bone: 'chest', pos: [0.07, 0.04, 0.17], rot: [-104, 0, -22] },         // across the back, grip over the right shoulder
  hatchet: { bone: 'hips', pos: [0.178, -0.06, 0.03], rot: [84, 0, -4] },           // at the right hip, head up
};
const D2R = Math.PI / 180, _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), XA = new THREE.Vector3(1, 0, 0);
const quatDeg = (q, a) => q.setFromEuler(_e.set(a[0] * D2R, a[1] * D2R, a[2] * D2R, 'XYZ'));
/**
 * Seat a weapon (a Group from buildMelee that is a child of a hand bone, or of the first-person index finger's bone when
 * onFinger) for the sampled tracks P (js/sim/v2/meleeanim.js sampleMelee): its turn in the hand, its spin about its
 * pivot, the Butterfly Knife's parts about their pins.
 */
export function seatMelee(knife, P, onFinger, fp = false) {
  const ud = knife.userData, id = ud.id, kp = P['knife.pos'], kr = P['knife.rot'], spin = (P['knife.spin'] || 0) * Math.PI * 2;
  quatDeg(_q, onFinger ? MOUNT.ring : MOUNT.grip[id] || MOUNT.grip.navyknife); _q.multiply(quatDeg(_q2, kr)); _q.multiply(_q2.setFromAxisAngle(XA, spin));
  const seat = onFinger ? ud.seat || MOUNT.finger : ud.ring ? MOUNT.far : fp && MOUNT.seat[id] || MOUNT.palm, k = MOUNT.scale[id] || 1;
  knife.scale.setScalar(k); knife.quaternion.copy(_q); knife.position.copy(ud.pivot).multiplyScalar(-k).applyQuaternion(_q); knife.position.x += seat[0] + kp[0]; knife.position.y += seat[1] + kp[1]; knife.position.z += seat[2] + kp[2];
  if (onFinger && ud.ring) {   // the ring rides out from the finger toward the weapon's weight (the grip is the origin of the weapon's frame)
    _v.copy(ud.pivot).negate(); _v.x = 0; const l = _v.length(); if (l > 1e-5) { _v.multiplyScalar(Math.max(0, ud.ring.r * k - (ud.seat ? MOUNT.fingerR2 : MOUNT.fingerR)) / l).applyQuaternion(_q); knife.position.add(_v); }
  }
  if (ud.parts) setButterfly(knife, P.blade, P.bite, P.latch);
}
/** put a weapon where it is carried when not in use (a child of the bone CARRY names) */
export function stowMelee(knife) {
  const c = CARRY[knife.userData.id] || CARRY.navyknife; knife.scale.setScalar(1); knife.position.set(c.pos[0], c.pos[1], c.pos[2]); quatDeg(knife.quaternion, c.rot);
  if (knife.userData.parts) setButterfly(knife, c.closed ? 0 : 1, c.closed ? 0 : 1, 0);
  return c.bone;
}
