// Menus: title, nation select, the 3D unit showroom, settings (with key remapping), how to play, pause, notices.
import * as THREE from 'three';
import { gfx } from '../gfx/renderer.js';
import { device as gfxDevice, guard as gfxGuard } from '../gfx/perf.js';
import { audio } from '../audio/audio.js';
import { input } from '../core/input.js';
import { save } from '../core/save.js';
import { NATIONS, UNITS, UNIT_ORDER, WEAPONS, QUALITY, DEFAULT_KEYS, KEY_LABELS, VERSION, otherNation } from '../core/config.js';
import { el, KTS, clamp } from '../core/util.js';
import { world } from '../world/world.js';
import { BUILDERS } from '../sim/factory.js';
import { econ, fmtCredits, PAY, PAY_TABLE, CREDIT, NAME_PRICES } from '../core/economy.js';
import { names, NAMEABLE } from '../core/names.js';
import { NAME_RULES, checkName } from '../core/namefilter.js';
import { reportClick } from './reportbtn.js';
import { cosmetics, ITEMS, ITEM, TIERS, SLOTS, PAINT_UNITS, MAX_ACCESSORIES, ready, rankRewards } from '../core/cosmetics.js';
import { applyPaint } from '../gfx/paint.js';
import { store } from '../core/store.js';
import { RANKS, FAST_TRACK, XP, ranks, progress, rankInfo, fmtXp, fmtCad, xpBonusPct, playerIdentity } from '../core/ranks.js';
import { rankBadgeUrl, nameTag } from './insignia.js';
import { applyEmblem } from '../gfx/emblem.js';
import { battle } from '../world/battle.js';
import { MAPS, wantedMap } from '../world/maps.js';
import { buildSoldier, animateSoldier } from '../units/human.js';
import { touch } from './touch.js';
import { gunsmith, gs } from './gunsmith.js';
import { loadout } from '../core/loadout.js';
import { buildGun, guns } from '../units/v2/guns.js';
import { GUN, ATT, SHIELD, shieldsFor, gunStats, noneName, CLASS_NAMES, SLOT_NAMES, MELEE_BY, meleeFor } from '../core/arsenal.js';
import { buildShield, shields } from '../units/v2/shields.js';
import { melee, buildMelee } from '../units/v2/melee.js';
import { meleeView } from '../sim/v2/meleeview.js';
import { animOf } from '../sim/v2/meleeanim.js';
import { studio } from './studio.js';
import { skinsUi, sk, oddsScreen, dropScreen, resultsLine } from './skinsui.js';
import { skinInv } from '../core/skininv.js';
import { SKIN } from '../core/skins.js';
import { intro } from './intro.js';
import { STORY_RULES, STORY_TEXT, NATION_LORE, CHAPTERS, chapterFor, chapterState, loreLine } from '../core/story.js';

let app = null, root = null, cur = null, stack = [];
let nation = 'aethia', unit = 'patrol', startDock = false, startSD = false, opts = {};
const ul = { confirm: false, msg: '' }; // the Super Destroyer unlock: the confirm step and its message
const LOCK = '<svg class="lockic" viewBox="0 0 16 16" width="12" height="12" aria-label="locked"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z" fill="currentColor"/></svg>';
const show = { scene: null, cam: null, model: null, angle: 0, t: 0, cache: {} };

const insignia = (n) => n === 'aethia'
  ? '<svg class="insig" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#1d4f8f"/><circle cx="50" cy="50" r="31" fill="#f4f7fa"/><circle cx="50" cy="50" r="14" fill="#1d4f8f"/></svg>'
  : '<svg class="insig" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#1b2420"/><path d="M18 58 50 26l32 32-9 9-23-23-23 23z" fill="#d8321e"/><path d="M27 76 50 53l23 23-8 8-15-15-15 15z" fill="#f08a1c"/></svg>';
const fastRow = () => `<div class="fastrow"><button class="switch" role="switch" data-fast aria-checked="${save.settings.fast}" aria-label="Fast Graphics"></button><div><b>Fast Graphics</b><span>For older laptops and PCs without a graphics card. Takes effect at once.</span></div></div>`;
const keyName = (c) => (c || '').replace(/^Key/, '').replace(/^Digit/, '').replace('ShiftLeft', 'Shift').replace('ControlLeft', 'Ctrl').replace('ControlRight', 'Ctrl').replace('ShiftRight', 'Shift').replace('ArrowUp', '↑').replace('ArrowDown', '↓').replace('ArrowLeft', '←').replace('ArrowRight', '→').replace('Escape', 'Esc').replace('Equal', '+').replace('Minus', '-').replace('NumpadAdd', 'Num +').replace('NumpadSubtract', 'Num -');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// the player's callsign with the rank badge (and the silver or gold plate), as HTML
const meTag = () => { const me = playerIdentity(); return nameTag(me.name, me).outerHTML; };
const nameRules = `${NAME_RULES.min} to ${NAME_RULES.max} characters: letters, numbers, spaces, _ and -.`;
const nameInput = (id, value, hint) => `<input id="${id}" type="text" maxlength="${NAME_RULES.max}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" value="${esc(value)}" placeholder="${esc(hint)}">`;
const cs = { first: false, msg: '' }; // the callsign screen: is it the first-play prompt, and its message
const wallet = () => `<div class="wallet" title="Credits">${CREDIT} ${Math.round(econ.credits).toLocaleString('en-US')}</div>`;
// ---- ranks ----
const badge = (n, em, cls = '') => `<img class="badge ${cls}" src="${rankBadgeUrl(n, false)}" alt="${rankInfo(n).name}" draggable="false" style="width:${em}em;height:${em}em">`;
const xpLine = (p, xp) => (p.next ? `${fmtXp(xp)} / ${fmtXp(p.next.xp)} XP` : `${fmtXp(xp)} XP · top rank`);
// the rank button on the title screen: badge, rank, XP; opens the rank page
const rankChip = () => { const p = ranks.progress; return `<button class="rankchip" data-go="ranks" title="Your callsign and rank">${badge(p.rank.n, 2.4)}<span><em>${esc(names.callsign)}</em><b>${p.rank.name}</b><small>${xpLine(p, ranks.xp)}</small><i><u style="width:${(p.frac * 100).toFixed(1)}%"></u></i></span></button>`; };
// "Rank Up Now": prices only, and only while the Credit store's own switch is on. Nothing here takes a payment.
const rankUpArea = () => {
  const p = ranks.progress; if (!store.enabled || !p.next) return '';
  return `<h3>Rank Up Now</h3><p style="color:var(--dim);line-height:1.5">Skip ahead instead of earning the XP. A bought rank is the same as an earned one: same badge, same rewards.</p>
    <div class="stat"><span>Next rank: ${p.next.name}</span><span>${fmtCad(p.next.cad)}</span></div>
    ${p.rank.n < FAST_TRACK.rank ? `<div class="stat"><span>${FAST_TRACK.name} (rank ${FAST_TRACK.rank})</span><span>${fmtCad(FAST_TRACK.cad)}</span></div>` : ''}
    <p style="color:var(--dim);font-size:.85em;line-height:1.5">Prices are in Canadian dollars (CAD). Purchases may need a parent's or guardian's permission.</p>`;
};

// the battle set-up under Choose your nation (item 10 run B): the map, the time of day and the weather. 'map' = the map's
// own (js/world/maps.js look). The same Time of day and Weather are in Settings.
const LOOK_OPTS = { timeOfDay: [['map', "Map's"], ['day', 'Midday'], ['sunset', 'Dusk'], ['night', 'Night']], weather: [['map', "Map's"], ['clear', 'Clear'], ['rain', 'Rain']] };
function lookSeg(key) { const v = save.settings[key] || 'map'; return `<div class="seg">${LOOK_OPTS[key].map(([k, l]) => `<button data-opt="${key}" data-val="${k}" class="${v === k ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
function battleSetup() {
  const cur = wantedMap();
  return `<div class="battleset"><div class="bsrow"><span class="bslab">Map</span><div class="seg">${MAPS.order.map((id) => `<button data-opt="map" data-val="${id}" class="${cur === id ? 'on' : ''}">${MAPS[id].name}</button>`).join('')}</div></div>
    <p class="bsnote" id="map-blurb">${MAPS[cur].blurb}</p>
    <div class="bsrow"><span class="bslab">Time</span>${lookSeg('timeOfDay')}<span class="bslab">Weather</span>${lookSeg('weather')}</div></div>`;
}

// ---- the story (item 11; every word in js/core/story.js) ----
// a lore line for the map the next battle is fought on, from the side being played: on the unit screen before a battle
// (and on the loading screen, js/boot.js). It moves on each time the screen opens and every STORY_RULES.lore.every s.
let loreI = Math.floor(Math.random() * 4), loreT = 0;
const loreBox = (n) => { const m = wantedMap(), c = chapterFor(m); return `<div class="lore" data-lore="${m}"><div class="lorehead">${esc(STORY_TEXT.loreHead(c.n, c.title))}</div><p class="loretext" id="lore-text">${esc(loreLine(m, n, loreI))}</p></div>`; };
const wr = { nation: '' }; // the War Report: whose view is shown ('' = the side last played)
const fmtDate = (d) => d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
function chapterCard(c, n) {
  const st = chapterState(c, econ.data.battles || 0), m = MAPS[c.map];
  if (!st.open) return `<div class="wrcard locked" data-chapter="${c.n}"><div class="wrn">${esc(STORY_TEXT.chapter(c.n))} · ${LOCK} ${esc(STORY_TEXT.locked)}</div><h3>${esc(c.title)}</h3><div class="wrmap">${esc(m ? m.name : '')}</div>
    <p class="wrteaser">${esc(c.teaser)}</p><p class="wrwhen">${esc(STORY_TEXT.opensLine(STORY_TEXT.unlockWhen(st.left || 0, st.date ? fmtDate(st.date) : '')))}</p></div>`;
  return `<div class="wrcard" data-chapter="${c.n}"><div class="wrn">${esc(STORY_TEXT.chapter(c.n))}</div><h3>${esc(c.title)}</h3><div class="wrmap">${esc(m ? m.name : '')}</div>
    <p>${esc(c[n])}</p>${m && m.islands ? `<button class="btn small" data-wrplay="${c.map}">${esc(STORY_TEXT.playMap)}</button>` : ''}</div>`;
}

const SCREENS = {
  title: () => `<div class="screen dim"><div class="title-col">
      <div class="logo">STEEL<br>TIDE<small>MODERN NAVAL WARFARE</small></div>
      <div class="menu"><button class="btn primary" data-go="nation">Play</button><span class="menurow"><button class="btn" data-go="hangar" title="Paint, emblems and names for ships, submarines and aircraft">Hangar</button><button class="btn" data-go="armory" title="The marines' guns, shields and outfits">Armory</button></span><span class="menurow tight"><button class="btn" data-go="warreport" title="The story so far: the chapters of the war, from both sides">${STORY_TEXT.button}</button><button class="btn" data-go="settings">Settings</button></span><button class="btn" data-go="howto">How to Play</button></div>
      ${rankChip()}
      ${wallet()}
      ${store.enabled ? `<div class="storerow"><button class="btn small" data-go="store">Get Credits</button><button class="btn small" data-go="account">${store.signedIn ? 'Account' : 'Sign in'}</button></div>` : '<div class="soon">Store coming soon</div>'}
      ${fastRow()}
      <a class="homelink" href="/">← Back to HunterAceDev</a>
    </div><div class="ver">${VERSION} · PC and phone</div></div>`,
  // The callsign: the first-play prompt (it can be skipped: the guest name stays) and the screen Settings opens. Free.
  callsign: () => `<div class="screen center"><div class="panel" style="width:30em"><h2>${cs.first ? 'Choose your callsign' : 'Callsign'}</h2>
      <p style="color:var(--dim);line-height:1.5">${cs.first ? 'Your callsign is your name in the kill feed, on the score sheet and on the results screen, beside your rank badge. It is free, and you can change it at any time in Settings.' : 'Your name in the kill feed, on the score sheet and on the results screen, beside your rank badge. Changing it is free.'}</p>
      <div class="stat"><span>${cs.first ? 'For now you are' : 'You are'}</span><span>${meTag()}</span></div>
      <label class="field">Callsign${nameInput('cs-name', names.picked ? names.callsign : '', names.callsign)}</label>
      <p class="hnote">${nameRules} Offensive names are not allowed.</p>
      <p class="hmsg" id="cs-msg">${esc(cs.msg)}</p>
      <div class="actions">${cs.first ? `<button class="btn" data-csskip>Skip for now</button>` : '<button class="btn" data-back>Cancel</button>'}<button class="btn primary" data-cssave>Save callsign</button></div></div></div>`,
  nation: () => `<div class="screen center"><div><div class="topbar" style="position:static;margin-bottom:1.5em"><h1>Choose your nation</h1><button class="btn small" data-back>Back</button></div>
      <div class="nations">${['aethia', 'extro'].map((n) => `<button class="nation-card" data-nation="${n}">${insignia(n)}<h3 style="color:${NATIONS[n].color}">${NATIONS[n].name}</h3><p>${NATIONS[n].blurb}</p></button>`).join('')}</div>
      <p style="color:var(--dim);margin-top:1.4em;text-align:center">Both nations field the same unit types with identical performance. Only the look and the names differ.</p>
      ${battleSetup()}</div></div>`,
  units: () => {
    const cats = ['Surface', 'Subsurface', 'Air', 'On Foot'], N = NATIONS[nation];
    return `<div class="screen"><div class="topbar"><h1 style="color:${N.color}">${N.name} · choose your unit</h1><span style="display:flex;gap:.8em;align-items:center">${wallet()}${opts.redeploy ? '' : '<button class="btn small" data-back>Back</button>'}</span></div>
      ${opts.redeploy ? `<div class="redeploy-banner">${opts.change ? 'Change unit' : opts.next ? (battle.lastWinner === nation ? 'Victory! The enemy carrier is sunk. A new battle begins' : battle.lastWinner ? 'Defeat. Our carrier is lost. A new battle begins' : 'New battle') : 'Unit lost. Redeploy'}</div>` : ''}
      <div class="unitsel"><div class="unitlist">${cats.map((c) => `<h4>${c}</h4>${UNIT_ORDER.filter((k) => UNITS[k].cat === c).map((k) => `<button class="unitbtn${k === unit ? ' on' : ''}" data-unit="${k}">${UNITS[k].label}${cosmetics.unlocked(k) ? '' : ' ' + LOCK}<small>${N.classes[k]}</small></button>`).join('')}`).join('')}
        ${opts.redeploy ? '<button class="btn small" data-menu style="margin-top:1em;width:100%">Main menu</button>' : ''}</div><div class="lorecell">${loreBox(nation)}</div><div class="unitinfo" id="unitinfo"></div></div></div>`;
  },
  // the intro (js/ui/intro.js): pages of the story over the live battle scene
  intro: () => intro.html(),
  // the War Report: the war so far, the chapters as cards (opening over time: STORY_RULES.unlock), each nation's view, the intro again
  warreport: () => {
    const n = wr.nation || save.data.last.nation || 'aethia', L = NATION_LORE[n], N = NATIONS[n], T = STORY_TEXT;
    return `<div class="screen center"><div class="panel warreport" style="width:64em;--nation:${N.color}"><div class="wrtop"><h2>${esc(T.title)}</h2>
      <div class="wrside"><span class="bslab">${esc(T.viewAs)}</span><div class="seg">${['aethia', 'extro'].map((k) => `<button data-wrnation="${k}" class="${n === k ? 'on' : ''}"${n === k ? '' : ` style="color:${NATIONS[k].color}"`}>${NATIONS[k].name}</button>`).join('')}</div></div></div>
      <h3>${esc(T.warSoFar)}</h3>${T.warSoFarText.map((p) => `<p class="wrp">${esc(p)}</p>`).join('')}
      <h3>${esc(T.chapters)}</h3><div class="wrcards">${CHAPTERS.map((c) => chapterCard(c, n)).join('')}</div>
      <h3>${esc(N.name)} · <i class="wrmotto">${esc(L.motto)}</i></h3>
      <div class="wrnation">${Object.keys(T.sections).map((k) => `<div><b>${esc(T.sections[k])}</b><p>${esc(L[k])}</p></div>`).join('')}</div>
      <div class="actions"><button class="btn" data-introreplay>${esc(T.replay)}</button><button class="btn primary" data-back>Back</button></div></div></div>`;
  },
  settings: () => {
    const s = save.settings, q = s.quality;
    const slider = (id, label, min, max, step, val, fmt) => `<div class="row"><label>${label}</label><span><input type="range" data-set="${id}" min="${min}" max="${max}" step="${step}" value="${val}"> <span class="val" id="v-${id}">${fmt(val)}</span></span></div>`;
    return `<div class="screen center"><div class="panel" style="width:46em"><h2>Settings</h2>
      <h3>Player</h3>
      <div class="row"><label>Callsign<br><small style="color:var(--dim)">Your name in the kill feed and on the score sheet. Free to change</small></label><span class="csrow">${meTag()}<button class="btn small" data-go="callsign">Change</button></span></div>
      <h3>Graphics</h3>
      <div class="row"><label>Fast Graphics<br><small style="color:var(--dim)">No shadows or effects, simpler water, lower resolution</small></label><button class="switch" role="switch" data-fast aria-checked="${s.fast}" aria-label="Fast Graphics"></button></div>
      <div class="row"><label>Quality <small style="color:var(--dim)" id="q-note"></small></label><div class="seg" id="q-seg">${['auto', ...(gfxDevice.mobile || q === 'mobile' ? ['mobile'] : []), 'low', 'medium', 'high', 'ultra'].map((k) => `<button data-q="${k}" class="${q === k ? 'on' : ''}">${k === 'auto' ? 'Auto' : QUALITY[k].label}</button>`).join('')}</div></div>
      ${slider('resScale', 'Render resolution', 0.5, 1.5, 0.05, s.resScale, (v) => Math.round(v * 100) + '%')}
      ${slider('fov', 'Field of view', 55, 100, 1, s.fov, (v) => v + '°')}
      ${slider('shake', 'Camera shake', 0, 1, 0.05, s.shake ?? 0.5, (v) => Math.round(v * 100) + '%')}
      ${slider('headBob', 'Head bob (marine, first person)', 0, 1, 0.05, s.headBob ?? 1, (v) => (v ? Math.round(v * 100) + '%' : 'Off'))}
      <div class="row"><label>Auto-adjust graphics<br><small style="color:var(--dim)">Lowers the graphics a step if the frame rate stays low during a battle</small></label><button class="switch" role="switch" data-toggle="autoQuality" aria-checked="${s.autoQuality !== false}" aria-label="Auto-adjust graphics"></button></div>
      <div class="row"><label>Motion blur<br><small style="color:var(--dim)">Blends each frame into the next. High and Ultra quality only</small></label><button class="switch" role="switch" data-toggle="motionBlur" aria-checked="${!!s.motionBlur}" aria-label="Motion blur"></button></div>
      <div class="row"><label>Time of day<br><small style="color:var(--dim)">Map's: each map's own (Ironport Strait at dusk). Dusk: a low sun with long light and god rays (High and Ultra). Night: moonlight, lit windows and lighthouses</small></label>${lookSeg('timeOfDay')}</div>
      <div class="row"><label>Weather<br><small style="color:var(--dim)">Map's: each map's own (rain and lightning over Open Sea Storm). Rain: streaks around you, a grey sky and haze, and a wet deck with ripples (High and Ultra)</small></label>${lookSeg('weather')}</div>
      <h3>Gameplay</h3>
      <div class="row"><label>Aim assistance<br><small style="color:var(--dim)">Full: guns set range and lead on the target under the reticle, and a marker shows the aim-off. Partial: range only. Off: aim by eye</small></label><div class="seg">${['full', 'partial', 'off'].map((k) => `<button data-opt="aimAssist" data-val="${k}" class="${(s.aimAssist || 'full') === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
      <div class="row"><label>Difficulty<br><small style="color:var(--dim)">How accurately and how quickly the other side shoots</small></label><div class="seg">${['easy', 'normal', 'hard'].map((k) => `<button data-opt="difficulty" data-val="${k}" class="${(s.difficulty || 'normal') === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div></div>
      <div class="row"><label>Colour-blind colours<br><small style="color:var(--dim)">Blue for your side and orange for the enemy, instead of green and red</small></label><button class="switch" role="switch" data-toggle="colorblind" aria-checked="${!!s.colorblind}" aria-label="Colour-blind colours"></button></div>
      <div class="row"><label>Radar legend<br><small style="color:var(--dim)">Always show what the radar shapes mean (it shows by itself for your first three battles)</small></label><button class="switch" role="switch" data-toggle="radarLegend" aria-checked="${!!s.radarLegend}" aria-label="Radar legend"></button></div>
      ${touchSettings()}
      <h3>Controls</h3>
      ${slider('sens', 'Mouse sensitivity', 0.3, 3, 0.05, s.sens, (v) => Number(v).toFixed(2))}
      <div class="row"><label>Invert Y</label><button class="switch" role="switch" data-toggle="invertY" aria-checked="${s.invertY}" aria-label="Invert Y"></button></div>
      <div class="row"><label>Invert aircraft pitch (W = nose up)</label><button class="switch" role="switch" data-toggle="invertPlane" aria-checked="${!!s.invertPlane}" aria-label="Invert aircraft pitch"></button></div>
      <h3>Sound</h3>
      ${slider('sfx', 'Effects volume', 0, 1, 0.05, s.sfx, (v) => Math.round(v * 100) + '%')}
      ${slider('music', 'Music volume', 0, 1, 0.05, s.music, (v) => Math.round(v * 100) + '%')}
      ${slider('voice', 'Voice volume<br><small style="color:var(--dim)">Radio and voice lines</small>', 0, 1, 0.05, s.voice ?? 0.8, (v) => Math.round(v * 100) + '%')}
      ${noKeys() ? '' : `<h3>Keys <small style="color:var(--dim);text-transform:none;letter-spacing:0">click a key, then press the new one</small></h3>
      <div class="keys">${Object.keys(KEY_LABELS).map((a) => `<span>${KEY_LABELS[a]}</span><button class="kb" data-key="${a}">${save.keysFor(a).map(keyName).join(' / ')}</button>`).join('')}</div>`}
      <div class="actions">${noKeys() ? '' : '<button class="btn small" data-resetkeys>Reset keys</button>'}<button class="btn primary" data-back>Done</button></div></div></div>`;
  },
  // Customize controls: the touch layer itself goes into its editing mode under this small panel (js/ui/touch.js)
  customize: () => touch.customizeHtml(),
  // How to Play: the touch controls on a touch device, keyboard and mouse on a PC, with a switch between the two
  howto: () => (howtoMode() === 'touch' ? howtoTouch() : `<div class="screen center"><div class="panel"><h2>How to Play</h2>${howtoSwitch()}<div class="howto">
      <div><h3>The battle</h3><p>Two fleets meet in one sea. <b>Sink the enemy carrier to win</b>; lose yours and the battle is lost. Your side's ships, aircraft, submarines and marines fight alongside you the whole time.</p><p>If your unit is destroyed you pick a new one and go straight back in.</p>
        <h3>Everywhere</h3><p><b>Mouse</b> look and aim · <b>Left click</b> fire · <b>Right click</b> zoom · <b>Wheel / 1-4</b> weapons</p><p><b>E</b> get in or out, take a gun · <b>V</b> camera · <b>Tab</b> score and map · <b>Esc</b> pause</p>
        <h3>Ships</h3><p><b>W / S</b> throttle (it stays where you set it) · <b>A / D</b> rudder. Ships gather way slowly and turn wide: plan ahead.</p><p>Aim with the mouse and the turrets follow. AA guns and SAM launchers are worked by the crew.</p><p><b>Battlecruiser and Super Destroyer:</b> <b>U</b> boards the docked submarine and launches it; your crew keeps fighting the ship. In the submarine, <b>B</b> takes you back to the ship and the sub's own crew brings it home to dock.</p><p><b>Super Destroyer</b> (unlocked with Credits): twelve heavy turrets, and its SAM launchers and AA guns can be picked with <b>2</b> and <b>3</b> and fired by hand. It has a helipad, decks a marine can walk through, and a dock under the waterline: the submarine leaves and returns through doors in the stern, about 9 m down.</p></div>
      <div><h3>Submarines</h3><p><b>R / F</b> (or Space / Ctrl) rise and dive · <b>P</b> periscope (works at periscope depth, about 13 m) · <b>Q</b> active sonar ping: shows contacts but gives your position away.</p><p>Attack sub: <b>Left click</b> fires a torpedo along your heading; aim at a ship to give it a target. To dock, come up astern of the ship on its heading: on the surface for the battlecruiser, about 9 m down for the Super Destroyer. It docks by itself when lined up, or press <b>E</b>.</p>
        <h3>Planes</h3><p>On the catapult hold <b>Shift</b> to full throttle to launch. <b>W</b> nose down · <b>S</b> nose up · <b>A / D</b> bank and turn (let go and the wings level) · <b>Q / E</b> rudder for small corrections · <b>Shift / Ctrl</b> throttle, and on the fighter keep holding Shift past 100% for afterburner. The <b>mouse</b> only looks around. Guns and missiles point where the nose points (the cross marker); the small winged circle shows where the plane is actually going. <b>G</b> gear · <b>X</b> flares and chaff.</p><p>Hard turns bleed speed. Below stall speed the nose drops. To land: gear down, slow to about 130 kn over the stern, and touch down on the deck.</p><p><b>Bomber:</b> <b>C</b> cloak (time limited). The yellow ring shows where bombs will fall.</p></div>
      <div><h3>Helicopters</h3><p><b>W / S</b> collective (up and down) · <b>mouse</b> tilts (pitch and roll) · <b>A / D</b> turn · <b>Space</b> levels out · <b>X</b> flares.</p><p>Land gently on helipads, decks and islands. The transport carries marines; the gunship has a chin gun and guided missiles (hold the target near the centre to lock).</p>
        <h3>Marine</h3><p><b>WASD</b> move · <b>Shift</b> run · <b>C</b> crouch · <b>B</b> lie down (again to get up) · hold <b>Z</b> / <b>X</b> to lean left / right round cover · tap <b>X</b> to inspect your gun and its skin · <b>Space</b> jump (each jump spoils your aim for a moment) · <b>R</b> reload.</p><p>You carry a main gun, a sidearm and a melee weapon: <b>1 / 2 / 3</b> or the <b>wheel</b> changes between them. Hold the <b>right button</b> to aim through the sight (steadier than firing from the hip). <b>F</b> switches a fitted flashlight on and off. Sights, grips, lasers, suppressors and reticle colours are fitted in the <b>Armory</b> (main menu), on its <b>Gunsmith</b> tab.</p><p><b>Melee:</b> every marine carries a knife, and every strike that lands kills. <b>Q</b> is a quick strike from either gun, straight back to the gun after. <b>3</b> (or the wheel) takes the melee weapon in hand: the <b>left button</b> swings, the <b>right button</b> stabs (the Machete and the Tactical Hatchet chop), and <b>X</b> inspects it. You have to be at arm's length, and a raised shield stops a strike from the front: go round it. Other melee weapons are bought and chosen in the Armory (Loadout, the melee slot), where you can watch each one in your hands before buying.</p><p><b>Shields</b> are bought and chosen in the Armory (Loadout, the shield slot). <b>G</b> raises the one you carry and puts it away; it rides on your back meanwhile. The <b>Heavy Ballistic Shield</b> covers you from head to toe from the front, but behind it you cannot fire, sprint, jump or crouch, and it takes 3.5 s to raise and 3.5 s to put away. The <b>Tactical Shield</b> covers you from the waist up (crouch to get nearly all of you behind it) and you fight on with the pistol: from the hip beside its edge, or hold the <b>right button</b> to aim over its top corner, which opens your head to fire. A shield stops bullets from the front only: explosions still hurt and knock you back, and your sides and back are open. Computer-controlled marines carry shields too, so go round them.</p><p>Walk up to a machine gun and press <b>E</b> to man it. Board a landed helicopter with <b>E</b>; as a passenger press <b>T</b> to take the controls. Overboard you swim slowly: reach a ship and press <b>E</b> to climb back.</p><p>On a Super Destroyer the hatch forward of the helipad leads below: corridors, the mess, bunk rooms, the armoury, the engine rooms, a stair tower up to the bridge, and the submarine dock, where <b>E</b> boards the sub.</p>
        <h3>Missiles</h3><p>A <b>RADAR LOCK</b> or <b>MISSILE</b> warning means act now: drop flares (<b>X</b>), turn hard across the missile, or get low.</p>
        <h3>Rearming</h3><p>Ammunition runs out. A yellow <b>REARM</b> marker shows the nearest place to get more.</p><p><b>Planes:</b> land on your carrier (gear down, onto the strip from astern); the deck crew rearm, refuel and repair in 20 to 40 s, then taxi to the catapult. <b>Helicopters:</b> land on the carrier or a Super Destroyer's helipad and stay down for 15 to 30 s. <b>Attack sub:</b> the four tubes reload from 12 torpedoes carried aboard; when those are gone, dock with a Battlecruiser or Super Destroyer for about 30 s. Ships carry large magazines and cannot rearm.</p></div>
    </div><div class="actions"><button class="btn" data-go="pay">Pay: how Credits are earned</button><button class="btn primary" data-back>Back</button></div></div></div>`),
  pay: () => `<div class="screen center"><div class="panel" style="width:40em"><h2>Pay</h2>
      <p style="color:var(--dim);line-height:1.5">Credits (${CREDIT}) are earned in battle and spent in the Hangar (paint, emblems and names for ships, submarines and aircraft) and in the Armory (the marines' outfits, weapon parts and shields). Only your own kills pay; an assist pays half.</p>
      <table class="paytable"><tr><th>Destroyed</th><th>Pays</th></tr>${PAY_TABLE.map((r) => `<tr><td>${r[0]}</td><td>${fmtCredits(r[1])}</td></tr>`).join('')}
        <tr><td>Assist</td><td>half the value</td></tr><tr><td>Taking part in a battle</td><td>${fmtCredits(PAY.participation)}</td></tr><tr><td>Winning the battle</td><td>${fmtCredits(PAY.win)} more</td></tr></table>
      <p style="line-height:1.5">The same things earn rank XP: ${fmtXp(XP.participation)} XP for taking part, ${fmtXp(XP.win)} more for a win, and XP for your kills and assists at a rate set for the unit you are in. The Ranks page has the details.</p>
      <p style="line-height:1.5">Soldiers pay ${fmtCredits(PAY.soldier)} each, up to ${fmtCredits(PAY.infantryCap)} per battle, so going down with a ship doesn't flood your wallet.</p>
      <p style="color:var(--dim);line-height:1.5">That limit counts everyone: marines you shoot, and the crews lost with the ships and aircraft you destroy. Ships and aircraft themselves always pay in full. The meter beside your Credits in battle shows how much infantry pay is left.</p>
      <div class="actions"><button class="btn primary" data-back>Back</button></div></div></div>`,
  // Get Credits: the four packs. Prices come from the server and are always shown with CAD; Credits always with the anchor.
  store: () => `<div class="screen center"><div class="panel" style="width:46em"><h2>Get Credits</h2>
      ${!store.signedIn ? `<p>Sign in to buy Credits, so they are kept with your account on any computer.</p><div class="actions"><button class="btn primary" data-go="account">Sign in</button><button class="btn" data-back>Back</button></div>`
    : `<p style="color:var(--dim)">Credits (${CREDIT}) buy looks (paint and emblems in the Hangar; helmets, uniforms and accessories in the Armory) and marine gear in the Armory (weapon attachments, shields). Looks never change how a unit performs; marine gear does, and each piece costs something as well as helping. Your Credits: <b style="color:#ffe9a8">${fmtCredits(econ.credits)}</b></p>
      ${store.taxIncluded ? '<p style="opacity:.8;margin:.3em 0">Prices include tax.</p>' : ''}
      ${store.mode === 'test' ? '<p style="border:1px solid #c9a23a;color:#ffe9a8;padding:.5em .7em;line-height:1.45"><b>TEST MODE.</b> No real money is taken. Pay with the test card 4242 4242 4242 4242, any future date and any three digits. Only tester accounts can check out.</p>' : ''}
      <div class="packs">${(store.packs || []).map((p) => `<div class="pack${p.best ? ' best' : ''}">${p.best ? '<span class="tag">BEST VALUE</span>' : ''}<b>${fmtCredits(p.credits)}</b><span class="price">${p.label}</span><button class="btn primary small" data-pack="${p.id}">Buy</button></div>`).join('') || '<p>Loading the packs…</p>'}</div>
      <p class="hmsg">${st.msg}</p>
      <p style="color:var(--dim);font-size:.85em;line-height:1.5">Payments are handled by Stripe and open in a new tab. Prices are in Canadian dollars (CAD). Purchases may need a parent's or guardian's permission. <a href="store.html" target="_blank" rel="noopener" style="color:#9fd0ff">What you are buying, refunds, accounts and privacy</a></p>
      <div class="actions"><button class="btn" data-go="account">Account and purchases</button><button class="btn primary" data-back>Back</button></div>`}</div></div>`,
  account: () => {
    const m = store.me, pur = (m && m.purchases) || [];
    return `<div class="screen center"><div class="panel" style="width:36em"><h2>Account</h2>
      ${store.signedIn ? `<div class="stat"><span>Signed in as</span><span>${m ? m.email : '…'}</span></div><div class="stat"><span>Credits</span><span>${fmtCredits(econ.credits)}</span></div>
        <div class="stat"><span>Server</span><span>${store.online ? 'connected' : 'offline: battles will sync later, purchases wait until it is back'}</span></div>
        <h3>Purchases</h3>${pur.length ? pur.map((p) => `<div class="stat"><span>${new Date(p.created * 1000).toLocaleDateString()} · ${p.status}</span><span>${fmtCredits(p.credits)} · ${'$' + (p.amount / 100).toFixed(2)} ${String(p.currency).toUpperCase()}</span></div>`).join('') : '<p style="color:var(--dim)">No purchases yet.</p>'}
        <p class="hmsg">${st.msg}</p>
        <div class="actions"><button class="btn" data-signout>Sign out</button><button class="btn" data-delacct>${st.del ? 'Confirm: delete my account for good' : 'Delete my account'}</button><button class="btn primary" data-back>Back</button></div>`
      : `<p style="color:var(--dim);line-height:1.5">Sign in with your email. We send a one-time code: there is no password. Playing as a guest still works; your Credits and looks then stay on this computer only. A new account starts fresh: what you earned as a guest stays on this computer and is there again when you sign out.</p>
        <label class="field">Email<input id="acct-email" type="email" autocomplete="email" value="${st.email}" placeholder="you@example.com"></label>
        ${st.sent ? '<label class="field">Code from the email<input id="acct-code" inputmode="numeric" maxlength="6" placeholder="6 digits"></label>' : ''}
        <p class="hmsg">${st.msg}</p>
        <div class="actions">${st.sent ? '<button class="btn primary" data-verify>Sign in</button><button class="btn" data-sendcode>Send a new code</button>' : '<button class="btn primary" data-sendcode>Email me a code</button>'}<button class="btn" data-back>Back</button></div>`}
      <p style="font-size:.85em;margin-top:1em"><a href="store.html" target="_blank" rel="noopener" style="color:#9fd0ff">How accounts work, and privacy</a></p></div></div>`;
  },
  // The ladder: every rank with its badge, what it takes and what it gives, and where the player stands.
  ranks: () => {
    const xp = ranks.xp, p = progress(xp), boost = xpBonusPct();
    const row = (r) => { const st = r.n < p.rank.n ? 'done' : r.n === p.rank.n ? 'here' : 'todo';
      return `<div class="lrow ${st}">${badge(r.n, 2.4)}<div class="ln"><b>${r.n} · ${r.name}</b><small>${fmtXp(r.xp)} XP</small></div><div class="lr">${rankRewards(r.n).join(' · ')}</div><span class="ls">${st === 'done' ? 'Reached' : st === 'here' ? 'Your rank' : fmtXp(r.xp - xp) + ' XP to go'}</span></div>`; };
    return `<div class="screen center"><div class="panel" style="width:54em"><h2>Ranks</h2>
      <div class="rkhead">${badge(p.rank.n, 5)}<div><em class="rkme">${esc(names.callsign)}</em><b>${p.rank.name}</b><span>${xpLine(p, xp)}${p.next ? ` · ${fmtXp(p.left)} XP to ${p.next.name}` : ''}</span><i><u style="width:${(p.frac * 100).toFixed(1)}%"></u></i></div></div>
      <p style="color:var(--dim);line-height:1.5">A normal battle is worth about 2,000 to 3,000 rank XP in any unit: ${fmtXp(XP.participation)} XP for taking part, ${fmtXp(XP.win)} more for a win, and XP for your kills and assists${boost ? ` (plus ${boost}% from your subscription)` : ''}. Kills count at a rate set for the unit you are in, so a Patrol Boat's few kills are worth as much as a Super Destroyer's many. Above ${fmtXp(XP.soft.from)} XP in one battle, more still earns more, only less and less. A rank is kept for good; its reward is paid once.</p>
      <div class="ladder">${RANKS.map(row).join('')}</div>
      ${rankUpArea()}
      <div class="actions"><button class="btn primary" data-back>Back</button></div></div></div>`;
  },
  // Hangar (ships, submarines and aircraft only): try on, buy and equip paint and emblems, and name a unit. Left: tabs and
  // the list; middle: the 3D preview; right: the selected item. Everything a marine carries or wears is in the Armory.
  hangar: () => {
    const tabs = [['paint', 'Paint'], ['emblem', 'Emblems'], ['names', 'Names']], N = NATIONS[hg.nation];
    const list = ITEMS.filter((i) => i.kind === hg.tab && ready(i.id));
    // the Names tab lists the units instead of items: each ship, submarine and aircraft type with the name it carries
    const nrow = (k) => { const nm = names.unit(hg.nation, k); return `<button class="hitem${k === hg.unit ? ' on' : ''}" data-nunit="${k}" style="--tier:${nm ? '#ffcf4a' : '#9aa7b0'}"><b>${UNITS[k].label}</b><small>${N.classes[k]}</small><span class="st">${nm ? esc(nm) : 'No name'}</span></button>`; };
    const shown = names.unit(hg.nation, hg.unit);
    return `<div class="screen"><div class="topbar"><h1>Hangar</h1><span style="display:flex;gap:.8em;align-items:center">${wallet()}${store.enabled ? '<button class="btn small" data-store>Get Credits</button>' : ''}<button class="btn small" data-back>Back</button></span></div>
      <div class="unitsel"><div class="unitlist"><div class="seg htabs">${tabs.map((t) => `<button data-htab="${t[0]}" class="${hg.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
        <div class="seg" style="margin:.7em 0">${['aethia', 'extro'].map((n) => `<button data-hnation="${n}" class="${hg.nation === n ? 'on' : ''}" style="color:${NATIONS[n].color}">${NATIONS[n].name}</button>`).join('')}</div>
        ${hg.tab === 'names' ? `<p class="hnote">One name for each unit type, per nation. First name ${fmtCredits(NAME_PRICES.first)}, rename ${fmtCredits(NAME_PRICES.rename)}.</p>${NAMEABLE.map(nrow).join('')}` : ''}
        ${hg.tab === 'paint' || hg.tab === 'emblem' ? `<label class="hsel">Show on <select data-hunit>${PAINT_UNITS.map((k) => `<option value="${k}"${k === hg.unit ? ' selected' : ''}>${UNITS[k].label}</option>`).join('')}</select></label>${shown ? `<p class="hnote">Named <b class="uname">${esc(shown)}</b></p>` : ''}` : ''}
        ${list.map(itemRow).join('')}
        <p class="hnote">Ships, submarines and aircraft only. The marines' guns, shields and outfits are in the Armory.</p><button class="btn small" data-go="armory" style="margin-top:.5em;width:100%">Open the Armory</button></div><div class="hdrag" id="hdrag"></div><div class="unitinfo" id="hinfo"></div></div></div>`;
  },
  // Armory (marines only): Loadout (the six slots a marine carries), Gunsmith (js/ui/gunsmith.js) and Outfits (helmets,
  // uniforms, accessories). Built from the Hangar's shared parts; the studio drawn behind it is armoryLook() below (js/ui/studio.js).
  armory: () => {
    const tabs = [['loadout', 'Loadout'], ['guns', 'Gunsmith'], ['outfits', 'Outfits'], ['skins', 'Skins']], kinds = [['helmet', 'Helmets'], ['uniform', 'Uniforms'], ['accessory', 'Accessories']];
    const list = am.tab === 'outfits' ? ITEMS.filter((i) => i.kind === am.kind && ready(i.id)) : [];
    return `<div class="screen armory"><div class="topbar"><h1>Armory</h1><span style="display:flex;gap:.8em;align-items:center">${wallet()}${store.enabled ? '<button class="btn small" data-store>Get Credits</button>' : ''}<button class="btn small" data-back>Back</button></span></div>
      <div class="unitsel${am.tab === 'guns' ? ' gsm' : ''}"><div class="unitlist"><div class="seg htabs">${tabs.map((t) => `<button data-atab="${t[0]}" class="${am.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
        ${am.tab === 'skins' ? '' : `<div class="seg" style="margin:.7em 0">${['aethia', 'extro'].map((n) => `<button data-hnation="${n}" class="${hg.nation === n ? 'on' : ''}" style="color:${NATIONS[n].color}">${NATIONS[n].name}</button>`).join('')}</div>`}
        ${am.tab === 'loadout' ? loadoutList() : am.tab === 'guns' ? gunsmith.list(hg.nation) : am.tab === 'skins' ? skinsUi.list() : `<div class="seg htabs" style="margin:.2em 0 .5em">${kinds.map((t) => `<button data-akind="${t[0]}" class="${am.kind === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div>
        ${am.kind === 'accessory' ? `<p class="hnote">Wear up to ${MAX_ACCESSORIES} at once, one per slot. Wearing now: ${cosmetics.set(hg.nation).acc.length}.</p>` : ''}${list.map(itemRow).join('')}`}
        </div><div class="hdrag" id="hdrag"></div><div class="unitinfo" id="hinfo"></div></div></div>`;
  },
  // after every battle: what it paid, line by line
  results: () => {
    const r = econ.last || {}, row = (a, b, note = '') => `<div class="stat"><span>${a}${note ? ` <em>${note}</em>` : ''}</span><span>${fmtCredits(b || 0)}</span></div>`;
    const x = r.xp || { kills: 0, participation: 0, win: 0, total: 0, from: ranks.xp, to: ranks.xp, mult: 1 }, xrow = (a, b) => `<div class="stat"><span>${a}</span><span>${fmtXp(b || 0)} XP</span></div>`, p0 = progress(x.from);
    const ups = (r.ranksUp || []).map((n) => `<div class="prow" data-rank="${n}" hidden>${badge(n, 3.4)}<div><b>Promoted: ${rankInfo(n).name}</b><span>${rankRewards(n).join(' · ')}</span></div></div>`).join('');
    // who fought, and in what: the callsign with its rank badge, then each unit type used (with the name the player gave it)
    const fought = (r.units || []).map((t) => { const cn = names.unit(world.playerNation, t), k = (r.by || {})[t] || 0; return UNITS[t] ? `<div class="stat"><span>${UNITS[t].label}${cn ? ` <b class="uname">${esc(cn)}</b>` : ''}</span><span>${k ? fmtCredits(k) + ' of kills' : 'no kills'}</span></div>` : ''; }).join('');
    return `<div class="screen center"><div class="panel" style="width:30em"><h2 style="color:${r.won ? 'var(--good)' : 'var(--bad)'}">${r.won ? 'Victory' : 'Defeat'}</h2>
      <div class="sbme">${meTag()}<span>${ranks.info.name} · ${NATIONS[world.playerNation].name}</span></div>
      <p style="color:var(--dim)">${r.won ? 'The enemy carrier is sunk.' : 'Our carrier is lost.'} Your kills: ${r.kills || 0}${r.assists ? `, assists: ${r.assists}` : ''}.</p>
      ${row('Ships and submarines', r.ships)}${row('Aircraft', r.aircraft)}${row(`Infantry (${fmtCredits(PAY.infantryCap)} max)`, r.infantry, r.capped ? 'limit reached' : '')}${row('Participation', r.participation)}${row('Win bonus', r.win)}
      ${r.bonus ? row(`Rank bonus (+${r.bonusPct}%)`, r.bonus) : ''}
      <div class="stat total"><span>This battle</span><span>${fmtCredits((r.total || 0) + (r.bonus || 0))}</span></div>
      ${r.rankCredits ? row('Rank rewards', r.rankCredits) : ''}
      <div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div>
      ${fought ? `<h3>Fought in</h3>${fought}` : ''}
      <h3>Rank XP</h3>
      ${xrow('Kills and assists', x.kills)}${xrow('Participation', x.participation)}${xrow('Win bonus', x.win)}
      <div class="stat total"><span>This battle${x.mult > 1 ? ` <em>includes +${Math.round((x.mult - 1) * 100)}% XP</em>` : ''}${x.eased ? ` <em>a big battle: XP above ${fmtXp(XP.soft.from)} counts for less</em>` : ''}</span><span>+${fmtXp(x.total)} XP</span></div>
      <div class="xpanim" id="xpanim">${badge(p0.rank.n, 3.6)}<div><b id="xa-name">${p0.rank.name}</b><i><u id="xa-fill" style="width:${(p0.frac * 100).toFixed(1)}%"></u></i><span id="xa-text">${xpLine(p0, x.from)}</span></div></div>
      <div class="prows">${ups}</div>${resultsLine()}
      <div class="actions"><button class="btn primary" data-continue>Next battle</button></div></div></div>`;
  },
  // weapon skins (item 13, js/ui/skinsui.js): the chance of every rarity, and the free drop's reveal
  skinodds: () => oddsScreen(),
  skindrop: () => dropScreen(),
  pause: () => `<div class="screen center"><div class="panel" style="width:26em;text-align:center"><h2>Paused</h2>
      <div class="menu" style="width:100%;margin:0"><button class="btn primary" data-resume>Resume</button><button class="btn" data-change>Change unit</button><button class="btn" data-go="settings">Settings</button><button class="btn" data-go="howto">How to Play</button><button class="btn" data-menu>Main menu</button></div>
      <div style="margin-top:1em;text-align:left">${fastRow().replace('width:24em', '')}</div></div></div>`,
};

// ---- touch: the Settings section, and How to Play written for thumbs ----
const sw = (attr, on, label) => `<button class="switch" role="switch" ${attr} aria-checked="${!!on}" aria-label="${label}"></button>`;
const dimNote = (t) => `<br><small style="color:var(--dim)">${t}</small>`;
// a phone or tablet with no keyboard seen has no use for the key list
const noKeys = () => document.documentElement.classList.contains('mobile') && !input.sawKey;
const touchSettings = () => {
  if (!touch.supported) return ''; const o = touch.opts, na = '<span class="val" style="min-width:0">Not available on this device</span>';
  return `<h3>Touch controls</h3>
      <div class="row"><label>Touch look sensitivity</label><span><input type="range" data-tset="sens" min="0.4" max="2.5" step="0.05" value="${o.sens}"> <span class="val" id="v-tsens">${Number(o.sens).toFixed(2)}</span></span></div>
      <div class="row"><label>Gyro aiming${dimNote('Tilt the phone to fine-tune your aim')}</label>${touch.gyroOk ? sw('data-gyro', o.gyro, 'Gyro aiming') : na}</div>
      <div class="row"><label>Aim assist on touch${dimNote('Slows the view near a target and pulls slightly toward it. Touch only, never the mouse')}</label>${sw('data-topt="assist"', o.assist, 'Aim assist on touch')}</div>
      <div class="row"><label>Vibration${dimNote('On hits and while firing')}</label>${touch.hapticsOk ? sw('data-topt="haptics"', o.haptics, 'Vibration') : na}</div>
      <div class="row"><label>Button layout${dimNote('Move, resize and fade the on-screen buttons')}</label><button class="btn small" data-go="customize">Customize controls</button></div>
      <p class="hmsg" id="t-msg" style="min-height:0"></p>`;
};
let howtoPick = '';
const howtoMode = () => howtoPick || (input.mode === 'touch' ? 'touch' : 'keys');
const howtoSwitch = () => `<div class="seg" style="margin:-.2em 0 .6em">${[['touch', 'Touch'], ['keys', 'Keyboard and mouse']].map((k) => `<button data-howto="${k[0]}" class="${howtoMode() === k[0] ? 'on' : ''}">${k[1]}</button>`).join('')}</div>`;
const howtoTouch = () => `<div class="screen center"><div class="panel"><h2>How to Play</h2>${howtoSwitch()}<div class="howto">
      <div><h3>The battle</h3><p>Two fleets meet in one sea. <b>Sink the enemy carrier to win</b>; lose yours and the battle is lost. Your side's ships, aircraft, submarines and marines fight alongside you the whole time.</p><p>If your unit is destroyed you pick a new one and go straight back in.</p>
        <h3>Everywhere</h3><p><b>Left thumb:</b> the joystick appears where your thumb lands, anywhere on the left side. <b>Right thumb:</b> drag anywhere on the right side to look and aim.</p><p><b>FIRE</b> shoots; keep your thumb on it and drag to aim while firing · <b>AIM</b> zooms (tap again to zoom out) · <b>WEAPON</b> changes weapon · <b>VIEW</b> changes camera · <b>SCORE</b> opens the score and map · the pause button is at the top · tap the <b>radar</b> to change its range.</p><p>A button such as <b>USE</b> appears when there is something to get into, take or board. Every button can be moved, resized or faded: Settings, Customize controls.</p>
        <h3>Ships</h3><p>Joystick <b>left / right</b> is the rudder. Push it firmly <b>up / down</b>, or hold <b>AHEAD / ASTERN</b>, to change the throttle: it stays where you set it. Ships gather way slowly and turn wide: plan ahead.</p><p>Aim by dragging and the turrets follow. The numbered buttons pick a turret group. AA guns and SAM launchers are worked by the crew.</p><p><b>Battlecruiser and Super Destroyer:</b> <b>SUB</b> boards the docked submarine and launches it; your crew keeps fighting the ship. In the submarine, <b>SHIP</b> takes you back and the sub's own crew brings it home to dock.</p></div>
      <div><h3>Submarines</h3><p>Steer like a ship. Hold <b>DIVE</b> or <b>SURFACE</b> to change depth · <b>SCOPE</b> raises the periscope (works at periscope depth, about 13 m) · <b>PING</b> is the active sonar: it shows contacts but gives your position away.</p><p>Attack sub: <b>TORPEDO</b> fires along your heading; aim at a ship to give it a target. To dock, come up astern of the ship on its heading: on the surface for the battlecruiser, about 9 m down for the Super Destroyer. It docks by itself when lined up, or tap <b>DOCK</b>.</p>
        <h3>Planes</h3><p>On the catapult push the <b>throttle slider</b> (right edge) to the top to launch. The joystick flies the plane: <b>up</b> nose down · <b>down</b> nose up · <b>left / right</b> bank and turn (let go and the wings level). On the fighter, leave the slider in the <b>AB</b> zone at the top for afterburner. Dragging on the right only looks around. Guns and missiles point where the nose points (the cross marker); the small winged circle shows where the plane is actually going.</p><p><b>GEAR</b> · <b>FLARES</b> · <b>LOCK</b> takes the next guided missile: hold the target near the nose until it says LOCKED, then FIRE. Hard turns bleed speed. To land: gear down, slow to about 130 kn over the stern, and touch down on the deck.</p><p><b>Bomber:</b> <b>CLOAK</b> (time limited). The yellow ring shows where bombs will fall.</p>
        <h3>Helicopters</h3><p>The <b>collective slider</b> (right edge): above the middle climbs, below descends, the middle holds your height. The joystick tilts the helicopter and it levels out when you let go. Drag on the right to turn the nose. <b>FLARES</b> · <b>WEAPON</b>.</p><p>Land gently on helipads, decks and islands. The transport carries marines; the gunship has a chin gun and guided missiles (hold the target near the centre to lock).</p></div>
      <div><h3>Marine</h3><p>Joystick to move · drag to look · <b>SPRINT</b> and <b>CROUCH</b> stay on until tapped again · <b>PRONE</b> lies down (tap again to get up) · hold <b>LEAN L</b> / <b>LEAN R</b> to lean out round cover · <b>JUMP</b> (each jump spoils your aim for a moment) · <b>RELOAD</b>.</p><p>You carry a main gun, a sidearm and a melee weapon: <b>WEAPON</b> changes between them. <b>AIM</b> brings the sight up (steadier than firing from the hip). <b>LIGHT</b> shows when a flashlight is fitted. Sights, grips, lasers, suppressors and reticle colours are fitted in the <b>Armory</b> (main menu), on its <b>Gunsmith</b> tab.</p><p><b>Melee:</b> every marine carries a knife, and every strike that lands kills. <b>MELEE</b> is a quick strike from either gun, straight back to the gun after. <b>WEAPON</b> also takes the melee weapon in hand, as the third weapon: then <b>FIRE</b> swings, each tap of <b>AIM</b> stabs (the Machete and the Tactical Hatchet chop), and <b>INSPECT</b> looks at it. You have to be at arm's length, and a raised shield stops a strike from the front: go round it. Other melee weapons are bought and chosen in the Armory (Loadout, the melee slot), where you can watch each one in your hands before buying.</p><p><b>Shields</b> are bought and chosen in the Armory (Loadout, the shield slot). The <b>SHIELD</b> button shows when you carry one: tap it to raise the shield, tap again to put it away. The <b>Heavy Ballistic Shield</b> covers you from head to toe from the front, but behind it you cannot fire, sprint, jump or crouch, and it takes 3.5 s to raise and 3.5 s to put away. The <b>Tactical Shield</b> covers you from the waist up (<b>CROUCH</b> to get nearly all of you behind it) and you fight on with the pistol: from the hip beside its edge, or tap <b>AIM</b> to aim over its top corner, which opens your head to fire. A shield stops bullets from the front only: explosions still hurt and knock you back, and your sides and back are open. Computer-controlled marines carry shields too, so go round them.</p><p>Walk up to a machine gun, a landed helicopter or (overboard) a ship, and tap the button that appears: <b>MAN GUN</b>, <b>BOARD</b>, <b>FLY</b>, <b>CLIMB</b>. As a passenger, <b>FLY</b> takes the controls.</p><p>On a Super Destroyer the hatch forward of the helipad leads below: corridors, the mess, bunk rooms, the armoury, the engine rooms, a stair tower up to the bridge, and the submarine dock.</p>
        <h3>Missiles</h3><p>A <b>RADAR LOCK</b> or <b>MISSILE</b> warning means act now: tap <b>FLARES</b>, turn hard across the missile, or get low.</p>
        <h3>Rearming</h3><p>Ammunition runs out. A yellow <b>REARM</b> marker shows the nearest place to get more.</p><p><b>Planes:</b> land on your carrier; the deck crew rearm, refuel and repair in 20 to 40 s, then tap <b>TAXI</b>. <b>Helicopters:</b> land on the carrier or a Super Destroyer's helipad and stay down for 15 to 30 s. <b>Attack sub:</b> dock with a Battlecruiser or Super Destroyer for about 30 s. Ships carry large magazines and cannot rearm.</p>
        <h3>Options</h3><p>Settings has touch sensitivity, gyro aiming (tilt the phone to fine-tune your aim), aim assist and vibration. A keyboard and mouse work at the same time as the touch controls.</p></div>
    </div><div class="actions"><button class="btn" data-go="pay">Pay: how Credits are earned</button><button class="btn primary" data-back>Back</button></div></div></div>`;

// ---- store and account screens ----
const st = { msg: '', email: '', sent: false, del: false, fresh: false };
// is the player typing in a text box on this screen? (a redraw would throw the text and the keyboard away)
const typing = () => { const a = document.activeElement; return !!(a && a.tagName === 'INPUT' && a.type === 'text' && root && root.contains(a)); };
// ---- results: the XP bar fills from where it was to where it is, one rank at a time; a click anywhere finishes it ----
const xa = { raf: 0, from: 0, to: 0, t0: 0, dur: 0, on: false };
function xpAnimDraw(xp) {
  const box = el('xpanim'); if (!box) return; const p = progress(Math.round(xp)), img = box.firstChild;
  if (img._n !== p.rank.n) { img._n = p.rank.n; img.src = rankBadgeUrl(p.rank.n, false); img.alt = p.rank.name; el('xa-name').textContent = p.rank.name; }
  el('xa-fill').style.width = (p.frac * 100).toFixed(1) + '%'; el('xa-text').textContent = xpLine(p, Math.round(xp));
  root.querySelectorAll('.prow').forEach((d) => { if (d.hidden && Number(d.dataset.rank) <= p.rank.n) d.hidden = false; });
}
function xpAnimStop(finish) { cancelAnimationFrame(xa.raf); if (xa.on && finish) xpAnimDraw(xa.to); xa.on = false; }
function xpAnimStart() {
  const x = (econ.last || {}).xp; xpAnimStop(false); if (!x) return;
  xa.from = x.from; xa.to = x.to; xa.on = true; xa.t0 = performance.now(); xa.dur = clamp(700 + (x.to - x.from) * 0.5, 1100, 2600) + 800 * ((econ.last.ranksUp || []).length);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || x.to <= x.from) return xpAnimStop(true); // no motion wanted: the result at once
  const tick = (now) => { if (!xa.on) return; const k = clamp((now - xa.t0 - 350) / xa.dur, 0, 1), e = 1 - (1 - k) ** 3; xpAnimDraw(xa.from + (xa.to - xa.from) * e); if (k < 1) xa.raf = requestAnimationFrame(tick); else xa.on = false; };
  xa.raf = requestAnimationFrame(tick);
}
// ---- Hangar ----
const hg = { tab: 'paint', sel: '', unit: 'fighter', nation: 'aethia', confirm: '', msg: '', spin: 0.6, zoom: 1, drag: false, ntext: '' }; // ntext: the unit name being typed
// ---- Armory: the tab, the Loadout slot and the outfit kind in view (the nation, the turntable and the purchase messages are the Hangar's) ----
const am = { tab: 'loadout', slot: 'main', kind: 'helmet', shield: undefined, melee: undefined };   // shield, melee: the one being looked at in that slot (undefined = the one carried)
const shop = () => cur === 'hangar' || cur === 'armory';
// the tab in view as the shared parts read it: an item kind ('paint' ... 'accessory'), 'names', 'guns' or 'loadout'
const tabNow = () => (cur === 'armory' ? (am.tab === 'outfits' ? am.kind : am.tab) : hg.tab);
// the item selected must be one of the list in view
const fixSel = () => { const k = tabNow(), it = ITEM[hg.sel]; if (['paint', 'emblem', 'helmet', 'uniform', 'accessory'].includes(k) && (!it || it.kind !== k || !ready(it.id))) hg.sel = ITEMS.find((i) => i.kind === k && ready(i.id)).id; };
const itemRow = (i) => { const own = cosmetics.owns(i.id), eq = cosmetics.isEquipped(hg.nation, i.id, hg.unit), na = !cosmetics.fits(i.id, hg.unit); return `<button class="hitem${i.id === hg.sel ? ' on' : ''}${na ? ' na' : ''}" data-item="${i.id}" style="--tier:${TIERS[i.tier].color}"><b>${i.name}</b><small>${i.kind === 'accessory' ? SLOTS[i.slot] + ' · ' : ''}${TIERS[i.tier].label}</small>${na ? `<em class="only">${ONLY_AIR}</em>` : ''}<span class="st">${eq ? 'EQUIPPED' : own ? 'OWNED' : '<i class="lock"></i>' + cosmetics.priceText(i)}</span></button>`; };
// The Loadout: six slots. Primary and pistol are the guns carried (fitted in the Gunsmith); a slot whose item is not built
// yet says "Not available yet" (never "Coming soon": those words are kept for things that cost real money).
const LOADOUT_SLOTS = [
  { k: 'main', name: 'Primary', gun: true },
  { k: 'side', name: 'Pistol', gun: true },
  { k: 'melee', name: 'Melee', melee: true },
  { k: 'shield', name: 'Shield', shield: true },
  { k: 'nvg', name: 'Gear: night vision', text: 'Night-vision goggles for dark compartments and night battles.' },
  { k: 'chute', name: 'Gear: parachute', text: 'A parachute, for leaving an aircraft in the air.' },
];
const NOT_YET = 'Not available yet';
// The shield slot: none, or one of the two shields (js/core/arsenal.js SHIELDS), per nation. Bought with Credits, here.
const shieldStats = (s) => `<div class="stat"><span>Covers</span><span>${esc(s.cover)}</span></div><div class="stat"><span>Raise · put away</span><span>${s.up.toFixed(1)} s · ${s.down.toFixed(1)} s</span></div>
      <div class="stat"><span>Walking speed</span><span>${Math.round(s.walk * 100)}% of normal</span></div><div class="stat"><span>Weapon behind it</span><span>${s.fire ? 'Pistol only' : 'None: no firing'}</span></div>
      <div class="stat"><span>Sprint · jump · crouch</span><span>${s.sprint ? 'Yes' : 'No'} · ${s.jump ? 'yes' : 'no'} · ${s.canCrouch ? 'yes' : 'no'}</span></div>`;
function shieldList() {
  const carried = loadout.set(hg.nation).shield || '', pick = am.shield ?? carried;
  const row = (id, name, small, st, tier) => `<button class="hitem${pick === id ? ' on' : ''}" data-ashield="${id}" style="--tier:${tier}"><b>${esc(name)}</b><small>${esc(small)}</small><span class="st">${st}</span></button>`;
  return '<h4 class="gshead">Shield slot</h4>' + row('', 'No shield', 'Both hands for the guns', carried ? '' : 'CARRIED', '#9aa7b0')
    + shieldsFor().map((s) => row(s.id, s.name, s.fire ? 'Pistol only behind it' : 'Full cover, no firing', carried === s.id ? 'CARRIED' : loadout.ownsShield(s.id) ? 'OWNED' : '<i class="lock"></i>' + fmtCredits(s.price), loadout.ownsShield(s.id) ? '#7fd08a' : '#ffcf4a')).join('');
}
function shieldInfo(box) {
  const N = NATIONS[hg.nation], carried = loadout.set(hg.nation).shield || '', pick = am.shield ?? carried, s = SHIELD[pick];
  const note = `<p class="hnote">${turnNote()}. Loadouts are saved for ${N.name}.</p>`, wallet = `<div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div>`;
  if (!s) {
    box.innerHTML = `<h2>No shield</h2><div class="cls" style="color:${N.color}">Shield slot · ${N.name}</div><p>Carry no shield: both hands stay on the guns, and nothing slows you down.</p>
      <div class="stat"><span>Status</span><span>${carried ? 'Not chosen' : 'Carried'}</span></div><p class="hmsg">${esc(hg.msg)}</p>
      <div class="hact">${carried ? '<button class="btn primary" data-shact="none">Carry no shield</button>' : ''}</div>${note}`;
    return;
  }
  const own = loadout.ownsShield(s.id), on = carried === s.id, short = Math.max(0, s.price - econ.credits);
  const act = on ? '<button class="btn" data-shact="none">Put it back in the locker</button>' : own ? '<button class="btn primary" data-shact="carry">Carry this shield</button>'
    : short > 0 ? `<p class="need">Need ${fmtCredits(short)} more</p><button class="btn" data-store>${store.enabled ? 'Get Credits' : 'Get Credits (store coming soon)'}</button>`
      : `<button class="btn primary" data-shact="buy">${hg.confirm === 'shield:' + s.id ? `Confirm: pay ${fmtCredits(s.price)}` : `Buy for ${fmtCredits(s.price)}`}</button>`;
  box.innerHTML = `<h2>${esc(s.name)}</h2><div class="cls" style="color:${N.color}">Shield · ${N.name}</div><p>${esc(s.desc)}</p>
      ${s.good.map((t) => `<p class="gspm good">${esc(t)}</p>`).join('')}${s.cost.map((t) => `<p class="gspm cost">${esc(t)}</p>`).join('')}
      ${shieldStats(s)}<div class="stat"><span>Price</span><span>${fmtCredits(s.price)}</span></div><div class="stat"><span>Status</span><span>${on ? 'Carried' : own ? 'Owned' : 'Preview only'}</span></div>${wallet}
      <p class="hmsg">${esc(hg.msg) || (own ? (on ? `In battle: ${input.mode === 'touch' ? 'the SHIELD button' : 'G'} raises it and puts it away.` : '') : 'You are looking at it. It is bought with Credits earned in battle and kept for good, for both nations.')}</p>
      <div class="hact">${act}</div>${note}`;
}
// The melee slot: the Navy Knife everyone has, four more bought with Credits here, and Excalibur, which is not built.
// Picking one shows it in a pair of first-person hands (meleePreview below) playing its inspect animation, owned or not.
function meleeList() {
  const carried = loadout.set(hg.nation).melee, pick = am.melee ?? carried;
  return '<h4 class="gshead">Melee slot</h4>' + meleeFor(true).map((m) => {
    const own = loadout.ownsMelee(m.id), st = !m.ready ? NOT_YET : carried === m.id ? 'CARRIED' : own ? 'OWNED' : '<i class="lock"></i>' + fmtCredits(m.price);
    return `<button class="hitem${pick === m.id ? ' on' : ''}${m.ready ? '' : ' na'}" data-amelee="${m.id}" style="--tier:${!m.ready ? '#9aa7b0' : own ? '#7fd08a' : '#ffcf4a'}"><b>${esc(m.name)}</b><small>${esc(m.special || 'Standard issue')}</small><span class="st">${st}</span></button>`;
  }).join('');
}
function meleeInfo(box) {
  const N = NATIONS[hg.nation], carried = loadout.set(hg.nation).melee, m = MELEE_BY[am.melee ?? carried] || MELEE_BY[carried];
  const note = `<p class="hnote">Loadouts are saved for ${N.name}.</p>`, wallet = `<div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div>`;
  if (!m.ready) {
    box.innerHTML = `<h2>${esc(m.name)}</h2><div class="cls" style="color:#9aa7b0">${NOT_YET}</div><p>${esc(m.desc)}</p>
      <div class="stat"><span>Price</span><span>${fmtCredits(m.price)}</span></div>${wallet}<p>This weapon is not built yet, so it cannot be bought or carried for now.</p><p class="hmsg"></p>${note}`;
    return;
  }
  const own = loadout.ownsMelee(m.id), on = carried === m.id, short = Math.max(0, m.price - econ.credits), touchOn = input.mode === 'touch';
  const act = on ? '' : own ? '<button class="btn primary" data-mlact="carry">Carry this weapon</button>'
    : short > 0 ? `<p class="need">Need ${fmtCredits(short)} more</p><button class="btn" data-store>${store.enabled ? 'Get Credits' : 'Get Credits (store coming soon)'}</button>`
      : `<button class="btn primary" data-mlact="buy">${hg.confirm === 'melee:' + m.id ? `Confirm: pay ${fmtCredits(m.price)}` : `Buy for ${fmtCredits(m.price)}`}</button>`;
  box.innerHTML = `<h2>${esc(m.name)}</h2><div class="cls" style="color:${N.color}">Melee · ${N.name}</div><p>${esc(m.desc)}</p>
      <div class="mlplay"><button class="btn small" data-mlplay="inspect">Play again</button><button class="btn small" data-mlplay="equip">Show the draw</button></div>
      ${m.special ? `<p class="gspm good">${esc(m.special)}</p>` : ''}<p class="gspm good">Every strike that lands kills</p><p class="gspm cost">Arm's length only; a raised shield stops it from the front</p>
      <div class="stat"><span>Attacks</span><span>Swing · ${m.second}</span></div><div class="stat"><span>Draw · inspect</span><span>${m.equip.toFixed(1)} s · ${m.inspect.toFixed(1)} s</span></div>
      <div class="stat"><span>Price</span><span>${m.price ? fmtCredits(m.price) : 'Standard issue'}</span></div><div class="stat"><span>Status</span><span>${on ? 'Carried' : own ? 'Owned' : 'Preview only'}</span></div>${wallet}
      <p class="hmsg">${esc(hg.msg) || (own ? `In battle: ${touchOn ? 'MELEE is a quick strike from either gun; WEAPON takes it in hand, then FIRE swings, AIM is the ' + m.second + ' and INSPECT looks at it' : 'Q is a quick strike from either gun; 3 takes it in hand, then the left button swings, the right button is the ' + m.second + ' and X looks at it'}.` : 'You are watching it in your marine\'s hands. It is bought with Credits earned in battle and kept for good, for both nations.')}</p>
      <div class="hact">${act}</div>${note}`;
}
// ---- the Armory's melee preview: a pair of first-person arms of its own, holding the weapon picked and playing its
// animations (the same tracks and the same player as in battle: js/sim/v2/meleeanim.js, meleeview.js), drawn over the studio.
// Built the first time the melee slot is opened; nothing at game start. ----
const mp = { scene: null, cam: null, arms: null, key: '', view: null, id: '', skin: '', anim: '', t: 0, len: 0, cue: 0 };
function meleePlay(anim) { const c = MELEE_BY[mp.id]; if (!c) return; mp.anim = anim; mp.t = 0; mp.len = anim === 'equip' ? c.equip : c.inspect; mp.cue = 0; }
// skin: a knife finish to hold (the Skins tab's "Inspect in your hands"); '' = the plain knife
function meleePreview(id, nat, skin = '') {
  if (!mp.scene) {
    mp.scene = new THREE.Scene(); mp.cam = new THREE.PerspectiveCamera(40, 1, 0.02, 8); mp.view = meleeView();
    const sun = new THREE.DirectionalLight(0xffe6c8, 1.7); sun.position.set(-0.5, 1, 0.8); mp.scene.add(sun, new THREE.HemisphereLight(0xcfd8e2, 0x2a2622, 0.6));
  }
  mp.scene.environment = gfx.scene.environment; mp.scene.environmentIntensity = 0.6;
  const uni = cosmetics.outfit(nat).uniform, key = nat + '|' + uni;
  if (key !== mp.key) {
    if (mp.arms) { mp.view.drop(); mp.scene.remove(mp.arms); }
    mp.arms = buildSoldier(nat, { parts: 'arms', lod: -1, uniform: uni }); mp.arms.userData.rig2.bones[2].rotation.y = 0.2; mp.arms.position.set(0, -1.68, -0.1);
    mp.arms.traverse((o) => { o.frustumCulled = false; o.castShadow = false; }); mp.scene.add(mp.arms); mp.key = key;
  }
  melee.need(); if (!melee.warm) melee.warm = (m) => { for (const k of ['map', 'normalMap', 'aoMap']) if (m[k]) gfx.renderer.initTexture(m[k]); };
  if (mp.id !== id || mp.skin !== skin) { mp.id = id; mp.skin = skin; meleePlay('inspect'); }
}
function meleePreviewDraw(dt) {
  if (!mp.arms || !mp.id) return;
  mp.view.set(mp.arms, mp.id, mp.skin);
  if (mp.anim) {
    mp.t += dt; const A = animOf(mp.id, mp.anim), cues = A && A.sounds;
    if (cues) { const k = A.len / mp.len; while (mp.cue < cues.length && mp.t * k >= cues[mp.cue][0]) { const q = cues[mp.cue++]; audio.play(q[1], { ui: true, pitch: q[2] || 1, vol: (q[3] ?? 1) * 0.7 }); } }
    if (mp.t >= mp.len) { mp.anim = ''; mp.t = 0; }
  }
  const P = mp.view.pose(mp.anim, mp.t, mp.len, null); mp.view.blur(P.blur, mp.scene);
  // the hands in the middle of the gap between the two panels, seen from a step further back than in battle (the whole of a twirl stays in the picture)
  const c = mp.cam, dr = el('hdrag'), r = dr ? dr.getBoundingClientRect() : null; c.aspect = gfx.w / gfx.h; c.position.set(0.015, -0.03, 0.5); c.updateProjectionMatrix();
  if (r && r.width) c.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - (r.left + r.width / 2), 0, innerWidth, innerHeight); else if (c.view) c.clearViewOffset();
  const R = gfx.renderer, ac = R.autoClear; R.autoClear = false; R.clearDepth(); R.render(mp.scene, c); R.autoClear = ac;
}
const turnNote = () => (input.mode === 'touch' ? 'Drag to turn, pinch to zoom' : 'Drag to turn, wheel to zoom');
// a carried gun ({ id, fit }) with the skin equipped on it (js/core/skininv.js), for the Loadout's bench and the marine on show
const withSkin = (g) => { const l = g && skinInv.look(g.id); return l ? { ...g, skin: l.skin, kc: l.kc } : g; };
const fitWords = (id, fit) => loadout.slots(id).filter((s) => fit[s]).map((s) => ATT[fit[s]].name).join(', ') || 'No attachments';
function loadoutList() {
  const s = loadout.carry(hg.nation), N = NATIONS[hg.nation];
  return '<p class="hnote" style="margin:0 0 .2em">What your marine carries into battle. Pick a slot to look at it.</p>' + LOADOUT_SLOTS.map((L) => {
    const on = am.slot === L.k ? ' on' : '';
    if (L.gun) { const g = s[L.k]; return `<button class="hitem${on}" data-aslot="${L.k}" style="--tier:${N.color}"><b>${esc(GUN[g.id].name)}</b><small>${L.name} · ${esc(fitWords(g.id, g.fit))}</small><span class="st">CARRIED</span></button>`; }
    if (L.melee) { const m = MELEE_BY[s.melee]; return `<button class="hitem${on}" data-aslot="melee" style="--tier:${N.color}"><b>${esc(m.name)}</b><small>Melee · one strike kills</small><span class="st">CARRIED</span></button>${am.slot === 'melee' ? meleeList() : ''}`; }
    if (L.shield) { const sh = SHIELD[s.shield]; return `<button class="hitem${on}" data-aslot="shield" style="--tier:${sh ? N.color : '#9aa7b0'}"><b>${sh ? esc(sh.name) : 'No shield'}</b><small>Shield${sh ? ' · ' + (sh.fire ? 'pistol only behind it' : 'no firing behind it') : ' · none carried'}</small><span class="st">${sh ? 'CARRIED' : ''}</span></button>${am.slot === 'shield' ? shieldList() : ''}`; }
    return `<button class="hitem na${on}" data-aslot="${L.k}" style="--tier:#9aa7b0"><b>${L.name}</b><small>${NOT_YET}</small></button>`;
  }).join('');
}
function loadoutInfo() {
  const box = el('hinfo'); if (!box) return; const L = LOADOUT_SLOTS.find((x) => x.k === am.slot) || LOADOUT_SLOTS[0], N = NATIONS[hg.nation];
  const note = `<p class="hnote">${turnNote()}. Loadouts are saved for ${N.name}.</p>`;
  if (L.gun) {
    const g = loadout.carry(hg.nation)[L.k], G = GUN[g.id], st = gunStats(g.id, g.fit);
    box.innerHTML = `<h2>${esc(G.name)}</h2><div class="cls" style="color:${N.color}">${L.name} · ${CLASS_NAMES[G.class]} · ${N.name}</div><p>${esc(G.desc)}</p>
      ${loadout.slots(g.id).map((sl) => `<div class="stat"><span>${SLOT_NAMES[sl]}</span><span>${g.fit[sl] ? esc(ATT[g.fit[sl]].name) : esc(noneName(g.id, sl))}</span></div>`).join('')}
      <div class="stat"><span>Damage · fire rate</span><span>${st.dmg.toFixed(0)} · ${st.rof.toFixed(1)}/s</span></div><div class="stat"><span>Magazine · reload</span><span>${st.mag} rounds · ${st.reload.toFixed(1)} s</span></div><div class="stat"><span>Range</span><span>${Math.round(st.rangeFar)} m</span></div>
      <p class="hmsg">${esc(hg.msg)}</p><div class="hact"><button class="btn primary" data-agun="${L.k}">Open in the Gunsmith</button></div>${note}`;
    return;
  }
  if (L.shield) return shieldInfo(box);
  if (L.melee) return meleeInfo(box);
  box.innerHTML = `<h2>${L.name}</h2><div class="cls" style="color:#9aa7b0">${NOT_YET}</div><p>${L.text}</p><p>This slot is not built yet, so there is nothing to put in it for now. Nothing here can be bought.</p><p class="hmsg"></p>${note}`;
}
// ---- the Armory's studio (js/ui/studio.js): one "display case" behind everything the Armory shows (Loadout, Gunsmith,
// Outfits). armoryLook() switches the showroom between the Hangar's open sea floor and the studio, sizes the studio to the
// item on show and gives it the nation's rim light. ----
function armoryLook(on, bench, nat = hg.nation) {
  const sc = show.scene; if (!sc) return;
  studio.show(sc, show.pivot, on, gfx.presetName()); show.room = studio.group;
  show.floor.visible = !on; show.ring.visible = !on && show.unit !== 'melee';
  if (on) {
    if (!bench) { show.dist = 5.2; show.h = 1.7; show.look = 0.95; if (show.unit === 'shield') { show.dist = 4.1; show.h = 1.45; show.look = 1.0; } }   // the marine stands nearer than a unit in the Hangar
    studio.nation(nat);
    const ud = show.model.userData, s = ud.size, H = studio.STUDIO.pedestal.height, cam = show.dist * 1.25;
    if (bench) studio.place({ floor: ud.lift - 0.4 * s, R: 0.5 * s, top: ud.lift, dist: cam, gun: true, len: s, wide: s * 0.16, turn: Math.PI / 2 + 0.5 }, sc);   // a gun hovers over the turntable
    else if (show.unit === 'shield') { const R = clamp(s * 0.42, 0.6, 1.1); studio.place({ floor: -H * R, R, top: 0.9, dist: cam }, sc); }
    else studio.place({ floor: -H * 0.75, R: 0.75, top: 1.0, dist: cam, bare: show.unit === 'melee' }, sc);   // the marine stands on it (feet at 0)
    show.sun.intensity = 0; show.hemi.intensity = 0; sc.environmentIntensity = bench ? studio.STUDIO.fill.envGun : studio.STUDIO.fill.env;
  } else {
    sc.background = show.bg; sc.fog.color.copy(show.bg); sc.fog.near = 400; sc.fog.far = 1800;
    show.sun.intensity = 3.2; show.sun.color.set(0xfff2e0); show.hemi.intensity = 0.9;
  }
}
const lockedWhy = (it) => { const r = rankInfo(it.rankOnly), left = r.xp - ranks.xp; return `Reach ${r.name} to unlock it${left > 0 ? `: ${fmtXp(left)} XP to go` : ''}. It cannot be bought.`; };
const ONLY_AIR = 'Jets and helicopters only';
// The unit on show is the player's choice ("Show on"): selecting an item never changes it. A paint that unit cannot
// wear is not drawn on it; the unit stays as it is equipped now.
function hangarPreview() {
  // the Gunsmith: the gun on the bench, with the part being tried on, side on at first (then it turns slowly over the studio's turntable, still while dragged)
  const tab = tabNow(), bench = (gun) => { const was = show.unit; showroomSet({ nation: hg.nation, unit: 'gun', gun }); if (was !== 'gun' && show.pivot) show.pivot.rotation.y = 0; };
  if (tab === 'guns') return bench(gunsmith.preview(hg.nation));
  // the Skins tab: the skinned gun on the bench, a knife on the stand or in a pair of hands (js/ui/skinsui.js)
  if (tab === 'skins') { const p = skinsUi.preview(); if (!p) { showroomSet({ nation: hg.nation, unit: 'marine' }); return; }
    if (p.unit === 'gun') return bench(p.gun);
    if (p.unit === 'melee') { showroomSet({ nation: hg.nation, unit: 'melee', melee: p.melee }); meleePreview(p.melee, hg.nation, p.skin); return; }
    const was = show.unit; showroomSet({ nation: hg.nation, unit: 'knife', melee: p.melee, skin: p.skin }); if (was !== 'knife' && show.pivot) show.pivot.rotation.y = 0; return; }
  // the Loadout: the gun in the slot as it is fitted, or the marine as dressed for a slot that holds nothing yet
  if (tab === 'loadout') { const L = LOADOUT_SLOTS.find((x) => x.k === am.slot), s = loadout.carry(hg.nation); if (L && L.gun) return bench(withSkin({ id: s[L.k].id, fit: s[L.k].fit }));
    /* a melee weapon in the hands (meleePreview) */ if (L && L.melee) { const id = am.melee ?? s.melee; if (MELEE_BY[id] && MELEE_BY[id].ready) { showroomSet({ nation: hg.nation, unit: 'melee', melee: id }); meleePreview(id, hg.nation); return; } }
    /* the shield on show, turning */ if (L && L.shield && SHIELD[am.shield ?? s.shield]) { const was = show.unit; showroomSet({ nation: hg.nation, unit: 'shield', shield: am.shield ?? s.shield }); if (was !== 'shield' && show.pivot) show.pivot.rotation.y = Math.PI + 0.15; return; }   /* (its face to the viewer first) */showroomSet({ nation: hg.nation, unit: 'marine', outfit: cosmetics.outfit(hg.nation) }); return; }
  if (tab === 'names') { showroomSet({ nation: hg.nation, unit: hg.unit, paint: cosmetics.paintFor(hg.nation, hg.unit) }); return; } // the unit as it is painted now
  const it = ITEM[hg.sel]; if (!it) return;
  if (it.kind === 'paint') showroomSet({ nation: hg.nation, unit: hg.unit, paint: cosmetics.fits(it.id, hg.unit) ? it.key : cosmetics.paintFor(hg.nation, hg.unit) });
  else if (it.kind === 'emblem') showroomSet({ nation: hg.nation, unit: hg.unit, paint: cosmetics.paintFor(hg.nation, hg.unit), emblem: it.key });
  else { const o = cosmetics.outfit(hg.nation); if (it.kind === 'helmet') o.helmet = it.key; else if (it.kind === 'uniform') o.uniform = it.key; else { o.acc = o.acc.filter((k) => ITEM['acc.' + k].slot !== it.slot); if (o.acc.length >= MAX_ACCESSORIES) o.acc.pop(); o.acc.push(it.key); } showroomSet({ nation: hg.nation, unit: 'marine', outfit: o }); }
}
// The Names tab's card: the unit, the name it carries, a box to type a new one, the price and the two-step button.
// The first press checks the name (js/core/namefilter.js) and asks; the second pays (5,000 the first time, 2,000 to rename).
function nameInfo() {
  const box = el('hinfo'); if (!box) return;
  const k = hg.unit, d = UNITS[k], cur = names.unit(hg.nation, k), price = names.price(hg.nation, k), short = Math.max(0, price - econ.credits), asking = hg.confirm === 'name:' + k;
  const act = short > 0 ? `<p class="need">Need ${fmtCredits(short)} more</p><button class="btn" data-store>${store.enabled ? 'Get Credits' : 'Get Credits (store coming soon)'}</button>`
    : asking ? `<button class="btn primary" data-nameunit>Confirm: pay ${fmtCredits(price)}</button><button class="btn" data-namecancel>Cancel</button>`
      : `<button class="btn primary" data-nameunit>${cur ? `Rename for ${fmtCredits(price)}` : `Name it for ${fmtCredits(price)}`}</button>`;
  box.innerHTML = `<h2>${d.label}</h2><div class="cls" style="color:${NATIONS[hg.nation].color}">${NATIONS[hg.nation].classes[k]}</div>
    <div class="namecard${cur || asking ? '' : ' none'}"><small>${asking ? (cur ? `Rename ${esc(cur)} to` : 'Name it') : cur ? 'Named' : 'No name yet'}</small><b>${asking ? esc(hg.ntext) : cur ? esc(cur) : d.label}</b></div>
    <p>Give your ${d.label} a name of its own. It is shown in the kill feed when it destroys an enemy ("Extro corvette was destroyed by <b>${esc(cur || 'DeathBringer')}</b>!"), on this card and on the results screen.</p>
    ${asking ? '' : `<label class="field">${cur ? 'New name' : 'Name'}${nameInput('un-name', hg.ntext, cur ? 'A new name' : 'A name for it')}</label><p class="hnote">${nameRules} Offensive names are not allowed.</p>`}
    <div class="stat"><span>${cur ? 'Rename' : 'First name'}</span><span>${fmtCredits(price)}</span></div><div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div>
    <p class="hmsg" id="un-msg">${esc(hg.msg)}</p>
    <div class="hact">${act}</div><p class="hnote">Names are saved for ${NATIONS[hg.nation].name}: your ${NATIONS[otherNation(hg.nation)].name} ${d.label} can carry a different one. A name is a look only.</p>`;
}
// Buying a melee weapon or a shield in the Armory. A reason it cannot be bought is said at once; the first press asks,
// the second pays. With an account the server checks the balance and takes the Credits (store.buyArmory), and `redraw`
// runs when it has answered. Returns true when the page has been dealt with here (the caller then leaves it alone).
function armoryBuy(key, fn, then, redraw) {
  const done = 'Bought and carried. It is yours for good.';
  if (hg.busy) return true;
  const q = loadout.quote(fn); if (!q.ok) { hg.confirm = ''; hg.msg = loadout.why(q); return false; }
  if (q.owned) { hg.confirm = ''; then(); hg.msg = done; return false; }
  if (econ.credits < q.price) { hg.confirm = ''; hg.msg = loadout.why({ need: q.price - econ.credits }); return false; }
  if (hg.confirm !== key) { hg.confirm = key; hangarInfo(); return true; }
  hg.confirm = '';
  if (!store.signedIn) { const r = fn(); hg.msg = r.ok ? done : loadout.why(r); if (r.ok) then(); return false; }
  hg.busy = true; hg.msg = 'Buying…'; hangarInfo();
  store.buyArmory(q.id).then((r) => { hg.busy = false; hg.msg = r.ok ? done : store.whyNot(r); if (r.ok) then(); redraw(); });
  return true;
}
function hangarInfo() {
  const tab = tabNow();
  if (tab === 'guns') { const box = el('hinfo'); if (box) box.innerHTML = gunsmith.info(hg.nation); return; }   // (the reticle's picture is drawn with the next frame: renderShowroom)
  if (tab === 'loadout') return loadoutInfo();
  if (tab === 'skins') { const box = el('hinfo'); if (box) box.innerHTML = skinsUi.info(hg.nation); return; }
  if (tab === 'names') return nameInfo();
  const box = el('hinfo'), it = ITEM[hg.sel]; if (!box || !it) return;
  const own = cosmetics.owns(it.id), eq = cosmetics.isEquipped(hg.nation, it.id, hg.unit), short = Math.max(0, it.price - econ.credits), T = TIERS[it.tier];
  const na = !cosmetics.fits(it.id, hg.unit), allLabel = it.air ? 'Apply to every aircraft' : 'Apply to all units';
  const tryAir = na ? '<button class="btn" data-hair>Preview on an aircraft</button>' : '';
  let act;
  if (!own && it.rankOnly) act = `<p class="need">${lockedWhy(it)}</p><button class="btn" data-go="ranks">See the ranks</button>`;
  else if (it.kind === 'emblem') act = it.key ? `<button class="btn primary" data-equip="${it.id}">${eq ? 'Take it off' : 'Wear on every unit'}</button>` : eq ? '' : `<button class="btn primary" data-equip="${it.id}">Wear the nation insignia</button>`;
  else if (!own) act = (short > 0 ? `<p class="need">Need ${fmtCredits(short)} more</p><button class="btn" data-store>${store.enabled ? 'Get Credits' : 'Get Credits (store coming soon)'}</button>`
    : `<button class="btn primary" data-buy="${it.id}">${hg.confirm === it.id ? `Confirm: pay ${fmtCredits(it.price)}` : `Buy for ${fmtCredits(it.price)}`}</button>`) + tryAir;
  else if (it.kind === 'paint') act = (na ? tryAir : `<button class="btn primary" data-equip="${it.id}">${eq ? 'Remove from' : 'Paint'} the ${UNITS[hg.unit].label}</button>`) + `<button class="btn" data-equip="${it.id}" data-all="1">${allLabel}</button>`;
  else act = `<button class="btn primary" data-equip="${it.id}">${eq ? 'Unequip' : 'Equip'}</button>`;
  box.innerHTML = `<h2 style="color:${T.color}">${it.name}</h2><div class="cls" style="color:${T.color}">${T.label}${it.kind === 'accessory' ? ' · ' + SLOTS[it.slot] : ''}</div><p>${it.desc}</p>
    ${it.pair && !own ? `<p>Comes with: ${ITEM[it.pair].name} (${ITEM[it.pair].kind}).</p>` : ''}
    <div class="stat"><span>Price</span><span>${cosmetics.priceText(it)}</span></div><div class="stat"><span>Status</span><span>${eq ? 'Equipped' : own ? 'Owned' : na ? 'Not owned' : 'Preview only'}</span></div><div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div>
    <p class="hmsg">${hg.msg || (it.kind === 'emblem' ? (own ? 'Worn where the nation insignia is painted: hull, turrets, wings and fin. Only your own units wear it.' : 'You are looking at it on your unit. Looks only.') : na ? `${ONLY_AIR}: the ${UNITS[hg.unit].label} cannot wear it, so it is shown as it is.` : own ? '' : 'You are trying it on. Looks only: nothing here changes how a unit performs.')}</p>
    <div class="hact">${act}</div><p class="hnote">${input.mode === 'touch' ? 'Drag to turn, pinch to zoom' : 'Drag to turn, wheel to zoom'}. Equipped looks are saved for ${NATIONS[hg.nation].name}.</p>`;
}

function unitInfo() {
  const d = UNITS[unit], N = NATIONS[nation], box = el('unitinfo'); if (!box) return;
  const sp = d.kind === 'soldier' ? `${d.speed.toFixed(0)} m/s running` : `${Math.round(d.speed / KTS)} kn`;
  const wl = d.weapons.length ? d.weapons.map((w) => WEAPONS[w].name).join(', ') : 'None';
  const extra = d.kind === 'jet' ? `<div class="stat"><span>Stall speed</span><span>${Math.round(d.stall / KTS)} kn</span></div><div class="stat"><span>G limit</span><span>${d.gLimit} g</span></div>` : d.kind === 'sub' ? `<div class="stat"><span>Sonar range</span><span>${(d.sonar / 1000).toFixed(1)} km</span></div>` : '';
  const sdAfloat = world.units.some((u) => u.type === 'superdestroyer' && u.nation === nation && u.alive);
  const dockOpt = d.kind === 'sub' ? `<div class="startopt seg"><button data-dock="0" class="${startDock ? '' : 'on'}">Start at sea</button><button data-dock="1" class="${startDock ? 'on' : ''}">Start in the battlecruiser dock</button></div>`
    : d.kind === 'soldier' && sdAfloat ? `<div class="startopt seg"><button data-msd="0" class="${startSD ? '' : 'on'}">Start on the carrier</button><button data-msd="1" class="${startSD ? 'on' : ''}">Start on the Super Destroyer</button></div>` : '';
  const locked = !cosmetics.unlocked(unit), short = locked ? d.unlock - econ.credits : 0;
  const big = d.manualAA ? '<div class="stat"><span>Armament</span><span>12 triple turrets, 10 SAM launchers, 8 AA guns</span></div><div class="stat"><span>Hull sonar</span><span>2.8 km</span></div><div class="stat"><span>Carries</span><span>1 attack submarine (underwater dock), helipad</span></div>' : '';
  const action = !locked ? '<button class="btn primary" data-deploy>Deploy</button>'
    : `<div class="stat"><span>Unlock price</span><span>${fmtCredits(d.unlock)}</span></div><div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div><p class="hnote">One purchase unlocks it for both nations, for good.</p>`
      + (short > 0 ? `<p class="need">Need ${fmtCredits(short)} more</p>${store.enabled ? '<button class="btn" data-store>Get Credits</button>' : '<p class="hnote">Store coming soon. Credits are earned in battle.</p>'}`
        : `<button class="btn primary" data-unlock>${ul.confirm ? `Confirm: spend ${fmtCredits(d.unlock)}` : `Unlock for ${fmtCredits(d.unlock)}`}</button>`) + `<p class="hmsg">${ul.msg}</p>`;
  const where = d.kind === 'jet' ? 'Starts on the carrier catapult.' : d.kind === 'heli' ? 'Starts on the carrier helipad.' : d.kind === 'soldier' ? 'Starts on the carrier flight deck, next to the helipad.' : d.manualAA ? 'You take command of your side\'s Super Destroyer, or a new one joins the battle. There is never more than one a side.' : d.kind === 'ship' ? 'You take command of one of the fleet\'s ships.' : '';
  const cname = names.unit(nation, unit);
  box.innerHTML = `<h2>${d.label}</h2><div class="cls">${N.classes[unit]}${cname ? ` · <b class="uname">${esc(cname)}</b>` : ''}</div><p>${d.blurb}</p>
    <div class="stat"><span>Role</span><span>${d.role}</span></div><div class="stat"><span>Crew</span><span>${d.crew.toLocaleString('en-US')}</span></div><div class="stat"><span>Top speed</span><span>${sp}</span></div>
    <div class="stat"><span>Weapons</span><span>${wl}</span></div><div class="stat"><span>Radar range</span><span>${(d.radar / 1000).toFixed(1)} km</span></div>${extra}${big}
    <p style="margin-top:1em;font-size:.88em">${where}</p>${locked ? '' : dockOpt}
    ${action}`;
}

function showroomSet(custom = null) {
  const nation_ = custom ? custom.nation : nation, unit_ = custom ? custom.unit : unit;
  if (!show.scene) {
    show.scene = new THREE.Scene(); show.bg = new THREE.Color(0x0b1c2b); show.scene.background = show.bg; show.scene.environment = gfx.scene.environment; show.scene.environmentIntensity = 0.6;
    show.scene.fog = new THREE.Fog(0x0b1c2b, 400, 1800);
    const sun = new THREE.DirectionalLight(0xfff2e0, 3.2); sun.position.set(-0.6, 1, 0.7); show.sun = sun; show.hemi = new THREE.HemisphereLight(0xbcd6f0, 0x1a2835, 0.9); show.scene.add(sun, show.hemi);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(900, 64), new THREE.MeshStandardMaterial({ color: 0x0f2a3d, roughness: 0.25, metalness: 0.6 })); floor.rotation.x = -Math.PI / 2; show.scene.add(floor); show.floor = floor;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96), new THREE.MeshBasicMaterial({ color: 0x5aa9ff, transparent: true, opacity: 0.5 })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; show.scene.add(ring); show.ring = ring;
    show.cam = new THREE.PerspectiveCamera(32, 1, 0.5, 4000); show.pivot = new THREE.Group(); show.scene.add(show.pivot);
  }
  const emblem_ = custom && custom.emblem !== undefined ? custom.emblem : cosmetics.emblemFor(nation_);
  const key = nation_ + ':' + unit_ + ':' + emblem_ + (custom ? ':' + (custom.paint || '') + ':' + JSON.stringify(custom.outfit || '') + JSON.stringify(custom.gun || '') + (custom.gun ? ':' + guns.version : '') : '') + (unit_ === 'marine' ? JSON.stringify(loadout.carry(nation_).main) + loadout.carry(nation_).shield + shields.version : '') + (unit_ === 'shield' ? ':' + custom.shield + ':' + shields.version : '') + (unit_ === 'knife' ? ':' + custom.melee + ':' + custom.skin + ':' + melee.version : '') + (unit_ === 'marine' ? ':' + JSON.stringify(skinInv.look(loadout.carry(nation_).main.id)) : '');
  if (unit_ === 'knife') melee.need();
  if (unit_ === 'shield' || (unit_ === 'marine' && loadout.carry(nation_).shield)) shields.need();   // and a shield's
  if (unit_ === 'marine' || unit_ === 'gun') guns.need();   // the Hangar's marine and the Gunsmith's bench: gun model files are wanted from here on
  show.unit = unit_; show.custom = custom; show.paint = custom ? custom.paint || '' : cosmetics.paintFor(nation_, unit_);
  if (!show.cache[key]) {
    const nation = nation_, unit = unit_; // the build below uses these names
    let g; if (unit === 'marine') { g = buildSoldier(nation, { role: 'marine', ...(custom && custom.outfit ? custom.outfit : cosmetics.outfit(nation)), gun: withSkin(loadout.carry(nation).main), shield: loadout.carry(nation).shield || undefined }); g.userData.size = 2.6; g.userData.lift = 0; } // (holding the main gun as fitted in the Gunsmith)
    else if (unit === 'shield') { g = new THREE.Group(); const m = buildShield(custom.shield, nation, { lod: 0 }), h = m.userData.cfg.h; g.add(m); g.userData.size = Math.max(1.5, h * 1.25); g.userData.lift = h > 1.5 ? 0.02 : 0.5; g.userData.shield = true; }   // a shield on show in the Armory: standing, turning
    else if (unit === 'melee') { g = new THREE.Group(); g.userData.size = 1.6; g.userData.lift = 0; g.userData.melee = true; }   // (the weapon itself is drawn in a pair of hands, over the room: meleePreviewDraw)
    else if (unit === 'knife') { // a knife on the Skins tab's stand: side on at chest height, turning (item 13)
      g = new THREE.Group(); const m = buildMelee(custom.melee, { lod: 0, skin: custom.skin }), turn = new THREE.Group(); m.position.set(0, 0, 0); turn.rotation.set(0, Math.PI / 2, 0); turn.add(m); g.add(turn);
      g.userData.size = 0.3; g.userData.lift = 1.3; g.userData.gun = true; }
    else if (unit === 'gun') { // a gun on the Gunsmith's bench: held at chest height, turned side on, its middle over the pivot
      g = new THREE.Group(); const m = buildGun(custom.gun.id, custom.gun.fit, { lod: 0, skin: custom.gun.skin || null, kc: custom.gun.kc ?? null }), ud = m.userData, turn = new THREE.Group();
      if (ud.beam) { ud.beam.visible = false; if (ud.beam.userData.dot) ud.beam.userData.dot.visible = false; }   // on the bench the laser unit shows; its beam and dot are not drawn
      // (a machine pistol says where it ends at the back, rearZ: it is centred and sized by its real length, stock and suppressor and all)
      const mp = ud.rearZ !== null && ud.rearZ !== undefined;
      m.position.set(0, mp ? 0.06 : ud.pistol ? 0.02 : -0.03, mp ? -(ud.rearZ + ud.muzzle.z) / 2 : -(ud.butt.z * (ud.pistol ? 0.1 : 1) + ud.muzzle.z) / 2); turn.rotation.y = Math.PI / 2 + 0.5; turn.add(m); g.add(turn);
      g.userData.size = mp ? Math.max(0.5, (ud.rearZ - ud.muzzle.z) * 1.12) : Math.max(0.42, ud.pistol ? ud.len : ud.butt.z - ud.muzzle.z); g.userData.lift = 1.3; g.userData.gun = true;
    }
    else { g = BUILDERS[unit](nation, 0); applyPaint(g, nation, custom ? custom.paint : cosmetics.paintFor(nation, unit)); applyEmblem(g, nation, emblem_); const m = g.userData.model, d = m.dims; g.userData.size = Math.max(d.length, d.span || 0, d.beam || 0); g.userData.lift = UNITS[unit].kind === 'jet' || UNITS[unit].kind === 'heli' ? m.gearHeight : UNITS[unit].kind === 'sub' ? d.draft + 1 : d.draft + 0.5; if (m.gear) for (const gr of m.gear) gr.visible = true; if (m.burners) for (const b of m.burners) b.visible = false; }
    show.cache[key] = g; show.keys = show.keys || []; show.keys.push(key); if (show.keys.length > 14) delete show.cache[show.keys.shift()]; // keep the cache small
  }
  if (show.model !== show.cache[key]) studio.hold();   // a new item on show: it stands still a moment before it turns
  if (show.model) show.pivot.remove(show.model);
  show.model = show.cache[key]; show.model.position.y = show.model.userData.lift; show.pivot.add(show.model);
  const s = show.model.userData.size; show.ring.scale.setScalar(s * 0.62); show.dist = s * 1.85 + 3; /* far enough that the whole unit fits between the two panels at any angle */ show.h = s * 0.26 + 1.0; show.look = show.model.userData.lift + s * 0.07;
  show.scene.environmentIntensity = (unit_ === 'gun' || unit_ === 'knife') ? 2.2 : 0.6; // (a dark gun needs more of the sky on it to show its shape)
  // a gun is sized to the gap between the two panels (wide on a desktop, narrow on a phone), whatever is fitted to its muzzle
  if (unit_ === 'gun' || unit_ === 'knife') { const dr = el('hdrag'), free = dr && dr.clientWidth ? dr.clientWidth / innerWidth : 0.45; show.dist = Math.max(s * 1.1, s / (0.78 * free * 2 * Math.tan((16 * Math.PI) / 180) * (gfx.w / gfx.h)) / 1.27); show.h = show.model.userData.lift + s * 0.08; show.look = show.model.userData.lift; show.ring.scale.setScalar(0.7); }
  show.ring.material.color.set(NATIONS[nation_].color);
  armoryLook(cur === 'armory', unit_ === 'gun' || unit_ === 'knife', nation_);
}

export const menus = {
  showroomActive: false,
  init(a) {
    app = a; root = el('screens');
    guns.onLoad(() => { if (show.model && show.model.userData.gun && show.custom) showroomSet(show.custom); });
    shields.onLoad(() => { if (show.model && show.custom && (show.unit === 'shield' || show.unit === 'marine') && this.showroomActive) showroomSet(show.custom); });
    melee.onLoad(() => { if (show.model && show.custom && show.unit === 'knife' && this.showroomActive) showroomSet(show.custom); });   // a knife's model file arrived: the Skins tab's stand takes it   // a shield's model file arrived   // a gun's model file arrived: the bench takes it
    // the account's balance arrives a moment after the page: the screens that show Credits redraw when it does
    store.onChange = () => { if (cur === 'title' || cur === 'units' || (shop() && !typing()) || cur === 'ranks') this.refresh(); };
    // Enter in a name box presses its button; typing a different unit name takes back a "Confirm"
    root.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !e.target.id) return; const b = e.target.id === 'cs-name' ? root.querySelector('[data-cssave]') : e.target.id === 'un-name' ? root.querySelector('[data-nameunit]') : null; if (b) { e.preventDefault(); b.click(); } });
    root.addEventListener('click', (e) => { if (cur === 'results' && xa.on) xpAnimStop(true); this.click(e); }); // any click finishes the XP bar
    const pts = new Map(), spread = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
    root.addEventListener('pointerdown', (e) => { if (shop() && e.target.id === 'hdrag') { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); hg.drag = true; hg.px = e.clientX; if (pts.size === 2) hg.pinch = spread(); try { e.target.setPointerCapture(e.pointerId); } catch { /* a made-up pointer */ } } });
    root.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
      if (pts.size === 2 && hg.pinch) { const d = spread(); hg.zoom = clamp(hg.zoom * hg.pinch / d, 0.35, 1.6); hg.pinch = d; }   // fingers apart: closer
      else if (hg.drag && show.pivot) { show.pivot.rotation.y += (e.clientX - hg.px) * 0.01; hg.px = e.clientX; }
    });
    const lift = (e) => { pts.delete(e.pointerId); hg.pinch = 0; hg.drag = pts.size > 0; if (hg.drag) hg.px = [...pts.values()][0].x; };
    root.addEventListener('pointerup', lift); root.addEventListener('pointercancel', lift);
    root.addEventListener('wheel', (e) => { if (shop() && e.target.id === 'hdrag') hg.zoom = clamp(hg.zoom * (e.deltaY > 0 ? 1.1 : 0.9), 0.35, 1.6); }, { passive: true });
    root.addEventListener('change', (e) => { if (e.target.dataset.hunit !== undefined) { hg.unit = e.target.value; this.refresh(); } });
    root.addEventListener('pointerover', (e) => { const b = e.target.closest('button'); if (b && b !== this._hov) { this._hov = b; audio.play('hover'); } else if (!b) this._hov = null; }); root.addEventListener('input', (e) => this.inputEv(e));
    // the Gunsmith's sight cards: the one under the mouse is shown on the bench's gun (a finger taps instead: gunsmith.click)
    const sightHover = (e, leave) => { if (cur !== 'armory' || am.tab !== 'guns' || e.pointerType !== 'mouse') return; const c = leave ? null : e.target.closest('[data-gscard]'); if (leave && e.relatedTarget && root.contains(e.relatedTarget)) return; if (gunsmith.hover(c ? c.dataset : null)) hangarPreview(); };
    root.addEventListener('pointerover', (e) => sightHover(e, false)); root.addEventListener('pointerout', (e) => sightHover(e, true));
    el('notice').addEventListener('click', (e) => { if (e.target.dataset.act && this._noticeFn) this._noticeFn(); el('notice').hidden = true; });
    nation = save.data.last.nation; unit = save.data.last.unit;
  },
  show(name, o = {}) {
    // first play (and the first visit after signing in to a fresh account): the title screen asks for a callsign, once
    if (name === 'title' && names.ask) { name = 'callsign'; cs.first = true; cs.msg = ''; stack = []; }
    else if (name === 'callsign' && cur !== 'callsign') { cs.first = !!o.first; cs.msg = ''; }
    if (cur && cur !== 'intro' && name !== cur && ((name === 'callsign' && !cs.first) || name === 'settings' || name === 'howto' || name === 'pay' || name === 'hangar' || name === 'armory' || name === 'store' || name === 'account' || name === 'ranks' || name === 'customize' || name === 'warreport' || name === 'skinodds' || name === 'skindrop')) stack.push(cur); else if (name === 'title' || name === 'pause' || (name === 'units' && o.redeploy)) stack = [];
    if (name === 'results') opts = o;
    if (name === 'units') { opts = o; if (o.redeploy) nation = world.playerNation; }
    if ((name === 'hangar' || name === 'armory') && !hg.seen) { hg.seen = true; hg.nation = world.playerNation || nation; }   // the first visit opens on the nation being played
    xpAnimStop(false);
    if (cur === 'customize' && name !== 'customize') touch.customizeClose();
    cur = name; if (shop()) fixSel(); root.innerHTML = SCREENS[name]();
    audio.screen(name, name === 'units' ? nation : world.playerNation || nation);   // the menu music follows the screen (MUSIC_SCREENS)
    if (name === 'customize') touch.customizeOpen();
    if (name === 'results') xpAnimStart(); this.showroomActive = name === 'units' || name === 'hangar' || name === 'armory';
    if (app) app.syncHud(); // a menu is open: the battle HUD goes
    if (name === 'hangar' || name === 'armory') { hangarPreview(); hangarInfo(); }
    if (name === 'store' && store.signedIn && !store.packs) store.loadPacks().then(() => { if (cur === 'store') this.refresh(); });
    if (name === 'account' && store.signedIn && !st.fresh) { st.fresh = true; store.refresh().then(() => { if (cur === 'account') this.refresh(); }); }
    if (name === 'units') { loreI++; clearInterval(loreT); loreT = setInterval(() => { const t = el('lore-text'), b = t && t.parentNode; if (!t || cur !== 'units') { clearInterval(loreT); return; } loreI++; t.textContent = loreLine(b.dataset.lore, nation, loreI); }, STORY_RULES.lore.every * 1000); }
    if (name === 'units') { showroomSet(); unitInfo(); document.documentElement.style.setProperty('--nation', NATIONS[nation].color); }
    if (name === 'settings') this.syncFast();
  },
  refresh() { const st = stack; this.show(cur, opts); stack = st; },
  get open() { return cur !== null; },
  // what the showroom is showing now (checks): the unit, the paint scheme given to it, and whether the scheme added parts (the jaws)
  // the XP bar on the results screen (checks): finish it now, or draw it part-way (0 to 1)
  xpAnim: { skip: () => xpAnimStop(true), at: (k) => { xpAnimStop(false); xpAnimDraw(xa.from + (xa.to - xa.from) * k); }, get on() { return xa.on; } },
  // (also for checks: the screen that is open, whether the Armory's room is drawn, and whether a laser beam is drawn on the gun on show: null = no laser)
  get meleeShown() { return { id: mp.id, anim: mp.anim, t: mp.t, len: mp.len }; },   // the Armory's melee preview (checks)
  get showing() { let beam = null; if (show.model) show.model.traverse((o) => { if (o.name === 'laser') beam = o.visible; }); return { screen: cur, unit: show.unit, paint: show.paint, extra: !!(show.model && show.model.getObjectByName('paint-extra')), room: !!(show.room && show.room.visible), beam, gun: show.unit === 'gun' && show.custom && show.custom.gun ? { id: show.custom.gun.id, fit: { ...show.custom.gun.fit }, stock: !!(show.model && show.model.getObjectByName('stock_lod0')) } : null }; },   // (stock: a stock part is drawn on the bench's gun)
  hide() { if (cur === 'customize') touch.customizeClose(); cur = null; root.innerHTML = ''; this.showroomActive = false; stack = []; if (app) app.syncHud(); },
  // (the list is copied before show(): show() adds the screen being left to it, which would make Back go forward again)
  back() { if (cur === 'pause') { app.resume(); return; } const prev = stack.pop(); if (prev) { const s = stack.slice(); this.show(prev, opts); stack = s; } else if (cur === 'nation' || cur === 'units') this.show(cur === 'units' ? 'nation' : 'title'); else this.show(app.state === 'paused' ? 'pause' : 'title'); },
  syncFast() {
    root.querySelectorAll('[data-fast]').forEach((b) => b.setAttribute('aria-checked', String(save.settings.fast)));
    const seg = el('q-seg'), note = el('q-note'); if (seg) { seg.style.opacity = save.settings.fast ? 0.4 : 1; note.textContent = (save.settings.fast ? '(Fast Graphics is on)' : save.settings.quality === 'auto' ? `(auto: ${QUALITY[gfx.qName].label})` : '') + (gfxGuard.level > 0 ? ' (lowered to keep the game smooth)' : ''); }
  },
  notice(text, btn, fn) { const n = el('notice'); n.innerHTML = `<span>${text}</span>${btn ? `<button class="btn small" data-act="1">${btn}</button>` : ''}<button class="btn small">OK</button>`; n.hidden = false; this._noticeFn = fn; clearTimeout(this._nt); this._nt = setTimeout(() => { n.hidden = true; }, 12000); },
  click(e) {
    if (cur === 'intro' && !e.target.closest('button')) { intro.next(); return; } // a click or tap on the intro: the next page
    const t = e.target.closest('button, a'); if (!t || t.tagName === 'A') return; const d = t.dataset; audio.init(); audio.play('click');
    // ---- the story: the intro's Skip, the War Report's side, its map buttons and the intro again ----
    if (d.introskip !== undefined) { intro.end(); return; }
    if (d.wrnation) { wr.nation = d.wrnation; this.refresh(); return; }
    if (d.introreplay !== undefined) { intro.start(this, 'warreport'); stack = []; return; }
    if (d.wrplay) { save.settings.map = d.wrplay; save.write(); if (app.state === 'menu' && world.mapId !== wantedMap()) setTimeout(() => battle.start(world.playerNation), 30); stack = []; this.show('nation'); return; }
    if (d.fast !== undefined) { app.setFast(!save.settings.fast, true); return; }
    if (d.report !== undefined) { reportClick(e); return; } // a "Report name" control (js/ui/reportbtn.js)
    // ---- the callsign (free) ----
    if (d.cssave !== undefined) {
      const box = el('cs-name'), text = box ? box.value : '', say = (m) => { cs.msg = m; const o = el('cs-msg'); if (o) o.textContent = m; };
      const r = checkName(text); if (!r.ok) { say(r.reason); if (box) box.focus(); return; }
      const done = () => { const first = cs.first; cs.first = false; cs.msg = ''; names.asked(); if (first) this.show('title'); else this.back(); this.notice(`Your callsign is ${names.callsign}.`); };
      // with an account the server has the last word (it keeps callsigns unique); without one the save does
      if (store.signedIn) { say('Saving…'); store.setCallsign(r.name).then((a) => { if (a.ok) { names.setCallsign(r.name); done(); } else say(a.error === 'offline' ? 'The server cannot be reached. Try again in a moment.' : a.message || 'That callsign is taken or not allowed.'); }); return; }
      names.setCallsign(r.name); done(); return;
    }
    if (d.csskip !== undefined) { names.asked(); cs.first = false; this.show('title'); return; }
    // ---- a unit's own name (Hangar, Names): first press checks and asks, second press pays ----
    if (d.nunit) { hg.unit = d.nunit; hg.confirm = ''; hg.msg = ''; hg.ntext = ''; return this.refresh(); }
    if (d.namecancel !== undefined) { hg.confirm = ''; hg.msg = ''; nameInfo(); return; }
    if (d.nameunit !== undefined) {
      const key = 'name:' + hg.unit, box = el('un-name'), had = names.unit(hg.nation, hg.unit);
      if (hg.confirm !== key) {
        hg.ntext = box ? box.value : hg.ntext; const r = checkName(hg.ntext);
        if (!r.ok || r.name === had) { hg.msg = r.ok ? 'That is already its name.' : r.reason; const o = el('un-msg'); if (o) o.textContent = hg.msg; if (box) box.focus(); return; }
        hg.ntext = r.name; hg.confirm = key; hg.msg = ''; nameInfo(); return;
      }
      hg.confirm = '';
      const told = (ok, msg) => { hg.msg = ok ? `Named. Your ${UNITS[hg.unit].label} is now ${names.unit(hg.nation, hg.unit)}.` : msg || 'Could not name it.'; if (ok) hg.ntext = ''; if (cur === 'hangar') this.refresh(); };
      if (store.signedIn) { hg.msg = 'Naming…'; nameInfo(); store.nameUnit(hg.nation, hg.unit, hg.ntext).then((a) => told(a.ok, a.error === 'offline' ? 'The server cannot be reached. Purchases wait until it is back.' : a.message)); return; }
      const r = names.setUnit(hg.nation, hg.unit, hg.ntext); told(r.ok, r.reason); return;
    }
    if (d.go === 'account' && !store.signedIn && store.goSignIn()) return; // the site's sign-in page, then back
    if (d.go) { this.show(d.go); return; }
    // touch options (kept per device by js/ui/touch.js, not in the save)
    if (d.topt) { touch.setOpt(d.topt, !touch.opts[d.topt]); t.setAttribute('aria-checked', String(touch.opts[d.topt])); return; }
    if (d.gyro !== undefined) { // (an iPhone asks the player for motion access here, inside the tap)
      const want = !touch.opts.gyro;
      touch.setGyro(want).then((on) => { if (!t.isConnected) return; t.setAttribute('aria-checked', String(on)); const m = el('t-msg'); if (m) m.textContent = want && !on ? 'Motion access was refused. Allow motion and orientation access for this site in the browser, then switch this on again.' : ''; });
      return;
    }
    if (d.howto) { howtoPick = d.howto; return this.refresh(); }
    if (d.czk) { touch.customizeOpen(d.czk); t.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t)); return; }
    if (d.czreset !== undefined) { touch.customizeReset(); return; }
    if (d.back !== undefined) return this.back();
    if (d.nation) { nation = d.nation; this.show('units'); return; }
    if (d.unit) { unit = d.unit; ul.confirm = false; ul.msg = ''; root.querySelectorAll('.unitbtn').forEach((b) => b.classList.toggle('on', b.dataset.unit === unit)); showroomSet(); unitInfo(); return; }
    if (d.dock !== undefined) { startDock = d.dock === '1'; unitInfo(); return; }
    if (d.msd !== undefined) { startSD = d.msd === '1'; unitInfo(); return; }
    if (d.unlock !== undefined) { // the Super Destroyer: first press asks, second press buys (through the account when signed in)
      const id = 'unit.' + unit; if (!ul.confirm) { ul.confirm = true; ul.msg = ''; unitInfo(); return; } ul.confirm = false;
      const done = (ok, msg) => { ul.msg = ok ? 'Unlocked for both nations.' : msg || 'Could not unlock it.'; if (cur === 'units') this.refresh(); };
      if (store.signedIn) { ul.msg = 'Unlocking…'; unitInfo(); store.buyCosmetic(id).then((r) => done(r.ok, store.whyNot(r))); return; }
      done(cosmetics.buy(id).ok); return;
    }
    if (d.deploy !== undefined) { if (!cosmetics.unlocked(unit)) return; app.play(nation, unit, { dock: startDock && UNITS[unit].kind === 'sub', sd: startSD && unit === 'marine' }); return; }
    if (d.pack) { st.msg = 'Opening Stripe in a new tab. Waiting for the payment…'; this.refresh(); store.checkout(d.pack, (got) => { st.msg = got ? `Purchase complete: +${fmtCredits(got)}` : 'No payment seen yet. If you paid, your Credits will appear shortly: open Account to check.'; if (cur === 'store') this.refresh(); }).then((r) => { if (!r.ok) { st.msg = r.message || 'Could not start the checkout.'; if (cur === 'store') this.refresh(); } }); return; }
    if (d.sendcode !== undefined) { const em = (el('acct-email') || {}).value || st.email; st.email = em.trim(); st.msg = 'Sending…'; this.refresh(); store.requestCode(st.email).then((r) => { st.sent = !!r.ok; st.msg = r.ok ? 'Code sent. Check your email (it works for 10 minutes).' : r.message || 'Could not send the code.'; if (cur === 'account') this.refresh(); }); return; }
    if (d.verify !== undefined) { const code = ((el('acct-code') || {}).value || '').trim(); st.msg = 'Checking…'; store.verify(st.email, code).then((r) => { st.msg = r.ok ? 'Signed in. Your account keeps your Credits and items on any computer.' : r.message || 'That code is not right.'; if (r.ok) { st.sent = false; st.fresh = true; } if (cur === 'account') this.refresh(); }); return; }
    if (d.signout !== undefined) { store.signOut().then(() => { st.msg = 'Signed out. Playing as a guest.'; st.fresh = false; if (cur === 'account') this.refresh(); }); return; }
    if (d.delacct !== undefined) { if (!st.del) { st.del = true; st.msg = 'This removes your account, Credits and cosmetics from the server for good.'; return this.refresh(); } st.del = false; store.deleteAccount().then((r) => { st.msg = r.ok ? 'Account deleted.' : r.message || 'Could not delete the account.'; st.fresh = false; if (cur === 'account') this.refresh(); }); return; }
    // ---- the Gunsmith (js/ui/gunsmith.js): its own clicks; the lists keep their place when the page is redrawn ----
    if (cur === 'armory' && am.tab === 'guns') {
      const redraw = (keep) => {
        const a = root.querySelector('.unitlist'), b = el('hinfo'), ya = a ? a.scrollTop : 0, yb = b ? b.scrollTop : 0; this.refresh();
        const a2 = root.querySelector('.unitlist'), b2 = el('hinfo'); if (a2) a2.scrollTop = ya; if (b2) b2.scrollTop = keep ? yb : 0;
      };
      gunsmith.redraw = () => { if (cur === 'armory' && am.tab === 'guns') redraw(true); };   // (a purchase the server has just answered)
      if (gunsmith.click(d, hg.nation)) { redraw(!!d.gsact); return; }
    }
    if (d.htab) { hg.tab = d.htab; hg.confirm = ''; hg.msg = ''; hg.ntext = ''; return this.refresh(); }
    // ---- the Armory: its tabs, the outfit kinds, the Loadout's slots, and the jump from a carried gun to the Gunsmith ----
    // ---- weapon skins (item 13): the Skins tab's own clicks, and Equip on the drop screen ----
    if (cur === 'armory' && am.tab === 'skins') { const r = skinsUi.click(d); if (r === 'reveal') { this.show('skindrop'); return; } if (r) { const a = root.querySelector('.unitlist'), ya = a ? a.scrollTop : 0; this.refresh(); const a2 = root.querySelector('.unitlist'); if (a2) a2.scrollTop = ya; return; } }
    if (d.skdropequip) { const it = skinInv.item(+d.skdropequip); if (it && skinInv.equipped(SKIN[it.s].item) !== it) skinInv.equip(it.u); t.textContent = 'Equipped'; return; }
    if (d.atab) { am.tab = d.atab; hg.confirm = ''; hg.msg = ''; gunsmith.reset(); return this.refresh(); }
    if (d.akind) { am.kind = d.akind; hg.confirm = ''; hg.msg = ''; return this.refresh(); }
    if (d.aslot) { am.slot = d.aslot; hg.confirm = ''; hg.msg = ''; return this.refresh(); }
    if (d.ashield !== undefined) { am.shield = d.ashield; hg.confirm = ''; hg.msg = ''; return this.refresh(); }
    if (d.amelee !== undefined) { am.melee = d.amelee; hg.confirm = ''; hg.msg = ''; mp.id = ''; return this.refresh(); }   // (picking it again plays it again)
    if (d.mlplay) { meleePlay(d.mlplay); return; }
    if (d.mlact) {   // the melee slot: buy (two presses) or carry
      const id = am.melee ?? loadout.set(hg.nation).melee, say = (r, ok) => { hg.msg = r.ok ? ok : loadout.why(r); };
      if (d.mlact === 'carry') say(loadout.setMelee(hg.nation, id), 'This is the melee weapon your marine carries now.');
      else if (d.mlact === 'buy') {
        if (armoryBuy('melee:' + id, () => loadout.buyMelee(id), () => loadout.setMelee(hg.nation, id), () => { if (cur === 'armory') { const keep = mp.id; this.refresh(); mp.id = keep; } })) return;
      }
      const keep = mp.id; this.refresh(); mp.id = keep; return;
    }
    if (d.shact) {   // the shield slot: buy (two presses), carry, or carry none
      const id = am.shield ?? loadout.set(hg.nation).shield, say = (r, ok) => { hg.msg = r.ok ? ok : loadout.why(r); };
      if (d.shact === 'none') say(loadout.setShield(hg.nation, ''), 'No shield carried.');
      else if (d.shact === 'carry') say(loadout.setShield(hg.nation, id), 'This is the shield your marine carries now.');
      else if (d.shact === 'buy') {
        if (armoryBuy('shield:' + id, () => loadout.buyShield(id), () => loadout.setShield(hg.nation, id), () => { if (cur === 'armory') this.refresh(); })) return;
      }
      return this.refresh();
    }
    if (d.agun) { am.tab = 'guns'; gs.page = d.agun; gs.gun = ''; gs.rpick = ''; gunsmith.reset(); return this.refresh(); }
    if (d.hnation) { hg.nation = d.hnation; hg.msg = ''; hg.confirm = ''; gs.gun = ''; gs.rpick = ''; gunsmith.reset(); return this.refresh(); }
    if (d.item) { hg.sel = d.item; hg.confirm = ''; hg.msg = ''; return this.refresh(); }
    if (d.buy) { if (hg.confirm !== d.buy) { hg.confirm = d.buy; hangarInfo(); return; } hg.confirm = '';
      if (store.signedIn) { hg.msg = 'Buying…'; hangarInfo(); store.buyCosmetic(d.buy).then((r) => { hg.msg = r.ok ? 'Bought. It is yours for good.' : store.whyNot(r); if (shop()) this.refresh(); }); return; }
      const r = cosmetics.buy(d.buy); hg.msg = r.ok ? 'Bought. It is yours for good.' : r.need ? loadout.why(r) : ''; return this.refresh(); }
    if (d.hair !== undefined) { hg.unit = 'fighter'; hg.msg = ''; return this.refresh(); }   // the only way an item's screen changes the unit on show: the player asks
    if (d.equip) {
      const r = cosmetics.toggle(hg.nation, d.equip, d.all ? 'all' : hg.unit), it = ITEM[d.equip];
      hg.msg = !r.ok ? r.why : !d.all || it.kind !== 'paint' ? ''
        : (r.on ? (it.air ? 'Painted on every jet and helicopter.' : 'Painted on all units.') : (it.air ? 'Removed from every jet and helicopter.' : 'Removed from all units.')) + (r.skipped ? ' Ships and submarines cannot wear it, so they were skipped.' : '');
      if (r.ok) store.saveEquip(); return this.refresh();
    }
    if (d.store !== undefined) { if (store.enabled) this.show('store'); else { hg.msg = gs.msg = 'Store coming soon.'; if (shop()) hangarInfo(); else this.notice('Store coming soon.'); } return; }
    if (d.continue !== undefined) { this.show('units', { redeploy: true, next: true }); return; }
    if (d.resume !== undefined) return app.resume();
    if (d.change !== undefined) return app.changeUnit();
    if (d.menu !== undefined) return app.toMenu();
    if (d.q) { save.settings.quality = d.q; save.write(); gfx.applyQuality(); t.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t)); this.syncFast(); return; }
    if (d.opt) { save.settings[d.opt] = d.val; save.write(); t.parentNode.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === t));
      // a new map chosen at the battle set-up: its line under the buttons, and the battle behind the menu moves there
      if (d.opt === 'map') { const b = el('map-blurb'); if (b) b.textContent = MAPS[wantedMap()].blurb; if (app.state === 'menu' && world.mapId !== wantedMap()) setTimeout(() => battle.start(world.playerNation), 30); }
      return; }
    if (d.toggle) { save.settings[d.toggle] = !save.settings[d.toggle]; save.write(); t.setAttribute('aria-checked', String(save.settings[d.toggle])); return; }
    if (d.key) { t.classList.add('wait'); t.textContent = 'Press a key…'; input.capture = (code) => { if (code !== 'Escape') { save.settings.keys[d.key] = [code]; save.write(); } t.classList.remove('wait'); t.textContent = save.keysFor(d.key).map(keyName).join(' / '); }; return; }
    if (d.resetkeys !== undefined) { save.settings.keys = {}; save.write(); const s = stack; this.show('settings'); stack = s; }
  },
  inputEv(e) {
    const ds = e.target.dataset; if (e.target.id === 'un-name') { hg.ntext = e.target.value; return; } if (e.target.id === 'cs-name') return;
    if (ds.tset) { const v = Number(e.target.value); touch.setOpt(ds.tset, v); const o = el('v-t' + ds.tset); if (o) o.textContent = v.toFixed(2); return; }
    if (ds.cz) { touch.customizeSet(ds.cz, Number(e.target.value)); return; }
    const id = ds.set; if (!id) return; const v = Number(e.target.value), s = save.settings; s[id] = v; save.write();
    const out = el('v-' + id); if (out) out.textContent = id === 'fov' ? v + '°' : id === 'sens' ? v.toFixed(2) : Math.round(v * 100) + '%';
    if (id === 'resScale') gfx.resize(); if (id === 'fov') { gfx.camera.fov = v; gfx.camera.updateProjectionMatrix(); } if (id === 'sfx' || id === 'music' || id === 'voice') audio.setVolumes(s.sfx, s.music, s.voice);
  },
  renderShowroom(dt) {
    if (!show.scene || !show.model) return; show.t += dt;
    const inStudio = cur === 'armory' && studio.on;   // the Armory: the studio turns the item (slowly; still while dragged, again after a pause) and eases its rim light
    if (inStudio) show.pivot.rotation.y += studio.update(dt, hg.drag, show.unit === 'gun' || show.unit === 'knife', show.unit !== 'melee');
    else if (!hg.drag && show.unit !== 'gun') show.pivot.rotation.y += dt * (shop() ? 0.22 : 0.35);
    if (cur === 'armory' && am.tab === 'guns') gunsmith.drawReticle(hg.nation, show.t, gfx.renderer);   // the reticle's picture, before the frame (it uses a corner of this canvas; Prismatic drifts)
    const c = show.cam, a = 0.5, z = shop() ? hg.zoom : 1; c.aspect = gfx.w / gfx.h; c.updateProjectionMatrix();
    // the Gunsmith's gun sits in the middle of the gap between the panels, not of the screen
    const dr = show.unit === 'gun' || show.unit === 'knife' ? el('hdrag') : null;
    if (dr) { const r = dr.getBoundingClientRect(); c.setViewOffset(innerWidth, innerHeight, innerWidth / 2 - (r.left + r.width / 2), 0, innerWidth, innerHeight); } else if (c.view) c.clearViewOffset();
    c.position.set(Math.sin(a) * show.dist * 1.25 * z, show.h + show.dist * 0.2 * z, Math.cos(a) * show.dist * 1.25 * z); c.lookAt(0, show.look, 0);
    if (show.unit === 'marine') animateSoldier(show.model, shop() ? 'idle' : 'aim', show.t, 0, 0);
    const m = show.model.userData.model; if (m) for (const s of m.spinners) s.node.rotation[s.axis] += s.speed * dt * (s.blades ? 0.15 : 1);
    if (inStudio) studio.render(gfx.renderer, show.scene, c, show.pivot); else gfx.renderer.render(show.scene, c);
    if (show.unit === 'melee' && shop()) meleePreviewDraw(dt);   // the melee weapon in a pair of hands, over the room
  },
};
