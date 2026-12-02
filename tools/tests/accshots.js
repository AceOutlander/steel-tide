// Pictures and measurements of the accessories as worn (a ?devtest page on the local test server, in a battle). Only
// LOOKS: it builds its own figures in its own scene, opens no lock, touches no save and makes no sound.
//   const a = await import('./tools/tests/accshots.js')
//   await a.sheet('acc-binoculars-uniforms', ['binoculars'], { at: [0, 1.4, 0], dist: 1.5, views: [[0.5, 0.1]] })
//       one cell per outfit (COMBOS, or o.combos: [nation, uniform, helmet]) and view ([yaw, pitch]: 0 = from the front),
//       o.state: the animation state ('stand', 'crouch', 'run', 'aim'...), o.rifle: with the rifle
//   await a.probe('fatigues', 'combat', rays)     -> where each ray [origin, direction] first meets the figure in its
//       bind pose (distance in metres, null: a miss): the body's surface under an accessory, vest included
import * as THREE from 'three';
import { buildSoldier, animateSoldier } from '../../js/units/v2/human.js';
import { gear, accFiles } from '../../js/units/v2/gear.js';

const S = () => window.__steelTide, DIR = 'mega-phase2', wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function post(canvas, name, dir = DIR, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name; }
export const COMBOS = [['aethia', 'fatigues', 'combat'], ['extro', 'fatigues', 'combat'], ['aethia', 'drysuit', 'diver'], ['extro', 'drysuit', 'tacops'], ['aethia', 'heavy', 'heavy'], ['extro', 'heavy', 'heavy'],
  ['aethia', 'arctic', 'arctic'], ['extro', 'flightsuit', 'flight'], ['aethia', 'working', 'peaked'], ['extro', 'battle', 'combat'], ['aethia', 'jersey', 'cranial'], ['extro', 'khaki', 'peaked']];

export async function figure(nation, uniform, helmet, acc = [], o = {}) {
  const f = buildSoldier(nation, { uniform, helmet, acc, rifle: !!o.rifle, shadow: false }), rig = f.userData.rig2;
  await Promise.all([gear.load(rig.S.helmet), gear.load('uniform.' + rig.S.ukey), ...accFiles(rig.S.acc).map((k) => gear.load('acc.' + k))]); await wait(30);
  return f;
}

export async function probe(uniform, helmet, rays, nation = 'aethia', acc = []) {
  const f = await figure(nation, uniform, helmet, acc), rig = f.userData.rig2, m = rig.meshes[0], rc = new THREE.Raycaster();
  rig.skeleton.pose(); f.updateMatrixWorld(true);
  for (const mat of [].concat(m.material)) if (mat) mat.side = THREE.DoubleSide;
  return rays.map(([o, d, all]) => { rc.set(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize()); const h = rc.intersectObject(m, false); return all ? h.map((q) => +q.distance.toFixed(4)) : h[0] ? +h[0].distance.toFixed(4) : null; }); // (all: every crossing along the ray)
}

export async function sheet(name, acc, o = {}) {
  const s = S(), R = s.gfx.renderer, cw = o.cw || 380, ch = o.ch || 440, combos = o.combos || COMBOS, views = o.views || [[0.5, 0.1]], at = o.at || [0, 1.38, 0], dist = o.dist || 1.5;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(o.bg ?? 0x66727e); scene.environment = s.gfx.scene.environment; scene.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight(0xfff2e0, 3.0), hemi = new THREE.HemisphereLight(0xcfe0f2, 0x30363c, 1.0); scene.add(sun, hemi);
  const cam = new THREE.PerspectiveCamera(o.fov || 20, cw / ch, 0.05, 60), n = combos.length * views.length, cols = o.cols || Math.min(n, 6);
  const out = document.createElement('canvas'); out.width = cols * cw; out.height = Math.ceil(n / cols) * ch; const c = out.getContext('2d'); let i = 0;
  const keep = { cs: R.outputColorSpace, tm: R.toneMapping, te: R.toneMappingExposure, rt: R.getRenderTarget() }, src = R.domElement;
  for (const [nation, uniform, helmet] of combos) {
    const f = await figure(nation, uniform, helmet, acc, o); scene.add(f);
    animateSoldier(f, o.state || 'stand', 10, o.moving || 0, o.pitch || 0, { snap: true }); if (o.t) animateSoldier(f, o.state || 'stand', 10 + o.t, o.moving || 0, o.pitch || 0);
    f.updateMatrixWorld(true);
    for (const [yaw, pitch] of views) {
      cam.position.set(at[0] + dist * Math.sin(yaw) * Math.cos(pitch), at[1] + dist * Math.sin(pitch), at[2] - dist * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(at[0], at[1], at[2]);
      sun.position.set(cam.position.x - 0.8, cam.position.y + 1.6, cam.position.z - 0.2 * Math.sign(Math.cos(yaw)));
      R.setRenderTarget(null); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
      R.render(scene, cam);
      const sh = src.height, sw = Math.min(src.width, (sh * cw) / ch), x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
      c.drawImage(src, (src.width - sw) / 2, 0, sw, sh, x, y, cw, ch);
      c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x, y, cw, 20); c.fillStyle = '#fff'; c.font = '13px sans-serif'; c.fillText(`${nation} ${uniform} ${helmet}`, x + 6, y + 15); i++;
    }
    scene.remove(f);
  }
  R.outputColorSpace = keep.cs; R.toneMapping = keep.tm; R.toneMappingExposure = keep.te; R.setRenderTarget(keep.rt);
  await post(out, name, o.dir || DIR);
  return { name, cells: i, w: out.width, h: out.height };
}
