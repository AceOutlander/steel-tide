// Pictures and frame times for the sights and their reticles (a ?devtest page on the local test server, in a battle as a
// marine). Everything here only LOOKS: it drives the marine through his own methods, opens no lock, touches no save and
// makes no sound (devtest pages are muted).
//   const m = await import('./tools/tests/sightshots.js')
//   await m.aimed('holo_a', 'sunset', '5-aim-holo_a-sunset')     the main gun aimed through a sight, saved as a JPEG
//   await m.aimed('reflex_c', 'red', 'name', { side: true })      the same with the sidearm; { main: 'mp5', fit: { stock: 'collapsed' } }: another main gun
//   await m.frame('scope3')                                       milliseconds a frame, aimed through a sight ('' = iron sights)
//   await m.look('sky' | 'water' | 'level')                        where the marine looks (a bright sky, dark water, the horizon)
//   await m.sheet([[sight, colour], ...], name)                   several of those side by side, labelled
//   await m.grounds([[sight, colour]], name)                      one reticle against a bright sky, dark water and an interior
//   await m.icons(name, ['red', 'sunset'])                        every sight's Gunsmith icon in one picture
//   await m.atShip(sight, colour, name)                           aimed at the biggest enemy ship, laid broadside 300 m off (enemy())
//   await m.sightCard(sight, colour, name)                        the sight on the gun from the side | aimed at that ship
//   await m.allColours(sight, name)                               aimed at that ship with every reticle colour
//   (enemy() moves a ship and makes both ships safe: use a fresh page for checks afterwards)
// Pictures go through the test server's /__save into C:\dev\steel-tide-covers\<dir>\ (dir defaults to mega-phase2).
import * as A from '../../js/core/arsenal.js';

const S = () => window.__steelTide;
const DIR = 'mega-phase2';

async function post(canvas, name, dir = DIR, q = 0.92) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
/** the game canvas as it is drawn now (the world and the first-person gun); crop = the share of the height kept, about the middle */
export function grab(crop = 1, width = 0, aspect = 1.25) {
  const s = S(), src = s.gfx.renderer.domElement, c = document.createElement('canvas');
  s.app.present(0, false, false);
  const h = Math.round(src.height * crop), w = Math.min(src.width, Math.round(h * aspect)), k = width ? width / w : 1;
  c.width = Math.round(w * k); c.height = Math.round(h * k); c.getContext('2d').drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, c.width, c.height); return c;
}
/** the marine's guns for this battle (the save is not touched): a sight on the main gun, or with side: true on the sidearm */
export async function give(sight = '', ret = 'red', o = {}) {
  const s = S(), u = s.player.unit, G = await import('../../js/units/v2/guns.js');
  if (s.app.state === 'paused') s.app.resume();
  u.invuln = s.world.t + 1e6; s.player.mode = 'first';
  const main = o.main || A.defaultGun(u.nation, 'main').id, side = o.sidearm || A.defaultGun(u.nation, 'side').id;   // (o.main: another main gun, o.fit: its other parts; o.sidearm: another sidearm, with side: true)
  u.setLoadout({ main: { id: main, fit: o.side ? {} : { ...(o.fit || {}), sight } }, side: { id: side, fit: o.side ? { ...(o.fit || {}), sight } : {} }, ret, shield: '', melee: A.MELEE_DEFAULT });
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
/**
 * One reticle against three grounds, in one picture: a bright sky, dark water (over the side of the deck) and the inside of
 * the ship's deckhouse. cells = [[sight, reticle colour], ...]: a row of three for each.
 */
export async function grounds(cells, name, o = {}) {
  const s = S(), u = s.player.unit, ship = u.on, T = s.THREE, home = u.local.clone(), cw = o.cw || 520, shots = [];
  const deck = ship.model.decks.find((k) => home.x > k.x0 && home.x < k.x1 && home.z > k.z0 && home.z < k.z1 && Math.abs(k.y - home.y) < 1), zone = ship.model.interior && ship.model.interior.zones[0];
  const abeam = () => Math.atan2(-Math.cos(ship.yaw), Math.sin(ship.yaw));   // facing out over the ship's side (its own +x)
  for (const [sight, ret] of cells) for (const where of ['a bright sky', 'dark water', 'a dark interior']) {
    await give(sight, ret, o);
    if (where === 'a dark interior' && zone) { u.placeOn(ship, new T.Vector3((zone.x0 + zone.x1) / 2, zone.y0 + 0.05, zone.z0 + (zone.z1 - zone.z0) * 0.3)); u.vy = 0; s.app.advance(0.4); look(0, ship.yaw + Math.PI); }
    else { u.placeOn(ship, new T.Vector3(deck ? deck.x1 - 1.2 : home.x, home.y, home.z)); u.vy = 0; s.app.advance(0.4); look(where === 'a bright sky' ? 0.62 : -0.62, abeam()); }
    aim(true); shots.push([grab(o.crop || 0.42, cw), `${A.ATT[sight].name} · ${A.RET[ret].name} · ${where}`]); s.input.mrmb = false; s.app.advance(0.4);
  }
  u.placeOn(ship, home); u.vy = 0; s.app.advance(0.4);
  const ch = shots[0][0].height, out = document.createElement('canvas'); out.width = 3 * cw; out.height = Math.ceil(shots.length / 3) * ch; const c = out.getContext('2d');
  shots.forEach(([im, label], i) => { const x = (i % 3) * cw, y = Math.floor(i / 3) * ch; c.drawImage(im, x, y); c.font = '600 17px system-ui, sans-serif'; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(x, y, c.measureText(label).width + 16, 26); c.fillStyle = '#fff'; c.fillText(label, x + 8, y + 19); });
  return post(out, name, o.dir || DIR);
}
/**
 * An enemy ship for the sight pictures: the biggest enemy ship is laid broadside `dist` metres off the marine's side (only
 * for the picture: it is put back nowhere, so use a fresh page for checks) and the marine looks at its middle.
 */
export function enemy(dist = 300, side = 1) {
  const s = S(), u = s.player.unit, T = s.THREE;
  seaward(0.0, side);
  const e = s.world.units.filter((x) => x.kind === 'ship' && x.nation !== u.nation && x.alive).sort((a, b) => b.dims.length - a.dims.length)[0];
  const ship = u.on, out = new T.Vector3(Math.cos(ship.yaw), 0, -Math.sin(ship.yaw)).multiplyScalar(side);   // (the ship's own +x, as seaward faces)
  const fit = () => { const d = new T.Vector3(); s.gfx.camera.getWorldDirection(d); d.y = 0; return d.normalize(); };
  let d = fit(); if (d.dot(out) < 0.5) d = out;
  e.pos.set(u.pos.x + d.x * dist, e.pos.y, u.pos.z + d.z * dist); e.yaw = Math.atan2(d.x, d.z) + Math.PI / 2; e.speed = 0; e.throttle = 0;
  if (e.vel) e.vel.set(0, 0, 0); e._hasPrev = false; e.ai = null; e.invuln = s.world.t + 1e6; ship.invuln = s.world.t + 1e6; s.app.advance(0.2);   // (it must not sink the marine's ship meanwhile)
  onShip(e); return e;
}
/** turn the view onto a ship's middle, a little above its waterline (the player's look: forward = -sin yaw, -cos yaw) */
function onShip(e, n = 3) {
  const s = S();
  for (let i = 0; i < n; i++) {
    const c = s.gfx.camera.getWorldPosition(new s.THREE.Vector3()), dx = e.pos.x - c.x, dz = e.pos.z - c.z, dy = e.pos.y + e.dims.height * 0.3 - c.y;
    s.player.yaw = Math.atan2(-dx, -dz); s.player.pitch = Math.atan2(dy, Math.hypot(dx, dz)); s.app.advance(0.15);
  }
}
/** aimed through a sight at the enemy ship (see enemy()), saved */
export async function atShip(sight, ret, name, o = {}) {
  await give(sight, ret, o); enemy(o.dist || 300, o.sideOf || 1); aim(true);
  const e = S().world.units.find((x) => x.kind === 'ship' && x.nation !== S().player.unit.nation && x.alive && x.pos.distanceTo(S().player.unit.pos) < (o.dist || 300) * 1.5);
  if (e) { onShip(e); for (let k = 0; k < 12; k++) S().app.present(0.05, true, false); }
  const c = grab(o.crop || 0.6, o.width || 900, o.aspect || 1.25); if (!o.keep) S().input.mrmb = false;
  return name ? post(c, name, o.dir || DIR) : c;
}
/**
 * The first-person gun from its right side (the first-person scene drawn with a camera of our own, over a plain grey), the
 * sight in the middle: how it sits on the rail. The marine must be holding the gun (give()) and not aiming.
 */
export async function side(w = 640, h = 480, dist = 0.6) {
  const s = S(), T = s.THREE, r = s.gfx.renderer, src = r.domElement, FP = (await import('../../js/sim/v2/fpview.js')).fpview;
  s.app.present(0, false, false);
  let ret = null; FP.scene.traverse((o) => { if (o.name === 'reticle' && o.visible !== false) ret = o; });
  let gun = null; FP.scene.traverse((o) => { if (!gun && o.userData && o.userData.gunId) gun = o; });
  const at = ret ? ret.getWorldPosition(new T.Vector3()) : (gun || FP.scene).getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.05, -0.1));
  const cam = new T.PerspectiveCamera(32, src.width / src.height, 0.01, 10); cam.position.set(at.x + dist, at.y + 0.01, at.z - 0.03); cam.lookAt(at.x, at.y - 0.02, at.z - 0.03); cam.updateMatrixWorld();
  const bg = FP.scene.background; FP.scene.background = new T.Color(0x39424c); r.render(FP.scene, cam); FP.scene.background = bg;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const sw = src.height * w / h; c.getContext('2d').drawImage(src, (src.width - sw) / 2, 0, sw, src.height, 0, 0, w, h);
  s.app.present(0, false, false); return c;
}
/** cells side by side (canvases of one height), each labelled, saved */
export async function row(cells, name, o = {}) {
  const h = Math.max(...cells.map(([c]) => c.height)), out = document.createElement('canvas'), cols = o.cols || cells.length, cw = Math.max(...cells.map(([c]) => c.width));
  out.width = cols * cw; out.height = Math.ceil(cells.length / cols) * h; const g = out.getContext('2d'); g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height);
  cells.forEach(([c, label], i) => { const x = (i % cols) * cw, y = Math.floor(i / cols) * h; g.drawImage(c, x, y); if (label) { g.font = '600 17px system-ui, sans-serif'; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, g.measureText(label).width + 16, 26); g.fillStyle = '#fff'; g.fillText(label, x + 8, y + 19); } });
  return name ? post(out, name, o.dir || DIR) : out;
}
/** one sight on the main gun: from the side | aimed at an enemy ship (reticle colour ret) */
export async function sightCard(sight, ret, name, o = {}) {
  await give(sight, ret, o); const a = await side(640, 512);
  const b = await atShip(sight, ret, '', { ...o, width: 640 });
  const nm = sight ? A.ATT[sight].name : 'Iron sights';
  return row([[a, nm + ' · from the side'], [b, nm + ' · ' + A.RET[ret].name + ' · aimed at a ship']], name, o);
}
/** one sight with every reticle option, aimed at an enemy ship (cols across) */
export async function allColours(sight, name, o = {}) {
  const cells = [];
  for (const r of A.RETICLES) cells.push([await atShip(sight, r.id, '', { ...o, width: o.cw || 420, keep: true }), (sight ? A.ATT[sight].name : 'Iron') + ' · ' + r.name]);
  S().input.mrmb = false; S().app.advance(0.4);
  return row(cells, name, { ...o, cols: o.cols || 5 });
}
/** stand the marine at the edge of the deck looking out to sea, level: sky above, water below, nothing else in the picture */
export function seaward(pitch = 0.03, side = 1) {   // side: 1 = over the ship's own +x side, -1 = the other
  const s = S(), u = s.player.unit, ship = u.on, T = s.THREE, l = u.local.clone();
  if (s.app.state === 'paused') s.app.resume();
  const deck = ship.model.decks.find((k) => l.x > k.x0 && l.x < k.x1 && l.z > k.z0 && l.z < k.z1 && Math.abs(k.y - l.y) < 1);
  if (deck) { u.placeOn(ship, new T.Vector3(side > 0 ? deck.x1 - 1.2 : deck.x0 + 1.2, l.y, l.z)); u.vy = 0; s.app.advance(0.4); }
  look(pitch, Math.atan2(-side * Math.cos(ship.yaw), side * Math.sin(ship.yaw))); s.app.advance(1);   // (and let him settle)
}
