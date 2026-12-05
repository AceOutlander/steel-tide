// The weapon FILES against their contract (docs/WEAPONS.md), and js/units/v2/guns.js putting them together, under Node:
//   node tools/tests/gunfiles.node.mjs            (add --table for triangles, textures and bytes per file)
// What it checks: every file assets/weapons/index.json lists exists (and its small copy in m/), carries the detail levels
// and the ap_* nodes its kind needs, sights have a reticle plane (mask only on magnifying ones); then buildGun() with the
// files handed in (guns.adopt): every way to fit the four guns at every detail level, the eye on the sight's axis (a
// pistol's stays at arm's length), the reticle in front of the eye, the muzzle moved by a device, the left hand on a
// grip, iron sights off under an optic, the pistols taking their own pistol-sized parts (att/p_<id>.glb) and their
// two-handed hold, a figure's gun welded into one mesh at the mid and far levels, and how much of the aimed view each
// sight takes. The sight variants: each is drawn from a file of its own id once it is made (run 6: holo_a, reflex_a, reddot_b,
// reddot_a, reddot_c ...; a pistol's three from p_<id>); a variant with no file yet is a code-built stand-in with a window.
// It does NOT draw anything: the look is checked in the game (dev.gun, dev.aim) and with tools/weapons/fitcheck.py.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), W = join(REPO, 'assets', 'weapons');
const url = (p) => pathToFileURL(join(REPO, p)).href, THREE_URL = url('vendor/three/three.module.min.js');
const THREE = await import(THREE_URL);
// guns.js as the game has it, with its imports pointed at files (no import map under Node) and the two it does not need here stubbed
const stubKit = `data:text/javascript,import * as T from '${THREE_URL}'; const m = new T.MeshStandardMaterial(); export const kit = { rifle: () => m, glass: () => m, flash: () => m, brass: () => m };`;
const src = readFileSync(join(REPO, 'js/units/v2/guns.js'), 'utf8')
  .replace("from 'three'", `from '${THREE_URL}'`).replace("from './humankit.js'", `from "${stubKit}"`)
  .replace("from '../../core/arsenal.js'", `from '${url('js/core/arsenal.js')}'`).replace("from '../../sim/v2/handposes.js'", `from '${url('js/sim/v2/handposes.js')}'`).replace("from '../../gfx/perf.js'", `from "data:text/javascript,export const assetTier = () => '';"`);
const tmp = join(mkdtempSync(join(tmpdir(), 'gunfiles-')), 'guns.mjs'); writeFileSync(tmp, src);
// (guns.js dresses a gun in a weapon skin through skinlook.js: the same treatment, beside it)
writeFileSync(join(dirname(tmp), 'skinlook.js'), readFileSync(join(REPO, 'js/units/v2/skinlook.js'), 'utf8').replace("from 'three'", `from '${THREE_URL}'`).replace("from '../../core/skins.js'", `from '${url('js/core/skins.js')}'`));
const G = await import(pathToFileURL(tmp).href), A = await import(url('js/core/arsenal.js'));

const out = []; const ok = (name, pass, note = '') => out.push([name, !!pass, note]);
const glb = (path) => { const b = readFileSync(path), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bin = b.subarray(20 + n + 8); return { J, bin, bytes: b.length }; };
function webpSize(buf) { // VP8X, VP8L or VP8 header
  const t = buf.toString('latin1', 12, 16);
  if (t === 'VP8X') return [1 + buf.readUIntLE(24, 3), 1 + buf.readUIntLE(27, 3)];
  if (t === 'VP8L') { const v = buf.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
}
function describe(path) {
  const { J, bin, bytes } = glb(path), nodes = {}, tris = {};
  for (const n of J.nodes) { nodes[n.name] = n; if (n.mesh !== undefined) tris[n.name] = J.meshes[n.mesh].primitives.reduce((s, p) => s + J.accessors[p.indices].count / 3, 0); }
  const tex = (J.images || []).map((im) => { const v = J.bufferViews[im.bufferView]; return webpSize(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength))[0]; });
  return { J, nodes, tris, tex, bytes };
}
// a scene with the file's node names, places and extras (boxes the size of each mesh stand in for the Draco geometry)
function sceneOf(d) {
  const s = new THREE.Group(), mat = new THREE.MeshStandardMaterial();
  for (const n of d.J.nodes) {
    let o;
    if (n.mesh !== undefined) { const a = d.J.accessors[d.J.meshes[n.mesh].primitives[0].attributes.POSITION], lo = a.min, hi = a.max, g = new THREE.BoxGeometry(hi[0] - lo[0] || 1e-4, hi[1] - lo[1] || 1e-4, hi[2] - lo[2] || 1e-4); g.translate((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); o = new THREE.Mesh(g, mat); }
    else o = new THREE.Object3D();
    o.name = n.name; if (n.translation) o.position.fromArray(n.translation); if (n.scale) o.scale.fromArray(n.scale); if (n.extras) o.userData = { ...n.extras }; s.add(o);
  }
  return s;
}

const list = JSON.parse(readFileSync(join(W, 'index.json'), 'utf8')), D = { guns: {}, att: {} }, table = [];
const GUN_NODES = ['ap_sight', 'ap_under', 'ap_muzzle', 'ap_mag', 'ap_grip_r', 'ap_grip_l', 'ap_eject', 'ap_eye'];
for (const kind of ['guns', 'att']) for (const id of list[kind]) {
  const p = join(W, kind === 'att' ? 'att' : '', id + '.glb'), pm = join(W, 'm', kind === 'att' ? 'att' : '', id + '.glb');
  if (!existsSync(p)) { ok(`${id}: the file is there`, false, p); continue; }
  const d = D[kind][id] = describe(p), names = Object.keys(d.nodes), has = (n) => names.includes(n), a = A.ATTACHMENTS.find((x) => x.file === id) || A.ATT[id.replace(/^p_/, '')] || A.ATT[(Object.values(G.GUN_PARTS).flatMap((t) => Object.entries(t)).find(([, f]) => f === id) || [])[0]];   // (a sight variant names its file; p_<id>: the pistol-sized file of an attachment)
  ok(`${id}: the arsenal knows it`, kind === 'guns' ? !!A.GUN[id] : !!a);
  if (kind === 'guns') {
    ok(`${id}: three detail levels, a magazine at each, iron sights at the two near ones`, [0, 1, 2].every((l) => has(`${id}_lod${l}`) && has(`mag_lod${l}`)) && has('irons_lod0') && has('irons_lod1'), names.join(' '));
    ok(`${id}: every ap_ node`, GUN_NODES.every(has), GUN_NODES.filter((n) => !has(n)).join(' '));
    // a gun with a stock slot that pushes in (the SMGs): the stock is a part of its own at every level, and ap_stockin says how far it moves forward
    for (const k of G.OWN_PARTS) if (has(k + '_lod0')) ok(`${id}: its ${k} is a part of its own at the near and mid levels only`, has(k + '_lod1') && !has(k + '_lod2'), names.join(' '));
    if ((A.GUN[id].slots.stock || []).includes('collapsed')) ok(`${id}: the stock is a part of its own at three detail levels, and ap_stockin moves it 10 to 20 cm forward`, [0, 1, 2].every((l) => has(`stock_lod${l}`)) && has('ap_stockin') && d.nodes.ap_stockin.translation[2] < -0.1 && d.nodes.ap_stockin.translation[2] > -0.2 && Math.abs(d.nodes.ap_stockin.translation[0]) + Math.abs(d.nodes.ap_stockin.translation[1]) < 1e-6, names.join(' '));
    if (G.STOCK_ON[id]) ok(`${id}: the stock that is drawn only when it is fitted (${G.STOCK_ON[id]}) is a part of its own at three detail levels, and nothing slides`, [0, 1, 2].every((l) => has(`stock_lod${l}`)) && !has('ap_stockin') && (A.GUN[id].slots.stock || []).includes(G.STOCK_ON[id]), names.join(' '));
    ok(`${id}: detail levels step down (near under 30,000 triangles, far under 2,000)`, d.tris[id + '_lod0'] <= 30000 && d.tris[id + '_lod1'] < d.tris[id + '_lod0'] * 0.6 && d.tris[id + '_lod2'] <= 2000, [0, 1, 2].map((l) => d.tris[`${id}_lod${l}`]).join(' / '));
  } else {
    ok(`${id}: two detail levels`, has(id + '_lod0') && has(id + '_lod1'), names.join(' '));
    if (a && a.slot === 'sight') { const r = d.nodes.reticle; ok(`${id}: a reticle plane and ap_eye; mask only on a magnifying sight`, !!r && has('ap_eye') && !!(r && r.extras && r.extras.mask) === (a.zoom > 1), JSON.stringify(r && r.extras)); }
    if (a && (a.laser || a.light)) ok(`${id}: ap_emit${a.light ? ' with the lit lens size' : ''}`, has('ap_emit') && (!a.light || d.nodes.ap_emit.extras.lamp > 0));
    if (a && a.slot === 'muzzle') ok(`${id}: ap_muzzle ahead of the crown`, has('ap_muzzle') && d.nodes.ap_muzzle.translation[2] < -0.02);
    if (id === 'vgrip' || id === 'agrip') ok(`${id}: ap_grip_l`, has('ap_grip_l'));
  }
  ok(`${id}: no node carries a rotation or a scale (transforms applied)`, d.J.nodes.every((n) => !n.rotation && !n.scale));
  const m = existsSync(pm) ? describe(pm) : null;
  ok(`${id}: a small copy in m/ with half-size textures and the same levels`, !!m && m.tex.every((t, i) => t * 2 === d.tex[i]) && Object.keys(m.tris).join() === Object.keys(d.tris).join(), m ? m.tex.join() : 'missing');
  table.push([id, Object.entries(d.tris).filter(([k]) => k.startsWith(id)).map(([, v]) => v).join(' / '), d.tex[0] || 0, d.bytes, m ? m.tex[0] || 0 : 0, m ? m.bytes : 0]);
}

// ---- guns.js with the files in hand ----
ok('before a file arrives every gun is a stand-in', G.gunSource('m4a1') === 'stand-in' && !!G.buildGun('m4a1', { sight: 'holo_a' }, { lod: 0, fp: true }).userData.reticle);
let bumps = 0; G.guns.onLoad(() => bumps++);
for (const kind of ['guns', 'att']) for (const id in D[kind]) G.guns.adopt(kind, id, sceneOf(D[kind][id]));
ok('files handed in: the version moves and holders are told', G.guns.version === bumps && bumps === list.guns.length + list.att.length && list.guns.every((g) => G.gunSource(g) === 'file'));
const P = (o) => o.getWorldPosition(new THREE.Vector3()), near = (a, b, e = 1e-4) => Math.abs(a - b) < e, FOV = 46, views = [];
for (const id of list.guns) {
  const g = A.GUN[id], d = D.guns[id], ap = (n) => new THREE.Vector3().fromArray(d.nodes[n].translation), pistol = g.slot === 'side', own = G.GUN_PARTS[id] || {}, partOf = (a) => own[a] || (pistol && D.att['p_' + a] ? 'p_' + a : G.OWN_FILES.has(a) ? a : A.ATT[a].file || a), filed = (a) => !!a && !!D.att[partOf(a)]; let built = 0, bad = '';
  const stocks = ['', ...(g.slots.stock || [])], onlyOn = G.STOCK_ON[id] || '', hasStock = !!d.nodes.stock_lod0, muzzles = ['', ...(g.slots.muzzle || [])], ownParts = G.OWN_PARTS.filter((k) => d.nodes[k + '_lod0']), sin = d.nodes.ap_stockin ? d.nodes.ap_stockin.translation[2] : 0;   // (the stock slot: '' = drawn out, 'collapsed' = pushed in)
  const ways = (1 + g.slots.sight.length) * (1 + g.slots.under.length) * muzzles.length * stocks.length * 6;
  for (const sight of ['', ...g.slots.sight]) for (const under of ['', ...g.slots.under]) for (const muzzle of muzzles) for (const stock of stocks) for (const lod of [0, 1, 2]) for (const fp of [false, true]) {
    try {
      const r = G.buildGun(id, { sight, under, muzzle, stock }, { lod, fp, ret: 'red' }), u = r.userData; r.updateMatrixWorld(true); built++;
      const names = []; r.traverse((o) => names.push(o.name)); const hasN = (re) => names.some((n) => re.test(n)), fail = (why) => { if (!bad) bad = `${sight}|${under}|${muzzle}|${stock}|lod${lod}|fp${+fp}: ${why}`; };
      if (!hasN(new RegExp(`^${id}_lod${lod}$`))) fail('wrong detail level');
      // a figure's gun (not first person) at the mid and far levels is ONE mesh: body, magazine, iron sights, a fixed flash hider (the M4A1's A2, while the muzzle slot is empty) and fitted parts welded
      // (a sight that is still a stand-in is not a file: it stays a mesh of its own beside the welded one, at the near and mid levels)
      const one = !fp && lod >= 1, nFit = [sight, under, muzzle].filter(filed).length, standIn = !!sight && !filed(sight);
      if (one) { const ms = []; r.traverse((o) => { if (o.isMesh && !/^(lamp|lampglow|laser)$/.test(o.name)) ms.push(o); }); const want = 12 * (2 + (hasStock && (!onlyOn || stock === onlyOn) ? 1 : 0) + (d.nodes['hider_lod' + lod] && !muzzle ? 1 : 0) + (lod < 2 ? ownParts.length + nFit + (sight ? 0 : 1) : 0)), weld = ms.filter((o) => o.geometry.index);
        if (weld.length !== 1 || ms.length !== 1 + (standIn && lod < 2 ? 1 : 0) || weld[0].geometry.index.count / 3 !== want || !weld[0].geometry.attributes.color || weld[0].material.map) fail('not one welded mesh of ' + want + ' triangles: ' + ms.map((o) => o.name + ' ' + (o.geometry.index ? o.geometry.index.count / 3 : 'loose')).join(', ')); }
      if (hasN(/^irons/) !== (!sight && lod < 2 && !one)) fail('iron sights shown or hidden wrongly');
      // the stock: its own mesh (welded in for a figure at the mid and far levels), moved forward by ap_stockin when it is pushed in
      if (hasStock && onlyOn) { const sm = r.getObjectByName('stock_lod' + lod), on = stock === onlyOn; if (u.stockZ !== 0 || !!sm !== (on && !one)) fail('a stock drawn only when fitted is shown or hidden wrongly');
        if (one && on) { const b0 = new THREE.Box3().setFromObject(G.buildGun(id, { sight, under, muzzle }, { lod, fp })), b1 = new THREE.Box3().setFromObject(r); if (!(b1.max.z > b0.max.z + 0.08)) fail('the welded gun is not longer with the stock fitted'); } }
      else if (hasStock) { const zin = stock === 'collapsed' ? sin : 0, sm = r.getObjectByName('stock_lod' + lod), bare0 = G.buildGun(id, { sight, under, muzzle }, { lod, fp }).userData; if (!near(u.stockZ, zin) || !near(u.butt.z, bare0.butt.z + zin) || !!sm === one || (sm && !near(sm.position.z, zin))) fail('the stock is not where its slot puts it');
        if (one && stock) { const b0 = new THREE.Box3().setFromObject(G.buildGun(id, { sight, under, muzzle }, { lod, fp })), b1 = new THREE.Box3().setFromObject(r); if (!(b1.max.z < b0.max.z - 0.08)) fail('the welded gun is not shorter with the stock pushed in'); } }
      else if (u.stockZ !== 0) fail('a gun without a moving stock has one moved');
      // the small parts of their own (a cocking handle, a charging handle, a bolt): each its own mesh at the near and mid levels, welded in for a figure, gone at the far level
      for (const k of ownParts) { const pm = r.getObjectByName(k + '_lod' + lod); if (!!pm !== (lod < 2 && !one) || !!u.parts[k] !== (lod < 2 && !one)) fail('the ' + k + ' is not a part of its own where it should be'); }
      if (u.mag.name !== 'mag' || !u.mag.parent) fail('no magazine to move');
      if (hasN(/^att_/) !== (lod < 2 && !one && nFit > 0)) fail('attachments at the wrong level');
      if (!near(u.eye.x, 0)) fail('eye off the centre line');
      if (!sight && u.eye.distanceTo(ap('ap_eye')) > 1e-4) fail('iron sight eye is not ap_eye');
      if (sight && filed(sight)) { const e = new THREE.Vector3().fromArray(D.att[partOf(sight)].nodes.ap_eye.translation).add(ap('ap_sight')); if (pistol) e.z = ap('ap_eye').z; if (u.eye.distanceTo(e) > 1e-4) fail('eye is not the sight\'s ap_eye'); }
      if (sight && lod < 2 && !filed(sight) && !(u.eye.y > ap('ap_sight').y + 0.015 && (pistol ? near(u.eye.z, ap('ap_eye').z) : u.eye.z > ap('ap_sight').z + 0.08))) fail('a stand-in sight\'s eye is not above and behind its mount');
      if (sight && u.zoom !== (lod < 2 || filed(sight) ? A.ATT[sight].zoom : 1)) fail('zoom');
      if (sight && lod < 2 && hasN(new RegExp('^' + partOf(sight) + '_lod')) !== (filed(sight) && !one)) fail('the wrong file for ' + sight);
      for (const a of [under, muzzle]) if (a && lod < 2 && !one && !hasN(new RegExp('^' + partOf(a) + '_lod' + Math.min(lod, 1) + '$'))) fail('the wrong file for ' + a);
      if (pistol !== !!(u.handR && u.handL && u.thumb) || pistol !== u.pistol) fail('the two-handed hold');
      if (fp && sight && lod < 2) { const c = new THREE.Box3().setFromObject(u.reticle).getCenter(new THREE.Vector3()); if (!u.reticle || !near(c.x, 0, 2e-4) || !near(c.y, u.eye.y, 2e-4) || c.z > u.eye.z - 0.04) fail('reticle not on the sight line in front of the eye'); if (u.reticle.material.type !== 'ShaderMaterial') fail('reticle shader'); if (u.reticle.material.uniforms.uKind.value !== G.RETICLE_KIND[sight]) fail('the reticle is not this sight\'s own'); }
      if (!fp && hasN(/^reticle$/)) fail('reticle drawn outside first person');
      const mz = ap('ap_muzzle'); if (muzzle ? !(u.muzzle.z < mz.z - 0.02 && near(u.muzzle.y, mz.y)) : u.muzzle.distanceTo(mz) > 1e-4) fail('muzzle point');
      if ((under === 'laser' || under === 'light') !== !!u.emit) fail('emit point'); if (under === 'light' && lod < 2 && !(u.lamp && u.lamp.scale.x > 0.005)) fail('lamp'); if (under === 'laser' && lod < 2 && !u.beam) fail('beam');
      // the left hand: on a fitted grip; behind a laser or flashlight hung where it would hold a long gun; else where it holds the bare gun
      const bare = G.buildGun(id, {}, { lod }).userData.wristL; if ((under === 'vgrip' || under === 'agrip' || (!pistol && !!under)) === (u.wristL.distanceTo(bare) < 0.01)) fail('left hand hold');
      if (!pistol && (under === 'laser' || under === 'light') && !(u.wristL.z > bare.z + 0.05 && u.emit.z < u.wristL.z - 0.1)) fail('left hand not behind the laser or flashlight');
      if (!pistol && !u.handL) fail('a handguard is cradled, a vertical grip held upright in the fist');
      if (!pistol && under === 'vgrip') { const q = u.handL, zy = q ? 2 * (q.y * q.z - q.w * q.x) : 0; if (zy > -0.9) fail('a vertical grip is held upright in the fist (the hand\'s Z axis down the grip): ' + zy.toFixed(2)); }
      if (u.eject.distanceTo(ap('ap_eject')) > 1e-4) fail('eject point');
      if (fp && sight && lod === 0 && !under && !muzzle) { const b = new THREE.Box3().setFromObject(u.reticle), h = b.max.y - b.min.y, dist = u.eye.z - b.max.z; views.push([id, sight, h / (2 * dist * Math.tan((FOV / 2) * Math.PI / 180))]); }
    } catch (e) { if (!bad) bad = `${sight}|${under}|${muzzle}|${stock}|lod${lod}|fp${+fp}: ${e.message}`; }
  }
  ok(`${id}: ${built} ways to build it (every fit, level, first and third person) come out right`, built === ways && !bad, bad);
}
// (a pistol's sight is at arm's length: its window is small in the view, and that is right)
// (a Holo's window frames the view; the small windows of a Red Dot and a Reflex take less of it)
for (const [id, sight, f] of views) { const one = A.ATT[sight].zoom === 1, far = A.GUN[id].slot === 'side', small = one && A.ATT[sight].type !== 'holo'; ok(`${id} + ${sight}: the ${one ? 'window' : 'lens'} takes ${(f * 100).toFixed(0)}% of the aimed view's height`, far ? f > 0.04 && f < 0.15 : small ? f > 0.1 && f < 0.4 : one ? f > 0.2 && f < 0.4 : f > 0.3 && f < 0.6); }
// the sight types and variants: which file serves which, and the stand-ins
{ const nm = (id, fit) => { const n = []; G.buildGun(id, fit, { lod: 0, fp: true }).traverse((o) => n.push(o.name)); return n; };
  ok('a rifle draws Holo A, Reflex A and Red Dot B from files of their own (holo_a, reflex_a, reddot_b), each with a glass pane; the old holo, reflex and cobra files are gone', nm('m4a1', { sight: 'holo_a' }).includes('holo_a_lod0') && nm('aug', { sight: 'reflex_a' }).includes('reflex_a_lod0') && nm('m4a1', { sight: 'reddot_b' }).includes('reddot_b_lod0') && nm('aug', { sight: 'holo_a' }).includes('glass') && !['holo', 'reflex', 'cobra'].some((f) => list.att.includes(f) || existsSync(join(W, 'att', f + '.glb')) || existsSync(join(W, 'm', 'att', f + '.glb'))));
  ok('a pistol takes its own miniature of each of its three sights, flush on the slide (p_reflex_a, p_reflex_c, p_reddot_b), with a glass pane', ['usp45', 'glock17'].every((gid) => ['reflex_a', 'reflex_c', 'reddot_b'].every((s) => { const n = nm(gid, { sight: s }); return n.includes('p_' + s + '_lod0') && n.includes('glass') && n.includes('reticle') && !n.includes('reflex_lod0') && !n.includes('cobra_lod0'); })));
  const seven = A.ATTACHMENTS.filter((a) => a.type && !D.att[a.id]).map((a) => a.id), bad7 = seven.filter((id) => { const gun = 'm4a1', r = G.buildGun(gun, { sight: id }, { lod: 0, fp: true }), u = r.userData, names = []; let glass = 0, tris = 0; r.traverse((o) => { names.push(o.name); if (o.isMesh && Array.isArray(o.material) && o.geometry.groups.length === 2) { glass += o.geometry.groups[1].count / 3; tris += o.geometry.groups[0].count / 3; } });
    return !(u.reticle && glass >= 2 && tris > 60 && !names.some((n) => /^att_/.test(n)) && !G.guns.hasFile('att', id)); });
  ok(`the variants with no file yet are stand-in housings, each with a window (${seven.join(', ')})`, seven.length === 10 - list.att.filter((id) => A.ATT[id] && A.ATT[id].type).length && !bad7.length, bad7.join(' '));
  const kinds = new Set(A.ATTACHMENTS.filter((a) => a.type).map((a) => G.RETICLE_KIND[a.id]));
  ok('every sight has a reticle kind of its own to draw', A.ATTACHMENTS.filter((a) => a.slot === 'sight').every((a) => Number.isInteger(G.RETICLE_KIND[a.id])) && kinds.size >= 3, [...kinds].join()); }
// the sights rebuilt in run 6 (tools/weapons/sights.py): real glass, drawn with the game's sight-glass material
{ const sc = D.att.scope3, box = (d, n) => d.J.accessors[d.J.meshes[d.nodes[n].mesh].primitives[0].attributes.POSITION], eye = sc && sc.nodes.ap_eye.translation, zr = sc ? box(sc, 'reticle').max[2] : 0, len = sc ? box(sc, 'scope3_lod0').max[2] - box(sc, 'scope3_lod0').min[2] : 0;
  ok('scope3: a riflescope 30 to 36 cm long with coated glass at both ends, the eye 7 to 9 cm behind the rear lens', !!sc && !!sc.nodes.glass_front && !!sc.nodes.glass_rear && len > 0.3 && len < 0.36 && eye[2] - zr > 0.07 && eye[2] - zr < 0.09 && box(sc, 'glass_rear').max[2] < zr, len.toFixed(3));
  const g = []; G.buildGun('m4a1', { sight: 'scope3' }, { lod: 0, fp: true }).traverse((o) => { if (/^glass/.test(o.name)) g.push(o); }); const g3 = []; G.buildGun('m4a1', { sight: 'scope3' }, { lod: 0 }).traverse((o) => { if (/^glass/.test(o.name)) g3.push(o); });
  ok('a file\'s glass is drawn with the sight-glass material (see-through, no depth written, before the reticle), in first and third person', g.length === 2 && g3.length === 2 && [...g, ...g3].every((o) => o.material.name === 'sightglass' && o.material.transparent && !o.material.depthWrite && o.renderOrder === 5 && o.material.opacity <= 0.6));
  ok('scope shadow: every lens reticle shares the one eye-offset uniform, centred until the view moves it', G.reticleMaterial(11, 'red', true).uniforms.uEye === G.scopeEye && G.reticleMaterial(10, 'red', true).uniforms.uEye === G.scopeEye && G.scopeEye.value.x === 0 && G.scopeEye.value.y === 0); }
{ const r = G.buildGun('usp45', { sight: 'reflex_a', under: 'laser', muzzle: 'supp' }, { lod: 0, fp: true }), names = []; r.traverse((o) => names.push(o.name));
  const m = []; G.buildGun('m4a1', { under: 'laser', muzzle: 'supp' }, { lod: 0 }).traverse((o) => m.push(o.name));
  ok('a pistol takes the pistol-sized files of the parts a rifle also takes', ['att_reflex_a', 'p_reflex_a_lod0', 'att_laser', 'p_laser_lod0', 'att_supp', 'p_supp_lod0'].every((n) => names.includes(n)) && !names.includes('laser_lod0') && m.includes('laser_lod0') && m.includes('supp_lod0') && !m.includes('p_laser_lod0') && !!r.userData.reticle && !!r.userData.beam, names.join(' ')); }

{ const badScene = sceneOf(D.att.vgrip); badScene.traverse((o) => { if (o.isMesh) Object.defineProperty(o, 'geometry', { get() { throw new Error('made to fail'); } }); }); G.guns.adopt('att', 'vgrip', badScene);
  const warn = console.warn; let said = 0, r = null, threw = ''; console.warn = () => said++; try { r = G.buildGun('m4a1', { under: 'vgrip' }, { lod: 0 }); } catch (e) { threw = e.message; } console.warn = warn;
  const names = []; if (r) r.traverse((o) => names.push(o.name));
  ok('a file the code cannot use: the stand-in is drawn instead, with one warning, and the gun is still built', !!r && !threw && said === 1 && !G.guns.hasFile('att', 'vgrip') && !names.includes('att_vgrip') && G.guns.hasFile('guns', 'm4a1') && names.includes('m4a1_lod0'), threw || names.join(' ')); }
{ G.guns.setMerge(false); const a = []; G.buildGun('aug', { sight: 'holo_a', muzzle: 'supp' }, { lod: 1 }).traverse((o) => a.push(o.name)); G.guns.setMerge(true); const b = []; G.buildGun('aug', { sight: 'holo_a', muzzle: 'supp' }, { lod: 1 }).traverse((o) => b.push(o.name));
  ok('guns.setMerge(false) puts every part back as its own mesh (for measuring)', a.includes('att_holo_a') && a.includes('supp_lod1') && !b.includes('att_holo_a') && b.includes('aug_lod1'), a.join(' ') + ' / ' + b.join(' ')); }
const bad = out.filter((r) => !r[1]);
for (const r of out) console.log(`${r[1] ? 'pass' : 'FAIL'}  ${r[0]}${r[2] && !r[1] ? '  [' + r[2] + ']' : ''}`);
if (process.argv.includes('--table')) { console.log('\nfile | triangles near / mid / far | texture px | bytes | small texture px | small bytes'); let a = 0, b = 0; for (const t of table) { console.log(t.join(' | ')); a += t[3]; b += t[5]; } console.log(`all files: ${a} bytes, small copies ${b} bytes`); }
console.log(`\n${out.length - bad.length} of ${out.length} checks pass`);
process.exit(bad.length ? 1 : 0);
