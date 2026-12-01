// Runs namecheck.js under Node: `node tools/tests/namecheck.node.mjs`. The game names its 3D library through the page's
// import map ("three"); this points that name at the copy in vendor/ so the same modules load outside a browser.
import { registerHooks } from 'node:module';

const three = new URL('../../vendor/three/three.module.min.js', import.meta.url).href;
registerHooks({ resolve(spec, ctx, next) { return spec === 'three' ? { url: three, shortCircuit: true } : next(spec, ctx); } });
await import('./namecheck.js');
