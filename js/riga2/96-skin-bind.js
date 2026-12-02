// 96-skin-bind.js — RIGA 2.4 SKINNING NANG CAP: GAN MESH VOI SKELETON
//   (vuot 2.060 muc — pha mo rong theo yeu cau user, integrator noi UI sau)
// Lam gi: logic THUAN gan (bind) mesh voi skeleton + quan ly bind +
//   chat luong sau gan + gan tung phan + hien thi (ham thuan, chua ve
//   viewport). KHONG DOM, KHONG three, KHONG fetch/localStorage, KHONG
//   mutate input (weights/mesh/skeleton tra ban moi).
// Quy uoc du lieu (giong module 28):
//   mesh = { positions: [[x,y,z],...] (m), indices: [i0,i1,i2,...]?,
//            name?: string }
//   skeleton = { bones: [{name, parent, pos:[x,y,z] (m, vi tri DAU xuong
//            tuyet doi), lengthM (m), rollDeg?, role?, deform?}] } — module 27.
//   weights = { vertexIndex: { boneName: w } } — w 0..1, tong moi dinh ≈ 1.
//   Huong xuong = head -> con dau tien; khong con thi cha -> xuong;
//   khong co ca hai thi [0,1,0]; tail = head + dir * lengthM (module 89).
// Moi cach bind tra {weights, boundVertices, unboundVertices, timeMs,
//   method} + chi tiet rieng (vd perBone, smoothness).
// Gioi han (noi truoc, khong giau):
//   - Heat diffusion la mo phong lan weight tren do thi ke (adjacency tu
//     indices, hoac kNN theo vi tri khi khong co indices) — KHONG phai
//     giai phuong trinh nhiet PDE that tren be mat; do muot = do chenh
//     weight trung binh giua dinh ke nhau.
//   - Bind pose chi luu vi tri dinh + vi tri dau xuong (JSON thuan);
//     khong luu ma tran/quaternion — khoi phuc = gan lai dung vi tri da luu.
//   - Kiem bien dang xoay khop test 90° la LBS don gian (xoay quanh head
//     xuong, truc Z mac dinh): do do lech dinh so voi xoay cung (rigid)
//     cua xuong chu dao — khong phai mo phong co/khop that.
//   - Vung co the (zones/parts) suy tu ten xuong + vi tri tuong doi
//     (moc neck/hips/shoulder tu skeleton): mesh khong co ten xuong
//     chuan thi vung roi ve 'torso' theo vi tri.
// Dung lai (import, chi doc / goi, KHONG sua): module 27 (normalizeSkeleton),
//   module 89 (boneDirectionOf, boneTailOf, rotateVecByAxisAngle),
//   module 28 (cloneWeightData — dinh dang weights).

import { normalizeSkeleton } from './27-bone-factory.js';
import { boneDirectionOf, boneTailOf, rotateVecByAxisAngle } from './89-bone-direction.js';
import { cloneWeightData } from './28-weight-paint.js';

// --- helper noi bo -----------------------------------------------------------

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function round3(n) { const r = Math.round(n * 1000) / 1000; return r === 0 ? 0 : r; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vDist(a, b) { return vLen(vSub(a, b)); }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}

/** Khoang cach tu diem p toi doan thang a-b (m). */
export function distToSegment(p, a, b) {
  const ab = vSub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-12) return vDist(p, a);
  const t = clamp(dot(vSub(p, a), ab) / l2, 0, 1);
  return vDist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]);
}

function validateMesh(mesh) {
  if (!mesh || !Array.isArray(mesh.positions) || mesh.positions.length === 0) {
    throw new Error('mesh cần positions [[x,y,z],...] không rỗng');
  }
  for (let i = 0; i < mesh.positions.length; i++) {
    if (!isVec3(mesh.positions[i])) throw new Error(`mesh.positions[${i}] phải là [x, y, z] hữu hạn`);
  }
  if (mesh.indices !== undefined && mesh.indices !== null) {
    if (!Array.isArray(mesh.indices) || mesh.indices.some((i) => !Number.isInteger(i) || i < 0 || i >= mesh.positions.length)) {
      throw new Error('mesh.indices phải là mảng chỉ số hợp lệ trong positions');
    }
  }
}

function validateSkeleton(skeleton) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  if (!skel.bones || skel.bones.length === 0) throw new Error('skeleton cần ít nhất 1 xương');
  return skel;
}

/**
 * boneSegmentsOf(skeleton) => [{name, head:[x,y,z], tail:[x,y,z], lengthM}]
 * Head = pos; tail = head + dir * lengthM (module 89). Xuong 0 do dai
 * thi tail = head (doan suy bien, khoang cach = toi head).
 */
export function boneSegmentsOf(skeleton) {
  const skel = validateSkeleton(skeleton);
  return skel.bones.map((bone) => ({
    name: bone.name,
    head: [...bone.pos],
    tail: boneTailOf(skel, bone).map(round6),
    lengthM: isNum(bone.lengthM) ? bone.lengthM : 0,
    deform: bone.deform === true || bone.role === 'deform',
  }));
}

/** Xuong deform de gan (neu co xuong deform thi chi dung chung; khong co thi dung tat ca). */
function bindableSegments(skeleton, opts = {}) {
  const segs = boneSegmentsOf(skeleton);
  if (opts.onlyDeform === false) return segs;
  const deform = segs.filter((s) => s.deform);
  return deform.length > 0 ? deform : segs;
}

/** Sap xep xuong theo khoang cach tu dinh p toi doan xuong (gan -> xa). */
function bonesByDistance(p, segments) {
  return segments
    .map((s) => ({ name: s.name, dist: distToSegment(p, s.head, s.tail), head: s.head, tail: s.tail }))
    .sort((a, b) => a.dist - b.dist);
}

function cloneWeights(weights) {
  const out = {};
  for (const [vi, w] of Object.entries(weights || {})) out[vi] = { ...w };
  return out;
}

/** Chuan hoa 1 dinh: bo weight <= 0, cat toi maxInfluences xuong manh nhat, tong ve 1. */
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

function perBoneCounts(weights) {
  const counts = {};
  for (const entry of Object.values(weights)) {
    for (const bone of Object.keys(entry)) counts[bone] = (counts[bone] ?? 0) + 1;
  }
  return counts;
}

/** Ket qua bind chuan: {weights, boundVertices, unboundVertices, timeMs, method, ...extra}. */
function bindResult(weights, vertexCount, timeMs, method, extra = {}) {
  const bound = countBound(weights, vertexCount);
  return {
    weights, boundVertices: bound, unboundVertices: vertexCount - bound,
    timeMs: round3(timeMs), method, vertexCount, perBone: perBoneCounts(weights), ...extra,
  };
}

// ===========================================================================
// 6 CACH BIND
// ===========================================================================

export const BIND_METHODS = Object.freeze([
  { id: 'closest', name: 'Gắn theo xương gần nhất', measure: 'số đỉnh gắn được + xương chiếm nhiều nhất' },
  { id: 'distance', name: 'Gắn theo khoảng cách có trọng số', measure: 'số đỉnh gắn được + số influence trung bình' },
  { id: 'heat', name: 'Gắn lan truyền nhiệt (heat diffusion)', measure: 'thời gian + độ mượt (chênh weight đỉnh kề)' },
  { id: 'zones', name: 'Gắn theo vùng cơ thể', measure: 'số đỉnh gắn được từng vùng' },
  { id: 'manual', name: 'Gắn thủ công (chọn mesh + chọn xương)', measure: 'số đỉnh gắn thủ công + xương đã chọn' },
  { id: 'batch', name: 'Gắn nhiều mesh cùng lúc', measure: 'tổng đỉnh gắn được + thời gian từng mesh' },
]);

/**
 * bindClosestBone(mesh, skeleton, opts={}) — cach 1.
 * Moi dinh gan 100% vao xuong co doan thang gan dinh nhat. Nhanh nhat,
 * bien cung (ranh gioi giua 2 xuong dot ngot).
 * opts: {onlyDeform? (mac dinh true — chi xuong deform neu co)}.
 */
export function bindClosestBone(mesh, skeleton, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  const segments = bindableSegments(skeleton, opts);
  if (segments.length === 0) throw new Error('bindClosestBone: skeleton không có xương nào để gắn');
  const weights = {};
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const nearest = bonesByDistance(mesh.positions[vi], segments)[0];
    weights[String(vi)] = { [nearest.name]: 1 };
  }
  return bindResult(weights, mesh.positions.length, nowMs() - t0, 'closest');
}

/**
 * bindDistanceWeighted(mesh, skeleton, opts={}) — cach 2.
 * Weight ti le 1/(d + eps)^power tren k xuong gan nhat, chuan hoa ve 1.
 * opts: {k? (mac dinh 4), power? (mac dinh 2), eps? (mac dinh 0.01 m),
 *   maxInfluences? (mac dinh 4), minWeight? (mac dinh 0.01 — bo nho hon),
 *   onlyDeform?}.
 */
export function bindDistanceWeighted(mesh, skeleton, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  const segments = bindableSegments(skeleton, opts);
  if (segments.length === 0) throw new Error('bindDistanceWeighted: skeleton không có xương nào để gắn');
  const k = opts.k ?? 4;
  const power = opts.power ?? 2;
  const eps = opts.eps ?? 0.01;
  const maxInfluences = opts.maxInfluences ?? 4;
  const minWeight = opts.minWeight ?? 0.01;
  if (!Number.isInteger(k) || k < 1) throw new Error('bindDistanceWeighted: k phải là số nguyên >= 1');
  if (!(power > 0)) throw new Error('bindDistanceWeighted: power phải > 0');
  const weights = {};
  let totalInfluences = 0;
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const near = bonesByDistance(mesh.positions[vi], segments).slice(0, k);
    const raw = {};
    for (const b of near) raw[b.name] = 1 / Math.pow(b.dist + eps, power);
    const sum = Object.values(raw).reduce((s, w) => s + w, 0);
    const entry = {};
    for (const [bone, w] of Object.entries(raw)) {
      const nw = w / sum;
      if (nw >= minWeight) entry[bone] = nw;
    }
    const norm = normalizeVertexEntry(entry, maxInfluences);
    if (norm) { weights[String(vi)] = norm; totalInfluences += Object.keys(norm).length; }
  }
  const bound = countBound(weights, mesh.positions.length);
  return bindResult(weights, mesh.positions.length, nowMs() - t0, 'distance', {
    meanInfluences: bound > 0 ? round3(totalInfluences / bound) : 0,
  });
}

/** Do thi ke dinh: tu indices (tam giac) hoac kNN theo vi tri (k=6). */
export function buildAdjacency(mesh, kNearest = 6) {
  const n = mesh.positions.length;
  const adj = Array.from({ length: n }, () => new Set());
  if (Array.isArray(mesh.indices) && mesh.indices.length >= 3) {
    for (let t = 0; t + 2 < mesh.indices.length; t += 3) {
      const [a, b, c] = [mesh.indices[t], mesh.indices[t + 1], mesh.indices[t + 2]];
      adj[a].add(b); adj[a].add(c); adj[b].add(a); adj[b].add(c); adj[c].add(a); adj[c].add(b);
    }
  } else {
    for (let i = 0; i < n; i++) {
      const ds = [];
      for (let j = 0; j < n; j++) {
        if (i !== j) ds.push([vDist(mesh.positions[i], mesh.positions[j]), j]);
      }
      ds.sort((a, b) => a[0] - b[0]);
      for (const [, j] of ds.slice(0, kNearest)) { adj[i].add(j); adj[j].add(i); }
    }
  }
  return adj.map((s) => [...s]);
}

/**
 * meanNeighborWeightDelta(weights, adjacency) — do muot: trung binh
 * |w_dinh - w_ke| tren moi canh ke (tong tren moi xuong). Cang nho cang muot.
 */
export function meanNeighborWeightDelta(weights, adjacency) {
  let total = 0; let count = 0;
  for (let i = 0; i < adjacency.length; i++) {
    for (const j of adjacency[i]) {
      if (j <= i) continue;
      const wi = weights[String(i)] || {};
      const wj = weights[String(j)] || {};
      const bones = new Set([...Object.keys(wi), ...Object.keys(wj)]);
      let d = 0;
      for (const b of bones) d += Math.abs((wi[b] ?? 0) - (wj[b] ?? 0));
      total += d; count++;
    }
  }
  return count > 0 ? round6(total / count) : 0;
}

/**
 * bindHeatDiffusion(mesh, skeleton, opts={}) — cach 3.
 * Mo phong lan nhiet: gieo weight 1.0 tai dinh gan nhat moi xuong (nguon
 * nhiet), cac dinh con 0; lap N vong: moi dinh lay trung binh weight cua
 * dinh ke (giam theo he so diffusion), roi chuan hoa ve 1. Do thoi gian
 * + do muot truoc/sau.
 * opts: {iterations? (mac dinh 20), diffusion? (mac dinh 0.5 — phan
 *   weight lay tu ke moi vong), maxInfluences? (mac dinh 4),
 *   minWeight? (mac dinh 0.01), seedMethod? ('closest' mac dinh)}.
 */
export function bindHeatDiffusion(mesh, skeleton, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  const segments = bindableSegments(skeleton, opts);
  if (segments.length === 0) throw new Error('bindHeatDiffusion: skeleton không có xương nào để gắn');
  const iterations = opts.iterations ?? 20;
  const diffusion = opts.diffusion ?? 0.5;
  const maxInfluences = opts.maxInfluences ?? 4;
  const minWeight = opts.minWeight ?? 0.01;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('bindHeatDiffusion: iterations phải là số nguyên >= 1');
  if (!(diffusion > 0 && diffusion <= 1)) throw new Error('bindHeatDiffusion: diffusion phải trong (0, 1]');
  const n = mesh.positions.length;
  const adjacency = buildAdjacency(mesh);
  const boneNames = segments.map((s) => s.name);
  // Gieo: moi dinh nhan weight 1 vao xuong gan nhat (nguon nhiet).
  let field = Array.from({ length: n }, () => ({}));
  for (let vi = 0; vi < n; vi++) {
    const nearest = bonesByDistance(mesh.positions[vi], segments)[0];
    field[vi] = { [nearest.name]: 1 };
  }
  const seedWeights = {};
  for (let vi = 0; vi < n; vi++) seedWeights[String(vi)] = { ...field[vi] };
  const smoothnessBefore = meanNeighborWeightDelta(seedWeights, adjacency);
  // Lan: moi vong, dinh moi = (1-diffusion)*cu + diffusion*trung binh ke.
  for (let it = 0; it < iterations; it++) {
    const next = Array.from({ length: n }, () => ({}));
    for (let vi = 0; vi < n; vi++) {
      const acc = { ...field[vi] };
      const nbrs = adjacency[vi];
      if (nbrs.length > 0) {
        const avg = {};
        for (const j of nbrs) {
          for (const [b, w] of Object.entries(field[j])) avg[b] = (avg[b] ?? 0) + w / nbrs.length;
        }
        for (const b of new Set([...Object.keys(acc), ...Object.keys(avg)])) {
          acc[b] = (1 - diffusion) * (acc[b] ?? 0) + diffusion * (avg[b] ?? 0);
        }
      }
      next[vi] = acc;
    }
    field = next;
  }
  const weights = {};
  for (let vi = 0; vi < n; vi++) {
    const entry = {};
    for (const [bone, w] of Object.entries(field[vi])) {
      if (w >= minWeight) entry[bone] = w;
    }
    const norm = normalizeVertexEntry(entry, maxInfluences);
    if (norm) weights[String(vi)] = norm;
  }
  const smoothnessAfter = meanNeighborWeightDelta(weights, adjacency);
  return bindResult(weights, n, nowMs() - t0, 'heat', {
    iterations, diffusion, smoothnessBefore, smoothnessAfter,
    smoothnessImprovementPct: smoothnessBefore > 0
      ? round3((1 - smoothnessAfter / smoothnessBefore) * 100) : 0,
    boneNames,
  });
}

// --- Vung co the ------------------------------------------------------------

/** Ten vung + mau xuong nhan dang theo ten (khong phan biet hoa/thuong). */
export const BODY_ZONE_BONE_PATTERNS = Object.freeze({
  head: [/head/, /neck/, /skull/, /face/, /jaw/],
  torso: [/spine/, /chest/, /hips/, /pelvis/, /torso/, /abdomen/, /waist/],
  arm_L: [/arm.*_l\b/, /_l.*arm/, /shoulder.*_l/, /hand.*_l/, /elbow.*_l/, /wrist.*_l/],
  arm_R: [/arm.*_r\b/, /_r.*arm/, /shoulder.*_r/, /hand.*_r/, /elbow.*_r/, /wrist.*_r/],
  leg_L: [/leg.*_l\b/, /_l.*leg/, /thigh.*_l/, /shin.*_l/, /knee.*_l/, /foot.*_l/, /ankle.*_l/],
  leg_R: [/leg.*_r\b/, /_r.*leg/, /thigh.*_r/, /shin.*_r/, /knee.*_r/, /foot.*_r/, /ankle.*_r/],
});

export const BODY_ZONES = Object.freeze(['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R']);

/** zoneOfBone(boneName) => vung theo ten xuong; khong khop mau nao thi 'torso'. */
export function zoneOfBone(boneName) {
  const lower = String(boneName).toLowerCase();
  for (const [zone, patterns] of Object.entries(BODY_ZONE_BONE_PATTERNS)) {
    if (patterns.some((re) => re.test(lower))) return zone;
  }
  return 'torso';
}

/**
 * zoneLandmarks(skeleton) => moc vi tri de phan vung dinh:
 *   {neckY, hipY, shoulderXL, shoulderXR} — tu head xuong neck/head,
 *   hips, vai L/R. Thieu moc thi null (vung dinh roi ve xuong gan nhat).
 */
export function zoneLandmarks(skeleton) {
  const skel = validateSkeleton(skeleton);
  const byName = new Map(skel.bones.map((b) => [b.name.toLowerCase(), b]));
  const find = (re) => skel.bones.find((b) => re.test(b.name.toLowerCase()));
  const neck = find(/neck/) || find(/head/);
  const hips = find(/hips/) || find(/pelvis/);
  const shoulderL = find(/shoulder.*_l/) || find(/upperarm.*_l/) || find(/arm.*_l/);
  const shoulderR = find(/shoulder.*_r/) || find(/upperarm.*_r/) || find(/arm.*_r/);
  return {
    neckY: neck ? neck.pos[1] : null,
    hipY: hips ? hips.pos[1] : null,
    shoulderXL: shoulderL ? shoulderL.pos[0] : null,
    shoulderXR: shoulderR ? shoulderR.pos[0] : null,
    neckBone: neck ? neck.name : null,
    hipsBone: hips ? hips.name : null,
  };
}

/**
 * zoneOfVertex(pos, landmarks) => vung cua dinh theo vi tri tuong doi moc:
 *   y >= neckY -> head; y < hipY -> chan (x < 0: leg_L, x >= 0: leg_R);
 *   giua neckY va hipY: |x| vuot vai -> tay (x < 0: arm_L, x >= 0: arm_R),
 *   con lai torso. Thieu moc -> null (caller roi ve xuong gan nhat).
 */
export function zoneOfVertex(pos, landmarks) {
  if (!landmarks || landmarks.neckY === null || landmarks.hipY === null) return null;
  const [x, y] = pos;
  if (y >= landmarks.neckY) return 'head';
  if (y < landmarks.hipY) return x < 0 ? 'leg_L' : 'leg_R';
  const shoulderX = Math.max(
    Math.abs(landmarks.shoulderXL ?? 0), Math.abs(landmarks.shoulderXR ?? 0),
  );
  if (shoulderX > 0 && Math.abs(x) > shoulderX * 0.8) return x < 0 ? 'arm_L' : 'arm_R';
  return 'torso';
}

/**
 * bindBodyPartZones(mesh, skeleton, opts={}) — cach 4.
 * Moi dinh thuoc vung nao thi chi gan xuong cua vung do (distance-weighted
 * trong vung). Dinh khong xac dinh duoc vung (thieu moc) thi gan xuong gan
 * nhat toan skeleton. opts giong bindDistanceWeighted + {zones?} (danh
 * sach vung cho phep; mac dinh ca 6).
 */
export function bindBodyPartZones(mesh, skeleton, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  const segments = bindableSegments(skeleton, opts);
  if (segments.length === 0) throw new Error('bindBodyPartZones: skeleton không có xương nào để gắn');
  const landmarks = zoneLandmarks(skeleton);
  const allowedZones = opts.zones ?? [...BODY_ZONES];
  const byZone = {};
  for (const s of segments) {
    const z = zoneOfBone(s.name);
    if (!byZone[z]) byZone[z] = [];
    byZone[z].push(s);
  }
  const k = opts.k ?? 4;
  const power = opts.power ?? 2;
  const eps = opts.eps ?? 0.01;
  const maxInfluences = opts.maxInfluences ?? 4;
  const minWeight = opts.minWeight ?? 0.01;
  const weights = {};
  const perZone = {};
  for (const z of BODY_ZONES) perZone[z] = { vertices: 0, bound: 0 };
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const pos = mesh.positions[vi];
    let zone = zoneOfVertex(pos, landmarks);
    if (zone === null || !allowedZones.includes(zone)) zone = null;
    let pool = zone && byZone[zone] && byZone[zone].length > 0 ? byZone[zone] : segments;
    if (zone) perZone[zone].vertices++;
    const near = bonesByDistance(pos, pool).slice(0, k);
    const raw = {};
    for (const b of near) raw[b.name] = 1 / Math.pow(b.dist + eps, power);
    const sum = Object.values(raw).reduce((s, w) => s + w, 0);
    const entry = {};
    for (const [bone, w] of Object.entries(raw)) {
      const nw = w / sum;
      if (nw >= minWeight) entry[bone] = nw;
    }
    const norm = normalizeVertexEntry(entry, maxInfluences);
    if (norm) {
      weights[String(vi)] = norm;
      if (zone) perZone[zone].bound++;
    }
  }
  return bindResult(weights, mesh.positions.length, nowMs() - t0, 'zones', { perZone, landmarks });
}

/**
 * bindManual(mesh, skeleton, vertexIndices, boneNames, opts={}) — cach 5.
 * Gan thu cong: dinh da chon gan vao xuong da chon. Weight chia deu neu
 * khong truyen opts.weights ({bone: w}); neu co thi dung so do (chuan hoa
 * ve 1). Cac dinh khong chon giu nguyen (opts.existingWeights giu lai).
 * opts: {weights?, existingWeights?, maxInfluences?}.
 */
export function bindManual(mesh, skeleton, vertexIndices, boneNames, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  const skel = validateSkeleton(skeleton);
  const known = new Set(skel.bones.map((b) => b.name));
  if (!Array.isArray(vertexIndices) || vertexIndices.length === 0) {
    throw new Error('bindManual: vertexIndices phải là mảng chỉ số đỉnh không rỗng');
  }
  if (!Array.isArray(boneNames) || boneNames.length === 0) {
    throw new Error('bindManual: boneNames phải là mảng tên xương không rỗng');
  }
  for (const vi of vertexIndices) {
    if (!Number.isInteger(vi) || vi < 0 || vi >= mesh.positions.length) {
      throw new Error(`bindManual: chỉ số đỉnh ${vi} ngoài mesh (0..${mesh.positions.length - 1})`);
    }
  }
  for (const b of boneNames) {
    if (!known.has(b)) throw new Error(`bindManual: không có xương '${b}' trong skeleton`);
  }
  const weights = cloneWeights(opts.existingWeights || {});
  let entry;
  if (opts.weights) {
    const raw = {};
    for (const b of boneNames) {
      if (isNum(opts.weights[b]) && opts.weights[b] > 0) raw[b] = opts.weights[b];
    }
    if (Object.keys(raw).length === 0) throw new Error('bindManual: opts.weights không có weight > 0 cho xương đã chọn');
    entry = normalizeVertexEntry(raw, opts.maxInfluences ?? boneNames.length);
  } else {
    entry = {};
    for (const b of boneNames) entry[b] = round6(1 / boneNames.length);
  }
  const uniqueVerts = [...new Set(vertexIndices)];
  for (const vi of uniqueVerts) weights[String(vi)] = { ...entry };
  return bindResult(weights, mesh.positions.length, nowMs() - t0, 'manual', {
    selectedVertices: uniqueVerts.length, selectedBones: [...boneNames], weightsPerVertex: { ...entry },
  });
}

/**
 * bindBatch(meshes, skeleton, opts={}) — cach 6.
 * Gan nhieu mesh cung luc bang cung 1 cach (opts.method: 'closest' |
 * 'distance' | 'heat' | 'zones', mac dinh 'distance'). Tra tong hop +
 * ket qua tung mesh.
 */
export function bindBatch(meshes, skeleton, opts = {}) {
  const t0 = nowMs();
  if (!Array.isArray(meshes) || meshes.length === 0) {
    throw new Error('bindBatch: meshes phải là mảng mesh không rỗng');
  }
  const method = opts.method ?? 'distance';
  const fn = { closest: bindClosestBone, distance: bindDistanceWeighted, heat: bindHeatDiffusion, zones: bindBodyPartZones }[method];
  if (!fn) throw new Error(`bindBatch: method phải là một trong: closest, distance, heat, zones — nhận được '${method}'`);
  const results = meshes.map((mesh, i) => {
    const r = fn(mesh, skeleton, opts);
    return { index: i, name: mesh.name ?? `mesh_${i}`, ...r };
  });
  const totalVertices = results.reduce((s, r) => s + r.vertexCount, 0);
  const totalBound = results.reduce((s, r) => s + r.boundVertices, 0);
  return {
    method, meshCount: meshes.length, totalVertices, totalBoundVertices: totalBound,
    totalUnboundVertices: totalVertices - totalBound,
    timeMs: round3(nowMs() - t0), results,
  };
}

/** bind(mesh, skeleton, method, opts?) — dispatcher 4 cach tu dong (manual/batch goi rieng). */
export function bind(mesh, skeleton, method = 'distance', opts = {}) {
  const fn = { closest: bindClosestBone, distance: bindDistanceWeighted, heat: bindHeatDiffusion, zones: bindBodyPartZones }[method];
  if (!fn) throw new Error(`bind: method phải là một trong: closest, distance, heat, zones — nhận được '${method}'`);
  return fn(mesh, skeleton, opts);
}

// ===========================================================================
// QUAN LY BIND: unbind / rebind / bind pose
// ===========================================================================

/**
 * unbind(mesh, weights) — go mesh khoi skeleton, GIU NGUYEN tu the:
 *   tra weights rong + pose truoc/sau (chinh la positions cua mesh) +
 *   do lech pose = 0 (khong dinh nao doi vi tri).
 */
export function unbind(mesh, weights) {
  validateMesh(mesh);
  const poseBefore = mesh.positions.map((p) => [...p]);
  const poseAfter = mesh.positions.map((p) => [...p]);
  let maxDeviationMm = 0;
  for (let i = 0; i < poseBefore.length; i++) {
    maxDeviationMm = Math.max(maxDeviationMm, vDist(poseBefore[i], poseAfter[i]) * 1000);
  }
  return {
    weights: {}, boundVertices: 0, unboundVertices: mesh.positions.length,
    removedVertices: countBound(weights || {}, mesh.positions.length),
    poseBefore, poseAfter, poseDeviationMm: round6(maxDeviationMm), poseKept: maxDeviationMm === 0,
  };
}

/**
 * rebind(mesh, skeleton, oldWeights, opts={}) — gan lai sau khi sua
 * xuong/mesh. Mac dinh dung distance-weighted; opts.method chon cach khac.
 * Tra ket qua bind moi + so dinh doi weight so voi cu (changedVertices)
 * + sai so weight trung binh/toi da tren dinh doi.
 */
export function rebind(mesh, skeleton, oldWeights, opts = {}) {
  const result = bind(mesh, skeleton, opts.method ?? 'distance', opts);
  const old = oldWeights || {};
  let changedVertices = 0;
  let totalAbsDiff = 0; let maxAbsDiff = 0; let compared = 0;
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const a = old[String(vi)] || {};
    const b = result.weights[String(vi)] || {};
    const bones = new Set([...Object.keys(a), ...Object.keys(b)]);
    let diff = 0;
    for (const bone of bones) diff += Math.abs((a[bone] ?? 0) - (b[bone] ?? 0));
    if (diff > 1e-9) {
      changedVertices++;
      totalAbsDiff += diff; maxAbsDiff = Math.max(maxAbsDiff, diff); compared++;
    }
  }
  return {
    ...result,
    changedVertices,
    meanWeightDiff: compared > 0 ? round6(totalAbsDiff / compared) : 0,
    maxWeightDiff: round6(maxAbsDiff),
  };
}

/**
 * captureBindPose(mesh, skeleton, opts={}) — chup/luu tu the bind (JSON thuan).
 * Luu: vi tri dinh, vi tri dau + tail tung xuong, ten mesh/skeleton.
 * Tra object thuan, JSON.stringify duoc.
 */
export function captureBindPose(mesh, skeleton, opts = {}) {
  validateMesh(mesh);
  const skel = validateSkeleton(skeleton);
  const segments = boneSegmentsOf(skel);
  return {
    format: 'riga-bind-pose',
    version: 1,
    meshName: mesh.name ?? opts.meshName ?? 'mesh',
    skeletonName: opts.skeletonName ?? 'skeleton',
    vertexCount: mesh.positions.length,
    // Luu toa do CHINH XAC (khong lam tron) de khoi phuc tra ve dung 100%.
    positions: mesh.positions.map((p) => [...p]),
    bones: segments.map((s) => ({ name: s.name, head: [...s.head], tail: [...s.tail], lengthM: s.lengthM })),
    capturedAt: new Date().toISOString(),
  };
}

/**
 * restoreBindPose(bindPose, currentMesh, currentSkeleton) — khoi phuc
 * bind pose 1 bam: tra mesh/skeleton ve dung vi tri da luu + do do lech
 * sau khoi phuc (muc tieu = 0: moi dinh va dau xuong trung khop bind pose);
 * maxBoneDeviationBeforeMm = do lech xuong TRUOC khi khoi phuc.
 */
export function restoreBindPose(bindPose, currentMesh, currentSkeleton) {
  if (!bindPose || bindPose.format !== 'riga-bind-pose' || !Array.isArray(bindPose.positions)) {
    throw new Error('restoreBindPose: bindPose không phải object bind pose hợp lệ (format riga-bind-pose)');
  }
  validateMesh(currentMesh);
  const skel = validateSkeleton(currentSkeleton);
  if (currentMesh.positions.length !== bindPose.vertexCount) {
    throw new Error(`restoreBindPose: mesh hiện tại có ${currentMesh.positions.length} đỉnh, bind pose lưu ${bindPose.vertexCount} đỉnh — không khớp`);
  }
  const restoredMesh = { ...deepCopy(currentMesh), positions: bindPose.positions.map((p) => [...p]) };
  const boneByName = new Map(bindPose.bones.map((b) => [b.name, b]));
  const restoredSkeleton = deepCopy(skel);
  // Do lech TRUOC khi khoi phuc (rig da dich bao xa so voi bind pose).
  let maxBoneDeviationBeforeMm = 0;
  for (const bone of restoredSkeleton.bones) {
    const saved = boneByName.get(bone.name);
    if (!saved) continue;
    maxBoneDeviationBeforeMm = Math.max(maxBoneDeviationBeforeMm, vDist(bone.pos, saved.head) * 1000);
  }
  for (const bone of restoredSkeleton.bones) {
    const saved = boneByName.get(bone.name);
    if (!saved) continue;
    bone.pos = [...saved.head];
    if (isNum(saved.lengthM) && saved.lengthM > 0) bone.lengthM = saved.lengthM;
  }
  // Do lech SAU khi khoi phuc: dinh + dau xuong khoi phuc so voi bind pose
  // (= 0 theo cau truc — khoi phuc la gan lai dung vi tri da luu).
  let maxVertexDeviationMm = 0;
  for (let i = 0; i < bindPose.positions.length; i++) {
    maxVertexDeviationMm = Math.max(maxVertexDeviationMm, vDist(restoredMesh.positions[i], bindPose.positions[i]) * 1000);
  }
  let maxBoneDeviationMm = 0;
  for (const bone of restoredSkeleton.bones) {
    const saved = boneByName.get(bone.name);
    if (!saved) continue;
    maxBoneDeviationMm = Math.max(maxBoneDeviationMm, vDist(bone.pos, saved.head) * 1000);
  }
  return {
    mesh: restoredMesh, skeleton: restoredSkeleton,
    maxVertexDeviationMm: round6(maxVertexDeviationMm),
    maxBoneDeviationMm: round6(maxBoneDeviationMm),
    maxBoneDeviationBeforeMm: round6(maxBoneDeviationBeforeMm),
    restoredVertices: bindPose.vertexCount,
    restoredBones: restoredSkeleton.bones.filter((b) => boneByName.has(b.name)).length,
    missingBones: restoredSkeleton.bones.filter((b) => !boneByName.has(b.name)).map((b) => b.name),
  };
}

/**
 * changeBindPose(oldBindPose, newMesh, newSkeleton, opts={}) — doi bind
 * pose khi doi rig: chup bind pose moi tu mesh/rig moi + bao cao xuong
 * doi/thay doi so voi bind pose cu.
 */
export function changeBindPose(oldBindPose, newMesh, newSkeleton, opts = {}) {
  if (!oldBindPose || oldBindPose.format !== 'riga-bind-pose') {
    throw new Error('changeBindPose: oldBindPose không phải bind pose hợp lệ');
  }
  const newBindPose = captureBindPose(newMesh, newSkeleton, opts);
  const oldBones = new Map((oldBindPose.bones || []).map((b) => [b.name, b]));
  const changedBones = [];
  const addedBones = [];
  for (const b of newBindPose.bones) {
    const old = oldBones.get(b.name);
    if (!old) { addedBones.push(b.name); continue; }
    const headShiftMm = round3(vDist(b.head, old.head) * 1000);
    const lengthDeltaMm = round3((b.lengthM - old.lengthM) * 1000);
    if (headShiftMm > 0.001 || Math.abs(lengthDeltaMm) > 0.001) {
      changedBones.push({ bone: b.name, headShiftMm, lengthDeltaMm });
    }
  }
  const removedBones = (oldBindPose.bones || []).filter((b) => !newBindPose.bones.some((n) => n.name === b.name)).map((b) => b.name);
  const vertexCountChanged = newBindPose.vertexCount !== oldBindPose.vertexCount;
  return {
    oldBindPose, newBindPose, changedBones, addedBones, removedBones, vertexCountChanged,
    vertexCountBefore: oldBindPose.vertexCount, vertexCountAfter: newBindPose.vertexCount,
  };
}

// ===========================================================================
// CHAT LUONG SAU GAN
// ===========================================================================

/**
 * deformTest90(mesh, skeleton, weights, opts={}) — xoay khop test 90° (LBS):
 *   chon xuong test (opts.testBone, mac dinh xuong co nhieu dinh nhat),
 *   xoay 90° quanh head xuong theo truc opts.axis ('z' mac dinh).
 *   Vi tri moi = sum w_i * R_i * (p - head_i) + head_i (chi xuong test xoay,
 *   xuong khac giu nguyen). Do: dinh lech lon nhat/trung binh (mm) +
 *   "stretch": lech so voi xoay cung (rigid) cua xuong chu dao — dinh nao
 *   stretch > opts.stretchThresholdMm (mac dinh 5 mm) la dinh loi.
 */
export function deformTest90(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh);
  const segments = boneSegmentsOf(skeleton);
  const segByName = new Map(segments.map((s) => [s.name, s]));
  const perBone = perBoneCounts(weights || {});
  let testBone = opts.testBone;
  if (!testBone) {
    const entries = Object.entries(perBone).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) throw new Error('deformTest90: weights rỗng — không có xương nào để xoay test');
    testBone = entries[0][0];
  }
  const seg = segByName.get(testBone);
  if (!seg) throw new Error(`deformTest90: không có xương '${testBone}' trong skeleton`);
  const axis = opts.axis ?? 'z';
  const angleDeg = opts.angleDeg ?? 90;
  const head = seg.head;
  const axisVec = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
  const rotate = (p) => {
    const rel = vSub(p, head);
    return vAdd(head, rotateVecByAxisAngle(rel, axisVec, angleDeg));
  };
  const stretchThresholdMm = opts.stretchThresholdMm ?? 5;
  let maxDispMm = 0; let totalDispMm = 0; let moved = 0;
  let maxStretchMm = 0; const stretchedVertices = [];
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const entry = (weights || {})[String(vi)];
    if (!entry || Object.keys(entry).length === 0) continue;
    const p = mesh.positions[vi];
    // LBS: xuong test xoay, xuong khac dung yen.
    let deformed = [0, 0, 0];
    for (const [bone, w] of Object.entries(entry)) {
      if (!segByName.has(bone)) continue;
      // Xuong test xoay quanh head cua no; xuong khac dung yen (dong gop = p).
      const contrib = bone === testBone ? rotate(p) : p;
      deformed = vAdd(deformed, vScale(contrib, w));
    }
    const dispMm = vDist(p, deformed) * 1000;
    maxDispMm = Math.max(maxDispMm, dispMm);
    totalDispMm += dispMm; moved++;
    // Rigid cua xuong chu dao: xoay toan bo dinh theo xuong co weight lon nhat.
    const dominant = Object.entries(entry).sort((a, b) => b[1] - a[1])[0][0];
    const rigid = dominant === testBone ? rotate(p) : p;
    const stretchMm = vDist(deformed, rigid) * 1000;
    maxStretchMm = Math.max(maxStretchMm, stretchMm);
    if (stretchMm > stretchThresholdMm) stretchedVertices.push({ vertex: vi, stretchMm: round3(stretchMm), dominantBone: dominant });
  }
  return {
    testBone, axis, angleDeg,
    affectedVertices: moved,
    maxDisplacementMm: round3(maxDispMm),
    meanDisplacementMm: moved > 0 ? round3(totalDispMm / moved) : 0,
    maxStretchMm: round3(maxStretchMm),
    stretchedVertices, stretchedCount: stretchedVertices.length,
    stretchThresholdMm,
  };
}

/**
 * auditBind(mesh, skeleton, weights, opts={}) — kiem tra mesh sau bind:
 *   - unboundVertices: dinh khong gan xuong nao;
 *   - farBoneVertices: dinh gan xuong cach xa hon opts.maxDistanceM
 *     (mac dinh 0.15 m) — do khoang cach toi doan xuong co weight lon nhat;
 *   - overInfluencedVertices: dinh co > opts.maxInfluences (mac dinh 4) xuong;
 *   - unnormalizedVertices: tong weight lech 1 qua opts.tolerance (mac dinh 0.01);
 *   - bonesWithoutWeights: xuong deform CO CON ma khong co dinh nao
 *     (xuong la nhu hand/foot khong co dinh la binh thuong — ghi rieng
 *     o leafBonesWithoutWeights, khong tinh loi);
 *   - deformTest: deformTest90 (neu co weights).
 */
export function auditBind(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh);
  const segments = boneSegmentsOf(skeleton);
  const segByName = new Map(segments.map((s) => [s.name, s]));
  const maxDistanceM = opts.maxDistanceM ?? 0.15;
  const maxInfluences = opts.maxInfluences ?? 4;
  const tolerance = opts.tolerance ?? 0.01;
  const w = weights || {};
  const unboundVertices = [];
  const farBoneVertices = [];
  const overInfluencedVertices = [];
  const unnormalizedVertices = [];
  const usedBones = new Set();
  const hasChildren = new Set();
  for (const b of (skeleton.bones || [])) {
    if (b.parent) hasChildren.add(b.parent);
  }
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const entry = w[String(vi)];
    if (!entry || Object.keys(entry).length === 0) { unboundVertices.push(vi); continue; }
    const bones = Object.keys(entry);
    for (const b of bones) usedBones.add(b);
    if (bones.length > maxInfluences) overInfluencedVertices.push({ vertex: vi, influences: bones.length });
    const sum = Object.values(entry).reduce((s, x) => s + x, 0);
    if (Math.abs(sum - 1) > tolerance) unnormalizedVertices.push({ vertex: vi, sum: round6(sum) });
    const dominant = bones.sort((a, b) => entry[b] - entry[a])[0];
    const seg = segByName.get(dominant);
    if (seg) {
      const d = distToSegment(mesh.positions[vi], seg.head, seg.tail);
      if (d > maxDistanceM) farBoneVertices.push({ vertex: vi, bone: dominant, distanceMm: round3(d * 1000) });
    }
  }
  const bonesWithoutWeights = segments
    .filter((s) => s.deform && !usedBones.has(s.name) && hasChildren.has(s.name))
    .map((s) => s.name);
  // Xuong la (khong co con — vd hand/foot) khong co dinh la binh thuong,
  // khong tinh loi: chi ghi rieng de xem.
  const leafBonesWithoutWeights = segments
    .filter((s) => s.deform && !usedBones.has(s.name) && !hasChildren.has(s.name))
    .map((s) => s.name);
  let deformTest = null;
  if (Object.keys(w).length > 0) {
    try { deformTest = deformTest90(mesh, skeleton, w, opts); } catch { deformTest = null; }
  }
  const issueCount = unboundVertices.length + farBoneVertices.length
    + overInfluencedVertices.length + unnormalizedVertices.length + bonesWithoutWeights.length;
  return {
    vertexCount: mesh.positions.length,
    unboundVertices, unboundCount: unboundVertices.length,
    farBoneVertices, farBoneCount: farBoneVertices.length,
    overInfluencedVertices, overInfluencedCount: overInfluencedVertices.length,
    unnormalizedVertices, unnormalizedCount: unnormalizedVertices.length,
    bonesWithoutWeights, leafBonesWithoutWeights, deformTest, issueCount,
    maxDistanceM, maxInfluences,
  };
}

/** Vung cua dinh de cham diem: dung zoneOfVertex, thieu moc thi 'torso'. */
function regionOfVertex(pos, landmarks) {
  return zoneOfVertex(pos, landmarks) ?? 'torso';
}

/**
 * bindQualityByRegion(mesh, skeleton, weights, opts={}) — bang diem chat
 * luong bind tung vung (dau/than/tay/chan), 0–100 + ly do.
 *   Diem khoi dau 100 moi vung; tru:
 *   - dinh khong gan: -100 * ti le dinh khong gan trong vung;
 *   - dinh gan xuong xa (> maxDistanceM): -50 * ti le;
 *   - dinh stretch > nguong khi xoay test 90°: -50 * ti le;
 *   - do muot kem (chênh weight ke trung binh > 0.5): -20.
 *   Tra {regions: [{region, vertexCount, score, reasons[]}], overall,
 *   worstRegion}. Vung khong co dinh nao thi score=null + ly do ro.
 */
export function bindQualityByRegion(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh);
  validateSkeleton(skeleton);
  const landmarks = zoneLandmarks(skeleton);
  const audit = auditBind(mesh, skeleton, weights, opts);
  const unboundSet = new Set(audit.unboundVertices);
  const farSet = new Set(audit.farBoneVertices.map((f) => f.vertex));
  const stretchedSet = new Set((audit.deformTest?.stretchedVertices ?? []).map((s) => s.vertex));
  const adjacency = buildAdjacency(mesh);
  const smoothness = meanNeighborWeightDelta(weights || {}, adjacency);
  const byRegion = {};
  for (const z of BODY_ZONES) byRegion[z] = [];
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    byRegion[regionOfVertex(mesh.positions[vi], landmarks)].push(vi);
  }
  const regions = [];
  for (const zone of BODY_ZONES) {
    const verts = byRegion[zone];
    if (verts.length === 0) {
      regions.push({ region: zone, vertexCount: 0, score: null, reasons: ['vùng không có đỉnh nào trong mesh'] });
      continue;
    }
    const unbound = verts.filter((v) => unboundSet.has(v)).length;
    const far = verts.filter((v) => farSet.has(v)).length;
    const stretched = verts.filter((v) => stretchedSet.has(v)).length;
    let score = 100;
    const reasons = [];
    if (unbound > 0) {
      score -= 100 * (unbound / verts.length);
      reasons.push(`${unbound}/${verts.length} đỉnh không gắn xương nào`);
    }
    if (far > 0) {
      score -= 50 * (far / verts.length);
      reasons.push(`${far}/${verts.length} đỉnh gắn xương quá xa (>${(opts.maxDistanceM ?? 0.15) * 1000} mm)`);
    }
    if (stretched > 0) {
      score -= 50 * (stretched / verts.length);
      reasons.push(`${stretched}/${verts.length} đỉnh biến dạng khi xoay khớp test 90° (stretch > ${opts.stretchThresholdMm ?? 5} mm)`);
    }
    if (smoothness > 0.5) {
      score -= 20;
      reasons.push(`weight không mượt (chênh đỉnh kề trung bình ${smoothness})`);
    }
    score = Math.max(0, Math.round(score));
    if (reasons.length === 0) reasons.push('không phát hiện lỗi');
    regions.push({ region: zone, vertexCount: verts.length, score, reasons });
  }
  const scored = regions.filter((r) => r.score !== null);
  const overall = scored.length > 0 ? Math.round(scored.reduce((s, r) => s + r.score, 0) / scored.length) : null;
  const worst = scored.length > 0 ? scored.reduce((a, b) => (b.score < a.score ? b : a)) : null;
  return {
    regions, overall, worstRegion: worst ? worst.region : null,
    worstScore: worst ? worst.score : null,
    smoothness, deformTestBone: audit.deformTest?.testBone ?? null,
  };
}

/**
 * rebindErrorRegion(mesh, skeleton, weights, region, opts={}) — chi bind
 * lai dinh loi trong 1 vung: dinh khong gan / gan xa / stretch trong vung
 * duoc gan lai bang distance-weighted (mac dinh) hoac heat (opts.method).
 * Tra weights moi + diem vung truoc/sau + so dinh sua.
 */
export function rebindErrorRegion(mesh, skeleton, weights, region, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  validateSkeleton(skeleton);
  if (!BODY_ZONES.includes(region)) {
    throw new Error(`rebindErrorRegion: region phải là một trong: ${BODY_ZONES.join(', ')} — nhận được '${region}'`);
  }
  const landmarks = zoneLandmarks(skeleton);
  const audit = auditBind(mesh, skeleton, weights, opts);
  const errorSet = new Set([
    ...audit.unboundVertices,
    ...audit.farBoneVertices.map((f) => f.vertex),
    ...(audit.deformTest?.stretchedVertices ?? []).map((s) => s.vertex),
  ]);
  const regionVerts = [];
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    if (regionOfVertex(mesh.positions[vi], landmarks) === region && errorSet.has(vi)) regionVerts.push(vi);
  }
  const beforeQuality = bindQualityByRegion(mesh, skeleton, weights, opts);
  const beforeScore = beforeQuality.regions.find((r) => r.region === region)?.score ?? null;
  if (regionVerts.length === 0) {
    return {
      weights: cloneWeights(weights || {}), fixedVertices: [], fixedCount: 0,
      region, beforeScore, afterScore: beforeScore, improved: false,
      timeMs: round3(nowMs() - t0), reason: 'vùng không có đỉnh lỗi',
    };
  }
  // Gan lai chi dinh loi: dung distance-weighted tren toan mesh roi lay
  // phan dinh loi (de tranh code gan rieng lech quy uoc), hoac heat.
  const fresh = bind(mesh, skeleton, opts.method ?? 'distance', opts);
  const newWeights = cloneWeights(weights || {});
  for (const vi of regionVerts) {
    if (fresh.weights[String(vi)]) newWeights[String(vi)] = { ...fresh.weights[String(vi)] };
    else delete newWeights[String(vi)];
  }
  const afterQuality = bindQualityByRegion(mesh, skeleton, newWeights, opts);
  const afterScore = afterQuality.regions.find((r) => r.region === region)?.score ?? null;
  return {
    weights: newWeights, fixedVertices: regionVerts, fixedCount: regionVerts.length,
    region, beforeScore, afterScore,
    improved: afterScore !== null && beforeScore !== null && afterScore > beforeScore,
    timeMs: round3(nowMs() - t0),
  };
}

// ===========================================================================
// GAN TUNG PHAN (part bind)
// ===========================================================================

/** PART_BONES — bo phan -> mau ten xuong tuong ung (regex, khong phan biet hoa/thuong). */
export const PART_BONES = Object.freeze({
  head: [/head/, /neck/, /skull/, /face/, /jaw/],
  torso: [/spine/, /chest/, /hips/, /pelvis/, /torso/, /abdomen/],
  arm_L: [/arm.*_l\b/, /_l.*arm/, /shoulder.*_l/, /hand.*_l/, /elbow.*_l/, /wrist.*_l/],
  arm_R: [/arm.*_r\b/, /_r.*arm/, /shoulder.*_r/, /hand.*_r/, /elbow.*_r/, /wrist.*_r/],
  leg_L: [/leg.*_l\b/, /_l.*leg/, /thigh.*_l/, /shin.*_l/, /knee.*_l/, /foot.*_l/],
  leg_R: [/leg.*_r\b/, /_r.*leg/, /thigh.*_r/, /shin.*_r/, /knee.*_r/, /foot.*_r/],
  hair: [/hair/],
  cloth: [/cloth/, /skirt/, /robe/, /cape/, /apron/],
});

export const BIND_PARTS = Object.freeze(['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R', 'hair', 'cloth']);

/** PART_FALLBACK_BONES — toc/ao khong co xuong rieng thi gan vao xuong
 *  cua bo phan nen duoi: toc -> xuong dau, ao -> xuong than. */
export const PART_FALLBACK_BONES = Object.freeze({ hair: 'head', cloth: 'torso' });

/** partBonesOf(skeleton, part) => ten xuong thuoc bo phan. */
export function partBonesOf(skeleton, part) {
  const patterns = PART_BONES[part];
  if (!patterns) throw new Error(`partBonesOf: part phải là một trong: ${BIND_PARTS.join(', ')} — nhận được '${part}'`);
  const skel = validateSkeleton(skeleton);
  return skel.bones.filter((b) => patterns.some((re) => re.test(b.name.toLowerCase()))).map((b) => b.name);
}

/** partOfVertex(pos, landmarks) => bo phan cua dinh (hair/cloth khong do duoc tu vi tri -> null). */
export function partOfVertex(pos, landmarks) {
  const zone = zoneOfVertex(pos, landmarks);
  return zone; // head/torso/arm_L/arm_R/leg_L/leg_R; hair/cloth can opts.partVertices
}

/**
 * bindPart(mesh, skeleton, part, opts={}) — gan rieng 1 bo phan.
 *   Dinh thuoc bo phan: head/torso/arm/leg theo vung vi tri; hair/cloth
 *   can opts.partVertices (mang chi so dinh) vi khong do duoc tu vi tri.
 *   Xuong cua bo phan: toc/ao khong co xuong rieng thi fallback ve xuong
 *   cua bo phan nen duoi (toc -> dau, ao -> than; tra fallbackUsed).
 *   Chi gan dinh cua bo phan do bang distance-weighted tren xuong cua
 *   bo phan; dinh khac khong cham (opts.existingWeights giu lai).
 *   Tra {weights, part, vertexCount, boundVertices, timeMs, bones, fallbackUsed}.
 */
export function bindPart(mesh, skeleton, part, opts = {}) {
  const t0 = nowMs();
  validateMesh(mesh);
  validateSkeleton(skeleton);
  if (!BIND_PARTS.includes(part)) {
    throw new Error(`bindPart: part phải là một trong: ${BIND_PARTS.join(', ')} — nhận được '${part}'`);
  }
  const landmarks = zoneLandmarks(skeleton);
  let partVerts;
  if (part === 'hair' || part === 'cloth') {
    if (!Array.isArray(opts.partVertices) || opts.partVertices.length === 0) {
      throw new Error(`bindPart('${part}'): cần opts.partVertices (mảng chỉ số đỉnh) vì tóc/áo không xác định được từ vị trí`);
    }
    partVerts = [...new Set(opts.partVertices)].filter((vi) => Number.isInteger(vi) && vi >= 0 && vi < mesh.positions.length);
  } else {
    partVerts = [];
    for (let vi = 0; vi < mesh.positions.length; vi++) {
      if (partOfVertex(mesh.positions[vi], landmarks) === part) partVerts.push(vi);
    }
  }
  // Xuong cua bo phan: toc/ao khong co xuong rieng thi fallback ve xuong
  // cua bo phan nen duoi (toc -> dau, ao -> than).
  let partBones = partBonesOf(skeleton, part);
  let fallbackUsed = null;
  if (partBones.length === 0 && PART_FALLBACK_BONES[part]) {
    partBones = partBonesOf(skeleton, PART_FALLBACK_BONES[part]);
    fallbackUsed = PART_FALLBACK_BONES[part];
  }
  if (partBones.length === 0) {
    throw new Error(`bindPart: skeleton không có xương nào cho bộ phận '${part}'`);
  }
  if (partVerts.length === 0) {
    return {
      weights: cloneWeights(opts.existingWeights || {}), part, vertexCount: 0,
      boundVertices: 0, unboundVertices: 0, timeMs: round3(nowMs() - t0),
      bones: partBones, fallbackUsed,
      reason: `không có đỉnh nào thuộc bộ phận '${part}'`,
    };
  }
  // Gan distance-weighted chi tren xuong cua bo phan, chi dinh cua bo phan.
  const segments = boneSegmentsOf(skeleton).filter((s) => partBones.includes(s.name));
  const k = opts.k ?? 4;
  const power = opts.power ?? 2;
  const eps = opts.eps ?? 0.01;
  const maxInfluences = opts.maxInfluences ?? 4;
  const minWeight = opts.minWeight ?? 0.01;
  const weights = cloneWeights(opts.existingWeights || {});
  let bound = 0;
  for (const vi of partVerts) {
    const near = bonesByDistance(mesh.positions[vi], segments).slice(0, k);
    const raw = {};
    for (const b of near) raw[b.name] = 1 / Math.pow(b.dist + eps, power);
    const sum = Object.values(raw).reduce((s, w) => s + w, 0);
    const entry = {};
    for (const [bone, w] of Object.entries(raw)) {
      const nw = w / sum;
      if (nw >= minWeight) entry[bone] = nw;
    }
    const norm = normalizeVertexEntry(entry, maxInfluences);
    if (norm) { weights[String(vi)] = norm; bound++; }
  }
  return {
    weights, part, vertexCount: partVerts.length, boundVertices: bound,
    unboundVertices: partVerts.length - bound, timeMs: round3(nowMs() - t0), bones: partBones,
    fallbackUsed,
  };
}

/**
 * bindParts(mesh, skeleton, parts, opts={}) — gan lan luot tung bo phan.
 *   parts: mang ten bo phan (mac dinh ca 8). opts.partVerticesByPart:
 *   {hair: [...], cloth: [...]}. Tra {weights, parts: [{part, vertexCount,
 *   boundVertices, timeMs, enabled:true, bones}], totalTimeMs}.
 */
export function bindParts(mesh, skeleton, parts, opts = {}) {
  const t0 = nowMs();
  const list = parts ?? [...BIND_PARTS];
  let weights = cloneWeights(opts.existingWeights || {});
  const partResults = [];
  for (const part of list) {
    const r = bindPart(mesh, skeleton, part, {
      ...opts,
      existingWeights: weights,
      partVertices: opts.partVerticesByPart?.[part],
    });
    weights = r.weights;
    partResults.push({
      part, vertexCount: r.vertexCount, boundVertices: r.boundVertices,
      unboundVertices: r.unboundVertices, timeMs: r.timeMs, enabled: true,
      bones: r.bones, fallbackUsed: r.fallbackUsed ?? null, reason: r.reason ?? null,
    });
  }
  return { weights, parts: partResults, totalTimeMs: round3(nowMs() - t0) };
}

/**
 * setPartEnabled(allPartWeights, part, enabled) — bat/tat 1 bo phan:
 *   allPartWeights = {part: weights-rieng-cua-phan} (lay tu bindParts tung
 *   phan hoac bindPart rieng). Tat -> bo weight cua phan do, chuan hoa lai
 *   dinh con lai ve 1; bat -> gop lai weight cua phan do.
 *   Tra {weights, enabledParts, disabledParts}.
 */
export function setPartEnabled(allPartWeights, part, enabled) {
  if (!allPartWeights || typeof allPartWeights !== 'object') {
    throw new Error('setPartEnabled: allPartWeights phải là object {part: weights}');
  }
  if (!BIND_PARTS.includes(part)) {
    throw new Error(`setPartEnabled: part phải là một trong: ${BIND_PARTS.join(', ')} — nhận được '${part}'`);
  }
  const enabledParts = [];
  const disabledParts = [];
  const merged = {};
  for (const [p, w] of Object.entries(allPartWeights)) {
    if (p === part && !enabled) { disabledParts.push(p); continue; }
    enabledParts.push(p);
    for (const [vi, entry] of Object.entries(w || {})) {
      merged[vi] = { ...(merged[vi] || {}), ...entry };
    }
  }
  if (enabled && !enabledParts.includes(part)) enabledParts.push(part);
  if (!enabled && !disabledParts.includes(part)) disabledParts.push(part);
  // Chuan hoa lai moi dinh ve tong 1 (sau khi bo 1 phan, dinh con lai co the < 1).
  for (const vi of Object.keys(merged)) {
    const norm = normalizeVertexEntry(merged[vi], 8);
    if (norm) merged[vi] = norm;
    else delete merged[vi];
  }
  return { weights: merged, enabledParts, disabledParts };
}

// ===========================================================================
// HIEN THI (ham thuan — integrator noi viewport sau)
// ===========================================================================

/** Luot mau xanh -> vang -> do theo weight 0..1 (heatmap). */
export function weightToColor(w) {
  const t = clamp(w, 0, 1);
  if (t < 0.5) {
    const u = t / 0.5;
    return [Math.round(0 + 255 * u), Math.round(80 + 175 * u), Math.round(255 - 255 * u)];
  }
  const u = (t - 0.5) / 0.5;
  return [255, Math.round(255 - 255 * u), 0];
}

/**
 * boneInfluenceHeatmap(mesh, weights, boneName, opts={}) — heatmap xuong
 * anh huong sau bind: tra mau tung dinh theo weight tren xuong da chon
 * (xanh = 0, do = 1) + min/max/mean weight + so dinh bi anh huong.
 */
export function boneInfluenceHeatmap(mesh, weights, boneName, opts = {}) {
  validateMesh(mesh);
  if (typeof boneName !== 'string' || boneName === '') {
    throw new Error('boneInfluenceHeatmap: boneName phải là tên xương không rỗng');
  }
  const colors = [];
  let minWeight = Infinity; let maxWeight = -Infinity; let total = 0; let affected = 0;
  for (let vi = 0; vi < mesh.positions.length; vi++) {
    const w = (weights || {})[String(vi)]?.[boneName] ?? 0;
    colors.push(weightToColor(w));
    minWeight = Math.min(minWeight, w);
    maxWeight = Math.max(maxWeight, w);
    total += w;
    if (w > 0) affected++;
  }
  if (mesh.positions.length === 0) { minWeight = 0; maxWeight = 0; }
  return {
    boneName, colors, minWeight: round6(minWeight), maxWeight: round6(maxWeight),
    meanWeight: round6(total / mesh.positions.length),
    affectedVertices: affected, vertexCount: mesh.positions.length,
    colorScale: opts.colorScale ?? 'blue-yellow-red (0 -> 1)',
  };
}

/**
 * compareBindPoseVsCurrent(bindPose, currentPositions) — so mesh o bind
 * pose vs pose hien tai: tra do lech tung dinh (mm) + max/mean + so dinh
 * doi vi tri qua nguong opts.thresholdMm (mac dinh 0.001 mm).
 */
export function compareBindPoseVsCurrent(bindPose, currentPositions, opts = {}) {
  if (!bindPose || !Array.isArray(bindPose.positions)) {
    throw new Error('compareBindPoseVsCurrent: bindPose không có positions');
  }
  if (!Array.isArray(currentPositions) || currentPositions.length !== bindPose.positions.length) {
    throw new Error(`compareBindPoseVsCurrent: currentPositions phải có ${bindPose.positions.length} đỉnh như bind pose`);
  }
  const thresholdMm = opts.thresholdMm ?? 0.001;
  const deviationsMm = [];
  let maxMm = 0; let totalMm = 0; let changed = 0;
  for (let i = 0; i < bindPose.positions.length; i++) {
    if (!isVec3(currentPositions[i])) throw new Error(`compareBindPoseVsCurrent: currentPositions[${i}] phải là [x, y, z]`);
    const d = round6(vDist(bindPose.positions[i], currentPositions[i]) * 1000);
    deviationsMm.push(d);
    maxMm = Math.max(maxMm, d);
    totalMm += d;
    if (d > thresholdMm) changed++;
  }
  return {
    deviationsMm, maxMm: round6(maxMm),
    meanMm: round6(totalMm / deviationsMm.length),
    changedVertices: changed, unchangedVertices: deviationsMm.length - changed,
    vertexCount: deviationsMm.length, thresholdMm,
  };
}

/**
 * bindWarnings(mesh, skeleton, weights, opts={}) — canh bao mesh chua gan /
 * gan sai: tra danh sach {level: 'error'|'warn'|'info', code, message,
 * vertices?}. Muc do: error = chua gan / dinh khong gan / xuong deform
 * khong weight; warn = gan xa / qua influence / chua chuan hoa / stretch;
 * info = tong ket.
 */
export function bindWarnings(mesh, skeleton, weights, opts = {}) {
  validateMesh(mesh);
  const segments = boneSegmentsOf(skeleton);
  const warnings = [];
  const w = weights || {};
  const bound = countBound(w, mesh.positions.length);
  if (bound === 0) {
    warnings.push({
      level: 'error', code: 'NOT_BOUND',
      message: `mesh '${mesh.name ?? 'mesh'}' chưa gắn với skeleton (${mesh.positions.length} đỉnh, 0 đỉnh có weight)`,
      vertices: mesh.positions.map((_, i) => i),
    });
    return warnings;
  }
  const audit = auditBind(mesh, skeleton, w, opts);
  if (audit.unboundCount > 0) {
    warnings.push({
      level: 'error', code: 'UNBOUND_VERTICES',
      message: `${audit.unboundCount}/${mesh.positions.length} đỉnh không gắn xương nào`,
      vertices: audit.unboundVertices,
    });
  }
  if (audit.farBoneCount > 0) {
    warnings.push({
      level: 'warn', code: 'FAR_BONE',
      message: `${audit.farBoneCount} đỉnh gắn xương cách xa hơn ${(opts.maxDistanceM ?? 0.15) * 1000} mm`,
      vertices: audit.farBoneVertices.map((f) => f.vertex),
    });
  }
  if (audit.overInfluencedCount > 0) {
    warnings.push({
      level: 'warn', code: 'TOO_MANY_INFLUENCES',
      message: `${audit.overInfluencedCount} đỉnh có hơn ${opts.maxInfluences ?? 4} xương ảnh hưởng`,
      vertices: audit.overInfluencedVertices.map((f) => f.vertex),
    });
  }
  if (audit.unnormalizedCount > 0) {
    warnings.push({
      level: 'warn', code: 'UNNORMALIZED',
      message: `${audit.unnormalizedCount} đỉnh có tổng weight lệch 1 quá ${opts.tolerance ?? 0.01}`,
      vertices: audit.unnormalizedVertices.map((f) => f.vertex),
    });
  }
  if (audit.bonesWithoutWeights.length > 0) {
    warnings.push({
      level: 'error', code: 'BONE_WITHOUT_WEIGHTS',
      message: `${audit.bonesWithoutWeights.length} xương deform không có đỉnh nào: ${audit.bonesWithoutWeights.join(', ')}`,
      bones: audit.bonesWithoutWeights,
    });
  }
  if (audit.deformTest && audit.deformTest.stretchedCount > 0) {
    warnings.push({
      level: 'warn', code: 'DEFORM_STRETCH',
      message: `${audit.deformTest.stretchedCount} đỉnh biến dạng khi xoay '${audit.deformTest.testBone}' 90° (stretch tối đa ${audit.deformTest.maxStretchMm} mm)`,
      vertices: audit.deformTest.stretchedVertices.map((s) => s.vertex),
    });
  }
  if (warnings.length === 0) {
    warnings.push({
      level: 'info', code: 'BIND_OK',
      message: `bind tốt: ${bound}/${mesh.positions.length} đỉnh gắn, 0 vấn đề`,
    });
  }
  return warnings;
}

/** Kiem tra nhanh mesh da gan chua: {bound, boundVertices, unboundVertices}. */
export function isMeshBound(mesh, weights) {
  validateMesh(mesh);
  const bound = countBound(weights || {}, mesh.positions.length);
  return { bound: bound > 0, boundVertices: bound, unboundVertices: mesh.positions.length - bound };
}

// Re-export dinh dang weight module 28 de integrator dung chung 1 kieu.
export { cloneWeightData };
