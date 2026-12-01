// "Report name": a player says that somebody else's callsign or custom unit name should not be there.
// A report is kept in a small queue in the save. While the account backend is switched off (js/core/store.js `enabled`)
// that is all that happens: nothing leaves this browser. Once it is on, js/core/store.js gives this module a way to send
// (`reports.post`) and the queue is posted to the server, which is where a report is acted on.
// The button itself is js/ui/reportbtn.js. This file imports nothing but the save, so a check can run it without a page.
import { save } from './save.js';

// ---- config ---------------------------------------------------------------------------------------------------------------------
// max: reports kept in the save (the oldest sent one goes first, then the oldest). path: where the backend takes them.
// kinds: what can be reported. maxLen: a longer "name" is not a name and is refused.
export const REPORTS = { max: 20, path: '/report/name', kinds: ['callsign', 'unit'], maxLen: 40 };

const queue = () => { const d = save.data; if (!Array.isArray(d.reports)) d.reports = []; return d.reports; };
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
// the player's own names cannot be reported (the control is not shown on them either)
const own = (name) => {
  const p = save.data.profile, e = save.data.econ || {}; if (p && p.callsign && same(p.callsign, name)) return true;
  for (const n of Object.values(e.names || {})) for (const v of Object.values(n || {})) if (same(v, name)) return true;
  return false;
};

export const reports = {
  /** set by js/core/store.js: (body) => a promise of { ok }, or null while there is no backend */
  post: null,
  get list() { return queue(); },
  /** has this name been reported from this save already? */
  has(name, kind) { return queue().some((r) => r.kind === kind && same(r.name, name)); },
  /** send whatever has not been sent yet. Does nothing (and makes no request) while there is no backend. */
  async flush() {
    if (!this.post) return 0; let n = 0;
    for (const r of queue()) {
      if (r.sent) continue;
      let res = null; try { res = await this.post({ name: r.name, kind: r.kind, where: r.where, at: r.at }); } catch { res = null; }
      if (!res || res.error === 'off' || res.error === 'offline') break;   // try again another time
      r.sent = true; n++;                                                   // (a refused report is not sent again either)
    }
    if (n) save.write();
    return n;
  },
};

/**
 * Report a name. name: the callsign or unit name as shown. kind: 'callsign' | 'unit'. where: a word about where it was
 * seen ('feed', 'results', ...), optional. Returns { ok, queued, already, online, reason }:
 *   ok       the report is on record (queued now, or it was there already)
 *   already  the same name had been reported from this save before (nothing was added)
 *   online   a backend is switched on, so the report is being sent
 *   reason   why not, when ok is false
 */
export function reportName({ name, kind = 'callsign', where = '' } = {}) {
  name = String(name == null ? '' : name).trim();
  if (!name || name.length > REPORTS.maxLen) return { ok: false, queued: false, reason: 'Nothing to report.' };
  if (!REPORTS.kinds.includes(kind)) return { ok: false, queued: false, reason: 'Unknown kind of name.' };
  if (own(name)) return { ok: false, queued: false, reason: 'That is your own name.' };
  const q = queue(), online = !!reports.post;
  if (reports.has(name, kind)) return { ok: true, queued: false, already: true, online, reason: '' };
  q.push({ name, kind, where: String(where).slice(0, 20), at: Date.now(), sent: false });
  while (q.length > REPORTS.max) { const i = q.findIndex((r) => r.sent); q.splice(i >= 0 ? i : 0, 1); }
  save.write();
  if (online) reports.flush();
  return { ok: true, queued: true, already: false, online, reason: '' };
}
