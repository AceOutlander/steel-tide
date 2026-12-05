// Steel Tide: the music (the owner's item 12). Which piece plays where, how pieces fade into each other, how the battle
// music grows in a close fight, and the stingers. Read by js/audio/music.js, which is loaded only once sound starts (the
// first click), so none of this is in the start-up download. Imports nothing. EVERY number here is a PLACEHOLDER for the
// owner to tune by ear.
//
// Each slot plays a recording when `file` (or, for the battle, `stems`) names one in assets/music/, and otherwise our
// own music made in code (`synth`: a piece in js/audio/music.js, listed in CREDITS.md as our own). Recordings must be
// CC0 or clearly royalty-free, listed in CREDITS.md with source and licence, OGG/Opus around 96 kbps (mono stems where
// they will do). A looping slot streams through an <audio> element (never downloaded before it is wanted); the battle's
// stems and the stingers are fetched when first wanted and decoded, so the stems start together, sample for sample.
const P = true;
export const MUSIC = {
  menu:        { synth: 'menu',   file: null, gain: 1.0,  placeholder: P },   // the main theme: big, orchestral (title, nation, settings ...)
  menu_aethia: { synth: 'aethia', file: null, gain: 1.0,  placeholder: P },   // Aethia's menus: strings and horns over the sea
  menu_extro:  { synth: 'extro',  file: null, gain: 0.95, placeholder: P },   // Extro's menus: heavy industrial percussion
  armory:      { synth: 'armory', file: null, gain: 1.7,  placeholder: P },   // Hangar, Armory, Get Credits: calm
  // the battle: drums and brass. `high` is a second layer over `base`, heard as the fight comes close (MUSIC_RULES.heat)
  battle:      { synth: 'battle', stems: null /* { base: 'battle_base.ogg', high: 'battle_high.ogg' } */, gain: 1.0, placeholder: P },
  victory:     { synth: 'victory', file: null, gain: 1.0, stinger: true, placeholder: P },
  defeat:      { synth: 'defeat',  file: null, gain: 1.0, stinger: true, placeholder: P },
};
// menu screen -> slot ('nation': the side being played, menu_aethia or menu_extro). Screens not listed play `menu`.
export const MUSIC_SCREENS = { hangar: 'armory', armory: 'armory', store: 'armory', units: 'nation', results: 'nation', pause: 'nation', warreport: 'nation' };

export const MUSIC_RULES = {
  fade: 2.2,           // seconds: one slot crossfades into the next (menu <-> armory <-> battle)
  firstFade: 1.6,      // seconds: the very first piece fades in
  lookahead: 1.3,      // seconds of music scheduled ahead (a hidden tab's timers run once a second)
  tick: 250,           // ms between scheduling passes
  reverb: { secs: 1.4, wet: 0.24, decay: 3.2 },   // one shared hall (mono) for every made-in-code piece (a made-up impulse, no file)
  // How close the fight is, 0..1, from what the player's unit is doing. The parts add up (capped at 1); the music follows
  // a rise in `rise` s and a fall in `fall` s, so a short lull does not drop the drums at once.
  heat: {
    near: { soldier: [35, 220], ship: [1800, 7000], sub: [1500, 6000], air: [900, 5000], w: 0.6 },   // [full at, none beyond] metres to the nearest enemy
    hit: { w: 0.55, hold: 6 },      // being hit: full at the hit, gone over `hold` s
    fire: { w: 0.3, hold: 4 },      // the player's own shots
    rise: 0.8, fall: 7,
    high: [0.3, 0.75],              // the high layer fades in from heat 0.3 and is full by 0.75; below 0.3 it is not played at all
  },
  stinger: { duck: 0.18, duckIn: 0.15, hold: 0.4, back: 2.5 },   // the music under a stinger: down to `duck` in `duckIn` s, back over `back` s after it
  placeholder: P,
};
