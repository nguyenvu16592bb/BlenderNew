// tests/test-88-89-mirror-direction.mjs — RIGA 2.4 AUTOMIRROR + BONEDIRECTION (module 88–89)
// Node-only, khong browser, khong three. Chay: node tests/test-88-89-mirror-direction.mjs
// Exit 1 khi co FAIL. Do that: sai so mirror (do/mm, muc tieu ~0), goc lech
// aim (do, muc tieu < 1), do lech curve (mm), ten khong quy uoc bao dung ly do,
// preset/shape sau mirror, IK/FK blend khong doi sau mirror.
import assert from 'node:assert/strict';

import { createBoneShape } from '../js/riga2/87-bone-shapes.js';
import {
  MIRROR_PLANES, mirrorBoneName, sideOfName, detectMirrorPairs,
  listUnmirrorable, mirrorPosition, mirrorEulerDeg, mirrorPose,
  mirrorSkeleton, previewMirrorSkeleton, mirrorClip, measureMirrorSymmetry,
  mirrorWeights, mirrorConstraint, mirrorConstraints, mirrorIkChain,
  mirrorShape, mirrorShapes, verifyBlendPreserved,
} from '../js/riga2/88-auto-mirror.js';
import {
  angleBetweenDeg, rotationBetweenVectors, rotateVecByAxisAngle,
  boneDirectionOf, aimDirectionResidualDeg, aimBone, updateAimStep,
  velocityDirection, boneVelocityDirection, alignBoneToGround,
  alignBoneToGravity, autoRollBone, sampleCatmullRom,
  measureCurveDeviation, curveFollowChain, shapeForward,
  rotateShapeWithAim, checkShapeDirectionAfterAim,
} from '../js/riga2/89-bone-direction.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    pass++;
    console.log(`PASS ${name}`);
  } catch (e) {
    fail++;
    failures.push(name);
    console.log(`FAIL ${name} — ${e.message}`);
  }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const approxVec = (a, b, tol, label) => {
  assert.equal(a.length, 3);
  for (let i = 0; i < 3; i++) approx(a[i], b[i], tol, `${label}[${i}]`);
};

// Fixture: skeleton doi xung _L/_R + xuong giua + xuong le khong doi xuong.
const skel = { bones: [
  { name: 'hips', parent: null, pos: [0, 1.0, 0], rollDeg: 0, lengthM: 0.15, role: 'bone' },
  { name: 'spine', parent: 'hips', pos: [0, 1.15, 0], rollDeg: 0, lengthM: 0.3, role: 'bone' },
  { name: 'upperArm_L', parent: 'spine', pos: [-0.2, 1.4, 0], rollDeg: 10, lengthM: 0.28, role: 'deform' },
  { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.48, 1.4, 0], rollDeg: 0, lengthM: 0.26, role: 'deform' },
  { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.74, 1.4, 0], rollDeg: 0, lengthM: 0.08, role: 'deform' },
  { name: 'upperArm_R', parent: 'spine', pos: [0.2, 1.4, 0], rollDeg: -10, lengthM: 0.28, role: 'deform' },
  { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.48, 1.4, 0], rollDeg: 0, lengthM: 0.26, role: 'deform' },
  { name: 'hand_R', parent: 'lowerArm_R', pos: [0.74, 1.4, 0], rollDeg: 0, lengthM: 0.08, role: 'deform' },
  { name: 'upperLeg_L', parent: 'hips', pos: [-0.1, 1.0, 0], rollDeg: 0, lengthM: 0.45, role: 'deform' },
  { name: 'upperLeg_R', parent: 'hips', pos: [0.1, 1.0, 0], rollDeg: 0, lengthM: 0.45, role: 'deform' },
  { name: 'tail', parent: 'hips', pos: [0, 1.0, -0.2], rollDeg: 0, lengthM: 0.3, role: 'bone' },
  { name: 'wing_L', parent: 'spine', pos: [-0.3, 1.3, -0.1], rollDeg: 0, lengthM: 0.4, role: 'bone' },
] };

const poseA = {
  upperArm_L: { rotDeg: [10, 20, 30] },
  upperArm_R: { rotDeg: [40, 50, 60] },
  lowerArm_L: { rotDeg: [0, 0, -45] },
  lowerArm_R: { rotDeg: [0, 0, 45] },
  hips: { rotDeg: [0, 5, 0], pos: [0.1, 1.0, 0] },
};

// ===========================================================================
// 88 — NHAN DANG TEN TRAI/PHAI
// ===========================================================================
check('88 mirrorBoneName: _L/_R, .L/.R, -L/-R, Left/Right, L_/R_ doi dung', () => {
  assert.deepEqual(mirrorBoneName('upperArm_L'), { name: 'upperArm_R', reason: null });
  assert.deepEqual(mirrorBoneName('upperArm_R'), { name: 'upperArm_L', reason: null });
  assert.equal(mirrorBoneName('hand.L').name, 'hand.R');
  assert.equal(mirrorBoneName('hand.R').name, 'hand.L');
  assert.equal(mirrorBoneName('leg-L').name, 'leg-R');
  assert.equal(mirrorBoneName('armLeft').name, 'armRight');
  assert.equal(mirrorBoneName('armRight').name, 'armLeft');
  assert.equal(mirrorBoneName('LeftLeg').name, 'RightLeg');
  assert.equal(mirrorBoneName('RightLeg').name, 'LeftLeg');
  assert.equal(mirrorBoneName('L_finger').name, 'R_finger');
  assert.equal(mirrorBoneName('R_finger').name, 'L_finger');
  const none = mirrorBoneName('hips');
  assert.equal(none.name, null);
  assert.ok(none.reason.includes('hậu tố'), `ly do ro rang: ${none.reason}`);
  assert.equal(mirrorBoneName('').name, null);
  assert.equal(sideOfName('upperArm_L'), 'L');
  assert.equal(sideOfName('armRight'), 'R');
  assert.equal(sideOfName('hips'), 'C');
  assert.equal(sideOfName('LeftLeg'), 'L');
});
check('88 detectMirrorPairs: 4 cap + 2 xuong giua + wing_L le khong doi xuong', () => {
  const d = detectMirrorPairs(skel);
  assert.equal(d.pairs.length, 4, `4 cap: ${JSON.stringify(d.pairs)}`);
  assert.deepEqual(d.pairs.map((p) => p.left).sort(),
    ['lowerArm_L', 'upperArm_L', 'upperLeg_L', 'hand_L'].sort());
  assert.deepEqual(d.center.sort(), ['hips', 'spine', 'tail'].sort());
  assert.equal(d.unpaired.length, 1);
  assert.equal(d.unpaired[0].name, 'wing_L');
  assert.ok(d.unpaired[0].reason.includes('wing_R'), `ly do neu ten doi xuong: ${d.unpaired[0].reason}`);
  const un = listUnmirrorable(skel);
  assert.deepEqual(un, d.unpaired);
  console.log(`  (4 cap doi xung, giua: hips/spine/tail, le: wing_L — thieu wing_R)`);
});

// ===========================================================================
// 88 — GUONG VI TRI / XOAY
// ===========================================================================
check('88 mirrorPosition/mirrorEulerDeg: dao dung truc; xoay don truc dao dau dung', () => {
  assert.deepEqual(mirrorPosition([0.2, 1.4, -0.3], 'YZ'), [-0.2, 1.4, -0.3]);
  assert.deepEqual(mirrorPosition([0.2, 1.4, -0.3], 'XZ'), [0.2, -1.4, -0.3]);
  assert.deepEqual(mirrorPosition([0.2, 1.4, -0.3], 'XY'), [0.2, 1.4, 0.3]);
  assert.deepEqual(mirrorEulerDeg([45, 0, 0], 'YZ'), [45, 0, 0], 'xoay X giu nguyen qua YZ');
  assert.deepEqual(mirrorEulerDeg([0, 30, 0], 'YZ'), [0, -30, 0], 'xoay Y dao dau qua YZ');
  assert.deepEqual(mirrorEulerDeg([0, 0, 40], 'YZ'), [0, 0, -40], 'xoay Z dao dau qua YZ');
  assert.deepEqual(mirrorEulerDeg([0, 0, 0], 'YZ'), [0, 0, 0]);
  assert.throws(() => mirrorPosition([0, 0], 'YZ'), /pos phải là/);
  assert.throws(() => mirrorEulerDeg([10, 20, 30], 'XX'), /mặt phẳng mirror/);
  assert.equal(Object.keys(MIRROR_PLANES).length, 3);
});
check('88 mirrorEulerDeg: guong 2 lan tra ve goc (sai so ~0)', () => {
  const e = [30, 20, 10];
  const twice = mirrorEulerDeg(mirrorEulerDeg(e, 'YZ'), 'YZ');
  approxVec(twice, e, 0.001, 'guong 2 lan YZ');
  const twiceXZ = mirrorEulerDeg(mirrorEulerDeg(e, 'XZ'), 'XZ');
  approxVec(twiceXZ, e, 0.001, 'guong 2 lan XZ');
  const twiceXY = mirrorEulerDeg(mirrorEulerDeg([-15, 70, -25], 'XY'), 'XY');
  approxVec(twiceXY, [-15, 70, -25], 0.001, 'guong 2 lan XY');
});

// ===========================================================================
// 88 — GUONG POSE / SKELETON / CLIP + DO SAI SO DOI XUNG
// ===========================================================================
check('88 mirrorPose: doi ten cap + guong xoay; xuong giua giu ten; le -> skipped', () => {
  const m = mirrorPose(poseA);
  approxVec(m.pose.upperArm_R.rotDeg, mirrorEulerDeg([10, 20, 30], 'YZ'), 0.001, 'arm_R nhan xoay guong cua arm_L');
  approxVec(m.pose.upperArm_L.rotDeg, mirrorEulerDeg([40, 50, 60], 'YZ'), 0.001, 'arm_L nhan xoay guong cua arm_R');
  assert.deepEqual(m.pose.hips.pos, [-0.1, 1.0, 0], 'hips pos dao X');
  approxVec(m.pose.hips.rotDeg, mirrorEulerDeg([0, 5, 0], 'YZ'), 0.001, 'hips xoay guong');
  assert.equal(m.skipped.length, 0, 'poseA khong co xuong le');
  const withOrphan = mirrorPose({ ...poseA, wing_L: { rotDeg: [5, 0, 0] } });
  assert.equal(withOrphan.skipped.length, 1);
  assert.equal(withOrphan.skipped[0].bone, 'wing_L');
  assert.ok(withOrphan.skipped[0].reason.includes('wing_R'));
  assert.equal(withOrphan.pose.wing_L, undefined, 'xuong le khong co trong pose guong');
  const twice = mirrorPose(mirrorPose(poseA).pose);
  for (const b of Object.keys(poseA)) {
    approxVec(twice.pose[b].rotDeg, poseA[b].rotDeg, 0.001, `guong pose 2 lan ${b}`);
  }
  assert.throws(() => mirrorPose(null), /pose phải là object/);
});
check('88 mirrorSkeleton: doi ten + dao X; guong 2 lan tra ve goc; preview chua ap dung', () => {
  const r = mirrorSkeleton(skel);
  assert.equal(r.ok, true);
  assert.equal(r.pairs.length, 4);
  assert.equal(r.unpaired.length, 1);
  const byName = new Map(r.skeleton.bones.map((b) => [b.name, b]));
  assert.deepEqual(byName.get('upperArm_R').pos, [0.2, 1.4, 0], 'upperArm_R o vi tri cu cua _L dao X');
  assert.deepEqual(byName.get('upperArm_L').pos, [-0.2, 1.4, 0]);
  assert.equal(byName.get('upperArm_R').rollDeg, 10, 'roll cua _R moi = roll _L cu (10)');
  assert.equal(byName.get('upperArm_L').rollDeg, -10, 'roll cua _L moi = roll _R cu (-10)');
  assert.equal(byName.get('lowerArm_R').parent, 'upperArm_R', 'parent doi ten theo');
  assert.deepEqual(byName.get('hips').pos, [0, 1.0, 0], 'hips giua giu vi tri (x=0)');
  assert.deepEqual(byName.get('tail').pos, [0, 1.0, -0.2], 'tail giua giu nguyen');
  assert.equal(r.skeleton.bones.length, 12, 'so xuong khong doi');
  const twice = mirrorSkeleton(r.skeleton);
  const orig = new Map(skel.bones.map((b) => [b.name, b]));
  for (const b of twice.skeleton.bones) {
    approxVec(b.pos, orig.get(b.name).pos, 1e-6, `guong skeleton 2 lan ${b.name}`);
    assert.equal(b.rollDeg, orig.get(b.name).rollDeg, `roll 2 lan ${b.name}`);
  }
  const preview = previewMirrorSkeleton(skel);
  assert.equal(preview.applied, false, 'preview chua ap dung');
  assert.equal(preview.summary.totalBones, 12);
  assert.equal(preview.summary.mirroredPairs, 4);
  assert.equal(preview.summary.mirroredBones, 8);
  assert.equal(preview.summary.centerBones, 3);
  assert.equal(preview.summary.unmirrorable, 1);
  assert.deepEqual(skel.bones[2].pos, [-0.2, 1.4, 0], 'input khong bi doi sau preview');
  const bad = mirrorSkeleton({ bones: 'khong phai mang' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length > 0);
  console.log(`  (mirror skeleton: 4 cap doi ten, roll doi nhau 10/-10, guong 2 lan ve goc)`);
});
check('88 mirrorClip: track doi ten + guong tung frame; sai so doi xung ~0', () => {
  const clip = { name: 'Walk', tracks: {
    upperArm_L: { times: [0, 1], rotationsDeg: [[0, 0, 0], [10, 20, 30]] },
    upperArm_R: { times: [0, 1], rotationsDeg: [[0, 0, 0], [40, 50, 60]] },
    hips: { times: [0, 1], rotationsDeg: [[0, 0, 0], [0, 5, 0]], positions: [[0.1, 1.0, 0], [0.1, 1.1, 0]] },
    wing_L: { times: [0], rotationsDeg: [[5, 0, 0]] },
  } };
  const m = mirrorClip(clip);
  assert.deepEqual(m.clip.tracks.upperArm_R.rotationsDeg[1], mirrorEulerDeg([10, 20, 30], 'YZ'));
  assert.deepEqual(m.clip.tracks.upperArm_L.rotationsDeg[1], mirrorEulerDeg([40, 50, 60], 'YZ'));
  assert.deepEqual(m.clip.tracks.hips.positions, [[-0.1, 1.0, 0], [-0.1, 1.1, 0]], 'hips positions dao X');
  assert.equal(m.skipped.length, 1);
  assert.equal(m.skipped[0].track, 'wing_L');
  assert.ok(m.skipped[0].reason.includes('wing_R'));
  assert.equal(m.clip.tracks.wing_L, undefined);
  // Do sai so doi xung: pose guong so voi chinh no -> ~0.
  const mirroredPose = mirrorPose(poseA).pose;
  const sym = measureMirrorSymmetry(poseA, mirroredPose);
  assert.ok(sym.maxAngleDiffDeg < 0.001, `sai so goc doi xung ${sym.maxAngleDiffDeg} do`);
  assert.ok(sym.maxPosDiffMm < 0.001, `sai so vi tri doi xung ${sym.maxPosDiffMm} mm`);
  assert.equal(sym.symmetric, true);
  assert.equal(sym.comparedBones, 5);
  // Doi chung: poseA so voi chinh no -> khong doi xung.
  const asym = measureMirrorSymmetry(poseA, poseA);
  assert.equal(asym.symmetric, false);
  assert.ok(asym.maxAngleDiffDeg > 1, `poseA tu doi xung lech ${asym.maxAngleDiffDeg} do`);
  assert.ok(asym.maxPosDiffMm > 1, `poseA tu doi xung lech vi tri ${asym.maxPosDiffMm} mm`);
  assert.throws(() => mirrorClip({}), /clip cần tracks/);
  console.log(`  (clip mirror: sai so doi xung goc ${sym.maxAngleDiffDeg} do, vi tri ${sym.maxPosDiffMm} mm)`);
});

// ===========================================================================
// 88 — GUONG WEIGHT / CONSTRAINT / CHUOI IK
// ===========================================================================
check('88 mirrorWeights: bone map + per-vertex doi ten, giu gia tri', () => {
  const w = mirrorWeights({ upperArm_L: 0.8, upperArm_R: 0.2, spine: 1.0 });
  assert.deepEqual(w.weights, { upperArm_R: 0.8, upperArm_L: 0.2, spine: 1.0 });
  assert.equal(w.skipped.length, 0);
  const orphan = mirrorWeights({ wing_L: 0.5 });
  assert.equal(orphan.weights.wing_L, 0.5, 'le giu nguyen ten');
  assert.equal(orphan.skipped.length, 1);
  assert.ok(orphan.skipped[0].reason.includes('wing_R'));
  const v = mirrorWeights({ 0: { upperArm_L: 0.7, spine: 0.3 }, 1: { upperArm_R: 1.0 } });
  assert.deepEqual(v.weights, { 0: { upperArm_R: 0.7, spine: 0.3 }, 1: { upperArm_L: 1.0 } });
  assert.throws(() => mirrorWeights([1, 2]), /weights phải là object/);
});
check('88 mirrorConstraint + mirrorIkChain: doi ten xuong + dao vi tri pole/target', () => {
  const c = mirrorConstraint({ type: 'aim', source: 'upperArm_L', target: 'hand_R', targetPos: [-0.74, 1.4, 0.2], influence: 0.8 });
  assert.equal(c.source, 'upperArm_R');
  assert.equal(c.target, 'hand_L');
  assert.deepEqual(c.targetPos, [0.74, 1.4, 0.2]);
  assert.equal(c.influence, 0.8, 'truong khac giu nguyen');
  const center = mirrorConstraint({ type: 'limit', source: 'hips', targetPos: [0.1, 1, 0] });
  assert.equal(center.source, 'hips', 'xuong giua giu ten');
  assert.deepEqual(center.targetPos, [-0.1, 1, 0]);
  const list = mirrorConstraints([c, center]);
  assert.equal(list.length, 2);
  const chain = mirrorIkChain({
    name: 'arm_L', root: 'upperArm_L', mid: 'lowerArm_L', end: 'hand_L',
    effector: 'hand_L', polePos: [-0.3, 1.4, -0.3], targetPos: [-0.74, 1.4, 0],
  });
  assert.equal(chain.name, 'arm_R');
  assert.equal(chain.root, 'upperArm_R');
  assert.equal(chain.mid, 'lowerArm_R');
  assert.equal(chain.end, 'hand_R');
  assert.deepEqual(chain.polePos, [0.3, 1.4, -0.3]);
  assert.deepEqual(chain.targetPos, [0.74, 1.4, 0]);
  assert.throws(() => mirrorIkChain(null), /chain phải là object/);
});

// ===========================================================================
// 88 — TICH HOP SHAPE + IK/FK BLEND
// ===========================================================================
check('88 mirrorShape/mirrorShapes: shape guong theo; guong 2 lan ve goc', () => {
  const s = createBoneShape('arrow', { size: [0.05, 0.16, 0.05], rotationDeg: [0, 30, 0], color: '#e63946', opacity: 0.9 });
  const m = mirrorShape(s);
  assert.equal(m.type, 'arrow');
  assert.deepEqual(m.size, [0.05, 0.16, 0.05], 'size giu nguyen');
  assert.deepEqual(m.rotationDeg, [0, -30, 0], 'rotation Y dao dau');
  assert.equal(m.color, '#e63946');
  assert.equal(m.opacity, 0.9);
  const twice = mirrorShape(mirrorShape(s));
  assert.deepEqual(twice, s, 'guong shape 2 lan ve goc');
  const shapes = {
    ik_hand_L: createBoneShape('arrow', { rotationDeg: [0, 30, 0] }),
    ik_hand_R: createBoneShape('arrow', { rotationDeg: [0, -30, 0] }),
    hips: createBoneShape('box', { rotationDeg: [0, 10, 0] }),
  };
  const ms = mirrorShapes(shapes);
  assert.deepEqual(ms.shapes.ik_hand_R.rotationDeg, [0, -30, 0], 'shape _R nhan shape guong cua _L');
  assert.deepEqual(ms.shapes.ik_hand_L.rotationDeg, [0, 30, 0]);
  assert.deepEqual(ms.shapes.hips.rotationDeg, [0, -10, 0], 'shape giua guong rotation');
  assert.throws(() => mirrorShape({}), /shape phải là object/);
  assert.throws(() => mirrorShapes([]), /shapes phải là object/);
});
check('88 verifyBlendPreserved: mirror doi ten chain nhung weight khong doi', () => {
  const before = { arm_L: 0.7, arm_R: 0.7, leg_L: 0.3, leg_R: 0.3 };
  const after = { arm_R: 0.7, arm_L: 0.7, leg_R: 0.3, leg_L: 0.3 };
  const v = verifyBlendPreserved(before, after);
  assert.equal(v.preserved, true);
  assert.equal(v.maxDelta, 0);
  assert.equal(v.details.length, 4);
  const changed = verifyBlendPreserved(before, { arm_R: 0.9, arm_L: 0.7, leg_R: 0.3, leg_L: 0.3 });
  assert.equal(changed.preserved, false);
  approx(changed.maxDelta, 0.2, 1e-9, 'delta blend 0,2');
  assert.equal(changed.details.find((d) => d.chain === 'arm_L').ok, false);
  const missing = verifyBlendPreserved(before, { arm_R: 0.7 });
  assert.equal(missing.preserved, false);
  assert.ok(missing.details.some((d) => d.reason && d.reason.includes('không có blend weight')));
  const objForm = verifyBlendPreserved({ arm_L: { ik: 0.6, fk: 0.4 } }, { arm_R: { ik: 0.6, fk: 0.4 } });
  assert.equal(objForm.preserved, true, 'dang {ik, fk} van so duoc');
});

// ===========================================================================
// 89 — TOAN HUONG + AIM
// ===========================================================================
check('89 angleBetweenDeg/rotationBetweenVectors: 90 do, nguoc nhau 180 do', () => {
  assert.equal(angleBetweenDeg([1, 0, 0], [0, 1, 0]), 90);
  assert.equal(angleBetweenDeg([0, 1, 0], [0, 1, 0]), 0);
  assert.equal(angleBetweenDeg([1, 0, 0], [-1, 0, 0]), 180);
  const r = rotationBetweenVectors([1, 0, 0], [0, 1, 0]);
  assert.equal(r.angleDeg, 90);
  approxVec(r.axis, [0, 0, 1], 1e-9, 'truc quay Z');
  const opp = rotationBetweenVectors([1, 0, 0], [-1, 0, 0]);
  assert.equal(opp.angleDeg, 180);
  assert.ok(Math.abs(opp.axis[0]) < 1e-9, 'truc quay 180 do vuong goc huong goc');
  const same = rotationBetweenVectors([0, 1, 0], [0, 1, 0]);
  assert.equal(same.angleDeg, 0);
  const rotated = rotateVecByAxisAngle([1, 0, 0], [0, 0, 1], 90);
  approxVec(rotated, [0, 1, 0], 1e-6, 'xoay X 90 do quanh Z -> Y');
  assert.throws(() => angleBetweenDeg([0, 0, 0], [1, 0, 0]), /bằng 0/);
});
check('89 aimBone: tay trai aim ve target — lech truoc 90 do, sau ~0 do, con giu khoang cach', () => {
  const target = [-0.2, 1.0, 0.4];
  assert.equal(aimDirectionResidualDeg(skel, 'upperArm_L', target), 90, 'lech truoc aim = 90 do');
  const r = aimBone(skel, 'upperArm_L', target);
  assert.equal(r.ok, true);
  assert.equal(r.angleBeforeDeg, 90);
  assert.ok(r.angleAfterDeg < 0.001, `lech sau aim ${r.angleAfterDeg} do (< 1 do)`);
  assert.equal(r.angleDeg, 90);
  assert.deepEqual(r.movedBones.sort(), ['hand_L', 'lowerArm_L'].sort(), 'chi cay con di chuyen');
  const byName = new Map(r.skeleton.bones.map((b) => [b.name, b]));
  const shoulder = byName.get('upperArm_L').pos;
  const elbow = byName.get('lowerArm_L').pos;
  approx(Math.hypot(elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]), 0.28, 1e-6,
    'khuỷu van cach vai 0,28 m sau aim');
  approxVec(byName.get('upperArm_L').aimDir, [0, -0.707107, 0.707107], 1e-6, 'aimDir chi ve target');
  assert.equal(r.durationMs >= 0, true);
  assert.deepEqual(skel.bones[2].pos, [-0.2, 1.4, 0], 'input khong bi doi');
  const bad = aimBone(skel, 'khongco', target);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length > 0);
  const sameHead = aimBone(skel, 'upperArm_L', [-0.2, 1.4, 0]);
  assert.equal(sameHead.ok, false, 'target trung head -> loi ro rang');
  console.log(`  (aim upperArm_L: lech ${r.angleBeforeDeg} do -> ${r.angleAfterDeg} do, chay ${r.durationMs} ms)`);
});
check('89 aimBone xuong khong con (hand_L): aimDir luu huong, lech sau ~0 do', () => {
  const r = aimBone(skel, 'hand_L', [-0.74, 1.0, 0.3]);
  assert.equal(r.ok, true);
  assert.ok(r.angleAfterDeg < 0.001, `lech sau aim ${r.angleAfterDeg} do`);
  assert.deepEqual(r.movedBones, [], 'khong co con de di chuyen');
  const hand = r.skeleton.bones.find((b) => b.name === 'hand_L');
  approxVec(hand.aimDir, [0, -0.8, 0.6], 1e-6, 'aimDir hand chi ve target');
  assert.equal(boneDirectionOf(r.skeleton, hand)[1] < 0, true, 'huong xuong sau aim chi xuong duoi');
});
check('89 aimBone + upVector: roll tu chinh, residual roll ~0 do', () => {
  const r = aimBone(skel, 'upperArm_L', [-0.2, 1.0, 0.4], { upVector: [0, 0, 1] });
  assert.equal(r.ok, true);
  assert.ok(r.angleAfterDeg < 0.001);
  assert.ok(typeof r.rollDeg === 'number', 'co rollDeg sau aim + up');
  assert.ok(r.rollResidualDeg < 1, `residual roll ${r.rollResidualDeg} do (< 1 do)`);
});
check('89 updateAimStep: 1 buoc keo target — residual ~0, co durationMs that', () => {
  const step = updateAimStep({ skeleton: skel, boneName: 'upperArm_L' }, [-0.2, 1.0, 0.4]);
  assert.equal(step.ok, true);
  assert.ok(step.residualDeg < 0.001, `residual 1 buoc ${step.residualDeg} do`);
  assert.equal(step.angleBeforeDeg, 90);
  assert.equal(typeof step.durationMs, 'number');
  assert.ok(step.durationMs >= 0, 'durationMs do that, khong che so');
  // Keo tiep target khac — buoc 2 van aim dung.
  const step2 = updateAimStep({ skeleton: step.skeleton, boneName: 'upperArm_L' }, [-0.5, 1.2, 0.3]);
  assert.equal(step2.ok, true);
  assert.ok(step2.residualDeg < 0.001, `residual buoc 2 ${step2.residualDeg} do`);
  console.log(`  (updateAimStep: buoc 1 ${step.durationMs} ms, buoc 2 ${step2.durationMs} ms)`);
});

// ===========================================================================
// 89 — VELOCITY / MAT DAT / TRONG LUC / ROLL
// ===========================================================================
check('89 velocityDirection: chay 0,2 m/s, dung yen -> direction null', () => {
  const v = velocityDirection([0, 0, 0], [0.1, 0, 0], 0.5);
  assert.deepEqual(v.direction, [1, 0, 0]);
  assert.equal(v.speedMs, 0.2);
  assert.equal(v.displacementMm, 100);
  const still = velocityDirection([0.5, 1, 0], [0.5, 1, 0], 0.1);
  assert.equal(still.direction, null);
  assert.equal(still.speedMs, 0);
  assert.equal(still.displacementMm, 0);
  const bv = boneVelocityDirection(
    { hand_L: [0, 1, 0], hand_R: [0, 1, 0] },
    { hand_L: [0, 1.2, 0.1], hand_R: [0, 1, 0] },
    'hand_L', 0.2,
  );
  assert.equal(bv.bone, 'hand_L');
  approx(bv.speedMs, Math.hypot(0.2, 0.1) / 0.2, 1e-6, 'toc do tay trai');
  assert.throws(() => velocityDirection([0, 0, 0], [1, 0, 0], 0), /dt phải > 0/);
  assert.throws(() => boneVelocityDirection({ hand_L: [0, 0, 0] }, {}, 'hand_L', 0.1), /thiếu vị trí/);
});
check('89 alignBoneToGround/Gravity: xuong chi theo phap tuyen/trong luc, lech sau ~0', () => {
  const up = alignBoneToGround(skel, 'tail', [0, 1, 0]);
  assert.equal(up.ok, true);
  assert.ok(up.angleAfterDeg < 0.001, `tail theo phap tuyen: lech ${up.angleAfterDeg} do`);
  const down = alignBoneToGravity(skel, 'tail');
  assert.equal(down.ok, true);
  assert.ok(down.angleAfterDeg < 0.001, `tail theo trong luc: lech ${down.angleAfterDeg} do`);
  assert.throws(() => alignBoneToGround(skel, 'tail', [0, 0, 0]), /khác 0/);
});
check('89 autoRollBone: truc doc + up Z -> roll -90 do, residual ~0; up song song -> loi', () => {
  const vertical = { bones: [
    { name: 'spine', parent: null, pos: [0, 1, 0], rollDeg: 0, lengthM: 0.3 },
    { name: 'chest', parent: 'spine', pos: [0, 1.3, 0], rollDeg: 0, lengthM: 0.2 },
  ] };
  const r = autoRollBone(vertical, 'spine', [0, 0, 1]);
  assert.equal(r.ok, true);
  assert.equal(r.rollDeg, -90);
  assert.ok(r.residualDeg < 0.001, `residual roll ${r.residualDeg} do`);
  assert.equal(r.skeleton.bones[0].rollDeg, -90);
  const parallel = autoRollBone(vertical, 'spine', [0, 1, 0]);
  assert.equal(parallel.ok, false, 'up song song truc xuong -> loi');
  assert.ok(parallel.errors[0].includes('song song'));
  const missing = autoRollBone(vertical, 'khongco', [0, 0, 1]);
  assert.equal(missing.ok, false);
});

// ===========================================================================
// 89 — CURVE FOLLOW
// ===========================================================================
check('89 curveFollowChain: 3 xuong len duong cong — do lech max < 0,01 mm', () => {
  const chain = { bones: [
    { name: 'seg_1', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 0.1 },
    { name: 'seg_2', parent: 'seg_1', pos: [0.1, 0, 0], rollDeg: 0, lengthM: 0.1 },
    { name: 'seg_3', parent: 'seg_2', pos: [0.2, 0, 0], rollDeg: 0, lengthM: 0.1 },
    { name: 'seg_3_tip', parent: 'seg_3', pos: [0.3, 0, 0], rollDeg: 0, lengthM: 0.05 },
  ] };
  const curve = [[0, 1, 0], [0.1, 1.15, 0.05], [0.2, 1.0, 0.15], [0.3, 1.2, 0.1]];
  const before = measureCurveDeviation(
    chain.bones.filter((b) => ['seg_1', 'seg_2', 'seg_3'].includes(b.name)).map((b) => b.pos), curve);
  assert.ok(before.maxDeviationMm > 900, `truoc follow lech ${before.maxDeviationMm} mm`);
  const r = curveFollowChain(chain, ['seg_1', 'seg_2', 'seg_3'], curve);
  assert.equal(r.ok, true);
  assert.deepEqual(r.placed, ['seg_1', 'seg_2', 'seg_3']);
  assert.ok(r.deviationMm.max < 0.01, `lech sau follow ${r.deviationMm.max} mm (< 0,01 mm)`);
  assert.ok(r.deviationMm.mean < 0.01, `lech trung binh ${r.deviationMm.mean} mm`);
  const heads = r.skeleton.bones.filter((b) => ['seg_1', 'seg_2', 'seg_3'].includes(b.name));
  assert.deepEqual(heads[0].pos, sampleCatmullRom(curve, 0), 'seg_1 o dau duong cong');
  assert.deepEqual(heads[1].pos, sampleCatmullRom(curve, 0.5), 'seg_2 o giua duong cong');
  assert.deepEqual(heads[2].pos, sampleCatmullRom(curve, 1), 'seg_3 o cuoi duong cong');
  // Xuong con ngoai chain (tip) dich theo delta cua seg_3.
  const tip = r.skeleton.bones.find((b) => b.name === 'seg_3_tip');
  assert.ok(Math.abs(tip.pos[1] - 1.2) < 0.01, 'tip dich theo seg_3 len duong cong');
  const bad = curveFollowChain(chain, ['seg_1', 'khongco'], curve);
  assert.equal(bad.ok, false);
  const short = curveFollowChain(chain, ['seg_1'], [[0, 1, 0]]);
  assert.equal(short.ok, false, 'duong cong < 2 diem -> loi');
  console.log(`  (curve follow: lech ${before.maxDeviationMm} mm -> ${r.deviationMm.max} mm)`);
});
check('89 sampleCatmullRom: dau/cuoi dung diem neo; giua noi suy muot', () => {
  const pts = [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0]];
  assert.deepEqual(sampleCatmullRom(pts, 0), [0, 0, 0]);
  assert.deepEqual(sampleCatmullRom(pts, 1), [3, 0, 0]);
  approxVec(sampleCatmullRom(pts, 0.5), [1.5, 0, 0], 1e-6, 'giua duong thang');
  assert.throws(() => sampleCatmullRom([[0, 0, 0]], 0.5), /ít nhất 2 điểm/);
});

// ===========================================================================
// 89 — TICH HOP SHAPE THEO HUONG
// ===========================================================================
check('89 shape theo huong: forward mac dinh +Y; xoay theo aim thi van chi dung huong', () => {
  const s = createBoneShape('arrow');
  approxVec(shapeForward(s), [0, 1, 0], 1e-9, 'shape forward mac dinh +Y');
  const rot90 = createBoneShape('arrow', { rotationDeg: [0, 0, -90] });
  approxVec(shapeForward(rot90), [1, 0, 0], 1e-6, 'xoay -90 quanh Z -> forward +X');
  // Aim xuong tu +Y sang +X (truc Z, 90 do) — shape xoay theo thi van khop.
  const { axis, angleDeg } = rotationBetweenVectors([0, 1, 0], [1, 0, 0]);
  const moved = rotateShapeWithAim(s, axis, angleDeg);
  const chk = checkShapeDirectionAfterAim(moved, [1, 0, 0]);
  assert.ok(chk.angleDeg < 1, `shape sau aim lech ${chk.angleDeg} do (< 1 do)`);
  assert.equal(chk.aligned, true);
  approxVec(shapeForward(moved), [1, 0, 0], 1e-6, 'shape forward sau aim = +X');
  // Doi chung: shape chua xoay thi lech 90 do.
  const stale = checkShapeDirectionAfterAim(s, [1, 0, 0]);
  assert.equal(stale.angleDeg, 90);
  assert.equal(stale.aligned, false);
  assert.throws(() => checkShapeDirectionAfterAim(s, [0, 0, 0]), /khác 0/);
});
check('89 aimBone + shape: lay truc/goc tu aim roi xoay shape — shape van dung huong', () => {
  const r = aimBone(skel, 'upperArm_L', [-0.2, 1.0, 0.4]);
  assert.equal(r.ok, true);
  const shape = createBoneShape('arrow');
  // Huong xuong truoc aim: ve -X (vai -> khuỷu). Shape goc chi +Y nen
  // truoc het xoay shape ve huong xuong cu (90 do quanh Z), roi ap phep aim.
  const pre = rotateShapeWithAim(shape, [0, 0, 1], 90);
  const preChk = checkShapeDirectionAfterAim(pre, [-1, 0, 0]);
  assert.ok(preChk.angleDeg < 1, `shape truoc aim khop huong cu: ${preChk.angleDeg} do`);
  const post = rotateShapeWithAim(pre, r.axis, r.angleDeg);
  const bone = r.skeleton.bones.find((b) => b.name === 'upperArm_L');
  const postChk = checkShapeDirectionAfterAim(post, bone.aimDir);
  assert.ok(postChk.angleDeg < 1, `shape sau aim khop huong moi: ${postChk.angleDeg} do`);
  assert.equal(postChk.aligned, true);
});

// ===========================================================================
console.log('');
console.log(`TEST 88-89-mirror-direction: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
