// 70-limits-23.js — RIGA 2.3 (nhom gioi han con lai)
// 1. Fingertip IK 2 truc (sua residual 10,2 mm cua shell): CCD cua module 57
//    chi xoay quanh truc Z cuc bo nen dau ngon khong bao gio roi khoi mat
//    phang curl — muc tieu shell lech +Z 10 mm la khong toi duoc theo dinh
//    nghia, du con trong tam (do do: residual 10,2 mm = dung khoang lech Z).
//    Solver nay them truc Y (spread, chi khop proximal, ±30° theo control
//    spread cua module 57) + buoc thich ung (adaptive step) + nhieu vong
//    lap hon. Tra ve pose cung dinh dang module 57 (rotDeg [rx,ry,rz]).
// 2. Oracle 3D: dung solveFingertipChainIk cua module 47 (FABRIK tren
//    chain diem, khong cap truc) de noi muc tieu co that su ngoai tam khong.
// ES module: import FK + chain tu 57, FABRIK tu 47. Khong DOM, khong three.

import { fkWorldPositions, fingertipEndPos, fingerChain } from './57-hand-finger.js';
import { solveFingertipChainIk } from './47-ik-special.js';

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
function matVec(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
}
function boneByName(profile, name) { return (profile?.bones || []).find((b) => b.name === name) || null; }
function rotOf(pose, bone) {
  const r = pose?.[bone]?.rotDeg;
  return isVec3(r) ? [...r] : [0, 0, 0];
}
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }

/**
 * solveFingertipIk2Axis(profile, pose, side, finger, targetPos, opts={})
 * CCD 2 truc tren 3 khop ngon: truc Z = curl (gioi han min/maxDeg cua
 * profile, nhu module 57), truc Y = spread (chi khop proximal, mac dinh
 * ±30° theo control spread cua module 57). Buoc xoay thich ung: buoc toi
 * da giam mot nua khi 1 vong quet khong cai thien residual (toi thieu 0,5°).
 * opts: {iterations=100, toleranceM=0.001, maxStepDeg=5, minStepDeg=0.5,
 * spreadMaxDeg=30, spreadJoints=1 (so khop gan nhat duoc spread)}.
 * maxStepDeg mac dinh 5° (do that: 15° vuot qua cuc tieu CCD, shell
 * 3,15 mm; 5° dat 2,41 mm, gan san vat ly 2,1 mm cua oracle hon).
 * Tra {finger, side, pose, curlDeg, spreadDeg, tipPos, targetPos,
 * residualM, reached (<= 5 mm), iterations, toleranceM,
 * oracleReachable, oracleResidualM} — oracle = FABRIK 3D module 47 tren
 * chain diem hien tai: false nghia la muc tieu that su ngoai tam voi.
 */
export function solveFingertipIk2Axis(profile, pose, side, finger, targetPos, opts = {}) {
  if (!isVec3(targetPos)) throw new Error('solveFingertipIk2Axis: targetPos phai la [x,y,z]');
  const chain = fingerChain(profile, side, finger);
  const iterations = opts.iterations ?? 100;
  const toleranceM = opts.toleranceM ?? 0.001;
  const minStepDeg = opts.minStepDeg ?? 0.5;
  const spreadMaxDeg = opts.spreadMaxDeg ?? 30;
  const spreadJoints = opts.spreadJoints ?? 1;
  let maxStepDeg = opts.maxStepDeg ?? 5;
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('solveFingertipIk2Axis: iterations phai la so nguyen >= 1');
  if (!(toleranceM > 0 && maxStepDeg > 0 && spreadMaxDeg >= 0)) throw new Error('solveFingertipIk2Axis: toleranceM/maxStepDeg phai > 0, spreadMaxDeg >= 0');
  const out = deepCopy(pose || {});
  for (const n of chain.bones) if (!out[n]) out[n] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };

  // Oracle 3D (module 47): chain diem hien tai -> muc tieu co toi duoc khong.
  const w0 = fkWorldPositions(profile, out);
  const tipBonePos = w0.get(chain.tipBone)?.pos;
  const chainPoints = chain.joints.map((n) => [...w0.get(n).pos]);
  if (tipBonePos) chainPoints.push([...tipBonePos]);
  chainPoints.push(fingertipEndPos(profile, out, side, finger));
  const chainLengths = [...chain.lengths];
  const oracle = solveFingertipChainIk(chainPoints, targetPos, chainLengths, { iterations: 50, tolerance: 0.001 });

  let tipPos = fingertipEndPos(profile, out, side, finger);
  let residualM = dist(tipPos, targetPos);
  // Giu pose tot nhat gap duoc (CCD co the hoi te di o vong quet sau).
  let bestPose = deepCopy(out);
  let bestResidualM = residualM;
  let bestTipPos = [...tipPos];
  let used = 0;
  let stepDeg = maxStepDeg;
  for (let it = 0; it < iterations && residualM > toleranceM; it++) {
    used = it + 1;
    const beforeSweep = residualM;
    for (let j = chain.joints.length - 1; j >= 0; j--) {
      const jointName = chain.joints[j];
      const jointBone = boneByName(profile, jointName);
      // Truc Y (spread) truoc hay Z (curl) truoc deu duoc — CCD quet ca 2
      // moi khop; spread chi ap cho `spreadJoints` khop gan nhat.
      const axes = [];
      if (j < spreadJoints && spreadMaxDeg > 0) axes.push({ axis: [0, 1, 0], idx: 1, lo: -spreadMaxDeg, hi: spreadMaxDeg });
      axes.push({ axis: [0, 0, 1], idx: 2, lo: isFiniteNum(jointBone.minDeg) ? jointBone.minDeg : 0, hi: isFiniteNum(jointBone.maxDeg) ? jointBone.maxDeg : 90 });
      for (const { axis, idx, lo, hi } of axes) {
        const w = fkWorldPositions(profile, out);
        const jointPos = w.get(jointName).pos;
        const parentName = jointBone.parent;
        const hinge = parentName && w.get(parentName)
          ? matVec(w.get(parentName).R, axis)
          : [...axis];
        const proj = (v) => {
          const d = dot(v, hinge);
          return [v[0] - hinge[0] * d, v[1] - hinge[1] * d, v[2] - hinge[2] * d];
        };
        const a = proj(sub(tipPos, jointPos));
        const b = proj(sub(targetPos, jointPos));
        if (len(a) < 1e-9 || len(b) < 1e-9) continue;
        const an = norm(a); const bn = norm(b);
        let deltaDeg = Math.acos(clamp(dot(an, bn), -1, 1)) * 180 / Math.PI;
        const sign = dot(cross(an, bn), hinge) >= 0 ? 1 : -1;
        deltaDeg = clamp(deltaDeg * sign, -stepDeg, stepDeg);
        if (Math.abs(deltaDeg) < 1e-9) continue;
        const cur = rotOf(out, jointName);
        cur[idx] = clamp(cur[idx] + deltaDeg, lo, hi);
        out[jointName].rotDeg = cur;
        tipPos = fingertipEndPos(profile, out, side, finger);
        residualM = dist(tipPos, targetPos);
        if (residualM < bestResidualM) {
          bestResidualM = residualM;
          bestPose = deepCopy(out);
          bestTipPos = [...tipPos];
        }
        if (residualM <= toleranceM) break;
      }
      if (residualM <= toleranceM) break;
    }
    // Buoc thich ung: 1 vong quet cai thien < 0,1 mm thi giam buoc mot nua.
    if (beforeSweep - residualM < 0.0001) stepDeg = Math.max(minStepDeg, stepDeg / 2);
    if (stepDeg <= minStepDeg + 1e-9 && beforeSweep - residualM < 0.0001) break;
  }
  // Tra pose TOT NHAT (khong phai pose cuoi vong lap).
  const finalPose = bestPose;
  const finalTip = bestTipPos;
  const finalResidual = bestResidualM;
  const curlDeg = chain.joints.map((n) => +rotOf(finalPose, n)[2].toFixed(2));
  const spreadDeg = chain.joints.slice(0, spreadJoints).map((n) => +rotOf(finalPose, n)[1].toFixed(2));
  return {
    finger, side, pose: finalPose, curlDeg,
    totalCurlDeg: +curlDeg.reduce((s, v) => s + v, 0).toFixed(2),
    spreadDeg, totalSpreadDeg: +spreadDeg.reduce((s, v) => s + v, 0).toFixed(2),
    tipPos: finalTip.map((v) => +v.toFixed(5)), targetPos: [...targetPos],
    residualM: +finalResidual.toFixed(5), reached: finalResidual <= 0.005,
    iterations: used, toleranceM,
    oracleReachable: oracle.reachable, oracleResidualM: +oracle.error.toFixed(5),
    axes: 'curl(Z)+spread(Y)',
  };
}
