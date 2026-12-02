// tests/test-80-weight-blend.mjs — RIGA 2.4 BLEND WEIGHT MỞ RỘNG (module 80)
// Node-only, không browser, không three. Chạy: node tests/test-80-weight-blend.mjs
// Exit 1 khi có FAIL. Đo thật: factor trộn, weight sau trộn, tổng weight = 1,
// số đỉnh đổi, số đỉnh trong vùng, sai số tổng weight — không chỉ "tồn tại".
import assert from 'node:assert/strict';

import { createWeightData } from '../js/riga2/28-weight-paint.js';
import {
  BLEND_MODES_80, BLEND_CURVES_80, JOINT_ZONES_80, resolveZoneBones,
  smoothstep01, evaluateCurve, applyCurve, factorForVertex,
  blendWeightsBetweenBones, blendWeightsMultiBone, blendPreview,
  measureBlend, blendZoneSummary,
} from '../js/riga2/80-weight-blend.js';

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

// Fixture: lưới 6x2 đỉnh (x -1..1, y 0/0.3), đối xứng qua x=0.
// Hàng 0: vertex 0..5 (x -1,-0.6,-0.2,0.2,0.6,1, y=0); hàng 1: 6..11 (y=0.3).
// Xương: upperArm_L/R + spine + lowerArm_L/R. Weight: trái upperArm_L 0.8 +
// spine 0.2, phải upperArm_R 0.8 + spine 0.2 (tổng mỗi đỉnh = 1).
function makeLimbData() {
  const positions = [];
  for (const y of [0, 0.3]) {
    for (const x of [-1, -0.6, -0.2, 0.2, 0.6, 1]) positions.push([x, y, 0]);
  }
  const indices = [];
  for (let i = 0; i < 5; i++) {
    indices.push(i, i + 1, i + 6, i + 1, i + 7, i + 6);
  }
  const bonePositions = {
    upperArm_L: [-0.7, 0.15, 0],
    upperArm_R: [0.7, 0.15, 0],
    spine: [0, 0.15, 0],
    lowerArm_L: [-1, 0.15, 0],
    lowerArm_R: [1, 0.15, 0],
  };
  const boneSegments = {
    upperArm_L: { head: [-0.4, 0.15, 0], tail: [-1, 0.15, 0] },
    upperArm_R: { head: [0.4, 0.15, 0], tail: [1, 0.15, 0] },
    spine: { head: [0, -0.1, 0], tail: [0, 0.4, 0] },
    lowerArm_L: { head: [-1, 0.15, 0], tail: [-1.3, 0.15, 0] },
    lowerArm_R: { head: [1, 0.15, 0], tail: [1.3, 0.15, 0] },
  };
  const weights = {};
  positions.forEach((p, vi) => {
    weights[String(vi)] = p[0] < 0
      ? { upperArm_L: 0.8, spine: 0.2 }
      : { upperArm_R: 0.8, spine: 0.2 };
  });
  return createWeightData(positions, bonePositions, { indices, boneSegments, weights });
}
const wOf = (data, vi, bone) => data.weights?.[String(vi)]?.[bone] ?? 0;
const sumOf = (data, vi) => Object.values(data.weights?.[String(vi)] || {}).reduce((s, v) => s + v, 0);

// ===========================================================================
// ĐƯỜNG CONG
// ===========================================================================
check('80 curve: smoothstep(0)=0, (0.5)=0.5, (1)=1; linear giữ nguyên', () => {
  approx(smoothstep01(0), 0, 1e-12, 'ss 0');
  approx(smoothstep01(0.5), 0.5, 1e-12, 'ss 0.5');
  approx(smoothstep01(1), 1, 1e-12, 'ss 1');
  approx(smoothstep01(0.25), 0.15625, 1e-12, 'ss 0.25');
  approx(applyCurve('linear', null, 0.25), 0.25, 1e-12, 'linear');
  approx(applyCurve('smoothstep', null, 0.25), 0.15625, 1e-12, 'ss qua applyCurve');
  assert.throws(() => applyCurve('nope', null, 0.5), /curve lạ/);
});
check('80 curve: điểm kiểm soát do user nhập — nội suy tuyến tính từng đoạn', () => {
  const pts = [[0, 0], [0.5, 0.2], [1, 1]];
  approx(evaluateCurve(pts, 0), 0, 1e-12, 't=0');
  approx(evaluateCurve(pts, 0.25), 0.1, 1e-12, 't=0.25 -> 0.1');
  approx(evaluateCurve(pts, 0.5), 0.2, 1e-12, 't=0.5');
  approx(evaluateCurve(pts, 0.75), 0.6, 1e-12, 't=0.75 -> 0.6');
  approx(evaluateCurve(pts, 1), 1, 1e-12, 't=1');
  approx(evaluateCurve(pts, -0.5), 0, 1e-12, 'ngoài biên trái kẹp 0');
  approx(evaluateCurve(pts, 2), 1, 1e-12, 'ngoài biên phải kẹp 1');
  assert.throws(() => evaluateCurve([[0, 0]], 0.5), /ít nhất 2 điểm/);
  assert.throws(() => evaluateCurve([[0, 0], [0, 0.5], [1, 1]], 0.5), /tăng dần/);
  assert.throws(() => evaluateCurve([[0, 'x'], [1, 1]], 0.5), /\[t, v\]/);
});
check('80 zone: JOINT_ZONES_80 đủ 7 vùng, resolveZoneBones suy _L/_R', () => {
  assert.deepEqual(Object.keys(JOINT_ZONES_80).sort(),
    ['ankle', 'elbow', 'hip', 'knee', 'neck', 'shoulder', 'wrist']);
  assert.deepEqual(resolveZoneBones('elbow', 'L'),
    { parentBone: 'upperArm_L', childBone: 'lowerArm_L', label: 'Khuỷu tay', side: 'L' });
  assert.deepEqual(resolveZoneBones('hip', 'R').parentBone, 'hips');
  assert.throws(() => resolveZoneBones('khongco'), /zone lạ/);
  assert.deepEqual(BLEND_MODES_80, ['distance', 'directional', 'zone']);
  assert.deepEqual(BLEND_CURVES_80, ['linear', 'smoothstep', 'curve']);
});

// ===========================================================================
// FACTOR TỪNG ĐỈNH
// ===========================================================================
check('80 factor distance: gần xương A factor nhỏ, giữa 2 xương ~0.556', () => {
  const d = makeLimbData();
  // Vertex 0 (-1,0,0): cách đoạn upperArm_L (y=0.15) 0.15 m, cách đoạn spine 1 m
  // -> f = 0.15/1.15 = 0.1304.
  const f0 = factorForVertex(d, 0, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear' });
  approx(f0.factor, 0.15 / 1.15, 1e-9, 'v0 gan xuong A');
  // Vertex 2 (-0.2,0,0): dA=0.25, dB=0.2 -> f=0.25/0.45=0.5556.
  const f2 = factorForVertex(d, 2, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear' });
  approx(f2.factor, 0.25 / 0.45, 1e-9, 'v2 giua');
  assert.equal(f2.inZone, true);
  // Curve smoothstep đổi factor: smoothstep(0.5556)=0.593.
  const f2s = factorForVertex(d, 2, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'smoothstep' });
  approx(f2s.factor, 0.5556 * 0.5556 * (3 - 2 * 0.5556), 1e-3, 'v2 smoothstep');
});
check('80 factor directional: neo 0 tại boneA, 1 tại boneB theo hướng', () => {
  const d = makeLimbData();
  const f0 = factorForVertex(d, 0, { boneA: 'upperArm_L', boneB: 'spine', mode: 'directional', curve: 'linear' });
  approx(f0.factor, 0, 1e-9, 'v0 sau boneA -> kep 0');
  const f2 = factorForVertex(d, 2, { boneA: 'upperArm_L', boneB: 'spine', mode: 'directional', curve: 'linear' });
  approx(f2.factor, 0.5 / 0.7, 1e-9, 'v2 = 0.714');
  // Direction tùy chỉnh: hướng +y, neo tại y=0 -> y=0.3.
  const fY = factorForVertex(d, 6, {
    boneA: 'upperArm_L', boneB: 'spine', mode: 'directional', curve: 'linear',
    direction: [0, 1, 0], anchorA: [-1, 0, 0], anchorB: [-1, 0.3, 0],
  });
  approx(fY.factor, 1, 1e-9, 'v6 y=0.3 -> 1');
  assert.throws(() => factorForVertex(d, 0, { boneA: 'upperArm_L', boneB: 'khongCo', mode: 'distance' }), /không đo được/);
  assert.throws(() => factorForVertex(d, 0, { boneA: 'upperArm_L', boneB: 'spine', mode: 'nope' }), /mode lạ/);
});
check('80 factor zone: trong vùng khuỷu f theo trục parent->child, ngoài vùng skip', () => {
  const d = makeLimbData();
  const f0 = factorForVertex(d, 0, { boneA: 'upperArm_L', boneB: 'lowerArm_L', mode: 'zone', radius: 0.35, curve: 'linear' });
  assert.equal(f0.inZone, true);
  approx(f0.factor, 1, 1e-9, 'v0 tai dau lowerArm -> f=1');
  const f1 = factorForVertex(d, 1, { boneA: 'upperArm_L', boneB: 'lowerArm_L', mode: 'zone', radius: 0.35, curve: 'linear' });
  assert.equal(f1.inZone, false, 'v1 (-0.6) ngoai vung r=0.35');
});

// ===========================================================================
// BLEND 2 XƯƠNG
// ===========================================================================
check('80 blend distance: v2 upperArm_L 0.8->0.4444, spine 0.2->0.5556, tổng=1', () => {
  const d = makeLimbData();
  const { data, report } = blendWeightsBetweenBones(d, {
    boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear', strength: 1,
  });
  approx(wOf(data, 2, 'upperArm_L'), 1 * (1 - 0.25 / 0.45), 1e-6, 'v2 wA');
  approx(wOf(data, 2, 'spine'), 1 * (0.25 / 0.45), 1e-6, 'v2 wB');
  approx(sumOf(data, 2), 1, 1e-6, 'v2 tong=1');
  // v0: f=0.15/1.15=0.1304 -> wA=0.8696, wB=0.1304 (không giữ nguyên 0.8).
  approx(wOf(data, 0, 'upperArm_L'), 1 * (1 - 0.15 / 1.15), 1e-6, 'v0 wA');
  approx(wOf(data, 0, 'spine'), 1 * (0.15 / 1.15), 1e-6, 'v0 wB');
  assert.equal(report.changedVertices > 0, true);
  assert.ok(report.maxSumError <= 1e-6, `maxSumError ${report.maxSumError}`);
  // Input không bị mutate.
  approx(wOf(d, 2, 'upperArm_L'), 0.8, 1e-9, 'input khong doi');
  console.log(`  (distance: changed=${report.changedVertices}/12, maxDelta=${report.maxDelta}, maxSumError=${report.maxSumError})`);
});
check('80 blend strength: strength=0 không đổi gì, 0.5 đi nửa đường', () => {
  const d = makeLimbData();
  const r0 = blendWeightsBetweenBones(d, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear', strength: 0 });
  assert.equal(r0.report.changedVertices, 0, 'strength 0 -> 0 dinh doi');
  const r5 = blendWeightsBetweenBones(d, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear', strength: 0.5 });
  // f0 = 0.2 (wB/total), f_target = 0.5556 -> f = 0.3778 -> wB = 0.3778.
  approx(wOf(r5.data, 2, 'spine'), 0.2 + (0.25 / 0.45 - 0.2) * 0.5, 1e-6, 'v2 strength 0.5');
  approx(sumOf(r5.data, 2), 1, 1e-6, 'tong=1');
});
check('80 blend zone khuỷu: chỉ 2 đỉnh x=-1 đổi sang lowerArm_L, còn lại nguyên', () => {
  const d = makeLimbData();
  const { data, report } = blendWeightsBetweenBones(d, {
    boneA: 'upperArm_L', boneB: 'lowerArm_L', mode: 'zone', radius: 0.35, curve: 'linear',
  });
  assert.equal(report.skippedVertices, 10, '10 dinh ngoai vung bi skip');
  assert.equal(report.changedVertices, 2, '2 dinh x=-1 doi');
  approx(wOf(data, 0, 'lowerArm_L'), 0.8, 1e-6, 'v0 lowerArm_L=0.8');
  approx(wOf(data, 0, 'upperArm_L'), 0, 1e-6, 'v0 upperArm_L=0');
  approx(wOf(data, 0, 'spine'), 0.2, 1e-6, 'v0 spine giu 0.2');
  approx(sumOf(data, 0), 1, 1e-6, 'v0 tong=1');
  approx(wOf(data, 1, 'upperArm_L'), 0.8, 1e-9, 'v1 khong doi');
  console.log(`  (zone khuỷu: changed=${report.changedVertices}, skipped=${report.skippedVertices})`);
});
check('80 blend directional + curve custom: điểm kiểm soát đổi hẳn factor', () => {
  const d = makeLimbData();
  const base = blendWeightsBetweenBones(d, {
    boneA: 'upperArm_L', boneB: 'spine', mode: 'directional', curve: 'linear',
  });
  const custom = blendWeightsBetweenBones(d, {
    boneA: 'upperArm_L', boneB: 'spine', mode: 'directional',
    curve: 'curve', controlPoints: [[0, 0], [0.5, 0.9], [1, 1]],
  });
  // v2 directional f=0.714 -> curve: đoạn [0.5,0.9]->[1,1]: 0.9+0.214*0.2/0.5=0.943.
  approx(wOf(custom.data, 2, 'spine'), 0.943, 0.01, 'v2 custom curve');
  assert.ok(Math.abs(wOf(custom.data, 2, 'spine') - wOf(base.data, 2, 'spine')) > 0.1, 'curve custom khac linear ro');
  assert.throws(() => blendWeightsBetweenBones(d, { boneA: 'spine', boneB: 'spine' }), /khác boneB/);
  assert.throws(() => blendWeightsBetweenBones(d, { boneA: 'spine', boneB: 'upperArm_L', mode: 'distance', locked: ['spine'] }), /bị khóa/);
});
check('80 blend multi-bone: 3 xương chia theo inverse-distance, tổng=1', () => {
  const d = makeLimbData();
  const { data, report } = blendWeightsMultiBone(d, { bones: ['upperArm_L', 'spine', 'upperArm_R'], power: 1 });
  // v0 (-1,0,0): score A=1/1.15, spine=1/2=0.5, R=1/(1+hypot(1.4,0.15)).
  const sA = 1 / 1.15;
  const sS = 0.5;
  const sR = 1 / (1 + Math.hypot(1.4, 0.15));
  const sSum = sA + sS + sR;
  approx(wOf(data, 0, 'upperArm_L'), sA / sSum, 1e-4, 'v0 wA');
  approx(wOf(data, 0, 'upperArm_R'), sR / sSum, 1e-4, 'v0 wR > 0');
  approx(sumOf(data, 0), 1, 1e-6, 'v0 tong=1');
  assert.ok(report.maxSumError <= 1e-6, `maxSumError ${report.maxSumError}`);
  assert.throws(() => blendWeightsMultiBone(d, { bones: ['spine'] }), /ít nhất 2 xương/);
  console.log(`  (multi-bone: changed=${report.changedVertices}/12, maxDelta=${report.maxDelta})`);
});

// ===========================================================================
// PREVIEW + ĐO
// ===========================================================================
check('80 preview: danh sách đỉnh + factor + màu xanh->đỏ theo factor', () => {
  const d = makeLimbData();
  const pv = blendPreview(d, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear' });
  assert.equal(pv.length, 12);
  assert.equal(pv[0].vertexIndex, 0);
  approx(pv[0].factor, 0.15 / 1.15, 1e-6, 'v0 factor 0.1304');
  approx(pv[0].color[0], 0.15 / 1.15, 1e-4, 'v0 do theo factor');
  approx(pv[0].color[2], 1 - 0.15 / 1.15, 1e-4, 'v0 xanh theo 1-factor');
  approx(pv[2].factor, 0.25 / 0.45, 1e-6, 'v2 factor');
  approx(pv[2].blendedWeightB, 0.25 / 0.45, 1e-6, 'v2 blended wB');
  assert.deepEqual(pv[2].position, [-0.2, 0, 0]);
  // Zone preview: ngoài vùng màu xám.
  const pvz = blendPreview(d, { boneA: 'upperArm_L', boneB: 'lowerArm_L', mode: 'zone', radius: 0.35, curve: 'linear' });
  assert.deepEqual(pvz[1].color, [0.5, 0.5, 0.5], 'v1 ngoai vung -> xam');
  assert.equal(pvz[1].inZone, false);
});
check('80 measureBlend + blendZoneSummary: đếm đỉnh đổi, vùng trộn đo được', () => {
  const d = makeLimbData();
  const { data } = blendWeightsBetweenBones(d, { boneA: 'upperArm_L', boneB: 'spine', mode: 'distance', curve: 'linear' });
  const m = measureBlend(d, data, { bones: ['upperArm_L', 'spine'] });
  assert.ok(m.changedVertices > 0, 'co dinh doi');
  assert.ok(m.maxDelta > 0.1, `maxDelta ${m.maxDelta}`);
  assert.ok(m.maxSumError <= 1e-6, `maxSumError ${m.maxSumError}`);
  const mSame = measureBlend(d, d);
  assert.equal(mSame.changedVertices, 0, 'so voi chinh no -> 0');
  assert.equal(mSame.maxDelta, 0);
  const zs = blendZoneSummary(d, { boneA: 'upperArm_L', boneB: 'lowerArm_L', mode: 'zone', radius: 0.35, curve: 'linear' });
  assert.equal(zs.inZoneVertices, 2, 'vung khuyu 2 dinh');
  approx(zs.meanFactor, 1, 1e-9, 'mean factor 1');
  assert.deepEqual(zs.vertexIndices, [0, 6]);
  console.log(`  (measureBlend: changed=${m.changedVertices}, maxDelta=${m.maxDelta}, maxSumError=${m.maxSumError})`);
});

// ===========================================================================
console.log('');
console.log(`TEST 80-weight-blend: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
