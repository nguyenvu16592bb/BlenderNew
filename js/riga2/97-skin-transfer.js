// 97-skin-transfer.js — RIGA 2.4 SKINNING NANG CAP: CHUYEN SKINNING
//   (vuot 2.060 muc — pha mo rong theo yeu cau user, integrator noi UI sau)
// Lam gi: logic THUAN chuyen skinning giua mesh/rig + luu/tai skinning
//   thanh file JSON + gan skinning da luu vao rig moi. KHONG DOM, KHONG
//   three, KHONG fetch/localStorage, KHONG mutate input.
// Quy uoc du lieu (giong module 28/96):
//   mesh = { positions: [[x,y,z],...] (m), indices?, name? }
//   skeleton = { bones: [{name, parent, pos, lengthM, ...}] } — module 27.
//   weights = { vertexIndex: { boneName: w } } — w 0..1, tong moi dinh ≈ 1.
//   savedSkinning = {format:'riga-skinning', version:1, meshName,
//     boneNames:[...], vertexCount, positions?: [[x,y,z]...],
//     weights: {vi:{bone:w}}, meta?: {...}} — JSON thuan.
// Gioi han (noi truoc, khong giau):
//   - Transfer theo vi tri gan nhat (nearest-neighbor / kNN tron theo
//     nghich dao khoang cach): sai so do = chenh lech so voi weight cua
//     dinh nguon gan nhat (k=1 la chuan). Mesh dich dang qua nhieu so voi
//     nguon thi dinh khong khop (unmatched) se khong co weight.
//   - Copy giua 2 rig cung ti le: chi copy xuong trung ten (hoac theo
//     opts.boneMap); xuong thieu o rig dich thi weight do bi mat — do
//     luong mat mat, khong tu suy ra xuong thay the.
//   - Luu/tai file: chi luu weights + (tuy chon) positions de doi chieu;
//     khong luu mesh geometry day du (indices/normals/texture).
// Dung lai (import, chi doc / goi, KHONG sua): module 96 (distToSegment,
//   boneSegmentsOf, buildAdjacency — dung lai do khoang cach/khoi tao).

import { boneSegmentsOf, distToSegment } from './96-skin-bind.js';

// --- helper noi bo -----------------------------------------------------------

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function round3(n) { const r = Math.round(n * 1000) / 1000; return r === 0 ? 0 : r; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vDist(a, b) { return vLen(vSub(a, b)); }

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

function validateMesh(mesh, label = 'mesh') {
  if (!mesh || !Array.isArray(mesh.positions) || mesh.positions.length === 0) {
    throw new Error(`${label} cần positions [[x,y,z],...] không rỗng`);
  }
  for (let i = 0; i < mesh.positions.length; i++) {
    if (!isVec3(mesh.positions[i])) throw new Error(`${label}.positions[${i}] phải là [x, y, z] hữu hạn`);
  }
}

function validateWeights(weights, vertexCount, label = 'weights') {
  if (!weights || typeof weights !== 'object' || Array.isArray(weights)) {
    throw new Error(`${label} phải là object {vertexIndex: {bone: weight}}`);
  }
  for (const [vi, entry] of Object.entries(weights)) {
    const idx = Number(vi);
    if (!Number.isInteger(idx) || idx < 0 || idx >= vertexCount) {
      throw new Error(`${label}: chỉ số đỉnh '${vi}' ngoài mesh (0..${vertexCount - 1})`);
    }
    if (!entry || typeof entry !== 'object') throw new Error(`${label}[${vi}] phải là object {bone: weight}`);
    for (const [bone, w] of Object.entries(entry)) {
      if (typeof bone !== 'string' || bone === '') throw new Error(`${label}[${vi}] có tên xương không hợp lệ`);
      if (!isNum(w) || w < 0 || w > 1) throw new Error(`${label}[${vi}]['${bone}'] phải là số 0..1`);
    }
  }
}

function cloneWeights(weights) {
  const out = {};
  for (const [vi, w] of Object.entries(weights || {})) out[vi] = { ...w };
  return out;
}

/** Chuan hoa 1 dinh ve tong 1 (bo weight <= 0, cat maxInfluences). */
function normalizeVertexEntry(entry, maxInfluences) {
  const kept = Object.entries(entry)
    .filter(([, w]) => isNum(w) && w > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxInfluences);
  const sum = kept.reduce((s, [, w]) => s + w, 0);
  if (sum <= 1e-12) return null;
  const out = {};
  for (const [bone, w] of kept) out[bone] = round6(w / sum);
  return out;
}

function countBound(weights, vertexCount) {
  let bound = 0;
  for (let i = 0; i < vertexCount; i++) {
    if (weights[String(i)] && Object.keys(weights[String(i)]).length > 0) bound++;
  }
  return bound;
}

/** k dinh nguon gan nhat (theo vi tri) cho 1 dinh dich — tra [{index, dist}]. */
function nearestSourceVertices(sourcePositions, targetPos, k) {
  const ds = [];
  for (let i = 0; i < sourcePositions.length; i++) {
    ds.push({ index: i, dist: vDist(targetPos, sourcePositions[i]) });
  }
  ds.sort((a, b) => a.dist - b.dist);
  return ds.slice(0, k);
}

/** Sai so giua 2 entry weight: tong |chenh| tren hop xuong. */
function weightEntryDiff(a, b) {
  const bones = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  let d = 0;
  for (const bone of bones) d += Math.abs((a?.[bone] ?? 0) - (b?.[bone] ?? 0));
  return d;
}

// ===========================================================================
// TRANSFER MESH -> MESH
// ===========================================================================

/**
 * transferSkinning(sourceMesh, sourceWeights, targetMesh, opts={}) —
 *   chuyen skinning tu mesh nay sang mesh khac theo vi tri gan nhat.
 *   Moi dinh dich lay weight tu k dinh nguon gan nhat (tron theo
 *   1/(d+eps)^power; k=1 thi copy y nguyen dinh gan nhat).
 *   Dinh dich cach dinh nguon gan nhat hon opts.maxDistanceM (mac dinh
 *   0.05 m) thi khong khop (unmatched, khong co weight).
 *   Sai so do = chenh lech so voi weight cua dinh nguon gan nhat (k=1
 *   la chuan): meanAbsError/maxAbsError tren dinh da khop. Voi k=1 thi
 *   sai so = 0 theo cau truc; voi k>1 sai so do do tron lam muot.
 * opts: {neighbors? (mac dinh 1), power? (mac dinh 2), eps? (0.001 m),
 *   maxDistanceM? (mac dinh 0.05), maxInfluences? (mac dinh 4)}.
 * Tra {weights, transferredVertices, unmatchedVertices, meanAbsError,
 *   maxAbsError, timeMs, sourceVertexCount, targetVertexCount}.
 */
export function transferSkinning(sourceMesh, sourceWeights, targetMesh, opts = {}) {
  const t0 = nowMs();
  validateMesh(sourceMesh, 'sourceMesh');
  validateMesh(targetMesh, 'targetMesh');
  validateWeights(sourceWeights, sourceMesh.positions.length, 'sourceWeights');
  const neighbors = opts.neighbors ?? 1;
  const power = opts.power ?? 2;
  const eps = opts.eps ?? 0.001;
  const maxDistanceM = opts.maxDistanceM ?? 0.05;
  const maxInfluences = opts.maxInfluences ?? 4;
  if (!Number.isInteger(neighbors) || neighbors < 1) throw new Error('transferSkinning: neighbors phải là số nguyên >= 1');
  if (!(power > 0)) throw new Error('transferSkinning: power phải > 0');
  if (!(maxDistanceM > 0)) throw new Error('transferSkinning: maxDistanceM phải > 0');
  const weights = {};
  const unmatchedVertices = [];
  let totalAbsError = 0; let maxAbsError = 0; let matched = 0;
  for (let vi = 0; vi < targetMesh.positions.length; vi++) {
    const near = nearestSourceVertices(sourceMesh.positions, targetMesh.positions[vi], neighbors);
    const nearest = near[0];
    if (nearest.dist > maxDistanceM) { unmatchedVertices.push(vi); continue; }
    const refEntry = sourceWeights[String(nearest.index)] || {};
    if (Object.keys(refEntry).length === 0) { unmatchedVertices.push(vi); continue; }
    const acc = {};
    let wsum = 0;
    for (const n of near) {
      const entry = sourceWeights[String(n.index)];
      if (!entry || Object.keys(entry).length === 0) continue;
      const w = 1 / Math.pow(n.dist + eps, power);
      wsum += w;
      for (const [bone, bw] of Object.entries(entry)) acc[bone] = (acc[bone] ?? 0) + bw * w;
    }
    if (wsum <= 0) { unmatchedVertices.push(vi); continue; }
    const blended = {};
    for (const [bone, v] of Object.entries(acc)) blended[bone] = v / wsum;
    const norm = normalizeVertexEntry(blended, maxInfluences);
    if (!norm) { unmatchedVertices.push(vi); continue; }
    weights[String(vi)] = norm;
    const err = weightEntryDiff(norm, refEntry);
    totalAbsError += err;
    maxAbsError = Math.max(maxAbsError, err);
    matched++;
  }
  return {
    weights,
    transferredVertices: matched,
    unmatchedVertices,
    unmatchedCount: unmatchedVertices.length,
    meanAbsError: matched > 0 ? round6(totalAbsError / matched) : 0,
    maxAbsError: round6(maxAbsError),
    timeMs: round3(nowMs() - t0),
    sourceVertexCount: sourceMesh.positions.length,
    targetVertexCount: targetMesh.positions.length,
    neighbors, maxDistanceM,
  };
}

/**
 * transferSkinningByBone(sourceMesh, sourceWeights, targetMesh, skeleton,
 *   opts={}) — transfer co loc xuong: chi giu weight cua xuong co trong
 *   skeleton dich (bo xuong la), roi chuan hoa lai. Do them luong weight
 *   mat do loc (meanLoss/maxLoss).
 */
export function transferSkinningByBone(sourceMesh, sourceWeights, targetMesh, skeleton, opts = {}) {
  const base = transferSkinning(sourceMesh, sourceWeights, targetMesh, opts);
  const segments = boneSegmentsOf(skeleton);
  const allowed = new Set(segments.map((s) => s.name));
  const weights = {};
  let totalLoss = 0; let maxLoss = 0; let kept = 0;
  for (const [vi, entry] of Object.entries(base.weights)) {
    const raw = {};
    let lost = 0;
    for (const [bone, w] of Object.entries(entry)) {
      if (allowed.has(bone)) raw[bone] = w;
      else lost += w;
    }
    const norm = normalizeVertexEntry(raw, opts.maxInfluences ?? 4);
    if (norm) {
      weights[String(vi)] = norm;
      totalLoss += lost; maxLoss = Math.max(maxLoss, lost); kept++;
    }
  }
  return {
    ...base, weights,
    transferredVertices: kept,
    unmatchedCount: base.targetVertexCount - kept,
    allowedBones: [...allowed],
    droppedBones: [...new Set(
      Object.values(sourceWeights).flatMap((e) => Object.keys(e)).filter((b) => !allowed.has(b)),
    )],
    meanLoss: kept > 0 ? round6(totalLoss / kept) : 0,
    maxLoss: round6(maxLoss),
  };
}

// ===========================================================================
// COPY SKINNING GIUA 2 RIG CUNG TI LE
// ===========================================================================

/**
 * copySkinningBetweenRigs(sourceWeights, sourceSkeleton, targetSkeleton,
 *   opts={}) — copy skinning giua 2 rig cung ti le (cung ten xuong hoac
 *   theo opts.boneMap {tenNguon: tenDich}).
 *   Xuong dich khong co thi weight do bi mat — do luong mat: meanLoss /
 *   maxLoss = tong weight bi mat moi dinh; lossRatio = ti le weight mat
 *   tren tong weight nguon.
 * Tra {weights, mappedBones, missingBones, unmappedSourceBones,
 *   meanLoss, maxLoss, lossRatio, copiedVertices}.
 */
export function copySkinningBetweenRigs(sourceWeights, sourceSkeleton, targetSkeleton, opts = {}) {
  const t0 = nowMs();
  if (!sourceSkeleton || !Array.isArray(sourceSkeleton.bones)) {
    throw new Error('copySkinningBetweenRigs: sourceSkeleton cần bones[]');
  }
  if (!targetSkeleton || !Array.isArray(targetSkeleton.bones)) {
    throw new Error('copySkinningBetweenRigs: targetSkeleton cần bones[]');
  }
  validateWeights(sourceWeights, Number.MAX_SAFE_INTEGER, 'sourceWeights');
  const targetNames = new Set(targetSkeleton.bones.map((b) => b.name));
  const boneMap = opts.boneMap ?? {};
  const mappedBones = [];
  const missingBones = [];
  const weights = {};
  let totalLoss = 0; let maxLoss = 0; let totalSource = 0; let copiedVertices = 0;
  for (const [vi, entry] of Object.entries(sourceWeights)) {
    const out = {};
    let lost = 0;
    for (const [bone, w] of Object.entries(entry)) {
      const targetBone = boneMap[bone] ?? bone;
      if (targetNames.has(targetBone)) out[targetBone] = (out[targetBone] ?? 0) + w;
      else lost += w;
    }
    totalSource += Object.values(entry).reduce((s, w) => s + w, 0);
    const norm = normalizeVertexEntry(out, opts.maxInfluences ?? 8);
    if (norm) {
      weights[vi] = norm;
      copiedVertices++;
      totalLoss += lost; maxLoss = Math.max(maxLoss, lost);
    } else if (lost > 0) {
      totalLoss += lost; maxLoss = Math.max(maxLoss, lost);
    }
  }
  const sourceBones = new Set(Object.values(sourceWeights).flatMap((e) => Object.keys(e)));
  for (const bone of sourceBones) {
    const targetBone = boneMap[bone] ?? bone;
    if (targetNames.has(targetBone)) mappedBones.push({ source: bone, target: targetBone });
    else missingBones.push(bone);
  }
  const vertexCount = Object.keys(sourceWeights).length;
  return {
    weights, mappedBones, missingBones,
    unmappedSourceBones: missingBones,
    meanLoss: vertexCount > 0 ? round6(totalLoss / vertexCount) : 0,
    maxLoss: round6(maxLoss),
    lossRatio: totalSource > 0 ? round6(totalLoss / totalSource) : 0,
    copiedVertices, sourceVertexCount: vertexCount,
    timeMs: round3(nowMs() - t0),
  };
}

// ===========================================================================
// LUU / TAI SKINNING THANH FILE (JSON thuan)
// ===========================================================================

export const SKINNING_FILE_FORMAT = 'riga-skinning';
export const SKINNING_FILE_VERSION = 1;

/**
 * saveSkinning(mesh, skeleton, weights, opts={}) — luu skinning thanh
 *   object JSON thuan (ghi file .json ben ngoai tuy integrator).
 *   opts: {meshName?, skeletonName?, includePositions? (mac dinh true —
 *   luu vi tri dinh de doi chieu khi gan lai), meta?}.
 * Tra object thuan, JSON.stringify/parse duoc.
 */
export function saveSkinning(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh);
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('saveSkinning: skeleton cần bones[]');
  }
  validateWeights(weights, mesh.positions.length, 'weights');
  const boneNames = skeleton.bones.map((b) => b.name);
  const saved = {
    format: SKINNING_FILE_FORMAT,
    version: SKINNING_FILE_VERSION,
    meshName: mesh.name ?? opts.meshName ?? 'mesh',
    skeletonName: opts.skeletonName ?? 'skeleton',
    vertexCount: mesh.positions.length,
    boneNames,
    weights: cloneWeights(weights),
    meta: {
      boundVertices: countBound(weights, mesh.positions.length),
      savedAt: new Date().toISOString(),
      ...(opts.meta || {}),
    },
  };
  if (opts.includePositions !== false) {
    saved.positions = mesh.positions.map((p) => p.map(round6));
  }
  return saved;
}

/** Kiem tra object skinning da luu co hop le khong — tra {ok, errors[]}. */
export function validateSavedSkinning(saved) {
  const errors = [];
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) {
    return { ok: false, errors: ['savedSkinning phải là object'] };
  }
  if (saved.format !== SKINNING_FILE_FORMAT) {
    errors.push(`format phải là '${SKINNING_FILE_FORMAT}', nhận được '${String(saved.format)}'`);
  }
  if (saved.version !== SKINNING_FILE_VERSION) {
    errors.push(`version phải là ${SKINNING_FILE_VERSION}, nhận được '${String(saved.version)}'`);
  }
  if (!Number.isInteger(saved.vertexCount) || saved.vertexCount < 0) {
    errors.push('vertexCount phải là số nguyên >= 0');
  }
  if (!Array.isArray(saved.boneNames)) errors.push('boneNames phải là mảng tên xương');
  if (!saved.weights || typeof saved.weights !== 'object' || Array.isArray(saved.weights)) {
    errors.push('weights phải là object {vertexIndex: {bone: weight}}');
  } else if (Number.isInteger(saved.vertexCount)) {
    try { validateWeights(saved.weights, saved.vertexCount, 'saved.weights'); }
    catch (e) { errors.push(e.message); }
  }
  if (saved.positions !== undefined) {
    if (!Array.isArray(saved.positions) || saved.positions.length !== saved.vertexCount) {
      errors.push(`positions phải là mảng ${saved.vertexCount} đỉnh`);
    } else {
      for (let i = 0; i < saved.positions.length; i++) {
        if (!isVec3(saved.positions[i])) { errors.push(`positions[${i}] phải là [x, y, z]`); break; }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * loadSkinning(saved) — tai skinning tu object JSON (da JSON.parse ben
 *   ngoai). Validate chat; sai thi throw loi ro. Tra ban copy sach.
 */
export function loadSkinning(saved) {
  const { ok, errors } = validateSavedSkinning(saved);
  if (!ok) throw new Error(`loadSkinning: file skinning không hợp lệ — ${errors.join('; ')}`);
  return deepCopy(saved);
}

/** serializeSkinning(saved) => chuoi JSON; parseSkinning(json) => object (co validate). */
export function serializeSkinning(saved) {
  const { ok, errors } = validateSavedSkinning(saved);
  if (!ok) throw new Error(`serializeSkinning: không serialize được skinning lỗi — ${errors.join('; ')}`);
  return JSON.stringify(saved);
}
export function parseSkinning(json) {
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (e) {
    throw new Error(`parseSkinning: JSON không hợp lệ — ${e.message}`);
  }
  return loadSkinning(parsed);
}

/** skinningRoundTrip(saved) => {ok, equal, diffs[]} — kiem tra save->load khop 100%. */
export function skinningRoundTrip(saved) {
  const json = serializeSkinning(saved);
  const loaded = parseSkinning(json);
  const diffs = [];
  if (JSON.stringify(loaded) !== JSON.stringify(saved)) {
    diffs.push('object sau round-trip khác object gốc (so sánh JSON)');
    for (const key of Object.keys(saved)) {
      if (JSON.stringify(loaded[key]) !== JSON.stringify(saved[key])) diffs.push(`khác ở trường '${key}'`);
    }
  }
  return { ok: diffs.length === 0, equal: diffs.length === 0, diffs, jsonBytes: json.length };
}

// ===========================================================================
// GAN SKINNING DA LUU VAO RIG MOI
// ===========================================================================

/**
 * applySavedSkinning(saved, mesh, skeleton, opts={}) — gan skinning da luu
 *   vao rig moi: load + validate, loc xuong theo skeleton moi (xuong
 *   khong co thi bo weight do), chuan hoa lai moi dinh.
 *   Neu file luu co positions thi doi chieu: dinh nao lech hon
 *   opts.maxPositionShiftM (mac dinh 0.05 m) so voi vi tri luu thi ghi
 *   vao shiftedVertices (canh bao, van gan).
 *   Sai so do = weight mat do xuong thieu: meanLoss/maxLoss moi dinh.
 * Tra {weights, appliedBones, missingBones, appliedVertices,
 *   shiftedVertices, meanLoss, maxLoss, timeMs}.
 */
export function applySavedSkinning(saved, mesh, skeleton, opts = {}) {
  const t0 = nowMs();
  const loaded = loadSkinning(saved);
  validateMesh(mesh);
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('applySavedSkinning: skeleton cần bones[]');
  }
  if (mesh.positions.length !== loaded.vertexCount) {
    throw new Error(`applySavedSkinning: mesh hiện tại có ${mesh.positions.length} đỉnh, file lưu ${loaded.vertexCount} đỉnh — không khớp`);
  }
  const targetNames = new Set(skeleton.bones.map((b) => b.name));
  const maxPositionShiftM = opts.maxPositionShiftM ?? 0.05;
  const weights = {};
  const missingBonesSet = new Set();
  const appliedBonesSet = new Set();
  const shiftedVertices = [];
  let totalLoss = 0; let maxLoss = 0; let appliedVertices = 0;
  for (const [vi, entry] of Object.entries(loaded.weights)) {
    const idx = Number(vi);
    const raw = {};
    let lost = 0;
    for (const [bone, w] of Object.entries(entry)) {
      if (targetNames.has(bone)) { raw[bone] = w; appliedBonesSet.add(bone); }
      else { missingBonesSet.add(bone); lost += w; }
    }
    const norm = normalizeVertexEntry(raw, opts.maxInfluences ?? 8);
    if (norm) {
      weights[vi] = norm;
      appliedVertices++;
      totalLoss += lost; maxLoss = Math.max(maxLoss, lost);
    } else if (lost > 0) {
      totalLoss += lost; maxLoss = Math.max(maxLoss, lost);
    }
    if (loaded.positions && loaded.positions[idx]) {
      const shift = vDist(mesh.positions[idx], loaded.positions[idx]);
      if (shift > maxPositionShiftM) {
        shiftedVertices.push({ vertex: idx, shiftMm: round3(shift * 1000) });
      }
    }
  }
  const vertexCount = Object.keys(loaded.weights).length;
  return {
    weights,
    appliedBones: [...appliedBonesSet].sort(),
    missingBones: [...missingBonesSet].sort(),
    appliedVertices,
    shiftedVertices,
    shiftedCount: shiftedVertices.length,
    meanLoss: vertexCount > 0 ? round6(totalLoss / vertexCount) : 0,
    maxLoss: round6(maxLoss),
    timeMs: round3(nowMs() - t0),
  };
}

/**
 * compareWeights(a, b, opts={}) — so 2 bo weight: mean/max abs diff tren
 *   dinh chung + so dinh khac nhau qua nguong opts.threshold (0.001).
 *   Dung de do sai so sau transfer/apply.
 */
export function compareWeights(a, b, opts = {}) {
  const threshold = opts.threshold ?? 0.001;
  const indices = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  let total = 0; let max = 0; let changed = 0; let compared = 0;
  for (const vi of indices) {
    const diff = weightEntryDiff(a?.[vi], b?.[vi]);
    total += diff;
    max = Math.max(max, diff);
    compared++;
    if (diff > threshold) changed++;
  }
  return {
    comparedVertices: compared,
    changedVertices: changed,
    meanAbsDiff: compared > 0 ? round6(total / compared) : 0,
    maxAbsDiff: round6(max),
    threshold,
  };
}

// Re-export dung chung tu module 96 (de integrator chi import 1 cho).
export { boneSegmentsOf, distToSegment };
