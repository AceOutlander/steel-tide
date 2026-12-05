// Pictures of the weapon skins (item 13) on a ?devtest title page (no ?auto), any size. Saved through the test server's
// /__save into C:\dev\steel-tide-covers\<dir>\ (dir mega-phase2). Silent (devtest pages are muted); works on a copy of the
// save (`grantAll` keeps the real one in localStorage `steelTide.save.v1.skinbak` and `restore()` puts it back).
//   const m = await import('./tools/tests/skinshots.js')
//   await m.grantAll()                         every skin once (Kraken and Pulse Rifle as Kill Counter copies), save backed up
//   await m.pick(id)                           the Skins tab on "Every skin" with that skin on the bench / stand
//   await m.sheet(name, ids, o)                one cell per skin: the bench picture, labelled with name and rarity
//   await m.cards(name)                        the Every skin page as the player sees it (all the rarity cards)
//   await m.screen(name, 'skinodds'|'skindrop', o)   a menu screen; o.drop = skin id for the drop screen, o.t = seconds into its reveal
//   await m.dropStrip(name, id)                the reveal in 8 frames (the Godly burst)
//   await m.restore()                          the real save back
import { post } from './studioshots.js';
const S = () => window.__steelTide;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const q = (s) => document.querySelector(s);
const BAK = 'steelTide.save.v1.skinbak', KEY = 'steelTide.save.v1';
const M = async () => (await import('../../js/ui/menus.js')).menus;
export async function grantAll() {
  if (!localStorage.getItem(BAK)) localStorage.setItem(BAK, localStorage.getItem(KEY) || '');
  const { skinInv } = await import('../../js/core/skininv.js'), { SKINS } = await import('../../js/core/skins.js');
  for (const k of SKINS) if (!skinInv.items.some((i) => i.s === k.id)) skinInv.add(k.id, /kraken|pulse|leviathan/.test(k.id), 'grant');
  return skinInv.items.length;
}
export async function restore() { const b = localStorage.getItem(BAK); if (b !== null) { if (b) localStorage.setItem(KEY, b); else localStorage.removeItem(KEY); localStorage.removeItem(BAK); } const { save } = await import('../../js/core/save.js'); save.load(); return !!b; }
/** the Armory's Skins tab with a skin on show (page 'all'), hands: a knife in the first-person hands */
export async function pick(id, o = {}) {
  const s = S(), menus = await M(); if (s.app.state === 'paused') s.app.resume();
  if (menus.showing.screen !== 'armory') { menus.show('title'); q('[data-go="armory"]').click(); }
  q('[data-atab="skins"]').click(); const ui = await import('../../js/ui/skinsui.js');
  ui.sk.page = o.page || 'all'; ui.sk.hands = !!o.hands; ui.sk.sel = 'c:' + id; menus.refresh();
  const { guns } = await import('../../js/units/v2/guns.js'), { melee } = await import('../../js/units/v2/melee.js'); await guns.ready; await wait(400); if (melee.ready) await melee.ready; menus.refresh(); await wait(o.wait ?? 500);
  const { studio } = await import('../../js/ui/studio.js'); if (studio.turntable) studio.turntable.rotation.y = 0;
  if (o.turn !== undefined) { const p = (await import('../../js/ui/studio.js')).studio; if (p.turntable) p.turntable.rotation.y = o.turn; }
  return menus.showing;
}
/** the canvas as it is now (the 3D only), cropped round the bench (the whole gun, under the panels' edges) */
async function crop(w = 520, aspect = 0.62) {
  const s = S(), menus = await M(); menus.renderShowroom(0);
  const src = s.gfx.renderer.domElement, d = q('#hdrag').getBoundingClientRect(), k = src.width / innerWidth;
  const cw = Math.max(d.width * k * 0.92, src.width * 0.54), ch = cw * aspect, cx = (d.left + d.width / 2) * k, cy = src.height * 0.5;
  const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * aspect); c.getContext('2d').drawImage(src, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, c.width, c.height); return c;
}
export async function sheet(name, ids, o = {}) {
  const { SKIN, RARITY } = await import('../../js/core/skins.js'), cols = o.cols || 4, w = o.w || 520, cells = [];
  for (const id of ids) { await pick(id, { turn: o.turn ?? 0, hands: o.hands }); if (o.zoom) { /* (hg.zoom is the Armory's) */ } cells.push([await crop(w, o.aspect || 0.62), SKIN[id]]); }
  const h = cells[0][0].height, rows = Math.ceil(cells.length / cols), c = document.createElement('canvas'); c.width = w * cols; c.height = h * rows; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  cells.forEach(([im, sk], i) => { const X = (i % cols) * w, Y = Math.floor(i / cols) * h; g.drawImage(im, X, Y); const R = RARITY[sk.rarity]; g.font = 'bold 20px sans-serif'; const t = `${sk.name}  ·  ${R.name}`; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(X + 8, Y + 8, g.measureText(t).width + 18, 30); g.fillStyle = R.color; g.fillText(t, X + 17, Y + 30); });
  await post(c, name); return c;
}
export async function cards(name) { await pick('m4a1.rusted', { page: 'all' }); const ui = await import('../../js/ui/skinsui.js'); ui.sk.filter = 'all'; (await M()).refresh(); await wait(500); return S().dev.uishot(name, 'mega-phase2'); }
/** a menu screen; for the drop screen, o.drop = the skin to show and o.t = seconds into its reveal (the animations held there) */
export async function screen(name, which, o = {}) {
  const menus = await M(), ui = await import('../../js/ui/skinsui.js'), { skinInv } = await import('../../js/core/skininv.js');
  if (which === 'skindrop' && o.drop) { const it = skinInv.items.find((i) => i.s === o.drop) || skinInv.add(o.drop, false, 'grant'); ui.drop.show = { items: [it] }; }
  menus.show(which); await wait(80);
  if (o.t !== undefined) hold(o.t);
  await wait(60); return S().dev.uishot(name, 'mega-phase2');
}
/** hold every animation on the page at t seconds (negative delays, paused), so a picture shows that moment */
export function hold(t) { for (const n of document.querySelectorAll('.skreveal, .skreveal *')) { const cs = getComputedStyle(n); if (cs.animationName === 'none') continue; const d = cs.animationDelay.split(',').map((x) => parseFloat(x) || 0); n.style.animationDelay = d.map((x) => `${x - t}s`).join(','); n.style.animationPlayState = 'paused'; }
  // the picture (an SVG image of the page) does not run animations: bake the held values in as plain styles
  const held = [...document.querySelectorAll('.skreveal, .skreveal *')].filter((n) => n.style.animationPlayState === 'paused').map((n) => { const cs = getComputedStyle(n); return [n, cs.opacity, cs.transform, cs.backgroundPosition]; });
  for (const [n, o, t, b] of held) { n.style.animation = 'none'; n.style.opacity = o; n.style.transform = t; n.style.backgroundPosition = b; } }
export async function dropStrip(name, id, times = [0.2, 0.6, 0.9, 1.1, 1.4, 1.8, 2.4, 3.2]) {
  const frames = []; for (const t of times) { await screen(null, 'skindrop', { drop: id }); hold(t); await wait(50); frames.push([await S().dev.uishot(null), t]); }
  // the panel only: cropped round the reveal box
  const box = q('.skdrop').getBoundingClientRect(), k = frames[0][0].width / innerWidth, w = Math.round(box.width * k), h = Math.round(box.height * k * 0.62), fw = 420, fh = Math.round(fw * h / w);
  const c = document.createElement('canvas'); c.width = fw * 4; c.height = fh * 2; const g = c.getContext('2d');
  frames.forEach(([f, t], i) => { const X = (i % 4) * fw, Y = Math.floor(i / 4) * fh; g.drawImage(f, box.left * k, box.top * k, w, h, X, Y, fw, fh); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(X + 6, Y + 6, 70, 24); g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText(`${t.toFixed(1)} s`, X + 13, Y + 23); });
  await post(c, name); return c;
}
