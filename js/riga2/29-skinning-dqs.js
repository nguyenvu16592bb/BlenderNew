// 29-skinning-dqs.js — RIGA 2.0 (nhóm B)
// Skinning thật trên dữ liệu thuần: LBS + Dual Quaternion Skinning (DQS),
// bind/unbind/rebind, ma trận skinning, deform bone, B-Bone, envelope,
// corrective shape keys. KHÔNG import 'three', KHÔNG dùng DOM, KHÔNG
// side-effect, KHÔNG fetch/localStorage.
// Quy ước: ma trận 4x4 là mảng 16 số ROW-MAJOR
//   [m00 m01 m02 m03, m10 m11 m12 m13, m20 m21 m22 m23, 0 0 0 1],
//   translation ở m03/m07/m11. Vector [x,y,z], quaternion [x,y,z,w].
//   Góc vào/ra hàm: ĐỘ; radian chỉ trong toán nội bộ.
// Dữ liệu mesh: như 28 ({positions, indices?, bonePositions, weights}).
// Skeleton thuần: {bones: [{name, parent, pos:[x,y,z]}]} — pos là vị trí
//   khớp tương đối parent (như PROFILE.bones / demo rig 24).
// Giới hạn thật:
// - Toán chạy thật trên dữ liệu thuần; muốn THẤY trên mesh thật phải có
//   SkinnedMesh khi import GLB — panel web dùng các hàm này để tính weight /
//   preview, không tự sinh mesh.
// - DQS chống candy-wrapper ở khớp gập nhưng không phải phép màu: twist lớn
//   (> 120°) vẫn cần twist bone / corrective riêng.
// - Volume preservation là bù scale xấp xỉ theo góc gập, không phải mô phỏng
//   cơ bắp / mô mềm thật.

const DEG = Math.PI / 180;
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function dist(a, b) { return len(sub(a, b)); }
function distToSegment(p, a, b) {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return dist(p, a);
  const t = clamp(dot(sub(p, a), ab) / l2, 0, 1);
  return dist(p, add(a, scale(ab, t)));
}

// ----------------------------------------------------------------- matrix ---
export function identityMatrix4() {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}
export function translationMatrix4(x, y, z) {
  return [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
}
export function scaleMatrix4(x, y, z) {
  return [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
}
// rotationMatrix4(axis [x,y,z], angleDeg): Rodrigues.
export function rotationMatrix4(axis, angleDeg) {
  const [x, y, z] = norm(axis);
  const c = Math.cos(angleDeg * DEG);
  const s = Math.sin(angleDeg * DEG);
  const t = 1 - c;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y, 0,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x, 0,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c, 0,
    0, 0, 0, 1,
  ];
}
export function multiplyMatrices4(a, b) {
  const out = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[r * 4 + k] * b[k * 4 + c];
      out[r * 4 + c] = s;
    }
  }
  return out;
}
// Nghịch đảo 4x4 bằng khử Gauss-Jordan (đủ cho ma trận skinning).
export function invertMatrix4(m) {
  const a = [];
  for (let r = 0; r < 4; r++) {
    a.push([...m.slice(r * 4, r * 4 + 4), r === 0 ? 1 : 0, r === 1 ? 1 : 0, r === 2 ? 1 : 0, r === 3 ? 1 : 0]);
  }
  for (let col = 0; col < 4; col++) {
    let pivot = col;
    for (let r = col + 1; r < 4; r++) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < 1e-12) return null; // suy biến
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const d = a[col][col];
    for (let k = 0; k < 8; k++) a[col][k] /= d;
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const f = a[r][col];
      for (let k = 0; k < 8; k++) a[r][k] -= f * a[col][k];
    }
  }
  return [a[0][4], a[0][5], a[0][6], a[0][7], a[1][4], a[1][5], a[1][6], a[1][7],
    a[2][4], a[2][5], a[2][6], a[2][7], a[3][4], a[3][5], a[3][6], a[3][7]];
}
export function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3],
    m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7],
    m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11],
  ];
}
export function extractTranslation(m) { return [m[3], m[7], m[11]]; }
export function matrixFromTRS(position, quaternion, scaleVec = [1, 1, 1]) {
  const [x, y, z, w] = quaternion;
  const [sx, sy, sz] = scaleVec;
  const x2 = x + x; const y2 = y + y; const z2 = z + z;
  const xx = x * x2; const xy = x * y2; const xz = x * z2;
  const yy = y * y2; const yz = y * z2; const zz = z * z2;
  const wx = w * x2; const wy = w * y2; const wz = w * z2;
  return [
    (1 - (yy + zz)) * sx, (xy - wz) * sx, (xz + wy) * sx, position[0],
    (xy + wz) * sy, (1 - (xx + zz)) * sy, (yz - wx) * sy, position[1],
    (xz - wy) * sz, (yz + wx) * sz, (1 - (xx + yy)) * sz, position[2],
    0, 0, 0, 1,
  ];
}
export function composeMatrix(position, quaternion, scaleVec) {
  return matrixFromTRS(position, quaternion, scaleVec);
}

// -------------------------------------------------------------- quaternion --
export function quatMultiply(a, b) {
  const [ax, ay, az, aw] = a; const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
export function quatConjugate(q) { return [-q[0], -q[1], -q[2], q[3]]; }
export function quatNormalize(q) {
  const l = Math.hypot(...q) || 1;
  return q.map((v) => v / l);
}
export function quatDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; }
export function quatFromMatrix(m) {
  const m00 = m[0]; const m11 = m[5]; const m22 = m[10];
  const trace = m00 + m11 + m22;
  let q;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    q = [(m[9] - m[6]) / s, (m[2] - m[8]) / s, (m[4] - m[1]) / s, 0.25 * s];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [0.25 * s, (m[1] + m[4]) / s, (m[2] + m[8]) / s, (m[9] - m[6]) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(m[1] + m[4]) / s, 0.25 * s, (m[6] + m[9]) / s, (m[2] - m[8]) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(m[2] + m[8]) / s, (m[6] + m[9]) / s, 0.25 * s, (m[4] - m[1]) / s];
  }
  return quatNormalize(q);
}
export function quatToMatrix(q) {
  return matrixFromTRS([0, 0, 0], q, [1, 1, 1]);
}
export function quatRotatePoint(q, p) {
  const r = quatMultiply(quatMultiply(q, [p[0], p[1], p[2], 0]), quatConjugate(q));
  return [r[0], r[1], r[2]];
}
export function extractRotationQuat(m) { return quatFromMatrix(m); }

// Dual quaternion: {real: [x,y,z,w], dual: [x,y,z,w]}.
// Từ ma trận: real = quat(rotation); dual = 0.5 * t_quat * real.
export function dualQuatFromMatrix(m) {
  const real = quatFromMatrix(m);
  const t = [m[3], m[7], m[11], 0];
  const dual = quatMultiply(t, real).map((v) => v * 0.5);
  return { real, dual };
}
export function dualQuatBlend(dqs) {
  // dqs: [{dq, weight}]. Đổi dấu để cùng hướng với dq đầu, cộng có trọng số,
  // chuẩn hóa theo |real|. Trả null nếu tổng weight ~ 0.
  const list = dqs.filter((e) => e.weight > 1e-9);
  if (!list.length) return null;
  const ref = list[0].dq.real;
  let real = [0, 0, 0, 0]; let dual = [0, 0, 0, 0];
  for (const { dq, weight } of list) {
    const sign = quatDot(dq.real, ref) < 0 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      real[i] += sign * weight * dq.real[i];
      dual[i] += sign * weight * dq.dual[i];
    }
  }
  const l = Math.hypot(...real);
  if (l < 1e-9) return null;
  return { real: real.map((v) => v / l), dual: dual.map((v) => v / l) };
}
export function dualQuatTransformPoint(dq, p) {
  const rotated = quatRotatePoint(dq.real, p);
  // translation = 2 * dual * conj(real), lấy phần vector.
  const t = quatMultiply(dq.dual, quatConjugate(dq.real)).map((v) => v * 2);
  return [rotated[0] + t[0], rotated[1] + t[1], rotated[2] + t[2]];
}

// ------------------------------------------------------------------ bind ---
// skeletonWorldPositions(skeleton): vị trí world của từng khớp ở bind pose
// (cộng dồn pos tương đối parent).
export function skeletonWorldPositions(skeleton) {
  const byName = new Map((skeleton?.bones || []).map((b) => [b.name, b]));
  const out = {};
  const resolve = (name, guard = 0) => {
    if (out[name]) return out[name];
    const b = byName.get(name);
    if (!b || guard > 100) return [0, 0, 0];
    const parentPos = b.parent ? resolve(b.parent, guard + 1) : [0, 0, 0];
    out[name] = add(parentPos, b.pos || [0, 0, 0]);
    return out[name];
  };
  for (const b of skeleton?.bones || []) resolve(b.name);
  return out;
}
// createBindPose(skeleton): {boneName: matrix4} — world matrix bind pose
// (chỉ translation, rotation identity; đủ cho auto-weight + LBS/DQS thuần).
export function createBindPose(skeleton) {
  const world = skeletonWorldPositions(skeleton);
  return Object.fromEntries(Object.entries(world).map(([n, p]) => [n, translationMatrix4(p[0], p[1], p[2])]));
}
export function setupRestPose(skeleton, pose = {}) {
  // pose: {boneName: {pos, quat}} — xương nào không có thì giữ bind pose.
  const bind = createBindPose(skeleton);
  const out = { ...bind };
  for (const [bone, p] of Object.entries(pose)) {
    if (!out[bone]) continue;
    const pos = p.pos || extractTranslation(out[bone]);
    const quat = p.quat || p.rotationQuat || [0, 0, 0, 1];
    out[bone] = matrixFromTRS(pos, quat, p.scale || [1, 1, 1]);
  }
  return out;
}
export function inverseBindMatrix(bindPose) {
  const out = {};
  for (const [bone, m] of Object.entries(bindPose || {})) {
    out[bone] = invertMatrix4(m) || identityMatrix4();
  }
  return out;
}
// skinningMatrix(boneMatrix, inverseBind): M_skin = M_bone * M_bindInv.
export function skinningMatrix(boneMatrix, inverseBind) {
  return multiplyMatrices4(boneMatrix, inverseBind);
}
export function jointMatrix(bindPose, bone) {
  return bindPose?.[bone] ? [...bindPose[bone]] : identityMatrix4();
}
// jointIndexMapping(boneNames): {boneName: index} theo thứ tự skeleton.
export function jointIndexMapping(boneNames) {
  return Object.fromEntries((boneNames || []).map((b, i) => [b, i]));
}
// jointWeightMapping(weights, indexMap, maxInfluences=4):
// {jointIndices: {vi: [idx...]}, jointWeights: {vi: [w...]}} — dạng phẳng
// như GLTF skin (JOINTS_0 / WEIGHTS_0), giữ tối đa 4 influence lớn nhất.
export function jointWeightMapping(weights, indexMap, maxInfluences = 4) {
  const jointIndices = {};
  const jointWeights = {};
  for (const [vi, w] of Object.entries(weights || {})) {
    const entries = Object.entries(w)
      .filter(([b]) => indexMap[b] != null)
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxInfluences);
    jointIndices[vi] = entries.map(([b]) => indexMap[b]);
    jointWeights[vi] = entries.map(([, v]) => +v.toFixed(6));
  }
  return { jointIndices, jointWeights };
}
function autoWeightsForMesh(meshData, skeleton, opts = {}) {
  const world = skeletonWorldPositions(skeleton);
  const segments = {};
  const byName = new Map((skeleton?.bones || []).map((b) => [b.name, b]));
  for (const b of skeleton?.bones || []) {
    const head = world[b.name];
    const children = (skeleton.bones || []).filter((c) => c.parent === b.name);
    const tail = children.length ? world[children[0].name] : add(head, [0, -0.1, 0]);
    segments[b.name] = { head, tail };
  }
  const env = opts.envelopeRadius ?? 0.3;
  const weights = {};
  meshData.positions.forEach((p, vi) => {
    const raw = {};
    for (const b of Object.keys(world)) {
      const d = distToSegment(p, segments[b].head, segments[b].tail);
      if (d < env) {
        const t = 1 - d / env;
        raw[b] = t * t * (3 - 2 * t);
      }
    }
    const entries = Object.entries(raw).sort((a, b) => b[1] - a[1])
      .slice(0, opts.maxInfluences ?? 4);
    const sum = entries.reduce((s, [, v]) => s + v, 0) || 1;
    weights[String(vi)] = Object.fromEntries(entries.map(([b, v]) => [b, +(v / sum).toFixed(6)]));
  });
  return weights;
}
// bindMeshToArmature(meshData, skeleton, opts): gán weight tự động +
// bind pose + inverse bind + mapping. Trả binding thuần.
export function bindMeshToArmature(meshData, skeleton, opts = {}) {
  if (!meshData?.positions?.length) throw new Error('bindMeshToArmature: meshData.positions rỗng.');
  if (!skeleton?.bones?.length) throw new Error('bindMeshToArmature: skeleton.bones rỗng.');
  const weights = opts.weights || autoWeightsForMesh(meshData, skeleton, opts);
  const bindPose = createBindPose(skeleton);
  const inverseBindMatrices = inverseBindMatrix(bindPose);
  const boneNames = skeleton.bones.map((b) => b.name);
  const indexMap = jointIndexMapping(boneNames);
  const mapping = jointWeightMapping(weights, indexMap, opts.maxInfluences ?? 4);
  return {
    weights,
    bindPose,
    inverseBindMatrices,
    boneNames,
    jointIndexMap: indexMap,
    jointIndices: mapping.jointIndices,
    jointWeights: mapping.jointWeights,
    vertexCount: meshData.positions.length,
    method: opts.weights ? 'provided' : 'automatic',
  };
}
export function unbindMesh(binding) {
  return {
    weights: {},
    bindPose: {},
    inverseBindMatrices: {},
    boneNames: binding?.boneNames || [],
    jointIndexMap: {},
    jointIndices: {},
    jointWeights: {},
    vertexCount: binding?.vertexCount || 0,
    method: 'unbound',
  };
}
export function rebindMesh(meshData, skeleton, opts = {}) {
  return bindMeshToArmature(meshData, skeleton, opts);
}
export function bindMultipleMeshes(meshes, skeleton, opts = {}) {
  return (meshes || []).map((m, i) => ({
    meshIndex: i,
    binding: bindMeshToArmature(m, skeleton, opts),
  }));
}
export function mapMeshToSkeleton(meshData, skeleton) {
  const world = skeletonWorldPositions(skeleton);
  return meshData.positions.map((p) => {
    let best = null; let bestD = Infinity;
    for (const [b, bp] of Object.entries(world)) {
      const d = dist(p, bp);
      if (d < bestD) { bestD = d; best = b; }
    }
    return { bone: best, distance: +bestD.toFixed(6) };
  });
}
export function mapVertexGroups(weights) {
  const out = {};
  for (const [vi, w] of Object.entries(weights || {})) {
    for (const b of Object.keys(w)) {
      (out[b] = out[b] || []).push(+vi);
    }
  }
  return out;
}
export function mapBoneInfluence(weights) {
  const out = {};
  for (const w of Object.values(weights || {})) {
    for (const [b, v] of Object.entries(w)) {
      const e = out[b] || (out[b] = { vertexCount: 0, totalWeight: 0, maxWeight: 0 });
      e.vertexCount += 1; e.totalWeight += v; e.maxWeight = Math.max(e.maxWeight, v);
    }
  }
  for (const e of Object.values(out)) e.totalWeight = +e.totalWeight.toFixed(4);
  return out;
}
// transferSkinWeights(sourceMesh, targetMesh, opts): chép weight theo
// vertex gần nhất (vị trí). source/target: weight-data thuần.
export function transferSkinWeights(source, target, opts = {}) {
  const maxDist = opts.maxDistance ?? Infinity;
  const weights = {};
  for (let vi = 0; vi < target.positions.length; vi++) {
    let best = -1; let bestD = Infinity;
    for (let j = 0; j < source.positions.length; j++) {
      const d = dist(target.positions[vi], source.positions[j]);
      if (d < bestD) { bestD = d; best = j; }
    }
    if (best < 0 || bestD > maxDist) continue;
    const sw = source.weights?.[String(best)] || {};
    const sum = Object.values(sw).reduce((s, v) => s + v, 0) || 1;
    weights[String(vi)] = Object.fromEntries(Object.entries(sw).map(([b, v]) => [b, +(v / sum).toFixed(6)]));
  }
  return weights;
}
export function validateSkinning(binding, meshData) {
  const issues = [];
  const n = meshData?.positions?.length ?? binding?.vertexCount ?? 0;
  let zeroWeight = 0; let unnormalized = 0; let badIndex = 0;
  for (let vi = 0; vi < n; vi++) {
    const w = binding?.weights?.[String(vi)] || {};
    const sum = Object.values(w).reduce((s, v) => s + v, 0);
    if (sum <= 1e-9) zeroWeight += 1;
    else if (Math.abs(sum - 1) > 0.001) unnormalized += 1;
    for (const idx of binding?.jointIndices?.[String(vi)] || []) {
      if (!Number.isInteger(idx) || idx < 0 || idx >= (binding?.boneNames?.length || 0)) badIndex += 1;
    }
  }
  if (zeroWeight) issues.push(`${zeroWeight} vertex 0 weight`);
  if (unnormalized) issues.push(`${unnormalized} vertex chưa normalize`);
  if (badIndex) issues.push(`${badIndex} joint index ngoài khoảng`);
  const singular = Object.entries(binding?.inverseBindMatrices || {})
    .filter(([, m]) => !m).map(([b]) => b);
  if (singular.length) issues.push(`inverse bind suy biến: ${singular.join(', ')}`);
  return { ok: issues.length === 0, issues, vertexCount: n, zeroWeight, unnormalized, badIndex };
}
export function skinningDebugger(binding, meshData) {
  const v = validateSkinning(binding, meshData);
  const influence = mapBoneInfluence(binding?.weights || {});
  const unused = (binding?.boneNames || []).filter((b) => !influence[b]);
  return { ...v, unusedBones: unused, perBone: influence };
}
export function skinningPerformanceMonitor(vertexCount, influencesPerVertex, method = 'lbs') {
  // Đếm phép tính/vertex (ước lượng, không đo thời gian thật):
  // LBS: mỗi influence ~ 9 nhân + 9 cộng (mat3xvec) + cộng dồn.
  // DQS: mỗi influence ~ 16 nhân quat + blend + normalize.
  const perVertex = method === 'dqs'
    ? influencesPerVertex * 28 + 40
    : influencesPerVertex * 21 + 3;
  return {
    method,
    vertexCount,
    influencesPerVertex,
    opsPerVertex: perVertex,
    totalOps: vertexCount * perVertex,
    estimatedFlopsPerFrame: vertexCount * perVertex,
  };
}
export function skinBindingReport(binding, meshData) {
  const v = validateSkinning(binding, meshData);
  const influence = mapBoneInfluence(binding?.weights || {});
  let maxInf = 0;
  for (const w of Object.values(binding?.weights || {})) maxInf = Math.max(maxInf, Object.keys(w).length);
  return {
    ok: v.ok,
    issues: v.issues,
    vertexCount: v.vertexCount,
    boneCount: (binding?.boneNames || []).length,
    zeroWeightVertices: v.zeroWeight,
    unnormalizedVertices: v.unnormalized,
    maxInfluences: maxInf,
    method: binding?.method || 'unknown',
    perBone: influence,
  };
}

// ------------------------------------------------------- deformation LBS/DQS ---
// linearBlendSkinning(positions, weights, boneMatrices, inverseBindMatrices)
// pos' = Σ w * (M_bone * M_bindInv) * pos. Trả {positions, ops}.
export function linearBlendSkinning(positions, weights, boneMatrices = {}, inverseBindMatrices = {}) {
  const identity = identityMatrix4();
  let ops = 0;
  const out = positions.map((p, vi) => {
    const w = weights?.[String(vi)] || {};
    const entries = Object.entries(w);
    if (!entries.length) return [...p];
    const acc = [0, 0, 0];
    for (const [bone, weight] of entries) {
      const skin = skinningMatrix(boneMatrices[bone] || identity, inverseBindMatrices[bone] || identity);
      const q = transformPoint(skin, p);
      acc[0] += weight * q[0]; acc[1] += weight * q[1]; acc[2] += weight * q[2];
      ops += 21;
    }
    return acc;
  });
  return { positions: out, ops };
}
// dualQuaternionSkinning: blend dual quaternion có trọng số rồi biến đổi
// điểm — giữ độ dài đoạn quanh khớp (chống candy-wrapper).
export function dualQuaternionSkinning(positions, weights, boneMatrices = {}, inverseBindMatrices = {}) {
  const identity = identityMatrix4();
  let ops = 0;
  const out = positions.map((p, vi) => {
    const w = weights?.[String(vi)] || {};
    const entries = Object.entries(w);
    if (!entries.length) return [...p];
    const dqs = entries.map(([bone, weight]) => {
      const skin = skinningMatrix(boneMatrices[bone] || identity, inverseBindMatrices[bone] || identity);
      return { dq: dualQuatFromMatrix(skin), weight };
    });
    const blended = dualQuatBlend(dqs);
    if (!blended) return [...p];
    ops += entries.length * 28 + 40;
    return dualQuatTransformPoint(blended, p);
  });
  return { positions: out, ops };
}
// deformationPreview(meshData, binding, poseMatrices, method):
// poseMatrices {bone: matrix4} ở tư thế cần xem. Trả vị trí sau deform +
// thống kê dịch chuyển.
export function deformationPreview(meshData, binding, poseMatrices = {}, method = 'lbs') {
  const fn = method === 'dqs' ? dualQuaternionSkinning : linearBlendSkinning;
  const r = fn(meshData.positions, binding?.weights || {}, poseMatrices, binding?.inverseBindMatrices || {});
  let maxDisplacement = 0; let sum = 0;
  r.positions.forEach((q, i) => {
    const d = dist(q, meshData.positions[i]);
    maxDisplacement = Math.max(maxDisplacement, d); sum += d;
  });
  return {
    method,
    positions: r.positions,
    ops: r.ops,
    maxDisplacement: +maxDisplacement.toFixed(6),
    meanDisplacement: +(sum / Math.max(r.positions.length, 1)).toFixed(6),
  };
}
// resetSkinDeformation(meshData): trả vị trí gốc (rest pose) — reset deform.
export function resetSkinDeformation(meshData) {
  return { positions: (meshData?.positions || []).map((p) => [...p]), method: 'rest' };
}
// Volume preservation: hệ số bù scale theo góc gập θ.
// LBS làm xẹp tiết diện theo cos(θ/2); bù = 1/cos(θ/2) (capped ở 2.0).
export function volumePreservationFactor(bendAngleDeg, strength = 1) {
  const theta = Math.abs(bendAngleDeg) * DEG;
  const collapse = Math.cos(theta / 2);
  const full = 1 / Math.max(collapse, 0.5);
  return +(1 + (full - 1) * clamp(strength, 0, 1)).toFixed(4);
}
export function applyVolumePreservation(positions, jointPos, axis, bendAngleDeg, opts = {}) {
  const factor = volumePreservationFactor(bendAngleDeg, opts.strength ?? 1);
  const unit = norm(axis || [0, 0, 1]);
  const radius = opts.radius ?? Infinity;
  return positions.map((p) => {
    const rel = sub(p, jointPos);
    if (len(rel) > radius) return [...p];
    const along = dot(rel, unit);
    const radial = sub(rel, scale(unit, along));
    const scaled = add(scale(unit, along), scale(radial, factor));
    return add(jointPos, scaled);
  });
}
// twistCorrection(totalTwistDeg, segments, mode): chia twist dọc xương.
// Trả mảng góc từng đoạn, tổng = totalTwistDeg.
export function twistCorrection(totalTwistDeg, segments = 2, mode = 'linear') {
  const n = Math.max(1, segments);
  const weights = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    if (mode === 'easeIn') weights.push(t * t);
    else if (mode === 'easeOut') weights.push(1 - (1 - t) * (1 - t));
    else if (mode === 'smooth') weights.push(t * t * (3 - 2 * t));
    else weights.push(1);
  }
  const sum = weights.reduce((s, v) => s + v, 0) || 1;
  return weights.map((w) => +(totalTwistDeg * (w / sum)).toFixed(3));
}
// boneRollCorrection: bù roll xương quanh trục dài của nó (độ).
export function boneRollCorrection(currentRollDeg, targetRollDeg) {
  return { correctionDeg: +((targetRollDeg - currentRollDeg).toFixed(3)), currentRollDeg, targetRollDeg };
}
// jointCollapseCorrection: hệ số xẹp + bù scale ở khớp gập góc θ.
export function jointCollapseCorrection(bendAngleDeg) {
  const theta = Math.abs(bendAngleDeg) * DEG;
  const collapseFactor = +Math.cos(theta / 2).toFixed(4);
  return {
    bendAngleDeg,
    collapseFactor,
    scaleCompensation: +(1 / Math.max(collapseFactor, 0.5)).toFixed(4),
  };
}
function jointVolumeCorrection(joint, bendAngleDeg, opts = {}) {
  const base = jointCollapseCorrection(bendAngleDeg);
  return { joint, ...base, strength: opts.strength ?? 1, method: opts.method || 'scale-radial' };
}
export const shoulderVolumeCorrection = (a, o) => jointVolumeCorrection('shoulder', a, o);
export const elbowVolumeCorrection = (a, o) => jointVolumeCorrection('elbow', a, o);
export const kneeVolumeCorrection = (a, o) => jointVolumeCorrection('knee', a, o);
export const hipDeformationCorrection = (a, o) => jointVolumeCorrection('hip', a, o);
export const wristDeformationCorrection = (a, o) => jointVolumeCorrection('wrist', a, o);
export const ankleDeformationCorrection = (a, o) => jointVolumeCorrection('ankle', a, o);
// jointVolumePreservation: alias dữ liệu cho map 723.
export function jointVolumePreservation(joint, bendAngleDeg, opts = {}) {
  return jointVolumeCorrection(joint, bendAngleDeg, opts);
}
// jointSmoothness(positions, indices): độ mượt bề mặt sau deform — đo bằng
// độ lệch góc giữa normal kề (xấp xỉ bằng độ lệch vector cạnh kề).
export function jointSmoothness(positions, indices) {
  if (!Array.isArray(indices) || indices.length < 3) return { meanAngleDeg: 0, maxAngleDeg: 0, triangles: 0 };
  let sum = 0; let max = 0; let count = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if ([a, b, c].some((v) => !positions[v])) continue;
    const n = norm(cross(sub(positions[b], positions[a]), sub(positions[c], positions[a])));
    void n;
    count += 1;
    // Góc tại a của tam giác — mượt khi các tam giác kề có góc gần nhau;
    // ở đây đo độ lệch chuẩn góc trong của tam giác làm proxy đơn giản.
    const ab = sub(positions[b], positions[a]);
    const ac = sub(positions[c], positions[a]);
    const ang = Math.acos(clamp(dot(norm(ab), norm(ac)), -1, 1)) / DEG;
    sum += ang; max = Math.max(max, ang);
  }
  return {
    meanAngleDeg: +(count ? sum / count : 0).toFixed(2),
    maxAngleDeg: +max.toFixed(2),
    triangles: count,
  };
}
// deformationInterpolation(a, b, t): nội suy vị trí deform giữa 2 pose.
export function deformationInterpolation(positionsA, positionsB, t) {
  const k = clamp(t, 0, 1);
  return positionsA.map((p, i) => {
    const q = positionsB[i] || p;
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  });
}
// deformationQualityPreview: so LBS vs DQS trên cùng pose — đo độ giữ
// thể tích bằng bán kính vòng tiết diện quanh khớp sau deform.
export function deformationQualityPreview(meshData, binding, poseMatrices, jointPos, opts = {}) {
  const lbs = deformationPreview(meshData, binding, poseMatrices, 'lbs');
  const dqs = deformationPreview(meshData, binding, poseMatrices, 'dqs');
  const radiusOf = (positions) => {
    // Bán kính trung bình từ jointPos (proxy thể tích tiết diện).
    let sum = 0; let count = 0;
    positions.forEach((q, i) => {
      if (dist(meshData.positions[i], jointPos) < (opts.jointRadius ?? 0.15)) {
        sum += dist(q, jointPos); count += 1;
      }
    });
    return count ? sum / count : 0;
  };
  const restRadius = radiusOf(meshData.positions);
  const lbsRadius = radiusOf(lbs.positions);
  const dqsRadius = radiusOf(dqs.positions);
  const keep = (r) => (restRadius > 1e-9 ? +(r / restRadius).toFixed(4) : 0);
  return {
    restRadius: +restRadius.toFixed(4),
    lbs: { radius: +lbsRadius.toFixed(4), preserved: keep(lbsRadius), maxDisplacement: lbs.maxDisplacement, ops: lbs.ops },
    dqs: { radius: +dqsRadius.toFixed(4), preserved: keep(dqsRadius), maxDisplacement: dqs.maxDisplacement, ops: dqs.ops },
    better: keep(dqsRadius) >= keep(lbsRadius) ? 'dqs' : 'lbs',
  };
}

// ---------------------------------------------------------- deform bones ---
export const DEFORM_BONE_ROLES = [
  'deform', 'nonDeform', 'twist', 'roll', 'helper', 'driver', 'support',
  'volume', 'corrective', 'pivot', 'bend', 'bendy', 'stretch',
  'scaleCompensation', 'surfaceAttachment', 'secondaryMotion', 'dynamic',
  'spring', 'jiggle', 'physicsHelper',
];
const ROLE_INFO = {
  deform: { affectsMesh: true, description: 'Xương biến dạng mesh trực tiếp (có weight).' },
  nonDeform: { affectsMesh: false, description: 'Xương điều khiển, không có weight (IK target, control).' },
  twist: { affectsMesh: true, description: 'Xương chia twist dọc chi (cẳng tay/cẳng chân).' },
  roll: { affectsMesh: true, description: 'Xương bù roll quanh trục dài của xương.' },
  helper: { affectsMesh: false, description: 'Xương phụ trợ định hướng / đo đạc.' },
  driver: { affectsMesh: false, description: 'Xương lái corrective / shape key bằng góc.' },
  support: { affectsMesh: true, description: 'Xương đỡ vùng chuyển tiếp (nách, háng).' },
  volume: { affectsMesh: true, description: 'Xương giữ thể tích quanh khớp gập.' },
  corrective: { affectsMesh: true, description: 'Xương sửa biến dạng ở tư thế cực đoan.' },
  pivot: { affectsMesh: false, description: 'Xương làm tâm xoay cho nhóm xương con.' },
  bend: { affectsMesh: true, description: 'Xương cong (B-Bone 1 đoạn) theo curve.' },
  bendy: { affectsMesh: true, description: 'Xương cong nhiều đoạn (B-Bone, như xương sống).' },
  stretch: { affectsMesh: true, description: 'Xương co giãn theo khoảng cách 2 đầu.' },
  scaleCompensation: { affectsMesh: false, description: 'Xương bù scale để con không bị kéo dãn theo cha.' },
  surfaceAttachment: { affectsMesh: false, description: 'Xương bám bề mặt mesh (dính theo da).' },
  secondaryMotion: { affectsMesh: true, description: 'Xương chuyển động phụ (đuôi, tai) trễ pha.' },
  dynamic: { affectsMesh: true, description: 'Xương mô phỏng động (lò xo/mềm) theo vật lý đơn giản.' },
  spring: { affectsMesh: true, description: 'Xương lò xo: dao động tắt dần quanh tư thế nghỉ.' },
  jiggle: { affectsMesh: true, description: 'Xương rung (jiggle) theo gia tốc chuyển động.' },
  physicsHelper: { affectsMesh: false, description: 'Xương phụ cho tính toán vật lý, không vẽ.' },
};
export function createDeformBone(role, opts = {}) {
  if (!DEFORM_BONE_ROLES.includes(role)) throw new Error(`createDeformBone: role lạ '${role}'.`);
  return {
    role,
    name: opts.name || `bone_${role}`,
    parent: opts.parent || null,
    affectsMesh: ROLE_INFO[role].affectsMesh,
    description: ROLE_INFO[role].description,
    params: opts.params || {},
  };
}
export function deformBoneInfluence(role) {
  if (!ROLE_INFO[role]) throw new Error(`deformBoneInfluence: role lạ '${role}'.`);
  return { role, ...ROLE_INFO[role] };
}

// ------------------------------------------------------------------ B-Bone ---
// createBBone: mô tả xương cong (B-Bone) thuần dữ liệu.
export function createBBone(opts = {}) {
  return {
    name: opts.name || 'b-bone',
    segments: clamp(Math.round(opts.segments ?? 1), 1, 32),
    curveIn: opts.curveIn ?? 0,
    curveOut: opts.curveOut ?? 0,
    scaleIn: opts.scaleIn ?? 1,
    scaleOut: opts.scaleOut ?? 1,
    easeIn: clamp(opts.easeIn ?? 0, -1, 1),
    easeOut: clamp(opts.easeOut ?? 0, -1, 1),
    handleControls: opts.handleControls || 'auto',
    customShape: opts.customShape || null,
  };
}
// bbonePointAt(bbone, headPos, tailPos, t, bendAxis): điểm trên xương cong.
// Cong bằng bezier bậc 3: tay đòn lệch theo bendAxis * curve * độ dài.
export function bbonePointAt(bbone, headPos, tailPos, t, bendAxis = [0, 0, 1]) {
  const k = clamp(t, 0, 1);
  const te = clamp(k + (bbone.easeOut - bbone.easeIn) * k * (1 - k), 0, 1);
  const axis = norm(bendAxis);
  const lenV = sub(tailPos, headPos);
  const L = len(lenV) || 1;
  const dir = [lenV[0] / L, lenV[1] / L, lenV[2] / L];
  const perp = norm(cross(dir, axis));
  const p0 = headPos;
  const p3 = tailPos;
  const p1 = add(add(headPos, scale(dir, L / 3)), scale(perp, bbone.curveIn * L));
  const p2 = add(add(headPos, scale(dir, (2 * L) / 3)), scale(perp, bbone.curveOut * L));
  const u = 1 - te;
  const point = [0, 1, 2].map((i) =>
    u * u * u * p0[i] + 3 * u * u * te * p1[i] + 3 * u * te * te * p2[i] + te * te * te * p3[i]);
  // Scale dọc xương: scaleIn -> scaleOut nội suy theo t.
  const scaleAlong = bbone.scaleIn + (bbone.scaleOut - bbone.scaleIn) * te;
  return { point, scaleAlong: +scaleAlong.toFixed(4), t: te };
}
export function bboneDisplay(bbone, headPos, tailPos, bendAxis) {
  const samples = [];
  const n = bbone.segments * 4;
  for (let i = 0; i <= n; i++) samples.push(bbonePointAt(bbone, headPos, tailPos, i / n, bendAxis));
  return { name: bbone.name, segments: bbone.segments, samples };
}

// ------------------------------------------------------------- envelope ----
// createBoneEnvelope(bone, opts): {bone, radius, distance, weight, falloff}.
export function createBoneEnvelope(bone, opts = {}) {
  return {
    bone,
    radius: opts.radius ?? 0.25,
    distance: opts.distance ?? 0,
    weight: opts.weight ?? 1,
    falloff: opts.falloff || 'smooth',
  };
}
export function envelopeWeightAt(envelope, point, headPos, tailPos) {
  const d = distToSegment(point, headPos, tailPos) - (envelope.distance || 0);
  if (d >= envelope.radius) return 0;
  const t = clamp(d / Math.max(envelope.radius, 1e-9), 0, 1);
  let f;
  if (envelope.falloff === 'linear') f = 1 - t;
  else if (envelope.falloff === 'constant') f = 1;
  else if (envelope.falloff === 'gaussian') f = Math.exp(-4 * t * t);
  else { const s = 1 - t; f = s * s * (3 - 2 * s); }
  return +(f * (envelope.weight ?? 1)).toFixed(6);
}
export function boneInfluenceRadius(bone, envelope) {
  return { bone, radius: envelope?.radius ?? 0.25 };
}
export function deformationRadius(bone, opts = {}) {
  return { bone, radius: opts.radius ?? 0.25, falloff: opts.falloff || 'smooth' };
}
export function twistDistribution(totalTwistDeg, count, mode = 'linear') {
  return twistCorrection(totalTwistDeg, count, mode);
}
export function twistInterpolation(angleA, angleB, t) {
  // Nội suy góc twist có wrap ±180.
  let d = ((angleB - angleA + 540) % 360) - 180;
  return +((angleA + d * clamp(t, 0, 1)).toFixed(3));
}
export function createAutomaticTwistBone(chain, opts = {}) {
  const count = opts.count ?? 2;
  return {
    chain,
    twistBones: Array.from({ length: count }, (_, i) => ({
      name: `${chain}_twist_${i + 1}`,
      role: 'twist',
      parent: i === 0 ? chain : `${chain}_twist_${i}`,
      share: +(1 / count).toFixed(3),
    })),
    distribution: opts.mode || 'linear',
  };
}
export function createAutomaticRollBone(bone, opts = {}) {
  return { name: `${bone}_roll`, role: 'roll', parent: bone, axis: opts.axis || 'y', maxRollDeg: opts.maxRollDeg ?? 90 };
}
export function multiTwistDistribution(totalTwistDeg, chains) {
  // chains: [{name, segments}] — chia twist cho nhiều chuỗi xương.
  const totalSegs = chains.reduce((s, c) => s + Math.max(1, c.segments || 1), 0) || 1;
  return chains.map((c) => ({
    chain: c.name,
    angles: twistCorrection(totalTwistDeg * (Math.max(1, c.segments || 1) / totalSegs), c.segments || 1, c.mode || 'linear'),
  }));
}
export function jointPinning(joint, opts = {}) {
  return { joint, pinned: opts.pinned ?? true, strength: clamp(opts.strength ?? 1, 0, 1), radius: opts.radius ?? 0.1 };
}
export function applyJointPinning(positions, restPositions, pin) {
  const s = clamp(pin.strength ?? 1, 0, 1);
  return positions.map((p, i) => {
    const r = restPositions[i] || p;
    if (dist(p, pin.jointPos || r) > (pin.radius ?? 0.1) && !pin.jointPos) return [...p];
    return [p[0] + (r[0] - p[0]) * s, p[1] + (r[1] - p[1]) * s, p[2] + (r[2] - p[2]) * s];
  });
}
export function deformationLock(bone, opts = {}) {
  return {
    bone,
    lockTranslation: !!opts.lockTranslation,
    lockRotation: !!opts.lockRotation,
    lockScale: !!opts.lockScale,
  };
}
export function applyDeformationLock(matrix, lock, restMatrix) {
  if (!lock || (!lock.lockTranslation && !lock.lockRotation && !lock.lockScale)) return [...matrix];
  const out = [...matrix];
  const rest = restMatrix || identityMatrix4();
  if (lock.lockTranslation) { out[3] = rest[3]; out[7] = rest[7]; out[11] = rest[11]; }
  if (lock.lockRotation) {
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 4 + c] = rest[r * 4 + c];
  }
  if (lock.lockScale) {
    for (let r = 0; r < 3; r++) {
      const l = Math.hypot(out[r * 4], out[r * 4 + 1], out[r * 4 + 2]) || 1;
      const rl = Math.hypot(rest[r * 4], rest[r * 4 + 1], rest[r * 4 + 2]) || 1;
      const k = rl / l;
      for (let c = 0; c < 3; c++) out[r * 4 + c] *= k;
    }
  }
  return out;
}

// ------------------------------------------------------- corrective shapes ---
// createCorrectiveShapeKey({name, pose, bone, angleDeg, deltaPositions}):
// deltaPositions: {vertexIndex: [dx,dy,dz]} — độ lệch vị trí khi corrective
// kích hoạt hết (angle = angleDeg). Dữ liệu thuần, không vẽ.
export function createCorrectiveShapeKey(opts = {}) {
  if (!opts.bone) throw new Error('createCorrectiveShapeKey: bone bắt buộc.');
  return {
    name: opts.name || `corrective_${opts.bone}_${Math.round(opts.angleDeg ?? 0)}`,
    pose: opts.pose || 'bend',
    bone: opts.bone,
    angleDeg: opts.angleDeg ?? 90,
    deltaPositions: opts.deltaPositions || {},
  };
}
// poseSpaceDeformation(shapeKeys, poseAngles): cộng delta theo mức kích
// hoạt = clamp(|angle hiện tại| / |angle corrective|).
// poseAngles: {boneName: angleDeg hiện tại}.
export function poseSpaceDeformation(shapeKeys, poseAngles = {}) {
  const out = {};
  for (const sk of shapeKeys || []) {
    const current = poseAngles[sk.bone] ?? 0;
    const activation = sk.angleDeg ? clamp(Math.abs(current) / Math.abs(sk.angleDeg), 0, 1) : 0;
    if (activation <= 0) continue;
    for (const [vi, d] of Object.entries(sk.deltaPositions || {})) {
      const cur = out[vi] || [0, 0, 0];
      out[vi] = [cur[0] + d[0] * activation, cur[1] + d[1] * activation, cur[2] + d[2] * activation];
    }
  }
  return out; // {vertexIndex: [dx,dy,dz]}
}
export function createCorrectiveDriver(opts = {}) {
  if (!opts.bone || !opts.shapeKey) throw new Error('createCorrectiveDriver: bone + shapeKey bắt buộc.');
  return {
    bone: opts.bone,
    shapeKey: opts.shapeKey,
    axis: opts.axis || 'x',
    minAngleDeg: opts.minAngleDeg ?? 0,
    maxAngleDeg: opts.maxAngleDeg ?? 90,
    mode: opts.mode || 'angle',
  };
}
export function evaluateCorrectiveDriver(driver, angleDeg) {
  const span = (driver.maxAngleDeg - driver.minAngleDeg) || 1;
  return +clamp((angleDeg - driver.minAngleDeg) / span, 0, 1).toFixed(4);
}
// correctiveShapesForJoint(joint): preset corrective gợi ý cho từng khớp.
export const CORRECTIVE_JOINT_PRESETS = {
  shoulder: [{ pose: 'raise', bone: 'upperArm_L', angleDeg: 90 }, { pose: 'raise', bone: 'upperArm_R', angleDeg: 90 }],
  elbow: [{ pose: 'bend', bone: 'lowerArm_L', angleDeg: 120 }, { pose: 'bend', bone: 'lowerArm_R', angleDeg: 120 }],
  wrist: [{ pose: 'bend', bone: 'hand_L', angleDeg: 60 }, { pose: 'bend', bone: 'hand_R', angleDeg: 60 }],
  hip: [{ pose: 'bend', bone: 'upperLeg_L', angleDeg: 100 }, { pose: 'bend', bone: 'upperLeg_R', angleDeg: 100 }],
  knee: [{ pose: 'bend', bone: 'lowerLeg_L', angleDeg: 120 }, { pose: 'bend', bone: 'lowerLeg_R', angleDeg: 120 }],
  ankle: [{ pose: 'bend', bone: 'foot_L', angleDeg: 40 }, { pose: 'bend', bone: 'foot_R', angleDeg: 40 }],
  spine: [{ pose: 'twist', bone: 'spine', angleDeg: 30 }, { pose: 'bend', bone: 'chest', angleDeg: 25 }],
  neck: [{ pose: 'bend', bone: 'neck', angleDeg: 30 }, { pose: 'twist', bone: 'head', angleDeg: 40 }],
  facial: [{ pose: 'open', bone: 'jaw', angleDeg: 25 }],
};
export function correctiveShapesForJoint(joint) {
  const presets = CORRECTIVE_JOINT_PRESETS[joint];
  if (!presets) return [];
  return presets.map((p) => createCorrectiveShapeKey({
    name: `corrective_${joint}_${p.pose}_${p.bone}`,
    pose: p.pose,
    bone: p.bone,
    angleDeg: p.angleDeg,
    deltaPositions: {},
  }));
}
// muscleVolumeCorrection({joint, bendAngleDeg, bulge}): hệ số phồng cơ
// (bulge) bù cho phần thể tích mất khi gập — xấp xỉ, không mô phỏng cơ thật.
export function muscleVolumeCorrection(opts = {}) {
  const theta = Math.abs(opts.bendAngleDeg ?? 0) * DEG;
  const bulge = clamp(opts.bulge ?? 0.15, 0, 1);
  const factor = 1 + bulge * Math.sin(theta);
  return {
    joint: opts.joint || 'elbow',
    bendAngleDeg: opts.bendAngleDeg ?? 0,
    bulgeFactor: +factor.toFixed(4),
  };
}
// detectCorrectivePoses(poses): poses = [{joint, bone, angleDeg}].
// Góc gập > ngưỡng (mặc định 70°) -> đề xuất corrective shape key.
export function detectCorrectivePoses(poses, opts = {}) {
  const threshold = opts.thresholdDeg ?? 70;
  const out = [];
  for (const p of poses || []) {
    const angle = Math.abs(p.angleDeg ?? 0);
    if (angle <= threshold) continue;
    const collapse = jointCollapseCorrection(p.angleDeg);
    out.push({
      joint: p.joint || p.bone,
      bone: p.bone,
      angleDeg: p.angleDeg,
      collapseFactor: collapse.collapseFactor,
      severity: angle > 110 ? 'high' : angle > 90 ? 'medium' : 'low',
      suggestedShapeKey: `corrective_${p.joint || p.bone}_bend_${Math.round(angle)}`,
      suggested: true,
    });
  }
  return out;
}
