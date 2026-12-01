// 65-a2-complete.js — RIGA 2.3 nhom A2 (FK/Pose + IK/FK)
// Lam gi: dua 95 muc 🟡 A2 (FEATURE_MAP.md 201–505 + 1161–1205, TRU 492
//   theo lenh skip cua parent) len ✅ bang API rieng tuong minh + UI panel
//   + do that bang so (goc khop, travel, sai so m/mm). File DOC LAP, khong
//   import module khac (ke ca 09/10/41/44–47): vec/FABRIK/CCD/two-bone
//   copy cuc bo, theo convention 44.
//   - 203–206/210/211/216/217: solver rieng (3-bone, multi, full, partial,
//     numerical, iterative, position, rotation) + settings UI.
//   - 219–221/242: IK theo space (local/world/parent) + target space.
//   - 223/224/345: realtime step moi frame + bake IK->clip chuyen biet.
//   - 235/236/245/250/350/352: snap/reset/blend/keyframe/loop/smooth target.
//   - 255/256/259/262–264/268/269: pole angle/direction/alignment/auto/
//     elbow/knee/reset/mirror.
//   - 276–278/283/284/287/288/290: solver settings + length/weight/lock/scale.
//   - 291–301/304–306/308/310: limit tung truc/khop (elbow 145, knee 135,
//     shoulder/hip ±120, wrist ±70, ankle ±45, twist 15) + chong sup/do.
//   - 318/320/322/323/332/346/354: foot/shoulder/multi-arm/multi-leg/
//     reach/blend/preset IK.
//   - 356/358–363: FK solver that (tra world pos) + translate/scale/
//     parent/child/hierarchy/propagation.
//   - 376–393: FK control set day du shape theo map (sphere/circle/square/arrow).
//   - 405/453/497/1161/1166/1168–1170/1179/1198/1199: pivot that + matrix
//     match + match pose + pose mode + select + duplicate + adjust.
// Gioi han:
//   - 492 Bake FK to IK KHONG lam (nam trong danh sach skip cua parent).
//   - Multi-arm/multi-leg giai tung chain doc lap, root moi chain ghim co
//     dinh; khop chung giua 2 chain KHONG giai lien ket (nhu 44).
//   - Real-time IK o day la step() giai moi frame theo yeu cau (khong co
//     requestAnimationFrame tu chay trong module thuan); panel goi step().
//   - Khong DOM/three khi import; chi tao DOM trong registerA23Panel.
//   - Don vi met, do. FEATURE_MAP: 203,204,205,206,210,211,216,217,219,220,
//     221,223,224,235,236,242,245,250,255,256,259,262,263,264,268,269,276,
//     277,278,283,284,287,288,290,291,292,293,294,295,296,297,298,299,300,
//     301,304,305,306,308,310,318,320,322,323,332,345,346,350,352,354,356,
//     358,359,360,361,362,363,376,377,378,379,380,382,383,384,385,386,387,
//     388,389,390,391,392,393,405,453,497,1161,1166,1168,1169,1170,1179,1198,1199.

function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`a2-complete: ${name} phai la [x,y,z] so huu han`);
  }
  return v;
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const dist = (a, b) => len(sub(a, b));
const norm = (a) => { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); };
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const lerp = (a, b, t) => a + (b - a) * t;
const lerpVec = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * R2D;
}
function rotateAroundAxis(v, k, angleRad) {
  const c = Math.cos(angleRad), s = Math.sin(angleRad);
  const kv = cross(k, v);
  return [v[0] * c + kv[0] * s + k[0] * dot(k, v) * (1 - c),
    v[1] * c + kv[1] * s + k[1] * dot(k, v) * (1 - c),
    v[2] * c + kv[2] * s + k[2] * dot(k, v) * (1 - c)];
}
function eulerToMat(eulerDeg, order = 'XYZ') {
  const [ex, ey, ez] = eulerDeg.map((d) => d * D2R);
  const cx = Math.cos(ex), sx = Math.sin(ex);
  const cy = Math.cos(ey), sy = Math.sin(ey);
  const cz = Math.cos(ez), sz = Math.sin(ez);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  const mul = (A, B) => [0, 1, 2].map((i) => [0, 1, 2].map((j) =>
    A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
  const byOrder = { XYZ: mul(mul(Rz, Ry), Rx), XZY: mul(mul(Ry, Rz), Rx), YXZ: mul(mul(Rz, Rx), Ry),
    YZX: mul(mul(Rx, Rz), Ry), ZXY: mul(mul(Ry, Rx), Rz), ZYX: mul(mul(Rx, Ry), Rz) };
  const m = byOrder[order];
  if (!m) throw new Error(`a2-complete: order khong hop le: ${order}`);
  return m;
}
function matVec(m, v) {
  return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
}
function matTranspose(m) { return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]]; }
function matMul(A, B) {
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) =>
    A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j]));
}
function matToEulerDegXYZ(m) {
  // XYZ intrinsic: R = Rz*Ry*Rx.
  const sy = clamp(m[0][2], -1, 1);
  const ey = Math.asin(sy);
  const ex = Math.atan2(-m[1][2], m[2][2]);
  const ez = Math.atan2(-m[0][1], m[0][0]);
  return [ex * R2D, ey * R2D, ez * R2D];
}
function checkChain(points, lengths) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('a2-complete: points can it nhat 2 diem');
  points.forEach((p, i) => checkVec(p, `points[${i}]`));
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('a2-complete: lengths.length phai = points.length - 1');
  }
  lengths.forEach((l, i) => {
    if (!Number.isFinite(l) || l <= 0) throw new Error(`a2-complete: lengths[${i}] phai > 0`);
  });
}
function interiorAngleDeg(prev, joint, next) {
  return angleDeg(sub(prev, joint), sub(next, joint));
}

// ---- Solver co so (FABRIK / CCD / two-bone, copy cuc bo) -----------------
export function fabrikSolve(points, target, lengths, iterations = 10, tolerance = 0.001) {
  checkChain(points, lengths);
  checkVec(target, 'target');
  const pts = points.map((p) => [...p]);
  const root = [...pts[0]];
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  let converged = false, it = 0;
  if (dist(root, target) > totalLen) {
    // Ngoai tam: duoi thang ve target.
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(target, pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
    return { points: pts, iterations: 0, error: dist(pts[pts.length - 1], target), converged: false, reachable: false };
  }
  for (it = 0; it < iterations; it++) {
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
    if (dist(pts[pts.length - 1], target) <= tolerance) { converged = true; it += 1; break; }
  }
  return { points: pts, iterations: it, error: dist(pts[pts.length - 1], target), converged, reachable: true };
}
export function ccdSolve(points, target, lengths, iterations = 10, tolerance = 0.001) {
  checkChain(points, lengths);
  checkVec(target, 'target');
  const pts = points.map((p) => [...p]);
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const root = [...pts[0]];
  if (dist(root, target) > totalLen) {
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(target, pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
    return { points: pts, jointRotDeg: new Array(points.length - 1).fill(0), iterations: 0, error: dist(pts[pts.length - 1], target), converged: false, reachable: false };
  }
  const jointRotDeg = new Array(points.length - 1).fill(0);
  let converged = false, it = 0;
  for (it = 0; it < iterations; it++) {
    for (let i = pts.length - 2; i >= 0; i--) {
      const toEnd = sub(pts[pts.length - 1], pts[i]);
      const toTarget = sub(target, pts[i]);
      if (len(toEnd) < 1e-12 || len(toTarget) < 1e-12) continue;
      const axis = norm(cross(toEnd, toTarget));
      let ang = angleDeg(toEnd, toTarget);
      if (len(axis) < 1e-9) { ang = 0; }
      const rotRad = ang * D2R;
      for (let j = i + 1; j < pts.length; j++) {
        pts[j] = add(pts[i], rotateAroundAxis(sub(pts[j], pts[i]), len(axis) < 1e-9 ? [0, 0, 1] : axis, rotRad));
      }
      jointRotDeg[i] += ang;
    }
    if (dist(pts[pts.length - 1], target) <= tolerance) { converged = true; it += 1; break; }
  }
  return { points: pts, jointRotDeg, iterations: it, error: dist(pts[pts.length - 1], target), converged, reachable: true };
}
export function twoBoneSolve(rootPos, midPos, endPos, targetPos, polePos, lenA, lenB) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos');
  if (lenA <= 0 || lenB <= 0) throw new Error('a2-complete: lenA/lenB phai > 0');
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let reachable = true, clamped = false, d = dRaw;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < minReach || dRaw < 1e-9) { d = Math.max(minReach, 1e-9); reachable = false; clamped = true; }
  const axis = dRaw < 1e-9 ? [0, 0, 1] : norm(toTarget);
  const target = add(rootPos, scale(axis, d));
  let bendDir;
  if (polePos) bendDir = poleDirectionVec(rootPos, target, polePos);
  else if (midPos) {
    const m = sub(midPos, rootPos);
    const perp = sub(m, scale(axis, dot(m, axis)));
    bendDir = len(perp) > 1e-9 ? norm(perp) : poleDirectionVec(rootPos, target, add(rootPos, [0, 0, 1]));
  } else bendDir = poleDirectionVec(rootPos, target, add(rootPos, [0, 0, 1]));
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midOut = add(rootPos, add(scale(axis, lenA * Math.cos(angleA)), scale(bendDir, lenA * Math.sin(angleA))));
  const elbowAngleDeg = angleDeg(sub(rootPos, midOut), sub(target, midOut));
  return { midPos: midOut, endPos: [...target], target, reachable, clamped, elbowAngleDeg };
}

// ---- 276/277/278: solver settings (UI setting) ---------------------------
export const DEFAULT_IK_SOLVER_SETTINGS = Object.freeze({
  maxIterations: 10, tolerance: 0.001, positionTolerance: 0.001, method: 'fabrik',
});
export function createIkSolverSettings(opts = {}) {
  const s = { ...DEFAULT_IK_SOLVER_SETTINGS, ...opts };
  if (!Number.isInteger(s.maxIterations) || s.maxIterations < 1 || s.maxIterations > 200) {
    throw new Error('a2-complete: maxIterations phai la so nguyen 1..200');
  }
  if (!Number.isFinite(s.tolerance) || s.tolerance <= 0 || s.tolerance > 0.1) {
    throw new Error('a2-complete: tolerance phai trong (0, 0.1]');
  }
  if (!Number.isFinite(s.positionTolerance) || s.positionTolerance <= 0 || s.positionTolerance > 0.1) {
    throw new Error('a2-complete: positionTolerance phai trong (0, 0.1]');
  }
  if (s.method !== 'fabrik' && s.method !== 'ccd' && s.method !== 'analytic') {
    throw new Error('a2-complete: method phai la fabrik/ccd/analytic');
  }
  return s;
}
// Mo ta setting cho panel UI (label/min/max/step) — de integrator ve input.
export function ikSolverSettingsSpec() {
  return [
    { key: 'maxIterations', label: 'Maximum Iterations', type: 'int', min: 1, max: 200, step: 1, def: 10 },
    { key: 'tolerance', label: 'Solver Precision', type: 'float', min: 0.0001, max: 0.1, step: 0.0005, def: 0.001 },
    { key: 'positionTolerance', label: 'Position Tolerance (m)', type: 'float', min: 0.0001, max: 0.1, step: 0.0005, def: 0.001 },
    { key: 'method', label: 'Method', type: 'select', options: ['fabrik', 'ccd', 'analytic'], def: 'fabrik' },
  ];
}

// ---- 203–206/210/211/216/217: solver rieng -------------------------------
// 203 — Three-Bone IK: 4 diem / 3 doan, tra goc 2 khop giua + error.
export function solveThreeBoneIk(points, target, lengths, settings = createIkSolverSettings()) {
  if (!Array.isArray(points) || points.length !== 4) throw new Error('a2-complete: three-bone can dung 4 diem');
  if (!Array.isArray(lengths) || lengths.length !== 3) throw new Error('a2-complete: three-bone can dung 3 lengths');
  const r = fabrikSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
  const jointAnglesDeg = [interiorAngleDeg(r.points[0], r.points[1], r.points[2]),
    interiorAngleDeg(r.points[1], r.points[2], r.points[3])];
  return { ...r, method: 'three-bone', jointAnglesDeg, segments: 3 };
}
// 204 — Multi-Bone IK: N diem, tra goc moi khop giua.
export function solveMultiBoneIk(points, target, lengths, settings = createIkSolverSettings()) {
  const r = fabrikSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
  const jointAnglesDeg = [];
  for (let i = 1; i < r.points.length - 1; i++) jointAnglesDeg.push(interiorAngleDeg(r.points[i - 1], r.points[i], r.points[i + 1]));
  return { ...r, method: 'multi-bone', jointAnglesDeg };
}
// 205 — Full Chain IK: giai toan bo chain (alias ro rang ve API).
export function solveFullChainIk(points, target, lengths, settings = createIkSolverSettings()) {
  const r = solveMultiBoneIk(points, target, lengths, settings);
  return { ...r, method: 'full-chain', fullChain: true };
}
// 206 — Partial Chain IK: chi giai doan [startIndex..endIndex], ghep lai.
export function solvePartialChainIk(points, target, lengths, startIndex, endIndex, settings = createIkSolverSettings()) {
  checkChain(points, lengths);
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) || startIndex < 0 || endIndex >= points.length || endIndex - startIndex < 1) {
    throw new Error('a2-complete: startIndex/endIndex khong hop le (can it nhat 1 doan)');
  }
  const subPoints = points.slice(startIndex, endIndex + 1);
  const subLengths = lengths.slice(startIndex, endIndex);
  const r = fabrikSolve(subPoints, target, subLengths, settings.maxIterations, settings.tolerance);
  const full = points.map((p) => [...p]);
  for (let i = startIndex; i <= endIndex; i++) full[i] = r.points[i - startIndex];
  return { ...r, method: 'partial-chain', points: full, startIndex, endIndex,
    error: dist(full[endIndex], target) };
}
// 210 — Numerical IK: chon phuong phap so (fabrik/ccd) theo settings.
export function solveNumericalIk(points, target, lengths, settings = createIkSolverSettings()) {
  if (settings.method === 'ccd') {
    const r = ccdSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
    return { ...r, method: 'numerical-ccd' };
  }
  const r = fabrikSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
  return { ...r, method: 'numerical-fabrik' };
}
// 211 — Iterative IK: tra lich su error tung vong lap.
export function solveIterativeIk(points, target, lengths, settings = createIkSolverSettings()) {
  checkChain(points, lengths);
  const history = [];
  const pts = points.map((p) => [...p]);
  const root = [...pts[0]];
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  history.push({ iteration: 0, error: dist(pts[pts.length - 1], target) });
  if (dist(root, target) > totalLen) {
    for (let i = 0; i < lengths.length; i++) {
      const dir = norm(sub(target, pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, lengths[i]));
    }
    history.push({ iteration: 1, error: dist(pts[pts.length - 1], target) });
    return { points: pts, history, iterations: 1, error: history[1].error, converged: false, reachable: false, method: 'iterative' };
  }
  let converged = false, it = 0;
  for (it = 0; it < settings.maxIterations; it++) {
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
    const err = dist(pts[pts.length - 1], target);
    history.push({ iteration: it + 1, error: err });
    if (err <= settings.tolerance) { converged = true; it += 1; break; }
  }
  return { points: pts, history, iterations: it, error: history[history.length - 1].error,
    converged, reachable: true, method: 'iterative',
    errorDecreasing: history.every((h, i) => i === 0 || h.error <= history[i - 1].error + 1e-12) };
}
// 216 — Position-Based IK (FABRIK).
export function solvePositionIk(points, target, lengths, settings = createIkSolverSettings()) {
  const r = fabrikSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
  return { ...r, method: 'position-based' };
}
// 217 — Rotation-Based IK (CCD, tra goc xoay tung khop).
export function solveRotationIk(points, target, lengths, settings = createIkSolverSettings()) {
  const r = ccdSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
  return { ...r, method: 'rotation-based' };
}

// ---- 219–221/242: IK theo space -------------------------------------------
// frame: {origin:[x,y,z], rotDeg:[x,y,z]}. local->world: origin + R*local.
export function createIkSpaceFrame(origin = [0, 0, 0], rotDeg = [0, 0, 0]) {
  checkVec(origin, 'origin');
  if (!Array.isArray(rotDeg) || rotDeg.length !== 3 || !rotDeg.every(Number.isFinite)) {
    throw new Error('a2-complete: rotDeg phai la [x,y,z] so');
  }
  return { origin: [...origin], rotDeg: [...rotDeg] };
}
export function ikSpaceToWorld(point, frame) {
  checkVec(point, 'point');
  return add(frame.origin, matVec(eulerToMat(frame.rotDeg), point));
}
export function ikSpaceToLocal(point, frame) {
  checkVec(point, 'point');
  return matVec(matTranspose(eulerToMat(frame.rotDeg)), sub(point, frame.origin));
}
// 219 — Local Space IK: target cho o local cua root, giai roi tra ve local.
export function solveLocalSpaceIk(points, targetLocal, lengths, frame, settings = createIkSolverSettings()) {
  const targetWorld = ikSpaceToWorld(targetLocal, frame);
  const r = fabrikSolve(points, targetWorld, lengths, settings.maxIterations, settings.tolerance);
  return { ...r, method: 'local-space', targetLocal: [...targetLocal],
    pointsLocal: r.points.map((p) => ikSpaceToLocal(p, frame)) };
}
// 220 — World Space IK: target world truc tiep.
export function solveWorldSpaceIk(points, targetWorld, lengths, settings = createIkSolverSettings()) {
  const r = fabrikSolve(points, targetWorld, lengths, settings.maxIterations, settings.tolerance);
  return { ...r, method: 'world-space' };
}
// 221 — Parent Space IK: target o space cua bone cha.
export function solveParentSpaceIk(points, targetParent, lengths, parentFrame, settings = createIkSolverSettings()) {
  const targetWorld = ikSpaceToWorld(targetParent, parentFrame);
  const r = fabrikSolve(points, targetWorld, lengths, settings.maxIterations, settings.tolerance);
  return { ...r, method: 'parent-space', targetParent: [...targetParent],
    pointsParent: r.points.map((p) => ikSpaceToLocal(p, parentFrame)) };
}
// 242 — Target Space: doi target giua 2 space.
export function convertTargetSpace(target, fromFrame, toFrame) {
  checkVec(target, 'target');
  const world = ikSpaceToWorld(target, fromFrame);
  return ikSpaceToLocal(world, toFrame);
}

// ---- 223: Real-Time IK (step moi frame) -----------------------------------
export function createRealtimeIk(points, lengths, settings = createIkSolverSettings()) {
  checkChain(points, lengths);
  const state = {
    points: points.map((p) => [...p]), lengths: [...lengths],
    settings: { ...settings }, frame: 0, lastError: null, lastConverged: false,
    history: [],
  };
  state.step = (target) => {
    checkVec(target, 'target');
    const r = fabrikSolve(state.points, target, state.lengths, state.settings.maxIterations, state.settings.tolerance);
    state.points = r.points;
    state.frame += 1;
    state.lastError = r.error;
    state.lastConverged = r.converged;
    state.history.push({ frame: state.frame, error: r.error, converged: r.converged });
    if (state.history.length > 600) state.history.shift();
    return { frame: state.frame, points: r.points.map((p) => [...p]), error: r.error, converged: r.converged, reachable: r.reachable };
  };
  state.reset = (pts) => {
    state.points = (pts || points).map((p) => [...p]);
    state.frame = 0; state.lastError = null; state.lastConverged = false; state.history = [];
    return state;
  };
  return state;
}

// ---- 235/236/245/250/350/352: target --------------------------------------
export function createIkTargetState(name, bone, position) {
  if (typeof name !== 'string' || !name) throw new Error('a2-complete: name phai la chuoi');
  checkVec(position, 'position');
  return { name, bone, position: [...position], home: [...position], weight: 1, locked: false, visible: true };
}
// 235 — Snap IK Target: dat target ve dung vi tri khop hien tai.
export function snapIkTargetToJoint(target, jointPos) {
  checkVec(jointPos, 'jointPos');
  if (!target || !Array.isArray(target.position)) throw new Error('a2-complete: target phai co position');
  const before = [...target.position];
  target.position = [...jointPos];
  return { target, before, after: [...target.position], movedM: dist(before, jointPos) };
}
// 236 — Reset IK Target: ve vi tri home luc tao.
export function resetIkTarget(target) {
  if (!target || !Array.isArray(target.home)) throw new Error('a2-complete: target phai co home');
  const before = [...target.position];
  target.position = [...target.home];
  return { target, before, after: [...target.home], movedM: dist(before, target.home), reset: true };
}
// 245 — Target Blending: noi suy 2 target (vi tri + weight).
export function blendIkTargets(a, b, t) {
  if (t < 0 || t > 1) throw new Error('a2-complete: t phai trong [0,1]');
  checkVec(a.position, 'a.position'); checkVec(b.position, 'b.position');
  return { name: `${a.name}->${b.name}`, bone: a.bone,
    position: lerpVec(a.position, b.position, t),
    weight: lerp(a.weight ?? 1, b.weight ?? 1, t), t };
}
// 250 — Target Animation: keyframe target + sample.
export function keyframeIkTarget(keys, time, targetState) {
  if (!Array.isArray(keys)) throw new Error('a2-complete: keys phai la mang');
  if (!Number.isFinite(time) || time < 0) throw new Error('a2-complete: time phai >= 0');
  checkVec(targetState.position, 'targetState.position');
  keys.push({ t: time, position: [...targetState.position], weight: targetState.weight ?? 1 });
  keys.sort((x, y) => x.t - y.t);
  return keys;
}
export function sampleIkTargetKeys(keys, t) {
  if (!Array.isArray(keys) || keys.length === 0) throw new Error('a2-complete: keys rong');
  if (t <= keys[0].t) return { position: [...keys[0].position], weight: keys[0].weight };
  const last = keys[keys.length - 1];
  if (t >= last.t) return { position: [...last.position], weight: last.weight };
  for (let i = 0; i < keys.length - 1; i++) {
    if (t >= keys[i].t && t <= keys[i + 1].t) {
      const f = (t - keys[i].t) / (keys[i + 1].t - keys[i].t || 1);
      return { position: lerpVec(keys[i].position, keys[i + 1].position, f),
        weight: lerp(keys[i].weight, keys[i + 1].weight, f) };
    }
  }
  return { position: [...last.position], weight: last.weight };
}
// 350 — IK Loop Animation: do do khep vong cua target keys (dau vs cuoi).
export function loopIkTargetAnimation(keys) {
  if (!Array.isArray(keys) || keys.length < 2) throw new Error('a2-complete: loop can it nhat 2 keys');
  const first = keys[0], last = keys[keys.length - 1];
  const loopErrorM = dist(first.position, last.position);
  const duration = last.t - first.t;
  return { loopErrorM: Math.round(loopErrorM * 100000) / 100000, loopErrorMm: Math.round(loopErrorM * 1000 * 10) / 10,
    closed: loopErrorM <= 0.005, duration, keyCount: keys.length };
}
// 352 — IK Smoothing: trung binh truot tren keys.
export function smoothIkTargetKeys(keys, window = 3) {
  if (!Array.isArray(keys) || keys.length === 0) throw new Error('a2-complete: keys rong');
  if (!Number.isInteger(window) || window < 1 || window > 11 || window % 2 === 0) {
    throw new Error('a2-complete: window phai la so le 1..11');
  }
  const half = Math.floor(window / 2);
  const out = keys.map((k, i) => {
    let sx = 0, sy = 0, sz = 0, sw = 0, n = 0;
    for (let j = Math.max(0, i - half); j <= Math.min(keys.length - 1, i + half); j++) {
      sx += keys[j].position[0]; sy += keys[j].position[1]; sz += keys[j].position[2]; sw += keys[j].weight ?? 1; n += 1;
    }
    return { t: k.t, position: [sx / n, sy / n, sz / n], weight: sw / n };
  });
  const maxMoveM = Math.max(...keys.map((k, i) => dist(k.position, out[i].position)));
  return { keys: out, maxMoveM: Math.round(maxMoveM * 100000) / 100000, window };
}

// ---- 255/256/259/262–264/268/269: pole ------------------------------------
export function poleDirectionVec(rootPos, targetPos, polePos) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos'); checkVec(polePos, 'polePos');
  const axis = norm(sub(targetPos, rootPos));
  const toPole = sub(polePos, rootPos);
  const perp = sub(toPole, scale(axis, dot(toPole, axis)));
  if (len(perp) < 1e-9) return [0, 0, -1];
  return norm(perp);
}
// 255 — Pole Angle: goc tai khop giua (goc trong, 180 = thang).
export function poleAngleDeg(rootPos, midPos, endPos) {
  checkVec(rootPos, 'rootPos'); checkVec(midPos, 'midPos'); checkVec(endPos, 'endPos');
  return interiorAngleDeg(rootPos, midPos, endPos);
}
// 259 — Pole Alignment: mat phang gap co chua pole khong (do lech).
export function poleAlignment(rootPos, midPos, endPos, polePos) {
  checkVec(polePos, 'polePos');
  const bendDir = poleDirectionVec(rootPos, endPos, polePos);
  const planeNormal = norm(cross(sub(midPos, rootPos), sub(endPos, rootPos)));
  const axis = norm(sub(endPos, rootPos));
  const midOff = sub(midPos, add(rootPos, scale(axis, dot(sub(midPos, rootPos), axis))));
  const actualDir = len(midOff) < 1e-9 ? [0, 0, 0] : norm(midOff);
  const alignmentDeg = len(actualDir) < 1e-9 ? 0 : angleDeg(bendDir, actualDir);
  return { planeNormal: planeNormal.map((v) => Math.round(v * 1000) / 1000),
    alignmentDeg: Math.round(alignmentDeg * 100) / 100, aligned: alignmentDeg <= 5,
    bendDir: bendDir.map((v) => Math.round(v * 1000) / 1000) };
}
// 262 — Auto Pole Placement: pole tinh tu tu the that.
export function autoPolePlacement(rootPos, midPos, endPos) {
  checkVec(rootPos, 'rootPos'); checkVec(midPos, 'midPos'); checkVec(endPos, 'endPos');
  const axis = norm(sub(endPos, rootPos));
  const perp = sub(sub(midPos, rootPos), scale(axis, dot(sub(midPos, rootPos), axis)));
  const dir = len(perp) > 1e-6 ? norm(perp) : [0, 0, -1];
  const chainLen = dist(rootPos, midPos) + dist(midPos, endPos);
  const pos = add(midPos, scale(dir, Math.max(0.15, chainLen * 0.5)));
  return { position: pos.map((v) => Math.round(v * 10000) / 10000),
    offsetFromMidM: Math.round(dist(midPos, pos) * 10000) / 10000,
    direction: dir.map((v) => Math.round(v * 1000) / 1000) };
}
// 263/264 — Elbow/Knee Pole Control: control object rieng cho tay/chan.
export function elbowPoleControl(chain) {
  if (!chain || !chain.root || !chain.mid || !chain.end) throw new Error('a2-complete: chain can root/mid/end');
  return { kind: 'elbow-pole', chain: chain.name || 'arm', root: chain.root, mid: chain.mid, end: chain.end,
    position: chain.pole ? [...chain.pole] : null, home: chain.pole ? [...chain.pole] : null };
}
export function kneePoleControl(chain) {
  if (!chain || !chain.root || !chain.mid || !chain.end) throw new Error('a2-complete: chain can root/mid/end');
  return { kind: 'knee-pole', chain: chain.name || 'leg', root: chain.root, mid: chain.mid, end: chain.end,
    position: chain.pole ? [...chain.pole] : null, home: chain.pole ? [...chain.pole] : null };
}
export function movePoleControl(control, pos) {
  checkVec(pos, 'pos');
  if (!control || !Array.isArray(control.position)) throw new Error('a2-complete: control chua co position (can autoPolePlacement truoc)');
  const before = [...control.position];
  control.position = [...pos];
  return { control, before, after: [...pos], movedM: dist(before, pos) };
}
// 268 — Pole Vector Reset.
export function resetPoleVector(control) {
  if (!control || !Array.isArray(control.home)) throw new Error('a2-complete: control phai co home');
  const before = [...control.position];
  control.position = [...control.home];
  return { control, before, after: [...control.home], movedM: dist(before, control.home), reset: true };
}
// 269 — Pole Vector Mirror: phan xa pole qua mat phang YZ (x -> -x) hoac XZ.
export function mirrorPoleVector(control, plane = 'YZ') {
  if (!control || !Array.isArray(control.position)) throw new Error('a2-complete: control phai co position');
  const p = [...control.position];
  if (plane === 'YZ') p[0] = -p[0];
  else if (plane === 'XZ') p[1] = -p[1];
  else if (plane === 'XY') p[2] = -p[2];
  else throw new Error('a2-complete: plane phai la YZ/XZ/XY');
  return { ...control, position: p, mirroredFrom: [...control.position], plane };
}

// ---- 291–301: limits -------------------------------------------------------
// Gioi han khop (do): interior = goc trong tai khop (180 = thang).
export const JOINT_LIMITS = Object.freeze({
  elbow: { minDeg: 35, maxDeg: 180, note: 'gap toi da 145 do (180-35)' },
  knee: { minDeg: 45, maxDeg: 180, note: 'gap toi da 135 do (180-45)' },
  shoulder: { minDeg: -120, maxDeg: 120, axis: 'euler' },
  hip: { minDeg: -120, maxDeg: 120, axis: 'euler' },
  wrist: { minDeg: -70, maxDeg: 70, axis: 'euler' },
  ankle: { minDeg: -45, maxDeg: 45, axis: 'euler' },
  twist: { maxDeg: 15 },
});
export function jointLimitsFor(joint) {
  const l = JOINT_LIMITS[joint];
  if (!l) throw new Error(`a2-complete: khong co limit cho khop ${joint} (elbow/knee/shoulder/hip/wrist/ankle/twist)`);
  return { ...l };
}
// 291/292/293 — Limit X/Y/Z Rotation: kep 1 truc Euler.
export function clampAxisRotation(eulerDeg, axis, minDeg, maxDeg) {
  if (!Array.isArray(eulerDeg) || eulerDeg.length !== 3) throw new Error('a2-complete: eulerDeg phai la [x,y,z]');
  const idx = { x: 0, y: 1, z: 2 }[axis];
  if (idx === undefined) throw new Error('a2-complete: axis phai la x/y/z');
  if (!Number.isFinite(minDeg) || !Number.isFinite(maxDeg) || minDeg > maxDeg) {
    throw new Error('a2-complete: minDeg/maxDeg khong hop le');
  }
  const out = [...eulerDeg];
  const before = out[idx];
  out[idx] = clamp(out[idx], minDeg, maxDeg);
  return { eulerDeg: out, clamped: out[idx] !== before, axis, before, after: out[idx] };
}
// 294 — Limit Joint Angle (chung): kep goc trong ve [min,max].
export function clampJointAngle(joint, interiorDeg) {
  const l = jointLimitsFor(joint);
  if (l.axis === 'euler') throw new Error(`a2-complete: ${joint} la limit Euler, dung clampAxisRotation`);
  const before = interiorDeg;
  const after = clamp(interiorDeg, l.minDeg, l.maxDeg);
  return { joint, before, after, clamped: after !== before, minDeg: l.minDeg, maxDeg: l.maxDeg };
}
// 295/296/299/300 — wrapper tung khop.
export function clampElbowAngle(interiorDeg) { return clampJointAngle('elbow', interiorDeg); }
export function clampKneeAngle(interiorDeg) { return clampJointAngle('knee', interiorDeg); }
export function clampWristAngle(angleDegValue) {
  const l = JOINT_LIMITS.wrist;
  const after = clamp(angleDegValue, l.minDeg, l.maxDeg);
  return { joint: 'wrist', before: angleDegValue, after, clamped: after !== angleDegValue };
}
export function clampAnkleAngle(angleDegValue) {
  const l = JOINT_LIMITS.ankle;
  const after = clamp(angleDegValue, l.minDeg, l.maxDeg);
  return { joint: 'ankle', before: angleDegValue, after, clamped: after !== angleDegValue };
}
// 297/298 — Shoulder/Hip Rotation limit (Euler).
export function clampShoulderRotation(eulerDeg, axis = 'z') {
  return clampAxisRotation(eulerDeg, axis, JOINT_LIMITS.shoulder.minDeg, JOINT_LIMITS.shoulder.maxDeg);
}
export function clampHipRotation(eulerDeg, axis = 'x') {
  return clampAxisRotation(eulerDeg, axis, JOINT_LIMITS.hip.minDeg, JOINT_LIMITS.hip.maxDeg);
}
// 301 — Limit Twist: kep goc xoan ve ±15 do.
export function limitTwistDeg(twistDeg) {
  const after = clamp(twistDeg, -JOINT_LIMITS.twist.maxDeg, JOINT_LIMITS.twist.maxDeg);
  return { before: twistDeg, after, clamped: after !== twistDeg, maxDeg: JOINT_LIMITS.twist.maxDeg };
}
// Kep goc khop TRONG LUC GIAI: giai xong, xoay doan sau khop ve goc cho
// phep (giu nguyen do dai doan). Tra points da kep + danh sach khop bi kep.
export function applyJointLimitsToChain(points, jointNames, lengths = null) {
  if (!Array.isArray(points) || points.length < 3) throw new Error('a2-complete: can it nhat 3 diem de kep goc khop');
  const pts = points.map((p) => [...p]);
  const clampedJoints = [];
  for (let i = 1; i < pts.length - 1; i++) {
    const name = (jointNames && jointNames[i]) || null;
    const joint = name ? Object.keys(JOINT_LIMITS).find((k) => name.toLowerCase().includes(k)) : null;
    if (!joint || JOINT_LIMITS[joint].axis === 'euler') continue;
    const l = JOINT_LIMITS[joint];
    const ang = interiorAngleDeg(pts[i - 1], pts[i], pts[i + 1]);
    if (ang < l.minDeg || ang > l.maxDeg) {
      const targetAng = clamp(ang, l.minDeg, l.maxDeg);
      // Truc hinge = phap tuyen mat phang (prev, joint, next).
      let axis = norm(cross(sub(pts[i - 1], pts[i]), sub(pts[i + 1], pts[i])));
      if (len(axis) < 1e-9) axis = [0, 0, 1];
      const segLen = dist(pts[i], pts[i + 1]);
      const dir = norm(sub(pts[i + 1], pts[i]));
      const deltaRad = (targetAng - ang) * D2R;
      const newDir = rotateAroundAxis(dir, axis, deltaRad);
      pts[i + 1] = add(pts[i], scale(newDir, segLen));
      // Cac diem sau giu nguyen offset tuong doi voi diem i+1.
      const shift = sub(pts[i + 1], points[i + 1]);
      for (let j = i + 2; j < pts.length; j++) pts[j] = add(pts[j], shift);
      clampedJoints.push({ index: i, joint: name || joint, beforeDeg: Math.round(ang * 100) / 100, afterDeg: targetAng });
    }
  }
  return { points: pts, clampedJoints, clampedCount: clampedJoints.length };
}

// ---- 283/306/304/305/308/310: bao toan + chong sup/do ---------------------
// 283/306 — Bone Length Preservation: kiem do dai doan sau giai.
export function verifyBoneLengthPreservation(points, lengths) {
  checkChain(points, lengths);
  const errs = lengths.map((L, i) => Math.abs(dist(points[i], points[i + 1]) - L));
  const maxErrM = Math.max(...errs);
  return { maxErrM: Math.round(maxErrM * 1000000) / 1000000, maxErrMm: Math.round(maxErrM * 1000 * 100) / 100,
    preserved: maxErrM <= 0.001, perSegmentMm: errs.map((e) => Math.round(e * 1000 * 100) / 100) };
}
// 304 — Prevent Bone Collapse: day 2 diem trung nhau ra toi minLen.
export function preventBoneCollapse(points, minLen = 0.01) {
  if (minLen <= 0) throw new Error('a2-complete: minLen phai > 0');
  const pts = points.map((p) => [...p]);
  let fixed = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const d = dist(pts[i], pts[i + 1]);
    if (d < minLen) {
      const dir = d < 1e-9 ? [1, 0, 0] : norm(sub(pts[i + 1], pts[i]));
      pts[i + 1] = add(pts[i], scale(dir, minLen));
      fixed += 1;
    }
  }
  return { points: pts, fixedSegments: fixed };
}
// 305 — Prevent Overextension: kep target ve maxReach.
export function preventOverextension(rootPos, targetPos, lengths) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos');
  const maxReach = lengths.reduce((a, b) => a + b, 0);
  const d = dist(rootPos, targetPos);
  if (d <= maxReach) return { target: [...targetPos], clamped: false, reachable: true, maxReach, distance: d };
  const dir = norm(sub(targetPos, rootPos));
  const clampedTarget = add(rootPos, scale(dir, maxReach));
  return { target: clampedTarget, clamped: true, reachable: false, maxReach, distance: d,
    clampedByM: Math.round((d - maxReach) * 1000) / 1000 };
}
// 308 — Maintain End Effector: kiem end co dung target khong.
export function maintainEndEffector(solvedPoints, targetPos, tolerance = 0.001) {
  checkVec(targetPos, 'targetPos');
  const end = solvedPoints[solvedPoints.length - 1];
  const error = dist(end, targetPos);
  return { end: [...end], target: [...targetPos], errorM: Math.round(error * 100000) / 100000,
    maintained: error <= tolerance, tolerance };
}
// 310 — Maintain Pole Direction: kiem huong gap co giu theo pole khong.
export function maintainPoleDirection(rootPos, midPos, endPos, polePos, toleranceDeg = 5) {
  const expected = poleDirectionVec(rootPos, endPos, polePos);
  const axis = norm(sub(endPos, rootPos));
  const actual = sub(midPos, add(rootPos, scale(axis, dot(sub(midPos, rootPos), axis))));
  const devDeg = len(actual) < 1e-9 ? 0 : angleDeg(expected, actual);
  return { deviationDeg: Math.round(devDeg * 100) / 100, maintained: devDeg <= toleranceDeg, toleranceDeg };
}

// ---- 284/287/288/290: weight/lock/scale chain IK --------------------------
// 284 — Chain Weight (IK): tron ket qua giai ve pose nghi theo weight.
export function ikChainWeight(solvedPoints, restPoints, weights) {
  if (!Array.isArray(solvedPoints) || !Array.isArray(restPoints) || solvedPoints.length !== restPoints.length) {
    throw new Error('a2-complete: solved/rest phai cung do dai');
  }
  const w = Array.isArray(weights) ? weights : new Array(solvedPoints.length).fill(weights ?? 1);
  if (w.length !== solvedPoints.length) throw new Error('a2-complete: weights phai cung do dai points');
  const points = solvedPoints.map((p, i) => lerpVec(restPoints[i], p, clamp(w[i], 0, 1)));
  return { points, weights: [...w] };
}
// 287 — Chain Lock: khoa toan bo chain (giai tra ve pose nghi).
export function createIkChainLock(chainName, locked = true) {
  return { chain: chainName, locked: !!locked, bones: {} };
}
export function applyIkChainLock(solvedPoints, restPoints, lock) {
  if (!lock || typeof lock !== 'object') throw new Error('a2-complete: lock phai la object');
  if (lock.locked) return { points: restPoints.map((p) => [...p]), locked: true };
  return { points: solvedPoints.map((p) => [...p]), locked: false };
}
// 288 — Chain Rotation Lock: khoa xoay tung khop (giu vi tri khop cu).
export function createIkChainRotationLock(chainName, lockedJoints = []) {
  const bones = {};
  for (const j of lockedJoints) bones[j] = true;
  return { chain: chainName, bones };
}
export function applyIkChainRotationLock(solvedPoints, restPoints, lock) {
  const points = solvedPoints.map((p, i) => {
    const key = lock.bones[i] !== undefined ? i : null;
    if (key !== null && lock.bones[i]) return [...restPoints[i]];
    return [...p];
  });
  const lockedCount = Object.values(lock.bones).filter(Boolean).length;
  return { points, lockedCount };
}
// 290 — Chain Scale Control: scale do dai chain (nhan lengths).
export function scaleIkChain(lengths, factor) {
  if (!Array.isArray(lengths) || lengths.length === 0) throw new Error('a2-complete: lengths phai la mang khong rong');
  if (!Number.isFinite(factor) || factor <= 0 || factor > 3) throw new Error('a2-complete: factor phai trong (0, 3]');
  return { lengths: lengths.map((L) => L * factor), factor, totalBefore: lengths.reduce((a, b) => a + b, 0),
    totalAfter: lengths.reduce((a, b) => a + b, 0) * factor };
}

// ---- 318/320/322/323/332: chain dac biet ---------------------------------
// 318 — Foot IK: chain chan 4 diem (hip/knee/ankle/foot) + goc co chan.
export function solveFootIk(points, target, lengths, settings = createIkSolverSettings()) {
  if (points.length !== 4 || lengths.length !== 3) throw new Error('a2-complete: foot IK can 4 diem / 3 doan (hip,knee,ankle,foot)');
  const r = fabrikSolve(points, target, lengths, settings.maxIterations, settings.tolerance);
  const ankleAngleDeg = interiorAngleDeg(r.points[1], r.points[2], r.points[3]);
  const ankle = clampAnkleAngle(ankleAngleDeg - 90);
  return { ...r, method: 'foot-ik', ankleAngleDeg: Math.round(ankleAngleDeg * 100) / 100,
    ankleClamped: ankle, footPlanted: r.error <= settings.tolerance };
}
// 320 — Shoulder IK: xoay vai de huong canh tay ve target (tra Euler).
export function solveShoulderIk(shoulderPos, targetPos, upperArmLen) {
  checkVec(shoulderPos, 'shoulderPos'); checkVec(targetPos, 'targetPos');
  if (!Number.isFinite(upperArmLen) || upperArmLen <= 0) throw new Error('a2-complete: upperArmLen phai > 0');
  const dir = norm(sub(targetPos, shoulderPos));
  // Huong nghi mac dinh cua canh tay T-pose: -X (trai) hoac +X (phai) tuy
  // dau cua target.x so voi shoulder; dung truc Y lam chuan xoay.
  const restDir = targetPos[0] < shoulderPos[0] ? [-1, 0, 0] : [1, 0, 0];
  const rotAxis = norm(cross(restDir, dir));
  const angDeg = angleDeg(restDir, dir);
  // Euler tuong duong: dung axis-angle -> ma tran -> euler XYZ.
  const rad = angDeg * D2R;
  const k = len(rotAxis) < 1e-9 ? [0, 0, 1] : rotAxis;
  const c = Math.cos(rad), s = Math.sin(rad);
  const m = [[c + k[0] * k[0] * (1 - c), k[0] * k[1] * (1 - c) - k[2] * s, k[0] * k[2] * (1 - c) + k[1] * s],
    [k[1] * k[0] * (1 - c) + k[2] * s, c + k[1] * k[1] * (1 - c), k[1] * k[2] * (1 - c) - k[0] * s],
    [k[2] * k[0] * (1 - c) - k[1] * s, k[2] * k[1] * (1 - c) + k[0] * s, c + k[2] * k[2] * (1 - c)]];
  const eulerOut = matToEulerDegXYZ(m);
  const clamped = clampShoulderRotation(eulerOut, 'z');
  return { shoulderEulerDeg: clamped.eulerDeg.map((v) => Math.round(v * 100) / 100),
    aimAngleDeg: Math.round(angDeg * 100) / 100, clamped: clamped.clamped,
    reachable: dist(shoulderPos, targetPos) <= upperArmLen * 3, upperArmLen };
}
// 322/323 — Multi-Arm / Multi-Leg IK: giai dong thoi tung chain.
export function solveMultiChainIk(chains, settings = createIkSolverSettings()) {
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('a2-complete: chains phai la mang khong rong');
  const results = chains.map((c) => {
    const r = fabrikSolve(c.points, c.target, c.lengths, settings.maxIterations, settings.tolerance);
    return { name: c.name, ...r };
  });
  const maxError = Math.max(...results.map((r) => r.error));
  return { results, maxError: Math.round(maxError * 100000) / 100000,
    allConverged: results.every((r) => r.converged), count: results.length };
}
export function solveMultiArmIk(chains, settings) { const r = solveMultiChainIk(chains, settings); return { ...r, kind: 'multi-arm' }; }
export function solveMultiLegIk(chains, settings) { const r = solveMultiChainIk(chains, settings); return { ...r, kind: 'multi-leg' }; }
// 332 — Reach Target IK: bao cao tam voi truoc khi giai.
export function reachTargetIk(rootPos, lengths, targetPos) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos');
  const maxReach = lengths.reduce((a, b) => a + b, 0);
  const minReach = Math.abs(lengths[0] - lengths.slice(1).reduce((a, b) => a + b, 0));
  const d = dist(rootPos, targetPos);
  const reachable = d <= maxReach && d >= minReach;
  const clampedTarget = reachable ? [...targetPos]
    : add(rootPos, scale(norm(sub(targetPos, rootPos)), clamp(d, minReach, maxReach)));
  return { reachable, distanceM: Math.round(d * 10000) / 10000, maxReachM: Math.round(maxReach * 10000) / 10000,
    minReachM: Math.round(minReach * 10000) / 10000, marginM: Math.round((maxReach - d) * 10000) / 10000,
    clampedTarget: clampedTarget.map((v) => Math.round(v * 10000) / 10000) };
}

// ---- 224/345/346/354: bake / blend / preset -------------------------------
// 224 — Offline IK Baking: bake duong target thanh clip FK (vi tri khop).
export function bakeIkToClipOffline(targetKeys, points, lengths, opts = {}) {
  if (!Array.isArray(targetKeys) || targetKeys.length < 2) throw new Error('a2-complete: targetKeys can it nhat 2 keys');
  const fps = opts.fps || 30;
  const settings = createIkSolverSettings(opts.settings || {});
  const frames = [];
  let pts = points.map((p) => [...p]);
  for (const k of targetKeys) {
    const r = fabrikSolve(pts, k.position, lengths, settings.maxIterations, settings.tolerance);
    pts = r.points;
    frames.push({ t: k.t, points: r.points.map((p) => [...p]), error: r.error, converged: r.converged });
  }
  const maxError = Math.max(...frames.map((f) => f.error));
  return { name: opts.name || 'ik-baked', kind: 'ik-bake-offline', fps,
    duration: targetKeys[targetKeys.length - 1].t - targetKeys[0].t,
    frames, frameCount: frames.length, maxErrorM: Math.round(maxError * 100000) / 100000,
    allConverged: frames.every((f) => f.converged) };
}
// 345 — IK Animation Baking: bake pose IK theo frame thanh clip tracks.
export function bakeIkAnimationToClip(targetKeys, points, lengths, opts = {}) {
  const baked = bakeIkToClipOffline(targetKeys, points, lengths, opts);
  const tracks = {};
  baked.frames.forEach((f, fi) => {
    f.points.forEach((p, pi) => {
      const key = `joint_${pi}`;
      if (!tracks[key]) tracks[key] = { times: [], positions: [] };
      tracks[key].times.push(f.t);
      tracks[key].positions.push([...p]);
    });
  });
  return { name: opts.name || 'ik-anim-baked', kind: 'ik-animation-bake', fps: baked.fps,
    duration: baked.duration, tracks, trackCount: Object.keys(tracks).length,
    frameCount: baked.frameCount, maxErrorM: baked.maxErrorM };
}
// 346 — IK Motion Blending: tron 2 clip IK (tracks positions) theo t.
export function blendIkMotion(clipA, clipB, t) {
  if (t < 0 || t > 1) throw new Error('a2-complete: t phai trong [0,1]');
  if (!clipA || !clipA.tracks || !clipB || !clipB.tracks) throw new Error('a2-complete: clip phai co tracks');
  const tracks = {};
  for (const key of Object.keys(clipA.tracks)) {
    if (!clipB.tracks[key]) continue;
    const a = clipA.tracks[key], b = clipB.tracks[key];
    const n = Math.min(a.positions.length, b.positions.length);
    tracks[key] = { times: a.times.slice(0, n),
      positions: a.positions.slice(0, n).map((p, i) => lerpVec(p, b.positions[i], t)) };
  }
  return { name: `${clipA.name}+${clipB.name}`, kind: 'ik-motion-blend', t, tracks,
    trackCount: Object.keys(tracks).length };
}
// 354 — IK Pose Presets: preset rieng cho IK (target tay/chan).
export function ikPosePresets() {
  return {
    tPose: { arm_L: [-0.85, 1.45, 0], arm_R: [0.85, 1.45, 0], leg_L: [-0.1, 0.05, 0], leg_R: [0.1, 0.05, 0] },
    reachForward: { arm_L: [-0.3, 1.4, 0.6], arm_R: [0.3, 1.4, 0.6], leg_L: [-0.1, 0.05, 0], leg_R: [0.1, 0.05, 0] },
    handsUp: { arm_L: [-0.25, 2.0, 0], arm_R: [0.25, 2.0, 0], leg_L: [-0.1, 0.05, 0], leg_R: [0.1, 0.05, 0] },
    crouch: { arm_L: [-0.35, 1.0, 0.15], arm_R: [0.35, 1.0, 0.15], leg_L: [-0.15, 0.05, 0.1], leg_R: [0.15, 0.05, 0.1] },
    pointLeft: { arm_L: [-0.9, 1.45, 0.1], arm_R: [0.3, 1.2, 0.2], leg_L: [-0.1, 0.05, 0], leg_R: [0.1, 0.05, 0] },
    pointRight: { arm_L: [-0.3, 1.2, 0.2], arm_R: [0.9, 1.45, 0.1], leg_L: [-0.1, 0.05, 0], leg_R: [0.1, 0.05, 0] },
  };
}
export function applyIkPosePreset(presetName) {
  const presets = ikPosePresets();
  const p = presets[presetName];
  if (!p) throw new Error(`a2-complete: khong co preset ${presetName} (${Object.keys(presets).join('/')})`);
  return { name: presetName, targets: JSON.parse(JSON.stringify(p)) };
}

// ---- 356/358–363: FK -------------------------------------------------------
// Bones: [{name, parent, pos:[x,y,z] (tuyet doi o T-pose), lengthM}].
// Pose: {boneName: {rotDeg:[x,y,z], pos?:[x,y,z]}} — rot local, pos offset.
function fkBoneMaps(bones) {
  if (!Array.isArray(bones) || bones.length === 0) throw new Error('a2-complete: bones phai la mang khong rong');
  const map = {};
  for (const b of bones) {
    if (!b.name || !Array.isArray(b.pos)) throw new Error('a2-complete: bone can name + pos');
    map[b.name] = b;
  }
  return map;
}
// 356 — FK Solver: forward kinematics tra world pos + world rot moi xuong.
// Bones theo profile CONTRACT: pos la OFFSET TUONG DOI so voi parent
// (giong 41 buildFkChain); root (parent null) thi pos la tuyet doi.
// Pose: {boneName: {rotDeg:[x,y,z], pos?:[x,y,z]}} — rot local, pos offset.
export function solveFk(bones, pose = {}) {
  const map = fkBoneMaps(bones);
  const positions = {}, rotations = {}, matrices = {};
  const order = [];
  const visited = new Set();
  const visit = (name) => {
    if (visited.has(name)) return;
    const b = map[name];
    if (!b) return;
    if (b.parent && map[b.parent]) visit(b.parent);
    visited.add(name);
    order.push(name);
  };
  for (const b of bones) visit(b.name);
  for (const name of order) {
    const b = map[name];
    const entry = pose[name] || {};
    const localRot = entry.rotDeg || [0, 0, 0];
    const localMat = eulerToMat(localRot);
    if (!b.parent || !map[b.parent]) {
      const base = add(b.pos, entry.pos || [0, 0, 0]);
      positions[name] = [...base];
      matrices[name] = localMat;
    } else {
      const p = map[b.parent];
      // pos profile = offset tuong doi cha -> xoay offset bang world rot cua cha.
      const restOffset = [...b.pos];
      const parentMat = matrices[b.parent];
      const parentPos = positions[b.parent];
      positions[name] = add(parentPos, add(matVec(parentMat, restOffset), entry.pos || [0, 0, 0]));
      matrices[name] = matMul(parentMat, localMat);
    }
    rotations[name] = matToEulerDegXYZ(matrices[name]).map((v) => Math.round(v * 100) / 100);
    positions[name] = positions[name].map((v) => Math.round(v * 100000) / 100000);
  }
  return { positions, rotations, order };
}
// 358 — FK Bone Translation: doi pos local cua 1 xuong trong pose.
export function fkTranslateBone(pose, bone, delta) {
  checkVec(delta, 'delta');
  if (!pose || typeof pose !== 'object') throw new Error('a2-complete: pose phai la object');
  const entry = pose[bone] || { rotDeg: [0, 0, 0] };
  const pos = entry.pos || [0, 0, 0];
  pose[bone] = { ...entry, pos: add(pos, delta) };
  return pose[bone];
}
// 359 — FK Bone Scaling: scale local cua 1 xuong trong pose.
export function fkScaleBone(pose, bone, factor) {
  if (!Number.isFinite(factor) || factor <= 0 || factor > 3) throw new Error('a2-complete: factor phai trong (0, 3]');
  if (!pose || typeof pose !== 'object') throw new Error('a2-complete: pose phai la object');
  const entry = pose[bone] || { rotDeg: [0, 0, 0] };
  pose[bone] = { ...entry, scale: factor };
  return pose[bone];
}
// 360 — FK Parent Transform: world rot cua con = parentWorld * local.
export function fkParentTransform(parentWorldRotDeg, childLocalRotDeg) {
  const world = matMul(eulerToMat(parentWorldRotDeg), eulerToMat(childLocalRotDeg));
  return matToEulerDegXYZ(world).map((v) => Math.round(v * 100) / 100);
}
// 361 — FK Child Transform: dich xuong + toan bo cay con theo delta.
export function fkChildTransform(bones, pose, bone, delta) {
  checkVec(delta, 'delta');
  const map = fkBoneMaps(bones);
  if (!map[bone]) throw new Error(`a2-complete: khong co bone ${bone}`);
  const descendants = [bone];
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of bones) {
      if (descendants.includes(b.parent) && !descendants.includes(b.name)) { descendants.push(b.name); grew = true; }
    }
  }
  for (const name of descendants) fkTranslateBone(pose, name, delta);
  return { moved: descendants, count: descendants.length };
}
// 362 — FK Hierarchy: cay parent/children.
export function fkHierarchy(bones) {
  const map = fkBoneMaps(bones);
  const build = (name) => {
    const children = bones.filter((b) => b.parent === name).map((b) => build(b.name));
    return { name, children };
  };
  const roots = bones.filter((b) => !b.parent || !map[b.parent]).map((b) => build(b.name));
  const depthOf = (node, d = 0) => Math.max(d, ...node.children.map((c) => depthOf(c, d + 1)));
  return { roots, rootCount: roots.length, boneCount: bones.length,
    maxDepth: roots.length ? Math.max(...roots.map((r) => depthOf(r))) : 0 };
}
// 363 — FK Rotation Propagation: world rot moi xuong (cha -> con).
export function fkRotationPropagation(bones, pose = {}) {
  const { rotations, order } = solveFk(bones, pose);
  return { rotations, order, propagated: order.length };
}

// ---- 376–393: FK Controls --------------------------------------------------
const FK_CONTROL_SHAPES = Object.freeze({
  shoulder: 'sphere', upperArm: 'circle', forearm: 'square', wrist: 'arrow', hand: 'arrow',
  chest: 'square', spine: 'square', neck: 'sphere', head: 'sphere', hip: 'sphere',
  thigh: 'circle', knee: 'square', shin: 'square', ankle: 'arrow', foot: 'arrow',
  toe: 'circle', root: 'sphere',
});
export function fkControlShapeFor(boneName) {
  if (typeof boneName !== 'string' || !boneName) throw new Error('a2-complete: boneName phai la chuoi');
  if (boneName === 'hips' || boneName === 'CTRL_root') return { bone: boneName, shape: 'sphere', kind: 'root' };
  for (const [key, shape] of Object.entries(FK_CONTROL_SHAPES)) {
    if (key === 'upperArm' && /^upperArm_/.test(boneName)) return { bone: boneName, shape, kind: 'upperArm' };
    if (key === 'forearm' && /^lowerArm_/.test(boneName)) return { bone: boneName, shape, kind: 'forearm' };
    if (key === 'thigh' && /^upperLeg_/.test(boneName)) return { bone: boneName, shape, kind: 'thigh' };
    if (key === 'knee' && /^lowerLeg_/.test(boneName)) return { bone: boneName, shape, kind: 'knee' };
    if (key === 'shin' && /^lowerLeg_/.test(boneName)) return { bone: boneName, shape, kind: 'shin' };
    if (boneName === key || boneName.startsWith(`${key}_`)) return { bone: boneName, shape, kind: key };
  }
  return { bone: boneName, shape: 'circle', kind: 'default' };
}
// Control set day du: moi xuong co shape + mau + size; root control rieng.
export function buildFkControlSet(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('a2-complete: profile phai co bones[]');
  const controls = profile.bones.map((b) => {
    const s = fkControlShapeFor(b.name);
    return { bone: b.name, shape: s.shape, kind: s.kind,
      color: /_L$/.test(b.name) ? '#4da3ff' : /_R$/.test(b.name) ? '#ff7a59' : '#9aa5b1',
      scale: 1.0, visible: true };
  });
  controls.unshift({ bone: 'CTRL_root', shape: 'sphere', kind: 'root', color: '#ffd23f', scale: 1.2, visible: true, target: 'hips' });
  return { controls, count: controls.length, rootControl: controls[0] };
}

// ---- 405: Rotation Pivot (ap that) ----------------------------------------
// Xoay diem quanh pivot bang Euler XYZ.
export function applyRotationPivot(point, pivot, eulerDeg) {
  checkVec(point, 'point'); checkVec(pivot, 'pivot');
  if (!Array.isArray(eulerDeg) || eulerDeg.length !== 3) throw new Error('a2-complete: eulerDeg phai la [x,y,z]');
  const rotated = matVec(eulerToMat(eulerDeg), sub(point, pivot));
  return add(pivot, rotated);
}
export function fkRotationPivotApply(pose, bone, pivot, rotDeg) {
  if (!pose || !pose[bone]) throw new Error(`a2-complete: pose thieu bone ${bone}`);
  const entry = pose[bone];
  const pos = entry.pos || [0, 0, 0];
  const rotatedPos = applyRotationPivot(pos, pivot, rotDeg);
  pose[bone] = { ...entry, pos: rotatedPos, pivot: [...pivot] };
  return pose[bone];
}

// ---- 453: IK/FK Matrix Matching -------------------------------------------
export function matchIkFkMatrices(fkPositions, ikPositions, boneNames = null, toleranceM = 0.001) {
  if (!fkPositions || !ikPositions) throw new Error('a2-complete: can fkPositions + ikPositions');
  const names = boneNames || Object.keys(fkPositions).filter((k) => ikPositions[k]);
  if (names.length === 0) throw new Error('a2-complete: khong co bone chung de so');
  const errs = names.map((n) => ({ bone: n, errM: dist(fkPositions[n], ikPositions[n]) }));
  const maxErr = Math.max(...errs.map((e) => e.errM));
  const meanErr = errs.reduce((a, e) => a + e.errM, 0) / errs.length;
  const worst = errs.reduce((a, e) => (e.errM > a.errM ? e : a), errs[0]);
  return { maxErrM: Math.round(maxErr * 100000) / 100000, maxErrMm: Math.round(maxErr * 1000 * 10) / 10,
    meanErrM: Math.round(meanErr * 100000) / 100000, worstBone: worst.bone,
    matched: maxErr <= toleranceM, toleranceM, compared: names.length };
}

// ---- 497: Match Current Pose ----------------------------------------------
export function matchCurrentPose(pose, frame = 0) {
  if (!pose || typeof pose !== 'object') throw new Error('a2-complete: pose phai la object');
  if (!Number.isInteger(frame) || frame < 0) throw new Error('a2-complete: frame phai la so nguyen >= 0');
  return { frame, pose: JSON.parse(JSON.stringify(pose)), boneCount: Object.keys(pose).length, matched: true };
}

// ---- 1161/1166/1168–1170/1179/1198/1199: pose mode + select + pose -------
// 1161 — Pose Mode: mode 'pose' rieng (ben canh 'fk'/'ik').
export function createPoseModeState() { return { mode: 'fk', previous: null }; }
export function setPoseMode(state, mode) {
  if (!state || typeof state !== 'object') throw new Error('a2-complete: state phai la object');
  if (mode !== 'fk' && mode !== 'ik' && mode !== 'pose') {
    throw new Error("a2-complete: mode phai la fk/ik/pose");
  }
  state.previous = state.mode;
  state.mode = mode;
  return { mode: state.mode, previous: state.previous };
}
// 1166 — Select All Bones.
export function selectAllBonesSel(state, bones) {
  if (!state || !Array.isArray(state.selected)) throw new Error('a2-complete: state phai la selection state');
  state.selected = bones.map((b) => b.name);
  state.lastSelected = state.selected[state.selected.length - 1] || null;
  return [...state.selected];
}
// 1168 — Select Parent.
export function selectParentBone(state, bones, boneName) {
  const b = bones.find((x) => x.name === boneName);
  if (!b) throw new Error(`a2-complete: khong co bone ${boneName}`);
  if (!b.parent) return { selected: [...state.selected], parent: null, hasParent: false };
  state.selected = [b.parent];
  state.lastSelected = b.parent;
  return { selected: [...state.selected], parent: b.parent, hasParent: true };
}
// 1169 — Select Children.
export function selectChildrenBones(state, bones, boneName) {
  const children = bones.filter((b) => b.parent === boneName).map((b) => b.name);
  state.selected = children;
  state.lastSelected = children[children.length - 1] || null;
  return { selected: [...children], count: children.length };
}
// 1170 — Select Similar Bones: cung side / cung loai / regex.
export function selectSimilarBones(state, bones, boneName, criteria = 'side') {
  const ref = bones.find((b) => b.name === boneName);
  if (!ref) throw new Error(`a2-complete: khong co bone ${boneName}`);
  let matched;
  if (criteria === 'side') {
    const side = /_L$/.test(boneName) ? 'L' : /_R$/.test(boneName) ? 'R' : null;
    matched = side ? bones.filter((b) => (side === 'L' ? /_L$/.test(b.name) : /_R$/.test(b.name))) : [ref];
  } else if (criteria === 'type') {
    const base = boneName.replace(/_[LR]$/, '');
    matched = bones.filter((b) => b.name.replace(/_[LR]$/, '') === base);
  } else if (criteria === 'regex') {
    const base = boneName.replace(/_[LR]$/, '');
    const re = new RegExp(`^${base}(_[LR])?$`);
    matched = bones.filter((b) => re.test(b.name));
  } else throw new Error('a2-complete: criteria phai la side/type/regex');
  state.selected = matched.map((b) => b.name);
  state.lastSelected = state.selected[state.selected.length - 1] || null;
  return { selected: [...state.selected], count: matched.length, criteria };
}
// 1179 — Pose Duplicate: nhan ban pose voi ten moi.
export function duplicatePose(poses, name, newName) {
  if (!poses || typeof poses !== 'object') throw new Error('a2-complete: poses phai la object');
  if (!poses[name]) throw new Error(`a2-complete: khong co pose ${name}`);
  if (typeof newName !== 'string' || !newName) throw new Error('a2-complete: newName phai la chuoi khong rong');
  if (poses[newName]) throw new Error(`a2-complete: da co pose ${newName}`);
  poses[newName] = JSON.parse(JSON.stringify(poses[name]));
  return { name: newName, from: name, boneCount: Object.keys(poses[newName]).length };
}
// 1198 — Pose Local Adjustment: offset xoay local cua 1 xuong.
export function poseLocalAdjustment(pose, bone, offsetDeg) {
  if (!Array.isArray(offsetDeg) || offsetDeg.length !== 3) throw new Error('a2-complete: offsetDeg phai la [x,y,z]');
  if (!pose || !pose[bone]) throw new Error(`a2-complete: pose thieu bone ${bone}`);
  const entry = pose[bone];
  const rot = entry.rotDeg || [0, 0, 0];
  pose[bone] = { ...entry, rotDeg: [rot[0] + offsetDeg[0], rot[1] + offsetDeg[1], rot[2] + offsetDeg[2]] };
  return { bone, space: 'local', rotDeg: [...pose[bone].rotDeg] };
}
// 1199 — Pose Global Adjustment: offset o world roi doi ve local.
export function poseGlobalAdjustment(bones, pose, bone, offsetDeg) {
  if (!Array.isArray(offsetDeg) || offsetDeg.length !== 3) throw new Error('a2-complete: offsetDeg phai la [x,y,z]');
  const map = fkBoneMaps(bones);
  if (!map[bone]) throw new Error(`a2-complete: khong co bone ${bone}`);
  if (!pose[bone]) throw new Error(`a2-complete: pose thieu bone ${bone}`);
  const { rotations } = solveFk(bones, pose);
  const worldBefore = rotations[bone];
  // World moi = world cu + offset; local moi = parentWorld^-1 * world moi.
  const worldAfter = [worldBefore[0] + offsetDeg[0], worldBefore[1] + offsetDeg[1], worldBefore[2] + offsetDeg[2]];
  const parent = map[bone].parent;
  let localAfter;
  if (!parent || !map[parent]) localAfter = worldAfter;
  else {
    const parentWorld = rotations[parent];
    const m = matMul(matTranspose(eulerToMat(parentWorld)), eulerToMat(worldAfter));
    localAfter = matToEulerDegXYZ(m);
  }
  pose[bone] = { ...pose[bone], rotDeg: localAfter.map((v) => Math.round(v * 100) / 100) };
  return { bone, space: 'global', worldBefore, worldAfter: worldAfter.map((v) => Math.round(v * 100) / 100),
    localAfter: [...pose[bone].rotDeg] };
}

// ---- Panel UI --------------------------------------------------------------
export function registerA23Panel(root, ctx = {}) {
  const doc = (root && root.ownerDocument) || (typeof document !== 'undefined' ? document : null);
  if (!doc || !root || typeof root.appendChild !== 'function') return null;
  const profile = ctx.profile || null;
  const section = doc.createElement('section');
  section.setAttribute('data-a23', 'a2');
  section.style.cssText = 'border:1px solid #888;padding:10px;margin:8px 0;font-size:14px';
  const h = doc.createElement('h3');
  h.textContent = 'RIGA 2.3 — A2: FK/Pose + IK/FK (hoan thien 🟡→✅)';
  section.appendChild(h);
  const out = doc.createElement('pre');
  out.style.cssText = 'white-space:pre-wrap;background:#111;color:#eee;padding:8px;min-height:60px';
  out.textContent = 'Chua chay. Bam nut de do that tren profile hien tai.';
  const show = (label, value) => { out.textContent = `${label}\n${JSON.stringify(value, null, 2)}`; };
  const btn = (label, fn) => {
    const b = doc.createElement('button');
    b.textContent = label;
    b.style.cssText = 'margin:2px;padding:6px 10px';
    b.addEventListener('click', () => {
      try { const v = fn(); show(label, v); } catch (e) { show(`${label} — LOI`, { error: e.message }); }
    });
    section.appendChild(b);
  };
  btn('Solver: 3-bone + full/partial (203–206)', () => {
    const pts = [[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0], [-0.85, 1.45, 0]];
    const r3 = solveThreeBoneIk(pts, [-0.7, 1.3, 0.2], [0.3, 0.3, 0.25]);
    const rf = solveFullChainIk(pts, [-0.7, 1.3, 0.2], [0.3, 0.3, 0.25]);
    const rp = solvePartialChainIk(pts, [-0.7, 1.3, 0.2], [0.3, 0.3, 0.25], 1, 3);
    return { threeBone: { errorMm: +(r3.error * 1000).toFixed(1), joints: r3.jointAnglesDeg.map((v) => +v.toFixed(1)) },
      full: { errorMm: +(rf.error * 1000).toFixed(1) }, partial: { errorMm: +(rp.error * 1000).toFixed(1) } };
  });
  btn('FK solver + controls (356/376–393)', () => {
    if (!profile) throw new Error('can ctx.profile');
    const pose = { upperArm_L: { rotDeg: [0, 0, -45] }, lowerArm_L: { rotDeg: [0, 0, -30] } };
    const fk = solveFk(profile.bones, pose);
    const cs = buildFkControlSet(profile);
    return { wristWorld: fk.positions.hand_L || fk.positions.wrist_L || null,
      controlCount: cs.count, shapes: cs.controls.slice(0, 6).map((c) => `${c.bone}:${c.shape}`) };
  });
  btn('Limits (291–301) + pole (255/262)', () => {
    const elbow = clampElbowAngle(20);
    const knee = clampKneeAngle(30);
    const pole = autoPolePlacement([0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]);
    return { elbow, knee, poleAngle: +poleAngleDeg([0, 1.5, 0], [-0.3, 1.35, 0.1], [-0.6, 1.2, 0]).toFixed(1),
      poleOffsetM: pole.offsetFromMidM };
  });
  btn('Realtime IK step (223)', () => {
    const rt = createRealtimeIk([[0, 1.5, 0], [-0.3, 1.5, 0], [-0.6, 1.5, 0]], [0.3, 0.3]);
    const steps = [[-0.4, 1.3, 0.1], [-0.5, 1.25, 0.15], [-0.6, 1.2, 0.2]].map((t) => rt.step(t));
    return { frames: rt.frame, lastErrorMm: +(rt.lastError * 1000).toFixed(1),
      errorsMm: steps.map((s) => +(s.error * 1000).toFixed(1)) };
  });
  btn('Pose mode + select (1161/1166–1170)', () => {
    if (!profile) throw new Error('can ctx.profile');
    const mode = createPoseModeState();
    setPoseMode(mode, 'pose');
    const sel = { selected: [], lastSelected: null, mode: 'multi' };
    selectAllBonesSel(sel, profile.bones);
    const total = sel.selected.length;
    selectSimilarBones(sel, profile.bones, 'upperArm_L', 'side');
    return { mode: mode.mode, totalBones: total, similarL: sel.selected };
  });
  section.appendChild(out);
  root.appendChild(section);
  return section;
}
