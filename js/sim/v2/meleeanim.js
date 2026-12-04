// THE MELEE ANIMATIONS, as data: every first-person motion of the five melee weapons is a set of named keyframe tracks
// in this one file (it imports nothing). js/sim/v2/meleeview.js plays them on the first-person arms; the third-person
// figure (js/units/v2/human.js meleeFigure) plays the same tracks, the wrist measured from its eyes.
// A later run that gives the arms real fingers refits the HANDS (the `fingers`, `index`, `thumb` tracks and the mounts,
// MOUNT in js/units/v2/melee.js); the motion of the wrist, the weapon and its parts stays as it is written here.
//
// AN ANIMATION is { len (seconds, as written), hit (when its strike is drawn landing: attacks only), sounds
// ([[seconds, sound name in js/audio/audio.js, pitch, volume], ...]: played by js/sim/soldier.js from where the marine
// stands), tracks: { '<node>.<property>': [keys] } }. Each weapon has: idle (the held pose: a value a track, no keys),
// equip, inspect, swing1, swing2, second (the stab or the chop), quick.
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
//   arm.pole    where the right elbow points (js/units/v2/human.js armIK poleX: 0.5 down and a little out, larger further out to
//               the side, so the forearm comes in from the right instead of from below)
//
// Lengths: an animation is written at its own `len` (seconds) and played at the length the config gives the weapon
// (js/core/arsenal.js MELEE: equip, inspect, swing[1], stab[1], quick[1]), so retiming a weapon there needs no change here.
export const DEFAULTS = {
  'hand.pos': [0.2, -0.22, -0.36], 'hand.rot': [50, 18, 0], 'knife.pos': [0, 0, 0], 'knife.rot': [0, 0, 0], 'knife.spin': 0,
  blade: 1, bite: 1, latch: 0, fingers: 1, index: 1, thumb: 1, 'cam.rot': [0, 0, 0], blur: 0, 'arm.pole': 0.5,
};
export const CHANNELS = Object.keys(DEFAULTS);

// ---- the plain blades: a quick draw from below, two swings, a stab or a chop, a short look -------------------------------------
// (melee run: the cuts, the stab and the chop stay in the picture: the fist no longer drops out of the bottom of the screen
// or draws back into the camera)
// (one set of tracks; each plain weapon states its own idle hold and scales the reach of the motions with `big`)
// (wrist run) a turn [pitch, yaw, roll] (degrees, the hand.rot order) turned further by p, y, r about the camera's own axes
// (yaw about its up, pitch about its right, roll about its line of sight) -> [pitch, yaw, roll]
function turnBy(e, p, y, r) {
  const q = (v) => { const h = Math.PI / 360, c1 = Math.cos(v[0] * h), c2 = Math.cos(v[1] * h), c3 = Math.cos(v[2] * h), s1 = Math.sin(v[0] * h), s2 = Math.sin(v[1] * h), s3 = Math.sin(v[2] * h); return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3]; };   // (as quatOf below: that one is not ready yet when these tracks are built)
  const a = q(e), b = q([p, y, r]);
  const x = b[3] * a[0] + b[0] * a[3] + b[1] * a[2] - b[2] * a[1], yy = b[3] * a[1] - b[0] * a[2] + b[1] * a[3] + b[2] * a[0], z = b[3] * a[2] + b[0] * a[1] - b[1] * a[0] + b[2] * a[3], w = b[3] * a[3] - b[0] * a[0] - b[1] * a[1] - b[2] * a[2];
  const m13 = 2 * (x * z + yy * w), m23 = 2 * (yy * z - x * w), m33 = 1 - 2 * (x * x + yy * yy), m21 = 2 * (x * yy + z * w), m22 = 1 - 2 * (x * x + z * z), m31 = 2 * (x * z - yy * w), m11 = 1 - 2 * (yy * yy + z * z);
  const px = Math.asin(Math.max(-1, Math.min(1, -m23))), R = 180 / Math.PI;
  return Math.abs(m23) < 0.9999999 ? [px * R, Math.atan2(m13, m33) * R, Math.atan2(m21, m22) * R] : [px * R, Math.atan2(-m31, m11) * R, 0];
}
const plain = (idle, big = 1, second = 'stab', toss = false) => {
  const [hx, hy, hz] = idle['hand.pos'], B = big, T = (p, y, r) => turnBy(idle['hand.rot'], p, y, r);   // (wrist run: each key's turn is the held turn turned further by [pitch, yaw, roll] about the camera's own axes, not angles added one by one)
  const A = {
    idle,
    equip: { len: 0.45, sounds: [[0.04, 'knifeDraw', 1, 0.8]], tracks: {
      'hand.pos': [[0, [hx + 0.06, hy - 0.34, hz + 0.1]], [0.3, [hx - 0.01, hy + 0.025, hz - 0.01], 'out'], [0.45, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(-70, 10, 25)], [0.3, T(8, -3, -4), 'out'], [0.45, T(0, 0, 0), 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.28, [0.5, 0.2, -0.4], 'out'], [0.45, [0, 0, 0], 'io']],
    } },
    // right to left: wound up to the right, a flat cut across, the hand carried through and brought home
    swing1: { len: 0.46, hit: 0.14, sounds: [[0.09, 'swish', 1, 1]], tracks: {
      'hand.pos': [[0, [hx, hy, hz]], [0.1, [hx + 0.09 * B, hy + 0.07, hz + 0.04], 'out'], [0.2, [hx - 0.26 * B, hy + 0.05, hz - 0.13 * B], 'in'], [0.3, [hx - 0.29 * B, hy + 0.0, hz - 0.05], 'out'], [0.46, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(0, 0, 0)], [0.1, T(-8, -38, -30), 'out'], [0.2, T(-22, 70, 62), 'in'], [0.3, T(-26, 92, 74), 'out'], [0.46, T(0, 0, 0), 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.1, [0.3, -0.6, 0.5], 'out'], [0.21, [-0.5, 1.5, -1.3], 'in'], [0.46, [0, 0, 0], 'out']],
      blur: [[0.1, 0], [0.17, 1, 'in'], [0.26, 0, 'out']],
    } },
    // left to right: the back-hand cut
    swing2: { len: 0.46, hit: 0.14, sounds: [[0.09, 'swish', 1.08, 1]], tracks: {
      'hand.pos': [[0, [hx, hy, hz]], [0.1, [hx - 0.24 * B, hy + 0.06, hz + 0.0], 'out'], [0.2, [hx + 0.1 * B, hy + 0.03, hz - 0.14 * B], 'in'], [0.3, [hx + 0.15 * B, hy + 0.0, hz - 0.05], 'out'], [0.46, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(0, 0, 0)], [0.1, T(-20, 82, 70), 'out'], [0.2, T(-14, -30, -50), 'in'], [0.3, T(-10, -48, -62), 'out'], [0.46, T(0, 0, 0), 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.1, [0.3, 0.6, -0.5], 'out'], [0.21, [-0.5, -1.5, 1.3], 'in'], [0.46, [0, 0, 0], 'out']],
      blur: [[0.1, 0], [0.17, 1, 'in'], [0.26, 0, 'out']],
    } },
    second: second === 'chop' ? { len: 0.68, hit: 0.26, sounds: [[0.2, 'swish', 0.82, 1]], tracks: {   // overhead: up beside the head, straight down, home
      'hand.pos': [[0, [hx, hy, hz]], [0.2, [hx - 0.03, hy + 0.2, hz + 0.1], 'out'], [0.3, [hx - 0.08, hy + 0.06, hz - 0.2 * B], 'in'], [0.42, [hx - 0.08, hy + 0.0, hz - 0.15], 'out'], [0.68, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(0, 0, 0)], [0.2, T(62, 4, 0), 'out'], [0.3, T(-58, 10, 4), 'in'], [0.42, T(-62, 12, 6), 'out'], [0.68, T(0, 0, 0), 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.2, [1.2, 0, 0], 'out'], [0.31, [-2.2, 0.3, 0], 'in'], [0.68, [0, 0, 0], 'out']],
      blur: [[0.2, 0], [0.27, 1, 'in'], [0.36, 0, 'out']],
    } } : { len: 0.58, hit: 0.2, sounds: [[0.15, 'swish', 1.3, 0.8]], tracks: {                           // the stab: drawn back to the hip, driven straight out, home
      'hand.pos': [[0, [hx, hy, hz]], [0.15, [hx - 0.01, hy + 0.03, hz + 0.05], 'out'], [0.24, [hx - 0.13, hy + 0.07, hz - 0.2], 'in'], [0.34, [hx - 0.13, hy + 0.06, hz - 0.17], 'out'], [0.58, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(0, 0, 0)], [0.15, T(-20, 4, -8), 'out'], [0.24, T(-46, 24, 12), 'in'], [0.34, T(-44, 24, 12), 'out'], [0.58, T(0, 0, 0), 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.15, [0, 0, 0.3], 'out'], [0.25, [-0.9, 0.5, -0.4], 'in'], [0.58, [0, 0, 0], 'out']],
    } },
    // quick melee from a gun: the hand comes in from the right already cutting, and is gone again
    quick: { len: 0.5, hit: 0.16, sounds: [[0.1, 'swish', 1.04, 1]], tracks: {
      'hand.pos': [[0, [hx + 0.2, hy - 0.2, hz + 0.12]], [0.1, [hx + 0.1 * B, hy + 0.08, hz + 0.02], 'out'], [0.21, [hx - 0.27 * B, hy + 0.05, hz - 0.13 * B], 'in'], [0.32, [hx - 0.3 * B, hy - 0.01, hz - 0.05], 'out'], [0.5, [hx - 0.2, hy - 0.42, hz + 0.1], 'in']],
      'hand.rot': [[0, T(-40, -20, -10)], [0.1, T(-8, -38, -30), 'out'], [0.21, T(-22, 70, 62), 'in'], [0.32, T(-26, 92, 74), 'out'], [0.5, T(-60, 60, 40), 'in']],
      'cam.rot': [[0, [0, 0, 0]], [0.1, [0.3, -0.6, 0.5], 'out'], [0.22, [-0.5, 1.5, -1.3], 'in'], [0.5, [0, 0, 0], 'out']],
      blur: [[0.1, 0], [0.18, 1, 'in'], [0.27, 0, 'out']],
    } },
    // a modest look: brought up in front of the eyes, turned over to show the other face, turned back, lowered
    inspect: toss ? { len: 2.2, sounds: [[1.1, 'swish', 0.7, 0.4], [1.53, 'knifeCatch', 0.9, 0.8]], tracks: {   // (the hatchet: the same, with a small toss that turns once in the air)
      'hand.pos': [[0, [hx, hy, hz]], [0.4, [hx - 0.13, hy + 0.1, hz + 0.02], 'io'], [1.0, [hx - 0.13, hy + 0.09, hz + 0.02], 'io'], [1.14, [hx - 0.12, hy + 0.13, hz + 0.02], 'out'], [1.5, [hx - 0.12, hy + 0.05, hz + 0.02], 'io'], [1.62, [hx - 0.12, hy + 0.085, hz + 0.02], 'snap'], [1.85, [hx - 0.12, hy + 0.085, hz + 0.02]], [2.2, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(0, 0, 0)], [0.4, T(14, 30, -62), 'io'], [0.75, T(10, 34, 78), 'io'], [1.0, T(14, 30, -10), 'io'], [1.14, T(26, 30, -10), 'out'], [1.5, T(4, 30, -10), 'io'], [1.62, T(14, 30, -10), 'snap'], [1.85, T(14, 30, -10)], [2.2, T(0, 0, 0), 'io']],
      'knife.pos': [[1.1, [0, 0, 0]], [1.3, [0, 0.0, -0.17], 'out'], [1.52, [0, 0, 0], 'in']],
      'knife.spin': [[1.1, 0], [1.52, -1, 'lin']],
      fingers: [[1.04, 1], [1.12, 0.25, 'out'], [1.48, 0.3], [1.56, 1, 'in']], index: [[1.04, 1], [1.12, 0.25, 'out'], [1.48, 0.3], [1.56, 1, 'in']], thumb: [[1.04, 1], [1.12, 0.1, 'out'], [1.48, 0.2], [1.56, 1, 'in']],
      'cam.rot': [[0, [0, 0, 0]], [0.4, [0.6, -0.4, 0], 'io'], [1.3, [1.0, -0.4, 0], 'io'], [1.6, [0.3, -0.4, 0], 'io'], [2.2, [0, 0, 0], 'io']],
    } } : { len: 1.8, tracks: {
      'hand.pos': [[0, [hx, hy, hz]], [0.4, [hx - 0.13, hy + 0.1, hz + 0.02], 'io'], [1.4, [hx - 0.12, hy + 0.09, hz + 0.02], 'io'], [1.8, [hx, hy, hz], 'io']],
      'hand.rot': [[0, T(0, 0, 0)], [0.4, T(14, 30, -62), 'io'], [0.62, T(14, 30, -62)], [0.95, T(10, 34, 78), 'io'], [1.2, T(10, 34, 78)], [1.45, T(14, 30, -30), 'io'], [1.8, T(0, 0, 0), 'io']],
      'cam.rot': [[0, [0, 0, 0]], [0.4, [0.6, -0.4, 0], 'io'], [1.4, [0.6, -0.4, 0]], [1.8, [0, 0, 0], 'io']],
    } },
  };
  return A;
};

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// ---- THE KARAMBIT: it turns on the index finger, through its ring -------------------------------------------------------------
// The weapon hangs on the index finger's own bone, so `knife.spin` is always a turn about the ring ON the finger.
//   KG: the spin at which the handle lies in the palm, the blade out of the bottom of the fist, hooked forward (the reverse
//       grip it is held and fought in). KF: the spin at which it stands above the fist (the forward grip of the inspect).
//   A spin is written as: 'in' (it gathers speed), 'lin' (the fast middle, about five turns a second: 30 degrees a drawn
//   frame at 60 a second, well under a third of a turn), 'out' (it slows, running a little past), then back home: the snap.
//   KGP, KFP: in those two grips the ring is drawn a little way into the palm (in the finger's own frame), so the handle
//       lies under the fingers and not on top of them; while it spins the ring is centred on the finger (ZERO).
// (run 7: the ring now hangs on the modelled index finger's own axis, so the weapon needs next to no push off its seat)
const KG = 0.58, KF = 0, KGP = [-0.004, 0.002, 0], KFP = [0, 0, 0], ZERO = [0, 0, 0];
function karambit() {
  // The hold (the Karambit run, 3 Dec 2026): the reverse grip. The fist stands upright at the lower right, index finger on top
  // through the ring, the knuckles turned toward the middle of the screen, and the blade hooks DOWN out of the bottom of the
  // fist, its edge (the inside of the claw) facing the way the knuckles do. (Before: [0.05, -0.155, -0.35] / [-40, 80, 180],
  // the fist upside down and the blade standing up out of its top.)
  // (wrist run, 4 Dec 2026: the same look with the forearm from the lower right and the hand straight on it, 85 degrees of
  // supination, natural(id, 0, -20, 85) in tools/tests/wristshots.js; was [0.15, -0.07, -0.36] / [70, 55, -15], the forearm
  // rolled 132 degrees)
  const idle = { 'hand.pos': [0.15, -0.12, -0.36], 'hand.rot': [61, -174, 108], 'arm.pole': 1.6, 'knife.spin': KG, 'knife.pos': KGP, fingers: 1, index: 1, thumb: 1 };
  const A = plain(idle, 1, 'stab'), H = idle['hand.pos'], R = idle['hand.rot'], w = (r, x, y, z) => turnBy(r, x, y, z);   // (wrist run: a key turned from another, as in plain(); was the angles added one by one)
  // While the weapon spins the index finger is out, pointing ahead and a little up and left, so the player looks at the
  // flat of the turning blade; the other fingers stay closed, behind it. The hand is turned over from the hold it fights
  // in (SR against R), so every catch into the reverse grip is a turn of the wrist as well: the wrist starts over while
  // the weapon is still coming round, and the blade sweeps up into view as the fingers close.
  // (Karambit run: the index finger only loosens while the weapon turns on it, never straight out: open 0.6; the fist stays shut)
  const SP = [0.11, -0.085, -0.345], SR = [53, 123, 109], open = 0.6, fist = 1;
  // ---- the attacks (Karambit run): no after-images (blur 0: the hand stays sharp) and every finger closed throughout
  const shut = { fingers: [[0, 1]], index: [[0, 1]], thumb: [[0, 1]], blur: [[0, 0]] };
  // light, right to left: wound up high on the right, a fast diagonal cut down across to the lower left, the claw leading
  A.swing1 = { len: 0.42, hit: 0.15, sounds: [[0.1, 'swish', 1.15, 1]], tracks: { ...shut,
    'hand.pos': [[0, H], [0.09, add3(H, [0.07, 0.1, 0.03]), 'out'], [0.17, add3(H, [-0.19, 0.01, -0.13]), 'in'], [0.25, add3(H, [-0.23, -0.03, -0.06]), 'out'], [0.42, H, 'io']],
    'hand.rot': [[0, R], [0.09, w(R, -10, -25, 20), 'out'], [0.17, w(R, 8, 35, -18), 'in'], [0.25, w(R, 10, 45, -22), 'out'], [0.42, R, 'io']],
    'cam.rot': [[0, [0, 0, 0]], [0.09, [0.3, -0.5, 0.4], 'out'], [0.18, [-0.5, 1.2, -1.0], 'in'], [0.42, [0, 0, 0], 'out']],
  } };
  // light, left to right: the wrist turned over so the claw leads the other way, wound up high on the left, cut down to the right
  A.swing2 = { len: 0.42, hit: 0.15, sounds: [[0.1, 'swish', 1.24, 1]], tracks: { ...shut,
    'hand.pos': [[0, H], [0.09, add3(H, [-0.16, 0.1, 0.0]), 'out'], [0.17, add3(H, [0.05, 0.01, -0.13]), 'in'], [0.25, add3(H, [0.08, -0.03, -0.06]), 'out'], [0.42, H, 'io']],
    'hand.rot': [[0, R], [0.09, w(R, -8, 40, 15), 'out'], [0.17, w(R, 8, -65, -15), 'in'], [0.25, w(R, 10, -75, -20), 'out'], [0.42, R, 'io']],
    'cam.rot': [[0, [0, 0, 0]], [0.09, [0.3, 0.5, -0.4], 'out'], [0.18, [-0.5, -1.2, 1.0], 'in'], [0.42, [0, 0, 0], 'out']],
  } };
  // heavy: a wind-up, the fist drawn up and back beside the head, then a downward hooking slash, the claw pulled through
  A.second = { len: 0.7, hit: 0.28, sounds: [[0.21, 'swish', 0.9, 1]], tracks: { ...shut,
    'hand.pos': [[0, H], [0.2, add3(H, [0.05, 0.11, 0.06]), 'out'], [0.28, add3(H, [-0.07, 0.02, -0.2]), 'in'], [0.38, add3(H, [-0.09, -0.04, -0.1]), 'out'], [0.7, H, 'io']],
    'hand.rot': [[0, R], [0.2, w(R, 40, 10, -12), 'out'], [0.28, w(R, -30, 14, 6), 'in'], [0.38, w(R, -48, 10, 10), 'out'], [0.7, R, 'io']],
    'cam.rot': [[0, [0, 0, 0]], [0.2, [1.0, 0.2, 0], 'out'], [0.29, [-2.0, 0.3, 0.2], 'in'], [0.7, [0, 0, 0], 'out']],
  } };
  // ---- the draw (1.0 s): up from below with the finger already through the ring, two turns forward, slowing, and the
  // snap into the reverse grip with a small settle
  A.equip = { len: 1.0, sounds: [[0.05, 'knifeDraw', 1.2, 0.5], [0.2, 'ringSpin', 0.9, 0.7], [0.32, 'ringSpin', 1.05, 0.8], [0.42, 'ringSpin', 1.15, 0.8], [0.52, 'ringSpin', 1.05, 0.7], [0.68, 'knifeCatch', 1, 1]], tracks: {
    'hand.pos': [[0, [SP[0] + 0.1, SP[1] - 0.32, SP[2] + 0.12]], [0.2, add3(SP, [0.006, -0.012, 0.008]), 'out'], [0.32, add3(SP, [-0.007, 0.008, -0.004]), 'io'], [0.44, add3(SP, [0.006, 0.004, -0.008]), 'io'], [0.5, SP, 'io'],
      [0.62, add3(H, [-0.012, 0.014, -0.004]), 'io'], [0.7, add3(H, [-0.004, -0.02, -0.018]), 'in'], [0.83, add3(H, [0.001, 0.005, 0.003]), 'out'], [1.0, H, 'io']],
    'hand.rot': [[0, w(SR, -34, 12, 30)], [0.2, w(SR, 4, 0, 0), 'out'], [0.32, w(SR, -4, 3, -3), 'io'], [0.44, w(SR, 4, -2, 3), 'io'], [0.5, SR, 'io'],
      [0.63, w(R, -5, -4, 6), 'io'], [0.7, w(R, 9, 3, -6), 'in'], [0.83, w(R, -2, 0, 1), 'out'], [1.0, R, 'io']],
    'knife.spin': [[0, KG - 1.9], [0.12, KG - 1.85, 'io'], [0.28, KG - 1.45, 'in'], [0.52, KG - 0.35, 'lin'], [0.68, KG + 0.05, 'out'], [0.8, KG - 0.012, 'io'], [0.9, KG, 'io']],
    'knife.pos': [[0, ZERO], [0.58, ZERO], [0.7, KGP, 'in']],
    index: [[0, open], [0.56, open], [0.69, 1, 'in']], fingers: [[0, fist], [0.58, fist], [0.7, 1, 'in']], thumb: [[0, 0.8], [0.58, 0.8], [0.72, 1, 'in']],
    'cam.rot': [[0, [0, 0, 0]], [0.2, [0.4, 0.2, -0.3], 'out'], [0.58, [0.3, 0.1, -0.2]], [0.7, [-0.8, 0.3, 0.4], 'in'], [1.0, [0, 0, 0], 'out']],
    blur: [[0.24, 0], [0.32, 1, 'io'], [0.52, 1], [0.62, 0, 'io']],
  } };
  // ---- the inspect (4.0 s): the fingers open and it falls into a spin forward; a catch; a spin back the other way into
  // the forward grip; the wrist turns to show both faces of the blade; a flip back to the reverse grip; one last fast
  // spin, and the snap home
  const C = [0.07, -0.055, -0.335], FP = [0.09, -0.115, -0.36], FA = [44, 84, 2], FB = [42, -42, -8];   // spinning in front of the eyes; the forward grip, one face (FA) and the other (FB)
  const GH = add3(C, [0.05, -0.02, 0.0]);                                                                  // where the reverse grip is caught during the inspect
  A.inspect = { len: 4.0, sounds: [[0.36, 'ringSpin', 0.9, 0.7], [0.5, 'ringSpin', 1.1, 0.8], [0.62, 'ringSpin', 1.15, 0.8], [0.84, 'knifeCatch', 1, 0.9], [1.24, 'ringSpin', 0.85, 0.7], [1.38, 'ringSpin', 1.0, 0.8], [1.59, 'knifeCatch', 1.1, 0.8],
    [3.02, 'ringSpin', 1.0, 0.6], [3.12, 'knifeCatch', 1.05, 0.7], [3.3, 'ringSpin', 1.1, 0.8], [3.4, 'ringSpin', 1.25, 0.9], [3.5, 'ringSpin', 1.25, 0.9], [3.68, 'knifeCatch', 0.95, 1]], tracks: {
    'hand.pos': [[0, H], [0.3, add3(C, [0.01, -0.01, 0]), 'io'], [0.5, add3(C, [-0.007, 0.007, -0.004]), 'io'], [0.66, add3(C, [0.006, 0.002, -0.006]), 'io'], [0.78, add3(GH, [0, 0.012, 0]), 'io'], [0.86, add3(GH, [0, -0.02, -0.014]), 'in'], [0.98, GH, 'out'], [1.1, GH],
      [1.3, add3(C, [0.008, 0.008, 0]), 'io'], [1.46, add3(C, [-0.006, 0, -0.004]), 'io'], [1.6, add3(FP, [0.004, 0.024, 0.006]), 'in'], [1.74, FP, 'out'], [2.94, add3(FP, [-0.01, 0.006, 0])],
      [3.06, add3(GH, [0, 0.012, 0]), 'io'], [3.13, add3(GH, [0, -0.016, -0.01]), 'in'], [3.24, add3(C, [0.004, 0, 0]), 'out'], [3.4, add3(C, [-0.007, 0.007, -0.004]), 'io'], [3.54, add3(C, [0.012, -0.004, 0.002]), 'io'],
      [3.63, add3(H, [-0.012, 0.014, -0.004]), 'io'], [3.7, add3(H, [-0.004, -0.02, -0.018]), 'in'], [3.83, add3(H, [0.001, 0.005, 0.003]), 'out'], [4.0, H, 'io']],
    'hand.rot': [[0, R], [0.3, w(SR, 4, 0, 0), 'io'], [0.5, w(SR, -4, 3, -3), 'io'], [0.66, w(SR, 3, -2, 2), 'io'], [0.79, w(R, -5, -4, 6), 'io'], [0.86, w(R, 8, 3, -6), 'in'], [0.98, w(R, -2, 2, 0), 'out'], [1.1, w(R, -2, 2, 0)],
      [1.28, w(SR, 2, 0, 0), 'io'], [1.46, w(SR, -3, 2, -2), 'io'], [1.6, w(FA, -10, -16, 0), 'in'], [1.74, FA, 'out'], [2.02, w(FA, 0, 4, 0)],
      [2.34, FB, 'io'], [2.6, w(FB, 0, -4, 0)], [2.9, w(FA, 0, -30, 0), 'io'],
      [3.06, w(R, -5, -4, 6), 'io'], [3.13, w(R, 8, 3, -6), 'in'], [3.24, w(SR, 0, 0, 0), 'out'], [3.4, w(SR, -4, 3, -3), 'io'], [3.54, w(SR, 3, -2, 2), 'io'],
      [3.64, w(R, -5, -4, 6), 'io'], [3.7, w(R, 9, 3, -6), 'in'], [3.83, w(R, -2, 0, 1), 'out'], [4.0, R, 'io']],
    'knife.spin': [[0, KG], [0.3, KG + 0.1, 'io'], [0.46, KG + 0.5, 'in'], [0.72, KG + 1.75, 'lin'], [0.84, KG + 2.05, 'out'], [0.94, KG + 2, 'io'], [1.12, KG + 2],
      [1.28, KG + 1.6, 'in'], [1.44, KG + 0.8, 'lin'], [1.59, KF + 0.96, 'out'], [1.7, KF + 1, 'io'], [2.96, KF + 1],
      [3.1, KG + 1.03, 'out'], [3.18, KG + 1, 'io'], [3.2, KG + 1], [3.34, KG + 1.42, 'in'], [3.54, KG + 2.62, 'lin'], [3.68, KG + 3.04, 'out'], [3.78, KG + 2.99, 'io'], [3.88, KG + 3, 'io']],
    'knife.pos': [[0, KGP], [0.26, ZERO, 'out'], [0.74, ZERO], [0.86, KGP, 'in'], [1.1, KGP], [1.2, ZERO, 'out'], [1.5, ZERO], [1.62, KFP, 'in'], [2.94, KFP], [3.02, ZERO, 'out'], [3.12, KGP, 'in'], [3.2, KGP], [3.28, ZERO, 'out'], [3.58, ZERO], [3.7, KGP, 'in']],
    index: [[0, 1], [0.26, open, 'out'], [0.74, open], [0.86, 1, 'in'], [1.1, 1], [1.2, open, 'out'], [1.5, open], [1.62, 1, 'in'], [2.94, 1], [3.02, 0.5, 'out'], [3.12, 1, 'in'], [3.2, 1], [3.28, open, 'out'], [3.58, open], [3.7, 1, 'in']],
    fingers: [[0, 1], [0.26, fist, 'out'], [0.74, fist], [0.87, 1, 'in'], [1.1, 1], [1.2, fist, 'out'], [1.5, fist], [1.63, 1, 'in'], [3.2, 1], [3.28, fist, 'out'], [3.58, fist], [3.71, 1, 'in']],
    thumb: [[0, 1], [0.26, 0.8, 'out'], [0.76, 0.8], [0.88, 1, 'in'], [1.1, 1], [1.2, 0.8, 'out'], [1.5, 0.8], [1.64, 0.9, 'in'], [2.94, 0.9], [3.02, 0.8, 'out'], [3.14, 1, 'in'], [3.2, 1], [3.28, 0.8, 'out'], [3.58, 0.8], [3.72, 1, 'in']],
    'cam.rot': [[0, [0, 0, 0]], [0.3, [0.8, -0.5, 0], 'io'], [0.78, [0.8, -0.5, 0]], [0.86, [0.2, -0.4, 0.3], 'in'], [1.0, [0.7, -0.5, 0], 'out'], [1.5, [0.8, -0.5, 0]], [1.61, [1.3, -0.5, -0.3], 'in'], [1.76, [0.9, -0.5, 0], 'out'],
      [2.3, [1.0, -0.2, 0], 'io'], [2.8, [1.0, -0.8, 0], 'io'], [3.12, [0.4, -0.5, 0.3], 'in'], [3.24, [0.8, -0.5, 0], 'out'], [3.6, [0.8, -0.4, 0]], [3.7, [-0.7, 0.2, 0.4], 'in'], [4.0, [0, 0, 0], 'out']],
    blur: [[0.42, 0], [0.5, 1, 'io'], [0.72, 1], [0.8, 0, 'io'], [1.26, 0], [1.32, 0.9, 'io'], [1.46, 0.9], [1.54, 0, 'io'], [3.3, 0], [3.36, 1, 'io'], [3.56, 1], [3.64, 0, 'io']],
  } };
  return A;
}

// ---- THE BUTTERFLY KNIFE: three parts on their own pins ---------------------------------------------------------------------------
// The safe handle is the part held. `blade` turns the blade about the safe pin (0 = folded into the safe handle, 1 = out,
// half a turn), `bite` turns the bite handle about its own pin on the blade's tang (0 = folded over the blade's edge,
// 1 = out, half a turn). Each joint stops at 0 and at 1 (its tang pin), and the two handles turn opposite ways round the
// blade, so no part can pass through another however the tracks run, as long as each stays between 0 and 1.
// Closed = blade 0, bite 0. Open in the grip = blade 1, bite 1: both handles in the fist, the blade out of the top of it.
function butterfly() {
  const idle = { 'hand.pos': [0.15, -0.14, -0.38], 'hand.rot': [-22, 129, 150], 'arm.pole': 1.6, blade: 1, bite: 1, fingers: 1, index: 1, thumb: 1 };   // (wrist run: see HELD below; was [0.14, -0.095, -0.36] / [42, 28, -8])
  const A = plain(idle, 1, 'stab'), H = idle['hand.pos'], R = idle['hand.rot'], TB = (p, y, r) => turnBy(R, p, y, r);   // (wrist run: keys turned from the hold, as in plain())
  // ---- the draw (1.1 s): up from below, closed, held by the safe handle; a wrist flick back swings the blade and the
  // bite handle out and over (the bite handle lands on the back of the fingers); a second flick forward throws the
  // bite handle out again; the fingers open, a last flick brings it round into the palm, and the hand closes on an open knife
  A.equip = { len: 1.1, sounds: [[0.17, 'baliTick', 1, 0.8], [0.33, 'baliClack', 1.05, 0.9], [0.43, 'baliClack', 0.8, 0.5], [0.52, 'baliTick', 1.1, 0.7], [0.66, 'baliTick', 1.2, 0.7], [0.83, 'baliClack', 1, 1]], tracks: {
    'hand.pos': [[0, [H[0] + 0.06, H[1] - 0.34, H[2] + 0.1]], [0.17, add3(H, [-0.01, 0.0, 0.01]), 'out'], [0.28, add3(H, [-0.012, 0.03, 0.03]), 'in'], [0.4, add3(H, [-0.01, 0.012, 0.012]), 'out'],
      [0.52, add3(H, [-0.008, -0.02, -0.022]), 'in'], [0.64, add3(H, [-0.008, -0.008, -0.01]), 'out'], [0.76, add3(H, [-0.004, 0.024, 0.016]), 'in'], [0.86, add3(H, [0, -0.008, -0.006]), 'out'], [0.96, add3(H, [0, 0.003, 0.002]), 'io'], [1.1, H, 'io']],
    'hand.rot': [[0, TB(-62, 8, 22)], [0.17, TB(-14, 0, -4), 'out'], [0.28, TB(30, -2, -6), 'in'], [0.4, TB(12, 0, -4), 'out'],
      [0.52, TB(-30, 3, 2), 'in'], [0.64, TB(-16, 2, 0), 'out'], [0.76, TB(24, 0, -4), 'in'], [0.86, TB(-6, 0, 0), 'out'], [0.96, TB(2, 0, 0), 'io'], [1.1, R, 'io']],
    blade: [[0, 0], [0.17, 0], [0.29, 0.86, 'in'], [0.34, 1, 'lin'], [0.39, 0.94, 'out'], [0.45, 1, 'in'], [0.52, 1], [0.6, 0.93, 'out'], [0.7, 1, 'in']],
    bite: [[0, 0], [0.2, 0], [0.34, 0.5, 'in'], [0.43, 0.87, 'lin'], [0.48, 0.8, 'out'], [0.53, 0.78, 'io'], [0.66, 0.1, 'io'], [0.72, 0.16, 'out'], [0.83, 1, 'in'], [0.87, 0.95, 'out'], [0.92, 1, 'in']],
    latch: [[0, 0], [0.12, 0], [0.2, 1, 'out'], [0.83, 1], [0.95, 0, 'settle']],
    // (hands run 2: the three outer fingers lift off, half open, only while the bite handle comes round, 0.66 to 0.83 s, and close once it is home;
    // the index finger and the thumb never let go of the safe handle)
    fingers: [[0, 0.9], [0.58, 0.9], [0.68, 0.35, 'out'], [0.84, 0.35], [0.93, 1, 'in']], index: [[0, 0.95], [0.6, 0.95], [0.69, 0.85, 'out'], [0.84, 0.85], [0.92, 1, 'in']], thumb: [[0, 0.9], [0.62, 0.9], [0.7, 0.85, 'out'], [0.84, 0.85], [0.92, 1, 'in']],
    'cam.rot': [[0, [0, 0, 0]], [0.28, [0.7, 0, -0.2], 'in'], [0.4, [0.2, 0, 0], 'out'], [0.52, [-0.6, 0.1, 0.2], 'in'], [0.76, [0.5, 0, -0.2], 'io'], [0.86, [-0.5, 0.1, 0.2], 'in'], [1.1, [0, 0, 0], 'out']],
    blur: [[0.2, 0], [0.26, 0.8, 'io'], [0.34, 0, 'io'], [0.56, 0], [0.62, 0.6, 'io'], [0.68, 0, 'io'], [0.74, 0], [0.79, 0.8, 'io'], [0.85, 0, 'io']],
  } };
  // ---- the inspect (4.5 s): closed with a flick; a fan (closed, it rolls twice round the fingers); a quick double
  // open-and-close; a short toss with one vertical turn in the air; and the snap open into the grip
  const C = [0.07, -0.05, -0.335], CR = turnBy(R, 6, 2, -2), TC = (p, y, r) => turnBy(CR, p, y, r);     // in front of the eyes (wrist run: CR was [48, 30, -10], the old hold turned by about this)
  const FAN = [-0.012, -0.1, -0.03];                        // where the closed knife rolls: out of the palm, at the tips of the first two fingers
  const flick = (t, k = 1) => [[t, TC(0, 0, 0)], [t + 0.07 * k, TC(24, 0, -4), 'in'], [t + 0.16 * k, TC(6, 0, 0), 'out']];   // a wrist flick back
  A.inspect = { len: 4.5, sounds: [[0.42, 'baliTick', 1.1, 0.7], [0.72, 'baliClack', 0.95, 0.9], [0.95, 'swish', 1.5, 0.25], [1.3, 'swish', 1.6, 0.25], [1.68, 'knifeCatch', 1.2, 0.8],
    [2.0, 'baliClack', 1.1, 0.8], [2.22, 'baliClack', 0.95, 0.8], [2.5, 'baliClack', 1.1, 0.8], [2.72, 'baliClack', 0.95, 0.8], [2.98, 'swish', 1.3, 0.3], [3.42, 'knifeCatch', 1.1, 0.9], [3.66, 'baliClack', 1.05, 0.9], [3.84, 'baliTick', 1.2, 0.7], [4.02, 'baliClack', 1, 1]], tracks: {
    'hand.pos': [[0, H], [0.3, C, 'io'], [0.42, add3(C, [0, -0.016, -0.014]), 'in'], [0.56, add3(C, [0, 0.014, 0.01]), 'io'], [0.72, add3(C, [0, -0.008, -0.004]), 'in'], [0.82, C, 'out'],
      [1.0, add3(C, [0.008, 0.008, 0]), 'io'], [1.2, add3(C, [-0.008, 0.004, -0.004]), 'io'], [1.4, add3(C, [0.006, -0.004, 0]), 'io'], [1.58, add3(C, [-0.004, 0.006, 0]), 'io'], [1.7, add3(C, [0, -0.012, -0.006]), 'in'], [1.82, C, 'out'],
      [1.98, add3(C, [0, 0.014, 0.01]), 'in'], [2.1, C, 'out'], [2.22, add3(C, [0, -0.014, -0.01]), 'in'], [2.34, C, 'out'], [2.48, add3(C, [0, 0.014, 0.01]), 'in'], [2.6, C, 'out'], [2.72, add3(C, [0, -0.014, -0.01]), 'in'], [2.86, C, 'out'],
      [2.96, add3(C, [0, -0.03, 0.004]), 'io'], [3.06, add3(C, [0, 0.03, -0.006]), 'in'], [3.24, add3(C, [0, 0.036, -0.006]), 'out'], [3.42, add3(C, [0, -0.012, 0.002]), 'in'], [3.54, C, 'out'],
      [3.64, add3(C, [0, 0.016, 0.012]), 'in'], [3.76, add3(C, [0, -0.014, -0.014]), 'io'], [3.92, add3(C, [0, 0.016, 0.01]), 'io'], [4.03, add3(C, [0, -0.01, -0.008]), 'in'], [4.14, C, 'out'], [4.5, H, 'io']],
    'hand.rot': [[0, R], [0.3, CR, 'io'], [0.42, TC(-26, 2, 2), 'in'], [0.56, TC(20, 0, -3), 'io'], [0.72, TC(-12, 0, 0), 'in'], [0.82, CR, 'out'],
      [1.0, TC(6, 8, -12), 'io'], [1.2, TC(-4, 4, -6), 'io'], [1.4, TC(6, 8, -12), 'io'], [1.58, TC(-4, 4, -6), 'io'], [1.7, TC(-8, 0, 0), 'in'], [1.82, CR, 'out'],
      [1.98, TC(22, 0, -3), 'in'], [2.1, CR, 'out'], [2.22, TC(-22, 0, 2), 'in'], [2.34, CR, 'out'], [2.48, TC(22, 0, -3), 'in'], [2.6, CR, 'out'], [2.72, TC(-22, 0, 2), 'in'], [2.86, CR, 'out'],
      [2.96, TC(-16, 0, 0), 'io'], [3.06, TC(22, 0, 0), 'in'], [3.24, TC(10, 0, 0), 'out'], [3.42, TC(-8, 0, 0), 'in'], [3.54, CR, 'out'],
      [3.64, TC(26, 0, -4), 'in'], [3.76, TC(-24, 2, 2), 'io'], [3.92, TC(22, 0, -4), 'io'], [4.03, TC(-6, 0, 0), 'in'], [4.14, CR, 'out'], [4.5, R, 'io']],
    // closed with a flick (the bite handle thrown out, then blade and handle folding home together)
    blade: [[0, 1], [0.5, 1], [0.6, 0.6, 'in'], [0.72, 0, 'lin'], [0.77, 0.05, 'out'], [0.82, 0, 'in'], [1.9, 0],
      [1.99, 1, 'in'], [2.03, 0.94, 'out'], [2.07, 1, 'in'], [2.12, 1], [2.22, 0, 'in'], [2.26, 0.05, 'out'], [2.3, 0, 'in'], [2.4, 0], [2.49, 1, 'in'], [2.53, 0.94, 'out'], [2.57, 1, 'in'], [2.62, 1], [2.72, 0, 'in'], [2.76, 0.05, 'out'], [2.8, 0, 'in'],
      [3.56, 0], [3.66, 1, 'in'], [3.71, 0.94, 'out'], [3.76, 1, 'in']],
    bite: [[0, 1], [0.32, 1], [0.48, 0.14, 'io'], [0.58, 0.2, 'out'], [0.72, 0, 'in'], [1.9, 0],
      [1.96, 0.1, 'in'], [2.08, 1, 'lin'], [2.11, 0.95, 'out'], [2.14, 1, 'in'], [2.2, 0.25, 'in'], [2.26, 0, 'lin'], [2.4, 0], [2.46, 0.1, 'in'], [2.58, 1, 'lin'], [2.61, 0.95, 'out'], [2.64, 1, 'in'], [2.7, 0.25, 'in'], [2.76, 0, 'lin'],
      [3.58, 0], [3.7, 0.86, 'in'], [3.74, 0.8, 'out'], [3.86, 0.12, 'io'], [3.9, 0.16, 'out'], [4.02, 1, 'in'], [4.06, 0.95, 'out'], [4.1, 1, 'in']],
    latch: [[0, 0], [0.34, 0], [0.44, 1, 'out'], [4.02, 1], [4.16, 0, 'settle']],
    // the fan: the closed knife leaves the palm and rolls twice round the first two fingers; then the toss with one turn
    'knife.pos': [[0.82, [0, 0, 0]], [0.94, FAN, 'io'], [1.58, FAN], [1.7, [0, 0, 0], 'io'], [2.96, [0, 0, 0]], [3.04, [0, 0, -0.03], 'in'], [3.23, [0.004, -0.02, -0.25], 'out'], [3.42, [0, 0, 0], 'in']],
    'knife.spin': [[0.86, 0], [0.98, 0.3, 'in'], [1.5, 1.8, 'lin'], [1.64, 2.03, 'out'], [1.7, 2, 'io'], [3.02, 2], [3.42, 3, 'lin']],
    // (hands run 2: the index finger and the thumb hold the safe handle in every frame but the fan and the toss, when the
    // knife deliberately leaves the palm; the three outer fingers lift off, half open, only while the bite handle swings past
    // them: 0.32 to 0.74 (the close), 1.96 to 2.26 and 2.46 to 2.76 (the two opens and closes: in between, with the knife shut,
    // they close on it again), 3.9 to 4.02 (the snap open). It was: all four open right out from 1.96 to 2.84 s.)
    fingers: [[0, 1], [0.3, 1], [0.4, 0.35, 'out'], [0.74, 0.35], [0.82, 1, 'in'], [0.84, 1], [0.94, 0.4, 'out'], [1.58, 0.4], [1.7, 1, 'in'], [1.9, 1], [1.96, 0.35, 'out'], [2.24, 0.35], [2.31, 0.9, 'in'], [2.4, 0.9], [2.46, 0.35, 'out'], [2.76, 0.35], [2.84, 1, 'in'], [2.98, 1], [3.06, 0.3, 'out'], [3.36, 0.3], [3.44, 1, 'in'],
      [3.56, 0.9], [3.84, 0.9], [3.9, 0.35, 'out'], [4.02, 0.35], [4.1, 1, 'in']],
    index: [[0, 1], [0.3, 1], [0.4, 0.9, 'out'], [0.74, 0.9], [0.82, 1, 'in'], [0.84, 1], [0.94, 0.4, 'out'], [1.58, 0.4], [1.7, 1, 'in'], [1.9, 1], [1.96, 0.9, 'out'], [2.84, 0.9], [2.92, 1, 'in'], [2.98, 1], [3.06, 0.35, 'out'], [3.36, 0.35], [3.44, 1, 'in'],
      [3.56, 0.95], [3.84, 0.95], [3.9, 0.85, 'out'], [4.02, 0.85], [4.1, 1, 'in']],
    thumb: [[0, 1], [0.3, 1], [0.4, 0.9, 'out'], [0.76, 1, 'in'], [0.84, 1], [0.94, 0.5, 'out'], [1.58, 0.5], [1.72, 1, 'in'], [1.9, 1], [1.96, 0.9, 'out'], [2.84, 0.9], [2.9, 1, 'in'], [2.98, 1], [3.06, 0.4, 'out'], [3.36, 0.4], [3.46, 1, 'in'],
      [3.56, 0.9], [3.86, 0.9], [3.92, 0.85, 'out'], [4.0, 0.85], [4.08, 1, 'in']],
    'cam.rot': [[0, [0, 0, 0]], [0.3, [0.8, -0.5, 0], 'io'], [0.42, [0.3, -0.5, 0.2], 'in'], [0.82, [0.8, -0.5, 0], 'out'], [1.7, [0.8, -0.5, 0]], [1.98, [1.2, -0.5, -0.2], 'in'], [2.22, [0.4, -0.5, 0.2], 'io'], [2.48, [1.2, -0.5, -0.2], 'io'], [2.72, [0.4, -0.5, 0.2], 'io'],
      [2.9, [0.8, -0.5, 0], 'io'], [3.24, [1.8, -0.5, 0], 'io'], [3.44, [0.5, -0.5, 0], 'in'], [3.6, [0.8, -0.5, 0], 'out'], [4.03, [0.3, -0.4, 0.2], 'in'], [4.5, [0, 0, 0], 'out']],
    blur: [[1.0, 0], [1.1, 0.8, 'io'], [1.46, 0.8], [1.56, 0, 'io'], [3.08, 0], [3.14, 0.7, 'io'], [3.34, 0.7], [3.4, 0, 'io']],
  } };
  void flick;
  return A;
}

// HELD (wrist run, 4 Dec 2026): the Navy Knife, Machete, Hatchet and Butterfly Knife are held in front with the hand straight on
// with the forearm, which comes in from the lower right (arm.pole 1.6: the elbow out to the side): the knuckles up and out, the
// palm toward the other hand, the blade up out of the top of the fist. Each hand.rot was read off the posed arm with
// tools/tests/wristshots.js natural(id, -10, -25, -30): 10 degrees of extension, 25 toward the little finger (the blade tips
// forward), 30 of pronation (it leans in toward the middle of the screen). Before, the hand was rolled over against the forearm
// (the wrist wrung up to 180 degrees round): [42, 28, -8] and the like, with the blade out of the little-finger side.
export const MELEE_ANIMS = {
  navyknife: plain({ 'hand.pos': [0.16, -0.15, -0.4], 'hand.rot': [-18, 126, 147], 'arm.pole': 1.6 }, 1, 'stab'),
  machete: plain({ 'hand.pos': [0.17, -0.17, -0.4], 'hand.rot': [-16, 127, 144], 'arm.pole': 1.6 }, 1.12, 'chop'),
  hatchet: plain({ 'hand.pos': [0.17, -0.17, -0.4], 'hand.rot': [-16, 126, 144], 'arm.pole': 1.6 }, 1.1, 'chop', true),
  karambit: karambit(),
  butterfly: butterfly(),
};

// (melee run) no weapon draws its faint after-images any more: they lay over the hand and smeared it. Every animation's blur
// track is held at 0 (meleeview.js keeps the code, unused).
for (const W of Object.values(MELEE_ANIMS)) for (const k in W) if (W[k] && W[k].tracks) W[k].tracks.blur = [[0, 0]];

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
// The hand's turn is not blended number by number (three angles blended one by one can swing the hand the long way round
// between two holds that are far apart): each key's [pitch, yaw, roll] is made a quaternion, and the hand turns the
// short way from one key to the next, with the key's ease. -> [x, y, z, w]
const D2R = Math.PI / 180;
function quatOf(e, q) {   // [pitch, yaw, roll] degrees, applied yaw, then pitch, then roll (three.js Euler order 'YXZ')
  const x = e[0] * D2R / 2, y = e[1] * D2R / 2, z = e[2] * D2R / 2, c1 = Math.cos(x), c2 = Math.cos(y), c3 = Math.cos(z), s1 = Math.sin(x), s2 = Math.sin(y), s3 = Math.sin(z);
  q[0] = s1 * c2 * c3 + c1 * s2 * s3; q[1] = c1 * s2 * c3 - s1 * c2 * s3; q[2] = c1 * c2 * s3 - s1 * s2 * c3; q[3] = c1 * c2 * c3 + s1 * s2 * s3; return q;
}
const _qa = [0, 0, 0, 1], _qb = [0, 0, 0, 1];
function turnAt(keys, t, q) {
  if (t <= keys[0][0]) return quatOf(keys[0][1], q);
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]; if (t >= b[0]) continue;
    const a = keys[i - 1], u = (EASE[b[2]] || EASE.io)((t - a[0]) / (b[0] - a[0])), A = quatOf(a[1], _qa), B = quatOf(b[1], _qb);
    let d = A[0] * B[0] + A[1] * B[1] + A[2] * B[2] + A[3] * B[3]; const s = d < 0 ? -1 : 1; d = Math.min(1, Math.abs(d));
    const th = Math.acos(d), sn = Math.sin(th), wa = sn < 1e-5 ? 1 - u : Math.sin((1 - u) * th) / sn, wb = (sn < 1e-5 ? u : Math.sin(u * th) / sn) * s;
    for (let k = 0; k < 4; k++) q[k] = A[k] * wa + B[k] * wb;
    const n = Math.hypot(q[0], q[1], q[2], q[3]) || 1; for (let k = 0; k < 4; k++) q[k] /= n; return q;
  }
  return quatOf(keys[keys.length - 1][1], q);
}
/** the animation `name` of weapon `id`, or null. Names: equip, inspect, swing1, swing2, second, quick. */
export function animOf(id, name) { const W = MELEE_ANIMS[id]; return (W && W[name]) || null; }
/**
 * Every track of weapon `id` at `t` seconds into animation `name` (played over `len` seconds: left out, its own length).
 * name '' or 'idle' gives the held pose. -> out[channel] = number | [x, y, z], and out['hand.q'] = the hand's turn as a
 * quaternion [x, y, z, w] (the one to use: `hand.rot` beside it is the same keys blended angle by angle).
 */
export function sampleMelee(id, name, t, len, out = {}) {
  const W = MELEE_ANIMS[id] || MELEE_ANIMS.navyknife, A = name && name !== 'idle' ? W[name] : null, idle = W.idle || DEFAULTS;
  const tt = A ? Math.max(0, Math.min(A.len, len > 0 ? (t * A.len) / len : t)) : 0;
  for (const ch of CHANNELS) { const tr = A && A.tracks[ch]; out[ch] = tr ? trackAt(tr, tt) : idle[ch] !== undefined ? idle[ch] : DEFAULTS[ch]; }
  const hr = A && A.tracks['hand.rot'], q = out['hand.q'] || (out['hand.q'] = [0, 0, 0, 1]);
  if (hr) turnAt(hr, tt, q); else quatOf(out['hand.rot'], q);
  return out;
}
// ---- where the blade goes (the Karambit run; every weapon since the melee run): a weapon's blade tip in the hand's own frame (the frame of the hand.rot
// tracks, from the wrist), measured on the model as it sits in the first-person fist (tools/tests/meleeshots.js tipCheck).
// The strike's reach follows the tip's path (js/sim/soldier.js meleeLand): a weapon listed here hits what lies in the arc
// its tip sweeps through around the moment it lands, not a fixed cone ahead. (The Hatchet's is the heel of its edge.)
// PADS: how far the arc is widened either side (radians): the Machete and the Hatchet a little more, for their longer reach.
export const TIPS = {
  // (wrist run: the four held in the fist were turned half round in it, melee.js MOUNT.grip; their tips moved with them, the old
  // tips carried through the old and the new seat in the game: navyknife [-0.0222, -0.0793, -0.263] and so on)
  karambit: [-0.0175, -0.078, 0.114], navyknife: [-0.0218, -0.0793, 0.267], machete: [-0.0229, -0.0794, 0.4813],
  hatchet: [-0.0322, -0.172, 0.262], butterfly: [-0.0084, -0.0732, 0.2089],
};
export const PADS = { machete: 0.26, hatchet: 0.26 };
/** the blade tip of weapon `id` in animation `name` (its own seconds t0 .. t1, n samples), in the first-person camera's
 * frame (x right, y up, -z ahead, from the eyes) -> [[x, y, z], ...], or null for a weapon without a measured tip */
export function tipPath(id, name, t0, t1, n = 9, out = []) {
  const tip = TIPS[id]; if (!tip) return null; const P = {}; out.length = 0;
  for (let i = 0; i < n; i++) {
    sampleMelee(id, name, t0 + ((t1 - t0) * i) / Math.max(1, n - 1), 0, P); const q = P['hand.q'], p = P['hand.pos'], [x, y, z] = tip;
    // the tip turned by the hand's quaternion [qx, qy, qz, qw] (v + 2w(q x v) + 2 q x (q x v)), then moved to the wrist
    const cx = q[1] * z - q[2] * y, cy = q[2] * x - q[0] * z, cz = q[0] * y - q[1] * x, dx = q[1] * cz - q[2] * cy, dy = q[2] * cx - q[0] * cz, dz = q[0] * cy - q[1] * cx;
    out.push([p[0] + x + 2 * (q[3] * cx + dx), p[1] + y + 2 * (q[3] * cy + dy), p[2] + z + 2 * (q[3] * cz + dz)]);
  }
  return out;
}
/** the arc a strike sweeps: [from, to] bearings (radians, + to the right of straight ahead) of the tip between 80 ms before
 * the strike lands and 60 ms after, measured from where the tip rests in the held pose (the fist is held to the right of the
 * eyes, so the sweep is taken about straight ahead, not about the fist), widened by `pad` either side; null for a weapon
 * without a measured tip */
export function strikeArc(id, name, pad = PADS[id] ?? 0.2) {
  const A = animOf(id, name); if (!A || A.hit === undefined) return null;
  const path = tipPath(id, name, Math.max(0, A.hit - 0.08), Math.min(A.len, A.hit + 0.06)); if (!path) return null;
  const r = tipPath(id, '', 0, 0, 1)[0], b0 = Math.atan2(r[0], -r[2]);
  let a0 = Infinity, a1 = -Infinity; for (const p of path) { const b = Math.atan2(p[0], -p[2]) - b0; a0 = Math.min(a0, b); a1 = Math.max(a1, b); }
  return [a0 - pad, a1 + pad];
}
/** when in animation `name` the strike lands, as a share of its length (for the checks; the game's own timing is the config's) */
export function hitShare(id, name) { const A = animOf(id, name); return A && A.hit !== undefined ? A.hit / A.len : -1; }
