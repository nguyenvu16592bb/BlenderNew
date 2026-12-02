// 78-ikfk-match.js — RIGA 2.4 IK/FK MO RONG (nhom IK/FK, ngoai 2.060 muc)
// Lam gi: blend IK/FK theo TUNG KHOP (khong chi toan chuoi), snap IK->FK
//   va FK->IK do sai so theo tung xuong (do + mm, muc tieu < 0,01 do nhu
//   module 10/68), auto-switch theo nguong khoang cach target (mo rong
//   module 68 — chi them ham moi, KHONG doi chu ky/hanh vi cu cua 68).
// Khac gi voi cai da co:
//   - 10 blendIkFk: blend toan pose theo 1 he so t duy nhat.
//   - 41 ikFkBlendPerLimb: blend theo tung CHI (limb), chua xuong tung KHOP.
//   - 68 switchModeAuto: switch toan bo chain cung luc, khong co nguong
//     khoang cach, khong co hysteresis, khong do sai so theo tung xuong.
//   - Module nay: weights {bone: t} rieng tung khop; snap do per-bone;
//     auto-switch dua tren khoang cach effector->target voi 2 nguong
//     (enter/exit) chong flap.
// Import tu 68: computeFkWorld, normalizeChainSpec, snapIkToFk, snapFkToIk,
//   poseDirectionDeviationDeg, poseEndErrorMm, createIkState.
// Don vi met, do, mm khi ghi ro. ES module, khong DOM, khong three.

import {
  computeFkWorld, snapIkToFk, snapFkToIk,
  poseDirectionDeviationDeg, poseEndErrorMm, createIkState,
} from './68-ikfk-global.js';

function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function lerpAngleDeg(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function checkProfile(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('ikfk-match-78: can profile co bones[] khac rong');
  }
  return profile;
}
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]); return l < 1e-12 ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l]; }
function angleDeg(a, b) {
  const la = Math.hypot(...a), lb = Math.hypot(...b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb), -1, 1)) * 180 / Math.PI;
}
function checkWeights(weights, bones) {
  if (!weights || typeof weights !== 'object') throw new Error('ikfk-match-78: weights phai la object {bone: t}');
  for (const [bone, t] of Object.entries(weights)) {
    if (!Number.isFinite(t) || t < 0 || t > 1) throw new Error(`ikfk-match-78: weights[${bone}] phai trong [0,1], nhan ${t}`);
    if (bones && !bones.includes(bone)) throw new Error(`ikfk-match-78: weights co xuong ${bone} khong co trong pose`);
  }
}

// ===========================================================================
// 1. BLEND THEO TUNG KHOP
// ===========================================================================
/**
 * blendIkFkPerJoint(fkPose, ikPose, weights) — blend 2 pose theo tung khop.
 * weights: {bone: t} — t=0 giu FK, t=1 lay IK; xuong khong co trong weights
 * giu FK (t=0). rotDeg lerp wrap-aware; pos/scale lerp tuyen tinh.
 * Tra {pose, blendedBones:[{bone, weight}], weightsUsed}.
 * Khac 41 ikFkBlendPerLimb (theo limb): o day tung khop co t rieng, vd
 * vai t=0.2, khuyu t=0.8, co tay t=1.
 */
export function blendIkFkPerJoint(fkPose, ikPose, weights = {}) {
  if (!fkPose || typeof fkPose !== 'object') throw new Error('blendIkFkPerJoint: fkPose phai la object');
  if (!ikPose || typeof ikPose !== 'object') throw new Error('blendIkFkPerJoint: ikPose phai la object');
  const bones = new Set([...Object.keys(fkPose), ...Object.keys(ikPose)]);
  checkWeights(weights, [...bones]);
  const out = {};
  const blendedBones = [];
  for (const bone of bones) {
    const f = fkPose[bone] || {};
    const k = ikPose[bone] || {};
    const t = weights[bone] ?? 0;
    const entry = {};
    const rf = f.rotDeg || [0, 0, 0], rk = k.rotDeg || [0, 0, 0];
    entry.rotDeg = rf.map((v, i) => +lerpAngleDeg(v, rk[i], t).toFixed(6));
    if (f.pos || k.pos) {
      const pf = f.pos || [0, 0, 0], pk = k.pos || [0, 0, 0];
      entry.pos = pf.map((v, i) => +lerp(v, pk[i], t).toFixed(6));
    }
    if (f.scale || k.scale) {
      const sf = f.scale || [1, 1, 1], sk = k.scale || [1, 1, 1];
      entry.scale = sf.map((v, i) => +lerp(v, sk[i], t).toFixed(6));
    }
    out[bone] = entry;
    if (t > 0) blendedBones.push({ bone, weight: t });
  }
  return { pose: out, blendedBones, weightsUsed: { ...weights } };
}
/**
 * blendIkFkPerJointMeasured(profile, fkPose, ikPose, weights, chain)
 * — nhu blendIkFkPerJoint + do that: lech huong doan + vi tri effector
 * cua pose blend so voi pose IK day du (do/mm). Tra them
 * {deviationDeg, endErrorMm}.
 */
export function blendIkFkPerJointMeasured(profile, fkPose, ikPose, weights = {}, chain) {
  checkProfile(profile);
  const blended = blendIkFkPerJoint(fkPose, ikPose, weights);
  if (!chain) return { ...blended, deviationDeg: null, endErrorMm: null };
  const deviationDeg = poseDirectionDeviationDeg(profile, ikPose, blended.pose, chain);
  const endErrorMm = poseEndErrorMm(profile, ikPose, blended.pose, chain);
  return { ...blended, deviationDeg: +deviationDeg.toFixed(4), endErrorMm: +endErrorMm.toFixed(4) };
}

// ===========================================================================
// 2. SNAP DO SAI SO THEO TUNG XUONG
// ===========================================================================
/**
 * snapIkToFkMeasured(profile, pose, chain, ikTarget)
 * — goi 68.snapIkToFk + do sai so THEO TUNG XUONG cua chain: lech huong
 * doan (do) va lech vi tri khop (mm) giua pose FK moi snap va loi giai IK
 * (maxDirDevDeg/maxPosErrMm — do do trung khop cua snap); VA lech giua
 * pose FK GOC va pose sau snap (inputDevDeg/inputEndErrMm — do snap lam
 * pose doi bao nhieu, vd pole co dinh sai huong thi inputDevDeg > 1 do).
 * Muc tieu khi pole auto-match: maxDirDev < 0,01 do, maxPosErr < 0,01 mm.
 * Tra {...snap68, perBone:[{bone, dirDevDeg, posErrMm}], maxDirDevDeg,
 *   maxPosErrMm, inputDevDeg, inputEndErrMm}.
 */
export function snapIkToFkMeasured(profile, pose, chain, ikTarget) {
  checkProfile(profile);
  const snap = snapIkToFk(profile, pose, chain, ikTarget);
  const fk = computeFkWorld(profile, snap.pose);
  const perBone = [];
  let maxDirDevDeg = 0, maxPosErrMm = 0;
  // Huong doan: root->mid va mid->end (giai IK vs FK sau snap).
  const dirMidSolved = norm(sub(snap.solved.midPos, fk.pos[chain.rootBone]));
  const dirEndSolved = norm(sub(snap.solved.endPos, snap.solved.midPos));
  // Vi tri khop FK sau snap vs vi tri giai IK.
  const fkMid = fk.pos[chain.midBone];
  const fkEnd = fk.pos[chain.endBone];
  const midErrMm = dist(fkMid, snap.solved.midPos) * 1000;
  const endErrMm = dist(fkEnd, snap.solved.endPos) * 1000;
  const dirMid = norm(sub(fkMid, fk.pos[chain.rootBone]));
  const dirEnd = norm(sub(fkEnd, fkMid));
  const devMid = angleDeg(dirMidSolved, dirMid);
  const devEnd = angleDeg(dirEndSolved, dirEnd);
  perBone.push(
    { bone: chain.midBone, dirDevDeg: +devMid.toFixed(4), posErrMm: +midErrMm.toFixed(4) },
    { bone: chain.endBone, dirDevDeg: +devEnd.toFixed(4), posErrMm: +endErrMm.toFixed(4) },
  );
  maxDirDevDeg = Math.max(devMid, devEnd);
  maxPosErrMm = Math.max(midErrMm, endErrMm);
  // Lech giua pose FK GOC va pose sau snap (pole sai huong thi lech lon).
  const inputDevDeg = poseDirectionDeviationDeg(profile, pose || {}, snap.pose, chain);
  const inputEndErrMm = poseEndErrorMm(profile, pose || {}, snap.pose, chain);
  return {
    ...snap, perBone, maxDirDevDeg: +maxDirDevDeg.toFixed(4), maxPosErrMm: +maxPosErrMm.toFixed(4),
    inputDevDeg: +inputDevDeg.toFixed(4), inputEndErrMm: +inputEndErrMm.toFixed(4),
  };
}
/**
 * snapFkToIkMeasured(profile, pose, chain)
 * — goi 68.snapFkToIk + round-trip nguoc (IK->FK) do that: lech huong
 * doan + vi tri effector giua pose FK goc va pose sau round-trip.
 * Tra {...snap68, roundTripDevDeg, roundTripErrMm, perBone}.
 */
export function snapFkToIkMeasured(profile, pose, chain) {
  checkProfile(profile);
  const snap = snapFkToIk(profile, pose, chain);
  const back = snapIkToFkMeasured(profile, pose, chain, { pos: snap.targetPos, polePos: snap.polePos });
  const roundTripDevDeg = poseDirectionDeviationDeg(profile, pose, back.pose, chain);
  const roundTripErrMm = poseEndErrorMm(profile, pose, back.pose, chain);
  return {
    ...snap,
    roundTripDevDeg: +roundTripDevDeg.toFixed(4),
    roundTripErrMm: +roundTripErrMm.toFixed(4),
    perBone: back.perBone,
    maxDirDevDeg: back.maxDirDevDeg,
    maxPosErrMm: back.maxPosErrMm,
  };
}

// ===========================================================================
// 3. AUTO-SWITCH THEO NGUONG KHOANG CACH TARGET
// ===========================================================================
/**
 * blendWeightFromDistance(distanceMm, nearMm, farMm) — trong so blend
 * mem theo khoang cach: 0 khi <= nearMm, 1 khi >= farMm, smoothstep o giua.
 */
export function blendWeightFromDistance(distanceMm, nearMm = 5, farMm = 50) {
  if (!(nearMm >= 0 && farMm > nearMm)) throw new Error('blendWeightFromDistance: can 0 <= nearMm < farMm');
  if (!Number.isFinite(distanceMm) || distanceMm < 0) throw new Error('blendWeightFromDistance: distanceMm phai >= 0');
  if (distanceMm <= nearMm) return 0;
  if (distanceMm >= farMm) return 1;
  const x = (distanceMm - nearMm) / (farMm - nearMm);
  return +(x * x * (3 - 2 * x)).toFixed(6);
}
/**
 * autoSwitchByDistance(profile, pose, ikState, chain, opts={})
 * Mo rong 68 (switch thu cong): tu dong chon mode theo khoang cach giua
 * effector FK hien tai va IK target.
 * opts: {currentMode:'fk'|'ik', enterIkMm=20 (fk->ik khi dist vuot),
 *   exitIkMm=5 (ik->fk khi dist duoi), targetPos? (mac dinh lay tu
 *   ikState.targets[chain].pos; neu khong co thi lay vi tri FK = dist 0)}.
 * Hysteresis (enter > exit) chong flap khi target dao dong quanh nguong.
 * Tra {mode, switched, distanceMm, pose, ikState, snap (ket qua snap neu
 *   co switch, null neu giu nguyen)}.
 * KHONG doi chu ky/hanh vi cua 68: chi goi snapFkToIk/snapIkToFk cua 68.
 */
export function autoSwitchByDistance(profile, pose, ikState, chain, opts = {}) {
  checkProfile(profile);
  const currentMode = opts.currentMode || 'fk';
  if (currentMode !== 'fk' && currentMode !== 'ik') {
    throw new Error("autoSwitchByDistance: currentMode phai la 'fk' hoac 'ik'");
  }
  const enterIkMm = opts.enterIkMm ?? 20;
  const exitIkMm = opts.exitIkMm ?? 5;
  if (!(enterIkMm > exitIkMm && exitIkMm >= 0)) {
    throw new Error('autoSwitchByDistance: can enterIkMm > exitIkMm >= 0 (hysteresis)');
  }
  const fk = computeFkWorld(profile, pose || {});
  const endPos = fk.pos[chain.endBone];
  if (!endPos) throw new Error('autoSwitchByDistance: thieu endBone trong FK');
  const targetPos = opts.targetPos
    ? [...opts.targetPos]
    : (ikState?.targets?.[chain.name]?.pos ? [...ikState.targets[chain.name].pos] : [...endPos]);
  const distanceMm = dist(endPos, targetPos) * 1000;
  let mode = currentMode;
  let switched = false;
  let nextPose = deepCopy(pose || {});
  let nextIk = deepCopy(ikState || { targets: {} });
  if (!nextIk.targets) nextIk.targets = {};
  let snap = null;
  if (currentMode === 'fk' && distanceMm > enterIkMm) {
    mode = 'ik';
    switched = true;
    snap = snapFkToIk(profile, nextPose, chain);
    nextIk.targets[chain.name] = {
      ...(nextIk.targets[chain.name] || {}),
      pos: [...snap.targetPos], polePos: [...snap.polePos],
    };
  } else if (currentMode === 'ik' && distanceMm < exitIkMm) {
    mode = 'fk';
    switched = true;
    const target = nextIk.targets[chain.name] || {};
    snap = snapIkToFk(profile, nextPose, chain, {
      pos: target.pos || targetPos,
      polePos: target.polePos || null,
    });
    nextPose = snap.pose;
  }
  return {
    mode, switched, distanceMm: +distanceMm.toFixed(4),
    pose: nextPose, ikState: nextIk, snap,
  };
}
/**
 * autoSwitchAllByDistance(profile, pose, ikState, chains, opts={})
 * — ap autoSwitchByDistance cho tung chain (moi chain co mode rieng).
 * opts: {modes:{chainName:'fk'|'ik'} (mac dinh 'fk' het), enterIkMm,
 *   exitIkMm, targetPositions:{chainName:[x,y,z]}}.
 * Tra {modes, switchedChains, perChain, pose, ikState, maxDistanceMm}.
 */
export function autoSwitchAllByDistance(profile, pose, ikState, chains, opts = {}) {
  checkProfile(profile);
  if (!Array.isArray(chains) || chains.length === 0) throw new Error('autoSwitchAllByDistance: chains phai la array khong rong');
  let nextPose = deepCopy(pose || {});
  let nextIk = deepCopy(ikState || { targets: {} });
  if (!nextIk.targets) nextIk.targets = {};
  const modes = {};
  const perChain = [];
  const switchedChains = [];
  let maxDistanceMm = 0;
  for (const chain of chains) {
    const r = autoSwitchByDistance(profile, nextPose, nextIk, chain, {
      currentMode: opts.modes?.[chain.name] || 'fk',
      enterIkMm: opts.enterIkMm,
      exitIkMm: opts.exitIkMm,
      targetPos: opts.targetPositions?.[chain.name],
    });
    modes[chain.name] = r.mode;
    nextPose = r.pose;
    nextIk = r.ikState;
    if (r.switched) switchedChains.push(chain.name);
    maxDistanceMm = Math.max(maxDistanceMm, r.distanceMm);
    perChain.push({ chain: chain.name, mode: r.mode, switched: r.switched, distanceMm: r.distanceMm });
  }
  return { modes, switchedChains, perChain, pose: nextPose, ikState: nextIk, maxDistanceMm: +maxDistanceMm.toFixed(4) };
}
