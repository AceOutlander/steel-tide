// The Armory's studio (item 9, Dec 2026): one "display case" drawn behind whatever the Armory shows, the same for the
// Loadout, the Gunsmith and the Outfits. A dark backdrop that falls to almost black at the edges, a round dark-metal
// turntable with a soft glow ring, a white key light from above-front and a rim light in the nation's colour (eased when
// the nation tab changes), a soft contact shadow, a subtle reflective floor, a light haze, faint blurred weapon racks far
// back, and the slow turn that stops while the player drags. Built the first time the Armory opens (a few meshes and
// four small canvas textures); nothing at game start and nothing in the Hangar.
//
// Cost: about ten draw calls for the studio. On PC presets (Medium and up) the item is drawn a second time, mirrored
// under the floor (the "reflection": the floor is drawn over it, partly see-through). On Mobile, Fast and Low that pass
// and the racks are left out, so the studio costs a handful of flat draws there.
//
// Sizes are in "pedestal radii": place() scales the whole studio to the item on show (a marine stands on a pedestal of
// about 0.75 m; a gun hovers over one about half its length across), so the framing is the same for every item.
import * as THREE from 'three';
import { NATIONS } from '../core/config.js';

const P = true; // placeholder: the owner has not set these numbers; they are invented, sensible values
export const STUDIO = {
  // the backdrop: a vignette behind everything (centre colour to the edge colour), and the haze it falls off into
  // the backdrop: a vignette behind everything (centre colour to the edge colour), the haze colour far things fade into,
  // and a darkening drawn over the whole picture at its edges (vignette: how dark the corners get, from where to where)
  backdrop: { centre: '#1a2026', mid: '#11151a', edge: '#07090b', at: [0.5, 0.4], fog: '#12161a', fogFar: 13, vignette: 0.8, from: 0.45, to: 1.0, placeholder: P },
  // the floor: unlit (a pool of light under the key, dark further out), fading into the backdrop; `reflect` is how much
  // of the mirrored item shows through it (PC only)
  floor: { pool: '#2a3239', mid: '#161b20', edge: '#12161a', radius: 10, solid: 1.8, reflect: 0.22, placeholder: P },
  // the turntable: dark metal, a glow ring on its edge (the nation's rim colour) and a soft halo on the floor round it
  pedestal: { color: '#15181b', roughness: 0.38, metalness: 0.9, height: 0.12, ring: 0.85, halo: 0.22, haloWide: 1.8, placeholder: P },
  // the contact shadow on the pedestal top (a gun hovers over it: its shadow is wider and fainter)
  shadow: { strength: 0.62, gunStrength: 0.32, placeholder: P },
  // lights: a white key from above-front, a rim from behind in the nation's colour, a little fill from the sky
  key: { color: '#fff3e6', intensity: 3.2, at: [0.7, 2.6, 2.2], placeholder: P },
  rim: { aethia: '#4aa3ff', extro: '#ff7a3a', intensity: 8, at: [-1.6, 1.8, -2.4], ease: 0.35, placeholder: P },   // ease: seconds to get most of the way to the new colour
  fill: { sky: '#9fb3c8', ground: '#0b0d10', intensity: 0.35, env: 0.45, envGun: 1.1, exposure: 0.55, placeholder: P },
  // the haze: a soft light behind the item (tinted a little by the rim colour), and faint weapon racks far back (PC only)
  haze: { color: '#7f93a8', strength: 0.24, tint: 0.25, back: 7, wide: 15, high: 8, placeholder: P },
  racks: { on: true, strength: 0.12, back: 10.5, wide: 20, high: 4.4, y: 2.6, placeholder: P },
  // the slow turn: radians a second (a gun turns a little slower), seconds of stillness after a drag before it turns
  // again, and seconds to ease the speed up or down
  turn: { speed: 0.24, gunSpeed: 0.16, resume: 2.5, ease: 0.8, placeholder: P },
};

const LITE = new Set(['mobile', 'fast', 'low']);
const col = (h) => new THREE.Color(h);
function canvasTex(w, h, draw, srgb = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a soft round spot: white in the middle to nothing at the edge (an alpha map for the shadow, the halo, the haze, the floor)
// (grey on black, opaque: an alpha map reads the green channel, and a see-through canvas would give hard edges)
const spot = (stops) => canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); for (const [at, a] of stops) { const v = Math.round(a * 255); g.addColorStop(at, `rgb(${v},${v},${v})`); } c.fillStyle = g; c.fillRect(0, 0, w, w); }, false);

const st = {
  built: false, group: null, lite: false, nation: 'aethia', rim: new THREE.Color(), want: new THREE.Color(), haze: new THREE.Color(),
  speed: 0, still: 0, R: 1, y: 0, gun: false, parts: {},
};

function build() {
  const C = STUDIO, g = new THREE.Group(); g.rotation.y = 0.5; g.name = 'studio';   // its open side faces the showroom camera (0.5 rad round)
  const p = st.parts;
  // the backdrop vignette (the scene's background while the Armory is open)
  p.bg = canvasTex(256, 256, (c, w, h) => {
    const [ax, ay] = C.backdrop.at, gr = c.createRadialGradient(ax * w, ay * h, 0, ax * w, ay * h, w * 0.72);
    gr.addColorStop(0, C.backdrop.centre); gr.addColorStop(0.45, C.backdrop.mid); gr.addColorStop(1, C.backdrop.edge); c.fillStyle = gr; c.fillRect(0, 0, w, h);
  });
  // the floor: solid round the pedestal, fading to nothing at its edge
  const fl = C.floor, fade = spot([[0, 1], [fl.solid / fl.radius, 1], [1, 0]]);
  const pool = canvasTex(128, 128, (c, w) => { const gr = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, fl.pool); gr.addColorStop(fl.solid / fl.radius, fl.mid); gr.addColorStop(1, fl.edge); c.fillStyle = gr; c.fillRect(0, 0, w, w); });
  p.floorMat = new THREE.MeshBasicMaterial({ map: pool, alphaMap: fade, transparent: true, depthWrite: false });
  p.floor = new THREE.Mesh(new THREE.CircleGeometry(fl.radius, 64).rotateX(-Math.PI / 2), p.floorMat); p.floor.renderOrder = 1; g.add(p.floor);
  // the turntable: one turned profile (a bevelled top with a groove, straight sides, a foot), dark metal
  const pd = C.pedestal, H = pd.height, prof = [[0, H], [0.93, H], [0.95, H - 0.008], [0.97, H], [0.995, H - 0.006], [1, H - 0.02], [1, 0.022], [1.04, 0.006], [1.04, 0], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  p.ped = new THREE.Mesh(new THREE.LatheGeometry(prof.reverse(), 72), new THREE.MeshStandardMaterial({ color: col(pd.color), roughness: pd.roughness, metalness: pd.metalness })); g.add(p.ped);
  // its glow ring (just under the top edge) and the halo it throws on the floor
  p.ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: pd.ring, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
  p.ring = new THREE.Mesh(new THREE.TorusGeometry(1.003, 0.006, 6, 96).rotateX(Math.PI / 2), p.ringMat); p.ring.position.y = H - 0.035; p.ring.renderOrder = 3; p.ped.add(p.ring);
  p.haloMat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: spot([[0, 0], [0.9 / pd.haloWide, 0], [1 / pd.haloWide, 1], [1.25 / pd.haloWide, 0.4], [1, 0]]), transparent: true, opacity: pd.halo, toneMapped: false, blending: THREE.AdditiveBlending, depthWrite: false });
  p.halo = new THREE.Mesh(new THREE.PlaneGeometry(pd.haloWide * 2, pd.haloWide * 2).rotateX(-Math.PI / 2), p.haloMat); p.halo.position.y = 0.003; p.halo.renderOrder = 2; g.add(p.halo);
  // the haze: a soft light behind the item, not fogged (it IS the haze)
  const hz = C.haze;
  p.hazeMat = new THREE.MeshBasicMaterial({ color: 0xffffff, alphaMap: spot([[0, 1], [0.35, 0.55], [1, 0]]), transparent: true, opacity: hz.strength, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  p.haze = new THREE.Mesh(new THREE.PlaneGeometry(hz.wide, hz.high), p.hazeMat); p.haze.position.set(0, hz.high * 0.32, -hz.back); p.haze.renderOrder = 2;   // (after the floor: it lights the far floor and the backdrop alike, no line between them) g.add(p.haze);
  // faint weapon racks far back: a rail and a row of long-gun shapes, blurred on a small canvas, lost in the haze
  const rk = C.racks;
  p.racks = new THREE.Mesh(new THREE.PlaneGeometry(rk.wide, rk.high), new THREE.MeshBasicMaterial({
    map: canvasTex(512, 112, (c, w, h) => {
      c.filter = 'blur(4px)'; c.fillStyle = '#c9d3dd';   // (uneven gaps and sizes: no row of identical blocks)
      for (const y of [34, 86]) { c.fillRect(0, y, w, 3); let x = 10 + (y > 50 ? 13 : 0); for (let i = 0; x < w - 10; i++) { const s = 0.8 + ((i * 7 + y) % 5) * 0.07; if ((i * 5 + y) % 7 !== 3) { c.fillRect(x, y - 24 * s, 4, 26 * s); c.fillRect(x - 1.5, y - 32 * s, 2.2, 10 * s); c.fillRect(x + 1, y - 7 * s, 5, 9 * s); } x += 26 + ((i * 11 + y) % 4) * 7; } }
      c.filter = 'none'; c.globalCompositeOperation = 'destination-in'; const m = c.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(0.3, '#000'); m.addColorStop(0.7, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h);
    }), transparent: true, opacity: rk.strength, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  p.racks.position.set(0, rk.y, -rk.back); p.racks.renderOrder = 0; g.add(p.racks);
  // the contact shadow: lives in the turntable (show.pivot), so a gun's long shadow turns with the gun
  p.shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: spot([[0, 1], [0.25, 0.75], [0.6, 0.25], [1, 0]]), transparent: true, opacity: C.shadow.strength, depthWrite: false });
  p.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), p.shadowMat); p.shadow.renderOrder = 2;
  p.shadowTurn = new THREE.Group(); p.shadowTurn.add(p.shadow);
  // the vignette: one quad over the whole picture, darkening its edges to almost black (no transform: it is in screen space)
  const bd = C.backdrop;
  p.vig = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { k: { value: bd.vignette }, a: { value: bd.from }, b: { value: bd.to }, edge: { value: col(bd.edge) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform float k, a, b; uniform vec3 edge; varying vec2 vUv; void main() { vec2 d = (vUv - 0.5) * vec2(1.6, 2.0); gl_FragColor = vec4(edge, k * smoothstep(a, b, length(d))); }',
    transparent: true, depthTest: false, depthWrite: false,
  }));
  p.vig.frustumCulled = false; p.vig.renderOrder = 10; g.add(p.vig);
  // the lights
  p.key = new THREE.DirectionalLight(col(C.key.color), C.key.intensity); p.key.position.fromArray(C.key.at);
  p.rimL = new THREE.DirectionalLight(0xffffff, C.rim.intensity); p.rimL.position.fromArray(C.rim.at);
  p.target = new THREE.Object3D(); p.key.target = p.target; p.rimL.target = p.target;
  p.fill = new THREE.HemisphereLight(col(C.fill.sky), col(C.fill.ground), C.fill.intensity);
  g.add(p.key, p.rimL, p.target, p.fill);
  st.group = g; st.built = true;
  st.rim.set(C.rim[st.nation] || NATIONS[st.nation].color); st.want.copy(st.rim); tint();
  return g;
}
function tint() {
  const p = st.parts; p.rimL.color.copy(st.rim); p.ringMat.color.copy(st.rim); p.haloMat.color.copy(st.rim);
  p.hazeMat.color.set(STUDIO.haze.color).lerp(st.rim, STUDIO.haze.tint);
}

export const studio = {
  STUDIO,
  get group() { return st.group; },
  get on() { return !!(st.group && st.group.visible); },
  /** the studio in the scene, on or off (off: the Hangar's sea floor is back; the scene's background and fog are the caller's) */
  show(scene, pivot, on, preset) {
    if (on && !st.built) scene.add(build());
    if (!st.built) return;
    st.group.visible = on; st.lite = LITE.has(preset);
    if (on && st.parts.shadowTurn.parent !== pivot) pivot.add(st.parts.shadowTurn);
    st.parts.shadowTurn.visible = on;
    st.parts.racks.visible = on && STUDIO.racks.on && !st.lite;
    if (on) { scene.background = st.parts.bg; scene.fog.color.set(STUDIO.backdrop.fog); }
  },
  /** sizes the studio to the item: floor (the floor's height in metres), R (the pedestal's radius in metres), top (where
   *  the item stands or hovers: the light's aim), dist (the camera's distance), gun (a hovering gun: its shadow is long),
   *  bare (no pedestal: the melee hands are drawn over the studio) */
  place({ floor, R, top, dist, gun = false, bare = false, len = 1, wide = 0.3, turn = 0 }, scene) {
    if (!st.built) return; const C = STUDIO, p = st.parts;
    st.R = R; st.y = floor; st.gun = gun; st.group.scale.setScalar(R); st.group.position.y = floor;
    p.target.position.set(0, (top - floor) / R, 0);
    p.ped.visible = p.halo.visible = !bare; p.shadowTurn.visible = !bare;
    // the shadow sits on the pedestal top: round under a figure, long and soft under a hovering gun (turned the way the gun lies)
    p.shadowTurn.position.y = floor + C.pedestal.height * R + 0.002 * R; p.shadowTurn.rotation.y = turn;
    if (gun) { p.shadow.scale.set(wide * 1.6, 1, len * 1.15); p.shadowMat.opacity = C.shadow.gunStrength; } else { p.shadow.scale.set(R * 1.3, 1, R * 1.3); p.shadowMat.opacity = C.shadow.strength; }
    if (scene && scene.fog) { scene.fog.near = dist * 1.7; scene.fog.far = dist * 1.7 + C.backdrop.fogFar * R; }   // (never on the item, even zoomed right out)
  },
  /** the nation whose rim light it is (eased in update) */
  nation(n) { if (n === st.nation && st.built) return; st.nation = n; st.want.set(STUDIO.rim[n] || NATIONS[n].color); if (!st.built) st.rim.copy(st.want); },
  /** the item stops turning (a new item, or the player dragging): it turns again after the pause */
  hold() { st.still = 0; st.speed = 0; },
  /** once a frame: eases the rim colour, and returns how far the item turns this frame (radians) */
  update(dt, dragging = false, gun = st.gun, turns = true) {
    if (!st.built) return 0;
    if (!st.rim.equals(st.want)) { const k = 1 - Math.exp(-dt / STUDIO.rim.ease); st.rim.lerp(st.want, k); if (Math.abs(st.rim.r - st.want.r) + Math.abs(st.rim.g - st.want.g) + Math.abs(st.rim.b - st.want.b) < 0.003) st.rim.copy(st.want); tint(); }
    const T = STUDIO.turn; if (dragging || !turns) { st.still = 0; st.speed = 0; return 0; }
    st.still += dt; const want = st.still >= T.resume ? (gun ? T.gunSpeed : T.speed) : 0;
    st.speed += (want - st.speed) * (1 - Math.exp(-dt / T.ease)); return st.speed * dt;
  },
  /** draws the showroom with the studio: on PC presets the item and the turntable mirrored under the floor first, then
   *  everything with the floor partly see-through over that reflection */
  render(R, scene, cam, pivot) {
    const C = STUDIO, p = st.parts, ex = R.toneMappingExposure; R.toneMappingExposure = C.fill.exposure;
    const reflect = !st.lite && C.floor.reflect > 0 && p.ped.visible;
    if (reflect) {
      const py = pivot.position.y, sy = pivot.scale.y, vis = [p.floor, p.halo, p.haze, p.racks, p.shadowTurn, p.vig].map((o) => o.visible);
      p.floor.visible = p.halo.visible = p.haze.visible = p.racks.visible = p.shadowTurn.visible = p.vig.visible = false;
      pivot.position.y = 2 * st.y - py; pivot.scale.y = -sy; p.ped.scale.y = -1;
      R.render(scene, cam);
      pivot.position.y = py; pivot.scale.y = sy; p.ped.scale.y = 1;
      [p.floor, p.halo, p.haze, p.racks, p.shadowTurn, p.vig].forEach((o, i) => { o.visible = vis[i]; });
      p.floorMat.opacity = 1 - C.floor.reflect;
      const bg = scene.background, ac = R.autoClear; scene.background = null; R.autoClear = false; R.clearDepth();
      R.render(scene, cam);
      scene.background = bg; R.autoClear = ac;
    } else { p.floorMat.opacity = 1; R.render(scene, cam); }
    R.toneMappingExposure = ex;
  },
  /** the turntable the item is on (show.pivot in menus.js; the pictures set its angle) */
  get turntable() { return st.parts.shadowTurn ? st.parts.shadowTurn.parent : null; },
  /** what the checks and the pictures read */
  get state() { return { nation: st.nation, rim: '#' + st.rim.getHexString(), want: '#' + st.want.getHexString(), speed: st.speed, still: st.still, lite: st.lite, R: st.R, floor: st.y }; },
};
