// Pictures for the melee weapons (a ?devtest page on the local test server, in a battle as a marine). Everything here only
// LOOKS: it drives the marine through his own methods, opens no lock and makes no sound (devtest pages are muted).
//   const m = await import('./tools/tests/meleeshots.js')
//   await m.strip('karambit', 'equip', 'm-strip-karambit-equip')   twelve (or n) evenly spaced frames of one animation, first
//                                                                  person, each one the game's own canvas at that moment
//   await m.held('butterfly', 'm-fp-butterfly')                    the weapon held in first person
//   await m.outside('m-hand', [0.5, 0.1, 0.2], [0.1, -0.1, -0.4])  the first-person scene from a camera of your own
// Pictures go through the test server's /__save into C:\dev\steel-tide-covers\<dir>\ (dir defaults to mega-phase2).
const S = () => window.__steelTide;
const DIR = 'mega-phase2';
let fpP = null;
const fpv = () => fpP || (fpP = import('../../js/sim/v2/fpview.js').then((m) => m.fpview));

async function post(canvas, name, dir = DIR, q = 0.9) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
/** the game canvas as it is drawn now (the world and the first-person hands), copied at once */
function grab(scale = 1) {
  const s = S(), src = s.gfx.renderer.domElement, c = document.createElement('canvas');
  s.app.present(0, false, false);
  c.width = Math.round(src.width * scale); c.height = Math.round(src.height * scale); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}
export async function shot(name, dir = DIR) { return post(grab(), name, dir); }

/** put a melee weapon in the player's hands for this battle (the save is not touched) and wait for its model file */
export async function give(id) {
  const s = S(), u = s.player.unit, M = await import('../../js/units/v2/melee.js');
  if (s.app.state === 'paused') s.app.resume();
  u.invuln = s.world.t + 1e6; s.player.mode = 'first'; s.player.pitch = 0;
  u.setMelee(id); M.melee.need(); s.app.advance(0.1); await M.melee.ready; if (u.slot === 2) { u.switchTo(0); s.app.advance(0.6); }
  return u;
}
/** the weapon held still in first person */
export async function held(id, name, dir = DIR) {
  const s = S(), u = await give(id); u.switchTo(2); s.app.advance(u.melee.cfg.equip + 0.5); return post(grab(), name, dir);
}
/**
 * n evenly spaced frames of one animation ('equip' | 'inspect' | 'swing' | 'second' | 'quick'), in first person, as one
 * picture: `cols` across. Each cell is the game's canvas at that moment of the real animation (the simulation is stepped
 * between cells), scaled down, with its time written in the corner. Nothing is drawn over the hands or the weapon.
 */
export async function strip(id, anim, name, n = 12, cols = 4, dir = DIR, cell = 480) {
  const s = S(), u = await give(id), cfg = u.melee.cfg;
  const start = () => { if (anim === 'equip') u.switchTo(2); else { u.switchTo(2); s.app.advance(cfg.equip + 0.4); if (anim === 'inspect') u.inspect(); else u.strike(anim === 'second' ? 'second' : 'swing'); } };
  if (anim === 'quick') { u.quickMelee(); } else start();
  const len = u.melee.len, STEP = 1 / 60, total = Math.round(len / STEP), frames = [];
  // the first cell is one step in (the weapon is on its way up), the last is the final frame of the animation
  let at = 0;
  for (let i = 0; i < n; i++) {
    const want = Math.max(1, Math.round((total * (i + (anim === 'equip' ? 1 : 0.5))) / (anim === 'equip' ? n : n)));
    while (at < want) { s.app.advance(STEP); at++; }
    frames.push({ c: grab(), t: u.melee.anim ? u.melee.t : len });
  }
  const src = frames[0].c, k = cell / src.width, cw = cell, ch = Math.round(src.height * k), rows = Math.ceil(n / cols);
  const out = document.createElement('canvas'); out.width = cw * cols + (cols + 1) * 4; out.height = ch * rows + (rows + 1) * 4; const g = out.getContext('2d');
  g.fillStyle = '#0b0d10'; g.fillRect(0, 0, out.width, out.height); g.font = '600 15px system-ui, sans-serif'; g.textBaseline = 'top';
  frames.forEach((f, i) => {
    const x = 4 + (i % cols) * (cw + 4), y = 4 + Math.floor(i / cols) * (ch + 4); g.drawImage(f.c, x, y, cw, ch);
    const label = `${i + 1}/${n}  ${f.t.toFixed(2)} s`; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, y, g.measureText(label).width + 12, 22); g.fillStyle = '#fff'; g.fillText(label, x + 6, y + 4);
  });
  s.app.advance(0.3);
  return post(out, name, dir, 0.9);
}
/** for tuning a pose: the first-person frame and two outside views of the hands, side by side, as they are now */
export async function trio(name, dir = DIR) {
  const s = S(), fp = await fpv(), T = s.THREE, r = s.gfx.renderer, w = r.domElement.width, h = r.domElement.height, a = grab(0.5);
  const out = document.createElement('canvas'); out.width = w * 1.5; out.height = h / 2; const g = out.getContext('2d'); g.drawImage(a, 0, 0);
  const cam = new T.PerspectiveCamera(34, w / h, 0.01, 10), bg = fp.scene.background; fp.scene.background = new T.Color(0x39424c);
  const kn = fp.scene.getObjectByName('meleeknife'), c = new T.Vector3(0.15, -0.15, -0.38); if (kn) kn.getWorldPosition(c);
  [[0.5, 0.12, 0.12], [-0.42, 0.2, -0.05]].forEach((p, i) => { cam.position.set(c.x + p[0], c.y + p[1], c.z + p[2]); cam.lookAt(c); cam.updateMatrixWorld(); r.render(fp.scene, cam); g.drawImage(r.domElement, w * 0.5 * (i + 1), 0, w / 2, h / 2); });
  fp.scene.background = bg; return post(out, name, dir);
}
/**
 * For tuning poses: a sheet of first-person frames of weapon `id`, each at its own moment and with its own changes.
 * list: [{ anim ('' = held), t (seconds into it), idle: { track: value } (changes to the held pose), mount: { ... } (changes
 * to MOUNT in js/units/v2/melee.js), out: [x, y, z] (seen from there, relative to the weapon, instead of from the eyes) }].
 * The changes stay until the page is reloaded: copy the ones that work into the files.
 */
export async function sheet(name, id, list, cols = 3, dir = DIR) {
  const s = S(), u = await give(id), A = await import('../../js/sim/v2/meleeanim.js'), K = await import('../../js/units/v2/melee.js'), fp = await fpv(), T = s.THREE, r = s.gfx.renderer;
  u.switchTo(2); s.app.advance(u.melee.cfg.equip + 0.3);
  const src = r.domElement, cw = 512, ch = Math.round(cw * src.height / src.width), rows = Math.ceil(list.length / cols), out = document.createElement('canvas'); out.width = cw * cols; out.height = ch * rows;
  const g = out.getContext('2d'), M = u.melee, W = A.MELEE_ANIMS[id], cam = new T.PerspectiveCamera(30, src.width / src.height, 0.01, 10); g.font = '13px system-ui, sans-serif'; g.textBaseline = 'top';
  list.forEach((o, i) => {
    if (o.idle) Object.assign(W.idle, o.idle); if (o.mount) Object.assign(K.MOUNT, o.mount);
    const an = o.anim ? A.animOf(id, o.anim) : null; M.anim = o.anim || ''; M.t = o.t || 0; M.len = an ? an.len : 0; M.hitAt = -1; M.seq++;
    s.app.present(0, false, false);
    if (o.out) { const kn = fp.scene.getObjectByName('meleeknife'), c = new T.Vector3(); kn.getWorldPosition(c); cam.position.set(c.x + o.out[0], c.y + o.out[1], c.z + o.out[2]); cam.lookAt(c); cam.updateMatrixWorld(); const bg = fp.scene.background; fp.scene.background = new T.Color(0x39424c); r.render(fp.scene, cam); fp.scene.background = bg; }
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch; g.drawImage(src, x, y, cw, ch);
    const label = o.label || `${o.anim || 'held'} ${o.t !== undefined ? o.t.toFixed(2) : ''} ${o.idle ? JSON.stringify(o.idle) : ''}`.slice(0, 84); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, y, cw, 18); g.fillStyle = '#fff'; g.fillText(label, x + 4, y + 2);
  });
  M.anim = ''; M.t = 0;
  return post(out, name, dir, 0.88);
}
/** the first-person scene from a camera of your own (pos and look in the first-person camera's frame: x right, y up, -z ahead) */
export async function outside(name, pos = [0.45, 0.15, 0.1], look = [0.1, -0.12, -0.4], fov = 40, dir = DIR) {
  const s = S(), fp = await fpv(), T = s.THREE, r = s.gfx.renderer, cam = new T.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, 0.01, 10);
  s.app.present(0, false, false);
  cam.position.set(...pos); cam.lookAt(new T.Vector3(...look)); cam.updateMatrixWorld();
  const bg = fp.scene.background; fp.scene.background = new T.Color(0x39424c); r.render(fp.scene, cam); fp.scene.background = bg;
  const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height; c.getContext('2d').drawImage(r.domElement, 0, 0);
  return post(c, name, dir);
}
