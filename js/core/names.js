// The names a player owns: the callsign (free, shown with the rank badge wherever the player is named) and one custom
// name per ship, submarine or aircraft type per nation (bought with Credits, shown in kill messages, on the unit's card
// and on the results screen). Both go through the same filter (js/core/namefilter.js). Everything is kept in the save;
// with an account the server keeps them and checks them again itself (js/core/store.js).
import { save } from './save.js';
import { econ, NAME_PRICES } from './economy.js';
import { UNITS, UNIT_ORDER } from './config.js';
import { checkName } from './namefilter.js';

// ---- config ---------------------------------------------------------------------------------------------------------------------
// A guest, and anyone who skips the first-play prompt, is "Sailor" and four digits, picked once and then kept.
export const GUEST_NAME = { word: 'Sailor', digits: 4 };
// Which units can carry a custom name: every ship, submarine and aircraft. Not the marine (the marine is the player:
// the callsign is their name).
export const NAMEABLE = UNIT_ORDER.filter((k) => UNITS[k].kind !== 'soldier');

const profile = () => { const d = save.data; if (!d.profile || typeof d.profile !== 'object') d.profile = { callsign: '', picked: false, asked: false }; return d.profile; };
const book = (nation) => { const e = save.data.econ; if (!e.names || typeof e.names !== 'object') e.names = {}; return e.names[nation] || (e.names[nation] = {}); };

/** a fresh guest name: "Sailor" and four digits (never one the filter refuses) */
export function guestName(rnd = Math.random) {
  for (let i = 0; i < 50; i++) { const n = GUEST_NAME.word + String(Math.floor(rnd() * 10 ** GUEST_NAME.digits)).padStart(GUEST_NAME.digits, '0'); if (checkName(n).ok) return n; }
  return GUEST_NAME.word + '0'.repeat(GUEST_NAME.digits - 1) + '7';
}

export const names = {
  // ---- the callsign ----
  // Call once after the save is loaded: a save without a callsign (a new player, or a save from before callsigns) gets its
  // guest name here, and keeps it. A stored callsign the filter no longer accepts (the word list grew, or the save was
  // edited) is replaced the same way.
  init() {
    const p = profile();
    if (!p.callsign || !checkName(p.callsign).ok) { p.callsign = guestName(); p.picked = false; save.write(); }
    return p.callsign;
  },
  get callsign() { const p = profile(); return p.callsign || this.init(); },
  /** has the player typed a callsign of their own (true), or are they still on the guest name? */
  get picked() { return !!profile().picked; },
  /** should the first-play prompt be shown? Once: answering or skipping it both count. */
  get ask() { return !profile().asked; },
  /** the first-play prompt was answered or skipped */
  asked() { const p = profile(); if (!p.asked) { p.asked = true; save.write(); } },
  /** Change the callsign. Free, any number of times. Returns checkName's answer ({ ok, reason, code, name }). */
  setCallsign(text) {
    const r = checkName(text); if (!r.ok) return r;
    const p = profile(); p.callsign = r.name; p.picked = true; p.asked = true; save.write();
    this.onChange && this.onChange();
    return r;
  },
  onChange: null,

  // ---- custom unit names ----
  /** the custom name of this unit type for this nation, or '' */
  unit(nation, type) { const n = book(nation)[type]; return typeof n === 'string' && NAMEABLE.includes(type) && checkName(n).ok ? n : ''; },
  /** what naming this unit costs now: the first name, or a rename */
  price(nation, type) { return this.unit(nation, type) ? NAME_PRICES.rename : NAME_PRICES.first; },
  /**
   * Name (or rename) a unit type, paid from the player's Credits. Returns { ok: true, name, paid } or
   * { ok: false, reason, code } with code 'unit' (cannot be named), 'same' (already its name), 'credits' (and `need`), or
   * one of checkName's codes.
   */
  setUnit(nation, type, text) {
    if (!NAMEABLE.includes(type) || !save.data.econ.equip[nation]) return { ok: false, code: 'unit', reason: 'This unit cannot be named.' };
    const r = checkName(text); if (!r.ok) return r;
    const cur = this.unit(nation, type), price = this.price(nation, type);
    if (r.name === cur) return { ok: false, code: 'same', reason: 'That is already its name.' };
    if (econ.credits < price) return { ok: false, code: 'credits', need: price - econ.credits, reason: `Need ${(price - econ.credits).toLocaleString('en-US')} more Credits.` };
    book(nation)[type] = r.name;                       // written by the same save.write() that takes the Credits
    if (!econ.spend(price)) { if (cur) book(nation)[type] = cur; else delete book(nation)[type]; return { ok: false, code: 'credits', need: price - econ.credits, reason: 'Not enough Credits.' }; }
    return { ok: true, name: r.name, paid: price, reason: '' };
  },
};
