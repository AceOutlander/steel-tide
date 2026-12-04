// Hands run 3: writes the firing hand's grip point into each gun file's ap_grip_r node (assets/weapons/<id>.glb and the phone
// copy in assets/weapons/m/), without rebuilding the model: only the node's translation and extras change.
//   node tools/weapons/gripnodes.node.mjs            (through the x.cmd wrapper: node <absolute path>)
// The same numbers are in each gun's Blender script (tools/weapons/<id>.py NODES 'ap_grip_r'), so a rebuild gives the same node.
//
// ap_grip_r (docs/WEAPONS.md): in the gun's frame (x right, y up, -z toward the muzzle), metres. Its POSITION is the right
// wrist when the hand holds the pistol grip: js/units/v2/guns.js reads it as the gun's wristR. It carries no rotation (the files
// keep every node unturned, tools/tests/gunfiles.node.mjs): the hand's turn on the grip stays typed (fpview.js QGRIP_R for long
// guns, the pistols' `hand` in guns.js MODELS). extras.grip = 1 marks a fitted point: a file without it keeps the typed numbers.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const GRIP_R = {
  m4a1: { pos: [0.031, -0.085, 0.108] },
  aug: { pos: [0.031, -0.085, 0.103] },
  mp5: { pos: [0.031, -0.085, 0.108] },
  mpx: { pos: [0.031, -0.085, 0.108] },
  tec9: { pos: [0.031, -0.048, 0.118] },
  usp45: { pos: [0.031, -0.042, 0.116] },
  glock17: { pos: [0.031, -0.042, 0.118] },
  mac11: { pos: [0.031, -0.042, 0.122] },
};
function patch(file, g) {
  const b = fs.readFileSync(file); if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(file + ': not a GLB');
  const jl = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + jl).toString('utf8').replace(/[\s\0]+$/, '')), rest = b.slice(20 + jl);
  const n = (json.nodes || []).find((x) => x.name === 'ap_grip_r'); if (!n) throw new Error(file + ': no ap_grip_r node');
  if ((json.nodes || []).some((x) => (x.children || []).includes(json.nodes.indexOf(n)))) throw new Error(file + ': ap_grip_r is not at the root');
  n.translation = g.pos; delete n.rotation; n.extras = { ...(n.extras || {}), grip: 1 };
  let s = Buffer.from(JSON.stringify(json), 'utf8'); const pad = (4 - (s.length % 4)) % 4; s = Buffer.concat([s, Buffer.alloc(pad, 0x20)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + s.length + rest.length, 8); head.writeUInt32LE(s.length, 12); head.writeUInt32LE(0x4e4f534a, 16);
  fs.writeFileSync(file, Buffer.concat([head, s, rest])); return fs.statSync(file).size;
}
for (const [id, g] of Object.entries(GRIP_R)) for (const dir of ['', 'm']) {
  const f = path.join(ROOT, 'assets', 'weapons', dir, id + '.glb'); if (!fs.existsSync(f)) continue;
  console.log(path.relative(ROOT, f), patch(f, g), 'bytes');
}
