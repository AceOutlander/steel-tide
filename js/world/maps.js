// The battle maps (item 10 run B): where the islands are and what stands on them, the edge of the area, the sea state, the
// air and the time of day and weather a map has unless the player picks others (the battle set-up: Choose your nation).
// Everything a player collides with comes from these numbers and each island's seed (js/world/islands.js, landmarks.js),
// so the land, the buildings and the rigs are the same on every machine.
//
// placeholder: every number is an invented starting value, tuned by eye on the test PC until the owner sets them.
// Island: x, z (m), r (rough radius m), h (peak m), seed; side: whose buildings ('aethia' | 'extro'); marks: what is built on
// it (js/world/landmarks.js: lighthouse, village, docks, ruins, bunkers, factory); flats: ground levelled for buildings
// (u, v: where, as a share of r from the centre; r: radius m; y: height m). The first island of every map is the centre
// island with the marines' landing pads (world.js PADS). At most 6 islands a map (the sea's shallow-water map has 6 tiles).
// rigs: oil platforms standing in the sea (x, z m). fleetX: how far the fleets start from the centre line, x the usual
// (a narrow channel squeezes them in). edge: 'fog' | 'storm' | 'mines' (js/world/edge.js). sea: the swell's height, x the
// usual (js/gfx/ocean.js setSea). look: the time of day and weather the map has by default ('day' | 'sunset' | 'night';
// rain). air: the air's fog, x the usual, and a tint mixed into its colour (smoke over the factory coast). lightning:
// seconds between strikes (min, max), or 0.
import { save } from '../core/save.js';

export const MAPS = {
  placeholder: true,
  order: ['isles', 'strait', 'storm'],
  isles: {
    id: 'isles', name: 'Aethian Outer Isles', blurb: 'A green archipelago of small towns and lighthouses: the first islands Extro attacked.',
    edge: 'fog', sea: 1, fleetX: 1, look: { tod: 'day', rain: false }, air: { fog: 1, tint: null, k: 0 }, lightning: 0,
    islands: [
      { x: 0, z: 0, r: 640, h: 58, seed: 1301, side: 'aethia', marks: ['village', 'docks', 'lighthouse', 'bunkers'] },
      { x: -3700, z: -1250, r: 430, h: 74, seed: 4102, side: 'aethia', marks: ['lighthouse', 'village'] },
      { x: 3500, z: 1450, r: 390, h: 50, seed: 2203, side: 'aethia', marks: ['village', 'docks', 'ruins'] },
      { x: 2900, z: -2900, r: 300, h: 92, seed: 5704, side: 'aethia', marks: ['ruins', 'lighthouse'] },
      { x: -2800, z: 2700, r: 340, h: 42, seed: 405, side: 'aethia', marks: ['village', 'docks'] },
      { x: 5300, z: -500, r: 230, h: 34, seed: 6606, side: 'aethia', marks: ['lighthouse'] },
    ],
    rigs: [],
  },
  strait: {
    id: 'strait', name: 'Ironport Strait', blurb: 'A narrow channel past the Extro factory coast: smokestacks, cranes, oil rigs and concrete harbours.',
    edge: 'mines', sea: 0.8, fleetX: 0.55, look: { tod: 'sunset', rain: false }, air: { fog: 1.15, tint: 0x8a7f72, k: 0.3 }, lightning: 0,
    islands: [
      { x: 0, z: 0, r: 470, h: 40, seed: 7101, side: 'extro', marks: ['bunkers', 'ruins'] },
      { x: -3950, z: -2950, r: 760, h: 72, seed: 7202, side: 'extro', marks: ['factory', 'bunkers'], flats: [{ u: 0.72, v: 0.05, r: 150, y: 3.2 }] },
      { x: -4100, z: 0, r: 700, h: 58, seed: 7303, side: 'extro', marks: ['factory'], flats: [{ u: 0.7, v: -0.1, r: 160, y: 3.2 }] },
      { x: -3950, z: 2950, r: 740, h: 64, seed: 7404, side: 'extro', marks: ['factory', 'bunkers'], flats: [{ u: 0.7, v: 0.1, r: 140, y: 3.2 }] },
      { x: 3800, z: -2100, r: 540, h: 84, seed: 7505, side: 'aethia', marks: ['lighthouse', 'ruins'] },
      { x: 3700, z: 2700, r: 500, h: 66, seed: 7606, side: 'aethia', marks: ['village', 'docks'] },
    ],
    rigs: [{ x: -2250, z: 1550 }, { x: 2300, z: -650 }, { x: -2300, z: -1500 }],
  },
  storm: {
    id: 'storm', name: 'Open Sea Storm', blurb: 'Few islands, a heavy swell, rain and lightning.',
    edge: 'storm', sea: 1.65, fleetX: 1, look: { tod: 'day', rain: true }, air: { fog: 1.25, tint: null, k: 0 }, lightning: [4, 11],
    islands: [
      { x: 0, z: 0, r: 450, h: 48, seed: 9301, side: 'aethia', marks: ['ruins', 'lighthouse', 'bunkers'] },
      { x: -3400, z: 2100, r: 220, h: 62, seed: 9402, side: 'aethia', marks: ['lighthouse'] },
      { x: 3600, z: -1800, r: 260, h: 40, seed: 9503, side: 'extro', marks: ['bunkers'] },
    ],
    rigs: [{ x: 3800, z: 4200 }, { x: -3700, z: -3900 }],
  },
};

// the map the next battle is fought on: Settings / battle set-up (save.settings.map), or ?map=<id> on a test page
export function wantedMap() {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('map') : null;
  const id = q && MAPS[q] ? q : save.settings.map;
  return MAPS[id] && MAPS[id].islands ? id : 'isles';
}
