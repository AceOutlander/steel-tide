// The Marine's first-person hands and gun. Drawn after the main frame in a pass of its own (own scene, camera and field of
// view, depth cleared first), so the weapon can never poke into a wall or the deck however close the player stands, and it
// throws no shadow on the world. Lit by a copy of the scene's sun, sky light and environment, plus its own key light and rim
// light (LOOK.vm in js/core/config.js) so the gun and hands are always seen: at sunset, in rain, in a shadow, against the sky.
//
// Reads from the player: unit, yaw, pitch, zoom (0..1: how far the sight is up).
// Reads from the soldier: kind, alive, nation, aboard, gun, swim, hideBody (true = the camera is at the eyes), grounded, vy,
//   moving, state ('run' = sprinting), ctl.crouch, w (the gun in hand: id, fit, st, reloadT; js/sim/soldier.js), ret (reticle
//   colour), selKey, lightOn, on (the ship underfoot, for deck roll), shots (rounds fired so far), landN / landV (landings so
//   far, speed of the last), lod0.userData.uniform (which sleeves to wear).
// The gun itself comes from js/units/v2/guns.js (buildGun with fp: true, so its sight carries the reticle); where it sits at
// the hip and where the eye goes behind the sight are the gun's own (userData.hip, userData.eye).
// The arms wear the Blender-built sleeve, cuff and glove of js/units/v2/fparms.js (the code-built arms show until its file is
// in); which named hand pose each hand takes (js/sim/v2/handposes.js) is decided here, per gun, part, shield and melee weapon.
// The flashlight is here too: ONE spot light in the world scene, the player's alone, made the first time it is switched on
// and hidden whenever it is off.
import * as THREE from 'three';
import { LIGHT, GUN, recoilOf, recoilSide, RETICLE_SIZE } from '../../core/arsenal.js';
import { LOOK } from '../../core/config.js';
import { buildSoldier, holdRifle, reloadPose, reachArm } from '../../units/v2/human.js';
import { buildShield, shields, shieldDamage } from '../../units/v2/shields.js';
import { buildGun, guns, reticleClock, reticleAdapt, scopeEye } from '../../units/v2/guns.js';
import { melee } from '../../units/v2/melee.js';
import { meleeView } from './meleeview.js';
import { save } from '../../core/save.js';
import { kit } from '../../units/v2/humankit.js';
import { fparms } from '../../units/v2/fparms.js';
import { gunHands, SHIELD_HANDS } from './handposes.js';
import { weapons } from '../weapons.js';
import { skinInv } from '../../core/skininv.js';
import { skinFire } from '../../units/v2/skinlook.js';
import { INSPECT } from '../../core/skins.js';

const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(58, 1, 0.02, 8);
const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.7), flashLight = new THREE.PointLight(0xffb060, 0, 2.5, 2);
// key: from behind and above the right shoulder, fixed in the view (it took over the melee weapon's fill light of the Karambit
// run: a fist or a gun turned from the sun is still seen, never a dark shape against the sky). rim: from ahead and to the left,
// a cool line of light along the top and edges. Both: their own strength + a share of the world sun (LOOK.vm).
const VM = LOOK.vm, key = new THREE.DirectionalLight(0xffffff, VM.key), rim = new THREE.DirectionalLight(VM.rimColor, VM.rim);
key.position.fromArray(VM.keyDir); rim.position.fromArray(VM.rimDir);
scene.add(sun, sun.target, hemi, flashLight, key, rim);
const HIP = new THREE.Vector3(0.108, -0.168, -0.4), ADS = new THREE.Vector3(0, -0.112, -0.17), ARMS = new THREE.Vector3(0, -1.68, -0.1);
const _p = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _lh = new THREE.Vector3(), _rl = {}, _t = new THREE.Vector3();
const _white = new THREE.Color(1, 1, 1);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrapPi = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const QGRIP_R = new THREE.Quaternion().setFromEuler(new THREE.Euler(1.92, 0, 0)), GRIP_IN = 0.03;   // (the right hand's turn on a long gun's grip, as human.js QGR)
// skinOf: the skin the player's gun in hand wears (item 13: js/core/skininv.js), part of what makes the gun be built again
const skinOf = (u, id) => { const l = u && u.isPlayer ? skinInv.look(id) : null; return l ? l.skin : ''; };
let skOf = '';
let arms = null, rifle = null, flash = null, built = '', gunOf = null, retOf = '', verOf = -1, show = false, fast = false, torch = null;
const casings = []; let casingN = 0;
// Where the muzzle of the gun in view is, as a point in the world: on the same spot of the screen and at the same
// distance from the eye. The player's rounds are drawn leaving it (js/sim/soldier.js muzzleAt, js/sim/weapons.js), so a
// tracer comes out of the barrel in the picture, never out of the middle of the screen or the marine's chest.
let gfxRef = null; const _mz = new THREE.Vector3();
weapons.fpMuzzle = (out) => {
  if (!show || !rifle || !rifle.visible || !gfxRef || !rifle.userData.muzzle) return null;
  rifle.updateWorldMatrix(true, false); _mz.copy(rifle.userData.muzzle).applyMatrix4(rifle.matrixWorld);
  cam.updateMatrixWorld(); const dist = _mz.distanceTo(cam.position); _mz.project(cam);
  const wc = gfxRef.camera; wc.updateMatrixWorld();
  return out.set(_mz.x, _mz.y, 0.5).unproject(wc).sub(wc.position).normalize().multiplyScalar(dist).add(wc.position);
};
// the gun inspect's keys: [share of INSPECT.len, x, y, z, rx, ry, rz] (metres, radians), eased between
const INSP = [[0, 0, 0, 0, 0, 0, 0], [0.16, -0.07, 0.035, 0.07, 0.12, 0.95, 0.55], [0.42, -0.075, 0.04, 0.075, 0.2, 1.05, 0.62], [0.58, -0.06, 0.05, 0.06, -0.25, -0.35, -1.25], [0.82, -0.06, 0.05, 0.065, -0.2, -0.45, -1.35], [1, 0, 0, 0, 0, 0, 0]];
const _ik = [0, 0, 0, 0, 0, 0];
function inspectPose(f) { let i = 0; while (i < INSP.length - 2 && f > INSP[i + 1][0]) i++; const a = INSP[i], b = INSP[i + 1], t = sm((f - a[0]) / (b[0] - a[0])); for (let j = 0; j < 6; j++) _ik[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * t; return _ik; }
export const inspectKeys = INSP;
const S = { inspN: 0, insT: -1, vis: 0, unit: null, sprint: 0, crouch: 0, move: 0, air: 0, bob: 0, t: 0, yaw: 0, pitch: 0, lagX: 0, lagY: 0, kz: 0, kp: 0, ky: 0, kr: 0, landY: 0, landV: 0, shots: 0, landN: 0, flashT: 0, fireT: -9, deck: 0, tilt: 0, ads: 0, gun: '' };

function build(u, isFast) {
  const uni = (u.lod0 && u.lod0.userData.uniform) || 'fatigues', key = u.nation + '|' + uni + '|' + (isFast ? 1 : 0);
  if (key === built) return; built = key; fast = isFast;
  if (arms) scene.remove(arms);
  arms = buildSoldier(u.nation, { parts: 'arms', lod: isFast ? 0 : -1, uniform: uni });
  arms.userData.rig2.bones[2].rotation.y = -0.45; // chest turned, left shoulder forward, as when shouldering a rifle
  arms.traverse((o) => { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; });
  rifle = null; gunOf = null; scene.add(arms);
  if (!flash) {
    flash = new THREE.Group(); flash.visible = false;
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), kit.flash()), b = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.13), kit.flash()), c = b.clone();
    b.rotation.y = Math.PI / 2; b.position.z = -0.1; c.rotation.set(0, Math.PI / 2, Math.PI / 2); c.rotation.order = 'ZYX'; c.position.z = -0.1;
    for (const m of [a, b, c]) { m.renderOrder = 10; m.frustumCulled = false; flash.add(m); }
  }
  if (!casings.length) { const g = new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 6); for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(g, kit.brass()); m.visible = false; m.frustumCulled = false; m.userData = { v: new THREE.Vector3(), w: new THREE.Vector3(), life: 0 }; scene.add(m); casings.push(m); } }
}
// (rebuilt only when the gun in hand, the reticle colour or a model file changes: a carried gun's parts never change, a
// new loadout makes new carried guns)
function buildGunFor(u) {
  if (rifle) arms.remove(rifle);
  skOf = skinOf(u, u.w.id); const kl = skOf ? skinInv.look(u.w.id) : null;
  rifle = buildGun(u.w.id, u.w.fit, { lod: 0, fp: true, ret: u.ret, skin: skOf || null, kc: kl ? kl.kc : null }); rifle.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
  flash.position.copy(rifle.userData.muzzle); flash.position.z -= 0.06; rifle.add(flash); arms.add(rifle);
  gunOf = u.w; retOf = u.ret; verOf = guns.version; S.gun = u.w.id;
}
function eject() {
  const m = casings[casingN++ % casings.length], d = m.userData;
  rifle.updateWorldMatrix(true, false); m.position.copy(rifle.userData.eject).applyMatrix4(rifle.matrixWorld);
  d.v.set(1.5 + Math.random() * 0.8, 1.1 + Math.random() * 0.7, 0.25 + Math.random() * 0.4); d.w.set(Math.random() * 30 - 15, Math.random() * 30 - 15, 20 + Math.random() * 20); d.life = 0.55; m.visible = true; m.rotation.set(Math.random() * 3, Math.random() * 3, 0);
}
// the flashlight: the player's marine only (other marines' lights are a lit lens and a cone of glare, js/units/v2/guns.js)
function lightUp(u, gfx) {
  if (!u || !u.lightOn) { if (torch) torch.visible = false; return; }
  if (!torch) { torch = new THREE.SpotLight(0xfff1d6, LIGHT.intensity, LIGHT.range, LIGHT.angle, 0.5, 1.7); torch.castShadow = false; torch.name = 'flashlight'; gfx.scene.add(torch, torch.target); }
  torch.visible = true;
  if (u.hideBody) { const c = gfx.camera; c.getWorldDirection(_v); torch.position.set(0.09, -0.13, -0.25).applyQuaternion(c.quaternion).add(c.position); }
  else { u.aimDir(_v); u.eye(torch.position).addScaledVector(_v, 0.7); }
  torch.target.position.copy(torch.position).addScaledVector(_v, 12); torch.target.updateMatrixWorld();
}

// ---- the shield in first person: its own model in this scene, placed in the camera's frame --------------------------------------
// Raised, the viewport is in front of the eyes (the Heavy's narrow slot, the Tactical's window) and the slab fills the view
// below and beside it. The Tactical while aiming moves to the weak side, drops and cants exactly as the hit test has it
// (u.shield.rect), so the pistol comes over its top strong-side corner. Coming up and going away it travels from below.
let shieldG = null, shieldKey = '', shieldOn = false;
const _sq = new THREE.Quaternion(), _sx = new THREE.Quaternion(), ZAX = new THREE.Vector3(0, 0, 1), XAX = new THREE.Vector3(1, 0, 0), QGRIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0));
// the left hand's turn on a shield's handle: QGRIP for an upright bar (the Heavy's); a level bar (the Tactical's) rolls it by
// cfg.gripRoll (radians, about the shield's forward axis: hands run 3, measured with tools/tests/hands2.js shieldSearch)
const _sr = new THREE.Quaternion(), HOFF = [0, 0, 0.05];   // HOFF: the wrist from the handle, in the shield's frame (cfg.handOff where a shield has its own)
function shieldTurn(cfg) { _q.copy(shieldG.quaternion); if (cfg.gripRoll) _q.multiply(_sr.setFromAxisAngle(ZAX, cfg.gripRoll)); return _q.multiply(QGRIP); }
function shieldView(u, dt) {
  const SH = u && u.alive && !u.aboard && !u.gun && !u.swim && u.hideBody ? u.shield : null;
  if (SH) shields.need();
  if (!SH || SH.k <= 0.001) { if (shieldG) shieldG.visible = false; return false; }
  const key = SH.id + '|' + u.nation + '|' + shields.version;
  if (key !== shieldKey) { if (shieldG) scene.remove(shieldG); shieldG = buildShield(SH.id, u.nation, { lod: 0, fp: true }); scene.add(shieldG); shieldKey = key; }
  const cfg = SH.cfg, W = cfg.win, e = sm(SH.k), low = 1 - e, R = SH.rect, base = (u.ctl.crouch && cfg.canCrouch ? cfg.crouch : cfg.stand) + cfg.h / 2;
  const jolt = Math.max(0, 1 - (S.t - (SH._fpT || -9)) / 0.16); if (SH.hits !== SH._fpN) { SH._fpN = SH.hits; SH._fpT = S.t; }
  _sq.setFromAxisAngle(ZAX, -R.roll - low * 0.35).premultiply(_sx.setFromAxisAngle(XAX, -0.5 * low + jolt * 0.03));
  // the slab's middle, then its origin (the middle of its bottom edge)
  // (the Tactical from the hip is held a hand's width to the weak side of the eye, so the pistol shows beside its strong-side edge)
  _t.set(R.cx - (cfg.pistolOnly ? 0.05 * (1 - SH.aim) : 0) - low * 0.3 + Math.sin(S.bob) * 0.006 * S.move, cfg.h / 2 - W.y - (base - R.cy) - low * (cfg.h * 0.7 + 0.35) - Math.abs(Math.cos(S.bob)) * 0.008 * S.move + S.landY * 0.6, -cfg.fwd + jolt * 0.025);
  shieldG.position.set(0, -cfg.h / 2, 0).applyQuaternion(_sq).add(_t); shieldG.quaternion.copy(_sq); shieldG.visible = true;
  shieldDamage(shieldG, SH);
  return true;
}
// ---- the melee weapon in first person ------------------------------------------------------------------------------------------
// While the marine has his melee weapon in hand, or a quick strike is running (u.meleeOn), the gun is not drawn: the right
// hand holds the weapon and plays its keyframe tracks (js/sim/v2/meleeanim.js, through js/sim/v2/meleeview.js). The clock
// is the marine's own (u.melee.t, stepped with the battle); between its steps the view runs on by the drawn frame's time,
// so a fast spin is smooth at any frame rate. The tracks' small camera sway goes onto the world camera, scaled by the
// "Camera shake" setting (none at 0) and left out when the system asks for reduced motion.
const mv = meleeView(), MX = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }, calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let knifeOn = false, mSeq = -1, mT = 0;
function meleeDraw(u, M, dt, player, gfx) {
  melee.need(); if (!melee.warm) melee.warm = guns.warm;
  const kn = mv.set(arms, M.id, skinOf(u, M.id)); kn.visible = true; arms.userData.rig2.bones[2].rotation.y = 0.2;   // (the chest squared up, the right shoulder a little forward)
  if (rifle) rifle.visible = false; flash.visible = false; flashLight.intensity = 0; for (const c of casings) c.visible = false;
  // the view's own clock: the marine's, carried on between its steps
  if (M.seq !== mSeq || dt <= 0 || Math.abs(mT - M.t) > 0.05 || !M.anim) { mSeq = M.seq; mT = M.t; } else mT = Math.min(M.len, mT + dt);
  // steps, breathing, the look trailing, a landing: the same small motions the gun has
  const d = (a, b, r) => a + (b - a) * (1 - Math.exp(-r * dt)), run = u.state === 'run', crouch = !!u.ctl.crouch, ground = !!u.grounded;
  if (S.unit !== u) { S.unit = u; S.yaw = player.yaw; S.pitch = player.pitch; S.landN = u.landN || 0; }
  S.t += dt; S.sprint = d(S.sprint, run ? 1 : 0, 10); S.crouch = d(S.crouch, crouch ? 1 : 0, 10); S.move = d(S.move, ground ? clamp(u.moving || 0, 0, 1) : 0, 9); S.air = d(S.air, ground ? 0 : 1, 10);
  S.bob += dt * (run ? 10.4 : crouch ? 8.2 : 9.7) * clamp(u.moving || 0, 0, 1);
  if ((u.landN || 0) !== S.landN) { S.landN = u.landN; S.landV -= clamp((u.landV || 0) * 0.25, 0.3, 2.6); }
  if (dt > 0) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { S.landV += (-190 * S.landY - 21 * S.landV) * h; S.landY += S.landV * h; }
    S.lagX = clamp(S.lagX + wrapPi(player.yaw - S.yaw) * 0.4, -0.075, 0.075) * Math.exp(-9 * dt); S.lagY = clamp(S.lagY + (player.pitch - S.pitch) * 0.4, -0.06, 0.06) * Math.exp(-9 * dt);
  }
  S.yaw = player.yaw; S.pitch = player.pitch; S.vis = 0; S.ads = 0; S.shots = u.shots || 0;
  const s = S.sprint, t = S.t, bx = lerp(0.006, 0.024, s) * S.move, by = lerp(0.005, 0.018, s) * S.move;
  MX.x = Math.sin(t * 0.85) * 0.0016 + Math.sin(S.bob) * bx - S.lagX * 0.1 + 0.03 * s;
  MX.y = Math.sin(t * 1.7) * 0.0022 - Math.abs(Math.cos(S.bob)) * by * 1.6 + by * 0.8 + S.landY - S.lagY * 0.08 - 0.045 * s - 0.012 * S.crouch + 0.02 * S.air; MX.z = 0.03 * s;
  MX.rx = Math.sin(t * 1.7 + 0.8) * 0.004 - S.lagY + S.landY * 1.2 - 0.25 * s; MX.ry = Math.sin(t * 0.85 + 1) * 0.003 - S.lagX + Math.sin(S.bob) * bx * 2; MX.rz = Math.sin(S.bob) * bx * 2.2 + 0.2 * s;
  arms.position.set(ARMS.x, ARMS.y + Math.min(0, MX.y) * 0.4, ARMS.z);
  const P = mv.pose(M.anim, mT, M.len, MX);
  // the Tactical shield stays on the left arm through a quick strike
  const SH = u.shield, shk = SH && SH.k > 0 ? sm(SH.k) : 0;
  if (shk > 0 && shieldG) { const G = SH.cfg.gripL, O = SH.cfg.handOff || HOFF; _v.set(G[0] + O[0], G[1] + O[1], G[2] + O[2]).applyQuaternion(shieldG.quaternion).add(shieldG.position).sub(arms.position); reachArm(arms, -1, _v, shieldTurn(SH.cfg), shk); }
  if (shk > 0 && shieldG && arms.userData.fp) { fparms.mix(arms, -1, SHIELD_HANDS[SH.id] || 'shieldHeavy', shk); fparms.apply(arms, 0); }   // (the right hand's fingers are meleeview's)
  mv.blur(fast ? 0 : P.blur, scene);
  const k = calm || dt <= 0 ? 0 : clamp((save.settings.shake ?? 0.5) * 2, 0, 1) * 0.01745, cr = P['cam.rot'];
  if (k > 0 && (cr[0] || cr[1] || cr[2])) { const c = gfx.camera; c.rotateY(cr[1] * k); c.rotateX(cr[0] * k); c.rotateZ(cr[2] * k); c.updateMatrixWorld(); }
  lights(gfx, 0);
}
// light like the world: sun and sky brought into the camera's frame
function lights(gfx, a2) {
  const wc = gfx.camera; _q.copy(wc.quaternion).invert();
  sun.position.copy(gfx.sunDir).applyQuaternion(_q); sun.color.copy(gfx.sun.color); sun.intensity = gfx.sun.intensity * VM.sunShare;
  key.color.copy(gfx.sun.color).lerp(_white, 0.6); key.intensity = VM.key + VM.keyShare * gfx.sun.intensity; rim.intensity = VM.rim + VM.rimShare * gfx.sun.intensity;
  hemi.color.copy(gfx.hemi.color); hemi.groundColor.copy(gfx.hemi.groundColor); hemi.intensity = gfx.hemi.intensity; hemi.position.set(0, 1, 0).applyQuaternion(_q);
  scene.environment = gfx.scene.environment; scene.environmentIntensity = gfx.scene.environmentIntensity * VM.env;
  const er = scene.environmentRotation; er.setFromQuaternion(wc.quaternion, 'XYZ'); er.set(-er.x, -er.y, -er.z, 'XYZ');
  const fov = lerp(VM.fovHip, VM.fovAds, a2), asp = gfx.w / gfx.h;
  if (Math.abs(cam.fov - fov) > 0.02 || Math.abs(cam.aspect - asp) > 1e-4) { cam.fov = fov; cam.aspect = asp; cam.updateProjectionMatrix(); }
}

export const fpview = {
  scene, camera: cam, state: S,
  get shield() { return shieldG; },
  get torch() { return torch; },
  update(dt, player, gfx) {
    const pu = player.unit, u = pu && pu.kind === 'soldier' ? pu : null; gfxRef = gfx;
    reticleClock.value += dt;
    // the reticle's brightness against what is behind it (arsenal.js RETICLE_SIZE.adapt): full over a bright sky, a little
    // dimmer looking down at the water, indoors and at night (the sun and sky light the world: 3.6 + 0.75 at noon)
    { const day = clamp((gfx.sun.intensity + gfx.hemi.intensity) / 4, 0, 1), up = sm((player.pitch + 0.12) / 0.3), bg = gfx.indoors ? 0.15 : day * (0.4 + 0.6 * up), mn = RETICLE_SIZE.adapt.min;
      reticleAdapt.value = lerp(reticleAdapt.value, mn + (1 - mn) * bg, clamp(dt * 4, 0, 1)); }
    if (pu) guns.live = true; if (u) guns.need();   // gun model files are fetched from the first real need on (js/units/v2/guns.js)
    if (!guns.warm) guns.warm = (m) => { for (const k of ['map', 'normalMap', 'aoMap']) if (m[k]) gfx.renderer.initTexture(m[k]); };   // a new gun file's textures go to the graphics card when it arrives, not on its first frame
    lightUp(u, gfx);
    if (!shields.warm) shields.warm = guns.warm;
    if (!fparms.warm) fparms.warm = guns.warm;
    shieldOn = shieldView(u, dt); if (shieldOn) lights(gfx, sm(S.ads));
    const SH = u ? u.shield : null, shk = SH && SH.k > 0 ? sm(SH.k) : 0;
    // another gun in hand (1 / 2, the wheel, WEAPON), or a new part on it: the gun in view goes down, is changed, and comes up
    const change = !!u && (u.w !== gunOf || u.ret !== retOf || guns.version !== verOf || skinOf(u, u.w.id) !== skOf);
    const ok = !!u && u.alive && !u.aboard && !u.gun && !u.swim && !!u.hideBody && !change && !(shk > 0 && !SH.cfg.fire);   // (the Heavy leaves no hand for a gun: it goes down)
    // the melee weapon in hand, or a quick strike: the hands are the blade's (meleeDraw above) and the gun is out of the picture
    const ML = u && u.alive && !u.aboard && !u.gun && !u.swim && !!u.hideBody && u.meleeOn && !(shk > 0 && !SH.cfg.fire) ? u.melee : null;
    if (ok || (u && S.vis > 0) || change || ML) build(u, gfx.qName === 'fast');
    if (!arms) { show = false; knifeOn = false; return; }
    if (ML) { if (change && u) { buildGunFor(u); } knifeOn = true; show = false; meleeDraw(u, ML, dt, player, gfx); return; }
    if (knifeOn) { knifeOn = false; if (mv.knife) mv.knife.visible = false; mv.blur(0, scene); if (rifle) rifle.visible = true; S.vis = 0; arms.userData.rig2.bones[2].rotation.y = -0.45; }
    if (change && (S.vis <= 0.02 || !rifle || S.unit !== u)) { buildGunFor(u); S.vis = 0; S.shots = u.shots || 0; }
    S.vis = ok ? Math.min(1, S.vis + dt / 0.17) : Math.max(0, S.vis - dt / 0.13);
    show = S.vis > 0.002 && !!rifle;
    if (!u || !show) { S.unit = u; if (u) { S.yaw = player.yaw; S.pitch = player.pitch; S.shots = u.shots || 0; S.landN = u.landN || 0; } S.lagX = S.lagY = S.kz = S.kp = S.ky = S.kr = S.landY = S.landV = 0; S.flashT = 0; for (const c of casings) c.visible = false; return; }
    if (S.unit !== u) { S.unit = u; S.yaw = player.yaw; S.pitch = player.pitch; S.shots = u.shots || 0; S.landN = u.landN || 0; }
    const w = gunOf, st = w.st, ud = rifle.userData;
    const d = (a, b, r) => a + (b - a) * (1 - Math.exp(-r * dt)), run = u.state === 'run', crouch = !!u.ctl.crouch, ground = !!u.grounded;
    S.t += dt; S.sprint = d(S.sprint, run ? 1 : 0, run ? 11 : 9); S.crouch = d(S.crouch, crouch ? 1 : 0, 10); S.move = d(S.move, ground ? clamp(u.moving || 0, 0, 1) : 0, 9); S.air = d(S.air, ground ? 0 : 1, 10);
    S.bob += dt * (run ? 10.4 : crouch ? 8.2 : 9.7) * clamp(u.moving || 0, 0, 1);
    // reload: exactly as long as the gun's reload time
    const rl = w.reloadT > 0 ? reloadPose(1 - w.reloadT / st.reload, _rl, ud.rl) : null; S.tilt = rl ? rl.tilt : d(S.tilt, 0, 14);
    const ads = S.ads = clamp(player.zoom, 0, 1) * (1 - S.sprint) * (1 - S.tilt), hip = 1 - ads, hipS = lerp(1, 0.22, ads);
    // shots and landings since the last frame. The gun kick in the hands is the gun's own (RECOIL in js/core/arsenal.js: back,
    // rise, twist), apart from the view's: it punches back, the muzzle rises, and it turns and rolls toward the pattern's side.
    // A fitted part that tames the recoil stat tames this by the same share.
    const sh = u.shots || 0, rc = recoilOf(st.id), kick = st.recoil / ((GUN[st.id] && GUN[st.id].stats.recoil) || st.recoil);
    if (sh !== S.shots) {
      if (sh > S.shots) {
        const side = recoilSide(st.id, Math.max(0, (u.burstN | 0) - 1)), tw = rc.twist * kick * hipS;
        S.kz = Math.min(0.08, S.kz + rc.back * kick * lerp(1, 0.6, ads)); S.kp = Math.min(0.14, S.kp + rc.rise * kick * lerp(1, 0.45, ads));
        S.ky += (-side * 0.6 + (Math.random() - 0.5) * 0.8) * tw * 0.5; S.kr += (-side * 0.5 + (Math.random() - 0.5)) * tw;   // (to the right is a negative turn and roll)
        if (st.flash > 0) { S.flashT = 0.05; flash.rotation.z = Math.random() * 6.28; flash.scale.setScalar((0.7 + Math.random() * 0.6) * st.flash * (ud.pistol ? 0.7 : 1)); }
        if (!fast) eject();
        S.fireT = S.t; skinFire(rifle); S.insT = -1;   // (a shot: the skin's own flash or jaw; it ends an inspect)
      }
      S.shots = sh;
    }
    if ((u.landN || 0) !== S.landN) { S.landN = u.landN; S.landV -= clamp((u.landV || 0) * 0.25, 0.3, 2.6); }
    if (dt > 0) {
      S.kz *= Math.exp(-16 * dt); S.kp *= Math.exp(-12 * dt); S.ky *= Math.exp(-10 * dt); S.kr *= Math.exp(-10 * dt);
      const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; for (let i = 0; i < n; i++) { S.landV += (-190 * S.landY - 21 * S.landV) * h; S.landY += S.landV * h; }
      // the gun trails the view a little when the mouse moves, then settles
      S.lagX = clamp(S.lagX + wrapPi(player.yaw - S.yaw) * 0.4, -0.075, 0.075) * Math.exp(-9 * dt); S.lagY = clamp(S.lagY + (player.pitch - S.pitch) * 0.4, -0.06, 0.06) * Math.exp(-9 * dt);
      // the deck leaning under the feet
      let lean = 0; if (u.on && u.on.quat) { _v.set(0, 1, 0).applyQuaternion(u.on.quat); lean = -(_v.x * Math.cos(player.yaw) - _v.z * Math.sin(player.yaw)); }
      S.deck = d(S.deck, clamp(lean * 0.7, -0.07, 0.07), 3);
    }
    S.yaw = player.yaw; S.pitch = player.pitch;

    // ---- where the gun is, in camera space: at the hip, or with the eye on the sight's line (the gun's own two points) ----
    const s = S.sprint, t = S.t, c = S.crouch * hip, low = 1 - sm(S.vis), a2 = sm(ads);
    HIP.copy(ud.hip); ADS.set(-ud.eye.x, -ud.eye.y, -ud.eye.z);
    if (shk > 0 && SH.cfg.pistolOnly) HIP.lerp(_v.set(SH.cfg.w / 2 + 0.005, -0.11, -SH.cfg.fwd - 0.03), shk);   // the pistol beside the Tactical's strong-side edge
    _p.lerpVectors(HIP, ADS, a2);
    let rx = 0.02 * hip, ry = 0.04 * hip, rz = 0;
    _p.x += -0.05 * s - 0.008 * c; _p.y += -0.045 * s - 0.014 * c; _p.z += 0.04 * s; rx += -0.2 * s; ry += 0.62 * s; rz += 0.2 * s - 0.05 * c; // sprint: tilted and lowered. crouch: tucked in
    _p.y += Math.sin(t * 1.7) * 0.0022 * hipS; _p.x += Math.sin(t * 0.85) * 0.0016 * hipS; rx += Math.sin(t * 1.7 + 0.8) * 0.0035 * hipS; ry += Math.sin(t * 0.85 + 1) * 0.003 * hipS; // breathing
    const bx = lerp(0.0055, 0.02, s) * (1 - 0.35 * S.crouch) * hipS * S.move, by = lerp(0.0045, 0.015, s) * (1 - 0.35 * S.crouch) * hipS * S.move; // steps
    _p.x += Math.sin(S.bob) * bx; _p.y += -Math.abs(Math.cos(S.bob)) * by * 1.6 + by * 0.8; rz += Math.sin(S.bob) * bx * 2.2; rx += Math.cos(S.bob * 2) * by * 1.5; ry += Math.sin(S.bob) * bx * 1.2 * s * 3;
    _p.y += (0.02 + clamp(-(u.vy || 0) * 0.002, -0.015, 0.02)) * S.air * hipS + S.landY; rx += 0.05 * S.air * hip + S.landY * 1.4; // jump, fall, landing dip
    ry -= S.lagX * hipS; _p.x -= S.lagX * 0.1 * hipS; rx -= S.lagY * hipS; _p.y -= S.lagY * 0.08 * hipS; // look lag
    rz += S.deck * hipS; _p.x += S.deck * 0.06 * hipS; // deck roll
    _p.z += S.kz; _p.y += S.kz * 0.12 * hip; rx += S.kp * lerp(1, 0.35, ads); ry += S.ky; rz += S.kr; // recoil
    // the gun inspect (item 13): a tap of the inspect key turns the gun to show its left side, then rolls it over to its right, and back
    if ((u.inspN | 0) !== S.inspN) { S.inspN = u.inspN | 0; S.insT = 0; }
    if (S.insT >= 0) { S.insT += dt; if (S.insT > INSPECT.len || ads > 0.1 || rl || s > 0.3 || u.meleeOn) S.insT = -1; }
    if (S.insT >= 0) { const k = inspectPose(S.insT / INSPECT.len); _p.x += k[0]; _p.y += k[1]; _p.z += k[2]; rx += k[3]; ry += k[4]; rz += k[5]; }
    if (ud.skin) { const l = skinInv.look(w.id); ud.skin.kc = l ? l.kc : null; }   // (the Kill Counter's screen reads it)
    const tl = S.tilt; rz -= 0.5 * tl; rx += 0.3 * tl; ry += 0.12 * tl; _p.y += 0.03 * tl; _p.x -= 0.03 * tl; // canted for the magazine change
    _p.y -= 0.32 * low; _p.x += 0.04 * low; rx -= 0.8 * low; // raised / lowered
    _v.copy(_p).sub(HIP); arms.position.set(ARMS.x + _v.x * 0.45, ARMS.y + Math.min(0, _v.y) * 0.45, ARMS.z + _v.z * 0.45); // the shoulders follow the gun a little, but never rise into view
    if (ud.pistol) arms.position.z += ud.armsZ ?? -0.1; // a pistol is held out in front: where the shoulders are behind it is the gun's own (MODELS armsZ)
    rifle.position.copy(_p).sub(arms.position); rifle.quaternion.setFromEuler(_e.set(rx, ry, rz, 'YXZ'));
    const mg = ud.mag, mp = ud.magPos;
    if (rl) { _lh.set(rl.lx, rl.ly, rl.lz); mg.visible = !rl.mag; mg.position.set(mp.x + rl.mx, mp.y + rl.my, mp.z + rl.mz); } else { _lh.set(0, 0, 0); mg.visible = true; mg.position.copy(mp); }
    holdRifle(arms, rifle, _lh, rl ? lerp(0.85, 0.7, rl.grab) : 0.85, 1);
    if (shk > 0 && shieldG && !rl) { const G = SH.cfg.gripL, O = SH.cfg.handOff || HOFF; _v.set(G[0] + O[0], G[1] + O[1], G[2] + O[2]).applyQuaternion(shieldG.quaternion).add(shieldG.position).sub(arms.position); reachArm(arms, -1, _v, shieldTurn(SH.cfg), shk); }   // the left hand is on the shield's handle
    // the hands: the gun's own grip poses (the index finger lies along the frame until a shot), the magazine, the shield's handle
    if (fparms.dress(arms)) {
      if (!ud.pistol) { _q.copy(rifle.quaternion).multiply(QGRIP_R); _v.copy(ud.wristR).applyQuaternion(rifle.quaternion).add(rifle.position).add(_t.set(0, -GRIP_IN, 0).applyQuaternion(_q)); reachArm(arms, 1, _v, _q, 1); }   // the modelled hand's palm is shorter than the code-built mitten's: it sits further onto a long gun's pistol grip
      const gh = gunHands(w.id, ud.pistol, ud.fit && ud.fit.under);
      fparms.set(arms, 1, (u.ctl && u.ctl.fire && !rl) || S.t - S.fireT < 0.25 ? gh.fire : gh.R); fparms.set(arms, -1, gh.L);
      if (rl) fparms.mix(arms, -1, 'magazine', 1); else if (shk > 0 && shieldG) fparms.mix(arms, -1, SHIELD_HANDS[SH.id] || 'shieldHeavy', shk);
      fparms.apply(arms, dt);
    }
    if (ud.lamp) ud.lamp.visible = !!u.lightOn;
    // scope shadow: the eye is off a magnifying sight's axis while the gun comes up, trails the look, kicks, breathes or steps
    if (ud.zoom > 1) scopeEye.value.set(clamp(S.lagX * 5 + S.ky * 9 + Math.sin(t * 0.85) * 0.035 + (1 - a2) * 1.3 + Math.sin(S.bob) * 0.16 * S.move + S.deck * 1.5, -1.5, 1.5),
      clamp(S.lagY * 5 - S.kp * 4.5 + Math.sin(t * 1.7) * 0.045 - (1 - a2) * 0.9 - S.landY * 9, -1.5, 1.5));
    else scopeEye.value.set(0, 0);

    // muzzle flash and spent cases
    S.flashT -= dt; flash.visible = S.flashT > 0;
    if (flash.visible && !fast) { rifle.updateWorldMatrix(true, false); flashLight.position.copy(ud.muzzle).applyMatrix4(rifle.matrixWorld); flashLight.intensity = 5 * st.flash; } else flashLight.intensity = 0;
    for (const m of casings) { const k = m.userData; if (k.life <= 0) { m.visible = false; continue; } k.life -= dt; k.v.y -= 9.8 * dt; m.position.addScaledVector(k.v, dt); m.rotation.x += k.w.x * dt; m.rotation.y += k.w.y * dt; m.rotation.z += k.w.z * dt; }

    lights(gfx, a2);
  },
  render(gfx) {
    if (!arms || !(show || shieldOn || knifeOn)) return;
    arms.visible = show || knifeOn;   // (behind the Heavy only the shield is drawn)
    const r = gfx.renderer, ac = r.autoClear; r.autoClear = false; r.clearDepth(); r.render(scene, cam); r.autoClear = ac;
  },
};
