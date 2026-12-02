// Shields check (js/core/arsenal.js SHIELDS, js/core/loadout.js, js/sim/soldier.js, js/sim/weapons.js, js/sim/ai.js,
// js/units/v2/shields.js, the HUD's ring).
//   config()     -> the config and the hit geometry alone. Needs nothing but arsenal.js, so it also runs under Node:
//                     node tools/tests/shieldcheck.node.mjs
//   await run()  -> everything, on a ?devtest page in a battle as a marine (?auto=marine&nation=aethia|extro):
//                     const m = await import('./tools/tests/shieldcheck.js'); await m.run()
//                   -> { pass, fail: [[check, detail], ...], all: [[check, 'pass' | 'FAIL', detail], ...] }
// run() works on a copy of the save and puts the real one back when it is done (Credits, shields and loadouts untouched).
// It asserts on the game's own state, never on looks, and makes no sound (devtest pages are muted). It opens no lock.
import * as A from '../../js/core/arsenal.js';

const r2 = (v) => Math.round(v * 100) / 100;

export function config() {
  const out = [], ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const H = A.SHIELD.heavy, T = A.SHIELD.tactical;
  ok('two shields, both ready', A.SHIELDS.length === 2 && !!H && !!T && H.ready && T.ready && A.shieldsFor().length === 2);
  ok('the prices are the owner\'s: 8,999 and 5,999 Credits', H.price === 8999 && T.price === 5999, `${H.price}, ${T.price}`);
  ok('the Heavy: no firing, no sprint, no jump, no crouch, 3.5 s both ways', H.fire === false && H.sprint === false && H.jump === false && H.canCrouch === false && H.up === 3.5 && H.down === 3.5);
  ok('the Tactical: pistol only, no sprint, crouch allowed, about 0.3 s to aim, quick to raise', T.fire === true && T.pistolOnly === true && T.sprint === false && T.canCrouch === true && Math.abs(T.aimTime - 0.3) < 0.051 && T.up < 1.5 && T.down < 1.5);
  ok('the Tactical is smaller and lighter than the Heavy', T.w < H.w && T.h < H.h && T.walk > H.walk, `${T.w} x ${T.h} m at ${T.walk}, ${H.w} x ${H.h} m at ${H.walk}`);
  ok('hip fire behind the Tactical scatters wider; aimed fire does not', T.hip > 1 && T.aimSpread <= 1);
  const keys = ['w', 'h', 't', 'bow', 'win', 'gripL', 'fwd', 'stand', 'crouch', 'up', 'down', 'walk', 'hip', 'aimSpread', 'aimTime', 'aimWalk', 'stops', 'through', 'blast', 'knock', 'marks', 'name', 'desc', 'cover', 'good', 'cost'];
  const missing = A.SHIELDS.flatMap((s) => keys.filter((k) => s[k] === undefined).map((k) => s.id + '.' + k));
  ok('every shield has every number, a name, a description and its trade-offs', !missing.length, missing);
  const owners = ['price', 'fire', 'pistolOnly', 'sprint', 'canCrouch'], bad = A.SHIELDS.flatMap((s) => (s.placeholder || []).filter((k) => owners.includes(k) || s[k] === undefined).map((k) => s.id + '.' + k)).concat(H.placeholder.includes('up') || H.placeholder.includes('down') ? ['heavy.up/down'] : []);
  ok('placeholders are marked, and none of the owner\'s numbers is among them', A.SHIELDS.every((s) => Array.isArray(s.placeholder) && s.placeholder.length > 3) && !bad.length, bad);
  ok('explosions still hurt and knock back; a stopped round does no harm', A.SHIELDS.every((s) => s.blast > 0 && s.knock > 0 && s.through === 0));
  ok('every marine\'s gun is stopped (its damage is within "stops")', A.GUNS.filter((g) => g.ready).every((g) => g.stats.dmg <= H.stops && g.stats.dmg <= T.stops), A.GUNS.filter((g) => g.ready).map((g) => g.stats.dmg));
  // ---- the hit geometry (shieldRound): a round at [x, y] of the marine, coming from in front, from behind, from the side ----
  const front = (id, crouch, aim, x, y, h) => A.shieldRound(id, crouch, aim, [x, y, 20], [0, 0, -1], h), back = (id, x, y) => A.shieldRound(id, false, 0, [x, y, -20], [0, 0, 1], 1.85);
  const side = (id, y) => A.shieldRound(id, false, 0, [20, y, 0], [-1, 0, -1e-4], 1.85), slant = (id, y) => A.shieldRound(id, false, 0, [17.32, y, 10], [-1.732, 0, -1], 1.85);   // square from the side; from 60 degrees off his front
  ok('the Heavy stops rounds from the front from head to toe', [0.05, 0.4, 0.9, 1.3, 1.7, 1.84].every((y) => front('heavy', false, 0, 0, y, 1.85) === 'stop') && front('heavy', false, 0, 0.2, 1.0, 1.85) === 'stop' && front('heavy', false, 0, -0.24, 1.5, 1.85) === 'stop');
  ok('nothing is stopped from behind', back('heavy', 0, 1.2) === 'open' && back('tactical', 0, 1.2) === 'open');
  ok('a round from the side, or from well off his front, gets past the slab and hits', side('heavy', 1.2) === 'open' && side('tactical', 1.2) === 'open' && slant('heavy', 1.2) === 'hit' && slant('tactical', 1.3) === 'hit', `${side('heavy', 1.2)}, ${slant('heavy', 1.2)}, ${slant('tactical', 1.3)}`);
  ok('the Tactical standing covers the waist up and leaves the legs open', front('tactical', false, 0, 0, 1.3, 1.85) === 'stop' && front('tactical', false, 0, 0, 1.7, 1.85) === 'stop' && front('tactical', false, 0, 0, 0.9, 1.85) === 'stop' && front('tactical', false, 0, 0.1, 0.4, 1.85) === 'hit' && front('tactical', false, 0, -0.1, 0.1, 1.85) === 'hit',
    [1.7, 1.3, 0.9, 0.4, 0.1].map((y) => front('tactical', false, 0, 0, y, 1.85)).join(' '));
  ok('the Tactical crouched covers the whole body', [0.25, 0.5, 0.8, 1.0, 1.2].every((y) => front('tactical', true, 0, 0, y, 1.25) === 'stop') && front('tactical', true, 0, 0.15, 0.6, 1.25) === 'stop', [0.25, 0.5, 0.8, 1.0, 1.2].map((y) => front('tactical', true, 0, 0, y, 1.25)).join(' '));
  const sy = 1.25 * (A.SHIELD_BODY.shoulderFrom + A.SHIELD_BODY.headFrom) / 2, edge = T.w / 2 + 0.004, strip = A.SHIELD_BODY.shoulder + A.SHIELD_BODY.pad - T.w / 2;
  ok('...but the very edges of the shoulders can just barely be hit', front('tactical', true, 0, edge, sy, 1.25) === 'hit' && front('tactical', true, 0, -edge, sy, 1.25) === 'hit' && front('tactical', true, 0, T.w / 2 - 0.01, sy, 1.25) === 'stop' && front('tactical', true, 0, T.w / 2 + 0.03, sy, 1.25) === 'past' && strip > 0 && strip <= 0.03,
    `a strip ${r2(strip * 100)} cm wide each side`);
  ok('aiming over the corner opens the head (not from the hip)', front('tactical', false, 1, 0.03, 1.74, 1.85) === 'hit' && front('tactical', false, 0, 0.03, 1.74, 1.85) === 'stop' && front('tactical', true, 1, 0.03, 1.16, 1.25) === 'hit' && front('tactical', false, 1, 0, 1.2, 1.85) === 'stop',
    [front('tactical', false, 1, 0.03, 1.74, 1.85), front('tactical', false, 0, 0.03, 1.74, 1.85), front('tactical', true, 1, 0.03, 1.16, 1.25)].join(' '));
  const R = A.shieldRect('tactical', false, 1), R0 = A.shieldRect('tactical', false, 0);
  ok('aiming moves the slab to the weak side, drops it and cants it', R.cx < R0.cx && R.cy < R0.cy && R.roll > 0.1 && R0.roll === 0, `${r2(R.cx)}, ${r2(R.cy - R0.cy)}, ${r2(R.roll)} rad`);
  ok('the window sits where the eyes are', Math.abs(T.stand + T.win.y - 1.68) < 0.03 && Math.abs(H.stand + H.win.y - 1.68) < 0.03 && T.win.h > H.win.h * 1.8, `${r2(T.stand + T.win.y)}, ${r2(H.stand + H.win.y)}`);
  ok('the glass cracks in stages and never lets a round through', H.glass === null && Array.isArray(T.glass.cracks) && T.glass.cracks.length === 3 && T.glass.cracks.every((n, i, a) => n > (a[i - 1] || 0)));
  const ai = A.SHIELD_AI; ok('some computer-controlled marines carry a shield', ai.share > 0 && ai.share < 0.5 && ai.heavy > 0 && ai.heavy < 1 && ai.raise > 10 && ai.hold > 1, JSON.stringify(ai));
  const text = JSON.stringify(A.SHIELDS);
  ok('no player-visible text says NPC, bot or AI, or "Coming soon"', !/\b(NPC|NPCs|bot|bots|AI)\b/.test(text) && !/coming soon/i.test(text));
  return out;
}

export async function run() {
  const S = window.__steelTide, { app, world, player, battle, save, input } = S, out = config();
  const ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const { loadout } = await import('../../js/core/loadout.js'), { econ } = await import('../../js/core/economy.js'), { weapons } = await import('../../js/sim/weapons.js');
  const { shields, buildShield } = await import('../../js/units/v2/shields.js'), fp = (await import('../../js/sim/v2/fpview.js')).fpview;
  const adv = (s) => app.advance(s), draw = (s = 0.3) => { for (let i = 0; i < Math.ceil(s / 0.05); i++) app.present(0.05, true, false); };
  const done = () => ({ pass: out.filter((x) => x[1] === 'pass').length, fail: out.filter((x) => x[1] !== 'pass').map((x) => [x[0], x[2]]), all: out });
  const u = player.unit;
  if (!u || u.kind !== 'soldier' || !u.alive || u.aboard || !u.on) { ok('setup: in a battle as a marine on a deck', false, 'load ?auto=marine&nation=aethia (or extro) first'); return done(); }
  const real = JSON.stringify(save.data), realLs = localStorage.getItem('steelTide.save.v1'), nat = u.nation, foe = nat === 'aethia' ? 'extro' : 'aethia', made = [], H = A.SHIELD.heavy, T = A.SHIELD.tactical;
  const tap = (act) => { input.act(act, true); adv(0.05); input.act(act, false); }, V3 = S.THREE.Vector3;
  try {
    u.invuln = world.t + 1e6; if (player.mode !== 'first') player.mode = 'first'; player.pitch = 0;
    // ---- the save: an old one has no shield; buying with Credits; the slot per nation; the guns' loadout untouched ----
    const old = JSON.parse(real); if (old.econ.guns) { delete old.econ.guns.sh; for (const n in old.econ.guns.load || {}) delete old.econ.guns.load[n].shield; } localStorage.setItem('steelTide.save.v1', JSON.stringify(old)); save.load();
    const gunsBefore = JSON.stringify([loadout.carry('aethia').main, loadout.carry('aethia').side, loadout.carry('extro').main, loadout.carry('extro').side, loadout.set(nat).ret]);
    ok('a save from before the shields loads with none owned and none carried', !loadout.ownsShield('heavy') && !loadout.ownsShield('tactical') && loadout.carry('aethia').shield === '' && loadout.carry('extro').shield === '');
    ok('a shield that is not owned cannot be carried', loadout.setShield(nat, 'heavy').ok === false && loadout.carry(nat).shield === '');
    save.data.econ.credits = 100; const poor = loadout.buyShield('heavy'); ok('too few Credits: nothing is bought, nothing is taken', !poor.ok && poor.need === 8899 && econ.credits === 100 && !loadout.ownsShield('heavy'), JSON.stringify(poor));
    save.data.econ.credits = 20000; const b1 = loadout.buyShield('heavy'), c1 = econ.credits, b2 = loadout.buyShield('tactical'), c2 = econ.credits, b3 = loadout.buyShield('tactical');
    ok('buying takes exactly 8,999 and 5,999 Credits, once', b1.ok && c1 === 11001 && b2.ok && c2 === 5002 && b3.ok && econ.credits === 5002 && loadout.ownsShield('heavy') && loadout.ownsShield('tactical'), `${c1}, ${c2}`);
    loadout.setShield(nat, 'tactical'); loadout.setShield(foe, 'heavy');
    ok('the shield slot is kept per nation', loadout.carry(nat).shield === 'tactical' && loadout.carry(foe).shield === 'heavy');
    save.load(); ok('bought shields and the slot are in the save', loadout.ownsShield('heavy') && loadout.carry(nat).shield === 'tactical' && loadout.carry(foe).shield === 'heavy');
    ok('the guns\' loadouts are untouched by all of it', JSON.stringify([loadout.carry('aethia').main, loadout.carry('aethia').side, loadout.carry('extro').main, loadout.carry('extro').side, loadout.set(nat).ret]) === gunsBefore);
    loadout.setShield(nat, ''); ok('the slot can be emptied', loadout.carry(nat).shield === '' && loadout.ownsShield('tactical'));
    // ---- the models: files listed, three detail levels, a stand-in meanwhile ----
    shields.need(); buildShield('heavy', nat); buildShield('tactical', nat); buildShield('heavy', foe); buildShield('tactical', foe); await shields.ready;
    const files = ['heavy', 'tactical'].flatMap((id) => [nat, foe].map((n) => shields.hasFile(id, n)));
    ok('all four shield files load', files.every(Boolean), files.join());
    const tris = [0, 1, 2].map((l) => Math.round(buildShield('heavy', nat, { lod: l }).userData.tris)), tt = [0, 1, 2].map((l) => Math.round(buildShield('tactical', nat, { lod: l }).userData.tris));
    ok('three detail levels each, lighter with distance', tris[0] > tris[1] && tris[1] > tris[2] && tt[0] > tt[1] && tt[1] > tt[2] && tris[2] < 1000 && tt[2] < 1000, `heavy ${tris.join(' / ')}, tactical ${tt.join(' / ')}`);
    ok('a shield whose file is missing is still drawn (the stand-in)', (() => { const g = buildShield('tactical', 'nowhere'); return g.userData.file === false && g.children.length >= 1 && g.userData.tris > 50; })());
    // ---- the Heavy in the player's hands ----
    const facing = () => new V3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    u.setLoadout(loadout.carry(nat)); adv(0.3); ok('no shield in the slot: the marine carries none, and G does nothing', u.shield === null && (tap('shield'), adv(0.2), u.shield === null));
    u.setShield('heavy'); adv(0.2); ok('carried on the back until it is raised', !!u.shield && u.shield.k === 0 && !u.shield.up && !!u.lod0.userData.rig2.shield);
    tap('shield'); adv(1.0); draw(0.2); const hud = document.getElementById('h-shield');
    ok('G starts raising it: not up yet, no cover yet, a ring on the HUD', u.shield.want && u.shield.busy && !u.shield.up && u.shieldTest(u.pos.clone().addScaledVector(facing(), 10).setY(u.pos.y + 1.2), u.pos.clone().setY(u.pos.y + 1.2), u.w.def, new V3()) === 0 && hud && !hud.hidden && /RAISING/.test(hud.textContent), hud ? hud.textContent : 'no HUD');
    const sh0 = u.shots; input.mlmb = true; adv(0.5); input.mlmb = false; ok('no firing while it is being raised', u.shots === sh0);
    let tUp = 1.55; while (!u.shield.up && tUp < 6) { adv(0.05); tUp += 0.05; }
    ok('raising the Heavy takes 3.5 s', u.shield.up && Math.abs(tUp - 3.5) < 0.2, r2(tUp) + ' s'); draw(0.2);
    ok('the HUD says SHIELD UP', !hud.hidden && /SHIELD UP/.test(hud.textContent) && hud.className === 'up', hud.textContent);
    ok('first person: the shield is in view and the gun is not', !!fp.shield && fp.shield.visible && fp.state.vis < 0.05, r2(fp.state.vis));
    input.mlmb = true; adv(0.8); input.mlmb = false; ok('the Heavy raised: no firing at all', u.shots === sh0, u.shots - sh0);
    tap('weapon2'); adv(0.5); ok('...and no gun can be drawn', u.slot === 0);
    const p0 = u.local.clone(); input.act('throttleUp', true); input.act('run', true); adv(1.0); const ran = u.ctl.run, d1 = u.local.distanceTo(p0); /* (measured on the deck: the ship itself is under way) */ input.act('run', false); input.act('throttleUp', false); adv(0.2);
    ok('a slow walk, no sprint', ran === false && d1 > 0.5 && d1 < 2.6 * H.walk * 1.15 + 0.2, `${r2(d1)} m in 1 s`);
    const y0 = u.local.y; tap('jump'); adv(0.2); ok('no jump', u.grounded && Math.abs(u.local.y - y0) < 0.05, r2(u.local.y - y0));
    input.act('crouch', true); adv(0.3); const cr = u.ctl.crouch, st = u.state; input.act('crouch', false); adv(0.2); ok('no crouching', cr === false && st !== 'crouch', st);
    // real rounds, fired at the player by an enemy marine's gun from all round
    const clearDeck = () => { for (const m of world.units.slice()) if (m.kind === 'soldier' && m !== u && m.alive && !m.isPlayer && !m.aboard && !m.gun && m.pos.distanceTo(u.pos) < 500) { world.remove(m); m.alive = false; } };
    const ship = u.on, place = (m, dz, dx = 0) => { const l = u.local.clone(); l.x += dx; l.z += dz; m.placeOn(ship, l); m.vy = 0; adv(0.05); };
    const spawn = (n, dz, dx = 0) => { const m = battle.spawnMarine(n, 'deck'); made.push(m); place(m, dz, dx); m.ai.think = 0; return m; };
    clearDeck(); const gunner = spawn(foe, 0, 40); gunner.ai = null; gunner.ctl.fire = false; gunner.invuln = world.t + 1e6; gunner.setShield('');
    // shot(angle from his front, height): one round aimed at that height of the player from 9 m; -> damage it did. (The
    // ship he stands on is of his own side, and its hit box reaches above the deck: it is set aside for the round, or the
    // ship would take every round fired at him by the other side.)
    const shot = (ang, y, x = 0) => { u.invuln = 0; u.hp = u.maxHp; const f = facing(), a = player.yaw + ang, dir = new V3(Math.sin(a), 0, Math.cos(a)), rt = new V3(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
      const from = u.pos.clone().addScaledVector(dir, -9).addScaledVector(rt, x); from.y = u.pos.y + y; gunner.w.def.spread = 0; const top = ship.box.y1; ship.box.y1 = ship.box.y0 - 1; weapons.fireGun(gunner, gunner.w.def, from, dir, null, false); adv(0.15); ship.box.y1 = top; const dmg = u.maxHp - u.hp; u.hp = u.maxHp; u.invuln = world.t + 1e6; return dmg; };
    const h0 = u.shield.hits, fr = [0.15, 0.9, 1.3, 1.72].map((y) => shot(0, y));
    ok('the Heavy stops real rounds from the front, head to toe', fr.every((d) => d === 0) && u.shield.hits === h0 + 4, fr.join() + ', marks ' + u.shield.marks.length);
    const bk = shot(Math.PI, 1.2), sd = shot(Math.PI / 2, 1.2);
    ok('...but not from behind, and not from the side', bk > 0 && sd > 0, `${r2(bk)} from behind, ${r2(sd)} from the side`);
    // An explosion in front: it hurts, and it shoves him back. (Tried facing each way round: where the marine joins the
    // battle there is deck furniture close behind him, which stops a shove as it stops a walk. Measured on the deck, in the
    // ship's own frame: the ship is under way.)
    const yawWas = player.yaw, blasts = [];
    for (let i = 0; i < 4; i++) {
      player.yaw = yawWas + i * Math.PI / 2; adv(0.3);
      u.invuln = 0; u.hp = u.maxHp; const fw = facing(), q0 = u.local.clone(); weapons.blast(u.pos.clone().addScaledVector(fw, 3), 9, 50, { type: 'shell', key: 'test', name: 'test' }, gunner);
      const hurt = u.maxHp - u.hp, sv = Math.hypot(u.kx, u.kz), away = -(u.kx * fw.x + u.kz * fw.z) / (sv || 1); u.hp = u.maxHp; u.invuln = world.t + 1e6; adv(0.8);
      const moved = u.local.clone().sub(q0), sy = Math.sin(-ship.yaw), cy = Math.cos(-ship.yaw);
      blasts.push({ hurt, sv, away, back: -(moved.x * (fw.x * cy + fw.z * sy) + moved.z * (-fw.x * sy + fw.z * cy)) });
    }
    player.yaw = yawWas; adv(0.3);
    ok('an explosion still hurts behind the raised Heavy', blasts.every((b) => b.hurt > 5), blasts.map((b) => r2(b.hurt)).join());
    ok('...and shoves him straight back', blasts.every((b) => b.sv > 1 && b.away > 0.95) && blasts.some((b) => b.back > 0.3), blasts.map((b) => `${r2(b.sv)} m/s, ${r2(b.back)} m`).join('; '));
    tap('shield'); adv(0.5); const lowering = !u.shield.want && u.shield.busy && !u.shield.up; input.mlmb = true; adv(0.4); input.mlmb = false; const noFire = u.shots === sh0;
    const open = shot(0, 1.2);
    let tDown = 1.05; while (u.shield.k > 0 && tDown < 6) { adv(0.05); tDown += 0.05; }
    ok('putting it away takes 3.5 s, with no cover and no firing meanwhile', lowering && noFire && open > 0 && Math.abs(tDown - 3.5) < 0.25, `${r2(tDown)} s, a round did ${r2(open)}`); draw(0.2);
    player.pitch = 1.1; adv(0.2); input.mlmb = true; adv(0.6); input.mlmb = false; player.pitch = 0; adv(0.2);   // (aimed at the sky: the trigger is held while a friend is under the reticle)
    ok('away: the HUD ring is gone and the gun fires again', hud.hidden && u.shots > sh0, `ring hidden ${hud.hidden}, ${u.shots - sh0} rounds (gun ${u.slot}, magazine ${u.mag}, reloading ${r2(u.reloadT)}, k ${u.shield.k}, swimming ${u.swim}, alive ${u.alive}, trigger ${player.lmb})`);
    // ---- the Tactical ----
    u.setShield('tactical'); adv(0.3); u.selKey = 'main'; adv(0.5); const hipFree = (u.ads = 0, u.guns[1].st.hip);
    tap('shield'); let tT = 0.05; while (!u.shield.up && tT < 3) { adv(0.05); tT += 0.05; }
    ok('the Tactical is quick to raise, and the pistol comes out with it', u.shield.up && tT <= T.up + 0.2 && u.slot === 1, `${r2(tT)} s, slot ${u.slot}`); adv(0.5); draw(0.4);
    const s1 = u.shots; player.pitch = 1.1; adv(0.2); input.mlmb = true; adv(0.1); input.mlmb = false; adv(0.3); input.mlmb = true; adv(0.1); input.mlmb = false; adv(0.3); player.pitch = 0;
    ok('pistol only: it fires from behind the Tactical', u.shots > s1 && u.w === u.guns[1], u.shots - s1);
    adv(0.6); const hipS = u.spread() * 1000 / (1 + A.HANDLING.moveSpread * u.moving * (u.grounded ? 1 : 2));   // (standing still it is the bare figure; any movement is taken out)
    ok('hip fire behind it scatters wider', Math.abs(hipS / hipFree - T.hip) < 0.12, `${r2(hipS)} against ${r2(hipFree)} (moving ${r2(u.moving)})`);
    input.act('run', true); input.act('throttleUp', true); adv(0.5); const ranT = u.ctl.run; input.act('run', false); input.act('throttleUp', false); adv(0.3); ok('no sprint behind the Tactical', ranT === false);
    const st3 = [shot(0, 1.3), shot(0, 1.72), shot(0, 0.35)];
    ok('standing: chest and head covered, legs open', st3[0] === 0 && st3[1] === 0 && st3[2] > 0, st3.map(r2).join());
    input.mrmb = true; adv(0.15); const mid = u.shield.aim; adv(0.35); const full = u.shield.aim; draw(0.3);
    ok('aiming is the lean over the corner: about 0.3 s, smooth', mid > 0.15 && mid < 0.85 && full > 0.98, `${r2(mid)} at 0.15 s, ${r2(full)} at 0.5 s`);
    const aimS = u.spread() * 1000, hd = shot(0, 1.74, 0.03), ch = shot(0, 1.2);
    ok('aiming: accurate, the head open to fire, the chest still covered', aimS < hipS * 0.6 && hd > 0 && ch === 0, `scatter ${r2(aimS)}, head ${r2(hd)}, chest ${ch}`);
    input.mrmb = false; adv(0.6);
    input.act('crouch', true); adv(0.5); const crT = u.ctl.crouch, cs = [shot(0, 0.3), shot(0, 0.7), shot(0, 1.1)]; input.act('crouch', false); adv(0.4);
    ok('crouch is allowed, and crouched the whole body is covered', crT === true && cs.every((d) => d === 0), cs.join());
    u.setShield('tactical'); u.toggleShield(true); adv(T.up + 0.3);   // (a fresh one: the rounds above have marked the first)
    for (let i = 0; i < 4; i++) u.shieldStruck((i - 1.5) * 0.06, T.win.y); const st1 = u.shield.stage; for (let i = 0; i < 10; i++) u.shieldStruck((i % 5 - 2) * 0.05, T.win.y + (i % 3 - 1) * 0.04); const st2 = u.shield.stage; for (let i = 0; i < 40; i++) u.shieldStruck(0.2, 0.4); draw(0.2);
    ok('the window cracks under fire, stage by stage; marks build up to a limit', st1 === 1 && st2 === 3 && u.shield.marks.length === T.marks && u.shield.glassHits === 14, `stage ${st1} then ${st2}, ${u.shield.marks.length} marks`);
    ok('...and the cracked window still stops a round', shot(0, T.stand + T.win.y) === 0);
    tap('weapon1'); let tB = 0.05; while (u.shield.k > 0 && tB < 3) { adv(0.05); tB += 0.05; } adv(0.5);
    ok('asking for the main gun puts the Tactical away, then the main gun is in hand', u.shield.k === 0 && !u.shield.want && u.slot === 0 && tB <= T.down + 0.2, `${r2(tB)} s, slot ${u.slot}`);
    // ---- computer-controlled marines ----
    let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let n = 0, nh = 0; for (let i = 0; i < 3000; i++) { const c = loadout.crew(foe, rnd); if (c.shield) { n++; if (c.shield === 'heavy') nh++; } }
    ok('about the configured share of them carries a shield', Math.abs(n / 3000 - A.SHIELD_AI.share) < 0.03 && Math.abs(nh / n - A.SHIELD_AI.heavy) < 0.08, `${r2(n / 30)}% carry one, ${r2(nh / n * 100)}% of those the Heavy`);
    // (fair both ways) the player's rounds against a computer-controlled marine's raised Heavy: stopped from the front, not from behind
    clearDeck(); u.setShield(''); adv(0.3);
    const aimAt = (m, y = 1.2) => { player.yaw = Math.atan2(-(m.pos.x - u.pos.x), -(m.pos.z - u.pos.z)); player.pitch = Math.atan2(m.pos.y + y - (u.pos.y + 1.68), u.pos.distanceTo(m.pos)); };
    const dir = u.local.z > 0 ? -1 : 1, e1 = spawn(foe, dir * 14); e1.ai = null; e1.ctl.fire = false; e1.invuln = 0; e1.setShield('heavy'); e1.look = Math.atan2(-(u.pos.x - e1.pos.x), -(u.pos.z - e1.pos.z)); e1.toggleShield(true); adv(3.8);
    // (what the PLAYER'S rounds did is what counts: his side's own marines and gun crews may be shooting too, from other sides)
    const pd1 = e1.playerDmg || 0; input.mrmb = true; adv(0.5); for (let i = 0; i < 25; i++) { aimAt(e1); input.mlmb = true; adv(0.1); } input.mlmb = false; input.mrmb = false; adv(0.3);
    ok('a computer-controlled marine\'s shield stops the player\'s rounds', e1.shield.up && e1.alive && (e1.playerDmg || 0) === pd1 && e1.shield.hits >= 5, `${e1.shield.hits} rounds on the slab, harm done by the player ${r2((e1.playerDmg || 0) - pd1)}`);
    e1.look += Math.PI; adv(0.3); u.reload(); adv(3); input.mrmb = true; adv(0.5); for (let i = 0; i < 40 && e1.alive; i++) { aimAt(e1); input.mlmb = true; adv(0.1); } input.mlmb = false; input.mrmb = false; adv(0.3);
    ok('...and the same marine, turned round, is hit', (e1.playerDmg || 0) > pd1, `harm done by the player ${r2((e1.playerDmg || 0) - pd1)}` + (e1.alive ? '' : ', down'));
    // their own judgement: a Tactical carrier raises it for an enemy near by and fights with the pistol
    clearDeck(); u.invuln = world.t + 1e6; const e2 = spawn(foe, dir * 16); e2.setShield('tactical'); e2.invuln = world.t + 1e6; e2.ai.think = 0; let tr = 0; while (!(e2.shield.up && e2.slot === 1) && tr < 6) { adv(0.2); tr += 0.2; }
    const sh2 = e2.shots; adv(4);
    ok('a carrier of the Tactical raises it for an enemy near by and fights on with the pistol', e2.shield.up && e2.slot === 1 && e2.shots > sh2 && e2.w === e2.guns[1], `up after ${r2(tr)} s, ${e2.shots - sh2} pistol rounds`);
    const e3 = spawn(foe, dir * 18, 3); e3.setShield('heavy'); e3.invuln = 0; e3.ai.think = 0; e2.invuln = 0; world.remove(e2); e2.alive = false; adv(1.5); const quiet = e3.shield.want;
    e3.look = Math.atan2(-(u.pos.x - e3.pos.x), -(u.pos.z - e3.pos.z)); e3.damage(1, u, e3.pos, u.w.def); e3.ai.think = 0; adv(0.4); const under = e3.shield.want; e3.invuln = world.t + 1e6; adv(4.2);
    ok('a carrier of the Heavy raises it when rounds come in from the front (not before)', quiet === false && under === true && e3.shield.up, `${quiet} -> ${under}`);
    const hits0 = e3.shield.hits; e3.invuln = 0; const pd3 = e3.playerDmg || 0; input.mrmb = true; adv(0.4); for (let i = 0; i < 12; i++) { aimAt(e3); input.mlmb = true; adv(0.1); } input.mlmb = false; input.mrmb = false;
    ok('...and it then stops the player\'s rounds', e3.shield.hits > hits0 && (e3.playerDmg || 0) === pd3, `${e3.shield.hits - hits0} stopped, harm done by the player ${r2((e3.playerDmg || 0) - pd3)}`);
  } catch (e) { ok('the check ran to the end', false, e.stack || e.message); }
  finally {
    for (const m of made) if (m.alive) { world.remove(m); m.alive = false; }
    for (const a of ['shield', 'crouch', 'run', 'throttleUp', 'jump']) input.act(a, false); input.mlmb = false; input.mrmb = false; player.pitch = 0;
    if (realLs === null) localStorage.removeItem('steelTide.save.v1'); else localStorage.setItem('steelTide.save.v1', realLs);
    save.data = JSON.parse(real); loadout.died();
    if (player.unit && player.unit.kind === 'soldier' && player.unit.alive) { player.unit.hp = player.unit.maxHp; player.unit.setLoadout(loadout.carry(player.unit.nation)); app.advance(0.3); }
    ok('the real save is back as it was', localStorage.getItem('steelTide.save.v1') === realLs && JSON.stringify(save.data) === real);
  }
  return done();
}
