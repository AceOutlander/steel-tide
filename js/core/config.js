// Game data: nations, unit classes, weapons. Both nations share identical stats; only looks and names differ.
import { KTS } from './util.js';

export const VERSION = 'Beta 0.19.19';
export const MAP = { half: 9000, carrierZ: 6000 };

export const NATIONS = {
  aethia: {
    key: 'aethia', name: 'Aethia', adj: 'Aethian', color: '#5aa9ff', dark: '#1d4f8f',
    blurb: 'Haze-grey hulls, clean angular stealth lines, and the blue and white roundel. Ships and aircraft carry bird names.',
    shipNames: ['Tern', 'Plover', 'Avocet', 'Sandpiper', 'Lanner', 'Merganser', 'Wheatear', 'Dunlin', 'Godwit', 'Redstart', 'Pipit', 'Whimbrel', 'Lapwing', 'Siskin', 'Brambling', 'Firecrest'],
    capital: { battlecruiser: 'Shearwater', carrier: 'Lammergeier', superdestroyer: 'Condor' },
    classes: {
      patrol: 'Tern-class PV-21', corvette: 'Lanner-class KV-30', battlecruiser: 'Shearwater-class BC-7', carrier: 'Lammergeier-class AC-1', superdestroyer: 'Condor-class SD-1',
      reconsub: 'Dipper-class SR-4', attacksub: 'Murre-class SA-9', fighter: 'AF-31 Saker', bomber: 'AB-8 Bateleur', recon: 'AR-5 Curlew',
      transport: 'AT-2 Shoebill', attackheli: 'AG-6 Shikra', marine: 'Aethian Marine',
    },
  },
  extro: {
    key: 'extro', name: 'Extro', adj: 'Extro', color: '#ff6a3d', dark: '#8f2f17',
    blurb: 'Charcoal and sea-green hulls, heavy rugged lines, and the red and orange chevron. Ships and aircraft carry storm names.',
    shipNames: ['Squall', 'Gale', 'Whiteout', 'Thunderclap', 'Downpour', 'Sleet', 'Riptide', 'Headwind', 'Blackfrost', 'Hailstone', 'Cloudburst', 'Crosswind', 'Williwaw', 'Stormglass', 'Surge', 'Northerly'],
    capital: { battlecruiser: 'Maelstrom', carrier: 'Monsoon', superdestroyer: 'Tempest' },
    classes: {
      patrol: 'Gust-class P-110', corvette: 'Squall-class K-220', battlecruiser: 'Maelstrom-class B-900', carrier: 'Monsoon-class C-1000', superdestroyer: 'Tempest-class D-2000',
      reconsub: 'Haboob-class S-40', attacksub: 'Derecho-class S-70', fighter: 'XF-50 Thunderhead', bomber: 'XB-90 Supercell', recon: 'XR-20 Stormwatch',
      transport: 'XT-14 Downdraft', attackheli: 'XG-33 Dust Devil', marine: 'Extro Marine',
    },
  },
};
export const otherNation = (n) => (n === 'aethia' ? 'extro' : 'aethia');

// kind: ship | sub | jet | heli | soldier.   armor: 0 unarmoured .. 3 capital
export const UNITS = {
  patrol: { key: 'patrol', label: 'Patrol Boat', cat: 'Surface', kind: 'ship', role: 'Fast inshore patrol and harassment', crew: 20, speed: 44 * KTS, accelT: 5, turn: 0.42, hp: 420, armor: 0, radar: 6000, sig: 0.6, weapons: ['mg'], score: 1,
    blurb: 'Light and quick. One crew-served machine gun on the foredeck.' },
  corvette: { key: 'corvette', label: 'Corvette', cat: 'Surface', kind: 'ship', role: 'Escort and surface gunnery', crew: 100, speed: 31 * KTS, accelT: 11, turn: 0.2, hp: 2200, armor: 1, radar: 9000, sig: 1, weapons: ['deckgun', 'mg'], score: 3,
    blurb: 'A twin-barrel deck gun turret and a machine gun mount on a nimble escort hull.' },
  battlecruiser: { key: 'battlecruiser', label: 'Battlecruiser', cat: 'Surface', kind: 'ship', role: 'Heavy gunnery, fleet air defence, submarine tender', crew: 1000, speed: 30 * KTS, accelT: 24, turn: 0.095, hp: 11000, armor: 3, radar: 12000, sig: 1.6, weapons: ['heavy', 'ciws', 'sam', 'mg'], score: 8,
    blurb: 'Four triple heavy turrets, close-in AA guns, a SAM launcher, eight machine gun turrets and a stern submarine dock.' },
  carrier: { key: 'carrier', label: 'Aircraft Carrier', cat: 'Surface', kind: 'ship', role: 'Fleet flagship and floating airfield', crew: 800, speed: 29 * KTS, accelT: 32, turn: 0.07, hp: 22000, armor: 2, radar: 14000, sig: 2, weapons: ['ciws', 'sam', 'mg'], score: 20,
    blurb: 'The heart of the fleet: ten jets, two helicopters, AA guns and SAM launchers. Lose it and the battle is lost.' },
  // The one unit that has to be unlocked (unlock: price in Credits, once, for both nations). manualAA: its SAM and close-in
  // gun groups can be selected and fired by hand as well as left to the crew.
  superdestroyer: { key: 'superdestroyer', label: 'Super Destroyer', cat: 'Surface', kind: 'ship', role: 'Fleet killer: massed heavy guns, area air defence, submarine carrier', crew: 5000, speed: 24 * KTS, accelT: 46, turn: 0.05, hp: 60000, armor: 3, radar: 13000, sig: 2.4, weapons: ['heavy', 'sam', 'ciws'], score: 30, unlock: 50000, manualAA: true,
    blurb: 'The largest warship afloat: twelve triple heavy turrets, ten SAM launchers, eight close-in guns, a helipad, hull sonar, decks you can walk through and an underwater dock for an attack submarine. The toughest ship there is, and the slowest to answer the helm.' },
  reconsub: { key: 'reconsub', label: 'Recon Sub', cat: 'Subsurface', kind: 'sub', role: 'Covert scouting and sonar picket', crew: 22, speed: 26 * KTS, accelT: 8, turn: 0.26, hp: 520, armor: 0, radar: 3000, sonar: 7000, sig: 0.25, quiet: 0.45, weapons: [], score: 3,
    blurb: 'Small, quick and very quiet. Periscope and long-range sonar, no weapons: what it finds, the whole fleet sees.' },
  attacksub: { key: 'attacksub', label: 'Attack Sub', cat: 'Subsurface', kind: 'sub', role: 'Hunter: torpedo attack', crew: 55, speed: 22 * KTS, accelT: 11, turn: 0.2, hp: 950, armor: 1, radar: 3000, sonar: 5500, sig: 0.3, quiet: 0.7, weapons: ['torpedo'], score: 5,
    blurb: 'Bow torpedo tubes, periscope and sonar. Stalk from below and break ships in half.' },
  fighter: { key: 'fighter', label: 'Stealth Fighter', cat: 'Air', kind: 'jet', role: 'Air superiority', crew: 1, speed: 420, cruise: 250, stall: 62, hp: 110, armor: 0, radar: 11000, sig: 0.45, gLimit: 9, rollRate: 3.2, pitchRate: 1.25, thrust: 16, abThrust: 30, drag: 0.00021, weapons: ['cannon', 'aam_ir', 'aam_rad'], flares: 12, score: 4,
    blurb: 'A cannon, short-range heat-seekers and medium-range radar missiles in a low-observable airframe.' },
  bomber: { key: 'bomber', label: 'Heavy Bomber', cat: 'Air', kind: 'jet', role: 'Strike: free-fall bombs, radar cloak', crew: 4, speed: 330, cruise: 230, stall: 74, hp: 260, armor: 0, radar: 8000, sig: 1.3, gLimit: 4, rollRate: 1.3, pitchRate: 0.6, thrust: 11, abThrust: 20, drag: 0.00019, weapons: ['bomb'], flares: 16, cloak: { time: 22, cooldown: 40 }, score: 6,
    blurb: 'Swing-wing heavy bomber. Bombs only, plus a time-limited radar cloak. Fly low and turn hard to shake SAM locks.' },
  recon: { key: 'recon', label: 'Recon Plane', cat: 'Air', kind: 'jet', role: 'Airborne radar picket', crew: 6, speed: 240, cruise: 180, stall: 55, hp: 150, armor: 0, radar: 26000, sig: 1.5, gLimit: 5.5, rollRate: 2.0, pitchRate: 0.85, thrust: 9, abThrust: 12, drag: 0.00024, weapons: [], flares: 14, score: 4,
    blurb: 'Very long radar range. Everything it sees appears on the radar of its whole side. No weapons.' },
  transport: { key: 'transport', label: 'Transport Helicopter', cat: 'Air', kind: 'heli', role: 'Marine assault lift', crew: 3, speed: 78, hp: 240, armor: 0, radar: 5000, sig: 1.1, seats: 8, weapons: [], flares: 10, score: 3,
    blurb: 'Twin-rotor heavy lift. Carries marines to helipads, decks and islands.' },
  attackheli: { key: 'attackheli', label: 'Attack Helicopter', cat: 'Air', kind: 'heli', role: 'Gunship: missiles and chin gun', crew: 2, speed: 86, hp: 190, armor: 0, radar: 7000, sig: 0.9, seats: 0, weapons: ['chin', 'agm'], flares: 10, score: 4,
    blurb: 'Guided missiles and a quad-barrel chin machine gun. Deadly against boats and corvettes.' },
  marine: { key: 'marine', label: 'Marine', cat: 'On Foot', kind: 'soldier', role: 'Infantry', crew: 1, speed: 6.2, hp: 100, armor: 0, radar: 1500, sig: 0.05, weapons: ['rifle'], score: 1,
    blurb: 'On foot with a rifle and a pistol, fitted out in the Armory. Walk the decks, man a gun mount, board a helicopter and take the fight to the islands.' },
};
export const UNIT_ORDER = ['patrol', 'corvette', 'battlecruiser', 'carrier', 'superdestroyer', 'reconsub', 'attacksub', 'fighter', 'bomber', 'recon', 'transport', 'attackheli', 'marine'];

// pen: armour class the round defeats at full damage; below that damage falls off sharply.
// Ammunition. Aircraft: `ammo` is the whole load, gone until the aircraft rearms (js/sim/rearm.js). Ship and helicopter
// mounts (a ship's are slowly topped up beside its Carrier or Super Destroyer: REARM.ship below): `ammo` is all the mount has; or `mag` rounds ready to fire, `magReload` seconds to bring up the next lot, and
// `store` more below (a heavy turret counts salvos). Torpedoes: `tubes` loaded, `reload` seconds a tube, `stock` reloads.
export const WEAPONS = {
  mg: { key: 'mg', name: '12.7 mm machine gun', type: 'gun', rof: 10, speed: 880, dmg: 7, pen: 0, range: 2000, spread: 0.005, sound: 'mg', tracer: 1, life: 2.6, heat: true, mag: 100, magReload: 6, store: 1900 },
  // (the marines' real guns are in js/core/arsenal.js; this line only names them on the unit card)
  rifle: { key: 'rifle', name: 'Rifle and pistol (see the Gunsmith)', type: 'gun', rof: 9, speed: 800, dmg: 16, pen: 0, range: 600, spread: 0.004, sound: 'rifle', tracer: 0.5, life: 1.2, mag: 30, reload: 2.2 },
  chin: { key: 'chin', name: 'Quad chin machine gun', type: 'gun', rof: 24, speed: 900, dmg: 7, pen: 0, range: 2200, spread: 0.008, sound: 'mg', tracer: 1, life: 2.6, ammo: 1200 },
  cannon: { key: 'cannon', name: '20 mm cannon', type: 'gun', rof: 30, speed: 1050, dmg: 9, pen: 0, range: 1800, spread: 0.004, sound: 'cannon20', tracer: 1, life: 2.0, ammo: 480 },
  ciws: { key: 'ciws', name: 'Close-in AA gun', type: 'gun', rof: 28, speed: 1100, dmg: 5, pen: 0, range: 2600, spread: 0.007, sound: 'ciws', tracer: 1, life: 2.6, aa: true, mag: 1500, magReload: 20, store: 4500 },
  deckgun: { key: 'deckgun', name: '76 mm twin deck gun', type: 'shell', rof: 1.6, speed: 760, dmg: 95, pen: 1, splash: 9, range: 9000, aiRange: 5000, spread: 0.004, sound: 'deckgun', life: 16, mag: 80, magReload: 16, store: 1120 },
  heavy: { key: 'heavy', name: '380 mm triple turret', type: 'shell', rof: 0.13, speed: 620, dmg: 560, pen: 3, splash: 28, range: 15000, aiRange: 5600, spread: 0.005, sound: 'heavygun', life: 30, salvo: 3, ammo: 150 },
  sam: { key: 'sam', name: 'Surface-to-air missile', type: 'missile', seeker: 'radar', speed: 720, accel: 260, turnG: 28, dmg: 130, range: 9500, reload: 5, life: 16, sound: 'sam', lockTime: 1.6, mag: 8, magReload: 25, store: 88 },
  aam_ir: { key: 'aam_ir', name: 'Short-range heat-seeker', type: 'missile', seeker: 'ir', speed: 760, accel: 300, turnG: 34, dmg: 90, range: 4500, reload: 1.0, life: 9, ammo: 4, sound: 'missile', lockTime: 1.0, cone: 0.42 },
  aam_rad: { key: 'aam_rad', name: 'Medium-range radar missile', type: 'missile', seeker: 'radar', speed: 900, accel: 300, turnG: 24, dmg: 120, range: 11000, reload: 1.5, life: 16, ammo: 4, sound: 'missile', lockTime: 2.2, cone: 0.3 },
  agm: { key: 'agm', name: 'Guided attack missile', type: 'missile', seeker: 'surface', speed: 380, accel: 160, turnG: 12, dmg: 300, pen: 2, splash: 10, range: 6000, reload: 1.4, life: 20, ammo: 8, sound: 'missile', lockTime: 1.2, cone: 0.35 },
  bomb: { key: 'bomb', name: '900 kg bomb', type: 'bomb', dmg: 700, pen: 3, splash: 38, reload: 0.28, ammo: 24, sound: 'bombdrop' },
  torpedo: { key: 'torpedo', name: 'Heavy torpedo', type: 'torpedo', speed: 27, dmg: 1700, pen: 3, splash: 25, range: 7000, reload: 14, tubes: 4, stock: 12, life: 260, sound: 'torpedo' },
};

// Rearming numbers that do not belong to one weapon (the rules are in js/sim/rearm.js, the crews' side in js/sim/ai.js).
export const REARM = {
  // A submarine under its own crew going to a dock to restock stays under water: `transit` metres down for the run home
  // (below where a mast or its wake can be seen, and under torpedoes running at ships), `near` metres (periscope depth)
  // inside `nearAt` metres of the dock so the last rise is short, and up to the surface only inside `surfaceAt` metres of
  // a dock that is at the surface, once lined up astern of it and the dock is free. A dock under the waterline (the Super
  // Destroyer's) is entered at `near` metres: no surfacing at all.
  sub: { transit: 30, near: 13, nearAt: 250, surfaceAt: 75 },
  // A surface ship within `range` metres of its own side's Carrier or Super Destroyer (afloat) is slowly resupplied: every
  // mount gets `rate` rounds a second (per mount; a heavy turret counts salvos, a SAM launcher missiles), up to what it
  // started with. From empty that is about 7 minutes for machine guns, close-in AA guns and deck guns, 8 for a SAM
  // launcher and 10 for a heavy turret. A mount that has fired in the last `pause` seconds gets nothing, so a ship
  // cannot fire at full rate for ever beside its carrier. Not resupplied this way: the Carrier and the Super Destroyer
  // themselves (they are the supply ships), submarines (they restock in a dock) and aircraft (they land).
  ship: { range: 1500, pause: 10, rate: { mg: 5, ciws: 15, deckgun: 3, heavy: 0.25, sam: 0.2 } },
};

// prCap: the most device pixels drawn per CSS pixel (under 1: that fraction of the CSS size). px: a hard limit on the
// pixels drawn a frame, whatever the screen (Mobile only). lod: how far the near models are kept (x each unit's own
// distance). parked: the share of a carrier's parked aircraft that is drawn. isle: the island ground's grid step near the camera (in
// heightmap cells, js/world/islands.js); treeNear / treeFar: trees drawn in full / as far shapes / not at all past (m, placeholder). `mobile` is the floor: phones and tablets start on it (js/gfx/perf.js) and the quality guard stops at it.
export const QUALITY = {
  mobile: { label: 'Mobile', isle: 3, treeNear: 260, treeFar: 2400, shadows: 0, post: false, tex: 256, aniso: 2, prCap: 0.75, px: 420000, ocean: 40, view: 6500, fog: 2.2, particles: 0.25, crew: 0.2, lod: 0.3, wakes: 3, water: 0, simpleWater: true, clouds: false, parked: 0.5 },
  fast: { label: 'Fast', isle: 3, treeNear: 300, treeFar: 2800, shadows: 0, post: false, tex: 256, aniso: 4, prCap: 0.8, ocean: 44, view: 7500, fog: 2.0, particles: 0.35, crew: 0.3, lod: 0.45, wakes: 4, water: 0, simpleWater: true, clouds: false },
  low: { label: 'Low', isle: 2, treeNear: 450, treeFar: 4000, shadows: 0, post: false, tex: 512, aniso: 8, prCap: 1, ocean: 80, view: 13000, fog: 1.25, particles: 0.6, crew: 0.5, lod: 0.75, wakes: 8, water: 1, simpleWater: false, clouds: true },
  medium: { label: 'Medium', isle: 1, treeNear: 650, treeFar: 5500, shadows: 1024, post: false, finish: true, tex: 1024, aniso: 16, prCap: 1.25, ocean: 112, view: 18000, fog: 1, particles: 0.85, crew: 0.8, lod: 1, wakes: 12, water: 2, simpleWater: false, clouds: true },
  high: { label: 'High', isle: 1, treeNear: 800, treeFar: 6500, shadows: 2048, post: true, finish: true, ssao: 8, rays: 20, tex: 1024, aniso: 16, prCap: 1.5, ocean: 128, view: 22000, fog: 1, particles: 1, crew: 1, lod: 1.3, wakes: 16, water: 2, simpleWater: false, clouds: true },
  ultra: { label: 'Ultra', isle: 1, treeNear: 1000, treeFar: 8000, shadows: 4096, post: true, finish: true, ssao: 12, rays: 32, tex: 2048, aniso: 16, prCap: 2, ocean: 160, view: 24000, fog: 0.9, particles: 1.4, crew: 1.3, lod: 1.8, wakes: 16, water: 2, simpleWater: false, clouds: true },
};

// How the other side's crews shoot, by difficulty. spread: gun scatter multiplier; react: seconds from picking a target to
// opening fire; lock: missile lock time multiplier; dmgIn: damage the player takes; salvo: missiles in the air per target.
// The look of the scene and of the gun in hand (js/gfx/renderer.js, js/gfx/look.js, js/sim/v2/fpview.js). Every number here is
// an invented starting value (placeholder: true) tuned by eye on the test PC, until the owner sets them.
// time: the sun and sky for each time of day (Settings > Time of day; elev / az in degrees, the colours as hex). The water's
// sun glitter takes glint, the air's haze fog. exposure: the tone mapping's (ACES filmic).
// vm: the first-person gun's own lights, in the gun camera's frame (x right, y up, z back toward the eye): key from behind and
// above the right shoulder, rim from ahead and to the left so the gun's edges catch a line of light against the world. A light's
// strength = its own number + share x the world sun, so it is never dark (shadow, sunset, rain) and never burnt out (midday).
// post (High and Ultra; the counts of SSAO and god-ray samples are the preset's own, QUALITY ssao / rays): grain and vignette
// strength, ADS depth of field (dof: largest blur, px at 1080p), SSAO (radius m, strength), god rays (strength; only with
// the sun low and in front), haze (height fog: density a metre, falloff a metre up, sun: how much warmer toward the sun).
// rain: Settings > Weather. drops: rain streaks drawn around the camera; wet: how much a level surface mirrors the grey sky,
// darken: how much darker it gets; overcast: how far the sky is turned to the rain's grey (High and Ultra).
// night (item 10 run B): the moon is the 'sun' (elev, az), the sky shader's own sun sits below the horizon (skyElev) so the
// sky is dark; stars and the moon's disc (js/world/weather.js). rainNight: rain after dark. lights: how bright the lit
// windows, lamps and lighthouse beams are (js/world/landmarks.js; day: dark glass); smokeLum: the smoke's brightness;
// cloudLum: the cloud layer's; water: the light the sea's own colour is seen by (js/gfx/ocean.js uLum). Battle set-up: Time of day 'map' and Weather 'map' take the map's own (js/world/maps.js look).
export const LOOK = {
  placeholder: true,
  time: {
    day: { lights: 0.1, smokeLum: 1, elev: 31, az: 128, sun: 0xfff1dc, sunI: 3.6, hemiSky: 0xbcd6f0, hemiGround: 0x26384a, hemiI: 0.75, fog: 0x9fbdd4, glint: 0xffeecc, turbidity: 2.4, rayleigh: 2.3, mie: 0.004, exposure: 0.5, env: 0.55 },
    sunset: { lights: 0.7, smokeLum: 0.7, elev: 7, az: 128, sun: 0xffa060, sunI: 2.6, hemiSky: 0x9aa6c8, hemiGround: 0x2a2026, hemiI: 0.5, fog: 0xd3a68a, glint: 0xffa860, turbidity: 3.2, rayleigh: 2.6, mie: 0.006, exposure: 0.55, env: 0.5 },
    rain: { elev: 24, az: 128, sun: 0xc8d0d8, sunI: 0.9, hemiSky: 0x8b97a4, hemiGround: 0x22282e, hemiI: 0.85, fog: 0x7d8790, glint: 0x8090a0, turbidity: 18, rayleigh: 0.35, mie: 0.03, exposure: 0.62, env: 0.4, fogMul: 3.2, clouds: 1.6, lights: 0.4, smokeLum: 0.8 },
    night: { elev: 34, az: 205, skyElev: -16, sun: 0x9db2e6, sunI: 0.5, hemiSky: 0x2c3c5e, hemiGround: 0x06080d, hemiI: 0.42, fog: 0x0e1726, glint: 0x5a6888, water: 0.16, turbidity: 1.4, rayleigh: 0.7, mie: 0.003, exposure: 0.66, env: 0.22, clouds: 0.75, cloudLum: 0.1, lights: 1.6, smokeLum: 0.18, stars: 1, moon: 1 },
    rainNight: { elev: 30, az: 205, skyElev: -16, sun: 0x5f6c80, sunI: 0.22, hemiSky: 0x1d2530, hemiGround: 0x040507, hemiI: 0.5, fog: 0x0b0f15, glint: 0x2a3440, water: 0.12, turbidity: 18, rayleigh: 0.35, mie: 0.03, exposure: 0.72, env: 0.16, fogMul: 3.2, clouds: 1.6, cloudLum: 0.08, lights: 1.6, smokeLum: 0.15 },
  },
  vm: { fovHip: 54, fovAds: 44, key: 0.9, keyShare: 0.35, keyDir: [0.55, 0.75, 0.6], rim: 1.1, rimShare: 0.3, rimDir: [-0.7, 0.35, -0.9], rimColor: 0xdfe8ff, sunShare: 0.75, env: 1.25 },
  post: { grain: 0.03, vignette: 0.32, dof: 3.2, ssaoRadius: 0.9, ssao: 0.75, rays: 0.9, haze: 0.00025, hazeFall: 0.045, hazeSun: 0.8 },
  rain: { drops: 2600, box: 26, speed: 15, slant: 0.18, wet: 0.7, darken: 0.45, overcast: 0.55 },
};

export const DIFFICULTY = {
  easy: { label: 'Easy', spread: 2.1, react: 2.6, lock: 1.7, dmgIn: 0.7, salvo: 1 },
  normal: { label: 'Normal', spread: 1.7, react: 1.3, lock: 1.2, dmgIn: 0.9, salvo: 2 },
  hard: { label: 'Hard', spread: 1, react: 0.5, lock: 1, dmgIn: 1.15, salvo: 2 },
};
export const DEFAULT_KEYS = {
  throttleUp: ['KeyW'], throttleDown: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  rise: ['KeyR', 'Space'], dive: ['KeyF', 'ControlLeft'], periscope: ['KeyP'], ping: ['KeyQ'],
  gear: ['KeyG'], flares: ['KeyX'], cloak: ['KeyC'],
  run: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', 'ControlLeft'], jump: ['Space'],
  use: ['KeyE'], camera: ['KeyV'], map: ['Tab'], pause: ['Escape'], takeControls: ['KeyT'], launchSub: ['KeyU'], returnShip: ['KeyB'], reload: ['KeyR'], light: ['KeyF'], shield: ['KeyG'],
  melee: ['KeyQ'], inspect: ['KeyX'],   // a marine's quick melee, and a look at the melee weapon in hand (3 takes it in hand: weapon3)
  // a marine's lean and lying down. Q and E are taken (quick melee, use), so the lean is Z / X (X stays inspect while the melee
  // weapon is in hand: no lean then) and lying down is B (a tap goes down, another gets up)
  leanLeft: ['KeyZ'], leanRight: ['KeyX'], prone: ['KeyB'],
  // fixed-wing aircraft: W/S pitch, A/D a banked turn, Q/E rudder, Shift/Ctrl throttle (the mouse only looks around)
  jetPitchDown: ['KeyW', 'ArrowUp'], jetPitchUp: ['KeyS', 'ArrowDown'], jetLeft: ['KeyA', 'ArrowLeft'], jetRight: ['KeyD', 'ArrowRight'],
  jetRudderLeft: ['KeyQ'], jetRudderRight: ['KeyE'], jetThrottleUp: ['ShiftLeft', 'ShiftRight'], jetThrottleDown: ['ControlLeft', 'ControlRight'],
  radarIn: ['Equal', 'NumpadAdd'], radarOut: ['Minus', 'NumpadSubtract'],
  weapon1: ['Digit1'], weapon2: ['Digit2'], weapon3: ['Digit3'], weapon4: ['Digit4'],
};
export const KEY_LABELS = {
  throttleUp: 'Throttle up / forward / collective up', throttleDown: 'Throttle down / back / collective down', left: 'Steer or rudder left / strafe left', right: 'Steer or rudder right / strafe right',
  rise: 'Submarine: rise', dive: 'Submarine: dive', periscope: 'Submarine: periscope', ping: 'Submarine: active sonar ping',
  jetPitchDown: 'Plane: nose down', jetPitchUp: 'Plane: nose up', jetLeft: 'Plane: turn left', jetRight: 'Plane: turn right', jetRudderLeft: 'Plane: rudder left', jetRudderRight: 'Plane: rudder right',
  jetThrottleUp: 'Plane: throttle up (hold past 100% for afterburner)', jetThrottleDown: 'Plane: throttle down', gear: 'Plane: landing gear', flares: 'Aircraft: flares and chaff', cloak: 'Bomber: cloak',
  run: 'Marine: run', crouch: 'Marine: crouch', jump: 'Marine: jump', use: 'Get in or out / take a gun', camera: 'Change camera', map: 'Score and map', pause: 'Pause',
  takeControls: 'Helicopter passenger: take the controls', launchSub: 'Battlecruiser, Super Destroyer: board and launch the docked sub', returnShip: 'Submarine: return to the ship (the crew brings the sub home)', reload: 'Marine: reload', light: 'Marine: flashlight on / off', shield: 'Marine: raise or put away the shield',
  melee: 'Marine: quick melee (strike and go back to the gun)', inspect: 'Marine: inspect the melee weapon in hand',
  leanLeft: 'Marine: lean left (hold)', leanRight: 'Marine: lean right (hold)', prone: 'Marine: lie down / get up',
  radarIn: 'Radar: zoom in', radarOut: 'Radar: zoom out',
  weapon1: 'Weapon 1', weapon2: 'Weapon 2', weapon3: 'Weapon 3', weapon4: 'Weapon 4',
};
