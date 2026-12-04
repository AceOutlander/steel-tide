// The scene's look beyond plain lighting (item 7 run B): one screen pass over the world for High and Ultra (haze, god rays,
// SSAO, the wet deck, depth of field while aiming), the grain and vignette laid over the finished picture (Medium and up,
// after the first-person gun), and the rain streaks drawn around the camera (every preset). Numbers: LOOK in
// js/core/config.js. Only renderer.js uses this file.
//
// AtmosPass reads the world's colour and depth (the effects chain's picture has a depth texture) and, per pixel:
//   - SSAO from depth alone: the normal from the depth's slopes, QUALITY[preset].ssao samples on a spiral (none below High);
//   - the wet deck (rain on): level surfaces above the sea darkened and given a sky sheen, a sun glint and ripple rings, the
//     rings fixed to the ship underfoot (deckInv) so they do not slide along a moving deck;
//   - haze: height fog thickest at the sea, warmer toward the sun (on top of the scene's own light fog);
//   - god rays: from each pixel QUALITY[preset].rays steps toward the sun on the screen, counting open sky (depth 1) near it: light
//     shafts through gaps in the island, the aircraft and the rigging, only with the sun low and in front;
//   - depth of field while aiming: focus on what is at the middle of the screen, the rest blurred a little by its distance
//     from it. The gun in hand is drawn afterwards (js/sim/v2/fpview.js), so it is always sharp.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LOOK } from '../core/config.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const ATMOS = `
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform mat4 projInv; uniform mat4 viewInv; uniform mat4 deckInv; uniform vec2 res; uniform float projY;
uniform vec3 sunW; uniform vec2 sunUv; uniform float sunVis; uniform vec3 sunCol; uniform vec3 fogCol; uniform vec3 skyCol;
uniform float hazeD; uniform float hazeF; uniform float hazeS; uniform float aoK; uniform float aoR; uniform float raysK;
uniform float dofPx; uniform float skyMix; uniform float wet; uniform float darken; uniform float time;
varying vec2 vUv;
vec3 viewPos(vec2 uv, float d) { vec4 p = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + vec2(1, 1)), f.x), f.y); }
// rain rings on a level wet surface: a few drops a cell, each a ring spreading and fading over its own short life
float ripples(vec2 p) {
  float r = 0.0;
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (k == 0 ? 2.2 : 3.1) + float(k) * 7.3, c = floor(q), f = fract(q) - 0.5;
    float h = rnd(c + float(k)), t = fract(time * (0.9 + h * 0.6) + h);
    vec2 o = vec2(rnd(c + 3.1), rnd(c + 5.7)) - 0.5; float d = length(f - o * 0.6);
    r += sin(clamp((d - t * 0.42) * 60.0, -3.1416, 3.1416)) * (1.0 - t) * smoothstep(0.42 * t + 0.06, 0.42 * t, d);
  }
  return r;
}
void main() {
  float d = texture2D(tDepth, vUv).x; vec3 col = texture2D(tColor, vUv).rgb; bool sky = d >= 0.99999;
  vec3 P = viewPos(vUv, sky ? 0.99999 : d);
  vec3 W = (viewInv * vec4(P, 1.0)).xyz, ro = viewInv[3].xyz, rd = normalize(W - ro);
#if DOF
  if (dofPx > 0.0) {
    float fz = max(2.0, -viewPos(vec2(0.5), texture2D(tDepth, vec2(0.5)).x).z), z = sky ? 1e6 : -P.z;
    float r = clamp(abs(1.0 / z - 1.0 / fz) * fz * 0.7, 0.0, 1.0) * dofPx; if (r > 0.4) {
      vec3 acc = col; float a0 = rnd(gl_FragCoord.xy) * 6.2832;
      for (int i = 0; i < 12; i++) { float t = sqrt((float(i) + 0.5) / 12.0), a = a0 + float(i) * 2.39996; acc += texture2D(tColor, vUv + vec2(cos(a), sin(a)) * t * r / res).rgb; }
      col = acc / 13.0; }
  }
#endif
  if (!sky) {
    vec3 N = normalize(cross(dFdx(P), dFdy(P)));
#if SSAO_N > 0
    if (aoK > 0.0) {
      float rad = clamp(aoR * projY * res.y * 0.5 / -P.z, 2.0, 70.0), a0 = rnd(gl_FragCoord.xy) * 6.2832, ao = 0.0;
      for (int i = 0; i < SSAO_N; i++) {
        float t = (float(i) + 0.5) / float(SSAO_N), a = a0 + float(i) * 2.39996; vec2 uv = vUv + vec2(cos(a), sin(a)) * rad * t / res;
        vec3 v = viewPos(uv, texture2D(tDepth, uv).x) - P; float l = length(v);
        ao += max(0.0, dot(N, v / max(l, 1e-4)) - 0.12) * clamp(1.0 - l / (aoR * 2.0), 0.0, 1.0);
      }
      col *= 1.0 - aoK * clamp(ao / float(SSAO_N) * 1.6, 0.0, 1.0);
    }
#endif
    if (wet > 0.0) {
      vec3 Nw = normalize(mat3(viewInv) * N);
      float lvl = smoothstep(0.82, 0.97, Nw.y) * step(3.0, W.y);
      if (lvl > 0.0) {
        // puddles where the deck dips (a soft noise fixed to the ship), damp everywhere else
        vec3 dk = (deckInv * vec4(W, 1.0)).xyz; float pd = smoothstep(0.52, 0.66, vnoise(dk.xz * 0.16) * 0.7 + vnoise(dk.xz * 0.6) * 0.3);
        float rp = ripples(dk.xz) * (0.35 + 0.65 * pd);
        vec3 n2 = normalize(Nw + vec3(rp * 0.08, 0.0, rp * 0.08));
        vec3 rf = reflect(rd, n2); float fr = mix(0.04, 1.0, pow(1.0 - max(0.0, dot(-rd, n2)), 5.0)) * mix(0.45, 1.0, pd);
        col *= 1.0 - darken * wet * lvl * (0.7 + 0.3 * pd);
        col = mix(col, skyCol, clamp(fr * wet * lvl * (0.5 + 0.9 * pd), 0.0, 0.85)) + sunCol * pow(max(0.0, dot(rf, sunW)), 120.0) * 4.0 * wet * lvl;
      }
    }
  }
  // haze: height fog (density hazeD at the sea, thinning with height by hazeF), warmer toward the sun
  { float L = sky ? 30000.0 : length(W - ro), ry = rd.y, b = hazeF;
    float f = hazeD * exp(-ro.y * b) * (abs(ry) > 1e-4 ? (1.0 - exp(-L * ry * b)) / (ry * b) : L);
    f = 1.0 - exp(-max(f, 0.0)); if (sky) f = mix(f * 0.55, 1.0, skyMix * smoothstep(-0.05, 0.25, rd.y) + skyMix * 0.6);
    vec3 hc = mix(fogCol, sunCol * 1.15, hazeS * pow(max(dot(rd, sunW), 0.0), 6.0));
    col = mix(col, hc, f); }
#if RAYS_N > 0
  if (raysK > 0.0 && sunVis > 0.0) {
    vec2 dl = (sunUv - vUv) / float(RAYS_N) * 0.92, uv = vUv + dl * rnd(gl_FragCoord.xy); float il = 1.0, acc = 0.0;
    vec2 asp = vec2(res.x / res.y, 1.0);
    // (only open sky near the sun gives light, so whatever stands in front of the sun casts a dark streak through the glow)
    for (int i = 0; i < RAYS_N; i++) { acc += step(0.99999, texture2D(tDepth, clamp(uv, 0.0, 1.0)).x) * exp(-length((uv - sunUv) * asp) * 7.0) * il; il *= 0.97; uv += dl; }
    float fall = exp(-length((vUv - sunUv) * asp) * 1.6);
    col += sunCol * (acc / float(RAYS_N)) * 3.0 * fall * raysK * sunVis;
  }
#endif
  gl_FragColor = vec4(col, 1.0);
}`;

export class AtmosPass extends Pass {
  constructor() {
    super(); this.ssaoN = -1; this.raysN = -1; this.dof = false;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, projInv: { value: new THREE.Matrix4() }, viewInv: { value: new THREE.Matrix4() }, deckInv: { value: new THREE.Matrix4() },
        res: { value: new THREE.Vector2(1, 1) }, projY: { value: 1 }, sunW: { value: new THREE.Vector3(0, 1, 0) }, sunUv: { value: new THREE.Vector2() }, sunVis: { value: 0 },
        sunCol: { value: new THREE.Color() }, fogCol: { value: new THREE.Color() }, skyCol: { value: new THREE.Color() }, hazeD: { value: 0 }, hazeF: { value: 0.05 }, hazeS: { value: 0 },
        aoK: { value: 0 }, aoR: { value: 1 }, raysK: { value: 0 }, dofPx: { value: 0 }, skyMix: { value: 0 }, wet: { value: 0 }, darken: { value: 0 }, time: { value: 0 },
      },
      vertexShader: VS, fragmentShader: ATMOS, depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  // sample counts are compiled in (a preset change rebuilds the shader once)
  setCounts(ssao, rays) {
    if (ssao === this.ssaoN && rays === this.raysN) return;
    this.ssaoN = ssao; this.raysN = rays; this.mat.defines = { SSAO_N: ssao, RAYS_N: rays, DOF: 1 }; this.mat.needsUpdate = true;
  }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.mat.uniforms; u.tColor.value = readBuffer.texture; u.tDepth.value = readBuffer.depthTexture;
    u.res.value.set(readBuffer.width, readBuffer.height);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
  }
  dispose() { this.mat.dispose(); this.quad.dispose(); }
}

// grain and vignette over the finished picture (after the gun in hand), one blended full-screen triangle
const FINISH = `
uniform float vig; uniform float grain; uniform float time; uniform vec2 res; varying vec2 vUv;
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = (vUv - 0.5) * vec2(res.x / res.y, 1.0); float v = vig * smoothstep(0.35, 1.05, length(c));
  float n = rnd(floor(gl_FragCoord.xy) + fract(time * 7.13) * 91.7), g = abs(n - 0.5) * 2.0 * grain;
  gl_FragColor = vec4(vec3(step(0.5, n)) * (g / (g + v + 1e-4)), clamp(g + v, 0.0, 1.0));
}`;
export function makeFinish() {
  const mat = new THREE.ShaderMaterial({ uniforms: { vig: { value: LOOK.post.vignette }, grain: { value: LOOK.post.grain }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } }, vertexShader: VS, fragmentShader: FINISH, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  return { mat, quad: new FullScreenQuad(mat) };
}

// rain streaks: line segments in a box that follows the camera, falling and wrapping, drawn in the world scene
const RAIN_VS = `
uniform vec3 camPos; uniform float time; uniform float box; uniform float speed; uniform float slant; attribute float tip; varying float vA;
void main() {
  vec3 fall = vec3(slant, -1.0, slant * 0.4) * speed * time;
  vec3 p = mod(position + fall - camPos, box) - box * 0.5 + camPos;
  p -= vec3(slant, -1.0, slant * 0.4) * tip * 0.55;
  vA = 1.0 - tip * 0.85; vec4 mv = modelViewMatrix * vec4(p, 1.0); vA *= smoothstep(box * 0.5, box * 0.15, length(mv.xyz)) * smoothstep(0.3, 1.5, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const RAIN_FS = 'uniform float alpha; varying float vA; void main(){ gl_FragColor = vec4(0.78, 0.82, 0.88, alpha * vA); }';
export function makeRain(n = LOOK.rain.drops, box = LOOK.rain.box) {
  const pos = new Float32Array(n * 6), tip = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { const x = Math.random() * box, y = Math.random() * box, z = Math.random() * box; pos.set([x, y, z, x, y, z], i * 6); tip[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tip', new THREE.BufferAttribute(tip, 1));
  const mat = new THREE.ShaderMaterial({ uniforms: { camPos: { value: new THREE.Vector3() }, time: { value: 0 }, box: { value: box }, speed: { value: LOOK.rain.speed }, slant: { value: LOOK.rain.slant }, alpha: { value: 0.32 } }, vertexShader: RAIN_VS, fragmentShader: RAIN_FS, transparent: true, depthWrite: false, fog: false });
  const m = new THREE.LineSegments(g, mat); m.frustumCulled = false; m.renderOrder = 8; m.visible = false; m.name = 'rain';
  return m;
}
