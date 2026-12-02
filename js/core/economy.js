// Credits: the in-game currency (always written with the anchor sign, never a dollar sign). Earned only by the player's own
// kills and by taking part in battles; spent in the Hangar (vehicles) and the Armory (marines). Until accounts exist the wallet lives in the local save;
// everything goes through this module so a server can take it over later (see `sync` at the bottom).
// Rank XP is earned here too, from exactly the same events (js/core/ranks.js holds the ladder and the conversion).
import { save } from './save.js';
import { RANKS, MAX_RANK, XP, rankOf, creditsBonus, xpDuringBattle, xpForBattle, xpParts, xpMultiplier } from './ranks.js';

export const CREDIT = '⚓';
export const fmtCredits = (n) => Math.round(n).toLocaleString('en-US') + CREDIT;

// What a kill pays. Soldiers (and every crew member lost with a ship or aircraft) pay 25 each, up to 1,000 a battle.
export const PAY = { soldier: 25, aircraft: 150, patrol: 100, corvette: 250, submarine: 400, battlecruiser: 800, carrier: 2000, superdestroyer: 2500, assist: 0.5, participation: 300, win: 1000, infantryCap: 1000 };
// What a custom name for a ship, submarine or aircraft type costs (js/core/names.js; one name per unit type per nation).
// first: naming a unit that has no name yet. rename: changing a name already bought. The callsign is free.
export const NAME_PRICES = { first: 5000, rename: 2000 };
export const PAY_TABLE = [['Marine or sailor', PAY.soldier], ['Aircraft (any)', PAY.aircraft], ['Patrol boat', PAY.patrol], ['Corvette', PAY.corvette], ['Submarine', PAY.submarine], ['Battlecruiser', PAY.battlecruiser], ['Carrier', PAY.carrier], ['Super Destroyer', PAY.superdestroyer]];

const hullPay = (u) => (u.kind === 'soldier' ? 0 : u.isAir ? PAY.aircraft : u.kind === 'sub' ? PAY.submarine : PAY[u.type] || 0);
const heads = (u) => (u.kind === 'soldier' ? 1 : u.def.crew || 0); // people lost with it
// the same, from a unit type name alone (old saves only recorded the type of each kill)
const typePay = (type) => (type === 'marine' ? PAY.soldier : ['fighter', 'bomber', 'recon', 'transport', 'attackheli'].includes(type) ? PAY.aircraft : type === 'reconsub' || type === 'attacksub' ? PAY.submarine : PAY[type] || 0);

let writeT = 0;
const persist = () => { clearTimeout(writeT); writeT = setTimeout(() => save.write(), 1500); };

export const econ = {
  b: null,          // this battle's running tally
  last: null,       // the finished battle's summary, for the results screen
  onPop: null, onCap: null, onChange: null,
  onXp: null,       // (xp just added, new total) every time XP is added
  onPromote: null,  // (row from RANKS) once for every rank reached, lowest first
  get data() { return save.data.econ; },
  get credits() { return save.data.econ.credits; },
  add(n) { if (!n) return; this.data.credits += n; persist(); this.onChange && this.onChange(); },
  // false if the wallet cannot cover it
  spend(n) { if (n > this.data.credits) return false; this.data.credits -= n; save.write(); this.onChange && this.onChange(); return true; },

  // by: kill and assist pay by the unit type the player was in when it was earned ({ corvette: 1250, fighter: 300 }; it adds
  // up to ships + aircraft + infantry). Rank XP is counted from it (js/core/ranks.js XP.unit). units: every unit type played.
  startBattle() { this.b = { ships: 0, aircraft: 0, infantry: 0, heads: 0, kills: 0, assists: 0, played: false, capSaid: false, t0: Date.now(), xp: 0, xp0: this.xp, bonus: 0, pct: 0, mult: 1, rankCredits: 0, ranksUp: [], by: {}, units: [] }; },
  /** the player has taken a unit of this type in this battle (the results screen lists them) */
  played(type) { const b = this.b; if (b && type && !b.units.includes(type)) b.units.push(type); },
  // The player enters the battle. The Credits bonus is fixed here, from the rank held now, for the whole battle: a rank
  // reached half-way through starts paying in the next one. (So a server can work out the same bonus from the rank it
  // holds for the account when the battle report arrives.)
  join() { const b = this.b; if (!b) return; if (!b.played) { const cb = creditsBonus(rankOf(this.xp)); b.pct = cb.pct; b.mult = cb.mult; b.xp0 = this.xp; } b.played = true; },
  get infantryLeft() { return this.b ? Math.max(0, PAY.infantryCap - this.b.infantry) : PAY.infantryCap; },

  // ---- rank XP: one stored number; the rank is always worked out from it ------------------------------------------------------
  get xp() { return Math.max(0, Math.floor(Number(save.data.econ.xp) || 0)); },
  // Add XP and settle whatever ranks it reaches. Returns the XP added.
  addXp(n) {
    n = Math.round(n); if (!(n > 0)) return 0;
    this.data.xp = this.xp + n; if (this.b) this.b.xp += n;
    this.settleRanks(); persist(); this.onXp && this.onXp(n, this.data.xp);
    return n;
  },
  // Pay each rank's reward once. `rankPaid` is the highest rank already settled: it only ever goes up, and it is written
  // to the save in the same write as the Credits it paid. So a reload, a second call or a jump over several ranks can
  // neither pay twice nor miss one. quiet: no "PROMOTED!" (an old save being brought up to date).
  settleRanks(quiet = false) {
    const d = this.data, now = rankOf(this.xp), up = [];
    d.rankPaid = Math.min(MAX_RANK, Math.max(1, Math.floor(Number(d.rankPaid) || 1)));
    while (d.rankPaid < now) {
      const r = RANKS[d.rankPaid]; d.rankPaid = r.n; up.push(r); // RANKS[n] is rank n + 1
      if (r.credits) { d.credits += r.credits; if (this.b) this.b.rankCredits += r.credits; }
      if (this.b) this.b.ranksUp.push(r.n);
    }
    if (up.length) { save.write(); this.onChange && this.onChange(); if (!quiet && this.onPromote) for (const r of up) this.onPromote(r); }
    return up;
  },
  // A save from before ranks has no XP. Its service record is counted once: every kill on record at what that hull pays,
  // and every battle played at the participation pay. (Crews, assists and wins were never recorded, so they are left out.)
  // Returns { xp, ranks: [rows reached] }, or null when there was nothing to do.
  adoptServiceRecord() {
    if (!save.legacyXp) return null; save.legacyXp = false;
    const d = this.data; let credits = 0;
    for (const [type, n] of Object.entries(save.stats.kills || {})) credits += Math.max(0, Number(n) || 0) * typePay(type);
    d.xp = Math.round(credits * XP.legacy.kill + (Number(d.battles) || 0) * XP.legacy.battle); d.rankPaid = 1;
    const up = this.settleRanks(true); save.write();
    return { xp: d.xp, ranks: up };
  },

  // Pay the player for a destroyed enemy. share: 1 for a kill, 0.5 for an assist. unitType: the unit the player is in (it
  // sets the XP rate; the Credits are the same in every unit). Returns the words for the kill feed.
  credit(u, share = 1, unitType = '') {
    const b = this.b; if (!b) return '';
    const hull = Math.round(hullPay(u) * share), n = heads(u), want = Math.round(n * PAY.soldier * share), got = Math.min(want, this.infantryLeft), capped = got < want;
    if (u.isAir) b.aircraft += hull; else b.ships += hull;
    b.infantry += got; b.heads += n; if (share === 1) b.kills++; else b.assists++;
    const extra = Math.round((hull + got) * (b.mult - 1)); b.bonus += extra; // the Credits bonus, kept apart from the pay itself
    this.add(hull + got + extra);
    if (hull + got > 0 && this.onPop) this.onPop(`+${fmtCredits(hull + got + extra)}`);
    // XP: what the battle is worth so far (without the win bonus, which comes at the end), less what has been added already
    const ut = unitType || 'other'; b.by[ut] = (b.by[ut] || 0) + hull + got; this.played(unitType);
    this.addXp(xpDuringBattle(b.by, xpMultiplier()) - b.xp);
    if (capped && !b.capSaid) { b.capSaid = true; this.onCap && this.onCap(); }
    const lim = capped ? (got > 0 ? ', infantry limit reached' : '') : '';
    if (u.kind === 'soldier') return got > 0 ? `+${fmtCredits(got)}${capped ? ' (infantry limit reached)' : ''}` : 'no pay (infantry limit reached)';
    const crew = n > 0 ? `. Crew lost: ${n.toLocaleString('en-US')} (${got > 0 ? `+${fmtCredits(got)}${lim}` : 'no pay, infantry limit reached'})` : '';
    return `+${fmtCredits(hull)}${crew}`;
  },

  // The battle is over: add participation and the win bonus, and keep a summary for the results screen and for syncing.
  finish(won) {
    const b = this.b; if (!b) return null;
    const part = b.played ? PAY.participation : 0, win = b.played && won ? PAY.win : 0;
    const extra = Math.round((part + win) * (b.mult - 1)); b.bonus += extra;
    this.add(part + win + extra);
    // ships, aircraft, infantry, participation, win and total are the pay before any bonus: they are what a server checks
    const sum = { won, played: b.played, by: { ...b.by }, units: b.units.slice(), ships: b.ships, aircraft: b.aircraft, infantry: b.infantry, capped: b.infantry >= PAY.infantryCap, heads: b.heads, kills: b.kills, assists: b.assists, participation: part, win, total: b.ships + b.aircraft + b.infantry + part + win, secs: Math.round((Date.now() - b.t0) / 1000), at: Date.now() };
    // XP: the battle's total is the one worked out from the summary (what a server would count too). The XP that ticked up
    // during the battle was the kills' share of it, so what is added here (taking part, the win) is never less than nothing.
    const m = xpMultiplier(), want = b.played ? xpForBattle(sum, m) : 0;
    if (want > b.xp) this.addXp(want - b.xp); else if (want < b.xp) { this.data.xp = Math.max(0, this.xp - (b.xp - want)); b.xp = want; }
    const xp = xpParts(sum, m);
    sum.bonus = b.bonus; sum.bonusPct = b.pct; sum.rankCredits = b.rankCredits; sum.ranksUp = b.ranksUp.slice();
    sum.xp = { kills: xp.kills, participation: xp.participation, win: xp.win, total: want, raw: xp.raw, eased: xp.eased, from: this.xp - want, to: this.xp, mult: m };
    this.last = sum; this.b = null;
    if (b.played) { const d = this.data; d.battles++; d.queue.push(sum); if (d.queue.length > 30) d.queue.shift(); save.write(); } // queue: battle results a server has not confirmed yet
    return sum;
  },
};
