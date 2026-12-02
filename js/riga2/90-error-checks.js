// 90-error-checks.js — RIGA 2.4 PHA 10.3 ĐÁNH GIÁ LỖI (vượt 2.060 mục)
// 12 kiểm tra lỗi biến dạng, đo THẬT bằng số trên dữ liệu thuần (không DOM,
// không three, không side-effect, không fetch/localStorage). Mỗi hàm trả
// {id, name, value, unit, threshold, severity: 'pass'|'warn'|'fail',
//  score, badVertices, badBones, details, fixHint} — badVertices/badBones
// để viewport tô màu vùng lỗi (integrator nối sau).
// Dùng lại (import, chỉ đọc) module 83 (thể tích vùng khớp, xẹp xuyên tâm)
// và module 84 (thống kê phân bổ xoắn). KHÔNG sửa module nào khác.
// Đơn vị: mét, mm, độ (°), % — ghi rõ trong từng hàm.
// Cách dùng chung: mọi hàm nhận pose/rig BẤT KỲ qua tham số thuần
// (positions/weights/frames), không gắn cứng 1 rig demo — pha "Extreme
// Leg Pose" sau này dùng lại 12 hàm này trên tư thế chân cực hạn.
// Giới hạn thật (nói trước, không giấu):
// - Thể tích vùng khớp đo bằng tetra fan (module 83) là proxy mảnh hở —
//   tỉ lệ giữ thể tích mới là số so sánh chính, số cm³ tuyệt đối chỉ có
//   nghĩa trên cùng fixture/vùng.
// - checkMeshIntersection là kiểm tra xuyên theo KHOẢNG CÁCH ĐỈNH
//   (đỉnh vùng A trong penetrationMm của đỉnh vùng B), KHÔNG phải kiểm
//   tra giao tam giác–tam giác đầy đủ: 2 tam giác có thể giao nhau mà
//   không đỉnh nào gần nhau (trường hợp hiếm với mesh dày); mesh thưa
//   thì giảm penetrationMm sẽ báo sót. Đếm O(n·m) theo cặp vùng.
// - checkWeightLeakage đo khoảng cách đỉnh–ĐIỂM xương (hoặc đoạn xương
//   nếu truyền boneSegments); xương cong/nhiều đoạn thì khoảng cách tới
//   điểm đầu xương chỉ là xấp xỉ.
// RIGA 2.5 (2026-12-02, xem docs/riga25-extreme-leg-thresholds.md):
// - weightLeakage: GIỮ ngưỡng 0,25 m / 0,1; đoạn xương terminal được kéo
//   dài theo hướng xương tới extent mesh (p99 projection, cáp 2× độ dài
//   xương) trước khi đo — weight THẬT CesiumMan đo sai hình học cũ fail
//   809 đỉnh, sau kéo dài còn ≤ 10 đỉnh. boneSegments chấp nhận cả dạng
//   [head, tail] lẫn {head, tail} (Rigapro trả dạng {head, tail}).
// - ankleDistortion: stretch là điểm thành phần RIÊNG, không ép fail khi
//   góc lệch = 0°; stretch ≥ 10% chỉ nâng pass→warn (điểm ≤ 85), không
//   bao giờ đẩy score về đúng ranh nghiêm trọng 50.
// - volumeLoss: mesh HỞ thì severity tối đa warn + ghi chú "mesh hở — số
//   chỉ tham khảo" (tetra fan trên mesh hở cho số vô nghĩa, vd −507% vẫn
//   pass 100 trước đây). Ngưỡng 5%/15% giữ nguyên cho mesh kín.
// - Điều kiện đủ dữ liệu (module 91 áp dụng): vùng đo < 10 đỉnh (hoặc
//   0 tam giác với kiểm tra thể tích) thì skipped, không kết luận 100%
//   mất / 0 mm. Ngưỡng %/mm giữ nguyên.
// - Ngưỡng số THRESHOLDS_90 KHÔNG đổi trong vòng này.
// - checkUnexpectedRotation chỉ kiểm góc từng khớp theo giới hạn sinh lý
//   trong PHYSIOLOGICAL_LIMITS_90 (khớp tên lạ không có trong bảng thì
//   bỏ qua, ghi trong details.skippedBones) — không kiểm phối hợp
//   nhiều khớp (vd khuỷu gập + cổ tay xoắn cùng lúc).

import {
  measureJointVolume,
  measureRadialCollapse,
} from './83-skin-compare.js';
import {
  measureSegmentTwist,
  measureTwistDistribution,
} from './84-volume-twist.js';

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
const round2 = (v) => +v.toFixed(2);
const round4 = (v) => +v.toFixed(4);
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every(Number.isFinite); }
function needPositions(positions, label) {
  if (!Array.isArray(positions) || !positions.length || !positions.every(isVec3)) {
    throw new Error(`${label}: positions cần mảng [[x,y,z],...] không rỗng.`);
  }
}
function needJointPos(jointPos, label) {
  if (!isVec3(jointPos)) throw new Error(`${label}: jointPos [x,y,z] bắt buộc.`);
}

// severityFor(value, warn, fail): value càng lớn càng xấu (mọi kiểm tra
// trong module này đều quy về dạng "cao = xấu": mất thể tích quy về %
// mất, giữ thể tích quy về % mất). warn/fail là ngưỡng (warn < fail).
export function severityFor(value, warn, fail) {
  if (!Number.isFinite(value)) throw new Error('severityFor: value phải là số hữu hạn.');
  if (!(warn < fail)) throw new Error('severityFor: cần warn < fail.');
  if (value <= 0) return 'pass'; // 0 lỗi / không mất / không vượt = pass (kể cả khi warn = 0)
  if (value >= fail) return 'fail';
  if (value >= warn) return 'warn';
  return 'pass';
}
// scoreFor(value, warn, fail): 100 = không lỗi; pass 90–100, warn 60–90,
// fail 60→0 (càng vượt fail càng về 0). warn = 0: mọi value > 0 vào vùng
// warn/fail (dùng cho số lỗi đếm được: 0 lỗi = 100).
export function scoreFor(value, warn, fail) {
  if (value <= 0) return 100;
  if (warn <= 0) {
    if (value >= fail) return Math.max(0, round2(60 - 60 * ((value - fail) / fail)));
    return round2(90 - 30 * (value / fail));
  }
  if (value < warn) return round2(100 - 10 * (value / warn));
  if (value < fail) return round2(90 - 30 * ((value - warn) / (fail - warn)));
  return Math.max(0, round2(60 - 60 * ((value - fail) / fail)));
}
function makeResult(id, name, value, unit, threshold, details, badVertices = [], badBones = [], fixHint = '') {
  const severity = severityFor(value, threshold.warn, threshold.fail);
  return {
    id, name, value: round4(value), unit, threshold: { ...threshold },
    severity, score: scoreFor(value, threshold.warn, threshold.fail),
    badVertices: [...new Set(badVertices)], badBones: [...new Set(badBones)],
    details, fixHint,
  };
}

// Ngưỡng mặc định từng loại (đơn vị ghi trong ERROR_CHECKS_90).
export const THRESHOLDS_90 = Object.freeze({
  shoulderCollapse: { warn: 10, fail: 20, unit: '% thể tích mất' },
  elbowPinching: { warn: 5, fail: 15, unit: 'mm' },
  wristTwist: { warn: 60, fail: 90, unit: '°/đoạn' },
  hipCollapse: { warn: 10, fail: 20, unit: '% thể tích mất' },
  kneePinching: { warn: 5, fail: 15, unit: 'mm' },
  ankleDistortion: { warn: 15, fail: 30, unit: '°' },
  spineStretch: { warn: 5, fail: 10, unit: '%' },
  volumeLoss: { warn: 5, fail: 15, unit: '% thể tích mất' },
  meshIntersection: { warn: 1, fail: 5, unit: 'đỉnh xuyên' },
  weightLeakage: { warn: 1, fail: 10, unit: 'đỉnh rò' },
  unexpectedRotation: { warn: 0, fail: 10, unit: '° vượt giới hạn' },
  boneInfluence: { warn: 1, fail: 10, unit: 'lỗi' },
});

// Danh sách 12 kiểm tra: id, tên, đơn vị, ngưỡng, cách đo (để UI/docs dùng).
export const ERROR_CHECKS_90 = Object.freeze([
  { id: 'shoulderCollapse', name: 'Shoulder Collapse — vai xẹp khi giơ tay', unit: '% thể tích mất', warn: 10, fail: 20, measure: 'Tetra fan vùng vai (module 83) rest vs giơ tay 90°/180°: % thể tích mất; đỉnh xẹp xuyên tâm > 5 mm liệt kê badVertices.' },
  { id: 'elbowPinching', name: 'Elbow Pinching — khuỷu bị kẹp khi gập', unit: 'mm', warn: 5, fail: 15, measure: 'Độ xẹp xuyên tâm mặt trong khuỷu (module 83) khi gập 90°/120°: maxCollapseMm; đỉnh xẹp > 5 mm liệt kê badVertices.' },
  { id: 'wristTwist', name: 'Wrist Twisting — cổ tay xoắn', unit: '°/đoạn', warn: 60, fail: 90, measure: 'Góc xoắn lớn nhất 1 đoạn cẳng tay/cổ tay (module 84 measureSegmentTwist); xoắn dồn 1 đoạn (>60% tổng) nâng mức độ.' },
  { id: 'hipCollapse', name: 'Hip Collapse — hông xẹp khi giơ chân/ngồi', unit: '% thể tích mất', warn: 10, fail: 20, measure: 'Tetra fan vùng hông rest vs giơ chân 90°/ngồi xổm: % thể tích mất; đỉnh xẹp xuyên tâm > 5 mm liệt kê badVertices.' },
  { id: 'kneePinching', name: 'Knee Pinching — gối bị kẹp khi gập', unit: 'mm', warn: 5, fail: 15, measure: 'Độ xẹp xuyên tâm mặt sau gối khi gập 90°/120°: maxCollapseMm; đỉnh xẹp > 5 mm liệt kê badVertices.' },
  { id: 'ankleDistortion', name: 'Ankle Distortion — cổ chân biến dạng', unit: '°', warn: 15, fail: 30, measure: 'Góc lệch hướng bàn chân rest vs xoay/gập (độ) + % giãn vùng cổ chân; đỉnh dịch chuyển > 10 mm liệt kê badVertices.' },
  { id: 'spineStretch', name: 'Spine Stretching — cột sống giãn quá', unit: '%', warn: 5, fail: 10, measure: 'Tổng độ dài đường cột sống (cộng từng đoạn) khi cúi/ngửa/xoay vs rest: % giãn; đoạn giãn > 5% liệt kê badBones.' },
  { id: 'volumeLoss', name: 'Volume Loss — mất thể tích chung', unit: '% thể tích mất', warn: 5, fail: 15, measure: 'Thể tích kín (tetra fan từ trọng tâm) toàn mesh + từng vùng khi chạy clip: % mất; timeline từng frame nếu truyền frames.' },
  { id: 'meshIntersection', name: 'Mesh Intersection — mesh tự xuyên nhau', unit: 'đỉnh xuyên', warn: 1, fail: 5, measure: 'Đếm đỉnh vùng A trong 2 mm của đỉnh vùng B theo từng cặp vùng (tay–thân, chân–chân, cằm–ngực…); liệt kê cặp vùng + đỉnh xuyên.' },
  { id: 'weightLeakage', name: 'Weight Leakage — weight rò sang xương khác', unit: 'đỉnh rò', warn: 1, fail: 10, measure: 'Đỉnh có weight ≥ 0,1 ở xương cách đỉnh > 0,25 m (khoảng cách điểm–xương, hoặc điểm–đoạn nếu có boneSegments): đếm + liệt kê đỉnh/xương rò.' },
  { id: 'unexpectedRotation', name: 'Unexpected Rotation — xoay bất ngờ', unit: '° vượt giới hạn', warn: 0, fail: 10, measure: 'So góc từng khớp theo từng frame clip với giới hạn sinh lý PHYSIOLOGICAL_LIMITS_90: cờ frame xoay ngược (âm) / vượt giới hạn, giá trị = độ vượt lớn nhất.' },
  { id: 'boneInfluence', name: 'Bone Influence Errors — lỗi ảnh hưởng xương', unit: 'lỗi', warn: 1, fail: 10, measure: 'Đếm đỉnh 0 influence + đỉnh tổng weight ≠ 1 (±0,001) + đỉnh quá 4 influence + xương không ảnh hưởng đỉnh nào; liệt kê từng đỉnh/xương.' },
]);

// Giới hạn sinh lý (độ) cho checkUnexpectedRotation: góc gập dương.
// Khuỷu/gối chỉ gập 1 hướng (min 0 = không gập ngược); cổ tay/cổ chân
// 2 hướng có giới hạn; hông/vai rộng hơn. Tên khớp khớp theo chuỗi con
// (không phân biệt hoa/thường): 'elbow'/'knee'/'wrist'/'ankle'/'hip'/
// 'shoulder'/'neck'/'spine'.
export const PHYSIOLOGICAL_LIMITS_90 = Object.freeze({
  elbow: { minDeg: 0, maxDeg: 145, note: 'khuỷu chỉ gập 1 hướng, tối đa ~145°' },
  knee: { minDeg: 0, maxDeg: 140, note: 'gối chỉ gập 1 hướng, tối đa ~140°' },
  wrist: { minDeg: -70, maxDeg: 70, note: 'cổ tay gập/duỗi ±70°' },
  ankle: { minDeg: -50, maxDeg: 50, note: 'cổ chân gập/duỗi ±50°' },
  hip: { minDeg: -30, maxDeg: 120, note: 'hông duỗi -30° / gập 120°' },
  shoulder: { minDeg: -180, maxDeg: 180, note: 'vai xoay rộng, cờ chỉ khi vượt ±180°' },
  neck: { minDeg: -60, maxDeg: 60, note: 'cổ nghiêng/xoay ±60°' },
  spine: { minDeg: -40, maxDeg: 40, note: 'cột sống cúi/ngửa ±40° mỗi đoạn' },
});

// --- helper nội bộ ---------------------------------------------------------
// Đo mất thể tích vùng khớp (tetra fan module 83) + xẹp xuyên tâm.
function volumeCollapse(restPositions, deformedPositions, indices, jointPos, axis, radius) {
  const restVol = measureJointVolume(restPositions, indices || [], jointPos, radius);
  const deformedVol = measureJointVolume(deformedPositions, indices || [], jointPos, radius);
  const preserved = restVol.volumeM3 > 1e-12 ? deformedVol.volumeM3 / restVol.volumeM3 : 0;
  const collapse = measureRadialCollapse(restPositions, deformedPositions, jointPos, axis, radius);
  return { restVol, deformedVol, preserved, lostPct: (1 - preserved) * 100, collapse };
}
// Đỉnh trong vùng (cách jointPos <= radius) có xẹp > collapseWarnMm.
function collapsedVertices(collapse, collapseWarnMm = 5) {
  return collapse.perVertex.filter((v) => v.collapseMm > collapseWarnMm).map((v) => v.vertexIndex);
}

// ------------------------------------------------------------- 1. VAI ---
// checkShoulderCollapse(restPositions, deformedPositions, indices, jointPos,
//   opts): opts {radius 0.15, axis [0,0,1], armAngleDeg}.
// value = % thể tích vùng vai mất khi giơ tay (warn 10 / fail 20).
export function checkShoulderCollapse(restPositions, deformedPositions, indices, jointPos, opts = {}) {
  needPositions(restPositions, 'checkShoulderCollapse(rest)');
  needPositions(deformedPositions, 'checkShoulderCollapse(deformed)');
  needJointPos(jointPos, 'checkShoulderCollapse');
  const radius = opts.radius ?? 0.15;
  if (!(radius > 0)) throw new Error('checkShoulderCollapse: radius phải > 0.');
  const axis = opts.axis || [0, 0, 1];
  const m = volumeCollapse(restPositions, deformedPositions, indices, jointPos, axis, radius);
  const bad = collapsedVertices(m.collapse, 5);
  return makeResult('shoulderCollapse', 'Shoulder Collapse', m.lostPct, '%',
    { warn: opts.warnPct ?? THRESHOLDS_90.shoulderCollapse.warn, fail: opts.failPct ?? THRESHOLDS_90.shoulderCollapse.fail },
    {
      armAngleDeg: opts.armAngleDeg ?? null,
      restVolumeM3: m.restVol.volumeM3, restVolumeCm3: m.restVol.volumeCm3,
      deformedVolumeM3: m.deformedVol.volumeM3, deformedVolumeCm3: m.deformedVol.volumeCm3,
      preservedRatio: round4(m.preserved), lostPct: round4(m.lostPct),
      maxCollapseMm: m.collapse.maxCollapseMm, meanCollapseMm: m.collapse.meanCollapseMm,
      regionVertexCount: m.collapse.vertexCount, regionTriangleCount: m.restVol.triangleCount,
      collapsedVertexCount: bad.length,
    }, bad, [],
    'Vai xẹp: thêm corrective shape vai ở góc giơ tay (module 85) hoặc bù thể tích bulge (module 84 compensateJointVolume, amount 0,5–1); kiểm lại weight vai — đỉnh vai không được blend quá 50% sang xương thân.');
}

// ---------------------------------------------------------- 2. KHUỶU ---
// checkElbowPinching(restPositions, deformedPositions, jointPos, axis,
//   opts): opts {radius 0.12, bendAngleDeg, limbDir [1,0,0] (hướng cẳng
//   tay lúc duỗi), bendDir (hướng gập, mặc định cross(axis, limbDir))}.
// value = maxCollapseMm mặt trong khuỷu (warn 5 / fail 15 mm).
export function checkElbowPinching(restPositions, deformedPositions, jointPos, axis, opts = {}) {
  needPositions(restPositions, 'checkElbowPinching(rest)');
  needPositions(deformedPositions, 'checkElbowPinching(deformed)');
  needJointPos(jointPos, 'checkElbowPinching');
  if (!isVec3(axis)) throw new Error('checkElbowPinching: axis [x,y,z] bắt buộc.');
  const radius = opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('checkElbowPinching: radius phải > 0.');
  const collapse = measureRadialCollapse(restPositions, deformedPositions, jointPos, axis, radius);
  // Mặt trong = phía bàn tay gập tới: bendDir = cross(axis, limbDir).
  const limbDir = norm(opts.limbDir || [1, 0, 0]);
  const bendDir = norm(opts.bendDir || cross(axis, limbDir));
  const inner = collapse.perVertex.filter((v) => {
    const rel = sub(restPositions[v.vertexIndex], jointPos);
    return dot(rel, bendDir) < 0 && v.collapseMm > 5;
  }).map((v) => v.vertexIndex);
  const bad = collapse.perVertex.filter((v) => v.collapseMm > 5).map((v) => v.vertexIndex);
  return makeResult('elbowPinching', 'Elbow Pinching', collapse.maxCollapseMm, 'mm',
    { warn: opts.warnMm ?? THRESHOLDS_90.elbowPinching.warn, fail: opts.failMm ?? THRESHOLDS_90.elbowPinching.fail },
    {
      bendAngleDeg: opts.bendAngleDeg ?? null,
      maxCollapseMm: collapse.maxCollapseMm, meanCollapseMm: collapse.meanCollapseMm,
      regionVertexCount: collapse.vertexCount,
      innerSideVertexCount: inner.length,
      innerSideVertices: inner,
    }, bad, [],
    'Khuỷu kẹp: dùng DQS thay LBS ở khớp khuỷu (module 83: DQS giữ ~97% thể tích vs LBS ~72% ở 90°) hoặc thêm corrective shape khuỷu 120° (module 85); tránh weight 50/50 dồn 1 vòng đỉnh duy nhất — trải blend qua ≥ 3 vòng đỉnh.');
}

// --------------------------------------------------------- 3. CỔ TAY ---
// checkWristTwist(segmentAnglesDeg, opts): angles = góc xoắn từng đoạn
// cẳng tay/cổ tay (độ, đo thật từ pose). opts {segmentNames, warnDeg 60,
// failDeg 90}. value = góc lớn nhất 1 đoạn; xoắn dồn 1 đoạn nâng mức độ.
export function checkWristTwist(segmentAnglesDeg, opts = {}) {
  if (!Array.isArray(segmentAnglesDeg) || !segmentAnglesDeg.length) {
    throw new Error('checkWristTwist: segmentAnglesDeg cần ít nhất 1 góc.');
  }
  if (!segmentAnglesDeg.every(Number.isFinite)) throw new Error('checkWristTwist: góc phải là số hữu hạn.');
  const stats = measureSegmentTwist(segmentAnglesDeg);
  const warn = opts.warnDeg ?? THRESHOLDS_90.wristTwist.warn;
  const fail = opts.failDeg ?? THRESHOLDS_90.wristTwist.fail;
  const names = opts.segmentNames || segmentAnglesDeg.map((_, i) => `forearm_twist_${i}`);
  const badBones = segmentAnglesDeg.map((a, i) => (Math.abs(a) > warn ? names[i] : null)).filter(Boolean);
  const result = makeResult('wristTwist', 'Wrist Twisting', stats.maxDeg, '°',
    { warn, fail },
    {
      totalTwistDeg: stats.totalDeg, meanAngleDeg: stats.meanDeg,
      minAngleDeg: stats.minDeg, maxAngleDeg: stats.maxDeg,
      maxDeviationDeg: stats.maxDeviationDeg,
      concentrated: stats.concentrated,
      even: stats.maxDeviationDeg <= (opts.toleranceDeg ?? 0.5),
      segmentCount: stats.count, anglesDeg: [...segmentAnglesDeg],
    }, [], badBones,
    'Cổ tay xoắn dồn 1 khớp: chia xoắn đều qua 2–3 xương twist (module 84 createTwistChain, mode smooth) hoặc thêm xương twist cẳng tay; cổ tay thật xoắn tối đa ~90° tổng, không dồn 1 đoạn quá 60°.');
  // Xoắn dồn 1 đoạn (>60% tổng) là lỗi dù max chưa tới fail: nâng pass→warn.
  if (stats.concentrated && result.severity === 'pass') {
    result.severity = 'warn';
    result.score = Math.min(result.score, 85);
    result.details.concentratedUpgrade = 'pass→warn vì xoắn dồn 1 đoạn';
  }
  return result;
}
// checkWristTwistTotal(totalTwistDeg, segments, opts): khi chỉ biết tổng
// góc xoắn + số đoạn — chia theo mode module 84 rồi kiểm như trên.
export function checkWristTwistTotal(totalTwistDeg, segments = 2, opts = {}) {
  if (!Number.isFinite(totalTwistDeg)) throw new Error('checkWristTwistTotal: totalTwistDeg phải là số hữu hạn.');
  const dist = measureTwistDistribution(totalTwistDeg, segments, opts);
  const r = checkWristTwist(dist.angles, opts);
  r.details.distributionMode = dist.mode;
  r.details.distributionEven = dist.even;
  return r;
}

// ------------------------------------------------------------- 4. HÔNG ---
// checkHipCollapse(restPositions, deformedPositions, indices, jointPos,
//   opts): như vai nhưng vùng hông, radius mặc định 0.18.
// value = % thể tích vùng hông mất (warn 10 / fail 20).
export function checkHipCollapse(restPositions, deformedPositions, indices, jointPos, opts = {}) {
  needPositions(restPositions, 'checkHipCollapse(rest)');
  needPositions(deformedPositions, 'checkHipCollapse(deformed)');
  needJointPos(jointPos, 'checkHipCollapse');
  const radius = opts.radius ?? 0.18;
  if (!(radius > 0)) throw new Error('checkHipCollapse: radius phải > 0.');
  const axis = opts.axis || [0, 0, 1];
  const m = volumeCollapse(restPositions, deformedPositions, indices, jointPos, axis, radius);
  const bad = collapsedVertices(m.collapse, 5);
  return makeResult('hipCollapse', 'Hip Collapse', m.lostPct, '%',
    { warn: opts.warnPct ?? THRESHOLDS_90.hipCollapse.warn, fail: opts.failPct ?? THRESHOLDS_90.hipCollapse.fail },
    {
      legAngleDeg: opts.legAngleDeg ?? null, pose: opts.pose ?? null,
      restVolumeM3: m.restVol.volumeM3, restVolumeCm3: m.restVol.volumeCm3,
      deformedVolumeM3: m.deformedVol.volumeM3, deformedVolumeCm3: m.deformedVol.volumeCm3,
      preservedRatio: round4(m.preserved), lostPct: round4(m.lostPct),
      maxCollapseMm: m.collapse.maxCollapseMm, meanCollapseMm: m.collapse.meanCollapseMm,
      regionVertexCount: m.collapse.vertexCount, regionTriangleCount: m.restVol.triangleCount,
      collapsedVertexCount: bad.length,
    }, bad, [],
    'Hông xẹp: thêm corrective shape hông ở tư thế ngồi xổm/giơ chân (module 85) hoặc bù bulge (module 84); kiểm weight hông — đỉnh mông/đùi không được blend quá 50% sang xương thân khi ngồi.');
}

// ------------------------------------------------------------ 5. GỐI ---
// checkKneePinching(restPositions, deformedPositions, jointPos, axis,
//   opts): như khuỷu nhưng mặt SAU gối, radius mặc định 0.12.
// value = maxCollapseMm (warn 5 / fail 15 mm).
export function checkKneePinching(restPositions, deformedPositions, jointPos, axis, opts = {}) {
  needPositions(restPositions, 'checkKneePinching(rest)');
  needPositions(deformedPositions, 'checkKneePinching(deformed)');
  needJointPos(jointPos, 'checkKneePinching');
  if (!isVec3(axis)) throw new Error('checkKneePinching: axis [x,y,z] bắt buộc.');
  const radius = opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('checkKneePinching: radius phải > 0.');
  const collapse = measureRadialCollapse(restPositions, deformedPositions, jointPos, axis, radius);
  const limbDir = norm(opts.limbDir || [1, 0, 0]);
  const bendDir = norm(opts.bendDir || cross(axis, limbDir));
  const back = collapse.perVertex.filter((v) => {
    const rel = sub(restPositions[v.vertexIndex], jointPos);
    return dot(rel, bendDir) > 0 && v.collapseMm > 5;
  }).map((v) => v.vertexIndex);
  const bad = collapse.perVertex.filter((v) => v.collapseMm > 5).map((v) => v.vertexIndex);
  return makeResult('kneePinching', 'Knee Pinching', collapse.maxCollapseMm, 'mm',
    { warn: opts.warnMm ?? THRESHOLDS_90.kneePinching.warn, fail: opts.failMm ?? THRESHOLDS_90.kneePinching.fail },
    {
      bendAngleDeg: opts.bendAngleDeg ?? null,
      maxCollapseMm: collapse.maxCollapseMm, meanCollapseMm: collapse.meanCollapseMm,
      regionVertexCount: collapse.vertexCount,
      backSideVertexCount: back.length,
      backSideVertices: back,
    }, bad, [],
    'Gối kẹp: dùng DQS thay LBS ở khớp gối (module 83) hoặc thêm corrective shape gối 120° (module 85); trải weight blend qua ≥ 3 vòng đỉnh quanh gối, đừng dồn 1 vòng.');
}

// --------------------------------------------------------- 6. CỔ CHÂN ---
// checkAnkleDistortion(restPositions, deformedPositions, jointPos, axis,
//   opts): opts {radius 0.1, footDirRest [x,y,z], footDirDeformed [x,y,z]
//   (hướng bàn chân — lấy từ trọng tâm mu bàn chân trừ jointPos),
//   rotationDeg (dùng khi không có 2 hướng chân)}.
// value = góc lệch hướng bàn chân (độ, warn 15 / fail 30).
export function checkAnkleDistortion(restPositions, deformedPositions, jointPos, axis, opts = {}) {
  needPositions(restPositions, 'checkAnkleDistortion(rest)');
  needPositions(deformedPositions, 'checkAnkleDistortion(deformed)');
  needJointPos(jointPos, 'checkAnkleDistortion');
  const radius = opts.radius ?? 0.1;
  if (!(radius > 0)) throw new Error('checkAnkleDistortion: radius phải > 0.');
  let deviationDeg;
  if (isVec3(opts.footDirRest) && isVec3(opts.footDirDeformed)) {
    const a = norm(opts.footDirRest); const b = norm(opts.footDirDeformed);
    deviationDeg = (Math.acos(clamp(dot(a, b), -1, 1)) * 180) / Math.PI;
  } else if (Number.isFinite(opts.rotationDeg)) {
    deviationDeg = Math.abs(opts.rotationDeg);
  } else {
    throw new Error('checkAnkleDistortion: cần footDirRest + footDirDeformed, hoặc rotationDeg.');
  }
  // % giãn vùng cổ chân: khoảng cách trung bình tới khớp rest vs deformed.
  const region = restPositions.map((p, i) => ({ p, q: deformedPositions[i], i }))
    .filter(({ p }) => dist(p, jointPos) <= radius);
  let stretchPct = 0; let maxDispMm = 0;
  const bad = [];
  if (region.length) {
    const restMean = region.reduce((s, { p }) => s + dist(p, jointPos), 0) / region.length;
    const defMean = region.reduce((s, { q }) => s + dist(q, jointPos), 0) / region.length;
    stretchPct = restMean > 1e-9 ? ((defMean - restMean) / restMean) * 100 : 0;
    region.forEach(({ p, q, i }) => {
      const dMm = dist(p, q) * 1000;
      maxDispMm = Math.max(maxDispMm, dMm);
      if (dMm > 10) bad.push(i);
    });
  }
  const result = makeResult('ankleDistortion', 'Ankle Distortion', deviationDeg, '°',
    { warn: opts.warnDeg ?? THRESHOLDS_90.ankleDistortion.warn, fail: opts.failDeg ?? THRESHOLDS_90.ankleDistortion.fail },
    {
      rotationDeg: opts.rotationDeg ?? null,
      deviationDeg: round4(deviationDeg),
      stretchPct: round4(stretchPct), maxDisplacementMm: round4(maxDispMm),
      regionVertexCount: region.length,
      // Stretch là điểm thành phần RIÊNG (không phải fail góc): ngưỡng
      // phụ 10%/20% như cũ, nhưng chỉ để phân loại thành phần.
      stretchSeverity: stretchPct >= 20 ? 'fail' : stretchPct >= 10 ? 'warn' : 'pass',
      stretchWarnPct: THRESHOLDS_90.spineStretch.warn,
    }, bad, [],
    'Cổ chân lệch/giãn: kiểm weight bàn chân — đỉnh gót không được dính weight cẳng chân quá 0,3; giãn > 10% thì clamp stretch (module 86 applyStretchClamp, maxStretchPct 10); xoay bàn chân quá ±50° là vượt giới hạn sinh lý (xem kiểm tra 11).');
  // Giãn vùng cổ chân là điểm thành phần RIÊNG (RIGA 2.5): stretch ≥ 10%
  // chỉ nâng pass→warn (điểm ≤ 85), KHÔNG ép severity fail khi góc lệch
  // = 0° (vd deepLunge CesiumMan: góc 0° mà trước đây vẫn fail chỉ vì
  // stretch 41,79%), và không bao giờ đẩy score về đúng ranh nghiêm
  // trọng 50 — 1 sai số làm tròn không được đổi verdict.
  if (stretchPct >= 10 && result.severity === 'pass') {
    result.severity = 'warn';
    result.score = Math.min(result.score, 85);
    result.details.stretchUpgrade = 'pass→warn vì giãn vùng cổ chân ≥ 10%';
  }
  return result;
}

// ----------------------------------------------------- 7. CỘT SỐNG ---
// checkSpineStretch(restSpinePoints, deformedSpinePoints, opts):
// spinePoints = [[x,y,z],...] dọc cột sống (vd pelvis→chest→neck→head).
// opts {boneNames: ['spine_0',...] (tên từng đoạn)}. value = % giãn
// tổng độ dài cột sống (warn 5 / fail 10).
export function checkSpineStretch(restSpinePoints, deformedSpinePoints, opts = {}) {
  needPositions(restSpinePoints, 'checkSpineStretch(rest)');
  needPositions(deformedSpinePoints, 'checkSpineStretch(deformed)');
  if (restSpinePoints.length !== deformedSpinePoints.length) {
    throw new Error('checkSpineStretch: rest và deformed phải cùng số điểm cột sống.');
  }
  if (restSpinePoints.length < 2) throw new Error('checkSpineStretch: cột sống cần ít nhất 2 điểm.');
  const segLen = (pts) => {
    let total = 0; const segs = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const l = dist(pts[i], pts[i + 1]);
      segs.push(l); total += l;
    }
    return { total, segs };
  };
  const rest = segLen(restSpinePoints);
  const def = segLen(deformedSpinePoints);
  const stretchPct = rest.total > 1e-9 ? ((def.total - rest.total) / rest.total) * 100 : 0;
  const names = opts.boneNames || rest.segs.map((_, i) => `spine_${i}`);
  const perSegment = rest.segs.map((rl, i) => {
    const dl = def.segs[i];
    const pct = rl > 1e-9 ? ((dl - rl) / rl) * 100 : 0;
    return { bone: names[i] || `spine_${i}`, restLengthM: round4(rl), deformedLengthM: round4(dl), stretchPct: round4(pct) };
  });
  const warn = opts.warnPct ?? THRESHOLDS_90.spineStretch.warn;
  const badBones = perSegment.filter((s) => s.stretchPct > warn).map((s) => s.bone);
  return makeResult('spineStretch', 'Spine Stretching', stretchPct, '%',
    { warn, fail: opts.failPct ?? THRESHOLDS_90.spineStretch.fail },
    {
      restLengthM: round4(rest.total), deformedLengthM: round4(def.total),
      stretchPct: round4(stretchPct), segmentCount: rest.segs.length,
      perSegment,
    }, [], badBones,
    'Cột sống giãn quá: bật stretch clamp cho chuỗi cột sống (module 86 applyStretchClamp, maxStretchPct 5–10%) hoặc giảm biên độ cúi/ngửa của clip; kiểm scale xương spine — xương con không được scale > 1,05 so với rest.');
}

// ------------------------------------------- 8. MẤT THỂ TÍCH CHUNG ---
// closedMeshVolume(positions, indices, origin): thể tích kín bằng tetra
// fan từ origin (mặc định trọng tâm mesh): V = Σ dot(a-o, cross(b-o,
// c-o)) / 6. Mesh hở vẫn so được trước/sau trên cùng mesh (proxy như
// module 83), nhưng số tuyệt đối chỉ có nghĩa khi so cùng mesh.
export function closedMeshVolume(positions, indices, origin = null) {
  needPositions(positions, 'closedMeshVolume');
  if (!Array.isArray(indices) || indices.length < 3) {
    throw new Error('closedMeshVolume: indices cần ít nhất 1 tam giác.');
  }
  const o = origin || [
    positions.reduce((s, p) => s + p[0], 0) / positions.length,
    positions.reduce((s, p) => s + p[1], 0) / positions.length,
    positions.reduce((s, p) => s + p[2], 0) / positions.length,
  ];
  let vol = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if (!positions[a] || !positions[b] || !positions[c]) continue;
    vol += dot(sub(positions[a], o), cross(sub(positions[b], o), sub(positions[c], o))) / 6;
  }
  // volumeM3 làm tròn 6 chữ số (như module 83): mesh nhỏ (0,002 m³)
  // mà làm tròn 4 chữ số sẽ sai % mất tới ~2 điểm %.
  const v = Math.abs(vol);
  return { volumeM3: +v.toFixed(6), volumeCm3: round2(v * 1e6), triangleCount: Math.floor(indices.length / 3) };
}
// checkVolumeLoss(restPositions, deformedPositions, indices, opts):
// opts {regions: [{name, center, radius}], frames: [positions,...]
// (timeline — đo % mất từng frame khi chạy clip)}.
// value = % thể tích toàn mesh mất (warn 5 / fail 15).
export function checkVolumeLoss(restPositions, deformedPositions, indices, opts = {}) {
  needPositions(restPositions, 'checkVolumeLoss(rest)');
  needPositions(deformedPositions, 'checkVolumeLoss(deformed)');
  // Cùng origin (trọng tâm rest) cho cả rest và deformed: với mesh KÍN
  // thể tích không phụ thuộc origin (định lý divergence); với mesh hở
  // thì origin chung ít nhất loại bỏ artifact do trọng tâm dịch chuyển.
  const origin = [
    restPositions.reduce((s, p) => s + p[0], 0) / restPositions.length,
    restPositions.reduce((s, p) => s + p[1], 0) / restPositions.length,
    restPositions.reduce((s, p) => s + p[2], 0) / restPositions.length,
  ];
  const restVol = closedMeshVolume(restPositions, indices, origin);
  const defVol = closedMeshVolume(deformedPositions, indices, origin);
  const lostPct = restVol.volumeM3 > 1e-12
    ? ((restVol.volumeM3 - defVol.volumeM3) / restVol.volumeM3) * 100 : 0;
  // Từng vùng (nếu có): % mất thể tích vùng + đỉnh dịch chuyển > 5 mm.
  const perRegion = [];
  const bad = [];
  for (const r of opts.regions || []) {
    if (!isVec3(r.center) || !(r.radius > 0)) continue;
    const m = volumeCollapse(restPositions, deformedPositions, indices, r.center, r.axis || [0, 0, 1], r.radius);
    const regionBad = collapsedVertices(m.collapse, 5);
    perRegion.push({
      name: r.name || 'region',
      restVolumeCm3: m.restVol.volumeCm3, deformedVolumeCm3: m.deformedVol.volumeCm3,
      preservedRatio: round4(m.preserved), lostPct: round4(m.lostPct),
      maxCollapseMm: m.collapse.maxCollapseMm,
      severity: severityFor(m.lostPct, THRESHOLDS_90.volumeLoss.warn, THRESHOLDS_90.volumeLoss.fail),
    });
    if (m.lostPct >= THRESHOLDS_90.volumeLoss.fail) bad.push(...regionBad);
  }
  // Timeline từng frame (nếu truyền frames).
  let timeline = null; let worstFrame = null;
  if (Array.isArray(opts.frames) && opts.frames.length) {
    timeline = opts.frames.map((framePos, fi) => {
      const fv = closedMeshVolume(framePos, indices, origin);
      const lp = restVol.volumeM3 > 1e-12 ? ((restVol.volumeM3 - fv.volumeM3) / restVol.volumeM3) * 100 : 0;
      return { frame: fi, lostPct: round4(lp), severity: severityFor(lp, THRESHOLDS_90.volumeLoss.warn, THRESHOLDS_90.volumeLoss.fail) };
    });
    worstFrame = timeline.reduce((a, b) => (b.lostPct > a.lostPct ? b : a), timeline[0]);
  }
  const worstRegion = perRegion.length
    ? perRegion.reduce((a, b) => (b.lostPct > a.lostPct ? b : a), perRegion[0]) : null;
  const result = makeResult('volumeLoss', 'Volume Loss', lostPct, '%',
    { warn: opts.warnPct ?? THRESHOLDS_90.volumeLoss.warn, fail: opts.failPct ?? THRESHOLDS_90.volumeLoss.fail },
    {
      restVolumeM3: restVol.volumeM3, restVolumeCm3: restVol.volumeCm3,
      deformedVolumeM3: defVol.volumeM3, deformedVolumeCm3: defVol.volumeCm3,
      preservedRatio: restVol.volumeM3 > 1e-12 ? round4(defVol.volumeM3 / restVol.volumeM3) : 0,
      lostPct: round4(lostPct),
      perRegion, worstRegion: worstRegion ? worstRegion.name : null,
      worstRegionLostPct: worstRegion ? worstRegion.lostPct : null,
      timeline, worstFrame,
    }, bad, [],
    'Mất thể tích chung: xác định vùng mất nhiều nhất (details.worstRegion) rồi bù bulge/corrective đúng vùng đó (module 84/85); nếu mất đều toàn thân thì nghi LBS toàn rig — thử chuyển DQS (module 83) rồi đo lại.');
  // Mesh HỞ thì tetra fan cho số vô nghĩa (vd CesiumMan −507% vẫn pass
  // 100 trước đây) — RIGA 2.5: severity tối đa warn + ghi chú số chỉ
  // tham khảo. Ngưỡng 5%/15% giữ nguyên cho mesh kín.
  const wt = isWatertightMesh(restPositions, indices);
  result.details.watertight = wt.watertight;
  result.details.edgeCount = wt.edgeCount;
  result.details.openEdgeCount = wt.openEdgeCount;
  if (!wt.watertight) {
    result.details.openMeshNote = 'mesh hở — số chỉ tham khảo';
    if (result.severity === 'fail') {
      result.severity = 'warn';
      result.score = Math.max(60, Math.min(85, result.score));
      result.details.watertightCap = 'fail→warn vì mesh hở';
    } else if (result.severity === 'pass') {
      result.severity = 'warn';
      result.score = Math.min(result.score, 85);
      result.details.watertightCap = 'pass→warn vì mesh hở (số tetra-fan không đáng tin)';
    }
  }
  return result;
}

// -------------------------------------- 9. MESH TỰ XUYÊN NHAU ---
// checkMeshIntersection(positions, indices, regionPairs, opts):
// regionPairs: [{regionA: {name, center, radius} | {name, vertices:[...]},
//   regionB: {...}}] — vd {tay–thân}, {chân–chân}, {cằm–ngực}.
// opts {penetrationMm 2 (đỉnh A trong khoảng này của đỉnh B = xuyên)}.
// value = tổng số đỉnh xuyên (warn 1 / fail 5). Xem giới hạn ở đầu file:
// kiểm theo khoảng cách đỉnh, không phải giao tam giác–tam giác.
export function checkMeshIntersection(positions, indices, regionPairs, opts = {}) {
  needPositions(positions, 'checkMeshIntersection');
  void indices;
  if (!Array.isArray(regionPairs) || !regionPairs.length) {
    throw new Error('checkMeshIntersection: regionPairs cần ít nhất 1 cặp vùng.');
  }
  const penetrationMm = opts.penetrationMm ?? 2;
  if (!(penetrationMm >= 0)) throw new Error('checkMeshIntersection: penetrationMm phải >= 0.');
  const penM = penetrationMm / 1000;
  const verticesOf = (region) => {
    if (Array.isArray(region.vertices)) return [...new Set(region.vertices)].filter((i) => positions[i]);
    if (isVec3(region.center) && region.radius > 0) {
      return positions.map((p, i) => (dist(p, region.center) <= region.radius ? i : -1)).filter((i) => i >= 0);
    }
    throw new Error(`checkMeshIntersection: vùng '${region.name || '?'}' cần vertices[] hoặc center+radius.`);
  };
  const pairs = [];
  const badSet = new Set();
  let totalPenetrating = 0;
  for (const pair of regionPairs) {
    const a = pair.regionA || pair.a; const b = pair.regionB || pair.b;
    if (!a || !b) throw new Error('checkMeshIntersection: mỗi cặp cần regionA + regionB.');
    const vertsA = verticesOf(a); const vertsB = verticesOf(b);
    const penetratingA = []; const penetratingB = [];
    let minDist = Infinity;
    for (const ia of vertsA) {
      let best = Infinity; let bestB = -1;
      for (const ib of vertsB) {
        if (ia === ib) continue;
        const d = dist(positions[ia], positions[ib]);
        if (d < best) { best = d; bestB = ib; }
      }
      if (best < minDist) minDist = best;
      if (best <= penM) { penetratingA.push(ia); if (bestB >= 0) penetratingB.push(bestB); }
    }
    const pen = [...new Set([...penetratingA, ...penetratingB])];
    pen.forEach((i) => badSet.add(i));
    totalPenetrating += pen.length;
    pairs.push({
      regionA: a.name || 'A', regionB: b.name || 'B',
      vertexCountA: vertsA.length, vertexCountB: vertsB.length,
      minDistanceMm: minDist === Infinity ? null : round4(minDist * 1000),
      penetratingCount: pen.length,
      penetratingVertices: pen,
    });
  }
  const worst = pairs.reduce((x, y) => (y.penetratingCount > x.penetratingCount ? y : x), pairs[0]);
  return makeResult('meshIntersection', 'Mesh Intersection', totalPenetrating, 'đỉnh',
    { warn: opts.warnCount ?? THRESHOLDS_90.meshIntersection.warn, fail: opts.failCount ?? THRESHOLDS_90.meshIntersection.fail },
    {
      penetrationMm, pairCount: pairs.length, pairs,
      worstPair: worst ? `${worst.regionA}–${worst.regionB}` : null,
      worstPairCount: worst ? worst.penetratingCount : 0,
    }, [...badSet], [],
    'Mesh tự xuyên: tách vùng xuyên ra xa trong pose (sửa clip, không sửa mesh rest); nếu xuyên ở rest pose thì kiểm lại vị trí tay/chân lúc bind — tay rest không được chạm thân; vùng xuyên nhỏ (< 5 đỉnh) có thể sửa bằng cách dịch vài đỉnh trong weight paint, không cần sửa rig.');
}

// -------------------------------------- 10. WEIGHT RÒ ---
// normalizeWeightsInput(weights): {vi: {bone: w}} hoặc [{bone: w}, ...]
// -> [{bone: w}, ...] (mảng theo vertexIndex).
export function normalizeWeightsInput(weights) {
  if (Array.isArray(weights)) return weights.map((w) => (w && typeof w === 'object' ? { ...w } : {}));
  if (weights && typeof weights === 'object') {
    const maxIdx = Math.max(-1, ...Object.keys(weights).map((k) => parseInt(k, 10)).filter(Number.isFinite));
    const out = Array.from({ length: maxIdx + 1 }, () => ({}));
    for (const [k, v] of Object.entries(weights)) {
      const i = parseInt(k, 10);
      if (Number.isFinite(i) && v && typeof v === 'object') out[i] = { ...v };
    }
    return out;
  }
  throw new Error('normalizeWeightsInput: weights phải là object {vi: {bone: w}} hoặc mảng.');
}
function pointSegmentDistance(p, a, b) {
  const ab = sub(b, a); const t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1), 0, 1);
  return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
}
// normalizeBoneSegment(seg): chuẩn hoá 1 đoạn xương về [head, tail]
// ([x,y,z] mỗi đầu). Chấp nhận cả 2 dạng gọi: mảng [head, tail] (module
// 90/91/99 dùng) và object {head, tail} (Rigapro boneSegments24x trả).
// Trả null nếu seg không phải đoạn hợp lệ.
export function normalizeBoneSegment(seg) {
  if (!seg || typeof seg !== 'object') return null;
  if (Array.isArray(seg) && isVec3(seg[0]) && isVec3(seg[1])) return [[...seg[0]], [...seg[1]]];
  if (isVec3(seg.head) && isVec3(seg.tail)) return [[...seg.head], [...seg.tail]];
  return null;
}
// Số đỉnh tối thiểu trong vùng đo để 1 kiểm tra vùng được kết luận
// (RIGA 2.5): ít hơn thì skipped — không trả 100% mất / 0 mm giả.
export const MIN_REGION_VERTICES_90 = 10;
// countVerticesInRegion(positions, center, radius): số đỉnh có rest cách
// tâm vùng <= radius. countTrianglesInRegion: số tam giác có trọng tâm
// trong vùng (định nghĩa như module 83 selectJointTriangles).
export function countVerticesInRegion(positions, center, radius) {
  if (!isVec3(center) || !(radius > 0) || !Array.isArray(positions)) return 0;
  let n = 0;
  for (const p of positions) if (isVec3(p) && dist(p, center) <= radius) n++;
  return n;
}
export function countTrianglesInRegion(positions, indices, center, radius) {
  if (!isVec3(center) || !(radius > 0) || !Array.isArray(positions) || !Array.isArray(indices)) return 0;
  let n = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if (!positions[a] || !positions[b] || !positions[c]) continue;
    const cen = [
      (positions[a][0] + positions[b][0] + positions[c][0]) / 3,
      (positions[a][1] + positions[b][1] + positions[c][1]) / 3,
      (positions[a][2] + positions[b][2] + positions[c][2]) / 3,
    ];
    if (dist(cen, center) <= radius) n++;
  }
  return n;
}
// isWatertightMesh(positions, indices): mesh kín khi mọi cạnh (vô hướng)
// xuất hiện đúng 2 lần (mỗi cạnh thuộc đúng 2 tam giác). Trả
// {watertight, edgeCount, openEdgeCount}. Mesh hở (cạnh xuất hiện 1 lần
// hoặc > 2 lần) thì thể tích tetra fan không đáng tin (RIGA 2.5).
export function isWatertightMesh(positions, indices) {
  if (!Array.isArray(indices) || indices.length < 3) return { watertight: false, edgeCount: 0, openEdgeCount: 0 };
  const counts = new Map();
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if (!positions[a] || !positions[b] || !positions[c]) continue;
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = u < v ? `${u}_${v}` : `${v}_${u}`;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
  }
  let open = 0;
  for (const n of counts.values()) if (n !== 2) open++;
  return { watertight: counts.size > 0 && open === 0, edgeCount: counts.size, openEdgeCount: open };
}
// extendBoneSegments(boneSegments, weights, vertexPositions, opts):
// kéo dài đoạn xương terminal theo hướng xương tới extent của mesh mà
// xương đó ảnh hưởng (RIGA 2.5, chứng minh bằng số trên weight thật
// CesiumMan: 809 đỉnh rò → 4 đỉnh khi kéo tới mesh extent).
// Với mỗi xương: dir = hướng đoạn, L = độ dài đoạn; p99 = phân vị 99
// của hình chiếu (projection) các đỉnh có weight > 0 trên xương đó lên
// dir (tính từ head); tail mới = head + dir × min(p99, 2×L), và chỉ
// kéo dài (không bao giờ rút ngắn): newLen = max(L, min(p99, 2×L)).
// Cáp 2×L chống 1 đỉnh rò thật (vd 5 m) kéo đoạn đi vô hạn; p99 (không
// lấy max tuyệt đối) chống 1% đỉnh ngoại lai kéo đoạn. Xương không có
// đỉnh weight nào, đoạn suy biến (L ≈ 0) hoặc đoạn không chuẩn hoá được
// thì giữ nguyên. Trả object mới (không mutate input), cùng dạng
// [head, tail] cho mọi đoạn chuẩn hoá được.
export function extendBoneSegments(boneSegments, weights, vertexPositions, opts = {}) {
  if (!boneSegments || typeof boneSegments !== 'object') return {};
  const w = normalizeWeightsInput(weights || {});
  const percentile = opts.percentile ?? 0.99;
  const maxMultiple = opts.maxMultiple ?? 2;
  const out = {};
  for (const [bone, rawSeg] of Object.entries(boneSegments)) {
    const seg = normalizeBoneSegment(rawSeg);
    if (!seg) { out[bone] = rawSeg; continue; }
    const [head, tail] = seg;
    const dir = sub(tail, head);
    const L = len(dir);
    if (!(L > 1e-9)) { out[bone] = seg; continue; }
    const unit = [dir[0] / L, dir[1] / L, dir[2] / L];
    const projs = [];
    w.forEach((map, vi) => {
      if (!(map[bone] > 0) || !vertexPositions[vi]) return;
      projs.push(dot(sub(vertexPositions[vi], head), unit));
    });
    if (!projs.length) { out[bone] = seg; continue; }
    projs.sort((a, b) => a - b);
    const p99 = projs[Math.min(projs.length - 1, Math.floor(percentile * (projs.length - 1)))];
    const p50 = projs[Math.floor(0.5 * (projs.length - 1))];
    const p01 = projs[Math.floor(0.01 * (projs.length - 1))];
    const extent = Math.min(p99, maxMultiple * L);
    const newLen = Math.max(L, extent);
    if (newLen > L + 1e-9) {
      out[bone] = [head, [head[0] + unit[0] * newLen, head[1] + unit[1] * newLen, head[2] + unit[2] * newLen]];
      continue;
    }
    // Đoạn chỉ NGƯỢC hướng xương thật (vd tail y−0,1 của xương cuối khi
    // không có child joint): khối đỉnh thuộc xương nằm hẳn phía sau head
    // (p50 < 0) và vươn xa phía ngược hơn cả độ dài đoạn (p99 ngược =
    // −p01 > L) trong khi phía xuôi không tới nổi L (p99 ≤ L) — VÀ có
    // đỉnh thuộc xương ở gần head (≤ ngưỡng rò, mặc định 0,25 m): xương
    // cuối thật luôn có đỉnh sát head; xương xa thật (đỉnh rò cách head
    // 4,9 m) thì không được lật. Khi đó lật hướng đoạn rồi kéo dài phía
    // ngược (cáp 2×L như trên). Điều kiện chặt nên xương thường (đỉnh
    // trải 2 phía nhưng p99 xuôi ≥ L, vd hông/chậu) không bị lật. Đo trên
    // weight thật CesiumMan: đoạn naive của Skeleton_neck_joint_2
    // (p50 −0,148, p99 xuôi 0,054 < L = 0,1, p99 ngược 0,309) được lật
    // + kéo dài, 798 đỉnh rò giả biến mất.
    const p99back = -p01;
    const nearM = opts.maxDistanceM ?? 0.25;
    let minDistHead = Infinity;
    w.forEach((map, vi) => {
      if (!(map[bone] > 0) || !vertexPositions[vi]) return;
      minDistHead = Math.min(minDistHead, dist(vertexPositions[vi], head));
    });
    if (p99 <= L && p50 < 0 && p99back > L && p99back > p99 && minDistHead <= nearM) {
      const backLen = Math.min(p99back, maxMultiple * L);
      out[bone] = [head, [head[0] - unit[0] * backLen, head[1] - unit[1] * backLen, head[2] - unit[2] * backLen]];
      continue;
    }
    out[bone] = seg;
  }
  return out;
}
// checkWeightLeakage(weights, vertexPositions, bonePositions, opts):
// bonePositions {bone: [x,y,z]} (đầu xương); opts {maxDistanceM 0.25,
// minLeakWeight 0.1, boneSegments {bone: [head, tail]} (đo tới đoạn)}.
// value = số đỉnh rò (warn 1 / fail 10).
export function checkWeightLeakage(weights, vertexPositions, bonePositions, opts = {}) {
  needPositions(vertexPositions, 'checkWeightLeakage');
  if (!bonePositions || typeof bonePositions !== 'object') throw new Error('checkWeightLeakage: bonePositions {bone: [x,y,z]} bắt buộc.');
  const w = normalizeWeightsInput(weights);
  const maxDistanceM = opts.maxDistanceM ?? 0.25;
  const minLeakWeight = opts.minLeakWeight ?? 0.1;
  if (!(maxDistanceM > 0)) throw new Error('checkWeightLeakage: maxDistanceM phải > 0.');
  if (!(minLeakWeight > 0 && minLeakWeight <= 1)) throw new Error('checkWeightLeakage: minLeakWeight phải trong (0, 1].');
  // RIGA 2.5: LUÔN đo tới ĐOẠN xương khi có boneSegments (kể cả dạng
  // {head, tail}), và kéo dài đoạn terminal tới extent mesh trước khi đo
  // (extendBoneSegments: p99 projection, cáp 2× độ dài xương) — trừ khi
  // gọi với extendTerminalSegments: false để đo thô đối chứng. Ngưỡng
  // 0,25 m / 0,1 giữ nguyên.
  const extend = opts.extendTerminalSegments !== false;
  const segments = extend
    ? extendBoneSegments(opts.boneSegments, w, vertexPositions, opts)
    : (opts.boneSegments || null);
  const extendedSegments = [];
  if (extend && opts.boneSegments) {
    for (const [bone, rawSeg] of Object.entries(opts.boneSegments)) {
      const before = normalizeBoneSegment(rawSeg);
      const after = normalizeBoneSegment(segments[bone]);
      if (before && after && len(sub(after[1], after[0])) > len(sub(before[1], before[0])) + 1e-9) extendedSegments.push(bone);
    }
  }
  const leaked = []; const badBonesSet = new Set(); const skippedBones = new Set();
  let maxLeakWeight = 0; let totalLeakedWeight = 0;
  w.forEach((map, vi) => {
    if (!vertexPositions[vi]) return;
    for (const [bone, weight] of Object.entries(map)) {
      if (!(weight >= minLeakWeight)) continue;
      let d = null;
      const seg = segments ? normalizeBoneSegment(segments[bone]) : null;
      if (seg) {
        d = pointSegmentDistance(vertexPositions[vi], seg[0], seg[1]);
      } else if (isVec3(bonePositions[bone])) {
        d = dist(vertexPositions[vi], bonePositions[bone]);
      } else {
        skippedBones.add(bone); continue;
      }
      if (d > maxDistanceM) {
        leaked.push({ vertexIndex: vi, bone, weight: round4(weight), distanceM: round4(d) });
        badBonesSet.add(bone);
        maxLeakWeight = Math.max(maxLeakWeight, weight);
        totalLeakedWeight += weight;
      }
    }
  });
  const leakedVertices = [...new Set(leaked.map((e) => e.vertexIndex))];
  return makeResult('weightLeakage', 'Weight Leakage', leakedVertices.length, 'đỉnh',
    { warn: opts.warnCount ?? THRESHOLDS_90.weightLeakage.warn, fail: opts.failCount ?? THRESHOLDS_90.weightLeakage.fail },
    {
      maxDistanceM, minLeakWeight,
      leakedCount: leaked.length, leakedVertexCount: leakedVertices.length,
      maxLeakWeight: round4(maxLeakWeight), totalLeakedWeight: round4(totalLeakedWeight),
      leaked, skippedBones: [...skippedBones],
      terminalExtensionApplied: extend, extendedSegments,
    }, leakedVertices, [...badBonesSet],
    'Weight rò: xóa influence rò (weight ≥ 0,1 ở xương xa > 0,25 m) rồi normalize lại tổng weight về 1 — fixAllFixable (module 91) làm tự động được; sau đó kiểm lại đỉnh rò có còn bị kéo khi xương xa chuyển động không.');
}

// -------------------------------------- 11. XOAY BẤT NGỜ ---
// angleOf(value, component): góc khớp từ số, hoặc từ [rx,ry,rz] lấy 1
// thành phần (component mặc định 2 = Z, trục gập khuỷu/gối thường dùng).
function angleOf(value, component = 2) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value) && Number.isFinite(value[component])) return value[component];
  return null;
}
function limitForBone(boneName) {
  const lower = String(boneName).toLowerCase();
  for (const key of Object.keys(PHYSIOLOGICAL_LIMITS_90)) {
    if (lower.includes(key)) return { key, ...PHYSIOLOGICAL_LIMITS_90[key] };
  }
  return null;
}
// checkUnexpectedRotation(clip, limits, opts): clip = {frames: [{frame,
// angles: {bone: deg | [rx,ry,rz]}}]} hoặc mảng frames trực tiếp; cũng
// nhận clip.poses [{bone: [rx,ry,rz]}]. limits mặc định
// PHYSIOLOGICAL_LIMITS_90. opts {component 2}.
// value = độ vượt giới hạn lớn nhất (warn 0 / fail 10).
export function checkUnexpectedRotation(clip, limits = PHYSIOLOGICAL_LIMITS_90, opts = {}) {
  const frames = Array.isArray(clip) ? clip : (clip?.frames || clip?.poses || null);
  if (!Array.isArray(frames) || !frames.length) {
    throw new Error('checkUnexpectedRotation: clip cần frames[] (mỗi frame {frame, angles: {bone: deg}}).');
  }
  const component = opts.component ?? 2;
  const violations = []; const badBonesSet = new Set(); const skippedBones = new Set();
  let maxExceed = 0;
  frames.forEach((fr, fi) => {
    const frameNo = fr?.frame ?? fi;
    const angles = fr?.angles || fr?.pose || fr || {};
    for (const [bone, raw] of Object.entries(angles)) {
      const angle = angleOf(raw, component);
      if (angle === null) continue;
      const lim = limitForBone(bone);
      if (!lim) { skippedBones.add(bone); continue; }
      const min = limits[lim.key]?.minDeg ?? lim.minDeg;
      const max = limits[lim.key]?.maxDeg ?? lim.maxDeg;
      let exceed = 0; let kind = null;
      if (angle < min) { exceed = min - angle; kind = 'reversed'; }
      else if (angle > max) { exceed = angle - max; kind = 'over-limit'; }
      if (kind) {
        violations.push({ frame: frameNo, bone, angleDeg: round4(angle), minDeg: min, maxDeg: max, exceedDeg: round4(exceed), kind });
        badBonesSet.add(bone);
        maxExceed = Math.max(maxExceed, exceed);
      }
    }
  });
  const reversed = violations.filter((v) => v.kind === 'reversed').length;
  const overLimit = violations.filter((v) => v.kind === 'over-limit').length;
  return makeResult('unexpectedRotation', 'Unexpected Rotation', maxExceed, '°',
    { warn: opts.warnDeg ?? THRESHOLDS_90.unexpectedRotation.warn, fail: opts.failDeg ?? THRESHOLDS_90.unexpectedRotation.fail },
    {
      frameCount: frames.length, violationCount: violations.length,
      reversedCount: reversed, overLimitCount: overLimit,
      maxExceedDeg: round4(maxExceed), violations,
      skippedBones: [...skippedBones],
    }, [], [...badBonesSet],
    'Xoay bất ngờ: clamp góc khớp về giới hạn sinh lý từng frame — fixAllFixable (module 91) làm tự động được; xoay ngược (âm) ở khuỷu/gối thường do map trục sai khi retarget — kiểm lại axis mapping (module 42) thay vì chỉ clamp.');
}

// -------------------------------------- 12. LỖI ẢNH HƯỞNG XƯƠNG ---
// checkBoneInfluence(weights, boneNames, opts): opts {maxInfluences 4,
// tolerance 0.001 (tổng weight lệch 1 quá ngưỡng này = lỗi)}.
// value = tổng số lỗi (đỉnh 0 influence + tổng ≠ 1 + quá 4 influence +
// xương không ảnh hưởng đỉnh nào), warn 1 / fail 10.
export function checkBoneInfluence(weights, boneNames, opts = {}) {
  const w = normalizeWeightsInput(weights);
  if (!Array.isArray(boneNames) || !boneNames.length) {
    throw new Error('checkBoneInfluence: boneNames cần mảng tên xương không rỗng.');
  }
  const maxInfluences = opts.maxInfluences ?? 4;
  const tolerance = opts.tolerance ?? 0.001;
  if (!(maxInfluences >= 1)) throw new Error('checkBoneInfluence: maxInfluences phải >= 1.');
  if (!(tolerance >= 0)) throw new Error('checkBoneInfluence: tolerance phải >= 0.');
  const zeroInfluence = []; const sumMismatch = []; const overLimit = [];
  const usedBones = new Set();
  w.forEach((map, vi) => {
    const entries = Object.entries(map).filter(([, weight]) => weight > 0);
    entries.forEach(([bone]) => usedBones.add(bone));
    const sum = entries.reduce((s, [, weight]) => s + weight, 0);
    if (entries.length === 0 || sum <= 0) { zeroInfluence.push(vi); return; }
    if (Math.abs(sum - 1) > tolerance) sumMismatch.push({ vertexIndex: vi, sum: round4(sum) });
    if (entries.length > maxInfluences) overLimit.push({ vertexIndex: vi, influenceCount: entries.length, bones: entries.map(([b]) => b) });
  });
  const unusedBones = boneNames.filter((b) => !usedBones.has(b));
  const badVertices = [...new Set([
    ...zeroInfluence,
    ...sumMismatch.map((e) => e.vertexIndex),
    ...overLimit.map((e) => e.vertexIndex),
  ])].sort((a, b) => a - b);
  const errorCount = zeroInfluence.length + sumMismatch.length + overLimit.length + unusedBones.length;
  return makeResult('boneInfluence', 'Bone Influence Errors', errorCount, 'lỗi',
    { warn: opts.warnCount ?? THRESHOLDS_90.boneInfluence.warn, fail: opts.failCount ?? THRESHOLDS_90.boneInfluence.fail },
    {
      vertexCount: w.length, boneCount: boneNames.length,
      zeroInfluenceCount: zeroInfluence.length, zeroInfluenceVertices: zeroInfluence,
      sumMismatchCount: sumMismatch.length, sumMismatchVertices: sumMismatch,
      overLimitCount: overLimit.length, overLimitVertices: overLimit,
      unusedBoneCount: unusedBones.length, unusedBones,
      maxInfluences, tolerance,
    }, badVertices, unusedBones,
    'Lỗi influence: normalize tổng weight về 1 + cắt influence thừa về 4 xương mạnh nhất — fixAllFixable (module 91) làm tự động được; đỉnh 0 influence gán xương gần nhất (cần bonePositions + vertexPositions); xương không ảnh hưởng đỉnh nào thì kiểm lại tên xương có khớp weight map không.');
}
