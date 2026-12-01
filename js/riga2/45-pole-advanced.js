// 45-pole-advanced.js — RIGA 2.2 (nhom A, L1)
// Lam gi: pole vector nang cao o muc solver (toan thuan tren mang [x,y,z]):
//   auto placement tu tu the, pole angle / distance / offset / alignment,
//   flip detection + flip correction, mirror, lock vi tri/xoay, reset,
//   pole rieng cho vai / co tay, pole keyframe (animation).
// Gioi han:
//   - File DOC LAP, khong import module khac: ham vec + poleDirection
//     duoc copy cuc bo theo convention cua 09/10.
//   - Auto pole chi tinh tu 3 diem (root/mid/end) caller dua vao — khong
//     doc profile, khong biet loai khop; huong gap mac dinh lay theo
//     huong mid hien tai (khuu tay gap ve sau, goi gap ve sau theo tu
//     the nghi). Neu 3 diem thang hang thi dung fallback [0,0,1].
//   - Flip correction phan xa pole qua truc root->target; no chi giu
//     dung phia gap so voi pole truoc, khong tu chon phia "dung giai phau"
//     khi khong co pole truoc de so sanh.
//   - Pole keyframe noi suy tuyen tinh vi tri (khong Catmull-Rom) —
//     muon muot thi caller lam muot keys truoc (xem 18/41).
//   - Khong DOM, khong three, khong eval. Don vi met, do.
//   - FEATURE_MAP: 252, 254, 255, 256, 257, 258, 259, 260, 261, 262,
//     265, 266, 267, 268, 269, 270, 343.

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
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`pole-advanced: ${name} phai la [x,y,z] so huu han`);
  }
}
/** Huong pole: thanh phan cua (pole-root) vuong goc voi truc root->target. */
function poleDirection(rootPos, targetPos, polePos) {
  const axis = norm(sub(targetPos, rootPos));
  let w = sub(sub(polePos, rootPos), scale(axis, dot(sub(polePos, rootPos), axis)));
  if (len(w) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    w = sub(alt, scale(axis, dot(alt, axis)));
  }
  return norm(w);
}
/** Huong gap tu tu the: thanh phan cua (mid-root) vuong goc voi truc root->end. */
function bendDirectionFromPose(rootPos, midPos, endPos) {
  const axis = norm(sub(endPos, rootPos));
  const m = sub(midPos, rootPos);
  const perp = sub(m, scale(axis, dot(m, axis)));
  if (len(perp) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    return norm(sub(alt, scale(axis, dot(alt, axis))));
  }
  return norm(perp);
}

// --- Auto pole placement (262) ----------------------------------------------
/**
 * autoPolePlacement(rootPos, midPos, endPos, opts={})
 * Pole = mid + bendDir * distance, voi bendDir la huong gap cua tu the
 * hien tai (vuong goc voi truc root->end). distance mac dinh =
 * 0.5 * max(lenA, lenB); co the truyen opts.distance hoac
 * opts.distanceScale (nhan voi max(lenA, lenB)).
 * Tra {polePos, bendDir, distance, axis, side} — side la dau cua
 * thanh phan bendDir theo truc X (de doi chieu khi mirror).
 */
export function autoPolePlacement(rootPos, midPos, endPos, opts = {}) {
  checkVec(rootPos, 'rootPos'); checkVec(midPos, 'midPos'); checkVec(endPos, 'endPos');
  const lenA = dist(rootPos, midPos);
  const lenB = dist(midPos, endPos);
  if (!(lenA > 0 && lenB > 0)) throw new Error('autoPolePlacement: 3 diem phai phan biet');
  const bendDir = bendDirectionFromPose(rootPos, midPos, endPos);
  const distance = opts.distance ?? (opts.distanceScale ?? 0.5) * Math.max(lenA, lenB);
  if (!(distance > 0)) throw new Error('autoPolePlacement: distance phai > 0');
  return {
    polePos: add(midPos, scale(bendDir, distance)),
    bendDir, distance,
    axis: norm(sub(endPos, rootPos)),
    side: Math.sign(bendDir[0]) || 1,
  };
}

// --- Pole angle / distance / offset / alignment (255/256/257/258/259) -------
/**
 * poleAngle(rootPos, midPos, endPos, polePos) — goc (do) giua huong gap
 * cua tu the (tu mid) va huong pole (tu poleDirection). 0 = pole nam
 * dung phia gap; gan 180 = pole nam phia doi dien (sap flip).
 * Tra {angleDeg, bendDir, poleDir}.
 */
export function poleAngle(rootPos, midPos, endPos, polePos) {
  checkVec(rootPos, 'rootPos'); checkVec(midPos, 'midPos');
  checkVec(endPos, 'endPos'); checkVec(polePos, 'polePos');
  const bendDir = bendDirectionFromPose(rootPos, midPos, endPos);
  const poleDir = poleDirection(rootPos, endPos, polePos);
  return { angleDeg: angleDeg(bendDir, poleDir), bendDir, poleDir };
}
/** poleDistance(rootPos, polePos) — khoang cach root->pole (m) (257). */
export function poleDistance(rootPos, polePos) {
  checkVec(rootPos, 'rootPos'); checkVec(polePos, 'polePos');
  return { distanceM: dist(rootPos, polePos) };
}
/** poleOffset(polePos, offset) — doi pole them vector offset (258). */
export function poleOffset(polePos, offset) {
  checkVec(polePos, 'polePos'); checkVec(offset, 'offset');
  return add(polePos, offset);
}
/**
 * poleAlignment(rootPos, targetPos, polePos) — do lech giua huong pole
 * va huong vuong goc ly tuong: offAxisDeg = goc giua (pole-root) va
 * bendDir; pole dat chuan thi offAxisDeg nho (pole gan nhu vuong goc
 * voi truc root->target). Tra {bendDir, offAxisDeg, axialM}.
 */
export function poleAlignment(rootPos, targetPos, polePos) {
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos'); checkVec(polePos, 'polePos');
  const bendDir = poleDirection(rootPos, targetPos, polePos);
  const toPole = sub(polePos, rootPos);
  const axis = norm(sub(targetPos, rootPos));
  return { bendDir, offAxisDeg: angleDeg(toPole, bendDir), axialM: dot(toPole, axis) };
}

// --- Flip detection + correction (267) --------------------------------------
/**
 * detectPoleFlip(prevPolePos, newPolePos, rootPos, targetPos)
 * Flip khi huong gap moi doi dau so voi huong gap cu (dot < 0).
 * Tra {flipped, dot, prevBendDir, newBendDir}.
 */
export function detectPoleFlip(prevPolePos, newPolePos, rootPos, targetPos) {
  checkVec(prevPolePos, 'prevPolePos'); checkVec(newPolePos, 'newPolePos');
  checkVec(rootPos, 'rootPos'); checkVec(targetPos, 'targetPos');
  const prevBendDir = poleDirection(rootPos, targetPos, prevPolePos);
  const newBendDir = poleDirection(rootPos, targetPos, newPolePos);
  const d = dot(prevBendDir, newBendDir);
  return { flipped: d < 0, dot: d, prevBendDir, newBendDir };
}
/**
 * correctPoleFlip(polePos, rootPos, targetPos, prevPolePos)
 * Neu pole moi bi flip so voi pole truoc thi phan xa thanh phan vuong
 * goc cua (pole-root) qua truc root->target de tra ve dung phia cu.
 * Tra {polePos, flipped, corrected}.
 */
export function correctPoleFlip(polePos, rootPos, targetPos, prevPolePos) {
  checkVec(polePos, 'polePos'); checkVec(rootPos, 'rootPos');
  checkVec(targetPos, 'targetPos'); checkVec(prevPolePos, 'prevPolePos');
  const det = detectPoleFlip(prevPolePos, polePos, rootPos, targetPos);
  if (!det.flipped) return { polePos: [...polePos], flipped: false, corrected: false };
  const axis = norm(sub(targetPos, rootPos));
  const rel = sub(polePos, rootPos);
  const axial = scale(axis, dot(rel, axis));
  const perp = sub(rel, axial);
  return { polePos: add(rootPos, sub(axial, perp)), flipped: true, corrected: true };
}

// --- Pole target nang cao: CRUD + lock + mirror + reset (252/254/260/261/268/269) ---
/**
 * createPoleTargetAdvanced(name, chainKey, position, opts={})
 * opts: rotationDeg, lockedPosition, lockedRotation, visible, enabled.
 * Luu `initial` de resetPole dung.
 */
export function createPoleTargetAdvanced(name, chainKey, position, opts = {}) {
  if (typeof name !== 'string' || !name) throw new Error('createPoleTargetAdvanced: name phai la chuoi khong rong');
  if (typeof chainKey !== 'string' || !chainKey) throw new Error('createPoleTargetAdvanced: chainKey phai la chuoi khong rong');
  checkVec(position, 'position');
  const rotationDeg = opts.rotationDeg ?? [0, 0, 0];
  checkVec(rotationDeg, 'rotationDeg');
  return {
    name, chain: chainKey, position: [...position], rotationDeg: [...rotationDeg],
    lockedPosition: !!opts.lockedPosition, lockedRotation: !!opts.lockedRotation,
    visible: opts.visible !== false, enabled: opts.enabled !== false,
    type: 'pole-advanced',
    initial: { position: [...position], rotationDeg: [...rotationDeg] },
  };
}
/** deletePole(map, name) — tra map moi khong co key do (252). */
export function deletePole(map, name) {
  if (!map || typeof map !== 'object') throw new Error('deletePole: map bat buoc');
  if (!Object.prototype.hasOwnProperty.call(map, name)) throw new Error(`deletePole: khong co pole '${name}'`);
  const out = { ...map };
  delete out[name];
  return out;
}
/** movePole(pole, pos) — throw neu lockedPosition (260). */
export function movePole(pole, pos) {
  if (!pole) throw new Error('movePole: pole bat buoc');
  if (pole.lockedPosition) throw new Error(`movePole: pole '${pole.name}' da khoa vi tri`);
  checkVec(pos, 'pos');
  return { ...pole, position: [...pos] };
}
/** rotatePole(pole, rotDeg) — cong Euler, throw neu lockedRotation (254/261). */
export function rotatePole(pole, rotDeg) {
  if (!pole) throw new Error('rotatePole: pole bat buoc');
  if (pole.lockedRotation) throw new Error(`rotatePole: pole '${pole.name}' da khoa xoay`);
  checkVec(rotDeg, 'rotDeg');
  return { ...pole, rotationDeg: pole.rotationDeg.map((v, i) => wrapDeg(v + rotDeg[i])) };
}
/** lockPolePosition / lockPoleRotation (260/261). */
export function lockPolePosition(pole, locked = true) {
  if (!pole) throw new Error('lockPolePosition: pole bat buoc');
  return { ...pole, lockedPosition: !!locked };
}
export function lockPoleRotation(pole, locked = true) {
  if (!pole) throw new Error('lockPoleRotation: pole bat buoc');
  return { ...pole, lockedRotation: !!locked };
}
/** resetPole(pole) — ve vi tri/xoay luc tao (268). */
export function resetPole(pole) {
  if (!pole || !pole.initial) throw new Error('resetPole: pole thieu snapshot initial');
  return { ...pole, position: [...pole.initial.position], rotationDeg: [...pole.initial.rotationDeg] };
}
/**
 * mirrorPole(pole, plane='YZ') — doi xung vi tri qua mat phang (269):
 * YZ: x -> -x; XZ: y -> -y; XY: z -> -z. Rotation doi dau 2 truc con lai.
 */
export function mirrorPole(pole, plane = 'YZ') {
  if (!pole) throw new Error('mirrorPole: pole bat buoc');
  const pos = [...pole.position];
  const rot = [...pole.rotationDeg];
  if (plane === 'YZ') { pos[0] = -pos[0]; rot[1] = -rot[1]; rot[2] = -rot[2]; }
  else if (plane === 'XZ') { pos[1] = -pos[1]; rot[0] = -rot[0]; rot[2] = -rot[2]; }
  else if (plane === 'XY') { pos[2] = -pos[2]; rot[0] = -rot[0]; rot[1] = -rot[1]; }
  else throw new Error("mirrorPole: plane phai la 'YZ' | 'XZ' | 'XY'");
  return { ...pole, position: pos, rotationDeg: rot.map(wrapDeg) };
}
/**
 * shoulderPole(chestPos, shoulderPos, elbowPos, opts) — pole rieng cho vai (265):
 * auto placement tren bo 3 chest->shoulder->elbow.
 * wristPole(elbowPos, wristPos, handPos, opts) — pole rieng cho co tay (266):
 * auto placement tren bo 3 elbow->wrist->hand. Tra giong autoPolePlacement.
 */
export function shoulderPole(chestPos, shoulderPos, elbowPos, opts = {}) {
  return autoPolePlacement(chestPos, shoulderPos, elbowPos, opts);
}
export function wristPole(elbowPos, wristPos, handPos, opts = {}) {
  return autoPolePlacement(elbowPos, wristPos, handPos, opts);
}

// --- Pole keyframe / animation (270/343) ------------------------------------
function checkPoleKeys(keys, name) {
  if (!Array.isArray(keys)) throw new Error(`${name}: keys phai la mang`);
  keys.forEach((k, i) => {
    if (!k || !Number.isFinite(k.time) || !Array.isArray(k.position)) throw new Error(`${name}: keys[${i}] can {time, position}`);
    checkVec(k.position, `${name}: keys[${i}].position`);
  });
}
/**
 * keyframePole(keys, time, polePos) — chen key {time, position}, giu keys
 * sap xep theo time; key trung time thi ghi de (343).
 */
export function keyframePole(keys, time, polePos) {
  checkPoleKeys(keys, 'keyframePole');
  if (!Number.isFinite(time)) throw new Error('keyframePole: time phai la so huu han');
  checkVec(polePos, 'polePos');
  const out = keys.filter((k) => k.time !== time);
  out.push({ time, position: [...polePos] });
  out.sort((a, b) => a.time - b.time);
  return out;
}
/** samplePoleKeys(keys, t) — noi suy tuyen tinh vi tri pole (270). */
export function samplePoleKeys(keys, t) {
  checkPoleKeys(keys, 'samplePoleKeys');
  if (keys.length === 0) throw new Error('samplePoleKeys: keys rong');
  if (!Number.isFinite(t)) throw new Error('samplePoleKeys: t phai la so huu han');
  if (t <= keys[0].time) return [...keys[0].position];
  if (t >= keys[keys.length - 1].time) return [...keys[keys.length - 1].position];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i], b = keys[i + 1];
    if (t >= a.time && t <= b.time) return lerpVec(a.position, b.position, (t - a.time) / (b.time - a.time || 1));
  }
  return [...keys[keys.length - 1].position];
}
/** animatePole(keys, t) — alias cua samplePoleKeys (270). */
export function animatePole(keys, t) {
  return samplePoleKeys(keys, t);
}
