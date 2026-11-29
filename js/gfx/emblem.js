// Emblems: the marking a unit carries where its nation insignia is painted (hull sides, turret tops, wings, fin). The
// default is the nation insignia itself (MAT.insignia); a chosen emblem is the same material with another picture, put on
// the meshes of one unit: the player's own. Nothing about the model changes, and it can be taken off again.
// The textures keep "insignia" at the start of their names: js/gfx/paint.js then treats them as markings, not paintwork.
import { MAT, registerTexture } from './materials.js';
import { paintedMaterial } from './paint.js';
import { drawRankEmblem } from './rankemblem.js';

// emblem key -> painter(ctx, w, h, nation). The key is the catalogue item's (js/core/cosmetics.js, kind 'emblem').
const PAINTERS = { rank_cpo: drawRankEmblem };
const mats = {};

/** The decal material for an emblem ('' or unknown: the nation insignia). One per emblem and nation, made when first worn. */
export function emblemMaterial(nation, key) {
  if (!key || !PAINTERS[key]) return MAT.insignia[nation];
  const id = `insignia_${key}_${nation}`;
  if (!mats[id]) { const m = MAT.insignia[nation].clone(); m.map = registerTexture(id, { scale: 0.5, wrap: false, draw: (c, w, h) => PAINTERS[key](c, w, h, nation) }); m.name = id; mats[id] = m; }
  return mats[id];
}
// an insignia decal, whichever emblem it shows now and whether or not a paint scheme has been over it
const isMark = (m) => !!(m && m.map && /^insignia_/.test(m.map.name || ''));

/** Put an emblem on a built model, in place ('' puts the nation insignia back). Works before or after applyPaint. */
export function applyEmblem(group, nation, key = '') {
  if (!group || (group.userData.emblem || '') === key) return group;
  const base = emblemMaterial(nation, key), scheme = group.userData.paint || '', mat = scheme ? paintedMaterial(base, scheme) : base;
  group.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    if (Array.isArray(o.material)) { if (o.material.some(isMark)) o.material = o.material.map((m) => (isMark(m) ? mat : m)); }
    else if (isMark(o.material)) o.material = mat;
  });
  group.userData.emblem = key; return group;
}
/** The same for a unit in the battle (both levels of detail). */
export function wearEmblem(u, key = '') { if (!u || !u.lod0) return; applyEmblem(u.lod0, u.nation, key); if (u.lod1) applyEmblem(u.lod1, u.nation, key); }
