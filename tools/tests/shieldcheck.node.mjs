// Runs the config half of shieldcheck.js under Node: `node tools/tests/shieldcheck.node.mjs`.
// (js/core/arsenal.js imports nothing, so no import map is needed. The battle half, `run()`, needs the game: see shieldcheck.js.)
const { config } = await import('./shieldcheck.js');
const out = config(), bad = out.filter((r) => r[1] !== 'pass');
for (const r of out) console.log(`${r[1] === 'pass' ? 'pass' : 'FAIL'}  ${r[0]}${r[2] ? '  [' + r[2] + ']' : ''}`);
console.log(`\n${out.length - bad.length} of ${out.length} checks pass`);
process.exit(bad.length ? 1 : 0);
