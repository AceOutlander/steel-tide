// The Gunsmith's picture of a reticle colour: the chosen sight's OWN reticle, large, seen through that sight (its housing
// round the window, or a scope's dark eyepiece ring, with a slight vignette) over a real scene: sky above, sea below, the
// sun's glare, a ship on the horizon. So a colour shows against the bright sky and the dark water at once, and a gradient
// is plain to see.
// The reticle is drawn by the SAME material the sight uses in battle (reticleMaterial in js/units/v2/guns.js), by the
// game's own renderer, straight to the screen's own canvas: what this shows is what the player gets. It is drawn into a
// corner of that canvas BEFORE the frame (the frame then paints over it) and copied from there into the page's small
// canvas, so there is no second graphics context and nothing is read back from the graphics card.
// The scene and the housings are painted once, here, on small canvases (no files): this game's own drawings.
import * as THREE from 'three';
import { ATT, RET, DEFAULT_RETICLE } from '../core/arsenal.js';
import { reticleMaterial, reticleAdapt, RETICLE_KIND, RETICLE_REACH } from '../units/v2/guns.js';
import { SIGHT_ICONS, ICON_W, ICON_H } from './sighticons.js';

const WINDOW = 0.74, LENS = 0.84;   // how much of the picture's half-size a 1x window's longer side, and a scope's lens, take
let scene = null, cam = null, sky = null, flat = null, win = null, lens = null, cover = null;
const covers = new Map(), boxes = new Map(), _vp = new THREE.Vector4(), _sc = new THREE.Vector4(), _sz = new THREE.Vector2();

// sky and sea, n pixels square, the horizon across the middle (a fixed picture: the same every time)
function paintScene(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'), hz = n * 0.5, u = n / 100;
  let g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, '#3f7cc0'); g.addColorStop(0.55, '#86b7e2'); g.addColorStop(1, '#dcecf6'); c.fillStyle = g; c.fillRect(0, 0, n, hz);
  g = c.createRadialGradient(n * 0.78, n * 0.14, 0, n * 0.78, n * 0.14, n * 0.34); g.addColorStop(0, 'rgba(255,252,238,.95)'); g.addColorStop(0.12, 'rgba(255,248,225,.55)'); g.addColorStop(1, 'rgba(255,245,220,0)'); c.fillStyle = g; c.fillRect(0, 0, n, hz);   // the sun's glare
  for (const [x, y, w, h, al] of [[18, 16, 26, 5, 0.85], [30, 13, 14, 4, 0.8], [9, 19, 12, 3, 0.7], [56, 27, 30, 5, 0.8], [66, 23, 14, 4, 0.75], [86, 33, 20, 3.4, 0.7], [36, 38, 22, 3, 0.6], [6, 41, 16, 2.4, 0.55], [70, 43, 26, 2.2, 0.5]]) {   // clouds: soft, flattened
    c.save(); c.translate(x * u, y * u); c.scale(w * u, h * u); g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(255,255,255,${al})`); g.addColorStop(0.6, `rgba(255,255,255,${al * 0.55})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore();
  }
  g = c.createLinearGradient(0, hz, 0, n); g.addColorStop(0, '#6f9dbb'); g.addColorStop(0.08, '#3f7397'); g.addColorStop(0.45, '#1c4a6c'); g.addColorStop(1, '#0b2338'); c.fillStyle = g; c.fillRect(0, hz, n, n - hz);   // the sea
  let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 420; i++) {   // the swell: streaks, finer and closer together toward the horizon
    const d = Math.pow(rnd(), 1.8), y = hz + 1 + d * (n - hz), len = (2 + d * 16) * u * (0.5 + rnd()), x = rnd() * n, light = rnd() < 0.55;
    c.fillStyle = light ? `rgba(190,222,240,${0.05 + 0.16 * rnd()})` : `rgba(4,18,32,${0.06 + 0.2 * rnd()})`; c.fillRect(x - len / 2, y, len, Math.max(1, (0.15 + d * 0.5) * u));
  }
  for (let i = 0; i < 150; i++) { const d = Math.pow(rnd(), 1.4), y = hz + 1 + d * (n - hz) * 0.8, x = n * 0.78 + (rnd() - 0.5) * (4 + d * 26) * u; c.fillStyle = `rgba(255,250,232,${0.25 + 0.5 * rnd()})`; c.fillRect(x, y, (0.5 + d * 2.4) * u * rnd(), Math.max(1, 0.2 * u)); }   // the sun's glitter
  c.fillStyle = '#6f8ea6'; c.beginPath(); c.moveTo(0, hz); c.lineTo(0, hz - 2.2 * u); c.quadraticCurveTo(8 * u, hz - 5.5 * u, 15 * u, hz - 2.6 * u); c.quadraticCurveTo(21 * u, hz - 4.4 * u, 27 * u, hz - 1.2 * u); c.lineTo(31 * u, hz); c.fill();   // far land
  const sx = 50 * u, s = 0.5 * u; c.fillStyle = '#2c3a47';   // a ship on the horizon, in the middle: hull, superstructure, bridge, mast, a gun
  c.beginPath(); c.moveTo(sx - 13 * s, hz - 1.2 * s); c.lineTo(sx + 15 * s, hz - 1.2 * s); c.lineTo(sx + 12.5 * s, hz + 0.3 * s); c.lineTo(sx - 11.5 * s, hz + 0.3 * s); c.fill();
  c.fillRect(sx - 5 * s, hz - 3.4 * s, 9 * s, 2.3 * s); c.fillRect(sx - 2.5 * s, hz - 5 * s, 4 * s, 1.7 * s); c.fillRect(sx - 0.6 * s, hz - 8 * s, 0.7 * s, 3.2 * s); c.fillRect(sx + 6 * s, hz - 2.2 * s, 3 * s, 1.1 * s);
  g = c.createLinearGradient(0, hz - 3 * u, 0, hz + 3 * u); g.addColorStop(0, 'rgba(226,238,246,0)'); g.addColorStop(0.5, 'rgba(226,238,246,.45)'); g.addColorStop(1, 'rgba(226,238,246,0)'); c.fillStyle = g; c.fillRect(0, hz - 3 * u, n, 6 * u);   // haze
  return cv;
}
// where a sight icon's window is, in the icon's units: its middle and half its width and height
function winBox(id) {
  let b = boxes.get(id); if (b) return b;
  const cv = document.createElement('canvas'); cv.width = ICON_W; cv.height = ICON_H; const c = cv.getContext('2d'), p = new Path2D(SIGHT_ICONS[id].win); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let y = 0.25; y < ICON_H; y += 0.5) for (let x = 0.25; x < ICON_W; x += 0.5) if (c.isPointInPath(p, x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  b = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2 + 0.25, hh: (y1 - y0) / 2 + 0.25 }; boxes.set(id, b); cv.width = cv.height = 0; return b;
}
// the sight seen from the eye, as a picture with a hole where its window is: the housing dark, a little of its detail,
// the window's edge, and a slight vignette inside the window. hole: the share of the picture's half-size the window's
// longer side takes.
function coverTexture(id, hole) {
  let t = covers.get(id); if (t) return t;
  const I = SIGHT_ICONS[id], B = winBox(id), N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const c = cv.getContext('2d'), k = (hole * N / 2) / Math.max(B.hw, B.hh);
  const body = new Path2D(I.body), glass = new Path2D(I.win), ink = new Path2D(I.ink);
  c.translate(N / 2, N / 2); c.scale(k, k); c.translate(-B.cx, -B.cy);
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 22; c.fillStyle = '#0b0d0f'; c.fill(body); c.shadowBlur = 0;   // the housing, close to the eye: dark, its outer edge soft
  const g = c.createLinearGradient(0, 0, ICON_W, ICON_H); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fill(body);
  c.strokeStyle = 'rgba(255,255,255,.085)'; c.lineWidth = 1; c.lineCap = 'round'; c.stroke(ink);
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.fill(glass); c.globalCompositeOperation = 'source-over';   // the window: seen through
  c.save(); c.clip(glass); const r = Math.max(B.hw, B.hh), v = c.createRadialGradient(B.cx, B.cy, r * 0.55, B.cx, B.cy, r * 1.28); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.5)'); c.fillStyle = v; c.fillRect(0, 0, ICON_W, ICON_H);
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 1.6; c.stroke(glass); c.strokeStyle = 'rgba(210,225,235,.22)'; c.lineWidth = 0.35; c.stroke(glass); c.restore();   // the window's inner edge and its bevel
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.onUpdate = () => { cv.width = cv.height = 0; t.onUpdate = null; };   // (the canvas is handed back once the picture is on the graphics card)
  covers.set(id, t); return t;
}
function setup() {
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(10, 1, 0.05, 20);
  const phone = document.documentElement.classList.contains('mobile'), cv = paintScene(phone ? 512 : 1024), tex = new THREE.CanvasTexture(cv), unit = new THREE.PlaneGeometry(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.onUpdate = () => { cv.width = cv.height = 0; tex.onUpdate = null; };
  const basic = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, depthWrite: false, ...o });
  sky = new THREE.Mesh(unit, basic({ map: tex })); sky.position.z = -5; sky.renderOrder = -20;                     // the scene, far behind
  flat = new THREE.Mesh(unit, basic({ color: 0x808080 })); flat.position.z = -5; flat.renderOrder = -20;          // (a plain mid grey in its place: for the checks)
  win = new THREE.Mesh(unit); win.position.z = -1; win.renderOrder = 6;                                           // a 1x sight's reticle plane
  lens = new THREE.Mesh(new THREE.CircleGeometry(1, 64)); lens.position.z = -1; lens.renderOrder = -10;           // a magnifying sight's lens
  cover = new THREE.Mesh(unit, basic({ transparent: true })); cover.position.z = -0.5; cover.renderOrder = 10;    // the housing, in front
  for (const m of [sky, flat, win, lens, cover]) { m.frustumCulled = false; scene.add(m); }
}
/**
 * Draw the preview into the bottom-left corner of the renderer's own canvas. -> the side of the square drawn, in the
 * canvas's own pixels. o: { size (pixels wanted, default 384), plain: a flat mid-grey background and no housing (checks) }.
 */
export function shoot(renderer, sightId, retId, o = {}) {
  if (!scene) setup();
  const a = ATT[sightId] && SIGHT_ICONS[sightId] && RETICLE_KIND[sightId] !== undefined ? ATT[sightId] : ATT.holo_a, kind = RETICLE_KIND[a.id], mag = a.zoom > 1, B = winBox(a.id), R = RETICLE_REACH[kind];
  // how wide the view is. A scope: the whole lens. A 1x sight: closed in until the reticle fills about half of the window
  // (never so far that a dot is all there is to see), the window's own shape kept
  const fx = WINDOW * B.hw / Math.max(B.hw, B.hh), fy = WINDOW * B.hh / Math.max(B.hw, B.hh), H = mag ? 1 : Math.max(R[0] / (0.56 * fx), R[1] / (0.56 * fy), 0.021);
  cam.fov = 2 * Math.atan(H) * 180 / Math.PI; cam.updateProjectionMatrix();
  const mesh = mag ? lens : win; win.visible = !mag; lens.visible = mag; mesh.material = reticleMaterial(kind, RET[retId] ? retId : DEFAULT_RETICLE, mag);
  if (mag) lens.scale.setScalar(LENS); else win.scale.set(2.04 * H, 2.04 * H, 1);
  sky.visible = !o.plain; flat.visible = !!o.plain; sky.scale.setScalar(10.2 * H); flat.scale.setScalar(10.2 * H);
  const z = !mag ? 1 : a.zoom >= 3 ? 3 : 1.8, map = sky.material.map; map.repeat.set(1 / z, 1 / z); map.offset.set((1 - 1 / z) / 2, (1 - 1 / z) / 2);   // a scope brings the scene closer
  cover.visible = !o.plain; if (cover.visible) { cover.material.map = coverTexture(a.id, mag ? LENS : WINDOW); cover.scale.setScalar(H); }
  const pr = renderer.getPixelRatio(), buf = renderer.getDrawingBufferSize(_sz), px = Math.floor(Math.min(o.size || 384, buf.x, buf.y)), s = px / pr;
  renderer.getViewport(_vp); renderer.getScissor(_sc); const st = renderer.getScissorTest(), ac = renderer.autoClear, rt = renderer.getRenderTarget();
  renderer.setRenderTarget(null); renderer.setViewport(0, 0, s, s); renderer.setScissor(0, 0, s, s); renderer.setScissorTest(true); renderer.autoClear = true;
  const ad = reticleAdapt.value; reticleAdapt.value = 1; renderer.render(scene, cam); reticleAdapt.value = ad;   // (the picture is lit by itself, not by the battle's background)
  renderer.setViewport(_vp); renderer.setScissor(_sc); renderer.setScissorTest(st); renderer.autoClear = ac; renderer.setRenderTarget(rt);
  return px;
}
/** the preview, drawn and copied into a 2D canvas of the page (call it before the frame is drawn: the frame paints over the corner used) */
export function drawPreview(renderer, canvas, sightId, retId) {
  const px = shoot(renderer, sightId, retId, { size: canvas.width }), src = renderer.domElement, c = canvas.getContext('2d');
  c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, src.height - px, px, px, 0, 0, canvas.width, canvas.height);
}
/** for the checks: the reticle alone over flat mid grey, read back -> { n, data } (RGBA bytes, n x n, the bottom row first) */
export function readReticle(renderer, sightId, retId, size = 160) {
  const n = shoot(renderer, sightId, retId, { size, plain: true }), gl = renderer.getContext(), data = new Uint8Array(n * n * 4);
  gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, data); return { n, data };
}
