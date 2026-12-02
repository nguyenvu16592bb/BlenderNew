// 48-weight-brush.js — RIGA 2.2 (nhóm B)
// Brush vẽ weight THEO CHUỘT trong viewport: raycast từ pointer lên
// SkinnedMesh, vẽ weight vào vertex group của xương đang chọn.
// ES module thuần: không DOM, không import three, không import module khác,
// không mutate input ngoài attribute skinIndex/skinWeight của chính mesh
// được vẽ (đó là mục đích của brush).
//
// Mesh duck-type (theo chuẩn three.js r187, chỉ đọc thuộc tính):
//   mesh.geometry.attributes.position  {array, itemSize:3, count}
//   mesh.geometry.attributes.skinIndex {array, itemSize:4, count} (Uint16)
//   mesh.geometry.attributes.skinWeight {array, itemSize:4, count} (Float32)
//   mesh.geometry.attributes.normal    {array, itemSize:3} | undefined
//   mesh.geometry.index               {array} | undefined (cho adjacency)
//   mesh.skeleton.bones               [{name}, ...] | undefined
// Raycaster duck-type (three.js): raycaster.setFromCamera(pointer, camera)
// rồi raycaster.intersectObject(mesh) -> [{point:{x,y,z}|[x,y,z], ...}].
// pointer: {x, y} theo NDC (-1..1) — lớp HTML đổi client coords sang NDC.
//
// Toán vẽ theo convention module 28 (falloff, mode, normalize, mirror):
//   - falloff smooth (smoothstep) / linear / constant / gaussian.
//   - mode: draw (về target, mặc định 1) / add / subtract / erase /
//     smooth / blur / average / normalize / fill / clean.
//   - normalize sau vẽ: tổng weight mỗi vertex = 1 (trừ phần xương khóa),
//     tối đa 4 influence/vertex (giữ 4 lớn nhất).
//   - mirror L/R: vertex đối xứng qua trục (mặc định x) nhận cùng weight
//     vào xương đối xứng (_L <-> _R, .L <-> .R, left <-> right).
// Stroke: dabs cách nhau `spacing` dọc đường chuột; `accumulation:false`
// (mặc định) giới hạn tổng đổi của 1 vertex trong 1 stroke ≤ strength;
// `stabilization` 0..1 làm mượt đường chuột (EMA); `pressure` 0..1 nhân
// strength (và thu nhỏ radius nếu sizeDynamics > 0).
//
// Giới hạn thật:
// - Không có SkinnedMesh thật ở đây: đây là toán trên attribute thuần;
//   panel web phải nạp mesh thật rồi gọi paintWeightsAtPointer.
// - Raycast phụ thuộc raycaster thật của three.js — module này chỉ gọi
//   setFromCamera/intersectObject, không tự tính tia.
// - Geodesic/adjacency là kề theo index (hoặc k-nearest theo vị trí khi
//   không có index) — xấp xỉ, không phải geodesic chính xác.
// - Tablet pressure chỉ là tham số `pressure` 0..1 — web không có API
//   phần cứng tablet; không bịa là đã đọc được bút thật.

const MAX_INFLUENCES_DEFAULT = 4;

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(x));
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function toVec3(p) {
  if (Array.isArray(p)) return [p[0], p[1], p[2]];
  if (p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) {
    return [p.x, p.y, p.z];
  }
  throw new Error('toVec3: point phải là [x,y,z] hoặc {x,y,z}');
}

export const BRUSH_MODES_48 = ['draw', 'add', 'subtract', 'smooth', 'blur', 'average', 'erase', 'normalize', 'fill', 'clean'];
export const BRUSH_FALLOFFS_48 = ['smooth', 'linear', 'constant', 'gaussian'];

export function defaultBrushOptions(over = {}) {
  return {
    radius: 0.1,
    strength: 0.5,
    opacity: 1,
    flow: 1,
    pressure: 1,
    falloff: 'smooth',
    hardness: 1,
    mode: 'draw',
    target: 1,
    value: 0.5,
    spacing: 0.1,
    accumulation: false,
    stabilization: 0,
    sizeDynamics: 0,
    frontFaceOnly: false,
    viewDirection: null,
    mirror: null, // 'x' | 'y' | 'z' | null
    mirrorBone: true, // mirror đổi tên xương _L<->_R khi mirror != null
    locked: [],
    autoNormalize: true,
    maxInfluences: MAX_INFLUENCES_DEFAULT,
    boneNames: null, // [tên xương theo thứ tự skinIndex] nếu mesh không có skeleton
    boneIndex: null, // chỉ số xương trực tiếp (bỏ qua tên)
    ...over,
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

export function mirrorBoneName(name) {
  if (typeof name !== 'string') return name;
  if (/_L$/.test(name)) return name.replace(/_L$/, '_R');
  if (/_R$/.test(name)) return name.replace(/_R$/, '_L');
  if (/\.L$/.test(name)) return name.replace(/\.L$/, '.R');
  if (/\.R$/.test(name)) return name.replace(/\.R$/, '.L');
  if (/^left/i.test(name)) return name.replace(/^left/i, 'right');
  if (/^right/i.test(name)) return name.replace(/^right/i, 'left');
  return name;
}

// ---------------------------------------------------------------- mesh io ---
function attributesOf(mesh) {
  if (!mesh || !mesh.geometry || !mesh.geometry.attributes) {
    throw new Error('mesh phải có geometry.attributes (position/skinIndex/skinWeight)');
  }
  return mesh.geometry.attributes;
}
function attrArray(attr, name) {
  if (!attr || !attr.array) throw new Error(`thiếu attribute '${name}'`);
  return attr.array;
}
export function boneNamesOf(mesh, opts = {}) {
  if (Array.isArray(opts.boneNames) && opts.boneNames.length) return [...opts.boneNames];
  const bones = mesh?.skeleton?.bones;
  if (Array.isArray(bones) && bones.length) return bones.map((b) => b.name);
  return [];
}
export function resolveBoneIndex(mesh, boneName, opts = {}) {
  if (Number.isInteger(opts.boneIndex) && opts.boneIndex >= 0) return opts.boneIndex;
  const names = boneNamesOf(mesh, opts);
  const idx = names.indexOf(boneName);
  if (idx < 0) throw new Error(`resolveBoneIndex: không tìm thấy xương '${boneName}' (boneNames/skeleton)`);
  return idx;
}

// Đọc toàn bộ skin weight: [{indices:[i0..i3], weights:[w0..w3]}] / vertex.
export function readSkinWeights(mesh) {
  const attrs = attributesOf(mesh);
  const si = attrArray(attrs.skinIndex, 'skinIndex');
  const sw = attrArray(attrs.skinWeight, 'skinWeight');
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  const out = new Array(n);
  for (let vi = 0; vi < n; vi++) {
    const indices = [si[vi * 4], si[vi * 4 + 1], si[vi * 4 + 2], si[vi * 4 + 3]];
    const weights = [sw[vi * 4], sw[vi * 4 + 1], sw[vi * 4 + 2], sw[vi * 4 + 3]];
    out[vi] = { indices, weights };
  }
  return out;
}

// Ghi lại attribute (in place) từ dữ liệu readSkinWeights; đặt needsUpdate.
export function writeSkinWeights(mesh, weights) {
  const attrs = attributesOf(mesh);
  const si = attrArray(attrs.skinIndex, 'skinIndex');
  const sw = attrArray(attrs.skinWeight, 'skinWeight');
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  if (!Array.isArray(weights) || weights.length !== n) {
    throw new Error(`writeSkinWeights: weights phải có ${n} vertex`);
  }
  for (let vi = 0; vi < n; vi++) {
    const w = weights[vi];
    for (let k = 0; k < 4; k++) {
      si[vi * 4 + k] = w.indices[k] ?? 0;
      sw[vi * 4 + k] = w.weights[k] ?? 0;
    }
  }
  if (attrs.skinIndex) attrs.skinIndex.needsUpdate = true;
  if (attrs.skinWeight) attrs.skinWeight.needsUpdate = true;
  return mesh;
}

// Weight của 1 vertex theo tên xương: {boneName: w} (chỉ w > 0).
export function getVertexWeights(mesh, vi, opts = {}) {
  const names = boneNamesOf(mesh, opts);
  const attrs = attributesOf(mesh);
  const si = attrArray(attrs.skinIndex, 'skinIndex');
  const sw = attrArray(attrs.skinWeight, 'skinWeight');
  const out = {};
  for (let k = 0; k < 4; k++) {
    const w = sw[vi * 4 + k];
    if (w > 0) {
      const bi = si[vi * 4 + k];
      const name = names[bi] ?? `bone_${bi}`;
      out[name] = +(w).toFixed(6);
    }
  }
  return out;
}

// Tổng weight 1 vertex (phải ≈ 1 sau normalize).
export function vertexWeightSum(mesh, vi) {
  const attrs = attributesOf(mesh);
  const sw = attrArray(attrs.skinWeight, 'skinWeight');
  return sw[vi * 4] + sw[vi * 4 + 1] + sw[vi * 4 + 2] + sw[vi * 4 + 3];
}

// ------------------------------------------------------------ adjacency ----
export function buildAdjacency(mesh) {
  const attrs = attributesOf(mesh);
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  const adj = Array.from({ length: n }, () => new Set());
  const index = mesh.geometry.index?.array;
  if (Array.isArray(index) || (index && typeof index.length === 'number')) {
    for (let i = 0; i + 2 < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      if ([a, b, c].every((v) => Number.isInteger(v) && v >= 0 && v < n)) {
        adj[a].add(b); adj[a].add(c); adj[b].add(a); adj[b].add(c); adj[c].add(a); adj[c].add(b);
      }
    }
  }
  // Vertex chưa có kề thì nối k-nearest theo vị trí (mesh nhỏ).
  if (n <= 2000) {
    const p = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    for (let i = 0; i < n; i++) {
      if (adj[i].size >= 6) continue;
      const d = [];
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        d.push([dist(p(i), p(j)), j]);
      }
      d.sort((a, b) => a[0] - b[0]);
      for (const [, j] of d.slice(0, 6)) { adj[i].add(j); adj[j].add(i); }
    }
  }
  return adj.map((s) => [...s]);
}

// Weight của 1 xương trong 1 entry (readSkinWeights): {indices, weights}.
function entryWeight(entry, bi) {
  const k = entry.indices.indexOf(bi);
  return k >= 0 ? entry.weights[k] : 0;
}
function setEntryWeight(entry, bi, value) {
  const v = clamp(value, 0, 1);
  const k = entry.indices.indexOf(bi);
  if (k >= 0) {
    if (v <= 0) {
      entry.indices.splice(k, 1); entry.weights.splice(k, 1);
      entry.indices.push(0); entry.weights.push(0);
    } else entry.weights[k] = +v.toFixed(6);
  } else if (v > 0) {
    const free = entry.weights.findIndex((w) => w <= 0);
    if (free >= 0) { entry.indices[free] = bi; entry.weights[free] = +v.toFixed(6); }
    else {
      let minK = 0;
      for (let kk = 1; kk < 4; kk++) if (entry.weights[kk] < entry.weights[minK]) minK = kk;
      if (v > entry.weights[minK]) { entry.indices[minK] = bi; entry.weights[minK] = +v.toFixed(6); }
    }
  }
}

// Cắt delta của xương đang vẽ trong 1 stroke về ±cap so với snapshot lúc
// bắt đầu stroke (accumulation=false). Trả số vertex đã cắt.
function clampStrokeDelta(mesh, snapshot, boneIndex, cap, lockedIdx, maxInfluences) {
  const weights = readSkinWeights(mesh);
  let clamped = 0;
  for (let vi = 0; vi < weights.length; vi++) {
    const cur = entryWeight(weights[vi], boneIndex);
    const start = entryWeight(snapshot[vi], boneIndex);
    const d = cur - start;
    if (Math.abs(d) > cap + 1e-9) {
      setEntryWeight(weights[vi], boneIndex, start + Math.sign(d) * cap);
      normalizeOneVertex(weights[vi], lockedIdx, maxInfluences);
      clamped += 1;
    }
  }
  if (clamped) writeSkinWeights(mesh, weights);
  return clamped;
}

// ------------------------------------------------------------- normalize ---
// Chuẩn hoá 1 vertex trong mảng weights (đọc bằng readSkinWeights):
// giữ tối đa maxInfluences influence lớn nhất, xương khóa giữ nguyên,
// phần còn lại scale về (1 - tổng khóa).
function normalizeOneVertex(entry, lockedIdx, maxInfluences) {
  const pairs = [];
  for (let k = 0; k < 4; k++) {
    if (entry.weights[k] > 0) pairs.push([entry.indices[k], entry.weights[k]]);
  }
  pairs.sort((a, b) => b[1] - a[1]);
  const kept = pairs.slice(0, Math.max(1, maxInfluences));
  let lockedSum = 0;
  let freeSum = 0;
  for (const [bi, w] of kept) {
    if (lockedIdx.has(bi)) lockedSum += w;
    else freeSum += w;
  }
  const target = 1 - lockedSum;
  const out = kept.map(([bi, w]) => {
    if (lockedIdx.has(bi)) return [bi, w];
    if (freeSum <= 1e-9 || target <= 0) return [bi, 0];
    return [bi, w * (target / freeSum)];
  }).filter(([, w]) => w > 0);
  // Nếu mọi influence đều bị khóa hoặc rỗng, giữ nguyên (không tạo weight ảo).
  if (out.length === 0) return;
  entry.indices = [0, 0, 0, 0];
  entry.weights = [0, 0, 0, 0];
  out.forEach(([bi, w], k) => {
    entry.indices[k] = bi;
    entry.weights[k] = +w.toFixed(6);
  });
}

export function normalizeSkinWeights(mesh, opts = {}) {
  const o = defaultBrushOptions(opts);
  const names = boneNamesOf(mesh, o);
  const lockedIdx = new Set((o.locked || []).map((b) => names.indexOf(b)).filter((i) => i >= 0));
  const weights = readSkinWeights(mesh);
  let changed = 0;
  for (let vi = 0; vi < weights.length; vi++) {
    const before = weights[vi].weights.join(',');
    normalizeOneVertex(weights[vi], lockedIdx, o.maxInfluences);
    if (weights[vi].weights.join(',') !== before) changed += 1;
  }
  writeSkinWeights(mesh, weights);
  return { changedVertices: changed, vertexCount: weights.length };
}

// ---------------------------------------------------------------- mirror ---
// Mirror weight sang vertex đối xứng qua trục (mặc định x) + xương đối xứng.
// Trả số vertex mirror đã đổi.
export function mirrorWeightsOnMesh(mesh, opts = {}) {
  const o = defaultBrushOptions(opts);
  if (!o.mirror) throw new Error('mirrorWeightsOnMesh: cần opts.mirror = "x" | "y" | "z"');
  const axis = { x: 0, y: 1, z: 2 }[o.mirror] ?? 0;
  const names = boneNamesOf(mesh, o);
  const attrs = attributesOf(mesh);
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  const weights = readSkinWeights(mesh);
  const snapshot = JSON.parse(JSON.stringify(weights));
  const p = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
  let changed = 0;
  for (let i = 0; i < n; i++) {
    const target = p(i).map((v, ax) => (ax === axis ? -v : v));
    let best = -1; let bestD = 1e-4;
    for (let j = 0; j < n; j++) {
      if (j === i) continue;
      const d = dist(p(j), target);
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best < 0) continue;
    for (let k = 0; k < 4; k++) {
      const w = snapshot[i].weights[k];
      if (w <= 0) continue;
      const bi = snapshot[i].indices[k];
      const name = names[bi];
      const mb = o.mirrorBone ? mirrorBoneName(name) : name;
      const mbi = names.indexOf(mb);
      if (mbi < 0 || mbi === bi) continue;
      // Đặt weight vào xương mirror ở vertex đối xứng (ghi đè slot cũ).
      const entry = weights[best];
      const slot = entry.indices.indexOf(mbi);
      if (slot >= 0) entry.weights[slot] = w;
      else {
        const free = entry.weights.findIndex((v) => v <= 0);
        if (free >= 0) { entry.indices[free] = mbi; entry.weights[free] = w; }
        else {
          // Hết slot: thay influence nhỏ nhất (không phải xương khóa).
          let minK = -1; let minW = Infinity;
          for (let kk = 0; kk < 4; kk++) {
            if (entry.weights[kk] < minW) { minW = entry.weights[kk]; minK = kk; }
          }
          if (minK >= 0 && w > minW) { entry.indices[minK] = mbi; entry.weights[minK] = w; }
        }
      }
      changed += 1;
    }
    normalizeOneVertex(weights[best], new Set(), o.maxInfluences);
  }
  writeSkinWeights(mesh, weights);
  return { mirroredVertices: changed, vertexCount: n };
}

// ------------------------------------------------------------------- dab ---
// Vẽ 1 dab tại điểm 3D (world) lên mesh. Trả {hitPoint, painted, affected}.
// painted: [{vertexIndex, before, after}] — weight của xương đang vẽ.
//
// Chuyển điểm world về không gian local của mesh (qua nghịch đảo matrixWorld).
// BẮT BUỘC: hit point từ raycast là world, còn position attribute là local —
// trước đây so trực tiếp nên mesh import có matrixWorld khác identity (vd
// CesiumMan) thì không vertex nào lọt vào bán kính (affected = 0) dù ray trúng.
export function invertMat4ColumnMajor(m) {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * det,
    (a02 * b10 - a01 * b11 - a03 * b09) * det,
    (a31 * b05 - a32 * b04 + a33 * b03) * det,
    (a22 * b04 - a21 * b05 - a23 * b03) * det,
    (a12 * b08 - a10 * b11 - a13 * b07) * det,
    (a00 * b11 - a02 * b08 + a03 * b07) * det,
    (a32 * b02 - a30 * b05 - a33 * b01) * det,
    (a20 * b05 - a22 * b02 + a23 * b01) * det,
    (a10 * b10 - a11 * b08 + a13 * b06) * det,
    (a01 * b08 - a00 * b10 - a03 * b06) * det,
    (a30 * b04 - a31 * b02 + a33 * b00) * det,
    (a21 * b02 - a20 * b04 - a23 * b00) * det,
    (a11 * b07 - a10 * b09 - a12 * b06) * det,
    (a00 * b09 - a01 * b07 + a02 * b06) * det,
    (a31 * b01 - a30 * b03 - a32 * b00) * det,
    (a20 * b03 - a21 * b01 + a22 * b00) * det,
  ];
}
export function toMeshLocal(mesh, point) {
  const p = toVec3(point);
  const mw = mesh?.matrixWorld;
  const e = mw?.elements;
  if (!e || e.length !== 16) return [...p];
  let identity = true;
  for (let i = 0; i < 16; i++) {
    if (Math.abs(e[i] - (i % 5 === 0 ? 1 : 0)) > 1e-9) { identity = false; break; }
  }
  if (identity) return [...p];
  const inv = invertMat4ColumnMajor(e);
  if (!inv) return [...p];
  const [x, y, z] = p;
  return [
    inv[0] * x + inv[4] * y + inv[8] * z + inv[12],
    inv[1] * x + inv[5] * y + inv[9] * z + inv[13],
    inv[2] * x + inv[6] * y + inv[10] * z + inv[14],
  ];
}
export function paintWeightsAtPoint(mesh, point, boneName, opts = {}) {
  const o = defaultBrushOptions(opts);
  const center = toVec3(point); // world — giữ nguyên cho hitPoint trả về.
  const local = toMeshLocal(mesh, point); // local — dùng để so khoảng cách vertex.
  const boneIndex = resolveBoneIndex(mesh, boneName, o);
  const names = boneNamesOf(mesh, o);
  const lockedIdx = new Set((o.locked || []).map((b) => names.indexOf(b)).filter((i) => i >= 0));
  if (lockedIdx.has(boneIndex)) {
    return { hitPoint: center, painted: [], affected: 0, skippedLocked: true };
  }
  const attrs = attributesOf(mesh);
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  const normalAttr = attrs.normal;
  const weights = readSkinWeights(mesh);
  // 2.3: opts.skinnedPositions (Float32Array, toa do local, cung count voi
  // position) — vi tri vertex SAU skinning CPU; dung de so khoang cach khi
  // mesh dang o pose khac bind pose. Khong co thi dung position (bind pose).
  const skinned = opts.skinnedPositions;
  if (skinned && (!skinned.length || skinned.length !== pos.length)) {
    throw new Error('paintWeightsAtPoint: opts.skinnedPositions phai cung do dai voi position');
  }
  const p = (i) => (skinned
    ? [skinned[i * 3], skinned[i * 3 + 1], skinned[i * 3 + 2]]
    : [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
  // Size dynamics: pressure < 1 thu nhỏ radius.
  const radius = Math.max(0.005, o.radius * (1 + o.sizeDynamics * (o.pressure - 1)));
  const eff = clamp(o.strength * o.opacity * o.pressure * o.flow, 0, 1);
  const viewDir = isVec3(o.viewDirection) ? o.viewDirection : null;

  // Vertex trong bán kính (+ frontFaceOnly). So bằng tọa độ LOCAL.
  const targets = [];
  for (let i = 0; i < n; i++) {
    const d = dist(p(i), local);
    if (d > radius) continue;
    if (o.frontFaceOnly && viewDir && normalAttr) {
      const nrm = [normalAttr.array[i * 3], normalAttr.array[i * 3 + 1], normalAttr.array[i * 3 + 2]];
      if (dot(nrm, viewDir) > 0) continue;
    }
    targets.push({ index: i, distance: d, falloff: falloffValue(o.falloff, d / radius, o.hardness) });
  }

  const needAdj = o.mode === 'smooth' || o.mode === 'blur' || o.mode === 'average';
  const adj = needAdj ? buildAdjacency(mesh) : null;
  const painted = [];
  const getW = (entry, bi) => entryWeight(entry, bi);
  const setW = (entry, bi, value) => setEntryWeight(entry, bi, value);

  for (const { index: vi, falloff: f } of targets) {
    const entry = weights[vi];
    const before = getW(entry, boneIndex);
    const s = f * eff;
    switch (o.mode) {
      case 'draw': {
        const target = o.target ?? 1;
        setW(entry, boneIndex, before + (target - before) * s);
        break;
      }
      case 'add': setW(entry, boneIndex, before + s); break;
      case 'subtract': setW(entry, boneIndex, before - s); break;
      case 'erase': setW(entry, boneIndex, before * (1 - s)); break;
      case 'fill': setW(entry, boneIndex, o.value ?? 1); break;
      case 'clean': {
        if (before > 0 && before < (o.threshold ?? 0.01)) setW(entry, boneIndex, 0);
        break;
      }
      case 'smooth':
      case 'blur':
      case 'average': {
        const ring = o.mode === 'blur'
          ? [...new Set([...adj[vi], ...adj[vi].flatMap((j) => adj[j])])]
          : adj[vi];
        // Trung bình weight của xương đang vẽ + mọi xương lân cận.
        const bones = new Set([boneIndex]);
        for (const j of ring) {
          for (let k = 0; k < 4; k++) if (weights[j].weights[k] > 0) bones.add(weights[j].indices[k]);
        }
        for (const b of bones) {
          if (lockedIdx.has(b)) continue;
          let sum = getW(entry, b); let count = 1;
          for (const j of ring) { sum += getW(weights[j], b); count += 1; }
          const avg = sum / count;
          setW(entry, b, getW(entry, b) + (avg - getW(entry, b)) * s);
        }
        break;
      }
      case 'normalize': break; // normalize ở cuối
      default: setW(entry, boneIndex, before + (1 - before) * s);
    }
    if (o.autoNormalize !== false) normalizeOneVertex(entry, lockedIdx, o.maxInfluences);
    const after = getW(entry, boneIndex);
    if (Math.abs(after - before) > 1e-9) painted.push({ vertexIndex: vi, before: +before.toFixed(6), after: +after.toFixed(6) });
  }

  // Mirror L/R sau mỗi dab (nếu bật).
  if (o.mirror) {
    const axis = { x: 0, y: 1, z: 2 }[o.mirror] ?? 0;
    const mirrorBone = mirrorBoneName(boneName);
    const mbi = names.indexOf(mirrorBone);
    if (mbi >= 0 && mbi !== boneIndex) {
      for (const { vertexIndex: vi } of painted) {
        const target = p(vi).map((v, ax) => (ax === axis ? -v : v));
        let best = -1; let bestD = 1e-4;
        for (let j = 0; j < n; j++) {
          if (j === vi) continue;
          const d = dist(p(j), target);
          if (d < bestD) { bestD = d; best = j; }
        }
        if (best < 0) continue;
        const w = getW(weights[vi], boneIndex);
        setW(weights[best], mbi, w);
        if (o.autoNormalize !== false) normalizeOneVertex(weights[best], lockedIdx, o.maxInfluences);
      }
    }
  }

  writeSkinWeights(mesh, weights);
  return { hitPoint: center, painted, affected: targets.length, boneIndex };
}

// -------------------------------------------------------------- pointer ----
// Raycast từ pointer (NDC {x,y}) lên mesh rồi vẽ 1 dab tại điểm trúng.
// Trả {hit, point, faceIndex, distance, painted, affected} (hit=false nếu trượt).
//
// 2.3 — CPU-skinned raycast (opts.cpuSkinning): three r187 Raycaster chi
// test BIND POSE cua SkinnedMesh nen mesh co bind pose tach khoi pose hien
// tai (vd RobotExpressive — tay SkinnedMesh rieng, than mesh cung) thi ray
// truot hoac trung sai vertex. Khi cpuSkinning=true, module tu skinning
// bang CPU (computeSkinnedPositions) roi raycast tam giac da skin — khong
// can three Raycaster intersectObject. Mac dinh false (giu hanh vi cu).
export function paintWeightsAtPointer(mesh, raycaster, pointer, camera, boneName, opts = {}) {
  if (!raycaster || typeof raycaster.setFromCamera !== 'function' || typeof raycaster.intersectObject !== 'function') {
    throw new Error('paintWeightsAtPointer: raycaster phải có setFromCamera + intersectObject (three.js Raycaster)');
  }
  if (!pointer || !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y)) {
    throw new Error('paintWeightsAtPointer: pointer phải là {x, y} NDC');
  }
  raycaster.setFromCamera(pointer, camera);
  if (opts.cpuSkinning) {
    if (!raycaster.ray || !raycaster.ray.origin || !raycaster.ray.direction) {
      throw new Error('paintWeightsAtPointer: cpuSkinning cần raycaster.ray {origin, direction} sau setFromCamera');
    }
    const hit = raycastSkinnedMesh(mesh, raycaster.ray.origin, raycaster.ray.direction);
    if (!hit.hit) return { hit: false, point: null, painted: [], affected: 0, cpuSkinned: true };
    const res = paintWeightsAtPoint(mesh, hit.point, boneName, { ...opts, skinnedPositions: hit.skinnedPositions });
    return {
      hit: true, point: res.hitPoint, faceIndex: hit.faceIndex ?? null,
      distance: hit.distance ?? null, painted: res.painted, affected: res.affected,
      boneIndex: res.boneIndex, cpuSkinned: true,
    };
  }
  const hits = raycaster.intersectObject(mesh, false);
  if (!Array.isArray(hits) || hits.length === 0 || !hits[0].point) {
    return { hit: false, point: null, painted: [], affected: 0 };
  }
  const h = hits[0];
  const res = paintWeightsAtPoint(mesh, h.point, boneName, opts);
  return {
    hit: true,
    point: res.hitPoint,
    faceIndex: h.faceIndex ?? null,
    distance: h.distance ?? null,
    painted: res.painted,
    affected: res.affected,
    boneIndex: res.boneIndex,
  };
}

// ------------------------------------------------------- CPU-skinned (2.3) ---
// Raycast len mesh SAU KHI skinning bang CPU — cho mesh co bind pose tach
// khoi pose hien tai (vd RobotExpressive). Cong thuc three.js:
//   skinnedLocal = Σ w_i * (bone.matrixWorld * boneInverse_i) * bindPos
// (bone.matrixWorld + boneInverse deu chua matrixWorld cua mesh nen tich
// cua chung la bien dang tuong doi trong khong gian local cua mesh; hit
// point sau do doi lai world qua mesh.matrixWorld).
// Mesh duck-type them: mesh.skeleton = { bones: [{matrixWorld:{elements}}],
//   boneInverses: [{elements} | Float32Array] } (dung dang three SkinnedMesh).
export function mat4MultiplyColumnMajor(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = s;
    }
  }
  return out;
}
export function transformPointMat4(m, p) {
  const [x, y, z] = p;
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}
function transformDirMat4(m, d) {
  const [x, y, z] = d;
  return [
    m[0] * x + m[4] * y + m[8] * z,
    m[1] * x + m[5] * y + m[9] * z,
    m[2] * x + m[6] * y + m[10] * z,
  ];
}
// Vi tri vertex sau skinning CPU (khong gian LOCAL cua mesh). Tra Float32Array.
export function computeSkinnedPositions(mesh) {
  const attrs = attributesOf(mesh);
  const pos = attrArray(attrs.position, 'position');
  const si = attrArray(attrs.skinIndex, 'skinIndex');
  const sw = attrArray(attrs.skinWeight, 'skinWeight');
  const n = Math.floor(pos.length / 3);
  const skel = mesh?.skeleton;
  if (!skel || !Array.isArray(skel.bones) || !Array.isArray(skel.boneInverses)) {
    throw new Error('computeSkinnedPositions: mesh can skeleton {bones[], boneInverses[]} (three SkinnedMesh)');
  }
  if (skel.bones.length !== skel.boneInverses.length) {
    throw new Error(`computeSkinnedPositions: bones (${skel.bones.length}) != boneInverses (${skel.boneInverses.length})`);
  }
  const boneMatrices = skel.bones.map((bone, i) => {
    const mw = bone?.matrixWorld?.elements;
    const inv = skel.boneInverses[i]?.elements ?? skel.boneInverses[i];
    if (!mw || mw.length !== 16 || !inv || inv.length !== 16) {
      throw new Error(`computeSkinnedPositions: bone ${i} thieu matrixWorld/boneInverse 4x4`);
    }
    return mat4MultiplyColumnMajor([...mw], [...inv]);
  });
  const out = new Float32Array(n * 3);
  for (let vi = 0; vi < n; vi++) {
    const bind = [pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]];
    let acc = [0, 0, 0];
    let wsum = 0;
    for (let k = 0; k < 4; k++) {
      const w = sw[vi * 4 + k];
      if (w <= 0) continue;
      const bi = si[vi * 4 + k];
      if (bi < 0 || bi >= boneMatrices.length) throw new Error(`computeSkinnedPositions: vertex ${vi} skinIndex ${bi} vuot so xuong ${boneMatrices.length}`);
      const tp = transformPointMat4(boneMatrices[bi], bind);
      acc = [acc[0] + tp[0] * w, acc[1] + tp[1] * w, acc[2] + tp[2] * w];
      wsum += w;
    }
    // Vertex khong co influence nao (wsum = 0) giu nguyen bind pose.
    out[vi * 3] = wsum > 0 ? acc[0] : bind[0];
    out[vi * 3 + 1] = wsum > 0 ? acc[1] : bind[1];
    out[vi * 3 + 2] = wsum > 0 ? acc[2] : bind[2];
  }
  return out;
}
// Möller–Trumbore, khong culling (2 mat). Tra t (khoang cach doc tia) hoac null.
export function rayTriangleIntersect(ro, rd, a, b, c) {
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const pvec = cross(rd, e2);
  const det = dot(e1, pvec);
  if (Math.abs(det) < 1e-12) return null;
  const invDet = 1 / det;
  const tvec = sub(ro, a);
  const u = dot(tvec, pvec) * invDet;
  if (u < 0 || u > 1) return null;
  const qvec = cross(tvec, e1);
  const v = dot(rd, qvec) * invDet;
  if (v < 0 || u + v > 1) return null;
  const t = dot(e2, qvec) * invDet;
  return t >= 0 ? t : null;
}
// Raycast tren mang tam giac (positions Float32Array, index hoac null =
// tam giac tuan tu). Tra {hit, point, distance, faceIndex, triangle}.
export function raycastSkinnedTriangles(positions, index, rayOrigin, rayDirection) {
  const ro = toVec3(rayOrigin);
  const rdRaw = toVec3(rayDirection);
  const rl = len(rdRaw);
  if (rl < 1e-12) throw new Error('raycastSkinnedTriangles: rayDirection khong duoc bang 0');
  const rd = [rdRaw[0] / rl, rdRaw[1] / rl, rdRaw[2] / rl];
  const n = Math.floor(positions.length / 3);
  const triCount = index ? Math.floor(index.length / 3) : Math.floor(n / 3);
  const p = (i) => [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
  let best = null;
  for (let f = 0; f < triCount; f++) {
    const ids = index ? [index[f * 3], index[f * 3 + 1], index[f * 3 + 2]] : [f * 3, f * 3 + 1, f * 3 + 2];
    if (ids.some((v) => !Number.isInteger(v) || v < 0 || v >= n)) continue;
    const t = rayTriangleIntersect(ro, rd, p(ids[0]), p(ids[1]), p(ids[2]));
    if (t != null && (best === null || t < best.distance)) {
      best = {
        hit: true,
        point: [ro[0] + rd[0] * t, ro[1] + rd[1] * t, ro[2] + rd[2] * t],
        distance: t, faceIndex: f, triangle: ids,
      };
    }
  }
  return best ?? { hit: false, point: null, distance: null, faceIndex: null, triangle: null };
}
// Raycast len mesh DA SKIN CPU: tia world -> local (qua nghich dao
// matrixWorld), test tam giac da skin, hit point doi lai world.
// Tra {hit, point(world), distance, faceIndex, triangle, skinnedPositions}.
export function raycastSkinnedMesh(mesh, rayOrigin, rayDirection) {
  const skinned = computeSkinnedPositions(mesh);
  const roW = toVec3(rayOrigin);
  const rdW = toVec3(rayDirection);
  const mw = mesh?.matrixWorld?.elements;
  let ro = roW;
  let rd = rdW;
  let toWorld = null;
  if (mw && mw.length === 16) {
    let identity = true;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(mw[i] - (i % 5 === 0 ? 1 : 0)) > 1e-9) { identity = false; break; }
    }
    if (!identity) {
      const inv = invertMat4ColumnMajor([...mw]);
      if (!inv) throw new Error('raycastSkinnedMesh: matrixWorld khong nghich dao duoc');
      ro = transformPointMat4(inv, roW);
      const rdL = transformDirMat4(inv, rdW);
      const l = len(rdL);
      if (l < 1e-12) throw new Error('raycastSkinnedMesh: rayDirection suy bien sau doi he local');
      rd = [rdL[0] / l, rdL[1] / l, rdL[2] / l];
      toWorld = (p) => transformPointMat4([...mw], p);
    }
  }
  const index = mesh.geometry.index?.array ?? null;
  const r = raycastSkinnedTriangles(skinned, index, ro, rd);
  if (!r.hit) return { ...r, skinnedPositions: skinned };
  return { ...r, point: toWorld ? toWorld(r.point) : r.point, skinnedPositions: skinned };
}
// Ve 1 dab len mesh DA SKIN theo TIA (ray origin + direction): raycast
// CPU-skinned roi ve bang vi tri da skin (paintWeightsAtPoint + skinnedPositions).
export function paintWeightsAtRaySkinned(mesh, rayOrigin, rayDirection, boneName, opts = {}) {
  const hit = raycastSkinnedMesh(mesh, rayOrigin, rayDirection);
  if (!hit.hit) return { hit: false, point: null, painted: [], affected: 0, cpuSkinned: true };
  const res = paintWeightsAtPoint(mesh, hit.point, boneName, { ...opts, skinnedPositions: hit.skinnedPositions });
  return {
    hit: true, point: res.hitPoint, faceIndex: hit.faceIndex ?? null,
    distance: hit.distance ?? null, painted: res.painted, affected: res.affected,
    boneIndex: res.boneIndex, cpuSkinned: true,
  };
}

// ---------------------------------------------------------------- stroke ---
// Vẽ 1 stroke: pointerPath = [{pointer:{x,y}, pressure?}, ...] (hoặc
// [{x, y, pressure?}, ...] — dạng phẳng). Dab khi điểm trúng di chuyển
// >= spacing so với dab trước; stabilization làm mượt đường điểm trúng
// (EMA, alpha = 1 - stabilization); accumulation=false giới hạn tổng đổi
// của 1 vertex trong stroke ≤ strength.
export function paintStroke(mesh, raycaster, pointerPath, camera, boneName, opts = {}) {
  const o = defaultBrushOptions(opts);
  if (!Array.isArray(pointerPath) || pointerPath.length === 0) {
    throw new Error('paintStroke: pointerPath phải là mảng không rỗng');
  }
  const normPoint = (e) => {
    if (e.pointer) return { pointer: e.pointer, pressure: e.pressure ?? 1 };
    return { pointer: { x: e.x, y: e.y }, pressure: e.pressure ?? 1 };
  };
  let lastDabPoint = null;
  let smoothed = null;
  const alpha = 1 - clamp(o.stabilization, 0, 0.95);
  const accumulated = new Map(); // vertexIndex -> tổng |đổi| đã áp trong stroke
  const allPainted = [];
  let dabs = 0;
  let hits = 0;
  // Snapshot lúc bắt đầu stroke (để accumulation=false cắt delta về ≤ strength).
  const strokeStart = readSkinWeights(mesh);
  const boneIndex = resolveBoneIndex(mesh, boneName, o);
  const names = boneNamesOf(mesh, o);
  const lockedIdx = new Set((o.locked || []).map((b) => names.indexOf(b)).filter((i) => i >= 0));
  for (const raw of pointerPath) {
    const { pointer, pressure } = normPoint(raw);
    raycaster.setFromCamera(pointer, camera);
    const hs = raycaster.intersectObject(mesh, false);
    if (!Array.isArray(hs) || hs.length === 0 || !hs[0].point) continue;
    hits += 1;
    let pt = toVec3(hs[0].point);
    if (o.stabilization > 0) {
      if (!smoothed) smoothed = [...pt];
      else smoothed = smoothed.map((v, k) => v + (pt[k] - v) * alpha);
      pt = [...smoothed];
    }
    if (lastDabPoint && dist(pt, lastDabPoint) < o.spacing) continue;
    lastDabPoint = [...pt];
    const res = paintWeightsAtPoint(mesh, pt, boneName, { ...o, pressure });
    dabs += 1;
    if (!o.accumulation) {
      clampStrokeDelta(mesh, strokeStart, boneIndex, o.strength, lockedIdx, o.maxInfluences);
      for (const p0 of res.painted) {
        const acc = (accumulated.get(p0.vertexIndex) ?? 0) + Math.abs(p0.after - p0.before);
        accumulated.set(p0.vertexIndex, acc);
      }
    }
    for (const p0 of res.painted) allPainted.push(p0);
  }
  return {
    dabs,
    hits,
    points: pointerPath.length,
    paintedVertices: [...new Set(allPainted.map((p) => p.vertexIndex))].length,
    painted: allPainted,
    maxAccumulatedDelta: accumulated.size ? Math.max(...accumulated.values()) : 0,
  };
}

// --------------------------------------------------------------- session ---
// Session brush cho Rigapro.html: pointerdown -> begin, pointermove -> move,
// pointerup -> end. Giữ lastDabPoint + điểm đã làm mượt + accumulated của
// stroke hiện tại (để accumulation=false cắt đúng).
export function createWeightBrushSession(mesh, boneName, opts = {}) {
  const o = defaultBrushOptions(opts);
  let active = false;
  let lastDabPoint = null;
  let smoothed = null;
  let accumulated = new Map();
  let strokeStart = null;
  let currentBone = boneName;
  let currentOpts = { ...o };
  const alpha = () => 1 - clamp(currentOpts.stabilization, 0, 0.95);

  function dabAt(point, pressure = 1) {
    const res = paintWeightsAtPoint(mesh, point, currentBone, { ...currentOpts, pressure });
    if (!currentOpts.accumulation && strokeStart) {
      const names = boneNamesOf(mesh, currentOpts);
      const lockedIdx = new Set((currentOpts.locked || []).map((b) => names.indexOf(b)).filter((i) => i >= 0));
      const boneIndex = resolveBoneIndex(mesh, currentBone, currentOpts);
      clampStrokeDelta(mesh, strokeStart, boneIndex, currentOpts.strength, lockedIdx, currentOpts.maxInfluences);
      for (const p0 of res.painted) {
        const acc = (accumulated.get(p0.vertexIndex) ?? 0) + Math.abs(p0.after - p0.before);
        accumulated.set(p0.vertexIndex, acc);
      }
    }
    return res;
  }

  return {
    get boneName() { return currentBone; },
    get active() { return active; },
    setBone(name) { currentBone = name; return currentBone; },
    setOptions(over = {}) { currentOpts = { ...currentOpts, ...over }; return { ...currentOpts }; },
    getOptions() { return { ...currentOpts }; },
    begin(raycaster, pointer, camera, pressure = 1) {
      active = true;
      lastDabPoint = null;
      smoothed = null;
      accumulated = new Map();
      strokeStart = readSkinWeights(mesh);
      return this.move(raycaster, pointer, camera, pressure);
    },
    move(raycaster, pointer, camera, pressure = 1) {
      if (!active) return { hit: false, painted: [], affected: 0, skipped: 'not-active' };
      raycaster.setFromCamera(pointer, camera);
      // RIGA 2.3: cpuSkinning=true → raycast lên vị trí vertex ĐÃ skin bằng CPU
      // (raycastSkinnedMesh), vì Raycaster của three chỉ thấy bind-pose nên
      // mesh đang pose sẽ trượt hoặc trúng sai vertex. Mặc định false giữ
      // hành vi cũ (bind-pose raycast nhanh hơn).
      let hitPoint = null;
      if (currentOpts.cpuSkinning) {
        const rs = raycastSkinnedMesh(mesh, raycaster.ray.origin, raycaster.ray.direction);
        if (rs?.hit && rs.point) hitPoint = toVec3(rs.point);
      } else {
        const hs = raycaster.intersectObject(mesh, false);
        if (Array.isArray(hs) && hs.length > 0 && hs[0].point) hitPoint = toVec3(hs[0].point);
      }
      if (!hitPoint) {
        return { hit: false, painted: [], affected: 0 };
      }
      let pt = hitPoint;
      if (currentOpts.stabilization > 0) {
        if (!smoothed) smoothed = [...pt];
        else smoothed = smoothed.map((v, k) => v + (pt[k] - v) * alpha());
        pt = [...smoothed];
      }
      if (lastDabPoint && dist(pt, lastDabPoint) < currentOpts.spacing) {
        return { hit: true, painted: [], affected: 0, skipped: 'spacing' };
      }
      lastDabPoint = [...pt];
      const res = dabAt(pt, pressure);
      return { hit: true, point: res.hitPoint, painted: res.painted, affected: res.affected };
    },
    end() {
      active = false;
      const acc = accumulated.size ? Math.max(...accumulated.values()) : 0;
      accumulated = new Map();
      strokeStart = null;
      lastDabPoint = null;
      smoothed = null;
      return { maxAccumulatedDelta: +acc.toFixed(6) };
    },
  };
}

// ============================================================ RIGA 2.4 (80-82)
// BỔ SUNG THÊM-KHÔNG-ĐỔI-CŨ — chỉ thêm export mới, không sửa chữ ký/hành vi
// của bất kỳ hàm nào phía trên. Nối brush với các chế độ trộn weight mới:
//   - BRUSH_BLEND_MODES_48: các mode trộn của module 80 mà brush dùng được.
//     Toán trộn nằm ở js/riga2/80-weight-blend.js (blendWeightsBetweenBones /
//     blendWeightsMultiBone); brush chỉ chuyển đổi qua lại giữa mesh three
//     và dữ liệu thuần: meshToWeightData -> blend -> applyWeightsDataToMesh.
//   - Undo/redo weight theo từng nét vẽ: createWeightUndoStack +
//     paintWeightsAtPointWithUndo / paintStrokeWithUndo — mỗi nét push 2
//     snapshot (trước + sau nét); undo/redo ghi snapshot về attribute.
//   - countChangedVertices: đo số đỉnh đổi sau mỗi nét (so 2 snapshot).
// Giới hạn thật:
// - Snapshot là deep-copy toàn bộ skinIndex/skinWeight (JSON): mesh lớn +
//   limit cao tốn RAM; mặc định limit 50 snapshot.
// - meshToWeightData lấy bonePositions từ matrixWorld của skeleton bones
//   (translation); boneSegments chỉ có khi bone có đúng 1 child cũng nằm
//   trong skeleton.bones — không có thì blend mode distance dùng điểm khớp.

export const BRUSH_BLEND_MODES_48 = ['distance', 'directional', 'zone', 'linear', 'smoothstep', 'curve'];

// Đếm số vertex có weight/index khác nhau giữa 2 snapshot readSkinWeights.
export function countChangedVertices(before, after, eps = 1e-6) {
  if (!Array.isArray(before) || !Array.isArray(after) || before.length !== after.length) {
    throw new Error('countChangedVertices: 2 snapshot phải là mảng readSkinWeights cùng độ dài.');
  }
  let changed = 0;
  for (let vi = 0; vi < before.length; vi++) {
    let diff = false;
    for (let k = 0; k < 4; k++) {
      if (before[vi].indices[k] !== after[vi].indices[k]
        || Math.abs((before[vi].weights[k] ?? 0) - (after[vi].weights[k] ?? 0)) > eps) {
        diff = true; break;
      }
    }
    if (diff) changed += 1;
  }
  return changed;
}

// Stack undo/redo snapshot weight của mesh. push() chụp trạng thái HIỆN TẠI
// của mesh; undo()/redo() ghi snapshot về attribute và trả số đỉnh đổi.
export function createWeightUndoStack(mesh, opts = {}) {
  const limit = Math.max(2, opts.limit ?? 50);
  let snapshots = [];
  let index = -1;
  const snap = () => JSON.parse(JSON.stringify(readSkinWeights(mesh)));
  return {
    get depth() { return snapshots.length; },
    get position() { return index; },
    get canUndo() { return index > 0; },
    get canRedo() { return index < snapshots.length - 1; },
    push() {
      // Cắt nhánh redo khi push sau khi đã undo.
      snapshots = snapshots.slice(0, index + 1);
      snapshots.push(snap());
      if (snapshots.length > limit) snapshots.shift();
      index = snapshots.length - 1;
      return { depth: snapshots.length, position: index };
    },
    undo() {
      if (index <= 0) return { undone: false, changedVertices: 0, position: index };
      const before = snap();
      index -= 1;
      writeSkinWeights(mesh, snapshots[index]);
      return { undone: true, changedVertices: countChangedVertices(before, snapshots[index]), position: index };
    },
    redo() {
      if (index >= snapshots.length - 1) return { redone: false, changedVertices: 0, position: index };
      const before = snap();
      index += 1;
      writeSkinWeights(mesh, snapshots[index]);
      return { redone: true, changedVertices: countChangedVertices(before, snapshots[index]), position: index };
    },
    clear() {
      snapshots = [];
      index = -1;
      return { depth: 0, position: -1 };
    },
  };
}

// Vẽ 1 dab kèm undo: push snapshot trước + sau nét, đo số đỉnh đổi.
// stack null/undefined -> vẽ thường (không undo), vẫn trả changedVertices.
export function paintWeightsAtPointWithUndo(mesh, point, boneName, opts = {}, stack = null) {
  const before = readSkinWeights(mesh);
  if (stack) stack.push();
  const res = paintWeightsAtPoint(mesh, point, boneName, opts);
  const after = readSkinWeights(mesh);
  if (stack) stack.push();
  return {
    ...res,
    changedVertices: countChangedVertices(before, after),
    undoDepth: stack ? stack.depth : 0,
  };
}

// Vẽ 1 stroke kèm undo: 1 cặp snapshot cho cả stroke (không phải mỗi dab).
export function paintStrokeWithUndo(mesh, raycaster, pointerPath, camera, boneName, opts = {}, stack = null) {
  const before = readSkinWeights(mesh);
  if (stack) stack.push();
  const res = paintStroke(mesh, raycaster, pointerPath, camera, boneName, opts);
  const after = readSkinWeights(mesh);
  if (stack) stack.push();
  return {
    ...res,
    changedVertices: countChangedVertices(before, after),
    undoDepth: stack ? stack.depth : 0,
  };
}

// Chuyển mesh three (SkinnedMesh duck-type) sang dữ liệu thuần kiểu module 28
// để dùng các hàm blend/edit/layers (80/81/82). bonePositions lấy từ
// translation của bone.matrixWorld; boneSegments lấy từ bone -> child duy
// nhất (nếu có); opts.bonePositions / opts.boneSegments ghi đè khi cần
// giá trị chính xác hơn (vd bind pose khác matrixWorld hiện tại).
export function meshToWeightData(mesh, opts = {}) {
  const attrs = attributesOf(mesh);
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  const positions = [];
  for (let i = 0; i < n; i++) positions.push([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
  const index = mesh.geometry.index?.array;
  const indices = (index && typeof index.length === 'number') ? [...index] : undefined;
  const names = boneNamesOf(mesh, opts);
  const bonePositions = { ...(opts.bonePositions || {}) };
  const boneSegments = { ...(opts.boneSegments || {}) };
  const bones = mesh?.skeleton?.bones;
  if (Array.isArray(bones)) {
    bones.forEach((bone, i) => {
      const name = names[i] ?? bone?.name ?? `bone_${i}`;
      if (!bonePositions[name]) {
        const e = bone?.matrixWorld?.elements;
        if (e && e.length === 16) bonePositions[name] = [e[12], e[13], e[14]];
      }
      if (!boneSegments[name] && Array.isArray(bone?.children) && bone.children.length === 1) {
        const child = bone.children[0];
        const ce = child?.matrixWorld?.elements;
        const he = bone?.matrixWorld?.elements;
        if (ce && ce.length === 16 && he && he.length === 16) {
          boneSegments[name] = { head: [he[12], he[13], he[14]], tail: [ce[12], ce[13], ce[14]] };
        }
      }
    });
  }
  const weights = {};
  const skin = readSkinWeights(mesh);
  skin.forEach((entry, vi) => {
    const w = {};
    for (let k = 0; k < 4; k++) {
      if (entry.weights[k] > 0) {
        const name = names[entry.indices[k]] ?? `bone_${entry.indices[k]}`;
        w[name] = +entry.weights[k].toFixed(6);
      }
    }
    if (Object.keys(w).length) weights[String(vi)] = w;
  });
  return {
    positions, indices, bonePositions, boneSegments,
    weights, locked: [...(opts.locked || [])],
    selectedVertices: Array.isArray(opts.selectedVertices) ? [...opts.selectedVertices] : undefined,
  };
}

// Ghi dữ liệu thuần (kiểu module 28, vd kết quả blendWeightsBetweenBones /
// flattenLayers) trở lại attribute skinIndex/skinWeight của mesh.
// Mỗi vertex giữ tối đa 4 influence lớn nhất, normalize về tổng = 1.
// Trả {writtenVertices, droppedInfluences, maxSumError}.
export function applyWeightsDataToMesh(mesh, data, opts = {}) {
  if (!data || !Array.isArray(data.positions)) throw new Error('applyWeightsDataToMesh: data.positions bắt buộc.');
  const attrs = attributesOf(mesh);
  const pos = attrArray(attrs.position, 'position');
  const n = Math.floor(pos.length / 3);
  if (data.positions.length !== n) {
    throw new Error(`applyWeightsDataToMesh: data có ${data.positions.length} vertex, mesh có ${n}.`);
  }
  const names = boneNamesOf(mesh, opts);
  const maxInf = opts.maxInfluences ?? MAX_INFLUENCES_DEFAULT;
  const weights = new Array(n);
  let written = 0; let dropped = 0;
  for (let vi = 0; vi < n; vi++) {
    const w = data.weights?.[String(vi)] || {};
    const entries = Object.entries(w)
      .map(([bone, weight]) => [names.indexOf(bone), weight])
      .filter(([bi, weight]) => bi >= 0 && weight > 0)
      .sort((a, b) => b[1] - a[1]);
    if (entries.length > maxInf) dropped += entries.length - maxInf;
    const kept = entries.slice(0, maxInf);
    const sum = kept.reduce((s, [, weight]) => s + weight, 0);
    const indices = [0, 0, 0, 0];
    const wts = [0, 0, 0, 0];
    kept.forEach(([bi, weight], k) => {
      indices[k] = bi;
      wts[k] = sum > 1e-9 ? +(weight / sum).toFixed(6) : 0;
    });
    weights[vi] = { indices, weights: wts };
    if (kept.length) written += 1;
  }
  writeSkinWeights(mesh, weights);
  let maxSumError = 0;
  for (let vi = 0; vi < n; vi++) {
    const s = weights[vi].weights.reduce((a, b) => a + b, 0);
    if (s > 1e-9) maxSumError = Math.max(maxSumError, Math.abs(s - 1));
  }
  return { writtenVertices: written, droppedInfluences: dropped, maxSumError: +maxSumError.toFixed(6) };
}
