// Names check: the name rules and the offensive-word filter (js/core/namefilter.js), the callsign and the paid unit
// names (js/core/names.js, NAME_PRICES in js/core/economy.js), "Report name" (js/core/report.js), and old saves.
// Pure logic, no graphics. Run it either way:
//   node tools/tests/namecheck.node.mjs                             (prints the results; exit code 1 if anything failed)
//   const c = await import('/steel-tide/tools/tests/namecheck.js'); await c.run()     (on a ?devtest page)
// It works on a copy: the save in use is put aside while it runs, nothing is written, and it is put back afterwards.
import { save } from '../../js/core/save.js';
import { econ, NAME_PRICES } from '../../js/core/economy.js';
import { checkName, tidyName, NAME_RULES } from '../../js/core/namefilter.js';
import { names, guestName, NAMEABLE, GUEST_NAME } from '../../js/core/names.js';
import { reportName, reports, REPORTS } from '../../js/core/report.js';
import { playerIdentity } from '../../js/core/ranks.js';

const fresh = (over = {}, extra = {}) => ({ v: 1, settings: {}, last: {}, stats: { kills: {}, sinkings: 0, aircraft: 0, battlesWon: 0, battlesLost: 0, deaths: 0 }, econ: { credits: 0, battles: 0, queue: [], owned: [], equip: { aethia: {}, extro: {} }, xp: 0, rankPaid: 1, names: { aethia: {}, extro: {} }, ...over }, profile: { callsign: '', picked: false, asked: false }, reports: [], ...extra });

// names that must be accepted: ordinary callsigns, and words that only look rude inside ("torpedo", "cockpit", "sextant")
const GOOD = ['Ace', 'DeathBringer', 'Torpedo Tom', 'Sea_Wolf-7', 'Cockpit Ace', 'Sextant', 'Canal Rat', 'Grape Shot', 'Saltwater', 'Titan', 'Raccoon', 'Bass Master', 'Night Hawk', 'Assassin', 'Dickens', 'Hancock', 'Essex', 'Analog Kid', 'Cumulus', 'Classic', 'Passport', 'Sailor0001', 'x_X_x', 'A1 B2 C3', 'Iron Duke 1916', 'abc', '1234567890abcdef'];
// names that must be refused, with the reason code
const BAD = [
  ['', 'empty'], ['   ', 'empty'], ['ab', 'short'], [' a  ', 'short'],
  ['12345678901234567', 'long'], ['bad!name', 'chars'], ['naïve', 'chars'], ['<b>x</b>', 'chars'], ['F.u.c.k', 'chars'], ['12345', 'letters'], ['___', 'letters'],
  ['Admin', 'reserved'], ['MODERATOR', 'reserved'], ['Steel Tide', 'reserved'], ['Hunter_Ace_Dev', 'reserved'], ['You', 'reserved'],
  // plain, capitals, spacing, repeated letters, digit swaps, joined to other words
  ['fuck', 'word'], ['FuCk', 'word'], ['f u c k', 'word'], ['f_u-c k', 'word'], ['fuuuuck', 'word'], ['ffuucckk', 'word'], ['phuck', 'word'], ['xXfuckerXx', 'word'],
  ['shit', 'word'], ['sh1t', 'word'], ['5hit', 'word'], ['Sh1tHead', 'word'], ['b1tch', 'word'], ['B I T C H', 'word'], ['c0cksucker', 'word'], ['p3nis', 'word'], ['pu55y', 'word'],
  ['ass', 'word'], ['a55', 'word'], ['a_s_s', 'word'], ['asss', 'word'], ['BigAss', 'word'], ['ass69', 'word'], ['Kiss My Ass', 'word'], ['asshole', 'word'], ['a55h0le', 'word'],
  ['d1ck', 'word'], ['Dick', 'word'], ['c0ck', 'word'], ['Cocks', 'word'], ['tits', 'word'], ['t1t', 'word'], ['pedo', 'word'], ['Pedo Bear', 'word'], ['rape', 'word'], ['Sex', 'word'],
  ['n1gger', 'word'], ['niggger', 'word'], ['nigga', 'word'], ['faggot', 'word'], ['f4gg0t', 'word'], ['fag', 'word'], ['retard', 'word'], ['Nazi', 'word'], ['H1tler', 'word'], ['kkk', 'word'], ['KKKK', 'word'],
];

export async function run() {
  const keep = { data: save.data, frozen: save.frozen, onChange: econ.onChange, post: reports.post, namesChange: names.onChange };
  const out = [], ok = (name, pass, detail = '') => out.push({ name, pass: !!pass, detail: String(detail) });
  save.frozen = true; econ.onChange = null; names.onChange = null; reports.post = null;
  try {
    // 1. the filter
    let bad = GOOD.filter((n) => !checkName(n).ok).map((n) => `${n}: ${checkName(n).code}`);
    ok('ordinary names are accepted (torpedo, cockpit, sextant, canal, grape, saltwater...)', !bad.length, bad.join(', ') || `${GOOD.length} names`);
    bad = BAD.filter(([n]) => checkName(n).ok).map(([n]) => n);
    ok('bad names are refused (plain, capitals, spacing, repeated letters, digit swaps, joined words)', !bad.length, bad.join(', ') || `${BAD.length} names`);
    bad = BAD.filter(([n, code]) => code !== 'short' && checkName(n).code !== code).map(([n, code]) => `${n}: ${checkName(n).code} (want ${code})`);
    ok('each refusal gives its own reason', !bad.length && checkName('ab').code === 'short' && BAD.every(([n]) => checkName(n).reason.length > 5), bad.join(', '));
    ok('a refusal never repeats the word', BAD.filter(([, c]) => c === 'word').every(([n]) => checkName(n).reason === checkName('fuck').reason));
    ok('the rules: 3 to 16 characters, letters, digits, space, _ and -', NAME_RULES.min === 3 && NAME_RULES.max === 16 && checkName('abc').ok && checkName('a'.repeat(16)).ok && !checkName('a'.repeat(17)).ok && checkName('A b_c-9').ok && !checkName('a+b').ok && !checkName('a.b').ok);
    ok('a name is tidied before it is kept', tidyName('  Sea   Wolf ') === 'Sea Wolf' && checkName('  Sea   Wolf ').name === 'Sea Wolf' && checkName('  Sea   Wolf ').ok);
    // 2. guest names
    bad = []; for (let i = 0; i < 10 ** GUEST_NAME.digits; i++) { const n = GUEST_NAME.word + String(i).padStart(GUEST_NAME.digits, '0'); if (!checkName(n).ok) bad.push(n); }
    ok('every guest name from Sailor0000 to Sailor9999 passes the filter', !bad.length, bad.slice(0, 8).join(', ') || '10,000 names');
    ok('a guest name is Sailor and four digits', /^Sailor\d{4}$/.test(guestName()) && guestName(() => 0) === 'Sailor0000' && guestName(() => 0.99999) === 'Sailor9999');

    // 3. the callsign
    save.data = fresh(); const g = names.init();
    ok('a new save gets a guest callsign and keeps it', /^Sailor\d{4}$/.test(g) && names.callsign === g && names.init() === g && !names.picked && names.ask && playerIdentity().name === g);
    const r1 = names.setCallsign('  Torpedo   Tom ');
    ok('picking a callsign is free and tidied', r1.ok && names.callsign === 'Torpedo Tom' && names.picked && !names.ask && playerIdentity().name === 'Torpedo Tom' && econ.credits === 0);
    const r2 = names.setCallsign('sh1thead');
    ok('a refused callsign changes nothing', !r2.ok && r2.code === 'word' && names.callsign === 'Torpedo Tom');
    save.data = fresh(); names.init(); names.asked();
    ok('skipping the first-play prompt keeps the guest name and does not ask again', !names.ask && !names.picked && /^Sailor\d{4}$/.test(names.callsign));
    // a save from before callsigns: no profile at all; and one whose stored callsign the filter refuses
    save.data = fresh(); delete save.data.profile; delete save.data.reports; delete save.data.econ.names;
    ok('a save from before callsigns gets a guest name without errors', /^Sailor\d{4}$/.test(names.init()) && names.ask && names.unit('aethia', 'corvette') === '' && names.price('aethia', 'corvette') === NAME_PRICES.first && reports.list.length === 0);
    save.data = fresh({}, { profile: { callsign: 'fuck', picked: true, asked: true } });
    ok('a stored callsign the filter refuses is replaced by a guest name', /^Sailor\d{4}$/.test(names.init()) && !names.picked);

    // 4. unit names and their prices
    ok('the prices: 5,000 to name, 2,000 to rename', NAME_PRICES.first === 5000 && NAME_PRICES.rename === 2000);
    ok('every ship, submarine and aircraft can be named, the marine cannot', NAMEABLE.length === 12 && !NAMEABLE.includes('marine') && ['patrol', 'corvette', 'battlecruiser', 'carrier', 'superdestroyer', 'reconsub', 'attacksub', 'fighter', 'bomber', 'recon', 'transport', 'attackheli'].every((t) => NAMEABLE.includes(t)));
    save.data = fresh({ credits: 4999 }); names.init();
    const u0 = names.setUnit('aethia', 'corvette', 'DeathBringer');
    ok('not enough Credits: nothing is named, nothing is taken', !u0.ok && u0.code === 'credits' && u0.need === 1 && econ.credits === 4999 && names.unit('aethia', 'corvette') === '');
    save.data.econ.credits = 12000;
    const u1 = names.setUnit('aethia', 'corvette', ' DeathBringer ');
    ok('the first name costs 5,000', u1.ok && u1.paid === 5000 && u1.name === 'DeathBringer' && econ.credits === 7000 && names.unit('aethia', 'corvette') === 'DeathBringer' && names.price('aethia', 'corvette') === 2000);
    const u2 = names.setUnit('aethia', 'corvette', 'DeathBringer');
    ok('the same name again is refused and costs nothing', !u2.ok && u2.code === 'same' && econ.credits === 7000);
    const u3 = names.setUnit('aethia', 'corvette', 'Sea Wolf');
    ok('a rename costs 2,000', u3.ok && u3.paid === 2000 && econ.credits === 5000 && names.unit('aethia', 'corvette') === 'Sea Wolf');
    const u4 = names.setUnit('aethia', 'fighter', 'B1tch');
    ok('the filter applies to unit names and a refusal costs nothing', !u4.ok && u4.code === 'word' && econ.credits === 5000 && names.unit('aethia', 'fighter') === '');
    const u5 = names.setUnit('extro', 'corvette', 'Stormcrow');
    ok('each nation keeps its own name for a unit type (first-name price again)', u5.ok && u5.paid === 5000 && econ.credits === 0 && names.unit('extro', 'corvette') === 'Stormcrow' && names.unit('aethia', 'corvette') === 'Sea Wolf');
    const u6 = names.setUnit('aethia', 'marine', 'Rambo'), u7 = names.setUnit('aethia', 'nosuch', 'Rambo'), u8 = names.setUnit('atlantis', 'corvette', 'Rambo');
    ok('the marine, an unknown unit and an unknown nation cannot be named', !u6.ok && !u7.ok && !u8.ok && u6.code === 'unit' && econ.credits === 0);
    const u9 = names.setUnit('aethia', 'corvette', 'Kraken');
    ok('a rename with too few Credits keeps the old name', !u9.ok && u9.code === 'credits' && u9.need === 2000 && names.unit('aethia', 'corvette') === 'Sea Wolf');
    save.data.econ.names.aethia.bomber = 'shit'; save.data.econ.names.aethia.marine = 'Rambo';
    ok('a stored unit name the filter refuses (an edited save) is not shown', names.unit('aethia', 'bomber') === '' && names.unit('aethia', 'marine') === '' && names.price('aethia', 'bomber') === 5000);

    // 5. reports
    save.data = fresh(); names.init(); names.setCallsign('Torpedo Tom'); save.data.econ.names.aethia.corvette = 'Sea Wolf';
    const p1 = reportName({ name: 'RudeName', kind: 'callsign', where: 'feed' });
    ok('a report is queued in the save and, with no backend, nothing is sent', p1.ok && p1.queued && !p1.online && reports.list.length === 1 && reports.list[0].name === 'RudeName' && reports.list[0].kind === 'callsign' && reports.list[0].sent === false && (await reports.flush()) === 0);
    const p2 = reportName({ name: 'rudename', kind: 'callsign' }), p3 = reportName({ name: 'RudeName', kind: 'unit' });
    ok('the same name is queued once per kind', p2.ok && p2.already && !p2.queued && p3.queued && reports.list.length === 2 && reports.has('RUDENAME', 'unit'));
    ok('your own callsign and unit names cannot be reported', !reportName({ name: 'torpedo tom', kind: 'callsign' }).ok && !reportName({ name: 'Sea Wolf', kind: 'unit' }).ok && reports.list.length === 2);
    ok('an empty name, an over-long one and an unknown kind are refused', !reportName({ name: '  ' }).ok && !reportName({ name: 'x'.repeat(REPORTS.maxLen + 1) }).ok && !reportName({ name: 'Rude', kind: 'ship' }).ok && !reportName().ok && reports.list.length === 2);
    for (let i = 0; i < REPORTS.max + 5; i++) reportName({ name: 'Rude' + i, kind: 'callsign' });
    ok('the queue stays small', reports.list.length === REPORTS.max && reports.list[reports.list.length - 1].name === 'Rude' + (REPORTS.max + 4));
    // with a backend: everything waiting is posted once
    const sent = []; reports.post = async (b) => { sent.push(b); return { ok: true }; };
    const n1 = await reports.flush(), n2 = await reports.flush();
    ok('with a backend the queue is posted once', n1 === REPORTS.max && n2 === 0 && sent.length === REPORTS.max && reports.list.every((r) => r.sent) && sent[0].name && sent[0].kind && sent[0].at > 0);
    reports.post = async () => ({ ok: false, error: 'offline' }); reportName({ name: 'LaterName', kind: 'unit' }); await new Promise((r) => setTimeout(r, 0));
    ok('an unreachable backend leaves the report waiting', reports.list.some((r) => r.name === 'LaterName' && !r.sent));
  } catch (e) { ok('ran to the end', false, e && e.stack ? e.stack : e); }
  save.data = keep.data; save.frozen = keep.frozen; econ.onChange = keep.onChange; reports.post = keep.post; names.onChange = keep.namesChange;
  return { passed: out.filter((t) => t.pass).length, failed: out.filter((t) => !t.pass).length, tests: out };
}

if (typeof window === 'undefined') {
  const r = await run();
  for (const t of r.tests) console.log(`${t.pass ? 'ok  ' : 'FAIL'}  ${t.name}${t.detail ? '   [' + t.detail + ']' : ''}`);
  console.log(`${r.passed} passed, ${r.failed} failed`);
  if (r.failed) process.exitCode = 1;
}
