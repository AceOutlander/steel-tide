// Melee check (js/core/arsenal.js MELEE, js/core/loadout.js, js/sim/soldier.js, js/sim/ai.js, js/sim/v2/meleeanim.js,
// js/units/v2/melee.js, the Armory's melee slot, the MELEE touch button).
//   config()       -> the config, the hit geometry, the shield rule and the animation tracks alone. Needs nothing but
//                     arsenal.js and meleeanim.js (neither imports anything), so it also runs under Node, where the model
//                     files are checked too:   node tools/tests/meleecheck.node.mjs
//   await run()    -> everything in a battle, on a ?devtest page as a marine (?auto=marine&nation=aethia|extro):
//                       const m = await import('./tools/tests/meleecheck.js'); await m.run()
//   await armory() -> the Armory's melee slot (buy, carry, the save, the preview), on a ?devtest page; it ends on the title screen
//   -> { pass, fail: [[check, detail], ...], all: [[check, 'pass' | 'FAIL', detail], ...] }
// run() and armory() work on a copy of the save and put the real one back (Credits, weapons and loadouts untouched). They
// assert on the game's own state, never on looks, and make no sound (devtest pages are muted). They open no lock.
// run()'s last check lets the player's marine be struck down: it deploys a fresh marine afterwards.
import * as A from '../../js/core/arsenal.js';
import * as AN from '../../js/sim/v2/meleeanim.js';

const r2 = (v) => Math.round(v * 100) / 100;
// the owner's table, word for word (the standing brief, group 2.6)
export const OWNER = [
  ['navyknife', 'Navy Knife', 0, 'a standard-issue navy knife.'],
  ['machete', 'Machete', 1999, 'hack and slash!'],
  ['hatchet', 'Tactical Hatchet', 1999, 'time for some tactical chopping.'],
  ['karambit', 'Karambit', 4999, 'slash with style, spin that thing!'],
  ['butterfly', 'Butterfly Knife', 4999, 'nice fancy twirling, but can you actually fight with that?'],
  ['excalibur', 'Excalibur', 999999, 'you can\'t afford this hah'],
];
const FIVE = OWNER.slice(0, 5).map((r) => r[0]), ANIMS = ['equip', 'inspect', 'swing1', 'swing2', 'second', 'quick'];

export function config() {
  const out = [], ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const M = A.MELEE_BY, R = A.MELEE_RULES, N = M.navyknife;
  ok('six melee weapons, in the owner\'s order', A.MELEE.length === 6 && A.MELEE.map((m) => m.id).join() === OWNER.map((r) => r[0]).join(), A.MELEE.map((m) => m.id).join());
  ok('the names are the owner\'s', OWNER.every(([id, name]) => M[id] && M[id].name === name), A.MELEE.map((m) => m.name).join(', '));
  ok('the prices are the owner\'s: 0, 1,999, 1,999, 4,999, 4,999 and 999,999 Credits', OWNER.every(([id, , price]) => M[id].price === price), A.MELEE.map((m) => m.price).join(', '));
  const wrong = OWNER.filter(([id, , , desc]) => M[id].desc !== desc).map((r) => r[0]);
  ok('the descriptions are the owner\'s, word for word', !wrong.length, wrong);
  ok('Excalibur is listed and not built; the other five are ready', M.excalibur.ready === false && FIVE.every((id) => M[id].ready === true) && A.meleeFor().length === 5 && A.meleeFor(true).length === 6);
  ok('the Navy Knife is the one everyone has', A.MELEE_DEFAULT === 'navyknife' && N.price === 0 && N.ready);
  ok('every strike kills in one (far more damage than any marine has health)', R.kills === true && R.damage >= 10000, R.damage);
  ok('the Machete and the Tactical Hatchet have a slightly bigger hit area', ['machete', 'hatchet'].every((id) => M[id].reach > N.reach && M[id].width > N.width && M[id].reach < N.reach * 1.3 && M[id].width < N.width * 1.5), `${N.reach} x ${N.width} m against ${M.machete.reach} x ${M.machete.width} m`);
  const same = ['reach', 'width', 'swing', 'stab', 'quick', 'second'];
  ok('the Karambit and the Butterfly Knife have the Navy Knife\'s numbers', ['karambit', 'butterfly'].every((id) => same.every((k) => JSON.stringify(M[id][k]) === JSON.stringify(N[k]))));
  ok('...and differ in their draw and their inspect: about 1 s and 4 s, 1.1 s and 4.5 s', Math.abs(M.karambit.equip - 1) < 0.11 && Math.abs(M.karambit.inspect - 4) < 0.41 && Math.abs(M.butterfly.equip - 1.1) < 0.11 && Math.abs(M.butterfly.inspect - 4.5) < 0.46 && N.equip < 0.7 && N.inspect < 2.5,
    `${M.karambit.equip} / ${M.karambit.inspect}, ${M.butterfly.equip} / ${M.butterfly.inspect}`);
  ok('the heavy blades chop where the knives stab', M.machete.second === 'chop' && M.hatchet.second === 'chop' && ['navyknife', 'karambit', 'butterfly'].every((id) => M[id].second === 'stab'));
  const times = A.MELEE.flatMap((m) => ['swing', 'stab', 'quick'].filter((k) => !(Array.isArray(m[k]) && m[k].length === 3 && m[k][0] >= 0.1 && m[k][0] < m[k][1] && m[k][2] <= m[k][1] && m[k][1] < 1)).map((k) => m.id + '.' + k));
  ok('every attack has a wind-up that can be seen (0.1 s or more) and is over within a second', !times.length, times);
  ok('quick melee is fast: far shorter than any draw of the twirling knives', A.MELEE.every((m) => m.quick[1] <= 0.6) && M.karambit.quick[1] < M.karambit.equip * 0.6 && M.butterfly.quick[1] < M.butterfly.equip * 0.6);
  ok('reach is short (arm\'s length and a step)', A.MELEE.every((m) => m.reach >= 1.5 && m.reach <= 2.6 && m.width >= 0.4 && m.width <= 0.9));
  const owners = ['id', 'name', 'price', 'desc', 'ready'], bad = A.MELEE.flatMap((m) => (m.placeholder || []).filter((k) => owners.includes(k) || m[k] === undefined).map((k) => m.id + '.' + k));
  ok('placeholders are marked, and none of the owner\'s words or prices is among them', A.MELEE.every((m) => Array.isArray(m.placeholder) && ['reach', 'width', 'swing', 'stab', 'quick', 'equip', 'inspect'].every((k) => m.placeholder.includes(k))) && !bad.length, bad);
  // ---- the hit geometry (meleeHits: x to the striker's right, f in front of him, dy how much higher the other stands) ----
  ok('a strike reaches a marine in front, within reach', A.meleeHits('navyknife', 0, 1.0) && A.meleeHits('navyknife', 0, 1.95) && A.meleeHits('navyknife', 0.4, 1.5));
  ok('a strike out of reach misses', !A.meleeHits('navyknife', 0, 2.05) && !A.meleeHits('navyknife', 0, 5) && !A.meleeHits('machete', 0, 2.35));
  ok('...and so does one at a marine too far to the side, behind, or a deck above', !A.meleeHits('navyknife', 0.7, 1.2) && !A.meleeHits('navyknife', -0.7, 1.2) && !A.meleeHits('navyknife', 0, -1) && !A.meleeHits('navyknife', 0, 1, 2.5) && !A.meleeHits('navyknife', 0, 1, -2.5));
  ok('the bigger hit areas reach where the knife does not', A.meleeHits('machete', 0, 2.2) && !A.meleeHits('navyknife', 0, 2.2) && A.meleeHits('hatchet', 0.65, 1.2) && !A.meleeHits('karambit', 0.65, 1.2) && !A.meleeHits('butterfly', 0, 2.2));
  // ---- the shield rule (meleeBlocked: where the striker stands in the frame of the one struck) ----
  ok('a raised Heavy stops a strike from the front', A.meleeBlocked('heavy', false, 0, 0, 1.5) && A.meleeBlocked('heavy', false, 0, 0.2, 1.8) && A.meleeBlocked('heavy', false, 0, -0.3, 1.2));
  ok('a raised Tactical stops a strike from the front, standing and crouched', A.meleeBlocked('tactical', false, 0, 0, 1.5) && A.meleeBlocked('tactical', true, 0, 0, 1.5, 0, 1.25));
  ok('...but not from behind, and not from the side', !A.meleeBlocked('heavy', false, 0, 0, -1.5) && !A.meleeBlocked('tactical', false, 0, 0, -1.5) && !A.meleeBlocked('heavy', false, 0, 1.6, 0.05) && !A.meleeBlocked('tactical', false, 0, -1.6, 0.05) && !A.meleeBlocked('heavy', false, 0, 1.6, -0.2));
  ok('no shield, no block', !A.meleeBlocked('', false, 0, 0, 1.5));
  const ai = A.MELEE_AI; ok('computer-controlled marines strike by a chance, with a cool-down, and at once when touched', ai.chance > 0 && ai.chance <= 1 && ai.cool >= 0.5 && ai.touch > 0.5 && ai.touch < N.reach, JSON.stringify(ai));
  const text = JSON.stringify(A.MELEE);
  ok('no player-visible text says NPC, bot or AI, or "Coming soon"', !/\b(NPC|NPCs|bot|bots|AI)\b/.test(text) && !/coming soon/i.test(text));
  // ---- the animations (js/sim/v2/meleeanim.js): named keyframe tracks in one data file ----
  const faults = [];
  for (const id of FIVE) for (const name of ANIMS) {
    const an = AN.animOf(id, name); if (!an) { faults.push(`${id}.${name} is missing`); continue; }
    if (!(an.len > 0)) faults.push(`${id}.${name} has no length`);
    for (const ch in an.tracks) {
      const keys = an.tracks[ch]; if (!AN.CHANNELS.includes(ch)) faults.push(`${id}.${name}: no such track as ${ch}`);
      keys.forEach((k, i) => { if (k[0] < 0 || k[0] > an.len + 1e-9 || (i && k[0] < keys[i - 1][0])) faults.push(`${id}.${name}.${ch}: key ${i} is out of order or outside the animation`); });
    }
  }
  ok('every ready weapon has a draw, an inspect, two swings, a second attack and a quick strike, as tracks of keys in time order', !faults.length, faults.slice(0, 4));
  const P = AN.sampleMelee('navyknife', 'swing1', 0.1, A.MELEE_BY.navyknife.swing[1], {}), idle = AN.sampleMelee('navyknife', '', 0, 0, {});
  ok('a track is read at any moment; a track left out stays at the held pose', Array.isArray(P['hand.pos']) && P['hand.pos'].length === 3 && P.blade === idle.blade && JSON.stringify(P['hand.pos']) !== JSON.stringify(idle['hand.pos']));
  const ends = FIVE.flatMap((id) => ANIMS.filter((n) => n !== 'quick').map((n) => { const c = A.MELEE_BY[id], len = n === 'equip' ? c.equip : n === 'inspect' ? c.inspect : n === 'second' ? c.stab[1] : c.swing[1], e = AN.sampleMelee(id, n, len, len, {}), h = AN.sampleMelee(id, '', 0, 0, {});
    const turn = (v) => v - Math.round(v), d = AN.CHANNELS.filter((ch) => ch !== 'blur').map((ch) => (typeof e[ch] === 'number' ? Math.abs(ch === 'knife.spin' ? turn(e[ch] - h[ch]) : e[ch] - h[ch]) : Math.max(...e[ch].map((v, i) => Math.abs(v - h[ch][i])))));
    return Math.max(...d) > 1e-6 ? `${id}.${n}` : null; })).filter(Boolean);
  ok('every animation ends in the held pose (the weapon home in the grip)', !ends.length, ends);
  const hits = FIVE.flatMap((id) => [['swing1', 'swing'], ['swing2', 'swing'], ['second', 'stab'], ['quick', 'quick']].map(([n, k]) => { const c = A.MELEE_BY[id][k]; return Math.abs(AN.hitShare(id, n) - c[0] / c[1]) > 0.12 ? `${id}.${n}` : null; })).filter(Boolean);
  ok('each attack\'s drawn strike falls at the moment the config lands it', !hits.length, hits);
  // ---- the two twirls: the Karambit's spins on its ring, the Butterfly Knife's parts on their pins ----
  const F = 1 / 60, walk = (id, name, ch, fn) => { const an = AN.animOf(id, name), tr = an.tracks[ch]; if (!tr) return; let prev = AN.trackAt(tr, 0); for (let t = F; t <= an.len + 1e-9; t += F) { const v = AN.trackAt(tr, t); fn(v, prev, t); prev = v; } };
  const spin = (id, name) => { const o = { max: 0, turned: 0, fwd: 0, back: 0, net: 0 }; walk(id, name, 'knife.spin', (v, p) => { const d = v - p; o.max = Math.max(o.max, Math.abs(d)); o.turned += Math.abs(d); if (d > 0) o.fwd += d; else o.back -= d; o.net += d; }); return o; };
  const ke = spin('karambit', 'equip'), ki = spin('karambit', 'inspect');
  ok('the Karambit\'s draw turns it about two turns forward on its ring and stops it in the grip', ke.net > 1.7 && ke.net < 2.3 && ke.back < 0.15 && AN.MELEE_ANIMS.karambit.equip.tracks['knife.spin'].at(-1)[1] === AN.MELEE_ANIMS.karambit.idle['knife.spin'], `${r2(ke.net)} turns, ${r2(ke.back)} back`);
  ok('its inspect spins it forward, back the other way, and forward again: many turns in all', ki.fwd > 4 && ki.back > 1.2 && ki.turned > 6, `${r2(ki.fwd)} forward, ${r2(ki.back)} back`);
  ok('no spin strobes: never a third of a turn in one frame at 60 a second', ke.max < 1 / 3 && ki.max < 1 / 3 && spin('butterfly', 'inspect').max < 1 / 3 && spin('hatchet', 'inspect').max < 1 / 3, `fastest ${Math.round(Math.max(ke.max, ki.max) * 360)} degrees a frame`);
  ok('a spin has a rhythm: a fast middle and a stop (the fastest frame is at least twice the average)', ke.max > 2 * (ke.turned / 60) && ki.max > 2.5 * (ki.turned / 240), `draw ${r2(ke.max / (ke.turned / 60))} x, inspect ${r2(ki.max / (ki.turned / 240))} x`);
  const lim = { lo: 9, hi: -9 }, joint = (name) => { for (const ch of ['blade', 'bite']) walk('butterfly', name, ch, (v) => { lim.lo = Math.min(lim.lo, v); lim.hi = Math.max(lim.hi, v); }); };
  joint('equip'); joint('inspect');
  ok('the Butterfly Knife\'s blade and bite handle never turn past their stops (so no part passes through another)', lim.lo >= -1e-9 && lim.hi <= 1 + 1e-9, `${r2(lim.lo)} .. ${r2(lim.hi)}`);
  const be = AN.MELEE_ANIMS.butterfly.equip.tracks, first = (tr) => tr[0][1], last = (tr) => tr.at(-1)[1];
  ok('its draw starts closed and ends open in the grip, the bite handle arriving after the blade', first(be.blade) === 0 && first(be.bite) === 0 && last(be.blade) === 1 && last(be.bite) === 1 && be.bite.at(-1)[0] > be.blade.at(-1)[0] && be.blade.find((k) => k[1] === 1)[0] < be.bite.find((k) => k[1] === 1)[0]);
  let closes = 0, opens = 0; walk('butterfly', 'inspect', 'blade', (v, p) => { if (p > 0.5 && v <= 0.5) closes++; if (p < 0.5 && v >= 0.5) opens++; });
  let toss = 0; walk('butterfly', 'inspect', 'knife.pos', (v) => { toss = Math.max(toss, Math.hypot(v[0], v[1], v[2])); }); const bs = spin('butterfly', 'inspect');
  ok('its inspect closes it, rolls it round the fingers, opens and closes it twice, tosses it with a turn in the air, and opens it', closes === 3 && opens === 3 && toss > 0.15 && bs.net > 2.9 && last(AN.MELEE_ANIMS.butterfly.inspect.tracks.blade) === 1 && last(AN.MELEE_ANIMS.butterfly.inspect.tracks.bite) === 1, `${closes} closes, ${opens} opens, a ${Math.round(toss * 100)} cm toss, ${r2(bs.net)} turns`);
  return out;
}

export async function run() {
  const S = window.__steelTide, { app, world, player, battle, save, input, touch } = S, out = config();
  const ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const { loadout } = await import('../../js/core/loadout.js'), { econ } = await import('../../js/core/economy.js');
  const K = await import('../../js/units/v2/melee.js'), fp = (await import('../../js/sim/v2/fpview.js')).fpview;
  const adv = (s) => app.advance(s), draw = (s = 0.2) => { for (let i = 0; i < Math.ceil(s / 0.05); i++) app.present(0.05, true, false); };
  const done = () => ({ pass: out.filter((x) => x[1] === 'pass').length, fail: out.filter((x) => x[1] !== 'pass').map((x) => [x[0], x[2]]), all: out });
  if (app.state === 'paused') app.resume();
  let u = player.unit;
  if (!u || u.kind !== 'soldier' || !u.alive || u.aboard || !u.on) { ok('setup: in a battle as a marine on a deck', false, 'load ?auto=marine&nation=aethia (or extro) first'); return done(); }
  const real = JSON.stringify(save.data), realLs = localStorage.getItem('steelTide.save.v1'), nat = u.nation, foe = nat === 'aethia' ? 'extro' : 'aethia', made = [], M = A.MELEE_BY, N = M.navyknife;
  const tap = (act, hold = 0.05) => { input.act(act, true); adv(hold); input.act(act, false); };
  const ship = u.on, clearDeck = () => { for (const m of world.units.slice()) if (m.kind === 'soldier' && m !== u && m.alive && !m.isPlayer && !m.aboard && !m.gun && m.pos.distanceTo(u.pos) < 500) { world.remove(m); m.alive = false; } };
  // a marine `d` metres in front of the player (side: metres to the player's right), standing still with no mind of his own
  const fwd = () => [-Math.sin(player.yaw), -Math.cos(player.yaw)];
  const put = (m, d, side = 0) => { const [fx, fz] = fwd(), w = u.pos.clone(); w.x += fx * d + -fz * side; w.z += fz * d + fx * side; const l = u.local.clone(); ship.toLocal(w, l); l.y = u.local.y; m.placeOn(ship, l); m.vy = 0; adv(0.05); return m; };
  const spawn = (n, d, side = 0) => { const m = battle.spawnMarine(n, 'deck'); made.push(m); m.ai = null; m.ctl.fire = false; m.setShield(''); m.setMelee('navyknife'); m.hp = 1e9; return put(m, d, side); };   // (health no round could wear down while the check runs: only a strike ends him, and a strike kills whatever the health)
  const faceMe = (m) => { m.look = Math.atan2(m.pos.x - u.pos.x, m.pos.z - u.pos.z); adv(0.02); }, backToMe = (m) => { m.look = Math.atan2(u.pos.x - m.pos.x, u.pos.z - m.pos.z); adv(0.02); };
  const hold = (id) => { u.setMelee(id); if (u.slot !== 0) u.switchTo(0); adv(0.5); u.switchTo(2); adv(M[id].equip + 0.1); };
  try {
    u.invuln = world.t + 1e6; player.mode = 'first'; player.pitch = 0;
    // ---- the save: an old one has no melee block; the Navy Knife is everyone's; buying with Credits; the slot per nation ----
    const old = JSON.parse(real); if (old.econ.guns) { delete old.econ.guns.ml; for (const n in old.econ.guns.load || {}) delete old.econ.guns.load[n].melee; } localStorage.setItem('steelTide.save.v1', JSON.stringify(old)); save.load();
    const before = JSON.stringify([loadout.carry('aethia').main, loadout.carry('aethia').side, loadout.carry('extro').main, loadout.carry('extro').side, loadout.carry(nat).shield, loadout.set(nat).ret]);
    ok('a save from before melee loads with the Navy Knife owned and carried, and nothing else', loadout.ownsMelee('navyknife') && !loadout.ownsMelee('machete') && !loadout.ownsMelee('karambit') && loadout.carry('aethia').melee === 'navyknife' && loadout.carry('extro').melee === 'navyknife');
    ok('a weapon that is not owned cannot be carried', loadout.setMelee(nat, 'karambit').ok === false && loadout.carry(nat).melee === 'navyknife');
    save.data.econ.credits = 2000000; const ex = loadout.buyMelee('excalibur');
    ok('Excalibur cannot be bought or carried, whatever the Credits', ex.ok === false && econ.credits === 2000000 && !loadout.ownsMelee('excalibur') && loadout.setMelee(nat, 'excalibur').ok === false);
    save.data.econ.credits = 100; const poor = loadout.buyMelee('karambit'); ok('too few Credits: nothing is bought, nothing is taken', !poor.ok && poor.need === 4899 && econ.credits === 100 && !loadout.ownsMelee('karambit'), JSON.stringify(poor));
    save.data.econ.credits = 20000; const b1 = loadout.buyMelee('karambit'), c1 = econ.credits, b2 = loadout.buyMelee('machete'), c2 = econ.credits, b3 = loadout.buyMelee('machete');
    ok('buying takes exactly 4,999 and 1,999 Credits, once', b1.ok && c1 === 15001 && b2.ok && c2 === 13002 && b3.ok && econ.credits === 13002 && loadout.ownsMelee('karambit') && loadout.ownsMelee('machete'), `${c1}, ${c2}`);
    loadout.setMelee(nat, 'karambit'); loadout.setMelee(foe, 'machete');
    ok('the melee slot is kept per nation', loadout.carry(nat).melee === 'karambit' && loadout.carry(foe).melee === 'machete');
    save.load(); ok('bought weapons and the slot are in the save', loadout.ownsMelee('karambit') && loadout.ownsMelee('machete') && loadout.carry(nat).melee === 'karambit' && loadout.carry(foe).melee === 'machete');
    ok('the guns, the shield and the reticle are untouched by all of it', JSON.stringify([loadout.carry('aethia').main, loadout.carry('aethia').side, loadout.carry('extro').main, loadout.carry('extro').side, loadout.carry(nat).shield, loadout.set(nat).ret]) === before);
    u.setLoadout(loadout.carry(nat)); adv(0.3); ok('the marine carries what the slot holds into battle', u.melee.id === 'karambit' && !u.melee.held && u.slot === 0);
    ok('computer-controlled marines carry the service knife', (() => { const c = loadout.crew(foe); return c.melee === 'navyknife'; })());
    // ---- the models ----
    K.melee.need(); for (const id of FIVE) K.buildMelee(id); await K.melee.ready;
    const built = FIVE.map((id) => [0, 1, 2].map((l) => K.buildMelee(id, { lod: l })));
    ok('every weapon builds at three detail levels', built.every((b) => b.every((g) => g.userData.tris > 10 && g.userData.cfg)), built.map((b) => b.map((g) => Math.round(g.userData.tris)).join('/')).join(', '));
    ok('all five model files load, and each is lighter with distance', FIVE.every((id) => K.melee.hasFile(id)) && built.every((b) => b[0].userData.file && b[0].userData.tris > b[1].userData.tris && b[1].userData.tris > b[2].userData.tris && b[2].userData.tris <= 400), FIVE.map((id) => K.melee.hasFile(id)).join());
    const bf = built[4][0].userData, kr = built[3][0].userData;
    ok('the Butterfly Knife is three parts on their own pins (blade, safe handle, bite handle) and a latch', !!bf.parts && ['blade', 'handle_safe', 'handle_bite', 'latch'].every((k) => bf.parts[k] && bf.parts[k].isObject3D) && bf.parts.handle_bite.parent === bf.parts.blade && bf.parts.latch.parent === bf.parts.handle_bite);
    { const g = built[4][0]; K.setButterfly(g, 0, 0); g.updateMatrixWorld(true); const V = S.THREE.Vector3, tipC = new V(0, -0.006, -0.09).applyMatrix4(g.userData.parts.blade.matrixWorld); K.setButterfly(g, 1, 1); g.updateMatrixWorld(true); const tipO = new V(0, -0.006, -0.09).applyMatrix4(g.userData.parts.blade.matrixWorld);
      ok('...which close and open about those pins (the blade swings half a turn)', tipC.z > 0.02 && tipO.z < -0.1, `closed ${r2(tipC.z)}, open ${r2(tipO.z)}`); }
    ok('the Karambit turns about its ring', !!kr.ring && kr.ring.r > 0.01 && kr.ring.r < 0.02 && kr.pivot.distanceTo(kr.ring.pos) < 1e-6 && kr.pivot.z > 0.04, kr.ring ? `r ${kr.ring.r}, at z ${r2(kr.pivot.z)}` : 'no ring');
    ok('a weapon whose file is missing is still drawn (the stand-in)', (() => { const g = K.buildMelee('navyknife'); return g.children.length >= 1 && g.userData.tris > 10; })());
    // ---- the melee slot: 3 takes it in hand; the draw runs its full length; the gun is not fired meanwhile ----
    clearDeck(); u.setMelee('navyknife'); adv(0.2);
    tap('weapon3'); const drawn = u.slot === 2 && u.selKey === 'melee' && u.melee.held && u.melee.anim === 'equip';
    let tEq = 0.05; while (u.melee.anim === 'equip' && tEq < 3) { adv(1 / 60); tEq += 1 / 60; }
    ok('3 takes the melee weapon in hand, and the draw runs its full length', drawn && Math.abs(tEq - N.equip) < 0.06, `${r2(tEq)} s of ${N.equip}`); draw();
    ok('first person: the weapon is in the hands and the gun is not drawn', !!fp.scene.getObjectByName('meleeknife') && fp.scene.getObjectByName('meleeknife').visible && fp.state.vis < 0.05);
    const sh0 = u.shots; input.mlmb = true; adv(0.3); input.mlmb = false; adv(0.4); ok('with it in hand the fire button swings: no round is fired', u.shots === sh0 && u.melee.n >= 1, `${u.melee.n} swings`);
    { const a = u.melee.swing; u.strike('swing'); const b = u.melee.swing, an1 = u.melee.anim; adv(N.swing[1] + 0.05); u.strike('swing'); const an2 = u.melee.anim; adv(N.swing[1] + 0.05); ok('swings alternate left and right', a !== b && an1 !== an2 && /^swing[12]$/.test(an1) && /^swing[12]$/.test(an2), `${an1}, ${an2}`); }
    { const z0 = player.zoom; input.mrmb = true; adv(0.1); const an = u.melee.anim; adv(0.3); input.mrmb = false; adv(0.5); ok('the aim button is the stab: no sight comes up', an === 'second' && player.zoom < 0.05 && z0 < 0.05, an); }
    tap('weapon1'); adv(0.5); ok('1 takes the gun back', u.slot === 0 && !u.melee.held && u.melee.anim === '');
    input.wheel = 1; adv(0.1); const w1 = u.selKey; adv(0.5); input.wheel = 1; adv(0.1); const w2 = u.selKey; adv(0.8); input.wheel = 1; adv(0.1); const w3 = u.selKey; adv(0.5);
    ok('the wheel goes round all three', w1 === 'side' && w2 === 'melee' && w3 === 'main', `${w1}, ${w2}, ${w3}`);
    // ---- the long draws: an attack cannot cut them short at once, and can after the lock; quick melee never plays them ----
    u.setMelee('karambit'); adv(0.2); u.switchTo(2); adv(0.1); const early = u.strike('swing'); adv(A.MELEE_RULES.drawLock); const late = u.strike('swing'), anL = u.melee.anim;
    ok('an attack cuts the Karambit\'s draw short, but not in its first moments', early === false && late === true && /^swing/.test(anL), `${early}, ${late}`); adv(0.6);
    u.switchTo(0); adv(0.5); u.switchTo(2); let tK = 0; while (u.melee.anim === 'equip' && tK < 3) { adv(1 / 60); tK += 1 / 60; }
    ok('left alone the Karambit\'s draw runs its full second', Math.abs(tK - M.karambit.equip) < 0.06, r2(tK));
    // ---- inspect: its full length; cut short by attacking, by switching, by sprinting ----
    ok('inspect needs the weapon in hand', (() => { u.switchTo(0); adv(0.5); const r = u.inspect(); u.switchTo(2); adv(M.karambit.equip + 0.1); return r === false; })());
    tap('inspect'); const insp = u.melee.anim === 'inspect'; let tI = 0.05; while (u.melee.anim === 'inspect' && tI < 8) { adv(1 / 60); tI += 1 / 60; }
    ok('X inspects, and left alone the inspect runs its full length', insp && Math.abs(tI - M.karambit.inspect) < 0.08, `${r2(tI)} s of ${M.karambit.inspect}`);
    u.inspect(); adv(0.5); u.strike('swing'); const cutA = u.melee.anim; adv(0.6);
    u.inspect(); adv(0.5); u.switchTo(0); const cutS = u.melee.anim + '|' + u.slot; adv(0.5); u.switchTo(2); adv(M.karambit.equip + 0.1);
    u.inspect(); adv(0.5); input.act('throttleUp', true); input.act('run', true); adv(0.4); const cutR = u.melee.anim; input.act('run', false); input.act('throttleUp', false); adv(0.3);
    ok('attacking, switching or sprinting ends an inspect at once', /^swing/.test(cutA) && cutS === '|0' && cutR === '', `${cutA}; ${cutS}; "${cutR}"`);
    // ---- one strike kills: every weapon, every attack; reach; the wind-up ----
    const kills = [];
    for (const id of FIVE) {
      hold(id); const c = M[id];
      for (const kind of ['swing', 'second']) {
        const m = spawn(foe, 1.4), hp = m.hp, T = kind === 'second' ? c.stab : c.swing; u.strike(kind); adv(Math.max(0.02, T[0] - 0.05)); const before = m.alive; adv(0.1); const after = m.alive; adv(T[1]);
        kills.push([id + ' ' + (kind === 'second' ? c.second : kind), before && !after && hp >= 100 && u.melee.last === 'kill']);
      }
    }
    ok('one strike kills, with every weapon, swing and stab or chop alike, and only when the wind-up is over', kills.every((k) => k[1]), kills.filter((k) => !k[1]).map((k) => k[0]));
    hold('navyknife');
    { const far = spawn(foe, 2.25); u.strike('swing'); adv(N.swing[1] + 0.05); const missed = far.alive && u.melee.last === 'miss'; put(far, 1.2, 0.8); u.strike('swing'); adv(N.swing[1] + 0.05); const wide = far.alive; put(far, -1.2); u.strike('swing'); adv(N.swing[1] + 0.05); const behind = far.alive;
      ok('a strike out of reach, too far to the side or at a marine behind misses', missed && wide && behind, `${missed}, ${wide}, ${behind}`);
      hold('machete'); put(far, 2.25); u.strike('swing'); adv(M.machete.swing[1] + 0.05); ok('the Machete\'s bigger hit area reaches where the knife did not', !far.alive, r2(far.pos.distanceTo(u.pos)) + ' m'); }
    { const mate = spawn(nat, 1.3); u.strike('swing'); adv(0.6); ok('a strike never harms a marine of his own side', mate.alive); world.remove(mate); mate.alive = false; }
    // ---- quick melee: from either gun, kills, never the draw, and the gun comes back and fires ----
    u.setMelee('butterfly'); u.switchTo(0); adv(0.6); u.w.mag = u.w.st.mag;
    for (const slot of [0, 1]) {
      u.switchTo(slot); adv(0.6); const m = spawn(foe, 1.4), n0 = u.melee.n; tap('melee'); const an = u.melee.anim, q = u.melee.quick; let seenEquip = false, t = 0.05; while (u.melee.quick && t < 2) { adv(1 / 60); t += 1 / 60; if (u.melee.anim === 'equip') seenEquip = true; }
      const backAt = t; adv(A.HANDLING.swap + 0.1); const s0 = u.shots; player.pitch = 0.6; input.mlmb = true; adv(0.3); input.mlmb = false; player.pitch = 0;
      ok(`quick melee from the ${slot ? 'pistol' : 'main gun'}: it kills, never plays the draw, and the gun is back and firing`, an === 'quick' && q && !m.alive && u.melee.n === n0 + 1 && !seenEquip && u.slot === slot && !u.melee.held && backAt <= M.butterfly.quick[1] + 0.05 && u.shots > s0, `${an}, ${r2(backAt)} s, slot ${u.slot}, ${u.shots - s0} rounds after`);
    }
    u.switchTo(0); adv(0.6);
    { u.w.mag = 5; u.reload(); adv(0.2); const rl = u.reloadT > 0; u.quickMelee(); const cut = u.reloadT === 0; adv(1); ok('a quick strike cuts a magazine change short', rl && cut); u.w.mag = u.w.st.mag; }
    // ---- the shields: a raised shield stops a strike from the front; the Heavy's carrier cannot strike ----
    hold('navyknife');
    for (const sid of ['heavy', 'tactical']) {
      const m = spawn(foe, 1.4); m.setShield(sid); faceMe(m); m.toggleShield(true); adv(A.SHIELD[sid].up + 0.2); faceMe(m);
      const h0 = m.shield.hits; u.strike('swing'); adv(N.swing[1] + 0.05); const stopped = m.alive && m.shield.hits === h0 + 1 && u.melee.last === 'shield';
      backToMe(m); u.strike('swing'); adv(N.swing[1] + 0.05); const fromBehind = !m.alive;
      ok(`a raised ${A.SHIELD[sid].name} stops a strike from its front, and not one from behind`, stopped && fromBehind, `${stopped}, ${fromBehind}`);
    }
    { const m = spawn(foe, 1.4); m.setShield('heavy'); faceMe(m); m.toggleShield(true); adv(1); faceMe(m); u.strike('swing'); adv(N.swing[1] + 0.05); ok('a shield still on its way up stops nothing', !m.alive); }
    u.switchTo(0); adv(0.5); u.setShield('heavy'); u.toggleShield(true); adv(1);
    const q1 = u.quickMelee(); tap('weapon3'); adv(0.2); const s1 = u.slot; adv(3); const q2 = u.quickMelee(); tap('weapon3'); adv(0.2);
    ok('behind the Heavy, raised or on its way, there is no striking and no drawing the blade', q1 === false && q2 === false && s1 === 0 && u.slot === 0 && !u.meleeOn);
    u.toggleShield(false); adv(3.8); u.setShield('tactical'); u.toggleShield(true); adv(1.2);
    { const m = spawn(foe, 1.4); const q = u.quickMelee(); adv(0.7); ok('behind the Tactical a quick strike is allowed, and the shield stays up', q && !m.alive && u.shield.up); }
    tap('weapon3'); adv(1.2); ok('asking for the melee slot puts the Tactical away, then the blade comes out', u.shield.k === 0 && u.slot === 2 && u.melee.held, `k ${u.shield.k}, slot ${u.slot}`);
    u.toggleShield(true); adv(1.2); ok('raising the Tactical puts the blade away and brings the pistol out', u.slot === 1 && !u.melee.held && u.shield.up);
    u.toggleShield(false); adv(1.2); ok('...and the blade comes back when it is put away', u.slot === 2 && u.melee.held, u.slot);
    u.switchTo(0); adv(0.5); u.setShield(''); adv(0.2);
    // ---- third person: others see the weapon on the body, in the hand, and the strike ----
    { const m = spawn(foe, 6), rig = m.lod0.userData.rig2; adv(0.1); const onBody = !!rig.melee && rig.melee.inHand === false && rig.melee.lods[0].parent && /hips|chest/.test(rig.melee.lods[0].parent.name);
      m.switchTo(2); adv(0.2); const inHand = rig.melee.inHand === true && rig.melee.lods[0].parent && rig.melee.lods[0].parent.name === 'handR'; adv(0.6);
      const hand = rig.bones[7], p0 = hand.getWorldPosition(new S.THREE.Vector3()); m.strike('swing'); adv(0.16); const p1 = hand.getWorldPosition(new S.THREE.Vector3()); adv(0.5);
      ok('seen from outside: on the body when not in use, in the right hand when drawn, and the hand swings', onBody && inHand && p0.distanceTo(p1) > 0.12, `${onBody}, ${inHand}, moved ${r2(p0.distanceTo(p1))} m`); }
    // ---- computer-controlled marines: they strike only at an enemy within reach, with an empty gun or one touching them ----
    clearDeck(); u.switchTo(0); adv(0.3);
    { const { attachAI } = await import('../../js/sim/ai.js'); const chance = A.MELEE_AI.chance; A.MELEE_AI.chance = 1;
      const victim = spawn(nat, 8), m = spawn(foe, 8, 1.6); attachAI(m); m.ai.think = 0; m.invuln = world.t + 1e6; adv(1.5);
      const farOk = victim.alive && m.melee.n === 0;   // 1.6 m apart with a loaded gun: within reach, not touching: he shoots, he does not strike
      for (const g of m.guns) { g.mag = 0; g.reloadT = 0; } victim.invuln = 0; let t = 0; while (victim.alive && t < 6) { adv(0.1); t += 0.1; for (const g of m.guns) g.mag = 0; }
      ok('a computer-controlled marine with an empty gun strikes an enemy within reach, and it kills', farOk && !victim.alive && m.melee.n >= 1 && victim.lastHitDef && victim.lastHitDef.type === 'melee', `loaded: ${farOk}; struck after ${r2(t)} s, by ${victim.lastHitDef && victim.lastHitDef.type}`);
      const v2 = spawn(nat, 12), m2 = spawn(foe, 12, 0.9); attachAI(m2); m2.ai.think = 0; m2.invuln = world.t + 1e6; v2.invuln = 0; t = 0; while (v2.alive && t < 6) { adv(0.1); t += 0.1; }
      ok('...and one with a loaded gun strikes an enemy who is touching him', !v2.alive && v2.lastHitDef && v2.lastHitDef.type === 'melee', `${r2(t)} s, by ${v2.lastHitDef && v2.lastHitDef.type}`);
      const m3 = spawn(foe, 1.4); attachAI(m3); adv(0.2); u.switchTo(2); adv(M[u.melee.id].equip + 0.1); u.strike('swing'); adv(0.5); ok('a computer-controlled marine can be struck down like any other', !m3.alive); u.switchTo(0); adv(0.5);
      A.MELEE_AI.chance = chance; m.ai = null; m2.ai = null; }
    // ---- the HUD and the touch button ----
    draw(); const wp = [...document.querySelectorAll('#h-weap .wp')].map((n) => n.textContent);
    ok('the HUD lists the melee weapon as the third weapon', wp.length >= 3 && wp[2].includes(M[u.melee.id].name), wp.join(' | '));
    if (S.dev && S.dev.touch) {
      const T = S.dev.touch, shown = (id) => { const r = touch.rect(id); return !!r && !r.hidden; }; clearDeck();
      const p = T.look(1, 0); adv(0.3); const sM = shown('melee'), sI = shown('inspect'); const m = spawn(foe, 1.4); T.tap('melee'); adv(0.3); const struck = !m.alive; adv(0.8);
      ok('touch: the MELEE button shows for a marine on foot (INSPECT too, for the gun inspect of item 13), and a tap is a quick strike that kills', sM && sI && struck && u.slot === 0, `MELEE ${sM}, INSPECT ${sI}, struck ${struck}`);
      u.switchTo(2); adv(M[u.melee.id].equip + 0.3); const sI2 = shown('inspect'); if (sI2) T.tap('inspect'); adv(0.2); const an = u.melee.anim; const n0 = u.melee.n, f = T.down('fire'); adv(0.4); T.up(f); adv(0.5);
      ok('touch: with the weapon in hand INSPECT shows and inspects, and FIRE swings', sI2 && an === 'inspect' && u.melee.n > n0, `${sI2}, ${an}, ${u.melee.n - n0} swings`);
      u.switchTo(0); adv(0.5); input.mode = 'mouse'; input.releaseTouch(); if (input.onMode) input.onMode('mouse'); adv(0.3);
    } else ok('touch: the MELEE button (needs dev.touch)', false, 'no dev.touch on this page');
    // ---- the player is struck down in one, the same as anyone (last: it ends this marine's life) ----
    clearDeck(); { const m = spawn(foe, 1.3); faceMe(m); u.invuln = 0; u.hp = u.maxHp; m.quickMelee(); adv(0.1); const before = u.alive; adv(0.4); ok('a strike kills the player\'s marine in one, the same as anyone', before && !u.alive && m.melee.last === 'kill', `${before}, ${u.alive}`); }
  } catch (e) { ok('the check ran to the end', false, e.stack || e.message); }
  finally {
    for (const m of made) if (m.alive) { world.remove(m); m.alive = false; }
    if (realLs === null) localStorage.removeItem('steelTide.save.v1'); else localStorage.setItem('steelTide.save.v1', realLs); save.load();
    const same = JSON.stringify(save.data) === real; ok('the real save is back as it was', same);
    try { adv(0.2); app.play(nat, 'marine'); adv(0.5); if (player.unit) player.unit.invuln = world.t + 600; } catch (e) { /* the page can be reloaded */ }
  }
  return done();
}

// The Armory's melee slot, by the menus themselves. On a ?devtest page; it ends on the title screen.
export async function armory() {
  const S = window.__steelTide, { app, save } = S, out = [], ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const { menus } = await import('../../js/ui/menus.js'), { loadout } = await import('../../js/core/loadout.js'), { econ } = await import('../../js/core/economy.js'), K = await import('../../js/units/v2/melee.js');
  const q = (s) => document.querySelector(s), qa = (s) => [...document.querySelectorAll(s)], click = (s) => { const b = q(s); if (b) b.click(); return !!b; };
  const real = JSON.stringify(save.data), realLs = localStorage.getItem('steelTide.save.v1');
  const frames = (n, dt = 0.05) => { for (let i = 0; i < n; i++) menus.renderShowroom(dt); };
  try {
    if (app.state === 'paused') app.resume(); if (app.state !== 'menu') app.toMenu();
    const old = JSON.parse(real); if (old.econ.guns) { delete old.econ.guns.ml; for (const n in old.econ.guns.load || {}) delete old.econ.guns.load[n].melee; } old.econ.credits = 6000; localStorage.setItem('steelTide.save.v1', JSON.stringify(old)); save.load();
    menus.show('title'); click('[data-go="armory"]'); click('[data-atab="loadout"]');
    const slot = q('[data-aslot="melee"]');
    ok('the Loadout\'s melee slot is real: it names the Navy Knife, carried', !!slot && !slot.classList.contains('na') && /Navy Knife/.test(slot.textContent) && /CARRIED/.test(slot.textContent) && !/Not available yet/.test(slot.textContent), slot ? slot.textContent : 'none');
    click('[data-aslot="melee"]'); click('[data-amelee="navyknife"]');   // (the weapon looked at last time is remembered: start from the knife carried)
    const rows = qa('[data-amelee]');
    ok('it lists the six weapons, with the owner\'s prices', rows.map((b) => b.dataset.amelee).join() === OWNER.map((r) => r[0]).join() && /1,999/.test(rows[1].textContent) && /1,999/.test(rows[2].textContent) && /4,999/.test(rows[3].textContent) && /4,999/.test(rows[4].textContent), rows.map((b) => b.dataset.amelee).join());
    ok('Excalibur is greyed and says "Not available yet"', rows[5].classList.contains('na') && /Not available yet/.test(rows[5].textContent));
    ok('the Navy Knife is on show in the hands, with its inspect and a "Play again" control', menus.showing.unit === 'melee' && !!q('[data-mlplay="inspect"]') && /Play again/.test(q('[data-mlplay="inspect"]').textContent) && q('#hinfo').textContent.includes(OWNER[0][3]));
    const texts = [];
    for (const [id, name, price, desc] of OWNER.slice(1, 5)) {
      click(`[data-amelee="${id}"]`); await K.melee.ready; frames(3); const info = q('#hinfo'), t = info.textContent, st = menus.meleeShown;
      texts.push([id, q('#hinfo h2').textContent === name && t.includes(desc) && t.includes(price.toLocaleString('en-US')) && /Preview only/.test(t) && menus.showing.unit === 'melee' && st.id === id && st.anim === 'inspect' && !!q('[data-mlplay="inspect"]') && !!q('[data-mlact="buy"]')]);
    }
    ok('each locked weapon shows large with the owner\'s words, its price, and its inspect playing without being bought', texts.every((x) => x[1]), texts.filter((x) => !x[1]).map((x) => x[0]));
    click('[data-amelee="karambit"]'); const len = A.MELEE_BY.karambit.inspect; frames(Math.ceil(len / 0.05) + 4); const ended = menus.meleeShown.anim === '';
    click('[data-mlplay="inspect"]'); frames(2); const again = menus.meleeShown.anim === 'inspect' && menus.meleeShown.t < 0.3; click('[data-mlplay="equip"]'); frames(2); const drawA = menus.meleeShown.anim === 'equip';
    ok('the inspect plays through; "Play again" plays it again; "Show the draw" plays the draw', ended && again && drawA, `${ended}, ${again}, ${drawA}`);
    click('[data-amelee="excalibur"]'); ok('Excalibur shows its price and the owner\'s words, and nothing to buy', q('#hinfo').textContent.includes(OWNER[5][3]) && /999,999/.test(q('#hinfo').textContent) && /Not available yet/.test(q('#hinfo').textContent) && !q('[data-mlact]') && !q('[data-mlplay]'));
    ok('nothing in the melee slot says "Coming soon"', !/coming soon/i.test(q('.unitlist').textContent + q('#hinfo').textContent.replace(/store coming soon/gi, '')));
    click('[data-amelee="karambit"]'); const c0 = econ.credits; click('[data-mlact="buy"]'); const asked = /Confirm/.test(q('[data-mlact="buy"]').textContent) && econ.credits === c0 && !loadout.ownsMelee('karambit');
    click('[data-mlact="buy"]'); const nat = menus.showing.nation || q('[data-hnation].on')?.dataset.hnation;
    ok('buying asks to confirm, then takes exactly 4,999 Credits and puts it in the slot', asked && econ.credits === c0 - 4999 && loadout.ownsMelee('karambit') && /Karambit/.test(q('[data-aslot="melee"]').textContent) && /Carried/.test(q('#hinfo').textContent), `${c0} -> ${econ.credits}`);
    click('[data-amelee="butterfly"]'); ok('a weapon that costs more than the Credits left cannot be bought', !q('[data-mlact="buy"]') && /Need/.test(q('#hinfo').textContent), q('#hinfo .need') ? q('#hinfo .need').textContent : '');
    click('[data-amelee="navyknife"]'); click('[data-mlact="carry"]'); const backK = /Navy Knife/.test(q('[data-aslot="melee"]').textContent); click('[data-amelee="karambit"]'); click('[data-mlact="carry"]');
    ok('an owned weapon is carried with one press, and the knife can be taken back', backK && /Karambit/.test(q('[data-aslot="melee"]').textContent));
    save.load(); const carried = ['aethia', 'extro'].map((n) => loadout.carry(n).melee);
    ok('the save carries it: owned for good, in the slot of the nation it was chosen for', loadout.ownsMelee('karambit') && carried.includes('karambit') && carried.includes('navyknife'), carried.join() + (nat ? ' (' + nat + ')' : ''));
  } catch (e) { ok('the check ran to the end', false, e.stack || e.message); }
  finally {
    if (realLs === null) localStorage.removeItem('steelTide.save.v1'); else localStorage.setItem('steelTide.save.v1', realLs); save.load();
    ok('the real save is back as it was', JSON.stringify(save.data) === real); menus.show('title');
  }
  const fail = out.filter((r) => r[1] !== 'pass');
  return { pass: out.length - fail.length, fail: fail.map((r) => [r[0], r[2]]), all: out };
}
