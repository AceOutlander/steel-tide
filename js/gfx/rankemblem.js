// The Chief's emblem: the rank-only insignia given at rank 4 (Chief Petty Officer). An emblem in this game is the
// square, hard-edged marking a unit carries on its hull, turrets, wings or fin: the nation insignia is painted on a canvas
// by drawInsignia() in materials.js and worn as an alpha-tested decal (MAT.insignia). This one is drawn the same way,
// with the same signature, so it can stand in for that decal on the player's own units:
//   registerTexture('insignia_rank_' + n, { scale: 0.5, wrap: false, draw: (c, w, h) => drawRankEmblem(c, w, h, n) })
// (keep 'insignia' in the texture name: paint schemes leave such maps alone). One list of shapes feeds both the canvas
// painter and the SVG used for menu pictures, so the two always match. Every edge is opaque: the decal is cut at 50% alpha.

const C = 50; // the art is laid out on a 100 x 100 field
const f = (n) => Math.round(n * 100) / 100;
const ring = (r, cx = C, cy = C) => `M${f(cx - r)} ${cy} a${r} ${r} 0 1 0 ${2 * r} 0 a${r} ${r} 0 1 0 ${-2 * r} 0 Z`;
const GOLD = { x1: 22, y1: 14, x2: 78, y2: 88, stops: [[0, '#fff3b8'], [0.3, '#f3cb52'], [0.62, '#c08a1e'], [0.85, '#8e6312'], [1, '#e2b649']] };
const SILVER = { x1: 30, y1: 16, x2: 70, y2: 86, stops: [[0, '#ffffff'], [0.45, '#e3e8ee'], [1, '#9aa5b3']] };
const LOOK = {
  aethia: { edge: '#f2f5f8', field: { x1: 30, y1: 6, x2: 70, y2: 94, stops: [[0, '#2c66b8'], [0.55, '#1b4f9c'], [1, '#102f61']] } },
  extro: { edge: '#e2622a', field: { x1: 30, y1: 6, x2: 70, y2: 94, stops: [[0, '#30363b'], [0.55, '#15181a'], [1, '#08090a']] } },
};
const INK = '#0a111d';

function shapes(n) {
  const L = LOOK[n] || LOOK.aethia, out = [];
  const add = (d, o) => out.push({ d, ...o });
  add(ring(48), { fill: L.edge });
  add(ring(45.4), { fill: L.field });
  // rope border: a gold ring with the twist of the strands laid over it
  add(ring(40.6), { stroke: INK, w: 6.4 });
  add(ring(40.6), { stroke: GOLD, w: 4.6 });
  add(ring(40.6), { stroke: '#7d5510', w: 4.6, dash: [1.1, 3.15], alpha: 0.75 });
  add(ring(42.3), { stroke: '#fff6c9', w: 0.6, alpha: 0.8 });
  // ship's wheel: eight spokes with turned handles, a rim and a hub
  let spokes = '', grips = '';
  for (let i = 0; i < 8; i++) {
    const a = (22.5 + i * 45) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    spokes += `M${f(C + c * 6)} ${f(C + s * 6)} L${f(C + c * 31)} ${f(C + s * 31)} `;
    grips += `M${f(C + c * 28.4)} ${f(C + s * 28.4)} L${f(C + c * 33.2)} ${f(C + s * 33.2)} `;
  }
  add(spokes, { stroke: INK, w: 4.6, cap: 'round' }); add(grips, { stroke: INK, w: 6.2, cap: 'round' });
  add(ring(23.4), { stroke: INK, w: 7.2 });
  add(spokes, { stroke: GOLD, w: 2.8, cap: 'round' }); add(grips, { stroke: GOLD, w: 4.4, cap: 'round' });
  add(ring(23.4), { stroke: GOLD, w: 5.4 });
  add(ring(25.3), { stroke: '#fff6c9', w: 0.6, alpha: 0.85 }); add(ring(21.4), { stroke: '#7d5510', w: 0.7, alpha: 0.9 });
  // anchor over the wheel: ring, stock, shank, arms and flukes, silver with a dark edge
  const top = 23.2, stock = 33.4;
  const lines = [
    [ring(4.9, C, top), { w: 3.4 }],
    [`M37.4 ${stock} L62.6 ${stock}`, { w: 4.6, cap: 'round' }],
    [`M50 28.6 L50 75`, { w: 5.4 }],
    [`M29.8 55.6 Q32 73.4 50 76.6 Q68 73.4 70.2 55.6`, { w: 5.4, cap: 'round' }],
  ];
  const flukes = 'M29.4 45.8 L21.6 61 L37 59.2 Z M70.6 45.8 L78.4 61 L63 59.2 Z M50 83.4 L44.4 74.6 L55.6 74.6 Z';
  for (const [d, o] of lines) add(d, { stroke: INK, ...o, w: o.w + 3.2 });
  add(flukes, { fill: INK, stroke: INK, w: 3.2, join: 'round' });
  for (const [d, o] of lines) add(d, { stroke: SILVER, ...o });
  add(flukes, { fill: SILVER });
  add('M48.6 36.6 L48.6 72', { stroke: '#ffffff', w: 0.8, alpha: 0.9 });
  add(ring(6.2), { fill: INK }); add(ring(4.6), { fill: GOLD }); add(ring(1.7), { fill: INK });
  return out;
}

/** Paint the emblem on a canvas (same call shape as the nation insignia painter). n: 'aethia' | 'extro'. */
export function drawRankEmblem(ctx, w, h, n = 'aethia') {
  const paint = (p) => { if (typeof p === 'string') return p; const g = ctx.createLinearGradient(p.x1, p.y1, p.x2, p.y2); for (const [o, c] of p.stops) g.addColorStop(o, c); return g; };
  ctx.clearRect(0, 0, w, h); ctx.save(); ctx.scale(w / 100, h / 100);
  for (const s of shapes(n)) {
    const path = new Path2D(s.d); ctx.globalAlpha = s.alpha ?? 1;
    if (s.fill) { ctx.fillStyle = paint(s.fill); ctx.fill(path); }
    if (s.stroke) { ctx.strokeStyle = paint(s.stroke); ctx.lineWidth = s.w; ctx.lineCap = s.cap || 'butt'; ctx.lineJoin = s.join || 'miter'; ctx.setLineDash(s.dash || []); ctx.stroke(path); }
  }
  ctx.restore(); ctx.globalAlpha = 1; ctx.setLineDash([]);
}

/** The same emblem as an SVG string, for menu tiles and the 512 px preview. */
export function rankEmblemSvg(n = 'aethia') {
  const defs = [], ids = new Map();
  const paint = (p) => { if (typeof p === 'string') return p; if (!ids.has(p)) { const id = `em-${n[0]}${ids.size}`; ids.set(p, id); defs.push(`<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${p.x1}" y1="${p.y1}" x2="${p.x2}" y2="${p.y2}">${p.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`); } return `url(#${ids.get(p)})`; };
  const body = shapes(n).map((s) => `<path d="${s.d.trim()}" fill="${s.fill ? paint(s.fill) : 'none'}"${s.stroke ? ` stroke="${paint(s.stroke)}" stroke-width="${s.w}"${s.cap ? ` stroke-linecap="${s.cap}"` : ''}${s.join ? ` stroke-linejoin="${s.join}"` : ''}${s.dash ? ` stroke-dasharray="${s.dash.join(' ')}"` : ''}` : ''}${s.alpha != null ? ` opacity="${s.alpha}"` : ''}/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Chief's emblem"><title>Chief's emblem</title><defs>${defs.join('')}</defs>${body}</svg>`;
}
