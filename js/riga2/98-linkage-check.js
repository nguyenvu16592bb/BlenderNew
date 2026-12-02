// 98-linkage-check.js — RIGA 2.4 CỬA SỔ 8.3 KIỂM TRA LIÊN KẾT / LINKAGE CHECK
//   (vượt 2.060 mục — theo yêu cầu user "Tạo 1 table window riêng 8.3.
//   Kiểm tra liên kết", 10 mục kiểm mesh–skeleton)
// Logic THUẦN (không DOM, không three, không fetch/localStorage, không
// side-effect): mỗi mục nhận mesh + skeleton + weights thuần, trả
// {status: 'pass'|'warn'|'fail', value, unit, details} + số đo thật.
// Quy ước dữ liệu (giống module 28 / 96 — integrator nối UI sau):
//   mesh = { positions: [[x,y,z],...] (m), indices: [i0,i1,i2,...]?,
//            name?: string,
//            modifiers?: [{name, type: 'ARMATURE', object: skeletonName,
//                          enabled?: bool, ...}],
//            vertexGroups?: { groupName: {vi: w} | [vi, ...] } }
//   skeleton = { name?: string,
//                bones: [{name, parent, pos:[x,y,z] (m, đầu xương),
//                         lengthM (m), deform?}] } — chuẩn module 27/96.
//   weights = { vertexIndex: { boneName: w } } — w 0..1, tổng mỗi đỉnh ≈ 1.
//   clip = { name?, frames: [{ joints: { bone: {axis:[x,y,z], angleDeg} } }] }
//     (khung clip thuần; pose đơn = { bone: {axis, angleDeg} }).
// Biến dạng đo bằng LBS tuyến tính có phân cấp: xoay khớp cha kéo theo
// đầu xương con (ma trận thế giới từng xương = cha ∘ xoay cục bộ quanh
// đầu xương) — đỉnh = Σ w_b · (R_b·p + t_b).
// Dùng lại (import, chỉ đọc / gọi, KHÔNG sửa): 27 (normalizeSkeleton),
// 28 (buildAdjacency, cloneWeightData), 81 (normalizeWeightsMeasured),
// 89 (boneTailOf), 96 (boneSegmentsOf, distToSegment).
// Giới hạn thật (nói trước, không giấu):
// - LBS tuyến tính, chưa tính DQS / volume preservation / corrective shapes.
// - Khoảng cách đỉnh–xương đo tới ĐOẠN xương (head–tail); xương cong nhiều
//   đoạn thì chỉ là xấp xỉ.
// - Gradient weight đo trên kề topology (indices) hoặc kNN theo vị trí
//   khi không có indices — không phải geodesic chính xác.
// - Clip test là xoay khớp thuần (axis-angle); không đọc file BVH/FBX.

import { normalizeSkeleton } from './27-bone-factory.js';
import { buildAdjacency, cloneWeightData } from './28-weight-paint.js';
import { normalizeWeightsMeasured } from './81-weight-edit.js';
import { boneTailOf } from './89-bone-direction.js';
import { boneSegmentsOf, distToSegment } from './96-skin-bind.js';

// --- helper nội bộ ---------------------------------------------------------
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round3(n) { const r = Math.round(n * 1000) / 1000; return r === 0 ? 0 : r; }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vDist(a, b) { return vLen(vSub(a, b)); }
function vNorm(a) { const l = vLen(a); return l < 1e-12 ? null : vScale(a, 1 / l); }
// Ma trận 3x3 dạng mảng 9 số (row-major).
function matIdentity() { return [1, 0, 0, 0, 1, 0, 0, 0, 1]; }
function matMul(A, B) {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    o[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
  }
  return o;
}
function matVec(A, v) {
  return [
    A[0] * v[0] + A[1] * v[1] + A[2] * v[2],
    A[3] * v[0] + A[4] * v[1] + A[5] * v[2],
    A[6] * v[0] + A[7] * v[1] + A[8] * v[2],
  ];
}
function rotMatrixFromAxisAngle(axis, angleDeg) {
  const k = vNorm(axis);
  if (!k) throw new Error('rotMatrixFromAxisAngle: trục xoay không được bằng 0');
  const th = (angleDeg * Math.PI) / 180;
  const c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  const [x, y, z] = k;
  return [
    c + x * x * C, x * y * C - z * s, x * z * C + y * s,
    y * x * C + z * s, c + y * y * C, y * z * C - x * s,
    z * x * C - y * s, z * y * C + x * s, c + z * z * C,
  ];
}
function validateMesh(mesh, label = 'mesh') {
  if (!mesh || !Array.isArray(mesh.positions) || mesh.positions.length === 0) {
    throw new Error(`${label}: positions [[x,y,z],...] không rỗng bắt buộc.`);
  }
  for (let i = 0; i < mesh.positions.length; i++) {
    if (!isVec3(mesh.positions[i])) throw new Error(`${label}.positions[${i}] phải là [x, y, z] hữu hạn.`);
  }
  return mesh;
}
function validateSkeleton(skeleton) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  if (!skel.bones || skel.bones.length === 0) throw new Error('skeleton cần ít nhất 1 xương.');
  return skel;
}
function validateWeights(weights) {
  if (!weights || typeof weights !== 'object') throw new Error('weights cần object {vertexIndex: {bone: w}}.');
  return weights;
}
function cloneWeights(weights) {
  const out = {};
  for (const [vi, w] of Object.entries(weights || {})) out[vi] = { ...w };
  return out;
}
function weightAt(weights, vi, bone) { return (weights?.[String(vi)]?.[bone]) ?? 0; }
function dominantBone(weights, vi) {
  let best = null; let bestW = 0;
  for (const [b, w] of Object.entries(weights[String(vi)] || {})) {
    if (w > bestW) { bestW = w; best = b; }
  }
  return best ? { bone: best, weight: bestW } : null;
}
function boneMapOf(skel) { return new Map(skel.bones.map((b) => [b.name, b])); }
// Thứ tự topo: cha trước con (sắp theo độ sâu).
function topoBones(skel) {
  const map = boneMapOf(skel);
  const depth = new Map();
  const d = (name, seen = new Set()) => {
    if (depth.has(name)) return depth.get(name);
    if (seen.has(name)) return 0;
    seen.add(name);
    const b = map.get(name);
    const v = b && b.parent && map.has(b.parent) ? d(b.parent, seen) + 1 : 0;
    depth.set(name, v);
    return v;
  };
  return [...skel.bones].sort((a, b) => d(a.name) - d(b.name));
}
// Chuẩn hóa vertexGroups về {name: {vi: w}} — từ mesh.vertexGroups nếu có,
// nếu không suy từ weights (1 group / 1 bone, w = weight của đỉnh đó).
export function groupsOf(mesh, weights) {
  const out = {};
  if (mesh.vertexGroups && typeof mesh.vertexGroups === 'object') {
    for (const [name, g] of Object.entries(mesh.vertexGroups)) {
      if (Array.isArray(g)) { out[name] = {}; for (const vi of g) out[name][String(vi)] = 1; }
      else if (g && typeof g === 'object') {
        out[name] = {};
        for (const [vi, w] of Object.entries(g)) if (isNum(w) && w > 0) out[name][String(vi)] = w;
      }
    }
  }
  if (Object.keys(out).length === 0) {
    for (const [vi, w] of Object.entries(weights || {})) {
      for (const [bone, val] of Object.entries(w)) {
        if (val > 0) { if (!out[bone]) out[bone] = {}; out[bone][String(vi)] = val; }
      }
    }
  }
  return out;
}
function sideOf(name) {
  if (/(^|[._-])(L|Left)$/i.test(name) || /(^|[._-])L([._-]|$)/.test(name)) return 'L';
  if (/(^|[._-])(R|Right)$/i.test(name) || /(^|[._-])R([._-]|$)/.test(name)) return 'R';
  return null;
}
function swapSide(name) {
  const s = sideOf(name);
  if (!s) return null;
  // Một lần replace duy nhất (dùng hàm) để không lật ngược lại chính nó.
  return String(name).replace(/([._-])(L|Left|R|Right)$/i, (m, sep, side) => {
    const isL = /^l/i.test(side);
    return sep + (isL ? 'R' : 'L');
  });
}
function statusOf({ fail, warn }) { return fail ? 'fail' : warn ? 'warn' : 'pass'; }
function result(id, name, status, value, unit, details) {
  return { id, name, status, value, unit, details };
}

// --- LBS phân cấp ----------------------------------------------------------
// pose = { boneName: {axis:[x,y,z], angleDeg} }. Trả vị trí đỉnh sau biến dạng.
export function deformWithPose(mesh, skeleton, weights, pose = {}) {
  validateMesh(mesh);
  const skel = validateSkeleton(skeleton);
  validateWeights(weights);
  const bones = topoBones(skel);
  const map = boneMapOf(skel);
  const world = new Map(); // name -> {R, t}
  for (const bone of bones) {
    const spec = pose[bone.name];
    const Rl = spec && isNum(spec.angleDeg)
      ? rotMatrixFromAxisAngle(spec.axis || [0, 0, 1], spec.angleDeg) : matIdentity();
    const head = [...bone.pos];
    // Xoay cục bộ quanh đầu xương: p -> Rl·p + (head − Rl·head).
    const c = vSub(head, matVec(Rl, head));
    if (bone.parent && world.has(bone.parent)) {
      const P = world.get(bone.parent);
      world.set(bone.name, { R: matMul(P.R, Rl), t: vAdd(matVec(P.R, c), P.t) });
    } else {
      world.set(bone.name, { R: Rl, t: c });
    }
  }
  return mesh.positions.map((p, vi) => {
    const entry = weights[String(vi)] || {};
    let acc = [0, 0, 0]; let wSum = 0;
    for (const [bone, w] of Object.entries(entry)) {
      const W = world.get(bone);
      if (!W || !(w > 0)) continue;
      const tp = vAdd(matVec(W.R, p), W.t);
      acc = vAdd(acc, vScale(tp, w));
      wSum += w;
    }
    if (wSum <= 1e-12) return [...p];
    if (Math.abs(wSum - 1) > 1e-9) acc = vScale(acc, 1 / wSum);
    return acc;
  });
}
function displacementStats(a, b) {
  // a, b: mảng vị trí cùng độ dài. Trả mm.
  const ds = a.map((p, i) => vDist(p, b[i]) * 1000);
  const moved = ds.filter((d) => d > 1).length;
  return {
    maxMm: round3(Math.max(...ds)),
    meanMm: round3(ds.reduce((s, v) => s + v, 0) / ds.length),
    movedVertices: moved,
    movedFraction: round3(moved / ds.length),
    perVertexMm: ds.map(round3),
  };
}
// Đoạn xương sau pose (head/tail thế giới) — để đo "mesh đi theo skeleton".
export function deformedSegments(skeleton, pose = {}) {
  const skel = validateSkeleton(skeleton);
  const bones = topoBones(skel);
  const map = boneMapOf(skel);
  const world = new Map();
  for (const bone of bones) {
    const spec = pose[bone.name];
    const Rl = spec && isNum(spec.angleDeg)
      ? rotMatrixFromAxisAngle(spec.axis || [0, 0, 1], spec.angleDeg) : matIdentity();
    const head = [...bone.pos];
    const c = vSub(head, matVec(Rl, head));
    if (bone.parent && world.has(bone.parent)) {
      const P = world.get(bone.parent);
      world.set(bone.name, { R: matMul(P.R, Rl), t: vAdd(matVec(P.R, c), P.t) });
    } else world.set(bone.name, { R: Rl, t: c });
  }
  return skel.bones.map((bone) => {
    const W = world.get(bone.name);
    const head = vAdd(matVec(W.R, bone.pos), W.t);
    const tailBind = boneTailOf(skel, bone);
    const tail = vAdd(matVec(W.R, tailBind), W.t);
    return { name: bone.name, head: head.map(round6), tail: tail.map(round6) };
  });
}
function pickTestBone(skel, weights) {
  const names = skel.bones.map((b) => b.name);
  const prefer = /elbow|knee|lowerarm|lowerleg|forearm|shin|canh_tay|khuu|goi/i;
  const counts = {};
  for (const entry of Object.values(weights || {})) {
    for (const b of Object.keys(entry)) counts[b] = (counts[b] ?? 0) + 1;
  }
  const weighted = names.filter((n) => counts[n] > 0);
  const byPref = weighted.filter((n) => prefer.test(n));
  const pool = byPref.length ? byPref : weighted.length ? weighted : names;
  return pool.sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))[0] || null;
}

// ===========================================================================
// 1. Mesh Deform — xoay khớp test 90°, đo đỉnh mesh di chuyển (mm)
// ===========================================================================
export function checkMeshDeform(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const angleDeg = opts.angleDeg ?? 90;
  const bone = opts.bone || pickTestBone(skel, weights);
  if (!bone) {
    return result('mesh-deform', 'Mesh Deform', 'fail', 0, 'mm',
      { testBone: null, reason: 'không có xương nào có weight để xoay thử' });
  }
  const axis = opts.axis || [0, 0, 1];
  const deformed = deformWithPose(mesh, skel, weights, { [bone]: { axis, angleDeg } });
  const stats = displacementStats(mesh.positions, deformed);
  // Chỉ tính trên đỉnh chịu ảnh hưởng của khớp test (weight > 0): xoay
  // khuỷu thì chỉ tay di chuyển, thân/chân đứng yên là đúng — không phạt.
  const influenced = mesh.positions.map((_, vi) => vi).filter((vi) => weightAt(weights, vi, bone) > 0);
  const movedInf = influenced.filter((vi) => stats.perVertexMm[vi] > 1).length;
  const meanInfMm = influenced.length
    ? round3(influenced.reduce((s, vi) => s + stats.perVertexMm[vi], 0) / influenced.length) : 0;
  const movedFraction = influenced.length ? round3(movedInf / influenced.length) : 0;
  const fail = stats.maxMm < 1;
  const warn = !fail && (meanInfMm < 5 || movedFraction < 0.5);
  return result('mesh-deform', 'Mesh Deform', statusOf({ fail, warn }), stats.maxMm, 'mm', {
    testBone: bone, angleDeg, axis,
    maxDisplacementMm: stats.maxMm, meanDisplacementMm: meanInfMm,
    movedVertices: movedInf, movedFraction,
    influencedVertices: influenced.length,
    vertexCount: mesh.positions.length,
    note: fail ? 'mesh đứng yên khi xoay khớp — không deform theo skeleton'
      : warn ? 'mesh di chuyển ít — kiểm tra weight vùng khớp test' : 'mesh đi theo khớp test',
  });
}

// ===========================================================================
// 2. Armature Modifier — modifier gắn đúng skeleton? thứ tự? bật/tắt đo khác biệt
// ===========================================================================
export function checkArmatureModifier(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton);
  const modifiers = Array.isArray(mesh.modifiers) ? mesh.modifiers.map((m) => ({ ...m })) : [];
  const armatures = modifiers
    .map((m, i) => ({ ...m, index: i }))
    .filter((m) => String(m.type || '').toUpperCase() === 'ARMATURE');
  const skelName = skeleton.name || skel.name || null;
  const angleDeg = opts.angleDeg ?? 90;
  const bone = opts.bone || pickTestBone(skel, weights || {});
  let toggle = null;
  if (weights && bone) {
    const on = deformWithPose(mesh, skel, weights, { [bone]: { axis: opts.axis || [0, 0, 1], angleDeg } });
    // Tắt modifier = mesh ở bind pose (không deform).
    toggle = displacementStats(mesh.positions, on);
  }
  const first = armatures[0] || null;
  const targetOk = !!first && (!skelName || !first.object || first.object === skelName);
  const enabledOk = !!first && first.enabled !== false;
  const orderOk = !!first && first.index === 0;
  const fail = armatures.length === 0 || !targetOk || !enabledOk;
  const warn = !fail && (!orderOk || armatures.length > 1);
  return result('armature-modifier', 'Armature Modifier', statusOf({ fail, warn }),
    armatures.length, 'modifier', {
      modifiers: modifiers.map((m, i) => ({
        index: i, name: m.name || `Modifier_${i}`, type: m.type || 'UNKNOWN',
        object: m.object || null, enabled: m.enabled !== false,
      })),
      armatureCount: armatures.length,
      armatureIndex: first ? first.index : null,
      targetSkeleton: skelName, targetMatches: targetOk,
      enabled: enabledOk, isFirstModifier: orderOk,
      toggleTest: toggle ? {
        testBone: bone, angleDeg,
        maxDisplacementOnMm: toggle.maxMm, meanDisplacementOnMm: toggle.meanMm,
        displacementOffMm: 0,
        note: 'tắt modifier = bind pose (0 mm); chênh lệch on/off = độ di chuyển khi bật',
      } : null,
      note: fail
        ? (armatures.length === 0 ? 'mesh chưa gắn armature modifier'
          : !targetOk ? `modifier trỏ sai skeleton (trỏ ${first.object}, cần ${skelName})`
          : 'armature modifier đang tắt')
        : warn ? 'armature đúng nhưng chưa đứng đầu danh sách modifier' : 'armature modifier đúng',
    });
}

// ===========================================================================
// 3. Vertex Group Mapping — group ↔ bone
// ===========================================================================
export function checkVertexGroupMapping(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const groups = groupsOf(mesh, weights);
  const boneNames = new Set(skel.bones.map((b) => b.name));
  const mapped = []; const orphanGroups = []; const perGroup = {};
  for (const [name, verts] of Object.entries(groups)) {
    const count = Object.keys(verts).length;
    perGroup[name] = { vertexCount: count, mapsToBone: boneNames.has(name) };
    if (boneNames.has(name)) mapped.push(name); else orphanGroups.push({ group: name, vertexCount: count });
  }
  const bonesWithoutGroup = skel.bones
    .filter((b) => !groups[b.name])
    .map((b) => b.name);
  const total = Object.keys(groups).length;
  const ratio = total ? mapped.length / total : 0;
  const fail = total === 0 || ratio < 0.8;
  const warn = !fail && (orphanGroups.length > 0 || bonesWithoutGroup.length > 0);
  return result('vertex-group-mapping', 'Vertex Group Mapping', statusOf({ fail, warn }),
    total ? round3(ratio * 100) : 0, '%', {
      totalGroups: total, mappedGroups: mapped.length, mappedRatio: round3(ratio),
      mapped, orphanGroups, bonesWithoutGroup,
      perGroup,
      note: fail ? 'nhiều group không map được bone' : warn ? 'còn group thừa / xương thiếu group' : 'mọi group map đúng bone',
    });
}

// ===========================================================================
// 4. Bone Influence — xương ảnh hưởng bao nhiêu đỉnh; xương 0 đỉnh; đỉnh chịu
//    ảnh hưởng của xương xa
// ===========================================================================
export function checkBoneInfluence(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const farM = opts.farDistanceM ?? 0.35;
  // Chỉ tính "xương xa" khi weight đủ lớn (mặc định >= 0.5): weight nhỏ
  // (vd spine 0.2 ở tay) hầu như không kéo đỉnh, không tính là rò rỉ.
  const minFarW = opts.minWeightForFar ?? 0.5;
  const segments = boneSegmentsOf(skel);
  const segByName = new Map(segments.map((s) => [s.name, s]));
  const perBone = {};
  for (const b of skel.bones) perBone[b.name] = { bone: b.name, vertexCount: 0, totalWeight: 0, maxWeight: 0 };
  const farVertices = [];
  mesh.positions.forEach((p, vi) => {
    for (const [bone, w] of Object.entries(weights[String(vi)] || {})) {
      if (!(w > 0)) continue;
      if (!perBone[bone]) perBone[bone] = { bone, vertexCount: 0, totalWeight: 0, maxWeight: 0, unknownBone: true };
      perBone[bone].vertexCount += 1;
      perBone[bone].totalWeight = round6(perBone[bone].totalWeight + w);
      perBone[bone].maxWeight = Math.max(perBone[bone].maxWeight, w);
      const seg = segByName.get(bone);
      if (seg && w >= minFarW) {
        const d = distToSegment(p, seg.head, seg.tail);
        if (d > farM) farVertices.push({ vertexIndex: vi, bone, weight: w, distanceM: round3(d) });
      }
    }
  });
  const zeroBones = Object.values(perBone).filter((b) => b.vertexCount === 0 && !b.unknownBone).map((b) => b.bone);
  const unknownBones = Object.values(perBone).filter((b) => b.unknownBone).map((b) => b.bone);
  const fail = zeroBones.length > 0 || unknownBones.length > 0;
  const warn = !fail && farVertices.length > 0;
  return result('bone-influence', 'Bone Influence', statusOf({ fail, warn }),
    Object.values(perBone).filter((b) => b.vertexCount > 0).length, 'bones', {
      perBone: Object.values(perBone).sort((a, b) => b.vertexCount - a.vertexCount),
      zeroInfluenceBones: zeroBones, unknownBones,
      farInfluencedVertices: farVertices.slice(0, 50),
      farInfluencedCount: farVertices.length, farDistanceM: farM, minWeightForFar: minFarW,
      note: fail ? 'có xương 0 đỉnh hoặc weight trỏ xương không có trong skeleton'
        : warn ? 'có đỉnh chịu ảnh hưởng của xương xa' : 'mọi xương đều ảnh hưởng mesh',
    });
}

// ===========================================================================
// 5. Weight Normalization — tổng weight mỗi đỉnh = 1 (tolerance 0.001)
//    Dùng lại logic module 81 (normalizeWeightsMeasured) để normalize.
// ===========================================================================
export function checkWeightNormalization(mesh, weights, opts = {}) {
  validateMesh(mesh); validateWeights(weights);
  const tolerance = opts.tolerance ?? 0.001;
  const deviating = [];
  let maxErr = 0; let worstVertex = null;
  mesh.positions.forEach((_, vi) => {
    const sum = Object.values(weights[String(vi)] || {}).reduce((s, w) => s + w, 0);
    const err = Math.abs(sum - 1);
    if (Object.keys(weights[String(vi)] || {}).length === 0) return; // đỉnh không weight: mục 4/8 lo
    if (err > maxErr) { maxErr = err; worstVertex = vi; }
    if (err > tolerance) deviating.push({ vertexIndex: vi, sum: round6(sum), error: round6(err) });
  });
  deviating.sort((a, b) => b.error - a.error);
  const frac = mesh.positions.length ? deviating.length / mesh.positions.length : 0;
  const fail = frac > 0.05;
  const warn = !fail && deviating.length > 0;
  return result('weight-normalization', 'Weight Normalization', statusOf({ fail, warn }),
    deviating.length, 'vertices', {
      tolerance, vertexCount: mesh.positions.length,
      deviatingVertices: deviating.slice(0, 50), deviatingCount: deviating.length,
      maxError: round6(maxErr), worstVertex,
      note: deviating.length === 0 ? 'mọi đỉnh có tổng weight = 1' : `${deviating.length} đỉnh lệch tổng weight > ${tolerance}`,
    });
}
export function normalizeAllWeights(mesh, weights, opts = {}) {
  validateMesh(mesh); validateWeights(weights);
  const data = cloneWeightData({
    positions: mesh.positions, indices: mesh.indices,
    bonePositions: {}, weights: cloneWeights(weights),
  });
  const { data: out, report } = normalizeWeightsMeasured(data, { maxInfluences: opts.maxInfluences ?? 4 });
  const after = checkWeightNormalization(mesh, out.weights, opts);
  return {
    weights: out.weights, changedVertices: report.changedVertices,
    maxSumErrorBefore: report.maxSumErrorBefore, maxSumErrorAfter: report.maxSumErrorAfter,
    deviatingAfter: after.value, statusAfter: after.status,
  };
}

// ===========================================================================
// 6. Weight Distribution — tập trung 1 xương? vùng chuyển tiếp mượt?
//    Trả heatmap: màu từng đỉnh theo xương chiếm ưu thế + độ đậm theo weight.
// ===========================================================================
const PALETTE = [
  [1, 0, 0], [0, 0.6, 1], [0, 0.8, 0], [1, 0.8, 0], [0.7, 0, 1],
  [1, 0.4, 0.7], [0, 0.8, 0.8], [1, 0.5, 0], [0.4, 0.4, 1], [0.5, 0.8, 0.2],
];
function boneColor(bone, bones) {
  const i = Math.max(0, bones.indexOf(bone)) % PALETTE.length;
  return PALETTE[i];
}
export function checkWeightDistribution(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const boneNames = skel.bones.map((b) => b.name);
  // Gradient CHỈ đo trên cạnh topology thật (từ indices). Kề kNN theo vị
  // trí (buildAdjacency) nối cả đỉnh xa nhau -> cạnh dài cho |Δw| ~ 1 và
  // làm gradient "mượt" trông gắt hơn thật. Không có indices mới dùng kNN.
  let adj;
  if (Array.isArray(mesh.indices) && mesh.indices.length >= 3) {
    const n = mesh.positions.length;
    const sets = Array.from({ length: n }, () => new Set());
    for (let i = 0; i + 2 < mesh.indices.length; i += 3) {
      const [a, b, c] = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]];
      if ([a, b, c].every((v) => Number.isInteger(v) && v >= 0 && v < n)) {
        sets[a].add(b); sets[a].add(c); sets[b].add(a); sets[b].add(c); sets[c].add(a); sets[c].add(b);
      }
    }
    adj = sets.map((s) => [...s]);
  } else {
    adj = buildAdjacency(mesh.positions, mesh.indices, 6);
  }
  // Gradient: trung bình |Δw xương chiếm ưu thế| trên mọi cạnh kề.
  let gradSum = 0; let edgeCount = 0; let smoothEdges = 0;
  const seen = new Set();
  const domW = (vi) => dominantBone(weights, vi);
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    for (const nb of adj[vi] || []) {
      const key = vi < nb ? `${vi}-${nb}` : `${nb}-${vi}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = domW(vi); const b = domW(nb);
      if (!a || !b) continue;
      // Cùng xương chiếm ưu thế: đo chênh weight; khác xương: chênh = 1 (chuyển hẳn).
      const d = a.bone === b.bone ? Math.abs(a.weight - b.weight) : 1;
      gradSum += d; edgeCount += 1;
      if (d < 0.25) smoothEdges += 1;
    }
  }
  const meanGradient = edgeCount ? gradSum / edgeCount : 0;
  const smoothFraction = edgeCount ? smoothEdges / edgeCount : 1;
  let dominated = 0; let singleBone = 0;
  const heatmap = mesh.positions.map((_, vi) => {
    const d = domW(vi);
    if (!d) return { vertexIndex: vi, dominantBone: null, weight: 0, color: [0.5, 0.5, 0.5] };
    if (d.weight > 0.95) dominated += 1;
    if (Object.keys(weights[String(vi)] || {}).length === 1) singleBone += 1;
    const base = boneColor(d.bone, boneNames);
    const color = base.map((c) => round3(c * (0.25 + 0.75 * d.weight)));
    return { vertexIndex: vi, dominantBone: d.bone, weight: round6(d.weight), color };
  });
  const fail = meanGradient > 0.8;
  const warn = !fail && (meanGradient > 0.5 || smoothFraction < 0.5);
  return result('weight-distribution', 'Weight Distribution', statusOf({ fail, warn }),
    round3(meanGradient), 'gradient', {
      meanGradient: round3(meanGradient), smoothEdgeFraction: round3(smoothFraction),
      edgeCount, dominatedVertices: dominated, singleBoneVertices: singleBone,
      vertexCount: mesh.positions.length,
      heatmap,
      note: fail ? 'chuyển tiếp weight quá gắt (gradient cao)'
        : warn ? 'vùng chuyển tiếp chưa thật mượt' : 'phân bố weight mượt',
    });
}

// ===========================================================================
// 7. Unused Vertex Groups — group 0 đỉnh hoặc không map bone; hàm xóa
// ===========================================================================
export function findUnusedVertexGroups(mesh, skeleton, weights) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const groups = groupsOf(mesh, weights);
  const boneNames = new Set(skel.bones.map((b) => b.name));
  const unused = [];
  for (const [name, verts] of Object.entries(groups)) {
    const count = Object.keys(verts).length;
    if (count === 0) unused.push({ group: name, vertexCount: 0, reason: 'empty' });
    else if (!boneNames.has(name)) unused.push({ group: name, vertexCount: count, reason: 'no-bone' });
  }
  return result('unused-groups', 'Unused Vertex Groups', unused.length ? 'warn' : 'pass',
    unused.length, 'groups', {
      totalGroups: Object.keys(groups).length, unusedGroups: unused,
      note: unused.length === 0 ? 'không có group thừa' : `${unused.length} group không dùng`,
    });
}
export function removeUnusedVertexGroups(mesh, skeleton, weights) {
  const before = groupsOf(mesh, weights);
  const check = findUnusedVertexGroups(mesh, skeleton, weights);
  const drop = new Set(check.details.unusedGroups.map((g) => g.group));
  const after = {};
  for (const [name, verts] of Object.entries(before)) if (!drop.has(name)) after[name] = verts;
  return {
    groupsBefore: Object.keys(before).length, groupsAfter: Object.keys(after).length,
    removed: check.details.unusedGroups.map((g) => g.group), groups: after,
  };
}

// ===========================================================================
// 8. Missing Bone Groups — xương thiếu group; hàm tạo group thiếu
// ===========================================================================
export function findMissingBoneGroups(mesh, skeleton, weights) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const groups = groupsOf(mesh, weights);
  const missing = skel.bones.filter((b) => !groups[b.name]).map((b) => b.name);
  return result('missing-bone-groups', 'Missing Bone Groups', missing.length ? 'fail' : 'pass',
    missing.length, 'bones', {
      totalBones: skel.bones.length, missingBones: missing,
      note: missing.length === 0 ? 'mọi xương đều có group' : `${missing.length} xương thiếu vertex group`,
    });
}
export function createMissingBoneGroups(mesh, skeleton, weights) {
  const before = groupsOf(mesh, weights);
  const check = findMissingBoneGroups(mesh, skeleton, weights);
  const after = JSON.parse(JSON.stringify(before));
  for (const bone of check.details.missingBones) after[bone] = {};
  return {
    groupsBefore: Object.keys(before).length, groupsAfter: Object.keys(after).length,
    created: check.details.missingBones, groups: after,
  };
}

// ===========================================================================
// 9. Duplicate Groups — trùng tên (chuẩn hóa) / trùng nội dung; hàm gộp
// ===========================================================================
function normGroupName(name) {
  return String(name).trim().toLowerCase().replace(/[._\-\s]+/g, '_');
}
function groupSignature(verts, tolerance = 1e-4) {
  return Object.entries(verts)
    .map(([vi, w]) => `${vi}:${Math.round(w / tolerance)}`)
    .sort().join('|');
}
export function findDuplicateGroups(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); validateWeights(weights);
  const groups = groupsOf(mesh, weights);
  const tolerance = opts.tolerance ?? 1e-4;
  const byName = new Map(); const byContent = new Map();
  const nameDupes = []; const contentDupes = [];
  for (const [name, verts] of Object.entries(groups)) {
    const n = normGroupName(name);
    if (byName.has(n)) {
      nameDupes.push({
        pair: [byName.get(n), name], normalizedName: n,
        vertexCounts: [Object.keys(groups[byName.get(n)]).length, Object.keys(verts).length],
      });
    } else byName.set(n, name);
    const sig = groupSignature(verts, tolerance);
    if (sig && byContent.has(sig)) {
      const other = byContent.get(sig);
      contentDupes.push({
        pair: [other, name], sharedVertices: Object.keys(verts).length,
      });
    } else if (sig) byContent.set(sig, name);
  }
  const total = nameDupes.length + contentDupes.length;
  return result('duplicate-groups', 'Duplicate Groups', total ? 'fail' : 'pass',
    total, 'pairs', {
      totalGroups: Object.keys(groups).length,
      nameDuplicates: nameDupes, contentDuplicates: contentDupes,
      note: total === 0 ? 'không có group trùng' : `${total} cặp group trùng`,
    });
}
export function mergeDuplicateGroups(mesh, skeleton, weights, opts = {}) {
  const before = groupsOf(mesh, weights);
  const check = findDuplicateGroups(mesh, skeleton, weights, opts);
  const after = {};
  const mergedInto = {};
  // Gộp theo tên chuẩn hóa trước, rồi theo nội dung.
  const byName = new Map();
  for (const [name, verts] of Object.entries(before)) {
    const n = normGroupName(name);
    if (byName.has(n)) {
      const keep = byName.get(n);
      for (const [vi, w] of Object.entries(verts)) after[keep][vi] = Math.max(after[keep][vi] ?? 0, w);
      mergedInto[name] = keep;
    } else { byName.set(n, name); after[name] = { ...verts }; }
  }
  const sigMap = new Map();
  for (const name of Object.keys(after)) {
    const sig = groupSignature(after[name], opts.tolerance ?? 1e-4);
    if (sig && sigMap.has(sig)) {
      const keep = sigMap.get(sig);
      for (const [vi, w] of Object.entries(after[name])) after[keep][vi] = Math.max(after[keep][vi] ?? 0, w);
      mergedInto[name] = keep;
      delete after[name];
    } else if (sig) sigMap.set(sig, name);
  }
  return {
    groupsBefore: Object.keys(before).length, groupsAfter: Object.keys(after).length,
    merged: mergedInto, duplicatePairs: check.value, groups: after,
  };
}

// ===========================================================================
// 10. Incorrect Bone Mapping — group map nhầm bone (khác phía / khác bộ phận)
//     đo khoảng cách group–bone; hàm sửa map tự động (về xương gần nhất)
// ===========================================================================
export function checkIncorrectBoneMapping(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  const farM = opts.farDistanceM ?? 0.35;
  const segments = boneSegmentsOf(skel);
  const segByName = new Map(segments.map((s) => [s.name, s]));
  const groups = groupsOf(mesh, weights);
  const wrong = []; const suspicious = [];
  for (const [group, verts] of Object.entries(groups)) {
    const seg = segByName.get(group);
    if (!seg) continue; // group không map bone: mục 3 lo
    const vis = Object.keys(verts).map(Number);
    if (!vis.length) continue;
    const dists = vis.map((vi) => distToSegment(mesh.positions[vi], seg.head, seg.tail));
    const meanD = dists.reduce((s, v) => s + v, 0) / dists.length;
    const maxD = Math.max(...dists);
    const swapped = swapSide(group);
    const sideMismatch = swapped && segByName.has(swapped)
      && sideOf(group) !== null
      && meanD > (distToSegmentCentroid(mesh, vis, segByName.get(swapped)) ?? Infinity);
    if (sideMismatch) {
      wrong.push({ group, mappedBone: group, suggestedBone: swapped, reason: 'side-swap',
        meanDistanceM: round3(meanD), maxDistanceM: round3(maxD), vertexCount: vis.length });
    } else if (meanD > farM) {
      wrong.push({ group, mappedBone: group, suggestedBone: nearestBoneFor(mesh, vis, segments),
        reason: 'far-from-bone', meanDistanceM: round3(meanD), maxDistanceM: round3(maxD),
        vertexCount: vis.length });
    } else if (maxD > farM * 2) {
      suspicious.push({ group, mappedBone: group, meanDistanceM: round3(meanD),
        maxDistanceM: round3(maxD), vertexCount: vis.length });
    }
  }
  const fail = wrong.length > 0;
  const warn = !fail && suspicious.length > 0;
  return result('incorrect-bone-mapping', 'Incorrect Bone Mapping', statusOf({ fail, warn }),
    wrong.length, 'mappings', {
      wrongMappings: wrong, suspiciousMappings: suspicious,
      farDistanceM: farM,
      note: fail ? `${wrong.length} map sai bone` : warn ? 'có map đáng ngờ (đỉnh xa xương)' : 'mọi map đều đúng bone',
    });
}
function distToSegmentCentroid(mesh, vis, seg) {
  if (!seg || !vis.length) return null;
  const c = [0, 0, 0];
  for (const vi of vis) { c[0] += mesh.positions[vi][0]; c[1] += mesh.positions[vi][1]; c[2] += mesh.positions[vi][2]; }
  const centroid = vScale(c, 1 / vis.length);
  return distToSegment(centroid, seg.head, seg.tail);
}
function nearestBoneFor(mesh, vis, segments) {
  let best = null; let bestD = Infinity;
  for (const seg of segments) {
    const d = distToSegmentCentroid(mesh, vis, seg);
    if (d !== null && d < bestD) { bestD = d; best = seg.name; }
  }
  return best;
}
export function autoFixIncorrectMapping(mesh, skeleton, weights, opts = {}) {
  const before = checkIncorrectBoneMapping(mesh, skeleton, weights, opts);
  const fixedWeights = cloneWeights(weights);
  const segments = boneSegmentsOf(validateSkeleton(skeleton));
  const fixed = [];
  for (const wm of before.details.wrongMappings) {
    const target = wm.suggestedBone;
    if (!target || target === wm.group) continue;
    // Chuyển toàn bộ weight của group sai sang xương gợi ý (giữ nguyên giá trị).
    for (const [vi, entry] of Object.entries(fixedWeights)) {
      if (entry[wm.group] !== undefined) {
        entry[target] = Math.max(entry[target] ?? 0, entry[wm.group]);
        delete entry[wm.group];
      }
    }
    fixed.push({ from: wm.group, to: target, reason: wm.reason });
  }
  const after = checkIncorrectBoneMapping(mesh, skeleton, fixedWeights, opts);
  return { weights: fixedWeights, fixed, wrongBefore: before.value, wrongAfter: after.value };
}

// ===========================================================================
// runAllLinkageChecks — chạy hết 10 mục 1 lần, trả bảng tổng + tiến trình
// ===========================================================================
export const LINKAGE_CHECKS = Object.freeze([
  { id: 'mesh-deform', name: 'Mesh Deform', description: 'Xoay khớp test 90°, đo đỉnh mesh di chuyển (mm).' },
  { id: 'armature-modifier', name: 'Armature Modifier', description: 'Modifier gắn đúng skeleton? Thứ tự? Bật/tắt đo chênh lệch.' },
  { id: 'vertex-group-mapping', name: 'Vertex Group Mapping', description: 'Group nào map đúng bone, group thừa, xương thiếu group.' },
  { id: 'bone-influence', name: 'Bone Influence', description: 'Mỗi xương ảnh hưởng bao nhiêu đỉnh; xương 0 đỉnh; đỉnh chịu xương xa.' },
  { id: 'weight-normalization', name: 'Weight Normalization', description: 'Tổng weight mỗi đỉnh = 1 (tolerance 0.001).' },
  { id: 'weight-distribution', name: 'Weight Distribution', description: 'Weight có tập trung 1 xương? Vùng chuyển tiếp mượt? Heatmap.' },
  { id: 'unused-groups', name: 'Unused Vertex Groups', description: 'Group 0 đỉnh hoặc không map bone.' },
  { id: 'missing-bone-groups', name: 'Missing Bone Groups', description: 'Xương có trong skeleton nhưng không có vertex group.' },
  { id: 'duplicate-groups', name: 'Duplicate Groups', description: 'Group trùng tên / trùng nội dung.' },
  { id: 'incorrect-bone-mapping', name: 'Incorrect Bone Mapping', description: 'Group map nhầm bone khác phía / khác bộ phận.' },
]);
// Đặc tả cửa sổ 8.3 cho integrator nối UI (tab RIGA 2.3) — không sửa HTML ở đây.
export const WINDOW_SPEC_83 = Object.freeze({
  id: '8.3',
  title: 'Kiểm tra liên kết / Linkage Check',
  tab: 'RIGA 2.3',
  checks: LINKAGE_CHECKS,
  verdictCriterion: 'Mesh phải đi theo Skeleton đúng vị trí, không bị tách rời hoặc biến dạng bất thường',
  inputs: ['mesh (positions, indices?, modifiers?, vertexGroups?)', 'skeleton {name?, bones[]}', 'weights {vi: {bone: w}}', 'clip? {frames: [{joints}]}'],
  outputs: ['bảng 10 mục {status, value, unit, details}', 'verdict ĐẠT/KHÔNG ĐẠT', 'report text/JSON'],
});
const CHECK_FNS = [
  (m, s, w, o) => checkMeshDeform(m, s, w, o),
  (m, s, w, o) => checkArmatureModifier(m, s, w, o),
  (m, s, w, o) => checkVertexGroupMapping(m, s, w, o),
  (m, s, w, o) => checkBoneInfluence(m, s, w, o),
  (m, s, w, o) => checkWeightNormalization(m, w, o),
  (m, s, w, o) => checkWeightDistribution(m, s, w, o),
  (m, s, w, o) => findUnusedVertexGroups(m, s, w),
  (m, s, w, o) => findMissingBoneGroups(m, s, w),
  (m, s, w, o) => findDuplicateGroups(m, s, w, o),
  (m, s, w, o) => checkIncorrectBoneMapping(m, s, w, o),
];
export function runAllLinkageChecks(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh); validateSkeleton(skeleton); validateWeights(weights);
  const checks = [];
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  CHECK_FNS.forEach((fn, i) => {
    let r;
    try { r = fn(mesh, skeleton, weights, opts); }
    catch (e) { r = result(LINKAGE_CHECKS[i].id, LINKAGE_CHECKS[i].name, 'fail', 0, '', { error: e.message }); }
    checks.push(r);
    if (onProgress) onProgress({ index: i, total: CHECK_FNS.length, id: r.id, name: r.name, status: r.status });
  });
  const summary = {
    pass: checks.filter((c) => c.status === 'pass').length,
    warn: checks.filter((c) => c.status === 'warn').length,
    fail: checks.filter((c) => c.status === 'fail').length,
    total: checks.length,
  };
  return { checks, summary, meshName: mesh.name || null, skeletonName: skeleton.name || null };
}

// ===========================================================================
// runLinkageVerdict — "Mesh phải đi theo Skeleton đúng vị trí, không bị tách
//   rời hoặc biến dạng bất thường": phát clip test (Walk/Idle) rồi đo độ lệch
//   mesh so với skeleton theo từng frame.
// ===========================================================================
export function runLinkageVerdict(mesh, skeleton, weights, clip, opts = {}) {
  validateMesh(mesh); const skel = validateSkeleton(skeleton); validateWeights(weights);
  if (!clip || !Array.isArray(clip.frames) || clip.frames.length === 0) {
    throw new Error('runLinkageVerdict: clip cần frames [{joints}] không rỗng.');
  }
  const maxDeviationMm = opts.maxDeviationMm ?? 50;
  const all = runAllLinkageChecks(mesh, skel, weights, opts);
  const bindSegs = boneSegmentsOf(skel);
  const segBindByName = new Map(bindSegs.map((s) => [s.name, s]));
  // Độ lệch gốc (bind pose): đỉnh tới đoạn xương chiếm ưu thế của nó.
  const bindDev = mesh.positions.map((p, vi) => {
    const d = dominantBone(weights, vi);
    if (!d) return 0;
    const seg = segBindByName.get(d.bone);
    return seg ? distToSegment(p, seg.head, seg.tail) * 1000 : 0;
  });
  const frameResults = [];
  let worstMm = 0; let worstFrame = 0;
  clip.frames.forEach((frame, fi) => {
    const pose = frame.joints || frame || {};
    const deformed = deformWithPose(mesh, skel, weights, pose);
    const segs = deformedSegments(skel, pose);
    const segByName = new Map(segs.map((s) => [s.name, s]));
    let frameMax = 0; let frameWorstVertex = null;
    deformed.forEach((p, vi) => {
      const d = dominantBone(weights, vi);
      if (!d) return;
      const seg = segByName.get(d.bone);
      if (!seg) return;
      // Độ lệch TĂNG THÊM so với bind pose = dấu hiệu tách rời / biến dạng.
      const dev = Math.max(0, distToSegment(p, seg.head, seg.tail) * 1000 - bindDev[vi]);
      if (dev > frameMax) { frameMax = dev; frameWorstVertex = vi; }
    });
    frameMax = round3(frameMax);
    frameResults.push({ frame: fi, maxDeviationMm: frameMax, worstVertex: frameWorstVertex,
      status: frameMax <= maxDeviationMm ? 'pass' : 'fail' });
    if (frameMax > worstMm) { worstMm = frameMax; worstFrame = fi; }
  });
  const failingChecks = all.checks.filter((c) => c.status === 'fail').map((c) => c.id);
  const badFrames = frameResults.filter((f) => f.status === 'fail');
  const passed = badFrames.length === 0 && failingChecks.length === 0;
  return {
    verdict: passed ? 'ĐẠT' : 'KHÔNG ĐẠT',
    status: passed ? 'pass' : 'fail',
    criterion: WINDOW_SPEC_83.verdictCriterion,
    clipName: clip.name || null, frameCount: clip.frames.length,
    maxDeviationMm: worstMm, worstFrame, maxDeviationThresholdMm: maxDeviationMm,
    failingFrames: badFrames,
    failingChecks,
    checks: all.checks, summary: all.summary,
    frameResults,
    details: {
      note: passed
        ? 'Mesh đi theo skeleton đúng vị trí qua mọi frame, không tách rời / biến dạng bất thường.'
        : [
          ...(badFrames.length ? [`${badFrames.length} frame lệch mesh > ${maxDeviationMm} mm (tệ nhất frame ${worstFrame}: ${worstMm} mm)`] : []),
          ...(failingChecks.length ? [`mục kiểm hỏng: ${failingChecks.join(', ')}`] : []),
        ].join('; '),
    },
  };
}

// ===========================================================================
// exportLinkageReport — report thuần text + JSON object
// ===========================================================================
export function exportLinkageReport(results) {
  const checks = results.checks || [];
  const verdict = results.verdict || null;
  const summary = results.summary || {
    pass: checks.filter((c) => c.status === 'pass').length,
    warn: checks.filter((c) => c.status === 'warn').length,
    fail: checks.filter((c) => c.status === 'fail').length,
    total: checks.length,
  };
  const lines = [];
  lines.push('RIGA 2.4 — CỬA SỔ 8.3 KIỂM TRA LIÊN KẾT / LINKAGE CHECK');
  lines.push(`Tiêu chí: ${WINDOW_SPEC_83.verdictCriterion}`);
  if (verdict) lines.push(`Kết luận: ${verdict} (max lệch ${results.maxDeviationMm ?? '?'} mm, ${results.frameCount ?? '?'} frame)`);
  lines.push(`Tổng: ${summary.pass} pass / ${summary.warn} warn / ${summary.fail} fail (tổng ${summary.total})`);
  for (const c of checks) {
    lines.push(`[${c.status.toUpperCase()}] ${c.name}: ${c.value} ${c.unit || ''}`.trim());
  }
  if (results.failingChecks?.length) lines.push(`Mục hỏng: ${results.failingChecks.join(', ')}`);
  if (results.failingFrames?.length) {
    lines.push(`Frame lỗi: ${results.failingFrames.map((f) => `#${f.frame} ${f.maxDeviationMm} mm`).join(', ')}`);
  }
  const json = {
    window: '8.3 Linkage Check', criterion: WINDOW_SPEC_83.verdictCriterion,
    verdict, summary, checks,
    maxDeviationMm: results.maxDeviationMm ?? null,
    frameCount: results.frameCount ?? null,
    failingChecks: results.failingChecks ?? [],
    failingFrames: results.failingFrames ?? [],
  };
  return { text: lines.join('\n'), json };
}
