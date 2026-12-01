// 47-ik-special.js — RIGA 2.2 (nhom A, L1)
// Lam gi: IK dac biet o muc solver (toan thuan tren mang [x,y,z]):
//   spine / flexible spine, spline, tail, tentacle, rope,
//   ground contact, foot plant, hand plant, wall contact,
//   two-hand weapon, object grab, look-at, balance-aware,
//   whole-body / multi-arm / multi-leg, neck/head, finger, toe,
//   IK animation library, cleanup/smooth/bake/retarget IK keys.
// Gioi han:
//   - File DOC LAP, khong import module khac: ham vec + FABRIK +
//     Catmull-Rom duoc copy cuc bo theo convention cua 09/10/41.
//   - Spine/tail/tentacle la solver hinh hoc (FABRIK + cap goc /
//     song hinh sin), KHONG phai mo phong vat ly co/xuong that.
//   - Finger/toe/neck/head giai tren chain diem caller dua vao:
//     profile hien tai khong co xuong ngon tay (xem FEATURE_MAP 315),
//     nhung solver van dung duoc cho bat ky chain nao co du diem.
//   - mocapIkCorrection tra {available:false} that: clip hien tai la
//     procedural, khong co du lieu mocap that de sua (FEATURE_MAP 335).
//   - Khong DOM, khong three, khong eval. Don vi met, do.
//   - FEATURE_MAP: 313, 315, 316, 317, 319, 321, 322, 323, 324, 325,
//     326, 327, 328, 329, 330, 331, 333, 334, 335, 336, 338, 339,
//     340, 351, 352, 353, 354, 355 (+ 337 tail duoc cung co them).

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
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`ik-special: ${name} phai la [x,y,z] so huu han`);
  }
}
function checkLen(x, name) {
  if (!Number.isFinite(x) || x <= 0) throw new Error(`ik-special: ${name} phai > 0`);
}
function checkChain(points, lengths) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('ik-special: points can co it nhat 2 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('ik-special: lengths.length phai = points.length - 1');
  }
  lengths.forEach((l, i) => checkLen(l, `lengths[${i}]`));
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
function jointInteriorDeg(points, j) {
  return angleDeg(sub(points[j - 1], points[j]), sub(points[j + 1], points[j]));
}
function maxBendDegOf(points) {
  let m = 0;
  for (let j = 1; j < points.length - 1; j++) m = Math.max(m, 180 - jointInteriorDeg(points, j));
  return m;
}
// Cap goc gap tai khop j ve maxBendDeg: xoay cac diem sau j quanh truc
// vuong goc mat phang gap mot goc (bend - maxBend). Giu nguyen do dai doan.
function capJointBend(points, j, maxBendDeg) {
  const a = sub(points[j - 1], points[j]);
  const b = sub(points[j + 1], points[j]);
  const interior = angleDeg(a, b);
  const bend = 180 - interior;
  if (bend <= maxBendDeg) return points;
  const axis = cross(a, b);
  if (len(axis) < 1e-12) return points;
  const k = norm(axis);
  const dAngle = (bend - maxBendDeg) * Math.PI / 180;
  const out = points.map((p) => [...p]);
  for (let m = j + 1; m < points.length; m++) {
    out[m] = add(points[j], rotateAroundAxis(sub(points[m], points[j]), k, dAngle));
  }
  return out;
}
function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1, 2].map((i) => 0.5 * (
    2 * p1[i] + (-p0[i] + p2[i]) * t
    + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2
    + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
function sampleCurvePoints(controlPoints, samplesPerSeg = 50) {
  const pts = controlPoints;
  const out = [];
  for (let s = 0; s < pts.length - 1; s++) {
    const p0 = pts[Math.max(s - 1, 0)];
    const p1 = pts[s];
    const p2 = pts[s + 1];
    const p3 = pts[Math.min(s + 2, pts.length - 1)];
    for (let k = 0; k < samplesPerSeg; k++) out.push(catmullRomPoint(p0, p1, p2, p3, k / samplesPerSeg));
  }
  out.push([...pts[pts.length - 1]]);
  return out;
}

// Tim kiem phang cho cot song: cac doan xuong cung nam trong mat phang
// chua huong nghi va huong root->target; goc cua doan i la th1 + i*step
// (step = goc gap moi khop, |step| <= maxBend). Quet luoi (th1, step)
// roi tinh lai quanh diem tot nhat; cho loi giai gan toi uu nhat trong
// gioi han cap, vi FABRIK thuong don goc gap vao 1 khop.
function solveSpinePlanar(points, target, lengths, maxBendDeg) {
  const root = points[0];
  const restDir = norm(sub(points[1], points[0]));
  const toTarget = sub(target, root);
  const d = len(toTarget);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  if (d > totalLen || d < 1e-12) {
    const dir = d < 1e-12 ? restDir : norm(toTarget);
    const pts = [[...root]];
    for (let i = 0; i < lengths.length; i++) pts.push(add(pts[i], scale(dir, lengths[i])));
    return { points: pts, error: dist(pts[pts.length - 1], target) };
  }
  const axis = norm(toTarget);
  let n = cross(restDir, axis);
  if (len(n) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    n = cross(axis, alt);
  }
  n = norm(n);
  const w = norm(cross(n, restDir));
  const dirAt = (thetaDeg) => {
    const t = thetaDeg * Math.PI / 180;
    return add(scale(restDir, Math.cos(t)), scale(w, Math.sin(t)));
  };
  const evalAngles = (th1, step) => {
    const pts = [[...root]];
    for (let i = 0; i < lengths.length; i++) pts.push(add(pts[i], scale(dirAt(th1 + i * step), lengths[i])));
    return { points: pts, error: dist(pts[pts.length - 1], target) };
  };
  let best = { error: Infinity, th1: 0, step: 0, points: null };
  for (let th1 = -120; th1 <= 120; th1 += 2) {
    for (let step = -maxBendDeg; step <= maxBendDeg; step += 1) {
      const r = evalAngles(th1, step);
      if (r.error < best.error) best = { error: r.error, th1, step, points: r.points };
    }
  }
  for (let th1 = best.th1 - 2; th1 <= best.th1 + 2; th1 += 0.25) {
    for (let step = best.step - 1; step <= best.step + 1; step += 0.25) {
      if (Math.abs(step) > maxBendDeg) continue;
      const r = evalAngles(th1, step);
      if (r.error < best.error) best = { error: r.error, th1, step, points: r.points };
    }
  }
  return { points: best.points, error: best.error };
}

// --- Spine IK (313) + flexible spine (340) -----------------------------------
/**
 * solveSpineIk(points, target, lengths, opts={maxBendDegPerJoint:15, iterations, tolerance})
 * FABRIK + cap goc gap moi khop cot song ve maxBendDegPerJoint, ket hop
 * tim kiem phang (phan phoi goc gap deu doc chain) — lay phuong an co
 * error nho nhat trong so cac phuong an thoa cap. Tra {points, error,
 * converged, reachable, maxBendDeg, cappedJoints}. Neu cap lam dich
 * khong toi duoc thi error tra ve that.
 */
export function solveSpineIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const maxBend = opts.maxBendDegPerJoint ?? 15;
  const iterations = opts.iterations ?? 10;
  const tolerance = opts.tolerance ?? 0.001;
  if (!(maxBend > 0 && maxBend <= 180)) throw new Error('solveSpineIk: maxBendDegPerJoint phai trong (0, 180]');
  let r = fabrikLocal(points, target, lengths, iterations, tolerance);
  let pts = r.points;
  let cappedJoints = 0;
  // Nhieu vong cap -> giai lai; giu lai phuong an tot nhat thoa cap
  // (goc gap <= cap + 0.5°) va co error nho nhat. Vong cap cuoi chi dung
  // khi khong co phuong an nao thoa cap — khi do error tra ve that.
  let best = null;
  const consider = (cand, err) => {
    const mb = maxBendDegOf(cand);
    if (mb <= maxBend + 0.5 && (best === null || err < best.error)) best = { points: cand.map((p) => [...p]), error: err, maxBendDeg: mb };
  };
  consider(pts, r.error);
  for (let round = 0; round < 5; round++) {
    let capped = false;
    for (let j = 1; j < pts.length - 1; j++) {
      const before = 180 - jointInteriorDeg(pts, j);
      if (before > maxBend) { pts = capJointBend(pts, j, maxBend); capped = true; cappedJoints++; }
    }
    if (!capped) break;
    r = fabrikLocal(pts, target, lengths, iterations * 2, tolerance);
    pts = r.points;
    consider(pts, r.error);
    if (r.error <= tolerance && maxBendDegOf(pts) <= maxBend + 0.5) break;
  }
  // Tim kiem phang: phan phoi goc gap deu — thuong tot hon FABRIK+cap
  // khi dich doi hoi uon cong deu doc cot song. Luon chay ke ca khi
  // FABRIK khong tim duoc phuong an thoa cap.
  const planar = solveSpinePlanar(points, target, lengths, maxBend);
  if (planar.error < (best ? best.error : Infinity)) {
    best = { points: planar.points, error: planar.error, maxBendDeg: maxBendDegOf(planar.points) };
  }
  if (best !== null) {
    const cappedCount = best.points.slice(1, -1)
      .filter((_, k) => 180 - jointInteriorDeg(best.points, k + 1) >= maxBend - 0.5).length;
    return {
      points: best.points, error: best.error, converged: best.error <= tolerance,
      reachable: r.reachable, maxBendDeg: best.maxBendDeg,
      cappedJoints: Math.max(cappedJoints, cappedCount), iterations: r.iterations,
    };
  }
  for (let j = 1; j < pts.length - 1; j++) {
    if (180 - jointInteriorDeg(pts, j) > maxBend) pts = capJointBend(pts, j, maxBend);
  }
  const error = dist(pts[pts.length - 1], target);
  return {
    points: pts, error, converged: error <= tolerance, reachable: r.reachable,
    maxBendDeg: maxBendDegOf(pts), cappedJoints, iterations: r.iterations,
  };
}
/**
 * solveFlexibleSpineIk(points, target, lengths, opts={smoothPasses:2, maxBendDegPerJoint:20, ...})
 * Cot song mem: FABRIK roi lam muot do cong (moi khop keo ve trung binh
 * 2 khop ke, smoothPasses vong), roi cap goc + giai lai. Tra nhu
 * solveSpineIk them {maxBendBefore, maxBendAfter}.
 */
export function solveFlexibleSpineIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const passes = opts.smoothPasses ?? 2;
  const maxBend = opts.maxBendDegPerJoint ?? 20;
  if (!Number.isInteger(passes) || passes < 0) throw new Error('solveFlexibleSpineIk: smoothPasses phai la so nguyen >= 0');
  let r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  const maxBendBefore = maxBendDegOf(r.points);
  let pts = r.points.map((p) => [...p]);
  for (let pass = 0; pass < passes; pass++) {
    const next = pts.map((p) => [...p]);
    for (let j = 1; j < pts.length - 1; j++) {
      const mid = scale(add(pts[j - 1], pts[j + 1]), 0.5);
      next[j] = lerpVec(pts[j], mid, 0.5);
    }
    pts = next;
    // Khoi phuc do dai doan tu root ra ngoai.
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(pts[i + 1], pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
  }
  const spine = solveSpineIk(pts, target, lengths, { maxBendDegPerJoint: maxBend, iterations: opts.iterations ?? 10, tolerance: opts.tolerance ?? 0.001 });
  return { ...spine, maxBendBefore, maxBendAfter: spine.maxBendDeg };
}

// --- Spline IK (336) ---------------------------------------------------------
/**
 * solveSplineIk(points, curveControlPoints, lengths, opts={samplesPerSeg:50})
 * Dat cac khop len duong cong Catmull-Rom theo do dai cung tich luy:
 * khop j nam tai do dai cung = tong lengths[0..j-1] doc duong cong.
 * Tra {points, maxCurveErrorM, maxLengthDriftM, curveLengthM}.
 * Chu y: doan xuong la thang, duong cong la cong nen khoang cach thang
 * (chord) giua 2 khop lien ke ngan hon do dai cung — drift nay duoc
 * tra ve that qua maxLengthDriftM.
 */
export function solveSplineIk(points, curveControlPoints, lengths, opts = {}) {
  checkChain(points, lengths);
  if (!Array.isArray(curveControlPoints) || curveControlPoints.length < 2) throw new Error('solveSplineIk: curveControlPoints can it nhat 2 diem');
  curveControlPoints.forEach((p, i) => checkVec(p, `curveControlPoints[${i}]`));
  const samples = sampleCurvePoints(curveControlPoints, opts.samplesPerSeg ?? 50);
  const cum = [0];
  for (let i = 1; i < samples.length; i++) cum.push(cum[i - 1] + dist(samples[i - 1], samples[i]));
  const curveLengthM = cum[cum.length - 1];
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  if (totalLen > curveLengthM) throw new Error(`solveSplineIk: tong do dai chain ${totalLen.toFixed(3)}m vuot do dai duong cong ${curveLengthM.toFixed(3)}m`);
  const atArc = (s) => {
    if (s <= 0) return [...samples[0]];
    if (s >= curveLengthM) return [...samples[samples.length - 1]];
    for (let i = 1; i < cum.length; i++) {
      if (cum[i] >= s) {
        const f = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
        return lerpVec(samples[i - 1], samples[i], f);
      }
    }
    return [...samples[samples.length - 1]];
  };
  const out = [atArc(0)];
  let acc = 0;
  for (let i = 0; i < lengths.length; i++) { acc += lengths[i]; out.push(atArc(acc)); }
  let maxCurveErrorM = 0;
  for (const p of out) {
    let best = Infinity;
    for (const s of samples) best = Math.min(best, dist(p, s));
    maxCurveErrorM = Math.max(maxCurveErrorM, best);
  }
  let maxLengthDriftM = 0;
  for (let i = 0; i < lengths.length; i++) maxLengthDriftM = Math.max(maxLengthDriftM, Math.abs(dist(out[i], out[i + 1]) - lengths[i]));
  return { points: out, maxCurveErrorM, maxLengthDriftM, curveLengthM };
}

// --- Tail / tentacle / rope (337/338/339) ------------------------------------
function waveOffsets(points, amp, phase, twist) {
  const axis = norm(sub(points[points.length - 1], points[0]));
  const ref = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(sub(ref, scale(axis, dot(ref, axis))));
  const v = norm(cross(axis, u));
  const n = points.length;
  return points.map((_, j) => {
    const s = j / (n - 1);
    const env = Math.sin(Math.PI * s); // 0 o 2 dau, cuc dai o giua
    const th = phase + twist * j;
    return add(scale(u, amp * env * Math.cos(th)), scale(v, amp * env * Math.sin(th)));
  });
}
/**
 * solveTailIk(points, target, lengths, opts={waveAmp:0.02, wavePhase:0, iterations, tolerance})
 * Duoi: FABRIK ve dich, them song ngang hinh sin (bien do lon nhat o giua
 * chain, 0 o root va end), giai lai FABRIK de giu do dai + end. (337)
 * Tra {points, error, converged, reachable, waveAmp}.
 */
export function solveTailIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const amp = opts.waveAmp ?? 0.02;
  if (!(amp >= 0)) throw new Error('solveTailIk: waveAmp phai >= 0');
  const r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  const offs = waveOffsets(r.points, amp, opts.wavePhase ?? 0, 0);
  const waved = r.points.map((p, j) => add(p, offs[j]));
  const r2 = fabrikLocal(waved, target, lengths, 3, opts.tolerance ?? 0.001);
  return { points: r2.points, error: r2.error, converged: r2.converged, reachable: r2.reachable, waveAmp: amp, iterations: r2.iterations };
}
/**
 * solveTentacleIk(points, target, lengths, opts={waveAmp:0.03, wavePhase:0, twist:0.4, ...})
 * Xuc tu: nhu tail nhung huong song xoay dan doc chain (twist rad/khop)
 * tao dang xoan oc. (338) Tra nhu solveTailIk them {twist}.
 */
export function solveTentacleIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const amp = opts.waveAmp ?? 0.03;
  const twist = opts.twist ?? 0.4;
  if (!(amp >= 0)) throw new Error('solveTentacleIk: waveAmp phai >= 0');
  const r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  const offs = waveOffsets(r.points, amp, opts.wavePhase ?? 0, twist);
  const waved = r.points.map((p, j) => add(p, offs[j]));
  const r2 = fabrikLocal(waved, target, lengths, 3, opts.tolerance ?? 0.001);
  return { points: r2.points, error: r2.error, converged: r2.converged, reachable: r2.reachable, waveAmp: amp, twist, iterations: r2.iterations };
}
/**
 * solveRopeIk(anchorPos, lengths, opts={windAmp:0.05})
 * Day thung: root neo co dinh, cac doan ru xuong duoi tac dung "gio"
 * (huong moi doan lech dan theo sin). Hinh dang procedural — KHONG
 * phai mo phong vat ly day. Tra {points, endPos, sagM} (sagM = do
 * lech ngang lon nhat). (339)
 */
export function solveRopeIk(anchorPos, lengths, opts = {}) {
  checkVec(anchorPos, 'anchorPos');
  if (!Array.isArray(lengths) || lengths.length < 1) throw new Error('solveRopeIk: lengths can it nhat 1 doan');
  lengths.forEach((l, i) => checkLen(l, `lengths[${i}]`));
  const windAmp = opts.windAmp ?? 0.05;
  if (!Number.isFinite(windAmp)) throw new Error('solveRopeIk: windAmp phai la so huu han');
  const pts = [[...anchorPos]];
  let sagM = 0;
  for (let i = 0; i < lengths.length; i++) {
    const dir = norm([windAmp * Math.sin(i * 0.9), -1, 0]);
    const p = add(pts[i], scale(dir, lengths[i]));
    sagM = Math.max(sagM, Math.abs(p[0] - anchorPos[0]));
    pts.push(p);
  }
  return { points: pts, endPos: [...pts[pts.length - 1]], sagM };
}

// --- Ground contact / foot plant / hand plant / wall contact (326/330/331/327) ---
/**
 * solveGroundContactIk(points, target, lengths, groundY=0, opts)
 * FABRIK ve dich; neu end cham duoi mat dat thi keo dich len groundY
 * va giai lai. Tra {points, error, converged, reachable, contact, groundY}. (326)
 */
export function solveGroundContactIk(points, target, lengths, groundY = 0, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  if (!Number.isFinite(groundY)) throw new Error('solveGroundContactIk: groundY phai la so huu han');
  const r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  if (r.points[r.points.length - 1][1] >= groundY) {
    return { points: r.points, error: r.error, converged: r.converged, reachable: r.reachable, contact: false, groundY };
  }
  const clampedTarget = [target[0], groundY, target[2]];
  const r2 = fabrikLocal(points, clampedTarget, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  return { points: r2.points, error: dist(r2.points[r2.points.length - 1], clampedTarget), converged: r2.converged, reachable: r2.reachable, contact: true, groundY };
}
/**
 * plantFoot(frames, plantRanges) — giu chan dung yen trong khoang plant (330):
 * frames [{time, pos}], plantRanges [[t0,t1],...]; vi tri trong moi khoang
 * duoc thay bang trung binh cua khoang do. Tra {frames, slideBeforeM,
 * slideAfterM, plantedRanges}. slide = khoang cach lon nhat giua 2 frame
 * lien tiep trong khoang plant.
 */
export function plantFoot(frames, plantRanges) {
  if (!Array.isArray(frames) || frames.length === 0) throw new Error('plantFoot: frames phai la mang khong rong');
  frames.forEach((f, i) => {
    if (!f || !Number.isFinite(f.time)) throw new Error(`plantFoot: frames[${i}].time phai la so huu han`);
    checkVec(f.pos, `frames[${i}].pos`);
  });
  if (!Array.isArray(plantRanges)) throw new Error('plantFoot: plantRanges phai la mang');
  const inRange = (t) => plantRanges.some(([a, b]) => t >= a && t <= b);
  const slideOf = (list) => {
    let m = 0;
    for (let i = 1; i < list.length; i++) {
      if (inRange(list[i].time) && inRange(list[i - 1].time)) m = Math.max(m, dist(list[i].pos, list[i - 1].pos));
    }
    return m;
  };
  const slideBeforeM = slideOf(frames);
  const out = frames.map((f) => ({ time: f.time, pos: [...f.pos] }));
  const plantedRanges = [];
  for (const [a, b] of plantRanges) {
    const idx = out.map((f, i) => (f.time >= a && f.time <= b ? i : -1)).filter((i) => i >= 0);
    if (idx.length === 0) continue;
    const mean = [0, 1, 2].map((k) => idx.reduce((s, i) => s + out[i].pos[k], 0) / idx.length);
    idx.forEach((i) => { out[i].pos = [...mean]; });
    plantedRanges.push([a, b]);
  }
  return { frames: out, slideBeforeM, slideAfterM: slideOf(out), plantedRanges };
}
/**
 * solveFootPlantIk(footTrajectory, groundY, plantRanges) — chan dap dat (330):
 * kep y ve groundY truoc, roi plantFoot. Tra {frames, slideBeforeM,
 * slideAfterM, plantedRanges, groundY}.
 */
export function solveFootPlantIk(footTrajectory, groundY, plantRanges) {
  if (!Number.isFinite(groundY)) throw new Error('solveFootPlantIk: groundY phai la so huu han');
  if (!Array.isArray(footTrajectory) || footTrajectory.length === 0) throw new Error('solveFootPlantIk: footTrajectory phai la mang khong rong');
  const clamped = footTrajectory.map((f) => ({ time: f.time, pos: [f.pos[0], Math.max(f.pos[1], groundY), f.pos[2]] }));
  const r = plantFoot(clamped, plantRanges);
  return { ...r, groundY };
}
/**
 * solveHandPlantIk(handTrajectory, surfacePoint, plantRanges) — tay chong
 * len be mat (331): trong khoang plant, tay giu dung tai surfacePoint.
 * Tra {frames, slideBeforeM, slideAfterM, plantedRanges}.
 */
export function solveHandPlantIk(handTrajectory, surfacePoint, plantRanges) {
  if (!Array.isArray(handTrajectory) || handTrajectory.length === 0) throw new Error('solveHandPlantIk: handTrajectory phai la mang khong rong');
  checkVec(surfacePoint, 'surfacePoint');
  handTrajectory.forEach((f, i) => checkVec(f.pos, `handTrajectory[${i}].pos`));
  const inRange = (t) => plantRanges.some(([a, b]) => t >= a && t <= b);
  const slideOf = (list) => {
    let m = 0;
    for (let i = 1; i < list.length; i++) {
      if (inRange(list[i].time) && inRange(list[i - 1].time)) m = Math.max(m, dist(list[i].pos, list[i - 1].pos));
    }
    return m;
  };
  const slideBeforeM = slideOf(handTrajectory);
  const out = handTrajectory.map((f) => ({
    time: f.time,
    pos: inRange(f.time) ? [...surfacePoint] : [...f.pos],
  }));
  return { frames: out, slideBeforeM, slideAfterM: slideOf(out), plantedRanges: [...plantRanges] };
}
/**
 * solveWallContactIk(points, target, lengths, wallX, opts={side:'pos'})
 * Cham tuong: mat phang x = wallX; side 'pos' = vung hop le x <= wallX,
 * side 'neg' = vung hop le x >= wallX. End vuot tuong thi keo dich ve
 * mat tuong va giai lai. Tra {points, error, converged, reachable, contact}. (327)
 */
export function solveWallContactIk(points, target, lengths, wallX, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  if (!Number.isFinite(wallX)) throw new Error('solveWallContactIk: wallX phai la so huu han');
  const side = opts.side ?? 'pos';
  if (side !== 'pos' && side !== 'neg') throw new Error("solveWallContactIk: side phai la 'pos' | 'neg'");
  const r = fabrikLocal(points, target, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  const endX = r.points[r.points.length - 1][0];
  const beyond = side === 'pos' ? endX > wallX : endX < wallX;
  if (!beyond) return { points: r.points, error: r.error, converged: r.converged, reachable: r.reachable, contact: false };
  const clampedTarget = [wallX, target[1], target[2]];
  const r2 = fabrikLocal(points, clampedTarget, lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  return { points: r2.points, error: dist(r2.points[r2.points.length - 1], clampedTarget), converged: r2.converged, reachable: r2.reachable, contact: true };
}

// --- Two-hand weapon / object grab (329/328) ---------------------------------
/**
 * solveTwoHandWeaponIk(chainL, chainR, weapon, opts)
 * chainL/R: {points, lengths}; weapon: {gripLPos, gripRPos} hoac
 * {center, axisDir, gripDistance} — 2 tay nam 2 diem grip tren truc vu khi.
 * Giai moi tay ve grip cua no. Tra {left:{points,error}, right:{points,error},
 * gripDistanceM, gripErrorM}. (329)
 */
export function solveTwoHandWeaponIk(chainL, chainR, weapon, opts = {}) {
  if (!chainL || !chainR || !weapon) throw new Error('solveTwoHandWeaponIk: can chainL, chainR, weapon');
  checkChain(chainL.points, chainL.lengths); checkChain(chainR.points, chainR.lengths);
  let gripL, gripR;
  if (weapon.gripLPos && weapon.gripRPos) {
    checkVec(weapon.gripLPos, 'weapon.gripLPos'); checkVec(weapon.gripRPos, 'weapon.gripRPos');
    gripL = weapon.gripLPos; gripR = weapon.gripRPos;
  } else if (weapon.center && weapon.axisDir && Number.isFinite(weapon.gripDistance)) {
    checkVec(weapon.center, 'weapon.center'); checkVec(weapon.axisDir, 'weapon.axisDir');
    if (!(weapon.gripDistance > 0)) throw new Error('solveTwoHandWeaponIk: gripDistance phai > 0');
    const axis = norm(weapon.axisDir);
    const half = weapon.gripDistance / 2;
    gripL = sub(weapon.center, scale(axis, half));
    gripR = add(weapon.center, scale(axis, half));
  } else throw new Error('solveTwoHandWeaponIk: weapon can {gripLPos, gripRPos} hoac {center, axisDir, gripDistance}');
  const it = opts.iterations ?? 10;
  const tol = opts.tolerance ?? 0.001;
  const l = fabrikLocal(chainL.points, gripL, chainL.lengths, it, tol);
  const r = fabrikLocal(chainR.points, gripR, chainR.lengths, it, tol);
  const endL = l.points[l.points.length - 1];
  const endR = r.points[r.points.length - 1];
  return {
    left: { points: l.points, error: l.error, converged: l.converged, reachable: l.reachable },
    right: { points: r.points, error: r.error, converged: r.converged, reachable: r.reachable },
    gripDistanceM: dist(endL, endR),
    gripErrorM: dist(endL, gripL) + dist(endR, gripR),
  };
}
/**
 * solveObjectGrabIk(chain, handlePos, approachDir, opts) — tay nam vat (328):
 * FABRIK ve handle; gripAligned=true khi huong doan cuoi lech khoi
 * approachDir <= 30°. Tra {points, error, converged, reachable, gripAligned,
 * alignDeg}.
 */
export function solveObjectGrabIk(chain, handlePos, approachDir, opts = {}) {
  if (!chain) throw new Error('solveObjectGrabIk: chain bat buoc');
  checkChain(chain.points, chain.lengths); checkVec(handlePos, 'handlePos'); checkVec(approachDir, 'approachDir');
  const r = fabrikLocal(chain.points, handlePos, chain.lengths, opts.iterations ?? 10, opts.tolerance ?? 0.001);
  const lastDir = norm(sub(r.points[r.points.length - 1], r.points[r.points.length - 2]));
  const alignDeg = angleDeg(lastDir, approachDir);
  return { points: r.points, error: r.error, converged: r.converged, reachable: r.reachable, gripAligned: alignDeg <= 30, alignDeg };
}

// --- Look-at IK (333) ---------------------------------------------------------
/**
 * solveLookAtIk(headPos, targetPos, forward=[0,0,1], opts={maxAngleDeg:60})
 * Goc yaw (quanh Y, + = quay ve +X khi nhin +Z) va pitch (len/xuong)
 * de nhin ve target, kep tong goc lech ve maxAngleDeg.
 * Tra {yawDeg, pitchDeg, angleDeg, clamped, forwardAfter}.
 */
export function solveLookAtIk(headPos, targetPos, forward = [0, 0, 1], opts = {}) {
  checkVec(headPos, 'headPos'); checkVec(targetPos, 'targetPos'); checkVec(forward, 'forward');
  const maxAngleDeg = opts.maxAngleDeg ?? 60;
  if (!(maxAngleDeg > 0 && maxAngleDeg <= 180)) throw new Error('solveLookAtIk: maxAngleDeg phai trong (0, 180]');
  const fwd = norm(forward);
  const toTarget = sub(targetPos, headPos);
  if (len(toTarget) < 1e-12) throw new Error('solveLookAtIk: target trung headPos');
  const dir = norm(toTarget);
  const totalDeg = angleDeg(fwd, dir);
  const fwdXZ = norm([fwd[0], 0, fwd[2]]);
  const dirXZ = norm([dir[0], 0, dir[2]]);
  let yawDeg = 0;
  if (len([dir[0], 0, dir[2]]) > 1e-9 && len([fwd[0], 0, fwd[2]]) > 1e-9) {
    const crossY = fwdXZ[2] * dirXZ[0] - fwdXZ[0] * dirXZ[2];
    yawDeg = Math.atan2(crossY, dot(fwdXZ, dirXZ)) * 180 / Math.PI;
  }
  const pitchFwd = Math.atan2(fwd[1], Math.hypot(fwd[0], fwd[2])) * 180 / Math.PI;
  const pitchDir = Math.atan2(dir[1], Math.hypot(dir[0], dir[2])) * 180 / Math.PI;
  let pitchDeg = pitchDir - pitchFwd;
  let clamped = false;
  if (totalDeg > maxAngleDeg) {
    clamped = true;
    const f = maxAngleDeg / totalDeg;
    yawDeg *= f;
    pitchDeg *= f;
  }
  // forwardAfter: xoay fwd ve phia dir mot goc min(total, maxAngle).
  const rotAngle = Math.min(totalDeg, maxAngleDeg) * Math.PI / 180;
  const axis = cross(fwd, dir);
  const forwardAfter = len(axis) < 1e-12 ? [...dir] : rotateAroundAxis(fwd, norm(axis), rotAngle);
  return { yawDeg, pitchDeg, angleDeg: totalDeg, clamped, forwardAfter };
}

// --- Balance-aware IK (334) ---------------------------------------------------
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
/**
 * solveBalanceIk(hipsPos, comOffset, supportPolygon, opts={})
 * comOffset: vector tu hips toi khoi tam (COM); supportPolygon: [[x,z],...]
 * (da giac ho tro tren mat dat, it nhat 3 diem). Neu hinh chieu COM nam
 * ngoai da giac thi dich hips sao cho COM ve diem gan nhat tren bien.
 * Tra {hipsPos, comProjected, inside, shiftM, nearestPoint}.
 */
export function solveBalanceIk(hipsPos, comOffset, supportPolygon, opts = {}) {
  checkVec(hipsPos, 'hipsPos'); checkVec(comOffset, 'comOffset');
  if (!Array.isArray(supportPolygon) || supportPolygon.length < 3) throw new Error('solveBalanceIk: supportPolygon can it nhat 3 diem [x,z]');
  supportPolygon.forEach((p, i) => {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) throw new Error(`solveBalanceIk: supportPolygon[${i}] phai la [x,z]`);
  });
  const com = add(hipsPos, comOffset);
  const proj = [com[0], com[2]];
  if (pointInPolygonXZ(proj[0], proj[1], supportPolygon)) {
    return { hipsPos: [...hipsPos], comProjected: proj, inside: true, shiftM: 0, nearestPoint: [...proj] };
  }
  let nearest = null, best = Infinity;
  for (let i = 0; i < supportPolygon.length; i++) {
    const a = supportPolygon[i];
    const b = supportPolygon[(i + 1) % supportPolygon.length];
    const c = closestPointOnSegmentXZ(proj[0], proj[1], a[0], a[1], b[0], b[1]);
    const d = Math.hypot(c[0] - proj[0], c[1] - proj[1]);
    if (d < best) { best = d; nearest = c; }
  }
  const shift = [nearest[0] - proj[0], 0, nearest[1] - proj[1]];
  return {
    hipsPos: add(hipsPos, shift), comProjected: [...nearest],
    inside: false, shiftM: best, nearestPoint: [...nearest],
  };
}

// --- Neck / head / finger / toe (316/317/315/319/321) ------------------------
/**
 * solveNeckHeadIk(points, target, lengths, opts={maxBendDegPerJoint:30, ...})
 * Chain co/cau: FABRIK + cap goc gap moi khop (nhu spine). Tra {points,
 * error, converged, reachable, maxBendDeg}.
 */
export function solveNeckHeadIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const r = solveSpineIk(points, target, lengths, {
    maxBendDegPerJoint: opts.maxBendDegPerJoint ?? 30,
    iterations: opts.iterations ?? 10, tolerance: opts.tolerance ?? 0.001,
  });
  return { points: r.points, error: r.error, converged: r.converged, reachable: r.reachable, maxBendDeg: r.maxBendDeg };
}
/**
 * solveFingerIk(points, target, lengths, opts={maxCurlDegPerJoint:45, ...})
 * Chain ngon tay (N diem): FABRIK + cap goc gap moi khop ve maxCurlDeg.
 * Tra {points, error, converged, reachable, maxCurlDeg}.
 */
export function solveFingerIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const r = solveSpineIk(points, target, lengths, {
    maxBendDegPerJoint: opts.maxCurlDegPerJoint ?? 45,
    iterations: opts.iterations ?? 10, tolerance: opts.tolerance ?? 0.001,
  });
  return { points: r.points, error: r.error, converged: r.converged, reachable: r.reachable, maxCurlDeg: r.maxBendDeg };
}
/**
 * solveToeIk(points, target, lengths) — chain ngon chan 2 diem: dat end
 * len target neu trong tam, khong thi duoi thang ve target. (319)
 * Tra {points, error, reachable}.
 */
export function solveToeIk(points, target, lengths) {
  checkChain(points, lengths); checkVec(target, 'target');
  const r = fabrikLocal(points, target, lengths, 10, 0.001);
  return { points: r.points, error: r.error, reachable: r.reachable };
}

// --- Whole-body / multi-arm / multi-leg (324/325/322/323) --------------------
function solveChainSet(chains, opts = {}) {
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('solveChainSet: chains phai la mang khong rong');
  const it = opts.iterations ?? 10;
  const tol = opts.tolerance ?? 0.001;
  const order = chains.map((c, i) => ({ c, i }))
    .sort((a, b) => (b.c.priority ?? 0) - (a.c.priority ?? 0) || a.i - b.i);
  const results = new Array(chains.length);
  for (const { c, i } of order) {
    checkChain(c.points, c.lengths); checkVec(c.target, `chains[${i}].target`);
    const weight = c.weight ?? 1;
    if (!Number.isFinite(weight) || weight < 0 || weight > 1) throw new Error(`solveChainSet: chains[${i}].weight phai trong [0,1]`);
    const r = fabrikLocal(c.points, c.target, c.lengths, it, tol);
    const points = r.points.map((p, j) => lerpVec(c.points[j], p, weight));
    const error = dist(points[points.length - 1], c.target);
    results[i] = {
      name: c.name ?? `chain_${i}`, points, error,
      converged: error <= tol, reachable: r.reachable, weight, priority: c.priority ?? 0,
    };
  }
  return {
    results,
    maxError: Math.max(...results.map((x) => x.error)),
    allConverged: results.every((x) => x.converged),
    solvedOrder: order.map(({ c, i }) => c.name ?? `chain_${i}`),
  };
}
/**
 * solveWholeBodyIk(chains, opts) — giai dong thoi tat ca chain cua co the
 * (tay, chan, cot song...) theo thu tu priority; moi chain co root ghim
 * rieng. Tra {results, maxError, allConverged, solvedOrder}. (324/325)
 * Gioi han: cac chain doc lap — khong giai lien ket khop chung.
 */
export function solveWholeBodyIk(chains, opts = {}) {
  return solveChainSet(chains, opts);
}
/** solveMultiArmIk(chains, opts) — giai dong thoi cac chain tay (322). */
export function solveMultiArmIk(chains, opts = {}) {
  return solveChainSet(chains, opts);
}
/** solveMultiLegIk(chains, opts) — giai dong thoi cac chain chan (323). */
export function solveMultiLegIk(chains, opts = {}) {
  return solveChainSet(chains, opts);
}

// --- Mocap IK correction (335) — KHONG co du lieu mocap that -----------------
/** mocapIkCorrection() — tra available:false that: clip hien tai la procedural. */
export function mocapIkCorrection() {
  return {
    available: false,
    reason: 'Khong co du lieu mocap that: clip hien tai la procedural (13/14/15/16/17), khong the sua IK theo mocap. Can ban ghi mocap that (video/pose 3D) moi dung duoc.',
  };
}

// --- IK animation library / cleanup / smooth / bake / retarget (355/351/352/345/353/354) ---
/**
 * createIkAnimationLibrary() — kho luu chuyen dong cua IK target (355):
 * {clips:{name: {name, targetKeys}}, order:[...]}. targetKeys la mang
 * {time, positions:{targetName:[x,y,z]}}.
 */
export function createIkAnimationLibrary() {
  return { clips: {}, order: [] };
}
/** addIkAnimation(lib, name, targetKeys) — them clip; trung ten thi throw. */
export function addIkAnimation(lib, name, targetKeys) {
  if (!lib || !lib.clips) throw new Error('addIkAnimation: lib bat buoc');
  if (typeof name !== 'string' || !name) throw new Error('addIkAnimation: name phai la chuoi khong rong');
  if (lib.clips[name]) throw new Error(`addIkAnimation: clip '${name}' da ton tai`);
  if (!Array.isArray(targetKeys) || targetKeys.length === 0) throw new Error('addIkAnimation: targetKeys phai la mang khong rong');
  targetKeys.forEach((k, i) => {
    if (!k || !Number.isFinite(k.time) || !k.positions || typeof k.positions !== 'object') throw new Error(`addIkAnimation: targetKeys[${i}] can {time, positions}`);
    for (const [tn, p] of Object.entries(k.positions)) checkVec(p, `targetKeys[${i}].positions.${tn}`);
  });
  lib.clips[name] = { name, targetKeys: JSON.parse(JSON.stringify(targetKeys)) };
  lib.order.push(name);
  return lib.clips[name];
}
export function getIkAnimation(lib, name) {
  if (!lib || !lib.clips) throw new Error('getIkAnimation: lib bat buoc');
  return lib.clips[name] ?? null;
}
export function listIkAnimations(lib) {
  if (!lib || !Array.isArray(lib.order)) throw new Error('listIkAnimations: lib bat buoc');
  return [...lib.order];
}
export function removeIkAnimation(lib, name) {
  if (!lib || !lib.clips) throw new Error('removeIkAnimation: lib bat buoc');
  if (!lib.clips[name]) throw new Error(`removeIkAnimation: khong co clip '${name}'`);
  delete lib.clips[name];
  lib.order = lib.order.filter((n) => n !== name);
  return true;
}
/**
 * cleanupIkKeys(keys, tolM=0.001) — bo key nam gan nhu tren doan thang
 * giua 2 key ke (351). keys: [{time, position}]. Tra {keys, removed}.
 */
export function cleanupIkKeys(keys, tolM = 0.001) {
  if (!Array.isArray(keys)) throw new Error('cleanupIkKeys: keys phai la mang');
  if (!(tolM >= 0)) throw new Error('cleanupIkKeys: tolM phai >= 0');
  keys.forEach((k, i) => checkVec(k.position, `keys[${i}].position`));
  if (keys.length <= 2) return { keys: keys.map((k) => ({ ...k, position: [...k.position] })), removed: 0 };
  const keep = [keys[0]];
  let removed = 0;
  for (let i = 1; i < keys.length - 1; i++) {
    const a = keep[keep.length - 1].position;
    const b = keys[i + 1].position;
    const p = keys[i].position;
    const ab = sub(b, a);
    const l2 = dot(ab, ab);
    const t = l2 < 1e-12 ? 0 : clamp(dot(sub(p, a), ab) / l2, 0, 1);
    const closest = add(a, scale(ab, t));
    if (dist(p, closest) <= tolM) removed++;
    else keep.push(keys[i]);
  }
  keep.push(keys[keys.length - 1]);
  return { keys: keep.map((k) => ({ ...k, position: [...k.position] })), removed };
}
/**
 * smoothIkTargetKeys(keys, passes=1) — lam muot vi tri target bang trung
 * binh truot cua so 3 (352). Key dau/cuoi giu nguyen. Tra keys moi.
 */
export function smoothIkTargetKeys(keys, passes = 1) {
  if (!Array.isArray(keys)) throw new Error('smoothIkTargetKeys: keys phai la mang');
  if (!Number.isInteger(passes) || passes < 0) throw new Error('smoothIkTargetKeys: passes phai la so nguyen >= 0');
  keys.forEach((k, i) => checkVec(k.position, `keys[${i}].position`));
  let cur = keys.map((k) => ({ ...k, position: [...k.position] }));
  for (let p = 0; p < passes; p++) {
    const next = cur.map((k) => ({ ...k, position: [...k.position] }));
    for (let i = 1; i < cur.length - 1; i++) {
      next[i].position = [0, 1, 2].map((ax) => (cur[i - 1].position[ax] + cur[i].position[ax] + cur[i + 1].position[ax]) / 3);
    }
    cur = next;
  }
  return cur;
}
/**
 * bakeIkToClip(solvedFrames, fps=30) — bake cac frame IK da giai thanh
 * clip du lieu (345): solvedFrames [{time, positions:{targetName:pos}}].
 * Tra {times, tracks:{name:{times, positions}}, fps, duration}.
 */
export function bakeIkToClip(solvedFrames, fps = 30) {
  if (!Array.isArray(solvedFrames) || solvedFrames.length === 0) throw new Error('bakeIkToClip: solvedFrames phai la mang khong rong');
  if (!Number.isFinite(fps) || fps <= 0) throw new Error('bakeIkToClip: fps phai > 0');
  solvedFrames.forEach((f, i) => {
    if (!f || !Number.isFinite(f.time) || !f.positions || typeof f.positions !== 'object') throw new Error(`bakeIkToClip: solvedFrames[${i}] can {time, positions}`);
    for (const [tn, p] of Object.entries(f.positions)) checkVec(p, `solvedFrames[${i}].positions.${tn}`);
  });
  const times = solvedFrames.map((f) => f.time);
  const names = [...new Set(solvedFrames.flatMap((f) => Object.keys(f.positions)))];
  const tracks = {};
  for (const name of names) {
    tracks[name] = {
      times: [...times],
      positions: solvedFrames.map((f) => (f.positions[name] ? [...f.positions[name]] : null)),
    };
  }
  return { times, tracks, fps, duration: times[times.length - 1] - times[0] };
}
/**
 * retargetIkTarget(targetPos, sourceHeightM, targetHeightM) — doi ti le
 * vi tri target theo ti le chieu cao (353). Tra vi tri moi.
 */
export function retargetIkTarget(targetPos, sourceHeightM, targetHeightM) {
  checkVec(targetPos, 'targetPos');
  if (!(sourceHeightM > 0 && targetHeightM > 0)) throw new Error('retargetIkTarget: chieu cao phai > 0');
  const s = targetHeightM / sourceHeightM;
  return scale(targetPos, s);
}
/**
 * ikPosePresets() — preset vi tri IK target (world, theo profile human
 * 1.8 m, hips [0,0.92,0]) (354). Du lieu thuan, caller tu giai bang 44.
 */
export function ikPosePresets() {
  return {
    reachForward: {
      arm_L: [-0.55, 1.25, 0.45], arm_R: [0.55, 1.25, 0.45],
      leg_L: [-0.11, 0.05, 0.1], leg_R: [0.11, 0.05, 0.1],
    },
    handsUp: {
      arm_L: [-0.45, 1.85, 0.05], arm_R: [0.45, 1.85, 0.05],
      leg_L: [-0.11, 0.05, 0], leg_R: [0.11, 0.05, 0],
    },
    crouch: {
      arm_L: [-0.4, 0.9, 0.25], arm_R: [0.4, 0.9, 0.25],
      leg_L: [-0.15, 0.05, 0.15], leg_R: [0.15, 0.05, 0.15],
    },
    tPose: {
      arm_L: [-0.85, 1.45, 0], arm_R: [0.85, 1.45, 0],
      leg_L: [-0.11, 0.05, 0], leg_R: [0.11, 0.05, 0],
    },
  };
}

// --- Fingertip chain IK 3D (2.3, bo sung cho 315/321) ------------------------
// Giai chain ngon tay o muc DIEM (FABRIK 3D, khong cap goc o muc diem):
// khac voi CCD cua module 57 (chi xoay quanh truc Z cuc bo nen dau ngon
// khong bao gio roi khoi mat phang curl — muc tieu lech Z 10 mm la
// "khong toi duoc" du con trong tam). Solver nay cho biet muc tieu co toi
// duoc trong 3D khong (reachable) va residual nho nhat dat duoc khi chi
// doi vi tri cac khop (khong doi do dai doan). Dung lam "oracle" cho
// solver pose 2 truc o module 70: neu FABRIK 3D da khong toi duoc thi muc
// tieu that su ngoai tam; neu toi duoc ma CCD 1 truc khong toi thi loi o
// truc xoay, khong phai o tam voi.
/**
 * solveFingertipChainIk(points, target, lengths, opts={iterations:50, tolerance:0.001})
 * points: vi tri cac khop + dau ngon (N diem); lengths: N-1 do dai doan.
 * Tra {points, error, converged, reachable, iterations}.
 */
export function solveFingertipChainIk(points, target, lengths, opts = {}) {
  checkChain(points, lengths); checkVec(target, 'target');
  const iterations = opts.iterations ?? 50;
  const tolerance = opts.tolerance ?? 0.001;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('solveFingertipChainIk: iterations phai la so nguyen >= 1');
  if (!(tolerance > 0)) throw new Error('solveFingertipChainIk: tolerance phai > 0');
  const r = fabrikLocal(points, target, lengths, iterations, tolerance);
  return {
    points: r.points, error: r.error, converged: r.converged,
    reachable: r.reachable, iterations: r.iterations, tolerance,
  };
}
