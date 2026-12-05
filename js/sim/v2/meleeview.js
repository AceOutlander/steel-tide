// A melee weapon in the first-person hands: plays the keyframe tracks of js/sim/v2/meleeanim.js on a pair of first-person
// arms (js/units/v2/human.js buildSoldier with parts: 'arms') and a weapon from js/units/v2/melee.js. Used by the battle's
// first-person view (js/sim/v2/fpview.js) and by the Armory's preview (js/ui/menus.js), each with arms and a view of its own.
//
//   const v = meleeView()                  one view (its own weapon, scratch state and after-images)
//   v.set(arms, id)                        the weapon `id` in these arms (built again only when it or its model file changes)
//   v.pose(anim, t, len, extra)            the arms and the weapon `t` seconds into `anim` ('' = held still), played over
//                                          `len` seconds. extra: { x, y, z, rx, ry, rz } added to the hand (the view's own
//                                          bob, lag and landing dip: metres and radians). -> the sampled tracks
//   v.blur(k, scene)                       the faint fan of after-images behind the weapon at its fastest (k = the `blur` track)
//   v.knife                                the weapon's Group (null until set)
// How the weapon sits in the hand (in the palm; the Karambit on the index finger's own bone, turning about its ring) is
// MOUNT and seatMelee in js/units/v2/melee.js.
import * as THREE from 'three';
import { poseArms, handBones } from '../../units/v2/human.js';
import { buildMelee, setButterfly, seatMelee, melee, MOUNT } from '../../units/v2/melee.js';
import { sampleMelee } from './meleeanim.js';
import { fparms } from '../../units/v2/fparms.js';
import { MELEE_HANDS } from './handposes.js';

const D2R = Math.PI / 180, _e = new THREE.Euler(), _q = new THREE.Quaternion(), TH = [0, 0, 0];

export function meleeView() {
  let arms = null, knife = null, key = '', ghosts = [], ghostMat = null;
  const P = {}, R = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), curl: 1, index: 1, thumb: 1, pole: 0.5 }, L = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), curl: 0.6, pole: 0.55 };
  const hist = [];   // where the weapon was in the last few drawn frames, for the after-images
  const clear = () => { if (knife && knife.parent) knife.parent.remove(knife); for (const g of ghosts) if (g.parent) g.parent.remove(g); ghosts = []; hist.length = 0; };
  return {
    get knife() { return knife; }, tracks: P,
    set(a, id, skin = '') {   // skin: a knife finish (item 13, js/units/v2/skinlook.js); '' = the plain one
      const k = id + '|' + melee.version + '|' + skin; if (a === arms && k === key && knife && knife.parent) return knife;
      clear(); arms = a; key = k; knife = buildMelee(id, { lod: 0, fp: true, skin: skin || null }); knife.name = 'meleeknife';
      const hb = handBones(arms), onFinger = id === 'karambit' && !!hb.index; (onFinger ? hb.index : hb.hand).add(knife); knife.userData.onFinger = onFinger;
      return knife;
    },
    drop() { clear(); knife = null; key = ''; arms = null; },
    pose(anim, t, len, ex) {
      if (!arms || !knife) return P;
      sampleMelee(knife.userData.id, anim, t, len, P);
      const hp = P['hand.pos'];
      R.pos.set(hp[0] + (ex ? ex.x : 0), hp[1] + (ex ? ex.y : 0), hp[2] + (ex ? ex.z : 0)).sub(arms.position);
      const hq = P['hand.q']; R.q.set(hq[0], hq[1], hq[2], hq[3]); if (ex) R.q.premultiply(_q.setFromEuler(_e.set(ex.rx, ex.ry, ex.rz, 'YXZ')));   // (the view's own small sway, turned on top)
      R.curl = P.fingers; R.index = P.index; R.pole = P['arm.pole']; const tw = MOUNT.thumb, th = P.thumb; TH[0] = tw[0] * th; TH[1] = tw[1] * th; TH[2] = tw[2] * th; R.thumb = TH;
      L.pos.set(MOUNT.left.pos[0], MOUNT.left.pos[1], MOUNT.left.pos[2]).sub(arms.position); L.q.setFromEuler(_e.set(MOUNT.left.rot[0] * D2R, MOUNT.left.rot[1] * D2R, MOUNT.left.rot[2] * D2R, 'XYZ'));
      poseArms(arms, R, L);
      // the fingers of the Blender-built hands (js/units/v2/fparms.js): the weapon's own hold (js/sim/v2/handposes.js), opened
      // and closed part by part by the fingers / index / thumb tracks; the left hand hangs relaxed
      if (fparms.dress(arms)) {
        const hold = MELEE_HANDS[knife.userData.id] || 'fist';
        fparms.set(arms, 1, 'open'); fparms.mix(arms, 1, hold, P.fingers, 'fingers'); fparms.mix(arms, 1, hold, P.index, 'index'); fparms.mix(arms, 1, hold, P.thumb, 'thumb');
        fparms.set(arms, -1, 'relaxed'); fparms.apply(arms, 0);
        // the Karambit's ring goes on the modelled index finger itself (its first bone), not on the stand-in finger bone
        if (knife.userData.onFinger && !knife.userData.seat) { arms.userData.fp.sides[1].B.idx1.add(knife); knife.userData.seat = MOUNT.finger2; }
      }
      seatMelee(knife, P, knife.userData.onFinger, true);
      return P;
    },
    blur(k, scene) {
      if (!knife) return;
      if (!(k > 0.02)) { for (const g of ghosts) g.visible = false; hist.length = 0; return; }
      knife.updateWorldMatrix(true, true);
      if (!ghosts.length) {
        ghostMat = ghostMat || new THREE.MeshBasicMaterial({ color: 0xcfd6dd, transparent: true, opacity: 0.1, depthWrite: false });
        for (let i = 0; i < 3; i++) { const g = buildMelee(knife.userData.id, { lod: 1, fp: true }); g.traverse((m) => { if (m.isMesh) { m.material = ghostMat; m.renderOrder = 3; } }); g.matrixAutoUpdate = false; g.visible = false; scene.add(g); ghosts.push(g); }
      }
      hist.unshift({ m: knife.matrixWorld.clone(), a: P.blade, b: P.bite }); if (hist.length > 4) hist.pop();
      ghosts.forEach((g, i) => { const h = hist[i + 1]; g.visible = !!h; if (!h) return; g.matrix.copy(h.m); if (g.userData.parts) setButterfly(g, h.a, h.b, 0); g.updateMatrixWorld(true); });
      ghostMat.opacity = 0.13 * Math.min(1, k);
    },
  };
}
