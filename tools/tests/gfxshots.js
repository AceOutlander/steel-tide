// Graphics pictures and frame times (item 7 run B): first person on deck at midday, at sunset and in rain, and each preset.
//   const g = await import('./tools/tests/gfxshots.js')
//   await g.shot('i7b-after-midday', { time: 'midday' })     one picture (a ?devtest battle as a marine)
//   await g.set({ time: 'sunset', rain: true })                 the scene only
//   await g.frameTimes()                                        ms a frame, first person on deck, every preset
//   await g.pair('i7b-pair-midday', 'i7b-before-midday', 'i7b-after-midday')   two saved pictures side by side
// Time of day and rain are the settings (timeOfDay, weather), drawn by gfx.setLook (js/gfx/renderer.js). Before those existed the "before"
// sunset was made here by moving the sun and the sky by hand (oldSunset below; the reflections stayed the midday ones).
const S = () => window.__steelTide;
const STEP = 1 / 60, DIR = 'mega-phase2';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// the yaw that looks toward the sun, turned by `off` radians (the camera looks along (-sin yaw, -cos yaw))
function sunYaw(off = 0) { const d = S().gfx.sunDir; return Math.atan2(-d.x, -d.z) + off; }

export function oldSunset() {
  const g = S().gfx, T = S().THREE, e = T.MathUtils.degToRad(4), az = T.MathUtils.degToRad(128);
  g.sunDir.set(Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * Math.cos(az)).normalize();
  g.sky.material.uniforms.sunPosition.value.copy(g.sunDir); g.sun.color.setRGB(1, 0.62, 0.36); g.sun.intensity = 2.2; g.hemi.intensity = 0.45;
}

export async function set({ time = 'midday', rain = false } = {}) {
  const g = S().gfx;
  if (!g.setLook) { if (time === 'sunset') oldSunset(); return; }
  const st = S().save.settings; st.timeOfDay = time === 'midday' ? 'day' : time; st.weather = rain ? 'rain' : 'clear'; g.setLook(st.timeOfDay, rain);
}

// first person, standing on the deck, looking out past the bow quarter (yaw: radians from the sun's bearing)
export async function pose({ yaw = 0.55, pitch = -0.04, ads = 0 } = {}) {
  const s = S(); s.player.mode = 'first'; s.player.yaw = sunYaw(yaw); s.player.pitch = pitch; s.player.zoom = ads;
  for (let i = 0; i < 40; i++) { s.player.yaw = sunYaw(yaw); s.player.pitch = pitch; s.player.zoom = ads; s.app.advance(STEP); s.input.endFrame(); s.app.present(STEP, true, false); }
}

async function grab(width = 960) {
  const s = S(); s.app.present(STEP, true, false);
  const src = s.gfx.renderer.domElement, c = document.createElement('canvas'); c.width = width; c.height = Math.round(src.height * width / src.width);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c;
}
async function saveCanvas(c, name, dir = DIR) {
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob });
  if (keepFor(name)) try { localStorage.setItem('gfxshot:' + name, c.toDataURL('image/jpeg', 0.85)); } catch { /* full: no pair */ }
}
// before and after pictures are kept in this browser (localStorage) so pair() can draw them side by side after a reload
const keepFor = (n) => /-(before|after)-/.test(n);

export async function shot(name, opt = {}) {
  await set(opt); await pose(opt); const c = await grab(opt.width || 960);
  if (opt.label) { const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, 0, c.width, 26); x.fillStyle = '#fff'; x.font = '600 15px system-ui, sans-serif'; x.fillText(opt.label, 8, 18); }
  await saveCanvas(c, name); return name;
}

// two saved pictures side by side (before left), with labels
export async function pair(name, a, b, la = 'before', lb = 'after') {
  const load = (n) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = localStorage.getItem('gfxshot:' + n) || ''; });
  let A, B; try { A = await load(a); B = await load(b); } catch { return 'missing picture'; }
  const c = document.createElement('canvas'); c.width = A.width + B.width + 6; c.height = Math.max(A.height, B.height); const x = c.getContext('2d');
  x.fillStyle = '#0b0d10'; x.fillRect(0, 0, c.width, c.height); x.drawImage(A, 0, 0); x.drawImage(B, A.width + 6, 0);
  x.font = '600 18px system-ui, sans-serif'; for (const [t, ox] of [[la, 0], [lb, A.width + 6]]) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(ox, c.height - 30, 110, 30); x.fillStyle = '#fff'; x.fillText(t, ox + 8, c.height - 9); }
  await saveCanvas(c, name); return name;
}

// ms a frame for each preset, first person on deck, drawn the way the game draws (advance + present), measured with the
// graphics card finished each frame (a 1x1 readPixels), median of `n` frames after `warm` frames
export async function frameTimes(presets = ['mobile', 'fast', 'low', 'medium', 'high', 'ultra'], n = 90, warm = 30, opt = {}) {
  const s = S(), g = s.gfx, out = {}, st = s.save.settings, keep = st.quality, gl = g.renderer.getContext(), px = new Uint8Array(4);
  await set(opt); await pose(opt);
  for (const p of presets) {
    st.quality = p; g.applyQuality(); const t = [];
    for (let i = 0; i < warm + n; i++) {
      const t0 = performance.now(); s.app.advance(STEP); s.input.endFrame(); s.app.present(STEP, true, false); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (i >= warm) t.push(performance.now() - t0);
      if (i % 30 === 29) await wait(0);
    }
    t.sort((a, b) => a - b); out[p] = { median: +t[t.length >> 1].toFixed(2), p90: +t[Math.floor(t.length * 0.9)].toFixed(2), px: `${Math.round(g.w * g.pr)}x${Math.round(g.h * g.pr)}` };
  }
  st.quality = keep; g.applyQuality(); return out;
}

// one picture per preset (call on a phone-size page: ?mobile=1 at 740 x 360). Presets are picked as Settings does (settings.quality)
export async function presetShots(prefix = 'i7b-phone', presets = ['mobile', 'low', 'medium', 'high', 'ultra'], opt = {}) {
  const g = S().gfx, st = S().save.settings, keep = st.quality, names = [];
  for (const p of presets) { st.quality = p; g.applyQuality(); await wait(50); names.push(await shot(`${prefix}-${p}`, { ...opt, width: Math.round(g.w), label: `${g.q.label} preset (${Math.round(g.w * g.pr)} x ${Math.round(g.h * g.pr)} px)` })); }
  st.quality = keep; g.applyQuality(); return names;
}
