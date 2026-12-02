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
/** the first-person scene from a camera of your own (pos and look in the first-person camera's frame: x right, y up, -z ahead) */
export async function outside(name, pos = [0.45, 0.15, 0.1], look = [0.1, -0.12, -0.4], fov = 40, dir = DIR) {
  const s = S(), fp = await fpv(), T = s.THREE, r = s.gfx.renderer, cam = new T.PerspectiveCamera(fov, r.domElement.width / r.domElement.height, 0.01, 10);
  s.app.present(0, false, false);
  cam.position.set(...pos); cam.lookAt(new T.Vector3(...look)); cam.updateMatrixWorld();
  const bg = fp.scene.background; fp.scene.background = new T.Color(0x39424c); r.render(fp.scene, cam); fp.scene.background = bg;
  const c = document.createElement('canvas'); c.width = r.domElement.width; c.height = r.domElement.height; c.getContext('2d').drawImage(r.domElement, 0, 0);
  return post(c, name, dir);
}
