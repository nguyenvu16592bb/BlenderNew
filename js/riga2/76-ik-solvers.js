// 76-ik-solvers.js — RIGA 2.4 IK/FK MO RONG (nhom IK/FK, ngoai 2.060 muc)
// Lam gi: solver IK MOI, do duoc, vuot ngoai module 09/44/47/68 —
//   CCD co gioi han khop, FABRIK co gioi han goc + twist, Jacobian DLS,
//   three-bone analytic, full-body IK lien ket khop chung + thang bang,
//   IK ngon tay 3 dot (curl + spread), spline IK 2 target, look-at phan
//   bo theo chuoi, balance IK lap lai tren root.
// Khac gi voi cai da co (doc truoc khi bao trung):
//   - 09 ccd/fabrik: khong gioi han goc, khong twist, khong so vong lap that.
//   - 47 solveSpineIk/solveSplineIk/solveLookAtIk/solveBalanceIk/
//     solveFingerIk/solveWholeBodyIk: spine cap goc don gian, spline dat
//     theo duong cong cho truoc, look-at tra 1 goc yaw/pitch duy nhat,
//     balance chi dich hips 1 lan (khong giai lai chan), whole-body giai
//     cac chain DOC LAP (root ghim rieng, khong lien ket khop chung).
//   - Module nay: moi solver tra sai so end-effector (mm) + so vong lap
//     + goc khop (do), co gioi han that (cap goc/twist) va do that.
// Gioi han:
//   - Toan hinh hoc tren mang [x,y,z]; khong biet profile, khong DOM,
//     khong three, khong import module khac. Don vi met, do, mm khi ghi ro.
//   - Jacobian DLS dung Jacobian so (sai phan huu han): chain dai (>6 dot)
//     cham hon FABRIK; chi dung khi can do chinh xac cao hoac co gioi han
//     khop phuc tap. DLS co the dung o cuc tieu dia phuong — tra
//     converged:false that khi do.
//   - Full-body IK: root vai dich theo chest (translation only, khong xoay
//     theo spine) — ghi ro trong ket qua (shoulderMode:'translate').
//   - Spline 2-target: duong cong Bezier bac 2 qua midTarget; khop dat
//     theo do dai cung nen chord ngan hon cung — drift tra ve that.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// --- Math core (ban sao cuc bo, khong import) -------------------------------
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
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * RAD;
}
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`ik-solvers-76: ${name} phai la [x,y,z] so huu han`);
  }
  return [...v];
}
function checkChain(points, lengths) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('ik-solvers-76: points can co it nhat 2 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('ik-solvers-76: lengths.length phai = points.length - 1');
  }
  lengths.forEach((l, i) => {
    if (!Number.isFinite(l) || l <= 0) throw new Error(`ik-solvers-76: lengths[${i}] phai > 0`);
  });
}
function rotateAroundAxis(v, k, angleRad) {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  const kv = cross(k, v);
  return [
    v[0] * c + kv[0] * s + k[0] * dot(k, v) * (1 - c),
    v[1] * c + kv[1] * s + k[1] * dot(k, v) * (1 - c),
    v[2] * c + kv[2] * s + k[2] * dot(k, v) * (1 - c),
  ];
}
function rotatePointsAroundAxis(pts, pivot, k, angleRad, fromIndex) {
  for (let j = fromIndex; j < pts.length; j++) {
    pts[j] = add(pivot, rotateAroundAxis(sub(pts[j], pivot), k, angleRad));
  }
}
/** Goc trong (do) tai khop j: 180 = duoi thang, giam dan khi gap. */
function jointInteriorDeg(pts, j) {
  return angleDeg(sub(pts[j - 1], pts[j]), sub(pts[j + 1], pts[j]));
}
/** Goc gap (do) tai khop j = 180 - goc trong. */
function jointBendDeg(pts, j) {
  return 180 - jointInteriorDeg(pts, j);
}
function maxBendDegOf(pts) {
  let m = 0;
  for (let j = 1; j < pts.length - 1; j++) m = Math.max(m, jointBendDeg(pts, j));
  return m;
}
/**
 * clampJointBend(pts, j, minBendDeg, maxBendDeg) — xoay cac diem sau khop j
 * quanh phap tuyen mat phang gap de dua goc gap ve trong [min, max].
 * Xoay la rigid nen giu nguyen do dai doan. Tra {points, clamped, beforeDeg, afterDeg}.
 */
function clampJointBend(pts, j, minBendDeg, maxBendDeg) {
  const before = jointBendDeg(pts, j);
  if (before >= minBendDeg && before <= maxBendDeg) {
    return { points: pts, clamped: false, beforeDeg: before, afterDeg: before };
  }
  const a = sub(pts[j - 1], pts[j]);
  const b = sub(pts[j + 1], pts[j]);
  const n = cross(a, b);
  if (len(n) < 1e-12) return { points: pts, clamped: false, beforeDeg: before, afterDeg: before, degenerate: true };
  const axis = norm(n);
  // Xoay b quanh axis mot goc +d lam goc trong tang d (gap giam d):
  // (kiem chung: a=[1,0,0], b=[0,1,0], axis=[0,0,1], xoay +d -> goc trong 90+d).
  const target = clamp(before, minBendDeg, maxBendDeg);
  const deltaDeg = before - target; // >0 khi gap vuot max (can giam gap)
  const out = pts.map((p) => [...p]);
  rotatePointsAroundAxis(out, out[j], axis, deltaDeg * DEG, j + 1);
  return { points: out, clamped: true, beforeDeg: before, afterDeg: jointBendDeg(out, j) };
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
/** FABRIK noi bo (nhu 09, them so vong lap that). */
function fabrikLocal(points, target, lengths, iterations = 10, tolerance = 0.001) {
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const root = [...pts[0]];
  const dRoot = dist(root, target);
  if (dRoot > totalLen) {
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
function pointInPolygonXZ(px, pz, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (((zi > pz) !== (zj > pz)) && (px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi)) inside = !inside;
  }
  return inside;
}
function closestPointOnSegmentXZ(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 < 1e-12 ? 0 : ((px - ax) * dx + (pz - az) * dz) / l2;
  t = clamp(t, 0, 1);
  return [ax + dx * t, az + dz * t];
}
function nearestPointOnPolygonXZ(px, pz, poly) {
  let nearest = null, best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const c = closestPointOnSegmentXZ(px, pz, a[0], a[1], b[0], b[1]);
    const d = Math.hypot(c[0] - px, c[1] - pz);
    if (d < best) { best = d; nearest = c; }
  }
  return { point: nearest, distance: best };
}
/** Da giac ho tro tu cac vi tri ban chan (XZ), mo rong moi chieu footHalfSize. */
function supportPolygonFromFeet(feetXZ, footHalfSize = 0.08) {
  if (feetXZ.length === 1) {
    const [x, z] = feetXZ[0];
    const h = footHalfSize;
    return [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]];
  }
  const xs = feetXZ.map((p) => p[0]), zs = feetXZ.map((p) => p[1]);
  const minX = Math.min(...xs) - footHalfSize, maxX = Math.max(...xs) + footHalfSize;
  const minZ = Math.min(...zs) - footHalfSize, maxZ = Math.max(...zs) + footHalfSize;
  return [[minX, minZ], [maxX, minZ], [maxX, maxZ], [minX, maxZ]];
}

export const SOLVER_IDS_76 = [
  'ccd-limited', 'fabrik-twist-limited', 'jacobian-dls', 'three-bone',
  'full-body', 'finger-chain-3', 'spline-2target', 'lookat-chain', 'balance-root',
];

// ===========================================================================
// 1. CCD CO GIOI HAN
// ===========================================================================
/**
 * solveCcdLimited(points, target, lengths, opts={})
 * CCD nhieu vong lap, moi khop gioi han goc gap [minBendDeg, maxBendDeg]
 * (mac dinh [0, 170]) + buoc xoay toi da moi lan (maxStepDeg, mac dinh 10).
 * opts.axes?: mang truc hinge (world, [x,y,z]) cho tung khop trong
 *   (points.length - 2 khop); neu co thi xoay chi quanh truc do.
 * opts.limits?: mang {minBendDeg, maxBendDeg} cho tung khop trong.
 * Tra {points, iterations, errorM, errorMm, converged, reachable,
 *   jointAnglesDeg (goc trong moi khop trong), maxBendDeg, limitedJoints}.
 */
export function solveCcdLimited(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const iterations = opts.iterations ?? 50;
  const tolerance = opts.tolerance ?? 0.001;
  const maxStepDeg = opts.maxStepDeg ?? 10;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('solveCcdLimited: iterations phai la so nguyen >= 1');
  if (!(tolerance > 0 && maxStepDeg > 0)) throw new Error('solveCcdLimited: tolerance/maxStepDeg phai > 0');
  const nJoints = points.length - 2;
  const limits = [];
  for (let j = 0; j < nJoints; j++) {
    const l = opts.limits?.[j] || {};
    limits.push({
      minBendDeg: Number.isFinite(l.minBendDeg) ? l.minBendDeg : 0,
      maxBendDeg: Number.isFinite(l.maxBendDeg) ? l.maxBendDeg : 170,
    });
  }
  const axes = opts.axes || null;
  if (axes && (!Array.isArray(axes) || axes.length !== nJoints)) {
    throw new Error('solveCcdLimited: opts.axes (neu co) phai co dung so khop trong');
  }
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const reachable = dist(pts[0], target) <= totalLen;
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  let limitedJoints = 0;
  for (let it = 0; it < iterations && error > tolerance; it++) {
    used = it + 1;
    for (let i = pts.length - 2; i >= 0; i--) {
      const toEnd = sub(pts[pts.length - 1], pts[i]);
      const toTarget = sub(target, pts[i]);
      if (len(toEnd) < 1e-12 || len(toTarget) < 1e-12) continue;
      const axis = axes && i >= 1 && i <= pts.length - 2 ? norm(axes[i - 1]) : null;
      // Khi co truc hinge: chi xoay quanh truc do (chieu goc co dau).
      // Khi khong co: xoay tu do quanh cross(toEnd, toTarget).
      let rotAxis, angleRad;
      if (axis && len(axis) > 1e-9) {
        const proj = (v) => sub(v, scale(axis, dot(v, axis)));
        const a = proj(toEnd), b = proj(toTarget);
        if (len(a) < 1e-9 || len(b) < 1e-9) continue;
        const an = norm(a), bn = norm(b);
        let dDeg = Math.acos(clamp(dot(an, bn), -1, 1)) * RAD;
        const sign = dot(cross(an, bn), axis) >= 0 ? 1 : -1;
        dDeg = clamp(dDeg * sign, -maxStepDeg, maxStepDeg);
        rotAxis = axis;
        angleRad = dDeg * DEG;
      } else {
        const ax = cross(toEnd, toTarget);
        const axLen = len(ax);
        if (axLen < 1e-12) continue;
        let angle = Math.atan2(axLen, dot(toEnd, toTarget));
        const maxStepRad = maxStepDeg * DEG;
        if (angle > maxStepRad) angle = maxStepRad;
        rotAxis = scale(ax, 1 / axLen);
        angleRad = angle;
      }
      if (Math.abs(angleRad) < 1e-12) continue;
      rotatePointsAroundAxis(pts, pts[i], rotAxis, angleRad, i + 1);
      // Gioi han goc gap tai khop i (neu i la khop trong).
      if (i >= 1 && i <= pts.length - 2) {
        const lim = limits[i - 1];
        const r = clampJointBend(pts, i, lim.minBendDeg, lim.maxBendDeg);
        if (r.clamped) { limitedJoints++; for (let k = 0; k < pts.length; k++) pts[k] = r.points[k]; }
      }
      error = dist(pts[pts.length - 1], target);
      if (error <= tolerance) break;
    }
    error = dist(pts[pts.length - 1], target);
  }
  const jointAnglesDeg = [];
  for (let j = 1; j < pts.length - 1; j++) jointAnglesDeg.push(+jointInteriorDeg(pts, j).toFixed(3));
  return {
    points: pts, iterations: used, errorM: +error.toFixed(6), errorMm: +(error * 1000).toFixed(3),
    converged: error <= tolerance, reachable, jointAnglesDeg,
    maxBendDeg: +maxBendDegOf(pts).toFixed(3), limitedJoints,
  };
}

// ===========================================================================
// 2. FABRIK CO GIOI HAN GOC + TWIST
// ===========================================================================
/**
 * solveFabrikTwistLimited(points, target, lengths, opts={})
 * FABRIK + cap goc gap moi khop (maxBendDegPerJoint, mac dinh 170) +
 * gioi han twist: huong gap (bend plane) khong duoc lech khoi huong pole
 * qua maxTwistDeg (mac dinh 45). Twist duoc sua bang cach xoay rigid toan
 * bo diem trong quanh truc root->end (giu nguyen moi do dai doan).
 * opts.polePos: diem pole (bat buoc neu muon gioi han twist).
 * Tra {points, iterations, errorM, errorMm, converged, reachable,
 *   maxBendDeg, twistDeg (sau sua), twistBeforeDeg, twistLimited}.
 */
export function solveFabrikTwistLimited(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const iterations = opts.iterations ?? 10;
  const tolerance = opts.tolerance ?? 0.001;
  const maxBend = opts.maxBendDegPerJoint ?? 170;
  const maxTwist = opts.maxTwistDeg ?? 45;
  if (!(maxBend > 0 && maxBend <= 180)) throw new Error('solveFabrikTwistLimited: maxBendDegPerJoint phai trong (0, 180]');
  if (!(maxTwist >= 0 && maxTwist <= 180)) throw new Error('solveFabrikTwistLimited: maxTwistDeg phai trong [0, 180]');
  const polePos = opts.polePos ? checkVec(opts.polePos, 'polePos') : null;
  let r = fabrikLocal(points, target, lengths, iterations, tolerance);
  let pts = r.points;
  let used = r.iterations;
  // Cap goc gap + giai lai (toi da 5 vong). Vong FABRIK co the gap lai qua
  // cap (dich doi hoi gap sau) nen SAU vong lap phai cap lan cuoi (khong
  // giai lai sau do) — cap la cam ket cung, sai so end bao that.
  for (let round = 0; round < 5; round++) {
    let capped = false;
    for (let j = 1; j < pts.length - 1; j++) {
      if (jointBendDeg(pts, j) > maxBend) {
        const c = clampJointBend(pts, j, 0, maxBend);
        pts = c.points; capped = true;
      }
    }
    if (!capped) break;
    r = fabrikLocal(pts, target, lengths, iterations * 2, tolerance);
    pts = r.points; used += r.iterations;
  }
  for (let j = 1; j < pts.length - 1; j++) {
    if (jointBendDeg(pts, j) > maxBend) pts = clampJointBend(pts, j, 0, maxBend).points;
  }
  const error = dist(pts[pts.length - 1], target);
  // --- Twist: huong gap so voi pole ---
  const axis = norm(sub(pts[pts.length - 1], pts[0]));
  const bendDirOf = (p) => {
    const mid = p[Math.floor(p.length / 2)];
    const w = sub(sub(mid, p[0]), scale(axis, dot(sub(mid, p[0]), axis)));
    return len(w) < 1e-9 ? null : norm(w);
  };
  let twistBeforeDeg = 0, twistDeg = 0, twistLimited = false;
  if (polePos && pts.length >= 3) {
    const poleDir = poleDirection(pts[0], pts[pts.length - 1], polePos);
    const bend = bendDirOf(pts);
    if (bend) {
      const signed = Math.atan2(dot(cross(poleDir, bend), axis), dot(poleDir, bend)) * RAD;
      twistBeforeDeg = +signed.toFixed(3);
      const clampedTwist = clamp(signed, -maxTwist, maxTwist);
      if (Math.abs(signed - clampedTwist) > 1e-9) {
        twistLimited = true;
        // Xoay rigid cac diem trong quanh truc root->end mot goc
        // (clampedTwist - signed): giu nguyen do dai + vi tri end.
        const rot = (clampedTwist - signed) * DEG;
        const out = pts.map((p) => [...p]);
        for (let j = 1; j < out.length - 1; j++) {
          out[j] = add(pts[0], rotateAroundAxis(sub(pts[j], pts[0]), axis, rot));
        }
        pts = out;
      }
      const bend2 = bendDirOf(pts);
      twistDeg = bend2 ? +(Math.atan2(dot(cross(poleDir, bend2), axis), dot(poleDir, bend2)) * RAD).toFixed(3) : 0;
    }
  }
  const finalError = dist(pts[pts.length - 1], target);
  return {
    points: pts, iterations: used, errorM: +finalError.toFixed(6), errorMm: +(finalError * 1000).toFixed(3),
    converged: finalError <= tolerance, reachable: r.reachable,
    maxBendDeg: +maxBendDegOf(pts).toFixed(3),
    twistDeg, twistBeforeDeg, twistLimited,
  };
}

// ===========================================================================
// 3. JACOBIAN DLS (Damped Least Squares)
// ===========================================================================
function axisAngleMat(k, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const [x, y, z] = k;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
function matVec3(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}
function matMul3(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
  }
  return C;
}
const IDENTITY3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
function rotVecToMat(rv) {
  const a = len(rv);
  if (a < 1e-12) return IDENTITY3;
  return axisAngleMat(scale(rv, 1 / a), a);
}
/** FK tu rotation-vector params: tra cac diem. */
function fkRotVec(root, initDirs, lengths, params) {
  const pts = [[...root]];
  let R = IDENTITY3;
  for (let i = 0; i < lengths.length; i++) {
    R = matMul3(R, rotVecToMat(params[i]));
    const d = matVec3(R, initDirs[i]);
    pts.push(add(pts[i], scale(d, lengths[i])));
  }
  return pts;
}
/** Giai he 3x3 A x = b (Gaussian elimination, co pivot). */
function solve3(A, b) {
  const M = [ [...A[0], b[0]], [...A[1], b[1]], [...A[2], b[2]] ];
  for (let col = 0; col < 3; col++) {
    let piv = col;
    for (let r = col + 1; r < 3; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-15) return [0, 0, 0];
    if (piv !== col) { const t = M[col]; M[col] = M[piv]; M[piv] = t; }
    for (let r = col + 1; r < 3; r++) {
      const f = M[r][col] / M[col][col];
      for (let c = col; c < 4; c++) M[r][c] -= f * M[col][c];
    }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let s = M[r][3];
    for (let c = r + 1; c < 3; c++) s -= M[r][c] * x[c];
    x[r] = s / M[r][r];
  }
  return x;
}
/**
 * solveJacobianDls(points, target, lengths, opts={})
 * IK bang Jacobian so + Damped Least Squares: dTheta = J^T (J J^T + l^2 I)^-1 e.
 * Moi khop la ball-joint (rotation vector 3 tham so); root co dinh.
 * opts: {iterations=50, tolerance=0.0005, damping=0.1, maxStepDeg=10,
 *   maxJointDeg=170 (gioi han do lon rotation vector moi khop), epsilon=1e-6}.
 * Tra {points, iterations, errorM, errorMm, converged, reachable,
 *   jointAnglesDeg (do lon rotation vector moi khop), damping}.
 * Gioi han: co the dung o cuc tieu dia phuong khi target gan nhu khong
 *   toi duoc theo huong kho — converged:false noi ro.
 */
export function solveJacobianDls(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const iterations = opts.iterations ?? 50;
  const tolerance = opts.tolerance ?? 0.0005;
  const damping = opts.damping ?? 0.1;
  const maxStepDeg = opts.maxStepDeg ?? 10;
  const maxJointDeg = opts.maxJointDeg ?? 170;
  const epsilon = opts.epsilon ?? 1e-6;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('solveJacobianDls: iterations phai la so nguyen >= 1');
  if (!(tolerance > 0 && damping >= 0 && maxStepDeg > 0)) throw new Error('solveJacobianDls: tolerance/damping/maxStepDeg khong hop le');
  const nJoints = lengths.length;
  const m = nJoints * 3;
  const root = [...points[0]];
  const initDirs = [];
  for (let i = 0; i < lengths.length; i++) initDirs.push(norm(sub(points[i + 1], points[i])));
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const reachable = dist(root, target) <= totalLen;
  const params = Array.from({ length: nJoints }, () => [0, 0, 0]);
  let pts = fkRotVec(root, initDirs, lengths, params);
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  const maxStepRad = maxStepDeg * DEG;
  const maxJointRad = maxJointDeg * DEG;
  for (let it = 0; it < iterations && error > tolerance; it++) {
    used = it + 1;
    const end = pts[pts.length - 1];
    const e = sub(target, end);
    // Jacobian so: J[3][m].
    const J = [[], [], []];
    for (let k = 0; k < m; k++) {
      const j = Math.floor(k / 3), c = k % 3;
      const saved = params[j][c];
      params[j][c] = saved + epsilon;
      const p2 = fkRotVec(root, initDirs, lengths, params);
      params[j][c] = saved;
      for (let r = 0; r < 3; r++) J[r][k] = (p2[p2.length - 1][r] - end[r]) / epsilon;
    }
    // A = J J^T + damping^2 I (3x3); y = A^-1 e; dTheta = J^T y.
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      let s = 0;
      for (let k = 0; k < m; k++) s += J[r][k] * J[c][k];
      A[r][c] = s + (r === c ? damping * damping : 0);
    }
    const y = solve3(A, e);
    const dTheta = new Array(m).fill(0);
    for (let k = 0; k < m; k++) dTheta[k] = J[0][k] * y[0] + J[1][k] * y[1] + J[2][k] * y[2];
    // Cap buoc tong (do lon rotation vector lon nhat moi vong).
    let maxMag = 0;
    for (let j = 0; j < nJoints; j++) {
      maxMag = Math.max(maxMag, Math.hypot(dTheta[j * 3], dTheta[j * 3 + 1], dTheta[j * 3 + 2]));
    }
    const f = maxMag > maxStepRad ? maxStepRad / maxMag : 1;
    for (let j = 0; j < nJoints; j++) {
      for (let c = 0; c < 3; c++) params[j][c] += dTheta[j * 3 + c] * f;
      // Gioi han do lon rotation vector moi khop.
      const mag = len(params[j]);
      if (mag > maxJointRad) params[j] = scale(params[j], maxJointRad / mag);
    }
    pts = fkRotVec(root, initDirs, lengths, params);
    error = dist(pts[pts.length - 1], target);
  }
  return {
    points: pts, iterations: used, errorM: +error.toFixed(6), errorMm: +(error * 1000).toFixed(3),
    converged: error <= tolerance, reachable,
    jointAnglesDeg: params.map((p) => +(len(p) * RAD).toFixed(3)),
    damping,
  };
}

// ===========================================================================
// 4. THREE-BONE ANALYTIC
// ===========================================================================
/**
 * solveThreeBone(rootPos, targetPos, polePos, lengths[3], opts={})
 * Giai tich chuoi 3 doan: quet goc phi cua khop co tay (P2) tren duong
 * tron tam target ban kinh L3 trong mat phang pole; voi moi phi, bai toan
 * con lai la two-bone (root->P2, L1/L2) giai bang dinh luat cos. Chon phi
 * sao cho goc gap tai P2 gan preferredMidBendDeg nhat (mac dinh 25 do —
 * co tay hoi gap tu nhien). Target ngoai tam: clamp ve maxReach.
 * Tra {points:[P0,P1,P2,P3], iterations (so ung vien da quet), errorM,
 *   errorMm, reachable, clamped, elbowAngleDeg (goc trong tai P1),
 *   wristAngleDeg (goc trong tai P2), midBendDeg}.
 */
export function solveThreeBone(rootPos, targetPos, polePos, lengths, opts = {}) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos'); checkVec(polePos, 'polePos');
  if (!Array.isArray(lengths) || lengths.length !== 3 || lengths.some((l) => !Number.isFinite(l) || l <= 0)) {
    throw new Error('solveThreeBone: lengths phai la [L1,L2,L3] > 0');
  }
  const [L1, L2, L3] = lengths;
  const preferredMidBendDeg = opts.preferredMidBendDeg ?? 25;
  const scanStepDeg = opts.scanStepDeg ?? 5;
  const scanRangeDeg = opts.scanRangeDeg ?? 170;
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = L1 + L2 + L3;
  const axis = dRaw < 1e-12 ? [0, 0, 1] : norm(toTarget);
  let target = [...targetPos];
  let reachable = true, clamped = false;
  if (dRaw > maxReach) {
    target = add(rootPos, scale(axis, maxReach));
    reachable = false; clamped = true;
  }
  const v = poleDirection(rootPos, target, polePos);
  const u = norm(sub(target, rootPos)); // huong root -> target
  // Two-bone noi bo root->P2. Huong gap phai vuong goc voi truc root->P2
  // (khong phai truc root->target): neu khong, |P1-root| != L1.
  const solve2 = (p2) => {
    const d = dist(rootPos, p2);
    if (d > L1 + L2 + 1e-9 || d < Math.abs(L1 - L2) - 1e-9) return null;
    const ax2 = norm(sub(p2, rootPos));
    const bend = sub(v, scale(ax2, dot(v, ax2)));
    const bendDir = len(bend) < 1e-9 ? poleDirection(rootPos, p2, add(rootPos, [0, 0, 1])) : norm(bend);
    const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const angA = Math.acos(cosA);
    const p1 = add(rootPos, add(scale(ax2, L1 * Math.cos(angA)), scale(bendDir, L1 * Math.sin(angA))));
    return p1;
  };
  let best = null;
  let scanned = 0;
  for (let phi = -scanRangeDeg; phi <= scanRangeDeg + 1e-9; phi += scanStepDeg) {
    scanned++;
    const w = add(scale(u, -Math.cos(phi * DEG)), scale(v, Math.sin(phi * DEG)));
    const p2 = add(target, scale(w, L3));
    const p1 = solve2(p2);
    if (!p1) continue;
    const pts = [rootPos, p1, p2, [...target]];
    const midBend = jointBendDeg(pts, 2);
    const score = Math.abs(midBend - preferredMidBendDeg);
    if (!best || score < best.score) best = { points: pts, score, midBend };
  }
  if (!best) {
    // Khong co ung vien (target qua gan — vung chet trong): FABRIK fallback, bao that.
    const seed = [rootPos, add(rootPos, scale(axis, L1)), add(rootPos, scale(axis, L1 + L2)), [...target]];
    const r = fabrikLocal(seed, target, lengths, 20, 0.001);
    return {
      points: r.points, iterations: scanned + r.iterations,
      errorM: +r.error.toFixed(6), errorMm: +(r.error * 1000).toFixed(3),
      reachable: false, clamped: true, fallback: 'fabrik',
      elbowAngleDeg: +jointInteriorDeg(r.points, 1).toFixed(3),
      wristAngleDeg: +jointInteriorDeg(r.points, 2).toFixed(3),
      midBendDeg: +jointBendDeg(r.points, 2).toFixed(3),
    };
  }
  const pts = best.points;
  const err = dist(pts[3], targetPos);
  return {
    points: pts, iterations: scanned,
    errorM: +err.toFixed(6), errorMm: +(err * 1000).toFixed(3),
    reachable, clamped,
    elbowAngleDeg: +jointInteriorDeg(pts, 1).toFixed(3),
    wristAngleDeg: +jointInteriorDeg(pts, 2).toFixed(3),
    midBendDeg: +best.midBend.toFixed(3),
  };
}

// ===========================================================================
// 5. FULL-BODY IK (lien ket khop chung + thang bang)
// ===========================================================================
/**
 * solveFullBodyIk(body, opts={})
 * body: {spine:{points, target, lengths}, legs:[{name, points, target, lengths}],
 *   arms:[{name, points, target, lengths}], shoulderOffsets:{armName:[x,y,z]}
 *   (offset vai so voi chest o rest, dich theo chest)}.
 * Khac 47.solveWholeBodyIk (chain doc lap, root ghim): o day hips la root
 * CHUNG cua spine + 2 chan; vai la root cua tay va DICH THEO chest sau khi
 * spine giai xong; moi pass giai lai toan bo; cuoi pass kiem tra thang bang
 * (COM trong da giac ho tro tu 2 ban chan) va dich hips roi giai lai.
 * opts: {passes=3, tolerance=0.001, iterations=10,
 *   balance:{comOffset:[0,0.1,0], maxShiftM:0.2, footHalfSize:0.08} | null}.
 * Tra {spine:{points, errorMm}, legs:[{name, points, errorMm}],
 *   arms:[{name, points, errorMm}], hipsPos, comProjected, balanced,
 *   balanceShiftMm, iterations (so pass), maxErrorMm, allConverged,
 *   shoulderMode:'translate'}.
 */
export function solveFullBodyIk(body, opts = {}) {
  if (!body || !body.spine || !Array.isArray(body.legs) || !Array.isArray(body.arms)) {
    throw new Error('solveFullBodyIk: body can {spine, legs[], arms[]}');
  }
  checkChain(body.spine.points, body.spine.lengths); checkVec(body.spine.target, 'spine.target');
  for (const l of body.legs) { checkChain(l.points, l.lengths); checkVec(l.target, `legs.${l.name}.target`); }
  for (const a of body.arms) { checkChain(a.points, a.lengths); checkVec(a.target, `arms.${a.name}.target`); }
  const passes = opts.passes ?? 3;
  const tolerance = opts.tolerance ?? 0.001;
  const fabIt = opts.iterations ?? 20;
  const balance = opts.balance === undefined ? { comOffset: [0, 0.1, 0], maxShiftM: 0.2, footHalfSize: 0.08 } : opts.balance;
  const shoulderOffsets = body.shoulderOffsets || {};
  let hipsPos = [...body.spine.points[0]];
  let totalShiftMm = 0;
  let balanced = true;
  let comProjected = [hipsPos[0], hipsPos[2]];
  let spineRes = null, legRes = [], armRes = [];
  let usedPasses = 0;
  for (let pass = 0; pass < passes; pass++) {
    usedPasses = pass + 1;
    // 1) Spine (root = hips hien tai).
    const spinePts = body.spine.points.map((p, i) => (i === 0 ? [...hipsPos] : [...p]));
    spineRes = fabrikLocal(spinePts, body.spine.target, body.spine.lengths, fabIt, tolerance);
    const chestPos = spineRes.points[2] || spineRes.points[spineRes.points.length - 2];
    // 2) Chan (root = hips hien tai).
    legRes = body.legs.map((l) => {
      const pts = l.points.map((p, i) => (i === 0 ? [...hipsPos] : [...p]));
      const r = fabrikLocal(pts, l.target, l.lengths, fabIt, tolerance);
      return { name: l.name || 'leg', points: r.points, errorMm: +(r.error * 1000).toFixed(3), converged: r.converged };
    });
    // 3) Tay (root vai = chest + offset rest, dich theo chest).
    armRes = body.arms.map((a) => {
      const off = shoulderOffsets[a.name] || [0, 0, 0];
      const shoulderRoot = add(chestPos, off);
      const pts = a.points.map((p, i) => (i === 0 ? [...shoulderRoot] : [...p]));
      const r = fabrikLocal(pts, a.target, a.lengths, fabIt, tolerance);
      return { name: a.name || 'arm', points: r.points, errorMm: +(r.error * 1000).toFixed(3), converged: r.converged };
    });
    // 4) Thang bang: COM = hips + comOffset; da giac tu 2 ban chan.
    if (!balance) { balanced = true; break; }
    const com = add(hipsPos, balance.comOffset || [0, 0.1, 0]);
    const feetXZ = legRes.map((l) => { const e = l.points[l.points.length - 1]; return [e[0], e[2]]; });
    const poly = supportPolygonFromFeet(feetXZ, balance.footHalfSize ?? 0.08);
    const proj = [com[0], com[2]];
    comProjected = [...proj];
    // COM tren bien da giac (±1e-6 m) van tinh la trong (ray-casting mo
    // ve bien, tranh dao dong khi COM ha canh dung bien).
    const near0 = nearestPointOnPolygonXZ(proj[0], proj[1], poly);
    if (pointInPolygonXZ(proj[0], proj[1], poly) || near0.distance <= 1e-6) { balanced = true; break; }
    balanced = false;
    const near = nearestPointOnPolygonXZ(proj[0], proj[1], poly);
    const need = [near.point[0] - proj[0], 0, near.point[1] - proj[1]];
    const needLen = len(need);
    if (needLen < 1e-9) break;
    const step = Math.min(needLen, balance.maxShiftM ?? 0.2);
    const shift = scale(need, step / needLen);
    hipsPos = add(hipsPos, shift);
    totalShiftMm += step * 1000;
    // Pass tiep theo giai lai spine/chan/tay voi hips moi.
  }
  const maxErrorMm = Math.max(
    spineRes ? dist(spineRes.points[spineRes.points.length - 1], body.spine.target) * 1000 : 0,
    ...legRes.map((l) => l.errorMm), ...armRes.map((a) => a.errorMm),
  );
  const allConverged = maxErrorMm <= tolerance * 1000
    && legRes.every((l) => l.converged) && armRes.every((a) => a.converged);
  return {
    spine: { points: spineRes.points, errorMm: +(dist(spineRes.points[spineRes.points.length - 1], body.spine.target) * 1000).toFixed(3) },
    legs: legRes, arms: armRes, hipsPos,
    comProjected, balanced, balanceShiftMm: +totalShiftMm.toFixed(3),
    iterations: usedPasses, maxErrorMm: +maxErrorMm.toFixed(3), allConverged,
    shoulderMode: 'translate',
  };
}

// ===========================================================================
// 6. IK NGON TAY CHUOI 3 DOT (curl + spread)
// ===========================================================================
/**
 * solveFingerChain3(points, target, lengths[3], opts={})
 * CCD tren chain 3 doan (proximal/middle/distal): curl quanh truc mat
 * phang ngon (mac dinh phap tuyen cua mat phang 3 diem dau) + spread
 * quanh truc doan dau (chi khop proximal). Moi khop co gioi han curl
 * rieng; tra goc curl tung khop (do) + spread (do) + sai so dau ngon.
 * Khac 47.solveFingerIk (FABRIK + cap goc, khong tra goc khop, khong
 * spread) va 70 (lam viec tren pose/profile, 2 truc Z/Y cuc bo).
 * opts: {maxCurlDegPerJoint:[90,90,90]|number, spreadMaxDeg:30,
 *   iterations=50, tolerance=0.0005, maxStepDeg=10}.
 * Tra {points, iterations, errorM, errorMm, converged, reachable,
 *   curlDeg[3], spreadDeg, tipPos}.
 */
export function solveFingerChain3(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  if (lengths.length !== 3) throw new Error('solveFingerChain3: can dung 3 doan (3 dot ngon)');
  const iterations = opts.iterations ?? 50;
  const tolerance = opts.tolerance ?? 0.0005;
  const maxStepDeg = opts.maxStepDeg ?? 10;
  const spreadMaxDeg = opts.spreadMaxDeg ?? 30;
  const curlMax = Array.isArray(opts.maxCurlDegPerJoint)
    ? opts.maxCurlDegPerJoint
    : [opts.maxCurlDegPerJoint ?? 90, opts.maxCurlDegPerJoint ?? 90, opts.maxCurlDegPerJoint ?? 90];
  if (curlMax.length !== 3) throw new Error('solveFingerChain3: maxCurlDegPerJoint phai la so hoac mang 3 phan tu');
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const reachable = dist(pts[0], target) <= totalLen;
  // Truc curl: phap tuyen mat phang 3 diem dau (ngon gap trong mat phang do).
  let curlAxis = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
  curlAxis = len(curlAxis) < 1e-9 ? [0, 0, 1] : norm(curlAxis);
  const curlAcc = [0, 0, 0]; // goc curl tich luy moi khop (do, 0..max)
  let spreadAcc = 0;
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  const signedAngleOnPlane = (from, to, axis) => {
    const proj = (v) => sub(v, scale(axis, dot(v, axis)));
    const a = proj(from), b = proj(to);
    if (len(a) < 1e-9 || len(b) < 1e-9) return 0;
    const an = norm(a), bn = norm(b);
    const d = Math.acos(clamp(dot(an, bn), -1, 1)) * RAD;
    return dot(cross(an, bn), axis) >= 0 ? d : -d;
  };
  for (let it = 0; it < iterations && error > tolerance; it++) {
    used = it + 1;
    // Curl: quet tu khop gan ngon ve goc.
    for (let i = pts.length - 2; i >= 0; i--) {
      const d = signedAngleOnPlane(sub(pts[pts.length - 1], pts[i]), sub(target, pts[i]), curlAxis);
      if (Math.abs(d) < 1e-9) continue;
      // Curl chi theo 1 chieu (gap vao, duong); neu d am thi van xoay de
      // dua ngon ve dich nhung khong vuot gioi han tich luy [0, max].
      let step = clamp(d, -maxStepDeg, maxStepDeg);
      const j = i; // khop i ung voi curlAcc[i] (i=0..2)
      // Curl tich luy 2 chieu [-max, +max]: dau phu thuoc huong truc curl,
      // gioi han la do lon |curl|, khong phai chieu.
      const after = curlAcc[j] + step;
      if (after > curlMax[j]) step = curlMax[j] - curlAcc[j];
      if (after < -curlMax[j]) step = -curlMax[j] - curlAcc[j];
      if (Math.abs(step) < 1e-9) continue;
      rotatePointsAroundAxis(pts, pts[i], curlAxis, step * DEG, i + 1);
      curlAcc[j] += step;
      error = dist(pts[pts.length - 1], target);
      if (error <= tolerance) break;
    }
    if (error <= tolerance) break;
    // Spread: chi khop proximal (i=0), quanh truc doan dau.
    const spreadAxis = norm(sub(pts[1], pts[0]));
    const dS = signedAngleOnPlane(sub(pts[pts.length - 1], pts[0]), sub(target, pts[0]), spreadAxis);
    if (Math.abs(dS) > 1e-9) {
      let step = clamp(dS, -maxStepDeg, maxStepDeg);
      const after = spreadAcc + step;
      if (after > spreadMaxDeg) step = spreadMaxDeg - spreadAcc;
      if (after < -spreadMaxDeg) step = -spreadMaxDeg - spreadAcc;
      if (Math.abs(step) > 1e-9) {
        rotatePointsAroundAxis(pts, pts[0], spreadAxis, step * DEG, 1);
        spreadAcc += step;
        error = dist(pts[pts.length - 1], target);
      }
    }
    error = dist(pts[pts.length - 1], target);
  }
  return {
    points: pts, iterations: used, errorM: +error.toFixed(6), errorMm: +(error * 1000).toFixed(3),
    converged: error <= tolerance, reachable,
    curlDeg: curlAcc.map((v) => +v.toFixed(3)), spreadDeg: +spreadAcc.toFixed(3),
    tipPos: pts[pts.length - 1].map((v) => +v.toFixed(5)),
  };
}

// ===========================================================================
// 7. SPLINE IK 2 TARGET (mid + end)
// ===========================================================================
/**
 * solveSplineIk2Target(points, midTarget, endTarget, lengths, opts={})
 * Cot song/duoi theo duong cong Bezier bac 2: root -> midTarget -> endTarget.
 * Khop dat theo do dai cung tich luy, sau do cap goc gap + FABRIK ve end
 * target (toi da 3 vong) de giu sai so end nho. Khac 47.solveSplineIk
 * (nhan duong cong cho truoc, khong co midTarget rieng, khong cap goc).
 * Tra {points, iterations, errorM, errorMm, maxCurveErrorMm,
 *   maxLengthDriftMm, maxBendDeg, curveLengthM, overflowMm, bendCapped,
 *   prioritize}.
 * opts.prioritize: 'target' (mac dinh — ket thuc bang FABRIK, uu tien toi
 * dich; maxBend co the vuot cap, bao qua bendCapped=false) hoac 'bend'
 * (ket thuc bang cap goc, uu tien giu cap; sai so end bao that).
 * Neu chain dai hon duong cong (overflowMm > 0) thi khop vuot qua cuoi
 * duong cong doc tiep tuyen — sai so end bao that, khong throw.
 */
export function solveSplineIk2Target(points, midTarget, endTarget, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(midTarget, 'midTarget'); checkVec(endTarget, 'endTarget');
  const maxBend = opts.maxBendDegPerJoint ?? 30;
  const tolerance = opts.tolerance ?? 0.001;
  const samplesPerSeg = opts.samplesPerSeg ?? 50;
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const P0 = [...points[0]];
  const bezier = (t) => {
    const a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
    return [
      a * P0[0] + b * midTarget[0] + c * endTarget[0],
      a * P0[1] + b * midTarget[1] + c * endTarget[1],
      a * P0[2] + b * midTarget[2] + c * endTarget[2],
    ];
  };
  const samples = [];
  for (let i = 0; i <= samplesPerSeg * 2; i++) samples.push(bezier(i / (samplesPerSeg * 2)));
  const cum = [0];
  for (let i = 1; i < samples.length; i++) cum.push(cum[i - 1] + dist(samples[i - 1], samples[i]));
  const curveLengthM = cum[cum.length - 1];
  // Che do tran: neu chain dai hon duong cong thi khop vuot qua cuoi
  // duong cong doc theo tiep tuyen cuoi (khong throw); overflowMm bao that.
  const overflowMm = Math.max(0, (totalLen - curveLengthM) * 1000);
  const endTangent = norm(sub(samples[samples.length - 1], samples[samples.length - 2]));
  const atArc = (s) => {
    if (s <= 0) return [...samples[0]];
    if (s >= curveLengthM) return add(samples[samples.length - 1], scale(endTangent, s - curveLengthM));
    for (let i = 1; i < cum.length; i++) {
      if (cum[i] >= s) {
        const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
        return [lerp(samples[i - 1][0], samples[i][0], f), lerp(samples[i - 1][1], samples[i][1], f), lerp(samples[i - 1][2], samples[i][2], f)];
      }
    }
    return [...samples[samples.length - 1]];
  };
  let pts = [atArc(0)];
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) { acc += lengths[i]; pts.push(atArc(acc)); }
  // Moi vong: cap goc truoc (sua kink do dat theo duong cong), roi FABRIK
  // ve end (uu tien toi dich). Ket thuc bang FABRIK khi prioritize='target'
  // (mac dinh); chi cap cuoi khi prioritize='bend' (chap nhan lech end).
  const endReachable = dist(P0, endTarget) <= totalLen;
  const prioritize = opts.prioritize || 'target';
  if (prioritize !== 'target' && prioritize !== 'bend') {
    throw new Error("solveSplineIk2Target: prioritize phai la 'target' hoac 'bend'");
  }
  let used = 0;
  for (let round = 0; round < 3; round++) {
    used = round + 1;
    for (let j = 1; j < pts.length - 1; j++) {
      if (jointBendDeg(pts, j) > maxBend) pts = clampJointBend(pts, j, 0, maxBend).points;
    }
    if (endReachable) {
      const r = fabrikLocal(pts, endTarget, lengths, opts.iterations ?? 10, tolerance);
      pts = r.points;
    }
    if (dist(pts[pts.length - 1], endTarget) <= tolerance && maxBendDegOf(pts) <= maxBend + 0.5) break;
  }
  if (prioritize === 'bend') {
    for (let j = 1; j < pts.length - 1; j++) {
      if (jointBendDeg(pts, j) > maxBend) pts = clampJointBend(pts, j, 0, maxBend).points;
    }
  }
  let maxCurveErrorMm = 0;
  for (const p of pts) {
    let best = Infinity;
    for (const s of samples) best = Math.min(best, dist(p, s));
    maxCurveErrorMm = Math.max(maxCurveErrorMm, best * 1000);
  }
  let maxLengthDriftMm = 0;
  for (let i = 0; i < lengths.length; i++) {
    maxLengthDriftMm = Math.max(maxLengthDriftMm, Math.abs(dist(pts[i], pts[i + 1]) - lengths[i]) * 1000);
  }
  const error = dist(pts[pts.length - 1], endTarget);
  return {
    points: pts, iterations: used, errorM: +error.toFixed(6), errorMm: +(error * 1000).toFixed(3),
    maxCurveErrorMm: +maxCurveErrorMm.toFixed(3), maxLengthDriftMm: +maxLengthDriftMm.toFixed(3),
    maxBendDeg: +maxBendDegOf(pts).toFixed(3), curveLengthM: +curveLengthM.toFixed(4),
    overflowMm: +overflowMm.toFixed(3),
    bendCapped: maxBendDegOf(pts) <= maxBend + 0.5, prioritize,
  };
}

// ===========================================================================
// 8. LOOK-AT PHAN BO THEO CHUOI
// ===========================================================================
/**
 * solveLookAtChainIk(points, target, lengths, opts={})
 * Nhin ve target bang ca chuoi co/cau: tong goc quay can thiet (axis-angle
 * tu forward hien tai toi huong target) duoc phan bo theo weights cho tung
 * khop, moi khop bi cap (maxAngleDegPerJoint, mac dinh 30). Xoay rigid
 * tung khop tu goc ra ngon quanh CUNG truc the gioi (cac phep xoay cung
 * truc giao hoan, tong hop dung tong goc). Moi khop bao cao yaw/pitch
 * rieng (do theo forward truoc/sau khop do) de UI hien.
 * Khac 47.solveLookAtIk (tra 1 cap yaw/pitch duy nhat, khong phan bo,
 * khong cap theo khop; yaw suy bien khi forward thang dung).
 * Tra {points, yawDeg[], pitchDeg[], totalAngleDeg, totalYawDeg,
 *   totalPitchDeg, residualDeg, clamped, iterations}.
 */
export function solveLookAtChainIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const weights = opts.weights || null;
  const maxAngle = opts.maxAngleDegPerJoint ?? 30;
  if (weights && (!Array.isArray(weights) || weights.length !== points.length - 1)) {
    throw new Error('solveLookAtChainIk: opts.weights phai co dung so khop (points.length - 1)');
  }
  const w = weights || Array.from({ length: points.length - 1 }, () => 1);
  const wSum = w.reduce((a, b) => a + b, 0) || 1;
  const pts = points.map((p) => [...p]);
  const nSeg = pts.length - 1;
  const forward0 = norm(sub(pts[pts.length - 1], pts[pts.length - 2]));
  const toTarget = sub(target, pts[0]);
  if (len(toTarget) < 1e-12) throw new Error('solveLookAtChainIk: target trung goc chain');
  const dir = norm(toTarget);
  const totalAngleDeg = angleDeg(forward0, dir);
  // Truc quay tong: cross(forward0, dir); song song thi goc ~0 (khong quay);
  // nguoc huong thi chon truc X.
  let axis = cross(forward0, dir);
  if (len(axis) < 1e-9) axis = [1, 0, 0];
  axis = norm(axis);
  // totalYaw/totalPitch chi de tham khao (phan tich nhu 47).
  const fwdXZ = [forward0[0], 0, forward0[2]];
  const dirXZ = [dir[0], 0, dir[2]];
  let totalYaw = 0;
  if (len(fwdXZ) > 1e-9 && len(dirXZ) > 1e-9) {
    const fx = norm(fwdXZ), dx = norm(dirXZ);
    totalYaw = Math.atan2(fx[2] * dx[0] - fx[0] * dx[2], dot(fx, dx)) * RAD;
  }
  const pitchFwd = Math.atan2(forward0[1], Math.hypot(forward0[0], forward0[2])) * RAD;
  const pitchDir = Math.atan2(dir[1], Math.hypot(dir[0], dir[2])) * RAD;
  const totalPitch = pitchDir - pitchFwd;
  const yawDeg = [], pitchDeg = [];
  let clamped = false;
  let appliedTotal = 0;
  const yawPitchOf = (before, after) => {
    const bx = [before[0], 0, before[2]], ax = [after[0], 0, after[2]];
    let yaw = 0;
    if (len(bx) > 1e-9 && len(ax) > 1e-9) {
      const b = norm(bx), a = norm(ax);
      yaw = Math.atan2(b[2] * a[0] - b[0] * a[2], dot(b, a)) * RAD;
    }
    const pBefore = Math.atan2(before[1], Math.hypot(before[0], before[2])) * RAD;
    const pAfter = Math.atan2(after[1], Math.hypot(after[0], after[2])) * RAD;
    return { yaw, pitch: pAfter - pBefore };
  };
  for (let j = 0; j < nSeg; j++) {
    const frac = w[j] / wSum;
    let aj = clamp(totalAngleDeg * frac, -maxAngle, maxAngle);
    if (Math.abs(aj - totalAngleDeg * frac) > 1e-9) clamped = true;
    // Yaw/pitch do tren DOAN CUOI (huong nhin that), khong phai huong
    // joint->tip (thang dung thi chieu XZ = 0, yaw do ra 0 sai).
    const fwdBefore = norm(sub(pts[pts.length - 1], pts[pts.length - 2]));
    if (Math.abs(aj) > 1e-9) rotatePointsAroundAxis(pts, pts[j], axis, aj * DEG, j + 1);
    const fwdAfter = norm(sub(pts[pts.length - 1], pts[pts.length - 2]));
    const yp = yawPitchOf(fwdBefore, fwdAfter);
    yawDeg.push(+yp.yaw.toFixed(3));
    pitchDeg.push(+yp.pitch.toFixed(3));
    appliedTotal += aj;
  }
  const forwardAfter = norm(sub(pts[pts.length - 1], pts[pts.length - 2]));
  const residualDeg = angleDeg(forwardAfter, dir);
  return {
    points: pts, yawDeg, pitchDeg,
    totalAngleDeg: +totalAngleDeg.toFixed(3),
    totalYawDeg: +totalYaw.toFixed(3), totalPitchDeg: +totalPitch.toFixed(3),
    residualDeg: +residualDeg.toFixed(3), clamped, iterations: 1,
  };
}

// ===========================================================================
// 9. BALANCE IK LAP LAI TREN ROOT
// ===========================================================================
/**
 * solveBalanceRootIk(legs, hipsPos, comOffset, opts={})
 * legs: [{name, points, target, lengths}] chung root hips. Lap: giai chan
 * (FABRIK, root = hips) -> da giac ho tro tu ban chan -> COM = hips +
 * comOffset; neu COM ngoai da giac thi dich hips ve diem gan nhat (toi da
 * maxShiftM moi vong) roi giai lai chan. Khac 47.solveBalanceIk (chi dich
 * hips 1 lan, khong giai lai chan, khong tra sai so chan).
 * opts: {iterations=10, tolerance=0.001, fabrikIterations=10,
 *   maxShiftM=0.05, footHalfSize=0.08, supportPolygon?}.
 * Tra {legs:[{name, points, errorMm}], hipsPos, comProjected, balanced,
 *   shiftMm, iterations, maxErrorMm}.
 */
export function solveBalanceRootIk(legs, hipsPos, comOffset, opts = {}) {
  if (!Array.isArray(legs) || legs.length === 0) throw new Error('solveBalanceRootIk: legs phai la mang khong rong');
  checkVec(hipsPos, 'hipsPos'); checkVec(comOffset, 'comOffset');
  for (const l of legs) { checkChain(l.points, l.lengths); checkVec(l.target, `legs.${l.name}.target`); }
  const iterations = opts.iterations ?? 10;
  const tolerance = opts.tolerance ?? 0.001;
  const fabIt = opts.fabrikIterations ?? 20;
  const maxShiftM = opts.maxShiftM ?? 0.05;
  const footHalfSize = opts.footHalfSize ?? 0.08;
  let hips = [...hipsPos];
  let totalShift = 0;
  let balanced = false;
  let comProjected = [hips[0], hips[2]];
  let legRes = [];
  let used = 0;
  for (let it = 0; it < iterations; it++) {
    used = it + 1;
    legRes = legs.map((l) => {
      const pts = l.points.map((p, i) => (i === 0 ? [...hips] : [...p]));
      const r = fabrikLocal(pts, l.target, l.lengths, fabIt, tolerance);
      return { name: l.name || 'leg', points: r.points, errorMm: +(r.error * 1000).toFixed(3), converged: r.converged };
    });
    const com = add(hips, comOffset);
    const proj = [com[0], com[2]];
    comProjected = [...proj];
    const poly = opts.supportPolygon
      || supportPolygonFromFeet(legRes.map((l) => { const e = l.points[l.points.length - 1]; return [e[0], e[2]]; }), footHalfSize);
    if (pointInPolygonXZ(proj[0], proj[1], poly) || nearestPointOnPolygonXZ(proj[0], proj[1], poly).distance <= 1e-6) { balanced = true; break; }
    const near = nearestPointOnPolygonXZ(proj[0], proj[1], poly);
    const need = [near.point[0] - proj[0], 0, near.point[1] - proj[1]];
    const needLen = len(need);
    if (needLen < 1e-6) { balanced = true; break; }
    const step = Math.min(needLen, maxShiftM);
    hips = add(hips, scale(need, step / needLen));
    totalShift += step;
  }
  // Giai lai lan cuoi voi hips cuoi cung de sai so chan la so that.
  // Dung nhieu vong hon (chan gan max reach hoi tu cham).
  legRes = legs.map((l) => {
    const pts = l.points.map((p, i) => (i === 0 ? [...hips] : [...p]));
    const r = fabrikLocal(pts, l.target, l.lengths, fabIt * 3, tolerance);
    return { name: l.name || 'leg', points: r.points, errorMm: +(r.error * 1000).toFixed(3), converged: r.converged };
  });
  const com = add(hips, comOffset);
  comProjected = [com[0], com[2]];
  const poly = opts.supportPolygon
    || supportPolygonFromFeet(legRes.map((l) => { const e = l.points[l.points.length - 1]; return [e[0], e[2]]; }), footHalfSize);
  balanced = pointInPolygonXZ(comProjected[0], comProjected[1], poly)
    || nearestPointOnPolygonXZ(comProjected[0], comProjected[1], poly).distance <= 1e-6;
  const maxErrorMm = Math.max(...legRes.map((l) => l.errorMm));
  return {
    legs: legRes, hipsPos: hips, comProjected, balanced,
    shiftMm: +(totalShift * 1000).toFixed(3), iterations: used,
    maxErrorMm: +maxErrorMm.toFixed(3),
  };
}
