// Cosmetics: looks only, bought with Credits, kept for good. This file is the catalogue and the rules for owning and
// wearing things; js/gfx/paint.js and the human model draw them. What is owned and equipped lives in the save through
// js/core/economy.js, per nation for the equipped set.
import { save } from './save.js';
import { econ, fmtCredits } from './economy.js';
import { UNITS } from './config.js';
import { ranks, rankInfo, rewardWords } from './ranks.js';

export const TIERS = { free: { label: 'Standard issue', color: '#9aa7b0' }, standard: { label: 'Standard', color: '#b9c2c9' }, rare: { label: 'Rare', color: '#5aa9ff' }, epic: { label: 'Epic', color: '#b57bff' }, elite: { label: 'Elite', color: '#ffcf4a' } };
export const AIR = ['fighter', 'bomber', 'recon', 'transport', 'attackheli'];
export const PAINT_UNITS = ['patrol', 'corvette', 'battlecruiser', 'carrier', 'superdestroyer', 'reconsub', 'attacksub', 'fighter', 'bomber', 'recon', 'transport', 'attackheli'];
export const SLOTS = { back: 'Back', chest: 'Chest', belt: 'Belt and hip', face: 'Face', neck: 'Neck', limbs: 'Arms and legs', detail: 'Small details' };
export const MAX_ACCESSORIES = 4;

const P = (id, name, tier, price, desc, air = false) => ({ id: 'paint.' + id, key: id, kind: 'paint', name, tier, price, desc, air });
const H = (id, name, uniform, tier, price, desc, udesc) => [{ id: 'helmet.' + id, key: id, kind: 'helmet', name, tier, price, desc, pair: 'uniform.' + id }, { id: 'uniform.' + id, key: id, kind: 'uniform', name: uniform, tier, price, desc: udesc, pair: 'helmet.' + id }];
const A = (id, slot, name, tier, price, desc) => ({ id: 'acc.' + id, key: id, kind: 'accessory', slot, name, tier, price, desc });
// Rank-only looks: `rankOnly: n` means the item belongs to everyone who has reached rank n and to nobody else. It has no
// price, cannot be bought with Credits and is in no bundle; the Hangar shows it locked ("Reach <rank>") until then. It
// is never written to the owned list: owning it is having the rank, and XP never goes down.
// An item whose art is not made yet is listed here as false: it stays out of the Hangar, out of the rank rewards and out
// of every pool until its art is in the game and its line is switched to true.
export const ART_READY = { 'paint.rank_ltcdr': false, 'uniform.rank_radm': false };
const RK = (kind, key, rank, name, desc, extra = {}) => ({ id: kind + '.' + key, key, kind, name, tier: 'rank', price: 0, rankOnly: rank, desc, ...extra });

export const ITEMS = [
  P('battleworn', 'Battle-Worn', 'rare', 5000, 'Rust streaks, scorch marks and patched plating.'),
  P('sharkmouth', 'Shark-mouth', 'rare', 6000, 'Painted jaws and eyes on the nose. Jets and helicopters only.', true),
  P('ceremonial', 'Ceremonial White', 'epic', 12000, 'Gloss white, gold numbers, flags flying.'),
  P('stealthblack', 'Stealth Black', 'epic', 15000, 'Matte black with low-visibility grey markings.'),
  P('goldtrim', 'Gold Trim', 'elite', 30000, 'Nation colours with gold edging, gold turrets and insignia.'),
  ...H('standard', 'Standard Issue', 'Fleet fatigues', 'free', 0, 'Basic combat helmet.', 'The uniform every marine is issued.'),
  ...H('deckcrew', 'Deck Crew', 'Flight-deck jersey', 'standard', 2000, 'Padded cranial helmet with goggles.', 'Bright flight-deck jersey and float vest.'),
  ...H('arctic', 'Arctic Ops', 'Arctic parka', 'rare', 5000, 'Snow-covered helmet, knitted balaclava and snow goggles.', 'White insulated parka and snow trousers.'),
  ...H('flight', 'Flight Helmet', 'Flight suit', 'rare', 6000, 'Tinted visor and oxygen hose.', 'Flight suit with harness and G-suit.'),
  ...H('tacops', 'Tac-Ops', 'Tac-Ops kit', 'epic', 12000, 'Cut-away helmet with night-vision mount, rails and headset.', 'Plate carrier, combat shirt, gloves and kneeboard.'),
  ...H('officer', 'Bridge Officer', 'Dress uniform', 'epic', 14000, "Peaked officer's cap.", 'Dress uniform with ribbons and sword belt.'),
  ...H('diver', 'Elite Diver', 'Drysuit', 'elite', 25000, 'Full-face dive helmet with lamp.', 'Drysuit, weight belt, fins carried on the back.'),
  ...H('heavy', 'Heavy Ballistic', 'Heavy armoured suit', 'elite', 30000, 'Riot helmet with a thick clear face shield and a padded neck guard.', 'Armoured suit with neck, groin and arm plates.'),
  A('tacpack', 'back', 'Tac-Pack', 'standard', 2000, 'Compact assault pack.'),
  A('parachute', 'back', 'Parachute', 'rare', 5000, 'Packed parachute and harness.'),
  A('oxygen', 'back', 'Oxygen Tank', 'rare', 5000, 'Single breathing cylinder.'),
  A('dualoxygen', 'back', 'Dual Oxygen Tank', 'epic', 10000, 'Twin breathing cylinders.'),
  A('magpouches', 'chest', 'Mag Pouches', 'standard', 1500, 'Triple magazine pouches.'),
  A('radio', 'chest', 'Radio', 'standard', 2500, 'Chest radio with a whip antenna.'),
  A('grenades', 'chest', 'Grenade Pouches', 'rare', 4000, 'Two grenade pouches.'),
  A('flaregun', 'belt', 'Flare Gun', 'rare', 4000, 'Holstered flare pistol.'),
  A('diveknife', 'belt', 'Dive Knife', 'rare', 4500, 'Sheathed dive knife.'),
  A('sidearm', 'belt', 'Sidearm Holster', 'rare', 5000, 'Holstered pistol.'),
  A('gasmask', 'face', 'Gas Mask', 'epic', 8000, 'Full-face respirator.'),
  A('binoculars', 'neck', 'Binoculars', 'standard', 2000, 'Slung around the neck.'),
  A('kneepads', 'limbs', 'Knee Pads', 'standard', 1500, 'Hard-shell knee pads.'),
  A('shoulderpads', 'limbs', 'Shoulder Pads', 'rare', 4000, 'Armoured shoulder caps.'),
  A('padset', 'limbs', 'Shoulder and Knee Pad Set', 'epic', 7000, 'Matching shoulder and knee armour.'),
  A('dogtags', 'detail', 'Dog Tags', 'standard', 1000, 'Tags on a chain.'),
  A('chemlights', 'detail', 'Chemlights and IR Strobe', 'rare', 3000, 'Light sticks and a strobe on the webbing.'),
  // Emblems: the marking a unit wears where its nation insignia is painted (hull, turrets, wings, fin). Drawn in js/gfx/emblem.js.
  { id: 'emblem.nation', key: '', kind: 'emblem', name: 'Nation insignia', tier: 'free', price: 0, desc: 'The roundel or chevrons of your nation, as issued.' },
  RK('emblem', 'rank_cpo', 4, "Chief's Emblem", "An anchor over a ship's wheel in a rope ring, on your nation's colours. Worn in place of the nation insignia on every unit you command."),
  RK('paint', 'rank_ltcdr', 7, "Lt. Commander's Colours", 'A paint scheme for Lt. Commanders and above.'),
  RK('uniform', 'rank_radm', 11, "Rear Admiral's Uniform", 'A uniform for Rear Admirals and above.'),
  // not a look: the one unit that has to be unlocked. Bought and kept exactly like a cosmetic (id 'unit.' + the unit type).
  { id: 'unit.superdestroyer', key: 'superdestroyer', kind: 'unlock', name: 'Super Destroyer', tier: 'elite', price: UNITS.superdestroyer.unlock, desc: 'Unlocks the Super Destroyer for both nations, for good.' },
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
TIERS.rank = { label: 'Rank reward', color: '#ffcf4a' };
/** Is the item in the game for players to see? (false: its art is not made yet) */
export const ready = (id) => ART_READY[id] !== false;
/** What a rank gives, in words, for the rank page, the results screen and the PROMOTED banner. */
export function rankRewards(n) {
  const r = rankInfo(n), out = rewardWords(n);
  for (const id of r.items) if (ITEM[id] && ready(id)) out.push(`${ITEM[id].name} (rank-only ${ITEM[id].kind})`);
  return out.length ? out : ['Rank badge'];
}

// Helmet and accessory pairs that cannot be worn together: the helmet already covers the face (the Flight Helmet's oxygen
// mask, the Elite Diver's faceplate, the Heavy Ballistic's riot shield, which comes down past the chin, Arctic Ops' knitted
// balaclava with snow goggles over the eyes), so a gas mask has nowhere to go.
const CLASH = { flight: ['gasmask'], diver: ['gasmask'], heavy: ['gasmask'], arctic: ['gasmask'] };
const clashes = (helmet, acc) => !!(CLASH[helmet] && CLASH[helmet].includes(acc));
const clashWhy = (helmet, acc) => `${ITEM['helmet.' + helmet].name} already covers the face, so the ${ITEM['acc.' + acc].name} cannot be worn with it. Unequip one first.`;
// Uniform and accessory pairs that cannot be worn together: the Heavy armoured suit has its own articulated shoulder guards,
// so shoulder pads have nowhere to go (knee pads still fit: the suit leaves the knees free).
const UCLASH = { heavy: ['shoulderpads', 'padset'] };
const uclashes = (uniform, acc) => !!(UCLASH[uniform] && UCLASH[uniform].includes(acc));
const uclashWhy = (uniform, acc) => `The ${ITEM['uniform.' + uniform].name} already has shoulder guards, so the ${ITEM['acc.' + acc].name} cannot be worn with it. Unequip one first.`;

export const cosmetics = {
  get owned() { return save.data.econ.owned; },
  owns(id) { const it = ITEM[id]; if (!it || !ready(id)) return false; return it.rankOnly ? ranks.reached(it.rankOnly) : it.price === 0 || this.owned.includes(id); },
  // may this unit type be deployed? Every unit but the Super Destroyer always can.
  unlocked(type) { const d = UNITS[type]; return !d || !d.unlock || this.owns('unit.' + type); },
  // the equipped set for a nation: { paint: { unitType: schemeKey }, helmet, uniform, acc: [keys] }
  set(nation) { const e = save.data.econ.equip; const s = e[nation] || (e[nation] = {}); s.paint = s.paint || {}; s.acc = s.acc || []; s.helmet = s.helmet || 'standard'; s.uniform = s.uniform || 'standard'; s.emblem = s.emblem || ''; return s; },
  // the emblem this nation's units wear ('' = the nation insignia), if the player may still wear it
  emblemFor(nation) { const k = this.set(nation).emblem; return k && this.owns('emblem.' + k) ? k : ''; },

  // Buying a helmet also unlocks its uniform (and the other way round). Returns { ok } or { ok: false, need }.
  buy(id) {
    const it = ITEM[id]; if (!it) return { ok: false };
    if (this.owns(id)) return { ok: true };
    if (it.rankOnly || !ready(id)) return { ok: false, rank: it.rankOnly }; // a rank-only look is earned, never bought
    if (econ.credits < it.price) return { ok: false, need: it.price - econ.credits };
    if (!econ.spend(it.price)) return { ok: false, need: it.price - econ.credits };
    this.owned.push(id); if (it.pair && !this.owned.includes(it.pair)) this.owned.push(it.pair);
    save.write(); return { ok: true };
  },
  // can this unit type wear this item? Only paint is tied to a unit: an aircraft-only scheme fits jets and helicopters,
  // nothing else. (Helmets, uniforms and accessories are the marine's.)
  fits(id, unitType) { const it = ITEM[id]; return !!it && (it.kind !== 'paint' || (PAINT_UNITS.includes(unitType) && (!it.air || AIR.includes(unitType)))); },
  paintFor(nation, unitType) { const k = this.set(nation).paint[unitType]; return k && this.owns('paint.' + k) && this.fits('paint.' + k, unitType) ? k : ''; },
  isEquipped(nation, id, unitType) {
    const it = ITEM[id], s = this.set(nation); if (!it) return false;
    if (it.kind === 'paint') return s.paint[unitType] === it.key && this.fits(id, unitType);
    if (it.kind === 'emblem') return this.emblemFor(nation) === it.key;
    if (it.kind === 'helmet') return s.helmet === it.key;
    if (it.kind === 'uniform') return s.uniform === it.key;
    return s.acc.includes(it.key);
  },
  // Equip (or take off). unitType: for paint, one unit type or 'all'. Returns { ok } or { ok: false, why }; for paint
  // also { on (true: painted, false: removed), done, skipped }: how many unit types changed and how many cannot wear it.
  toggle(nation, id, unitType) {
    const it = ITEM[id], s = this.set(nation); if (!it || !this.owns(id)) return { ok: false, why: 'Not owned yet.' };
    if (it.kind === 'paint') {
      const all = unitType === 'all' ? PAINT_UNITS : [unitType], types = all.filter((t) => this.fits(id, t)), skipped = all.length - types.length;
      if (!types.length) return { ok: false, why: it.air ? 'Jets and helicopters only.' : 'This unit cannot wear it.', skipped };
      const off = types.every((t) => s.paint[t] === it.key);
      for (const t of types) { if (off) delete s.paint[t]; else s.paint[t] = it.key; }
      save.write(); return { ok: true, on: !off, done: types.length, skipped };
    } else if (it.kind === 'emblem') { s.emblem = s.emblem === it.key ? '' : it.key; }
    else if (it.kind === 'helmet') {
      const next = s.helmet === it.key ? 'standard' : it.key, bad = s.acc.find((k) => clashes(next, k));
      if (bad) return { ok: false, why: clashWhy(next, bad) };
      s.helmet = next;
    }
    else if (it.kind === 'uniform') {
      const next = s.uniform === it.key ? 'standard' : it.key, bad = s.acc.find((k) => uclashes(next, k));
      if (bad) return { ok: false, why: uclashWhy(next, bad) };
      s.uniform = next;
    }
    else {
      const i = s.acc.indexOf(it.key);
      if (i >= 0) s.acc.splice(i, 1);
      else {
        if (clashes(s.helmet, it.key)) return { ok: false, why: clashWhy(s.helmet, it.key) };
        if (uclashes(s.uniform, it.key)) return { ok: false, why: uclashWhy(s.uniform, it.key) };
        const clash = s.acc.find((k) => ITEM['acc.' + k] && ITEM['acc.' + k].slot === it.slot);
        if (clash) return { ok: false, why: `The ${SLOTS[it.slot].toLowerCase()} slot already holds ${ITEM['acc.' + clash].name}. Unequip something first.` };
        if (s.acc.length >= MAX_ACCESSORIES) return { ok: false, why: `You can wear ${MAX_ACCESSORIES} accessories at once. Unequip something first.` };
        s.acc.push(it.key);
      }
    }
    save.write(); return { ok: true };
  },
  // what a marine of this nation should be built with (the player's set, or a preview set)
  outfit(nation, over = null) { const s = this.set(nation); return { helmet: (over && over.helmet) || s.helmet, uniform: (over && over.uniform) || s.uniform, acc: (over && over.acc) || s.acc.slice() }; },
  // something for a few of the other side's and our own units to wear, so the looks are seen in action
  randomPaint(unitType) { const pool = ITEMS.filter((i) => i.kind === 'paint' && !i.rankOnly && (!i.air || AIR.includes(unitType))); return pool[Math.floor(Math.random() * pool.length)].key; },
  randomOutfit() { const hs = ITEMS.filter((i) => i.kind === 'helmet' && !i.rankOnly), as = ITEMS.filter((i) => i.kind === 'accessory'), h = hs[Math.floor(Math.random() * hs.length)].key, acc = []; for (let k = 0; k < 2; k++) { const a = as[Math.floor(Math.random() * as.length)]; if (!acc.some((x) => ITEM['acc.' + x].slot === a.slot) && !clashes(h, a.key) && !uclashes(h, a.key)) acc.push(a.key); } return { helmet: h, uniform: h, acc }; },
  priceText(it) { return it.rankOnly ? `Reach ${rankInfo(it.rankOnly).name}` : it.price ? fmtCredits(it.price) : 'Free'; },
};
