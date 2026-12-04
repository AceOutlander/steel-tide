// The first-person arms' model: sleeve, cuff and glove as one skinned mesh an arm, from assets/people/fparms.glb (made by
// tools/people/fparms.py; the file holds the right arm, the left is its mirror image).
//
// It is worn by a pair of first-person arms from js/units/v2/human.js (buildSoldier with parts: 'arms'): that figure's own
// shoulder, elbow and wrist bones go on being posed exactly as before (holdRifle, poseArms, reachArm), and this model hangs
// on them. Its other bones are added under them here and driven here:
//   elbow<R|L>          a helper at the elbow, turned by half the forearm's bend, so the joint keeps its volume when bent
//                       (three.js has no dual-quaternion skinning: the helper does that job)
//   tw1, tw2            forearm twist: the forearm's roll (WRIST.twist in handposes.js: half, and all of it at the cuff, so
//                       the cuff turns with the hand; armIK in human.js leaves the forearm bone itself on its hinge: rig.tw)
//   palm                the little-finger side of the palm (the cup)
//   idx, mid, rng, pnk 1..3 and th1..3   the fingers and the thumb: named poses from js/sim/v2/handposes.js, eased between
//
//   fparms.need()                    fetch the file (once)
//   fparms.dress(arms)               put the model on these arms (false until the file is in; the code-built arms show meanwhile)
//   fparms.set(arms, s, name)        this frame's hand pose for side s (1 right, -1 left)
//   fparms.mix(arms, s, name, t, part)   blend a pose in by t (part: 'index', 'fingers', 'thumb', or all)
//   fparms.apply(arms, dt)           ease the fingers toward what was set, and turn the helper and twist bones
// The sleeve wears the uniform's cloth (the nation's camouflage tile or the uniform's dyed colour) and the glove the
// uniform's glove colour (js/units/v2/humankit.js), both multiplied by the file's vertex colours.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { kit } from './humankit.js';
import { assetTier } from '../../gfx/perf.js';
import { HAND_N, PARTS, FINGERS, handPose, WRIST } from '../../sim/v2/handposes.js';

const ROOT = new URL('../../../', import.meta.url).href, ARM_R = 5, ARM_L = 11, GLOVE = 0x2c2f31;
let state = 0, FILE = null, TEX = null; const MATS = new Map(), ID = new THREE.Quaternion();
function parse(gltf) {
  const meshes = []; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isSkinnedMesh) meshes.push(o); });
  if (!meshes.length) throw new Error('no skinned mesh in fparms.glb');
  const bones = meshes[0].skeleton.bones, names = bones.map((b) => b.name);
  const flip = (g) => {
    const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, ix = m.index.array;
    for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); if (n) n.setX(i, -n.getX(i)); }
    for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; }
    return m;
  };
  return { names, pos: bones.map((b) => b.getWorldPosition(new THREE.Vector3())), parent: bones.map((b) => names.indexOf(b.parent ? b.parent.name : '')),
    parts: meshes.map((m) => ({ glove: /glove/.test(m.material.name), R: m.geometry, L: flip(m.geometry), tris: m.geometry.index.count / 3 })) };
}
function materials(S) {
  const U = S.U, key = S.nation + '|' + S.ukey + '|' + (S.jersey || ''); let m = MATS.get(key); if (m) return m;
  const sleeve = kit.cloth(S.nation, U.cloth).clone(); sleeve.name = 'fparm_sleeve'; sleeve.color.setHex(U.cloth === 'camo' ? 0xffffff : U.top);
  const glove = kit.gear().clone(); glove.name = 'fparm_glove'; glove.color.setHex(U.glove ?? GLOVE); glove.roughness = 0.78;
  // the detail maps (tools/people/fparms.py bake_maps), read through the model's second UV set: folds, seams, stitching, pad edges
  if (TEX) for (const x of [sleeve, glove]) { if (TEX.n) { x.normalMap = TEX.n; x.normalScale = new THREE.Vector2(1, 1); } if (TEX.orm) { x.aoMap = TEX.orm; x.roughnessMap = TEX.orm; x.roughness = 1; } }
  m = { sleeve, glove }; MATS.set(key, m); return m;
}

export const fparms = {
  get ready() { return state === 2; }, get file() { return FILE; }, version: 0, warm: null,
  need() {
    if (state) return; state = 1;
    const draco = new DRACOLoader(); draco.setDecoderPath(ROOT + 'vendor/three/addons/libs/draco/gltf/'); draco.setDecoderConfig({ type: typeof WebAssembly === 'object' ? 'wasm' : 'js' });
    const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
    const base = ROOT + 'assets/people/' + (assetTier() ? assetTier() + '/' : ''), tl = new THREE.TextureLoader(), map = (f) => tl.loadAsync(base + f).then((t) => { t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.channel = 1; t.needsUpdate = true; return t; }).catch(() => null);
    Promise.all([loader.loadAsync(base + 'fparms.glb'), map('fparms_n.webp'), map('fparms_orm.webp')]).then(([g, n, orm]) => { TEX = { n, orm }; FILE = parse(g); state = 2; this.version++; }).catch((e) => { state = -1; console.warn('The first-person arm model did not load: the code-built arms stay.', e); }).finally(() => draco.dispose());
  },
  dress(root) {
    const rig = root && root.userData.rig2; if (!rig) return false;
    if (root.userData.fp) return true;
    if (state !== 2) { this.need(); return false; }
    const F = FILE, M = materials(rig.S), fp = { sides: {}, meshes: [] };
    for (const s of [1, -1]) {
      const ab = s > 0 ? ARM_R : ARM_L, own = { uarmR: rig.bones[ab], larmR: rig.bones[ab + 1], handR: rig.bones[ab + 2] }, bones = [], inv = [], B = {};
      F.names.forEach((nm, i) => { const b = own[nm] || new THREE.Bone(); if (!own[nm]) b.name = 'fp_' + nm.slice(0, -1) + (s > 0 ? 'R' : 'L'); bones.push(b); B[nm.slice(0, -1)] = b; inv.push(new THREE.Matrix4().makeTranslation(-s * F.pos[i].x, -F.pos[i].y, -F.pos[i].z)); });
      F.names.forEach((nm, i) => { if (own[nm]) return; const p = F.parent[i], a = F.pos[i], q = F.pos[p]; bones[i].position.set(s * (a.x - q.x), a.y - q.y, a.z - q.z); bones[p].add(bones[i]); });
      const skeleton = new THREE.Skeleton(bones, inv);
      for (const part of F.parts) {
        const m = new THREE.SkinnedMesh(s > 0 ? part.R : part.L, part.glove ? M.glove : M.sleeve); m.name = 'fparm_' + (part.glove ? 'glove' : 'sleeve') + (s > 0 ? 'R' : 'L');
        m.bind(skeleton, new THREE.Matrix4()); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; root.add(m); fp.meshes.push(m);
      }
      fp.sides[s] = { B, cur: new Float32Array(HAND_N), tgt: Float32Array.from(handPose('relaxed')), first: true };
    }
    if (this.warm) { this.warm(M.sleeve); this.warm(M.glove); }
    root.userData.fp = fp; rig.tw = true; return true;   // (rig.tw: armIK in human.js leaves the roll to the twist bones below)
  },
  set(root, s, name) { const fp = root.userData.fp; if (fp) fp.sides[s].tgt.set(handPose(name)); },
  mix(root, s, name, t, part = 'all') {
    const fp = root.userData.fp; if (!fp || !(t > 0)) return; const a = fp.sides[s].tgt, b = handPose(name), R = PARTS[part] || PARTS.all; if (t > 1) t = 1;
    for (let r = 0; r < R.length; r += 2) for (let i = R[r]; i < R[r + 1]; i++) a[i] += (b[i] - a[i]) * t;
  },
  apply(root, dt) {
    const fp = root.userData.fp, rig = root.userData.rig2; if (!fp) return;
    for (const m of rig.meshes) m.visible = false;   // (the code-built arms and the uniform file's own sleeves are not drawn under these)
    for (const s of [1, -1]) {
      const H = fp.sides[s], B = H.B, c = H.cur, k = H.first || !(dt > 0) ? 1 : 1 - Math.exp(-18 * dt); H.first = false;
      for (let i = 0; i < HAND_N; i++) c[i] += (H.tgt[i] - c[i]) * k;
      FINGERS.forEach((f, i) => { const o = i * 4; B[f + '1'].rotation.set(c[o + 3], 0, -s * c[o]); B[f + '2'].rotation.set(0, 0, -s * c[o + 1]); B[f + '3'].rotation.set(0, 0, -s * c[o + 2]); });
      for (let i = 0; i < 3; i++) B['th' + (i + 1)].rotation.set(c[16 + i * 3], s * c[17 + i * 3], s * c[18 + i * 3]);
      B.palm.rotation.set(0, -s * c[25], 0);
      const q = B.hand.quaternion; let tw = 2 * Math.atan2(q.y, q.w); if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI;
      B.tw1.rotation.set(0, tw * WRIST.twist[0], 0); B.tw2.rotation.set(0, tw * WRIST.twist[1], 0);
      B.elbow.quaternion.copy(ID).slerp(B.larm.quaternion, 0.5);
    }
  },
};
