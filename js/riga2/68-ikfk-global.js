// 68-ikfk-global.js — RIGA 2.3 (nhom A2)
// Lam gi: IK/FK toan cuc + bake 2 he + match theo frame/range/toan clip + batch.
//   - FK Global Control (394): control TRS ap cho toan rig qua root (hips).
//   - FK Master Control (395): control TRS + scale toan bo xuong (profile moi).
//   - IK/FK Scale Matching (452): scale cua effector tham gia switch, khong pop.
//   - IK/FK Offset Matching (454): offset giua IK target va khop duoc giu khi switch.
//   - IK/FK Auto Snap (445) / Automatic Target Matching (461): tu snap khi doi mode.
//   - Automatic Pole Matching (460): pole tu dong khop huong khuyu/gap khi switch.
//   - Prevent Scale Pop (473): switch + scale matching, do delta scale = 0.
//   - Bake FK to IK (492): bake tung frame FK clip -> IK target/pole keys.
//   - Bake Both Systems (493): 1 clip chua ca track FK (rot) + track IK (pos).
//   - Match Selected Frame (496) / Range (498) / Entire Animation (499).
//   - Batch IK/FK Conversion (500): chuyen doi hang loat clip 1 lan.
// Gioi han (doc truoc khi dung):
//   - File DOC LAP, khong import module khac (ke ca 09/10): toan vec/mat/
//     two-bone duoc copy cuc bo, theo dung convention cua 10-ikfk-blend.js.
//   - Pose model: localPose = {bone: {rotDeg:[x,y,z] (local, Euler XYZ,
//     R = Rz*Ry*Rx nhu three.js), pos?:[x,y,z] (world override, chi hips
//     dung), scale?:[sx,sy,sz] (scale cuc bo cua xuong)}}. FK tich luy tu
//     profile.bones (parents truoc); bone.pos cua root (hips) la world,
//     cac xuong khac la offset local tu parent.
//   - Chain o day dinh nghia theo KHOP (joint), khac quy uoc cua 10:
//     chain {rootBone, midBone, endBone} la 3 xuong ma DAU xuong cua chung
//     la 3 khop (vd tay: upperArm_L = vai, lowerArm_L = khuyu, hand_L =
//     co tay). Neu truyen chain kieu 10 {root, mid, end, effector} thi tu
//     map: rootBone=mid, midBone=end, endBone=effector (root kieu 10 la
//     clavicle, khong tham gia solve 2-bone).
//   - Snap mat twist (xoay doc truc xuong) nhu moi snap dua tren huong doan
//     — do lech twist hien trong maxDeviationDeg, khong bi giau.
//   - Don vi met, do, mm khi ghi ro. ES module, khong DOM o top-level,
//     khong three. FEATURE_MAP: 394, 395, 445, 452, 454, 460, 461, 473,
//     492, 493, 496, 498, 499, 500.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// --- Math core (ban sao cuc bo, khong import) -------------------------------
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scaleV(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function mulComp(a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; }
function divComp(a, b) {
  return [a[0] / (b[0] || 1), a[1] / (b[1] || 1), a[2] / (b[2] || 1)];
}
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scaleV(a, 1 / l); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpAngleDeg(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function angleBetweenDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * RAD;
}
function eulerToMat(e) {
  const [rx, ry, rz] = (e || [0, 0, 0]).map((v) => v * DEG);
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    [cy * cz, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx],
    [cy * sz, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx],
    [-sy, cy * sx, cy * cx],
  ];
}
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
function alignMat(a, b) {
  const u = norm(a), v = norm(b);
  const c = clamp(dot(u, v), -1, 1);
  const axis = cross(u, v);
  const s = len(axis);
  if (s < 1e-12) {
    if (c > 0) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const alt = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const k = norm(sub(alt, scaleV(u, dot(alt, u))));
    return axisAngleMat(k, Math.PI);
  }
  return axisAngleMat(scaleV(axis, 1 / s), Math.acos(c));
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
function checkVec(v, name) {
  if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) {
    throw new Error(`ikfk-global: ${name} phai la [x,y,z] so huu han`);
  }
  return [...v];
}
function checkProfile(profile) {
  if (!profile || !Array.isArray(profile.bones) || profile.bones.length === 0) {
    throw new Error('ikfk-global: can profile co bones[] khac rong');
  }
  return profile;
}

// --- FK world ----------------------------------------------------------------
/**
 * computeFkWorld(profile, pose) — tich luy FK ra vi tri/xoay/scale world.
 * pose: {bone: {rotDeg?, pos? (world override), scale?}}.
 * Tra {pos, rot (mat3), euler (world Euler deg), scale (world scale)}.
 * Quy uoc scale: scale cua bone B scale offset tu B toi con cua no
 * (do dai xuong B); worldScale[bone] = tich scale tu root toi bone.
 */
export function computeFkWorld(profile, pose = {}) {
  checkProfile(profile);
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const pos = {}, rot = {}, euler = {}, wscale = {};
  const done = new Set();
  const compute = (name) => {
    if (done.has(name)) return;
    const bone = byName.get(name);
    if (!bone) throw new Error(`ikfk-global: khong co xuong ${name} trong profile`);
    const entry = pose[name] || {};
    const localRot = eulerToMat(entry.rotDeg || [0, 0, 0]);
    const localScale = entry.scale ? checkVec(entry.scale, `pose[${name}].scale`) : [1, 1, 1];
    if (!bone.parent) {
      pos[name] = entry.pos ? checkVec(entry.pos, `pose[${name}].pos`) : [...bone.pos];
      rot[name] = localRot;
      wscale[name] = [...localScale];
    } else {
      compute(bone.parent);
      const pPos = pos[bone.parent], pRot = rot[bone.parent], pScale = wscale[bone.parent];
      const offset = mulComp([...bone.pos], pScale);
      pos[name] = add(pPos, matVec(pRot, offset));
      rot[name] = matMul(pRot, localRot);
      wscale[name] = mulComp(pScale, localScale);
    }
    euler[name] = matToEuler(rot[name]);
    done.add(name);
  };
  for (const b of profile.bones) compute(b.name);
  return { pos, rot, euler, scale: wscale };
}

/** restWorldPositions(profile) — vi tri world cua moi xuong o pose nghi. */
export function restWorldPositions(profile) {
  return computeFkWorld(profile, {}).pos;
}

// --- Chain (theo khop) -------------------------------------------------------
/**
 * normalizeChainSpec(profile, spec) — chuan hoa chain ve dang khop.
 * spec dang khop: {name, rootBone, midBone, endBone, pole?, poleDistance?}.
 * spec dang 10: {name?, root, mid, end, effector, pole?} -> rootBone=mid,
 *   midBone=end, endBone=effector.
 * Tra {name, rootBone, midBone, endBone, rootPos, lengths, restDirA,
 *   restDirB, pole, poleDistance}.
 */
export function normalizeChainSpec(profile, spec) {
  checkProfile(profile);
  if (!spec || typeof spec !== 'object') throw new Error('ikfk-global: chain spec phai la object');
  let rootBone, midBone, endBone;
  if (spec.effector) {
    rootBone = spec.mid; midBone = spec.end; endBone = spec.effector;
  } else {
    rootBone = spec.rootBone || spec.root;
    midBone = spec.midBone || spec.mid;
    endBone = spec.endBone || spec.end;
  }
  if (!rootBone || !midBone || !endBone) {
    throw new Error('ikfk-global: chain can co du root/mid/end (hoac root/mid/end/effector kieu 10)');
  }
  const rest = restWorldPositions(profile);
  if (!rest[rootBone] || !rest[midBone] || !rest[endBone]) {
    throw new Error(`ikfk-global: chain ${spec.name || ''} co xuong khong co trong profile`);
  }
  const rootPos = [...rest[rootBone]];
  const midRest = rest[midBone], endRest = rest[endBone];
  const lenA = dist(midRest, rootPos);
  const lenB = dist(endRest, midRest);
  if (lenA < 1e-9 || lenB < 1e-9) {
    throw new Error(`ikfk-global: chain ${spec.name || ''} co doan xuong do dai ~0`);
  }
  return {
    name: spec.name || `${rootBone}-${endBone}`,
    rootBone, midBone, endBone,
    rootPos,
    lengths: [lenA, lenB],
    restDirA: norm(sub(midRest, rootPos)),
    restDirB: norm(sub(endRest, midRest)),
    pole: spec.pole ? checkVec(spec.pole, 'chain.pole') : null,
    poleDistance: Number.isFinite(spec.poleDistance) && spec.poleDistance > 0 ? spec.poleDistance : 0.3,
  };
}

// --- Two-bone solve (ban sao cuc bo cua 10) ----------------------------------
function solveTwoBone(rootPos, targetPos, polePos, lenA, lenB) {
  const toTarget = sub(targetPos, rootPos);
  const dRaw = len(toTarget);
  const maxReach = lenA + lenB;
  const minReach = Math.abs(lenA - lenB);
  let d = dRaw, reachable = true, clamped = false;
  if (dRaw > maxReach) { d = maxReach; reachable = false; clamped = true; }
  else if (dRaw < Math.max(minReach, 1e-9)) { d = Math.max(minReach, 1e-9); reachable = false; clamped = true; }
  const axis = dRaw < 1e-12 ? [0, 0, 1] : norm(toTarget);
  const target = add(rootPos, scaleV(axis, d));
  const bend = polePos ? poleDir(rootPos, target, polePos) : poleDir(rootPos, target, add(rootPos, [0, 0, 1]));
  const cosA = clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1);
  const angleA = Math.acos(cosA);
  const midPos = add(rootPos, add(scaleV(axis, lenA * Math.cos(angleA)), scaleV(bend, lenA * Math.sin(angleA))));
  return { midPos, endPos: [...target], target, reachable, clamped };
}
function poleDir(rootPos, targetPos, polePos) {
  const axis = norm(sub(targetPos, rootPos));
  const w = sub(sub(polePos, rootPos), scaleV(axis, dot(sub(polePos, rootPos), axis)));
  if (len(w) < 1e-9) {
    const alt = Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    return norm(sub(alt, scaleV(axis, dot(alt, axis))));
  }
  return norm(w);
}
/** derivePolePos — pole nam theo huong gap cua khop giua (tu FK). */
export function derivePolePos(rootPos, midPos, endPos, distance = 0.3) {
  const axis = norm(sub(endPos, rootPos));
  const w = sub(sub(midPos, rootPos), scaleV(axis, dot(sub(midPos, rootPos), axis)));
  const dir = len(w) < 1e-9 ? poleDir(rootPos, endPos, add(rootPos, [0, 0, 1])) : norm(w);
  return add(midPos, scaleV(dir, distance));
}

// --- Snap FK <-> IK ----------------------------------------------------------
/**
 * snapFkToIk(profile, pose, chain) — tu pose FK suy ra IK target + pole.
 * Target = vi tri world cua endBone (chinh xac); pole TU DONG khop huong
 * gap cua khop giua FK (460) — de round-trip FK->IK->FK khong lech; chi
 * dung chain.pole co dinh khi huong gap FK suy bien (khuyu thang hang).
 * Tra them effectorScale (world).
 */
export function snapFkToIk(profile, pose, chain) {
  checkProfile(profile);
  const fk = computeFkWorld(profile, pose || {});
  const rootPos = fk.pos[chain.rootBone];
  const midPos = fk.pos[chain.midBone];
  const endPos = fk.pos[chain.endBone];
  if (!rootPos || !midPos || !endPos) throw new Error('ikfk-global: snapFkToIk thieu xuong chain trong FK');
  let polePos = derivePolePos(rootPos, midPos, endPos, chain.poleDistance);
  if (!Number.isFinite(polePos[0] + polePos[1] + polePos[2])) polePos = chain.pole ? [...chain.pole] : polePos;
  // Kiem tra suy bien: khop giua nam tren truc root->target thi huong gap
  // khong xac dinh — dung chain.pole co dinh (neu co).
  const axis = norm(sub(endPos, rootPos));
  const w = sub(sub(midPos, rootPos), scaleV(axis, dot(sub(midPos, rootPos), axis)));
  if (len(w) < 1e-9 && chain.pole) polePos = [...chain.pole];
  return {
    chain: chain.name,
    targetPos: [...endPos],
    polePos,
    endPos: [...endPos],
    midPos: [...midPos],
    rootPos: [...rootPos],
    effectorScale: [...(fk.scale[chain.endBone] || [1, 1, 1])],
    reachable: true,
    maxDeviationDeg: 0,
    maxPosErrMm: 0,
  };
}

/**
 * snapIkToFk(profile, pose, chain, ikTarget) — tu IK target suy ra pose FK.
 * ikTarget = {pos, polePos?}. Goc goc (root) cua chain lay tu pose hien tai
 * (de tinh dung vi tri world cua khop goc). Tra pose moi + do lech tu kiem
 * (FK lai pose moi so voi loi giai IK) + reachable/clamped.
 */
export function snapIkToFk(profile, pose, chain, ikTarget) {
  checkProfile(profile);
  if (!ikTarget || !ikTarget.pos) throw new Error('ikfk-global: snapIkToFk can ikTarget.pos');
  const targetPos = checkVec(ikTarget.pos, 'ikTarget.pos');
  const fk = computeFkWorld(profile, pose || {});
  const rootPosNow = fk.pos[chain.rootBone];
  if (!rootPosNow) throw new Error('ikfk-global: snapIkToFk thieu rootBone trong FK');
  const polePos = ikTarget.polePos ? [...ikTarget.polePos]
    : (chain.pole ? [...chain.pole] : derivePolePos(rootPosNow, fk.pos[chain.midBone], targetPos, chain.poleDistance));
  // Do dai hieu dung: scale xuong keo dai doan xuong (offset con scale theo
  // worldScale cua parent). len' = len * |worldScale(bone) . restDir|.
  const effLenA = chain.lengths[0] * len(mulComp(fk.scale[chain.rootBone] || [1, 1, 1], chain.restDirA));
  const effLenB = chain.lengths[1] * len(mulComp(fk.scale[chain.midBone] || [1, 1, 1], chain.restDirB));
  const [lenA, lenB] = [effLenA, effLenB];
  const solved = solveTwoBone(rootPosNow, targetPos, polePos, lenA, lenB);
  const dirA = norm(sub(solved.midPos, rootPosNow));
  const dirB = norm(sub(solved.endPos, solved.midPos));
  // World rotation cua rootBone: align(restDirA -> dirA); local = parent^T * world.
  const byName = new Map(profile.bones.map((b) => [b.name, b]));
  const parentName = byName.get(chain.rootBone)?.parent || null;
  const parentRot = parentName ? fk.rot[parentName] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const rRootWorld = alignMat(chain.restDirA, dirA);
  const rRootLocal = matMul(matTranspose(parentRot), rRootWorld);
  const rMidWorld = alignMat(chain.restDirB, dirB);
  const rMidLocal = matMul(matTranspose(rRootWorld), rMidWorld);
  const nextPose = JSON.parse(JSON.stringify(pose || {}));
  nextPose[chain.rootBone] = { ...(nextPose[chain.rootBone] || {}), rotDeg: matToEuler(rRootLocal), pos: [...rootPosNow] };
  nextPose[chain.midBone] = { ...(nextPose[chain.midBone] || {}), rotDeg: matToEuler(rMidLocal), pos: [...solved.midPos] };
  nextPose[chain.endBone] = { ...(nextPose[chain.endBone] || {}), rotDeg: [0, 0, 0], pos: [...solved.endPos] };
  // Tu kiem: FK lai pose moi, so vi tri khop voi loi giai IK.
  const fk2 = computeFkWorld(profile, nextPose);
  const midErrMm = dist(fk2.pos[chain.midBone], solved.midPos) * 1000;
  const endErrMm = dist(fk2.pos[chain.endBone], solved.endPos) * 1000;
  // Lech voi target GOC (truoc clamp): khi target ngoai tam voi thi day la
  // sai so that cua effector; khi target trong tam voi thi ~0.
  const targetErrMm = dist(fk2.pos[chain.endBone], targetPos) * 1000;
  const dirA2 = norm(sub(fk2.pos[chain.midBone], fk2.pos[chain.rootBone]));
  const dirB2 = norm(sub(fk2.pos[chain.endBone], fk2.pos[chain.midBone]));
  const maxDeviationDeg = Math.max(angleBetweenDeg(dirA, dirA2), angleBetweenDeg(dirB, dirB2));
  return {
    chain: chain.name,
    pose: nextPose,
    solved,
    reachable: solved.reachable,
    clamped: solved.clamped,
    maxDeviationDeg,
    maxPosErrMm: Math.max(midErrMm, endErrMm, targetErrMm),
    targetErrMm,
  };
}

/**
 * poseDirectionDeviationDeg(profile, poseA, poseB, chain) — goc lech lon nhat
 * giua huong 2 doan xuong cua chain o 2 pose (do mat twist / clamp khi
 * snap nguoc). Dung de do round-trip FK->IK->FK.
 */
export function poseDirectionDeviationDeg(profile, poseA, poseB, chain) {
  const fa = computeFkWorld(profile, poseA || {});
  const fb = computeFkWorld(profile, poseB || {});
  const dirA1 = norm(sub(fa.pos[chain.midBone], fa.pos[chain.rootBone]));
  const dirA2 = norm(sub(fb.pos[chain.midBone], fb.pos[chain.rootBone]));
  const dirB1 = norm(sub(fa.pos[chain.endBone], fa.pos[chain.midBone]));
  const dirB2 = norm(sub(fb.pos[chain.endBone], fb.pos[chain.midBone]));
  return Math.max(angleBetweenDeg(dirA1, dirA2), angleBetweenDeg(dirB1, dirB2));
}

/** poseEndErrorMm(profile, poseA, poseB, chain) — lech vi tri effector (mm). */
export function poseEndErrorMm(profile, poseA, poseB, chain) {
  const fa = computeFkWorld(profile, poseA || {});
  const fb = computeFkWorld(profile, poseB || {});
  return dist(fa.pos[chain.endBone], fb.pos[chain.endBone]) * 1000;
}

// --- Global FK Control (394) + Master Control (395) --------------------------
/**
 * createGlobalFkControl(opts) — control TRS ap cho toan rig qua root.
 * {name, position:[x,y,z], rotationDeg:[x,y,z], scale:[sx,sy,sz]}.
 * Chi doi root (hips): xoay/dich/chuyen vi tri root; do dai xuong KHONG doi.
 */
export function createGlobalFkControl(opts = {}) {
  return {
    name: opts.name || 'GlobalFK',
    position: opts.position ? checkVec(opts.position, 'control.position') : [0, 0, 0],
    rotationDeg: opts.rotationDeg ? checkVec(opts.rotationDeg, 'control.rotationDeg') : [0, 0, 0],
    scale: opts.scale ? checkVec(opts.scale, 'control.scale') : [1, 1, 1],
  };
}
export function createMasterControl(opts = {}) {
  return { ...createGlobalFkControl(opts), name: opts.name || 'Master', master: true };
}
function applyTrsToHips(profile, pose, control, { scaleHipsPos }) {
  checkProfile(profile);
  const fk = computeFkWorld(profile, pose || {});
  const rootBone = profile.bones[0].name; // root = hips (bone dau tien, parent null)
  const hipsPos = fk.pos[rootBone];
  const hipsRot = fk.rot[rootBone];
  const R = eulerToMat(control.rotationDeg);
  const p = scaleHipsPos ? mulComp(hipsPos, control.scale) : [...hipsPos];
  const newPos = add(matVec(R, p), control.position);
  const newRot = matMul(R, hipsRot);
  const nextPose = JSON.parse(JSON.stringify(pose || {}));
  nextPose[rootBone] = { ...(nextPose[rootBone] || {}), rotDeg: matToEuler(newRot), pos: newPos };
  const movedMm = dist(newPos, hipsPos) * 1000;
  return { pose: nextPose, movedMm, rootBone, newPos, newRotDeg: matToEuler(newRot) };
}
/**
 * applyGlobalFkControl(profile, pose, control) (394) — TRS len root.
 * scale o day scale VI TRI root (quanh goc toa do), khong scale do dai xuong.
 */
export function applyGlobalFkControl(profile, pose, control) {
  const out = applyTrsToHips(profile, pose, control, { scaleHipsPos: true });
  return { ...out, kind: 'global' };
}
/**
 * applyMasterControl(profile, pose, master) (395) — TRS + scale toan rig.
 * Tra {profile: profile moi (offset xuong da scale), pose: pose moi
 * (root xoay/dich, KHONG scale lai vi tri vi profile da scale)}.
 * lengthM scale theo trung binh nhan cua |scale| (chinh xac khi scale deu).
 */
export function applyMasterControl(profile, pose, master) {
  checkProfile(profile);
  const s = master.scale || [1, 1, 1];
  const sMean = Math.cbrt(Math.abs(s[0] * s[1] * s[2])) || 1;
  const nextProfile = JSON.parse(JSON.stringify(profile));
  for (const b of nextProfile.bones) {
    b.pos = mulComp([...b.pos], s);
    if (Number.isFinite(b.lengthM)) b.lengthM = b.lengthM * sMean;
  }
  if (Number.isFinite(nextProfile.heightM)) nextProfile.heightM = nextProfile.heightM * sMean;
  const out = applyTrsToHips(nextProfile, pose, master, { scaleHipsPos: false });
  return { profile: nextProfile, pose: out.pose, movedMm: out.movedMm, rootBone: out.rootBone, kind: 'master', scaleFactor: sMean };
}

// --- IK state ------------------------------------------------------------------
/** createIkState(chains) — {targets: {chainName: {pos, polePos, scale, offset}}}. */
export function createIkState(chains = []) {
  const targets = {};
  for (const c of chains) {
    targets[c.name] = { pos: [...c.rootPos], polePos: c.pole ? [...c.pole] : null, scale: [1, 1, 1], offset: [0, 0, 0] };
  }
  return { targets };
}

// --- Scale Matching (452) ------------------------------------------------------
/**
 * matchScaleOnSwitch(profile, pose, ikState, chain, direction)
 * 'fkToIk': scale cua effector (world) -> IK target scale (khong pop).
 * 'ikToFk': target scale -> scale cuc bo cua endBone (chia cho scale cua
 *   parent) de world scale khop. Tra {pose?, ikState?, scaleBefore,
 *   scaleAfter, scaleDelta} — scaleDelta do that (0 = khong pop).
 */
export function matchScaleOnSwitch(profile, pose, ikState, chain, direction) {
  checkProfile(profile);
  const fk = computeFkWorld(profile, pose || {});
  const target = ikState?.targets?.[chain.name];
  if (direction === 'fkToIk') {
    const scaleBefore = [...(fk.scale[chain.endBone] || [1, 1, 1])];
    const nextIk = JSON.parse(JSON.stringify(ikState || { targets: {} }));
    nextIk.targets[chain.name] = { ...(target || {}), scale: [...scaleBefore] };
    return { ikState: nextIk, scaleBefore, scaleAfter: [...scaleBefore], scaleDelta: 0 };
  }
  if (direction === 'ikToFk') {
    const targetScale = target?.scale ? [...target.scale] : [1, 1, 1];
    const byName = new Map(profile.bones.map((b) => [b.name, b]));
    const parentName = byName.get(chain.endBone)?.parent || null;
    const parentScale = parentName ? (fk.scale[parentName] || [1, 1, 1]) : [1, 1, 1];
    const localScale = divComp(targetScale, parentScale);
    const nextPose = JSON.parse(JSON.stringify(pose || {}));
    nextPose[chain.endBone] = { ...(nextPose[chain.endBone] || {}), scale: localScale };
    const fk2 = computeFkWorld(profile, nextPose);
    const scaleAfter = [...(fk2.scale[chain.endBone] || [1, 1, 1])];
    const scaleDelta = Math.max(...scaleAfter.map((v, i) => Math.abs(v - targetScale[i])));
    return { pose: nextPose, scaleBefore: targetScale, scaleAfter, scaleDelta };
  }
  throw new Error("matchScaleOnSwitch: direction phai la 'fkToIk' hoac 'ikToFk'");
}

// --- Offset Matching (454) -----------------------------------------------------
/** computeSwitchOffset(endPos, targetPos) — offset target - khop (world). */
export function computeSwitchOffset(endPos, targetPos) {
  return sub(checkVec(targetPos, 'targetPos'), checkVec(endPos, 'endPos'));
}
/** applySwitchOffset(endPos, offset) — vi tri target = khop + offset. */
export function applySwitchOffset(endPos, offset) {
  return add(checkVec(endPos, 'endPos'), checkVec(offset, 'offset'));
}
/**
 * matchOffsetOnSwitch(profile, pose, ikState, chain, direction)
 * 'fkToIk': luu offset = target - endPos FK vao ikState (giu nguyen khi
 *   switch, khong snap target ve khop). 'ikToFk': tra effectiveTargetPos =
 *   target - offset (target that de snap FK khong lech).
 */
export function matchOffsetOnSwitch(profile, pose, ikState, chain, direction) {
  checkProfile(profile);
  const fk = computeFkWorld(profile, pose || {});
  const target = ikState?.targets?.[chain.name];
  if (direction === 'fkToIk') {
    const endPos = fk.pos[chain.endBone];
    const targetPos = target?.pos ? [...target.pos] : [...endPos];
    const offset = computeSwitchOffset(endPos, targetPos);
    const nextIk = JSON.parse(JSON.stringify(ikState || { targets: {} }));
    nextIk.targets[chain.name] = { ...(target || {}), pos: targetPos, offset: [...offset] };
    return { ikState: nextIk, offset, endPos: [...endPos], targetPos };
  }
  if (direction === 'ikToFk') {
    const offset = target?.offset ? [...target.offset] : [0, 0, 0];
    const targetPos = target?.pos ? [...target.pos] : [...(fk.pos[chain.endBone] || [0, 0, 0])];
    const effectiveTargetPos = sub(targetPos, offset);
    return { effectiveTargetPos, offset, targetPos };
  }
  throw new Error("matchOffsetOnSwitch: direction phai la 'fkToIk' hoac 'ikToFk'");
}

// --- Auto Pole Matching (460) --------------------------------------------------
/**
 * autoMatchPole(profile, pose, chain) — pole tu FK: huong gap cua khop giua
 * (thanh phan vuong goc voi truc root->target) lam huong pole; giai IK voi
 * pole do roi do lech huong khuyu so voi FK goc (do).
 */
export function autoMatchPole(profile, pose, chain) {
  const fk = computeFkWorld(profile, pose || {});
  const rootPos = fk.pos[chain.rootBone];
  const midPos = fk.pos[chain.midBone];
  const endPos = fk.pos[chain.endBone];
  const polePos = derivePolePos(rootPos, midPos, endPos, chain.poleDistance);
  const snapped = snapIkToFk(profile, pose, chain, { pos: endPos, polePos });
  const fk2 = computeFkWorld(profile, snapped.pose);
  const axis = norm(sub(endPos, rootPos));
  const bendFk = norm(sub(sub(midPos, rootPos), scaleV(axis, dot(sub(midPos, rootPos), axis))));
  const bendIk = norm(sub(sub(fk2.pos[chain.midBone], rootPos), scaleV(axis, dot(sub(fk2.pos[chain.midBone], rootPos), axis))));
  return {
    chain: chain.name,
    polePos,
    elbowDirDeviationDeg: angleBetweenDeg(bendFk, bendIk),
    maxPosErrMm: snapped.maxPosErrMm,
    reachable: snapped.reachable,
  };
}

// --- Auto Snap on Switch (445 + 461) -------------------------------------------
/**
 * switchModeAuto(profile, pose, ikState, chains, from, to, opts)
 * Tu snap TAT CA chain khi doi mode (khong can bam nut tung chain).
 * opts: {matchScale?: boolean} — kem scale matching (452) khi switch.
 * Tra {mode, pose, ikState, perChain, maxDeviationDeg, maxPosErrMm,
 *   autoSnapped: true}. Round-trip FK->IK->FK do that qua
 *   poseDirectionDeviationDeg (mat twist / clamp).
 */
export function switchModeAuto(profile, pose, ikState, chains, from, to, opts = {}) {
  checkProfile(profile);
  if (!['fk', 'ik'].includes(from) || !['fk', 'ik'].includes(to)) {
    throw new Error("switchModeAuto: from/to phai la 'fk' hoac 'ik'");
  }
  if (from === to) {
    return { mode: to, pose: JSON.parse(JSON.stringify(pose || {})), ikState: JSON.parse(JSON.stringify(ikState || { targets: {} })), perChain: [], maxDeviationDeg: 0, maxPosErrMm: 0, autoSnapped: true, note: 'doi mode giong nhau, khong snap' };
  }
  const perChain = [];
  let nextPose = JSON.parse(JSON.stringify(pose || {}));
  let nextIk = JSON.parse(JSON.stringify(ikState || { targets: {} }));
  if (!nextIk.targets) nextIk.targets = {};
  if (to === 'ik') {
    let maxDev = 0, maxErr = 0;
    for (const chain of chains) {
      const snap = snapFkToIk(profile, nextPose, chain);
      nextIk.targets[chain.name] = {
        ...(nextIk.targets[chain.name] || {}),
        pos: [...snap.targetPos],
        polePos: [...snap.polePos],
      };
      if (opts.matchScale) {
        const m = matchScaleOnSwitch(profile, nextPose, nextIk, chain, 'fkToIk');
        nextIk = m.ikState;
      }
      // Kiem chung that: snap nguoc roi do lech (khong bao 0 dinh nghia).
      const back = snapIkToFk(profile, nextPose, chain, { pos: snap.targetPos, polePos: snap.polePos });
      const dev = poseDirectionDeviationDeg(profile, nextPose, back.pose, chain);
      const err = poseEndErrorMm(profile, nextPose, back.pose, chain);
      maxDev = Math.max(maxDev, dev, back.maxDeviationDeg);
      maxErr = Math.max(maxErr, err, back.maxPosErrMm);
      perChain.push({ chain: chain.name, targetPos: [...snap.targetPos], maxDeviationDeg: dev, maxPosErrMm: err });
    }
    return { mode: 'ik', pose: nextPose, ikState: nextIk, perChain, maxDeviationDeg: maxDev, maxPosErrMm: maxErr, autoSnapped: true };
  }
  // to === 'fk'
  let maxDev = 0, maxErr = 0;
  for (const chain of chains) {
    const target = nextIk.targets[chain.name];
    if (!target || !target.pos) {
      perChain.push({ chain: chain.name, skipped: true, reason: 'khong co IK target' });
      continue;
    }
    const off = matchOffsetOnSwitch(profile, nextPose, nextIk, chain, 'ikToFk');
    const snapped = snapIkToFk(profile, nextPose, chain, { pos: off.effectiveTargetPos, polePos: target.polePos });
    const roundTripDev = poseDirectionDeviationDeg(profile, pose || {}, snapped.pose, chain);
    const endErr = poseEndErrorMm(profile, pose || {}, snapped.pose, chain);
    nextPose = snapped.pose;
    if (opts.matchScale) {
      const m = matchScaleOnSwitch(profile, nextPose, nextIk, chain, 'ikToFk');
      nextPose = m.pose;
    }
    maxDev = Math.max(maxDev, roundTripDev, snapped.maxDeviationDeg);
    maxErr = Math.max(maxErr, endErr, snapped.maxPosErrMm);
    perChain.push({ chain: chain.name, maxDeviationDeg: roundTripDev, maxPosErrMm: endErr, reachable: snapped.reachable, clamped: snapped.clamped });
  }
  return { mode: 'fk', pose: nextPose, ikState: nextIk, perChain, maxDeviationDeg: maxDev, maxPosErrMm: maxErr, autoSnapped: true };
}

// --- Prevent Scale Pop (473) ---------------------------------------------------
/**
 * switchModeNoScalePop(profile, pose, ikState, chains, from, to)
 * = switchModeAuto + scale matching ca 2 chieu; do scale cua effector
 * truoc/sau switch. Tra them scaleDeltaBefore/After (do that) va
 * scalePopPrevented (true khi scaleDeltaAfter < 1e-9).
 */
export function switchModeNoScalePop(profile, pose, ikState, chains, from, to) {
  const measureScales = (p, ik) => {
    const out = {};
    const fk = computeFkWorld(profile, p || {});
    for (const chain of chains) {
      out[chain.name] = from === 'fk'
        ? [...(fk.scale[chain.endBone] || [1, 1, 1])]
        : [...(ik?.targets?.[chain.name]?.scale || [1, 1, 1])];
    }
    return out;
  };
  const before = measureScales(pose, ikState);
  const result = switchModeAuto(profile, pose, ikState, chains, from, to, { matchScale: true });
  // Do lai scale sau switch o phia dich.
  let after = {};
  if (to === 'ik') {
    for (const chain of chains) after[chain.name] = [...(result.ikState.targets[chain.name]?.scale || [1, 1, 1])];
  } else {
    const fk2 = computeFkWorld(profile, result.pose);
    for (const chain of chains) after[chain.name] = [...(fk2.scale[chain.endBone] || [1, 1, 1])];
  }
  let scaleDeltaBefore = 0, scaleDeltaAfter = 0;
  for (const chain of chains) {
    const b = before[chain.name], a = after[chain.name];
    // scaleDeltaBefore: do lech giua 2 phia truoc switch (FK scale vs IK scale).
    const other = from === 'fk'
      ? [...(ikState?.targets?.[chain.name]?.scale || [1, 1, 1])]
      : [...(computeFkWorld(profile, pose || {}).scale[chain.endBone] || [1, 1, 1])];
    scaleDeltaBefore = Math.max(scaleDeltaBefore, ...b.map((v, i) => Math.abs(v - other[i])));
    scaleDeltaAfter = Math.max(scaleDeltaAfter, ...b.map((v, i) => Math.abs(v - a[i])));
  }
  return { ...result, scaleBefore: before, scaleAfter: after, scaleDeltaBefore, scaleDeltaAfter, scalePopPrevented: scaleDeltaAfter < 1e-9 };
}

// --- Clip sampling -------------------------------------------------------------
/** clipTimes(clip) — tap hop times (sap xep) cua tat ca track. */
export function clipTimes(clip) {
  const set = new Set();
  for (const tr of Object.values(clip?.tracks || {})) {
    for (const t of tr.times || []) set.add(t);
  }
  return [...set].sort((a, b) => a - b);
}
function sampleTrackAt(times, values, t, isAngle) {
  if (!times || times.length === 0) return null;
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[values.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i] || 1);
  return values[i].map((v, k) => (isAngle ? lerpAngleDeg(v, values[i + 1][k], u) : lerp(v, values[i + 1][k], u)));
}
/** sampleClipRotations(clip, time) — {bone: {rotDeg}} noi suy Euler. */
export function sampleClipRotations(clip, time) {
  const out = {};
  for (const [bone, tr] of Object.entries(clip?.tracks || {})) {
    if (!tr.rotationsDeg) continue;
    const r = sampleTrackAt(tr.times, tr.rotationsDeg, time, true);
    if (r) out[bone] = { rotDeg: r };
  }
  return out;
}
/**
 * sampleClipPose(clip, profile, time) — local pose + hips pos (neu track
 * hips co positions). Dung de bake/match.
 */
export function sampleClipPose(clip, profile, time) {
  const pose = sampleClipRotations(clip, time);
  const hipsTrack = clip?.tracks?.hips || clip?.tracks?.[profile?.bones?.[0]?.name];
  if (hipsTrack?.positions) {
    const p = sampleTrackAt(hipsTrack.times, hipsTrack.positions, time, false);
    if (p) {
      const rootBone = profile?.bones?.[0]?.name || 'hips';
      pose[rootBone] = { ...(pose[rootBone] || { rotDeg: [0, 0, 0] }), pos: p };
    }
  }
  // Giu scale neu pose goc co (clip khong luu scale -> mac dinh khong set).
  return pose;
}

// --- Bake FK to IK (492) -------------------------------------------------------
/**
 * bakeFkToIk(clip, profile, chains, opts) — bake tung frame FK clip thanh
 * IK clip {tracks: {<chain>_target: {times, positions},
 * <chain>_pole: {times, positions}}}. Kiem chung bang cach snap nguoc
 * IK->FK tung frame va do lech effector (mm) + goc (do).
 */
export function bakeFkToIk(clip, profile, chains, opts = {}) {
  checkProfile(profile);
  if (!clip || !clip.tracks) throw new Error('bakeFkToIk: can clip co tracks');
  const times = clipTimes(clip);
  if (times.length === 0) throw new Error('bakeFkToIk: clip khong co keyframe nao');
  const tracks = {};
  for (const chain of chains) {
    tracks[`${chain.name}_target`] = { times: [...times], positions: [] };
    tracks[`${chain.name}_pole`] = { times: [...times], positions: [] };
  }
  let maxDev = 0, maxErr = 0;
  for (const t of times) {
    const pose = sampleClipPose(clip, profile, t);
    for (const chain of chains) {
      const snap = snapFkToIk(profile, pose, chain);
      tracks[`${chain.name}_target`].positions.push(snap.targetPos.map((v) => +v.toFixed(6)));
      tracks[`${chain.name}_pole`].positions.push(snap.polePos.map((v) => +v.toFixed(6)));
      const back = snapIkToFk(profile, pose, chain, { pos: snap.targetPos, polePos: snap.polePos });
      const dev = poseDirectionDeviationDeg(profile, pose, back.pose, chain);
      const err = poseEndErrorMm(profile, pose, back.pose, chain);
      maxDev = Math.max(maxDev, dev, back.maxDeviationDeg);
      maxErr = Math.max(maxErr, err, back.maxPosErrMm);
    }
  }
  const ikClip = {
    name: `${clip.name || 'Clip'}_IK`,
    duration: times[times.length - 1],
    fps: clip.fps || 30,
    procedural: false,
    bakedFrom: clip.name || null,
    bakedBy: 'ikfk-global/492',
    tracks,
  };
  return { clip: ikClip, frames: times.length, chains: chains.map((c) => c.name), maxDeviationDeg: maxDev, maxPosErrMm: maxErr };
}

/**
 * bakeIkToFk(ikClip, profile, chains, opts) — nguoc 492: tu IK target keys
 * bake thanh FK clip (rotation tracks). opts.basePose: pose nen cho xuong
 * ngoai chain (mac dinh pose nghi).
 */
export function bakeIkToFk(ikClip, profile, chains, opts = {}) {
  checkProfile(profile);
  if (!ikClip || !ikClip.tracks) throw new Error('bakeIkToFk: can clip co tracks');
  const times = clipTimes(ikClip);
  if (times.length === 0) throw new Error('bakeIkToFk: clip khong co keyframe nao');
  const basePose = opts.basePose || {};
  const boneTracks = {};
  let maxDev = 0, maxErr = 0;
  for (const t of times) {
    let pose = JSON.parse(JSON.stringify(basePose));
    for (const chain of chains) {
      const targetTrack = ikClip.tracks[`${chain.name}_target`];
      const poleTrack = ikClip.tracks[`${chain.name}_pole`];
      if (!targetTrack) continue;
      const targetPos = sampleTrackAt(targetTrack.times, targetTrack.positions, t, false);
      const polePos = poleTrack ? sampleTrackAt(poleTrack.times, poleTrack.positions, t, false) : null;
      const snapped = snapIkToFk(profile, pose, chain, { pos: targetPos, polePos });
      pose = snapped.pose;
      maxDev = Math.max(maxDev, snapped.maxDeviationDeg);
      maxErr = Math.max(maxErr, snapped.maxPosErrMm);
    }
    const fk = computeFkWorld(profile, pose);
    for (const bone of profile.bones) {
      if (!boneTracks[bone.name]) boneTracks[bone.name] = { times: [...times], rotationsDeg: [] };
      // Euler local cua bone = matToEuler(R_parent^T * R_world).
      const parentName = bone.parent;
      const parentRot = parentName ? fk.rot[parentName] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      const local = matMul(matTranspose(parentRot), fk.rot[bone.name]);
      boneTracks[bone.name].rotationsDeg.push(matToEuler(local).map((v) => +v.toFixed(4)));
    }
    // Hips positions (root motion) = vi tri world cua root o frame nay.
    const rootBone = profile.bones[0].name;
    if (!boneTracks[rootBone].positions) boneTracks[rootBone].positions = [];
    boneTracks[rootBone].positions.push(fk.pos[rootBone].map((v) => +v.toFixed(5)));
  }
  const fkClip = {
    name: `${ikClip.name || 'Clip'}_FK`,
    duration: times[times.length - 1],
    fps: ikClip.fps || 30,
    procedural: false,
    bakedFrom: ikClip.name || null,
    bakedBy: 'ikfk-global/492-rev',
    tracks: boneTracks,
  };
  return { clip: fkClip, frames: times.length, chains: chains.map((c) => c.name), maxDeviationDeg: maxDev, maxPosErrMm: maxErr };
}

// --- Bake Both Systems (493) ---------------------------------------------------
/**
 * bakeBothSystems(fkClip, ikClip, profile, chains) — 1 clip chua ca track
 * FK (rotationsDeg) + track IK (positions), chung timeline (times cua FK).
 * IK track duoc resample ve timeline FK. Kiem chung: FK->IK tung frame
 * so voi IK track (mm).
 */
export function bakeBothSystems(fkClip, ikClip, profile, chains) {
  checkProfile(profile);
  if (!fkClip?.tracks || !ikClip?.tracks) throw new Error('bakeBothSystems: can 2 clip co tracks');
  const times = clipTimes(fkClip);
  const tracks = {};
  let fkTrackCount = 0;
  for (const [bone, tr] of Object.entries(fkClip.tracks)) {
    tracks[bone] = JSON.parse(JSON.stringify(tr));
    fkTrackCount++;
  }
  let ikTrackCount = 0;
  for (const chain of chains) {
    for (const kind of ['target', 'pole']) {
      const key = `${chain.name}_${kind}`;
      const src = ikClip.tracks[key];
      if (!src) continue;
      const positions = times.map((t) => sampleTrackAt(src.times, src.positions, t, false).map((v) => +v.toFixed(6)));
      tracks[key] = { times: [...times], positions };
      ikTrackCount++;
    }
  }
  // Kiem chung: FK->IK tung frame so voi IK track da resample.
  let maxErr = 0;
  for (const t of times) {
    const pose = sampleClipPose(fkClip, profile, t);
    for (const chain of chains) {
      const snap = snapFkToIk(profile, pose, chain);
      const baked = tracks[`${chain.name}_target`];
      if (!baked) continue;
      const idx = times.indexOf(t);
      const err = dist(snap.targetPos, baked.positions[idx]) * 1000;
      maxErr = Math.max(maxErr, err);
    }
  }
  const clip = {
    name: `${fkClip.name || 'Clip'}_Both`,
    duration: times[times.length - 1],
    fps: fkClip.fps || 30,
    procedural: false,
    bakedBoth: true,
    bakedBy: 'ikfk-global/493',
    tracks,
  };
  return { clip, frames: times.length, fkTrackCount, ikTrackCount, timesMatch: true, maxPosErrMm: maxErr };
}

// --- Match frame / range / entire (496 / 498 / 499) ----------------------------
function matchFrameAt(clip, profile, chains, time, direction, basePose) {
  if (direction === 'fkToIk') {
    const pose = sampleClipPose(clip, profile, time);
    const perChain = [];
    let maxDev = 0, maxErr = 0;
    for (const chain of chains) {
      const snap = snapFkToIk(profile, pose, chain);
      // Kiem chung that: snap nguoc IK->FK roi do lech huong doan + vi tri
      // effector so voi pose FK goc (khong bao 0 theo dinh nghia).
      const back = snapIkToFk(profile, pose, chain, { pos: snap.targetPos, polePos: snap.polePos });
      const dev = poseDirectionDeviationDeg(profile, pose, back.pose, chain);
      const err = poseEndErrorMm(profile, pose, back.pose, chain);
      maxDev = Math.max(maxDev, dev, back.maxDeviationDeg);
      maxErr = Math.max(maxErr, err, back.maxPosErrMm);
      perChain.push({ chain: chain.name, targetPos: snap.targetPos, polePos: snap.polePos, maxDeviationDeg: dev, maxPosErrMm: err });
    }
    return { time, pose, perChain, maxDeviationDeg: maxDev, maxPosErrMm: maxErr, direction };
  }
  // ikToFk
  let pose = JSON.parse(JSON.stringify(basePose || {}));
  const perChain = [];
  let maxDev = 0, maxErr = 0;
  for (const chain of chains) {
    const targetTrack = clip.tracks[`${chain.name}_target`];
    const poleTrack = clip.tracks[`${chain.name}_pole`];
    if (!targetTrack) { perChain.push({ chain: chain.name, skipped: true }); continue; }
    const targetPos = sampleTrackAt(targetTrack.times, targetTrack.positions, time, false);
    const polePos = poleTrack ? sampleTrackAt(poleTrack.times, poleTrack.positions, time, false) : null;
    const snapped = snapIkToFk(profile, pose, chain, { pos: targetPos, polePos });
    pose = snapped.pose;
    maxDev = Math.max(maxDev, snapped.maxDeviationDeg);
    maxErr = Math.max(maxErr, snapped.maxPosErrMm);
    perChain.push({ chain: chain.name, maxDeviationDeg: snapped.maxDeviationDeg, maxPosErrMm: snapped.maxPosErrMm, reachable: snapped.reachable });
  }
  return { time, pose, perChain, maxDeviationDeg: maxDev, maxPosErrMm: maxErr, direction };
}
/** matchSelectedFrame (496) — match tai 1 frame (index trong timeline). */
export function matchSelectedFrame(clip, profile, chains, frameIndex, direction, opts = {}) {
  const times = clipTimes(clip);
  if (frameIndex < 0 || frameIndex >= times.length) {
    throw new Error(`matchSelectedFrame: frameIndex ${frameIndex} ngoai [0, ${times.length - 1}]`);
  }
  const out = matchFrameAt(clip, profile, chains, times[frameIndex], direction, opts.basePose);
  return { ...out, frameIndex };
}
/** matchAnimationRange (498) — match cac frame [startFrame, endFrame]. */
export function matchAnimationRange(clip, profile, chains, startFrame, endFrame, direction, opts = {}) {
  const times = clipTimes(clip);
  const s = Math.max(0, startFrame), e = Math.min(times.length - 1, endFrame);
  if (s > e) throw new Error('matchAnimationRange: startFrame > endFrame (sau clamp)');
  const frames = [];
  let maxDev = 0, maxErr = 0;
  for (let i = s; i <= e; i++) {
    const r = matchFrameAt(clip, profile, chains, times[i], direction, opts.basePose);
    frames.push({ frameIndex: i, ...r });
    maxDev = Math.max(maxDev, r.maxDeviationDeg);
    maxErr = Math.max(maxErr, r.maxPosErrMm);
  }
  return { frames, frameCount: frames.length, startFrame: s, endFrame: e, maxDeviationDeg: maxDev, maxPosErrMm: maxErr, direction };
}
/** matchEntireAnimation (499) — match toan bo frame cua clip. */
export function matchEntireAnimation(clip, profile, chains, direction, opts = {}) {
  const times = clipTimes(clip);
  return matchAnimationRange(clip, profile, chains, 0, times.length - 1, direction, opts);
}

// --- Batch IK/FK Conversion (500) ----------------------------------------------
/**
 * batchIkFkConversion(jobs, profile, chains) — jobs: [{clip, direction,
 *   name?}]. direction 'fkToIk' -> bakeFkToIk; 'ikToFk' -> bakeIkToFk.
 * Tra {results, totalClips, totalFrames, converted, failed, maxDeviationDeg,
 *   maxPosErrMm}. Job loi thi ghi failed + reason, khong dung ca batch.
 */
export function batchIkFkConversion(jobs, profile, chains) {
  checkProfile(profile);
  if (!Array.isArray(jobs)) throw new Error('batchIkFkConversion: jobs phai la array');
  const results = [];
  let totalFrames = 0, converted = 0, failed = 0;
  let maxDev = 0, maxErr = 0;
  for (const job of jobs) {
    const name = job?.name || job?.clip?.name || 'clip';
    try {
      if (!job?.clip) throw new Error('thieu clip');
      let out;
      if (job.direction === 'fkToIk') out = bakeFkToIk(job.clip, profile, chains, job.opts);
      else if (job.direction === 'ikToFk') out = bakeIkToFk(job.clip, profile, chains, job.opts);
      else throw new Error(`direction khong ho tro: ${job.direction}`);
      totalFrames += out.frames;
      converted++;
      maxDev = Math.max(maxDev, out.maxDeviationDeg);
      maxErr = Math.max(maxErr, out.maxPosErrMm);
      results.push({ name, direction: job.direction, ok: true, frames: out.frames, clip: out.clip, maxDeviationDeg: out.maxDeviationDeg, maxPosErrMm: out.maxPosErrMm });
    } catch (e) {
      failed++;
      results.push({ name, direction: job?.direction || null, ok: false, reason: e?.message || String(e) });
    }
  }
  return { results, totalClips: jobs.length, totalFrames, converted, failed, maxDeviationDeg: maxDev, maxPosErrMm: maxErr };
}

// --- UI panel ------------------------------------------------------------------
/**
 * registerIkFkGlobal23Panel(root, ctx) — panel IK/FK toan cuc (RIGA 2.3).
 * root: element DOM (hoac document) de gan panel; ctx: {document?, profile,
 *   pose, ikState, chains, clip, onResult?}. Chi tao DOM khi duoc goi;
 *   tra null khi khong co document (node). Khong tu gan vao Rigapro.html.
 * Nut bam goi ham thuan o tren va hien so do that (do lech do/mm, so frame).
 */
export function registerIkFkGlobal23Panel(root, ctx = {}) {
  const doc = ctx.document || (typeof document !== 'undefined' ? document : null);
  if (!doc || !root || typeof doc.createElement !== 'function') return null;
  const mount = root === doc ? doc.body : root;
  if (!mount || typeof mount.appendChild !== 'function') return null;
  const el = doc.createElement('div');
  el.setAttribute('data-panel', 'ikfk-global-23');
  const title = doc.createElement('h3');
  title.textContent = 'IK/FK Global — RIGA 2.3 (394/395/452/454/461/473/492/493/496/498/499/500)';
  el.appendChild(title);
  const out = doc.createElement('pre');
  out.setAttribute('data-out', 'ikfk-global-23');
  out.textContent = 'Chua chay tac vu nao.';
  const show = (label, obj) => {
    const text = `${label}\n${JSON.stringify(obj, null, 2)}`;
    out.textContent = text;
    if (typeof ctx.onResult === 'function') ctx.onResult(label, obj);
  };
  const mkBtn = (label, fn) => {
    const b = doc.createElement('button');
    b.textContent = label;
    b.addEventListener('click', () => {
      try {
        const r = fn();
        show(label, r && typeof r === 'object'
          ? { ok: true, maxDeviationDeg: r.maxDeviationDeg, maxPosErrMm: r.maxPosErrMm, frames: r.frames, frameCount: r.frameCount, converted: r.converted, failed: r.failed, scaleDeltaAfter: r.scaleDeltaAfter, scalePopPrevented: r.scalePopPrevented }
          : { ok: true, result: r });
      } catch (e) {
        show(label, { ok: false, error: e?.message || String(e) });
      }
    });
    el.appendChild(b);
    return b;
  };
  const need = () => {
    if (!ctx.profile || !Array.isArray(ctx.chains)) throw new Error('Panel can ctx.profile + ctx.chains');
    return ctx;
  };
  mkBtn('Auto-switch FK→IK', () => {
    const c = need();
    return switchModeAuto(c.profile, c.pose || {}, c.ikState || createIkState(c.chains), c.chains, 'fk', 'ik', { matchScale: true });
  });
  mkBtn('Auto-switch IK→FK (khong pop scale)', () => {
    const c = need();
    return switchModeNoScalePop(c.profile, c.pose || {}, c.ikState || createIkState(c.chains), c.chains, 'ik', 'fk');
  });
  mkBtn('Bake FK→IK', () => {
    const c = need();
    if (!c.clip) throw new Error('Panel can ctx.clip (FK clip) de bake');
    return bakeFkToIk(c.clip, c.profile, c.chains);
  });
  mkBtn('Bake ca 2 he', () => {
    const c = need();
    if (!c.clip || !c.ikClip) throw new Error('Panel can ctx.clip (FK) + ctx.ikClip (IK) de bake ca 2 he');
    return bakeBothSystems(c.clip, c.ikClip, c.profile, c.chains);
  });
  mkBtn('Match toan animation', () => {
    const c = need();
    if (!c.clip) throw new Error('Panel can ctx.clip de match');
    return matchEntireAnimation(c.clip, c.profile, c.chains, c.direction || 'fkToIk');
  });
  el.appendChild(out);
  mount.appendChild(el);
  return {
    element: el,
    update(nextCtx = {}) { Object.assign(ctx, nextCtx); },
  };
}
