// Islands (item 10 run A): a seeded heightmap per island, the ground height every system reads (world.terrain), the
// meshes and their levels of detail, the shallow-water map the sea reads for its turquoise shallows, reefs and surf, and
// (js/world/trees.js) the trees and rocks.
//
// Same land for every player: the heightmaps are made from each island's seed with integer hashing and + - * / and floor
// only (no Math.sin, exp, pow or atan2, whose last bits may differ between browsers), so every machine computes the same
// numbers bit for bit, and collisions, spawns and running aground agree. What only changes the look (colours, the mesh
// detail a preset draws) may use anything.
//
// Shape of an island: a warped, noisy outline with coves and headlands; several hills, ridges and valleys from noise; cliffs
// where a slow noise field ("cliffness") is high: there the ground rises steeply from deep water and there is no beach;
// elsewhere a beach whose width varies (widest in the coves), then a shallow shelf (reef flats) before the drop-off.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';
import { MAT } from '../gfx/materials.js';

// Every number here is an invented starting value (placeholder), tuned by eye on the test PC until the owner sets them.
// cell: heightmap spacing (m); extent: heightmap half-size (x island r), the ground outside it is the sea floor (floor m).
// lod: the far levels' grid steps (in cells) and where they take over (m past the island's radius, x the preset's lod).
// The near level's step is the preset's own (QUALITY isle). shore: the sea's depth map, one tile a island (px), heights
// from shoreLo to shoreHi m.
export const ISLES = {
  placeholder: true,
  cell: 5, extent: 1.7, floor: -90, under: -40,
  beachTop: 2.4, beach: [0.012, 0.085], cliff: [10, 30], cliffRun: 0.018, shelf: [0.05, 0.11], shelfDepth: 4, drop: 300, cliffDrop: 600,
  lod: { steps: [4, 8], at: [900, 3200] },
  shore: { tile: 256, lo: -30, hi: 10 },
};

// ---- deterministic noise (integer hash, value noise with a quintic fade, octaves rotated so no grid shows) ----------------
function hash(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
function vnoise(x, z, seed) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz, seed), b = hash(ix + 1, iz, seed), c = hash(ix, iz + 1, seed), d = hash(ix + 1, iz + 1, seed);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; // -1..1
}
export function fbm(x, z, seed, oct) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x, z, seed + i * 101); n += a; a *= 0.5; const nx = (0.8 * x - 0.6 * z) * 2.03, nz = (0.6 * x + 0.8 * z) * 2.03; x = nx + 1.7; z = nz - 3.1; }
  return s / n;
}
function ridged(x, z, seed, oct) { // 0..1, sharp crests along the noise's zero lines
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) { const r = 1 - Math.abs(vnoise(x, z, seed + i * 131)); s += a * r * r; n += a; a *= 0.5; const nx = (0.8 * x - 0.6 * z) * 2.1, nz = (0.6 * x + 0.8 * z) * 2.1; x = nx - 2.3; z = nz + 0.9; }
  return s / n;
}
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- one island's heightmap ----------------------------------------------------------------------------------------------
// is: { x, z, r, h, seed, pads?, flats? } (pads: flat landing zones kept as land, near their height y; flats: the same
// for buildings (js/world/maps.js), with land: [inner, outer] m, how far round them the ground is kept above the sea).
// Fills is.hm.
export function generate(is) {
  const C = ISLES, r = is.r, E = r * C.extent, cell = C.cell, n = Math.ceil((2 * E) / cell) + 1, seed = is.seed | 0;
  const h = new Float32Array(n * n), x0 = is.x - E, z0 = is.z - E, rnd = mulberry32(seed);
  // the hills: the first is the peak, the rest lower; centres inside 0.55 r (picked by rejection: no trig)
  const hills = [], nh = 3 + Math.floor(rnd() * 3);
  for (let k = 0; k < nh; k++) {
    let px, pz; do { px = rnd() * 2 - 1; pz = rnd() * 2 - 1; } while (px * px + pz * pz > 1);
    const rad = r * (0.2 + 0.22 * rnd());
    hills.push({ x: px * r * 0.55, z: pz * r * 0.55, rr: rad * rad, h: is.h * (k === 0 ? 1 : 0.35 + 0.5 * rnd()) });
  }
  const pads = (is.pads || []).concat(is.flats || []);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = x0 + i * cell - is.x, dz = z0 + j * cell - is.z, ux = dx / r, uz = dz / r;
    // the outline: a warped distance, pushed out and in by slow noise (headlands and coves)
    const wx = ux + 0.36 * fbm(ux * 1.3, uz * 1.3, seed + 1, 3), wz = uz + 0.36 * fbm(ux * 1.3 + 5.2, uz * 1.3 + 1.3, seed + 2, 3);
    const sh = fbm(ux * 1.15, uz * 1.15, seed + 3, 3);
    let t = 1 - Math.sqrt(wx * wx + wz * wz) / (1 + 0.34 * sh);
    let pad = 0, py = 9; for (const p of pads) { const qx = dx + is.x - p.x, qz = dz + is.z - p.z, q = Math.sqrt(qx * qx + qz * qz), L = p.land || [60, 230], v = 1 - ss(L[0], L[1], q); if (v > pad) { pad = v; py = p.y; } }
    if (pad > 0) t = Math.max(t, 0.42 * pad);
    const cliff = ss(0.02, 0.22, fbm(ux * 1.1 + 7.1, uz * 1.1 - 3.3, seed + 4, 2)) * (1 - pad);
    let y;
    if (t > 0) {
      const bw = (C.beach[0] + (C.beach[1] - C.beach[0]) * ss(0.1, -0.25, sh)) * (1 - cliff);
      const inland = ss(bw, bw + 0.24, t);
      let hill = 0;
      for (let k = 0; k < hills.length; k++) { const H = hills[k], qx = dx - H.x, qz = dz - H.z, q = (qx * qx + qz * qz) / H.rr; if (q < 4) { const b = 1 - q * 0.25; const v = H.h * b * b * b; if (v > hill) hill = v; } }
      const rid = ridged(ux * 2.1, uz * 2.1, seed + 5, 4), rough = fbm(ux * 4.3, uz * 4.3, seed + 6, 3);
      const relief = hill * (0.55 + 0.75 * rid) + is.h * (0.32 * rid * rid + 0.1 * rough);
      y = C.beachTop * ss(0, bw + 0.0001, t) + relief * inland;
      if (cliff > 0.01) { // a ragged cliff: its edge in and out, its face bumped, so it is no smooth slab
        const jag = fbm(ux * 9, uz * 9, seed + 7, 2), face = fbm(ux * 16, uz * 16, seed + 8, 2);
        y += cliff * ((C.cliff[0] + (C.cliff[1] - C.cliff[0]) * (0.5 + 0.5 * rough)) * ss(0, C.cliffRun * (0.55 + 0.9 * (0.5 + 0.5 * jag)), t) + 3 * face * ss(0, 0.04, t));
      }
      if (pad > 0) y += (py + (y - py) * 0.12 - y) * ss(0, 1, pad * 1.4);
    } else {
      const s = -t, shelf = (C.shelf[0] + (C.shelf[1] - C.shelf[0]) * (0.5 + 0.5 * sh)) * (1 - cliff);
      const beachD = 0.25 + C.shelfDepth * ss(0, shelf + 0.0001, s) + Math.max(0, s - shelf) * C.drop;
      const cliffD = 0.6 + s * C.cliffDrop;
      y = -Math.min(-C.floor, beachD + (cliffD - beachD) * cliff);
    }
    h[j * n + i] = y;
  }
  // a pad's flat ground (p.y inside p.r, blending out to 1.6 p.r) is part of the heightmap, so the ground and the mesh agree
  for (const p of pads) {
    const i0 = Math.max(0, Math.floor((p.x - p.r * 1.6 - x0) / cell)), i1 = Math.min(n - 1, Math.ceil((p.x + p.r * 1.6 - x0) / cell));
    const j0 = Math.max(0, Math.floor((p.z - p.r * 1.6 - z0) / cell)), j1 = Math.min(n - 1, Math.ceil((p.z + p.r * 1.6 - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const qx = x0 + i * cell - p.x, qz = z0 + j * cell - p.z, d = Math.sqrt(qx * qx + qz * qz), k = j * n + i;
      if (d < p.r * 1.6) h[k] += (p.y - h[k]) * (1 - ss(p.r, p.r * 1.6, d));
    }
  }
  is.hm = { x0, z0, cell, n, h, E };
  return is.hm;
}

// ground height of one island at a world point (bilinear in its heightmap), or null outside it
export function heightAt(is, x, z) {
  const m = is.hm; if (!m) return null;
  const fx = (x - m.x0) / m.cell, fz = (z - m.z0) / m.cell, n = m.n;
  if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return null;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * n + i, H = m.h;
  const a = H[k], b = H[k + 1], c = H[k + n], d = H[k + n + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// ---- meshes ----------------------------------------------------------------------------------------------------------------
const _c = new THREE.Color();
function groundColour(x, y, z, ny, is, out) {
  // look only: height, slope and world-space noise at three sizes, so no two patches look alike and nothing tiles
  const n1 = fbm(x / 90, z / 90, 77, 3), n2 = fbm(x / 23, z / 23, 78, 2), slope = 1 - ny;
  const beachTop = ISLES.beachTop + 0.7 * n1;
  const rock = Math.max(ss(0.22, 0.36, slope + 0.05 * n2), ss(is.h * 0.82, is.h * 1.05, y + 6 * n1) * 0.8);
  const sand = (1 - ss(beachTop - 0.5, beachTop + 0.5, y)) * (1 - ss(0.16, 0.26, slope));
  const wet = 1 - ss(-0.2, 0.7, y);
  const dirt = ss(0.11, 0.22, slope) * (1 - rock) * 0.8 + ss(0.35, 0.7, n2) * 0.35;
  const dry = ss(-0.2, 0.5, n1);
  // grass, lush to dry
  let r = 0.15 + 0.2 * dry + 0.03 * n2, g = 0.29 + 0.08 * dry + 0.04 * n2, b = 0.085 + 0.06 * dry;
  r += (0.33 - r) * dirt; g += (0.26 - g) * dirt; b += (0.17 - b) * dirt;
  const n3 = fbm(x / 6, z / 6 + y / 4, 79, 2), band = 0.82 + 0.18 * Math.sin(y * 0.55 + n2 * 2), rk = (0.36 + 0.05 * n2) * band * (0.82 + 0.3 * n3) * (y < 2.5 ? 0.7 : 1);
  r += (rk - r) * rock; g += (rk * 0.96 - g) * rock; b += (rk * 0.9 - b) * rock;
  const sr = 0.78 + 0.05 * n2, sg = 0.69 + 0.05 * n2, sb = 0.49 + 0.03 * n2;
  r += (sr - r) * sand; g += (sg - g) * sand; b += (sb - b) * sand;
  r += (0.38 - r) * wet * sand; g += (0.33 - g) * wet * sand; b += (0.23 - b) * wet * sand; // wet dark sand at the waterline
  if (y < -0.5) { const k = ss(-0.5, -12, y); r *= 1 - 0.45 * k; g *= 1 - 0.35 * k; b *= 1 - 0.3 * k; }
  return out.setRGB(r, g, b);
}

// a dense even grid over the heightmap, every `step` cells; cells wholly deeper than ISLES.under are left out. Each cell is
// split along the diagonal whose two heights are closer, so the triangles follow ridges and valleys (no diagonal seams).
export function buildMesh(is, step) {
  const m = is.hm, n = m.n, H = m.h, cell = m.cell, under = ISLES.under, cnt = Math.floor((n - 1) / step) + 1;
  const vid = new Int32Array(cnt * cnt).fill(-1), pos = [], nor = [], col = [], uv = [], idx = [];
  const at = (gi, gj) => H[Math.min(n - 1, gj) * n + Math.min(n - 1, gi)];
  const vert = (a, b) => {
    const k = b * cnt + a; if (vid[k] >= 0) return vid[k];
    const gi = a * step, gj = b * step, x = m.x0 + gi * cell, z = m.z0 + gj * cell, y = at(gi, gj);
    const s = step * cell, hx = at(gi + step, gj) - at(Math.max(0, gi - step), gj), hz = at(gi, gj + step) - at(gi, Math.max(0, gj - step));
    let nx = -hx / (2 * s), nz = -hz / (2 * s); const l = Math.sqrt(nx * nx + 1 + nz * nz); nx /= l; nz /= l; const ny = 1 / l;
    pos.push(x, Math.max(y, under), z); nor.push(nx, ny, nz); uv.push(x / 14, z / 14);
    groundColour(x, y, z, ny, is, _c); col.push(_c.r, _c.g, _c.b);
    vid[k] = pos.length / 3 - 1; return vid[k];
  };
  for (let b = 0; b < cnt - 1; b++) for (let a = 0; a < cnt - 1; a++) {
    const h00 = at(a * step, b * step), h10 = at((a + 1) * step, b * step), h01 = at(a * step, (b + 1) * step), h11 = at((a + 1) * step, (b + 1) * step);
    if (Math.max(h00, h10, h01, h11) < under) continue;
    const v00 = vert(a, b), v10 = vert(a + 1, b), v01 = vert(a, b + 1), v11 = vert(a + 1, b + 1);
    if (Math.abs(h00 - h11) <= Math.abs(h10 - h01)) idx.push(v00, v01, v11, v00, v11, v10);
    else idx.push(v00, v01, v10, v10, v01, v11);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

// the ground material: vertex colours (height and slope blend) times the detail texture, read at two sizes and angles and
// mixed by a third, very slow read of itself, so the repeat of the texture never shows
let groundMat = null;
export function groundMaterial() {
  if (groundMat) return groundMat;
  groundMat = MAT.island.clone(); groundMat.normalScale = new THREE.Vector2(0.4, 0.4);
  groundMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
#ifdef USE_MAP
  { vec4 t1 = texture2D(map, vMapUv); vec2 u2 = mat2(0.8, -0.6, 0.6, 0.8) * vMapUv * 0.29 + vec2(0.37, 0.11);
    vec4 t2 = texture2D(map, u2); float bl = smoothstep(0.42, 0.62, texture2D(map, vMapUv * 0.041 + vec2(0.5, 0.2)).g);
    diffuseColor *= mix(t1, t2, bl) * 1.12; }
#endif`);
  };
  groundMat.customProgramCacheKey = () => 'isleGround';
  return groundMat;
}

// the sea's map of the shallows: one tile a island, the ground height packed into a byte (ISLES.shore lo..hi m)
export function shoreTexture(list, tiles) {
  const S = ISLES.shore, T = S.tile, data = new Uint8Array(T * tiles * T);
  list.slice(0, tiles).forEach((is, t) => {
    const m = is.hm, size = 2 * m.E;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const y = heightAt(is, m.x0 + ((i + 0.5) / T) * size, m.z0 + ((j + 0.5) / T) * size) ?? ISLES.floor;
      data[j * T * tiles + t * T + i] = Math.round(cl((y - S.lo) / (S.hi - S.lo), 0, 1) * 255);
    }
    is.shoreTile = { x0: m.x0, z0: m.z0, inv: 1 / size, tile: t };
  });
  const tex = new THREE.DataTexture(data, T * tiles, T, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  return tex;
}

// the island's land as a small picture (for the map and the radar): land opaque, the shallows faint; drawn over the
// heightmap's square (is.hm.x0 / z0, 2 E wide)
export function islandMask(is, px = 160) {
  if (is.mask) return is.mask;
  const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d'), img = x.createImageData(px, px), m = is.hm, size = 2 * m.E;
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const y = heightAt(is, m.x0 + ((i + 0.5) / px) * size, m.z0 + ((j + 0.5) / px) * size) ?? -90, k = (j * px + i) * 4;
    const a = y > 0 ? 1 : y > -6 ? 0.25 : 0; img.data[k] = 150; img.data[k + 1] = 160; img.data[k + 2] = 168; img.data[k + 3] = Math.round(a * 255);
  }
  x.putImageData(img, 0, 0); is.mask = c; return c;
}
