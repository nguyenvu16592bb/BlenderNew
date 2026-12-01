// 33-foot-roll.js — RIGA 2.1 (nhom C)
// Lam gi: FOOT ROLL + chan / cot song / vai / tay / root (humanoid), THUAN:
//   - Foot roll: heelPivot/ballPivot/toePivot, footRollAttribute, heelRaise/
//     toeRaise, bankIn/Out, twist, rock, limit, curve, automation,
//     heelToToeTransfer, presets. Goc roll 0..1: 0-0.33 got, 0.33-0.66 ban
//     chan, 0.66-1 mui chan.
//   - Leg/foot: hip/upperLeg/thigh/knee/lowerLeg/shin/ankle/heel/foot/ball/
//     toe, legFK/IK, legIKFKSwitch (ham blend nhan qua tham so — khong
//     import module 10 cung), kneePole, footTarget, heelControl, toeControl,
//     legStretch/Compression, thighTwist, shinTwist, kneeVolumeCorrection,
//     ankleRotationLimits, footRoll/Bank/Pivot/Plant/Lock, groundContact/
//     heelContact/toeContact, automaticFootPlacement (chan cham dat y=0),
//     footSlidingCorrection (khoa chan tiep dat trong clip), footTrajectory,
//     legBalance, walkingRig.
//   - Spine/torso: pelvis/hip/lowerSpine/upperSpine/midSpine/chest/ribCage/
//     abdomen/waist/lowerBack/upperBack, spineFK/IK (spline qua diem dieu
//     khien), spineStretch/Compression/Bend/Twist, splineRig, curveControl,
//     volumePreservation, chestRotation/Follow, pelvisRotation/Tilt/SideBend,
//     bodyLean/Twist/Balance/CenterOfGravity, torsoAnimationControls.
//   - Shoulder/clavicle: clavicle/shoulder/pivot/rotation/elevation/
//     depression/retraction/protraction/follow/stretch/deformation/
//     weightCorrection/scapula/clavicleIK/FK/automaticShoulderFollow/symmetry.
//   - Arm: upperArm/lowerArm/elbow/wrist/palm/handRoot, armFK/IK,
//     armIKFKSwitch, elbowPole, wristTarget, armStretch/lengthControl/twist,
//     forearmTwist, biceps/triceps deformation (DU LIEU — khong mesh),
//     elbowVolumePreservation, wristRotationLimits, armReachControl.
//   - Root/global: globalMaster/worldControl/characterRoot/mainRoot/
//     centerOfMass/bodyPivot/groundPivot/direction/heightControl/scaleControl/
//     globalPosition/Rotation/ScaleLock/rootMotionController/
//     characterSpaceSwitching.
// Gioi han that:
//   - KHONG DOM, KHONG three, KHONG import. IK/FK switch nhan ham blend qua
//     tham so (opts.blendIkFk) — neu khong co thi dung noi suy Euler cuc bo.
//   - Khong co mesh: biceps/triceps/shoulder deformation, volume correction,
//     weight correction chi la DU LIEU he so (khong bien dang mesh that).
//   - automaticFootPlacement gia dinh mat dat phang y=0, chan tiep dat khi
//     foot_y <= 0.05; footSlidingCorrection chi khoa POSITIONS trong track
//     (khong sua rotations).
//   - Don vi met, do. Khong mutate input.

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpAngleDeg(a, b, t) { const d = ((b - a + 540) % 360) - 180; return a + d * t; }
function setRot(pose, bone, rot) {
  if (!pose[bone]) return pose;
  const cur = isVec3(pose[bone].rotDeg) ? [...pose[bone].rotDeg] : [0, 0, 0];
  pose[bone].rotDeg = [0, 1, 2].map((i) => rot[i] === undefined ? cur[i] : rot[i]);
  return pose;
}
function getRot(pose, bone) {
  return pose[bone] && isVec3(pose[bone].rotDeg) ? [...pose[bone].rotDeg] : [0, 0, 0];
}
function blendPoseLocal(a, b, t) {
  const out = {};
  const names = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const n of names) {
    const ea = a[n], eb = b[n];
    if (!ea) { out[n] = deepCopy(eb); continue; }
    if (!eb) { out[n] = deepCopy(ea); continue; }
    const rotDeg = [0, 1, 2].map((i) => wrapDeg(lerpAngleDeg(ea.rotDeg?.[i] ?? 0, eb.rotDeg?.[i] ?? 0, t)));
    const pos = [0, 1, 2].map((i) => lerp(ea.pos?.[i] ?? 0, eb.pos?.[i] ?? 0, t));
    out[n] = { rotDeg, pos };
  }
  return out;
}

// ================= FOOT ROLL (871-885) =================
export const FOOT_ROLL_PHASES = { heel: [0, 0.33], ball: [0.33, 0.66], toe: [0.66, 1] };
export function footRollAttribute(roll01, opts = {}) {
  const t = clamp(roll01, 0, 1);
  const heel = t < 0.33 ? t / 0.33 : 1;
  const ball = t < 0.33 ? 0 : t < 0.66 ? (t - 0.33) / 0.33 : 1;
  const toe = t < 0.66 ? 0 : (t - 0.66) / 0.34;
  return {
    roll: t,
    heelRaiseDeg: heel * (opts.maxHeelDeg ?? 35),
    ballRaiseDeg: ball * (opts.maxBallDeg ?? 25),
    toeRaiseDeg: toe * (opts.maxToeDeg ?? 40),
    phase: t < 0.33 ? 'heel' : t < 0.66 ? 'ball' : 'toe',
  };
}
export function footRoll(pose, side, roll01, opts = {}) {
  if (!pose || typeof pose !== 'object') throw new Error('footRoll: pose phai la object');
  const attr = footRollAttribute(roll01, opts);
  const out = deepCopy(pose);
  const foot = `foot_${side}`;
  const toe = `toe_${side}`;
  // Got nang: xoay foot quanh truc X (got len). Ban chan: xoay them; mui: xoay toe.
  if (out[foot]) {
    const cur = getRot(out, foot);
    cur[0] = wrapDeg(cur[0] - attr.heelRaiseDeg * 0.5 - attr.ballRaiseDeg * 0.3);
    out[foot].rotDeg = cur;
  }
  if (out[toe]) {
    const cur = getRot(out, toe);
    cur[0] = wrapDeg(cur[0] + attr.toeRaiseDeg * 0.8);
    out[toe].rotDeg = cur;
  }
  out[foot] = out[foot] || { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
  out[foot].custom = { ...(out[foot].custom || {}), footRoll: attr };
  return out;
}
export function heelPivot(pose, side, angleDeg) {
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) setRot(out, `foot_${side}`, [angleDeg, undefined, undefined]);
  return out;
}
export function ballPivot(pose, side, angleDeg) {
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[0] = wrapDeg(cur[0] + angleDeg * 0.5); out[`foot_${side}`].rotDeg = cur; }
  return out;
}
export function toePivot(pose, side, angleDeg) {
  const out = deepCopy(pose);
  if (out[`toe_${side}`]) setRot(out, `toe_${side}`, [angleDeg, undefined, undefined]);
  return out;
}
export function heelRaise(pose, side, angleDeg) {
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[0] = wrapDeg(cur[0] - clamp(angleDeg, 0, 45)); out[`foot_${side}`].rotDeg = cur; }
  return out;
}
export function toeRaise(pose, side, angleDeg) {
  const out = deepCopy(pose);
  if (out[`toe_${side}`]) { const cur = getRot(out, `toe_${side}`); cur[0] = wrapDeg(cur[0] + clamp(angleDeg, 0, 50)); out[`toe_${side}`].rotDeg = cur; }
  return out;
}
export function footBank(pose, side, angleDeg, direction = 'in') {
  const out = deepCopy(pose);
  const sign = direction === 'out' ? 1 : -1;
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[2] = wrapDeg(cur[2] + sign * clamp(angleDeg, -30, 30)); out[`foot_${side}`].rotDeg = cur; }
  return out;
}
export function footBankIn(pose, side, angleDeg) { return footBank(pose, side, angleDeg, 'in'); }
export function footBankOut(pose, side, angleDeg) { return footBank(pose, side, angleDeg, 'out'); }
export function footTwist(pose, side, angleDeg) {
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[1] = wrapDeg(cur[1] + clamp(angleDeg, -45, 45)); out[`foot_${side}`].rotDeg = cur; }
  return out;
}
export function footRock(pose, side, angleDeg) {
  // Lac got <-> mui: goc am = got, duong = mui.
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[0] = wrapDeg(cur[0] + clamp(angleDeg, -35, 40)); out[`foot_${side}`].rotDeg = cur; }
  return out;
}
export function footRollLimit(pose, side, opts = {}) {
  const out = deepCopy(pose);
  const maxHeel = opts.maxHeelDeg ?? 35, maxToe = opts.maxToeDeg ?? 40;
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[0] = clamp(cur[0], -maxHeel, maxToe); out[`foot_${side}`].rotDeg = cur; }
  if (out[`toe_${side}`]) { const cur = getRot(out, `toe_${side}`); cur[0] = clamp(cur[0], -30, 50); out[`toe_${side}`].rotDeg = cur; }
  return out;
}
export function footRollCurve(roll01, controlPoints = [[0, 0], [0.33, 0.5], [0.66, 0.8], [1, 1]]) {
  // Duong cong roll: noi suy tuyen tinh qua diem dieu khien [rollIn, rollOut].
  const t = clamp(roll01, 0, 1);
  if (t <= controlPoints[0][0]) return controlPoints[0][1];
  for (let i = 1; i < controlPoints.length; i++) {
    if (t <= controlPoints[i][0]) {
      const [x0, y0] = controlPoints[i - 1];
      const [x1, y1] = controlPoints[i];
      return y0 + (y1 - y0) * (t - x0) / (x1 - x0 || 1);
    }
  }
  return controlPoints[controlPoints.length - 1][1];
}
export function footRollAutomation(clip, side, opts = {}) {
  // Tra lich roll tu dong theo frame: roll tang dan trong nua sau moi buoc.
  // clip: clip thuan {duration, fps}; tra [{frame, roll}].
  if (!clip || !isFiniteNum(clip.duration) || !isFiniteNum(clip.fps)) throw new Error('footRollAutomation: can clip {duration, fps}');
  const frames = Math.round(clip.duration * clip.fps) + 1;
  const out = [];
  for (let f = 0; f < frames; f++) {
    const phase = (f / Math.max(frames - 1, 1)) % 1;
    out.push({ frame: f, side, roll: footRollCurve(phase) });
  }
  return out;
}
export function heelToToeTransfer(roll01) {
  // Thu tu chuyen got -> ban -> mui: tra {heel, ball, toe} trong so 0..1.
  const t = clamp(roll01, 0, 1);
  return {
    heel: t < 0.33 ? 1 - t / 0.33 : 0,
    ball: t < 0.33 ? t / 0.33 : t < 0.66 ? 1 : 1 - (t - 0.66) / 0.34,
    toe: t < 0.66 ? 0 : (t - 0.66) / 0.34,
    order: ['heel', 'ball', 'toe'],
  };
}
export function footRollPresets() {
  return {
    walk: { maxHeelDeg: 35, maxBallDeg: 25, maxToeDeg: 40 },
    run: { maxHeelDeg: 20, maxBallDeg: 30, maxToeDeg: 55 },
    idle: { maxHeelDeg: 10, maxBallDeg: 10, maxToeDeg: 15 },
    sneak: { maxHeelDeg: 15, maxBallDeg: 20, maxToeDeg: 30 },
  };
}
export function footPlant(pose, side, groundY = 0) {
  const out = deepCopy(pose);
  const foot = `foot_${side}`;
  if (out[foot] && isVec3(out[foot].pos)) {
    out[foot].pos = [out[foot].pos[0], Math.max(out[foot].pos[1], groundY), out[foot].pos[2]];
  }
  return out;
}
export function footLock(pose, side, lockedPos) {
  if (!isVec3(lockedPos)) throw new Error('footLock: lockedPos phai la [x,y,z]');
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) out[`foot_${side}`].pos = [...lockedPos];
  return out;
}
export function groundContact(pose, side, groundY = 0) {
  const foot = pose[`foot_${side}`];
  if (!foot || !isVec3(foot.pos)) return { side, contact: false, distanceM: null };
  return { side, contact: foot.pos[1] <= groundY + 0.05, distanceM: foot.pos[1] - groundY };
}
export function heelContact(pose, side, groundY = 0) { return groundContact(pose, side, groundY); }
export function toeContact(pose, side, groundY = 0) {
  const toe = pose[`toe_${side}`];
  if (!toe || !isVec3(toe.pos)) return { side, contact: false, distanceM: null };
  return { side, contact: toe.pos[1] <= groundY + 0.05, distanceM: toe.pos[1] - groundY };
}

// ---- Leg (831-870) ----
export function legFK(pose, side, hipDeg, kneeDeg, ankleDeg) {
  const out = deepCopy(pose);
  setRot(out, `upperLeg_${side}`, [hipDeg, undefined, undefined]);
  setRot(out, `lowerLeg_${side}`, [kneeDeg, undefined, undefined]);
  setRot(out, `foot_${side}`, [ankleDeg, undefined, undefined]);
  return out;
}
export function legIK(pose, side, targetPos, polePos, opts = {}) {
  // Giai IK chan qua solveTwoBone NHAN QUA THAM SO (opts.solveTwoBone);
  // khong co thi chi dat foot target (khong giai that).
  if (typeof opts.solveTwoBone !== 'function') {
    const out = deepCopy(pose);
    if (out[`foot_${side}`] && isVec3(targetPos)) out[`foot_${side}`].pos = [...targetPos];
    return { pose: out, solved: null, note: 'chua giai IK that — can opts.solveTwoBone (module 09)' };
  }
  const root = pose[`upperLeg_${side}`]?.pos || [0, 0.9, 0];
  const mid = pose[`lowerLeg_${side}`]?.pos || [0, 0.45, 0];
  const end = pose[`foot_${side}`]?.pos || [0, 0.03, 0];
  const solved = opts.solveTwoBone(root, mid, end, targetPos, polePos || null, opts.lenA || 0.42, opts.lenB || 0.42);
  const out = deepCopy(pose);
  out[`foot_${side}`].pos = [...solved.endPos];
  out[`lowerLeg_${side}`].pos = [...solved.midPos];
  return { pose: out, solved, note: '' };
}
export function legIKFKSwitch(fkPose, ikPose, t, opts = {}) {
  const blend = typeof opts.blendIkFk === 'function' ? opts.blendIkFk : blendPoseLocal;
  return blend(fkPose, ikPose, clamp(t, 0, 1));
}
export function kneePole(pose, side, polePos) {
  if (!isVec3(polePos)) throw new Error('kneePole: polePos phai la [x,y,z]');
  const out = deepCopy(pose);
  if (out[`lowerLeg_${side}`]) out[`lowerLeg_${side}`].custom = { ...(out[`lowerLeg_${side}`].custom || {}), kneePole: [...polePos] };
  return out;
}
export function footTarget(side, position) {
  if (!isVec3(position)) throw new Error('footTarget: position phai la [x,y,z]');
  return { name: `ik_foot_${side}`, bone: `foot_${side}`, position: [...position], enabled: true, type: 'ik' };
}
export function heelControl(pose, side, angleDeg) { return heelRaise(pose, side, angleDeg); }
export function toeControl(pose, side, angleDeg) { return toeRaise(pose, side, angleDeg); }
export function legStretch(pose, side, stretch01) {
  const out = deepCopy(pose);
  const s = 1 + clamp(stretch01, 0, 0.3);
  for (const b of [`upperLeg_${side}`, `lowerLeg_${side}`]) {
    if (out[b]) out[b].scale = [s, s, s];
  }
  return out;
}
export function legCompression(pose, side, compression01) {
  const out = deepCopy(pose);
  const s = 1 - clamp(compression01, 0, 0.3);
  for (const b of [`upperLeg_${side}`, `lowerLeg_${side}`]) {
    if (out[b]) out[b].scale = [s, s, s];
  }
  return out;
}
export function thighTwist(pose, side, twistDeg) {
  const out = deepCopy(pose);
  if (out[`upperLeg_${side}`]) { const cur = getRot(out, `upperLeg_${side}`); cur[1] = wrapDeg(cur[1] + clamp(twistDeg, -45, 45)); out[`upperLeg_${side}`].rotDeg = cur; }
  return out;
}
export function shinTwist(pose, side, twistDeg) {
  const out = deepCopy(pose);
  if (out[`lowerLeg_${side}`]) { const cur = getRot(out, `lowerLeg_${side}`); cur[1] = wrapDeg(cur[1] + clamp(twistDeg, -45, 45)); out[`lowerLeg_${side}`].rotDeg = cur; }
  return out;
}
export function kneeVolumeCorrection(pose, side, kneeBendDeg) {
  // He so giu the tich goi: gap cang sau thi scale X/Z cang giam nhe (DU LIEU).
  const bend = clamp(Math.abs(kneeBendDeg), 0, 135);
  const factor = 1 - (bend / 135) * 0.08;
  return { side, kneeBendDeg: bend, volumeFactor: factor, note: 'he so du lieu — can mesh de ap that' };
}
export function ankleRotationLimits(pose, side) {
  const out = deepCopy(pose);
  if (out[`foot_${side}`]) { const cur = getRot(out, `foot_${side}`); cur[0] = clamp(cur[0], -45, 45); out[`foot_${side}`].rotDeg = cur; }
  return out;
}
export function automaticFootPlacement(pose, profile, groundY = 0) {
  // Ha hips sao cho chan thap nhat cham dat y=groundY (mat dat phang).
  const out = deepCopy(pose);
  let lowest = Infinity;
  for (const side of ['L', 'R']) {
    const f = out[`foot_${side}`];
    if (f && isVec3(f.pos)) lowest = Math.min(lowest, f.pos[1]);
  }
  if (!Number.isFinite(lowest)) return out;
  const delta = groundY - lowest;
  if (out.hips && isVec3(out.hips.pos)) out.hips.pos = [out.hips.pos[0], out.hips.pos[1] + delta, out.hips.pos[2]];
  for (const side of ['L', 'R']) {
    const f = out[`foot_${side}`];
    if (f && isVec3(f.pos)) f.pos = [f.pos[0], f.pos[1] + delta, f.pos[2]];
  }
  return out;
}
export function footSlidingCorrection(clip, side, groundY = 0) {
  // Khoa chan tiep dat: trong cac frame ma foot_y <= groundY+0.05, giu nguyen
  // pos XZ cua frame tiep dat dau tien (khong sua rotations).
  if (!clip || !clip.tracks || !clip.tracks[`foot_${side}`]) throw new Error('footSlidingCorrection: clip thieu track foot');
  const out = deepCopy(clip);
  const track = out.tracks[`foot_${side}`];
  if (!Array.isArray(track.positions)) return out; // khong co positions thi khong khoa duoc
  let locked = null;
  for (let i = 0; i < track.positions.length; i++) {
    const p = track.positions[i];
    if (!isVec3(p)) continue;
    if (p[1] <= groundY + 0.05) {
      if (!locked) locked = [p[0], p[2]];
      else track.positions[i] = [locked[0], p[1], locked[1]];
    } else {
      locked = null;
    }
  }
  return out;
}
export function footTrajectory(footPositions) {
  if (!Array.isArray(footPositions) || footPositions.length < 2) throw new Error('footTrajectory: can >= 2 vi tri');
  let length = 0;
  let maxHeight = -Infinity;
  for (let i = 0; i < footPositions.length; i++) {
    maxHeight = Math.max(maxHeight, footPositions[i][1]);
    if (i > 0) length += Math.hypot(footPositions[i][0] - footPositions[i - 1][0], footPositions[i][1] - footPositions[i - 1][1], footPositions[i][2] - footPositions[i - 1][2]);
  }
  return { points: footPositions.length, pathLengthM: length, maxHeightM: maxHeight };
}
export function legBalance(pose) {
  // Tam khoi uoc luong = vi tri hips; can bang khi hips XZ nam trong khoang
  // giua 2 ban chan.
  const hips = pose.hips?.pos || [0, 0.9, 0];
  const fl = pose.foot_L?.pos || [-0.11, 0, 0];
  const fr = pose.foot_R?.pos || [0.11, 0, 0];
  const minX = Math.min(fl[0], fr[0]) - 0.05, maxX = Math.max(fl[0], fr[0]) + 0.05;
  const minZ = Math.min(fl[2], fr[2]) - 0.1, maxZ = Math.max(fl[2], fr[2]) + 0.1;
  const balanced = hips[0] >= minX && hips[0] <= maxX && hips[2] >= minZ && hips[2] <= maxZ;
  return { centerOfMass: [...hips], supportX: [minX, maxX], supportZ: [minZ, maxZ], balanced };
}
export function walkingRig(pose, side, phase01) {
  // Pose buoc di don gian theo phase 0..1 (procedural): chan truoc/sau,
  // goi gap, got nang.
  const t = clamp(phase01, 0, 1);
  const swing = Math.sin(t * Math.PI * 2);
  let out = legFK(pose, side, swing * 25, Math.max(0, -swing) * 40, swing * 10);
  out = footRoll(out, side, clamp((swing + 1) / 2, 0, 1));
  return out;
}

// ---- Spine / torso (761-790) ----
export const SPINE_BONES = ['hips', 'spine', 'chest', 'neck'];
export function spineFK(pose, bendDeg, twistDeg) {
  const out = deepCopy(pose);
  setRot(out, 'spine', [bendDeg * 0.4, twistDeg * 0.4, undefined]);
  setRot(out, 'chest', [bendDeg * 0.6, twistDeg * 0.6, undefined]);
  return out;
}
export function spineIK(pose, controlPoints, opts = {}) {
  // Spline IK cot song: cac xuong spine/chest bam duong cong Catmull-Rom
  // qua diem dieu khien (du lieu vi tri, khong giai xoay that).
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) throw new Error('spineIK: can >= 2 diem dieu khien');
  const out = deepCopy(pose);
  const bones = ['hips', 'spine', 'chest', 'neck'];
  bones.forEach((b, i) => {
    if (!out[b]) return;
    const t = bones.length === 1 ? 0 : i / (bones.length - 1);
    const idx = clamp(t * (controlPoints.length - 1), 0, controlPoints.length - 1);
    const lo = Math.floor(idx), hi = Math.min(lo + 1, controlPoints.length - 1);
    const f = idx - lo;
    out[b].pos = [0, 1, 2].map((k) => lerp(controlPoints[lo][k], controlPoints[hi][k], f));
  });
  return out;
}
export function spineStretch(pose, stretch01) {
  const out = deepCopy(pose);
  const s = 1 + clamp(stretch01, 0, 0.3);
  for (const b of ['spine', 'chest']) if (out[b]) out[b].scale = [1, s, 1];
  return out;
}
export function spineCompression(pose, compression01) {
  const out = deepCopy(pose);
  const s = 1 - clamp(compression01, 0, 0.3);
  for (const b of ['spine', 'chest']) if (out[b]) out[b].scale = [1, s, 1];
  return out;
}
export function spineBend(pose, bendDeg) { return spineFK(pose, bendDeg, 0); }
export function spineTwist(pose, twistDeg) { return spineFK(pose, 0, twistDeg); }
export function splineRig(pose, controlPoints) { return spineIK(pose, controlPoints); }
export function spineVolumePreservation(pose, bendDeg) {
  const bend = clamp(Math.abs(bendDeg), 0, 60);
  return { bendDeg, volumeFactor: 1 - (bend / 60) * 0.05, note: 'he so du lieu — can mesh de ap that' };
}
export function chestRotation(pose, rotDeg) {
  const out = deepCopy(pose);
  setRot(out, 'chest', rotDeg);
  return out;
}
export function chestFollow(pose, targetRotDeg) {
  const out = deepCopy(pose);
  if (out.chest && isVec3(targetRotDeg)) {
    const cur = getRot(out, 'chest');
    out.chest.rotDeg = [0, 1, 2].map((i) => wrapDeg(cur[i] + targetRotDeg[i] * 0.5));
  }
  return out;
}
export function pelvisRotation(pose, rotDeg) {
  const out = deepCopy(pose);
  setRot(out, 'hips', rotDeg);
  return out;
}
export function pelvisTilt(pose, tiltDeg) {
  const out = deepCopy(pose);
  if (out.hips) { const cur = getRot(out, 'hips'); cur[2] = wrapDeg(cur[2] + clamp(tiltDeg, -20, 20)); out.hips.rotDeg = cur; }
  return out;
}
export function pelvisSideBend(pose, bendDeg) {
  const out = deepCopy(pose);
  if (out.hips) { const cur = getRot(out, 'hips'); cur[0] = wrapDeg(cur[0] + clamp(bendDeg, -20, 20)); out.hips.rotDeg = cur; }
  return out;
}
export function bodyLean(pose, leanDeg) {
  const out = deepCopy(pose);
  if (out.chest) { const cur = getRot(out, 'chest'); cur[0] = wrapDeg(cur[0] + clamp(leanDeg, -20, 20)); out.chest.rotDeg = cur; }
  return out;
}
export function bodyTwist(pose, twistDeg) { return spineTwist(pose, twistDeg); }
export function bodyBalance(pose) { return legBalance(pose); }
export function centerOfGravity(pose) {
  const hips = pose.hips?.pos || [0, 0.9, 0];
  return { position: [...hips], note: 'uoc luong bang vi tri hips — khong co khoi luong that tung xuong' };
}
export function torsoAnimationControls() {
  return ['spineBend', 'spineTwist', 'chestRotation', 'chestFollow', 'pelvisRotation', 'pelvisTilt', 'pelvisSideBend', 'bodyLean', 'bodyTwist', 'spineStretch', 'spineCompression'];
}

// ---- Shoulder / clavicle (791-810) ----
export function shoulderRotation(pose, side, rotDeg) {
  const out = deepCopy(pose);
  setRot(out, `shoulder_${side}`, rotDeg);
  return out;
}
export function shoulderElevation(pose, side, elevDeg) {
  const out = deepCopy(pose);
  if (out[`shoulder_${side}`]) { const cur = getRot(out, `shoulder_${side}`); cur[2] = wrapDeg(cur[2] + clamp(elevDeg, -30, 60)); out[`shoulder_${side}`].rotDeg = cur; }
  return out;
}
export function shoulderDepression(pose, side, depDeg) {
  return shoulderElevation(pose, side, -Math.abs(depDeg));
}
export function shoulderRetraction(pose, side, retDeg) {
  const out = deepCopy(pose);
  if (out[`shoulder_${side}`]) { const cur = getRot(out, `shoulder_${side}`); cur[1] = wrapDeg(cur[1] - clamp(retDeg, 0, 30)); out[`shoulder_${side}`].rotDeg = cur; }
  return out;
}
export function shoulderProtraction(pose, side, proDeg) {
  const out = deepCopy(pose);
  if (out[`shoulder_${side}`]) { const cur = getRot(out, `shoulder_${side}`); cur[1] = wrapDeg(cur[1] + clamp(proDeg, 0, 30)); out[`shoulder_${side}`].rotDeg = cur; }
  return out;
}
export function shoulderFollow(pose, side, armRotDeg) {
  // Vai theo tay 1 phan (1/3 goc tay) — automatic shoulder follow.
  const out = deepCopy(pose);
  if (out[`shoulder_${side}`] && isVec3(armRotDeg)) {
    const cur = getRot(out, `shoulder_${side}`);
    out[`shoulder_${side}`].rotDeg = [0, 1, 2].map((i) => wrapDeg(cur[i] + armRotDeg[i] / 3));
  }
  return out;
}
export function automaticShoulderFollow(pose, side) {
  const armRot = getRot(pose, `upperArm_${side}`);
  return shoulderFollow(pose, side, armRot);
}
export function shoulderStretch(pose, side, stretch01) {
  const out = deepCopy(pose);
  if (out[`shoulder_${side}`]) out[`shoulder_${side}`].scale = [1 + clamp(stretch01, 0, 0.2), 1, 1];
  return out;
}
export function shoulderDeformationData(side, elevationDeg) {
  return { side, elevationDeg, deformFactor: 1 - clamp(Math.abs(elevationDeg), 0, 60) / 60 * 0.1, note: 'he so du lieu — can mesh de ap that' };
}
export function shoulderWeightCorrectionData(side) {
  return { side, note: 'du lieu goi y — can mesh + module 28 de sua weight that' };
}
export function scapulaControl(pose, side, rotDeg) {
  return shoulderRotation(pose, side, rotDeg);
}
export function clavicleIK(pose, side, targetPos, opts = {}) {
  const out = deepCopy(pose);
  if (out[`shoulder_${side}`] && isVec3(targetPos)) out[`shoulder_${side}`].pos = [...targetPos];
  return { pose: out, solved: null, note: 'clavicle IK don gian: dat vi tri dich — can solver 2 xuong de giai that' };
}
export function clavicleFK(pose, side, rotDeg) { return shoulderRotation(pose, side, rotDeg); }
export function shoulderSymmetry(pose) {
  const out = deepCopy(pose);
  for (const bone of ['shoulder_L', 'upperArm_L', 'lowerArm_L']) {
    const mirror = bone.replace('_L', '_R');
    if (out[bone] && out[mirror]) {
      const r = getRot(out, bone);
      out[mirror].rotDeg = [r[0], -r[1], -r[2]];
    }
  }
  return out;
}

// ---- Arm (811-830) ----
export function armFK(pose, side, shoulderDeg, elbowDeg, wristDeg) {
  const out = deepCopy(pose);
  setRot(out, `upperArm_${side}`, [shoulderDeg, undefined, undefined]);
  setRot(out, `lowerArm_${side}`, [elbowDeg, undefined, undefined]);
  setRot(out, `hand_${side}`, [wristDeg, undefined, undefined]);
  return out;
}
export function armIK(pose, side, targetPos, polePos, opts = {}) {
  if (typeof opts.solveTwoBone !== 'function') {
    const out = deepCopy(pose);
    if (out[`hand_${side}`] && isVec3(targetPos)) out[`hand_${side}`].pos = [...targetPos];
    return { pose: out, solved: null, note: 'chua giai IK that — can opts.solveTwoBone (module 09)' };
  }
  const root = pose[`upperArm_${side}`]?.pos || [0, 1.4, 0];
  const mid = pose[`lowerArm_${side}`]?.pos || [0, 1.1, 0];
  const end = pose[`hand_${side}`]?.pos || [0, 0.9, 0];
  const solved = opts.solveTwoBone(root, mid, end, targetPos, polePos || null, opts.lenA || 0.3, opts.lenB || 0.28);
  const out = deepCopy(pose);
  out[`hand_${side}`].pos = [...solved.endPos];
  out[`lowerArm_${side}`].pos = [...solved.midPos];
  return { pose: out, solved, note: '' };
}
export function armIKFKSwitch(fkPose, ikPose, t, opts = {}) {
  const blend = typeof opts.blendIkFk === 'function' ? opts.blendIkFk : blendPoseLocal;
  return blend(fkPose, ikPose, clamp(t, 0, 1));
}
export function elbowPole(pose, side, polePos) {
  if (!isVec3(polePos)) throw new Error('elbowPole: polePos phai la [x,y,z]');
  const out = deepCopy(pose);
  if (out[`lowerArm_${side}`]) out[`lowerArm_${side}`].custom = { ...(out[`lowerArm_${side}`].custom || {}), elbowPole: [...polePos] };
  return out;
}
export function wristTarget(side, position) {
  if (!isVec3(position)) throw new Error('wristTarget: position phai la [x,y,z]');
  return { name: `ik_wrist_${side}`, bone: `hand_${side}`, position: [...position], enabled: true, type: 'ik' };
}
export function armStretch(pose, side, stretch01) {
  const out = deepCopy(pose);
  const s = 1 + clamp(stretch01, 0, 0.3);
  for (const b of [`upperArm_${side}`, `lowerArm_${side}`]) if (out[b]) out[b].scale = [s, s, s];
  return out;
}
export function armLengthControl(pose, side, lengthM) {
  if (!isFiniteNum(lengthM) || lengthM <= 0) throw new Error('armLengthControl: lengthM phai > 0');
  const out = deepCopy(pose);
  if (out[`upperArm_${side}`]) out[`upperArm_${side}`].custom = { ...(out[`upperArm_${side}`].custom || {}), lengthM };
  return out;
}
export function armTwist(pose, side, twistDeg) {
  const out = deepCopy(pose);
  if (out[`upperArm_${side}`]) { const cur = getRot(out, `upperArm_${side}`); cur[1] = wrapDeg(cur[1] + clamp(twistDeg, -60, 60)); out[`upperArm_${side}`].rotDeg = cur; }
  return out;
}
export function forearmTwist(pose, side, twistDeg) {
  const out = deepCopy(pose);
  if (out[`lowerArm_${side}`]) { const cur = getRot(out, `lowerArm_${side}`); cur[1] = wrapDeg(cur[1] + clamp(twistDeg, -60, 60)); out[`lowerArm_${side}`].rotDeg = cur; }
  return out;
}
export function bicepsDeformationData(side, elbowBendDeg) {
  const bend = clamp(Math.abs(elbowBendDeg), 0, 145);
  return { side, muscle: 'biceps', bendDeg: bend, bulgeFactor: 1 + (bend / 145) * 0.25, note: 'he so du lieu — can mesh de ap that' };
}
export function tricepsDeformationData(side, elbowBendDeg) {
  const bend = clamp(Math.abs(elbowBendDeg), 0, 145);
  return { side, muscle: 'triceps', bendDeg: bend, bulgeFactor: 1 + (1 - bend / 145) * 0.15, note: 'he so du lieu — can mesh de ap that' };
}
export function elbowVolumePreservation(pose, side, elbowBendDeg) {
  const bend = clamp(Math.abs(elbowBendDeg), 0, 145);
  return { side, bendDeg: bend, volumeFactor: 1 - (bend / 145) * 0.06, note: 'he so du lieu — can mesh de ap that' };
}
export function wristRotationLimits(pose, side) {
  const out = deepCopy(pose);
  if (out[`hand_${side}`]) { const cur = getRot(out, `hand_${side}`); cur[0] = clamp(cur[0], -70, 70); out[`hand_${side}`].rotDeg = cur; }
  return out;
}
export function armReachControl(pose, side, reach01) {
  // Reach 0..1: tay duoi thang ve truoc theo ty le (xoay vai).
  const out = deepCopy(pose);
  if (out[`upperArm_${side}`]) { const cur = getRot(out, `upperArm_${side}`); cur[0] = wrapDeg(cur[0] - clamp(reach01, 0, 1) * 80); out[`upperArm_${side}`].rotDeg = cur; }
  return out;
}

// ---- Root / global (746-760) ----
export function createGlobalMaster(opts = {}) {
  return {
    name: 'globalMaster', type: 'globalMaster',
    position: isVec3(opts.position) ? [...opts.position] : [0, 0, 0],
    rotationDeg: isVec3(opts.rotationDeg) ? [...opts.rotationDeg] : [0, 0, 0],
    scale: isFiniteNum(opts.scale) ? opts.scale : 1,
    positionLocked: !!opts.positionLocked,
    rotationLocked: !!opts.rotationLocked,
    scaleLocked: !!opts.scaleLocked,
  };
}
export function createWorldControl(opts = {}) {
  return { name: 'worldControl', type: 'worldControl', position: isVec3(opts.position) ? [...opts.position] : [0, 0, 0], rotationDeg: [0, 0, 0], scale: 1 };
}
export function createCharacterRoot(profile) {
  return { name: 'characterRoot', type: 'characterRoot', bone: 'hips', heightM: profile?.heightM || 1.8, position: [0, 0, 0] };
}
export function createMainRootBone(profile) {
  return { name: 'mainRoot', bone: 'hips', parent: null, position: [0, profile?.heightM ? 0.92 : 0.92, 0] };
}
export function centerOfMassControl(pose) {
  return { name: 'centerOfMass', position: centerOfGravity(pose).position };
}
export function bodyPivot(pose, pivot = 'hips') {
  const p = pose[pivot]?.pos || [0, 0.9, 0];
  return { name: 'bodyPivot', bone: pivot, position: [...p] };
}
export function groundPivot(pose) {
  const fl = pose.foot_L?.pos || [-0.11, 0, 0];
  const fr = pose.foot_R?.pos || [0.11, 0, 0];
  return { name: 'groundPivot', position: [(fl[0] + fr[0]) / 2, 0, (fl[2] + fr[2]) / 2] };
}
export function characterDirection(pose) {
  // Huong mat +Z mac dinh; uoc luong tu yaw cua chest.
  const yaw = pose.chest?.rotDeg?.[1] || 0;
  const rad = yaw * Math.PI / 180;
  return { yawDeg: yaw, direction: [Math.sin(rad), 0, Math.cos(rad)] };
}
export function characterHeightControl(pose, heightM) {
  if (!isFiniteNum(heightM) || heightM <= 0) throw new Error('characterHeightControl: heightM phai > 0');
  const out = deepCopy(pose);
  const curH = out.hips?.pos?.[1] || 0.92;
  const scale = heightM / 1.8;
  for (const b of Object.keys(out)) {
    if (isVec3(out[b].pos)) out[b].pos = [out[b].pos[0] * scale, out[b].pos[1] * scale, out[b].pos[2] * scale];
  }
  void curH;
  return out;
}
export function characterScaleControl(pose, scale) {
  if (!isFiniteNum(scale) || scale <= 0) throw new Error('characterScaleControl: scale phai > 0');
  const out = deepCopy(pose);
  for (const b of Object.keys(out)) {
    if (isVec3(out[b].pos)) out[b].pos = out[b].pos.map((v) => v * scale);
  }
  return out;
}
export function applyGlobalLocks(pose, locks = {}) {
  // Locks: {position, rotation, scale} — khoa thi giu nguyen gia tri hips.
  const out = deepCopy(pose);
  if (!out.hips) return out;
  out.hips.custom = { ...(out.hips.custom || {}), locks: { position: !!locks.position, rotation: !!locks.rotation, scale: !!locks.scale } };
  return out;
}
export function rootMotionController(clip, opts = {}) {
  // Root motion: lay track hips.positions trong clip thuan (neu co).
  if (!clip || !clip.tracks || !clip.tracks.hips) return { enabled: false, reason: 'clip khong co track hips' };
  const track = clip.tracks.hips;
  const positions = Array.isArray(track.positions) ? track.positions : [];
  const total = positions.length ? [positions[positions.length - 1][0] - positions[0][0], 0, positions[positions.length - 1][2] - positions[0][2]] : [0, 0, 0];
  return { enabled: opts.enabled !== false, totalDisplacementM: total, frames: positions.length };
}
export function characterSpaceSwitching(pose, space, origin = [0, 0, 0]) {
  // 'world' | 'local' | 'parent': doi space giu world transform (nhu module 30).
  if (!['world', 'local', 'parent'].includes(space)) throw new Error(`characterSpaceSwitching: space la '${space}'`);
  const out = deepCopy(pose);
  if (out.hips && isVec3(out.hips.pos)) {
    out.hips.pos = space === 'world' ? [...out.hips.pos] : [out.hips.pos[0] - origin[0], out.hips.pos[1] - origin[1], out.hips.pos[2] - origin[2]];
  }
  return out;
}
