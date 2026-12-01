// tests/test-44-47-a.mjs — RIGA 2.2 nhom A (IK nang cao L1)
// Node-only, khong browser, khong three. Chay: node tests/test-44-47-a.mjs
// Exit 1 khi co FAIL. Do that: reachable true/false + sai so m, goc khuu
// do, flip (goc khong dao dau), stretch khong vuot limit, foot plant
// khong truot (foot travel khi plant ≈ 0).
import assert from 'node:assert/strict';

import {
  createIkSettings, solveIkChain, solveFullChainIk, solvePartialChainIk,
  solveWeightedIk, solveMultiTarget, solveHierarchicalIk,
  solvePositionRotationIk, createIkSpaceFrame, ikSpaceConvert,
  transformIkTargetToWorld, createIkTargetAdvanced, ikTargetEffectivePosition,
  measureTargetDistance, rotateIkTarget, scaleIkTarget, lockIkTarget,
  hideIkTarget, showIkTarget, duplicateIkTarget, mirrorIkTarget,
  snapIkTarget, resetIkTarget, deleteIkTarget, switchIkTarget,
  blendIkTargets, keyframeIkTarget, sampleIkTargetKeys, keyframeIkWeight,
  sampleIkWeightKeys, createTargetPath, sampleTargetPath, recordTargetMotion,
  solveIkDebug,
} from '../js/riga2/44-ik-advanced.js';
import {
  autoPolePlacement, poleAngle, poleDistance, poleOffset, poleAlignment,
  detectPoleFlip, correctPoleFlip, createPoleTargetAdvanced, deletePole,
  movePole, rotatePole, lockPolePosition, lockPoleRotation, resetPole,
  mirrorPole, shoulderPole, wristPole, keyframePole, samplePoleKeys,
} from '../js/riga2/45-pole-advanced.js';
import {
  JOINT_LIMITS_DEFAULT, jointLimitsFor, elbowBendDeg, clampJointBend,
  clampElbowAngle, clampKneeAngle, clampWristAngle, clampAnkleAngle,
  jointAngleAt, applyJointLimitsToChain, createChainSettings, applyStretch,
  preserveBoneLengths, preventJointFlip, preserveJointOrientation,
  preventOverextension, preventBoneCollapse, maintainEndEffector,
  maintainContact, createChainLock, weightsForChainLock, chainInfluence,
  validateIkChain,
} from '../js/riga2/46-ik-constraints.js';
import {
  solveSpineIk, solveFlexibleSpineIk, solveSplineIk, solveTailIk,
  solveTentacleIk, solveRopeIk, solveGroundContactIk, plantFoot,
  solveFootPlantIk, solveHandPlantIk, solveWallContactIk,
  solveTwoHandWeaponIk, solveObjectGrabIk, solveLookAtIk, solveBalanceIk,
  solveNeckHeadIk, solveFingerIk, solveToeIk, solveWholeBodyIk,
  solveMultiArmIk, solveMultiLegIk, mocapIkCorrection,
  createIkAnimationLibrary, addIkAnimation, getIkAnimation,
  listIkAnimations, removeIkAnimation, cleanupIkKeys, smoothIkTargetKeys,
  bakeIkToClip, retargetIkTarget, ikPosePresets,
} from '../js/riga2/47-ik-special.js';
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

// ================= 44: solver =================
check('44 settings: mac dinh + throw khi sai', () => {
  const s = createIkSettings();
  assert.equal(s.maxIterations, 10);
  assert.equal(s.tolerance, 0.001);
  assert.equal(s.stretchLimit, 1.15);
  assert.equal(createIkSettings({ stretchLimit: 2 }).stretchLimit, 2);
  assert.throws(() => createIkSettings({ maxIterations: 0 }), /maxIterations/);
  assert.throws(() => createIkSettings({ stretchLimit: 0.5 }), /stretchLimit/);
  assert.throws(() => createIkSettings({ method: 'x' }), /method/);
  assert.throws(() => createIkSettings({ tolerance: 0 }), /tolerance/);
});
check('44 solveIkChain analytic: target trong tam, error < 1mm', () => {
  const r = solveIkChain([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-0.4, 1.3, 0.2], [0.3, 0.3]);
  assert.equal(r.method, 'analytic');
  assert.equal(r.reachable, true);
  near(r.error, 0, 0.001, 'error');
  assert.ok(r.elbowAngleDeg > 0 && r.elbowAngleDeg < 180, `elbow=${r.elbowAngleDeg}`);
});
check('44 solveIkChain analytic: target ngoai tam -> reachable=false, clamped', () => {
  const r = solveIkChain([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-1.5, 1.5, 0], [0.3, 0.3]);
  assert.equal(r.reachable, false);
  assert.equal(r.clamped, true);
  near(dist3(r.points[0], r.points[2]), 0.6, 0.001, 'duoi thang het tam');
});
check('44 solveIkChain fabrik: chain 4 diem toi dich', () => {
  const r = solveIkChain([[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]], [0.3, 0.3, 0.1], [0.2, 0.2, 0.2]);
  assert.equal(r.method, 'fabrik');
  assert.equal(r.reachable, true);
  near(r.error, 0, 0.001, 'error');
  const lens = [0, 1, 2].map((i) => dist3(r.points[i], r.points[i + 1]));
  lens.forEach((l) => near(l, 0.2, 0.001, 'do dai doan'));
});
check('44 solveIkChain stretch: vuot tam 10% -> stretch 1.1, toi dich', () => {
  const r = solveIkChain(
    [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-0.66, 1.5, 0], [0.3, 0.3],
    createIkSettings({ stretchEnabled: true, stretchLimit: 1.15 }),
  );
  assert.equal(r.stretched, true);
  near(r.stretchFactor, 1.1, 0.001, 'stretchFactor');
  assert.equal(r.reachable, true);
  near(r.error, 0, 0.001, 'error');
});
check('44 solveIkChain stretch: vuot ca limit -> factor cap 1.15, khong toi dich', () => {
  const r = solveIkChain(
    [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-0.8, 1.5, 0], [0.3, 0.3],
    createIkSettings({ stretchEnabled: true, stretchLimit: 1.15 }),
  );
  near(r.stretchFactor, 1.15, 0.001, 'stretchFactor cap');
  assert.equal(r.reachable, false);
  near(r.error, 0.8 - 0.69, 0.002, 'error = 0.11m');
});
check('44 solveFullChainIk + solvePartialChainIk giu diem ngoai doan', () => {
  const pts = [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0], [0, 0.8, 0]];
  const full = solveFullChainIk(pts, [0.3, 0.3, 0.1], [0.2, 0.2, 0.2, 0.2]);
  near(full.error, 0, 0.001, 'full error');
  const part = solvePartialChainIk(pts, [0.3, 0.3, 0.1], [0.2, 0.2, 0.2, 0.2], 2, 4);
  vecNear(part.points[0], [0, 0, 0], 1e-9, 'diem 0 giu nguyen');
  vecNear(part.points[1], [0, 0.2, 0], 1e-9, 'diem 1 giu nguyen');
  near(dist3(part.points[4], [0.3, 0.3, 0.1]), 0, 0.001, 'end doan toi dich');
  assert.throws(() => solvePartialChainIk(pts, [0, 0, 0], [0.2, 0.2, 0.2, 0.2], 3, 2), /startIndex/);
});
check('44 weighted IK: weight 1 toi dich; khoa khop giua -> giu yen + error lon hon', () => {
  const pts = [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]];
  const target = [0.35, 0.45, 0];
  const full = solveWeightedIk(pts, target, [0.2, 0.2, 0.2]);
  near(full.error, 0, 0.001, 'full error');
  const locked = solveWeightedIk(pts, target, [0.2, 0.2, 0.2], [1, 0, 1, 1], { iterations: 20 });
  vecNear(locked.points[1], [0, 0.2, 0], 1e-9, 'khop giua dung yen');
  assert.ok(locked.error > 0.01, `locked error=${locked.error} (ky vong > 0.01)`);
  assert.ok(locked.error > full.error, 'khoa khop lam error lon hon');
  assert.throws(() => solveWeightedIk(pts, target, [0.2, 0.2, 0.2], [1, 2, 1, 1]), /weights/);
});
check('44 multi-target: 2 tay, priority lon giai truoc, deu toi dich', () => {
  const r = solveMultiTarget([
    { name: 'arm_L', points: [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], lengths: [0.3, 0.3], target: [-0.4, 1.3, 0.2], priority: 2 },
    { name: 'arm_R', points: [[0, 1.5, 0], [0.3, 1.5, 0], [0.6, 1.5, 0]], lengths: [0.3, 0.3], target: [0.4, 1.3, 0.2], priority: 1 },
  ]);
  assert.equal(r.allConverged, true);
  assert.deepEqual(r.solvedOrder, ['arm_L', 'arm_R']);
  near(r.maxError, 0, 0.001, 'maxError');
});
check('44 multi-target: weight 0 giu pose nghi, weight 1 toi dich', () => {
  const rest = [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]];
  const r = solveMultiTarget([
    { name: 'hold', points: rest, lengths: [0.3, 0.3], target: [-0.4, 1.3, 0.2], weight: 0 },
    { name: 'go', points: rest, lengths: [0.3, 0.3], target: [-0.4, 1.3, 0.2], weight: 1 },
  ]);
  vecNear(r.results[0].points[2], [-0.6, 1.5, 0], 1e-9, 'weight 0 giu end nghi');
  near(r.results[1].error, 0, 0.001, 'weight 1 toi dich');
});
check('44 hierarchical: chain con noi vao end cua cha', () => {
  const r = solveHierarchicalIk([
    { chains: [{ name: 'upper', points: [[0, 0, 0], [0.3, 0, 0], [0.6, 0, 0]], lengths: [0.3, 0.3], target: [0.4, 0.3, 0] }] },
    { chains: [{ name: 'fore', points: [[0.6, 0, 0], [0.8, 0, 0], [1.0, 0, 0]], lengths: [0.2, 0.2], target: [0.7, 0.4, 0.05], rootFrom: { level: 0, chain: 0 } }] },
  ]);
  assert.equal(r.allConverged, true);
  const parentEnd = r.levels[0].results[0].points[2];
  const childRoot = r.levels[1].results[0].points[0];
  near(dist3(parentEnd, childRoot), 0, 0.001, 'root con == end cha');
  near(r.levels[1].results[0].error, 0, 0.001, 'con toi dich');
  assert.throws(() => solveHierarchicalIk([{ chains: [{ points: [[0, 0, 0], [1, 0, 0]], lengths: [1], target: [0, 0, 0], rootFrom: { level: 0, chain: 0 } }] }]), /rootFrom/);
});
check('44 position+rotation IK: ca vi tri va huong doan cuoi deu dung', () => {
  const r = solvePositionRotationIk(
    [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]], [0.3, 0.3, 0.1], [1, 0, 0], [0.2, 0.2, 0.2],
  );
  assert.equal(r.converged, true);
  near(r.positionError, 0, 0.001, 'positionError');
  near(r.rotationErrorDeg, 0, 0.5, 'rotationErrorDeg');
  const r2 = solvePositionRotationIk(
    [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]], [2, 0, 0], [1, 0, 0], [0.2, 0.2, 0.2],
  );
  assert.equal(r2.reachable, false);
  assert.equal(r2.converged, false);
});
check('44 space switching: parent->world dung so + round-trip', () => {
  const parent = createIkSpaceFrame([1, 0, 0], [0, 90, 0]);
  const w = ikSpaceConvert([0, 0, 1], 'parent', 'world', { parent });
  vecNear(w, [2, 0, 0], 1e-9, 'parent [0,0,1] -> world [2,0,0]');
  const back = ikSpaceConvert(w, 'world', 'parent', { parent });
  vecNear(back, [0, 0, 1], 1e-9, 'round-trip');
  const same = ikSpaceConvert([1, 2, 3], 'world', 'world', {});
  vecNear(same, [1, 2, 3], 1e-9, 'cung space');
  assert.throws(() => ikSpaceConvert([0, 0, 0], 'bone', 'world', {}), /space/);
});
check('44 transformIkTargetToWorld: target parent space + offset', () => {
  const t = createIkTargetAdvanced('ik_arm_L', 'hand_L', [0, 0, 1], { space: 'parent', offset: [0, 0.1, 0] });
  const w = transformIkTargetToWorld(t, { parent: createIkSpaceFrame([1, 0, 0], [0, 90, 0]) });
  vecNear(w, [2, 0.1, 0], 1e-9, 'world = [2,0.1,0] (offset y giu nguyen, z xoay ve x)');
});
check('44 target nang cao: CRUD + lock/mirror/snap/reset/blend/switch', () => {
  const t = createIkTargetAdvanced('ik_arm_L', 'hand_L', [0.3, 1.2, 0.2], { rotationDeg: [350, 0, 0], offset: [0, 0.1, 0], weight: 0.8, priority: 2 });
  vecNear(ikTargetEffectivePosition(t), [0.3, 1.3, 0.2], 1e-9, 'effective = pos + offset');
  const t2 = createIkTargetAdvanced('ik_arm_R', 'hand_R', [3.3, 5.3, 0.2]);
  near(measureTargetDistance(t, t2), 5, 1e-9, 'khoang cach 3-4-5');
  const rot = rotateIkTarget(t, [20, 0, 0]);
  near(rot.rotationDeg[0], 10, 1e-9, '350+20 wrap ve 10');
  assert.deepEqual(scaleIkTarget(t, [2, 2, 2]).scale, [2, 2, 2]);
  assert.equal(hideIkTarget(t).visible, false);
  assert.equal(showIkTarget(hideIkTarget(t)).visible, true);
  assert.equal(duplicateIkTarget(t, 'ik_arm_L_copy').name, 'ik_arm_L_copy');
  const mir = mirrorIkTarget(t, 'YZ');
  near(mir.position[0], -0.3, 1e-9, 'mirror x');
  vecNear(snapIkTarget(t, [0.5, 0.5, 0.5]).position, [0.5, 0.5, 0.5], 1e-9, 'snap');
  vecNear(resetIkTarget(snapIkTarget(t, [9, 9, 9])).position, [0.3, 1.2, 0.2], 1e-9, 'reset ve initial');
  const locked = lockIkTarget(t);
  assert.throws(() => rotateIkTarget(locked, [1, 0, 0]), /locked/);
  assert.throws(() => snapIkTarget(locked, [0, 0, 0]), /locked/);
  const map = { a: t, b: t2 };
  assert.equal(Object.keys(deleteIkTarget(map, 'a')).length, 1);
  assert.throws(() => deleteIkTarget(map, 'zzz'), /khong co target/);
  const sw = switchIkTarget(map, 'b');
  assert.equal(sw.active.name, 'ik_arm_R');
  assert.equal(sw.targets.a.enabled, false);
  assert.equal(sw.targets.b.enabled, true);
  const bl = blendIkTargets(t, t2, 0.5);
  vecNear(bl.position, [1.8, 3.25, 0.2], 1e-9, 'blend midpoint');
  near(bl.weight, 0.9, 1e-9, 'blend weight');
});
check('44 target keyframe + path + record', () => {
  let keys = keyframeIkTarget([], 0, { position: [0, 0, 0], weight: 0 });
  keys = keyframeIkTarget(keys, 1, { position: [1, 0, 0], weight: 1 });
  keys = keyframeIkTarget(keys, 0.5, { position: [0.5, 0.5, 0], weight: 0.5 });
  assert.deepEqual(keys.map((k) => k.time), [0, 0.5, 1]);
  const mid = sampleIkTargetKeys(keys, 0.25);
  vecNear(mid.position, [0.25, 0.25, 0], 1e-9, 'sample giua key 0-0.5');
  near(mid.weight, 0.25, 1e-9, 'sample weight');
  let wk = keyframeIkWeight([], 0, 0);
  wk = keyframeIkWeight(wk, 1, 1);
  near(sampleIkWeightKeys(wk, 0.5), 0.5, 1e-9, 'weight key midpoint');
  const path = createTargetPath([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]);
  vecNear(sampleTargetPath(path, 0), [0, 0, 0], 1e-9, 'path t=0');
  vecNear(sampleTargetPath(path, 1), [0, 1, 0], 1e-9, 'path t=1');
  const rec = recordTargetMotion([{ time: 0, position: [0, 0, 0] }, { time: 1, position: [1, 0, 0] }]);
  assert.equal(rec.duration, 1);
  assert.throws(() => recordTargetMotion([{ time: 1, position: [0, 0, 0] }, { time: 1, position: [0, 0, 0] }]), /tang dan/);
});
check('44 IK debugger: snapshot moi vong, error giam dan, converged', () => {
  const dbg = solveIkDebug([[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]], [0.3, 0.3, 0.1], [0.2, 0.2, 0.2]);
  assert.ok(dbg.snapshots.length >= 2, `snapshots=${dbg.snapshots.length}`);
  assert.equal(dbg.errorDecreasing, true);
  assert.equal(dbg.converged, true);
  assert.equal(dbg.final.converged, true);
  near(dbg.final.error, 0, 0.001, 'final error');
  const bad = solveIkDebug([[0, 0, 0], [0, 0.2, 0]], [5, 0, 0], [0.2]);
  assert.equal(bad.reachable, false);
  assert.equal(bad.converged, false);
});

// ================= 45: pole =================
check('45 autoPolePlacement: pole cach mid dung distance, vuong goc truc', () => {
  const root = [0, 1.5, 0], mid = [-0.3, 1.2, 0.1], end = [-0.5, 0.9, 0];
  const r = autoPolePlacement(root, mid, end);
  near(dist3(r.polePos, mid), r.distance, 1e-9, 'pole cach mid = distance');
  near(r.distance, 0.5 * Math.max(dist3(root, mid), dist3(mid, end)), 1e-9, 'distance mac dinh');
  const axis = [-0.5, -0.6, 0].map((v) => v / Math.hypot(0.5, 0.6));
  const dotAxis = r.bendDir[0] * axis[0] + r.bendDir[1] * axis[1] + r.bendDir[2] * axis[2];
  near(dotAxis, 0, 1e-9, 'bendDir vuong goc truc');
  const ang = poleAngle(root, mid, end, r.polePos);
  near(ang.angleDeg, 0, 1, 'pole nam dung phia gap');
  assert.equal(poleDistance(root, r.polePos).distanceM, dist3(root, r.polePos));
  vecNear(poleOffset(r.polePos, [0, 0.1, 0]), [r.polePos[0], r.polePos[1] + 0.1, r.polePos[2]], 1e-9, 'poleOffset');
  const al = poleAlignment(root, end, r.polePos);
  assert.ok(al.offAxisDeg > 0 && al.offAxisDeg < 90, `offAxis=${al.offAxisDeg}`);
});
check('45 flip: detect + correct tra ve dung phia', () => {
  const root = [0, 1.5, 0], target = [-0.5, 0.9, 0];
  const prev = [-0.36, 1.25, 0.3];
  const axis = [-0.5, -0.6, 0].map((v) => v / Math.hypot(0.5, 0.6));
  const rel = [prev[0] - root[0], prev[1] - root[1], prev[2] - root[2]];
  const d = rel[0] * axis[0] + rel[1] * axis[1] + rel[2] * axis[2];
  const axial = axis.map((v) => v * d);
  const perp = [rel[0] - axial[0], rel[1] - axial[1], rel[2] - axial[2]];
  const flippedPole = [root[0] + axial[0] - perp[0], root[1] + axial[1] - perp[1], root[2] + axial[2] - perp[2]];
  const det = detectPoleFlip(prev, flippedPole, root, target);
  assert.equal(det.flipped, true);
  assert.ok(det.dot < 0, `dot=${det.dot}`);
  const fixed = correctPoleFlip(flippedPole, root, target, prev);
  assert.equal(fixed.corrected, true);
  assert.equal(detectPoleFlip(prev, fixed.polePos, root, target).flipped, false);
  const ok = correctPoleFlip(prev, root, target, prev);
  assert.equal(ok.corrected, false);
});
check('45 pole target: lock/move/rotate/reset/mirror/delete + shoulder/wrist', () => {
  const p = createPoleTargetAdvanced('pole_arm_L', 'arm_L', [0, 1.5, -0.3]);
  vecNear(movePole(p, [0, 1.4, -0.4]).position, [0, 1.4, -0.4], 1e-9, 'movePole');
  assert.throws(() => movePole(lockPolePosition(p), [0, 0, 0]), /khoa vi tri/);
  assert.throws(() => rotatePole(lockPoleRotation(p), [10, 0, 0]), /khoa xoay/);
  near(rotatePole(p, [10, 0, 0]).rotationDeg[0], 10, 1e-9, 'rotatePole');
  vecNear(resetPole(movePole(p, [9, 9, 9])).position, [0, 1.5, -0.3], 1e-9, 'resetPole');
  near(mirrorPole(p, 'YZ').position[0], 0, 1e-9, 'mirrorPole x=0 giu 0');
  const p2 = createPoleTargetAdvanced('pole_arm_R', 'arm_R', [0.3, 1.5, -0.3]);
  near(mirrorPole(p2, 'YZ').position[0], -0.3, 1e-9, 'mirrorPole doi dau x');
  const map = { a: p, b: p2 };
  assert.equal(Object.keys(deletePole(map, 'a')).length, 1);
  assert.throws(() => deletePole(map, 'zzz'), /khong co pole/);
  const sh = shoulderPole([0, 1.3, 0], [-0.23, 1.42, 0], [-0.53, 1.42, 0]);
  assert.ok(dist3(sh.polePos, [-0.23, 1.42, 0]) > 0, 'shoulder pole co offset');
  const wr = wristPole([-0.53, 1.42, 0], [-0.7, 1.2, 0], [-0.85, 1.0, 0]);
  assert.ok(dist3(wr.polePos, [-0.7, 1.2, 0]) > 0, 'wrist pole co offset');
});
check('45 pole keyframe: chen + sample giua', () => {
  let keys = keyframePole([], 0, [0, 0, 0]);
  keys = keyframePole(keys, 1, [1, 0, 0]);
  vecNear(samplePoleKeys(keys, 0.5), [0.5, 0, 0], 1e-9, 'sample midpoint');
  vecNear(samplePoleKeys(keys, 0), [0, 0, 0], 1e-9, 'sample t=0');
  vecNear(samplePoleKeys(keys, 2), [1, 0, 0], 1e-9, 'sample vuot cuoi = key cuoi');
  assert.throws(() => samplePoleKeys([], 0), /rong/);
});

// ================= 46: constraints =================
check('46 joint limits: mac dinh + tu profile human', () => {
  assert.deepEqual(jointLimitsFor('elbow'), { minBendDeg: 0, maxBendDeg: 145 });
  assert.deepEqual(jointLimitsFor('knee'), { minBendDeg: 0, maxBendDeg: 135 });
  assert.deepEqual(jointLimitsFor('elbow', HUMAN), { minBendDeg: 0, maxBendDeg: 145 });
  assert.deepEqual(jointLimitsFor('wrist', HUMAN), { minDeg: -70, maxDeg: 70 });
  assert.deepEqual(jointLimitsFor('ankle', HUMAN), { minDeg: -45, maxDeg: 45 });
  assert.throws(() => jointLimitsFor('finger'), /khong biet khop/);
  near(elbowBendDeg(35), 145, 1e-9, 'bend = 180 - interior');
});
check('46 clamp goc: elbow/knee/wrist/ankle', () => {
  const e1 = clampElbowAngle(20);
  near(e1.angleDeg, 35, 1e-9, 'elbow interior 20 -> 35');
  near(e1.bendDeg, 145, 1e-9, 'elbow bend cap 145');
  assert.equal(e1.clamped, true);
  assert.equal(clampElbowAngle(100).clamped, false);
  near(clampKneeAngle(20).angleDeg, 45, 1e-9, 'knee interior 20 -> 45');
  near(clampWristAngle(80).angleDeg, 70, 1e-9, 'wrist 80 -> 70');
  near(clampWristAngle(-80).angleDeg, -70, 1e-9, 'wrist -80 -> -70');
  near(clampAnkleAngle(-50).angleDeg, -45, 1e-9, 'ankle -50 -> -45');
  assert.equal(clampAnkleAngle(10).clamped, false);
  near(clampJointBend('elbow', 160).bendDeg, 145, 1e-9, 'clampJointBend 160 -> 145');
});
check('46 jointAngleAt: goc vuong 90 do', () => {
  near(jointAngleAt([[0, 0, 0], [1, 0, 0], [1, 1, 0]], 1), 90, 1e-9, 'goc vuong');
});
check('46 applyJointLimitsToChain: bend 160 do -> cap 145, giu do dai', () => {
  const pts = [[0, 0, 0], [0.3, 0, 0], [0.018, 0.103, 0]];
  const before = 180 - jointAngleAt(pts, 1);
  near(before, 160, 0.5, 'bend truoc khi cap');
  const r = applyJointLimitsToChain(pts, { joint: 'elbow' });
  assert.equal(r.clamped, true);
  assert.ok(r.bendDeg <= 145.5, `bend sau cap=${r.bendDeg}`);
  near(dist3(r.points[0], r.points[1]), 0.3, 0.001, 'doan A giu 0.3m');
  near(dist3(r.points[1], r.points[2]), 0.3, 0.001, 'doan B giu 0.3m');
  const ok = applyJointLimitsToChain([[0, 0, 0], [0.3, 0, 0], [0.5, 0.2, 0]], { joint: 'elbow' });
  assert.equal(ok.clamped, false);
  assert.throws(() => applyJointLimitsToChain([[0, 0, 0], [1, 0, 0]], {}), /3 diem/);
});
check('46 chain settings + stretch co gioi han', () => {
  assert.throws(() => createChainSettings({ stretchLimit: 0.9 }), /stretchLimit/);
  assert.throws(() => createChainSettings({ rotationToleranceDeg: 0 }), /rotationToleranceDeg/);
  const s = createChainSettings({ stretchEnabled: true, stretchLimit: 1.15 });
  const r = applyStretch([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-0.66, 1.5, 0], [0.3, 0.3], s);
  near(r.stretchFactor, 1.1, 0.001, 'stretch 1.1');
  assert.equal(r.reachable, true);
  near(r.error, 0, 0.001, 'error');
  const r2 = applyStretch([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-0.8, 1.5, 0], [0.3, 0.3], s);
  near(r2.stretchFactor, 1.15, 0.001, 'khong vuot limit 1.15');
  assert.equal(r2.reachable, false);
  const r3 = applyStretch([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [-0.4, 1.3, 0.2], [0.3, 0.3], s);
  assert.equal(r3.stretched, false);
});
check('46 preserveBoneLengths: sua drift 0.05m ve 0', () => {
  const pts = [[0, 0, 0], [0, 0.25, 0], [0, 0.45, 0]];
  const r = preserveBoneLengths(pts, [0.2, 0.2]);
  near(r.maxDriftM, 0.05, 0.001, 'drift truoc khi sua');
  r.points.forEach((p, i) => {
    if (i < 2) near(dist3(r.points[i], r.points[i + 1]), 0.2, 1e-9, `doan ${i} dung 0.2m`);
  });
});
check('46 preventJointFlip: doi phia gap -> phan xa ve phia cu', () => {
  const prev = [[0, 0, 0], [0.3, 0, 0.1], [0.6, 0, 0]];
  const flipped = [[0, 0, 0], [0.3, 0, -0.1], [0.6, 0, 0]];
  const r = preventJointFlip(prev, flipped);
  assert.equal(r.flipped, true);
  assert.equal(r.corrected, true);
  assert.ok(r.points[1][2] > 0, `mid z sau sua=${r.points[1][2]} (ky vong > 0)`);
  const same = preventJointFlip(prev, [[0, 0, 0], [0.3, 0, 0.12], [0.6, 0, 0]]);
  assert.equal(same.flipped, false);
  const keep = preserveJointOrientation(prev, flipped);
  assert.equal(keep.orientationPreserved, true);
  assert.equal(keep.flipCorrected, true);
});
check('46 preventOverextension + preventBoneCollapse', () => {
  const pts = [[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0]];
  const r = preventOverextension(pts, [2, 0, 0], [0.3, 0.3]);
  assert.equal(r.clamped, true);
  assert.equal(r.overextended, true);
  near(dist3(r.points[0], r.points[2]), 0.6, 0.001, 'end keo ve dung tam 0.6m');
  const ok = preventOverextension(pts, [0.2, 0.2, 0], [0.3, 0.3]);
  assert.equal(ok.clamped, false);
  const c = preventBoneCollapse([[0, 0, 0], [0, 0, 0], [0, 0.3, 0]], [0.3, 0.3]);
  assert.equal(c.collapsed, true);
  near(dist3(c.points[0], c.points[1]), 0.3, 0.001, 'doan sup duoc phuc hoi 0.3m');
});
check('46 maintainEndEffector + maintainContact', () => {
  const r = maintainEndEffector([[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0]], [0.3, 0.3, 0.1], [0.3, 0.3]);
  assert.equal(r.maintained, true);
  near(r.error, 0, 0.001, 'error');
  const c1 = maintainContact([0.1, -0.05, 0.2], 0);
  assert.equal(c1.contact, true);
  near(c1.point[1], 0, 1e-9, 'nang len mat dat');
  near(c1.penetrationM, 0.05, 1e-9, 'xuyen 0.05m');
  assert.equal(maintainContact([0.1, 0.1, 0.2], 0).contact, false);
});
check('46 chain lock + influence + validate', () => {
  const lock = createChainLock([1]);
  assert.deepEqual(weightsForChainLock(3, lock), [1, 0, 1]);
  assert.deepEqual(weightsForChainLock(3, createChainLock([])), [1, 1, 1]);
  const rest = [[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0]];
  const solved = [[0, 0, 0], [0.1, 0.3, 0], [0.3, 0.3, 0.1]];
  vecNear(chainInfluence(0, solved, rest)[2], [0, 0.6, 0], 1e-9, 'influence 0 = nghi');
  vecNear(chainInfluence(1, solved, rest)[2], [0.3, 0.3, 0.1], 1e-9, 'influence 1 = giai');
  const good = validateIkChain(rest, [0.3, 0.3], { joint: 'elbow' });
  assert.equal(good.ok, true);
  assert.equal(good.withinLimits, true);
  const badLen = validateIkChain([[0, 0, 0], [0, 0.25, 0], [0, 0.45, 0]], [0.3, 0.3]);
  assert.equal(badLen.ok, false);
  assert.ok(badLen.maxLengthDriftM > 0.04, `drift=${badLen.maxLengthDriftM}`);
  const badBend = validateIkChain([[0, 0, 0], [0.3, 0, 0], [0.018, 0.103, 0]], [0.3, 0.3], { joint: 'elbow' });
  assert.equal(badBend.ok, false);
  assert.equal(badBend.withinLimits, false);
});

// ================= 47: special =================
check('47 spine IK: toi dich, goc gap moi khop <= cap', () => {
  const pts = [[0, 0, 0], [0, 0.15, 0], [0, 0.3, 0], [0, 0.45, 0], [0, 0.6, 0]];
  const r = solveSpineIk(pts, [0.3, 0.45, 0], [0.15, 0.15, 0.15, 0.15], { maxBendDegPerJoint: 15 });
  assert.equal(r.reachable, true);
  assert.ok(r.maxBendDeg <= 16, `maxBend=${r.maxBendDeg} (cap 15, cho sai so 1)`);
  assert.ok(r.error < 0.05, `error=${r.error} (ky vong < 0.05m)`);
  console.log(`  spine: error=${r.error.toFixed(4)}m maxBend=${r.maxBendDeg.toFixed(1)}° capped=${r.cappedJoints}`);
});
check('47 flexible spine: lam muot giam do cong cuc dai', () => {
  const pts = [[0, 0, 0], [0, 0.15, 0], [0, 0.3, 0], [0, 0.45, 0], [0, 0.6, 0]];
  const r = solveFlexibleSpineIk(pts, [0.3, 0.45, 0], [0.15, 0.15, 0.15, 0.15], { smoothPasses: 2, maxBendDegPerJoint: 20 });
  console.log(`  flex spine: bend ${r.maxBendBefore.toFixed(1)}° -> ${r.maxBendAfter.toFixed(1)}° error=${r.error.toFixed(4)}m`);
  assert.ok(r.maxBendAfter <= r.maxBendBefore + 1, 'lam muot khong lam cong hon');
  assert.ok(r.error < 0.05, `error=${r.error}`);
});
check('47 spline IK: khop nam tren duong cong, drift chord nho', () => {
  const r = solveSplineIk(
    [[0, 0, 0], [0.2, 0, 0], [0.4, 0, 0], [0.6, 0, 0]],
    [[0, 0, 0], [0.2, 0.1, 0], [0.4, 0, 0], [0.6, 0.1, 0]],
    [0.2, 0.2, 0.2],
  );
  assert.ok(r.maxCurveErrorM < 0.005, `curveError=${r.maxCurveErrorM}`);
  assert.ok(r.maxLengthDriftM < 0.02, `drift=${r.maxLengthDriftM}`);
  assert.throws(() => solveSplineIk([[0, 0, 0], [1, 0, 0]], [[0, 0, 0], [0.1, 0, 0]], [1]), /vuot do dai duong cong/);
});
check('47 tail + tentacle: song giu duoc sau khi giai lai, end toi dich', () => {
  const pts = [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.6, 0]];
  const tail = solveTailIk(pts, [0.3, 0.4, 0.1], [0.2, 0.2, 0.2], { waveAmp: 0.05 });
  assert.ok(tail.error < 0.005, `tail error=${tail.error}`);
  const lineOff = (p) => {
    const a = tail.points[0], b = tail.points[3];
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2)));
    return dist3(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
  };
  assert.ok(lineOff(tail.points[1]) > 0.003 || lineOff(tail.points[2]) > 0.003,
    `tail song giu duoc: off1=${lineOff(tail.points[1]).toFixed(4)} off2=${lineOff(tail.points[2]).toFixed(4)}`);
  const tent = solveTentacleIk(pts, [0.3, 0.4, 0.1], [0.2, 0.2, 0.2], { waveAmp: 0.05, twist: 0.4 });
  assert.ok(tent.error < 0.005, `tentacle error=${tent.error}`);
  assert.equal(tent.twist, 0.4);
});
check('47 rope: ru xuong, do dai doan dung, co do vong', () => {
  const r = solveRopeIk([0, 1, 0], [0.2, 0.2, 0.2], { windAmp: 0.05 });
  assert.ok(r.endPos[1] < 1, `end y=${r.endPos[1]}`);
  assert.ok(r.sagM >= 0, `sag=${r.sagM}`);
  r.points.forEach((p, i) => {
    if (i < 3) near(dist3(r.points[i], r.points[i + 1]), 0.2, 1e-9, `doan ${i}`);
  });
});
check('47 ground contact: end duoi dat -> keo len dung mat dat', () => {
  const r = solveGroundContactIk(
    [[0, 0.5, 0], [0, 0.2, 0], [0, -0.1, 0]], [0.2, -0.05, 0], [0.3, 0.3], 0,
  );
  assert.equal(r.contact, true);
  near(r.points[2][1], 0, 0.001, 'end y = 0');
  near(r.error, 0, 0.001, 'error toi dich da kep');
  const ok = solveGroundContactIk(
    [[0, 0.5, 0], [0, 0.2, 0], [0, -0.1, 0]], [0.2, 0.2, 0], [0.3, 0.3], 0,
  );
  assert.equal(ok.contact, false);
});
check('47 foot plant: truot truoc 0.01m/khung -> sau plant = 0', () => {
  const frames = Array.from({ length: 6 }, (_, i) => ({ time: i * 0.1, pos: [i * 0.01, 0, 0] }));
  const r = plantFoot(frames, [[0.2, 0.4]]);
  near(r.slideBeforeM, 0.01, 1e-9, 'slide truoc plant');
  near(r.slideAfterM, 0, 1e-9, 'slide sau plant = 0');
  assert.deepEqual(r.plantedRanges, [[0.2, 0.4]]);
  const fp = solveFootPlantIk(
    Array.from({ length: 6 }, (_, i) => ({ time: i * 0.1, pos: [i * 0.01, -0.05, 0] })), 0, [[0.2, 0.4]],
  );
  assert.ok(fp.frames.every((f) => f.pos[1] >= 0), 'y kep ve mat dat');
  near(fp.slideAfterM, 0, 1e-9, 'foot plant slide = 0');
});
check('47 hand plant: tay giu dung tai diem be mat trong khoang plant', () => {
  const frames = Array.from({ length: 6 }, (_, i) => ({ time: i * 0.1, pos: [i * 0.01, 1.0, 0] }));
  const r = solveHandPlantIk(frames, [0.5, 1.0, 0], [[0.2, 0.4]]);
  near(r.slideAfterM, 0, 1e-9, 'hand slide sau plant = 0');
  vecNear(r.frames[3].pos, [0.5, 1.0, 0], 1e-9, 'tay o diem be mat');
  vecNear(r.frames[0].pos, [0, 1.0, 0], 1e-9, 'ngoai khoang plant giu nguyen');
});
check('47 wall contact: end vuot tuong -> keo ve mat tuong', () => {
  const r = solveWallContactIk([[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0]], [0.5, 0.2, 0], [0.3, 0.3], 0.2);
  assert.equal(r.contact, true);
  near(r.points[2][0], 0.2, 0.001, 'end x = mat tuong');
  const ok = solveWallContactIk([[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0]], [0.1, 0.2, 0], [0.3, 0.3], 0.2);
  assert.equal(ok.contact, false);
});
check('47 two-hand weapon: 2 tay toi 2 grip, khoang cach grip dung 0.4m', () => {
  const r = solveTwoHandWeaponIk(
    { points: [[-0.3, 1.4, 0], [-0.5, 1.15, 0], [-0.7, 0.9, 0]], lengths: [0.32, 0.32] },
    { points: [[0.3, 1.4, 0], [0.5, 1.15, 0], [0.7, 0.9, 0]], lengths: [0.32, 0.32] },
    { center: [0, 1.0, 0.4], axisDir: [1, 0, 0], gripDistance: 0.4 },
  );
  near(r.gripDistanceM, 0.4, 0.002, 'khoang cach 2 tay = 0.4m');
  assert.ok(r.gripErrorM < 0.002, `gripError=${r.gripErrorM}`);
  assert.equal(r.left.converged, true);
  assert.equal(r.right.converged, true);
});
check('47 object grab: toi handle, gripAligned theo huong tiep can', () => {
  const chain = { points: [[0, 0, 0], [0, 0.3, 0], [0, 0.6, 0]], lengths: [0.3, 0.3] };
  const first = solveObjectGrabIk(chain, [0.3, 0.3, 0.1], [0, -1, 0]);
  near(first.error, 0, 0.001, 'error toi handle');
  assert.equal(typeof first.gripAligned, 'boolean');
  const lastDir = [
    first.points[2][0] - first.points[1][0],
    first.points[2][1] - first.points[1][1],
    first.points[2][2] - first.points[1][2],
  ];
  const aligned = solveObjectGrabIk(chain, [0.3, 0.3, 0.1], lastDir);
  assert.equal(aligned.gripAligned, true);
  near(aligned.alignDeg, 0, 1, 'align ~0 khi huong dung');
});
check('47 look-at: yaw 45 do, pitch 45 do, kep goc toi da 30 do', () => {
  const a = solveLookAtIk([0, 1.6, 0], [1, 1.6, 1], [0, 0, 1]);
  near(a.yawDeg, 45, 0.5, 'yaw 45');
  near(a.pitchDeg, 0, 0.5, 'pitch 0');
  assert.equal(a.clamped, false);
  const b = solveLookAtIk([0, 1.6, 0], [1, 1.6, 1], [0, 0, 1], { maxAngleDeg: 30 });
  assert.equal(b.clamped, true);
  near(b.yawDeg, 30, 0.5, 'yaw kep 30');
  const c = solveLookAtIk([0, 1.6, 0], [0, 2.6, 1], [0, 0, 1]);
  near(c.pitchDeg, 45, 0.5, 'pitch 45');
  near(c.yawDeg, 0, 0.5, 'yaw 0');
  assert.throws(() => solveLookAtIk([0, 0, 0], [0, 0, 0], [0, 0, 1]), /trung headPos/);
});
check('47 balance: COM trong da giac -> khong dich; ngoai -> dich ve bien', () => {
  const poly = [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]];
  const inside = solveBalanceIk([0, 1, 0], [0, 0, 0], poly);
  assert.equal(inside.inside, true);
  assert.equal(inside.shiftM, 0);
  const outside = solveBalanceIk([0, 1, 0], [0.5, 0, 0.3], poly);
  assert.equal(outside.inside, false);
  near(outside.shiftM, Math.hypot(0.3, 0.1), 0.001, 'shift = 0.316m');
  vecNear(outside.comProjected, [0.2, 0.2], 0.001, 'COM ve goc da giac');
  vecNear(outside.hipsPos, [-0.3, 1, -0.1], 0.001, 'hips dich theo');
});
check('47 neck/head + finger + toe: chain nho toi dich, goc trong cap', () => {
  // Dich doi hoi gap 63.5° nen cap 70° moi toi dich; cap 30° thi cap van
  // duoc giu (maxBend <= 31) nhung end lech that — ca hai deu duoc kiem.
  const neck = solveNeckHeadIk([[0, 0, 0], [0, 0.11, 0], [0, 0.22, 0]], [0.1, 0.15, 0.05], [0.11, 0.11], { maxBendDegPerJoint: 70 });
  assert.ok(neck.maxBendDeg <= 71, `neck maxBend=${neck.maxBendDeg}`);
  assert.ok(neck.error < 0.01, `neck error=${neck.error}`);
  const neckCapped = solveNeckHeadIk([[0, 0, 0], [0, 0.11, 0], [0, 0.22, 0]], [0.1, 0.15, 0.05], [0.11, 0.11], { maxBendDegPerJoint: 30 });
  assert.ok(neckCapped.maxBendDeg <= 31, `neck cap 30 giu duoc: maxBend=${neckCapped.maxBendDeg}`);
  assert.ok(neckCapped.error > 0.01, `cap 30 lam lech dich that: error=${neckCapped.error}`);
  const finger = solveFingerIk(
    [[0, 0, 0], [0, 0.03, 0], [0, 0.06, 0], [0, 0.09, 0]], [0.04, 0.05, 0], [0.03, 0.03, 0.03],
    { maxCurlDegPerJoint: 45 },
  );
  assert.ok(finger.maxCurlDeg <= 46, `finger maxCurl=${finger.maxCurlDeg}`);
  assert.ok(finger.error < 0.01, `finger error=${finger.error}`);
  const toe = solveToeIk([[0, 0, 0], [0, 0.1, 0]], [0.06, 0.08, 0], [0.1]); // dich cach root dung 0.1m = do dai doan (doan thang khong gap duoc)
  assert.equal(toe.reachable, true);
  near(toe.error, 0, 0.001, 'toe error');
});
check('47 whole-body + multi-arm + multi-leg: giai dong thoi', () => {
  const armL = { name: 'arm_L', points: [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], lengths: [0.3, 0.3], target: [-0.4, 1.3, 0.2], priority: 2 };
  const armR = { name: 'arm_R', points: [[0, 1.5, 0], [0.3, 1.5, 0], [0.6, 1.5, 0]], lengths: [0.3, 0.3], target: [0.4, 1.3, 0.2], priority: 1 };
  const legL = { name: 'leg_L', points: [[0, 0.9, 0], [0, 0.5, 0], [0, 0.1, 0]], lengths: [0.4, 0.4], target: [-0.15, 0.15, 0.1] };
  const legR = { name: 'leg_R', points: [[0, 0.9, 0], [0, 0.5, 0], [0, 0.1, 0]], lengths: [0.4, 0.4], target: [0.15, 0.15, 0.1] };
  const wb = solveWholeBodyIk([armL, armR, legL, legR]);
  assert.equal(wb.allConverged, true);
  near(wb.maxError, 0, 0.001, 'whole-body maxError');
  assert.equal(solveMultiArmIk([armL, armR]).allConverged, true);
  assert.equal(solveMultiLegIk([legL, legR]).allConverged, true);
});
check('47 mocap IK correction tra available:false that', () => {
  const r = mocapIkCorrection();
  assert.equal(r.available, false);
  assert.ok(typeof r.reason === 'string' && r.reason.length > 0);
});
check('47 IK animation library: add/get/list/remove', () => {
  const lib = createIkAnimationLibrary();
  addIkAnimation(lib, 'Reach', [{ time: 0, positions: { ik_arm_L: [0, 1.2, 0] } }, { time: 1, positions: { ik_arm_L: [0.5, 1.2, 0.4] } }]);
  assert.deepEqual(listIkAnimations(lib), ['Reach']);
  assert.equal(getIkAnimation(lib, 'Reach').targetKeys.length, 2);
  assert.equal(getIkAnimation(lib, 'Nope'), null);
  assert.throws(() => addIkAnimation(lib, 'Reach', [{ time: 0, positions: {} }]), /da ton tai/);
  assert.equal(removeIkAnimation(lib, 'Reach'), true);
  assert.deepEqual(listIkAnimations(lib), []);
  assert.throws(() => removeIkAnimation(lib, 'Reach'), /khong co clip/);
});
check('47 cleanup + smooth IK keys', () => {
  const straight = [
    { time: 0, position: [0, 0, 0] }, { time: 0.5, position: [0.5, 0, 0] }, { time: 1, position: [1, 0, 0] },
  ];
  const c1 = cleanupIkKeys(straight, 0.001);
  assert.equal(c1.removed, 1);
  assert.equal(c1.keys.length, 2);
  const bent = [
    { time: 0, position: [0, 0, 0] }, { time: 0.5, position: [0.5, 0.5, 0] }, { time: 1, position: [1, 0, 0] },
  ];
  assert.equal(cleanupIkKeys(bent, 0.001).removed, 0);
  const noisy = Array.from({ length: 11 }, (_, i) => ({ time: i * 0.1, position: [i * 0.1, (i % 2 ? 0.05 : -0.05), 0] }));
  const jit = (ks) => ks.reduce((s, k, i, a) => (i < 2 ? s : s + Math.abs(k.position[1] - 2 * a[i - 1].position[1] + a[i - 2].position[1])), 0);
  const sm = smoothIkTargetKeys(noisy, 2);
  assert.ok(jit(sm) < jit(noisy) * 0.5, `jitter ${jit(noisy).toFixed(3)} -> ${jit(sm).toFixed(3)}`);
  vecNear(sm[0].position, noisy[0].position, 1e-9, 'key dau giu nguyen');
});
check('47 bake IK -> clip + retarget + presets', () => {
  const clip = bakeIkToClip([
    { time: 0, positions: { ik_arm_L: [0, 1.2, 0], ik_arm_R: [0, 1.2, 0] } },
    { time: 0.5, positions: { ik_arm_L: [0.25, 1.2, 0.2], ik_arm_R: [-0.25, 1.2, 0.2] } },
    { time: 1, positions: { ik_arm_L: [0.5, 1.2, 0.4], ik_arm_R: [-0.5, 1.2, 0.4] } },
  ], 30);
  assert.equal(clip.fps, 30);
  assert.equal(clip.duration, 1);
  assert.equal(Object.keys(clip.tracks).length, 2);
  assert.equal(clip.tracks.ik_arm_L.positions.length, 3);
  vecNear(retargetIkTarget([0, 1, 0], 1.8, 0.9), [0, 0.5, 0], 1e-9, 'retarget 1.8m -> 0.9m');
  const presets = ikPosePresets();
  assert.ok(Array.isArray(presets.reachForward.arm_L) && presets.reachForward.arm_L.length === 3);
  assert.ok(presets.handsUp.arm_L[1] > 1.8, 'handsUp cao hon 1.8m');
  assert.ok(presets.tPose.arm_L[0] < -0.8, 'tPose tay dang ngang');
});

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (failures.length) console.log('FAILURES:', failures.join(', '));
process.exit(fail ? 1 : 0);
