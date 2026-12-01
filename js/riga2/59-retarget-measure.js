// 59-retarget-measure.js — RIGA 2.2 (nhóm E)
// Đo chất lượng retarget BẰNG SỐ + retarget preview + hybrid IK/FK retarget.
// ES module thuần: không DOM, không import three, không import module khác
// (toàn bộ toán FK/IK tự chứa trong file — công thức two-bone analytic và
// FK Euler XYZ giống module 09/51, viết lại tại chỗ để module đứng độc lập;
// caller có thể truyền deps.solveTwoBone nếu muốn dùng solver ngoài).
// Clip thuần: {name, duration, fps, procedural, tracks:{bone:{times,
// rotationsDeg, positions?}}}. Đơn vị: mét, độ (Euler XYZ), giây.
//
// LÀM ĐƯỢC (mục 353, 1352, 1354, 1355, 1411, 1480):
// - 353 IK Retarget: đo sai số IK retarget qua hybridIkFkRetarget
//   (sai số đầu chi m trước/sau IK correction).
// - 1352 Hybrid IK/FK Retargeting: retarget FK xong chạy IK correction
//   2-bone lên tay/chân đích, đo sai số trước/sau (m).
// - 1411 Retarget Preview: retargetPreviewAtFrame — bảng sai số
//   nguồn-đích tại 1 frame bất kỳ (không render, chỉ số liệu).
// - 1480 Motion Retargeting: measureRetargetError — sai số góc đích vs
//   nguồn (kỳ vọng = góc nguồn × tỉ lệ map) theo từng frame/xương.
// - 1354/1355 Facial/Finger Retargeting: CHỈ ĐO chất lượng trên mapping
//   do Nhóm D cung cấp (measureRegionRetargetError) — module này KHÔNG
//   bịa profile mặt/ngón, không làm mapping xương mặt/ngón.
// - Foot slide sau retarget (m/bước), jitter sau retarget (°/frame).
//
// GIỚI HẠN (thật):
// - Sai số góc đo theo kỳ vọng "góc nguồn × tỉ lệ dài xương" (quy ước
//   retarget của module 19) — đây là thước đo nhất quán với retarget FK,
//   KHÔNG phải đo mocap hay đo động học thật.
// - Hybrid IK: target đầu chi = vị trí FK của clip nguồn × tỉ lệ chiều
//   cao (xấp xỉ chuẩn); IK chỉ xoay 2 xương mid/end của chain (không dời
//   root/hips); target ngoài tầm với bị clamp và báo clampedFrames.
// - IK correction xoay theo shortest-arc (quaternion tương đương) rồi
//   trích Euler XYZ — với ikWeight < 1 thì nội suy Euler tuyến tính
//   (đủ tốt với delta nhỏ; delta lớn + weight giữa có thể lệch vài độ).
// - Foot slide đo bằng FK thuần — chỉ chính xác khi profile có đủ xương
//   chân và clip có track chân; clip đi tại chỗ (Walk procedural) trượt
//   theo thiết kế, xem ghi chú ở measureFootSlideAfterRetarget.

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function cloneClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip?.tracks ?? {})) {
    const nt = { times: [...(tr.times ?? [])], rotationsDeg: (tr.rotationsDeg ?? []).map((r) => [...r]) };
    if (Array.isArray(tr.positions)) nt.positions = tr.positions.map((p) => [...p]);
    tracks[name] = nt;
  }
  const out = { name: clip?.name ?? 'Clip', duration: clip?.duration ?? 0, fps: clip?.fps ?? 30,
    procedural: clip?.procedural ?? true, tracks };
  if (clip?.retarget) out.retarget = JSON.parse(JSON.stringify(clip.retarget));
  return out;
}
function normMapInput(map) {
  // Nhận kết quả buildBoneMap module 19 ({map, scales}) hoặc object thuần {src:dst}.
  if (map && typeof map === 'object' && map.map && typeof map.map === 'object') {
    return { map: map.map, scales: map.scales ?? {}, unmappedSrc: map.unmappedSrc ?? [] };
  }
  return { map: map ?? {}, scales: {}, unmappedSrc: [] };
}
function sampleVecAt(times, values, t) {
  if (!times?.length || !values?.length) return null;
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[values.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i] || 1);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}

// ---------------------------------------------------------------------------
// FK tối giản (tự chứa): vị trí + ma trận xoay thế giới từng xương.
// Quy ước CONTRACT: xoay xương B xoay các con quanh gốc B;
// pos con = pos cha + R_cha * pos_con; Euler XYZ: R = Rx * Ry * Rz.
// ---------------------------------------------------------------------------
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matVec(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
}
function matT(M) { return [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]]; }
function eulerMatXYZ([rx, ry, rz]) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R);
  const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R);
  const cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(matMul(Rx, Ry), Rz);
}
// Trích Euler XYZ (độ) từ ma trận R = Rx*Ry*Rz. Gimbal (sy ≈ ±1): rx = 0.
function matToEulerXYZ(R) {
  const sy = clamp(R[0][2], -1, 1);
  let rx, ry, rz;
  if (Math.abs(sy) < 0.999999) {
    ry = Math.asin(sy) * R2D;
    rx = Math.atan2(-R[1][2], R[2][2]) * R2D;
    rz = Math.atan2(-R[0][1], R[0][0]) * R2D;
  } else {
    ry = (sy > 0 ? 90 : -90);
    rx = 0;
    rz = Math.atan2(R[1][0], R[1][1]) * R2D;
  }
  return [rx, ry, rz];
}
function sortedBones(profile) {
  const byName = new Map((profile.bones || []).map((b) => [b.name, b]));
  const depth = new Map();
  const getDepth = (b) => {
    if (depth.has(b.name)) return depth.get(b.name);
    depth.set(b.name, 0);
    const d = (!b.parent || !byName.has(b.parent)) ? 0 : getDepth(byName.get(b.parent)) + 1;
    depth.set(b.name, d); return d;
  };
  return [...(profile.bones || [])].sort((a, b) => getDepth(a) - getDepth(b));
}
// FK 1 frame: Map bone -> {pos, R}. Frame i phải có trong mọi track.
export function fkFrame(profile, clip, i) {
  const bones = sortedBones(profile);
  const world = new Map();
  for (const b of bones) {
    const tr = clip.tracks[b.name];
    const rot = tr && tr.rotationsDeg[i] ? tr.rotationsDeg[i] : [0, 0, 0];
    const R = eulerMatXYZ(rot);
    if (!b.parent || !world.has(b.parent)) {
      let pos = b.pos ? [...b.pos] : [0, 0, 0];
      if (b.name === 'hips' && tr && tr.positions && tr.positions[i]) pos = [...tr.positions[i]];
      world.set(b.name, { pos, R });
    } else {
      const p = world.get(b.parent);
      const off = matVec(p.R, b.pos || [0, 0, 0]);
      world.set(b.name, { pos: [p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]], R: matMul(p.R, R) });
    }
  }
  return world;
}
// Vị trí thế giới của 1 xương theo từng frame.
export function fkBonePositions(profile, clip, boneName) {
  const k = Object.keys(clip.tracks ?? {})[0];
  const n = k ? clip.tracks[k].times.length : 0;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const w = fkFrame(profile, clip, i);
    const e = w.get(boneName);
    out[i] = e ? e.pos : null;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Two-bone analytic IK (toán thuần, cùng công thức module 09):
// solveTwoBone(rootPos, midPos, endPos, targetPos, polePos, lenA, lenB)
// Trả {midPos, endPos, target, reachable, clamped, elbowAngleDeg}.
// ---------------------------------------------------------------------------
function vsub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vadd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vscale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vdot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vcross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function vlen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vnorm(a) { const l = vlen(a); return l < 1e-12 ? [0, 0, 0] : vscale(a, 1 / l); }
function poleDirection(rootPos, targetPos, polePos) {
  const axis = vnorm(vsub(targetPos, rootPos));
  let w = vsub(vsub(polePos, rootPos), vscale(axis, vdot(vsub(polePos, rootPos), axis)));
  if (vlen(w) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    w = vsub(alt, vscale(axis, vdot(alt, axis)));
  }
  return vnorm(w);
}
function solveTwoBone(rootPos, midPos, endPos, targetPos, polePos, lenA, lenB) {
  const EPS = 1e-9;
  const toTarget = vsub(targetPos, rootPos);
  const dRaw = vlen(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let reachable = true, clamped = false, d = dRaw;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < minReach) { d = Math.max(minReach, EPS); reachable = false; clamped = true; }
  else if (dRaw < EPS) { d = Math.max(minReach, EPS); reachable = false; clamped = true; }
  const axis = dRaw < EPS ? [0, 0, 1] : vnorm(toTarget);
  const target = vadd(rootPos, vscale(axis, d));
  let bendDir;
  if (polePos) bendDir = poleDirection(rootPos, target, polePos);
  else if (midPos) {
    const m = vsub(midPos, rootPos);
    const perp = vsub(m, vscale(axis, vdot(m, axis)));
    bendDir = vlen(perp) > 1e-9 ? vnorm(perp) : poleDirection(rootPos, target, vadd(rootPos, [0, 0, 1]));
  } else bendDir = poleDirection(rootPos, target, vadd(rootPos, [0, 0, 1]));
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midPosOut = vadd(rootPos, vadd(vscale(axis, lenA * Math.cos(angleA)), vscale(bendDir, lenA * Math.sin(angleA))));
  const elbowAngleDeg = (() => {
    const a = vnorm(vsub(rootPos, midPosOut)), b = vnorm(vsub(target, midPosOut));
    return Math.acos(clamp(vdot(a, b), -1, 1)) * R2D;
  })();
  return { midPos: midPosOut, endPos: [...target], target, reachable, clamped, elbowAngleDeg };
}
// Ma trận xoay shortest-arc đưa vector đơn vị a về b (Rodrigues).
function rotFromTo(a, b) {
  const d = clamp(vdot(a, b), -1, 1);
  if (d > 1 - 1e-9) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  let axis = vcross(a, b);
  let angle;
  if (vlen(axis) < 1e-9) {
    const alt = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    axis = vnorm(vcross(a, alt));
    angle = Math.PI;
  } else { axis = vnorm(axis); angle = Math.acos(d); }
  const [x, y, z] = axis;
  const c = Math.cos(angle), s = Math.sin(angle), C = 1 - c;
  return [
    [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
  ];
}
function lerpAngleDeg(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}

// ---------------------------------------------------------------------------
// 1. Đo sai số retarget (1480): góc đích vs kỳ vọng = góc nguồn × tỉ lệ map.
//    map: kết quả buildBoneMap module 19 hoặc object thuần {src:dst}.
// ---------------------------------------------------------------------------
export function measureRetargetError(sourceClip, retargetedClip, map) {
  const { map: m, scales, unmappedSrc } = normMapInput(map);
  const perBone = {};
  let sum = 0, count = 0, max = 0, worstBone = null, worstFrame = -1;
  const dropped = [];
  const mappedSrcBones = [];
  for (const [src, dst] of Object.entries(m)) {
    const srcTr = sourceClip?.tracks?.[src];
    const dstTr = retargetedClip?.tracks?.[dst];
    if (!srcTr) continue;
    mappedSrcBones.push(src);
    if (!dstTr) { dropped.push(src); continue; }
    const s = scales[src] ?? 1;
    let bSum = 0, bCount = 0, bMax = 0;
    for (let i = 0; i < dstTr.times.length; i++) {
      const t = dstTr.times[i];
      const srcRot = sampleVecAt(srcTr.times, srcTr.rotationsDeg, t);
      if (!srcRot) continue;
      const expected = srcRot.map((v) => v * s);
      const got = dstTr.rotationsDeg[i];
      const err = Math.hypot(...expected.map((v, k) => (got[k] ?? 0) - v));
      bSum += err; bCount += 1;
      if (err > bMax) bMax = err;
      if (err > max) { max = err; worstBone = src; worstFrame = i; }
    }
    perBone[src] = { target: dst, scale: +s.toFixed(4),
      meanErrDeg: bCount ? +(bSum / bCount).toFixed(4) : 0,
      maxErrDeg: +bMax.toFixed(4), frames: bCount };
    sum += bSum; count += bCount;
  }
  const unmappedSrcTracks = Object.keys(sourceClip?.tracks ?? {}).filter((b) => !(b in m));
  const mappedDst = new Set(Object.values(m));
  const extraDst = Object.keys(retargetedClip?.tracks ?? {}).filter((b) => !mappedDst.has(b));
  return {
    meanErrDeg: count ? +(sum / count).toFixed(4) : 0,
    maxErrDeg: +max.toFixed(4),
    worstBone, worstFrame,
    perBone,
    mappedCount: mappedSrcBones.length,
    dropped,
    unmappedSrc: [...new Set([...unmappedSrc, ...unmappedSrcTracks])],
    extraDst,
    framesCompared: count,
    note: 'Kỳ vọng = góc nguồn × tỉ lệ dài xương của map (quy ước module 19).',
  };
}

// ---------------------------------------------------------------------------
// 2. Retarget preview tại 1 frame (1411): bảng sai số nguồn-đích.
//    frame: chỉ số frame (0-based) hoặc {time} (giây).
// ---------------------------------------------------------------------------
export function retargetPreviewAtFrame(sourceClip, retargetedClip, map, frame) {
  const { map: m, scales } = normMapInput(map);
  const dstKeys = Object.keys(retargetedClip?.tracks ?? {});
  const n = dstKeys.length ? retargetedClip.tracks[dstKeys[0]].times.length : 0;
  let idx, time;
  if (typeof frame === 'object' && frame !== null && isNum(frame.time)) {
    time = frame.time;
    const times = retargetedClip.tracks[dstKeys[0]].times;
    idx = times.reduce((best, t, i) => (Math.abs(t - time) < Math.abs(times[best] - time) ? i : best), 0);
  } else {
    idx = clamp(Math.round(frame ?? 0), 0, Math.max(0, n - 1));
    time = dstKeys.length ? retargetedClip.tracks[dstKeys[0]].times[idx] : 0;
  }
  const rows = [];
  let sum = 0, max = 0;
  for (const [src, dst] of Object.entries(m)) {
    const srcTr = sourceClip?.tracks?.[src];
    const dstTr = retargetedClip?.tracks?.[dst];
    if (!srcTr || !dstTr || !dstTr.rotationsDeg[idx]) continue;
    const s = scales[src] ?? 1;
    const srcRot = sampleVecAt(srcTr.times, srcTr.rotationsDeg, time) ?? [0, 0, 0];
    const expected = srcRot.map((v) => +((v * s)).toFixed(3));
    const dstRot = dstTr.rotationsDeg[idx].map((v) => +v.toFixed(3));
    const err = Math.hypot(...expected.map((v, k) => dstRot[k] - v));
    rows.push({ bone: dst, srcBone: src, srcRotDeg: srcRot.map((v) => +v.toFixed(3)),
      expectedRotDeg: expected, dstRotDeg: dstRot, scale: +s.toFixed(4), errDeg: +err.toFixed(4) });
    sum += err; max = Math.max(max, err);
  }
  return {
    frame: idx, time: +time.toFixed(4),
    clipName: retargetedClip?.name ?? null, sourceClipName: sourceClip?.name ?? null,
    rows,
    meanErrDeg: rows.length ? +(sum / rows.length).toFixed(4) : 0,
    maxErrDeg: +max.toFixed(4),
    mappedCount: rows.length,
    note: 'Preview số liệu (không render): so pose nguồn-đích tại frame này.',
  };
}

// ---------------------------------------------------------------------------
// 3. Foot slide sau retarget (m/bước) — FK thuần, theo khoảng tiếp xúc.
//    Walk procedural đi tại chỗ nên trượt theo thiết kế (~0,2 m/bước);
//    số này dùng để SO SÁNH trước/sau retarget, không phải pass/fail tuyệt đối.
// ---------------------------------------------------------------------------
export function measureFootSlideAfterRetarget(clip, profile, { groundY = 0.05, footBones = ['foot_L', 'foot_R'] } = {}) {
  const perFoot = {};
  let totalSlide = 0, totalSteps = 0, totalGround = 0, totalFrames = 0;
  for (const foot of footBones) {
    const pos = fkBonePositions(profile, clip, foot).filter(Boolean);
    totalFrames = Math.max(totalFrames, pos.length);
    let slide = 0, ground = 0, steps = 0, plant = null, intervalMax = 0, maxStep = 0, prev = null;
    for (const p of pos) {
      if (p[1] <= groundY) {
        ground += 1;
        if (!plant) { plant = p; intervalMax = 0; steps += 1; }
        intervalMax = Math.max(intervalMax, Math.hypot(p[0] - plant[0], p[2] - plant[2]));
        if (prev) maxStep = Math.max(maxStep, Math.hypot(p[0] - prev[0], p[2] - prev[2]));
      } else {
        slide += intervalMax; intervalMax = 0; plant = null;
      }
      prev = p;
    }
    slide += intervalMax;
    perFoot[foot] = { slideM: +slide.toFixed(4), steps, groundFrames: ground,
      slidePerStepM: steps ? +(slide / steps).toFixed(4) : 0,
      maxStepM: +maxStep.toFixed(4) };
    totalSlide += slide; totalSteps += steps; totalGround += ground;
  }
  return { perFoot,
    totalSlideM: +totalSlide.toFixed(4),
    steps: totalSteps,
    slidePerStepM: totalSteps ? +(totalSlide / totalSteps).toFixed(4) : 0,
    groundFrames: totalGround, totalFrames,
    note: 'Slide = lệch ngang lớn nhất khỏi điểm đặt chân trong mỗi khoảng tiếp xúc liên tục.' };
}

// ---------------------------------------------------------------------------
// 4. Jitter sau retarget: bước góc trung bình/cực đại giữa 2 frame kề (°).
// ---------------------------------------------------------------------------
export function measureJitterAfterRetarget(clip) {
  const perBone = {};
  let sum = 0, count = 0, max = 0;
  for (const [bone, tr] of Object.entries(clip?.tracks ?? {})) {
    const rots = tr.rotationsDeg ?? [];
    let bSum = 0, bCount = 0, bMax = 0;
    for (let i = 1; i < rots.length; i++) {
      const d = Math.hypot(...rots[i].map((v, k) => v - rots[i - 1][k]));
      bSum += d; bCount += 1; if (d > bMax) bMax = d;
    }
    perBone[bone] = { meanStepDeg: bCount ? +(bSum / bCount).toFixed(4) : 0,
      maxStepDeg: +bMax.toFixed(4), frames: rots.length };
    sum += bSum; count += bCount; if (bMax > max) max = bMax;
  }
  return { perBone,
    meanStepDeg: count ? +(sum / count).toFixed(4) : 0,
    maxStepDeg: +max.toFixed(4),
    note: 'Jitter = bước góc trung bình/cực đại giữa 2 frame kề (độ).' };
}

// ---------------------------------------------------------------------------
// 5. Đo sai số đầu chi (m) của 1 clip ứng viên so với target từ clip nguồn.
//    Dùng chung cho hybrid (đo trước/sau). chains: [{id, root, mid, end,
//    effector, pole?}] — khớp chain: J0=mid, J1=end, J2=effector.
// ---------------------------------------------------------------------------
export function defaultChainsFromProfile(profile) {
  const chains = [];
  for (const [id, ch] of Object.entries(profile?.ikChains ?? {})) {
    if (!ch || typeof ch !== 'object') continue;
    if (!ch.mid || !ch.end || !ch.effector) continue;
    chains.push({ id, root: ch.root ?? null, mid: ch.mid, end: ch.end,
      effector: ch.effector, pole: ch.pole ?? null });
  }
  return chains;
}
function chainLengths(profile, chain) {
  const byName = new Map((profile.bones || []).map((b) => [b.name, b]));
  const endOff = byName.get(chain.end)?.pos ?? [0, -0.3, 0];
  const effOff = byName.get(chain.effector)?.pos ?? [0, -0.3, 0];
  return { lenA: vlen(endOff), lenB: vlen(effOff), endOff, effOff };
}
export function measureEffectorError(clip, sourceClip, sourceProfile, targetProfile, opts = {}) {
  const targetScale = opts.targetScale
    ?? ((targetProfile?.heightM ?? 1) / (sourceProfile?.heightM ?? 1));
  const chains = opts.chains ?? defaultChainsFromProfile(targetProfile);
  const effectorMap = opts.effectorMap ?? {};
  const perChain = {};
  let sum = 0, count = 0, max = 0;
  const n = Math.max(0, ...Object.values(clip?.tracks ?? {}).map((t) => t.times.length));
  const nSrc = Math.max(0, ...Object.values(sourceClip?.tracks ?? {}).map((t) => t.times.length));
  const frames = Math.min(n, nSrc);
  for (const chain of chains) {
    const srcEff = effectorMap[chain.effector] ?? chain.effector;
    const srcPos = fkBonePositions(sourceProfile, sourceClip, srcEff);
    const dstPos = fkBonePositions(targetProfile, clip, chain.effector);
    if (!srcPos[0] || !dstPos[0]) {
      perChain[chain.id] = { available: false, reason: `thiếu track/FK cho effector ${chain.effector} (nguồn ${srcEff}).` };
      continue;
    }
    let cSum = 0, cMax = 0, cCount = 0;
    for (let i = 0; i < frames; i++) {
      if (!srcPos[i] || !dstPos[i]) continue;
      const target = srcPos[i].map((v) => v * targetScale);
      const err = Math.hypot(...target.map((v, k) => dstPos[i][k] - v));
      cSum += err; cCount += 1; if (err > cMax) cMax = err;
    }
    perChain[chain.id] = { available: true, effector: chain.effector, sourceEffector: srcEff,
      meanErrM: cCount ? +(cSum / cCount).toFixed(4) : 0,
      maxErrM: +cMax.toFixed(4), frames: cCount };
    sum += cSum; count += cCount; if (cMax > max) max = cMax;
  }
  return { meanErrM: count ? +(sum / count).toFixed(4) : 0,
    maxErrM: +max.toFixed(4), framesCompared: count, perChain, targetScale: +targetScale.toFixed(4) };
}

// ---------------------------------------------------------------------------
// 6. Hybrid IK/FK retarget (1352, 353): FK retarget xong, IK correction
//    2-bone lên tay/chân đích, đo sai số đầu chi trước/sau (m).
//    sourceClip: clip nguồn (profile nguồn). retargetedClip: kết quả FK
//    retarget (module 19) trên profile đích. Target đầu chi = FK nguồn
//    × targetScale (mặc định tỉ lệ chiều cao đích/nguồn).
// ---------------------------------------------------------------------------
export function hybridIkFkRetarget(sourceClip, retargetedClip, sourceProfile, targetProfile, opts = {}) {
  const ikWeight = opts.ikWeight ?? 1;
  if (!(ikWeight >= 0 && ikWeight <= 1)) throw new Error('hybridIkFkRetarget: ikWeight phải trong [0,1].');
  const targetScale = opts.targetScale
    ?? ((targetProfile?.heightM ?? 1) / (sourceProfile?.heightM ?? 1));
  const chains = opts.chains ?? defaultChainsFromProfile(targetProfile);
  const effectorMap = opts.effectorMap ?? {};
  const solveTwoBoneFn = opts.solveTwoBone ?? solveTwoBone;
  const before = measureEffectorError(retargetedClip, sourceClip, sourceProfile, targetProfile,
    { targetScale, chains, effectorMap });

  const out = cloneClip(retargetedClip);
  out.name = `${retargetedClip.name ?? 'clip'}_hybrid`;
  const byName = new Map((targetProfile.bones || []).map((b) => [b.name, b]));
  const n = Math.max(0, ...Object.values(out.tracks).map((t) => t.times.length));
  const nSrc = Math.max(0, ...Object.values(sourceClip?.tracks ?? {}).map((t) => t.times.length));
  const frames = Math.min(n, nSrc);
  const chainReport = [];
  let correctedFrames = 0, clampedFrames = 0;

  for (const chain of chains) {
    const srcEff = effectorMap[chain.effector] ?? chain.effector;
    const srcPos = fkBonePositions(sourceProfile, sourceClip, srcEff);
    if (!srcPos[0]) { chainReport.push({ id: chain.id, skipped: true, reason: `không FK được effector nguồn ${srcEff}.` }); continue; }
    const trMid = out.tracks[chain.mid];
    const trEnd = out.tracks[chain.end];
    if (!trMid || !trEnd) { chainReport.push({ id: chain.id, skipped: true, reason: `thiếu track ${chain.mid} hoặc ${chain.end} trong clip đích.` }); continue; }
    const { lenA, lenB, endOff, effOff } = chainLengths(targetProfile, chain);
    if (!(lenA > 0 && lenB > 0)) { chainReport.push({ id: chain.id, skipped: true, reason: 'độ dài đoạn chain <= 0.' }); continue; }
    const r0Seg1 = vnorm(endOff); // hướng nghỉ đoạn J0->J1 trong frame xương mid
    const r0Seg2 = vnorm(effOff); // hướng nghỉ đoạn J1->J2 trong frame xương end
    let chainFrames = 0, chainClamped = 0;
    for (let i = 0; i < frames; i++) {
      const w = fkFrame(targetProfile, out, i);
      const j0 = w.get(chain.mid)?.pos;
      const j1 = w.get(chain.end)?.pos;
      const j2 = w.get(chain.effector)?.pos;
      if (!j0 || !j1 || !j2 || !srcPos[i]) continue;
      const target = srcPos[i].map((v) => v * targetScale);
      const pole = chain.pole ?? null;
      const solved = solveTwoBoneFn(j0, j1, j2, target, pole, lenA, lenB);
      if (solved.clamped) chainClamped += 1;
      // Hướng đoạn hiện tại (world) và hướng đích.
      const RmidW = w.get(chain.mid).R;
      const RendW = w.get(chain.end).R;
      const parentName = byName.get(chain.mid)?.parent;
      const RparentW = parentName && w.get(parentName) ? w.get(parentName).R : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const curDir1 = matVec(RmidW, r0Seg1);
      const wantDir1 = vnorm(vsub(solved.midPos, j0));
      const Q1 = rotFromTo(vnorm(curDir1), wantDir1);
      const RmidW2 = matMul(Q1, RmidW);
      const RmidLocal2 = matMul(matT(RparentW), RmidW2);
      const eulerMid = matToEulerXYZ(RmidLocal2);
      // Đoạn 2: dùng frame mid ĐÃ sửa làm parent.
      const curDir2 = matVec(RendW, r0Seg2);
      const wantDir2 = vnorm(vsub(solved.endPos, solved.midPos));
      const Q2 = rotFromTo(vnorm(curDir2), wantDir2);
      const RendW2 = matMul(Q2, RendW);
      const RendLocal2 = matMul(matT(RmidW2), RendW2);
      const eulerEnd = matToEulerXYZ(RendLocal2);
      // Blend theo ikWeight (nội suy góc ngắn nhất từng trục).
      for (let k = 0; k < 3; k++) {
        trMid.rotationsDeg[i][k] = +(lerpAngleDeg(trMid.rotationsDeg[i][k], eulerMid[k], ikWeight)).toFixed(4);
        trEnd.rotationsDeg[i][k] = +(lerpAngleDeg(trEnd.rotationsDeg[i][k], eulerEnd[k], ikWeight)).toFixed(4);
      }
      chainFrames += 1;
    }
    correctedFrames += chainFrames;
    clampedFrames += chainClamped;
    chainReport.push({ id: chain.id, effector: chain.effector, frames: chainFrames, clampedFrames: chainClamped,
      meanBeforeM: before.perChain[chain.id]?.meanErrM ?? null,
      meanAfterM: null });
  }

  const after = measureEffectorError(out, sourceClip, sourceProfile, targetProfile,
    { targetScale, chains, effectorMap });
  for (const r of chainReport) {
    if (r.skipped) continue;
    r.meanAfterM = after.perChain[r.id]?.meanErrM ?? null;
  }
  const improvementPct = before.meanErrM > 0
    ? +((1 - after.meanErrM / before.meanErrM) * 100).toFixed(1) : 0;
  return {
    clip: out,
    before, after,
    improvementPct,
    correctedFrames, clampedFrames,
    chains: chainReport,
    ikWeight, targetScale: +targetScale.toFixed(4),
    note: 'IK correction xoay 2 xương mid/end mỗi chain; root/hips không dời. Target = FK nguồn × tỉ lệ chiều cao.',
  };
}

// ---------------------------------------------------------------------------
// 7. Đo chất lượng retarget vùng mặt/ngón (1354/1355) — CHỈ ĐO.
//    regionBones: danh sách xương mặt/ngón theo mapping Nhóm D cung cấp
//    (vd ['jaw','brow_L','index_1_L',...]). Không bịa profile/mapping mới:
//    xương nào không có trong clip nguồn thì liệt kê unmapped, và nếu
//    không có xương vùng nào trong clip thì trả available:false trung thực.
// ---------------------------------------------------------------------------
export function measureRegionRetargetError(sourceClip, retargetedClip, map, regionBones, region = 'facial') {
  const bones = Array.isArray(regionBones) ? regionBones : [];
  const present = bones.filter((b) => sourceClip?.tracks?.[b]);
  if (!present.length) {
    return { available: false, region,
      reason: `Clip nguồn không có xương ${region} nào trong danh sách mapping (${bones.join(', ') || 'rỗng'}) — không đo được, không bịa kết quả.` };
  }
  const { map: m, scales } = normMapInput(map);
  const subMap = {};
  for (const b of present) if (m[b]) subMap[b] = m[b];
  if (!Object.keys(subMap).length) {
    return { available: false, region,
      reason: `Mapping Nhóm D chưa map xương ${region} nào trong clip (${present.join(', ')}) — chờ mapping, không đo được.` };
  }
  const err = measureRetargetError(sourceClip, retargetedClip, { map: subMap, scales });
  return { available: true, region, ...err,
    regionBones: present,
    unmappedRegionBones: bones.filter((b) => !present.includes(b) || !subMap[b]),
    note: `Đo chất lượng retarget ${region} trên mapping Nhóm D (${Object.keys(subMap).length} xương đã map).` };
}
