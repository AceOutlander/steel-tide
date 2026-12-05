// The weapon skins in the menus (item 13): the Armory's Skins tab (inventory, every skin in the catalogue, the trade-up), the
// Drop chances screen (`skinodds`), and the free drop's reveal after a battle (`skindrop`). Drawn by js/ui/menus.js from the
// shared Hangar parts; the cards and their animated borders are css/skins.css. Nothing here touches money: a direct purchase,
// the Battle Pass and events are shown as "Coming soon".
import { RARITIES, RARITY, SKINS, SKIN, STRUCTURE, DROPS, TRADEUP, SOURCES, dropChances, nextRarity, isKnife, INSPECT } from '../core/skins.js';
import { skinInv } from '../core/skininv.js';
import { GUN, MELEE_BY } from '../core/arsenal.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const itemName = (id) => (GUN[id] ? GUN[id].name : MELEE_BY[id] ? MELEE_BY[id].name : id);
const pct = (p) => (p <= 0 ? '0%' : p >= 0.1 ? (p * 100).toFixed(1) + '%' : p >= 0.001 ? (p * 100).toFixed(2) + '%' : (p * 100).toFixed(3) + '%');
// each skin's two or three colours for its card picture (the card's own swatch: no textures)
const SW = {
  'm4a1.rusted': ['#3b3a33', '#8a4a1e', '#c07a3a'], 'm4a1.greencamo': ['#3f4a2a', '#1c2a16', '#5a4630'], 'm4a1.digitalocean': ['#0b1b3a', '#1a5aa0', '#2a9aa0'],
  'm4a1.deepfreeze': ['#05080f', '#1a3050', '#a6d4ff'], 'm4a1.glass': ['#cfe6f2', '#8fb4c8', '#ffffff'], 'm4a1.prismatic': ['#ff6b9a', '#ffd36b', '#6bd7ff'],
  'm4a1.pulse': ['#d6dbe0', '#20262c', '#3fe0ff'], 'm4a1.kraken': ['#0c2b29', '#3a1d44', '#3ff0d8'], 'm4a1.phantomtide': ['#9fe0e0', '#2a5a5e', '#e6ffff'],
  'm4a1.crownforge': ['#dfe4ec', '#8fd3ff', '#5aa8e0'], 'm4a1.leviathan': ['#063238', '#10706f', '#ffc22e'],
  'karambit.tidal': ['#06304f', '#1fa3b4', '#e8fbff'], 'karambit.abyss': ['#010309', '#0a2f8a', '#3a7aff'], 'karambit.gilded': ['#f0c35a', '#8a5a14', '#9ad4f0'],
  'karambit.molten': ['#141010', '#ff6a12', '#ffb040'], 'karambit.aethiandawn': ['#ffc75a', '#ff7f8a', '#8fd0ff'],
};
// card pictures: our own simple silhouettes (a carbine, a hooked knife) filled with the skin's colours
const RIFLE = 'M4 15h10l3-3h22l2-3h22v3h26v4H70l-2 3H58l-3 9h-7l2-9h-6l-3 6h-7l1-6H22l-6 5H6l-2-3z';
const KNIFE = 'M12 22a6 6 0 1 1 8-8l6 6c10-1 24-7 34-16 2 9-6 20-22 24l-8 2-4-1z';
function art(id, big = false) {
  const s = SKIN[id], c = SW[id] || ['#555', '#888', '#bbb'], g = 'g' + id.replace(/\W/g, '') + (big ? 'b' : ''), knife = isKnife(s.item);
  return `<svg class="skart" viewBox="0 0 100 32" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset=".55" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient></defs>
    <path d="${knife ? KNIFE : RIFLE}" fill="url(#${g})" stroke="rgba(255,255,255,.35)" stroke-width=".6"${knife ? ' transform="translate(14 0)"' : ''}/></svg>`;
}
/** one card: a copy (it) or a catalogue entry (id only) */
export function card(id, it = null, o = {}) {
  const s = SKIN[id], R = RARITY[s.rarity], eq = it && skinInv.equipped(s.item) === it;
  return `<button class="skcard r-${R.id}${R.anim ? ' a-' + R.anim : ''}${o.on ? ' on' : ''}${o.pick ? ' pick' : ''}${o.dim ? ' dim' : ''}" style="--rc:${R.color}" ${o.attr || (it ? `data-skcard="${it.u}"` : `data-skcat="${id}"`)}>
    ${art(id)}<b class="skname">${esc(s.name)}</b><small>${esc(itemName(s.item))} · ${R.name}</small>
    ${it && it.kc !== null ? `<span class="skkc">KC ${it.kc}</span>` : ''}${eq ? '<span class="skeq">EQUIPPED</span>' : ''}${o.count ? `<span class="skn">x${o.count}</span>` : ''}${o.pick ? '<span class="skchk">✓</span>' : ''}</button>`;
}

// the tab's state: page 'inv' (your copies) | 'all' (the catalogue) | 'trade'; sel: a copy's number or 'c:<skin id>'
export const sk = { page: 'inv', sel: '', filter: 'all', trade: { rarity: 'common', pick: [] }, confirm: false, msg: '', hands: false };
const FILTERS = [['all', 'All'], ['m4a1', 'M4A1'], ['karambit', 'Karambit']];
const mine = () => skinInv.items.filter((i) => sk.filter === 'all' || SKIN[i.s].item === sk.filter);
function selected() {
  if (String(sk.sel).startsWith('c:')) { const id = sk.sel.slice(2); return SKIN[id] ? { id, it: null } : null; }
  const it = skinInv.item(sk.sel); if (it) return { id: it.s, it };
  const first = mine()[0]; if (first && sk.page === 'inv') { sk.sel = first.u; return { id: first.s, it: first }; }
  sk.sel = 'c:' + SKINS[0].id; return { id: SKINS[0].id, it: null };
}

export const skinsUi = {
  /** the left column of the Skins tab */
  list() {
    const pages = [['inv', 'Inventory'], ['all', 'Every skin'], ['trade', 'Trade-up']];
    let h = `<div class="seg htabs" style="margin:.2em 0 .5em">${pages.map((p) => `<button data-skpage="${p[0]}" class="${sk.page === p[0] ? 'on' : ''}">${p[1]}</button>`).join('')}</div>`;
    h += `<div class="skrow"><span class="hnote">Free drops this week: <b>${skinInv.left}</b> of ${DROPS.perWeek} left</span><button class="btn small" data-go="skinodds">Drop chances</button></div>`;
    if (sk.page === 'trade') return h + this.tradeList();
    h += `<div class="seg skfilter">${FILTERS.map((f) => `<button data-skfilter="${f[0]}" class="${sk.filter === f[0] ? 'on' : ''}">${f[1]}</button>`).join('')}</div>`;
    const S = selected();
    if (sk.page === 'all') {
      const list = SKINS.filter((s) => sk.filter === 'all' || s.item === sk.filter).slice().sort((a, b) => RARITY[a.rarity].n - RARITY[b.rarity].n);
      return h + `<div class="skgrid">${list.map((s) => { const n = skinInv.items.filter((i) => i.s === s.id).length; return card(s.id, null, { on: S && !S.it && S.id === s.id, count: n, dim: !n }); }).join('')}</div>`;
    }
    const items = mine();
    if (!items.length) return h + `<p class="hnote">No skins yet${sk.filter !== 'all' ? ' for the ' + itemName(sk.filter) : ''}. Every battle you take part in gives a free drop (up to ${DROPS.perWeek} a week). Open <b>Every skin</b> to look at all of them.</p>`;
    return h + `<div class="skgrid">${items.map((i) => card(i.s, i, { on: S && S.it === i })).join('')}</div>`;
  },
  /** the trade-up page: pick ten copies of one rarity */
  tradeList() {
    const t = sk.trade, its = skinInv.items.filter((i) => SKIN[i.s].rarity === t.rarity), nx = nextRarity(t.rarity);
    t.pick = t.pick.filter((u) => its.some((i) => i.u === u));
    const tiers = RARITIES.slice(0, -1).map((r) => { const n = skinInv.items.filter((i) => SKIN[i.s].rarity === r.id).length; return `<button data-sktier="${r.id}" class="${t.rarity === r.id ? 'on' : ''}" style="${t.rarity === r.id ? `background:${r.color};border-color:${r.color};color:#10141a` : `color:${r.color}`}">${r.name}${n ? ` (${n})` : ''}</button>`; }).join('');
    return `<p class="hnote">Put in ${TRADEUP.n} skins of one rarity and get one random skin of the next rarity. Free; the ${TRADEUP.n} are used up. Knives come only from Exotic up: ten Elite or higher gun skins give a knife ${Math.round(TRADEUP.knife * 100)}% of the time, and ten knives always give a knife.</p>
      <div class="seg sktiers">${tiers}</div>
      <p class="hnote">${RARITY[t.rarity].name} to <b style="color:${RARITY[nx].color}">${RARITY[nx].name}</b>: picked <b>${t.pick.length}</b> of ${TRADEUP.n}. ${its.length < TRADEUP.n ? `You have ${its.length}.` : ''}</p>
      <div class="skgrid">${its.map((i) => card(i.s, i, { pick: t.pick.includes(i.u), attr: `data-skpick="${i.u}"` })).join('') || `<p class="hnote">No ${RARITY[t.rarity].name} skins in your inventory.</p>`}</div>`;
  },
  /** the right column: the selected skin (or the trade-up's summary) */
  info(nation) {
    if (sk.page === 'trade') {
      const t = sk.trade, c = t.pick.length === TRADEUP.n ? skinInv.tradeCheck(t.pick) : { ok: false, why: `Pick ${TRADEUP.n - t.pick.length} more.` }, nx = nextRarity(t.rarity);
      return `<h2>Trade-up</h2><div class="cls" style="color:${RARITY[nx].color}">${RARITY[t.rarity].name} x${TRADEUP.n} → 1 ${RARITY[nx].name}</div>
        <p>Ten skins of one rarity become one random skin of the next rarity. It costs nothing and happens only in the game: skins cannot be traded with other players or sold.</p>
        <div class="stat"><span>Picked</span><span>${t.pick.length} / ${TRADEUP.n}</span></div><div class="stat"><span>You get</span><span style="color:${RARITY[nx].color}">1 random ${RARITY[nx].name} skin</span></div>
        <p class="hmsg">${esc(sk.msg) || (c.ok ? '' : esc(c.why))}</p>
        <div class="hact">${c.ok ? `<button class="btn primary" data-sktrade>${sk.confirm ? `Confirm: trade ${TRADEUP.n} for 1 ${RARITY[nx].name}` : 'Trade up'}</button>` : ''}${t.pick.length ? '<button class="btn" data-skclear>Clear the picks</button>' : ''}</div>`;
    }
    const S = selected(); if (!S) return '';
    const s = SKIN[S.id], R = RARITY[s.rarity], it = S.it, eq = it && skinInv.equipped(s.item) === it, knife = isKnife(s.item), n = skinInv.items.filter((i) => i.s === s.id).length;
    const how = `<div class="stat"><span>Free drops</span><span>${pct(dropChances().rows[R.n][knife ? 'knife' : 'gun'] / SKINS.filter((x) => x.rarity === s.rarity && isKnife(x.item) === knife).length)} a drop</span></div>
      <div class="stat"><span>Trade-up</span><span>${R.n > 0 ? `10 ${RARITIES[R.n - 1].name}${knife ? (R.id === 'exotic' ? ' (Elite)' : '') : ''}` : 'Not from a trade-up'}</span></div>
      <div class="stat"><span>Buy this skin</span><span>${SOURCES.shop ? '' : 'Coming soon'}</span></div><div class="stat"><span>Battle Pass, events</span><span>${SOURCES.battlepass ? '' : 'Coming soon'}</span></div>`;
    const act = it ? `<button class="btn primary" data-skequip="${it.u}">${eq ? 'Take it off' : `Equip on the ${esc(itemName(s.item))}`}</button>` : '';
    const view = knife ? `<button class="btn small" data-skhands>${sk.hands ? 'Turn it on the stand' : 'Inspect in your hands'}</button>` : '';
    return `<h2 class="skh r-${R.id}" style="color:${R.color}">${esc(s.name)}</h2><div class="cls" style="color:${R.color}">${R.name} · ${esc(itemName(s.item))}${knife ? ' · knife' : ''}</div><p>${esc(s.desc)}</p>
      <p class="gspm good">Looks only: the same stats, size, sight line and muzzle as the plain ${esc(itemName(s.item))}</p><p class="hnote">${R.name}: ${STRUCTURE[s.rarity]}.</p>
      ${it ? `<div class="stat"><span>Status</span><span>${eq ? 'Equipped' : 'In your inventory'}</span></div>${it.kc !== null ? `<div class="stat"><span>Kill Counter</span><span>${it.kc} kills with this copy</span></div>` : ''}` : `<div class="stat"><span>You own</span><span>${n ? n + (n > 1 ? ' copies' : ' copy') : 'None yet'}</span></div>`}
      ${how}<div class="mlplay">${view}</div>
      <p class="hmsg">${esc(sk.msg)}</p><div class="hact">${act}</div><p class="hnote">Drag to turn, ${typeof document !== 'undefined' && document.documentElement.classList.contains('mobile') ? 'pinch' : 'wheel'} to zoom. In battle: ${knife ? 'the inspect key (X) with it in hand' : 'tap the inspect key (X) with the gun in hand'} shows it off.</p>`;
  },
  /** what the turntable shows: { unit: 'gun', gun } | { unit: 'knife', melee, skin } | { unit: 'melee', ... } (in the hands) */
  preview() {
    if (sk.page === 'trade') { const it = skinInv.item(sk.trade.pick[sk.trade.pick.length - 1]) || skinInv.items.find((i) => SKIN[i.s].rarity === sk.trade.rarity); if (!it) return null; return this.show(it.s, it); }
    const S = selected(); return S ? this.show(S.id, S.it) : null;
  },
  show(id, it) { const s = SKIN[id]; if (isKnife(s.item)) return { unit: sk.hands ? 'melee' : 'knife', melee: s.item, skin: id }; return { unit: 'gun', gun: { id: s.item, fit: {}, skin: id, kc: it ? it.kc : null } }; },
  /** a click on the tab; true when dealt with (the caller redraws) */
  click(d) {
    if (d.skpage) { sk.page = d.skpage; sk.msg = ''; sk.confirm = false; if (d.skpage === 'all' && !String(sk.sel).startsWith('c:')) { const S = selected(); sk.sel = 'c:' + (S ? S.id : SKINS[0].id); } else if (d.skpage === 'inv') sk.sel = ''; return true; }
    if (d.skfilter) { sk.filter = d.skfilter; sk.sel = sk.page === 'all' ? 'c:' + (SKINS.find((s) => d.skfilter === 'all' || s.item === d.skfilter) || SKINS[0]).id : ''; sk.msg = ''; return true; }
    if (d.skcard) { sk.sel = +d.skcard; sk.msg = ''; return true; }
    if (d.skcat) { sk.sel = 'c:' + d.skcat; sk.msg = ''; return true; }
    if (d.skequip) { const r = skinInv.equip(+d.skequip); sk.msg = r.ok ? (r.on ? 'Equipped. Your marine carries it in every battle.' : 'Taken off: the plain finish again.') : r.why; return true; }
    if (d.skhands !== undefined) { sk.hands = !sk.hands; return true; }
    if (d.sktier) { sk.trade.rarity = d.sktier; sk.trade.pick = []; sk.confirm = false; sk.msg = ''; return true; }
    if (d.skpick) { const u = +d.skpick, p = sk.trade.pick, i = p.indexOf(u); if (i >= 0) p.splice(i, 1); else if (p.length < TRADEUP.n) p.push(u); sk.confirm = false; sk.msg = ''; return true; }
    if (d.skclear !== undefined) { sk.trade.pick = []; sk.confirm = false; sk.msg = ''; return true; }
    if (d.sktrade !== undefined) {
      if (!sk.confirm) { sk.confirm = true; return true; }
      sk.confirm = false; const r = skinInv.tradeUp(sk.trade.pick.slice()); if (!r.ok) { sk.msg = r.why; return true; }
      sk.trade.pick = []; drop.show = { items: [r.item], tradeup: true }; return 'reveal';
    }
    return false;
  },
};

// ---- the Drop chances screen (from the Skins tab and from the drop screen) -------------------------------------------------
export function oddsScreen() {
  const D = dropChances(), rows = D.rows.map((r) => `<tr><td><b class="skname r-${r.rarity}" style="color:${r.color}">${r.name}</b></td><td>${pct(r.gun)}</td><td>${r.knife > 0 ? pct(r.knife) : '<span class="dim">none</span>'}</td><td>${pct(r.total)}</td></tr>`).join('');
  return `<div class="screen center"><div class="panel skodds" style="width:34em"><h2>Drop chances</h2>
    <p>After every battle you take part in you get one <b>free</b> skin drop, up to <b>${D.perWeek} a week</b> (the week starts on Monday). Drops are never sold: there are no paid boxes. This is the chance of each rarity for every drop:</p>
    <table class="sktable"><thead><tr><th>Rarity</th><th>Gun skin</th><th>Knife</th><th>Any</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="hnote">A drop is a knife ${pct(D.knife)} of the time (Exotic and up only). Within a rarity every skin is equally likely. ${Math.round(DROPS.killCounter * 100)}% of drops come as the Kill Counter version. Trade-up: ${TRADEUP.n} skins of one rarity give one random skin of the next.</p>
    <p class="hnote">Free drops left this week: <b>${skinInv.left}</b> of ${D.perWeek}.</p>
    <div class="actions"><button class="btn primary" data-back>Back</button></div></div></div>`;
}

// ---- the free drop's reveal (after a battle, or a trade-up's result) ---------------------------------------------------------
// Our own look: a light rises out of a calm sea line, the card surfaces through it in its rarity's colour. Godly adds a
// prismatic burst: turning rays, a rainbow ring that spreads out and sparks (all CSS, css/skins.css; `skshow` holds a frame).
export const drop = { show: null, result: null };
/** after a battle: roll the free drop (js/main.js calls this as the battle ends) */
export function dropAfterBattle(played) { const r = skinInv.afterBattle(played); drop.result = r; drop.show = r && r.items ? { items: r.items } : null; return r; }
/** the line on the results screen */
export function resultsLine() {
  const r = drop.result; if (!r) return '';
  if (r.none) return `<div class="skresline"><span>${esc(r.none)}</span><button class="btn small" data-go="skinodds">Drop chances</button></div>`;
  const it = r.items[0], R = RARITY[SKIN[it.s].rarity];
  return `<div class="skresline"><span>Free skin drop: <b>${R.name === 'Godly' ? 'something special' : 'a new skin'}</b> is waiting.</span><button class="btn primary small" data-go="skindrop" style="--rc:${R.color}">Reveal your drop</button></div>`;
}
export function dropScreen() {
  const D = drop.show || (skinInv.last ? { items: [skinInv.last] } : null); if (!D) return `<div class="screen center"><div class="panel"><h2>No drop</h2><div class="actions"><button class="btn primary" data-back>Back</button></div></div></div>`;
  const it = D.items[0], s = SKIN[it.s], R = RARITY[s.rarity], godly = s.rarity === 'godly', sparks = godly ? Array.from({ length: 18 }, (_, i) => `<i style="--a:${i * 20}deg;--d:${(i % 5) * 0.11}s"></i>`).join('') : '';
  return `<div class="screen center"><div class="panel skdrop" style="width:30em;--rc:${R.color}"><h2>${D.tradeup ? 'Trade-up result' : 'Free drop'}</h2>
    <div class="skreveal r-${R.id}${godly ? ' godly' : ''}" style="--rc:${R.color}"><div class="sksea"></div><div class="skbeam"></div>${godly ? `<div class="skrays"></div><div class="skring"></div><div class="sksparks">${sparks}</div>` : ''}
      <div class="skbig">${card(it.s, it, { attr: 'data-skdropcard' })}</div></div>
    <h3 class="skname r-${R.id}" style="color:${R.color};text-align:center;margin:.3em 0 0">${esc(s.name)}</h3><p style="text-align:center;margin:.2em 0">${R.name} · ${esc(itemName(s.item))}${it.kc !== null ? ' · Kill Counter' : ''}</p>
    <p class="hnote" style="text-align:center">${D.tradeup ? 'The ten skins you put in are used up.' : `Free drop · ${skinInv.left} of ${DROPS.perWeek} left this week. No paid boxes: drops are earned by playing.`}</p>
    <div class="actions"><button class="btn" data-go="skinodds">Drop chances</button><button class="btn" data-skdropequip="${it.u}">${skinInv.equipped(s.item) === it ? 'Equipped' : 'Equip it'}</button><button class="btn primary" data-back>Continue</button></div></div></div>`;
}
export const SKIN_INSPECT = INSPECT;
