// Cosmetic items modelled in Blender (tools/cosmetics/*.py) and shipped as assets/cosmetics/<file>.glb: Draco geometry,
// WebP textures, meshes <file>_lod0 / _lod1 / _lod2, each with material 0 (the item, baked base colour / normal /
// AO + roughness + metalness) and an optional material 1 (glass). A material named '<file>_opt' marks an optional part
// with the item's own textures (drawn as part of the item unless GEAR_ITEMS[key].opt.drop (accessories) or .props (held
// props) say otherwise; with opt.glass the glass goes with it); '<file>_visor'
// marks a hinged part with the item's own textures that turns with the glass (GEAR_ITEMS[key].lift); '<file>_tint' marks
// the part dyed a per-person colour (its base colour is baked pale; gear.material(key, 'tint', nation, colour)); '<file>_camo'
// marks a uniform's camouflage cloth (see 'uniform.*' below). Vertices are in the game's model space and bind pose, skinned
// to the game's skeleton by bone name.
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
//
// Small copies (tools/mobile/build.py -> assets/cosmetics/m/): the same file without _lod0 and with 512 px textures. Phones,
// tablets and Fast Graphics load those (assetTier() in js/gfx/perf.js): the mid level is then drawn up close as well, the
// standard items come first and the Hangar items follow one at a time once the game is up.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { kit } from './humankit.js';
import { loading } from '../../core/loading.js';
import { assetTier, device } from '../../gfx/perf.js';

// helmet key -> file. Items whose file is missing simply stay on the code-built look.
//   glass: the visor's look; coat: clear coat on the item (a physical material; without it a plain standard one);
//   nations: extra colourways; anchors: where head accessories sit on this item ({ crownBack: { p: point on the shell,
//   n: its outward normal } }, model space); standard: worn by everyone (or every pilot, baked into the cockpits), so
//   start-up waits for it (see loadGear).
export const GEAR_ITEMS = {
  combat: { file: 'combat_helmet', kind: 'helmet', standard: true, nations: ['extro'], anchors: { crownBack: { p: [0, 1.806, 0.0712], n: [0, 0.832, 0.555] } } },
  // glass.thick: a thick tinted port: its reflections are not dimmed by the tint and it turns mirror-like toward grazing
  // angles. backPush: the supply hose's fitting on the back (its chest-weighted vertices behind the body) moves this far back
  // per vest type (or `armour`, a uniform with its own back plate), so it sits on the plate instead of inside it (human.js).
  diver: { file: 'diver_helmet', kind: 'helmet', glass: { color: 0x07110e, opacity: 0.88, env: 4.8, coat: 1, thick: true }, coat: 0.6, backPush: { carrier: 0.056, flak: 0.03, float: 0.03, armour: 0.028 }, anchors: { crownBack: { p: [0, 1.80, 0.097], n: [0, 0.618, 0.786] } } },
  // glass.clear: a clear shield whose reflections are not dimmed by its low opacity; glass.scratch: fine scratches drawn
  // with the glass's own UVs (metres / 0.25). lift: the shield (glass + '_visor' part) turns up by `a` radians about the
  // hubs' axis (x, through o) while the figure holds one of these props, so the binoculars reach the eyes.
  heavy: { file: 'heavy_helmet', kind: 'helmet', nations: ['extro'], glass: { color: 0x9fb0b2, opacity: 0.2, env: 3.6, coat: 0.6, clear: true, scratch: true }, lift: { o: [0, 1.712, -0.012], a: 1.05, props: ['binoculars'] }, anchors: { crownBack: { p: [0.0579, 1.786, 0.0939], n: [0.400, 0.566, 0.720] } } },
  // opt: the part drawn with material '<file>_opt' (the headset's boom microphone) is left off while any of these
  // accessories is worn (a gas mask covers the mouth, so the boom is swung away)
  // chestPush: the hose's chest end (its vertices weighted to the chest bone) moves this far forward per vest type, so the
  // connector sits on the vest instead of inside it (human.js); glass.metal: a mirror coating on the visor
  flight: { file: 'flight_helmet', kind: 'helmet', standard: true, nations: ['extro'], glass: { color: 0x2b2210, opacity: 0.9, env: 4.2, coat: 1, metal: 0.55 }, chestPush: { carrier: 0.038, flak: 0.026, float: 0.032 }, anchors: { crownBack: { p: [0, 1.792, 0.1009], n: [0, 0.708, 0.707] } } },
  // the flight-deck cranial: its '_tint' part (cloth and plates) is dyed the wearer's jersey colour (human.js itemTint). Every
  // deck crew member wears it and crowds are baked once, so start-up waits for it (standard).
  cranial: { file: 'cranial_helmet', kind: 'helmet', standard: true, glass: { color: 0x2a3034, opacity: 0.5, env: 3.0, coat: 1 }, anchors: { crownBack: { p: [0.0564, 1.7937, 0.0672], n: [0.487, 0.703, 0.518] } } },
  tacops: { file: 'tacops_helmet', kind: 'helmet', nations: ['extro'], opt: { drop: ['gasmask'] }, anchors: { crownBack: { p: [0, 1.8191, 0.0508], n: [0, 0.929, 0.370] } } },
  // Arctic Ops: helmet, knitted balaclava and snow goggles. The knit is weighted head -> neck -> chest like the skin under it.
  // opt.props: the '_opt' part (the goggles) is left off while the figure holds one of these props (binoculars to the eyes),
  // with the lens too (opt.glass). glass.grad: the lens's mirror coating fades from the first colour at its top to the second
  // at its bottom (the lens's UV v runs 0 at the bottom to 1 at the top).
  // Bridge Officer's peaked cap (helmet key 'peaked', the shop's 'officer'): white crown, black band, patent peak, gold
  // embroidery. Worn only by players and the few dressed marines (bridge crews wear the code-built 'cap'), so it loads in
  // the background like the other Hangar items. The Extro colourway changes only the badge's backing cloth.
  peaked: { file: 'officer_cap', kind: 'helmet', nations: ['extro'], anchors: { crownBack: { p: [0.0551, 1.8171, 0.102], n: [0.381, 0.482, 0.789] } } },
  arctic: { file: 'arctic_helmet', kind: 'helmet', nations: ['extro'], opt: { props: ['binoculars'], glass: true }, glass: { color: 0xffffff, opacity: 0.9, env: 4.0, coat: 1, metal: 0.7, grad: [0xe0892a, 0x2f62b0] }, anchors: { crownBack: { p: [0.0389, 1.806, 0.0676], n: [0.311, 0.788, 0.532] } } },
  // Uniforms: key 'uniform.<UNIFORMS key>' (humankit.js). A uniform replaces the body's shirt and trousers (human.js leaves
  // them out, and the code-built collar, pockets and cuffs); its faces with the material '<file>_camo' are cloth whose baked
  // colour is only shading (folds, seams, stitching, grime; 0.8 = unchanged) and is multiplied by the nation's camouflage
  // (humankit's digital camouflage tile, the scale of Beta 0.6.11) through the second UV map (TEXCOORD_1, in tiles of
  // 0.55 m), with a fine weave in the normal. Flags: gloves (the file has gloves: the hands are left out), boots (the file
  // has boots: no code-built boots), belt (the file has the belt: no code-built belt or buckle).
  'uniform.fatigues': { file: 'fatigues', kind: 'uniform', standard: true, nations: ['extro'], gloves: true, boots: true, belt: true },
  // armour: the file has its own body armour (no code-built vest or plates); zf / zb: how far in front of and behind the
  // body's axis the chest accessories (radio, grenades, binoculars...) and the back ones (packs, tanks) sit on it.
  // the Elite Diver's drysuit: no camouflage cloth (every face is in its baked colours). Its '_opt' part, the fins carried
  // on the back with their chest strap, is left off while a back accessory is worn (opt.drop), as tanks or a pack take that place.
  'uniform.drysuit': { file: 'drysuit', kind: 'uniform', nations: ['extro'], gloves: true, boots: true, belt: true, opt: { drop: ['tacpack', 'parachute', 'oxygen', 'dualoxygen'] } },
  'uniform.heavy': { file: 'heavy_suit', kind: 'uniform', nations: ['extro'], gloves: true, boots: true, belt: true, armour: { zf: 0.18, zb: 0.146 } },
  // Accessories ('acc.<ACCESSORIES key>', kind 'acc'): fetched the first time a figure wears one (never at start-up);
  // human.js draws the code-built stand-in until the file is in. Modelled where it sits over the Fleet fatigues; `out`
  // is how far (m) it moves away from the body over the other Blender-built uniforms (a weight belt, hip armour);
  // over a code-built uniform it follows the cloth's thickness (human.js addAcc). side: -1 worn on the left, 1 on the right.
  'acc.flaregun': { file: 'acc_flaregun', kind: 'acc', nations: ['extro'], side: -1, out: { drysuit: 0.03, heavy: 0.016 } },
  // wrap: the item's '_opt' part is straps round a limb: scaled [x, z] about the limb's axis `c` ([x, z]) per uniform
  // (`code`: over any code-built uniform, whose legs are thinner than the fatigues' boots); outCode: the same for `out`.
  'acc.diveknife': { file: 'acc_diveknife', kind: 'acc', side: -1, out: { heavy: 0.02 }, outCode: -0.006, wrap: { c: [-0.1, 0.017], heavy: [1.36, 1.24], code: [0.92, 0.94] } },
  // chest: an item on the front of the chest, modelled on the plate carrier the fatigues wear (its front `ref` metres in
  // front of the body's axis where the item sits); over another Blender-built uniform it moves to that uniform's own
  // number, over a code-built one to the cloth or the vest (human.js addAcc). The move fades out between the heights
  // y0 and y1, so a strap that goes on round the neck stays on the neck.
  // the drop-leg holster on the right thigh: its '_opt' part is the two thigh straps (wrap), the rest moves out (out)
  'acc.sidearm': { file: 'acc_sidearm', kind: 'acc', nations: ['extro'], side: 1, out: { drysuit: 0.004, heavy: 0.005 }, outCode: -0.006, wrap: { c: [0.1, -0.03], drysuit: [1.0, 1.04], heavy: [1.04, 1.1], code: [0.94, 0.95] } },
  // inst: the file is ONE pouch (at x = 0, its back on z = 0), drawn once per placement [x, z, yaw]: `vest` on the sides
  // of a vest or armour, `plain` ([x, yaw]) across the chest of a uniform without one, or a Blender-built uniform's own
  // list; optPlain: its '_opt' part (a chest band behind the pouch) is drawn only where there is no vest
  'acc.magpouches': { file: 'acc_magpouches', kind: 'acc', nations: ['extro'], inst: { vest: [[-0.159, -0.08, 0.9], [0.159, -0.08, -0.9]], plain: [[-0.09, 0.3], [0, 0], [0.09, -0.3]], drysuit: [[-0.09, -0.136, 0.3], [0, -0.148, 0], [0.09, -0.136, -0.3]], optPlain: true } },
  // (chest.x: the item sits this far off the middle of the chest, where a code-built torso has curved back; with y0 and
  // y1 above the item all of it moves together)
  'acc.radio': { file: 'acc_radio', kind: 'acc', nations: ['extro'], chest: { ref: 0.172, drysuit: 0.143, heavy: 0.167, x: 0.1, dPlain: -0.016, y0: 1.7, y1: 1.8 } }, // (dPlain: it stood 16 to 24 mm off plain cloth: the combination check)
  'acc.grenades': { file: 'acc_grenades', kind: 'acc', nations: ['extro'], inst: { vest: [[-0.159, -0.08, 0.9], [0.159, -0.08, -0.9]], plain: [[-0.11, 0.4], [0.11, -0.4]], dz: 0.02, drysuit: [[-0.11, -0.124, 0.4], [0.11, -0.124, -0.4]], optPlain: true } }, // (dz: the `plain` places moved this far back: they stood 25 mm off the cloth)
  // chest.back: a pack: what is behind the body was modelled for a back `back` metres behind the axis (`backs`: where each
  // Blender-built uniform's back really is, the plate carrier's included)
  // and moves with each uniform's back, fading out between by0 and by1; the straps' ends on the chest move with the chest
  'acc.tacpack': { file: 'acc_tacpack', kind: 'acc', nations: ['extro'], chest: { ref: 0.168, drysuit: 0.148, heavy: 0.166, x: 0.105, y0: 1.4, y1: 1.53, back: 0.178, backs: { fatigues: 0.154, drysuit: 0.117, heavy: 0.177 }, by0: 1.475, by1: 1.54 } },
  // (a wrap entry's third number moves the strap toward the middle (negative) after scaling, its fourth forward (negative): the code-built legs'
  // axes are nearer the middle than the fatigues'; a code-built uniform may have its own entry, else `code`)
  // the parachute's worn pack, placed as the Tac-Pack is; its '_opt' part is the two leg straps (wrap, `both`: one
  // round each thigh, scaled about that thigh's own axis and not moved with the chest)
  'acc.parachute': { file: 'acc_parachute', kind: 'acc', nations: ['extro'], chest: { ref: 0.168, drysuit: 0.148, heavy: 0.166, x: 0.105, y0: 1.4, y1: 1.53, back: 0.178, backs: { fatigues: 0.154, drysuit: 0.117, heavy: 0.177 }, by0: 1.475, by1: 1.54 }, wrap: { both: true, c: [0.112, -0.028], drysuit: [1.0, 1.04], heavy: [1.04, 1.06, 0, -0.006], code: [1.15, 1.02, -0.018], arctic: [1.55, 1.16, -0.018] } },
  // the breathing sets: backplate, cylinders and harness, placed as the pack is
  'acc.oxygen': { file: 'acc_oxygen', kind: 'acc', nations: ['extro'], chest: { ref: 0.168, drysuit: 0.148, heavy: 0.166, x: 0.105, y0: 1.4, y1: 1.53, back: 0.178, backs: { fatigues: 0.154, drysuit: 0.117, heavy: 0.177 }, by0: 1.475, by1: 1.54 } },
  'acc.dualoxygen': { file: 'acc_dualoxygen', kind: 'acc', nations: ['extro'], chest: { ref: 0.168, drysuit: 0.148, heavy: 0.166, x: 0.105, y0: 1.4, y1: 1.53, back: 0.178, backs: { fatigues: 0.154, drysuit: 0.117, heavy: 0.177 }, by0: 1.475, by1: 1.54 } },
  // both knee pads in one file, each on its lower leg; not moved per uniform
  'acc.kneepads': { file: 'acc_kneepads', kind: 'acc', nations: ['extro'] },
  // both shoulder guards in one file, each on its upper arm; spread: `out` moves each side away from the middle
  // (the Heavy suit has its own shoulder guards: human.js draws none over it). The Pad Set is these two files (ACC_SETS).
  'acc.shoulderpads': { file: 'acc_shoulderpads', kind: 'acc', nations: ['extro'], spread: true, out: { drysuit: 0.008 } },
  // the respirator: shaped round the game's heads, added as it is (human.js leaves it off under the helmets that cover the face)
  'acc.gasmask': { file: 'acc_gasmask', kind: 'acc' },
  // on the top of the chest (the plate carrier's upper edge): dArm / dPlain correct the code-built chest fronts, which
  // are worked out for the middle of the chest, to this height (over a vest, over plain cloth)
  'acc.dogtags': { file: 'acc_dogtags', kind: 'acc', chest: { ref: 0.151, drysuit: 0.119, heavy: 0.152, dArm: -0.032, dPlain: -0.045, y0: 1.445, y1: 1.5 } },
  // glow: the item's own colours light it (the light sticks; the rest of it is near black). optAnchor: its '_opt' part
  // (the strobe, modelled standing on the origin) goes on that anchor of the helmet worn (human.js addAcc)
  // blink: the strobe's lens flashes (its brightness lit). chest.dCode: a code-built uniform's own step forward (the
  // Tac-Ops vest carries gear high on the chest: 3 cm brings the sticks clear of it, measured with accshots fit())
  'acc.chemlights': { file: 'acc_chemlights', kind: 'acc', glow: 0.3, blink: 4, optAnchor: 'crownBack', chest: { ref: 0.151, drysuit: 0.119, heavy: 0.152, x: 0.05, dArm: -0.032, dPlain: -0.045, dCode: { tacops: 0.03 }, y0: 1.6, y1: 1.7 } },
  'acc.binoculars': { file: 'acc_binoculars', kind: 'acc', nations: ['extro'], chest: { ref: 0.202, drysuit: 0.15, heavy: 0.17, y0: 1.41, y1: 1.52 } },
};
// An accessory that is drawn with other accessories' files (it has none of its own): human.js fetches and draws these.
export const ACC_SETS = { padset: ['kneepads', 'shoulderpads'] };
export const accFiles = (acc) => acc.flatMap((k) => ACC_SETS[k] || [k]);
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'uarmR', 'larmR', 'handR', 'finR', 'fin2R', 'thumbR', 'uarmL', 'larmL', 'handL', 'finL', 'fin2L', 'thumbL', 'ulegR', 'llegR', 'footR', 'ulegL', 'llegL', 'footL'];
const BI = Object.fromEntries(BONES.map((n, i) => [n, i]));
const ROOT = new URL('../../../', import.meta.url).href;

const items = new Map(), mats = new Map(), listeners = new Set();
let loader = null, started = false;

export const gear = {
  get(key) { return items.get(key) || null; },
  has(key) { return items.has(key); },
  onLoad(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  // part 'tint': the item's own material dyed `color` (made once per colour)
  material(key, part, nation = '', color = 0xffffff) {
    if (part === 'tint') {
      const id = key + ':tint:' + nation + ':' + color; let m = mats.get(id);
      if (!m) { const b = this.material(key, 'shell', nation); if (!b) return null; m = b.clone(); m.name = b.name + '_tint'; m.color.setHex(color); mats.set(id, m); }
      return m;
    }
    return mats.get(key + ':' + part + ':' + nation) || mats.get(key + ':' + part + ':') || null; // part: 'shell', 'glass', 'camo' (uniforms)
  },
  load(key) { return items.has(key) || !GEAR_ITEMS[key] ? Promise.resolve(items.get(key) || null) : loadItem(key); }, // (again after a failure, or ahead of its turn)
  get tier() { return assetTier(); },
};

function getLoader() {
  if (loader) return loader;
  // (a browser without WebAssembly, an iPhone in Lockdown Mode for one, takes the plain JavaScript decoder beside it)
  const draco = new DRACOLoader(); draco.setDecoderPath(ROOT + 'vendor/three/addons/libs/draco/gltf/'); draco.setDecoderConfig({ type: typeof WebAssembly === 'object' ? 'wasm' : 'js' });
  if (device.mobile) draco.setWorkerLimit(2);
  loader = new GLTFLoader(); loader.setDRACOLoader(draco); return loader;
}

// returns a promise that settles when the standard items (GEAR_ITEMS[key].standard: worn by everyone) are in or failed
let standard = Promise.resolve();
export function loadGear() {
  if (started) return standard; started = true;
  const wait = [], later = [];
  loading.parts.delete('reserve:gear'); // (js/boot.js held their place on the loading bar)
  for (const key in GEAR_ITEMS) { if (GEAR_ITEMS[key].kind === 'acc') continue; if (GEAR_ITEMS[key].standard) wait.push(loadItem(key, true)); else if (assetTier()) later.push(key); else loadItem(key); }
  standard = Promise.all(wait);
  // the small-files tier: everything else arrives behind the game, one file at a time, so it never competes with start-up
  if (later.length) standard.then(async () => { await new Promise((r) => setTimeout(r, 3000)); for (const key of later) { if (!items.has(key)) await loadItem(key); } });
  return standard;
}

const pending = new Map();
function loadItem(key, counted = false) { // (asked for again while it is on its way: the same load)
  let p = pending.get(key); if (!p) { p = fetchItem(key, counted); pending.set(key, p); p.then(() => pending.delete(key)); }
  return p;
}
async function fetchItem(key, counted) {
  const def = GEAR_ITEMS[key];
  try {
    const tier = assetTier(), base = ROOT + 'assets/cosmetics/' + (tier ? tier + '/' : '') + def.file, tl = new THREE.TextureLoader();
    // a standard item is part of start-up: its bytes are counted on the loading bar
    if (counted) loading.track(base, 0, tier ? 200000 : 500000);
    const prog = counted ? (e) => loading.track(base, e.loaded, e.lengthComputable ? e.total : 0) : undefined, fin = () => { if (counted) { const q = loading.parts.get(base); loading.track(base, q.total || 1, q.total || 1); } };
    const [gltf, ...extra] = await Promise.all([getLoader().loadAsync(base + '.glb', prog).finally(fin), ...(def.nations || []).map((n) => tl.loadAsync(base + '_' + n + '.webp').catch((e) => { console.warn('Colourway ' + n + ' of ' + key + ' did not load.', e); return null; }))]);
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
    const mn = o.material.name || '', lod = +m[1], glass = /glass/i.test(mn), extra = glass ? '' : (/_(opt|visor|tint|camo)$/.exec(mn) || [])[1] || '', g = o.geometry;
    if (glass) glassMat = glassMat || o.material; else if (!extra) shellMat = shellMat || o.material;
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, uv1 = g.attributes.uv1, n = pos.count;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), si = new Uint8Array(n * 2), sw = new Float32Array(n), CU = uv1 ? new Float32Array(n * 2) : null;
    nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z;
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N[i * 3] = v.x; N[i * 3 + 1] = v.y; N[i * 3 + 2] = v.z;
      if (uv) { U[i * 2] = uv.getX(i); U[i * 2 + 1] = uv.getY(i); }
      if (CU) { CU[i * 2] = uv1.getX(i); CU[i * 2 + 1] = uv1.getY(i); }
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
    L[glass ? 'glass' : extra || 'shell'] = { n, pos: P, nrm: N, uv: U, cu: CU, si, sw, idx, col: null };
  });
  // a level the file does not hold takes the next coarser one (the small files have no near level), else the finer one
  for (let i = lods.length - 2; i >= 0; i--) if (!lods[i]) lods[i] = lods[i + 1];
  for (let i = 1; i < lods.length; i++) if (!lods[i]) lods[i] = lods[i - 1];
  makeMaterials(key, def, shellMat, glassMat, nat);
  if (!shellMat) console.warn('Cosmetic item ' + key + ' has no base material.');
  // vertex colours for baked crowd figures: the base colour (times the baked occlusion) under each vertex, per colourway;
  // a uniform's camouflage cloth also takes the nation's camouflage under the vertex (its baked colour is shading only)
  const occl = sampler(shellMat && shellMat.aoMap, true), maps = { '': shellMat && shellMat.map, ...nat }, samplers = {}, camo = {};
  for (const k in maps) { samplers[k] = sampler(maps[k]); if (def.kind === 'uniform') { const T = kit.tex().camo, t = T[k] || T.aethia; camo[k] = sampler(t, false, 64); } }
  for (const L of lods) {
    for (const part of ['shell', 'opt', 'visor', 'tint', 'camo']) {
      const S = L[part]; if (!S || S.col) continue; S.col = {};
      for (const k in samplers) {
        const sample = samplers[k], c = (S.col[k] = new Float32Array(S.n * 3)), cs = part === 'camo' && S.cu ? camo[k] : null;
        for (let i = 0; i < S.n; i++) {
          const q = sample(S.uv[i * 2], S.uv[i * 2 + 1]), a = occl(S.uv[i * 2], S.uv[i * 2 + 1]);
          if (cs) { const m = cs(S.cu[i * 2], S.cu[i * 2 + 1]); q[0] *= m[0] * 1.25; q[1] *= m[1] * 1.25; q[2] *= m[2] * 1.25; }
          c[i * 3] = q[0] * a[0]; c[i * 3 + 1] = q[1] * a[0]; c[i * 3 + 2] = q[2] * a[0];
        }
      }
    }
    if (L.glass && !L.glass.col) { const c = new Float32Array(L.glass.n * 3).fill(0.02); L.glass.col = { '': c }; }
  }
  // the GPU copies of the file are not used: figures take the arrays above
  scene.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  return { key, kind: def.kind, def, lods };
}

// reads a texture's image once into a small canvas; returns (u, v) -> [r, g, b] linear (or raw for data maps)
function sampler(tex, raw = false, size = 256) {
  const img = tex && tex.image;
  if (!img) return () => [raw ? 1 : 0.5, 0.5, 0.5];
  const W = size, H = size, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data; c.width = c.height = 0; // (the pixels are kept, the canvas is handed back)
  const lin = (b) => (raw ? b / 255 : Math.pow(b / 255, 2.2));
  return (u, v) => { const px = Math.min(W - 1, Math.max(0, Math.floor((u - Math.floor(u)) * W))), py = Math.min(H - 1, Math.max(0, Math.floor((v - Math.floor(v)) * H))), o = (py * W + px) * 4; return [lin(d[o]), lin(d[o + 1]), lin(d[o + 2])]; };
}

/** The strobe's flash: the brightness of its lamp now (0 between flashes). `hold` (a test) fixes it. */
export const STROBE = { value: 0, hold: null };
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
      if (def.glow) { m.emissiveMap = map; m.emissive.setScalar(def.glow); }
      if (def.blink) { // the strobe (its lens: the vertices human.js addAcc marks with tint 1): its lamp flashes once a second, dark between.
        // ONE number for every marine (STROBE), set as the material is about to draw: no timer of its own, no work per marine
        m.onBeforeCompile = (sh) => {
          sh.uniforms.uStrobe = STROBE;
          sh.vertexShader = 'attribute float tint;\nvarying float vStrobe;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrobe = tint;');
          sh.fragmentShader = 'uniform float uStrobe;\nvarying float vStrobe;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.86, 0.95, 1.0) * uStrobe, smoothstep(0.3, 0.9, vStrobe));');
        };
        m.onBeforeRender = () => { STROBE.value = STROBE.hold != null ? STROBE.hold : performance.now() % 1000 < 110 ? def.blink : 0; };
      }
    }
    mats.set(key + ':shell:' + nation, m);
    if (def.kind === 'uniform') mats.set(key + ':camo:' + nation, camoMaterial(m, nation || 'aethia'));
  };
  make(src && src.map, '');
  for (const n in nat) {
    const t = nat[n], b = src && src.map; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace;
    if (b) { t.wrapS = b.wrapS; t.wrapT = b.wrapT; t.minFilter = b.minFilter; t.magFilter = b.magFilter; t.anisotropy = b.anisotropy; t.channel = b.channel; }
    t.needsUpdate = true; make(t, n);
  }
  const G = def.glass || {};
  const gm = new THREE.MeshPhysicalMaterial({ name: 'hk_visor_item_' + key, color: G.color ?? 0x1a2629, roughness: 0.03, metalness: G.metal ?? 0.0, transparent: true, opacity: G.opacity ?? 0.35, depthWrite: false, envMapIntensity: G.env ?? 2.4, specularIntensity: 1, ior: 1.5, clearcoat: G.coat ?? 0, clearcoatRoughness: 0.02 });
  if (G.grad) { gm.map = gradTexture(G.grad); gm.color.setHex(0xffffff); } // a mirror coating that changes colour down the lens
  if (G.scratch) { // fine scratches and wipe marks: rougher (blurred reflections) and a little more opaque along each one
    const s = scratchTextures(G.opacity ?? 0.35); gm.roughnessMap = s.rough; gm.alphaMap = s.alpha; gm.roughness = 1; gm.opacity = 1;
  }
  if (G.clear || G.thick) { // reflections are added in full instead of being scaled by the opacity (the scene is drawn linear: see renderer.js)
    const graze = G.thick ? '0.97' : '0.62', pw = G.thick ? '2.5' : '3.0';
    gm.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = totalDiffuse + ( totalSpecular + totalEmissiveRadiance ) / max( diffuseColor.a, 0.04 );')
        .replace('( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;', '( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat / max( diffuseColor.a, 0.04 );')
        // and like real polycarbonate it turns milky toward grazing angles, so the curve of the shield shows
        .replace('#include <opaque_fragment>', 'diffuseColor.a = mix( diffuseColor.a, ' + graze + ', pow( 1.0 - saturate( abs( dot( normalize( vViewPosition ), normal ) ) ), ' + pw + ' ) );\n#include <opaque_fragment>'); // (thick glass: nearly a mirror there)
    };
    gm.customProgramCacheKey = () => (G.thick ? 'hk_thick_glass' : 'hk_clear_glass');
  }
  mats.set(key + ':glass:', gm);
  if (glassSrc && glassSrc.dispose) glassSrc.dispose();
}

// A uniform's camouflage cloth: the item's baked maps (shading in the base colour, 0.8 = unchanged; seams, stitching and
// folds in the normal map) times the nation's digital camouflage tile read through the vertex attribute `cuv` (the file's
// second UV map, in tiles of 0.55 m), plus a fine weave added to the normal (the tile repeated 3 times: a thread about
// 0.7 mm). The figure geometry carries `cuv` for every vertex (human.js finish()).
function camoMaterial(base, nation) {
  const m = base.clone(), T = kit.tex(); m.name = base.name + '_camo';
  const camo = T.camo[nation] || T.camo.aethia, weave = T.weaveN;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.camoMap = { value: camo }; sh.uniforms.weaveMap = { value: weave };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cuv;\nvarying vec2 vCuv;').replace('#include <uv_vertex>', '#include <uv_vertex>\n\tvCuv = cuv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D camoMap;\nuniform sampler2D weaveMap;\nvarying vec2 vCuv;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n\tdiffuseColor.rgb *= texture2D( camoMap, vCuv ).rgb * 1.25;')
      .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale;\n\tmapN.xy += ( texture2D( weaveMap, vCuv * 3.0 ).xy * 2.0 - 1.0 ) * 0.45;');
  };
  m.customProgramCacheKey = () => 'hk_uniform_camo';
  return m;
}

// A 4 x 64 px vertical gradient (top colour at v = 1, bottom colour at v = 0), eased so the middle blends softly.
function gradTexture([top, bottom]) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 64), hex = (v) => '#' + v.toString(16).padStart(6, '0');
  g.addColorStop(0, hex(top)); g.addColorStop(0.3, hex(top)); g.addColorStop(0.75, hex(bottom)); g.addColorStop(1, hex(bottom));
  x.fillStyle = g; x.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

// Two 512 px tiles (one per 0.25 m of glass) for scratched polycarbonate, drawn once: roughness (base 0.05, scratches up to
// about 0.5) and opacity (base = the item's opacity, scratches a little more opaque, so they catch the light).
const SCR = new Map();
function scratchTextures(base) {
  if (SCR.has(base)) return SCR.get(base);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const make = (lo, hi) => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), g = (v) => { const k = Math.round(Math.min(1, v) * 255); return `rgb(${k},${k},${k})`; };
    x.fillStyle = g(lo); x.fillRect(0, 0, 512, 512); seed = 7; x.lineCap = 'round';
    for (let i = 0; i < 150; i++) { // short fine scratches, mostly along the wiping direction
      const px = rnd() * 512, py = rnd() * 512, a = (rnd() - 0.5) * 0.7 + (rnd() < 0.25 ? Math.PI / 2 : 0), l = 5 + rnd() * 34, w = 0.5 + rnd() * 0.5, k = 0.2 + rnd() * 0.5;
      x.strokeStyle = g(lo + (hi - lo) * k); x.lineWidth = w;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); }
    }
    for (let i = 0; i < 10; i++) { // a few long curved ones (cleaning arcs)
      const px = rnd() * 512, py = rnd() * 512, r = 60 + rnd() * 220, a0 = rnd() * 6.28, da = 0.3 + rnd() * 0.6, k = 0.15 + rnd() * 0.35;
      x.strokeStyle = g(lo + (hi - lo) * k); x.lineWidth = 0.5 + rnd() * 0.5;
      for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { x.beginPath(); x.arc(px + ox, py + oy, r, a0, a0 + da); x.stroke(); }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
  };
  const r = { rough: make(0.05, 0.5), alpha: make(base, Math.min(1, base * 2.2)) }; SCR.set(base, r); return r;
}
