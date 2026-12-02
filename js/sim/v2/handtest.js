// The first-person arms' pose test (developer pages only: dev.hands() in the console of a ?devtest or ?debugtest page).
// It builds first-person arms of its own (no battle needed), wears the Blender-built model on them (js/units/v2/fparms.js)
// and draws, in a scene and with a camera of its own:
//   <name>-poses     every named hand pose of js/sim/v2/handposes.js, close up from the palm and thumb side, then the
//                    range-of-motion sweeps: the elbow 0 / 45 / 90 / 140 degrees, the wrist rolled -90 .. 90 and bent
//                    -50 .. 50, the fingers from open to a fist
//   <name>-uniforms  the forearm, cuff and glove of every uniform of both nations
// The pictures go to the local test server (/__save, C:\dev\steel-tide-covers\<dir>\). The holds as they are in play
// (each gun at the hip and aimed, reload, the shields, the melee weapons) are tools/tests/handshots.js, in a battle.
import * as THREE from 'three';
import { buildSoldier } from '../../units/v2/human.js';
import { fparms } from '../../units/v2/fparms.js';
import { HAND_POSES } from './handposes.js';
import { UNIFORMS } from '../../units/v2/humankit.js';

const D = Math.PI / 180, CW = 300, CH = 260;
const VIEWS = { hand: [[-0.2, 1.3, -0.52], [0.198, 1.17, -0.37], 28], back: [[0.62, 1.3, -0.5], [0.198, 1.115, -0.34], 26], arm: [[1.05, 1.2, -0.5], [0.198, 1.13, -0.1], 30], fore: [[0.72, 1.33, -0.3], [0.198, 1.12, -0.27], 32] };
const ready = () => { fparms.need(); return new Promise((res, rej) => { let n = 0; const t = setInterval(() => { if (fparms.ready) { clearInterval(t); res(); } else if (++n > 200) { clearInterval(t); rej(new Error('the arm model did not load')); } }, 50); }); };
function makeArms(nation, uniform) { const a = buildSoldier(nation, { parts: 'arms', lod: -1, uniform }); a.traverse((o) => { o.frustumCulled = false; }); fparms.dress(a); return a; }
/** both arms set by hand (degrees): elbow bend, wrist roll, wrist bend toward the palm; left: false leaves the left arm hanging */
function setArms(a, el, roll = 0, flex = 0, left = true) {
  const b = a.userData.rig2.bones;
  for (const s of [1, -1]) { const ab = s > 0 ? 5 : 11, e = s > 0 || left ? el : 0; b[ab].rotation.set(0, 0, 0); b[ab + 1].rotation.set(e * D, 0, 0); b[ab + 2].rotation.set(0, s * roll * D, -s * flex * D); }
}
export async function handTest(gfx, o = {}, name = '7-posetest', dir = 'mega-phase2') {
  await ready();
  const r = gfx.renderer, src = r.domElement, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, CW / CH, 0.02, 10);
  scene.background = new THREE.Color(0x56606b); scene.add(new THREE.HemisphereLight(0xffffff, 0x777777, 3.2)); const sun = new THREE.DirectionalLight(0xffffff, 4.5); sun.position.set(-0.4, 1.2, -1); scene.add(sun);
  const shot = (ctx, i, cols, view, label) => {
    const [p, l, fov] = VIEWS[view]; cam.position.set(...p); cam.lookAt(new THREE.Vector3(...l)); cam.fov = fov; cam.aspect = src.width / src.height; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    r.setRenderTarget(null); r.render(scene, cam);
    const sh = src.height, sw = Math.min(src.width, sh * CW / CH), x = (i % cols) * CW, y = Math.floor(i / cols) * CH; ctx.drawImage(src, (src.width - sw) / 2, 0, sw, sh, x, y, CW, CH);
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, CW, 19); ctx.fillStyle = '#fff'; ctx.font = '13px sans-serif'; ctx.fillText(label, x + 6, y + 14);
  };
  const sheet = (n, cols) => { const c = document.createElement('canvas'); c.width = cols * CW; c.height = Math.ceil(n / cols) * CH; return c; };
  const post = async (c, nm) => { const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${dir}&name=${nm}.jpg`, { method: 'POST', body: blob }); return nm; };
  const out = [];
  // ---- every named pose, then the sweeps ----
  {
    const a = makeArms(o.nation || 'extro', o.uniform || 'fatigues'); scene.add(a);
    const names = Object.keys(HAND_POSES), sweeps = [['elbow 0', 'arm', 0, 0, 0], ['elbow 45', 'arm', 45, 0, 0], ['elbow 90', 'arm', 90, 0, 0], ['elbow 140', 'arm', 140, 0, 0],
      ['wrist roll -90', 'fore', 90, -90, 0], ['wrist roll -45', 'fore', 90, -45, 0], ['wrist roll 45', 'fore', 90, 45, 0], ['wrist roll 90', 'fore', 90, 90, 0], ['wrist bend -50', 'fore', 90, 0, -50], ['wrist bend 50', 'fore', 90, 0, 50],
      ['fingers open (back)', 'back', 90, 0, 0, 'open'], ['fingers half (back)', 'back', 90, 0, 0, 'relaxed'], ['fist (back)', 'back', 90, 0, 0, 'fist']];
    const cols = 6, c = sheet(names.length + sweeps.length, cols), ctx = c.getContext('2d'); let i = 0;
    for (const nm of names) { setArms(a, 90, 0, 0, false); fparms.set(a, 1, nm); fparms.set(a, -1, 'relaxed'); fparms.apply(a, 0); a.updateMatrixWorld(true); shot(ctx, i++, cols, 'hand', nm); }
    for (const [label, view, el, roll, flex, pose] of sweeps) { setArms(a, el, roll, flex, false); fparms.set(a, 1, pose || 'relaxed'); fparms.set(a, -1, 'relaxed'); fparms.apply(a, 0); a.updateMatrixWorld(true); shot(ctx, i++, cols, view, label); }
    scene.remove(a); out.push(await post(c, name + '-poses'));
  }
  // ---- every uniform of both nations ----
  {
    const list = []; for (const n of ['aethia', 'extro']) for (const u of Object.keys(UNIFORMS)) list.push([n, u]);
    const cols = 6, c = sheet(list.length, cols), ctx = c.getContext('2d');
    list.forEach(([n, u], i) => { const a = makeArms(n, u); scene.add(a); setArms(a, 90, 0, 0, false); fparms.set(a, 1, 'relaxed'); fparms.set(a, -1, 'relaxed'); fparms.apply(a, 0); a.updateMatrixWorld(true); shot(ctx, i, cols, 'fore', n + ' ' + u); scene.remove(a); });
    out.push(await post(c, name + '-uniforms'));
  }
  return out;
}
