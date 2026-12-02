// tests/test-102-auto-rig.mjs — RIGA 2.4 cua so "Auto Rig / Tu dong Rig" (module 102)
// Node-only, khong browser, khong three. Chay: node tests/test-102-auto-rig.mjs
// Exit 1 khi co FAIL. Do that:
//  A. Detection: du khop tren mesh demo (vi tri dung trong nguong mm),
//     mesh thieu tay trai thi bao mat dung cho, mesh lech thi symmetry fail,
//     ngon tay skipped (bbox khong phan giai duoc), orientation +Z.
//  B. Skeleton: du 65 xuong theo thu tu, khong trung ten, goi lai trung ten
//     thi fail, tat weapon/hair thi giam dung so.
//  C. Configuration: tung buoc doi that trang thai (roll/deform/IK/FK/pole/
//     shapes/colors/layers/constraints/drivers/validation), configureFullRig
//     dung dung buoc loi, runFullAutoRig 3 giai doan pass / mesh null fail.
import assert from 'node:assert/strict';

import {
  detectCharacterMesh, detectBodyParts, detectHead, detectNeck, detectShoulder,
  detectElbow, detectWrist, detectHand, detectFingers, detectPelvis, detectHip,
  detectKnee, detectAnkle, detectFoot, detectToe, detectLeftSide, detectRightSide,
  detectSymmetry, detectJointPositions, detectCharacterOrientation,
  detectAllCharacter,
  generateRoot, generateHips, generateSpine, generateChest, generateNeck,
  generateHead, generateArms, generateFingers, generateLegs, generateFeet,
  generateTwistBones, generateFacialBones, generateAuxiliaryBones,
  generateWeaponBones, generateHairBones, generateFullSkeleton,
  autoBoneRollSetup, autoDeformSetup, autoIKSetup, autoFKSetup,
  autoIKFKSwitching, autoPoleVector, autoControllerShapes, autoControllerColors,
  autoControllerLayers, autoConstraints, autoDriverSetup, autoRigValidation,
  configureFullRig, runFullAutoRig,
  SYMMETRY_TOLERANCE_MM, FULL_SKELETON_BONE_COUNT,
  evaluateExpression,
} from '../js/riga2/102-auto-rig.js';
import { measureLandmarks } from '../js/riga2/07-measure-landmarks.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const approxVec = (a, b, tol, label) => {
  assert.ok(Array.isArray(a) && Array.isArray(b) && a.length === 3 && b.length === 3, `${label}: vec3 khong hop le`);
  for (let i = 0; i < 3; i++) approx(a[i], b[i], tol, `${label}[${i}]`);
};

// --- Fixture: mesh nguoi 1.7 m, T-pose, du 6 part (L o -X, R o +X) ----------
function demoMesh() {
  return {
    min: [-0.5, 0, -0.2], max: [0.5, 1.7, 0.2],
    parts: {
      head: { min: [-0.11, 1.48, -0.11], max: [0.11, 1.7, 0.11] },
      torso: { min: [-0.2, 0.9, -0.12], max: [0.2, 1.48, 0.12] },
      arm_L: { min: [-0.48, 1.38, -0.05], max: [-0.2, 1.48, 0.05] },
      arm_R: { min: [0.2, 1.38, -0.05], max: [0.48, 1.48, 0.05] },
      leg_L: { min: [-0.16, 0, -0.06], max: [-0.04, 0.9, 0.06] },
      leg_R: { min: [0.04, 0, -0.06], max: [0.16, 0.9, 0.06] },
    },
  };
}
function missingArmMesh() {
  const m = demoMesh();
  delete m.parts.arm_L;
  return m;
}
function asymmetricMesh() {
  const m = demoMesh();
  // Tay phai dich ra +0.02 m: vai lech 20 mm, khuyu 30 mm, co tay 40 mm.
  m.parts.arm_R = { min: [0.22, 1.38, -0.05], max: [0.52, 1.48, 0.05] };
  return m;
}
function fingerPartsMesh() {
  const m = demoMesh();
  m.parts.fingers_L = { min: [-0.55, 1.3, -0.03], max: [-0.48, 1.38, 0.03] };
  m.parts.fingers_R = { min: [0.48, 1.3, -0.03], max: [0.55, 1.38, 0.03] };
  return m;
}
function positionsOnlyMesh() {
  const { min, max } = demoMesh();
  const positions = [];
  for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]]) {
    positions.push(x, y, z);
  }
  return { positions };
}
// --- A. Detection ------------------------------------------------------------
check('A1 detectCharacterMesh: cao 1.7 m, tam dung, found', () => {
  const r = detectCharacterMesh(demoMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.found, true);
  approx(r.value, 1.7, 0.002, 'heightM');
  approxVec(r.position, [0, 0.85, 0], 0.002, 'center');
  approx(r.confidence, 0.95, 0.001, 'confidence');
});
check('A2 detectCharacterMesh: mesh null thi fail (khong nem loi)', () => {
  const r = detectCharacterMesh(null);
  assert.equal(r.status, 'fail');
  assert.equal(r.found, false);
});
check('A3 detectCharacterMesh: mesh chi co vertex van do duoc bbox', () => {
  const r = detectCharacterMesh(positionsOnlyMesh());
  assert.equal(r.status, 'pass');
  approx(r.value, 1.7, 0.002, 'heightM tu vertex');
});
check('A4 detectBodyParts: du 6 part', () => {
  const r = detectBodyParts(demoMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 6);
  assert.equal(r.unit, 'parts');
  assert.deepEqual(r.details.missingParts, []);
});
check('A5 detectBodyParts: thieu arm_L thi bao mat dung cho', () => {
  const r = detectBodyParts(missingArmMesh());
  assert.equal(r.status, 'fail');
  assert.equal(r.value, 5);
  assert.deepEqual(r.details.missingParts, ['arm_L']);
});
check('A6 detectHead/detectNeck: vi tri dung mm', () => {
  const head = detectHead(demoMesh());
  assert.equal(head.status, 'pass');
  approxVec(head.position, [0, 1.59, 0], 0.002, 'headCenter');
  const neck = detectNeck(demoMesh());
  assert.equal(neck.status, 'pass');
  approxVec(neck.position, [0, 1.48, 0], 0.002, 'neck');
});
check('A7 detectShoulder/Elbow/Wrist/Hand: khoang cach dung mm', () => {
  const sh = detectShoulder(demoMesh());
  assert.equal(sh.status, 'pass');
  approx(sh.value, 400, 1, 'shoulder width mm');
  approxVec(sh.position, [0, 1.43, 0], 0.002, 'shoulder mid');
  const el = detectElbow(demoMesh());
  assert.equal(el.status, 'pass');
  approx(el.value, 680, 1, 'elbow distance mm');
  const wr = detectWrist(demoMesh());
  assert.equal(wr.status, 'pass');
  approx(wr.value, 960, 1, 'wrist distance mm');
  const ha = detectHand(demoMesh());
  assert.equal(ha.status, 'pass');
  approx(ha.value, 960, 1, 'hand distance mm');
});
check('A8 detectPelvis/Hip/Knee/Ankle/Foot/Toe: vi tri + khoang cach dung', () => {
  const pe = detectPelvis(demoMesh());
  assert.equal(pe.status, 'pass');
  approxVec(pe.position, [0, 0.9, 0], 0.002, 'pelvis');
  const hip = detectHip(demoMesh());
  assert.equal(hip.status, 'pass');
  approx(hip.value, 200, 1, 'hip distance mm');
  const knee = detectKnee(demoMesh());
  assert.equal(knee.status, 'pass');
  approx(knee.value, 200, 1, 'knee distance mm');
  approxVec(knee.position, [0, 0.45, 0], 0.002, 'knee mid');
  const ank = detectAnkle(demoMesh());
  assert.equal(ank.status, 'pass');
  approx(ank.value, 200, 1, 'ankle distance mm');
  const foot = detectFoot(demoMesh());
  assert.equal(foot.status, 'pass');
  approx(foot.value, 200, 1, 'foot distance mm');
  const toe = detectToe(demoMesh());
  assert.equal(toe.status, 'pass');
  assert.equal(toe.found, true);
  assert.equal(toe.confidence, 0.7); // derived, cap 0.70
});
check('A9 detectFingers: bbox thi skipped (khong bao gia); co part fingers thi found', () => {
  const r = detectFingers(demoMesh());
  assert.equal(r.status, 'skipped');
  assert.equal(r.found, false);
  const r2 = detectFingers(fingerPartsMesh());
  assert.equal(r2.status, 'pass');
  assert.equal(r2.found, true);
  assert.equal(r2.value, 10);
});
check('A10 detectLeftSide/RightSide: du 8 khop moi ben', () => {
  const l = detectLeftSide(demoMesh());
  assert.equal(l.status, 'pass');
  assert.equal(l.value, 8);
  const r = detectRightSide(demoMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 8);
});
check('A11 detectLeftSide: thieu tay trai thi fail + liet ke dung khop thieu', () => {
  const l = detectLeftSide(missingArmMesh());
  assert.equal(l.status, 'fail');
  assert.equal(l.value, 4);
  assert.deepEqual(l.details.missing, ['shoulder_L', 'elbow_L', 'wrist_L', 'hand_L']);
  const r = detectRightSide(missingArmMesh());
  assert.equal(r.status, 'pass');
});
check('A12 detectSymmetry: mesh doi xung thi 0 mm pass; mesh lech thi fail', () => {
  const s = detectSymmetry(demoMesh());
  assert.equal(s.status, 'pass');
  approx(s.value, 0, 0.5, 'max symmetry error mm');
  assert.equal(s.details.toleranceMm, SYMMETRY_TOLERANCE_MM);
  const s2 = detectSymmetry(asymmetricMesh());
  assert.equal(s2.status, 'fail');
  approx(s2.value, 40, 0.5, 'max symmetry error mm (lech)');
  assert.ok(s2.value > SYMMETRY_TOLERANCE_MM);
});
check('A13 detectJointPositions: tim du 23/23 khop tren mesh demo', () => {
  const r = detectJointPositions(demoMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 23);
  assert.equal(r.details.joints.length, 23);
  assert.deepEqual(r.details.missing, []);
  const kneeL = r.details.joints.find((j) => j.name === 'knee_L');
  approxVec(kneeL.position, [-0.1, 0.45, 0], 0.002, 'knee_L');
});
check('A14 detectJointPositions: thieu tay trai thi con 19/23', () => {
  const r = detectJointPositions(missingArmMesh());
  assert.equal(r.value, 19);
  assert.deepEqual(r.details.missing, ['shoulder_L', 'elbow_L', 'wrist_L', 'hand_L']);
});
check('A15 detectCharacterOrientation: mat +Z, goc 0 do', () => {
  const r = detectCharacterOrientation(demoMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.details.facing, 'front (+Z)');
  assert.equal(r.value, 0);
});
check('A16 detectAllCharacter: demo 19 found / 0 missing / 1 skipped (fingers)', () => {
  const d = detectAllCharacter(demoMesh());
  assert.equal(d.status, 'pass');
  assert.equal(d.total, 20);
  assert.equal(d.found, 19);
  assert.deepEqual(d.missing, []);
  assert.deepEqual(d.skipped, ['fingers']);
  assert.equal(d.jointsFound, 23);
  approx(d.heightM, 1.7, 0.002, 'heightM');
  assert.equal(d.progress.length, 20);
});
check('A17 detectAllCharacter: thieu tay trai thi 13 found / 6 missing / 1 skipped', () => {
  const d = detectAllCharacter(missingArmMesh());
  assert.equal(d.status, 'partial');
  assert.equal(d.found, 13);
  assert.deepEqual(d.missing, ['bodyParts', 'shoulder', 'elbow', 'wrist', 'hand', 'leftSide']);
  assert.deepEqual(d.skipped, ['fingers']);
  assert.equal(d.jointsFound, 19);
});
check('A18 detectAllCharacter: mesh null thi nem loi (runFullAutoRig bat duoc)', () => {
  assert.throws(() => detectAllCharacter(null), /mesh/);
  assert.throws(() => detectAllCharacter({ min: [0, 0, 0], max: [0, 0, 0] }), /chieu cao/);
});

// --- B. Skeleton -------------------------------------------------------------
const measured = measureLandmarks(demoMesh());

check('B1 generateFullSkeleton: du 65 xuong, thu tu root -> hair_03', () => {
  const r = generateFullSkeleton(demoMesh(), measured);
  assert.equal(r.status, 'pass');
  assert.equal(r.totalBones, FULL_SKELETON_BONE_COUNT);
  assert.equal(r.totalBones, 65);
  assert.equal(r.created[0], 'root');
  assert.equal(r.created[r.created.length - 1], 'hair_03');
  assert.equal(new Set(r.created).size, r.created.length, 'khong trung ten');
  assert.equal(r.skeleton.bones.length, 65);
  // Moi parent deu ton tai trong skeleton.
  const names = new Set(r.skeleton.bones.map((b) => b.name));
  for (const b of r.skeleton.bones) {
    assert.ok(b.parent === null || names.has(b.parent), `parent thieu: ${b.name} -> ${b.parent}`);
    assert.ok(b.lengthM > 0, `${b.name} lengthM > 0`);
  }
});
check('B2 generateFullSkeleton: so xuong tung buoc dung', () => {
  const r = generateFullSkeleton(demoMesh(), measured);
  const byStep = Object.fromEntries(r.steps.map((s) => [s.step, s.created.length]));
  assert.deepEqual(byStep, {
    root: 1, hips: 1, spine: 1, chest: 1, neck: 1, head: 1,
    arms: 8, fingers: 20, legs: 4, feet: 4, twistBones: 8,
    facialBones: 5, auxiliaryBones: 4, weaponBones: 3, hairBones: 3,
  });
});
check('B3 generateFullSkeleton: vi tri xuong = landmark do that', () => {
  const r = generateFullSkeleton(demoMesh(), measured);
  const byName = Object.fromEntries(r.skeleton.bones.map((b) => [b.name, b]));
  approxVec(byName.hips.pos, [0, 0.9, 0], 0.002, 'hips');
  approxVec(byName.head.pos, [0, 1.59, 0], 0.002, 'head');
  approxVec(byName.lowerArm_L.pos, [-0.34, 1.43, 0], 0.002, 'lowerArm_L (khuyu)');
  approxVec(byName.lowerLeg_R.pos, [0.1, 0.45, 0], 0.002, 'lowerLeg_R (goi)');
  approxVec(byName.root.pos, [0, 0, 0], 0.002, 'root');
  assert.equal(byName.lowerArm_L.hingeAxis, 'z');
  assert.equal(byName.lowerLeg_R.hingeAxis, 'x');
});
check('B4 generateFullSkeleton: tat weapon/hair thi giam dung so', () => {
  const noWeapon = generateFullSkeleton(demoMesh(), measured, { includeWeapon: false });
  assert.equal(noWeapon.status, 'pass');
  assert.equal(noWeapon.totalBones, 62);
  const noHair = generateFullSkeleton(demoMesh(), measured, { includeHair: false });
  assert.equal(noHair.totalBones, 62);
  const neither = generateFullSkeleton(demoMesh(), measured, { includeWeapon: false, includeHair: false });
  assert.equal(neither.totalBones, 59);
  assert.equal(neither.steps.find((s) => s.step === 'weaponBones').status, 'skipped');
});
check('B5 generateFullSkeleton: nhan detectAllCharacter lam detected van du 65', () => {
  const d = detectAllCharacter(demoMesh());
  const r = generateFullSkeleton(demoMesh(), d);
  assert.equal(r.status, 'pass');
  assert.equal(r.totalBones, 65);
});
check('B6 generateArms tren skeleton rong thi fail (thieu parent chest)', () => {
  const r = generateArms({ bones: [] }, measured);
  assert.equal(r.status, 'fail');
  assert.match(r.details.error, /chest/);
  assert.equal(r.skeleton.bones.length, 0);
});
check('B7 generateArms 2 lan tren cung skeleton thi fail (trung ten)', () => {
  let skel = { bones: [] };
  for (const fn of [generateRoot, generateHips, generateSpine, generateChest]) {
    const r = fn(skel, measured);
    assert.equal(r.status, 'pass', `buoc ${fn.name} phai pass`);
    skel = r.skeleton;
  }
  const first = generateArms(skel, measured);
  assert.equal(first.status, 'pass');
  assert.equal(first.created.length, 8);
  const second = generateArms(first.skeleton, measured);
  assert.equal(second.status, 'fail');
  assert.match(second.details.error, /tồn tại/);
});
check('B8 generateFingers: 20 xuong, parent hand, do dai ti le chieu cao', () => {
  let skel = generateFullSkeleton(demoMesh(), measured).skeleton;
  const byName = Object.fromEntries(skel.bones.map((b) => [b.name, b]));
  assert.equal(byName.thumb_L_1.parent, 'hand_L');
  assert.equal(byName.middle_R_2.parent, 'middle_R_1');
  approx(byName.thumb_L_1.lengthM, 0.05 * 0.55, 0.001, 'thumb seg1');
  approx(byName.middle_L_1.lengthM, 0.09 * 0.55, 0.001, 'middle seg1');
  approx(byName.pinky_R_2.lengthM, 0.065 * 0.45, 0.001, 'pinky seg2');
});
check('B9 tung generator rieng le: root/hips/.../hair deu tao dung so xuong', () => {
  const fns = [
    [generateRoot, 1], [generateHips, 1], [generateSpine, 1], [generateChest, 1],
    [generateNeck, 1], [generateHead, 1], [generateArms, 8], [generateFingers, 20],
    [generateLegs, 4], [generateFeet, 4], [generateTwistBones, 8],
    [generateFacialBones, 5], [generateAuxiliaryBones, 4], [generateWeaponBones, 3],
    [generateHairBones, 3],
  ];
  let skel = { bones: [] };
  for (const [fn, count] of fns) {
    const r = fn(skel, measured);
    assert.equal(r.status, 'pass', `${fn.name} phai pass`);
    assert.equal(r.created.length, count, `${fn.name} tao ${count} xuong`);
    skel = r.skeleton;
  }
  assert.equal(skel.bones.length, 65);
});
check('B10 generateFullSkeleton: mesh thieu tay trai van tao du 65 (uoc luong + warning)', () => {
  const r = generateFullSkeleton(missingArmMesh(), measureLandmarks(missingArmMesh()));
  assert.equal(r.status, 'pass');
  assert.equal(r.totalBones, 65);
  assert.ok(r.details.warnings.some((w) => w.includes('shoulder_L')), 'co warning shoulder_L uoc luong');
});

// --- C. Configuration --------------------------------------------------------
function fullRig() {
  const r = generateFullSkeleton(demoMesh(), measured);
  assert.equal(r.status, 'pass');
  return { skeleton: r.skeleton };
}

check('C1 autoBoneRollSetup: hinge ve 0, xuong thuong lay roll tu huong', () => {
  const rig = fullRig();
  const byName = Object.fromEntries(rig.skeleton.bones.map((b) => [b.name, b]));
  byName.hips.rollDeg = 30;
  byName.lowerArm_L.rollDeg = 45;
  byName.lowerLeg_R.rollDeg = -20;
  const r = autoBoneRollSetup(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.before.nonZeroRoll, 3);
  const after = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.equal(after.lowerArm_L.rollDeg, 0, 'hinge elbow roll 0');
  assert.equal(after.lowerLeg_R.rollDeg, 0, 'hinge knee roll 0');
  assert.equal(after.hips.rollDeg, 0, 'hips thang dung roll 0');
  assert.ok(r.details.changed.includes('lowerArm_L'));
  assert.ok(r.details.changed.includes('hips'));
  // Input khong bi mutate.
  assert.equal(byName.hips.rollDeg, 30);
});
check('C2 autoDeformSetup: dem dung 53 xuong deform, weapon/sheath khong deform', () => {
  const r = autoDeformSetup(fullRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 53);
  assert.equal(r.rig.deformBones.length, 53);
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.equal(byName.hips.deform, true);
  assert.equal(byName.upperArmTwist_L.deform, true);
  assert.equal(byName.jaw.deform, true);
  assert.equal(byName.hair_01.deform, true);
  assert.equal(byName.weapon_R.deform, false);
  assert.equal(byName.sheath.deform, false);
  assert.equal(byName.root.deform, false);
  assert.equal(r.before.deformCount, 39); // 39 xuong role deform san tu generate
  assert.equal(r.after.deformCount, 53);
});
check('C3 autoIKSetup: 4 chuoi + target bones + gioi han khop', () => {
  const r = autoIKSetup(fullRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 4);
  assert.deepEqual(Object.keys(r.rig.ikChains), ['arm_L', 'arm_R', 'leg_L', 'leg_R']);
  assert.equal(r.rig.ikChains.arm_L.limits.maxDeg, 145);
  assert.equal(r.rig.ikChains.leg_R.limits.maxDeg, 135);
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.ok(byName.IK_arm_L, 'co xuong target IK_arm_L');
  approxVec(byName.IK_arm_L.pos, [-0.48, 1.43, 0], 0.002, 'IK_arm_L o co tay');
  assert.equal(byName.IK_arm_L.role, 'control');
});
check('C4 autoFKSetup: 4 chuoi, xuong chuoi duoc danh dau fk', () => {
  const r = autoFKSetup(fullRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 4);
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.equal(byName.upperArm_L.fk, true);
  assert.equal(byName.foot_R.fk, true);
});
check('C5 autoIKFKSwitching: chua co IK/FK thi fail; co roi thi tao CTRL_IKFK', () => {
  const failR = autoIKFKSwitching(fullRig());
  assert.equal(failR.status, 'fail');
  assert.match(failR.details.error, /Auto IK Setup/);
  let rig = autoIKSetup(fullRig()).rig;
  rig = autoFKSetup(rig).rig;
  const r = autoIKFKSwitching(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 4);
  assert.equal(r.rig.ikfk.controlBone, 'CTRL_IKFK');
  assert.equal(r.rig.ikfk.chains.arm_L.blend, 0);
  assert.equal(r.rig.ikfk.chains.arm_L.mode, 'fk');
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.ok(byName.CTRL_IKFK, 'co xuong CTRL_IKFK');
});
check('C6 autoPoleVector: 4 pole, vi tri dung huong gap (tay -Z, chan +Z)', () => {
  let rig = autoIKSetup(fullRig()).rig;
  const r = autoPoleVector(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 4);
  // Tay T-pose thang: pole = khuyu + [0,0,-0.14].
  approxVec(r.rig.poleVectors.arm_L.pos, [-0.34, 1.43, -0.14], 0.002, 'pole arm_L');
  // Chan thang: pole = goi + [0,0,+0.45].
  approxVec(r.rig.poleVectors.leg_L.pos, [-0.1, 0.45, 0.45], 0.002, 'pole leg_L');
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.ok(byName.pole_arm_L, 'co xuong pole_arm_L');
  assert.ok(byName.pole_leg_R, 'co xuong pole_leg_R');
});
check('C7 autoPoleVector: chua co IK thi fail', () => {
  const r = autoPoleVector(fullRig());
  assert.equal(r.status, 'fail');
  assert.match(r.details.error, /Auto IK Setup/);
});
check('C8 autoControllerShapes: gan shape cho moi xuong', () => {
  let rig = autoIKSetup(fullRig()).rig;
  rig = autoFKSetup(rig).rig;
  rig = autoIKFKSwitching(rig).rig;
  rig = autoPoleVector(rig).rig;
  const totalBones = rig.skeleton.bones.length;
  assert.equal(totalBones, 74); // 65 + 4 IK target + 1 CTRL + 4 pole
  const r = autoControllerShapes(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 74);
  assert.equal(Object.keys(r.rig.shapes).length, 74);
  assert.ok(r.rig.shapes.hips, 'hips co shape');
  assert.ok(r.rig.shapes.IK_arm_L, 'IK target co shape');
});
check('C9 autoControllerColors: mau theo ben (L xanh, R do, C theo role)', () => {
  let rig = autoIKSetup(fullRig()).rig;
  rig = autoControllerShapes(rig).rig;
  const r = autoControllerColors(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 69); // 65 + 4 IK target (chua co CTRL/pole o buoc nay)
  assert.equal(r.rig.shapes.hand_L.color, '#2196f3');
  assert.equal(r.rig.shapes.hand_R.color, '#e63946');
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.equal(byName.hand_L.color, '#2196f3');
  assert.equal(byName.hand_R.color, '#e63946');
});
check('C10 autoControllerColors: chua co shapes thi fail', () => {
  const r = autoControllerColors(fullRig());
  assert.equal(r.status, 'fail');
  assert.match(r.details.error, /Controller Shapes/);
});
check('C11 autoControllerLayers: xep dung 4 layer theo role', () => {
  let rig = autoIKSetup(fullRig()).rig;
  rig = autoFKSetup(rig).rig;
  rig = autoIKFKSwitching(rig).rig;
  rig = autoPoleVector(rig).rig;
  const r = autoControllerLayers(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 4); // layer 0, 1, 3, 4
  assert.equal(r.rig.layers[0].length, 41);
  assert.equal(r.rig.layers[1].length, 9);
  assert.equal(r.rig.layers[3].length, 23);
  assert.equal(r.rig.layers[4].length, 1);
  const byName = Object.fromEntries(r.rig.skeleton.bones.map((b) => [b.name, b]));
  assert.equal(byName.hips.layer, 0);
  assert.equal(byName.IK_arm_L.layer, 1);
  assert.equal(byName.root.layer, 4);
});
check('C12 autoConstraints: 8 constraint (4 ikSolver + 4 limitRotation)', () => {
  let rig = autoIKSetup(fullRig()).rig;
  const r = autoConstraints(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 8);
  const types = r.rig.constraints.map((c) => c.type);
  assert.equal(types.filter((t) => t === 'ikSolver').length, 4);
  assert.equal(types.filter((t) => t === 'limitRotation').length, 4);
  const ik = r.rig.constraints.find((c) => c.id === 'ik_arm_L');
  assert.equal(ik.source, 'hand_L');
  assert.equal(ik.target, 'IK_arm_L');
  const lim = r.rig.constraints.find((c) => c.id === 'limit_leg_L');
  assert.equal(lim.params.maxDeg, 135);
});
check('C13 autoDriverSetup: 4 driver, bieu thuc danh gia dung', () => {
  let rig = autoIKSetup(fullRig()).rig;
  rig = autoFKSetup(rig).rig;
  rig = autoIKFKSwitching(rig).rig;
  const r = autoDriverSetup(rig);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 4);
  const d = r.rig.drivers.find((x) => x.id === 'driver_ikfk_arm_L');
  assert.equal(d.expression, 'blend_arm_L');
  assert.equal(d.target.bone, 'CTRL_IKFK');
  assert.equal(evaluateExpression('blend_arm_L', { blend_arm_L: 0.75 }), 0.75);
  assert.equal(evaluateExpression('blend_leg_R', { blend_leg_R: 1 }), 1);
});
check('C14 autoDriverSetup: chua co IK/FK switching thi fail', () => {
  const r = autoDriverSetup(fullRig());
  assert.equal(r.status, 'fail');
  assert.match(r.details.error, /IK\/FK Switching/);
});
check('C15 autoRigValidation: khong mesh thi 12 muc skipped + 1 muc cau truc pass', () => {
  const r = autoRigValidation(fullRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 1); // chi muc cau truc pass
  assert.equal(r.details.table.length, 13);
  assert.equal(r.details.skipped, 12);
  assert.equal(r.details.failed, 0);
  const struct = r.details.table.find((t) => t.id === 'skeletonStructure');
  assert.equal(struct.severity, 'pass');
  assert.deepEqual(r.details.skeletonErrors, []);
});
check('C16 autoRigValidation: skeleton trung ten thi fail', () => {
  const rig = fullRig();
  rig.skeleton.bones.push({ ...rig.skeleton.bones[0] }); // nhan doi 'root'
  const r = autoRigValidation(rig);
  assert.equal(r.status, 'fail');
  assert.equal(r.details.failed, 1);
  assert.ok(r.details.skeletonErrors.some((e) => e.includes('trùng')));
});
check('C17 configureFullRig: du 12 buoc pass tren rig day du', () => {
  const r = configureFullRig(fullRig());
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 12);
  assert.equal(r.stoppedAt, null);
  assert.deepEqual(r.steps.map((s) => s.step), [
    'boneRoll', 'deformSetup', 'ikSetup', 'fkSetup', 'ikfkSwitching', 'poleVector',
    'controllerShapes', 'controllerColors', 'controllerLayers', 'constraints',
    'driverSetup', 'rigValidation',
  ]);
  assert.equal(r.rig.skeleton.bones.length, 74);
  assert.equal(Object.keys(r.rig.shapes).length, 74);
  assert.equal(r.rig.constraints.length, 8);
  assert.equal(r.rig.drivers.length, 4);
  assert.equal(r.details.validation.passed, 1);
});
check('C18 configureFullRig: rig chi co root thi dung dung o ikSetup', () => {
  const r = configureFullRig({ skeleton: { bones: [{ name: 'root', parent: null, pos: [0, 0, 0], rollDeg: 0, lengthM: 0.1 }] } });
  assert.equal(r.status, 'fail');
  assert.equal(r.stoppedAt, 'ikSetup');
  assert.equal(r.steps.filter((s) => s.status === 'pass').length, 2); // boneRoll + deformSetup
  assert.equal(r.steps.find((s) => s.step === 'ikSetup').status, 'fail');
});
check('C19 runFullAutoRig: 3 giai doan pass, 65 xuong, 23 khop', () => {
  const r = runFullAutoRig(demoMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.stage, 'done');
  assert.equal(r.totalBones, 65);
  assert.equal(r.jointsFound, 23);
  assert.equal(r.detection.found, 19);
  assert.equal(r.skeleton.totalBones, 65);
  assert.equal(r.configuration.value, 12);
  assert.equal(r.configuration.rig.skeleton.bones.length, 74);
  assert.ok(r.validation, 'co bang validation cuoi');
  assert.equal(r.validation.passed, 1);
});
check('C20 runFullAutoRig: mesh null thi fail o detection', () => {
  const r = runFullAutoRig(null);
  assert.equal(r.status, 'fail');
  assert.equal(r.stage, 'detection');
  assert.equal(r.totalBones, 0);
});
check('C21 runFullAutoRig: mesh thieu tay trai van chay het (uoc luong)', () => {
  const r = runFullAutoRig(missingArmMesh());
  assert.equal(r.status, 'pass');
  assert.equal(r.totalBones, 65);
  assert.equal(r.detection.status, 'partial');
  assert.ok(r.skeleton.details.warnings.length > 0);
});

console.log(`\n${pass} PASS / ${fail} FAIL`);
if (failures.length) console.log(`FAILURES: ${failures.join(', ')}`);
process.exit(fail ? 1 : 0);
