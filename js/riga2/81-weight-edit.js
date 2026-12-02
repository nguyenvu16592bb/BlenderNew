// 81-weight-edit.js — RIGA 2.4 BLEND WEIGHT MỞ RỘNG (vượt 2.060 mục)
// Công cụ sửa weight nâng cao + đo/kiểm weight, trên dữ liệu mesh thuần
// (kiểu module 28 — xem 80-weight-blend.js). ES module thuần: không DOM,
// không import three, không side-effect. Mọi hàm TRẢ DỮ LIỆU MỚI (deep-copy
// qua cloneWeightData), không mutate input; hàm đo trả {data, report} để
// số đo đi kèm kết quả thay vì phải đo riêng.
//   - smooth / blur / sharpen weight qua k đỉnh kề (đo độ giảm/tăng gradient)
//   - gradient weight dọc theo xương (đo slope /m)
//   - normalize lại sau mỗi lần sửa (tổng weight mỗi đỉnh = 1, đo được)
//   - clamp weight 0–1, prune influence < ngưỡng (đo số influence còn lại)
//   - mirror weight trái/phải (đo sai số đối xứng)
//   - transfer weight mesh này -> mesh khác theo vị trí gần nhất (đo sai số)
//   - bảng đo weight từng đỉnh, heatmap theo xương chọn, cảnh báo đỉnh lỗi
//   - đo biến dạng sau khi trộn weight: di chuyển khớp (ma trận xương) rồi
//     đo độ giãn mesh (đổi dài cạnh) bằng LBS.
// Gradient weight: trung bình |w_u - w_v| trên mọi cạnh kề (adjacency theo
// index, hoặc k-nearest khi không có index — như module 28).
// Giới hạn thật:
// - Smooth/blur/sharpen dùng kề theo index (topology), không phải geodesic
//   chính xác; k-nearest khi không có index là xấp xỉ theo vị trí.
// - Transfer theo vertex gần nhất (Euclid): 2 mesh khác tỉ lệ/tư thế sẽ
//   lệch — report meanDistance/maxDistance nói rõ độ lệch đó.
// - Đo giãn mesh là LBS tuyến tính (như module 28 deformationPreview),
//   chưa tính DQS hay volume preservation.

import { cloneWeightData, buildAdjacency, mirrorBoneName } from './28-weight-paint.js';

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
function weightSum(weights, vi) {
  return Object.values(weights[String(vi)] || {}).reduce((s, w) => s + w, 0);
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
// Vòng kề bậc k của 1 vertex (BFS trên adjacency): rings=1 là kề trực tiếp,
// rings=2 thêm kề của kề. Trả Set chỉ số (không gồm chính vertex).
function kRingNeighbors(adj, vi, rings) {
  const seen = new Set([vi]);
  let frontier = [vi];
  for (let r = 0; r < rings; r++) {
    const next = [];
    for (const u of frontier) {
      for (const v of adj[u] || []) {
        if (!seen.has(v)) { seen.add(v); next.push(v); }
      }
    }
    frontier = next;
    if (!frontier.length) break;
  }
  seen.delete(vi);
  return seen;
}
// Gradient weight của 1 xương: trung bình |w_u - w_v| trên mọi cạnh kề.
export function measureWeightGradient(data, bone, adj = null) {
  const a = adj || buildAdjacency(data.positions, data.indices);
  let sum = 0; let edges = 0; let max = 0;
  for (let u = 0; u < data.positions.length; u++) {
    for (const v of a[u] || []) {
      if (v <= u) continue; // mỗi cạnh đếm 1 lần
      const d = Math.abs(vertexWeight(data.weights, u, bone) - vertexWeight(data.weights, v, bone));
      sum += d; edges += 1; max = Math.max(max, d);
    }
  }
  return {
    bone, edges, meanGradient: edges ? +(sum / edges).toFixed(6) : 0,
    maxGradient: +max.toFixed(6),
  };
}

// ------------------------------------------------------------- smooth/blur ---
// smoothWeights(data, bone, opts): làm mượt weight xương qua k đỉnh kề.
// opts: {passes=1, strength=1, rings=1, vertexIndices, locked, autoNormalize=true}
// Trả {data, report:{gradientBefore, gradientAfter, gradientReduction,
//   gradientReductionPct, passes, rings, changedVertices}}.
export function smoothWeights(data, bone, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('smoothWeights: data.positions bắt buộc.');
  if (!bone) throw new Error('smoothWeights: bone bắt buộc.');
  const out = cloneWeightData(data);
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  if (locked.includes(bone)) throw new Error(`smoothWeights: xương '${bone}' đang bị khóa.`);
  const adj = buildAdjacency(data.positions, data.indices);
  const passes = opts.passes ?? 1;
  const strength = clamp(opts.strength ?? 1, 0, 1);
  const rings = Math.max(1, opts.rings ?? 1);
  const targets = new Set(opts.vertexIndices ?? data.positions.map((_, i) => i));
  const before = measureWeightGradient(out, bone, adj);
  const changedSet = new Set();
  for (let p = 0; p < passes; p++) {
    const snap = JSON.parse(JSON.stringify(out.weights));
    for (const vi of targets) {
      const ring = kRingNeighbors(adj, vi, rings);
      if (!ring.size) continue;
      let sum = vertexWeight(snap, vi, bone); let count = 1;
      for (const j of ring) { sum += vertexWeight(snap, j, bone); count += 1; }
      const avg = sum / count;
      const cur = vertexWeight(out.weights, vi, bone);
      const nw = cur + (avg - cur) * strength;
      if (Math.abs(nw - cur) > 1e-9) changedSet.add(vi);
      setVertexWeight(out.weights, vi, bone, nw);
      if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
    }
  }
  const after = measureWeightGradient(out, bone, adj);
  const reduction = before.meanGradient - after.meanGradient;
  return {
    data: out,
    report: {
      bone, passes, rings, strength,
      gradientBefore: before.meanGradient, gradientAfter: after.meanGradient,
      maxGradientBefore: before.maxGradient, maxGradientAfter: after.maxGradient,
      gradientReduction: +reduction.toFixed(6),
      gradientReductionPct: before.meanGradient > 1e-12
        ? +((reduction / before.meanGradient) * 100).toFixed(2) : 0,
      changedVertices: changedSet.size,
    },
  };
}
export const blurWeights = (d, bone, o = {}) => smoothWeights(d, bone, { ...o, rings: Math.max(2, o.rings ?? 2), passes: (o.passes ?? 1) + 1 });

// sharpenWeights(data, bone, opts): đẩy weight ra xa trung bình kề
// (w' = w + (w - avg) * strength), kẹp 0–1, normalize lại.
// Trả {data, report:{gradientBefore, gradientAfter, gradientIncrease,
//   gradientIncreasePct, changedVertices}}.
export function sharpenWeights(data, bone, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('sharpenWeights: data.positions bắt buộc.');
  if (!bone) throw new Error('sharpenWeights: bone bắt buộc.');
  const out = cloneWeightData(data);
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  if (locked.includes(bone)) throw new Error(`sharpenWeights: xương '${bone}' đang bị khóa.`);
  const adj = buildAdjacency(data.positions, data.indices);
  const passes = opts.passes ?? 1;
  const strength = clamp(opts.strength ?? 1, 0, 1);
  const rings = Math.max(1, opts.rings ?? 1);
  const targets = new Set(opts.vertexIndices ?? data.positions.map((_, i) => i));
  const before = measureWeightGradient(out, bone, adj);
  const changedSet = new Set();
  for (let p = 0; p < passes; p++) {
    const snap = JSON.parse(JSON.stringify(out.weights));
    for (const vi of targets) {
      const ring = kRingNeighbors(adj, vi, rings);
      if (!ring.size) continue;
      let sum = 0; let count = 0;
      for (const j of ring) { sum += vertexWeight(snap, j, bone); count += 1; }
      const avg = sum / count;
      const cur = vertexWeight(out.weights, vi, bone);
      const nw = clamp(cur + (cur - avg) * strength, 0, 1);
      if (Math.abs(nw - cur) > 1e-9) changedSet.add(vi);
      setVertexWeight(out.weights, vi, bone, nw);
      if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
    }
  }
  const after = measureWeightGradient(out, bone, adj);
  const increase = after.meanGradient - before.meanGradient;
  return {
    data: out,
    report: {
      bone, passes, rings, strength,
      gradientBefore: before.meanGradient, gradientAfter: after.meanGradient,
      gradientIncrease: +increase.toFixed(6),
      gradientIncreasePct: before.meanGradient > 1e-12
        ? +((increase / before.meanGradient) * 100).toFixed(2) : 0,
      changedVertices: changedSet.size,
    },
  };
}

// ------------------------------------------------------- gradient dọc xương ---
// gradientAlongBone(data, bone, opts): đặt weight xương chạy dọc theo đoạn
// xương head->tail (hoặc opts.direction + opts.origin): t=0 tại head -> weight
// `from`, t=1 tại tail -> weight `to`; qua curve linear/smoothstep.
// opts: {from=0, to=1, curve='linear', direction, origin, end, vertexIndices,
//   maxDistance=Infinity, locked}. Trả {data, report:{minWeight, maxWeight,
//   slopePerMeter, segmentLength, changedVertices}}.
export function gradientAlongBone(data, bone, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('gradientAlongBone: data.positions bắt buộc.');
  if (!bone) throw new Error('gradientAlongBone: bone bắt buộc.');
  const out = cloneWeightData(data);
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  if (locked.includes(bone)) throw new Error(`gradientAlongBone: xương '${bone}' đang bị khóa.`);
  const seg = data.boneSegments?.[bone];
  let head; let tail;
  if (isVec3(opts.origin) && isVec3(opts.end)) { head = opts.origin; tail = opts.end; }
  else if (seg && isVec3(seg.head) && isVec3(seg.tail)) { head = seg.head; tail = seg.tail; }
  else if (isVec3(opts.direction)) {
    const bp = data.bonePositions?.[bone];
    if (!bp) throw new Error(`gradientAlongBone: cần bonePositions của '${bone}' để neo direction.`);
    const dl = len(opts.direction);
    if (dl < 1e-12) throw new Error('gradientAlongBone: direction suy biến.');
    head = bp;
    tail = [bp[0] + opts.direction[0], bp[1] + opts.direction[1], bp[2] + opts.direction[2]];
  } else {
    throw new Error(`gradientAlongBone: xương '${bone}' thiếu boneSegments (head/tail) — cần opts.origin+end hoặc opts.direction.`);
  }
  const axis = sub(tail, head);
  const axisLen = len(axis);
  if (axisLen < 1e-12) throw new Error('gradientAlongBone: đoạn xương suy biến (head == tail).');
  const from = clamp(opts.from ?? 0, 0, 1);
  const to = clamp(opts.to ?? 1, 0, 1);
  const curve = opts.curve || 'linear';
  const maxDistance = opts.maxDistance ?? Infinity;
  const targets = opts.vertexIndices ?? data.positions.map((_, i) => i);
  let changed = 0; let minW = Infinity; let maxW = -Infinity;
  for (const vi of targets) {
    const p = data.positions[vi];
    if (distToSegment(p, head, tail) > maxDistance) continue;
    const tRaw = clamp(dot(sub(p, head), axis) / (axisLen * axisLen), 0, 1);
    const t = curve === 'smoothstep' ? tRaw * tRaw * (3 - 2 * tRaw) : tRaw;
    const nw = from + (to - from) * t;
    if (Math.abs(nw - vertexWeight(out.weights, vi, bone)) > 1e-9) changed += 1;
    setVertexWeight(out.weights, vi, bone, nw);
    if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
    minW = Math.min(minW, nw); maxW = Math.max(maxW, nw);
  }
  return {
    data: out,
    report: {
      bone, from, to, curve, segmentLength: +axisLen.toFixed(6),
      slopePerMeter: +((to - from) / axisLen).toFixed(6),
      minWeight: changed ? +minW.toFixed(6) : null,
      maxWeight: changed ? +maxW.toFixed(6) : null,
      changedVertices: changed,
    },
  };
}

// ------------------------------------------------------------- normalize ---
// normalizeWeightsMeasured(data, opts): normalize mọi vertex (giữ xương khóa,
// tối đa maxInfluences influence lớn nhất). Trả {data, report:
// {maxSumErrorBefore, maxSumErrorAfter, changedVertices, vertexCount}}.
export function normalizeWeightsMeasured(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('normalizeWeightsMeasured: data.positions bắt buộc.');
  const out = cloneWeightData(data);
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  const targets = opts.vertexIndices ?? data.positions.map((_, i) => i);
  let maxBefore = 0; let maxAfter = 0; let changed = 0;
  for (const vi of targets) {
    const s0 = weightSum(out.weights, vi);
    if (s0 > 1e-9) maxBefore = Math.max(maxBefore, Math.abs(s0 - 1));
    const before = JSON.stringify(out.weights[String(vi)] || {});
    normalizeVertexWeights(out.weights, vi, locked, maxInf);
    if (JSON.stringify(out.weights[String(vi)] || {}) !== before) changed += 1;
    const s1 = weightSum(out.weights, vi);
    if (s1 > 1e-9) maxAfter = Math.max(maxAfter, Math.abs(s1 - 1));
  }
  return {
    data: out,
    report: {
      vertexCount: targets.length, changedVertices: changed,
      maxSumErrorBefore: +maxBefore.toFixed(6), maxSumErrorAfter: +maxAfter.toFixed(6),
    },
  };
}

// ----------------------------------------------------------------- clamp ---
// clampWeights(data, opts): kẹp mọi weight về [min, max] rồi normalize lại.
// Trả {data, report:{clampedCount, maxSumErrorAfter}}.
export function clampWeights(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('clampWeights: data.positions bắt buộc.');
  const out = cloneWeightData(data);
  const lo = opts.min ?? 0;
  const hi = opts.max ?? 1;
  if (!(lo >= 0 && hi <= 1 && lo <= hi)) throw new Error('clampWeights: cần 0 <= min <= max <= 1.');
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  let clamped = 0;
  for (const [vi, w] of Object.entries(out.weights)) {
    for (const b of Object.keys(w)) {
      if (locked.includes(b)) continue;
      const v = w[b];
      if (v < lo || v > hi) {
        setVertexWeight(out.weights, +vi, b, clamp(v, lo, hi));
        clamped += 1;
      }
    }
    if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, +vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
  }
  let maxSumError = 0;
  for (let vi = 0; vi < data.positions.length; vi++) {
    const s = weightSum(out.weights, vi);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  }
  return { data: out, report: { clampedCount: clamped, maxSumErrorAfter: +maxSumError.toFixed(6) } };
}

// ----------------------------------------------------------------- prune ---
// pruneWeights(data, opts): xóa influence < threshold (mặc định 0,01) rồi
// normalize lại. Trả {data, report:{removedInfluences, remainingInfluences,
//   remainingMin, remainingMax, remainingMean, verticesEmptied,
//   maxSumErrorAfter}}.
export function pruneWeights(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('pruneWeights: data.positions bắt buộc.');
  const out = cloneWeightData(data);
  const threshold = opts.threshold ?? 0.01;
  if (!(threshold > 0 && threshold < 1)) throw new Error('pruneWeights: threshold phải trong (0, 1).');
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  let removed = 0; let emptied = 0;
  for (const [vi, w] of Object.entries(out.weights)) {
    for (const [b, v] of Object.entries(w)) {
      if (v > 0 && v < threshold && !locked.includes(b)) { delete w[b]; removed += 1; }
    }
    if (Object.keys(w).length === 0) { delete out.weights[vi]; emptied += 1; }
    else if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, +vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
  }
  const counts = [];
  let remaining = 0;
  for (let vi = 0; vi < data.positions.length; vi++) {
    const c = Object.keys(out.weights[String(vi)] || {}).length;
    counts.push(c); remaining += c;
  }
  let maxSumError = 0;
  for (let vi = 0; vi < data.positions.length; vi++) {
    const s = weightSum(out.weights, vi);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  }
  return {
    data: out,
    report: {
      threshold, removedInfluences: removed, remainingInfluences: remaining,
      remainingMin: counts.length ? Math.min(...counts) : 0,
      remainingMax: counts.length ? Math.max(...counts) : 0,
      remainingMean: counts.length ? +(remaining / counts.length).toFixed(4) : 0,
      verticesEmptied: emptied, maxSumErrorAfter: +maxSumError.toFixed(6),
    },
  };
}

// ---------------------------------------------------------------- mirror ---
// mirrorWeightsMeasured(data, opts): mirror weight trái/phải (như module 28
// mirrorWeights, by vertexPosition) + đo sai số đối xứng: với mỗi cặp vertex
// đối xứng (i, j), so w_j[mirrorBone] với w_i[bone].
// opts: {axis='x', direction='all', tolerance=0.01, selectedBones}
// Trả {data, report:{maxError, meanError, checkedPairs, mismatches,
//   mirroredVertices}}.
export function mirrorWeightsMeasured(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('mirrorWeightsMeasured: data.positions bắt buộc.');
  const axis = { x: 0, y: 1, z: 2 }[opts.axis || 'x'] ?? 0;
  const direction = opts.direction || 'all';
  const tolerance = opts.tolerance ?? 0.01;
  const selBones = opts.selectedBones ? new Set(opts.selectedBones) : null;
  // Ghép cặp vertex đối xứng qua trục (sai số vị trí 1e-4, như module 28).
  const pairs = [];
  const pos = data.positions;
  for (let i = 0; i < pos.length; i++) {
    const target = pos[i].map((v, ax) => (ax === axis ? -v : v));
    let best = -1; let bestD = 1e-4;
    for (let j = 0; j < pos.length; j++) {
      if (j === i) continue;
      const d = dist(pos[j], target);
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best >= 0) pairs.push([i, best]);
  }
  const out = cloneWeightData(data);
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  let mirrored = 0;
  const shouldCopy = (bone) => {
    if (selBones && !selBones.has(bone)) return false;
    if (direction === 'leftToRight' && !/_L$/.test(bone) && !/\.L$/.test(bone)) return false;
    if (direction === 'rightToLeft' && !/_R$/.test(bone) && !/\.R$/.test(bone)) return false;
    return true;
  };
  const snapshot = JSON.parse(JSON.stringify(out.weights));
  for (const [i, j] of pairs) {
    const sw = snapshot[String(i)] || {};
    for (const [b, v] of Object.entries(sw)) {
      if (!shouldCopy(b)) continue;
      const mb = mirrorBoneName(b);
      if (mb === b || locked.includes(mb)) continue;
      setVertexWeight(out.weights, j, mb, v);
      mirrored += 1;
    }
    normalizeVertexWeights(out.weights, j, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
  }
  // Đo sai số đối xứng trên kết quả: w_j[mb] phải bằng w_i[b] (gốc).
  let maxError = 0; let sumError = 0; let checked = 0; let mismatches = 0;
  for (const [i, j] of pairs) {
    const sw = snapshot[String(i)] || {};
    for (const [b, v] of Object.entries(sw)) {
      if (!shouldCopy(b)) continue;
      const mb = mirrorBoneName(b);
      if (mb === b) continue;
      checked += 1;
      const got = vertexWeight(out.weights, j, mb);
      const err = Math.abs(got - v);
      maxError = Math.max(maxError, err); sumError += err;
      if (err > tolerance) mismatches += 1;
    }
  }
  return {
    data: out,
    report: {
      axis: opts.axis || 'x', direction, mirroredVertices: mirrored,
      checkedPairs: checked, maxError: +maxError.toFixed(6),
      meanError: checked ? +(sumError / checked).toFixed(6) : 0,
      mismatches, tolerance,
    },
  };
}

// -------------------------------------------------------------- transfer ---
// transferWeightsMeasured(source, target, opts): chép weight từ mesh nguồn
// sang mesh đích theo vertex gần nhất (vị trí Euclid). opts:
// {maxDistance=Infinity, locked, maxInfluences=4}.
// Trả {data, report:{transferredVertices, skippedVertices, meanDistance,
//   maxDistance, meanWeightDelta, maxWeightDelta}} — meanWeightDelta so
// weight mới với weight cũ của đích (0 nếu đích chưa có weight).
export function transferWeightsMeasured(source, target, opts = {}) {
  if (!source || !Array.isArray(source.positions)) throw new Error('transferWeightsMeasured: source.positions bắt buộc.');
  if (!target || !Array.isArray(target.positions)) throw new Error('transferWeightsMeasured: target.positions bắt buộc.');
  const out = cloneWeightData(target);
  const locked = [...(out.locked || []), ...(opts.locked || [])];
  const maxDistance = opts.maxDistance ?? Infinity;
  let transferred = 0; let skipped = 0;
  let sumDist = 0; let maxDist = 0;
  let sumDelta = 0; let maxDelta = 0; let deltaPairs = 0;
  for (let vi = 0; vi < target.positions.length; vi++) {
    let best = -1; let bestD = Infinity;
    for (let j = 0; j < source.positions.length; j++) {
      const d = dist(target.positions[vi], source.positions[j]);
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best < 0 || bestD > maxDistance) { skipped += 1; continue; }
    const sw = source.weights?.[String(best)] || {};
    const oldW = { ...(out.weights[String(vi)] || {}) };
    const next = {};
    for (const [b, v] of Object.entries(sw)) {
      if (!locked.includes(b)) next[b] = v;
    }
    // Xương khóa của đích giữ nguyên.
    for (const b of Object.keys(oldW)) if (locked.includes(b)) next[b] = oldW[b];
    out.weights[String(vi)] = next;
    normalizeVertexWeights(out.weights, vi, locked, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
    transferred += 1; sumDist += bestD; maxDist = Math.max(maxDist, bestD);
    const bones = new Set([...Object.keys(oldW), ...Object.keys(out.weights[String(vi)] || {})]);
    for (const b of bones) {
      const d = Math.abs((out.weights[String(vi)]?.[b] ?? 0) - (oldW[b] ?? 0));
      sumDelta += d; maxDelta = Math.max(maxDelta, d); deltaPairs += 1;
    }
  }
  return {
    data: out,
    report: {
      transferredVertices: transferred, skippedVertices: skipped,
      meanDistance: transferred ? +(sumDist / transferred).toFixed(6) : 0,
      maxDistance: +maxDist.toFixed(6),
      meanWeightDelta: deltaPairs ? +(sumDelta / deltaPairs).toFixed(6) : 0,
      maxWeightDelta: +maxDelta.toFixed(6),
    },
  };
}

// ------------------------------------------------------------ đo / kiểm ---
// weightTable(data, opts): bảng đo từng đỉnh — top influence, tổng, số xương.
// Trả {rows:[{vertexIndex, position, topBone, topWeight, sum, influenceCount,
//   influences:[{bone, weight}]}], summary:{vertexCount, zeroInfluence,
//   overInfluenced, maxSumError}}.
export function weightTable(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('weightTable: data.positions bắt buộc.');
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  const tol = opts.tolerance ?? 0.001;
  const rows = data.positions.map((p, vi) => {
    const w = data.weights?.[String(vi)] || {};
    const influences = Object.entries(w)
      .map(([bone, weight]) => ({ bone, weight: +weight.toFixed(6) }))
      .sort((a, b) => b.weight - a.weight);
    const sum = influences.reduce((s, e) => s + e.weight, 0);
    return {
      vertexIndex: vi, position: [...p],
      topBone: influences[0]?.bone ?? null,
      topWeight: influences[0]?.weight ?? 0,
      sum: +sum.toFixed(6), influenceCount: influences.length, influences,
    };
  });
  let zero = 0; let over = 0; let maxSumError = 0;
  for (const r of rows) {
    if (r.influenceCount === 0) zero += 1;
    if (r.influenceCount > maxInf) over += 1;
    if (r.sum > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(r.sum - 1));
  }
  return {
    rows,
    summary: {
      vertexCount: rows.length, zeroInfluence: zero, overInfluenced: over,
      maxSumError: +maxSumError.toFixed(6), tolerance: tol, maxInfluences: maxInf,
    },
  };
}

// weightHeatmap(data, bone, opts): màu từng đỉnh theo weight xương chọn —
// xanh dương (0) -> xanh lá (0,5) -> vàng (0,75) -> đỏ (1). Trả
// {entries:[{vertexIndex, weight, color:[r,g,b]}], min, max, mean}.
export function weightHeatmap(data, bone, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('weightHeatmap: data.positions bắt buộc.');
  if (!bone) throw new Error('weightHeatmap: bone bắt buộc.');
  const entries = data.positions.map((_, vi) => {
    const w = clamp(vertexWeight(data.weights, vi, bone), 0, 1);
    // Gradient 4 mốc: 0 #0000ff, 0.5 #00ff00, 0.75 #ffff00, 1 #ff0000.
    const stops = [[0, [0, 0, 1]], [0.5, [0, 1, 0]], [0.75, [1, 1, 0]], [1, [1, 0, 0]]];
    let color = stops[stops.length - 1][1];
    if (w <= stops[0][0]) color = stops[0][1];
    else {
      for (let i = 1; i < stops.length; i++) {
        if (w <= stops[i][0]) {
          const [t0, c0] = stops[i - 1];
          const [t1, c1] = stops[i];
          const k = (w - t0) / (t1 - t0);
          color = c0.map((c, j) => +(c + (c1[j] - c) * k).toFixed(4));
          break;
        }
      }
    }
    return { vertexIndex: vi, weight: +w.toFixed(6), color };
  });
  const ws = entries.map((e) => e.weight);
  return {
    entries, bone,
    min: ws.length ? +Math.min(...ws).toFixed(6) : 0,
    max: ws.length ? +Math.max(...ws).toFixed(6) : 0,
    mean: ws.length ? +(ws.reduce((s, v) => s + v, 0) / ws.length).toFixed(6) : 0,
  };
}

// weightWarnings(data, opts): cảnh báo đỉnh lỗi — 0 influence, quá
// maxInfluences influence, tổng weight ≠ 1 (ngoài tolerance).
// Trả {warnings:[{vertexIndex, kind, detail}], counts:{zero, over, unnormalized}}.
export function weightWarnings(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('weightWarnings: data.positions bắt buộc.');
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  const tol = opts.tolerance ?? 0.001;
  const warnings = [];
  data.positions.forEach((_, vi) => {
    const w = data.weights?.[String(vi)] || {};
    const n = Object.keys(w).length;
    const s = Object.values(w).reduce((a, b) => a + b, 0);
    if (n === 0) warnings.push({ vertexIndex: vi, kind: 'zero-influence', detail: 'Đỉnh không có xương nào ảnh hưởng (tổng weight = 0).' });
    if (n > maxInf) warnings.push({ vertexIndex: vi, kind: 'over-influenced', detail: `${n} influence > tối đa ${maxInf}.` });
    if (n > 0 && Math.abs(s - 1) > tol) {
      warnings.push({ vertexIndex: vi, kind: 'unnormalized', detail: `Tổng weight = ${s.toFixed(4)} ≠ 1 (sai số > ${tol}).` });
    }
  });
  return {
    warnings,
    counts: {
      zero: warnings.filter((w) => w.kind === 'zero-influence').length,
      over: warnings.filter((w) => w.kind === 'over-influenced').length,
      unnormalized: warnings.filter((w) => w.kind === 'unnormalized').length,
    },
  };
}

// ------------------------------------------------- đo biến dạng sau trộn ---
// measureMeshStretch(data, boneMatrices): LBS với ma trận xương cho trước
// (row-major 4x4 như module 28 deformationPreview), rồi đo độ giãn mesh:
// với mỗi cạnh tam giác, stretch = |len' - len| / len.
// Trả {maxStretch, meanStretch, maxStretchPct, stretchedEdges:[{a, b,
//   lengthBefore, lengthAfter, stretch}], deformedPositions}.
// boneMatrices thiếu xương nào = identity (xương đó đứng yên).
export function measureMeshStretch(data, boneMatrices = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('measureMeshStretch: data.positions bắt buộc.');
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const applyMat = (m, p) => [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
  const deformed = data.positions.map((p, vi) => {
    const w = data.weights?.[String(vi)] || {};
    const entries = Object.entries(w);
    if (!entries.length) return [...p];
    const acc = [0, 0, 0];
    for (const [b, weight] of entries) {
      const q = applyMat(boneMatrices[b] || identity, p);
      acc[0] += weight * q[0]; acc[1] += weight * q[1]; acc[2] += weight * q[2];
    }
    return acc;
  });
  // Cạnh từ indices (mỗi cạnh 1 lần); không có indices thì dùng kề.
  const edgeSet = new Set();
  const addEdge = (a, b) => { if (a !== b) edgeSet.add(a < b ? `${a}-${b}` : `${b}-${a}`); };
  if (Array.isArray(data.indices) && data.indices.length >= 3) {
    for (let i = 0; i + 2 < data.indices.length; i += 3) {
      addEdge(data.indices[i], data.indices[i + 1]);
      addEdge(data.indices[i + 1], data.indices[i + 2]);
      addEdge(data.indices[i + 2], data.indices[i]);
    }
  } else {
    const adj = buildAdjacency(data.positions, data.indices);
    adj.forEach((ring, u) => { for (const v of ring) addEdge(u, v); });
  }
  const stretchedEdges = [];
  let sum = 0; let max = 0;
  for (const key of edgeSet) {
    const [a, b] = key.split('-').map(Number);
    const l0 = dist(data.positions[a], data.positions[b]);
    if (l0 < 1e-12) continue;
    const l1 = dist(deformed[a], deformed[b]);
    const stretch = Math.abs(l1 - l0) / l0;
    sum += stretch; max = Math.max(max, stretch);
    stretchedEdges.push({
      a, b, lengthBefore: +l0.toFixed(6), lengthAfter: +l1.toFixed(6),
      stretch: +stretch.toFixed(6),
    });
  }
  stretchedEdges.sort((x, y) => y.stretch - x.stretch);
  return {
    edgeCount: stretchedEdges.length,
    maxStretch: +max.toFixed(6),
    meanStretch: stretchedEdges.length ? +(sum / stretchedEdges.length).toFixed(6) : 0,
    maxStretchPct: +(max * 100).toFixed(2),
    stretchedEdges: stretchedEdges.slice(0, 10), // 10 cạnh giãn nhất
    deformedPositions: deformed,
  };
}
