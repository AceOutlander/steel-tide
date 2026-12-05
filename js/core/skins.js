// Weapon skins (item 13 of the Mega Build, run A): the 11 rarity tiers, the catalogue, the free drops after a battle, the
// trade-up and the fairness limits. Imports nothing, so Node can check it (tools/tests/skincheck.node.mjs) and a server can
// run the same file. Every number the owner has not set is marked `placeholder`.
//
// The rules (the owner's, docs: section 13 of the dev plan):
// - Skins are LOOKS ONLY: no stat, size, hit box, sight line, aim point or muzzle changes (FAIR below; the check measures it).
// - No paid random boxes, no trading or selling, no cash-out. Skins come from free drops after battles (capped per week),
//   from the trade-up (10 of one rarity -> 1 of the next), and later from Battle Pass / event rewards and a direct purchase
//   of a NAMED skin in the shop (`SOURCES`: hooks only, "Coming soon"; nothing here touches money).
// - Knives are the rarest items: only Exotic and up, far less often than a gun skin of the same tier; a Godly knife is the
//   rarest item of all. The drop chance of every rarity is shown in the game (`dropChances()`, the Drop chances panel).
// - Every copy of a skin looks the same (no wear). A copy may be the Kill Counter version (`kc`: a small screen on the gun
//   counting the player's kills with that copy).

// ---- the tiers, lowest first. color: the name and the card border; anim: the card's animated border (css/skins.css) -------
export const RARITIES = [
  { id: 'common', name: 'Common', color: '#a3acb4', anim: '' },
  { id: 'uncommon', name: 'Uncommon', color: '#5cbf62', anim: '' },
  { id: 'rare', name: 'Rare', color: '#4a8fe7', anim: '' },
  { id: 'epic', name: 'Epic', color: '#a15ee6', anim: '' },
  { id: 'legendary', name: 'Legendary', color: '#E6C35C', anim: '' },   // the owner's: warm, soft gold, not lemon
  { id: 'mythic', name: 'Mythic', color: '#ee6fb6', anim: '' },
  { id: 'elite', name: 'Elite', color: '#e5484d', anim: '' },
  { id: 'exotic', name: 'Exotic', color: '#2ccfbe', anim: 'shimmer' },
  { id: 'ethereal', name: 'Ethereal', color: '#ff9a3d', anim: 'particles' },
  { id: 'sovereign', name: 'Sovereign', color: '#93d6ff', anim: 'sovereign' },
  { id: 'godly', name: 'Godly', color: '#ffffff', anim: 'prismatic' },
];
export const RARITY = Object.fromEntries(RARITIES.map((r, i) => [r.id, { ...r, n: i }]));
export const KNIFE_FROM = 'exotic';   // knives exist only at this tier and above

// What each tier may change on the model (the owner's ladder). The look code (js/units/v2/skinlook.js) keeps to it.
export const STRUCTURE = {
  common: 'paint and materials only', uncommon: 'paint and materials only', rare: 'paint and materials only', epic: 'paint and materials only', legendary: 'paint and materials only',
  mythic: 'small glowing add-ons', elite: 'parts replaced (barrel, magazine, stock)', exotic: 'the silhouette changes: things grow on the gun',
  ethereal: 'animated and floating parts', sovereign: 'most of the gun rebuilt', godly: 'nearly unrecognisable',
};

// ---- the catalogue. item: the gun or knife id it is for; look: the recipe in skinlook.js. Our own names and designs. ------
export const SKINS = [
  // the M4A1 ladder (the owner's example ladder, one skin per tier)
  { id: 'm4a1.rusted', item: 'm4a1', rarity: 'common', name: 'Rusted', desc: 'Weathered steel, flaking paint and salt rust.' },
  { id: 'm4a1.greencamo', item: 'm4a1', rarity: 'uncommon', name: 'Green Camo', desc: 'Classic woodland and naval green camouflage.' },
  { id: 'm4a1.digitalocean', item: 'm4a1', rarity: 'rare', name: 'Digital Ocean', desc: 'Blue and teal pixel camouflage.' },
  { id: 'm4a1.deepfreeze', item: 'm4a1', rarity: 'epic', name: 'Deepfreeze', desc: 'Dark glossy black ice, frost cracks and cold blue highlights.' },
  { id: 'm4a1.glass', item: 'm4a1', rarity: 'legendary', name: 'Glass', desc: 'A clear glass body with the working parts inside on show.' },
  { id: 'm4a1.prismatic', item: 'm4a1', rarity: 'mythic', name: 'Prismatic', desc: 'A slowly shifting rainbow finish with glowing edge lines.' },
  { id: 'm4a1.pulse', item: 'm4a1', rarity: 'elite', name: 'Pulse Rifle', desc: 'Turned into an energy rifle: glowing coils and vents, an energy cell for a magazine, pulse shots.' },
  { id: 'm4a1.kraken', item: 'm4a1', rarity: 'exotic', name: 'Kraken', desc: 'Barnacles and coral grow over it, a tentacle wraps the barrel, glowing spots; it slowly breathes.' },
  { id: 'm4a1.phantomtide', item: 'm4a1', rarity: 'ethereal', name: 'Phantom Tide', desc: 'A ghostly see-through rifle in drifting mist; its parts float apart and drift back.' },
  { id: 'm4a1.crownforge', item: 'm4a1', rarity: 'sovereign', name: 'Crown Forge', desc: 'Light blue crystal and silver, an ornate stock and barrel, crystal shards circling it.' },
  { id: 'm4a1.leviathan', item: 'm4a1', rarity: 'godly', name: 'Leviathan', desc: 'A living sea creature of a weapon: scales, fins, a glowing eye, a jaw that opens when it fires.' },
  // Karambit finishes (knives: Exotic and up only)
  { id: 'karambit.tidal', item: 'karambit', rarity: 'exotic', name: 'Tidal', desc: 'A blade of rolling sea blue with a moving wave line and foam along the edge.' },
  { id: 'karambit.abyss', item: 'karambit', rarity: 'ethereal', name: 'Abyss', desc: 'Deep-sea black glass with a cold glow inside and motes drifting round the blade.' },
  { id: 'karambit.gilded', item: 'karambit', rarity: 'sovereign', name: 'Gilded', desc: 'Engraved gold with rope and anchor scrollwork, a light blue enamel ring.' },
  { id: 'karambit.molten', item: 'karambit', rarity: 'sovereign', name: 'Molten', desc: 'Black stone with glowing lava running in its cracks.' },
  { id: 'karambit.aethiandawn', item: 'karambit', rarity: 'godly', name: 'Aethian Dawn', desc: 'A blade of sunrise light, gold to rose to sky blue, with a halo of dawn rays.' },
];
export const SKIN = Object.fromEntries(SKINS.map((s) => [s.id, s]));
export const KNIVES = ['karambit', 'butterfly'];
export const isKnife = (item) => KNIVES.includes(item);
export const skinsFor = (item) => SKINS.filter((s) => s.item === item);

// ---- how skins are earned (only the free ways work today) -------------------------------------------------------------
// The direct purchase of a named skin, the Battle Pass and event rewards (holiday skins, the advent calendar) are hooks: shown
// as "Coming soon". The owner sets prices and money later; nothing in the game charges for a skin.
export const SOURCES = { drop: true, tradeup: true, shop: false, battlepass: false, event: false };

// ---- free drops after a battle ---------------------------------------------------------------------------------------------
// After every battle the player took part in, one free drop, until `perWeek` drops have been given in that week (weeks start
// on Monday, local time). A drop is a knife with chance `knife` (then a knife tier by `knifeWeights`), else a gun skin with a
// tier by `weights`; the skin is picked evenly among the catalogue's skins of that tier. `killCounter`: the share of drops and
// trade-ups that come as the Kill Counter version.
export const DROPS = {
  weights: { common: 40, uncommon: 25, rare: 15, epic: 9, legendary: 5, mythic: 3, elite: 1.6, exotic: 0.8, ethereal: 0.35, sovereign: 0.17, godly: 0.08 },
  knife: 0.004,
  knifeWeights: { exotic: 70, ethereal: 20, sovereign: 8, godly: 2 },
  perWeek: 7, perBattle: 1, killCounter: 0.1,
  placeholder: ['weights', 'knife', 'knifeWeights', 'perWeek', 'perBattle', 'killCounter'],
};
// ---- the trade-up: `n` skins of one tier -> one random skin of the next tier (free, in the game only) ------------------------
// From `knifeFrom` up (the tier just below Exotic), a trade-up of gun skins gives a knife with chance `knife` (when the next
// tier has knives); `n` knives of one tier always give a knife of the next. Godly cannot be traded up.
export const TRADEUP = { n: 10, knife: 0.1, knifeFrom: 'elite', placeholder: ['n', 'knife'] };

// ---- fairness limits (checked by tools/tests/skincheck.js and skincheck.node.mjs) ------------------------------------------
//   grow ....... metres the skinned gun's box may reach past the plain gun's on any side (add-ons included, animation too)
//   reach ...... metres from the gun's box that floating parts and particles may drift
//   ads ........ share of the screen the skin may cover through the default sight MORE than the plain gun (0.004 = 0.4%)
//   centre ..... the sight picture's middle (this radius, a share of the screen height) must be exactly as clear as the plain gun's
//   glow ....... the brightest emissive colour a skin may use (no light that lights up the surroundings: skins add NO lights)
//   far ........ detail levels from which a skin draws paint only (no add-ons, no glow): nothing shows from far that the plain gun does not
export const FAIR = { grow: 0.035, reach: 0.06, ads: 0.004, centre: 0.06, glow: 1.6, far: 1, placeholder: ['grow', 'reach', 'ads', 'centre', 'glow'] };

// the first-person gun inspect (tap the inspect key with a gun in hand): seconds, and how long the key may be held for a tap
export const INSPECT = { len: 3.2, tap: 0.22, placeholder: ['len', 'tap'] };

// ---- pure logic (no save, no Math.random: an rng is passed in, so a server and the checks can run it) ----------------------
const order = (r) => RARITY[r].n;
export const nextRarity = (r) => (RARITIES[order(r) + 1] || null)?.id || null;
const pick = (rng, list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
function weighted(rng, w) { const ks = Object.keys(w).filter((k) => w[k] > 0), tot = ks.reduce((a, k) => a + w[k], 0); let x = rng() * tot; for (const k of ks) { x -= w[k]; if (x < 0) return k; } return ks[ks.length - 1]; }
// only tiers that have skins of that kind can come out (the weights of empty tiers are not used)
const pool = (rarity, knife) => SKINS.filter((s) => s.rarity === rarity && isKnife(s.item) === knife);
const live = (w, knife) => Object.fromEntries(Object.entries(w).filter(([r]) => pool(r, knife).length));

/** the chance of each tier, as shown in the game: [{ rarity, name, color, gun, knife, total }] (0..1), plus the sums */
export function dropChances() {
  const gw = live(DROPS.weights, false), kw = live(DROPS.knifeWeights, true), gt = Object.values(gw).reduce((a, b) => a + b, 0), kt = Object.values(kw).reduce((a, b) => a + b, 0);
  const pk = kt > 0 ? DROPS.knife : 0;
  const rows = RARITIES.map((r) => { const gun = gt ? ((gw[r.id] || 0) / gt) * (1 - pk) : 0, knife = kt ? ((kw[r.id] || 0) / kt) * pk : 0; return { rarity: r.id, name: r.name, color: r.color, gun, knife, total: gun + knife }; });
  return { rows, gun: 1 - pk, knife: pk, perWeek: DROPS.perWeek, perBattle: DROPS.perBattle };
}
/** one free drop: { skin, kc } */
export function rollDrop(rng) {
  const kw = live(DROPS.knifeWeights, true), knife = Object.keys(kw).length > 0 && rng() < DROPS.knife;
  const rarity = weighted(rng, knife ? kw : live(DROPS.weights, false));
  return { skin: pick(rng, pool(rarity, knife)).id, kc: rng() < DROPS.killCounter };
}
/** may these skins (ids) be traded up? -> { ok, why, rarity, knives } */
export function tradeCheck(ids) {
  if (!Array.isArray(ids) || ids.length !== TRADEUP.n) return { ok: false, why: `Pick exactly ${TRADEUP.n} skins.` };
  const S = ids.map((id) => SKIN[id]); if (S.some((s) => !s)) return { ok: false, why: 'One of those skins does not exist.' };
  const r = S[0].rarity; if (S.some((s) => s.rarity !== r)) return { ok: false, why: 'All ten must be of the same rarity.' };
  const nx = nextRarity(r); if (!nx) return { ok: false, why: `${RARITY[r].name} is the highest rarity: it cannot be traded up.` };
  const knives = S.every((s) => isKnife(s.item)); if (!knives && S.some((s) => isKnife(s.item))) return { ok: false, why: 'Knives trade up with knives only.' };
  if (!pool(nx, knives).length && !(knives ? false : pool(nx, true).length)) return { ok: false, why: `There are no ${RARITY[nx].name} ${knives ? 'knives' : 'skins'} yet.` };
  return { ok: true, why: '', rarity: r, next: nx, knives };
}
/** the trade-up's result for ten skins (ids): { skin, kc } or { ok: false, why } */
export function tradeUp(rng, ids) {
  const c = tradeCheck(ids); if (!c.ok) return c;
  const canKnife = pool(c.next, true).length > 0 && order(c.rarity) >= order(TRADEUP.knifeFrom), guns = pool(c.next, false);
  const knife = c.knives || !guns.length || (canKnife && rng() < TRADEUP.knife);
  return { ok: true, skin: pick(rng, pool(c.next, knife)).id, kc: rng() < DROPS.killCounter };
}
/** the week a time falls in (Monday-based, local time): drops are counted per week */
export function weekKey(t = Date.now()) { const d = new Date(t), day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)); return Math.floor((day - 4) / 7); }   // (1970-01-05 was a Monday: day 4)
/** a seeded rng (mulberry32), for checks */
export function seeded(seed = 1) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
