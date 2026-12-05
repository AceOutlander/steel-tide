// Weapon skins (item 13) under Node: the tiers, the catalogue, the drop table and its shown chances, the weekly cap, the
// trade-up, the Kill Counter, and that a skin carries nothing but looks. The drawn side (sizes, muzzle, sight picture, no
// lights, nothing seen from far) is tools/tests/skincheck.js in the game.
//   node tools/tests/skincheck.node.mjs
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const K = await import('../../js/core/skins.js'), A = await import('../../js/core/arsenal.js');
// skininv.js as the game has it, its save (which needs three.js) swapped for a plain object
const tdir = mkdtempSync(join(tmpdir(), 'skincheck-')), stub = 'data:text/javascript,export const save = { data: { econ: {} }, write() {} };';
writeFileSync(join(tdir, 'skininv.mjs'), readFileSync(join(REPO, 'js/core/skininv.js'), 'utf8').replace("from './save.js'", 'from "' + stub + '"').replace("from './skins.js'", "from '" + pathToFileURL(join(REPO, 'js/core/skins.js')).href + "'"));
const { skinInv } = await import(pathToFileURL(join(tdir, 'skininv.mjs')).href), { save } = await import(stub);
const out = []; const ok = (name, pass, note = '') => out.push([name, !!pass, note]);
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

// ---- the tiers ----
const want = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic', 'Elite', 'Exotic', 'Ethereal', 'Sovereign', 'Godly'];
ok('11 rarity tiers, lowest first, the owner\'s names', K.RARITIES.length === 11 && K.RARITIES.every((r, i) => r.name === want[i]));
ok('Legendary is the soft gold #E6C35C', K.RARITY.legendary.color.toUpperCase() === '#E6C35C');
ok('Exotic and up have animated borders (shimmer, particles, Sovereign, prismatic Godly); the rest none', K.RARITIES.every((r, i) => (i >= 7) === !!r.anim) && K.RARITY.exotic.anim === 'shimmer' && K.RARITY.ethereal.anim === 'particles' && K.RARITY.godly.anim === 'prismatic');
ok('every tier says what it may change on the model', K.RARITIES.every((r) => typeof K.STRUCTURE[r.id] === 'string'));
// ---- the catalogue ----
const ids = K.SKINS.map((s) => s.id);
ok('skin ids unique', new Set(ids).size === ids.length);
ok('every skin is for a real gun or knife and a real tier', K.SKINS.every((s) => (A.GUN[s.item] || A.MELEE_BY[s.item]) && K.RARITY[s.rarity] && s.name && s.desc));
ok('a skin holds looks only (no stat, price or size keys)', K.SKINS.every((s) => Object.keys(s).every((k) => ['id', 'item', 'rarity', 'name', 'desc'].includes(k))));
ok('knives only come in Exotic and up', K.SKINS.filter((s) => K.isKnife(s.item)).every((s) => K.RARITY[s.rarity].n >= K.RARITY.exotic.n));
ok('every tier has gun skins (Sovereign and Godly included)', K.RARITIES.every((r) => K.SKINS.some((s) => s.rarity === r.id && !K.isKnife(s.item))));
const ladder = { common: 'Rusted', uncommon: 'Green Camo', rare: 'Digital Ocean', epic: 'Deepfreeze', legendary: 'Glass', mythic: 'Prismatic', elite: 'Pulse Rifle', exotic: 'Kraken', ethereal: 'Phantom Tide', sovereign: 'Crown Forge', godly: 'Leviathan' };
ok('the M4A1 ladder: one skin a tier, the owner\'s names', Object.entries(ladder).every(([r, n]) => K.SKINS.some((s) => s.item === 'm4a1' && s.rarity === r && s.name === n)) && K.skinsFor('m4a1').length === 11);
const kar = [['exotic', 'Tidal'], ['ethereal', 'Abyss'], ['sovereign', 'Gilded'], ['sovereign', 'Molten'], ['godly', 'Aethian Dawn']];
ok('the Karambit finishes: Tidal, Abyss, Gilded, Molten, Aethian Dawn', kar.every(([r, n]) => K.SKINS.some((s) => s.item === 'karambit' && s.rarity === r && s.name === n)));
const theirs = /asiimov|dragon lore|howl|doppler|fade|hyper beast|fire serpent|case hardened|crimson web|tiger tooth|lore\b|redline|vulcan|neo-noir|printstream|cyrex|hydroponic|stattrak|souvenir/i;
const ui = readFileSync(join(REPO, 'js/ui/skinsui.js'), 'utf8') + readFileSync(join(REPO, 'js/core/skins.js'), 'utf8');
ok('our own names: none of another game\'s skin names or words (StatTrak, Souvenir...)', !K.SKINS.some((s) => theirs.test(s.name)) && !/stattrak|souvenir|\bcase\b|unbox/i.test(ui.replace(/unboxed|unbox effect/gi, '')));
const money = ['js/core/skins.js', 'js/core/skininv.js', 'js/ui/skinsui.js'].map((p) => readFileSync(join(REPO, p), 'utf8')).join('');
ok('no paid boxes: the skin code calls no store, Stripe, checkout or server; purchase, Battle Pass and events are Coming soon', !/stripe|checkout|store\.|fetch\(|econ\.spend/i.test(money) && K.SOURCES.shop === false && K.SOURCES.battlepass === false && K.SOURCES.event === false);
// ---- the drop table and the chances shown ----
const D = K.dropChances(), sum = D.rows.reduce((a, r) => a + r.total, 0);
ok('the chances shown add up to 100%', near(sum, 1, 1e-9), (sum * 100).toFixed(6) + '%');
ok('a knife drops far less often than a gun skin of the same tier (under half)', D.rows.every((r) => r.knife === 0 || r.knife < r.gun / 2));
ok('no knife chance below Exotic', D.rows.every((r) => r.knife === 0 || K.RARITY[r.rarity].n >= K.RARITY.exotic.n));
const per = K.SKINS.map((s) => { const r = D.rows[K.RARITY[s.rarity].n], n = K.SKINS.filter((x) => x.rarity === s.rarity && K.isKnife(x.item) === K.isKnife(s.item)).length; return [s.id, (K.isKnife(s.item) ? r.knife : r.gun) / n]; }).sort((a, b) => a[1] - b[1]);
ok('a Godly knife is the rarest item of all', per[0][0] === 'karambit.aethiandawn' && per[0][1] < per[1][1], `${per[0][0]} ${(per[0][1] * 100).toFixed(4)}%`);
ok('the drop table, cap and trade-up are marked placeholder', ['weights', 'knife', 'perWeek'].every((k) => K.DROPS.placeholder.includes(k)) && K.TRADEUP.placeholder.includes('n') && K.FAIR.placeholder.length > 0);
// a long seeded run: what drops matches what is shown (within 4 standard deviations for each tier)
const rng = K.seeded(1234), N = 200000, got = {}; let knifeLow = 0;
for (let i = 0; i < N; i++) { const d = K.rollDrop(rng), s = K.SKIN[d.skin], k = s.rarity + (K.isKnife(s.item) ? ':k' : ':g'); got[k] = (got[k] || 0) + 1; if (K.isKnife(s.item) && K.RARITY[s.rarity].n < 7) knifeLow++; }
const bad = []; for (const r of D.rows) for (const [p, t] of [[r.gun, ':g'], [r.knife, ':k']]) { const n = got[r.rarity + t] || 0, sd = Math.sqrt(N * p * (1 - p)) || 1; if (Math.abs(n - N * p) > 4 * sd + 1) bad.push(`${r.rarity}${t} ${n} vs ${(N * p).toFixed(0)}`); }
ok(`${N.toLocaleString('en-US')} seeded drops match the chances shown`, !bad.length && !knifeLow, bad.join('; '));
// ---- the inventory: the weekly cap, equip, the Kill Counter, the trade-up ----
save.data.econ.skins = undefined; skinInv.rng = K.seeded(7);
const drops = []; for (let i = 0; i < K.DROPS.perWeek + 3; i++) drops.push(skinInv.afterBattle(true));
ok(`at most ${K.DROPS.perWeek} free drops a week, then a reason`, drops.filter((d) => d.items).length === K.DROPS.perWeek && drops.slice(K.DROPS.perWeek).every((d) => d.none && /next week/.test(d.none)) && skinInv.left === 0);
ok('no drop for a battle not taken part in', !!skinInv.afterBattle(false).none);
save.data.econ.skins.week -= 1; ok('a new week gives drops again', !!skinInv.afterBattle(true).items);
const c = skinInv.add('m4a1.kraken', true), p = skinInv.add('m4a1.rusted');
skinInv.equip(c.u); ok('equip puts a copy on its gun; look() says skin and count', skinInv.look('m4a1') && skinInv.look('m4a1').skin === 'm4a1.kraken' && skinInv.look('m4a1').kc === 0);
skinInv.countKill('m4a1'); skinInv.countKill('m4a1'); skinInv.countKill('aug');
ok('the Kill Counter counts kills with that copy only', skinInv.item(c.u).kc === 2 && skinInv.item(p.u).kc === null);
skinInv.equip(p.u); ok('one skin a gun: equipping another swaps it; the count stays with its copy', skinInv.look('m4a1').skin === 'm4a1.rusted' && skinInv.item(c.u).kc === 2);
const ten = (id, n = 10) => Array.from({ length: n }, () => skinInv.add(id).u);
ok('9 skins cannot be traded up', !skinInv.tradeCheck(ten('m4a1.rusted', 9)).ok);
ok('mixed rarities cannot be traded up', !skinInv.tradeCheck([...ten('m4a1.rusted', 9), skinInv.add('m4a1.glass').u]).ok);
ok('Godly cannot be traded up', !skinInv.tradeCheck(ten('m4a1.leviathan')).ok);
ok('knives and guns do not mix in a trade-up', !skinInv.tradeCheck([...ten('m4a1.kraken', 9), skinInv.add('karambit.tidal').u]).ok);
const before = skinInv.items.length, tu = ten('m4a1.rusted'); skinInv.equip(tu[0]); const r = skinInv.tradeUp(tu);
ok('10 Common -> 1 Uncommon; the ten are used up and unequipped', r.ok && K.SKIN[r.item.s].rarity === 'uncommon' && skinInv.items.length === before + 1 && !skinInv.equipped('m4a1') || (skinInv.equipped('m4a1') && !tu.includes(skinInv.equipped('m4a1').u)));
let kn = 0; const T = 4000, rr = K.seeded(99); for (let i = 0; i < T; i++) { const x = K.tradeUp(rr, Array(10).fill('m4a1.pulse')); if (K.isKnife(K.SKIN[x.skin].item)) kn++; }
ok(`10 Elite -> Exotic is a knife about ${K.TRADEUP.knife * 100}% of the time`, Math.abs(kn / T - K.TRADEUP.knife) < 0.02, (kn / T * 100).toFixed(1) + '%');
ok('10 Mythic -> Elite never gives a knife (no Elite knives)', [...Array(500)].every(() => !K.isKnife(K.SKIN[K.tradeUp(rr, Array(10).fill('m4a1.prismatic')).skin].item)));
ok('10 knives -> a knife of the next tier', [...Array(200)].every(() => { const x = K.SKIN[K.tradeUp(rr, Array(10).fill('karambit.tidal')).skin]; return K.isKnife(x.item) && x.rarity === 'ethereal'; }));
// ---- fairness: nothing about a skin reaches the stats ----
ok('gunStats() takes no skin (the stats are the gun\'s and its parts\' only)', A.gunStats.length === 2 && JSON.stringify(A.gunStats('m4a1', {})) === JSON.stringify(A.gunStats('m4a1', {})));
const arsenal = readFileSync(join(REPO, 'js/core/arsenal.js'), 'utf8'), soldier = readFileSync(join(REPO, 'js/sim/soldier.js'), 'utf8'), weapons = readFileSync(join(REPO, 'js/sim/weapons.js'), 'utf8');
ok('the arsenal, the shot and the hit box never read a skin', !/skin/i.test(arsenal) && !/skin/i.test(weapons) && (soldier.match(/skinInv/g) || []).length === 2);
const look = readFileSync(join(REPO, 'js/units/v2/skinlook.js'), 'utf8');
ok('skinlook.js adds no lights (no PointLight, SpotLight, DirectionalLight, RectAreaLight)', !/new THREE\.(Point|Spot|Directional|RectArea|Hemisphere)Light/.test(look));
ok('glow is capped at FAIR.glow in the shader', /min\(skE, vec3\(\$\{GLOW\}\)\)/.test(look) && K.FAIR.glow <= 2);

let fails = 0; for (const [n, p, note] of out) { if (!p) fails++; console.log(`${p ? 'pass' : 'FAIL'}  ${n}${note ? '  (' + note + ')' : ''}`); }
console.log(`\n${out.length - fails} of ${out.length} checks pass`); process.exitCode = fails ? 1 : 0;
