// Renderer, sky, lighting, environment map, post-processing and the quality presets (incl. Fast Graphics).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { QUALITY, LOOK } from '../core/config.js';
import { AtmosPass, makeFinish, makeRain } from './look.js';
import { save } from '../core/save.js';
import { initMaterials, setTextureQuality, setEnvIntensity, TEX } from './materials.js';
import { device, guard, useSave } from './perf.js';

const FOG_COLOR = new THREE.Color(0x9fbdd4);
const BASE_FOG = 0.000085;

// Optional motion blur (off unless the player turns it on): each frame is blended with the one before it.
class TrailPass extends Pass {
  constructor() {
    super(); this.amount = 0.42; this.fresh = true;
    this.a = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.b = this.a.clone();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tNew: { value: null }, tOld: { value: null }, amount: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform sampler2D tNew; uniform sampler2D tOld; uniform float amount; varying vec2 vUv; void main(){ gl_FragColor = mix(texture2D(tNew, vUv), texture2D(tOld, vUv), amount); }',
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }
  setSize(w, h) { this.a.setSize(w, h); this.b.setSize(w, h); this.fresh = true; }
  render(renderer, writeBuffer, readBuffer) {
    const u = this.mat.uniforms;
    u.tNew.value = readBuffer.texture; u.tOld.value = this.fresh ? readBuffer.texture : this.b.texture; u.amount.value = this.amount;
    renderer.setRenderTarget(this.a); this.quad.render(renderer);
    u.tNew.value = this.a.texture; u.amount.value = 0;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
    const t = this.a; this.a = this.b; this.b = t; this.fresh = false;
  }
}
const _sv = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _c = new THREE.Color();
const _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _sp = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0);

export const gfx = {
  trauma: 0, // camera shake waiting to be played (0..1): hits, explosions close by, heavy guns, hard turns
  shake(a) { if (a > 0) this.trauma = Math.min(1, this.trauma + a); },
  renderer: null, scene: null, camera: null, sun: null, hemi: null, sky: null, clouds: null, composer: null, bloom: null, renderPass: null,
  sunDir: new THREE.Vector3(), skyCube: null, q: QUALITY.medium, qName: 'medium', auto: 'medium', listeners: [], underwater: false,
  fogColor: FOG_COLOR.clone(), airFog: FOG_COLOR.clone(), sunGlint: new THREE.Color(1.0, 0.93, 0.8), base: { sunI: 3.6, hemiI: 0.75, fogMul: 1 },
  tod: 'day', rainOn: false, rain: null, finishFx: null, indoors: false, deck: null, t0: performance.now(), w: 1, h: 1, gpu: '', pr: 1, lost: false, lostCount: 0, caps: null,

  init(canvas) {
    useSave(save); // (js/gfx/perf.js reads the settings through the save from here on)
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    // what this browser's WebGL can do with the half-float pictures the sky, the reflections and the effects are drawn into
    // (iPhones: check, never assume). Without them the sky cube is drawn in 8 bits and the effects chain is never built.
    { const gl = r.getContext(), ex = (n) => !!gl.getExtension(n);
      this.caps = { halfFloatTarget: ex('EXT_color_buffer_half_float') || ex('EXT_color_buffer_float'), maxTex: r.capabilities.maxTextureSize, maxSamples: r.capabilities.maxSamples || 0 }; }
    // a phone may take the graphics context away while the page is in the background. Three.js builds its own state again
    // when it comes back; what was drawn once at start-up (the sky cube, the reflection map) is drawn again here.
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; this.lostCount++; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; try { this.disposePost(); this.buildEnvironment(); this.resize(); for (const fn of this.restoreFns) fn(); } catch (e) { console.error(e); } });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.5;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.5, 22000);
    this.scene.add(this.camera);
    this.auto = this.detectPreset();

    // sun + sky
    const elev = THREE.MathUtils.degToRad(31), az = THREE.MathUtils.degToRad(128);
    this.sunDir.set(Math.cos(elev) * Math.sin(az), Math.sin(elev), Math.cos(elev) * Math.cos(az)).normalize();
    const mkSky = () => {
      const s = new Sky(); s.scale.setScalar(400000);
      const u = s.material.uniforms; u.turbidity.value = 2.4; u.rayleigh.value = 2.3; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82; u.sunPosition.value.copy(this.sunDir);
      return s;
    };
    this.sky = mkSky(); this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.mkSky = mkSky;
    // environment: render the sky once into a cube (water reflections) and prefilter it (PBR reflections on metal and glass)
    const skyScene = new THREE.Scene(), envSky = mkSky(); skyScene.add(envSky);
    // the water's copy of the sky has no sun disc: a few pixels of sun in a small cube reflect as hard white blotches,
    // so the ocean shader draws its own sun glitter instead
    const bare = mkSky(); bare.material.fragmentShader = bare.material.fragmentShader.replace('L0 += ( vSunE * 19000.0 * Fex ) * sundisk;', '');
    const bareScene = new THREE.Scene(); bareScene.add(bare);
    this.skies = [this.sky, envSky, bare]; // (all three follow the time of day: setLook)
    const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: this.caps.halfFloatTarget ? THREE.HalfFloatType : THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cubeCam = new THREE.CubeCamera(1, 1000000, cubeRT);
    this.skyCube = cubeRT.texture;
    // (run again after a lost graphics context: the same cube is drawn into, so the sea keeps its texture object)
    this.buildEnvironment = () => {
      const tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping; cubeCam.update(r, bareScene); r.toneMapping = tm;
      const pmrem = new THREE.PMREMGenerator(r), old = this.envRT;
      this.envRT = pmrem.fromScene(skyScene, 0.02); this.scene.environment = this.envRT.texture;
      pmrem.dispose(); if (old) old.dispose();
    };
    // (drawn the first time by setLook below, with the time of day's sky)

    this.sun = new THREE.DirectionalLight(0xfff1dc, 3.6);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.35;
    this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd6f0, 0x26384a, 0.75);
    this.scene.add(this.hemi);
    this.scene.fog = new THREE.FogExp2(FOG_COLOR.getHex(), BASE_FOG);

    // textures are painted once, at the size of the preset the game starts on (not at 1024 first and then again smaller)
    this._tex = this.texSize(QUALITY[this.presetName()]); this._aniso = 4;
    initMaterials(this._tex, 4);
    this.makeClouds();
    this.rain = makeRain(); this.scene.add(this.rain);
    this.setLook(...this.wantLook());

    addEventListener('resize', () => this.resize());
    guard.onChange = () => this.applyQuality();
    this.applyQuality();
  },
  // painted texture size: a phone or tablet never goes above 1024 (its browser limits the memory all canvases may hold)
  texSize(q) { return device.mobile ? Math.min(q.tex, 1024) : q.tex; },
  restoreFns: [], onRestore(fn) { this.restoreFns.push(fn); }, // fn() after a lost graphics context has come back
  // post-processing chain: built the first time a preset with post: true is drawn (never on Mobile, Fast, Low or Medium,
  // so a phone does not hold its half-float pictures in memory)
  buildPost() {
    // (the picture carries a depth texture: haze, god rays, SSAO, the wet deck and the aimed depth of field read it, js/gfx/look.js)
    const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Math.min(4, this.caps.maxSamples), depthTexture: new THREE.DepthTexture(4, 4) });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.atmos = new AtmosPass();
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 6.5);
    this.trail = new TrailPass(); this.trail.enabled = false;
    this.composer.addPass(this.renderPass); this.composer.addPass(this.atmos); this.composer.addPass(this.bloom); this.composer.addPass(this.trail); this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(this.pr); this.composer.setSize(this.w, this.h);
  },
  disposePost() { const c = this.composer; if (!c) return; try { c.renderTarget1.dispose(); c.renderTarget2.dispose(); this.bloom.dispose(); this.atmos.dispose(); this.trail.a.dispose(); this.trail.b.dispose(); } catch { /* ignore */ } this.composer = null; },

  // the time of day and weather wanted: Time of day / Weather from the battle set-up or Settings, where 'map' (or anything
  // unknown) takes the map's own (js/world/maps.js look, handed over by setMapLook). [tod, rain]
  wantLook() {
    const st = save.settings, m = this.mapLook || { tod: 'day', rain: false }, t = st.timeOfDay;
    return [LOOK.time[t] && t !== 'rain' && t !== 'rainNight' ? t : m.tod || 'day', st.weather === 'rain' || (st.weather !== 'clear' && !!m.rain)];
  },
  // a new map (js/world/world.js setMap): its own time of day and weather, and its air (fog x, tint mixed in by k)
  setMapLook(M) { this.mapLook = M.look; this.mapAir = M.air; this.mapKey = M.id; },
  // time of day ('day' | 'sunset' | 'night') and rain: the sun (the moon at night), the three skies, the lights, the air's
  // colour, the exposure, the water's glint and the reflections (drawn again: a few ms, only on a change). LOOK.time.
  setLook(tod, rain) {
    tod = LOOK.time[tod] && tod !== 'rain' && tod !== 'rainNight' ? tod : 'day'; this.tod = tod; this.rainOn = !!rain;
    const L = rain ? (tod === 'night' ? LOOK.time.rainNight : LOOK.time.rain) : LOOK.time[tod], e = THREE.MathUtils.degToRad(L.elev), az = THREE.MathUtils.degToRad(L.az);
    this.sunDir.set(Math.cos(e) * Math.sin(az), Math.sin(e), Math.cos(e) * Math.cos(az)).normalize();
    const se = THREE.MathUtils.degToRad(L.skyElev ?? L.elev), skyDir = _sp.set(Math.cos(se) * Math.sin(az), Math.sin(se), Math.cos(se) * Math.cos(az)).normalize();
    for (const s of this.skies) { const u = s.material.uniforms; u.turbidity.value = L.turbidity; u.rayleigh.value = L.rayleigh; u.mieCoefficient.value = L.mie; u.sunPosition.value.copy(skyDir); }
    const A = this.mapAir || { fog: 1, k: 0 };
    this.base = { sunI: L.sunI, hemiI: L.hemiI, fogMul: (L.fogMul || 1) * (A.fog || 1) };
    this.sun.color.setHex(L.sun); this.hemi.color.setHex(L.hemiSky); this.hemi.groundColor.setHex(L.hemiGround);
    this.airFog.setHex(L.fog); this.sunGlint.setHex(L.glint); this.waterLum = L.water ?? 1; this.renderer.toneMappingExposure = L.exposure; this.scene.environmentIntensity = L.env;
    if (A.tint && A.k) { const lum = (c) => 0.3 * c.r + 0.59 * c.g + 0.11 * c.b; _c.setHex(A.tint); _c.multiplyScalar(lum(this.airFog) / Math.max(0.01, lum(_c))); this.airFog.lerp(_c, A.k); } // (the smoke's tint, as bright as the air)
    if (this.clouds) { this.cloudOp = this.clouds.material.opacity = 0.85 * Math.min(1.15, L.clouds || 1); this.clouds.material.color.setScalar(L.cloudLum ?? 1); }
    if (this.rain) this.rain.visible = this.rainOn;
    this.underwater = !this.underwater; this.setUnderwater(0); // (puts the air's fog, sun and sky light back as the new look has them)
    this.buildEnvironment(); this._lookKey = tod + '|' + this.rainOn + '|' + (this.mapKey || '');
  },
  setTime(tod) { this.setLook(tod, this.rainOn); },
  setRain(on) { this.setLook(this.tod, on); },

  // the effects pass's numbers for this frame (js/gfx/look.js AtmosPass)
  atmosUniforms(camera) {
    const a = this.atmos, u = a.mat.uniforms, q = this.q, P = LOOK.post;
    a.setCounts(q.ssao || 0, q.rays || 0);
    camera.updateMatrixWorld(); u.projInv.value.copy(camera.projectionMatrixInverse); u.viewInv.value.copy(camera.matrixWorld); u.projY.value = camera.projectionMatrix.elements[5];
    u.sunW.value.copy(this.sunDir); u.sunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity / 3.6);
    u.fogCol.value.copy(this.scene.fog.color); u.skyCol.value.copy(this.scene.fog.color).multiplyScalar(this.rainOn ? 0.9 : 0.6); u.skyMix.value = this.rainOn && !this.underwater ? LOOK.rain.overcast : 0;
    // god rays: the sun on the screen (or a little off it), stronger the lower it is; none behind the camera, in rain or under water
    _sv.copy(this.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const ahead = _sv.z < 1 && camera.getWorldDirection(_sp).dot(this.sunDir) > 0, off = Math.max(Math.abs(_sv.x), Math.abs(_sv.y));
    u.sunUv.value.set(_sv.x * 0.5 + 0.5, _sv.y * 0.5 + 0.5);
    u.sunVis.value = ahead && !this.rainOn && !this.underwater && this.tod !== 'night' ? THREE.MathUtils.smoothstep(1.8 - off, 0, 0.8) * THREE.MathUtils.clamp(1.15 - this.sunDir.y * 1.6, 0.25, 1) : 0;
    u.raysK.value = P.rays; u.aoK.value = P.ssao; u.aoR.value = P.ssaoRadius;
    u.hazeD.value = this.underwater ? 0 : P.haze * this.base.fogMul; u.hazeF.value = P.hazeFall; u.hazeS.value = P.hazeSun;
    u.dofPx.value = P.dof * (this.aim || 0) * this.h * this.pr / 1080;
    u.wet.value = this.rainOn && !this.underwater ? LOOK.rain.wet : 0; u.darken.value = LOOK.rain.darken;
    if (this.deck) { this.deck.updateMatrixWorld(); u.deckInv.value.copy(_m4.copy(this.deck.matrixWorld).invert()); } else u.deckInv.value.identity();
    u.time.value = (performance.now() - this.t0) / 1000;
  },

  // grain and vignette over the finished picture, the gun in hand included (Medium, High, Ultra: QUALITY finish)
  finish() {
    if (this.lost || !this.q.finish || this.underwater) return;
    if (!this.finishFx) this.finishFx = makeFinish();
    const u = this.finishFx.mat.uniforms; u.time.value = (performance.now() - this.t0) / 1000; u.res.value.set(this.w, this.h);
    const r = this.renderer, ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); this.finishFx.quad.render(r); r.autoClear = ac;
  },
  // presets with post: true need half-float pictures that can be drawn into; a browser without them draws those presets plain
  postOn() { return this.q.post && this.caps.halfFloatTarget; },

  makeClouds() {
    // a high layer of soft procedural cloud: cheap, and it breaks up the sky
    const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
    x.clearRect(0, 0, 512, 512);
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // distinct cloud banks with clear sky between them
    for (let k = 0; k < 13; k++) {
      const cx = rnd() * 512, cy = rnd() * 512, spread = 26 + rnd() * 46, n = 9 + Math.floor(rnd() * 12);
      for (let i = 0; i < n; i++) {
        const px = cx + (rnd() - 0.5) * spread * 2.6, py = cy + (rnd() - 0.5) * spread, rr = 10 + rnd() * 26, a = 0.12 + rnd() * 0.2;
        for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
          const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rr);
          g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,255,255,0)');
          x.fillStyle = g; x.beginPath(); x.arc(px + ox, py + oy, rr, 0, 7); x.fill();
        }
      }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.CircleGeometry(60000, 48);
    // fade toward the horizon with vertex alpha via a radial alpha map baked into colours
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.85, depthWrite: false, fog: false, color: 0xffffff, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = length(position.xy) / 60000.0;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vR;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a *= smoothstep(0.75, 0.2, vR);\ndiffuseColor.rgb *= 1.6;');
    };
    const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; m.position.y = 4200; m.renderOrder = -5; m.frustumCulled = false;
    this.clouds = m; this.cloudTex = t; this.scene.add(m);
  },

  detectPreset() {
    let name = '';
    try { const gl = this.renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); name = (e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || ''; } catch { /* ignore */ }
    this.gpu = name; const n = name.toLowerCase();
    if (/swiftshader|llvmpipe|software|basic render/.test(n)) return 'fast';
    if (/rtx|radeon rx [5-9]\d{3}|rx [67]\d{3}|gtx 1[0-9]{3}|gtx 16|arc a[57]|apple m[1-9]/.test(n)) return 'high';
    if (/intel|uhd|iris|hd graphics|mali|adreno|vega [3-8]\b/.test(n)) return 'low';
    if (/nvidia|geforce|radeon|amd/.test(n)) return 'medium';
    return 'medium';
  },

  // the preset drawn: what the settings ask for (on a phone or tablet Auto and Fast Graphics mean Mobile), lowered by the
  // quality guard if the frame rate has stayed low (js/gfx/perf.js)
  presetName() { return guard.preset(this.auto); },

  applyQuality() {
    const name = this.presetName(), base = QUALITY[name];
    // the guard's third notch: fewer people and particles, a shorter view, near models given up sooner
    const q = guard.detail() ? { ...base, crew: base.crew * 0.6, particles: base.particles * 0.6, view: Math.round(base.view * 0.8), fog: base.fog * 1.2, lod: base.lod * 0.8, wakes: Math.max(2, Math.round(base.wakes * 0.6)) } : base;
    this.q = q; this.qName = name; this._applied = true;
    const r = this.renderer;
    const shadowsOn = q.shadows > 0;
    if (r.shadowMap.enabled !== shadowsOn) { r.shadowMap.enabled = shadowsOn; this.scene.traverse((o) => { if (o.material) { (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); } }); }
    this.sun.castShadow = shadowsOn;
    if (shadowsOn && this.sun.shadow.mapSize.x !== q.shadows) { this.sun.shadow.mapSize.set(q.shadows, q.shadows); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } }
    { const an = Math.min(q.aniso, r.capabilities.getMaxAnisotropy()); const ts = this.texSize(q); if (this._tex !== ts || this._aniso !== an) { this._tex = ts; this._aniso = an; setTextureQuality(ts, an); } }
    this.clouds.visible = q.clouds && !this.underwater;
    this.camera.far = q.view + 2000; this.camera.fov = save.settings.fov; this.camera.updateProjectionMatrix();
    if (!this.underwater) this.scene.fog.density = BASE_FOG * q.fog * this.base.fogMul;
    this.resize();
    for (const fn of this.listeners) fn(q, name);
  },
  onQuality(fn) { this.listeners.push(fn); },

  resize() {
    const w = innerWidth, h = innerHeight, q = this.q;
    let pr = Math.min(devicePixelRatio || 1, Math.max(q.prCap, 1)); if (q.prCap < 1) pr *= q.prCap;
    pr = Math.max(0.4, pr * (save.settings.resScale || 1) * guard.res());
    // a hard limit on the pixels drawn a frame: the preset's own (Mobile), and on any phone or tablet about a 1080p picture
    // whatever the preset (their screens have far more pixels than their graphics chips can fill)
    const cap = q.px || (device.mobile ? 2200000 : 0);
    if (cap && w * h * pr * pr > cap) pr = Math.max(0.3, Math.sqrt(cap / Math.max(1, w * h)));
    this.w = w; this.h = h; this.pr = pr;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    if (h > 0) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    if (this.composer) { this.composer.setPixelRatio(pr); this.composer.setSize(w, h); }
  },

  // keep the shadow box centred on what the player is looking at
  focusShadow(pos, radius) {
    const s = this.sun, rad = Math.min(Math.max(radius, 40), 260);
    // move the shadow box in whole shadow-map pixels only: sliding it by fractions makes every shadow edge shimmer
    _sp.copy(pos);
    if (s.castShadow) {
      const tx = (2 * rad) / s.shadow.mapSize.x; _sr.crossVectors(this.sunDir, UPY).normalize(); _su.crossVectors(_sr, this.sunDir).normalize();
      const a = Math.round(pos.dot(_sr) / tx) * tx, b = Math.round(pos.dot(_su) / tx) * tx, d = pos.dot(this.sunDir);
      _sp.set(0, 0, 0).addScaledVector(_sr, a).addScaledVector(_su, b).addScaledVector(this.sunDir, d);
    }
    s.target.position.copy(_sp); s.position.copy(_sp).addScaledVector(this.sunDir, 900);
    if (!s.castShadow) return;
    const c = s.shadow.camera;
    if (c.right !== rad) { c.left = -rad; c.right = rad; c.top = rad; c.bottom = -rad; c.near = 100; c.far = 1700; c.updateProjectionMatrix(); }
    s.shadow.normalBias = rad * 0.004;
  },

  // depth > 0 when the camera is below the surface
  setUnderwater(depth) {
    const under = depth > 0;
    if (under) {
      const k = Math.min(depth / 120, 1);
      this.fogColor.setRGB(0.02 + 0.05 * (1 - k), 0.16 * (1 - k * 0.8) + 0.02, 0.22 * (1 - k * 0.75) + 0.03);
      this.scene.fog.color.copy(this.fogColor); this.scene.fog.density = 0.012 + k * 0.012;
      this.scene.background = this.fogColor;
      this.hemi.intensity = this.base.hemiI * (1 - k * 0.7); this.sun.intensity = this.base.sunI * (0.6 - 0.5 * k);
    }
    if (under !== this.underwater) {
      this.underwater = under; this.sky.visible = !under; this.clouds.visible = !under && this.q.clouds; if (this.rain) this.rain.visible = !under && this.rainOn;
      if (!under) { this.scene.fog.color.copy(this.airFog); this.fogColor.copy(this.airFog); this.scene.fog.density = BASE_FOG * this.q.fog * this.base.fogMul; this.scene.background = null; this.hemi.intensity = this.base.hemiI; this.sun.intensity = this.base.sunI; }
    }
  },

  render(scene = this.scene, camera = this.camera) {
    if (this.clouds && scene === this.scene) { this.clouds.position.x = camera.position.x; this.clouds.position.z = camera.position.z; this.cloudTex.offset.x += 0.00002;
      // the layer is drawn under the sea (no depth): from above it, it would only show past the sea's far edge, so it fades out on the climb
      this.clouds.material.opacity = (this.cloudOp ?? 0.85) * (1 - Math.min(1, Math.max(0, (camera.position.y - 3000) / 1000))); }
    if (scene === this.scene) {
      if (!this.underwater) this.scene.fog.density = BASE_FOG * this.q.fog * this.base.fogMul * (this.edgeFog || 1); // (thicker near the edge of the area: js/world/edge.js)
      const [wt, wr] = this.wantLook(); if (this._lookKey !== wt + '|' + wr + '|' + (this.mapKey || '')) this.setLook(wt, wr);
      if (this.rain.visible) { const u = this.rain.material.uniforms; u.camPos.value.copy(camera.position); u.time.value = (performance.now() - this.t0) / 1000; u.alpha.value = this.indoors ? 0 : 0.32; }
    }
    if (this.lost) return; // no graphics context just now (a phone can take it while the page is in the background)
    if (this.postOn() && scene === this.scene) { if (!this.composer) this.buildPost(); const blur = !!save.settings.motionBlur; if (blur && !this.trail.enabled) this.trail.fresh = true; this.trail.enabled = blur;
      this.renderPass.scene = scene; this.renderPass.camera = camera; this.atmosUniforms(camera); this.composer.render(); }
    else this.renderer.render(scene, camera);
  },
};
export { TEX, setEnvIntensity };
