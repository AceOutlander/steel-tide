// Weapon skin fairness check (item 13: js/core/skins.js FAIR, js/units/v2/skinlook.js). On any ?devtest page:
//   const m = await import('./tools/tests/skincheck.js'); await m.run()
//   -> { pass, fail: [[check, detail], ...], all: [[check, 'pass' | 'FAIL', detail], ...], cover: {skin: [ads share, centre px]} }
// Every M4A1 skin and Karambit finish is built beside the plain model and measured by the game's own renderer (pixels read
// from an offscreen target against a key colour, so shader motion, see-through paint and particles all count):
//   - the same muzzle, sight, eye, hip, wrists, butt and length (aim point, sight line and hands unchanged)
//   - from the side, top and front (orthographic) at six moments and right after a shot, the skinned gun reaches no more
//     than FAIR.grow past the plain one on any side (knives the same)
//   - aimed through the default sight (iron sights, from the eye at the ADS field of view) the skin covers no more of the
//     picture than the plain gun + FAIR.ads, and nothing more inside the middle FAIR.centre of the picture
//   - particles (mist, motes, rays) start within FAIR.reach of the plain model's box
//   - no lights anywhere; the far levels (lod >= FAIR.far) carry no add-ons and keep the plain outline
// The rules side (tiers, odds, cap, trade-up, no money) is tools/tests/skincheck.node.mjs. Silent; touches no save.
import * as THREE from 'three';
import { SKINS, FAIR } from '../../js/core/skins.js';

const W = 320, KEY = [255, 0, 255];
let rt = null, buf = null;
function scene() { const s = new THREE.Scene(); s.background = new THREE.Color(1, 0, 1); s.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2)); const d = new THREE.DirectionalLight(0xffffff, 2); d.position.set(-1, 2, 1); s.add(d); return s; }
/** render `obj` with `cam` and return the mask of pixels that are not the key colour */
function mask(r, obj, cam) {
  if (!rt) { rt = new THREE.WebGLRenderTarget(W, W, { samples: 0 }); buf = new Uint8Array(W * W * 4); }
  const sc = scene(), par = obj.parent; sc.add(obj); obj.updateMatrixWorld(true);
  const old = r.getRenderTarget(); r.setRenderTarget(rt); r.setClearColor(0xff00ff, 1); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, W, W, buf); r.setRenderTarget(old);
  sc.remove(obj); if (par) par.add(obj);
  const m = new Uint8Array(W * W); for (let i = 0; i < W * W; i++) { const d = Math.abs(buf[i * 4] - KEY[0]) + buf[i * 4 + 1] + Math.abs(buf[i * 4 + 2] - KEY[2]); m[i] = d > 18 ? 1 : 0; } return m;
}
/** the covered box of a mask in [0..1] of the frame: [x0, x1, y0, y1] (y from the bottom) */
function box(m) { let x0 = W, x1 = -1, y0 = W, y1 = -1; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : [x0 / W, (x1 + 1) / W, y0 / W, (y1 + 1) / W]; }
// three orthographic views over a 1.2 m frame round the gun's middle: [camera position, look-at up]
const VIEWS = { side: [[-2, 0, 0], [0, 1, 0]], top: [[0, 2, 0], [0, 0, -1]], front: [[0, 0, -2], [0, 1, 0]] };
function ortho(view, c, half) { const [p, up] = VIEWS[view], cam = new THREE.OrthographicCamera(-half, half, half, -half, 0.01, 10); cam.position.set(c.x + p[0], c.y + p[1], c.z + p[2]); cam.up.set(...up); cam.lookAt(c); cam.updateMatrixWorld(); return cam; }
/** the reach of a model in metres per view and side, the worst over the moments given */
async function extent(r, g, c, half, times, look) {
  const out = {}; for (const v of Object.keys(VIEWS)) { const cam = ortho(v, c, half); let b = null;
    for (const t of times) { look.hold(t); const bb = box(mask(r, g, cam)); if (bb) b = b ? [Math.min(b[0], bb[0]), Math.max(b[1], bb[1]), Math.min(b[2], bb[2]), Math.max(b[3], bb[3])] : bb; }
    out[v] = b ? b.map((x) => x * 2 * half) : null; }
  return out;
}
function grow(a, b) { let w = 0; for (const v of Object.keys(a)) { if (!a[v] || !b[v]) continue; w = Math.max(w, a[v][0] - b[v][0], b[v][1] - a[v][1], a[v][2] - b[v][2], b[v][3] - a[v][3]); } return w; }
const same = (a, b) => a === b || (a && b && a.isVector3 && b.isVector3 && a.distanceTo(b) < 1e-6) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) < 1e-6);
const GUN_KEYS = ['muzzle', 'sight', 'eye', 'hip', 'wristR', 'wristL', 'butt', 'len', 'stockZ', 'magPos', 'eject', 'zoom'], KNIFE_KEYS = ['pivot', 'tip', 'a', 'b'];
const lights = (g) => { let n = 0; g.traverse((o) => { if (o.isLight) n++; }); return n; };
const adds = (g) => { let n = 0; g.traverse((o) => { if (o.userData.skinAdd) n++; }); return n; };

export async function run() {
  const s = window.__steelTide, r = s.gfx.renderer, all = [], cover = {};
  const ok = (name, pass, detail = '') => all.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const { guns, buildGun } = await import('../../js/units/v2/guns.js'), { buildMelee, melee } = await import('../../js/units/v2/melee.js');
  const look = await import('../../js/units/v2/skinlook.js'), A = await import('../../js/core/arsenal.js');
  await guns.ready; if (melee.ready) await melee.ready;
  const statsBefore = JSON.stringify(A.GUN.m4a1);
  const times = [0, 0.9, 1.8, 2.7, 3.6, 4.5], held = look.skinClock.fixed;
  const H = { hold: (t) => look.holdSkinClock(t) };
  // ---------- the M4A1 ladder ----------
  const plain = buildGun('m4a1', {}, { lod: 0, fp: true }), c = new THREE.Vector3(0, 0, -0.1), half = 0.6;
  const pe = await extent(r, plain, c, half, [0], H), eye = plain.userData.eye, fov = 44;
  const ads = new THREE.PerspectiveCamera(fov, 1, 0.005, 20); ads.position.copy(eye); ads.lookAt(eye.x, eye.y, eye.z - 1); ads.updateMatrixWorld();
  const share = (m) => { let n = 0; for (let i = 0; i < m.length; i++) n += m[i]; return n / m.length; };
  const mid = (m) => { const rr = FAIR.centre * W, cx = W / 2; let n = 0; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cx) ** 2 <= rr * rr) n += m[y * W + x]; return n; };
  H.hold(0); const pm = mask(r, plain, ads), pShare = share(pm), pMid = mid(pm); cover.plain = [+pShare.toFixed(4), pMid];
  for (const sk of SKINS.filter((k) => k.item === 'm4a1')) {
    const g = buildGun('m4a1', {}, { lod: 0, fp: true, skin: sk.id, kc: 123 }), n = sk.name;
    ok(`${n}: dressed (userData.skin)`, g.userData.skin && g.userData.skin.id === sk.id);
    const diff = GUN_KEYS.filter((k) => !same(g.userData[k], plain.userData[k])); ok(`${n}: muzzle, sight line, aim point and hands unchanged`, !diff.length, diff.join(','));
    ok(`${n}: no lights`, lights(g) === 0, lights(g));
    // the reach, moving parts included, at six moments and just after a shot
    const ex = await extent(r, g, c, half, times, H); look.skinFire(g); g.userData.skin.fire.value = 2.7; const ex2 = await extent(r, g, c, half, [2.75, 2.9], H); g.userData.skin.fire.value = -99;
    const gw = Math.max(grow(pe, ex), grow(pe, ex2)); ok(`${n}: reaches no more than ${FAIR.grow * 1000} mm past the plain gun`, gw <= FAIR.grow + 2 * half / W, `${(gw * 1000).toFixed(1)} mm`);
    // the sight picture (iron sights, the default)
    let worst = 0, worstMid = 0; for (const t of [0, 1.2, 2.4, 3.6]) { H.hold(t); const m = mask(r, g, ads); worst = Math.max(worst, share(m)); worstMid = Math.max(worstMid, mid(m)); }
    cover[sk.id] = [+worst.toFixed(4), worstMid];
    ok(`${n}: ADS through the iron sights not blocked (picture covered <= plain + ${FAIR.ads * 100}%)`, worst <= pShare + FAIR.ads, `${(worst * 100).toFixed(2)}% vs plain ${(pShare * 100).toFixed(2)}%`);
    ok(`${n}: the middle of the sight picture as clear as the plain gun's`, worstMid <= pMid, `${worstMid} px vs ${pMid} px`);
    // particles
    const pb = new THREE.Box3().setFromObject(plain).expandByScalar(FAIR.reach); let far = 0;
    g.traverse((o) => { if (!o.isPoints && !/rays|motes|mist/.test(o.name)) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); if (!pb.containsBox(b)) far++; });
    ok(`${n}: particles start within ${FAIR.reach * 1000} mm of the gun`, far === 0, far);
    // far levels: paint only, plain outline
    for (let lod = FAIR.far; lod <= 2; lod++) {
      const f = buildGun('m4a1', {}, { lod, skin: sk.id }), fp = buildGun('m4a1', {}, { lod });
      ok(`${n}: lod ${lod} has no add-ons`, adds(f) === 0 && lights(f) === 0, adds(f));
      if (lod === FAIR.far) { const e1 = await extent(r, f, c, half, [0, 2.7], H), e0 = await extent(r, fp, c, half, [0], H), w = grow(e0, e1); ok(`${n}: lod ${lod} keeps the plain outline`, w <= 2 * 2 * half / W, `${(w * 1000).toFixed(1)} mm`); }
    }
  }
  // ---------- the Karambit finishes ----------
  const kp = buildMelee('karambit', { lod: 0, fp: true }), kc = new THREE.Vector3(0, 0, 0), kh = 0.15, ke = await extent(r, kp, kc, kh, [0], H);
  for (const sk of SKINS.filter((k) => k.item === 'karambit')) {
    const g = buildMelee('karambit', { lod: 0, fp: true, skin: sk.id }), n = sk.name;
    ok(`${n}: dressed`, g.userData.skin && g.userData.skin.id === sk.id);
    const diff = KNIFE_KEYS.filter((k) => !same(g.userData[k], kp.userData[k])); ok(`${n}: grip, pivot and tip unchanged`, !diff.length, diff.join(','));
    ok(`${n}: no lights`, lights(g) === 0);
    const ex = await extent(r, g, kc, kh, times, H), w = grow(ke, ex); ok(`${n}: reaches no more than ${FAIR.grow * 1000} mm past the plain knife`, w <= FAIR.grow + 2 * kh / W, `${(w * 1000).toFixed(1)} mm`);
    const f = buildMelee('karambit', { lod: FAIR.far, skin: sk.id }); ok(`${n}: lod ${FAIR.far} has no add-ons`, adds(f) === 0);
  }
  ok('the M4A1 stats are the same with skins built', JSON.stringify(A.GUN.m4a1) === statsBefore);
  ok('no skin id in the arsenal (skins never change a gun)', !JSON.stringify(A.GUN).includes('m4a1.'));
  look.holdSkinClock(held);
  const fail = all.filter((x) => x[1] === 'FAIL').map((x) => [x[0], x[2]]);
  return { pass: all.length - fail.length, of: all.length, fail, all, cover };
}
