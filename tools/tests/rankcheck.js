// Rank rules check: the ladder, XP, rank rewards and the Credits bonus (js/core/ranks.js and js/core/economy.js).
// Pure logic, no graphics. Run it either way:
//   node tools/tests/rankcheck.node.mjs                             (prints the results; exit code 1 if anything failed)
//   const c = await import('/steel-tide/tools/tests/rankcheck.js'); c.run()     (on a ?devtest page)
// It works on a copy: the save in use is put aside while it runs, nothing is written, and it is put back afterwards.
import { save } from '../../js/core/save.js';
import { econ, PAY } from '../../js/core/economy.js';
import { RANKS, XP_RATE, rankOf, progress, rankBonusPct, creditsBonus, xpForBattle, xpForKill, rewardWords, playerIdentity } from '../../js/core/ranks.js';

// XP for a battle's parts at the rates in force (kills and assists, taking part, the win bonus)
const XK = (credits) => Math.round(credits * XP_RATE.kills), XPART = Math.round(PAY.participation * XP_RATE.participation), XWIN = Math.round(PAY.win * XP_RATE.win);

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
    econ.credit(ship('corvette'), 1); const afterKill = econ.credits; const s = econ.finish(true);
    ok('Lieutenant: +10% on kills, participation and the win', afterKill === 275 && econ.credits === 275 + 1430 && s.ships === 250 && s.total === 1550 && s.bonus === 155 && s.bonusPct === 10, `after the kill ${afterKill}, after the battle ${econ.credits}, base total ${s.total}, bonus ${s.bonus}`);
    const x1 = XK(250) + XPART + XWIN;
    ok('XP is counted before the bonus', s.xp.total === x1 && s.xp.kills === XK(250) && s.xp.participation === XPART && s.xp.win === XWIN && econ.xp === 100000 + x1 && xpForBattle(s) === x1, JSON.stringify(s.xp));
    // a rank reached during a battle does not change that battle's bonus (it is fixed when the player joins)
    save.data = fresh({ xp: 100000 - XK(900), rankPaid: 5, credits: 0 }); econ.startBattle(); econ.join(); promoted.length = 0;
    econ.credit(ship('battlecruiser'), 1); econ.credit(ship('corvette'), 1); const s2 = econ.finish(false);
    ok('a rank reached mid-battle pays its bonus from the next battle', promoted.join() === '6' && s2.bonus === 0 && s2.ranksUp.join() === '6' && econ.credits === 800 + 250 + 300, `promoted ${promoted.join()}, bonus ${s2.bonus}, credits ${econ.credits}`);

    // 5. a battle: infantry limit, assists, XP by parts; and a rank reward earned in it is in the summary
    save.data = fresh({ xp: 4000, credits: 0 }); econ.startBattle(); econ.join(); promoted.length = 0;
    econ.credit(plane(2), 1); econ.credit(ship('carrier', 3000), 1); econ.credit(ship('patrol', 10), PAY.assist);
    const s3 = econ.finish(true);
    ok('battle summary: pay before bonus, infantry limit, rank reward', s3.aircraft === 150 && s3.ships === 2050 && s3.infantry === 1000 && s3.total === 4500 && s3.rankCredits === 1000 && s3.ranksUp.join() === '2' && econ.credits === 5500, JSON.stringify({ ships: s3.ships, aircraft: s3.aircraft, infantry: s3.infantry, total: s3.total, rankCredits: s3.rankCredits, credits: econ.credits }));
    const x3 = XK(3200) + XPART + XWIN;
    ok('battle XP = what a server would count from the summary', s3.xp.total === x3 && s3.xp.from === 4000 && s3.xp.to === 4000 + x3 && econ.xp === 4000 + x3 && xpForBattle({ ships: s3.ships, aircraft: s3.aircraft, infantry: s3.infantry, participation: s3.participation, win: s3.win }) === x3, JSON.stringify(s3.xp));
    ok('a battle the player never joined gives nothing', (() => { save.data = fresh(); econ.startBattle(); const z = econ.finish(true); return z.total === 0 && z.xp.total === 0 && econ.xp === 0 && econ.credits === 0; })());
    ok('an XP boost multiplies the XP only', xpForBattle(s3, 1.25) === Math.round(x3 * 1.25) && xpForBattle(s3, 2.5) === Math.round(x3 * 2.5) && xpForKill(250) === XK(250) && s3.total === 4500);
    ok('the rates: 1 XP a Credit for kills and the win, 900 XP for taking part', XP_RATE.kills === 1 && XP_RATE.win === 1 && XPART === 900 && x3 === 5100);

    // 6. a save from before ranks: no XP field. The service record is counted once.
    save.data = fresh({ credits: 500, battles: 4 }); delete save.data.econ.xp; delete save.data.econ.rankPaid; save.data.stats.kills = { fighter: 20, corvette: 6, battlecruiser: 2, attacksub: 1, marine: 40, carrier: 1 }; save.legacyXp = true; promoted.length = 0;
    const m = econ.adoptServiceRecord(), wantXp = 4 * XPART + XK(20 * 150 + 6 * 250 + 2 * 800 + 400 + 40 * 25 + 2000);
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
