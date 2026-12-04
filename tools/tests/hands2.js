// Close-ups of the first-person hands in every grip type, in first person and in the Armory's melee preview (a ?devtest page on
// the local test server, in a battle as a marine). Only LOOKS: no lock, no save, no sound. Made for hands run 2 (the owner's
// before / after pairs).
//   const h = await import('./tools/tests/hands2.js')
//   await h.all('before')          every picture below as h2-before-<what>.jpg in C:\dev\steel-tide-covers\mega-phase2\
//   (the h2-pair-<what>.jpg pictures, before left and after right, are put together by tools/tests/h2pairs.ps1)
//   await h.one('fp-butterfly', 'after')   one of them
// Each picture is two panels: LEFT the hand as the player sees it (from the eyes, or from the Armory's own camera), zoomed
// in on the hand; RIGHT the same hand from the thumb side, the camera on the hand (handshots.handcam), so a finger standing
// off the handle or cutting into it shows.
import * as H from './handshots.js';
import * as K from './meleeshots.js';

const S = () => window.__steelTide, DIR = 'mega-phase2';
async function post(canvas, name, dir = DIR, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name; }
const settle = (t = 0.6) => { const s = S(); s.app.advance(t); for (let i = 0; i < 14; i++) s.app.present(0.05, true, false); };
const W = 520, HT = 420;

/** the scene from `pos` looking at the right (s = 1) or left hand's palm, fov narrow -> a W x HT canvas */
function zoom(scene, arms, s, pos, fov = 20, bgc = 0x4a5560) {
  const st = S(), T = st.THREE, r = st.gfx.renderer; arms.updateMatrixWorld(true);
  const hand = arms.userData.fp.sides[s].B.hand, at = hand.localToWorld(new T.Vector3(-s * 0.012, -0.06, -0.004));
  const cam = new T.PerspectiveCamera(fov, W / HT, 0.01, 10); cam.position.copy(pos); cam.lookAt(at); cam.updateMatrixWorld();
  const bg = scene.background; scene.background = new T.Color(bgc); r.setRenderTarget(null);
  const src = r.domElement, sw = src.width, sh = src.height; r.render(scene, cam); scene.background = bg;
  const c = document.createElement('canvas'); c.width = W; c.height = HT; const w = Math.min(sw, sh * W / HT), h = w * HT / W;
  c.getContext('2d').drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, W, HT); return c;
}
/** the side view on the hand (the thumb side), into a W x HT canvas */
async function side(s, view = 'thumb', o = {}) { const c0 = await H.handcam(s, view, { dist: 0.24, fov: 34, ...o }), c = document.createElement('canvas'); c.width = W; c.height = HT; c.getContext('2d').drawImage(c0, 0, 0, W, HT); return c; }
function two(a, b, label) {
  const c = document.createElement('canvas'); c.width = W * 2 + 6; c.height = HT; const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(a, 0, 0); g.drawImage(b, W + 6, 0); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, 0, c.width, 22); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(label, 8, 16); return c;
}
// ---- the Armory's melee preview, built here the way js/ui/menus.js meleePreview builds it (the same arms, the same
// meleeView, the same tracks, the same camera point and lights): the menu itself cannot be stepped frame by frame ----
let AP = null;
async function armory(id) {
  const st = S(), T = st.THREE, { buildSoldier } = await import('../../js/units/v2/human.js'), { meleeView } = await import('../../js/sim/v2/meleeview.js'), { melee } = await import('../../js/units/v2/melee.js');
  const { cosmetics } = await import('../../js/core/cosmetics.js').catch(() => ({ cosmetics: null }));
  if (!AP) {
    const scene = new T.Scene(), sun = new T.DirectionalLight(0xffe6c8, 1.7); sun.position.set(-0.5, 1, 0.8); scene.add(sun, new T.HemisphereLight(0xcfd8e2, 0x2a2622, 0.6));
    const nat = st.player.unit.nation, uni = cosmetics ? cosmetics.outfit(nat).uniform : undefined;
    const arms = buildSoldier(nat, { parts: 'arms', lod: -1, uniform: uni }); arms.userData.rig2.bones[2].rotation.y = 0.2; arms.position.set(0, -1.68, -0.1);
    arms.traverse((o) => { o.frustumCulled = false; o.castShadow = false; }); scene.add(arms); AP = { scene, arms, view: meleeView() };
  }
  AP.scene.environment = st.gfx.scene.environment; AP.scene.environmentIntensity = 0.6;
  const { fparms } = await import('../../js/units/v2/fparms.js'); fparms.need(); for (let i = 0; i < 100 && !fparms.ready; i++) await new Promise((r) => setTimeout(r, 100));
  melee.need(); await melee.ready; AP.view.set(AP.arms, id); AP.view.pose('', 0, 0, null); AP.view.set(AP.arms, id); return AP;
}
async function armoryShot(id, anim, t, label) {
  const st = S(), T = st.THREE, A = await import('../../js/sim/v2/meleeanim.js'), ap = await armory(id), an = anim ? A.animOf(id, anim) : null;
  ap.view.pose(anim, t, an ? an.len : 0, null); ap.view.pose(anim, t, an ? an.len : 0, null);
  const a = zoom(ap.scene, ap.arms, 1, new T.Vector3(0.015, -0.03, 0.5), 15, 0x5a5048);
  // the side view: the camera on the preview's own hand
  const hand = ap.arms.userData.fp.sides[1].B.hand, q = hand.getWorldQuaternion(new T.Quaternion()), at = hand.localToWorld(new T.Vector3(-0.012, -0.075, -0.004));
  const cam = new T.PerspectiveCamera(34, W / HT, 0.02, 10); cam.position.copy(new T.Vector3(0, 0, -1).multiplyScalar(0.24).applyQuaternion(q).add(at)); cam.up.copy(new T.Vector3(1, 0, 0).applyQuaternion(q)); cam.lookAt(at); cam.updateMatrixWorld();
  const r = st.gfx.renderer, bg = ap.scene.background; ap.scene.background = new T.Color(0x4a5560); r.render(ap.scene, cam); ap.scene.background = bg;
  const b = document.createElement('canvas'); b.width = W; b.height = HT; const src = r.domElement, w = Math.min(src.width, src.height * W / HT), h = w * HT / W; b.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, W, HT);
  return two(a, b, label);
}
// ---- first person, in the battle ----
async function fpShot(what, label, o = {}) {
  const st = S(), T = st.THREE, fp = (await import('../../js/sim/v2/fpview.js')).fpview, Hd = await H.hold(what);
  if (o.aim) { st.input.mrmb = true; settle(1.2); }
  if (o.anim) { const A = await import('../../js/sim/v2/meleeanim.js'), M = st.player.unit.melee, an = A.animOf(M.id || what, o.anim); M.anim = o.anim; M.t = o.t; M.len = an.len; M.hitAt = -1; M.seq++; }
  st.app.present(0, false, false); const arms = Hd.arms;
  const a = zoom(fp.scene, arms, Hd.s, new T.Vector3(0, 0, 0), o.fov || 24);
  const b = await side(Hd.s, 'thumb', { noShield: Hd.shield });
  if (o.anim) { const M = st.player.unit.melee; M.anim = ''; M.t = 0; }
  if (o.aim) { st.input.mrmb = false; settle(0.5); }
  if (Hd.shield) { st.player.unit.toggleShield(false); settle(1.5); }
  return two(a, b, label);
}
export const LIST = {
  'armory-butterfly-rest': ['Armory, Butterfly Knife, at rest', () => armoryShot('butterfly', '', 0, 'Armory - Butterfly Knife at rest (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect1': ['', () => armoryShot('butterfly', 'inspect', 0.6, 'Armory - Butterfly Knife inspect 0.60 s: closing flick (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect2': ['', () => armoryShot('butterfly', 'inspect', 1.25, 'Armory - Butterfly Knife inspect 1.25 s: the fan (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect3': ['', () => armoryShot('butterfly', 'inspect', 2.15, 'Armory - Butterfly Knife inspect 2.15 s: open-and-close (left: Armory camera, right: thumb side)')],
  'armory-butterfly-inspect4': ['', () => armoryShot('butterfly', 'inspect', 3.95, 'Armory - Butterfly Knife inspect 3.95 s: snap open (left: Armory camera, right: thumb side)')],
  'armory-navyknife': ['', () => armoryShot('navyknife', '', 0, 'Armory - Navy Knife at rest (left: Armory camera, right: thumb side)')],
  'armory-karambit': ['', () => armoryShot('karambit', '', 0, 'Armory - Karambit at rest (left: Armory camera, right: thumb side)')],
  'armory-karambit-inspect-end': ['', () => armoryShot('karambit', 'inspect', 3.9, 'Armory - Karambit inspect 3.90 s: the end (left: Armory camera, right: thumb side)')],
  'fp-butterfly': ['', () => fpShot('butterfly', 'First person - Butterfly Knife held (left: from the eyes, zoomed; right: thumb side)')],
  'fp-navyknife': ['', () => fpShot('navyknife', 'First person - Navy Knife held (left: from the eyes, zoomed; right: thumb side)')],
  'fp-karambit': ['', () => fpShot('karambit', 'First person - Karambit held (left: from the eyes, zoomed; right: thumb side)')],
  'fp-m4a1-hip': ['', () => fpShot('rifleR', 'First person - M4A1 at the hip, firing hand (left: from the eyes, zoomed; right: thumb side)')],
  'fp-m4a1-aimed': ['', () => fpShot('rifleR', 'First person - M4A1 aimed, firing hand (left: from the eyes, zoomed; right: thumb side)', { aim: true })],
  'fp-pistol': ['', () => fpShot('pistolR', 'First person - USP .45, firing hand (left: from the eyes, zoomed; right: thumb side)')],
  'fp-mp5': ['', () => fpShot('mp5R', 'First person - MP5, firing hand (left: from the eyes, zoomed; right: thumb side)')],
  'fp-tec9': ['', () => fpShot('tec9R', 'First person - TEC-9, firing hand (left: from the eyes, zoomed; right: thumb side)')],
  'fp-tactical': ['', () => fpShot('tactical', 'First person - Tactical shield handle, left hand (left: from the eyes, zoomed; right: thumb side)', { fov: 30 })],
};
export async function one(what, tag = 'before', dir = DIR) { const c = await LIST[what][1](); return post(c, `h2-${tag}-${what}`, dir); }
export async function all(tag = 'before', only = Object.keys(LIST), dir = DIR) { const out = []; for (const k of only) out.push(await one(k, tag, dir)); return out; }
