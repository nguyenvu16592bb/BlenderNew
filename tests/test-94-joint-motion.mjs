// tests/test-94-joint-motion.mjs — RIGA 2.4 CUA SO "PHAN TICH CHUYEN DONG
//   KHOP" (module 94, vuot 2.060 muc).
// Node-only, khong browser, khong three. Chay: node tests/test-94-joint-motion.mjs
// Exit 1 khi co FAIL. Do that, khong chi dem pass:
//   khuyu gap 90 do thi flexion = 90 do (+-1 do, ca 2 ben, doi xung guong);
//   ROM min/max dung khi chay het clip mau; flexion/extension/abduction/
//   adduction/xoay trong/ngoai phan biet dung huong; alignment lech dung
//   so khi co tinh lam lech chuoi (0 do khi gap dung mat phang, 30 do khi
//   lech 30 do); volume so rest dung % (144 -> 108 cm3 = giu 75%, mat 25%);
//   deformation area dung vung (36 cm2, lech dinh max 30 mm, dung 2 dinh);
//   constraint tat thi ROM doi dung (45 -> 90 do); limit vuot thi co dung
//   frame + so do vuot; analyzeAllJoints du 14 muc x so khop.
// Fixture: profile human 1,8 m (module 03) + clip/pose tu tao trong test.
//   Vi tri khop that tren profile (tinh tay tu pos tuong doi):
//   elbow_L (dau lowerArm_L) = [-0.81, 1.41, 0]; wrist_L = [-0.99, 1.41, 0].
//   Mesh vung khuyu: 2 mat vuong 0,06 x 0,06 m truoc/sau (z = +-0,06),
//   moi mat 2 tam giac 18 cm2; the tich tetra fan rest = 144 cm3 (tinh tay).

import assert from 'node:assert/strict';

import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { buildWalkClip } from '../js/riga2/13-clip-idle-walk-run.js';
import { createConstraint } from '../js/riga2/30-constraints.js';
import {
  JOINT_MOTION_ITEMS, DEFAULT_THRESHOLDS, PHYSIOLOGICAL_LIMITS,
  describeJointMotionWindow, listJoints, resolveRig, clipFrames,
  measureJointFrame, measureJointPivot, measureJointRotationAxis,
  measureJointRangeOfMotion, measureJointFlexion, measureJointExtension,
  measureJointAbduction, measureJointAdduction,
  measureJointInternalRotation, measureJointExternalRotation,
  measureJointAlignment, measureJointVolume, measureJointDeformationArea,
  listJointConstraints, toggleJointConstraint, measureJointConstraint,
  measureJointLimit, resetJointLimitsToPhysiological,
  physiologicalLimitsFor, analyzeAllJoints, exportJointAnalysisReport,
} from '../js/riga2/94-joint-motion.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const pose = (bone, rotDeg) => ({ [bone]: { rotDeg } });
function makeRig(extra = {}) {
  return { profile: getHumanProfile(), pose: {}, meshes: [], constraints: [], ...extra };
}
// Clip khuyu: Rz 0 -> 90 -> 0 (3 frame), dung cho ROM/flexion/limit.
function elbowClip(maxDeg = 90) {
  return {
    name: 'ElbowTest', fps: 30, duration: 1, procedural: true,
    tracks: {
      lowerArm_L: {
        times: [0, 0.5, 1],
        rotationsDeg: [[0, 0, 0], [0, 0, maxDeg], [0, 0, 0]],
      },
    },
  };
}
// Mesh vung khuyu (xem header): rest volume 144 cm3.
const ELBOW_MESH_POS = [
  [-0.81, 1.41, 0.06], [-0.75, 1.41, 0.06], [-0.81, 1.47, 0.06], [-0.75, 1.47, 0.06],
  [-0.81, 1.41, -0.06], [-0.75, 1.41, -0.06], [-0.81, 1.47, -0.06], [-0.75, 1.47, -0.06],
];
const ELBOW_MESH_IDX = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5];
function elbowMeshRig() {
  return makeRig({ meshes: [{ name: 'elbowPatch', positions: ELBOW_MESH_POS, indices: ELBOW_MESH_IDX }] });
}
// Bien dang: dinh 2 va 6 (tren, y = 1,47) lui vao 30 mm (y 1,47 -> 1,44).
function collapsedPositions() {
  const def = ELBOW_MESH_POS.map((p) => [...p]);
  def[2] = [-0.81, 1.44, 0.06];
  def[6] = [-0.81, 1.44, -0.06];
  return def;
}

// ===========================================================================
// 0. Khung cua so + chon khop
// ===========================================================================
check('94 khung: 14 muc dung id/thu tu + ham mo ta', () => {
  const w = describeJointMotionWindow();
  assert.equal(w.id, 'joint-motion');
  assert.equal(w.itemCount, 14);
  assert.deepEqual(w.items.map((i) => i.id), JOINT_MOTION_ITEMS.map((i) => i.id));
  assert.deepEqual(w.items.map((i) => i.id), [
    'pivot', 'rotation-axis', 'range-of-motion', 'flexion', 'extension',
    'abduction', 'adduction', 'internal-rotation', 'external-rotation',
    'alignment', 'volume', 'deformation-area', 'constraint', 'limit']);
  assert.equal(JOINT_MOTION_ITEMS.length, 14);
  assert.equal(DEFAULT_THRESHOLDS.pivotLocalOffsetMm.warn, 1);
  assert.equal(DEFAULT_THRESHOLDS.alignmentDeg.fail, 15);
  assert.ok(w.functions.includes('analyzeAllJoints'));
  assert.ok(w.functions.includes('exportJointAnalysisReport'));
});
check('94 chon khop: 21 khop, khuyu/goi/co tay/co chan dung nhan + ben', () => {
  const joints = listJoints(makeRig());
  assert.equal(joints.length, 21);
  const byName = Object.fromEntries(joints.map((j) => [j.name, j]));
  assert.equal(byName.lowerArm_L.label, 'Khuỷu tay trái');
  assert.equal(byName.lowerArm_R.label, 'Khuỷu tay phải');
  assert.equal(byName.lowerArm_L.role, 'elbow');
  assert.equal(byName.lowerLeg_L.label, 'Gối trái');
  assert.equal(byName.hand_L.label, 'Cổ tay trái');
  assert.equal(byName.foot_L.label, 'Cổ chân trái');
  assert.equal(byName.spine.label, 'Cột sống (thắt lưng)');
  assert.equal(byName.hips.label, 'Hông (chậu)');
  assert.equal(byName.lowerArm_L.parent, 'upperArm_L');
  assert.equal(byName.lowerArm_L.child, 'hand_L');
  assert.equal(byName.hand_L.child, null);
  // Rig skeleton tuyet doi (kieu 27) cung liet ke du.
  const skel = { bones: getHumanProfile().bones.map((b) => b) };
  const rest = resolveRig({ profile: getHumanProfile() }).restPos;
  skel.bones = skel.bones.map((b) => ({ ...b, pos: rest[b.name] }));
  assert.equal(listJoints({ skeleton: skel }).length, 21);
  assert.throws(() => listJoints({}), /rig can/);
  assert.throws(() => measureJointFlexion(makeRig(), 'khongCo', {}), /khong co khop/);
});

// ===========================================================================
// 1. Joint Pivot
// ===========================================================================
check('94 m1: pivot nghi lech 0 mm (pass); vi tri dung [-0.81,1.41,0]', () => {
  const rig = makeRig();
  const r = measureJointPivot(rig, 'lowerArm_L', {});
  assert.equal(r.item, 'pivot');
  assert.equal(r.unit, 'mm');
  assert.equal(r.severity, 'pass');
  assert.equal(r.value, 0);
  assert.deepEqual(r.details.position, [-0.81, 1.41, 0]);
  assert.deepEqual(r.details.restPosition, [-0.81, 1.41, 0]);
  assert.equal(r.details.worldDeviationMm, 0);
  // Gap khuyu khong doi pivot (chi xoay, khong doi vi tri dau khop).
  const r2 = measureJointPivot(rig, 'lowerArm_L', pose('lowerArm_L', [0, 0, 90]));
  assert.equal(r2.value, 0);
  assert.equal(r2.severity, 'pass');
});
check('94 m1: reference dich khuyu +10 mm X -> lech cau truc 10 mm (fail)', () => {
  const rig = makeRig();
  const ref = resolveRig(rig).restPos;
  ref.lowerArm_L = [-0.80, 1.41, 0];
  const r = measureJointPivot(rig, 'lowerArm_L', {}, { referencePositions: ref });
  approx(r.value, 10, 0.01, 'lech pivot');
  assert.equal(r.severity, 'fail');
  approx(r.details.worldDeviationMm, 10, 0.01, 'worldDeviation');
});
check('94 m1: drift pivot tren clip khuyu = 0 mm (khop khong truot)', () => {
  const r = measureJointPivot(makeRig(), 'lowerArm_L', elbowClip());
  assert.equal(r.details.driftMm, 0);
  assert.equal(r.details.framesChecked, 3);
});

// ===========================================================================
// 2. Joint Rotation Axis
// ===========================================================================
check('94 m2: xoay dung truc gap Z -> lech truc 0 do; khong xoay -> null/pass', () => {
  const rig = makeRig();
  const r = measureJointRotationAxis(rig, 'lowerArm_L', pose('lowerArm_L', [0, 0, 90]));
  assert.equal(r.value, 0);
  assert.equal(r.severity, 'pass');
  assert.deepEqual(r.details.axisLocal, [0, 0, 1]);
  assert.equal(r.details.rotationAngleDeg, 90);
  assert.equal(r.details.standardAxis, 'z');
  const rest = measureJointRotationAxis(rig, 'lowerArm_L', {});
  assert.equal(rest.value, 0);
  assert.equal(rest.severity, 'pass');
  assert.equal(rest.details.axisLocal, null);
  assert.match(rest.details.note, /khong xoay/);
});
check('94 m2: xoay lech truc (Rx 45) -> lech 90 do (fail); ben phai Rz -90 van 0 do', () => {
  const rig = makeRig();
  const r = measureJointRotationAxis(rig, 'lowerArm_L', pose('lowerArm_L', [45, 0, 0]));
  assert.equal(r.value, 90);
  assert.equal(r.severity, 'fail');
  const rr = measureJointRotationAxis(rig, 'lowerArm_R', pose('lowerArm_R', [0, 0, -90]));
  assert.equal(rr.value, 0);
  assert.equal(rr.severity, 'pass');
  assert.deepEqual(rr.details.axisLocal, [0, 0, -1]);
});

// ===========================================================================
// 3. Joint Range of Motion
// ===========================================================================
check('94 m3: ROM khuyu clip 0->90->0: flexion min 0 max 90, rz min 0 max 90', () => {
  const r = measureJointRangeOfMotion(makeRig(), 'lowerArm_L', elbowClip());
  assert.equal(r.item, 'range-of-motion');
  assert.equal(r.unit, 'deg');
  assert.equal(r.severity, 'pass');
  assert.equal(r.details.perComponent.flexion.min, 0);
  assert.equal(r.details.perComponent.flexion.max, 90);
  assert.equal(r.details.perComponent.flexion.range, 90);
  assert.equal(r.details.perComponent.extension.max, 0);
  assert.equal(r.details.perEuler.rz.min, 0);
  assert.equal(r.details.perEuler.rz.max, 90);
  assert.equal(r.details.perEuler.rz.range, 90);
  assert.equal(r.details.framesChecked, 3);
  assert.equal(r.value, 90);
  // Clip 1 frame -> ROM 0.
  const one = measureJointRangeOfMotion(makeRig(), 'lowerArm_L', pose('lowerArm_L', [0, 0, 45]));
  assert.equal(one.value, 0);
  assert.equal(one.details.perComponent.flexion.min, 45);
  assert.equal(one.details.perComponent.flexion.max, 45);
});
check('94 m3: ROM goi clip Walk that: flexion max ~28 do (14+14)', () => {
  const rig = makeRig();
  const walk = buildWalkClip(rig.profile);
  const r = measureJointRangeOfMotion(rig, 'lowerLeg_L', walk);
  approx(r.details.perComponent.flexion.max, 28, 0.5, 'goi Walk max');
  approx(r.details.perComponent.flexion.min, 0, 0.5, 'goi Walk min (frame mau co the khong cham dung cuc tri)');
  approx(r.details.perComponent.flexion.range, 28, 0.5, 'goi Walk range');
});

// ===========================================================================
// 4-9. Flexion / Extension / Abduction / Adduction / Xoay trong / ngoai
// ===========================================================================
check('94 m4: khuyu gap 90 do thi flexion = 90 (+-1), ca 2 ben doi xung guong', () => {
  const rig = makeRig();
  const l = measureJointFlexion(rig, 'lowerArm_L', pose('lowerArm_L', [0, 0, 90]));
  assert.equal(l.value, 90);
  assert.equal(l.severity, 'pass');
  assert.equal(l.details.maxDeg, 90);
  assert.equal(l.details.bendDegFk, 90);
  const r = measureJointFlexion(rig, 'lowerArm_R', pose('lowerArm_R', [0, 0, -90]));
  assert.equal(r.value, 90);
  // Go dau: gap 0.
  assert.equal(measureJointFlexion(rig, 'lowerArm_L', {}).value, 0);
  // Go: gap 90.
  assert.equal(measureJointFlexion(rig, 'lowerLeg_L', pose('lowerLeg_L', [90, 0, 0])).value, 90);
});
check('94 m4: flexion max tren clip + frame dat max dung (t=0.5, frame 1)', () => {
  const r = measureJointFlexion(makeRig(), 'lowerArm_L', elbowClip());
  assert.equal(r.value, 0);
  assert.equal(r.details.maxDeg, 90);
  assert.equal(r.details.maxAtTime, 0.5);
  assert.equal(r.details.maxFrameIndex, 1);
  assert.equal(r.details.framesChecked, 3);
});
check('94 m4: flexion max tren clip Walk that: khuyu ~16 do, goi ~28 do', () => {
  const rig = makeRig();
  const walk = buildWalkClip(rig.profile);
  approx(measureJointFlexion(rig, 'lowerArm_L', walk).details.maxDeg, 16, 0.5, 'khuyu Walk');
  approx(measureJointFlexion(rig, 'lowerLeg_L', walk).details.maxDeg, 28, 0.5, 'goi Walk');
});
check('94 m5: extension — co tay Rx -30 = duoi 30 (pass); khuyu Rz -20 = duoi 20 nhung vuot gioi han 0 (fail)', () => {
  const rig = makeRig();
  const w = measureJointExtension(rig, 'hand_L', pose('hand_L', [-30, 0, 0]));
  assert.equal(w.value, 30);
  assert.equal(w.severity, 'pass');
  assert.equal(w.details.limitDeg, 70);
  assert.equal(measureJointFlexion(rig, 'hand_L', pose('hand_L', [-30, 0, 0])).value, 0);
  const e = measureJointExtension(rig, 'lowerArm_L', pose('lowerArm_L', [0, 0, -20]));
  assert.equal(e.value, 20);
  assert.equal(e.severity, 'fail');
  assert.equal(measureJointFlexion(rig, 'lowerArm_L', pose('lowerArm_L', [0, 0, -20])).value, 0);
});
check('94 m6/m7: dang/khep phan biet dung huong — vai trai Rz -45 dang 45, Rz +45 khep 45', () => {
  const rig = makeRig();
  const abd = measureJointAbduction(rig, 'shoulder_L', pose('shoulder_L', [0, 0, -45]));
  assert.equal(abd.value, 45);
  assert.equal(measureJointAdduction(rig, 'shoulder_L', pose('shoulder_L', [0, 0, -45])).value, 0);
  const add = measureJointAdduction(rig, 'shoulder_L', pose('shoulder_L', [0, 0, 45]));
  assert.equal(add.value, 45);
  assert.equal(measureJointAbduction(rig, 'shoulder_L', pose('shoulder_L', [0, 0, 45])).value, 0);
  // Ben phai doi xung guong: Rz +45 dang, Rz -45 khep.
  assert.equal(measureJointAbduction(rig, 'shoulder_R', pose('shoulder_R', [0, 0, 45])).value, 45);
  assert.equal(measureJointAdduction(rig, 'shoulder_R', pose('shoulder_R', [0, 0, -45])).value, 45);
  // Hong trai: Rz -30 dang 30.
  assert.equal(measureJointAbduction(rig, 'upperLeg_L', pose('upperLeg_L', [0, 0, -30])).value, 30);
});
check('94 m8/m9: xoay trong/ngoai phan biet dung huong + doi xung guong', () => {
  const rig = makeRig();
  // Vai trai Rx +90 -> xoay ngoai 90 (theo bang truc), xoay trong 0.
  assert.equal(measureJointExternalRotation(rig, 'shoulder_L', pose('shoulder_L', [90, 0, 0])).value, 90);
  assert.equal(measureJointInternalRotation(rig, 'shoulder_L', pose('shoulder_L', [90, 0, 0])).value, 0);
  // Vai phai Rx +90 -> xoay trong 90 (anh guong).
  assert.equal(measureJointInternalRotation(rig, 'shoulder_R', pose('shoulder_R', [90, 0, 0])).value, 90);
  assert.equal(measureJointExternalRotation(rig, 'shoulder_R', pose('shoulder_R', [90, 0, 0])).value, 0);
  // Vai trai Rx -90 -> xoay trong 90.
  assert.equal(measureJointInternalRotation(rig, 'shoulder_L', pose('shoulder_L', [-90, 0, 0])).value, 90);
  // Co tay: truc gap song song truc doc -> xoay trong/ngoai = 0 + ghi chu.
  const w = measureJointInternalRotation(rig, 'hand_L', pose('hand_L', [45, 0, 0]));
  assert.equal(w.value, 0);
  assert.match(w.details.note, /song song truc doc/);
});

// ===========================================================================
// 10. Joint Alignment
// ===========================================================================
check('94 m10: gap dung mat phang (Rz 90) alignment 0; nghi 0; lech Ry30+Rz90 dung 30 do', () => {
  const rig = makeRig();
  assert.equal(measureJointAlignment(rig, 'lowerArm_L', {}).value, 0);
  assert.equal(measureJointAlignment(rig, 'lowerArm_L', pose('lowerArm_L', [0, 0, 90])).value, 0);
  const r = measureJointAlignment(rig, 'lowerArm_L', pose('lowerArm_L', [0, 30, 90]));
  approx(r.value, 30, 0.5, 'alignment lech');
  assert.equal(r.severity, 'fail');
  assert.ok(r.details.pairs.some((p) => p.mid === 'lowerArm_L' && Math.abs(p.deg - 30) < 0.5),
    `pairs: ${JSON.stringify(r.details.pairs)}`);
  // Lech nhe 3 do -> pass.
  assert.equal(measureJointAlignment(rig, 'lowerArm_L', pose('lowerArm_L', [0, 3, 90])).severity, 'pass');
});
check('94 m10: alignment max tren clip ghi dung frame lech nhat', () => {
  const clip = {
    name: 'AlignTest', fps: 30, duration: 1, procedural: true,
    tracks: { lowerArm_L: { times: [0, 0.5, 1], rotationsDeg: [[0, 0, 90], [0, 30, 90], [0, 0, 90]] } },
  };
  const r = measureJointAlignment(makeRig(), 'lowerArm_L', clip);
  assert.equal(r.value, 0);
  approx(r.details.maxDeg, 30, 0.5, 'max alignment');
  assert.equal(r.details.maxAtTime, 0.5);
  assert.equal(r.severity, 'fail');
});

// ===========================================================================
// 11. Joint Volume
// ===========================================================================
check('94 m11: proxy cung giu the tich 100% (rest 144 cm3); thieu mesh -> warn', () => {
  const r = measureJointVolume(elbowMeshRig(), 'lowerArm_L', {});
  assert.equal(r.item, 'volume');
  assert.equal(r.unit, '%');
  assert.equal(r.value, 100);
  assert.equal(r.details.restVolumeCm3, 144);
  assert.equal(r.details.deformedVolumeCm3, 144);
  assert.equal(r.details.lostPct, 0);
  assert.equal(r.severity, 'pass');
  assert.match(r.details.deformedSource, /rigid proxy/);
  const noMesh = measureJointVolume(makeRig(), 'lowerArm_L', {});
  assert.equal(noMesh.value, null);
  assert.equal(noMesh.severity, 'warn');
  assert.match(noMesh.details.reason, /Khong co mesh/);
});
check('94 m11: skin xep that: 144 -> 108 cm3, giu 75%, mat 25% (fail)', () => {
  const r = measureJointVolume(elbowMeshRig(), 'lowerArm_L', {}, { deformedPositions: collapsedPositions() });
  assert.equal(r.details.restVolumeCm3, 144);
  assert.equal(r.details.deformedVolumeCm3, 108);
  assert.equal(r.value, 75);
  assert.equal(r.details.lostPct, 25);
  assert.equal(r.severity, 'fail');
  assert.match(r.details.deformedSource, /skinned/);
});

// ===========================================================================
// 12. Joint Deformation Area
// ===========================================================================
check('94 m12: vung bien dang dung: dien tich 36 cm2, lech max 30 mm, dung 2 dinh (2, 6)', () => {
  const r = measureJointDeformationArea(elbowMeshRig(), 'lowerArm_L', {}, { deformedPositions: collapsedPositions() });
  assert.equal(r.item, 'deformation-area');
  assert.equal(r.unit, 'cm²');
  assert.equal(r.value, 36);
  assert.equal(r.details.areaTriangles, 2);
  assert.equal(r.details.maxResidualMm, 30);
  assert.equal(r.details.maxCollapseMm, 30);
  assert.equal(r.details.deformedVertexCount, 2);
  assert.deepEqual(r.details.deformedVertices.map((v) => v.vertexIndex), [2, 6]);
  assert.equal(r.severity, 'fail');
});
check('94 m12: proxy cung -> dien tich 0, lech 0; thieu mesh -> warn', () => {
  const r = measureJointDeformationArea(elbowMeshRig(), 'lowerArm_L', {});
  assert.equal(r.value, 0);
  assert.equal(r.details.maxResidualMm, 0);
  assert.equal(r.details.deformedVertexCount, 0);
  assert.equal(r.severity, 'pass');
  const noMesh = measureJointDeformationArea(makeRig(), 'lowerArm_L', {});
  assert.equal(noMesh.value, null);
  assert.equal(noMesh.severity, 'warn');
});

// ===========================================================================
// 13. Joint Constraint
// ===========================================================================
function constraintRig() {
  const c = createConstraint('limitRotation', {
    id: 'elbow_cap', source: 'lowerArm_L',
    params: { min: [-180, -180, 0], max: [180, 180, 45] },
  });
  return makeRig({ constraints: [c] });
}
check('94 m13: liet ke constraint tren khop kem gioi han; khop khong constraint -> rong', () => {
  const list = listJointConstraints(constraintRig(), 'lowerArm_L');
  assert.equal(list.length, 1);
  assert.equal(list[0].id, 'elbow_cap');
  assert.equal(list[0].type, 'limitRotation');
  assert.deepEqual(list[0].limits.min, [-180, -180, 0]);
  assert.deepEqual(list[0].limits.max, [180, 180, 45]);
  assert.equal(list[0].muted, false);
  assert.deepEqual(listJointConstraints(constraintRig(), 'lowerLeg_L'), []);
});
check('94 m13: tat constraint thi ROM doi dung: flexion max 45 -> 90 (delta 45)', () => {
  const rig = constraintRig();
  const r = measureJointConstraint(rig, 'lowerArm_L', elbowClip());
  assert.equal(r.item, 'constraint');
  assert.equal(r.details.romBefore.flexion.max, 45);
  assert.equal(r.details.romAfter.flexion.max, 90);
  assert.equal(r.details.deltaPerComponent.flexion.deltaMax, 45);
  assert.equal(r.value, 45);
  assert.equal(r.severity, 'fail');
  assert.deepEqual(r.details.disabledIds, ['elbow_cap']);
  // Khong constraint -> delta 0, pass.
  const r2 = measureJointConstraint(makeRig(), 'lowerArm_L', elbowClip());
  assert.equal(r2.value, 0);
  assert.equal(r2.severity, 'pass');
  assert.match(r2.details.note, /khong co constraint/);
});
check('94 m13: toggle bat/tat doi muted, khong mutate rig goc; id sai -> throw', () => {
  const rig = constraintRig();
  const off = toggleJointConstraint(rig, 'lowerArm_L', 'elbow_cap', false);
  assert.equal(off.constraint.muted, true);
  assert.equal(off.enabled, false);
  assert.equal(rig.constraints[0].muted, false);
  const on = toggleJointConstraint(off.rig, 'lowerArm_L', 'elbow_cap', true);
  assert.equal(on.constraint.muted, false);
  assert.throws(() => toggleJointConstraint(rig, 'lowerArm_L', 'khongCo', false), /khong co constraint/);
  assert.throws(() => measureJointConstraint(rig, 'lowerArm_L', elbowClip(), { constraintId: 'khongCo' }), /khong co constraint/);
});

// ===========================================================================
// 14. Joint Limit
// ===========================================================================
check('94 m14: clip khuyu 0->90 trong gioi han 145 -> pass, khong vi pham', () => {
  const r = measureJointLimit(makeRig(), 'lowerArm_L', elbowClip());
  assert.equal(r.item, 'limit');
  assert.equal(r.value, 0);
  assert.equal(r.severity, 'pass');
  assert.equal(r.details.violationCount, 0);
  assert.equal(r.details.limits.flexion, 145);
  assert.equal(r.details.limitSource, 'profile.hinge');
  assert.equal(r.details.maxValues.flexion, 90);
});
check('94 m14: clip khuyu 0->160 vuot 145: co dung frame 1 + vuot 15 do (fail)', () => {
  const r = measureJointLimit(makeRig(), 'lowerArm_L', elbowClip(160));
  assert.equal(r.value, 15);
  assert.equal(r.severity, 'fail');
  assert.equal(r.details.violationCount, 1);
  assert.equal(r.details.violations[0].frame, 1);
  assert.equal(r.details.violations[0].time, 0.5);
  assert.equal(r.details.violations[0].component, 'flexion');
  assert.equal(r.details.violations[0].valueDeg, 160);
  assert.equal(r.details.violations[0].limitDeg, 145);
  assert.equal(r.details.violations[0].excessDeg, 15);
});
check('94 m14: gan gioi han (140/145) -> warn; reset ve chuan sinh ly dung so', () => {
  const near = measureJointLimit(makeRig(), 'lowerArm_L', elbowClip(140));
  assert.equal(near.severity, 'warn');
  assert.equal(near.value, 0);
  assert.equal(near.details.nearestMarginDeg, 5);
  const rig = makeRig();
  rig.profile.bones.find((b) => b.name === 'lowerArm_L').minDeg = 0;
  rig.profile.bones.find((b) => b.name === 'lowerArm_L').maxDeg = 90;
  const reset = resetJointLimitsToPhysiological(rig, 'lowerArm_L');
  assert.deepEqual(reset.before, { minDeg: 0, maxDeg: 90 });
  assert.deepEqual(reset.after, { minDeg: 0, maxDeg: 145 });
  assert.equal(reset.componentLimits.flexion, 145);
  assert.equal(rig.profile.bones.find((b) => b.name === 'lowerArm_L').maxDeg, 90);
  const boneAfter = reset.rig.profile.bones.find((b) => b.name === 'lowerArm_L');
  assert.equal(boneAfter.maxDeg, 145);
  assert.equal(boneAfter.minDeg, 0);
  // Khop cau: khong ghi min/max xuong, chi tra gioi han thanh phan.
  const shoulderReset = resetJointLimitsToPhysiological(makeRig(), 'upperArm_L');
  assert.equal(shoulderReset.componentLimits.flexion, 180);
  assert.match(shoulderReset.note, /Khop cau/);
});
check('94 m14: physiologicalLimitsFor — goi 135 (profile hinge), vai 180 (bang)', () => {
  assert.equal(physiologicalLimitsFor(makeRig(), 'lowerLeg_L').limits.flexion, 135);
  assert.equal(physiologicalLimitsFor(makeRig(), 'upperArm_L').limits.flexion, 180);
  assert.equal(PHYSIOLOGICAL_LIMITS.elbow.flexion, 145);
  assert.equal(PHYSIOLOGICAL_LIMITS.knee.flexion, 135);
});

// ===========================================================================
// analyzeAllJoints + export report
// ===========================================================================
check('94 all: du 14 muc x 21 khop = 294 muc; tien trinh len 100%; co clip Walk', () => {
  const rig = makeRig();
  const walk = buildWalkClip(rig.profile);
  const progress = [];
  const res = analyzeAllJoints(rig, walk, { onProgress: (p) => progress.push(p) });
  assert.equal(res.jointCount, 21);
  assert.equal(res.summary.total, 294);
  assert.equal(res.summary.pass + res.summary.warn + res.summary.fail, 294);
  assert.equal(progress.length, 21);
  assert.equal(progress[20].percent, 100);
  assert.equal(progress[20].joint, 'toe_R');
  assert.equal(progress[0].joint, 'hips');
  for (const j of res.joints) {
    assert.deepEqual(Object.keys(j.items).sort(), JOINT_MOTION_ITEMS.map((i) => i.id).sort(), j.joint);
    assert.ok(['pass', 'warn', 'fail'].includes(j.worstSeverity));
  }
  const elbow = res.joints.find((j) => j.joint === 'lowerArm_L');
  approx(elbow.items.flexion.details.maxDeg, 16, 0.5, 'khuyu Walk trong analyzeAll');
  // Khong co mesh -> volume/deformation warn, khong fail ca bang.
  assert.equal(elbow.items.volume.severity, 'warn');
  assert.equal(elbow.items['deformation-area'].severity, 'warn');
});
check('94 all: voi mesh khuyu thi volume/deformation do that trong analyzeAll', () => {
  const rig = elbowMeshRig();
  const res = analyzeAllJoints(rig, {}, { deformedPositions: collapsedPositions() });
  const elbow = res.joints.find((j) => j.joint === 'lowerArm_L');
  assert.equal(elbow.items.volume.value, 75);
  assert.equal(elbow.items['deformation-area'].value, 36);
  assert.equal(res.summary.total, 294);
});
check('94 all: pose don (khong clip) van chay du 14 muc/khop', () => {
  const res = analyzeAllJoints(makeRig(), pose('lowerArm_L', [0, 0, 90]));
  assert.equal(res.jointCount, 21);
  assert.equal(res.summary.total, 294);
  const elbow = res.joints.find((j) => j.joint === 'lowerArm_L');
  assert.equal(elbow.items.flexion.value, 90);
  assert.equal(elbow.items['range-of-motion'].value, 0);
});
check('94 export: JSON du so + serializable; text co du khop + tag muc', () => {
  const res = analyzeAllJoints(makeRig(), elbowClip());
  const json = exportJointAnalysisReport(res);
  assert.equal(json.window, 'joint-motion');
  assert.equal(json.jointCount, 21);
  assert.deepEqual(json.summary, res.summary);
  assert.equal(JSON.parse(JSON.stringify(json)).jointCount, 21);
  const elbowJson = json.joints.find((j) => j.joint === 'lowerArm_L');
  assert.equal(elbowJson.items.flexion.details.maxDeg, 90);
  const text = exportJointAnalysisReport(res, { format: 'text' });
  assert.match(text, /BAO CAO PHAN TICH CHUYEN DONG KHOP/);
  assert.match(text, /Khuỷu tay trái/);
  assert.match(text, /\[PASS\] Flexion: 0 deg/);
  assert.match(text, /pass \d+, warn \d+, fail \d+/);
  assert.throws(() => exportJointAnalysisReport(res, { format: 'xml' }), /format/);
  assert.throws(() => exportJointAnalysisReport({}), /analyzeAllJoints/);
});

// ===========================================================================
// Do truc tiep measureJointFrame (doi chieu noi bo)
// ===========================================================================
check('94 frame: bend FK = 90 khi khuyu gap 90; euler giu nguyen pose goc', () => {
  const rig = makeRig();
  const m = measureJointFrame(resolveRig(rig), 'lowerArm_L', pose('lowerArm_L', [0, 0, 90]));
  assert.equal(m.bendDeg, 90);
  assert.deepEqual(m.euler, [0, 0, 90]);
  assert.equal(m.components.flexion, 90);
  assert.equal(m.components.extension, 0);
  assert.deepEqual(m.pivotPos, [-0.81, 1.41, 0]);
  // clipFrames: tracks -> 3 frame dung thoi gian; pose -> 1 frame.
  const frames = clipFrames(elbowClip(), rig.profile);
  assert.equal(frames.length, 3);
  assert.deepEqual(frames.map((f) => f.time), [0, 0.5, 1]);
  assert.equal(clipFrames(pose('lowerArm_L', [0, 0, 10]), rig.profile).length, 1);
  assert.throws(() => clipFrames({ tracks: {} }, rig.profile), /khong co frame/);
});

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (fail) { console.log(`FAILURES: ${failures.join(', ')}`); process.exit(1); }
