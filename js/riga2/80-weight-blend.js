// 80-weight-blend.js — RIGA 2.4 BLEND WEIGHT MỞ RỘNG (vượt 2.060 mục)
// Trộn weight skinning giữa các xương trên dữ liệu mesh thuần (kiểu module 28):
//   data = {
//     positions: [[x,y,z], ...],
//     indices: [i0,i1,i2, ...] | undefined,
//     normals: [[x,y,z], ...] | undefined,
//     bonePositions: { boneName: [x,y,z] },
//     boneSegments: { boneName: { head:[x,y,z], tail:[x,y,z] } } | undefined,
//     weights: { vertexIndex: { boneName: w } },
//     locked: [boneName, ...] | undefined,
//     selectedVertices: [i, ...] | undefined,
//   }
// ES module thuần: không DOM, không import three, không side-effect.
// Mọi hàm TRẢ DỮ LIỆU MỚI (deep-copy qua cloneWeightData của module 28),
// không mutate input — trừ khi tên hàm nói rõ.
// Chế độ trộn (mode):
//   - 'distance':    factor theo tỉ lệ khoảng cách tới 2 xương (gần xương nào
//                     thì weight xương đó lớn). Dùng đoạn xương (boneSegments)
//                     nếu có, không thì dùng điểm khớp (bonePositions).
//   - 'directional': factor theo hình chiếu của vertex lên 1 hướng (mặc định
//                     vector boneA -> boneB), neo 0/1 tại 2 đầu khớp.
//   - 'zone':        chỉ trộn trong vùng khớp (tâm + bán kính, vd vai/khuỷu/
//                     gối); ngoài vùng giữ nguyên weight cũ.
//   - 'linear' / 'smoothstep' / 'curve': KHÔNG phải mode độc lập mà là DẠNG
//                     ĐƯỜNG CONG áp lên factor (curve): linear = giữ nguyên,
//                     smoothstep = S-curve, curve = điểm kiểm soát do user nhập
//                     ([[t,v],...] nội suy tuyến tính từng đoạn).
// Blend giữa boneA/boneB: tổng (wA + wB) được chia lại theo factor f:
//   wA' = total * (1 - f), wB' = total * f — các xương khác không đổi,
//   normalize lại sau cùng nên tổng mỗi vertex vẫn = 1 (đo được).
// strength 0..1: trộn một phần — factor cuối = lerp(f_gốc, f_mục_tiêu, strength),
//   f_gốc suy từ weight hiện tại (wB / (wA + wB)).
// blendPreview: trả danh sách đỉnh + factor + weight trộn — viewport tô màu
//   (integrator nối UI sau; module này không vẽ).
// Giới hạn thật:
// - Distance/directional dùng khoảng cách Euclid tới đoạn/thẳng xương —
//   xấp xỉ, không phải geodesic trên bề mặt cong (như module 28).
// - Zone là hình cầu quanh tâm khớp, không phải vùng giải phẫu thật.
// - Không có SkinnedMesh/GLB ở đây: panel web nạp mesh thật rồi chuyển sang
//   dữ liệu thuần (xem meshToWeightData trong module 48) mới gọi các hàm này.

import { cloneWeightData, buildAdjacency } from './28-weight-paint.js';

const MAX_INFLUENCES_DEFAULT = 4;

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(x));
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function distToSegment(p, a, b) {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return dist(p, a);
  const t = clamp(dot(sub(p, a), ab) / l2, 0, 1);
  return dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
}
function projOnSegment(p, a, b) {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return 0;
  return clamp(dot(sub(p, a), ab) / l2, 0, 1);
}

export const BLEND_MODES_80 = ['distance', 'directional', 'zone'];
export const BLEND_CURVES_80 = ['linear', 'smoothstep', 'curve'];

// Vùng khớp có sẵn: mỗi vùng = cặp xương (parent -> child) + tâm khớp mặc
// định lấy từ bonePositions[child] (đầu xương con = khớp). Bán kính mặc
// định 0,2 m — user chỉnh qua opts.radius. Tên xương có hậu tố _L/_R được
// suy ra tự động: zone 'elbow' + side 'L' -> upperArm_L/lowerArm_L.
export const JOINT_ZONES_80 = {
  shoulder: { parent: 'shoulder', child: 'upperArm', label: 'Vai' },
  elbow: { parent: 'upperArm', child: 'lowerArm', label: 'Khuỷu tay' },
  wrist: { parent: 'lowerArm', child: 'hand', label: 'Cổ tay' },
  hip: { parent: 'hips', child: 'upperLeg', label: 'Hông' },
  knee: { parent: 'upperLeg', child: 'lowerLeg', label: 'Gối' },
  ankle: { parent: 'lowerLeg', child: 'foot', label: 'Cổ chân' },
  neck: { parent: 'chest', child: 'neck', label: 'Cổ' },
};
export function resolveZoneBones(zoneName, side = '') {
  const z = JOINT_ZONES_80[zoneName];
  if (!z) throw new Error(`resolveZoneBones: zone lạ '${zoneName}' (${Object.keys(JOINT_ZONES_80).join(', ')}).`);
  const suffix = side ? `_${side}` : '';
  const parent = z.parent === 'hips' || z.parent === 'chest' ? z.parent : z.parent + suffix;
  const child = z.child + suffix;
  return { parentBone: parent, childBone: child, label: z.label, side };
}

// ------------------------------------------------------------------ curve ---
export function smoothstep01(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
// evaluateCurve(controlPoints, t): nội suy tuyến tính qua các điểm kiểm soát
// [[t0,v0],[t1,v1],...] (t tăng dần, t trong [0,1], v trong [0,1]).
// Ngoài biên: kẹp về giá trị đầu/cuối. Điểm kiểm soát không hợp lệ -> throw.
export function evaluateCurve(controlPoints, t) {
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) {
    throw new Error('evaluateCurve: controlPoints cần ít nhất 2 điểm [[t,v],...].');
  }
  const pts = controlPoints.map((p) => {
    if (!Array.isArray(p) || p.length < 2 || !p.every(Number.isFinite)) {
      throw new Error('evaluateCurve: mỗi điểm kiểm soát phải là [t, v] số hữu hạn.');
    }
    return [p[0], p[1]];
  }).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < pts.length; i++) {
    if (pts[i][0] <= pts[i - 1][0]) throw new Error('evaluateCurve: t của điểm kiểm soát phải tăng dần.');
  }
  const x = clamp(t, 0, 1);
  if (x <= pts[0][0]) return clamp(pts[0][1], 0, 1);
  if (x >= pts[pts.length - 1][0]) return clamp(pts[pts.length - 1][1], 0, 1);
  for (let i = 1; i < pts.length; i++) {
    if (x <= pts[i][0]) {
      const [t0, v0] = pts[i - 1];
      const [t1, v1] = pts[i];
      const k = (x - t0) / (t1 - t0);
      return clamp(v0 + (v1 - v0) * k, 0, 1);
    }
  }
  return clamp(pts[pts.length - 1][1], 0, 1);
}
// applyCurve(curve, controlPoints, t): 'linear' giữ nguyên, 'smoothstep'
// S-curve, 'curve' dùng điểm kiểm soát do user nhập.
export function applyCurve(curve, controlPoints, t) {
  if (curve === 'smoothstep') return smoothstep01(t);
  if (curve === 'curve') return evaluateCurve(controlPoints, t);
  if (curve === 'linear' || curve == null) return clamp(t, 0, 1);
  throw new Error(`applyCurve: curve lạ '${curve}' (linear | smoothstep | curve).`);
}

// ------------------------------------------------------- factor per vertex ---
function boneDistance(data, p, bone) {
  const seg = data.boneSegments?.[bone];
  if (seg && isVec3(seg.head) && isVec3(seg.tail)) return distToSegment(p, seg.head, seg.tail);
  const bp = data.bonePositions?.[bone];
  return bp ? dist(p, bp) : Infinity;
}
// factorForVertex(data, vi, opts): factor f trong [0,1] — 0 = toàn boneA,
// 1 = toàn boneB. Trả {factor, inZone} (inZone=false chỉ ở mode zone khi
// vertex ngoài vùng — caller giữ nguyên weight).
export function factorForVertex(data, vi, opts = {}) {
  const { boneA, boneB } = opts;
  if (!boneA || !boneB) throw new Error('factorForVertex: boneA + boneB bắt buộc.');
  const p = data.positions[vi];
  if (!p) throw new Error(`factorForVertex: không có vertex ${vi}.`);
  const mode = opts.mode || 'distance';
  const curve = opts.curve || 'smoothstep';
  let f;
  let inZone = true;
  if (mode === 'distance') {
    const dA = boneDistance(data, p, boneA);
    const dB = boneDistance(data, p, boneB);
    if (!Number.isFinite(dA) || !Number.isFinite(dB)) {
      throw new Error(`factorForVertex: không đo được khoảng cách tới '${boneA}'/'${boneB}' (thiếu bonePositions/boneSegments).`);
    }
    f = (dA + dB) < 1e-12 ? 0.5 : dA / (dA + dB);
  } else if (mode === 'directional') {
    // Hướng mặc định: boneA -> boneB. Neo 0 tại boneA, 1 tại boneB (hình
    // chiếu lên hướng). opts.direction [x,y,z] + opts.anchorA/anchorB cho
    // phép neo tùy chỉnh.
    let dir = opts.direction;
    let a0 = opts.anchorA;
    let b0 = opts.anchorB;
    if (!isVec3(dir)) {
      const pa = data.bonePositions?.[boneA];
      const pb = data.bonePositions?.[boneB];
      if (!pa || !pb) throw new Error(`factorForVertex: directional cần bonePositions của '${boneA}'/'${boneB}' hoặc opts.direction.`);
      dir = sub(pb, pa);
      a0 = pa; b0 = pb;
    }
    const dl = len(dir);
    if (dl < 1e-12) throw new Error('factorForVertex: direction suy biến (độ dài ~0).');
    const unit = [dir[0] / dl, dir[1] / dl, dir[2] / dl];
    const origin = isVec3(a0) ? a0 : data.bonePositions?.[boneA];
    const end = isVec3(b0) ? b0 : data.bonePositions?.[boneB];
    const span = end ? dot(sub(end, origin), unit) : dl;
    if (Math.abs(span) < 1e-12) throw new Error('factorForVertex: anchorA/anchorB trùng nhau trên hướng trộn.');
    f = dot(sub(p, origin), unit) / span;
  } else if (mode === 'zone') {
    // Vùng khớp: tâm = bonePositions[child] (mặc định boneB), bán kính
    // opts.radius. Trong vùng: factor theo hình chiếu lên trục
    // parent->child (0 phía parent, 1 phía child) rồi qua curve; ngoài
    // vùng: inZone=false (giữ nguyên).
    const center = isVec3(opts.zoneCenter) ? opts.zoneCenter : data.bonePositions?.[boneB];
    if (!center) throw new Error(`factorForVertex: zone cần bonePositions của '${boneB}' hoặc opts.zoneCenter.`);
    const radius = opts.radius ?? 0.2;
    if (!(radius > 0)) throw new Error('factorForVertex: zone cần radius > 0.');
    const d = dist(p, center);
    if (d > radius) return { factor: 0, inZone: false };
    const pa = data.bonePositions?.[boneA];
    const pb = data.bonePositions?.[boneB];
    if (pa && pb) f = projOnSegment(p, pa, pb);
    else f = 1 - d / radius;
    inZone = true;
  } else {
    throw new Error(`factorForVertex: mode lạ '${mode}' (${BLEND_MODES_80.join(', ')}).`);
  }
  return { factor: applyCurve(curve, opts.controlPoints, clamp(f, 0, 1)), inZone };
}

function vertexWeight(weights, vi, bone) {
  return (weights?.[String(vi)]?.[bone]) ?? 0;
}
function setVertexWeight(weights, vi, bone, value) {
  const key = String(vi);
  if (!weights[key]) weights[key] = {};
  const v = clamp(value, 0, 1);
  if (v <= 0) delete weights[key][bone];
  else weights[key][bone] = +v.toFixed(6);
  if (Object.keys(weights[key]).length === 0) delete weights[key];
}
function normalizeVertexWeights(weights, vi, locked = [], maxInfluences = MAX_INFLUENCES_DEFAULT) {
  const w = weights[String(vi)];
  if (!w) return;
  const entries = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, Math.max(1, maxInfluences));
  let lockedSum = 0; let freeSum = 0;
  for (const [b, v] of entries) {
    if (locked.includes(b)) lockedSum += v;
    else freeSum += v;
  }
  const target = 1 - lockedSum;
  if (freeSum <= 1e-9 || target <= 0) return;
  const next = {};
  for (const [b, v] of entries) next[b] = locked.includes(b) ? v : +(v * (target / freeSum)).toFixed(6);
  weights[String(vi)] = next;
}
function weightSum(weights, vi) {
  return Object.values(weights[String(vi)] || {}).reduce((s, w) => s + w, 0);
}

// ------------------------------------------------------------- blend 2 bones ---
// blendWeightsBetweenBones(data, opts): trộn weight boneA <-> boneB.
// opts: {boneA, boneB, mode='distance', curve='smoothstep', controlPoints,
//   direction, anchorA, anchorB, zoneCenter, radius, strength=1,
//   vertexIndices, locked, maxInfluences=4}
// Trả {data, report} — report: {changedVertices, skippedVertices,
//   maxDelta, meanDelta, maxSumError, factors:[{vertexIndex, factor, inZone}]}.
export function blendWeightsBetweenBones(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('blendWeightsBetweenBones: data.positions bắt buộc.');
  const { boneA, boneB } = opts;
  if (!boneA || !boneB) throw new Error('blendWeightsBetweenBones: boneA + boneB bắt buộc.');
  if (boneA === boneB) throw new Error('blendWeightsBetweenBones: boneA phải khác boneB.');
  const strength = clamp(opts.strength ?? 1, 0, 1);
  const locked = [...(data.locked || []), ...(opts.locked || [])];
  if (locked.includes(boneA) || locked.includes(boneB)) {
    throw new Error(`blendWeightsBetweenBones: '${boneA}'/'${boneB}' đang bị khóa (locked) — không trộn được.`);
  }
  const out = cloneWeightData(data);
  const targets = opts.vertexIndices ?? data.positions.map((_, i) => i);
  const factors = [];
  let changed = 0; let skipped = 0; let maxDelta = 0; let sumDelta = 0;
  for (const vi of targets) {
    const wA = vertexWeight(out.weights, vi, boneA);
    const wB = vertexWeight(out.weights, vi, boneB);
    const total = wA + wB;
    const { factor, inZone } = factorForVertex(out, vi, opts);
    factors.push({ vertexIndex: vi, factor: +factor.toFixed(6), inZone });
    if (!inZone || total <= 1e-9) { skipped += 1; continue; }
    // strength: trộn một phần từ factor gốc (suy từ weight hiện tại).
    const f0 = wB / total;
    const f = f0 + (factor - f0) * strength;
    const nA = total * (1 - f);
    const nB = total * f;
    const d = Math.max(Math.abs(nA - wA), Math.abs(nB - wB));
    setVertexWeight(out.weights, vi, boneA, nA);
    setVertexWeight(out.weights, vi, boneB, nB);
    normalizeVertexWeights(out.weights, vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
    if (d > 1e-9) { changed += 1; maxDelta = Math.max(maxDelta, d); sumDelta += d; }
  }
  let maxSumError = 0;
  for (const vi of targets) {
    const s = weightSum(out.weights, vi);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  }
  return {
    data: out,
    report: {
      boneA, boneB, mode: opts.mode || 'distance', curve: opts.curve || 'smoothstep',
      strength, vertexCount: targets.length, changedVertices: changed,
      skippedVertices: skipped, maxDelta: +maxDelta.toFixed(6),
      meanDelta: changed ? +(sumDelta / changed).toFixed(6) : 0,
      maxSumError: +maxSumError.toFixed(6), factors,
    },
  };
}

// blendWeightsMultiBone(data, opts): trộn N xương cùng lúc theo khoảng cách
// (inverse-distance): mỗi xương nhận tỉ trọng score/sumScore, nhân với tổng
// weight hiện tại của nhóm xương đó. opts: {bones:[...], curve, power=1,
//   vertexIndices, locked, maxInfluences=4}. Trả {data, report}.
export function blendWeightsMultiBone(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('blendWeightsMultiBone: data.positions bắt buộc.');
  const bones = opts.bones;
  if (!Array.isArray(bones) || bones.length < 2) throw new Error('blendWeightsMultiBone: bones cần ít nhất 2 xương.');
  const power = opts.power ?? 1;
  if (!(power > 0)) throw new Error('blendWeightsMultiBone: power phải > 0.');
  const locked = [...(data.locked || []), ...(opts.locked || [])];
  for (const b of bones) {
    if (locked.includes(b)) throw new Error(`blendWeightsMultiBone: xương '${b}' đang bị khóa.`);
  }
  const out = cloneWeightData(data);
  const targets = opts.vertexIndices ?? data.positions.map((_, i) => i);
  let changed = 0; let skipped = 0; let maxDelta = 0; let sumDelta = 0;
  for (const vi of targets) {
    const p = data.positions[vi];
    const scores = bones.map((b) => {
      const d = boneDistance(out, p, b);
      if (!Number.isFinite(d)) throw new Error(`blendWeightsMultiBone: không đo được khoảng cách tới '${b}'.`);
      return 1 / Math.pow(1 + d, power);
    });
    const scoreSum = scores.reduce((s, v) => s + v, 0);
    const total = bones.reduce((s, b) => s + vertexWeight(out.weights, vi, b), 0);
    if (total <= 1e-9 || scoreSum <= 1e-12) { skipped += 1; continue; }
    let d = 0;
    bones.forEach((b, k) => {
      const nw = total * (scores[k] / scoreSum);
      d = Math.max(d, Math.abs(nw - vertexWeight(out.weights, vi, b)));
      setVertexWeight(out.weights, vi, b, nw);
    });
    normalizeVertexWeights(out.weights, vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
    if (d > 1e-9) { changed += 1; maxDelta = Math.max(maxDelta, d); sumDelta += d; }
  }
  let maxSumError = 0;
  for (const vi of targets) {
    const s = weightSum(out.weights, vi);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  }
  return {
    data: out,
    report: {
      bones: [...bones], vertexCount: targets.length, changedVertices: changed,
      skippedVertices: skipped, maxDelta: +maxDelta.toFixed(6),
      meanDelta: changed ? +(sumDelta / changed).toFixed(6) : 0,
      maxSumError: +maxSumError.toFixed(6),
    },
  };
}

// --------------------------------------------------------------- preview ---
// blendPreview(data, opts): danh sách đỉnh + factor + weight trước/sau trộn —
// viewport tô màu vùng trộn (màu theo factor: 0 = boneA, 1 = boneB).
// Không mutate data. Trả [{vertexIndex, position, factor, inZone,
//   weightA, weightB, blendedWeightA, blendedWeightB, color:[r,g,b]}].
// color: lerp xanh dương (boneA) -> đỏ (boneB) theo factor.
export function blendPreview(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('blendPreview: data.positions bắt buộc.');
  const { boneA, boneB } = opts;
  if (!boneA || !boneB) throw new Error('blendPreview: boneA + boneB bắt buộc.');
  const strength = clamp(opts.strength ?? 1, 0, 1);
  const targets = opts.vertexIndices ?? data.positions.map((_, i) => i);
  const out = [];
  for (const vi of targets) {
    const wA = vertexWeight(data.weights, vi, boneA);
    const wB = vertexWeight(data.weights, vi, boneB);
    const total = wA + wB;
    const { factor, inZone } = factorForVertex(data, vi, opts);
    const f0 = total > 1e-9 ? wB / total : factor;
    const f = f0 + (factor - f0) * strength;
    const bA = total * (1 - f);
    const bB = total * f;
    out.push({
      vertexIndex: vi,
      position: [...data.positions[vi]],
      factor: +factor.toFixed(6),
      inZone,
      weightA: +wA.toFixed(6),
      weightB: +wB.toFixed(6),
      blendedWeightA: +bA.toFixed(6),
      blendedWeightB: +bB.toFixed(6),
      // Xanh dương (0,0,1) -> đỏ (1,0,0); ngoài vùng trộn -> xám.
      color: inZone
        ? [+f.toFixed(4), 0, +(1 - f).toFixed(4)]
        : [0.5, 0.5, 0.5],
    });
  }
  return out;
}

// -------------------------------------------------------------- measure ---
// measureBlend(before, after, opts): so 2 bộ weight — số đỉnh đổi, delta
// lớn nhất/trung bình (theo boneA/boneB hoặc mọi xương), sai số tổng weight.
export function measureBlend(before, after, opts = {}) {
  if (!before?.positions || !after?.positions) throw new Error('measureBlend: cần data before + after.');
  const bones = opts.bones || null;
  let changed = 0; let maxDelta = 0; let sumDelta = 0; let pairs = 0;
  let maxSumError = 0;
  before.positions.forEach((_, vi) => {
    const wb = before.weights?.[String(vi)] || {};
    const wa = after.weights?.[String(vi)] || {};
    const all = new Set([...Object.keys(wb), ...Object.keys(wa)]);
    let d = 0;
    for (const b of all) {
      if (bones && !bones.includes(b)) continue;
      d = Math.max(d, Math.abs((wa[b] ?? 0) - (wb[b] ?? 0)));
    }
    if (d > 1e-9) { changed += 1; maxDelta = Math.max(maxDelta, d); sumDelta += d; pairs += 1; }
    const s = Object.values(wa).reduce((x, w) => x + w, 0);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  });
  return {
    vertexCount: before.positions.length,
    changedVertices: changed,
    maxDelta: +maxDelta.toFixed(6),
    meanDelta: pairs ? +(sumDelta / pairs).toFixed(6) : 0,
    maxSumError: +maxSumError.toFixed(6),
  };
}

// Tiện ích: factor trung bình của vùng trộn (để UI hiện "vùng trộn đang ở
// khoảng 0,35") + danh sách đỉnh trong vùng.
export function blendZoneSummary(data, opts = {}) {
  const preview = blendPreview(data, opts);
  const inZone = preview.filter((p) => p.inZone);
  if (!inZone.length) return { inZoneVertices: 0, meanFactor: 0, minFactor: 0, maxFactor: 0, vertexIndices: [] };
  const fs = inZone.map((p) => p.factor);
  return {
    inZoneVertices: inZone.length,
    meanFactor: +(fs.reduce((s, v) => s + v, 0) / fs.length).toFixed(6),
    minFactor: +Math.min(...fs).toFixed(6),
    maxFactor: +Math.max(...fs).toFixed(6),
    vertexIndices: inZone.map((p) => p.vertexIndex),
  };
}

// buildAdjacency re-export để integrator/brush dùng chung 1 lưới kề.
export { buildAdjacency };
