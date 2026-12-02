// tests/test-98-linkage-check.mjs — RIGA 2.4 CỬA SỔ 8.3 LINKAGE CHECK
// Node-only, không browser, không three thật. Chạy: node tests/test-98-linkage-check.mjs
// Exit 1 khi có FAIL. Đo thật: độ di chuyển đỉnh khi xoay 90°, map group
// đúng/tổng số, xương 0 đỉnh, đỉnh lệch tổng weight + normalize về 0,
// gradient chuyển tiếp, group thừa/thiếu/trùng + gộp/xóa/tạo đúng số,
// map sai bắt được + sửa đúng, verdict ĐẠT/KHÔNG ĐẠT kèm đúng mục hỏng.
// Fixture tổng hợp: mesh/skeleton/weights tự tạo trong file này.
import assert from 'node:assert/strict';

import {
  LINKAGE_CHECKS, WINDOW_SPEC_83,
  checkMeshDeform, checkArmatureModifier, checkVertexGroupMapping,
  checkBoneInfluence, checkWeightNormalization, normalizeAllWeights,
  checkWeightDistribution, findUnusedVertexGroups, removeUnusedVertexGroups,
  findMissingBoneGroups, createMissingBoneGroups, findDuplicateGroups,
  mergeDuplicateGroups, checkIncorrectBoneMapping, autoFixIncorrectMapping,
  runAllLinkageChecks, runLinkageVerdict, exportLinkageReport,
  deformWithPose, groupsOf,
} from '../js/riga2/98-linkage-check.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// --- Fixture: skeleton 10 xương (m) -----------------------------------------
function goodSkeleton(extraBones = []) {
  return {
    name: 'TestRig',
    bones: [
      { name: 'hips', parent: null, pos: [0, 1.0, 0], lengthM: 0.15 },
      { name: 'spine', parent: 'hips', pos: [0, 1.15, 0], lengthM: 0.3 },
      { name: 'upperArm_L', parent: 'spine', pos: [-0.2, 1.45, 0], lengthM: 0.3 },
      { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.5, 1.45, 0], lengthM: 0.3 },
      { name: 'upperArm_R', parent: 'spine', pos: [0.2, 1.45, 0], lengthM: 0.3 },
      { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.5, 1.45, 0], lengthM: 0.3 },
      { name: 'thigh_L', parent: 'hips', pos: [-0.1, 0.95, 0], lengthM: 0.45 },
      { name: 'shin_L', parent: 'thigh_L', pos: [-0.1, 0.5, 0], lengthM: 0.45 },
      { name: 'thigh_R', parent: 'hips', pos: [0.1, 0.95, 0], lengthM: 0.45 },
      { name: 'shin_R', parent: 'thigh_R', pos: [0.1, 0.5, 0], lengthM: 0.45 },
      ...extraBones,
    ],
  };
}
// Mesh 15 đỉnh: thân + 2 tay + 2 chân (m). Chỉ số:
// 0 hips, 1-2 torso, 3-5 tay L, 6-8 tay R, 9-11 chân L, 12-14 chân R.
function goodMesh(extra = {}) {
  const positions = [
    [0, 1.0, 0],            // 0 hips
    [0, 1.1, 0], [0, 1.3, 0], // 1-2 torso
    [-0.3, 1.45, 0], [-0.45, 1.45, 0], [-0.6, 1.45, 0], [-0.75, 1.45, 0], // 3-6 tay L
    [0.3, 1.45, 0], [0.45, 1.45, 0], [0.6, 1.45, 0], [0.75, 1.45, 0],   // 7-10 tay R
    [-0.1, 0.8, 0], [-0.1, 0.55, 0], [-0.1, 0.3, 0],                     // 11-13 chân L
    [0.1, 0.8, 0], [0.1, 0.55, 0], [0.1, 0.3, 0],                       // 14-16 chân R
  ];
  const weights = {
    0: { hips: 1 },
    1: { spine: 1 }, 2: { spine: 1 },
    3: { upperArm_L: 0.8, spine: 0.2 },
    4: { upperArm_L: 0.5, lowerArm_L: 0.5 },
    5: { lowerArm_L: 0.8, upperArm_L: 0.2 },
    6: { lowerArm_L: 1 },
    7: { upperArm_R: 0.8, spine: 0.2 },
    8: { upperArm_R: 0.5, lowerArm_R: 0.5 },
    9: { lowerArm_R: 0.8, upperArm_R: 0.2 },
    10: { lowerArm_R: 1 },
    11: { thigh_L: 1 },
    12: { thigh_L: 0.6, shin_L: 0.4 },
    13: { shin_L: 1 },
    14: { thigh_R: 1 },
    15: { thigh_R: 0.6, shin_R: 0.4 },
    16: { shin_R: 1 },
  };
  const mesh = {
    name: 'TestMesh',
    positions,
    indices: [0, 1, 2, 1, 2, 3, 3, 4, 5, 5, 6, 4, 7, 8, 9, 9, 10, 8, 11, 12, 13, 14, 15, 16],
    modifiers: [{ name: 'Armature', type: 'ARMATURE', object: 'TestRig', enabled: true }],
  };
  return { mesh: { ...mesh, ...extra }, weights, skeleton: goodSkeleton() };
}
function walkClip() {
  return {
    name: 'Walk',
    frames: [
      { joints: { lowerArm_L: { axis: [0, 0, 1], angleDeg: 30 }, shin_L: { axis: [0, 0, 1], angleDeg: -20 } } },
      { joints: { lowerArm_L: { axis: [0, 0, 1], angleDeg: -30 }, shin_L: { axis: [0, 0, 1], angleDeg: 20 }, thigh_R: { axis: [0, 0, 1], angleDeg: 15 } } },
      { joints: { lowerArm_L: { axis: [0, 0, 1], angleDeg: 0 }, shin_L: { axis: [0, 0, 1], angleDeg: 0 } } },
    ],
  };
}

// --- 1. Mesh Deform ---------------------------------------------------------
check('1 deform: xoay khuỷu 90° đỉnh di chuyển > 300 mm', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const r = checkMeshDeform(mesh, skeleton, weights, { bone: 'lowerArm_L', angleDeg: 90 });
  assert.equal(r.status, 'pass');
  assert.equal(r.unit, 'mm');
  assert.ok(r.value > 300, `maxMm ${r.value} phải > 300`);
  assert.ok(r.details.meanDisplacementMm > 0);
  assert.equal(r.details.testBone, 'lowerArm_L');
});
check('1 deform: mesh cố tình không gắn (weights rỗng) => 0 mm fail', () => {
  const { mesh, skeleton } = goodMesh();
  const r = checkMeshDeform(mesh, skeleton, {});
  assert.equal(r.status, 'fail');
  assert.equal(r.value, 0);
});
check('1 deform: tự chọn khớp test khi không chỉ định bone', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const r = checkMeshDeform(mesh, skeleton, weights);
  assert.ok(['lowerArm_L', 'lowerArm_R', 'shin_L', 'shin_R'].includes(r.details.testBone));
  assert.equal(r.status, 'pass');
});

// --- 2. Armature Modifier ---------------------------------------------------
check('2 modifier: gắn đúng skeleton, đứng đầu, bật => pass + toggle đo được', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const r = checkArmatureModifier(mesh, skeleton, weights);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 1);
  assert.equal(r.details.targetMatches, true);
  assert.equal(r.details.isFirstModifier, true);
  assert.ok(r.details.toggleTest.maxDisplacementOnMm > 300);
  assert.equal(r.details.toggleTest.displacementOffMm, 0);
  assert.equal(r.details.modifiers[0].type, 'ARMATURE');
});
check('2 modifier: trỏ sai skeleton => fail', () => {
  const { mesh, weights, skeleton } = goodMesh({
    modifiers: [{ name: 'Armature', type: 'ARMATURE', object: 'OtherRig', enabled: true }],
  });
  const r = checkArmatureModifier(mesh, skeleton, weights);
  assert.equal(r.status, 'fail');
  assert.equal(r.details.targetMatches, false);
});
check('2 modifier: không có modifier => fail, value 0', () => {
  const { mesh, weights, skeleton } = goodMesh({ modifiers: [] });
  const r = checkArmatureModifier(mesh, skeleton, weights);
  assert.equal(r.status, 'fail');
  assert.equal(r.value, 0);
});
check('2 modifier: modifier tắt => fail; không đứng đầu => warn', () => {
  const { mesh, weights, skeleton } = goodMesh({
    modifiers: [
      { name: 'Subdiv', type: 'SUBSURF', enabled: true },
      { name: 'Armature', type: 'ARMATURE', object: 'TestRig', enabled: true },
    ],
  });
  const r = checkArmatureModifier(mesh, skeleton, weights);
  assert.equal(r.status, 'warn');
  assert.equal(r.details.isFirstModifier, false);
  assert.equal(r.details.modifiers.length, 2);
  const off = goodMesh({
    modifiers: [{ name: 'Armature', type: 'ARMATURE', object: 'TestRig', enabled: false }],
  });
  assert.equal(checkArmatureModifier(off.mesh, off.skeleton, off.weights).status, 'fail');
});

// --- 3. Vertex Group Mapping ------------------------------------------------
check('3 mapping: rig tốt map đúng 10/10 group = 100%', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const r = checkVertexGroupMapping(mesh, skeleton, weights);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 100);
  assert.equal(r.details.totalGroups, 10);
  assert.equal(r.details.mappedGroups, 10);
  assert.deepEqual(r.details.orphanGroups, []);
  assert.deepEqual(r.details.bonesWithoutGroup, []);
});
check('3 mapping: group thừa + xương thiếu group bắt được', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const groups = groupsOf(mesh, weights);
  groups.cape = { 1: 1, 2: 1 };
  const mesh2 = { ...mesh, vertexGroups: groups };
  const skel2 = goodSkeleton([{ name: 'finger_L', parent: 'lowerArm_L', pos: [-0.8, 1.45, 0], lengthM: 0.1 }]);
  const r = checkVertexGroupMapping(mesh2, skel2, weights);
  assert.equal(r.details.orphanGroups.length, 1);
  assert.equal(r.details.orphanGroups[0].group, 'cape');
  assert.deepEqual(r.details.bonesWithoutGroup, ['finger_L']);
  assert.ok(r.value < 100);
});

// --- 4. Bone Influence ------------------------------------------------------
check('4 influence: mọi xương đều có đỉnh, đếm đúng từng xương', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const r = checkBoneInfluence(mesh, skeleton, weights);
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.details.zeroInfluenceBones, []);
  const lower = r.details.perBone.find((b) => b.bone === 'lowerArm_L');
  assert.equal(lower.vertexCount, 3); // đỉnh 4, 5, 6
  assert.equal(r.value, 10);
});
check('4 influence: xương 0 đỉnh bắt được => fail', () => {
  const { mesh, weights } = goodMesh();
  const skel2 = goodSkeleton([{ name: 'finger_L', parent: 'lowerArm_L', pos: [-0.8, 1.45, 0], lengthM: 0.1 }]);
  const r = checkBoneInfluence(mesh, skel2, weights);
  assert.equal(r.status, 'fail');
  assert.deepEqual(r.details.zeroInfluenceBones, ['finger_L']);
});
check('4 influence: đỉnh chịu ảnh hưởng của xương xa bắt được', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const mesh2 = { ...mesh, positions: [...mesh.positions, [2.0, 1.45, 0]] };
  const weights2 = { ...weights, 17: { lowerArm_L: 1 } };
  const r = checkBoneInfluence(mesh2, skeleton, weights2);
  assert.ok(r.details.farInfluencedCount >= 1);
  assert.equal(r.details.farInfluencedVertices[0].vertexIndex, 17);
  assert.ok(r.details.farInfluencedVertices[0].distanceM > 0.35);
});

// --- 5. Weight Normalization ------------------------------------------------
check('5 normalize: đếm đúng đỉnh lệch tổng weight', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const w2 = JSON.parse(JSON.stringify(weights));
  w2[3] = { upperArm_L: 0.5, spine: 0.2 }; // tổng 0.7, lệch 0.3
  w2[5] = { lowerArm_L: 0.6, upperArm_L: 0.2 }; // tổng 0.8, lệch 0.2
  const r = checkWeightNormalization(mesh, w2);
  assert.equal(r.value, 2);
  assert.equal(r.details.worstVertex, 3);
  approx(r.details.maxError, 0.3, 1e-9, 'maxError');
  assert.equal(r.details.deviatingVertices[0].vertexIndex, 3);
});
check('5 normalize: normalizeAllWeights đưa lệch về 0 (dùng logic 81)', () => {
  const { mesh, weights } = goodMesh();
  const w2 = JSON.parse(JSON.stringify(weights));
  w2[3] = { upperArm_L: 0.5, spine: 0.2 };
  const out = normalizeAllWeights(mesh, w2);
  assert.equal(out.changedVertices, 1);
  assert.ok(out.maxSumErrorBefore > 0.29);
  assert.equal(out.deviatingAfter, 0);
  assert.equal(out.statusAfter, 'pass');
  assert.ok(Math.abs(out.weights[3].upperArm_L - 5 / 7) < 1e-6);
});
check('5 normalize: rig tốt 0 đỉnh lệch => pass', () => {
  const { mesh, weights } = goodMesh();
  const r = checkWeightNormalization(mesh, weights);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 0);
});

// --- 6. Weight Distribution -------------------------------------------------
check('6 distribution: chuyển tiếp mượt gradient thấp + heatmap đủ đỉnh', () => {
  // Dải 6 đỉnh, weight chuyển dần spine 1 -> upperArm_L 1.
  const positions = [[0, 1.0, 0], [0.1, 1.1, 0], [0.2, 1.2, 0], [0.3, 1.3, 0], [0.4, 1.4, 0], [0.5, 1.45, 0]];
  const weights = {
    0: { spine: 1 }, 1: { spine: 0.8, upperArm_L: 0.2 }, 2: { spine: 0.6, upperArm_L: 0.4 },
    3: { spine: 0.4, upperArm_L: 0.6 }, 4: { spine: 0.2, upperArm_L: 0.8 }, 5: { upperArm_L: 1 },
  };
  const skel = goodSkeleton();
  const smooth = checkWeightDistribution({ positions, indices: [0, 1, 2, 2, 3, 4, 3, 4, 5] }, skel, weights);
  assert.equal(smooth.details.heatmap.length, 6);
  assert.equal(smooth.details.heatmap[0].dominantBone, 'spine');
  assert.equal(smooth.details.heatmap[5].dominantBone, 'upperArm_L');
  assert.ok(Array.isArray(smooth.details.heatmap[0].color) && smooth.details.heatmap[0].color.length === 3);
  // Dải gắt: xen kẽ 1/0.
  const abruptW = { 0: { spine: 1 }, 1: { upperArm_L: 1 }, 2: { spine: 1 }, 3: { upperArm_L: 1 }, 4: { spine: 1 }, 5: { upperArm_L: 1 } };
  const abrupt = checkWeightDistribution({ positions, indices: [0, 1, 2, 2, 3, 4, 3, 4, 5] }, skel, abruptW);
  assert.ok(abrupt.details.meanGradient > smooth.details.meanGradient,
    `abrupt ${abrupt.details.meanGradient} phải > smooth ${smooth.details.meanGradient}`);
  assert.ok(smooth.details.meanGradient < 0.6, `smooth gradient ${smooth.details.meanGradient}`);
});

// --- 7. Unused Vertex Groups -----------------------------------------------
check('7 unused: liệt kê đúng group thừa (0 đỉnh + không map bone)', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const groups = groupsOf(mesh, weights);
  groups.cape = { 1: 1 };
  groups.empty1 = {};
  const r = findUnusedVertexGroups({ ...mesh, vertexGroups: groups }, skeleton, weights);
  assert.equal(r.status, 'warn');
  assert.equal(r.value, 2);
  assert.deepEqual(r.details.unusedGroups.map((g) => g.group).sort(), ['cape', 'empty1']);
});
check('7 unused: xóa group thừa đúng số (trước/sau)', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const groups = groupsOf(mesh, weights);
  groups.cape = { 1: 1 };
  groups.empty1 = {};
  const out = removeUnusedVertexGroups({ ...mesh, vertexGroups: groups }, skeleton, weights);
  assert.equal(out.groupsBefore, 12);
  assert.equal(out.groupsAfter, 10);
  assert.deepEqual(out.removed.sort(), ['cape', 'empty1']);
  assert.equal(out.groups.cape, undefined);
});

// --- 8. Missing Bone Groups -------------------------------------------------
check('8 missing: liệt kê đúng xương thiếu group', () => {
  const { mesh, weights } = goodMesh();
  const skel2 = goodSkeleton([{ name: 'finger_L', parent: 'lowerArm_L', pos: [-0.8, 1.45, 0], lengthM: 0.1 }]);
  const r = findMissingBoneGroups(mesh, skel2, weights);
  assert.equal(r.status, 'fail');
  assert.equal(r.value, 1);
  assert.deepEqual(r.details.missingBones, ['finger_L']);
});
check('8 missing: tạo group thiếu đúng số', () => {
  const { mesh, weights } = goodMesh();
  const skel2 = goodSkeleton([{ name: 'finger_L', parent: 'lowerArm_L', pos: [-0.8, 1.45, 0], lengthM: 0.1 }]);
  const out = createMissingBoneGroups(mesh, skel2, weights);
  assert.equal(out.groupsBefore, 10);
  assert.equal(out.groupsAfter, 11);
  assert.deepEqual(out.created, ['finger_L']);
  assert.deepEqual(out.groups.finger_L, {});
  assert.equal(findMissingBoneGroups(mesh, skel2, weights).value, 1);
});

// --- 9. Duplicate Groups ----------------------------------------------------
check('9 duplicate: trùng tên chuẩn hóa + trùng nội dung bắt được', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const groups = groupsOf(mesh, weights);
  groups.upperarm_l = { 3: 0.8, 4: 0.5 }; // trùng tên upperArm_L (khác case)
  groups.capeA = { 1: 1 };
  groups.capeB = { 1: 1 }; // trùng nội dung capeA
  const r = findDuplicateGroups({ ...mesh, vertexGroups: groups }, skeleton, weights);
  assert.equal(r.status, 'fail');
  assert.equal(r.details.nameDuplicates.length, 1);
  assert.deepEqual(r.details.nameDuplicates[0].pair, ['upperArm_L', 'upperarm_l']);
  assert.equal(r.details.contentDuplicates.length, 1);
  assert.equal(r.details.contentDuplicates[0].sharedVertices, 1);
});
check('9 duplicate: gộp trùng đúng số (trước/sau)', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const groups = groupsOf(mesh, weights);
  groups.upperarm_l = { 3: 0.8, 4: 0.5 };
  groups.capeA = { 1: 1 };
  groups.capeB = { 1: 1 };
  const out = mergeDuplicateGroups({ ...mesh, vertexGroups: groups }, skeleton, weights);
  assert.equal(out.groupsBefore, 13);
  assert.equal(out.groupsAfter, 11);
  assert.equal(out.groups.upperarm_l, undefined);
  assert.equal(out.groups.capeB, undefined);
  assert.ok(out.groups.capeA);
});

// --- 10. Incorrect Bone Mapping --------------------------------------------
function badMappingFixture() {
  // Chỉ tay trái + thân; tay trái bị gán nhầm sang xương tay PHẢI.
  const positions = [[0, 1.1, 0], [0, 1.3, 0], [-0.3, 1.45, 0], [-0.45, 1.45, 0], [-0.6, 1.45, 0], [-0.75, 1.45, 0]];
  const weights = {
    0: { spine: 1 }, 1: { spine: 1 },
    2: { upperArm_R: 1 }, 3: { upperArm_R: 1 }, 4: { upperArm_R: 1 }, 5: { upperArm_R: 1 },
  };
  return { mesh: { name: 'BadMap', positions, indices: [0, 1, 2, 2, 3, 4, 3, 4, 5] }, weights, skeleton: goodSkeleton() };
}
check('10 mapping: map sai phía (tay trái -> xương phải) bắt được + gợi ý đúng', () => {
  const { mesh, weights, skeleton } = badMappingFixture();
  const r = checkIncorrectBoneMapping(mesh, skeleton, weights);
  assert.equal(r.status, 'fail');
  assert.equal(r.value, 1);
  assert.equal(r.details.wrongMappings[0].group, 'upperArm_R');
  assert.equal(r.details.wrongMappings[0].suggestedBone, 'upperArm_L');
  assert.equal(r.details.wrongMappings[0].reason, 'side-swap');
  assert.ok(r.details.wrongMappings[0].meanDistanceM > 0.35);
});
check('10 mapping: sửa map tự động xong đo lại về 0', () => {
  const { mesh, weights, skeleton } = badMappingFixture();
  const out = autoFixIncorrectMapping(mesh, skeleton, weights);
  assert.equal(out.wrongBefore, 1);
  assert.equal(out.wrongAfter, 0);
  assert.deepEqual(out.fixed, [{ from: 'upperArm_R', to: 'upperArm_L', reason: 'side-swap' }]);
  assert.equal(out.weights[2].upperArm_L, 1);
  assert.equal(out.weights[2].upperArm_R, undefined);
});
check('10 mapping: rig tốt không có map sai', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const r = checkIncorrectBoneMapping(mesh, skeleton, weights);
  assert.equal(r.status, 'pass');
  assert.equal(r.value, 0);
});

// --- runAll + verdict + report ----------------------------------------------
check('runAll: chạy đủ 10 mục, tiến trình 10 lần, tổng khớp', () => {
  assert.equal(LINKAGE_CHECKS.length, 10);
  const { mesh, weights, skeleton } = goodMesh();
  const seen = [];
  const out = runAllLinkageChecks(mesh, skeleton, weights, {
    onProgress: (p) => seen.push(p),
  });
  assert.equal(out.checks.length, 10);
  assert.equal(seen.length, 10);
  assert.equal(seen[0].id, 'mesh-deform');
  assert.equal(seen[9].id, 'incorrect-bone-mapping');
  assert.equal(out.summary.pass + out.summary.warn + out.summary.fail, 10);
  assert.equal(out.summary.fail, 0);
  assert.ok(out.checks.every((c) => ['pass', 'warn', 'fail'].includes(c.status)));
  assert.ok(out.checks.every((c) => typeof c.value !== 'undefined' && typeof c.unit === 'string'));
});
check('verdict: rig tốt + clip Walk => ĐẠT', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const v = runLinkageVerdict(mesh, skeleton, weights, walkClip());
  assert.equal(v.verdict, 'ĐẠT');
  assert.equal(v.status, 'pass');
  assert.equal(v.frameCount, 3);
  assert.deepEqual(v.failingChecks, []);
  assert.deepEqual(v.failingFrames, []);
  assert.ok(v.maxDeviationMm < 50, `maxDeviation ${v.maxDeviationMm}`);
  assert.equal(v.criterion, WINDOW_SPEC_83.verdictCriterion);
});
check('verdict: rig map sai => KHÔNG ĐẠT, đúng mục hỏng', () => {
  const { mesh, weights, skeleton } = badMappingFixture();
  const v = runLinkageVerdict(mesh, skeleton, weights, walkClip());
  assert.equal(v.verdict, 'KHÔNG ĐẠT');
  assert.equal(v.status, 'fail');
  assert.ok(v.failingChecks.includes('incorrect-bone-mapping'));
});
check('verdict: rig không deform (weights rỗng) => KHÔNG ĐẠT, mục mesh-deform hỏng', () => {
  const { mesh, skeleton } = goodMesh();
  const v = runLinkageVerdict(mesh, skeleton, {}, walkClip());
  assert.equal(v.verdict, 'KHÔNG ĐẠT');
  assert.ok(v.failingChecks.includes('mesh-deform'));
});
check('verdict: clip rỗng throw lỗi rõ ràng', () => {
  const { mesh, weights, skeleton } = goodMesh();
  assert.throws(() => runLinkageVerdict(mesh, skeleton, weights, { frames: [] }), /frames/);
});
check('report: export text + JSON thuần, có đủ 10 mục + verdict', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const v = runLinkageVerdict(mesh, skeleton, weights, walkClip());
  const rep = exportLinkageReport(v);
  assert.ok(rep.text.includes('8.3'));
  assert.ok(rep.text.includes('ĐẠT'));
  assert.ok(rep.text.includes('Mesh Deform'));
  assert.equal(rep.json.verdict, 'ĐẠT');
  assert.equal(rep.json.checks.length, 10);
  assert.equal(rep.json.summary.total, 10);
  assert.equal(typeof rep.json, 'object');
});
check('không mutate input: weights/mesh giữ nguyên sau mọi hàm sửa', () => {
  const { mesh, weights, skeleton } = goodMesh();
  const snapW = JSON.stringify(weights);
  const snapM = JSON.stringify(mesh);
  const w2 = JSON.parse(JSON.stringify(weights));
  w2[3] = { upperArm_L: 0.5, spine: 0.2 };
  normalizeAllWeights(mesh, w2);
  autoFixIncorrectMapping(mesh, skeleton, weights);
  mergeDuplicateGroups(mesh, skeleton, weights);
  removeUnusedVertexGroups(mesh, skeleton, weights);
  createMissingBoneGroups(mesh, skeleton, weights);
  runLinkageVerdict(mesh, skeleton, weights, walkClip());
  assert.equal(JSON.stringify(weights), snapW);
  assert.equal(JSON.stringify(mesh), snapM);
});

// ===========================================================================
console.log('');
console.log(`TEST 98-linkage-check: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
