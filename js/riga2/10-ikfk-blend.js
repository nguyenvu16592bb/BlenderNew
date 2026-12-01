// 10-ikfk-blend.js — RIGA 2.0 (nhom B)
// Lam gi: blend IK<->FK, va snap IK<->FK khong lech tu the.
//   blendIkFk(fkPose, ikPose, t): noi suy Euler tung xuong theo t 0..1.
//   ikToFk(chain, ikTargetPos, polePos, lengths): tu dich IK suy ra pose FK.
//   fkToIk(pose, chain): tu pose FK suy ra pose IK tuong duong.
//   Ca hai ham snap tra {pose, maxDeviationDeg} — do lech goc khop lon nhat
//   giua tu the goc va tu the sau snap; muc tieu < 0.5 do.
// Gioi han:
//   - File nay DOC LAP, khong import module khac (ke ca 09): ham two-bone
//     va lerpAngleDeg duoc copy cuc bo vao day voi chu thich, de tranh
//     vong lap phu thuoc. Nghia la sua 09 thi phai sua lai ban sao o day.
//   - Mo hinh FK: pose la Euler XYZ (thu tu Rz*Ry*Rx, nhu three.js), huong
//     nghi mac dinh (rest dir) lay tu vi tri xuong trong profile; xoay
//     "twist" quanh truc doc cua doan xuong khong nhin thay qua huong doan
//     nen snap co the lam mat twist do — do lech do twist se hien trong
//     maxDeviationDeg chu khong bi giau.
//   - chain can co rootPos (vi tri goc khop) — neu khong co thi mac dinh
//     [0,0,0] va ghi ro trong ket qua tra ve (solved.rootPos).
//   - Don vi met, do. ES module, khong DOM, khong three.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// --- lerpAngleDeg: BAN SAO NOI BO (khong import) ---------------------------
// Noi suy goc theo duong ngan nhat qua vong tron 360 do.
function lerpAngleDeg(a, b, t) {
  let d = ((b - a + 540) % 360) - 180; // ve (-180, 180]
  return a + d * t;
}
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }

// --- Vector / ma tran 3x3 cuc bo -------------------------------------------
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function angleBetweenDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * RAD;
}
// Euler XYZ (do) -> ma tran R = Rz*Ry*Rx. Ma tran la [[r00,r01,r02],...].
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
// Ma tran -> Euler XYZ (do), nguoc cua eulerToMat (tru gimbal lock).
function matToEuler(m) {
  const sy = clamp(-m[2][0], -1, 1);
  const ry = Math.asin(sy) * RAD;
  const rx = Math.atan2(m[2][1], m[2][2]) * RAD;
  const rz = Math.atan2(m[1][0], m[0][0]) * RAD;
  return [rx, ry, rz];
}
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
  }
  return C;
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
// Ma tran xoay dua vector a ve b (Rodrigues, cung ngan nhat).
function alignMat(a, b) {
  const u = norm(a), v = norm(b);
  const c = clamp(dot(u, v), -1, 1);
  const axis = cross(u, v);
  const s = len(axis);
  if (s < 1e-12) {
    if (c > 0) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    // Nguoc huong 180 do: chon truc phu bat ky vuong goc.
    const alt = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const k = norm(sub(alt, scale(u, dot(alt, u))));
    return axisAngleMat(k, Math.PI);
  }
  return axisAngleMat(scale(axis, 1 / s), Math.acos(c));
}
function axisAngleMat(k, angle) {
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const [x, y, z] = k;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}
// Goc (do) giua hai phep xoay — 0 khi trung nhau.
function rotationDeviationDeg(R1, R2) {
  const d = matMul(matTranspose(R1), R2);
  const trace = d[0][0] + d[1][1] + d[2][2];
  return Math.acos(clamp((trace - 1) / 2, -1, 1)) * RAD;
}
// Huong pole: thanh phan pole vuong goc voi truc root->target (ban sao cuc bo).
function poleDir(rootPos, targetPos, polePos) {
  const axis = norm(sub(targetPos, rootPos));
  const w = sub(sub(polePos, rootPos), scale(axis, dot(sub(polePos, rootPos), axis)));
  if (len(w) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    return norm(sub(alt, scale(axis, dot(alt, axis))));
  }
  return norm(w);
}
// --- Two-bone analytic: BAN SAO CUC BO cua 09 (khong import) ---------------
function solveTwoBoneLocal(rootPos, targetPos, polePos, lenA, lenB) {
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let d = dRaw, reachable = true, clamped = false;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < Math.max(minReach, 1e-9)) { d = Math.max(minReach, 1e-9); reachable = false; clamped = true; }
  const axis = dRaw < 1e-12 ? [0, 0, 1] : norm(toTarget);
  const target = add(rootPos, scale(axis, d));
  const bend = polePos ? poleDir(rootPos, target, polePos) : poleDir(rootPos, target, add(rootPos, [0, 0, 1]));
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midPos = add(rootPos, add(scale(axis, lenA * Math.cos(angleA)), scale(bend, lenA * Math.sin(angleA))));
  return { midPos, endPos: [...target], target, reachable, clamped };
}

// --- Huong nghi mac dinh ----------------------------------------------------
function restDirectionFor(boneName) {
  const n = boneName || '';
  if (/Arm|hand/i.test(n)) return /_R$/.test(n) ? [-1, 0, 0] : [1, 0, 0];
  if (/wing/i.test(n)) return /_R$/.test(n) ? [-1, 0, 0] : [1, 0, 0];
  if (/tail/i.test(n)) return [0, 0, -1];
  return [0, -1, 0]; // chan (va mac dinh): huong xuong
}

/**
 * createIkChain(profile, key) — chain day du tu profile.ikChains[key]:
 * them lengths (tu bone.lengthM), rootPos (tu bone.pos), restDirA/B
 * (tu vi tri xuong trong profile; fallback theo ten xuong).
 * Tra null neu profile khong co chain do.
 */
export function createIkChain(profile, key) {
  if (!profile || !profile.ikChains || !profile.ikChains[key]) return null;
  const entry = profile.ikChains[key];
  const byName = {};
  for (const b of profile.bones || []) byName[b.name] = b;
  const rootBone = byName[entry.root] || {};
  const midBone = byName[entry.mid] || {};
  const endBone = byName[entry.end] || {};
  const effBone = byName[entry.effector] || endBone;
  const rootPos = Array.isArray(rootBone.pos) ? [...rootBone.pos] : [0, 0, 0];
  // Vi tri 3 khop cua chain. Chu y: trong profile, bone 'shoulder_L' va
  // 'upperArm_L' co the CUNG vi tri (deu o khop vai) — khi do khop giua
  // (khuyu) khong phai midBone.pos ma la endBone.pos (lowerArm_L).
  // Quy tac chung: khop giua = midBone.pos neu khac rootPos, khong thi
  // endBone.pos; khop cuoi = effector.pos (neu khac end) neu khong thi
  // endBone.pos.
  const midPos = (Array.isArray(midBone.pos) && len(sub(midBone.pos, rootPos)) > 1e-9)
    ? [...midBone.pos]
    : (Array.isArray(endBone.pos) ? [...endBone.pos] : add(rootPos, [0, -0.3, 0]));
  const endPos = (entry.effector && entry.effector !== entry.end && Array.isArray(effBone.pos))
    ? [...effBone.pos]
    : (Array.isArray(endBone.pos) ? [...endBone.pos] : add(midPos, [0, -0.3, 0]));
  // Do dai doan: uu tien khoang cach vi tri khop that; fallback lengthM
  // (midBone.lengthM cho doan A, endBone.lengthM cho doan B).
  const dA = len(sub(midPos, rootPos));
  const dB = len(sub(endPos, midPos));
  const lenA = dA > 1e-9 ? dA
    : (Number.isFinite(midBone.lengthM) && midBone.lengthM > 0 ? midBone.lengthM : 0.3);
  const lenB = dB > 1e-9 ? dB
    : (Number.isFinite(endBone.lengthM) && endBone.lengthM > 0 ? endBone.lengthM : 0.3);
  const restDirA = dA > 1e-9 ? norm(sub(midPos, rootPos)) : restDirectionFor(entry.root);
  const restDirB = dB > 1e-9 ? norm(sub(endPos, midPos)) : restDirectionFor(entry.mid);
  return {
    ...entry,
    effector: entry.effector || entry.end,
    effectorPos: Array.isArray(effBone.pos) ? [...effBone.pos] : [...endPos],
    rootPos, lengths: [lenA, lenB], restDirA, restDirB,
  };
}
export const ikChainFromProfile = createIkChain; // alias
export function listIkChains(profile) {
  return profile && profile.ikChains ? Object.keys(profile.ikChains) : [];
}

/**
 * blendIkFk(fkPose, ikPose, t) — noi suy Euler tung xuong, t clamp 0..1.
 * Xuong chi co o 1 pose thi lay nguyen pose do. Khong mutate input.
 * Tra pose moi {bone: {rotDeg, pos}}.
 */
export function blendIkFk(fkPose, ikPose, t) {
  const tt = clamp(Number.isFinite(t) ? t : 0, 0, 1);
  const out = {};
  const keys = new Set([...Object.keys(fkPose || {}), ...Object.keys(ikPose || {})]);
  for (const k of keys) {
    const fk = fkPose ? fkPose[k] : null;
    const ik = ikPose ? ikPose[k] : null;
    if (!fk) { out[k] = JSON.parse(JSON.stringify(ik)); continue; }
    if (!ik) { out[k] = JSON.parse(JSON.stringify(fk)); continue; }
    const rotDeg = [0, 1, 2].map((i) => wrapDeg(lerpAngleDeg(fk.rotDeg?.[i] ?? 0, ik.rotDeg?.[i] ?? 0, tt)));
    const pos = [0, 1, 2].map((i) => (fk.pos?.[i] ?? 0) + ((ik.pos?.[i] ?? 0) - (fk.pos?.[i] ?? 0)) * tt);
    out[k] = { rotDeg, pos };
  }
  return out;
}

/**
 * ikToFk(chain, ikTargetPos, polePos, lengths)
 * chain: ket qua createIkChain() hoac {root,mid,end,effector,rootPos,
 *   restDirA, restDirB}; lengths uu tien tham so, roi chain.lengths.
 * Tra {pose, maxDeviationDeg, solved:{midPos,endPos}, reachable, clamped, rootPos}
 *   pose: {root:{rotDeg,pos}, mid:{rotDeg,pos}, effector:{rotDeg:[0,0,0],pos}}
 *   maxDeviationDeg: lech huong doan xuong khi dung pose FK tinh lai
 *     vi tri khop so voi loi giai IK (ly tuong ~0).
 */
export function ikToFk(chain, ikTargetPos, polePos, lengths) {
  if (!chain || !chain.root || !chain.mid) throw new Error('ikToFk: chain can co root/mid');
  const rootPos = chain.rootPos ? [...chain.rootPos] : [0, 0, 0];
  const lens = lengths || chain.lengths || [0.3, 0.3];
  const [lenA, lenB] = lens;
  if (!(lenA > 0 && lenB > 0)) throw new Error('ikToFk: lengths phai > 0');
  const restDirA = chain.restDirA || restDirectionFor(chain.root);
  const restDirB = chain.restDirB || restDirectionFor(chain.mid);
  const solved = solveTwoBoneLocal(rootPos, ikTargetPos, polePos || chain.pole, lenA, lenB);
  const dirA = norm(sub(solved.midPos, rootPos));
  const dirB = norm(sub(solved.endPos, solved.midPos));
  const Rroot = alignMat(restDirA, dirA);
  const RmidWorld = alignMat(restDirB, dirB);
  const RmidLocal = matMul(matTranspose(Rroot), RmidWorld);
  const pose = {
    [chain.root]: { rotDeg: matToEuler(Rroot), pos: [...rootPos] },
    [chain.mid]: { rotDeg: matToEuler(RmidLocal), pos: [...solved.midPos] },
    [chain.effector || chain.end]: { rotDeg: [0, 0, 0], pos: [...solved.endPos] },
  };
  // Do lech: dung pose FK tinh lai huong doan, so voi loi giai IK.
  const dirA2 = matVec(Rroot, restDirA);
  const dirB2 = matVec(matMul(Rroot, RmidLocal), restDirB);
  const maxDeviationDeg = Math.max(angleBetweenDeg(dirA, dirA2), angleBetweenDeg(dirB, dirB2));
  return { pose, maxDeviationDeg, solved, reachable: solved.reachable, clamped: solved.clamped, rootPos };
}

/**
 * fkToIk(pose, chain)
 * Tinh vi tri effector bang FK tu pose, roi giai IK ve dich do va snap
 * thanh pose IK tuong duong. Tra {pose, maxDeviationDeg, targetPos, ...}
 *   maxDeviationDeg: goc xoay lech lon nhat giua pose FK goc va pose sau
 *     snap (so bang ma tran xoay, khong so Euler tho — tranh lech do
 *     cung mot phep xoay co nhieu bieu dien Euler).
 */
export function fkToIk(pose, chain) {
  if (!chain || !chain.root || !chain.mid) throw new Error('fkToIk: chain can co root/mid');
  if (!pose || !pose[chain.root] || !pose[chain.mid]) throw new Error('fkToIk: pose thieu xuong chain');
  const rootPos = pose[chain.root].pos ? [...pose[chain.root].pos] : (chain.rootPos ? [...chain.rootPos] : [0, 0, 0]);
  const Rroot = eulerToMat(pose[chain.root].rotDeg || [0, 0, 0]);
  const RmidLocal = eulerToMat(pose[chain.mid].rotDeg || [0, 0, 0]);
  const restDirA = chain.restDirA || restDirectionFor(chain.root);
  const restDirB = chain.restDirB || restDirectionFor(chain.mid);
  const lens = chain.lengths || [0.3, 0.3];
  const [lenA, lenB] = lens;
  const dirA = matVec(Rroot, restDirA);
  const midPos = add(rootPos, scale(dirA, lenA));
  const dirB = matVec(matMul(Rroot, RmidLocal), restDirB);
  const endPos = add(midPos, scale(dirB, lenB));
  const snapped = ikToFk({ ...chain, rootPos }, endPos, chain.pole, lens);
  let maxDeviationDeg = 0;
  for (const bone of [chain.root, chain.mid]) {
    const Rold = eulerToMat(pose[bone].rotDeg || [0, 0, 0]);
    const Rnew = eulerToMat(snapped.pose[bone].rotDeg || [0, 0, 0]);
    maxDeviationDeg = Math.max(maxDeviationDeg, rotationDeviationDeg(Rold, Rnew));
  }
  return {
    pose: snapped.pose,
    maxDeviationDeg,
    targetPos: endPos,
    solved: snapped.solved,
    reachable: snapped.reachable,
    clamped: snapped.clamped,
  };
}
