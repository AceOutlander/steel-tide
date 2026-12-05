// Developer checks for the touch layer (loaded only with ?devtest): made-up touch pointers, and a picture of the whole
// page (the game and the HTML drawn over it). Added to the `dev` object as dev.touch and dev.uishot.
import { touch } from './touch.js';
import { gfx } from '../gfx/renderer.js';
import { menus } from './menus.js';

let nextId = 700;
const ev = (type, id, x, y) => new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true, isPrimary: false, button: 0, buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1, width: 30, height: 30 });
const at = (x, y) => document.elementFromPoint(x, y) || document.body;
const xy = (p, y) => { if (typeof p === 'string') { const r = touch.rect(p); if (!r) throw new Error('no such control here: ' + p); if (r.hidden) throw new Error('control is hidden: ' + p); return [r.x, r.y]; } return [p, y]; };

export const touchdev = {
  // a finger down / moved / lifted; `p` is a control id (see LAYOUTS in touch.js) or an x with y
  down(p, y) { const [x, yy] = xy(p, y), id = nextId++; at(x, yy).dispatchEvent(ev('pointerdown', id, x, yy)); return id; },
  move(id, x, y) { window.dispatchEvent(ev('pointermove', id, x, y)); },
  up(id, x = 0, y = 0) { window.dispatchEvent(ev('pointerup', id, x, y)); },
  cancel(id) { window.dispatchEvent(ev('pointercancel', id, 0, 0)); },
  tap(p, y) { const [x, yy] = xy(p, y), id = this.down(x, yy); this.up(id, x, yy); },
  // a tap that also clicks (menus listen for clicks; made-up pointers do not make them)
  click(sel) { const n = typeof sel === 'string' ? document.querySelector(sel) : sel; if (!n) throw new Error('nothing matches ' + sel); const b = n.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, id = nextId++; n.dispatchEvent(ev('pointerdown', id, x, y)); n.dispatchEvent(ev('pointerup', id, x, y)); n.click(); return n; },
  drag(x0, y0, x1, y1, steps = 6, keep = false) { const id = this.down(x0, y0); for (let i = 1; i <= steps; i++) this.move(id, x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); if (!keep) this.up(id, x1, y1); return id; },
  // the joystick pushed to (fx, fy) of its travel (fy: up is +1); returns the finger so it can be moved or lifted
  stick(fx, fy) { const x0 = innerWidth * 0.2, y0 = innerHeight * 0.7, R = Math.max(40, 13 * Math.min(innerHeight, 480) / 100); return this.drag(x0, y0, x0 + fx * R, y0 - fy * R, 4, true); },
  // a look-drag on the free part of the right side, by dx, dy pixels
  look(dx, dy, keep = false) { const x0 = innerWidth * 0.56, y0 = innerHeight * 0.42; return this.drag(x0, y0, x0 + dx, y0 + dy, 6, keep); },
  slide(id, f) { const r = touch.rect(id), y = r.y + r.h / 2 - f * r.h, p = this.down(r.x, y); this.up(p, r.x, y); },
  get state() { return touch.state; },
};

// A picture of the page as the player sees it: the game canvas with the HTML (HUD, menus, touch controls) on top. The HTML
// is redrawn through an SVG image, so pictures inside it are inlined first. Saved by the local test server (POST /__save).
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
async function dataUrl(url) { const r = await fetch(url), b = await r.blob(); return new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }); }
// fp: true draws the frame as the player sees it, first-person hands and gun included (the default leaves the camera where a
// check has put it, and that pass is then left out).
export async function uishot(name = 'ui', dir = 'phase1_5', scale = 2, fp = false) {
  const S = window.__steelTide, w = innerWidth, h = innerHeight, src = gfx.renderer.domElement;
  const out = document.createElement('canvas'); out.width = w * scale; out.height = h * scale; const c = out.getContext('2d');
  if (menus.showroomActive) menus.renderShowroom(0); else S.app.present(0, false, !fp);
  c.drawImage(src, 0, 0, out.width, out.height);
  let css = ''; for (const l of document.querySelectorAll('link[rel=stylesheet]')) css += await (await fetch(l.href)).text() + '\n';
  const rootStyle = getComputedStyle(document.documentElement), vars = ['--u', '--ink', '--dim', '--line', '--panel', '--panel2', '--accent', '--warn', '--bad', '--good', '--nation', '--sl', '--sr', '--st', '--sb'].map((v) => `${v}:${rootStyle.getPropertyValue(v)}`).join(';');
  const body = document.body.cloneNode(true);
  // a scrolled list or panel is drawn where it is scrolled to (a copy starts at the top again)
  { const a = document.body.querySelectorAll('*'), b = body.querySelectorAll('*'); a.forEach((n, i) => { if (n.scrollTop > 0 && b[i].firstElementChild) { b[i].style.overflow = 'hidden'; b[i].firstElementChild.style.marginTop = (parseFloat(getComputedStyle(n.firstElementChild).marginTop) || 0) - n.scrollTop + 'px'; } }); }
  for (const n of body.querySelectorAll('script, noscript, #game')) n.remove();
  const live = document.body.querySelectorAll('canvas:not(#game)'), cl = body.querySelectorAll('canvas');
  cl.forEach((n, i) => { const im = document.createElement('img'); try { im.setAttribute('src', live[i].toDataURL()); } catch { /* skip */ } im.setAttribute('style', `width:${live[i].offsetWidth}px;height:${live[i].offsetHeight}px;display:block;border-radius:${getComputedStyle(live[i]).borderRadius}`); n.replaceWith(im); });
  const liveIn = document.body.querySelectorAll('input'), clIn = body.querySelectorAll('input'); clIn.forEach((n, i) => n.setAttribute('value', liveIn[i].value));
  const cache = {}; for (const im of body.querySelectorAll('img')) { const u = im.getAttribute('src'); if (!u || u.startsWith('data:')) continue; try { im.setAttribute('src', cache[u] || (cache[u] = await dataUrl(u))); } catch { im.removeAttribute('src'); } }
  const xml = new XMLSerializer().serializeToString(body);
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><foreignObject width="100%" height="100%"><html xmlns="http://www.w3.org/1999/xhtml" class="${document.documentElement.className}" style="${esc(vars)};display:block;width:${w}px;height:${h}px;background:transparent"><style>${esc(css)}\nhtml, body { background: transparent !important; } * { animation: none !important; transition: none !important; }</style>${xml}</html></foreignObject></svg>`;
  const img = new Image();
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('the page could not be drawn')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(doc); });
  c.drawImage(img, 0, 0, out.width, out.height);
  if (name === null) return out; // (no name: the picture itself, for a test that puts several together: tools/tests/storyshots.js)
  const blob = await new Promise((r) => out.toBlob(r, 'image/jpeg', 0.9));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
  return `${name}.jpg ${out.width}x${out.height}`;
}
