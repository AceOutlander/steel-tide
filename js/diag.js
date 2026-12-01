// The ?diag page: what this device and browser can do, what the game chose, and whether it can actually draw. Opened by
// js/boot.js when the address has ?diag, with or without the game having started (it is most useful when it has not).
// No passcode, and nothing private: no save contents, no account, no location. "Copy report" puts the text on the
// clipboard so it can be pasted into a message. The limits tested here are the ones the game relies on: see the
// "Mobile performance" section of CLAUDE.md.
import { VERSION, QUALITY } from './core/config.js';
import { save } from './core/save.js';
import { loading } from './core/loading.js';
import { device, guard, assetTier, wantedPreset } from './gfx/perf.js';
import { SCRIPT_COUNT } from './boot.js';

const rows = []; // [status ('PASS' | 'FAIL' | 'INFO' | 'WARN'), section, name, value]
const add = (st, sec, name, val) => rows.push([st, sec, name, String(val)]);
const mm = (q) => { try { return matchMedia(q).matches; } catch { return false; } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function deviceRows() {
  const n = navigator, S = 'Device';
  add('INFO', S, 'Game version', VERSION);
  add('INFO', S, 'Browser', n.userAgent);
  add('INFO', S, 'Screen', `${screen.width} x ${screen.height} CSS px, window ${innerWidth} x ${innerHeight}, pixel ratio ${devicePixelRatio}`);
  add('INFO', S, 'Orientation', (screen.orientation && screen.orientation.type) || (innerWidth >= innerHeight ? 'landscape' : 'portrait'));
  add('INFO', S, 'Touch', `${n.maxTouchPoints || 0} points; main pointer ${mm('(pointer: coarse)') ? 'coarse (finger)' : mm('(pointer: fine)') ? 'fine (mouse)' : 'none'}; hover ${mm('(hover: hover)') ? 'yes' : 'no'}`);
  add('INFO', S, 'Processor and memory', `${n.hardwareConcurrency || '?'} cores, ${n.deviceMemory ? n.deviceMemory + ' GB (as the browser reports it)' : 'memory not reported'}`);
  add('INFO', S, 'Seen as', `${device.mobile ? 'phone or tablet' : 'PC'}${device.ios ? ', iOS' : ''}${device.android ? ', Android' : ''}${device.standalone ? ', started from the home screen' : ''}${device.signals.forced ? ' (forced by the address)' : ''}`);
}

// raw WebGL checks on a small context of their own, so the game's renderer is not disturbed
function glRows() {
  const S = 'WebGL', c = document.createElement('canvas'); c.width = c.height = 16;
  let gl = null; try { gl = c.getContext('webgl2', { antialias: false }); } catch { /* ignore */ }
  if (!gl) { add('FAIL', S, 'WebGL 2', 'not available: the game cannot draw'); return; }
  add('PASS', S, 'WebGL 2', gl.getParameter(gl.VERSION) + ' / ' + gl.getParameter(gl.SHADING_LANGUAGE_VERSION));
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  add('INFO', S, 'Graphics chip', (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) + ' (' + (dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)) + ')');
  const lim = (name, p, need, why) => { const v = gl.getParameter(p), n = typeof v === 'number' ? v : Math.min(v[0], v[1]); add(n >= need ? 'PASS' : 'FAIL', S, name, `${typeof v === 'number' ? v : v[0] + ' x ' + v[1]} (needs ${need}: ${why})`); return n; };
  lim('Largest texture', gl.MAX_TEXTURE_SIZE, 2048, 'skin atlases on Low and above; 256 to 512 on Mobile');
  lim('Largest cube texture', gl.MAX_CUBE_MAP_TEXTURE_SIZE, 256, 'the sky cube');
  lim('Largest render buffer', gl.MAX_RENDERBUFFER_SIZE, 2048, 'the screen picture');
  lim('Largest viewport', gl.MAX_VIEWPORT_DIMS, 2048, 'the screen picture');
  lim('Fragment uniform vectors', gl.MAX_FRAGMENT_UNIFORM_VECTORS, 224, 'the sea shader uses about 110');
  lim('Vertex uniform vectors', gl.MAX_VERTEX_UNIFORM_VECTORS, 256, 'lit, skinned models');
  lim('Varying vectors', gl.MAX_VARYING_VECTORS, 15, 'lit materials with normal maps');
  lim('Vertex attributes', gl.MAX_VERTEX_ATTRIBS, 16, 'skinned, instanced models');
  lim('Texture units (fragment)', gl.MAX_TEXTURE_IMAGE_UNITS, 16, 'a lit material with all its maps');
  lim('Texture units (vertex)', gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS, 4, 'bone textures for the people');
  const ps = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE); add(ps[1] >= 256 ? 'PASS' : 'WARN', S, 'Largest point sprite', `${ps[1]} px (smoke and fire up close want up to 900; smaller only makes near puffs smaller)`);
  add('INFO', S, 'Anti-aliasing samples', gl.getParameter(gl.MAX_SAMPLES));
  const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT); add(hp && hp.precision >= 23 ? 'PASS' : 'FAIL', S, 'highp float in fragment shaders', hp ? `${hp.precision} bits (the sea is computed from world positions: it needs 23)` : 'none');
  const mp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.MEDIUM_FLOAT); add('INFO', S, 'mediump float', mp ? mp.precision + ' bits' : '?');
  // extensions
  const ext = (n) => !!gl.getExtension(n), hf = ext('EXT_color_buffer_half_float'), ff = ext('EXT_color_buffer_float');
  add(hf || ff ? 'PASS' : 'FAIL', S, 'Drawing into half-float pictures', `EXT_color_buffer_half_float ${hf ? 'yes' : 'no'}, EXT_color_buffer_float ${ff ? 'yes' : 'no'} (sky cube, reflections; without it they are 8-bit and High / Ultra effects are off)`);
  for (const [n, why] of [['EXT_texture_filter_anisotropic', 'sharper decks at a slant; optional'], ['OES_texture_float_linear', 'not used'], ['EXT_float_blend', 'not used'], ['KHR_parallel_shader_compile', 'optional'], ['WEBGL_lose_context', 'only for tests'], ['WEBGL_debug_renderer_info', 'names the chip; optional']]) add('INFO', S, n, (ext(n) ? 'yes' : 'no') + ' (' + why + ')');
  // do the formats really work? (an extension being listed is not proof)
  const fbTest = (name, make, need) => { let ok = false, note = ''; try { while (gl.getError()) { /* clear */ } const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); make(); const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER), err = gl.getError(); ok = st === gl.FRAMEBUFFER_COMPLETE && err === gl.NO_ERROR; note = ok ? 'works' : `status 0x${st.toString(16)}, error 0x${err.toString(16)}`; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); } catch (e) { note = e.message; } add(ok ? 'PASS' : need ? 'FAIL' : 'WARN', S, name, note); return ok; };
  fbTest('Half-float picture, smooth-filtered (reflection map)', () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 64, 64, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); }, true);
  fbTest('Half-float cube with mipmaps (sky cube)', () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA16F, 64, 64, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X, t, 0); }, true);
  fbTest('Anti-aliased half-float picture (High / Ultra effects only)', () => { const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), gl.RGBA16F, 64, 64); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); }, false);
  fbTest('Depth picture (shadows: Medium and above only)', () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 64, 64, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); const c0 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, c0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c0, 0); }, false);
  { let ok = false; try { while (gl.getError()) { /* clear */ } const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 8, 8, 0, gl.RGBA, gl.FLOAT, new Float32Array(256)); ok = gl.getError() === gl.NO_ERROR; } catch { /* ignore */ } add(ok ? 'PASS' : 'FAIL', S, 'Float data texture (the people\'s bones)', ok ? 'works' : 'refused'); }
  const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); // give the test context back
}

async function featureRows() {
  const S = 'Browser';
  add(typeof WebAssembly === 'object' ? 'PASS' : 'WARN', S, 'WebAssembly', typeof WebAssembly === 'object' ? 'yes (model decoder)' : 'no: the slower JavaScript decoder is used');
  add(typeof createImageBitmap === 'function' ? 'PASS' : 'WARN', S, 'createImageBitmap', typeof createImageBitmap === 'function' ? 'yes' : 'no: plain images are used instead');
  add('INFO', S, 'OffscreenCanvas', (typeof OffscreenCanvas === 'function' ? 'yes' : 'no') + ' (not used)');
  { // WebP: every people and cosmetics texture is one
    const ok = await new Promise((r) => { const im = new Image(); im.onload = () => r(im.width > 0 && im.height > 0); im.onerror = () => r(false); im.src = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA=='; setTimeout(() => r(false), 3000); });
    add(ok ? 'PASS' : 'FAIL', S, 'WebP pictures', ok ? 'decoded' : 'not decoded: people and uniforms fall back to the simple built-in look');
  }
  { // a worker made from a Blob (how the model decoder runs)
    const ok = await new Promise((r) => { try { const u = URL.createObjectURL(new Blob(['postMessage(1)'], { type: 'text/javascript' })), w = new Worker(u); w.onmessage = () => { w.terminate(); URL.revokeObjectURL(u); r(true); }; w.onerror = () => r(false); setTimeout(() => r(false), 3000); } catch { r(false); } });
    add(ok ? 'PASS' : 'FAIL', S, 'Background worker from a Blob', ok ? 'works (model decoder)' : 'refused: Blender-built helmets and uniforms cannot load');
  }
  { let ok = false, note = ''; try { const c = document.createElement('canvas'); c.width = 2048; c.height = 1536; const x = c.getContext('2d'); x.fillStyle = '#123456'; x.fillRect(0, 0, 4, 4); const d = x.getImageData(0, 0, 1, 1).data; ok = d[0] === 0x12 && d[2] === 0x56; c.width = c.height = 0; } catch (e) { note = e.message; } add(ok ? 'PASS' : 'FAIL', S, '2D canvas 2048 x 1536 (texture painting)', ok ? 'works' : 'blank ' + note); }
  { let ok = false; try { localStorage.setItem('steelTide.diag', '1'); ok = localStorage.getItem('steelTide.diag') === '1'; localStorage.removeItem('steelTide.diag'); } catch { /* ignore */ } add(ok ? 'PASS' : 'WARN', S, 'Saving (localStorage)', ok ? 'works' : 'blocked: progress and settings are not kept'); }
  const AC = window.AudioContext || window.webkitAudioContext; add(AC ? 'PASS' : 'WARN', S, 'Sound (Web Audio)', AC ? 'available (starts on the first touch)' : 'not available');
  const fs = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen; add('INFO', S, 'Full screen', fs ? 'the browser allows it' : 'not offered by this browser (iPhone: use Add to Home Screen)');
  add('INFO', S, 'Home screen', device.standalone ? 'running from the home screen' : 'running in a browser tab; hint state: ' + ((() => { try { return localStorage.getItem('steelTide.a2hs'); } catch { return '?'; } })() || 'not yet shown or closed'));
}

function gameRows(st) {
  const S = 'Game', s = save.settings;
  if (!st) { add('FAIL', S, 'Started', 'no' + (loading.error ? ': ' + loading.error.split('\n').slice(0, 3).join(' | ') : ' (still loading, or the page was stopped)')); }
  else add('PASS', S, 'Started', `yes, in ${(loading.times.ready / 1000).toFixed(1)} s (files ${loading.times.files} ms, renderer ${loading.times.gfx - loading.times.files} ms, models ${loading.times.models - loading.times.world} ms)`);
  const g = st && st.gfx;
  add('INFO', S, 'Graphics settings', `quality "${s.quality}", Fast Graphics ${s.fast ? 'on' : 'off'}, render resolution ${Math.round((s.resScale || 1) * 100)}%, auto-adjust ${s.autoQuality !== false ? 'on' : 'off'}`);
  if (g && g.renderer) {
    const cv = g.renderer.domElement, q = g.q;
    add('INFO', S, 'Preset drawn', `${QUALITY[g.qName].label} (asked for: ${QUALITY[wantedPreset(g.auto)].label}; PC guess from the chip: ${g.auto}); guard notch ${guard.level}${guard.enabled ? '' : ' (guard off)'}`);
    add(cv.width > 0 && cv.height > 0 ? 'PASS' : 'FAIL', S, 'Picture drawn', `${cv.width} x ${cv.height} px (${(g.pr || 0).toFixed(2)} per CSS pixel); textures ${g._tex} px base; shadows ${q.shadows || 'off'}; effects ${g.postOn() ? 'on' : 'off'}; simple water ${q.simpleWater ? 'yes' : 'no'}`);
    add(g.lostCount ? 'WARN' : 'PASS', S, 'Graphics context', g.lost ? 'LOST right now' : g.lostCount ? `lost and restored ${g.lostCount} time(s)` : 'never lost');
    add(g.caps.halfFloatTarget ? 'PASS' : 'WARN', S, 'Half-float pictures in the game', g.caps.halfFloatTarget ? 'in use' : '8-bit fallback in use');
    const inf = g.renderer.info; add('INFO', S, 'Last frame', `${inf.render.calls} draw calls, ${inf.render.triangles} triangles; ${inf.memory.textures} textures and ${inf.memory.geometries} models on the chip; ${st.app ? Math.round(st.app.fps) + ' frames a second' : ''}`);
  }
  add('INFO', S, 'Files used', `${assetTier() === 'm' ? 'small (mobile) people and cosmetics' : 'full-size people and cosmetics'}; ${(loading.bytes[1] / 1048576).toFixed(2)} MB waited for at start-up`);
  let js = 0; try { js = performance.getEntriesByType('resource').filter((e) => /\.js(\?|$)/.test(e.name)).length; } catch { /* ignore */ }
  add('INFO', S, 'Script files', `${js} loaded (the loading bar counts to ${SCRIPT_COUNT})`);
  if (loading.models) add('INFO', S, 'Slowest models to build', Object.entries(loading.models).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${v} ms`).join(', '));
  const errs = window.__steelTideErrors || []; add(errs.length ? 'FAIL' : 'PASS', S, 'Errors since the page opened', errs.length ? errs.join(' | ') : 'none');
}

// Draws the sea, a ship and a person into small off-screen pictures with the game's own renderer and counts the pixels
// that came out. Returns the pictures (as canvases) for the panel.
async function selfTest(st) {
  const S = 'Render test', pics = [];
  if (!st || !st.gfx || !st.gfx.renderer) { add('FAIL', S, 'Render test', 'not run: the game did not start'); return pics; }
  const g = st.gfx, r = g.renderer;
  if (g.lost) { add('FAIL', S, 'Render test', 'not run: the graphics context is lost'); return pics; }
  try {
    const THREE = st.THREE, [{ BUILDERS }, human] = await Promise.all([import('./sim/factory.js'), import('./units/human.js')]);
    const W = 256, H = 144, rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true }), buf = new Uint8Array(W * H * 4);
    const cam = new THREE.PerspectiveCamera(50, W / H, 0.5, 20000);
    const shoot = (name, scene, okShare, what) => {
      r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, buf); r.setRenderTarget(null);
      let lit = 0, sr = 0, sg = 0, sb = 0, mono = true; const r0 = buf[0], g0 = buf[1], b0 = buf[2];
      for (let i = 0; i < buf.length; i += 4) { const a = buf[i], b = buf[i + 1], c = buf[i + 2]; if (a + b + c > 6) { lit++; sr += a; sg += b; sb += c; } if (mono && (Math.abs(a - r0) > 3 || Math.abs(b - g0) > 3 || Math.abs(c - b0) > 3)) mono = false; }
      const share = lit / (W * H), ok = share >= okShare && !mono;
      add(ok ? 'PASS' : 'FAIL', S, name, `${Math.round(share * 100)}% of pixels drawn${lit ? `, average colour rgb(${Math.round(sr / lit)}, ${Math.round(sg / lit)}, ${Math.round(sb / lit)})` : ''}${mono ? ', one flat colour' : ''} (${what})`);
      const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H);
      for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
      for (let i = 0; i < im.data.length; i += 4) { for (let k = 0; k < 3; k++) im.data[i + k] = Math.round(255 * Math.pow(im.data[i + k] / 255, 1 / 2.2)); im.data[i + 3] = 255; } // (the picture is linear light: brightened for the eye)
      x.putImageData(im, 0, 0); c.title = name; pics.push(c);
    };
    // 1. the sea and the sky: the game's own scene from a point over open water, far from the fleets
    { cam.position.set(4000, 14, 300); cam.lookAt(4400, 0, 320); cam.updateMatrixWorld(); const keepFar = cam.far; cam.far = g.camera.far; cam.updateProjectionMatrix();
      const om = st.world && g.scene.children.find((o) => o.isMesh && o.material && o.material.isShaderMaterial && o.material.uniforms && o.material.uniforms.uWave), op = om ? om.position.clone() : null;
      if (om) { const c = 5; om.position.set(Math.round(cam.position.x / c) * c, 0, Math.round(cam.position.z / c) * c); om.updateMatrixWorld(); }
      shoot('Sea and sky', g.scene, 0.85, 'the whole picture should be filled');
      if (om) { om.position.copy(op); om.updateMatrixWorld(); } cam.far = keepFar; cam.updateProjectionMatrix(); }
    // 2 and 3. a ship and a person, each alone on black with the game's light
    const sc = new THREE.Scene(); sc.environment = g.scene.environment; sc.environmentIntensity = g.scene.environmentIntensity;
    const sun = new THREE.DirectionalLight(0xfff1dc, 3.6); sun.position.copy(g.sunDir).multiplyScalar(100); sc.add(sun, new THREE.HemisphereLight(0xbcd6f0, 0x26384a, 0.75));
    const ship = BUILDERS.patrol('aethia', 0); sc.add(ship);
    { const b = new THREE.Box3().setFromObject(ship), c = b.getCenter(new THREE.Vector3()), size = b.getSize(new THREE.Vector3()).length(); cam.position.set(c.x + size * 0.75, c.y + size * 0.3, c.z + size * 0.55); cam.lookAt(c); cam.updateMatrixWorld(); }
    shoot('A ship (patrol boat)', sc, 0.04, 'the ship on black');
    sc.remove(ship);
    const man = human.buildSoldier('aethia', { role: 'marine' }); sc.add(man); try { human.animateSoldier(man, 'stand', 1, 0, 0); } catch { /* the bind pose will do */ } man.updateMatrixWorld(true);
    cam.position.set(1.6, 1.25, 2.6); cam.lookAt(0, 0.95, 0); cam.updateMatrixWorld();
    shoot('A person (marine)', sc, 0.03, 'the figure on black');
    sc.remove(man); rt.dispose();
    // 4. the real screen: one frame, then the middle pixel straight from the canvas
    { const gl = r.getContext(), px = new Uint8Array(4); g.render(); gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      add(px[0] + px[1] + px[2] > 12 ? 'PASS' : 'FAIL', S, 'The screen itself', `a pixel in the lower half reads rgb(${px[0]}, ${px[1]}, ${px[2]}) straight after a frame`); }
  } catch (e) { add('FAIL', S, 'Render test', 'stopped: ' + e.message); try { r.setRenderTarget(null); } catch { /* ignore */ } }
  return pics;
}

const report = () => { let sec = '', out = `Steel Tide device report (${VERSION})\n`; for (const [st, s, n, v] of rows) { if (s !== sec) { sec = s; out += `\n== ${s} ==\n`; } out += `${st.padEnd(4)}  ${n}: ${v}\n`; } const f = rows.filter((r) => r[0] === 'FAIL').length; return out + `\n${f ? f + ' check(s) FAILED' : 'No failed checks'}.\n`; };

function panel() {
  let el = document.getElementById('diag'); if (el) el.remove();
  el = document.createElement('div'); el.id = 'diag';
  el.style.cssText = 'position:fixed;inset:0;z-index:1000;overflow:auto;-webkit-overflow-scrolling:touch;background:rgba(6,16,26,.96);color:#e8f1f7;font:13px/1.45 "Segoe UI",Roboto,Arial,sans-serif;padding:calc(env(safe-area-inset-top,0px) + 12px) calc(env(safe-area-inset-right,0px) + 14px) 40px calc(env(safe-area-inset-left,0px) + 14px);box-sizing:border-box;user-select:text;-webkit-user-select:text;touch-action:pan-y';
  document.body.appendChild(el); return el;
}
function draw(el, pics, busy) {
  const col = { PASS: '#5fe07a', FAIL: '#ff5b4d', WARN: '#ffc24a', INFO: '#9fb4c4' }, esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const fails = rows.filter((r) => r[0] === 'FAIL').length, btn = 'min-height:44px;padding:0 16px;border-radius:6px;font:inherit;font-weight:600;cursor:pointer;';
  let h = `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:8px"><b style="font-size:17px;letter-spacing:.08em">STEEL TIDE: DEVICE REPORT</b>` +
    `<span style="color:${busy ? col.WARN : fails ? col.FAIL : col.PASS};font-weight:600">${busy ? 'Checking…' : fails ? fails + ' failed' : 'All checks passed'}</span><span style="flex:1"></span>` +
    `<button id="diag-copy" style="${btn}background:#5aa9ff;color:#06101a;border:0">Copy report</button><button id="diag-close" style="${btn}background:transparent;color:#e8f1f7;border:1px solid #5d7183">Close</button></div><div id="diag-pics" style="display:flex;flex-wrap:wrap;gap:8px;margin:6px 0"></div>`;
  let sec = ''; h += '<table style="border-collapse:collapse;width:100%">';
  for (const [st, s, n, v] of rows) { if (s !== sec) { sec = s; h += `<tr><td colspan="3" style="padding:10px 0 3px;color:#5aa9ff;font-weight:700;letter-spacing:.1em;text-transform:uppercase">${esc(s)}</td></tr>`; }
    h += `<tr style="border-top:1px solid rgba(160,200,230,.12)"><td style="color:${col[st]};font-weight:700;padding:3px 10px 3px 0;vertical-align:top;white-space:nowrap">${st}</td><td style="padding:3px 10px 3px 0;vertical-align:top;min-width:9em">${esc(n)}</td><td style="padding:3px 0;color:#c9d6df;word-break:break-word">${esc(v)}</td></tr>`; }
  el.innerHTML = h + '</table>';
  const box = el.querySelector('#diag-pics'); for (const p of pics) { p.style.cssText = 'width:192px;height:108px;border:1px solid #33475a;border-radius:4px;background:#000'; box.appendChild(p); }
  el.querySelector('#diag-close').onclick = () => el.remove();
  el.querySelector('#diag-copy').onclick = async (e) => {
    const text = report(); let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { /* older browsers: a selected text box */ }
    if (!ok) { const ta = document.createElement('textarea'); ta.value = text; ta.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:40%;z-index:1001;font:12px monospace'; document.body.appendChild(ta); ta.focus(); ta.select(); try { ok = document.execCommand('copy'); } catch { /* ignore */ } if (ok) ta.remove(); else ta.setSelectionRange(0, text.length); }
    e.target.textContent = ok ? 'Copied' : 'Select all and copy';
  };
}

export const diag = { rows, report, done: false };
export async function openDiag() {
  window.__steelTideDiag = diag; rows.length = 0; diag.done = false;
  const el = panel();
  deviceRows(); glRows(); draw(el, [], true);
  await featureRows(); draw(el, [], true);
  // wait for the game to be up (or to have failed): at most 90 seconds
  for (let i = 0; i < 360 && !loading.done && !loading.error && !window.__steelTideBlocked; i++) await wait(250);
  await wait(300);
  const st = loading.done && !loading.error ? window.__steelTide : null;
  gameRows(st); const pics = await selfTest(st);
  diag.done = true; draw(el, pics, false);
  return diag;
}
