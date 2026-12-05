// The marines' guns as models: first person, third person and the Gunsmith all build them here.
//
//   buildGun(id, fit, { lod: 0..2, fp: true (first person: the sights get their reticles), ret: reticle colour id })
//     -> Group, metres, barrel along -Z, +Y up, +X right, origin at the top of the pistol grip (the same frame as the old
//        buildRifle in human.js, so the figure and the first-person arms hold it the same way). userData:
//          butt, muzzle, eject, sight, wristR, wristL (Vector3, as buildRifle), mag (Object3D) and magPos (where it sits),
//          rl { hold, pouch } (the left hand's way through a reload), eye (where the eye is when aiming), zoom,
//          hip (where the gun sits in first person, camera space), pistol, len, emit (laser / light origin),
//          beam (the laser's Mesh or null), lamp (the flashlight's lit lens, Mesh or null), reticle (Mesh or null), tris.
//
// Where a model comes from: `assets/weapons/<gun id>.glb` and `assets/weapons/att/<attachment id>.glb` when
// `assets/weapons/index.json` lists them (docs/WEAPONS.md is the contract for those files), else the code-built
// stand-in below. No brand names or logos on anything.
import * as THREE from 'three';
import { kit } from './humankit.js';
import { GUN, ATT, ATTACHMENTS, RET, RETICLE_SHAPES, RETICLE_SIZE, cleanFit, defaultGun, DEFAULT_RETICLE, NATION_KEYS } from '../../core/arsenal.js';
import { assetTier } from '../../gfx/perf.js';
import { WRIST } from '../../sim/v2/handposes.js';
import { dressGun } from './skinlook.js';

const PI = Math.PI, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
const HEX = new Map(), hex = (h) => { let v = HEX.get(h); if (!v) { _c.setHex(h); v = [_c.r, _c.g, _c.b]; HEX.set(h, v); } return v; };
const K = { metal: 0x2e3134, poly: 0x3b3d3c, dark: 0x151617, blk: 0x0c0c0d, olive: 0x363d2c, slide: 0x2a2c2f, frame: 0x1a1b1c, steel: 0x5a6066, brown: 0x4a3d2c, red: 0xb5301c };

// ---- a small parts bin: boxes and cylinders gathered into one mesh with vertex colours ----------------------------------------
class Parts {
  constructor() { this.s = { body: [[], [], []], glass: [[], [], []] }; this.base = new THREE.Matrix4(); this.tris = 0; }
  at(x = 0, y = 0, z = 0, k = 1) { this.base.compose(_v.set(x, y, z), _q.identity(), _s.set(k, k, k)); return this; }
  geo(g, x, y, z, c, rx = 0, ry = 0, rz = 0, slot = 'body') {
    _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1)).premultiply(this.base);
    const n = g.index ? g.toNonIndexed() : g; n.applyMatrix4(_m);
    const [p, nn, cc] = this.s[slot], pa = n.attributes.position.array, na = n.attributes.normal.array, col = hex(c);
    for (let i = 0; i < pa.length; i += 3) { p.push(pa[i], pa[i + 1], pa[i + 2]); nn.push(na[i], na[i + 1], na[i + 2]); cc.push(col[0], col[1], col[2]); }
    this.tris += pa.length / 9; if (n !== g) n.dispose(); g.dispose();
  }
  box(sx, sy, sz, x, y, z, c, rx, ry, rz) { this.geo(new THREE.BoxGeometry(sx, sy, sz), x, y, z, c, rx, ry, rz); }
  cyl(rf, rr, len, x, y, z, c, seg = 10) { this.geo(new THREE.CylinderGeometry(rf, rr, len, seg), x, y, z, c, -PI / 2, 0, 0); } // along Z: rf = radius at the front (-Z) end
  cylX(r, len, x, y, z, c, seg = 8) { this.geo(new THREE.CylinderGeometry(r, r, len, seg), x, y, z, c, 0, 0, PI / 2); }
  cylY(r, len, x, y, z, c, seg = 10, r2 = r) { this.geo(new THREE.CylinderGeometry(r, r2, len, seg), x, y, z, c); }
  ring(r, tube, x, y, z, c) { this.geo(new THREE.TorusGeometry(r, tube, 6, 14), x, y, z, c); }
  // a hollow tube along Z that the eye can look through: its outside and both end faces in colour c, its bore blacked
  // (ri, ro: inner and outer radius)
  tube(ri, ro, len, x, y, z, c, seg = 16, bore = K.blk) {
    const out = [[], []], inn = [[], []], h = len / 2, at = (r, a, zz) => [r * Math.cos(a), r * Math.sin(a), zz];
    const quad = (T, a, b, cc, d, nf) => { for (const v of [a, b, cc, a, cc, d]) { T[0].push(v[0], v[1], v[2]); const k = nf(v); T[1].push(k[0], k[1], k[2]); } };
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * 2 * PI, a1 = ((i + 1) / seg) * 2 * PI;
      quad(out, at(ro, a0, -h), at(ro, a1, -h), at(ro, a1, h), at(ro, a0, h), (v) => [v[0] / ro, v[1] / ro, 0]);       // outside
      quad(inn, at(ri, a0, -h), at(ri, a0, h), at(ri, a1, h), at(ri, a1, -h), (v) => [-v[0] / ri, -v[1] / ri, 0]);     // bore
      quad(out, at(ri, a0, -h), at(ri, a1, -h), at(ro, a1, -h), at(ro, a0, -h), () => [0, 0, -1]);                     // the end toward the muzzle
      quad(out, at(ri, a0, h), at(ro, a0, h), at(ro, a1, h), at(ri, a1, h), () => [0, 0, 1]);                          // the end toward the eye
    }
    for (const [T, col] of [[out, c], [inn, bore]]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T[0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T[1], 3)); this.geo(g, x, y, z, col); }
  }
  disc(r, x, y, z) { this.lens(r, x, y, z, true); this.lens(r, x, y, z, false); }   // a round window's glass, seen from both sides
  lens(r, x, y, z, front) { this.geo(new THREE.CircleGeometry(r, 16), x, y, z, 0xffffff, 0, front ? PI : 0, 0, 'glass'); }
  pane(w, h, x, y, z) { this.geo(new THREE.PlaneGeometry(w, h), x, y, z, 0xffffff, 0, 0, 0, 'glass'); this.geo(new THREE.PlaneGeometry(w, h), x, y, z, 0xffffff, 0, PI, 0, 'glass'); }
  get empty() { return !this.s.body[0].length && !this.s.glass[0].length; }
  finish() {
    const b = this.s.body, gl = this.s.glass, g = new THREE.BufferGeometry(), nb = b[0].length / 3, ng = gl[0].length / 3;
    g.setAttribute('position', new THREE.Float32BufferAttribute(b[0].concat(gl[0]), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b[1].concat(gl[1]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b[2].concat(gl[2]), 3));
    g.addGroup(0, nb, 0); if (ng) g.addGroup(nb, ng, 1); g.computeBoundingSphere(); g.computeBoundingBox();
    return { geo: g, glass: ng > 0, tris: this.tris };
  }
}
const meshOf = (f, lod) => { const m = new THREE.Mesh(f.geo, f.glass ? [kit.rifle(), kit.glass('lens')] : [kit.rifle()]); m.castShadow = lod < 2; return m; };

// ---- the guns (stand-ins) ---------------------------------------------------------------------------------------------------------
// Each: build(P, M, hi, optic) draws the gun into P and its magazine into M (magazine space: its own origin at `mag`).
// ap: the attach points (docs/WEAPONS.md). eye: where the eye sits behind the iron sights. k: the size attachments are built at.
const MODELS = {
  m4a1: {
    palmTurn: [0.3, 0.25, 0.3],   // (wrist run: the support hand turned about its palm so its wrist stays inside its range, hip and aimed)
    len: 0.94, k: 1, ap: { sight: [0, 0.075, -0.04], under: [0, 0.01, -0.3], muzzle: [0, 0.038, -0.6] }, eye: [0, 0.135, 0.185], butt: [0, 0.008, 0.316], eject: [0.024, 0.042, -0.06],
    wristR: [0.031, -0.0895, 0.123], hold: [0, 0.036, -0.3], mag: [0, 0, -0.105], hip: [0.108, -0.168, -0.4],
    file: { wristR: [0.031, -0.085, 0.108], cradle: 0.6, back: 0.085 },
    build(P, M, hi, optic) {
      const mt = K.metal, pl = K.poly, dk = K.dark;
      P.box(0.044, 0.074, 0.235, 0, 0.03, -0.055, mt); P.box(0.038, 0.05, 0.072, 0, -0.022, -0.105, mt);      // receiver, magazine well
      P.box(0.032, 0.115, 0.044, 0, -0.058, 0.043, pl, -0.33);                                              // pistol grip
      P.cyl(0.0145, 0.0145, 0.225, 0, 0.04, 0.162, mt, 8);                                                  // buffer tube
      P.box(0.04, 0.086, 0.135, 0, 0.016, 0.215, pl); P.box(0.043, 0.122, 0.036, 0, 0.002, 0.288, pl);       // collapsible stock, butt pad
      P.box(0.048, 0.05, 0.285, 0, 0.038, -0.3105, pl);                                                     // handguard
      P.box(0.021, 0.009, 0.215, 0, 0.0705, -0.06, mt);                                                     // receiver rail
      P.cyl(0.0085, 0.0085, 0.16, 0, 0.038, -0.52, mt, 8); P.cyl(0.013, 0.013, 0.028, 0, 0.038, -0.476, mt, 8); // barrel, gas block
      if (optic) { P.box(0.018, 0.012, 0.03, 0, 0.081, 0.03, mt); P.box(0.018, 0.012, 0.03, 0, 0.072, -0.476, mt); } // under an optic: both sights folded flat, out of its picture
      else { // the fixed front sight: a raked frame with a post between two ears
        P.box(0.012, 0.072, 0.02, 0, 0.074, -0.47, mt, 0.3); P.box(0.012, 0.06, 0.014, 0, 0.07, -0.49, mt, -0.25); P.box(0.02, 0.012, 0.03, 0, 0.108, -0.478, mt);
        P.box(0.003, 0.021, 0.003, 0, 0.1245, -0.478, dk); for (const s of [-1, 1]) P.box(0.003, 0.026, 0.02, s * 0.0085, 0.127, -0.478, mt);
      }
      if (optic) { /* (the carrying handle comes off for an optic) */ }
      else { // the carrying handle with its rear aperture
        for (const z of [-0.125, 0.012]) P.box(0.02, 0.03, 0.035, 0, 0.09, z, mt);
        P.box(0.018, 0.014, 0.2, 0, 0.108, -0.05, mt); P.box(0.024, 0.01, 0.036, 0, 0.118, 0.035, mt);
        for (const s of [-1, 1]) P.box(0.0025, 0.014, 0.012, s * 0.0095, 0.13, 0.04, mt); P.ring(0.0055, 0.0013, 0, 0.135, 0.04, dk);
      }
      if (hi) {
        P.box(0.011, 0.007, 0.062, 0, -0.048, -0.022, mt); P.box(0.006, 0.026, 0.008, 0, -0.03, -0.012, dk, 0.25);            // trigger guard, trigger
        for (let k = 0; k < 10; k++) P.box(0.0215, 0.005, 0.0055, 0, 0.0765, -0.155 + k * 0.0215, mt);                         // rail teeth
        P.box(0.021, 0.008, 0.27, 0, 0.066, -0.31, mt); P.box(0.021, 0.008, 0.27, 0, 0.01, -0.31, mt);                         // handguard rails, top and bottom
        for (const s of [-1, 1]) { P.box(0.006, 0.021, 0.27, s * 0.026, 0.038, -0.31, mt); for (let k = 0; k < 5; k++) P.box(0.004, 0.008, 0.03, s * 0.0245, 0.054, -0.2 - k * 0.052, dk); }
        P.box(0.003, 0.02, 0.054, 0.0222, 0.042, -0.06, dk); P.box(0.05, 0.008, 0.02, 0, 0.066, 0.058, mt);                     // ejection port, charging handle
        for (const z of [0.045, -0.155]) P.cylX(0.0045, 0.047, 0, 0.005, z, dk); P.cylX(0.008, 0.012, 0.027, 0.048, 0.02, mt); // pins, forward assist
        P.box(0.006, 0.016, 0.02, 0.0245, 0.03, -0.012, mt); P.box(0.004, 0.022, 0.01, -0.0235, 0.012, -0.075, dk);             // case deflector, bolt catch
        P.box(0.0446, 0.002, 0.232, 0, 0.02, -0.055, K.blk);                                                                    // where the two halves meet
        for (let k = 0; k < 5; k++) P.box(0.0435, 0.004, 0.006, 0, -0.046 + k * 0.024, 0.307, K.blk);                            // butt pad ridges
        for (let k = 0; k < 3; k++) M.box(0.0285, 0.004, 0.058, 0, -0.045 - k * 0.045, -k * 0.009, dk);                          // magazine ribs
      }
      M.box(0.027, 0.1, 0.06, 0, -0.045, 0.003, pl, 0.05); M.box(0.027, 0.1, 0.06, 0, -0.135, -0.012, pl, 0.22);               // the curved 30-round magazine
    },
  },
  aug: {
    palmTurn: [0.3, 0, 0.6],   // (wrist run: the support hand turned about its palm so its wrist stays inside its range, hip and aimed)
    len: 0.82, k: 1, ap: { sight: [0, 0.105, 0.015], under: [0, 0.005, -0.17], muzzle: [0, 0.05, -0.41] }, eye: [0, 0.147, 0.27], butt: [0, 0.02, 0.386], eject: [0.027, 0.07, 0.2],
    wristR: [0.031, -0.0895, 0.118], hold: [0, 0.012, -0.17], mag: [0, -0.008, 0.19], hip: [0.1, -0.175, -0.3],
    file: { wristR: [0.031, -0.085, 0.103], cradle: 0.45, back: 0.075 },
    build(P, M, hi, optic) {
      const mt = K.metal, gr = K.olive, dk = K.dark;
      P.box(0.05, 0.085, 0.5, 0, 0.035, 0.155, gr);                                                          // the one-piece stock that houses the action behind the grip
      P.box(0.046, 0.06, 0.12, 0, -0.03, 0.33, gr, 0.12); P.box(0.052, 0.13, 0.026, 0, 0.012, 0.405, dk);    // deeper toward the butt, butt plate
      P.box(0.032, 0.11, 0.042, 0, -0.058, 0.035, gr, -0.3);                                                 // pistol grip
      P.box(0.028, 0.11, 0.016, 0, -0.06, -0.078, gr, 0.14); P.box(0.028, 0.014, 0.11, 0, -0.113, -0.02, gr); // the guard that takes the whole hand
      P.box(0.04, 0.045, 0.34, 0, 0.075, 0, mt); P.box(0.021, 0.01, 0.3, 0, 0.1, -0.005, mt);                // receiver, top rail
      P.box(0.036, 0.04, 0.11, 0, 0.04, -0.14, gr); P.box(0.022, 0.012, 0.11, 0, 0.011, -0.17, mt);          // front of the stock, lower rail
      P.cyl(0.009, 0.009, 0.24, 0, 0.05, -0.29, mt, 8); P.cyl(0.014, 0.014, 0.035, 0, 0.05, -0.25, dk, 8);   // barrel, gas regulator
      if (optic) { P.box(0.014, 0.008, 0.028, 0, 0.109, 0.125, mt); P.box(0.014, 0.008, 0.028, 0, 0.109, -0.13, mt); } // flip-up sights folded
      else {
        P.box(0.016, 0.012, 0.02, 0, 0.111, 0.125, mt); for (const s of [-1, 1]) P.box(0.0025, 0.026, 0.01, s * 0.009, 0.13, 0.125, mt); P.ring(0.0055, 0.0013, 0, 0.147, 0.125, dk);
        P.box(0.016, 0.012, 0.02, 0, 0.111, -0.135, mt); P.box(0.004, 0.036, 0.008, 0, 0.129, -0.135, dk);
      }
      if (hi) {
        for (let k = 0; k < 13; k++) P.box(0.0215, 0.005, 0.0055, 0, 0.1065, -0.14 + k * 0.0215, mt);                          // rail teeth
        P.box(0.006, 0.03, 0.008, 0, -0.03, -0.014, dk, 0.2); P.box(0.003, 0.022, 0.07, 0.0258, 0.07, 0.2, dk);                 // trigger, ejection port
        P.cylX(0.007, 0.012, -0.027, 0.075, -0.1, dk); P.box(0.012, 0.012, 0.03, -0.03, 0.075, -0.115, dk);                     // cocking handle on the left
        for (const z of [0.07, 0.25]) P.cylX(0.006, 0.054, 0, 0.03, z, dk); P.box(0.0505, 0.003, 0.3, 0, 0.012, 0.21, K.blk);   // stock pins, seam
        for (let k = 0; k < 4; k++) P.box(0.0535, 0.005, 0.006, 0, -0.03 + k * 0.03, 0.418, K.blk);                              // butt plate ridges
        P.box(0.02, 0.02, 0.012, 0, -0.012, 0.36, mt);                                                                           // sling swivel
      }
      M.box(0.027, 0.085, 0.058, 0, -0.045, 0.002, K.brown, 0.06); M.box(0.027, 0.085, 0.058, 0, -0.12, -0.008, K.brown, 0.2); // the see-through magazine, behind the grip
    },
  },
  // The submachine guns. stockIn: metres the retractable stock moves forward when it is pushed in (the file's own figure,
  // its ap_stockin node, is used when the file is drawn): the stock is a part of its own (`stock_lod<n>` in the file).
  mp5: {
    palmTurn: [0.3, 0.25, 0.3],   // (wrist run: the support hand turned about its palm so its wrist stays inside its range, hip and aimed)
    len: 0.69, k: 1, ap: { sight: [0, 0.0805, -0.03], under: [0, 0, -0.25], muzzle: [0, 0.034, -0.366] }, eye: [0, 0.0905, 0.162], butt: [0, 0.03, 0.312], eject: [0.019, 0.046, -0.098],
    wristR: [0.031, -0.0895, 0.123], hold: [0, 0.028, -0.228], mag: [0, -0.005, -0.089], hip: [0.105, -0.162, -0.37], stockIn: 0.15,
    file: { wristR: [0.031, -0.085, 0.108], cradle: 0.6, back: 0.056, butt: [0, 0.03, 0.334] },   // (item 7: the file's stock is drawn out 22 mm further than the stand-in's, to the real 700 mm)
    build(P, M, hi, optic, fit) {
      const mt = K.metal, pl = K.poly, dk = K.dark, sz = fit && fit.stock === 'collapsed' ? -0.15 : 0;
      P.box(0.036, 0.062, 0.28, 0, 0.043, -0.015, mt); P.box(0.031, 0.05, 0.058, 0, -0.008, -0.093, mt);    // receiver, magazine well
      P.box(0.031, 0.027, 0.15, 0, 0.002, 0.01, pl); P.box(0.031, 0.11, 0.044, 0, -0.06, 0.045, pl, -0.33);  // trigger housing, grip
      P.box(0.043, 0.048, 0.134, 0, 0.028, -0.223, pl);                                                     // handguard
      P.cyl(0.0108, 0.0108, 0.165, 0, 0.059, -0.238, mt, 8); P.cyl(0.0082, 0.0082, 0.21, 0, 0.034, -0.26, mt, 8); // cocking tube, barrel
      P.box(0.0235, 0.058, 0.03, 0, 0.05, -0.306, mt); P.ring(0.011, 0.0013, 0, 0.0905, -0.308, mt);          // front sight holder and its hood
      P.box(0.021, 0.008, 0.17, 0, 0.0765, -0.04, mt);                                                      // rail
      if (!optic) P.cylY(0.0108, 0.02, 0, 0.0895, 0.072, mt, 10);                                           // the drum rear sight
      for (const s of [-1, 1]) P.cyl(0.004, 0.004, 0.212, s * 0.0222, 0.045, 0.191 + sz, mt, 6);            // the stock's two rods
      P.box(0.033, 0.115, 0.022, 0, 0.03, 0.3 + sz, mt);                                                    // butt plate
      if (hi) { P.box(0.014, 0.004, 0.064, 0, -0.045, 0.03 - 0.06, pl); P.box(0.006, 0.024, 0.007, 0, -0.024, -0.027, dk, 0.25); P.cylX(0.006, 0.02, -0.03, 0.065, -0.272, dk); P.box(0.003, 0.016, 0.054, 0.0175, 0.046, -0.098, dk); }
      M.box(0.021, 0.1, 0.035, 0, -0.04, 0, dk, 0.06); M.box(0.021, 0.1, 0.035, 0, -0.125, -0.016, dk, 0.26);  // the curved 30-round magazine
    },
  },
  mpx: {
    palmTurn: [0.3, 0.25, 0.3],   // (wrist run: the support hand turned about its palm so its wrist stays inside its range, hip and aimed)
    len: 0.65, k: 1, ap: { sight: [0, 0.083, -0.05], under: [0, 0.0138, -0.252], muzzle: [0, 0.04, -0.36] }, eye: [0, 0.119, 0.139], butt: [0, 0.015, 0.28], eject: [0.017, 0.05, -0.058],
    wristR: [0.031, -0.0895, 0.123], hold: [0, 0.036, -0.226], mag: [0, -0.005, -0.0925], hip: [0.105, -0.166, -0.38], stockIn: 0.15,
    file: { wristR: [0.031, -0.085, 0.108], cradle: 0.6, back: 0.056 },
    build(P, M, hi, optic, fit) {
      const mt = K.metal, dk = K.dark, gr = K.olive, sz = fit && fit.stock === 'collapsed' ? -0.15 : 0;
      P.box(0.03, 0.0515, 0.212, 0, 0.0488, -0.028, mt); P.box(0.0235, 0.033, 0.21, 0, 0.0065, -0.025, mt);  // upper, lower
      P.box(0.0282, 0.064, 0.056, 0, -0.014, -0.094, mt); P.box(0.03, 0.115, 0.044, 0, -0.058, 0.043, gr, -0.33); // magazine well, grip
      P.box(0.039, 0.057, 0.163, 0, 0.046, -0.2215, mt); P.box(0.021, 0.008, 0.375, 0, 0.079, -0.1155, mt);  // handguard, the long top rail
      P.cyl(0.0085, 0.0085, 0.06, 0, 0.04, -0.33, mt, 8);                                                   // barrel
      if (optic) { P.box(0.018, 0.01, 0.03, 0, 0.0875, 0.05, mt); P.box(0.018, 0.01, 0.03, 0, 0.0875, -0.288, mt); } // flip-up sights folded
      else { P.box(0.016, 0.012, 0.02, 0, 0.089, 0.05, mt); for (const s of [-1, 1]) P.box(0.0025, 0.026, 0.01, s * 0.009, 0.1075, 0.05, mt); P.ring(0.0055, 0.0013, 0, 0.119, 0.05, dk);
        P.box(0.016, 0.012, 0.02, 0, 0.089, -0.288, mt); P.box(0.004, 0.03, 0.008, 0, 0.104, -0.288, dk); }
      for (const s of [-1, 1]) P.cyl(0.0036, 0.0036, 0.206, s * 0.0205, 0.03, 0.165 + sz, mt, 6);           // the stock's two rods
      P.box(0.03, 0.112, 0.022, 0, 0.014, 0.269 + sz, mt);                                                  // butt plate
      if (hi) { P.box(0.012, 0.004, 0.064, 0, -0.041, -0.03, mt); P.box(0.006, 0.024, 0.007, 0, -0.022, -0.025, dk, 0.25); P.box(0.003, 0.016, 0.056, 0.0152, 0.05, -0.058, dk); P.box(0.05, 0.008, 0.012, 0, 0.068, 0.0875, mt); }
      M.box(0.0214, 0.1, 0.036, 0, -0.04, 0, K.brown, 0.03); M.box(0.0214, 0.1, 0.036, 0, -0.13, -0.007, K.brown, 0.12);   // the nearly straight see-through magazine
    },
  },
  // The machine pistols: SIDEARMS, held like a pistol in two hands (pistol: true; their files' origin is a pistol's, over
  // the front strap of the grip). The TEC-9: a tube receiver, a ventilated shroud, the magazine ahead of the trigger guard.
  // The MAC-11: a small box with the magazine up through the grip. stockOn: the wire stock is a part of its own in the
  // file (`stock_lod<n>`), drawn ONLY when the stock slot holds this part (the default is no stock: nothing is drawn).
  // parts: an attachment this gun draws from a file of its own (the MAC-11's two-stage suppressor, att/mac11_supp.glb).
  tec9: {
    len: 0.34, rear: 0.103, k: 0.72, pistol: true, ap: { sight: [0, 0.0555, 0.01], under: [0, 0.013, -0.175], muzzle: [0, 0.034, -0.2465] }, eye: [0, 0.0603, 0.4], butt: [0, 0.05, 0.5], eject: [0.021, 0.039, -0.04],
    wristR: [0.031, -0.026, 0.116], wristL: [-0.04, -0.036, 0.1], hold: [0.004, -0.106, 0.058], mag: [0, -0.02, -0.0885], hip: [0.08, -0.115, -0.43], armsZ: 0.28,
    file: { wristR: [0.031, -0.048, 0.118], wristL: [-0.04, -0.052, 0.108], hip: [0.08, -0.132, -0.43], butt: [0, 0.025, 0.5] },
    build(P, M, hi, optic) {
      const mt = K.metal, fr = K.frame, dk = K.blk;
      P.cyl(0.0195, 0.0195, 0.216, 0, 0.034, -0.02, mt, 10); P.cyl(0.0165, 0.0165, 0.104, 0, 0.034, -0.186, K.dark, 10);   // the receiver tube, the barrel shroud
      P.cyl(0.0075, 0.0075, 0.012, 0, 0.034, -0.2405, K.steel, 8);                                           // muzzle
      P.box(0.033, 0.03, 0.204, 0, 0.012, -0.032, fr); P.box(0.033, 0.05, 0.044, 0, -0.026, -0.09, fr);     // the lower, the magazine well ahead of the guard
      P.box(0.03, 0.1, 0.05, 0, -0.05, 0.036, fr, -0.22);                                                   // the small grip
      P.box(0.012, 0.004, 0.06, 0, -0.0425, -0.033, fr); P.box(0.006, 0.02, 0.006, 0, -0.02, -0.033, dk, 0.3); // guard, trigger
      if (!optic) { for (const s of [-1, 1]) P.box(0.005, 0.008, 0.004, s * 0.0055, 0.0575, 0.078, dk); P.box(0.003, 0.008, 0.008, 0, 0.0575, -0.118, dk); }   // notch and blade
      if (hi) { P.cylX(0.0078, 0.012, -0.033, 0.041, -0.047, dk); P.box(0.003, 0.012, 0.038, 0.019, 0.039, -0.04, dk); P.cyl(0.0205, 0.0205, 0.012, 0, 0.034, 0.093, dk, 10); }   // cocking knob on the left, ejection port, end cap
      M.box(0.0205, 0.18, 0.034, 0, -0.066, 0, K.steel);                                                    // the long straight magazine
    },
  },
  mac11: {
    len: 0.27, rear: 0.133, stockRear: 0.307, stockButt: [0, 0.02, 0.335], k: 0.72, pistol: true, stockOn: 'wirestock', parts: { supp: 'mac11_supp' },   // rear, stockRear: where the gun ends at the back, bare and with the stock (the Gunsmith's bench centres it by them); stockButt: with the stock fitted a figure holds the gun in to the shoulder by this point, not out at arm's length
    ap: { sight: [0, 0.064, 0.05], under: [0, -0.0045, -0.09], muzzle: [0, 0.04, -0.137] }, eye: [0, 0.0705, 0.4], butt: [0, 0.05, 0.5], eject: [0.018, 0.043, -0.012],
    wristR: [0.031, -0.024, 0.11], wristL: [-0.04, -0.034, 0.094], hold: [0.004, -0.106, 0.046], mag: [0, 0, 0.019], hip: [0.08, -0.118, -0.43], armsZ: 0.28,
    file: { wristR: [0.031, -0.042, 0.116], wristL: [-0.04, -0.052, 0.1], hip: [0.08, -0.136, -0.43], butt: [0, 0.027, 0.5] },
    build(P, M, hi, optic, fit) {
      const mt = K.metal, dk = K.blk;
      P.box(0.031, 0.034, 0.226, 0, 0.041, 0.01, mt); P.box(0.0345, 0.027, 0.23, 0, 0.0135, 0.01, mt);       // the box: upper and lower
      P.box(0.0305, 0.112, 0.049, 0, -0.052, 0.0265, mt, -0.089);                                           // the grip the magazine goes through
      P.cyl(0.0079, 0.0079, 0.032, 0, 0.04, -0.121, K.steel, 8);                                            // the threaded barrel stub
      P.box(0.017, 0.003, 0.066, 0, -0.04, -0.033, mt); P.box(0.017, 0.04, 0.003, 0, -0.02, -0.066, mt); P.box(0.006, 0.02, 0.006, 0, -0.016, -0.033, dk, 0.3);   // the strip guard, trigger
      if (!optic) { for (const s of [-1, 1]) P.box(0.008, 0.02, 0.003, s * 0.007, 0.066, 0.1205, mt); P.box(0.003, 0.0125, 0.006, 0, 0.064, -0.097, dk); }        // peep plate, blade
      if (hi) { P.cylY(0.0085, 0.008, 0, 0.065, -0.06, dk, 10); P.box(0.003, 0.016, 0.04, 0.0152, 0.043, -0.012, dk); P.box(0.019, 0.0045, 0.075, 0, -0.022, -0.145, K.olive, -0.95); }   // cocking knob on top, ejection port, strap
      if (fit && fit.stock === 'wirestock') { for (const s of [-1, 1]) P.cyl(0.003, 0.003, 0.19, s * 0.0125, 0.011, 0.205, mt, 6); P.box(0.03, 0.106, 0.006, 0, -0.037, 0.3035, mt); }   // the wire stock, fitted
      M.box(0.0196, 0.205, 0.032, 0, -0.1, 0.009, K.steel, -0.089);                                         // the magazine, well out below the grip
    },
  },
  usp45: {
    len: 0.21, k: 0.72, pistol: true, ap: { sight: [0, 0.05, 0.012], under: [0, -0.017, -0.105], muzzle: [0, 0.033, -0.156] }, eye: [0, 0.0575, 0.4], butt: [0, 0.05, 0.5], eject: [0.016, 0.044, -0.02],
    wristR: [0.031, -0.024, 0.11], wristL: [-0.04, -0.034, 0.094], hold: [0.004, -0.106, 0.046], mag: [0, -0.05, 0.028], hip: [0.08, -0.1, -0.41], armsZ: 0.28,
    file: { wristR: [0.031, -0.042, 0.118], wristL: [-0.04, -0.052, 0.102], hip: [0.08, -0.118, -0.41], butt: [0, 0.027, 0.5] },
    build(P, M, hi) {
      const sl = K.slide, fr = K.frame, dk = K.blk;
      P.box(0.03, 0.036, 0.2, 0, 0.032, -0.052, sl); P.box(0.027, 0.026, 0.168, 0, 0.002, -0.06, fr);        // the tall squared slide, the frame
      P.box(0.022, 0.007, 0.05, 0, -0.0135, -0.105, fr);                                                    // accessory rail
      P.box(0.032, 0.092, 0.052, 0, -0.048, 0.028, fr, -0.2);                                               // grip
      P.box(0.012, 0.006, 0.062, 0, -0.054, -0.045, fr); P.box(0.012, 0.046, 0.007, 0, -0.033, -0.078, fr); // the big squared trigger guard
      P.box(0.006, 0.022, 0.006, 0, -0.027, -0.034, dk, 0.3);                                               // trigger
      P.box(0.008, 0.022, 0.012, 0, 0.03, 0.054, dk, -0.5);                                                 // the outside hammer
      P.cyl(0.0068, 0.0068, 0.012, 0, 0.033, -0.156, K.steel, 8);                                           // barrel
      for (const s of [-1, 1]) P.box(0.005, 0.0075, 0.008, s * 0.0065, 0.0538, 0.036, dk); P.box(0.0035, 0.0075, 0.008, 0, 0.0538, -0.142, dk); // notch and post
      if (hi) {
        for (let k = 0; k < 6; k++) for (const s of [-1, 1]) P.box(0.002, 0.026, 0.004, s * 0.0152, 0.034, 0.008 + k * 0.007, dk); // slide grooves
        P.box(0.004, 0.007, 0.024, -0.0165, 0.011, 0.03, dk); P.box(0.003, 0.012, 0.03, 0.0152, 0.04, -0.03, dk);                 // control lever, ejection port
        P.box(0.0305, 0.012, 0.11, 0, 0.044, -0.097, sl); P.box(0.0335, 0.056, 0.003, 0, -0.05, 0.006, K.poly, -0.2);             // the slide's stepped nose, grip panel
      }
      M.box(0.022, 0.096, 0.034, 0, 0, 0, K.steel, -0.2); M.box(0.034, 0.011, 0.056, 0, -0.048, 0.01, dk, -0.2);                // magazine with its floor plate
    },
  },
  glock17: {
    len: 0.2, k: 0.72, pistol: true, ap: { sight: [0, 0.045, 0.012], under: [0, -0.014, -0.1], muzzle: [0, 0.031, -0.145] }, eye: [0, 0.0525, 0.4], butt: [0, 0.05, 0.5], eject: [0.014, 0.04, -0.02],
    wristR: [0.031, -0.026, 0.116], wristL: [-0.04, -0.036, 0.1], hold: [0.004, -0.106, 0.058], mag: [0, -0.05, 0.032], hip: [0.08, -0.1, -0.41], armsZ: 0.28,
    file: { wristR: [0.031, -0.042, 0.122], wristL: [-0.04, -0.052, 0.106], hip: [0.08, -0.112, -0.41], butt: [0, 0.025, 0.5] },
    build(P, M, hi) {
      const sl = K.dark, fr = K.frame, dk = K.blk;
      P.box(0.026, 0.03, 0.186, 0, 0.03, -0.048, sl); P.box(0.027, 0.024, 0.16, 0, 0.004, -0.055, fr);       // the flat-sided slide, the frame
      P.box(0.02, 0.005, 0.04, 0, -0.0105, -0.1, fr);                                                       // rail
      P.box(0.03, 0.096, 0.05, 0, -0.048, 0.032, fr, -0.38);                                                // the raked grip
      P.box(0.011, 0.005, 0.058, 0, -0.05, -0.04, fr); P.box(0.011, 0.04, 0.006, 0, -0.03, -0.07, fr, 0.2);  // trigger guard, hooked at the front
      P.box(0.006, 0.02, 0.006, 0, -0.025, -0.03, dk, 0.3);                                                 // trigger
      P.cyl(0.006, 0.006, 0.008, 0, 0.031, -0.143, K.steel, 8);
      for (const s of [-1, 1]) P.box(0.005, 0.0075, 0.007, s * 0.006, 0.0488, 0.036, dk); P.box(0.0035, 0.0075, 0.007, 0, 0.0488, -0.132, dk);
      if (hi) {
        for (let k = 0; k < 7; k++) for (const s of [-1, 1]) P.box(0.002, 0.02, 0.003, s * 0.0132, 0.03, 0.005 + k * 0.006, dk);
        P.box(0.003, 0.01, 0.028, 0.0132, 0.037, -0.03, dk); P.box(0.0315, 0.05, 0.003, 0, -0.054, 0.012, K.poly, -0.38); P.box(0.004, 0.004, 0.02, -0.0145, 0.008, -0.02, dk);
      }
      M.box(0.021, 0.098, 0.032, 0, 0, 0, K.steel, -0.38); M.box(0.031, 0.01, 0.052, 0, -0.048, 0.019, dk, -0.38);
    },
  },
};

// ---- the attachments (stand-ins), built at their attach point (P.at) pointing down the barrel ---------------------------------------
// A sight returns { cy: the height of its optical centre, eb: how far behind the attach point the eye sits,
//   ret: { w, h | r, z, mask } }: the plane that carries the reticle (which reticle it draws is the sight's own: RETICLE_KIND).
//   A muzzle device returns { adv } (metres the muzzle moves forward), a laser or light { emit: [x, y, z] }.
// The ten non-magnifying sights all have model files of their own since run 6 (tools/weapons/sights.py; a pistol's three
// are miniatures, p_<id>): the stand-ins here are only drawn until a file is in, or if it fails. They are shaped after the
// housings described in js/core/arsenal.js SIGHT_TYPES, each with a tinted window to look through.
// Nothing may stand between the eye and the window: what is behind a window stays under the line from the eye to its lower edge.
// the 2x / 2.5x Compact's stand-in (k: how much longer the 2.5x is), item 8
function compactB(P, k) {
  const dk = K.dark, mt = K.metal;
  P.box(0.03, 0.012, 0.048 + k, 0, 0.006, -0.002 - k / 2, mt); P.box(0.018, 0.016, 0.038, 0, 0.018, -0.002, dk);
  P.cyl(0.013, 0.013, 0.05 + k, 0, 0.038, 0.001 - k / 2, dk, 14); P.cyl(0.0166, 0.0158, 0.0125, 0, 0.038, 0.044, dk, 14); P.cyl(0.0163, 0.0158, 0.022, 0, 0.038, -0.038 - k, dk, 14);
  P.box(0.031, 0.029, 0.026, 0, 0.038, -0.002 - k / 2, dk); P.cylY(0.0074, 0.005, 0, 0.0565, -0.002 - k / 2, mt, 10); P.cylX(0.0074, 0.005, 0.0195, 0.038, -0.002 - k / 2, mt, 10);
  P.lens(0.0141, 0, 0.038, -0.0391 - k, true);
  return { cy: 0.038, eb: 0.107, ret: { r: 0.0145, z: 0.0372, mask: true } };
}
const ATTB = {
  compact2(P) { return compactB(P, 0); },
  compact25(P) { return compactB(P, 0.01); },
  prism4(P) {   // an eight-sided prism body on an integrated mount
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.012, 0.064, 0, 0.006, -0.002, mt); P.box(0.018, 0.012, 0.05, 0, 0.017, -0.002, dk);
    P.cyl(0.0188, 0.0188, 0.05, 0, 0.04, 0.001, dk, 8); P.cyl(0.0162, 0.0148, 0.024, 0, 0.04, 0.04, dk, 14); P.cyl(0.0185, 0.0168, 0.042, 0, 0.04, -0.05, dk, 14);
    P.box(0.012, 0.004, 0.044, 0, 0.06, -0.002, dk); P.cylY(0.007, 0.006, 0, 0.065, -0.008, mt, 10); P.cylX(0.007, 0.006, 0.024, 0.04, -0.008, mt, 10);
    P.lens(0.0164, 0, 0.04, -0.0587, true);
    return { cy: 0.04, eb: 0.111, ret: { r: 0.0152, z: 0.0392, mask: true } };
  },
  reddot_a(P) { // a round tube on a low mount, a battery box on its right side, a cap on top
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.012, 0.056, 0, 0.006, 0, mt); for (const z of [-0.016, 0.016]) P.cylX(0.006, 0.008, -0.019, 0.006, z, K.steel, 6);   // clamp, its two bolts
    P.box(0.02, 0.012, 0.04, 0, 0.016, 0, dk);                                                                                       // the saddle the tube sits in
    P.tube(0.0145, 0.0185, 0.074, 0, 0.038, 0, dk, 18); P.tube(0.0165, 0.0205, 0.01, 0, 0.038, -0.034, mt, 18); P.tube(0.0165, 0.0205, 0.008, 0, 0.038, 0.034, mt, 18);   // the tube, its front and rear rings
    P.box(0.014, 0.026, 0.034, 0.0245, 0.036, 0.002, dk); P.cylX(0.008, 0.004, 0.0335, 0.036, 0.002, K.steel, 10);                   // the battery box on the right, its cap
    P.cylY(0.007, 0.008, 0, 0.0605, 0.004, mt, 8);                                                                                   // the cap on top
    P.disc(0.0145, 0, 0.038, -0.03);
    return { cy: 0.038, eb: 0.14, ret: { r: 0.0143, z: -0.024, mask: false } };
  },
  reddot_c(P) { // a longer tube in two rings, turrets on top and on the right, a big illumination dial low on the left
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.012, 0.07, 0, 0.006, 0, mt); P.cylX(0.006, 0.008, 0.019, 0.006, 0, K.steel, 6);
    for (const z of [-0.022, 0.022]) { P.box(0.016, 0.016, 0.012, 0, 0.019, z, mt); P.tube(0.016, 0.0195, 0.012, 0, 0.042, z, mt, 18); }     // the two rings on their feet
    P.tube(0.0135, 0.016, 0.094, 0, 0.042, 0, dk, 18); P.tube(0.0155, 0.0195, 0.014, 0, 0.042, -0.046, dk, 18); P.tube(0.015, 0.0185, 0.012, 0, 0.042, 0.045, dk, 18);   // tube, objective bell, eyepiece ring
    P.cylY(0.0085, 0.014, 0, 0.065, 0, mt, 10); P.cylX(0.0085, 0.014, 0.0225, 0.042, 0, mt, 10);                                     // the two turrets
    P.cylX(0.0125, 0.012, -0.0245, 0.034, 0.014, K.poly, 14); P.cylX(0.0138, 0.004, -0.0245, 0.034, 0.014, mt, 14); P.box(0.002, 0.012, 0.002, -0.031, 0.034, 0.014, K.red);   // the dial, its knurled rim, its pointer
    P.disc(0.0135, 0, 0.042, -0.04);
    return { cy: 0.042, eb: 0.15, ret: { r: 0.0133, z: -0.032, mask: false } };
  },
  holo_b(P) { // a squat hooded housing; on its rear face, under the window, a minus and a plus button
    const dk = K.dark, mt = K.metal;
    P.box(0.034, 0.012, 0.07, 0, 0.006, 0, mt); for (const z of [-0.02, 0.02]) P.cylX(0.007, 0.008, -0.021, 0.006, z, K.steel, 6);
    P.box(0.046, 0.024, 0.076, 0, 0.024, 0.002, dk);                                                                                 // body
    for (const s of [-1, 1]) { P.box(0.013, 0.01, 0.004, s * 0.011, 0.025, 0.0405, K.poly); P.box(0.007, 0.0016, 0.0012, s * 0.011, 0.025, 0.0428, K.steel); }   // the two buttons, a bar on each
    P.box(0.0016, 0.007, 0.0012, 0.011, 0.025, 0.0428, K.steel);                                                                     // the upright of the plus
    for (const s of [-1, 1]) { P.box(0.005, 0.046, 0.03, s * 0.0245, 0.0595, -0.016, dk); P.box(0.008, 0.008, 0.03, s * 0.0215, 0.079, -0.016, dk, 0, 0, s * -0.785); }   // window posts, chamfered top corners
    P.box(0.054, 0.005, 0.03, 0, 0.083, -0.016, dk);
    P.pane(0.044, 0.04, 0, 0.0605, -0.022);
    return { cy: 0.0605, eb: 0.15, ret: { w: 0.046, h: 0.042, z: -0.016, mask: false } };
  },
  holo_c(P) { // a wide, low armoured housing: slanted wings at the sides with an angular button on each
    const dk = K.dark, mt = K.metal;
    P.box(0.04, 0.012, 0.08, 0, 0.006, 0, mt); for (const z of [-0.024, 0.024]) P.cylX(0.007, 0.008, -0.024, 0.006, z, K.steel, 6);
    P.box(0.058, 0.022, 0.084, 0, 0.023, 0.002, dk);
    for (const s of [-1, 1]) { P.box(0.008, 0.034, 0.064, s * 0.0335, 0.03, 0, dk, 0, 0, s * 0.3); P.box(0.004, 0.012, 0.016, s * 0.038, 0.026, 0.02, K.poly, 0, 0, s * 0.3); }   // wings, buttons
    for (const s of [-1, 1]) { P.box(0.0055, 0.04, 0.034, s * 0.0315, 0.054, -0.018, dk); P.box(0.01, 0.01, 0.034, s * 0.0275, 0.0705, -0.018, dk, 0, 0, s * -0.785); }
    P.box(0.066, 0.0055, 0.034, 0, 0.0735, -0.018, dk);
    P.pane(0.0575, 0.034, 0, 0.054, -0.024);
    return { cy: 0.054, eb: 0.15, ret: { w: 0.059, h: 0.035, z: -0.018, mask: false } };
  },
  holo_d(P) { // a tall hooded window standing on a riser
    const dk = K.dark, mt = K.metal;
    P.box(0.032, 0.012, 0.07, 0, 0.006, 0, mt); for (const z of [-0.02, 0.02]) P.cylX(0.007, 0.008, -0.02, 0.006, z, K.steel, 6);
    P.box(0.026, 0.022, 0.06, 0, 0.023, 0, mt); P.box(0.04, 0.02, 0.07, 0, 0.044, 0.002, dk);                                        // riser, body
    P.cylX(0.008, 0.044, 0, 0.044, 0.04, dk, 10);                                                                                    // battery housing across the back
    for (const s of [-1, 1]) P.box(0.004, 0.05, 0.05, s * 0.022, 0.078, -0.012, dk); P.box(0.048, 0.004, 0.05, 0, 0.105, -0.012, dk);   // the hood
    P.pane(0.04, 0.046, 0, 0.078, -0.028);
    return { cy: 0.078, eb: 0.15, ret: { w: 0.04, h: 0.048, z: -0.02, mask: false } };
  },
  reflex_b(P) { // a round window in a ring, a box on its left, a small post at the back of the rail
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.01, 0.05, 0, 0.005, 0, mt); P.box(0.03, 0.01, 0.022, 0, 0.014, -0.012, dk);
    P.tube(0.0155, 0.0185, 0.012, 0, 0.0365, -0.014, dk, 20);
    P.box(0.014, 0.02, 0.026, -0.0235, 0.021, -0.006, dk); P.cylX(0.005, 0.004, -0.0315, 0.022, -0.006, K.steel, 8);                 // the side box, its screw
    P.box(0.006, 0.011, 0.006, 0, 0.0155, 0.02, mt);                                                                                 // the rear rail post (low: under the line of sight)
    P.disc(0.0155, 0, 0.0365, -0.014);
    return { cy: 0.0365, eb: 0.14, ret: { r: 0.0153, z: -0.0095, mask: false } };
  },
  reflex_c(P) { // a small boxy frame around a square window, a battery lying along its right side
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.009, 0.046, 0, 0.0045, 0, mt); P.box(0.03, 0.007, 0.03, 0, 0.0125, 0.004, dk);
    for (const s of [-1, 1]) P.box(0.0035, 0.028, 0.012, s * 0.0152, 0.027, -0.016, dk); P.box(0.034, 0.0035, 0.012, 0, 0.0412, -0.016, dk);
    P.cyl(0.0062, 0.0062, 0.026, 0.0225, 0.0115, 0.002, K.steel, 10); P.cyl(0.007, 0.007, 0.004, 0.0225, 0.0115, 0.016, dk, 10);       // the battery, its cap
    P.pane(0.027, 0.0235, 0, 0.0275, -0.016);
    return { cy: 0.0275, eb: 0.14, ret: { w: 0.0275, h: 0.024, z: -0.0125, mask: false } };
  },
  holo_a(P) { // boxy body, protective hood, rectangular window, side buttons, a two-screw rail clamp
    const dk = K.dark, mt = K.metal;
    P.box(0.034, 0.012, 0.078, 0, 0.006, 0, mt); for (const z of [-0.022, 0.022]) P.cylX(0.007, 0.008, -0.021, 0.006, z, K.steel, 6);
    P.box(0.042, 0.026, 0.09, 0, 0.025, 0.004, dk); P.cylX(0.0095, 0.048, 0, 0.027, 0.052, dk, 10);        // body, battery housing across the back
    for (const s of [-1, 1]) P.box(0.004, 0.05, 0.052, s * 0.025, 0.061, -0.012, dk); P.box(0.054, 0.004, 0.052, 0, 0.088, -0.012, dk); // the hood
    for (const s of [-1, 1]) P.box(0.003, 0.046, 0.004, s * 0.0215, 0.061, -0.024, mt); P.box(0.046, 0.003, 0.004, 0, 0.083, -0.024, mt); // window frame
    for (const z of [0.012, 0.028]) P.box(0.004, 0.008, 0.01, -0.0225, 0.026, z, K.poly);                  // buttons
    P.pane(0.04, 0.042, 0, 0.061, -0.03);
    return { cy: 0.061, eb: 0.15, ret: { w: 0.042, h: 0.044, z: -0.022, mask: false } };
  },
  acog(P) {
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.02, 0.07, 0, 0.01, 0, mt); P.cylX(0.008, 0.01, -0.02, 0.01, 0.015, K.steel, 6);
    P.box(0.038, 0.042, 0.07, 0, 0.042, -0.005, dk); P.cyl(0.0185, 0.017, 0.04, 0, 0.042, 0.05, dk, 14); P.cyl(0.023, 0.019, 0.055, 0, 0.042, -0.066, dk, 14);
    P.box(0.009, 0.006, 0.06, 0, 0.066, -0.01, K.red); P.cylY(0.008, 0.012, 0, 0.069, 0.022, mt, 8);        // the light-gathering strip on top, adjuster
    P.lens(0.021, 0, 0.042, -0.0936, true);
    return { cy: 0.042, eb: 0.125, ret: { r: 0.0158, z: 0.0705, mask: true } };
  },
  scope3(P) {
    const dk = K.dark, mt = K.metal;
    for (const z of [-0.045, 0.045]) { P.box(0.028, 0.03, 0.016, 0, 0.018, z, mt); P.cyl(0.0165, 0.0165, 0.016, 0, 0.04, z, mt, 12); }
    P.cyl(0.0127, 0.0127, 0.2, 0, 0.04, -0.01, dk, 12); P.cyl(0.019, 0.019, 0.055, 0, 0.04, 0.1125, dk, 14); P.cyl(0.0127, 0.019, 0.02, 0, 0.04, 0.076, dk, 14);
    P.cyl(0.024, 0.0127, 0.03, 0, 0.04, -0.125, dk, 14); P.cyl(0.024, 0.024, 0.05, 0, 0.04, -0.165, dk, 14);
    P.cylY(0.009, 0.018, 0, 0.06, -0.008, mt, 10); P.cylX(0.009, 0.018, 0.02, 0.04, -0.008, mt, 10);       // the two adjusting turrets
    P.lens(0.022, 0, 0.04, -0.1905, true);
    return { cy: 0.04, eb: 0.2, ret: { r: 0.0172, z: 0.1405, mask: true } };
  },
  reddot_b(P) { // (its file is the open sight with one tall window) a squat body with one tall rectangular window frame
    const dk = K.dark, mt = K.metal;
    P.box(0.03, 0.01, 0.055, 0, 0.005, 0, mt); P.box(0.036, 0.022, 0.064, 0, 0.021, 0.004, dk); P.cylX(0.008, 0.01, 0.021, 0.02, 0.02, K.steel, 6);
    for (const s of [-1, 1]) P.box(0.0035, 0.04, 0.008, s * 0.0205, 0.052, -0.022, dk); P.box(0.0445, 0.0035, 0.008, 0, 0.0735, -0.022, dk);
    P.pane(0.0375, 0.038, 0, 0.052, -0.022);
    return { cy: 0.052, eb: 0.15, ret: { w: 0.0375, h: 0.038, z: -0.0205, mask: false } };
  },
  reflex_a(P) { // a small open sight: a low base and a rounded lens hood
    const dk = K.dark, mt = K.metal;
    P.box(0.028, 0.009, 0.046, 0, 0.0045, 0, mt); P.box(0.028, 0.012, 0.02, 0, 0.015, 0.012, dk);
    for (const s of [-1, 1]) P.box(0.003, 0.028, 0.006, s * 0.0135, 0.023, -0.016, dk); P.box(0.03, 0.003, 0.006, 0, 0.0385, -0.016, dk);
    P.pane(0.024, 0.027, 0, 0.0235, -0.016);
    return { cy: 0.0235, eb: 0.14, ret: { w: 0.024, h: 0.027, z: -0.0145, mask: false } };
  },
  vgrip(P) { P.box(0.026, 0.012, 0.042, 0, -0.006, 0, K.metal); P.cylY(0.0135, 0.09, 0, -0.057, 0, K.poly, 10, 0.0155); P.cylY(0.0165, 0.008, 0, -0.105, 0, K.dark, 10); return { grip: [0, -0.06, 0] }; },
  agrip(P) { P.box(0.026, 0.012, 0.1, 0, -0.006, 0, K.metal); P.box(0.028, 0.03, 0.075, 0, -0.024, 0.022, K.poly, 0.42); P.box(0.028, 0.014, 0.05, 0, -0.016, -0.03, K.poly, -0.1); return { grip: [0, -0.02, 0.01] }; },
  laser(P) { P.box(0.026, 0.024, 0.052, 0, -0.012, 0, K.dark); P.box(0.02, 0.006, 0.03, 0, -0.027, 0.004, K.metal); P.cyl(0.006, 0.006, 0.006, 0, -0.012, -0.029, K.red, 8); P.cylX(0.005, 0.006, 0.016, -0.012, 0.012, K.steel, 6); return { emit: [0, -0.012, -0.033] }; },
  light(P) { P.box(0.02, 0.01, 0.034, 0, -0.005, 0, K.metal); P.cyl(0.011, 0.011, 0.07, 0, -0.022, -0.008, K.dark, 12); P.cyl(0.0155, 0.011, 0.012, 0, -0.022, -0.049, K.dark, 12); P.cyl(0.0155, 0.0155, 0.016, 0, -0.022, -0.063, K.metal, 12); P.cyl(0.009, 0.009, 0.01, 0, -0.022, 0.032, K.poly, 8); return { emit: [0, -0.022, -0.0715], lamp: 0.0135 }; },
  fhider(P) { P.cyl(0.011, 0.011, 0.046, 0, 0, -0.023, K.dark, 10); for (let a = 0; a < 3; a++) P.box(0.0045, 0.0235, 0.03, 0, 0, -0.028, K.blk, 0, 0, (a * PI) / 3); return { adv: 0.046 }; },
  supp(P) { P.cyl(0.019, 0.019, 0.17, 0, 0, -0.085, K.dark, 14); P.cyl(0.014, 0.019, 0.012, 0, 0, -0.176, K.dark, 14); P.cyl(0.0205, 0.0205, 0.012, 0, 0, -0.012, K.metal, 14); P.cyl(0.0205, 0.0205, 0.006, 0, 0, -0.12, K.metal, 14); return { adv: 0.182 }; },
  brake(P) { P.box(0.03, 0.024, 0.056, 0, 0, -0.028, K.metal); for (const z of [-0.016, -0.04]) P.box(0.032, 0.012, 0.012, 0, 0, z, K.blk); P.cyl(0.0095, 0.0095, 0.004, 0, 0, -0.058, K.blk, 8); return { adv: 0.058 }; },
  // parts of guns that are not built yet: a plain block, so nothing is ever invisible
  bipod(P) { P.box(0.02, 0.012, 0.03, 0, -0.006, 0, K.metal); for (const s of [-1, 1]) P.box(0.008, 0.008, 0.18, s * 0.012, -0.018, -0.09, K.metal); return {}; },
};

// ---- reticles ------------------------------------------------------------------------------------------------------------------------
// ONE small shader, on a plane inside the sight; no textures. It draws the fifteen shapes of js/core/arsenal.js
// RETICLE_SHAPES (uKind is the shape's place in that list):
//   0 dot · 1 segmented ring + chevron · 2 fine dot · 3 circle + centre dot · 4 small ring of arcs + chevron ·
//   5 dashed level line + centre dot · 6 ring + cross-hair + centre dot · 7 a dot a touch bigger (the Reflex) ·
//   8 chevron + short post + two side bars · 9 open triangle + dot  (the ten non-magnifying variants: WHOLLY lit) ·
//   10 the 1.5x: a lit segmented ring round a lit chevron, over fine black stadia (a range ladder and side lines) ·
//   11 the telescopic (3x; the marksman and sniper scopes will use it): black etched lines (thick outer posts thinning
//      toward the middle, a fine centre cross-hair, mil hash marks, holdover bars below the centre) and LIT parts (the
//      centre dot, two curved arcs round the centre, a segmented outer ring) ·
//   12 the 2x compact: a fine black cross-hair open at the middle, a lit dot in a thin lit circle ·
//   13 the 4x prism: a lit chevron over a fine black cross-hair and a range ladder · 14 the 2.5x: 12 with holdover bars.
// THIN AND SMALL (item 8 of the Mega Build: the old ones were up to 10x bigger and the dot and triangle were filled
// shapes): lines about a pixel wide, a dot of about three pixels, rings a few dozen pixels across at 1920 x 1080, never a
// filled shape, a glow of at most RETICLE_SIZE.glowPx pixels. The sizes are js/core/arsenal.js RETICLE_SIZE.
// Two kinds of line. ETCHED lines are black whatever the colour. LIT (illuminated) parts carry the loadout's reticle
// colour and glow softly; they are worked out as a term of their own (`emis`, strength `aL`, brightness uGain) laid over
// everything dark, so a later night-vision pass can keep exactly that term (and raise uGain) while it treats the rest.
// Their brightness also follows the background a little (uAdapt, the shared `reticleAdapt` that js/sim/v2/fpview.js
// sets: a little dimmer over dark water, indoors and at night, full over a bright sky); a lit part is never above 1.0
// and is not tone-mapped, far under the bloom pass's threshold, so it never blooms.
// Colours (uMode, uA, uB, uBands): a solid colour; a GRADIENT that runs ACROSS the lit parts, the first colour at the top
// and the second at the bottom (along the dashed line: left to right), so both show at once on any shape; with `bands`
// the two colours repeat on a slant, blending smoothly (Candy Cane); Prismatic (uMode 1) recolours the same lines and
// dot only, one hue drifting slowly through the rainbow (RETICLES.prismatic.cycle seconds a turn) with a little spread
// across the shape, never flashing, never a filled disc; No Reticle (uMode 2) lights nothing, and a scope's etched lines stay.
// Kinds 0 to 9 are collimated like the real thing: the shape is drawn by the direction the eye looks along, measured from
// the sight's own axis, so it sits on the gun's line of sight wherever the eye is (it is on the window's plane and only
// seen through the glass; as the eye moves off the axis it slides a little against the housing: the edge parallax).
// Kinds 10 to 14 are etched on the lens (the plane's own UVs; the eye is on its axis when aiming), so they too are
// exactly on the point of aim.
export const reticleClock = { value: 0 };
/** the lit parts' brightness against the background (0.8 .. 1), shared by every reticle; js/sim/v2/fpview.js sets it */
export const reticleAdapt = { value: 1 };
// Scope shadow: where the eye is off a magnifying sight's axis, in lens radii (x right, y up). 0, 0: centred, the picture
// is whole inside its dark ring. Off the centre (the gun still coming up, swaying, kicking: js/sim/v2/fpview.js sets it)
// a dark crescent closes in from the side the eye has left. Lenses only (uMask).
export const scopeEye = { value: new THREE.Vector2() };
const RV = `varying vec3 vP; varying vec3 vF; varying vec3 vU; varying vec3 vR; varying vec2 vUv;
void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz;
  vF = normalize((modelViewMatrix * vec4(0.0, 0.0, -1.0, 0.0)).xyz); vU = normalize((modelViewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vR = normalize((modelViewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  gl_Position = projectionMatrix * mv; }`;
// the sizes (js/core/arsenal.js RETICLE_SIZE), written into the shader as GLSL floats
const glf = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(v));
const RS = Object.fromEntries(Object.entries(RETICLE_SIZE).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, glf(v)]));
const RF = `precision highp float;
uniform vec3 uA; uniform vec3 uB; uniform float uTime; uniform float uCycle; uniform float uBands; uniform float uGain; uniform float uAdapt; uniform int uKind; uniform int uMode; uniform float uMask; uniform float uTint; uniform vec2 uEye;
varying vec3 vP; varying vec3 vF; varying vec3 vU; varying vec3 vR; varying vec2 vUv;
const float TAU = 6.2831853;
vec3 rainbow(float h) { return clamp(0.56 + 0.5 * cos(TAU * (h + vec3(0.0, 0.3333, 0.6667))), 0.0, 1.0); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float box(vec2 p, vec2 h) { vec2 d = abs(p) - h; return max(d.x, d.y); }
// a ring of radius r cut into n arcs: the distance to the arcs' middle line. gap: the share of each step left open;
// turn: where the middle of an arc is, in turns from the right
float arcs(vec2 p, float r, float n, float gap, float turn) {
  float l = length(p), f = abs(fract((atan(p.y, p.x) / TAU - turn) * n + 0.5) - 0.5), da = (f - 0.5 * (1.0 - gap)) * TAU * l / n, dr = abs(l - r);
  return da > 0.0 ? length(vec2(dr, da)) : dr;
}
float chevron(vec2 p, vec2 leg) { return min(seg(p, vec2(0.0), vec2(-leg.x, -leg.y)), seg(p, vec2(0.0), vec2(leg.x, -leg.y))); }
void main() {
  // where this fragment is seen from the eye, off the sight's own axis (in tangents): the collimated reticle's own frame
  vec3 d = normalize(vP); vec2 a = vec2(dot(d, vR), dot(d, vU)) / max(dot(d, vF), 0.2);
  vec2 p = vUv * 2.0 - 1.0; float rr = length(p); bool lens = uKind >= 10;
  vec2 q = lens ? p * 0.05 : a;                                   // (a lens's edge is at 0.05)
  float px = max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))) + 1e-6;
  // where pixels are coarse (a phone's small canvas) a collimated shape is drawn larger in angle, so a ring stays a ring
  // with the target visible inside it: ${RS.pxRef} tangents a pixel or finer = its own size, up to ${RS.scMax} times
  float sc = lens ? 1.0 : clamp(px / ${RS.pxRef}, 1.0, ${RS.scMax}); q /= sc; px /= sc;
  float w = max(lens ? ${RS.lineLens} : ${RS.line}, px * ${RS.linePx}), e = max(0.00022, px * 0.5);   // half the width of a lit line, and of a fine etched one
  float dr = max(${RS.dot}, px * ${RS.dotPx});                     // a dot's radius
  float lit = 1e3, etch = 1e3, ext = 0.01, gc = 0.0, l = length(q), ax = abs(q.x), ay = abs(q.y); vec2 gax = vec2(0.0, 1.0);
  if (uKind == 0) { lit = l - dr; ext = dr; }
  else if (uKind == 1) { lit = min(arcs(q, 0.0125, 6.0, 0.3, 0.25), chevron(q, vec2(0.0042, 0.0052))) - w; ext = 0.0135; }
  else if (uKind == 2) { lit = l - max(${RS.dot} * 0.7, px * ${RS.dotPx} * 0.85); ext = 0.0008; }
  else if (uKind == 3) { lit = min(abs(l - 0.0135) - w, l - dr); ext = 0.0137; }   // a thin circle round a dot (the Holographic)
  else if (uKind == 4) { lit = min(arcs(q, 0.009, 4.0, 0.34, 0.125), chevron(q, vec2(0.0032, 0.004))) - w; ext = 0.0098; }
  else if (uKind == 5) { float wd = w * 1.3; lit = min(l - dr, min(box(vec2(ax - 0.006, q.y), vec2(0.0018, wd)), min(box(vec2(ax - 0.012, q.y), vec2(0.0025, wd)), box(vec2(ax - 0.0185, q.y), vec2(0.0018, wd)))));
    gax = vec2(-1.0, 0.0); ext = 0.0203; }
  else if (uKind == 6) { lit = min(min(abs(l - 0.0125) - w, l - dr), min(box(vec2(ax - 0.0078, q.y), vec2(0.0048, w)), box(vec2(q.x, ay - 0.0078), vec2(w, 0.0048)))); ext = 0.013; }
  else if (uKind == 7) { lit = l - dr * 1.15; ext = dr * 1.15; }   // the Reflex: one dot, a touch bigger than the Red Dot's
  else if (uKind == 8) { lit = min(chevron(q, vec2(0.0045, 0.0054)), min(seg(q, vec2(0.0, -0.0078), vec2(0.0, -0.0118)), seg(vec2(ax, q.y), vec2(0.0072, 0.0), vec2(0.0125, 0.0)))) - w; gc = -0.0055; ext = 0.0068; }
  else if (uKind == 9) { vec2 t = vec2(0.0, 0.0078), bl = vec2(-0.0072, -0.0047), br = vec2(0.0072, -0.0047);
    lit = min(min(seg(q, t, bl), seg(q, t, br)), seg(q, bl, br)) - w; lit = min(lit, l - dr); gc = 0.0015; ext = 0.0075; }
  else if (uKind == 10) {
    lit = min(arcs(q, 0.0085, 4.0, 0.28, 0.125), chevron(q, vec2(0.0034, 0.0042))) - w; ext = 0.0095;
    etch = box(q - vec2(0.0, -0.03), vec2(e, 0.015));                                                          // the stadia line below the ring
    for (int i = 1; i <= 4; i++) etch = min(etch, box(q - vec2(0.0, -0.0165 - float(i) * 0.0065), vec2(0.0085 - float(i) * 0.0014, e)));   // its rungs, narrower with range
    etch = min(etch, box(vec2(ax - 0.032, q.y), vec2(0.015, e)));                                              // level lines out to the sides
    etch = min(etch, box(vec2(abs(ax - 0.032) - 0.005, q.y), vec2(e, 0.0018))); }                              // a tick pair on each
  else if (uKind == 11) {
    etch = min(box(vec2(ax - 0.0262, q.y), vec2(0.0238, e)), box(vec2(q.x, ay - 0.0262), vec2(e, 0.0238)));     // the fine cross-hair (open at the very middle)
    float hx = mix(0.0007, 0.0026, smoothstep(0.022, 0.044, ax)), hy = mix(0.0007, 0.0026, smoothstep(0.022, 0.044, -q.y));
    etch = min(etch, max(ay - hx, 0.0215 - ax)); etch = min(etch, max(ax - hy, 0.0215 + q.y));                  // thick posts left, right and below, thinning toward the middle
    float kx = floor((ax + 0.002) / 0.004), ky = floor((q.y + 0.002) / 0.004);                                  // mil hash marks along the level line and up the top line: long, short, long ...
    etch = min(etch, max(max(abs(mod(ax + 0.002, 0.004) - 0.002) - e, ay - (mod(kx, 2.0) < 0.5 ? 0.0019 : 0.0011)), max(0.003 - ax, ax - 0.0212)));
    etch = min(etch, max(max(abs(mod(q.y + 0.002, 0.004) - 0.002) - e, ax - (mod(ky, 2.0) < 0.5 ? 0.0019 : 0.0011)), max(0.003 - q.y, q.y - 0.0212)));
    for (int i = 1; i <= 3; i++) etch = min(etch, box(q - vec2(0.0, -0.006 * float(i)), vec2(0.0014 + 0.0014 * float(i), e)));   // holdover bars below the centre, wider with range
    lit = min(l - max(0.0006, px * 1.2), min(arcs(q, 0.0092, 2.0, 0.42, 0.0), arcs(q, 0.03, 12.0, 0.34, 0.041667)) - w); ext = 0.0306; }   // centre dot, two arcs, the segmented outer ring
  else if (uKind == 12 || uKind == 14) {   // the 2x and 2.5x compact: a fine black cross-hair open at the middle, a lit dot in a thin lit circle
    etch = min(box(vec2(ax - 0.029, q.y), vec2(0.021, e)), box(vec2(q.x, ay - 0.029), vec2(e, 0.021)));
    etch = min(etch, min(box(vec2(ax - 0.046, q.y), vec2(0.004, e * 3.0)), box(vec2(q.x, ay - 0.046), vec2(e * 3.0, 0.004))));   // thicker outer ends
    if (uKind == 14) for (int i = 1; i <= 3; i++) etch = min(etch, box(q - vec2(0.0, -0.0072 - 0.0052 * float(i)), vec2(0.0016 + 0.0009 * float(i), e)));   // the 2.5x: holdover bars below
    lit = min(l - max(0.0006, px * 1.3), abs(l - 0.0068) - w); ext = 0.0072; }
  else {   // the 4x prism: a lit chevron (its tip the point of aim) over a fine black cross-hair and a range ladder
    lit = chevron(q, vec2(0.0042, 0.005)) - w * 1.2; gc = -0.0025; ext = 0.003;
    etch = min(box(vec2(ax - 0.028, q.y), vec2(0.019, e)), box(vec2(q.x, q.y - 0.028), vec2(e, 0.019)));          // level lines and the top line, clear of the chevron
    etch = min(etch, box(vec2(q.x, q.y + 0.03), vec2(e, 0.019)));                                              // the drop line below
    for (int i = 1; i <= 4; i++) etch = min(etch, box(q - vec2(0.0, -0.0105 - float(i) * 0.0068), vec2(0.0062 - float(i) * 0.0011, e)));   // its rungs, narrower with range
    etch = min(etch, min(box(vec2(ax - 0.046, q.y), vec2(0.004, e * 3.0)), box(vec2(q.x, q.y - 0.046), vec2(e * 3.0, 0.004)))); }
  // the colour of the lit parts
  float g = (dot(q, gax) - gc) / ext; vec3 col;                    // -1 .. 1 across them
  if (uMode == 1) col = rainbow((q.x * 0.6 + q.y - gc) / (ext * 5.0) - uTime / uCycle);   // Prismatic: one slow hue drift over the lines and dot (only a little spread across them)
  else if (uBands > 0.0) col = mix(uA, uB, smoothstep(0.2, 0.8, 0.5 - 0.5 * cos((q.x + q.y - gc) / ext * 1.5708 * uBands)));
  else col = mix(uB, uA, smoothstep(0.06, 0.94, clamp(g * 0.5 + 0.5, 0.0, 1.0)));
  float core = 1.0 - smoothstep(-px, px, lit);                     // the lit part itself
  float halo = ${RS.glow} * exp(-max(lit, 0.0) / px) * (1.0 - smoothstep(px * 2.0, px * ${RS.glowPx}, lit));   // its glow: never more than a few pixels
  float rim = (1.0 - smoothstep(px, px * 2.2, lit)) * 0.36;       // a thin dark edge, so it stands off a bright sky
  float aE = (1.0 - smoothstep(-px, px, etch)) * 0.94;
  if (uMode == 2) { core = 0.0; halo = 0.0; rim = 0.0; }           // No Reticle: nothing is lit (etched lines stay)
  float sh = uMask * max(smoothstep(0.7, 0.99, rr), smoothstep(0.74, 1.0, length(p + uEye)));   // a lens darkens toward its edge; scope shadow when the eye is off its axis
  float aD = max(max(sh, uTint), max(aE, rim));                    // UNDER: everything dark
  float aL = max(core, halo);                                      // OVER: the ILLUMINATED term, on its own
  vec3 emis = col * uGain * uAdapt;
  float al = aL + aD * (1.0 - aL);
  gl_FragColor = vec4((emis * aL + vec3(0.012, 0.014, 0.016) * aD * (1.0 - aL)) / max(al, 1e-4), al);
  #include <colorspace_fragment>
}`;
const RMAT = new Map();
export function reticleMaterial(kind, retId, mask) {
  const key = kind + '|' + retId + '|' + (mask ? 1 : 0); let m = RMAT.get(key); if (m) return m;
  const r = RET[retId] || RET[DEFAULT_RETICLE], cs = r.colors.length ? r.colors : ['#ff2a1f'];
  m = new THREE.ShaderMaterial({
    name: 'reticle', vertexShader: RV, fragmentShader: RF, toneMapped: false, depthTest: true, depthWrite: !!mask, transparent: !mask, side: THREE.FrontSide,
    // a scope's lens is drawn first, with the opaque parts, and writes depth: what lies behind it on the gun is then not
    // drawn, so the eye sees the world through the lens and not the inside of the tube
    blending: mask ? THREE.CustomBlending : THREE.NormalBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uA: { value: new THREE.Color(cs[0]) }, uB: { value: new THREE.Color(cs[1] || cs[0]) }, uTime: reticleClock, uCycle: { value: r.cycle || 7 }, uBands: { value: r.bands || 0 }, uGain: { value: 1 }, uAdapt: reticleAdapt,
      uKind: { value: kind }, uMode: { value: r.prismatic ? 1 : r.none ? 2 : 0 }, uMask: { value: mask ? 1 : 0 }, uTint: { value: mask ? 0.03 : 0.05 }, uEye: scopeEye },
  });
  RMAT.set(key, m); return m;
}
// ---- sight glass ----------------------------------------------------------------------------------------------------------------------
// A model file's `glass*` meshes (a window's pane, a scope's two lenses) are drawn with this in place of the file's own
// material: glass you can see through with a slight tint (the file's colour and alpha), and a thin coating that shows
// blue looking straight in and turns amber toward a grazing angle. One standard material a pane, no extra pass; the sky's
// reflection comes from the scene's environment and is left out on phones and Fast Graphics (assetTier).
const GLASS = new WeakMap();
export function sightGlass(src) {
  let m = GLASS.get(src); if (m) return m;
  m = new THREE.MeshStandardMaterial({ name: 'sightglass', color: src.color ? src.color.clone() : new THREE.Color(0x38525c), roughness: 0.05, metalness: 0, transparent: true,
    opacity: Math.min(0.6, src.opacity ?? 0.14), depthWrite: false, side: THREE.DoubleSide, envMapIntensity: assetTier() ? 0 : 1.5 });
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `
    float gF = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5);
    outgoingLight += mix(vec3(0.07, 0.16, 0.42), vec3(0.6, 0.34, 0.08), smoothstep(0.12, 0.7, gF)) * (0.035 + 0.45 * gF);
    diffuseColor.a = clamp(diffuseColor.a + 0.45 * gF, 0.0, 0.85);
    #include <opaque_fragment>`); };
  GLASS.set(src, m); return m;
}
/** the reticle kind each sight draws, by attachment id (the shader's uKind: the place of its shape in RETICLE_SHAPES) */
export const RETICLE_KIND = Object.fromEntries(ATTACHMENTS.filter((a) => a.reticle).map((a) => [a.id, RETICLE_SHAPES.indexOf(a.reticle)]));
/** how far each kind's lit parts reach from the point of aim, [across, up and down] (the shader's own units: tangents; a lens's edge is 0.05). The Gunsmith's preview sizes its picture by it. */
export const RETICLE_REACH = [[0.0012, 0.0012], [0.0135, 0.0135], [0.0012, 0.0012], [0.0137, 0.0137], [0.0098, 0.0098], [0.0203, 0.0012], [0.013, 0.013], [0.0014, 0.0014], [0.0125, 0.012], [0.0076, 0.0082], [0.05, 0.05], [0.05, 0.05], [0.05, 0.05], [0.05, 0.05], [0.05, 0.05]];

// ---- files (run 3b and later) ----------------------------------------------------------------------------------------------------------
// assets/weapons/index.json: { "guns": ["m4a1"], "att": ["holo"] }. Nothing is asked for that the list does not name, so a
// missing model costs no request. A file that arrives after a gun was built bumps `guns.version`: holders rebuild.
// NOTHING is fetched at game start (the battle behind the title screen builds marines too: their guns only note what they
// would like). The files are asked for at the first real need, `guns.need()`: the player is a marine (fpview.js), the
// Hangar shows a marine or the Gunsmith's bench (menus.js), or a marine is drawn near the camera once the player has
// deployed in any unit (`guns.live`; human.js). Then: the list, and the files of the guns and parts actually built.
// Until a file is here the stand-in is drawn, and it stays if the file fails. Files asked for together arrive as ONE
// change of `guns.version`, so figures rebuild once.
// Phones and Fast Graphics take the copies in assets/weapons/m/ (half-size textures; tools/mobile/build.py).
// small parts a gun file may carry as objects of their own (`cock_lod0`, `cock_lod1`: the MP5's cocking handle; `charge`:
// the MPX's charging handle; `bolt`: the bolt in its ejection port), near and mid levels. They are drawn where they are
// modelled: nothing moves them yet (the M4A1 moves nothing but its magazine either); `userData.parts` hands them out.
export const OWN_PARTS = ['cock', 'charge', 'bolt'];
const FILES = { guns: new Map(), att: new Map() }, ASKED = { guns: new Set(), att: new Set() }, NOTED = [], ROOT = new URL('../../../', import.meta.url).href, LISTEN = [];
let loader = null, listP = null, pending = 0, arrived = 0, waiters = [];
const index = () => listP || (listP = (typeof fetch === 'function' && typeof document !== 'undefined' ? fetch(ROOT + 'assets/weapons/index.json').then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null)));
// a loaded file, taken apart once: its detail levels ({ body, mag, irons } meshes), the ap_* points, the reticle plane, loose
// meshes (window glass). Meshes named <id>_lod<n>, mag_lod<n>, irons_lod<n> (docs/WEAPONS.md).
function parse(scene) {
  scene.updateMatrixWorld(true);
  const rec = { lods: [], ap: {}, k: {}, props: {}, reticle: null, extras: [] };
  scene.traverse((o) => {
    const nm = o.name.replace(/_\d+$/, '');   // (the loader adds _1 to a name it has met before)
    if (o.isMesh) {
      for (const k of ['map', 'normalMap', 'aoMap']) { const t = o.material[k]; if (t) t.anisotropy = 4; }
      const m = /^(.*?)_lod(\d)$/.exec(nm);
      if (nm === 'reticle') rec.reticle = o;
      else if (m) { const L = rec.lods[+m[2]] || (rec.lods[+m[2]] = {}); L[m[1] === 'mag' || m[1] === 'irons' || m[1] === 'stock' || m[1] === 'hider' || OWN_PARTS.includes(m[1]) ? m[1] : 'body'] = o; }   // (stock: a stock that moves, the SMGs'; hider: a fixed flash hider, drawn while the muzzle slot is empty)
      else if (nm === 'mag' || nm === 'irons') { for (let l = 0; l < 3; l++) { const L = rec.lods[l] || (rec.lods[l] = {}); if (!L[nm]) L[nm] = o; } }
      else rec.extras.push(o);
    } else if (/^ap_/.test(nm)) { const k = nm.slice(3); rec.ap[k] = o.getWorldPosition(new THREE.Vector3()); rec.k[k] = o.getWorldScale(_v).x || 1; rec.props[k] = o.userData || {}; }
  });
  if (!rec.lods.some((L) => L && L.body)) { const L = rec.lods[0] || (rec.lods[0] = {}); L.body = rec.extras.shift(); }   // (a file without _lod names is used whole)
  return rec;
}
async function loadFile(kind, id) {
  if (!loader) { const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/loaders/DRACOLoader.js')]); const d = new DRACOLoader(); d.setDecoderPath(ROOT + 'vendor/three/addons/libs/draco/gltf/'); d.setDecoderConfig({ type: typeof WebAssembly === 'object' ? 'wasm' : 'js' }); loader = new GLTFLoader(); loader.setDRACOLoader(d); }
  const g = await loader.loadAsync(`${ROOT}assets/weapons/${assetTier() ? assetTier() + '/' : ''}${kind === 'att' ? 'att/' : ''}${id}.glb`); FILES[kind].set(id, parse(g.scene)); arrived++;
  if (guns.warm) for (const k in FILES[kind].get(id).lods) { const L = FILES[kind].get(id).lods[k]; if (L && L.body) { guns.warm(L.body.material); break; } }
}
function want(kind, id) {
  if (ASKED[kind].has(id)) return; ASKED[kind].add(id);
  if (!guns.open) { NOTED.push([kind, id]); return; }   // (noted: asked for at the first real need)
  pending++;
  index().then((list) => (list && (list[kind] || []).includes(id) ? loadFile(kind, id) : null)).catch((e) => console.warn((kind === 'att' ? 'attachment' : 'gun') + ' model not loaded: ' + id + ' (' + e.message + ')')).then(() => {
    if (--pending > 0) return;
    if (arrived) { arrived = 0; guns.version++; for (const fn of LISTEN) { try { fn(); } catch (e) { console.warn(e); } } }
    const w = waiters; waiters = []; for (const fn of w) fn();
  });
}
export const guns = {
  version: 0,
  open: false,                                   // files may be fetched (after the first need())
  live: false,                                   // the player has deployed in some unit this session (fpview.js sets it)
  /** the first real need of a gun model: from now on files are fetched, starting with every gun built so far */
  need() { if (this.open) return; this.open = true; for (const [kind, id] of NOTED.splice(0)) { ASKED[kind].delete(id); want(kind, id); } },
  warm: null,                                    // (material) => void: set by the game to send a new file's textures to the graphics card ahead of its first frame
  onLoad(fn) { LISTEN.push(fn); },                // fn() after files have arrived (version has changed): rebuild what holds a gun
  /** resolves when nothing asked for is still on its way */
  get ready() { return pending ? new Promise((res) => waiters.push(res)) : Promise.resolve(); },
  /** ask for files ahead of need: guns.preload(['m4a1'], ['holo']) */
  preload(gunIds = [], attIds = []) { this.need(); for (const id of gunIds) want('guns', id); for (const id of attIds) want('att', id); return this.ready; },
  hasFile(kind, id) { return FILES[kind].has(id); },
  // A figure's gun at the mid and far levels is ONE mesh (see mergedGeometry below). setMerge(false) puts every part back
  // as its own mesh and rebuilds what holds a gun: for measuring what the merge saves, nothing else.
  merge: true,
  setMerge(on) { this.merge = !!on; this.version++; for (const fn of LISTEN) { try { fn(); } catch (e) { console.warn(e); } } },
  /** hand a loaded glTF scene in directly, in place of a fetch (the file check: tools/tests/gunfiles.node.mjs) */
  adopt(kind, id, scene) { FILES[kind].set(id, parse(scene)); ASKED[kind].add(id); this.version++; for (const fn of LISTEN) fn(); },
};
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
// the detail level of a file nearest the one asked for (the small files may lack one)
function pick(rec, lod) { for (let l = lod; l >= 0; l--) if (rec.lods[l] && rec.lods[l].body) return rec.lods[l]; for (let l = lod + 1; l < 3; l++) if (rec.lods[l] && rec.lods[l].body) return rec.lods[l]; return {}; }
const meshOfFile = (src, shadow) => { const m = new THREE.Mesh(src.geometry, src.material); m.name = src.name; m.castShadow = shadow; src.matrixWorld.decompose(m.position, m.quaternion, m.scale); return m; };

// ---- one mesh for a figure's gun --------------------------------------------------------------------------------------------------------
// From a file, a gun is its body, its magazine, its iron sights and up to three fitted parts, each with its own texture
// set: five or six draw calls a marine. Seen from across a deck that is waste, so for a figure (never the player's own
// first-person gun, never the near level, where the magazine comes out in a reload) the parts are welded into one geometry
// drawn with the stand-ins' vertex-colour material: each vertex takes the colour its file's texture has there (base colour,
// a little darker where the baked occlusion is). One draw call a gun, and every merged gun shares one material. Kept per gun + fit + level.
const SAMPLE = new WeakMap(), MERGED = new Map(), _n3 = new THREE.Matrix3(), SN = 96;
function sampler(mat) {   // a file material's base colour at SN x SN, linear, or null (no picture to read: under Node)
  if (!mat) return null; let t = SAMPLE.get(mat); if (t !== undefined) return t; t = null;
  const img = mat.map && mat.map.image;
  if (img && typeof document !== 'undefined') try {
    const cv = document.createElement('canvas'); cv.width = cv.height = SN; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.imageSmoothingQuality = 'high';
    cx.drawImage(img, 0, 0, SN, SN); const d = cx.getImageData(0, 0, SN, SN).data, ai = mat.aoMap && mat.aoMap.image; let ao = null;
    if (ai) { cx.clearRect(0, 0, SN, SN); cx.drawImage(ai, 0, 0, SN, SN); ao = cx.getImageData(0, 0, SN, SN).data; }
    t = new Float32Array(SN * SN * 3);
    // (occlusion is the red of the occlusion-roughness-metal picture, metal its blue. The shared material is 45% metal, which
    // dims a plastic's own colour: plastic is lifted to make up for it, so an olive stock stays olive)
    for (let i = 0; i < SN * SN; i++) { const k = ao ? (0.7 + 0.3 * ao[i * 4] / 255) * (1.82 - 0.82 * ao[i * 4 + 2] / 255) : 1; for (let c = 0; c < 3; c++) t[i * 3 + c] = Math.pow(d[i * 4 + c] / 255, 2.2) * k; }
  } catch { t = null; }
  SAMPLE.set(mat, t); return t;
}
// parts: [{ src: a file's Mesh, m: Matrix4 or null (where an attachment sits on the gun) }]
function mergedGeometry(key, parts) {
  let g = MERGED.get(key); if (g) return g;
  let nv = 0, ni = 0; for (const p of parts) { const sg = p.src.geometry; nv += sg.attributes.position.count; ni += sg.index ? sg.index.count : sg.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), ix = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v0 = 0, i0 = 0;
  for (const p of parts) {
    const sg = p.src.geometry, pos = sg.attributes.position, nor = sg.attributes.normal, uv = sg.attributes.uv, t = sampler(p.src.material), n = pos.count;
    _m.copy(p.src.matrixWorld); if (p.m) _m.premultiply(p.m); _n3.getNormalMatrix(_m);
    for (let i = 0; i < n; i++) {
      const o = (v0 + i) * 3; _v.fromBufferAttribute(pos, i).applyMatrix4(_m); P[o] = _v.x; P[o + 1] = _v.y; P[o + 2] = _v.z;
      if (nor) _v.fromBufferAttribute(nor, i).applyMatrix3(_n3).normalize(); else _v.set(0, 1, 0); N[o] = _v.x; N[o + 1] = _v.y; N[o + 2] = _v.z;
      if (t && uv) { const a = (Math.min(SN - 1, Math.max(0, Math.floor(uv.getY(i) * SN))) * SN + Math.min(SN - 1, Math.max(0, Math.floor(uv.getX(i) * SN)))) * 3; C[o] = t[a]; C[o + 1] = t[a + 1]; C[o + 2] = t[a + 2]; }
      else C[o] = C[o + 1] = C[o + 2] = 0.03;
    }
    if (sg.index) { const a = sg.index.array; for (let i = 0; i < a.length; i++) ix[i0 + i] = a[i] + v0; i0 += a.length; } else { for (let i = 0; i < n; i++) ix[i0 + i] = v0 + i; i0 += n; }
    v0 += n;
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(ix, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  MERGED.set(key, g); if (MERGED.size > 160) { const k0 = MERGED.keys().next().value; MERGED.get(k0).dispose(); MERGED.delete(k0); }
  return g;
}

// ---- putting a gun together ----------------------------------------------------------------------------------------------------------
// The left hand's hold: the wrist for a palm pressed on `c` from below-left (the same hand pose human.js uses on a handguard).
const QGL = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -0.75)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.45, PI / 2, 'YXZ')));
const HN = new THREE.Vector3(1, 0, 0).applyQuaternion(QGL), HF = new THREE.Vector3(0, -1, 0).applyQuaternion(QGL);
const wristFor = (c) => new THREE.Vector3(c[0], c[1], c[2]).addScaledVector(HN, -0.044).addScaledVector(HF, -0.076);
// The same hold turned about the barrel by `turn` radians, so the palm comes up from underneath (a handguard cradled in the
// hand; a vertical grip is taken from the side, turn 0): { w: the wrist, q: the hand's turn in the gun's frame }.
const CRADLE = new Map();
function cradle(c, turn) {
  let k = CRADLE.get(turn); if (!k) { const rz = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, turn)); k = { q: rz.clone().multiply(QGL), n: HN.clone().applyQuaternion(rz), f: HF.clone().applyQuaternion(rz) }; CRADLE.set(turn, k); }
  return { w: new THREE.Vector3(c[0], c[1], c[2]).addScaledVector(k.n, -0.044).addScaledVector(k.f, -0.076), q: k.q };
}
// A vertical grip in the fist: the hand upright (thumb side up), the palm on the grip's left side, the fingers going forward
// round its front; the wrist behind and left of it. c: the middle of the grip.
const QVG = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.35, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2, 0, 0)));
const vgripWrist = (c) => new THREE.Vector3(c[0], c[1], c[2]).sub(new THREE.Vector3(0.027, -0.09, 0).applyQuaternion(QVG));
const GEO = new Map(); // gun id | fit | lod -> { body, mag, att, info }
// pistol-sized files of the parts the rifles also take: assets/weapons/att/p_<id>.glb (the sights have one size).
// A sight variant is drawn from the file its arsenal entry names (Holo A: holo, Reflex A: reflex, Red Dot B: cobra); a
// variant that names none asks for a file of its own id, which index.json does not list yet: its stand-in is drawn.
// A pistol's three sights are miniatures of their own too (run 6: p_reflex_a, p_reflex_c, p_reddot_b, flush on the slide);
// on a rifle each sight variant is drawn from a file of its own id (holo_a.glb ... reddot_c.glb: all ten are made, run 6).
// OWN_FILES: the three whose arsenal entries still name an old file (holo, reflex, cobra: those files are gone).
export const OWN_FILES = new Set(['holo_a', 'reflex_a', 'reddot_b']);
const PISTOL_PARTS = { laser: 'p_laser', light: 'p_light', supp: 'p_supp', brake: 'p_brake', reflex_a: 'p_reflex_a', reflex_c: 'p_reflex_c', reddot_b: 'p_reddot_b' }, partFile = (D, a) => (D.parts && D.parts[a]) || (D.pistol && PISTOL_PARTS[a]) || (OWN_FILES.has(a) ? a : (ATT[a] && ATT[a].file) || a);
/** attachments a gun draws from a file of its own: { gun id: { attachment id: file id } } (the MAC-11's two-stage suppressor) */
export const GUN_PARTS = Object.fromEntries(Object.entries(MODELS).filter(([, D]) => D.parts).map(([id, D]) => [id, D.parts]));
/** a stock that is drawn only when it is fitted: { gun id: the stock part that shows it } (the MAC-11's wire stock) */
export const STOCK_ON = Object.fromEntries(Object.entries(MODELS).filter(([, D]) => D.stockOn).map(([id, D]) => [id, D.stockOn]));
const QE = (x, y, z, o = 'XYZ') => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, o));
// A pistol in two hands: both palms on the sides of the grip, the hands lying along the barrel and tipped down by the
// grip's rake (the firing hand high under the tang, the other wrapped over its fingers), thumbs forward along the frame.
// (wrist run, 4 Dec 2026: the support hand turned 22 degrees more toward the grip about both other axes (l: y 0.12 -> 0.5,
// z 0 -> 0.4) and the shoulders held 28 cm behind the eyes (armsZ, was 5 cm), so both forearms come in straight behind the
// gun: the firing wrist had been bent 88 degrees sideways and the support wrist 134 back, past what a wrist can do.)
MODELS.usp45.hand = { r: QE(1.29, 0, 0), l: QE(1.0, 0.5, 0.4), thumb: [-0.55, 0, 0] };
MODELS.glock17.hand = { r: QE(1.2, 0, 0), l: QE(0.92, 0.5, 0.4), thumb: [-0.55, 0, 0] };
MODELS.tec9.hand = { r: QE(1.27, 0, 0), l: QE(0.98, 0.5, 0.4), thumb: [-0.55, 0, 0] };    // (its grip leans 13 degrees: between the two pistols')
MODELS.mac11.hand = { r: QE(1.34, 0, 0), l: QE(1.05, 0.5, 0.4), thumb: [-0.55, 0, 0] };   // (a nearly upright grip: 5 degrees)
const fitKey = (f) => Object.keys(f).sort().map((k) => k + '=' + f[k]).join(',');
const BEAM = { geo: null, mat: null, dot: null, dotMat: null, lampMat: null, glowMat: null };
function shared() {
  if (BEAM.geo) return BEAM;
  BEAM.geo = new THREE.BoxGeometry(0.0022, 0.0022, 1); BEAM.geo.translate(0, 0, -0.5);
  BEAM.mat = new THREE.MeshBasicMaterial({ name: 'laser', color: 0xff2010, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  BEAM.dot = new THREE.CircleGeometry(1, 12); BEAM.dotMat = new THREE.MeshBasicMaterial({ name: 'laserdot', color: 0xff3020, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false });
  BEAM.lampMat = new THREE.MeshBasicMaterial({ name: 'lamp', color: 0xfff4d8, toneMapped: false });
  BEAM.cone = new THREE.ConeGeometry(0.5, 1, 14, 1, true); BEAM.cone.translate(0, -0.5, 0);
  BEAM.glowMat = new THREE.MeshBasicMaterial({ name: 'lampglow', color: 0xfff0c8, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  return BEAM;
}

function geometry(id, fit, lod) {
  const key = id + '|' + fitKey(fit) + '|' + lod + '|' + guns.version; let g = GEO.get(key); if (g) return g;
  const D = MODELS[id] || MODELS.m4a1, file = FILES.guns.get(id), k = D.k, optic = !!fit.sight;
  const info = { muzzle: V(D.ap.muzzle), eye: V(D.eye), zoom: 1, ret: null, emit: null, lamp: 0, hold: D.hold, fileAtt: [] };
  // attach points: from the file's ap_* nodes when there is one, else the table above
  // (a part's size: a file part is real size, times any scale its ap_ node carries; a stand-in part is built at the gun's k,
  // 0.72 on a pistol, unless the node says otherwise)
  const ap = { sight: V(D.ap.sight), under: V(D.ap.under), muzzle: V(D.ap.muzzle) }, kf = { sight: 1, under: 1, muzzle: 1 }, ks = { sight: k, under: k, muzzle: k };
  if (file) { for (const s in ap) if (file.ap[s]) { ap[s].copy(file.ap[s]); const n = file.k[s] || 1; kf[s] = n; if (Math.abs(n - 1) > 1e-4) ks[s] = n; } if (file.ap.eye) info.eye.copy(file.ap.eye); info.muzzle.copy(ap.muzzle);
    info.apMag = file.ap.mag || null; info.eject = file.ap.eject || null; if (file.ap.grip_l) info.hold = file.ap.grip_l.toArray();
    // (hands run 3) the firing hand's grip point: the file's ap_grip_r node (its position the right wrist, in the gun's frame)
    // when the file marks it fitted (extras grip: 1); else the typed MODELS numbers. The hand's turn stays typed (fpview QGRIP_R)
    if (file.ap.grip_r && file.props.grip_r && file.props.grip_r.grip) { info.gripR = file.ap.grip_r.clone(); } }
  // a retractable stock pushed in (the `collapsed` part of the stock slot): how far forward the stock sits
  info.stockZ = fit.stock === 'collapsed' && D.stockIn ? (file && file.ap.stockin ? file.ap.stockin.z : -D.stockIn) : 0;
  let body = null, mag = null;
  if (!file) {
    const P = new Parts(), M = new Parts();
    if (lod >= 2) { P.box(0.04, D.pistol ? 0.04 : 0.09, D.len * 0.55, 0, 0.03, D.pistol ? -0.05 : 0.02, K.metal); if (!D.pistol) { P.box(0.02, 0.02, D.len * 0.45, 0, 0.04, -D.len * 0.42, K.metal); M.box(0.026, 0.16, 0.06, 0, -0.08, 0, K.poly); } else P.box(0.03, 0.1, 0.045, 0, -0.05, 0.03, K.frame); }
    else D.build(P, M, lod === 0, optic, fit);
    body = P.finish(); mag = M.empty ? null : M.finish();
  }
  // the attachments: a file when there is one (placed by the caller), else the stand-in, all gathered into one mesh
  const A = new Parts();
  for (const slot of ['sight', 'under', 'muzzle']) {
    const a = fit[slot]; if (!a || !ap[slot]) continue; const p = ap[slot], fid = partFile(D, a), f = FILES.att.get(fid), apk = f ? kf[slot] : ks[slot];
    let r = null;
    if (f) { info.fileAtt.push({ id: a, file: fid, slot, pos: p.clone(), k: apk }); const rd = (n) => (f.ap[n] ? f.ap[n].toArray() : null);
      const ey = rd('eye'), em = rd('emit'), mz = rd('muzzle'), gl = rd('grip_l'); r = { cy: ey ? ey[1] : 0.05, eb: ey ? ey[2] : 0.15, emit: em, lamp: em ? +f.props.emit.lamp || 0 : 0, adv: mz ? -mz[2] : 0, grip: gl, file: true }; }
    else if (lod < 2) { A.at(p.x, p.y, p.z, apk); r = (ATTB[a] || ATTB.bipod)(A) || {}; }
    else r = {};
    if (slot === 'sight' && r.cy !== undefined) {
      info.eye.set(0, p.y + r.cy * apk, D.pistol ? info.eye.z : p.z + r.eb * apk); info.zoom = ATT[a].zoom || 1;
      if (r.ret) info.ret = { ...r.ret, kind: RETICLE_KIND[a] ?? 0, x: 0, y: p.y + r.cy * apk, z: p.z + r.ret.z * apk, k: apk };
    }
    if (r.adv) info.muzzle.set(p.x, p.y, p.z - r.adv * apk);
    if (r.emit) { info.emit = new THREE.Vector3(p.x + r.emit[0] * apk, p.y + r.emit[1] * apk, p.z + r.emit[2] * apk); info.lamp = (r.lamp || 0) * apk; info.light = !!ATT[a].light; info.laser = !!ATT[a].laser; }
    if (r.grip) info.hold = [p.x + r.grip[0] * apk, p.y + r.grip[1] * apk, p.z + r.grip[2] * apk];
  }
  g = { body, mag, att: A.empty ? null : A.finish(), info, tris: (body ? body.tris : 0) + (mag ? mag.tris : 0) + A.tris };
  GEO.set(key, g); if (GEO.size > 400) GEO.delete(GEO.keys().next().value);   // (80 ways to fit a rifle x 3 detail levels; a crew's mix is drawn from them)
  return g;
}

export function buildGun(id, fit, o = {}) {
  if (!GUN[id]) id = 'm4a1';
  if (o.skin) { const sk = o.skin; return dressGun(buildGun(id, fit, { ...o, skin: null }), sk, o); }   // a weapon skin (item 13): js/units/v2/skinlook.js
  try { return assemble(id, fit, o); } catch (e) {
    // a model file the code cannot put together: it is given up for good (its stand-in is drawn), and says so once.
    // Which file? The fitted parts' files are taken away first; if that does not help they come back and the gun's goes.
    const D = MODELS[id] || MODELS.m4a1, parts = Object.values(cleanFit(id, fit)).map((a) => partFile(D, a)).filter((a) => FILES.att.has(a)).map((a) => [a, FILES.att.get(a)]), had = FILES.guns.has(id);
    if (!had && !parts.length) throw e;
    const drop = (gun, att) => { if (gun) FILES.guns.delete(id); for (const [a, rec] of parts) { if (att) FILES.att.delete(a); else FILES.att.set(a, rec); } guns.version++; };
    const say = (what) => console.warn('gun model file not usable, the stand-in is drawn: ' + what.join(', ') + ' (' + e.message + ')');
    const names = parts.map((p) => p[0]);
    if (parts.length) { drop(false, true); try { const r = assemble(id, fit, o); say(names); return r; } catch { /* not the parts alone */ } }
    if (had) { drop(true, false); try { const r = assemble(id, fit, o); say([id]); return r; } catch { /* both */ } }
    drop(had, true); say([id, ...names]); return assemble(id, fit, o);
  }
}
function assemble(id, fit, o) {
  const lod = Math.min(2, Math.max(0, o.lod | 0)), f = cleanFit(id, fit), D = MODELS[id] || MODELS.m4a1, G = geometry(id, f, lod), I = G.info, r = new THREE.Group(), file = FILES.guns.get(id);
  r.name = 'gun_' + id;
  want('guns', id); for (const s in f) if (f[s] && ATT[f[s]]) want('att', partFile(D, f[s]));
  let mag = null, reticle = null; const own = {}, stockOn = !D.stockOn || f.stock === D.stockOn;   // (a stock drawn only when it is fitted: the MAC-11's)
  const merged = !!file && !o.fp && lod >= 1 && guns.merge;   // a figure's gun at the mid and far levels: one mesh
  if (merged) {
    const L = pick(file, lod), parts = []; if (L.body) parts.push({ src: L.body, m: null }); if (L.irons && !f.sight) parts.push({ src: L.irons, m: null }); if (L.mag) parts.push({ src: L.mag, m: null }); if (L.hider && !f.muzzle) parts.push({ src: L.hider, m: null });
    if (L.stock && stockOn) parts.push({ src: L.stock, m: I.stockZ ? new THREE.Matrix4().makeTranslation(0, 0, I.stockZ) : null });
    for (const k of OWN_PARTS) if (L[k]) parts.push({ src: L[k], m: null });
    if (lod < 2) for (const a of I.fileAtt) { const La = pick(FILES.att.get(a.file), 1); if (La.body) parts.push({ src: La.body, m: new THREE.Matrix4().compose(a.pos, _q.identity(), new THREE.Vector3(a.k, a.k, a.k)) }); }
    const mm = new THREE.Mesh(mergedGeometry(id + '|' + fitKey(f) + '|' + lod + '|' + guns.version + '|' + (assetTier() || ''), parts), kit.rifle()); mm.name = id + '_lod' + lod; mm.castShadow = lod < 2; r.add(mm);
    mag = new THREE.Object3D(); mag.name = 'mag'; r.add(mag);   // (the magazine is part of the one mesh: it stays in the gun through a reload seen from this far)
  } else if (file) { // the file: one detail level, its magazine free to move, its iron sights taken off under an optic
    const L = pick(file, lod); if (L.body) r.add(meshOfFile(L.body, lod < 2)); if (L.irons && !f.sight) r.add(meshOfFile(L.irons, lod < 1)); if (L.hider && !f.muzzle) r.add(meshOfFile(L.hider, lod < 2));   // (the A2 flash hider: a muzzle device fitted takes its place on the threads)
    if (L.stock && stockOn) { const st = meshOfFile(L.stock, lod < 2); st.position.z += I.stockZ; r.add(st); }   // the stock: drawn out, or pushed in
    for (const k of OWN_PARTS) if (L[k]) { const pm = meshOfFile(L[k], false); own[k] = pm; r.add(pm); }
    mag = L.mag ? meshOfFile(L.mag, lod < 1) : new THREE.Object3D(); mag.name = 'mag'; r.add(mag);
  } else {
    r.add(meshOf(G.body, lod));
    mag = G.mag ? meshOf(G.mag, lod) : new THREE.Object3D(); mag.castShadow = lod < 1; mag.position.set(D.mag[0], D.mag[1], D.mag[2]); r.add(mag);
  }
  if (G.att) r.add(meshOf(G.att, lod));
  if (lod < 2 && !merged) for (const a of I.fileAtt) {
    const rec = FILES.att.get(a.file), L = pick(rec, Math.min(lod, 1)), c = new THREE.Group(); c.name = 'att_' + a.id; c.position.copy(a.pos); c.scale.setScalar(a.k);
    if (L.body) c.add(meshOfFile(L.body, lod < 1));
    for (const e of rec.extras) { const g = meshOfFile(e, false); if (/^glass/.test(g.name)) { g.material = sightGlass(e.material); g.renderOrder = 5; } c.add(g); }   // (glass is drawn before the reticle that shows through it)
    // the reticle plane (first person only: nobody else can see into a sight); a scope's lens is drawn first and hides the gun behind it
    if (rec.reticle && o.fp) { const mask = !!rec.reticle.userData.mask, rp = meshOfFile(rec.reticle, false); rp.material = reticleMaterial(RETICLE_KIND[a.id] ?? 0, o.ret || DEFAULT_RETICLE, mask); rp.renderOrder = mask ? -10 : 6; rp.frustumCulled = false; rp.name = 'reticle'; c.add(rp); reticle = rp; }
    r.add(c);
  }
  // a stand-in sight's reticle
  if (o.fp && I.ret) {
    const t = I.ret, geo = t.r ? new THREE.CircleGeometry(t.r * t.k, 40) : new THREE.PlaneGeometry(t.w * t.k, t.h * t.k);
    reticle = new THREE.Mesh(geo, reticleMaterial(t.kind, o.ret || DEFAULT_RETICLE, t.mask)); reticle.position.set(t.x, t.y, t.z); reticle.renderOrder = t.mask ? -10 : 6; reticle.frustumCulled = false; reticle.name = 'reticle'; r.add(reticle);
  }
  // the laser's beam and dot, the flashlight's lit lens and glow
  let beam = null, lamp = null;
  if (I.emit && lod < 2) {
    const S = shared();
    if (I.laser) {
      beam = new THREE.Mesh(S.geo, S.mat); beam.position.copy(I.emit); beam.scale.z = o.fp ? 7.5 : 30; beam.frustumCulled = false; beam.renderOrder = 7; beam.name = 'laser'; r.add(beam);
      if (o.fp) { const dot = new THREE.Mesh(S.dot, S.dotMat); dot.position.set(I.emit.x * 0.2, I.emit.y * 0.2 + I.eye.y * 0.8, -7.4); dot.scale.setScalar(0.012); dot.renderOrder = 8; dot.frustumCulled = false; beam.userData.dot = dot; r.add(dot); }
    }
    if (I.light) {
      lamp = new THREE.Mesh(S.dot, S.lampMat); lamp.position.copy(I.emit); lamp.rotation.y = PI; lamp.scale.setScalar(I.lamp || 0.012); lamp.visible = false; lamp.name = 'lamp'; r.add(lamp);
      // seen from outside: a short cone of glare in front of the lens (the real light is the player's alone, js/sim/v2/fpview.js)
      if (!o.fp) { const glow = new THREE.Mesh(S.cone, S.glowMat); glow.position.copy(I.emit); glow.rotation.x = PI / 2; glow.scale.set(0.9, 2.2, 0.9); glow.renderOrder = 7; glow.visible = false; glow.name = 'lampglow'; lamp.userData.glow = glow; r.add(glow); }
    }
  }
  // where the hands go: numbers that live with the model (the file's own when the file is drawn). A pistol is held in two
  // hands its own way: both wrists and the hands' turn are given (hand); a long gun's left hand presses on its handguard or grip
  const N = file && D.file ? D.file : D, wl = N.wristL || D.wristL, turn = !wl && f.under !== 'vgrip' ? N.cradle || 0 : 0,
    hp = N.back && ATT[f.under] && (ATT[f.under].laser || ATT[f.under].light) ? [I.hold[0], I.hold[1], I.hold[2] + N.back] : I.hold,   // a laser or flashlight hangs where the hand would hold: the hand moves back
    cr = turn ? cradle(hp, turn) : null, vg = !wl && f.under === 'vgrip', hold = wl ? V(wl) : vg ? vgripWrist(hp) : cr ? cr.w : wristFor(hp), mp = file && mag.parent ? mag.position.clone() : V(D.mag), hm = I.apMag || mp;   // hm: where the hand finds the magazine
  const hand = D.hand || null;
  r.userData = {
    id, fit: f, mag, magPos: mp, butt: D.stockButt && D.stockOn && f.stock === D.stockOn ? V(D.stockButt) : V(N.butt || D.butt).setZ((N.butt || D.butt)[2] + I.stockZ), stockZ: I.stockZ, parts: own, muzzle: I.muzzle.clone(), eject: I.eject || V(D.eject), sight: I.eye.clone(), wristR: I.gripR ? I.gripR.clone() : V(N.wristR || D.wristR), wristL: hold,
    handR: hand ? hand.r : null, handL: hand ? hand.l : vg ? QVG : cr ? cr.q : null, thumb: hand ? hand.thumb : null,
    // the reload: the left wrist goes from its hold to the magazine, down to a pouch on the belt and back (offsets from the hold)
    rl: { hold: [hm.x - 0.046 - hold.x, hm.y - 0.166 - hold.y, hm.z + 0.011 - hold.z], pouch: [-0.15 - hold.x, -0.426 - hold.y, 0.068 - hold.z] },
    eye: I.eye.clone(), zoom: I.zoom, hip: V(N.hip || D.hip), pistol: !!D.pistol, armsZ: D.armsZ, len: D.len, rearZ: D.rear === undefined ? null : D.stockOn && f.stock === D.stockOn ? D.stockRear : D.rear, emit: I.emit ? I.emit.clone() : null, beam, lamp, reticle, tris: G.tris,
  };
  // palmTurn [x, y, z] (radians, applied z, y, x in the gun's frame; MODELS or its file entry): the support hand turned about the
  // middle of its own palm, so the palm stays on the handguard while the wrist comes straight from the forearm (wrist run)
  const pt = N.palmTurn || D.palmTurn, U = r.userData;
  if (pt && !hand && !vg) {
    const q0 = U.handL || QGL, rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(pt[0], pt[1], pt[2], 'ZYX')), pm = new THREE.Vector3(-WRIST.palm[0], WRIST.palm[1], WRIST.palm[2]).applyQuaternion(q0).add(hold), w0 = hold.clone();
    U.handL = rq.multiply(q0); hold.sub(pm).applyQuaternion(rq.clone().multiply(q0.clone().invert())).add(pm);
    const d = hold.clone().sub(w0); for (const k of ['hold', 'pouch']) { U.rl[k][0] -= d.x; U.rl[k][1] -= d.y; U.rl[k][2] -= d.z; }
  }
  return r;
}
/** the gun a figure of this nation carries when nobody says otherwise: its default rifle, bare */
export function defaultGunOpt(nation) { const g = defaultGun(NATION_KEYS.includes(nation) ? nation : 'aethia', 'main'); return { id: g.id, fit: {} }; }
/** stand-in or file? (docs and checks) */
export function gunSource(id) { return FILES.guns.has(id) ? 'file' : MODELS[id] ? 'stand-in' : 'none'; }
export const GUN_MODELS = Object.keys(MODELS);
