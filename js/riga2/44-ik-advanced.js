// 44-ik-advanced.js — RIGA 2.2 (nhom A, L1)
// Lam gi: IK nang cao o muc solver (toan thuan tren mang [x,y,z]):
//   multi-target / priority / weighted / hierarchical IK, hybrid
//   analytic+iterative, position+rotation IK, space switching
//   (local/world/parent), target nang cao (rotation/scale/offset/
//   weight/priority/influence/space/parent/lock/hide/mirror/snap),
//   target keyframe + path, IK debugger (step-through).
// Gioi han:
//   - File DOC LAP, khong import module khac (ke ca 09/10): cac ham
//     vec + FABRIK + two-bone duoc copy cuc bo de tranh vong lap phu
//     thuoc, theo dung convention cua 10-ikfk-blend.js.
//   - Multi-target / whole-body o day giai tung chain doc lap, root moi
//     chain duoc ghim co dinh; rang buoc khop chung giua cac chain
//     (2 chain chia se 1 khop giua) KHONG duoc giai lien ket — muon
//     lien ket cha-con dung solveHierarchicalIk.
//   - Weighted IK tron ket qua giai ve pose nghi theo weight; weight 0
//     giu nguyen khop nhung co the lam end effector khong toi dich —
//     dieu nay duoc tra ve that qua error/converged, khong gia vo.
//   - Position+rotation IK giai dung ca hai chi khi huong dich nhat
//     quan voi vi tri dich (xem solvePositionRotationIk); neu sub-chain
//     truoc khop cuoi khong toi duoc diem penult mong muon thi tra
//     positionError/rotationErrorDeg that, converged:false.
//   - Khong DOM, khong three, khong eval. Don vi met, do.
//   - FEATURE_MAP: 212, 213, 214, 215, 218, 222, 225, 227, 229, 230,
//     231, 232, 233, 234, 238, 239, 240, 241, 243, 244, 246, 247, 248,
//     249, 341, 342, 347, 348, 349 (+ 203, 204, 205, 206, 210, 211,
//     219, 220, 221 duoc cung co them, truoc day chi 🟡).

function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpVec(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * 180 / Math.PI;
}
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`ik-advanced: ${name} phai la [x,y,z] so huu han`);
  }
}
function checkLen(x, name) {
  if (!Number.isFinite(x) || x <= 0) throw new Error(`ik-advanced: ${name} phai > 0`);
}
function checkChain(points, lengths) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('ik-advanced: points can co it nhat 2 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('ik-advanced: lengths.length phai = points.length - 1');
  }
  lengths.forEach((l, i) => checkLen(l, `lengths[${i}]`));
}
const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
// Euler XYZ (do) -> ma tran R = Rz*Ry*Rx (nhu three.js). Ban sao cuc bo.
function eulerToMat(e) {
  const [rx, ry, rz] = e.map((v) => v * DEG);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cy * cz, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [cy * sz, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
}
function matTranspose(A) {
  return [[A[0][0], A[1][0], A[2][0]], [A[0][1], A[1][1], A[2][1]], [A[0][2], A[1][2], A[2][2]]];
}
function matVec(A, v) {
  return [
    A[0][0] * v[0] + A[0][1] * v[1] + A[0][2] * v[2],
    A[1][0] * v[0] + A[1][1] * v[1] + A[1][2] * v[2],
    A[2][0] * v[0] + A[2][1] * v[1] + A[2][2] * v[2],
  ];
}
function poleDirection(rootPos, targetPos, polePos) {
  const axis = norm(sub(targetPos, rootPos));
  let w = sub(sub(polePos, rootPos), scale(axis, dot(sub(polePos, rootPos), axis)));
  if (len(w) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    w = sub(alt, scale(axis, dot(alt, axis)));
  }
  return norm(w);
}
// Two-bone analytic (ban sao cuc bo cua 09, de 44 doc lap).
function solveTwoBoneLocal(rootPos, midPos, targetPos, polePos, lenA, lenB) {
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let reachable = true, clamped = false, d = dRaw;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < Math.max(minReach, 1e-9)) { d = Math.max(minReach, 1e-9); reachable = false; clamped = true; }
  const axis = dRaw < 1e-12 ? [0, 0, 1] : norm(toTarget);
  const target = add(rootPos, scale(axis, d));
  let bendDir;
  if (polePos) bendDir = poleDirection(rootPos, target, polePos);
  else if (midPos) {
    const m = sub(midPos, rootPos);
    const perp = sub(m, scale(axis, dot(m, axis)));
    bendDir = len(perp) > 1e-9 ? norm(perp) : poleDirection(rootPos, target, add(rootPos, [0, 0, 1]));
  } else bendDir = poleDirection(rootPos, target, add(rootPos, [0, 0, 1]));
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midPosOut = add(rootPos, add(scale(axis, lenA * Math.cos(angleA)), scale(bendDir, lenA * Math.sin(angleA))));
  const elbowAngleDeg = angleDeg(sub(rootPos, midPosOut), sub(target, midPosOut));
  return { midPos: midPosOut, endPos: [...target], target, reachable, clamped, elbowAngleDeg };
}
// FABRIK (ban sao cuc bo cua 09). Tra {points, iterations, error, converged, reachable}.
function fabrikLocal(points, target, lengths, iterations = 10, tolerance = 0.001) {
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const root = [...pts[0]];
  if (dist(root, target) > totalLen) {
    const dir = norm(sub(target, root));
    for (let i = 0; i < lengths.length; i++) pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    return { points: pts, iterations: 1, error: dist(pts[pts.length - 1], target), converged: false, reachable: false };
  }
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  for (let it = 0; it < iterations; it++) {
    used = it + 1;
    pts[pts.length - 1] = [...target];
    for (let i = pts.length - 2; i >= 0; i--) {
      const dir = norm(sub(pts[i], pts[i + 1]));
      pts[i] = add(pts[i + 1], scale(dir, lengths[i]));
    }
    pts[0] = [...root];
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(pts[i + 1], pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
    error = dist(pts[pts.length - 1], target);
    if (error <= tolerance) return { points: pts, iterations: used, error, converged: true, reachable: true };
  }
  return { points: pts, iterations: used, error, converged: error <= tolerance, reachable: true };
}

// --- Chain settings (276/277/278/279) --------------------------------------
export const DEFAULT_IK_SETTINGS = Object.freeze({
  maxIterations: 10,
  tolerance: 0.001, // m — position tolerance
  rotationToleranceDeg: 0.5, // do — rotation tolerance (218)
  stretchEnabled: false,
  stretchLimit: 1.15, // toi da 115% tong do dai chain
  preserveBoneLength: true,
  method: 'auto', // 'auto' | 'analytic' | 'fabrik'
  polePos: null,
});
/**
 * createIkSettings(opts) — settings cho solver: maxIterations, tolerance (m),
 * rotationToleranceDeg, stretchEnabled, stretchLimit (>= 1), preserveBoneLength,
 * method ('auto'|'analytic'|'fabrik'), polePos ([x,y,z] hoac null).
 * Throw khi gia tri khong hop le. Tra object moi (khong dong bang).
 */
export function createIkSettings(opts = {}) {
  const s = {
    maxIterations: opts.maxIterations ?? DEFAULT_IK_SETTINGS.maxIterations,
    tolerance: opts.tolerance ?? DEFAULT_IK_SETTINGS.tolerance,
    rotationToleranceDeg: opts.rotationToleranceDeg ?? DEFAULT_IK_SETTINGS.rotationToleranceDeg,
    stretchEnabled: opts.stretchEnabled ?? DEFAULT_IK_SETTINGS.stretchEnabled,
    stretchLimit: opts.stretchLimit ?? DEFAULT_IK_SETTINGS.stretchLimit,
    preserveBoneLength: opts.preserveBoneLength ?? DEFAULT_IK_SETTINGS.preserveBoneLength,
    method: opts.method ?? DEFAULT_IK_SETTINGS.method,
    polePos: opts.polePos ?? null,
  };
  if (!Number.isInteger(s.maxIterations) || s.maxIterations < 1) throw new Error('createIkSettings: maxIterations phai la so nguyen >= 1');
  if (!(s.tolerance > 0)) throw new Error('createIkSettings: tolerance phai > 0');
  if (!(s.rotationToleranceDeg > 0)) throw new Error('createIkSettings: rotationToleranceDeg phai > 0');
  if (!(s.stretchLimit >= 1)) throw new Error('createIkSettings: stretchLimit phai >= 1');
  if (typeof s.stretchEnabled !== 'boolean' || typeof s.preserveBoneLength !== 'boolean') throw new Error('createIkSettings: stretchEnabled/preserveBoneLength phai la boolean');
  if (!['auto', 'analytic', 'fabrik'].includes(s.method)) throw new Error("createIkSettings: method phai la 'auto' | 'analytic' | 'fabrik'");
  if (s.polePos !== null) checkVec(s.polePos, 'polePos');
  return s;
}

// --- Unified chain solve: hybrid analytic + iterative (222, 203/204/205/206) --
function applyStretchToLengths(lengths, target, root, settings) {
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const d = dist(root, target);
  if (!settings.stretchEnabled || d <= totalLen) return { lengths: [...lengths], stretchFactor: 1, stretched: false };
  const want = Math.min(d / totalLen, settings.stretchLimit);
  return { lengths: lengths.map((l) => l * want), stretchFactor: want, stretched: true };
}
/**
 * solveIkChain(points, target, lengths, settings=createIkSettings())
 * Cua chung: chain 2 doan -> analytic two-bone; chain dai hon -> FABRIK.
 * Neu stretchEnabled va dich vuot tam thi keo dai doan toi stretchLimit.
 * Tra {points, error, converged, reachable, method, stretchFactor, stretched, iterations}
 */
export function solveIkChain(points, target, lengths, settings = createIkSettings()) {
  checkChain(points, lengths); checkVec(target, 'target');
  const s = createIkSettings(settings);
  const { lengths: effLengths, stretchFactor, stretched } = applyStretchToLengths(lengths, target, points[0], s);
  if ((s.method === 'analytic' || (s.method === 'auto' && effLengths.length === 2))) {
    const r = solveTwoBoneLocal(points[0], points[1], target, s.polePos, effLengths[0], effLengths[1]);
    return {
      points: [points[0], r.midPos, r.endPos], error: dist(r.endPos, target),
      converged: r.reachable, reachable: r.reachable, method: 'analytic',
      stretchFactor, stretched, iterations: 1, elbowAngleDeg: r.elbowAngleDeg, clamped: r.clamped,
    };
  }
  const r = fabrikLocal(points, target, effLengths, s.maxIterations, s.tolerance);
  return { ...r, method: 'fabrik', stretchFactor, stretched };
}
/** solveFullChainIk(points, target, lengths, settings) — giai toan bo chain (205). */
export function solveFullChainIk(points, target, lengths, settings) {
  return solveIkChain(points, target, lengths, settings);
}
/**
 * solvePartialChainIk(points, target, lengths, startIndex, endIndex, settings)
 * Chi giai doan [startIndex..endIndex] cua chain; cac diem ngoai doan giu nguyen (206).
 * Tra {points (day du), error, converged, reachable, method, ...} nhu solveIkChain.
 */
export function solvePartialChainIk(points, target, lengths, startIndex, endIndex, settings) {
  checkChain(points, lengths); checkVec(target, 'target');
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)
    || startIndex < 0 || endIndex >= points.length || endIndex - startIndex < 1) {
    throw new Error('solvePartialChainIk: can 0 <= startIndex < endIndex < points.length');
  }
  const sub = points.slice(startIndex, endIndex + 1);
  const subLengths = lengths.slice(startIndex, endIndex);
  const r = solveIkChain(sub, target, subLengths, settings);
  const out = points.map((p) => [...p]);
  r.points.forEach((p, i) => { out[startIndex + i] = [...p]; });
  return { ...r, points: out };
}

// --- Weighted IK (212) ------------------------------------------------------
/**
 * solveWeightedIk(points, target, lengths, weights, opts={iterations, tolerance})
 * FABRIK co trong so tung khop: weights[i] (0..1) — khop i chi di chuyen
 * weights[i] phan duong FABRIK tinh ra trong moi vong lap; weights[0]
 * (root) luon bi ghim co dinh. Tra {points, iterations, error, converged,
 * reachable, weights}. weights khong truyen -> tat ca 1.
 */
export function solveWeightedIk(points, target, lengths, weights = null, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const w = weights === null ? points.map(() => 1)
    : weights.map((x) => { if (!Number.isFinite(x) || x < 0 || x > 1) throw new Error('solveWeightedIk: weights phai trong [0,1]'); return x; });
  if (w.length !== points.length) throw new Error('solveWeightedIk: weights.length phai = points.length');
  const iterations = opts.iterations ?? 10;
  const tolerance = opts.tolerance ?? 0.001;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('solveWeightedIk: iterations phai la so nguyen >= 1');
  if (!(tolerance > 0)) throw new Error('solveWeightedIk: tolerance phai > 0');
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const root = [...pts[0]];
  const reachable = dist(root, target) <= totalLen;
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  for (let it = 0; it < iterations; it++) {
    used = it + 1;
    // Backward, co trong so (tru root va end: end luon dat len target).
    pts[pts.length - 1] = [...target];
    for (let i = pts.length - 2; i >= 1; i--) {
      const dir = norm(sub(pts[i], pts[i + 1]));
      const want = add(pts[i + 1], scale(dir, lengths[i]));
      pts[i] = lerpVec(pts[i], want, w[i]);
    }
    // Forward, co trong so (root ghim).
    pts[0] = [...root];
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(pts[i + 1], pts[i]));
      const want = add(pts[i], scale(dir, lengths[i]));
      pts[i + 1] = i + 1 === pts.length - 1 ? [...want] : lerpVec(pts[i + 1], want, w[i + 1]);
    }
    error = dist(pts[pts.length - 1], target);
    if (error <= tolerance) return { points: pts, iterations: used, error, converged: true, reachable, weights: [...w] };
  }
  return { points: pts, iterations: used, error, converged: error <= tolerance, reachable, weights: [...w] };
}

// --- Multi-target IK (213) + priority (215) + chain influence (285/286) -----
/**
 * solveMultiTarget(chains, settings=createIkSettings())
 * chains: [{name, points, lengths, target, weight=1, priority=0}]
 *   weight: influence cua chain (0 = giu pose nghi, 1 = giai het);
 *   priority: so lon giai truoc (ghi vao ket qua; cac chain doc lap nen
 *     thu tu khong doi ket qua rieng, nhung quyet dinh thu tu bao cao
 *     va la co so cho hierarchical o ham ke).
 * Tra {results:[{name, points, error, converged, reachable, weight,
 *   priority}], maxError, allConverged, solvedOrder:[name...]}.
 */
export function solveMultiTarget(chains, settings = createIkSettings()) {
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('solveMultiTarget: chains phai la mang khong rong');
  const s = createIkSettings(settings);
  const order = chains.map((c, i) => ({ c, i }))
    .sort((a, b) => (b.c.priority ?? 0) - (a.c.priority ?? 0) || a.i - b.i);
  const results = new Array(chains.length);
  for (const { c, i } of order) {
    if (!c || !Array.isArray(c.points) || !Array.isArray(c.lengths)) throw new Error(`solveMultiTarget: chains[${i}] thieu points/lengths`);
    checkVec(c.target, `chains[${i}].target`);
    const weight = c.weight ?? 1;
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new Error(`solveMultiTarget: chains[${i}].weight phai trong [0,1]`);
    const solved = solveIkChain(c.points, c.target, c.lengths, s);
    const points = solved.points.map((p, j) => lerpVec(c.points[j], p, weight));
    const error = dist(points[points.length - 1], c.target);
    results[i] = {
      name: c.name ?? `chain_${i}`, points, error,
      converged: error <= s.tolerance, reachable: solved.reachable,
      weight, priority: c.priority ?? 0, method: solved.method,
      stretchFactor: solved.stretchFactor, stretched: solved.stretched,
    };
  }
  return {
    results,
    maxError: Math.max(...results.map((r) => r.error)),
    allConverged: results.every((r) => r.converged),
    solvedOrder: order.map(({ c, i }) => c.name ?? `chain_${i}`),
  };
}

// --- Hierarchical IK (214) --------------------------------------------------
/**
 * solveHierarchicalIk(levels, settings=createIkSettings())
 * levels: [{chains:[{name, points, lengths, target, weight=1, priority=0,
 *   rootFrom:{level, chain}|null}]}] — level sau co root noi vao end cua
 * chain o level truoc (rootFrom chi index level/chain). Giai level 0
 * truoc, roi dich chuyen chain con theo end cua cha truoc khi giai.
 * Tra {levels:[{results:[...]}], maxError, allConverged}.
 */
export function solveHierarchicalIk(levels, settings = createIkSettings()) {
  if (!Array.isArray(levels) || levels.length === 0) throw new Error('solveHierarchicalIk: levels phai la mang khong rong');
  const s = createIkSettings(settings);
  const solvedLevels = [];
  for (let li = 0; li < levels.length; li++) {
    const level = levels[li];
    if (!level || !Array.isArray(level.chains)) throw new Error(`solveHierarchicalIk: levels[${li}].chains phai la mang`);
    const prepared = level.chains.map((c, ci) => {
      if (!c || !Array.isArray(c.points)) throw new Error(`solveHierarchicalIk: levels[${li}].chains[${ci}] thieu points`);
      const pts = c.points.map((p) => [...p]);
      if (c.rootFrom) {
        const { level: pl, chain: pc } = c.rootFrom;
        if (!Number.isInteger(pl) || !Number.isInteger(pc) || pl < 0 || pl >= li
          || !solvedLevels[pl] || !solvedLevels[pl].results[pc]) {
          throw new Error(`solveHierarchicalIk: rootFrom {level:${pl}, chain:${pc}} khong hop le (chi duoc tro ve level truoc)`);
        }
        const parentEnd = solvedLevels[pl].results[pc].points;
        const newRoot = parentEnd[parentEnd.length - 1];
        const delta = sub(newRoot, pts[0]);
        for (let j = 0; j < pts.length; j++) pts[j] = add(pts[j], delta);
      }
      return { ...c, points: pts };
    });
    solvedLevels.push(solveMultiTarget(prepared, s));
  }
  const all = solvedLevels.flatMap((l) => l.results);
  return {
    levels: solvedLevels,
    maxError: Math.max(...all.map((r) => r.error)),
    allConverged: all.every((r) => r.converged),
  };
}

// --- Position + rotation IK (218) -------------------------------------------
/**
 * solvePositionRotationIk(points, targetPos, targetDir, lengths, settings)
 * Giai ca vi tri end effector (== targetPos) va huong doan cuoi
 * (== targetDir, vector don vi mong muon). Cach giai dung:
 *   1. FABRIK vi tri cho toan chain -> biet vi tri penult;
 *   2. penult mong muon = targetPos - targetDir * lenCuoi;
 *   3. FABRIK lai sub-chain [0..n-1] ve penult mong muon;
 *   4. diem cuoi = penult + targetDir * lenCuoi (goc xoay dung tuyet doi).
 * Tra {points, positionError, rotationErrorDeg, converged, reachable,
 *   iterations}. converged khi ca hai sai so <= tolerance /
 *   rotationToleranceDeg. Neu sub-chain khong toi duoc penult thi tra
 *   loi that, converged:false.
 */
export function solvePositionRotationIk(points, targetPos, targetDir, lengths, settings = createIkSettings()) {
  checkChain(points, lengths); checkVec(targetPos, 'targetPos'); checkVec(targetDir, 'targetDir');
  const s = createIkSettings(settings);
  const dir = norm(targetDir);
  if (len(dir) < 1e-12) throw new Error('solvePositionRotationIk: targetDir khong duoc la vector 0');
  const n = points.length;
  const lastLen = lengths[lengths.length - 1];
  const first = solveIkChain(points, targetPos, lengths, s);
  if (!first.reachable) {
    return {
      points: first.points, positionError: first.error,
      rotationErrorDeg: angleDeg(sub(first.points[n - 1], first.points[n - 2]), dir),
      converged: false, reachable: false, iterations: first.iterations ?? 1,
    };
  }
  const wantPenult = sub(targetPos, scale(dir, lastLen));
  const subSolved = fabrikLocal(first.points.slice(0, n - 1), wantPenult, lengths.slice(0, -1), s.maxIterations, s.tolerance);
  const pts = [...subSolved.points, add(subSolved.points[subSolved.points.length - 1], scale(dir, lastLen))];
  const positionError = dist(pts[n - 1], targetPos);
  const rotationErrorDeg = angleDeg(sub(pts[n - 1], pts[n - 2]), dir);
  return {
    points: pts, positionError, rotationErrorDeg,
    converged: positionError <= s.tolerance && rotationErrorDeg <= s.rotationToleranceDeg,
    reachable: true, iterations: (first.iterations ?? 1) + subSolved.iterations,
  };
}

// --- Space switching (219/220/221) ------------------------------------------
/**
 * createIkSpaceFrame(origin, rotDeg=[0,0,0]) — khung tham chieu cho 1 space:
 * world = goc + R * local. Rot la Euler XYZ (do), nhu three.js.
 */
export function createIkSpaceFrame(origin, rotDeg = [0, 0, 0]) {
  checkVec(origin, 'origin'); checkVec(rotDeg, 'rotDeg');
  return { origin: [...origin], rotDeg: [...rotDeg] };
}
function toWorldFrame(point, frame) {
  if (!frame) return [...point];
  return add(frame.origin, matVec(eulerToMat(frame.rotDeg), point));
}
function fromWorldFrame(point, frame) {
  if (!frame) return [...point];
  return matVec(matTranspose(eulerToMat(frame.rotDeg)), sub(point, frame.origin));
}
/**
 * ikSpaceConvert(point, fromSpace, toSpace, frames)
 * frames: {world?: frame, parent?: frame, local?: frame} — frame 'world'
 * mac dinh la identity tai goc. Space: 'world' | 'parent' | 'local'.
 * Round-trip world->parent->world tra ve diem goc (sai so < 1e-9).
 */
export function ikSpaceConvert(point, fromSpace, toSpace, frames = {}) {
  checkVec(point, 'point');
  const spaces = ['world', 'parent', 'local'];
  if (!spaces.includes(fromSpace) || !spaces.includes(toSpace)) {
    throw new Error("ikSpaceConvert: space phai la 'world' | 'parent' | 'local'");
  }
  if (fromSpace === toSpace) return [...point];
  const frameOf = (sp) => (sp === 'world' ? (frames.world ?? null) : (frames[sp] ?? null));
  const worldPt = fromSpace === 'world' ? [...point] : toWorldFrame(point, frameOf(fromSpace));
  return toSpace === 'world' ? worldPt : fromWorldFrame(worldPt, frameOf(toSpace));
}
/** transformIkTargetToWorld(target, frames) — vi tri hieu dung (pos+offset) ve world. */
export function transformIkTargetToWorld(target, frames = {}) {
  if (!target || !Array.isArray(target.position)) throw new Error('transformIkTargetToWorld: target can co position');
  const eff = ikTargetEffectivePosition(target);
  return ikSpaceConvert(eff, target.space ?? 'world', 'world', frames);
}

// --- IK target nang cao (227/229/230/231/232/233/234/238/239/240/241/243/244/246/248/249) ---
/**
 * createIkTargetAdvanced(name, bone, position, opts={})
 * opts: rotationDeg, scale, offset, weight (0..1), priority (int),
 *   influence (0..1), space ('world'|'parent'|'local'), parent (ten bone
 *   hoac null), locked, visible, enabled.
 * Luu ca `initial` (snapshot position/rotation) de resetIkTarget dung.
 */
export function createIkTargetAdvanced(name, bone, position, opts = {}) {
  if (typeof name !== 'string' || !name) throw new Error('createIkTargetAdvanced: name phai la chuoi khong rong');
  if (typeof bone !== 'string' || !bone) throw new Error('createIkTargetAdvanced: bone phai la chuoi khong rong');
  checkVec(position, 'position');
  const rotationDeg = opts.rotationDeg ?? [0, 0, 0];
  const scaleV = opts.scale ?? [1, 1, 1];
  const offset = opts.offset ?? [0, 0, 0];
  checkVec(rotationDeg, 'rotationDeg'); checkVec(scaleV, 'scale'); checkVec(offset, 'offset');
  const weight = opts.weight ?? 1;
  const influence = opts.influence ?? 1;
  if (weight < 0 || weight > 1) throw new Error('createIkTargetAdvanced: weight phai trong [0,1]');
  if (influence < 0 || influence > 1) throw new Error('createIkTargetAdvanced: influence phai trong [0,1]');
  const space = opts.space ?? 'world';
  if (!['world', 'parent', 'local'].includes(space)) throw new Error("createIkTargetAdvanced: space phai la 'world' | 'parent' | 'local'");
  return {
    name, bone, position: [...position], rotationDeg: [...rotationDeg],
    scale: [...scaleV], offset: [...offset], weight, influence,
    priority: opts.priority ?? 0, space,
    parent: opts.parent ?? null,
    locked: !!opts.locked, visible: opts.visible !== false, enabled: opts.enabled !== false,
    type: 'ik-advanced',
    initial: { position: [...position], rotationDeg: [...rotationDeg] },
  };
}
/** ikTargetEffectivePosition(target) — position + offset (240). */
export function ikTargetEffectivePosition(target) {
  if (!target || !Array.isArray(target.position)) throw new Error('ikTargetEffectivePosition: target can co position');
  const off = target.offset ?? [0, 0, 0];
  return add(target.position, off);
}
/** measureTargetDistance(a, b) — khoang cach giua 2 vi tri hieu dung (241). */
export function measureTargetDistance(a, b) {
  return dist(ikTargetEffectivePosition(a), ikTargetEffectivePosition(b));
}
/** rotateIkTarget(target, rotDeg) — cong them Euler (deg), wrap ve [-180,180] (229/238/239). */
export function rotateIkTarget(target, rotDeg) {
  if (!target) throw new Error('rotateIkTarget: target bat buoc');
  if (target.locked) throw new Error(`rotateIkTarget: target '${target.name}' dang locked`);
  checkVec(rotDeg, 'rotDeg');
  return { ...target, rotationDeg: target.rotationDeg.map((v, i) => wrapDeg(v + rotDeg[i])) };
}
/** scaleIkTarget(target, scale) — doi scale, moi thanh phan phai > 0 (230). */
export function scaleIkTarget(target, scaleV) {
  if (!target) throw new Error('scaleIkTarget: target bat buoc');
  checkVec(scaleV, 'scale');
  if (scaleV.some((v) => !(v > 0))) throw new Error('scaleIkTarget: scale phai > 0');
  return { ...target, scale: [...scaleV] };
}
/** lockIkTarget(target, locked=true) / unlock: tra ban sao moi (231). */
export function lockIkTarget(target, locked = true) {
  if (!target) throw new Error('lockIkTarget: target bat buoc');
  return { ...target, locked: !!locked };
}
/** hideIkTarget / showIkTarget (232). */
export function hideIkTarget(target) {
  if (!target) throw new Error('hideIkTarget: target bat buoc');
  return { ...target, visible: false };
}
export function showIkTarget(target) {
  if (!target) throw new Error('showIkTarget: target bat buoc');
  return { ...target, visible: true };
}
/** duplicateIkTarget(target, newName) — ban sao sau, ten moi (233). */
export function duplicateIkTarget(target, newName) {
  if (!target) throw new Error('duplicateIkTarget: target bat buoc');
  if (typeof newName !== 'string' || !newName) throw new Error('duplicateIkTarget: newName phai la chuoi khong rong');
  const copy = JSON.parse(JSON.stringify(target));
  copy.name = newName;
  return copy;
}
/**
 * mirrorIkTarget(target, plane='YZ') — doi xung qua mat phang YZ (x -> -x),
 * XZ (y -> -y) hoac XY (z -> -z); rotation doi dau 2 truc con lai (234).
 */
export function mirrorIkTarget(target, plane = 'YZ') {
  if (!target) throw new Error('mirrorIkTarget: target bat buoc');
  const pos = [...target.position];
  const rot = [...target.rotationDeg];
  if (plane === 'YZ') { pos[0] = -pos[0]; rot[1] = -rot[1]; rot[2] = -rot[2]; }
  else if (plane === 'XZ') { pos[1] = -pos[1]; rot[0] = -rot[0]; rot[2] = -rot[2]; }
  else if (plane === 'XY') { pos[2] = -pos[2]; rot[0] = -rot[0]; rot[1] = -rot[1]; }
  else throw new Error("mirrorIkTarget: plane phai la 'YZ' | 'XZ' | 'XY'");
  const off = [...(target.offset ?? [0, 0, 0])];
  if (plane === 'YZ') off[0] = -off[0];
  if (plane === 'XZ') off[1] = -off[1];
  if (plane === 'XY') off[2] = -off[2];
  return { ...target, position: pos, rotationDeg: rot.map(wrapDeg), offset: off };
}
/** snapIkTarget(target, jointPos) — dat target len dung vi tri khop (235/236 mo rong). */
export function snapIkTarget(target, jointPos) {
  if (!target) throw new Error('snapIkTarget: target bat buoc');
  if (target.locked) throw new Error(`snapIkTarget: target '${target.name}' dang locked`);
  checkVec(jointPos, 'jointPos');
  return { ...target, position: [...jointPos] };
}
/** resetIkTarget(target) — ve position/rotation luc tao (236). */
export function resetIkTarget(target) {
  if (!target || !target.initial) throw new Error('resetIkTarget: target thieu snapshot initial');
  return { ...target, position: [...target.initial.position], rotationDeg: [...target.initial.rotationDeg] };
}
/** deleteIkTarget(map, name) — tra map moi khong co key do (227). */
export function deleteIkTarget(map, name) {
  if (!map || typeof map !== 'object') throw new Error('deleteIkTarget: map bat buoc');
  if (!Object.prototype.hasOwnProperty.call(map, name)) throw new Error(`deleteIkTarget: khong co target '${name}'`);
  const out = { ...map };
  delete out[name];
  return out;
}
/**
 * switchIkTarget(targets, activeName) — chuyen target dang hoat dong (249):
 * targets la map {name: target}; tra {active, previous} (previous = null
 * neu truoc do khong co target nao co enabled=true va visible).
 */
export function switchIkTarget(targets, activeName) {
  if (!targets || typeof targets !== 'object') throw new Error('switchIkTarget: targets bat buoc');
  if (!targets[activeName]) throw new Error(`switchIkTarget: khong co target '${activeName}'`);
  const out = {};
  let previous = null;
  for (const [k, t] of Object.entries(targets)) {
    const isActive = k === activeName;
    if (t.enabled && !isActive && previous === null) previous = t;
    out[k] = { ...t, enabled: isActive };
  }
  return { targets: out, active: out[activeName], previous };
}
/** blendIkTargets(a, b, t) — noi suy position/rotation/weight theo t 0..1 (245 mo rong). */
export function blendIkTargets(a, b, t) {
  if (!a || !b) throw new Error('blendIkTargets: can 2 target');
  const tt = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  return {
    ...a,
    name: `${a.name}->${b.name}`,
    position: lerpVec(a.position, b.position, tt),
    rotationDeg: a.rotationDeg.map((v, i) => wrapDeg(v + (((b.rotationDeg[i] - v + 540) % 360) - 180) * tt)),
    weight: lerp(a.weight ?? 1, b.weight ?? 1, tt),
    influence: lerp(a.influence ?? 1, b.influence ?? 1, tt),
  };
}

// --- Target keyframe + path (341/342/347/348/349) ---------------------------
function checkTargetKeys(keys, name) {
  if (!Array.isArray(keys)) throw new Error(`${name}: keys phai la mang`);
  keys.forEach((k, i) => {
    if (!k || !Number.isFinite(k.time) || !Array.isArray(k.position)) throw new Error(`${name}: keys[${i}] can {time, position}`);
    checkVec(k.position, `${name}: keys[${i}].position`);
  });
}
/**
 * keyframeIkTarget(keys, time, targetState) — chen key {time, position, weight}
 * (341), giu keys sap xep theo time; key trung time thi ghi de.
 */
export function keyframeIkTarget(keys, time, targetState) {
  checkTargetKeys(keys, 'keyframeIkTarget');
  if (!Number.isFinite(time)) throw new Error('keyframeIkTarget: time phai la so huu han');
  if (!targetState || !Array.isArray(targetState.position)) throw new Error('keyframeIkTarget: targetState can co position');
  checkVec(targetState.position, 'targetState.position');
  const key = { time, position: [...targetState.position], weight: targetState.weight ?? 1 };
  const out = keys.filter((k) => k.time !== time);
  out.push(key);
  out.sort((a, b) => a.time - b.time);
  return out;
}
/** sampleIkTargetKeys(keys, t) — noi suy tuyen tinh position/weight (341). */
export function sampleIkTargetKeys(keys, t) {
  checkTargetKeys(keys, 'sampleIkTargetKeys');
  if (keys.length === 0) throw new Error('sampleIkTargetKeys: keys rong');
  if (!Number.isFinite(t)) throw new Error('sampleIkTargetKeys: t phai la so huu han');
  if (t <= keys[0].time) return { position: [...keys[0].position], weight: keys[0].weight ?? 1 };
  if (t >= keys[keys.length - 1].time) {
    const k = keys[keys.length - 1];
    return { position: [...k.position], weight: k.weight ?? 1 };
  }
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.time && t <= b.time) {
      const f = (t - a.time) / (b.time - a.time || 1);
      return { position: lerpVec(a.position, b.position, f), weight: lerp(a.weight ?? 1, b.weight ?? 1, f) };
    }
  }
  return { position: [...keys[keys.length - 1].position], weight: keys[keys.length - 1].weight ?? 1 };
}
/** keyframeIkWeight(keys, time, weight) / sampleIkWeightKeys(keys, t) (342). */
export function keyframeIkWeight(keys, time, weight) {
  if (!Array.isArray(keys)) throw new Error('keyframeIkWeight: keys phai la mang');
  if (!Number.isFinite(time) || !Number.isFinite(weight) || weight < 0 || weight > 1) {
    throw new Error('keyframeIkWeight: time huu han, weight trong [0,1]');
  }
  const out = keys.filter((k) => k.time !== time);
  out.push({ time, weight });
  out.sort((a, b) => a.time - b.time);
  return out;
}
export function sampleIkWeightKeys(keys, t) {
  if (!Array.isArray(keys) || keys.length === 0) throw new Error('sampleIkWeightKeys: keys rong');
  if (t <= keys[0].time) return keys[0].weight;
  if (t >= keys[keys.length - 1].time) return keys[keys.length - 1].weight;
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.time && t <= b.time) return lerp(a.weight, b.weight, (t - a.time) / (b.time - a.time || 1));
  }
  return keys[keys.length - 1].weight;
}
/** Catmull-Rom (ban sao cuc bo, nhu 30/41) cho path cua target. */
function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1, 2].map((i) => 0.5 * (
    2 * p1[i] + (-p0[i] + p2[i]) * t
    + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2
    + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
/**
 * createTargetPath(controlPoints) — path cho target follow (347/349):
 * can it nhat 2 diem; tra {points, closed:false}.
 */
export function createTargetPath(controlPoints) {
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) throw new Error('createTargetPath: can it nhat 2 diem');
  controlPoints.forEach((p, i) => checkVec(p, `controlPoints[${i}]`));
  return { points: controlPoints.map((p) => [...p]), closed: false };
}
/** sampleTargetPath(path, t) — t trong [0,1], Catmull-Rom qua cac diem (347). */
export function sampleTargetPath(path, t) {
  if (!path || !Array.isArray(path.points) || path.points.length < 2) throw new Error('sampleTargetPath: path can it nhat 2 diem');
  const tt = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const pts = path.points;
  const n = pts.length - 1;
  const f = tt * n;
  const seg = Math.min(Math.floor(f), n - 1);
  const u = f - seg;
  const p0 = pts[Math.max(seg - 1, 0)];
  const p1 = pts[seg];
  const p2 = pts[seg + 1];
  const p3 = pts[Math.min(seg + 2, n)];
  return catmullRomPoint(p0, p1, p2, p3, u);
}
/**
 * recordTargetMotion(entries) — ghi chuyen dong target (348): entries la
 * [{time, position}] voi time tang dan; chi validate + chuan hoa, khong
 * tu sinh chuyen dong. Tra {entries, duration}.
 */
export function recordTargetMotion(entries) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('recordTargetMotion: entries phai la mang khong rong');
  entries.forEach((e, i) => {
    if (!e || !Number.isFinite(e.time)) throw new Error(`recordTargetMotion: entries[${i}].time phai la so huu han`);
    checkVec(e.position, `entries[${i}].position`);
    if (i > 0 && e.time <= entries[i - 1].time) throw new Error('recordTargetMotion: time phai tang dan');
  });
  return { entries: entries.map((e) => ({ time: e.time, position: [...e.position] })), duration: entries[entries.length - 1].time - entries[0].time };
}

// --- IK solver debugger (225) -----------------------------------------------
/**
 * solveIkDebug(points, target, lengths, opts={iterations, tolerance})
 * Chay FABRIK va ghi snapshot moi vong: {iteration, error, points,
 * maxJointMoveM}. Tra {snapshots, final, converged, reachable,
 * errorDecreasing} — errorDecreasing=true khi error khong tang qua cac vong.
 */
export function solveIkDebug(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const iterations = opts.iterations ?? 10;
  const tolerance = opts.tolerance ?? 0.001;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('solveIkDebug: iterations phai la so nguyen >= 1');
  if (!(tolerance > 0)) throw new Error('solveIkDebug: tolerance phai > 0');
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const root = [...pts[0]];
  const snapshots = [{ iteration: 0, error: dist(pts[pts.length - 1], target), points: pts.map((p) => [...p]), maxJointMoveM: 0 }];
  if (dist(root, target) > totalLen) {
    const dir = norm(sub(target, root));
    for (let i = 0; i < lengths.length; i++) pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    snapshots.push({ iteration: 1, error: dist(pts[pts.length - 1], target), points: pts.map((p) => [...p]), maxJointMoveM: 0 });
    const final = { points: pts, iterations: 1, error: snapshots[1].error, converged: false, reachable: false };
    return { snapshots, final, converged: false, reachable: false, errorDecreasing: true };
  }
  let converged = false;
  for (let it = 0; it < iterations; it++) {
    const before = pts.map((p) => [...p]);
    pts[pts.length - 1] = [...target];
    for (let i = pts.length - 2; i >= 0; i--) {
      const dir = norm(sub(pts[i], pts[i + 1]));
      pts[i] = add(pts[i + 1], scale(dir, lengths[i]));
    }
    pts[0] = [...root];
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(pts[i + 1], pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
    const maxJointMoveM = Math.max(...pts.map((p, j) => dist(p, before[j])));
    const error = dist(pts[pts.length - 1], target);
    snapshots.push({ iteration: it + 1, error, points: pts.map((p) => [...p]), maxJointMoveM });
    if (error <= tolerance) { converged = true; break; }
  }
  const errorDecreasing = snapshots.every((s, i) => i === 0 || s.error <= snapshots[i - 1].error + 1e-12);
  const last = snapshots[snapshots.length - 1];
  return {
    snapshots,
    final: { points: pts, iterations: last.iteration, error: last.error, converged, reachable: true },
    converged, reachable: true, errorDecreasing,
  };
}
