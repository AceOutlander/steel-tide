// Cosmetic items modelled in Blender (tools/cosmetics/*.py) and shipped as assets/cosmetics/<file>.glb: Draco geometry,
// WebP textures, meshes <file>_lod0 / _lod1 / _lod2, each with material 0 (the item, baked base colour / normal /
// AO + roughness + metalness) and an optional material 1 (glass). A material named '<file>_opt' marks an optional part
// with the item's own textures (drawn as part of the item unless GEAR_ITEMS[key].opt.drop says otherwise). Vertices are
// in the game's model space and bind pose, skinned to the game's skeleton by bone name.
//
// Nation colourways (one mechanism for every item): the .glb carries the Aethia base colour; every nation listed in
// GEAR_ITEMS[key].nations has one more base-colour image with the same UVs, assets/cosmetics/<file>_<nation>.webp. Each
// nation gets its own material (the other maps are shared) and its own crowd vertex colours.
//
//   loadGear()        starts loading every item in the background (call once at start-up; never throws)
//   gear.get(key)     -> the loaded item for a helmet key, or null while it is loading, missing or failed (synchronous)
//   gear.onLoad(fn)   fn(key) after an item has loaded (human.js rebuilds the figures already on screen)
//   gear.material(key, part, nation)  the shared material for 'shell' or 'glass'
// An item: { key, kind, def, lods: [{ shell, glass }] } where a part is { n, pos, nrm, uv, si (2 bones a vertex), sw (weight
// of the second), col ({ '': default, <nation>: ... } linear RGB from the base colour texture, for baked crowds), idx }.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

// helmet key -> file. Items whose file is missing simply stay on the code-built look.
//   glass: the visor's look; coat: clear coat on the item (a physical material; without it a plain standard one);
//   nations: extra colourways; anchors: where head accessories sit on this item ({ crownBack: { p: point on the shell,
//   n: its outward normal } }, model space); standard: worn by everyone (or every pilot, baked into the cockpits), so
//   start-up waits for it (see loadGear).
export const GEAR_ITEMS = {
  combat: { file: 'combat_helmet', kind: 'helmet', standard: true, nations: ['extro'], anchors: { crownBack: { p: [0, 1.806, 0.0712], n: [0, 0.832, 0.555] } } },
  diver: { file: 'diver_helmet', kind: 'helmet', glass: { color: 0x0b1615, opacity: 0.66, env: 3.4, coat: 1 }, coat: 0.6, anchors: { crownBack: { p: [0, 1.80, 0.097], n: [0, 0.618, 0.786] } } },
  heavy: { file: 'heavy_helmet', kind: 'helmet', nations: ['extro'], glass: { color: 0x17140b, opacity: 0.8, env: 3.4, coat: 1 }, anchors: { crownBack: { p: [0.0492, 1.80, 0.1001], n: [0.275, 0.658, 0.701] } } },
  // opt: the part drawn with material '<file>_opt' (the headset's boom microphone) is left off while any of these
  // accessories is worn (a gas mask covers the mouth, so the boom is swung away)
  // chestPush: the hose's chest end (its vertices weighted to the chest bone) moves this far forward per vest type, so the
  // connector sits on the vest instead of inside it (human.js); glass.metal: a mirror coating on the visor
  flight: { file: 'flight_helmet', kind: 'helmet', standard: true, nations: ['extro'], glass: { color: 0x2b2210, opacity: 0.9, env: 4.2, coat: 1, metal: 0.55 }, chestPush: { carrier: 0.038, flak: 0.026, float: 0.032 }, anchors: { crownBack: { p: [0, 1.792, 0.1009], n: [0, 0.708, 0.707] } } },
  tacops: { file: 'tacops_helmet', kind: 'helmet', nations: ['extro'], opt: { drop: ['gasmask'] }, anchors: { crownBack: { p: [0, 1.8191, 0.0508], n: [0, 0.929, 0.370] } } },
};
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'uarmR', 'larmR', 'handR', 'finR', 'fin2R', 'thumbR', 'uarmL', 'larmL', 'handL', 'finL', 'fin2L', 'thumbL', 'ulegR', 'llegR', 'footR', 'ulegL', 'llegL', 'footL'];
const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));
const ROOT = new URL('../../../', import.meta.url).href;

const items = new Map(), mats = new Map(), listeners = new Set();
let loader = null, started = false;

export const gear = {
  get(key) { return items.get(key) || null; },
  has(key) { return items.has(key); },
  onLoad(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  material(key, part, nation = '') { return mats.get(key + ':' + part + ':' + nation) || mats.get(key + ':' + part + ':') || null; },
  load(key) { return items.has(key) || !GEAR_ITEMS[key] ? Promise.resolve(items.get(key) || null) : loadItem(key); }, // (again, after a failure)
};

function getLoader() {
  if (loader) return loader;
  const draco = new DRACOLoader(); draco.setDecoderPath(ROOT + 'vendor/three/addons/libs/draco/gltf/'); draco.setDecoderConfig({ type: 'wasm' });
  loader = new GLTFLoader(); loader.setDRACOLoader(draco); return loader;
}

// returns a promise that settles when the standard items (GEAR_ITEMS[key].standard: worn by everyone) are in or failed
let standard = Promise.resolve();
export function loadGear() {
  if (started) return standard; started = true;
  const wait = [];
  for (const key in GEAR_ITEMS) { const p = loadItem(key); if (GEAR_ITEMS[key].standard) wait.push(p); }
  return (standard = Promise.all(wait));
}

async function loadItem(key) {
  const def = GEAR_ITEMS[key];
  try {
    const base = ROOT + 'assets/cosmetics/' + def.file, tl = new THREE.TextureLoader();
    const [gltf, ...extra] = await Promise.all([getLoader().loadAsync(base + '.glb'), ...(def.nations || []).map((n) => tl.loadAsync(base + '_' + n + '.webp').catch((e) => { console.warn('Colourway ' + n + ' of ' + key + ' did not load.', e); return null; }))]);
    const nat = {}; (def.nations || []).forEach((n, i) => { if (extra[i]) nat[n] = extra[i]; });
    const item = extract(key, def, gltf, nat);
    items.set(key, item);
    for (const fn of listeners) { try { fn(key); } catch (e) { console.error(e); } }
    return item;
  } catch (e) { console.warn('Cosmetic item ' + key + ' did not load; using the built-in look.', e); return null; }
}

function extract(key, def, gltf, nat) {
  const scene = gltf.scene; scene.updateMatrixWorld(true);
  const lods = [], v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let shellMat = null, glassMat = null;
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let p = o, m = null; while (p && !(m = /_lod(\d)/.exec(p.name || ''))) p = p.parent;
    if (!m) return;
    const lod = +m[1], glass = /glass/i.test(o.material.name || ''), opt = !glass && /_opt$/.test(o.material.name || ''), g = o.geometry;
    if (glass) glassMat = glassMat || o.material; else if (!opt) shellMat = shellMat || o.material;
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, n = pos.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), si = new Uint8Array(n * 2), sw = new Float32Array(n);
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
      if (uv) { U[i * 2] = uv.getX(i); U[i * 2 + 1] = uv.getY(i); }
    }
    // joints: the file's skin lists bones by name; keep the two strongest, as the game's figures do
    const ji = g.attributes.skinIndex, jw = g.attributes.skinWeight, bones = o.isSkinnedMesh ? o.skeleton.bones : [];
    const map = bones.map((b) => BI[b.name] ?? BI.head);
    for (let i = 0; i < n; i++) {
      if (!ji) { si[i * 2] = BI.head; si[i * 2 + 1] = BI.head; sw[i] = 0; continue; }
      let a = -1, b = -1, wa = 0, wb = 0;
      for (let k = 0; k < 4; k++) { const w = jw.getComponent(i, k); if (w > wa) { b = a; wb = wa; a = k; wa = w; } else if (w > wb) { b = k; wb = w; } }
      si[i * 2] = map[ji.getComponent(i, a)] ?? BI.head; si[i * 2 + 1] = b >= 0 ? map[ji.getComponent(i, b)] ?? BI.head : si[i * 2]; sw[i] = wb / Math.max(1e-6, wa + wb);
    }
    const idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    const L = lods[lod] || (lods[lod] = {});
    L[glass ? 'glass' : opt ? 'opt' : 'shell'] = { n, pos: P, nrm: N, uv: U, si, sw, idx, col: null };
  });
  for (let i = 0; i < lods.length; i++) if (!lods[i]) lods[i] = lods[i - 1];
  makeMaterials(key, def, shellMat, glassMat, nat);
  // vertex colours for baked crowd figures: the base colour (times the baked occlusion) under each vertex, per colourway
  const occl = sampler(shellMat && shellMat.aoMap, true), maps = { '': shellMat && shellMat.map, ...nat }, samplers = {};
  for (const k in maps) samplers[k] = sampler(maps[k]);
  for (const L of lods) {
    for (const part of ['shell', 'opt']) {
      const S = L[part]; if (!S || S.col) continue; S.col = {};
      for (const k in samplers) {
        const sample = samplers[k], c = (S.col[k] = new Float32Array(S.n * 3));
        for (let i = 0; i < S.n; i++) { const q = sample(S.uv[i * 2], S.uv[i * 2 + 1]), a = occl(S.uv[i * 2], S.uv[i * 2 + 1]); c[i * 3] = q[0] * a[0]; c[i * 3 + 1] = q[1] * a[0]; c[i * 3 + 2] = q[2] * a[0]; }
      }
    }
    if (L.glass && !L.glass.col) { const c = new Float32Array(L.glass.n * 3).fill(0.02); L.glass.col = { '': c }; }
  }
  // the GPU copies of the file are not used: figures take the arrays above
  scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  return { key, kind: def.kind, def, lods };
}

// reads a texture's image once into a small canvas; returns (u, v) -> [r, g, b] linear (or raw for data maps)
function sampler(tex, raw = false) {
  const img = tex && tex.image;
  if (!img) return () => [raw ? 1 : 0.5, 0.5, 0.5];
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data;
  const lin = (b) => (raw ? b / 255 : Math.pow(b / 255, 2.2));
  return (u, v) => { const px = Math.min(W - 1, Math.max(0, Math.floor((u - Math.floor(u)) * W))), py = Math.min(H - 1, Math.max(0, Math.floor((v - Math.floor(v)) * H))), o = (py * W + px) * 4; return [lin(d[o]), lin(d[o + 1]), lin(d[o + 2])]; };
}

function makeMaterials(key, def, src, glassSrc, nat) {
  // the item: its baked maps. With def.coat a physical material whose clear coat follows the base colour's red channel
  // (high on the painted shell, low on rubber, so only the gloss paint gets the lacquer layer); otherwise a standard one.
  const make = (map, nation) => {
    const m = def.coat ? new THREE.MeshPhysicalMaterial({ name: 'hk_item_' + key, color: 0xffffff, roughness: 1, metalness: 1 }) : new THREE.MeshStandardMaterial({ name: 'hk_item_' + key, color: 0xffffff, roughness: 1, metalness: 1 });
    if (src) {
      m.map = map; m.normalMap = src.normalMap; if (src.normalScale) m.normalScale.copy(src.normalScale);
      const orm = src.roughnessMap || src.metalnessMap || src.aoMap; m.roughnessMap = orm; m.metalnessMap = orm; m.aoMap = src.aoMap || orm; m.aoMapIntensity = 1;
      if (!orm) { m.roughness = src.roughness; m.metalness = src.metalness; }
      if (def.coat) { m.clearcoat = def.coat; m.clearcoatRoughness = 0.1; m.clearcoatMap = map; }
    }
    mats.set(key + ':shell:' + nation, m);
  };
  make(src && src.map, '');
  for (const n in nat) {
    const t = nat[n], b = src && src.map; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
    if (b) { t.wrapS = b.wrapS; t.wrapT = b.wrapT; t.minFilter = b.minFilter; t.magFilter = b.magFilter; t.anisotropy = b.anisotropy; t.channel = b.channel; }
    t.needsUpdate = true; make(t, n);
  }
  const G = def.glass || {};
  mats.set(key + ':glass:', new THREE.MeshPhysicalMaterial({ name: 'hk_visor_item_' + key, color: G.color ?? 0x1a2629, roughness: 0.03, metalness: G.metal ?? 0.0, transparent: true, opacity: G.opacity ?? 0.35, depthWrite: false, envMapIntensity: G.env ?? 2.4, specularIntensity: 1, ior: 1.5, clearcoat: G.coat ?? 0, clearcoatRoughness: 0.02 }));
  if (glassSrc && glassSrc.dispose) glassSrc.dispose();
}
