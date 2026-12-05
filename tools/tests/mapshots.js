// Map and island pictures and frame times (item 10 run A): the same fixed cameras before and after, so pairs line up.
//   const m = await import('./tools/tests/mapshots.js')
//   await m.shots('i10a-before', 'high')            one JPEG per view (deck, horizon, map, island) on that preset
//   await m.frameTimes()                             median ms a frame per preset, on the deck view and the map view
//   await m.pair('i10a-pair-deck', 'i10a-before-deck', 'i10a-after-deck')
// On a phone-size page (740 x 360, &mobile=1) call shots('i10a-before-phone', 'mobile').
// The cameras are placed by hand (app.present(dt, false, true) keeps them), so nothing depends on where the player is.
const S = () => window.__steelTide;
const DIR = 'mega-phase2', STEP = 1 / 60;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export const VIEWS = {
  deck: { p: [260, 14, 1300], l: [0, 25, 0], fov: 60, t: 'from a deck 1.3 km off the centre island' },
  horizon: { p: [-600, 14, 4200], l: [-2600, 8, 9500], fov: 70, t: 'from a deck, looking out toward the map edge' },
  edge: { p: [0, 30, 8200], l: [1200, 20, 9600], fov: 70, t: 'at the map edge (z 8.2 km)' },
  map: { p: [0, 7000, 7600], l: [0, 0, -600], fov: 70, t: 'from 7 km up: the whole map' },
  island: { p: [560, 620, 980], l: [0, 20, 40], fov: 60, t: 'the centre island from 600 m up' },
  shore: { p: [-120, 40, 720], l: [-40, 6, 380], fov: 65, t: 'the shore of the centre island, 40 m up' },
  // (added after the before pictures: no before of these)
  isles: { p: [1500, 650, -1100], l: [2900, 30, -2900], fov: 60, t: 'the north-east island from 650 m up' },
  ground: { p: [30, 12, 300], l: [-120, 14, 120], fov: 70, t: 'on the centre island, near the Aethian pad' },
  cliff: { p: [-380, 22, 960], l: [-520, 10, 600], fov: 65, t: 'cliffs on the south-west of the centre island' },
  edgeHigh: { p: [1500, 450, 6900], l: [2600, 60, 9700], fov: 65, t: 'the edge of the area from 450 m up' },
  edgeNear: { p: [400, 14, 9050], l: [700, 10, 9600], fov: 65, t: 'from a deck just past the line' },
};
// the edge of the area in each of its kinds (js/world/edge.js): edgeShots('i10a-after')
export async function edgeShots(prefix, p = null) {
  const e = S().world.edge, keep = e.kind, out = [];
  for (const k of ['fog', 'storm', 'mines']) { e.setKind(k); out.push(...await shots(`${prefix}-${k}`, p, ['edge', 'edgeHigh', 'edgeNear'])); }
  e.setKind(keep); return out;
}

function look(v) {
  const s = S(), cam = s.gfx.camera, T = s.THREE;
  cam.position.set(...v.p); cam.lookAt(new T.Vector3(...v.l)); cam.fov = v.fov || 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
}
function draw(v) { look(v); S().app.present(STEP, true, true); }

async function save(c, name) {
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  await fetch(`/__save?dir=${DIR}&name=${name}.jpg`, { method: 'POST', body: blob });
  if (/-(before|after)-/.test(name)) try { localStorage.setItem('mapshot:' + name, c.toDataURL('image/jpeg', 0.8)); } catch { /* full: no pair */ }
}
function grab(width, label) {
  const src = S().gfx.renderer.domElement, c = document.createElement('canvas'); c.width = width; c.height = Math.round(src.height * width / src.width);
  const x = c.getContext('2d'); x.drawImage(src, 0, 0, c.width, c.height);
  if (label) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 0, c.width, 24); x.fillStyle = '#fff'; x.font = '600 14px system-ui, sans-serif'; x.fillText(label, 8, 17); }
  return c;
}
function preset(p) { const s = S(); if (!p) return; s.save.settings.fast = p === 'fast'; s.save.settings.quality = p; s.gfx.applyQuality(); }

export async function shots(prefix, p = null, names = Object.keys(VIEWS), width = null) {
  preset(p); const out = [], g = S().gfx;
  for (const n of names) {
    const v = VIEWS[n]; for (let i = 0; i < 6; i++) draw(v); await wait(30); draw(v);
    await save(grab(width || Math.min(960, Math.round(g.w)), `${v.t} (${g.q.label})`), `${prefix}-${n}`); out.push(`${prefix}-${n}`);
  }
  return out;
}

export async function pair(name, a, b, la = 'before', lb = 'after') {
  const load = (n) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = localStorage.getItem('mapshot:' + n) || ''; });
  let A, B; try { A = await load(a); B = await load(b); } catch { return 'missing ' + a + ' or ' + b; }
  const c = document.createElement('canvas'); c.width = A.width + B.width + 6; c.height = Math.max(A.height, B.height); const x = c.getContext('2d');
  x.fillStyle = '#0b0d10'; x.fillRect(0, 0, c.width, c.height); x.drawImage(A, 0, 0); x.drawImage(B, A.width + 6, 0);
  x.font = '600 18px system-ui, sans-serif'; for (const [t, ox] of [[la, 0], [lb, A.width + 6]]) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(ox, c.height - 30, 110, 30); x.fillStyle = '#fff'; x.fillText(t, ox + 8, c.height - 9); }
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${DIR}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}

// median ms a frame for each preset, on each of `views`, the graphics card finished each frame (a 1x1 readPixels)
export async function frameTimes(presets = ['mobile', 'fast', 'low', 'medium', 'high', 'ultra'], views = ['deck', 'map'], n = 60, warm = 20) {
  const s = S(), g = s.gfx, st = s.save.settings, keep = st.quality, gl = g.renderer.getContext(), px = new Uint8Array(4), out = {};
  for (const p of presets) {
    preset(p); out[p] = {};
    for (const vn of views) {
      const v = VIEWS[vn], t = [];
      for (let i = 0; i < warm + n; i++) {
        const t0 = performance.now(); look(v); s.app.advance(STEP); s.input.endFrame(); look(v); s.app.present(STEP, true, true); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (i >= warm) t.push(performance.now() - t0);
        if (i % 20 === 19) await wait(0);
      }
      t.sort((a, b) => a - b); out[p][vn] = +t[t.length >> 1].toFixed(2);
    }
  }
  st.quality = keep; g.applyQuality(); return out;
}

// ---- item 10 run B: the three maps, their landmarks, the times of day and weather --------------------------------------
// await m.useMap('strait', 'night', 'rain')   the battle starts again on that map ('map' = the map's own time / weather)
// await m.siteShots('i10b-after-strait')       one picture of each landmark on the map (world.islands[i].sites)
export async function useMap(id, tod = 'map', wx = 'map') {
  const s = S(), st = s.save.settings; st.map = id; st.timeOfDay = tod; st.weather = wx;
  if (s.world.mapId !== id) s.battle.start(s.world.playerNation || 'aethia');
  for (let i = 0; i < 3; i++) { s.app.present(STEP, true, true); await wait(20); }
  return { map: s.world.mapId, ms: s.world.buildMs, tod: s.gfx.tod, rain: s.gfx.rainOn };
}
export async function siteShots(prefix, p = null, kinds = null, max = 12) {
  preset(p); const s = S(), g = s.gfx, out = []; let n = 0;
  for (const is of s.world.islands) for (const st of is.sites || []) {
    if ((kinds && !kinds.includes(st.kind)) || n >= max) continue; n++;
    const dx = st.x - is.x, dz = st.z - is.z, l = Math.hypot(dx, dz) || 1, k = st.kind === 'factory' ? 260 : st.kind === 'village' ? 150 : 70, y = s.world.terrain(st.x, st.z);
    const v = { p: [st.x + (dx / l) * k + (dz / l) * k * 0.5, Math.max(y, 0) + (st.kind === 'factory' ? 120 : 30), st.z + (dz / l) * k - (dx / l) * k * 0.5], l: [st.x, Math.max(y, 0) + 6, st.z], fov: 60, t: `${s.world.map.name}: ${st.kind}` };
    for (let i = 0; i < 6; i++) draw(v); await wait(30); draw(v);
    const name = `${prefix}-${st.kind}${n}`; await save(grab(Math.min(960, Math.round(g.w)), `${v.t} (${g.q.label}, ${g.tod}${g.rainOn ? ', rain' : ''})`), name); out.push(name);
  }
  return out;
}
// a view of anything by hand: m.view('name', [x, y, z], [lx, ly, lz])
export async function view(name, p, l, fov = 60, label = '') { const v = { p, l, fov, t: label || name }; for (let i = 0; i < 6; i++) draw(v); await wait(30); draw(v); await save(grab(Math.min(960, Math.round(S().gfx.w)), `${v.t} (${S().gfx.q.label}, ${S().gfx.tod})`), name); return name; }
