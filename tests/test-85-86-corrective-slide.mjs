// tests/test-85-86-corrective-slide.mjs — RIGA 2.4 DA BLEND (module 85–86)
// Node-only, không browser, không three. Chạy: node tests/test-85-86-corrective-slide.mjs
// Exit 1 khi có FAIL. Đo thật: độ lệch đỉnh trước/sau corrective (mm),
// % giãn chi, độ trượt đỉnh (mm), heatmap đúng vùng biến dạng nhất,
// cảnh báo xẹp/căng — có cả gập 90°/120° và đối chứng 0°.
import assert from 'node:assert/strict';

import { bindMeshToArmature } from '../js/riga2/29-skinning-dqs.js';
import {
  buildBendPoseMatrices, compareSkinning, compareBendAngles,
} from '../js/riga2/83-skin-compare.js';
import {
  createCorrectiveShape, correctivePresetsForJoint, detectCorrectiveNeeds,
  buildCorrectiveFromDeformation, applyCorrectiveShapes,
  poseSpaceDeformationForShapes, measureCorrectiveEffect,
  toggleCorrectiveShape, setCorrectiveAmount,
  serializeCorrectiveShapes, deserializeCorrectiveShapes,
} from '../js/riga2/85-corrective-shapes.js';
import {
  SLIDE_K_86, measureSkinSlide, applySkinSlide,
  axialExtent, measureLimbStretch, applyStretchClamp,
  comparePosesSideBySide, heatmapColor, deformationHeatmap,
  warnDeformedRegions,
} from '../js/riga2/86-skin-slide-stretch.js';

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

// Fixture: ống tay 9 vòng × 8 đỉnh (như test-83-84): vai x=0,3, khuỷu x=0,
// cổ tay x=-0,3; bán kính 0,05 m; weight trộn mượt qua khớp.
function makeArmFixture() {
  const stations = [0.3, 0.2, 0.1, 0.05, 0, -0.05, -0.1, -0.2, -0.3];
  const ring = 8;
  const positions = [];
  for (const s of stations) {
    for (let k = 0; k < ring; k++) {
      const a = (k / ring) * Math.PI * 2;
      positions.push([s, 0.05 * Math.cos(a), 0.05 * Math.sin(a)]);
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
  const weights = {};
  positions.forEach((p, vi) => {
    const wLow = Math.min(1, Math.max(0, (0.1 - p[0]) / 0.2));
    const w = {};
    if (1 - wLow > 0) w.upperArm = +(1 - wLow).toFixed(6);
    if (wLow > 0) w.lowerArm = +wLow.toFixed(6);
    weights[String(vi)] = w;
  });
  const skeleton = { bones: [
    { name: 'upperArm', parent: null, pos: [0.3, 0, 0] },
    { name: 'lowerArm', parent: 'upperArm', pos: [-0.3, 0, 0] },
  ] };
  const binding = bindMeshToArmature({ positions }, skeleton, { weights });
  const bend = { jointPos: [0, 0, 0], axis: [0, 0, 1], rotatedBones: ['lowerArm'], radius: 0.12 };
  return { positions, indices, weights, skeleton, binding, bend };
}

const arm = makeArmFixture();
const joint = { pos: [0, 0, 0], axis: [0, 0, 1], radius: 0.12 };
const pose90 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 90 });
const pose120 = buildBendPoseMatrices(arm.binding.bindPose, { ...arm.bend, angleDeg: 120 });
const r90 = compareSkinning(arm, arm.binding, pose90, joint);
const r120 = compareSkinning(arm, arm.binding, pose120, joint);
const shape90 = buildCorrectiveFromDeformation(r90.lbs.positions, r90.dqs.positions, {
  bone: 'lowerArm', joint: 'elbow', angleDeg: 90, jointPos: [0, 0, 0], radius: 0.12,
}).shape;

// ===========================================================================
// 85 — CORRECTIVE BLEND SHAPES
// ===========================================================================
check('85 createCorrectiveShape: mặc định enabled + amount 1, driver theo góc', () => {
  const s = createCorrectiveShape({ bone: 'lowerArm_L', joint: 'elbow', angleDeg: 120, deltaPositions: { 5: [0.001, 0, 0] } });
  assert.equal(s.name, 'corrective_lowerArm_L_120');
  assert.equal(s.enabled, true);
  assert.equal(s.amount, 1);
  assert.equal(s.driver.minAngleDeg, 0);
  assert.equal(s.driver.maxAngleDeg, 120);
  assert.deepEqual(s.deltaPositions['5'], [0.001, 0, 0]);
  const clamped = createCorrectiveShape({ bone: 'lowerArm_L', amount: 1.5 });
  assert.equal(clamped.amount, 1, 'amount kẹp về 1');
  const clamped0 = createCorrectiveShape({ bone: 'lowerArm_L', amount: -0.5 });
  assert.equal(clamped0.amount, 0, 'amount kẹp về 0');
  assert.throws(() => createCorrectiveShape({}), /bone bắt buộc/);
  assert.throws(() => createCorrectiveShape({ bone: 'lowerArm_L', angleDeg: 0 }), /angleDeg/);
  assert.throws(() => createCorrectiveShape({ bone: 'lowerArm_L', deltaPositions: { 1: [0, 0] } }), /\[dx,dy,dz\]/);
});
check('85 presets: khuỷu 2 shape (L/R, 120°); khớp lạ -> rỗng', () => {
  const elbow = correctivePresetsForJoint('elbow');
  assert.equal(elbow.length, 2);
  assert.deepEqual(elbow.map((s) => s.bone), ['lowerArm_L', 'lowerArm_R']);
  assert.ok(elbow.every((s) => s.angleDeg === 120), 'khuỷu trigger 120°');
  assert.ok(elbow.every((s) => s.enabled === true), 'preset mặc định bật');
  const knee = correctivePresetsForJoint('knee');
  assert.equal(knee.length, 2);
  assert.deepEqual(correctivePresetsForJoint('khongco'), []);
});
check('85 detectCorrectiveNeeds: gập 90° gợi ý shape, 50° thì không', () => {
  const need = detectCorrectiveNeeds([{ joint: 'elbow', bone: 'lowerArm_L', angleDeg: 90 }]);
  assert.equal(need.length, 1);
  assert.equal(need[0].severity, 'low', '90° chưa quá 90 -> low (luật module 29: >90 medium, >110 high)');
  approx(need[0].collapseFactor, 0.7071, 0.0001, 'collapse 90°');
  assert.equal(need[0].suggested, true);
  const medium = detectCorrectiveNeeds([{ joint: 'elbow', bone: 'lowerArm_L', angleDeg: 100 }]);
  assert.equal(medium[0].severity, 'medium', '100° -> medium');
  assert.deepEqual(detectCorrectiveNeeds([{ joint: 'elbow', bone: 'lowerArm_L', angleDeg: 50 }]), []);
  const high = detectCorrectiveNeeds([{ joint: 'knee', bone: 'lowerLeg_R', angleDeg: 120 }]);
  assert.equal(high[0].severity, 'high');
});
check('85 build từ LBS 90° (ref DQS): 22 đỉnh, delta max 15,2102 mm', () => {
  const built = buildCorrectiveFromDeformation(r90.lbs.positions, r90.dqs.positions, {
    bone: 'lowerArm', joint: 'elbow', angleDeg: 90, jointPos: [0, 0, 0], radius: 0.12,
  });
  assert.equal(built.report.vertexCount, 22, `22 đỉnh trong vùng blend xẹp: ${built.report.vertexCount}`);
  approx(built.report.maxDeltaMm, 15.2102, 0.01, 'maxDeltaMm');
  approx(built.report.meanDeltaMm, 12.7251, 0.01, 'meanDeltaMm');
  assert.equal(built.shape.bone, 'lowerArm');
  assert.equal(built.shape.joint, 'elbow');
  // minDeltaMm lọc đỉnh lệch nhỏ: ngưỡng 20 mm -> 0 đỉnh.
  const strict = buildCorrectiveFromDeformation(r90.lbs.positions, r90.dqs.positions, {
    bone: 'lowerArm', angleDeg: 90, jointPos: [0, 0, 0], radius: 0.12, minDeltaMm: 20,
  });
  assert.equal(strict.report.vertexCount, 0, 'ngưỡng 20 mm lọc hết');
  assert.throws(() => buildCorrectiveFromDeformation(r90.lbs.positions, r90.dqs.positions, { angleDeg: 90, jointPos: [0, 0, 0] }), /bone bắt buộc/);
});
check('85 apply + đo hiệu quả: LBS 90° lệch DQS 15,21 mm -> sau corrective 0,0005 mm', () => {
  const applied = applyCorrectiveShapes(r90.lbs.positions, [shape90], { lowerArm: 90 });
  assert.equal(applied.applied.length, 1);
  assert.equal(applied.applied[0].activation, 1, 'góc 90° = trigger 90° -> activation 1');
  assert.equal(applied.applied[0].amount, 1);
  assert.equal(applied.changedVertices, 22);
  approx(applied.totalMaxDeltaMm, 15.2102, 0.01, 'totalMaxDeltaMm');
  const eff = measureCorrectiveEffect(r90.dqs.positions, r90.lbs.positions, applied.positions, [0, 0, 0], 0.12);
  approx(eff.maxDeviationBeforeMm, 15.2102, 0.01, 'trước corrective');
  approx(eff.maxDeviationAfterMm, 0.0005, 0.001, 'sau corrective ~0');
  assert.ok(eff.improvementPct > 99.9, `improvement ${eff.improvementPct}%`);
  assert.equal(eff.vertexCount, 40, '40 đỉnh trong vùng khớp r=0,12');
  // Góc gập 45° -> activation 0,5 -> chỉ áp nửa delta.
  const half = applyCorrectiveShapes(r90.lbs.positions, [shape90], { lowerArm: 45 });
  assert.equal(half.applied[0].activation, 0.5, 'activation 45/90 = 0,5');
  const effHalf = measureCorrectiveEffect(r90.dqs.positions, r90.lbs.positions, half.positions, [0, 0, 0], 0.12);
  approx(effHalf.improvementPct, 50, 0.01, 'áp nửa delta -> cải thiện 50%');
  console.log(`  (corrective 90°: lệch max ${eff.maxDeviationBeforeMm} -> ${eff.maxDeviationAfterMm} mm, improvement ${eff.improvementPct}%)`);
});
check('85 amount 0,5: cải thiện đúng 50%; tắt shape: 0 đỉnh đổi; không mutate input', () => {
  const snap = JSON.stringify(r90.lbs.positions);
  const half = applyCorrectiveShapes(r90.lbs.positions, [{ ...shape90, amount: 0.5 }], { lowerArm: 90 });
  const eff = measureCorrectiveEffect(r90.dqs.positions, r90.lbs.positions, half.positions, [0, 0, 0], 0.12);
  approx(eff.improvementPct, 50, 0.01, 'amount 0,5 -> 50%');
  approx(eff.maxDeviationAfterMm, 7.6052, 0.01, 'sau amount 0,5 còn 7,6 mm');
  const off = applyCorrectiveShapes(r90.lbs.positions, [toggleCorrectiveShape(shape90, false)], { lowerArm: 90 });
  assert.equal(off.changedVertices, 0, 'tắt shape -> 0 đỉnh đổi');
  assert.equal(off.applied.length, 0, 'tắt shape -> applied rỗng');
  assert.equal(JSON.stringify(r90.lbs.positions), snap, 'input không bị mutate');
  assert.equal(setCorrectiveAmount(shape90, 1.5).amount, 1, 'set amount kẹp 1');
  assert.equal(setCorrectiveAmount(shape90, -1).amount, 0, 'set amount kẹp 0');
  assert.equal(toggleCorrectiveShape(shape90, true).enabled, true);
});
check('85 serialize/deserialize: JSON round-trip giữ nguyên shape', () => {
  const text = serializeCorrectiveShapes([shape90]);
  assert.equal(typeof text, 'string');
  assert.ok(!text.includes('localStorage'), 'không dùng localStorage');
  const back = deserializeCorrectiveShapes(text);
  assert.equal(back.length, 1);
  assert.equal(back[0].name, shape90.name);
  assert.equal(back[0].bone, shape90.bone);
  assert.equal(back[0].angleDeg, shape90.angleDeg);
  assert.equal(back[0].amount, shape90.amount);
  assert.equal(back[0].enabled, shape90.enabled);
  assert.deepEqual(back[0].deltaPositions, shape90.deltaPositions);
  assert.throws(() => deserializeCorrectiveShapes('khong phai json'), /JSON không hợp lệ/);
  assert.throws(() => deserializeCorrectiveShapes('{"a":1}'), /mảng shape/);
});
check('85 poseSpaceDeformationForShapes: delta gộp = delta shape khi activation 1', () => {
  const deltas = poseSpaceDeformationForShapes([shape90], { lowerArm: 90 });
  const keys = Object.keys(deltas);
  assert.equal(keys.length, 22, '22 đỉnh có delta');
  const vi = keys[0];
  assert.deepEqual(
    deltas[vi].map((v) => +v.toFixed(6)),
    shape90.deltaPositions[vi],
    'delta gộp = delta shape (activation 1, amount 1)',
  );
  const none = poseSpaceDeformationForShapes([shape90], { lowerArm: 0 });
  assert.deepEqual(none, {}, 'góc 0 -> không delta');
  const off = poseSpaceDeformationForShapes([toggleCorrectiveShape(shape90, false)], { lowerArm: 90 });
  assert.deepEqual(off, {}, 'shape tắt -> không delta');
});

// ===========================================================================
// 86 — (a) SKIN SLIDE + STRETCH
// ===========================================================================
check('86 đối chứng slide: không deform -> trượt 0 mm', () => {
  const s = measureSkinSlide(arm.positions, arm.positions, [0, 0, 0], [1, 0, 0], 0.12);
  assert.equal(s.maxAbsSlideMm, 0, 'slide control = 0');
  assert.equal(s.vertexCount, 40, '40 đỉnh trong vùng khớp');
});
check('86 slide LBS-vs-DQS: 90° trượt max 14,8942 mm, 120° trượt hơn (25,4715 mm)', () => {
  const s90 = measureSkinSlide(r90.dqs.positions, r90.lbs.positions, [0, 0, 0], [1, 0, 0], 0.12);
  approx(s90.maxAbsSlideMm, 14.8942, 0.01, 'slide max 90°');
  approx(s90.meanAbsSlideMm, 4.4282, 0.01, 'slide mean 90°');
  const s120 = measureSkinSlide(r120.dqs.positions, r120.lbs.positions, [0, 0, 0], [1, 0, 0], 0.12);
  approx(s120.maxAbsSlideMm, 25.4715, 0.01, 'slide max 120°');
  assert.ok(s120.maxAbsSlideMm > s90.maxAbsSlideMm, 'gập sâu hơn -> trượt nhiều hơn');
  assert.ok(s120.meanAbsSlideMm > s90.meanAbsSlideMm, 'mean slide tăng theo góc');
  console.log(`  (slide dọc trục X: 90° max ${s90.maxAbsSlideMm} mm, 120° max ${s120.maxAbsSlideMm} mm)`);
});
check('86 applySkinSlide: gập 90° trượt max 9,7993 mm, 32 đỉnh đổi; amount 0 -> 0', () => {
  assert.equal(SLIDE_K_86, 0.1, 'hệ số mô hình trượt = 0,1');
  const slid = applySkinSlide(arm.positions, { jointPos: [0, 0, 0], axis: [1, 0, 0], bendAngleDeg: 90, amount: 1, radius: 0.12 });
  approx(slid.maxSlideMm, 9.7993, 0.01, 'applySlide max 90°');
  assert.equal(slid.changedVertices, 32, '32 đỉnh trong vùng trượt đổi');
  const measured = measureSkinSlide(arm.positions, slid.positions, [0, 0, 0], [1, 0, 0], 0.12);
  approx(measured.maxAbsSlideMm, 9.7993, 0.01, 'đo lại slide sau khi áp = 9,7993 mm');
  const zero = applySkinSlide(arm.positions, { jointPos: [0, 0, 0], axis: [1, 0, 0], bendAngleDeg: 90, amount: 0, radius: 0.12 });
  assert.equal(zero.changedVertices, 0, 'amount 0 -> không trượt');
  assert.throws(() => applySkinSlide(arm.positions, { axis: [1, 0, 0] }), /jointPos/);
});
check('86 stretch: kéo dài 1,2× = giãn 20%, clamp về đúng 10%', () => {
  const stretched = arm.positions.map((p) => [0.3 + (p[0] - 0.3) * 1.2, p[1], p[2]]);
  const ext = axialExtent(arm.positions, [0.3, 0, 0], [-0.3, 0, 0]);
  approx(ext.lengthM, 0.6, 1e-9, 'chiều dài chi rest 0,6 m');
  const m = measureLimbStretch(arm.positions, stretched, [0.3, 0, 0], [-0.3, 0, 0]);
  approx(m.restLengthM, 0.6, 1e-9, 'rest 0,6 m');
  approx(m.deformedLengthM, 0.72, 1e-9, 'sau kéo 0,72 m');
  approx(m.stretchPct, 20, 0.001, 'giãn 20%');
  assert.equal(m.elongated, true);
  const clamped = applyStretchClamp(stretched, arm.positions, [0.3, 0, 0], [-0.3, 0, 0], 10);
  assert.equal(clamped.clamped, true, 'đã clamp');
  approx(clamped.stretchBeforePct, 20, 0.001, 'trước clamp 20%');
  approx(clamped.stretchAfterPct, 10, 0.01, 'sau clamp đúng 10%');
  // Giãn 5% <= giới hạn 10% -> không clamp, giữ nguyên.
  const mild = arm.positions.map((p) => [0.3 + (p[0] - 0.3) * 1.05, p[1], p[2]]);
  const kept = applyStretchClamp(mild, arm.positions, [0.3, 0, 0], [-0.3, 0, 0], 10);
  assert.equal(kept.clamped, false, 'giãn trong giới hạn -> không clamp');
  approx(kept.stretchAfterPct, 5, 0.001, 'giữ 5%');
  const control = measureLimbStretch(arm.positions, arm.positions, [0.3, 0, 0], [-0.3, 0, 0]);
  assert.equal(control.stretchPct, 0, 'đối chứng giãn 0%');
  assert.throws(() => applyStretchClamp(stretched, arm.positions, [0.3, 0, 0], [-0.3, 0, 0], -1), /maxStretchPct/);
});

// ===========================================================================
// 86 — (b) SO SÁNH SONG SONG + HEATMAP + CẢNH BÁO
// ===========================================================================
check('86 side-by-side 90°: 4 biến thể; LBS+corrective = DQS (0,9714), DQS+corr phồng 1,2927', () => {
  const side = comparePosesSideBySide(arm, arm.binding, pose90, joint, [shape90], { lowerArm: 90 });
  assert.equal(side.table.length, 4);
  const get = (m, c) => side.table.find((v) => v.method === m && v.corrective === c);
  approx(get('lbs', false).volumePreserved, 0.719, 0.001, 'lbs');
  approx(get('dqs', false).volumePreserved, 0.9714, 0.001, 'dqs');
  approx(get('lbs', true).volumePreserved, 0.9714, 0.001, 'lbs+corrective = dqs');
  approx(get('lbs', true).maxCollapseMm, 0.0005, 0.001, 'lbs+corrective xẹp ~0');
  approx(get('dqs', true).volumePreserved, 1.2927, 0.001, 'dqs+corrective phồng quá');
  assert.equal(get('lbs', false).maxCollapseMm, 14.809, 'lbs xẹp 14,809 mm');
  // best = gần rest nhất (0,9714), không phải cao nhất (1,2927).
  assert.equal(side.best.method, 'dqs', 'best = dqs');
  assert.equal(side.best.corrective, false, 'best không corrective (DQS đã đủ tốt)');
  approx(side.best.volumePreserved, 0.9714, 0.001, 'best preserved');
  approx(side.restVolumeCm3, 942.809, 0.01, 'rest cm3');
  console.log(`  (side-by-side: LBS 0,719 | DQS 0,9714 | LBS+corr 0,9714 | DQS+corr 1,2927 — best DQS)`);
});
check('86 heatmapColor: 0 = xanh dương, 0,5 = vàng-lục, 1 = đỏ', () => {
  assert.deepEqual(heatmapColor(0), [0, 0, 1]);
  assert.deepEqual(heatmapColor(1), [1, 0, 0]);
  assert.deepEqual(heatmapColor(0.5), [0.5, 1, 0]);
  assert.deepEqual(heatmapColor(0.25), [0, 0.75, 0.25]);
});
check('86 heatmap LBS-vs-DQS 90°: đỉnh đỏ nhất nằm trong vùng blend khớp (24..47)', () => {
  const hm = deformationHeatmap(r90.dqs.positions, r90.lbs.positions);
  approx(hm.maxDeviationMm, 15.2102, 0.01, 'maxDev = delta corrective max');
  assert.ok(hm.hottestVertexIndex >= 24 && hm.hottestVertexIndex <= 47,
    `hottest ${hm.hottestVertexIndex} phải trong vùng blend 24..47`);
  assert.deepEqual(hm.perVertex[hm.hottestVertexIndex].color, [1, 0, 0], 'đỉnh nóng nhất đỏ');
  assert.deepEqual(hm.perVertex[hm.coldestVertexIndex].color, [0, 0, 1], 'đỉnh lạnh nhất xanh');
  assert.equal(hm.coldestDeviationMm, 0, 'đỉnh xa khớp lệch 0 (weight 1 xương)');
  assert.equal(hm.perVertex.length, 72, '72 đỉnh có màu');
  // Heatmap tổng (vs rest): đỉnh xa khớp nhất đỏ nhất (chuyển động rigid).
  const hmRest = deformationHeatmap(arm.positions, r90.lbs.positions);
  approx(hmRest.maxDeviationMm, 430.1163, 0.01, 'maxDev tổng 430 mm');
  assert.equal(hmRest.hottestVertexIndex, 64, 'hottest tổng = vòng cổ tay 64');
  const hm0 = deformationHeatmap(arm.positions, arm.positions);
  assert.equal(hm0.maxDeviationMm, 0, 'đối chứng maxDev 0');
  assert.ok(hm0.perVertex.every((e) => e.color[2] === 1), 'đối chứng toàn xanh');
});
check('86 warn vùng khuỷu LBS 90° (ref DQS): 1 cảnh báo xẹp HIGH 14,809 mm', () => {
  const regions = [{ name: 'elbow', center: [0, 0, 0], radius: 0.12, axis: [0, 0, 1] }];
  const w = warnDeformedRegions(arm.positions, r90.lbs.positions, regions, { referencePositions: r90.dqs.positions });
  assert.equal(w.warningCount, 1, `1 cảnh báo: ${w.warningCount}`);
  assert.equal(w.warnings[0].kind, 'collapse');
  assert.equal(w.warnings[0].severity, 'high', 'ratio 2,96 >= 2 -> high');
  approx(w.warnings[0].value, 14.809, 0.01, 'giá trị xẹp');
  assert.equal(w.warnings[0].threshold, 5, 'ngưỡng mặc định 5 mm');
  approx(w.warnings[0].ratio, 2.9618, 0.01, 'ratio');
  assert.equal(w.worst.kind, 'collapse');
  assert.equal(w.regions[0].vertexCount, 40, '40 đỉnh trong vùng');
  // Ngưỡng nới lên 20 mm -> hết cảnh báo xẹp.
  const loose = warnDeformedRegions(arm.positions, r90.lbs.positions, regions,
    { referencePositions: r90.dqs.positions, collapseMm: 20, displacementMm: 100 });
  assert.equal(loose.warningCount, 0, 'ngưỡng 20 mm -> 0 cảnh báo');
  // Đối chứng: không deform -> 0 cảnh báo.
  const w0 = warnDeformedRegions(arm.positions, arm.positions, regions, { referencePositions: arm.positions });
  assert.equal(w0.warningCount, 0, 'đối chứng 0 cảnh báo');
  console.log(`  (warn 90° ref DQS: collapse HIGH ${w.warnings[0].value} mm, ngưỡng 5 mm)`);
});
check('86 warn ref rest: thêm cảnh báo displacement HIGH 158,11 mm (gồm rigid)', () => {
  const regions = [{ name: 'elbow', center: [0, 0, 0], radius: 0.12, axis: [0, 0, 1] }];
  const w = warnDeformedRegions(arm.positions, r90.lbs.positions, regions, {});
  assert.equal(w.warningCount, 2, '2 cảnh báo khi ref = rest');
  const disp = w.warnings.find((x) => x.kind === 'displacement');
  assert.ok(disp, 'có cảnh báo displacement');
  assert.equal(disp.severity, 'high');
  approx(disp.value, 158.1139, 0.01, 'displacement max trong vùng');
  const r120w = warnDeformedRegions(arm.positions, r120.lbs.positions, regions, { referencePositions: r120.dqs.positions });
  assert.equal(r120w.warnings[0].kind, 'collapse');
  approx(r120w.warnings[0].value, 25, 0.01, '120° xẹp 25 mm');
  assert.ok(r120w.warnings[0].ratio > w.warnings[0].ratio, '120° ratio cảnh báo lớn hơn 90°');
});

// ===========================================================================
console.log('');
console.log(`TEST 85-86-corrective-slide: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
