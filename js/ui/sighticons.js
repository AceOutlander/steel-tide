// The Gunsmith's sight icons: for each sight a clean white silhouette of its front (the face the window is in), drawn
// here as SVG, with its own reticle inside the window in the player's reticle colour (a gradient, Candy Cane's bands and
// Prismatic's rainbow show in the icon too). Every shape is this game's own drawing: no logo, no maker's outline.
// The same outlines are the dark housing the Gunsmith's reticle preview looks through (js/ui/retpreview.js).
// It imports only the arsenal, so it can be drawn anywhere.
import { ATT, RET, DEFAULT_RETICLE } from '../core/arsenal.js';

// path builders, in the icon's own units: every icon is drawn in a box 64 wide and 56 high, y down
const rr = (x, y, w, h, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
const ci = (cx, cy, r) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const screw = (x, y, r = 2.2) => `${ci(x, y, r)}M${x - r} ${y}h${2 * r}M${x} ${y - r}v${2 * r}`;
export const ICON_W = 64, ICON_H = 56;
// body: the silhouette (filled white). win: the window (dark glass). ink: fine lines drawn dark on the body (screws, buttons,
// seams). c: the window's middle, r: half its smaller side (the reticle is drawn there, at that size).
export const SIGHT_ICONS = {
  // Red Dot (A): a short round tube on a low saddle, the brightness dial on its right, a cap on top (item 8)
  reddot_a: { body: ci(31, 25, 16) + rr(46, 18, 7, 14, 2) + rr(26, 4, 10, 6, 1.5) + rr(24, 38, 14, 6, 1) + rr(15, 43, 32, 9, 2), win: ci(31, 25, 12), ink: 'M48 21v8M17 47.5h28', c: [31, 25], r: 12 },
  // Red Dot B: a round window on a tall box mount
  reddot_b: { body: ci(32, 18, 15.5) + rr(19, 28, 26, 24, 2.5), win: ci(32, 18, 11.5), ink: 'M21 39h22M32 39v11M21 47h22', c: [32, 18], r: 11.5 },
  // Red Dot C: a tube with turrets on top and at the side, and a big illumination dial
  reddot_c: { body: ci(28, 27, 15.5) + rr(22, 4, 12, 10, 2) + rr(41, 20, 10, 12, 2) + ci(47, 43, 9.5) + rr(15, 41, 22, 10, 2), win: ci(28, 27, 11), ink: ci(47, 43, 6.2) + 'M47 43l4.2 -4.2M24 8h8M17 46h18', c: [28, 27], r: 11 },
  // Holographic (A): a rectangular window under a hood thicker over the top, minus and plus buttons on the face below (item 8)
  holo_a: { body: rr(12, 4, 40, 34, 5) + rr(9, 36, 46, 15, 2.5) + rr(52, 30, 5, 8, 1.5), win: rr(17, 11, 30, 23, 2.5), ink: rr(18, 40, 11, 6, 1.5) + rr(35, 40, 11, 6, 1.5) + 'M21 43h5M38 43h5M40.5 40.5v5M11 48.5h42', c: [32, 22.5], r: 10.5 },
  // Holo B: a housing with a minus and a plus button below the window
  holo_b: { body: rr(15, 3, 34, 32, 6) + rr(9, 29, 46, 23, 4), win: rr(20, 7, 24, 20, 4), ink: rr(13, 35, 15, 11, 2) + rr(36, 35, 15, 11, 2) + 'M17 40.5h7M40 40.5h7M43.5 37v7', c: [32, 17], r: 10 },
  // Holo C: a wide armoured housing with angular buttons at its sides
  holo_c: { body: 'M11 6h42l8 15v20l-7 11h-44l-7 -11v-20z', win: rr(13, 10, 38, 18, 3), ink: 'M9 33l11 -1l2 9l-9 5zM55 33l-11 -1l-2 9l9 5z' + rr(28, 34, 8, 8, 1), c: [32, 19], r: 9 },
  // Holo D: a tall hooded window on a riser
  holo_d: { body: rr(18, 2, 28, 31, 5) + rr(23, 31, 18, 11, 1) + rr(12, 40, 40, 12, 2) + rr(7, 33, 6, 15, 2), win: rr(22, 6, 20, 23, 3), ink: 'M26 33l3 6h6l3 -6M14 46h36', c: [32, 17.5], r: 10 },
  // Reflex (A): a small open sight, a thin frame round a window with a curved top, on a low deck (item 8)
  reflex_a: { body: 'M13 36v-17a9 9 0 0 1 9 -9h20a9 9 0 0 1 9 9v17z' + rr(8, 34, 48, 16, 2.5), win: 'M16 36v-16.5a6.5 6.5 0 0 1 6.5 -6.5h19a6.5 6.5 0 0 1 6.5 6.5v16.5z', ink: 'M10 42h44', c: [32, 25], r: 9.5 },
  // Reflex B: a round window, a box at its side, a post on the rail behind it
  reflex_b: { body: ci(37, 23, 18) + rr(5, 27, 17, 17, 2) + rr(22, 43, 34, 9, 1.5) + rr(31, 37, 12, 8, 1), win: ci(37, 23, 13.5), ink: 'M8 33h11M24 47.5h30' + ci(13.5, 39, 1.8), c: [37, 23], r: 13.5 },
  // Reflex C: a small boxy housing, a battery at its side
  reflex_c: { body: rr(13, 7, 31, 31, 4) + rr(43, 21, 12, 15, 3.5) + rr(9, 36, 42, 13, 2.5), win: rr(18, 11, 21, 20, 3), ink: ci(49, 28.5, 3.2) + 'M11 42.5h38', c: [28.5, 21], r: 10 },
  // 1.5x ACOG: a compact prism sight, a light-gathering strip along its top
  acog: { body: rr(15, 9, 34, 32, 9) + rr(27, 3, 10, 8, 2) + rr(48, 18, 8, 11, 2) + rr(20, 40, 24, 11, 2), win: ci(32, 25, 12), ink: 'M29 6h6M22 46h20', c: [32, 25], r: 12 },
  // 2x / 2.5x Compact: a short scope's flared objective, the turret caps on top and at the side, the low mount (item 8)
  compact2: { body: ci(31, 24, 17) + rr(25, 1, 12, 7, 2) + rr(47, 18, 8, 12, 2) + rr(19, 40, 24, 12, 2), win: ci(31, 24, 13.5), ink: 'M21 46h20M28 4.5h6', c: [31, 24], r: 13.5 },
  // 4x Prism: an eight-sided body round the hooded objective, the top strip with its cap, the windage cap, the low mount
  prism4: { body: 'M21 6h20l11 11v16l-11 11h-20l-11 -11v-16z' + rr(25, 0, 12, 7, 2) + rr(50, 19, 7, 10, 2) + rr(19, 42, 24, 10, 2), win: ci(31, 25, 13), ink: 'M21 47h20M28 3.5h6', c: [31, 25], r: 13 },
  // 3x telescopic: the objective bell, two turrets, a ring mount
  scope3: { body: ci(31, 24, 20) + rr(25, 0, 12, 7, 2) + rr(50, 18, 8, 12, 2) + rr(22, 42, 18, 11, 2), win: ci(31, 24, 15.5), ink: 'M24 47.5h14M28 3.5h6', c: [31, 24], r: 15.5 },
};
SIGHT_ICONS.scope4 = SIGHT_ICONS.scope612 = SIGHT_ICONS.scope3; SIGHT_ICONS.compact25 = SIGHT_ICONS.compact2;

// The reticles, as small drawings about (0, 0), y down, sized to a window of half-size 10. C: the paint of the lit parts
// (a colour or a gradient), E: the paint of a scope's etched lines. Each is the shape the sight draws in battle, simplified.
const st = (d, C, w = 1.5) => `<path d="${d}" fill="none" stroke="${C}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const fl = (d, C) => `<path d="${d}" fill="${C}"/>`;
const dashed = (r, n, gap, C, w = 1.5, turn = 0) => { const seg = (2 * Math.PI * r) / n; return `<circle r="${r}" fill="none" stroke="${C}" stroke-width="${w}" stroke-dasharray="${(seg * (1 - gap)).toFixed(2)} ${(seg * gap).toFixed(2)}" transform="rotate(${turn})"/>`; };
const CHEV = 'M-3.4 3.8L0 0L3.4 3.8';
const GLYPH = {
  dot: (C) => fl(ci(0, 0, 2.6), C),
  finedot: (C) => fl(ci(0, 0, 1.9), C),
  ringchevron: (C) => dashed(7.4, 6, 0.28, C, 1.5, -21) + st(CHEV, C, 1.5),
  circledot: (C) => st(ci(0, 0, 6.6), C, 1.1) + fl(ci(0, 0, 1.3), C),
  arcschevron: (C) => dashed(5, 4, 0.32, C, 1.5, 15) + st('M-2.4 2.9L0 0.2L2.4 2.9', C, 1.4),
  dashline: (C) => st('M-9.4 0h2.6M-5 0h1.6M9.4 0h-2.6M5 0h-1.6', C, 1.6) + fl(ci(0, 0, 1.5), C),
  ringcross: (C) => st(ci(0, 0, 6.8) + 'M-6.8 0h4.6M6.8 0h-4.6M0 -6.8v4.6M0 6.8v-4.6', C, 1.3),
  reflexdot: (C) => fl(ci(0, 0, 2.2), C),
  chevronbars: (C) => st(CHEV + 'M0 5.4v3M-9.4 0h4M9.4 0h-4', C, 1.5),
  triangledot: (C) => st('M0 -5.6L6 4.2H-6z', C, 1.3) + fl(ci(0, 0, 1.3), C),
  acog: (C, E) => st('M0 6.2v5M-3 8h6M-2 10.4h4M-11 0h4.4M11 0h-4.4', E, 0.8) + dashed(5.2, 4, 0.3, C, 1.5, 13.5) + st('M-2.4 2.8L0 0L2.4 2.8', C, 1.4),
  compact: (C, E) => st('M-12.6 0h8M12.6 0h-8M0 -12.6v8M0 12.6v-8', E, 0.7) + st(ci(0, 0, 3.4), C, 1) + fl(ci(0, 0, 0.9), C),
  compactbdc: (C, E) => st('M-12.6 0h8M12.6 0h-8M0 -12.6v8M0 12.6v-8M-1.8 6h3.6M-2.3 8.5h4.6M-2.8 11h5.6', E, 0.7) + st(ci(0, 0, 3.4), C, 1) + fl(ci(0, 0, 0.9), C),
  prism: (C, E) => st('M-12.6 0h9M12.6 0h-9M0 -12.6v9M0 12.6v-7.6M-3 6.6h6M-2.4 9h4.8M-1.8 11.4h3.6', E, 0.7) + st('M-2.6 3.1L0 0L2.6 3.1', C, 1.3),
  scope: (C, E) => st('M-12.6 0h9.6M12.6 0h-9.6M0 -12.6v9.6M0 12.6v-9.6M-2 5.2h4', E, 0.7) + st('M-12.8 0h3.4M12.8 0h-3.4M0 12.8v-3.4', E, 2) + dashed(7.6, 8, 0.36, C, 1.4) + st('M-3 -2.3A3.8 3.8 0 0 0 -3 2.3M3 -2.3A3.8 3.8 0 0 1 3 2.3', C, 1.2) + fl(ci(0, 0, 1.1), C),
};
// the paint of the lit parts for a reticle colour: a plain colour, or a gradient definition and its url
function paint(retId, gid, ext) {
  const r = RET[retId] || RET[DEFAULT_RETICLE];
  if (r.none) return { C: '', defs: '' };
  if (r.prismatic) return { C: `url(#${gid})`, defs: `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${-ext}" y1="${-ext * 0.6}" x2="${ext}" y2="${ext * 0.6}">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<stop offset="${(i / 6).toFixed(3)}" stop-color="hsl(${i * 55},100%,60%)"/>`).join('')}</linearGradient>` };
  if (r.colors.length < 2) return { C: r.colors[0], defs: '' };
  // two colours: from the first at the top to the second at the bottom; with bands, repeating on a slant
  if (r.bands) { const k = ext / r.bands / 1.5; return { C: `url(#${gid})`, defs: `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" spreadMethod="reflect" x1="0" y1="0" x2="${k.toFixed(2)}" y2="${k.toFixed(2)}"><stop offset="0.15" stop-color="${r.colors[0]}"/><stop offset="0.85" stop-color="${r.colors[1]}"/></linearGradient>` }; }
  return { C: `url(#${gid})`, defs: `<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${-ext}" x2="0" y2="${ext}"><stop offset="0.1" stop-color="${r.colors[0]}"/><stop offset="0.9" stop-color="${r.colors[1]}"/></linearGradient>` };
}
let serial = 0;
/** how far the lit parts of each reticle drawing reach from its middle (for the gradient to run across exactly them) */
const EXT = { dot: 2.6, finedot: 1.9, ringchevron: 8.2, circledot: 7.2, arcschevron: 5.8, dashline: 9, ringcross: 7.5, reflexdot: 2.2, chevronbars: 8.4, triangledot: 5.6, acog: 6, scope: 8.3, compact: 4, compactbdc: 4, prism: 3.2 };
/** a reticle alone, as an SVG group about its own middle (scale k) */
export function reticleGlyph(shape, retId, k = 1, gid = 'sgr' + ++serial) {
  const g = GLYPH[shape] || GLYPH.dot, p = paint(retId, gid, EXT[shape] || 8);
  // (No Reticle: the lit parts are not there; a scope's etched lines stay)
  const body = p.C ? g(p.C, 'rgba(235,240,244,.62)') : ['acog', 'scope', 'compact', 'compactbdc', 'prism'].includes(shape) ? g('none', 'rgba(235,240,244,.62)') : '';
  return `${p.defs ? `<defs>${p.defs}</defs>` : ''}<g transform="scale(${k})">${body}</g>`;
}
/**
 * A sight's icon: its white silhouette, its dark window, its reticle in the reticle colour `retId`.
 * -> an <svg> string (class "sgi"), sized by CSS (it keeps its 64 : 56 shape).
 */
export function sightIcon(attId, retId = DEFAULT_RETICLE) {
  const a = ATT[attId], I = SIGHT_ICONS[attId]; if (!a || !I) return '';
  const k = Math.min(1.15, I.r / 10.5);
  return `<svg class="sgi" viewBox="0 0 ${ICON_W} ${ICON_H}" aria-hidden="true" focusable="false"><path d="${I.body}" fill="#f4f7f9"/><path d="${I.win}" fill="#10161b"/><path d="${I.ink}" fill="none" stroke="#10161b" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><g transform="translate(${I.c[0]} ${I.c[1]})">${reticleGlyph(a.reticle, retId, k)}</g></svg>`;
}
/** iron sights (no sight fitted): a plain notch and post, for the card that leaves the slot empty */
export function ironIcon() {
  return `<svg class="sgi" viewBox="0 0 ${ICON_W} ${ICON_H}" aria-hidden="true" focusable="false"><path d="M12 44v-22h10v10h20v-10h10v22z" fill="#f4f7f9"/><path d="${rr(29, 14, 6, 18, 1)}" fill="#f4f7f9" opacity=".75"/><path d="M8 48h48" stroke="#f4f7f9" stroke-width="2" stroke-linecap="round"/></svg>`;
}
