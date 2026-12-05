// Pictures and frame times for the Armory's studio (js/ui/studio.js): the Loadout, the Gunsmith and the Outfits, both
// nations, on a ?devtest title page (no ?auto) at any size. It only LOOKS: it clicks the Armory's own tabs, buys nothing
// and makes no sound (devtest pages are muted). Pictures go through the test server's /__save into
// C:\dev\steel-tide-covers\<dir>\ (dir defaults to mega-phase2).
//   const m = await import('./tools/tests/studioshots.js')
//   await m.go('guns', 'extro')                 the Armory open on a tab ('loadout' | 'guns' | 'outfits') and a nation
//   await m.shot('i9-before-guns-extro')        the picture as the player sees it (the two panels drawn as dark glass)
//   await m.frame()                             milliseconds a frame (median of 5 runs of 120 frames)
//   await m.all('before')                       every tab and nation: a picture each and the frame times, returned
//   await m.pair(beforeUrl, afterCanvas, name)  before left, after right, labelled
//   await m.strip(name)                         the auto-turn and the drag stop, 8 frames in one picture
const S = () => window.__steelTide;
const DIR = 'mega-phase2';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => document.querySelector(s);

export async function post(canvas, name, dir = DIR, qy = 0.9) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', qy));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
const M = async () => (await import('../../js/ui/menus.js')).menus;
/** the Armory on a tab and a nation: the Loadout on its primary slot, the Gunsmith on the main gun, the Outfits on uniforms */
export async function go(tab = 'loadout', nation = 'aethia') {
  const s = S(), menus = await M(); if (s.app.state === 'paused') s.app.resume();
  if (menus.showing.screen !== 'armory') { menus.show('title'); q('[data-go="armory"]').click(); }
  const n = q(`[data-hnation="${nation}"]`); if (n && !n.classList.contains('on')) n.click();
  q(`[data-atab="${tab}"]`).click();
  if (tab === 'loadout') { const b = q('[data-aslot="main"]'); if (b) b.click(); }
  if (tab === 'guns') { const b = q('[data-gspage="main"]'); if (b) b.click(); }
  if (tab === 'outfits') { const b = q('[data-akind="uniform"]'); if (b) b.click(); }
  await wait(700);
  const { studio } = await import('../../js/ui/studio.js'), tt = studio.turntable; if (tt) tt.rotation.y = menus.showing.unit === 'shield' ? Math.PI + 0.15 : menus.showing.unit === 'marine' ? Math.PI + 0.2 : 0;   // the same angle in every picture
  return menus.showing;
}
/** draws the showroom once (dt: seconds of turning) and copies the canvas, with the panels over it as the player sees them */
export async function grab(dt = 0, panels = true, width = 0) {
  const s = S(), menus = await M(); menus.renderShowroom(dt);
  const src = s.gfx.renderer.domElement, k = width ? width / src.width : 1, c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  const g = c.getContext('2d'); g.drawImage(src, 0, 0, c.width, c.height);
  if (panels) {   // the list and the info card: dark glass where they cover the room (their text is not drawn)
    const sx = c.width / innerWidth, sy = c.height / innerHeight; g.fillStyle = 'rgba(14,18,22,0.84)'; g.strokeStyle = 'rgba(255,255,255,0.12)';
    for (const p of document.querySelectorAll('.armory .unitlist, .armory #hinfo')) { const r = p.getBoundingClientRect(); if (!r.width) continue; g.fillRect(r.left * sx, r.top * sy, r.width * sx, r.height * sy); g.strokeRect(r.left * sx, r.top * sy, r.width * sx, r.height * sy); }
  }
  return c;
}
export async function shot(name, o = {}) { const c = await grab(0, o.panels !== false, o.width || 0); await post(c, name, o.dir); return c; }
/** milliseconds a frame for the showroom as it is now: the median of 5 runs of n frames (each run ends with a read-back) */
export async function frame(n = 120) {
  const s = S(), menus = await M(), gl = s.gfx.renderer.getContext(), px = new Uint8Array(4);
  const run = (k) => { for (let i = 0; i < k; i++) menus.renderShowroom(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
  run(20); const t = [];
  for (let r = 0; r < 5; r++) { const t0 = performance.now(); run(n); t.push((performance.now() - t0) / n); }
  t.sort((a, b) => a - b); return Math.round(t[2] * 100) / 100;
}
const SET = [['loadout', 'aethia'], ['loadout', 'extro'], ['guns', 'aethia'], ['guns', 'extro'], ['outfits', 'aethia'], ['outfits', 'extro']];
/** every tab and nation: a picture each (`i9-<tag>-<size>-<tab>-<nation>`) and its frame time */
export async function all(tag = 'before', size = innerWidth < 900 ? 'phone' : 'desktop', o = {}) {
  const out = {};
  for (const [tab, nat] of SET) { await go(tab, nat); if (o.settle) await settle(o.settle); await shot(`i9-${tag}-${size}-${tab}-${nat}`, o); out[tab + '-' + nat] = await frame(); }
  return out;
}
/** lets the studio's eased values (the rim light's colour) arrive: secs of frames, not turning the item */
export async function settle(secs = 3) { const menus = await M(); const st = await import('../../js/ui/studio.js').catch(() => null); for (let i = 0; i < secs * 30; i++) { if (st && st.studio) st.studio.update(1 / 30); } menus.renderShowroom(0); }
const img = (url) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = url; });
/** before (an image address or a canvas) left, after right, each labelled, scaled to w pixels across each */
export async function pair(before, after, name, w = 900, labels = ['Before', 'After']) {
  const A = typeof before === 'string' ? await img(before) : before, B = typeof after === 'string' ? await img(after) : after;
  const h = Math.round(w * (A.height / A.width)), c = document.createElement('canvas'); c.width = w * 2 + 12; c.height = h; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(A, 0, 0, w, h); g.drawImage(B, w + 12, 0, w, h);
  g.font = 'bold 22px sans-serif'; for (const [i, t] of labels.entries()) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(i * (w + 12) + 10, 10, g.measureText(t).width + 20, 34); g.fillStyle = '#fff'; g.fillText(t, i * (w + 12) + 20, 35); }
  await post(c, name); return c;
}
/** the auto-turn and the drag stop, 8 frames: turning while idle, a finger down (the item's own pointer events: it stops,
 *  and a drag turns it by hand), let go (it waits), then turning again after the pause. Each frame says the time, what
 *  is happening and the turn speed. pointerType: 'touch' or 'mouse'. */
export async function strip(name, w = 420, pointerType = 'touch') {
  const menus = await M(), { studio } = await import('../../js/ui/studio.js'), dr = q('#hdrag'), r = dr.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const ev = (t, dx = 0) => dr.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType, clientX: x + dx, clientY: y, bubbles: true }));
  // [time of the frame (s), what happens just before it]
  const plan = [[0.6, ''], [1.2, ''], [1.8, ''], [2.2, 'down'], [2.8, 'drag'], [3.2, 'up'], [4.6, ''], [7.0, '']], frames = []; let t = 0;
  for (const [at, act] of plan) {
    if (act === 'down') ev('pointerdown'); if (act === 'drag') for (let k = 1; k <= 6; k++) { ev('pointermove', k * 8); menus.renderShowroom(1 / 30); } if (act === 'up') ev('pointerup', 48);
    while (t < at - 1e-6) { menus.renderShowroom(1 / 30); t += 1 / 30; }
    const s = studio.state, what = act === 'down' ? 'finger down: stops' : act === 'drag' ? 'dragged by hand' : act === 'up' ? 'let go: waits' : s.still < studio.STUDIO.turn.resume && t > 3 ? 'waiting' : 'turning by itself';
    frames.push([await grab(0, false, w), `${t.toFixed(1)} s  ${what}  (${s.speed.toFixed(2)} rad/s)`]);
  }
  const h = frames[0][0].height, c = document.createElement('canvas'); c.width = w * 4; c.height = h * 2; const g = c.getContext('2d'); g.font = 'bold 14px sans-serif';
  frames.forEach(([f, l], i) => { const X = (i % 4) * w, Y = Math.floor(i / 4) * h; g.drawImage(f, X, Y); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(X + 6, Y + 6, g.measureText(l).width + 14, 24); g.fillStyle = '#fff'; g.fillText(l, X + 13, Y + 23); });
  await post(c, name); return c;
}
