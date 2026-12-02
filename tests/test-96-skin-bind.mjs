// tests/test-96-skin-bind.mjs — RIGA 2.4 SKINNING NANG CAP (module 96)
// Node-only, khong browser, khong three. Chay: node tests/test-96-skin-bind.mjs
// Exit 1 khi co FAIL. Do that: 6 cach bind tren cung mesh (so dinh gan duoc,
// thoi gian, do muot heat), unbind giu tu the, rebind, bind pose chup/khoi
// phuc lech = 0, audit + bang diem vung (rig tot diem cao, rig loi diem
// thap), rebind vung loi cai thien diem, gan tung phan + bat/tat, heatmap,
// so sanh bind pose, canh bao.
import assert from 'node:assert/strict';

import {
  BIND_METHODS, BODY_ZONES, BIND_PARTS,
  distToSegment, boneSegmentsOf,
  bindClosestBone, bindDistanceWeighted, bindHeatDiffusion,
  bindBodyPartZones, bindManual, bindBatch, bind,
  zoneOfBone, zoneLandmarks, zoneOfVertex,
  buildAdjacency, meanNeighborWeightDelta,
  unbind, rebind, captureBindPose, restoreBindPose, changeBindPose,
  deformTest90, auditBind, bindQualityByRegion, rebindErrorRegion,
  partBonesOf, partOfVertex, bindPart, bindParts, setPartEnabled,
  weightToColor, boneInfluenceHeatmap, compareBindPoseVsCurrent,
  bindWarnings, isMeshBound,
} from '../js/riga2/96-skin-bind.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// --- Fixture: nguoi tong hop 57 dinh, skeleton 15 xuong ---------------------
function fixtureSkeleton() {
  const bone = (name, parent, pos, lengthM, deform = false) => ({
    name, parent, pos, rollDeg: 0, lengthM, role: deform ? 'deform' : 'bone', deform,
  });
  return { bones: [
    bone('hips', null, [0, 1.0, 0], 0.15, true),
    bone('spine', 'hips', [0, 1.15, 0], 0.3, true),
    bone('neck', 'spine', [0, 1.45, 0], 0.1, true),
    bone('head', 'neck', [0, 1.55, 0], 0.2, true),
    bone('upperArm_L', 'spine', [-0.2, 1.4, 0], 0.28, true),
    bone('lowerArm_L', 'upperArm_L', [-0.48, 1.4, 0], 0.26, true),
    bone('hand_L', 'lowerArm_L', [-0.74, 1.4, 0], 0.08, true),
    bone('upperArm_R', 'spine', [0.2, 1.4, 0], 0.28, true),
    bone('lowerArm_R', 'upperArm_R', [0.48, 1.4, 0], 0.26, true),
    bone('hand_R', 'lowerArm_R', [0.74, 1.4, 0], 0.08, true),
    bone('upperLeg_L', 'hips', [-0.1, 1.0, 0], 0.45, true),
    bone('lowerLeg_L', 'upperLeg_L', [-0.1, 0.55, 0], 0.45, true),
    bone('foot_L', 'lowerLeg_L', [-0.1, 0.1, 0], 0.12, true),
    bone('upperLeg_R', 'hips', [0.1, 1.0, 0], 0.45, true),
    bone('lowerLeg_R', 'upperLeg_R', [0.1, 0.55, 0], 0.45, true),
    bone('foot_R', 'lowerLeg_R', [0.1, 0.1, 0], 0.12, true),
  ] };
}

function fixtureMesh() {
  const positions = [];
  // Dau: vong tron r=0.09 o y=1.62/1.68 + dinh top (9 dinh, index 0..8).
  for (const y of [1.62, 1.68]) {
    for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      positions.push([0.09 * Math.cos(a), y, 0.09 * Math.sin(a)]);
    }
  }
  positions.push([0, 1.74, 0]);
  // Co (1 dinh) + than: luoi y 1.05..1.42, x -0.12/0/0.12 (16 dinh).
  positions.push([0, 1.48, 0]);
  for (const y of [1.05, 1.15, 1.25, 1.35, 1.42]) {
    for (const x of [-0.12, 0, 0.12]) positions.push([x, y, 0]);
  }
  // Tay L/R: x -0.22..-0.72 / 0.22..0.72, y=1.4 (6+6 dinh).
  for (let i = 0; i < 6; i++) positions.push([-0.22 - i * 0.1, 1.4, 0]);
  for (let i = 0; i < 6; i++) positions.push([0.22 + i * 0.1, 1.4, 0]);
  // Chan L/R: y 0.95..0.05, x -0.1/+0.1 (10+10 dinh).
  for (let i = 0; i < 10; i++) positions.push([-0.1, 0.95 - i * 0.1, 0]);
  for (let i = 0; i < 10; i++) positions.push([0.1, 0.95 - i * 0.1, 0]);
  const indices = [];
  for (let i = 0; i + 2 < positions.length; i++) indices.push(i, i + 1, i + 2);
  return { name: 'humanoid', positions, indices };
}

const VERTEX_COUNT = 57;
const HEAD_VERTS = 9; // index 0..8
const HAIR_VERTS = [4, 5, 6, 8]; // vong y=1.68 (4 dinh) + top

function weightSum(weights, vi) {
  return Object.values(weights[String(vi)] || {}).reduce((s, w) => s + w, 0);
}
function assertNormalized(weights, vertexCount, label) {
  for (let vi = 0; vi < vertexCount; vi++) {
    const entry = weights[String(vi)];
    if (!entry) continue;
    approx(weightSum(weights, vi), 1, 0.001, `${label}: tong weight dinh ${vi}`);
  }
}

// --- Meta -------------------------------------------------------------------
check('meta: BIND_METHODS du 6 cach, BODY_ZONES du 6 vung, BIND_PARTS du 8 phan', () => {
  assert.deepEqual(BIND_METHODS.map((m) => m.id), ['closest', 'distance', 'heat', 'zones', 'manual', 'batch']);
  assert.deepEqual([...BODY_ZONES], ['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R']);
  assert.deepEqual([...BIND_PARTS], ['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'hair', 'cloth']);
});

check('co ban: distToSegment + boneSegmentsOf dung so', () => {
  approx(distToSegment([0.09, 1.62, 0], [0, 1.55, 0], [0, 1.75, 0]), 0.09, 1e-9, 'khoang cach toi doan head');
  approx(distToSegment([0, 1.8, 0], [0, 1.55, 0], [0, 1.75, 0]), 0.05, 1e-9, 'diem vuot tail -> khoang cach toi tail');
  const segs = boneSegmentsOf(fixtureSkeleton());
  assert.equal(segs.length, 16);
  const head = segs.find((s) => s.name === 'head');
  assert.deepEqual(head.head, [0, 1.55, 0]);
  assert.deepEqual(head.tail, [0, 1.75, 0]);
  assert.equal(head.deform, true);
  assert.ok(segs.every((s) => s.deform === true), 'fixture: ca 16 xuong deu la deform');
});

check('vung: zoneOfBone + zoneLandmarks + zoneOfVertex dung', () => {
  assert.equal(zoneOfBone('head'), 'head');
  assert.equal(zoneOfBone('neck'), 'head');
  assert.equal(zoneOfBone('spine'), 'torso');
  assert.equal(zoneOfBone('upperArm_L'), 'arm_L');
  assert.equal(zoneOfBone('hand_R'), 'arm_R');
  assert.equal(zoneOfBone('lowerLeg_L'), 'leg_L');
  assert.equal(zoneOfBone('foot_R'), 'leg_R');
  assert.equal(zoneOfBone('cai-gi-do-la'), 'torso');
  const lm = zoneLandmarks(fixtureSkeleton());
  assert.equal(lm.neckY, 1.45);
  assert.equal(lm.hipY, 1.0);
  assert.equal(zoneOfVertex([0, 1.65, 0], lm), 'head');
  assert.equal(zoneOfVertex([0, 1.2, 0], lm), 'torso');
  assert.equal(zoneOfVertex([-0.5, 1.4, 0], lm), 'arm_L');
  assert.equal(zoneOfVertex([0.5, 1.4, 0], lm), 'arm_R');
  assert.equal(zoneOfVertex([-0.1, 0.5, 0], lm), 'leg_L');
  assert.equal(zoneOfVertex([0.1, 0.5, 0], lm), 'leg_R');
});

// --- 6 cach bind tren cung mesh ---------------------------------------------
check('bind 1 closest: gan du 57/57 dinh, weight 1 xuong/dinh, nhanh', () => {
  const r = bindClosestBone(fixtureMesh(), fixtureSkeleton());
  assert.equal(r.method, 'closest');
  assert.equal(r.vertexCount, VERTEX_COUNT);
  assert.equal(r.boundVertices, VERTEX_COUNT);
  assert.equal(r.unboundVertices, 0);
  assert.ok(r.timeMs >= 0, 'timeMs >= 0');
  for (let vi = 0; vi < VERTEX_COUNT; vi++) {
    assert.equal(Object.keys(r.weights[String(vi)]).length, 1, `dinh ${vi} chi 1 xuong`);
    assert.equal(r.weights[String(vi)][Object.keys(r.weights[String(vi)])[0]], 1);
  }
  // Dinh dau gan head/neck, dinh chan L gan xuong chan L.
  assert.ok(['head', 'neck'].includes(Object.keys(r.weights['0'])[0]), 'dinh dau gan head/neck');
  assert.ok(['upperLeg_L', 'lowerLeg_L', 'foot_L'].includes(Object.keys(r.weights['37'])[0]), 'dinh chan L gan xuong chan L');
  assert.ok(['upperLeg_R', 'lowerLeg_R', 'foot_R'].includes(Object.keys(r.weights['47'])[0]), 'dinh chan R gan xuong chan R');
  assertNormalized(r.weights, VERTEX_COUNT, 'closest');
});

check('bind 2 distance: gan du 57/57, trung binh > 1 influence, chuan hoa', () => {
  const r = bindDistanceWeighted(fixtureMesh(), fixtureSkeleton());
  assert.equal(r.method, 'distance');
  assert.equal(r.boundVertices, VERTEX_COUNT);
  assert.equal(r.unboundVertices, 0);
  assert.ok(r.meanInfluences > 1, `meanInfluences ${r.meanInfluences} > 1`);
  assert.ok(r.meanInfluences <= 4, 'meanInfluences <= 4');
  assertNormalized(r.weights, VERTEX_COUNT, 'distance');
  // Dinh giua than co weight ca spine lan hips.
  const torsoEntry = r.weights['15'];
  assert.ok(Object.keys(torsoEntry).length >= 2, 'dinh than co >= 2 xuong');
});

check('bind 3 heat: gan du 57/57, muot hon gieo ban dau, co thoi gian', () => {
  const r = bindHeatDiffusion(fixtureMesh(), fixtureSkeleton(), { iterations: 20, diffusion: 0.5 });
  assert.equal(r.method, 'heat');
  assert.equal(r.boundVertices, VERTEX_COUNT);
  assert.equal(r.unboundVertices, 0);
  assert.ok(r.timeMs >= 0);
  assert.equal(r.iterations, 20);
  assert.ok(r.smoothnessAfter < r.smoothnessBefore,
    `do muot sau ${r.smoothnessAfter} < truoc ${r.smoothnessBefore}`);
  assert.ok(r.smoothnessImprovementPct > 0, `cai thien muot ${r.smoothnessImprovementPct}% > 0`);
  assertNormalized(r.weights, VERTEX_COUNT, 'heat');
  // Heat muot hon closest tren cung mesh (chenh dinh ke nho hon).
  const closest = bindClosestBone(fixtureMesh(), fixtureSkeleton());
  const adj = buildAdjacency(fixtureMesh());
  const deltaClosest = meanNeighborWeightDelta(closest.weights, adj);
  assert.ok(r.smoothnessAfter < deltaClosest,
    `heat ${r.smoothnessAfter} muot hon closest ${deltaClosest}`);
});

check('bind 4 zones: gan du 57/57, dinh dau chi gan xuong vung dau, du perZone', () => {
  const r = bindBodyPartZones(fixtureMesh(), fixtureSkeleton());
  assert.equal(r.method, 'zones');
  assert.equal(r.boundVertices, VERTEX_COUNT);
  assert.equal(r.unboundVertices, 0);
  assertNormalized(r.weights, VERTEX_COUNT, 'zones');
  for (let vi = 0; vi < HEAD_VERTS; vi++) {
    const bones = Object.keys(r.weights[String(vi)]);
    assert.ok(bones.every((b) => ['head', 'neck'].includes(b)), `dinh dau ${vi} chi gan head/neck, nhan ${bones}`);
  }
  const totalZoneVerts = Object.values(r.perZone).reduce((s, z) => s + z.vertices, 0);
  assert.equal(totalZoneVerts, VERTEX_COUNT);
  assert.equal(r.perZone.head.vertices, 10); // 9 dinh dau + 1 dinh co (y=1.48 >= neckY)
  assert.equal(r.perZone.leg_L.vertices, 10);
  assert.equal(r.perZone.leg_R.vertices, 10);
  assert.equal(r.perZone.arm_L.vertices, 6);
  assert.equal(r.perZone.arm_R.vertices, 6);
  assert.ok(r.perZone.head.bound > 0 && r.perZone.torso.bound > 0);
});

check('bind 5 manual: gan dung dinh + xuong da chon, weight chia theo opts', () => {
  const mesh = fixtureMesh();
  const r = bindManual(mesh, fixtureSkeleton(), [0, 1, 2], ['head', 'neck'], { weights: { head: 0.7, neck: 0.3 } });
  assert.equal(r.method, 'manual');
  assert.equal(r.selectedVertices, 3);
  assert.deepEqual(r.selectedBones, ['head', 'neck']);
  for (const vi of [0, 1, 2]) {
    approx(r.weights[String(vi)].head, 0.7, 1e-6, 'manual head 0.7');
    approx(r.weights[String(vi)].neck, 0.3, 1e-6, 'manual neck 0.3');
  }
  // Dinh khong chon khong co weight.
  assert.equal(r.weights['10'], undefined);
  assert.equal(r.boundVertices, 3);
  // Chia deu khi khong truyen weights.
  const even = bindManual(mesh, fixtureSkeleton(), [3], ['head', 'neck']);
  approx(even.weights['3'].head, 0.5, 1e-6, 'manual chia deu 0.5');
  // Xuong khong co / dinh ngoai mesh thi throw ro.
  assert.throws(() => bindManual(mesh, fixtureSkeleton(), [0], ['khong-co']), /không có xương/);
  assert.throws(() => bindManual(mesh, fixtureSkeleton(), [999], ['head']), /ngoài mesh/);
  assert.throws(() => bindManual(mesh, fixtureSkeleton(), [], ['head']), /không rỗng/);
});

check('bind 6 batch: 2 mesh cung luc, tong dinh + thoi gian tung mesh', () => {
  const m1 = fixtureMesh();
  const m2 = fixtureMesh();
  m2.name = 'humanoid2';
  m2.positions = m2.positions.map((p) => [p[0] + 2, p[1], p[2]]); // dich sang ben
  const r = bindBatch([m1, m2], fixtureSkeleton(), { method: 'distance' });
  assert.equal(r.method, 'distance');
  assert.equal(r.meshCount, 2);
  assert.equal(r.totalVertices, VERTEX_COUNT * 2);
  assert.equal(r.totalBoundVertices, VERTEX_COUNT * 2);
  assert.equal(r.totalUnboundVertices, 0);
  assert.equal(r.results.length, 2);
  assert.equal(r.results[0].name, 'humanoid');
  assert.equal(r.results[1].name, 'humanoid2');
  assert.ok(r.results.every((x) => x.timeMs >= 0));
  assert.ok(r.timeMs >= 0);
  // Dispatcher bind() + method la thi throw.
  assert.equal(bind(fixtureMesh(), fixtureSkeleton(), 'closest').method, 'closest');
  assert.throws(() => bindBatch([m1], fixtureSkeleton(), { method: 'sai' }), /closest, distance, heat, zones/);
  assert.throws(() => bind(fixtureMesh(), fixtureSkeleton(), 'sai'), /closest, distance, heat, zones/);
});

// --- Quan ly bind ------------------------------------------------------------
check('unbind: go mesh khoi skeleton, giu nguyen tu the (lech 0)', () => {
  const mesh = fixtureMesh();
  const bound = bindDistanceWeighted(mesh, fixtureSkeleton());
  const r = unbind(mesh, bound.weights);
  assert.deepEqual(r.weights, {});
  assert.equal(r.boundVertices, 0);
  assert.equal(r.unboundVertices, VERTEX_COUNT);
  assert.equal(r.removedVertices, VERTEX_COUNT);
  assert.equal(r.poseDeviationMm, 0);
  assert.equal(r.poseKept, true);
  assert.deepEqual(r.poseAfter, mesh.positions);
  assert.deepEqual(r.poseBefore, mesh.positions);
});

check('rebind: gan lai cung cach thi 0 dinh doi; doi cach thi co dinh doi + do sai so', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const first = bindClosestBone(mesh, skel);
  const same = rebind(mesh, skel, first.weights, { method: 'closest' });
  assert.equal(same.changedVertices, 0);
  assert.equal(same.meanWeightDiff, 0);
  assert.equal(same.maxWeightDiff, 0);
  assert.equal(same.boundVertices, VERTEX_COUNT);
  const changed = rebind(mesh, skel, first.weights, { method: 'distance' });
  assert.ok(changed.changedVertices > 0, 'doi cach bind thi co dinh doi weight');
  assert.ok(changed.maxWeightDiff > 0);
  assert.ok(changed.meanWeightDiff > 0);
});

check('bind pose: chup/khoi phuc lech = 0; doi mesh thi so lech do dung', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const pose = captureBindPose(mesh, skel);
  assert.equal(pose.format, 'riga-bind-pose');
  assert.equal(pose.version, 1);
  assert.equal(pose.vertexCount, VERTEX_COUNT);
  assert.equal(pose.bones.length, 16);
  assert.equal(JSON.parse(JSON.stringify(pose)).format, 'riga-bind-pose', 'bind pose la JSON thuan');
  // Doi vi tri mesh + dich xuong head roi khoi phuc.
  const movedMesh = { ...mesh, positions: mesh.positions.map((p, i) => (i === 0 ? [p[0] + 0.01, p[1], p[2]] : [...p])) };
  const movedSkel = JSON.parse(JSON.stringify(skel));
  movedSkel.bones.find((b) => b.name === 'head').pos = [0.05, 1.55, 0];
  const cmp = compareBindPoseVsCurrent(pose, movedMesh.positions);
  assert.equal(cmp.vertexCount, VERTEX_COUNT);
  approx(cmp.maxMm, 10, 1e-6, 'dinh 0 lech 10 mm');
  assert.equal(cmp.changedVertices, 1);
  assert.equal(cmp.unchangedVertices, VERTEX_COUNT - 1);
  const restored = restoreBindPose(pose, movedMesh, movedSkel);
  assert.equal(restored.maxVertexDeviationMm, 0, 'lech dinh sau khoi phuc = 0');
  assert.equal(restored.maxBoneDeviationMm, 0, 'lech xuong sau khoi phuc = 0');
  approx(restored.maxBoneDeviationBeforeMm, 50, 1e-6, 'truoc khoi phuc xuong head lech 50 mm');
  assert.deepEqual(restored.mesh.positions, mesh.positions);
  assert.deepEqual(restored.skeleton.bones.find((b) => b.name === 'head').pos, [0, 1.55, 0]);
  assert.equal(restored.restoredVertices, VERTEX_COUNT);
  assert.equal(restored.restoredBones, 16);
  // Mesh khac so dinh thi throw ro.
  const shortMesh = { positions: mesh.positions.slice(0, 10) };
  assert.throws(() => restoreBindPose(pose, shortMesh, skel), /không khớp/);
});

check('doi bind pose: dich xuong thi bao dung xuong doi + do dich mm', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const oldPose = captureBindPose(mesh, skel);
  const newSkel = JSON.parse(JSON.stringify(skel));
  newSkel.bones.find((b) => b.name === 'head').pos = [0, 1.6, 0]; // dich 50 mm
  newSkel.bones.push({ name: 'tail', parent: 'hips', pos: [0, 1.0, -0.2], rollDeg: 0, lengthM: 0.3, role: 'bone', deform: false });
  const r = changeBindPose(oldPose, mesh, newSkel);
  assert.equal(r.changedBones.length, 1);
  assert.equal(r.changedBones[0].bone, 'head');
  approx(r.changedBones[0].headShiftMm, 50, 1e-6, 'head dich 50 mm');
  assert.deepEqual(r.addedBones, ['tail']);
  assert.deepEqual(r.removedBones, []);
  assert.equal(r.vertexCountChanged, false);
  assert.equal(r.newBindPose.bones.length, 17);
});

// --- Chat luong sau gan -------------------------------------------------------
check('deformTest90: closest thi stretch = 0; distance thi stretch do duoc', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const closest = bindClosestBone(mesh, skel);
  const t1 = deformTest90(mesh, skel, closest.weights);
  assert.equal(t1.angleDeg, 90);
  assert.ok(t1.affectedVertices > 0);
  assert.equal(t1.stretchedCount, 0, 'closest: moi dinh 1 xuong -> stretch 0');
  assert.equal(t1.maxStretchMm, 0);
  const dist = bindDistanceWeighted(mesh, skel);
  const t2 = deformTest90(mesh, skel, dist.weights);
  assert.ok(t2.maxStretchMm >= 0);
  assert.ok(t2.maxDisplacementMm > 0, 'xoay 90 do thi dinh dich chuyen');
  assert.ok(typeof t2.testBone === 'string' && t2.testBone.length > 0);
  // Xoay xuong chi dinh thi testBone dung ten do.
  const t3 = deformTest90(mesh, skel, dist.weights, { testBone: 'upperArm_L' });
  assert.equal(t3.testBone, 'upperArm_L');
  assert.throws(() => deformTest90(mesh, skel, dist.weights, { testBone: 'khong-co' }), /không có xương/);
  assert.throws(() => deformTest90(mesh, skel, {}), /weights rỗng/);
});

check('auditBind: rig tot 0 van de; weights rong thi unbound het', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const good = bindClosestBone(mesh, skel);
  const a = auditBind(mesh, skel, good.weights);
  assert.equal(a.unboundCount, 0);
  assert.equal(a.farBoneCount, 0);
  assert.equal(a.overInfluencedCount, 0);
  assert.equal(a.unnormalizedCount, 0);
  assert.equal(a.issueCount, 0);
  assert.ok(a.deformTest !== null);
  // Xuong deform khong co dinh: bo het weight tay L.
  const broken = JSON.parse(JSON.stringify(good.weights));
  for (const vi of Object.keys(broken)) {
    for (const b of Object.keys(broken[vi])) {
      if (b.endsWith('_L') && b.includes('Arm')) delete broken[vi][b];
    }
    if (Object.keys(broken[vi]).length === 0) delete broken[vi];
  }
  const a2 = auditBind(mesh, skel, broken);
  assert.ok(a2.unboundCount > 0, 'co dinh mat weight tay L');
  assert.ok(a2.bonesWithoutWeights.includes('upperArm_L') || a2.bonesWithoutWeights.includes('lowerArm_L'));
  const empty = auditBind(mesh, skel, {});
  assert.equal(empty.unboundCount, VERTEX_COUNT);
  assert.equal(empty.deformTest, null);
});

check('bang diem vung: rig tot diem cao (>=80 moi vung), rig loi diem 0', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const good = bindClosestBone(mesh, skel);
  const q = bindQualityByRegion(mesh, skel, good.weights);
  assert.equal(q.regions.length, 6);
  for (const r of q.regions) {
    assert.ok(r.score !== null && r.score >= 80, `vung ${r.region} diem ${r.score} >= 80`);
    assert.ok(r.vertexCount > 0);
  }
  assert.ok(q.overall >= 80, `diem tong ${q.overall} >= 80`);
  assert.ok(q.smoothness >= 0);
  const broken = bindQualityByRegion(mesh, skel, {});
  assert.equal(broken.overall, 0, 'rig chua gan: diem tong 0');
  assert.ok(broken.regions.every((r) => r.score === 0));
  assert.ok(broken.regions.find((r) => r.region === 'leg_L').reasons[0].includes('không gắn xương'));
  // Vung khong co dinh thi score null (mesh chi co than).
  const torsoOnly = { name: 'torso-only', positions: mesh.positions.slice(10, 25), indices: [] };
  const q2 = bindQualityByRegion(torsoOnly, skel, bindClosestBone(torsoOnly, skel).weights);
  assert.equal(q2.regions.find((r) => r.region === 'head').score, null);
  assert.match(q2.regions.find((r) => r.region === 'head').reasons[0], /không có đỉnh/);
});

check('rebindErrorRegion: go weight chan L roi bind lai, diem vung tang', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const good = bindClosestBone(mesh, skel);
  const broken = JSON.parse(JSON.stringify(good.weights));
  // Go weight 10 dinh chan L (index 37..46).
  for (let vi = 37; vi <= 46; vi++) delete broken[String(vi)];
  const before = bindQualityByRegion(mesh, skel, broken);
  assert.equal(before.regions.find((r) => r.region === 'leg_L').score, 0);
  const r = rebindErrorRegion(mesh, skel, broken, 'leg_L');
  assert.equal(r.region, 'leg_L');
  assert.equal(r.fixedCount, 10);
  assert.equal(r.beforeScore, 0);
  assert.ok(r.afterScore > r.beforeScore, `diem sau ${r.afterScore} > truoc ${r.beforeScore}`);
  assert.equal(r.improved, true);
  assert.ok(r.timeMs >= 0);
  assert.equal(r.weights['37'] !== undefined, true, 'dinh loi duoc gan lai');
  // Vung khong co loi thi fixedCount 0, improved false.
  const clean = rebindErrorRegion(mesh, skel, good.weights, 'leg_L');
  assert.equal(clean.fixedCount, 0);
  assert.equal(clean.improved, false);
  assert.throws(() => rebindErrorRegion(mesh, skel, broken, 'bung'), /một trong/);
});

// --- Gan tung phan ------------------------------------------------------------
check('gan tung phan: bindPart dau/chan + bindParts du 8 phan + thoi gian tung phan', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const head = bindPart(mesh, skel, 'head');
  assert.equal(head.part, 'head');
  assert.equal(head.vertexCount, 10); // 9 dinh dau + 1 dinh co (y=1.48 >= neckY)
  assert.equal(head.boundVertices, 10);
  assert.ok(head.timeMs >= 0);
  assert.deepEqual([...head.bones].sort(), ['head', 'neck']);
  assert.ok(Object.keys(head.weights).every((vi) => Number(vi) <= 9), 'chi dinh dau/co co weight');
  const legL = bindPart(mesh, skel, 'leg_L');
  assert.equal(legL.vertexCount, 10);
  assert.equal(legL.boundVertices, 10);
  // Hair can partVertices; khong truyen thi throw ro. Toc khong co xuong
  // rieng nen fallback ve xuong dau (head/neck).
  assert.throws(() => bindPart(mesh, skel, 'hair'), /partVertices/);
  const hair = bindPart(mesh, skel, 'hair', { partVertices: HAIR_VERTS });
  assert.equal(hair.vertexCount, HAIR_VERTS.length);
  assert.equal(hair.boundVertices, HAIR_VERTS.length);
  assert.equal(hair.fallbackUsed, 'head');
  assert.deepEqual([...hair.bones].sort(), ['head', 'neck']);
  // Ao cung fallback ve xuong than (hips/spine).
  assert.throws(() => bindPart(mesh, skel, 'cloth'), /partVertices/);
  const cloth = bindPart(mesh, skel, 'cloth', { partVertices: [10, 11, 12, 13, 14, 15] });
  assert.equal(cloth.vertexCount, 6);
  assert.equal(cloth.boundVertices, 6);
  assert.equal(cloth.fallbackUsed, 'torso');
  assert.deepEqual([...cloth.bones].sort(), ['hips', 'spine']);
  assert.throws(() => bindPart(mesh, skel, 'bung'), /một trong/);
  // bindParts: du 8 phan, tong gan du 57 dinh (toc trung dinh dau, ao trung
  // dinh than nen tong dinh co weight = 57).
  const all = bindParts(mesh, skel, undefined, { partVerticesByPart: { hair: HAIR_VERTS, cloth: [10, 11, 12, 13, 14, 15] } });
  assert.equal(all.parts.length, 8);
  assert.ok(all.parts.every((p) => p.timeMs >= 0 && p.enabled === true));
  assert.ok(all.totalTimeMs >= 0);
  const boundCount = Object.keys(all.weights).length;
  assert.equal(boundCount, VERTEX_COUNT, 'bindParts gan du 57 dinh');
  assert.deepEqual(partBonesOf(skel, 'head').sort(), ['head', 'neck']);
  assert.deepEqual(partBonesOf(skel, 'arm_R').sort(), ['hand_R', 'lowerArm_R', 'upperArm_R']);
  assert.equal(partOfVertex([0, 1.65, 0], zoneLandmarks(skel)), 'head');
});

// --- Bat/tat phan ---------------------------------------------------------------
check('bat/tat phan: tat arm_L thi mat weight tay L; bat lai thi co lai', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const perPart = {};
  for (const part of ['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R']) {
    perPart[part] = bindPart(mesh, skel, part).weights;
  }
  const all = setPartEnabled(perPart, 'arm_L', true);
  assert.ok(all.enabledParts.includes('arm_L'));
  const hasArmL = (weights) => Object.values(weights).some((e) => Object.keys(e).some((b) => b === 'upperArm_L' || b === 'lowerArm_L' || b === 'hand_L'));
  assert.equal(hasArmL(all.weights), true);
  const off = setPartEnabled(perPart, 'arm_L', false);
  assert.equal(off.enabledParts.includes('arm_L'), false);
  assert.ok(off.disabledParts.includes('arm_L'));
  assert.equal(hasArmL(off.weights), false, 'tat arm_L thi khong con weight tay L');
  const on = setPartEnabled(perPart, 'arm_L', true);
  assert.equal(hasArmL(on.weights), true, 'bat lai thi co weight tay L');
  assert.throws(() => setPartEnabled(perPart, 'bung', false), /một trong/);
});

// --- Hien thi -------------------------------------------------------------------
check('heatmap: mau tung dinh theo weight xuong chon (0 xanh, 1 do)', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const bound = bindClosestBone(mesh, skel);
  const hm = boneInfluenceHeatmap(mesh, bound.weights, 'head');
  assert.equal(hm.boneName, 'head');
  assert.equal(hm.colors.length, VERTEX_COUNT);
  assert.ok(hm.maxWeight <= 1 && hm.minWeight >= 0);
  assert.ok(hm.affectedVertices > 0);
  // Dinh gan 100% head thi do [255,0,0]; dinh khong gan head thi xanh [0,80,255].
  const headVert = Object.keys(bound.weights).find((vi) => bound.weights[vi].head === 1);
  assert.ok(headVert !== undefined, 'co dinh gan 100% head');
  assert.deepEqual(hm.colors[Number(headVert)], [255, 0, 0]);
  const otherVert = Object.keys(bound.weights).find((vi) => !bound.weights[vi].head);
  assert.deepEqual(hm.colors[Number(otherVert)], [0, 80, 255]);
  assert.deepEqual(weightToColor(0), [0, 80, 255]);
  assert.deepEqual(weightToColor(1), [255, 0, 0]);
  assert.deepEqual(weightToColor(0.5), [255, 255, 0]);
  assert.throws(() => boneInfluenceHeatmap(mesh, bound.weights, ''), /không rỗng/);
});

check('canh bao: mesh chua gan -> NOT_BOUND; rig tot -> BIND_OK; rig loi co error', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const none = bindWarnings(mesh, skel, {});
  assert.equal(none.length, 1);
  assert.equal(none[0].code, 'NOT_BOUND');
  assert.equal(none[0].level, 'error');
  assert.equal(none[0].vertices.length, VERTEX_COUNT);
  const good = bindWarnings(mesh, skel, bindClosestBone(mesh, skel).weights);
  assert.equal(good.length, 1);
  assert.equal(good[0].code, 'BIND_OK');
  assert.equal(good[0].level, 'info');
  const broken = JSON.parse(JSON.stringify(bindClosestBone(mesh, skel).weights));
  for (let vi = 37; vi <= 46; vi++) delete broken[String(vi)];
  const warns = bindWarnings(mesh, skel, broken);
  assert.ok(warns.some((w) => w.code === 'UNBOUND_VERTICES' && w.level === 'error'));
  assert.ok(warns.some((w) => w.code === 'BONE_WITHOUT_WEIGHTS'));
  const bound = isMeshBound(mesh, {});
  assert.equal(bound.bound, false);
  assert.equal(bound.unboundVertices, VERTEX_COUNT);
  assert.equal(isMeshBound(mesh, bindClosestBone(mesh, skel).weights).bound, true);
});

check('khong mutate: input mesh/skeleton/weights giu nguyen sau moi ham', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const meshSnap = JSON.stringify(mesh);
  const skelSnap = JSON.stringify(skel);
  const w = bindDistanceWeighted(mesh, skel).weights;
  const wSnap = JSON.stringify(w);
  bindClosestBone(mesh, skel);
  bindHeatDiffusion(mesh, skel);
  bindBodyPartZones(mesh, skel);
  bindPart(mesh, skel, 'head');
  bindParts(mesh, skel, ['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'hair'], { partVerticesByPart: { hair: [4, 5, 6, 8] } });
  unbind(mesh, w);
  rebind(mesh, skel, w);
  captureBindPose(mesh, skel);
  auditBind(mesh, skel, w);
  bindQualityByRegion(mesh, skel, w);
  rebindErrorRegion(mesh, skel, w, 'leg_L');
  boneInfluenceHeatmap(mesh, w, 'head');
  bindWarnings(mesh, skel, w);
  assert.equal(JSON.stringify(mesh), meshSnap);
  assert.equal(JSON.stringify(skel), skelSnap);
  assert.equal(JSON.stringify(w), wSnap);
});

// ===========================================================================
console.log('');
console.log(`TEST 96-skin-bind: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
