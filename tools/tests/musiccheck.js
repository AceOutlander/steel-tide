// The music (item 12), checked without speakers on a ?devtest page (the game is silent; renders go to a buffer only).
//   const k = await import('./tools/tests/musiccheck.js')
//   await k.levels()                 peak / RMS (dBFS) of every slot at the sliders as set, through the game's whole chain
//   await k.sheet('i12-after-levels') the waveform and a loudness meter (every 0.1 s) of every slot, in one picture
//   await k.cpu()                    how long each slot takes to render offline: the audio thread's share of one core
//   await k.flow()                   live: menu screens -> slots, battle, the crossfade, heat -> the high layer, a stinger
//                                    ducking the music, the Music slider at zero stopping every voice; { pass, fail, rows }
//   k.bytes()                        script bytes loaded so far, and whether the music files are among them
const S = () => window.__steelTide;
const DIR = 'mega-phase2';
const SLOTS = [['menu', 24], ['menu_aethia', 18], ['menu_extro', 12], ['armory', 16], ['battle', 12, 0], ['battle', 12, 1], ['victory', 6], ['defeat', 7]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const db = (x) => (x > 0 ? +(20 * Math.log10(x)).toFixed(1) : -120);

async function render(slot, secs, heat) { return S().audio.offline(secs, () => S().audio.musicInto(slot, secs, heat)); }
function stats(buf) {
  const L = buf.getChannelData(0), R = buf.getChannelData(1), n = L.length, sr = buf.sampleRate, win = Math.round(sr * 0.1), env = [];
  let peak = 0, sum = 0, w = 0, wn = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i])), m = (L[i] + R[i]) * 0.5; if (a > peak) peak = a; sum += m * m; w += m * m; if (a > 0.003) last = i;
    if (++wn === win) { env.push(Math.sqrt(w / wn)); w = 0; wn = 0; }
  }
  return { peak: +peak.toFixed(3), peakDb: db(peak), rmsDb: db(Math.sqrt(sum / n)), secs: +(n / sr).toFixed(1), soundUntil: +(last / sr).toFixed(1), env };
}
/** every slot's level at the sliders as set (the game's defaults unless changed) */
export async function levels() {
  const out = [];
  for (const [slot, secs, heat] of SLOTS) { const st = stats(await render(slot, secs, heat)); delete st.env; out.push({ slot: slot + (heat !== undefined ? ` (heat ${heat})` : ''), ...st }); }
  return { volumes: S().audio.volumes(), rows: out };
}
/** a picture: per slot, the waveform (grey) and the loudness every 0.1 s (a bar meter, dB) */
export async function sheet(name = 'i12-after-levels') {
  const W = 640, H = 120, pad = 6, cols = 2, rows = Math.ceil(SLOTS.length / cols), c = document.createElement('canvas');
  c.width = cols * (W + pad) + pad; c.height = rows * (H + 34 + pad) + pad + 26; const g = c.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, c.width, c.height); g.font = '14px sans-serif'; g.fillStyle = '#9fb3c8';
  g.fillText(`Steel Tide music (our own placeholder pieces), offline renders at Music ${Math.round(S().audio.volumes()[1] * 100)}%: waveform (top, x2), loudness per 0.1 s (bars below, -50..-10 dBFS; orange above -20), peak and RMS`, pad, 18);
  const res = [];
  for (let i = 0; i < SLOTS.length; i++) {
    const [slot, secs, heat] = SLOTS[i], buf = await render(slot, secs, heat), st = stats(buf), x = pad + (i % cols) * (W + pad), y = 26 + pad + Math.floor(i / cols) * (H + 34 + pad);
    res.push({ slot, heat, peak: st.peak, rmsDb: st.rmsDb });
    g.fillStyle = '#0d141c'; g.fillRect(x, y + 22, W, H);
    g.fillStyle = '#e8eef5'; g.fillText(`${slot}${heat !== undefined ? ` heat ${heat}` : ''}  ·  ${secs} s  ·  peak ${st.peak} (${st.peakDb} dB)  ·  RMS ${st.rmsDb} dB`, x + 2, y + 16);
    const d = buf.getChannelData(0), n = d.length, WH = H * 0.55, mid = y + 22 + WH / 2; g.strokeStyle = '#8a96a3'; g.beginPath();
    for (let px = 0; px < W; px++) { let lo = 0, hi = 0; const a = Math.floor(px * n / W), b = Math.floor((px + 1) * n / W); for (let j = a; j < b; j += 4) { if (d[j] < lo) lo = d[j]; if (d[j] > hi) hi = d[j]; } g.moveTo(x + px + 0.5, mid - Math.min(1, hi * 2) * WH / 2); g.lineTo(x + px + 0.5, mid - Math.max(-1, lo * 2) * WH / 2); }
    g.stroke();
    const bw = W / st.env.length;
    for (let j = 0; j < st.env.length; j++) { const v = db(st.env[j]), h = clamp01((v + 50) / 40) * (H - WH - 4); g.fillStyle = v > -20 ? '#e0a040' : '#3d8fd6'; g.fillRect(x + j * bw, y + 22 + H - h, Math.max(1, bw - 1), h); }
  }
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9)); await fetch(`/__save?dir=${DIR}&name=${name}.jpg`, { method: 'POST', body: blob });
  return { name: name + '.jpg', res };
}
/** render time per slot: secs of audio per ms of work, as a share of one core in real time */
export async function cpu() {
  const out = [];
  for (const [slot, secs, heat] of [['menu', 20], ['menu_aethia', 20], ['menu_extro', 20], ['armory', 20], ['battle', 20, 0], ['battle', 20, 1]]) {
    const A = S().audio, OC = window.OfflineAudioContext; let t0 = 0, setup = 0;
    const buf = await A.offline(secs, () => { t0 = performance.now(); A.musicInto(slot, secs, heat); setup = performance.now() - t0; t0 = performance.now(); });
    const ms = performance.now() - t0; out.push({ slot: slot + (heat !== undefined ? ` heat ${heat}` : ''), renderMs: Math.round(ms), setupMs: +setup.toFixed(1), corePct: +(100 * ms / 1000 / secs).toFixed(2), len: buf.duration });
    void OC;
  }
  return out;
}
/** scripts loaded so far (bytes as served) and whether the music files are among them */
export function bytes() {
  const r = performance.getEntriesByType('resource').filter((e) => /\.js(\?|$)/.test(e.name));
  return { js: r.reduce((a, e) => a + e.decodedBodySize, 0), files: r.length, music: r.filter((e) => /music/.test(e.name)).map((e) => [e.name.split('/').pop(), e.decodedBodySize]) };
}
/** the live music manager, driven through its real paths (the page is muted: master gain 0) */
export async function flow() {
  const A = S().audio, { menus } = await import('../../js/ui/menus.js'), rows = [], ok = (name, pass, got) => rows.push({ name, pass: !!pass, got });
  A.init(); A.resume(); for (let i = 0; i < 40 && !(A.debug.musicSlot); i++) await sleep(100);
  const d = () => A.debug.musicSlot || {};
  ok('manager made after sound starts', !!A.debug.musicSlot, d());
  menus.show('title'); await sleep(300); ok('title -> menu', d().slot === 'menu', d().slot);
  menus.show('armory'); await sleep(300); ok('armory -> armory', d().slot === 'armory', d().slot);
  menus.show('hangar'); await sleep(300); ok('hangar keeps armory (no restart)', d().slot === 'armory' && d().slots <= 2, d());
  menus.show('units'); await sleep(300); const nat = d().slot; ok('units -> the nation\'s menu', /^menu_(aethia|extro)$/.test(nat), nat);
  await sleep(2600); ok('crossfade done: old slots stopped', d().slots === 1, d().slots);
  ok('voices are scheduled', d().voices > 0, d().voices);
  // (on the title page the game sets the scene every frame, so the battle is asked for the way setScene does it)
  menus.show('title'); A.music('battle'); await sleep(300); ok('battle -> battle', d().slot === 'battle', d().slot);
  A.fight(10, 'soldier', 0.2); for (let i = 0; i < 12; i++) { A.fight(10, 'soldier', 0.2 + i * 0.25); await sleep(250); }
  ok('close fight: heat up, high layer on', d().heat > 0.5 && d().high > 0.3, { heat: d().heat, high: d().high });
  for (let i = 0; i < 8; i++) { A.fight(Infinity, 'soldier', 99); await sleep(250); }
  ok('fight drifts away: heat falls slowly', d().heat < 0.9 && d().heat > 0.2, d().heat);
  const before = A.volumes(); A.stinger('victory'); await sleep(400);
  const S2 = await import('../../js/audio/music.js'); void S2;
  ok('stinger plays', d().voices > 0, d().voices);
  A.setVolumes(before[0], 0, before[2]); await sleep(300); ok('Music slider at zero: every voice stopped', d().voices === 0 && d().slots === 0, d());
  A.setVolumes(before[0], before[1], before[2]); await sleep(400); ok('Music back: battle again', d().slot === 'battle' && d().voices > 0, d());
  A.setVolumes(0.5, before[1], 0.3); ok('Voice slider sets the voice bus', A.voiceOut && Math.abs(A.volumes()[2] - 0.3) < 1e-6, A.volumes());
  A.setVolumes(before[0], before[1], before[2]);
  A.music('menu'); menus.show('title'); await sleep(300); ok('back to the menu', d().slot === 'menu', d().slot);
  return { pass: rows.filter((r) => r.pass).length, fail: rows.filter((r) => !r.pass).length, rows };
}
