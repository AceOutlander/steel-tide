// The sky's extras by map and time (item 10 run B): stars and the moon's disc at night, and the lightning of a storm map
// (js/world/maps.js lightning): a jagged bolt far off, the sky and the sea lit for a moment, the thunder a little later
// (sound travels about 340 m a second). Look only: nothing here touches the battle, so it may use Math.random.
import * as THREE from 'three';
import { gfx } from '../gfx/renderer.js';
import { LOOK } from '../core/config.js';
import { audio } from '../audio/audio.js';
import { mulberry32 } from '../core/util.js';

// placeholder: invented values, tuned by eye on the test PC. stars: how many, their size (px); moon: its disc's size
// (radius as a share of its distance); bolt: how far from the camera (m, min max), its height (m), how long it shows (s),
// how much the sky light jumps (x the usual), thunder's delay cap (s).
export const WEATHER = {
  placeholder: true,
  stars: { n: 900, size: 1.6 }, moon: 0.018,
  bolt: { near: 2500, far: 8000, top: 2600, show: 0.32, flash: 5, thunderMax: 7 },
};

const _v = new THREE.Vector3();
export const weather = {
  map: null, nextBolt: 6, flashK: 0, boltT: 0, built: false,
  build() {
    if (this.built) return; this.built = true; const scene = gfx.scene;
    // stars: points on a dome round the camera, brighter and denser overhead
    const rnd = mulberry32(4242), n = WEATHER.stars.n, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      let x, y, z, l; do { x = rnd() * 2 - 1; y = rnd(); z = rnd() * 2 - 1; l = Math.hypot(x, y, z); } while (l > 1 || l < 0.2 || y / l < 0.04);
      const k = 1 / l; pos.set([x * k, y * k, z * k], i * 3); const b = 0.35 + 0.65 * rnd() * rnd(), w = rnd(); col.set([b * (0.85 + 0.15 * w), b * 0.92, b * (1.05 - 0.1 * w)], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ size: WEATHER.stars.size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0.9 }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; this.stars.visible = false; scene.add(this.stars);
    // the moon: a pale disc where the night's light comes from, with a soft halo
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.36, 'rgba(240,244,255,1)'); gr.addColorStop(0.42, 'rgba(200,215,255,0.35)'); gr.addColorStop(1, 'rgba(160,180,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(150,160,175,0.25)'; for (const [a, b, r] of [[52, 54, 9], [74, 70, 7], [60, 78, 5], [76, 50, 4]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.moon = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
    this.moon.frustumCulled = false; this.moon.renderOrder = -8; this.moon.visible = false; scene.add(this.moon);
    // the bolt: a ribbon of 14 segments, rebuilt at each strike
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(15 * 2 * 3), 3));
    const idx = []; for (let i = 0; i < 14; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } bg.setIndex(idx);
    this.bolt = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.2, 4), fog: false, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.bolt.frustumCulled = false; this.bolt.visible = false; scene.add(this.bolt);
  },
  setMap(M) { this.build(); this.map = M; this.nextBolt = 3 + Math.random() * 4; this.flashK = 0; this.boltT = 0; this.bolt.visible = false; },
  strike(cam) {
    const B = WEATHER.bolt, a = Math.random() * 6.283, d = B.near + Math.random() * (Math.min(B.far, cam.far * 0.75) - B.near), x = cam.position.x + Math.cos(a) * d, z = cam.position.z + Math.sin(a) * d;
    const p = this.bolt.geometry.attributes.position, w = 9 + d * 0.004; let bx = x, bz = z;
    for (let i = 0; i <= 14; i++) {
      const y = B.top * (1 - i / 14); if (i) { bx += (Math.random() - 0.5) * 220; bz += (Math.random() - 0.5) * 220; }
      _v.set(bz - cam.position.z, 0, -(bx - cam.position.x)).normalize().multiplyScalar(w * (1 - i / 20)); // (across the line of sight)
      p.setXYZ(i * 2, bx - _v.x, y, bz - _v.z); p.setXYZ(i * 2 + 1, bx + _v.x, y, bz + _v.z);
    }
    p.needsUpdate = true; this.bolt.geometry.computeBoundingSphere(); this.boltT = B.show; this.flashK = 1;
    const delay = Math.min(B.thunderMax, d / 340); if (audio.ready) audio.play('thunderclap', { vol: Math.max(0.25, 1 - d / 9000), at: delay });
  },
  // each frame: the stars and the moon follow the camera; lightning on a storm map
  update(cam, dt) {
    if (!this.built) return;
    const night = gfx.tod === 'night' && !gfx.rainOn && !gfx.underwater, L = LOOK.time.night;
    this.stars.visible = night && !!L.stars; this.moon.visible = night && !!L.moon;
    if (night) {
      this.stars.position.copy(cam.position); this.stars.scale.setScalar(cam.far * 0.9); // (inside the far plane, which the presets set)
      const D = cam.far * 0.85; this.moon.position.copy(cam.position).addScaledVector(gfx.sunDir, D); this.moon.scale.setScalar(D * WEATHER.moon * 2 * 2.6); this.moon.lookAt(cam.position);
    }
    const M = this.map, storm = M && M.lightning && gfx.rainOn;
    if (storm && dt > 0) {
      this.nextBolt -= dt; if (this.nextBolt <= 0) { this.strike(cam); this.nextBolt = M.lightning[0] + Math.random() * (M.lightning[1] - M.lightning[0]); }
    }
    if (this.boltT > 0) { this.boltT -= dt; this.bolt.visible = this.boltT > 0 && (this.boltT > WEATHER.bolt.show * 0.6 || this.boltT < WEATHER.bolt.show * 0.3); }
    else this.bolt.visible = false;
    const was = this.flashK; this.flashK = Math.max(0, this.flashK - dt * 2.8);
    if ((was > 0 || this.flashK > 0) && !gfx.underwater) {
      const k = this.flashK * (this.flashK > 0.55 || (this.flashK < 0.4 && this.flashK > 0.2) ? 1 : 0.35);
      gfx.hemi.intensity = gfx.base.hemiI * (1 + WEATHER.bolt.flash * k); gfx.scene.fog.color.copy(gfx.airFog).multiplyScalar(1 + 1.6 * k);
    }
  },
};
