// The wrists of the first-person arms (wrist run, 4 Dec 2026): how far each hand is bent, turned sideways and rolled against
// its forearm, and pictures of every hold and animation from the eyes and from the side. A ?devtest page on the local test
// server, in a battle as a marine; it only LOOKS (no lock, no save, no sound).
//   const w = await import('./tools/tests/wristshots.js')
//   w.angles()                       now: { R: { bend, side, roll }, L: ... } in degrees (see below)
//   await w.held('butterfly')        put the marine in a hold (HOLDS) -> its angles
//   await w.pose('butterfly', 'w-before-butterfly')   one picture: first person | from the right | from the left, angles written on it
//   await w.strip('butterfly', 'equip', 'w-before-strip-butterfly-equip')   frames of an animation (melee: equip, inspect, swing,
//                                    second, quick; a gun: reload), each with its angles -> the worst of every frame
//   await w.all('before')            every hold and every strip, and the table of the worst angles
// THE ANGLES. The forearm's frame is the elbow's hinge (the upper arm's X: js/units/v2/human.js armIK builds both bones on
// it) and the forearm's own length (Y); in it the hand's turn is split into a twist about the forearm and a swing:
//   roll  the twist: + supination (palm turned toward the inside of the elbow), - pronation; 0 = the palm toward the body,
//         as the arm hangs in the bind pose (the arm's neutral)
//   bend  the swing toward the palm (+, flexion) or the back of the hand (-, extension)
//   side  the swing toward the thumb (+) or the little finger (-)
// The limits are js/sim/v2/handposes.js WRIST (bend, side; roll is carried by the forearm).
import * as K from './meleeshots.js';
import * as H from './handshots.js';

const S = () => window.__steelTide, DIR = 'mega-phase2', D = 180 / Math.PI;
async function post(canvas, name, dir = DIR, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name; }
const settle = (t = 0.6) => { const s = S(); s.app.advance(t); for (let i = 0; i < 14; i++) s.app.present(0.05, true, false); };
const fpv = async () => (await import('../../js/sim/v2/fpview.js')).fpview;
let FP = null; const armsOf = () => FP && FP.scene.children.find((c) => c.userData && c.userData.rig2);

/** the angles of one arm of a rig2 figure (s: 1 right, -1 left) */
export function armAngles(arms, s) {
  const T = S().THREE, b = arms.userData.rig2.bones, ab = s > 0 ? 5 : 11;
  arms.updateMatrixWorld(true);
  const qu = b[ab].getWorldQuaternion(new T.Quaternion()), ql = b[ab + 1].getWorldQuaternion(new T.Quaternion()), qh = b[ab + 2].getWorldQuaternion(new T.Quaternion());
  const x = new T.Vector3(1, 0, 0).applyQuaternion(qu), y = new T.Vector3(0, 1, 0).applyQuaternion(ql); x.addScaledVector(y, -x.dot(y)).normalize();
  const z = new T.Vector3().crossVectors(x, y), qb = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z));
  const r = qb.clone().invert().multiply(qh); if (r.w < 0) r.set(-r.x, -r.y, -r.z, -r.w);
  const tau = 2 * Math.atan2(r.y, r.w), tw = new T.Quaternion(0, Math.sin(tau / 2), 0, Math.cos(tau / 2)), sw = tw.clone().invert().multiply(r); if (sw.w < 0) sw.set(-sw.x, -sw.y, -sw.z, -sw.w);
  const ang = 2 * Math.acos(Math.min(1, sw.w)), sn = Math.sin(ang / 2), k = sn > 1e-6 ? ang / sn : 2;
  // (the visible wrist: the hand's own roll against the cuff, the twist bone nearest the wrist, if the model is on)
  const fp = arms.userData.fp, tw2 = fp && fp.sides[s].B.tw2; let cuff = null;
  if (tw2) { const qc = tw2.getWorldQuaternion(new T.Quaternion()), rc = qc.invert().multiply(qh); cuff = 2 * Math.atan2(rc.y, rc.w) * D; if (cuff > 180) cuff -= 360; if (cuff < -180) cuff += 360; }
  return { bend: -s * sw.z * k * D, side: sw.x * k * D, roll: -s * tau * D, cuff };
}
/** both arms of the first-person figure, now */
export function angles() { const a = armsOf(); if (!a) return null; S().app.present(0, false, false); return { R: armAngles(a, 1), L: armAngles(a, -1) }; }
const f0 = (v) => (v === null || v === undefined ? '-' : (v >= 0 ? '+' : '') + v.toFixed(0));
const line = (n, a) => `${n} bend ${f0(a.bend)} side ${f0(a.side)} roll ${f0(a.roll)} cuff ${f0(a.cuff)}`;

// the holds: what is in which hand (the hand that matters is measured; both are)
export const HOLDS = {
  m4a1: { o: { main: 'm4a1' } }, pistol: { o: { side: true } }, navyknife: { melee: 1 }, machete: { melee: 1 }, hatchet: { melee: 1 }, karambit: { melee: 1 }, butterfly: { melee: 1 },
  tactical: { o: { side: true, shield: 'tactical' }, shield: true }, heavy: { o: { side: true, shield: 'heavy' }, shield: true },   // (the shields last: one left up keeps a blade out of the hands)
};
export async function held(what) {
  const h = HOLDS[what], u0 = S().player.unit; FP = await fpv();
  if (u0.shield && u0.shield.want) { u0.toggleShield(false); settle(4); }   // (a shield left up keeps the blade out of the hands)
  if (h.melee) { const v = await K.give(what); v.switchTo(2); settle(v.melee.cfg.equip + 0.5); } else { const u = await H.arm(h.o); if (h.shield) { u.toggleShield(true); settle(2.5); } }
  return angles();
}
/** the first-person scene from a camera of our own, aimed at a point (both in the first-person camera's frame) -> canvas */
function look(pos, at, fov = 40, w = 640, h = 480) {
  const s = S(), T = s.THREE, r = s.gfx.renderer, src = r.domElement, cam = new T.PerspectiveCamera(fov, src.width / src.height, 0.01, 10);
  cam.position.set(...pos); cam.lookAt(new T.Vector3(...at)); cam.updateMatrixWorld();
  const bg = FP.scene.background; FP.scene.background = new T.Color(0x39424c); r.render(FP.scene, cam); FP.scene.background = bg;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const sw = src.height * w / h; c.getContext('2d').drawImage(src, (src.width - sw) / 2, 0, sw, src.height, 0, 0, w, h); return c;
}
function firstPerson(w = 640, h = 480) {
  const s = S(), src = s.gfx.renderer.domElement; s.app.present(0, false, false);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const sw = src.height * w / h; c.getContext('2d').drawImage(src, (src.width - sw) / 2, 0, sw, src.height, 0, 0, w, h); return c;
}
const wristAt = (s) => { const T = S().THREE, b = armsOf().userData.rig2.bones; return b[s > 0 ? 7 : 13].getWorldPosition(new T.Vector3()).toArray(); };
/** one row: first person | the right wrist from the right | the left wrist from the left, labelled */
function row(label, a) {
  const R = wristAt(1), L = wristAt(-1), cells = [firstPerson(), look([R[0] + 0.42, R[1] + 0.06, R[2] - 0.02], R, 40), look([L[0] - 0.42, L[1] + 0.06, L[2] - 0.02], L, 40)];
  S().app.present(0, false, false);
  const out = document.createElement('canvas'); out.width = 640 * 3 + 8; out.height = 480; const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height);
  cells.forEach((c, i) => g.drawImage(c, i * 644, 0));
  g.font = '600 15px system-ui, sans-serif'; g.textBaseline = 'top';
  const txt = [label, 'first person', 'right wrist, from the right: ' + line('R', a.R), 'left wrist, from the left: ' + line('L', a.L)];
  [[0, 0, txt[0] + ' | ' + txt[1]], [644, 0, txt[2]], [1288, 0, txt[3]]].forEach(([x, y, t]) => { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, Math.min(640, g.measureText(t).width + 12), 22); g.fillStyle = '#fff'; g.fillText(t, x + 6, y + 4); });
  return out;
}
/** the picture of the hold as it is now (after changes made by hand) */
export async function snap(label, name, dir = DIR) { S().app.advance(1 / 60); const a = angles(); await post(row(label, a), name, dir); return a; }
export async function pose(what, name, dir = DIR) { const a = await held(what); await post(row(what, a), name, dir); return a; }

// ---- animations: frames stepped through the real game, each measured --------------------------------------------------------
const worst = (list) => { const w = { bend: 0, side: 0, roll: 0, cuff: 0 }; for (const a of list) for (const k in w) if (a[k] !== null && Math.abs(a[k]) > Math.abs(w[k])) w[k] = a[k]; return w; };
/** frames of animation `anim` of `what` (a melee weapon: equip | inspect | swing | second | quick; m4a1 / pistol: reload) */
export async function strip(what, anim, name, n = 8, dir = DIR) {
  const s = S(), h = HOLDS[what]; await held(what); const u = s.player.unit;
  let len;
  if (h.melee) { const cfg = u.melee.cfg; if (anim === 'equip') { u.switchTo(0); settle(0.8); u.switchTo(2); } else if (anim === 'quick') { u.switchTo(0); settle(0.8); u.quickMelee(); } else if (anim === 'inspect') u.inspect(); else u.strike(anim === 'second' ? 'second' : 'swing'); len = u.melee.len || cfg.equip; }
  else { u.w.mag = 0; u.reload(); len = u.w.st.reload; }
  const STEP = 1 / 60, total = Math.round(len / STEP), cells = [], all = { R: [], L: [] }, ask = { R: [], L: [] }, rig = armsOf().userData.rig2; let at = 0;
  for (let f = 1; f <= total; f++) {
    s.app.advance(STEP); at++;
    rig.wrist = {}; const a = angles(); all.R.push(a.R); all.L.push(a.L); if (rig.wrist[1]) ask.R.push({ ...rig.wrist[1], cuff: null }); if (rig.wrist[-1]) ask.L.push({ ...rig.wrist[-1], cuff: null }); rig.wrist = null;
    if (cells.length < n && at >= Math.round(total * (cells.length + 1) / n)) cells.push({ c: firstPerson(480, 360), side: look(...((p) => [[p[0] + 0.42, p[1] + 0.06, p[2] - 0.02], p])(wristAt(h.o && !h.o.side ? -1 : 1)), 40, 480, 360), a, t: at * STEP });
  }
  const out = document.createElement('canvas'), cols = n, cw = 480, ch = 360; out.width = cols * (cw + 4); out.height = ch * 2 + 8; const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.font = '600 13px system-ui, sans-serif'; g.textBaseline = 'top';
  cells.forEach((c, i) => {
    const x = i * (cw + 4); g.drawImage(c.c, x, 0); g.drawImage(c.side, x, ch + 4);
    const s0 = h.o && !h.o.side ? 'L' : 'R', t1 = `${what} ${anim} ${c.t.toFixed(2)} s`, t2 = line(s0, c.a[s0]);
    [[0, t1], [ch + 4, t2]].forEach(([y, t]) => { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(t).width + 10, 20); g.fillStyle = '#fff'; g.fillText(t, x + 5, y + 3); });
  });
  await post(out, name, dir, 0.85); settle(0.5);
  return { R: worst(all.R), L: worst(all.L), askR: worst(ask.R), askL: worst(ask.L) };
}
export const STRIPS = [
  ['butterfly', 'equip'], ['butterfly', 'inspect'], ['butterfly', 'swing'], ['butterfly', 'second'], ['navyknife', 'swing'], ['navyknife', 'second'], ['navyknife', 'inspect'],
  ['machete', 'second'], ['hatchet', 'inspect'], ['karambit', 'inspect'], ['karambit', 'swing'], ['m4a1', 'reload'], ['pistol', 'reload'],
];
/** every hold and strip (tag: 'before' | 'after') -> { holds: {what: angles}, strips: {what-anim: worst} } */
export async function all(tag = 'before', dir = DIR) {
  const out = { holds: {}, strips: {} };
  for (const w of Object.keys(HOLDS)) out.holds[w] = await pose(w, `w-${tag}-${w}`, dir);
  for (const [w, a] of STRIPS) out.strips[w + '-' + a] = await strip(w, a, `w-${tag}-strip-${w}-${a}`, w === 'butterfly' && a === 'inspect' ? 10 : 8, dir);
  return out;
}

// ---- for posing: the hand.rot (js/sim/v2/meleeanim.js, [pitch, yaw, roll] degrees) that puts the right hand at the given
// angles against its forearm where the weapon's hold has the wrist now (bend + toward the palm, side + toward the thumb,
// roll + palm up; 0, 0, 0 = the hand straight on with the forearm, the palm toward the body). Read off the posed arm.
export async function natural(id, bend = 0, side = 0, roll = 0) {
  await held(id); const T = S().THREE, arms = armsOf(), b = arms.userData.rig2.bones; arms.updateMatrixWorld(true);
  const inv = arms.getWorldQuaternion(new T.Quaternion()).invert(), qu = inv.clone().multiply(b[5].getWorldQuaternion(new T.Quaternion())), ql = inv.clone().multiply(b[6].getWorldQuaternion(new T.Quaternion()));
  const x = new T.Vector3(1, 0, 0).applyQuaternion(qu), y = new T.Vector3(0, 1, 0).applyQuaternion(ql); x.addScaledVector(y, -x.dot(y)).normalize();
  const qb = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)));
  const v = new T.Vector3(side / D, 0, -bend / D), a = v.length(), sw = a > 1e-7 ? new T.Quaternion().setFromAxisAngle(v.normalize(), a) : new T.Quaternion();
  const hq = qb.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -roll / D)).multiply(sw), e = new T.Euler().setFromQuaternion(hq, 'YXZ');
  return [e.x * D, e.y * D, e.z * D].map((n) => Math.round(n));
}
