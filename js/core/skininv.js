// The player's weapon skins (item 13): the inventory in the local save, what is equipped on each gun and knife, the weekly
// free drop, the trade-up and the Kill Counter. The tiers, the catalogue and the rolls are js/core/skins.js.
//
// Kept in save.data.econ.skins = { items: [{ u, s, kc, t, src }], eq: { <gun or knife id>: u }, week, n, seq, last }
//   u: the copy's own number (a copy is one item: two of the same skin are two copies); s: the skin id; kc: null for a plain
//   copy, else the Kill Counter's count (kills with THAT copy); t: when it came; src: 'drop' | 'tradeup' | 'grant' (checks).
//   week / n: the week of the last drop and the drops given in it (DROPS.perWeek); last: the newest drop, for the drop screen.
// LOCAL ONLY for now, like a guest's Credits: someone who edits their own save can give themselves skins. That is harmless
// while skins cannot be bought or sold; before skins can be tied to anything bought, an account's inventory must live on the
// server, which rolls drops and trade-ups itself (see docs/SKINS.md, "A server version").
import { save } from './save.js';
import { SKIN, DROPS, rollDrop, tradeUp, tradeCheck, weekKey, isKnife } from './skins.js';

const blank = () => ({ items: [], eq: {}, week: -1, n: 0, seq: 0, last: null });
function D() {
  const e = save.data.econ; let d = e.skins;
  if (!d || typeof d !== 'object' || !Array.isArray(d.items)) d = e.skins = blank();
  if (!d.eq || typeof d.eq !== 'object') d.eq = {};
  d.items = d.items.filter((i) => i && SKIN[i.s] && Number.isFinite(i.u));   // (a skin taken out of the catalogue, or a broken entry, is dropped)
  for (const k of Object.keys(d.eq)) if (!d.items.some((i) => i.u === d.eq[k] && SKIN[i.s].item === k)) delete d.eq[k];
  if (!Number.isFinite(d.seq)) d.seq = d.items.reduce((a, i) => Math.max(a, i.u), 0);
  return d;
}
let rng = Math.random;

export const skinInv = {
  onChange: null,
  /** every copy, newest first */
  get items() { return D().items.slice().sort((a, b) => b.u - a.u); },
  item(u) { return D().items.find((i) => i.u === +u) || null; },
  /** give a copy (a drop, a trade-up result, or a check's grant) */
  add(skin, kc = false, src = 'grant') {
    if (!SKIN[skin]) return null; const d = D(), it = { u: ++d.seq, s: skin, kc: kc ? 0 : null, t: Date.now(), src }; d.items.push(it); save.write(); this.onChange && this.onChange(); return it;
  },
  /** the copy equipped on a gun or knife id, or null */
  equipped(item) { const d = D(), u = d.eq[item]; return u ? d.items.find((i) => i.u === u) || null : null; },
  /** what a gun or knife wears: { skin, kc } (kc: the count, or null) or null for the plain finish */
  look(item) { const it = this.equipped(item); return it ? { skin: it.s, kc: it.kc } : null; },
  /** equip a copy on its gun or knife (again: take it off) */
  equip(u) {
    const d = D(), it = this.item(u); if (!it) return { ok: false, why: 'That skin is not in your inventory.' };
    const k = SKIN[it.s].item; if (d.eq[k] === it.u) delete d.eq[k]; else d.eq[k] = it.u; save.write(); this.onChange && this.onChange();
    return { ok: true, on: d.eq[k] === it.u };
  },
  unequip(item) { const d = D(); if (d.eq[item]) { delete d.eq[item]; save.write(); this.onChange && this.onChange(); } },
  // ---- the weekly free drop ----
  /** drops left this week */
  get left() { const d = D(); return d.week === weekKey() ? Math.max(0, DROPS.perWeek - d.n) : DROPS.perWeek; },
  get last() { const d = D(); return d.last && this.item(d.last) ? this.item(d.last) : null; },
  /** after a battle the player took part in: the free drop, or { none: why } when this week's are used up */
  afterBattle(played = true) {
    if (!played) return { none: 'No drop: you did not take part in this battle.' };
    const d = D(), wk = weekKey(); if (d.week !== wk) { d.week = wk; d.n = 0; }
    if (d.n >= DROPS.perWeek) { save.write(); return { none: `This week's ${DROPS.perWeek} free drops are all earned. More next week.` }; }
    const out = []; for (let i = 0; i < DROPS.perBattle && d.n < DROPS.perWeek; i++) { const r = rollDrop(rng); d.n++; out.push(this.add(r.skin, r.kc, 'drop')); }
    d.last = out[out.length - 1].u; save.write(); return { items: out, left: this.left };
  },
  // ---- the trade-up: ten copies of one rarity -> one random copy of the next. The ten are used up. ----
  tradeCheck(us) { const its = us.map((u) => this.item(u)); if (its.some((i) => !i)) return { ok: false, why: 'One of those skins is not in your inventory.' }; if (new Set(us.map(Number)).size !== us.length) return { ok: false, why: 'Each copy can only go in once.' }; return tradeCheck(its.map((i) => i.s)); },
  tradeUp(us) {
    const c = this.tradeCheck(us); if (!c.ok) return c;
    const d = D(), ids = us.map((u) => this.item(u).s), r = tradeUp(rng, ids); if (!r.ok) return r;
    const gone = new Set(us.map(Number)); d.items = d.items.filter((i) => !gone.has(i.u)); for (const k of Object.keys(d.eq)) if (gone.has(d.eq[k])) delete d.eq[k];
    const it = this.add(r.skin, r.kc, 'tradeup'); return { ok: true, item: it };
  },
  // ---- the Kill Counter: a kill by the player with a gun or knife that wears a Kill Counter copy ----
  countKill(item) { const it = item && this.equipped(item); if (!it || it.kc === null) return; it.kc++; this.onChange && this.onChange(); save.write(); },
  // ---- checks ----
  set rng(f) { rng = typeof f === 'function' ? f : Math.random; },
  /** (checks) forget the week's count */
  resetWeek() { const d = D(); d.week = -1; d.n = 0; save.write(); },
  isKnife,
};
