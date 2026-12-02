// Pictures and frame times for the sights and their reticles (a ?devtest page on the local test server, in a battle as a
// marine). Everything here only LOOKS: it drives the marine through his own methods, opens no lock, touches no save and
// makes no sound (devtest pages are muted).
//   const m = await import('./tools/tests/sightshots.js')
//   await m.aimed('holo_a', 'sunset', '5-aim-holo_a-sunset')     the main gun aimed through a sight, saved as a JPEG
//   await m.aimed('reflex_c', 'red', 'name', { side: true })      the same with the sidearm
//   await m.frame('scope3')                                       milliseconds a frame, aimed through a sight ('' = iron sights)
//   await m.look('sky' | 'water' | 'level')                        where the marine looks (a bright sky, dark water, the horizon)
// Pictures go through the test server's /__save into C:\dev\steel-tide-covers\<dir>\ (dir defaults to mega-phase2).
import * as A from '../../js/core/arsenal.js';

const S = () => window.__steelTide;
const DIR = 'mega-phase2';

async function post(canvas, name, dir = DIR, q = 0.92) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
/** the game canvas as it is drawn now (the world and the first-person gun); crop = the share of the height kept, about the middle */
export function grab(crop = 1, width = 0) {
  const s = S(), src = s.gfx.renderer.domElement, c = document.createElement('canvas');
  s.app.present(0, false, false);
  const h = Math.round(src.height * crop), w = Math.min(src.width, Math.round(h * 1.25)), k = width ? width / w : 1;
  c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, c.width, c.height); return c;
}
/** the marine's guns for this battle (the save is not touched): a sight on the main gun, or with side: true on the sidearm */
export async function give(sight = '', ret = 'red', o = {}) {
  const s = S(), u = s.player.unit, G = await import('../../js/units/v2/guns.js');
  if (s.app.state === 'paused') s.app.resume();
  u.invuln = s.world.t + 1e6; s.player.mode = 'first';
  const main = A.defaultGun(u.nation, 'main').id, side = A.defaultGun(u.nation, 'side').id;
  u.setLoadout({ main: { id: main, fit: o.side ? {} : { sight } }, side: { id: side, fit: o.side ? { sight } : {} }, ret, shield: '', melee: A.MELEE_DEFAULT });
  s.app.advance(0.3); u.selKey = o.side ? 'side' : 'main'; s.app.advance(0.8);
  G.guns.need(); await G.guns.ready; await new Promise((r) => setTimeout(r, 400)); s.app.advance(0.6);
  return u;
}
export function aim(on = true) { const s = S(); s.input.mrmb = !!on; s.app.advance(1.2); for (let i = 0; i < 12; i++) s.app.present(0.05, true, false); }
/** where the marine looks: 'sky' (up, away from the sun), 'water' (down over the side), 'level', or a pitch in radians */
export function look(where = 'level', yaw = null) {
  const s = S(); if (yaw !== null) s.player.yaw = yaw;
  s.player.pitch = typeof where === 'number' ? where : where === 'sky' ? 0.75 : where === 'water' ? -0.42 : 0.02; s.app.advance(0.4);
}
/** aimed through a sight, saved: the middle of the view (crop = the share of its height) */
export async function aimed(sight, ret, name, o = {}) {
  await give(sight, ret, o); aim(true); const c = grab(o.crop || 0.6, o.width || 900); if (!o.keep) { S().input.mrmb = false; }
  return name ? post(c, name, o.dir || DIR) : c;
}
/** several pictures side by side in one: cells = [[sight, reticle colour, label], ...] */
export async function sheet(cells, name, o = {}) {
  const cols = o.cols || Math.min(cells.length, 4), cw = o.cw || 420, shots = [];
  for (const [sight, ret, label] of cells) shots.push([await aimed(sight, ret, '', { ...o, width: cw, keep: true }), label || `${sight ? A.ATT[sight].name : 'Iron sights'} · ${A.RET[ret].name}`]);
  S().input.mrmb = false; S().app.advance(0.5);
  const ch = shots[0][0].height, rows = Math.ceil(shots.length / cols), out = document.createElement('canvas'); out.width = cols * cw; out.height = rows * ch; const c = out.getContext('2d');
  shots.forEach(([im, label], i) => { const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; c.drawImage(im, x, y); c.font = '600 17px system-ui, sans-serif'; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x, y, c.measureText(label).width + 16, 26); c.fillStyle = '#fff'; c.fillText(label, x + 8, y + 19); });
  return post(out, name, o.dir || DIR);
}
/** milliseconds a frame, aimed through a sight (the simulation stands still; every frame is drawn in full and waited for) */
export async function frame(sight = '', o = {}) {
  await give(sight, o.ret || 'red', o); aim(true);
  const s = S(), gl = s.gfx.renderer.getContext(), px = new Uint8Array(4), n = o.n || 200, run = (k) => { for (let i = 0; i < k; i++) s.app.present(1 / 60, false, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  run(30); const best = [];
  for (let r = 0; r < 3; r++) { const t0 = performance.now(); run(n); best.push((performance.now() - t0) / n); }
  s.input.mrmb = false; s.app.advance(0.4);
  return Math.round(Math.min(...best) * 100) / 100;
}
/** every sight's icon in one picture (the Gunsmith's cards draw the same SVG): rets = the reticle colour of each row of twelve */
export async function icons(name = '5-sight-icons', rets = ['red'], dir = DIR) {
  const { sightIcon } = await import('../../js/ui/sighticons.js'), ids = A.ATTACHMENTS.filter((a) => a.slot === 'sight' && A.GUNS.some((g) => g.ready && g.slots.sight.includes(a.id))).map((a) => a.id);
  const cw = 250, ch = 250, cols = 6, rows = Math.ceil(ids.length / cols) * rets.length, out = document.createElement('canvas'); out.width = cols * cw; out.height = rows * ch; const c = out.getContext('2d');
  c.fillStyle = '#23262a'; c.fillRect(0, 0, out.width, out.height);
  let n = 0;
  for (const ret of rets) for (const id of ids) {
    const x = (n % cols) * cw, y = Math.floor(n / cols) * ch; n++;
    const svg = sightIcon(id, ret).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="168" '), img = new Image();
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('icon not drawn: ' + id)); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    c.fillStyle = '#2f3337'; c.fillRect(x + 8, y + 8, cw - 16, ch - 16); c.drawImage(img, x + (cw - 192) / 2, y + 44);
    c.font = '600 19px system-ui, sans-serif'; c.fillStyle = '#fff'; c.fillText(A.ATT[id].name.toUpperCase(), x + 20, y + 36); c.font = '14px system-ui, sans-serif'; c.fillStyle = '#aeb6bd'; c.fillText(A.RET[ret].name, x + 20, y + ch - 22);
  }
  return post(out, name, dir);
}
