// Pictures of the first-person hands (a ?devtest page on the local test server, in a battle as a marine). Only LOOKS: it
// drives the marine through his own methods, opens no lock, touches no save and makes no sound.
//   const h = await import('./tools/tests/handshots.js')
//   await h.holds('7-holds')            every hold in first person as one labelled sheet: each rifle at the hip and aimed, with a
//                                       vertical and an angled grip, the pistol, the Tactical shield, each melee weapon
//   await h.close('7-close', what)      the hands seen from outside the first-person scene: what = 'rifle' | 'pistol' | a melee id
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
  const main = o.main || A.defaultGun(u.nation, 'main').id, side = A.defaultGun(u.nation, 'side').id;
  u.setLoadout({ main: { id: main, fit: o.fit || {} }, side: { id: side, fit: {} }, ret: 'red', shield: o.shield || '', melee: o.melee || A.MELEE_DEFAULT });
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
const VIEWS = { rifle: [[[0.42, -0.08, -0.3], [0.1, -0.2, -0.42], 30, 'right'], [[-0.42, -0.02, -0.38], [0.06, -0.19, -0.6], 32, 'left'], [[0.12, -0.62, -0.5], [0.1, -0.18, -0.5], 40, 'below']],
  pistol: [[[0.4, -0.02, -0.38], [0.08, -0.14, -0.5], 30, 'right'], [[-0.3, -0.02, -0.38], [0.08, -0.14, -0.5], 30, 'left']],
  melee: [[[0.5, -0.05, -0.2], [0.2, -0.2, -0.42], 32, 'right'], [[-0.12, -0.02, -0.12], [0.2, -0.2, -0.42], 32, 'left']] };
export async function close(name = '7-close', what = 'rifle', dir = DIR) {
  if (what === 'rifle') await arm({}); else if (what === 'pistol') await arm({ side: true }); else { const v = await K.give(what); v.switchTo(2); settle(v.melee.cfg.equip + 0.5); }
  const out = []; for (const [pos, look, fov, tag] of VIEWS[what] || VIEWS.melee) out.push(await K.outside(name + '-' + what + '-' + tag, pos, look, fov, dir));
  return out;
}
