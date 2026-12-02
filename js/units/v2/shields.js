// The marines' two shields as models: first person, third person and the Armory all build them here.
//
//   buildShield(id, nation, { lod: 0..2, fp: true (first person: never culled, no shadow) })
//     -> Group in the shield's own frame: metres, +Y up, +X to the holder's right, the face that takes the fire toward -Z,
//        origin at the middle of the bottom edge (in the middle of the slab's thickness). userData: { id, nation, cfg,
//        file (true = from a file, false = the stand-in), glass (the viewport pane, or null), ver }.
//   shieldDamage(group, S) paints what the shield has taken (S = a marine's u.shield: marks, glass stage): impact marks on
//        the face (one instanced mesh, made at the first hit) and the cracks in the Tactical's window.
//
// Where a model comes from: assets/weapons/shield/<id>_<nation>.glb when assets/weapons/index.json lists it under
// "shields" (made by tools/weapons/shields.py; meshes shield_lod0/1/2 and glass), else the code-built stand-in below, which
// is also what is drawn while a file is on its way or if it fails. As with the guns, NOTHING is fetched at game start:
// files are asked for at the first real need (shields.need(): the player carries one, the Armory shows one, or a marine
// carrying one is drawn near the camera after the player has deployed). Phones and Fast Graphics take assets/weapons/m/shield/.
// Every measure (width, height, bow, window, grips) is the config's: js/core/arsenal.js SHIELDS.
import * as THREE from 'three';
import { SHIELD } from '../../core/arsenal.js';
import { assetTier } from '../../gfx/perf.js';

const ROOT = new URL('../../../', import.meta.url).href, FILES = new Map(), ASKED = new Set(), NOTED = [], LISTEN = [];
let loader = null, listP = null, pending = 0, arrived = 0, waiters = [];
const index = () => listP || (listP = (typeof fetch === 'function' && typeof document !== 'undefined' ? fetch(ROOT + 'assets/weapons/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null)));
function parse(scene) {
  scene.updateMatrixWorld(true); const rec = { lods: [], glass: null };
  scene.traverse((o) => {
    if (!o.isMesh) return; const nm = o.name.replace(/_\d+$/, ''), m = /^shield_lod(\d)$/.exec(o.name) || /^shield_lod(\d)$/.exec(nm);
    if (m) { for (const k of ['map', 'normalMap', 'aoMap']) { const t = o.material[k]; if (t) t.anisotropy = 4; } rec.lods[+m[1]] = o; } else if (/^glass/.test(nm)) rec.glass = o;
  });
  return rec.lods.some(Boolean) ? rec : null;
}
async function loadFile(key) {
  if (!loader) { const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]); const d = new DRACOLoader(); d.setDecoderPath(ROOT + 'vendor/three/addons/libs/draco/gltf/'); d.setDecoderConfig({ type: typeof WebAssembly === 'object' ? 'wasm' : 'js' }); loader = new GLTFLoader(); loader.setDRACOLoader(d); }
  const g = await loader.loadAsync(`${ROOT}assets/weapons/${assetTier() ? assetTier() + '/' : ''}shield/${key}.glb`), rec = parse(g.scene); if (!rec) return;
  FILES.set(key, rec); arrived++; if (shields.warm) shields.warm(rec.lods.find(Boolean).material);
}
function want(key) {
  if (ASKED.has(key)) return; ASKED.add(key);
  if (!shields.open) { NOTED.push(key); return; }
  pending++;
  index().then((list) => (list && (list.shields || []).includes(key) ? loadFile(key) : null)).catch((e) => console.warn('shield model not loaded: ' + key + ' (' + e.message + ')')).then(() => {
    if (--pending > 0) return;
    if (arrived) { arrived = 0; shields.version++; for (const fn of LISTEN) { try { fn(); } catch (e) { console.warn(e); } } }
    const w = waiters; waiters = []; for (const fn of w) fn();
  });
}
export const shields = {
  version: 0, open: false, warm: null,
  /** the first real need of a shield model: from now on files are fetched, starting with every shield built so far */
  need() { if (this.open) return; this.open = true; for (const k of NOTED.splice(0)) { ASKED.delete(k); want(k); } },
  onLoad(fn) { LISTEN.push(fn); },
  get ready() { return pending ? new Promise((res) => waiters.push(res)) : Promise.resolve(); },
  hasFile(id, nation) { return FILES.has(id + '_' + nation); },
  /** hand a loaded glTF scene in directly, in place of a fetch (checks) */
  adopt(id, nation, scene) { const rec = parse(scene); if (rec) { FILES.set(id + '_' + nation, rec); ASKED.add(id + '_' + nation); this.version++; for (const fn of LISTEN) fn(); } },
};

// ---- the shape both the stand-in and the damage layer need: the slab's outline and its bow -------------------------------------
const bow = (cfg, x) => cfg.bow - Math.sqrt(Math.max(1e-9, cfg.bow * cfg.bow - x * x));
/** z of the slab's front face at x (toward the fire is -Z) */
export const faceZ = (cfg, x) => bow(cfg, x) - cfg.t / 2;
const PAINT = { aethia: 0x56677c, extro: 0x39453b }, STAND = new Map(), GLASS = { clear: null };
// The stand-in: the bowed slab in the nation's paint with a dark edge, the window's frame and its pane. A few hundred triangles.
function standIn(id, nation) {
  const key = id + nation; let g = STAND.get(key); if (g) return g;
  const cfg = SHIELD[id], nx = 8, ny = 10, r = id === 'heavy' ? 0.14 : 0.07, P = [], C = [], I = [], col = new THREE.Color(PAINT[nation] || PAINT.aethia), edge = new THREE.Color(0x15171a);
  const hw = (y) => { const w = cfg.w / 2, d = Math.min(y, cfg.h - y); return d < r ? w - r + Math.sqrt(Math.max(0, r * r - (r - d) * (r - d))) : w; };
  for (const side of [-1, 1]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const y = cfg.h * j / ny, x = (i / nx * 2 - 1) * hw(y), rim = i === 0 || i === nx || j === 0 || j === ny, c = rim ? edge : col;
    P.push(x, y, bow(cfg, x) + side * cfg.t / 2); C.push(c.r, c.g, c.b);
  }
  const n1 = nx + 1, back = (ny + 1) * n1;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * n1 + i, b = a + 1, c = a + n1, d = c + 1; I.push(a, c, b, b, c, d, back + a, back + b, back + c, back + b, back + d, back + c); }
  for (let i = 0; i < nx; i++) for (const j of [0, ny]) { const a = j * n1 + i, b = a + 1; if (j) I.push(a, back + a, b, b, back + a, back + b); else I.push(a, b, back + a, b, back + b, back + a); }
  for (let j = 0; j < ny; j++) for (const i of [0, nx]) { const a = j * n1 + i, c = a + n1; if (i) I.push(a, c, back + a, c, back + c, back + a); else I.push(a, back + a, c, c, back + a, back + c); }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  STAND.set(key, g); return g;
}
let standMat = null, frameMat = null;
const clearGlass = () => GLASS.clear || (GLASS.clear = new THREE.MeshStandardMaterial({ name: 'shieldglass', color: 0x9fc6cf, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }));

/** A shield as a Group (see the top of this file). */
export function buildShield(id, nation, o = {}) {
  const cfg = SHIELD[id] || SHIELD.tactical, lod = o.lod ?? 0, key = cfg.id + '_' + nation, rec = FILES.get(key), g = new THREE.Group(); want(key);
  let glass = null, body;
  if (rec) {
    const src = rec.lods[lod] || rec.lods.slice(0, lod).reverse().find(Boolean) || rec.lods.find(Boolean);
    body = new THREE.Mesh(src.geometry, src.material); src.matrixWorld.decompose(body.position, body.quaternion, body.scale);
    if (rec.glass && lod < 2) { glass = new THREE.Mesh(rec.glass.geometry, clearGlass()); rec.glass.matrixWorld.decompose(glass.position, glass.quaternion, glass.scale); }
  } else {
    standMat = standMat || new THREE.MeshStandardMaterial({ name: 'shieldstand', vertexColors: true, roughness: 0.55, metalness: 0.35 }); frameMat = frameMat || new THREE.MeshStandardMaterial({ name: 'shieldframe', color: 0x1b1d20, roughness: 0.5, metalness: 0.6 });
    body = new THREE.Mesh(standIn(cfg.id, nation), standMat);
    if (lod < 2) {
      const W = cfg.win, z = faceZ(cfg, 0), fr = new THREE.Mesh(new THREE.BoxGeometry(W.w + 0.06, W.h + 0.06, cfg.t + 0.02), frameMat); fr.position.set(0, W.y, z + cfg.t / 2 - 0.004); g.add(fr);
      glass = new THREE.Mesh(new THREE.BoxGeometry(W.w, W.h, cfg.t + 0.024), clearGlass()); glass.position.set(0, W.y, z + cfg.t / 2 - 0.004);
    }
  }
  body.castShadow = !o.fp && lod < 2; body.name = 'shield'; g.add(body);
  if (glass) { glass.name = 'shieldglass'; glass.renderOrder = 5; g.add(glass); }
  if (o.fp) g.traverse((m) => { m.frustumCulled = false; m.castShadow = false; });
  g.userData = { id: cfg.id, nation, cfg, file: !!rec, glass, ver: -1, lod, tris: body.geometry.index ? body.geometry.index.count / 3 : body.geometry.attributes.position.count / 3 };
  return g;
}

// ---- what a shield has taken: impact marks on the face, cracks in the window ---------------------------------------------------------
let markTex = null, markGeo = null, markMat = null;
function markTexture() {
  if (markTex) return markTex;
  const n = 64, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'), m = n / 2;
  let g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(8,8,9,.95)'); g.addColorStop(0.2, 'rgba(22,22,24,.9)'); g.addColorStop(0.3, 'rgba(206,208,212,.9)'); g.addColorStop(0.42, 'rgba(150,152,156,.55)'); g.addColorStop(0.7, 'rgba(40,40,42,.22)'); g.addColorStop(1, 'rgba(30,30,32,0)');
  c.fillStyle = g; c.fillRect(0, 0, n, n);
  c.strokeStyle = 'rgba(215,217,220,.5)'; c.lineWidth = 1;   // short bright scratches thrown outward
  for (let i = 0; i < 9; i++) { const a = i * 0.7 + (i % 3) * 0.23, r0 = m * 0.32, r1 = m * (0.5 + ((i * 37) % 10) / 22); c.beginPath(); c.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0); c.lineTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1); c.stroke(); }
  markTex = new THREE.CanvasTexture(cv); markTex.colorSpace = THREE.SRGBColorSpace; markTex.onUpdate = () => { cv.width = cv.height = 0; markTex.onUpdate = null; };
  return markTex;
}
// the cracks in a window: a star at every hit, longer at each stage, and at the last stage the whole pane crazed
function crackTexture(hits, stage, W) {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const c = cv.getContext('2d'), sx = 128 / W.w, sy = 64 / W.h;
  c.fillStyle = `rgba(160,198,208,${0.2 + stage * 0.05})`; c.fillRect(0, 0, 128, 64);
  let seed = 7 + hits.length * 13; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  c.lineCap = 'round';
  for (const h of hits) {
    const x = (h.x + W.w / 2) * sx, y = 64 - (h.y - (W.y - W.h / 2)) * sy, len = 9 + stage * 9;
    let g = c.createRadialGradient(x, y, 0, x, y, 5 + stage * 2); g.addColorStop(0, 'rgba(245,250,252,.95)'); g.addColorStop(1, 'rgba(235,245,250,0)'); c.fillStyle = g; c.fillRect(x - 12, y - 12, 24, 24);
    for (let i = 0; i < 6 + stage; i++) {
      let a = rnd() * 6.283, px = x, py = y; c.strokeStyle = `rgba(240,248,252,${0.55 + rnd() * 0.35})`; c.lineWidth = 0.6 + rnd() * 0.7; c.beginPath(); c.moveTo(px, py);
      for (let k = 0; k < 4; k++) { a += (rnd() - 0.5) * 0.9; px += Math.cos(a) * len * (0.2 + rnd() * 0.25); py += Math.sin(a) * len * (0.2 + rnd() * 0.25); c.lineTo(px, py); } c.stroke();
    }
  }
  if (stage >= 3) { c.strokeStyle = 'rgba(236,246,250,.5)'; c.lineWidth = 0.6; for (let i = 0; i < 26; i++) { let px = rnd() * 128, py = rnd() * 64, a = rnd() * 6.283; c.beginPath(); c.moveTo(px, py); for (let k = 0; k < 3; k++) { a += (rnd() - 0.5) * 1.6; px += Math.cos(a) * 12; py += Math.sin(a) * 9; c.lineTo(px, py); } c.stroke(); } c.fillStyle = 'rgba(225,238,244,.16)'; c.fillRect(0, 0, 128, 64); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.onUpdate = () => { cv.width = cv.height = 0; t.onUpdate = null; }; return t;
}
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), ZA = new THREE.Vector3(0, 0, 1), FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
// how far a mark stands off the slab's own face at (x, y): the window's frame and the Tactical's louver block stand proud of it
function proud(cfg, x, y) {
  const W = cfg.win; if (Math.abs(x) < W.w / 2 + 0.04 && Math.abs(y - W.y) < W.h / 2 + 0.04) return Math.abs(x) < W.w / 2 && Math.abs(y - W.y) < W.h / 2 ? -0.002 : cfg.id === 'heavy' ? 0.022 : 0.012;
  if (cfg.id === 'tactical' && Math.abs(x) < 0.18 && Math.abs(y - 0.53) < 0.108) return 0.036;
  return 0.0025;
}
/** Paint the damage a shield has taken onto a built shield. S: { marks: [{ x, y, r, a, glass }], stage, ver } (js/sim/soldier.js). */
export function shieldDamage(group, S) {
  const ud = group.userData; if (!S || ud.ver === S.ver || typeof document === 'undefined') return; ud.ver = S.ver;
  const cfg = ud.cfg, list = S.marks || [];
  if (list.length && ud.lod < 2) {
    if (!ud.marks) {
      markGeo = markGeo || new THREE.PlaneGeometry(1, 1);
      markMat = markMat || new THREE.MeshBasicMaterial({ name: 'shieldmark', map: markTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true, color: 0x9a9a9a });
      ud.marks = new THREE.InstancedMesh(markGeo, markMat, cfg.marks); ud.marks.name = 'shieldmarks'; ud.marks.frustumCulled = false; ud.marks.renderOrder = 4; group.add(ud.marks);
    }
    const n = Math.min(list.length, cfg.marks);
    for (let i = 0; i < n; i++) {
      const k = list[list.length - n + i]; _q.setFromAxisAngle(ZA, k.a).premultiply(FLIP);
      _m4.compose(_p.set(k.x, k.y, faceZ(cfg, k.x) - proud(cfg, k.x, k.y)), _q, _s.set(k.r, k.r, 1)); ud.marks.setMatrixAt(i, _m4);
    }
    ud.marks.count = n; ud.marks.instanceMatrix.needsUpdate = true;
  } else if (ud.marks) ud.marks.count = 0;
  // the window: clear until the first stage, then its own cracked picture (redrawn when the stage or the hits on it change)
  if (ud.glass && cfg.glass) {
    const hits = list.filter((k) => k.glass), sig = S.stage + ':' + hits.length;
    if (S.stage <= 0 && !hits.length) { if (ud.crack) { ud.crack.map.dispose(); ud.crack.dispose(); ud.crack = null; } ud.glass.material = clearGlass(); ud.sig = ''; }
    else if (ud.sig !== sig) {
      ud.sig = sig; const tex = crackTexture(hits, S.stage, cfg.win);
      if (ud.crack) { ud.crack.map.dispose(); ud.crack.map = tex; } else ud.crack = new THREE.MeshBasicMaterial({ name: 'shieldcrack', map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
      ud.crack.needsUpdate = true; ud.glass.material = ud.crack;
      // (the pane's own UVs are a box's: one picture a face, which is what the cracked picture wants on the two large faces)
    }
  }
}
