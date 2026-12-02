// 84-volume-twist.js — RIGA 2.4 DA BLEND (SKIN BLEND) MỞ RỘNG (vượt 2.060 mục)
// (a) Giữ thể tích: bù xẹp khi gập khớp (bulge compensation theo góc gập,
//     đo thể tích vùng khớp trước/sau bù, mức bù 0–1 điều chỉnh được).
// (b) Phân bổ xoắn: xoắn cẳng tay/cẳng chân chia đều qua nhiều xương
//     (đo góc xoắn từng đoạn, không dồn 1 khớp), số đoạn chia điều chỉnh
//     được, bật/tắt.
// Dùng lại module 29 (import, không copy đè): volumePreservationFactor,
//   applyVolumePreservation, jointCollapseCorrection, twistCorrection,
//   createAutomaticTwistBone; và module 83: measureJointVolume,
//   selectJointTriangles, jointTrianglesVolume.
// ES module thuần: không DOM, không import three, không side-effect,
// không fetch/localStorage. Mọi hàm trả dữ liệu MỚI, không mutate input.
// Đơn vị: mét, độ, thể tích m³ (kèm cm³).
// Giới hạn thật:
// - Bù xẹp là scale xuyên tâm theo 1/cos(θ/2) (xấp xỉ của module 29) —
//   bù đều cả vùng khớp, không phân biệt mặt trong/ngoài khớp gập như
//   cơ bắp thật; vùng blend weight không đều thì không khôi phục 100%:
//   factor khôi phục đúng bán kính tại vòng blend 50/50 nhưng scale cả
//   đỉnh ít xẹp nên thể tích có thể VƯỢT rest (overshoot, đo được qua
//   overshootPct/volumePreservedAfter) — amount 0–1 để user vặn nhỏ lại.
// - Phân bổ xoắn chia góc theo mode (linear/easeIn/easeOut/smooth) —
//   là chia góc đặt trước, không phải đo xoắn thực trên mesh (muốn đo
//   xoắn thực phải có trục xương + pose, xem measureSegmentTwist).
// - Không có SkinnedMesh/GLB ở đây; integrator nối UI sau.

import {
  volumePreservationFactor,
  applyVolumePreservation,
  jointCollapseCorrection,
  twistCorrection,
  createAutomaticTwistBone,
} from './29-skinning-dqs.js';
import {
  measureJointVolume,
  selectJointTriangles,
  jointTrianglesVolume,
} from './83-skin-compare.js';

const DEG = Math.PI / 180;
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
const round4 = (v) => +v.toFixed(4);
const round6 = (v) => +v.toFixed(6);

// ------------------------------------------------------- (a) giữ thể tích ---
export const BULGE_AMOUNT_MIN = 0;
export const BULGE_AMOUNT_MAX = 1;
// bulgeFactorForBend(bendAngleDeg, amount): hệ số bù scale xuyên tâm.
// amount 0 = không bù (factor 1), 1 = bù đủ 1/cos(θ/2) của module 29.
export function bulgeFactorForBend(bendAngleDeg, amount = 1) {
  return volumePreservationFactor(bendAngleDeg, clamp(amount, 0, 1));
}
// collapseReportForBend(bendAngleDeg): hệ số xẹp + bù scale ở góc gập.
export function collapseReportForBend(bendAngleDeg) {
  return jointCollapseCorrection(bendAngleDeg);
}
// compensateJointVolume(deformedPositions, restPositions, indices, joint,
//   bendAngleDeg, opts): bù xẹp cho vị trí đã deform.
// joint {pos, axis, radius}; opts {amount 0..1 (mặc định 1), radius}.
// Trả {positions, factor, amount, volumeBeforeM3, volumeAfterM3,
//   volumeRestM3, volumePreservedBefore, volumePreservedAfter,
//   overshootPct, volumeRestoredPct, collapsedBeforePct}.
// volumeRestoredPct = phần thể tích đã mất được khôi phục (>100% = bù
//   quá tay, xem overshootPct); overshootPct = phần thể tích vượt rest.
export function compensateJointVolume(deformedPositions, restPositions, indices, joint, bendAngleDeg, opts = {}) {
  if (!Array.isArray(deformedPositions) || !Array.isArray(restPositions)) {
    throw new Error('compensateJointVolume: cần deformedPositions + restPositions.');
  }
  if (!joint?.pos || !joint?.axis) throw new Error('compensateJointVolume: joint cần pos + axis.');
  const amount = clamp(opts.amount ?? 1, 0, 1);
  const radius = joint.radius ?? opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('compensateJointVolume: radius phải > 0.');
  const factor = bulgeFactorForBend(bendAngleDeg, amount);
  const positions = applyVolumePreservation(deformedPositions, joint.pos, joint.axis, bendAngleDeg, {
    strength: amount,
    radius,
  });
  const triangles = selectJointTriangles(restPositions, indices || [], joint.pos, radius);
  const restVol = jointTrianglesVolume(restPositions, triangles, joint.pos);
  const beforeVol = jointTrianglesVolume(deformedPositions, triangles, joint.pos);
  const afterVol = jointTrianglesVolume(positions, triangles, joint.pos);
  const lost = restVol.volumeM3 - beforeVol.volumeM3;
  // restoredPct KHÔNG kẹp trên 100: >100 nghĩa là bù quá tay (overshoot)
  // — factor 1/cos(θ/2) khôi phục đúng bán kính tại vòng blend 50/50
  // nhưng scale cả đỉnh ít xẹp nên thể tích vượt rest (xem giới hạn).
  const restoredPct = lost > 1e-12
    ? Math.max(0, ((afterVol.volumeM3 - beforeVol.volumeM3) / lost) * 100)
    : (afterVol.volumeM3 >= beforeVol.volumeM3 - 1e-12 ? 100 : 0);
  return {
    positions,
    factor,
    amount,
    bendAngleDeg,
    volumeRestM3: restVol.volumeM3,
    volumeRestCm3: restVol.volumeCm3,
    volumeBeforeM3: beforeVol.volumeM3,
    volumeBeforeCm3: beforeVol.volumeCm3,
    volumeAfterM3: afterVol.volumeM3,
    volumeAfterCm3: afterVol.volumeCm3,
    volumePreservedBefore: restVol.volumeM3 > 1e-12 ? round4(beforeVol.volumeM3 / restVol.volumeM3) : 0,
    volumePreservedAfter: restVol.volumeM3 > 1e-12 ? round4(afterVol.volumeM3 / restVol.volumeM3) : 0,
    overshootPct: restVol.volumeM3 > 1e-12
      ? round4(Math.max(0, ((afterVol.volumeM3 - restVol.volumeM3) / restVol.volumeM3) * 100))
      : 0,
    collapsedBeforePct: restVol.volumeM3 > 1e-12
      ? round4(((restVol.volumeM3 - beforeVol.volumeM3) / restVol.volumeM3) * 100)
      : 0,
    volumeRestoredPct: round4(restoredPct),
    regionTriangleCount: triangles.length,
  };
}
// measureVolumePreservation(restPositions, deformedPositions, indices,
//   jointPos, radius): tỉ lệ giữ thể tích vùng khớp sau deform.
export function measureVolumePreservation(restPositions, deformedPositions, indices, jointPos, radius = 0.12) {
  if (!(radius > 0)) throw new Error('measureVolumePreservation: radius phải > 0.');
  const restVol = measureJointVolume(restPositions, indices || [], jointPos, radius);
  const triangles = selectJointTriangles(restPositions, indices || [], jointPos, radius);
  const defVol = jointTrianglesVolume(deformedPositions, triangles, jointPos);
  return {
    restVolumeM3: restVol.volumeM3,
    restVolumeCm3: restVol.volumeCm3,
    deformedVolumeM3: defVol.volumeM3,
    deformedVolumeCm3: defVol.volumeCm3,
    preservedRatio: restVol.volumeM3 > 1e-12 ? round4(defVol.volumeM3 / restVol.volumeM3) : 0,
    lostPct: restVol.volumeM3 > 1e-12
      ? round4(((restVol.volumeM3 - defVol.volumeM3) / restVol.volumeM3) * 100)
      : 0,
    regionTriangleCount: triangles.length,
  };
}

// ---------------------------------------------------- (b) phân bổ xoắn ---
export const TWIST_MODES_84 = ['linear', 'easeIn', 'easeOut', 'smooth'];
// measureTwistDistribution(totalTwistDeg, segments, opts):
// opts {mode 'linear'|'easeIn'|'easeOut'|'smooth', enabled true/false}.
// enabled=false -> mọi đoạn 0° (xoắn không chia, giữ nguyên).
// Trả góc từng đoạn + thống kê: max, trung bình, lệch max khỏi trung bình,
// even = mọi đoạn lệch khỏi trung bình <= toleranceDeg (mặc định 0.5°).
export function measureTwistDistribution(totalTwistDeg, segments = 2, opts = {}) {
  if (!Number.isFinite(totalTwistDeg)) throw new Error('measureTwistDistribution: totalTwistDeg phải là số hữu hạn.');
  const n = Math.max(1, Math.round(segments));
  const mode = opts.mode || 'linear';
  if (!TWIST_MODES_84.includes(mode)) throw new Error(`measureTwistDistribution: mode lạ '${mode}' (${TWIST_MODES_84.join(', ')}).`);
  const enabled = opts.enabled ?? true;
  const angles = enabled ? twistCorrection(totalTwistDeg, n, mode) : Array(n).fill(0);
  const sum = angles.reduce((s, v) => s + v, 0);
  const mean = angles.length ? sum / angles.length : 0;
  const maxAngle = angles.length ? Math.max(...angles) : 0;
  const maxDeviation = angles.length ? Math.max(...angles.map((a) => Math.abs(a - mean))) : 0;
  const tolerance = opts.toleranceDeg ?? 0.5;
  return {
    totalTwistDeg,
    segments: n,
    mode,
    enabled,
    angles,
    sumDeg: round4(sum),
    maxAngleDeg: round4(maxAngle),
    meanAngleDeg: round4(mean),
    maxDeviationFromMeanDeg: round4(maxDeviation),
    even: maxDeviation <= tolerance,
    // concentrated = dồn quá 60% tổng xoắn vào 1 đoạn (dấu hiệu xoắn dồn khớp).
    concentrated: maxAngle > Math.abs(totalTwistDeg) * 0.6 && n > 1,
  };
}
// measureSegmentTwist(angles): thống kê trên mảng góc xoắn từng đoạn đã đo
// (vd đo từ pose thật). Trả {count, totalDeg, maxDeg, minDeg, meanDeg,
// maxDeviationDeg, concentrated}.
export function measureSegmentTwist(angles) {
  if (!Array.isArray(angles) || !angles.length) throw new Error('measureSegmentTwist: angles cần ít nhất 1 góc.');
  if (!angles.every(Number.isFinite)) throw new Error('measureSegmentTwist: angles phải là số hữu hạn.');
  const total = angles.reduce((s, v) => s + v, 0);
  const mean = total / angles.length;
  const max = Math.max(...angles);
  const min = Math.min(...angles);
  return {
    count: angles.length,
    totalDeg: round4(total),
    maxDeg: round4(max),
    minDeg: round4(min),
    meanDeg: round4(mean),
    maxDeviationDeg: round4(Math.max(...angles.map((a) => Math.abs(a - mean)))),
    concentrated: angles.length > 1 && max > Math.abs(total) * 0.6,
  };
}
// createTwistChain(chain, totalTwistDeg, segments, opts):
// Tạo chuỗi xương twist cho 1 chi (cẳng tay/cẳng chân): mô tả xương twist
// (từ createAutomaticTwistBone module 29) + góc từng đoạn đã chia.
// opts {mode, enabled}. enabled=false -> góc 0, xương vẫn liệt kê.
export function createTwistChain(chain, totalTwistDeg, segments = 2, opts = {}) {
  if (!chain || typeof chain !== 'string') throw new Error('createTwistChain: chain (tên xương gốc) bắt buộc.');
  const dist = measureTwistDistribution(totalTwistDeg, segments, opts);
  const auto = createAutomaticTwistBone(chain, { count: dist.segments, mode: dist.mode });
  const bones = auto.twistBones.map((b, i) => ({
    ...b,
    angleDeg: dist.angles[i],
    share: dist.segments ? round4(dist.angles[i] / (dist.sumDeg || 1)) : 0,
  }));
  return {
    chain,
    totalTwistDeg,
    segments: dist.segments,
    mode: dist.mode,
    enabled: dist.enabled,
    bones,
    angles: dist.angles,
    sumDeg: dist.sumDeg,
    maxAngleDeg: dist.maxAngleDeg,
    meanAngleDeg: dist.meanAngleDeg,
    even: dist.even,
    concentrated: dist.concentrated,
    distribution: auto.distribution,
  };
}
// compareTwistModes(totalTwistDeg, segments): so 4 mode chia xoắn trên
// cùng tổng góc + số đoạn — mode nào đều nhất (maxDeviation nhỏ nhất).
export function compareTwistModes(totalTwistDeg, segments = 3) {
  const rows = TWIST_MODES_84.map((mode) => {
    const d = measureTwistDistribution(totalTwistDeg, segments, { mode });
    return { mode, angles: d.angles, maxAngleDeg: d.maxAngleDeg, maxDeviationFromMeanDeg: d.maxDeviationFromMeanDeg, even: d.even };
  });
  const best = rows.reduce((a, b) => (b.maxDeviationFromMeanDeg < a.maxDeviationFromMeanDeg ? b : a), rows[0]);
  return { totalTwistDeg, segments, rows, mostEvenMode: best.mode };
}
