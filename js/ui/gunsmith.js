// The Gunsmith: the Armory's page for the marines' guns (it was a Hangar tab until the Armory was built). Pick the main gun and the sidearm (per nation), try and fit
// attachments slot by slot with the stat bars showing what each one changes, buy with Credits or see how far its challenge
// has come, and choose the reticle colour with a live picture of the reticle: the chosen sight's own, through that sight, over
// sky and sea, drawn by the same shader as in battle (js/ui/retpreview.js).
// Every number, name and price comes from js/core/arsenal.js; what is owned and fitted lives in js/core/loadout.js.
// js/ui/menus.js draws this inside the Armory, from the Hangar's shared parts (.unitlist, .hitem, .unitinfo, .hact, .stat), so it is
// touch-friendly without rules of its own. Nothing here is hover-only.
import { NATIONS } from '../core/config.js';
import { econ, fmtCredits } from '../core/economy.js';
import { store } from '../core/store.js';
import { input } from '../core/input.js';
import { GUN, ATT, RET, RETICLES, BARS, BETTER, CLASS_NAMES, SLOT_NAMES, SIGHT_TYPE, gunStats, unlockFor, typeUnlock, sightBase, magnifies, noneName } from '../core/arsenal.js';
import { loadout } from '../core/loadout.js';
import { reticleClock } from '../units/v2/guns.js';
import { drawPreview } from './retpreview.js';
import { sightIcon, ironIcon } from './sighticons.js';

// page: 'main' | 'side' | 'ret'. gun: the gun on the bench. pick: the part being tried on ({ slot, id }; id '' = the slot left empty).
// hover: the sight card under the mouse ({ slot, id }): it is shown on the bench while the pointer is on it, nothing else changes.
// rpick: the reticle colour being looked at. rsight: the sight its picture is seen through ('' = the one the main gun wears).
// confirm: the purchase waiting for its second press.
export const gs = { page: 'main', gun: '', pick: null, hover: null, rpick: '', rsight: '', confirm: '', msg: '', busy: false };
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// what a part does to the recoil, in plain amounts: "Vertical kick -20% · Side drift -10%" (a row on the part's card)
const RECOIL_KEYS = [['recoil', 'Vertical kick'], ['drift', 'Side drift'], ['recover', 'Recovery'], ['crouch', 'crouched']];
function recoilLine(a) {
  const m = a.mul || {}, pc = (v) => (v > 1 ? '+' : '−') + Math.round(Math.abs(v - 1) * 100) + '%';
  const parts = RECOIL_KEYS.filter(([k]) => k !== 'crouch' && m[k] !== undefined && m[k] !== 1).map(([k, l]) => l + ' ' + pc(m[k]));
  if (a.crouch && a.crouch.recoil) parts.push('Vertical kick ' + pc(a.crouch.recoil) + ' crouched');
  return parts.length ? `<div class="stat gsrec"><span>Recoil</span><span>${parts.join(' · ')}</span></div>` : '';
}
const FMT = { dmg: (v) => v.toFixed(0), rof: (v) => v.toFixed(1) + '/s', rangeFar: (v) => Math.round(v) + ' m', hip: (v) => v.toFixed(1), ads: (v) => v.toFixed(1), recoil: (v) => v.toFixed(2) + '°', drift: (v) => v.toFixed(2) + '°', recover: (v) => Math.round(v * 100) + '%', aim: (v) => v.toFixed(2) + ' s', move: (v) => Math.round(v * 100) + '%', noise: (v) => Math.round(v) + ' m' };
const LOCK = '<i class="lock"></i>';

function sync(nation) {
  if (gs.page !== 'ret') { const s = loadout.set(nation), g = GUN[gs.gun]; if (!g || g.slot !== gs.page || (g.nation !== nation && g.nation !== 'both') || !g.ready) { gs.gun = s[gs.page]; gs.pick = null; } }
  else { gs.gun = loadout.set(nation).main; if (!RET[gs.rpick]) gs.rpick = loadout.set(nation).ret; }
}
const fitted = (nation) => loadout.fit(nation, gs.gun);
// the Reticle page: every sight this nation's guns take, and the one the picture is seen through (the player's pick; else
// the sight on the main gun, else the sidearm's, else Holo A)
function retSights(nation) { const out = []; for (const slot of ['main', 'side']) for (const g of loadout.guns(nation, slot)) for (const id of g.slots.sight || []) if (!out.includes(id)) out.push(id); return out; }
function retSight(nation) { const all = retSights(nation), s = loadout.set(nation); if (all.includes(gs.rsight)) return gs.rsight; return loadout.fit(nation, s.main).sight || loadout.fit(nation, s.side).sight || (all.includes('holo_a') ? 'holo_a' : all[0]); }
// the bench gun with the picked part tried on
function tried(nation) { const f = { ...fitted(nation) }; if (gs.pick && gs.page !== 'ret' && GUN[gs.gun].slots[gs.pick.slot]) f[gs.pick.slot] = gs.pick.id; return f; }
// ... and, while the mouse is on a sight card, with that sight instead (the bench only: the bars and the card stay with the pick)
function shown(nation) { const f = tried(nation), h = gs.hover; if (h && gs.page !== 'ret' && GUN[gs.gun].slots[h.slot] && (!h.id || GUN[gs.gun].slots[h.slot].includes(h.id))) f[h.slot] = h.id; return f; }
// "1,500⚓ or 7/25": what a locked part costs and how far its challenge has come
function lockText(gunId, attId) { const u = unlockFor(gunId, attId), p = u.challenge ? loadout.progress(u.challenge, gunId) : null; return `${LOCK}${fmtCredits(u.credits)}${p ? ` · ${p.have}/${p.n}` : ''}`; }
// The sight slot: two lists of cards, NON-MAGNIFYING and MAGNIFYING. A card: the sight's name (top left), its lock state and
// price / challenge, a selection circle (bottom left: filled on the sight that is fitted) and its icon, a white silhouette with
// its reticle in the player's reticle colour (js/ui/sighticons.js). The mouse over a card shows that sight on the bench; a
// click selects it (fits it when it is owned). By touch the first tap shows it on the bench, a second tap on the same card selects.
function sightCards(nation, g, f) {
  const ret = loadout.set(nation).ret, on = (id) => !!gs.pick && gs.pick.slot === 'sight' && gs.pick.id === id;
  const card = (id) => {
    const a = ATT[id], own = loadout.ownsAtt(g.id, id), fit = f.sight === id, u = own ? null : unlockFor(g.id, id), wait = u && u.needs && !loadout.ownsType(g.id, u.needs);
    const st = fit ? 'FITTED' : own ? 'OWNED' : lockText(g.id, id) + (wait ? `<em>Needs ${esc(SIGHT_TYPE[u.needs].name)}</em>` : '');
    return `<button class="hitem sgcard${on(id) ? ' on' : ''}${fit ? ' fit' : ''}${own ? '' : ' locked'}" data-gscard data-gsslot="sight" data-gsatt="${id}" style="--tier:${own ? '#7fd08a' : '#ffcf4a'}" aria-pressed="${fit}"><b>${esc(a.name)}</b><span class="st">${st}</span><i class="sgsel"></i>${sightIcon(id, ret)}</button>`;
  };
  const non = g.slots.sight.filter((id) => !magnifies(id)), mag = g.slots.sight.filter((id) => magnifies(id));
  let h = `<h4 class="gshead">${SLOT_NAMES.sight}</h4>`;
  if (!(g.noEmpty && g.noEmpty.includes('sight'))) h += `<div class="sggrid"><button class="hitem sgcard iron${on('') ? ' on' : ''}${f.sight ? '' : ' fit'}" data-gscard data-gsslot="sight" data-gsatt="" style="--tier:#9aa7b0" aria-pressed="${!f.sight}"><b>${esc(noneName(g.id, 'sight'))}</b><span class="st">${f.sight ? 'STANDARD' : 'FITTED'}</span><i class="sgsel"></i>${ironIcon()}</button></div>`;
  if (non.length) h += `<h4 class="gshead sghead">Non-magnifying</h4><div class="sggrid">${non.map(card).join('')}</div>`;
  if (mag.length) h += `<h4 class="gshead sghead">Magnifying</h4><div class="sggrid">${mag.map(card).join('')}</div>`;
  return h;
}

export const gunsmith = {
  /** the gun (and attachments) the showroom should draw */
  preview(nation) { sync(nation); return { id: gs.gun, fit: shown(nation) }; },
  reset() { gs.pick = null; gs.hover = null; gs.confirm = ''; gs.msg = ''; },
  /** the mouse is on a sight card (its dataset), or on none (null). -> true when the bench has to change */
  hover(d) { const h = d && d.gsslot && d.gsatt !== undefined ? { slot: d.gsslot, id: d.gsatt } : null; if ((gs.hover ? gs.hover.slot + ':' + gs.hover.id : '') === (h ? h.slot + ':' + h.id : '')) return false; gs.hover = h; return true; },

  // ---- the left column: gun, slots, attachments (or the reticle colours) ----
  list(nation) {
    sync(nation);
    const pages = [['main', 'Main gun'], ['side', 'Sidearm'], ['ret', 'Reticle']];
    let h = `<div class="seg" style="margin:.2em 0 .5em">${pages.map((p) => `<button data-gspage="${p[0]}" class="${gs.page === p[0] ? 'on' : ''}">${p[1]}</button>`).join('')}</div>`;
    if (gs.page === 'ret') {
      const using = loadout.set(nation).ret;
      h += '<p class="hnote">One colour for every sight and scope. The lit parts of the reticle take it and glow; a scope\'s etched lines stay black.</p>';
      h += RETICLES.map((r) => {
        const own = loadout.ownsRet(r.id), sw = r.prismatic ? 'background:conic-gradient(#f33,#fc3,#3f6,#3cf,#96f,#f3c,#f33)' : r.none ? 'background:transparent;border-style:dashed;border-color:#9aa7b0' : r.bands ? `background:repeating-linear-gradient(135deg,${r.colors[0]} 0 18%,${r.colors[1]} 30% 44%,${r.colors[0]} 56%)` : `background:linear-gradient(${r.colors[0]},${r.colors[1] || r.colors[0]})`;
        const st = using === r.id ? 'IN USE' : own ? 'OWNED' : r.money ? 'COMING SOON' : r.exclusive ? 'EXCLUSIVE' : LOCK + fmtCredits(r.price);
        return `<button class="hitem${gs.rpick === r.id ? ' on' : ''}" data-gsret="${r.id}" style="--tier:${r.colors[0] || '#9aa7b0'}"><b><i class="gssw" style="${sw}"></i>${esc(r.name)}</b><small>${r.bands ? 'Striped gradient' : r.colors.length > 1 ? 'Gradient' : r.prismatic ? 'Rainbow wave' : r.none ? 'No reticle at all' : 'Solid colour'}</small><span class="st">${st}</span></button>`;
      }).join('');
      return h;
    }
    const s = loadout.set(nation), f = fitted(nation), list = loadout.guns(nation, gs.page);
    h += list.map((g) => { const own = loadout.ownsGun(g.id), st = s[gs.page] === g.id ? 'CARRIED' : own ? 'OWNED' : LOCK + fmtCredits(g.unlock.credits); return `<button class="hitem${g.id === gs.gun && !gs.pick ? ' on' : ''}" data-gsgun="${g.id}" style="--tier:${NATIONS[nation].color}"><b>${esc(g.name)}</b><small>${CLASS_NAMES[g.class]}</small><span class="st">${st}</span></button>`; }).join('');
    for (const slot of loadout.slots(gs.gun)) {
      const g = GUN[gs.gun], on = (id) => !!gs.pick && gs.pick.slot === slot && gs.pick.id === id;
      if (slot === 'sight') { h += sightCards(nation, g, f); continue; }
      h += `<h4 class="gshead">${SLOT_NAMES[slot]}</h4>`;
      if (!(g.noEmpty && g.noEmpty.includes(slot))) h += `<button class="hitem${on('') ? ' on' : ''}" data-gsslot="${slot}" data-gsatt="" style="--tier:#9aa7b0"><b>${esc(noneName(gs.gun, slot))}</b><small>Standard</small><span class="st">${f[slot] ? '' : 'FITTED'}</span></button>`;
      h += g.slots[slot].map((id) => { const a = ATT[id], own = loadout.ownsAtt(gs.gun, id), st = f[slot] === id ? 'FITTED' : own ? 'OWNED' : lockText(gs.gun, id); return `<button class="hitem${on(id) ? ' on' : ''}" data-gsslot="${slot}" data-gsatt="${id}" style="--tier:${own ? '#7fd08a' : '#ffcf4a'}"><b>${esc(a.name)}</b><small>${esc(a.good.split(':')[0])}</small><span class="st">${st}</span></button>`; }).join('');
    }
    return h;
  },

  // ---- the right column ----
  info(nation) {
    sync(nation);
    const N = NATIONS[nation], note = `<p class="hnote">${input.mode === 'touch' ? 'Drag to turn, pinch to zoom' : 'Drag to turn, wheel to zoom'}. Loadouts are saved for ${N.name}.</p>`;
    const wallet = `<div class="stat"><span>Your Credits</span><span>${fmtCredits(econ.credits)}</span></div>`;
    const getCredits = (short) => `<p class="need">Need ${fmtCredits(short)} more</p><button class="btn" data-store>${store.enabled ? 'Get Credits' : 'Get Credits (store coming soon)'}</button>`;
    if (gs.page === 'ret') {
      const r = RET[gs.rpick], own = loadout.ownsRet(r.id), using = loadout.set(nation).ret === r.id, short = Math.max(0, (r.price || 0) - econ.credits);
      const sights = retSights(nation), seen = retSight(nation);
      const act = r.money ? '<button class="btn" disabled>Coming soon</button>'
        : using ? '' : r.exclusive && !own ? '<button class="btn" disabled>Exclusive: not for sale</button>' : own ? `<button class="btn primary" data-gsact="useret">Use this colour</button>`
          : short > 0 ? getCredits(short) : `<button class="btn primary" data-gsact="buyret">${gs.confirm === 'ret:' + r.id ? `Confirm: pay ${fmtCredits(r.price)}` : `Buy for ${fmtCredits(r.price)}`}</button>`;
      return `<h2>${esc(r.name)}</h2><div class="cls" style="color:${N.color}">Reticle colour</div><canvas class="gsret" id="gsret" width="384" height="384" aria-label="Reticle preview: ${esc(ATT[seen].name)}, ${esc(r.name)}"></canvas>
        <p class="hnote gsrsn">Seen through the <b>${esc(ATT[seen].name)}</b>. Try another sight:</p><div class="gsrs">${sights.map((id) => `<button class="${id === seen ? 'on' : ''}" data-gsrsight="${id}" title="${esc(ATT[id].name)}" aria-label="${esc(ATT[id].name)}">${sightIcon(id, r.id)}</button>`).join('')}</div><p>${esc(r.desc)}</p>
        <div class="stat"><span>Price</span><span>${r.money ? `$${r.cad.toFixed(2)} CAD` : r.exclusive ? 'Not for sale' : r.price ? fmtCredits(r.price) : 'Free'}</span></div>${r.exclusive ? `<div class="stat"><span>From</span><span>${esc(r.source)}</span></div>` : ''}<div class="stat"><span>Status</span><span>${using ? 'In use' : own ? 'Owned' : r.money ? 'Coming soon' : 'Preview only'}</span></div>${wallet}
        <p class="hmsg">${esc(gs.msg) || (r.money ? 'Not on sale yet. Nothing can be bought with real money today.' : own ? '' : r.exclusive ? 'An exclusive: it is a prize, and it cannot be bought. You are looking at a preview.' : 'You are looking at it. A reticle colour is a look only.')}</p><div class="hact">${act}</div>${note}`;
    }
    const g = GUN[gs.gun], s = loadout.set(nation), f = fitted(nation), cur = gunStats(g.id, f), pre = gunStats(g.id, tried(nation));
    const bars = BARS.map(([k, label, max, low]) => {
      const a = cur[k], b = pre[k], fa = clamp01(low ? 1 - a / max : a / max), fb = clamp01(low ? 1 - b / max : b / max), ch = Math.abs(b - a) > 1e-6, up = (b - a) * BETTER[k] > 0;
      return `<div class="gsbar"><span>${label}</span><i><u style="width:${(Math.min(fa, fb) * 100).toFixed(1)}%"></u>${ch ? `<em class="${up ? 'up' : 'down'}" style="left:${(Math.min(fa, fb) * 100).toFixed(1)}%;width:${(Math.abs(fb - fa) * 100).toFixed(1)}%"></em>` : ''}</i><b>${FMT[k](a)}${ch ? ` <span class="${up ? 'up' : 'down'}">→ ${FMT[k](b)}</span>` : ''}</b></div>`;
    }).join('');
    const extra = `<div class="stat"><span>Magazine · reload</span><span>${pre.mag} rounds · ${pre.reload.toFixed(1)} s</span></div><div class="stat"><span>Sight</span><span>${pre.sight ? esc(ATT[pre.sight].name) : 'Iron sights'}${pre.zoom > 1 ? '' : ' (1x)'}</span></div>`;
    let card = '', act = '';
    const p = gs.pick;
    if (p) {
      const a = ATT[p.id], on = f[p.slot] === p.id;
      if (!a) { card = `<h3>${esc(noneName(g.id, p.slot))}</h3><p class="gspm">${SLOT_NAMES[p.slot]} left as it comes.</p>`; act = on ? '' : `<button class="btn primary" data-gsact="fit">Take the ${esc(ATT[f[p.slot]].name)} off</button>`; }
      else {
        const own = loadout.ownsAtt(g.id, a.id), u = unlockFor(g.id, a.id), pr = u && u.challenge ? loadout.progress(u.challenge, g.id) : null, short = u ? Math.max(0, u.credits - econ.credits) : 0;
        const T = a.type ? SIGHT_TYPE[a.type] : null, wait = !!u && !!u.needs && !loadout.ownsType(g.id, u.needs), base = T ? sightBase(g.id, T.id) : '', low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
        card = `<h3>${esc(a.name)}</h3>${T ? `<p class="gspm sgwhat">${esc(a.housing)}. Reticle: ${esc(low(a.shape))}.</p><p class="hnote" style="margin:.1em 0 .3em">A ${esc(T.name)} sight: every ${esc(T.name)} variant has the same stats. Only the housing and the reticle differ.</p>` : a.shape ? `<p class="gspm sgwhat">Reticle: ${esc(low(a.shape))}.</p>` : ''}<p class="gspm good">${esc(a.good)}</p>${a.cost ? `<p class="gspm cost">${esc(a.cost)}</p>` : ''}${recoilLine(a)}`;
        if (wait) { const tu = typeUnlock(g.id, T.id), tp = loadout.progress(tu.challenge, g.id); card += `<div class="stat"><span>First</span><span>${esc(ATT[base].name)}: ${fmtCredits(tu.credits)} or ${tp.have}/${tp.n}</span></div>`; }
        if (!own) card += `<div class="stat"><span>Buy</span><span>${fmtCredits(u.credits)}</span></div><div class="stat"><span>Or earn</span><span>${esc(u.challenge.text)}</span></div><div class="gsprog"><u style="width:${((pr.have / pr.n) * 100).toFixed(0)}%"></u></div><p class="hnote" style="margin:0">Challenge: ${pr.have} / ${pr.n}. Either one unlocks it.${u.cosmetic ? (wait ? ` The ${esc(T.name)} sight has to be unlocked on this gun first.` : ' It is a look only.') : T ? ` It unlocks the ${esc(T.name)} sight on this gun.` : ''}</p>`;
        act = on ? (g.noEmpty && g.noEmpty.includes(p.slot) ? '' : '<button class="btn" data-gsact="unfit">Take it off</button>')
          : own ? '<button class="btn primary" data-gsact="fit">Fit it</button>'
            : !loadout.ownsGun(g.id) ? `<p class="need">Buy the ${esc(g.name)} first</p><button class="btn primary" data-gsact="seegun">See the ${esc(g.name)}</button>`
            : wait ? `<button class="btn primary" data-gsgo data-gsslot="sight" data-gsatt="${base}">See ${esc(ATT[base].name)} first</button>`
            : short > 0 ? getCredits(short) : `<button class="btn primary" data-gsact="buyatt">${gs.confirm === 'att:' + g.id + ':' + a.id ? `Confirm: pay ${fmtCredits(u.credits)}` : `Buy for ${fmtCredits(u.credits)}`}</button>`;
      }
    } else {
      const own = loadout.ownsGun(g.id), carried = s[g.slot] === g.id;
      card = `<p>${esc(g.desc)}</p>`;
      if (!own) { const pr = loadout.progress(g.unlock.challenge, g.id), short = Math.max(0, g.unlock.credits - econ.credits); card += `<div class="stat"><span>Buy</span><span>${fmtCredits(g.unlock.credits)}</span></div><div class="stat"><span>Or earn</span><span>${esc(g.unlock.challenge.text)}</span></div><div class="gsprog"><u style="width:${((pr.have / pr.n) * 100).toFixed(0)}%"></u></div>`; act = short > 0 ? getCredits(short) : `<button class="btn primary" data-gsact="buygun">${gs.confirm === 'gun:' + g.id ? `Confirm: pay ${fmtCredits(g.unlock.credits)}` : `Buy for ${fmtCredits(g.unlock.credits)}`}</button>`; }
      else if (!carried) act = '<button class="btn primary" data-gsact="carry">Carry this gun</button>';
    }
    return `<h2>${esc(g.name)}</h2><div class="cls" style="color:${N.color}">${CLASS_NAMES[g.class]} · ${g.slot === 'main' ? 'Main gun' : 'Sidearm'} · ${N.name}</div>${card}${bars}${extra}${wallet}
      <p class="hmsg">${esc(gs.msg) || (p && ATT[p.id] && f[p.slot] !== p.id ? 'You are trying it on: the bars show what it would change.' : '')}</p><div class="hact">${act}</div>${note}`;
  },

  // ---- clicks. Returns true when it was one of ours (the caller then redraws). ----
  click(d, nation) {
    if (d.gspage) { gs.page = d.gspage; gs.gun = ''; this.reset(); gs.rpick = ''; return true; }
    if (d.gsgun) { gs.gun = d.gsgun; this.reset(); return true; }
    if (d.gsatt !== undefined && d.gsslot) {
      const again = !!gs.pick && gs.pick.slot === d.gsslot && gs.pick.id === d.gsatt;
      gs.pick = { slot: d.gsslot, id: d.gsatt }; gs.confirm = ''; gs.msg = '';
      // a sight card: selecting fits it (when it is owned). The mouse has already shown it on the bench, so a click selects;
      // by touch the first tap shows it on the bench and a second tap on the same card selects.
      if (d.gscard !== undefined && (input.mode !== 'touch' || again)) {
        sync(nation); const g = GUN[gs.gun];
        if (g && g.slots.sight && (d.gsatt ? loadout.ownsAtt(g.id, d.gsatt) : !(g.noEmpty && g.noEmpty.includes('sight'))) && fitted(nation).sight !== d.gsatt) { const r = loadout.fitAtt(nation, g.id, 'sight', d.gsatt); gs.msg = r.ok ? (d.gsatt ? 'Fitted.' : 'Taken off.') : r.why || ''; }
      }
      return true;
    }
    if (d.gsret) { gs.rpick = d.gsret; gs.confirm = ''; gs.msg = ''; return true; }
    if (d.gsrsight) { gs.rsight = d.gsrsight; return true; }
    if (!d.gsact) return false;
    sync(nation);
    const act = d.gsact, p = gs.pick, said = (r, ok) => { gs.msg = r.ok ? ok : loadout.why(r); };
    // buying: first press asks, second press pays (as everywhere in the Hangar and the Armory). A reason it cannot be
    // bought is said at the first press. With an account the wallet is the server's: the server checks the balance and
    // takes the Credits (store.buyArmory), and `then` (fit it, carry it) runs when it has answered.
    const buy = (key, fn, ok, then) => {
      if (gs.busy) return;
      const q = loadout.quote(fn); if (!q.ok) { gs.confirm = ''; said(q); return; }
      if (q.owned) { gs.confirm = ''; gs.msg = ok; then(); return; }
      if (econ.credits < q.price) { gs.confirm = ''; said({ ok: false, need: q.price - econ.credits }); return; }
      if (gs.confirm !== key) { gs.confirm = key; gs.msg = ''; return; }
      gs.confirm = '';
      if (!store.signedIn) { const r = fn(); said(r, ok); if (r.ok) then(); return; }
      gs.busy = true; gs.msg = 'Buying…';
      store.buyArmory(q.id).then((r) => { gs.busy = false; gs.msg = r.ok ? ok : store.whyNot(r); if (r.ok) then(); if (gunsmith.redraw) gunsmith.redraw(); });
    };
    if (act === 'fit' && p) said(loadout.fitAtt(nation, gs.gun, p.slot, p.id), p.id ? 'Fitted.' : 'Taken off.');
    else if (act === 'unfit' && p) said(loadout.fitAtt(nation, gs.gun, p.slot, ''), 'Taken off.');
    else if (act === 'buyatt' && p) { const gun = gs.gun, slot = p.slot, id = p.id; buy('att:' + gun + ':' + id, () => loadout.buyAtt(gun, id), 'Bought and fitted. It is yours for good.', () => loadout.fitAtt(nation, gun, slot, id)); }
    else if (act === 'seegun') { gs.pick = null; gs.confirm = ''; gs.msg = ''; }
    else if (act === 'carry') said(loadout.equipGun(nation, gs.gun), 'This is the gun your marine carries now.');
    else if (act === 'buygun') { const gun = gs.gun; buy('gun:' + gun, () => loadout.buyGun(gun), 'Bought. It is yours for good.', () => loadout.equipGun(nation, gun)); }
    else if (act === 'useret') said(loadout.setRet(nation, gs.rpick), 'Reticle colour set.');
    else if (act === 'buyret') { const ret = gs.rpick; buy('ret:' + ret, () => loadout.buyRet(ret), 'Bought. It is yours for good.', () => loadout.setRet(nation, ret)); }
    return true;
  },

  // ---- the reticle's live picture (the canvas on the Reticle page) ----
  // The chosen sight's own reticle in the colour being looked at, through that sight, over sky and sea: drawn by the game's
  // renderer with the sight's own material (js/ui/retpreview.js), so it is what the player gets in battle. Called every
  // frame BEFORE the showroom is drawn; it draws only when the colour, the sight or the canvas has changed, or every frame
  // for Prismatic (its wave drifts).
  drawReticle(nation, t = 0, renderer = null) {
    const cv = document.getElementById('gsret'); if (!cv || gs.page !== 'ret' || !renderer) return;
    const r = RET[gs.rpick] || RET.red, sight = retSight(nation), key = r.id + '|' + sight; if (cv._k === key && !r.prismatic) return; cv._k = key;
    if (r.prismatic) reticleClock.value = t;
    try { drawPreview(renderer, cv, sight, r.id); } catch (e) { if (!this._warned) { this._warned = true; console.warn('reticle preview not drawn: ' + e.message); } }
  },
  /** what the Reticle page is showing: { colour, sight } (for the checks) */
  get showing() { return { ret: gs.rpick, sight: gs.rsight }; },
};
