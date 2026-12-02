// 83-skin-compare.js — RIGA 2.4 DA BLEND (SKIN BLEND) MỞ RỘNG (vượt 2.060 mục)
// Chế độ skinning so sánh THẬT: Linear Blend Skinning (LBS) vs Dual
// Quaternion Skinning (DQS) chuyển đổi qua lại trên cùng rig, cùng pose,
// cùng weight — đo được độ xẹp khớp khi gập (thể tích vùng khớp, độ lệch
// đỉnh theo mm). Dùng lại logic DQS của module 29 (import, không copy đè):
//   linearBlendSkinning, dualQuaternionSkinning, deformationPreview,
//   rotationMatrix4, translationMatrix4, multiplyMatrices4, createBindPose.
// ES module thuần: không DOM, không import three, không side-effect,
// không fetch/localStorage. Mọi hàm trả dữ liệu MỚI, không mutate input.
// Đơn vị: mét, độ, thể tích m³ (kèm cm³), độ lệch đỉnh mm.
// Dữ liệu mesh: {positions: [[x,y,z],...], indices: [i0,i1,i2,...]}.
// Binding: kết quả bindMeshToArmature() của module 29
//   {weights, bindPose, inverseBindMatrices, boneNames, ...}.
// Pose gập: buildBendPoseMatrices(bindPose, bend) — xương hạ lưu của khớp
//   xoay quanh khớp (trục bản lề + góc gập), xương còn lại giữ bind pose.
//   Ma trận skin = M_pose * M_bindInv nên điểm xoay quanh đúng khớp.
// Đo thể tích vùng khớp: quạt tứ diện (tetra fan) từ tâm khớp tới các
//   tam giác có trọng tâm trong bán kính vùng khớp — V = Σ |dot(a-o,
//   cross(b-o, c-o))| / 6. Là proxy thể tích của mảnh bề mặt vùng khớp
//   (không phải thể tích kín của cả mesh), NHƯNG so sánh được trước/sau
//   deform trên cùng tập tam giác nên tỉ lệ giữ thể tích là số đo thật.
// Đo xẹp: khoảng cách xuyên tâm tới trục bản lề (đường thẳng qua khớp)
//   trước/sau deform — LBS làm xẹp theo cos(θ/2), DQS giữ gần như nguyên.
// Giới hạn thật:
// - Thể tích đo bằng tetra fan là proxy (mảnh hở, không nắp) — số tuyệt
//   đối cm³ chỉ có nghĩa khi so trên cùng fixture/vùng; tỉ lệ giữ thể
//   tích (preserved) mới là số đo so sánh chính.
// - Không có SkinnedMesh/GLB ở đây: panel web nạp mesh thật rồi chuyển
//   sang dữ liệu thuần mới gọi các hàm này (integrator nối UI sau).
// - Chỉ đo trên dữ liệu thuần; không mô phỏng cơ bắp / mô mềm thật.

import {
  linearBlendSkinning,
  dualQuaternionSkinning,
  deformationPreview,
  rotationMatrix4,
  translationMatrix4,
  multiplyMatrices4,
  identityMatrix4,
} from './29-skinning-dqs.js';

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
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
const round4 = (v) => +v.toFixed(4);
const round6 = (v) => +v.toFixed(6);

// ------------------------------------------------------------------ pose ---
// buildBendPoseMatrices(bindPose, bend): ma trận pose khi gập 1 khớp.
// bend: {jointPos:[x,y,z], axis:[x,y,z], angleDeg, rotatedBones:[boneName]}.
//   rotatedBones = xương hạ lưu của khớp (xương con + cháu của khớp).
//   M_pose = T(joint) * R(axis, angle) * T(-joint) * M_bind.
// Trả map {bone: matrix4} mới — bindPose không bị đổi.
export function buildBendPoseMatrices(bindPose, bend = {}) {
  if (!bindPose || typeof bindPose !== 'object') throw new Error('buildBendPoseMatrices: bindPose bắt buộc.');
  const jointPos = bend.jointPos;
  if (!Array.isArray(jointPos) || jointPos.length < 3 || !jointPos.every(Number.isFinite)) {
    throw new Error('buildBendPoseMatrices: jointPos [x,y,z] bắt buộc.');
  }
  const axis = bend.axis || [0, 0, 1];
  if (!Array.isArray(axis) || axis.length < 3 || !axis.every(Number.isFinite) || len(axis) < 1e-9) {
    throw new Error('buildBendPoseMatrices: axis suy biến (độ dài ~0).');
  }
  const angleDeg = bend.angleDeg ?? 0;
  if (!Number.isFinite(angleDeg)) throw new Error('buildBendPoseMatrices: angleDeg phải là số hữu hạn.');
  const rotated = new Set(bend.rotatedBones || []);
  const rot = multiplyMatrices4(
    translationMatrix4(jointPos[0], jointPos[1], jointPos[2]),
    multiplyMatrices4(
      rotationMatrix4(axis, angleDeg),
      translationMatrix4(-jointPos[0], -jointPos[1], -jointPos[2]),
    ),
  );
  const out = {};
  for (const [bone, m] of Object.entries(bindPose)) {
    out[bone] = rotated.has(bone) ? multiplyMatrices4(rot, m) : [...m];
  }
  return out;
}

// ------------------------------------------------------------ volume đo ---
// selectJointTriangles(positions, indices, jointPos, radius): các tam giác
// có trọng tâm trong bán kính radius quanh khớp. Trả [[a,b,c],...].
export function selectJointTriangles(positions, indices, jointPos, radius) {
  if (!Array.isArray(positions) || !Array.isArray(indices)) return [];
  if (!(radius > 0)) throw new Error('selectJointTriangles: radius phải > 0.');
  const tris = [];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i], indices[i + 1], indices[i + 2]];
    if (!positions[a] || !positions[b] || !positions[c]) continue;
    const centroid = [
      (positions[a][0] + positions[b][0] + positions[c][0]) / 3,
      (positions[a][1] + positions[b][1] + positions[c][1]) / 3,
      (positions[a][2] + positions[b][2] + positions[c][2]) / 3,
    ];
    if (dist(centroid, jointPos) <= radius) tris.push([a, b, c]);
  }
  return tris;
}
// jointTrianglesVolume(positions, triangles, jointPos): thể tích tetra fan
// từ jointPos tới các tam giác. Trả {volumeM3, volumeCm3, triangleCount}.
export function jointTrianglesVolume(positions, triangles, jointPos) {
  let vol = 0;
  for (const [a, b, c] of triangles || []) {
    if (!positions[a] || !positions[b] || !positions[c]) continue;
    const va = sub(positions[a], jointPos);
    const vb = sub(positions[b], jointPos);
    const vc = sub(positions[c], jointPos);
    vol += Math.abs(dot(va, cross(vb, vc))) / 6;
  }
  return { volumeM3: round6(vol), volumeCm3: round4(vol * 1e6), triangleCount: (triangles || []).length };
}
// measureJointVolume(positions, indices, jointPos, radius): chọn tam giác
// vùng khớp (theo vị trí TRUYỀN VÀO) rồi đo thể tích tetra fan.
export function measureJointVolume(positions, indices, jointPos, radius) {
  const tris = selectJointTriangles(positions, indices, jointPos, radius);
  return { ...jointTrianglesVolume(positions, tris, jointPos), radius };
}

// ---------------------------------------------------------- collapse đo ---
// radialDistanceToAxis(p, jointPos, axis): khoảng cách xuyên tâm tới trục
// bản lề (đường thẳng qua jointPos theo axis) — bán kính tiết diện quanh khớp.
export function radialDistanceToAxis(p, jointPos, axis) {
  const unit = norm(axis);
  const rel = sub(p, jointPos);
  const along = dot(rel, unit);
  return len(sub(rel, scale(unit, along)));
}
// measureRadialCollapse(restPositions, deformedPositions, jointPos, axis,
//   radius): độ xẹp xuyên tâm từng đỉnh trong vùng khớp (đỉnh có rest cách
//   khớp <= radius). collapseMm > 0 = đỉnh bị kéo vào gần trục (xẹp).
// Trả {perVertex, maxCollapseMm, meanCollapseMm, vertexCount}.
export function measureRadialCollapse(restPositions, deformedPositions, jointPos, axis, radius) {
  if (!Array.isArray(restPositions) || !Array.isArray(deformedPositions)) {
    throw new Error('measureRadialCollapse: cần restPositions + deformedPositions.');
  }
  if (!(radius > 0)) throw new Error('measureRadialCollapse: radius phải > 0.');
  const perVertex = [];
  let maxCollapse = -Infinity; let sum = 0;
  restPositions.forEach((p, vi) => {
    const q = deformedPositions[vi];
    if (!q || dist(p, jointPos) > radius) return;
    const restR = radialDistanceToAxis(p, jointPos, axis);
    const defR = radialDistanceToAxis(q, jointPos, axis);
    const collapseMm = (restR - defR) * 1000;
    perVertex.push({
      vertexIndex: vi,
      restRadialMm: round4(restR * 1000),
      deformedRadialMm: round4(defR * 1000),
      collapseMm: round4(collapseMm),
    });
    maxCollapse = Math.max(maxCollapse, collapseMm);
    sum += collapseMm;
  });
  return {
    perVertex,
    vertexCount: perVertex.length,
    maxCollapseMm: perVertex.length ? round4(maxCollapse) : 0,
    meanCollapseMm: perVertex.length ? round4(sum / perVertex.length) : 0,
  };
}

// ------------------------------------------------------- so sánh LBS/DQS ---
// compareSkinning(meshData, binding, poseMatrices, joint, opts):
// meshData {positions, indices}; binding của module 29;
// joint {pos:[x,y,z], axis:[x,y,z], radius}.
// Trả số đo LBS vs DQS trên cùng pose: thể tích vùng khớp, tỉ lệ giữ thể
// tích, độ xẹp xuyên tâm max/trung bình (mm), độ dịch chuyển max/trung
// bình (mm), ops. better = phương pháp giữ thể tích tốt hơn.
export function compareSkinning(meshData, binding, poseMatrices, joint, opts = {}) {
  if (!meshData?.positions?.length) throw new Error('compareSkinning: meshData.positions rỗng.');
  if (!binding?.weights || !binding?.inverseBindMatrices) {
    throw new Error('compareSkinning: binding thiếu weights/inverseBindMatrices (dùng bindMeshToArmature module 29).');
  }
  if (!joint?.pos || !joint?.axis) throw new Error('compareSkinning: joint cần pos + axis.');
  const radius = joint.radius ?? opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('compareSkinning: radius phải > 0.');
  const rest = meshData.positions;
  const triangles = selectJointTriangles(rest, meshData.indices || [], joint.pos, radius);
  const restVol = jointTrianglesVolume(rest, triangles, joint.pos);
  const measure = (method) => {
    const prev = deformationPreview(meshData, binding, poseMatrices, method);
    const vol = jointTrianglesVolume(prev.positions, triangles, joint.pos);
    const collapse = measureRadialCollapse(rest, prev.positions, joint.pos, joint.axis, radius);
    return {
      method,
      positions: prev.positions,
      ops: prev.ops,
      volumeM3: vol.volumeM3,
      volumeCm3: vol.volumeCm3,
      volumePreserved: restVol.volumeM3 > 1e-12 ? round4(vol.volumeM3 / restVol.volumeM3) : 0,
      maxCollapseMm: collapse.maxCollapseMm,
      meanCollapseMm: collapse.meanCollapseMm,
      maxDisplacementMm: round4(prev.maxDisplacement * 1000),
      meanDisplacementMm: round4(prev.meanDisplacement * 1000),
      regionVertexCount: collapse.vertexCount,
      regionTriangleCount: triangles.length,
    };
  };
  const lbs = measure('lbs');
  const dqs = measure('dqs');
  const better = dqs.volumePreserved >= lbs.volumePreserved ? 'dqs' : 'lbs';
  return {
    joint: { pos: [...joint.pos], axis: [...joint.axis], radius },
    restVolumeM3: restVol.volumeM3,
    restVolumeCm3: restVol.volumeCm3,
    lbs,
    dqs,
    better,
    volumeAdvantagePct: round4((dqs.volumePreserved - lbs.volumePreserved) * 100),
    collapseReductionMm: round4(lbs.maxCollapseMm - dqs.maxCollapseMm),
  };
}
// compareBendAngles(meshData, binding, bend, angles, opts):
// bend {jointPos, axis, rotatedBones, radius}; angles = [0, 90, 120, ...].
// Gập từng góc rồi so LBS/DQS. Trả {joint, results:[{angleDeg, ...compare}]}.
export function compareBendAngles(meshData, binding, bend = {}, angles = [0, 90, 120], opts = {}) {
  if (!binding?.bindPose) throw new Error('compareBendAngles: binding thiếu bindPose.');
  if (!Array.isArray(angles) || !angles.length) throw new Error('compareBendAngles: angles cần ít nhất 1 góc.');
  const joint = {
    pos: bend.jointPos,
    axis: bend.axis || [0, 0, 1],
    radius: bend.radius ?? opts.radius ?? 0.12,
  };
  const results = angles.map((angleDeg) => {
    const pose = buildBendPoseMatrices(binding.bindPose, {
      jointPos: bend.jointPos,
      axis: bend.axis || [0, 0, 1],
      angleDeg,
      rotatedBones: bend.rotatedBones || [],
    });
    return { angleDeg, ...compareSkinning(meshData, binding, pose, joint, opts) };
  });
  return { joint, results };
}
// skinCompareSummary(result): tóm tắt 1 dòng cho UI/log.
export function skinCompareSummary(result) {
  const fmt = (r) => `${r.method.toUpperCase()} giữ ${+(r.volumePreserved * 100).toFixed(2)}% thể tích, xẹp max ${r.maxCollapseMm} mm`;
  const last = result.results ? result.results[result.results.length - 1] : result;
  return {
    better: last.better,
    volumeAdvantagePct: last.volumeAdvantagePct,
    collapseReductionMm: last.collapseReductionMm,
    lbs: fmt(last.lbs),
    dqs: fmt(last.dqs),
  };
}

export { identityMatrix4 };
