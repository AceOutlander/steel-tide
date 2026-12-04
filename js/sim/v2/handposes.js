// The first-person hands' named poses, as data (imports nothing). Every finger joint of the arm model built by
// tools/people/fparms.py and drawn by js/units/v2/fparms.js: three bones a finger, the thumb's three, and the palm's cup.
//
// A pose, written for the RIGHT hand in degrees (the left is its mirror image):
//   idx, mid, rng, pnk   [knuckle, middle joint, end joint, spread]: how far each joint is bent toward the palm (0 = the
//                        finger straight along the hand), and the finger's sideways lean at the knuckle (+ = toward the thumb)
//   th                   the thumb's three joints, each [x, y, z]: the base joint (y swings it across the palm, z folds it
//                        in), the middle and the end joint
//   cup                  how far the little-finger side of the palm folds in
// handPose(name) gives it as HAND_N radians: fingers 4 x 4, thumb 3 x 3, cup. PARTS says which numbers are the index
// finger, the other fingers (with the cup) and the thumb, so a melee animation's `index`, `fingers` and `thumb` tracks
// (js/sim/v2/meleeanim.js) each open and close their own part.
// The finger angles of each hold were FITTED onto its own handle in the game (tools/tests/handshots.js `fit`: each joint closed
// until its finger bone touches the weapon), so they differ hold by hold: do not copy one hold's numbers to another.
// gunHands(id, pistol, under) names the three poses a gun asks for; MELEE_HANDS the hold of each melee weapon.
export const HAND_POSES = {
  // empty hands
  open: { idx: [4, 6, 4, 4], mid: [4, 6, 4, 0], rng: [5, 7, 5, -3], pnk: [6, 8, 5, -7], th: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], cup: 0 },
  relaxed: { idx: [18, 26, 14, 2], mid: [24, 32, 18, 0], rng: [29, 36, 20, -2], pnk: [33, 38, 22, -5], th: [[-12, 12, -4], [0, 0, -12], [0, 0, -10]], cup: 6 },
  fist: { idx: [82, 98, 62, 0], mid: [86, 100, 64, 0], rng: [88, 100, 64, 0], pnk: [90, 98, 62, 0], th: [[-20, 56, -26], [-6, 0, -48], [0, 0, -52]], cup: 12 },
  // a rifle's pistol grip: three fingers round it, the index finger straight along the receiver; `trigger` brings it in.
  // (hands run 2: the straight index finger laid ON the side of the lower receiver, not 17 mm inside it, and the thumb round
  // the other side of the grip, both measured with tools/tests/hands2.js triggerFit / thumbFit; the same on the MP5 and the MPX)
  rifleGrip: { idx: [0, 4, 2, -15], mid: [70, 88, 50, 0], rng: [74, 90, 52, 0], pnk: [78, 90, 52, 0], th: [[50, 130, 0], [0, 0, -40], [0, 0, -40]], cup: 10 },
  rifleTrigger: { idx: [36, 64, 30, 2], mid: [70, 88, 50, 0], rng: [74, 90, 52, 0], pnk: [78, 90, 52, 0], th: [[50, 130, 0], [0, 0, -40], [0, 0, -40]], cup: 10 },
  // the support hand: under a rifle's handguard (a wide, flat-bottomed tube), under the AUG's short fore-end (`foregrip`: its model has no folding grip), round a
  // vertical grip, and laid along an angled grip
  handguard: { idx: [58, 4, 58, 3], mid: [72, 16, 58, 0], rng: [78, 8, 62, -1], pnk: [86, 4, 20, -3], th: [[-35, 0, 10], [0, 0, -25], [0, 0, -20]], cup: 8 },
  foregrip: { idx: [80, 18, 40, 0], mid: [80, 44, 36, 0], rng: [80, 56, 30, 0], pnk: [80, 48, 30, 0], th: [[-35, 0, 10], [0, 0, -25], [0, 0, -20]], cup: 11 },
  vgrip: { idx: [72, 90, 52, 0], mid: [76, 92, 54, 0], rng: [78, 94, 54, 0], pnk: [82, 94, 54, 0], th: [[-20, 56, -26], [-6, 0, -48], [0, 0, -52]], cup: 12 },
  agrip: { idx: [72, 4, 18, 2], mid: [84, 14, 8, 0], rng: [86, 10, 8, -1], pnk: [80, 16, 8, -3], th: [[-18, 14, 0], [0, 0, -10], [0, 0, -8]], cup: 7 },
  // the submachine guns. The support hand of each was fitted under its own fore-end (tools/tests/handshots.js fit('mp5'),
  // fit('mpx')). The firing hand: fit() cannot close a hand on a pistol grip under a receiver (it stops on the receiver at
  // once, on the M4A1 too), so each takes the rifle grip's numbers, which were set on the same grip shape (the MPX's grip
  // is the M4A1's outline; the MP5's is 8 mm longer front to back, and its wrist sits 8 mm further back: guns.js
  // MODELS.mp5.file.wristR), and was looked at in handshots.close('...', ['mp5R', 'mpxR']).
  mp5Grip: { idx: [0, 4, 2, -15], mid: [70, 88, 50, 0], rng: [74, 90, 52, 0], pnk: [78, 90, 52, 0], th: [[50, 130, 0], [0, 0, -40], [0, 0, -40]], cup: 10 },
  mp5Trigger: { idx: [36, 64, 30, 2], mid: [70, 88, 50, 0], rng: [74, 90, 52, 0], pnk: [78, 90, 52, 0], th: [[50, 130, 0], [0, 0, -40], [0, 0, -40]], cup: 10 },
  mp5Guard: { idx: [60, 42, 10, 3], mid: [86, 18, 22, 0], rng: [80, 34, 0, -1], pnk: [86, 0, 34, -3], th: [[-35, 0, 10], [0, 0, 0], [0, 0, 0]], cup: 8 },
  mpxGrip: { idx: [0, 4, 2, -15], mid: [70, 88, 50, 0], rng: [74, 90, 52, 0], pnk: [78, 90, 52, 0], th: [[50, 130, 0], [0, 0, -40], [0, 0, -40]], cup: 10 },
  mpxTrigger: { idx: [36, 64, 30, 2], mid: [70, 88, 50, 0], rng: [74, 90, 52, 0], pnk: [78, 90, 52, 0], th: [[50, 130, 0], [0, 0, -40], [0, 0, -40]], cup: 10 },
  mpxGuard: { idx: [56, 30, 24, 3], mid: [84, 4, 42, 0], rng: [84, 10, 6, -1], pnk: [80, 8, 12, -3], th: [[-35, 0, 10], [0, 0, 0], [0, 0, 0]], cup: 8 },
  // a pistol in two hands: the firing hand, its index finger along the frame until a shot; the support hand wrapped over it.
  // (hands run 2: the firing hand's fingers wrapped round the grip and its thumb round the other side, measured: hands2.js
  // wrapFit / thumbFit / triggerFit; before, the thumb cut 11 mm into the frame and the little finger 13 mm into the grip)
  pistolGrip: { idx: [12, 10, 6, -10], mid: [57, 72, 52, 0], rng: [43, 68, 54, 0], pnk: [29, 50, 41, 0], th: [[50, 130, -40], [0, 0, -10], [0, 0, -10]], cup: 10 },
  pistolTrigger: { idx: [34, 66, 28, 2], mid: [57, 72, 52, 0], rng: [43, 68, 54, 0], pnk: [29, 50, 41, 0], th: [[50, 130, -40], [0, 0, -10], [0, 0, -10]], cup: 10 },
  pistolSupport: { idx: [60, 76, 44, 0], mid: [63, 78, 46, 0], rng: [66, 80, 46, 0], pnk: [68, 80, 46, 0], th: [[-35, 0, 14], [0, 0, -6], [0, 0, -4]], cup: 9 },
  // the machine pistols, held as pistols. The firing hand's middle and ring fingers were closed onto each gun's own grip
  // (tools/tests/handshots.js fit('tec9R'), fit('mac11R'), with the index finger and thumb left as the pistol's): the TEC-9's
  // small oval grip, the MAC-11's deep box. The little finger keeps a hand-set curl, as the pistol's does (fit() leaves it
  // too open on every pistol grip). The support hand is the pistol's (it wraps the firing hand, not the gun).
  tec9Grip: { idx: [18, 10, 6, -15], mid: [56, 90, 10, 0], rng: [46, 80, 22, 0], pnk: [30, 64, 38, 0], th: [[-35, 0, 14], [0, 0, -6], [0, 0, -4]], cup: 10 },
  tec9Trigger: { idx: [34, 66, 28, 2], mid: [56, 90, 10, 0], rng: [46, 80, 22, 0], pnk: [30, 64, 38, 0], th: [[-35, 0, 14], [0, 0, -6], [0, 0, -4]], cup: 10 },
  mac11Grip: { idx: [12, 10, 6, -10], mid: [54, 88, 6, 0], rng: [32, 86, 4, 0], pnk: [34, 76, 20, 0], th: [[-35, 0, 14], [0, 0, -6], [0, 0, -4]], cup: 10 },
  mac11Trigger: { idx: [34, 66, 28, 2], mid: [54, 88, 6, 0], rng: [32, 86, 4, 0], pnk: [34, 76, 20, 0], th: [[-35, 0, 14], [0, 0, -6], [0, 0, -4]], cup: 10 },
  // the left hand on other things: a magazine being changed, a shield's handle
  magazine: { idx: [48, 60, 34, 2], mid: [52, 62, 36, 0], rng: [56, 64, 36, 0], pnk: [60, 64, 36, -2], th: [[-10, 30, -10], [0, 0, -20], [0, 0, -16]], cup: 8 },
  shieldHeavy: { idx: [74, 92, 54, 0], mid: [78, 94, 56, 0], rng: [80, 94, 56, 0], pnk: [84, 94, 56, 0], th: [[-20, 56, -26], [-6, 0, -48], [0, 0, -52]], cup: 12 },
  shieldTactical: { idx: [69, 87, 49, 0], mid: [73, 89, 51, 0], rng: [75, 91, 51, 0], pnk: [79, 91, 51, 0], th: [[-20, 40, -26], [-6, 0, -68], [0, 0, -72]], cup: 11 },   // hands run 3: on the horizontal bar, measured (pads 1-4 mm)
  // melee weapons (hands run 2: all four fingers wrapped round the handle, every joint bending, and the thumb over the fingers,
  // fitted with tools/tests/hands2.js wrapFit / thumbFit, the handles seated in the palm: MOUNT.seat in melee.js; the Karambit
  // keeps its fingers until it is re-seated, only its thumb is new): a hammer grip sized to each handle; the Karambit's index finger goes through the ring; the Butterfly
  // Knife's two thin handles are held more lightly. (The Karambit's wide handle stands 2 cm off the palm, in the plane of its ring:
  // the three outer fingers close as a fist all the same, because that is what reads as a grip in first person; they cut
  // into the handle inside the fist, out of sight. Laying them straight down its back looked like an open hand held up.
  // A clean fist needs the knife re-seated in the palm.)
  navyknife: { idx: [67, 75, 52, 0], mid: [71, 80, 55, 0], rng: [65, 73, 51, 0], pnk: [29, 72, 63, 0], th: [[40, 115, -10], [0, 0, -15], [0, 0, -15]], cup: 12 },
  machete: { idx: [63, 77, 55, 0], mid: [71, 80, 55, 0], rng: [65, 75, 53, 0], pnk: [29, 70, 61, 0], th: [[70, 130, -25], [0, 0, -30], [0, 0, -30]], cup: 11 },
  hatchet: { idx: [69, 79, 56, 0], mid: [73, 82, 57, 0], rng: [69, 77, 54, 0], pnk: [29, 76, 67, 0], th: [[40, 115, -10], [0, 0, -30], [0, 0, -30]], cup: 11 },
  karambit: { idx: [60, 66, 36, 0], mid: [79, 92, 65, 0], rng: [73, 82, 57, 0], pnk: [53, 79, 61, 0], th: [[55, 135, -10], [0, 0, -15], [0, 0, -15]], cup: 12 },   // (Karambit run: the reverse grip, measured: pads 2-3 mm)
  butterfly: { idx: [79, 88, 62, 0], mid: [81, 91, 63, 0], rng: [77, 86, 60, 0], pnk: [49, 91, 74, 0], th: [[55, 130, 5], [0, 0, -60], [0, 0, -60]], cup: 12 },
};
export const HAND_N = 26, FINGERS = ['idx', 'mid', 'rng', 'pnk'];
/** which of the HAND_N numbers each part owns: [from, to) pairs */
export const PARTS = { all: [0, 26], index: [0, 4], fingers: [4, 16, 25, 26], thumb: [16, 25] };
const D2R = Math.PI / 180, CACHE = {};
/** a named pose as HAND_N radians (the right hand's; unknown names give `relaxed`) */
export function handPose(name) {
  let a = CACHE[name]; if (a) return a;
  const P = HAND_POSES[name] || HAND_POSES.relaxed; a = new Float32Array(HAND_N);
  FINGERS.forEach((f, i) => { for (let j = 0; j < 4; j++) a[i * 4 + j] = P[f][j] * D2R; });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a[16 + i * 3 + j] = P.th[i][j] * D2R;
  a[25] = P.cup * D2R; return (CACHE[name] = a);
}
const PISTOLS = { R: 'pistolGrip', fire: 'pistolTrigger', L: 'pistolSupport' };
// a sidearm whose own grip the firing hand was fitted to (the machine pistols)
const PISTOL_BY = { tec9: { R: 'tec9Grip', fire: 'tec9Trigger', L: 'pistolSupport' }, mac11: { R: 'mac11Grip', fire: 'mac11Trigger', L: 'pistolSupport' } };
const SUPPORT = { m4a1: 'handguard', aug: 'foregrip', mp5: 'mp5Guard', mpx: 'mpxGuard' };
// a gun whose own grip the firing hand was fitted to: [the hold, the same with the finger on the trigger]
const FIRING = { mp5: ['mp5Grip', 'mp5Trigger'], mpx: ['mpxGrip', 'mpxTrigger'] };
/** the poses a gun asks for: { R (firing hand), fire (the same with the finger on the trigger), L (support hand) } */
export function gunHands(id, pistol, under) {
  if (pistol) return PISTOL_BY[id] || PISTOLS;
  const F = FIRING[id] || ['rifleGrip', 'rifleTrigger'];
  return { R: F[0], fire: F[1], L: under === 'vgrip' ? 'vgrip' : under === 'agrip' ? 'agrip' : SUPPORT[id] || 'handguard' };
}
export const MELEE_HANDS = { navyknife: 'navyknife', machete: 'machete', hatchet: 'hatchet', karambit: 'karambit', butterfly: 'butterfly' };
export const SHIELD_HANDS = { heavy: 'shieldHeavy', tactical: 'shieldTactical' };

// THE WRIST (wrist run, 4 Dec 2026): how far a hand may turn against its own forearm. js/units/v2/human.js armIK splits the
// turn a pose asks of the hand into a twist about the forearm (the roll: palm up / palm down) and a swing (the wrist's bend
// and its sideways turn). The roll is carried by the FOREARM, never by the wrist joint; the elbow first swings round (up to
// `swivel`) where that brings the wrist back inside its range, and what is still beyond it is held at the limit.
//   bend      flexion (toward the palm) and extension, either way, degrees
//   side      toward the thumb and toward the little finger, either way, degrees
//   pron, sup the forearm's roll from the neutral (the palm toward the body, as the arm hangs): palm down / palm up, degrees
//   swivel    how far the elbow may swing round about the shoulder-wrist line from where the pose puts it, degrees
//   share3p   a figure without twist bones (the body seen from outside): the share of the roll the forearm bone takes
//   stick     how strongly the elbow keeps to where it was the frame before (a degree of its move squared, against a degree
//             of the wrist beyond its range squared): no jump from one side to the other while a pose blends
//   palm      the middle of the right palm in the hand's frame (m; the left is its mirror): a hand held back inside its range turns
//             about it, the wrist moving, so the palm stays on the handle it holds
//   twist     the first-person arm model's twist bones (js/units/v2/fparms.js tw1 near the elbow, tw2 at the cuff): their share
//             of the roll; tw2 takes all of it, so the cuff turns with the hand and the glove never pinches at the wrist
// Every number is an invented, sensible value (placeholder: true) until the owner sets it.
export const WRIST = { bend: 70, side: 25, pron: 90, sup: 90, swivel: 80, stick: 0.03, palm: [-0.022, -0.075, 0], share3p: 0.7, twist: [0.5, 1], placeholder: true };
