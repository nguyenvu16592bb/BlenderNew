// 28-weight-paint.js — RIGA 2.0 (nhóm B)
// Weight Paint + Vertex Group trên dữ liệu mesh thuần. KHÔNG import 'three',
// KHÔNG dùng DOM, KHÔNG side-effect, KHÔNG fetch/localStorage.
// Dữ liệu mesh thuần:
//   data = {
//     positions: [[x,y,z], ...],            // mét, bắt buộc
//     indices: [i0,i1,i2, ...] | undefined, // tam giác; vắng thì kề tính theo vị trí
//     normals: [[x,y,z], ...] | undefined, // cần cho frontFaceOnly
//     bonePositions: { boneName: [x,y,z] },// vị trí khớp ở bind pose (world)
//     boneSegments: { boneName: { head:[x,y,z], tail:[x,y,z] } } | undefined,
//     weights: { vertexIndex: { boneName: w } }, // w 0..1, tổng mỗi vertex ≈ 1
//     locked: [boneName, ...] | undefined,  // nhóm weight bị khóa
//     selectedVertices: [i, ...] | undefined,
//   }
// Mọi hàm TRẢ DỮ LIỆU MỚI, không mutate input (weights được deep-copy).
// Giới hạn thật:
// - Không có SkinnedMesh/GLB ở đây: đây là toán trên dữ liệu thuần; panel web
//   phải nạp mesh thật (GLB import có SkinnedMesh, hoặc mesh thường rồi gán
//   weight bằng automaticWeightGeneration) rồi mới gọi các hàm này.
// - Geodesic là xấp xỉ BFS trên lưới kề (adjacency), không phải geodesic
//   chính xác trên bề mặt cong.
// - Tablet pressure chỉ là tham số `pressure` 0..1 của hàm — web không có
//   API phần cứng tablet; không bịa là đã đọc được bút thật.
// - Demo rig rigid-segment (24) KHÔNG có vertex để paint — paint lên demo
//   rig phải báo rõ "không có mesh", không giả vờ đã paint được.

const MAX_INFLUENCES_DEFAULT = 4;

function isVec3(v) {
  return Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(x));
}
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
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
function cloneWeights(weights) {
  const out = {};
  for (const [vi, w] of Object.entries(weights || {})) out[vi] = { ...w };
  return out;
}
export function cloneWeightData(data) {
  if (!data || !Array.isArray(data.positions)) throw new Error('cloneWeightData: data.positions bắt buộc.');
  return {
    positions: data.positions.map((p) => [...p]),
    indices: Array.isArray(data.indices) ? [...data.indices] : undefined,
    normals: Array.isArray(data.normals) ? data.normals.map((n) => [...n]) : undefined,
    bonePositions: Object.fromEntries(Object.entries(data.bonePositions || {}).map(([k, v]) => [k, [...v]])),
    boneSegments: data.boneSegments
      ? Object.fromEntries(Object.entries(data.boneSegments).map(([k, s]) => [k, { head: [...s.head], tail: [...s.tail] }]))
      : undefined,
    weights: cloneWeights(data.weights),
    locked: [...(data.locked || [])],
    selectedVertices: Array.isArray(data.selectedVertices) ? [...data.selectedVertices] : undefined,
  };
}
export function createWeightData(positions, bonePositions = {}, opts = {}) {
  return cloneWeightData({
    positions,
    indices: opts.indices,
    normals: opts.normals,
    bonePositions,
    boneSegments: opts.boneSegments,
    weights: opts.weights || {},
    locked: opts.locked || [],
    selectedVertices: opts.selectedVertices,
  });
}
function boneList(data) { return Object.keys(data.bonePositions || {}); }
function vertexWeight(data, vi, bone) {
  return (data.weights?.[String(vi)]?.[bone]) ?? 0;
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
function normalizeVertexWeights(weights, vi, locked = []) {
  const w = weights[String(vi)];
  if (!w) return;
  let lockedSum = 0;
  let freeSum = 0;
  for (const [b, v] of Object.entries(w)) {
    if (locked.includes(b)) lockedSum += v;
    else freeSum += v;
  }
  const target = 1 - lockedSum;
  if (freeSum <= 1e-9 || target <= 0) return;
  for (const b of Object.keys(w)) {
    if (!locked.includes(b)) w[b] = +(w[b] * (target / freeSum)).toFixed(6);
  }
}

// ---------------------------------------------------------------- brush ---
export const BRUSH_MODES = [
  'draw', 'add', 'subtract', 'smooth', 'blur', 'average', 'gradient',
  'replace', 'multiply', 'normalize', 'erase', 'clean', 'fill', 'mask',
  'local', 'global', 'vertex', 'surface', 'bone-influence', 'multi-paint',
];
export const FALLOFFS = ['smooth', 'linear', 'constant', 'gaussian'];

export function defaultBrushSettings(over = {}) {
  return {
    radius: 0.1, strength: 0.5, opacity: 1, falloff: 'smooth',
    pressure: 1, hardness: 1, spacing: 0.1, flow: 1, accumulation: false,
    stabilization: 0, smoothing: 0, direction: [0, 1, 0], angle: 0,
    sizeDynamics: 0, invert: false, symmetry: 'none',
    frontFaceOnly: false, throughMesh: true, restrictSelected: false,
    selectedVertices: null, autoNormalize: true, ...over,
  };
}

// falloffValue(kind, t, hardness): t = 0 tâm brush -> 1 mép brush. Trả 0..1.
export function falloffValue(kind, t, hardness = 1) {
  const x = clamp(t, 0, 1);
  let f;
  if (kind === 'linear') f = 1 - x;
  else if (kind === 'constant') f = x < 1 ? 1 : 0;
  else if (kind === 'gaussian') f = Math.exp(-4 * x * x);
  else { const s = 1 - x; f = s * s * (3 - 2 * s); } // smoothstep
  const h = clamp(hardness, 0.05, 2);
  return clamp(Math.pow(f, h), 0, 1);
}

export function buildAdjacency(positions, indices, kNearest = 6) {
  const n = positions.length;
  const adj = Array.from({ length: n }, () => new Set());
  if (Array.isArray(indices) && indices.length >= 3) {
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
      if ([a, b, c].every((v) => Number.isInteger(v) && v >= 0 && v < n)) {
        adj[a].add(b); adj[a].add(c); adj[b].add(a); adj[b].add(c); adj[c].add(a); adj[c].add(b);
      }
    }
  }
  // Vertex nào chưa có kề (không có indices) thì nối k-nearest theo vị trí.
  if (n <= 2000) {
    for (let i = 0; i < n; i++) {
      if (adj[i].size >= kNearest) continue;
      const d = [];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        d.push([dist(positions[i], positions[j]), j]);
      }
      d.sort((a, b) => a[0] - b[0]);
      for (const [, j] of d.slice(0, kNearest)) { adj[i].add(j); adj[j].add(i); }
    }
  }
  return adj.map((s) => [...s]);
}

function mirrorBoneName(name) {
  if (/_L$/.test(name)) return name.replace(/_L$/, '_R');
  if (/_R$/.test(name)) return name.replace(/_R$/, '_L');
  if (/\.L$/.test(name)) return name.replace(/\.L$/, '.R');
  if (/\.R$/.test(name)) return name.replace(/\.R$/, '.L');
  if (/^left/i.test(name)) return name.replace(/^left/i, 'right');
  if (/^right/i.test(name)) return name.replace(/^right/i, 'left');
  return name;
}
export { mirrorBoneName };

function affectedVertices(data, center, radius, opts) {
  const out = [];
  if (!isVec3(center)) return out;
  const selected = (opts.restrictSelected || opts.mode === 'mask')
    ? new Set(opts.selectedVertices ?? data.selectedVertices ?? [])
    : null;
  const viewDir = isVec3(opts.viewDirection) ? opts.viewDirection : null;
  data.positions.forEach((p, i) => {
    if (selected && !selected.has(i)) return;
    const d = dist(p, center);
    if (d > radius) return;
    if (opts.frontFaceOnly && viewDir && Array.isArray(data.normals?.[i])) {
      // Chỉ mặt trước: normal hướng về phía view (dot(normal, viewDir) < 0
      // khi viewDir là hướng từ camera tới mesh). Không có normals -> bỏ qua.
      if (dot(data.normals[i], viewDir) > 0) return;
    }
    out.push({ index: i, distance: d, falloff: falloffValue(opts.falloff || 'smooth', d / radius, opts.hardness ?? 1) });
  });
  return out;
}

function applySymmetry(weights, data, symmetry, paintedBone) {
  if (!symmetry || symmetry === 'none' || !paintedBone) return;
  const axis = { x: 0, y: 1, z: 2 }[symmetry] ?? 0;
  const mirrorBone = mirrorBoneName(paintedBone);
  if (mirrorBone === paintedBone) return;
  // Ghép vertex đối xứng theo vị trí (đảo dấu trên trục symmetry, sai số 1e-4).
  const pos = data.positions;
  for (let i = 0; i < pos.length; i++) {
    const target = pos[i].map((v, ax) => (ax === axis ? -v : v));
    let best = -1; let bestD = 1e-4;
    for (let j = 0; j < pos.length; j++) {
      const d = dist(pos[j], target);
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best < 0) continue;
    const srcW = weights[String(i)]?.[paintedBone];
    if (srcW == null) continue;
    setVertexWeight(weights, best, mirrorBone, srcW);
  }
}

function paintOne(data, weights, opts) {
  const bone = opts.bone;
  const mode = opts.mode || 'draw';
  const eff = clamp((opts.strength ?? 0.5) * (opts.opacity ?? 1) * (opts.pressure ?? 1) * (opts.flow ?? 1), 0, 1);
  const center = opts.center;
  const radius = opts.radius ?? 0.1;
  let targets;
  if (mode === 'global') {
    targets = data.positions.map((p, i) => ({ index: i, distance: 0, falloff: 1 }));
  } else if (mode === 'vertex') {
    let best = -1; let bestD = Infinity;
    data.positions.forEach((p, i) => { const d = dist(p, center); if (d < bestD) { bestD = d; best = i; } });
    targets = best >= 0 ? [{ index: best, distance: bestD, falloff: 1 }] : [];
  } else {
    targets = affectedVertices(data, center, radius, opts);
  }
  const locked = data.locked || [];
  if (locked.includes(bone)) return targets;
  const adj = (mode === 'smooth' || mode === 'blur' || mode === 'average')
    ? buildAdjacency(data.positions, data.indices) : null;
  const dir = isVec3(opts.direction) ? opts.direction : [0, 1, 0];
  const dirLen = len(dir) || 1;
  const unitDir0 = [dir[0] / dirLen, dir[1] / dirLen, dir[2] / dirLen];
  // Brush angle: xoay hướng gradient quanh trục Z (chỉ ảnh hưởng mode gradient).
  const ang = (opts.angle ?? 0) * Math.PI / 180;
  const cosA = Math.cos(ang); const sinA = Math.sin(ang);
  const unitDir = [
    unitDir0[0] * cosA - unitDir0[1] * sinA,
    unitDir0[0] * sinA + unitDir0[1] * cosA,
    unitDir0[2],
  ];

  for (const { index: vi, distance: d, falloff: f } of targets) {
    const w = vertexWeight({ weights }, vi, bone);
    const s = f * eff;
    switch (mode) {
      case 'draw': {
        const target = opts.target ?? 1;
        setVertexWeight(weights, vi, bone, w + (target - w) * s);
        break;
      }
      case 'add': setVertexWeight(weights, vi, bone, w + s); break;
      case 'subtract': setVertexWeight(weights, vi, bone, w - s); break;
      case 'erase': setVertexWeight(weights, vi, bone, w * (1 - s)); break;
      case 'replace': {
        const value = opts.value ?? 0.5;
        setVertexWeight(weights, vi, bone, value * s + w * (1 - s));
        break;
      }
      case 'multiply': {
        const factor = opts.factor ?? 0.5;
        setVertexWeight(weights, vi, bone, w * (1 - s) + w * factor * s);
        break;
      }
      case 'gradient': {
        const along = dot(sub(data.positions[vi], center), unitDir) / Math.max(radius, 1e-9);
        const target = clamp(0.5 + along * 0.5, 0, 1);
        setVertexWeight(weights, vi, bone, w + (target - w) * s);
        break;
      }
      case 'fill': setVertexWeight(weights, vi, bone, opts.value ?? 1); break;
      case 'clean': {
        if (w > 0 && w < (opts.threshold ?? 0.01)) setVertexWeight(weights, vi, bone, 0);
        break;
      }
      case 'smooth':
      case 'blur':
      case 'average': {
        const ring = mode === 'blur'
          ? [...new Set([...adj[vi], ...adj[vi].flatMap((j) => adj[j])])]
          : adj[vi];
        const bones = new Set([bone, ...ring.flatMap((j) => Object.keys(weights[String(j)] || {}))]);
        for (const b of bones) {
          if (locked.includes(b)) continue;
          let sum = vertexWeight({ weights }, vi, b); let count = 1;
          for (const j of ring) { sum += vertexWeight({ weights }, j, b); count += 1; }
          const avg = sum / count;
          const cur = vertexWeight({ weights }, vi, b);
          setVertexWeight(weights, vi, b, cur + (avg - cur) * s);
        }
        break;
      }
      case 'mask':
      case 'local':
      case 'surface':
      case 'bone-influence': {
        let factor = 1;
        if (mode === 'bone-influence') {
          const seg = data.boneSegments?.[bone];
          const bp = data.bonePositions?.[bone];
          const dd = seg ? distToSegment(data.positions[vi], seg.head, seg.tail)
            : bp ? dist(data.positions[vi], bp) : d;
          const env = opts.envelopeRadius ?? radius;
          factor = clamp(1 - dd / Math.max(env, 1e-9), 0, 1);
        }
        const target = opts.target ?? 1;
        setVertexWeight(weights, vi, bone, w + (target - w) * s * factor);
        break;
      }
      case 'normalize': break; // normalize ở cuối, dưới đây
      default: setVertexWeight(weights, vi, bone, w + (1 - w) * s);
    }
    if (opts.autoNormalize !== false) normalizeVertexWeights(weights, vi, locked);
  }
  return targets;
}

// paintWeights(data, opts) — brush chính.
// opts: {bone | bones:[{bone, strength}], center:[x,y,z], radius, strength,
//   opacity, pressure, flow, falloff, hardness, mode, target, value, factor,
//   threshold, direction, envelopeRadius, symmetry, frontFaceOnly,
//   viewDirection, restrictSelected, selectedVertices, autoNormalize, invert}
// invert: đảo ngược hiệu ứng (draw thành erase, add thành subtract).
export function paintWeights(data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('paintWeights: data.positions bắt buộc.');
  const out = cloneWeightData(data);
  const settings = defaultBrushSettings(opts);
  // Size dynamics: pressure < 1 thu nhỏ radius (pressure = 1 giữ nguyên).
  if (settings.sizeDynamics) {
    settings.radius = Math.max(0.005, settings.radius * (1 + settings.sizeDynamics * (settings.pressure - 1)));
  }
  if (settings.invert) {
    if (settings.mode === 'draw') settings.mode = 'erase';
    else if (settings.mode === 'add') settings.mode = 'subtract';
    else if (settings.mode === 'subtract') settings.mode = 'add';
  }
  if (settings.mode === 'multi-paint' && Array.isArray(opts.bones)) {
    for (const b of opts.bones) {
      paintOne(out, out.weights, { ...settings, bone: b.bone, strength: b.strength ?? settings.strength, mode: 'draw' });
    }
  } else {
    if (!settings.bone) throw new Error('paintWeights: opts.bone bắt buộc (trừ multi-paint với opts.bones).');
    paintOne(out, out.weights, { ...settings, mode: settings.mode });
  }
  if (settings.symmetry && settings.symmetry !== 'none' && settings.bone) {
    applySymmetry(out.weights, out, settings.symmetry, settings.bone);
    if (settings.autoNormalize !== false) {
      for (const vi of Object.keys(out.weights)) normalizeVertexWeights(out.weights, +vi, out.locked || []);
    }
  }
  return out;
}

// Từng brush riêng (bí danh rõ tên cho map 521–540).
export const paintDraw = (d, o) => paintWeights(d, { ...o, mode: 'draw' });
export const paintAdd = (d, o) => paintWeights(d, { ...o, mode: 'add' });
export const paintSubtract = (d, o) => paintWeights(d, { ...o, mode: 'subtract' });
export const paintSmooth = (d, o) => paintWeights(d, { ...o, mode: 'smooth' });
export const paintBlur = (d, o) => paintWeights(d, { ...o, mode: 'blur' });
export const paintAverage = (d, o) => paintWeights(d, { ...o, mode: 'average' });
export const paintGradient = (d, o) => paintWeights(d, { ...o, mode: 'gradient' });
export const paintReplace = (d, o) => paintWeights(d, { ...o, mode: 'replace' });
export const paintMultiply = (d, o) => paintWeights(d, { ...o, mode: 'multiply' });
export const paintNormalizeBrush = (d, o) => paintWeights(d, { ...o, mode: 'normalize' });
export const paintErase = (d, o) => paintWeights(d, { ...o, mode: 'erase' });
export const paintClean = (d, o) => paintWeights(d, { ...o, mode: 'clean' });
export const paintFill = (d, o) => paintWeights(d, { ...o, mode: 'fill' });
export const paintMask = (d, o) => paintWeights(d, { ...o, mode: 'mask' });
export const paintLocal = (d, o) => paintWeights(d, { ...o, mode: 'local' });
export const paintGlobal = (d, o) => paintWeights(d, { ...o, mode: 'global' });
export const paintVertex = (d, o) => paintWeights(d, { ...o, mode: 'vertex' });
export const paintSurface = (d, o) => paintWeights(d, { ...o, mode: 'surface' });
export const paintBoneInfluence = (d, o) => paintWeights(d, { ...o, mode: 'bone-influence' });
export const paintMulti = (d, o) => paintWeights(d, { ...o, mode: 'multi-paint' });

// ------------------------------------------------------------- normalize ---
// normalizeWeights(data, opts): mode 'all'|'activeGroup'|'selected'|'selectedBones'
//   |'unlocked'|'byInfluence'|'byDistance'|'byBoneCount'.
// maxWeightLimit: cắt weight vượt ngưỡng rồi normalize lại.
// minWeightThreshold: weight < ngưỡng -> 0 rồi normalize lại.
// locked (data.locked): weight khóa được giữ nguyên, phần còn lại normalize
//   về (1 - tổng khóa).
export function normalizeWeights(data, opts = {}) {
  const out = cloneWeightData(data);
  const mode = opts.mode || 'all';
  const locked = out.locked || [];
  const maxLimit = opts.maxWeightLimit ?? 1;
  const minTh = opts.minWeightThreshold ?? 0;
  const selected = new Set(opts.selectedVertices ?? data.selectedVertices ?? []);
  const selBones = new Set(opts.selectedBones ?? (opts.bone ? [opts.bone] : []));
  const verts = Object.keys(out.weights).map(Number);
  const allVerts = data.positions.map((_, i) => i);
  const targets = mode === 'selected' ? [...selected] : allVerts;
  for (const vi of targets) {
    const w = out.weights[String(vi)];
    if (!w) continue;
    if (mode === 'activeGroup' && opts.bone && !(opts.bone in w)) continue;
    if (mode === 'selectedBones' && ![...selBones].some((b) => b in w)) continue;
    for (const b of Object.keys(w)) {
      if (locked.includes(b)) continue;
      if (w[b] > maxLimit) w[b] = maxLimit;
      if (w[b] < minTh) delete w[b];
    }
    if (mode === 'byBoneCount') {
      // Chia đều theo số xương ảnh hưởng (mỗi xương 1/n).
      const free = Object.keys(w).filter((b) => !locked.includes(b));
      const lockedSum = free.length ? 0 : 0;
      void lockedSum;
      const lockedTotal = Object.keys(w).filter((b) => locked.includes(b)).reduce((s, b) => s + w[b], 0);
      const each = free.length ? (1 - lockedTotal) / free.length : 0;
      for (const b of free) w[b] = +each.toFixed(6);
    } else if (mode === 'byDistance' && opts.bone) {
      // Weight tỉ lệ nghịch khoảng cách tới xương chọn (vertex gần xương hơn
      // giữ tỉ trọng lớn hơn); các xương khác scale theo cùng tỉ lệ.
      const bp = data.bonePositions?.[opts.bone];
      if (bp) {
        const d = dist(data.positions[vi], bp);
        const k = 1 / (1 + d);
        for (const b of Object.keys(w)) if (!locked.includes(b)) w[b] *= (0.5 + 0.5 * k);
      }
      normalizeVertexWeights(out.weights, vi, locked);
    } else if (mode === 'byInfluence') {
      // Scale sao cho xương có influence lớn nhất chạm 1.0 tương đối rồi
      // normalize lại — giữ thứ hạng influence, không đổi tỉ lệ tương đối.
      normalizeVertexWeights(out.weights, vi, locked);
    } else {
      normalizeVertexWeights(out.weights, vi, locked);
    }
  }
  void verts;
  return out;
}
export const normalizeAll = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'all' });
export const normalizeActiveGroup = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'activeGroup' });
export const autoNormalize = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'all' });
export const normalizeSelectedVertices = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'selected' });
export const normalizeSelectedBones = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'selectedBones' });
export const normalizeUnlockedGroups = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'unlocked' });
export const normalizeByInfluence = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'byInfluence' });
export const normalizeByDistance = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'byDistance' });
export const normalizeByBoneCount = (d, o = {}) => normalizeWeights(d, { ...o, mode: 'byBoneCount' });

// preserveLockedWeights(data): trả dữ liệu đã normalize nhưng giữ nguyên
// weight của mọi nhóm khóa (tiện gọi riêng khi cần khẳng định hành vi).
export function preserveLockedWeights(data) {
  return normalizeWeights(data, { mode: 'all' });
}
export function detectZeroWeights(data) {
  const out = [];
  data.positions.forEach((_, i) => {
    if (weightSum(data.weights || {}, i) <= 1e-9) out.push(i);
  });
  return out;
}
export function detectUnnormalizedVertices(data, tolerance = 0.001) {
  const out = [];
  data.positions.forEach((_, i) => {
    const s = weightSum(data.weights || {}, i);
    if (s > 1e-9 && Math.abs(s - 1) > tolerance) out.push({ vertexIndex: i, sum: +s.toFixed(6) });
  });
  return out;
}
export function validateWeightDistribution(data, opts = {}) {
  const tol = opts.tolerance ?? 0.001;
  const zero = detectZeroWeights(data);
  const unnorm = detectUnnormalizedVertices(data, tol);
  const over = detectOverweightedVertices(data, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
  return {
    ok: zero.length === 0 && unnorm.length === 0 && over.length === 0,
    vertexCount: data.positions.length,
    zeroWeightVertices: zero,
    unnormalizedVertices: unnorm,
    overweightedVertices: over,
  };
}
export function detectOverweightedVertices(data, maxInfluences = MAX_INFLUENCES_DEFAULT) {
  const out = [];
  for (const [vi, w] of Object.entries(data.weights || {})) {
    if (Object.keys(w).length > maxInfluences) {
      out.push({ vertexIndex: +vi, influences: Object.keys(w).length });
    }
  }
  return out;
}

// ------------------------------------------------------------ operations ---
function opOnVertices(data, bone, vertexIndices, fn, { autoNormalize = true } = {}) {
  const out = cloneWeightData(data);
  const locked = out.locked || [];
  if (locked.includes(bone)) return out;
  const targets = vertexIndices ?? data.positions.map((_, i) => i);
  for (const vi of targets) {
    const cur = vertexWeight(out, vi, bone);
    setVertexWeight(out.weights, vi, bone, fn(cur, vi));
    if (autoNormalize) normalizeVertexWeights(out.weights, vi, locked);
  }
  return out;
}
export const setWeight = (d, bone, value, verts, o) => opOnVertices(d, bone, verts, () => value, o);
export const addWeight = (d, bone, amount, verts, o) => opOnVertices(d, bone, verts, (w) => w + amount, o);
export const removeWeight = (d, bone, amount, verts, o) => opOnVertices(d, bone, verts, (w) => w - amount, o);
export const multiplyWeight = (d, bone, factor, verts, o) => opOnVertices(d, bone, verts, (w) => w * factor, o);
export const scaleWeight = (d, bone, factor, verts, o) => multiplyWeight(d, bone, factor, verts, o);
export const replaceWeight = (d, bone, value, verts, o) => setWeight(d, bone, value, verts, o);
export const fillWeight = (d, bone, value = 1, verts, o) => opOnVertices(d, bone, verts, () => value, { autoNormalize: false, ...(o || {}) });
export const clearWeight = (d, bone, verts, o) => opOnVertices(d, bone, verts, () => 0, { autoNormalize: false, ...(o || {}) });
export const deleteWeight = (d, bone, verts, o) => clearWeight(d, bone, verts, o);

export function smoothWeight(data, bone, opts = {}) {
  const out = cloneWeightData(data);
  const adj = buildAdjacency(data.positions, data.indices);
  const passes = opts.passes ?? 1;
  const strength = opts.strength ?? 1;
  const locked = out.locked || [];
  if (locked.includes(bone)) return out;
  for (let p = 0; p < passes; p++) {
    const snapshot = cloneWeights(out.weights);
    for (let vi = 0; vi < data.positions.length; vi++) {
      const ring = adj[vi];
      if (!ring.length) continue;
      let sum = vertexWeight({ weights: snapshot }, vi, bone); let count = 1;
      for (const j of ring) { sum += vertexWeight({ weights: snapshot }, j, bone); count += 1; }
      const avg = sum / count;
      const cur = vertexWeight(out, vi, bone);
      setVertexWeight(out.weights, vi, bone, cur + (avg - cur) * strength);
      if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, vi, locked);
    }
  }
  return out;
}
export const averageWeight = (d, bone, o) => smoothWeight(d, bone, o);
export const blurWeight = (d, bone, o = {}) => smoothWeight(d, bone, { ...o, passes: (o.passes ?? 1) + 1 });

export function copyWeight(data, bone, vertexIndices) {
  const out = {};
  const targets = vertexIndices ?? data.positions.map((_, i) => i);
  for (const vi of targets) out[vi] = vertexWeight(data, vi, bone);
  return { bone, weights: out };
}
export function pasteWeight(data, copied, vertexIndices, opts = {}) {
  const out = cloneWeightData(data);
  const locked = out.locked || [];
  if (locked.includes(copied.bone)) return out;
  const targets = vertexIndices ?? Object.keys(copied.weights).map(Number);
  for (const vi of targets) {
    const v = copied.weights[String(vi)] ?? copied.weights[vi];
    if (v == null) continue;
    setVertexWeight(out.weights, vi, copied.bone, v);
    if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, vi, locked);
  }
  return out;
}
// transferWeights: chép weight từ mesh nguồn sang mesh đích theo vertex gần
// nhất (vị trí). source/target là weight-data thuần.
export function transferWeights(source, target, opts = {}) {
  const out = cloneWeightData(target);
  const maxDist = opts.maxDistance ?? Infinity;
  for (let vi = 0; vi < target.positions.length; vi++) {
    let best = -1; let bestD = Infinity;
    for (let j = 0; j < source.positions.length; j++) {
      const d = dist(target.positions[vi], source.positions[j]);
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best < 0 || bestD > maxDist) continue;
    const sw = source.weights?.[String(best)] || {};
    out.weights[String(vi)] = { ...sw };
    normalizeVertexWeights(out.weights, vi, out.locked || []);
  }
  return out;
}
export function interpolateWeights(data, bone, fromVertex, toVertex, opts = {}) {
  const out = cloneWeightData(data);
  const steps = opts.steps ?? 10;
  const w0 = vertexWeight(data, fromVertex, bone);
  const w1 = vertexWeight(data, toVertex, bone);
  const p0 = data.positions[fromVertex];
  const p1 = data.positions[toVertex];
  for (let vi = 0; vi < data.positions.length; vi++) {
    // Nội suy theo hình chiếu lên đoạn from->to (vertex nằm gần đoạn).
    const seg = sub(p1, p0);
    const l2 = dot(seg, seg);
    if (l2 < 1e-12) continue;
    const t = clamp(dot(sub(data.positions[vi], p0), seg) / l2, 0, 1);
    const d = distToSegment(data.positions[vi], p0, p1);
    if (d > (opts.maxDistance ?? 0.05)) continue;
    setVertexWeight(out.weights, vi, bone, w0 + (w1 - w0) * t);
    normalizeVertexWeights(out.weights, vi, out.locked || []);
  }
  void steps;
  return out;
}
export function cleanSmallWeights(data, threshold = 0.01, opts = {}) {
  const out = cloneWeightData(data);
  let removed = 0;
  for (const [vi, w] of Object.entries(out.weights)) {
    for (const [b, v] of Object.entries(w)) {
      if (v > 0 && v < threshold && !(out.locked || []).includes(b)) {
        delete w[b]; removed += 1;
      }
    }
    if (Object.keys(w).length === 0) delete out.weights[vi];
    else if (opts.autoNormalize !== false) normalizeVertexWeights(out.weights, +vi, out.locked || []);
  }
  out._cleanedCount = removed;
  return out;
}
// limitTotalInfluences: giữ tối đa N influence/vertex (lớn nhất), normalize lại.
export function limitTotalInfluences(data, maxInfluences = MAX_INFLUENCES_DEFAULT) {
  const out = cloneWeightData(data);
  for (const [vi, w] of Object.entries(out.weights)) {
    const entries = Object.entries(w).sort((a, b) => b[1] - a[1]);
    if (entries.length <= maxInfluences) continue;
    const kept = entries.slice(0, maxInfluences);
    out.weights[vi] = Object.fromEntries(kept);
    normalizeVertexWeights(out.weights, +vi, out.locked || []);
  }
  return out;
}
export function quantizeWeight(data, steps = 100) {
  const out = cloneWeightData(data);
  for (const [vi, w] of Object.entries(out.weights)) {
    for (const b of Object.keys(w)) w[b] = Math.round(w[b] * steps) / steps;
    normalizeVertexWeights(out.weights, +vi, out.locked || []);
  }
  return out;
}
export function lockWeightGroup(data, bone) {
  const out = cloneWeightData(data);
  if (!out.locked.includes(bone)) out.locked.push(bone);
  return out;
}
export function unlockWeightGroup(data, bone) {
  const out = cloneWeightData(data);
  out.locked = out.locked.filter((b) => b !== bone);
  return out;
}

// ------------------------------------------------------------- mirroring ---
// mirrorWeights(data, opts): direction 'leftToRight'|'rightToLeft'|'all';
//   axis 'x'|'y'|'z'; by 'boneName'|'vertexPosition'|'topology'|'distance'.
// by boneName: cùng vertex, đổi tên xương _L<->_R.
// by vertexPosition/topology/distance: chép sang vertex đối xứng qua trục.
export function mirrorWeights(data, opts = {}) {
  const out = cloneWeightData(data);
  const axis = { x: 0, y: 1, z: 2 }[opts.axis || 'x'] ?? 0;
  const by = opts.by || 'vertexPosition';
  const direction = opts.direction || 'all';
  const selBones = opts.selectedBones ? new Set(opts.selectedBones) : null;
  const selGroup = opts.selectedGroup ?? null;
  const shouldCopy = (bone, vi) => {
    if (selBones && !selBones.has(bone)) return false;
    if (selGroup && bone !== selGroup) return false;
    if (direction === 'leftToRight' && !/_L$/.test(bone) && !/\.L$/.test(bone)) return false;
    if (direction === 'rightToLeft' && !/_R$/.test(bone) && !/\.R$/.test(bone)) return false;
    void vi;
    return true;
  };
  if (by === 'boneName') {
    for (const [vi, w] of Object.entries(out.weights)) {
      const next = { ...w };
      for (const [b, v] of Object.entries(w)) {
        if (!shouldCopy(b, +vi)) continue;
        const mb = mirrorBoneName(b);
        if (mb !== b) next[mb] = v;
      }
      out.weights[vi] = next;
      normalizeVertexWeights(out.weights, +vi, out.locked || []);
    }
    return out;
  }
  // Ghép vertex đối xứng.
  const adj = by === 'topology' ? buildAdjacency(data.positions, data.indices) : null;
  const mirrorOf = (i) => {
    const target = data.positions[i].map((v, ax) => (ax === axis ? -v : v));
    let best = -1; let bestD = 1e-4;
    for (let j = 0; j < data.positions.length; j++) {
      if (j === i) continue;
      const d = dist(data.positions[j], target);
      if (by === 'topology' && adj && adj[j].length !== adj[i].length) continue;
      if (d < bestD) { bestD = d; best = j; }
    }
    return best;
  };
  const snapshot = cloneWeights(out.weights);
  for (let i = 0; i < data.positions.length; i++) {
    const j = mirrorOf(i);
    if (j < 0) continue;
    const sw = snapshot[String(i)] || {};
    for (const [b, v] of Object.entries(sw)) {
      if (!shouldCopy(b, i)) continue;
      const mb = mirrorBoneName(b);
      if (mb === b) continue;
      setVertexWeight(out.weights, j, mb, v);
    }
    normalizeVertexWeights(out.weights, j, out.locked || []);
  }
  return out;
}
export const mirrorLeftToRight = (d, o = {}) => mirrorWeights(d, { ...o, direction: 'leftToRight' });
export const mirrorRightToLeft = (d, o = {}) => mirrorWeights(d, { ...o, direction: 'rightToLeft' });
export const mirrorAllWeights = (d, o = {}) => mirrorWeights(d, { ...o, direction: 'all' });
export const mirrorSelectedGroup = (d, group, o = {}) => mirrorWeights(d, { ...o, direction: 'all', selectedGroup: group });
export const mirrorSelectedBones = (d, bones, o = {}) => mirrorWeights(d, { ...o, direction: 'all', selectedBones: bones });
export const mirrorVertexGroups = (d, o = {}) => mirrorWeights(d, { ...o, direction: 'all', by: 'boneName' });

// autoBoneNameMapping(boneNames): {src: mirrored} cho mọi xương có đối xứng.
export function autoBoneNameMapping(boneNames) {
  const out = {};
  for (const b of boneNames || []) {
    const m = mirrorBoneName(b);
    if (m !== b) out[b] = m;
  }
  return out;
}
// mirrorWeightValidation: so weight vertex với bản mirror của nó.
export function mirrorWeightValidation(data, opts = {}) {
  const mirrored = mirrorWeights(data, { direction: 'all', axis: opts.axis || 'x', by: opts.by || 'vertexPosition' });
  let maxDiff = 0; let mismatches = 0; let checked = 0;
  for (const [vi, w] of Object.entries(data.weights || {})) {
    for (const [b, v] of Object.entries(w)) {
      const mb = mirrorBoneName(b);
      if (mb === b) continue;
      checked += 1;
      const mv = mirrored.weights?.[vi]?.[mb] ?? 0;
      const diff = Math.abs(v - mv);
      maxDiff = Math.max(maxDiff, diff);
      if (diff > (opts.tolerance ?? 0.01)) mismatches += 1;
    }
  }
  return { ok: mismatches === 0, maxDiff: +maxDiff.toFixed(6), mismatches, checked };
}

// ----------------------------------------------------------- auto weight ---
function boneDistance(data, p, bone) {
  const seg = data.boneSegments?.[bone];
  if (seg) return distToSegment(p, seg.head, seg.tail);
  const bp = data.bonePositions?.[bone];
  return bp ? dist(p, bp) : Infinity;
}
function finishAutoWeights(out, maxInfluences) {
  for (const [vi, w] of Object.entries(out.weights)) {
    const entries = Object.entries(w).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
    out.weights[vi] = Object.fromEntries(entries.slice(0, maxInfluences));
    normalizeVertexWeights(out.weights, +vi, out.locked || []);
  }
  return out;
}
function autoWeightCore(data, scoreFn, opts = {}) {
  const out = cloneWeightData(data);
  const bones = boneList(data);
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  data.positions.forEach((p, vi) => {
    const w = {};
    for (const b of bones) {
      const s = scoreFn(p, b, vi);
      if (s > 0) w[b] = s;
    }
    out.weights[String(vi)] = w;
  });
  return finishAutoWeights(out, maxInf);
}
// automaticWeightGeneration: distance-based + envelope falloff.
export function automaticWeightGeneration(data, opts = {}) {
  const env = opts.envelopeRadius ?? 0.3;
  return autoWeightCore(data, (p, b) => {
    const d = boneDistance(data, p, b);
    return d >= env ? 0 : falloffValue(opts.falloff || 'smooth', d / env, 1);
  }, opts);
}
export const distanceBasedWeights = (d, o = {}) => automaticWeightGeneration(d, o);
export function boneEnvelopeWeights(data, envelopes = {}, opts = {}) {
  const def = opts.envelopeRadius ?? 0.3;
  return autoWeightCore(data, (p, b) => {
    const env = envelopes[b]?.radius ?? envelopes[b] ?? def;
    const d = boneDistance(data, p, b);
    if (d >= env) return 0;
    const fall = envelopes[b]?.falloff ?? opts.falloff ?? 'smooth';
    return falloffValue(fall, d / env, 1) * (envelopes[b]?.weight ?? 1);
  }, opts);
}
export function heatMapWeights(data, opts = {}) {
  const sigma = (opts.envelopeRadius ?? 0.3) / 2;
  const out = autoWeightCore(data, (p, b) => {
    const d = boneDistance(data, p, b);
    return Math.exp(-(d * d) / (2 * sigma * sigma));
  }, opts);
  // 1 pass làm mượt theo lưới kề để heatmap không bị răng cưa.
  for (const b of boneList(data)) smoothWeightInPlace(out, b, 1);
  return out;
}
function smoothWeightInPlace(data, bone, passes) {
  const adj = buildAdjacency(data.positions, data.indices);
  for (let p = 0; p < passes; p++) {
    const snap = cloneWeights(data.weights);
    for (let vi = 0; vi < data.positions.length; vi++) {
      const ring = adj[vi];
      if (!ring.length) continue;
      let sum = vertexWeight({ weights: snap }, vi, bone); let count = 1;
      for (const j of ring) { sum += vertexWeight({ weights: snap }, j, bone); count += 1; }
      setVertexWeight(data.weights, vi, bone, sum / count);
      normalizeVertexWeights(data.weights, vi, data.locked || []);
    }
  }
}
export function geodesicWeights(data, opts = {}) {
  const out = cloneWeightData(data);
  const adj = buildAdjacency(data.positions, data.indices);
  const bones = boneList(data);
  const maxGeo = (opts.envelopeRadius ?? 0.3) * 3;
  // BFS (Dijkstra với trọng số = độ dài cạnh) từ seed vertex gần mỗi xương.
  const dists = {};
  for (const b of bones) {
    const bp = data.bonePositions[b];
    let seed = -1; let bestD = Infinity;
    data.positions.forEach((p, i) => { const d = dist(p, bp); if (d < bestD) { bestD = d; seed = i; } });
    const gd = new Array(data.positions.length).fill(Infinity);
    gd[seed] = 0;
    const queue = [seed];
    while (queue.length) {
      // Dijkstra đơn giản: lấy node có gd nhỏ nhất.
      let bi = 0;
      for (let k = 1; k < queue.length; k++) if (gd[queue[k]] < gd[queue[bi]]) bi = k;
      const u = queue.splice(bi, 1)[0];
      for (const v of adj[u]) {
        const nd = gd[u] + dist(data.positions[u], data.positions[v]);
        if (nd < gd[v]) { gd[v] = nd; if (!queue.includes(v)) queue.push(v); }
      }
    }
    dists[b] = gd;
  }
  data.positions.forEach((p, vi) => {
    const w = {};
    for (const b of bones) {
      const g = dists[b][vi];
      if (g < maxGeo) w[b] = falloffValue(opts.falloff || 'smooth', g / maxGeo, 1);
    }
    out.weights[String(vi)] = w;
  });
  return finishAutoWeights(out, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
}
export function surfaceProximityWeights(data, opts = {}) {
  const env = opts.envelopeRadius ?? 0.3;
  return autoWeightCore(data, (p, b) => {
    const d = boneDistance(data, p, b);
    if (d >= env) return 0;
    const t = 1 - d / env;
    return t * t; // falloff bậc 2, sắc hơn distance-based
  }, opts);
}
export function topologyAwareWeights(data, opts = {}) {
  const out = automaticWeightGeneration(data, opts);
  const passes = opts.smoothPasses ?? 2;
  for (const b of boneList(data)) smoothWeightInPlace(out, b, passes);
  return out;
}

// Joint solver chung: làm mượt weight quanh khớp giữa parentBone/childBone.
// Vertex gần khớp được nội suy theo hình chiếu lên trục parent->child.
export function solveJointWeights(data, { parentBone, childBone, jointBone, radius = 0.2, blend = 0.5 } = {}) {
  if (!parentBone || !childBone) throw new Error('solveJointWeights: parentBone + childBone bắt buộc.');
  const out = cloneWeightData(data);
  const jointPos = data.bonePositions?.[jointBone || childBone];
  const parentPos = data.bonePositions?.[parentBone];
  if (!jointPos || !parentPos) return out;
  const axis = sub(jointPos, parentPos);
  const axisLen = len(axis) || 1;
  const unit = [axis[0] / axisLen, axis[1] / axisLen, axis[2] / axisLen];
  for (let vi = 0; vi < data.positions.length; vi++) {
    const p = data.positions[vi];
    if (dist(p, jointPos) > radius) continue;
    // t = 0 phía parent, 1 phía child (qua mặt phẳng khớp).
    const t = clamp(0.5 + (dot(sub(p, jointPos), unit) / Math.max(radius, 1e-9)) * 0.5 * blend + 0.25 * (blend - 0.5), 0, 1);
    const w = out.weights[String(vi)] || {};
    const wp = w[parentBone] ?? 0;
    const wc = w[childBone] ?? 0;
    const total = wp + wc;
    if (total <= 1e-9) continue;
    setVertexWeight(out.weights, vi, parentBone, total * (1 - t));
    setVertexWeight(out.weights, vi, childBone, total * t);
    normalizeVertexWeights(out.weights, vi, out.locked || []);
  }
  return out;
}
function jointSolverFor(pairL, pairR) {
  return (data, opts = {}) => {
    let out = cloneWeightData(data);
    for (const [parent, child] of [pairL, pairR]) {
      if (data.bonePositions?.[parent] && data.bonePositions?.[child]) {
        out = solveJointWeights(out, { parentBone: parent, childBone: child, radius: opts.radius ?? 0.2, blend: opts.blend ?? 0.5 });
      }
    }
    return out;
  };
}
export const solveShoulderWeights = jointSolverFor(['shoulder_L', 'upperArm_L'], ['shoulder_R', 'upperArm_R']);
export const solveElbowWeights = jointSolverFor(['upperArm_L', 'lowerArm_L'], ['upperArm_R', 'lowerArm_R']);
export const solveWristWeights = jointSolverFor(['lowerArm_L', 'hand_L'], ['lowerArm_R', 'hand_R']);
export const solveHipWeights = jointSolverFor(['hips', 'upperLeg_L'], ['hips', 'upperLeg_R']);
export const solveKneeWeights = jointSolverFor(['upperLeg_L', 'lowerLeg_L'], ['upperLeg_R', 'lowerLeg_R']);
export const solveAnkleWeights = jointSolverFor(['lowerLeg_L', 'foot_L'], ['lowerLeg_R', 'foot_R']);
export const solveNeckWeights = jointSolverFor(['chest', 'neck'], ['neck', 'head']);
export function solveFingerWeights(data, opts = {}) {
  let out = cloneWeightData(data);
  const fingers = boneList(data).filter((b) => /finger|thumb|index|middle|ring|pinky/i.test(b));
  for (const f of fingers) {
    const hand = /_L$/.test(f) ? 'hand_L' : /_R$/.test(f) ? 'hand_R' : 'hand_L';
    if (data.bonePositions?.[hand] && data.bonePositions?.[f]) {
      out = solveJointWeights(out, { parentBone: hand, childBone: f, radius: opts.radius ?? 0.08, blend: opts.blend ?? 0.5 });
    }
  }
  return out;
}
export function solveFacialWeights(data, opts = {}) {
  let out = cloneWeightData(data);
  if (data.bonePositions?.head && data.bonePositions?.jaw) {
    out = solveJointWeights(out, { parentBone: 'head', childBone: 'jaw', radius: opts.radius ?? 0.12, blend: opts.blend ?? 0.5 });
  }
  return out;
}
export const JOINT_SOLVERS = {
  shoulder: solveShoulderWeights, elbow: solveElbowWeights, wrist: solveWristWeights,
  hip: solveHipWeights, knee: solveKneeWeights, ankle: solveAnkleWeights,
  neck: solveNeckWeights, finger: solveFingerWeights, facial: solveFacialWeights,
};
export function automaticJointWeights(data, opts = {}) {
  let out = cloneWeightData(data);
  const joints = opts.joints || Object.keys(JOINT_SOLVERS);
  for (const j of joints) {
    const solver = JOINT_SOLVERS[j];
    if (solver) out = solver(out, opts);
  }
  return out;
}
export function recalculateWeightsLocal(data, vertexIndices, opts = {}) {
  const out = cloneWeightData(data);
  const env = opts.envelopeRadius ?? 0.3;
  for (const vi of vertexIndices ?? []) {
    const p = data.positions[vi];
    if (!p) continue;
    const w = {};
    for (const b of boneList(data)) {
      const d = boneDistance(data, p, b);
      if (d < env) w[b] = falloffValue('smooth', d / env, 1);
    }
    out.weights[String(vi)] = w;
    normalizeVertexWeights(out.weights, vi, out.locked || []);
  }
  return limitTotalInfluences(out, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
}
export const recalculateWeightsGlobal = (d, o = {}) => automaticWeightGeneration(d, o);

export const WEIGHT_PRESETS = {
  smoothSkin: { label: 'Smooth Skin', envelopeRadius: 0.35, maxInfluences: 4, falloff: 'smooth', smoothPasses: 2, description: 'Da mềm: envelope rộng, làm mượt 2 pass.' },
  rigid: { label: 'Rigid', envelopeRadius: 0.15, maxInfluences: 1, falloff: 'constant', smoothPasses: 0, description: 'Cứng: 1 influence/vertex, giống rigid-segment.' },
  softCloth: { label: 'Soft Cloth', envelopeRadius: 0.5, maxInfluences: 4, falloff: 'gaussian', smoothPasses: 3, description: 'Vải mềm: envelope rất rộng, gaussian, mượt 3 pass.' },
  mechanical: { label: 'Mechanical', envelopeRadius: 0.2, maxInfluences: 2, falloff: 'linear', smoothPasses: 0, description: 'Cơ khí: 2 influence, linear, không làm mượt.' },
};
export function applyWeightPreset(data, presetName, opts = {}) {
  const preset = WEIGHT_PRESETS[presetName];
  if (!preset) throw new Error(`applyWeightPreset: preset lạ '${presetName}' (${Object.keys(WEIGHT_PRESETS).join(', ')}).`);
  let out = automaticWeightGeneration(data, { ...preset, ...opts });
  for (let i = 0; i < (preset.smoothPasses || 0); i++) {
    for (const b of boneList(data)) smoothWeightInPlace(out, b, 1);
  }
  return limitTotalInfluences(out, preset.maxInfluences);
}

// ------------------------------------------------------------- debugging ---
export function detectUnweightedVertices(data) { return detectZeroWeights(data); }
export function detectMissingBoneWeights(data) {
  const used = new Set();
  for (const w of Object.values(data.weights || {})) for (const b of Object.keys(w)) used.add(b);
  return boneList(data).filter((b) => !used.has(b));
}
export function detectDuplicateWeights(data) {
  // "Trùng" ở đây: cùng vertex có 2 xương đối xứng (_L/_R) cùng giữ weight
  // lớn (> 0.4) — thường là lỗi mirror chưa xong hoặc gán nhầm bên.
  const out = [];
  for (const [vi, w] of Object.entries(data.weights || {})) {
    for (const b of Object.keys(w)) {
      const mb = mirrorBoneName(b);
      if (mb !== b && w[mb] != null && w[b] > 0.4 && w[mb] > 0.4) {
        out.push({ vertexIndex: +vi, bone: b, mirrorBone: mb, weight: w[b], mirrorWeight: w[mb] });
      }
    }
  }
  return out;
}
export function detectUnexpectedInfluences(data, allowedBones = null) {
  const allowed = new Set(allowedBones ?? boneList(data));
  const out = [];
  for (const [vi, w] of Object.entries(data.weights || {})) {
    for (const b of Object.keys(w)) {
      if (!allowed.has(b)) out.push({ vertexIndex: +vi, bone: b, weight: w[b] });
    }
  }
  return out;
}
export function detectWeightDiscontinuity(data, threshold = 0.5) {
  const adj = buildAdjacency(data.positions, data.indices);
  const out = [];
  for (let vi = 0; vi < data.positions.length; vi++) {
    const w = data.weights?.[String(vi)] || {};
    for (const j of adj[vi]) {
      const wj = data.weights?.[String(j)] || {};
      const bones = new Set([...Object.keys(w), ...Object.keys(wj)]);
      let maxDiff = 0; let worst = null;
      for (const b of bones) {
        const d = Math.abs((w[b] ?? 0) - (wj[b] ?? 0));
        if (d > maxDiff) { maxDiff = d; worst = b; }
      }
      if (maxDiff > threshold) out.push({ vertexIndex: vi, neighbor: j, bone: worst, diff: +maxDiff.toFixed(3) });
    }
  }
  return out;
}
export const checkWeightSymmetry = (d, o) => mirrorWeightValidation(d, o);
export const checkWeightNormalization = (d, tol) => detectUnnormalizedVertices(d, tol ?? 0.001);

// influenceHeatmap(data, opts): [{vertexIndex, heat 0..1, dominantBone}].
// heat = weight lớn nhất của vertex (1 = chịu ảnh hưởng tuyệt đối 1 xương).
export function influenceHeatmap(data, opts = {}) {
  const bone = opts.bone || null;
  return data.positions.map((_, vi) => {
    const w = data.weights?.[String(vi)] || {};
    let dominantBone = null; let heat = 0;
    for (const [b, v] of Object.entries(w)) {
      if (bone ? b === bone : v > heat) { if (!bone || b === bone) { heat = v; dominantBone = b; } }
      if (!bone && v > heat) { heat = v; dominantBone = b; }
    }
    if (bone) { heat = w[bone] ?? 0; dominantBone = bone; }
    return { vertexIndex: vi, heat: +heat.toFixed(4), dominantBone };
  });
}
// deformationPreview(data, boneMatrices): LBS đơn giản — pos' = Σ w * M_bone * pos.
// boneMatrices: {boneName: [16 số row-major]}. Thiếu ma trận xương = identity.
export function deformationPreview(data, boneMatrices = {}) {
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const applyMat = (m, p) => [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
  const positions = data.positions.map((p, vi) => {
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
  let maxDisplacement = 0; let sum = 0;
  positions.forEach((q, i) => {
    const d = dist(q, data.positions[i]);
    maxDisplacement = Math.max(maxDisplacement, d); sum += d;
  });
  return {
    positions,
    maxDisplacement: +maxDisplacement.toFixed(6),
    meanDisplacement: +(sum / Math.max(positions.length, 1)).toFixed(6),
  };
}
export function errorHighlight(data, opts = {}) {
  const errors = [];
  for (const vi of detectUnweightedVertices(data)) errors.push({ vertexIndex: vi, kind: 'unweighted' });
  for (const { vertexIndex, sum } of detectUnnormalizedVertices(data, opts.tolerance ?? 0.001)) {
    errors.push({ vertexIndex, kind: 'unnormalized', value: sum });
  }
  for (const { vertexIndex, influences } of detectOverweightedVertices(data, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT)) {
    errors.push({ vertexIndex, kind: 'overweighted', value: influences });
  }
  for (const { vertexIndex, bone } of detectUnexpectedInfluences(data)) {
    errors.push({ vertexIndex, kind: 'unexpected-influence', bone });
  }
  return errors;
}
export function weightCleanupAssistant(data, opts = {}) {
  const zero = detectUnweightedVertices(data);
  const unnorm = detectUnnormalizedVertices(data, opts.tolerance ?? 0.001);
  const over = detectOverweightedVertices(data, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
  const small = [];
  for (const [vi, w] of Object.entries(data.weights || {})) {
    for (const [b, v] of Object.entries(w)) {
      if (v > 0 && v < (opts.smallThreshold ?? 0.01)) small.push({ vertexIndex: +vi, bone: b, weight: v });
    }
  }
  return {
    suggestions: [
      ...(zero.length ? [{ action: 'fill-missing', count: zero.length, detail: 'Vertex 0 weight: gán auto weight hoặc fill xương gần nhất.' }] : []),
      ...(unnorm.length ? [{ action: 'normalize', count: unnorm.length, detail: 'Vertex chưa normalize: chạy normalizeAll.' }] : []),
      ...(over.length ? [{ action: 'limit-influences', count: over.length, detail: `Vertex > ${opts.maxInfluences ?? 4} influences: chạy limitTotalInfluences.` }] : []),
      ...(small.length ? [{ action: 'clean-small', count: small.length, detail: `Weight < ${opts.smallThreshold ?? 0.01}: chạy cleanSmallWeights.` }] : []),
    ],
    zeroWeightCount: zero.length,
    unnormalizedCount: unnorm.length,
    overweightedCount: over.length,
    smallWeightCount: small.length,
  };
}
export function weightRepair(data, opts = {}) {
  let out = cloneWeightData(data);
  out = cleanSmallWeights(out, opts.smallThreshold ?? 0.01);
  out = limitTotalInfluences(out, opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT);
  out = normalizeWeights(out, { mode: 'all' });
  // Vertex 0 weight: gán weight xương gần nhất = 1.
  for (const vi of detectUnweightedVertices(out)) {
    const p = data.positions[vi];
    let best = null; let bestD = Infinity;
    for (const b of boneList(data)) {
      const d = boneDistance(data, p, b);
      if (d < bestD) { bestD = d; best = b; }
    }
    if (best) setVertexWeight(out.weights, vi, best, 1);
  }
  return out;
}
export function weightComparison(a, b) {
  let maxDiff = 0; let sumDiff = 0; let compared = 0; let differing = 0;
  const n = Math.max(a.positions.length, b.positions.length);
  for (let vi = 0; vi < n; vi++) {
    const wa = a.weights?.[String(vi)] || {};
    const wb = b.weights?.[String(vi)] || {};
    const bones = new Set([...Object.keys(wa), ...Object.keys(wb)]);
    for (const bone of bones) {
      const d = Math.abs((wa[bone] ?? 0) - (wb[bone] ?? 0));
      maxDiff = Math.max(maxDiff, d); sumDiff += d; compared += 1;
      if (d > 0.001) differing += 1;
    }
  }
  return {
    maxDiff: +maxDiff.toFixed(6),
    meanDiff: +(compared ? sumDiff / compared : 0).toFixed(6),
    compared,
    differingVertices: differing,
  };
}
export function weightReport(data) {
  const bones = boneList(data);
  const used = {};
  let maxInfluences = 0; let totalInfluences = 0;
  for (const w of Object.values(data.weights || {})) {
    const n = Object.keys(w).length;
    maxInfluences = Math.max(maxInfluences, n);
    totalInfluences += n;
    for (const b of Object.keys(w)) used[b] = (used[b] ?? 0) + 1;
  }
  const vertexCount = data.positions.length;
  return {
    vertexCount,
    weightedVertices: Object.keys(data.weights || {}).length,
    zeroWeightVertices: detectZeroWeights(data).length,
    maxInfluences,
    meanInfluences: +(vertexCount ? totalInfluences / vertexCount : 0).toFixed(3),
    boneCount: bones.length,
    bonesWithWeight: Object.keys(used).length,
    bonesWithoutWeight: bones.filter((b) => !used[b]),
    perBoneVertexCount: used,
    unnormalizedVertices: detectUnnormalizedVertices(data).length,
  };
}

// ------------------------------------------------------------ modes/views ---
export const WEIGHT_MODES = [
  'WeightPaint', 'VertexGroup', 'BoneWeight', 'Auto', 'Manual', 'Interactive',
  'MultiBone', 'SelectedBone', 'Symmetry', 'Advanced',
];
export const WEIGHT_VIEWS = ['WeightPreview', 'Heatmap', 'InfluenceView', 'DistributionView', 'ErrorView'];
export function describeWeightMode(mode) {
  const notes = {
    WeightPaint: 'Paint trực tiếp bằng brush lên mesh.',
    VertexGroup: 'Làm việc theo nhóm vertex (vertex group) của từng xương.',
    BoneWeight: 'Hiển thị/sửa weight của 1 xương đang chọn.',
    Auto: 'Sinh weight tự động (distance/envelope/geodesic) rồi sửa tay.',
    Manual: 'Nhập số weight tay từng vertex (set/add/scale).',
    Interactive: 'Paint + normalize/mirror tức thì sau mỗi stroke.',
    MultiBone: 'Paint nhiều xương cùng lúc (multi-paint).',
    SelectedBone: 'Chỉ xương đang chọn được paint, các xương khác khóa.',
    Symmetry: 'Paint 1 bên, mirror sang bên kia theo tên _L/_R.',
    Advanced: 'Đầy đủ: preset, joint solver, corrective, DQS preview.',
  };
  return { mode, supported: WEIGHT_MODES.includes(mode), description: notes[mode] || 'Mode lạ.' };
}
export function weightPreview(data, opts = {}) {
  const bone = opts.bone || null;
  return data.positions.map((p, vi) => ({
    vertexIndex: vi,
    position: [...p],
    weight: bone ? vertexWeight(data, vi, bone) : weightSum(data.weights || {}, vi),
    dominantBone: influenceHeatmap(data)[vi]?.dominantBone ?? null,
  }));
}
export const weightHeatmapView = (d, o = {}) => influenceHeatmap(d, o);
export function weightInfluenceView(data, bone) {
  if (!bone) throw new Error('weightInfluenceView: bone bắt buộc.');
  return data.positions.map((_, vi) => ({ vertexIndex: vi, bone, weight: vertexWeight(data, vi, bone) }));
}
export function weightDistributionView(data) {
  const buckets = { '0': 0, '0-0.25': 0, '0.25-0.5': 0, '0.5-0.75': 0, '0.75-1': 0, '1': 0 };
  for (let vi = 0; vi < data.positions.length; vi++) {
    const w = data.weights?.[String(vi)] || {};
    const max = Math.max(0, ...Object.values(w));
    if (max === 0) buckets['0'] += 1;
    else if (max === 1) buckets['1'] += 1;
    else if (max < 0.25) buckets['0-0.25'] += 1;
    else if (max < 0.5) buckets['0.25-0.5'] += 1;
    else if (max < 0.75) buckets['0.5-0.75'] += 1;
    else buckets['0.75-1'] += 1;
  }
  return { buckets, vertexCount: data.positions.length };
}
export const weightErrorView = (d, o = {}) => errorHighlight(d, o);
