// THE ARSENAL: every number, name, price and unlock for the marines' guns, attachments, reticle colours, shields and
// melee weapons.
// This is the ONE file to edit. Nothing else in the game holds a weapon stat, a weapon name or a weapon price.
// It imports nothing (so the checks and, later, the server can read the same file).
//
// HOW TO CHANGE THINGS
//   Rename a gun ............ change its `name` line in GUNS (one line). Update TRADEMARKS below if the new name is a made-up one.
//   Retune a gun ............ change its `stats` line. The units are written beside STAT_HELP.
//   Change a price .......... `unlock: { credits: N, ... }` on the gun or the attachment.
//   Change a challenge ...... `unlock: { challenge: { kind, n, text } }`. Either the Credits OR the challenge unlocks the item.
//   Switch a gun on ......... `ready: true` once its model and its feel are done. A gun with `ready: false` is hidden everywhere.
//   `placeholder: true` ..... the owner has not set this price / challenge / stat line yet: it is an invented, sensible value.
//
// Words used below
//   nation: 'extro' | 'aethia' | 'both'.   slot: 'main' (carried as the main gun) | 'side' (the sidearm).
//   class: 'rifle' | 'pistol' | 'smg' | 'mpistol' | 'lmg' | 'dmr' | 'sniper'.
//   Challenge kinds (counted from real battle kills by the player, kept in the save):
//     'kills' kills with this gun · 'life' kills with this gun in one life · 'hip' hip-fire kills · 'ads' aimed kills ·
//     'long' kills from `m` metres or more. `with: '<gun id>'` counts another gun's kills (needed for a gun that is not
//     owned yet); `with: 'any'` counts every gun.

// Real-world names used as display names. No logo or brand mark is drawn on any model. The owner decides whether to rename.
export const TRADEMARKS = [
  'M4A1', 'AUG A3', 'USP .45', 'Glock 17', 'MP5', 'MPX', 'TEC-9', 'MAC-11', 'M249', 'RPK', '417', 'Dragunov',
  'ACOG' /* sight name */, 'Cobra' /* sight name */,
];

// stats, in order of the keys:
export const STAT_HELP = {
  dmg: 'damage a round does at close range (a marine has 100 health)',
  rof: 'rounds a second while the trigger is held (auto: false = one round a press, at most this fast)',
  mag: 'rounds in a magazine',
  reload: 'seconds to change the magazine',
  range: '[full damage out to this many metres, falls off to here, the share of damage left there]. A round flies 1.5x the far figure.',
  hip: 'scatter firing from the hip, thousandths of a radian (1 = 10 cm at 100 m)',
  ads: 'scatter aiming down the sight, same unit',
  recoil: 'degrees the muzzle climbs per round',
  aim: 'seconds to bring the sight up',
  move: 'walking and running speed with this gun in hand (1 = normal)',
  noise: 'metres within which computer-controlled marines notice a shot',
  vel: 'muzzle velocity, metres a second',
};

// ---- GUNS ---------------------------------------------------------------------------------------------------------------------
// slots: which attachments fit which slot. defaults: what a new gun wears ({} = iron sights and nothing else).
// none: what an empty slot is called. noEmpty: slots that must hold something.
const RIFLE_SLOTS = { sight: ['holo', 'acog', 'scope3'], under: ['vgrip', 'agrip', 'laser', 'light'], muzzle: ['fhider', 'supp', 'brake'] };
const PISTOL_SLOTS = { sight: ['cobra', 'reflex'], under: ['laser', 'light'], muzzle: ['supp', 'brake'] };
const SMG_SLOTS = { sight: ['cobra', 'reflex', 'holo'], under: ['vgrip', 'agrip', 'laser', 'light'], muzzle: ['fhider', 'supp', 'brake'], stock: ['collapsed'] };
const LMG_SLOTS = { sight: ['holo', 'acog'], under: ['bipod', 'vgrip'], muzzle: ['fhider', 'brake'], mag: ['extmag'] };
const DMR_SLOTS = { sight: ['scope4', 'acog'], under: ['bipod', 'laser'], muzzle: ['fhider', 'supp', 'brake'], cheek: ['cheekrest'] };

export const GUNS = [
  // ---- the four default guns: owned from the start, fully playable -----------------------------------------------------------
  { id: 'm4a1', name: 'M4A1', nation: 'extro', class: 'rifle', slot: 'main', auto: true, ready: true, price: 0, unlock: null,
    desc: 'Extro\'s service carbine. Fast firing and steady at range.',
    stats: { dmg: 16, rof: 9, mag: 30, reload: 2.2, range: [120, 400, 0.6], hip: 18, ads: 2.6, recoil: 0.5, aim: 0.24, move: 1, noise: 400, vel: 800 },
    slots: RIFLE_SLOTS, defaults: {} },
  { id: 'aug', name: 'AUG A3', nation: 'aethia', class: 'rifle', slot: 'main', auto: true, ready: true, price: 0, unlock: null,
    desc: 'Aethia\'s bullpup rifle. Harder hitting and handy from the hip; a slower magazine change.',
    stats: { dmg: 18, rof: 8, mag: 30, reload: 2.5, range: [110, 380, 0.6], hip: 15, ads: 2.9, recoil: 0.56, aim: 0.22, move: 1, noise: 400, vel: 800 },
    slots: RIFLE_SLOTS, defaults: {} },
  { id: 'usp45', name: 'USP .45', nation: 'extro', class: 'pistol', slot: 'side', auto: false, ready: true, price: 0, unlock: null,
    desc: 'Extro\'s sidearm. A heavy round and twelve of them.',
    stats: { dmg: 24, rof: 4.5, mag: 12, reload: 1.6, range: [25, 80, 0.5], hip: 13, ads: 5, recoil: 1.1, aim: 0.14, move: 1.05, noise: 260, vel: 300 },
    slots: PISTOL_SLOTS, defaults: {} },
  { id: 'glock17', name: 'Glock 17', nation: 'aethia', class: 'pistol', slot: 'side', auto: false, ready: true, price: 0, unlock: null,
    desc: 'Aethia\'s sidearm. Lighter rounds, seventeen of them, and quick back on target.',
    stats: { dmg: 19, rof: 5.7, mag: 17, reload: 1.5, range: [22, 75, 0.5], hip: 12, ads: 5.5, recoil: 0.85, aim: 0.13, move: 1.05, noise: 250, vel: 360 },
    slots: PISTOL_SLOTS, defaults: {} },

  // ---- buyable guns: SIDEGRADES (different, never stronger overall). Not built yet: ready: false hides them everywhere. --------
  // Every price, challenge and stat line from here down is a placeholder, except the sniper's 4,999.
  { id: 'mp5', name: 'MP5', nation: 'extro', class: 'smg', slot: 'main', auto: true, ready: false, placeholder: true,
    desc: 'Submachine gun. Quick and light at close quarters, weak at range.',
    stats: { dmg: 13, rof: 12, mag: 30, reload: 2.0, range: [40, 160, 0.5], hip: 12, ads: 4, recoil: 0.38, aim: 0.17, move: 1.06, noise: 320, vel: 400 },
    slots: SMG_SLOTS, defaults: {}, none: { stock: 'Stock extended' },
    unlock: { credits: 12000, challenge: { kind: 'hip', n: 60, with: 'm4a1', text: 'Get 60 hip-fire kills with the M4A1' }, placeholder: true } },
  { id: 'mpx', name: 'MPX', nation: 'aethia', class: 'smg', slot: 'main', auto: true, ready: false, placeholder: true,
    desc: 'Submachine gun. Quick and light at close quarters, weak at range.',
    stats: { dmg: 12, rof: 13, mag: 30, reload: 1.9, range: [40, 150, 0.5], hip: 12, ads: 4.2, recoil: 0.36, aim: 0.16, move: 1.06, noise: 320, vel: 400 },
    slots: SMG_SLOTS, defaults: {}, none: { stock: 'Stock extended' },
    unlock: { credits: 12000, challenge: { kind: 'hip', n: 60, with: 'aug', text: 'Get 60 hip-fire kills with the AUG A3' }, placeholder: true } },
  { id: 'tec9', name: 'TEC-9', nation: 'extro', class: 'mpistol', slot: 'side', auto: true, ready: false, placeholder: true,
    desc: 'Machine pistol. A burst of fire from the sidearm holster; it climbs and scatters.',
    stats: { dmg: 13, rof: 11, mag: 20, reload: 1.9, range: [15, 60, 0.45], hip: 20, ads: 8, recoil: 1.0, aim: 0.16, move: 1.03, noise: 280, vel: 360 },
    slots: { sight: ['cobra', 'reflex'], under: ['laser', 'light'] }, defaults: {},
    unlock: { credits: 8000, challenge: { kind: 'kills', n: 40, with: 'usp45', text: 'Get 40 kills with the USP .45' }, placeholder: true } },
  { id: 'mac11', name: 'MAC-11', nation: 'aethia', class: 'mpistol', slot: 'side', auto: true, ready: false, placeholder: true,
    desc: 'Machine pistol. A burst of fire from the sidearm holster; it climbs and scatters.',
    stats: { dmg: 11, rof: 14, mag: 24, reload: 1.8, range: [14, 55, 0.45], hip: 22, ads: 9, recoil: 1.1, aim: 0.16, move: 1.03, noise: 280, vel: 320 },
    slots: { sight: ['cobra', 'reflex', 'holo'], under: ['laser', 'light'], muzzle: ['supp', 'brake'], stock: ['wirestock'] }, defaults: {}, none: { stock: 'No stock' },
    unlock: { credits: 8000, challenge: { kind: 'kills', n: 40, with: 'glock17', text: 'Get 40 kills with the Glock 17' }, placeholder: true } },
  { id: 'm249', name: 'M249', nation: 'extro', class: 'lmg', slot: 'main', auto: true, ready: false, placeholder: true,
    desc: 'Light machine gun. A long belt and a long reach; heavy, slow to aim and slow to reload.',
    stats: { dmg: 17, rof: 12, mag: 100, reload: 5.5, range: [150, 500, 0.6], hip: 30, ads: 4.5, recoil: 0.6, aim: 0.42, move: 0.85, noise: 480, vel: 850 },
    slots: LMG_SLOTS, defaults: { under: 'bipod' }, none: { mag: 'Standard belt' },
    unlock: { credits: 20000, challenge: { kind: 'life', n: 8, with: 'm4a1', text: 'Get 8 kills in one life with the M4A1' }, placeholder: true } },
  { id: 'rpk', name: 'RPK', nation: 'aethia', class: 'lmg', slot: 'main', auto: true, ready: false, placeholder: true,
    desc: 'Light machine gun with a drum magazine. A long reach; heavy, slow to aim and slow to reload.',
    stats: { dmg: 19, rof: 10, mag: 75, reload: 4.6, range: [150, 480, 0.6], hip: 28, ads: 4.8, recoil: 0.68, aim: 0.38, move: 0.87, noise: 480, vel: 800 },
    slots: LMG_SLOTS, defaults: { under: 'bipod' }, none: { mag: 'Standard drum' },
    unlock: { credits: 20000, challenge: { kind: 'life', n: 8, with: 'aug', text: 'Get 8 kills in one life with the AUG A3' }, placeholder: true } },
  { id: 'hk417', name: '417', nation: 'extro', class: 'dmr', slot: 'main', auto: false, ready: false, placeholder: true,
    desc: 'Marksman rifle with a built-in 4x scope. One careful round at a time.',
    stats: { dmg: 48, rof: 3.2, mag: 20, reload: 2.8, range: [300, 800, 0.7], hip: 34, ads: 1.2, recoil: 1.5, aim: 0.36, move: 0.94, noise: 520, vel: 880 },
    slots: DMR_SLOTS, defaults: { sight: 'scope4' }, noEmpty: ['sight'], none: { cheek: 'No cheek rest' },
    unlock: { credits: 25000, challenge: { kind: 'long', n: 50, m: 120, with: 'm4a1', text: 'Get 50 kills from 120 m or more with the M4A1' }, placeholder: true } },
  { id: 'dragunov', name: 'Dragunov', nation: 'aethia', class: 'dmr', slot: 'main', auto: false, ready: false, placeholder: true,
    desc: 'Marksman rifle with a built-in 4x scope. One careful round at a time.',
    stats: { dmg: 52, rof: 2.8, mag: 10, reload: 2.9, range: [300, 820, 0.7], hip: 36, ads: 1.3, recoil: 1.7, aim: 0.38, move: 0.94, noise: 520, vel: 830 },
    slots: DMR_SLOTS, defaults: { sight: 'scope4' }, noEmpty: ['sight'], none: { cheek: 'No cheek rest' },
    unlock: { credits: 25000, challenge: { kind: 'long', n: 50, m: 120, with: 'aug', text: 'Get 50 kills from 120 m or more with the AUG A3' }, placeholder: true } },
  // The sniper: 4,999 is the owner's price. Its name, challenge and stats are placeholders. (The owner's brief describes the
  // model; its 6x / 12x scope, breath hold, bullet drop and damage to light vehicles come in a later run.)
  { id: 'amr50', name: 'AMR .50', nation: 'both', class: 'sniper', slot: 'main', auto: false, ready: false, placeholder: true,
    desc: 'Heavy semi-automatic anti-materiel rifle. One round stops a marine; very slow, very loud.',
    stats: { dmg: 220, rof: 0.9, mag: 10, reload: 4.2, range: [900, 1800, 0.8], hip: 70, ads: 0.5, recoil: 4.5, aim: 0.55, move: 0.78, noise: 900, vel: 850 },
    slots: { sight: ['scope612'], under: ['bipod'], muzzle: ['brake', 'supp'] }, defaults: { sight: 'scope612', under: 'bipod', muzzle: 'brake' }, noEmpty: ['sight'],
    unlock: { credits: 4999, challenge: { kind: 'long', n: 100, m: 150, with: 'any', text: 'Get 100 kills from 150 m or more with any gun', placeholder: true } } },
];

// ---- ATTACHMENTS -----------------------------------------------------------------------------------------------------------------
// Every attachment that helps one thing costs another a little (`mul` multiplies a stat; under 1 is smaller).
//   zoom: the sight's magnification.   suppress: quiet report, no flash on enemy radar.   laser / light: what it switches on.
//   reveal: how far the shooter's muzzle flash shows on enemy radar (x the gun's own).   seen: how much further computer-
//   controlled marines spot the carrier (the laser's beam; the flashlight's own figure is LIGHT.seen, while it is on).
// An unlock is per gun (ATTACHMENTS_PER_GUN below): "kills" in a challenge are kills with the gun the part is for.
// Every credits figure and every challenge here is a PLACEHOLDER (the owner has not priced attachments yet).
const P = true; // short for placeholder: true
export const ATTACHMENTS = [
  // sights
  { id: 'holo', name: '1x Holographic', slot: 'sight', zoom: 1, mul: { ads: 0.88, aim: 1.06 },
    good: 'A clear circle-and-dot: tighter aimed fire', cost: 'Slightly slower to bring up',
    unlock: { credits: 1500, challenge: { kind: 'kills', n: 25, text: 'Get 25 kills with this gun' }, placeholder: P } },
  { id: 'acog', name: '1.5x ACOG', slot: 'sight', zoom: 1.5, mul: { ads: 0.78, aim: 1.16, hip: 1.05 },
    good: '1.5x magnification: steadier at range', cost: 'Slower to bring up, a little worse from the hip',
    unlock: { credits: 2500, challenge: { kind: 'ads', n: 20, text: 'Get 20 aimed kills with this gun' }, placeholder: P } },
  { id: 'scope3', name: '3x Telescopic', slot: 'sight', zoom: 3, mul: { ads: 0.62, aim: 1.38, hip: 1.15, move: 0.98 },
    good: '3x magnification: the most precise aimed fire', cost: 'Slow to bring up, worse from the hip, a little heavier',
    unlock: { credits: 3500, challenge: { kind: 'long', n: 10, m: 80, text: 'Get 10 kills from 80 m or more with this gun' }, placeholder: P } },
  { id: 'cobra', name: '1x Cobra', slot: 'sight', zoom: 1, mul: { ads: 0.86, aim: 1.1 },
    good: 'A wide open window: tighter aimed fire', cost: 'Slower to bring up',
    unlock: { credits: 1000, challenge: { kind: 'kills', n: 12, text: 'Get 12 kills with this gun' }, placeholder: P } },
  { id: 'reflex', name: '1x Reflex', slot: 'sight', zoom: 1, mul: { ads: 0.92, aim: 1.03 },
    good: 'A small dot sight: a little tighter aimed fire', cost: 'A touch slower to bring up',
    unlock: { credits: 1500, challenge: { kind: 'ads', n: 8, text: 'Get 8 aimed kills with this gun' }, placeholder: P } },
  { id: 'scope4', name: '4x Marksman Scope', slot: 'sight', zoom: 4, mul: {}, good: 'Built in', cost: '', unlock: null },
  { id: 'scope612', name: '6x / 12x Scope', slot: 'sight', zoom: 6, zoom2: 12, mul: {}, good: 'Built in', cost: '', unlock: null },
  // under the barrel
  { id: 'vgrip', name: 'Vertical Grip', slot: 'under', mul: { recoil: 0.8, aim: 1.08 },
    good: 'Much less recoil', cost: 'Slower to bring the sight up',
    unlock: { credits: 1500, challenge: { kind: 'kills', n: 30, text: 'Get 30 kills with this gun' }, placeholder: P } },
  { id: 'agrip', name: 'Angled Grip', slot: 'under', mul: { recoil: 0.9, aim: 0.92, hip: 1.08 },
    good: 'Less recoil and a faster sight', cost: 'Worse from the hip',
    unlock: { credits: 2000, challenge: { kind: 'life', n: 4, text: 'Get 4 kills in one life with this gun' }, placeholder: P } },
  { id: 'laser', name: 'Laser', slot: 'under', laser: true, mul: { hip: 0.68 }, seen: 1.25,
    good: 'A visible dot: much tighter hip fire', cost: 'The beam shows: computer-controlled marines spot you from further away',
    unlock: { credits: 2000, challenge: { kind: 'hip', n: 12, text: 'Get 12 hip-fire kills with this gun' }, placeholder: P } },
  { id: 'light', name: 'Flashlight', slot: 'under', light: true, mul: { aim: 1.04 },
    good: 'Lights dark interiors: it also dazzles computer-controlled marines it shines on up close', cost: 'A little slower to aim; while it is on you are spotted from further away',
    unlock: { credits: 1000, challenge: { kind: 'kills', n: 10, text: 'Get 10 kills with this gun' }, placeholder: P } },
  { id: 'bipod', name: 'Bipod', slot: 'under', mul: { recoil: 0.85, aim: 1.1 }, crouch: { recoil: 0.6, ads: 0.75 },
    good: 'Less recoil, much less when crouched', cost: 'Slower to bring the sight up',
    unlock: { credits: 2000, challenge: { kind: 'ads', n: 25, text: 'Get 25 aimed kills with this gun' }, placeholder: P } },
  // on the muzzle
  { id: 'fhider', name: 'Flash Hider', slot: 'muzzle', flash: 0.25, reveal: 0.5, mul: { recoil: 1.05 },
    good: 'Hides most of the muzzle flash: it shows on enemy radar from half as far', cost: 'A little more recoil',
    unlock: { credits: 1000, challenge: { kind: 'kills', n: 20, text: 'Get 20 kills with this gun' }, placeholder: P } },
  { id: 'supp', name: 'Suppressor', slot: 'muzzle', suppress: true, flash: 0, reveal: 0, mul: { noise: 0.22, range: 0.8, vel: 0.92, aim: 1.05 },
    good: 'Quiet, and no flash on enemy radar when firing', cost: 'Less range, a slower round, a little slower to aim',
    unlock: { credits: 4000, challenge: { kind: 'life', n: 6, text: 'Get 6 kills in one life with this gun' }, placeholder: P } },
  { id: 'brake', name: 'Muzzle Brake', slot: 'muzzle', flash: 1.3, reveal: 1.3, mul: { recoil: 0.76, noise: 1.25 },
    good: 'Much less recoil', cost: 'Louder, and a bigger flash on enemy radar',
    unlock: { credits: 2500, challenge: { kind: 'ads', n: 25, text: 'Get 25 aimed kills with this gun' }, placeholder: P } },
  // stock, magazine, cheek rest (for guns that come later)
  { id: 'collapsed', name: 'Stock Collapsed', slot: 'stock', mul: { aim: 0.88, move: 1.03, recoil: 1.2 },
    good: 'Faster to aim and to move', cost: 'More recoil', unlock: { credits: 1000, challenge: { kind: 'hip', n: 15, text: 'Get 15 hip-fire kills with this gun' }, placeholder: P } },
  { id: 'wirestock', name: 'Wire Stock', slot: 'stock', mul: { recoil: 0.78, aim: 1.15 },
    good: 'Less recoil', cost: 'Slower to aim', unlock: { credits: 1500, challenge: { kind: 'kills', n: 25, text: 'Get 25 kills with this gun' }, placeholder: P } },
  { id: 'extmag', name: 'Extended Magazine', slot: 'mag', mul: { mag: 1.5, reload: 1.2, move: 0.97 },
    good: 'Half as many rounds again', cost: 'A slower reload, a little heavier', unlock: { credits: 3000, challenge: { kind: 'kills', n: 60, text: 'Get 60 kills with this gun' }, placeholder: P } },
  { id: 'cheekrest', name: 'Cheek Rest', slot: 'cheek', mul: { ads: 0.85, aim: 1.08 },
    good: 'Steadier aimed fire', cost: 'Slower to bring the sight up', unlock: { credits: 1500, challenge: { kind: 'long', n: 15, m: 150, text: 'Get 15 kills from 150 m or more with this gun' }, placeholder: P } },
];

// true: a part is unlocked for one gun at a time (a holographic sight bought for the M4A1 is not owned on the AUG A3).
// false: buying or earning a part once unlocks it on every gun it fits.
export const ATTACHMENTS_PER_GUN = true;
// A sidearm's challenges ask for this share of the kills written above (a pistol gets fewer kills), rounded up.
export const SIDEARM_CHALLENGE = 0.5;

export const SLOT_NAMES = { sight: 'Sight', under: 'Under barrel', muzzle: 'Barrel', stock: 'Stock', mag: 'Magazine', cheek: 'Cheek rest' };
export const SLOT_ORDER = ['sight', 'under', 'muzzle', 'stock', 'mag', 'cheek'];
export const SLOT_NONE = { sight: 'Iron sights', under: 'Nothing', muzzle: 'Bare muzzle', stock: 'Standard stock', mag: 'Standard magazine', cheek: 'None' };
export const CLASS_NAMES = { rifle: 'Rifle', pistol: 'Pistol', smg: 'Submachine gun', mpistol: 'Machine pistol', lmg: 'Light machine gun', dmr: 'Marksman rifle', sniper: 'Sniper rifle' };

// ---- THE FLASHLIGHT, THE LASER, AND WHAT MARINES NOTICE -----------------------------------------------------------------------------
export const LIGHT = {
  range: 40, angle: 0.3, intensity: 320,    // the beam: metres, half-angle in radians, brightness
  dazzle: 14,       // metres: a computer-controlled marine this close, looking into the beam, is dazzled
  dazzleCone: 0.3,  // radians: how nearly the beam must point at them (and they at it)
  dazzleSpread: 3,  // a dazzled marine's shots scatter this many times wider
  dazzleSecs: 1.2,  // and it lasts this long after the beam leaves them
  seen: 1.5,        // while it is on, computer-controlled marines spot the carrier from this much further
};
export const AWARE = {
  sight: 150,     // metres at which a computer-controlled marine spots an enemy marine by eye (was 400 for everyone)
  heard: 5,       // seconds a heard shot keeps the shooter known
  radarFlash: 3,  // seconds an unsuppressed shooter flashes on enemy radar
  flashRange: 1400, // metres from which that flash is picked up (x the attachment's `reveal`)
};
// How the gun in hand behaves that is not a stat of one gun.
export const HANDLING = {
  swap: 0.34,          // seconds to change between the main gun and the sidearm
  moveSpread: 0.7,     // hip scatter grows by this share at a full walk (doubled at a run or in the air)
  crouchSpread: 0.85,  // scatter while crouched
  adsZoom: 1.35,       // how much the view closes in behind iron sights and 1x sights
  opticZoom: 1.2,      // a magnifying sight closes in by its power times this (1.5x -> 1.8, 3x -> 3.6)
  adsMove: 0.75,       // walking speed while aiming
  adsRecoil: 0.75,     // recoil felt while aiming
  recover: 0.55,       // share of the muzzle climb that comes back down by itself
  aiSpread: 2,         // computer-controlled marines fire shouldered but hurried: x the gun's aimed scatter
  aiPistol: 22,        // metres: with the rifle empty and an enemy this close, they draw the sidearm instead of reloading
};

// ---- RETICLE COLOURS (the owner's table: exact prices, exact descriptions) ---------------------------------------------------------
// colors: one colour = solid, two = a gradient from the first to the second. none: the reticle is not drawn at all.
// money: true = a real-money item: it stays SWITCHED OFF (the screen says "Coming soon"; nothing can be charged).
export const RETICLES = [
  { id: 'red', name: 'Red', price: 0, colors: ['#ff2a1f'], desc: 'Changes reticle colour to red.' },
  { id: 'green', name: 'Green', price: 999, colors: ['#35ff4a'], desc: 'Changes reticle colour to green.' },
  { id: 'blue', name: 'Blue', price: 1999, colors: ['#3f8cff'], desc: 'Changes reticle colour to blue.' },
  { id: 'yellow', name: 'Yellow', price: 1999, colors: ['#ffe22e'], desc: 'Changes reticle colour to yellow.' },
  { id: 'teal', name: 'Teal', price: 1999, colors: ['#1fe0c8'], desc: 'Changes reticle colour to teal.' },
  { id: 'pink', name: 'Pink', price: 1999, colors: ['#ff5fb7'], desc: 'Changes reticle colour to pink.' },
  { id: 'orange', name: 'Orange', price: 1999, colors: ['#ff8a1f'], desc: 'Changes reticle colour to orange.' },
  { id: 'sunset', name: 'Sunset', price: 4999, colors: ['#ff2a1f', '#ff9a1f'], desc: 'A soothing sunset touch to your reticle to calm down while firing your gun.' },
  { id: 'ocean', name: 'Ocean', price: 4999, colors: ['#1fe0c8', '#2f6bff'], desc: 'Cool ocean blues for your reticle. Stay calm and steady, even in the deep end.' },
  { id: 'cupcakes', name: 'Cupcakes', price: 4999, colors: ['#ff6fc0', '#9a4dff'], desc: 'A sweet pink and purple treat for your reticle. Sugar-coated, but still deadly.' },
  { id: 'none', name: 'No Reticle', price: 14999, colors: [], none: true, desc: 'oh wow tryhard flexing here' },
  { id: 'prismatic', name: 'Prismatic', money: true, cad: 1.99, enabled: false, colors: [], prismatic: true, cycle: 7 /* seconds for one full rainbow */,
    desc: 'Changes your reticle to a rainbow wave that cycles through every colour of the rainbow.' },
];
export const DEFAULT_RETICLE = 'red';

// ---- SHIELDS ------------------------------------------------------------------------------------------------------------------------
// Two shields, both nations (each nation's colours, emblem and name are on the model). Bought with Credits in the Armory
// (Loadout, the shield slot) and carried in that slot; raised and lowered in battle with G / the SHIELD button.
// OWNER'S: the two prices; the Heavy's 3.5 s both ways; the Heavy raised = no firing, no sprint, no jump, no crouch; the
// Tactical = pistol only, no sprint, crouch allowed, about 0.3 s between hip fire and aiming; bullets from the front are
// stopped, explosions still hurt and knock back. EVERYTHING ELSE below is a PLACEHOLDER (P): sizes, speeds, cover, spread.
// Lengths are metres in the marine's own frame: x to his right, y up from his feet, `fwd` in front of him.
//   w, h, t, bow, win, gripL, gripR: the model's own measures, THE SAME NUMBERS AS `DIMS` in tools/weapons/shields.py:
//                 width, height, thickness, the radius it is bowed to, the viewport (its middle's height above the bottom
//                 edge, its width and height) and where the hands hold it, [x, y, z] from the middle of the bottom edge
//                 (z toward the holder)
//   fwd ......... how far in front of the marine the slab is held
//   stand / crouch: where the slab's bottom edge is in that stance (its top is bottom + h)
//   aim ......... the Tactical while aiming: the slab moves `x` to the weak side, drops `drop` and cants `roll` radians, so
//                 the head and the pistol come over its top strong-side corner (the head is then open to fire)
//   up / down ... seconds to raise it and to put it away (no cover and no firing while either runs)
//   walk ........ walking speed while it is raised or being moved (x the normal walk)
//   hip / aimSpread: the pistol's scatter behind the Tactical (x the gun's own hip and aimed figures)
//   aimTime ..... seconds between hip fire and aiming behind the Tactical;  aimWalk: walking speed while aiming (x walk)
//   stops ....... a round whose damage at the muzzle is at most this is stopped (every marine's gun today; a heavier
//                 round, such as an aircraft cannon's or a ship's gun, goes through)
//   through ..... share of a stopped round's damage that still reaches the marine
//   blast ....... share of an explosion's damage that reaches the marine behind a raised shield
//   knock ....... metres a second an explosion at point-blank shoves a marine with a raised shield (falls off with distance)
//   glass ....... the Tactical's window: hits on it that bring each stage of cracking (it never lets a round through)
//   marks ....... how many impact marks are kept on the face (the oldest are painted over)
export const SHIELDS = [
  { id: 'heavy', name: 'Heavy Ballistic Shield', price: 8999, ready: true,
    desc: 'A full-height slab of ballistic steel with a narrow armoured viewport. Nothing a marine carries gets through it from the front, and nothing can be fired from behind it.',
    cover: 'Head to toe, from the front',
    good: ['Covers you from head to toe from the front', 'Stops every rifle and pistol round'],
    cost: ['No firing at all while it is raised', 'Slow walk: no sprint, no jump, no crouch', '3.5 s to raise and 3.5 s to put away, with no cover meanwhile', 'Explosions still hurt and knock you back', 'Open from the sides and from behind'],
    w: 0.88, h: 1.86, t: 0.024, bow: 1.5, win: { y: 1.66, w: 0.30, h: 0.075 }, gripL: [-0.2, 1.25, 0.095], gripR: [0.2, 1.05, 0.095],
    fwd: 0.44, stand: 0.02, crouch: 0.02, aim: null,
    up: 3.5, down: 3.5, fire: false, pistolOnly: false, sprint: false, jump: false, canCrouch: false,
    walk: 0.5, hip: 1, aimSpread: 1, aimTime: 0, aimWalk: 1, stops: 60, through: 0, blast: 1, knock: 6, glass: null, marks: 28,
    placeholder: ['w', 'h', 'fwd', 'stand', 'walk', 'stops', 'through', 'blast', 'knock', 'marks'] },
  { id: 'tactical', name: 'Tactical Shield', price: 5999, ready: true,
    desc: 'A compact assault shield with a clear viewport and an armoured louver block. Fight from behind it with the pistol: from the hip beside its edge, or aimed over its top corner.',
    cover: 'Waist up standing; nearly all of you crouched',
    good: ['Standing it covers you from the waist up; crouched, nearly all of you', 'The pistol stays in the fight', 'Quick to raise and to put away'],
    cost: ['Pistol only while it is raised', 'Hip fire scatters wider', 'Aiming opens your head and one shoulder to fire, and slows you', 'No sprint', 'Legs open when standing; explosions still hurt and knock you back'],
    w: 0.58, h: 1.1, t: 0.018, bow: 1.1, win: { y: 0.9, w: 0.34, h: 0.17 }, gripL: [0.03, 0.62, 0.085], gripR: null,
    fwd: 0.4, stand: 0.78, crouch: 0.2, aim: { x: 0.07, drop: 0.26, roll: 0.3 },
    up: 0.7, down: 0.6, fire: true, pistolOnly: true, sprint: false, jump: true, canCrouch: true,
    walk: 0.82, hip: 1.6, aimSpread: 1, aimTime: 0.3, aimWalk: 0.6, stops: 60, through: 0, blast: 1, knock: 6, glass: { cracks: [3, 7, 12] }, marks: 24,
    placeholder: ['w', 'h', 'fwd', 'stand', 'crouch', 'aim', 'up', 'down', 'walk', 'hip', 'aimSpread', 'aimWalk', 'stops', 'through', 'blast', 'knock', 'glass', 'marks'] },
];
// The marine behind the shield, for the hit test (metres; all PLACEHOLDERS): half the width of the body at the shoulders
// and elsewhere, the half-width of the head, and where the shoulders and the head begin as shares of the stance's height.
export const SHIELD_BODY = { shoulder: 0.25, body: 0.19, head: 0.11, shoulderFrom: 0.62, headFrom: 0.84, pad: 0.05 };
// Computer-controlled marines (all PLACEHOLDERS): the share that carries a shield, the share of those with the Heavy,
// within how many metres of a known enemy a carrier raises it, and how long after the last hit or sighting it stays up.
export const SHIELD_AI = { share: 0.18, heavy: 0.35, raise: 70, hold: 6 };
export const SHIELD = Object.fromEntries(SHIELDS.map((s) => [s.id, s]));
/** the shields on sale (ready ones) */
export function shieldsFor() { return SHIELDS.filter((s) => s.ready); }
/**
 * Where a raised shield is, in the marine's frame (x to his right, y up from his feet), the slab standing `fwd` in front
 * of him: { cx, cy (its middle), hw, hh (half its width and height), roll (radians it is canted: its strong-side top
 * corner dropped), fwd }. crouch: is he crouched; aim: 0 hip .. 1 aiming over the corner (the Tactical only).
 */
export function shieldRect(id, crouch, aim = 0, out = {}) {
  const s = SHIELD[id], a = s.aim ? Math.max(0, Math.min(1, aim)) : 0, y0 = Math.max(0.01, (crouch && s.canCrouch ? s.crouch : s.stand) - (a ? s.aim.drop * a : 0));
  out.cx = a ? -s.aim.x * a : 0; out.cy = y0 + s.h / 2; out.hw = s.w / 2; out.hh = s.h / 2; out.roll = a ? s.aim.roll * a : 0; out.fwd = s.fwd;
  return out;
}
/** is the point (x, y) of the marine's frame behind the slab `rect` (from shieldRect)? -> that point on the slab (x from its middle, y up from its bottom edge), or null */
export function shieldCovers(rect, x, y, out = {}) {
  const dx = x - rect.cx, dy = y - rect.cy, c = Math.cos(rect.roll), s = Math.sin(rect.roll), lx = dx * c - dy * s, ly = dx * s + dy * c;
  if (Math.abs(lx) > rect.hw || Math.abs(ly) > rect.hh) return null;
  out.x = lx; out.y = ly + rect.hh; return out;
}
/**
 * A round against a marine with a raised shield, all in the marine's frame (x right, y up, f forward of him):
 * a = [x, y, f] where the round is, d = [dx, dy, df] where it is going, height = how tall he stands now.
 * -> 'stop' (the slab takes it: out.x, out.y = where on the slab), 'hit' (it reaches an uncovered part of him),
 *    'past' (it goes by), or 'open' (it does not come from the front: the shield plays no part).
 */
export function shieldRound(id, crouch, aim, a, d, height, out = {}) {
  const s = SHIELD[id]; if (!(d[2] < -1e-6) || a[2] <= s.fwd) return 'open';
  const t = (s.fwd - a[2]) / d[2], R = shieldRect(id, crouch, aim, _rect);
  if (shieldCovers(R, a[0] + d[0] * t, a[1] + d[1] * t, out)) return 'stop';
  const t0 = -a[2] / d[2], bx = a[0] + d[0] * t0, by = a[1] + d[1] * t0, B = SHIELD_BODY;
  const half = by > height * B.headFrom ? B.head : by > height * B.shoulderFrom ? B.shoulder : B.body;
  return by >= -B.pad && by <= height + B.pad && Math.abs(bx) <= half + B.pad ? 'hit' : 'past';
}
const _rect = {};

// ---- MELEE --------------------------------------------------------------------------------------------------------------------------
// Six close-quarters weapons, both nations. One is carried in the melee slot (the third weapon slot: 3, the wheel, WEAPON),
// and quick melee (Q, or the MELEE touch button) strikes with it from either gun and goes straight back to the gun.
// OWNER'S: the six names, prices and descriptions (word for word, small letters and all); EVERY HIT KILLS IN ONE STRIKE;
// the Machete and the Tactical Hatchet have a slightly bigger hit area; the Karambit and the Butterfly Knife are the Navy
// Knife with their own looks and their own equip and inspect animations; Excalibur is listed and not built (ready: false).
// EVERYTHING ELSE below is a PLACEHOLDER (P): reach, width, every timing, the computer-controlled marines' numbers.
//   reach ....... metres from the middle of the striker to the middle of the one struck, at most
//   width ....... metres either side of the line he is facing along which a marine is still struck
//   swing ....... the primary attack (alternating left and right): [seconds before the strike lands (the wind-up, so it
//                 can be seen coming), seconds the whole swing takes, seconds before the next attack may start]
//   second ...... the secondary attack, 'stab' or 'chop' (an overhead chop for the two heavy blades), and its three times
//   quick ....... quick melee from a gun: the same three times (the gun is back in hand HANDLING.swap after it ends)
//   equip ....... seconds the draw takes when the melee slot is chosen (the Karambit's ring-spin, the Butterfly's flip-open)
//   inspect ..... seconds the inspect animation takes (js/sim/v2/meleeanim.js holds the motion itself)
//   special ..... the owner's note on the weapon, shown in the Armory
export const MELEE = [
  { id: 'navyknife', name: 'Navy Knife', price: 0, ready: true, desc: 'a standard-issue navy knife.', special: '',
    reach: 2.0, width: 0.55, swing: [0.14, 0.46, 0.4], second: 'stab', stab: [0.2, 0.58, 0.52], quick: [0.16, 0.5, 0.5], equip: 0.45, inspect: 1.8,
    placeholder: ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'] },
  { id: 'machete', name: 'Machete', price: 1999, ready: true, desc: 'hack and slash!', special: 'Slightly bigger hit area',
    reach: 2.3, width: 0.72, swing: [0.17, 0.52, 0.46], second: 'chop', stab: [0.26, 0.68, 0.62], quick: [0.18, 0.54, 0.54], equip: 0.55, inspect: 2.0,
    placeholder: ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'] },
  { id: 'hatchet', name: 'Tactical Hatchet', price: 1999, ready: true, desc: 'time for some tactical chopping.', special: 'Slightly bigger hit area',
    reach: 2.3, width: 0.72, swing: [0.17, 0.52, 0.46], second: 'chop', stab: [0.26, 0.68, 0.62], quick: [0.18, 0.54, 0.54], equip: 0.55, inspect: 2.2,
    placeholder: ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'] },
  { id: 'karambit', name: 'Karambit', price: 4999, ready: true, desc: 'slash with style, spin that thing!', special: 'Special equip animation: it spins on the finger ring',
    reach: 2.0, width: 0.55, swing: [0.14, 0.46, 0.4], second: 'stab', stab: [0.2, 0.58, 0.52], quick: [0.16, 0.5, 0.5], equip: 1.0, inspect: 4.0,
    placeholder: ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'] },
  { id: 'butterfly', name: 'Butterfly Knife', price: 4999, ready: true, desc: 'nice fancy twirling, but can you actually fight with that?', special: 'Special equip animation: it flips open with twirls',
    reach: 2.0, width: 0.55, swing: [0.14, 0.46, 0.4], second: 'stab', stab: [0.2, 0.58, 0.52], quick: [0.16, 0.5, 0.5], equip: 1.1, inspect: 4.5,
    placeholder: ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'] },
  // NOT BUILT: listed with the owner's price and words so the Armory can show it as "Not available yet". No model, no play.
  { id: 'excalibur', name: 'Excalibur', price: 999999, ready: false, desc: 'you can\'t afford this hah', special: 'God mode',
    reach: 2.0, width: 0.55, swing: [0.14, 0.46, 0.4], second: 'stab', stab: [0.2, 0.58, 0.52], quick: [0.16, 0.5, 0.5], equip: 0.45, inspect: 1.8,
    placeholder: ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'] },
];
// The numbers every melee weapon shares. OWNER'S: `kills` (one strike kills). The rest are PLACEHOLDERS.
export const MELEE_RULES = {
  kills: true,        // a strike that lands kills, whatever the health of the one struck (the player the same as anyone)
  damage: 100000,     // what that is in the game's sums: far more than any marine's health
  height: 1.7,        // metres up or down between striker and struck at which a strike still lands (a deck above is out of reach)
  hand: 1.25,         // metres above the striker's feet the strike travels at (what a raised shield is tested against)
  drawLock: 0.3,      // seconds after the melee slot is chosen before an attack may cut the draw short (the Karambit's and the
                      // Butterfly's long draws can be cut short after this; quick melee never plays a draw at all)
  back: 0.6,          // after a quick melee, the gun is back in hand this share of HANDLING.swap later
  hard: 1.3,          // metres in front of the striker tested for a wall or a fitting when nobody was struck (the clang)
  move: 1.04,         // walking and running speed with the melee weapon in hand (x normal)
};
// Computer-controlled marines (all PLACEHOLDERS): they strike only at an enemy within reach, and only when their gun is
// empty, being reloaded, or the enemy is within `touch` metres; then with this `chance` each time they think (about once a
// second), and never sooner than `cool` seconds after their last strike.
export const MELEE_AI = { chance: 0.7, cool: 1.8, touch: 1.2 };
export const MELEE_DEFAULT = 'navyknife';
export const MELEE_BY = Object.fromEntries(MELEE.map((m) => [m.id, m]));
/** the melee weapons that can be carried (ready ones); all = true lists Excalibur too */
export function meleeFor(all = false) { return MELEE.filter((m) => all || m.ready); }
/**
 * Does a strike with this weapon reach? All in the striker's frame: x = metres to his right, f = metres in front of him,
 * dy = how much higher the other stands. Pure arithmetic, so Node can check it.
 */
export function meleeHits(id, x, f, dy = 0) {
  const m = MELEE_BY[id] || MELEE_BY[MELEE_DEFAULT];
  return f > 0 && Math.hypot(x, f) <= m.reach && Math.abs(x) <= m.width && Math.abs(dy) <= MELEE_RULES.height;
}
/**
 * A strike against a marine with a RAISED shield: is it stopped? In the frame of the one struck (x to his right, f in front
 * of him): where the striker stands, (ax, af), and how much higher (ady). The strike travels level, at hand height, from
 * the striker toward the middle of the one struck, and the slab stops it exactly where it would stop a round
 * (shieldRound above): from the front, behind the slab. From the side or from behind it lands.
 */
export function meleeBlocked(shieldId, crouch, aim, ax, af, ady = 0, height = 1.85, out = _mb) {
  if (!SHIELD[shieldId]) return false;
  const y = Math.min(height - 0.1, Math.max(0.3, ady + MELEE_RULES.hand));
  return shieldRound(shieldId, crouch, aim, [ax, y, af], [-ax, 0, -af], height, out) === 'stop';   // (out.x, out.y: where on the slab)
}
const _mb = {};

// ---- which stats the Gunsmith draws as bars: [key, label, value that fills the bar, lower is better] -------------------------------
export const BARS = [
  ['dmg', 'Damage', 60, false], ['rof', 'Fire rate', 15, false], ['rangeFar', 'Range', 600, false], ['hip', 'Hip fire', 36, true], ['ads', 'Aimed fire', 10, true],
  ['recoil', 'Recoil control', 2, true], ['aim', 'Aim speed', 0.6, true], ['move', 'Mobility', 1.15, false], ['noise', 'Quietness', 600, true],
];
// For the sidegrade rule and the checks: is a bigger number better for this stat?
export const BETTER = { dmg: 1, rof: 1, mag: 1, reload: -1, rangeFar: 1, hip: -1, ads: -1, recoil: -1, aim: -1, move: 1, noise: -1 };

// =====================================================================================================================================
// Lookups and the sums (no numbers below this line).
export const GUN = Object.fromEntries(GUNS.map((g) => [g.id, g]));
export const ATT = Object.fromEntries(ATTACHMENTS.map((a) => [a.id, a]));
export const RET = Object.fromEntries(RETICLES.map((r) => [r.id, r]));
export const NATION_KEYS = ['aethia', 'extro'];

/** the guns a nation can carry in a slot ('main' | 'side'), ready ones only unless all = true; the default gun first */
export function gunsFor(nation, slot, all = false) { return GUNS.filter((g) => (g.nation === nation || g.nation === 'both') && g.slot === slot && (all || g.ready)); }
/** the gun a nation starts with in a slot (price 0) */
export function defaultGun(nation, slot) { return GUNS.find((g) => g.nation === nation && g.slot === slot && g.price === 0); }
/** a legal set of attachments for a gun: unknown or unfitting parts dropped, defaults filled in */
export function cleanFit(gunId, fit) {
  const g = GUN[gunId], out = {}; if (!g) return out;
  for (const s of SLOT_ORDER) {
    const list = g.slots[s]; if (!list) continue;
    let v = fit && typeof fit[s] === 'string' ? fit[s] : undefined;
    if (v === undefined) v = g.defaults[s] || '';
    if (v && !list.includes(v)) v = g.defaults[s] || '';
    if (!v && g.noEmpty && g.noEmpty.includes(s)) v = g.defaults[s] || list[0];
    out[s] = v;
  }
  return out;
}
/** what an empty slot is called on this gun */
export function noneName(gunId, slot) { const g = GUN[gunId]; return (g && g.none && g.none[slot]) || SLOT_NONE[slot] || 'None'; }

/**
 * The gun as fitted: every stat after its attachments, plus what the attachments switch on.
 * -> { dmg, rof, mag, reload, rangeNear, rangeFar, rangeMin, hip, ads, recoil, aim, move, noise, vel (stats; hip and ads still
 *      in thousandths of a radian, recoil in degrees), zoom, suppressed, laser, light, flash, reveal, seen, sight, fit, crouch }
 */
export function gunStats(gunId, fit) {
  const g = GUN[gunId]; if (!g) return null;
  const s = g.stats, f = cleanFit(gunId, fit);
  const o = { id: g.id, dmg: s.dmg, rof: s.rof, mag: s.mag, reload: s.reload, rangeNear: s.range[0], rangeFar: s.range[1], rangeMin: s.range[2], hip: s.hip, ads: s.ads, recoil: s.recoil, aim: s.aim, move: s.move, noise: s.noise, vel: s.vel,
    zoom: 1, suppressed: false, laser: false, light: false, flash: 1, reveal: 1, seen: 1, sight: f.sight || '', fit: f, crouch: null, auto: !!g.auto };
  for (const slot in f) {
    const a = ATT[f[slot]]; if (!a) continue;
    for (const k in a.mul || {}) { const m = a.mul[k]; if (k === 'range') { o.rangeNear *= m; o.rangeFar *= m; } else if (k === 'mag') o.mag = Math.round(o.mag * m); else o[k] *= m; }
    if (a.zoom) o.zoom = a.zoom; if (a.suppress) o.suppressed = true; if (a.laser) o.laser = true; if (a.light) o.light = true;
    if (a.flash !== undefined) o.flash = a.flash; if (a.reveal !== undefined) o.reveal = a.reveal; if (a.seen) o.seen *= a.seen; if (a.crouch) o.crouch = a.crouch;
  }
  return o;
}
/** damage left at a distance (1 at close range, falling to the gun's far share) */
export function falloff(st, d) { return d <= st.rangeNear ? 1 : d >= st.rangeFar ? st.rangeMin : 1 - (1 - st.rangeMin) * (d - st.rangeNear) / (st.rangeFar - st.rangeNear); }
/** an attachment's unlock for one gun: the challenge's count is scaled for a sidearm. null = it comes with the gun. */
export function unlockFor(gunId, attId) {
  const a = ATT[attId], g = GUN[gunId]; if (!a || !a.unlock) return null;
  const c = a.unlock.challenge, k = g && g.slot === 'side' ? SIDEARM_CHALLENGE : 1, n = c ? Math.max(1, Math.ceil(c.n * k)) : 0;
  return { credits: a.unlock.credits, placeholder: !!a.unlock.placeholder, challenge: c ? { ...c, n, text: c.text.replace(String(c.n), String(n)) } : null };
}
/** every distance a 'long' challenge asks about (the save counts kills at each) */
export const LONG_M = [...new Set([...GUNS, ...ATTACHMENTS].map((x) => x.unlock && x.unlock.challenge).filter((c) => c && c.kind === 'long').map((c) => c.m))].sort((a, b) => a - b);
