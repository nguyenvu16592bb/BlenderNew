// 85-corrective-shapes.js — RIGA 2.4 DA BLEND (SKIN BLEND) MỞ RỘNG (vượt 2.060 mục)
// Corrective blend shapes: tạo shape sửa khi gập khớp (khuỷu/gối/vai/hông):
// đo độ lệch đỉnh trước/sau corrective (mm), bật/tắt từng shape, mức áp
// dụng 0–1, lưu shape thành object thuần (JSON được — để project lưu,
// không localStorage theo CONTRACT).
// Dùng lại module 29 (import, không copy đè): createCorrectiveShapeKey,
//   poseSpaceDeformation, evaluateCorrectiveDriver,
//   CORRECTIVE_JOINT_PRESETS, detectCorrectivePoses.
// ES module thuần: không DOM, không import three, không side-effect,
// không fetch/localStorage. Mọi hàm trả dữ liệu MỚI, không mutate input.
// Đơn vị: mét cho vị trí, mm cho độ lệch đỉnh đo được, độ cho góc.
// Shape thuần:
//   {name, joint, bone, pose, angleDeg, deltaPositions: {vi:[dx,dy,dz]},
//    enabled, amount, driver: {minAngleDeg, maxAngleDeg, axis}}
// Kích hoạt shape: activation = clamp((|góc hiện tại| − min) / (max − min))
//   (driver theo góc khớp, như module 29); độ lệch áp = delta * activation
//   * amount. amount=1 + activation=1 = áp đủ delta đã lưu.
// Giới hạn thật:
// - Shape KHÔNG tự sinh từ mesh thật: buildCorrectiveFromDeformation
//   tính delta = (reference − deformed) trong vùng khớp — reference
//   thường là vị trí DQS cùng pose (giữ thể tích) hoặc vị trí rigid theo
//   xương trội; shape sửa đúng phần xẹp (candy-wrapper), KHÔNG hoàn tác
//   tư thế gập. Artist vẫn sửa deltaPositions sau nếu muốn nặn tay.
// - Driver chỉ theo 1 góc khớp (không theo tổ hợp 2 khớp như vai).
// - Không có SkinnedMesh/GLB ở đây; integrator nối UI sau.

import {
  createCorrectiveShapeKey,
  poseSpaceDeformation,
  evaluateCorrectiveDriver,
  CORRECTIVE_JOINT_PRESETS,
  detectCorrectivePoses,
} from './29-skinning-dqs.js';

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
const round4 = (v) => +v.toFixed(4);
const round6 = (v) => +v.toFixed(6);

export const CORRECTIVE_JOINTS_85 = Object.keys(CORRECTIVE_JOINT_PRESETS);

// ------------------------------------------------------------- tạo shape ---
// createCorrectiveShape(opts): shape thuần đầy đủ trường.
// opts {name, joint, bone (bắt buộc), pose 'bend'|..., angleDeg (>0),
//   deltaPositions {vi:[dx,dy,dz]}, enabled (mặc định true),
//   amount 0..1 (mặc định 1), driver {minAngleDeg, maxAngleDeg, axis}}.
export function createCorrectiveShape(opts = {}) {
  if (!opts.bone || typeof opts.bone !== 'string') throw new Error('createCorrectiveShape: bone bắt buộc.');
  const angleDeg = opts.angleDeg ?? 90;
  if (!Number.isFinite(angleDeg) || angleDeg <= 0) throw new Error('createCorrectiveShape: angleDeg phải > 0.');
  const base = createCorrectiveShapeKey({
    name: opts.name,
    pose: opts.pose || 'bend',
    bone: opts.bone,
    angleDeg,
    deltaPositions: opts.deltaPositions || {},
  });
  const deltas = {};
  for (const [vi, d] of Object.entries(base.deltaPositions || {})) {
    if (!Array.isArray(d) || d.length < 3 || !d.every(Number.isFinite)) {
      throw new Error(`createCorrectiveShape: deltaPositions[${vi}] phải là [dx,dy,dz] số hữu hạn.`);
    }
    deltas[String(vi)] = [round6(d[0]), round6(d[1]), round6(d[2])];
  }
  return {
    ...base,
    joint: opts.joint || base.bone,
    deltaPositions: deltas,
    enabled: opts.enabled ?? true,
    amount: clamp(opts.amount ?? 1, 0, 1),
    driver: {
      minAngleDeg: opts.driver?.minAngleDeg ?? 0,
      maxAngleDeg: opts.driver?.maxAngleDeg ?? angleDeg,
      axis: opts.driver?.axis || 'x',
    },
  };
}
// correctivePresetsForJoint(joint): shape mẫu cho từng khớp (delta rỗng —
// artist / buildCorrectiveFromDeformation điền delta sau).
// joint: shoulder|elbow|wrist|hip|knee|ankle|spine|neck|facial.
export function correctivePresetsForJoint(joint) {
  const presets = CORRECTIVE_JOINT_PRESETS[joint];
  if (!presets) return [];
  return presets.map((p) => createCorrectiveShape({
    name: `corrective_${joint}_${p.pose}_${p.bone}`,
    joint,
    pose: p.pose,
    bone: p.bone,
    angleDeg: p.angleDeg,
    deltaPositions: {},
  }));
}
// detectCorrectiveNeeds(poses, opts): gợi ý shape khi góc gập > ngưỡng
// (mặc định 70°) — bọc detectCorrectivePoses của module 29.
export function detectCorrectiveNeeds(poses, opts = {}) {
  return detectCorrectivePoses(poses, opts);
}
// buildCorrectiveFromDeformation(deformedPositions, referencePositions, opts):
// Tính delta corrective từ độ xẹp đo được: delta = (reference − deformed) *
// strength cho đỉnh trong vùng khớp (cách jointPos <= radius) và có độ
// lệch >= minDeltaMm. referencePositions = vị trí mục tiêu cùng pose —
// thường là vị trí DQS (giữ thể tích) hoặc vị trí rigid theo xương trội.
// opts {name, joint, bone, angleDeg, jointPos,
// radius, strength=1, minDeltaMm=0.5}.
// Trả {shape, report:{vertexCount, maxDeltaMm, meanDeltaMm, ...}}.
export function buildCorrectiveFromDeformation(deformedPositions, referencePositions, opts = {}) {
  if (!Array.isArray(deformedPositions) || !Array.isArray(referencePositions)) {
    throw new Error('buildCorrectiveFromDeformation: cần deformedPositions + referencePositions.');
  }
  if (!opts.bone) throw new Error('buildCorrectiveFromDeformation: bone bắt buộc.');
  if (!opts.jointPos) throw new Error('buildCorrectiveFromDeformation: jointPos bắt buộc.');
  const radius = opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('buildCorrectiveFromDeformation: radius phải > 0.');
  const strength = clamp(opts.strength ?? 1, 0, 1);
  const minDeltaM = (opts.minDeltaMm ?? 0.5) / 1000;
  const deltas = {};
  let maxDelta = 0; let sum = 0; let count = 0;
  deformedPositions.forEach((q, vi) => {
    const p = referencePositions[vi];
    if (!p || dist(q, opts.jointPos) > radius) return;
    const d = [(p[0] - q[0]) * strength, (p[1] - q[1]) * strength, (p[2] - q[2]) * strength];
    const m = Math.hypot(d[0], d[1], d[2]);
    if (m < minDeltaM) return;
    deltas[String(vi)] = [round6(d[0]), round6(d[1]), round6(d[2])];
    maxDelta = Math.max(maxDelta, m); sum += m; count += 1;
  });
  const shape = createCorrectiveShape({
    name: opts.name || `corrective_${opts.joint || opts.bone}_bend_${Math.round(opts.angleDeg ?? 90)}`,
    joint: opts.joint || opts.bone,
    pose: opts.pose || 'bend',
    bone: opts.bone,
    angleDeg: opts.angleDeg ?? 90,
    deltaPositions: deltas,
    enabled: opts.enabled ?? true,
    amount: opts.amount ?? 1,
  });
  return {
    shape,
    report: {
      name: shape.name,
      joint: shape.joint,
      bone: shape.bone,
      angleDeg: shape.angleDeg,
      vertexCount: count,
      maxDeltaMm: round4(maxDelta * 1000),
      meanDeltaMm: count ? round4((sum / count) * 1000) : 0,
      strength,
      radius,
    },
  };
}

// -------------------------------------------------------------- áp shape ---
// applyCorrectiveShapes(positions, shapes, poseAngles, opts):
// positions: vị trí đã deform (sẽ cộng delta corrective).
// shapes: [shape thuần]; poseAngles {boneName: angleDeg hiện tại}.
// Chỉ shape enabled và activation > 0 mới áp.
// Trả {positions, applied:[{name, bone, activation, amount, maxDeltaMm,
//   vertexCount}], totalMaxDeltaMm, changedVertices}.
export function applyCorrectiveShapes(positions, shapes, poseAngles = {}, opts = {}) {
  if (!Array.isArray(positions)) throw new Error('applyCorrectiveShapes: positions bắt buộc.');
  const out = positions.map((p) => [...p]);
  const applied = [];
  let totalMax = 0;
  const changed = new Set();
  for (const shape of shapes || []) {
    if (!shape || shape.enabled === false) continue;
    const angle = poseAngles[shape.bone] ?? 0;
    const activation = evaluateCorrectiveDriver({
      bone: shape.bone,
      shapeKey: shape.name,
      minAngleDeg: shape.driver?.minAngleDeg ?? 0,
      maxAngleDeg: shape.driver?.maxAngleDeg ?? shape.angleDeg,
    }, Math.abs(angle));
    const amount = clamp(shape.amount ?? 1, 0, 1) * (opts.amountScale ?? 1);
    const k = activation * amount;
    if (k <= 0) continue;
    let maxDelta = 0; let count = 0;
    for (const [vi, d] of Object.entries(shape.deltaPositions || {})) {
      const i = Number(vi);
      if (!out[i]) continue;
      out[i][0] += d[0] * k; out[i][1] += d[1] * k; out[i][2] += d[2] * k;
      const m = Math.hypot(d[0], d[1], d[2]) * k;
      maxDelta = Math.max(maxDelta, m); count += 1; changed.add(i);
    }
    totalMax = Math.max(totalMax, maxDelta);
    applied.push({
      name: shape.name,
      bone: shape.bone,
      joint: shape.joint,
      activation: round4(activation),
      amount: round4(amount),
      maxDeltaMm: round4(maxDelta * 1000),
      vertexCount: count,
    });
  }
  return {
    positions: out,
    applied,
    totalMaxDeltaMm: round4(totalMax * 1000),
    changedVertices: changed.size,
  };
}
// poseSpaceDeformationForShapes(shapes, poseAngles): delta gộp theo pose
// (bọc poseSpaceDeformation module 29, chỉ shape enabled).
export function poseSpaceDeformationForShapes(shapes, poseAngles = {}) {
  const enabled = (shapes || []).filter((s) => s && s.enabled !== false).map((s) => ({
    bone: s.bone,
    angleDeg: s.angleDeg,
    deltaPositions: Object.fromEntries(
      Object.entries(s.deltaPositions || {}).map(([vi, d]) => [vi, d.map((v) => v * (s.amount ?? 1))]),
    ),
  }));
  return poseSpaceDeformation(enabled, poseAngles);
}

// ---------------------------------------------------------------- đo hiệu quả
// measureCorrectiveEffect(referencePositions, beforePositions, afterPositions,
//   jointPos, radius): độ lệch đỉnh so với REFERENCE (vị trí mục tiêu cùng
//   pose, vd DQS) trước/sau corrective (mm) trong vùng khớp.
//   improvementPct theo max deviation.
export function measureCorrectiveEffect(referencePositions, beforePositions, afterPositions, jointPos, radius = 0.12) {
  if (!Array.isArray(referencePositions) || !Array.isArray(beforePositions) || !Array.isArray(afterPositions)) {
    throw new Error('measureCorrectiveEffect: cần referencePositions + beforePositions + afterPositions.');
  }
  if (!(radius > 0)) throw new Error('measureCorrectiveEffect: radius phải > 0.');
  const dev = (arr) => {
    let max = 0; let sum = 0; let count = 0;
    referencePositions.forEach((p, vi) => {
      const q = arr[vi];
      if (!q || dist(p, jointPos) > radius) return;
      const d = dist(q, p);
      max = Math.max(max, d); sum += d; count += 1;
    });
    return { maxMm: max * 1000, meanMm: count ? (sum / count) * 1000 : 0, vertexCount: count };
  };
  const before = dev(beforePositions);
  const after = dev(afterPositions);
  const improvementPct = before.maxMm > 1e-9
    ? clamp(((before.maxMm - after.maxMm) / before.maxMm) * 100, 0, 100)
    : (after.maxMm <= 1e-9 ? 100 : 0);
  return {
    maxDeviationBeforeMm: round4(before.maxMm),
    maxDeviationAfterMm: round4(after.maxMm),
    meanDeviationBeforeMm: round4(before.meanMm),
    meanDeviationAfterMm: round4(after.meanMm),
    improvementPct: round4(improvementPct),
    vertexCount: before.vertexCount,
  };
}

// ------------------------------------------------------- bật/tắt + lưu ---
// toggleCorrectiveShape(shape, enabled) / setCorrectiveAmount(shape, amount):
// trả bản COPY (không mutate input).
export function toggleCorrectiveShape(shape, enabled) {
  if (!shape) throw new Error('toggleCorrectiveShape: shape bắt buộc.');
  return { ...shape, enabled: !!enabled };
}
export function setCorrectiveAmount(shape, amount) {
  if (!shape) throw new Error('setCorrectiveAmount: shape bắt buộc.');
  return { ...shape, amount: clamp(amount, 0, 1) };
}
// serializeCorrectiveShapes(shapes) -> JSON string (lưu vào project file).
// deserializeCorrectiveShapes(text) -> [shape] (validate lại cấu trúc).
export function serializeCorrectiveShapes(shapes) {
  if (!Array.isArray(shapes)) throw new Error('serializeCorrectiveShapes: shapes phải là mảng.');
  return JSON.stringify(shapes.map((s) => ({
    name: s.name,
    joint: s.joint,
    bone: s.bone,
    pose: s.pose,
    angleDeg: s.angleDeg,
    deltaPositions: s.deltaPositions || {},
    enabled: s.enabled ?? true,
    amount: s.amount ?? 1,
    driver: s.driver || { minAngleDeg: 0, maxAngleDeg: s.angleDeg, axis: 'x' },
  })));
}
export function deserializeCorrectiveShapes(text) {
  let arr;
  try {
    arr = JSON.parse(text);
  } catch {
    throw new Error('deserializeCorrectiveShapes: JSON không hợp lệ.');
  }
  if (!Array.isArray(arr)) throw new Error('deserializeCorrectiveShapes: JSON phải là mảng shape.');
  return arr.map((s) => createCorrectiveShape(s));
}
