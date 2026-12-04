// Steel Tide: the marines' gun sounds and their cues (the owner's "Gun sound" bullets, run 6C of the Mega Build). Our own
// design, made in code by js/audio/audio.js (Web Audio synthesis: no recordings). Imports nothing. EVERY number here is a
// PLACEHOLDER for the owner to tune by ear.
//
// A shot (audio.small) is four layers:
//   punch: the blast. A falling low tone [f0 -> f1 Hz, gain, seconds] plus low noise overdriven for weight (nf Hz, ng gain).
//   crack: the muzzle crack / supersonic snap: bright noise round `f` Hz (q, gain, seconds). It fades with distance.
//   mech:  the gun's own action: short clicks [delay s, Hz, q, gain, seconds] (the bolt going back and forward, a belt link).
//   tail:  the place: on an open deck, slaps off the superstructure and a long wash over the water (GUN_SOUND_RULES.deck);
//          inside the ship, close hard reflections and a short boxy ring (GUN_SOUND_RULES.inside). `tail` scales it per gun.
// pitch: the whole gun's pitch (each round also varies by GUN_SOUND_RULES.vary). Suppressed: GUN_SOUND_RULES.sup.
// Far away (beyond GUN_SOUND_RULES.farFrom m) the crack and the action are gone and the shot is a distant crack (`far`:
// [Hz, gain]) over a dull boom, delayed by the speed of sound.
export const GUN_SOUND_RULES = {
  trim: 4.2,            // a shot's level into the gun bus (which the Effects slider scales, as it does the ships' guns)
  ref: 26,              // metres: an open gun's reference distance (half as loud at ref, a third at 2 x ref ...)
  supRef: 7,            // ... a suppressed one's
  crackFade: 90,        // metres: the crack falls away over this distance
  farFrom: 150,         // metres: beyond this a shot is a distant crack or boom
  cut: 600,             // metres: distance at which the far shot's top end has fallen to a third
  vary: 0.05,           // each round's pitch varies by up to this share
  cap: 40,              // shots sounding at once (beyond: the far ones are dropped)
  mechNear: 25,         // metres: the action and the casings are heard only this close
  deck: { slaps: [[0.09, 0.3, 2200], [0.23, 0.2, 1500], [0.47, 0.13, 900]], wash: [0.85, 0.26, 1400, 260] },   // slap [s, gain, Hz]; wash [s, gain, Hz from, to]
  inside: { taps: [[0.007, 0.55], [0.013, 0.45], [0.021, 0.38], [0.033, 0.3], [0.05, 0.22]], ring: [380, 5, 0.6, 0.28], wash: [0.3, 0.32, 2400, 700] },   // taps [s, gain]; ring [Hz, q, gain, s]
  sup: { gain: 0.34, cut: 1900, crack: 0.12, tail: 0.3 },   // a suppressor: quieter, duller, little crack and echo, but never silent
  casing: { every: 2, at: [0.34, 0.55], tink: [[3900, 0.035, 0.11], [5650, 0.02, 0.08]] },   // every nth round; tink [Hz, gain, s]
  reload: [[0.12, 'magOut'], [0.6, 'magIn'], [0.86, 'charge']],   // when in the reload (its share) each cue sounds
  placeholder: true,
};
const P = true;
// Each gun its own sound. punch: [f0, f1, gain, s, nf, ng]; crack: [f, q, gain, s]; mech: [[delay, f, q, gain, s], ...];
// far: [Hz, gain]; tail: echo gain; pitch.
export const GUN_SOUND = {
  m4a1:     { punch: [150, 50, 1.0, 0.11, 900, 0.9], crack: [3600, 0.8, 1.15, 0.035], mech: [[0.004, 2900, 4, 0.18, 0.02], [0.05, 2300, 5, 0.12, 0.02]], far: [1500, 0.8], tail: 1, pitch: 1, placeholder: P },
  aug:      { punch: [140, 48, 1.0, 0.12, 820, 0.9], crack: [3300, 0.9, 1.1, 0.04], mech: [[0.006, 1900, 3, 0.2, 0.03], [0.058, 2600, 6, 0.1, 0.02]], far: [1400, 0.8], tail: 1, pitch: 0.97, placeholder: P },
  usp45:    { punch: [120, 45, 1.1, 0.1, 650, 1.0], crack: [2400, 0.7, 0.8, 0.03], mech: [[0.01, 1700, 3, 0.22, 0.035]], far: [1100, 0.7], tail: 0.8, pitch: 0.95, placeholder: P },
  glock17:  { punch: [165, 60, 0.85, 0.08, 800, 0.8], crack: [3100, 0.8, 0.95, 0.028], mech: [[0.008, 2500, 4, 0.18, 0.025]], far: [1400, 0.65], tail: 0.75, pitch: 1.05, placeholder: P },
  mp5:      { punch: [175, 65, 0.75, 0.07, 1000, 0.7], crack: [2600, 0.7, 0.7, 0.025], mech: [[0.003, 3300, 5, 0.26, 0.02], [0.034, 2700, 5, 0.2, 0.02]], far: [1250, 0.55], tail: 0.75, pitch: 1.08, placeholder: P },
  mpx:      { punch: [168, 62, 0.78, 0.075, 950, 0.72], crack: [2800, 0.7, 0.75, 0.026], mech: [[0.004, 3000, 4, 0.24, 0.02], [0.03, 3600, 6, 0.16, 0.015]], far: [1300, 0.55], tail: 0.75, pitch: 1.06, placeholder: P },
  tec9:     { punch: [185, 70, 0.7, 0.065, 1100, 0.65], crack: [2900, 0.9, 0.7, 0.022], mech: [[0.003, 3800, 6, 0.3, 0.018], [0.028, 4400, 7, 0.18, 0.015]], far: [1500, 0.5], tail: 0.7, pitch: 1.12, placeholder: P },
  mac11:    { punch: [195, 75, 0.68, 0.06, 1200, 0.62], crack: [3200, 0.9, 0.72, 0.02], mech: [[0.002, 4200, 7, 0.3, 0.015], [0.024, 3500, 6, 0.2, 0.015]], far: [1600, 0.5], tail: 0.7, pitch: 1.16, placeholder: P },
  m249:     { punch: [135, 46, 1.05, 0.12, 800, 1.0], crack: [3500, 0.8, 1.15, 0.038], mech: [[0.005, 2100, 3, 0.2, 0.03], [0.045, 1200, 2, 0.16, 0.04]], far: [1350, 0.85], tail: 1.1, pitch: 0.97, placeholder: P },
  rpk:      { punch: [118, 40, 1.15, 0.13, 700, 1.05], crack: [3000, 0.8, 1.2, 0.04], mech: [[0.006, 1800, 3, 0.22, 0.035], [0.05, 1400, 3, 0.14, 0.03]], far: [1150, 0.9], tail: 1.15, pitch: 0.92, placeholder: P },
  hk417:    { punch: [110, 38, 1.2, 0.15, 650, 1.1], crack: [3200, 0.7, 1.35, 0.045], mech: [[0.008, 1700, 3, 0.2, 0.035], [0.07, 2100, 4, 0.12, 0.03]], far: [1100, 1.0], tail: 1.25, pitch: 0.92, placeholder: P },
  dragunov: { punch: [100, 34, 1.25, 0.16, 600, 1.15], crack: [2900, 0.7, 1.4, 0.05], mech: [[0.01, 1500, 3, 0.22, 0.04], [0.08, 1900, 4, 0.12, 0.03]], far: [1000, 1.05], tail: 1.3, pitch: 0.88, placeholder: P },
  amr50:    { punch: [70, 26, 1.6, 0.3, 420, 1.4], crack: [2300, 0.6, 1.6, 0.07], mech: [[0.02, 900, 2, 0.25, 0.06], [0.5, 1300, 3, 0.2, 0.05]], far: [700, 1.3], tail: 1.6, pitch: 0.8, placeholder: P },
};
export const GUN_SOUND_DEFAULT = GUN_SOUND.m4a1;
// The cues: each a list of layers. { k: 'nz' (noise) | 'tn' (tone), at: delay s, then the layer's own settings: ft filter
// type, f0 / f1 Hz (a sweep), q, g gain, a attack s, d seconds, w wave }. ref: metres at which it is half as loud; d: how long.
export const CUES = {
  magOut:  { ref: 4, d: 0.25, layers: [{ k: 'nz', at: 0, ft: 'bandpass', f0: 2600, q: 4, g: 0.9, d: 0.025 }, { k: 'nz', at: 0.03, ft: 'bandpass', f0: 1300, f1: 700, q: 1.2, g: 0.4, a: 0.02, d: 0.16 }] },
  magIn:   { ref: 4, d: 0.22, layers: [{ k: 'nz', at: 0, ft: 'bandpass', f0: 900, f1: 600, q: 1, g: 0.3, a: 0.02, d: 0.08 }, { k: 'tn', at: 0.08, w: 'triangle', f0: 240, f1: 120, g: 0.18, d: 0.05 }, { k: 'nz', at: 0.08, ft: 'bandpass', f0: 3000, q: 5, g: 0.45, d: 0.02 }] },
  charge:  { ref: 4, d: 0.3, layers: [{ k: 'nz', at: 0, ft: 'bandpass', f0: 2200, q: 4, g: 0.55, d: 0.025 }, { k: 'nz', at: 0.02, ft: 'bandpass', f0: 1500, f1: 2400, q: 2, g: 0.35, a: 0.03, d: 0.1 }, { k: 'nz', at: 0.15, ft: 'bandpass', f0: 3200, q: 5, g: 0.9, d: 0.02 }, { k: 'tn', at: 0.15, w: 'square', f0: 820, g: 0.06, d: 0.05 }] },
  equip:   { ref: 4, d: 0.3, layers: [{ k: 'nz', at: 0, ft: 'bandpass', f0: 900, f1: 1800, q: 0.8, g: 0.22, a: 0.04, d: 0.14 }, { k: 'nz', at: 0.15, ft: 'bandpass', f0: 2700, q: 5, g: 0.4, d: 0.02 }, { k: 'tn', at: 0.15, w: 'triangle', f0: 330, f1: 200, g: 0.18, d: 0.04 }] },
  dryFire: { ref: 3, d: 0.12, layers: [{ k: 'nz', at: 0, ft: 'bandpass', f0: 1800, q: 6, g: 1.4, d: 0.018 }, { k: 'tn', at: 0, w: 'triangle', f0: 520, f1: 300, g: 0.4, d: 0.03 }] },
  // the player's own hits (not spatial): a short bright tick on a hit, and a distinct two-note ring with a thump on a kill
  hitTick: { ref: 1, d: 0.08, layers: [{ k: 'tn', at: 0, w: 'square', f0: 2900, f1: 2500, g: 0.5, a: 0.001, d: 0.035 }, { k: 'nz', at: 0, ft: 'highpass', f0: 5000, g: 0.6, a: 0.001, d: 0.012 }] },
  kill:    { ref: 1, d: 0.5, layers: [{ k: 'tn', at: 0, w: 'triangle', f0: 1320, g: 0.3, a: 0.002, d: 0.12 }, { k: 'tn', at: 0.07, w: 'triangle', f0: 1980, g: 0.3, a: 0.002, d: 0.3 }, { k: 'tn', at: 0, f0: 120, f1: 60, g: 0.5, d: 0.12 }, { k: 'nz', at: 0, ft: 'highpass', f0: 4500, g: 0.22, a: 0.001, d: 0.02 }] },
  placeholder: true,
};
