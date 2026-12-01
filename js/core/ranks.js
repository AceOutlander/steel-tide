// Ranks: the one table that says what every rank is, what it takes and what it gives, plus the few pure functions that
// read it. A rank is never stored: it is always worked out from one number, the player's total rank XP (save.data.econ.xp),
// so a rank that was bought later (which only lifts XP to that rank's threshold) cannot be told from an earned one.
// XP comes from the same events as Credits and nothing else; js/core/economy.js is the only code that adds it.
import { save } from './save.js';

const ANCHOR = '⚓';

// "Rank Up Now" prices in Canadian dollars. Data for display only: nothing in the game takes a payment for a rank, and
// the area that shows these is drawn only when the Credit store's own switch is on (js/core/storeconfig.js).
export const RANK_PRICE_CAD = { low: 0.99, mid: 2.99, high: 4.99 };
export const FAST_TRACK = { id: 'fasttrack_lieutenant', name: 'Fast-Track to Lieutenant', rank: 6, cad: 4.99 };

// n: rank number. xp: total XP needed. credits: paid once when the rank is reached. bonus: percent more Credits from
// battles (the highest one reached counts, they are not added together). items: rank-only looks (js/core/cosmetics.js).
// nametag: the plate the player's name wears in the kill feed. cad: the Rank Up Now price (null: cannot be bought).
const R = (n, name, short, xp, o = {}) => ({ n, name, short, xp, credits: o.credits || 0, bonus: o.bonus || 0, items: o.items || [], nametag: o.nametag || '', cad: n === 1 ? null : n <= 5 ? RANK_PRICE_CAD.low : n <= 9 ? RANK_PRICE_CAD.mid : RANK_PRICE_CAD.high });
export const RANKS = [
  R(1, 'Seaman Recruit', 'SR', 0),
  R(2, 'Seaman', 'SN', 5000, { credits: 1000 }),
  R(3, 'Petty Officer', 'PO', 15000, { credits: 2000 }),
  R(4, 'Chief Petty Officer', 'CPO', 35000, { items: ['emblem.rank_cpo'] }),
  R(5, 'Ensign', 'ENS', 60000, { credits: 3000 }),
  R(6, 'Lieutenant', 'LT', 100000, { bonus: 10 }),
  R(7, 'Lt. Commander', 'LCDR', 150000, { items: ['paint.rank_ltcdr'] }),
  R(8, 'Commander', 'CDR', 220000, { credits: 5000 }),
  R(9, 'Captain', 'CAPT', 300000, { bonus: 20 }),
  R(10, 'Commodore', 'CDRE', 400000, { bonus: 30 }),
  R(11, 'Rear Admiral', 'RADM', 520000, { items: ['uniform.rank_radm'], nametag: 'silver' }),
  R(12, 'Admiral', 'ADM', 700000, { bonus: 50, nametag: 'gold' }),
];
export const MAX_RANK = RANKS.length;

// ---- XP: every number is in this one block -------------------------------------------------------------------------------------
// The aim: a normal battle is worth about 2,000 to 3,000 rank XP in ANY unit. A poor one (lost, no kills) is a little
// under, a great one a little over, and there is no wall: more always earns more, only less and less.
// XP is still counted from what a battle pays in Credits before any bonus, so a server can work out the same XP from the
// battle report it already checks (ships, aircraft, infantry, participation, win, and `by`: the kill pay split by the
// unit type the player was in). Credits themselves are not changed by anything here.
//
//   XP for a battle = ease( participation + win (if won) + the sum over unit types of unit[type] x kill pay earned in it )
//
// Why a rate per unit: what a unit can sink differs enormously. Measured on 53 twelve-minute battles (both nations, every
// unit type, the old rule of 1 XP a Credit + 900): a Super Destroyer made 6,400 to 9,525 Credits of kills a battle, a
// Battlecruiser 3,450 to 4,875, a Corvette 1,090 to 1,875, a Fighter 725 to 1,100, a Patrol Boat 0 to 600, and the three
// unarmed scouts and transports nothing. Each rate is about 550 divided by that unit's average, so an average battle's
// kills are worth about 550 XP in every armed unit. (The patrol boat and the marine, whose crews made next to nothing in
// the measured battles, are set by hand: a person at the gun does better than the crew did.)
// The same 53 battles under this rule: every one between 2,000 and 3,225 XP; unit averages 2,000 (transport) to 2,950.
export const XP = {
  participation: 2000,   // XP for taking part in a battle (it was 900): what an unarmed scout or a transport earns
  win: 400,              // XP more for winning it (it was 1,000)
  // XP per Credit of kill and assist pay, by the unit the player was in when it was earned
  unit: {
    patrol: 1.5, corvette: 0.38, battlecruiser: 0.125, carrier: 0.32, superdestroyer: 0.07,
    reconsub: 1, attacksub: 0.27,
    fighter: 0.6, bomber: 0.6, recon: 1, transport: 1, attackheli: 0.4,
    marine: 1.5,
  },
  other: 0.5,            // a unit type not in the list, or kill pay with no unit recorded
  // The soft cap. Up to `from` XP a battle counts in full. Above it, what is over counts as span x ln(1 + over / span):
  // it never stops rising, it only slows. With from 3,000 and span 1,500: 3,500 counts as 3,432, 4,000 as 3,766,
  // 5,000 as 4,271, 6,000 as 4,648 and 9,000 as 5,414.
  soft: { from: 3000, span: 1500 },
  // A save from before ranks is converted once from its service record (js/core/economy.js adoptServiceRecord): each kill
  // on record at this many XP a Credit of its hull value, each battle played at this many XP. Unchanged from the first rule.
  legacy: { kill: 1, battle: 900 },
};
// Hook for subscriptions (+25% to +150% rank XP later): percent on top of the XP earned. Nothing gives any today.
export function xpBonusPct() { return 0; }
export function xpMultiplier() { return 1 + xpBonusPct() / 100; }
/** the soft cap: XP in, XP that counts out (see XP.soft). Never less than what a smaller battle would give. */
export function xpEase(x) { const s = XP.soft; return x <= s.from ? x : s.from + s.span * Math.log(1 + (x - s.from) / s.span); }
/** XP per Credit of kill pay earned in this unit type */
export const xpUnitRate = (type) => (Object.prototype.hasOwnProperty.call(XP.unit, type) ? XP.unit[type] : XP.other);
/** kill and assist XP before the soft cap, from kill pay by unit type ({ corvette: 1250, fighter: 300 }) */
export function xpForKills(by) { let x = 0; for (const t in by || {}) x += Math.max(0, Number(by[t]) || 0) * xpUnitRate(t); return x; }
// the kill pay of a battle summary by unit type. A summary without the split (written before it existed, or by a caller
// that has only the five totals) is counted at the `other` rate.
const killPay = (b) => { const tot = (b.ships || 0) + (b.aircraft || 0) + (b.infantry || 0), by = b.by && typeof b.by === 'object' ? b.by : null; if (!by) return { other: tot }; let seen = 0; for (const t in by) seen += Math.max(0, Number(by[t]) || 0); return seen === tot ? by : { other: tot }; };
/**
 * The parts of one finished battle's XP, from its summary (the numbers a server would use too):
 * { participation, kills, win, total, raw (before the soft cap), eased (true if the soft cap took something) }.
 * The parts add up to the total. A boost (mult) is applied after the soft cap, so +25% is a real +25%.
 */
export function xpParts(b, mult = xpMultiplier()) {
  const part = (b.participation || 0) > 0 ? XP.participation : 0, win = (b.win || 0) > 0 ? XP.win : 0, k = xpForKills(killPay(b));
  if (!part && !win && !k) return { participation: 0, kills: 0, win: 0, total: 0, raw: 0, eased: false };
  const raw = part + k + win, total = Math.round(xpEase(raw) * mult), p = Math.round(part * mult), w = Math.round((xpEase(raw) - xpEase(part + k)) * mult);
  return { participation: p, kills: total - p - w, win: w, total, raw: Math.round(raw), eased: raw > XP.soft.from };
}
/** XP for one finished battle, from its summary. */
export function xpForBattle(b, mult = xpMultiplier()) { return xpParts(b, mult).total; }
/** While a battle is being fought: the XP its kills are worth so far (taking part and the win are added when it ends). */
export function xpDuringBattle(by, mult = xpMultiplier()) { return Math.round((xpEase(XP.participation + xpForKills(by)) - XP.participation) * mult); }

// ---- reading the ladder ----------------------------------------------------------------------------------------------------------
/** Rank number (1 to 12) for a total XP. */
export function rankOf(xp) { let n = 1; for (const r of RANKS) if (xp >= r.xp) n = r.n; return n; }
export const rankInfo = (n) => RANKS[Math.min(MAX_RANK, Math.max(1, Math.round(n) || 1)) - 1];
/** Where a total XP stands: { rank, next (null at the top), into, span, frac 0..1, left }. */
export function progress(xp) {
  const rank = rankInfo(rankOf(xp)), next = rank.n < MAX_RANK ? RANKS[rank.n] : null;
  if (!next) return { rank, next: null, into: 0, span: 0, frac: 1, left: 0 };
  const into = xp - rank.xp, span = next.xp - rank.xp;
  return { rank, next, into, span, frac: Math.min(1, Math.max(0, into / span)), left: next.xp - xp };
}
/** Percent more Credits a rank earns: the highest bonus on the ladder up to that rank (never a sum). */
export function rankBonusPct(n) { let b = 0; for (const r of RANKS) if (r.n <= n && r.bonus > b) b = r.bonus; return b; }
// Hook for any other Credits bonus (a subscription's, an event's). Nothing gives any today.
export function otherCreditsBonusPct() { return 0; }
/**
 * The one place Credits bonuses are combined. They ADD: percentages are summed and applied once, to what a battle pays
 * (kills, assists, participation, the win bonus). Admiral (+50%) with a +25% bonus from elsewhere pays +75%, not +87.5%.
 * Returns the multiplier and its parts.
 */
export function creditsBonus(rank) { const r = rankBonusPct(rank), o = otherCreditsBonusPct(); return { rankPct: r, otherPct: o, pct: r + o, mult: 1 + (r + o) / 100 }; }

/** What a rank gives in words, without its rank-only looks (js/core/cosmetics.js adds those): ['1,000⚓', '+10% Credits', ...]. */
export function rewardWords(n) {
  const r = rankInfo(n), out = [];
  if (r.credits) out.push(r.credits.toLocaleString('en-US') + ANCHOR);
  if (r.bonus) out.push(`+${r.bonus}% Credits`);
  if (r.nametag) out.push(`${r.nametag === 'gold' ? 'Gold' : 'Silver'} nametag`);
  return out;
}
export const fmtXp = (n) => Math.round(n).toLocaleString('en-US');
export const fmtCad = (n) => '$' + n.toFixed(2) + ' CAD';

// ---- the player ------------------------------------------------------------------------------------------------------------------
export const ranks = {
  get xp() { return Math.max(0, Math.floor(Number(save.data.econ.xp) || 0)); },
  get rank() { return rankOf(this.xp); },
  get info() { return rankInfo(this.rank); },
  get progress() { return progress(this.xp); },
  /** has the player reached this rank? (rank-only looks ask this) */
  reached(n) { return this.rank >= n; },
};

/**
 * Who the player is wherever a name is shown (kill feed, score sheet): the name, the rank (for the badge and the
 * silver or gold plate) and the subscription tier (null until subscriptions exist; js/ui/insignia.js already knows how
 * to dress 'hunter' ... 'champion'). The name is the player's callsign (js/core/names.js keeps it in the save: a guest is
 * "Sailor" and four digits until they pick one).
 */
export function playerIdentity() { const r = ranks.info, p = save.data.profile; return { name: (p && p.callsign) || 'Sailor', rank: r.n, rankName: r.name, sub: null }; }
