// Saving: one versioned localStorage key holding settings, last picks and lifetime stats.
import { DEFAULT_KEYS, DIFFICULTY } from './config.js';

const KEY = 'steelTide.save.v1';
const defaults = () => ({
  v: 1,
  settings: { fast: false, fastAsked: false, quality: 'auto', autoQuality: true, guardStep: 0, resScale: 1, fov: 70, sens: 1, invertY: false, invertPlane: false, shake: 0.5, headBob: 1, motionBlur: false, timeOfDay: 'map', weather: 'map', map: 'isles', lookV: 2, colorblind: false, radarLegend: false, radarZoom: {}, aimAssist: 'full', difficulty: 'normal', sfx: 0.8, music: 0.35, voice: 0.8, keys: {} },
  last: { nation: 'aethia', unit: 'patrol' },
  stats: { kills: {}, sinkings: 0, aircraft: 0, battlesWon: 0, battlesLost: 0, deaths: 0 },
  // Credits and what they bought. Local until accounts exist; js/core/economy.js is the only code that changes it.
  // xp: total rank XP (the rank is worked out from it, js/core/ranks.js); rankPaid: the highest rank whose reward is paid.
  // names: the custom names bought for unit types, per nation: { aethia: { corvette: 'DeathBringer' }, extro: {} } (js/core/names.js).
  // guns: the marines' guns (js/core/loadout.js): guns, attachments, reticle colours, shields (sh) and melee weapons (ml) bought, challenge counters, the loadout
  //   saved per nation. A save from before the Gunsmith has none: it gets this empty block, which means "the default guns".
  econ: { credits: 0, battles: 0, queue: [], owned: [], equip: { aethia: {}, extro: {} }, xp: 0, rankPaid: 1, names: { aethia: {}, extro: {} }, guns: { own: [], att: [], ret: [], sh: [], ml: [], ch: {}, load: {} }, skins: { items: [], eq: {}, week: -1, n: 0, seq: 0, last: null } },
  // Who the player is. callsign: the name shown with the rank badge ('' until js/core/names.js gives a guest "Sailor####");
  // picked: the player typed it themselves; asked: the first-play prompt has been answered or skipped.
  profile: { callsign: '', picked: false, asked: false },
  // names the player has reported, waiting for a backend to take them (js/core/report.js)
  reports: [],
  // the story (js/core/story.js): intro = the first-launch intro has been seen or skipped (js/ui/intro.js)
  story: { intro: false },
});

export const save = {
  data: defaults(),
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw), def = defaults();
        // a save from before ranks has no XP: its service record is counted once (econ.adoptServiceRecord)
        if (d && d.v === 1) this.legacyXp = !(d.econ && typeof d.econ.xp === 'number');
        if (d && d.v === 1) this.data = { v: 1, settings: { ...def.settings, ...d.settings }, last: { ...def.last, ...d.last }, stats: { ...def.stats, ...d.stats }, econ: { ...def.econ, ...(d.econ || {}), equip: { aethia: {}, extro: {}, ...((d.econ || {}).equip || {}) }, names: { aethia: {}, extro: {}, ...((d.econ || {}).names || {}) } },
          // (added after the first saves were written: an older save simply gets the defaults)
          profile: { ...def.profile, ...(d.profile && typeof d.profile === 'object' ? d.profile : {}) }, reports: Array.isArray(d.reports) ? d.reports : [], story: { ...def.story, ...(d.story && typeof d.story === 'object' ? d.story : {}) } };
        // (before the maps, the time of day and weather were Midday / Clear unless chosen: from now on they follow the map)
        const st = this.data.settings; if (st && !(d && d.settings && d.settings.lookV === 2)) { if (st.timeOfDay === 'day') st.timeOfDay = 'map'; if (st.weather === 'clear') st.weather = 'map'; st.lookV = 2; }
      }
    } catch { /* private mode or corrupt save: start fresh */ }
    return this.data;
  },
  legacyXp: false,
  frozen: false, // set just before the page reloads for a change of account: nothing more is written from this session
  write() { if (this.frozen) return; try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* ignore */ } },
  get settings() { return this.data.settings; },
  get stats() { return this.data.stats; },
  get diff() { return DIFFICULTY[this.data.settings.difficulty] || DIFFICULTY.normal; },
  keysFor(action) { return this.data.settings.keys[action] || DEFAULT_KEYS[action] || []; },
  addKill(unitKey, kind) {
    const s = this.data.stats; s.kills[unitKey] = (s.kills[unitKey] || 0) + 1;
    if (kind === 'ship' || kind === 'sub') s.sinkings++; else if (kind === 'jet' || kind === 'heli') s.aircraft++;
    this.write();
  },
};
