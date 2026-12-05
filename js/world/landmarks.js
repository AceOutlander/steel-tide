// Landmarks (item 10 run B): what stands on the islands and in the sea, for cover and for finding the way. Aethia's islands
// have lighthouses, docks, villages (a chapel with a bell tower in each) and ruined forts; Extro's have factories with
// smokestacks, gantry cranes, container stacks, tanks and concrete harbours, bunkers on the headlands, and oil platforms
// out in the sea. All code-built low-poly boxes, prisms and cylinders, our own; no textures, colours per vertex.
//
// Same for every player: sites are picked from each island's heightmap with the island's seed (mulberry32), + - * / and
// sqrt only, and every solid a marine bumps into (a house, a wall, a tank) is an axis-aligned box or a circle, so nothing
// depends on Math.sin or cos (the rotations of what nobody collides with, such as a pier, may use them). A harbour quay and
// an oil platform's deck are "blocks" (world.terrain reads them): marines walk on them, shells burst on them, ships stop
// at them, and the computer's captains steer round the platforms (world.avoid).
//
// Drawing: one merged mesh a island for the buildings (vertex colours) and one for the lit windows and lamps (unlit: by
// day dark glass, at dusk and at night lit, LOOK.time lights), hidden past MARKS.far; the lighthouse beams turn at night;
// the stacks and the platforms' flares smoke (camera-facing puffs worked out on the graphics card from the time alone).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/util.js';
import { LOOK } from '../core/config.js';
import { gfx } from '../gfx/renderer.js';
import { heightAt } from './islands.js';

// placeholder: invented values, tuned by eye on the test PC. village: houses (min, max), how far they spread from the
// square (m), the least gap between two, how near the sea the square must be (m). lighthouse: tower height (m). bunkers:
// how many (min, max). ruins: the fort's side (m). docks: pier length (m). factory: smokestack height (min, max m).
// rig: deck height (m), the walkable deck's radius, how wide the captains steer round it (m). far: buildings drawn within
// this of the camera (m past the island, x the preset's lod). smoke: puffs a stack, seconds a puff lives, rise (m/s),
// size (m), wind (m/s x, z). beam: a lighthouse beam's length and radius (m), how fast it turns (rad/s), its brightness. blink: s.
export const MARKS = {
  placeholder: true,
  village: { houses: [8, 15], spread: 78, gap: 12.5, sea: 130 },
  lighthouse: { tower: 21 },
  bunkers: { n: [2, 3] },
  ruins: { size: 20 },
  docks: { len: 52 },
  factory: { stack: [46, 62] },
  rig: { deck: 24, block: 20, avoid: 46 },
  far: 9000,
  smoke: { puffs: 16, life: 16, rise: 5, size: 12, wind: [3, 1.5] },
  beam: { len: 420, r: 15, turn: 0.55, k: 0.045 },
  blink: 1.4,
};

// ---- colours ---------------------------------------------------------------------------------------------------------------
const C = {
  stone: [0.5, 0.47, 0.42], stoneD: [0.4, 0.38, 0.34], white: [0.9, 0.9, 0.87], red: [0.66, 0.14, 0.11], dark: [0.16, 0.17, 0.18],
  lamp: [1.0, 0.86, 0.55], window: [1.0, 0.76, 0.4], cold: [0.75, 0.85, 1.0], redLamp: [1.0, 0.18, 0.1], wood: [0.36, 0.27, 0.19], woodD: [0.24, 0.18, 0.13],
  concrete: [0.56, 0.56, 0.53], concreteD: [0.42, 0.42, 0.4], steel: [0.36, 0.38, 0.4], rust: [0.48, 0.3, 0.2], brick: [0.5, 0.27, 0.2],
  orange: [0.86, 0.46, 0.1], yellow: [0.85, 0.7, 0.15], tank: [0.74, 0.74, 0.7], module: [0.8, 0.78, 0.72],
  walls: [[0.92, 0.9, 0.84], [0.9, 0.82, 0.62], [0.78, 0.84, 0.88], [0.86, 0.74, 0.6], [0.95, 0.94, 0.9]],
  roofs: [[0.62, 0.27, 0.17], [0.55, 0.22, 0.14], [0.32, 0.34, 0.38], [0.7, 0.38, 0.22]],
  boxes: [[0.62, 0.2, 0.14], [0.18, 0.32, 0.5], [0.25, 0.42, 0.26], [0.7, 0.55, 0.2], [0.45, 0.45, 0.47]],
};
const sq = (v) => v * v;
const H = (is, x, z) => heightAt(is, x, z) ?? -90;
const slope = (is, x, z) => Math.sqrt(sq(H(is, x + 3, z) - H(is, x - 3, z)) + sq(H(is, x, z + 3) - H(is, x, z - 3))) / 6;
const DIRS = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
const AXES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
function seaNear(is, x, z, d) { let n = 0; for (const [a, b] of DIRS) if (H(is, x + a * d, z + b * d) < -0.5) n++; return n; }
function lowAround(is, x, z, r) { let m = H(is, x, z); for (const [a, b] of DIRS) m = Math.min(m, H(is, x + a * r, z + b * r)); return m; }
function highAround(is, x, z, r) { let m = H(is, x, z); for (const [a, b] of DIRS) m = Math.max(m, H(is, x + a * r, z + b * r)); return m; }
// a spot clear of the pads, the levelled ground and what is already built (is.keep), with room r
function clear(is, x, z, r) {
  for (const p of is.pads || []) if (sq(x - p.x) + sq(z - p.z) < sq(p.r * 2.2 + r)) return false;
  for (const k of is.keep) if (sq(x - k.x) + sq(z - k.z) < sq(k.r + r)) return false;
  return true;
}
// the best of `tries` random spots on the island by test(x, z, y, r) (null: not here). One rnd() a try whatever the
// test says, so the picks never depend on anything but the seed.
function pickSite(is, rnd, tries, test) {
  let best = null, bs = -1e9;
  for (let i = 0; i < tries; i++) {
    let px, pz; do { px = rnd() * 2 - 1; pz = rnd() * 2 - 1; } while (px * px + pz * pz > 1);
    const x = is.x + px * is.r * 1.25, z = is.z + pz * is.r * 1.25, y = H(is, x, z), s = test(x, z, y, rnd());
    if (s !== null && s > bs) { bs = s; best = { x, z, y }; }
  }
  return best;
}

// ---- the kit: geometry into two lists (lit by the sun, or glowing), merged a island at the end ---------------------------
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
function paint(g, rgb) { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(rgb, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function prism(w, h, d) { // a roof: ridge along x, base d wide (z) at y 0, h high
  const a = w / 2, b = d / 2, P = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-a, h, 0], [a, h, 0]];
  const T = [[0, 4, 5], [0, 5, 1], [3, 2, 5], [3, 5, 4], [0, 3, 4], [1, 5, 2], [0, 1, 2], [0, 2, 3]], pos = [];
  for (const t of T) for (const i of t) pos.push(...P[i]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
class Kit {
  constructor() { this.lit = []; this.glow = []; }
  put(g, rgb, x, y, z, ry = 0, glow = false) {
    g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); if (g.attributes.normal) g.deleteAttribute('normal');
    if (ry) g.rotateY(ry); g.translate(x, y, z); (glow ? this.glow : this.lit).push(paint(g, rgb)); return g;
  }
  box(w, h, d, x, y, z, rgb, ry = 0, glow = false) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); return this.put(g, rgb, x, y, z, ry, glow); } // y: the base
  cyl(r0, r1, h, x, y, z, rgb, seg = 10, glow = false) { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1); g.translate(0, h / 2, 0); return this.put(g, rgb, x, y, z, 0, glow); }
  cone(r, h, x, y, z, rgb, seg = 8) { const g = new THREE.ConeGeometry(r, h, seg); g.translate(0, h / 2, 0); return this.put(g, rgb, x, y, z); }
  roof(w, h, d, x, y, z, rgb, ry = 0) { return this.put(prism(w, h, d), rgb, x, y, z, ry); }
  // a round bar from a to b ([x, y, z])
  strut(a, b, r, rgb, seg = 5) {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _v.length(); _q.setFromUnitVectors(UP, _v.normalize());
    const g = new THREE.CylinderGeometry(r, r, len, seg, 1); g.translate(0, len / 2, 0); g.applyMatrix4(_m.makeRotationFromQuaternion(_q));
    return this.put(g, rgb, a[0], a[1], a[2]);
  }
  mesh(list, mat) {
    if (!list.length) return null;
    const g = mergeGeometries(list, false); g.computeVertexNormals(); g.computeBoundingSphere(); list.forEach((x) => x.dispose());
    return new THREE.Mesh(g, mat);
  }
}

// ---- Aethia ------------------------------------------------------------------------------------------------------------------
function house(K, is, x, z, w, d, storeys, turn, wallK, roofK, chapel) {
  const fw = turn ? d : w, fd = turn ? w : d, hx = fw / 2, hz = fd / 2;
  let lo = 1e9, hi = -1e9; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const y = H(is, x + a * hx, z + b * hz); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const base = lo - 1, floor = hi + 0.15, wallH = chapel ? 7 : storeys * 3.1 + 0.4, wall = C.walls[Math.floor(wallK * C.walls.length)], roof = C.roofs[Math.floor(roofK * C.roofs.length)];
  K.box(fw + 0.3, floor - base, fd + 0.3, x, base, z, C.stoneD);
  K.box(fw, wallH, fd, x, floor, z, wall);
  K.roof(w + 0.7, chapel ? 3.4 : 2.3, d + 0.9, x, floor + wallH, z, roof, turn ? Math.PI / 2 : 0);
  // the windows (lit at night) on the two long sides, and a door
  const long = w, n = Math.max(1, Math.floor(long / 2.7)), s = long / n;
  for (let st = 0; st < (chapel ? 1 : storeys); st++) for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const t = -long / 2 + s * (i + 0.5), wy = floor + 1.1 + st * 3.1, hh = chapel ? 3 : 1.05;
    if (turn) K.box(0.14, hh, 0.85, x + side * (hx + 0.05), wy, z + t, C.window, 0, true); else K.box(0.85, hh, 0.14, x + t, wy, z + side * (hz + 0.05), C.window, 0, true);
  }
  if (turn) K.box(0.16, 2.1, 1.1, x - hx - 0.06, floor, z, C.woodD); else K.box(1.1, 2.1, 0.16, x, floor, z - hz - 0.06, C.woodD);
  let top = floor + wallH + 3.4;
  if (chapel) { // the bell tower at one end
    const tx = turn ? x : x + hx - 1.7, tz = turn ? z + hz - 1.7 : z;
    K.box(3.4, wallH + 7, 3.4, tx, floor, tz, wall); K.box(1, 1.6, 0.16, tx, floor + wallH + 4.6, tz - 1.76, C.window, 0, true); K.box(1, 1.6, 0.16, tx, floor + wallH + 4.6, tz + 1.76, C.window, 0, true);
    K.cone(2.7, 5, tx, floor + wallH + 7, tz, roof, 4); top = floor + wallH + 12;
  }
  is.solids.push({ x0: x - hx - 0.2, x1: x + hx + 0.2, z0: z - hz - 0.2, z1: z + hz + 0.2, y0: base - 2, y1: top });
}
function village(is, K, rnd) {
  const V = MARKS.village;
  const c = pickSite(is, rnd, 260, (x, z, y, r) => {
    if (y < 3 || y > 24 || !clear(is, x, z, V.spread * 0.8) || slope(is, x, z) > 0.2) return null;
    const sea = seaNear(is, x, z, V.sea); if (!sea) return null;
    let flat = 0; for (const [a, b] of DIRS) if (Math.abs(H(is, x + a * 35, z + b * 35) - y) < 4) flat++;
    return flat * 2 + sea + r;
  });
  if (!c) return;
  const n = V.houses[0] + Math.floor(rnd() * (V.houses[1] - V.houses[0] + 1)), placed = [];
  for (let tries = 0; placed.length < n && tries < n * 12; tries++) {
    const x = c.x + (rnd() * 2 - 1) * V.spread, z = c.z + (rnd() * 2 - 1) * V.spread, w = 6 + rnd() * 3.5, d = 5 + rnd() * 2.5, storeys = rnd() < 0.35 ? 2 : 1, turn = rnd() < 0.5, wk = rnd(), rk = rnd();
    const y = H(is, x, z);
    if (y < 2.6 || slope(is, x, z) > 0.32 || placed.some((p) => sq(p.x - x) + sq(p.z - z) < V.gap * V.gap) || !clear(is, x, z, 3)) continue;
    house(K, is, x, z, w, d, storeys, turn, wk, rk, placed.length === 0);
    placed.push({ x, z }); is.keep.push({ x, z, r: 7 });
  }
  is.keep.push({ x: c.x, z: c.z, r: 9 });
  is.sites.push({ kind: 'village', x: c.x, z: c.z, n: placed.length });
}
function lighthouse(is, K, rnd, out) {
  const s = pickSite(is, rnd, 300, (x, z, y, r) => {
    if (y < 4 || y > 40 || !clear(is, x, z, 26) || slope(is, x, z) > 0.4) return null;
    const sea = seaNear(is, x, z, 55); return sea < 2 ? null : sea * 3 + y * 0.15 + r;
  });
  if (!s) return;
  const { x, z } = s, y0 = lowAround(is, x, z, 4.5) - 0.6, b = highAround(is, x, z, 4.5) + 0.6, T = MARKS.lighthouse.tower;
  K.cyl(4.4, 4.2, b - y0, x, y0, z, C.stone, 12);
  for (let i = 0; i < 4; i++) { const h = T / 4; K.cyl(2.7 - 0.9 * i / 4, 2.7 - 0.9 * (i + 1) / 4, h, x, b + i * h, z, i % 2 ? C.red : C.white, 14); }
  K.cyl(2.5, 2.5, 0.5, x, b + T, z, C.dark, 14);
  K.cyl(1.35, 1.35, 2.6, x, b + T + 0.5, z, C.lamp, 10, true);
  K.cone(1.75, 1.7, x, b + T + 3.1, z, C.red, 10);
  // the keeper's house beside it, on whichever side the ground allows
  for (const [a, c] of AXES) { const hx = x + a * 8, hz = z + c * 8, hy = H(is, hx, hz); if (hy > 2 && slope(is, hx, hz) < 0.35) { house(K, is, hx, hz, 6.5, 5, 1, a !== 0, 0.99, 0.1, false); break; } }
  is.keep.push({ x, z, r: 18 }); is.solids.push({ x, z, r: 3.2, y0: y0 - 1, y1: b + T + 5 });
  out.beams.push({ x, y: b + T + 1.8, z, ph: rnd() * 6.28 });
  is.sites.push({ kind: 'lighthouse', x, z });
}
function docks(is, K, rnd, out) {
  const L = MARKS.docks.len, dirAt = (x, z) => { const gx = H(is, x + 8, z) - H(is, x - 8, z), gz = H(is, x, z + 8) - H(is, x, z - 8), l = Math.sqrt(gx * gx + gz * gz); return l < 0.04 ? null : [-gx / l, -gz / l]; };
  const s = pickSite(is, rnd, 300, (x, z, y, r) => {
    if (y < 0.6 || y > 2.3 || slope(is, x, z) > 0.12 || !clear(is, x, z, 30)) return null;
    const d = dirAt(x, z); if (!d) return null; const deep = H(is, x + d[0] * L, z + d[1] * L);
    return deep < -7 || deep > -1.2 ? null : r + seaNear(is, x, z, 60);
  });
  if (!s) return;
  const [dx, dz] = dirAt(s.x, s.z), ang = Math.atan2(dx, dz), px = -dz, pz = dx, at = (t, o = 0) => [s.x + dx * t + px * o, s.z + dz * t + pz * o];
  { const [cx, cz] = at(L / 2); K.box(3.6, 0.35, L, cx, 1.5, cz, C.wood, ang); }
  { const [cx, cz] = at(L); K.box(12, 0.35, 3.8, cx, 1.5, cz, C.wood, ang); }
  for (let t = 4; t <= L; t += 5) for (const o of [-1.6, 1.6]) { const [cx, cz] = at(t, o); K.cyl(0.22, 0.22, 8, cx, -6.3, cz, C.woodD, 5); }
  for (const o of [-5.5, 5.5]) { const [cx, cz] = at(L, o); K.cyl(0.22, 0.22, 8, cx, -6.3, cz, C.woodD, 5); K.cyl(0.08, 0.08, 3.4, cx, 1.85, cz, C.dark, 4); K.box(0.4, 0.4, 0.4, cx, 5.2, cz, C.lamp, 0, true); }
  { const [cx, cz] = at(-7); const hy = H(is, cx, cz); if (hy > 0.8) { K.box(5, 3.2, 4, cx, hy - 0.8, cz, C.wood, ang); K.roof(5.4, 1.4, 4.6, cx, hy + 2.4, cz, C.roofs[2], ang); is.solids.push({ x: cx, z: cz, r: 2.8, y0: hy - 2, y1: hy + 4 }); } }
  is.keep.push({ x: s.x, z: s.z, r: 14 });
  is.sites.push({ kind: 'docks', x: s.x, z: s.z });
}
function ruins(is, K, rnd) {
  const S = MARKS.ruins.size, half = S / 2;
  const s = pickSite(is, rnd, 260, (x, z, y, r) => (y < is.h * 0.3 || slope(is, x, z) > 0.28 || !clear(is, x, z, S * 1.2) ? null : y + r * 6));
  if (!s) return;
  for (const [ax, az] of AXES) for (let t = -half; t < half; t += 3) {
    const gap = rnd() < 0.22, h = 0.8 + rnd() * 3.8; if (gap) continue;
    const cx = ax !== 0 ? s.x + ax * half : s.x + t + 1.5, cz = ax !== 0 ? s.z + t + 1.5 : s.z + az * half, gy = H(is, cx, cz) - 1.5, w = ax !== 0 ? 1.2 : 3, d = ax !== 0 ? 3 : 1.2;
    K.box(w, h + 1.5, d, cx, gy, cz, rnd() < 0.5 ? C.stone : C.stoneD);
    is.solids.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0: gy - 1, y1: gy + h + 1.5 });
  }
  { const tx = s.x + half, tz = s.z + half, gy = H(is, tx, tz) - 1.5, h = 6 + rnd() * 5; K.cyl(3.1, 2.8, h, tx, gy, tz, C.stone, 9); is.solids.push({ x: tx, z: tz, r: 3.1, y0: gy - 1, y1: gy + h }); }
  for (let i = 0; i < 7; i++) { const bx = s.x + (rnd() * 2 - 1) * half * 0.8, bz = s.z + (rnd() * 2 - 1) * half * 0.8, sz = 0.6 + rnd() * 1.1; K.box(sz * 1.4, sz, sz, bx, H(is, bx, bz) - 0.3, bz, C.stoneD, rnd() * 3); }
  is.keep.push({ x: s.x, z: s.z, r: S * 0.9 });
  is.sites.push({ kind: 'ruins', x: s.x, z: s.z });
}

// ---- Extro -------------------------------------------------------------------------------------------------------------------
function bunkers(is, K, rnd) {
  const B = MARKS.bunkers, n = B.n[0] + Math.floor(rnd() * (B.n[1] - B.n[0] + 1));
  for (let k = 0; k < n; k++) {
    const s = pickSite(is, rnd, 160, (x, z, y, r) => { if (y < 3 || y > 30 || slope(is, x, z) > 0.3 || !clear(is, x, z, 16)) return null; const sea = seaNear(is, x, z, 60); return sea < 2 ? null : sea + r * 2; });
    if (!s) continue;
    let face = AXES[0], lo = 1e9; for (const a of AXES) { const y = H(is, s.x + a[0] * 30, s.z + a[1] * 30); if (y < lo) { lo = y; face = a; } }
    const w = face[0] ? 7 : 9, d = face[0] ? 9 : 7, base = lowAround(is, s.x, s.z, 4.5) - 0.8, top = highAround(is, s.x, s.z, 4.5) + 2.6;
    K.box(w, top - base, d, s.x, base, s.z, C.concrete); K.box(w + 0.8, 0.5, d + 0.8, s.x, top, s.z, C.concreteD);
    K.box(face[0] ? 0.2 : 5, 0.45, face[0] ? 5 : 0.2, s.x + face[0] * (w / 2 + 0.02), top - 1.1, s.z + face[1] * (d / 2 + 0.02), C.dark);
    is.solids.push({ x0: s.x - w / 2, x1: s.x + w / 2, z0: s.z - d / 2, z1: s.z + d / 2, y0: base - 1, y1: top + 0.5 });
    is.keep.push({ x: s.x, z: s.z, r: 12 });
    is.sites.push({ kind: 'bunker', x: s.x, z: s.z });
  }
}
function factory(is, K, rnd, f, out) {
  const sx = Math.sign(f.x - is.x) || 1, R = f.r, y = f.y, X = (u) => f.x + sx * u; // u: toward the sea
  // the harbour: a concrete quay from the levelled ground out past the shore, walkable (a block), with bollards
  let qe = R * 0.6; while (qe < R * 3 && H(is, X(qe), f.z) > -2.5) qe += 10; qe += 35; // (out to where the water is deep enough)
  const q0 = X(R * 0.35), q1 = X(qe), qa = Math.min(q0, q1), qb = Math.max(q0, q1), qz0 = f.z - R * 0.78, qz1 = f.z + R * 0.78;
  const qy = y + 0.35; // (a step up from the levelled ground)
  K.box(qb - qa, qy + 14, qz1 - qz0, (qa + qb) / 2, -14, f.z, C.concrete);
  out.blocks.push({ x0: qa, x1: qb, z0: qz0, z1: qz1, y: qy });
  for (let z = qz0 + 6; z < qz1; z += 12) K.cyl(0.35, 0.3, 0.7, X(qe - 1.2), y, z, C.dark, 6);
  // two gantry cranes on the quay edge, their booms over the water
  for (const o of [-0.32, 0.3]) {
    const cx = X(qe - 9), cz = f.z + o * R;
    for (const [a, b] of [[-5, -4], [5, -4], [-5, 4], [5, 4]]) K.box(1.1, 24, 1.1, cx + a, y, cz + b, C.orange);
    K.box(36, 2.2, 9.5, X(qe - 3), y + 24, cz, C.orange); K.box(5, 3.2, 4, cx, y + 26.2, cz, C.yellow); K.box(0.5, 0.5, 0.5, X(qe + 14), y + 26.6, cz, C.redLamp, 0, true);
    out.blink.push([X(qe + 14), y + 27, cz]);
  }
  // container stacks on the quay (cover)
  for (let i = 0; i < 9; i++) {
    const cx = X(R * 0.5 + rnd() * (qe - 25 - R * 0.5)), cz = f.z + (rnd() * 2 - 1) * R * 0.6, n = 1 + Math.floor(rnd() * 3), along = rnd() < 0.5, col = C.boxes[Math.floor(rnd() * C.boxes.length)];
    const w = along ? 2.5 : 12.2, d = along ? 12.2 : 2.5;
    if (Math.abs(cz - f.z + 0.32 * R) < 9 || Math.abs(cz - f.z - 0.3 * R) < 9) continue; // not under a crane
    for (let k = 0; k < n; k++) K.box(w, 2.55, d, cx, y + k * 2.6, cz, k % 2 ? col : C.boxes[(Math.floor(rnd() * 5) + 1) % 5]);
    is.solids.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2, y0: y - 1, y1: y + n * 2.6 });
  }
  // the halls: sawtooth roofs, a strip of lit windows down each long side
  for (const o of [-0.36, 0.36]) {
    const hx = X(-R * 0.15), hz = f.z + o * R, W = 26, L = 50, Hh = 13, wall = rnd() < 0.5 ? C.steel : C.rust;
    K.box(W, Hh, L, hx, y - 1, hz, wall);
    for (let k = 0; k < 5; k++) K.roof(W, 3.2, 10, hx, y - 1 + Hh, hz - L / 2 + 5 + k * 10, C.concreteD, Math.PI / 2 * 0 + 0);
    for (const side of [-1, 1]) K.box(0.2, 1.3, L * 0.86, hx + side * (W / 2 + 0.05), y + 7, hz, C.window, 0, true);
    K.box(8, 6, 0.2, hx, y - 1, hz - sx * 0 - L / 2 - 0.05, C.dark);
    is.solids.push({ x0: hx - W / 2, x1: hx + W / 2, z0: hz - L / 2, z1: hz + L / 2, y0: y - 3, y1: y + Hh + 2.5 });
  }
  // smokestacks (banded tops, a red lamp each, smoke)
  const ns = 2 + Math.floor(rnd() * 2);
  for (let k = 0; k < ns; k++) {
    const cx = X(-R * 0.58), cz = f.z + (k - (ns - 1) / 2) * 24, h = MARKS.factory.stack[0] + rnd() * (MARKS.factory.stack[1] - MARKS.factory.stack[0]);
    K.cyl(3.4, 2.3, h - 6, cx, y - 1, cz, C.brick, 12); K.cyl(2.3, 2.15, 3, cx, y - 7 + h, cz, C.white, 12); K.cyl(2.15, 2.0, 3, cx, y - 4 + h, cz, C.red, 12);
    out.blink.push([cx, y + h + 0.3, cz]); out.smoke.push({ x: cx, y: y + h, z: cz, shade: 0.34, size: 1 });
    is.solids.push({ x: cx, z: cz, r: 3.5, y0: y - 3, y1: y + h });
  }
  // storage tanks
  for (let k = 0; k < 3; k++) { const cx = X(R * 0.08), cz = f.z - R * 0.62 + k * 17 * (sx > 0 ? 1 : 1), r = 6.5; if (k === 2) continue; K.cyl(r, r, 9, cx + (k ? 0 : 0), y - 1, cz, C.tank, 16); K.cyl(r * 0.98, 1.5, 1.6, cx, y + 8, cz, C.tank, 16); is.solids.push({ x: cx, z: cz, r, y0: y - 3, y1: y + 9.6 }); }
  { const cx = X(-R * 0.62), cz = f.z + R * 0.62, r = 8; K.cyl(r, r, 11, cx, y - 1, cz, C.tank, 18); K.cyl(r * 0.98, 1.8, 1.8, cx, y + 10, cz, C.tank, 18); is.solids.push({ x: cx, z: cz, r, y0: y - 3, y1: y + 11.8 }); }
  // floodlight masts along the quay
  for (const o of [-0.62, 0, 0.62]) { const cx = X(R * 0.42), cz = f.z + o * R; K.cyl(0.25, 0.18, 16, cx, y, cz, C.steel, 5); K.box(1.6, 0.6, 1.6, cx, y + 16, cz, C.cold, 0, true); }
  is.keep.push({ x: f.x, z: f.z, r: R * 1.25 });
  is.sites.push({ kind: 'factory', x: f.x, z: f.z });
}
function rig(K, x, z, out) {
  const D = MARKS.rig.deck;
  for (const a of [-1, 1]) for (const b of [-1, 1]) K.cyl(1.7, 1.5, D + 40, x + a * 11, -40, z + b * 11, C.yellow, 8);
  for (const yy of [3, 13]) { for (const b of [-1, 1]) K.box(22, 0.7, 0.7, x, yy, z + b * 11, C.steel); for (const a of [-1, 1]) K.box(0.7, 0.7, 22, x + a * 11, yy, z, C.steel); }
  for (const b of [-1, 1]) K.strut([x - 11, 3, z + b * 11], [x + 11, 13, z + b * 11], 0.3, C.steel);
  K.box(36, 2.6, 36, x, D, z, C.steel);
  K.box(22, 6.5, 16, x - 5, D + 2.6, z + 6, C.module); K.box(18, 4, 10, x - 6, D + 9.1, z + 7, C.white);
  for (const side of [-1, 1]) K.box(20, 0.9, 0.15, x - 5, D + 5.5, z + 6 + side * 8.06, C.window, 0, true);
  // the derrick: a tapered lattice tower
  const dx = x + 8, dz = z - 9, top = D + 40;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.strut([dx + a * 4.5, D + 2.6, dz + b * 4.5], [dx + a * 0.9, top, dz + b * 0.9], 0.28, C.white);
  for (let yy = D + 8; yy < top - 2; yy += 6) { const k = 4.5 - 3.6 * (yy - D - 2.6) / (top - D - 2.6); for (const b of [-1, 1]) { K.box(2 * k, 0.3, 0.3, dx, yy, dz + b * k, C.white); K.box(0.3, 0.3, 2 * k, dx + b * k, yy, dz, C.white); } }
  K.box(0.6, 0.6, 0.6, dx, top + 0.3, dz, C.redLamp, 0, true); out.blink.push([dx, top + 1, dz]);
  // the flare boom and its flame
  const fb = [x - 17, D + 1.2, z - 13], fe = [x - 38, D + 13, z - 27];
  K.strut(fb, fe, 0.55, C.steel, 6); K.strut([fb[0], fb[1] + 3, fb[2]], fe, 0.3, C.steel, 5);
  out.flames.push({ x: fe[0], y: fe[1], z: fe[2] }); out.smoke.push({ x: fe[0], y: fe[1] + 4, z: fe[2], shade: 0.22, size: 0.8 });
  // the helideck
  K.box(0.6, 7, 0.6, x + 12, D + 2.6, z + 12, C.steel); K.cyl(8.5, 8.5, 0.6, x + 12, D + 9.6, z + 12, [0.3, 0.4, 0.32], 16);
  out.blocks.push({ x, z, r: MARKS.rig.block, y: D + 2.6 });
  out.avoid.push({ x, z, r: MARKS.rig.avoid, rig: true });
}

// ---- smoke, beams, flames ----------------------------------------------------------------------------------------------------
const smokeVert = /* glsl */`
attribute vec3 iBase; attribute vec3 iRnd;
uniform float uTime; uniform float uLife; uniform float uRise; uniform float uSize; uniform vec2 uWind;
varying vec2 vUv; varying float vA; varying float vShade;
#include <fog_pars_vertex>
void main(){
  float a = fract(uTime / uLife + iRnd.x);
  vec3 c = iBase + vec3(uWind.x * a * uLife + sin(iRnd.y * 40.0) * 4.0 * a, uRise * a * uLife, uWind.y * a * uLife + cos(iRnd.y * 40.0) * 4.0 * a);
  float s = uSize * iRnd.z * (0.45 + 2.6 * a);
  vec4 mvPosition = modelViewMatrix * vec4(c, 1.0);
  mvPosition.xy += position.xy * s;
  vA = smoothstep(0.0, 0.06, a) * (1.0 - a) * (1.0 - a); vUv = uv; vShade = iRnd.y;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const smokeFrag = /* glsl */`
uniform vec3 uColor; uniform float uAlpha;
varying vec2 vUv; varying float vA; varying float vShade;
#include <fog_pars_fragment>
void main(){
  vec2 p = vUv - 0.5; float d = length(p) * 2.0;
  float n = 0.75 + 0.25 * sin(p.x * 9.0 + vShade * 30.0) * sin(p.y * 7.0 - vShade * 20.0);
  float al = (1.0 - smoothstep(0.35, 1.0, d)) * vA * uAlpha * n;
  if (al < 0.004) discard;
  gl_FragColor = vec4(uColor * (0.85 + 0.3 * (0.5 - p.y)), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;
const beamVert = /* glsl */`varying float vT; void main(){ vT = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const beamFrag = /* glsl */`uniform float uK; varying float vT; void main(){ gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * uK * vT * vT * vT * vT, 1.0); }`;

const _o = new THREE.Object3D();
export const landmarks = {
  group: null, islands: [], blocks: [], avoid: [], beams: [], flames: [], blinkMesh: null, smokeMesh: null, light: -1,
  // build what stands on this map's islands and in its sea. Fills is.solids, is.keep (where trees and rocks do not go) and
  // is.sites; returns { blocks, avoid } for world.terrain and the captains.
  build(islands, map, parent) {
    this.clear();
    const g = this.group = new THREE.Group(); parent.add(g);
    const litMat = this.litMat || (this.litMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05, side: THREE.DoubleSide }));
    const glowMat = this.glowMat || (this.glowMat = new THREE.MeshBasicMaterial({ vertexColors: true }));
    const out = { blocks: [], avoid: [], beams: [], flames: [], blink: [], smoke: [] };
    this.islands = [];
    for (const is of islands) {
      is.keep = is.keep || []; is.sites = []; const K = new Kit(), rnd = mulberry32((is.seed | 0) * 31 + 7);
      for (const f of is.flats || []) if ((is.marks || []).includes('factory')) factory(is, K, rnd, f, out);
      for (const m of is.marks || []) {
        if (m === 'village') village(is, K, rnd); else if (m === 'lighthouse') lighthouse(is, K, rnd, out); else if (m === 'docks') docks(is, K, rnd, out);
        else if (m === 'ruins') ruins(is, K, rnd); else if (m === 'bunkers') bunkers(is, K, rnd);
      }
      const lit = K.mesh(K.lit, litMat), glow = K.mesh(K.glow, glowMat), set = new THREE.Group();
      if (lit) { lit.castShadow = true; lit.receiveShadow = true; set.add(lit); } if (glow) set.add(glow);
      g.add(set); this.islands.push({ is, set, x: is.x, z: is.z, r: is.r * 1.3 });
    }
    for (const r of map.rigs || []) {
      const K = new Kit(); rig(K, r.x, r.z, out);
      const lit = K.mesh(K.lit, litMat), glow = K.mesh(K.glow, glowMat), set = new THREE.Group();
      lit.castShadow = true; lit.receiveShadow = true; set.add(lit); if (glow) set.add(glow); g.add(set); this.islands.push({ set, x: r.x, z: r.z, r: 60 });
    }
    // the lighthouse beams: two opposite cones a light
    const bm = this.beamMat || (this.beamMat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 } }, vertexShader: beamVert, fragmentShader: beamFrag, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const B = MARKS.beam, cone = new THREE.ConeGeometry(B.r, B.len, 14, 1, true); cone.translate(0, -B.len / 2, 0); cone.rotateZ(Math.PI / 2); // apex at the lamp, pointing +x
    this.beams = out.beams.map((b) => { const m = new THREE.Group(); m.position.set(b.x, b.y, b.z); for (const s of [0, Math.PI]) { const c = new THREE.Mesh(cone, bm); c.rotation.y = s; c.frustumCulled = false; m.add(c); } m.userData.ph = b.ph; g.add(m); return m; });
    this.beamGeo = cone;
    // the flares: a flickering flame a platform
    const fm = this.flameMat || (this.flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.1, 0.35), transparent: true, opacity: 0.9, depthWrite: false, fog: true }));
    const fg = new THREE.ConeGeometry(1.6, 7, 7, 1, true); fg.translate(0, 3.5, 0); this.flameGeo = fg;
    this.flames = out.flames.map((f) => { const m = new THREE.Mesh(fg, fm); m.position.set(f.x, f.y, f.z); g.add(m); return m; });
    // blinking red lamps (stack tops, cranes, derricks)
    if (out.blink.length) {
      const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.7, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.35, 0.2), fog: false }), out.blink.length);
      out.blink.forEach((p, i) => { _o.position.set(...p); _o.updateMatrix(); im.setMatrixAt(i, _o.matrix); }); im.computeBoundingSphere(); this.blinkMesh = im; g.add(im);
    }
    this.buildSmoke(out.smoke, g);
    this.blocks = out.blocks; this.avoid = out.avoid; this.light = -1;
    return { blocks: out.blocks, avoid: out.avoid };
  },
  buildSmoke(list, g) {
    if (!list.length) return;
    const S = MARKS.smoke, n = list.length * S.puffs, quad = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
    const base = new Float32Array(n * 3), rr = new Float32Array(n * 3), rnd = mulberry32(99);
    list.forEach((e, k) => { for (let i = 0; i < S.puffs; i++) { const j = k * S.puffs + i; base.set([e.x, e.y, e.z], j * 3); rr.set([i / S.puffs + rnd() * 0.05, rnd(), e.size * (0.8 + 0.4 * rnd())], j * 3); } });
    geo.setAttribute('iBase', new THREE.InstancedBufferAttribute(base, 3)); geo.setAttribute('iRnd', new THREE.InstancedBufferAttribute(rr, 3)); geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uLife: { value: S.life }, uRise: { value: S.rise }, uSize: { value: S.size }, uWind: { value: new THREE.Vector2(...S.wind) }, uColor: { value: new THREE.Color(0.3, 0.29, 0.28) }, uAlpha: { value: 0.75 } }]),
      vertexShader: smokeVert, fragmentShader: smokeFrag, transparent: true, depthWrite: false, fog: true,
    });
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 4; this.smokeMesh = m; g.add(m);
  },
  clear() {
    if (!this.group) return;
    this.group.traverse((o) => { if (o.isMesh && o.geometry && o.geometry !== this.beamGeo && o.geometry !== this.flameGeo) o.geometry.dispose(); });
    if (this.beamGeo) this.beamGeo.dispose(); if (this.flameGeo) this.flameGeo.dispose(); if (this.smokeMesh) this.smokeMesh.material.dispose();
    this.group.parent && this.group.parent.remove(this.group); this.group = null; this.islands = []; this.beams = []; this.flames = []; this.blinkMesh = null; this.smokeMesh = null;
  },
  // each frame: what is near enough to draw, the lights for the time of day, the beams turning, the flames and the smoke
  update(cam, dt, t) {
    if (!this.group) return;
    const p = cam.position, q = gfx.q, far = MARKS.far * Math.max(0.5, q.lod || 1);
    for (const s of this.islands) s.set.visible = Math.hypot(s.x - p.x, s.z - p.z) < s.r + far;
    const L = (gfx.rainOn ? (gfx.tod === 'night' ? LOOK.time.rainNight : LOOK.time.rain) : LOOK.time[gfx.tod]) || LOOK.time.day, k = L.lights ?? 0.1;
    if (k !== this.light) {
      this.light = k; this.glowMat.color.setScalar(Math.max(0.06, k)); this.beamMat.uniforms.uK.value = Math.max(0, k - 0.25) * MARKS.beam.k;
      if (this.smokeMesh) { const u = this.smokeMesh.material.uniforms; u.uColor.value.setRGB(0.3, 0.29, 0.28).multiplyScalar(L.smokeLum ?? 1); }
    }
    for (const b of this.beams) { b.visible = k > 0.3; b.rotation.y = t * MARKS.beam.turn + b.userData.ph; }
    for (let i = 0; i < this.flames.length; i++) { const f = this.flames[i], w = 0.85 + 0.25 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.3 + i); f.scale.set(w, 0.8 + 0.4 * w * w, w); }
    if (this.blinkMesh) this.blinkMesh.visible = (t % MARKS.blink) < MARKS.blink * 0.5;
    if (this.smokeMesh) { const u = this.smokeMesh.material.uniforms; u.uTime.value = t; }
  },
};
