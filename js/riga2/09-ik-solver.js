// 09-ik-solver.js — RIGA 2.0 (nhom B)
// Lam gi: giai IK thuan toan so — two-bone analytic, FABRIK, CCD —
//   va huong pole. Tra ve vi tri khop moi + do lech, khong tu dong ap len pose.
// Gioi han:
//   - Chi toan hinh hoc tren mang [x,y,z]; khong biet hinge limit, khong biet
//     profile, khong clamp goc khop (viec do thuoc 10/20). Nguoi goi tu kiem
//     elbowAngleDeg so voi hinge limit cua profile.
//   - elbowAngleDeg o day la GOC TRONG tai khuyu (180 = duoi thang,
//     giam dan khi gap; do gap = 180 - elbowAngleDeg).
//   - FABRIK/CCD hoat dong tren chuoi diem tuy y; chuoi khong thang hang
//     hoac target trung root co the khong hoi tu — tra converged:false that.
//   - Don vi met, do. ES module, khong DOM, khong three, khong import.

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
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * 180 / Math.PI;
}
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`ik-solver: ${name} phai la [x,y,z] so huu han`);
  }
}
function checkLen(x, name) {
  if (!Number.isFinite(x) || x <= 0) throw new Error(`ik-solver: ${name} phai > 0`);
}

/**
 * Huong pole: thanh phan cua (polePos - rootPos) vuong goc voi truc
 * root -> target, chuan hoa. Dung de dinh huong mat phang gap cua two-bone.
 * Neu pole thang hang voi truc (khong xac dinh) thi tra truc phu du phong:
 * [1,0,0] xoay neu trung, dam bao luon tra ve vector don vi hop le.
 */
export function poleDirection(rootPos, targetPos, polePos) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos'); checkVec(polePos, 'polePos');
  const axis = norm(sub(targetPos, rootPos));
  let w = sub(sub(polePos, rootPos), scale(axis, dot(sub(polePos, rootPos), axis)));
  if (len(w) < 1e-9) {
    // Pole thang hang voi truc: chon truc phu bat ky vuong goc.
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    w = sub(alt, scale(axis, dot(alt, axis)));
  }
  return norm(w);
}

/**
 * solveTwoBone(rootPos, midPos, endPos, targetPos, polePos, lenA, lenB)
 * Analytic 2-bone (dinh luat cos). midPos/endPos dau vao chi dung de suy
 * huong pole du phong khi polePos khong cho (khong dung de tinh goc).
 * Target ngoai tam: keo ve tam voi (clamped:true, reachable:false).
 * Target qua gan (d < |lenA-lenB|): cung clamp.
 * Tra {midPos, endPos, target, reachable, clamped, elbowAngleDeg}
 *   target: vi tri dich that su dung (sau clamp); endPos === target.
 *   elbowAngleDeg: goc trong tai khuyu, 180 = duoi thang.
 */
export function solveTwoBone(rootPos, midPos, endPos, targetPos, polePos, lenA, lenB) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos');
  if (polePos !== undefined && polePos !== null) checkVec(polePos, 'polePos');
  checkLen(lenA, 'lenA'); checkLen(lenB, 'lenB');
  const EPS = 1e-9;
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let reachable = true;
  let clamped = false;
  let d = dRaw;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < minReach) { d = Math.max(minReach, EPS); reachable = false; clamped = true; }
  else if (dRaw < EPS) { d = Math.max(minReach, EPS); reachable = false; clamped = true; }

  const axis = dRaw < EPS ? [0, 0, 1] : norm(toTarget);
  const target = add(rootPos, scale(axis, d));
  // Mat phang gap: uu tien polePos; neu khong co, dung huong midPos cu.
  let bendDir;
  if (polePos) {
    bendDir = poleDirection(rootPos, target, polePos);
  } else if (midPos) {
    checkVec(midPos, 'midPos');
    const m = sub(midPos, rootPos);
    const perp = sub(m, scale(axis, dot(m, axis)));
    bendDir = len(perp) > 1e-9 ? norm(perp) : poleDirection(rootPos, target, add(rootPos, [0, 0, 1]));
  } else {
    bendDir = poleDirection(rootPos, target, add(rootPos, [0, 0, 1]));
  }
  // Dinh luat cos: goc tai root giua truc root->target va doan lenA.
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midPosOut = add(rootPos, add(scale(axis, lenA * Math.cos(angleA)), scale(bendDir, lenA * Math.sin(angleA))));
  const endPosOut = [...target];
  const elbowAngleDeg = angleDeg(sub(rootPos, midPosOut), sub(endPosOut, midPosOut));
  return { midPos: midPosOut, endPos: endPosOut, target, reachable, clamped, elbowAngleDeg };
}

// Xoay vector v quanh truc don vi k mot goc (rad) — Rodrigues.
function rotateAroundAxis(v, k, angleRad) {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  const kv = cross(k, v);
  return [
    v[0] * c + kv[0] * s + k[0] * dot(k, v) * (1 - c),
    v[1] * c + kv[1] * s + k[1] * dot(k, v) * (1 - c),
    v[2] * c + kv[2] * s + k[2] * dot(k, v) * (1 - c),
  ];
}

function checkChain(points, lengths) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('ik-solver: points can co it nhat 2 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('ik-solver: lengths.length phai = points.length - 1');
  }
  lengths.forEach((l, i) => checkLen(l, `lengths[${i}]`));
}

/**
 * fabrik(points, target, lengths, iterations=10, tolerance=0.001)
 * Forward And Backward Reaching IK. Target ngoai tam: duoi thang ve target,
 * tra converged:false, reachable:false.
 * Tra {points, iterations, error, converged, reachable}
 *   error: khoang cach (m) tu diem cuoi toi target sau vong lap cuoi.
 */
export function fabrik(points, target, lengths, iterations = 10, tolerance = 0.001) {
  checkChain(points, lengths); checkVec(target, 'target');
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const root = [...pts[0]];
  const dRoot = dist(root, target);
  if (dRoot > totalLen) {
    // Ngoai tam: duoi thang ve target.
    const dir = norm(sub(target, root));
    for (let i = 0; i < lengths.length; i++) {
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
    return { points: pts, iterations: 1, error: dist(pts[pts.length - 1], target), converged: false, reachable: false };
  }
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  for (let it = 0; it < iterations; it++) {
    used = it + 1;
    // Backward: dat diem cuoi len target, keo nguoc ve root.
    pts[pts.length - 1] = [...target];
    for (let i = pts.length - 2; i >= 0; i--) {
      const dir = norm(sub(pts[i], pts[i + 1]));
      pts[i] = add(pts[i + 1], scale(dir, lengths[i]));
    }
    // Forward: co dinh root, keo xuoi ra target.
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

/**
 * ccd(points, target, lengths, iterations=10, tolerance=0.001)
 * Cyclic Coordinate Descent: xoay tung khop (tu ngon ve goc) de dau ngon
 * toi gan target. Tra {points, iterations, error, converged, reachable}
 * nhu FABRIK. CCD khong dam bao hoi tu trong 10 vong voi chuoi dai/xau —
 * khi do converged:false va error noi ro muc do chua dat.
 */
export function ccd(points, target, lengths, iterations = 10, tolerance = 0.001) {
  checkChain(points, lengths); checkVec(target, 'target');
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const reachable = dist(pts[0], target) <= totalLen;
  let error = dist(pts[pts.length - 1], target);
  let used = 0;
  for (let it = 0; it < iterations; it++) {
    used = it + 1;
    for (let i = pts.length - 2; i >= 0; i--) {
      const toEnd = sub(pts[pts.length - 1], pts[i]);
      const toTarget = sub(target, pts[i]);
      if (len(toEnd) < 1e-12 || len(toTarget) < 1e-12) continue;
      const axis = cross(toEnd, toTarget);
      const axisLen = len(axis);
      if (axisLen < 1e-12) continue; // da thang hang
      const angle = Math.atan2(axisLen, dot(toEnd, toTarget));
      const k = scale(axis, 1 / axisLen);
      for (let j = i + 1; j < pts.length; j++) {
        pts[j] = add(pts[i], rotateAroundAxis(sub(pts[j], pts[i]), k, angle));
      }
      error = dist(pts[pts.length - 1], target);
      if (error <= tolerance) break;
    }
    error = dist(pts[pts.length - 1], target);
    if (error <= tolerance) return { points: pts, iterations: used, error, converged: true, reachable };
  }
  return { points: pts, iterations: used, error, converged: error <= tolerance, reachable };
}
