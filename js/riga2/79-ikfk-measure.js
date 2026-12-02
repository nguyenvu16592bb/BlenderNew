// 79-ikfk-measure.js — RIGA 2.4 IK/FK MO RONG (nhom IK/FK, ngoai 2.060 muc)
// Lam gi: bang do reachability theo tung chuoi (tam voi toi da/toi thieu,
//   vung chet), goc khuyu/goi/co tay/co chan theo thoi gian thuc khi keo
//   target (ham do thuan — integrator noi UI sau), canh bao overextension /
//   flip (tra co + muc do), luu preset IK (target/pole/weight/solver) thanh
//   object thuan + load lai duoc (KHONG localStorage theo CONTRACT).
// Khac gi voi cai da co:
//   - 20-validate-deform: kiem bien dang mesh, khong do reachability.
//   - 59-retarget-measure: do chat luong retarget, khong do tam voi chuoi.
//   - 68: snap tra reachable/clamped cho 1 target duy nhat, khong quet
//     toan bo khong gian tam voi, khong co preset IK.
//   - Module nay: quet hinh cau Fibonacci; goc khop do truc tiep tu FK;
//     flip phat hien qua doi dau huong gap; preset la object thuan co
//     serialize/parse/round-trip kiem chung.
// Import tu 68 (computeFkWorld, normalizeChainSpec) va 09 (solveTwoBone).
// Don vi met, do, mm khi ghi ro. ES module, khong DOM, khong three,
// khong localStorage.

import { computeFkWorld, normalizeChainSpec } from './68-ikfk-global.js';
import { solveTwoBone } from './09-ik-solver.js';

function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function checkProfile(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('ikfk-measure-79: can profile co bones[] khac rong');
  }
  return profile;
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); }
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * 180 / Math.PI;
}
/** Huong gap (bend dir) tai khop giua: thanh phan cua (mid-root) vuong goc voi truc root->end. */
function bendDirection(rootPos, midPos, endPos) {
  const axis = norm(sub(endPos, rootPos));
  const w = sub(sub(midPos, rootPos), scale(axis, dot(sub(midPos, rootPos), axis)));
  return len(w) < 1e-9 ? null : norm(w);
}
/** Diem tren mat cau don vi theo Fibonacci (phan bo deu). */
function fibonacciSphere(n) {
  const pts = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    pts.push([Math.cos(th) * r, y, Math.sin(th) * r]);
  }
  return pts;
}

// ===========================================================================
// 1. REACHABILITY THEO CHUOI
// ===========================================================================
/**
 * measureChainReachability(profile, chain, opts={})
 * Quet khong gian tam voi cua chuoi 2-bone: cac huong tren mat cau
 * Fibonacci (directions, mac dinh 64) x cac ban kinh (radiiFrac, mac dinh
 * [0.05..1.25] cua maxReach). Moi mau giai bang 09.solveTwoBone (analytic,
 * chinh xac) — reachable khi khong clamp.
 * Tra {chain, maxReachM, minReachM, samples, reachableCount,
 *   unreachableCount, reachabilityRatio, deadZones:[{kind:'inner'|'outer',
 *   radiusRangeM:[lo,hi], count, directions}], worstDirection}.
 * Vung chet trong (inner): ban kinh < minReach (|L1-L2|); vung chet ngoai
 * (outer): ban kinh > maxReach (L1+L2).
 */
export function measureChainReachability(profile, chain, opts = {}) {
  checkProfile(profile);
  if (!chain || !chain.rootBone || !chain.midBone || !chain.endBone) {
    throw new Error('measureChainReachability: chain can {rootBone, midBone, endBone} (da normalize tu 68)');
  }
  const directions = opts.directions ?? 64;
  const radiiFrac = opts.radiiFrac || [0.05, 0.15, 0.25, 0.5, 0.75, 0.9, 1.0, 1.05, 1.25];
  if (!Number.isInteger(directions) || directions < 4) throw new Error('measureChainReachability: directions phai la so nguyen >= 4');
  const [L1, L2] = chain.lengths;
  const maxReachM = L1 + L2;
  const minReachM = Math.abs(L1 - L2);
  const rootPos = chain.rootPos;
  const dirs = fibonacciSphere(directions);
  let samples = 0, reachableCount = 0;
  const inner = { count: 0, radii: [] };
  const outer = { count: 0, radii: [] };
  let worstDirection = null, worstExcessMm = -1;
  for (const frac of radiiFrac) {
    const r = frac * maxReachM;
    for (const d of dirs) {
      const target = add(rootPos, scale(d, r));
      const solved = solveTwoBone(rootPos, null, null, target, null, L1, L2);
      samples++;
      if (solved.reachable) { reachableCount++; continue; }
      const excessMm = Math.abs(r - clamp(r, minReachM, maxReachM)) * 1000;
      if (excessMm > worstExcessMm) {
        worstExcessMm = excessMm;
        worstDirection = { direction: d.map((v) => +v.toFixed(3)), radiusM: +r.toFixed(4), excessMm: +excessMm.toFixed(1) };
      }
      if (r < minReachM) { inner.count++; inner.radii.push(+r.toFixed(4)); }
      else { outer.count++; outer.radii.push(+r.toFixed(4)); }
    }
  }
  const deadZones = [];
  if (inner.count > 0) {
    deadZones.push({ kind: 'inner', radiusRangeM: [0, +minReachM.toFixed(4)], count: inner.count, directions: directions });
  }
  if (outer.count > 0) {
    deadZones.push({ kind: 'outer', radiusRangeM: [+maxReachM.toFixed(4), +(radiiFrac[radiiFrac.length - 1] * maxReachM).toFixed(4)], count: outer.count, directions: directions });
  }
  return {
    chain: chain.name,
    maxReachM: +maxReachM.toFixed(4), minReachM: +minReachM.toFixed(4),
    samples, reachableCount, unreachableCount: samples - reachableCount,
    reachabilityRatio: +(reachableCount / samples).toFixed(4),
    deadZones, worstDirection,
  };
}
/**
 * measureAllChainsReachability(profile, chains, opts={}) — quet nhieu chuoi.
 * Tra {perChain, totalSamples, totalReachable, overallRatio}.
 */
export function measureAllChainsReachability(profile, chains, opts = {}) {
  checkProfile(profile);
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('measureAllChainsReachability: chains phai la array khong rong');
  const perChain = chains.map((c) => measureChainReachability(profile, c, opts));
  const totalSamples = perChain.reduce((a, c) => a + c.samples, 0);
  const totalReachable = perChain.reduce((a, c) => a + c.reachableCount, 0);
  return {
    perChain, totalSamples, totalReachable,
    overallRatio: +(totalReachable / totalSamples).toFixed(4),
  };
}

// ===========================================================================
// 2. GOC KHOP THEO THOI GIAN THUC (ham do thuan — UI noi sau)
// ===========================================================================
/**
 * measureJointAngles(profile, pose, chain)
 * Do goc khop cua chuoi 2-bone o 1 pose: goc trong tai khop giua
 * (elbow/knee: 180 = duoi thang) + goc lech cua xuong cuoi so voi doan
 * truoc (wrist/ankle: 0 = thang hang voi doan truoc).
 * Tra {chain, elbowAngleDeg (goc trong tai mid), bendDeg (180 - elbow),
 *   wristAngleDeg, midPos, endPos}.
 */
export function measureJointAngles(profile, pose, chain) {
  checkProfile(profile);
  const fk = computeFkWorld(profile, pose || {});
  const rootPos = fk.pos[chain.rootBone];
  const midPos = fk.pos[chain.midBone];
  const endPos = fk.pos[chain.endBone];
  if (!rootPos || !midPos || !endPos) throw new Error('measureJointAngles: thieu xuong chain trong FK');
  const elbowAngleDeg = angleDeg(sub(rootPos, midPos), sub(endPos, midPos));
  // Huong xuong cuoi (world): rot[endBone] ap len restDirB (huong mid->end o rest).
  const rotEnd = fk.rot[chain.endBone];
  const endDir = norm([
    rotEnd[0][0] * chain.restDirB[0] + rotEnd[0][1] * chain.restDirB[1] + rotEnd[0][2] * chain.restDirB[2],
    rotEnd[1][0] * chain.restDirB[0] + rotEnd[1][1] * chain.restDirB[1] + rotEnd[1][2] * chain.restDirB[2],
    rotEnd[2][0] * chain.restDirB[0] + rotEnd[2][1] * chain.restDirB[1] + rotEnd[2][2] * chain.restDirB[2],
  ]);
  const segDir = norm(sub(endPos, midPos));
  const wristAngleDeg = angleDeg(segDir, endDir);
  return {
    chain: chain.name,
    elbowAngleDeg: +elbowAngleDeg.toFixed(3),
    bendDeg: +(180 - elbowAngleDeg).toFixed(3),
    wristAngleDeg: +wristAngleDeg.toFixed(3),
    midPos: midPos.map((v) => +v.toFixed(5)),
    endPos: endPos.map((v) => +v.toFixed(5)),
  };
}
/**
 * measureJointAnglesAlongPath(profile, poses, chain)
 * poses: [{time?, pose}] — chuoi pose (vd khi keo target qua nhieu frame).
 * Tra {chain, frames, series:[{time, elbowAngleDeg, bendDeg, wristAngleDeg}],
 *   minElbowDeg, maxElbowDeg, minWristDeg, maxWristDeg, maxBendDeg}.
 */
export function measureJointAnglesAlongPath(profile, poses, chain) {
  checkProfile(profile);
  if (!Array.isArray(poses) || poses.length === 0) throw new Error('measureJointAnglesAlongPath: poses phai la array khong rong');
  const series = poses.map((p, i) => {
    const m = measureJointAngles(profile, p.pose || p, chain);
    return { time: Number.isFinite(p.time) ? p.time : i, elbowAngleDeg: m.elbowAngleDeg, bendDeg: m.bendDeg, wristAngleDeg: m.wristAngleDeg };
  });
  const elbows = series.map((s) => s.elbowAngleDeg);
  const wrists = series.map((s) => s.wristAngleDeg);
  return {
    chain: chain.name, frames: series.length, series,
    minElbowDeg: +Math.min(...elbows).toFixed(3), maxElbowDeg: +Math.max(...elbows).toFixed(3),
    minWristDeg: +Math.min(...wrists).toFixed(3), maxWristDeg: +Math.max(...wrists).toFixed(3),
    maxBendDeg: +Math.max(...series.map((s) => s.bendDeg)).toFixed(3),
  };
}

// ===========================================================================
// 3. CANH BAO OVEREXTENSION / FLIP
// ===========================================================================
/**
 * checkOverextension(profile, pose, chain, targetPos?)
 * Canh bao keo qua tam voi: target xa hon maxReach, hoac goc gap tai mid
 * vuot hinge limit cua profile (vd khuyu > 145 do), hoac chuoi gan nhu
 * duoi thang hoan toan (elbow > 175 do — sap flip).
 * Tra {chain, overextended, overextensionMm, limitViolated, nearStraight,
 *   severity (0..1), warnings:[{type, severity, message, value}]}.
 */
export function checkOverextension(profile, pose, chain, targetPos) {
  checkProfile(profile);
  const fk = computeFkWorld(profile, pose || {});
  const rootPos = fk.pos[chain.rootBone];
  const midPos = fk.pos[chain.midBone];
  const endPos = fk.pos[chain.endBone];
  if (!rootPos || !midPos || !endPos) throw new Error('checkOverextension: thieu xuong chain trong FK');
  const [L1, L2] = chain.lengths;
  const maxReachM = L1 + L2;
  const warnings = [];
  let overextended = false, overextensionMm = 0;
  if (targetPos) {
    if (!isVec3(targetPos)) throw new Error('checkOverextension: targetPos phai la [x,y,z]');
    const d = dist(rootPos, targetPos);
    if (d > maxReachM) {
      overextended = true;
      overextensionMm = +((d - maxReachM) * 1000).toFixed(2);
      warnings.push({ type: 'overextension', severity: Math.min(1, overextensionMm / 500), message: `target vuot tam voi ${overextensionMm} mm`, value: overextensionMm });
    }
  }
  const m = measureJointAngles(profile, pose, chain);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const midBone = byName.get(chain.midBone);
  let limitViolated = false;
  if (midBone && Number.isFinite(midBone.maxDeg) && m.bendDeg > midBone.maxDeg) {
    limitViolated = true;
    const excess = +(m.bendDeg - midBone.maxDeg).toFixed(2);
    warnings.push({ type: 'limit', severity: Math.min(1, excess / 45), message: `goc gap ${chain.midBone} ${m.bendDeg} do vuot max ${midBone.maxDeg} do`, value: excess });
  }
  let nearStraight = false;
  if (m.elbowAngleDeg > 175) {
    nearStraight = true;
    warnings.push({ type: 'near-straight', severity: +((m.elbowAngleDeg - 175) / 5).toFixed(2), message: `chuoi gan duoi thang (${m.elbowAngleDeg} do) — de flip huong gap`, value: +m.elbowAngleDeg.toFixed(2) });
  }
  const severity = warnings.length === 0 ? 0 : +Math.max(...warnings.map((w) => w.severity)).toFixed(3);
  return {
    chain: chain.name, overextended, overextensionMm, limitViolated, nearStraight,
    severity, elbowAngleDeg: m.elbowAngleDeg, bendDeg: m.bendDeg, warnings,
  };
}
/**
 * checkFlip(profile, poseA, poseB, chain)
 * Phat hien flip huong gap giua 2 pose: goc giua 2 huong gap (bend dir)
 * tai khop giua. Flip khi goc > 90 do (dot < 0) — khuyu/gap doi huong
 * dot ngot. Tra {chain, flipped, poleAngleDeg, severity (0..1), dot}.
 */
export function checkFlip(profile, poseA, poseB, chain) {
  checkProfile(profile);
  const fa = computeFkWorld(profile, poseA || {});
  const fb = computeFkWorld(profile, poseB || {});
  const bendA = bendDirection(fa.pos[chain.rootBone], fa.pos[chain.midBone], fa.pos[chain.endBone]);
  const bendB = bendDirection(fb.pos[chain.rootBone], fb.pos[chain.midBone], fb.pos[chain.endBone]);
  if (!bendA || !bendB) {
    return { chain: chain.name, flipped: false, poleAngleDeg: null, severity: 0, dot: null, reason: 'huong gap suy bien (khop thang hang) o 1 trong 2 pose' };
  }
  const d = dot(bendA, bendB);
  const poleAngleDeg = angleDeg(bendA, bendB);
  const flipped = poleAngleDeg > 90;
  const severity = flipped ? +((poleAngleDeg - 90) / 90).toFixed(3) : 0;
  return {
    chain: chain.name, flipped, poleAngleDeg: +poleAngleDeg.toFixed(3),
    severity, dot: +d.toFixed(4),
  };
}
/**
 * checkChainWarnings(profile, pose, chain, opts={})
 * Gom canh bao: overextension (+ target neu co), flip so voi pose truoc
 * (opts.prevPose). Tra {chain, warnings, severity, overextension, flip}.
 */
export function checkChainWarnings(profile, pose, chain, opts = {}) {
  const over = checkOverextension(profile, pose, chain, opts.targetPos);
  const warnings = [...over.warnings];
  let flip = null;
  if (opts.prevPose) {
    flip = checkFlip(profile, opts.prevPose, pose, chain);
    if (flip.flipped) {
      warnings.push({ type: 'flip', severity: flip.severity, message: `huong gap doi ${flip.poleAngleDeg} do giua 2 pose — flip khop`, value: flip.poleAngleDeg });
    }
  }
  const severity = warnings.length === 0 ? 0 : +Math.max(...warnings.map((w) => w.severity)).toFixed(3);
  return {
    chain: chain.name, warnings, severity,
    overextension: over, flip,
  };
}

// ===========================================================================
// 4. PRESET IK (object thuan, khong localStorage)
// ===========================================================================
/**
 * createIkPreset(name, data) — preset IK thuan.
 * data: {targets:{chainName:{pos, polePos?}}, weights:{chainName:0..1}?,
 *   solver?: 'two-bone'|'fabrik'|'ccd'|'jacobian-dls'|'three-bone',
 *   poleDistance?, meta?}.
 * Tra {version:1, kind:'ik-preset', name, createdAt, targets, weights, solver, poleDistance, meta}.
 */
export function createIkPreset(name, data = {}) {
  if (typeof name !== 'string' || !name) throw new Error('createIkPreset: name phai la chuoi khong rong');
  if (!data || typeof data !== 'object') throw new Error('createIkPreset: data phai la object');
  const targets = {};
  for (const [chain, t] of Object.entries(data.targets || {})) {
    if (!t || !isVec3(t.pos)) throw new Error(`createIkPreset: targets.${chain}.pos phai la [x,y,z]`);
    if (t.polePos !== undefined && t.polePos !== null && !isVec3(t.polePos)) {
      throw new Error(`createIkPreset: targets.${chain}.polePos phai la [x,y,z]`);
    }
    targets[chain] = { pos: [...t.pos], polePos: t.polePos ? [...t.polePos] : null };
  }
  if (Object.keys(targets).length === 0) throw new Error('createIkPreset: can it nhat 1 target');
  const weights = {};
  for (const [chain, w] of Object.entries(data.weights || {})) {
    if (!Number.isFinite(w) || w < 0 || w > 1) throw new Error(`createIkPreset: weights.${chain} phai trong [0,1]`);
    weights[chain] = w;
  }
  const solver = data.solver || 'two-bone';
  const knownSolvers = ['two-bone', 'fabrik', 'ccd', 'jacobian-dls', 'three-bone', 'fabrik-twist', 'spline', 'full-body'];
  if (!knownSolvers.includes(solver)) throw new Error(`createIkPreset: solver phai la 1 trong ${knownSolvers.join(', ')}`);
  return {
    version: 1, kind: 'ik-preset', name,
    createdAt: new Date().toISOString(),
    targets, weights, solver,
    poleDistance: Number.isFinite(data.poleDistance) ? data.poleDistance : 0.3,
    meta: data.meta ? deepCopy(data.meta) : {},
  };
}
/** serializeIkPreset(preset) — JSON string (luu file / truyen di, khong localStorage). */
export function serializeIkPreset(preset) {
  if (!preset || preset.kind !== 'ik-preset') throw new Error('serializeIkPreset: preset khong hop le (thieu kind=ik-preset)');
  return JSON.stringify(preset);
}
/**
 * parseIkPreset(json) — doc lai preset tu JSON, validate day du; loi thi throw.
 * Tra preset object (khong giu createdAt goc? — giu nguyen, chi validate).
 */
export function parseIkPreset(json) {
  let obj;
  try {
    obj = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (e) {
    throw new Error(`parseIkPreset: JSON khong hop le — ${e.message}`);
  }
  if (!obj || obj.kind !== 'ik-preset' || obj.version !== 1) {
    throw new Error('parseIkPreset: preset phai co kind=ik-preset, version=1');
  }
  if (typeof obj.name !== 'string' || !obj.name) throw new Error('parseIkPreset: thieu name');
  // Validate lai qua createIkPreset (nhung giu createdAt goc).
  const rebuilt = createIkPreset(obj.name, {
    targets: obj.targets, weights: obj.weights, solver: obj.solver,
    poleDistance: obj.poleDistance, meta: obj.meta,
  });
  rebuilt.createdAt = obj.createdAt || rebuilt.createdAt;
  return rebuilt;
}
/**
 * applyIkPreset(preset) — preset -> ikState dang 68 (targets) + weights + solver.
 * Tra {targets:{chainName:{pos, polePos, scale:[1,1,1], offset:[0,0,0]}},
 *   weights, solver, name}. Khong doi pose — integrator ap len rig sau.
 */
export function applyIkPreset(preset) {
  if (!preset || preset.kind !== 'ik-preset') throw new Error('applyIkPreset: preset khong hop le');
  const targets = {};
  for (const [chain, t] of Object.entries(preset.targets)) {
    targets[chain] = { pos: [...t.pos], polePos: t.polePos ? [...t.polePos] : null, scale: [1, 1, 1], offset: [0, 0, 0] };
  }
  return {
    targets, weights: { ...(preset.weights || {}) }, solver: preset.solver, name: preset.name,
  };
}
/**
 * ikPresetRoundTrip(preset) — kiem chung: serialize -> parse -> so sanh
 * deep (tru createdAt co the doi dinh dang chuoi — so sanh ca targets,
 * weights, solver, name, poleDistance). Tra {ok, equal, fields}.
 */
export function ikPresetRoundTrip(preset) {
  const json = serializeIkPreset(preset);
  const back = parseIkPreset(json);
  const fields = ['name', 'solver', 'poleDistance'];
  let equal = fields.every((f) => JSON.stringify(preset[f]) === JSON.stringify(back[f]));
  equal = equal && JSON.stringify(preset.targets) === JSON.stringify(back.targets);
  equal = equal && JSON.stringify(preset.weights) === JSON.stringify(back.weights);
  equal = equal && JSON.stringify(preset.meta) === JSON.stringify(back.meta);
  return { ok: equal, equal, fields: fields.concat(['targets', 'weights', 'meta']) };
}
