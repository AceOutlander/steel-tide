// Steel Tide music (the owner's item 12): the music manager and our own placeholder pieces, made in code with Web Audio
// synthesis and a small bar-by-bar sequencer. Loaded by js/audio/audio.js once sound starts (never at start-up). Every
// number that is a choice lives in js/core/musiccfg.js; the pieces below are our own compositions (CREDITS.md).
//
// Chain: [slot pieces] -> slot gain -> bus -+-> duck -> dest (audio.js musicGate -> musicDuck -> musicBus)
//                                           +-> hall (one shared reverb) -> wet -> duck
//        [stingers]    -> stinger gain -> stDest (musicBus: a stinger is not ducked by itself) and -> hall
// A slot is one piece: it schedules itself a bar at a time a little ahead (MUSIC_RULES.lookahead). Changing slot fades
// the old one out and the new one in (MUSIC_RULES.fade); a faded slot stops every voice it started at once. Nothing is
// scheduled while the Music slider is at zero, and the battle's high layer is not played at all while the fight is far.
import { MUSIC, MUSIC_SCREENS, MUSIC_RULES as R } from '../core/musiccfg.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// ---------- instruments: each call schedules one note; every source is listed so the slot can stop it early ----------
// The drums, the struck metal, the cymbal and the pluck are synthesized once into short buffers (HITS, made when the music
// module starts) and then played as one buffer each: far cheaper than building the same five or six nodes for every hit.
class Kit {
  constructor(ctx, out, nz) { this.c = ctx; this.out = out; this.nz = nz; this.live = []; this.hits = HITS.get(ctx.sampleRate) || null; }
  _src(n, t0, t1) { n.start(t0); n.stop(t1); this.live.push(n, t1); }
  // a cached hit at gain g, pitched by rate; d: cut it short (seconds) with a quick fade
  _hit(name, t, g, rate = 1, d = 0) {
    const b = this.hits[name], s = this.c.createBufferSource(), e = this.c.createGain(); s.buffer = b; s.playbackRate.value = rate;
    e.gain.setValueAtTime(g, t); if (d) e.gain.setTargetAtTime(0, t + d * 0.45, d * 0.18);
    s.connect(e); e.connect(this.out); this._src(s, t, t + Math.min(b.duration / rate, d ? d * 1.5 : 99) + 0.01);
  }
  _env(t, a, peak, hold, rel, dest) {
    const g = this.c.createGain(), p = g.gain; p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + a);
    p.setValueAtTime(peak, t + a + hold); p.linearRampToValueAtTime(0, t + a + hold + rel); g.connect(dest || this.out); return g;
  }
  _perc(t, peak, d, dest) { const g = this.c.createGain(), p = g.gain; p.setValueAtTime(peak, t); p.exponentialRampToValueAtTime(0.0005, t + d); g.connect(dest || this.out); return g; }
  _lp(f, q = 0.7, type = 'lowpass') { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }
  // (the detune goes into the frequency itself: an oscillator whose detune is left alone is cheaper to run)
  _osc(type, f, det, dest, t0, t1) { const o = this.c.createOscillator(); o.type = type; o.frequency.value = det ? f * Math.pow(2, det / 1200) : f; o.connect(dest); this._src(o, t0, t1); return o; }
  _noise(kind, dest, t0, t1) { const s = this.c.createBufferSource(); s.buffer = this.nz[kind]; s.loop = true; s.connect(dest); this._src(s, t0, t1); return s; }
  /** strings: two detuned saws a note, slow bow, soft top (m: a note or a chord sharing one filter) */
  str(t, m, dur, g, cut = 1500) {
    const a = Math.min(0.35, dur * 0.3), end = t + dur + 0.55, f = this._lp(cut), e = this._env(t, a, g, Math.max(0, dur - a), 0.5); f.connect(e);
    for (const n of Array.isArray(m) ? m : [m]) for (const d of [-7, 7]) this._osc('sawtooth', mtof(n), d, f, t, end);
  }
  /** horn: a saw and a triangle; the tone opens as the note speaks and the pitch scoops up into it */
  horn(t, m, dur, g) {
    const f = this._lp(380, 0.9), e = this._env(t, 0.07, g, Math.max(0, dur - 0.07), 0.25), end = t + dur + 0.3; f.connect(e);
    f.frequency.setValueAtTime(380, t); f.frequency.linearRampToValueAtTime(1700, t + 0.12); f.frequency.setTargetAtTime(950, t + 0.15, 0.4);
    for (const w of ['sawtooth', 'triangle']) { const o = this._osc(w, mtof(m), 0, f, t, end); o.detune.setValueAtTime(-28, t); o.detune.linearRampToValueAtTime(0, t + 0.09); }
  }
  /** brass section: a chord of bright stabs (a saw a note, detuned apart) through one closing filter */
  brass(t, notes, dur, g, open = 3200) {
    const f = this._lp(open, 1.2), e = this._env(t, 0.018, g, Math.max(0, dur - 0.02), 0.14), end = t + dur + 0.2; f.connect(e);
    f.frequency.setValueAtTime(open, t); f.frequency.exponentialRampToValueAtTime(Math.max(500, open * 0.25), t + Math.max(0.1, dur));
    notes.forEach((m, j) => this._osc('sawtooth', mtof(m), j % 2 ? 6 : -6, f, t, end));
  }
  bass(t, m, dur, g, cut = 380) { const f = this._lp(cut, 1), e = this._env(t, 0.008, g, Math.max(0, dur - 0.01), 0.09); f.connect(e); this._osc('sawtooth', mtof(m), 0, f, t, t + dur + 0.12); }
  pad(t, m, dur, g, cut = 1100) {
    const a = dur * 0.4, f = this._lp(cut), e = this._env(t, a, g, dur - a, 1.2); f.connect(e);
    for (const n of Array.isArray(m) ? m : [m]) { this._osc('triangle', mtof(n), -4, f, t, t + dur + 1.25); this._osc('sine', mtof(n), 4, f, t, t + dur + 1.25); }
  }
  pluck(t, m, g, d = 1.3) { if (this.hits) return this._hit('pluck', t, g, mtof(m) / mtof(76), d < 1.8 ? d : 0); const e = this._perc(t, g, d); this._osc('triangle', mtof(m), 0, e, t, t + d); const e2 = this._perc(t, g * 0.35, d * 0.5); this._osc('sine', mtof(m) * 2, 0, e2, t, t + d * 0.5); }
  timp(t, m, g, d = 1.5) {
    if (this.hits) return this._hit('timp', t, g, mtof(m) / mtof(45), d < 1.6 ? d : 0);
    const f = mtof(m), e = this._perc(t, g, d), o = this._osc('sine', f * 1.03, 0, e, t, t + d); o.frequency.setValueAtTime(f * 1.03, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.12);
    const e2 = this._perc(t, g * 0.3, d * 0.5); this._osc('sine', f * 1.5, 0, e2, t, t + d * 0.5);
    const lp = this._lp(500), e3 = this._perc(t, g * 0.5, 0.07); lp.connect(e3); this._noise('brown', lp, t, t + 0.08);
  }
  taiko(t, g) {
    if (this.hits) return this._hit('taiko', t, g);
    const e = this._perc(t, g, 0.55), o = this._osc('sine', 110, 0, e, t, t + 0.56); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.2);
    const b = this._lp(190, 1, 'bandpass'), e2 = this._perc(t, g * 1.4, 0.13); b.connect(e2); this._noise('white', b, t, t + 0.14);
  }
  snare(t, g) { if (this.hits) return this._hit('snare', t, g); const h = this._lp(1800, 0.7, 'highpass'), e = this._perc(t, g, 0.15); h.connect(e); this._noise('white', h, t, t + 0.16); const e2 = this._perc(t, g * 0.6, 0.07); this._osc('triangle', 188, 0, e2, t, t + 0.08); }
  hat(t, g) { if (this.hits) return this._hit('hat', t, g); const h = this._lp(7200, 0.7, 'highpass'), e = this._perc(t, g, 0.045); h.connect(e); this._noise('white', h, t, t + 0.05); }
  /** metal struck: inharmonic squares through a ringing band, plus the click of the hammer */
  clang(t, g, f = 420, d = 0.6) {
    if (this.hits) return this._hit('clang', t, g, f / 420, d < 0.6 ? d : 0);
    const b = this._lp(2400, 2.5, 'bandpass'), e = this._perc(t, g, d); b.connect(e);
    for (const r of [1, 2.76, 5.41]) this._osc('square', f * r, 0, b, t, t + d);
    const h = this._lp(3000, 0.7, 'highpass'), e2 = this._perc(t, g * 1.6, 0.03); h.connect(e2); this._noise('white', h, t, t + 0.04);
  }
  /** a cymbal: a hit, or (swell) a rise that ends at t */
  crash(t, g, swell) {
    const h = this._lp(4200, 0.6, 'highpass');
    if (swell) { const e = this._env(t - swell, swell, g, 0, 0.06); h.connect(e); this._noise('white', h, t - swell, t + 0.1); }
    else if (this.hits) this._hit('crash', t, g);
    else { const e = this._perc(t, g, 1.6); h.connect(e); this._noise('white', h, t, t + 1.6); }
  }
  // held for the whole piece (started with the slot, stopped with it)
  sea(t, g) {
    const b = this._lp(380, 0.6, 'bandpass'), e = this.c.createGain(); e.gain.value = 0; e.gain.setTargetAtTime(g, t, 1.5); b.connect(e); e.connect(this.out);
    const s = this._noise('brown', b, t, t + 3600), l = this.c.createOscillator(), lg = this.c.createGain(); l.frequency.value = 0.085; lg.gain.value = g * 0.7; l.connect(lg); lg.connect(e.gain); this._src(l, t, t + 3600);
    const h = this._lp(1300, 0.5), e2 = this.c.createGain(); e2.gain.value = g * 0.35; h.connect(e2); e2.connect(this.out); this._noise('white', h, t, t + 3600);
    const l2 = this.c.createOscillator(), lg2 = this.c.createGain(); l2.frequency.value = 0.061; lg2.gain.value = g * 0.3; l2.connect(lg2); lg2.connect(e2.gain); this._src(l2, t, t + 3600); return s;
  }
  drone(t, m, g) {
    const f = this._lp(200, 2), e = this.c.createGain(); e.gain.value = 0; e.gain.setTargetAtTime(g, t, 1); f.connect(e); e.connect(this.out);
    this._osc('sawtooth', mtof(m), -5, f, t, t + 3600); this._osc('sawtooth', mtof(m + 7), 5, f, t, t + 3600);
    const l = this.c.createOscillator(), lg = this.c.createGain(); l.frequency.value = 0.21; lg.gain.value = 110; l.connect(lg); lg.connect(f.frequency); this._src(l, t, t + 3600);
  }
  stopAll(t) { const L = this.live; for (let i = 0; i < L.length; i += 2) if (L[i + 1] > t) { try { L[i].stop(t); } catch (e) { /* stopped */ } } this.live = []; }
  prune(t) { const L = this.live; let j = 0; for (let i = 0; i < L.length; i += 2) if (L[i + 1] > t) { L[j++] = L[i]; L[j++] = L[i + 1]; } L.length = j; }
}

// ---------- the pieces (our own) ----------
// bar(K, i, t, X) schedules bar i from time t and returns its length in seconds. X.high: the battle's high-layer kit, or
// null while it is not heard. start(K, t): what is held under the whole piece. A stinger is play(K, t) and its length.
const mel = (K, t, b, list, g, shift = 0, voice = 'horn') => { let at = 0; for (const [m, n] of list) { if (m) K[voice](t + at * b, m + shift, n * b * 0.94, g); at += n; } };
const SONGS = {
  // The main theme: D minor, 72 bpm. Strings hold the chords, a horn sings the tune, timpani mark the bars; every second
  // time round the strings climb an octave and low horns double the tune.
  menu: {
    bar(K, i, t) {
      const b = 60 / 72, L = 4 * b, k = i % 8, big = Math.floor(i / 8) % 2 === 1;
      const CH = [[50, 62, 65, 69], [46, 62, 65, 70], [41, 60, 65, 69], [48, 60, 64, 67], [43, 62, 67, 70], [50, 62, 65, 69], [46, 62, 65, 70], [45, 61, 64, 69]];
      const MEL = [[[69, 2], [74, 1.5], [72, 0.5]], [[70, 2], [74, 2]], [[72, 3], [69, 1]], [[67, 4]], [[70, 2], [74, 1], [77, 1]], [[76, 2], [74, 2]], [[74, 1.5], [72, 0.5], [70, 2]], [[69, 4]]];
      const ch = CH[k];
      K.str(t, ch[0] - 12, L, 0.11, 650);
      K.str(t, ch.slice(1).map((n) => n + (big ? 12 : 0)), L, 0.04, big ? 2100 : 1500);
      mel(K, t, b, MEL[k], 0.1);
      if (big) mel(K, t, b, MEL[k], 0.06, -12);
      K.timp(t, ch[0] >= 48 ? ch[0] - 12 : ch[0], 0.32);
      if (k === 4) K.timp(t + 2 * b, ch[0], 0.2);
      if (k === 7) { for (let j = 0; j < 8; j++) K.timp(t + 2 * b + j * b / 4, 45, 0.07 + j * 0.025, 0.5); K.crash(t + L, 0.05, 2 * b); }
      if (k === 0) K.crash(t, 0.035);
      return L;
    },
  },
  // Aethia: G major, 3/4 at 84 bpm. Strings, a harp-like rising figure, a horn call, and the sea under it all.
  aethia: {
    start(K, t) { K.sea(t, 0.22); },
    bar(K, i, t) {
      const b = 60 / 84, L = 3 * b, k = i % 8;
      const RT = [43, 40, 48, 50, 43, 47, 48, 50], UP = [[59, 62, 67], [59, 64, 67], [60, 64, 67], [57, 62, 66], [59, 62, 67], [59, 62, 66], [60, 64, 67], [57, 62, 66]];
      const MEL = [[[74, 1], [79, 2]], [[78, 2], [76, 1]], [[76, 3]], [[74, 3]], [[71, 1], [74, 1], [79, 1]], [[78, 3]], [[76, 1.5], [72, 1.5]], [[74, 2], [66, 1]]];
      const u = UP[k];
      K.str(t, RT[k] - 12, L, 0.09, 600);
      K.str(t, u, L, 0.038, 1300);
      const arp = [u[0], u[1], u[2], u[0] + 12, u[2], u[1]];
      for (let j = 0; j < 6; j++) K.pluck(t + j * b / 2, arp[j] + 12, j === 0 ? 0.05 : 0.035);
      if (Math.floor(i / 8) % 2 === 0 || k >= 4) mel(K, t, b, MEL[k], 0.1, -12);
      else mel(K, t, b, MEL[k], 0.05, 0, 'str');
      if (k === 0 || k === 4) K.timp(t, 43, 0.16, 2);
      return L;
    },
  },
  // Extro: E Phrygian, 100 bpm. Low drums, struck metal on the backbeat, a hammering fill, a grinding drone underneath.
  extro: {
    start(K, t) { K.drone(t, 28, 0.13); },
    bar(K, i, t) {
      const s = 60 / 100 / 4, L = 16 * s, k = i % 4, root = k === 2 ? 29 : 28;
      for (const st of [0, 3, 6, 8, 10]) K.taiko(t + st * s, st === 0 || st === 8 ? 0.55 : 0.38);
      if (k === 3) for (const st of [12, 13, 14, 15]) K.taiko(t + st * s, 0.22 + (st - 12) * 0.08);
      K.clang(t + 4 * s, 0.075, 410); if (k !== 3) K.clang(t + 12 * s, 0.075, 410);
      if (k === 1) K.clang(t + 14 * s, 0.045, 690, 0.35);
      for (let st = 1; st < 16; st += 2) K.hat(t + st * s, st % 4 === 3 ? 0.05 : 0.03);
      K.bass(t, root + 12, 2 * s, 0.16, 320); K.bass(t + 6 * s, root + 12, 2 * s, 0.13, 320);
      if (i % 8 === 0) { K.horn(t, 40, L, 0.07); K.horn(t, 47, L, 0.05); }
      if (k === 3) K.crash(t + L, 0.03, 6 * s);
      return L;
    },
  },
  // The Armory: C major, 66 bpm. A soft pad, a slow plucked figure, a quiet bass. Nothing urgent.
  armory: {
    bar(K, i, t) {
      const b = 60 / 66, L = 4 * b, k = i % 8;
      const RT = [36, 45, 41, 43, 36, 45, 38, 43], UP = [[60, 64, 67, 71], [60, 64, 67, 69], [60, 64, 65, 69], [59, 62, 64, 67], [60, 64, 67, 71], [60, 64, 67, 69], [60, 62, 65, 69], [59, 62, 65, 67]];
      const u = UP[k];
      K.pad(t, u, L, 0.026);
      K.bass(t, RT[k], L * 0.85, 0.06, 240);
      for (let j = 0; j < 4; j++) K.pluck(t + j * b, u[j] + 12, 0.04, 1.8);
      if (k % 2 === 1) K.pluck(t + 2.5 * b, u[3] + 24, 0.022, 1.4);
      return L;
    },
  },
  // The battle: C minor, 132 bpm. Base: drums, a driving low ostinato, held horns. High (a close fight): brass stabs,
  // timpani, snare rolls and crashes on top.
  battle: {
    layers: ['high'],
    bar(K, i, t, X) {
      const b = 60 / 132, s = b / 4, L = 16 * s, k = i % 8;
      const RT = [48, 48, 44, 46, 48, 48, 41, 43], UP = [[60, 63, 67], [60, 63, 67], [60, 63, 68], [58, 62, 65], [60, 63, 67], [60, 63, 67], [60, 65, 68], [59, 62, 67]];
      const r = RT[k] - 12, u = UP[k];
      for (const st of [0, 6, 8, 11]) K.taiko(t + st * s, st === 0 || st === 8 ? 0.5 : 0.34);
      if (k % 2 === 1) K.taiko(t + 14 * s, 0.3);
      K.snare(t + 4 * s, 0.1); K.snare(t + 12 * s, 0.12);
      const OST = [0, 0, 7, 0, 12, 0, 7, 10];
      for (let j = 0; j < 8; j++) K.bass(t + j * 2 * s, r + OST[j], s * 1.5, 0.1, 750);
      if (k % 2 === 0) { K.horn(t, RT[k], 2 * L, 0.045); K.horn(t, RT[k] + 7, 2 * L, 0.035); }
      const H = X && X.high;
      if (H) {
        for (const st of [0, 3, 6, 10, 12]) H.brass(t + st * s, u, st === 12 ? s * 3 : s * 1.4, 0.075);
        H.timp(t, r < 36 ? r + 12 : r, 0.3, 0.9);
        if (k % 4 === 3) for (let j = 0; j < 8; j++) H.snare(t + (8 + j) * s, 0.04 + j * 0.012);
        if (k % 4 === 0) H.crash(t, 0.05);
      }
      return L;
    },
  },
  // Victory: a brass fanfare climbing to a held B-flat major chord over a timpani roll.
  victory: {
    play(K, t) {
      for (let j = 0; j < 3; j++) K.brass(t + j * 0.16, [65, 58], 0.12, 0.07);
      for (let j = 0; j < 6; j++) K.timp(t + j * 0.08, 46, 0.06 + j * 0.03, 0.4);
      K.brass(t + 0.5, [58, 62, 65], 0.55, 0.07); K.timp(t + 0.5, 46, 0.4); K.crash(t + 0.5, 0.06);
      K.brass(t + 1.1, [62, 65, 70], 0.55, 0.07); K.timp(t + 1.1, 41, 0.3);
      K.brass(t + 1.7, [65, 70, 74], 2.4, 0.07, 2600); K.horn(t + 1.7, 46, 2.5, 0.09); K.horn(t + 1.7, 53, 2.5, 0.07);
      K.str(t + 1.7, [70, 74, 77], 2.6, 0.035, 2400);
      K.timp(t + 1.7, 46, 0.45); K.crash(t + 1.7, 0.07);
      return 4.8;
    },
  },
  // Defeat: low horns falling to D, a dark string chord, a soft drum.
  defeat: {
    play(K, t) {
      K.horn(t, 57, 1.1, 0.1); K.timp(t, 38, 0.22);
      K.horn(t + 1.2, 53, 1.1, 0.1);
      K.horn(t + 2.4, 50, 2.6, 0.11); K.horn(t + 2.4, 45, 2.6, 0.07);
      K.str(t + 2.4, 38, 2.8, 0.08, 700); K.str(t + 2.4, [50, 53, 57], 2.8, 0.035, 700);
      K.timp(t + 2.4, 38, 0.32, 2.2);
      return 5.6;
    },
  },
};

// ---------- slots ----------
class SynthSlot {
  constructor(mm, name) {
    const c = mm.ctx; this.mm = mm; this.name = name; this.cfg = MUSIC[name]; this.song = SONGS[this.cfg.synth];
    this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(mm.bus);
    this.K = new Kit(c, this.g, mm.nz); this.layers = {};
    for (const l of this.song.layers || []) { const lg = c.createGain(); lg.gain.value = 0; lg.connect(this.g); this.layers[l] = { g: lg, K: new Kit(c, lg, mm.nz), v: 0 }; }
    this.i = 0; this.next = 0; this.on = false; this.dieAt = 0;
  }
  start(t, fade) { this.on = true; this.next = t + 0.05; const p = this.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(this.cfg.gain, t + fade); if (this.song.start) this.song.start(this.K, t); }
  stop(t, fade) { this.on = false; this.dieAt = t + fade + 0.3; const p = this.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + fade); }
  // the high layer's level follows the heat; below the threshold it is silent and nothing is scheduled for it
  setLayer(name, v, t) { const L = this.layers[name]; if (!L) return; L.v = v; L.g.gain.setTargetAtTime(v, t, 0.35); }
  fill(until, now) {
    if (this.on && now !== undefined && this.next < now) this.next = now + 0.05;   // timers held back (a hidden tab): skip ahead, never pile bars up
    let guard = 0;
    while (this.on && this.next < until && guard++ < 8) {
      const X = {}; for (const l in this.layers) X[l] = this.layers[l].v > 0.01 ? this.layers[l].K : null;
      this.next += this.song.bar(this.K, this.i++, this.next, X);
    }
  }
  prune(t) { this.K.prune(t); for (const l in this.layers) this.layers[l].K.prune(t); }
  kill(t) { this.K.stopAll(t); for (const l in this.layers) this.layers[l].K.stopAll(t); try { this.g.disconnect(); } catch (e) { /* gone */ } }
  get voices() { let n = this.K.live.length / 2; for (const l in this.layers) n += this.layers[l].K.live.length / 2; return n; }
}
const url = (f) => new URL('../../assets/music/' + f, import.meta.url).href;
// a recording that loops: streamed by an <audio> element, created only when the slot is first wanted and kept for reuse
class FileSlot {
  constructor(mm, name) {
    this.mm = mm; this.name = name; this.cfg = MUSIC[name];
    this.g = mm.ctx.createGain(); this.g.gain.value = 0; this.g.connect(mm.bus);
    const el = mm.els[name] || (mm.els[name] = Object.assign(new Audio(), { preload: 'none', loop: true, crossOrigin: 'anonymous', src: url(this.cfg.file) }));
    if (!el._src) el._src = mm.ctx.createMediaElementSource(el);
    el._src.connect(this.g); this.el = el; this.on = false; this.dieAt = 0; this.layers = {};
  }
  start(t, fade) { this.on = true; this.el.play().catch(() => {}); const p = this.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.linearRampToValueAtTime(this.cfg.gain, t + fade); }
  stop(t, fade) { this.on = false; this.dieAt = t + fade + 0.3; const p = this.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + fade); }
  setLayer() {}
  fill() {}
  prune() {}
  kill() { try { this.el.pause(); this.el._src.disconnect(); this.g.disconnect(); } catch (e) { /* gone */ } }
  get voices() { return this.on ? 1 : 0; }
}
// the battle's stems (base, high ...): fetched when first wanted, decoded, started together so they stay in step
class StemSlot {
  constructor(mm, name) {
    const c = mm.ctx; this.mm = mm; this.name = name; this.cfg = MUSIC[name]; this.on = false; this.dieAt = 0; this.layers = {}; this.srcs = [];
    this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(mm.bus);
    for (const l in this.cfg.stems) { const lg = c.createGain(); lg.gain.value = l === 'base' ? 1 : 0; lg.connect(this.g); this.layers[l] = { g: lg, v: 0 }; }
    this.ready = Promise.all(Object.entries(this.cfg.stems).map(([l, f]) => (mm.bufs[f] ? Promise.resolve(mm.bufs[f]) : fetch(url(f)).then((r) => r.arrayBuffer()).then((ab) => c.decodeAudioData(ab)).then((b) => (mm.bufs[f] = b))).then((b) => [l, b])));
  }
  start(t, fade) {
    this.on = true; const p = this.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(0, t); p.linearRampToValueAtTime(this.cfg.gain, t + fade);
    this.ready.then((list) => { if (!this.on) return; const t0 = this.mm.ctx.currentTime + 0.1; for (const [l, b] of list) { const s = this.mm.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.layers[l].g); s.start(t0); this.srcs.push(s); } }).catch(() => { this.mm.fallback(this.name); });
  }
  stop(t, fade) { this.on = false; this.dieAt = t + fade + 0.3; const p = this.g.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0, t + fade); }
  setLayer(name, v, t) { const L = this.layers[name]; if (L) { L.v = v; L.g.gain.setTargetAtTime(v, t, 0.35); } }
  fill() {}
  prune() {}
  kill(t) { for (const s of this.srcs) { try { s.stop(t); } catch (e) { /* stopped */ } } this.srcs = []; try { this.g.disconnect(); } catch (e) { /* gone */ } }
  get voices() { return this.srcs.length; }
}

// ---------- the hit cache (per sample rate): each hit synthesized once by the Kit itself, at gain 1 ----------
const HITS = new Map(), HIT_LIST = [['taiko', 0.6, (K) => K.taiko(0, 1)], ['snare', 0.2, (K) => K.snare(0, 1)], ['hat', 0.06, (K) => K.hat(0, 1)],
  ['clang', 0.65, (K) => K.clang(0, 1, 420, 0.6)], ['timp', 1.6, (K) => K.timp(0, 45, 1, 1.6)], ['crash', 1.65, (K) => K.crash(0, 1)], ['pluck', 1.85, (K) => K.pluck(0, 76, 1, 1.8)]];
const hitsMaking = new Map();
/** make the hit buffers for this sample rate (once); until they are ready every hit is synthesized as it plays */
export function makeHits(sr) {
  if (hitsMaking.has(sr)) return hitsMaking.get(sr);
  const OC = window.OfflineAudioContext; if (!OC) return Promise.resolve(null);
  const nz = {}, n = sr * 2; for (const kind of ['white', 'brown']) { const b = new AudioBuffer({ length: n, sampleRate: sr }), d = b.getChannelData(0); let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; } nz[kind] = b; }
  const p = Promise.all(HIT_LIST.map(([name, secs, fn]) => {
    const oc = new OC(1, Math.ceil(secs * sr), sr), K = new Kit(oc, oc.destination, nz); K.hits = null; fn(K);
    return oc.startRendering().then((b) => [name, b]);
  })).then((list) => { const o = {}; for (const [n, b] of list) o[n] = b; HITS.set(sr, o); return o; }).catch(() => null);
  hitsMaking.set(sr, p); return p;
}

// ---------- the manager ----------
// a mono hall (the pieces are mono): one convolution instead of two
function hall(ctx) {
  const sr = ctx.sampleRate, n = Math.ceil(R.reverb.secs * sr), b = ctx.createBuffer(1, n, sr);
  for (let ch = 0; ch < 1; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-R.reverb.decay * i / n) * (i < sr * 0.012 ? i / (sr * 0.012) : 1); }
  const cv = ctx.createConvolver(); cv.channelCount = 1; cv.channelCountMode = 'explicit'; cv.buffer = b; return cv;
}
export class Music {
  // dest: the music chain in audio.js; stDest: where stingers go (past the music's own duck); nz: { white, brown } buffers.
  // offline: a developer render (no timers: render() schedules everything at once)
  constructor(ctx, dest, stDest, nz, offline = false) {
    this.ctx = ctx; this.nz = nz; this.offline = offline;
    this.duck = ctx.createGain(); this.duck.connect(dest);
    this.bus = ctx.createGain(); this.bus.connect(this.duck);
    this.wet = ctx.createGain(); this.wet.gain.value = R.reverb.wet; this.wet.connect(this.duck);
    this.hall = hall(ctx); this.hall.connect(this.wet); this.bus.connect(this.hall);
    this.st = ctx.createGain(); this.st.connect(stDest); this.st.connect(this.hall);
    this.stK = new Kit(ctx, this.st, nz);
    this.slots = []; this.cur = null; this.want = null; this.audible = true; this.first = true;
    this.heat = 0; this.heatT = 0; this.fight = { d: Infinity, kind: 'ship', hitAgo: 99, at: -9 }; this.shotAt = -99;
    this.els = Object.create(null); this.bufs = Object.create(null); this.failed = new Set();
    this.timer = offline ? 0 : setInterval(() => this.tick(), R.tick);
    makeHits(ctx.sampleRate);
  }
  /** which slot a menu screen plays (MUSIC_SCREENS) */
  static slotFor(screen, nation) { const s = MUSIC_SCREENS[screen]; return !s ? 'menu' : s === 'nation' ? (nation === 'extro' ? 'menu_extro' : 'menu_aethia') : s; }
  _make(name) {
    const c = MUSIC[name];
    if (!this.offline && !this.failed.has(name)) { if (c.stems) return new StemSlot(this, name); if (c.file) return new FileSlot(this, name); }
    return new SynthSlot(this, name);
  }
  fallback(name) { this.failed.add(name); if (this.cur && this.cur.name === name) { const w = this.want; this.want = null; this.cur.stop(this.ctx.currentTime, 0.1); this.cur = null; this.set(w); } }
  /** play this slot (null: none), crossfading from whatever plays now */
  set(name) {
    if (name && !MUSIC[name]) name = 'menu';
    this.want = name;
    if (!this.audible) return;
    if (this.cur && this.cur.name === name) return;
    const t = this.ctx.currentTime, fade = this.first ? R.firstFade : R.fade;
    if (this.cur) this.cur.stop(t, R.fade);
    this.cur = null;
    if (name) { this.first = false; const s = this._make(name); s.start(t, fade); this.slots.push(s); this.cur = s; this.tick(); }
    if (name === 'battle') { this.prefetch('victory'); this.prefetch('defeat'); }   // recordings (when there are any) ready for the end
  }
  /** the Music slider: at zero every voice stops and nothing more is scheduled */
  setAudible(on) {
    on = !!on; if (on === this.audible) return; this.audible = on;
    if (!on) { const t = this.ctx.currentTime; for (const s of this.slots) s.kill(t); this.slots = []; this.cur = null; this.stK.stopAll(t); this.duck.gain.cancelScheduledValues(t); this.duck.gain.setValueAtTime(1, t); }
    else { const w = this.want; this.want = null; this.set(w); }
  }
  /** what the player's fight is like now (from js/main.js): metres to the nearest enemy, the unit's kind, seconds since it was hit */
  setFight(d, kind, hitAgo) { this.fight.d = d; this.fight.kind = kind; this.fight.hitAgo = hitAgo; this.fight.at = this.ctx.currentTime; }
  shot() { this.shotAt = this.ctx.currentTime; }
  heatTarget() {
    const H = R.heat, f = this.fight, t = this.ctx.currentTime, fresh = t - f.at < 1.5;
    const nr = H.near[f.kind] || H.near.ship, near = fresh ? 1 - smooth(nr[0], nr[1], f.d) : 0;
    const hit = fresh ? Math.max(0, 1 - f.hitAgo / H.hit.hold) : 0, fire = Math.max(0, 1 - (t - this.shotAt) / H.fire.hold);
    return clamp(near * H.near.w + hit * H.hit.w + fire * H.fire.w, 0, 1);
  }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    try {
      const t = c.currentTime, dt = this.heatT ? Math.min(1, t - this.heatT) : 0; this.heatT = t;
      const goal = this.heatTarget(), tau = goal > this.heat ? R.heat.rise : R.heat.fall;
      this.heat += (goal - this.heat) * (1 - Math.exp(-dt / tau));
      const hv = smooth(R.heat.high[0], R.heat.high[1], this.heat);
      for (let i = this.slots.length - 1; i >= 0; i--) {
        const s = this.slots[i];
        if (!s.on && t > s.dieAt) { s.kill(t); this.slots.splice(i, 1); continue; }
        if (s.on && s.layers.high) s.setLayer('high', hv, t);
        s.fill(t + R.lookahead, t); s.prune(t);
      }
      this.stK.prune(t);
    } catch (e) { /* never throw */ }
  }
  /** a stinger (victory, defeat): the music ducks under it and comes back after */
  stinger(name) {
    const c = MUSIC[name], song = c && SONGS[c.synth]; if (!song || !song.play || !this.audible) return 0;
    const t = this.ctx.currentTime + 0.05, S = R.stinger;
    this.st.gain.value = c.gain;
    const len = c.file && !this.offline && !this.failed.has(name) ? this._stingerFile(name, t) : song.play(this.stK, t);
    const p = this.duck.gain; p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(S.duck, t + S.duckIn);
    p.setValueAtTime(S.duck, t + len - S.hold); p.linearRampToValueAtTime(1, t + len - S.hold + S.back);
    return len;
  }
  _stingerFile(name, t) {
    const f = MUSIC[name].file, b = this.bufs[f];
    if (!b) { this.prefetch(name); return SONGS[MUSIC[name].synth].play(this.stK, t); }   // not here yet: our own this time
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.st); s.start(t); return b.duration;
  }
  /** fetch a stinger's recording ahead (at the start of a battle) so it is ready when the battle ends */
  prefetch(name) {
    const f = MUSIC[name] && MUSIC[name].file; if (!f || this.bufs[f] || this.offline) return;
    this.bufs[f] = null; fetch(url(f)).then((r) => r.arrayBuffer()).then((ab) => this.ctx.decodeAudioData(ab)).then((b) => { this.bufs[f] = b; }).catch(() => { this.failed.add(name); });
  }
  /** developer render: `name` from time 0 for `secs`, at a fixed heat (0..1) */
  render(name, secs, heat = 0) {
    const c = MUSIC[name]; if (!c) return;
    if (c.stinger) { this.stinger(name); return; }
    const s = new SynthSlot(this, name); s.g.gain.value = c.gain; s.on = true; s.next = 0.02; if (s.song.start) s.song.start(s.K, 0.02);
    const hv = smooth(R.heat.high[0], R.heat.high[1], heat); if (s.layers.high) { s.layers.high.v = hv; s.layers.high.g.gain.value = hv; }
    s.fill(secs); this.slots.push(s);
  }
  get debug() { return { slot: this.cur ? this.cur.name : null, want: this.want, heat: +this.heat.toFixed(2), high: this.cur && this.cur.layers.high ? +this.cur.layers.high.v.toFixed(2) : null, voices: this.slots.reduce((a, s) => a + s.voices, 0) + this.stK.live.length / 2, slots: this.slots.length, audible: this.audible }; }
}
export { SONGS };
