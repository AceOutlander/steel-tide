// THE MELEE ANIMATIONS, as data: every first-person motion of the five melee weapons is a set of named keyframe tracks
// in this one file (it imports nothing). js/sim/v2/meleeview.js plays them on the first-person arms; the third-person
// figure (js/units/v2/human.js) reads the same tracks for the weapon's own turning and has simpler arm motions of its own.
// A later run that gives the arms real fingers refits the HANDS (the `fingers`, `index`, `thumb` tracks and the mounts in
// meleeview.js); the motion of the wrist, the weapon and its parts stays as it is written here.
//
// A TRACK is a list of keys [time in seconds, value, ease]. The value is a number or [x, y, z]; `ease` says how the value
// ARRIVES at that key from the one before:
//   'lin'    straight                       'io'     ease in and out (the default)
//   'in'     starts slow, arrives fast      'out'    leaves fast, arrives slow
//   'snap'   arrives fast, a small overshoot, then home (a catch)          'settle'  arrives and rings down like a spring
//   'hold'   stays at the old value until the key, then jumps
// Before its first key a track holds that key's value, after its last key the last value. A track an animation leaves
// out stays at the weapon's `idle` value (or DEFAULTS below).
//
// THE TRACKS (nodes and their properties)
//   hand.pos    [x, y, z] metres: the right WRIST in the first-person camera's frame (x right, y up, -z ahead)
//   hand.rot    [pitch, yaw, roll] degrees: the hand's turn, applied yaw, then pitch, then roll (0, 0, 0 = the fist upright,
//               knuckles down, palm to the left, thumb side ahead; pitch + lifts the thumb side, yaw + turns it left,
//               roll + rolls the hand anticlockwise as the player sees it)
//   knife.pos   [x, y, z] metres: the weapon moved off its seat in the hand, in the hand's frame (a toss, a roll round the fingers)
//   knife.rot   [x, y, z] degrees: the weapon turned in the hand about its pivot (x = about the blade's flat: the turn of a
//               spin; y = point swung left and right; z = rolled about its own length)
//   knife.spin  whole TURNS about the weapon's pivot axis (the Karambit: about its ring, on the index finger; + is the
//               point going forward over the top, away from the player). One turn = 360 degrees.
//   blade       the Butterfly Knife's blade against the safe handle: 0 closed (inside it) .. 1 open (half a turn about its pin)
//   bite        the Butterfly Knife's bite handle against the blade: 0 closed over the edge .. 1 open (half a turn about its pin)
//   latch       the Butterfly Knife's latch: 0 home .. 1 swung clear
//   fingers     the three outer fingers' curl: 0 open .. 1 a closed fist        index   the index finger's own curl
//   thumb       the thumb's curl 0 .. 1
//   cam.rot     [pitch, yaw, roll] degrees of camera sway (small; switched off by the camera-shake setting at 0 and by
//               the system's reduced-motion setting)
//   blur        0 .. 1: how strongly the fan of faint after-images is drawn behind the weapon at its fastest
//
// Lengths: an animation is written at its own `len` (seconds) and played at the length the config gives the weapon
// (js/core/arsenal.js MELEE: equip, inspect, swing[1], stab[1], quick[1]), so retiming a weapon there needs no change here.
export const DEFAULTS = {
  'hand.pos': [0.2, -0.22, -0.36], 'hand.rot': [50, 18, 0], 'knife.pos': [0, 0, 0], 'knife.rot': [0, 0, 0], 'knife.spin': 0,
  blade: 1, bite: 1, latch: 0, fingers: 1, index: 1, thumb: 1, 'cam.rot': [0, 0, 0], blur: 0,
};
export const CHANNELS = Object.keys(DEFAULTS);

// ---- the plain blades: a quick draw from below, two swings, a stab or a chop, a short look -------------------------------------
// (one set of tracks; each plain weapon states its own idle hold and scales the reach of the motions with `big`)
const plain = (idle, big = 1, second = 'stab', toss = false) => {
  const [hx, hy, hz] = idle['hand.pos'], [rp, ry, rr] = idle['hand.rot'], B = big;
  const A = {
    idle,
    equip: { len: 0.45, sounds: [[0.04, 'knifeDraw', 1, 0.8]], tracks: {
      'hand.pos': [[0, [hx + 0.06, hy - 0.34, hz + 0.1]], [0.3, [hx - 0.01, hy + 0.025, hz - 0.01], 'out'], [0.45, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp - 70, ry + 10, rr + 25]], [0.3, [rp + 8, ry - 3, rr - 4], 'out'], [0.45, [rp, ry, rr], 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.28, [0.5, 0.2, -0.4], 'out'], [0.45, [0, 0, 0], 'io']],
    } },
    // right to left: wound up to the right, a flat cut across, the hand carried through and brought home
    swing1: { len: 0.46, hit: 0.14, sounds: [[0.09, 'swish', 1, 1]], tracks: {
      'hand.pos': [[0, [hx, hy, hz]], [0.1, [hx + 0.09 * B, hy + 0.07, hz + 0.04], 'out'], [0.2, [hx - 0.3 * B, hy + 0.02, hz - 0.12 * B], 'in'], [0.3, [hx - 0.34 * B, hy - 0.05, hz - 0.02], 'out'], [0.46, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp, ry, rr]], [0.1, [rp - 8, ry - 38, rr - 30], 'out'], [0.2, [rp - 22, ry + 70, rr + 62], 'in'], [0.3, [rp - 26, ry + 92, rr + 74], 'out'], [0.46, [rp, ry, rr], 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.1, [0.3, -0.6, 0.5], 'out'], [0.21, [-0.5, 1.5, -1.3], 'in'], [0.46, [0, 0, 0], 'out']],
      blur: [[0.1, 0], [0.17, 1, 'in'], [0.26, 0, 'out']],
    } },
    // left to right: the back-hand cut
    swing2: { len: 0.46, hit: 0.14, sounds: [[0.09, 'swish', 1.08, 1]], tracks: {
      'hand.pos': [[0, [hx, hy, hz]], [0.1, [hx - 0.24 * B, hy + 0.06, hz + 0.0], 'out'], [0.2, [hx + 0.1 * B, hy + 0.03, hz - 0.14 * B], 'in'], [0.3, [hx + 0.15 * B, hy - 0.04, hz - 0.03], 'out'], [0.46, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp, ry, rr]], [0.1, [rp - 20, ry + 82, rr + 70], 'out'], [0.2, [rp - 14, ry - 30, rr - 50], 'in'], [0.3, [rp - 10, ry - 48, rr - 62], 'out'], [0.46, [rp, ry, rr], 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.1, [0.3, 0.6, -0.5], 'out'], [0.21, [-0.5, -1.5, 1.3], 'in'], [0.46, [0, 0, 0], 'out']],
      blur: [[0.1, 0], [0.17, 1, 'in'], [0.26, 0, 'out']],
    } },
    second: second === 'chop' ? { len: 0.68, hit: 0.26, sounds: [[0.2, 'swish', 0.82, 1]], tracks: {   // overhead: up beside the head, straight down, home
      'hand.pos': [[0, [hx, hy, hz]], [0.2, [hx - 0.03, hy + 0.2, hz + 0.1], 'out'], [0.3, [hx - 0.08, hy - 0.06, hz - 0.2 * B], 'in'], [0.42, [hx - 0.08, hy - 0.16, hz - 0.1], 'out'], [0.68, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp, ry, rr]], [0.2, [rp + 62, ry + 4, rr], 'out'], [0.3, [rp - 58, ry + 10, rr + 4], 'in'], [0.42, [rp - 74, ry + 12, rr + 6], 'out'], [0.68, [rp, ry, rr], 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.2, [1.2, 0, 0], 'out'], [0.31, [-2.2, 0.3, 0], 'in'], [0.68, [0, 0, 0], 'out']],
      blur: [[0.2, 0], [0.27, 1, 'in'], [0.36, 0, 'out']],
    } } : { len: 0.58, hit: 0.2, sounds: [[0.15, 'swish', 1.3, 0.8]], tracks: {                           // the stab: drawn back to the hip, driven straight out, home
      'hand.pos': [[0, [hx, hy, hz]], [0.15, [hx + 0.03, hy - 0.02, hz + 0.16], 'out'], [0.24, [hx - 0.13, hy + 0.07, hz - 0.2], 'in'], [0.34, [hx - 0.13, hy + 0.06, hz - 0.17], 'out'], [0.58, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp, ry, rr]], [0.15, [rp - 20, ry + 4, rr - 8], 'out'], [0.24, [rp - 46, ry + 24, rr + 12], 'in'], [0.34, [rp - 44, ry + 24, rr + 12], 'out'], [0.58, [rp, ry, rr], 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.15, [0, 0, 0.3], 'out'], [0.25, [-0.9, 0.5, -0.4], 'in'], [0.58, [0, 0, 0], 'out']],
    } },
    // quick melee from a gun: the hand comes in from the right already cutting, and is gone again
    quick: { len: 0.5, hit: 0.16, sounds: [[0.1, 'swish', 1.04, 1]], tracks: {
      'hand.pos': [[0, [hx + 0.2, hy - 0.2, hz + 0.12]], [0.1, [hx + 0.1 * B, hy + 0.08, hz + 0.02], 'out'], [0.21, [hx - 0.3 * B, hy + 0.02, hz - 0.13 * B], 'in'], [0.32, [hx - 0.33 * B, hy - 0.08, hz - 0.02], 'out'], [0.5, [hx - 0.2, hy - 0.42, hz + 0.1], 'in']],
      'hand.rot': [[0, [rp - 40, ry - 20, rr - 10]], [0.1, [rp - 8, ry - 38, rr - 30], 'out'], [0.21, [rp - 22, ry + 70, rr + 62], 'in'], [0.32, [rp - 26, ry + 92, rr + 74], 'out'], [0.5, [rp - 60, ry + 60, rr + 40], 'in']],
      'cam.rot': [[0, [0, 0, 0]], [0.1, [0.3, -0.6, 0.5], 'out'], [0.22, [-0.5, 1.5, -1.3], 'in'], [0.5, [0, 0, 0], 'out']],
      blur: [[0.1, 0], [0.18, 1, 'in'], [0.27, 0, 'out']],
    } },
    // a modest look: brought up in front of the eyes, turned over to show the other face, turned back, lowered
    inspect: toss ? { len: 2.2, sounds: [[1.1, 'swish', 0.7, 0.4], [1.53, 'knifeCatch', 0.9, 0.8]], tracks: {   // (the hatchet: the same, with a small toss that turns once in the air)
      'hand.pos': [[0, [hx, hy, hz]], [0.4, [hx - 0.13, hy + 0.1, hz + 0.02], 'io'], [1.0, [hx - 0.13, hy + 0.09, hz + 0.02], 'io'], [1.14, [hx - 0.12, hy + 0.13, hz + 0.02], 'out'], [1.5, [hx - 0.12, hy + 0.05, hz + 0.02], 'io'], [1.62, [hx - 0.12, hy + 0.085, hz + 0.02], 'snap'], [1.85, [hx - 0.12, hy + 0.085, hz + 0.02]], [2.2, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp, ry, rr]], [0.4, [rp + 14, ry + 30, rr - 62], 'io'], [0.75, [rp + 10, ry + 34, rr + 78], 'io'], [1.0, [rp + 14, ry + 30, rr - 10], 'io'], [1.14, [rp + 26, ry + 30, rr - 10], 'out'], [1.5, [rp + 4, ry + 30, rr - 10], 'io'], [1.62, [rp + 14, ry + 30, rr - 10], 'snap'], [1.85, [rp + 14, ry + 30, rr - 10]], [2.2, [rp, ry, rr], 'io']],
      'knife.pos': [[1.1, [0, 0, 0]], [1.3, [0, 0.0, -0.17], 'out'], [1.52, [0, 0, 0], 'in']],
      'knife.spin': [[1.1, 0], [1.52, -1, 'lin']],
      fingers: [[1.04, 1], [1.12, 0.25, 'out'], [1.48, 0.3], [1.56, 1, 'in']], index: [[1.04, 1], [1.12, 0.25, 'out'], [1.48, 0.3], [1.56, 1, 'in']], thumb: [[1.04, 1], [1.12, 0.1, 'out'], [1.48, 0.2], [1.56, 1, 'in']],
      'cam.rot': [[0, [0, 0, 0]], [0.4, [0.6, -0.4, 0], 'io'], [1.3, [1.0, -0.4, 0], 'io'], [1.6, [0.3, -0.4, 0], 'io'], [2.2, [0, 0, 0], 'io']],
    } } : { len: 1.8, tracks: {
      'hand.pos': [[0, [hx, hy, hz]], [0.4, [hx - 0.13, hy + 0.1, hz + 0.02], 'io'], [1.4, [hx - 0.12, hy + 0.09, hz + 0.02], 'io'], [1.8, [hx, hy, hz], 'io']],
      'hand.rot': [[0, [rp, ry, rr]], [0.4, [rp + 14, ry + 30, rr - 62], 'io'], [0.62, [rp + 14, ry + 30, rr - 62]], [0.95, [rp + 10, ry + 34, rr + 78], 'io'], [1.2, [rp + 10, ry + 34, rr + 78]], [1.45, [rp + 14, ry + 30, rr - 30], 'io'], [1.8, [rp, ry, rr], 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.4, [0.6, -0.4, 0], 'io'], [1.4, [0.6, -0.4, 0]], [1.8, [0, 0, 0], 'io']],
    } },
  };
  return A;
};

export const MELEE_ANIMS = {
  navyknife: plain({ 'hand.pos': [0.16, -0.1, -0.4], 'hand.rot': [42, 28, -8] }, 1, 'stab'),
  machete: plain({ 'hand.pos': [0.17, -0.13, -0.4], 'hand.rot': [48, 24, -8] }, 1.12, 'chop'),
  hatchet: plain({ 'hand.pos': [0.17, -0.13, -0.4], 'hand.rot': [52, 24, -8] }, 1.1, 'chop', true),
  karambit: plain({ 'hand.pos': [0.16, -0.1, -0.4], 'hand.rot': [42, 28, -8] }, 1, 'stab'),
  butterfly: plain({ 'hand.pos': [0.16, -0.1, -0.4], 'hand.rot': [42, 28, -8] }, 1, 'stab'),
};

// ---- the sums (no numbers below) ------------------------------------------------------------------------------------------------
const EASE = {
  lin: (u) => u, io: (u) => u * u * (3 - 2 * u), in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u), hold: (u) => (u >= 1 ? 1 : 0),
  snap: (u) => { const c = 1.9, v = u - 1; return 1 + (c + 1) * v * v * v + c * v * v; },
  settle: (u) => 1 - Math.exp(-5.2 * u) * Math.cos(7.6 * u) * (1 - u),
};
const mix = (a, b, k) => (typeof a === 'number' ? a + (b - a) * k : [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
/** one track at time t */
export function trackAt(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) { const b = keys[i]; if (t < b[0]) { const a = keys[i - 1], u = (t - a[0]) / (b[0] - a[0]); return mix(a[1], b[1], (EASE[b[2]] || EASE.io)(u)); } }
  return keys[keys.length - 1][1];
}
/** the animation `name` of weapon `id`, or null. Names: equip, inspect, swing1, swing2, second, quick. */
export function animOf(id, name) { const W = MELEE_ANIMS[id]; return (W && W[name]) || null; }
/**
 * Every track of weapon `id` at `t` seconds into animation `name` (played over `len` seconds: left out, its own length).
 * name '' or 'idle' gives the held pose. -> out[channel] = number | [x, y, z].
 */
export function sampleMelee(id, name, t, len, out = {}) {
  const W = MELEE_ANIMS[id] || MELEE_ANIMS.navyknife, A = name && name !== 'idle' ? W[name] : null, idle = W.idle || DEFAULTS;
  const tt = A ? Math.max(0, Math.min(A.len, len > 0 ? (t * A.len) / len : t)) : 0;
  for (const ch of CHANNELS) { const tr = A && A.tracks[ch]; out[ch] = tr ? trackAt(tr, tt) : idle[ch] !== undefined ? idle[ch] : DEFAULTS[ch]; }
  return out;
}
/** when in animation `name` the strike lands, as a share of its length (for the checks; the game's own timing is the config's) */
export function hitShare(id, name) { const A = animOf(id, name); return A && A.hit !== undefined ? A.hit / A.len : -1; }
