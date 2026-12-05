// Touch controls check: plays each unit type with made-up touch pointers and asserts on the game's own state (never on
// looks). Run on a ?devtest page at a phone size:
//   const m = await import('./tools/tests/touchcheck.js'); await m.unit('fighter', 'aethia')   -> [[check, 'pass' | 'FAIL', detail], ...]
//   await m.all('aethia')                                                                       -> { type: { pass, fail: [...] } }
//   await m.buyable('extro')                                                                    -> the nation's buyable guns by touch (see below)
// The pointers are PointerEvents with pointerType 'touch' (see js/ui/touchdev.js), so the same code runs as for a finger.
export const TYPES = ['patrol', 'corvette', 'battlecruiser', 'carrier', 'superdestroyer', 'reconsub', 'attacksub', 'fighter', 'bomber', 'recon', 'transport', 'attackheli', 'marine'];

export async function unit(type, nation = 'aethia', opts = {}) {
  const S = window.__steelTide, { app, player, input, world, touch } = S, T = S.dev.touch, out = [];
  const ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
  const adv = (s) => app.advance(s), u = () => player.unit, shown = (id) => { const r = touch.rect(id); return !!r && !r.hidden; };
  const r2 = (v) => Math.round(v * 100) / 100;
  if (app.state === 'paused') app.resume();
  app.play(nation, type, opts); adv(0.5);
  if (!u() || u().type !== type) { ok('spawn', false, u() ? u().type : 'none'); return out; }
  u().invuln = world.t + 600; // the check must not be shot out from under itself
  const kind = u().kind;
  ok('controls shown for the class', touch.state.shown && touch.state.klass === kind, touch.state.klass);

  // ---- every unit: look, camera, score sheet, pause, a finger that is cancelled ----
  const lookTest = () => {
    if (kind === 'heli') { const y0 = u().yaw; for (let i = 0; i < 12; i++) { const p = T.look(30, 0, true); adv(0.05); T.up(p); } ok('look-drag turns the nose (right)', Math.sin(u().yaw - y0) < -0.02, r2(Math.sin(u().yaw - y0))); return; }
    const jetFly = kind === 'jet' && u().state === 'fly', y0 = jetFly ? player.lookYaw : player.yaw, p0 = jetFly ? player.lookPitch : player.pitch;
    T.look(90, -40); adv(0.1);
    const y1 = jetFly ? player.lookYaw : player.yaw, p1 = jetFly ? player.lookPitch : player.pitch;
    if (kind === 'jet' && !jetFly) { ok('look-drag (on deck the view is fixed)', true, 'n/a'); return; }
    ok('look-drag right turns the view right', Math.sin(y1 - y0) < -0.05, r2(y1 - y0)); ok('look-drag up tilts the view up', p1 > p0 + 0.03, r2(p1 - p0));
  };
  const common = () => {
    if (shown('camera')) { const m0 = player.mode; T.tap('camera'); adv(0.1); ok('VIEW changes the camera', player.mode !== m0, m0 + ' -> ' + player.mode); T.tap('camera'); adv(0.1); if (player.mode !== m0) { T.tap('camera'); adv(0.1); } }
    T.tap('map'); adv(0.2); const open = !document.getElementById('h-map').hidden; T.tap('map'); adv(0.2); ok('SCORE opens and closes the score sheet', open && document.getElementById('h-map').hidden);
    const f = shown('fire') ? T.down('fire') : 0; if (f) { adv(0.05); const held = input.tlmb; T.cancel(f); ok('a cancelled finger lets go of FIRE', held && !input.tlmb); }
    // three fingers at once: joystick, look and the trigger
    if (shown('fire')) { const a = T.stick(0.6, 0.6), b = T.look(20, 0, true), c = T.down('fire'); adv(0.05); const all = input.stickOn && input.tlmb && touch.state.fingers === 3; T.up(a); T.up(b); T.up(c); adv(0.05); ok('joystick + look + FIRE together', all && !input.stickOn && !input.tlmb && touch.state.fingers === 0, touch.state.fingers); }
    T.tap('pause'); adv(0.1); const paused = app.state === 'paused'; if (paused) app.resume(); adv(0.1); ok('pause button pauses', paused && app.state === 'battle', app.state);
  };
  const weaponSwitch = () => {
    const keys = player.keys || []; if (keys.length < 2) { ok('WEAPON (one weapon or none: hidden)', !shown('weapon'), keys.join(',') || 'none'); return; }
    const k0 = u().selKey; T.tap('weapon'); adv(0.1); ok('WEAPON takes the next weapon', u().selKey !== k0, k0 + ' -> ' + u().selKey);
  };
  const ads = () => { if (!shown('ads')) return; T.tap('ads'); adv(0.6); const z = player.zoom; T.tap('ads'); adv(0.6); ok('AIM zooms in, and out again', z > 0.6 && player.zoom < 0.3, r2(z) + ' / ' + r2(player.zoom)); };

  if (kind === 'ship' || kind === 'sub') {
    if (kind === 'sub' && u().dockedTo) { ok('USE casts off from the dock', shown('use')); T.tap('use'); adv(0.3); ok('exit: the submarine leaves the dock', !u().dockedTo); adv(14); }
    let p = T.stick(-1, 0); adv(0.4); ok('joystick left: rudder to port', u().ctl.rudder > 0.5, r2(u().ctl.rudder)); T.up(p); adv(0.1); ok('joystick released: rudder amidships', u().ctl.rudder === 0);
    u().ctl.throttle = 0; p = T.stick(0, 1); adv(1); T.up(p); adv(0.2); ok('joystick up: throttle ahead, and it stays', u().ctl.throttle > 0.3, r2(u().ctl.throttle));
    if (kind === 'ship') {
      const t0 = u().ctl.throttle; p = T.down('thrDown'); adv(0.5); T.up(p); const t1 = u().ctl.throttle; p = T.down('thrUp'); adv(0.8); T.up(p);
      ok('ASTERN lowers and AHEAD raises the throttle', t1 < t0 - 0.2 && u().ctl.throttle > t1 + 0.3, [r2(t0), r2(t1), r2(u().ctl.throttle)].join(' / '));
      const keys = player.keys || [];
      if (keys.length > 1) { T.tap('g2'); adv(0.1); const a = u().selKey === keys[1]; T.tap('g1'); adv(0.1); ok('turret group buttons pick their group', a && u().selKey === keys[0], keys.join(',')); }
      else ok('turret groups (one group: hidden)', !shown('g1') && !shown('g2'), keys.join(','));
      p = T.down('fire'); adv(0.3); const firing = u().firing; T.up(p); adv(0.1); ok('FIRE held fires the guns, released stops', firing && !u().firing);
      if (u().docked) { ok('SUB button shows with a submarine docked', shown('launchSub')); T.tap('launchSub'); adv(0.3); const inSub = u().kind === 'sub'; adv(1); const back = shown('returnShip'); if (back) { T.tap('returnShip'); adv(0.3); } ok('enter / exit: board the docked sub, and back to the ship', inSub && back && u().kind === 'ship', u().kind); }
      else ok('enter / exit (no submarine aboard: nothing to board)', !shown('launchSub'), 'n/a');
    } else {
      const d0 = u().depthT; p = T.down('dive'); adv(1.5); T.up(p); const d1 = u().depthT; p = T.down('rise'); adv(0.7); T.up(p);
      ok('DIVE goes deeper, SURFACE comes up', d1 > d0 + 5 && u().depthT < d1 - 2, [r2(d0), r2(d1), r2(u().depthT)].join(' / '));
      const dp = u().depth; T.tap('periscope'); adv(0.2); ok('SCOPE raises the periscope (and orders periscope depth from too shallow or too deep)', u().scope === true && (dp >= 6 && dp <= 20 ? true : Math.abs(u().depthT - 13) < 0.5), r2(dp) + ' m, order ' + r2(u().depthT));
      T.tap('ping'); adv(0.2); ok('PING sends an active sonar ping', u().pingT > world.t, r2(u().pingT - world.t));
      if (u().tubes) { u().depthT = 5; adv(6); const n0 = u().tubes.ready; T.tap('fire'); adv(0.3); ok('TORPEDO fires a torpedo', u().tubes.ready === n0 - 1, n0 + ' -> ' + u().tubes.ready); }
      else ok('TORPEDO (no tubes: hidden)', !shown('fire'));
    }
    lookTest(); weaponSwitch(); ads(); common();
  } else if (kind === 'jet') {
    T.slide('thr', 0.98); adv(0.2); const t = u().ctl.throttle; adv(2.5);
    ok('throttle slider to the top launches from the catapult', t >= 0.99 && u().state !== 'deck', u().state);
    adv(7); ok('airborne', u().state === 'fly' && u().pos.y > 20, r2(u().pos.y));
    let p = T.stick(0, 1); adv(0.6); const down = u().ctl.pitch; T.up(p); p = T.stick(0, -1); adv(0.9); const up = u().ctl.pitch; T.up(p);
    ok('joystick up: nose down; joystick down: nose up', down < -0.2 && up > 0.2, r2(down) + ' / ' + r2(up));
    p = T.stick(1, 0); adv(0.15); const roll = u().ctl.roll; adv(0.45); const jt = player.jt; T.up(p); adv(1.5); ok('joystick right: banks right (then holds the bank)', roll > 0.2 && jt > 0.5, r2(roll) + ' / ' + r2(jt));
    T.slide('thr', 0.43); adv(0.1); ok('throttle slider sets the throttle', Math.abs(u().ctl.throttle - 0.5) < 0.06, r2(u().ctl.throttle)); T.slide('thr', 0.8); adv(0.1);
    const g0 = u().gearDown; T.tap('gear'); adv(0.1); ok('GEAR works the landing gear', u().gearDown !== g0, g0 + ' -> ' + u().gearDown); if (u().gearDown) { T.tap('gear'); adv(0.1); }
    const f0 = u().flares; T.tap('flares'); adv(0.2); ok('FLARES drops flares', u().flares < f0, f0 + ' -> ' + u().flares);
    const keys = player.keys || [];
    if (shown('lock')) { u().selKey = keys[0]; T.tap('lock'); adv(0.1); ok('LOCK takes a guided missile in hand', S.dev && /missile/.test((u().fw[u().selKey] || {}).def ? u().fw[u().selKey].def.type : ''), u().selKey); }
    else ok('LOCK (no missiles: hidden)', !keys.some((k) => u().fw[k] && u().fw[k].def.type === 'missile'), keys.join(',') || 'none');
    weaponSwitch();
    if (keys.length) { u().selKey = keys[0]; const w = u().fw[keys[0]], a0 = w.ammo; p = T.down('fire'); adv(0.6); T.up(p); adv(0.1); ok('FIRE fires the weapon in hand', w.ammo < a0, keys[0] + ' ' + a0 + ' -> ' + w.ammo); }
    else ok('FIRE (unarmed: hidden)', !shown('fire'));
    if (u().def.cloak) { T.tap('cloak'); adv(0.2); ok('CLOAK switches the cloak on', u().cloaked === true); } else ok('CLOAK (none: hidden)', !shown('cloak'));
    lookTest(); ads(); common();
    ok('enter / exit (planes are not left in flight: TAXI shows on the deck after landing)', true, 'n/a');
  } else if (kind === 'heli') {
    if (u().pilot && shown('use')) { T.tap('use'); adv(0.5); const out1 = u().kind === 'soldier'; adv(0.5); const can = shown('use'); if (can) { T.tap('use'); adv(0.5); } ok('enter / exit: get out, and back in to fly', out1 && can && u().kind === 'heli', u().kind); }
    else ok('enter / exit (taken from the unit list there is no marine aboard to get out, as with the E key)', !u().pilot && !shown('use'), 'n/a');
    T.slide('coll', 0.97); adv(0.2); const c = u().ctl.collective; adv(7);
    ok('collective slider up: spins up and lifts off', c > 0.8 && u().state === 'fly', u().state + ' ' + r2(u().pos.y));
    T.slide('coll', 0.5); adv(0.3); ok('collective slider in the middle: holds height', u().ctl.collective === 0, r2(u().ctl.collective));
    let p = T.stick(0, 1); adv(0.5); const fwd = u().ctl.pitch; T.up(p); adv(1.2); ok('joystick up: tilts forward; released: levels out', fwd > 0.5 && Math.abs(u().ctl.pitch) < 0.1, r2(fwd) + ' / ' + r2(u().ctl.pitch));
    p = T.stick(1, 0); adv(0.5); const roll = u().ctl.roll; T.up(p); adv(1); ok('joystick right: rolls right', roll > 0.5, r2(roll));
    lookTest();
    const f0 = u().flares; T.tap('flares'); adv(0.2); ok('FLARES drops flares', u().flares < f0, f0 + ' -> ' + u().flares);
    weaponSwitch();
    const keys = player.keys || [];
    if (keys.includes('chin')) { u().selKey = 'chin'; adv(0.1); p = T.down('fire'); adv(0.5); const firing = u().firing; T.up(p); adv(0.1); ok('FIRE held fires the chin gun, released stops', firing === true && !u().firing); }
    else ok('FIRE (unarmed: hidden)', !shown('fire'));
    ads(); common();
  } else {
    const p0 = u().pos.clone(); let p = T.stick(0, 1); adv(0.8); const mz = u().ctl.mz; T.up(p); adv(0.1);
    ok('joystick up: walks forward; released: stops', mz > 0.8 && u().pos.distanceTo(p0) > 0.8 && u().ctl.mz === 0, r2(u().pos.distanceTo(p0)) + ' m');
    p = T.stick(1, 0); adv(0.3); const mx = u().ctl.mx; T.up(p); adv(0.1); ok('joystick right: steps right', mx > 0.8, r2(mx));
    T.tap('sprint'); adv(0.2); const run = u().ctl.run; T.tap('sprint'); adv(0.2); ok('SPRINT stays on until tapped again', run === true && u().ctl.run === false);
    T.tap('crouch'); adv(0.2); const cr = u().ctl.crouch; T.tap('crouch'); adv(0.2); ok('CROUCH stays on until tapped again', cr === true && u().ctl.crouch === false);
    const y0 = u().pos.y; T.tap('jump'); adv(0.25); ok('JUMP jumps', u().pos.y > y0 + 0.15 || u().grounded === false, r2(u().pos.y - y0)); adv(1.2);
    player.pitch = 0.5; adv(0.1); const m0 = u().mag; p = T.down('fire'); adv(0.6); T.up(p); adv(0.1); ok('FIRE fires the rifle', u().mag < m0, m0 + ' -> ' + u().mag);
    T.tap('reload'); adv(0.2); ok('RELOAD reloads', u().reloadT > 0, r2(u().reloadT)); adv(3);
    lookTest(); weaponSwitch(); ads();
    // the SHIELD button: there only while a shield is carried; a tap raises it (the Tactical brings the pistol out), a tap puts it away
    { const had = u().shield ? u().shield.id : '', gun0 = u().slot; u().setShield(''); adv(0.3); ok('SHIELD is hidden without a shield', !shown('shield'));
      u().setShield('tactical'); u().selKey = 'main'; adv(0.6); ok('SHIELD shows once the marine carries one', shown('shield'));
      T.tap('shield'); adv(1.2); const up = u().shield.up, slot = u().slot, lit = !!document.querySelector('[data-tb="shield"].on, [data-tb="shield"].lit');
      ok('SHIELD raises the shield', up && slot === 1, `up ${up}, gun ${slot}, lit ${lit}`);
      T.tap('shield'); adv(1.2); ok('SHIELD again puts it away, and the main gun comes back', u().shield.k === 0 && u().slot === 0, `k ${u().shield.k}, gun ${u().slot}`);
      u().setShield(had); u().switchTo(gun0); adv(0.6); }   // (the gun that was in hand is in hand again: the checks below go on from it)
    // the MELEE button: a quick strike from the gun in hand, and back to the gun. With the melee weapon in hand (the third
    // weapon), INSPECT shows, FIRE swings and each tap of AIM is the second attack
    { const gun0 = u().slot, M = u().melee; ok('MELEE shows for a marine on foot; INSPECT shows with a gun in hand too (the gun inspect, item 13)', shown('melee') && shown('inspect'));
      const n0 = M.n; T.tap('melee'); adv(0.3); const quick = M.quick, struck = M.n === n0 + 1; adv(0.9);
      ok('MELEE is a quick strike, and the gun comes back', quick && struck && !M.quick && !M.held && u().slot === gun0, `quick ${quick}, struck ${struck}, gun ${u().slot}`);
      u().switchTo(2); adv(M.cfg.equip + 0.3); const sI = shown('inspect'); if (sI) T.tap('inspect'); adv(0.2); ok('with the melee weapon in hand, INSPECT shows and inspects', sI && M.anim === 'inspect', M.anim);
      const n1 = M.n; p = T.down('fire'); adv(0.45); T.up(p); adv(0.5); ok('FIRE swings it', M.n > n1 && u().shots !== undefined, M.n - n1);
      T.tap('ads'); adv(0.1); const an = M.anim; adv(0.7); T.tap('ads'); adv(0.9); ok('AIM is its second attack (a stab or a chop), not a sight', an === 'second' && player.zoom < 0.05, an);
      u().switchTo(gun0); adv(0.6); }
    // enter / exit: fly the nearest landed helicopter of our side, then get out again
    const ship = u().on, h = ship && world.units.find((x) => x.kind === 'heli' && x.alive && x.nation === u().nation && x.state === 'landed' && x.on === ship && !x.isPlayer);
    if (h) {
      const v = u().local.clone(); ship.toLocal(h.pos, v); v.y = u().local.y; v.x += 6; u().placeOn(ship, v); adv(0.4);
      if (shown('use')) {
        const label = document.querySelector('[data-tb="use"] span').textContent; T.tap('use'); adv(0.5);
        if (u().kind === 'soldier' && u().aboard) { // a transport with its own crew: aboard as a passenger
          ok('enter: ' + label + ' a landed helicopter as a passenger', true); ok('FLY shows for a passenger', shown('takeControls'));
          T.tap('use'); adv(0.5); ok('exit: GET OUT of the helicopter', !u().aboard);
          adv(0.3); if (shown('use')) { T.tap('use'); adv(0.5); T.tap('takeControls'); adv(0.5); ok('FLY takes the controls', u().kind === 'heli', u().kind); }
        } else ok('enter: ' + label + ' a landed helicopter', u().kind === 'heli', u().kind);
        if (u().kind === 'heli') { adv(0.3); const can = shown('use'); if (can) { T.tap('use'); adv(0.5); } ok('exit: GET OUT of the helicopter flown', can && u().kind === 'soldier', u().kind); }
      } else ok('enter / exit', false, 'no USE button beside a landed helicopter: ' + (player.prompt || 'no prompt'));
    } else ok('enter / exit', false, 'no landed helicopter on this ship to try');
    // (after the helicopter, which must be reached before the marine shuttle leaves the deck)
    if (u().kind === 'soldier' && !u().aboard) {
      // the two guns and the flashlight (js/sim/soldier.js): WEAPON went to the sidearm above; LIGHT shows only with a flashlight on the gun in hand
      ok('WEAPON drew the sidearm, with its own magazine', u().selKey === 'side' && u().w === u().guns[1] && u().mag === u().guns[1].st.mag, u().selKey + ' ' + u().mag);
      ok('LIGHT is hidden without a flashlight', !shown('light'));
      { const g = u().guns; u().setLoadout({ main: { id: g[0].id, fit: { under: 'light' } }, side: { id: g[1].id, fit: {} }, ret: 'red' }); adv(0.3); const sh = shown('light'); if (sh) { T.tap('light'); adv(0.2); } const on = u().lightOn; if (sh) { T.tap('light'); adv(0.2); } ok('LIGHT shows with a flashlight fitted, and switches it on and off', sh && on && !u().lightOn); }
    }
    common();
  }
  return out;
}

export async function all(nation = 'aethia', types = TYPES) {
  const res = {};
  for (const t of types) { let rows; try { rows = await unit(t, nation, {}); } catch (e) { rows = [['error', 'FAIL', String(e && e.message)]]; } res[t] = { pass: rows.filter((r) => r[1] === 'pass').length, fail: rows.filter((r) => r[1] !== 'pass').map((r) => r[0] + ' [' + r[2] + ']') }; }
  return res;
}

// The buyable main guns that are built, by touch: a marine handed each of his nation's fires it with FIRE, reloads it with
// RELOAD and brings its sight up with AIM. (Handed for this battle only: the save is not touched.)
//   await m.buyable('extro')   -> [[check, 'pass' | 'FAIL', detail], ...]
export async function buyable(nation = 'aethia') {
  const A = await import('../../js/core/arsenal.js'), S = window.__steelTide, { app, player, world, touch } = S, T = S.dev.touch, out = [];
  const ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]), adv = (s) => app.advance(s), u = () => player.unit, shown = (id) => { const r = touch.rect(id); return !!r && !r.hidden; };
  if (app.state === 'paused') app.resume();
  app.play(nation, 'marine', {}); adv(0.5);
  if (!u() || u().type !== 'marine') { ok('spawn', false, u() ? u().type : 'none'); return out; }
  u().invuln = world.t + 600;
  for (const g of A.gunsFor(nation, 'main').filter((x) => x.price !== 0)) {
    u().setLoadout({ main: { id: g.id, fit: {} }, side: { id: A.defaultGun(nation, 'side').id, fit: {} }, ret: 'red' }); adv(0.8); player.pitch = 0.5; adv(0.1);
    const m0 = u().mag, p = T.down('fire'); adv(0.6); T.up(p); adv(0.1); const m1 = u().mag;
    T.tap('reload'); adv(0.2); const rT = u().reloadT; adv(u().w.st.reload + 0.3); const m2 = u().mag;
    T.tap('ads'); adv(u().w.st.aim + 0.5); const z = player.zoom; T.tap('ads'); adv(0.6);
    ok(`${g.name} by touch: FIRE fires it, RELOAD fills it, AIM brings its sight up`, u().w.id === g.id && shown('fire') && shown('reload') && shown('ads') && m1 < m0 && rT > 0 && m2 === u().w.st.mag && z > 0.9 && player.zoom < 0.3, `${m0} -> ${m1} -> ${m2}, aim ${Math.round(z * 100) / 100}`);
  }
  // the buyable sidearms (the machine pistols): WEAPON draws it, then FIRE (held: it is automatic), RELOAD and AIM
  for (const g of A.gunsFor(nation, 'side').filter((x) => x.price !== 0)) {
    u().setLoadout({ main: { id: A.defaultGun(nation, 'main').id, fit: {} }, side: { id: g.id, fit: {} }, ret: 'red' }); adv(0.8); for (let i = 0; i < 3 && u().selKey !== 'side'; i++) { T.tap('weapon'); adv(0.8); } player.pitch = 0.5; adv(0.1);
    const m0 = u().mag, p = T.down('fire'); adv(0.6); T.up(p); adv(0.1); const m1 = u().mag;
    T.tap('reload'); adv(0.2); const rT = u().reloadT; adv(u().w.st.reload + 0.3); const m2 = u().mag;
    T.tap('ads'); adv(u().w.st.aim + 0.5); const z = player.zoom; T.tap('ads'); adv(0.6);
    ok(`${g.name} by touch: WEAPON draws it, FIRE fires it on automatic, RELOAD fills it, AIM brings its sight up`, u().w.id === g.id && u().selKey === 'side' && shown('weapon') && shown('fire') && shown('reload') && shown('ads') && m0 - m1 >= 3 && rT > 0 && m2 === u().w.st.mag && z > 0.9 && player.zoom < 0.3, `${m0} -> ${m1} -> ${m2}, aim ${Math.round(z * 100) / 100}`);
    for (let i = 0; i < 3 && u().selKey !== 'main'; i++) { T.tap('weapon'); adv(0.8); }
  }
  return out;
}
// Nothing on the HUD may sit under a touch control, and no two controls may overlap: the pairs that do, for the unit in hand.
export function overlaps() {
  const vis = (n) => n && !n.hidden && n.getClientRects().length > 0, box = (n) => n.getBoundingClientRect();
  const hit = (a, b, pad = 0) => a.left < b.right - pad && b.left < a.right - pad && a.top < b.bottom - pad && b.top < a.bottom - pad;
  const ctl = [...document.querySelectorAll('#touch .tb')].filter(vis).map((n) => ({ id: n.dataset.tb, b: box(n) }));
  const hud = ['score', 'radar', 'econ', 'feed', 'status', 'weap', 'prompt', 'warn', 'rinfo', 'promo'].map((k) => document.getElementById('h-' + k)).filter(vis).map((n) => ({ id: n.id, b: box(n) })).filter((h) => h.b.width > 0 && h.b.height > 0);
  const out = [];
  for (const c of ctl) {
    for (const h of hud) if (hit(c.b, h.b, 1)) out.push(c.id + ' x ' + h.id);
    if (c.b.width < 43.5 || c.b.height < 43.5) out.push(c.id + ' is under 44 px: ' + Math.round(c.b.width));
    if (c.b.left < 0 || c.b.top < 0 || c.b.right > innerWidth || c.b.bottom > innerHeight) out.push(c.id + ' is off the screen');
  }
  // (controls are round: two overlap when their centres are closer than their radii allow)
  for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) { const a = ctl[i].b, b = ctl[j].b; if (hit(a, b, 1) && Math.hypot(a.left + a.width / 2 - b.left - b.width / 2, a.top + a.height / 2 - b.top - b.height / 2) < (Math.min(a.width, a.height) + Math.min(b.width, b.height)) / 2 - 1) out.push(ctl[i].id + ' x ' + ctl[j].id); }
  return out;
}
// every unit type at the size the page is at now: the problems per type (an empty list is what is wanted)
export async function layoutAll(nation = 'aethia', types = TYPES) {
  const S = window.__steelTide, res = {};
  for (const t of types) { if (S.app.state === 'paused') S.app.resume(); S.app.play(nation, t, {}); S.app.advance(4.2); const o = overlaps(); if (o.length) res[t] = o; }
  return { size: innerWidth + 'x' + innerHeight, problems: res };
}
