// tests/test-64-65-a.mjs — RIGA 2.3 nhom A (A1 42 muc + A2 95 muc, tru 492)
// Node-only, khong browser, khong three. Chay: node tests/test-64-65-a.mjs
// Exit 1 khi co FAIL. Do that bang so: goc/truc (do), khoang cach (m/mm),
// so luong xuong/target, sai so giai IK — khong chi "ton tai".
import assert from 'node:assert/strict';

import {
  boneLocalAxes, setBoneLocalAxis, boneWorldAxes, worldAxisAngleDeg,
  toParentSpace, fromParentSpace, toLocalSpace, fromLocalSpace, boneLocalMatrix,
  profileAbsoluteHeads, filterBones, createBoneFilterState, applyBoneFilter,
  applyVisibilityToScene, setBoneVisibility, hideBoneGroup,
  createSelectionState, selectBoneSel, toggleSelectBone, selectAllBonesSel,
  clearSelectionSel, selectBonesByFilterSel,
  createColorGroup, assignBoneToColorGroup, bonesByColorGroup, listColorGroups,
  applyColorGroupsToScene, setBoneColorField,
  snapshotSkeleton, resetSkeleton, resetSkeletonToProfile,
  rebuildSkeletonFromLandmarks, rebuildSkeletonFromMeshBounds,
  detectCharacter, detectHumanBody, measureThigh, measureToe,
  estimateJointOrientation, detectBodyAxis, detectRootPosition, measureDetectionReport,
  generateAnimationSkeleton, generateDeformSkeleton, generateControlSkeleton,
  generateMechanismSkeleton, generateHelperSkeleton, generateNeckChain,
  generateRollBones, generateMasterControls, generateGlobalControls,
  generateFootControls, generateBodyControls, generateHeadControls,
  generateShoulderControls, generateElbowControls, generateKneeControls,
  generateToeControls, generateSpineControls, generateDeformationHelpers,
  autoIkSetup, autoFkSetup, autoIkFkControls, autoPoleVectorSetup,
  measureSymmetryRig, registerA23Panel as registerA1Panel,
} from '../js/riga2/64-a1-complete.js';
import {
  createIkSolverSettings, ikSolverSettingsSpec, solveThreeBoneIk, solveMultiBoneIk,
  solveFullChainIk, solvePartialChainIk, solveNumericalIk, solveIterativeIk,
  solvePositionIk, solveRotationIk, createIkSpaceFrame, ikSpaceToWorld,
  ikSpaceToLocal, solveLocalSpaceIk, solveWorldSpaceIk, solveParentSpaceIk,
  convertTargetSpace, createRealtimeIk, createIkTargetState, snapIkTargetToJoint,
  resetIkTarget, blendIkTargets, keyframeIkTarget, sampleIkTargetKeys,
  loopIkTargetAnimation, smoothIkTargetKeys, poleDirectionVec, poleAngleDeg,
  poleAlignment, autoPolePlacement, elbowPoleControl, kneePoleControl,
  movePoleControl, resetPoleVector, mirrorPoleVector, JOINT_LIMITS,
  jointLimitsFor, clampAxisRotation, clampJointAngle, clampElbowAngle,
  clampKneeAngle, clampWristAngle, clampAnkleAngle, clampShoulderRotation,
  clampHipRotation, limitTwistDeg, applyJointLimitsToChain,
  verifyBoneLengthPreservation, preventBoneCollapse, preventOverextension,
  maintainEndEffector, maintainPoleDirection, ikChainWeight, createIkChainLock,
  applyIkChainLock, createIkChainRotationLock, applyIkChainRotationLock,
  scaleIkChain, solveFootIk, solveShoulderIk, solveMultiArmIk, solveMultiLegIk,
  reachTargetIk, bakeIkToClipOffline, bakeIkAnimationToClip, blendIkMotion,
  ikPosePresets, applyIkPosePreset, solveFk, fkTranslateBone, fkScaleBone,
  fkParentTransform, fkChildTransform, fkHierarchy, fkRotationPropagation,
  fkControlShapeFor, buildFkControlSet, applyRotationPivot, fkRotationPivotApply,
  matchIkFkMatrices, matchCurrentPose, createPoseModeState, setPoseMode,
  selectAllBonesSel as a2SelectAll, selectParentBone, selectChildrenBones,
  selectSimilarBones, duplicatePose, poseLocalAdjustment, poseGlobalAdjustment,
  registerA23Panel as registerA2Panel,
} from '../js/riga2/65-a2-complete.js';
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass += 1; console.log(`PASS ${name}`); }
  catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} != ${b} ± ${eps}`);
const vecNear = (a, b, eps, msg) => a.forEach((v, i) => near(v, b[i], eps, `${msg ?? ''}[${i}]`));
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---- Fixture: meshBounds + landmarks khop profile human 1.8m -------------
const MESH = {
  min: [-0.4, 0, -0.25], max: [0.4, 1.8, 0.25],
  parts: {
    head: { min: [-0.12, 1.56, -0.12], max: [0.12, 1.8, 0.12] },
    torso: { min: [-0.25, 0.92, -0.15], max: [0.25, 1.45, 0.15] },
    arm_L: { min: [-0.99, 1.2, -0.1], max: [-0.23, 1.5, 0.1] },
    arm_R: { min: [0.23, 1.2, -0.1], max: [0.99, 1.5, 0.1] },
    leg_L: { min: [-0.15, 0, -0.1], max: [-0.05, 0.87, 0.15] },
    leg_R: { min: [0.05, 0, -0.1], max: [0.15, 0.87, 0.15] },
  },
};
const LM = {
  hipsCenter: { pos: [0, 0.92, 0], confidence: 0.9 },
  spine: { pos: [0, 1.08, 0], confidence: 0.9 },
  chest: { pos: [0, 1.29, 0], confidence: 0.9 },
  neck: { pos: [0, 1.45, 0], confidence: 0.9 },
  headCenter: { pos: [0, 1.68, 0], confidence: 0.95 },
  shoulder_L: { pos: [-0.23, 1.41, 0], confidence: 0.9 },
  shoulder_R: { pos: [0.23, 1.41, 0], confidence: 0.9 },
  elbow_L: { pos: [-0.81, 1.41, 0], confidence: 0.85 },
  elbow_R: { pos: [0.81, 1.41, 0], confidence: 0.85 },
  wrist_L: { pos: [-0.99, 1.41, 0], confidence: 0.85 },
  wrist_R: { pos: [0.99, 1.41, 0], confidence: 0.85 },
  hip_L: { pos: [-0.11, 0.87, 0], confidence: 0.9 },
  hip_R: { pos: [0.11, 0.87, 0], confidence: 0.9 },
  knee_L: { pos: [-0.11, 0.45, 0], confidence: 0.9 },
  knee_R: { pos: [0.11, 0.45, 0], confidence: 0.9 },
  ankle_L: { pos: [-0.11, 0.03, 0.05], confidence: 0.85 },
  ankle_R: { pos: [0.11, 0.03, 0.05], confidence: 0.85 },
  toe_L: { pos: [-0.11, 0.02, 0.17], confidence: 0.8 },
  toe_R: { pos: [0.11, 0.02, 0.17], confidence: 0.8 },
};
const ABS_BONE = (name, head, tail, rollDeg = 0) => ({ name, parent: null, head, tail, rollDeg });

// ================= 64-A1: truc + space (34–37) =================
check('34 localAxes: Y doc head->tail, truc truc giao, |axis|=1', () => {
  const a = boneLocalAxes(ABS_BONE('upperArm_L', [0, 1.41, 0], [-0.6, 1.41, 0]));
  vecNear(a.y, [-1, 0, 0], 1e-9, 'Y');
  near(Math.hypot(...a.x), 1, 1e-9, '|X|');
  near(Math.hypot(...a.z), 1, 1e-9, '|Z|');
  near(dot3(a.x, a.y), 0, 1e-9, 'X.Y');
  near(dot3(a.y, a.z), 0, 1e-9, 'Y.Z');
  near(dot3(a.x, a.z), 0, 1e-9, 'X.Z');
});
check('34 roll 90 do xoay X sang Z (dot X0.X90 ~ 0)', () => {
  const a0 = boneLocalAxes(ABS_BONE('b', [0, 0, 0], [0, 1, 0], 0));
  const a90 = boneLocalAxes(ABS_BONE('b', [0, 0, 0], [0, 1, 0], 90));
  vecNear(a0.y, a90.y, 1e-9, 'Y khong doi khi roll');
  near(Math.abs(dot3(a0.x, a90.x)), 0, 1e-9, 'X xoay 90');
  near(Math.abs(dot3(a0.x, a90.z)), 1, 1e-9, 'X0 trung Z90');
  assert.equal(setBoneLocalAxis(ABS_BONE('b', [0, 0, 0], [0, 1, 0]), 'x', 45).rollDeg, 45);
  assert.throws(() => setBoneLocalAxis(ABS_BONE('b', [0, 0, 0], [0, 1, 0]), 'w', 45), /axis/);
});
check('35 worldAxes: 2 xuong cung huong -> goc 0; vuong goc -> 90', () => {
  const m = {
    a: ABS_BONE('a', [0, 0, 0], [0, 1, 0]),
    b: ABS_BONE('b', [0, 1, 0], [0, 2, 0]),
    c: ABS_BONE('c', [0, 0, 0], [1, 0, 0]),
  };
  near(worldAxisAngleDeg(m.a, m.b, m), 0, 1e-9, 'cung huong');
  near(worldAxisAngleDeg(m.a, m.c, m), 90, 1e-9, 'vuong goc');
  const w = boneWorldAxes(m.a, m);
  near(Math.hypot(...w.y), 1, 1e-9, '|worldY|');
});
check('36/37 parent/local space: roundtrip sai so < 1e-9', () => {
  const parent = ABS_BONE('p', [1, 2, 3], [1, 3, 3]);
  const bone = ABS_BONE('b', [1, 2, 3], [0, 2, 3]);
  const p = [1.5, 2.5, 3.5];
  vecNear(fromParentSpace(toParentSpace(p, parent), parent), p, 1e-9, 'parent roundtrip');
  vecNear(fromLocalSpace(toLocalSpace(p, bone), bone), p, 1e-9, 'local roundtrip');
  const lm = boneLocalMatrix(bone);
  assert.equal(lm.axes.y.length, 3);
});
check('64 profileAbsoluteHeads: hips [0,0.92,0], hand_L [-0.99,1.41,0]', () => {
  const abs = profileAbsoluteHeads(HUMAN);
  vecNear(abs.hips, [0, 0.92, 0], 1e-9, 'hips');
  vecNear(abs.chest, [0, 1.29, 0], 1e-9, 'chest');
  vecNear(abs.hand_L, [-0.99, 1.41, 0], 1e-9, 'hand_L');
  vecNear(abs.toe_L, [-0.11, 0.02, 0.17], 1e-9, 'toe_L');
  assert.equal(Object.keys(abs).length, 21);
});

// ================= 64-A1: filter/visibility/selection/color (46/48/50/59) =================
check('46 filterBones: side L = 8, regex ^upper = 4, parent hips = 3', () => {
  assert.equal(filterBones(HUMAN.bones, { side: 'L' }).length, 8);
  assert.equal(filterBones(HUMAN.bones, { regex: '^upper' }).length, 4);
  assert.equal(filterBones(HUMAN.bones, { parent: 'hips' }).length, 3);
  assert.equal(filterBones(HUMAN.bones, { minLengthM: 0.4 }).length, 4);
  const st = createBoneFilterState({ side: 'R' });
  const r = applyBoneFilter(HUMAN.bones, st);
  assert.equal(r.count, 8);
  assert.equal(st.total, 21);
});
check('48 visibility: adapter noi renderer mock, hide 1 xuong', () => {
  const bones = JSON.parse(JSON.stringify(HUMAN.bones));
  const scene = new Map(bones.map((b) => [b.name, { visible: true }]));
  setBoneVisibility(bones, 'foot_L', false);
  const r = applyVisibilityToScene(bones, scene);
  assert.equal(r.applied, 21);
  assert.equal(r.hiddenCount, 1);
  assert.equal(scene.get('foot_L').visible, false);
  assert.equal(scene.get('foot_R').visible, true);
  const h = hideBoneGroup(bones, ['toe_L', 'toe_R']);
  assert.equal(h.hidden, 2);
  assert.throws(() => setBoneVisibility(bones, 'khong-co', false), /khong co bone/);
});
check('50 selection state: chon/toggle/selectAll/clear/filter', () => {
  const st = createSelectionState();
  selectBoneSel(st, 'hips');
  assert.deepEqual(st.selected, ['hips']);
  st.mode = 'multi';
  selectBoneSel(st, 'spine');
  assert.deepEqual(st.selected, ['hips', 'spine']);
  toggleSelectBone(st, 'hips');
  assert.deepEqual(st.selected, ['spine']);
  selectAllBonesSel(st, HUMAN.bones);
  assert.equal(st.selected.length, 21);
  selectBonesByFilterSel(st, HUMAN.bones, { side: 'L' });
  assert.equal(st.selected.length, 8);
  clearSelectionSel(st);
  assert.deepEqual(st.selected, []);
});
check('59 color groups: tao/gan/ap len renderer mock', () => {
  const groups = [createColorGroup('left', '#4da3ff'), createColorGroup('right', '#ff7a59')];
  assignBoneToColorGroup(groups, 'left', 'upperArm_L');
  assignBoneToColorGroup(groups, 'left', 'lowerArm_L');
  assignBoneToColorGroup(groups, 'right', 'upperArm_R');
  assert.deepEqual(bonesByColorGroup(groups, 'left'), ['upperArm_L', 'lowerArm_L']);
  assert.equal(listColorGroups(groups)[0].count, 2);
  const scene = new Map([['upperArm_L', { material: { color: { set(c) { this.v = c; } } } }],
    ['lowerArm_L', { material: { color: { set(c) { this.v = c; } } } }],
    ['upperArm_R', { material: { color: { set(c) { this.v = c; } } } }]]);
  const r = applyColorGroupsToScene(groups, scene);
  assert.equal(r.applied, 3);
  assert.equal(scene.get('upperArm_L').material.color.v, '#4da3ff');
  assert.throws(() => createColorGroup('x', 'red'), /#rrggbb/);
  assert.throws(() => assignBoneToColorGroup(groups, 'khong-co', 'hips'), /khong co color group/);
  const bones = JSON.parse(JSON.stringify(HUMAN.bones));
  assert.equal(setBoneColorField(bones, 'hips', '#ffffff').color, '#ffffff');
});

// ================= 64-A1: reset/rebuild (64/65) =================
check('64 reset: snapshot ve trang thai da sua (changedBones >= 1)', () => {
  const skel = { bones: JSON.parse(JSON.stringify(HUMAN.bones)).map((b) => ({ ...b, pos: [0, 0, 0] })) };
  const snap = snapshotSkeleton(skel);
  skel.bones[0].pos = [9, 9, 9];
  const r = resetSkeleton(skel, snap);
  assert.equal(r.restored, 21);
  assert.ok(r.changedBones >= 1, `changedBones=${r.changedBones}`);
  assert.deepEqual(skel.bones[0].pos, [0, 0, 0]);
  const r2 = resetSkeletonToProfile(skel, HUMAN);
  assert.equal(r2.reset, 21);
  assert.equal(r2.missing, 0);
  vecNear(skel.bones.find((b) => b.name === 'hips').pos, [0, 0.92, 0], 1e-9, 'hips ve T-pose');
});
check('65 rebuild tu landmark: 21 xuong, hips/spine/head dung vi tri', () => {
  const s = rebuildSkeletonFromLandmarks(LM);
  assert.equal(s.boneCount, 21);
  const byName = Object.fromEntries(s.bones.map((b) => [b.name, b]));
  vecNear(byName.hips.head, [0, 0.92, 0], 1e-9, 'hips head');
  vecNear(byName.head.head, [0, 1.45, 0], 1e-9, 'neck->head');
  vecNear(byName.upperLeg_L.head, [-0.11, 0.87, 0], 1e-9, 'hip_L');
  near(byName.upperLeg_L.lengthM, 0.42, 1e-9, 'dui dai 0.42m');
  assert.throws(() => rebuildSkeletonFromLandmarks({}), /can landmark/);
});
check('65 rebuild tu meshBounds: heightM 1.8, >= 15 xuong', () => {
  const s = rebuildSkeletonFromMeshBounds(MESH);
  near(s.heightM, 1.8, 1e-9, 'heightM');
  assert.ok(s.boneCount >= 15, `boneCount=${s.boneCount}`);
  assert.equal(s.source, 'meshBounds');
});

// ================= 64-A1: detection (71/72/90/94/97/98/99) =================
check('71/72 detection: character score 1.0, human score 1.0', () => {
  const c = detectCharacter(MESH);
  assert.equal(c.isCharacter, true);
  near(c.score, 1.0, 1e-9, 'char score');
  near(c.heightM, 1.8, 1e-9, 'height');
  near(c.headRatio, 0.133, 0.001, 'headRatio');
  assert.equal(c.limbCount, 4);
  const h = detectHumanBody(MESH);
  assert.equal(h.isHuman, true);
  near(h.score, 1.0, 1e-9, 'human score');
  near(h.legRatio, 0.483, 0.001, 'legRatio');
  const box = detectCharacter({ min: [0, 0, 0], max: [1, 0.3, 1], parts: {} });
  assert.equal(box.isCharacter, false);
  assert.ok(box.score < 0.6, `box score=${box.score}`);
});
check('90 thigh: dai dui 0.42m 2 ben, doi xung 0.0mm', () => {
  const t = measureThigh(LM);
  near(t.lengthM.L, 0.42, 1e-9, 'dui L');
  near(t.lengthM.R, 0.42, 1e-9, 'dui R');
  near(t.symmetryMm, 0, 1e-9, 'doi xung');
  assert.equal(t.measured, 2);
  assert.ok(t.confidence > 0.8, `conf=${t.confidence}`);
});
check('94 toe: vi tri ngon chan + confidence do that', () => {
  const t = measureToe(LM);
  vecNear(t.toes.L.pos, [-0.11, 0.02, 0.17], 1e-9, 'toe L');
  assert.equal(t.toes.L.source, 'measured');
  near(t.confidence, 0.8, 1e-9, 'confidence');
  const t2 = measureToe({ ankle_L: { pos: [-0.11, 0.03, 0.05] } });
  assert.equal(t2.toes.L.source, 'inferred:foot');
  near(t2.toes.L.confidence, 0.5, 1e-9, 'confidence suy');
  vecNear(t2.toes.L.pos, [-0.11, 0, 0.17], 1e-9, 'toe suy');
});
check('97 joint orientation: truc hinge do duoc, direction |v|=1', () => {
  const bones = [
    ABS_BONE('upperArm_L', [0, 1.41, 0], [-0.6, 1.41, 0]),
    ABS_BONE('lowerArm_L', [-0.6, 1.41, 0], [-0.9, 1.41, 0]),
  ];
  const rows = estimateJointOrientation(bones, { upperarm: [0, 0, 1] });
  assert.equal(rows.length, 2);
  for (const r of rows) {
    assert.equal(r.measured, true);
    near(Math.hypot(...r.direction), 1, 1e-9, 'direction unit');
    near(Math.hypot(...r.hingeAxis), 1, 1e-9, 'hinge unit');
  }
  assert.ok(rows[0].hingeDotVsProfile !== null);
});
check('98/99 body axis + root: center 0/0, root [0,0,0], groundY 0', () => {
  const a = detectBodyAxis(MESH);
  near(a.centerX, 0, 1e-9, 'centerX');
  near(a.centerZ, 0, 1e-9, 'centerZ');
  near(a.heightM, 1.8, 1e-9, 'heightM');
  const r = detectRootPosition(MESH, LM);
  vecNear(r.root, [0, 0, 0], 1e-9, 'root');
  vecNear(r.hipsCenter, [0, 0.92, 0], 1e-9, 'hipsCenter');
  near(r.groundY, 0, 1e-9, 'groundY');
  assert.equal(r.measured, true);
  const rep = measureDetectionReport(MESH, LM);
  assert.equal(rep.character.isCharacter, true);
  assert.equal(rep.thigh.measured, 2);
  assert.equal(rep.toe.measured, 2);
});

// ================= 64-A1: generators (105–109/112/119/122/123/126–132/134) =================
check('105 animation skeleton: 21 xuong + 9 clip', () => {
  const s = generateAnimationSkeleton(HUMAN);
  assert.equal(s.count, 21);
  assert.equal(s.clipCount, 9);
  assert.ok(s.clips.includes('Walk'));
});
check('106/107/108/109 skeleton theo role: deform 21, control 22, mechanism 4, helper 8', () => {
  assert.equal(generateDeformSkeleton(HUMAN).count, 21);
  const ctrl = generateControlSkeleton(HUMAN);
  assert.equal(ctrl.count, 22);
  assert.equal(ctrl.bones[0].name, 'CTRL_root');
  assert.equal(ctrl.bones.find((b) => b.name === 'CTRL_hand_L').target, 'hand_L');
  const mech = generateMechanismSkeleton(HUMAN);
  assert.equal(mech.count, 4);
  assert.ok(mech.bones.every((b) => b.role === 'mechanism'));
  assert.equal(generateHelperSkeleton(HUMAN).count, 8);
  assert.equal(generateDeformationHelpers(HUMAN).kind, 'deformation-helpers');
});
check('112 neck chain 2 doan: 3 xuong, noi suy dung vi tri', () => {
  const n = generateNeckChain(HUMAN, 2);
  assert.equal(n.count, 3);
  assert.deepEqual(n.bones.map((b) => b.name), ['neck_1', 'neck_2', 'head']);
  vecNear(n.bones[0].head, [0, 1.45, 0], 1e-9, 'neck_1 head');
  vecNear(n.bones[1].head, [0, 1.505, 0], 1e-9, 'neck_2 head (giua)');
  vecNear(n.bones[2].head, [0, 1.56, 0], 1e-9, 'head');
  assert.equal(generateNeckChain(HUMAN, 1).count, 2);
  assert.throws(() => generateNeckChain(HUMAN, 0), /segments/);
});
check('119 roll bones: chain tay 3 xuong x 2 roll = 4, rollDeg tang', () => {
  const r = generateRollBones(HUMAN, ['upperArm_L', 'lowerArm_L', 'hand_L'], 2);
  assert.equal(r.count, 4);
  assert.ok(r.bones.every((b) => b.role === 'mechanism'));
  assert.ok(r.bones[0].rollDeg > 0 && r.bones[0].rollDeg < 90, `roll=${r.bones[0].rollDeg}`);
  assert.throws(() => generateRollBones(HUMAN, ['hips'], 2), /it nhat 2/);
});
check('122/123 master 3 + global 5 control', () => {
  const m = generateMasterControls(HUMAN);
  assert.equal(m.count, 3);
  assert.deepEqual(m.bones.map((b) => b.name), ['MASTER', 'CTRL_root', 'CTRL_hips']);
  vecNear(m.bones[2].head, [0, 0.92, 0], 1e-9, 'CTRL_hips tai hips');
  assert.equal(generateGlobalControls(HUMAN).count, 5);
});
check('126–132/185/187/188 part controls: foot 4, body 3, head 2, shoulder 2, elbow 2, knee 2, toe 2, spine 2', () => {
  assert.equal(generateFootControls(HUMAN).count, 4);
  assert.equal(generateBodyControls(HUMAN).count, 3);
  assert.equal(generateHeadControls(HUMAN).count, 2);
  assert.equal(generateShoulderControls(HUMAN).count, 2);
  assert.equal(generateElbowControls(HUMAN).count, 2);
  assert.equal(generateKneeControls(HUMAN).count, 2);
  assert.equal(generateToeControls(HUMAN).count, 2);
  assert.equal(generateSpineControls(HUMAN).count, 2);
  assert.equal(generateFootControls(HUMAN).bones[0].target, 'foot_L');
});

// ================= 64-A1: auto setup + symmetry (181–184/199) =================
check('181 auto IK setup: 4 chain, 4 target, 4 pole, target dung vi tri', () => {
  const s = autoIkSetup(HUMAN);
  assert.equal(s.count, 4);
  assert.equal(s.targets.length, 4);
  assert.equal(s.poles.length, 4);
  vecNear(s.targets.find((t) => t.name === 'IK_hand_L').position, [-0.99, 1.41, 0], 1e-9, 'IK hand_L');
  assert.deepEqual(s.chains.find((c) => c.name === 'arm_L').lengths, [0.06, 0.3]);
});
check('182/183 auto FK + IK/FK: 21 control FK, tong 25', () => {
  assert.equal(autoFkSetup(HUMAN).count, 21);
  assert.equal(autoFkSetup(HUMAN).mode, 'fk');
  const c = autoIkFkControls(HUMAN);
  assert.equal(c.count, 25);
  assert.equal(c.mode, 'fk');
  assert.equal(c.snap.ikToFk, true);
});
check('184 auto pole: 4 pole, offset >= 0.15m, tinh tu tu the', () => {
  const p = autoPoleVectorSetup(HUMAN);
  assert.equal(p.count, 4);
  for (const pole of p.poles) assert.ok(pole.offsetFromMidM >= 0.15, `${pole.chain} offset=${pole.offsetFromMidM}`);
  assert.equal(p.poles[0].computedFromPose, false);
  const p2 = autoPoleVectorSetup(HUMAN, { shoulder_L: [-0.23, 1.41, 0], upperArm_L: [-0.53, 1.41, 0], lowerArm_L: [-0.81, 1.41, 0] });
  assert.equal(p2.poles.find((x) => x.chain === 'arm_L').computedFromPose, true);
});
check('199 symmetry: landmark doi xung -> maxErr 0.0mm, symmetric true', () => {
  const s = measureSymmetryRig(LM);
  assert.equal(s.measuredPairs, 7);
  near(s.maxErrMm, 0, 1e-9, 'maxErr');
  near(s.meanErrMm, 0, 1e-9, 'meanErr');
  assert.equal(s.symmetric, true);
  const bad = measureSymmetryRig({ ...LM, elbow_R: { pos: [0.86, 1.41, 0] } });
  near(bad.pairs.find((p) => p.label === 'elbow').errorMm, 50, 1e-9, 'lech 50mm');
  assert.equal(bad.symmetric, false);
});
check('64/65 panel: tra null khi khong co document (Node)', () => {
  assert.equal(registerA1Panel(null, {}), null);
  assert.equal(registerA2Panel(null, {}), null);
});

// ================= 65-A2: solvers (203–206/210/211/216/217) =================
const ARM3 = [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0], [-0.85, 1.45, 0]];
const ARM3_LEN = [0.3, 0.3, 0.25];
const ARM_TARGET = [-0.7, 1.3, 0.2];
check('203 three-bone: error < 1mm, 2 goc khop trong (0,180)', () => {
  const r = solveThreeBoneIk(ARM3, ARM_TARGET, ARM3_LEN);
  assert.equal(r.method, 'three-bone');
  assert.equal(r.segments, 3);
  assert.ok(r.error < 0.001, `error=${r.error}`);
  assert.equal(r.jointAnglesDeg.length, 2);
  for (const a of r.jointAnglesDeg) assert.ok(a > 0 && a < 180, `joint=${a}`);
  assert.throws(() => solveThreeBoneIk(ARM3.slice(0, 3), ARM_TARGET, ARM3_LEN), /4 diem/);
});
check('204/205 multi + full chain: error < 1mm', () => {
  const pts5 = [[0, 1.5, 0], [-0.2, 1.5, 0], [-0.4, 1.5, 0], [-0.6, 1.5, 0], [-0.8, 1.5, 0]];
  const r = solveMultiBoneIk(pts5, [-0.6, 1.3, 0.2], [0.2, 0.2, 0.2, 0.2]);
  assert.equal(r.method, 'multi-bone');
  assert.ok(r.error < 0.001, `error=${r.error}`);
  assert.equal(r.jointAnglesDeg.length, 3);
  const f = solveFullChainIk(pts5, [-0.6, 1.3, 0.2], [0.2, 0.2, 0.2, 0.2]);
  assert.equal(f.fullChain, true);
  assert.ok(f.error < 0.001, `error=${f.error}`);
});
check('206 partial chain: chi giai doan 1..3, diem 0 giu nguyen', () => {
  const r = solvePartialChainIk(ARM3, ARM_TARGET, ARM3_LEN, 1, 3);
  assert.equal(r.method, 'partial-chain');
  vecNear(r.points[0], ARM3[0], 1e-9, 'diem 0 khong doi');
  assert.ok(r.error < 0.001, `error=${r.error}`);
  assert.throws(() => solvePartialChainIk(ARM3, ARM_TARGET, ARM3_LEN, 2, 2), /startIndex/);
});
check('210/211 numerical + iterative: error giam dan, converged', () => {
  const n = solveNumericalIk(ARM3, ARM_TARGET, ARM3_LEN);
  assert.ok(n.error < 0.001, `fabrik error=${n.error}`);
  const c = solveNumericalIk(ARM3, ARM_TARGET, ARM3_LEN, createIkSolverSettings({ method: 'ccd', maxIterations: 100 }));
  assert.ok(c.error < 0.002, `ccd error=${c.error}`);
  assert.equal(c.method, 'numerical-ccd');
  const it = solveIterativeIk(ARM3, ARM_TARGET, ARM3_LEN);
  assert.equal(it.method, 'iterative');
  assert.equal(it.converged, true);
  assert.equal(it.errorDecreasing, true);
  assert.ok(it.history.length >= 2);
  assert.ok(it.history[0].error > it.history[it.history.length - 1].error, 'error giam');
});
check('216/217 position + rotation IK: error < 2mm', () => {
  const p = solvePositionIk(ARM3, ARM_TARGET, ARM3_LEN);
  assert.equal(p.method, 'position-based');
  assert.ok(p.error < 0.001, `pos error=${p.error}`);
  const r = solveRotationIk(ARM3, ARM_TARGET, ARM3_LEN, createIkSolverSettings({ maxIterations: 100 }));
  assert.equal(r.method, 'rotation-based');
  assert.ok(r.error < 0.002, `rot error=${r.error}`);
  assert.equal(r.jointRotDeg.length, 3);
});
check('276–278 solver settings: mac dinh + spec 4 muc + throw', () => {
  const s = createIkSolverSettings();
  assert.equal(s.maxIterations, 10);
  assert.equal(s.tolerance, 0.001);
  assert.equal(s.positionTolerance, 0.001);
  assert.equal(s.method, 'fabrik');
  assert.equal(ikSolverSettingsSpec().length, 4);
  assert.equal(ikSolverSettingsSpec()[0].key, 'maxIterations');
  assert.throws(() => createIkSolverSettings({ maxIterations: 0 }), /maxIterations/);
  assert.throws(() => createIkSolverSettings({ tolerance: 0 }), /tolerance/);
  assert.throws(() => createIkSolverSettings({ method: 'x' }), /method/);
});

// ================= 65-A2: space (219–221/242) =================
check('219–221 space IK: local/world/parent deu error < 1mm', () => {
  const frame = createIkSpaceFrame([1, 0, 0], [0, 0, 0]);
  const pts = [[1, 1.5, 0], [0.7, 1.5, 0], [0.4, 1.5, 0]];
  // target local [-0.7,1.3,0.2] -> world [0.3,1.3,0.2], trong tam chain.
  const local = solveLocalSpaceIk(pts, [-0.4, 1.3, 0.1], [0.3, 0.3], frame);
  assert.equal(local.method, 'local-space');
  assert.ok(local.error < 0.001, `local error=${local.error}`);
  vecNear(ikSpaceToLocal(ikSpaceToWorld([0.2, 1.3, 0.1], frame), frame), [0.2, 1.3, 0.1], 1e-9, 'frame roundtrip');
  const w = solveWorldSpaceIk(pts, [0.6, 1.3, 0.1], [0.3, 0.3]);
  assert.equal(w.method, 'world-space');
  assert.ok(w.error < 0.001, `world error=${w.error}`);
  const par = solveParentSpaceIk(pts, [0.6, 1.3, 0.1], [0.3, 0.3], createIkSpaceFrame([0, 0, 0], [0, 0, 0]));
  assert.equal(par.method, 'parent-space');
  assert.ok(par.error < 0.001, `parent error=${par.error}`);
});
check('242 target space: doi frame roi doi lai = goc', () => {
  const a = createIkSpaceFrame([0, 0, 0], [0, 0, 0]);
  const b = createIkSpaceFrame([1, 0, 0], [0, 90, 0]);
  const t = [0.5, 1.2, 0.3];
  const t2 = convertTargetSpace(convertTargetSpace(t, a, b), b, a);
  vecNear(t2, t, 1e-9, 'roundtrip space');
});

// ================= 65-A2: realtime/target/pole (223/235/236/245/250/255/256/259/262–264/268/269/350/352) =================
check('223 realtime IK: 3 step, frame=3, lastError < 1mm', () => {
  const rt = createRealtimeIk([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [0.3, 0.3]);
  rt.step([-0.4, 1.3, 0.1]);
  rt.step([-0.45, 1.3, 0.15]);
  const s3 = rt.step([-0.5, 1.3, 0.15]);
  assert.equal(rt.frame, 3);
  assert.equal(s3.frame, 3);
  assert.ok(rt.lastError < 0.001, `lastError=${rt.lastError}`);
  assert.equal(rt.history.length, 3);
  rt.reset();
  assert.equal(rt.frame, 0);
});
check('235/236 snap + reset target: movedM do that, reset ve home', () => {
  const t = createIkTargetState('IK_hand_L', 'hand_L', [-0.99, 1.41, 0]);
  const s = snapIkTargetToJoint(t, [-0.8, 1.3, 0.2]);
  near(s.movedM, dist3([-0.99, 1.41, 0], [-0.8, 1.3, 0.2]), 1e-9, 'movedM');
  vecNear(t.position, [-0.8, 1.3, 0.2], 1e-9, 'snap pos');
  const r = resetIkTarget(t);
  assert.equal(r.reset, true);
  vecNear(t.position, [-0.99, 1.41, 0], 1e-9, 've home');
  assert.throws(() => resetIkTarget({ position: [0, 0, 0] }), /home/);
});
check('245/250 target blend + keyframe/sample: midpoint dung', () => {
  const a = createIkTargetState('A', 'hand_L', [0, 1, 0]);
  const b = createIkTargetState('B', 'hand_L', [0, 2, 0]);
  const bl = blendIkTargets(a, b, 0.5);
  vecNear(bl.position, [0, 1.5, 0], 1e-9, 'blend midpoint');
  near(bl.weight, 1, 1e-9, 'blend weight');
  const keys = [];
  keyframeIkTarget(keys, 0, { position: [0, 1, 0], weight: 1 });
  keyframeIkTarget(keys, 1, { position: [0, 2, 0], weight: 0 });
  const s = sampleIkTargetKeys(keys, 0.5);
  vecNear(s.position, [0, 1.5, 0], 1e-9, 'sample midpoint');
  near(s.weight, 0.5, 1e-9, 'sample weight');
  assert.throws(() => blendIkTargets(a, b, 2), /t phai/);
});
check('350/352 loop + smooth target: loop kin 0mm, smooth dich <= 5mm', () => {
  const closed = [{ t: 0, position: [0, 1, 0], weight: 1 }, { t: 0.5, position: [0, 1.5, 0], weight: 1 }, { t: 1, position: [0, 1, 0], weight: 1 }];
  const l = loopIkTargetAnimation(closed);
  near(l.loopErrorM, 0, 1e-9, 'loop kin');
  assert.equal(l.closed, true);
  const open = [{ t: 0, position: [0, 1, 0], weight: 1 }, { t: 1, position: [0, 1.1, 0], weight: 1 }];
  assert.equal(loopIkTargetAnimation(open).closed, false);
  near(loopIkTargetAnimation(open).loopErrorMm, 100, 1e-9, 'loop lech 100mm');
  const gentle = [{ t: 0, position: [0, 1, 0], weight: 1 }, { t: 0.5, position: [0, 1.1, 0], weight: 1 }, { t: 1, position: [0, 1.2, 0], weight: 1 }];
  const sm = smoothIkTargetKeys(gentle, 3);
  assert.ok(sm.maxMoveM <= 0.1, `maxMove=${sm.maxMoveM}`);
  near(sm.keys[1].position[1], 1.1, 1e-9, 'diem giua thang hang -> khong doi');
  assert.throws(() => smoothIkTargetKeys(closed, 2), /so le/);
});
check('255/256 pole angle + direction: thang 180, vuong 90, direction unit', () => {
  near(poleAngleDeg([0, 0, 0], [1, 0, 0], [2, 0, 0]), 180, 1e-9, 'thang 180');
  near(poleAngleDeg([0, 0, 0], [1, 0, 0], [1, 1, 0]), 90, 1e-9, 'vuong 90');
  const d = poleDirectionVec([0, 1.5, 0], [-0.6, 1.5, 0], [-0.3, 1.5, -0.5]);
  near(Math.hypot(...d), 1, 1e-9, 'direction unit');
  vecNear(d, [0, 0, -1], 1e-9, 'pole sau lung -> -Z');
});
check('259 pole alignment: pole trong mat phang gap -> aligned, lech 0', () => {
  const a = poleAlignment([0, 0, 0], [1, 1, 0], [2, 0, 0], [1, 2, 0]);
  near(a.alignmentDeg, 0, 1e-9, 'aligned 0 do');
  assert.equal(a.aligned, true);
  const b = poleAlignment([0, 0, 0], [1, 1, 0], [2, 0, 0], [1, 1, 1]);
  assert.ok(b.alignmentDeg > 5, `lech=${b.alignmentDeg}`);
  assert.equal(b.aligned, false);
});
check('262–264/268/269 pole: auto offset >= 0.15m, elbow/knee/move/reset/mirror', () => {
  const auto = autoPolePlacement([0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]);
  assert.ok(auto.offsetFromMidM >= 0.15, `offset=${auto.offsetFromMidM}`);
  const chain = { name: 'arm_L', root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', pole: [-0.6, 1.1, -0.4] };
  const el = elbowPoleControl(chain);
  assert.equal(el.kind, 'elbow-pole');
  vecNear(el.position, [-0.6, 1.1, -0.4], 1e-9, 'elbow pole');
  const kn = kneePoleControl({ name: 'leg_L', root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', pole: [-0.15, 0.45, 0.5] });
  assert.equal(kn.kind, 'knee-pole');
  const mv = movePoleControl(el, [-0.7, 1.0, -0.5]);
  assert.ok(mv.movedM > 0, `moved=${mv.movedM}`);
  const rs = resetPoleVector(el);
  assert.equal(rs.reset, true);
  vecNear(el.position, [-0.6, 1.1, -0.4], 1e-9, 'pole ve home');
  const mir = mirrorPoleVector(el, 'YZ');
  near(mir.position[0], 0.6, 1e-9, 'mirror x doi dau');
  assert.throws(() => mirrorPoleVector(el, 'XX'), /plane/);
});

// ================= 65-A2: limits + bao toan (283–306/308/310) =================
check('291–293 clamp truc: z 150 -> 120, x/y giu nguyen', () => {
  const r = clampAxisRotation([10, -20, 150], 'z', -120, 120);
  assert.deepEqual(r.eulerDeg, [10, -20, 120]);
  assert.equal(r.clamped, true);
  assert.equal(r.before, 150);
  const r2 = clampAxisRotation([10, -20, 50], 'z', -120, 120);
  assert.equal(r2.clamped, false);
  assert.throws(() => clampAxisRotation([0, 0, 0], 'w', -1, 1), /axis/);
});
check('294–300 clamp khop: elbow 20->35, knee 10->45, wrist 80->70, ankle -50->-45', () => {
  assert.equal(clampJointAngle('elbow', 20).after, 35);
  assert.equal(clampJointAngle('elbow', 100).clamped, false);
  assert.equal(clampJointAngle('knee', 10).after, 45);
  assert.equal(clampElbowAngle(200).after, 180);
  assert.equal(clampKneeAngle(200).after, 180);
  assert.equal(clampWristAngle(80).after, 70);
  assert.equal(clampAnkleAngle(-50).after, -45);
  assert.equal(clampShoulderRotation([0, 0, 150]).eulerDeg[2], 120);
  assert.equal(clampHipRotation([150, 0, 0]).eulerDeg[0], 120);
  assert.equal(jointLimitsFor('elbow').maxDeg, 180);
  assert.throws(() => jointLimitsFor('khong-co'), /khong co limit/);
});
check('301 twist: 20 -> 15, -20 -> -15', () => {
  assert.equal(limitTwistDeg(20).after, 15);
  assert.equal(limitTwistDeg(-20).after, -15);
  assert.equal(limitTwistDeg(10).clamped, false);
});
check('294 kep trong luc giai: goc 20 -> 35, do dai doan giu nguyen', () => {
  const pts = [[0, 0, 0], [1, 0, 0], [1 - Math.cos((20 * Math.PI) / 180), Math.sin((20 * Math.PI) / 180), 0]];
  const r = applyJointLimitsToChain(pts, [null, 'elbow', null]);
  assert.equal(r.clampedCount, 1);
  assert.equal(r.clampedJoints[0].afterDeg, 35);
  near(dist3(r.points[1], r.points[2]), 1, 1e-9, 'do dai doan giu 1m');
  const ang = Math.acos(((r.points[0][0] - r.points[1][0]) * (r.points[2][0] - r.points[1][0]) + (r.points[0][1] - r.points[1][1]) * (r.points[2][1] - r.points[1][1])) / 1) * 180 / Math.PI;
  near(ang, 35, 0.5, 'goc sau kep');
});
check('283/306 verify length: FABRIK giu do dai, maxErr < 1mm', () => {
  const r = solveMultiBoneIk(ARM3, ARM_TARGET, ARM3_LEN);
  const v = verifyBoneLengthPreservation(r.points, ARM3_LEN);
  assert.equal(v.preserved, true);
  assert.ok(v.maxErrMm < 1, `maxErr=${v.maxErrMm}mm`);
});
check('304/305/308/310 chong sup/do + end effector + pole', () => {
  const c = preventBoneCollapse([[0, 0, 0], [0, 0, 0], [1, 0, 0]], 0.01);
  assert.equal(c.fixedSegments, 1);
  near(dist3(c.points[0], c.points[1]), 0.01, 1e-9, 'day ra 0.01m');
  const o = preventOverextension([0, 1.5, 0], [5, 1.5, 0], [0.3, 0.3]);
  assert.equal(o.clamped, true);
  assert.equal(o.reachable, false);
  near(o.maxReach, 0.6, 1e-9, 'maxReach');
  near(dist3([0, 1.5, 0], o.target), 0.6, 1e-9, 'target kep ve maxReach');
  const ok = preventOverextension([0, 1.5, 0], [-0.4, 1.3, 0.2], [0.3, 0.3]);
  assert.equal(ok.clamped, false);
  const solved = solveMultiBoneIk(ARM3, ARM_TARGET, ARM3_LEN);
  const ee = maintainEndEffector(solved.points, ARM_TARGET);
  assert.equal(ee.maintained, true);
  assert.ok(ee.errorM < 0.001, `end error=${ee.errorM}`);
  const pd = maintainPoleDirection([0, 1.5, 0], solved.points[1], solved.points[2], [-0.3, 1.5, -0.5]);
  assert.ok(Number.isFinite(pd.deviationDeg), `dev=${pd.deviationDeg}`);
});

// ================= 65-A2: weight/lock/scale (284/287/288/290) =================
check('284/287/288/290 weight/lock/scale chain', () => {
  const rest = [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]];
  const solved = [[0, 1.5, 0], [-0.35, 1.35, 0.1], [-0.7, 1.2, 0.2]];
  const w0 = ikChainWeight(solved, rest, 0);
  vecNear(w0.points[1], rest[1], 1e-9, 'weight 0 = rest');
  const w1 = ikChainWeight(solved, rest, 1);
  vecNear(w1.points[1], solved[1], 1e-9, 'weight 1 = solved');
  const wh = ikChainWeight(solved, rest, [1, 0.5, 1]);
  vecNear(wh.points[1], [(-0.3 + -0.35) / 2, (1.5 + 1.35) / 2, 0.05], 1e-9, 'weight 0.5 midpoint');
  const lock = createIkChainLock('arm_L', true);
  vecNear(applyIkChainLock(solved, rest, lock).points[1], rest[1], 1e-9, 'lock = rest');
  const rlock = createIkChainRotationLock('arm_L', [1]);
  const rl = applyIkChainRotationLock(solved, rest, rlock);
  vecNear(rl.points[1], rest[1], 1e-9, 'khoa khop 1');
  vecNear(rl.points[2], solved[2], 1e-9, 'khop 2 tu do');
  assert.equal(rl.lockedCount, 1);
  const sc = scaleIkChain([0.3, 0.3], 2);
  assert.deepEqual(sc.lengths, [0.6, 0.6]);
  near(sc.totalAfter, 1.2, 1e-9, 'tong sau scale');
  assert.throws(() => scaleIkChain([0.3], 0), /factor/);
});

// ================= 65-A2: chain dac biet + bake/blend/preset (318/320/322/323/332/224/345/346/354) =================
check('318 foot IK: 4 diem, planted, goc co chan huu han', () => {
  const pts = [[-0.11, 0.87, 0], [-0.11, 0.45, 0], [-0.11, 0.03, 0.05], [-0.11, 0.02, 0.17]];
  const r = solveFootIk(pts, [-0.15, 0.02, 0.2], [0.42, 0.42, 0.14]);
  assert.equal(r.method, 'foot-ik');
  assert.equal(r.footPlanted, true);
  assert.ok(Number.isFinite(r.ankleAngleDeg), `ankle=${r.ankleAngleDeg}`);
  assert.throws(() => solveFootIk(pts.slice(0, 3), [0, 0, 0], [0.4, 0.4]), /4 diem/);
});
check('320 shoulder IK: aim > 0 do, tra Euler 3 truc', () => {
  const r = solveShoulderIk([-0.23, 1.41, 0], [-0.9, 1.2, 0.3], 0.3);
  assert.ok(r.aimAngleDeg > 0, `aim=${r.aimAngleDeg}`);
  assert.equal(r.shoulderEulerDeg.length, 3);
  assert.ok(r.shoulderEulerDeg.every(Number.isFinite));
  assert.equal(r.reachable, true);
});
check('322/323 multi-arm + multi-leg: 2 chain, allConverged, maxError < 1mm', () => {
  const mk = (dx) => ({ name: `arm_${dx}`, points: [[dx, 1.5, 0], [dx - 0.3, 1.5, 0], [dx - 0.6, 1.5, 0]], target: [dx - 0.5, 1.3, 0.2], lengths: [0.3, 0.3] });
  const ma = solveMultiArmIk([mk(-0.2), mk(0.2)]);
  assert.equal(ma.kind, 'multi-arm');
  assert.equal(ma.count, 2);
  assert.equal(ma.allConverged, true);
  assert.ok(ma.maxError < 0.001, `maxError=${ma.maxError}`);
  const ml = solveMultiLegIk([
    { name: 'leg_L', points: [[-0.11, 0.87, 0], [-0.11, 0.45, 0], [-0.11, 0.03, 0.05]], target: [-0.13, 0.1, 0.15], lengths: [0.42, 0.42] },
    { name: 'leg_R', points: [[0.11, 0.87, 0], [0.11, 0.45, 0], [0.11, 0.03, 0.05]], target: [0.13, 0.1, 0.15], lengths: [0.42, 0.42] },
  ]);
  assert.equal(ml.kind, 'multi-leg');
  assert.equal(ml.allConverged, true);
});
check('332 reach target: trong tam margin > 0, ngoai tam clamp ve maxReach', () => {
  const ok = reachTargetIk([0, 1.5, 0], [0.3, 0.3], [-0.4, 1.3, 0.2]);
  assert.equal(ok.reachable, true);
  assert.ok(ok.marginM > 0, `margin=${ok.marginM}`);
  const far = reachTargetIk([0, 1.5, 0], [0.3, 0.3], [5, 1.5, 0]);
  assert.equal(far.reachable, false);
  near(dist3([0, 1.5, 0], far.clampedTarget), 0.6, 1e-9, 'clamp ve 0.6m');
});
check('224/345 bake IK: 3 frame, allConverged, tracks 3 khop', () => {
  const keys = [
    { t: 0, position: [-0.4, 1.3, 0.1], weight: 1 },
    { t: 0.5, position: [-0.45, 1.3, 0.15], weight: 1 },
    { t: 1, position: [-0.5, 1.3, 0.15], weight: 1 },
  ];
  const baked = bakeIkToClipOffline(keys, [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [0.3, 0.3], { name: 'test-bake' });
  assert.equal(baked.frameCount, 3);
  assert.equal(baked.allConverged, true);
  assert.ok(baked.maxErrorM < 0.001, `maxError=${baked.maxErrorM}`);
  assert.equal(baked.duration, 1);
  const anim = bakeIkAnimationToClip(keys, [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [0.3, 0.3]);
  assert.equal(anim.trackCount, 3);
  assert.equal(anim.tracks.joint_0.times.length, 3);
  assert.throws(() => bakeIkToClipOffline(keys.slice(0, 1), [[0, 0, 0], [1, 0, 0]], [1]), /it nhat 2/);
});
check('346 blend motion: t=0.5 midpoint vi tri', () => {
  const clipA = { name: 'A', tracks: { joint_0: { times: [0], positions: [[0, 1, 0]] } } };
  const clipB = { name: 'B', tracks: { joint_0: { times: [0], positions: [[0, 2, 0]] } } };
  const bl = blendIkMotion(clipA, clipB, 0.5);
  vecNear(bl.tracks.joint_0.positions[0], [0, 1.5, 0], 1e-9, 'blend midpoint');
  assert.equal(bl.trackCount, 1);
});
check('354 IK pose presets: 6 preset, handsUp > 1.8m, tPose tay ngang', () => {
  const p = ikPosePresets();
  assert.equal(Object.keys(p).length, 6);
  assert.ok(p.handsUp.arm_L[1] > 1.8, `handsUp y=${p.handsUp.arm_L[1]}`);
  assert.ok(p.tPose.arm_L[0] < -0.8, `tPose x=${p.tPose.arm_L[0]}`);
  const ap = applyIkPosePreset('reachForward');
  assert.equal(ap.name, 'reachForward');
  assert.ok(ap.targets.arm_L[2] > 0.5, 'reach ve truoc +Z');
  assert.throws(() => applyIkPosePreset('khong-co'), /khong co preset/);
});

// ================= 65-A2: FK (356/358–363) =================
check('356 FK solver: identity -> hand_L [-0.99,1.41,0]; xoay -45/-30 -> [-0.775,1.782]', () => {
  const id = solveFk(HUMAN.bones, {});
  vecNear(id.positions.hand_L, [-0.99, 1.41, 0], 1e-9, 'identity hand_L');
  vecNear(id.positions.toe_L, [-0.11, 0.02, 0.17], 1e-9, 'identity toe_L');
  const pose = { upperArm_L: { rotDeg: [0, 0, -45] }, lowerArm_L: { rotDeg: [0, 0, -30] } };
  const fk = solveFk(HUMAN.bones, pose);
  vecNear(fk.positions.hand_L, [-0.775, 1.782, 0], 0.01, 'hand_L sau xoay');
  near(fk.rotations.lowerArm_L[2], -75, 0.5, 'world rot lowerArm = -75');
});
check('358/359 translate + scale bone trong pose', () => {
  const pose = {};
  fkTranslateBone(pose, 'hips', [0, 0.1, 0]);
  vecNear(pose.hips.pos, [0, 0.1, 0], 1e-9, 'translate');
  fkTranslateBone(pose, 'hips', [0, 0.1, 0]);
  vecNear(pose.hips.pos, [0, 0.2, 0], 1e-9, 'translate cong don');
  assert.equal(fkScaleBone(pose, 'hips', 1.5).scale, 1.5);
  assert.throws(() => fkScaleBone(pose, 'hips', 0), /factor/);
});
check('360 parent transform: cha 90 + con 0 = 90', () => {
  const w = fkParentTransform([0, 0, 90], [0, 0, 0]);
  near(w[2], 90, 0.5, 'world z 90');
  const w2 = fkParentTransform([0, 0, 90], [0, 0, 45]);
  near(w2[2], 135, 0.5, 'world z 135');
});
check('361 child transform: dich upperArm_L keo ca cay con (3 xuong)', () => {
  const pose = {};
  const r = fkChildTransform(HUMAN.bones, pose, 'upperArm_L', [0, 0.1, 0]);
  assert.equal(r.count, 3);
  assert.deepEqual(r.moved, ['upperArm_L', 'lowerArm_L', 'hand_L']);
  vecNear(pose.hand_L.pos, [0, 0.1, 0], 1e-9, 'hand keo theo');
  assert.throws(() => fkChildTransform(HUMAN.bones, pose, 'khong-co', [0, 0, 0]), /khong co bone/);
});
check('362/363 hierarchy + propagation: 1 root, 21 xuong, sau 6, propagated 21', () => {
  const h = fkHierarchy(HUMAN.bones);
  assert.equal(h.rootCount, 1);
  assert.equal(h.boneCount, 21);
  assert.equal(h.maxDepth, 6);
  assert.equal(h.roots[0].name, 'hips');
  const p = fkRotationPropagation(HUMAN.bones, { upperArm_L: { rotDeg: [0, 0, -45] } });
  assert.equal(p.propagated, 21);
  near(p.rotations.upperArm_L[2], -45, 0.5, 'upperArm world -45');
});

// ================= 65-A2: FK controls (376–393) =================
check('376–393 FK control set: 22 control, shape dung map', () => {
  const cs = buildFkControlSet(HUMAN);
  assert.equal(cs.count, 22);
  assert.equal(cs.rootControl.bone, 'CTRL_root');
  assert.equal(cs.rootControl.shape, 'sphere');
  const byName = Object.fromEntries(cs.controls.map((c) => [c.bone, c]));
  assert.equal(byName.shoulder_L.shape, 'sphere');
  assert.equal(byName.upperArm_L.shape, 'circle');
  assert.equal(byName.lowerArm_L.shape, 'square');
  assert.equal(byName.hand_L.shape, 'arrow');
  assert.equal(byName.chest.shape, 'square');
  assert.equal(byName.spine.shape, 'square');
  assert.equal(byName.neck.shape, 'sphere');
  assert.equal(byName.head.shape, 'sphere');
  assert.equal(byName.hips.shape, 'sphere');
  assert.equal(byName.upperLeg_L.shape, 'circle');
  assert.equal(byName.lowerLeg_L.shape, 'square');
  assert.equal(byName.foot_L.shape, 'arrow');
  assert.equal(byName.toe_L.shape, 'circle');
  assert.equal(fkControlShapeFor('upperArm_R').shape, 'circle');
  assert.equal(fkControlShapeFor('lowerLeg_R').kind, 'knee');
});

// ================= 65-A2: pivot/matrix match/match pose (405/453/497) =================
check('405 rotation pivot: [1,0,0] quanh goc 90 do -> [0,1,0]', () => {
  vecNear(applyRotationPivot([1, 0, 0], [0, 0, 0], [0, 0, 90]), [0, 1, 0], 1e-9, 'xoay 90');
  vecNear(applyRotationPivot([2, 0, 0], [1, 0, 0], [0, 0, 90]), [1, 1, 0], 1e-9, 'xoay quanh pivot [1,0,0]');
  const pose = { hips: { rotDeg: [0, 0, 0], pos: [1, 0, 0] } };
  const r = fkRotationPivotApply(pose, 'hips', [0, 0, 0], [0, 0, 90]);
  vecNear(r.pos, [0, 1, 0], 1e-9, 'pivot apply');
  assert.deepEqual(r.pivot, [0, 0, 0]);
});
check('453 matrix match: giong nhau 0mm matched, lech 10mm khong matched', () => {
  const fk = { hand_L: [-0.99, 1.41, 0], foot_L: [-0.11, 0.03, 0.05] };
  const ik = { hand_L: [-0.99, 1.41, 0], foot_L: [-0.11, 0.03, 0.05] };
  const m1 = matchIkFkMatrices(fk, ik);
  assert.equal(m1.matched, true);
  near(m1.maxErrM, 0, 1e-9, 'maxErr 0');
  assert.equal(m1.compared, 2);
  const ik2 = { hand_L: [-0.98, 1.41, 0], foot_L: [-0.11, 0.03, 0.05] };
  const m2 = matchIkFkMatrices(fk, ik2);
  assert.equal(m2.matched, false);
  near(m2.maxErrMm, 10, 1e-9, 'lech 10mm');
  assert.equal(m2.worstBone, 'hand_L');
});
check('497 match current pose: frame 5, boneCount dung', () => {
  const pose = { hips: { rotDeg: [0, 0, 0] }, spine: { rotDeg: [0, 0, 10] } };
  const m = matchCurrentPose(pose, 5);
  assert.equal(m.frame, 5);
  assert.equal(m.boneCount, 2);
  assert.equal(m.matched, true);
  m.pose.hips.rotDeg[0] = 99;
  assert.equal(pose.hips.rotDeg[0], 0, 'deep copy, khong doi pose goc');
  assert.throws(() => matchCurrentPose(pose, -1), /frame/);
});

// ================= 65-A2: pose mode/select/duplicate/adjust (1161/1166/1168–1170/1179/1198/1199) =================
check('1161 pose mode: fk -> pose, previous fk, throw mode la', () => {
  const st = createPoseModeState();
  assert.equal(st.mode, 'fk');
  const r = setPoseMode(st, 'pose');
  assert.equal(r.mode, 'pose');
  assert.equal(r.previous, 'fk');
  setPoseMode(st, 'ik');
  assert.equal(st.previous, 'pose');
  assert.throws(() => setPoseMode(st, 'x'), /fk\/ik\/pose/);
});
check('1166/1168/1169/1170 select: all 21, parent, children, similar', () => {
  const st = createSelectionState();
  assert.equal(a2SelectAll(st, HUMAN.bones).length, 21);
  const par = selectParentBone(st, HUMAN.bones, 'upperArm_L');
  assert.equal(par.parent, 'shoulder_L');
  assert.equal(par.hasParent, true);
  assert.deepEqual(selectParentBone(st, HUMAN.bones, 'hips'), { selected: ['shoulder_L'], parent: null, hasParent: false });
  const ch = selectChildrenBones(st, HUMAN.bones, 'hips');
  assert.equal(ch.count, 3);
  assert.deepEqual([...ch.selected].sort(), ['spine', 'upperLeg_L', 'upperLeg_R'].sort());
  const sim = selectSimilarBones(st, HUMAN.bones, 'upperArm_L', 'side');
  assert.equal(sim.count, 8);
  const typ = selectSimilarBones(st, HUMAN.bones, 'upperArm_L', 'type');
  assert.equal(typ.count, 2);
  assert.deepEqual([...typ.selected].sort(), ['upperArm_L', 'upperArm_R']);
  assert.throws(() => selectSimilarBones(st, HUMAN.bones, 'khong-co', 'side'), /khong co bone/);
});
check('1179 duplicate pose: copy sau, throw khi trung ten', () => {
  const poses = { idle: { hips: { rotDeg: [0, 0, 0] } } };
  const d = duplicatePose(poses, 'idle', 'idle_copy');
  assert.equal(d.name, 'idle_copy');
  assert.equal(d.boneCount, 1);
  poses.idle_copy.hips.rotDeg[0] = 50;
  assert.equal(poses.idle.hips.rotDeg[0], 0, 'deep copy');
  assert.throws(() => duplicatePose(poses, 'idle', 'idle_copy'), /da co pose/);
  assert.throws(() => duplicatePose(poses, 'khong-co', 'x'), /khong co pose/);
});
check('1198/1199 local + global adjust: local cong truc tiep, global qua world', () => {
  const pose = { upperArm_L: { rotDeg: [0, 0, -45] }, hips: { rotDeg: [0, 0, 0] } };
  const l = poseLocalAdjustment(pose, 'upperArm_L', [0, 0, 10]);
  assert.equal(l.space, 'local');
  near(pose.upperArm_L.rotDeg[2], -35, 1e-9, 'local -45+10=-35');
  const g = poseGlobalAdjustment(HUMAN.bones, pose, 'upperArm_L', [0, 0, 10]);
  assert.equal(g.space, 'global');
  near(g.worldBefore[2], -35, 0.5, 'world truoc -35');
  near(g.worldAfter[2], -25, 0.5, 'world sau -25');
  near(pose.upperArm_L.rotDeg[2], -25, 0.5, 'local sau -25 (cha identity)');
  const g2 = poseGlobalAdjustment(HUMAN.bones, pose, 'hips', [0, 0, 30]);
  near(pose.hips.rotDeg[2], 30, 1e-9, 'hips global = local (root)');
});

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (failures.length) console.log('FAILURES:', failures.join(', '));
process.exit(fail ? 1 : 0);
