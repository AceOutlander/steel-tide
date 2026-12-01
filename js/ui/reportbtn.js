// The "Report name" control: a small button to put beside a callsign or a custom unit name that is NOT the player's own.
// First press asks ("Report this name?"), second press reports it (js/core/report.js) and says so; it then stays
// "Reported". Built from the shared .btn so it is a full-size tap target on a phone, and nothing in it needs a hover.
//
// The game is single-player today: every other unit is worked by the computer and named from the nation's own lists,
// so there is no other player's name on any screen and this control is not placed anywhere yet. When other players'
// names do appear (a multiplayer kill feed, a score sheet, a leaderboard), put it beside each:
//     row.appendChild(reportControl({ name: other.callsign, kind: 'callsign', where: 'scoresheet' }));
// or, in a screen written as text, `${reportHtml({ name, kind, where })}` and let the screen's click handler call
// reportClick(event) (menus.js already does).
import { reportName, reports } from '../core/report.js';

const LABEL = { idle: 'Report name', ask: 'Report this name?', done: 'Reported', own: 'Your own name' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** the control as HTML text, for screens that are written as one string */
export function reportHtml({ name, kind = 'callsign', where = '' }) {
  const done = reports.has(name, kind);
  return `<button type="button" class="btn small reportbtn${done ? ' done' : ''}" data-report="${esc(name)}" data-kind="${esc(kind)}" data-where="${esc(where)}"${done ? ' disabled' : ''} title="Tell us this name should not be allowed">${done ? LABEL.done : LABEL.idle}</button>`;
}
/** the control as an element */
export function reportControl(o) { const t = document.createElement('template'); t.innerHTML = reportHtml(o); const b = t.content.firstChild; b.addEventListener('click', (e) => { e.stopPropagation(); press(b); }); return b; }

function press(b) {
  if (b.disabled) return null;
  if (b.dataset.step !== 'ask') { // first press: ask. It goes back by itself if nothing follows.
    b.dataset.step = 'ask'; b.textContent = LABEL.ask; b.classList.add('ask');
    clearTimeout(b._t); b._t = setTimeout(() => { if (b.dataset.step === 'ask') { b.dataset.step = ''; b.textContent = LABEL.idle; b.classList.remove('ask'); } }, 5000);
    return null;
  }
  clearTimeout(b._t); b.dataset.step = ''; b.classList.remove('ask');
  const r = reportName({ name: b.dataset.report, kind: b.dataset.kind, where: b.dataset.where });
  b.textContent = r.ok ? LABEL.done : r.reason === 'That is your own name.' ? LABEL.own : LABEL.idle; b.disabled = true; b.classList.toggle('done', r.ok);
  return r;
}
/** for a screen's own click handler: true if the click was on a report control (and has been dealt with) */
export function reportClick(e) { const b = e.target.closest && e.target.closest('[data-report]'); if (!b) return false; press(b); return true; }
