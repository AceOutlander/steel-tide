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

// ---- XP ----------------------------------------------------------------------------------------------------------------------
// XP is counted from the Credits a battle pays before any bonus, part by part: the same five numbers the battle report
// already carries (ships, aircraft, infantry up to its limit, participation, the win bonus). So a server can work out the
// same XP from the report it already checks, and nothing new has to be trusted.
// The rates: XP per Credit of each part. Kills, assists and the win bonus count one for one; taking part counts three
// times (900 XP for the 300 Credits), so a battle with few kills is still worth playing for rank. Tuned on 21 measured
// twelve-minute battles in eight unit types (Credits 1,025 to 6,075): XP 1,625 to 6,675, median 2,376, mean 2,960.
export const XP_RATE = { kills: 1, participation: 3, win: 1 };
// Hook for subscriptions (+25% to +150% rank XP later): percent on top of the XP earned. Nothing gives any today.
export function xpBonusPct() { return 0; }
export function xpMultiplier() { return 1 + xpBonusPct() / 100; }
/** XP for Credits just paid for a kill or an assist (before any Credits bonus). */
export const xpForKill = (credits) => Math.round(credits * XP_RATE.kills * xpMultiplier());
/** XP for one finished battle, from its summary (the numbers a server would use too). */
export function xpForBattle(b, mult = xpMultiplier()) {
  const kills = (b.ships || 0) + (b.aircraft || 0) + (b.infantry || 0);
  return Math.round((kills * XP_RATE.kills + (b.participation || 0) * XP_RATE.participation + (b.win || 0) * XP_RATE.win) * mult);
}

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
 * to dress 'hunter' ... 'champion'). The game has no player names yet, so the name is "You".
 */
export function playerIdentity() { const r = ranks.info; return { name: 'You', rank: r.n, rankName: r.name, sub: null }; }
