// Marine weapons check (js/core/arsenal.js, js/core/loadout.js, js/sim/soldier.js, the marines' crews in js/sim/ai.js).
//   config()     -> config sanity alone. Needs nothing but arsenal.js, so it also runs under Node:
//                     node tools/tests/guncheck.node.mjs
//   await run()  -> everything, on a ?devtest page in a battle as a marine (?auto=marine&nation=aethia|extro):
//                     const m = await import('./tools/tests/guncheck.js'); await m.run()
//                   -> { pass, fail: [[check, detail], ...], all: [[check, 'pass' | 'FAIL', detail], ...] }
//   await reticles() -> the reticle shader itself, on any ?devtest page: every shape drawn in every colour by the game's own
//                   renderer (the Gunsmith's preview path) and the pixels read: lit parts take the colour, gradients run across
//                   them, Candy Cane shows both colours, Prismatic drifts and never flashes, No Reticle lights nothing, etched
//                   lines stay black.
// run() works on a copy of the save and puts the real one back when it is done (Credits, parts and loadouts untouched).
// It asserts on the game's own state, never on looks, and makes no sound (devtest pages are muted).
import * as A from '../../js/core/arsenal.js';

const r2 = (v) => Math.round(v * 100) / 100;
// the buyable guns that are built (ready: true): each has its model file, and the checks below cover it as they cover the defaults
export const BUILT = ['mp5', 'mpx'];
// the buyable SIDEARMS that are built (the machine pistols): carried in place of the pistol
export const BUILT_SIDE = ['tec9', 'mac11'];

export function config() {
  const out = [], ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const STAT = ['dmg', 'rof', 'mag', 'reload', 'range', 'hip', 'ads', 'recoil', 'aim', 'move', 'noise', 'vel'], KINDS = ['kills', 'life', 'hip', 'ads', 'long'];
  const badUnlock = (u, needsWith) => !u || !(u.credits > 0) || !u.challenge || !KINDS.includes(u.challenge.kind) || !(u.challenge.n > 0) || !u.challenge.text || (u.challenge.kind === 'long' && !(u.challenge.m > 0)) || (needsWith && !(u.challenge.with === 'any' || A.GUN[u.challenge.with]));
  // guns
  ok('ids are unique', new Set(A.GUNS.map((g) => g.id)).size === A.GUNS.length && new Set(A.ATTACHMENTS.map((a) => a.id)).size === A.ATTACHMENTS.length && new Set(A.RETICLES.map((r) => r.id)).size === A.RETICLES.length);
  const noStats = A.GUNS.filter((g) => !g.stats || STAT.some((k) => g.stats[k] === undefined) || !(g.stats.range[0] < g.stats.range[1]) || !(g.stats.range[2] > 0 && g.stats.range[2] <= 1) || !(g.stats.ads < g.stats.hip));
  ok('every gun has a full, sane stat line', !noStats.length, noStats.map((g) => g.id));
  const noMeta = A.GUNS.filter((g) => !g.name || !g.desc || !['aethia', 'extro', 'both'].includes(g.nation) || !A.CLASS_NAMES[g.class] || !['main', 'side'].includes(g.slot) || typeof g.ready !== 'boolean');
  ok('every gun has a name, nation, class and slot', !noMeta.length, noMeta.map((g) => g.id));
  const noUn = A.GUNS.filter((g) => (g.price === 0 ? g.unlock !== null : badUnlock(g.unlock, true)));
  ok('every gun is free (a default) or has Credits AND a challenge', !noUn.length, noUn.map((g) => g.id));
  for (const n of A.NATION_KEYS) for (const s of ['main', 'side']) { const d = A.defaultGun(n, s); ok(`${n} has a ready default ${s} gun`, !!d && d.ready && d.price === 0, d && d.id); }
  ok('the four default guns are the owner\'s', ['m4a1', 'usp45'].every((id) => A.GUN[id].nation === 'extro' && A.GUN[id].price === 0) && ['aug', 'glock17'].every((id) => A.GUN[id].nation === 'aethia' && A.GUN[id].price === 0));
  ok('the sniper costs 4,999', A.GUNS.filter((g) => g.class === 'sniper').every((g) => g.unlock.credits === 4999 && g.nation === 'both'));
  ok('guns not built yet are hidden (ready: false)', A.GUNS.filter((g) => g.price !== 0).every((g) => g.ready === (BUILT.includes(g.id) || BUILT_SIDE.includes(g.id))) && A.gunsFor('aethia', 'main').length === 1 + BUILT.filter((id) => A.GUN[id].nation === 'aethia').length && A.gunsFor('extro', 'main').length === 1 + BUILT.filter((id) => A.GUN[id].nation === 'extro').length && A.NATION_KEYS.every((n) => A.gunsFor(n, 'side').length === 1 + BUILT_SIDE.filter((id) => A.GUN[id].nation === n).length));
  const names = A.GUNS.map((g) => g.name), tm = A.TRADEMARKS;
  ok('TRADEMARKS lists every real name used', ['M4A1', 'AUG A3', 'USP .45', 'Glock 17', 'MP5', 'MPX', 'TEC-9', 'MAC-11', 'M249', 'RPK', '417', 'Dragunov'].every((n) => names.includes(n) && tm.includes(n)), tm.join(', '));
  // slots and attachments
  const badSlot = []; for (const g of A.GUNS) { for (const s in g.slots) for (const a of g.slots[s]) if (!A.ATT[a] || A.ATT[a].slot !== s) badSlot.push(g.id + ':' + a); for (const s in g.defaults) if (!g.slots[s] || !g.slots[s].includes(g.defaults[s])) badSlot.push(g.id + ' default ' + s); }
  ok('every attachment on a gun exists and belongs to that slot', !badSlot.length, badSlot);
  const used = new Set(A.GUNS.flatMap((g) => Object.values(g.slots).flat())), orphan = A.ATTACHMENTS.filter((a) => !used.has(a.id) || !A.SLOT_NAMES[a.slot]);
  ok('every attachment fits a slot of some gun', !orphan.length, orphan.map((a) => a.id));
  const noAttUn = A.ATTACHMENTS.filter((a) => (a.unlock === null ? !A.GUNS.some((g) => Object.values(g.defaults).includes(a.id)) : badUnlock(a.unlock, false)));
  ok('every attachment has Credits AND a challenge (or comes built in)', !noAttUn.length, noAttUn.map((a) => a.id));
  // "every attachment that helps one stat costs another a little": at least one stat better and one worse (or a stated cost in play)
  const free = A.ATTACHMENTS.filter((a) => a.unlock).filter((a) => {
    let better = 0, worse = 0; for (const k in a.mul) { const dir = (A.BETTER[k === 'range' ? 'rangeFar' : k] || (k === 'vel' ? 1 : 0)) * (a.mul[k] - 1); if (dir > 0) better++; else if (dir < 0) worse++; }
    if (a.zoom > 1 || a.suppress || a.laser || a.light || (a.reveal !== undefined && a.reveal < 1)) better++;
    if ((a.seen || 1) > 1 || (a.reveal || 1) > 1) worse++;
    return !(better > 0 && worse > 0 && a.good && a.cost);
  });
  ok('every attachment has a benefit and a cost', !free.length, free.map((a) => a.id));
  const s0 = A.gunStats('m4a1', {}), sup = A.gunStats('m4a1', { muzzle: 'supp' }), las = A.gunStats('m4a1', { under: 'laser' }), grip = A.gunStats('m4a1', { under: 'vgrip' }), sc = A.gunStats('m4a1', { sight: 'scope3' });
  ok('suppressor: quieter, hidden from radar, less range', sup.noise < s0.noise * 0.5 && sup.reveal === 0 && sup.suppressed && sup.rangeFar < s0.rangeFar, `${s0.noise} -> ${r2(sup.noise)} m, range ${s0.rangeFar} -> ${sup.rangeFar}`);
  ok('laser: tighter hip fire, seen from further', las.hip < s0.hip && las.laser && las.seen > 1, `${s0.hip} -> ${r2(las.hip)}`);
  ok('grip: less recoil, slower aim', grip.recoil < s0.recoil && grip.aim > s0.aim, `${s0.recoil} -> ${r2(grip.recoil)}`);
  ok('sights magnify 1x / 1.5x / 3x', A.gunStats('m4a1', { sight: 'holo_a' }).sight === 'holo_a' && A.gunStats('m4a1', { sight: 'holo_a' }).zoom === 1 && A.gunStats('m4a1', { sight: 'acog' }).zoom === 1.5 && sc.zoom === 3);
  ok('cleanFit drops what does not fit', JSON.stringify(A.cleanFit('usp45', { sight: 'scope3', under: 'laser', muzzle: 'nope' })) === JSON.stringify({ sight: '', under: 'laser', muzzle: '' }));
  ok('damage falls off between the near and far range', A.falloff(s0, 0) === 1 && A.falloff(s0, 260) < 1 && A.falloff(s0, 260) > s0.rangeMin && A.falloff(s0, 9999) === s0.rangeMin);
  // ---- sight types and variants ----
  const T = Object.fromEntries(A.SIGHT_TYPES.map((t) => [t.id, t])), vars = (t) => T[t].variants.map((v) => v.id), all10 = A.SIGHT_TYPES.flatMap((t) => t.variants.map((v) => v.id)), same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
  ok('three sight types with letter variants: Red Dot A B C, Holographic A B C D, Reflex A B C (the A by the plain name: Red Dot, Holographic, Reflex)', A.SIGHT_TYPES.map((t) => t.name + ' ' + t.variants.map((v) => v.letter).join('')).join(', ') === 'Red Dot ABC, Holographic ABCD, Reflex ABC' && all10.every((id) => A.ATT[id] && A.ATT[id].slot === 'sight' && A.ATT[id].name === T[A.ATT[id].type].name + (A.ATT[id].letter === 'A' ? '' : ' ' + A.ATT[id].letter)), all10.join(' '));
  const strip = (st) => { const o = { ...st }; delete o.sight; delete o.fit; return JSON.stringify(o); };
  const uneven = A.SIGHT_TYPES.filter((t) => t.variants.some((v) => { const a = A.ATT[v.id], a0 = A.ATT[t.variants[0].id]; return a.mul !== t.mul || a.zoom !== t.zoom || a.good !== t.good || a.cost !== t.cost || strip(A.gunStats('m4a1', { sight: v.id })) !== strip(A.gunStats('m4a1', { sight: a0.id })) || 'mul' in v || 'zoom' in v || 'stats' in v; }));
  ok('stats are the same within a sight type (one stat block a type, none on a variant)', !uneven.length, uneven.map((t) => t.id));
  ok('the old sights map: holographic -> Holo A, reflex -> Reflex A, cobra -> Red Dot B', JSON.stringify(A.OLD_SIGHTS) === JSON.stringify({ cobra: 'reddot_b', holo: 'holo_a', reflex: 'reflex_a' }) && A.ATT.holo_a.file === 'holo' && A.ATT.reflex_a.file === 'reflex' && A.ATT.reddot_b.file === 'cobra' && !A.ATT.holo && !A.ATT.reflex && !A.ATT.cobra, JSON.stringify(A.OLD_SIGHTS));
  ok('each type keeps the stats, price and challenge of the sight it was made from', JSON.stringify([T.holo.mul, T.holo.unlock.credits, T.holo.unlock.challenge.kind, T.holo.unlock.challenge.n]) === '[{"ads":0.88,"aim":1.06},1500,"kills",25]' && JSON.stringify([T.reflex.mul, T.reflex.unlock.credits, T.reflex.unlock.challenge.kind, T.reflex.unlock.challenge.n]) === '[{"ads":0.92,"aim":1.03},1500,"ads",8]' && JSON.stringify([T.reddot.mul, T.reddot.unlock.credits, T.reddot.unlock.challenge.kind, T.reddot.unlock.challenge.n]) === '[{"ads":0.86,"aim":1.1},1000,"kills",12]');
  ok('rifles take every Red Dot, Holographic and Reflex variant plus the ACOG, the 2x and 2.5x Compact, the 3x and the 4x Prism', A.GUNS.filter((g) => g.class === 'rifle').length === 2 && A.GUNS.filter((g) => g.class === 'rifle').every((g) => same(g.slots.sight, [...all10, ...MAGS])));
  ok('pistols take Reflex A, Reflex C and Red Dot B only', A.GUNS.filter((g) => g.class === 'pistol').length === 2 && A.GUNS.filter((g) => g.class === 'pistol').every((g) => same(g.slots.sight, ['reflex_a', 'reflex_c', 'reddot_b'])));
  ok('guns not built yet follow the same rule as their old lists', same(A.GUN.mp5.slots.sight, all10) && same(A.GUN.mpx.slots.sight, all10) && same(A.GUN.tec9.slots.sight, ['reflex_a', 'reflex_c', 'reddot_b']) && same(A.GUN.mac11.slots.sight, ['reflex_a', 'reflex_c', 'reddot_b', ...vars('holo')]) && same(A.GUN.m249.slots.sight, [...vars('holo'), 'acog']) && same(A.GUN.rpk.slots.sight, [...vars('holo'), 'acog']) && same(A.GUN.hk417.slots.sight, ['scope4', 'acog']) && same(A.GUN.amr50.slots.sight, ['scope612']));
  ok('magnifying sights stay apart: ACOG 1.5x, 2x and 2.5x Compact, 3x telescopic, 4x Prism, and the 4x and 6x / 12x of guns not built', same(A.ATTACHMENTS.filter((a) => A.magnifies(a.id)).map((a) => a.id), ['acog', 'compact2', 'compact25', 'scope3', 'prism4', 'scope4', 'scope612']) && all10.every((id) => !A.magnifies(id)) && A.ATT.compact2.zoom === 2 && A.ATT.compact25.zoom === 2.5 && A.ATT.prism4.zoom === 4);
  const badLook = A.SIGHT_TYPES.flatMap((t) => t.variants.filter((v, i) => (i === 0 ? v.letter !== 'A' || v.look : !v.look || v.look.credits !== 999 || v.look.placeholder !== true || badUnlock(v.look, false))).map((v) => v.id));
  ok('variant A comes with its type; B, C and D are 999 Credits or a challenge (placeholders)', !badLook.length && JSON.stringify(A.unlockFor('m4a1', 'holo_a')) === JSON.stringify(A.typeUnlock('m4a1', 'holo')) && A.unlockFor('m4a1', 'holo_b').credits === 999 && A.unlockFor('m4a1', 'holo_b').needs === 'holo' && A.unlockFor('m4a1', 'holo_b').cosmetic === true && A.unlockFor('aug', 'reddot_b').credits === 999 && A.unlockFor('aug', 'reflex_c').needs === 'reflex', badLook);
  ok('a pistol\'s Red Dot type brings Red Dot B, at the old cobra\'s price and (halved) challenge', A.sightBase('usp45', 'reddot') === 'reddot_b' && A.sightBase('m4a1', 'reddot') === 'reddot_a' && A.sightBase('usp45', 'reflex') === 'reflex_a' && A.sightBase('usp45', 'holo') === '' && A.unlockFor('usp45', 'reddot_b').credits === 1000 && A.unlockFor('usp45', 'reddot_b').challenge.n === 6 && !A.unlockFor('usp45', 'reddot_b').needs && A.unlockFor('usp45', 'reflex_a').challenge.n === 4 && A.unlockFor('usp45', 'reflex_c').needs === 'reflex', JSON.stringify(A.unlockFor('usp45', 'reddot_b')));
  const sights = A.ATTACHMENTS.filter((a) => a.slot === 'sight');
  ok('every sight has a reticle shape the shader knows, and the ten variants and five magnifiers use all fifteen', sights.every((a) => A.RETICLE_SHAPES.includes(a.reticle)) && new Set(sights.map((a) => a.reticle)).size === 15 && A.RETICLE_SHAPES.length === 15, sights.map((a) => a.reticle).join(' '));
  ok('"Cobra" is off TRADEMARKS and no sight carries the name; "ACOG" stays', !A.TRADEMARKS.includes('Cobra') && A.TRADEMARKS.includes('ACOG') && !/cobra/i.test(JSON.stringify(A.ATTACHMENTS.map((a) => [a.name, a.good, a.cost, a.housing, a.shape]))));
  // sidegrades: no buyable gun beats its nation's default in the same slot on every stat (and none is worse on every stat)
  const cmp = []; for (const g of A.GUNS.filter((x) => x.price !== 0)) for (const n of (g.nation === 'both' ? A.NATION_KEYS : [g.nation])) {
    const d = A.gunStats(A.defaultGun(n, g.slot).id, {}), b = A.gunStats(g.id, {}); let up = 0, down = 0;
    for (const k in A.BETTER) { const v = (b[k] - d[k]) * A.BETTER[k]; if (v > 1e-9) up++; else if (v < -1e-9) down++; }
    if (!(up > 0 && down > 0)) cmp.push(`${g.id} vs ${d.id}: ${up} better, ${down} worse`);
  }
  ok('buyable guns are sidegrades', !cmp.length, cmp);
  // the default pair of each slot is level: the same damage a second within 5%
  const dps = (id) => A.GUN[id].stats.dmg * A.GUN[id].stats.rof;
  ok('the two nations\' default guns hit equally hard a second', Math.abs(dps('m4a1') / dps('aug') - 1) < 0.05 && Math.abs(dps('usp45') / dps('glock17') - 1) < 0.05, `${dps('m4a1')} / ${dps('aug')}, ${r2(dps('usp45'))} / ${r2(dps('glock17'))}`);
  // reticle colours: the owner's table, word for word
  const R = Object.fromEntries(A.RETICLES.map((r) => [r.id, r]));
  ok('reticle prices are the owner\'s', R.red.price === 0 && R.green.price === 999 && ['blue', 'yellow', 'teal', 'pink', 'orange'].every((k) => R[k].price === 1999) && ['sunset', 'ocean', 'cupcakes'].every((k) => R[k].price === 4999 && R[k].colors.length === 2) && R.none.price === 14999);
  ok('reticle descriptions are the owner\'s exact words', R.red.desc === 'Changes reticle colour to red.' && R.orange.desc === 'Changes reticle colour to orange.' && R.sunset.desc === 'A soothing sunset touch to your reticle to calm down while firing your gun.'
    && R.ocean.desc === 'Cool ocean blues for your reticle. Stay calm and steady, even in the deep end.' && R.cupcakes.desc === 'A sweet pink and purple treat for your reticle. Sugar-coated, but still deadly.' && R.none.desc === 'oh wow tryhard flexing here'
    && R.prismatic.desc === 'Changes your reticle to a rainbow wave that cycles through every colour of the rainbow.');
  ok('the gradients are two colours each: Sunset, Ocean, Cupcakes and Candy Cane', ['sunset', 'ocean', 'cupcakes', 'candycane'].every((k) => R[k] && R[k].colors.length === 2 && R[k].colors[0] !== R[k].colors[1]) && !R.sunset.bands && !R.ocean.bands && !R.cupcakes.bands);
  ok('Candy Cane is in the table as an exclusive: red and white, not for sale, marked as the advent calendar\'s day 10 prize', !!R.candycane && R.candycane.exclusive === true && R.candycane.price === undefined && !R.candycane.money && R.candycane.colors.join() === '#ff2a1f,#ffffff' && R.candycane.bands > 0 && /Advent Calendar, day 10/.test(R.candycane.source) && !!R.candycane.desc, JSON.stringify(R.candycane));
  ok('every reticle colour is solid, a gradient, No Reticle or Prismatic, and has a name and a description', A.RETICLES.every((r) => r.name && r.desc && (r.none || r.prismatic ? r.colors.length === 0 : r.colors.length === 1 || r.colors.length === 2)) && A.RETICLES.length === 13, A.RETICLES.length);
  ok('Prismatic is real money and switched off', R.prismatic.money === true && R.prismatic.enabled === false && R.prismatic.cad === 1.99 && R.prismatic.cycle >= 4);
  // ---- the buyable guns that are built ----
  for (const id of BUILT) { const g = A.GUN[id], b0 = A.gunStats(id, {}), b1 = A.gunStats(id, { stock: 'collapsed' });
    ok(`${g.name}: a submachine gun for Credits or a challenge (placeholders), taking the ten 1x sights, four under-barrel parts, three barrel parts and a stock that pushes in`, g.class === 'smg' && g.slot === 'main' && g.auto && g.ready && g.placeholder === true && g.unlock.placeholder === true && g.unlock.credits > 0 && !!A.GUN[g.unlock.challenge.with] && same(g.slots.sight, all10) && same(g.slots.under, ['vgrip', 'agrip', 'laser', 'light']) && same(g.slots.muzzle, ['fhider', 'supp', 'brake']) && same(g.slots.stock, ['collapsed']) && A.noneName(id, 'stock') === 'Stock extended' && JSON.stringify(A.cleanFit(id, { sight: 'acog', stock: 'wirestock' })) === JSON.stringify({ sight: '', under: '', muzzle: '', stock: '' }), JSON.stringify(g.slots));
    ok(`${g.name}: the stock pushed in is faster to aim and to move with, and kicks more; nothing else changes`, b1.aim < b0.aim && b1.move > b0.move && b1.recoil > b0.recoil && b1.dmg === b0.dmg && b1.rangeFar === b0.rangeFar && b1.hip === b0.hip && b1.fit.stock === 'collapsed', `aim ${b0.aim} -> ${r2(b1.aim)} s, recoil ${b0.recoil} -> ${r2(b1.recoil)}`); }
  // the machine pistols: sidearms; the TEC-9 takes no barrel part and no stock, the MAC-11 a wire stock (none is the standard)
  for (const id of BUILT_SIDE) { const g = A.GUN[id], mac = id === 'mac11', pist = ['reflex_a', 'reflex_c', 'reddot_b'];
    ok(`${g.name}: a machine pistol carried as the sidearm, for Credits or a challenge (placeholders), with the owner's list of parts`, g.class === 'mpistol' && g.slot === 'side' && g.auto && g.ready && g.placeholder === true && g.unlock.placeholder === true && g.unlock.credits > 0 && !!A.GUN[g.unlock.challenge.with] && same(g.slots.sight, mac ? [...pist, ...vars('holo')] : pist) && same(g.slots.under, ['laser', 'light'])
      && (mac ? same(g.slots.muzzle, ['supp', 'brake']) && same(g.slots.stock, ['wirestock']) && A.noneName(id, 'stock') === 'No stock' : !g.slots.muzzle && !g.slots.stock) && !A.cleanFit(id, { sight: 'acog', under: 'vgrip', muzzle: 'fhider', stock: 'collapsed' }).sight && !A.cleanFit(id, { under: 'vgrip' }).under && !A.cleanFit(id, { muzzle: 'fhider' }).muzzle && !A.cleanFit(id, { stock: 'collapsed' }).stock, JSON.stringify(g.slots));
    if (mac) { const b0 = A.gunStats(id, {}), b1 = A.gunStats(id, { stock: 'wirestock' }); ok(`${g.name}: no stock is the standard; the wire stock fitted kicks less and is slower to aim; nothing else changes`, b1.recoil < b0.recoil && b1.aim > b0.aim && b1.dmg === b0.dmg && b1.rangeFar === b0.rangeFar && b1.hip === b0.hip && b1.move === b0.move && b0.fit.stock === '' && b1.fit.stock === 'wirestock', `recoil ${b0.recoil} -> ${r2(b1.recoil)}, aim ${b0.aim} -> ${r2(b1.aim)} s`); } }
  ok('computer-controlled marines: a small share of a nation carries one of its buyable guns in place of the rifle or the pistol (CREW_GUNS, placeholders)', Object.entries(A.CREW_GUNS).every(([id, p]) => A.GUN[id] && A.GUN[id].price !== 0 && p > 0 && p <= 0.2) && [...BUILT, ...BUILT_SIDE].every((id) => A.CREW_GUNS[id] > 0), JSON.stringify(A.CREW_GUNS));
  const text = JSON.stringify([A.GUNS, A.ATTACHMENTS, A.RETICLES]);
  ok('no player-visible text says NPC, bot or AI', !/\b(NPC|NPCs|bot|bots|AI)\b/.test(text));
  return out;
}

export async function run() {
  const S = window.__steelTide, { app, world, player, battle, save, input } = S, out = config();
  const ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const { loadout } = await import('../../js/core/loadout.js'), { econ } = await import('../../js/core/economy.js'), GM = await import('../../js/units/v2/guns.js'), THREE = S.THREE;
  const adv = (s) => app.advance(s);
  // the first-person gun is put together when a frame is drawn, not when the simulation steps: draw a few
  const fp = (await import('../../js/sim/v2/fpview.js')).fpview, draw = (s = 0.5) => { for (let i = 0; i < Math.ceil(s / 0.05); i++) app.present(0.05, true, false); };
  const done = () => ({ pass: out.filter((x) => x[1] === 'pass').length, fail: out.filter((x) => x[1] !== 'pass').map((x) => [x[0], x[2]]), all: out });
  let u = player.unit;
  if (!u || u.kind !== 'soldier' || !u.alive || u.aboard || !u.on) { ok('setup: in a battle as a marine on a deck', false, 'load ?auto=marine&nation=aethia (or extro) first'); return done(); }
  const real = JSON.stringify(save.data), realLs = localStorage.getItem('steelTide.save.v1'), nat = u.nation, foe = nat === 'aethia' ? 'extro' : 'aethia', mainId = A.defaultGun(nat, 'main').id, sideId = A.defaultGun(nat, 'side').id;
  const made = [];
  try {
    u.invuln = world.t + 1e6; if (player.mode !== 'first') player.mode = 'first';
    // ---- the save: an old one loads, purchases, challenges, the loadout per nation ----
    const old = JSON.parse(real); delete old.econ.guns; localStorage.setItem('steelTide.save.v1', JSON.stringify(old)); save.load();
    ok('a save from before the Gunsmith loads with the default guns', loadout.set('aethia').main === 'aug' && loadout.set('extro').side === 'usp45' && loadout.set(nat).ret === 'red' && save.data.econ.credits === old.econ.credits, JSON.stringify(save.data.econ.guns));
    ok('nothing is owned beyond the defaults', loadout.ownsGun(mainId) && !loadout.ownsAtt(mainId, 'holo_a') && !loadout.ownsType(mainId, 'holo') && !loadout.ownsRet('green') && !loadout.ownsRet('prismatic') && !loadout.ownsGun('mp5'));
    save.data.econ.credits = 1000;
    const poor = loadout.buyAtt(mainId, 'holo_a'); ok('too few Credits: refused, with the shortfall', !poor.ok && poor.need === 500 && save.data.econ.credits === 1000, JSON.stringify(poor));
    save.data.econ.credits = 10000;
    const early = loadout.buyAtt(mainId, 'holo_b'); ok('a cosmetic variant cannot be bought before its type is unlocked on the gun', !early.ok && early.needs === 'holo' && !!early.why && save.data.econ.credits === 10000 && !loadout.ownsAtt(mainId, 'holo_b'), JSON.stringify(early));
    const b1 = loadout.buyAtt(mainId, 'holo_a'); ok('unlock by Credits: paid once and owned (Holo A: the Holo type\'s price)', b1.ok && save.data.econ.credits === 8500 && loadout.ownsAtt(mainId, 'holo_a') && loadout.ownsType(mainId, 'holo') && loadout.buyAtt(mainId, 'holo_a').ok && save.data.econ.credits === 8500, save.data.econ.credits);
    ok('the type brings variant A only: B, C and D are not owned with it', !loadout.ownsAtt(mainId, 'holo_b') && !loadout.ownsAtt(mainId, 'holo_c') && !loadout.ownsAtt(mainId, 'holo_d'));
    ok('a part bought for one gun is not owned on another (ATTACHMENTS_PER_GUN)', A.ATTACHMENTS_PER_GUN ? !loadout.ownsAtt(A.defaultGun(foe, 'main').id, 'holo_a') : loadout.ownsAtt(A.defaultGun(foe, 'main').id, 'holo_a'));
    ok('a part that does not fit cannot be bought', !loadout.buyAtt(sideId, 'scope3').ok && !loadout.buyAtt('mp5', 'holo_a').ok && !loadout.buyAtt(sideId, 'holo_a').ok && !loadout.buyAtt(sideId, 'reddot_a').ok && save.data.econ.credits === 8500);
    const br = loadout.buyRet('green'); ok('a reticle colour is bought with Credits', br.ok && save.data.econ.credits === 7501 && loadout.ownsRet('green'));
    const bp = loadout.buyRet('prismatic'); ok('Prismatic cannot be bought (real money, switched off)', !bp.ok && bp.soon === true && !loadout.ownsRet('prismatic') && save.data.econ.credits === 7501 && !loadout.setRet(nat, 'prismatic').ok);
    // a cosmetic variant: 999 Credits once its type is there; on a pistol the Red Dot type brings Red Dot B (the old cobra's price)
    { const c0 = save.data.econ.credits, r1 = loadout.buyAtt(mainId, 'holo_b'), c1 = save.data.econ.credits, r2 = loadout.buyAtt(sideId, 'reflex_c'), r3 = loadout.buyAtt(sideId, 'reddot_b'), c3 = save.data.econ.credits;
      ok('a cosmetic variant costs 999 Credits once its type is unlocked', r1.ok && c0 - c1 === 999 && loadout.ownsAtt(mainId, 'holo_b') && !loadout.ownsAtt(mainId, 'holo_c') && loadout.buyAtt(mainId, 'holo_b').ok && save.data.econ.credits === c3, c0 + ' -> ' + c1);
      ok('a pistol: Reflex C waits for the Reflex type; the Red Dot type is bought as Red Dot B for 1,000', !r2.ok && r2.needs === 'reflex' && r3.ok && c1 - c3 === 1000 && loadout.ownsAtt(sideId, 'reddot_b') && loadout.ownsType(sideId, 'reddot') && !loadout.ownsAtt(sideId, 'reflex_a'), c1 + ' -> ' + c3); }
    // Candy Cane: an exclusive. Never for sale; owned (and usable) only once its event has put it in the save
    { const c0 = save.data.econ.credits, b = loadout.buyRet('candycane'), s1 = loadout.setRet(nat, 'candycane'), o1 = loadout.ownsRet('candycane'); loadout.data.ret.push('candycane'); const o2 = loadout.ownsRet('candycane'), s2 = loadout.setRet(nat, 'candycane'), used = loadout.carry(nat).ret;
      loadout.data.ret = loadout.data.ret.filter((x) => x !== 'candycane'); const back = loadout.carry(nat).ret;
      ok('Candy Cane cannot be bought or used; given by its event it is owned and can be used', !b.ok && b.exclusive === true && !s1.ok && !o1 && save.data.econ.credits === c0 && o2 && s2.ok && used === 'candycane' && back === 'red', JSON.stringify([b, s1, used, back])); }
    // challenges: counters advance from kills; the item unlocks when the count is reached
    const need = A.unlockFor(mainId, 'vgrip').challenge.n; let got = [];
    for (let i = 0; i < need; i++) got = got.concat(loadout.kill({ gun: mainId, ads: i % 2 === 0, dist: 30 + i * 5 }));
    ok('unlock by challenge: kills with the gun', loadout.ownsAtt(mainId, 'vgrip') && got.includes(mainId + ':vgrip') && loadout.progress(A.unlockFor(mainId, 'vgrip').challenge, mainId).done, `${need} kills`);
    ok('a sight type earned by its challenge brings variant A, not the cosmetic ones (Red Dot: 12 kills)', loadout.ownsType(mainId, 'reddot') && loadout.ownsAtt(mainId, 'reddot_a') && got.includes(mainId + ':reddot_a') && !loadout.ownsAtt(mainId, 'reddot_b') && !loadout.ownsAtt(mainId, 'reddot_c') && !got.includes(mainId + ':reddot_b'), `${need} kills`);
    ok('aimed, hip-fire and long-range kills are counted apart', loadout.counter(mainId, 'ads') === Math.ceil(need / 2) && loadout.counter(mainId, 'hip') === Math.floor(need / 2) && loadout.counter(mainId, 'long80') > 0 && loadout.counter(mainId, 'long80') < need && loadout.counter('any', 'kills') === need, JSON.stringify(save.data.econ.guns.ch[mainId]));
    ok('kills in one life: the count starts again after a death', (() => { const a = loadout.counter(mainId, 'life'); loadout.died(); loadout.kill({ gun: mainId, ads: true, dist: 10 }); return a === need && loadout.counter(mainId, 'life') === need; })());
    ok('a sidearm\'s challenges ask for fewer kills', A.unlockFor(sideId, 'supp').challenge.n === Math.ceil(A.ATT.supp.unlock.challenge.n * A.SIDEARM_CHALLENGE) && A.unlockFor(sideId, 'supp').challenge.text.includes(String(A.unlockFor(sideId, 'supp').challenge.n)), A.unlockFor(sideId, 'supp').challenge.text);
    // the loadout, per nation, through a write and a load
    ok('fitting needs ownership', !loadout.fitAtt(nat, mainId, 'sight', 'acog').ok && !loadout.fitAtt(nat, mainId, 'sight', 'holo_c').ok && loadout.fitAtt(nat, mainId, 'sight', 'holo_a').ok && loadout.fitAtt(nat, mainId, 'under', 'vgrip').ok && loadout.setRet(nat, 'green').ok);
    save.write(); save.load();
    const c1 = loadout.carry(nat), c2 = loadout.carry(foe);
    ok('the loadout is saved per nation and loads again', c1.main.id === mainId && c1.main.fit.sight === 'holo_a' && c1.main.fit.under === 'vgrip' && c1.ret === 'green' && c2.main.fit.sight === '' && c2.ret === 'red' && loadout.ownsAtt(mainId, 'holo_a') && loadout.ownsAtt(mainId, 'holo_b') && loadout.ownsAtt(sideId, 'reddot_b') && loadout.counter(mainId, 'kills') === need + 1, JSON.stringify(c1) + ' / ' + JSON.stringify(c2));
    save.data.econ.guns.load[nat].fit[mainId].sight = 'acog'; save.data.econ.guns.load[nat].main = 'amr50';   // (the ACOG is neither bought nor earned above)
    ok('an edited save cannot carry what is not owned or not ready', loadout.carry(nat).main.id === mainId && loadout.carry(nat).main.fit.sight === '' && loadout.carry(nat).main.fit.under === 'vgrip', JSON.stringify(loadout.carry(nat).main));

    // a cosmetic variant by its challenge (Red Dot B: 40 kills with the gun, on top of the type)
    { const lk = A.unlockFor(mainId, 'reddot_b'), more = lk.challenge.n - loadout.counter(mainId, 'kills'); let g2 = []; for (let i = 0; i < more; i++) g2 = g2.concat(loadout.kill({ gun: mainId, ads: true, dist: 20 }));
      ok('a cosmetic variant is earned by its own challenge', lk.cosmetic === true && more > 0 && loadout.ownsAtt(mainId, 'reddot_b') && g2.includes(mainId + ':reddot_b') && !loadout.ownsAtt(mainId, 'reddot_c') === !loadout.progress(A.unlockFor(mainId, 'reddot_c').challenge, mainId).done, lk.challenge.text); }
    // ---- an OLD save (before the sight types): its three sights, its unlocks and its challenge progress carry over ----
    { const keep = JSON.stringify(save.data), oldSave = JSON.parse(real); oldSave.econ.credits = 4321;
      oldSave.econ.guns = { own: [], att: ['m4a1:holo', 'm4a1:vgrip', 'usp45:cobra', 'glock17:reflex', 'usp45:supp'], ret: ['green'], sh: [], ml: [], ch: { m4a1: { kills: 7, ads: 3 }, aug: { kills: 25 }, glock17: { kills: 2 } },
        load: { extro: { main: 'm4a1', side: 'usp45', fit: { m4a1: { sight: 'holo', under: 'vgrip', muzzle: '' }, usp45: { sight: 'cobra', under: '', muzzle: 'supp' } }, ret: 'green' }, aethia: { main: 'aug', side: 'glock17', fit: { aug: { sight: 'holo', under: '', muzzle: '' }, glock17: { sight: 'reflex' } }, ret: 'red' } } };
      localStorage.setItem('steelTide.save.v1', JSON.stringify(oldSave)); save.load();
      const ex = loadout.carry('extro'), ae = loadout.carry('aethia');
      ok('an old loadout opens with the mapped sights (holo -> Holo A, cobra -> Red Dot B, reflex -> Reflex A)', ex.main.fit.sight === 'holo_a' && ex.main.fit.under === 'vgrip' && ex.side.fit.sight === 'reddot_b' && ex.side.fit.muzzle === 'supp' && ae.side.fit.sight === 'reflex_a' && ex.ret === 'green' && save.data.econ.credits === 4321, JSON.stringify([ex.main.fit, ex.side.fit, ae.side.fit]));
      ok('old unlocks carry over: the holographic is the Holo type and Holo A, the cobra is the Red Dot type and Red Dot B, the reflex is Reflex A', loadout.ownsType('m4a1', 'holo') && loadout.ownsAtt('m4a1', 'holo_a') && loadout.ownsType('usp45', 'reddot') && loadout.ownsAtt('usp45', 'reddot_b') && loadout.ownsType('glock17', 'reflex') && loadout.ownsAtt('glock17', 'reflex_a') && loadout.ownsAtt('m4a1', 'vgrip') && loadout.ownsAtt('usp45', 'supp'), JSON.stringify(save.data.econ.guns.att));
      ok('nothing more is owned than before: no cosmetic variant, no other type, no other gun\'s sight', !loadout.ownsAtt('m4a1', 'holo_b') && !loadout.ownsAtt('m4a1', 'reddot_a') && !loadout.ownsAtt('usp45', 'reflex_a') && !loadout.ownsAtt('glock17', 'reflex_c') && !loadout.ownsAtt('glock17', 'reddot_b') && !loadout.ownsAtt('m4a1', 'acog'));
      ok('challenge progress carries over: 25 old kills with the AUG still earn its Holo (as Holo A), 7 with the M4A1 still count', loadout.ownsType('aug', 'holo') && ae.main.fit.sight === 'holo_a' && !loadout.ownsAtt('aug', 'holo_b') && loadout.counter('m4a1', 'kills') === 7 && loadout.counter('m4a1', 'ads') === 3 && loadout.progress(A.typeUnlock('m4a1', 'reddot').challenge, 'm4a1').have === 7);
      save.write(); save.load(); const again = JSON.stringify(save.data.econ.guns.att.slice().sort()), ex2 = loadout.carry('extro');
      ok('the migrated save is written and loads the same again; no old sight id is left in it', ex2.main.fit.sight === 'holo_a' && ex2.side.fit.sight === 'reddot_b' && !/:cobra"|"sight":"(holo|reflex|cobra)"/.test(JSON.stringify(save.data.econ.guns)) && again === JSON.stringify(['glock17:reflex', 'glock17:reflex_a', 'm4a1:holo', 'm4a1:holo_a', 'm4a1:vgrip', 'usp45:reddot', 'usp45:reddot_b', 'usp45:supp'].sort()), again);
      localStorage.setItem('steelTide.save.v1', keep); save.load(); }

    // ---- in the battle: two guns, their magazines, reload, aiming ----
    const giv = (main = {}, side = {}, ret = 'red') => { u.setLoadout({ main: { id: mainId, fit: main }, side: { id: sideId, fit: side }, ret }); adv(0.5); };
    // the marines waiting on this deck are taken out of the way (not those riding the helicopter); the battle replaces them later
    const clearDeck = () => { for (const m of world.units.slice()) if (m.kind === 'soldier' && m !== u && m.alive && !m.isPlayer && !m.aboard && !m.gun && m.pos.distanceTo(u.pos) < 500) { world.remove(m); m.alive = false; } };
    const fire = (secs) => { input.mlmb = true; input.lmbHit = true; adv(secs); input.mlmb = false; adv(0.05); };
    clearDeck(); giv(); player.pitch = 0.6; adv(0.2);
    const st0 = u.guns[0].st, st1 = u.guns[1].st;
    ok('a marine carries a main gun and a sidearm, each with a full magazine', u.guns.length === 2 && u.guns[0].id === mainId && u.guns[1].id === sideId && u.guns[0].mag === st0.mag && u.guns[1].mag === st1.mag && u.selKey === 'main', `${u.guns[0].id} ${u.guns[0].mag}, ${u.guns[1].id} ${u.guns[1].mag}`);
    fire(1); const m0 = u.guns[0].mag;
    ok('the main gun fires on automatic at its fire rate', st0.mag - m0 >= Math.floor(st0.rof) - 1 && st0.mag - m0 <= Math.ceil(st0.rof) + 1 && u.guns[1].mag === st1.mag, `${st0.mag - m0} rounds in 1 s (rate ${st0.rof})`);
    input.act('weapon2', true); adv(0.05); input.act('weapon2', false); const swap = u.swapT; adv(0.6);
    ok('2 draws the sidearm (it takes a moment)', u.selKey === 'side' && u.w === u.guns[1] && swap > 0 && u.mag === st1.mag, r2(swap) + ' s');
    fire(1); const afterHold = u.guns[1].mag; for (let i = 0; i < 3; i++) fire(0.3);
    ok('the pistol fires one round a press', afterHold === st1.mag - 1 && u.guns[1].mag === st1.mag - 4 && u.guns[0].mag === m0, `${st1.mag} -> ${afterHold} -> ${u.guns[1].mag}`);
    input.act('reload', true); adv(0.05); input.act('reload', false); const rT = u.reloadT; adv(st1.reload + 0.2);
    ok('each gun reloads its own magazine in its own time', Math.abs(rT - st1.reload) < 0.2 && u.guns[1].mag === st1.mag && u.guns[0].mag === m0, `${r2(rT)} s; main still ${m0}`);
    input.wheel = 1; adv(0.1); const w1 = u.selKey; adv(0.5); input.wheel = -1; adv(0.1); const w2 = u.selKey; adv(0.5); input.act('weapon1', true); adv(0.05); input.act('weapon1', false); adv(0.5);
    ok('the wheel and 1 change gun too (the wheel goes on from the sidearm to the melee weapon, and back)', w1 === 'melee' && w2 === 'side' && u.selKey === 'main', `${w1}, ${w2}, ${u.selKey}`);
    u.reload(); adv(0.3); u.selKey = 'side'; adv(0.5); u.selKey = 'main'; adv(0.5);
    ok('changing gun breaks off a reload', u.guns[0].reloadT === 0 && u.guns[0].mag === m0);
    u.reload(); adv(st0.reload + 0.2); ok('the main gun reloads', u.guns[0].mag === st0.mag);
    u.guns[0].mag = 1; fire(0.6); adv(0.1); ok('an empty magazine starts a reload', u.guns[0].mag === 0 && u.reloadT > 0, r2(u.reloadT)); adv(st0.reload + 0.2);
    // aiming: the sight comes up in the gun's aim time, the scatter closes, the view closes in by the sight's power
    const fov0 = S.gfx.camera.fov; input.mrmb = true; adv(st0.aim * 0.5); const half = player.zoom; adv(st0.aim + 0.3);
    fire(0.25); const adsSp = u.spreadNow, adsBl = u.bloomShot, fov1 = S.gfx.camera.fov; input.mrmb = false; adv(st0.aim + 0.3); fire(0.25); const hipSp = u.spreadNow;
    ok('aiming takes the gun\'s aim time', half > 0.3 && half < 0.75 && player.zoom < 0.05, r2(half) + ' half-way');
    ok('aimed fire scatters less than hip fire, by the gun\'s numbers (the aimed one times the burst\'s bloom)', Math.abs(adsSp * 1000 - st0.ads * adsBl) < 0.05 && adsBl <= A.RECOIL_RULES.bloomMax && Math.abs(hipSp * 1000 - st0.hip) < 0.05, `${r2(adsSp * 1000)} (bloom ${r2(adsBl)}) / ${r2(hipSp * 1000)} mrad`);
    ok('iron sights lean in a little', Math.abs(fov0 / fov1 - A.HANDLING.adsZoom) < 0.03, r2(fov0 / fov1) + 'x');
    for (const [sight, want] of [['holo_a', A.HANDLING.adsZoom], ['acog', 1.5 * A.HANDLING.opticZoom], ['scope3', 3 * A.HANDLING.opticZoom]]) {
      giv({ sight }); input.mrmb = true; adv(u.w.st.aim + 0.4); draw(); const z = fov0 / S.gfx.camera.fov, ret = fp.scene.getObjectByName('reticle');
      input.mrmb = false; adv(u.w.st.aim + 0.4);
      ok(`${sight}: the view closes in ${r2(want)}x and the sight carries a reticle`, Math.abs(z - want) < 0.05 && !!ret && ret.material.uniforms.uKind.value >= 0, r2(z) + 'x');
    }
    // every sight variant, on the guns that take it: it is built, the eye comes onto its line, and its own reticle is on the middle of the screen
    { const gunOf = (o) => { while (o && !/^gun_/.test(o.name)) o = o.parent; return o; }, bad = [], seen = [];
      const through = (id, side) => {
        giv(side ? {} : { sight: id }, side ? { sight: id } : {}); if (side) { u.selKey = 'side'; adv(0.6); }
        input.mrmb = true; adv(u.w.st.aim + 0.5); draw(0.6);
        const ret = fp.scene.getObjectByName('reticle'), gun = gunOf(ret); let why = '';
        if (!ret || !gun || !ret.visible) why = 'no reticle';
        else {
          gun.updateWorldMatrix(true, false); ret.updateWorldMatrix(true, false);
          const axis = new THREE.Vector3(0, 0, -1).transformDirection(gun.matrixWorld), eye = gun.userData.eye.clone().applyMatrix4(gun.matrixWorld), c = new THREE.Box3().setFromObject(ret).getCenter(new THREE.Vector3()).project(fp.camera);
          if (ret.material.uniforms.uKind.value !== GM.RETICLE_KIND[id]) why = 'not its own reticle';
          else if (Math.hypot(axis.x, axis.y) > 0.006) why = 'the sight line is ' + r2(Math.hypot(axis.x, axis.y) * 1000) + ' mrad off the middle';
          else if (eye.length() > 0.004) why = 'the eye is ' + r2(eye.length() * 1000) + ' mm off the sight line';
          else if (Math.hypot(c.x, c.y) > 0.03) why = 'the window is off the middle of the screen';
          else if (fp.state.gun !== (side ? sideId : mainId) || player.zoom < 0.95 || gun.userData.fit.sight !== id) why = 'not aimed';
        }
        seen.push(id); if (why) bad.push((side ? 'pistol ' : '') + id + ': ' + why);
        input.mrmb = false; adv(0.4); if (side) { u.selKey = 'main'; adv(0.6); }
      };
      for (const id of A.GUN[mainId].slots.sight) through(id, false);
      ok('every sight the rifle takes is built and aims with its own reticle on the middle of the screen (ten variants and the five magnifiers)', seen.length === 15 && !bad.length, bad.join('; ') || seen.join(' '));
      seen.length = 0; bad.length = 0; for (const id of A.GUN[sideId].slots.sight) through(id, true);
      ok('the pistol aims through Red Dot B, Reflex A and Reflex C, each with its own reticle on the middle of the screen', seen.length === 3 && !bad.length, bad.join('; ') || seen.join(' ')); }
    // every reticle colour reaches every reticle shape (solid, gradient, No Reticle, Prismatic and any exclusive)
    { const bad = [], hexOf = (c) => '#' + c.getHexString(), shapes = A.ATTACHMENTS.filter((x) => x.slot === 'sight' && A.GUNS.some((g) => g.ready && g.slots.sight.includes(x.id)));   // (the sights of guns that are built)
      for (const r of A.RETICLES) for (const a of shapes) {
        const gun = A.GUNS.find((g) => g.ready && g.slots.sight.includes(a.id)), m = GM.buildGun(gun.id, { sight: a.id }, { lod: 0, fp: true, ret: r.id }).userData.reticle, un = m && m.material.uniforms;
        const good = !!un && un.uKind.value === GM.RETICLE_KIND[a.id] && un.uKind.value === A.RETICLE_SHAPES.indexOf(a.reticle) && un.uMode.value === (r.prismatic ? 1 : r.none ? 2 : 0) && un.uBands.value === (r.bands || 0) && un.uGain.value === 1 && (r.colors.length ? hexOf(un.uA.value) === r.colors[0] && hexOf(un.uB.value) === (r.colors[1] || r.colors[0]) : true);
        if (!good) bad.push(a.id + '+' + r.id);
      }
      ok(`every reticle colour with every reticle shape: ${A.RETICLES.length} colours x ${shapes.length} sights`, shapes.length === 15 && !bad.length, bad.join(' ')); }
    // reticle colours reach the sight
    { const look = (ret) => { giv({ sight: 'holo_a' }, {}, ret); draw(); const m = fp.scene.getObjectByName('reticle').material.uniforms; return [m.uMode.value, '#' + m.uA.value.getHexString(), '#' + m.uB.value.getHexString()]; };
      const a = look('green'), b = look('ocean'), c = look('none'), d = look('prismatic');
      ok('the reticle takes the loadout\'s colour: solid, gradient, none, Prismatic', a[0] === 0 && a[1] === a[2] && b[0] === 0 && b[1] !== b[2] && c[0] === 2 && d[0] === 1, JSON.stringify([a, b, c, d])); }
    // ---- attachment effects ----
    const kick = (fit) => { giv(fit); player.pitch = 0.6; adv(1); const p0 = player.pitch, n0 = u.shots; input.mlmb = true; adv(0.5); const k = (player.pitch - p0) / Math.max(1, u.shots - n0); input.mlmb = false; adv(1.2); return k; };   // climb per round
    const k0 = kick({}), k1 = kick({ under: 'vgrip' }), k2 = kick({ muzzle: 'brake' });
    ok('grip and muzzle brake: less recoil in the hands', k1 < k0 * 0.9 && k2 < k0 * 0.9 && k0 > 0.002, `${r2(k0 * 57.3)} deg a round bare, ${r2(k1 * 57.3)} grip, ${r2(k2 * 57.3)} brake`);
    // ---- recoil (RECOIL in js/core/arsenal.js): the gun's own pattern, the same every burst; a tight first round; it comes back down when let go ----
    { const R = A.RECOIL_RULES, burst = () => { giv({}); player.pitch = 0.5; adv(1); const y0 = player.yaw, p0 = player.pitch, n0 = u.shots; input.mlmb = true; adv(1.5); input.mlmb = false; const n = u.shots - n0; adv(0.05);
        const climb = player.pitch - p0, drift = -(player.yaw - y0); adv(1.5); return { n, climb, drift, back: climb - (player.pitch - p0) }; };
      const b1 = burst(), b2 = burst(), side = Math.sign(A.recoilSide(mainId, 4));
      ok('recoil: a burst climbs, drifts to the pattern\'s side, and does it again the same way', b1.n >= 10 && b1.climb > 0.02 && side * b1.drift > 0.005 && Math.abs(b1.drift - b2.drift) < Math.abs(b1.drift) * 0.5 && Math.abs(b1.climb - b2.climb) < b1.climb * 0.2, `${b1.n} rounds: climb ${r2(b1.climb * 57.3)} / ${r2(b2.climb * 57.3)} deg, drift ${r2(b1.drift * 57.3)} / ${r2(b2.drift * 57.3)} deg`);
      const want = Math.min(R.recoverMax, u.w.st.recover) - R.during;
      ok('recoil: let go, and the gun\'s recovery share comes back down', b1.back > b1.climb * want * 0.6, `${r2(b1.back * 57.3)} of ${r2(b1.climb * 57.3)} deg back`);
      input.mrmb = true; adv(u.w.st.aim + 0.4); fire(1 / 60); const sp1 = u.spreadNow, f1 = u.bloomShot; adv(0.5); fire(0.9); const spN = u.spreadNow; input.mrmb = false; adv(0.4);
      ok('recoil: the first aimed round is the tightest; the scatter opens over a burst', Math.abs(f1 - R.firstShot) < 1e-6 && spN > sp1 * 1.5, `${r2(sp1 * 1000)} -> ${r2(spN * 1000)} mrad`); }
    giv({ under: 'laser' }); fire(0.2); const lasSp = u.spreadNow; ok('laser: tighter hip fire in play', lasSp < hipSp * 0.75, `${r2(hipSp * 1000)} -> ${r2(lasSp * 1000)} mrad`);
    ok('laser: computer-controlled marines spot you from further', u.seenK > 1, u.seenK);
    // the flashlight: a key and a touch button, one real light, dazzle
    giv({ under: 'light' });
    input.act('light', true); adv(0.05); input.act('light', false); adv(0.2); draw(0.1); const on1 = u.lightOn, torch = fp.torch, lit = !!torch && torch.visible; const lights = []; S.gfx.scene.traverse((o) => { if (o.isSpotLight) lights.push(o.name); });
    input.act('light', true); adv(0.05); input.act('light', false); adv(0.2); draw(0.1);
    ok('F switches the flashlight: one spot light, hidden when off', on1 && lit && !u.lightOn && !torch.visible && lights.length === 1, lights.join(','));
    giv({}); input.act('light', true); adv(0.05); input.act('light', false); adv(0.1); draw(0.1); ok('no flashlight fitted: nothing to switch on', !u.lightOn && !(fp.torch && fp.torch.visible));
    // ---- computer-controlled marines: what they notice, the guns they carry, the kills ----
    const ship = u.on, place = (m, dz, dx = 0) => { const l = u.local.clone(); l.x += dx; l.z += dz; m.placeOn(ship, l); m.vy = 0; adv(0.05); };
    const spawn = (n, dz, dx = 0, lo = null) => { const m = battle.spawnMarine(n, 'deck'); made.push(m); place(m, dz, dx); if (lo) m.setLoadout(lo); m.setShield(''); m.ai.think = 0; return m; };   // (no shield: this check is about the guns; shieldcheck.js has the carriers)
    const away = (m) => { m.invuln = 0; if (m.alive) { world.remove(m); m.alive = false; } };
    // where is the deck long enough? try both ways along it
    const far = (d) => { const l = u.local.clone(); l.z += d; return !!S.dev && true && ship.model.decks.some((k) => l.x > k.x0 + 1 && l.x < k.x1 - 1 && l.z > k.z0 + 1 && l.z < k.z1 - 1 && Math.abs(k.y - l.y) < 1); };
    const dir = far(-70) ? -1 : far(70) ? 1 : 0;
    if (!dir) ok('setup: 70 m of deck', false, 'stand on the carrier flight deck');
    else {
      player.yaw = dir < 0 ? ship.yaw : ship.yaw + Math.PI; player.pitch = 0; adv(0.2);
      // noise: an enemy 60 m beyond eyesight hears an open rifle and not a suppressed one
      u.invuln = world.t + 1e6; const dFar = Math.min(A.AWARE.sight + 60, 230);
      // (the listener is put in the sea abeam, further off than a marine can see; it swims, and its crew still thinks)
      const hears = (fit) => {
        clearDeck(); adv(A.AWARE.heard + 0.5); const e = battle.spawnMarine(foe, 'deck'); made.push(e); e.placeAt(u.pos.x + Math.cos(ship.yaw) * dFar, 0, u.pos.z - Math.sin(ship.yaw) * dFar);
        giv(fit); player.pitch = 0.9; e.ai.think = 0; adv(0.1); const before = e.ai.target === u, d = e.pos.distanceTo(u.pos); fire(0.3); e.ai.think = 0; adv(0.3);
        const r = [before, e.ai.target === u, r2(u.noiseR), Math.round(d)]; away(e); return r;
      };
      const loud = hears({}), quiet = hears({ muzzle: 'supp' });
      ok('an open shot is heard beyond eyesight; a suppressed one is not', !loud[0] && loud[1] && !quiet[0] && !quiet[1] && quiet[2] < loud[2] * 0.5 && loud[3] > A.AWARE.sight, `open ${JSON.stringify(loud)}, suppressed ${JSON.stringify(quiet)}`);
      // radar: the open shooter flashes onto enemy radar from far away, the suppressed one does not
      const flash = (fit) => { adv(A.AWARE.radarFlash + 0.5); giv(fit); player.pitch = 0.9; fire(0.2); return [u.flashT > world.t, r2(u.flashR), world.detects({ def: { radar: 0, sig: 1 }, kind: 'ship', pos: u.pos }, u, 1000)]; };
      const f0 = flash({}), f1 = flash({ muzzle: 'supp' }), f2 = flash({ muzzle: 'fhider' });
      ok('radar: an open shot flashes at 1 km, a flash hider halves it, a suppressor shows nothing', f0[0] && f0[2] === 'flash' && !f1[0] && f1[2] !== 'flash' && f2[1] === f0[1] * 0.5, JSON.stringify([f0, f1, f2])); adv(A.AWARE.radarFlash + 0.5);
      // dazzle: a flashlight in the face at short range
      clearDeck(); giv({ under: 'light' }); player.pitch = 0; const e2 = spawn(foe, dir * 8); e2.invuln = world.t + 1e6; player.yaw = Math.atan2(-(e2.pos.x - u.pos.x), -(e2.pos.z - u.pos.z)); adv(0.3); /* (the ship has turned since the yaw was set: face them again) */ const d0 = e2.dazzT > world.t; u.w.lightOn = true; adv(0.5); const d1 = e2.dazzT > world.t, sp1 = e2.spread(); u.w.lightOn = false; adv(A.LIGHT.dazzleSecs + 0.5); const sp2 = e2.spread();
      ok('the flashlight dazzles a computer-controlled marine it shines on up close', !d0 && d1 && sp1 > sp2 * 2 && !(e2.dazzT > world.t), `scatter ${r2(sp1 * 1000)} mrad dazzled, ${r2(sp2 * 1000)} after`); away(e2);
      // a computer-controlled marine fires its rifle, then draws its pistol when the rifle is empty and the enemy is close
      for (const n of A.NATION_KEYS) {
        clearDeck(); const dn = n === nat ? foe : nat, rifle = A.defaultGun(n, 'main').id, pistol = A.defaultGun(n, 'side').id;
        const a = spawn(n, dir * 12, -3), t = spawn(dn, dir * 20, -3); t.invuln = world.t + 1e6; t.ai = null; t.ctl.fire = false; a.invuln = world.t + 1e6; a.ai.think = 0; if (n !== nat) u.invuln = world.t + 1e6;
        // (a few carry a buyable gun, CREW_GUNS: that is right; such a one is handed the rifle here, for this check is about the rifle)
        const carried = a.guns[0].id, fitOk = JSON.stringify(a.guns[0].fit) === JSON.stringify(A.cleanFit(carried, a.guns[0].fit)) && (a.guns[1].id === pistol || (A.CREW_GUNS[a.guns[1].id] > 0 && A.GUN[a.guns[1].id].nation === n && A.GUN[a.guns[1].id].ready && JSON.stringify(a.guns[1].fit) === JSON.stringify(A.cleanFit(a.guns[1].id, a.guns[1].fit))));
        if (carried !== rifle || a.guns[1].id !== pistol) { a.setLoadout({ main: { id: rifle, fit: {} }, side: { id: pistol, fit: {} }, ret: 'red', shield: '', melee: A.MELEE_DEFAULT }); a.setShield(''); a.ai.think = 0; adv(0.1); }
        let s0 = a.shots; for (let i = 0; i < 40 && a.shots - s0 < 5; i++) adv(0.25); const withRifle = a.shots - s0, g1 = a.w.id;
        a.guns[0].mag = 0; a.guns[0].reloadT = 0; a.ai.think = 0; a.ai.burst = 2; let drew = false; s0 = a.shots; let pShots = 0;
        for (let i = 0; i < 60 && pShots < 2; i++) { adv(0.25); if (a.slot === 1) { if (!drew) { drew = true; s0 = a.shots; } pShots = a.shots - s0; } }
        ok(`a computer-controlled ${n} marine fires the ${A.GUN[rifle].name}, then the ${A.GUN[pistol].name}`, withRifle >= 5 && g1 === rifle && drew && pShots >= 2 && a.guns[1].id === pistol, `${withRifle} rifle rounds, ${pShots} pistol rounds`);
        ok(`computer-controlled ${n} marines carry their nation's defaults with attachments that fit`, (carried === rifle || (A.CREW_GUNS[carried] > 0 && A.GUN[carried].nation === n && A.GUN[carried].ready)) && fitOk, carried);
        away(a); away(t);
      }
      // kills: one by a computer-controlled marine, one on a computer-controlled marine by the player (which counts for challenges)
      clearDeck(); const killer = spawn(nat, dir * 10, -4), victim = spawn(foe, dir * 22, -4); killer.invuln = world.t + 1e6; victim.ai = null; victim.ctl.fire = false; victim.invuln = 0;
      for (let i = 0; i < 120 && victim.alive; i++) adv(0.25);
      ok('a kill by a computer-controlled marine', !victim.alive && victim.lastHitBy === killer && !!victim.lastHitDef && victim.lastHitDef.gun === killer.w.id, victim.alive ? 'still alive, hp ' + r2(victim.hp) : `with the ${victim.lastHitDef && victim.lastHitDef.name}`); away(killer);
      clearDeck(); giv({ sight: 'holo_a' }); const v2 = spawn(foe, dir * 20); v2.ai = null; v2.ctl.fire = false; v2.invuln = 0; const kc = loadout.counter(mainId, 'kills'), ac = loadout.counter(mainId, 'ads'), cr0 = econ.credits;
      const onIt = () => { player.yaw = Math.atan2(-(v2.pos.x - u.pos.x), -(v2.pos.z - u.pos.z)); player.pitch = Math.atan2(v2.pos.y + 1.0 - (u.pos.y + 1.68), u.pos.distanceTo(v2.pos)); };
      onIt(); input.mrmb = true; adv(0.6); const hp0 = v2.hp;
      for (let i = 0; i < 80 && v2.alive; i++) { onIt(); input.mlmb = true; adv(0.1); } input.mlmb = false; input.mrmb = false; adv(0.3);   // (held back on target: the muzzle climbs)
      ok('a kill on a computer-controlled marine, aimed, counted for the challenges', !v2.alive && loadout.counter(mainId, 'kills') === kc + 1 && loadout.counter(mainId, 'ads') === ac + 1, v2.alive ? `still alive, hp ${hp0} -> ${r2(v2.hp)}` : `kills ${kc} -> ${loadout.counter(mainId, 'kills')}`);
    }
    // ---- the buyable guns that are built (BUILT), this nation's: owned by Credits or by the challenge, carried, fired, reloaded, aimed
    // through every sight, the stock, every part from its file, in a computer-controlled marine's hands ----
    for (const g of A.gunsFor(nat, 'main').filter((x) => x.price !== 0)) {
      const id = g.id, N = g.name, un = g.unlock, d = loadout.data, bucket = un.challenge.with || id;
      d.own = d.own.filter((x) => x !== id); d.ch[bucket] = {}; save.data.econ.credits = un.credits - 1;
      const poor = loadout.buyGun(id), eq0 = loadout.equipGun(nat, id);
      ok(`${N}: locked until it is bought or earned; too few Credits is refused`, !loadout.ownsGun(id) && !poor.ok && poor.need === 1 && !eq0.ok && loadout.carry(nat).main.id === mainId, JSON.stringify(poor));
      save.data.econ.credits = un.credits + 7; const paid = loadout.buyGun(id), eq1 = loadout.equipGun(nat, id);
      ok(`${N}: bought with Credits and carried as the main gun (this nation only)`, paid.ok && save.data.econ.credits === 7 && loadout.ownsGun(id) && eq1.ok && loadout.carry(nat).main.id === id && loadout.carry(foe).main.id === A.defaultGun(foe, 'main').id && !loadout.equipGun(foe, id).ok, un.credits + ' Credits');
      d.own = d.own.filter((x) => x !== id); const gone = !loadout.ownsGun(id) && loadout.carry(nat).main.id === mainId; let got = [];
      for (let i = 0; i < un.challenge.n; i++) got = got.concat(loadout.kill({ gun: un.challenge.with === 'any' ? mainId : bucket, ads: un.challenge.kind === 'ads', dist: un.challenge.m ? un.challenge.m + 5 : 10 }));
      ok(`${N}: earned by its challenge instead (${un.challenge.text})`, gone && loadout.ownsGun(id) && got.includes(id) && !d.own.includes(id) && loadout.equipGun(nat, id).ok, got.join(' '));
      // in the battle
      const side0 = { id: sideId, fit: {} }, wear = (fit = {}) => { u.setLoadout({ main: { id, fit }, side: side0, ret: 'red' }); adv(0.5); }, fpGun = () => fp.scene.getObjectByName('gun_' + id);
      await GM.guns.preload([id], [...g.slots.sight, ...g.slots.under, ...g.slots.muzzle]);
      clearDeck(); u.invuln = world.t + 1e6; wear(); player.pitch = 0.6; adv(0.2); draw(0.3);
      const q0 = u.guns[0].st; fire(1); const used = q0.mag - u.guns[0].mag; u.reload(); const rT = u.reloadT; adv(q0.reload + 0.2);
      ok(`${N}: carried in battle from its model file, it fires on automatic at its own rate and reloads in its own time`, u.guns[0].id === id && u.w.id === id && GM.gunSource(id) === 'file' && fp.state.gun === id && !!fpGun() && !!fpGun().getObjectByName(id + '_lod0') && used >= Math.floor(q0.rof) - 1 && used <= Math.ceil(q0.rof) + 1 && Math.abs(rT - q0.reload) < 0.2 && u.guns[0].mag === q0.mag, `${used} rounds in 1 s (rate ${q0.rof}), reload ${r2(rT)} s`);
      { const bad = [], seen = [];
        for (const sid of ['', ...g.slots.sight]) {
          wear(sid ? { sight: sid } : {}); input.mrmb = true; adv(u.w.st.aim + 0.5); draw(0.6);
          const gun = fpGun(), ret = fp.scene.getObjectByName('reticle'); let why = '';
          if (!gun || (sid && (!ret || !ret.visible))) why = 'no reticle';
          else {
            gun.updateWorldMatrix(true, false); const axis = new THREE.Vector3(0, 0, -1).transformDirection(gun.matrixWorld), eye = gun.userData.eye.clone().applyMatrix4(gun.matrixWorld);
            if (Math.hypot(axis.x, axis.y) > 0.006) why = 'the sight line is ' + r2(Math.hypot(axis.x, axis.y) * 1000) + ' mrad off the middle';
            else if (eye.length() > 0.004) why = 'the eye is ' + r2(eye.length() * 1000) + ' mm off the sight line';
            else if (player.zoom < 0.95 || gun.userData.fit.sight !== sid) why = 'not aimed';
            else if (!sid) { if (!gun.getObjectByName('irons_lod0')) why = 'no iron sights'; }
            else { ret.updateWorldMatrix(true, false); const c = new THREE.Box3().setFromObject(ret).getCenter(new THREE.Vector3()).project(fp.camera);
              if (ret.material.uniforms.uKind.value !== GM.RETICLE_KIND[sid]) why = 'not its own reticle';
              else if (Math.hypot(c.x, c.y) > 0.03) why = 'the window is off the middle of the screen';
              else if (!gun.getObjectByName('att_' + sid) || gun.getObjectByName('irons_lod0')) why = 'not built from its file, or the iron sights are still on'; }
          }
          seen.push(sid || 'irons'); if (why) bad.push((sid || 'iron sights') + ': ' + why); input.mrmb = false; adv(0.4);
        }
        ok(`${N}: its iron sights and every sight it takes come onto the middle of the screen, each sight from its file with its own reticle (ten variants)`, seen.length === 11 && !bad.length, bad.join('; ') || seen.join(' ')); }
      // the stock: drawn out or pushed in, on the model and in the numbers
      { wear({}); draw(0.3); const sm0 = fpGun() && fpGun().getObjectByName('stock_lod0'), z0 = sm0 ? sm0.position.z : NaN, aim0 = u.w.st.aim, rec0 = u.w.st.recoil;
        wear({ stock: 'collapsed' }); draw(0.3); const sm1 = fpGun() && fpGun().getObjectByName('stock_lod0'), z1 = sm1 ? sm1.position.z : NaN, len = (f, lod) => { const m = GM.buildGun(id, f, { lod }); m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m); return b.max.z - b.min.z; };
        const l0 = len({}, 0), l1 = len({ stock: 'collapsed' }, 0), f0 = len({}, 1), f1 = len({ stock: 'collapsed' }, 1);
        ok(`${N}: the stock pushed in is seen on the model (it moves forward, the gun is shorter, on a figure too) and felt (faster to aim, more recoil)`, z1 - z0 < -0.1 && z1 - z0 > -0.2 && l0 - l1 > 0.1 && f0 - f1 > 0.1 && u.w.st.aim < aim0 && u.w.st.recoil > rec0 && u.w.fit.stock === 'collapsed', `${r2(l0 * 100)} cm -> ${r2(l1 * 100)} cm; aim ${aim0} -> ${r2(u.w.st.aim)} s; recoil ${rec0} -> ${r2(u.w.st.recoil)}`); }
      { const bad = [], mz0 = GM.buildGun(id, {}, { lod: 0 }).userData.muzzle.z;
        for (const slot of ['under', 'muzzle']) for (const a of g.slots[slot]) { const m = GM.buildGun(id, { [slot]: a }, { lod: 0 }), c = m.getObjectByName('att_' + a), st = A.gunStats(id, { [slot]: a });
          if (!c || !c.children.length) bad.push(a + ': not built from its file'); else if (slot === 'muzzle' && !(m.userData.muzzle.z < mz0 - 0.02)) bad.push(a + ': the muzzle has not moved'); else if (slot === 'under' && (a === 'laser' || a === 'light') && !m.userData.emit) bad.push(a + ': nothing to shine from');
          if (JSON.stringify({ ...st, fit: 0 }) === JSON.stringify({ ...q0, fit: 0 })) bad.push(a + ': no stat changes'); }
        ok(`${N}: every under-barrel and barrel part it takes fits from its file and changes its numbers`, !bad.length, bad.join('; ')); }
      // a computer-controlled marine with it; and how many carry it
      // (as with the rifle above, now and then a marine does not open fire: a helicopter takes him aboard, or the deck's own battle gets in the way. Three tries.)
      { const dz = dir || -1; let fired = 0, held = '', tries = 0;
        for (; tries < 3 && fired < 5; tries++) { clearDeck(); const a = spawn(nat, dz * 12, -3, { main: { id, fit: {} }, side: side0, ret: 'red', shield: '', melee: A.MELEE_DEFAULT }), t = spawn(foe, dz * 20, -3); t.invuln = world.t + 1e6; t.ai = null; t.ctl.fire = false; a.invuln = world.t + 1e6; a.ai.think = 0; u.invuln = world.t + 1e6;
          const s0 = a.shots; for (let i = 0; i < 40 && a.shots - s0 < 5; i++) adv(0.25); fired = a.w.id === id && a.guns[0].id === id ? a.shots - s0 : 0; held = a.w.id; away(a); away(t); }
        ok(`a computer-controlled ${nat} marine fires the ${N}`, fired >= 5, `${fired} rounds with the ${held}, try ${tries}`); }
      { let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), share = A.CREW_GUNS[id]; let n = 0, wrong = 0;
        for (let i = 0; i < 4000; i++) { const c = loadout.crew(nat, rnd); if (c.main.id === id) { n++; if (JSON.stringify(c.main.fit) !== JSON.stringify(A.cleanFit(id, c.main.fit)) || A.magnifies(c.main.fit.sight)) wrong++; } else if (A.GUN[c.main.id].price !== 0 && A.GUN[c.main.id].nation !== nat) wrong++; }
        ok(`sensibly few computer-controlled ${nat} marines carry the ${N} (about ${Math.round(share * 100)} in 100), with parts that fit it`, n / 4000 > share * 0.7 && n / 4000 < share * 1.3 && !wrong, `${n} of 4000`); }
      wear(); ok(`the HUD names the ${N}`, (() => { adv(0.3); const t = document.getElementById('hud') ? document.getElementById('hud').innerText : ''; return t.includes(N) && t.includes(A.GUN[sideId].name); })());
      giv();
    }
    // ---- the buyable sidearms that are built (BUILT_SIDE: the machine pistols), this nation's: owned by Credits or by the challenge,
    // carried as the sidearm, fired, reloaded, aimed through every sight, the stock, every part from its file, in a computer-controlled marine's hands ----
    const toSide = () => { if (u.selKey !== 'side') { input.act('weapon2', true); adv(0.05); input.act('weapon2', false); adv(0.6); } }, toMain = () => { if (u.selKey !== 'main') { input.act('weapon1', true); adv(0.05); input.act('weapon1', false); adv(0.6); } };
    for (const g of A.gunsFor(nat, 'side').filter((x) => x.price !== 0)) {
      const id = g.id, N = g.name, un = g.unlock, d = loadout.data, bucket = un.challenge.with || id, muz = g.slots.muzzle || [], mainWas = loadout.carry(nat).main.id;
      d.own = d.own.filter((x) => x !== id); d.ch[bucket] = {}; save.data.econ.credits = un.credits - 1;
      const poor = loadout.buyGun(id), eq0 = loadout.equipGun(nat, id);
      ok(`${N}: locked until it is bought or earned; too few Credits is refused`, !loadout.ownsGun(id) && !poor.ok && poor.need === 1 && !eq0.ok && loadout.carry(nat).side.id === sideId, JSON.stringify(poor));
      save.data.econ.credits = un.credits + 7; const paid = loadout.buyGun(id), eq1 = loadout.equipGun(nat, id);
      ok(`${N}: bought with Credits and carried as the sidearm (this nation only), the main gun as it was`, paid.ok && save.data.econ.credits === 7 && loadout.ownsGun(id) && eq1.ok && loadout.carry(nat).side.id === id && loadout.carry(nat).main.id === mainWas && loadout.carry(foe).side.id === A.defaultGun(foe, 'side').id && !loadout.equipGun(foe, id).ok, un.credits + ' Credits');
      d.own = d.own.filter((x) => x !== id); const gone = !loadout.ownsGun(id) && loadout.carry(nat).side.id === sideId; let got = [];
      for (let i = 0; i < un.challenge.n; i++) got = got.concat(loadout.kill({ gun: bucket, ads: un.challenge.kind === 'ads', dist: 10 }));
      ok(`${N}: earned by its challenge instead (${un.challenge.text})`, gone && loadout.ownsGun(id) && got.includes(id) && !d.own.includes(id) && loadout.equipGun(nat, id).ok, got.join(' '));
      // in the battle
      const main0 = { id: mainId, fit: {} }, wear = (fit = {}) => { u.setLoadout({ main: main0, side: { id, fit }, ret: 'red' }); adv(0.5); toSide(); }, fpGun = () => fp.scene.getObjectByName('gun_' + id);
      for (const sl of ['sight', 'under', 'muzzle']) for (const a of g.slots[sl] || []) GM.buildGun(id, { [sl]: a }, { lod: 0 });   // (asks for each part's file: a pistol-sized one, or the gun's own)
      await GM.guns.preload([id], []);
      clearDeck(); u.invuln = world.t + 1e6; wear(); player.pitch = 0.6; adv(0.2); draw(0.3);
      const q0 = u.guns[1].st; fire(1); const used = q0.mag - u.guns[1].mag; u.reload(); const rT = u.reloadT; adv(q0.reload + 0.2);
      ok(`${N}: carried in battle as the sidearm from its model file, held as a pistol, it fires on automatic at its own rate and reloads in its own time`, u.guns[1].id === id && u.guns[0].id === mainId && u.w.id === id && u.selKey === 'side' && GM.gunSource(id) === 'file' && fp.state.gun === id && !!fpGun() && !!fpGun().getObjectByName(id + '_lod0') && fpGun().userData.pistol === true && used >= Math.floor(q0.rof) - 1 && used <= Math.ceil(q0.rof) + 1 && Math.abs(rT - q0.reload) < 0.2 && u.guns[1].mag === q0.mag, `${used} rounds in 1 s (rate ${q0.rof}), reload ${r2(rT)} s`);
      { const g0 = fpGun(), names = ['cock_lod0', 'bolt_lod0']; ok(`${N}: its cocking knob and its bolt are parts of their own`, !!g0 && names.every((n) => !!g0.getObjectByName(n)) && !!g0.userData.parts.cock && !!g0.userData.parts.bolt, names.join(' ')); }
      { const bad = [], seen = [];
        for (const sid of ['', ...g.slots.sight]) {
          wear(sid ? { sight: sid } : {}); input.mrmb = true; adv(u.w.st.aim + 0.5); draw(0.6);
          const gun = fpGun(), ret = fp.scene.getObjectByName('reticle'); let why = '';
          if (!gun || (sid && (!ret || !ret.visible))) why = 'no reticle';
          else {
            gun.updateWorldMatrix(true, false); const axis = new THREE.Vector3(0, 0, -1).transformDirection(gun.matrixWorld), eye = gun.userData.eye.clone().applyMatrix4(gun.matrixWorld);
            if (Math.hypot(axis.x, axis.y) > 0.006) why = 'the sight line is ' + r2(Math.hypot(axis.x, axis.y) * 1000) + ' mrad off the middle';
            else if (eye.length() > 0.004) why = 'the eye is ' + r2(eye.length() * 1000) + ' mm off the sight line';
            else if (player.zoom < 0.95 || gun.userData.fit.sight !== sid) why = 'not aimed';
            else if (!sid) { if (!gun.getObjectByName('irons_lod0')) why = 'no iron sights'; }
            else { ret.updateWorldMatrix(true, false); const c = new THREE.Box3().setFromObject(ret).getCenter(new THREE.Vector3()).project(fp.camera);
              if (ret.material.uniforms.uKind.value !== GM.RETICLE_KIND[sid]) why = 'not its own reticle';
              else if (Math.hypot(c.x, c.y) > 0.03) why = 'the window is off the middle of the screen';
              else if (!gun.getObjectByName('att_' + sid) || !gun.getObjectByName('att_' + sid).children.length || gun.getObjectByName('irons_lod0')) why = 'not built from its file, or the iron sights are still on'; }
          }
          seen.push(sid || 'irons'); if (why) bad.push((sid || 'iron sights') + ': ' + why); input.mrmb = false; adv(0.4);
        }
        ok(`${N}: its iron sights and every sight it takes come onto the middle of the screen, each sight from its file with its own reticle (${g.slots.sight.length} sights)`, seen.length === 1 + g.slots.sight.length && !bad.length, bad.join('; ') || seen.join(' ')); }
      // the MAC-11's stock: none (the standard) or the wire stock, on the model and in the numbers
      if ((g.slots.stock || []).includes('wirestock')) { wear({}); draw(0.3); const s0 = fpGun() && fpGun().getObjectByName('stock_lod0'), aim0 = u.w.st.aim, rec0 = u.w.st.recoil, len = (f, lod) => { const m = GM.buildGun(id, f, { lod }); m.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(m); return b.max.z - b.min.z; };
        wear({ stock: 'wirestock' }); draw(0.3); const s1 = fpGun() && fpGun().getObjectByName('stock_lod0'), l0 = len({}, 0), l1 = len({ stock: 'wirestock' }, 0), f0 = len({}, 1), f1 = len({ stock: 'wirestock' }, 1);
        ok(`${N}: no stock is the standard; the wire stock fitted is seen on the model (it appears, the gun is longer, on a figure too) and felt (less recoil, slower to aim)`, !s0 && !!s1 && l1 - l0 > 0.1 && f1 - f0 > 0.1 && u.w.st.aim > aim0 && u.w.st.recoil < rec0 && u.w.fit.stock === 'wirestock', `${r2(l0 * 100)} cm -> ${r2(l1 * 100)} cm; aim ${aim0} -> ${r2(u.w.st.aim)} s; recoil ${rec0} -> ${r2(u.w.st.recoil)}`); }
      { const bad = [], mz0 = GM.buildGun(id, {}, { lod: 0 }).userData.muzzle.z, own = GM.GUN_PARTS[id] || {};
        for (const slot of ['under', 'muzzle']) for (const a of g.slots[slot] || []) { const m = GM.buildGun(id, { [slot]: a }, { lod: 0 }), c = m.getObjectByName('att_' + a), st = A.gunStats(id, { [slot]: a });
          if (!c || !c.children.length) bad.push(a + ': not built from its file'); else if (slot === 'muzzle' && !(m.userData.muzzle.z < mz0 - 0.02)) bad.push(a + ': the muzzle has not moved'); else if (slot === 'under' && !m.userData.emit) bad.push(a + ': nothing to shine from');
          else if (own[a] && !c.getObjectByName(own[a] + '_lod0')) bad.push(a + ': not the gun\'s own model');
          if (JSON.stringify({ ...st, fit: 0 }) === JSON.stringify({ ...q0, fit: 0 })) bad.push(a + ': no stat changes'); }
        ok(`${N}: every under-barrel${muz.length ? ' and barrel' : ''} part it takes fits from its file and changes its numbers${muz.length ? (Object.keys(own).length ? '; its suppressor is its own two-stage model' : '') : ' (it takes no barrel part)'}`, !bad.length && (id === 'mac11' ? own.supp === 'mac11_supp' : !muz.length), bad.join('; ')); }
      // a computer-controlled marine with it: the rifle empty and the enemy close, the machine pistol comes out. Three tries (as above).
      { const dz = dir || -1; let fired = 0, held = '', tries = 0;
        for (; tries < 3 && fired < 3; tries++) { clearDeck(); const a = spawn(nat, dz * 12, -3, { main: main0, side: { id, fit: {} }, ret: 'red', shield: '', melee: A.MELEE_DEFAULT }), t = spawn(foe, dz * 20, -3); t.invuln = world.t + 1e6; t.ai = null; t.ctl.fire = false; a.invuln = world.t + 1e6; a.ai.think = 0; u.invuln = world.t + 1e6;
          let s0 = a.shots; for (let i = 0; i < 40 && a.shots - s0 < 3; i++) adv(0.25);
          a.guns[0].mag = 0; a.guns[0].reloadT = 0; a.ai.think = 0; a.ai.burst = 2; let drew = false, n = 0; s0 = a.shots;
          for (let i = 0; i < 60 && n < 3; i++) { adv(0.25); if (a.slot === 1) { if (!drew) { drew = true; s0 = a.shots; } n = a.shots - s0; } }
          fired = a.guns[1].id === id && drew ? n : 0; held = a.w.id; away(a); away(t); }
        ok(`a computer-controlled ${nat} marine draws and fires the ${N}`, fired >= 3, `${fired} rounds with the ${held}, try ${tries}`); }
      { let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), share = A.CREW_GUNS[id]; let n = 0, wrong = 0;
        for (let i = 0; i < 4000; i++) { const c = loadout.crew(nat, rnd); if (c.side.id === id) { n++; if (JSON.stringify(c.side.fit) !== JSON.stringify(A.cleanFit(id, c.side.fit))) wrong++; } else if (c.side.id !== sideId) wrong++; }
        ok(`sensibly few computer-controlled ${nat} marines carry the ${N} in place of the pistol (about ${Math.round(share * 100)} in 100), with parts that fit it`, n / 4000 > share * 0.7 && n / 4000 < share * 1.3 && !wrong, `${n} of 4000`); }
      wear(); ok(`the HUD names the ${N}`, (() => { adv(0.3); const t = document.getElementById('hud') ? document.getElementById('hud').innerText : ''; return t.includes(N) && t.includes(A.GUN[mainId].name); })());
      giv(); toMain();
    }
    // held fire: rounds a second as stated, for every main gun of this nation (the cool-down carries its remainder over a step:
    // js/sim/soldier.js shoot). Timed from one round to another 5 s later, with a magazine that does not run out.
    { const rates = [], bad = [];
      for (const g of A.gunsFor(nat, 'main')) { u.setLoadout({ main: { id: g.id, fit: {} }, side: { id: sideId, fit: {} }, ret: 'red' }); adv(0.6); u.invuln = world.t + 1e6; player.pitch = 0.3; u.guns[0].mag = 900; input.mlmb = true; input.lmbHit = true; adv(0.5); const n0 = u.shots, t0 = u.shotT; adv(5); const n1 = u.shots, t1 = u.shotT; input.mlmb = false; adv(0.2);
        const rate = (n1 - n0) / (t1 - t0); rates.push(`${g.name} ${Math.round(rate * 1000) / 1000} (${g.stats.rof})`); if (!(Math.abs(rate / g.stats.rof - 1) < 0.03)) bad.push(g.id); }
      // the automatic sidearms (the machine pistols) the same way
      for (const g of A.gunsFor(nat, 'side').filter((x) => x.auto)) { u.setLoadout({ main: { id: mainId, fit: {} }, side: { id: g.id, fit: {} }, ret: 'red' }); adv(0.6); toSide(); u.invuln = world.t + 1e6; player.pitch = 0.3; u.guns[1].mag = 900; input.mlmb = true; input.lmbHit = true; adv(0.5); const n0 = u.shots, t0 = u.shotT; adv(5); const n1 = u.shots, t1 = u.shotT; input.mlmb = false; adv(0.2);
        const rate = (n1 - n0) / (t1 - t0); rates.push(`${g.name} ${Math.round(rate * 1000) / 1000} (${g.stats.rof})`); if (!(u.w.id === g.id && Math.abs(rate / g.stats.rof - 1) < 0.03)) bad.push(g.id); }
      giv(); toMain(); ok('held fire lands within 3% of the stated rate of each main gun and each automatic sidearm', rates.length >= 1 + BUILT_SIDE.filter((id) => A.GUN[id].nation === nat).length && !bad.length, rates.join(', ')); }
    // nothing above may leave an error behind
    ok('the HUD lists both guns with their rounds', (() => { adv(0.3); const t = document.getElementById('hud') ? document.getElementById('hud').innerText : ''; return t.includes(A.GUN[mainId].name) && t.includes(A.GUN[sideId].name); })());
  } catch (e) { ok('the check ran to the end', false, e.stack || e.message); }
  finally {
    for (const m of made) if (m.alive) { world.remove(m); m.alive = false; }
    input.mlmb = false; input.mrmb = false;
    // the real save back, exactly as it was, and the marine's own loadout with it
    if (realLs === null) localStorage.removeItem('steelTide.save.v1'); else localStorage.setItem('steelTide.save.v1', realLs);
    save.data = JSON.parse(real); loadout.died();
    if (player.unit && player.unit.kind === 'soldier' && player.unit.alive) { player.unit.setLoadout(loadout.carry(player.unit.nation)); app.advance(0.3); }
    ok('the real save is back as it was', localStorage.getItem('steelTide.save.v1') === realLs && JSON.stringify(save.data) === real);
  }
  return done();
}

// The Armory and the Hangar (js/ui/menus.js): where the marines' things are, and that the Hangar holds vehicles only.
// On a ?devtest page at the title screen (no ?auto), at any size:
//   const m = await import('./tools/tests/guncheck.js'); await m.armory()
// It clicks through the menus and ends back on the title screen. Nothing is bought; the sight picker is tried on a copy of
// the save (a sight is fitted there by mouse and by touch) and the real save is put back.
export async function armory() {
  const out = [], ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const { menus } = await import('../../js/ui/menus.js'), q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)], text = (s) => qa(s).map((b) => b.textContent.trim());
  const click = (s) => { const b = q(s); if (b) b.click(); return !!b; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const S = window.__steelTide, real = JSON.stringify(S.save.data), realLs = localStorage.getItem('steelTide.save.v1'), mode0 = S.input.mode;
  try {
    // a locked page says "Buy for ..." only when the price can be paid ("Need ... more" otherwise, since Beta 0.19.1),
    // so the check holds enough Credits; the save is put back at the end
    S.save.data.econ.credits = Math.max(S.save.data.econ.credits || 0, 50000);
    // and it starts from each nation's default guns (a save carrying the MP5 has no magnifying sights to list)
    { const L = S.save.data.econ.guns && S.save.data.econ.guns.load; if (L) for (const n in L) if (L[n]) { delete L[n].main; delete L[n].side; } }
    menus.show('title');
    const hb = q('[data-go="hangar"]'), ab = q('[data-go="armory"]');
    ok('the title screen has Hangar and Armory side by side', !!hb && !!ab && Math.abs(hb.getBoundingClientRect().top - ab.getBoundingClientRect().top) < 2 && ab.getBoundingClientRect().left >= hb.getBoundingClientRect().right, hb && ab ? `${Math.round(hb.getBoundingClientRect().right)} | ${Math.round(ab.getBoundingClientRect().left)}` : 'missing');
    click('[data-go="armory"]');
    ok('the Armory opens, in its room', menus.showing.screen === 'armory' && !!q('.screen.armory') && menus.showing.room, menus.showing.screen);
    ok('its tabs are Loadout, Gunsmith, Outfits, Skins', text('[data-atab]').join() === 'Loadout,Gunsmith,Outfits,Skins', text('[data-atab]').join());
    click('[data-atab="loadout"]');
    const slots = qa('[data-aslot]').map((b) => b.dataset.aslot);
    ok('the Loadout has six slots: primary, pistol, melee, shield, night vision, parachute', slots.join() === 'main,side,melee,shield,nvg,chute', slots.join());
    const grey = ['nvg', 'chute'].map((k) => q(`[data-aslot="${k}"]`)).filter((b) => b && b.classList.contains('na') && /Not available yet/.test(b.textContent));
    ok('slots that are not built are greyed and say "Not available yet" (the melee slot is built now)', grey.length === 2 && !q('[data-aslot="melee"]').classList.contains('na'), grey.length);
    ok('nothing in the Loadout says "Coming soon"', !/coming soon/i.test(q('.unitlist').textContent + q('#hinfo').textContent));
    for (const [slot, page] of [['main', 'Main gun'], ['side', 'Sidearm']]) {
      click('[data-atab="loadout"]'); click(`[data-aslot="${slot}"]`);
      const name = q('#hinfo h2') ? q('#hinfo h2').textContent : '', bench = menus.showing.unit;
      const went = click('[data-agun]'), on = q('[data-gspage].on');
      ok(`the ${slot} slot shows the gun carried and jumps to its Gunsmith page`, bench === 'gun' && went && !!on && on.textContent === page && q('#hinfo h2').textContent === name, `${name} -> ${on && on.textContent}`);
    }
    ok('the Gunsmith is in the Armory whole: main gun, sidearm, reticle', text('[data-gspage]').join() === 'Main gun,Sidearm,Reticle' && qa('[data-gsatt]').length > 3, text('[data-gspage]').join());
    // ---- the sight picker (js/ui/gunsmith.js sightCards): two lists of cards, on a copy of the save ----
    { const { loadout } = await import('../../js/core/loadout.js'), nat = q('[data-hnation].on').dataset.hnation, gun = A.defaultGun(nat, 'main').id, side = A.defaultGun(nat, 'side').id;
      S.input.mode = 'mouse'; click('[data-gspage="main"]');
      const cards = () => qa('.sgcard[data-gsatt]:not(.iron)'), ids = () => cards().map((c) => c.dataset.gsatt).join(), heads = () => text('.sghead').join('|').toUpperCase();
      ok('the rifle\'s sight slot lists NON-MAGNIFYING (ten cards) and MAGNIFYING (five)', heads() === 'NON-MAGNIFYING|MAGNIFYING' && ids() === 'reddot_a,reddot_b,reddot_c,holo_a,holo_b,holo_c,holo_d,reflex_a,reflex_b,reflex_c,acog,compact2,compact25,scope3,prism4' && !!q('.sgcard.iron'), heads() + ' ' + ids());
      const whole = cards().filter((c) => c.querySelector('b').textContent.trim() === A.ATT[c.dataset.gsatt].name && c.querySelector('svg.sgi > path') && c.querySelector('svg.sgi g g') && c.querySelector('svg.sgi g g').children.length > 0 && c.querySelector('.sgsel') && c.querySelector('.st').textContent.trim());
      ok('each card has the sight\'s name, its icon with its reticle, a selection circle and its lock state or price', whole.length === 15, whole.length + ' of 15');
      const layout = () => { const list = q('.unitlist'), L = list.getBoundingClientRect(), R = qa('.sgcard').map((c) => c.getBoundingClientRect()); let over = 0, out = 0, inner = 0;
        for (let i = 0; i < R.length; i++) { if (R[i].left < L.left - 1 || R[i].right > L.right + 1) out++; for (let j = i + 1; j < R.length; j++) if (R[i].left < R[j].right - 1 && R[j].left < R[i].right - 1 && R[i].top < R[j].bottom - 1 && R[j].top < R[i].bottom - 1) over++; }
        // inside a card: the name, the lock line and the circle stay clear of the icon, and everything stays inside the card
        for (const c of qa('.sgcard')) { const b = c.getBoundingClientRect(), ic = c.querySelector('.sgi').getBoundingClientRect(); for (const n of [c.querySelector('b'), c.querySelector('.st'), c.querySelector('.sgsel')]) { const r = n.getBoundingClientRect(); if (r.width && (r.right > ic.left + 1 || r.left < b.left - 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1)) inner++; } if (ic.right > b.right + 1 || ic.top < b.top - 1 || ic.bottom > b.bottom + 1 || ic.width < 30) inner++; }
        // the list scrolls when it has to: scrolled to its end, the last card is in view
        const y0 = list.scrollTop; list.scrollTop = list.scrollHeight; const last = qa('.hitem').pop().getBoundingClientRect(), reach = last.bottom <= L.bottom + 1 && last.top >= L.top - 1; list.scrollTop = y0;
        return { over, out, inner, cols: new Set(R.slice(1).map((r) => Math.round(r.left))).size, scrolls: reach && /auto|scroll/.test(getComputedStyle(list).overflowY), long: list.scrollHeight > list.clientHeight + 10, w: Math.round(L.width) }; };
      const lay = layout();
      ok('the cards do not overlap, nothing in a card overlaps, they stay inside the list, and the list scrolls', lay.over === 0 && lay.out === 0 && lay.inner === 0 && lay.scrolls, JSON.stringify(lay));
      { const g = q('.sggrid:not(:first-of-type)') || qa('.sggrid')[1], em = parseFloat(getComputedStyle(g).fontSize), fit2 = g.clientWidth >= em * (8.8 * 2 + 0.4) - 0.5;
        ok('two columns of cards where two fit, one where they do not', lay.cols === (fit2 ? 2 : 1), lay.cols + ' column(s) in a list ' + lay.w + ' px wide' + (lay.long ? ', which scrolls' : '')); }
      // the mouse over a card: the bench shows that sight; off it, the fitted one is back. Nothing is selected by it.
      const fit0 = loadout.fit(nat, gun).sight, over = (c, type, rel) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', relatedTarget: rel || null }));
      over(q('.sgcard[data-gsatt="holo_d"]'), 'pointerover'); const h1 = menus.showing.gun && menus.showing.gun.fit.sight; over(q('.sgcard[data-gsatt="scope3"]'), 'pointerover'); const h2 = menus.showing.gun.fit.sight; over(q('.sgcard[data-gsatt="scope3"]'), 'pointerout'); const h3 = menus.showing.gun.fit.sight;
      ok('the mouse over a card shows that sight on the bench\'s gun; off the cards the fitted sight is back', h1 === 'holo_d' && h2 === 'scope3' && h3 === fit0 && loadout.fit(nat, gun).sight === fit0 && !q('.sgcard.on'), [h1, h2, h3].join(' '));
      // selecting: a locked card is tried on and shows its price (nothing is bought); an owned one is fitted at once
      const d = loadout.data; d.att = d.att.filter((k) => !k.startsWith(gun + ':') && !k.startsWith(side + ':')); d.ch[gun] = {}; d.ch[side] = {}; d.ch.any = {}; loadout.fitAtt(nat, gun, 'sight', ''); loadout.fitAtt(nat, side, 'sight', ''); click('[data-gspage="main"]');
      click('.sgcard[data-gsatt="holo_b"]'); const lockTxt = q('.sgcard[data-gsatt="holo_b"] .st').textContent, info1 = q('#hinfo').textContent;
      ok('a locked cosmetic variant: tried on the bench, its card and the details show 999 and that its type comes first', menus.showing.gun.fit.sight === 'holo_b' && loadout.fit(nat, gun).sight === '' && /999/.test(lockTxt) && /Needs Holographic/.test(lockTxt) && /Holographic B/.test(info1) && /Holographic(?! B)/.test(info1) && !!q('#hinfo [data-gsgo]') && q('.sgcard[data-gsatt="holo_b"]').classList.contains('locked'), lockTxt);
      click('#hinfo [data-gsgo]'); ok('"See Holo A first" goes to the card that unlocks the type', q('.sgcard.on').dataset.gsatt === 'holo_a' && /1,500/.test(q('.sgcard[data-gsatt="holo_a"] .st').textContent) && /Buy for/.test(q('#hinfo').textContent), q('.sgcard.on').dataset.gsatt);
      d.att.push(gun + ':holo', gun + ':holo_b'); click('[data-gspage="main"]');
      click('.sgcard[data-gsatt="holo_b"]'); const f1 = loadout.fit(nat, gun).sight, c1 = q('.sgcard[data-gsatt="holo_b"]');
      ok('with the mouse, selecting an owned card fits it: its circle is filled and the bench wears it', f1 === 'holo_b' && c1.classList.contains('fit') && c1.getAttribute('aria-pressed') === 'true' && /FITTED/.test(c1.textContent) && menus.showing.gun.fit.sight === 'holo_b' && qa('.sgcard.fit').length === 1, f1);
      click('.sgcard.iron'); ok('selecting "Iron sights" takes the sight off', loadout.fit(nat, gun).sight === '' && q('.sgcard.iron').classList.contains('fit'));
      // by touch: the first tap shows it on the bench, a second tap on the same card fits it
      S.input.mode = 'touch'; click('[data-gspage="main"]'); click('.sgcard[data-gsatt="holo_a"]'); const t1 = loadout.fit(nat, gun).sight, b1 = menus.showing.gun.fit.sight; click('.sgcard[data-gsatt="holo_a"]'); const t2 = loadout.fit(nat, gun).sight;
      ok('by touch: one tap shows the sight on the bench, a second tap on the same card fits it', t1 === '' && b1 === 'holo_a' && t2 === 'holo_a', [t1, b1, t2].join(' '));
      S.input.mode = 'mouse'; click('[data-gspage="side"]');
      ok('the pistol\'s sight slot lists Red Dot B, Reflex A and Reflex C only, with no MAGNIFYING list', heads() === 'NON-MAGNIFYING' && ids() === 'reddot_b,reflex_a,reflex_c', heads() + ' ' + ids());
      const pl = layout(); ok('the pistol\'s cards do not overlap either', pl.over === 0 && pl.out === 0 && pl.inner === 0, JSON.stringify(pl));
      ok('on a pistol Red Dot B is the type\'s own card (1,000), and Reflex C waits for the Reflex type', /1,000/.test(q('.sgcard[data-gsatt="reddot_b"] .st').textContent) && !/Needs/.test(q('.sgcard[data-gsatt="reddot_b"] .st').textContent) && /Needs Reflex/.test(q('.sgcard[data-gsatt="reflex_c"] .st').textContent));
      // ---- the buyable guns that are built: listed under the default gun, locked with the price; the page shows price and challenge;
      // the slots; the stock tried on moves the bars and the bench's gun ----
      { d.own = d.own.filter((x) => !A.GUN[x] || A.GUN[x].price === 0); for (const g of A.gunsFor(nat, 'main')) if (g.unlock) d.ch[g.unlock.challenge.with || g.id] = {}; click('[data-gspage="main"]');
        const buy = A.gunsFor(nat, 'main').filter((g) => g.price !== 0), listed = qa('[data-gsgun]').map((b) => b.dataset.gsgun), bad = [];
        for (const g of buy) {
          const b = q(`[data-gsgun="${g.id}"]`); if (!b || !b.querySelector('.lock') || !b.textContent.includes(g.unlock.credits.toLocaleString('en-US'))) { bad.push(g.id + ': not listed with a lock and its price'); continue; }
          b.click(); const info = q('#hinfo').textContent, bench = menus.showing.gun;
          if (!(q('#hinfo h2').textContent === g.name && info.includes(g.unlock.challenge.text) && /Buy for/.test(info) && qa('#hinfo .gsbar').length === A.BARS.length)) bad.push(g.id + ': its page lacks the price, the challenge or the bars');
          if (!bench || bench.id !== g.id) bad.push(g.id + ': not on the bench');
          const slots = [...new Set(qa('[data-gsslot]').map((x) => x.dataset.gsslot))].join(); if (slots !== A.SLOT_ORDER.filter((k) => g.slots[k]).join()) bad.push(g.id + ': slots ' + slots);
          if (ids() !== g.slots.sight.join() || qa('[data-gsslot="under"]').length !== 1 + g.slots.under.length || qa('[data-gsslot="muzzle"]').length !== 1 + g.slots.muzzle.length) bad.push(g.id + ': its parts are not all listed');
          if (g.slots.stock) { click('[data-gsslot="stock"][data-gsatt="collapsed"]'); const up = qa('#hinfo .gsbar em.up').length, down = qa('#hinfo .gsbar em.down').length, f = menus.showing.gun && menus.showing.gun.fit.stock;
            if (!(up >= 1 && down >= 1 && f === 'collapsed' && /Stock Collapsed/.test(q('#hinfo').textContent))) bad.push(g.id + ': the stock tried on changes no bar, or not the bench: ' + [up, down, f].join(' '));
            click('[data-gsslot="stock"][data-gsatt=""]'); if (!/Stock extended/.test(q('[data-gsslot="stock"][data-gsatt=""]').textContent) || menus.showing.gun.fit.stock !== '') bad.push(g.id + ': the stock drawn out is not the standard'); }
        }
        ok('the Gunsmith lists the nation\'s buyable guns that are built: locked with the price, the page shows price and challenge, every slot is there, the stock tried on moves the bars and the bench\'s gun', listed[0] === gun && listed.length === 1 + buy.length && !bad.length, bad.join('; ') || listed.join(' ')); }
      // ---- the machine pistol on the sidearm page: listed under the pistol, locked with its price; its own slots; the wire stock tried on ----
      { for (const g of A.gunsFor(nat, 'side')) if (g.unlock) d.ch[g.unlock.challenge.with || g.id] = {}; click('[data-gspage="side"]');
        const buy = A.gunsFor(nat, 'side').filter((g) => g.price !== 0), listed = qa('[data-gsgun]').map((b) => b.dataset.gsgun), bad = [];
        for (const g of buy) {
          const b = q(`[data-gsgun="${g.id}"]`); if (!b || !b.querySelector('.lock') || !b.textContent.includes(g.unlock.credits.toLocaleString('en-US'))) { bad.push(g.id + ': not listed with a lock and its price'); continue; }
          b.click(); const info = q('#hinfo').textContent, bench = menus.showing.gun;
          if (!(q('#hinfo h2').textContent === g.name && info.includes(g.unlock.challenge.text) && /Buy for/.test(info) && qa('#hinfo .gsbar').length === A.BARS.length)) bad.push(g.id + ': its page lacks the price, the challenge or the bars');
          if (!bench || bench.id !== g.id) bad.push(g.id + ': not on the bench');
          const slots = [...new Set(qa('[data-gsslot]').map((x) => x.dataset.gsslot))].join(); if (slots !== A.SLOT_ORDER.filter((k) => g.slots[k]).join()) bad.push(g.id + ': slots ' + slots);
          if (ids() !== g.slots.sight.join() || qa('[data-gsslot="under"]').length !== 1 + g.slots.under.length || qa('[data-gsslot="muzzle"]').length !== (g.slots.muzzle ? 1 + g.slots.muzzle.length : 0)) bad.push(g.id + ': its parts are not all listed');
          if (g.slots.stock) { click('[data-gsslot="stock"][data-gsatt="wirestock"]'); for (let i = 0; i < 60 && !(menus.showing.gun && menus.showing.gun.stock); i++) await wait(60);   // (in a battle the gun files load only once the bench is first opened: the bench is rebuilt with the stock when its file arrives)
            const up = qa('#hinfo .gsbar em.up').length, down = qa('#hinfo .gsbar em.down').length, f = menus.showing.gun && menus.showing.gun.fit.stock, shown = !!(menus.showing.gun && menus.showing.gun.stock);
            if (!(up >= 1 && down >= 1 && f === 'wirestock' && shown && /Wire Stock/.test(q('#hinfo').textContent))) bad.push(g.id + ': the wire stock tried on changes no bar, or not the bench: ' + [up, down, f, shown].join(' '));
            click('[data-gsslot="stock"][data-gsatt=""]'); await wait(60); if (!/No stock/.test(q('[data-gsslot="stock"][data-gsatt=""]').textContent) || menus.showing.gun.fit.stock !== '' || menus.showing.gun.stock) bad.push(g.id + ': no stock is not the standard'); }
        }
        ok('the Gunsmith lists the nation\'s machine pistol on the sidearm page: locked with the price, the page shows price and challenge, its own slots are there, the wire stock tried on moves the bars and appears on the bench\'s gun', listed[0] === side && listed.length === 1 + buy.length && buy.length === BUILT_SIDE.filter((id) => A.GUN[id].nation === nat).length && !bad.length, bad.join('; ') || listed.join(' ')); }
      localStorage.setItem('steelTide.save.v1', realLs === null ? '{}' : realLs); if (realLs === null) localStorage.removeItem('steelTide.save.v1'); S.save.data = JSON.parse(real); click('[data-gspage="main"]');
    }
    click('[data-gspage="main"]'); const las = q('[data-gsatt="laser"]');
    if (las) { las.click(); await wait(50); ok('a laser tried on the bench shows no beam', menus.showing.beam === false, String(menus.showing.beam)); click('[data-gsslot="under"][data-gsatt=""]'); }
    click('[data-gspage="ret"]'); ok('the reticle colours, Candy Cane and Prismatic are there', qa('[data-gsret]').length === A.RETICLES.length && !!q('[data-gsret="prismatic"]') && !!q('[data-gsret="candycane"]'), qa('[data-gsret]').length);
    { // the Reticle page: Candy Cane is shown and cannot be bought; Prismatic stays "Coming soon"; the picture is the chosen sight's own reticle over sky and sea
      click('[data-gsret="candycane"]'); const cc = q('#hinfo').textContent, ccb = [...q('#hinfo').querySelectorAll('.hact button')];
      ok('Candy Cane: "EXCLUSIVE" in the list, "Not for sale" in the details, nothing to press', /EXCLUSIVE/.test(q('[data-gsret="candycane"]').textContent) && /Not for sale/.test(cc) && /Holiday Advent Calendar, day 10/.test(cc) && ccb.length === 1 && ccb[0].disabled && !q('#hinfo [data-gsact]'), ccb.map((b) => b.textContent).join());
      click('[data-gsret="prismatic"]'); ok('Prismatic still says "Coming soon" and cannot be bought', /Coming soon/.test(q('#hinfo .hact').textContent) && !q('#hinfo [data-gsact]') && /COMING SOON/.test(q('[data-gsret="prismatic"]').textContent));
      const look = () => { menus.renderShowroom(0.016); const cv = q('#gsret'), n = cv.width, d = cv.getContext('2d').getImageData(0, 0, n, n).data; let sky = 0, sea = 0, warm = 0, cool = 0, black = 0, sum = 0;
        for (let i = 0; i < d.length; i += 4) { const r = d[i], g = d[i + 1], b = d[i + 2], y = Math.floor(i / 4 / n); sum = (sum + r * 3 + g * 5 + b * 7 + (i % 9973)) % 1000003;
          if (y < n * 0.42 && b > 150 && b > r + 15) sky++; if (y > n * 0.6 && b > r + 25 && b < 190 && r < 110) sea++; if (r > 215 && g < 185 && b < 90) warm++; if (b > 200 && r < 120) cool++; if (r < 30 && g < 32 && b < 34) black++; }
        return { sky, sea, warm, cool, black, sum, n }; };
      click('[data-gsret="sunset"]'); const rs = qa('[data-gsrsight]').map((b) => b.dataset.gsrsight);
      ok('the picture can be seen through every sight the nation\'s guns take (fifteen)', rs.length === 15 && rs.includes('scope3') && rs.includes('reddot_a') && qa('[data-gsrsight].on').length === 1, rs.join());
      click('[data-gsrsight="holo_a"]'); const a = look(); click('[data-gsrsight="scope3"]'); const b = look(); click('[data-gsret="ocean"]'); const c = look(); click('[data-gsret="none"]'); const e = look();
      ok('the picture shows sky and sea through the sight\'s housing, with the reticle in the colour (Sunset is red to orange)', a.n >= 256 && a.sky > a.n * a.n * 0.02 && a.sea > a.n * a.n * 0.03 && a.black > a.n * a.n * 0.1 && a.warm > 300, JSON.stringify(a));
      ok('another sight, another picture: the 3x shows its own reticle through a dark eyepiece ring', b.sum !== a.sum && b.black > b.n * b.n * 0.15 && b.warm > 150 && q('[data-gsrsight="scope3"]').classList.contains('on') && /3x Telescopic/.test(q('#hinfo .gsrsn').textContent), JSON.stringify(b));
      ok('another colour, another picture: Ocean is teal to blue, and No Reticle lights nothing', c.cool > 150 && c.warm < 40 && e.warm < 40 && e.cool < c.cool * 0.5 && e.sum !== c.sum, JSON.stringify([c, e]));
      click('[data-gsrsight="holo_a"]'); click('[data-gsret="red"]'); }
    click('[data-gspage="main"]');
    // the shield slot: none, the Heavy, the Tactical; each on show with its price and its trade-offs (nothing is bought here)
    click('[data-atab="loadout"]'); click('[data-aslot="shield"]'); const sl = qa('[data-ashield]').map((b) => b.dataset.ashield);
    ok('the shield slot offers none, the Heavy and the Tactical', sl.join() === ',heavy,tactical', sl.join());
    click('[data-ashield="heavy"]'); const t1 = q('#hinfo').textContent, s1 = menus.showing.unit; click('[data-ashield="tactical"]'); const t2 = q('#hinfo').textContent, s2 = menus.showing.unit; click('[data-ashield=""]');
    ok('each shield is on show with its price, its numbers and its trade-offs', s1 === 'shield' && s2 === 'shield' && /8,999/.test(t1) && /No firing/.test(t1) && /3\.5 s/.test(t1) && /5,999/.test(t2) && /Pistol only/.test(t2), `${s1}, ${s2}`);
    ok('choosing no shield shows the marine again', menus.showing.unit === 'marine' && /No shield/.test(q('#hinfo h2').textContent));
    click('[data-atab="outfits"]');
    ok('Outfits has helmets, uniforms and accessories', text('[data-akind]').join() === 'Helmets,Uniforms,Accessories', text('[data-akind]').join());
    const counts = ['helmet', 'uniform', 'accessory'].map((k) => { click(`[data-akind="${k}"]`); return qa('[data-item]').length; });
    ok('each outfit list has items and shows the marine', counts.every((n) => n > 0) && menus.showing.unit === 'marine', counts.join());
    click('[data-akind="helmet"]'); click('[data-atab="loadout"]'); click('[data-aslot="main"]');
    click('[data-back]'); click('[data-go="hangar"]');
    ok('the Hangar opens, without the room', menus.showing.screen === 'hangar' && !menus.showing.room);
    ok('the Hangar\'s tabs are Paint, Emblems, Names', text('[data-htab]').join() === 'Paint,Emblems,Names', text('[data-htab]').join());
    const kinds = []; for (const b of qa('[data-htab]').map((x) => x.dataset.htab)) { click(`[data-htab="${b}"]`); kinds.push(menus.showing.unit); }
    ok('the Hangar shows vehicles only (no marine, no gun, no Gunsmith)', !kinds.includes('marine') && !kinds.includes('gun') && !q('[data-gspage]') && !q('[data-atab]'), kinds.join());
    click('[data-htab="paint"]');
    ok('the Hangar points to the Armory', !!q('.unitlist [data-go="armory"]'));
  } catch (e) { ok('the check ran to the end', false, e.stack || e.message); }
  finally { S.input.mode = mode0; if (realLs === null) localStorage.removeItem('steelTide.save.v1'); else localStorage.setItem('steelTide.save.v1', realLs); S.save.data = JSON.parse(real); menus.show('title'); ok('the real save is back as it was', localStorage.getItem('steelTide.save.v1') === realLs && JSON.stringify(S.save.data) === real); }
  const fail = out.filter((r) => r[1] !== 'pass');
  return { pass: out.length - fail.length, fail: fail.map((r) => [r[0], r[2]]), all: out };
}

// The reticle shader, by its pixels (any ?devtest page). Each sight's reticle is drawn in each colour by the game's renderer
// with the material the sight uses in battle, alone over flat mid grey (js/ui/retpreview.js readReticle), and read back.
//   const m = await import('./tools/tests/guncheck.js'); await m.reticles()
const MAGS = ['acog', 'compact2', 'compact25', 'scope3', 'prism4'];   // the magnifying sights the built guns take
const LIT_MIN = 24, LIT_MAX = 0.05;   // lit pixels of a reticle's 200 x 200 close-up: at least a small dot's, at most 5% of it
export async function reticles() {
  const out = [], ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const S = window.__steelTide, P = await import('../../js/ui/retpreview.js'), GM = await import('../../js/units/v2/guns.js'), ren = S.gfx.renderer, N = 200, clock0 = GM.reticleClock.value;
  const sights = A.ATTACHMENTS.filter((x) => x.slot === 'sight' && A.GUNS.some((g) => g.ready && g.slots.sight.includes(x.id))).map((x) => x.id), hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), mean = (px) => { const m = [0, 0, 0]; for (const q of px) { m[0] += q[2]; m[1] += q[3]; m[2] += q[4]; } return m.map((v) => v / Math.max(1, px.length)); };
  // the pixels of one picture: lit = clearly coloured or clearly brighter than the grey; dark = clearly darker, near the middle
  const scan = (sight, ret) => {
    const { n, data } = P.readReticle(ren, sight, ret, N), lit = [], core = []; let dark = 0, white = 0, red = 0; const hues = new Set();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, r = data[i], g = data[i + 1], b = data[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx - mn > 70 || mn > 190) { lit.push([x, y, r, g, b]); if (mx - mn > 120 || mn > 215) core.push([x, y, r, g, b]); if (mn > 205) white++; else if (r > 190 && g < 110 && b < 110) red++;
        if (mx - mn > 120) { const h = mx === r ? ((g - b) / (mx - mn) + 6) % 6 : mx === g ? (b - r) / (mx - mn) + 2 : (r - g) / (mx - mn) + 4; hues.add(Math.floor(h * 2) % 12); } }
      else if (mx < 90 && Math.hypot(x - n / 2, y - n / 2) < n * 0.27) dark++;   // (a fine etched line is hardly a pixel wide here: it darkens the grey, it does not blacken it)
    }
    const cx = lit.reduce((s2, q) => s2 + q[0], 0) / Math.max(1, lit.length), cy = lit.reduce((s2, q) => s2 + q[1], 0) / Math.max(1, lit.length);
    return { n, lit, core, dark, white, red, hues: hues.size, cx: cx / n - 0.5, cy: cy / n - 0.5,
      top: mean(core.filter((q) => q[1] > cy + 1)), bot: mean(core.filter((q) => q[1] < cy - 1)), left: mean(core.filter((q) => q[0] < cx - 1)), right: mean(core.filter((q) => q[0] > cx + 1)), all: mean(core) };   // (row 0 is the bottom row)
  };
  try {
    ok('fifteen sights, fifteen reticle shapes', sights.length === 15 && new Set(sights.map((id) => GM.RETICLE_KIND[id])).size === 15, sights.join(' '));
    const red = Object.fromEntries(sights.map((id) => [id, scan(id, 'red')]));
    // (item 8: reticles are thin and small, a dot a few pixels, never a filled shape. The picture closes in on each one, so a
    // filled disc or a thick ring would light a big share of it)
    const thin = sights.filter((id) => red[id].lit.length < LIT_MIN), fat = sights.filter((id) => red[id].lit.length > N * N * LIT_MAX);
    ok('every shape lights something that reads (a dot at least a few pixels)', !thin.length, sights.map((id) => id + ' ' + red[id].lit.length).join(', '));
    ok('every shape is thin lines and small dots, never a filled shape (lit share of the close-up under ' + LIT_MAX * 100 + '%)', !fat.length, fat.map((id) => id + ' ' + red[id].lit.length).join(', '));
    const off = sights.filter((id) => Math.abs(red[id].cx) > 0.02 || (['dot', 'finedot', 'circledot', 'dashline', 'ringcross', 'reflexdot', 'scope', 'compact', 'compactbdc'].includes(A.ATT[id].reticle) && Math.abs(red[id].cy) > 0.02));
    ok('every reticle is drawn about the point of aim (the middle of the picture)', !off.length, off.map((id) => id + ' ' + red[id].cx.toFixed(3) + ',' + red[id].cy.toFixed(3)).join(' '));
    // every colour entry with every shape
    const bad = [], wrong = [], flat = [], cane = [], pris = [];
    for (const r of A.RETICLES) for (const id of sights) {
      const v = r.id === 'red' ? red[id] : scan(id, r.id);
      if (r.none) { if (v.lit.length) bad.push(id + '+none lights ' + v.lit.length); continue; }
      if (v.lit.length < LIT_MIN || v.lit.length > N * N * LIT_MAX) { bad.push(id + '+' + r.id + ' ' + v.lit.length); continue; }
      if (r.prismatic) { if (v.hues < 2) pris.push(id + ' ' + v.hues); continue; }
      const c0 = hex(r.colors[0]), c1 = hex(r.colors[1] || r.colors[0]);
      if (r.colors.length === 1) { if (dist(v.all, c0) > 70) wrong.push(id + '+' + r.id + ' ' + v.all.map(Math.round)); }
      else if (r.bands) { if (v.red < v.lit.length * 0.06 || v.white < v.lit.length * 0.06) cane.push(id + ' red ' + v.red + ' white ' + v.white + ' of ' + v.lit.length); }
      else { const first = A.ATT[id].reticle === 'dashline' ? v.left : v.top, second = A.ATT[id].reticle === 'dashline' ? v.right : v.bot;   // (the dashed line's gradient runs along it)
        if (!(dist(first, c0) + 10 < dist(second, c0) && dist(second, c1) + 10 < dist(first, c1))) flat.push(id + '+' + r.id + ' ' + first.map(Math.round) + ' / ' + second.map(Math.round)); }
    }
    ok(`every colour entry draws on every reticle shape, thin and small (${A.RETICLES.length} colours x ${sights.length} shapes; No Reticle lights nothing; Prismatic never a filled disc)`, !bad.length, bad.join('; '));
    ok('a solid colour: the lit parts are that colour, on every shape', !wrong.length, wrong.join('; '));
    ok('a gradient runs ACROSS the lit parts: the first colour at the top, the second at the bottom, on every shape (Sunset, Ocean, Cupcakes)', !flat.length, flat.join('; '));
    ok('Candy Cane shows red and white at once on every shape', !cane.length, cane.join('; '));
    ok('Prismatic shows more than one colour of the rainbow at once on every shape', !pris.length, pris.join('; '));
    // Prismatic drifts slowly and smoothly: a sixtieth of a second barely changes the picture, half a cycle changes it a lot
    { const diff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i += 4) d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return d; }, shot = (t) => { GM.reticleClock.value = t; return P.readReticle(ren, 'holo_a', 'prismatic', N).data; };
      const a = shot(10), b = shot(10 + 1 / 60), c = shot(10 + A.RET.prismatic.cycle / 2), n1 = red.holo_a.lit.length * 3, step = diff(a, b) / n1, half = diff(a, c) / n1;
      ok('Prismatic drifts slowly and smoothly, never flashing', step > 0 && step < 6 && half > 40, `${step.toFixed(2)} a channel in one frame, ${half.toFixed(1)} in half a cycle`); GM.reticleClock.value = clock0; }
    // etched lines: there on the two magnifying sights, black whatever the colour, and still there with No Reticle
    { const etched = {}; for (const id of MAGS) etched[id] = ['red', 'green', 'sunset', 'candycane', 'prismatic', 'none'].map((r) => (r === 'red' ? red[id] : scan(id, r)).dark);
      ok('a scope\'s etched lines stay black whatever the colour, and stay with No Reticle', MAGS.every((id) => etched[id][0] > 50 && etched[id].slice(0, 5).every((d) => Math.abs(d - etched[id][0]) <= etched[id][0] * 0.12 + 12) && etched[id][5] >= etched[id][0]), JSON.stringify(etched));
      ok('the non-magnifying reticles are wholly lit (nothing etched)', sights.filter((id) => !A.magnifies(id)).every((id) => red[id].dark === 0), sights.filter((id) => !A.magnifies(id) && red[id].dark).join()); }
  } catch (e) { ok('the check ran to the end', false, e.stack || e.message); }
  finally { GM.reticleClock.value = clock0; }
  const fail = out.filter((r) => r[1] !== 'pass');
  return { pass: out.length - fail.length, fail: fail.map((r) => [r[0], r[2]]), all: out };
}
