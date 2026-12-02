// tests/test-90-error-checks.mjs — RIGA 2.4 PHA 10.3 (module 90)
// Node-only, không browser, không three. Chạy: node tests/test-90-error-checks.mjs
// Exit 1 khi có FAIL. Mỗi kiểm tra có CẢ 2 fixture: rig cố tình làm lỗi
// (phải bắt được lỗi, đúng giá trị đo) VÀ rig tốt (phải pass) — fixture
// tổng hợp (pose/mesh/weight tự tạo trong test, không file ngoài).
import assert from 'node:assert/strict';

import { bindMeshToArmature } from '../js/riga2/29-skinning-dqs.js';
import { buildBendPoseMatrices, compareSkinning } from '../js/riga2/83-skin-compare.js';
import {
  ERROR_CHECKS_90, THRESHOLDS_90, PHYSIOLOGICAL_LIMITS_90,
  severityFor, scoreFor, closedMeshVolume,
  checkShoulderCollapse, checkElbowPinching, checkWristTwist, checkWristTwistTotal,
  checkHipCollapse, checkKneePinching, checkAnkleDistortion, checkSpineStretch,
  checkVolumeLoss, checkMeshIntersection, checkWeightLeakage,
  checkUnexpectedRotation, checkBoneInfluence, normalizeWeightsInput,
} from '../js/riga2/90-error-checks.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// Fixture ống 9 vòng × 8 đỉnh dọc X (như test-85-86 nhưng khớp tại
// jointX bất kỳ): weight trộn mượt qua khớp (wChild = clamp((0,1-d)/0,2),
// d = s - jointX). Bán kính 0,05 m.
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

// --- fixture khuỷu/gối (khớp tại 0) + vai/hông (khớp tại 0,3) ---
const elbow = makeTubeFixture(0, 'upperArm', 'lowerArm', 0.3, -0.3);
const shoulder = makeTubeFixture(0.3, 'torso', 'upperArm', 0.45, -0.3);
function bend(fixture, jointPos, angleDeg, rotatedBones, radius) {
  const pose = buildBendPoseMatrices(fixture.binding.bindPose, { jointPos, axis: [0, 0, 1], angleDeg, rotatedBones });
  return compareSkinning(fixture, fixture.binding, pose, { pos: jointPos, axis: [0, 0, 1], radius });
}
const elb90 = bend(elbow, [0, 0, 0], 90, ['lowerArm'], 0.12);
const elb120 = bend(elbow, [0, 0, 0], 120, ['lowerArm'], 0.12);
const sho90 = bend(shoulder, [0.3, 0, 0], 90, ['upperArm'], 0.15);
const sho180 = bend(shoulder, [0.3, 0, 0], 180, ['upperArm'], 0.15);
const hip90 = bend(shoulder, [0.3, 0, 0], 90, ['upperArm'], 0.18);

// ===========================================================================
// 0 — KHUNG CHUNG: danh sách, ngưỡng, severity/score
// ===========================================================================
check('90 meta: đủ 12 kiểm tra, đúng id + đơn vị + ngưỡng', () => {
  assert.equal(ERROR_CHECKS_90.length, 12);
  assert.deepEqual(ERROR_CHECKS_90.map((c) => c.id), [
    'shoulderCollapse', 'elbowPinching', 'wristTwist', 'hipCollapse', 'kneePinching',
    'ankleDistortion', 'spineStretch', 'volumeLoss', 'meshIntersection',
    'weightLeakage', 'unexpectedRotation', 'boneInfluence',
  ]);
  assert.ok(ERROR_CHECKS_90.every((c) => c.measure && c.measure.length > 20), 'mỗi kiểm tra ghi cách đo');
  assert.equal(THRESHOLDS_90.elbowPinching.warn, 5);
  assert.equal(THRESHOLDS_90.elbowPinching.fail, 15);
  assert.equal(THRESHOLDS_90.volumeLoss.warn, 5);
  assert.equal(THRESHOLDS_90.boneInfluence.fail, 10);
  assert.equal(PHYSIOLOGICAL_LIMITS_90.elbow.maxDeg, 145);
  assert.equal(PHYSIOLOGICAL_LIMITS_90.knee.maxDeg, 140);
});
check('90 severityFor/scoreFor: biên ngưỡng + 0 lỗi = pass 100', () => {
  assert.equal(severityFor(0, 0, 10), 'pass', '0 vượt giới hạn = pass dù warn = 0');
  assert.equal(severityFor(1, 0, 10), 'warn');
  assert.equal(severityFor(10, 0, 10), 'fail');
  assert.equal(severityFor(9.99, 10, 20), 'pass');
  assert.equal(severityFor(10, 10, 20), 'warn');
  assert.equal(severityFor(20, 10, 20), 'fail');
  assert.equal(scoreFor(0, 10, 20), 100);
  assert.equal(scoreFor(5, 10, 20), 95);
  assert.equal(scoreFor(10, 10, 20), 90);
  assert.equal(scoreFor(15, 10, 20), 75);
  assert.equal(scoreFor(20, 10, 20), 60);
  assert.equal(scoreFor(40, 10, 20), 0, 'vượt gấp đôi fail -> 0 điểm');
  assert.equal(scoreFor(0, 0, 10), 100);
  assert.throws(() => severityFor(5, 20, 10), /warn < fail/);
});

// ===========================================================================
// 1 — SHOULDER COLLAPSE
// ===========================================================================
check('90.1 vai LBS giơ 90°: mất 28,4314% thể tích -> fail; rest pass; DQS đỡ hơn', () => {
  const bad = checkShoulderCollapse(shoulder.positions, sho90.lbs.positions, shoulder.indices, [0.3, 0, 0], { armAngleDeg: 90 });
  approx(bad.value, 28.4314, 0.01, 'mất thể tích vai LBS 90°');
  assert.equal(bad.severity, 'fail');
  approx(bad.score, 34.71, 0.01, 'điểm vai LBS 90°');
  assert.equal(bad.badVertices.length, 16, '16 đỉnh xẹp > 5 mm');
  assert.equal(bad.unit, '%');
  assert.equal(bad.details.armAngleDeg, 90);
  approx(bad.details.restVolumeCm3, 1325.8252, 0.01, 'thể tích rest vùng vai');
  const good = checkShoulderCollapse(shoulder.positions, shoulder.positions, shoulder.indices, [0.3, 0, 0], { armAngleDeg: 90 });
  assert.equal(good.value, 0, 'đối chứng rest mất 0%');
  assert.equal(good.severity, 'pass');
  assert.equal(good.score, 100);
  assert.equal(good.badVertices.length, 0);
  const dqs = checkShoulderCollapse(shoulder.positions, sho90.dqs.positions, shoulder.indices, [0.3, 0, 0], { armAngleDeg: 90 });
  approx(dqs.value, 11.086, 0.01, 'DQS 90° mất 11,086%');
  assert.equal(dqs.severity, 'warn', 'DQS vẫn warn (proxy tetra fan, xem docs)');
  assert.ok(dqs.value < bad.value, 'DQS mất ít hơn LBS');
  console.log(`  (vai: LBS 90° mất ${bad.value}% fail | DQS 90° mất ${dqs.value}% warn | rest 0% pass)`);
});
check('90.1 vai LBS giơ 180°: mất 49,3967% -> fail, 0 điểm', () => {
  const r = checkShoulderCollapse(shoulder.positions, sho180.lbs.positions, shoulder.indices, [0.3, 0, 0], { armAngleDeg: 180 });
  approx(r.value, 49.3967, 0.01, 'mất thể tích vai LBS 180°');
  assert.equal(r.severity, 'fail');
  assert.equal(r.score, 0, 'mất ~49% -> 0 điểm');
  assert.ok(r.fixHint.length > 20, 'có hướng dẫn sửa');
});

// ===========================================================================
// 2 — ELBOW PINCHING
// ===========================================================================
check('90.2 khuỷu LBS 90°: xẹp 14,6447 mm -> warn, 22 đỉnh, 11 đỉnh mặt trong', () => {
  const r = checkElbowPinching(elbow.positions, elb90.lbs.positions, [0, 0, 0], [0, 0, 1], { bendAngleDeg: 90 });
  approx(r.value, 14.6447, 0.01, 'xẹp khuỷu LBS 90°');
  assert.equal(r.severity, 'warn', '14,64 < 15 fail nên warn');
  approx(r.score, 61.07, 0.01, 'điểm khuỷu LBS 90°');
  assert.equal(r.badVertices.length, 22);
  assert.equal(r.details.innerSideVertexCount, 11, '11/22 đỉnh xẹp nằm mặt trong');
  assert.equal(r.unit, 'mm');
  console.log(`  (khuỷu: LBS 90° xẹp ${r.value} mm warn | LBS 120° xẹp 25 mm fail | DQS 90° xẹp 0 mm pass)`);
});
check('90.2 khuỷu LBS 120° fail 25 mm; DQS 90° pass 0 mm', () => {
  const bad = checkElbowPinching(elbow.positions, elb120.lbs.positions, [0, 0, 0], [0, 0, 1], { bendAngleDeg: 120 });
  assert.equal(bad.value, 25);
  assert.equal(bad.severity, 'fail');
  assert.equal(bad.score, 20);
  const good = checkElbowPinching(elbow.positions, elb90.dqs.positions, [0, 0, 0], [0, 0, 1], { bendAngleDeg: 90 });
  assert.equal(good.value, 0, 'DQS giữ bán kính -> xẹp 0');
  assert.equal(good.severity, 'pass');
  assert.equal(good.score, 100);
  assert.equal(good.badVertices.length, 0);
  assert.throws(() => checkElbowPinching([], elb90.lbs.positions, [0, 0, 0], [0, 0, 1]), /positions/);
});

// ===========================================================================
// 3 — WRIST TWISTING
// ===========================================================================
check('90.3 cổ tay: [80,5] warn + xoắn dồn; [100,5] fail; [20,20] pass đều', () => {
  const warn = checkWristTwist([80, 5]);
  assert.equal(warn.value, 80);
  assert.equal(warn.severity, 'warn');
  assert.equal(warn.details.concentrated, true, '80/85 = 94% dồn 1 đoạn');
  assert.deepEqual(warn.badBones, ['forearm_twist_0']);
  const bad = checkWristTwist([100, 5]);
  assert.equal(bad.value, 100);
  assert.equal(bad.severity, 'fail');
  const good = checkWristTwist([20, 20]);
  assert.equal(good.value, 20);
  assert.equal(good.severity, 'pass');
  assert.equal(good.details.even, true);
  assert.equal(good.badBones.length, 0);
  const total = checkWristTwistTotal(90, 2);
  assert.deepEqual(total.details.anglesDeg, [45, 45], 'tổng 90° chia đều 2 đoạn');
  assert.equal(total.severity, 'pass');
  console.log(`  (cổ tay: [80,5] warn dồn | [100,5] fail | [20,20] pass | tổng 90°/2 đoạn = [45,45] pass)`);
});
check('90.3 cổ tay xoắn dồn mà max thấp: [30,0] pass->warn, điểm kẹp 85', () => {
  const r = checkWristTwist([30, 0]);
  assert.equal(r.details.concentrated, true, '30/30 = 100% dồn 1 đoạn');
  assert.equal(r.severity, 'warn', 'nâng pass->warn vì xoắn dồn');
  assert.equal(r.score, 85, 'điểm kẹp 85 khi nâng mức độ');
  assert.equal(r.details.concentratedUpgrade, 'pass→warn vì xoắn dồn 1 đoạn');
  assert.throws(() => checkWristTwist([]), /ít nhất 1 góc/);
  assert.throws(() => checkWristTwistTotal(NaN, 2), /số hữu hạn/);
});

// ===========================================================================
// 4 — HIP COLLAPSE
// ===========================================================================
check('90.4 hông LBS giơ chân 90°: mất 24,3697% -> fail; DQS 9,5023% pass', () => {
  const bad = checkHipCollapse(shoulder.positions, hip90.lbs.positions, shoulder.indices, [0.3, 0, 0], { legAngleDeg: 90 });
  approx(bad.value, 24.3697, 0.01, 'mất thể tích hông LBS 90°');
  assert.equal(bad.severity, 'fail');
  approx(bad.score, 46.89, 0.01, 'điểm hông LBS 90°');
  assert.equal(bad.badVertices.length, 16);
  const good = checkHipCollapse(shoulder.positions, hip90.dqs.positions, shoulder.indices, [0.3, 0, 0], { legAngleDeg: 90 });
  approx(good.value, 9.5023, 0.01, 'DQS hông 90° mất 9,5023%');
  assert.equal(good.severity, 'pass', '9,50 < 10 warn nên pass');
  assert.equal(good.badVertices.length, 0);
  const rest = checkHipCollapse(shoulder.positions, shoulder.positions, shoulder.indices, [0.3, 0, 0]);
  assert.equal(rest.value, 0);
  assert.equal(rest.severity, 'pass');
});

// ===========================================================================
// 5 — KNEE PINCHING
// ===========================================================================
check('90.5 gối LBS 120°: xẹp 25 mm -> fail, 11 đỉnh mặt sau; DQS 90° pass 0 mm', () => {
  const bad = checkKneePinching(elbow.positions, elb120.lbs.positions, [0, 0, 0], [0, 0, 1], { bendAngleDeg: 120 });
  assert.equal(bad.value, 25);
  assert.equal(bad.severity, 'fail');
  assert.equal(bad.details.backSideVertexCount, 11, '11/22 đỉnh xẹp nằm mặt sau gối');
  const good = checkKneePinching(elbow.positions, elb90.dqs.positions, [0, 0, 0], [0, 0, 1], { bendAngleDeg: 90 });
  assert.equal(good.value, 0);
  assert.equal(good.severity, 'pass');
  assert.equal(good.badVertices.length, 0);
});

// ===========================================================================
// 6 — ANKLE DISTORTION
// ===========================================================================
const footRest = [[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0], [0.05, 0.02, 0], [0.15, -0.02, 0]];
const rotZ = (p, deg) => {
  const a = (deg * Math.PI) / 180;
  return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
};
const footDir = (pts) => {
  const c = [0, 0, 0];
  pts.forEach((p) => { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; });
  return [c[0] / pts.length, c[1] / pts.length, c[2] / pts.length];
};
check('90.6 cổ chân xoay 35° -> fail; xoay 5° -> pass; rotationDeg 40 -> fail', () => {
  const bad = checkAnkleDistortion(footRest, footRest.map((p) => rotZ(p, 35)), [0, 0, 0], [0, 0, 1],
    { footDirRest: footDir(footRest), footDirDeformed: footDir(footRest.map((p) => rotZ(p, 35))), radius: 0.25 });
  approx(bad.value, 35, 0.01, 'lệch cổ chân 35°');
  assert.equal(bad.severity, 'fail');
  const good = checkAnkleDistortion(footRest, footRest.map((p) => rotZ(p, 5)), [0, 0, 0], [0, 0, 1],
    { footDirRest: footDir(footRest), footDirDeformed: footDir(footRest.map((p) => rotZ(p, 5))), radius: 0.25 });
  approx(good.value, 5, 0.01, 'lệch cổ chân 5°');
  assert.equal(good.severity, 'pass');
  const byDeg = checkAnkleDistortion(footRest, footRest, [0, 0, 0], [0, 0, 1], { rotationDeg: 40 });
  assert.equal(byDeg.value, 40);
  assert.equal(byDeg.severity, 'fail');
  assert.throws(() => checkAnkleDistortion(footRest, footRest, [0, 0, 0], [0, 0, 1], {}), /footDirRest/);
});
check('90.6 cổ chân giãn 24,5% dù chỉ xoay 5° -> warn (stretch là điểm thành phần riêng, không ép fail)', () => {
  const stretched = footRest.map((p) => [p[0] * 1.25, p[1], p[2]]);
  const r = checkAnkleDistortion(footRest, stretched, [0, 0, 0], [0, 0, 1], { rotationDeg: 5, radius: 0.25 });
  assert.equal(r.value, 5, 'góc lệch vẫn 5°');
  approx(r.details.stretchPct, 24.55, 0.1, '% giãn vùng cổ chân');
  assert.equal(r.severity, 'warn', 'giãn ≥ 20% chỉ nâng pass→warn, không ép fail khi góc lệch = 0°/nhỏ (RIGA 2.5)');
  assert.equal(r.details.stretchSeverity, 'fail', 'điểm thành phần stretch vẫn ghi fail riêng');
  assert.equal(r.details.stretchUpgrade, 'pass→warn vì giãn vùng cổ chân ≥ 10%');
  assert.notEqual(r.score, 50, 'score không rơi đúng ranh nghiêm trọng 50');
  assert.equal(r.score, 85, 'warn do stretch: điểm 85');
});

// ===========================================================================
// 7 — SPINE STRETCHING
// ===========================================================================
const spineRest = [[0, 0, 0], [0, 0.2, 0], [0, 0.4, 0], [0, 0.55, 0]];
check('90.7 cột sống giãn 12% -> fail, cả 3 đoạn đều lỗi; giãn 3% pass; rest 0%', () => {
  const bad = checkSpineStretch(spineRest, spineRest.map((p) => [p[0], p[1] * 1.12, p[2]]));
  approx(bad.value, 12, 0.01, 'giãn cột sống 12%');
  assert.equal(bad.severity, 'fail');
  assert.deepEqual(bad.badBones, ['spine_0', 'spine_1', 'spine_2']);
  approx(bad.details.restLengthM, 0.55, 0.001, 'dài rest 0,55 m');
  approx(bad.details.deformedLengthM, 0.616, 0.001, 'dài sau giãn 0,616 m');
  const good = checkSpineStretch(spineRest, spineRest.map((p) => [p[0], p[1] * 1.03, p[2]]));
  approx(good.value, 3, 0.01, 'giãn cột sống 3%');
  assert.equal(good.severity, 'pass');
  assert.equal(good.badBones.length, 0);
  assert.equal(checkSpineStretch(spineRest, spineRest).value, 0);
  assert.throws(() => checkSpineStretch(spineRest, spineRest.slice(0, 3)), /cùng số điểm/);
});

// ===========================================================================
// 8 — VOLUME LOSS
// ===========================================================================
// Hộp KÍN 0,2×0,1×0,1 m (8 đỉnh, 12 tam giác): thể tích thật 0,002 m³.
const box = {
  positions: [[0, 0, 0], [0.2, 0, 0], [0.2, 0.1, 0], [0, 0.1, 0], [0, 0, 0.1], [0.2, 0, 0.1], [0.2, 0.1, 0.1], [0, 0.1, 0.1]],
  indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5],
};
const scaleBox = (f) => box.positions.map((p) => [p[0] * f, p[1] * f, p[2] * f]);
check('90.8 mất thể tích toàn thân: hộp co 0,9× mất 27,1% -> fail; co 0,99× mất 2,95% pass', () => {
  assert.equal(closedMeshVolume(box.positions, box.indices).volumeCm3, 2000, 'hộp rest đúng 2000 cm³');
  const bad = checkVolumeLoss(box.positions, scaleBox(0.9), box.indices);
  approx(bad.value, 27.1, 0.01, 'mất thể tích 0,9³ = 27,1%');
  assert.equal(bad.severity, 'fail');
  const good = checkVolumeLoss(box.positions, scaleBox(0.99), box.indices);
  approx(good.value, 2.95, 0.05, 'mất thể tích 0,99³ ≈ 2,97%');
  assert.equal(good.severity, 'pass');
  const rest = checkVolumeLoss(box.positions, box.positions, box.indices);
  assert.equal(rest.value, 0);
  assert.equal(rest.severity, 'pass');
  console.log(`  (thể tích toàn thân: co 0,9× mất ${bad.value}% fail | co 0,99× mất ${good.value}% pass)`);
});
check('90.8 volume timeline: frame tệ nhất là frame 2 (27,1% fail); vùng khuỷu LBS mất 31,29%', () => {
  const t = checkVolumeLoss(box.positions, scaleBox(0.9), box.indices,
    { frames: [box.positions, scaleBox(0.99), scaleBox(0.9)] });
  assert.equal(t.details.timeline.length, 3);
  assert.equal(t.details.timeline[0].lostPct, 0);
  assert.equal(t.details.timeline[0].severity, 'pass');
  assert.equal(t.details.timeline[2].severity, 'fail');
  assert.deepEqual(t.details.worstFrame, { frame: 2, lostPct: 27.1, severity: 'fail' });
  const region = checkVolumeLoss(elbow.positions, elb90.lbs.positions, elbow.indices,
    { regions: [{ name: 'elbow', center: [0, 0, 0], radius: 0.12 }] });
  assert.equal(region.details.perRegion.length, 1);
  approx(region.details.perRegion[0].lostPct, 31.2912, 0.01, 'vùng khuỷu LBS 90° mất 31,29%');
  assert.equal(region.details.perRegion[0].severity, 'fail');
  assert.equal(region.details.worstRegion, 'elbow');
  assert.ok(region.badVertices.length > 0, 'vùng fail liệt kê đỉnh xẹp');
});

// ===========================================================================
// 9 — MESH INTERSECTION
// ===========================================================================
const posX = [[0, 0, 0], [0, 0.01, 0], [0, 0, 0.01], [0.001, 0, 0], [0.001, 0.01, 0], [0.001, 0, 0.01]];
const posOK = [[0, 0, 0], [0, 0.01, 0], [0, 0, 0.01], [0.1, 0, 0], [0.1, 0.01, 0], [0.1, 0, 0.01]];
const tayThan = [{ regionA: { name: 'tay', vertices: [0, 1, 2] }, regionB: { name: 'than', vertices: [3, 4, 5] } }];
check('90.9 mesh xuyên: 2 cụm cách 1 mm -> 6 đỉnh xuyên, fail; cách 100 mm -> 0, pass', () => {
  const bad = checkMeshIntersection(posX, [], tayThan);
  assert.equal(bad.value, 6, '3 đỉnh tay + 3 đỉnh thân đối ứng');
  assert.equal(bad.severity, 'fail');
  assert.equal(bad.details.pairs[0].minDistanceMm, 1);
  assert.equal(bad.details.worstPair, 'tay–than');
  assert.deepEqual([...bad.badVertices].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
  const good = checkMeshIntersection(posOK, [], tayThan);
  assert.equal(good.value, 0);
  assert.equal(good.severity, 'pass');
  assert.equal(good.details.pairs[0].minDistanceMm, 100);
  assert.equal(good.badVertices.length, 0);
  console.log(`  (xuyên nhau: cách 1 mm -> 6 đỉnh fail | cách 100 mm -> 0 pass)`);
});
check('90.9 mesh xuyên dạng center+radius: cụm chạm nhau -> fail; ngưỡng 0,5 mm -> 0', () => {
  const byCenter = checkMeshIntersection(posX, [],
    [{ regionA: { name: 'tay', center: [0, 0, 0], radius: 0.05 }, regionB: { name: 'than', center: [0.001, 0, 0], radius: 0.05 } }]);
  assert.equal(byCenter.value, 6);
  assert.equal(byCenter.severity, 'fail');
  const strict = checkMeshIntersection(posX, [], tayThan, { penetrationMm: 0.5 });
  assert.equal(strict.value, 0, 'ngưỡng 0,5 mm < khoảng cách 1 mm -> không tính xuyên');
  assert.equal(strict.severity, 'pass');
  assert.throws(() => checkMeshIntersection(posX, [], []), /ít nhất 1 cặp vùng/);
});

// ===========================================================================
// 10 — WEIGHT LEAKAGE
// ===========================================================================
const leakPos = [[0, 0, 0], [0.05, 0, 0], [0.1, 0, 0]];
const leakBones = { nearBone: [0, 0, 0], farBone: [5, 0, 0] };
check('90.10 weight rò: 12 đỉnh dính farBone 0,5 (cách 5 m) -> fail; rig tốt 0 rò pass', () => {
  const badW = {};
  for (let i = 0; i < 12; i++) badW[String(i)] = { nearBone: 0.5, farBone: 0.5 };
  const badPos = Array.from({ length: 12 }, (_, i) => [i * 0.01, 0, 0]);
  const bad = checkWeightLeakage(badW, badPos, leakBones);
  assert.equal(bad.value, 12, '12 đỉnh rò');
  assert.equal(bad.severity, 'fail');
  assert.equal(bad.details.leakedCount, 12);
  assert.equal(bad.details.maxLeakWeight, 0.5);
  assert.deepEqual(bad.badBones, ['farBone']);
  assert.equal(bad.badVertices.length, 12);
  const good = checkWeightLeakage({ 0: { nearBone: 1 }, 1: { nearBone: 1 }, 2: { nearBone: 1 } }, leakPos, leakBones);
  assert.equal(good.value, 0);
  assert.equal(good.severity, 'pass');
  assert.equal(good.score, 100);
  console.log(`  (weight rò: 12 đỉnh dính xương xa 5 m -> fail | rig tốt 0 rò pass)`);
});
check('90.10 weight rò: weight 0,05 dưới ngưỡng 0,1 không tính; đo tới đoạn xương', () => {
  const small = checkWeightLeakage({ 0: { nearBone: 0.95, farBone: 0.05 } }, leakPos, leakBones);
  assert.equal(small.value, 0, 'weight rò 0,05 < ngưỡng 0,1 -> bỏ qua');
  const seg = checkWeightLeakage({ 0: { nearBone: 0.5, farBone: 0.5 } }, leakPos, leakBones,
    { boneSegments: { farBone: [[4.9, 0, 0], [5.1, 0, 0]], nearBone: [[0, 0, 0], [0.1, 0, 0]] } });
  assert.equal(seg.value, 1, 'đo tới đoạn xương xa vẫn bắt được 1 đỉnh rò');
  approx(seg.details.leaked[0].distanceM, 4.9, 0.01, 'khoảng cách tới đầu đoạn xương xa (4,9 m)');
  assert.deepEqual(normalizeWeightsInput({ 0: { a: 1 } }), [{ a: 1 }]);
  assert.deepEqual(normalizeWeightsInput([{ a: 1 }]), [{ a: 1 }]);
});

// ===========================================================================
// 11 — UNEXPECTED ROTATION
// ===========================================================================
const clipBad = { frames: [
  { frame: 0, angles: { elbow_L: 90, knee_R: 30 } },
  { frame: 1, angles: { elbow_L: 160, knee_R: 30 } },
  { frame: 2, angles: { elbow_L: -20, knee_R: 150 } },
] };
const clipGood = { frames: [{ frame: 0, angles: { elbow_L: 90, knee_R: 30, wrist_L: 20 } }] };
check('90.11 xoay bất ngờ: khuỷu 160° + gối 150° + khuỷu -20° -> 3 cờ, vượt max 20° fail', () => {
  const r = checkUnexpectedRotation(clipBad);
  assert.equal(r.value, 20, 'vượt lớn nhất: khuỷu -20° ngược 20°');
  assert.equal(r.severity, 'fail');
  assert.equal(r.details.violationCount, 3);
  assert.equal(r.details.reversedCount, 1, '1 cờ xoay ngược (khuỷu -20°)');
  assert.equal(r.details.overLimitCount, 2, '2 cờ vượt giới hạn');
  assert.deepEqual(r.details.violations.map((v) => v.kind), ['over-limit', 'reversed', 'over-limit']);
  assert.deepEqual([...r.badBones].sort(), ['elbow_L', 'knee_R']);
  const good = checkUnexpectedRotation(clipGood);
  assert.equal(good.value, 0);
  assert.equal(good.severity, 'pass');
  assert.equal(good.score, 100);
  console.log(`  (xoay bất ngờ: 3 cờ (khuỷu 160°/−20°, gối 150°) fail | clip tốt 0 cờ pass)`);
});
check('90.11 xoay bất ngờ: góc dạng [rx,ry,rz] lấy thành phần Z; xương lạ bỏ qua', () => {
  const vec = checkUnexpectedRotation({ frames: [{ frame: 0, angles: { elbow_L: [0, 0, 100] } }] });
  assert.equal(vec.value, 0, '[0,0,100] lấy Z = 100° trong giới hạn khuỷu');
  assert.equal(vec.severity, 'pass');
  const vecBad = checkUnexpectedRotation({ frames: [{ frame: 0, angles: { elbow_L: [0, 0, 160] } }] });
  assert.equal(vecBad.value, 15);
  const unknown = checkUnexpectedRotation({ frames: [{ frame: 0, angles: { finger_L: 200, elbow_L: 90 } }] });
  assert.equal(unknown.value, 0);
  assert.deepEqual(unknown.details.skippedBones, ['finger_L'], 'xương không có trong bảng sinh lý thì bỏ qua, có ghi chú');
  assert.throws(() => checkUnexpectedRotation({ frames: [] }), /frames/);
});

// ===========================================================================
// 12 — BONE INFLUENCE ERRORS
// ===========================================================================
const wInfBad = {
  0: {},
  1: { a: 0.5, b: 0.5 },
  2: { a: 0.3, b: 0.3 },
  3: { a: 0.2, b: 0.2, c: 0.2, d: 0.2, e: 0.2 },
  4: { a: 1 },
};
const wInfGood = { 0: { a: 0.6, b: 0.4 }, 1: { a: 1 }, 2: { b: 0.5, c: 0.5 } };
check('90.12 influence: 0 influence + tổng 0,6 + 5 influence + xương thừa = 4 lỗi warn', () => {
  const r = checkBoneInfluence(wInfBad, ['a', 'b', 'c', 'd', 'e', 'unusedBone']);
  assert.equal(r.value, 4, '1 + 1 + 1 + 1 = 4 lỗi');
  assert.equal(r.severity, 'warn', '4 lỗi: warn (fail từ 10)');
  assert.deepEqual(r.details.zeroInfluenceVertices, [0]);
  assert.deepEqual(r.details.sumMismatchVertices, [{ vertexIndex: 2, sum: 0.6 }]);
  assert.equal(r.details.overLimitVertices[0].influenceCount, 5);
  assert.deepEqual(r.details.unusedBones, ['unusedBone']);
  assert.deepEqual(r.badVertices, [0, 2, 3]);
  assert.deepEqual(r.badBones, ['unusedBone']);
  const good = checkBoneInfluence(wInfGood, ['a', 'b', 'c']);
  assert.equal(good.value, 0);
  assert.equal(good.severity, 'pass');
  assert.equal(good.score, 100);
  console.log(`  (influence: 4 lỗi (đỉnh 0 + tổng 0,6 + 5 influence + xương thừa) warn | rig tốt 0 lỗi pass)`);
});
check('90.12 influence: tổng lệch trong tolerance 0,001 thì pass; quá 4 influence đếm đúng', () => {
  const tol = checkBoneInfluence({ 0: { a: 0.9995, b: 0.0005 } }, ['a', 'b']);
  assert.equal(tol.value, 0, '|1 − 1| = 0 sau làm tròn — tổng 1,0000 trong tolerance');
  const over = checkBoneInfluence({ 0: { a: 0.2, b: 0.2, c: 0.2, d: 0.2, e: 0.2 } }, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(over.value, 1, 'chỉ 1 lỗi quá influence (tổng = 1, không thừa xương)');
  assert.throws(() => checkBoneInfluence(wInfGood, []), /boneNames/);
});

// ===========================================================================
console.log('');
console.log(`TEST 90-error-checks: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
