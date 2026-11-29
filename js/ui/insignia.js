// Rank and subscription insignia: display helpers only. Which ranks and subscriptions exist, what they cost and what
// they give is decided elsewhere; this module only knows where the pictures are and how a name is dressed.
// The art is in assets/badges/ (written by tools/badges/build.mjs), the name styles in css/insignia.css.

const BASE = new URL('../../assets/badges/', import.meta.url);
const SUBS = ['hunter', 'heroic', 'warlord', 'legend', 'champion']; // the picture sets that exist, lowest tier first
const SMALL_PX = 28; // at or under this size the simplified badge reads better than the full art
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const subKey = (tier) => { const k = String(tier || '').toLowerCase(); return SUBS.includes(k) ? k : ''; };
const rankNo = (n) => Math.min(12, Math.max(1, Math.round(Number(n) || 1)));

/** Address of the badge for rank n (1 to 12); small = the simplified one for 20 to 28 px. */
export function rankBadgeUrl(n, small = false) { return new URL(`rank_${String(rankNo(n)).padStart(2, '0')}${small ? '_s' : ''}.svg`, BASE).href; }

/** Address of a subscription badge ('hunter' ... 'champion'); small = the simplified one for 20 to 28 px. '' if unknown. */
export function subBadgeUrl(tier, small = false) { const k = subKey(tier); return k ? new URL(`sub_${k}${small ? '_s' : ''}.svg`, BASE).href : ''; }

/**
 * An <img> for a badge. kind: 'rank' (id = 1..12) or 'sub' (id = tier name). px: the size in CSS pixels; leave it out
 * for text-sized badges (1.5em, set by .badge) as in the kill feed. alt: say the rank's own name here if you have it.
 * Returns null for a subscription tier that has no badge.
 */
export function badgeImg(kind, id, px = 0, alt = '') {
  const sub = kind === 'sub', small = !px || px <= SMALL_PX, src = sub ? subBadgeUrl(id, small) : rankBadgeUrl(id, small);
  if (!src) return null;
  const img = document.createElement('img');
  img.className = `badge badge-${sub ? 'sub' : 'rank'}`; img.src = src; img.alt = alt || (sub ? `${cap(subKey(id))} subscriber` : `Rank ${rankNo(id)}`);
  img.decoding = 'async'; img.draggable = false;
  if (px) { img.width = px; img.height = px; img.style.width = img.style.height = px + 'px'; }
  return img;
}

/**
 * The classes that dress a player's name. A rank plate and a subscription style can be worn together.
 *   rank 11 -> 'nametag-silver' (brushed silver plate), rank 12 -> 'nametag-gold' (brushed gold plate): ranks only.
 *   sub 'heroic' -> coloured name, 'warlord' -> coloured name with glow, 'legend' -> moving gold outline,
 *   'champion' -> its own ruby-and-gold outline. 'hunter' has a badge but no name style.
 */
export function nameTagClass({ rank = 0, sub = '' } = {}) {
  const out = [], k = subKey(sub), r = Math.round(Number(rank) || 0);
  if (r >= 12) out.push('nametag-gold'); else if (r === 11) out.push('nametag-silver');
  if (k && k !== 'hunter') out.push('name-' + k);
  return out.join(' ');
}

/** A whole name for the kill feed or scoreboard: rank badge, subscription badge, then the dressed name. */
export function nameTag(name, { rank = 0, sub = '', px = 0, rankName = '' } = {}) {
  const wrap = document.createElement('span'); wrap.className = 'nt';
  if (rank) wrap.appendChild(badgeImg('rank', rank, px, rankName));
  const b = sub ? badgeImg('sub', sub, px) : null; if (b) wrap.appendChild(b);
  const nm = document.createElement('span'); nm.className = nameTagClass({ rank, sub }); nm.textContent = name; wrap.appendChild(nm);
  return wrap;
}
