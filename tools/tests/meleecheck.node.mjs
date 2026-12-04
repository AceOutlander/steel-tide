// Runs the config half of meleecheck.js under Node, then reads the melee model files themselves:
//   node tools/tests/meleecheck.node.mjs
// (js/core/arsenal.js and js/sim/v2/meleeanim.js import nothing, so no import map is needed. The battle half, `run()`, and
// the Armory half, `armory()`, need the game: see meleecheck.js.)
// The files: every weapon assets/weapons/index.json lists under "melee" must be there, full size and small (m/), and hold
// the nodes docs/WEAPONS.md promises: three detail levels; the Butterfly Knife's `blade`, `handle_safe`, `handle_bite` and
// `latch`, each on its own pin; the Karambit's `ap_ring`. Only the file's JSON part is read (the meshes are Draco data).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { config } = await import('./meleecheck.js');
const out = config(), ok = (name, pass, detail = '') => out.push([name, pass ? 'pass' : 'FAIL', String(detail)]);
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), W = path.join(repo, 'assets', 'weapons');
const glb = (file) => { const b = fs.readFileSync(file), n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n).toString('utf8')), bytes: b.length }; };
const list = (JSON.parse(fs.readFileSync(path.join(W, 'index.json'), 'utf8')).melee) || [];
if (!list.length) console.log('(no melee model files are listed in assets/weapons/index.json yet: the stand-ins are drawn)');
else {
  ok('the five built weapons have model files listed', ['navyknife', 'machete', 'hatchet', 'karambit', 'butterfly'].every((id) => list.includes(id)) && !list.includes('excalibur'), list.join());
  const sizes = [];
  for (const id of list) {
    const full = path.join(W, 'melee', id + '.glb'), small = path.join(W, 'm', 'melee', id + '.glb');
    if (!fs.existsSync(full) || !fs.existsSync(small)) { ok(`${id}: the file and its small copy are there`, false, `${fs.existsSync(full)}, ${fs.existsSync(small)}`); continue; }
    const G = glb(full), g = glb(small), names = G.json.nodes.map((n) => n.name), has = (n) => names.includes(n), node = (n) => G.json.nodes.find((x) => x.name === n);
    sizes.push(`${id} ${Math.round(G.bytes / 1024)} KB (${Math.round(g.bytes / 1024)} KB small)`);
    ok(`${id}: under 400 KB, the small copy smaller, with the same nodes`, G.bytes < 400e3 && g.bytes < G.bytes && g.json.nodes.map((n) => n.name).sort().join() === names.slice().sort().join(), `${G.bytes}, ${g.bytes}`);
    if (id === 'butterfly') {
      const parts = ['blade', 'handle_safe', 'handle_bite', 'latch'], lods = parts.flatMap((p) => [0, 1, 2].map((l) => `${p}_lod${l}`)).filter((n) => !has(n));
      ok('butterfly: the nodes blade, handle_safe, handle_bite and latch exist, each with three detail levels', parts.every(has) && !lods.length, lods.join() || names.join());
      const at = (n) => node(n).translation || [0, 0, 0], bl = at('blade'), hs = at('handle_safe'), hb = at('handle_bite'), la = at('latch');
      ok('butterfly: the blade and the safe handle share the safe pin; the bite handle has its own pin beside it; the latch is at the far end', Math.hypot(bl[0] - hs[0], bl[1] - hs[1], bl[2] - hs[2]) < 1e-4 && Math.abs(hb[2] - hs[2]) < 1e-4 && Math.abs(hb[1] - hs[1]) > 0.006 && Math.abs(hb[1] - hs[1]) < 0.02 && la[2] - hb[2] > 0.08,
        `safe pin ${hs.map((v) => v.toFixed(4))}, bite pin ${hb.map((v) => v.toFixed(4))}, latch ${la.map((v) => v.toFixed(4))}`);
      const kids = (n) => (node(n).children || []).map((i) => G.json.nodes[i].name);
      ok('butterfly: each part\'s meshes hang on its own node (so they turn about its pin)', parts.every((p) => [0, 1, 2].every((l) => kids(p).includes(`${p}_lod${l}`))), parts.map((p) => kids(p).length).join());
    } else {
      const lods = [0, 1, 2].map((l) => `${id}_lod${l}`).filter((n) => !has(n)); ok(`${id}: three detail levels`, !lods.length, lods.join() || '');
      if (id === 'karambit') {
        const r = node('ap_ring'); ok('karambit: the node ap_ring exists', !!r, names.join());
        if (r) {
          const q = r.rotation || [0, 0, 0, 1], [x, y, z, w] = q, ax = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)], t = r.translation || [0, 0, 0];   // the node's Z axis
          ok('karambit: ap_ring is at the pommel, behind the grip, and its Z is the ring\'s axis (across the blade)', Math.abs(Math.abs(ax[0]) - 1) < 0.02 && t[2] > 0.04 && Math.abs(t[0]) < 1e-4, `axis ${ax.map((v) => v.toFixed(2))}, at ${t.map((v) => v.toFixed(4))}`);
          ok('karambit: ap_ring carries the ring\'s inner radius', r.extras && r.extras.r > 0.01 && r.extras.r < 0.02, JSON.stringify(r.extras || {}));
        }
      }
    }
  }
  console.log('files: ' + sizes.join(', '));
}
// ---- the first-person hands (run 7): the named poses of js/sim/v2/handposes.js and the arm file ----
{
  const HP = await import('../../js/sim/v2/handposes.js'), AR = await import('../../js/core/arsenal.js'), P = HP.HAND_POSES, names = Object.keys(P), F = ['idx', 'mid', 'rng', 'pnk'];
  const num = (a, n) => Array.isArray(a) && a.length === n && a.every((v) => Number.isFinite(v));
  const whole = names.filter((k) => !(F.every((f) => num(P[k][f], 4)) && Array.isArray(P[k].th) && P[k].th.length === 3 && P[k].th.every((t) => num(t, 3)) && Number.isFinite(P[k].cup)));
  ok('hands: every named pose gives every joint (four fingers of three joints and a spread, the thumb\'s three joints, the cup)', names.length >= 15 && !whole.length, whole.join() || names.length + ' poses');
  const reach = names.filter((k) => !F.every((f) => P[k][f].slice(0, 3).every((v) => v >= 0 && v <= 110) && Math.abs(P[k][f][3]) <= 15) || P[k].cup < 0 || P[k].cup > 20 || P[k].th.some((t, j) => t.some((v, i) => Math.abs(v) > (j === 0 && i === 1 ? 135 : 75))));
  // (the thumb's base joint swings across the palm about its own y by up to 135 degrees: the model's thumb rests pointing down along
  // the fingers (tools/people/fparms.py THUMB), so wrapping it over the fingers of a fist takes a wide swing from there; hands run 2)
  ok('hands: no joint is bent further than a hand can go', !reach.length, reach.join());
  const a = HP.handPose('fist'), cover = new Array(HP.HAND_N).fill(0); for (const k of ['index', 'fingers', 'thumb']) for (let r = 0; r < HP.PARTS[k].length; r += 2) for (let i = HP.PARTS[k][r]; i < HP.PARTS[k][r + 1]; i++) cover[i]++;
  ok('hands: a pose is ' + HP.HAND_N + ' numbers, and the index, fingers and thumb tracks own each of them once', a.length === HP.HAND_N && cover.every((n) => n === 1), cover.join(''));
  const ids = AR.MELEE.filter((m) => m.ready !== false).map((m) => m.id), noHold = ids.filter((id) => !P[HP.MELEE_HANDS[id]]);
  ok('hands: every melee weapon that can be carried has a hold of its own', ids.length === 5 && !noHold.length && new Set(ids.map((id) => HP.MELEE_HANDS[id])).size === 5, noHold.join() || ids.join());
  const g = (id, pistol, under) => HP.gunHands(id, pistol, under), sup = [g('m4a1').L, g('aug').L, g('m4a1', false, 'vgrip').L, g('m4a1', false, 'agrip').L, g('usp45', true).L];
  ok('hands: the support hand is the gun\'s own (M4A1 handguard, AUG foregrip, vertical grip, angled grip, pistol)', sup.join() === 'handguard,foregrip,vgrip,agrip,pistolSupport' && sup.every((k) => P[k]), sup.join());
  const trig = [g('m4a1'), g('usp45', true)].every((h) => P[h.R] && P[h.fire] && P[h.R].idx[1] < 20 && P[h.fire].idx[1] > 50 && JSON.stringify([P[h.R].mid, P[h.R].rng, P[h.R].pnk, P[h.R].th]) === JSON.stringify([P[h.fire].mid, P[h.fire].rng, P[h.fire].pnk, P[h.fire].th]));
  ok('hands: the index finger lies along the frame, and only it moves to the trigger', trig);
  ok('hands: both shields have a hand', !!P[HP.SHIELD_HANDS.heavy] && !!P[HP.SHIELD_HANDS.tactical]);
  const here = path.dirname(fileURLToPath(import.meta.url)), file = path.join(here, '..', '..', 'assets', 'people', 'fparms.glb'), phone = path.join(here, '..', '..', 'assets', 'people', 'm', 'fparms.glb');
  let bones = [], joints = 0; if (fs.existsSync(file)) { const b = fs.readFileSync(file), n = b.readUInt32LE(12), J = JSON.parse(b.subarray(20, 20 + n).toString('utf8')); bones = (J.nodes || []).map((x) => x.name); joints = J.skins && J.skins[0] ? J.skins[0].joints.length : 0; }
  const want = ['uarmR', 'larmR', 'handR', 'elbowR', 'tw1R', 'tw2R', 'palmR', 'th1R', 'th2R', 'th3R', ...F.flatMap((f) => [1, 2, 3].map((i) => f + i + 'R'))], missing = want.filter((k) => !bones.includes(k));
  ok('hands: the arm file has its 22 bones (elbow helper, two twist bones, palm, three a finger, the thumb\'s three), and a phone copy', joints === 22 && !missing.length && fs.existsSync(phone), missing.join() || joints + ' joints');
}
const bad = out.filter((r) => r[1] !== 'pass');
for (const r of out) console.log(`${r[1] === 'pass' ? 'pass' : 'FAIL'}  ${r[0]}${r[2] ? '  [' + r[2] + ']' : ''}`);
console.log(`\n${out.length - bad.length} of ${out.length} checks pass`);
process.exit(bad.length ? 1 : 0);
