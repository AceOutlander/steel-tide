// Runs the config half of guncheck.js under Node: `node tools/tests/guncheck.node.mjs`.
// (js/core/arsenal.js imports nothing, so no import map is needed. The battle half, `run()`, needs the game: see guncheck.js.)
const { config } = await import('./guncheck.js');
const out = config(), bad = out.filter((r) => r[1] !== 'pass');
for (const r of out) console.log(`${r[1] === 'pass' ? 'pass' : 'FAIL'}  ${r[0]}${r[2] && r[1] !== 'pass' ? '  [' + r[2] + ']' : ''}`);
console.log(`\n${out.length - bad.length} of ${out.length} checks pass`);
process.exit(bad.length ? 1 : 0);
