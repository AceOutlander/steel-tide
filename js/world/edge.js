// The edge of the combat area (item 10 run A): soft, not a wall. The line is a square with rounded corners (MAP.half from the
// centre, corners of EDGE.round); past it stands, by map, a fog bank, a storm wall or an Extro minefield, and the scene's
// fog thickens as the camera nears it. A player whose ship, aircraft or self crosses the line sees "LEAVING COMBAT AREA"
// and a countdown (EDGE.grace s); back inside, the countdown is forgotten. At zero the storm (or the fog's hidden rocks and
// cold, or the mines) wears the vehicle down by EDGE.burn of its strength a second while it keeps heading out (none once it
// has turned for home). Ships are only
// stopped outright EDGE.hard m past the line. Computer-controlled units already turn back well inside it (js/sim/ai.js).
// world.edge.setKind('fog' | 'storm' | 'mines') picks the kind (run B sets it per map).
import * as THREE from 'three';
import { gfx } from '../gfx/renderer.js';
import { MAP } from '../core/config.js';
import { waveHeight } from '../gfx/ocean.js';
import { fx } from '../gfx/effects.js';

// placeholder: invented values, tuned by eye on the test PC. wall: how far past the line the bank / wall / minefield stands
// (m); height: of the fog bank and the storm wall (m); fogMax: how many times thicker the air's fog gets at fogTo m past the
// line (from fogFrom, negative = inside); mines: rows, the gap between mines (m), how many near the camera are drawn, and
// a marker buoy every buoyEvery mines; boom: seconds between mine blasts round a vehicle once its countdown is over.
export const EDGE = {
  placeholder: true,
  kind: 'fog', round: 2500, wall: 380, hard: 1500, grace: 10, burn: 0.025,
  height: { fog: 560, storm: 1600 }, fogMax: { fog: 7, storm: 5, mines: 1.6 }, fogFrom: -1200, fogTo: 450,
  mines: { rows: 3, gap: 60, show: 160, buoyEvery: 9 }, boom: 1.4, flash: [5, 13],
};

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// how far a point is past the line (m; negative inside)
export function outside(x, z) {
  const b = MAP.half - EDGE.round, qx = Math.abs(x) - b, qz = Math.abs(z) - b;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - EDGE.round;
}
// points round the line pushed out by `off` m, about every `step` m: [{ x, z, nx, nz, s }] (n: outward, s: distance along)
function ring(off, step) {
  const b = MAP.half - EDGE.round, R = EDGE.round + off, out = [];
  let s = 0;
  const push = (x, z, nx, nz) => { if (out.length) { const p = out[out.length - 1]; s += Math.hypot(x - p.x, z - p.z); } out.push({ x, z, nx, nz, s }); };
  const corners = [[b, b], [-b, b], [-b, -b], [b, -b]], start = [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
  for (let k = 0; k < 4; k++) {
    const [cx, cz] = corners[k], n = Math.max(2, Math.ceil((R * Math.PI / 2) / step));
    for (let i = 0; i <= n; i++) { const a = start[k] + (i / n) * Math.PI / 2, nx = Math.cos(a), nz = Math.sin(a); push(cx + nx * R, cz + nz * R, nx, nz); }
    const [dx, dz] = corners[(k + 1) % 4], m = Math.max(1, Math.ceil((2 * b) / step)), a1 = start[k] + Math.PI / 2, nx = Math.cos(a1), nz = Math.sin(a1);
    for (let i = 1; i < m; i++) { const t = i / m; push(cx + (dx - cx) * t + nx * R, cz + (dz - cz) * t + nz * R, nx, nz); }
  }
  const p0 = out[0]; push(p0.x, p0.z, p0.nx, p0.nz);
  return out;
}

// the fog bank and the storm wall: one curtain round the whole area, billowing noise, thick at the sea, thin at the top,
// thin up close (the air's own fog takes over there)
const curtainVert = /* glsl */`
varying vec2 vUv; varying vec3 vWorld;
void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const curtainFrag = /* glsl */`
uniform float uTime; uniform vec3 uColor; uniform vec3 uFog; uniform float uH; uniform float uStorm; uniform float uFlash; uniform vec3 uSunDir; uniform float uLum;
varying vec2 vUv; varying vec3 vWorld;
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
void main(){
  float y = max(vUv.y, 0.0), s = vUv.x, flo = clamp(-vUv.y, 0.0, 1.0); // (flo: the flat band of sea fog in front of the bank, 1 at its inner edge)
  vec2 p = vec2(s / 380.0, y * uH / 240.0);
  float n = fbm(p + vec2(uTime * 0.006, -uTime * (0.012 + 0.02 * uStorm)));
  float a = smoothstep(0.3, 0.8, n + 0.32 - y * 0.6) * (1.0 - smoothstep(0.55, 1.0, y));
  // storm: rain curtains (streaks sliding down) and a darker, heavier wall
  float rain = uStorm * (0.6 + 0.4 * vn(vec2(s / 7.0, y * uH / 90.0 + uTime * 2.2)));
  a = clamp(a + rain * 0.35 * (1.0 - y), 0.0, 1.0);
  a *= 1.0 - flo * flo * (3.0 - 2.0 * flo);
  float d = distance(cameraPosition, vWorld); a *= smoothstep(40.0, 700.0, d);
  float lit = 0.75 + 0.35 * n + 0.25 * max(dot(normalize(vec3(0.0, 1.0, 0.0) + uSunDir), vec3(0.0, 1.0, 0.0)), 0.0) * (1.0 - uStorm);
  vec3 col = mix(uFog, uColor * uLum, 0.5 + 0.5 * y) * lit + vec3(0.8, 0.85, 1.0) * uFlash * (0.4 + 0.6 * n); // (uLum: dark at night)
  gl_FragColor = vec4(col, a * 0.92);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// two layers (the second further out, its noise from elsewhere), so the bank has depth instead of being one sheet
function curtainGeometry(off, sOff = 0) {
  const pts = ring(off, 140), pos = [], uv = [], idx = [];
  pts.forEach((p, i) => { pos.push(p.x, 0, p.z, p.x, 1, p.z); uv.push(p.s + sOff, 0, p.s + sOff, 1); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// sea fog lying on the water in front of the bank (flat, `depth` m deep), so its foot fades in instead of standing on the sea in a line
function floorGeometry(off, depth) {
  const pts = ring(off, 140), pos = [], uv = [], idx = [];
  pts.forEach((p, i) => { pos.push(p.x - p.nx * depth, 0, p.z - p.nz * depth, p.x, 0, p.z); uv.push(p.s, -1, p.s, 0); if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// a sea mine: a ball with horns, and a marker buoy with a red lamp
function mineGeometry() {
  const parts = [new THREE.IcosahedronGeometry(0.9, 1)];
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1], [0.6, 0.6, 0.5], [-0.6, 0.6, -0.5]]) { const h = new THREE.CylinderGeometry(0.07, 0.1, 0.5, 5); h.translate(0, 1.05, 0); h.lookAt(new THREE.Vector3(x, y, z)); parts.push(h); }
  const chain = new THREE.CylinderGeometry(0.05, 0.05, 3, 4); chain.translate(0, -2.2, 0); parts.push(chain);
  return parts;
}

const _o = new THREE.Object3D();
export const edge = {
  kind: EDGE.kind, out: false, left: EDGE.grace, boomT: 0, group: null, flashK: 0, nextFlash: 8,
  build(scene) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color() }, uFog: { value: gfx.scene.fog.color }, uH: { value: 500 }, uStorm: { value: 0 }, uFlash: { value: 0 }, uSunDir: { value: gfx.sunDir }, uLum: { value: 1 } },
      vertexShader: curtainVert, fragmentShader: curtainFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    this.curtain = new THREE.Group(); this.curtain.position.y = -3; this.group.add(this.curtain);
    for (const [off, so, ro] of [[EDGE.wall + 320, 7777, 2], [EDGE.wall, 0, 3]]) { const m = new THREE.Mesh(curtainGeometry(off, so), this.mat); m.frustumCulled = false; m.renderOrder = ro; this.curtain.add(m); }
    this.floor = new THREE.Mesh(floorGeometry(EDGE.wall, 500), this.mat); this.floor.frustumCulled = false; this.floor.renderOrder = 1; this.floor.position.y = 4; this.group.add(this.floor);
    // the minefield: rows of mine places along the line (only the ones near the camera are drawn)
    this.minePts = []; for (let r = 0; r < EDGE.mines.rows; r++) for (const p of ring(EDGE.wall - 120 + r * 110, EDGE.mines.gap)) this.minePts.push({ x: p.x + (r % 2) * p.nz * EDGE.mines.gap * 0.5, z: p.z - (r % 2) * p.nx * EDGE.mines.gap * 0.5, buoy: r === 0 && Math.round(p.s / EDGE.mines.gap) % EDGE.mines.buoyEvery === 0, ph: p.s * 0.37 });
    const mm = new THREE.MeshStandardMaterial({ color: 0x2a2724, roughness: 0.6, metalness: 0.5 });
    const parts = mineGeometry().map((g) => (g.index ? g.toNonIndexed() : g)); parts.forEach((g) => g.deleteAttribute('uv'));
    const geo = new THREE.BufferGeometry(); { const n = parts.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3); let o = 0; for (const g of parts) { P.set(g.attributes.position.array, o); o += g.attributes.position.array.length; } geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.computeVertexNormals(); }
    this.mines = new THREE.InstancedMesh(geo, mm, EDGE.mines.show); this.mines.count = 0; this.mines.frustumCulled = false; this.mines.castShadow = true; this.group.add(this.mines);
    const bg = new THREE.CylinderGeometry(0.5, 0.9, 3.2, 8); bg.translate(0, 1.2, 0);
    this.buoys = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: 0xc8381e, roughness: 0.55 }), 24); this.buoys.count = 0; this.buoys.frustumCulled = false; this.group.add(this.buoys);
    this.lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a10, fog: false }), 24); this.lamps.count = 0; this.lamps.frustumCulled = false; this.group.add(this.lamps);
    this.near = []; this.lastP = new THREE.Vector3(1e9, 0, 0);
    this.setKind(this.kind);
  },
  setKind(k) {
    this.kind = EDGE.height[k] || k === 'mines' ? k : 'fog'; if (!this.mat) return;
    const storm = this.kind === 'storm', u = this.mat.uniforms;
    this.curtain.visible = this.floor.visible = this.kind !== 'mines'; u.uStorm.value = storm ? 1 : 0; u.uH.value = EDGE.height[this.kind] || 500;
    u.uColor.value.setRGB(storm ? 0.2 : 0.86, storm ? 0.23 : 0.89, storm ? 0.27 : 0.92);
    this.curtain.scale.y = u.uH.value; this.mines.visible = this.buoys.visible = this.lamps.visible = this.kind === 'mines';
    this.lastP.set(1e9, 0, 0);
  },
  // the look, every frame: the fog thickening near the line, the curtain, the near mines bobbing, lightning in the storm
  draw(cam, dt, t) {
    if (!this.group) return;
    const p = cam.position, d = outside(p.x, p.z);
    gfx.edgeFog = 1 + ((EDGE.fogMax[this.kind] || 1) - 1) * ss(EDGE.fogFrom, EDGE.fogTo, d);
    const u = this.mat.uniforms; u.uTime.value = t; u.uLum.value = Math.min(1, (gfx.waterLum ?? 1) * 1.6);
    if (this.kind === 'storm') { this.nextFlash -= dt; if (this.nextFlash <= 0) { this.flashK = 1; this.nextFlash = EDGE.flash[0] + Math.random() * (EDGE.flash[1] - EDGE.flash[0]); } this.flashK = Math.max(0, this.flashK - dt * 3.5); u.uFlash.value = this.flashK * (this.flashK > 0.5 || this.flashK < 0.3 ? 1 : 0.2); }
    else u.uFlash.value = 0;
    if (this.kind !== 'mines') return;
    if (p.distanceToSquared(this.lastP) > 900) { // the nearest mines, picked again when the camera has moved 30 m
      this.lastP.copy(p); const L = this.minePts.filter((m) => Math.abs(m.x - p.x) < 4000 && Math.abs(m.z - p.z) < 4000);
      L.sort((a, b) => (a.x - p.x) ** 2 + (a.z - p.z) ** 2 - (b.x - p.x) ** 2 - (b.z - p.z) ** 2); this.near = L.slice(0, EDGE.mines.show);
    }
    let nm = 0, nb = 0;
    for (const m of this.near) {
      const y = waveHeight(m.x, m.z);
      if (m.buoy && nb < 24) { _o.position.set(m.x, y - 0.6, m.z); _o.rotation.set(0.1 * Math.sin(t + m.ph), 0, 0.1 * Math.cos(t * 0.8 + m.ph)); _o.scale.setScalar(1); _o.updateMatrix(); this.buoys.setMatrixAt(nb, _o.matrix); _o.position.y += 3.0; _o.updateMatrix(); this.lamps.setMatrixAt(nb, _o.matrix); nb++; }
      else { _o.position.set(m.x, y - 0.25, m.z); _o.rotation.set(0.15 * Math.sin(t * 0.9 + m.ph), m.ph, 0.15 * Math.cos(t * 0.7 + m.ph)); _o.scale.setScalar(1); _o.updateMatrix(); this.mines.setMatrixAt(nm++, _o.matrix); }
    }
    this.mines.count = nm; this.buoys.count = nb; this.lamps.count = nb;
    this.mines.instanceMatrix.needsUpdate = this.buoys.instanceMatrix.needsUpdate = this.lamps.instanceMatrix.needsUpdate = true;
    this.lamps.visible = (t % 1.6) < 0.8; // the lamps blink
  },
  // the rules, every step of the battle: the countdown for the player's vehicle and what happens when it runs out
  update(dt, veh, world) {
    if (!veh || !veh.alive) { this.out = false; this.left = EDGE.grace; return; }
    const d = outside(veh.pos.x, veh.pos.z), was = this.out;
    this.out = d > 0;
    if (!this.out) { this.left = EDGE.grace; return; }
    if (!was) world.say(this.kind === 'mines' ? 'Leaving combat area: Extro minefield ahead' : this.kind === 'storm' ? 'Leaving combat area: storm wall ahead' : 'Leaving combat area: fog bank ahead', 'bad');
    this.left = Math.max(0, this.left - dt);
    if (this.left > 0) return;
    const v = veh.vel, out = outside(veh.pos.x + v.x, veh.pos.z + v.z) - d; if (out < 0) return; // turned back: spared
    veh.damage(veh.maxHp * EDGE.burn * dt, null, null, null);
    if (this.kind === 'mines' && veh.kind !== 'jet' && veh.kind !== 'heli') { this.boomT -= dt; if (this.boomT <= 0) { this.boomT = EDGE.boom; const a = Math.random() * 6.28, r = (veh.radius || 20) * 0.9; fx.explosion(new THREE.Vector3(veh.pos.x + Math.cos(a) * r, 1, veh.pos.z + Math.sin(a) * r), 10); } }
  },
};
