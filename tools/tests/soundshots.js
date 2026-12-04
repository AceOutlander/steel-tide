// Gun sound, measured and drawn without speakers (a ?devtest page: the game is silent; these renders go to a buffer only).
//   const k = await import('./tools/tests/soundshots.js')
//   await k.measure('m4a1')                      one shot of the player's own gun: peak / RMS (dB), tail length, per layer
//   await k.measure('m4a1', { dist: 400 })        the same gun 400 m away (a computer-controlled marine's)
//   await k.measure('m4a1', { inside: true })     fired inside the ship (the echo of a room, not of open water)
//   await k.sheet('i6c-before-sound-guns', [['m4a1'], ['m4a1', { dist: 400 }], ...])   waveforms and spectrograms side by side
//   await k.mix()                                 the loudness table: a shot against the music, at the sliders' settings
// Each render uses the game's own output chain (audio.offline), so the master, compressor, limiter and sliders all count.
// A shot is whatever the game plays for that gun: audio.small (since run 6C) or, before it, the old one-layer play().
const S = () => window.__steelTide;
const DIR = 'mega-phase2';
const LAYERS = ['punch', 'crack', 'mech', 'tail'];
const CLS = { m4a1: 'rifle', aug: 'rifle', usp45: 'pistol', glock17: 'pistol', mp5: 'smg', mpx: 'smg', tec9: 'mpistol', mac11: 'mpistol', m249: 'lmg', rpk: 'lmg', hk417: 'dmr', dragunov: 'dmr', amr50: 'sniper' };
const OLD = { rifle: 'rifle', pistol: 'pistol', smg: 'pistol', mpistol: 'pistol', lmg: 'rifle', dmr: 'rifle', sniper: 'rifle' };

async function post(canvas, name, dir = DIR) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  await fetch(`/__save?dir=${dir}&name=${name}.jpg`, { method: 'POST', body: blob }); return name;
}
/** the sound one gun makes, as the game plays it. o = { dist (m, to the right of the listener), inside, sup, layer, what } */
export function shot(id, o = {}) {
  const A = S().audio, pos = { x: o.dist || 0.6, y: 0, z: o.dist ? 0 : -0.5 }, own = !o.dist;
  A.setListener({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  if (o.what) return A.small ? A.cue(o.what, own ? {} : { pos }) : A.play(o.what === 'dry' ? 'click' : o.what, own ? {} : { pos });
  if (A.small) return A.small(id, { pos, own, inside: !!o.inside, sup: !!o.sup, layer: o.layer || '' });
  A.play(OLD[CLS[id] || 'rifle'] + (o.sup ? 'Sup' : ''), { pos, vol: own ? 1 : 0.8 });
}
/** render fn into a buffer (secs long) and return the samples, mono */
async function render(fn, secs) {
  const buf = await S().audio.offline(secs, fn); if (!buf) return null;
  const L = buf.getChannelData(0), R = buf.getChannelData(1), m = new Float32Array(L.length); for (let i = 0; i < m.length; i++) m[i] = (L[i] + R[i]) * 0.5;
  return { m, sr: buf.sampleRate };
}
const dB = (x) => Math.round(20 * Math.log10(Math.max(x, 1e-6)) * 10) / 10;
/** peak, RMS over the loud part (from the start to where it falls 20 dB under its peak level), and the tail: how long until it is 50 dB down */
function stats(r) {
  const { m, sr } = r, w = Math.floor(sr * 0.01); let peak = 0, start = -1; for (let i = 0; i < m.length; i++) { const a = Math.abs(m[i]); if (a > peak) peak = a; if (start < 0 && a > 0.003) start = i; }
  if (start < 0) return { peak: -120, rms: -120, rms100: -120, tail: 0 };
  const env = []; for (let i = start; i < m.length; i += w) { let e = 0; const j1 = Math.min(m.length, i + w); for (let j = i; j < j1; j++) e += m[j] * m[j]; env.push(Math.sqrt(e / (j1 - i))); }
  const top = Math.max(...env); let tail = 0; for (let k = 0; k < env.length; k++) if (env[k] > top * 0.00316) tail = (k + 1) * 0.01;
  let e1 = 0, n1 = Math.min(m.length - start, Math.floor(sr * 0.1)); for (let i = 0; i < n1; i++) e1 += m[start + i] ** 2;
  let e2 = 0, n2 = 0; for (let k = 0; k < env.length; k++) if (env[k] > top * 0.1) { e2 += env[k] ** 2; n2++; }
  return { peak: dB(peak), rms100: dB(Math.sqrt(e1 / n1)), rms: dB(Math.sqrt(e2 / Math.max(1, n2))), tail: +tail.toFixed(2), start: +(start / sr).toFixed(3) };
}
/** one shot measured whole, and layer by layer when the game has layers */
export async function measure(id, o = {}, secs = 2.5) {
  const whole = await render(() => shot(id, o), secs), out = { id, ...o, ...stats(whole) };
  if (S().audio.small && !o.what) { out.layers = {}; for (const l of LAYERS) out.layers[l] = stats(await render(() => shot(id, { ...o, layer: l }), secs)); }
  return out;
}
// a colour for a level from -100 dB (black) to 0 (white-yellow)
function heat(v) { const t = Math.max(0, Math.min(1, (v + 100) / 100)); const r = Math.min(255, t * 3 * 255), g = Math.min(255, Math.max(0, (t * 3 - 1) * 255)), b = Math.min(255, Math.max(0, (t * 3 - 2) * 255)); return [r | 0, g | 0, b | 0]; }
/** waveform over a spectrogram (log frequency, 30 Hz to 20 kHz) of one render, with its numbers */
function panel(g, x0, y0, W, r, secs, title, st) {
  const { m, sr } = r, HW = 70, HS = 150;
  g.fillStyle = '#10141a'; g.fillRect(x0, y0, W, 30 + HW + HS + 18);
  g.fillStyle = '#fff'; g.font = '600 12px system-ui, sans-serif'; g.textBaseline = 'top'; g.fillText(title, x0 + 6, y0 + 3);
  g.font = '11px system-ui, sans-serif'; g.fillStyle = '#cfd6df'; g.fillText(`peak ${st.peak} dB · RMS ${st.rms} dB · first 0.1 s ${st.rms100} dB · tail ${st.tail} s`, x0 + 6, y0 + 17);
  const wy = y0 + 30, mid = wy + HW / 2, n = Math.floor(secs * sr), per = n / W;
  g.strokeStyle = 'rgba(255,255,255,.15)'; g.beginPath(); g.moveTo(x0, mid); g.lineTo(x0 + W, mid); g.stroke();
  g.fillStyle = '#7fd0ff'; for (let x = 0; x < W; x++) { let lo = 0, hi = 0; const i0 = Math.floor(x * per), i1 = Math.min(n, Math.floor((x + 1) * per)); for (let i = i0; i < i1; i++) { const v = m[i] || 0; if (v < lo) lo = v; if (v > hi) hi = v; } g.fillRect(x0 + x, mid - hi * HW / 2, 1, Math.max(1, (hi - lo) * HW / 2)); }
  // spectrogram: 1024-point windows, Hann
  const sy = wy + HW + 4, N = 1024, img = g.createImageData(W, HS), re = new Float32Array(N), im = new Float32Array(N), f0 = Math.log(30), f1 = Math.log(20000);
  for (let x = 0; x < W; x++) {
    const c = Math.floor(x * per); for (let i = 0; i < N; i++) { const v = m[c + i - N / 2] || 0; re[i] = v * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; }
    fft(re, im);
    for (let y = 0; y < HS; y++) { const f = Math.exp(f0 + ((HS - 1 - y) / (HS - 1)) * (f1 - f0)), k = Math.min(N / 2 - 1, Math.round((f * N) / sr)); const v = 20 * Math.log10(Math.hypot(re[k], im[k]) / (N / 4) + 1e-9); const [R, G, B] = heat(v); const p = (y * W + x) * 4; img.data[p] = R; img.data[p + 1] = G; img.data[p + 2] = B; img.data[p + 3] = 255; }
  }
  g.putImageData(img, x0, sy);
  g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '10px system-ui, sans-serif';
  for (const [f, l] of [[100, '100 Hz'], [1000, '1 kHz'], [10000, '10 kHz']]) { const y = sy + (HS - 1) * (1 - (Math.log(f) - f0) / (f1 - f0)); g.fillRect(x0, y, 4, 1); g.fillText(l, x0 + 6, y - 5); }
  for (let s = 0; s <= secs; s += 0.5) { const x = x0 + (s / secs) * W; g.fillRect(x, sy + HS, 1, 4); g.fillText(s.toFixed(1) + ' s', x + 2, sy + HS + 4); }
}
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) { const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr; re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
}
/** several sounds side by side: list = [[id, o, title], ...]; cols per row */
export async function sheet(name, list, secs = 1.5, cols = 3, dir = DIR) {
  const W = 440, H = 30 + 70 + 4 + 150 + 18, out = document.createElement('canvas'); out.width = cols * (W + 6) + 6; out.height = Math.ceil(list.length / cols) * (H + 6) + 6;
  const g = out.getContext('2d'); g.fillStyle = '#05070a'; g.fillRect(0, 0, out.width, out.height); const res = [];
  for (let i = 0; i < list.length; i++) {
    const [id, o = {}, title] = list[i], r = await render(() => shot(id, o), secs), st = stats(r); res.push({ id, ...o, ...st });
    panel(g, 6 + (i % cols) * (W + 6), 6 + Math.floor(i / cols) * (H + 6), W, r, secs, title || id, st);
  }
  await post(out, name, dir); return res;
}
/** the loudness table: the player's own rifle shot (and a pistol) against a bar of battle music, at slider settings */
export async function mix(ids = ['m4a1', 'glock17']) {
  const A = S().audio, keep = A.volumes ? A.volumes() : [0.8, 0.5], rows = [];
  try {
    for (const [sfx, mus] of [[0.8, 0.5], [0.4, 0.5], [0.8, 1], [1, 1], [0.8, 0]]) {
      A.setVolumes(sfx, mus);
      const row = { sfx, music: mus };
      for (const id of ids) { const s = stats(await render(() => shot(id), 2)); row[id] = `${s.peak} / ${s.rms}`; }
      if (A.musicBar) { const s = stats(await render(() => A.musicBar(), 5)); row.music = mus; row.musicRms = s.rms; row.musicPeak = s.peak; }
      rows.push(row);
    }
  } finally { A.setVolumes(keep[0], keep[1]); }
  return rows;
}
