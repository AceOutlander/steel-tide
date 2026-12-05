// Pictures of the story (item 11): the intro as a strip, every lore line on the loading screen, the unit screen's line and
// the War Report, through the local test server (POST /__save, folder mega-phase2). On a ?devtest page (no lock needed):
//   const m = await import('./tools/tests/storyshots.js');
//   await m.intro('i11-after-intro-strip')      the six pages, a frame each, in one picture (3 x 2)
//   await m.loading('i11-after-loading')        the loading screen with a lore line
//   await m.loreSheet('i11-after-loading-lines') every lore line, map by map, Aethia left and Extro right
//   await m.units('aethia', 'i11-after-units-aethia')
//   await m.report('aethia', 'i11-after-warreport-desktop-aethia', [0, 1])   top and bottom of the page
//   m.check()                                    the story's own rules (lengths, counts, unlock), no pictures
import { INTRO, LORE, CHAPTERS, STORY_RULES, STORY_TEXT, chapterFor, chapterState, loreLine } from '../../js/core/story.js';

const DIR = 'mega-phase2', wait = (ms) => new Promise((r) => setTimeout(r, ms));
const S = () => window.__steelTide;
const M = async () => (await import('../../js/ui/menus.js')).menus;
const shot = (name) => S().dev.uishot(name, DIR, 1);
const grab = () => S().dev.uishot(null, DIR, 1);
async function post(canvas, name, q = 0.9) { const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q)); await fetch(`/__save?dir=${DIR}&name=${name}.jpg`, { method: 'POST', body: blob }); return name + '.jpg'; }
const label = (g, t, x, y) => { g.font = 'bold 16px sans-serif'; g.fillStyle = 'rgba(0,0,0,.65)'; g.fillRect(x + 6, y + 6, g.measureText(t).width + 16, 26); g.fillStyle = '#fff'; g.fillText(t, x + 14, y + 25); };

/** the intro's pages, one frame each, 3 across: each says its page and when it comes up (s) */
export async function intro(name = 'i11-after-intro-strip', w = 640) {
  const { intro: I } = await import('../../js/ui/intro.js'), menus = await M(), frames = [];
  const was = menus.showing.screen || 'title'; I.start(menus, was, false);
  for (let i = 0; i < INTRO.length; i++) { I.go(i); await wait(250); frames.push(await grab()); }
  I.end();
  const h = Math.round(w * frames[0].height / frames[0].width), cols = 3, rows = Math.ceil(frames.length / cols);
  const c = document.createElement('canvas'); c.width = w * cols; c.height = h * rows; const g = c.getContext('2d');
  frames.forEach((f, i) => { const X = (i % cols) * w, Y = Math.floor(i / cols) * h; g.drawImage(f, X, Y, w, h); label(g, `${i + 1} / ${INTRO.length}  ${(i * (STORY_RULES.intro.page + STORY_RULES.intro.fade)).toFixed(1)} s`, X, Y); });
  label(g, `whole intro ${I.length.toFixed(1)} s unless skipped`, 0, c.height - 40);
  return post(c, name);
}

// the loading screen put back up with one line (map, side, line number)
async function bootWith(map, nation, i) {
  const b = document.getElementById('boot'), c = chapterFor(map); b.hidden = false;
  document.getElementById('boot-lore').hidden = false;
  document.getElementById('boot-lore-head').textContent = STORY_TEXT.loreHead(c.n, c.title);
  document.getElementById('boot-lore-text').textContent = loreLine(map, nation, i);
  await wait(60);
}
/** the loading screen as it looks with a lore line */
export async function loading(name = 'i11-after-loading', map = 'isles', nation = 'aethia', i = 0) {
  await bootWith(map, nation, i); const r = await shot(name); document.getElementById('boot').hidden = true; return r;
}
/** every lore line on the loading screen: a crop of its middle per line, maps down, Aethia left, Extro right */
export async function loreSheet(name = 'i11-after-loading-lines') {
  const rows = [];
  for (const map of Object.keys(LORE)) for (let i = 0; i < LORE[map].aethia.length; i++) rows.push([map, i]);
  const cw = Math.min(innerWidth, 900), ch = Math.round(innerHeight * 0.34), y0 = Math.round(innerHeight * 0.5 - ch * 0.42);
  const c = document.createElement('canvas'); c.width = cw * 2 + 8; c.height = ch * rows.length; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  for (const [r, [map, i]] of rows.entries()) for (const [k, nation] of ['aethia', 'extro'].entries()) {
    await bootWith(map, nation, i); const f = await grab();
    g.drawImage(f, (f.width - cw) / 2, y0, cw, ch, k * (cw + 8), r * ch, cw, ch); label(g, `${map} · ${nation} · line ${i + 1}`, k * (cw + 8), r * ch);
  }
  document.getElementById('boot').hidden = true;
  return post(c, name);
}
/** the unit screen for a side, with its lore line */
export async function units(nation = 'aethia', name = 'i11-after-units-' + nation) {
  const menus = await M(); menus.show('nation'); await wait(150);
  document.querySelector(`.nation-card[data-nation="${nation}"]`).click(); await wait(1200);
  const r = await shot(name); menus.show('title'); return r;
}
/** the War Report seen from a side; at: scroll places, 0 the top .. 1 the bottom (a picture each, -top / -bottom) */
export async function report(nation = 'aethia', name = 'i11-after-warreport-' + nation, at = [0, 1]) {
  const menus = await M(); menus.show('title'); await wait(100); menus.show('warreport'); await wait(100);
  document.querySelector(`[data-wrnation="${nation}"]`).click(); await wait(300);
  const out = [];
  for (const a of at) { const p = document.querySelector('.panel.warreport'); p.scrollTop = Math.round((p.scrollHeight - p.clientHeight) * a); await wait(150); out.push(await shot(at.length > 1 ? `${name}-${a === 0 ? 'top' : a === 1 ? 'bottom' : Math.round(a * 100)}` : name)); }
  menus.show('title'); return out;
}
/** the rules: an intro under 40 s, four lines per map per side, a chapter per map, chapter 1 open, 2 and 3 locked at 0 battles */
export function check() {
  const I = INTRO.length * STORY_RULES.intro.page + (INTRO.length - 1) * STORY_RULES.intro.fade, res = {};
  res.introUnder40 = I < 40; res.introSeconds = +I.toFixed(1);
  res.lines = Object.keys(LORE).every((m) => LORE[m].aethia.length >= 3 && LORE[m].extro.length >= 3);
  res.chapterPerMap = ['isles', 'strait', 'storm'].every((m) => CHAPTERS.some((c) => c.map === m));
  const st = (n, b, t) => chapterState(CHAPTERS[n - 1], b, t).open, early = new Date('2026-12-05T12:00:00').getTime(), late = new Date('2027-03-01T12:00:00').getTime();
  res.unlock = st(1, 0, early) && !st(2, 0, early) && !st(3, 0, early) && st(2, 3, early) && !st(3, 3, early) && st(3, 8, early) && st(2, 0, late) && st(3, 0, late);
  res.bothViews = CHAPTERS.every((c) => c.aethia && c.extro && c.teaser);
  res.ok = res.introUnder40 && res.lines && res.chapterPerMap && res.unlock && res.bothViews;
  return res;
}
