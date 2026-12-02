// tests/test-91-error-fixes.mjs — RIGA 2.4 PHA 10.3 (module 91)
// Node-only, không browser, không three. Chạy: node tests/test-91-error-fixes.mjs
// Exit 1 khi có FAIL. Đo thật: chạy hết 12 kiểm tra 1 lần trên rig lỗi
// (8 fail) và rig tốt (12 pass), sửa tự động 3 loại có thuật toán thật
// rồi ĐO LẠI sau sửa (trước/sau), 9 loại còn lại chỉ trả hướng dẫn.
import assert from 'node:assert/strict';

import { bindMeshToArmature } from '../js/riga2/29-skinning-dqs.js';
import { buildBendPoseMatrices, compareSkinning } from '../js/riga2/83-skin-compare.js';
import { checkBoneInfluence, checkWeightLeakage, checkUnexpectedRotation } from '../js/riga2/90-error-checks.js';
import {
  runAllErrorChecks, fixAllFixable, fixWeightsInfluence, fixWeightLeakage,
  fixClipRotation, exportErrorReport,
} from '../js/riga2/91-error-fixes.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// --- fixture ống vai (khớp 0,3) — mesh gốc cho runAll (poses cùng mesh) ---
function makeTubeFixture(jointX, parentBone, childBone, parentHeadX, childTailX) {
  const stations = [];
  for (let i = 0; i < 9; i++) stations.push(parentHeadX + ((childTailX - parentHeadX) * i) / 8);
  const ring = 8; const positions = [];
  for (const s of stations) for (let k = 0; k < ring; k++) {
    const a = (k / ring) * Math.PI * 2;
    positions.push([s, 0.05 * Math.cos(a), 0.05 * Math.sin(a)]);
  }
  const indices = [];
  for (let r = 0; r < stations.length - 1; r++) for (let k = 0; k < ring; k++) {
    const k2 = (k + 1) % ring;
    const a = r * ring + k, b = r * ring + k2, c = (r + 1) * ring + k, d = (r + 1) * ring + k2;
    indices.push(a, c, b, b, c, d);
  }
  const weights = {};
  positions.forEach((p, vi) => {
    const d = p[0] - jointX;
    const wChild = Math.min(1, Math.max(0, (0.1 - d) / 0.2));
    const w = {};
    if (1 - wChild > 0) w[parentBone] = +(1 - wChild).toFixed(6);
    if (wChild > 0) w[childBone] = +wChild.toFixed(6);
    weights[String(vi)] = w;
  });
  const skeleton = { bones: [
    { name: parentBone, parent: null, pos: [parentHeadX, 0, 0] },
    { name: childBone, parent: parentBone, pos: [childTailX - parentHeadX, 0, 0] },
  ] };
  const binding = bindMeshToArmature({ positions }, skeleton, { weights });
  return { positions, indices, weights, skeleton, binding };
}
const sho = makeTubeFixture(0.3, 'torso', 'upperArm', 0.45, -0.3);
function bend(fixture, jointPos, angleDeg, rotatedBones, radius) {
  const pose = buildBendPoseMatrices(fixture.binding.bindPose, { jointPos, axis: [0, 0, 1], angleDeg, rotatedBones });
  return compareSkinning(fixture, fixture.binding, pose, { pos: jointPos, axis: [0, 0, 1], radius });
}
const sho90 = bend(sho, [0.3, 0, 0], 90, ['upperArm'], 0.15);
const elb90sho = bend(sho, [0, 0, 0], 90, ['upperArm'], 0.12);
const knee120sho = bend(sho, [0, 0, 0], 120, ['upperArm'], 0.12);
const rotZ = (p, deg) => {
  const a = (deg * Math.PI) / 180;
  return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
};
const ankle35 = sho.positions.map((p) => rotZ(p, 35));
const spineRest = [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.55, 0]];
const spine12 = spineRest.map((p) => [p[0], p[1] * 1.12, p[2]]);
const clipBad = { frames: [
  { frame: 0, angles: { elbow_L: 90, knee_R: 30 } },
  { frame: 1, angles: { elbow_L: 160, knee_R: 30 } },
  { frame: 2, angles: { elbow_L: -20, knee_R: 150 } },
] };
const clipGood = { frames: [{ frame: 0, angles: { elbow_L: 90, knee_R: 30 } }] };
const posX = [[0, 0, 0], [0, 0.01, 0], [0, 0, 0.01], [0.001, 0, 0], [0.001, 0.01, 0], [0.001, 0, 0.01]];
const posOK = [[0, 0, 0], [0, 0.01, 0], [0, 0, 0.01], [0.1, 0, 0], [0.1, 0.01, 0], [0.1, 0, 0.01]];
const tayThan = [{ regionA: { name: 'tay', vertices: [0, 1, 2] }, regionB: { name: 'than', vertices: [3, 4, 5] } }];
// Weight rò: 12 đỉnh dọc x = 0,30..0,41, xương gần [0,3,0,0] (cách ≤ 0,11 m),
// xương xa [5,0,0] (cách ~4,6 m) — rò chỉ do farBone, sau sửa hết rò.
const leakW = {}; const leakPos = [];
for (let i = 0; i < 12; i++) { leakW[String(i)] = { nearBone: 0.5, farBone: 0.5 }; leakPos.push([0.3 + i * 0.01, 0, 0]); }
const leakBones = { nearBone: [0.3, 0, 0], farBone: [5, 0, 0] };
const scaled09 = sho.positions.map((p) => [p[0] * 0.9, p[1] * 0.9, p[2] * 0.9]);

const REGIONS = {
  shoulder: { center: [0.3, 0, 0], axis: [0, 0, 1], radius: 0.15 },
  elbow: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.12 },
  hip: { center: [0.3, 0, 0], axis: [0, 0, 1], radius: 0.18 },
  knee: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.12 },
  ankle: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.25, footDirRest: [1, 0, 0], footDirDeformed: rotZ([1, 0, 0], 35) },
};
const rigBad = {
  mesh: { positions: sho.positions, indices: sho.indices },
  poses: {
    shoulder90: sho90.lbs.positions, elbow90: elb90sho.lbs.positions,
    hip90: sho90.lbs.positions, knee120: knee120sho.lbs.positions,
    ankle: ankle35, clipWorst: scaled09,
  },
  regions: REGIONS,
  spine: { rest: spineRest, deformed: spine12 },
  wristAngles: [80, 5],
  volumeFrames: [sho.positions, scaled09],
  intersectionPositions: posX,
  intersectionPairs: tayThan,
  weights: leakW, boneNames: ['nearBone', 'farBone'], bonePositions: leakBones,
};
const rigGood = {
  mesh: { positions: sho.positions, indices: sho.indices },
  poses: {
    shoulder90: sho.positions, elbow90: sho.positions, hip90: sho.positions,
    knee90: sho.positions, ankle: sho.positions, clipWorst: sho.positions,
  },
  regions: {
    ...REGIONS,
    ankle: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.25, footDirRest: [1, 0, 0], footDirDeformed: [1, 0, 0] },
  },
  spine: { rest: spineRest, deformed: spineRest },
  wristAngles: [20, 20],
  intersectionPositions: posOK,
  intersectionPairs: tayThan,
  weights: { 0: { nearBone: 1 }, 1: { nearBone: 1 }, 2: { nearBone: 1 } },
  boneNames: ['nearBone'], bonePositions: leakBones,
};

// ===========================================================================
// runAllErrorChecks
// ===========================================================================
check('91 runAll rig lỗi: đủ 12 kiểm tra, 3 pass / 2 warn / 7 fail / 0 skipped, điểm 58,8 hạng D (volumeLoss fail 27,12% -> warn vì mesh ống HỞ, RIGA 2.5)', () => {
  const r = runAllErrorChecks(rigBad, clipBad);
  assert.equal(r.checks.length, 12, 'đủ 12 kiểm tra');
  assert.deepEqual(r.checks.map((c) => c.id), [
    'shoulderCollapse', 'elbowPinching', 'wristTwist', 'hipCollapse', 'kneePinching',
    'ankleDistortion', 'spineStretch', 'volumeLoss', 'meshIntersection',
    'weightLeakage', 'unexpectedRotation', 'boneInfluence',
  ]);
  assert.equal(r.passed, 3);
  assert.equal(r.warned, 2);
  assert.equal(r.failed, 7);
  assert.equal(r.skipped, 0);
  assert.equal(r.ranCount, 12);
  approx(r.totalScore, 58.8, 0.01, 'điểm tổng rig lỗi');
  assert.equal(r.grade, 'D');
  assert.equal(r.worst.id, 'unexpectedRotation', 'tệ nhất: xoay bất ngờ 0 điểm');
  assert.equal(r.worst.score, 0);
  assert.ok(r.summary.includes('3 pass / 2 warn / 7 fail / 0 skipped'), `summary: ${r.summary}`);
  const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  approx(byId.shoulderCollapse.value, 28.4314, 0.01, 'vai mất 28,43%');
  assert.equal(byId.elbowPinching.severity, 'pass', 'gập quanh [0,0,0] trên fixture vai là xoay cứng vùng weight 1 -> xẹp 0, pass là đúng');
  assert.equal(byId.elbowPinching.value, 0);
  approx(byId.volumeLoss.value, 27.121, 0.01, 'thể tích co 0,9× mất 27,12%');
  assert.equal(byId.volumeLoss.severity, 'warn', 'mesh ống hở nên volumeLoss tối đa warn (RIGA 2.5)');
  assert.equal(byId.volumeLoss.score, 60);
  assert.equal(byId.volumeLoss.details.watertight, false);
  assert.equal(byId.volumeLoss.details.openMeshNote, 'mesh hở — số chỉ tham khảo');
  assert.equal(byId.weightLeakage.value, 12);
  assert.equal(byId.unexpectedRotation.value, 20);
  console.log(`  (runAll rig lỗi: ${r.summary})`);
});
check('91 runAll rig tốt: 11 pass / 1 warn, điểm 98,47 hạng A (volumeLoss warn vì mesh ống HỞ dù mất 0%, RIGA 2.5)', () => {
  const r = runAllErrorChecks(rigGood, clipGood);
  assert.equal(r.passed, 11);
  assert.equal(r.warned, 1);
  assert.equal(r.failed, 0);
  assert.equal(r.skipped, 0);
  approx(r.totalScore, 98.47, 0.01, 'điểm tổng rig tốt');
  assert.equal(r.grade, 'A');
  assert.equal(r.checks.find((c) => c.id === 'volumeLoss').severity, 'warn', 'mesh hở -> volumeLoss warn dù mất 0%');
  assert.equal(r.checks.find((c) => c.id === 'volumeLoss').score, 85);
  assert.ok(r.checks.filter((c) => c.id !== 'volumeLoss').every((c) => c.severity === 'pass'), '11 kiểm tra còn lại pass');
  assert.ok(r.checks.every((c) => c.skipped === false), 'không skipped');
});
check('91 runAll rig rỗng: 12 skipped, điểm tổng null, hạng —, không crash', () => {
  const r = runAllErrorChecks({}, null);
  assert.equal(r.checks.length, 12);
  assert.equal(r.skipped, 12);
  assert.equal(r.ranCount, 0);
  assert.equal(r.totalScore, null);
  assert.equal(r.grade, '—');
  assert.equal(r.worst, null);
  assert.ok(r.checks.every((c) => c.skipped === true), 'mọi kiểm tra skipped');
  assert.ok(r.checks.every((c) => c.details.note.includes('Không đủ dữ liệu')), 'skipped ghi rõ lý do thiếu dữ liệu');
});
check('91 runAll thiếu 1 phần: chỉ skipped kiểm tra thiếu dữ liệu, còn lại chạy', () => {
  const partial = runAllErrorChecks({ mesh: { positions: sho.positions, indices: sho.indices } }, null);
  assert.equal(partial.skipped, 12, 'chỉ có mesh rest thì cả 12 đều thiếu dữ liệu (cần pose/weights/clip)');
  const withClip = runAllErrorChecks({ mesh: { positions: sho.positions, indices: sho.indices } }, clipGood);
  assert.equal(withClip.skipped, 11, 'thêm clip tốt thì unexpectedRotation chạy được');
  assert.equal(withClip.checks.find((c) => c.id === 'unexpectedRotation').severity, 'pass');
});

// ===========================================================================
// fixWeightsInfluence / fixWeightLeakage / fixClipRotation (trực tiếp)
// ===========================================================================
const wInfBad = {
  0: {},
  1: { a: 0.5, b: 0.5 },
  2: { a: 0.3, b: 0.3 },
  3: { a: 0.2, b: 0.2, c: 0.2, d: 0.2, e: 0.2 },
  4: { a: 1 },
};
const vPos = [[0, 0, 0], [0.05, 0, 0], [0.1, 0, 0], [0.15, 0, 0], [0.2, 0, 0]];
const bPos = { a: [0, 0, 0], b: [0.05, 0, 0], c: [0.1, 0, 0], d: [0.15, 0, 0], e: [0.2, 0, 0] };
check('91 fixWeightsInfluence: 4 lỗi -> 2 lỗi (chỉ còn 2 xương thừa), đỉnh 0 gán xương gần nhất', () => {
  const before = checkBoneInfluence(wInfBad, ['a', 'b', 'c', 'd', 'e', 'unusedBone']);
  assert.equal(before.value, 4);
  const fix = fixWeightsInfluence(wInfBad, ['a', 'b', 'c', 'd', 'e', 'unusedBone'], { bonePositions: bPos, vertexPositions: vPos });
  assert.equal(fix.fixedVertices, 3, '3 đỉnh sửa (0 gán + 2 normalize + 3 cắt = đỉnh 0, 2, 3)');
  assert.equal(fix.normalizedVertices, 2, 'đỉnh 2 (tổng 0,6) + đỉnh 3 (cắt xong tổng 0,8) được normalize');
  assert.equal(fix.trimmedVertices, 1, 'đỉnh 3 cắt 5 -> 4 influence');
  assert.equal(fix.assignedVertices, 1, 'đỉnh 0 gán xương gần nhất');
  assert.deepEqual(fix.untouchedZeroVertices, []);
  assert.deepEqual(fix.weights[0], { a: 1 }, 'đỉnh 0 gán xương a (gần nhất)');
  assert.deepEqual(fix.weights[2], { a: 0.5, b: 0.5 }, 'đỉnh 2 normalize 0,3/0,3 -> 0,5/0,5');
  assert.deepEqual(fix.weights[3], { a: 0.25, b: 0.25, c: 0.25, d: 0.25 }, 'đỉnh 3 cắt e + normalize');
  const after = checkBoneInfluence(fix.weights, ['a', 'b', 'c', 'd', 'e', 'unusedBone']);
  assert.equal(after.value, 2, 'sau sửa còn 2 lỗi: xương e (bị cắt hết) + unusedBone không đỉnh nào dùng');
  assert.deepEqual(after.details.unusedBones, ['e', 'unusedBone']);
  assert.equal(after.severity, 'warn');
  assert.deepEqual(wInfBad[2], { a: 0.3, b: 0.3 }, 'input không bị mutate');
  console.log(`  (influence: 4 lỗi -> 2 lỗi; còn lại là 2 xương thừa — không sửa tự động được bằng weight)`);
});
check('91 fixWeightsInfluence không đủ dữ liệu: đỉnh 0 influence giữ nguyên, ghi untouched', () => {
  const fix = fixWeightsInfluence(wInfBad, ['a', 'b', 'c', 'd', 'e', 'unusedBone'], {});
  assert.equal(fix.assignedVertices, 0);
  assert.deepEqual(fix.untouchedZeroVertices, [0]);
  assert.deepEqual(fix.weights[0], {}, 'đỉnh 0 giữ nguyên rỗng khi không biết xương gần nhất');
});
check('91 fixWeightLeakage: xóa 12 influence rò, đo lại 0 rò, input không đổi', () => {
  const before = checkWeightLeakage(leakW, leakPos, leakBones);
  assert.equal(before.value, 12);
  const fix = fixWeightLeakage(leakW, leakPos, leakBones);
  assert.equal(fix.removedInfluences, 12);
  assert.equal(fix.removedVertexCount, 12);
  assert.equal(fix.reassignedVertices, 0, 'mỗi đỉnh còn nearBone nên không cần gán lại');
  assert.deepEqual(fix.weights[0], { nearBone: 1 }, 'sau xóa farBone, normalize nearBone 0,5 -> 1');
  const after = checkWeightLeakage(fix.weights, leakPos, leakBones);
  assert.equal(after.value, 0);
  assert.equal(after.severity, 'pass');
  assert.deepEqual(leakW['0'], { nearBone: 0.5, farBone: 0.5 }, 'input không bị mutate');
});
check('91 fixClipRotation: clamp 3 góc (160->145, -20->0, 150->140), đo lại 0 cờ', () => {
  const before = checkUnexpectedRotation(clipBad);
  assert.equal(before.value, 20);
  const fix = fixClipRotation(clipBad);
  assert.equal(fix.clampedCount, 3);
  assert.deepEqual(fix.clampedFrames, [
    { frame: 1, bone: 'elbow_L', fromDeg: 160, toDeg: 145 },
    { frame: 2, bone: 'elbow_L', fromDeg: -20, toDeg: 0 },
    { frame: 2, bone: 'knee_R', fromDeg: 150, toDeg: 140 },
  ]);
  const after = checkUnexpectedRotation(fix.clip);
  assert.equal(after.value, 0);
  assert.equal(after.severity, 'pass');
  assert.equal(clipBad.frames[1].angles.elbow_L, 160, 'clip gốc không bị mutate');
  const goodFix = fixClipRotation(clipGood);
  assert.equal(goodFix.clampedCount, 0, 'clip tốt không clamp gì');
  assert.throws(() => fixClipRotation({ frames: [] }), /frames/);
});

// ===========================================================================
// fixAllFixable
// ===========================================================================
check('91 fixAllFixable: sửa 2/3 loại lỗi được (xoay + rò), điểm 24 -> 100, 7 loại lỗi còn lại chỉ hướng dẫn', () => {
  const results = runAllErrorChecks(rigBad, clipBad);
  const out = fixAllFixable(results, {
    weights: leakW, clip: clipBad,
    boneNames: ['nearBone', 'farBone'], bonePositions: leakBones, vertexPositions: leakPos,
  });
  assert.deepEqual(out.fixed.map((f) => f.id), ['unexpectedRotation', 'weightLeakage'],
    'boneInfluence pass nên không nằm trong fixed');
  assert.equal(out.unfixed.length, 7, '7 loại không sửa tự động được và đang lỗi (khuỷu/gối pass trên rig này nên không nằm trong unfixed)');
  assert.deepEqual(out.unfixed.map((u) => u.id).sort(), [
    'ankleDistortion', 'hipCollapse', 'meshIntersection',
    'shoulderCollapse', 'spineStretch', 'volumeLoss', 'wristTwist',
  ].sort());
  assert.ok(out.unfixed.every((u) => u.guidance && u.guidance.length > 20), 'mỗi loại chưa sửa được đều có hướng dẫn');
  assert.ok(out.unfixed.find((u) => u.id === 'shoulderCollapse').guidance.length > 20);
  approx(out.beforeScore, 24, 0.01, 'điểm trước sửa: (0 + 48)/2');
  approx(out.afterScore, 100, 0.01, 'điểm sau sửa: 100/100');
  approx(out.scoreDelta, 76, 0.01, 'cải thiện +76 điểm');
  const urot = out.fixed.find((f) => f.id === 'unexpectedRotation');
  assert.equal(urot.before.value, 20);
  assert.equal(urot.after.value, 0);
  assert.equal(urot.before.severity, 'fail');
  assert.equal(urot.after.severity, 'pass');
  const leak = out.fixed.find((f) => f.id === 'weightLeakage');
  assert.equal(leak.before.value, 12);
  assert.equal(leak.after.value, 0);
  assert.equal(leak.detail.removedInfluences, 12);
  assert.deepEqual(out.weights[0], { nearBone: 1 });
  assert.equal(out.clip.frames[1].angles.elbow_L, 145);
  assert.equal(leakW['0'].farBone, 0.5, 'weights gốc không bị mutate');
  assert.equal(clipBad.frames[1].angles.elbow_L, 160, 'clip gốc không bị mutate');
  console.log(`  (fixAll: điểm 2 loại sửa được ${out.beforeScore} -> ${out.afterScore}; 7 loại lỗi còn lại trả hướng dẫn tay — 9 loại không có thuật toán sửa tự động, 2 trong số đó pass trên rig này)`);
});
check('91 fixAllFixable thiếu context: loại lỗi ghi unfixed với lý do, không crash', () => {
  const results = runAllErrorChecks(rigBad, clipBad);
  const out = fixAllFixable(results, {});
  assert.equal(out.fixed.length, 0, 'không context thì không sửa được gì');
  assert.ok(out.unfixed.some((u) => u.id === 'unexpectedRotation' && u.reason.includes('Thiếu clip')), 'xoay ghi rõ thiếu clip');
  assert.ok(out.unfixed.some((u) => u.id === 'weightLeakage' && u.reason.includes('Thiếu')), 'rò ghi rõ thiếu dữ liệu');
  assert.equal(out.beforeScore, null);
  assert.equal(out.afterScore, null);
  assert.equal(out.scoreDelta, null);
});
check('91 fixAllFixable rig tốt: không sửa gì, fixed rỗng, unfixed chỉ còn volumeLoss (warn do mesh hở, RIGA 2.5)', () => {
  const results = runAllErrorChecks(rigGood, clipGood);
  const out = fixAllFixable(results, {
    weights: rigGood.weights, clip: clipGood,
    boneNames: ['nearBone'], bonePositions: leakBones, vertexPositions: leakPos,
  });
  assert.equal(out.fixed.length, 0, 'rig tốt pass hết -> không sửa gì');
  assert.deepEqual(out.unfixed.map((u) => u.id), ['volumeLoss'], 'chỉ volumeLoss warn (mesh hở) còn lại để ghi hướng dẫn');
});

// ===========================================================================
// exportErrorReport
// ===========================================================================
check('91 exportErrorReport text: đủ 12 dòng kiểm tra + điểm tổng + hướng dẫn sửa', () => {
  const results = runAllErrorChecks(rigBad, clipBad);
  const text = exportErrorReport(results);
  assert.equal(typeof text, 'string');
  assert.ok(text.includes('PHA 10.3'), 'có tiêu đề pha');
  assert.ok(text.includes('58.8/100'), 'có điểm tổng');
  assert.ok(text.includes('hạng D'), 'có hạng');
  assert.ok(text.includes('[FAIL] Unexpected Rotation: 20 °'), 'có dòng fail xoay bất ngờ');
  assert.ok(text.includes('[FAIL] Shoulder Collapse: 28.4314 %'), 'có dòng fail vai');
  assert.ok(text.includes('[WARN] Volume Loss: 27.121 %'), 'volumeLoss warn (mesh hở) thay vì fail');
  assert.ok(text.includes('[PASS] Bone Influence Errors: 0 lỗi'), 'có dòng pass influence');
  assert.ok(text.includes('Sửa:'), 'mỗi kiểm tra có hướng dẫn sửa');
  assert.ok(text.includes('Tệ nhất: Unexpected Rotation'), 'có dòng tệ nhất');
  assert.equal(text.split('\n').length, 40, 'đúng 40 dòng');
  const goodText = exportErrorReport(runAllErrorChecks(rigGood, clipGood));
  assert.ok(goodText.includes('98.47/100'), 'báo cáo rig tốt có điểm 98,47');
  assert.ok(!goodText.includes('[FAIL]'), 'báo cáo rig tốt không có dòng FAIL');
  assert.ok(goodText.includes('[WARN] Volume Loss'), 'báo cáo rig tốt có dòng WARN volumeLoss (mesh hở)');
});
check('91 exportErrorReport json: object thuần đủ 12 kiểm tra; format lạ throw', () => {
  const results = runAllErrorChecks(rigBad, clipBad);
  const js = exportErrorReport(results, { format: 'json' });
  assert.equal(typeof js, 'object');
  assert.equal(js.checks.length, 12);
  approx(js.totalScore, 58.8, 0.01, 'json giữ điểm tổng');
  assert.equal(js.checks.find((c) => c.id === 'volumeLoss').value, 27.121);
  js.checks[0].value = 999;
  assert.notEqual(results.checks[0].value, 999, 'json là deep copy, sửa nó không động kết quả gốc');
  assert.throws(() => exportErrorReport(results, { format: 'xml' }), /text\|json/);
});

// ===========================================================================
console.log('');
console.log(`TEST 91-error-fixes: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
