// tests/test-97-skin-transfer.mjs — RIGA 2.4 SKINNING NANG CAP (module 97)
// Node-only, khong browser, khong three. Chay: node tests/test-97-skin-transfer.mjs
// Exit 1 khi co FAIL. Do that: transfer mesh->mesh (sai so weight mean/max,
// dinh khong khop khi mesh xa), transfer co loc xuong, copy giua 2 rig cung
// ti le (mat weight khi thieu xuong), save/load round-trip khop 100%,
// apply skinning da luu vao rig moi (sai so sau khi gan), compareWeights.
import assert from 'node:assert/strict';

import {
  SKINNING_FILE_FORMAT, SKINNING_FILE_VERSION,
  transferSkinning, transferSkinningByBone,
  copySkinningBetweenRigs,
  saveSkinning, validateSavedSkinning, loadSkinning,
  serializeSkinning, parseSkinning, skinningRoundTrip,
  applySavedSkinning, compareWeights,
} from '../js/riga2/97-skin-transfer.js';
import { bindClosestBone, bindDistanceWeighted } from '../js/riga2/96-skin-bind.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// --- Fixture (giong test-96, tu tao lai de file tu dung) ----------------------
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
  for (const y of [1.62, 1.68]) {
    for (const a of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      positions.push([0.09 * Math.cos(a), y, 0.09 * Math.sin(a)]);
    }
  }
  positions.push([0, 1.74, 0]);
  positions.push([0, 1.48, 0]);
  for (const y of [1.05, 1.15, 1.25, 1.35, 1.42]) {
    for (const x of [-0.12, 0, 0.12]) positions.push([x, y, 0]);
  }
  for (let i = 0; i < 6; i++) positions.push([-0.22 - i * 0.1, 1.4, 0]);
  for (let i = 0; i < 6; i++) positions.push([0.22 + i * 0.1, 1.4, 0]);
  for (let i = 0; i < 10; i++) positions.push([-0.1, 0.95 - i * 0.1, 0]);
  for (let i = 0; i < 10; i++) positions.push([0.1, 0.95 - i * 0.1, 0]);
  const indices = [];
  for (let i = 0; i + 2 < positions.length; i++) indices.push(i, i + 1, i + 2);
  return { name: 'humanoid', positions, indices };
}

const VERTEX_COUNT = 57;

function weightSum(weights, vi) {
  return Object.values(weights[String(vi)] || {}).reduce((s, w) => s + w, 0);
}

// --- Meta ---------------------------------------------------------------------
check('meta: format/version file skinning', () => {
  assert.equal(SKINNING_FILE_FORMAT, 'riga-skinning');
  assert.equal(SKINNING_FILE_VERSION, 1);
});

// --- Transfer mesh -> mesh ------------------------------------------------------
check('transfer k=1: mesh giong nhau thi sai so = 0, transfer du 57 dinh', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  const srcWeights = bindDistanceWeighted(src, skel).weights;
  const dst = fixtureMesh();
  dst.positions = dst.positions.map((p) => [p[0] + 0.001, p[1], p[2]]); // lech 1 mm
  const r = transferSkinning(src, srcWeights, dst, { neighbors: 1 });
  assert.equal(r.transferredVertices, VERTEX_COUNT);
  assert.equal(r.unmatchedCount, 0);
  assert.deepEqual(r.unmatchedVertices, []);
  assert.equal(r.meanAbsError, 0, 'k=1 copy y nguyen -> sai so 0');
  assert.equal(r.maxAbsError, 0);
  assert.ok(r.timeMs >= 0);
  assert.equal(r.sourceVertexCount, VERTEX_COUNT);
  assert.equal(r.targetVertexCount, VERTEX_COUNT);
  // Weight transfer xong van chuan hoa ve 1.
  for (let vi = 0; vi < VERTEX_COUNT; vi++) approx(weightSum(r.weights, vi), 1, 0.001, `tong weight dinh ${vi}`);
  // Weight dinh dich = weight dinh nguon gan nhat.
  assert.deepEqual(r.weights['0'], srcWeights['0']);
});

check('transfer k=3: tron 3 dinh gan nhat thi sai so nho (> 0, < 0.2 mean)', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  const srcWeights = bindDistanceWeighted(src, skel).weights;
  const dst = fixtureMesh();
  const r = transferSkinning(src, srcWeights, dst, { neighbors: 3 });
  assert.equal(r.transferredVertices, VERTEX_COUNT);
  assert.equal(r.unmatchedCount, 0);
  assert.ok(r.meanAbsError > 0, 'tron k=3 thi sai so > 0 so voi chuan k=1');
  assert.ok(r.meanAbsError < 0.2, `meanAbsError ${r.meanAbsError} < 0.2`);
  assert.ok(r.maxAbsError < 1, `maxAbsError ${r.maxAbsError} < 1`);
  // Dinh giua vung dong nhat (it tron lan) thi sai so nho hon dinh bien.
  // Kiem tra tong quat: sai so trung binh nho hon sai so lon nhat.
  assert.ok(r.meanAbsError <= r.maxAbsError);
});

check('transfer: mesh dich xa qua thi dinh khong khop (unmatched het)', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  const srcWeights = bindClosestBone(src, skel).weights;
  const far = fixtureMesh();
  far.positions = far.positions.map((p) => [p[0] + 2, p[1], p[2]]); // dich 2 m
  const r = transferSkinning(src, srcWeights, far, { maxDistanceM: 0.05 });
  assert.equal(r.transferredVertices, 0);
  assert.equal(r.unmatchedCount, VERTEX_COUNT);
  assert.deepEqual(r.weights, {});
  // Tang nguong len 2.5 m thi khop lai duoc.
  const r2 = transferSkinning(src, srcWeights, far, { maxDistanceM: 2.5 });
  assert.equal(r2.transferredVertices, VERTEX_COUNT);
  assert.equal(r2.unmatchedCount, 0);
  // Tham so sai thi throw ro.
  assert.throws(() => transferSkinning(src, srcWeights, far, { neighbors: 0 }), /neighbors/);
  assert.throws(() => transferSkinning(src, srcWeights, far, { maxDistanceM: 0 }), /maxDistanceM/);
  assert.throws(() => transferSkinning(src, { 999: { head: 1 } }, far), /ngoài mesh/);
});

check('transfer co loc xuong: rig dich thieu hand_L thi bo weight do + do mat mat', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  // Dung distance-weighted de hand_L that su co weight (closest thi dinh
  // cuoi tay ve lowerArm_L, hand_L khong co dinh nao).
  const srcWeights = bindDistanceWeighted(src, skel).weights;
  assert.ok(Object.values(srcWeights).some((e) => 'hand_L' in e), 'fixture: hand_L co weight');
  const dst = fixtureMesh();
  const smallSkel = JSON.parse(JSON.stringify(skel));
  smallSkel.bones = smallSkel.bones.filter((b) => b.name !== 'hand_L');
  const r = transferSkinningByBone(src, srcWeights, dst, smallSkel);
  assert.equal(r.transferredVertices, VERTEX_COUNT);
  assert.ok(r.droppedBones.includes('hand_L'), 'bo xuong hand_L');
  assert.ok(r.meanLoss > 0, `mat weight trung binh ${r.meanLoss} > 0`);
  assert.ok(r.maxLoss > 0);
  assert.ok(!r.allowedBones.includes('hand_L'));
  assert.ok(r.allowedBones.includes('hand_R'));
  // Weight con lai khong chua hand_L.
  assert.ok(Object.values(r.weights).every((e) => !('hand_L' in e)));
  // Rig dich du xuong thi mat mat = 0.
  const full = transferSkinningByBone(src, srcWeights, dst, skel);
  assert.equal(full.meanLoss, 0);
  assert.deepEqual(full.droppedBones, []);
});

// --- Copy giua 2 rig ------------------------------------------------------------
check('copy giua 2 rig giong nhau: mat mat 0, weight khop 100%', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  const srcWeights = bindDistanceWeighted(src, skel).weights;
  const r = copySkinningBetweenRigs(srcWeights, skel, JSON.parse(JSON.stringify(skel)));
  assert.equal(r.meanLoss, 0);
  assert.equal(r.maxLoss, 0);
  assert.equal(r.lossRatio, 0);
  assert.deepEqual(r.missingBones, []);
  assert.equal(r.copiedVertices, VERTEX_COUNT);
  assert.deepEqual(r.weights, srcWeights);
  const expectedBones = new Set(Object.values(srcWeights).flatMap((e) => Object.keys(e)));
  assert.equal(r.mappedBones.length, expectedBones.size, 'map du xuong co weight');
});

check('copy sang rig thieu xuong: mat weight do dung, map theo boneMap', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  const srcWeights = bindDistanceWeighted(src, skel).weights;
  assert.ok(Object.values(srcWeights).some((e) => 'hand_L' in e), 'fixture: hand_L co weight');
  assert.ok(Object.values(srcWeights).some((e) => 'hand_R' in e), 'fixture: hand_R co weight');
  const small = JSON.parse(JSON.stringify(skel));
  small.bones = small.bones.filter((b) => !['hand_L', 'hand_R'].includes(b.name));
  const r = copySkinningBetweenRigs(srcWeights, skel, small);
  assert.deepEqual([...r.missingBones].sort(), ['hand_L', 'hand_R']);
  assert.ok(r.meanLoss > 0, `meanLoss ${r.meanLoss} > 0`);
  assert.ok(r.lossRatio > 0 && r.lossRatio < 1, `lossRatio ${r.lossRatio} trong (0,1)`);
  assert.ok(Object.values(r.weights).every((e) => !('hand_L' in e) && !('hand_R' in e)));
  // boneMap: doi ten hand_L -> lowerArm_L thi khong mat weight do nua.
  const r2 = copySkinningBetweenRigs(srcWeights, skel, small, { boneMap: { hand_L: 'lowerArm_L', hand_R: 'lowerArm_R' } });
  assert.deepEqual(r2.missingBones, []);
  assert.equal(r2.meanLoss, 0);
  assert.ok(r2.mappedBones.some((m) => m.source === 'hand_L' && m.target === 'lowerArm_L'));
  assert.throws(() => copySkinningBetweenRigs(srcWeights, null, skel), /sourceSkeleton/);
  assert.throws(() => copySkinningBetweenRigs(srcWeights, skel, {}), /targetSkeleton/);
});

// --- Luu / tai ------------------------------------------------------------------
check('save/load round-trip: JSON di ve khop 100%, dung dinh dang', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const weights = bindDistanceWeighted(mesh, skel).weights;
  const saved = saveSkinning(mesh, skel, weights, { meta: { note: 'test' } });
  assert.equal(saved.format, 'riga-skinning');
  assert.equal(saved.version, 1);
  assert.equal(saved.meshName, 'humanoid');
  assert.equal(saved.vertexCount, VERTEX_COUNT);
  assert.equal(saved.boneNames.length, 16);
  assert.equal(saved.meta.boundVertices, VERTEX_COUNT);
  assert.equal(saved.meta.note, 'test');
  assert.equal(saved.positions.length, VERTEX_COUNT);
  const rt = skinningRoundTrip(saved);
  assert.equal(rt.ok, true);
  assert.equal(rt.equal, true);
  assert.deepEqual(rt.diffs, []);
  assert.ok(rt.jsonBytes > 0);
  const json = serializeSkinning(saved);
  const loaded = parseSkinning(json);
  assert.deepEqual(loaded, saved);
  assert.deepEqual(loadSkinning(saved), saved);
  // Khong luu positions khi includePositions=false.
  const noPos = saveSkinning(mesh, skel, weights, { includePositions: false });
  assert.equal(noPos.positions, undefined);
  assert.equal(skinningRoundTrip(noPos).ok, true);
});

check('validate/load: file loi thi bao ro tung truong', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const weights = bindClosestBone(mesh, skel).weights;
  const saved = saveSkinning(mesh, skel, weights);
  assert.equal(validateSavedSkinning(saved).ok, true);
  const badFormat = { ...saved, format: 'khac' };
  assert.equal(validateSavedSkinning(badFormat).ok, false);
  assert.match(validateSavedSkinning(badFormat).errors.join(' '), /format/);
  const badVersion = { ...saved, version: 99 };
  assert.match(validateSavedSkinning(badVersion).errors.join(' '), /version/);
  const badWeights = { ...saved, weights: { 0: { head: 2 } } };
  assert.equal(validateSavedSkinning(badWeights).ok, false);
  const badCount = { ...saved, vertexCount: 10 };
  assert.equal(validateSavedSkinning(badCount).ok, false);
  assert.equal(validateSavedSkinning(null).ok, false);
  assert.throws(() => loadSkinning(badFormat), /không hợp lệ/);
  assert.throws(() => parseSkinning('{khong-phai-json'), /JSON không hợp lệ/);
  assert.throws(() => parseSkinning(JSON.stringify(badVersion)), /không hợp lệ/);
});

// --- Apply skinning da luu vao rig moi -------------------------------------------
check('apply saved: rig giong nhau thi sai so 0, gan du dinh', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const weights = bindDistanceWeighted(mesh, skel).weights;
  const saved = saveSkinning(mesh, skel, weights);
  const r = applySavedSkinning(saved, fixtureMesh(), JSON.parse(JSON.stringify(skel)));
  assert.equal(r.appliedVertices, VERTEX_COUNT);
  assert.equal(r.meanLoss, 0);
  assert.equal(r.maxLoss, 0);
  assert.deepEqual(r.missingBones, []);
  assert.equal(r.shiftedCount, 0);
  const expectedBones = new Set(Object.values(weights).flatMap((e) => Object.keys(e)));
  assert.equal(r.appliedBones.length, expectedBones.size, 'ap dung du xuong co weight');
  assert.deepEqual(r.weights, weights);
});

check('apply saved: rig moi thieu xuong thi mat weight do dung + bao xuong thieu', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const weights = bindDistanceWeighted(mesh, skel).weights;
  assert.ok(Object.values(weights).some((e) => 'hand_L' in e), 'fixture: hand_L co weight');
  const saved = saveSkinning(mesh, skel, weights);
  const small = JSON.parse(JSON.stringify(skel));
  small.bones = small.bones.filter((b) => b.name !== 'hand_L');
  const r = applySavedSkinning(saved, fixtureMesh(), small);
  assert.deepEqual(r.missingBones, ['hand_L']);
  assert.ok(r.meanLoss > 0);
  assert.ok(r.maxLoss > 0);
  assert.ok(Object.values(r.weights).every((e) => !('hand_L' in e)));
  assert.ok(r.appliedVertices > 0, 'dinh mat het weight hand_L van con weight khac hoac bi loai');
  // Mesh dich vi tri qua nguong thi ghi shiftedVertices.
  const shifted = fixtureMesh();
  shifted.positions = shifted.positions.map((p, i) => (i === 0 ? [p[0] + 0.1, p[1], p[2]] : [...p]));
  const r2 = applySavedSkinning(saved, shifted, JSON.parse(JSON.stringify(skel)));
  assert.equal(r2.shiftedCount, 1);
  assert.equal(r2.shiftedVertices[0].vertex, 0);
  approx(r2.shiftedVertices[0].shiftMm, 100, 1e-6, 'dinh 0 lech 100 mm');
  // Mesh khac so dinh thi throw ro.
  const short = { positions: mesh.positions.slice(0, 10) };
  assert.throws(() => applySavedSkinning(saved, short, skel), /không khớp/);
});

// --- compareWeights ----------------------------------------------------------------
check('compareWeights: giong nhau thi 0; khac nhau thi do dung', () => {
  const mesh = fixtureMesh();
  const skel = fixtureSkeleton();
  const w1 = bindDistanceWeighted(mesh, skel).weights;
  const w2 = bindClosestBone(mesh, skel).weights;
  const same = compareWeights(w1, w1);
  assert.equal(same.meanAbsDiff, 0);
  assert.equal(same.maxAbsDiff, 0);
  assert.equal(same.changedVertices, 0);
  assert.equal(same.comparedVertices, VERTEX_COUNT);
  const diff = compareWeights(w1, w2);
  assert.ok(diff.meanAbsDiff > 0, '2 cach bind khac nhau thi sai so > 0');
  assert.ok(diff.maxAbsDiff > 0);
  assert.ok(diff.changedVertices > 0);
  assert.ok(diff.changedVertices <= VERTEX_COUNT);
  const empty = compareWeights({}, {});
  assert.equal(empty.comparedVertices, 0);
  assert.equal(empty.meanAbsDiff, 0);
});

check('khong mutate: input mesh/skeleton/weights giu nguyen', () => {
  const src = fixtureMesh();
  const skel = fixtureSkeleton();
  const srcWeights = bindDistanceWeighted(src, skel).weights;
  const srcSnap = JSON.stringify(src);
  const skelSnap = JSON.stringify(skel);
  const wSnap = JSON.stringify(srcWeights);
  const saved = saveSkinning(src, skel, srcWeights);
  const savedSnap = JSON.stringify(saved);
  transferSkinning(src, srcWeights, fixtureMesh());
  transferSkinningByBone(src, srcWeights, fixtureMesh(), skel);
  copySkinningBetweenRigs(srcWeights, skel, skel);
  applySavedSkinning(saved, fixtureMesh(), skel);
  compareWeights(srcWeights, srcWeights);
  assert.equal(JSON.stringify(src), srcSnap);
  assert.equal(JSON.stringify(skel), skelSnap);
  assert.equal(JSON.stringify(srcWeights), wSnap);
  assert.equal(JSON.stringify(saved), savedSnap);
});

// ===========================================================================
console.log('');
console.log(`TEST 97-skin-transfer: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
