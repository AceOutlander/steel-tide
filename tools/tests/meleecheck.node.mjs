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
const bad = out.filter((r) => r[1] !== 'pass');
for (const r of out) console.log(`${r[1] === 'pass' ? 'pass' : 'FAIL'}  ${r[0]}${r[2] ? '  [' + r[2] + ']' : ''}`);
console.log(`\n${out.length - bad.length} of ${out.length} checks pass`);
process.exit(bad.length ? 1 : 0);
