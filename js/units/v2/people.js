// The human base every figure is built on: a MakeHuman body (CC0) fitted to the game's skeleton by tools/people/build.py.
// loadPeople() fetches assets/people/ once at start-up; human.js asks for parts by name and detail level.
//   people.part(name, lod) -> { nv, pos: Float32Array, nrm: Int8Array (x4), uv: Uint16Array + uv0 / uvs, bw: Uint8Array (bone, bone,
//       weight of the second / 255, flag), weld: Uint32Array (same number = same point of the surface), idx }
//   people.skin(i) -> the loaded skin atlas image for tone i (head, hands, eyes), or null
// Phones, tablets and Fast Graphics take the small copy in assets/people/m/ (tools/mobile/build.py): no near level (the mid
// level is drawn up close) and half-size skin atlases. This module imports nothing heavy, so js/boot.js can start it early.
import { loading } from '../../core/loading.js';
import { assetTier } from '../../gfx/perf.js';

export const people = {
  ready: false, meta: null, images: [],
  // (a level the file does not hold: the next coarser one, else the next finer)
  part(name, lod) { const p = this.meta && this.meta.parts[name]; if (!p) return null; return p[lod] || p[lod + 1] || p[lod + 2] || p[lod - 1] || p[0]; },
  skin(i) { return this.images[i] || null; },
};

// a picture from a fetched file: createImageBitmap where the browser has it, an <img> otherwise (older iPhones)
function picture(blob) {
  const img = () => new Promise((res, rej) => { const u = URL.createObjectURL(blob), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); }; im.src = u; });
  return typeof createImageBitmap === 'function' ? createImageBitmap(blob).catch(img) : img();
}

let started = null;
export function loadPeople(base) { return started || (started = load(base || 'assets/people/' + (assetTier() ? assetTier() + '/' : ''))); } // (asked twice, loaded once)
async function load(base) {
  try {
    const small = base.endsWith('/m/');
    const [meta, bin] = await Promise.all([loading.fetch(base + 'people.json', 'json', 10000), loading.fetch(base + 'people.bin', 'arrayBuffer', small ? 413000 : 2368000)]);
    for (const name in meta.parts) for (const lod in meta.parts[name]) {
      const p = meta.parts[name][lod], n = p.nv;
      p.pos = new Float32Array(bin, p.pos, n * 3); p.nrm = new Int8Array(bin, p.nrm, n * 4); p.uv = new Uint16Array(bin, p.uv, n * 2); p.bw = new Uint8Array(bin, p.bw, n * 4);
      p.weld = new Uint32Array(bin, p.weld, n); p.idx = p.i32 ? new Uint32Array(bin, p.idx, p.ni) : new Uint16Array(bin, p.idx, p.ni);
    }
    const imgs = await Promise.all(meta.tones.map((t, i) => loading.fetch(base + 'skin_' + i + '.webp', 'blob', small ? 35000 : 160000).then(picture).catch(() => null)));
    if (imgs.some((x) => !x)) throw new Error('skin textures');
    people.meta = meta; people.images = imgs; people.ready = true; people.base = base;
  } catch (e) { console.warn('People assets did not load; using the simple built-in figure.', e); people.ready = false; }
  return people.ready;
}

/* small repeatable noise for cloth folds */
function h3(x, y, z) { let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 0xffff) / 65535; }
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const a = h3(xi, yi, zi), b = h3(xi + 1, yi, zi), c = h3(xi, yi + 1, zi), d = h3(xi + 1, yi + 1, zi), e = h3(xi, yi, zi + 1), f = h3(xi + 1, yi, zi + 1), g = h3(xi, yi + 1, zi + 1), k = h3(xi + 1, yi + 1, zi + 1);
  const l = (p, q, t) => p + (q - p) * t;
  return l(l(l(a, b, fx), l(c, d, fx), fy), l(l(e, f, fx), l(g, k, fx), fy), fz);
}
// a fold field: sharp ridges with soft valleys, 0..1
export function ridges(x, y, z) { const n = noise3(x, y, z) * 0.65 + noise3(x * 2.1 + 7, y * 2.1 + 3, z * 2.1) * 0.35; const r = 1 - Math.abs(2 * n - 1); return r * r; }
