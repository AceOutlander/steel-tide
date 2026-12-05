// Trees and rocks on the islands (item 10 run A): code-built low-poly palms (on the beaches), pines and broadleaf trees
// (inland), clustered into forests with clearings by a slow noise field, and boulders along the cliffs, in the shallows
// under them and on steep ground. Where they stand is made from each island's seed (js/world/islands.js), so the trunks
// people walk round are in the same place for every player; how many are drawn in full is the preset's (QUALITY treeNear,
// treeFar), never where they are.
//
// Drawing: one instanced mesh per tree kind for the near trees (full model, casts shadows) and one for the far trees (a
// few triangles); update() hands each tree to one or the other by its distance from the camera whenever the camera has
// moved a little, and leaves out trees past treeFar.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/util.js';
import { MAT } from '../gfx/materials.js';
import { gfx } from '../gfx/renderer.js';
import { fbm, heightAt } from './islands.js';

// placeholder: invented values, tuned by eye on the test PC. spacing: the grid trees are picked from (m); forest: the
// noise level where forest starts and is full; palms: their height band (m above the sea) and chance; rocks: boulders a
// metre of island radius, their size range (m); move: how far the camera moves before the trees are handed out again.
export const TREES = {
  placeholder: true,
  spacing: 11, forest: [0.0, 0.3], forestChance: 0.62, lone: 0.025, palmBand: [0.8, 5.5], palmChance: 0.34, maxSlope: 0.5,
  rocks: 0.45, rockSize: [1.2, 6], rockFar: 3500, move: 25,
};

const sq = (v) => v * v;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function paint(g, rgb) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function prep(g) { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); return g; }
const merge = (list) => { const g = mergeGeometries(list.map(prep), false); g.computeVertexNormals(); return g; };

// ---- the models (y up, base at 0, about 9-11 m tall) ----------------------------------------------------------------------
function palm(lod) {
  const H = 9, lean = 1.9, parts = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.27, 1, lod ? 3 : 6, lod ? 1 : 6, true); const p = trunk.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = p.getY(i) + 0.5; p.setXYZ(i, p.getX(i) + lean * t * t, t * H, p.getZ(i)); }
  parts.push(paint(trunk, [0.4, 0.33, 0.24]));
  const fronds = lod ? 4 : 8;
  for (let k = 0; k < fronds; k++) {
    const f = new THREE.PlaneGeometry(lod ? 1.6 : 1.1, 4.4, 1, lod ? 1 : 4); const q = f.attributes.position;
    for (let i = 0; i < q.count; i++) { const s = (q.getY(i) + 2.2) / 4.4, w = q.getX(i) * (1 - 0.75 * s); q.setXYZ(i, w, -s * s * 2.1 + 0.4 * s - Math.abs(w) * 0.25, s * 4.2); }
    f.rotateY((k / fronds) * Math.PI * 2 + (k % 2) * 0.3); f.translate(lean, H, 0);
    parts.push(paint(f, k % 2 ? [0.2, 0.38, 0.11] : [0.16, 0.33, 0.09]));
  }
  return merge(parts);
}
function pine(lod) {
  if (lod) return merge([paint(new THREE.ConeGeometry(2.3, 9.5, 5, 1, true).translate(0, 5.6, 0), [0.08, 0.2, 0.08]), paint(new THREE.CylinderGeometry(0.2, 0.25, 1.2, 3, 1, true).translate(0, 0.6, 0), [0.26, 0.19, 0.13])]);
  const parts = [paint(new THREE.CylinderGeometry(0.14, 0.26, 3.4, 5, 1, true).translate(0, 1.7, 0), [0.28, 0.2, 0.14])];
  [[2.7, 4.6, 4.1, [0.07, 0.19, 0.07]], [2.1, 4.0, 6.3, [0.08, 0.22, 0.08]], [1.35, 3.4, 8.5, [0.1, 0.25, 0.09]]].forEach(([r, h, y, c], k) => {
    const g = new THREE.ConeGeometry(r, h, 8, 1, true); const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) if (q.getY(i) < 0) { const a = Math.atan2(q.getZ(i), q.getX(i)); q.setY(i, q.getY(i) - 0.35 * Math.sin(a * 3 + k)); }
    parts.push(paint(g.translate(0, y, 0), c));
  });
  return merge(parts);
}
function broadleaf(lod) {
  if (lod) return merge([paint(new THREE.OctahedronGeometry(3.1).scale(1, 0.8, 1).translate(0, 5.4, 0), [0.14, 0.3, 0.09]), paint(new THREE.CylinderGeometry(0.2, 0.3, 3, 3, 1, true).translate(0, 1.5, 0), [0.3, 0.22, 0.15])]);
  const parts = [paint(new THREE.CylinderGeometry(0.17, 0.32, 4.2, 5, 1, true).translate(0, 2.1, 0), [0.3, 0.22, 0.15])];
  [[2.7, 0, 5.8, 0, [0.14, 0.31, 0.09]], [2.0, 1.6, 4.9, 0.7, [0.18, 0.35, 0.1]], [2.1, -1.4, 5.1, -0.9, [0.12, 0.27, 0.08]], [1.6, 0.3, 7.3, -0.4, [0.17, 0.34, 0.1]]].forEach(([r, x, y, z, c], k) => {
    const g = new THREE.IcosahedronGeometry(r, 0); const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { const s = 1 + 0.12 * Math.sin(q.getX(i) * 3.1 + q.getZ(i) * 2.3 + k); q.setXYZ(i, q.getX(i) * s, q.getY(i) * s * 0.85, q.getZ(i) * s); }
    parts.push(paint(g.translate(x, y, z), c));
  });
  return merge(parts);
}
function boulder() {
  const g = new THREE.IcosahedronGeometry(1, 1), q = g.attributes.position;
  for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), s = 0.78 + 0.3 * Math.sin(x * 4.1 + z * 2.7) * Math.cos(y * 3.3 + x); q.setXYZ(i, x * s * 1.2, y * s * 0.72, z * s); }
  g.computeVertexNormals(); return g;
}
// solids: the part people cannot walk through, x the tree's scale (r: radius, h: height)
const KINDS = { palm: { build: palm, r: 0.45, h: 9.5 }, pine: { build: pine, r: 1.1, h: 10 }, broad: { build: broadleaf, r: 0.55, h: 8 } };

// inside what the landmarks keep clear (is.keep: circles), with room r
const kept = (is, x, z, r) => (is.keep || []).some((k) => (x - k.x) * (x - k.x) + (z - k.z) * (z - k.z) < (k.r + r) * (k.r + r));
// ---- placement (deterministic: integer hash noise, mulberry32, + - * / sqrt only) ------------------------------------------
function place(is, all) {
  const T = TREES, rnd = mulberry32((is.seed | 0) * 7 + 77), m = is.hm, sp = T.spacing, R = is.r * 1.3, seed = is.seed | 0, pads = (is.pads || []).concat(is.flats || []);
  const H = (x, z) => heightAt(is, x, z) ?? -90;
  for (let gz = -R; gz <= R; gz += sp) for (let gx = -R; gx <= R; gx += sp) {
    const x = is.x + gx + (rnd() - 0.5) * sp * 0.9, z = is.z + gz + (rnd() - 0.5) * sp * 0.9, pick = rnd(), sc = 0.75 + rnd() * 0.55, turn = rnd(), tint = rnd();
    const y = H(x, z); if (y < T.palmBand[0] || y > is.h * 0.9) continue;
    const slope = Math.sqrt(sq(H(x + 3, z) - H(x - 3, z)) + sq(H(x, z + 3) - H(x, z - 3))) / 6; if (slope > T.maxSlope) continue;
    if (pads.some((p) => (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) < p.r * p.r * 4.4)) continue;
    if (kept(is, x, z, 3)) continue; // a building, a pier, a fort (js/world/landmarks.js)
    let kind = null;
    if (y < T.palmBand[1]) { const clump = fbm(x / 40, z / 40, seed + 21, 2); if (pick < T.palmChance * ss(-0.15, 0.3, clump)) kind = 'palm'; }
    else {
      const f = fbm(x / 150, z / 150, seed + 9, 3) + 0.25 * fbm(x / 35, z / 35, seed + 10, 2);
      if (pick < T.forestChance * ss(T.forest[0], T.forest[1], f) + T.lone) kind = fbm(x / 80, z / 80, seed + 11, 2) + (y / is.h - 0.45) * 1.6 > 0 ? 'pine' : 'broad';
    }
    if (!kind) continue;
    const K = KINDS[kind];
    all.push({ kind, x, y: y - 0.3, z, sc, rot: turn * 6.2832, tint });
    is.solids.push({ x, z, r: K.r * sc, y0: y - 1, y1: y + K.h * sc });
  }
}
function placeRocks(is, out) {
  const rnd = mulberry32((is.seed | 0) * 13 + 5), n = Math.round(is.r * TREES.rocks), H = (x, z) => heightAt(is, x, z) ?? -90;
  let tries = 0;
  while (out.length < n && tries++ < n * 30) {
    let px, pz; do { px = rnd() * 2 - 1; pz = rnd() * 2 - 1; } while (px * px + pz * pz > 1);
    const x = is.x + px * is.r * 1.35, z = is.z + pz * is.r * 1.35, y = H(x, z), s = TREES.rockSize[0] + (TREES.rockSize[1] - TREES.rockSize[0]) * rnd() * rnd(), r3 = rnd(), keep = rnd();
    const slope = Math.sqrt(sq(H(x + 3, z) - H(x - 3, z)) + sq(H(x, z + 3) - H(x, z - 3))) / 6;
    // along cliffs and steep shores (into the water), on steep ground, and a few loose on the beaches
    const want = y > -4 && y < 12 ? (slope > 0.45 ? 0.9 : y < 3 ? 0.06 : 0.02) : y >= 12 && slope > 0.55 ? 0.5 : 0;
    if (keep > want) continue;
    if ((is.pads || []).concat(is.flats || []).some((p) => (x - p.x) * (x - p.x) + (z - p.z) * (z - p.z) < p.r * p.r * 5) || kept(is, x, z, s)) continue;
    out.push({ x, y: y - s * 0.25, z, s, rot: r3 * 6.2832 });
    if (y > -1) is.solids.push({ x, z, r: s * 0.9, y0: y - 2, y1: y + s * 0.5 });
  }
}

// ---- drawing ------------------------------------------------------------------------------------------------------------------
const _o = new THREE.Object3D(), _col = new THREE.Color();
export const trees = {
  list: [], meshes: null, last: new THREE.Vector3(1e9, 0, 0), q: null, rocks: [],
  // a new map: the old trees and rocks go (their geometry and buffers freed)
  clear() {
    if (this.meshes) for (const k in this.meshes) for (const w of ['near', 'far']) { const im = this.meshes[k][w]; im.parent && im.parent.remove(im); im.geometry.dispose(); im.dispose(); }
    for (const im of this.rocks) { im.parent && im.parent.remove(im); im.dispose(); }
    if (this.rockGeo) this.rockGeo.dispose(); if (this.mat) this.mat.dispose();
    this.list = []; this.rocks = []; this.meshes = null; this.q = null; this.last.set(1e9, 0, 0);
  },
  build(islands, grp) {
    this.clear();
    for (const is of islands) place(is, this.list);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
    this.mat = mat; this.meshes = {};
    for (const k of Object.keys(KINDS)) {
      const n = this.list.filter((t) => t.kind === k).length;
      const near = new THREE.InstancedMesh(KINDS[k].build(false), mat, Math.max(1, n)), far = new THREE.InstancedMesh(KINDS[k].build(true), mat, Math.max(1, n));
      near.castShadow = true; near.receiveShadow = true; near.frustumCulled = far.frustumCulled = false; near.count = far.count = 0;
      near.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3); far.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, n) * 3), 3);
      grp.add(near, far); this.meshes[k] = { near, far };
    }
    // each tree's matrix and tint, worked out once
    for (const t of this.list) {
      _o.position.set(t.x, t.y, t.z); _o.rotation.set(0, t.rot, 0); _o.scale.setScalar(t.sc); _o.updateMatrix(); t.m = _o.matrix.toArray();
      _col.setRGB(0.72 + 0.34 * t.tint, 0.74 + 0.22 * (1 - t.tint), 0.68 + 0.2 * t.tint); t.c = [_col.r, _col.g, _col.b];
    }
    // boulders: one instanced mesh a island (so each is culled with its island)
    const bg = this.rockGeo = boulder();
    for (const is of islands) {
      const L = []; placeRocks(is, L); if (!L.length) continue;
      const im = new THREE.InstancedMesh(bg, MAT.rock, L.length); im.castShadow = true; im.receiveShadow = true;
      L.forEach((r, i) => { _o.position.set(r.x, r.y, r.z); _o.rotation.set(0, r.rot, (r.rot % 1) * 0.4); _o.scale.set(r.s, r.s * (0.7 + (r.rot % 0.5)), r.s * 0.9); _o.updateMatrix(); im.setMatrixAt(i, _o.matrix); });
      im.computeBoundingSphere(); im.userData.island = is; grp.add(im); this.rocks.push(im);
    }
  },
  // hand the trees out to the near and far meshes by distance (only when the camera has moved TREES.move m, or the preset changed)
  update(cam) {
    if (!this.meshes) return;
    const q = gfx.q, p = cam.position;
    if (this.q === q && p.distanceToSquared(this.last) < TREES.move * TREES.move) return;
    this.q = q; this.last.copy(p);
    const nearD = (q.treeNear || 400) ** 2, farD = (q.treeFar || 3000) ** 2, cnt = {};
    for (const k in this.meshes) cnt[k] = { near: 0, far: 0 };
    for (const t of this.list) {
      const dx = t.x - p.x, dz = t.z - p.z, d = dx * dx + dz * dz; if (d > farD) continue;
      const which = d < nearD ? 'near' : 'far', im = this.meshes[t.kind][which], i = cnt[t.kind][which]++;
      im.instanceMatrix.array.set(t.m, i * 16); im.instanceColor.array.set(t.c, i * 3);
    }
    for (const k in this.meshes) for (const w of ['near', 'far']) { const im = this.meshes[k][w]; im.count = cnt[k][w]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    for (const im of this.rocks) { const is = im.userData.island; im.visible = Math.hypot(is.x - p.x, is.z - p.z) < is.r + TREES.rockFar * Math.max(0.5, q.lod); }
  },
};

export function buildTrees(islands, grp) { trees.build(islands, grp); }

// people on foot test the island solids (js/sim/surface.js blockedWorld) through a grid of cells, not the whole list
export function indexSolids(is, cell = 16) {
  const g = new Map(), key = (i, j) => i * 65536 + j;
  for (const s of is.solids) {
    const x0 = s.r !== undefined ? s.x - s.r : s.x0, x1 = s.r !== undefined ? s.x + s.r : s.x1, z0 = s.r !== undefined ? s.z - s.r : s.z0, z1 = s.r !== undefined ? s.z + s.r : s.z1;
    for (let i = Math.floor((x0 - 1) / cell); i <= Math.floor((x1 + 1) / cell); i++) for (let j = Math.floor((z0 - 1) / cell); j <= Math.floor((z1 + 1) / cell); j++) { const k = key(i, j); let a = g.get(k); if (!a) g.set(k, (a = [])); a.push(s); }
  }
  is.sgrid = { cell, map: g, key };
}
