// Steel Tide: boot, the fixed-step core loop, and the game-state flow (menu -> battle -> pause / redeploy -> next battle).
import * as THREE from 'three';
import { gfx } from './gfx/renderer.js';
import { ocean, waveHeight } from './gfx/ocean.js';
import { fx } from './gfx/effects.js';
import { audio } from './audio/audio.js';
import { input } from './core/input.js';
import { save } from './core/save.js';
import { NATIONS, UNITS, VERSION } from './core/config.js';
import { V3, clamp, el } from './core/util.js';
import { world } from './world/world.js';
import { wantedMap } from './world/maps.js';
import { battle } from './world/battle.js';
import { weapons } from './sim/weapons.js';
import { player } from './sim/player.js';
import { crew } from './sim/crewpick.js';
import { wrecks } from './sim/wreck.js';
import { econ, fmtCredits, PAY } from './core/economy.js';
import { ranks, fmtXp } from './core/ranks.js';
import { applyPaint } from './gfx/paint.js';
import { store } from './core/store.js';
import { cosmetics } from './core/cosmetics.js';
import { names } from './core/names.js';
import { devlock } from './core/devlock.js';
import { BUILDERS } from './sim/factory.js';
import { hud } from './ui/hud.js';
import { menus } from './ui/menus.js';
import { intro } from './ui/intro.js';
import { touch } from './ui/touch.js';
import { phone } from './ui/phone.js';
import { loadPeople } from './units/v2/people.js';
import { loadGear } from './units/v2/gear.js';
import { loading, breathe } from './core/loading.js';
import { device, guard, assetTier } from './gfx/perf.js';
import { dropAfterBattle } from './ui/skinsui.js';

const STEP = 1 / 60, _a = new V3(), _b = new V3();
let last = 0, acc = 0, fpsT = 0, fpsN = 0, fpsWatch = 0, orbit = 0, deadT = 0;
let fpview = null;
// how close the player's fight is, for the battle music's high layer (js/audio/music.js, MUSIC_RULES.heat): metres to the
// nearest live enemy, the unit's kind and seconds since it was last hit. Sent four times a second during a battle.
let fightT = 0;
function fightNow() {
  const u = player.unit; if (!u || !u.alive) { audio.fight(Infinity, 'ship', 99); return; }
  const kind = u.kind === 'soldier' ? 'soldier' : u.kind === 'sub' ? 'sub' : u.isAir ? 'air' : 'ship', U = world.units;
  let best = Infinity; for (let i = 0; i < U.length; i++) { const e = U[i]; if (e.alive && e.nation !== u.nation) { const d = e.pos.distanceToSquared(u.pos); if (d < best) best = d; } }
  audio.fight(Math.sqrt(best), kind, world.t - (u.lastHitT ?? -99));
}
import('./sim/v2/fpview.js').then((m) => { fpview = m.fpview; }).catch((e) => console.warn('v2 first-person view not loaded: ' + e.message));
const wakeList = [], shipList = [];

export const app = {
  state: 'boot', // boot | menu | select | battle | paused | dead | over
  fps: 60,
  boot() {
    // the loading bar (js/core/loading.js): the code is in (js/boot.js counted it), the files stage follows the bytes of
    // the people and standard cosmetics files, and each building step below reports itself and lets the bar be drawn
    const txt = el('boot-text'); const prog = (p, t) => loading.set('build', p / 100, t);
    save.load(); names.init(); // (a save without a callsign gets its guest name here: "Sailor" and four digits)
    const canvas = el('game');
    loading.mark('code'); loading.set('scripts', 1, 'Mustering the crew');
    // Blender-built cosmetics: the standard helmet every marine wears is waited for (at most 4 s), so crowds baked at the
    // start of a battle wear it too; the rest load in the background and figures wear the code-built look until they arrive
    // (a phone on a slow connection gets longer: its files are the small ones, and the title screen is worth the wait)
    const people = loadPeople(), gear = loadGear();
    people.then(() => Promise.race([gear, new Promise((r) => setTimeout(r, device.mobile ? 12000 : 4000))])).then(async () => {
      loading.mark('files'); loading.set('files', 1); prog(2, 'Painting hulls'); await breathe();
      try {
        gfx.init(canvas); loading.mark('gfx'); prog(30, 'Filling the sea'); await breathe();
        fx.init(); ocean.init(); weapons.init(); world.buildIslands(); crew.init(); wrecks.init(BUILDERS); world.missiles = weapons.missiles; world.torps = weapons.torps;
        input.init(canvas); hud.init(); menus.init(app); touch.init(app); phone.init(app);
        // Credits: only the player's own kills (and assists where they did a fifth of the damage) pay
        world.onBattleStart = () => econ.startBattle();
        world.onAdd = (u) => { if (!battle.spawning) battle.dressRandom(u); }; // not the unit the player is about to take
        wrecks.paintFn = applyPaint;
        world.onBattleEnd = (won) => { const sum = econ.finish(won); dropAfterBattle(!!(sum && sum.played)); store.refresh(); };   // (and the weekly free skin drop: js/ui/skinsui.js) // with an account: send the result to be checked, then take the server's balance
        if (store.signedIn) store.refresh(); store.wireReports();
        world.onPay = (u, by) => {
          const pu = player.unit; if (!pu || u.nation === world.playerNation || !(this.state === 'battle' || this.state === 'dead')) return null;
          const mine = by && (by === pu || by.isPlayer || (pu.gun && pu.gun.unit === by));
          if (mine) return { mine: true, text: econ.credit(u, 1, pu.type) };
          if ((u.playerDmg || 0) >= u.maxHp * 0.2) return { mine: false, text: econ.credit(u, PAY.assist, pu.type) };
          return null;
        };
        econ.onPop = (t) => hud.pop(t);
        // rank XP: a small "+XP" beside the Credits popup, and the PROMOTED banner for each rank reached in a battle
        econ.onXp = (n) => { if (hud.on) hud.pop(`+${fmtXp(n)} XP`, 'xp'); };
        econ.onPromote = (r) => { if (hud.on) hud.promote(r); };
        { // a save from before ranks: its service record is counted as XP, once
          const old = econ.adoptServiceRecord();
          if (old && old.xp > 0) setTimeout(() => menus.notice(`Ranks have arrived. Your service record counts for ${fmtXp(old.xp)} XP: you start as ${ranks.info.name}.`), 600);
        }
        econ.onCap = () => { world.say(`Infantry pay limit reached (${fmtCredits(PAY.infantryCap)} this battle). Ships and aircraft still pay full. Go after bigger targets!`, 'info'); };
        world.onKill = (u, by) => { battle.onKill(u, by); if (by && by.isPlayer) world.playerKills = (world.playerKills || 0) + 1; if (u.isPlayer || (player.soldier === u && player.unit && player.unit.pilot === u)) {
            // lost the submarine while its ship is still afloat: back aboard the ship instead of the redeploy screen
            const home = u.kind === 'sub' && u === player.unit && u.homeShip && u.homeShip.alive ? u.homeShip : null;
            if (home && this.state === 'battle') { home.ai = null; player.setUnit(home); home.invuln = world.t + 2; world.say(`${u.name || 'The submarine'} is lost. You are back aboard ${home.name}.`, 'bad'); } else this.playerDied(u, by);
          } };
        battle.onEnd = () => this.nextBattle();
        input.onLockChange = (l) => { if (!l && this.state === 'battle') this.pause(); };
        document.addEventListener('visibilitychange', () => { if (document.hidden) { if (this.state === 'battle') this.pause(); audio.suspend(); } else { last = performance.now(); if (this.state !== 'paused') audio.resume(); } });
        addEventListener('keydown', (e) => { if (e.code === 'Escape') { if (this.state === 'battle' && input.noLock) this.pause(); else if (this.state === 'paused') menus.back(); } });
        // the quality guard (js/gfx/perf.js): one small notice the first time it lowers the graphics
        guard.onNotice = () => menus.notice('Graphics lowered to keep the game smooth.', 'Keep quality', () => { save.settings.autoQuality = false; save.write(); guard.reset(); });
        // the small people and cosmetics files are in use and the player has picked a higher quality: the full ones come with a restart
        gfx.onQuality((q, name) => { if (assetTier() && name !== 'mobile' && name !== 'fast' && !this._tierTold && this.state !== 'boot' && !/[?&](devtest|debugtest)\b/.test(location.search)) { this._tierTold = true; menus.notice('Sharper people and uniforms load the next time the game starts.', 'Restart now', () => location.reload()); } });
        loading.mark('world'); prog(40, 'Putting to sea'); await breathe();
        // the longest step is building every model for the first time. Done here one class at a time (the builders keep
        // what they make, so battle.start below only copies), the bar moves through it instead of standing still.
        { const types = Object.keys(BUILDERS), nats = Object.keys(NATIONS); let i = 0; loading.models = {};
          for (const t of types) { const t0 = performance.now(); for (const n of nats) { try { BUILDERS[t](n, 0); BUILDERS[t](n, 1); } catch (e) { console.warn('model ' + t + ': ' + e.message); } }
            loading.models[t] = Math.round(performance.now() - t0); prog(40 + 50 * ++i / types.length, 'Putting to sea'); await breathe(); } }
        loading.mark('models');
        battle.start(save.data.last.nation); world.playerKills = 0;
        loading.mark('fleets'); prog(100, 'Ready'); loading.finish();
        this.state = 'menu'; el('boot').hidden = true;
        // the first launch of a save opens on the story's intro (js/ui/intro.js; never on a test page unless ?intro=1), then the title
        if (intro.wanted()) intro.start(menus, 'title', true); else menus.show('title');
        audio.setVolumes(save.settings.sfx, save.settings.music, save.settings.voice);
        const q = new URLSearchParams(location.search);
        // Ctrl is the plane's throttle-down key and Ctrl+W closes a browser tab: ask before leaving a battle
        addEventListener('beforeunload', (e) => { if (this.state === 'battle' && !input.noLock) { e.preventDefault(); e.returnValue = ''; } });
        if (q.has('devtest') || q.has('debugtest')) import('./debug.js').then((m) => { window.__steelTide.dev = m.dev; import('./ui/touchdev.js').then((t) => { m.dev.touch = t.touchdev; m.dev.uishot = t.uishot; }); });
        // phones and tablets: the "Add to Home Screen" hint on the title screen (js/pwa.js; a PC never loads it)
        if (device.mobile) import('./pwa.js').then((m) => { m.initPwa(() => this.state === 'menu' && !!document.querySelector('#screens [data-go="nation"]')); window.__steelTide.pwa = m.pwa; }).catch(() => {});
        if (q.has('auto')) this.play(q.get('nation') || save.data.last.nation, q.get('auto'), { dock: q.has('dock') });
        last = performance.now(); requestAnimationFrame((t) => this.frame(t));
      } catch (e) { console.error(e); loading.done = true; loading.error = String((e && e.stack) || e); txt.textContent = 'Could not start: ' + e.message; }
    });
  },

  // ---- flow ------------------------------------------------------------------------------------------------------------------
  play(nation, type, opts = {}) {
    // a locked unit cannot be started from the address bar either. Developer checks may: on the local test server with
    // ?devtest, or anywhere once the passcode lock is open (js/core/devlock.js). Never by a flag alone on the live site.
    if (!cosmetics.unlocked(type) && !(devlock.flag && devlock.trusted)) { menus.show('units'); return; }
    audio.init(); audio.resume(); audio.setScene('battle');
    if (world.playerNation !== nation || world.over || !battle.active || world.mapId !== wantedMap()) { battle.start(nation); world.playerKills = 0; hud.clearFeed(); }
    if (player.unit && player.unit.alive && player.unit.isPlayer) battle.releasePlayer(player.unit);
    const u = battle.spawnPlayer(type, opts); player.soldier = null; player.setUnit(u);
    document.documentElement.style.setProperty('--nation', NATIONS[nation].color);
    econ.join(); econ.played(type); if (econ.data.battles < 3 && !econ.b.tipped) { econ.b.tipped = true; world.say('Tip: sinking ships pays more than taking out soldiers.', 'info'); }
    this.state = 'battle'; menus.hide(); hud.show(true); input.lock(); fpsWatch = 7; fpsT = 0; fpsN = 0; acc = 0; guard.settle();
    hud.message(u.def.label.toUpperCase(), `${NATIONS[nation].classes[type]}${u.customName ? ` · "${u.customName}"` : u.name ? ' · ' + u.name : ''}`, 3.5);
  },
  // The battle HUD and the menus are never on screen together: the HUD shows only during a battle (or while the player's
  // unit goes down) with no menu open. Checked every frame and whenever a menu opens or closes, so no path can leave the
  // HUD behind a menu. Showing it again starts it clean (hud.show forgets the previous unit).
  // ('over': the last seconds after a carrier goes down, before the results screen. The HUD stays up, frozen, as before.)
  syncHud() { const live = this.state === 'battle' || this.state === 'dead', on = (live || this.state === 'over') && !menus.open; if (hud.on !== on) hud.show(on); return on && live; },
  // Change unit (from the pause menu): the unit goes back to its own crew at once and fights on while the player chooses
  changeUnit() {
    if (this.state !== 'paused') return;
    const u = player.unit; if (u && u.alive && u.isPlayer) { u.firing = false; battle.releasePlayer(u); }
    this.state = 'select'; input.unlock(); audio.resume(); menus.show('units', { redeploy: true, change: true });
  },
  pause() { if (this.state !== 'battle') return; this.state = 'paused'; input.unlock(); menus.show('pause'); audio.suspend(); },
  resume() { if (this.state !== 'paused') return; this.state = 'battle'; menus.hide(); audio.resume(); input.lock(); last = performance.now(); acc = 0; },
  toMenu() { if (player.unit && player.unit.alive) battle.releasePlayer(player.unit); player.unit = null; world.player = null; this.state = 'menu'; hud.show(false); input.unlock(); audio.resume(); audio.music('menu'); menus.show('title'); },
  playerDied(u, by) {
    if (this.state !== 'battle' && this.state !== 'paused') return;
    save.stats.deaths++; save.write(); deadT = u.isAir ? 5.5 : 3.2; this.state = 'dead'; // long enough to watch the wreck fall
    hud.message(u.kind === 'ship' || u.kind === 'sub' ? 'SHIP LOST' : u.kind === 'soldier' ? 'KILLED IN ACTION' : 'AIRCRAFT LOST', by ? `by ${by.label}` : '', 3);
  },
  redeploy() { this.state = 'select'; input.unlock(); hud.show(false); menus.show('units', { redeploy: true }); },
  nextBattle() {
    const n = world.playerNation; if (this.state === 'menu') { battle.start(n); return; } // the title-screen battle just starts over
    if (player.unit && player.unit.alive) battle.releasePlayer(player.unit); player.unit = null;
    battle.start(n); world.playerKills = 0; hud.clearFeed(); this.state = 'select'; input.unlock(); hud.show(false); menus.show(econ.last && econ.last.played ? 'results' : 'units', { redeploy: true, next: true });
  },
  setFast(on, silent) { save.settings.fast = on; save.settings.fastAsked = true; save.write(); gfx.applyQuality(); menus.syncFast(); if (!silent) audio.play('click'); },

  // test hook: run the simulation forward synchronously (the tab may be throttled while hidden)
  advance(secs) { this.alpha = 1; const n = Math.round(secs / STEP); for (let i = 0; i < n; i++) { if (i % 2 === 0) touch.update(STEP * 2); if (i % 2 === 0 && (this.state === 'battle' || this.state === 'dead')) { player.update(STEP * 2); player.camera(STEP * 2); } if (this.state !== 'paused') this.step(STEP); if (i % 2 === 1) input.endFrame(); if (i % 6 === 5) this.present(STEP * 6, true); } return world.t; },

  // ---- loop ------------------------------------------------------------------------------------------------------------------
  frame(now) {
    requestAnimationFrame((t) => this.frame(t));
    let dt = (now - last) / 1000; last = now; if (dt > 0.1) dt = 0.1; if (dt <= 0) return;
    fpsT += dt; fpsN++; if (fpsT >= 1) { this.fps = fpsN / fpsT; fpsT = 0; fpsN = 0; this.fpsTick(); guard.second(this.fps, this.state === 'battle' && !gfx.lost, gfx.auto); }
    // if the browser refused to give the mouse back (it does for a moment after Esc), fall back to the pause menu
    if (this.state === 'battle' && !input.locked) { this._noLock = (this._noLock || 0) + dt; if (this._noLock > 0.6) { this._noLock = 0; this.pause(); } } else this._noLock = 0;
    const sim = this.state !== 'paused' && this.state !== 'boot';
    touch.update(dt); // the touch controls feed the same input the keyboard and mouse do, so they go first (and are put away when paused)
    if (sim) {
      if (this.state === 'battle' || this.state === 'dead') player.update(dt);
      acc += dt; let n = 0;
      while (acc >= STEP && n < 4) { this.step(STEP); acc -= STEP; n++; }
      if (n === 4) acc = 0;
      this.alpha = acc / STEP;
      if (this.state === 'dead') { deadT -= dt; if (deadT <= 0) { if (battle.active) this.redeploy(); else this.state = 'over'; } }
    }
    audio.setScene(this.state === 'battle' || this.state === 'dead' ? 'battle' : 'menu');
    if ((this.state === 'battle' || this.state === 'dead') && (fightT -= dt) <= 0) { fightT = 0.25; fightNow(); }
    this.syncHud();
    const showroom = menus.showroomActive && (this.state === 'select' || this.state === 'menu'); audio.ambience(showroom);
    if (showroom) { menus.renderShowroom(dt); input.endFrame(); return; } // the battle above still ran; it is just not drawn or heard
    this.present(dt, sim);
    input.endFrame();
  },
  step(dt) {
    world.t += dt;
    const U = world.units;
    for (let i = U.length - 1; i >= 0; i--) U[i].keepPose();
    for (let i = U.length - 1; i >= 0; i--) { const u = U[i]; if (u) u.update(dt); }
    weapons.update(dt); world.updateDetection(dt); battle.update(dt);
  },
  present(dt, sim, keepCam) {
    const cam = gfx.camera, pu = player.unit, U = world.units, al = this.alpha;
    for (let i = 0; i < U.length; i++) U[i].pushRender(al); // draw between physics steps, see Unit.pushRender
    if (keepCam) { /* a developer check has placed the camera */ }
    else if ((this.state === 'battle' || this.state === 'dead' || this.state === 'paused') && pu) { if (sim) player.camera(dt); }
    else this.attractCamera(dt);
    // sync transforms, LOD, wakes
    shipList.length = 0; const cp = cam.position;
    for (const u of world.units) {
      u.sync(); u.updateLod(cp);
      if ((u.kind === 'ship' || u.kind === 'sub') && u.camDist < 9000 && !(u.kind === 'sub' && u.depth > 6) && u.sunk < u.dims.draft + 4) shipList.push(u);
    }
    shipList.sort((a, b) => a.camDist - b.camDist);
    // wakes and hull foam for the nearest ships (objects are reused: nothing is created per frame)
    wakeList.length = Math.min(shipList.length, 16);
    for (let k = 0; k < wakeList.length; k++) { const u = shipList[k], o = wakeList[k] || (wakeList[k] = {}), spd = clamp(Math.abs(u.speed) / u.def.speed, 0, 1); o.x = u.pos.x; o.z = u.pos.z; o.fx = -Math.sin(u.yaw); o.fz = -Math.cos(u.yaw); o.hl = u.dims.length / 2; o.hb = Math.min(u.dims.beam / 2, u.dims.length * 0.075); o.spd = u.alive ? spd : 0.15; o.wake = u.dims.length * 2.6 * spd; }
    ocean.setShips(wakeList);
    // a camera inside a ship is dry even below the waterline, and the sea is not drawn through the rooms down there
    let holeShip = null; for (const u of U) if (u.interiorOn) { holeShip = u; break; }
    ocean.setHole(holeShip, holeShip && holeShip.model.interior.hole);
    const wy = waveHeight(cp.x, cp.z), under = holeShip && world.insideShip(cp) ? 0 : wy - cp.y;
    gfx.setUnderwater(under > 0.05 ? under : 0); audio.setUnderwater(under > 0.05);
    ocean.update(sim ? dt : 0, cam); world.drawIslands(cam, sim ? dt : 0);
    if (sim) { fx.update(dt); wrecks.update(dt, cp); crew.update(dt, cp); if (under > 0.05 && Math.random() < 0.3) { cam.getWorldDirection(_a); _b.copy(cp).addScaledVector(_a, 6 + Math.random() * 14); _b.x += (Math.random() - 0.5) * 16; _b.y += (Math.random() - 0.5) * 8; _b.z += (Math.random() - 0.5) * 16; fx.bubbles(_b, 0.6); } }
    const focus = pu && this.state !== 'menu' && this.state !== 'select' ? (pu.kind === 'soldier' && pu.on ? pu.on : pu) : world.carriers[world.playerNation];
    if (focus) gfx.focusShadow(pu && pu.kind === 'soldier' ? pu.pos : focus.pos, focus.dims ? Math.max(focus.dims.length * 0.62, 40) : 60);
    this.audioScene(dt, cam);
    if (this.syncHud()) hud.update(dt);
    if (fpview) fpview.update(sim ? dt : 0, player, gfx);
    // (what the screen effects need: how far the sight is up, the ship underfoot for the wet deck, whether the camera is indoors)
    gfx.aim = fpview && !keepCam && pu && pu.kind === 'soldier' && pu.hideBody ? fpview.state.ads : 0; gfx.deck = pu && pu.kind === 'soldier' && pu.on ? pu.on.root || null : null;
    gfx.indoors = !!(holeShip && world.insideShip(cp));
    gfx.render();
    if (fpview && !keepCam) fpview.render(gfx); // not over a developer view
    gfx.finish(); // grain and vignette, over the gun too
    for (let i = 0; i < U.length; i++) U[i].popRender();
  },
  attractCamera(dt) {
    const cv = world.carriers[world.playerNation] || world.units[0]; if (!cv) return; orbit += dt * 0.035;
    const cam = gfx.camera, r = 430;
    cam.position.set(cv.pos.x + Math.cos(orbit) * r, 62 + Math.sin(orbit * 0.7) * 22, cv.pos.z + Math.sin(orbit) * r);
    _a.copy(cv.pos); _a.y += 24; cam.lookAt(_a);
    if (cam.fov !== 55) { cam.fov = 55; cam.near = 0.5; cam.updateProjectionMatrix(); }
  },
  audioScene(dt, cam) {
    if (!audio.ready) return;
    cam.getWorldDirection(_a); audio.setListener(cam.position, _a);
    const pu = player.unit, veh = pu && pu.kind === 'soldier' && pu.aboard ? pu.aboard : pu, battleOn = this.state === 'battle' || this.state === 'dead';
    audio.setLoop('sea', gfx.underwater ? 'underwater' : 'sea', { vol: gfx.underwater ? 0.5 : cam.position.y < 150 ? 0.35 : 0.12 });
    if (battleOn && veh && veh.alive) {
      if (veh.kind === 'ship') audio.setLoop('p', 'shipEngine', { vol: 0.35 + Math.abs(veh.throttle) * 0.4, pitch: 0.7 + Math.abs(veh.throttle) * 0.7 });
      else if (veh.kind === 'sub') audio.setLoop('p', 'subHum', { vol: 0.3 + Math.abs(veh.throttle) * 0.3, pitch: 0.8 + Math.abs(veh.throttle) * 0.5 });
      else if (veh.kind === 'jet') { audio.setLoop('p', 'jet', { vol: 0.35 + veh.throttle * 0.5, pitch: 0.6 + veh.throttle * 0.8 }); if (veh.abOn) audio.setLoop('pab', 'afterburner', { vol: 0.8 }); if (veh.state === 'fly') audio.setLoop('pw', 'wind', { vol: clamp(veh.speed / 500, 0, 0.6) }); }
      else if (veh.kind === 'heli') audio.setLoop('p', 'rotor', { vol: veh.rpm * 0.9, pitch: 0.4 + veh.rpm * 0.6 });
    }
    // the nearest few other engines around the camera
    let n = 0;
    for (const u of world.units) {
      if (u === veh || !u.alive || u.kind === 'soldier' || u.camDist > 2500 || n >= 4) continue;
      const id = 'u' + u.id;
      if (u.kind === 'jet' && u.state !== 'deck') { audio.setLoop(id, 'jet', { vol: 0.9, pitch: 1 + clamp(u.speed / 400, 0, 1) * 0.5, pos: u.pos }); n++; }
      else if (u.kind === 'heli' && u.rpm > 0.2) { audio.setLoop(id, 'rotor', { vol: u.rpm, pitch: 1, pos: u.pos }); n++; }
      else if (u.kind === 'ship' && u.camDist < 900) { audio.setLoop(id, 'shipEngine', { vol: 0.5, pitch: 0.8 + Math.abs(u.throttle) * 0.4, pos: u.pos }); n++; }
      if (u.fires && u.fires.length && u.camDist < 700) audio.setLoop('f' + u.id, 'fire', { vol: 0.6, pos: u.pos });
    }
  },
  // low frame rate early in a battle: switch Fast Graphics on and say so
  fpsTick() {
    if (this.state !== 'battle' || fpsWatch <= 0 || device.mobile) return; // (a phone is on the Mobile preset already; the quality guard looks after it)
    fpsWatch -= 1; this._low = (this._low || 0) + (this.fps < 27 ? 1 : 0);
    if (fpsWatch <= 0) { if (this._low >= 4 && !save.settings.fast && !save.settings.fastAsked) { this.setFast(true, true); menus.notice('Frame rate was low, so Fast Graphics was turned on.', 'Turn it off', () => this.setFast(false)); } this._low = 0; }
  },
};
window.__steelTide = { app, world, player, gfx, battle, input, save, audio, hud, THREE, names };
Object.assign(window.__steelTide, { touch, phone });
Object.assign(window.__steelTide, { loading, guard, device });
app.boot();
