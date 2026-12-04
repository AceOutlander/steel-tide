// Accounts and the Credit store: the game's side of the backend. Everything here is switched OFF until
// js/core/storeconfig.js names a backend (enabled: true and an api address). While it is off the game is local-save only
// and this file makes no network request at all.
//
// When it is on: the player signs in once for the whole site (js loaded from /account/hace.js on hunteracedev.com keeps the
// sign-in and shows the prompt before the game). An account starts fresh: nothing moves in from a guest's local save. The
// server holds the Credits, owned cosmetics and equipped set, and this module keeps the local copy in step with it. If the server
// cannot be reached the game still plays: battle results wait in a queue and are sent (and checked) later.
import { STORE_CONFIG } from './storeconfig.js';
import { save } from './save.js';
import { devlock } from './devlock.js';
import { rankOf } from './ranks.js';
import { reports, REPORTS } from './report.js';
import { checkName } from './namefilter.js';
import { loadout } from './loadout.js';

// The server's `owned` list holds the cosmetics and, since weapons can be bought with an account, the arsenal's items
// ('gun.mp5', 'att.m4a1:holo', 'ret.green', 'shield.heavy', 'melee.karambit'). The cosmetics' list in the save keeps only
// its own; the arsenal's go into the loadout's lists (js/core/loadout.js adoptServer).
const ARMORY_ID = /^(gun|att|ret|shield|melee)\./;
const takeOwned = (owned) => { loadout.adoptServer(owned); return owned.filter((k) => !ARMORY_ID.test(k)); };

const SESSION_KEY = 'steelTide.session.v1', TESTER_KEY = 'steelTide.tester', SAVE_KEY = 'steelTide.save.v1', GUEST_BACKUP = 'steelTide.guestBackup.v1';
// Signing in without the site account (the tester path, or a developer's test backend) replaces the wallet in this
// browser's save with the account's. The guest's own save is put aside first and comes back on signing out.
function backupGuest() { try { if (localStorage.getItem(GUEST_BACKUP) === null) { save.write(); localStorage.setItem(GUEST_BACKUP, localStorage.getItem(SAVE_KEY) || ''); } } catch { /* ignore */ } }
function restoreGuest() {
  try {
    const b = localStorage.getItem(GUEST_BACKUP); if (b === null) return false;
    save.frozen = true; if (b) localStorage.setItem(SAVE_KEY, b); else localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(GUEST_BACKUP); return true;
  } catch { return false; }
}
// ?tester=1 / ?tester=0 (see js/core/storeconfig.js)
try {
  const q = new URLSearchParams(location.search).get('tester');
  if (q === '1') localStorage.setItem(TESTER_KEY, '1');
  else if (q === '0' && localStorage.getItem(TESTER_KEY)) { localStorage.removeItem(TESTER_KEY); localStorage.removeItem(SESSION_KEY); if (restoreGuest()) location.replace(location.pathname); }
} catch { /* ignore */ }
const tester = () => { try { return !!STORE_CONFIG.testerApi && localStorage.getItem(TESTER_KEY) === '1'; } catch { return false; } };
// Developer checks may point the game at a test backend (steelTide.devApi). Players cannot: it is read only on the local
// test server with a developer flag in the address, or once the passcode lock is open (js/core/devlock.js). A backend
// that says what it likes about Credits must never be one a player can name.
// the site account (when its script is loaded and switched on) names the backend and holds the sign-in for every game
const site = () => (window.HACE && window.HACE.enabled ? window.HACE : null);
const api = () => { try { return (site() && site().api) || (devlock.flag && devlock.trusted && localStorage.getItem('steelTide.devApi')) || (STORE_CONFIG.enabled ? STORE_CONFIG.api : '') || (tester() ? STORE_CONFIG.testerApi : ''); } catch { return ''; } };
// The web shop page (hunteracedev.com/shop/) shares this browser's sign-in, so the game can find a sign-out or a sign-in
// it did not see being made. Signed out there: the guest's save is still put aside and there is no sign-in any more, so
// it goes back before the game reads the save, and the page loads again with it. (A sign-in made there: see `meet`.)
try { if (!site() && localStorage.getItem(GUEST_BACKUP) !== null && !localStorage.getItem(SESSION_KEY) && restoreGuest()) location.reload(); } catch { /* ignore */ }

export const store = {
  me: null, online: true, packs: null, mode: '', taxIncluded: false, onChange: null,
  get tester() { return tester(); },
  get enabled() { return !!api(); },
  get site() { return site(); },
  get token() { try { const h = site(); if (h) { const s = h.session(); return s ? s.token : ''; } return localStorage.getItem(SESSION_KEY) || ''; } catch { return ''; } },
  get signedIn() { return this.enabled && !!this.token; },

  async call(path, body, method = body ? 'POST' : 'GET') {
    if (!this.enabled) return { ok: false, error: 'off' };
    try {
      const r = await fetch(api() + path, { method, headers: { 'Content-Type': 'application/json', ...(this.token ? { Authorization: 'Bearer ' + this.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
      const d = await r.json().catch(() => ({})); this.online = true;
      if (r.status === 401 && this.token) this.forget();
      return { ok: r.ok, status: r.status, ...d };
    } catch { this.online = false; return { ok: false, error: 'offline', message: 'The server cannot be reached. Playing offline: your progress will sync later.' }; }
  },
  // battles finished but not yet confirmed by the server
  // (with the rank's Credits bonus and any rank rewards those battles paid here: the server works both out again itself)
  pending() { return (save.data.econ.queue || []).filter((b) => !b.synced && b.played).reduce((s, b) => s + b.ships + b.aircraft + Math.min(b.infantry, 1000) + b.participation + b.win + (b.bonus || 0) + (b.rankCredits || 0), 0); },
  pendingXp() { return (save.data.econ.queue || []).filter((b) => !b.synced && b.played).reduce((s, b) => s + ((b.xp && b.xp.total) || 0), 0); },
  // A sign-in the game did not see being made (the web shop page): no guest save has been put aside yet. Put it aside
  // now, before anything of the account's goes into the save, and mark the guest's waiting battles as dealt with, as
  // signing in here does: an account starts fresh, so nothing a guest earned is sent to it.
  meet() {
    try { if (site() || !this.token || localStorage.getItem(GUEST_BACKUP) !== null) return; } catch { return; }
    backupGuest(); const e = save.data.econ; e.queue = (e.queue || []).map((b) => ({ ...b, synced: true }));
  },
  // take the server's word for the wallet, and for rank XP once the server keeps it (me.xp). Rank rewards are then the
  // server's to pay, so the local "paid up to" mark just follows the rank.
  adopt(me) {
    if (!me) return; this.meet(); this.me = me; const e = save.data.econ; e.credits = me.credits + this.pending(); e.owned = takeOwned(me.owned); for (const n of ['aethia', 'extro']) if (me.equip && me.equip[n]) e.equip[n] = me.equip[n]; e.account = me.email;
    if (Number.isFinite(me.xp)) { e.xp = Math.max(0, Math.floor(me.xp)) + this.pendingXp(); e.rankPaid = rankOf(e.xp); }
    // the callsign and the custom unit names, once the server keeps them (me.callsign, me.names): the server's word, as for Credits
    if (typeof me.callsign === 'string' && checkName(me.callsign).ok) save.data.profile = { ...(save.data.profile || {}), callsign: me.callsign, picked: true, asked: true };
    if (me.names && typeof me.names === 'object') e.names = { aethia: {}, extro: {}, ...me.names };
    save.write(); this.onChange && this.onChange();
  },
  forget() { try { if (site()) site().clear(); localStorage.removeItem(SESSION_KEY); } catch { /* ignore */ } this.me = null; delete save.data.econ.account; save.write(); this.onChange && this.onChange(); },

  requestCode(email) { return this.call('/auth/request', { email }); },
  async verify(email, code) {
    const e = save.data.econ; // an account starts fresh: nothing from the local (guest) save is sent
    const r = await this.call('/auth/verify', { email, code });
    if (r.ok && r.token) { if (!site()) backupGuest(); try { localStorage.setItem(SESSION_KEY, r.token); } catch { /* ignore */ } e.queue = (e.queue || []).map((b) => ({ ...b, synced: true })); this.adopt(r.me); }
    return r;
  },
  async refresh() { if (!this.signedIn) return null; this.meet(); await this.flush(); const r = await this.call('/me'); if (r.ok) this.adopt(r.me); return r; },
  // send finished battles the server has not seen yet (each is counted once there, so sending twice is harmless)
  async flush() {
    if (!this.signedIn) return;
    for (const b of save.data.econ.queue || []) { if (b.synced || !b.played) continue; const r = await this.call('/battle', b); if (r.error === 'offline') return; b.synced = true; b.rejected = !r.ok; }
    save.write();
  },
  async buyCosmetic(id) { const r = await this.call('/cosmetics/buy', { id }); if (r.ok) { const e = save.data.econ; e.owned = takeOwned(r.owned); e.credits = r.credits + this.pending(); if (this.me) { this.me.credits = r.credits; this.me.owned = r.owned; } save.write(); this.onChange && this.onChange(); } return r; },
  // Guns, attachments, reticle colours, shields and melee weapons with an account: the server holds the price list (made
  // from js/core/arsenal.js: tools/gen-armory.mjs in the server's folder), checks the balance and takes the Credits.
  // `id` is what loadout.quote gives ('gun.mp5', 'att.m4a1:holo' ...). One purchase at a time.
  async buyArmory(id) {
    if (this.buying) return { ok: false, error: 'busy', message: 'Still buying the last one. Wait a moment.' };
    this.buying = true; let r; try { r = await this.call('/armory/buy', { id }); } finally { this.buying = false; }
    if (r.ok) { const e = save.data.econ; e.owned = takeOwned(r.owned); e.credits = r.credits + this.pending(); if (this.me) { this.me.credits = r.credits; this.me.owned = r.owned; } save.write(); this.onChange && this.onChange(); }
    return r;
  },
  /** why the server did not sell, in words a player can act on (r: what `call` gave back) */
  whyNot(r) {
    if (!r || r.ok) return '';
    if (r.error === 'offline') return 'The server cannot be reached. Check your connection and try again.';
    if (r.status === 401 || r.error === 'signed_out') return 'You have been signed out. Sign in again, then buy it.';
    if (r.error === 'short') return (r.message || 'Not enough Credits.').replace(/\d{4,}/g, (n) => Number(n).toLocaleString('en-US'));   // 7000 -> 7,000
    if (r.error === 'no_item') return 'The server does not sell this yet. Reload the game and try again.';
    if (r.status === 429 || r.status >= 500) return 'Server busy, try again in a moment.';
    return r.message || 'The server did not accept that. Reload the game and try again.';
  },
  // Names with an account: the server runs the same filter (js/core/namefilter.js), keeps callsigns unique and takes the
  // Credits for a unit name itself; the game then takes its answer ({ ok, me } or { ok: false, message }).
  async setCallsign(name) { const r = await this.call('/callsign', { name }); if (r.ok && r.me) this.adopt(r.me); return r; },
  async nameUnit(nation, unit, name) { const r = await this.call('/names/unit', { nation, unit, name }); if (r.ok && r.me) this.adopt(r.me); return r; },
  saveEquip() { if (this.signedIn) { clearTimeout(this._eq); this._eq = setTimeout(() => this.call('/equip', { equip: save.data.econ.equip }), 800); } },
  async loadPacks() { const r = await this.call('/packs'); if (r.ok) { this.packs = r.packs; this.mode = r.mode || ''; this.taxIncluded = !!r.taxIncluded; } return r; },
  // open Stripe Checkout in a new tab, then watch the balance for up to a minute
  async checkout(pack, onDone) {
    const before = this.me ? this.me.credits : 0, r = await this.call('/checkout', { pack }); if (!r.ok || !r.url) return r;
    window.open(r.url, '_blank', 'noopener');
    let n = 0; clearInterval(this._poll);
    this._poll = setInterval(async () => { n++; const m = await this.call('/me'); if (m.ok && m.me.credits > before) { clearInterval(this._poll); const got = m.me.credits - before; this.adopt(m.me); onDone && onDone(got); } else if (n >= 20) { clearInterval(this._poll); onDone && onDone(0); } }, 3000);
    return r;
  },
  // With the site account, signing out (or deleting the account) puts the guest's own save back in this browser and the
  // page reloads: the save is written one last time, then frozen so nothing from this session lands in the guest's save.
  async signOut() { const h = site(); if (h) { save.write(); save.frozen = true; await h.signOut(); location.reload(); return; } await this.call('/signout', {}); this.forget(); if (restoreGuest()) location.reload(); },
  async deleteAccount() { const h = site(); if (h) { save.write(); save.frozen = true; const r = await h.deleteAccount(); if (r.ok) location.reload(); else save.frozen = false; return r; } const r = await this.call('/account/delete', {}); if (r.ok) { this.forget(); if (restoreGuest()) location.reload(); } return r; },
  // signing in happens on the site's own page (which says the account starts fresh), then comes straight back here
  // "Report name" (js/core/report.js): the queue in the save is posted only while a backend is switched on
  wireReports() { reports.post = (body) => (this.enabled ? this.call(REPORTS.path, body) : Promise.resolve({ ok: false, error: 'off' })); if (!this.enabled) reports.post = null; else reports.flush(); },
  goSignIn() { const h = site(); if (!h) return false; save.write(); save.frozen = true; location.href = '/account/?mode=signin&game=steel-tide&back=' + encodeURIComponent(location.pathname + location.search); return true; },
};
