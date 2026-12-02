// tests/test-83-84-skin.mjs — RIGA 2.4 DA BLEND (module 83–84)
// Node-only, không browser, không three. Chạy: node tests/test-83-84-skin.mjs
// Exit 1 khi có FAIL. Đo thật: thể tích vùng khớp (cm³), tỉ lệ giữ thể
// tích, độ xẹp xuyên tâm (mm), hệ số bù bulge, góc xoắn từng đoạn (độ) —
// không chỉ "tồn tại". Có cả gập 90°/120° (khuỷu + gối) và đối chứng 0°.
import assert from 'node:assert/strict';

import {
  bindMeshToArmature, skinningMatrix, transformPoint,
} from '../js/riga2/29-skinning-dqs.js';
import {
  buildBendPoseMatrices, measureJointVolume, measureRadialCollapse,
  compareSkinning, compareBendAngles, skinCompareSummary,
} from '../js/riga2/83-skin-compare.js';
import {
  bulgeFactorForBend, collapseReportForBend, compensateJointVolume,
  measureVolumePreservation, measureTwistDistribution, measureSegmentTwist,
  createTwistChain, compareTwistModes,
} from '../js/riga2/84-volume-twist.js';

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

// Fixture: ống tay/chân 9 vòng × 8 đỉnh, bán kính 0,05 m, dài 0,6 m.
// limbAxis 'x': cánh tay dọc X (vai x=0,3, khuỷu x=0, cổ tay x=-0,3),
//   trục bản lề Z. 'y': chân dọc Y (hông y=0,3, gối y=0, cổ chân y=-0,3),
//   trục bản lề X (đúng CONTRACT: knee axis 'x').
// Weight trộn mượt qua khớp: wChild = clamp((0,1 − s)/0,2), s = tọa độ dọc chi.
function makeTubeLimb(limbAxis = 'x') {
  const stations = [0.3, 0.2, 0.1, 0.05, 0, -0.05, -0.1, -0.2, -0.3];
  const ring = 8;
  const positions = [];
  for (const s of stations) {
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      const r0 = 0.05 * Math.cos(a);
      const r1 = 0.05 * Math.sin(a);
      positions.push(limbAxis === 'x' ? [s, r0, r1] : [r0, s, r1]);
    }
  }
  const indices = [];
  for (let r = 0; r < stations.length - 1; r++) {
    for (let k = 0; k < ring; k++) {
      const k2 = (k + 1) % ring;
      const a = r * ring + k, b = r * ring + k2, c = (r + 1) * ring + k, d = (r + 1) * ring + k2;
      indices.push(a, c, b, b, c, d);
    }
  }
  const parent = limbAxis === 'x' ? 'upperArm' : 'upperLeg';
  const child = limbAxis === 'x' ? 'lowerArm' : 'lowerLeg';
  const weights = {};
  positions.forEach((p, vi) => {
    const s = limbAxis === 'x' ? p[0] : p[1];
    const wChild = Math.min(1, Math.max(0, (0.1 - s) / 0.2));
    const w = {};
    if (1 - wChild > 0) w[parent] = +(1 - wChild).toFixed(6);
    if (wChild > 0) w[child] = +wChild.toFixed(6);
    weights[String(vi)] = w;
  });
  const skeleton = { bones: [
    { name: parent, parent: null, pos: limbAxis === 'x' ? [0.3, 0, 0] : [0, 0.3, 0] },
    { name: child, parent, pos: limbAxis === 'x' ? [-0.3, 0, 0] : [0, -0.3, 0] },
  ] };
  const binding = bindMeshToArmature({ positions }, skeleton, { weights });
  const bend = {
    jointPos: [0, 0, 0],
    axis: limbAxis === 'x' ? [0, 0, 1] : [1, 0, 0],
    rotatedBones: [child],
    radius: 0.12,
  };
  return { positions, indices, weights, skeleton, binding, bend, parent, child };
}

const arm = makeTubeLimb('x');
const leg = makeTubeLimb('y');
const joint83 = { pos: [0, 0, 0], axis: [0, 0, 1], radius: 0.12 };

// ===========================================================================
// 83 — POSE GẬP + THỂ TÍCH VÙNG KHỚP
// ===========================================================================
check('83 bend pose: góc 0 = bind pose; gập 90° xoay đúng quanh khuỷu', () => {
  const pose0 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 0 });
  for (const b of Object.keys(arm.binding.bindPose)) {
    pose0[b].forEach((v, i) => approx(v, arm.binding.bindPose[b][i], 1e-9, `pose0 ${b}[${i}]`));
  }
  const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
  // Ma trận skin của lowerArm xoay điểm cổ tay (-0,3, 0,05, 0) quanh khuỷu
  // (gốc) 90° quanh Z: (x,y) -> (-y,x) = (-0,05, -0,3, 0).
  const skin = skinningMatrix(pose90.lowerArm, arm.binding.inverseBindMatrices.lowerArm);
  const q = transformPoint(skin, [-0.3, 0.05, 0]);
  approx(q[0], -0.05, 1e-9, 'wrist x sau gập');
  approx(q[1], -0.3, 1e-9, 'wrist y sau gập');
  approx(q[2], 0, 1e-9, 'wrist z sau gập');
  // upperArm không xoay: skin = identity.
  const skinUp = skinningMatrix(pose90.upperArm, arm.binding.inverseBindMatrices.upperArm);
  const qu = transformPoint(skinUp, [0.3, 0.05, 0]);
  approx(qu[0], 0.3, 1e-9, 'shoulder x khong doi');
  approx(qu[1], 0.05, 1e-9, 'shoulder y khong doi');
  assert.throws(() => buildBendPoseMatrices(arm.binding.bindPose, { jointPos: [0, 0], angleDeg: 90 }), /jointPos/);
  assert.throws(() => buildBendPoseMatrices(arm.binding.bindPose, { jointPos: [0, 0, 0], axis: [0, 0, 0], angleDeg: 90 }), /suy biến/);
});
check('83 volume rest: vùng khuỷu 942,81 cm³, 64 tam giác, bán kính 0,12 m', () => {
  const v = measureJointVolume(arm.positions, arm.indices, [0, 0, 0], 0.12);
  approx(v.volumeCm3, 942.809, 0.01, 'rest volume cm3');
  assert.equal(v.triangleCount, 64, `triangleCount ${v.triangleCount}`);
  const vSmall = measureJointVolume(arm.positions, arm.indices, [0, 0, 0], 0.05);
  assert.ok(vSmall.volumeCm3 < v.volumeCm3, 'bán kính nhỏ -> thể tích nhỏ hơn');
  assert.throws(() => measureJointVolume(arm.positions, arm.indices, [0, 0, 0], 0), /radius/);
});
check('83 đối chứng 0°: LBS = DQS = rest, xẹp 0 mm, dịch chuyển 0 mm', () => {
  const pose0 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 0 });
  const r = compareSkinning(arm, arm.binding, pose0, joint83);
  approx(r.restVolumeCm3, 942.809, 0.01, 'rest cm3');
  approx(r.lbs.volumePreserved, 1, 1e-9, 'lbs preserved 0°');
  approx(r.dqs.volumePreserved, 1, 1e-9, 'dqs preserved 0°');
  assert.equal(r.lbs.maxCollapseMm, 0, 'lbs xẹp 0° = 0');
  assert.equal(r.dqs.maxCollapseMm, 0, 'dqs xẹp 0° = 0');
  assert.equal(r.lbs.maxDisplacementMm, 0, 'lbs dịch 0° = 0');
  assert.equal(r.collapseReductionMm, 0, 'collapseReduction 0° = 0');
  assert.equal(r.volumeAdvantagePct, 0, 'volumeAdvantage 0° = 0');
  const c0 = measureRadialCollapse(arm.positions, arm.positions, [0, 0, 0], [0, 0, 1], 0.12);
  assert.equal(c0.maxCollapseMm, 0, 'radial collapse rest-vs-rest = 0');
  console.log(`  (0°: rest=${r.restVolumeCm3} cm³, lbs=dqs=1,000 giữ thể tích)`);
});
check('83 khuỷu 90°: LBS giữ 71,9% + xẹp 14,809 mm, DQS giữ 97,14% + xẹp 0', () => {
  const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
  const r = compareSkinning(arm, arm.binding, pose90, joint83);
  approx(r.lbs.volumePreserved, 0.719, 0.001, 'lbs preserved 90°');
  approx(r.dqs.volumePreserved, 0.9714, 0.001, 'dqs preserved 90°');
  approx(r.lbs.maxCollapseMm, 14.809, 0.01, 'lbs maxCollapse 90°');
  assert.equal(r.dqs.maxCollapseMm, 0, 'dqs maxCollapse 90° = 0');
  approx(r.lbs.meanCollapseMm, 6.8608, 0.01, 'lbs meanCollapse 90°');
  assert.equal(r.better, 'dqs', 'better = dqs');
  approx(r.volumeAdvantagePct, 25.24, 0.01, 'volumeAdvantage 90°');
  approx(r.collapseReductionMm, 14.809, 0.01, 'collapseReduction 90°');
  assert.ok(r.lbs.maxDisplacementMm > 400, `lbs dịch chuyển lớn (gập tay): ${r.lbs.maxDisplacementMm} mm`);
  console.log(`  (90°: LBS ${r.lbs.volumeCm3} cm³ giữ ${r.lbs.volumePreserved}, DQS ${r.dqs.volumeCm3} cm³ giữ ${r.dqs.volumePreserved})`);
});
check('83 khuỷu 120°: xẹp nặng hơn 90° (25 mm), LBS chỉ giữ 58,11%', () => {
  const pose120 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 120 });
  const r = compareSkinning(arm, arm.binding, pose120, joint83);
  approx(r.lbs.volumePreserved, 0.5811, 0.001, 'lbs preserved 120°');
  approx(r.lbs.maxCollapseMm, 25, 0.01, 'lbs maxCollapse 120°');
  assert.equal(r.dqs.maxCollapseMm, 0, 'dqs maxCollapse 120° = 0');
  approx(r.dqs.volumePreserved, 1.0085, 0.001, 'dqs preserved 120° (nhỉnh hơn 1 do DLB)');
  assert.ok(r.lbs.maxCollapseMm > 14.809, '120° xẹp hơn 90°');
  assert.ok(r.lbs.volumePreserved < 0.719, '120° giữ thể tích kém hơn 90°');
  assert.equal(r.better, 'dqs');
  console.log(`  (120°: LBS giữ ${r.lbs.volumePreserved}, xẹp max ${r.lbs.maxCollapseMm} mm; DQS giữ ${r.dqs.volumePreserved})`);
});
check('83 gối 90° (chân dọc Y, trục X): số đo khớp khuỷu 90°', () => {
  const pose90 = buildBendPoseMatrices(leg.binding.bindPose, { ...leg.bend, angleDeg: 90 });
  const r = compareSkinning(leg, leg.binding, pose90, { pos: [0, 0, 0], axis: [1, 0, 0], radius: 0.12 });
  approx(r.lbs.volumePreserved, 0.719, 0.001, 'gối lbs preserved 90°');
  approx(r.dqs.volumePreserved, 0.9714, 0.001, 'gối dqs preserved 90°');
  approx(r.lbs.maxCollapseMm, 14.809, 0.01, 'gối lbs maxCollapse 90°');
  assert.equal(r.dqs.maxCollapseMm, 0, 'gối dqs maxCollapse 90° = 0');
  assert.equal(r.better, 'dqs');
});
check('83 compareBendAngles [0,90,120]: 3 kết quả, xẹp tăng đơn điệu', () => {
  const cmp = compareBendAngles(arm, arm.binding, arm.bend, [0, 90, 120]);
  assert.equal(cmp.results.length, 3);
  assert.deepEqual(cmp.results.map((r) => r.angleDeg), [0, 90, 120]);
  const cols = cmp.results.map((r) => r.lbs.maxCollapseMm);
  assert.ok(cols[0] === 0 && cols[1] < cols[2], `xẹp tăng đơn điệu: ${cols.join(' < ')}`);
  assert.ok(cmp.results.every((r) => r.better === 'dqs'), 'mọi góc DQS đều tốt hơn');
  const s = skinCompareSummary(cmp);
  assert.equal(s.better, 'dqs');
  approx(s.collapseReductionMm, 25, 0.01, 'summary collapseReduction (góc cuối 120°)');
  console.log(`  (summary 120°: ${s.dqs} | ${s.lbs})`);
});

// ===========================================================================
// 84 — (a) GIỮ THỂ TÍCH (BULGE)
// ===========================================================================
check('84 bulge factor: 90° amount 1 = 1,4142; amount 0 = 1; 120° = 2,0', () => {
  approx(bulgeFactorForBend(90, 1), 1.4142, 0.0001, 'factor 90 amount 1');
  approx(bulgeFactorForBend(90, 0), 1, 1e-9, 'factor 90 amount 0');
  approx(bulgeFactorForBend(120, 1), 2, 0.0001, 'factor 120 amount 1');
  approx(bulgeFactorForBend(0, 1), 1, 1e-9, 'factor 0° = 1');
  const c90 = collapseReportForBend(90);
  approx(c90.collapseFactor, 0.7071, 0.0001, 'collapse cos(45°)');
  approx(c90.scaleCompensation, 1.4142, 0.0001, 'scale bù 90°');
});
check('84 compensate amount 0: không đổi gì, restored 0%', () => {
  const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
  const r = compareSkinning(arm, arm.binding, pose90, joint83);
  const c = compensateJointVolume(r.lbs.positions, arm.positions, arm.indices, joint83, 90, { amount: 0 });
  assert.equal(c.factor, 1, 'factor amount 0 = 1');
  assert.equal(c.volumeRestoredPct, 0, 'restored 0%');
  assert.equal(c.overshootPct, 0, 'overshoot 0');
  approx(c.volumeAfterM3, c.volumeBeforeM3, 1e-9, 'sau = trước');
});
check('84 compensate 90° amount 0,3: khôi phục ~67,5%, không vượt rest', () => {
  const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
  const r = compareSkinning(arm, arm.binding, pose90, joint83);
  const c = compensateJointVolume(r.lbs.positions, arm.positions, arm.indices, joint83, 90, { amount: 0.3 });
  approx(c.factor, 1.1243, 0.0001, 'factor amount 0,3');
  approx(c.volumeRestoredPct, 67.5472, 0.5, 'restored ~67,5%');
  assert.equal(c.overshootPct, 0, 'amount 0,3 không vượt rest');
  approx(c.volumePreservedAfter, 0.9088, 0.001, 'preservedAfter 0,9088');
  approx(c.collapsedBeforePct, 28.1018, 0.01, 'đã mất 28,1% trước bù');
  console.log(`  (bulge 0,3: ${c.volumeBeforeCm3} -> ${c.volumeAfterCm3} cm³, rest ${c.volumeRestCm3} cm³)`);
});
check('84 compensate 90° amount 1: bù quá tay — vượt rest 43,69%', () => {
  const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
  const r = compareSkinning(arm, arm.binding, pose90, joint83);
  const c = compensateJointVolume(r.lbs.positions, arm.positions, arm.indices, joint83, 90, { amount: 1 });
  approx(c.factor, 1.4142, 0.0001, 'factor amount 1');
  assert.ok(c.volumeRestoredPct > 100, `restoredPct > 100 (bù quá tay): ${c.volumeRestoredPct}`);
  approx(c.overshootPct, 43.6903, 0.01, 'overshoot 43,69%');
  approx(c.volumePreservedAfter, 1.4369, 0.001, 'preservedAfter 1,4369');
  console.log(`  (bulge 1,0: sau bù ${c.volumeAfterCm3} cm³ > rest ${c.volumeRestCm3} cm³ — cần vặn amount nhỏ lại)`);
});
check('84 measureVolumePreservation: LBS 90° mất 28,10% thể tích vùng khuỷu', () => {
  const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
  const r = compareSkinning(arm, arm.binding, pose90, joint83);
  const m = measureVolumePreservation(arm.positions, r.lbs.positions, arm.indices, [0, 0, 0], 0.12);
  approx(m.restVolumeCm3, 942.809, 0.01, 'rest cm3');
  approx(m.preservedRatio, 0.719, 0.001, 'preservedRatio');
  approx(m.lostPct, 28.1018, 0.01, 'lostPct');
  const m0 = measureVolumePreservation(arm.positions, arm.positions, arm.indices, [0, 0, 0], 0.12);
  assert.equal(m0.lostPct, 0, 'đối chứng mất 0%');
});

// ===========================================================================
// 84 — (b) PHÂN BỔ XOẮN
// ===========================================================================
check('84 twist linear 90°/3 đoạn: [30,30,30], đều, không dồn', () => {
  const d = measureTwistDistribution(90, 3, { mode: 'linear' });
  assert.deepEqual(d.angles, [30, 30, 30]);
  assert.equal(d.sumDeg, 90);
  assert.equal(d.maxAngleDeg, 30);
  assert.equal(d.maxDeviationFromMeanDeg, 0);
  assert.equal(d.even, true);
  assert.equal(d.concentrated, false);
});
check('84 twist 1 đoạn = dồn hết 90° vào 1 khớp; tắt = mọi đoạn 0°', () => {
  const one = measureTwistDistribution(90, 1, { mode: 'linear' });
  assert.deepEqual(one.angles, [90]);
  assert.equal(one.maxAngleDeg, 90);
  const off = measureTwistDistribution(90, 3, { enabled: false });
  assert.deepEqual(off.angles, [0, 0, 0]);
  assert.equal(off.sumDeg, 0);
  assert.equal(off.enabled, false);
  assert.throws(() => measureTwistDistribution(90, 3, { mode: 'nope' }), /mode lạ/);
});
check('84 twist smooth 90°/3: [0,30,60] — dồn 60° vào 1 đoạn (concentrated)', () => {
  const d = measureTwistDistribution(90, 3, { mode: 'smooth' });
  assert.deepEqual(d.angles, [0, 30, 60]);
  assert.equal(d.maxAngleDeg, 60);
  assert.equal(d.maxDeviationFromMeanDeg, 30);
  assert.equal(d.even, false);
  assert.equal(d.concentrated, true);
  const easeIn = measureTwistDistribution(90, 3, { mode: 'easeIn' });
  assert.deepEqual(easeIn.angles, [0, 18, 72]);
});
check('84 createTwistChain: 3 xương twist cẳng tay, góc [30,30,30]', () => {
  const chain = createTwistChain('lowerArm', 90, 3, { mode: 'linear' });
  assert.equal(chain.chain, 'lowerArm');
  assert.equal(chain.bones.length, 3);
  assert.deepEqual(chain.bones.map((b) => b.name),
    ['lowerArm_twist_1', 'lowerArm_twist_2', 'lowerArm_twist_3']);
  assert.ok(chain.bones.every((b) => b.role === 'twist'), 'role twist');
  assert.deepEqual(chain.angles, [30, 30, 30]);
  assert.equal(chain.even, true);
  assert.equal(chain.concentrated, false);
  const off = createTwistChain('lowerLeg', 60, 2, { enabled: false });
  assert.deepEqual(off.angles, [0, 0]);
  assert.equal(off.bones.length, 2);
});
check('84 compareTwistModes: linear đều nhất cho 90°/3 đoạn', () => {
  const cmp = compareTwistModes(90, 3);
  assert.equal(cmp.mostEvenMode, 'linear');
  assert.equal(cmp.rows.length, 4);
  const linear = cmp.rows.find((r) => r.mode === 'linear');
  assert.equal(linear.maxDeviationFromMeanDeg, 0);
});
check('84 measureSegmentTwist: đo góc từng đoạn đã có — dồn phát hiện được', () => {
  const even = measureSegmentTwist([30, 30, 30]);
  assert.equal(even.concentrated, false);
  assert.equal(even.totalDeg, 90);
  const bad = measureSegmentTwist([90, 0, 0]);
  assert.equal(bad.concentrated, true);
  assert.equal(bad.maxDeg, 90);
  assert.throws(() => measureSegmentTwist([]), /ít nhất 1 góc/);
});

// ===========================================================================
console.log('');
console.log(`TEST 83-84-skin: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
