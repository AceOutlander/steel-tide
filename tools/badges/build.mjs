// Writes the badge art in assets/badges/: five subscription badges (large and small), twelve rank badges and the
// Chief's emblem preview. Everything is drawn here as plain SVG, nothing is downloaded.
//   node tools/badges/build.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { rankEmblemSvg } from '../../js/gfx/rankemblem.js';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'badges');
mkdirSync(OUT, { recursive: true });
const r2 = (n) => Math.round(n * 100) / 100;
let total = 0;
const put = (name, s) => { const t = s.replace(/\n\s*/g, '').replace(/>\s+</g, '><'); writeFileSync(join(OUT, name), t + '\n'); total += t.length + 1; };

/* ------------------------------------------------------------------ shared pieces */
const stops = (list) => list.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('');
const lin = (id, list, x1 = 0, y1 = 0, x2 = 1, y2 = 1, user = false) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${user ? ' gradientUnits="userSpaceOnUse"' : ''}>${stops(list)}</linearGradient>`;
const rad = (id, list, cx = 0.5, cy = 0.5, r = 0.5) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops(list)}</radialGradient>`;
const rev = (list) => list.map(([o, c, a]) => [r2(1 - o), c, a]).reverse();

const GOLD = [[0, '#fff6c9'], [0.25, '#f6d15a'], [0.5, '#d29d27'], [0.78, '#8e6312'], [1, '#e2b649']];
const SILVER = [[0, '#ffffff'], [0.25, '#dfe5ec'], [0.5, '#a3adba'], [0.78, '#606b79'], [1, '#c3cbd5']];
const STEEL = [[0, '#eef3f8'], [0.3, '#b4c2d1'], [0.6, '#74869a'], [0.85, '#465465'], [1, '#8fa1b5']];
const GUN = [[0, '#c0c5ce'], [0.3, '#7d838e'], [0.6, '#474a54'], [0.85, '#23232a'], [1, '#62656f']];

const head = (label, anim = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" role="img" aria-label="${label}"><title>${label}</title>${anim}`;
const fx = (p, d, blur = 4, dy = 5) => `<clipPath id="${p}c"><path d="${d}"/></clipPath>
  <filter id="${p}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${blur}"/></filter>
  <filter id="${p}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="${dy}" stdDeviation="4" flood-color="#000" flood-opacity=".5"/></filter>
  <filter id="${p}w" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="1.2" dy="2.4" stdDeviation="1.6" flood-color="#000" flood-opacity=".5"/></filter>`;

// A shield with a bevelled metal rim: dark outline, field, decoration and inner shadow clipped to the field, then the
// rim in two planes (the outer slope lit from the top left, the inner slope lit from the bottom right) and a ridge line.
function shield({ p, d, field, rimA, rimB, w = 7, outline = '#0b1017', deco = '', inner = 0.5, ridge = '#ffffff' }) {
  return `<path d="${d}" fill="none" stroke="${outline}" stroke-width="${w + 3.2}" stroke-linejoin="round"/>
  <path d="${d}" fill="url(#${field})"/>
  <g clip-path="url(#${p}c)">${deco}<path d="${d}" fill="none" stroke="#05080d" stroke-opacity="${inner}" stroke-width="${w + 13}" filter="url(#${p}b)"/></g>
  <path d="${d}" fill="none" stroke="url(#${rimA})" stroke-width="${w}" stroke-linejoin="round"/>
  <g clip-path="url(#${p}c)"><path d="${d}" fill="none" stroke="url(#${rimB})" stroke-width="${w}" stroke-linejoin="round"/></g>
  <path d="${d}" fill="none" stroke="${ridge}" stroke-opacity=".6" stroke-width=".7" stroke-linejoin="round"/>`;
}
const ball = (x, y, r, grad, ol) => `<circle cx="${x}" cy="${y}" r="${r + 0.9}" fill="${ol}"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${grad})"/><circle cx="${r2(x - r * 0.32)}" cy="${r2(y - r * 0.36)}" r="${r2(r * 0.26)}" fill="#fff" fill-opacity=".9"/>`;

// Laurel branch pair: leaves set along a curve from the bottom centre up each side, each with a lit half and a vein.
function leafDef(id, grad, ol, vein) {
  return `<g id="${id}"><path d="M0 0 C6.2 -6 6.2 -16 0 -24 C-6.2 -16 -6.2 -6 0 0 Z" fill="url(#${grad})" stroke="${ol}" stroke-width=".8" stroke-linejoin="round"/><path d="M0 -.6 C-5.4 -6.4 -5.4 -15.6 0 -23 Z" fill="#fff" fill-opacity=".34"/><path d="M0 -1.6 L0 -21" fill="none" stroke="${vein}" stroke-width=".7" stroke-linecap="round"/></g>`;
}
function wreath({ leaf, stem, sw = 3, from, ctrl, to, n = 9, mirror = 200, size = 1, spread = [38, 34] }) {
  const B = (t) => [(1 - t) ** 2 * from[0] + 2 * (1 - t) * t * ctrl[0] + t * t * to[0], (1 - t) ** 2 * from[1] + 2 * (1 - t) * t * ctrl[1] + t * t * to[1]];
  const D = (t) => [2 * (1 - t) * (ctrl[0] - from[0]) + 2 * t * (to[0] - ctrl[0]), 2 * (1 - t) * (ctrl[1] - from[1]) + 2 * t * (to[1] - ctrl[1])];
  const use = (x, y, a, k) => `<use href="#${leaf}" transform="translate(${r2(x)} ${r2(y)}) rotate(${r2(a)}) scale(${r2(k)})"/>`;
  let s = `<path d="M${from} Q${ctrl} ${to}" fill="none" stroke="${stem}" stroke-width="${sw}" stroke-linecap="round"/>`;
  for (let i = 0; i < n; i++) {
    const t = 0.1 + i * (0.86 / (n - 1)), [x, y] = B(t), [dx, dy] = D(t), a = Math.atan2(dx, -dy) * 180 / Math.PI, k = size * (1 - i * 0.03);
    s += use(x, y, a - spread[0], k) + use(x, y, a + spread[1], k * 0.9);
  }
  const [dx, dy] = D(1); s += use(to[0], to[1], Math.atan2(dx, -dy) * 180 / Math.PI, size * 0.8);
  return `<g>${s}</g><g transform="translate(${mirror} 0) scale(-1 1)">${s}</g>`;
}

// A cut gem: six crown facets round a table, each its own tone, a girdle line and a highlight.
function gem({ p, cx, cy, rx, ry, f, table, girdle, edge }) {
  const k = 0.36, o = [[cx, cy - ry], [cx + rx, cy - ry * k], [cx + rx, cy + ry * k], [cx, cy + ry], [cx - rx, cy + ry * k], [cx - rx, cy - ry * k]];
  const q = 0.5, n = o.map(([x, y]) => [r2(cx + (x - cx) * q), r2(cy + (y - cy) * q)]);
  const P = (a) => a.map(([x, y]) => `${r2(x)} ${r2(y)}`).join(' L');
  let s = `<path d="M${P(o)} Z" fill="#0a0d14" stroke="#0a0d14" stroke-width="3.4" stroke-linejoin="round"/>`;
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; s += `<path d="M${P([o[i], o[j], n[j], n[i]])} Z" fill="${f[i]}"/>`; }
  s += `<path d="M${P(n)} Z" fill="url(#${p}gt)"/>`;
  s += `<path d="M${P(n)} Z M${o.map((a, i) => `${a[0]} ${r2(a[1])} L${n[i][0]} ${n[i][1]}`).join(' M')}" fill="none" stroke="${edge}" stroke-opacity=".75" stroke-width=".6" stroke-linejoin="round"/>`;
  s += `<path d="M${P(o)} Z" fill="none" stroke="${girdle}" stroke-width="1.7" stroke-linejoin="round"/>`;
  s += `<path d="M${r2(cx - rx * 0.78)} ${r2(cy - ry * 0.3)} L${r2(cx - rx * 0.08)} ${r2(cy - ry * 0.8)} L${r2(cx - rx * 0.18)} ${r2(cy - ry * 0.42)} L${r2(cx - rx * 0.6)} ${r2(cy - ry * 0.16)} Z" fill="#fff" fill-opacity=".82"/>`;
  s += `<path d="M${r2(cx + rx * 0.2)} ${r2(cy + ry * 0.2)} L${r2(cx + rx * 0.42)} ${r2(cy + ry * 0.1)} L${r2(cx + rx * 0.1)} ${r2(cy + ry * 0.42)} Z" fill="#fff" fill-opacity=".3"/>`;
  return { svg: s, defs: rad(`${p}gt`, table, 0.36, 0.3, 0.8) };
}
const SAPPHIRE = { f: ['#5b9bf0', '#2f6fd8', '#1b4aa6', '#12357f', '#2a62c8', '#93c4ff'], table: [[0, '#b4d6ff'], [0.45, '#3f80e6'], [1, '#143c90']], girdle: '#eef3f8', edge: '#b9d8ff' };
const RUBY = { f: ['#f0506a', '#d0203f', '#9c1230', '#6e0a20', '#c41c3c', '#ff9eae'], table: [[0, '#ffc6cf'], [0.45, '#dc2a49'], [1, '#6a0a1c']], girdle: '#fff3c0', edge: '#ffb0bd' };

// A medallion: bevelled ring, beaded inner circle.
const medal = (cx, cy, r, a, b, ol, bead) => `<circle cx="${cx}" cy="${cy}" r="${r + 1.2}" fill="${ol}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${a})"/><circle cx="${cx}" cy="${cy}" r="${r - 3.2}" fill="url(#${b})"/><circle cx="${cx}" cy="${cy}" r="${r - 6.6}" fill="url(#${a})"/><circle cx="${cx}" cy="${cy}" r="${r - 4.9}" fill="none" stroke="${bead}" stroke-width="1.5" stroke-dasharray="0 3.1" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".6"/>`;

const S = 'M100 14 L176 40 L172 118 Q166 178 100 214 Q34 178 28 118 L24 40 Z'; // the plain heater shield of the first three tiers

/* ------------------------------------------------------------------ Hunter */
function hunter() {
  const p = 'hu-';
  const rifle = `<g id="${p}rf" stroke="#0d1014" stroke-width=".6" stroke-linejoin="round">
    <path d="M-.9 -92 L2.1 -92 L2.5 2 L-1.3 2 Z" fill="url(#${p}m)"/>
    <rect x="-1.2" y="-92.4" width="3.6" height="2.6" rx=".5" fill="#0d1014"/>
    <path d="M2 -87.5 L5.8 -85 L5.8 -82.4 L2.2 -81 Z" fill="#39424c"/>
    <rect x="-1.7" y="-88" width="4.6" height="2" rx=".5" fill="#4a535e"/>
    <path d="M-4.6 -60 L.7 -60 L.7 30 L-4.9 30 L-5.3 2 Q-5.4 -30 -4.6 -60 Z" fill="url(#${p}w)"/>
    <path d="M.7 -37 L2.9 -36 L3.1 -11 L.7 -9 Z" fill="url(#${p}w)"/>
    <path d="M-2.6 -56 L-2.9 26 M-.9 -34 L-1 -6" fill="none" stroke="#e0ae78" stroke-opacity=".45" stroke-width=".55"/>
    <rect x="-5" y="-61.4" width="7.7" height="3.8" rx=".8" fill="url(#${p}m)"/>
    <rect x="-5.5" y="-38.8" width="9" height="2.9" rx=".8" fill="url(#${p}m)"/>
    <circle cx="-6.4" cy="-37.3" r="1.5" fill="none" stroke="#39424c" stroke-width="1"/>
    <path d="M2.6 -9.4 L5.6 -8.2 L4.3 -1.6 L2.6 -1.6 Z" fill="#39424c"/>
    <path d="M-.9 -2 L4 -2 Q4.7 -2 4.7 -1 L4.7 31 L-.9 31 Z" fill="url(#${p}m)"/>
    <rect x="2.3" y="4" width="2.6" height="24.5" rx="1.2" fill="#aab4c0" stroke-width=".4"/>
    <path d="M3 6 L3 26" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width=".5"/>
    <path d="M4.2 19.6 L10 23.4 L9 26.2 L4.2 23.4 Z" fill="#56606c"/>
    <circle cx="10.5" cy="25.8" r="3" fill="url(#${p}k)"/>
    <rect x="1.5" y="30.4" width="3.2" height="5.4" rx="1" fill="#39424c"/>
    <circle cx="1.2" cy="1.5" r=".8" fill="#0d1014" stroke="none"/><circle cx="1.2" cy="27" r=".8" fill="#0d1014" stroke="none"/>
    <path d="M-5 3 L-7.8 5 L-7.8 15 L-5 17 Z" fill="url(#${p}m)"/>
    <path d="M-5 17 C-11.2 18 -11.2 30 -5.2 31.2" fill="none" stroke="#39424c" stroke-width="1.6"/>
    <path d="M-5 21.6 q-3 1.6 -2.2 5" fill="none" stroke="#39424c" stroke-width="1.1"/>
    <path d="M-.9 30 L3.9 33 L3.5 43 Q3.9 52 4.7 60 L5.3 82 L-13.6 82 L-7.4 56 Q-5.8 48 -5.2 42 Q-4.7 36 -4.9 30 Z" fill="url(#${p}w)"/>
    <path d="M-2 47 Q-1 62 -3.4 80 M1.6 48 Q2.8 64 2.4 80 M-6 60 L-9.6 80" fill="none" stroke="#e0ae78" stroke-opacity=".5" stroke-width=".55"/>
    <path d="M-3.8 35 l3.4 3.4 M-4.2 37.4 l4.6 4.6 M-4.4 40 l4.4 4.4 M-1.6 34.6 l4 4 M.6 34.4 l-4.6 4.6 M2 35.6 l-6 6 M2.4 38 l-6.2 6.2 M2.6 40.6 l-4.4 4.4" fill="none" stroke="#24140a" stroke-opacity=".5" stroke-width=".35"/>
    <rect x="-14.3" y="81.4" width="20.2" height="3.8" rx="1.2" fill="url(#${p}m)"/>
    <circle cx="-10.4" cy="71" r="1.5" fill="none" stroke="#39424c" stroke-width="1"/>
  </g>`;
  const rivet = (x, y) => `<circle cx="${x}" cy="${y}" r="4.1" fill="#232e3a"/><circle cx="${x}" cy="${y}" r="3.1" fill="url(#${p}k)"/><circle cx="${x - 0.9}" cy="${y - 1}" r=".9" fill="#fff" fill-opacity=".85"/>`;
  const deco = `<rect width="200" height="250" fill="url(#${p}br)"/>
    <path d="M100 22 L168 45 L166 70 Q120 52 34 72 L32 45 Z" fill="#fff" fill-opacity=".14"/>
    <path d="M100 214 Q34 178 28 118 L24 40 L60 150 Z" fill="#fff" fill-opacity=".05"/>
    <path d="M100 30 L162 52 L158 118 Q153 168 100 198 Q47 168 42 118 L38 52 Z" fill="none" stroke="#d3deea" stroke-opacity=".5" stroke-width=".9" transform="translate(0 1.4)"/>
    <path d="M100 30 L162 52 L158 118 Q153 168 100 198 Q47 168 42 118 L38 52 Z" fill="none" stroke="#243140" stroke-width="1.9"/>`;
  return `${head('Hunter subscriber badge')}<defs>
    ${lin(p + 'f', [[0, '#a3b7cc'], [0.5, '#6d8197'], [1, '#384656']], 0, 0, 0.3, 1)}
    ${lin(p + 'ra', STEEL)}${lin(p + 'rb', rev(STEEL))}
    ${lin(p + 'w', [[0, '#3f2715'], [0.4, '#7a4e2b'], [0.8, '#b98350'], [1, '#8d5c33']], -9, 0, 5.5, 0, true)}
    ${lin(p + 'm', [[0, '#14181d'], [0.5, '#353c45'], [0.82, '#8792a0'], [1, '#414952']], -5, 0, 5, 0, true)}
    ${rad(p + 'k', [[0, '#f4f8fb'], [0.45, '#9aa8b7'], [1, '#3c4854']], 0.35, 0.3, 0.75)}
    <pattern id="${p}br" width="200" height="3" patternUnits="userSpaceOnUse"><rect width="200" height="1" fill="#fff" fill-opacity=".05"/><rect y="1.6" width="200" height=".7" fill="#000" fill-opacity=".05"/></pattern>
    ${fx(p, S)}${rifle}</defs>
  <g transform="translate(14 -4) scale(1.14)"><g filter="url(#${p}s)">
    ${shield({ p, d: S, field: p + 'f', rimA: p + 'ra', rimB: p + 'rb', w: 6.5, deco })}
    ${rivet(45, 55)}${rivet(155, 55)}${rivet(100, 195)}
    <g filter="url(#${p}w)"><use href="#${p}rf" transform="translate(100 120) rotate(-36) scale(1.03) translate(0 -14)"/>
    <use href="#${p}rf" transform="translate(100 120) rotate(36) scale(-1.03 1.03) translate(0 -14)"/></g>
  </g></g></svg>`;
}

/* ------------------------------------------------------------------ Heroic */
function heroic() {
  const p = 'he-';
  // a generic modern carbine, drawn lying flat: muzzle at the left, stock at the right, top side up
  const carbine = `<g id="${p}cb" stroke="#07090c" stroke-width=".55" stroke-linejoin="round">
    <rect x="-1" y="-1.5" width="42" height="3" fill="url(#${p}m)"/>
    <rect x="-12.5" y="-2.5" width="12" height="5" rx="1.1" fill="url(#${p}m)"/>
    <path d="M-10 -1 h6 M-10 1 h6" fill="none" stroke="#07090c" stroke-width=".8"/>
    <rect x="18" y="-2" width="23" height="4" fill="url(#${p}m)"/>
    <path d="M29.5 -2 L32 -11 L37.5 -11 L39.6 -2 Z" fill="url(#${p}m)"/>
    <path d="M33 -11 L33.4 -15 L36 -15 L36.4 -11 Z" fill="#1a1d22"/><path d="M32.8 -6.5 L36.8 -6.5 L35.6 -9.4 L33.8 -9.4 Z" fill="#07090c" stroke="none"/>
    <path d="M30.5 2 L38 2 L37 5.4 L31.5 5.4 Z" fill="#1a1d22"/>
    <path d="M39 -6.4 L83 -8 L83 8.6 L39 6.6 Z" fill="url(#${p}m)"/>
    <path d="M43 -6.6 v13.4 M47 -6.8 v13.8 M51 -6.9 v14 M55 -7 v14.4 M59 -7.2 v14.6 M63 -7.3 v15 M67 -7.5 v15.2 M71 -7.6 v15.6 M75 -7.8 v15.8 M79 -7.9 v16.2" fill="none" stroke="#07090c" stroke-opacity=".8" stroke-width=".7"/>
    <path d="M40 -5.4 L82 -6.9" fill="none" stroke="#9aa3ae" stroke-opacity=".8" stroke-width=".7"/>
    <path d="M44.5 -2.6 h3 M52.5 -2.8 h3 M60.5 -3 h3 M68.5 -3.2 h3 M76.5 -3.4 h3 M44.5 3 h3 M52.5 3.2 h3 M60.5 3.4 h3 M68.5 3.6 h3 M76.5 3.8 h3" fill="none" stroke="#07090c" stroke-width="1.7" stroke-linecap="round"/>
    <path d="M82 -9 L86 -9.6 L86 10 L82 9.6 Z" fill="#3b4048"/>
    <path d="M85.5 -7.4 L119 -7.4 L120 4.4 L85.5 4.4 Z" fill="url(#${p}m)"/>
    <rect x="85.5" y="-10" width="33" height="2.8" fill="#1a1d22"/>
    <path d="M87 -10 v2.6 M90 -10 v2.6 M93 -10 v2.6 M96 -10 v2.6 M99 -10 v2.6 M102 -10 v2.6 M105 -10 v2.6" fill="none" stroke="#5f6772" stroke-width=".6"/>
    <path d="M106 -10 L108 -16.6 L114.4 -16.6 L116 -10 Z" fill="url(#${p}m)"/><circle cx="111.2" cy="-13.4" r="1.3" fill="#07090c" stroke="#7b8490" stroke-width=".4"/>
    <rect x="93.5" y="-4.6" width="12.5" height="4.4" rx=".8" fill="#14161a"/><path d="M94.2 -3.9 h11" fill="none" stroke="#7b8490" stroke-width=".5"/>
    <path d="M106.6 -4.6 L110 -1 L106.6 -.2 Z" fill="#30353c"/><circle cx="113.6" cy="-1.6" r="1.9" fill="#4a5059"/>
    <circle cx="89" cy="1" r="1" fill="#07090c" stroke="none"/><circle cx="117" cy="2" r="1" fill="#07090c" stroke="none"/>
    <path d="M85.5 4.4 L120 4.4 L120.4 10.4 L112 12.8 L90.5 12.8 L85.5 9.4 Z" fill="url(#${p}m2)"/>
    <path d="M90.4 10.6 L101.8 10.6 L103.8 30.4 Q99.6 40 89.4 42.6 L84.8 37.8 Q91.2 29 90.4 10.6 Z" fill="url(#${p}mg)"/>
    <path d="M91.8 15 L101.4 15 M92 20.6 L102 20.6 M91.6 26.4 L102.6 26.4 M89.6 32.6 L102.4 32.4" fill="none" stroke="#141619" stroke-opacity=".8" stroke-width=".7"/>
    <path d="M91.6 12 Q92.6 30 87 38" fill="none" stroke="#aeb6c0" stroke-opacity=".7" stroke-width=".6"/>
    <path d="M103.4 12.8 L114 12.8 Q114 19.2 109.6 19.2 L104 19.2" fill="none" stroke="#1a1d22" stroke-width="1.7"/>
    <path d="M108.2 12.8 q-1.6 2.6 -.4 4.6" fill="none" stroke="#1a1d22" stroke-width="1.1"/>
    <path d="M111.4 10.8 L120.2 10.8 L127.4 29.6 L118 32.2 Z" fill="url(#${p}m2)"/>
    <path d="M114 15.6 l7 -1.8 M115.4 19.8 l7.2 -1.9 M116.8 24 l7.4 -2 M118.2 28.2 l7.4 -2" fill="none" stroke="#07090c" stroke-opacity=".8" stroke-width=".7"/>
    <rect x="119.6" y="-4.4" width="24" height="6.4" fill="url(#${p}m)"/>
    <path d="M136 -7.6 L170.6 -7.6 L171.6 20 L160 20 L150 10.4 L136 6.4 Z" fill="url(#${p}m2)"/>
    <path d="M152 -1.4 L163 -1.4 L163 12.6 L158.4 12.6 L152 6 Z" fill="#07090c" stroke="#59616c" stroke-width=".5"/>
    <path d="M137 -5.8 L165 -5.8" fill="none" stroke="#8d96a2" stroke-opacity=".7" stroke-width=".6"/>
    <rect x="166.4" y="-8" width="5.6" height="28.4" rx="1.3" fill="#0c0e11"/><path d="M168 -5 v22 M170.2 -5 v22" fill="none" stroke="#3b4048" stroke-width=".5"/>
    <path d="M118 -7.4 L122 -7.4 L122 -4.8 L118 -4.8 Z" fill="#30353c"/>
  </g>`;
  const deco = `<path d="M100 22 L168 45 L166 72 Q120 52 34 74 L32 45 Z" fill="#fff" fill-opacity=".5"/>
    <path d="M100 28 L163 50 L159 118 Q154 170 100 200 Q46 170 41 118 L37 50 Z" fill="none" stroke="#6fa5cf" stroke-opacity=".55" stroke-width="1" transform="translate(0 1.6)"/>
    <path d="M100 28 L163 50 L159 118 Q154 170 100 200 Q46 170 41 118 L37 50 Z" fill="none" stroke="#fff" stroke-width="2.6"/>
    <path d="M100 34 L156 54 L153 118 Q148 164 100 192 Q52 164 47 118 L44 54 Z" fill="none" stroke="#c9981f" stroke-width="1.1"/>
    <path d="M100 34 L156 54 L153 118 Q148 164 100 192 Q52 164 47 118 L44 54 Z" fill="none" stroke="#fff3bf" stroke-opacity=".8" stroke-width=".5" transform="translate(-.5 -.6)"/>`;
  return `${head('Heroic subscriber badge')}<defs>
    ${lin(p + 'f', [[0, '#ffffff'], [0.42, '#dcedfa'], [1, '#8cbfe6']], 0, 0, 0.3, 1)}
    ${lin(p + 'ra', GOLD)}${lin(p + 'rb', rev(GOLD))}
    ${lin(p + 'm', [[0, '#5d6570'], [0.3, '#2b3037'], [1, '#101216']], 0, 0, 0, 1)}
    ${lin(p + 'm2', [[0, '#454c55'], [0.4, '#23272d'], [1, '#0d0f12']], 0, 0, 0.2, 1)}
    ${lin(p + 'mg', [[0, '#7b838e'], [0.5, '#4a5059'], [1, '#2a2e34']], 0, 0, 1, 0.3)}
    ${lin(p + 'g', GOLD, 0, 0, 0.6, 1)}
    ${lin(p + 'gr', [[0, '#3a2413'], [0.5, '#6b4526'], [1, '#2a180c']], 0, 0, 1, 0)}
    ${rad(p + 'pm', [[0, '#fff6c9'], [0.5, '#e0ae35'], [1, '#7d5510']], 0.36, 0.3, 0.75)}
    ${fx(p, S)}${carbine}</defs>
  <g transform="translate(14 -4) scale(1.14)"><g filter="url(#${p}s)">
    ${shield({ p, d: S, field: p + 'f', rimA: p + 'ra', rimB: p + 'rb', w: 7, outline: '#3a2a08', deco, inner: 0.32 })}
    <g filter="url(#${p}w)"><use href="#${p}cb" transform="rotate(-36 100 102) translate(100 102) rotate(90) scale(.95) translate(-64 0)"/>
    <use href="#${p}cb" transform="rotate(36 100 102) translate(100 102) scale(-1 1) rotate(90) scale(.95) translate(-64 0)"/></g>
    <g filter="url(#${p}w)">
      <path d="M95.2 55 L100 55 L100 196 L95.2 171 Z" fill="#f4f7fa"/><path d="M100 55 L104.8 55 L104.8 171 L100 196 Z" fill="#9faab7"/>
      <path d="M95.2 55 L104.8 55 L104.8 171 L100 196 L95.2 171 Z" fill="none" stroke="#434d5a" stroke-width=".9" stroke-linejoin="round"/>
      <rect x="98.8" y="60" width="2.4" height="96" rx="1.2" fill="#6f7a88"/><path d="M100.9 61 L100.9 155" stroke="#fff" stroke-opacity=".8" stroke-width=".5"/>
      <path d="M96.2 58 L96.2 168" stroke="#fff" stroke-opacity=".9" stroke-width=".5"/>
      <path d="M76 48.6 Q100 42.4 124 48.6 L126 56.6 Q100 51 74 56.6 Z" fill="url(#${p}g)" stroke="#5e420c" stroke-width=".9" stroke-linejoin="round"/>
      <path d="M77.4 50 Q100 44.2 122.6 50" fill="none" stroke="#fff6c9" stroke-opacity=".9" stroke-width=".7"/>
      ${ball(74.6, 52.8, 3.2, p + 'pm', '#5e420c')}${ball(125.4, 52.8, 3.2, p + 'pm', '#5e420c')}
      <path d="M94 49.4 L106 49.4 L104.6 59.4 L95.4 59.4 Z" fill="url(#${p}g)" stroke="#5e420c" stroke-width=".8"/>
      <rect x="96.5" y="30" width="7" height="19.6" rx="1.3" fill="url(#${p}gr)" stroke="#1c0f06" stroke-width=".7"/>
      <path d="M96.6 33 L103.4 35 M96.6 37 L103.4 39 M96.6 41 L103.4 43 M96.6 45 L103.4 47" stroke="#e6b83e" stroke-width="1"/>
      ${ball(100, 25.4, 5.6, p + 'pm', '#5e420c')}<circle cx="100" cy="25.4" r="2" fill="none" stroke="#7d5510" stroke-width=".7"/>
    </g>
  </g></g></svg>`;
}

/* ------------------------------------------------------------------ Warlord */
function warlord() {
  const p = 'wa-';
  const spear = `<g id="${p}sp" stroke-linejoin="round">
    <rect x="97.2" y="60" width="5.6" height="158" fill="url(#${p}sh)" stroke="#0d0806" stroke-width=".6"/>
    <path d="M98.6 88 L98.6 214" stroke="#a37450" stroke-opacity=".5" stroke-width=".6"/>
    <path d="M96.8 66 h6.4 v4.4 h-6.4z M96.8 73.6 h6.4 v4.4 h-6.4z M96.8 81.2 h6.4 v4.4 h-6.4z" fill="url(#${p}rd)" stroke="#2c0606" stroke-width=".5"/>
    <path d="M92 58 L78 50 L82 60 L94 64 Z" fill="url(#${p}x)" stroke="#a11d1d" stroke-width="1"/>
    <path d="M108 58 L122 50 L118 60 L106 64 Z" fill="url(#${p}x2)" stroke="#a11d1d" stroke-width="1"/>
    <path d="M100 0 L100 64 L90 54 L95 42 L87 40 L95 28 L89 26 L97 16 L94 14 Z" fill="url(#${p}x)"/>
    <path d="M100 0 L106 14 L103 16 L111 26 L105 28 L113 40 L105 42 L110 54 L100 64 Z" fill="url(#${p}x2)"/>
    <path d="M100 0 L106 14 L103 16 L111 26 L105 28 L113 40 L105 42 L110 54 L100 64 L90 54 L95 42 L87 40 L95 28 L89 26 L97 16 L94 14 Z" fill="none" stroke="#b02020" stroke-width="1.3"/>
    <path d="M100 5 L100 60" stroke="#e3e8ee" stroke-opacity=".85" stroke-width=".8"/>
    <path d="M96.4 17 L91.4 26.4 M96 29.6 L89.4 39.6 M96 43.4 L92 53.4" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".6"/>
    <rect x="96.2" y="59.4" width="7.6" height="4.6" rx="1" fill="url(#${p}x)" stroke="#0d0806" stroke-width=".6"/>
    <path d="M97 214 L103 214 L104.4 225 L100 235 L95.6 225 Z" fill="url(#${p}x)" stroke="#0d0806" stroke-width=".6"/>
  </g>`;
  const deco = `<path d="M100 22 L168 45 L166 70 Q120 52 34 72 L32 45 Z" fill="#fff" fill-opacity=".09"/>
    <path d="M100 28 L163 50 L159 118 Q154 170 100 200 Q46 170 41 118 L37 50 Z" fill="none" stroke="#0d0a12" stroke-opacity=".8" stroke-width="1" transform="translate(0 1.6)"/>
    <path d="M100 28 L163 50 L159 118 Q154 170 100 200 Q46 170 41 118 L37 50 Z" fill="none" stroke="#8d6db5" stroke-width="2"/>
    <path d="M56 150 L100 176 L144 150 M66 166 L100 188 L134 166" fill="none" stroke="#0d0a12" stroke-opacity=".7" stroke-width="3" transform="translate(0 1.5)"/>
    <path d="M56 150 L100 176 L144 150 M66 166 L100 188 L134 166" fill="none" stroke="#8d6db5" stroke-width="3"/>
    <path d="M56 149.2 L100 175.2 L144 149.2 M66 165.2 L100 187.2 L134 165.2" fill="none" stroke="#c9b0e6" stroke-opacity=".7" stroke-width=".7"/>
    <path d="M40 60 L52 60 M148 60 L160 60" stroke="#a88bca" stroke-width="3"/>`;
  return `${head('Warlord subscriber badge')}<defs>
    ${lin(p + 'f', [[0, '#62408c'], [0.55, '#3a2552'], [1, '#1b1722']], 0, 0, 0.3, 1)}
    ${lin(p + 'ra', GUN)}${lin(p + 'rb', rev(GUN))}
    ${lin(p + 'g', GOLD, 0, 0, 0.6, 1)}
    ${lin(p + 'x', [[0, '#aab1bb'], [0.5, '#6a717c'], [1, '#3b4049']], 0, 0, 1, 1)}
    ${lin(p + 'x2', [[0, '#5a606a'], [0.5, '#33373f'], [1, '#17191d']], 0, 0, 1, 1)}
    ${lin(p + 'sh', [[0, '#1c110a'], [0.45, '#5f3d24'], [1, '#160d07']], 0, 0, 1, 0)}
    ${lin(p + 'rd', [[0, '#5e0f0f'], [0.45, '#c22b2b'], [1, '#4d0c0c']], 0, 0, 1, 0)}
    ${lin(p + 'cr', [[0, '#9a78c4'], [1, '#553579']], 0, 0, 0, 1)}
    ${rad(p + 'pm', [[0, '#fff6c9'], [0.5, '#e0ae35'], [1, '#7d5510']], 0.36, 0.3, 0.75)}
    ${lin(p + 'gr', [[0, '#0e0909'], [0.5, '#3a2626'], [1, '#0e0909']], 0, 0, 1, 0)}
    ${fx(p, S)}${spear}</defs>
  <g transform="translate(24 5) scale(1.04)"><g filter="url(#${p}s)">
    ${shield({ p, d: S, field: p + 'f', rimA: p + 'ra', rimB: p + 'rb', w: 6.5, outline: '#07060a', deco, inner: 0.6, ridge: '#e6e0f0' })}
    <path d="M66 34 L100 20 L134 34 L100 46 Z" fill="#150f1e"/>
    <path d="M66 34 L100 20 L100 46 Z" fill="#8463ac"/><path d="M100 20 L134 34 L100 46 Z" fill="#553978"/>
    <path d="M66 34 L100 20 L134 34" fill="none" stroke="#c9b0e6" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M66 34 L100 46 L134 34" fill="none" stroke="#1d1429" stroke-width="1.2" stroke-linejoin="round"/>
    <g filter="url(#${p}w)"><use href="#${p}sp" transform="rotate(-32 100 125)"/><use href="#${p}sp" transform="rotate(32 100 125)"/></g>
    <g filter="url(#${p}w)">
      <path d="M92 52 L100 52 L100 202 L92 174 L92 86 L94 82 L92 78 L94 74 L92 70 Z" fill="#edf1f5"/>
      <path d="M100 52 L108 52 L108 70 L106 74 L108 78 L106 82 L108 86 L108 174 L100 202 Z" fill="#8892a0"/>
      <path d="M92 52 L108 52 L108 70 L106 74 L108 78 L106 82 L108 86 L108 174 L100 202 L92 174 L92 86 L94 82 L92 78 L94 74 L92 70 Z" fill="none" stroke="url(#${p}g)" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M92 52 L108 52 L108 70 L106 74 L108 78 L106 82 L108 86 L108 174 L100 202 L92 174 L92 86 L94 82 L92 78 L94 74 L92 70 Z" fill="none" stroke="#4a330a" stroke-width=".5" stroke-linejoin="round" transform="translate(100 127) scale(1.2 1.022) translate(-100 -127)"/>
      <rect x="98.5" y="58" width="3" height="126" rx="1.5" fill="#4d0e0e"/><path d="M100 59 L100 183" stroke="#c22b2b" stroke-width="1.4" stroke-linecap="round"/><path d="M100.9 60 L100.9 182" stroke="#ff8f8f" stroke-opacity=".7" stroke-width=".4"/>
      <path d="M94.2 92 L94.2 170" stroke="#fff" stroke-opacity=".9" stroke-width=".6"/>
      <path d="M62 50 L56 42 M138 50 L144 42" stroke="#5e420c" stroke-width="4.4" stroke-linecap="round"/>
      <path d="M62 50 L56 42 M138 50 L144 42" stroke="url(#${p}g)" stroke-width="3" stroke-linecap="round"/>
      <path d="M66 40 Q72 50 84 46 L116 46 Q128 50 134 40 L138 50 Q128 58 116 54 L84 54 Q72 58 62 50 Z" fill="url(#${p}g)" stroke="#5e420c" stroke-width="1" stroke-linejoin="round"/>
      <path d="M67.4 43.4 Q73 51.4 84 47.4 L116 47.4 Q127 51.4 132.6 43.4" fill="none" stroke="#fff6c9" stroke-opacity=".9" stroke-width=".7"/>
      <path d="M93 45.4 L107 45.4 L105.4 56.4 L94.6 56.4 Z" fill="url(#${p}g)" stroke="#5e420c" stroke-width=".8"/>
      <rect x="96" y="20" width="8" height="26" rx="1.2" fill="url(#${p}gr)" stroke="#050303" stroke-width=".7"/>
      <path d="M96 24 L104 27 M96 30 L104 33 M96 36 L104 39 M96 42 L104 45" stroke="#e6b83e" stroke-width="1.1"/>
      <path d="M100 5 L107 13 L100 21 L93 13 Z" fill="url(#${p}g)" stroke="#5e420c" stroke-width="1" stroke-linejoin="round"/>
      <path d="M100 5 L100 21 L93 13 Z" fill="#fff" fill-opacity=".3"/>
    </g>
  </g></g></svg>`;
}

/* ------------------------------------------------------------------ Legend */
const LS = 'M100 22 C112 32 128 32 140 24 C150 36 164 38 176 34 L172 114 Q166 176 100 216 Q34 176 28 114 L24 34 C36 38 50 36 60 24 C72 32 88 32 100 22 Z';
const glintCss = (p, dur, to) => `<style>.${p}gl{animation:${p}gl ${dur}s cubic-bezier(.4,0,.3,1) infinite}@keyframes ${p}gl{0%,68%{transform:translateX(0)}100%{transform:translateX(${to}px)}}`;
const glint = (p, col) => `<g clip-path="url(#${p}c)"><g transform="skewX(-20)"><rect class="${p}gl" x="-90" y="0" width="64" height="256" fill="url(#${p}gg)"/></g></g>`;
const glintGrad = (p, col) => lin(p + 'gg', [[0, col, 0], [0.3, col, 0.15], [0.5, '#ffffff', 0.9], [0.62, col, 0.2], [0.72, col, 0], [0.82, '#ffffff', 0.5], [0.9, col, 0], [1, col, 0]], 0, 0, 1, 0);

function legend() {
  const p = 'le-';
  const spear = `<g id="${p}sp" stroke-linejoin="round">
    <line x1="100" y1="50" x2="100" y2="228" stroke="#0a0f1c" stroke-width="8.4" stroke-linecap="round"/>
    <line x1="100" y1="50" x2="100" y2="228" stroke="#1f2a44" stroke-width="7" stroke-linecap="round"/>
    <line x1="98.6" y1="54" x2="98.6" y2="226" stroke="#6577a6" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M97 110 l6 5 M97 120 l6 5 M97 130 l6 5 M97 140 l6 5 M97 150 l6 5" stroke="#3d4d78" stroke-width="1"/>
    <rect x="95.6" y="92" width="8.8" height="9.4" rx="1.6" fill="url(#${p}t)" stroke="#333e52" stroke-width=".9"/><path d="M95.8 96.7 h8.4" stroke="#333e52" stroke-width=".6"/>
    <rect x="95.6" y="160" width="8.8" height="9.4" rx="1.6" fill="url(#${p}t)" stroke="#333e52" stroke-width=".9"/><path d="M95.8 164.7 h8.4" stroke="#333e52" stroke-width=".6"/>
    <path d="M100 224 L105.4 235 L100 245 L94.6 235 Z" fill="url(#${p}t)" stroke="#333e52" stroke-width=".9"/>
    <path d="M96 57 q5 10 -1 20 M104 57 q-5 10 1 20" stroke="#0e2c66" stroke-width="3.2" fill="none" stroke-linecap="round"/>
    <path d="M96 57 q5 10 -1 20 M104 57 q-5 10 1 20" stroke="#3f80e6" stroke-width="2" fill="none" stroke-linecap="round"/>
    <path d="M100 -4 C92 8 88 20 90 32 L82 36 L95 41 L100 56 Z" fill="#f6f8fb"/>
    <path d="M100 -4 C108 8 112 20 110 32 L118 36 L105 41 L100 56 Z" fill="#9aa5b3"/>
    <path d="M100 -4 C108 8 112 20 110 32 L118 36 L105 41 L100 56 L95 41 L82 36 L90 32 C88 20 92 8 100 -4 Z" fill="none" stroke="#283248" stroke-width="1.6"/>
    <path d="M100 4 L100 50" stroke="#fff" stroke-width=".9"/><path d="M100 16 L103.4 23 L100 30 L96.6 23 Z" fill="#283248"/>
    <path d="M93.6 30 C92.6 22 94.6 13 98 6" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width=".7"/>
    <circle cx="100" cy="56" r="4.3" fill="#0e2c66"/><circle cx="100" cy="56" r="3.3" fill="url(#${p}gt)"/><circle cx="99" cy="55" r="1" fill="#fff" fill-opacity=".9"/>
  </g>`;
  const g = gem({ p, cx: 100, cy: 120, rx: 17, ry: 22, ...SAPPHIRE });
  const deco = `<path d="M100 44 L100 196 M44 112 L156 112" stroke="#c5ced9" stroke-width="5.4"/><path d="M100 44 L100 196 M44 112 L156 112" stroke="#e9edf2" stroke-width="3.6"/>
    <path d="M24 34 C36 38 50 36 60 24 C72 32 88 32 100 22 C112 32 128 32 140 24 C150 36 164 38 176 34 L174 62 Q110 48 26 64 Z" fill="#fff" fill-opacity=".7"/>
    <path d="M100 36 C110 44 124 44 134 38 C142 48 154 50 162 48 L159 114 Q154 166 100 200 Q46 166 41 114 L38 48 C46 50 58 48 66 38 C76 44 90 44 100 36 Z" fill="none" stroke="#fff" stroke-width="1" transform="translate(0 1.5)"/>
    <path d="M100 36 C110 44 124 44 134 38 C142 48 154 50 162 48 L159 114 Q154 166 100 200 Q46 166 41 114 L38 48 C46 50 58 48 66 38 C76 44 90 44 100 36 Z" fill="none" stroke="#8d98a6" stroke-width="2"/>
    <path d="M100 42 C109 49 122 49 131.4 44 C139 53 150 55 156.4 54 L153.6 114 Q149 162 100 193 Q51 162 46.4 114 L43.6 54 C50 55 61 53 68.6 44 C78 49 91 49 100 42 Z" fill="none" stroke="#b7c0cc" stroke-width=".7"/>`;
  const css = `${glintCss(p, 5, 420)}@media (prefers-reduced-motion:reduce){.${p}gl{animation:none}}</style>`;
  return `${head('Legend subscriber badge', css)}<defs>
    ${lin(p + 'f', [[0, '#ffffff'], [0.6, '#f0f3f7'], [1, '#c6cfda']], 0, 0, 0.3, 1)}
    ${lin(p + 't', SILVER)}${lin(p + 'tr', rev(SILVER))}
    ${rad(p + 'bl', [[0, '#ffffff'], [0.5, '#b4bdc9'], [1, '#56606e']], 0.36, 0.3, 0.75)}
    ${glintGrad(p, '#dff0ff')}${g.defs}
    ${leafDef(p + 'lf', p + 't', '#4f5967', '#59636f')}
    ${fx(p, LS)}${spear}</defs>
  <g transform="translate(29.5 4) scale(.985)"><g filter="url(#${p}s)">
    ${wreath({ leaf: p + 'lf', stem: '#7f8a98', from: [98, 236], ctrl: [36, 224], to: [13, 140] })}
    <path d="M94 232 Q100 240 106 232 L104 238 Q100 243 96 238 Z" fill="url(#${p}t)" stroke="#4f5967" stroke-width=".8"/>
    ${shield({ p, d: LS, field: p + 'f', rimA: p + 't', rimB: p + 'tr', w: 7, outline: '#1b222d', deco, inner: 0.3 })}
    ${ball(60, 24, 4.2, p + 'bl', '#2b3440')}${ball(140, 24, 4.2, p + 'bl', '#2b3440')}${ball(100, 20, 5.4, p + 'bl', '#2b3440')}
    <g filter="url(#${p}w)"><use href="#${p}sp" transform="rotate(-32 100 125)"/><use href="#${p}sp" transform="rotate(32 100 125)"/></g>
    <g filter="url(#${p}w)">${medal(100, 120, 27.5, p + 't', p + 'tr', '#2b3440', '#f7f9fb')}${g.svg}</g>
  </g>${glint(p)}</g></svg>`;
}

/* ------------------------------------------------------------------ Champion */
const CS = 'M100 4 L114 22 C130 18 148 20 164 10 L182 32 C176 50 178 70 188 84 C176 96 172 108 170 122 Q162 182 100 222 Q38 182 30 122 C28 108 24 96 12 84 C22 70 24 50 18 32 L36 10 C52 20 70 18 86 22 Z';
function champion() {
  const p = 'ch-';
  const halberd = `<g id="${p}hb" stroke-linejoin="round">
    <rect x="97.4" y="40" width="5.2" height="178" fill="url(#${p}sh)" stroke="#170e07" stroke-width=".7"/>
    <path d="M98.8 60 L98.8 214" stroke="#b98a5e" stroke-opacity=".55" stroke-width=".6"/>
    <path d="M97 92 h6 v3.4 h-6z M97 100 h6 v3.4 h-6z M97 150 h6 v3.4 h-6z M97 158 h6 v3.4 h-6z" fill="url(#${p}g)" stroke="#5e420c" stroke-width=".5"/>
    <path d="M98.6 50 L98.6 84 L101.4 84 L101.4 50 Z" fill="url(#${p}pl)" stroke="#4d5764" stroke-width=".5"/><circle cx="100" cy="58" r=".9" fill="#3c4551"/><circle cx="100" cy="68" r=".9" fill="#3c4551"/><circle cx="100" cy="78" r=".9" fill="#3c4551"/>
    <path d="M100 -1 L104.8 20 L100 31 L95.2 20 Z" fill="#12161c"/>
    <path d="M100 0 L100 30 L95.5 20 Z" fill="#f6f8fb"/><path d="M100 0 L104.5 20 L100 30 Z" fill="#96a1af"/>
    <path d="M103 26 C120 22 132 30 132 50 C124 44 114 44 103 48 Z" fill="url(#${p}pl)" stroke="#12161c" stroke-width="1.3"/>
    <path d="M119 26.6 C128 30 132 38 132 50 C129.4 47.8 126.6 46.4 123.6 45.6 C124.6 37.6 122.6 31 119 26.6 Z" fill="#fff" fill-opacity=".75"/>
    <path d="M106 30.6 C114 30 120.6 33.6 122.6 41.4 M106 43.4 C110 42 114 41.6 118 42" stroke="#c9981f" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <circle cx="111.6" cy="36.6" r="2.2" fill="#12161c"/><circle cx="111.6" cy="36.6" r="1.2" fill="#eef1f5"/>
    <path d="M97 28 L82 22 L88 32 L80 38 L97 44 Z" fill="url(#${p}pl)" stroke="#12161c" stroke-width="1.3"/>
    <path d="M96 30 L85.4 25.6 M96 42 L84.6 37.6" stroke="#fff" stroke-opacity=".8" stroke-width=".7"/>
    <rect x="95.4" y="24" width="9.2" height="26" rx="1.4" fill="url(#${p}g)" stroke="#5e420c" stroke-width=".8"/>
    <path d="M95.8 30 h8.4 M95.8 44 h8.4" stroke="#5e420c" stroke-width=".7"/><path d="M97 25.6 L97 48.4" stroke="#fff6c9" stroke-opacity=".9" stroke-width=".7"/>
    <path d="M97.2 216 L102.8 216 L104.4 228 L100 237 L95.6 228 Z" fill="url(#${p}g)" stroke="#5e420c" stroke-width=".8"/>
  </g>`;
  const g = gem({ p, cx: 100, cy: 120, rx: 18, ry: 23, ...RUBY });
  let rays = ''; for (let i = 0; i < 24; i++) { const a = i * 15 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), l = i % 2 ? 62 : 80; rays += `M${r2(100 + c * 30)} ${r2(120 + s * 30)} L${r2(100 + c * l)} ${r2(120 + s * l)} `; }
  const deco = `<path d="${rays}" stroke="#d9b24a" stroke-opacity=".34" stroke-width="1.6" stroke-linecap="round"/>
    <path d="M18 32 L36 10 C52 20 70 18 86 22 L100 4 L114 22 C130 18 148 20 164 10 L182 32 C179 40 178 48 178.6 56 Q104 40 21.4 56 C22 48 21 40 18 32 Z" fill="#fff" fill-opacity=".75"/>
    <path d="M100 24 L111 38 C125 35 140 36 152 30 L162 44 C158 58 159 72 165 84 C157 94 154 104 152 118 Q146 170 100 202 Q54 170 48 118 C46 104 43 94 35 84 C41 72 42 58 38 44 L48 30 C60 36 75 35 89 38 Z" fill="none" stroke="#fff" stroke-width="1" transform="translate(0 1.5)"/>
    <path d="M100 24 L111 38 C125 35 140 36 152 30 L162 44 C158 58 159 72 165 84 C157 94 154 104 152 118 Q146 170 100 202 Q54 170 48 118 C46 104 43 94 35 84 C41 72 42 58 38 44 L48 30 C60 36 75 35 89 38 Z" fill="none" stroke="#a7b0bd" stroke-width="2"/>
    <path d="M100 36 L108 46 C120 44 132 45 142 40 L148 50 C145 62 146 74 150 84 C144 94 142 104 141 116 Q136 158 100 186 Q64 158 59 116 C58 104 56 94 50 84 C54 74 55 62 52 50 L58 40 C68 45 80 44 92 46 Z" fill="none" stroke="#c9981f" stroke-width="1.6"/>
    <path d="M100 36 L108 46 C120 44 132 45 142 40 L148 50 C145 62 146 74 150 84 C144 94 142 104 141 116 Q136 158 100 186 Q64 158 59 116 C58 104 56 94 50 84 C54 74 55 62 52 50 L58 40 C68 45 80 44 92 46 Z" fill="none" stroke="#fff3bf" stroke-opacity=".9" stroke-width=".5" transform="translate(-.5 -.6)"/>`;
  const fin = [[100, 4, 6.2, 0], [36, 10, 4.3, 0.7], [164, 10, 4.3, 1.4], [12, 84, 4.3, 2.1], [188, 84, 4.3, 2.8]];
  const spark = fin.map(([x, y, r, d]) => `<path class="${p}sk" style="animation-delay:${d}s" d="M${x} ${y - 13} L${x + 2.2} ${y - 2.2} L${x + 13} ${y} L${x + 2.2} ${y + 2.2} L${x} ${y + 13} L${x - 2.2} ${y + 2.2} L${x - 13} ${y} L${x - 2.2} ${y - 2.2} Z" fill="#fffbe6" stroke="#f6d15a" stroke-width=".6"/>`).join('');
  const css = `${glintCss(p, 4.2, 440)}.${p}sk{opacity:0;transform-box:fill-box;transform-origin:center;animation:${p}sk 3.5s ease-in-out infinite}@keyframes ${p}sk{0%,62%,100%{opacity:0;transform:scale(.2) rotate(0deg)}80%{opacity:1;transform:scale(1) rotate(45deg)}}.${p}pu{animation:${p}pu 2.4s ease-in-out infinite}@keyframes ${p}pu{0%,100%{opacity:.08}50%{opacity:.85}}@media (prefers-reduced-motion:reduce){.${p}gl,.${p}sk,.${p}pu{animation:none}.${p}pu{opacity:.3}}</style>`;
  return `${head('Champion subscriber badge', css)}<defs>
    ${lin(p + 'f', [[0, '#ffffff'], [0.6, '#f2f4f7'], [1, '#c9d1db']], 0, 0, 0.3, 1)}
    ${lin(p + 'g', GOLD)}${lin(p + 'gr', rev(GOLD))}
    ${lin(p + 'pl', [[0, '#ffffff'], [0.5, '#c3cbd5'], [1, '#77818e']], 0, 0, 1, 0.4)}
    ${lin(p + 'sh', [[0, '#2a1a0e'], [0.45, '#76502e'], [1, '#24160b']], 0, 0, 1, 0)}
    ${rad(p + 'bl', [[0, '#fffbe0'], [0.5, '#e7b93f'], [1, '#7d5510']], 0.36, 0.3, 0.75)}
    ${rad(p + 'gw', [[0, '#ffffff', 0.95], [0.35, '#ff8fa3', 0.7], [1, '#ff2d55', 0]])}
    ${glintGrad(p, '#fff3c4')}${g.defs}
    ${leafDef(p + 'lf', p + 'g', '#6b4a0c', '#7d5510')}
    ${fx(p, CS)}${halberd}</defs>
  <g transform="translate(29 8) scale(.99)"><g filter="url(#${p}s)">
    ${wreath({ leaf: p + 'lf', stem: '#a87616', from: [98, 238], ctrl: [34, 226], to: [10, 142], size: 1.04 })}
    <path d="M93 234 Q100 243 107 234 L105 241 Q100 246 95 241 Z" fill="url(#${p}g)" stroke="#6b4a0c" stroke-width=".8"/>
    ${shield({ p, d: CS, field: p + 'f', rimA: p + 'g', rimB: p + 'gr', w: 7, outline: '#3a2a08', deco, inner: 0.3, ridge: '#fffbe0' })}
    ${fin.map(([x, y, r]) => ball(x, y, r, p + 'bl', '#4a330a')).join('')}
    <g filter="url(#${p}w)"><use href="#${p}hb" transform="rotate(-30 100 125)"/><use href="#${p}hb" transform="rotate(30 100 125) translate(200 0) scale(-1 1)"/></g>
    <g filter="url(#${p}w)">${medal(100, 120, 29.5, p + 'g', p + 'gr', '#4a330a', '#fff6c9')}${g.svg}</g>
  </g><circle class="${p}pu" cx="100" cy="120" r="30" fill="url(#${p}gw)" opacity=".08"/>${glint(p)}${spark}</g></svg>`;
}

/* ------------------------------------------------------------------ small variants (20 to 28 px) */
// Drawn on a 64 grid with only the shapes that survive at kill-feed size: shield, rim colour, bold weapons, gem.
const head64 = (label, anim = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${label}"><title>${label}</title>${anim}`;
const S64 = 'M32 3.5 L58 12 L57 35 Q55 51 32 61 Q9 51 7 35 L6 12 Z';
const smallShield = (d, field, rim, ol, w = 4.4) => `<path d="${d}" fill="none" stroke="${ol}" stroke-width="${w + 2.4}" stroke-linejoin="round"/><path d="${d}" fill="url(#${field})" stroke="url(#${rim})" stroke-width="${w}" stroke-linejoin="round"/>`;
const smallGem = (cx, cy, c) => `<path d="M${cx} ${cy - 11} L${cx + 9} ${cy - 4} L${cx + 9} ${cy + 4} L${cx} ${cy + 11} L${cx - 9} ${cy + 4} L${cx - 9} ${cy - 4} Z" fill="${c[0]}" stroke="${c[3]}" stroke-width="2" stroke-linejoin="round"/><path d="M${cx} ${cy - 11} L${cx + 9} ${cy - 4} L${cx + 9} ${cy + 4} L${cx} ${cy + 11} Z" fill="${c[1]}"/><path d="M${cx - 6} ${cy - 3} L${cx - 1} ${cy - 7.6} L${cx - 2} ${cy - 2} Z" fill="#fff"/><path d="M${cx} ${cy - 11} L${cx + 9} ${cy - 4} L${cx + 9} ${cy + 4} L${cx} ${cy + 11} L${cx - 9} ${cy + 4} L${cx - 9} ${cy - 4} Z" fill="none" stroke="${c[2]}" stroke-width="1.3" stroke-linejoin="round"/>`;
const smallGlint = (p, d, dur) => ({
  css: `<style>.${p}gl{animation:${p}gl ${dur}s ease-in-out infinite}@keyframes ${p}gl{0%,70%{transform:translateX(0)}100%{transform:translateX(120px)}}@media (prefers-reduced-motion:reduce){.${p}gl{animation:none}}</style>`,
  defs: `<clipPath id="${p}c"><path d="${d}"/></clipPath>`,
  svg: `<g clip-path="url(#${p}c)"><g transform="skewX(-20)"><rect class="${p}gl" x="-22" y="0" width="12" height="64" fill="#fff" fill-opacity=".85"/></g></g>`,
});
function smalls() {
  const out = {};
  out.hunter = `${head64('Hunter subscriber badge')}<defs>${lin('hs-f', [[0, '#a3b7cc'], [1, '#42536a']], 0, 0, 0.3, 1)}${lin('hs-r', [[0, '#f2f6fa'], [1, '#7c8ea3']])}</defs>
    ${smallShield(S64, 'hs-f', 'hs-r', '#0b1017')}
    <defs><g id="hs-rf" stroke="#0d1014" stroke-width="1.5" stroke-linejoin="round"><rect x="-1.7" y="-27" width="3.4" height="26" fill="#39424c"/><path d="M-3 -13 L3 -13 L3.2 7 L6 25 L-5.4 25 L-3.4 7 Z" fill="#b07a46"/><rect x="-3.2" y="-3" width="6.6" height="8" rx="1" fill="#39424c"/><path d="M-5.6 23 h11.8 v3.4 h-11.8 Z" fill="#39424c"/></g></defs>
    <use href="#hs-rf" transform="translate(32 33) rotate(-40)"/><use href="#hs-rf" transform="translate(32 33) rotate(40) scale(-1 1)"/></svg>`;
  out.heroic = `${head64('Heroic subscriber badge')}<defs>${lin('es-f', [[0, '#ffffff'], [1, '#8cbfe6']], 0, 0, 0.3, 1)}${lin('es-r', [[0, '#fff0a8'], [0.5, '#e0ae35'], [1, '#a87616']])}</defs>
    ${smallShield(S64, 'es-f', 'es-r', '#3a2a08')}
    <g stroke-linecap="butt"><path d="M18 15 L46 49 M46 15 L18 49" stroke="#14171b" stroke-width="5.6"/><path d="M40 33 L34.6 37.6 M24 33 L29.4 37.6" stroke="#14171b" stroke-width="4.4"/></g>
    <path d="M29.6 20 L34.4 20 L34.4 50 L32 57 L29.6 50 Z" fill="#f4f7fa" stroke="#39424e" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M23 15.6 h18 v4.6 h-18 Z" fill="#e0ae35" stroke="#5e420c" stroke-width="1.2" stroke-linejoin="round"/><circle cx="32" cy="10.4" r="3.4" fill="#e0ae35" stroke="#5e420c" stroke-width="1.2"/></svg>`;
  out.warlord = `${head64('Warlord subscriber badge')}<defs>${lin('ws-f', [[0, '#7149a0'], [1, '#231a30']], 0, 0, 0.3, 1)}${lin('ws-r', [[0, '#c9ced6'], [1, '#474a54']])}</defs>
    ${smallShield(S64, 'ws-f', 'ws-r', '#07060a')}
    <g stroke-linecap="butt"><path d="M22 24 L46 52 M42 24 L18 52" stroke="#12090a" stroke-width="5"/><path d="M22 24 L46 52 M42 24 L18 52" stroke="#b02a2a" stroke-width="2.6"/></g>
    <path d="M12.4 9 L26.6 19 L19.4 27.4 Z M51.6 9 L37.4 19 L44.6 27.4 Z" fill="#d5dae1" stroke="#12090a" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M27.6 19 L36.4 19 L36.4 47 L32 58 L27.6 47 Z" fill="#eef1f5" stroke="#e0ae35" stroke-width="2.2" stroke-linejoin="round"/><path d="M32 22 L32 46" stroke="#b02a2a" stroke-width="1.8"/>
    <path d="M20 13.4 h24 v5.2 h-24 Z" fill="#e0ae35" stroke="#5e420c" stroke-width="1.2" stroke-linejoin="round"/><path d="M32 3 L36 8 L32 13 L28 8 Z" fill="#e0ae35" stroke="#5e420c" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
  const LS64 = 'M32 6 C36 10 42 10 46 7 C50 12 54 13 58 12 L57 34 Q55 50 32 61 Q9 50 7 34 L6 12 C10 13 14 12 18 7 C22 10 28 10 32 6 Z';
  const lg = smallGlint('ls-', LS64, 5);
  out.legend = `${head64('Legend subscriber badge', lg.css)}<defs>${lin('ls-f', [[0, '#ffffff'], [1, '#d3dbe5']], 0, 0, 0.3, 1)}${lin('ls-r', [[0, '#ffffff'], [0.5, '#aab4c1'], [1, '#6c7785']])}${lg.defs}</defs>
    <path d="M30 60 Q8 56 3 36 M34 60 Q56 56 61 36" fill="none" stroke="#1b222d" stroke-width="6.4" stroke-linecap="round"/><path d="M30 60 Q8 56 3 36 M34 60 Q56 56 61 36" fill="none" stroke="#c3cbd5" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="5 2.4"/>
    ${smallShield(LS64, 'ls-f', 'ls-r', '#1b222d')}
    <path d="M18 16 L46 52 M46 16 L18 52" stroke="#1f2a44" stroke-width="4"/>
    <circle cx="32" cy="33" r="14.6" fill="#aab4c1" stroke="#2b3440" stroke-width="1.4"/>${smallGem(32, 33, ['#7fb4ff', '#2f6fd8', '#eef3f8', '#12357f'])}${lg.svg}</svg>`;
  const CS64 = 'M32 2 L36.4 8 C41 7 47 7.6 52 4.4 L58 11.4 C56 17 56.6 23 60 27.4 C56 31 54.6 35 54 39.4 Q51.4 53 32 62 Q12.6 53 10 39.4 C9.4 35 8 31 4 27.4 C7.4 23 8 17 6 11.4 L12 4.4 C17 7.6 23 7 27.6 8 Z';
  const cg = smallGlint('cs-', CS64, 4.2);
  const pulse = `<style>.cs-pu{animation:cs-pu 2.4s ease-in-out infinite}@keyframes cs-pu{0%,100%{opacity:0}50%{opacity:.8}}@media (prefers-reduced-motion:reduce){.cs-pu{animation:none}}</style>`;
  out.champion = `${head64('Champion subscriber badge', cg.css + pulse)}<defs>${lin('cs-f', [[0, '#ffffff'], [1, '#d6dce4']], 0, 0, 0.3, 1)}${lin('cs-r', [[0, '#fff0a8'], [0.5, '#e0ae35'], [1, '#a87616']])}${rad('cs-gw', [[0, '#fff', 0.95], [0.4, '#ff8fa3', 0.7], [1, '#ff2d55', 0]])}${cg.defs}</defs>
    <path d="M30 61 Q7 57 2 38 M34 61 Q57 57 62 38" fill="none" stroke="#3a2a08" stroke-width="6.4" stroke-linecap="round"/><path d="M30 61 Q7 57 2 38 M34 61 Q57 57 62 38" fill="none" stroke="#f0c648" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="5 2.4"/>
    ${smallShield(CS64, 'cs-f', 'cs-r', '#3a2a08', 4)}
    <path d="M19 15 L45 53 M45 15 L19 53" stroke="#3e2a1a" stroke-width="3.6"/>
    <circle cx="32" cy="33" r="14.6" fill="#e0ae35" stroke="#4a330a" stroke-width="1.4"/>${smallGem(32, 33, ['#ff8497', '#d0203f', '#fff3c0', '#6e0a20'])}
    <circle class="cs-pu" cx="32" cy="33" r="13" fill="url(#cs-gw)" opacity="0"/>${cg.svg}</svg>`;
  return out;
}

/* ------------------------------------------------------------------ rank badges */
const NAVY = [[0, '#263d63'], [0.55, '#172846'], [1, '#0c172a']];
const THREAD_S = [[0, '#ffffff'], [0.5, '#c3cfdd'], [1, '#8598ad']];
const THREAD_G = [[0, '#fff0a8'], [0.45, '#e9bd45'], [1, '#a87616']];
const head128 = (label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" role="img" aria-label="${label}"><title>${label}</title>`;
function starPts(cx, cy, R, k = 0.42) { const a = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? R * k : R, t = -Math.PI / 2 + i * Math.PI / 5; a.push([r2(cx + Math.cos(t) * r), r2(cy + Math.sin(t) * r)]); } return a; }
function star(cx, cy, R, light, dark, ol, ow = 1.4) {
  const P = starPts(cx, cy, R); let s = `<path d="M${P.map((q) => q.join(' ')).join(' L')} Z" fill="${ol}" stroke="${ol}" stroke-width="${ow * 2}" stroke-linejoin="round"/>`;
  for (let i = 0; i < 10; i++) { const a = P[i], b = P[(i + 1) % 10]; s += `<path d="M${cx} ${cy} L${a.join(' ')} L${b.join(' ')} Z" fill="${i % 2 ? light : dark}"/>`; }
  return s;
}
function anchor(cx, cy, k, fill, ol, ow = 2.2) {
  const d = `<circle cx="0" cy="-17.6" r="3.4" fill="none" stroke-width="2.4"/><path d="M-8.6 -11 h17.2" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M0 -14 L0 16" stroke-width="3.4" fill="none"/><path d="M-13.4 3.6 Q-12 15.6 0 17.6 Q12 15.6 13.4 3.6" fill="none" stroke-width="3.4" stroke-linecap="round"/>`;
  const fl = `<path d="M-13.6 -2.6 L-18.4 7 L-9 6 Z M13.6 -2.6 L18.4 7 L9 6 Z M0 21.4 L-3.4 16 L3.4 16 Z" stroke-linejoin="round"`;
  return `<g transform="translate(${cx} ${cy}) scale(${k})"><g stroke="${ol}">${d.replace(/stroke-width="([\d.]+)"/g, (m, w) => `stroke-width="${r2(+w + ow)}"`)}${fl} fill="${ol}" stroke-width="${ow}"/></g><g stroke="${fill}">${d}${fl} fill="${fill}" stroke-width=".4"/></g></g>`;
}
const chev = (y, grad, depth = 17, t = 10.5, x0 = 30, x1 = 98) => `<path d="M${x0} ${y} L64 ${y + depth} L${x1} ${y} L${x1} ${y + t} L64 ${y + depth + t} L${x0} ${y + t} Z" fill="url(#${grad})" stroke="#060a11" stroke-width="1.3" stroke-linejoin="round"/><path d="M${x0 + 2} ${y + t / 2 + 1} L64 ${y + depth + t / 2} L${x1 - 2} ${y + t / 2 + 1}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-dasharray="2.6 2"/>`;
const WEAVE = (id) => `<pattern id="${id}" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 4 L4 0" stroke="#fff" stroke-opacity=".07" stroke-width=".8"/><path d="M0 0 L4 4" stroke="#000" stroke-opacity=".12" stroke-width=".8"/></pattern>`;
const LACE = (id) => `<pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5 L5 0" stroke="#7d5510" stroke-opacity=".5" stroke-width=".9"/><path d="M0 0 L5 5" stroke="#fff6c9" stroke-opacity=".35" stroke-width=".7"/></pattern>`;

function enlisted(n, label) {
  const p = `r${n}-`, gold = n >= 3, th = p + 't';
  let body = '';
  if (n === 1) body = chev(50, th, 19, 12);
  if (n === 2) body = chev(40, th, 19, 12) + chev(60, th, 19, 12);
  if (n === 3) body = anchor(64, 37, 0.92, '#f6d15a', '#060a11') + chev(64, th, 17, 11) + chev(82, th, 17, 11);
  if (n === 4) body = `<path d="M30 30 Q64 4 98 30 L98 40 Q64 15 30 40 Z" fill="url(#${th})" stroke="#060a11" stroke-width="1.3" stroke-linejoin="round"/><path d="M32 34.4 Q64 9.6 96 34.4" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1" stroke-dasharray="2.6 2"/>`
    + anchor(64, 45, 0.6, '#f6d15a', '#060a11', 2.6) + chev(60, th, 15, 9.5) + chev(75.5, th, 15, 9.5) + chev(91, th, 15, 9.5);
  const edge = n === 4
    ? `<rect x="13" y="9" width="102" height="110" rx="15" fill="none" stroke="url(#${th})" stroke-width="4"/><rect x="13" y="9" width="102" height="110" rx="15" fill="none" stroke="#7d5510" stroke-width="4" stroke-dasharray="1.2 2.2" stroke-opacity=".6"/>`
    : `<rect x="18.5" y="14.5" width="91" height="99" rx="10.5" fill="none" stroke="${gold ? '#e9bd45' : '#b9c6d6'}" stroke-opacity=".85" stroke-width="1.5" stroke-dasharray="4 2.6"/>`;
  return `${head128(label)}<defs>${lin(p + 'n', NAVY, 0, 0, 0.4, 1)}${lin(th, gold ? THREAD_G : THREAD_S, 0, 0, 0, 1)}${WEAVE(p + 'wv')}</defs>
    <rect x="9" y="5" width="110" height="118" rx="18" fill="#05080e"/><rect x="11.5" y="7.5" width="105" height="113" rx="16" fill="url(#${p}n)"/><rect x="11.5" y="7.5" width="105" height="113" rx="16" fill="url(#${p}wv)"/>
    <path d="M27 8.5 h74 q14 0 15 14 Q64 14 12 22.5 q1 -14 15 -14 Z" fill="#fff" fill-opacity=".08"/>${edge}${body}</svg>`;
}

// Officer shoulder board: a pointed dark board with a button, a star and sleeve-style gold stripes.
const BOARD = (x0, x1) => `M64 4 L${x1 - 3} 20 Q${x1} 21.4 ${x1} 25 L${x1} 117 Q${x1} 123 ${x1 - 6} 123 L${x0 + 6} 123 Q${x0} 123 ${x0} 117 L${x0} 25 Q${x0} 21.4 ${x0 + 3} 20 Z`;
const button = (x, y, r, g) => `<circle cx="${x}" cy="${y}" r="${r + 1.2}" fill="#05080e"/><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${g})"/><circle cx="${x}" cy="${y}" r="${r2(r * 0.58)}" fill="none" stroke="#7d5510" stroke-width=".9"/><circle cx="${r2(x - r * 0.3)}" cy="${r2(y - r * 0.34)}" r="${r2(r * 0.24)}" fill="#fff" fill-opacity=".9"/>`;
function officer(n, label) {
  const p = `r${n}-`, bd = BOARD(20, 108);
  const plan = { 5: [11], 6: [11, 11], 7: [11, 4.6, 11], 8: [10.5, 10.5, 10.5], 9: [10, 10, 10, 10] }[n], gap = n === 7 ? 4.4 : n === 9 ? 5 : 5.6;
  const hgt = plan.reduce((a, b) => a + b, 0) + gap * (plan.length - 1), R = 11.5, total = R * 1.9 + 7 + hgt, top = 31 + (86 - total) / 2;
  let y = top + R * 1.9 + 7, stripes = '';
  for (const t of plan) { stripes += `<rect x="16" y="${r2(y)}" width="96" height="${t}" fill="url(#${p}g)"/><rect x="16" y="${r2(y)}" width="96" height="${t}" fill="url(#${p}lc)"/><path d="M16 ${r2(y)} h96 M16 ${r2(y + t)} h96" stroke="#05080e" stroke-width="1.2"/><path d="M16 ${r2(y + 1.5)} h96" stroke="#fff6c9" stroke-opacity=".8" stroke-width=".7"/>`; y += t + gap; }
  return `${head128(label)}<defs>${lin(p + 'n', NAVY, 0, 0, 0.4, 1)}${lin(p + 'g', THREAD_G, 0, 0, 0, 1)}${rad(p + 'b', [[0, '#fff6c9'], [0.5, '#e0ae35'], [1, '#7d5510']], 0.36, 0.3, 0.75)}${WEAVE(p + 'wv')}${LACE(p + 'lc')}<clipPath id="${p}c"><path d="${bd}"/></clipPath></defs>
    <path d="${bd}" fill="#05080e" stroke="#05080e" stroke-width="5" stroke-linejoin="round"/><path d="${bd}" fill="url(#${p}n)"/><path d="${bd}" fill="url(#${p}wv)"/>
    <g clip-path="url(#${p}c)">${stripes}<path d="M64 4 L108 20 L108 30 Q64 14 20 30 L20 20 Z" fill="#fff" fill-opacity=".1"/></g>
    <path d="${bd}" fill="none" stroke="#e9bd45" stroke-width="1.3" stroke-dasharray="3.6 2.4" stroke-opacity=".8" transform="translate(64 64) scale(.9 .93) translate(-64 -64)"/>
    ${button(64, 19.5, 5.4, p + 'b')}${star(64, r2(top + R * 0.98), R, '#fff0a8', '#c8931f', '#05080e')}</svg>`;
}

// Flag ranks: the whole board is broad gold lace, with silver stars. The Admiral adds a crimson edge and a laurel.
function flag(n, label) {
  const p = `r${n}-`, adm = n === 12, x0 = adm ? 31 : 17, x1 = adm ? 97 : 111, bd = BOARD(x0, x1);
  const inset = adm ? 'translate(64 64) scale(.8 .9) translate(-64 -65)' : 'translate(64 64) scale(.86 .9) translate(-64 -65)';
  const st = (y, R) => star(64, y, R, '#ffffff', '#9aa5b3', '#0c172a', 1.3);
  let marks = '';
  if (n === 10) marks = st(54, 17) + anchor(64, 94, 0.82, '#f4f7fa', '#0c172a');
  if (n === 11) marks = st(43, 13.5) + st(70, 13.5) + anchor(64, 102, 0.58, '#f4f7fa', '#0c172a', 2.6);
  if (adm) marks = st(36, 10.2) + st(57.5, 10.2) + st(79, 10.2) + st(100.5, 10.2);
  const laurel = adm ? `${wreath({ leaf: p + 'lf', stem: '#a87616', sw: 2.4, from: [60, 113], ctrl: [11, 112], to: [9, 28], n: 8, mirror: 128, size: 0.72, spread: [40, 36] })}` : '';
  return `${head128(label)}<defs>${lin(p + 'n', adm ? [[0, '#b3262c'], [1, '#5c0d12']] : NAVY, 0, 0, 0.4, 1)}${lin(p + 'g', [[0, '#fff3b8'], [0.3, '#f0c648'], [0.7, '#c8931f'], [1, '#e2b649']], 0, 0, 0.5, 1)}${lin(p + 'lg', THREAD_G, 0, 0, 0.6, 1)}${rad(p + 'b', [[0, '#ffffff'], [0.5, '#c3cbd5'], [1, '#5b6572']], 0.36, 0.3, 0.75)}${LACE(p + 'lc')}${adm ? leafDef(p + 'lf', p + 'lg', '#4a330a', '#7d5510') : ''}</defs>
    ${laurel}<path d="${bd}" fill="#05080e" stroke="#05080e" stroke-width="5" stroke-linejoin="round"/><path d="${bd}" fill="url(#${p}n)"/>
    <g transform="${inset}"><path d="${bd}" fill="url(#${p}g)" stroke="#05080e" stroke-width="1.6" stroke-linejoin="round"/><path d="${bd}" fill="url(#${p}lc)"/><path d="${bd}" fill="none" stroke="#fff6c9" stroke-opacity=".8" stroke-width="1" stroke-linejoin="round" transform="translate(64 64) scale(.93 .95) translate(-64 -64)"/></g>
    ${adm ? `<path d="${bd}" fill="none" stroke="#f0c648" stroke-width="1.6" stroke-linejoin="round"/>` : ''}
    ${button(64, adm ? 17 : 21, adm ? 4.2 : 5.4, p + 'b')}${marks}</svg>`;
}

// Small rank badges (20 to 28 px): the same family on a 64 grid, with only what survives at that size: the patch or
// board, its colour, and bold chevrons, stripes and stars that can still be counted.
function rankSmall(n, label) {
  const p = `q${n}-`, OL = '#05080e';
  const defs = `${lin(p + 'n', n === 12 ? [[0, '#b3262c'], [1, '#5c0d12']] : NAVY, 0, 0, 0.4, 1)}${lin(p + 'g', THREAD_G, 0, 0, 0, 1)}${lin(p + 's', THREAD_S, 0, 0, 0, 1)}${lin(p + 'l', [[0, '#fff3b8'], [0.4, '#f0c648'], [1, '#c8931f']], 0, 0, 0.5, 1)}`;
  let body = '';
  if (n <= 4) {
    const th = n >= 3 ? p + 'g' : p + 's';
    const cv = (y, t, d) => `<path d="M11 ${y} L32 ${y + d} L53 ${y} L53 ${y + t} L32 ${y + d + t} L11 ${y + t} Z" fill="url(#${th})" stroke="${OL}" stroke-width="1.2" stroke-linejoin="round"/>`;
    body = `<rect x="2" y="2" width="60" height="60" rx="11" fill="${OL}"/><rect x="3.6" y="3.6" width="56.8" height="56.8" rx="9.6" fill="url(#${p}n)"/>`;
    if (n === 4) body += `<rect x="5.4" y="5.4" width="53.2" height="53.2" rx="8" fill="none" stroke="url(#${p}g)" stroke-width="3.2"/>`;
    if (n === 1) body += cv(21, 11, 11);
    if (n === 2) body += cv(13, 10, 11) + cv(30, 10, 11);
    if (n === 3) body += anchor(32, 17.5, 0.56, '#f6d15a', OL, 2.6) + cv(31, 8, 8) + cv(43.5, 8, 8);
    if (n === 4) body += `<path d="M14 19 Q32 5 50 19 L50 25.4 Q32 12 14 25.4 Z" fill="url(#${th})" stroke="${OL}" stroke-width="1.2" stroke-linejoin="round"/>` + cv(25.5, 6.4, 7) + cv(36, 6.4, 7) + cv(46.5, 6.4, 7);
  } else {
    const flagRank = n >= 10, x0 = n === 12 ? 14 : 8, x1 = 64 - x0, bd = `M32 1.6 L${x1 - 2} 10 Q${x1} 10.8 ${x1} 13 L${x1} 58 Q${x1} 62.4 ${x1 - 4} 62.4 L${x0 + 4} 62.4 Q${x0} 62.4 ${x0} 58 L${x0} 13 Q${x0} 10.8 ${x0 + 2} 10 Z`;
    body = `<path d="${bd}" fill="${OL}" stroke="${OL}" stroke-width="3" stroke-linejoin="round"/><path d="${bd}" fill="url(#${p}n)"/>`;
    if (!flagRank) {
      const plan = { 5: [10], 6: [8.5, 8.5], 7: [8, 3.6, 8], 8: [7, 7, 7], 9: [6, 6, 6, 6] }[n], gap = { 5: 0, 6: 5, 7: 3.2, 8: 3.8, 9: 3 }[n];
      const hgt = plan.reduce((a, b) => a + b, 0) + gap * (plan.length - 1), top = 5 + (53 - 16 - 4 - hgt) / 2; let y = top + 20;
      body += `<clipPath id="${p}c"><path d="${bd}"/></clipPath><g clip-path="url(#${p}c)">`;
      for (const t of plan) { body += `<rect x="6" y="${r2(y)}" width="52" height="${t}" fill="url(#${p}g)" stroke="${OL}" stroke-width=".9"/>`; y += t + gap; }
      body += '</g>' + star(32, r2(top + 8.6), 8.6, '#fff0a8', '#d9a52c', OL, 1);
    } else {
      body += `<g transform="translate(32 32.6) scale(${n === 12 ? 0.74 : 0.82} .88) translate(-32 -33)"><path d="${bd}" fill="url(#${p}l)" stroke="${OL}" stroke-width="1.2" stroke-linejoin="round"/></g>`;
      const st = (y, R) => star(32, y, R, '#ffffff', '#aab4c1', '#0c172a', 1.1);
      if (n === 10) body += st(34, 15);
      if (n === 11) body += st(23, 10.8) + st(45, 10.8);
      if (n === 12) body = `<path d="M29 62 Q6 58 3 24 M35 62 Q58 58 61 24" fill="none" stroke="#3a2a08" stroke-width="6" stroke-linecap="round"/><path d="M29 62 Q6 58 3 24 M35 62 Q58 58 61 24" fill="none" stroke="#f0c648" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="5 2.2"/>` + body + st(13.5, 6.6) + st(26.5, 6.6) + st(39.5, 6.6) + st(52.5, 6.6);
    }
  }
  return `${head64(label)}<defs>${defs}</defs>${body}</svg>`;
}

/* ------------------------------------------------------------------ write */
put('sub_hunter.svg', hunter()); put('sub_heroic.svg', heroic()); put('sub_warlord.svg', warlord()); put('sub_legend.svg', legend()); put('sub_champion.svg', champion());
for (const [k, v] of Object.entries(smalls())) put(`sub_${k}_s.svg`, v);
const NAMES = ['Seaman Recruit', 'Seaman', 'Petty Officer', 'Chief Petty Officer', 'Ensign', 'Lieutenant', 'Lieutenant Commander', 'Commander', 'Captain', 'Commodore', 'Rear Admiral', 'Admiral']; // alt text only
NAMES.forEach((nm, i) => { const n = i + 1, label = `${nm} rank badge`; const id = String(n).padStart(2, '0'); put(`rank_${id}.svg`, n <= 4 ? enlisted(n, label) : n <= 9 ? officer(n, label) : flag(n, label)); put(`rank_${id}_s.svg`, rankSmall(n, label)); });
put('emblem_chief_aethia.svg', rankEmblemSvg('aethia')); put('emblem_chief_extro.svg', rankEmblemSvg('extro'));
console.log('badges written:', OUT, total, 'bytes');
