// 66-cdg-complete.js — RIGA 2.3 (nhom C + D + G, phan logic thuan)
// Hoan thien cac muc 🟡 nhom C (Constraints/Drivers/Facial/Hand/Foot Roll),
// D (Creature/Weapon/Secondary) con thieu "phia con lai":
//   C: volume/deformation chi la he so du lieu -> AP DANG THAT len pose
//      (scale giu the tich, do duoc); clavicle IK chi dat vi tri -> giai
//      2-bone that (module 09); palm/iris chi la hand/eye -> them xuong
//      palm/iris that + dieu khien do duoc (mm); phoneme/viseme chi map
//      1-1 -> build clip animation that theo thoi gian (coarticulation);
//      controller limits/animation chi la du lieu -> clamp + clip that.
//   D: Run/Fly/Grab/FollowThrough/RobotRun chua co builder rieng -> build
//      clip rieng, do duoc, khac biet voi clip dung chung; spline IK chi
//      tra diem -> ap len pose/clip that; robot controller/suspension chi
//      la xuong du lieu -> controller tap trung + spring sim that; object
//      follow chi la co -> solver follow dong (spring + rang buoc day);
//      hair/cloth/tail collision, spring gravity, jiggle collision chi co
//      ham kep rieng le -> noi vao sim/clip that (CCD + FK do lai);
//      hair/cloth weight chi la bang so -> skin weight that tren mesh
//      (module 28) + bien dang mesh bang LBS that.
// ES module thuan: khong DOM, khong three, khong mutate input (tru ham
// ghi ro tra ban moi). Don vi met / do / giay. Khong import module 66/67
// nguoc lai (khong vong tron).
// GIOI HAN THAT (ghi ro, khong gia vo):
// - Khong co mesh import that: hair/cloth weight + deform chay tren mesh
//   sinh tu buildHairRig/buildClothRig (tube/grid) hoac mesh {positions}
//   do caller dua vao — khong phai mesh GLB import.
// - Collision la sphere + floor (khong mesh–mesh): CCD dua tren FK.
// - Volume/deformation ap o muc xuong (scale) — khong bien dang mesh that.

import { eulerDegToQuat, quatToEulerDeg, quatMultiply, quatNormalize } from './02-math-pose.js';
import { solveTwoBone } from './09-ik-solver.js';
import { cloneWeightData, createWeightData, normalizeWeights } from './28-weight-paint.js';
import { createControllerShape, validateController } from './31-drivers.js';
import {
  extendHandProfile, applyFacialWeights, visemeWeights, listVisemes,
} from './32-facial-hand.js';
import {
  spineVolumePreservation, shoulderDeformationData, bicepsDeformationData,
  tricepsDeformationData, elbowVolumePreservation, kneeVolumeCorrection,
} from './33-foot-roll.js';
import {
  buildCreatureProfile, buildCreatureWalkClip, buildCreatureGallopClip,
  solveDynamicChain, solveSplineIk, legChains, wingChains, tailBones,
} from './34-creature-rigs.js';
import {
  springStep, simulateSecondaryMotion, buildHairRig, buildClothRig,
  jiggleOffset,
} from './36-secondary-motion.js';
import { fkWorldPositions as fkWorldPositions56 } from './56-facial-measure.js';

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const TAU = Math.PI * 2;

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(u) { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vecScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vecLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vecDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vecCross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function vecNorm(a) { const l = vecLen(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function dist(a, b) { return vecLen(vecSub(a, b)); }
function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      return lerp(keys[i - 1][1], keys[i][1], smoothstep(u));
    }
  }
  return keys[keys.length - 1][1];
}
function timesFor(duration, fps) {
  const n = Math.round(duration * fps) + 1;
  const times = new Array(n);
  for (let i = 0; i < n; i++) times[i] = i / fps;
  times[n - 1] = duration;
  return times;
}
function track(times, fn) {
  return {
    times,
    rotationsDeg: times.map((t) => fn(t).map((v) => +v.toFixed(4))),
  };
}
function trackWithPos(times, rotFn, posFn) {
  const tr = track(times, rotFn);
  tr.positions = times.map((t) => posFn(t).map((v) => +v.toFixed(5)));
  return tr;
}
function makeClip(name, duration, fps, tracks, loop = false) {
  return { name, duration, fps, procedural: true, loop, tracks };
}

// ===========================================================================
// 0. TOAN DUNG CHUNG — FK + quaternion (cung quy uoc XYZ nhu module 02/56)
// ===========================================================================
function quatConjugate(q) { return [-q[0], -q[1], -q[2], q[3]]; }
function quatFromAxisAngle(axis, angleRad) {
  const a = vecNorm(axis);
  const s = Math.sin(angleRad / 2);
  return quatNormalize([a[0] * s, a[1] * s, a[2] * s, Math.cos(angleRad / 2)]);
}
function quatRotateVec(q, v) {
  // v' = q * v * q^-1 (cong thuc rut gon, khong can matran).
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + (y * tz - z * ty),
    v[1] + w * ty + (z * tx - x * tz),
    v[2] + w * tz + (x * ty - y * tx),
  ];
}
// Quaternion xoay toi thieu dua huong from -> to (don vi). Goc ~0 -> identity,
// goc ~180 do -> chon truc vuong goc bat ky.
export function alignQuat(fromDir, toDir) {
  const f = vecNorm(fromDir);
  const t = vecNorm(toDir);
  const d = clamp(vecDot(f, t), -1, 1);
  if (d > 0.999999) return [0, 0, 0, 1];
  if (d < -0.999999) {
    const perp = Math.abs(f[0]) < 0.9 ? vecNorm(vecCross(f, [1, 0, 0])) : vecNorm(vecCross(f, [0, 1, 0]));
    return quatFromAxisAngle(perp, Math.PI);
  }
  const axis = vecNorm(vecCross(f, t));
  return quatFromAxisAngle(axis, Math.acos(d));
}

// FK: giong module 56 (R = Rx*Ry*Rz, pos con = pos cha + R_cha * offset),
// nhung xuong GOC (parent == null) lay pos tu pose neu co (root motion),
// cac xuong khac luon lay offset tu profile (pose chi doc rotDeg —
// giong 56, tranh pose map dat pos [0,0,0] lam sap chuoi).
// Tra Map name -> {pos, quat, rotDeg}. Khong mutate input.
export function fkPoseWorld(profile, pose) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('fkPoseWorld: can profile co bones[]');
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const depth = new Map();
  const getDepth = (b) => {
    if (depth.has(b.name)) return depth.get(b.name);
    depth.set(b.name, 0);
    const d = (!b.parent || !byName.has(b.parent)) ? 0 : getDepth(byName.get(b.parent)) + 1;
    depth.set(b.name, d);
    return d;
  };
  const bones = [...profile.bones].sort((a, b) => getDepth(a) - getDepth(b));
  const world = new Map();
  for (const b of bones) {
    const rot = pose?.[b.name]?.rotDeg;
    const qLocal = eulerDegToQuat(isVec3(rot) ? rot : [0, 0, 0]);
    if (!b.parent || !world.has(b.parent)) {
      const rootPos = isVec3(pose?.[b.name]?.pos) ? [...pose[b.name].pos] : (isVec3(b.pos) ? [...b.pos] : [0, 0, 0]);
      world.set(b.name, { pos: rootPos, quat: qLocal, rotDeg: isVec3(rot) ? [...rot] : [0, 0, 0] });
    } else {
      const p = world.get(b.parent);
      const off = quatRotateVec(p.quat, isVec3(b.pos) ? b.pos : [0, 0, 0]);
      world.set(b.name, {
        pos: [p.pos[0] + off[0], p.pos[1] + off[1], p.pos[2] + off[2]],
        quat: quatMultiply(p.quat, qLocal),
        rotDeg: isVec3(rot) ? [...rot] : [0, 0, 0],
      });
    }
  }
  return world;
}

// Kiem chung FK cua module nay voi module 56 (khi pose khong co pos override).
export function fkCrossCheck56(profile, pose) {
  const a = fkPoseWorld(profile, pose);
  const b = fkWorldPositions56(profile, pose);
  let maxErr = 0;
  let checked = 0;
  for (const [name, wa] of a) {
    const wb = b.get(name);
    if (!wb) continue;
    maxErr = Math.max(maxErr, dist(wa.pos, wb.pos));
    checked++;
  }
  return { checked, maxErrM: maxErr };
}

// Pose map tu 1 frame cua clip thuan: rotDeg tu track, pos tu track.positions
// neu co (chi dung cho xuong goc — xem fkPoseWorld).
export function poseFromClipFrame(clip, frameIdx) {
  const pose = {};
  for (const [name, tr] of Object.entries(clip.tracks || {})) {
    const entry = { rotDeg: [...(tr.rotationsDeg[frameIdx] || [0, 0, 0])] };
    if (Array.isArray(tr.positions) && tr.positions[frameIdx]) entry.pos = [...tr.positions[frameIdx]];
    pose[name] = entry;
  }
  return pose;
}
// Ghi pose tro lai 1 frame cua clip (chi cac xuong da co track; tao track
// moi neu xuong chua co trong clip — dung cho chain bones ao).
export function writePoseToClipFrame(clip, pose, frameIdx) {
  const out = clone(clip);
  const times = out.tracks[Object.keys(out.tracks)[0]]?.times;
  for (const [name, entry] of Object.entries(pose)) {
    if (!entry || !isVec3(entry.rotDeg)) continue;
    if (!out.tracks[name]) {
      out.tracks[name] = { times: [...(times || [0])], rotationsDeg: (times || [0]).map(() => [0, 0, 0]) };
    }
    if (frameIdx < out.tracks[name].rotationsDeg.length) {
      out.tracks[name].rotationsDeg[frameIdx] = entry.rotDeg.map((v) => +v.toFixed(4));
    }
    if (isVec3(entry.pos) && out.tracks[name].positions && frameIdx < out.tracks[name].positions.length) {
      out.tracks[name].positions[frameIdx] = entry.pos.map((v) => +v.toFixed(5));
    }
  }
  return out;
}

// Dua chuoi xuong ve cac diem dich (world) cho truoc: tinh rotDeg cuc bo
// tung xuong (goc -> ngon), tra {pose, maxErrorM} do lai bang FK.
// boneNames: chuoi lien tiep theo parent (vd ['tail_1','tail_2','tail_3']);
// points: vi tri world cua tung KHOP (joint) — points[i] la vi tri cua
// boneNames[i]; them diem TIP cuoi (points.length == boneNames.length + 1).
// Huong nghi cua doan i (tu joint i toi joint i+1) trong frame cuc bo cua
// xuong i la normalize(pos cua con trong profile).
export function chainDirectionsToPose(profile, pose, boneNames, points) {
  if (!Array.isArray(boneNames) || boneNames.length === 0) throw new Error('chainDirectionsToPose: can >= 1 xuong');
  if (!Array.isArray(points) || points.length !== boneNames.length + 1) {
    throw new Error(`chainDirectionsToPose: points can ${boneNames.length + 1} diem (khop + tip), nhan ${points?.length}`);
  }
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  for (const n of boneNames) if (!byName.has(n)) throw new Error(`chainDirectionsToPose: profile thieu xuong '${n}'`);
  const out = clone(pose || {});
  // FK hien tai de lay quat world cua cha tung xuong.
  let world = fkPoseWorld(profile, out);
  for (let i = 0; i < boneNames.length; i++) {
    const bone = byName.get(boneNames[i]);
    const jointPos = points[i];
    const nextPos = points[i + 1];
    const desiredDir = vecNorm(vecSub(nextPos, jointPos));
    // Huong nghi cua doan trong frame cuc bo cua xuong: offset cua con
    // (neu la xuong cuoi: offset cua chinh no — huong tiep tuc).
    let restDirLocal;
    if (i + 1 < boneNames.length) {
      const child = byName.get(boneNames[i + 1]);
      restDirLocal = vecNorm(child.pos);
    } else {
      restDirLocal = vecNorm(bone.pos);
    }
    // Quat world hien tai cua xuong -> huong doan hien tai.
    const qWorld = world.get(boneNames[i]).quat;
    const curDir = quatRotateVec(qWorld, restDirLocal);
    // Quay toi thieu curDir -> desiredDir (world), ap vao quat world.
    const qDelta = alignQuat(curDir, desiredDir);
    const qWorldNew = quatMultiply(qDelta, qWorld);
    // Local moi = conj(quat world cua cha) * quat world moi.
    const parentName = bone.parent;
    const qParentWorld = parentName && world.has(parentName) ? world.get(parentName).quat : [0, 0, 0, 1];
    const qLocalNew = quatMultiply(quatConjugate(qParentWorld), qWorldNew);
    const eulerNew = quatToEulerDeg(quatNormalize(qLocalNew)).map((v) => +wrapDeg(v).toFixed(4));
    if (!out[boneNames[i]]) out[boneNames[i]] = { rotDeg: [0, 0, 0], pos: [...bone.pos] };
    out[boneNames[i]] = { ...out[boneNames[i]], rotDeg: eulerNew };
    // Cap nhat FK cho xuong sau (cha da doi).
    world = fkPoseWorld(profile, out);
  }
  // Do lai: FK pose moi, so vi tri khop voi points dich.
  const check = fkPoseWorld(profile, out);
  let maxErrorM = 0;
  boneNames.forEach((n, i) => {
    maxErrorM = Math.max(maxErrorM, dist(check.get(n).pos, points[i]));
  });
  // Tip: vi tri dau doan cuoi = pos xuong cuoi + R * restDir * lengthM.
  const last = byName.get(boneNames[boneNames.length - 1]);
  const lastWorld = check.get(boneNames[boneNames.length - 1]);
  const tipDir = quatRotateVec(lastWorld.quat, vecNorm(last.pos));
  const tipPos = vecAdd(lastWorld.pos, vecScale(tipDir, last.lengthM || 0.1));
  maxErrorM = Math.max(maxErrorM, dist(tipPos, points[points.length - 1]));
  return { pose: out, maxErrorM: +maxErrorM.toFixed(5) };
}

// Vi tri khop + tip cua 1 chuoi o pose nghi (rot 0): dung lam diem khoi
// dong cho FABRIK / spline. Tra [joint0, joint1, ..., tip].
export function chainRestPoints(profile, boneNames) {
  const restPose = {};
  for (const b of profile.bones) restPose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  const world = fkPoseWorld(profile, restPose);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const pts = boneNames.map((n) => [...world.get(n).pos]);
  const last = byName.get(boneNames[boneNames.length - 1]);
  const lastWorld = world.get(boneNames[boneNames.length - 1]);
  const tipDir = quatRotateVec(lastWorld.quat, vecNorm(last.pos));
  pts.push(vecAdd(lastWorld.pos, vecScale(tipDir, last.lengthM || 0.1)));
  return pts;
}
export function chainLengths(profile, boneNames) {
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  return boneNames.map((n, i) => {
    if (i + 1 < boneNames.length) {
      const child = byName.get(boneNames[i + 1]);
      return vecLen(child.pos);
    }
    return byName.get(n).lengthM || 0.1;
  });
}

// ===========================================================================
// C — VOLUME / DEFORMATION: ap he so du lieu thanh scale that tren pose
// (780, 803, 826, 827, 828, 853). He so lay tu module 33 (khong doi
// cong thuc); phan moi la AP len pose + do the tich giu duoc.
// Quy uoc: scale [sx, sy, sz] tren xuong; the tich dai dien = sx*sy*sz.
// ===========================================================================
// 780 Spine Volume Preservation: gap cang sau thi Y ngan lai, X/Z no ra
// de the tich ~1. Tra {pose, volumeFactor, volumeProxy}.
export function applySpineVolumePreservation(pose, bendDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('applySpineVolumePreservation: pose phai la object');
  const { volumeFactor } = spineVolumePreservation(pose, bendDeg);
  const s = 1 / Math.sqrt(volumeFactor); // X/Z bu de sx*sy*sz = 1
  const out = clone(pose);
  for (const b of ['spine', 'chest']) {
    if (!out[b]) continue;
    out[b].scale = [+s.toFixed(4), +volumeFactor.toFixed(4), +s.toFixed(4)];
  }
  const volumeProxy = +(s * volumeFactor * s).toFixed(6);
  return { pose: out, bendDeg: clamp(Math.abs(bendDeg), 0, 60), volumeFactor, volumeProxy };
}
// 803 Shoulder Deformation: nang vai cang cao thi vai xep lai (X/Z giam).
export function applyShoulderDeformation(pose, side, elevationDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('applyShoulderDeformation: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`applyShoulderDeformation: side phai la 'L'/'R', nhan '${side}'`);
  const { deformFactor } = shoulderDeformationData(side, elevationDeg);
  const out = clone(pose);
  if (out[`shoulder_${side}`]) {
    out[`shoulder_${side}`].scale = [+deformFactor.toFixed(4), 1, +deformFactor.toFixed(4)];
  }
  if (out[`upperArm_${side}`]) {
    // Co vai keo tay len nhe: Y giu, X/Z theo vai.
    out[`upperArm_${side}`].scale = [+deformFactor.toFixed(4), 1, +deformFactor.toFixed(4)];
  }
  return { pose: out, side, elevationDeg, deformFactor };
}
// 804 Shoulder Weight Correction: cap weight vai that tren du lieu weight
// module 28 (positions + weights{vi:{bone:w}}); phan vuot cap do ve
// absorbBones theo ti le hien co, roi chuan hoa lai ve tong 1 (module 28).
export function correctShoulderWeights(weightData, side, opts = {}) {
  if (side !== 'L' && side !== 'R') throw new Error(`correctShoulderWeights: side phai la 'L'/'R', nhan '${side}'`);
  if (!weightData || !Array.isArray(weightData.positions)) throw new Error('correctShoulderWeights: can weightData module 28 {positions, weights}');
  const cap = opts.maxShoulder ?? 0.6;
  if (!(cap > 0 && cap < 1)) throw new Error('correctShoulderWeights: maxShoulder phai trong (0,1)');
  const shoulderBone = `shoulder_${side}`;
  const absorb = opts.absorbBones || [`upperArm_${side}`, 'chest'];
  const data = cloneWeightData(weightData);
  let correctedVertices = 0;
  let redistributedTotal = 0;
  let maxBefore = 0;
  let maxAfter = 0;
  for (const [vi, w] of Object.entries(data.weights || {})) {
    const sh = w[shoulderBone] || 0;
    maxBefore = Math.max(maxBefore, sh);
    if (sh <= cap) { maxAfter = Math.max(maxAfter, sh); continue; }
    const excess = sh - cap;
    w[shoulderBone] = cap;
    const absorbSum = absorb.reduce((s, b) => s + (w[b] || 0), 0);
    if (absorbSum > 1e-9) {
      for (const b of absorb) w[b] = (w[b] || 0) + excess * ((w[b] || 0) / absorbSum);
    } else {
      for (const b of absorb) w[b] = (w[b] || 0) + excess / absorb.length;
    }
    redistributedTotal += excess;
    correctedVertices++;
    maxAfter = Math.max(maxAfter, cap);
  }
  // Chuan hoa lai tung dinh ve tong 1 (module 28, giu locked).
  normalizeWeights(data, { mode: 'all' });
  // Do lai max sau chuan hoa.
  maxAfter = 0;
  for (const w of Object.values(data.weights || {})) maxAfter = Math.max(maxAfter, w[shoulderBone] || 0);
  return {
    data, side, cap, correctedVertices,
    redistributedTotal: +redistributedTotal.toFixed(6),
    maxShoulderBefore: +maxBefore.toFixed(4), maxShoulderAfter: +maxAfter.toFixed(4),
  };
}
// 807 Clavicle IK: giai 2-bone that (module 09) cho chuoi
// chest -> shoulder -> upperArm; xoay chest (cha cua clavicle) de dua
// shoulder toi vi tri giai, shoulder xoay tiep de dua upperArm toi target.
// Tra {pose, solved, errorM, reachable}.
export function solveClavicleIK(pose, side, targetPos, opts = {}) {
  if (!pose || typeof pose !== 'object') throw new Error('solveClavicleIK: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`solveClavicleIK: side phai la 'L'/'R', nhan '${side}'`);
  if (!isVec3(targetPos)) throw new Error('solveClavicleIK: targetPos phai la [x,y,z]');
  const profile = opts.profile;
  if (!profile || !Array.isArray(profile.bones)) throw new Error('solveClavicleIK: can opts.profile de tinh FK + do dai xuong');
  const world = fkPoseWorld(profile, pose);
  const chestPos = world.get('chest')?.pos;
  const shoulderPos = world.get(`shoulder_${side}`)?.pos;
  const upperArmPos = world.get(`upperArm_${side}`)?.pos;
  if (!chestPos || !shoulderPos || !upperArmPos) throw new Error(`solveClavicleIK: pose/profile thieu chest/shoulder_${side}/upperArm_${side}`);
  const lenA = dist(chestPos, shoulderPos);
  const lenB = dist(shoulderPos, upperArmPos);
  const solved = solveTwoBone(chestPos, shoulderPos, upperArmPos, targetPos, opts.polePos || null, lenA, lenB);
  // Ap vi tri giai len pose: chuoi [chest, shoulder, upperArm] voi cac
  // diem [chestPos, midSolved, endSolved] + tip noi tiep huong cang tay da giai.
  const solvedForeDir = vecNorm(vecSub(solved.endPos, solved.midPos));
  const tipPos = vecAdd(solved.endPos, vecScale(solvedForeDir, lenB));
  const applied = chainDirectionsToPose(
    profile, pose, ['chest', `shoulder_${side}`, `upperArm_${side}`],
    [chestPos, solved.midPos, solved.endPos, tipPos],
  );
  const check = fkPoseWorld(profile, applied.pose);
  const errorM = dist(check.get(`upperArm_${side}`).pos, solved.endPos);
  return { pose: applied.pose, solved, reachable: solved.reachable, errorM: +errorM.toFixed(5), chainErrorM: applied.maxErrorM };
}
// 826 Biceps Deformation: gap khuyu cang sau thi bap truoc cang phong (X/Z).
export function applyBicepsDeformation(pose, side, elbowBendDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('applyBicepsDeformation: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`applyBicepsDeformation: side phai la 'L'/'R', nhan '${side}'`);
  const { bulgeFactor } = bicepsDeformationData(side, elbowBendDeg);
  const out = clone(pose);
  if (out[`upperArm_${side}`]) out[`upperArm_${side}`].scale = [+bulgeFactor.toFixed(4), 1, +bulgeFactor.toFixed(4)];
  return { pose: out, side, muscle: 'biceps', bendDeg: clamp(Math.abs(elbowBendDeg), 0, 145), bulgeFactor };
}
// 827 Triceps Deformation: duoi tay thi bap sau phong (nguoc biceps).
export function applyTricepsDeformation(pose, side, elbowBendDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('applyTricepsDeformation: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`applyTricepsDeformation: side phai la 'L'/'R', nhan '${side}'`);
  const { bulgeFactor } = tricepsDeformationData(side, elbowBendDeg);
  const out = clone(pose);
  if (out[`upperArm_${side}`]) out[`upperArm_${side}`].scale = [+bulgeFactor.toFixed(4), 1, +bulgeFactor.toFixed(4)];
  return { pose: out, side, muscle: 'triceps', bendDeg: clamp(Math.abs(elbowBendDeg), 0, 145), bulgeFactor };
}
// 828 Elbow Volume Preservation: gap khuyu thi Y ngan, X/Z bu de the tich ~1.
export function applyElbowVolumePreservation(pose, side, elbowBendDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('applyElbowVolumePreservation: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`applyElbowVolumePreservation: side phai la 'L'/'R', nhan '${side}'`);
  const { volumeFactor } = elbowVolumePreservation(pose, side, elbowBendDeg);
  const s = 1 / Math.sqrt(volumeFactor);
  const out = clone(pose);
  for (const b of [`upperArm_${side}`, `lowerArm_${side}`]) {
    if (!out[b]) continue;
    out[b].scale = [+s.toFixed(4), +volumeFactor.toFixed(4), +s.toFixed(4)];
  }
  return { pose: out, side, bendDeg: clamp(Math.abs(elbowBendDeg), 0, 145), volumeFactor, volumeProxy: +(s * volumeFactor * s).toFixed(6) };
}
// 853 Knee Volume Correction: giong 828 cho goi (chan).
export function applyKneeVolumeCorrection(pose, side, kneeBendDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('applyKneeVolumeCorrection: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`applyKneeVolumeCorrection: side phai la 'L'/'R', nhan '${side}'`);
  const { volumeFactor } = kneeVolumeCorrection(pose, side, kneeBendDeg);
  const s = 1 / Math.sqrt(volumeFactor);
  const out = clone(pose);
  for (const b of [`upperLeg_${side}`, `lowerLeg_${side}`]) {
    if (!out[b]) continue;
    out[b].scale = [+s.toFixed(4), +volumeFactor.toFixed(4), +s.toFixed(4)];
  }
  return { pose: out, side, bendDeg: clamp(Math.abs(kneeBendDeg), 0, 135), volumeFactor, volumeProxy: +(s * volumeFactor * s).toFixed(6) };
}

// ===========================================================================
// C — HAND / FACE: palm bone + iris that (889, 1037)
// ===========================================================================
// 889 Palm Bone: them palm_L/palm_R that (con hand, cha cua cac dot goc
// ngon). Vi tri the gioi cua dot goc ngon GIU NGUYEN: pos moi cua dot goc
// = pos cu - pos palm (cung frame hand).
export function addPalmBones(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('addPalmBones: can profile co bones[]');
  const ext = extendHandProfile(profile); // dam bao co ngon tay (module 32)
  const out = clone(ext);
  const byName = new Map(out.bones.map((b) => [b.name, b]));
  if (!byName.has('hand_L') || !byName.has('hand_R')) throw new Error('addPalmBones: profile thieu hand_L/hand_R');
  const existing = new Set(out.bones.map((b) => b.name));
  const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  const FIRST_SEG = { thumb: 'base', index: 'proximal', middle: 'proximal', ring: 'proximal', pinky: 'proximal' };
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  for (const side of ['L', 'R']) {
    const palmName = `palm_${side}`;
    if (existing.has(palmName)) continue;
    const dir = side === 'L' ? -1 : 1;
    const palmPos = [dir * 0.02, 0, 0.03];
    out.bones.push({
      name: palmName, parent: `hand_${side}`, pos: palmPos, rollDeg: 0,
      hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.09, side,
    });
    existing.add(palmName);
    // Doi parent dot goc ngon tu hand -> palm, tru palmPos de giu vi tri the gioi.
    for (const f of FINGERS) {
      const segName = `${f}${cap(FIRST_SEG[f])}_${side}`;
      const seg = byName.get(segName);
      if (!seg) continue;
      if (seg.parent === `hand_${side}`) {
        seg.parent = palmName;
        seg.pos = [seg.pos[0] - palmPos[0], seg.pos[1] - palmPos[1], seg.pos[2] - palmPos[2]];
      }
    }
  }
  return out;
}
export function palmBones(profile) {
  return (profile?.bones || []).filter((b) => /^palm_[LR]$/.test(b.name)).map((b) => b.name);
}
// Dieu khien palm: xoay long ban tay (cup) quanh truc X/Z.
export function palmControl(pose, side, rotDeg) {
  if (!pose || typeof pose !== 'object') throw new Error('palmControl: pose phai la object');
  if (!isVec3(rotDeg)) throw new Error('palmControl: rotDeg phai la [rx,ry,rz]');
  const out = clone(pose);
  const name = `palm_${side}`;
  if (out[name]) out[name].rotDeg = rotDeg.map((v) => wrapDeg(clamp(v, -30, 30)));
  return out;
}
// 1037 Iris Control: them iris_L/iris_R (con eye) + dieu khien that:
// dong tu 2..8 mm theo dilation 0..1; iris scale rieng; do lai bang mm.
export const PUPIL_MIN_MM = 2;
export const PUPIL_MAX_MM = 8;
export const IRIS_DIAMETER_MM = 12;
export function addIrisBones(profile) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('addIrisBones: can profile co bones[]');
  const out = clone(profile);
  const byName = new Map(out.bones.map((b) => [b.name, b]));
  if (!byName.has('eye_L') || !byName.has('eye_R')) throw new Error('addIrisBones: profile thieu eye_L/eye_R (can extendFacialProfile truoc)');
  const existing = new Set(out.bones.map((b) => b.name));
  for (const side of ['L', 'R']) {
    const name = `iris_${side}`;
    if (existing.has(name)) continue;
    out.bones.push({
      name, parent: `eye_${side}`, pos: [0, 0, 0.012], rollDeg: 0,
      hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.012, side,
    });
    existing.add(name);
  }
  return out;
}
export function irisControl(pose, side, opts = {}) {
  if (!pose || typeof pose !== 'object') throw new Error('irisControl: pose phai la object');
  if (side !== 'L' && side !== 'R') throw new Error(`irisControl: side phai la 'L'/'R', nhan '${side}'`);
  const dilation = clamp(opts.dilation01 ?? 0.5, 0, 1);
  const irisScale = opts.irisScale ?? 1;
  if (!(irisScale > 0 && irisScale <= 2)) throw new Error('irisControl: irisScale phai trong (0,2]');
  const pupilMm = PUPIL_MIN_MM + (PUPIL_MAX_MM - PUPIL_MIN_MM) * dilation;
  const out = clone(pose);
  if (out[`eye_${side}`]) {
    out[`eye_${side}`].custom = {
      ...(out[`eye_${side}`].custom || {}),
      pupilDilation: dilation,
      pupilDiameterMm: +pupilMm.toFixed(2),
      irisDiameterMm: +(IRIS_DIAMETER_MM * irisScale).toFixed(2),
    };
  }
  if (out[`iris_${side}`]) {
    out[`iris_${side}`].scale = [irisScale, irisScale, 1];
    out[`iris_${side}`].custom = { ...(out[`iris_${side}`].custom || {}), pupilDiameterMm: +pupilMm.toFixed(2) };
  }
  return { pose: out, side, dilation01: dilation, pupilDiameterMm: +pupilMm.toFixed(2), irisScale };
}
export function measureIris(pose, side) {
  const eye = pose?.[`eye_${side}`];
  const iris = pose?.[`iris_${side}`];
  const dilation = eye?.custom?.pupilDilation ?? null;
  return {
    side,
    hasIrisBone: !!iris,
    dilation01: dilation,
    pupilDiameterMm: eye?.custom?.pupilDiameterMm ?? (dilation === null ? null : +(PUPIL_MIN_MM + (PUPIL_MAX_MM - PUPIL_MIN_MM) * dilation).toFixed(2)),
    irisScale: iris?.scale?.[0] ?? null,
  };
}

// ===========================================================================
// C — PHONEME / VISEME ANIMATION: clip that theo thoi gian (1063, 1064)
// ===========================================================================
// Bang phoneme (ARPAbet thu gon) -> viseme module 32. Digraph: ch/sh/th/ng/ph.
export const PHONEME_TO_VISEME = {
  AA: 'A', AE: 'A', AH: 'A', AO: 'O', AW: 'O', AY: 'I', EH: 'E', ER: 'E',
  EY: 'E', IH: 'I', IY: 'I', OW: 'O', OY: 'O', UH: 'U', UW: 'U',
  B: 'B', CH: 'S', D: 'T', DH: 'T', F: 'F', G: 'T', HH: 'SIL', JH: 'S',
  K: 'T', L: 'L', M: 'M', N: 'T', NG: 'T', P: 'P', R: 'L', S: 'S',
  SH: 'S', T: 'T', TH: 'S', V: 'F', W: 'U', Y: 'I', Z: 'S', ZH: 'S',
};
const LETTER_TO_PHONEME = {
  a: 'AA', e: 'EH', i: 'IY', o: 'OW', u: 'UW', y: 'IY',
  b: 'B', c: 'K', d: 'D', f: 'F', g: 'G', h: 'HH', j: 'JH', k: 'K',
  l: 'L', m: 'M', n: 'N', p: 'P', q: 'K', r: 'R', s: 'S', t: 'T',
  v: 'V', w: 'W', x: 'K', z: 'Z',
};
const DIGRAPH_TO_PHONEME = { ch: 'CH', sh: 'SH', th: 'TH', ng: 'NG', ph: 'F', qu: 'K' };
// Text -> [{phoneme, viseme, char}] (khoang trang -> SIL pause).
export function textToPhonemes(text) {
  if (typeof text !== 'string') throw new Error('textToPhonemes: text phai la chuoi');
  const out = [];
  const s = text.toLowerCase();
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ') { out.push({ phoneme: 'SIL', viseme: 'SIL', char: ' ' }); i++; continue; }
    const di = s.slice(i, i + 2);
    if (DIGRAPH_TO_PHONEME[di]) {
      const ph = DIGRAPH_TO_PHONEME[di];
      out.push({ phoneme: ph, viseme: PHONEME_TO_VISEME[ph] || 'SIL', char: di });
      i += 2;
      continue;
    }
    const ph = LETTER_TO_PHONEME[ch];
    if (!ph) { i++; continue; }
    out.push({ phoneme: ph, viseme: PHONEME_TO_VISEME[ph] || 'SIL', char: ch });
    i++;
  }
  return out;
}
export function phonemeVisemeWeights(phoneme) {
  const viseme = PHONEME_TO_VISEME[String(phoneme || '').toUpperCase()];
  if (!viseme) throw new Error(`phonemeVisemeWeights: phoneme khong co '${phoneme}'`);
  return { phoneme: String(phoneme).toUpperCase(), viseme, weights: visemeWeights(viseme) };
}
const FACIAL_TRACK_BONES = ['jaw', 'brow_L', 'brow_R', 'eyelidUpper_L', 'eyelidUpper_R', 'mouthCorner_L', 'mouthCorner_R', 'lipUpper', 'lipLower'];
// Build clip tu chuoi weights theo frame (moi frame = 1 bo weights viseme
// da tron coarticulation). Dung chung cho 1063 (tu text) va 1064 (tu viseme).
function visemeWeightsToClip(frameWeights, profile, name, fps) {
  const n = frameWeights.length;
  if (n < 2) throw new Error('visemeWeightsToClip: can >= 2 frame');
  const duration = (n - 1) / fps;
  const times = timesFor(duration, fps);
  if (times.length !== n) throw new Error('visemeWeightsToClip: so frame lech times');
  // Pose trung tinh cho cac xuong mat (pos tu profile).
  const neutral = {};
  for (const b of profile.bones) {
    if (FACIAL_TRACK_BONES.includes(b.name)) neutral[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  }
  const tracks = {};
  for (const bone of FACIAL_TRACK_BONES) {
    if (!neutral[bone]) continue;
    tracks[bone] = {
      times,
      rotationsDeg: frameWeights.map((w) => {
        const p = applyFacialWeights(neutral, w);
        return (p[bone]?.rotDeg || [0, 0, 0]).map((v) => +v.toFixed(4));
      }),
    };
  }
  return makeClip(name, duration, fps, tracks, false);
}
// 1063: text -> clip phoneme (coarticulation: tron 25/50/25 voi 2 viseme ke).
export function buildPhonemeClip(text, profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildPhonemeClip: can profile co xuong mat (extendHumanProfile)');
  const fps = opts.fps ?? 30;
  const framesPerPhoneme = opts.framesPerPhoneme ?? 4;
  if (!Number.isInteger(framesPerPhoneme) || framesPerPhoneme < 2) throw new Error('buildPhonemeClip: framesPerPhoneme phai la so nguyen >= 2');
  const phonemes = textToPhonemes(text);
  if (phonemes.length === 0) throw new Error('buildPhonemeClip: text khong co phoneme nao');
  // Weights goc tung phoneme (theo frame giua).
  const perPhoneme = phonemes.map((p) => visemeWeights(p.viseme));
  // Coarticulation that: cua so tam giac — moi phoneme dat dinh o tam
  // frame cua no, giam dan ve 2 phoneme ke (khong chuyen cung).
  const totalFrames = phonemes.length * framesPerPhoneme;
  const frameWeights = [];
  for (let f = 0; f < totalFrames; f++) {
    const w = {};
    for (let i = 0; i < phonemes.length; i++) {
      const center = (i + 0.5) * framesPerPhoneme;
      const k = Math.max(0, 1 - Math.abs(f - center) / framesPerPhoneme);
      if (k <= 0) continue;
      for (const [key, v] of Object.entries(perPhoneme[i])) w[key] = (w[key] || 0) + v * k;
    }
    frameWeights.push(w);
  }
  // Them 2 frame nha dan ve nghi (SIL) de clip ket dung.
  const lastW = frameWeights[frameWeights.length - 1];
  const half = {};
  for (const [key, v] of Object.entries(lastW)) half[key] = v * 0.5;
  frameWeights.push(half, {});
  const clip = visemeWeightsToClip(frameWeights, profile, opts.name || 'PhonemeSpeech', fps);
  return {
    clip,
    phonemes: phonemes.map((p) => p.phoneme),
    visemes: phonemes.map((p) => p.viseme),
    framesPerPhoneme,
    duration: clip.duration,
  };
}
// 1064: chuoi viseme tuong minh [{viseme, frames}] hoac ['A','O',...] -> clip.
export function buildVisemeAnimationClip(visemeSeq, profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildVisemeAnimationClip: can profile co xuong mat (extendHumanProfile)');
  if (!Array.isArray(visemeSeq) || visemeSeq.length === 0) throw new Error('buildVisemeAnimationClip: can chuoi viseme khong rong');
  const fps = opts.fps ?? 30;
  const defaultFrames = opts.framesPerViseme ?? 4;
  const seq = visemeSeq.map((item) => {
    if (typeof item === 'string') return { viseme: item, frames: defaultFrames };
    return { viseme: item.viseme, frames: item.frames ?? defaultFrames };
  });
  for (const s of seq) {
    if (!listVisemes().includes(s.viseme)) throw new Error(`buildVisemeAnimationClip: viseme khong co '${s.viseme}'`);
    if (!Number.isInteger(s.frames) || s.frames < 1) throw new Error('buildVisemeAnimationClip: frames phai la so nguyen >= 1');
  }
  const frameWeights = [];
  for (const s of seq) {
    const w = visemeWeights(s.viseme);
    // Noi suy mo -> viseme -> mo trong pham vi cua viseme (attack/release 1 frame).
    for (let f = 0; f < s.frames; f++) {
      const attack = s.frames === 1 ? 1 : Math.min(f, 1);
      const release = s.frames === 1 ? 1 : Math.min(s.frames - 1 - f, 1);
      const k = Math.min(attack, release) === 0 ? 0.5 : 1;
      const scaled = {};
      for (const [key, v] of Object.entries(w)) scaled[key] = v * k;
      frameWeights.push(scaled);
    }
  }
  frameWeights.push({});
  const clip = visemeWeightsToClip(frameWeights, profile, opts.name || 'VisemeAnimation', fps);
  return { clip, sequence: seq.map((s) => s.viseme), totalFrames: frameWeights.length, duration: clip.duration };
}

// ===========================================================================
// C — CONTROLLER: transform limits + animation that (1154, 1155)
// ===========================================================================
// 1154: gioi han transform that tren controller (du lieu module 31):
// limits = {position:{min,max}, rotation:{min,max}, scale:{min,max}} (tuy chon).
export function setControllerLimits(controller, limits) {
  if (!controller || typeof controller !== 'object') throw new Error('setControllerLimits: can controller (module 31)');
  const v = validateController(controller);
  if (!v.ok) throw new Error(`setControllerLimits: controller khong hop le: ${v.errors.join('; ')}`);
  const out = clone(controller);
  const checkVec = (name, vec) => {
    if (vec === undefined) return undefined;
    if (!isVec3(vec)) throw new Error(`setControllerLimits: limits.${name} phai la [x,y,z]`);
    return [...vec];
  };
  const norm = (entry) => {
    if (!entry) return undefined;
    const min = checkVec('min', entry.min);
    const max = checkVec('max', entry.max);
    if (min && max) for (let i = 0; i < 3; i++) if (min[i] > max[i]) throw new Error('setControllerLimits: min > max');
    return { min, max };
  };
  out.limits = {
    position: norm(limits?.position),
    rotation: norm(limits?.rotation),
    scale: norm(limits?.scale),
  };
  return out;
}
export function applyControllerLimits(controller) {
  if (!controller || typeof controller !== 'object') throw new Error('applyControllerLimits: can controller');
  const out = clone(controller);
  const limits = out.limits || {};
  const clamped = { position: [false, false, false], rotation: [false, false, false], scale: [false, false, false] };
  const applyOne = (field, key) => {
    const lim = limits[key];
    if (!lim || !Array.isArray(out[field])) return;
    for (let i = 0; i < 3; i++) {
      const lo = lim.min?.[i];
      const hi = lim.max?.[i];
      if (lo !== undefined && out[field][i] < lo) { out[field][i] = lo; clamped[key][i] = true; }
      if (hi !== undefined && out[field][i] > hi) { out[field][i] = hi; clamped[key][i] = true; }
    }
  };
  applyOne('position', 'position');
  applyOne('rotationDeg', 'rotation');
  applyOne('scale', 'scale');
  const changedCount = Object.values(clamped).flat().filter(Boolean).length;
  return { controller: out, clamped, changedCount };
}
// 1155: animation controller that — keyframes {t, position, rotationDeg, scale}
// (thieu truong thi giu gia tri truoc). Noi suy smoothstep giua keyframes.
export function animateController(controller, keyframes, t) {
  if (!controller || typeof controller !== 'object') throw new Error('animateController: can controller');
  if (!Array.isArray(keyframes) || keyframes.length === 0) throw new Error('animateController: can >= 1 keyframe');
  const keys = [...keyframes].sort((a, b) => a.t - b.t);
  if (t <= keys[0].t) {
    return { ...clone(controller), position: [...(keys[0].position ?? controller.position ?? [0, 0, 0])], rotationDeg: [...(keys[0].rotationDeg ?? controller.rotationDeg ?? [0, 0, 0])], scale: keys[0].scale ?? controller.scale ?? 1 };
  }
  if (t >= keys[keys.length - 1].t) {
    const last = keys[keys.length - 1];
    return { ...clone(controller), position: [...(last.position ?? controller.position ?? [0, 0, 0])], rotationDeg: [...(last.rotationDeg ?? controller.rotationDeg ?? [0, 0, 0])], scale: last.scale ?? controller.scale ?? 1 };
  }
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t < t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const u = smoothstep((t - a.t) / (b.t - a.t || 1));
  const mixVec = (va, vb, fallback) => {
    const x = va ?? fallback;
    const y = vb ?? fallback;
    return [0, 1, 2].map((k) => lerp(x[k], y[k], u));
  };
  const fbPos = controller.position ?? [0, 0, 0];
  const fbRot = controller.rotationDeg ?? [0, 0, 0];
  return {
    ...clone(controller),
    position: mixVec(a.position, b.position, fbPos),
    rotationDeg: mixVec(a.rotationDeg, b.rotationDeg, fbRot).map((v) => wrapDeg(v)),
    scale: lerp(a.scale ?? controller.scale ?? 1, b.scale ?? controller.scale ?? 1, u),
  };
}
// Clip animation cho controller: track tren bone cua controller (module 31:
// controller.bone) — position + rotation theo keyframes, validateClip duoc.
export function buildControllerClip(controller, keyframes, opts = {}) {
  if (!controller || typeof controller !== 'object') throw new Error('buildControllerClip: can controller');
  if (!controller.bone) throw new Error('buildControllerClip: controller can bone (de gan track)');
  if (!Array.isArray(keyframes) || keyframes.length < 2) throw new Error('buildControllerClip: can >= 2 keyframes');
  const fps = opts.fps ?? 30;
  const keys = [...keyframes].sort((a, b) => a.t - b.t);
  const duration = keys[keys.length - 1].t;
  if (!(duration > 0)) throw new Error('buildControllerClip: keyframe cuoi phai co t > 0');
  const times = timesFor(duration, fps);
  const sampled = times.map((t) => animateController(controller, keys, t));
  const tracks = {
    [controller.bone]: {
      times,
      rotationsDeg: sampled.map((s) => s.rotationDeg.map((v) => +v.toFixed(4))),
      positions: sampled.map((s) => s.position.map((v) => +v.toFixed(5))),
    },
  };
  const clip = makeClip(opts.name || `Controller_${controller.bone}`, duration, fps, tracks, false);
  return { clip, bone: controller.bone, keyframes: keys.length, duration };
}
export function createLimitedController(shape, opts = {}) {
  const c = createControllerShape(shape, opts);
  return opts.limits ? setControllerLimits(c, opts.limits) : c;
}

// ===========================================================================
// D — CREATURE: builder clip rieng (1658, 1680, 1686, 1697, 1714, 1718, 1720)
// ===========================================================================
function hipYOf(profile) {
  const hips = (profile.bones || []).find((b) => b.name === 'hips');
  if (hips && Array.isArray(hips.pos)) return hips.pos[1];
  return (profile.proportions?.legRatio ?? 0.53) * (profile.heightM ?? 1.8);
}
function hasBone(profile, name) {
  return (profile.bones || []).some((b) => b.name === name);
}
function assertLoopClip(clip, maxErr = 2) {
  let max = 0;
  for (const tr of Object.values(clip.tracks)) {
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(b[k] - a[k]));
  }
  if (!(max < maxErr)) throw new Error(`${clip.name}: loop sai lech dau-cuoi ${max.toFixed(2)}° >= ${maxErr}°`);
  return max;
}
// 1658 Run Cycle Rig: chay that (khac Gallop): cap chan cheo (trot-run:
// FL+BR cung pha, FR+BL nguoc pha), cot song chi lac nhe (khong vong
// nhu Gallop), 2 nhip bob / chu ky + flight phase (hips bay len).
// Dung cho quadruped / dragon (legChains module 34).
export function buildCreatureRunClip(profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildCreatureRunClip: can profile');
  const fps = opts.fps ?? 30;
  const duration = opts.duration ?? 0.7;
  const times = timesFor(duration, fps);
  const hipY0 = hipYOf(profile);
  const chains = legChains(profile);
  if (chains.length === 0) throw new Error('buildCreatureRunClip: profile khong co chan (legChains rong)');
  // Pha cheo: cap FL+BR pha 0, FR+BL pha 0.5 (khac Gallop: truoc/sau lech 0.5).
  const diagPhase = (suffix) => {
    if (/^(FL|BR|FML|BMR)$/.test(suffix)) return 0;
    if (/^(FR|BL|FMR|BML)$/.test(suffix)) return 0.5;
    return suffix === 'L' ? 0 : 0.5;
  };
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 2 * Math.sin((TAU * t) / duration)],
      // Bob 2 nhip / chu ky + flight lift (len toi +0.08 m, hon Gallop 0.05).
      (t) => [0, hipY0 + 0.08 * ((1 - Math.cos(2 * (TAU * t) / duration)) / 2), 0],
    ),
  };
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [4 * Math.sin((TAU * t) / duration - 0.4), 0, 0]);
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [2 * Math.sin((TAU * t) / duration), 0, 0]);
  if (hasBone(profile, 'head')) tracks.head = track(times, (t) => [-2 * Math.sin((TAU * t) / duration), 0, 0]);
  chains.forEach((ch) => {
    const phase = diagPhase(ch.suffix);
    const p = (t) => (TAU * t) / duration - TAU * phase;
    tracks[ch.upper] = track(times, (t) => [-30 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, ch.lower)) tracks[ch.lower] = track(times, (t) => [15 + 25 * Math.sin(p(t) + 1.2), 0, 0]);
    if (hasBone(profile, ch.foot)) tracks[ch.foot] = track(times, (t) => [8 * Math.sin(p(t) + 0.6), 0, 0]);
  });
  for (const name of tailBones(profile)) {
    tracks[name] = track(times, (t) => [0, 6 * Math.sin((TAU * t) / duration - 0.5), 0]);
  }
  const clip = makeClip('Run', duration, fps, tracks, true);
  const loopErr = assertLoopClip(clip);
  return {
    clip, loopErrorDeg: +loopErr.toFixed(3),
    gait: 'diagonal-run', flightLiftM: 0.08, spineMaxDeg: 4,
    diagonalPairs: [['FL', 'BR'], ['FR', 'BL']],
  };
}
// 1680 Flying Animation Presets: bay that (khac Flap hover tai cho):
// tien thang +Z lien tuc, do cao hanh trinh, canh vo deu, chan thu vao.
export function buildFlyClip(profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildFlyClip: can profile');
  const fps = opts.fps ?? 30;
  const duration = opts.duration ?? 2.0;
  const speed = opts.speedMps ?? 1.5;
  const cruiseLiftM = opts.cruiseLiftM ?? 0.6;
  const flapFreqHz = opts.flapFreqHz ?? 1.5;
  const times = timesFor(duration, fps);
  const hipY0 = hipYOf(profile);
  const wings = wingChains(profile);
  if (wings.length === 0) throw new Error('buildFlyClip: profile khong co canh (wingChains rong)');
  const amp = profile.wing?.flapAmpDeg ?? 35;
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 0],
      // Tien +Z deu + do cao hanh trinh (khac Flap: dung yen).
      (t) => [0, hipY0 + cruiseLiftM + 0.08 * Math.sin(TAU * flapFreqHz * t), speed * t],
    ),
  };
  if (hasBone(profile, 'flightRoot')) tracks.flightRoot = track(times, () => [-10, 0, 0]);
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [2 * Math.sin(TAU * flapFreqHz * t), 0, 0]);
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [1 * Math.sin(TAU * flapFreqHz * t), 0, 0]);
  wings.forEach((w) => {
    const s = w.suffix === 'L' ? 1 : -1;
    const flap = (t) => amp * Math.sin(TAU * flapFreqHz * t);
    if (hasBone(profile, w.arm)) tracks[w.arm] = track(times, (t) => [0, 0, s * flap(t)]);
    if (hasBone(profile, w.fore)) tracks[w.fore] = track(times, (t) => [0, 0, s * (0.5 * flap(t) + 8 * Math.sin(TAU * flapFreqHz * t + 0.5))]);
    if (hasBone(profile, w.tip)) tracks[w.tip] = track(times, (t) => [0, 0, s * 0.3 * flap(t)]);
  });
  // Chan thu vao (khac Flap: chan buong).
  for (const ch of legChains(profile)) {
    tracks[ch.upper] = track(times, () => [25, 0, 0]);
    if (hasBone(profile, ch.lower)) tracks[ch.lower] = track(times, () => [60, 0, 0]);
  }
  for (const name of tailBones(profile)) {
    tracks[name] = track(times, (t) => [0, 8 * Math.sin(TAU * flapFreqHz * t - 0.6), 0]);
  }
  const clip = makeClip('Fly', duration, fps, tracks, false);
  return {
    clip,
    forwardDistanceM: +(speed * duration).toFixed(3),
    cruiseLiftM,
    flapCycles: +(flapFreqHz * duration).toFixed(2),
  };
}
// 1686 Curve-Based Deformation: ap spline IK len pose that.
// controlPoints: diem world; duong cong duoc DICH de moc vao goc chuoi
// (diem dau = vi tri world cua xuong dau chuoi). Tra {pose, points, maxErrorM}.
export function applySplineIkToPose(profile, pose, boneNames, controlPoints, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('applySplineIkToPose: can profile');
  if (!Array.isArray(boneNames) || boneNames.length === 0) throw new Error('applySplineIkToPose: can >= 1 xuong');
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) throw new Error('applySplineIkToPose: can >= 2 diem dieu khien');
  const lengths = chainLengths(profile, boneNames);
  const world = fkPoseWorld(profile, pose || {});
  const rootPos = world.get(boneNames[0])?.pos;
  if (!rootPos) throw new Error(`applySplineIkToPose: pose thieu xuong '${boneNames[0]}'`);
  // Dich duong cong: diem dau ve dung goc chuoi.
  const shift = vecSub(rootPos, controlPoints[0]);
  const shifted = controlPoints.map((p) => vecAdd(p, shift));
  const { points } = solveSplineIk(lengths, shifted, { samplesPerSegment: opts.samplesPerSegment ?? 20 });
  const applied = chainDirectionsToPose(profile, pose || {}, boneNames, points);
  return { pose: applied.pose, points, maxErrorM: applied.maxErrorM, shiftedControlPoints: shifted };
}
// Clip bien dang theo duong cong doi hinh theo thoi gian: curveKeys =
// [{t, points}] — noi suy tuyen tinh control points giua cac key.
export function buildCurveDeformClip(profile, boneNames, curveKeys, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildCurveDeformClip: can profile');
  if (!Array.isArray(curveKeys) || curveKeys.length < 2) throw new Error('buildCurveDeformClip: can >= 2 curve key');
  const fps = opts.fps ?? 30;
  const duration = curveKeys[curveKeys.length - 1].t;
  if (!(duration > 0)) throw new Error('buildCurveDeformClip: key cuoi phai co t > 0');
  const times = timesFor(duration, fps);
  const basePose = {};
  for (const b of profile.bones) basePose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  const tracks = {};
  for (const n of boneNames) tracks[n] = { times, rotationsDeg: [] };
  let maxErrorM = 0;
  for (const t of times) {
    // Noi suy control points giua 2 key ke.
    let ki = 0;
    while (ki < curveKeys.length - 2 && curveKeys[ki + 1].t < t) ki++;
    const a = curveKeys[ki];
    const b = curveKeys[ki + 1];
    const u = (t - a.t) / (b.t - a.t || 1);
    const pts = a.points.map((p, j) => [0, 1, 2].map((k) => lerp(p[k], b.points[j][k], u)));
    const applied = applySplineIkToPose(profile, basePose, boneNames, pts);
    maxErrorM = Math.max(maxErrorM, applied.maxErrorM);
    for (const n of boneNames) tracks[n].rotationsDeg.push([...(applied.pose[n]?.rotDeg || [0, 0, 0])]);
  }
  const clip = makeClip(opts.name || 'CurveDeform', duration, fps, tracks, false);
  return { clip, maxErrorM: +maxErrorM.toFixed(5), frames: times.length };
}
// 1697 Tentacle Grabbing: builder clip Grab rieng — xuong tua rua voi
// FABRIK (module 34) toi diem nam, cuon giu, tha ra. 3 xuong tua con lai vay nhe.
export function buildTentacleGrabClip(profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildTentacleGrabClip: can profile');
  const fps = opts.fps ?? 30;
  const duration = opts.duration ?? 1.6;
  const grabTarget = opts.target || [0.55, 0.35, 0.65];
  if (!isVec3(grabTarget)) throw new Error('buildTentacleGrabClip: target phai la [x,y,z]');
  const times = timesFor(duration, fps);
  const restPose = {};
  for (const b of profile.bones) restPose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  const chainIds = ['A', 'B', 'C', 'D'];
  const chains = {};
  for (const id of chainIds) {
    const names = [1, 2, 3, 4, 5, 6].map((i) => `tentacle_${id}_${i}`);
    if (!names.every((n) => hasBone(profile, n))) continue;
    chains[id] = { names, rest: chainRestPoints(profile, names), lengths: chainLengths(profile, names) };
  }
  if (!chains.A) throw new Error('buildTentacleGrabClip: profile khong co chuoi tentacle_A');
  const grabChain = opts.chain || 'A';
  const tracks = {};
  for (const id of Object.keys(chains)) for (const n of chains[id].names) tracks[n] = { times, rotationsDeg: [] };
  let tipAtGrab = null;
  let grabReached = false;
  let grabMaxErrorM = 0;
  times.forEach((t, fi) => {
    const pose = clone(restPose);
    // Pha: reach 0–0.6 (target di tu tip nghi toi diem nam), hold 0.6–1.1
    // (cuon: tip di vong quanh diem nam), release 1.1–1.6 (ve nghi).
    const reachU = smoothstep(clamp(t / 0.6, 0, 1));
    const holdU = t >= 0.6 && t <= 1.1 ? 1 : 0;
    const relU = t > 1.1 ? smoothstep(clamp((t - 1.1) / 0.5, 0, 1)) : 0;
    for (const [id, ch] of Object.entries(chains)) {
      let target;
      if (id === grabChain) {
        const restTip = ch.rest[ch.rest.length - 1];
        const orbit = holdU ? [0.05 * Math.sin(TAU * (t - 0.6) / 0.5), 0, 0.05 * Math.cos(TAU * (t - 0.6) / 0.5)] : [0, 0, 0];
        const grabPoint = vecAdd(grabTarget, orbit);
        target = [0, 1, 2].map((k) => lerp(restTip[k], grabPoint[k], reachU * (1 - relU)));
        if (t >= 0.6 && t <= 1.1) {
          // Cuon them: dich target vao trong 0.06 m de chuoi om vat.
          const toTarget = vecNorm(vecSub(grabTarget, ch.rest[0]));
          target = vecAdd(target, vecScale(toTarget, -0.06));
        }
      } else {
        // Vay nhe theo phase rieng.
        const sway = 0.08 * Math.sin(TAU * t / duration + chainIds.indexOf(id));
        target = vecAdd(ch.rest[ch.rest.length - 1], [sway, 0.03 * Math.sin(TAU * t / duration), 0]);
      }
      const solved = solveDynamicChain(ch.rest, target, ch.lengths, { iterations: 12, toleranceM: 0.001 });
      const applied = chainDirectionsToPose(profile, pose, ch.names, solved.points);
      grabMaxErrorM = Math.max(grabMaxErrorM, applied.maxErrorM);
      Object.assign(pose, applied.pose);
      if (id === grabChain && t >= 0.6 && t <= 1.1 && tipAtGrab === null) {
        const w = fkPoseWorld(profile, pose);
        const last = ch.names[ch.names.length - 1];
        const lastW = w.get(last);
        // TIP that: dau doan cuoi (joint cuoi + R * huong nghi * do dai),
        // khong phai vi tri joint cuoi (sai 1 doan xuong ~0.18 m).
        const lastBone = profile.bones.find((b) => b.name === last);
        const tipDir = vecNorm(lastBone.pos);
        tipAtGrab = vecAdd(lastW.pos, vecScale(
          quatRotateVec(lastW.quat, tipDir), ch.lengths[ch.lengths.length - 1]));
        grabReached = solved.reached;
      }
    }
    for (const [id, ch] of Object.entries(chains)) {
      for (const n of ch.names) tracks[n].rotationsDeg.push([...(pose[n]?.rotDeg || [0, 0, 0])]);
    }
    void fi;
  });
  const tipDistanceM = tipAtGrab ? +dist(tipAtGrab, grabTarget).toFixed(4) : null;
  const clip = makeClip('Grab', duration, fps, tracks, false);
  return {
    clip, target: [...grabTarget], grabChain,
    tipDistanceAtGrabM: tipDistanceM, grabReached,
    maxErrorM: +grabMaxErrorM.toFixed(5),
  };
}
// 1714 Robot Controller: object dieu khien tap trung cho robot — 1 cho
// dat goc khop (clamp theo bang joints cua profile), gear keo piston,
// mode preset, ap len pose. Khong phai tap ham roi rac.
export function createRobotController(profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('createRobotController: can profile robot');
  const joints = profile.joints || {};
  const state = {};
  for (const b of profile.bones) {
    const j = joints[b.name];
    state[b.name] = {
      type: j?.type || 'ball',
      axis: j?.axis || b.hingeAxis || 'z',
      minDeg: j?.minDeg ?? b.minDeg ?? -180,
      maxDeg: j?.maxDeg ?? b.maxDeg ?? 180,
      minM: j?.minM ?? null,
      maxM: j?.maxM ?? null,
      angleDeg: 0,
      offsetM: 0,
    };
  }
  // Coupling: gear quay -> piston truot (MotorSpin: piston y = 0.05*sin(gear)).
  const gearToPiston = (gearDeg) => 0.05 * Math.sin(gearDeg * D2R);
  const api = {
    kind: 'robot-controller',
    profileId: profile.id || 'robot',
    state,
    listJoints() { return Object.keys(state); },
    getJoint(name) {
      if (!state[name]) throw new Error(`robotController: khong co khop '${name}'`);
      return { ...state[name] };
    },
    setJoint(name, angleDeg) {
      if (!state[name]) throw new Error(`robotController: khong co khop '${name}'`);
      if (!isFiniteNum(angleDeg)) throw new Error('robotController.setJoint: angleDeg phai la so');
      const j = state[name];
      const clamped = clamp(angleDeg, j.minDeg, j.maxDeg);
      j.angleDeg = clamped;
      // Gear -> piston coupling (cung phia).
      const m = /^gear_([LR])$/.exec(name);
      if (m) {
        const piston = `piston_${m[1]}`;
        if (state[piston]) state[piston].offsetM = +gearToPiston(clamped).toFixed(5);
      }
      return { name, requestedDeg: angleDeg, appliedDeg: clamped, clamped: clamped !== angleDeg };
    },
    setSlider(name, offsetM) {
      if (!state[name]) throw new Error(`robotController: khong co khop '${name}'`);
      const j = state[name];
      if (j.type !== 'slider') throw new Error(`robotController.setSlider: '${name}' khong phai slider`);
      const clamped = clamp(offsetM, j.minM ?? -0.05, j.maxM ?? 0.05);
      j.offsetM = clamped;
      return { name, requestedM: offsetM, appliedM: clamped, clamped: clamped !== offsetM };
    },
    setMode(mode) {
      const presets = {
        idle: { upperLeg_L: 0, upperLeg_R: 0, lowerLeg_L: 5, lowerLeg_R: 5, upperArm_L: 0, upperArm_R: 0 },
        walk: { upperLeg_L: -20, upperLeg_R: 20, lowerLeg_L: 10, lowerLeg_R: 10, upperArm_L: 15, upperArm_R: -15 },
        run: { upperLeg_L: -35, upperLeg_R: 35, lowerLeg_L: 30, lowerLeg_R: 30, upperArm_L: 30, upperArm_R: -30 },
        spin: { gear_L: 360, gear_R: -360, upperArm_L: 0, upperArm_R: 0 },
      };
      if (!presets[mode]) throw new Error(`robotController.setMode: mode khong co '${mode}' (idle/walk/run/spin)`);
      const applied = {};
      for (const [name, deg] of Object.entries(presets[mode])) {
        if (state[name]) applied[name] = api.setJoint(name, deg).appliedDeg;
      }
      return { mode, applied };
    },
    applyToPose(pose) {
      const out = clone(pose || {});
      for (const [name, j] of Object.entries(state)) {
        if (!out[name]) continue;
        const axisIdx = { x: 0, y: 1, z: 2 }[j.axis] ?? 2;
        const cur = isVec3(out[name].rotDeg) ? [...out[name].rotDeg] : [0, 0, 0];
        cur[axisIdx] = j.angleDeg;
        out[name].rotDeg = cur;
        if (j.type === 'slider' && isVec3(out[name].pos)) {
          const pos = [...out[name].pos];
          pos[1] = (pos[1] || 0) + j.offsetM;
          out[name].pos = pos;
        }
        if (/^piston_[LR]$/.test(name) && isVec3(out[name].pos)) {
          const pos = [...out[name].pos];
          pos[1] = (pos[1] || 0) + j.offsetM;
          out[name].pos = pos;
        }
      }
      return out;
    },
    snapshot() {
      return Object.fromEntries(Object.entries(state).map(([n, j]) => [n, { angleDeg: j.angleDeg, offsetM: j.offsetM, type: j.type }]));
    },
  };
  if (opts.mode) api.setMode(opts.mode);
  return api;
}
// 1718 Suspension Rig: noi giam xoc vao spring sim that (module 36):
// hips ha xuong (so voi trung binh clip) -> lo xo nen lai, co tre pha.
export function simulateSuspension(clip, profile, opts = {}) {
  if (!clip || !clip.tracks?.hips) throw new Error('simulateSuspension: can clip co track hips');
  const fps = clip.fps ?? 30;
  const times = clip.tracks.hips.times;
  const n = times.length;
  const dt = n > 1 ? (times[n - 1] - times[0]) / (n - 1) : 1 / fps;
  const stiffness = opts.stiffness ?? 60;
  const damping = opts.damping ?? 8;
  const gain = opts.gain ?? 1;
  const hipY = clip.tracks.hips.positions
    ? clip.tracks.hips.positions.map((p) => p[1])
    : null;
  if (!hipY) throw new Error('simulateSuspension: track hips can positions (do cao Y)');
  const meanY = hipY.reduce((s, v) => s + v, 0) / hipY.length;
  const drop = hipY.map((y) => Math.max(0, meanY - y)); // chi nen khi ha
  const out = clone(clip);
  const report = { bones: [], maxCompressionMm: 0, correlation: null };
  const compressions = [];
  for (const side of ['L', 'R']) {
    const bone = `suspension_${side}`;
    if (!hasBone(profile, bone)) continue;
    let st = { x: 0, v: 0 };
    const series = [];
    for (let i = 0; i < n; i++) {
      const target = drop[i] * gain;
      st = springStep(st, target, stiffness, damping, dt);
      series.push(st.x);
      compressions.push({ drop: drop[i], compression: st.x });
    }
    out.tracks[bone] = {
      times: [...times],
      rotationsDeg: series.map((c) => [+(c * 120).toFixed(4), 0, 0]),
      positions: series.map((c) => [0, +(-c).toFixed(5), 0]),
    };
    report.bones.push(bone);
    report.maxCompressionMm = Math.max(report.maxCompressionMm, ...series.map((c) => c * 1000));
  }
  // Pearson r giua drop va compression (tre pha nho -> r cao).
  if (compressions.length > 2) {
    const xs = compressions.map((c) => c.drop);
    const ys = compressions.map((c) => c.compression);
    const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
    const my = ys.reduce((s, v) => s + v, 0) / ys.length;
    let num = 0, dx = 0, dy = 0;
    for (let i = 0; i < xs.length; i++) { num += (xs[i] - mx) * (ys[i] - my); dx += (xs[i] - mx) ** 2; dy += (ys[i] - my) ** 2; }
    report.correlation = dx > 0 && dy > 0 ? +(num / Math.sqrt(dx * dy)).toFixed(3) : 0;
  }
  report.maxCompressionMm = +report.maxCompressionMm.toFixed(2);
  return { clip: out, report };
}
// 1720 Robot Motion Presets — Run rieng (khac Walk dung chung):
// nhip gap doi, flight phase (hips bay len), gear quay 2 vong, piston manh.
export function buildRobotRunClip(profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildRobotRunClip: can profile robot');
  const fps = opts.fps ?? 30;
  const duration = opts.duration ?? 0.8;
  const times = timesFor(duration, fps);
  const hipY0 = hipYOf(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 3 * Math.sin(TAU * t / duration)],
      // Flight phase: len +0.06 m, 2 nhip / chu ky (Walk chi +0.012, 1 nhip).
      (t) => [0, hipY0 + 0.06 * ((1 - Math.cos(2 * (TAU * t) / duration)) / 2), 0],
    ),
  };
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [3 * Math.sin(TAU * t / duration), 0, 0]);
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [2 * Math.sin(TAU * t / duration), 0, 0]);
  for (const side of ['L', 'R']) {
    const phase = side === 'L' ? 0 : 0.5;
    const p = (t) => (TAU * t) / duration - TAU * phase;
    if (hasBone(profile, `upperLeg_${side}`)) tracks[`upperLeg_${side}`] = track(times, (t) => [-35 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, `lowerLeg_${side}`)) tracks[`lowerLeg_${side}`] = track(times, (t) => [25 + 30 * Math.sin(p(t) + 1.2), 0, 0]);
    if (hasBone(profile, `foot_${side}`)) tracks[`foot_${side}`] = track(times, (t) => [10 * Math.sin(p(t) + 0.6), 0, 0]);
    // Tay vung nguoc pha chan (pump), gear quay 2 vong / clip.
    if (hasBone(profile, `upperArm_${side}`)) tracks[`upperArm_${side}`] = track(times, (t) => [-25 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, `lowerArm_${side}`)) tracks[`lowerArm_${side}`] = track(times, (t) => [0, 0, -30 - 15 * Math.sin(p(t))]);
    if (hasBone(profile, `hand_${side}`)) tracks[`hand_${side}`] = track(times, (t) => [5 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, `gear_${side}`)) tracks[`gear_${side}`] = track(times, (t) => [0, 0, (720 * t) / duration]);
    if (hasBone(profile, `piston_${side}`)) {
      tracks[`piston_${side}`] = trackWithPos(times, () => [0, 0, 0], (t) => [0, 0.05 * Math.sin((TAU * t) / duration), 0]);
    }
    if (hasBone(profile, `wheel_${side}`)) tracks[`wheel_${side}`] = track(times, (t) => [(720 * t) / duration, 0, 0]);
  }
  const clip = makeClip('Run', duration, fps, tracks, false);
  // Gear/wheel xoay 720° khong loop theo Euler (tien le MotorSpin/SwordSpin)
  // nen clip la 1 lan; do loop-error chi tren track chan/tay (phai < 2°).
  let legLoopErr = 0;
  for (const [name, tr] of Object.entries(tracks)) {
    if (/^(gear|wheel)_/.test(name)) continue;
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) legLoopErr = Math.max(legLoopErr, Math.abs(b[k] - a[k]));
  }
  if (!(legLoopErr < 2)) throw new Error(`Run: loop chan/tay sai lech ${legLoopErr.toFixed(2)}° >= 2°`);
  return {
    clip, legLoopErrorDeg: +legLoopErr.toFixed(3),
    flightLiftM: 0.06, cadenceHz: +(1 / duration).toFixed(2), gearRevolutions: 2,
  };
}
// So sanh nhanh Walk vs Run (dung cho test phan biet): dem so chu ky
// cua 1 track theo so lan doi dau dao ham.
export function countSwingCycles(trackRot, axis = 0) {
  const vals = (trackRot.rotationsDeg || []).map((r) => r[axis]);
  let cycles = 0;
  let prevSign = 0;
  for (let i = 1; i < vals.length; i++) {
    const d = vals[i] - vals[i - 1];
    const sign = d > 1e-9 ? 1 : d < -1e-9 ? -1 : 0;
    if (sign !== 0 && prevSign !== 0 && sign !== prevSign) cycles++;
    if (sign !== 0) prevSign = sign;
  }
  return Math.round(cycles / 2);
}

// ===========================================================================
// D — WEAPON / PROP (1775, 1793)
// ===========================================================================
// 1775 Weapon Follow-Through: clip rieng sau don chem — vuot qua dich
// (overshoot) roi tat dan ve nghi (2 dinh giam dan). Khac Slash (chi chem)
// va Combo (3 don lien nhau): day la 1 don + hanh trinh vu khi sau don.
export function buildWeaponFollowThroughClip(profile, opts = {}) {
  if (!profile || !Array.isArray(profile.bones)) throw new Error('buildWeaponFollowThroughClip: can profile humanoid');
  const fps = opts.fps ?? 30;
  const duration = opts.duration ?? 1.0;
  const times = timesFor(duration, fps);
  const hipY0 = hipYOf(profile);
  const restShoulder = opts.restShoulderDeg ?? -20;
  const strikeShoulder = opts.strikeShoulderDeg ?? -70;
  const overshootShoulder = opts.overshootShoulderDeg ?? -95;
  const tracks = {
    hips: trackWithPos(times, () => [0, 0, 0], () => [0, hipY0, 0]),
  };
  if (hasBone(profile, 'chest')) {
    tracks.chest = track(times, (t) => [
      kf(t, [[0, 0], [0.3, -6], [0.45, 10], [0.6, 2], [1.0, 0]]),
      kf(t, [[0, 0], [0.3, 25], [0.45, -20], [0.6, -5], [1.0, 0]]),
      0,
    ]);
  }
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [0, kf(t, [[0, 0], [0.3, 10], [0.45, -8], [1.0, 0]]), 0]);
  // Tay phai: nghi -> chem (0.3) -> vuot qua (0.45) -> dao dong tat dan -> nghi.
  if (hasBone(profile, 'upperArm_R')) {
    tracks.upperArm_R = track(times, (t) => [
      kf(t, [[0, restShoulder], [0.3, strikeShoulder], [0.45, overshootShoulder], [0.6, -55], [0.75, -30], [1.0, restShoulder]]),
      0,
      kf(t, [[0, -10], [0.3, -55], [0.45, 20], [0.6, -5], [0.75, -12], [1.0, -10]]),
    ]);
  }
  if (hasBone(profile, 'lowerArm_R')) {
    tracks.lowerArm_R = track(times, (t) => [0, 0, kf(t, [[0, -20], [0.3, -95], [0.45, -10], [0.6, -35], [0.75, -25], [1.0, -20]])]);
  }
  if (hasBone(profile, 'hand_R')) {
    tracks.hand_R = track(times, (t) => [kf(t, [[0, 0], [0.45, 20], [0.6, 5], [1.0, 0]]), 0, 0]);
  }
  const clip = makeClip(opts.name || 'WeaponFollowThrough', duration, fps, tracks, false);
  // Do that: overshoot = dinh vuot - dinh chem; decay = dinh 2 / dinh 1.
  const shoulderTrack = tracks.upperArm_R?.rotationsDeg || [];
  const at = (frac) => shoulderTrack[Math.round(frac * (shoulderTrack.length - 1))]?.[0] ?? 0;
  const strikeVal = at(0.3);
  const overVal = at(0.45);
  const settle1 = at(0.6);
  const settle2 = at(0.75);
  const overshootDeg = Math.abs(overVal - strikeVal);
  const decayRatio = Math.abs(settle1 - restShoulder) > 1e-9
    ? Math.abs(settle2 - restShoulder) / Math.abs(settle1 - restShoulder) : 0;
  return {
    clip,
    strikeShoulderDeg: strikeVal, overshootShoulderDeg: overVal,
    overshootDeg: +overshootDeg.toFixed(2),
    decayRatio: +decayRatio.toFixed(3),
    endsAtRestDeg: +Math.abs(at(1.0) - restShoulder).toFixed(3),
  };
}
// 1793 Object Follow: solver follow dong that — follower chay theo leader
// bang lo xo-giam chan (module 36) + rang buoc day (khong vuot qua do dai
// day). Tra chuoi vi tri follower + do tre + do lech lon nhat.
// leaderPositions: [[x,y,z], ...] theo times; follower bat dau tai startPos.
export function solveObjectFollow(leaderPositions, times, opts = {}) {
  if (!Array.isArray(leaderPositions) || leaderPositions.length < 2) throw new Error('solveObjectFollow: can >= 2 vi tri leader');
  if (!Array.isArray(times) || times.length !== leaderPositions.length) throw new Error('solveObjectFollow: times phai cung do dai leaderPositions');
  const stiffness = opts.stiffness ?? 25;
  const damping = opts.damping ?? 3;
  const ropeLengthM = opts.ropeLengthM ?? null; // null = khong rang buoc day
  const offset = opts.offset || [0, 0, 0];
  if (!isVec3(offset)) throw new Error('solveObjectFollow: offset phai la [x,y,z]');
  const startPos = opts.startPos || vecAdd(leaderPositions[0], offset);
  if (!isVec3(startPos)) throw new Error('solveObjectFollow: startPos phai la [x,y,z]');
  const dt = times[1] - times[0];
  if (!(dt > 0)) throw new Error('solveObjectFollow: times phai tang dan');
  // 3 lo xo doc lap (x/y/z), dich = leader + offset.
  let sx = { x: startPos[0], v: 0 };
  let sy = { x: startPos[1], v: 0 };
  let sz = { x: startPos[2], v: 0 };
  const positions = [[...startPos]];
  let maxDistanceM = 0;
  let maxErrorM = 0;
  for (let i = 1; i < leaderPositions.length; i++) {
    const target = vecAdd(leaderPositions[i], offset);
    sx = springStep(sx, target[0], stiffness, damping, dt);
    sy = springStep(sy, target[1], stiffness, damping, dt);
    sz = springStep(sz, target[2], stiffness, damping, dt);
    let p = [sx.x, sy.x, sz.x];
    // Rang buoc day: follower khong xa leader qua ropeLengthM.
    if (ropeLengthM !== null) {
      const d = dist(p, leaderPositions[i]);
      if (d > ropeLengthM) {
        const dir = vecNorm(vecSub(p, leaderPositions[i]));
        p = vecAdd(leaderPositions[i], vecScale(dir, ropeLengthM));
        // Dong bo lai state lo xo ve vi tri da kep (khong tich luy loi).
        sx = { x: p[0], v: sx.v };
        sy = { x: p[1], v: sy.v };
        sz = { x: p[2], v: sz.v };
      }
    }
    positions.push(p);
    maxDistanceM = Math.max(maxDistanceM, dist(p, leaderPositions[i]));
    maxErrorM = Math.max(maxErrorM, dist(p, target));
  }
  // Tre pha: frame follower dat cuc dai dau tien sau khi leader doi huong.
  // Don gian hoa do duoc: frame ma follower bat dau di chuyen dang ke
  // (> 1 cm) sau frame leader bat dau di chuyen.
  const leaderStart = leaderPositions.findIndex((p, i) => i > 0 && dist(p, leaderPositions[0]) > 0.01);
  let followerStart = -1;
  if (leaderStart >= 0) {
    followerStart = positions.findIndex((p, i) => i > 0 && dist(p, positions[0]) > 0.01);
  }
  const lagFrames = leaderStart >= 0 && followerStart >= 0 ? followerStart - leaderStart : 0;
  // Settle: khoang cach cuoi toi dich (leader dung yen o cuoi).
  const settledErrorM = dist(positions[positions.length - 1], vecAdd(leaderPositions[leaderPositions.length - 1], offset));
  return {
    positions,
    lagFrames,
    maxDistanceM: +maxDistanceM.toFixed(4),
    maxErrorM: +maxErrorM.toFixed(4),
    settledErrorM: +settledErrorM.toFixed(4),
    frames: positions.length,
  };
}

// ===========================================================================
// D — SECONDARY: collision engine dung chung (1695, 1806, 1824) + hair/cloth
//   + spring gravity (1830) + jiggle collision (1840)
// ===========================================================================
// Mo ta 1 chuoi xuong phu de FK/va cham: {bones, rootParent, rootPos,
// segmentLengths, restDirs} — rootPos/restDirs tinh tu profile hoac rig.
// buildChainDescriptors tu tail (profile), hair (buildHairRig), cloth.
export function tailChainDescriptor(profile) {
  const tails = tailBones(profile);
  if (tails.length === 0) return null;
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const root = byName.get('tailRoot') || byName.get(tails[0]);
  const bones = root.name === 'tailRoot' ? ['tailRoot', ...tails] : [...tails];
  return {
    kind: 'tail', bones,
    rootParent: root.parent,
    segmentLengths: chainLengths(profile, bones),
  };
}
export function hairChainDescriptors(hairRig, opts = {}) {
  const headY = opts.headY ?? 0.11;
  const rootPos = hairRig.rootPos || [0, headY * 0.5, -0.05];
  const rootParent = hairRig.rootParent || 'head';
  return (hairRig.strands || []).map((strand) => ({
    kind: 'hair',
    bones: [...strand.bones],
    rootParent,
    rootPos: [...rootPos],
    restDir: [...strand.dir],
    segmentLengths: strand.bones.map(() => strand.segmentLengthM),
  }));
}
export function clothChainDescriptors(clothRig, opts = {}) {
  const attachBone = opts.attachBone || 'chest';
  const rootPos = opts.rootPos || [0, -0.05, -0.15];
  return (clothRig.chains || []).map((chain) => ({
    kind: 'cloth',
    bones: [...chain.bones],
    rootParent: attachBone,
    rootPos: [...rootPos],
    restDir: [0, -1, 0],
    segmentLengths: chain.bones.map(() => chain.segmentLengthM),
  }));
}
// Profile mo rong cho FK: profile goc + xuong ao cua cac chain (hair/cloth)
// voi parent/pos tu descriptor. Xuong ao co lengthM = segmentLengths.
export function extendedProfileWithChains(profile, descriptors) {
  const out = clone(profile);
  const existing = new Set(out.bones.map((b) => b.name));
  for (const d of descriptors || []) {
    if (!d || !Array.isArray(d.bones)) continue;
    d.bones.forEach((name, i) => {
      if (existing.has(name)) return;
      const parent = i === 0 ? (d.rootParent || null) : d.bones[i - 1];
      let pos;
      if (i === 0) pos = d.rootPos ? [...d.rootPos] : [0, 0, 0];
      else if (d.restDir) pos = vecScale(vecNorm(d.restDir), d.segmentLengths?.[i - 1] ?? 0.1);
      else pos = [0, -(d.segmentLengths?.[i - 1] ?? 0.1), 0];
      out.bones.push({
        name, parent, pos, rollDeg: 0, hingeAxis: null,
        minDeg: -180, maxDeg: 180, lengthM: d.segmentLengths?.[i] ?? 0.1, side: 'C',
      });
      existing.add(name);
    });
  }
  return out;
}
// Vi tri TIP (dau doan cuoi) cua 1 chain: joint cuoi + R * restDir * len.
// restDir: huong doan trong frame cuc bo xuong cuoi (descriptor.restDir
// neu co, khong thi normalize(pos cua chinh xuong cuoi) — cung quy uoc
// nhu chainDirectionsToPose / chainRestPoints).
function chainTipPosition(extProfile, descriptor, world) {
  const bones = descriptor.bones;
  const lastName = bones[bones.length - 1];
  const lastW = world.get(lastName);
  if (!lastW) return null;
  const byName = new Map(extProfile.bones.map((b) => [b.name, b]));
  const lastBone = byName.get(lastName);
  const restDir = descriptor.restDir ? vecNorm(descriptor.restDir) : vecNorm(lastBone.pos);
  const tipLen = descriptor.segmentLengths?.[bones.length - 1] ?? lastBone.lengthM ?? 0.1;
  return vecAdd(lastW.pos, vecScale(quatRotateVec(lastW.quat, restDir), tipLen));
}
// Do xam nhap lon nhat cua cac chain trong clip: sphere (depth = r - d)
// + floor (depth = floorY - y). Do ca KHOP va TIP cua moi chain.
// Tra {maxPenetrationM, worstBone, worstFrame}.
export function measureChainPenetration(clip, profile, descriptors, colliders = {}) {
  const spheres = colliders.spheres || [];
  const floorY = colliders.floorY ?? null;
  if ((!spheres.length) && floorY === null) return { maxPenetrationM: 0, worstBone: null, worstFrame: -1 };
  const ext = extendedProfileWithChains(profile, descriptors);
  const firstKey = Object.keys(clip.tracks || {})[0];
  if (!firstKey) return { maxPenetrationM: 0, worstBone: null, worstFrame: -1 };
  const n = clip.tracks[firstKey].times.length;
  let maxPen = 0;
  let worstBone = null;
  let worstFrame = -1;
  for (let f = 0; f < n; f++) {
    const pose = poseFromClipFrame(clip, f);
    const world = fkPoseWorld(ext, pose);
    for (const d of descriptors || []) {
      const points = [...(d.bones || []).map((name) => ({ name, pos: world.get(name)?.pos }))];
      const tip = chainTipPosition(ext, d, world);
      if (tip) points.push({ name: `${d.bones[d.bones.length - 1]}:tip`, pos: tip });
      for (const { name, pos } of points) {
        if (!pos) continue;
        for (const s of spheres) {
          const depth = s.radiusM - dist(pos, s.center);
          if (depth > maxPen) { maxPen = depth; worstBone = name; worstFrame = f; }
        }
        if (floorY !== null) {
          const depth = floorY - pos[1];
          if (depth > maxPen) { maxPen = depth; worstBone = name; worstFrame = f; }
        }
      }
    }
  }
  return { maxPenetrationM: +maxPen.toFixed(5), worstBone, worstFrame };
}
// Day 1 diem RA KHOI hinh cau dac (exclusion — xuong khong xuyen vat ran).
// KHAC clampToSphere cua module 36 (khep diem VAO TRONG hinh cau —
// containment, dung cho gioi han vung). Diem o dung tam -> day len +Y.
function pushOutOfSphere(point, center, radiusM) {
  const d = vecSub(point, center);
  const len = vecLen(d);
  if (len >= radiusM) return { point: [...point], clamped: false, excessM: 0 };
  const dir = len < 1e-9 ? [0, 1, 0] : vecScale(d, 1 / len);
  return {
    point: vecAdd(center, vecScale(dir, radiusM)),
    clamped: true,
    excessM: +(radiusM - len).toFixed(5),
  };
}
// Kep 1 diem ra khoi colliders (sphere dac -> mat cau ngoai, floor -> y >= floorY).
function clampPointToColliders(point, colliders) {
  let p = [...point];
  let clamped = false;
  for (const s of colliders.spheres || []) {
    const r = pushOutOfSphere(p, s.center, s.radiusM);
    if (r.clamped) { p = r.point; clamped = true; }
  }
  const floorY = colliders.floorY ?? null;
  if (floorY !== null && p[1] < floorY) { p[1] = floorY; clamped = true; }
  return { point: p, clamped };
}
// Huong doan GAN curDir nhat ma diem J = P + L*d thoa moi rang buoc:
//   - ngoai moi cau loai tru: |J - C| >= r (goc toi da phi0 giua d va
//     huong P->C, tu |J-C|^2 = L^2 + D^2 - 2LD cos phi);
//   - tren floor: J.y >= floorY (d.y >= (floorY - P.y)/L).
// Neu doan qua ngan de thoat (ke ca huong nguoc tam van cham, hoac
// thang dung cung khong toi san) thi giu nguyen d — khong sua duoc o
// cap nay, cap cha phai di chuyen truoc.
function feasibleSegmentDir(P, L, curDir, colliders) {
  let d = [...curDir];
  for (const s of colliders?.spheres || []) {
    const C = s.center; const r = s.radiusM;
    const D = dist(P, C);
    if (D < 1e-9) continue; // tam cau trung P: moi huong deu cach L
    const u = vecScale(vecSub(C, P), 1 / D);
    const cosPhi0 = (L * L + D * D - r * r) / (2 * L * D);
    if (cosPhi0 >= 1) continue; // du thang ve tam cung khong cham
    if (cosPhi0 <= -1) continue; // L + D <= r: khong huong nao thoat
    const phi0 = Math.acos(clamp(cosPhi0, -1, 1));
    const cosPhi = vecDot(d, u);
    if (cosPhi <= Math.cos(phi0)) continue; // da ngoai cau
    // Xoay d ra khoi u toi goc phi0, trong mat phang (u, d).
    let w = vecSub(d, vecScale(u, cosPhi));
    if (vecLen(w) < 1e-6) {
      // d // u (doi xung: tam cau nam tren duong chuoi): chon huong
      // ngang xac dinh de pha doi xung thay vi dung yen.
      const ref = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      w = vecNorm(vecCross(u, ref));
    } else {
      w = vecNorm(w);
    }
    d = vecNorm(vecAdd(vecScale(u, Math.cos(phi0)), vecScale(w, Math.sin(phi0))));
  }
  const floorY = colliders?.floorY;
  if (typeof floorY === 'number') {
    const k = (floorY - P[1]) / L; // d.y toi thieu de J.y >= floorY
    if (k > -1 && d[1] < k) {
      if (k < 1) {
        const h = Math.sqrt(Math.max(0, 1 - k * k));
        let hx = d[0]; let hz = d[2];
        const hl = Math.hypot(hx, hz);
        if (hl < 1e-6) { hx = 1; hz = 0; } else { hx /= hl; hz /= hl; }
        d = [hx * h, k, hz * h];
      }
      // k >= 1: thang dung cung khong toi san — khong sua duoc o cap nay.
    }
  }
  return d;
}
// CCD: sua goc cua xuong cha de doan cua no huong theo
// feasibleSegmentDir (huong gan nhat thoa rang buoc), roi TIP (dau
// doan cuoi) cung duoc xoay xuong cuoi theo cung luat.
// Ap cho tung frame: xu ly chuoi tu goc -> ngon, FK lai sau moi sua.
function correctChainFramePose(extProfile, pose, descriptor, colliders, maxPasses = 3) {
  let cur = clone(pose);
  const bones = descriptor.bones;
  const lastName = bones[bones.length - 1];
  const byName = new Map(extProfile.bones.map((b) => [b.name, b]));
  // Xoay 1 xuong (quat world) de doan cua no huong theo desiredDir.
  const rotateBoneToDir = (world, boneName, curDir, desiredDir) => {
    if (vecDot(curDir, desiredDir) > 0.999999) return false;
    const bone = byName.get(boneName);
    const w = world.get(boneName);
    if (!bone || !w) return false;
    const qDelta = alignQuat(curDir, desiredDir);
    const qWorldNew = quatMultiply(qDelta, w.quat);
    const parentName = bone.parent;
    const qGrand = parentName && world.has(parentName) ? world.get(parentName).quat : [0, 0, 0, 1];
    const qLocalNew = quatMultiply(quatConjugate(qGrand), qWorldNew);
    const eulerNew = quatToEulerDeg(quatNormalize(qLocalNew)).map((v) => +wrapDeg(v).toFixed(4));
    if (!cur[boneName]) cur[boneName] = { rotDeg: [0, 0, 0] };
    cur[boneName] = { ...cur[boneName], rotDeg: eulerNew };
    return true;
  };
  for (let pass = 0; pass < maxPasses; pass++) {
    let fixed = 0;
    let world = fkPoseWorld(extProfile, cur);
    // Xuong dau chuoi: vi tri do cha ngoai chuoi quyet dinh — khong sua.
    for (let i = 1; i < bones.length; i++) {
      const w = world.get(bones[i]);
      const pw = world.get(bones[i - 1]);
      if (!w || !pw) continue;
      const L = dist(w.pos, pw.pos);
      if (L < 1e-9) continue;
      const curDir = vecScale(vecSub(w.pos, pw.pos), 1 / L);
      const desiredDir = feasibleSegmentDir(pw.pos, L, curDir, colliders);
      if (rotateBoneToDir(world, bones[i - 1], curDir, desiredDir)) {
        fixed++;
        world = fkPoseWorld(extProfile, cur);
      }
    }
    // TIP: dau doan cuoi (khong phai joint) — xoay xuong cuoi.
    world = fkPoseWorld(extProfile, cur);
    const lastW = world.get(lastName);
    if (lastW) {
      const tipPos = chainTipPosition(extProfile, descriptor, world);
      if (tipPos) {
        const L = dist(tipPos, lastW.pos);
        if (L >= 1e-9) {
          const curDir = vecScale(vecSub(tipPos, lastW.pos), 1 / L);
          const desiredDir = feasibleSegmentDir(lastW.pos, L, curDir, colliders);
          if (rotateBoneToDir(world, lastName, curDir, desiredDir)) fixed++;
        }
      }
    }
    if (fixed === 0) break;
  }
  return cur;
}
// Ap va cham vao clip: tra clip moi + bao cao truoc/sau.
export function applyChainCollision(clip, profile, descriptors, colliders = {}, opts = {}) {
  if (!clip || !clip.tracks) throw new Error('applyChainCollision: can clip thuan');
  if (!Array.isArray(descriptors) || descriptors.length === 0) throw new Error('applyChainCollision: can >= 1 chain descriptor');
  const before = measureChainPenetration(clip, profile, descriptors, colliders);
  const ext = extendedProfileWithChains(profile, descriptors);
  const firstKey = Object.keys(clip.tracks)[0];
  const n = clip.tracks[firstKey].times.length;
  let out = clone(clip);
  let correctedFrames = 0;
  for (let f = 0; f < n; f++) {
    const pose = poseFromClipFrame(out, f);
    const fixed = correctChainFramePose(ext, pose, descriptors[0], colliders, opts.maxPasses ?? 3);
    // Cac descriptor con lai (nhieu chain): sua lan luot tren cung pose.
    let cur = fixed;
    for (let d = 1; d < descriptors.length; d++) {
      cur = correctChainFramePose(ext, cur, descriptors[d], colliders, opts.maxPasses ?? 3);
    }
    // Chi ghi lai khi co thay doi.
    let changed = false;
    for (const d of descriptors) {
      for (const name of d.bones) {
        const a = pose[name]?.rotDeg || [0, 0, 0];
        const b = cur[name]?.rotDeg || [0, 0, 0];
        if (a.some((v, i) => Math.abs(v - b[i]) > 1e-9)) { changed = true; break; }
      }
      if (changed) break;
    }
    if (changed) correctedFrames++;
    out = writePoseToClipFrame(out, cur, f);
  }
  const after = measureChainPenetration(out, profile, descriptors, colliders);
  return {
    clip: out,
    beforeM: before.maxPenetrationM,
    afterM: after.maxPenetrationM,
    correctedFrames,
    totalFrames: n,
    worstBone: before.worstBone,
    worstFrame: before.worstFrame,
  };
}

// ===========================================================================
// D — HAIR IK + WEIGHT + DEFORM (1799, 1808, 1809, 1825)
// ===========================================================================
// 1799 Hair IK: solver IK rieng cho 1 strand toc — FABRIK (module 34)
// toi target, tra joint positions + rotDeg cuc bo tung dot toc.
// hairRig tu buildHairRig (module 36); target: vi tri world tuyet doi.
// Can profile de lay vi tri world cua head (goc strand).
export function solveHairIK(hairRig, strandId, targetPos, opts = {}) {
  if (!hairRig || !Array.isArray(hairRig.strands)) throw new Error('solveHairIK: can hairRig tu buildHairRig');
  if (!isVec3(targetPos)) throw new Error('solveHairIK: targetPos phai la [x,y,z]');
  const profile = opts.profile;
  if (!profile || !Array.isArray(profile.bones)) throw new Error('solveHairIK: can opts.profile de tinh vi tri head');
  const strand = hairRig.strands.find((s) => s.id === strandId);
  if (!strand) throw new Error(`solveHairIK: khong co strand '${strandId}' (${hairRig.strands.map((s) => s.id).join(', ')})`);
  // Profile ao: head chain + strand (goc = head, offset = rootPos).
  const descriptors = hairChainDescriptors(hairRig, { headY: opts.headY });
  const desc = descriptors.find((d) => d.bones[0] === strand.bones[0]);
  const ext = extendedProfileWithChains(profile, [desc]);
  const restPose = {};
  for (const b of ext.bones) restPose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  const world = fkPoseWorld(ext, restPose);
  const rootPos = world.get(desc.bones[0])?.pos;
  if (!rootPos) throw new Error('solveHairIK: khong tinh duoc vi tri goc strand');
  // Diem nghi: goc strand + cac khop doc restDir.
  const restPoints = [rootPos];
  const dir = vecNorm(desc.restDir);
  let acc = [...rootPos];
  for (const len of desc.segmentLengths) {
    acc = vecAdd(acc, vecScale(dir, len));
    restPoints.push([...acc]);
  }
  // Pha doi xung FABRIK: diem nghi thang hang + target tren cung duong
  // thang -> forward/backward dao dong, khong gap duoc (target gan hon
  // tong do dai). Them cong nhe (2% do dai doan, sin) de FABRIK gap chuoi.
  const perp = (() => {
    const ref = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const c = vecCross(dir, ref);
    return vecLen(c) > 1e-6 ? vecNorm(c) : [1, 0, 0];
  })();
  const seedPoints = restPoints.map((p, i) => {
    if (i === 0 || i === restPoints.length - 1) return [...p];
    const k = 0.02 * Math.sin((Math.PI * i) / (restPoints.length - 1));
    return vecAdd(p, vecScale(perp, k));
  });
  const solved = solveDynamicChain(seedPoints, targetPos, desc.segmentLengths, {
    iterations: opts.iterations ?? 20, toleranceM: opts.toleranceM ?? 0.001,
  });
  // Doi diem FABRIK thanh rotDeg: chuoi ao [hairRoot, hair_s_1, ...] —
  // hairRoot la goc co dinh (khong xoay), cac dot toc xoay theo.
  // Dung chainDirectionsToPose voi boneNames = strand.bones + tip gia:
  // can 1 xuong "tip" ao? Thay vao do: tinh truc tiep — moi dot i xoay
  // de huong toi diem ke tiep (FABRIK points), dung quat world tich luy.
  const rotationsDeg = {};
  let qParentWorld = world.get('head')?.quat || [0, 0, 0, 1];
  // Quat world cua hairRoot = quat head (root khong xoay rieng).
  let qChainWorld = qParentWorld;
  const boneWorld = new Map();
  boneWorld.set(desc.bones[0], { pos: restPoints[0], quat: qChainWorld });
  for (let i = 0; i < strand.bones.length; i++) {
    const name = strand.bones[i];
    const jointPos = solved.points[i];
    const nextPos = solved.points[i + 1];
    const desiredDir = vecNorm(vecSub(nextPos, jointPos));
    const restDirLocal = dir; // moi dot nghi cung huong restDir (frame hairRoot)
    const curDir = quatRotateVec(qChainWorld, restDirLocal);
    const qDelta = alignQuat(curDir, desiredDir);
    const qWorldNew = quatMultiply(qDelta, qChainWorld);
    // Local so voi cha: dot dau so voi hairRoot, cac dot sau so voi dot truoc.
    const qParent = i === 0 ? qParentWorld : boneWorld.get(strand.bones[i - 1]).quat;
    const qLocal = quatMultiply(quatConjugate(qParent), qWorldNew);
    rotationsDeg[name] = quatToEulerDeg(quatNormalize(qLocal)).map((v) => +wrapDeg(v).toFixed(4));
    boneWorld.set(name, { pos: jointPos, quat: qWorldNew });
    qChainWorld = qWorldNew;
  }
  // Do lai: tip = diem cuoi FABRIK; maxError = |tip giai - target|.
  const tipDistanceM = +dist(solved.points[solved.points.length - 1], targetPos).toFixed(5);
  return {
    strand: strandId,
    points: solved.points,
    reached: solved.reached,
    iterations: solved.iterations,
    maxErrorM: tipDistanceM,
    tipDistanceM,
    rotationsDeg,
    pose: Object.fromEntries(Object.entries(rotationsDeg).map(([n, r]) => [n, { rotDeg: r }])),
  };
}
// --- Mesh toc/vai sinh + skin weight that (module 28) ---
// Khoang cach diem - doan (head->tail), dung cho weight theo khoang cach.
function distPointSegment(p, a, b) {
  const ab = vecSub(b, a);
  const l2 = vecDot(ab, ab);
  if (l2 < 1e-12) return dist(p, a);
  const t = clamp(vecDot(vecSub(p, a), ab) / l2, 0, 1);
  return dist(p, vecAdd(a, vecScale(ab, t)));
}
// 1808 (toc) / 1825 (vai): paint weight that tren mesh {positions} theo
// khoang cach toi tung doan xuong (boneSegments {bone:{head,tail}}).
// Giu toi da 4 anh huong / dinh, chuan hoa tong = 1 (module 28).
export function paintWeightsBySegments(mesh, boneSegments, opts = {}) {
  if (!mesh || !Array.isArray(mesh.positions) || mesh.positions.length === 0) throw new Error('paintWeightsBySegments: can mesh {positions} khong rong');
  if (!boneSegments || typeof boneSegments !== 'object' || Object.keys(boneSegments).length === 0) throw new Error('paintWeightsBySegments: can boneSegments {bone:{head,tail}}');
  const maxDistM = opts.maxDistM ?? 0.06;
  const maxInfluences = opts.maxInfluences ?? 4;
  const falloffPow = opts.falloffPow ?? 2;
  const bonePositions = {};
  for (const [bone, seg] of Object.entries(boneSegments)) bonePositions[bone] = [...seg.head];
  const weights = {};
  mesh.positions.forEach((p, vi) => {
    const scored = [];
    for (const [bone, seg] of Object.entries(boneSegments)) {
      const d = distPointSegment(p, seg.head, seg.tail);
      if (d > maxDistM) continue;
      scored.push({ bone, w: (1 - d / maxDistM) ** falloffPow });
    }
    scored.sort((a, b) => b.w - a.w);
    const kept = scored.slice(0, maxInfluences);
    if (kept.length === 0) return; // dinh qua xa: khong weight (ghi ro o report)
    const sum = kept.reduce((s, e) => s + e.w, 0);
    weights[String(vi)] = Object.fromEntries(kept.map((e) => [e.bone, +(e.w / sum).toFixed(6)]));
  });
  const data = createWeightData(mesh.positions, bonePositions, { boneSegments: clone(boneSegments), weights });
  normalizeWeights(data, { mode: 'all' });
  const unweighted = mesh.positions.length - Object.keys(weights).length;
  return { data, weightedVertices: Object.keys(weights).length, unweightedVertices: unweighted, totalVertices: mesh.positions.length };
}
// Sinh mesh ong (tube) quanh 1 strand toc: vong tron 6 dinh / khop.
export function generateHairStrandMesh(hairRig, strandId, opts = {}) {
  if (!hairRig || !Array.isArray(hairRig.strands)) throw new Error('generateHairStrandMesh: can hairRig tu buildHairRig');
  const strand = hairRig.strands.find((s) => s.id === strandId);
  if (!strand) throw new Error(`generateHairStrandMesh: khong co strand '${strandId}'`);
  const radialSegments = opts.radialSegments ?? 6;
  const radiusM = opts.radiusM ?? 0.008;
  const headWorld = opts.headWorldPos || [0, 1.56, 0];
  const rootPos = vecAdd(headWorld, hairRig.rootPos || [0, 0.055, -0.05]);
  const dir = vecNorm(strand.dir);
  // Truc phu vuong goc voi dir de dat vong tron.
  const ref = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = vecNorm(vecCross(dir, ref));
  const v = vecCross(dir, u);
  const positions = [];
  const joints = [rootPos];
  let acc = [...rootPos];
  for (const len of strand.bones.map(() => strand.segmentLengthM)) {
    acc = vecAdd(acc, vecScale(dir, len));
    joints.push([...acc]);
  }
  const boneSegments = {};
  strand.bones.forEach((name, i) => {
    boneSegments[name] = { head: [...joints[i]], tail: [...joints[i + 1]] };
  });
  joints.forEach((c) => {
    for (let k = 0; k < radialSegments; k++) {
      const a = (TAU * k) / radialSegments;
      const off = vecAdd(vecScale(u, Math.cos(a) * radiusM), vecScale(v, Math.sin(a) * radiusM));
      positions.push(vecAdd(c, off));
    }
  });
  return { positions, joints, boneSegments, strand: strandId, bones: [...strand.bones], radialSegments, radiusM };
}
export function paintHairWeights(mesh, hairRig, strandId, opts = {}) {
  const painted = paintWeightsBySegments(mesh, mesh.boneSegments, opts);
  return { ...painted, strand: strandId, kind: 'hair' };
}
// 1809 Hair Deformation: bien dang mesh that bang Linear Blend Skinning:
// pos' = Σ w_i * (R_i * R_rest_i^-1 * (pos - headRest_i) + headPose_i).
// boneWorld: Map name -> {pos, quat} o pose hien tai; boneRest: Map tuong tu o nghi.
export function deformHairMesh(mesh, weightData, boneWorld, boneRest) {
  if (!mesh || !Array.isArray(mesh.positions)) throw new Error('deformHairMesh: can mesh {positions}');
  if (!weightData || !weightData.weights) throw new Error('deformHairMesh: can weightData module 28');
  const deformed = mesh.positions.map((p, vi) => {
    const w = weightData.weights[String(vi)];
    if (!w || Object.keys(w).length === 0) return [...p];
    let acc = [0, 0, 0];
    let wsum = 0;
    for (const [bone, weight] of Object.entries(w)) {
      const bw = boneWorld.get?.(bone) || boneWorld[bone];
      const br = boneRest.get?.(bone) || boneRest[bone];
      if (!bw || !br) continue;
      // pos trong frame cuc bo nghi: R_rest^-1 * (p - headRest).
      const local = quatRotateVec(quatConjugate(br.quat), vecSub(p, br.pos));
      const moved = vecAdd(quatRotateVec(bw.quat, local), bw.pos);
      acc = vecAdd(acc, vecScale(moved, weight));
      wsum += weight;
    }
    if (wsum <= 0) return [...p];
    return acc.map((v) => +v.toFixed(6));
  });
  let maxDisplacementM = 0;
  deformed.forEach((p, i) => { maxDisplacementM = Math.max(maxDisplacementM, dist(p, mesh.positions[i])); });
  return { positions: deformed, maxDisplacementM: +maxDisplacementM.toFixed(5) };
}
// End-to-end: mesh strand + weight + pose (rotDeg cac dot toc) -> mesh da bien dang.
// pose: {boneName: {rotDeg}} — FK qua profile ao (head + strand).
export function skinnedHairMesh(hairRig, strandId, pose, opts = {}) {
  const profile = opts.profile;
  if (!profile || !Array.isArray(profile.bones)) throw new Error('skinnedHairMesh: can opts.profile de tinh FK head');
  const mesh = generateHairStrandMesh(hairRig, strandId, opts);
  const painted = paintHairWeights(mesh, hairRig, strandId, opts);
  const descriptors = hairChainDescriptors(hairRig, { headY: opts.headY });
  const desc = descriptors.find((d) => d.bones[0] === mesh.bones[0]);
  const ext = extendedProfileWithChains(profile, [desc]);
  const restPose = {};
  for (const b of ext.bones) restPose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  const boneRest = fkPoseWorld(ext, restPose);
  const fullPose = { ...restPose, ...clone(pose || {}) };
  const boneWorld = fkPoseWorld(ext, fullPose);
  const deformed = deformHairMesh(mesh, painted.data, boneWorld, boneRest);
  return { mesh, weightData: painted.data, deformed: deformed.positions, maxDisplacementM: deformed.maxDisplacementM, weightedVertices: painted.weightedVertices };
}
// 1825 Cloth Weight System: mesh luoi + weight that cho 1 chain vai.
export function generateClothMesh(clothRig, chainId, opts = {}) {
  if (!clothRig || !Array.isArray(clothRig.chains)) throw new Error('generateClothMesh: can clothRig tu buildClothRig');
  const chain = clothRig.chains.find((c) => c.id === chainId);
  if (!chain) throw new Error(`generateClothMesh: khong co chain '${chainId}'`);
  const attachWorld = opts.attachWorldPos || [0, 1.29, 0];
  const acrossM = opts.acrossM ?? 0.12;
  const rootPos = vecAdd(attachWorld, opts.rootOffset || [0, -0.05, -0.15]);
  const positions = [];
  const joints = [];
  let acc = [...rootPos];
  joints.push([...acc]);
  for (let i = 0; i < chain.bones.length; i++) {
    acc = vecAdd(acc, [0, -chain.segmentLengthM, 0]);
    joints.push([...acc]);
  }
  const boneSegments = {};
  chain.bones.forEach((name, i) => {
    boneSegments[name] = { head: [...joints[i]], tail: [...joints[i + 1]] };
  });
  // Luoi: 3 cot (trai/giua/phai) x (segments+1) hang.
  for (let i = 0; i < joints.length; i++) {
    for (const dx of [-acrossM, 0, acrossM]) {
      positions.push([joints[i][0] + dx, joints[i][1], joints[i][2]]);
    }
  }
  return { positions, joints, boneSegments, chain: chainId, bones: [...chain.bones], acrossM };
}
export function paintClothWeights(mesh, clothRig, chainId, opts = {}) {
  const painted = paintWeightsBySegments(mesh, mesh.boneSegments, opts);
  return { ...painted, chain: chainId, kind: 'cloth' };
}

// ===========================================================================
// D — SPRING GRAVITY (1830) + JIGGLE COLLISION (1840)
// ===========================================================================
// 1830: tich phan lo xo CO trong luc: a = -k(x-target) - c*v - g
// (x duong huong len). Can bang moi: x_eq = target - g/k (do duoc).
export function springStepGravity(state, target, stiffness, damping, dt, gravity = 9.81) {
  if (!(dt > 0)) throw new Error('springStepGravity: dt phai > 0');
  if (!(stiffness >= 0)) throw new Error('springStepGravity: stiffness phai >= 0');
  if (!(damping >= 0)) throw new Error('springStepGravity: damping phai >= 0');
  const a = -stiffness * (state.x - target) - damping * state.v - gravity;
  const v = state.v + a * dt;
  const x = state.x + v * dt;
  return { x, v };
}
export function simulateSpring1DWithGravity({ x0 = 0, v0 = 0, target = 0, stiffness = 25, damping = 3, gravity = 9.81, dt = 1 / 60, steps = 300 } = {}) {
  if (!(steps >= 2)) throw new Error('simulateSpring1DWithGravity: steps phai >= 2');
  let state = { x: x0, v: v0 };
  const values = [state.x];
  for (let i = 1; i <= steps; i++) {
    state = springStepGravity(state, target, stiffness, damping, dt, gravity);
    values.push(state.x);
  }
  const equilibriumM = target - gravity / stiffness;
  return {
    values, finalState: state,
    equilibriumM: +equilibriumM.toFixed(5),
    finalErrorM: +(state.x - equilibriumM).toFixed(5),
    settled: Math.abs(state.x - equilibriumM) < 0.01,
  };
}
// Ap trong luc len clip secondary: moi xuong phu (tail/hair/cloth) rủ
// xuong them 1 goc ti le voi g/k va khoang cach tu goc (cantilever sag):
// sag_i = g * segLen * (i+1) * gain / stiffness (rad -> do, kep 45°).
export function applySecondaryGravity(clip, profile, opts = {}) {
  if (!clip || !clip.tracks) throw new Error('applySecondaryGravity: can clip thuan');
  const gravity = opts.gravity ?? 9.81;
  const stiffness = opts.stiffness ?? 25;
  const gain = opts.gain ?? 1;
  const segLen = opts.segmentLengthM ?? 0.1;
  const chains = opts.chains || {};
  const out = clone(clip);
  const report = { bones: [], maxSagDeg: 0, tipSagDeg: 0, rootSagDeg: 0 };
  const applyToChain = (boneNames) => {
    boneNames.forEach((name, i) => {
      const tr = out.tracks[name];
      if (!tr) return;
      const sagRad = (gravity * segLen * (i + 1) * gain) / stiffness;
      const sagDeg = Math.min(sagRad * R2D, 45);
      tr.rotationsDeg = tr.rotationsDeg.map((r) => [+(r[0] - sagDeg).toFixed(4), r[1], r[2]]);
      report.bones.push(name);
      report.maxSagDeg = Math.max(report.maxSagDeg, sagDeg);
      if (report.bones.length === 1) report.rootSagDeg = sagDeg;
      report.tipSagDeg = sagDeg;
    });
  };
  // Tail: 1 chuoi duy nhat de tip ru nhieu hon goc (i tang dan).
  const tailNames = tailBones(profile).filter((n) => out.tracks[n]);
  if (tailNames.length) applyToChain(tailNames);
  // Hair/cloth: ap theo chuoi (tip ru nhieu hon goc).
  for (const chain of [...(chains.hair || []), ...(chains.cloth || [])]) applyToChain(chain);
  report.maxSagDeg = +report.maxSagDeg.toFixed(3);
  report.tipSagDeg = +report.tipSagDeg.toFixed(3);
  report.rootSagDeg = +report.rootSagDeg.toFixed(3);
  return { clip: out, report, gravity, stiffness };
}
// 1840 Jiggle Collision: jiggle offset (module 36) + kep khoi colliders.
// Tra offset vector (m) da kep + bao cao xam nhap truoc/sau.
export function jiggleOffsetClamped(t, restPos, colliders = {}, opts = {}) {
  if (!isVec3(restPos)) throw new Error('jiggleOffsetClamped: restPos phai la [x,y,z]');
  const direction = vecNorm(opts.direction || [0, 1, 0]);
  const strengthM = opts.strengthM ?? 0.05;
  const base = jiggleOffset(t, { strength: strengthM, frequency: opts.frequency ?? 3, damping: opts.damping ?? 2 });
  const rawOffset = vecScale(direction, base);
  const candidate = vecAdd(restPos, rawOffset);
  const { point, clamped } = clampPointToColliders(candidate, colliders);
  const offset = vecSub(point, restPos);
  // Xam nhap truoc = do sau cua candidate trong colliders.
  let penBefore = 0;
  for (const s of colliders.spheres || []) penBefore = Math.max(penBefore, s.radiusM - dist(candidate, s.center));
  if (colliders.floorY !== null && colliders.floorY !== undefined) penBefore = Math.max(penBefore, colliders.floorY - candidate[1]);
  let penAfter = 0;
  for (const s of colliders.spheres || []) penAfter = Math.max(penAfter, s.radiusM - dist(point, s.center));
  if (colliders.floorY !== null && colliders.floorY !== undefined) penAfter = Math.max(penAfter, colliders.floorY - point[1]);
  return {
    offset: offset.map((v) => +v.toFixed(5)),
    rawOffset: rawOffset.map((v) => +v.toFixed(5)),
    clamped,
    penetrationBeforeM: +Math.max(0, penBefore).toFixed(5),
    penetrationAfterM: +Math.max(0, penAfter).toFixed(5),
  };
}
// Ap jiggle co va cham len 1 xuong trong clip: cong jiggle rotation vao
// track xuong, roi chay collision pass (CCD) de kep xuong CON (dau chi —
// vi tri cua no moi bi xoay cua xuong cha lam dich chuyen) ra khoi colliders.
// Neu xuong khong co con trong profile thi chi jiggle, khong kep duoc.
export function applyJiggleCollision(clip, profile, bone, opts = {}) {
  if (!clip || !clip.tracks?.[bone]) throw new Error(`applyJiggleCollision: clip thieu track '${bone}'`);
  const colliders = opts.colliders || {};
  const axisIdx = opts.axisIdx ?? 0;
  const strengthDeg = opts.strengthDeg ?? 10;
  const frequency = opts.frequency ?? 3;
  const damping = opts.damping ?? 2;
  const times = clip.tracks[bone].times;
  const child = (profile.bones || []).find((b) => b.parent === bone)?.name || null;
  const measureBone = child || bone;
  const measureDesc = [{ kind: 'single', bones: [measureBone], rootParent: null }];
  const before = measureChainPenetration(clip, profile, measureDesc, colliders);
  // Buoc 1: cong jiggle vao track (do, theo thoi gian).
  const jiggled = clone(clip);
  jiggled.tracks[bone].rotationsDeg = times.map((t, i) => {
    const r = [...jiggled.tracks[bone].rotationsDeg[i]];
    r[axisIdx] = r[axisIdx] + jiggleOffset(t, { strength: strengthDeg, frequency, damping });
    return r.map((v) => +v.toFixed(4));
  });
  const afterJiggle = measureChainPenetration(jiggled, profile, measureDesc, colliders);
  // Buoc 2: collision pass — sua xuong cha (chinh `bone`) de kep con.
  let out = jiggled;
  let correctedFrames = 0;
  if (child) {
    const res = applyChainCollision(jiggled, profile, [{ kind: 'single', bones: [bone, child] }], colliders, {});
    out = res.clip;
    correctedFrames = res.correctedFrames;
  }
  const after = measureChainPenetration(out, profile, measureDesc, colliders);
  return {
    clip: out,
    bone, childBone: child,
    jigglePeakDeg: strengthDeg,
    penetrationBeforeJiggleM: before.maxPenetrationM,
    penetrationAfterJiggleM: afterJiggle.maxPenetrationM,
    penetrationAfterM: after.maxPenetrationM,
    correctedFrames,
  };
}

// ===========================================================================
// TONG HOP: danh sach flip 2.3 cua module 66 (dung cho docs + panel)
// ===========================================================================
export const CDG23_FLIPS_66 = [
  { id: 780, name: 'Spine Volume Preservation', fn: 'applySpineVolumePreservation' },
  { id: 803, name: 'Shoulder Deformation', fn: 'applyShoulderDeformation' },
  { id: 804, name: 'Shoulder Weight Correction', fn: 'correctShoulderWeights' },
  { id: 807, name: 'Clavicle IK', fn: 'solveClavicleIK' },
  { id: 826, name: 'Biceps Deformation', fn: 'applyBicepsDeformation' },
  { id: 827, name: 'Triceps Deformation', fn: 'applyTricepsDeformation' },
  { id: 828, name: 'Elbow Volume Preservation', fn: 'applyElbowVolumePreservation' },
  { id: 853, name: 'Knee Volume Correction', fn: 'applyKneeVolumeCorrection' },
  { id: 889, name: 'Palm Bone', fn: 'addPalmBones' },
  { id: 1037, name: 'Iris Control', fn: 'addIrisBones/irisControl' },
  { id: 1063, name: 'Phoneme Animation', fn: 'buildPhonemeClip' },
  { id: 1064, name: 'Viseme Animation', fn: 'buildVisemeAnimationClip' },
  { id: 1154, name: 'Controller Transform Limits', fn: 'setControllerLimits/applyControllerLimits' },
  { id: 1155, name: 'Controller Animation', fn: 'animateController/buildControllerClip' },
  { id: 1658, name: 'Run Cycle Rig', fn: 'buildCreatureRunClip' },
  { id: 1680, name: 'Flying Animation Presets', fn: 'buildFlyClip' },
  { id: 1686, name: 'Curve-Based Deformation', fn: 'applySplineIkToPose/buildCurveDeformClip' },
  { id: 1695, name: 'Tail Collision', fn: 'applyChainCollision (tail)' },
  { id: 1697, name: 'Tentacle Grabbing', fn: 'buildTentacleGrabClip' },
  { id: 1714, name: 'Robot Controller', fn: 'createRobotController' },
  { id: 1718, name: 'Suspension Rig', fn: 'simulateSuspension' },
  { id: 1720, name: 'Robot Motion Presets', fn: 'buildRobotRunClip' },
  { id: 1775, name: 'Weapon Follow-Through', fn: 'buildWeaponFollowThroughClip' },
  { id: 1793, name: 'Object Follow', fn: 'solveObjectFollow' },
  { id: 1799, name: 'Hair IK', fn: 'solveHairIK' },
  { id: 1806, name: 'Hair Collision', fn: 'applyChainCollision (hair)' },
  { id: 1808, name: 'Hair Weight Paint', fn: 'generateHairStrandMesh/paintHairWeights' },
  { id: 1809, name: 'Hair Deformation', fn: 'deformHairMesh/skinnedHairMesh' },
  { id: 1824, name: 'Cloth Collision', fn: 'applyChainCollision (cloth)' },
  { id: 1825, name: 'Cloth Weight System', fn: 'generateClothMesh/paintClothWeights' },
  { id: 1830, name: 'Spring Gravity', fn: 'springStepGravity/applySecondaryGravity' },
  { id: 1840, name: 'Jiggle Collision', fn: 'jiggleOffsetClamped/applyJiggleCollision' },
];
// Re-export huu ich cho UI (module 67 dung truc tiep, khong import lai 36/34).
export { simulateSecondaryMotion, buildHairRig, buildClothRig };
