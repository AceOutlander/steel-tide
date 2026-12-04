// How a marine on foot moves: every number of the movement and of the third-person stride lives here (imports nothing).
// `placeholder: true` marks what the owner has not set. Read by js/sim/soldier.js (movement), js/sim/player.js (the
// first-person view) and js/units/v2/human.js (the figure's legs).

// ---- MOVEMENT (js/sim/soldier.js) ---------------------------------------------------------------------------------------------
// Speeds are the old ones (walk 2.6, crouch 1.4, swim 1.6 m/s, run = the marine's own `def.speed`, 6.2), times the gun's
// `move` (js/core/arsenal.js) and the aiming / shield factors. What is new is how fast he gets there: he speeds up and slows
// down over a short time (a little momentum), a heavier gun (move under 1) speeds up and slows down more lazily, and in the
// air he can hardly steer.
export const MOVE = {
  placeholder: true,
  accel: 16,          // m/s each second toward the wanted speed on the ground (0 to a walk in about 0.16 s)
  sprintAccel: 11,    // the same toward a run (0 to 6.2 m/s in about 0.55 s)
  decel: 13,          // m/s each second when the wanted speed is lower (a run comes to a stop in about 0.5 s)
  airAccel: 2.5,      // in the air: barely any steering
  swimAccel: 5,
  heavy: 1.6,         // a gun's `move` below 1 slows the speeding up and the slowing down by (1 - move) x this (the LMGs: about 0.77x)
  sprintOut: 0.24,    // seconds after a run before he can fire (the gun comes back up), the old number ...
  sprintOutHeavy: 1.5,// ... times 1 + (1 - move) x this for a heavier gun (the LMGs: about 0.29 s, the sniper rifle 0.32 s)
  crouchTime: 0.22,   // seconds for the eye to go from standing to crouched height (1.68 to 1.15 m) and back
  jumpAdd: 0.6,       // each jump widens the scatter by this share (on top of the old doubling of the moving scatter in the air) ...
  jumpMax: 1.5,       // ... up to this much (three quick jumps) ...
  jumpDecay: 0.8,     // ... and it dies away by this share each second on the ground (one jump is gone in 0.75 s)
};

// ---- THE THIRD-PERSON STRIDE (js/units/v2/human.js) ---------------------------------------------------------------------------
// While the figure walks, runs or crouch-walks its hips stay at one height and each foot is put down and kept still on the
// deck until it lifts: the legs reach the feet (two-bone reach) instead of swinging by the clock. The cadence follows the
// real speed: one full stride (both feet) covers (front + back) / stance metres. Per gait:
//   front: how far ahead of the hip a foot lands (m); back: how far behind it lifts (m); stance: the share of the stride a
//   foot is down; drop: how much lower the hips are than standing (m); lift: how high a foot swings (m); heel: how far the
//   heel rises before the foot lifts (m).
// Checked by tools/tests/moveshots.js gait(): the hips rise and fall under 1 cm and a planted foot slides under 10 cm/s.
export const GAIT = {
  placeholder: true,
  walk: { front: 0.38, back: 0.5, stance: 0.6, drop: 0.085, lift: 0.11, heel: 0.08 },
  run: { front: 0.4, back: 0.55, stance: 0.36, drop: 0.11, lift: 0.22, heel: 0.1 },
  crouchwalk: { front: 0.34, back: 0.34, stance: 0.66, drop: 0.36, lift: 0.09, heel: 0.04 },
  blend: 0.2,         // seconds to blend one gait (or standing) into another, as before
};
