// How a weapon skin looks (item 13): `dressGun(group, skin, o)` and `dressKnife(group, skin, o)` change a gun built by
// guns.js buildGun or a knife built by melee.js buildMelee. The catalogue, the tiers and the fairness limits are
// js/core/skins.js; the inventory is js/core/skininv.js.
//
// Everything is made in code, no textures and no model files: every skin is a shader patch on the weapon's own material
// (`onBeforeCompile`: the pattern is worked out from the model's own position, so it runs on across every part), plus small
// add-on meshes for the higher tiers. What each tier may change (STRUCTURE in skins.js):
//   Common..Legendary  paint and material only (the shape is the plain gun's)
//   Mythic             + small glowing lines and details
//   Elite              + parts replaced (the magazine's and the flash hider's geometry swapped; coils on the handguard)
//   Exotic             + things grow on it (barnacles, coral, a tentacle) and it breathes
//   Ethereal           + the parts float apart and drift back (in the vertex shader), drifting mist
//   Sovereign          + rebuilt stock and barrel, orbiting crystal shards
//   Godly              + nearly unrecognisable (scales, fins, eyes, a jaw that opens when it fires)
// Fairness (checked by tools/tests/skincheck.js): no add-on reaches more than FAIR.grow past the plain gun's box (moving
// parts included: `userData.skin.reach` says how far the shader moves anything), nothing changes the muzzle, the sight, the
// hand points or the stats (only materials and add-ons change; userData is the plain gun's), NO lights are added, glow is
// capped at FAIR.glow, the sight picture's middle stays as clear as the plain gun's, and from FAIR.far (the figure's mid and
// far levels) a skin is paint only: no add-on, no glow, nothing seen from far that the plain gun does not show.
//
// Animation runs on the graphics card from one clock (`skinClock`: seconds, set as each skinned mesh is drawn; `fixed` holds
// it for pictures). `skinFire(group)` marks a shot (the Pulse Rifle's flash, the Leviathan's jaw).
import * as THREE from 'three';
import { SKIN, FAIR } from '../../core/skins.js';

export const skinClock = { value: 0, fixed: null };
const T = { value: 0 };
const now = () => (skinClock.fixed ?? (typeof performance !== 'undefined' ? performance.now() / 1000 : 0));
function tickOn(m) { m.onBeforeRender = () => { T.value = skinClock.value = now(); }; }
const GLOW = FAIR.glow.toFixed(2);

// ---- the shader library ----------------------------------------------------------------------------------------------------
const LIB = /* glsl */`
uniform float uSkT; uniform float uSkF; varying vec3 vSkP; varying vec3 vSkN;
float skH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float skN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(skH(i), skH(i + vec3(1,0,0)), f.x), mix(skH(i + vec3(0,1,0)), skH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(skH(i + vec3(0,0,1)), skH(i + vec3(1,0,1)), f.x), mix(skH(i + vec3(0,1,1)), skH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float skF(vec3 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += w * skN(p); p = p * 2.03 + 17.1; w *= 0.5; } return a / 0.9375; }
vec2 skV(vec3 p){ vec3 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(float(x), float(y), float(z)); vec3 o = vec3(skH(i + g), skH(i + g + 11.3), skH(i + g + 27.1)); vec3 r = g + o - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
  return vec2(sqrt(d1), sqrt(d2) - sqrt(d1)); }
vec3 skHsv(float h, float s, float v){ vec3 k = clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }
`;
// The pattern code (one per look) sees: skP (the model's own position, metres), skN (its normal), det (the plain texture's
// light and shade, 0.5..1.35), fres (0 face-on .. 1 edge-on), uSkT (seconds), uSkF (the time of the last shot) and sets
// skC (colour), skR / skM (roughness / metalness, -1 = keep), skE (glow), skA (opacity).
function patch(mat, key, frag, vert = '', o = {}) {
  if (vert && vert.startsWith(ATTR)) { vert = vert.slice(ATTR.length); o = { ...o, vpars: (o.vpars || '') + ATTR }; }
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSkT = T; sh.uniforms.uSkF = o.fire || { value: -99 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + LIB + (o.vpars || ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkP = position; vSkN = normal;\n' + vert);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIB)
      .replace('#include <map_fragment>', `#include <map_fragment>
  vec3 skP = vSkP, skN = normalize(vSkN); float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); float det = clamp(0.55 + lum * 2.2, 0.5, 1.35);
  vec3 skC = diffuseColor.rgb; float skR = -1.0, skM = -1.0, skA = diffuseColor.a; vec3 skE = vec3(0.0);
  float fres = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition)));
  { ${frag} }
  diffuseColor.rgb = skC; diffuseColor.a = skA;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (skR >= 0.0) roughnessFactor = skR;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (skM >= 0.0) metalnessFactor = skM;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.far ? '' : `totalEmissiveRadiance += min(skE, vec3(${GLOW}));`}`);
  };
  mat.customProgramCacheKey = () => 'skin:' + key + (o.far ? ':far' : '');
  return mat;
}
const MATS = new Map(), FIRE = {}, fireOf = (k) => FIRE[k] || (FIRE[k] = { value: -99 });   // (one shot clock a look: its materials are shared)
/** a plain material (src) taken over by a look: cloned once per source, look and level */
function skinned(src, key, L, far, fire) {
  const k = src.uuid + '|' + key + '|' + (far ? 1 : 0); let m = MATS.get(k); if (m) return m;
  m = src.clone(); m.name = (src.name || 'mat') + '+' + key; Object.assign(m, L.props || {});
  if (L.props && L.props.transparent) { m.depthWrite = false; }
  patch(m, key, L.frag, far ? '' : L.vert || '', { far, fire });
  MATS.set(k, m); return m;
}
/** a fresh material for an add-on */
function addMat(key, props, frag, vert, fire) {
  let m = MATS.get('add|' + key); if (m) return m;
  m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.2, ...props }); m.name = 'skin+' + key;
  if (props.transparent) m.depthWrite = false;
  patch(m, key, frag, vert, { fire }); MATS.set('add|' + key, m); return m;
}

// ---- small geometry helpers ----------------------------------------------------------------------------------------------------
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** a tube along points with a radius that runs from r0 to r1 */
function taperTube(points, r0, r1, seg = 48, rad = 7) {
  const curve = new THREE.CatmullRomCurve3(points), fr = curve.computeFrenetFrames(seg, false), pos = [], nor = [], idx = [];
  for (let i = 0; i <= seg; i++) { const t = i / seg, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t, N = fr.normals[i], B = fr.binormals[i];
    for (let j = 0; j <= rad; j++) { const a = (j / rad) * Math.PI * 2, nx = Math.cos(a) * N.x + Math.sin(a) * B.x, ny = Math.cos(a) * N.y + Math.sin(a) * B.y, nz = Math.cos(a) * N.z + Math.sin(a) * B.z; pos.push(c.x + nx * r, c.y + ny * r, c.z + nz * r); nor.push(nx, ny, nz); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** many copies of one geometry merged into one (each at a matrix), with a per-copy number `aPh` (0..1) for the shaders */
function scatter(geo, mats) {
  const src = geo.index ? geo.toNonIndexed() : geo, n = src.attributes.position.count, P = new Float32Array(n * 3 * mats.length), N = new Float32Array(n * 3 * mats.length), A = new Float32Array(n * mats.length), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  mats.forEach((m, k) => { nm.getNormalMatrix(m); for (let i = 0; i < n; i++) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(m); P.set([v.x, v.y, v.z], (k * n + i) * 3); v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], (k * n + i) * 3); A[k * n + i] = mats.length > 1 ? k / mats.length : 0; } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(A, 1)); return g;
}
const at = (p, q = null, s = 1) => new THREE.Matrix4().compose(p, q || new THREE.Quaternion(), typeof s === 'number' ? V3(s, s, s) : s);
const qLook = (n) => new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), n.clone().normalize());
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
/** points on a mesh's surface (its vertices), kept by a test: [{ p, n }] */
function surface(mesh, keep, want) {
  mesh.updateMatrix(); const pa = mesh.geometry.attributes.position, na = mesh.geometry.attributes.normal, out = [], p = new THREE.Vector3(), n = new THREE.Vector3(); seed = 7;
  for (let tries = 0; tries < want * 60 && out.length < want; tries++) { const i = Math.floor(rnd() * pa.count); p.fromBufferAttribute(pa, i).applyMatrix4(mesh.matrix); n.fromBufferAttribute(na, i).transformDirection(mesh.matrix); if (keep(p, n) && !out.some((o) => o.p.distanceToSquared(p) < 0.00018)) out.push({ p: p.clone(), n: n.clone() }); }
  return out;
}
function addOn(g, geo, mat, name) { const m = new THREE.Mesh(geo, mat); m.name = 'skin-' + name; m.castShadow = false; m.userData.skinAdd = true; tickOn(m); g.add(m); return m; }
const ATTR = 'attribute float aPh;\n';

// ---- the looks: body paint (frag, vert, props) and the add-ons (add) ---------------------------------------------------------
// Each frag sets skC from det (the plain texture's shading, so the file's panel lines and wear still read through the paint).
const LOOKS = {
  rusted: { frag: `
    float n = skF(skP * 18.0), fl = smoothstep(0.52, 0.58, skF(skP * 34.0 + 3.0)), r = smoothstep(0.6, 0.72, n + 0.18 * skF(skP * 80.0));
    vec3 rust = mix(vec3(0.30, 0.10, 0.035), vec3(0.62, 0.27, 0.07), skF(skP * 95.0));
    skC = mix(vec3(0.16, 0.18, 0.15), vec3(0.30, 0.31, 0.32), fl) * det; skC = mix(skC, rust * det, r);
    float salt = smoothstep(0.74, 0.8, skF(skP * 140.0 + 9.0)) * (1.0 - r * 0.5); skC = mix(skC, vec3(0.72, 0.71, 0.66), salt * 0.55);
    skR = mix(mix(0.72, 0.45, fl), 0.95, r); skM = mix(mix(0.15, 0.75, fl), 0.05, r);` },
  greencamo: { frag: `
    vec3 c = vec3(0.25, 0.29, 0.17); float a = skF(skP * 9.0), b = skF(skP * 9.0 + 5.0), k = skF(skP * 12.0 + 9.0);
    c = mix(c, vec3(0.10, 0.17, 0.09), smoothstep(0.53, 0.56, a)); c = mix(c, vec3(0.30, 0.22, 0.13), smoothstep(0.58, 0.61, b)); c = mix(c, vec3(0.05, 0.06, 0.05), smoothstep(0.66, 0.69, k));
    skC = c * det; skR = 0.72; skM = 0.08;` },
  digitalocean: { frag: `
    vec3 q = floor(skP / 0.011) * 0.011; float a = skF(q * 10.0), b = skF(q * 22.0 + 4.0);
    vec3 c = vec3(0.04, 0.09, 0.20); c = mix(c, vec3(0.08, 0.28, 0.52), step(0.47, a)); c = mix(c, vec3(0.09, 0.50, 0.55), step(0.6, b)); c = mix(c, vec3(0.62, 0.76, 0.82), step(0.7, a * 0.5 + b * 0.6));
    skC = c * det; skR = 0.6; skM = 0.12;` },
  deepfreeze: { frag: `
    vec2 v = skV(skP * 26.0 + skF(skP * 20.0) * 0.6); float crack = (1.0 - smoothstep(0.0, 0.025, v.y)) * step(0.35, skF(skP * 9.0));
    float frost = smoothstep(0.55, 0.8, skF(skP * 60.0 + 2.0)) * 0.35;
    skC = mix(vec3(0.012, 0.018, 0.034), vec3(0.08, 0.16, 0.30), fres * 0.8) * det; skC = mix(skC, vec3(0.62, 0.84, 1.0), crack * 0.6 + frost * 0.6);
    skR = mix(0.08, 0.5, frost + crack * 0.5); skM = 0.25; skE = vec3(0.12, 0.35, 0.7) * crack * 0.35;` },
  glass: { props: { transparent: true }, frag: `
    skC = vec3(0.8, 0.92, 1.0); skR = 0.03; skM = 0.0; float dn = 1.0 - 0.75 * smoothstep(0.5, 0.95, -skN.y); skA = mix(0.3, 0.88, pow(fres, 1.4) * dn);
    float edge = smoothstep(0.55, 1.0, fres); skE = vec3(0.3, 0.45, 0.55) * (0.2 + edge * 0.6 * dn) * (0.7 + 0.3 * det);`, add: glassInside },
  prismatic: { frag: `
    float h = fract(skP.z * 1.4 + skP.y * 2.2 + skF(skP * 8.0) * 0.25 + uSkT * 0.05);
    skC = skHsv(h, 0.62, 0.85) * det; skR = 0.28; skM = 0.55;
    float ln = (1.0 - smoothstep(0.0, 0.0016, abs(fract(skP.z * 9.0) - 0.5) * 0.111)) * step(0.0, skP.y);
    skE = skHsv(h + 0.3, 0.8, 1.0) * ln * 0.7;`, add: prismaticLines },
  pulse: { frag: `
    float panel = step(0.92, fract(skP.z * 14.0 + 0.3)) + step(0.94, fract(skP.y * 22.0));
    skC = mix(vec3(0.80, 0.83, 0.86), vec3(0.10, 0.12, 0.15), clamp(panel, 0.0, 1.0)) * det; if (skP.y < -0.02 && skP.z > -0.05 && skP.z < 0.1) skC = vec3(0.09, 0.1, 0.12) * det;
    float hg = step(-0.43, skP.z) * step(skP.z, -0.19), vent = step(0.55, fract(skP.z * 70.0)) * hg * step(0.012, skP.y) * step(skP.y, 0.064) * step(0.6, abs(skN.x));
    float shot = exp(-max(0.0, uSkT - uSkF) * 7.0);
    skR = 0.3; skM = 0.35; skE = vec3(0.15, 0.85, 1.0) * vent * (0.55 + 0.25 * sin(uSkT * 3.0) + shot);`, add: pulseParts },
  kraken: { frag: `
    float n = skF(skP * 14.0); vec2 v = skV(skP * 70.0);
    skC = mix(vec3(0.05, 0.16, 0.15), vec3(0.20, 0.10, 0.22), smoothstep(0.35, 0.7, n)) * det; skC = mix(skC, vec3(0.32, 0.30, 0.22), smoothstep(0.7, 0.8, skF(skP * 40.0)) * 0.6);
    float spot = (1.0 - smoothstep(0.05, 0.14, v.x)) * step(0.62, skH(floor(skP * 70.0)));
    float breathe = 0.5 + 0.5 * sin(uSkT * 1.3);
    skC = mix(skC, vec3(0.3, 0.9, 0.85), spot * 0.6); skR = 0.32; skM = 0.1; skE = vec3(0.15, 0.95, 0.85) * spot * (0.45 + 0.5 * breathe);`, add: krakenGrowth },
  phantomtide: { props: { transparent: true }, frag: `
    float m = skF(skP * 12.0 + vec3(0.0, uSkT * 0.15, uSkT * 0.1));
    skC = mix(vec3(0.45, 0.8, 0.82), vec3(0.85, 0.95, 1.0), m); skR = 0.2; skM = 0.0; float dn = 1.0 - 0.75 * smoothstep(0.5, 0.95, -skN.y); skA = clamp(0.42 + pow(fres, 1.5) * 0.5 * dn + m * 0.15, 0.0, 0.9);
    skE = vec3(0.3, 0.9, 0.95) * (0.75 + 0.8 * pow(fres, 1.5) * dn) * (0.75 + 0.25 * det) * (0.85 + 0.15 * sin(uSkT * 1.4 + skP.z * 20.0));`,
    // the parts float apart and drift back: the stock backward, the handguard down, the receiver's lower half outward (<= 12 mm)
    vert: `float dr = 0.5 + 0.5 * sin(uSkT * 0.9);
    if (position.z > 0.14) transformed.z += 0.011 * dr;
    else if (position.z < -0.2 && position.y < 0.075) transformed.y -= 0.007 * (0.5 + 0.5 * sin(uSkT * 0.9 + 1.7));
    if (position.y < -0.04 && position.z < 0.0 && position.z > -0.16) transformed.y -= 0.009 * (0.5 + 0.5 * sin(uSkT * 0.9 + 3.1));`, reach: 0.012, add: mist },
  crownforge: { frag: `
    float scroll = smoothstep(0.03, 0.0, abs(sin(skP.z * 120.0 + sin(skP.y * 160.0) * 2.0)) * 0.08 + abs(skF(skP * 30.0) - 0.5) * 0.4 - 0.01);
    vec3 silver = vec3(0.55, 0.57, 0.62) * det; vec3 crystal = vec3(0.3, 0.62, 0.95);
    float cry = step(skP.z, -0.19) * step(-0.44, skP.z) + step(0.14, skP.z);
    skC = mix(silver, crystal, cry * 0.85); skC = mix(skC, silver * 0.35, scroll * (1.0 - cry)); skR = mix(0.18, 0.06, cry); skM = mix(1.0, 0.1, cry);
    skE = crystal * cry * (0.12 + 0.3 * pow(fres, 3.0));`, add: crownParts },
  leviathan: { frag: `
    vec3 sp = vec3(skP.x * 1.0, skP.y * 1.6, skP.z * 0.9) * 90.0; vec2 v = skV(sp); float rim = smoothstep(0.08, 0.0, v.y);
    float belly = smoothstep(0.0, -0.06, skP.y);
    skC = mix(vec3(0.02, 0.12, 0.16), vec3(0.04, 0.30, 0.32), v.x) * det; skC = mix(skC, vec3(0.55, 0.62, 0.5) * det, belly * 0.7);
    skC += skHsv(0.45 + fres * 0.3, 0.6, 0.35) * rim; skR = 0.3; skM = 0.45; skE = vec3(0.05, 0.4, 0.45) * rim * 0.3;`, add: leviathanParts },
  // ---- the Karambit's finishes: the blade (part 'blade') and the handle and ring (part 'handle') ----
  tidal: { frag: `
    float w = skP.y - (sin(skP.z * 70.0 + uSkT * 2.4) * 0.005 - 0.012); float crest = 1.0 - smoothstep(0.0, 0.0025, abs(w));
    vec3 deep = vec3(0.02, 0.18, 0.34), shallow = vec3(0.12, 0.62, 0.72);
    skC = mix(deep, shallow, smoothstep(-0.03, 0.01, skP.y + skF(skP * 120.0 + uSkT * 0.3) * 0.01)) * det; skC = mix(skC, vec3(0.92, 0.97, 1.0), crest);
    float glint = pow(max(0.0, sin(skP.z * 40.0 - uSkT * 3.0)), 24.0);
    skR = 0.15; skM = 0.6; skE = vec3(0.2, 0.8, 0.9) * (crest * 0.5 + glint * 0.35);`, handle: `skC = mix(vec3(0.03, 0.06, 0.12), vec3(0.1, 0.5, 0.55), step(0.5, fract(skP.z * 90.0 + skP.y * 60.0))) * det; skR = 0.5; skM = 0.2;` },
  abyss: { props: { transparent: true }, frag: `
    float n = skF(skP * 90.0 + vec3(0.0, uSkT * 0.2, 0.0));
    skC = mix(vec3(0.0, 0.01, 0.03), vec3(0.03, 0.08, 0.2), n); skR = 0.05; skM = 0.2; skA = clamp(0.55 + fres * 0.45, 0.0, 1.0);
    skE = vec3(0.1, 0.4, 1.0) * (0.35 + 0.9 * n * (0.6 + 0.4 * sin(uSkT * 1.5))) + vec3(0.2, 0.6, 1.0) * pow(fres, 2.0) * 0.6;`, handle: `skC = vec3(0.02, 0.02, 0.04) * det; skR = 0.3; skM = 0.6; skE = vec3(0.05, 0.25, 0.8) * (0.12 + smoothstep(0.6, 1.0, fres) * 0.6);`, add: motes },
  gilded: { frag: `
    float sc = smoothstep(0.04, 0.0, abs(sin(skP.z * 260.0 + sin(skP.y * 300.0) * 2.4)) * 0.06 + abs(skF(skP * 80.0) - 0.5) * 0.3 - 0.008);
    skC = mix(vec3(1.0, 0.78, 0.36), vec3(0.45, 0.3, 0.1), sc) * det; skR = mix(0.16, 0.45, sc); skM = 1.0;`, handle: `
    float en = step(0.5, skF(skP * 160.0)); skC = mix(vec3(0.95, 0.75, 0.34), vec3(0.5, 0.78, 0.95), en * 0.8) * det; skR = mix(0.2, 0.1, en); skM = mix(1.0, 0.2, en);` },
  molten: { frag: `
    vec2 v = skV(skP * 150.0 + vec3(0.0, 0.0, uSkT * 0.25)); float crack = 1.0 - smoothstep(0.0, 0.09, v.y); float flow = 0.6 + 0.4 * sin(uSkT * 2.0 + skP.z * 120.0);
    skC = mix(vec3(0.05, 0.045, 0.045), vec3(1.0, 0.45, 0.08), crack) * det; skR = mix(0.75, 0.4, crack); skM = 0.1; skE = vec3(1.0, 0.38, 0.06) * crack * flow * 1.4;`,
    handle: `vec2 v = skV(skP * 150.0); float crack = 1.0 - smoothstep(0.0, 0.07, v.y); skC = mix(vec3(0.06, 0.05, 0.05), vec3(0.9, 0.3, 0.05), crack) * det; skR = 0.8; skM = 0.05; skE = vec3(1.0, 0.35, 0.05) * crack * 0.8;` },
  aethiandawn: { frag: `
    float g = clamp((skP.z + 0.08) / 0.16, 0.0, 1.0) + sin(uSkT * 0.5) * 0.08;
    vec3 c = mix(vec3(1.0, 0.78, 0.35), vec3(1.0, 0.5, 0.55), smoothstep(0.0, 0.5, g)); c = mix(c, vec3(0.55, 0.8, 1.0), smoothstep(0.5, 1.0, g));
    float shine = pow(max(0.0, sin(skP.z * 50.0 - uSkT * 2.0)), 18.0);
    skC = c * det; skR = 0.12; skM = 0.7; skE = c * (0.35 + shine * 0.6) + vec3(1.0) * pow(fres, 4.0) * 0.4;`, handle: `skC = mix(vec3(0.96, 0.96, 0.94), vec3(0.95, 0.78, 0.4), step(0.5, fract(skP.z * 70.0))) * det; skR = 0.25; skM = 0.7;`, add: dawnRays },
};
const LOOK_OF = { 'm4a1.rusted': 'rusted', 'm4a1.greencamo': 'greencamo', 'm4a1.digitalocean': 'digitalocean', 'm4a1.deepfreeze': 'deepfreeze', 'm4a1.glass': 'glass', 'm4a1.prismatic': 'prismatic',
  'm4a1.pulse': 'pulse', 'm4a1.kraken': 'kraken', 'm4a1.phantomtide': 'phantomtide', 'm4a1.crownforge': 'crownforge', 'm4a1.leviathan': 'leviathan',
  'karambit.tidal': 'tidal', 'karambit.abyss': 'abyss', 'karambit.gilded': 'gilded', 'karambit.molten': 'molten', 'karambit.aethiandawn': 'aethiandawn' };
export const LOOK_NAMES = LOOK_OF;

// ---- the add-ons (only at the near level: lod 0) -------------------------------------------------------------------------
// Glass: the working parts inside (bolt carrier, buffer spring, hammer, the rounds in the magazine), all inside the plain shape.
function glassInside(g, C) {
  const steel = addMat('glass.steel', { color: 0x6c737a, metalness: 0.9, roughness: 0.35 }, ''), brass = addMat('glass.brass', { color: 0xc8963c, metalness: 1, roughness: 0.3 }, '');
  const parts = [];
  parts.push(at(V3(0, 0.045, -0.04), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V3(1, 1, 1)));
  addOn(g, scatter(new THREE.CylinderGeometry(0.0095, 0.0095, 0.16, 12), parts), steel, 'bolt');
  addOn(g, taperTube(Array.from({ length: 60 }, (_, i) => V3(Math.cos(i * 0.9) * 0.008, 0.04 + Math.sin(i * 0.9) * 0.008, 0.06 + i * 0.0035)), 0.0016, 0.0016, 240, 5), steel, 'spring');
  addOn(g, scatter(new THREE.BoxGeometry(0.006, 0.026, 0.016), [at(V3(0, 0.012, 0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, 0)))]), steel, 'hammer');
  const rounds = []; for (let i = 0; i < 9; i++) rounds.push(at(V3(0, -0.02 - i * 0.0105, -0.105 - i * 0.0028), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.12, 0, 0))));
  const r = addOn(g, scatter(new THREE.CylinderGeometry(0.0042, 0.0048, 0.05, 8), rounds), brass, 'rounds'); if (C.mag) { r.removeFromParent(); r.position.sub(C.mag.position); C.mag.add(r); }   // (they ride with the magazine in a reload)
  for (const m of g.children) if (m.userData.skinAdd) m.renderOrder = -1;
}
// Prismatic (Mythic): thin glowing lines along the handguard's sides and a small gem on each side of the receiver
function prismaticLines(g) {
  const glow = addMat('prism.line', { color: 0x222222, metalness: 0, roughness: 0.4 }, 'float h = fract(skP.z * 2.0 + uSkT * 0.12); skC = skHsv(h, 0.6, 0.5); skE = skHsv(h, 0.8, 1.0) * 0.9;');
  const m = []; for (const s of [-1, 1]) { m.push(at(V3(s * 0.0285, 0.052, -0.3), null, V3(1, 1, 1))); m.push(at(V3(s * 0.0285, 0.022, -0.3), null, V3(1, 1, 1))); }
  addOn(g, scatter(new THREE.BoxGeometry(0.0018, 0.0022, 0.22), m), glow, 'lines');
  addOn(g, scatter(new THREE.OctahedronGeometry(0.0055), [at(V3(-0.029, 0.03, -0.02), null, V3(0.6, 1, 1)), at(V3(0.029, 0.03, -0.02), null, V3(0.6, 1, 1))]), glow, 'gems');
}
// Pulse Rifle (Elite): the magazine becomes an energy cell, the flash hider an emitter, coils round the handguard
function pulseParts(g, C) {
  const shell = addMat('pulse.shell', { color: 0xcfd5da, metalness: 0.4, roughness: 0.3 }, 'skC = skC * det;'),
    core = addMat('pulse.core', { color: 0x113344, metalness: 0, roughness: 0.2 }, 'float shot = exp(-max(0.0, uSkT - uSkF) * 7.0); float b = 0.6 + 0.3 * sin(uSkT * 4.0 + skP.y * 200.0); skE = vec3(0.15, 0.85, 1.0) * (b + shot);', '', C.fire);
  if (C.mag) {   // the cell: a frame and a glowing core in the magazine's own box (it moves in a reload like the magazine)
    const mb = new THREE.Box3().setFromBufferAttribute(C.mag.geometry.attributes.position), c = mb.getCenter(V3(0, 0, 0)), s = mb.getSize(V3(0, 0, 0));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18, 0, 0));
    const frame = scatter(new THREE.BoxGeometry(s.x * 0.95, s.y * 0.62, s.z * 0.8), [at(V3(c.x, c.y + s.y * 0.12, c.z), q)]);
    C.mag.geometry = frame; C.mag.material = shell;
    const cell = new THREE.Mesh(scatter(new THREE.CylinderGeometry(s.x * 0.36, s.x * 0.36, s.y * 0.5, 10), [at(V3(c.x, c.y + s.y * 0.1, c.z), q)]), core); cell.name = 'skin-cell'; cell.userData.skinAdd = true; tickOn(cell); C.mag.add(cell);
  }
  if (C.hider) { const b = new THREE.Box3().setFromBufferAttribute(C.hider.geometry.attributes.position), c = b.getCenter(V3(0, 0, 0)), l = b.max.z - b.min.z;
    C.hider.geometry = scatter(new THREE.CylinderGeometry(0.0115, 0.0105, l, 12), [at(c, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)))]); C.hider.material = shell;
    addOn(g, scatter(new THREE.TorusGeometry(0.0118, 0.0018, 6, 16), [at(V3(c.x, c.y, b.min.z + 0.006)), at(V3(c.x, c.y, c.z))]), core, 'emitter'); }
  const coils = []; for (let i = 0; i < 4; i++) coils.push(at(V3(0, 0.038, -0.24 - i * 0.045)));
  addOn(g, scatter(new THREE.TorusGeometry(0.0335, 0.0032, 6, 28), coils), core, 'coils');
}
// Kraken (Exotic): barnacles on the sides and underneath, coral under the stock, a tentacle round the barrel; all breathe
const BREATHE = 'transformed *= 1.0 + 0.07 * sin(uSkT * 1.3 + aPh * 6.28);';
function krakenGrowth(g, C) {
  if (!C.body) return;
  const barn = addMat('kraken.barn', { color: 0xbfb6a0, roughness: 0.85, metalness: 0 }, 'skC = mix(vec3(0.72, 0.68, 0.58), vec3(0.25, 0.22, 0.2), smoothstep(0.004, 0.0, length(skP.xz)) ) * (0.7 + skF(skP * 900.0) * 0.5);', ATTR + BREATHE);
  const pts = surface(C.body, (p, n) => p.y < 0.05 && p.z > -0.46 && p.z < 0.3 && !(p.z > -0.03 && p.z < 0.09 && p.y < 0.0) && (Math.abs(n.x) > 0.55 || n.y < -0.6), 46);
  const lathe = new THREE.LatheGeometry([new THREE.Vector2(0.0, 0.0035), new THREE.Vector2(0.0022, 0.004), new THREE.Vector2(0.0042, 0.0018), new THREE.Vector2(0.006, 0.0)], 9);
  addOn(g, scatter(lathe, pts.map((o, i) => at(o.p, qLook(o.n), 1.2 + ((i * 37) % 10) / 9))), barn, 'barnacles');
  const coral = addMat('kraken.coral', { color: 0xe0705a, roughness: 0.7, metalness: 0 }, 'skC = mix(vec3(0.85, 0.35, 0.3), vec3(0.95, 0.6, 0.45), skP.y * 30.0 + 0.5); skE = vec3(0.6, 0.15, 0.1) * 0.15;', ATTR + 'transformed.x += sin(uSkT * 1.1 + aPh * 6.28) * 0.0015 * position.y * 60.0;');
  const under = surface(C.body, (p, n) => n.y < -0.7 && p.z > 0.17 && p.z < 0.31, 10), br = []; seed = 3; for (const o of under) { const base = o.p; br.push(at(base, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI + (rnd() - 0.5) * 1.2, 0, (rnd() - 0.5) * 1.4)), V3(1, 0.6 + rnd() * 0.6, 1))); }
  addOn(g, scatter(new THREE.CylinderGeometry(0.0012, 0.0024, 0.026, 5).translate(0, 0.013, 0), br), coral, 'coral');
  // the tentacle: two and a bit turns round the barrel from the handguard's front, thinning to a tip; suckers glow
  const pts2 = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts2.push(V3(-0.032 - Math.sin(t * 9) * 0.002, 0.012 + Math.sin(t * 7.0) * 0.012, -0.16 - t * 0.29)); } for (let i = 1; i <= 16; i++) { const t = i / 16, a = Math.PI - t * Math.PI * 2.3; pts2.push(V3(Math.cos(a) * 0.017, 0.042 + Math.sin(a) * 0.017, -0.455 - t * 0.03)); }
  const ten = addMat('kraken.tentacle', { color: 0x46224f, roughness: 0.4, metalness: 0.05 }, 'float s = (1.0 - smoothstep(0.12, 0.2, length(fract(skP * 240.0) - 0.5))) * step(skN.y, -0.2); skC = mix(vec3(0.3, 0.12, 0.34), vec3(0.75, 0.55, 0.65), smoothstep(0.0, -0.6, skN.y)) * (0.8 + skF(skP * 400.0) * 0.3); skE = vec3(0.2, 0.95, 0.85) * s * (0.4 + 0.4 * sin(uSkT * 1.3));', 'transformed += normal * 0.0008 * sin(uSkT * 1.3);');
  addOn(g, taperTube(pts2, 0.0062, 0.0022, 110, 8), ten, 'tentacle');
}
// Phantom Tide (Ethereal): drifting mist round the gun (points that never leave FAIR.reach of it). It fades out within
// uNear (0.65 m) of the eye, so it never clouds the sight picture (the knife's motes keep uNear 0)
function mist(g, C, o) {
  const n = o.fp ? 26 : 14, P = new Float32Array(n * 3), A = new Float32Array(n); seed = 11;
  for (let i = 0; i < n; i++) { P.set([(rnd() - 0.5) * 0.06, -0.06 + rnd() * 0.12, -0.45 + rnd() * 0.75], i * 3); A[i] = rnd(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aPh', new THREE.BufferAttribute(A, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uSkT: T, uPx: { value: 800 }, uNear: { value: 0.65 } },
    vertexShader: `uniform float uSkT; uniform float uPx; uniform float uNear; attribute float aPh; varying float vA;
      void main(){ float t = uSkT * 0.25 + aPh * 6.28; vec3 p = position + vec3(sin(t) * 0.012, sin(t * 1.3) * 0.01, cos(t * 0.7) * 0.015);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * 0.03 / max(0.05, -mv.z); vA = (0.5 + 0.5 * sin(t * 2.0)) * smoothstep(uNear * 0.55, uNear, -mv.z); }`,
    fragmentShader: `varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(0.5, 0.8, 0.8) * a * 0.4 * vA, 1.0); }` });
  const pt = new THREE.Points(geo, mat); pt.name = 'skin-mist'; pt.userData.skinAdd = true; pt.frustumCulled = false;
  pt.onBeforeRender = (r) => { T.value = skinClock.value = now(); const v = r.getDrawingBufferSize(_px); mat.uniforms.uPx.value = v.y; }; g.add(pt);
}
const _px = new THREE.Vector2();
// Crown Forge (Sovereign): a crystal stock and barrel shroud with silver rings, silver side plates, crystal shards orbiting the handguard
function crownParts(g) {
  const cry = addMat('crown.crystal', { color: 0x9fd8ff, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.85 }, 'float fac = step(0.5, fract(dot(skN, vec3(3.1, 5.7, 2.3)))); skC = mix(vec3(0.18, 0.5, 0.9), vec3(0.75, 0.9, 1.0), pow(fres, 2.0) * 0.8 + fac * 0.15); skA = 0.45 + 0.45 * fres; skE = vec3(0.35, 0.6, 0.9) * (0.15 + 0.4 * pow(fres, 3.0)) * (0.85 + 0.15 * sin(uSkT * 2.0));');
  const silver = addMat('crown.silver', { color: 0x9aa0aa, roughness: 0.22, metalness: 1 }, 'skC = skC * (0.8 + 0.2 * step(0.5, fract(skP.z * 200.0)));');
  // the stock: a faceted crystal shell in the stock's side outline, with a spur under the toe
  const sh = new THREE.Shape([[0.19, 0.05], [0.31, 0.066], [0.322, 0.03], [0.318, -0.1], [0.27, -0.118], [0.255, -0.09], [0.2, -0.05], [0.175, 0.0]].map(([z, y]) => new THREE.Vector2(z, y)));
  const st = new THREE.ExtrudeGeometry(sh, { depth: 0.046, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 }); st.translate(0, 0, -0.023);
  st.rotateY(-Math.PI / 2); st.computeVertexNormals(); addOn(g, st, cry, 'stock').renderOrder = 2;
  // the barrel: a hexagonal crystal over the barrel, a silver ring at each end, a crown of six small points at the front
  const bq = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
  addOn(g, scatter(new THREE.CylinderGeometry(0.0165, 0.0185, 0.12, 6), [at(V3(0, 0.04, -0.405), bq)]), cry, 'shroud').renderOrder = 2;
  addOn(g, scatter(new THREE.TorusGeometry(0.0185, 0.0028, 6, 18), [at(V3(0, 0.04, -0.345)), at(V3(0, 0.04, -0.465))]), silver, 'rings');
  const spikes = []; for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; spikes.push(at(V3(Math.cos(a) * 0.0165, 0.04 + Math.sin(a) * 0.0165 * (Math.sin(a) > 0 ? 0.6 : 1), -0.472), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)))); }
  addOn(g, scatter(new THREE.ConeGeometry(0.003, 0.016, 4), spikes), silver, 'crown');
  // silver filigree plates along the lower receiver's sides
  const fp = new THREE.Shape([[-0.16, -0.01], [-0.05, 0.012], [0.04, 0.0], [0.09, -0.018], [0.0, -0.022], [-0.1, -0.03]].map(([z, y]) => new THREE.Vector2(z, y)));
  const fg = new THREE.ExtrudeGeometry(fp, { depth: 0.002, bevelEnabled: false }); fg.rotateY(-Math.PI / 2);
  for (const s of [-1, 1]) { const m = addOn(g, fg.clone().translate(s * 0.0295 - 0.001, 0.02, 0), silver, 'plate'); m.userData.side = s; }
  // the shards: they circle the handguard in its own plane (their top half passes inside it)
  const shards = []; for (let i = 0; i < 6; i++) shards.push(at(V3(0, 0, 0), null, V3(0.8, 1.6, 0.8)));
  addOn(g, scatter(new THREE.OctahedronGeometry(0.0055), shards), cry, 'shards').material = addMat('crown.shard', { color: 0x9fd8ff, roughness: 0.06, metalness: 0.1 }, 'skC = vec3(0.6, 0.85, 1.0); skE = vec3(0.4, 0.7, 1.0) * 0.6;',
    ATTR + 'float a = uSkT * 0.7 + aPh * 6.2832; float ca = cos(a * 2.0), sa = sin(a * 2.0); transformed = vec3(transformed.x * ca - transformed.z * sa, transformed.y, transformed.x * sa + transformed.z * ca) + vec3(cos(a) * 0.05, 0.012 + sin(a) * 0.05, -0.29 + sin(a * 3.0) * 0.02);');
}
// Leviathan (Godly): jaws at the muzzle (the lower one opens when it fires), an eye each side, fins on the sides, under the
// handguard and at the butt; they sway
function leviathanParts(g, C) {
  const hide = addMat('lev.hide', { color: 0x0b3a40, roughness: 0.35, metalness: 0.3 }, 'vec2 v = skV(skP * 300.0); skC = mix(vec3(0.02, 0.14, 0.17), vec3(0.06, 0.32, 0.34), v.x) + skHsv(0.5 + fres * 0.3, 0.6, 0.3) * smoothstep(0.08, 0.0, v.y); skR = 0.3; skM = 0.4;');
  const teeth = addMat('lev.teeth', { color: 0xe9e2cc, roughness: 0.4, metalness: 0 }, '');
  // the jaws: wedges round the flash hider, kept under the sight line (the upper one no higher than the handguard rail)
  const jaw = (up) => { const s = new THREE.Shape([[0, 0], [0.085, up ? 0.004 : -0.004], [0.095, up ? 0.012 : -0.012], [0.06, up ? 0.024 : -0.024], [0.0, up ? 0.026 : -0.022]].map(([z, y]) => new THREE.Vector2(z, y)));
    const e = new THREE.ExtrudeGeometry(s, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 }); e.translate(0, 0, -0.016); e.rotateY(Math.PI / 2); e.computeVertexNormals(); return e; };
  const up = jaw(true); up.translate(0, 0.046, -0.435); addOn(g, up, hide, 'jawtop');
  const lo = jaw(false); lo.translate(0, 0.034, -0.435);
  const open = 'float op = 0.08 + 0.05 * sin(uSkT * 0.8) + 0.42 * exp(-max(0.0, uSkT - uSkF) * 5.0); vec3 h = vec3(0.0, 0.034, -0.435); vec3 q = transformed - h; float c = cos(op), s = sin(op); transformed = h + vec3(q.x, q.y * c + q.z * s, -q.y * s + q.z * c);';
  addOn(g, lo, addMat('lev.jaw', { color: 0x0b3a40, roughness: 0.35, metalness: 0.3 }, 'vec2 v = skV(skP * 300.0); skC = mix(vec3(0.02, 0.14, 0.17), vec3(0.5, 0.55, 0.45), smoothstep(0.03, 0.0, skP.y - 0.0)); skR = 0.35; skM = 0.3;', open, C.fire), 'jawlow');
  const tt = []; for (let i = 0; i < 6; i++) for (const s of [-1, 1]) tt.push(at(V3(s * 0.012, 0.046, -0.45 - i * 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0))));
  addOn(g, scatter(new THREE.ConeGeometry(0.0022, 0.009, 4).translate(0, 0.0045, 0), tt), teeth, 'teeth');
  const tl = tt.map((m) => m.clone().premultiply(new THREE.Matrix4().makeTranslation(0, -0.012, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI)));
  addOn(g, scatter(new THREE.ConeGeometry(0.0022, 0.008, 4).translate(0, 0.004, 0), tl), addMat('lev.teeth2', { color: 0xe9e2cc, roughness: 0.4, metalness: 0 }, '', open, C.fire), 'teethlow');
  // the eyes: a glowing ball each side of the receiver, a dark slit, a slow blink
  const eye = addMat('lev.eye', { color: 0x222200, roughness: 0.1, metalness: 0 }, 'float slit = smoothstep(0.0012, 0.0006, abs(skP.z)); skC = mix(vec3(0.9, 0.75, 0.1), vec3(0.0), slit); skE = vec3(1.0, 0.7, 0.1) * (1.0 - slit) * 0.9;', 'float bl = smoothstep(0.96, 1.0, sin(uSkT * 0.9)); transformed.y *= 1.0 - bl * 0.85;');
  for (const s of [-1, 1]) { const m = addOn(g, new THREE.SphereGeometry(0.0075, 14, 10), eye, 'eye'); m.position.set(s * 0.0265, 0.032, -0.135); m.scale.set(0.55, 1, 1); }
  // the fins: a membrane with rays, swaying
  const fin = addMat('lev.fin', { color: 0x1f6e74, roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide, transparent: true }, 'float ray = smoothstep(0.85, 1.0, abs(sin(atan(skP.y, skP.z) * 18.0))); skC = mix(vec3(0.1, 0.45, 0.5), vec3(0.6, 0.9, 0.85), ray); skA = 0.75 + ray * 0.25; skE = vec3(0.1, 0.5, 0.5) * ray * 0.25;', 'transformed.x += sin(uSkT * 2.0 + position.z * 60.0) * 0.003 * abs(position.y) * 25.0;');
  const finGeo = (pts) => { const f = new THREE.ShapeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)))); f.rotateY(-Math.PI / 2); return f; };
  for (const s of [-1, 1]) { const f = finGeo([[0, 0], [0.07, -0.015], [0.1, -0.05], [0.04, -0.035]]); f.rotateZ(s * 0.35); addOn(g, f, fin, 'pectoral').position.set(s * 0.03, 0.01, -0.07); }
  addOn(g, finGeo([[0, 0], [0.12, 0], [0.09, -0.028], [0.02, -0.022]]), fin, 'ventral').position.set(0, 0.012, -0.42);
  addOn(g, finGeo([[0, 0], [0.05, 0], [0.05, -0.03], [0.02, -0.012]]), fin, 'tail').position.set(0, -0.098, 0.268);
}
// Abyss (Ethereal knife): motes drifting round the blade; Aethian Dawn (Godly knife): a slow halo of dawn rays at the ring
function motes(g, C, o) { mist(g, C, o); const pt = g.getObjectByName('skin-mist'); pt.material.uniforms.uNear.value = 0; const P = pt.geometry.attributes.position; seed = 5; for (let i = 0; i < P.count; i++) P.setXYZ(i, (rnd() - 0.5) * 0.03, -0.05 + rnd() * 0.07, -0.08 + rnd() * 0.16); pt.material.fragmentShader = pt.material.fragmentShader.replace('vec3(0.5, 0.8, 0.8)', 'vec3(0.2, 0.45, 1.0)'); }
function dawnRays(g, C) {
  const ray = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uSkT: T },
    vertexShader: 'uniform float uSkT; attribute float aPh; varying float vA; varying float vR; void main(){ float a = aPh * 6.2832 + uSkT * 0.3; vec3 p = position; float c = cos(a), s = sin(a); p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); vR = length(position.yz) / 0.04; vA = 0.5 + 0.5 * sin(uSkT * 1.5 + aPh * 20.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p + vec3(0.0, CY, CZ), 1.0); }'.replace('CY', (C.ring ? C.ring.y : 0).toFixed(4)).replace('CZ', (C.ring ? C.ring.z : 0).toFixed(4)),
    fragmentShader: 'varying float vA; varying float vR; void main(){ float a = (1.0 - vR) * vA; gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a * 0.35, 1.0); }' });
  const rays = []; for (let i = 0; i < 12; i++) rays.push(at(V3(0, 0, 0)));
  const geo = scatter(new THREE.PlaneGeometry(0.0025, 0.04).translate(0, 0.02, 0).rotateY(Math.PI / 2), rays), m = new THREE.Mesh(geo, ray); m.name = 'skin-rays'; m.userData.skinAdd = true; m.frustumCulled = false; tickOn(m); g.add(m);
}

// ---- the Kill Counter: a small screen on the left of the upper receiver (seen in first person and in the inspect) --------------
function killScreen(g, kc, info) {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (!c) return; c.width = 128; c.height = 48;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (n) => { const x = c.getContext('2d'); x.fillStyle = '#071014'; x.fillRect(0, 0, 128, 48); x.strokeStyle = '#2b3a40'; x.lineWidth = 3; x.strokeRect(1.5, 1.5, 125, 45); x.font = 'bold 30px monospace'; x.textAlign = 'right'; x.fillStyle = '#5ff2d0'; x.fillText(String(Math.min(99999, n)).padStart(5, '0'), 120, 35); x.font = 'bold 11px sans-serif'; x.textAlign = 'left'; x.fillStyle = '#3fa08c'; x.fillText('KC', 6, 16); tex.needsUpdate = true; };
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.016, 0.036), new THREE.MeshStandardMaterial({ color: 0x1a1d20, metalness: 0.6, roughness: 0.4 }));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.012), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: 0xb0b0b0 }));
  scr.rotation.y = -Math.PI / 2; scr.position.x = -0.0016; frame.add(scr); frame.position.set(-0.0285 - 0.0015, info.y, info.z); frame.name = 'skin-killcounter'; frame.userData.skinAdd = true;
  let shown = -1; scr.onBeforeRender = () => { const n = g.userData.skin ? g.userData.skin.kc : 0; if (n !== shown) { shown = n; draw(n); } };
  g.add(frame);
}

// ---- dressing --------------------------------------------------------------------------------------------------------------------
/** a skin on a gun built by buildGun. o: { lod, fp, kc (the count, or null for a plain copy) }. Returns the group. */
export function dressGun(g, skinId, o = {}) {
  const look = LOOKS[LOOK_OF[skinId]], S = SKIN[skinId]; if (!look || !S || S.item !== g.userData.id) return g;
  const lod = o.lod | 0, far = lod >= FAIR.far, fire = fireOf(LOOK_OF[skinId]);
  const C = { fire, mag: null, hider: null, body: null };
  g.traverse((m) => { if (!m.isMesh || m.name === 'reticle' || /^glass/.test(m.name) || m.material === undefined) return; if (m.parent && /^att_/.test(m.parent.name)) return;   // (fitted attachments keep their own finish)
    if (m.name === 'mag' || /^mag_/.test(m.name)) C.mag = m; else if (/^hider/.test(m.name)) C.hider = m; else if (!C.body && /_lod\d$/.test(m.name) && !/^(irons|stock|hider|mag)/.test(m.name)) C.body = m;
    const swap = (mt) => (mt && mt.isMeshStandardMaterial ? skinned(mt, LOOK_OF[skinId], look, far, fire) : mt);
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material); tickOn(m); });
  if (!far && look.add) look.add(g, C, o);
  g.userData.skin = { id: skinId, rarity: S.rarity, fire, reach: look.reach || 0, kc: o.kc ?? null, far };
  if (!far && o.kc !== null && o.kc !== undefined) killScreen(g, o.kc, { y: 0.03, z: -0.02 });
  return g;
}
/** a finish on a knife built by buildMelee (its blade mesh, and its handle and ring) */
export function dressKnife(g, skinId, o = {}) {
  const look = LOOKS[LOOK_OF[skinId]], S = SKIN[skinId]; if (!look || !S || S.item !== g.userData.id) return g;
  const far = (o.lod | 0) >= FAIR.far, fire = fireOf(LOOK_OF[skinId]), C = { fire, ring: g.userData.ring ? g.userData.ring.pos : null };
  g.traverse((m) => { if (!m.isMesh || !m.material || !m.material.isMeshStandardMaterial) return; const blade = /blade/.test(m.material.name) || /blade/.test(m.name);
    const L = blade ? look : { ...look, props: look.handle ? {} : look.props, frag: look.handle || look.frag };
    m.material = skinned(m.material, LOOK_OF[skinId] + (blade ? '' : '.h'), L, far, fire); tickOn(m); });
  if (!far && look.add) look.add(g, C, o);
  g.userData.skin = { id: skinId, rarity: S.rarity, fire, reach: 0, kc: o.kc ?? null, far };
  return g;
}
/** a shot from a skinned gun (the Pulse Rifle's flash, the Leviathan's jaw) */
export function skinFire(g) { const s = g && g.userData.skin; if (s) s.fire.value = now(); }
/** (pictures) hold the skins' clock at t seconds, or let it run again (null) */
export function holdSkinClock(t) { skinClock.fixed = t; T.value = skinClock.value = t ?? now(); }
