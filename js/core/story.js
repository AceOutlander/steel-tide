// The Steel Tide story (item 11): every word of it a player sees, in one file, so it is easy to edit and to translate.
// The lore behind it is docs/STORY.md: change the two together. This file imports nothing (js/boot.js reads it on the
// loading screen, before the engine has arrived).
//
// Who shows what: the intro on first launch (js/ui/intro.js, one flag per save: save.data.story.intro), a lore line per map
// on the loading screen (js/boot.js) and on the unit screen before a battle (js/ui/menus.js), and the War Report page
// (js/ui/menus.js, screen 'warreport').

// ---- rules (every number a placeholder until the owner sets it) -------------------------------------------------------
// intro: seconds a page stays up, and its fade. lore: seconds between lines while a line is on screen.
// unlock: when a chapter opens. A chapter opens when EITHER the player has finished `battles` battles (econ.data.battles,
// the same count as the results screen) OR the date has come (the player's own clock, local midnight). Chapter 1 is
// always open. Set a value to null to drop that half of the rule.
export const STORY_RULES = {
  placeholder: true,
  intro: { page: 5.2, fade: 0.7 },
  lore: { every: 7 },
  unlock: { 1: null, 2: { battles: 3, date: '2027-01-15' }, 3: { battles: 8, date: '2027-02-15' } },
};

// ---- the intro: a few short pages over the live battle scene (under 40 s). side: the page's heading takes that nation's colour
export const INTRO = [
  { kick: 'The grey sea', text: 'Two nations face each other across one cold, grey sea.' },
  { kick: 'Extro', side: 'extro', text: 'A giant of steel. Smog over the cities, furnaces that never go out, shipyards to the horizon. Its Council of Works feeds a thousand factories, and the ore and oil at home are running out.' },
  { kick: 'Aethia', side: 'aethia', text: 'A nation of islands. Sailors, fishermen and lighthouse towns, a small navy proud of every hull, and charts of these waters that no one else has.' },
  { kick: 'The Lantern Chain', text: 'Between them lie Aethia’s Outer Isles: a lighthouse on every headland, and a rich seabed underneath. Extro asked to drill. Aethia said no, and raised its tolls. The talks ended.' },
  { kick: 'Dawn', text: 'Without a warning, Extro’s fleet crossed the line. By noon the first lighthouses had gone dark.' },
  { kick: 'The early naval war', text: 'Extro has more ships and more steel. Aethia knows the waters and fights from the islands. Choose your side.' },
];

// ---- the War Report and the words around the story --------------------------------------------------------------------
export const STORY_TEXT = {
  title: 'War Report',
  button: 'War Report',
  skip: 'Skip',
  introHint: { mouse: 'Click: next page · Esc: skip', touch: 'Tap: next page' },
  replay: 'Replay the intro',
  viewAs: 'Seen from',
  warSoFar: 'The war so far',
  warSoFarText: [
    'Extro and Aethia share the grey sea and have never trusted each other. Extro builds; Aethia sails. For years Extro’s Council of Works asked to drill the seabed under Aethia’s Outer Isles, and for years Aethia refused and charged Extro’s ships heavy tolls to pass.',
    'Then the Council stopped asking. Extro’s fleet struck the Outer Isles without warning, and the naval war began. It is still early. Nobody knows how it ends.',
  ],
  chapters: 'Chapters',
  chapter: (n) => `Chapter ${n}`,
  open: 'Open',
  locked: 'Locked',
  // how a locked chapter says when it opens: left = battles still to finish (0 or more), date = a date already written out
  unlockWhen: (left, date) => [left > 0 ? `after ${left} more battle${left === 1 ? '' : 's'}` : '', date ? `on ${date}` : ''].filter(Boolean).join(' or '),
  opensLine: (when) => `Opens ${when}.`,
  playMap: 'Fight here',
  nations: 'The two nations',
  sections: { people: 'The people', places: 'Home waters', navy: 'The navy', wants: 'What they want', sees: 'How they see the war' },
  // the line over a lore quote: "Chapter 2 · Holding the Strait"
  loreHead: (n, title) => `Chapter ${n} · ${title}`,
};

// each nation as the War Report tells it (both sides fairly: neither is the villain)
export const NATION_LORE = {
  extro: {
    motto: 'We build. We endure.',
    people: 'Millions of workers, engineers and shipwrights packed into smoke-grey cities along a hard, cold coast. They are proud of what they make, and tired of rationing and dirty air.',
    places: 'Kelmouth, the capital, where the Council of Works sits. Ironport, the great naval yards on the strait. The factory coast: smokestacks, cranes and concrete harbours as far as the eye can see.',
    navy: 'The biggest fleet on the grey sea: heavy, rugged hulls in charcoal and sea green, every ship named for a storm. The carrier Monsoon and the Maelstrom battlecruisers lead it.',
    wants: 'Ore, oil and room to grow. The seabed under the Outer Isles holds all three, and Extro’s own mines are running dry.',
    sees: 'A hard step, but a needed one. Aethia sat on riches it never used while Extro’s cities choked, and it taxed every Extro ship that passed. The Council promised its people a short war, and the islanders fair treatment.',
  },
  aethia: {
    motto: 'Keep the lights burning.',
    people: 'Islanders: sailors, fishermen, lighthouse keepers and boatbuilders. Small towns and close families, where everyone knows someone at sea.',
    places: 'Seldhaven, the harbour capital on the Inner Isles. The Outer Isles, called the Lantern Chain for their lighthouses. Port Corvel and its bells, and Fennick Light on the farthest rock.',
    navy: 'Small but proud: haze-grey stealthy hulls, every ship named for a sea bird. The carrier Lammergeier and the Shearwater battlecruisers lead it, and its crews train in the worst weather on purpose.',
    wants: 'To keep its islands and its way of life, and to decide for itself who fishes and drills its waters.',
    sees: 'An invasion, plain and simple. Aethia was not blameless: it shut Extro out of the seabed and charged hard tolls. But no toll is worth a war, and every lighthouse lit again is a promise kept.',
  },
};

// the chapters, one per map, in order. Each is told from both sides; the locked teaser is shown to both.
export const CHAPTERS = [
  {
    n: 1, map: 'isles', title: 'The Outer Isles fall',
    teaser: 'Dawn over the Lantern Chain.',
    aethia: 'At dawn the Extro fleet came out of the haze: more ships than Aethia had ever seen in one place. The outer garrisons were small and the warning short. The navy fought from the coves and the lighthouse points to buy time, while the fishing boats carried families to the Inner Isles. In three days the Lantern Chain went dark, light by light. Aethia lost the islands. It did not lose its navy.',
    extro: 'For years the Council asked for drilling rights under the Outer Isles, and for years Aethia said no. So the Council stopped asking. The plan was simple: strike fast, take the islands before the autumn gales, and keep losses low on both sides. It worked, nearly. The islands fell in three days. But the Aethian fleet slipped away through reefs that no Extro chart shows, and every Extro sailor knew it would be back.',
  },
  {
    n: 2, map: 'strait', title: 'Holding the Strait',
    teaser: 'The islands are taken. Now the supply line must hold.',
    aethia: 'Aethia cannot win the islands back head-on, so it goes after what keeps the invaders there. Every shell, every ton of fuel and every drilling crew bound for the Outer Isles passes through Ironport Strait, under the smokestacks of the Extro factory coast. At dusk Aethian raiders slip out of the lighthouse coves on the far shore to hit the convoys. Close the strait, and the garrison on the islands starves.',
    extro: 'The Council’s victory hangs on one narrow channel. Ironport’s yards work day and night, the rigs in the strait pump oil for the first time in years, and the convoys must get through. Extro has the guns, the bunkers and the minefields. Aethia has quick ships and sailors who know every current. Hold the strait, and the Outer Isles stay Extro’s.',
  },
  {
    n: 3, map: 'storm', title: 'The storm counterattack',
    teaser: 'Something is moving in the autumn gales.',
    aethia: 'Aethian sailors say the sea takes a side once a year, in the autumn storms. When the first great gale rolled over the Hollow Sea, Aethia’s fleet sailed straight into it. Rain on every radar, swell over the bows, and the Extro squadrons strung out far from Ironport. This is the counterattack Aethia has waited for since the lights went out.',
    extro: 'The Council’s admirals were told the Aethians would never fight in the gales. They were wrong. Out on the open sea, in rain and lightning, the Aethian fleet came at the scattered Extro squadrons from the heart of the storm. Extro’s ships are bigger and tougher, built to take a beating. Tonight they will have to be.',
  },
];

// a few lines per map, from the player's side. Shown on the loading screen and on the unit screen before a battle.
export const LORE = {
  isles: {
    aethia: [
      'Port Corvel’s bells rang until the shells came. Make Extro pay for every street.',
      'Every lighthouse in the Lantern Chain is a lookout post now. The keepers stayed.',
      'We know every reef in these waters. Lead them onto the rocks.',
      'The fishing boats took the families out last night. The navy stays.',
    ],
    extro: [
      'The Council wants the Outer Isles taken before the autumn gales. Move fast.',
      'Mind the reefs: the Aethian charts are better than ours, and they know it.',
      'Fennick Light still signals their fleet. Take the headland.',
      'Secure the docks at Port Corvel. The drilling crews land with the second wave.',
    ],
  },
  strait: {
    aethia: [
      'Ironport Strait is the only deep water between their yards and our islands. Close it.',
      'Every tanker that clears the strait keeps the invasion alive. Stop them here.',
      'Their mines guard the channel. Our pilots know the gaps.',
      'Factory smoke hides their ships. Watch the cranes for movement.',
    ],
    extro: [
      'Hold the strait and the Outer Isles stay ours. Lose it and the garrison starves.',
      'Aethian raiders come out of the lighthouse coves at dusk. Keep the convoy lanes open.',
      'Ironport launches a new hull every week. Buy the yards that week.',
      'The rigs in this channel are why we came. Guard them.',
    ],
  },
  storm: {
    aethia: [
      'They have the steel. We have the weather.',
      'We grew up in this swell. Strike while their fleet is scattered.',
      'Under cover of the storm, the counterattack begins. Take back the sea.',
      'No lighthouses out here. Steer by the lightning and the old charts.',
    ],
    extro: [
      'They waited for the storm. Hold formation and ride it out.',
      'Out here, more steel means more ships afloat at dawn. Stand firm.',
      'Their captains know this sea. Ours will learn it tonight.',
      'Lightning on the radar, rain on the glass. Trust the guns.',
    ],
  },
};

// ---- small helpers (no game state: callers pass what they know) -----------------------------------------------------
export const chapterFor = (map) => CHAPTERS.find((c) => c.map === map) || CHAPTERS[0];
// a chapter's state: { open, left (battles still to finish, or null), date (the rule's date, or null), why ('battles' | 'date' | 'first') }
export function chapterState(c, battles = 0, now = Date.now()) {
  const r = STORY_RULES.unlock[c.n];
  if (!r) return { open: true, left: null, date: null, why: 'first' };
  const b = typeof r.battles === 'number' ? r.battles : null, d = r.date ? new Date(r.date + 'T00:00:00') : null;
  const byB = b !== null && battles >= b, byD = !!d && !isNaN(d) && now >= d.getTime();
  return { open: byB || byD, left: b === null ? null : Math.max(0, b - battles), date: d && !isNaN(d) ? d : null, why: byB ? 'battles' : byD ? 'date' : '' };
}
// the i-th lore line for a map and side (wraps round)
export function loreLine(map, nation, i = 0) {
  const set = (LORE[map] || LORE.isles)[nation === 'extro' ? 'extro' : 'aethia'];
  return set[((i % set.length) + set.length) % set.length];
}
