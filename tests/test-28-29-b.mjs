// tests/test-28-29-b.mjs — RIGA 2.0 (nhóm B: Weight Paint + Skinning)
// Node, không browser, không three. Chạy: node tests/test-28-29-b.mjs
// Kiểm: brush (vùng/bán kính/falloff, không mutate input), normalize,
// limit influences <= 4, mirror L/R, auto weight, LBS vs DQS (giữ thể tích),
// B-Bone cong, corrective, bind/validate, twist, nghịch đảo ma trận.

import {
  paintWeights, paintDraw, paintAdd, paintSubtract, paintErase,
  normalizeWeights, normalizeAll, limitTotalInfluences, mirrorWeights,
  mirrorLeftToRight, automaticWeightGeneration, smoothWeight,
  cleanSmallWeights, weightReport, weightRepair, createWeightData,
  influenceHeatmap, deformationPreview,
} from '../js/riga2/28-weight-paint.js';
import {
  bindMeshToArmature, validateSkinning, linearBlendSkinning,
  dualQuaternionSkinning, deformationQualityPreview, createBBone,
  bbonePointAt, createCorrectiveShapeKey, poseSpaceDeformation,
  detectCorrectivePoses, twistCorrection, invertMatrix4,
  multiplyMatrices4, identityMatrix4, rotationMatrix4, translationMatrix4,
  jointCollapseCorrection,
} from '../js/riga2/29-skinning-dqs.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// Fixture: 10 vertex dọc trục x, 2 xương tay trái/phải đối xứng.
const POSITIONS = [
  [-0.4, 0, 0], [-0.3, 0, 0], [-0.2, 0, 0], [-0.15, 0, 0], [0, 0, 0],
  [0.2, 0, 0], [0.3, 0, 0], [0.4, 0, 0], [-0.3, 0.1, 0], [0.3, 0.1, 0],
];
const BONE_POSITIONS = { arm_L: [-0.3, 0, 0], arm_R: [0.3, 0, 0] };
const BONE_SEGMENTS = {
  arm_L: { head: [-0.4, 0, 0], tail: [0, 0, 0] },
  arm_R: { head: [0, 0, 0], tail: [0.4, 0, 0] },
};
const INDICES = [0, 1, 2, 1, 2, 8, 4, 5, 6, 5, 6, 9];
const base = () => createWeightData(POSITIONS, BONE_POSITIONS, {
  indices: INDICES, boneSegments: BONE_SEGMENTS,
});
const wOf = (d, vi, bone) => d.weights?.[String(vi)]?.[bone] ?? 0;

// 1. Brush draw: đổi weight đúng vùng/bán kính, falloff tâm > mép.
{
  const d0 = base();
  const snap = JSON.stringify(d0.weights);
  const out = paintWeights(d0, {
    bone: 'arm_L', center: [-0.3, 0, 0], radius: 0.15, strength: 1,
    falloff: 'smooth', mode: 'draw', target: 1, autoNormalize: false,
  });
  check('brush: không mutate input', JSON.stringify(d0.weights) === snap);
  check('brush: tâm weight = 1', approx(wOf(out, 1, 'arm_L'), 1), `w=${wOf(out, 1, 'arm_L')}`);
  check('brush: mép trong < tâm (falloff smooth)', wOf(out, 0, 'arm_L') > 0 && wOf(out, 0, 'arm_L') < wOf(out, 1, 'arm_L'),
    `w0=${wOf(out, 0, 'arm_L').toFixed(3)} w1=${wOf(out, 1, 'arm_L').toFixed(3)}`);
  check('brush: ngoài bán kính không đổi', approx(wOf(out, 4, 'arm_L'), 0) && approx(wOf(out, 6, 'arm_L'), 0));
  check('brush: vertex đúng mép (falloff=0) không đổi', approx(wOf(out, 3, 'arm_L'), 0));
}
// 2. Add / subtract / erase.
{
  const d = paintDraw(base(), { bone: 'arm_L', center: [-0.3, 0, 0], radius: 0.15, strength: 1, target: 1, autoNormalize: false });
  const added = paintAdd(d, { bone: 'arm_L', center: [-0.3, 0, 0], radius: 0.15, strength: 0.2, autoNormalize: false });
  check('brush add: tăng weight', wOf(added, 0, 'arm_L') > wOf(d, 0, 'arm_L'));
  const sub = paintSubtract(d, { bone: 'arm_L', center: [-0.3, 0, 0], radius: 0.15, strength: 0.5, autoNormalize: false });
  check('brush subtract: giảm weight', wOf(sub, 1, 'arm_L') < wOf(d, 1, 'arm_L'));
  const erased = paintErase(d, { bone: 'arm_L', center: [-0.3, 0, 0], radius: 0.15, strength: 1, autoNormalize: false });
  check('brush erase: về 0 ở tâm', approx(wOf(erased, 1, 'arm_L'), 0));
}
// 3. Normalize: tổng mỗi vertex = 1 ± 0.001.
{
  const d = base();
  d.weights = { 0: { arm_L: 0.8, arm_R: 0.8 }, 1: { arm_L: 0.2 }, 5: { arm_L: 0.3, arm_R: 0.3, other: 0.3 } };
  const out = normalizeAll(d);
  const sums = [0, 1, 5].map((vi) => Object.values(out.weights[String(vi)]).reduce((s, v) => s + v, 0));
  check('normalize: tổng = 1 ± 0.001', sums.every((s) => Math.abs(s - 1) <= 0.001),
    `sums=${sums.map((s) => s.toFixed(4)).join(', ')}`);
  const locked = normalizeWeights(d, { mode: 'all' });
  void locked;
}
// 4. Limit influences <= 4, normalize lại.
{
  const d = base();
  d.weights = { 0: { b1: 0.3, b2: 0.25, b3: 0.2, b4: 0.1, b5: 0.1, b6: 0.05 } };
  const out = limitTotalInfluences(d, 4);
  const keys = Object.keys(out.weights['0']);
  const sum = Object.values(out.weights['0']).reduce((s, v) => s + v, 0);
  check('limit influences: <= 4', keys.length <= 4, `n=${keys.length}`);
  check('limit influences: giữ 4 lớn nhất', keys.includes('b1') && keys.includes('b4') && !keys.includes('b6'));
  check('limit influences: normalize lại tổng = 1', Math.abs(sum - 1) <= 0.001, `sum=${sum.toFixed(4)}`);
}
// 5. Mirror L -> R theo vị trí vertex.
{
  const painted = paintDraw(base(), { bone: 'arm_L', center: [-0.3, 0, 0], radius: 0.15, strength: 1, target: 1, autoNormalize: false });
  const mirrored = mirrorLeftToRight(painted, { by: 'vertexPosition', axis: 'x' });
  check('mirror L->R: vertex phải có weight arm_R', wOf(mirrored, 7, 'arm_R') > 0.5,
    `w(7,arm_R)=${wOf(mirrored, 7, 'arm_R').toFixed(3)}`);
  check('mirror L->R: vertex trái giữ arm_L', wOf(mirrored, 1, 'arm_L') > 0.5);
  const byName = mirrorWeights(painted, { by: 'boneName', direction: 'leftToRight' });
  check('mirror by boneName: cùng vertex có arm_R', wOf(byName, 1, 'arm_R') > 0);
}
// 6. Auto weight: vertex gần xương nào thì weight xương đó lớn nhất.
{
  const out = automaticWeightGeneration(base(), { envelopeRadius: 0.3 });
  const wL = wOf(out, 0, 'arm_L'); const wR = wOf(out, 0, 'arm_R');
  check('auto weight: vertex trái dominant arm_L', wL > wR && wL > 0.5, `arm_L=${wL.toFixed(3)} arm_R=${wR.toFixed(3)}`);
  const wL7 = wOf(out, 7, 'arm_L'); const wR7 = wOf(out, 7, 'arm_R');
  check('auto weight: vertex phải dominant arm_R', wR7 > wL7 && wR7 > 0.5, `arm_L=${wL7.toFixed(3)} arm_R=${wR7.toFixed(3)}`);
  const rep = weightReport(out);
  check('auto weight: report 0 vertex 0 weight', rep.zeroWeightVertices === 0, `zero=${rep.zeroWeightVertices}`);
}
// 7. Smooth giữ tổng = 1.
{
  const d = base();
  d.weights = { 0: { arm_L: 1 }, 1: { arm_L: 0.2, arm_R: 0.8 }, 2: { arm_R: 1 }, 8: { arm_L: 0.5, arm_R: 0.5 } };
  const out = smoothWeight(d, 'arm_L', { strength: 0.5 });
  const bad = [0, 1, 2, 8].filter((vi) => {
    const s = Object.values(out.weights[String(vi)] || {}).reduce((a, v) => a + v, 0);
    return Math.abs(s - 1) > 0.001;
  });
  check('smooth: tổng weight vẫn = 1', bad.length === 0, `bad=${bad.join(',')}`);
}
// 8. LBS vs DQS: gập 120°, DQS giữ thể tích tốt hơn.
{
  const ring = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [0.1 * Math.cos(a), 0.1 * Math.sin(a), 0];
  });
  const mesh = { positions: ring, bonePositions: { upperArm: [0, 0, 0], lowerArm: [0, 0, 0] } };
  const weights = {};
  ring.forEach((_, i) => { weights[String(i)] = { upperArm: 0.5, lowerArm: 0.5 }; });
  const binding = { weights, inverseBindMatrices: { upperArm: identityMatrix4(), lowerArm: identityMatrix4() } };
  const pose = { upperArm: identityMatrix4(), lowerArm: rotationMatrix4([0, 0, 1], 120) };
  const q = deformationQualityPreview(mesh, binding, pose, [0, 0, 0], { jointRadius: 0.15 });
  check('DQS giữ thể tích tốt hơn LBS ở gập 120°', q.dqs.preserved > q.lbs.preserved,
    `lbs preserved=${q.dqs ? q.lbs.preserved : '?'} dqs preserved=${q.dqs.preserved}`);
  check('DQS preserved > 0.9', q.dqs.preserved > 0.9, `dqs=${q.dqs.preserved}`);
  check('LBS xẹp rõ (preserved ~0.5)', q.lbs.preserved < 0.8, `lbs=${q.lbs.preserved}`);
  check('quality preview chọn dqs', q.better === 'dqs');
  const lbs = linearBlendSkinning(ring, weights, pose, binding.inverseBindMatrices);
  const dqs = dualQuaternionSkinning(ring, weights, pose, binding.inverseBindMatrices);
  check('LBS và DQS đều trả đủ vertex', lbs.positions.length === 8 && dqs.positions.length === 8);
}
// 9. B-Bone cong.
{
  const bb = createBBone({ name: 'spine_b', segments: 3, curveIn: 0.5, curveOut: 0.5 });
  const head = [0, 0, 0]; const tail = [1, 0, 0];
  const p0 = bbonePointAt(bb, head, tail, 0).point;
  const p1 = bbonePointAt(bb, head, tail, 1).point;
  const mid = bbonePointAt(bb, head, tail, 0.5).point;
  check('B-Bone: đầu = head', approx(p0[0], 0) && approx(p0[1], 0));
  check('B-Bone: cuối = tail', approx(p1[0], 1) && approx(p1[1], 0));
  check('B-Bone: giữa cong lệch khỏi đường thẳng', Math.abs(mid[1]) > 0.05, `midY=${mid[1].toFixed(3)}`);
  const straight = createBBone({ curveIn: 0, curveOut: 0 });
  const midS = bbonePointAt(straight, head, tail, 0.5).point;
  check('B-Bone: curve 0 thì thẳng', approx(midS[0], 0.5) && approx(midS[1], 0, 1e-9));
}
// 10. Corrective shape keys.
{
  const sk = createCorrectiveShapeKey({ bone: 'lowerArm_L', angleDeg: 120, deltaPositions: { 0: [0, 0.1, 0] } });
  const atHalf = poseSpaceDeformation([sk], { lowerArm_L: 60 });
  check('corrective: kích hoạt 50% ở nửa góc', atHalf['0'] && approx(atHalf['0'][1], 0.05, 1e-6),
    `dy=${atHalf['0']?.[1]}`);
  const atZero = poseSpaceDeformation([sk], { lowerArm_L: 0 });
  check('corrective: 0% ở góc 0', Object.keys(atZero).length === 0);
  const detected = detectCorrectivePoses([{ joint: 'elbow', bone: 'lowerArm_L', angleDeg: 120 }]);
  check('corrective detection: góc 120° được đề xuất', detected.length === 1 && detected[0].severity === 'high');
  const none = detectCorrectivePoses([{ joint: 'elbow', bone: 'lowerArm_L', angleDeg: 30 }]);
  check('corrective detection: góc 30° không đề xuất', none.length === 0);
  const collapse = jointCollapseCorrection(120);
  check('joint collapse: gập 120° xẹp còn cos(60°)=0.5', approx(collapse.collapseFactor, 0.5, 1e-3),
    `collapse=${collapse.collapseFactor}`);
}
// 11. Bind mesh -> armature + validate.
{
  const skeleton = {
    bones: [
      { name: 'upperArm_L', parent: null, pos: [-0.3, 0.3, 0] },
      { name: 'lowerArm_L', parent: 'upperArm_L', pos: [0, -0.3, 0] },
    ],
  };
  const mesh = { positions: POSITIONS, bonePositions: BONE_POSITIONS };
  const binding = bindMeshToArmature(mesh, skeleton, { envelopeRadius: 1.0 });
  const v = validateSkinning(binding, mesh);
  check('bind: validateSkinning ok', v.ok, `issues=${v.issues.join('; ')}`);
  check('bind: jointIndices có đủ vertex', Object.keys(binding.jointIndices).length === POSITIONS.length);
  check('bind: inverseBindMatrices đủ xương', Object.keys(binding.inverseBindMatrices).length === 2);
}
// 12. Twist + ma trận.
{
  const tw = twistCorrection(90, 3, 'linear');
  check('twist: tổng = góc gốc', approx(tw.reduce((s, v) => s + v, 0), 90, 1e-6) && tw.length === 3,
    `tw=[${tw.join(', ')}]`);
  const m = translationMatrix4(1, 2, 3);
  const inv = invertMatrix4(m);
  const prod = multiplyMatrices4(m, inv);
  const ident = identityMatrix4();
  check('matrix: M * M^-1 = I', prod.every((v, i) => approx(v, ident[i], 1e-9)));
}
// 13. Clean small weights + repair + heatmap + deformation preview (28).
{
  const d = base();
  d.weights = { 0: { arm_L: 0.005, arm_R: 0.995 }, 1: { arm_L: 1 } };
  const cleaned = cleanSmallWeights(d, 0.01);
  check('cleanSmallWeights: xóa weight < 0.01', !('arm_L' in (cleaned.weights['0'] || {})));
  const broken = base();
  broken.weights = { 0: { arm_L: 0.6, arm_R: 0.6 } };
  const repaired = weightRepair(broken);
  const s = Object.values(repaired.weights['0']).reduce((a, v) => a + v, 0);
  check('weightRepair: normalize lại tổng = 1', Math.abs(s - 1) <= 0.001, `sum=${s.toFixed(4)}`);
  const heat = influenceHeatmap(repaired);
  check('heatmap: trả đủ vertex + heat 0..1', heat.length === POSITIONS.length && heat.every((h) => h.heat >= 0 && h.heat <= 1));
  const moved = deformationPreview(repaired, { arm_L: translationMatrix4(0.1, 0, 0), arm_R: identityMatrix4() });
  check('deformationPreview (28): vertex có weight arm_L dịch chuyển', moved.maxDisplacement > 0.05,
    `maxDisp=${moved.maxDisplacement}`);
}

console.log(`\nTEST 28-29 (nhóm B): ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
