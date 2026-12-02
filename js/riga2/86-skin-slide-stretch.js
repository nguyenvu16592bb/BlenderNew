// 86-skin-slide-stretch.js — RIGA 2.4 DA BLEND (SKIN BLEND) MỞ RỘNG (vượt 2.060 mục)
// (a) Da trượt/kéo: skin sliding theo chuyển động khớp (đo độ trượt đỉnh
//     theo mm), stretch da khi duỗi chi (đo % giãn), giới hạn giãn tối đa
//     (clamp).
// (b) So sánh trực quan: hàm so sánh song song (số đo LBS vs DQS, có/không
//     corrective trên cùng pose), heatmap vùng biến dạng mạnh (màu từng
//     đỉnh theo độ lệch), cảnh báo vùng da bị xẹp/căng quá ngưỡng (danh
//     sách vùng + mức độ).
// Dùng lại: module 83 (compareSkinning, measureRadialCollapse,
//   measureJointVolume), module 85 (applyCorrectiveShapes,
//   measureCorrectiveEffect), module 29 (deformationPreview).
// ES module thuần: không DOM, không import three, không side-effect,
// không fetch/localStorage. Mọi hàm trả dữ liệu MỚI, không mutate input.
// Đơn vị: mét cho vị trí, mm cho độ trượt/lệch đỉnh, % cho độ giãn.
// Giới hạn thật:
// - Skin sliding ở đây có 2 lớp: measureSkinSlide đo thành phần dọc
//   trục của (deformed − base) — base = rest thì gồm cả chuyển động
//   rigid của tư thế, base = vị trí rigid/DQS cùng pose thì chỉ còn
//   phần trượt do biến dạng (khuyến nghị dùng base DQS/rigid);
//   applySkinSlide là mô hình xấp xỉ (trượt dọc trục tỉ lệ với góc gập
//   × khoảng cách dọc trục, hệ số SLIDE_K = 0,1), không phải mô phỏng
//   trượt da sinh học thật.
// - Stretch đo bằng độ dài hình chiếu dọc trục xương (extent), không
//   phải độ giãn từng tam giác; clamp giãn nén dọc trục về đúng giới hạn.
// - Heatmap tô màu theo độ lệch đỉnh (xanh -> lục -> vàng -> đỏ); cảnh
//   báo theo ngưỡng user đặt (mặc định xẹp 5 mm, lệch 20 mm).
// - Không có SkinnedMesh/GLB ở đây; integrator nối UI sau.

import { compareSkinning, measureRadialCollapse, selectJointTriangles, jointTrianglesVolume } from './83-skin-compare.js';
import { applyCorrectiveShapes, measureCorrectiveEffect } from './85-corrective-shapes.js';
import { deformationPreview } from './29-skinning-dqs.js';

const DEG = Math.PI / 180;
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
const round4 = (v) => +v.toFixed(4);
const round6 = (v) => +v.toFixed(6);

// Hệ số mô hình trượt da: trượt ≈ 10% độ dài cung (góc gập rad × khoảng
// cách dọc trục). Hằng số mô hình, ghi rõ để đo lại được.
export const SLIDE_K_86 = 0.1;

// ---------------------------------------------------------- (a) trượt ---
// measureSkinSlide(basePositions, deformedPositions, jointPos, boneAxis,
//   radius): độ trượt từng đỉnh = thành phần dịch chuyển dọc trục chi
//   (mm) của (deformed − base). base = rest -> gồm cả chuyển động rigid
//   của tư thế; base = vị trí rigid/DQS cùng pose -> chỉ còn phần trượt
//   do biến dạng (khuyến nghị). Trả {perVertex, maxSlideMm, minSlideMm,
//   maxAbsSlideMm, meanAbsSlideMm, vertexCount}.
export function measureSkinSlide(basePositions, deformedPositions, jointPos, boneAxis, radius = 0.12) {
  if (!Array.isArray(basePositions) || !Array.isArray(deformedPositions)) {
    throw new Error('measureSkinSlide: cần basePositions + deformedPositions.');
  }
  if (!(radius > 0)) throw new Error('measureSkinSlide: radius phải > 0.');
  const axis = norm(boneAxis || [1, 0, 0]);
  const perVertex = [];
  let maxSlide = -Infinity; let minSlide = Infinity; let maxAbs = 0; let sumAbs = 0;
  basePositions.forEach((p, vi) => {
    const q = deformedPositions[vi];
    if (!q || dist(p, jointPos) > radius) return;
    const slideMm = dot(sub(q, p), axis) * 1000;
    const dispMm = dist(q, p) * 1000;
    perVertex.push({ vertexIndex: vi, slideMm: round4(slideMm), displacementMm: round4(dispMm) });
    maxSlide = Math.max(maxSlide, slideMm);
    minSlide = Math.min(minSlide, slideMm);
    maxAbs = Math.max(maxAbs, Math.abs(slideMm));
    sumAbs += Math.abs(slideMm);
  });
  return {
    perVertex,
    vertexCount: perVertex.length,
    maxSlideMm: perVertex.length ? round4(maxSlide) : 0,
    minSlideMm: perVertex.length ? round4(minSlide) : 0,
    maxAbsSlideMm: round4(maxAbs),
    meanAbsSlideMm: perVertex.length ? round4(sumAbs / perVertex.length) : 0,
  };
}
// applySkinSlide(positions, opts): trượt da dọc trục chi khi gập khớp.
// opts {jointPos, axis (trục chi, vd [1,0,0] dọc cánh tay), bendAngleDeg,
//   amount 0..1, radius, falloff 'smooth'|'linear'}.
// shift = amount * θ(rad) * s * falloff * SLIDE_K_86, với s = tọa độ dọc
// trục tính từ khớp, falloff giảm dần theo khoảng cách xuyên tâm.
// Trả {positions, maxSlideMm, meanAbsSlideMm, changedVertices}.
export function applySkinSlide(positions, opts = {}) {
  if (!Array.isArray(positions)) throw new Error('applySkinSlide: positions bắt buộc.');
  if (!opts.jointPos) throw new Error('applySkinSlide: jointPos bắt buộc.');
  const radius = opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('applySkinSlide: radius phải > 0.');
  const axis = norm(opts.axis || [1, 0, 0]);
  const amount = clamp(opts.amount ?? 1, 0, 1);
  const theta = Math.abs(opts.bendAngleDeg ?? 0) * DEG;
  const out = positions.map((p) => [...p]);
  let maxSlide = 0; let sumAbs = 0; let changed = 0;
  positions.forEach((p, vi) => {
    const rel = sub(p, opts.jointPos);
    if (len(rel) > radius) return;
    const s = dot(rel, axis);
    const radial = sub(rel, scale(axis, s));
    const r = len(radial);
    if (r > radius) return;
    const t = clamp(1 - r / radius, 0, 1);
    const falloff = opts.falloff === 'linear' ? t : t * t * (3 - 2 * t);
    const shift = amount * theta * s * falloff * SLIDE_K_86;
    if (Math.abs(shift) < 1e-9) return;
    out[vi] = add(p, scale(axis, shift));
    maxSlide = Math.max(maxSlide, Math.abs(shift) * 1000);
    sumAbs += Math.abs(shift) * 1000;
    changed += 1;
  });
  return {
    positions: out,
    maxSlideMm: round4(maxSlide),
    meanAbsSlideMm: changed ? round4(sumAbs / changed) : 0,
    changedVertices: changed,
  };
}

// ---------------------------------------------------------- (a) giãn ---
// axialExtent(positions, boneHead, boneTail): độ dài hình chiếu dọc trục
// xương (max − min tọa độ dọc trục). Dùng làm "chiều dài chi" để đo giãn.
export function axialExtent(positions, boneHead, boneTail) {
  const axis = sub(boneTail, boneHead);
  const L = len(axis);
  if (L < 1e-12) throw new Error('axialExtent: boneHead trùng boneTail.');
  const unit = scale(axis, 1 / L);
  let min = Infinity; let max = -Infinity;
  for (const p of positions || []) {
    const s = dot(sub(p, boneHead), unit);
    min = Math.min(min, s); max = Math.max(max, s);
  }
  if (!Number.isFinite(min)) return { lengthM: 0, min: 0, max: 0 };
  return { lengthM: round6(max - min), min: round6(min), max: round6(max) };
}
// measureLimbStretch(restPositions, deformedPositions, boneHead, boneTail):
// % giãn chi = (extent sau − extent rest) / extent rest * 100.
export function measureLimbStretch(restPositions, deformedPositions, boneHead, boneTail) {
  const rest = axialExtent(restPositions, boneHead, boneTail);
  const def = axialExtent(deformedPositions, boneHead, boneTail);
  const stretchPct = rest.lengthM > 1e-12
    ? ((def.lengthM - rest.lengthM) / rest.lengthM) * 100
    : 0;
  return {
    restLengthM: rest.lengthM,
    deformedLengthM: def.lengthM,
    stretchPct: round4(stretchPct),
    elongated: stretchPct > 0,
  };
}
// applyStretchClamp(positions, restPositions, boneHead, boneTail,
//   maxStretchPct, opts): nén dọc trục về đúng giới hạn giãn tối đa.
// Nếu stretch <= max thì trả nguyên. Trả {positions, stretchBeforePct,
//   stretchAfterPct, clamped, clampedVertices}.
export function applyStretchClamp(positions, restPositions, boneHead, boneTail, maxStretchPct, opts = {}) {
  if (!Array.isArray(positions) || !Array.isArray(restPositions)) {
    throw new Error('applyStretchClamp: cần positions + restPositions.');
  }
  if (!Number.isFinite(maxStretchPct) || maxStretchPct < 0) {
    throw new Error('applyStretchClamp: maxStretchPct phải >= 0.');
  }
  const before = measureLimbStretch(restPositions, positions, boneHead, boneTail);
  if (before.stretchPct <= maxStretchPct) {
    return {
      positions: positions.map((p) => [...p]),
      stretchBeforePct: before.stretchPct,
      stretchAfterPct: before.stretchPct,
      clamped: false,
      clampedVertices: 0,
    };
  }
  const axis = norm(sub(boneTail, boneHead));
  const k = (1 + maxStretchPct / 100) / (1 + before.stretchPct / 100);
  const out = positions.map((p) => {
    const rel = sub(p, boneHead);
    const s = dot(rel, axis);
    const radial = sub(rel, scale(axis, s));
    return add(boneHead, add(scale(axis, s * k), radial));
  });
  const after = measureLimbStretch(restPositions, out, boneHead, boneTail);
  return {
    positions: out,
    stretchBeforePct: before.stretchPct,
    stretchAfterPct: after.stretchPct,
    clamped: true,
    clampedVertices: positions.length,
  };
}

// ------------------------------------------------- (b) so sánh song song ---
// comparePosesSideBySide(meshData, binding, poseMatrices, joint, shapes,
//   poseAngles, opts): 4 biến thể trên cùng pose — LBS/DQS × có/không
//   corrective. Mỗi biến thể: thể tích giữ được, xẹp max/trung bình,
//   dịch chuyển max. Trả {variants, best, table}.
export function comparePosesSideBySide(meshData, binding, poseMatrices, joint, shapes = [], poseAngles = {}, opts = {}) {
  const base = compareSkinning(meshData, binding, poseMatrices, joint, opts);
  // Đo lại thể tích/xẹp cho vị trí corrective trên cùng tập tam giác vùng
  // khớp (chọn theo rest) — dùng measureJointVolumeLocal + measureRadialCollapse.
  const mk = (method, positions, corrective) => {
    const rest = meshData.positions;
    const radius = joint.radius ?? opts.radius ?? 0.12;
    const vol = measureJointVolumeLocal(rest, positions, meshData.indices || [], joint.pos, radius);
    const collapse = measureRadialCollapse(rest, positions, joint.pos, joint.axis, radius);
    let maxDisp = 0; let sumDisp = 0;
    positions.forEach((q, i) => {
      const d = dist(q, rest[i]);
      maxDisp = Math.max(maxDisp, d); sumDisp += d;
    });
    return {
      method,
      corrective,
      volumeM3: vol.volumeM3,
      volumeCm3: vol.volumeCm3,
      volumePreserved: base.restVolumeM3 > 1e-12 ? round4(vol.volumeM3 / base.restVolumeM3) : 0,
      maxCollapseMm: collapse.maxCollapseMm,
      meanCollapseMm: collapse.meanCollapseMm,
      maxDisplacementMm: round4(maxDisp * 1000),
      meanDisplacementMm: round4((sumDisp / Math.max(positions.length, 1)) * 1000),
    };
  };
  const lbs = mk('lbs', base.lbs.positions, false);
  const dqs = mk('dqs', base.dqs.positions, false);
  const lbsCorrPos = applyCorrectiveShapes(base.lbs.positions, shapes, poseAngles, opts).positions;
  const dqsCorrPos = applyCorrectiveShapes(base.dqs.positions, shapes, poseAngles, opts).positions;
  const lbsCorrective = mk('lbs', lbsCorrPos, true);
  const dqsCorrective = mk('dqs', dqsCorrPos, true);
  const variants = { lbs, dqs, lbsCorrective, dqsCorrective };
  const table = [lbs, dqs, lbsCorrective, dqsCorrective];
  // best = biến thể GIỮ THỂ TÍCH GẦN REST NHẤT (|preserved − 1| nhỏ nhất),
  // hòa thì chọn xẹp max nhỏ hơn. (Chọn theo preserved cao nhất sẽ sai:
  // corrective chồng lên DQS có thể phồng quá 1, vd 1,29.)
  const best = table.reduce((a, b) => {
    const sa = Math.abs(a.volumePreserved - 1);
    const sb = Math.abs(b.volumePreserved - 1);
    if (sb < sa - 1e-9) return b;
    if (Math.abs(sb - sa) <= 1e-9 && b.maxCollapseMm < a.maxCollapseMm) return b;
    return a;
  }, table[0]);
  return {
    variants,
    table,
    best: {
      method: best.method,
      corrective: best.corrective,
      volumePreserved: best.volumePreserved,
      maxCollapseMm: best.maxCollapseMm,
    },
    restVolumeM3: base.restVolumeM3,
    restVolumeCm3: base.restVolumeCm3,
  };
}
// Đo thể tích vùng khớp của `positions` trên tập tam giác chọn theo rest.
function measureJointVolumeLocal(restPositions, positions, indices, jointPos, radius) {
  const tris = selectJointTriangles(restPositions, indices, jointPos, radius);
  return jointTrianglesVolume(positions, tris, jointPos);
}

// ----------------------------------------------------------- (b) heatmap ---
// heatmapColor(t): ramp xanh dương (0) -> lục (0.33) -> vàng (0.66) -> đỏ (1).
export function heatmapColor(t) {
  const x = clamp(t, 0, 1);
  const stops = [[0, 0, 1], [0, 1, 0], [1, 1, 0], [1, 0, 0]];
  const scaled = x * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(scaled));
  const f = scaled - i;
  return stops[i].map((v, k) => round4(v + (stops[i + 1][k] - v) * f));
}
// deformationHeatmap(basePositions, deformedPositions, opts):
// màu từng đỉnh theo độ lệch (mm) của (deformed − base). base = rest ->
// độ lệch tổng (gồm chuyển động rigid của tư thế, đỉnh xa khớp nhất
// thường đỏ nhất); base = vị trí DQS/rigid cùng pose -> chỉ còn biến
// dạng không-rigid, đỉnh đỏ nhất nằm đúng vùng khớp xẹp (khuyến nghị
// khi tìm "vùng biến dạng mạnh"). Trả {perVertex:[{vertexIndex,
// deviationMm, color}], maxDeviationMm, meanDeviationMm,
// hottestVertexIndex, coldestVertexIndex}.
export function deformationHeatmap(basePositions, deformedPositions, opts = {}) {
  if (!Array.isArray(basePositions) || !Array.isArray(deformedPositions)) {
    throw new Error('deformationHeatmap: cần basePositions + deformedPositions.');
  }
  const perVertex = [];
  let maxDev = 0; let sum = 0; let hottest = -1; let coldest = -1; let minDev = Infinity;
  basePositions.forEach((p, vi) => {
    const q = deformedPositions[vi] || p;
    const devMm = dist(q, p) * 1000;
    perVertex.push({ vertexIndex: vi, deviationMm: round4(devMm), color: [0, 0, 1] });
    if (devMm > maxDev) { maxDev = devMm; hottest = vi; }
    if (devMm < minDev) { minDev = devMm; coldest = vi; }
    sum += devMm;
  });
  for (const entry of perVertex) {
    entry.color = heatmapColor(maxDev > 1e-9 ? entry.deviationMm / maxDev : 0);
  }
  return {
    perVertex,
    maxDeviationMm: round4(maxDev),
    meanDeviationMm: perVertex.length ? round4(sum / perVertex.length) : 0,
    hottestVertexIndex: hottest,
    hottestDeviationMm: round4(maxDev),
    coldestVertexIndex: coldest,
    coldestDeviationMm: perVertex.length ? round4(minDev) : 0,
  };
}

// ----------------------------------------------------------- (b) cảnh báo ---
export const DEFORM_WARN_DEFAULTS_86 = { collapseMm: 5, displacementMm: 20 };
// warnDeformedRegions(restPositions, deformedPositions, regions, opts):
// regions [{name, center:[x,y,z], radius, axis?}]; opts {collapseMm,
//   displacementMm, axis (mặc định cho vùng không có axis riêng),
//   referencePositions (mặc định = restPositions)}.
// Mỗi vùng: xẹp xuyên tâm max + lệch đỉnh max (so với reference —
//   reference = DQS/rigid cùng pose thì lệch đo đúng biến dạng không-
//   rigid; reference = rest thì lệch gồm cả chuyển động rigid của tư
//   thế). Cảnh báo khi vượt ngưỡng.
// severity: medium khi vượt ngưỡng, high khi >= 2× ngưỡng.
// Trả {warnings:[{region, kind, severity, value, threshold, unit,
//   vertexIndices, maxVertexIndex}], warningCount, worst, regions}.
export function warnDeformedRegions(restPositions, deformedPositions, regions, opts = {}) {
  if (!Array.isArray(restPositions) || !Array.isArray(deformedPositions)) {
    throw new Error('warnDeformedRegions: cần restPositions + deformedPositions.');
  }
  const reference = opts.referencePositions || restPositions;
  const thresholds = {
    collapseMm: opts.collapseMm ?? DEFORM_WARN_DEFAULTS_86.collapseMm,
    displacementMm: opts.displacementMm ?? DEFORM_WARN_DEFAULTS_86.displacementMm,
  };
  const warnings = [];
  const regionReports = [];
  for (const region of regions || []) {
    const radius = region.radius ?? 0.12;
    if (!(radius > 0)) throw new Error(`warnDeformedRegions: vùng '${region.name}' cần radius > 0.`);
    const axis = region.axis || opts.axis;
    const inRegion = [];
    restPositions.forEach((p, vi) => {
      if (dist(p, region.center) <= radius) inRegion.push(vi);
    });
    let maxCollapse = 0; let collapseVi = -1;
    if (axis) {
      const c = measureRadialCollapse(restPositions, deformedPositions, region.center, axis, radius);
      maxCollapse = c.maxCollapseMm;
      const worst = c.perVertex.reduce((a, b) => (b.collapseMm > a.collapseMm ? b : a), c.perVertex[0] || null);
      collapseVi = worst ? worst.vertexIndex : -1;
    }
    let maxDisp = 0; let dispVi = -1;
    for (const vi of inRegion) {
      const d = dist(deformedPositions[vi], reference[vi]) * 1000;
      if (d > maxDisp) { maxDisp = d; dispVi = vi; }
    }
    regionReports.push({
      name: region.name,
      vertexCount: inRegion.length,
      maxCollapseMm: round4(maxCollapse),
      maxDisplacementMm: round4(maxDisp),
    });
    const pushWarn = (kind, value, threshold, unit, maxVi) => {
      if (value <= threshold) return;
      const ratio = value / threshold;
      warnings.push({
        region: region.name,
        kind,
        severity: ratio >= 2 ? 'high' : 'medium',
        value: round4(value),
        threshold,
        ratio: round4(ratio),
        unit,
        vertexIndices: inRegion,
        maxVertexIndex: maxVi,
      });
    };
    pushWarn('collapse', maxCollapse, thresholds.collapseMm, 'mm', collapseVi);
    pushWarn('displacement', maxDisp, thresholds.displacementMm, 'mm', dispVi);
  }
  const worst = warnings.reduce((a, b) => (b.ratio > (a?.ratio ?? 0) ? b : a), null);
  return { warnings, warningCount: warnings.length, worst, regions: regionReports };
}

export { deformationPreview, measureCorrectiveEffect };
