// Rank rules check: the ladder, XP, rank rewards and the Credits bonus (js/core/ranks.js and js/core/economy.js).
// Pure logic, no graphics. Run it either way:
//   node tools/tests/rankcheck.node.mjs                             (prints the results; exit code 1 if anything failed)
//   const c = await import('/steel-tide/tools/tests/rankcheck.js'); c.run()     (on a ?devtest page)
// It works on a copy: the save in use is put aside while it runs, nothing is written, and it is put back afterwards.
import { save } from '../../js/core/save.js';
import { econ, PAY } from '../../js/core/economy.js';
import { RANKS, XP, rankOf, progress, rankBonusPct, creditsBonus, xpForBattle, xpForKills, xpParts, xpEase, xpUnitRate, xpDuringBattle, rewardWords, playerIdentity } from '../../js/core/ranks.js';
import { UNIT_ORDER } from '../../js/core/config.js';

// XP for a battle's parts at the numbers in force (js/core/ranks.js XP): kill pay in one unit type, taking part, the win
const XK = (credits, type) => credits * XP.unit[type], XPART = XP.participation, XWIN = XP.win;
// Kill pay of an average twelve-minute battle in each unit, measured on 53 battles under the old rule (the numbers the
// rates in XP.unit were set from). The unarmed units, and the marine under its own crew, made none.
const NORMAL = { patrol: 213, corvette: 1418, battlecruiser: 4225, carrier: 1716, superdestroyer: 7838, reconsub: 0, attacksub: 2050, fighter: 929, bomber: 913, recon: 0, transport: 0, attackheli: 1419, marine: 0 };
// ...and the best battle measured in each (a great battle)
const GREAT = { patrol: 600, corvette: 1875, battlecruiser: 4875, carrier: 2450, superdestroyer: 9525, attacksub: 2700, fighter: 1100, bomber: 1400, attackheli: 1925 };
const battleOf = (type, kills, won) => ({ ships: kills, aircraft: 0, infantry: 0, participation: PAY.participation, win: won ? PAY.win : 0, by: { [type]: kills } });

const fresh = (over = {}) => ({ v: 1, settings: {}, last: {}, stats: { kills: {}, sinkings: 0, aircraft: 0, battlesWon: 0, battlesLost: 0, deaths: 0 }, econ: { credits: 0, battles: 0, queue: [], owned: [], equip: { aethia: {}, extro: {} }, xp: 0, rankPaid: 1, ...over } });
const reload = () => { save.data = JSON.parse(JSON.stringify(save.data)); };   // what a page reload does to the save
const ship = (type, crew = 0) => ({ kind: 'ship', type, isAir: false, def: { crew } });
const plane = (crew = 0) => ({ kind: 'jet', type: 'fighter', isAir: true, def: { crew } });

export function run() {
  const keep = { data: save.data, frozen: save.frozen, legacy: save.legacyXp, b: econ.b, last: econ.last, onPromote: econ.onPromote, onXp: econ.onXp, onPop: econ.onPop, onCap: econ.onCap, onChange: econ.onChange };
  const out = [], ok = (name, pass, detail = '') => out.push({ name, pass: !!pass, detail: String(detail) });
  save.frozen = true; econ.onXp = econ.onPop = econ.onCap = econ.onChange = null;
  const promoted = []; econ.onPromote = (r) => promoted.push(r.n);
  try {
    // 1. the rank at every threshold and one XP below it
    let bad = [];
    for (const r of RANKS) { if (rankOf(r.xp) !== r.n) bad.push(`${r.xp} -> ${rankOf(r.xp)}`); if (r.n > 1 && rankOf(r.xp - 1) !== r.n - 1) bad.push(`${r.xp - 1} -> ${rankOf(r.xp - 1)}`); }
    ok('rank at every threshold and one below', !bad.length && rankOf(0) === 1 && rankOf(1e9) === 12, bad.join(', ') || '12 thresholds, 11 one-below');
    const p = progress(10000); ok('progress half-way through Seaman', p.rank.n === 2 && p.next.n === 3 && p.into === 5000 && p.span === 10000 && p.frac === 0.5 && p.left === 5000, JSON.stringify({ into: p.into, span: p.span, left: p.left }));
    ok('progress at the top rank', progress(700000).next === null && progress(700000).frac === 1);

    // 2. several ranks in one go: from Seaman (reward already paid) to Ensign pays ranks 3, 4 and 5, each once, in order
    save.data = fresh({ xp: 5000, rankPaid: 2, credits: 100 }); econ.b = null; promoted.length = 0;
    econ.addXp(55000);
    ok('rank 2 to 5 in one award pays 3, 4 and 5', econ.credits === 100 + 2000 + 0 + 3000 && promoted.join() === '3,4,5' && save.data.econ.rankPaid === 5, `credits ${econ.credits}, promoted ${promoted.join()}, rankPaid ${save.data.econ.rankPaid}`);

    // 3. no second payment: after a reload, after settling again, after more XP inside the same rank
    const c0 = econ.credits; reload(); promoted.length = 0;
    econ.settleRanks(); econ.settleRanks(); econ.addXp(10); reload(); econ.settleRanks();
    ok('no second payment after a reload', econ.credits === c0 && !promoted.length, `credits ${econ.credits} (was ${c0})`);
    // a save whose "paid up to" mark is behind its XP (two saves merged, or the mark lost) is paid what is missing, once
    save.data = fresh({ xp: 60000, rankPaid: 3, credits: 0 }); econ.settleRanks(); const c1 = econ.credits; reload(); econ.settleRanks();
    ok('a save behind on rewards is paid the missing ranks once', c1 === 3000 && econ.credits === 3000 && save.data.econ.rankPaid === 5, `credits ${econ.credits}`);
    // XP below the mark (never happens in play) pays nothing and does not lower the mark
    save.data = fresh({ xp: 100, rankPaid: 4, credits: 0 }); econ.settleRanks(); econ.addXp(4900);
    ok('rewards already paid are not paid again on the way back up', econ.credits === 0 && save.data.econ.rankPaid === 4, `credits ${econ.credits}`);
    // every reward on the ladder, start to finish: 1,000 + 2,000 + 3,000 + 5,000
    save.data = fresh(); econ.addXp(700000);
    ok('whole ladder pays 11,000 Credits in all', econ.credits === 11000 && rankOf(econ.xp) === 12, `credits ${econ.credits}`);

    // 4. the Credits bonus: the highest reached, never a sum
    const want = { 1: 0, 5: 0, 6: 10, 7: 10, 8: 10, 9: 20, 10: 30, 11: 30, 12: 50 }; bad = [];
    for (const n in want) if (rankBonusPct(Number(n)) !== want[n]) bad.push(`rank ${n}: ${rankBonusPct(Number(n))}%`);
    ok('Credits bonus at ranks 5, 6, 9, 10 and 12', !bad.length && creditsBonus(12).mult === 1.5 && creditsBonus(5).mult === 1, bad.join(', ') || '0, 10, 20, 30, 50');
    // ...and paid where Credits are paid: a Lieutenant sinks a corvette (250) and wins (300 + 1,000)
    save.data = fresh({ xp: 100000, rankPaid: 6, credits: 0 }); econ.startBattle(); econ.join();
    econ.credit(ship('corvette'), 1, 'corvette'); const afterKill = econ.credits; const s = econ.finish(true);
    ok('Lieutenant: +10% on kills, participation and the win', afterKill === 275 && econ.credits === 275 + 1430 && s.ships === 250 && s.total === 1550 && s.bonus === 155 && s.bonusPct === 10, `after the kill ${afterKill}, after the battle ${econ.credits}, base total ${s.total}, bonus ${s.bonus}`);
    const x1 = Math.round(XK(250, 'corvette') + XPART + XWIN);
    ok('XP is counted before the bonus', s.xp.total === x1 && s.xp.kills === Math.round(XK(250, 'corvette')) && s.xp.participation === XPART && s.xp.win === XWIN && econ.xp === 100000 + x1 && xpForBattle(s) === x1 && s.by.corvette === 250, JSON.stringify(s.xp));
    // a rank reached during a battle does not change that battle's bonus (it is fixed when the player joins)
    save.data = fresh({ xp: 100000 - 900, rankPaid: 5, credits: 0 }); econ.startBattle(); econ.join(); promoted.length = 0;
    econ.credit(ship('battlecruiser'), 1, 'corvette'); econ.credit(ship('corvette'), 1, 'corvette'); const s2 = econ.finish(false);
    ok('a rank reached mid-battle pays its bonus from the next battle', promoted.join() === '6' && s2.bonus === 0 && s2.ranksUp.join() === '6' && econ.credits === 800 + 250 + 300, `promoted ${promoted.join()}, bonus ${s2.bonus}, credits ${econ.credits}`);

    // 5. a battle: infantry limit, assists, XP by parts; and a rank reward earned in it is in the summary
    save.data = fresh({ xp: 4000, credits: 0 }); econ.startBattle(); econ.join(); promoted.length = 0;
    econ.credit(plane(2), 1, 'battlecruiser'); econ.credit(ship('carrier', 3000), 1, 'battlecruiser'); econ.credit(ship('patrol', 10), PAY.assist, 'battlecruiser');
    const s3 = econ.finish(true);
    ok('battle summary: pay before bonus, infantry limit, rank reward', s3.aircraft === 150 && s3.ships === 2050 && s3.infantry === 1000 && s3.total === 4500 && s3.rankCredits === 1000 && s3.ranksUp.join() === '2' && econ.credits === 5500, JSON.stringify({ ships: s3.ships, aircraft: s3.aircraft, infantry: s3.infantry, total: s3.total, rankCredits: s3.rankCredits, credits: econ.credits }));
    const x3 = Math.round(XK(3200, 'battlecruiser') + XPART + XWIN);
    ok('battle XP = what a server would count from the summary', s3.xp.total === x3 && s3.xp.from === 4000 && s3.xp.to === 4000 + x3 && econ.xp === 4000 + x3 && xpForBattle({ ships: s3.ships, aircraft: s3.aircraft, infantry: s3.infantry, participation: s3.participation, win: s3.win, by: { battlecruiser: 3200 } }) === x3 && s3.xp.kills + s3.xp.participation + s3.xp.win === s3.xp.total, JSON.stringify(s3.xp));
    // a summary with no split by unit, or one whose split does not add up to the kill pay, is counted at the `other` rate
    const five = { ships: 2050, aircraft: 150, infantry: 1000, participation: 300, win: 1000 }, xo = Math.round(xpEase(3200 * XP.other + XPART + XWIN));
    ok('kill pay with no unit split counts at the other rate', xpForBattle(five) === xo && xpForBattle({ ...five, by: { superdestroyer: 9 } }) === xo && xpForBattle({ ...five, by: { patrol: 99999 } }) === xo && xpUnitRate('nosuchunit') === XP.other, `${xpForBattle(five)} (want ${xo})`);
    ok('a battle the player never joined gives nothing', (() => { save.data = fresh(); econ.startBattle(); const z = econ.finish(true); return z.total === 0 && z.xp.total === 0 && econ.xp === 0 && econ.credits === 0; })());
    ok('an XP boost multiplies the XP only', xpForBattle(s3, 1.25) === Math.round(x3 * 1.25) && xpForBattle(s3, 2.5) === Math.round(x3 * 2.5) && s3.total === 4500);

    // 5b. the XP rule (js/core/ranks.js XP): a rate per unit, a soft cap, and a normal battle worth 2,000 to 3,000 in every unit
    ok('the numbers: 2,000 for taking part, 400 for the win, a rate for every unit type', XPART === 2000 && XWIN === 400 && UNIT_ORDER.every((t) => XP.unit[t] > 0) && XP.soft.from === 3000 && XP.soft.span === 1500 && x3 === 2800, JSON.stringify(XP.unit));
    bad = []; for (const t of UNIT_ORDER) for (const won of [false, true]) { const x = xpForBattle(battleOf(t, NORMAL[t], won)); if (x < 2000 || x > 3000) bad.push(`${t} ${won ? 'won' : 'lost'}: ${x}`); }
    ok('a normal battle is worth 2,000 to 3,000 XP in every unit, won or lost', !bad.length, bad.join(', ') || UNIT_ORDER.map((t) => `${t} ${xpForBattle(battleOf(t, NORMAL[t], false))}-${xpForBattle(battleOf(t, NORMAL[t], true))}`).join(', '));
    bad = []; for (const t in GREAT) { const x = xpForBattle(battleOf(t, GREAT[t], true)); if (x < 2700 || x > 3400) bad.push(`${t}: ${x}`); }
    ok('a great battle is a little over 3,000, never far', !bad.length, bad.join(', ') || Object.keys(GREAT).map((t) => `${t} ${xpForBattle(battleOf(t, GREAT[t], true))}`).join(', '));
    const bcOld = 4225 + 900 + 1000, bcNew = xpForBattle(battleOf('battlecruiser', 4225, true));
    ok('the Battlecruiser: about 6,000 XP a battle under the old rule, under 3,000 now', bcOld > 6000 && bcNew >= 2000 && bcNew <= 3000, `old ${bcOld}, new ${bcNew}`);
    ok('a poor battle (lost, no kills) is 2,000 XP in any unit', UNIT_ORDER.every((t) => xpForBattle(battleOf(t, 0, false)) === 2000));
    ok('the same kill pay is worth more XP in a small unit than a big one', xpForKills({ patrol: 1000 }) === 1500 && xpForKills({ superdestroyer: 1000 }) === 70 && xpForKills({ corvette: 1000, fighter: 500 }) === 380 + 300);
    // the soft cap: nothing below 3,000, always rising above it, never more than what went in, and no wall
    let rising = true, under = true; for (let x = 0; x <= 60000; x += 37) { if (xpEase(x + 37) <= xpEase(x)) rising = false; if (xpEase(x) > x) under = false; }
    ok('soft cap: full XP up to 3,000, then less and less, never a wall', xpEase(2999) === 2999 && xpEase(3000) === 3000 && Math.round(xpEase(3500)) === 3432 && Math.round(xpEase(4000)) === 3766 && Math.round(xpEase(6000)) === 4648 && Math.round(xpEase(9000)) === 5414 && rising && under && xpEase(60000) > 8000, `3500 -> ${Math.round(xpEase(3500))}, 4000 -> ${Math.round(xpEase(4000))}, 6000 -> ${Math.round(xpEase(6000))}, 9000 -> ${Math.round(xpEase(9000))}, 60000 -> ${Math.round(xpEase(60000))}`);
    // during a battle XP only ever goes up, the end of the battle always adds (taking part, the win), and the total is the summary's
    save.data = fresh(); econ.startBattle(); econ.join(); let up = true, lastXp = 0;
    for (let i = 0; i < 30; i++) { econ.credit(ship('corvette', 100), 1, i < 12 ? 'patrol' : 'fighter'); if (econ.xp < lastXp) up = false; lastXp = econ.xp; }
    const live = econ.xp, s5 = econ.finish(true);
    ok('XP ticks up during a battle and the result only adds to it', up && live === xpDuringBattle(s5.by) && s5.xp.total === xpForBattle(s5) && econ.xp === s5.xp.total && s5.xp.total - live > 0 && s5.xp.eased && s5.by.patrol === 12 * 250 + 1000 && s5.by.fighter === 18 * 250 && s5.by.patrol + s5.by.fighter === s5.ships + s5.infantry && s5.units.join() === 'patrol,fighter', `live ${live}, total ${s5.xp.total}, raw ${s5.xp.raw}, by ${JSON.stringify(s5.by)}`);
    ok('the parts shown on the results screen add up', (() => { const p = xpParts(s5); return p.kills + p.participation + p.win === p.total && p.participation === XPART && p.win > 0 && p.win < XWIN; })(), JSON.stringify(xpParts(s5)));
    ok('Credits are untouched by the XP rule', s5.total === 30 * 250 + 1000 + 300 + 1000 && econ.credits === s5.total + s5.rankCredits && PAY.participation === 300 && PAY.win === 1000 && PAY.corvette === 250 && PAY.battlecruiser === 800 && PAY.superdestroyer === 2500, `battle paid ${s5.total}`);

    // 6. a save from before ranks: no XP field. The service record is counted once.
    save.data = fresh({ credits: 500, battles: 4 }); delete save.data.econ.xp; delete save.data.econ.rankPaid; save.data.stats.kills = { fighter: 20, corvette: 6, battlecruiser: 2, attacksub: 1, marine: 40, carrier: 1 }; save.legacyXp = true; promoted.length = 0;
    const m = econ.adoptServiceRecord(), wantXp = 4 * XP.legacy.battle + XP.legacy.kill * (20 * 150 + 6 * 250 + 2 * 800 + 400 + 40 * 25 + 2000);
    ok('old save: service record becomes XP once', m && m.xp === wantXp && econ.xp === wantXp && rankOf(econ.xp) === 2 && econ.credits === 1500 && wantXp === 13100 && !promoted.length && econ.adoptServiceRecord() === null && econ.credits === 1500, `xp ${econ.xp} (want ${wantXp}), credits ${econ.credits}`);
    save.data = fresh(); delete save.data.econ.xp; delete save.data.econ.rankPaid; save.legacyXp = true;
    const m0 = econ.adoptServiceRecord();
    ok('old save with nothing on record starts at 0 XP, rank 1', m0 && m0.xp === 0 && econ.xp === 0 && rankOf(econ.xp) === 1 && save.data.econ.rankPaid === 1 && playerIdentity().rank === 1);
    save.data = fresh(); delete save.data.econ.xp; save.legacyXp = false;
    ok('a missing XP field reads as 0 without errors', econ.xp === 0 && progress(econ.xp).rank.n === 1 && econ.settleRanks().length === 0);

    // 7. the table itself
    ok('ladder: 12 ranks, rising thresholds, the owner\'s numbers', RANKS.length === 12 && RANKS.every((r, i) => r.n === i + 1 && (i === 0 || r.xp > RANKS[i - 1].xp)) && RANKS.map((r) => r.xp).join() === '0,5000,15000,35000,60000,100000,150000,220000,300000,400000,520000,700000');
    ok('Rank Up Now prices (data only)', RANKS.map((r) => r.cad).join() === ',0.99,0.99,0.99,0.99,2.99,2.99,2.99,2.99,4.99,4.99,4.99');
    ok('reward words', rewardWords(2).join() === '1,000⚓' && rewardWords(6).join() === '+10% Credits' && rewardWords(11).join() === 'Silver nametag' && rewardWords(12).join('|') === '+50% Credits|Gold nametag');
  } catch (e) { ok('ran to the end', false, e && e.stack ? e.stack : e); }
  save.data = keep.data; save.frozen = keep.frozen; save.legacyXp = keep.legacy; econ.b = keep.b; econ.last = keep.last; econ.onPromote = keep.onPromote; econ.onXp = keep.onXp; econ.onPop = keep.onPop; econ.onCap = keep.onCap; econ.onChange = keep.onChange;
  return { passed: out.filter((t) => t.pass).length, failed: out.filter((t) => !t.pass).length, tests: out };
}

if (typeof window === 'undefined') {
  const r = run();
  for (const t of r.tests) console.log(`${t.pass ? 'ok  ' : 'FAIL'}  ${t.name}${t.detail ? '   [' + t.detail + ']' : ''}`);
  console.log(`${r.passed} passed, ${r.failed} failed`);
  if (r.failed) process.exitCode = 1;
}
