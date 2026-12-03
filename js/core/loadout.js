// What the player owns and carries from the arsenal (js/core/arsenal.js holds every number; this file holds none):
// guns and attachments bought or earned, reticle colours, challenge counters, and the loadout saved for each nation.
// Everything is kept in save.data.econ.guns, so it travels with the rest of the wallet. Credits go through econ.spend,
// exactly as Hangar purchases do (js/core/cosmetics.js).
//   econ.guns = { own: [gun ids bought], att: ['m4a1:holo', ...], ret: [reticle ids bought],
//                 ch: { m4a1: { kills, hip, ads, life, long80, ... }, any: { ... } },
//                 load: { aethia: { main, side, fit: { aug: { sight, under, muzzle } }, ret, shield }, extro: { ... } },
//                 sh: [shield ids bought],    (an older save has no `sh` and no `shield`: no shield owned, none carried)
//                 ml: [melee ids bought] }    (and no `ml` and no `melee` in a loadout: the Navy Knife, which everyone has)
import { save } from './save.js';
import { econ, fmtCredits } from './economy.js';
//
// SIGHTS (since the sight types and variants): `att` holds '<gun>:<type id>' for a sight TYPE unlocked on a gun
// ('m4a1:holo', 'usp45:reddot': it brings the type's first variant that fits the gun) and '<gun>:<variant id>' for a
// cosmetic variant ('m4a1:holo_b'). A fit's `sight` is a variant id ('holo_a') or a magnifying sight's id.
// An OLDER save knows three sights by other names: `migrate` below carries them over, every time a save is loaded:
//   '1x holographic'  att 'm4a1:holo'    fit sight 'holo'    ->  the Holo type and Holo A      ('m4a1:holo', 'm4a1:holo_a';  'holo_a')
//   '1x reflex'       att 'usp45:reflex' fit sight 'reflex'  ->  the Reflex type and Reflex A  ('usp45:reflex', 'usp45:reflex_a'; 'reflex_a')
//   '1x cobra'        att 'usp45:cobra'  fit sight 'cobra'   ->  the Red Dot type and Red Dot B ('usp45:reddot', 'usp45:reddot_b'; 'reddot_b')
// Challenge counters are per gun (kills, aimed kills ...), never per sight, and each type keeps the challenge of the sight
// it was made from, so progress carries over as it is.
import { GUN, ATT, RET, SHIELD, SHIELD_AI, CREW_GUNS, MELEE_BY, MELEE_DEFAULT, SIGHT_TYPE, OLD_SIGHTS, gunsFor, defaultGun, cleanFit, unlockFor, typeUnlock, sightBase, ATTACHMENTS_PER_GUN, DEFAULT_RETICLE, LONG_M, NATION_KEYS, SLOT_ORDER } from './arsenal.js';

const blank = () => ({ own: [], att: [], ret: [], sh: [], ml: [], ch: {}, load: {} });
const attKey = (gunId, attId) => (ATTACHMENTS_PER_GUN ? gunId + ':' + attId : attId);
/** an older save's three sights become their types and variants (see the head of this file). Safe to run on any save, any number of times. */
export function migrate(b) {
  const att = new Set();
  for (const k of b.att) {
    const i = k.lastIndexOf(':'), gun = k.slice(0, i + 1), id = k.slice(i + 1), now = OLD_SIGHTS[id];
    if (now) { att.add(gun + ATT[now].type); att.add(gun + now); } else att.add(k);   // (an unknown key is kept: it harms nothing)
  }
  b.att = [...att];
  for (const n in b.load) { const fits = b.load[n] && b.load[n].fit; if (fits && typeof fits === 'object') for (const g in fits) { const f = fits[g]; if (f && typeof f === 'object' && OLD_SIGHTS[f.sight]) f.sight = OLD_SIGHTS[f.sight]; } }
  return b;
}
const streak = {}; // kills with each gun in this life (not saved: a life does not outlast the page)

export const loadout = {
  // the saved block, made whole (an old save has none; an edited one may hold anything)
  get data() {
    const e = save.data.econ; let d = e.guns;
    if (!d || typeof d !== 'object' || d._ok !== save.data) {
      const b = blank(); d = d && typeof d === 'object' ? d : {};
      for (const k of ['own', 'att', 'ret', 'sh', 'ml']) b[k] = Array.isArray(d[k]) ? d[k].filter((x) => typeof x === 'string') : [];
      b.ch = d.ch && typeof d.ch === 'object' ? d.ch : {}; b.load = d.load && typeof d.load === 'object' ? d.load : {};
      migrate(b);   // an older save's sights (holo, reflex, cobra) become Holo A, Reflex A, Red Dot B
      Object.defineProperty(b, '_ok', { value: save.data, enumerable: false }); // (checked once per loaded save; never written to it)
      e.guns = d = b;
    }
    return d;
  },

  // ---- challenges ------------------------------------------------------------------------------------------------------------
  counter(bucket, key) { const c = this.data.ch[bucket]; return c ? Math.max(0, Math.floor(Number(c[key]) || 0)) : 0; },
  /** how far a challenge has come: { have, n, done }. gunId: the gun the item belongs to (used unless the challenge names one) */
  progress(ch, gunId) {
    if (!ch) return { have: 0, n: 0, done: false };
    const have = this.counter(ch.with || gunId, ch.kind === 'long' ? 'long' + ch.m : ch.kind);
    return { have: Math.min(have, ch.n), n: ch.n, done: have >= ch.n };
  },
  /** a kill by the player with a gun: { gun, ads (aimed), dist (metres) }. Returns the ids of items it has just unlocked. */
  kill(k) {
    if (!k || !GUN[k.gun]) return [];
    const before = this.unlockedList(), ch = this.data.ch;
    streak[k.gun] = (streak[k.gun] || 0) + 1; streak.any = (streak.any || 0) + 1;
    for (const b of [k.gun, 'any']) {
      const c = ch[b] && typeof ch[b] === 'object' ? ch[b] : (ch[b] = {});
      c.kills = (c.kills || 0) + 1; if (k.ads) c.ads = (c.ads || 0) + 1; else c.hip = (c.hip || 0) + 1;
      for (const m of LONG_M) if (k.dist >= m) c['long' + m] = (c['long' + m] || 0) + 1;
      if (streak[b] > (c.life || 0)) c.life = streak[b];
    }
    save.write();
    const now = this.unlockedList().filter((x) => !before.includes(x));
    if (now.length && this.onUnlock) this.onUnlock(now);
    return now;
  },
  /** the player has died: "kills in one life" starts again */
  died() { for (const k in streak) delete streak[k]; },
  onUnlock: null, // (list of 'gun:att' / gun ids just earned by a challenge)
  unlockedList() {
    const out = [];
    for (const id in GUN) { const g = GUN[id]; if (g.ready && this.ownsGun(id)) { out.push(id); for (const s in g.slots) for (const a of g.slots[s]) if (this.ownsAtt(id, a)) out.push(id + ':' + a); } }
    return out;
  },

  // ---- what is owned ------------------------------------------------------------------------------------------------------------
  ownsGun(id) { const g = GUN[id]; if (!g || !g.ready) return false; return g.price === 0 || this.data.own.includes(id) || (!!g.unlock && this.progress(g.unlock.challenge, id).done); },
  /** is a sight TYPE ('reddot' | 'holo' | 'reflex') unlocked on this gun: bought, or its challenge done */
  ownsType(gunId, typeId) {
    if (!GUN[gunId] || !SIGHT_TYPE[typeId]) return false;
    return this.data.att.includes(attKey(gunId, typeId)) || this.progress(typeUnlock(gunId, typeId).challenge, gunId).done;
  },
  ownsAtt(gunId, attId) {
    const g = GUN[gunId], a = ATT[attId]; if (!g || !a) return false;
    if (!a.unlock) return true; // comes with the gun
    if (a.type) {   // a sight variant: its type must be unlocked on the gun; then the type's own variant is there, a cosmetic one is bought or earned
      if (!this.ownsType(gunId, a.type)) return false;
      if (!a.look || sightBase(gunId, a.type) === attId) return true;
    }
    return this.data.att.includes(attKey(gunId, attId)) || this.progress(unlockFor(gunId, attId).challenge, gunId).done;
  },
  // (an exclusive colour is never for sale: it is owned once its id is in the list, which only its event writes)
  ownsRet(id) { const r = RET[id]; if (!r) return false; if (r.money) return !!r.enabled && this.data.ret.includes(id); if (r.exclusive) return this.data.ret.includes(id); return r.price === 0 || this.data.ret.includes(id); },

  // ---- buying with Credits: { ok } or { ok: false, need } (need = Credits short), as cosmetics.buy -------------------------------
  pay(price, list, key) {
    if (!(price > 0)) return { ok: false, why: 'This is not for sale.' };
    // (asked for a quote, see `quote`: nothing is paid; the answer names the item as the server knows it, and its price)
    if (this.quoting) { const d = this.data; return { ok: false, quote: { id: (list === d.own ? 'gun.' : list === d.att ? 'att.' : list === d.ret ? 'ret.' : list === d.sh ? 'shield.' : 'melee.') + key, price } }; }
    if (econ.credits < price) return { ok: false, need: price - econ.credits };
    if (!econ.spend(price)) return { ok: false, need: price - econ.credits };
    list.push(key); save.write(); return { ok: true };
  },
  /**
   * With an account the Credits are the server's, so the server sells (js/core/store.js buyArmory). This asks one of the
   * buy functions below what it WOULD buy, without paying: { ok: true, id: 'gun.mp5' | 'att.m4a1:holo' | 'ret.green' |
   * 'shield.heavy' | 'melee.karambit', price }, or { ok: true, owned: true }, or the same { ok: false, why } a purchase gives.
   */
  quote(fn) { this.quoting = true; try { const r = fn(); return r.quote ? { ok: true, ...r.quote } : r.ok ? { ok: true, owned: true } : r; } finally { this.quoting = false; } },
  /**
   * Signed in, the BOUGHT lists are the server's word, as Credits and cosmetics are: what the account owns there
   * ('gun.mp5', 'att.m4a1:holo' ...) replaces them. An account starts fresh, so nothing a guest bought in this browser
   * comes with it (a local save can be edited); the guest's own save, with its purchases, comes back on signing out.
   * Challenge counters and the saved loadouts stay: `set` and `fit` drop whatever is no longer owned.
   */
  adoptServer(owned) {
    const d = this.data, lists = { gun: (d.own = []), att: (d.att = []), ret: (d.ret = []), shield: (d.sh = []), melee: (d.ml = []) };
    for (const k of Array.isArray(owned) ? owned : []) { if (typeof k !== 'string') continue; const i = k.indexOf('.'), list = lists[k.slice(0, i)], id = k.slice(i + 1); if (list && id && !list.includes(id)) list.push(id); }
  },
  /** why a purchase or a change did not go through, in words a player can act on */
  why(r) { return r.why || (r.need ? `Not enough Credits. You need ${fmtCredits(r.need)} more.` : 'That did not work. Try again.'); },
  buyGun(id) { const g = GUN[id]; if (!g || !g.ready) return { ok: false, why: 'This gun is not available yet.' }; if (this.ownsGun(id)) return { ok: true }; return this.pay(g.unlock && g.unlock.credits, this.data.own, id); },
  buyAtt(gunId, attId) {
    const g = GUN[gunId], a = ATT[attId]; if (!g || !a || !g.ready) return { ok: false, why: 'This is not available yet.' };
    if (!(g.slots[a.slot] || []).includes(attId)) return { ok: false, why: 'It does not fit this gun.' };
    if (!this.ownsGun(gunId)) return { ok: false, why: `Buy the ${g.name} first. Its attachments can be bought once the gun is yours.`, needsGun: true };
    if (this.ownsAtt(gunId, attId)) return { ok: true };
    if (a.type) {
      // a sight variant. The type is not unlocked on this gun yet: its own variant buys the TYPE (the type's price); a
      // cosmetic variant has to wait for the type. The type is there: the cosmetic variant is its own price.
      if (!this.ownsType(gunId, a.type)) return sightBase(gunId, a.type) === attId ? this.pay(typeUnlock(gunId, a.type).credits, this.data.att, attKey(gunId, a.type)) : { ok: false, needs: a.type, why: `Unlock the ${SIGHT_TYPE[a.type].name} sight on this gun first.` };
      return this.pay(a.look.credits, this.data.att, attKey(gunId, attId));
    }
    return this.pay(a.unlock.credits, this.data.att, attKey(gunId, attId));
  },
  buyRet(id) { const r = RET[id]; if (!r) return { ok: false, why: 'No such reticle colour.' }; if (r.money) return { ok: false, soon: true, why: 'Coming soon.' }; /* real money: switched off */ if (this.ownsRet(id)) return { ok: true }; if (r.exclusive) return { ok: false, exclusive: true, why: 'An exclusive: it cannot be bought.' }; /* not for sale */ return this.pay(r.price, this.data.ret, id); },
  // ---- shields: bought with Credits, one carried per nation (or none) ----
  ownsShield(id) { const s = SHIELD[id]; return !!s && s.ready && this.data.sh.includes(id); },
  buyShield(id) { const s = SHIELD[id]; if (!s || !s.ready) return { ok: false, why: 'This shield is not available yet.' }; if (this.ownsShield(id)) return { ok: true }; return this.pay(s.price, this.data.sh, id); },
  /** put a shield in a nation's shield slot ('' = none) */
  setShield(nation, id) { if (id && !this.ownsShield(id)) return { ok: false, why: 'Not owned yet.' }; this.set(nation).shield = id || ''; save.write(); return { ok: true }; },
  // ---- melee weapons: the Navy Knife is everyone's; the others are bought with Credits, one carried per nation ----
  ownsMelee(id) { const m = MELEE_BY[id]; return !!m && m.ready && (m.price === 0 || this.data.ml.includes(id)); },
  buyMelee(id) { const m = MELEE_BY[id]; if (!m || !m.ready) return { ok: false, why: 'This weapon is not available yet.' }; if (this.ownsMelee(id)) return { ok: true }; return this.pay(m.price, this.data.ml, id); },
  /** put a melee weapon in a nation's melee slot */
  setMelee(nation, id) { if (!this.ownsMelee(id)) return { ok: false, why: 'Not owned yet.' }; this.set(nation).melee = id; save.write(); return { ok: true }; },

  // ---- the loadout saved for a nation ------------------------------------------------------------------------------------------------
  // -> { main, side, fit: { gunId: { slot: attachment id or '' } }, ret }: always whole and legal (owned, ready, fitting)
  set(nation) {
    const n = NATION_KEYS.includes(nation) ? nation : 'aethia', L = this.data.load;
    const s = L[n] && typeof L[n] === 'object' ? L[n] : (L[n] = {});
    for (const slot of ['main', 'side']) { const g = GUN[s[slot]]; if (!g || g.slot !== slot || (g.nation !== n && g.nation !== 'both') || !this.ownsGun(g.id)) s[slot] = defaultGun(n, slot).id; }
    if (!s.fit || typeof s.fit !== 'object') s.fit = {};
    if (!this.ownsRet(s.ret)) s.ret = DEFAULT_RETICLE;
    if (s.shield && !this.ownsShield(s.shield)) s.shield = '';
    if (!this.ownsMelee(s.melee)) s.melee = MELEE_DEFAULT;
    return s;
  },
  /** the attachments saved for a gun of this nation, with anything not owned taken off */
  fit(nation, gunId) {
    const s = this.set(nation), f = cleanFit(gunId, s.fit[gunId]), g = GUN[gunId];
    for (const slot in f) if (f[slot] && !this.ownsAtt(gunId, f[slot])) f[slot] = g.noEmpty && g.noEmpty.includes(slot) ? g.defaults[slot] : '';
    return f;
  },
  equipGun(nation, id) { const g = GUN[id]; if (!g || !this.ownsGun(id) || (g.nation !== nation && g.nation !== 'both')) return { ok: false, why: 'Not owned yet.' }; this.set(nation)[g.slot] = id; save.write(); return { ok: true }; },
  /** put an attachment in a slot ('' takes it off) */
  fitAtt(nation, gunId, slot, attId) {
    const g = GUN[gunId]; if (!g || !g.slots[slot]) return { ok: false, why: 'It does not fit this gun.' };
    if (attId && (!g.slots[slot].includes(attId) || !this.ownsAtt(gunId, attId))) return { ok: false, why: 'Not owned yet.' };
    if (!attId && g.noEmpty && g.noEmpty.includes(slot)) return { ok: false, why: 'This slot cannot be left empty.' };
    const s = this.set(nation), f = this.fit(nation, gunId); f[slot] = attId || ''; s.fit[gunId] = f; save.write(); return { ok: true };
  },
  setRet(nation, id) { if (!this.ownsRet(id)) return { ok: false, why: RET[id] && RET[id].money ? 'Coming soon.' : RET[id] && RET[id].exclusive ? 'An exclusive: it cannot be bought.' : 'Not owned yet.' }; this.set(nation).ret = id; save.write(); return { ok: true }; },
  /** what the player's marine of this nation carries into battle: { main: { id, fit }, side: { id, fit }, ret, shield ('' = none), melee } */
  carry(nation) { const s = this.set(nation); return { main: { id: s.main, fit: this.fit(nation, s.main) }, side: { id: s.side, fit: this.fit(nation, s.side) }, ret: s.ret, shield: s.shield || '', melee: s.melee }; },
  /** a computer-controlled marine's guns: the nation's default rifle and pistol with a plausible mix of attachments */
  crew(nation, rnd = Math.random) {
    const roll = (table) => { let r = rnd(); for (const [id, p] of table) { if ((r -= p) < 0) return id; } return ''; };
    const s = defaultGun(nation, 'side').id; let m = defaultGun(nation, 'main').id;
    const mf = { sight: roll([['', 0.45], ['holo_a', 0.3], ['acog', 0.15], ['scope3', 0.1]]), under: roll([['', 0.4], ['vgrip', 0.2], ['agrip', 0.15], ['laser', 0.1], ['light', 0.15]]), muzzle: roll([['', 0.55], ['fhider', 0.2], ['supp', 0.1], ['brake', 0.15]]) };
    const sf = { sight: roll([['', 0.75], ['reflex_a', 0.15], ['reddot_b', 0.1]]), under: roll([['', 0.7], ['light', 0.2], ['laser', 0.1]]), muzzle: roll([['', 0.85], ['supp', 0.1], ['brake', 0.05]]) }, side = { id: s, fit: cleanFit(s, sf) };
    const shield = rnd() < SHIELD_AI.share ? (rnd() < SHIELD_AI.heavy ? 'heavy' : 'tactical') : '';   // some carry a shield (js/core/arsenal.js SHIELD_AI)
    // a few carry one of their nation's buyable main guns in place of the rifle (CREW_GUNS; rolled last, so the rolls above are as they were).
    // The parts rolled for the rifle go on it where they fit (a submachine gun takes no magnifying sight: it keeps its irons then).
    let r = rnd(); for (const g of gunsFor(nation, 'main')) { const p = g.price !== 0 ? CREW_GUNS[g.id] || 0 : 0; if (p > 0 && (r -= p) < 0) { m = g.id; break; } }
    // and a few carry a buyable sidearm (a machine pistol) in place of the pistol, wearing the parts rolled for the pistol where they fit (rolled after everything else)
    r = rnd(); for (const g of gunsFor(nation, 'side')) { const p = g.price !== 0 ? CREW_GUNS[g.id] || 0 : 0; if (p > 0 && (r -= p) < 0) { side.id = g.id; side.fit = cleanFit(g.id, sf); break; } }
    return {
      main: { id: m, fit: cleanFit(m, mf) },
      side,
      ret: DEFAULT_RETICLE,
      shield,
      melee: MELEE_DEFAULT,   // every computer-controlled marine carries the service knife
    };
  },
  /** the guns a nation's Gunsmith page lists for a slot (ready ones) */
  guns(nation, slot) { return gunsFor(nation, slot); },
  slots(gunId) { const g = GUN[gunId]; return g ? SLOT_ORDER.filter((s) => g.slots[s]) : []; },
};
