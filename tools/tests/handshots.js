// Pictures of the first-person hands (a ?devtest page on the local test server, in a battle as a marine). Only LOOKS: it
// drives the marine through his own methods, opens no lock, touches no save and makes no sound.
//   const h = await import('./tools/tests/handshots.js')
//   await h.holds('7-holds')            every hold in first person as one labelled sheet: each rifle at the hip and aimed, with a
//                                       vertical and an angled grip, the pistol, the Tactical shield, each melee weapon
//   await h.close('7-close', [holds])   the camera ON the hand, three views a hold (two look along the handle, in section)
//   await h.fit('hatchet')              closes the fingers onto the real handle, joint by joint -> the pose's numbers
// The pose test itself (every named pose, the sweeps, every uniform) is dev.hands() in the console: see js/sim/v2/handtest.js.
import * as A from '../../js/core/arsenal.js';
import * as K from './meleeshots.js';

const S = () => window.__steelTide, DIR = 'mega-phase2';
async function post(canvas, name, dir = DIR, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name; }
const settle = (t = 0.6) => { const s = S(); s.app.advance(t); for (let i = 0; i < 14; i++) s.app.present(0.05, true, false); };
/** a loadout for this battle only */
export async function arm(o = {}) {
  const s = S(), u = s.player.unit, G = await import('../../js/units/v2/guns.js'), SH = await import('../../js/units/v2/shields.js');
  if (s.app.state === 'paused') s.app.resume();
  u.invuln = s.world.t + 1e6; s.player.mode = 'first'; s.player.pitch = 0; s.input.mrmb = false;
  const main = o.main || A.defaultGun(u.nation, 'main').id, side = o.sidearm || A.defaultGun(u.nation, 'side').id;   // (o.sidearm: another sidearm, o.sfit: its parts)
  u.setLoadout({ main: { id: main, fit: o.fit || {} }, side: { id: side, fit: o.sfit || {} }, ret: 'red', shield: o.shield || '', melee: o.melee || A.MELEE_DEFAULT });
  s.app.advance(0.3); u.selKey = o.side ? 'side' : 'main'; s.app.advance(0.8);
  G.guns.need(); await G.guns.ready; if (o.shield) { SH.shields.need(); await SH.shields.ready; } await new Promise((r) => setTimeout(r, 350)); settle();
  return u;
}
function cell(ctx, i, cols, cw, ch, label) {
  const s = S(), src = s.gfx.renderer.domElement; s.app.present(0, false, false);
  const sh = src.height * 0.62, sw = Math.min(src.width, sh * cw / ch), x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
  ctx.drawImage(src, (src.width - sw) / 2, src.height - sh, sw, sh, x, y, cw, ch);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x, y, cw, 20); ctx.fillStyle = '#fff'; ctx.font = '13px sans-serif'; ctx.fillText(label, x + 6, y + 15);
}
export async function holds(name = '7-holds', dir = DIR) {
  const s = S(), cols = 5, cw = 380, ch = 300, out = document.createElement('canvas'); out.width = cols * cw; out.height = 3 * ch; const c = out.getContext('2d'); let i = 0;
  for (const id of ['m4a1', 'aug']) {
    await arm({ main: id }); cell(c, i++, cols, cw, ch, id + ' hip');
    s.input.mrmb = true; settle(1.2); cell(c, i++, cols, cw, ch, id + ' aimed'); s.input.mrmb = false; settle(0.5);
  }
  await arm({ main: 'm4a1', fit: { under: 'vgrip' } }); cell(c, i++, cols, cw, ch, 'm4a1 vertical grip');
  await arm({ main: 'm4a1', fit: { under: 'agrip' } }); cell(c, i++, cols, cw, ch, 'm4a1 angled grip');
  await arm({ side: true }); cell(c, i++, cols, cw, ch, 'pistol hip'); s.input.mrmb = true; settle(1.2); cell(c, i++, cols, cw, ch, 'pistol aimed'); s.input.mrmb = false; settle(0.5);
  const u = await arm({ side: true, shield: 'tactical' }); u.toggleShield(true); settle(2.5); cell(c, i++, cols, cw, ch, 'tactical shield + pistol'); u.toggleShield(false); settle(1.5);
  for (const id of A.MELEE.filter((m) => m.ready !== false).map((m) => m.id)) { const v = await K.give(id); v.switchTo(2); settle(v.melee.cfg.equip + 0.5); cell(c, i++, cols, cw, ch, id); v.switchTo(0); settle(0.8); }
  return post(out, name, dir);
}
// ---- the camera ON a hand ------------------------------------------------------------------------------------------------
// A hand's own frame (the right; the left is its mirror): fingers along -Y, palm toward -X, thumb side -Z. A handle held in
// a fist lies along Z, so the views from the thumb end and the little-finger end look ALONG the handle; their near plane
// cuts just in front of the hand, so the grip is seen in section with the fingers round it.
const fpv = async () => (await import('../../js/sim/v2/fpview.js')).fpview;
const armsOf = (fp) => fp.scene.children.find((c) => c.userData && c.userData.rig2);
const HOLDS = {
  m4a1: { s: -1, o: { main: 'm4a1' } }, aug: { s: -1, o: { main: 'aug' } }, vgrip: { s: -1, o: { main: 'm4a1', fit: { under: 'vgrip' } } }, agrip: { s: -1, o: { main: 'm4a1', fit: { under: 'agrip' } } },
  mp5: { s: -1, o: { main: 'mp5' } }, mp5R: { s: 1, o: { main: 'mp5' } }, mpx: { s: -1, o: { main: 'mpx' } }, mpxR: { s: 1, o: { main: 'mpx' } },
  tec9R: { s: 1, o: { side: true, sidearm: 'tec9' } }, tec9L: { s: -1, o: { side: true, sidearm: 'tec9' } }, mac11R: { s: 1, o: { side: true, sidearm: 'mac11' } }, mac11L: { s: -1, o: { side: true, sidearm: 'mac11' } },
  rifleR: { s: 1, o: { main: 'm4a1' } }, pistolR: { s: 1, o: { side: true } }, pistolL: { s: -1, o: { side: true } }, tactical: { s: -1, o: { side: true, shield: 'tactical' }, shield: true }, heavy: { s: -1, o: { side: true, shield: 'heavy' }, shield: true },
  navyknife: { s: 1, melee: 1 }, machete: { s: 1, melee: 1 }, hatchet: { s: 1, melee: 1 }, karambit: { s: 1, melee: 1 }, butterfly: { s: 1, melee: 1 },
};
/** put the marine in one of HOLDS and draw it once -> { s, fp, arms } */
export async function hold(what) {
  const H = HOLDS[what], st = S(), fp = await fpv();
  if (H.melee) { const v = await K.give(what); v.switchTo(2); settle(v.melee.cfg.equip + 0.5); } else { const u = await arm(H.o); if (H.shield) { u.toggleShield(true); settle(2.5); } }
  st.app.present(0, false, false); return { s: H.s, fp, arms: armsOf(fp), shield: !!H.shield };
}
/** one hand of the first-person arms from `view` ('thumb' | 'pinky' | 'palm' | 'back' | 'tips') -> a canvas */
export async function handcam(s = 1, view = 'thumb', o = {}) {
  const st = S(), T = st.THREE, fp = await fpv(), arms = armsOf(fp), r = st.gfx.renderer, hand = arms.userData.fp.sides[s].B.hand, dist = o.dist || 0.3;
  arms.updateMatrixWorld(true);
  const q = hand.getWorldQuaternion(new T.Quaternion()), at = hand.localToWorld(new T.Vector3(-s * 0.012, -0.075, -0.004));
  const dir = { thumb: [0, 0, -1], pinky: [0, 0, 1], palm: [-s, 0, 0], back: [s, 0, 0], tips: [0, -1, 0] }[view], end = view === 'thumb' || view === 'pinky';
  const cam = new T.PerspectiveCamera(o.fov || 30, 1.2, end ? dist - 0.05 : 0.02, 10);
  cam.position.copy(new T.Vector3(...dir).multiplyScalar(dist).applyQuaternion(q).add(at)); cam.up.copy(new T.Vector3(end ? s : 0, end ? 0 : 0, end ? 0 : -1).applyQuaternion(q)); cam.lookAt(at); cam.updateMatrixWorld();
  const sh = fp.shield, sv = sh && sh.visible; if (sh && o.noShield) sh.visible = false;
  const bg = fp.scene.background; fp.scene.background = new T.Color(0x4a5560); r.setRenderTarget(null); r.render(fp.scene, cam); fp.scene.background = bg; if (sh) sh.visible = sv;
  const src = r.domElement, c = document.createElement('canvas'), w = Math.min(src.width, src.height * 1.2); c.width = 420; c.height = 350; c.getContext('2d').drawImage(src, (src.width - w) / 2, 0, w, src.height, 0, 0, 420, 350); return c;
}
/** close-ups of the hands in each named hold, three views a hold, as one sheet (and one picture a hold with `each`) */
export async function close(name = '7-close', list = Object.keys(HOLDS), dir = DIR, views = ['thumb', 'palm', 'pinky']) {
  const out = document.createElement('canvas'); out.width = views.length * 420 * (list.length > 6 ? 2 : 1); const per = list.length > 6 ? 2 : 1; out.height = Math.ceil(list.length / per) * 350; const c = out.getContext('2d');
  for (let i = 0; i < list.length; i++) {
    const H = await hold(list[i]);
    for (let j = 0; j < views.length; j++) { const x = ((i % per) * views.length + j) * 420, y = Math.floor(i / per) * 350; c.drawImage(await handcam(H.s, views[j], { noShield: H.shield && views[j] !== 'thumb' }), x, y); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x, y, 420, 20); c.fillStyle = '#fff'; c.font = '13px sans-serif'; c.fillText(list[i] + ' (' + (H.s > 0 ? 'right' : 'left') + ' hand), from the ' + views[j] + ' side', x + 6, y + 15); }
    if (H.shield) { S().player.unit.toggleShield(false); settle(1.5); }
  }
  return post(out, name, dir);
}
// ---- fitting a hold to the real handle ------------------------------------------------------------------------------------
// Closes one hand's fingers onto whatever it holds, joint by joint (knuckle, then middle, then end joint): each joint turns
// until its own finger bone comes within the glove's thickness of the weapon's surface. -> the pose in degrees, as
// js/sim/v2/handposes.js writes it (for the right hand). The numbers there for each hold were made with this.
const FL = { idx: [0.041, 0.025, 0.022], mid: [0.045, 0.028, 0.023], rng: [0.041, 0.026, 0.022], pnk: [0.033, 0.020, 0.020] }, FN = ['idx', 'mid', 'rng', 'pnk'], MAXJ = [88, 102, 66];
export async function fit(what, o = {}) {
  const H = await hold(what), st = S(), T = st.THREE, { fparms } = await import('../../js/units/v2/fparms.js'), s = H.s, arms = H.arms, side = arms.userData.fp.sides[s], B = side.B, tg = side.tgt, D = Math.PI / 180;
  arms.updateMatrixWorld(true); const hp = B.hand.getWorldPosition(new T.Vector3());
  const meshes = [], vis = (m) => { for (let p = m; p; p = p.parent) if (!p.visible) return false; return true; };
  H.fp.scene.traverse((m) => { if (!m.isMesh || m.isSkinnedMesh || !vis(m) || !m.geometry.attributes.position || m.material.transparent) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); const c = m.geometry.boundingSphere.center.clone().applyMatrix4(m.matrixWorld); if (c.distanceTo(hp) - m.geometry.boundingSphere.radius * m.getWorldScale(new T.Vector3()).x < 0.2) meshes.push(m); });
  const dummy = new T.MeshBasicMaterial({ side: T.DoubleSide }), keep = meshes.map((m) => m.material); meshes.forEach((m) => { m.material = dummy; });
  const rc = new T.Raycaster(), DIRS = []; for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1], [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1]]) DIRS.push(new T.Vector3(...a).normalize());
  const near = (p, r) => { for (const d of DIRS) { rc.set(p, d); rc.far = r; if (rc.intersectObjects(meshes, false).length) return true; } return false; };
  const pose = () => { fparms.apply(arms, 0); arms.updateMatrixWorld(true); }, a = new T.Vector3(), b = new T.Vector3(), p = new T.Vector3();
  const touch = (bone, tip, r) => { bone.getWorldPosition(a); b.copy(tip).applyMatrix4(bone.matrixWorld); for (const k of [0.4, 0.7, 1]) if (near(p.lerpVectors(a, b, k), r)) return true; return false; };
  const res = {}, cur = (i) => Math.round(tg[i] / D);
  const skip = o.skip || [];
  FN.forEach((f, fi) => {
    const i0 = fi * 4; if (skip.includes(f)) { res[f] = [cur(i0), cur(i0 + 1), cur(i0 + 2), cur(i0 + 3)]; return; }
    tg[i0] = tg[i0 + 1] = tg[i0 + 2] = 0; const L = FL[f], bones = [B[f + '1'], B[f + '2'], B[f + '3']], hit = [];
    for (let j = 0; j < 3; j++) {
      let ang = 0, got = false; const tip = new T.Vector3(0, -L[j], 0);
      for (; ang <= MAXJ[j]; ang += 2) { tg[i0 + j] = ang * D; pose(); if (touch(bones[j], tip, 0.0112)) { got = true; break; } }
      if (got) ang = Math.max(0, ang - 2); else ang = [80, 94, 58][j]; tg[i0 + j] = ang * D; hit.push(got ? 1 : 0);
    }
    pose(); res[f] = [cur(i0), cur(i0 + 1), cur(i0 + 2), cur(i0 + 3)]; res[f + 'hit'] = hit.join('');
  });
  if (!skip.includes('th')) {   // the thumb: its base joint as the pose has it, the two outer joints close until they touch
    const TT = [new T.Vector3(-s * 0.010, -0.028, -0.020), new T.Vector3(-s * 0.007, -0.024, -0.014)], hit = [];
    for (let j = 1; j < 3; j++) { let ang = 0, got = false; for (; ang <= 56; ang += 2) { tg[16 + j * 3 + 2] = -ang * D; pose(); if (touch(B['th' + (j + 1)], TT[j - 1], 0.0128)) { got = true; break; } } if (got) ang = Math.max(0, ang - 2); else ang = 44; tg[16 + j * 3 + 2] = -ang * D; hit.push(got ? 1 : 0); }
    pose(); res.thhit = hit.join('');
  }
  res.th = [0, 1, 2].map((j) => [cur(16 + j * 3), cur(17 + j * 3), cur(18 + j * 3)]); res.cup = cur(25);
  meshes.forEach((m, i) => { m.material = keep[i]; }); dummy.dispose(); res.meshes = meshes.length;
  return res;
}
