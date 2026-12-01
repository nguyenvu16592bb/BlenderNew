// 46-ik-constraints.js — RIGA 2.2 (nhom A, L1)
// Lam gi: rang buoc IK o muc solver (toan thuan tren mang [x,y,z] va goc):
//   gioi han goc khop (khuu/goi/co tay/co chan, lay tu profile.hinge
//   khi co), chong flip / chong overextension / chong collapse,
//   stretch co gioi han, bao toan do dai xuong, giu end effector,
//   giu contact mat dat, khoa vi tri chain, validate chain.
// Gioi han:
//   - File DOC LAP, khong import module khac: ham vec + FABRIK +
//     two-bone duoc copy cuc bo theo convention cua 09/10. Module 30
//     da co constraint stack o muc POSE; module nay lam o muc SOLVER
//     (diem khop + goc), khong trung lap.
//   - Goc khuu/goi tinh theo GOC GAP (bend = 180 - goc trong): goc
//     trong 180 = duoi thang, giam dan khi gap — giong dinh nghia cua
//     09-ik-solver.js. Gioi han mac dinh lay tu profile human:
//     elbow bend 0..145, knee bend 0..135, wrist -70..70, ankle -45..45.
//   - applyJointLimitsToChain chi xu ly chain 3 diem (1 khop giua);
//     chain dai hon thi dung validateIkChain de kiem roi caller tu
//     cap tung khop bang clampElbowAngle/clampKneeAngle.
//   - Stretch chi keo dai doan xuong theo ti le deu; khong mo phong
//     dan hoi co/xuong that.
//   - Khong DOM, khong three, khong eval. Don vi met, do.
//   - FEATURE_MAP: 279, 280, 281, 282, 283, 285, 286, 289, 302, 303,
//     304, 305, 306, 307, 308, 309 (+ 295, 296, 299, 300 duoc cung co
//     them o muc solver, truoc day chi kiem/kep o muc pose).

function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * 180 / Math.PI;
}
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`ik-constraints: ${name} phai la [x,y,z] so huu han`);
  }
}
function checkLen(x, name) {
  if (!Number.isFinite(x) || x <= 0) throw new Error(`ik-constraints: ${name} phai > 0`);
}
function checkChain(points, lengths) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('ik-constraints: points can co it nhat 2 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('ik-constraints: lengths.length phai = points.length - 1');
  }
  lengths.forEach((l, i) => checkLen(l, `lengths[${i}]`));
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

// --- Gioi han goc khop (291-301 o muc solver; 295/296/299/300) --------------
export const JOINT_LIMITS_DEFAULT = Object.freeze({
  elbow: Object.freeze({ minBendDeg: 0, maxBendDeg: 145 }),
  knee: Object.freeze({ minBendDeg: 0, maxBendDeg: 135 }),
  wrist: Object.freeze({ minDeg: -70, maxDeg: 70 }),
  ankle: Object.freeze({ minDeg: -45, maxDeg: 45 }),
});
/**
 * jointLimitsFor(joint, profile=null) — gioi han cua khop; uu tien
 * profile.hinge (vd profile human: elbow 0..145, knee 0..135,
 * wrist -70..70, ankle -45..45), fallback JOINT_LIMITS_DEFAULT.
 */
export function jointLimitsFor(joint, profile = null) {
  const h = profile && profile.hinge ? profile.hinge[joint] : null;
  if (h && Number.isFinite(h.minDeg) && Number.isFinite(h.maxDeg)) {
    if (joint === 'elbow' || joint === 'knee') return { minBendDeg: h.minDeg, maxBendDeg: h.maxDeg };
    return { minDeg: h.minDeg, maxDeg: h.maxDeg };
  }
  const d = JOINT_LIMITS_DEFAULT[joint];
  if (!d) throw new Error(`jointLimitsFor: khong biet khop '${joint}' (elbow|knee|wrist|ankle)`);
  return { ...d };
}
/** elbowBendDeg(interiorDeg) = 180 - interior; interiorFromBend(bend) nguoc lai. */
export function elbowBendDeg(interiorDeg) {
  if (!Number.isFinite(interiorDeg)) throw new Error('elbowBendDeg: interiorDeg phai la so huu han');
  return 180 - interiorDeg;
}
export function interiorFromBend(bendDeg) {
  if (!Number.isFinite(bendDeg)) throw new Error('interiorFromBend: bendDeg phai la so huu han');
  return 180 - bendDeg;
}
/**
 * clampJointBend(joint, bendDeg, profile=null) — kep goc gap vao
 * [minBendDeg, maxBendDeg]. Tra {bendDeg, clamped, withinLimits}.
 */
export function clampJointBend(joint, bendDeg, profile = null) {
  if (!Number.isFinite(bendDeg)) throw new Error('clampJointBend: bendDeg phai la so huu han');
  const lim = jointLimitsFor(joint, profile);
  if (lim.minBendDeg === undefined) throw new Error(`clampJointBend: khop '${joint}' khong co gioi han bend (dung clampWristAngle/clampAnkleAngle)`);
  const v = clamp(bendDeg, lim.minBendDeg, lim.maxBendDeg);
  return { bendDeg: v, clamped: v !== bendDeg, withinLimits: v === bendDeg };
}
/** clampElbowAngle(interiorDeg) — kep goc trong khuu ve [35, 180] (bend 0..145) (295). */
export function clampElbowAngle(interiorDeg, profile = null) {
  if (!Number.isFinite(interiorDeg)) throw new Error('clampElbowAngle: interiorDeg phai la so huu han');
  const lim = jointLimitsFor('elbow', profile);
  const v = clamp(interiorDeg, 180 - lim.maxBendDeg, 180 - lim.minBendDeg);
  return { angleDeg: v, bendDeg: 180 - v, clamped: v !== interiorDeg, withinLimits: v === interiorDeg };
}
/** clampKneeAngle(interiorDeg) — kep goc trong goi ve [45, 180] (bend 0..135) (296). */
export function clampKneeAngle(interiorDeg, profile = null) {
  if (!Number.isFinite(interiorDeg)) throw new Error('clampKneeAngle: interiorDeg phai la so huu han');
  const lim = jointLimitsFor('knee', profile);
  const v = clamp(interiorDeg, 180 - lim.maxBendDeg, 180 - lim.minBendDeg);
  return { angleDeg: v, bendDeg: 180 - v, clamped: v !== interiorDeg, withinLimits: v === interiorDeg };
}
/** clampWristAngle(angleDeg) — kep xoay co tay ve [-70, 70] (299). */
export function clampWristAngle(angleDegValue, profile = null) {
  if (!Number.isFinite(angleDegValue)) throw new Error('clampWristAngle: angleDeg phai la so huu han');
  const lim = jointLimitsFor('wrist', profile);
  const v = clamp(angleDegValue, lim.minDeg, lim.maxDeg);
  return { angleDeg: v, clamped: v !== angleDegValue, withinLimits: v === angleDegValue };
}
/** clampAnkleAngle(angleDeg) — kep xoay co chan ve [-45, 45] (300). */
export function clampAnkleAngle(angleDegValue, profile = null) {
  if (!Number.isFinite(angleDegValue)) throw new Error('clampAnkleAngle: angleDeg phai la so huu han');
  const lim = jointLimitsFor('ankle', profile);
  const v = clamp(angleDegValue, lim.minDeg, lim.maxDeg);
  return { angleDeg: v, clamped: v !== angleDegValue, withinLimits: v === angleDegValue };
}
/** jointAngleAt(points, i) — goc trong (do) tai diem i cua chain. */
export function jointAngleAt(points, i) {
  if (!Array.isArray(points) || i < 1 || i >= points.length - 1) throw new Error('jointAngleAt: i phai la khop giua cua chain');
  points.forEach((p, j) => checkVec(p, `points[${j}]`));
  return angleDeg(sub(points[i - 1], points[i]), sub(points[i + 1], points[i]));
}

/**
 * applyJointLimitsToChain(points, opts={joint:'elbow', polePos, profile})
 * Chain 3 diem: neu goc gap vuot gioi han thi rut ngan khoang cach
 * root->end theo dinh luat cos de goc trong ve dung gioi han, roi giai
 * lai two-bone (giu huong gap cu). Tra {points, elbowAngleDeg, bendDeg,
 * clamped, reachable}. Khong vuot gioi han thi tra nguyen points.
 */
export function applyJointLimitsToChain(points, opts = {}) {
  if (!Array.isArray(points) || points.length !== 3) throw new Error('applyJointLimitsToChain: chi ho tro chain 3 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  const joint = opts.joint ?? 'elbow';
  if (joint !== 'elbow' && joint !== 'knee') throw new Error("applyJointLimitsToChain: joint phai la 'elbow' | 'knee'");
  const lim = jointLimitsFor(joint, opts.profile ?? null);
  const lenA = dist(points[0], points[1]);
  const lenB = dist(points[1], points[2]);
  if (!(lenA > 0 && lenB > 0)) throw new Error('applyJointLimitsToChain: 3 diem phai phan biet');
  const interior = jointAngleAt(points, 1);
  const bend = 180 - interior;
  if (bend >= lim.minBendDeg && bend <= lim.maxBendDeg) {
    return { points: points.map((p) => [...p]), elbowAngleDeg: interior, bendDeg: bend, clamped: false, reachable: true };
  }
  const clampedBend = clamp(bend, lim.minBendDeg, lim.maxBendDeg);
  const targetInterior = 180 - clampedBend;
  const cosT = Math.cos(targetInterior * Math.PI / 180);
  const d = Math.sqrt(Math.max(lenA * lenA + lenB * lenB - 2 * lenA * lenB * cosT, 1e-12));
  const dir = norm(sub(points[2], points[0]));
  const newTarget = add(points[0], scale(dir, d));
  // Huong gap cu: thanh phan cua (mid-root) vuong goc voi truc root->end.
  const axis = norm(sub(newTarget, points[0]));
  const m = sub(points[1], points[0]);
  const perp = sub(m, scale(axis, dot(m, axis)));
  const polePos = len(perp) > 1e-9
    ? add(points[0], add(scale(axis, dot(m, axis)), norm(perp)))
    : (opts.polePos ?? add(points[0], [0, 0, 1]));
  if (opts.polePos) checkVec(opts.polePos, 'polePos');
  const solved = solveTwoBoneLocal(points[0], points[1], newTarget, opts.polePos ?? polePos, lenA, lenB);
  return {
    points: [points[0], solved.midPos, solved.endPos],
    elbowAngleDeg: solved.elbowAngleDeg, bendDeg: 180 - solved.elbowAngleDeg,
    clamped: true, reachable: solved.reachable,
  };
}

// --- Chain settings (276/277/278/279) ---------------------------------------
export const DEFAULT_CHAIN_SETTINGS = Object.freeze({
  maxIterations: 10,
  tolerance: 0.001,
  rotationToleranceDeg: 0.5,
  stretchEnabled: false,
  stretchLimit: 1.15,
  preserveBoneLength: true,
});
/** createChainSettings(opts) — giong createIkSettings (44) nhung o muc chain (276-279). */
export function createChainSettings(opts = {}) {
  const s = {
    maxIterations: opts.maxIterations ?? DEFAULT_CHAIN_SETTINGS.maxIterations,
    tolerance: opts.tolerance ?? DEFAULT_CHAIN_SETTINGS.tolerance,
    rotationToleranceDeg: opts.rotationToleranceDeg ?? DEFAULT_CHAIN_SETTINGS.rotationToleranceDeg,
    stretchEnabled: opts.stretchEnabled ?? DEFAULT_CHAIN_SETTINGS.stretchEnabled,
    stretchLimit: opts.stretchLimit ?? DEFAULT_CHAIN_SETTINGS.stretchLimit,
    preserveBoneLength: opts.preserveBoneLength ?? DEFAULT_CHAIN_SETTINGS.preserveBoneLength,
  };
  if (!Number.isInteger(s.maxIterations) || s.maxIterations < 1) throw new Error('createChainSettings: maxIterations phai la so nguyen >= 1');
  if (!(s.tolerance > 0)) throw new Error('createChainSettings: tolerance phai > 0');
  if (!(s.rotationToleranceDeg > 0)) throw new Error('createChainSettings: rotationToleranceDeg phai > 0');
  if (!(s.stretchLimit >= 1)) throw new Error('createChainSettings: stretchLimit phai >= 1');
  if (typeof s.stretchEnabled !== 'boolean' || typeof s.preserveBoneLength !== 'boolean') throw new Error('createChainSettings: stretchEnabled/preserveBoneLength phai la boolean');
  return s;
}

// --- Stretch (280/281/282/302) ----------------------------------------------
/**
 * applyStretch(points, target, lengths, settings=createChainSettings())
 * Dich trong tam: khong stretch. Dich vuot tam va stretchEnabled:
 * keo dai deu cac doan theo ti le can thiet, toi da stretchLimit
 * (vd 1.15 = 115%). Vuot ca limit: doan dai toi limit, end khong toi
 * dich, reachable:false. Tra {points, lengths, stretchFactor, stretched,
 * reachable, error}.
 */
export function applyStretch(points, target, lengths, settings = createChainSettings()) {
  checkChain(points, lengths); checkVec(target, 'target');
  const s = createChainSettings(settings);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const d = dist(points[0], target);
  if (d <= totalLen || !s.stretchEnabled) {
    const r = fabrikLocal(points, target, lengths, s.maxIterations, s.tolerance);
    return { points: r.points, lengths: [...lengths], stretchFactor: 1, stretched: false, reachable: r.reachable, error: r.error, iterations: r.iterations };
  }
  const factor = Math.min(d / totalLen, s.stretchLimit);
  const stretchedLengths = lengths.map((l) => l * factor);
  const r = fabrikLocal(points, target, stretchedLengths, s.maxIterations, s.tolerance);
  return {
    points: r.points, lengths: stretchedLengths, stretchFactor: factor,
    stretched: true, reachable: r.reachable, error: r.error, iterations: r.iterations,
  };
}

// --- Bone length preservation (283/306) --------------------------------------
/**
 * preserveBoneLengths(points, lengths) — dat lai tung doan ve dung do dai
 * (di tu root ra ngoai theo huong hien tai). Tra {points, maxDriftM, drifts}
 * voi drifts[i] = do lech (m) cua doan i truoc khi sua.
 */
export function preserveBoneLengths(points, lengths) {
  checkChain(points, lengths);
  const pts = points.map((p) => [...p]);
  const drifts = [];
  for (let i = 0; i < lengths.length; i++) {
    const cur = dist(pts[i], pts[i + 1]);
    drifts.push(Math.abs(cur - lengths[i]));
    const dir = cur < 1e-12 ? [0, -1, 0] : norm(sub(pts[i + 1], pts[i]));
    pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
  }
  return { points: pts, maxDriftM: Math.max(...drifts), drifts };
}

// --- Anti-flip / anti-overextension / anti-collapse (303/304/305/307) --------
function bendDirOf(points) {
  const axis = norm(sub(points[points.length - 1], points[0]));
  const m = sub(points[1], points[0]);
  const perp = sub(m, scale(axis, dot(m, axis)));
  return len(perp) < 1e-9 ? null : norm(perp);
}
/**
 * preventJointFlip(prevPoints, newPoints) — neu huong gap cua chain moi
 * doi dau so voi chain cu (dot < 0) thi phan xa diem giua qua truc
 * root->end de tra ve dung phia gap cu (303). Tra {points, flipped, corrected}.
 */
export function preventJointFlip(prevPoints, newPoints) {
  if (!Array.isArray(prevPoints) || !Array.isArray(newPoints) || prevPoints.length !== newPoints.length || prevPoints.length < 3) {
    throw new Error('preventJointFlip: can 2 chain cung so diem (>= 3)');
  }
  prevPoints.forEach((p, i) => checkVec(p, `prevPoints[${i}]`));
  newPoints.forEach((p, i) => checkVec(p, `newPoints[${i}]`));
  const prevBend = bendDirOf(prevPoints);
  const newBend = bendDirOf(newPoints);
  const out = newPoints.map((p) => [...p]);
  if (!prevBend || !newBend) return { points: out, flipped: false, corrected: false };
  if (dot(prevBend, newBend) >= 0) return { points: out, flipped: false, corrected: false };
  // Phan xa diem giua qua truc root->end: mid' = 2*proj - mid.
  const axis = norm(sub(newPoints[newPoints.length - 1], newPoints[0]));
  for (let j = 1; j < newPoints.length - 1; j++) {
    const rel = sub(newPoints[j], newPoints[0]);
    const proj = add(newPoints[0], scale(axis, dot(rel, axis)));
    out[j] = sub(scale(proj, 2), newPoints[j]);
  }
  return { points: out, flipped: true, corrected: true };
}
/** preserveJointOrientation(prevPoints, newPoints) — alias giu huong khop (307). */
export function preserveJointOrientation(prevPoints, newPoints) {
  const r = preventJointFlip(prevPoints, newPoints);
  return { points: r.points, orientationPreserved: !r.flipped || r.corrected, flipCorrected: r.corrected };
}
/**
 * preventOverextension(points, target, lengths, opts={maxStretch:1, iterations, tolerance})
 * Dich vuot tam * maxStretch thi keo dich ve dung tam do va giai FABRIK
 * (305); dich trong tam thi giai binh thuong. Tra {points, clamped,
 * overextended, error, reachable}.
 */
export function preventOverextension(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const maxStretch = opts.maxStretch ?? 1;
  if (!(maxStretch >= 1)) throw new Error('preventOverextension: maxStretch phai >= 1');
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const d = dist(points[0], target);
  if (d <= totalLen * maxStretch) {
    const r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
    return { points: r.points, clamped: false, overextended: false, error: r.error, reachable: r.reachable };
  }
  const dir = norm(sub(target, points[0]));
  const clampedTarget = add(points[0], scale(dir, totalLen * maxStretch));
  // Dich o dung tam toi da: dat thang chain ve phia dich (dap an hinh hoc
  // dung — FABRIK hoi tu rat cham o dung gioi han tam, nen khong dung no o day).
  const pts = [ [...points[0]] ];
  for (let i = 0; i < lengths.length; i++) pts.push(add(pts[i], scale(dir, lengths[i])));
  return { points: pts, clamped: true, overextended: true, error: dist(pts[pts.length - 1], target), reachable: false };
}
/**
 * preventBoneCollapse(points, lengths, minGapM=0.001) — chong sup doan
 * xuong (304): neu 2 diem ke nhau gan nhau hon minGapM thi day diem
 * sau ra theo huong hien tai (fallback huong xuong) ve dung minGapM,
 * roi bao toan do dai doan. Tra {points, collapsed, fixed}.
 */
export function preventBoneCollapse(points, lengths, minGapM = 0.001) {
  checkChain(points, lengths);
  if (!(minGapM > 0)) throw new Error('preventBoneCollapse: minGapM phai > 0');
  const pts = points.map((p) => [...p]);
  let collapsed = false;
  for (let i = 0; i < lengths.length; i++) {
    if (dist(pts[i], pts[i + 1]) < minGapM) {
      collapsed = true;
      const dir = dist(pts[i], pts[i + 1]) < 1e-12 ? [0, -1, 0] : norm(sub(pts[i + 1], pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, Math.max(lengths[i], minGapM)));
    }
  }
  const fixed = preserveBoneLengths(pts, lengths);
  return { points: fixed.points, collapsed, fixed: collapsed };
}

// --- Maintain end effector / contact (308/309) -------------------------------
/**
 * maintainEndEffector(points, target, lengths, opts) — FABRIK ve dich;
 * neu dich trong tam thi end == target (sai so <= tolerance) (308).
 * Tra {points, error, maintained}.
 */
export function maintainEndEffector(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  return { points: r.points, error: r.error, maintained: r.error <= (opts.tolerance ?? 0.001), reachable: r.reachable };
}
/**
 * maintainContact(point, groundY=0) — giu diem khong xuyen mat dat (309):
 * y < groundY thi nang len groundY. Tra {point, contact, penetrationM}.
 */
export function maintainContact(point, groundY = 0) {
  checkVec(point, 'point');
  if (!Number.isFinite(groundY)) throw new Error('maintainContact: groundY phai la so huu han');
  if (point[1] >= groundY) return { point: [...point], contact: false, penetrationM: 0 };
  return { point: [point[0], groundY, point[2]], contact: true, penetrationM: groundY - point[1] };
}

// --- Chain lock / influence / priority (285/286/289) -------------------------
/** createChainLock(lockedIndices) — khoa vi tri cac khop theo index (289). */
export function createChainLock(lockedIndices = []) {
  if (!Array.isArray(lockedIndices) || lockedIndices.some((i) => !Number.isInteger(i) || i < 0)) {
    throw new Error('createChainLock: lockedIndices phai la mang so nguyen >= 0');
  }
  return { lockedIndices: [...new Set(lockedIndices)].sort((a, b) => a - b), type: 'chain-lock' };
}
/**
 * weightsForChainLock(numJoints, lock) — trong so cho weighted IK (44):
 * khop bi khoa co weight 0 (dung yen), khop thuong weight 1.
 */
export function weightsForChainLock(numJoints, lock) {
  if (!Number.isInteger(numJoints) || numJoints < 2) throw new Error('weightsForChainLock: numJoints phai la so nguyen >= 2');
  const locked = new Set((lock && lock.lockedIndices) || []);
  return Array.from({ length: numJoints }, (_, i) => (locked.has(i) ? 0 : 1));
}
/** chainInfluence(weight, solvedPoints, restPoints) — tron ket qua giai ve nghi (285). */
export function chainInfluence(weight, solvedPoints, restPoints) {
  if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new Error('chainInfluence: weight phai trong [0,1]');
  if (!Array.isArray(solvedPoints) || !Array.isArray(restPoints) || solvedPoints.length !== restPoints.length) {
    throw new Error('chainInfluence: solvedPoints va restPoints phai cung do dai');
  }
  return solvedPoints.map((p, i) => [
    restPoints[i][0] + (p[0] - restPoints[i][0]) * weight,
    restPoints[i][1] + (p[1] - restPoints[i][1]) * weight,
    restPoints[i][2] + (p[2] - restPoints[i][2]) * weight,
  ]);
}

// --- Validate chain ----------------------------------------------------------
/**
 * validateIkChain(points, lengths, opts={joint:'elbow', profile})
 * Kiem: do dai tung doan (sai so <= toleranceM, mac dinh 0.001),
 * goc gap khop giua trong gioi han (neu chain 3 diem).
 * Tra {ok, errors:[], maxLengthDriftM, bendDeg|null, withinLimits|null}.
 */
export function validateIkChain(points, lengths, opts = {}) {
  checkChain(points, lengths);
  const toleranceM = opts.toleranceM ?? 0.001;
  const errors = [];
  let maxLengthDriftM = 0;
  for (let i = 0; i < lengths.length; i++) {
    const drift = Math.abs(dist(points[i], points[i + 1]) - lengths[i]);
    maxLengthDriftM = Math.max(maxLengthDriftM, drift);
    if (drift > toleranceM) errors.push(`doan ${i} lech do dai ${drift.toFixed(4)}m > ${toleranceM}m`);
  }
  let bendDeg = null, withinLimits = null;
  if (points.length === 3) {
    const interior = jointAngleAt(points, 1);
    bendDeg = 180 - interior;
    const joint = opts.joint ?? 'elbow';
    const lim = jointLimitsFor(joint, opts.profile ?? null);
    withinLimits = bendDeg >= lim.minBendDeg && bendDeg <= lim.maxBendDeg;
    if (!withinLimits) errors.push(`${joint} bend ${bendDeg.toFixed(1)}° ngoai [${lim.minBendDeg}, ${lim.maxBendDeg}]`);
  }
  return { ok: errors.length === 0, errors, maxLengthDriftM, bendDeg, withinLimits };
}
