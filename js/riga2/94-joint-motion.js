// 94-joint-motion.js — RIGA 2.4 CUA SO "PHAN TICH CHUYEN DONG KHOP"
//   (Joint Motion Analysis) — vuot 2.060 muc, KHONG sua FEATURE_MAP.
// Lam gi: 14 muc do khop, moi muc la ham logic thuan nhan (rig, clip,
//   khop, frame/t) va tra so do that + don vi + nguong + pass/warn/fail.
//   Ham dung duoc theo thoi gian thuc khi phat clip: nhan frame hien tai
//   (pose 1 frame) hoac clip + thoi gian, khong bat buoc chay het clip.
//   Chi ROM / Limit / Constraint-effect moi quet het clip.
// Don vi: met, do, mm, cm2/cm3, % (ghi ro tung muc). ES module thuan:
//   khong DOM, khong three, khong localStorage, khong mutate input.
// Dung lai (import, khong copy de): 02 (Euler/quaternion), 68 (FK world +
//   sample clip), 46 (gioi han khop sinh ly), 83/84 (the tich vung khop),
//   30 (constraint stack). Integrator noi UI sau (xem docs/riga24-joint-motion.md).
// Gioi han that (doc day du trong docs):
// - Goc giai phau (gap/duoi/dang/khep/xoay) do theo thanh phan Euler cuc bo
//   cua xuong khop (quy uoc giong module 57/70: curl = Rz...), anh xa qua
//   bang truc JOINT_AXIS_TABLE + huong gap lay tu profile.hinge/min-max.
//   Dung CHINH XAC voi pose xoay 1 truc; voi pose xoay ket hop nhieu truc
//   thi la xap xi Euler (giong moi module khac trong repo). Truc xoay
//   (muc 2) lay tu ma tran FK cua module 68 (Euler Rz.Ry.Rx) — khong dung
//   quaternion module 02 vi 02 dung thu tu nguoc lai, se lech o pose
//   xoay nhieu truc.
// - Goc gap FK (bend = 180 - goc trong, giong module 46/79) la so do hinh
//   hoc doc lap de doi chieu; voi xuong cuoi (ban tay: khong co xuong con)
//   bend FK chi do swing vi tri, con flexion theo hinge 'x' cua profile
//   la xoay dinh huong — 2 so khac nhau la dung, khong phai bug.
// - The tich / bien dang: can mesh + (uu tien) deformedPositions tu skin
//   that. Neu khong co deformedPositions thi dung proxy cung (rigid):
//   xoay vung dinh theo xoay khop — giu the tich gan nhu tuyet doi
//   (xoay cung bao toan the tich) va bien dang = 0, ghi ro trong details.
// - Pivot: do lech cau truc (so voi vi tri chuan tuong doi voi cha) chu
//   khong phai do lech world (world bao gom ca root motion khi di bo).

import { computeFkWorld, sampleClipPose, clipTimes } from './68-ikfk-global.js';
import { jointLimitsFor } from './46-ik-constraints.js';
import {
  measureRadialCollapse,
  selectJointTriangles,
} from './83-skin-compare.js';
import { measureVolumePreservation } from './84-volume-twist.js';
import { applyConstraintStack, createConstraintStack } from './30-constraints.js';

// ---------------------------------------------------------------- helpers --
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); }
function angleDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * 180 / Math.PI;
}
function matVec(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
}
const r2 = (v) => +v.toFixed(2);
const r3 = (v) => +v.toFixed(3);
const r4 = (v) => +v.toFixed(4);
function roundVec(v, d = 4) { return v.map((x) => +x.toFixed(d)); }
function sevFrom(value, warnAt, failAt) {
  if (value > failAt) return 'fail';
  if (value > warnAt) return 'warn';
  return 'pass';
}
/** severity khi vuot gioi han: trong gioi han = pass; vuot <= 5 do = warn; vuot > 5 do = fail. */
function sevVsLimit(value, limit) {
  if (value <= limit) return 'pass';
  if (value <= limit + 5) return 'warn';
  return 'fail';
}
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }

// ------------------------------------------------------------- danh muc -----
export const JOINT_MOTION_ITEMS = Object.freeze([
  { id: 'pivot', name: 'Joint Pivot', unit: 'mm' },
  { id: 'rotation-axis', name: 'Joint Rotation Axis', unit: 'deg' },
  { id: 'range-of-motion', name: 'Joint Range of Motion', unit: 'deg' },
  { id: 'flexion', name: 'Flexion', unit: 'deg' },
  { id: 'extension', name: 'Extension', unit: 'deg' },
  { id: 'abduction', name: 'Abduction', unit: 'deg' },
  { id: 'adduction', name: 'Adduction', unit: 'deg' },
  { id: 'internal-rotation', name: 'Internal Rotation', unit: 'deg' },
  { id: 'external-rotation', name: 'External Rotation', unit: 'deg' },
  { id: 'alignment', name: 'Joint Alignment', unit: 'deg' },
  { id: 'volume', name: 'Joint Volume', unit: '%' },
  { id: 'deformation-area', name: 'Joint Deformation Area', unit: 'cm²' },
  { id: 'constraint', name: 'Joint Constraint', unit: 'deg' },
  { id: 'limit', name: 'Joint Limit', unit: 'deg' },
]);

/** Nguong mac dinh (do / mm / %): {warn, fail}. */
export const DEFAULT_THRESHOLDS = Object.freeze({
  pivotLocalOffsetMm: Object.freeze({ warn: 1, fail: 5 }),
  rotationAxisDeg: Object.freeze({ warn: 5, fail: 15 }),
  alignmentDeg: Object.freeze({ warn: 5, fail: 15 }),
  volumeLostPct: Object.freeze({ warn: 5, fail: 10 }),
  deformationMm: Object.freeze({ warn: 10, fail: 25 }),
  constraintDeltaDeg: Object.freeze({ warn: 10, fail: 30 }),
  limitOverDeg: Object.freeze({ warn: 5, fail: 15 }),
});

/**
 * Gioi han sinh ly uoc luong (do) theo tung thanh phan — THAM KHAO, khong
 * phai do that tren nguoi (giong disclaimer cua module 03). Khi profile
 * co hinge (elbow/knee/wrist/ankle) thi uu tien so cua profile (module 46).
 * flexion/extension/abduction/adduction/internal/external: gia tri toi da
 * cho phep cua tung chieu (0 = khong cho phep chieu do, vd khuyu khong
 * duoi qua 0 do).
 */
export const PHYSIOLOGICAL_LIMITS = Object.freeze({
  pelvis: Object.freeze({ flexion: 30, extension: 30, abduction: 25, adduction: 25, internalRotation: 30, externalRotation: 30 }),
  spine: Object.freeze({ flexion: 60, extension: 25, abduction: 25, adduction: 25, internalRotation: 30, externalRotation: 30 }),
  neck: Object.freeze({ flexion: 45, extension: 55, abduction: 40, adduction: 40, internalRotation: 70, externalRotation: 70 }),
  head: Object.freeze({ flexion: 45, extension: 55, abduction: 40, adduction: 40, internalRotation: 70, externalRotation: 70 }),
  shoulder: Object.freeze({ flexion: 180, extension: 60, abduction: 180, adduction: 30, internalRotation: 90, externalRotation: 90 }),
  elbow: Object.freeze({ flexion: 145, extension: 0, abduction: 10, adduction: 10, internalRotation: 90, externalRotation: 90 }),
  wrist: Object.freeze({ flexion: 70, extension: 70, abduction: 20, adduction: 30, internalRotation: 0, externalRotation: 0 }),
  hip: Object.freeze({ flexion: 120, extension: 20, abduction: 45, adduction: 30, internalRotation: 45, externalRotation: 45 }),
  knee: Object.freeze({ flexion: 135, extension: 0, abduction: 10, adduction: 10, internalRotation: 20, externalRotation: 20 }),
  ankle: Object.freeze({ flexion: 45, extension: 45, abduction: 35, adduction: 25, internalRotation: 30, externalRotation: 30 }),
  toe: Object.freeze({ flexion: 50, extension: 30, abduction: 15, adduction: 15, internalRotation: 0, externalRotation: 0 }),
  finger: Object.freeze({ flexion: 90, extension: 0, abduction: 20, adduction: 20, internalRotation: 0, externalRotation: 0 }),
  generic: Object.freeze({ flexion: 120, extension: 60, abduction: 90, adduction: 90, internalRotation: 90, externalRotation: 90 }),
});

// Bang truc giai phau: moi role anh xa 3 thanh phan sang (truc Euler cuc bo
// 'x'|'y'|'z', dau +1/-1 theo ben). Quy uoc dau doi xung guong: pose ben
// phai la anh guong cua ben trai cho cung gia tri giai phau (vd khuyu gap
// 90 do: lowerArm_L Rz +90, lowerArm_R Rz -90 — dung nhu clip Walk cua
// module 13). twist = null nghia la truc xoay trung truc gap cua profile
// (co tay: hinge 'x' song song truc doc ban tay) nen khong tach duoc xoay
// trong/ngoai tu du lieu nay — tra 0 + ghi chu, khong che so.
const AXIS_INDEX = { x: 0, y: 1, z: 2 };
function axisEntry(axis, signL, signR) { return { axis, signL, signR }; }
export const JOINT_AXIS_TABLE = Object.freeze({
  pelvis: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', 1, 1) }),
  spine: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', 1, 1) }),
  neck: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', 1, 1) }),
  head: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', 1, 1) }),
  shoulder: Object.freeze({ flex: axisEntry('y', 1, -1), abd: axisEntry('z', -1, 1), twist: axisEntry('x', -1, 1) }),
  elbow: Object.freeze({ flex: axisEntry('z', 1, -1), abd: axisEntry('y', 1, 1), twist: axisEntry('x', -1, 1) }),
  wrist: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: null }),
  hip: Object.freeze({ flex: axisEntry('x', -1, -1), abd: axisEntry('z', -1, 1), twist: axisEntry('y', -1, 1) }),
  knee: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', -1, 1) }),
  ankle: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', -1, 1) }),
  toe: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('y', 1, 1), twist: axisEntry('z', -1, 1) }),
  finger: Object.freeze({ flex: axisEntry('z', 1, 1), abd: axisEntry('y', 1, 1), twist: null }),
  generic: Object.freeze({ flex: axisEntry('x', 1, 1), abd: axisEntry('z', 1, 1), twist: axisEntry('y', 1, 1) }),
});

// Ten xuong -> {role, label}. Kiem theo ten day du truoc, roi theo base
// (bo _L/_R), roi theo mau ngon tay; khong khop -> generic.
const JOINT_NAME_MAP = {
  hips: ['pelvis', 'Hông (chậu)'],
  spine: ['spine', 'Cột sống (thắt lưng)'],
  chest: ['spine', 'Cột sống (ngực)'],
  neck: ['neck', 'Cổ'],
  head: ['head', 'Đầu'],
  shoulder: ['shoulder', 'Vai (đai vai)'],
  upperArm: ['shoulder', 'Vai (cánh tay trên)'],
  lowerArm: ['elbow', 'Khuỷu tay'],
  hand: ['wrist', 'Cổ tay'],
  upperLeg: ['hip', 'Hông (chân)'],
  lowerLeg: ['knee', 'Gối'],
  foot: ['ankle', 'Cổ chân'],
  toe: ['toe', 'Ngón chân'],
};
function sideOf(name) {
  if (name.endsWith('_L')) return 'L';
  if (name.endsWith('_R')) return 'R';
  return 'C';
}
function baseOf(name) { return name.replace(/_[LR]$/, ''); }
function roleOf(name) {
  if (JOINT_NAME_MAP[name]) return JOINT_NAME_MAP[name];
  const base = baseOf(name);
  if (JOINT_NAME_MAP[base]) return JOINT_NAME_MAP[base];
  if (/finger|index|middle|ring|pinky|thumb/i.test(name)) return ['finger', 'Ngón tay'];
  return ['generic', 'Khớp'];
}
function sideWord(side) { return side === 'L' ? 'trái' : side === 'R' ? 'phải' : 'giữa'; }

// ------------------------------------------------------------ chuan hoa rig --
/**
 * resolveRig(rig) — chuan hoa moi dang rig ve {profile, pose, meshes,
 *   constraints, restPos}.
 * Chap nhan: profile {bones} (kieu 03, pos tuong doi cha); {profile, ...};
 *   {skeleton:{bones}} (kieu 27, pos TUYET DOI — doi ve tuong doi bang
 *   cach tru pos cha); {bones, ...}. pose = rig.pose || {}.
 * restPos: vi tri world cua moi xuong o pose nghi. constraints: array
 *   hoac stack {constraints:[]} (module 30) hoac [].
 * Khong mutate input.
 */
export function resolveRig(rig) {
  if (!rig || typeof rig !== 'object') throw new Error('joint-motion-94: rig phai la object');
  let bones = null;
  let absolute = false;
  if (rig.profile && Array.isArray(rig.profile.bones)) {
    bones = rig.profile.bones;
  } else if (rig.skeleton && Array.isArray(rig.skeleton.bones)) {
    bones = rig.skeleton.bones;
    absolute = true;
  } else if (Array.isArray(rig.bones)) {
    bones = rig.bones;
  } else {
    throw new Error('joint-motion-94: rig can profile.bones | skeleton.bones | bones');
  }
  if (bones.length === 0) throw new Error('joint-motion-94: rig khong co xuong nao');
  const byName = new Map(bones.map((b) => [b.name, b]));
  let profileBones;
  const restPos = {};
  if (absolute) {
    // pos tuyet doi -> pos tuong doi cha; restPos = pos tuyet doi goc.
    profileBones = bones.map((b) => {
      const copy = { ...deepCopy(b) };
      if (b.parent && byName.has(b.parent)) {
        copy.pos = sub(b.pos, byName.get(b.parent).pos);
      }
      return copy;
    });
    for (const b of bones) restPos[b.name] = [...b.pos];
  } else {
    profileBones = bones.map((b) => ({ ...deepCopy(b) }));
    const rest = computeFkWorld({ bones: profileBones }, {});
    for (const [name, p] of Object.entries(rest.pos)) restPos[name] = [...p];
  }
  const profile = { bones: profileBones };
  if (rig.profile && rig.profile.hinge) profile.hinge = deepCopy(rig.profile.hinge);
  const rawConstraints = rig.constraints ?? rig.constraintStack ?? [];
  const constraints = Array.isArray(rawConstraints)
    ? rawConstraints
    : (Array.isArray(rawConstraints.constraints) ? rawConstraints.constraints : []);
  return {
    profile,
    pose: deepCopy(rig.pose || {}),
    meshes: deepCopy(rig.meshes || []),
    constraints: deepCopy(constraints),
    restPos,
    sourceKind: absolute ? 'skeleton-absolute' : 'profile-relative',
  };
}
function boneByName(resolved, name) {
  const b = resolved.profile.bones.find((x) => x.name === name);
  if (!b) throw new Error(`joint-motion-94: khong co khop '${name}' trong rig`);
  return b;
}
function childrenOf(resolved, name) {
  return resolved.profile.bones.filter((b) => b.parent === name);
}
function firstChild(resolved, name) {
  return childrenOf(resolved, name)[0] || null;
}
/** localEuler cua khop: pose[joint].rotDeg || [0,0,0]. */
function localEuler(resolved, jointName, pose) {
  const e = pose?.[jointName]?.rotDeg;
  return isVec3(e) ? [...e] : [0, 0, 0];
}
/** Huong gap (dau) cua khop ban le: tu profile min/max neu co, neu khong tu bang truc. */
function flexSign(resolved, jointName, role, side) {
  const bone = boneByName(resolved, jointName);
  if (Number.isFinite(bone.minDeg) && Number.isFinite(bone.maxDeg)) {
    if (bone.minDeg >= 0 && bone.maxDeg > 0) return 1;
    if (bone.maxDeg <= 0 && bone.minDeg < 0) return -1;
  }
  const entry = JOINT_AXIS_TABLE[role].flex;
  return side === 'R' ? entry.signR : entry.signL;
}
/** Truc gap chuan (don vi, trong khung cha): tu profile.hingeAxis neu co, neu khong tu bang truc. */
function flexAxisLocal(resolved, jointName, role) {
  const bone = boneByName(resolved, jointName);
  if (bone.hingeAxis && AXIS_INDEX[bone.hingeAxis] !== undefined) return bone.hingeAxis;
  return JOINT_AXIS_TABLE[role].flex.axis;
}
function unitAxis(axis) {
  return axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
}
/** Gioi han sinh ly tung thanh phan cho khop: uu tien profile.hinge (module 46), roi bang PHYSIOLOGICAL_LIMITS. */
export function physiologicalLimitsFor(rig, jointName) {
  const resolved = resolveRig(rig);
  const bone = boneByName(resolved, jointName);
  const [role] = roleOf(jointName);
  const limits = { ...PHYSIOLOGICAL_LIMITS[role] };
  // Hinge cua profile (vd elbow 0..145, wrist -70..70): ghi de flexion/extension.
  const hingeKey = { elbow: 'elbow', knee: 'knee', wrist: 'wrist', ankle: 'ankle' }[role];
  if (hingeKey) {
    try {
      const lim = jointLimitsFor(hingeKey, resolved.profile);
      if (lim.minBendDeg !== undefined) {
        limits.flexion = lim.maxBendDeg;
        limits.extension = -lim.minBendDeg;
      } else if (lim.minDeg !== undefined) {
        limits.flexion = Math.max(0, lim.maxDeg);
        limits.extension = Math.max(0, -lim.minDeg);
      }
    } catch { /* giu bang mac dinh */ }
  } else if (bone.hingeAxis && Number.isFinite(bone.minDeg) && Number.isFinite(bone.maxDeg)) {
    // Khop ban le khac (ngon chan/ngon tay) co min/max tren xuong: dung truc tiep.
    // (Khop cau co min/max +-120 chung chung thi KHONG dung — do khong phai gioi han gap.)
    const sign = flexSign(resolved, jointName, role, sideOf(jointName));
    if (sign > 0) { limits.flexion = Math.max(0, bone.maxDeg); limits.extension = Math.max(0, -bone.minDeg); }
    else { limits.flexion = Math.max(0, -bone.minDeg); limits.extension = Math.max(0, bone.maxDeg); }
  }
  return { role, limits, source: hingeKey ? 'profile.hinge' : 'PHYSIOLOGICAL_LIMITS' };
}

// ------------------------------------------------------------- chon khop ----
/**
 * listJoints(rig) — danh sach khop co trong rig de chon (vai, khuyu, co
 *   tay, hong, goi, co chan, cot song, co...). Moi xuong co cha (diem
 *   khop) + xuong goc hips deu la 1 khop. Tra [{name, label, labelShort,
 *   role, side, parent, child, boneLengthM}].
 */
export function listJoints(rig) {
  const resolved = resolveRig(rig);
  const out = [];
  for (const b of resolved.profile.bones) {
    const child = firstChild(resolved, b.name);
    if (b.parent === null && !child) continue;
    if (b.parent === null && b.name !== 'hips' && childrenOf(resolved, b.name).length === 0) continue;
    const [role, labelShort] = roleOf(b.name);
    const side = sideOf(b.name);
    out.push({
      name: b.name,
      label: side === 'C' ? labelShort : `${labelShort} ${sideWord(side)}`,
      labelShort,
      role,
      side,
      parent: b.parent,
      child: child ? child.name : null,
      boneLengthM: b.lengthM ?? 0,
    });
  }
  return out;
}

// ------------------------------------------------------------ clip / pose ---
function isClipInput(input) {
  if (!input || typeof input !== 'object') return false;
  if (Array.isArray(input)) return true;
  return Array.isArray(input.frames)
    || (input.tracks && typeof input.tracks === 'object');
}
/**
 * clipFrames(clip, profile) — chuan hoa clip ve [{time, pose}].
 * Chap nhan: clip tracks kieu 13/68 {tracks:{bone:{times,rotationsDeg}}},
 *   {frames:[{time,pose}]}, array pose/frame, hoac 1 pose map (1 frame).
 */
export function clipFrames(clip, profile) {
  if (Array.isArray(clip)) {
    return clip.map((f, i) => (f && f.pose
      ? { time: Number.isFinite(f.time) ? f.time : i, pose: f.pose }
      : { time: i, pose: f || {} }));
  }
  if (clip && Array.isArray(clip.frames)) {
    return clip.frames.map((f, i) => (f && f.pose
      ? { time: Number.isFinite(f.time) ? f.time : i, pose: f.pose }
      : { time: i, pose: f || {} }));
  }
  if (clip && clip.tracks && typeof clip.tracks === 'object') {
    const times = clipTimes(clip);
    if (times.length === 0) throw new Error('clipFrames: clip khong co frame nao');
    return times.map((t) => ({ time: t, pose: sampleClipPose(clip, profile, t) }));
  }
  if (clip && typeof clip === 'object') return [{ time: 0, pose: clip }];
  throw new Error('clipFrames: clip/pose khong hop le');
}
/** Pose day du: dien {rotDeg:[0,0,0]} cho moi xuong thieu (can cho module 30). */
function ensurePoseEntries(resolved, pose) {
  const out = deepCopy(pose || {});
  for (const b of resolved.profile.bones) {
    if (!out[b.name]) out[b.name] = { rotDeg: [0, 0, 0] };
    else if (!isVec3(out[b.name].rotDeg)) out[b.name].rotDeg = [0, 0, 0];
  }
  return out;
}
/** Lay pose 1 frame tu input (pose map hoac clip + opts.time). */
function framePose(resolved, input, opts = {}) {
  if (isClipInput(input)) {
    const frames = clipFrames(input, resolved.profile);
    if (Number.isFinite(opts.time)) {
      let best = frames[0];
      for (const f of frames) if (Math.abs(f.time - opts.time) < Math.abs(best.time - opts.time)) best = f;
      return { pose: best.pose, time: best.time, frameIndex: frames.indexOf(best), frames };
    }
    return { pose: frames[0].pose, time: frames[0].time, frameIndex: 0, frames };
  }
  return { pose: input || {}, time: opts.time ?? 0, frameIndex: 0, frames: null };
}

// ------------------------------------------- do 1 frame (dang realtime) ----
/**
 * measureJointFrame(resolved, jointName, pose) — moi so do hinh hoc + giai
 *   phau cua 1 khop tai 1 frame. Thuan, khong quet clip: UI goi moi frame
 *   khi phat clip. Tra object noi bo (cac ham muc 1-10 boc lai theo
 *   envelope {value, unit, threshold, severity, details}).
 */
export function measureJointFrame(resolved, jointName, pose) {
  const bone = boneByName(resolved, jointName);
  const [role, labelShort] = roleOf(jointName);
  const side = sideOf(jointName);
  const table = JOINT_AXIS_TABLE[role];
  const euler = localEuler(resolved, jointName, pose);
  const fk = computeFkWorld(resolved.profile, pose || {});
  const parent = bone.parent;
  const child = firstChild(resolved, jointName);
  const jointPos = fk.pos[jointName];
  const restPos = resolved.restPos[jointName];

  // --- Thanh phan giai phau tu Euler cuc bo (anh xa qua bang truc) ---
  const fSign = flexSign(resolved, jointName, role, side);
  const flexEntry = table.flex;
  const abdEntry = table.abd;
  const flexSigned = euler[AXIS_INDEX[flexEntry.axis]] * (side === 'R' ? flexEntry.signR : flexEntry.signL);
  // flexSign() (tu profile min/max) thang khi khop co hinge 1 chieu.
  const flexSignedEff = (Number.isFinite(bone.minDeg) && Number.isFinite(bone.maxDeg)
    && ((bone.minDeg >= 0 && bone.maxDeg > 0) || (bone.maxDeg <= 0 && bone.minDeg < 0)))
    ? euler[AXIS_INDEX[flexEntry.axis]] * fSign
    : flexSigned;
  const abdSigned = euler[AXIS_INDEX[abdEntry.axis]] * (side === 'R' ? abdEntry.signR : abdEntry.signL);
  let twistSigned = null;
  if (table.twist) {
    const t = table.twist;
    twistSigned = euler[AXIS_INDEX[t.axis]] * (side === 'R' ? t.signR : t.signL);
  }
  const components = {
    flexion: Math.max(0, flexSignedEff),
    extension: Math.max(0, -flexSignedEff),
    abduction: Math.max(0, abdSigned),
    adduction: Math.max(0, -abdSigned),
    internalRotation: twistSigned === null ? 0 : Math.max(0, twistSigned),
    externalRotation: twistSigned === null ? 0 : Math.max(0, -twistSigned),
  };
  const signed = { flex: flexSignedEff, abd: abdSigned, twist: twistSigned };

  // --- Goc gap FK: bend = 180 - goc trong tai khop (module 46/79) ---
  let bendDeg = null;
  let distalPos = null;
  let distalDir = null;
  if (child) {
    distalPos = fk.pos[child.name];
  } else if (bone.lengthM > 0) {
    // Xuong cuoi: duoi = dau khop + huong xuong (xoay world) * lengthM.
    const restDir = norm(bone.pos);
    distalPos = add(jointPos, scale(matVec(fk.rot[jointName], restDir), bone.lengthM));
  }
  if (parent && distalPos) {
    const parentPos = fk.pos[parent];
    const vIn = sub(parentPos, jointPos);
    const vOut = sub(distalPos, jointPos);
    if (len(vIn) > 1e-9 && len(vOut) > 1e-9) {
      bendDeg = 180 - angleDeg(vIn, vOut);
      distalDir = norm(vOut);
    }
  } else if (distalPos) {
    distalDir = norm(sub(distalPos, jointPos));
  }

  // --- Truc xoay: lay tu ma tran FK (nhat quan voi quy uoc Euler
  //   Rz.Ry.Rx cua module 68 — khong dung quaternion cua module 02 vi
  //   module 02 dung thu tu nguoc lai, se lech o pose xoay nhieu truc).
  //   R cuc bo = R_cha^T . R_khop; truc/goc tu cong thuc axis-angle.
  let rotationAxis = null;
  const parentRot = parent ? fk.rot[parent] : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const localRot = [
    [0, 1, 2].map((j) => parentRot[0][0] * fk.rot[jointName][0][j] + parentRot[1][0] * fk.rot[jointName][1][j] + parentRot[2][0] * fk.rot[jointName][2][j]),
    [0, 1, 2].map((j) => parentRot[0][1] * fk.rot[jointName][0][j] + parentRot[1][1] * fk.rot[jointName][1][j] + parentRot[2][1] * fk.rot[jointName][2][j]),
    [0, 1, 2].map((j) => parentRot[0][2] * fk.rot[jointName][0][j] + parentRot[1][2] * fk.rot[jointName][1][j] + parentRot[2][2] * fk.rot[jointName][2][j]),
  ];
  const trace = localRot[0][0] + localRot[1][1] + localRot[2][2];
  const qAngle = Math.acos(clamp((trace - 1) / 2, -1, 1)) * 180 / Math.PI;
  if (qAngle >= 0.01) {
    const s = 2 * Math.sin(qAngle * Math.PI / 180);
    const axisLocal = Math.abs(s) < 1e-9
      ? [1, 0, 0]
      : norm([
        (localRot[2][1] - localRot[1][2]) / s,
        (localRot[0][2] - localRot[2][0]) / s,
        (localRot[1][0] - localRot[0][1]) / s,
      ]);
    rotationAxis = {
      axisLocal: roundVec(axisLocal),
      axisWorld: roundVec(matVec(parentRot, axisLocal)),
      angleDeg: r3(qAngle),
    };
  }

  // --- Pivot: lech cau truc so voi vi tri chuan (tuong doi voi cha) ---
  let pivotDeviationMm = 0;
  let localOffsetDeviationMm = 0;
  let worldDeviationMm = dist(jointPos, restPos) * 1000;
  if (parent) {
    const parentPos = fk.pos[parent];
    const parentRot = fk.rot[parent];
    // Offset chuan (rest) xoay theo cha hien tai — dung khi cha xoay.
    const restOffsetWorld = matVec(parentRot, bone.pos);
    const actualOffset = sub(jointPos, parentPos);
    localOffsetDeviationMm = dist(actualOffset, restOffsetWorld) * 1000;
    pivotDeviationMm = localOffsetDeviationMm;
  } else {
    // Khop goc: offset la chinh vi tri world.
    pivotDeviationMm = worldDeviationMm;
    localOffsetDeviationMm = worldDeviationMm;
  }

  // --- Alignment: lech ngoai mat phang gap cua chuoi qua khop ---
  const alignment = measureChainAlignment(resolved, jointName, fk);

  return {
    joint: jointName, role, label: labelShort, side,
    euler: euler.map((v) => r3(v)),
    components, signed,
    bendDeg: bendDeg === null ? null : r3(bendDeg),
    distalDir: distalDir ? roundVec(distalDir) : null,
    rotationAxis,
    pivotPos: roundVec(jointPos),
    pivotRestPos: roundVec(restPos),
    pivotDeviationMm: r3(pivotDeviationMm),
    localOffsetDeviationMm: r3(localOffsetDeviationMm),
    worldDeviationMm: r3(worldDeviationMm),
    alignmentDeg: alignment.maxDeg,
    alignmentPairs: alignment.pairs,
    flexAxisLocal: flexAxisLocal(resolved, jointName, role),
  };
}

/**
 * measureChainAlignment(resolved, jointName, fk) — do lech ngoai mat phang
 *   gap: voi moi bo 3 xuong lien tiep qua khop, goc giua doan xa va hinh
 *   chieu cua no len mat phang gap (mat phang vuong goc truc gap, chua
 *   doan gan). Gap trong mat phang = 0 do (ke ca khi gap 90 do — do la
 *   flexion, khong phai lech). Tra {maxDeg, pairs:[{a, mid, b, deg}]}.
 */
export function measureChainAlignment(resolved, jointName, fk) {
  const bone = boneByName(resolved, jointName);
  // Chuoi: [ong, cha, khop, con, chau] (chi lay xuong ton tai).
  const names = [];
  if (bone.parent) {
    const p = boneByName(resolved, bone.parent);
    if (p.parent) names.push(p.parent);
    names.push(bone.parent);
  }
  names.push(jointName);
  let c = firstChild(resolved, jointName);
  if (c) {
    names.push(c.name);
    const gc = firstChild(resolved, c.name);
    if (gc) names.push(gc.name);
  }
  const pairs = [];
  let maxDeg = 0;
  for (let i = 1; i < names.length - 1; i++) {
    const [aName, midName, bName] = [names[i - 1], names[i], names[i + 1]];
    const a = fk.pos[aName], m = fk.pos[midName], b = fk.pos[bName];
    if (!a || !m || !b) continue;
    const u = sub(m, a);
    const v = sub(b, m);
    if (len(u) < 1e-9 || len(v) < 1e-9) continue;
    if (angleDeg(u, v) < 0.5) { pairs.push({ a: aName, mid: midName, b: bName, deg: 0 }); continue; }
    const [midRole] = roleOf(midName);
    const midBone = boneByName(resolved, midName);
    const hLocal = unitAxis(flexAxisLocal(resolved, midName, midRole));
    const midParentRot = midBone.parent ? fk.rot[midBone.parent] : fk.rot[midName];
    const h = norm(matVec(midParentRot, hLocal));
    const vN = norm(v);
    const vProj = sub(vN, scale(h, dot(vN, h)));
    let deg;
    if (len(vProj) < 1e-6) deg = 90;
    else deg = angleDeg(vN, norm(vProj));
    deg = r3(deg);
    pairs.push({ a: aName, mid: midName, b: bName, deg });
    if (deg > maxDeg) maxDeg = deg;
  }
  return { maxDeg: r3(maxDeg), pairs };
}

function resultEnvelope(item, jointName, value, unit, threshold, severity, details) {
  return { item, joint: jointName, value, unit, threshold, severity, details };
}
function thresholdOf(opts, key, fallback) {
  if (opts && opts.thresholds && opts.thresholds[key]) return opts.thresholds[key];
  return fallback;
}

// --------------------------------------------------------------- muc 1 ------
/**
 * 1. Joint Pivot — vi tri pivot tung khop (toa do world, m) + do lech
 *    pivot khoi vi tri chuan (mm). Vi tri chuan mac dinh = rest pose;
 *    truyen opts.referencePositions {bone:[x,y,z]} de so voi file goc
 *    (vd truoc khi sua). value = do lech cau truc (mm): 0 khi FK dung.
 *    threshold mac dinh: warn > 1 mm, fail > 5 mm.
 */
export function measureJointPivot(rig, jointName, input, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const { pose, time, frames } = framePose(resolved, input, opts);
  // referencePositions: vi tri chuan cua tung xuong (mac dinh restPos).
  const reference = opts.referencePositions || null;
  let m = measureJointFrame(resolved, jointName, pose);
  if (reference && isVec3(reference[jointName])) {
    const refPos = reference[jointName];
    const parent = boneByName(resolved, jointName).parent;
    m = { ...m };
    m.worldDeviationMm = r3(dist(m.pivotPos, refPos) * 1000);
    if (parent && isVec3(reference[parent])) {
      const refOffset = sub(refPos, reference[parent]);
      const fk = computeFkWorld(resolved.profile, pose);
      const actualOffset = sub(fk.pos[jointName], fk.pos[parent]);
      m.localOffsetDeviationMm = r3(dist(actualOffset, refOffset) * 1000);
      m.pivotDeviationMm = m.localOffsetDeviationMm;
    } else {
      m.pivotDeviationMm = m.worldDeviationMm;
      m.localOffsetDeviationMm = m.worldDeviationMm;
    }
  }
  const th = thresholdOf(opts, 'pivotLocalOffsetMm', DEFAULT_THRESHOLDS.pivotLocalOffsetMm);
  let driftMm = null;
  if (frames) {
    let minP = null, maxP = null;
    for (const f of frames) {
      const p = measureJointFrame(resolved, jointName, f.pose).pivotPos;
      if (!minP) { minP = [...p]; maxP = [...p]; continue; }
      for (let k = 0; k < 3; k++) { minP[k] = Math.min(minP[k], p[k]); maxP[k] = Math.max(maxP[k], p[k]); }
    }
    driftMm = r3(dist(minP, maxP) * 1000);
  }
  return resultEnvelope('pivot', jointName, m.pivotDeviationMm, 'mm', th,
    sevFrom(m.pivotDeviationMm, th.warn, th.fail), {
      position: m.pivotPos,
      restPosition: m.pivotRestPos,
      referencePosition: reference && isVec3(reference[jointName]) ? reference[jointName] : m.pivotRestPos,
      worldDeviationMm: m.worldDeviationMm,
      localOffsetDeviationMm: m.localOffsetDeviationMm,
      driftMm, time, framesChecked: frames ? frames.length : 1,
      note: 'Do lech cau truc (tuong doi voi cha); worldDeviation bao gom ca root motion.',
    });
}

// --------------------------------------------------------------- muc 2 ------
/**
 * 2. Joint Rotation Axis — truc xoay tung khop (vector truc cuc bo +
 *    world) + goc truc so voi truc chuan (do). Truc chuan = truc gap
 *    cua profile (hingeAxis) hoac bang truc. Khong xoay (goc < 0,01 do)
 *    thi truc = null, severity pass. threshold: warn > 5 do, fail > 15 do.
 */
export function measureJointRotationAxis(rig, jointName, input, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const { pose, time } = framePose(resolved, input, opts);
  const m = measureJointFrame(resolved, jointName, pose);
  const th = thresholdOf(opts, 'rotationAxisDeg', DEFAULT_THRESHOLDS.rotationAxisDeg);
  if (!m.rotationAxis) {
    return resultEnvelope('rotation-axis', jointName, 0, 'deg', th, 'pass', {
      axisLocal: null, axisWorld: null, rotationAngleDeg: 0, standardAxis: m.flexAxisLocal,
      time, note: 'Khop khong xoay o frame nay — khong co truc xoay do duoc.',
    });
  }
  const [role] = roleOf(jointName);
  const standardLocal = unitAxis(flexAxisLocal(resolved, jointName, role));
  // Truc la DUONG THANG vo huong: xoay quanh -Z cung truc voi xoay quanh
  // +Z (chi nguoc chieu) nen do lech = min(goc, 180 - goc).
  const rawDev = angleDeg(m.rotationAxis.axisLocal, standardLocal);
  const devDeg = r3(Math.min(rawDev, 180 - rawDev));
  return resultEnvelope('rotation-axis', jointName, devDeg, 'deg', th,
    sevFrom(devDeg, th.warn, th.fail), {
      axisLocal: m.rotationAxis.axisLocal,
      axisWorld: m.rotationAxis.axisWorld,
      rotationAngleDeg: m.rotationAxis.angleDeg,
      standardAxis: m.flexAxisLocal,
      standardAxisLocal: roundVec(standardLocal),
      time,
    });
}

// --------------------------------------------------------------- muc 3 ------
/**
 * 3. Joint Range of Motion — bien do chuyen dong tung khop (min/max do
 *    theo tung truc Euler + tung thanh phan giai phau) khi chay het clip.
 *    value = bien do lon nhat (max-min) trong cac thanh phan (do).
 *    severity: pass neu moi bien do trong gioi han sinh ly, warn/fail
 *    khi vuot (cung bang vuot gioi han nhu muc 14).
 */
export function measureJointRangeOfMotion(rig, jointName, clip, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const frames = clipFrames(clip, resolved.profile);
  const compKeys = ['flexion', 'extension', 'abduction', 'adduction', 'internalRotation', 'externalRotation'];
  const perComponent = {};
  for (const k of compKeys) perComponent[k] = { min: Infinity, max: -Infinity };
  const perEuler = { rx: { min: Infinity, max: -Infinity }, ry: { min: Infinity, max: -Infinity }, rz: { min: Infinity, max: -Infinity } };
  const bend = { min: Infinity, max: -Infinity };
  for (const f of frames) {
    const m = measureJointFrame(resolved, jointName, f.pose);
    for (const k of compKeys) {
      perComponent[k].min = Math.min(perComponent[k].min, m.components[k]);
      perComponent[k].max = Math.max(perComponent[k].max, m.components[k]);
    }
    ['rx', 'ry', 'rz'].forEach((ax, i) => {
      perEuler[ax].min = Math.min(perEuler[ax].min, m.euler[i]);
      perEuler[ax].max = Math.max(perEuler[ax].max, m.euler[i]);
    });
    if (m.bendDeg !== null) {
      bend.min = Math.min(bend.min, m.bendDeg);
      bend.max = Math.max(bend.max, m.bendDeg);
    }
  }
  const { limits } = physiologicalLimitsFor(rig, jointName);
  let maxRange = 0;
  let worst = 'pass';
  for (const k of compKeys) {
    const c = perComponent[k];
    c.range = r3(c.max - c.min);
    c.min = r3(c.min); c.max = r3(c.max);
    if (c.range > maxRange) maxRange = c.range;
    const s = sevVsLimit(c.max, limits[k]);
    if (s === 'fail') worst = 'fail';
    else if (s === 'warn' && worst !== 'fail') worst = 'warn';
  }
  for (const ax of ['rx', 'ry', 'rz']) {
    const e = perEuler[ax];
    e.range = r3(e.max - e.min);
    e.min = r3(e.min); e.max = r3(e.max);
  }
  const bendOut = bend.min === Infinity
    ? { min: null, max: null, range: null }
    : { min: r3(bend.min), max: r3(bend.max), range: r3(bend.max - bend.min) };
  return resultEnvelope('range-of-motion', jointName, r3(maxRange), 'deg',
    { warn: 'vuot gioi han sinh ly', fail: 'vuot > 5 do' }, worst, {
      perComponent, perEuler, bend: bendOut,
      framesChecked: frames.length,
      durationS: frames.length > 1 ? r3(frames[frames.length - 1].time - frames[0].time) : 0,
      note: 'Bien do = max - min tren toan clip; severity theo muc vuot gioi han sinh ly lon nhat.',
    });
}

// ------------------------------------------- muc 4-9 (chung 1 ham) ---------
const MOTION_COMPONENTS = {
  flexion: { key: 'flexion', limitKey: 'flexion' },
  extension: { key: 'extension', limitKey: 'extension' },
  abduction: { key: 'abduction', limitKey: 'abduction' },
  adduction: { key: 'adduction', limitKey: 'adduction' },
  'internal-rotation': { key: 'internalRotation', limitKey: 'internalRotation' },
  'external-rotation': { key: 'externalRotation', limitKey: 'externalRotation' },
};
/**
 * measureJointMotionComponent(rig, joint, input, component, opts) — muc
 *   4-9 dung chung: gia tri hien tai (tai opts.time / frame hien tai) +
 *   max khi chay clip (kem frame/time dat max). Neu input chi la 1 pose
 *   thi max = gia tri hien tai. severity theo gioi han sinh ly cua
 *   thanh phan do (vuot <= 5 do warn, > 5 do fail).
 */
export function measureJointMotionComponent(rig, jointName, input, component, opts = {}) {
  if (!MOTION_COMPONENTS[component]) throw new Error(`joint-motion-94: component khong biet '${component}'`);
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const { pose, time } = framePose(resolved, input, opts);
  const current = measureJointFrame(resolved, jointName, pose).components[MOTION_COMPONENTS[component].key];
  let max = current, maxTime = time, maxFrameIndex = 0;
  let framesChecked = 1;
  if (isClipInput(input)) {
    const frames = clipFrames(input, resolved.profile);
    framesChecked = frames.length;
    frames.forEach((f, i) => {
      const v = measureJointFrame(resolved, jointName, f.pose).components[MOTION_COMPONENTS[component].key];
      if (v > max) { max = v; maxTime = f.time; maxFrameIndex = i; }
    });
  }
  const { limits } = physiologicalLimitsFor(rig, jointName);
  const limit = limits[MOTION_COMPONENTS[component].limitKey];
  const bendNote = component === 'flexion' || component === 'extension'
    ? measureJointFrame(resolved, jointName, pose).bendDeg : undefined;
  return resultEnvelope(component, jointName, r3(current), 'deg',
    { min: 0, max: limit }, sevVsLimit(max, limit), {
      currentDeg: r3(current),
      maxDeg: r3(max),
      maxAtTime: maxTime,
      maxFrameIndex,
      framesChecked,
      time,
      limitDeg: limit,
      bendDegFk: bendNote === undefined ? undefined : bendNote,
      note: twistNoteFor(resolved, jointName, component),
    });
}
function twistNoteFor(resolved, jointName, component) {
  if (component !== 'internal-rotation' && component !== 'external-rotation') return undefined;
  const [role] = roleOf(jointName);
  if (JOINT_AXIS_TABLE[role].twist === null) {
    return 'Khop nay co truc gap song song truc doc (co tay/ngon tay): xoay trong/ngoai khong tach duoc tu du lieu nay, tra 0.';
  }
  return undefined;
}
export function measureJointFlexion(rig, jointName, input, opts = {}) {
  return measureJointMotionComponent(rig, jointName, input, 'flexion', opts);
}
export function measureJointExtension(rig, jointName, input, opts = {}) {
  return measureJointMotionComponent(rig, jointName, input, 'extension', opts);
}
export function measureJointAbduction(rig, jointName, input, opts = {}) {
  return measureJointMotionComponent(rig, jointName, input, 'abduction', opts);
}
export function measureJointAdduction(rig, jointName, input, opts = {}) {
  return measureJointMotionComponent(rig, jointName, input, 'adduction', opts);
}
export function measureJointInternalRotation(rig, jointName, input, opts = {}) {
  return measureJointMotionComponent(rig, jointName, input, 'internal-rotation', opts);
}
export function measureJointExternalRotation(rig, jointName, input, opts = {}) {
  return measureJointMotionComponent(rig, jointName, input, 'external-rotation', opts);
}

// -------------------------------------------------------------- muc 10 ------
/**
 * 10. Joint Alignment — do thang hang cua chuoi xuong qua khop: goc lech
 *    ngoai mat phang gap (do). Gap dung mat phang = 0 do (ke ca gap 90 do).
 *    Co khi lech qua nguong. threshold: warn > 5 do, fail > 15 do.
 *    Voi clip: value = tai frame hien tai, details.maxDeg = lon nhat clip.
 */
export function measureJointAlignment(rig, jointName, input, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const { pose, time } = framePose(resolved, input, opts);
  const m = measureJointFrame(resolved, jointName, pose);
  const th = thresholdOf(opts, 'alignmentDeg', DEFAULT_THRESHOLDS.alignmentDeg);
  let maxDeg = m.alignmentDeg, maxTime = time, maxFrameIndex = 0, framesChecked = 1;
  if (isClipInput(input)) {
    const frames = clipFrames(input, resolved.profile);
    framesChecked = frames.length;
    frames.forEach((f, i) => {
      const v = measureJointFrame(resolved, jointName, f.pose).alignmentDeg;
      if (v > maxDeg) { maxDeg = v; maxTime = f.time; maxFrameIndex = i; }
    });
  }
  return resultEnvelope('alignment', jointName, m.alignmentDeg, 'deg', th,
    sevFrom(Math.max(m.alignmentDeg, isClipInput(input) ? maxDeg : 0), th.warn, th.fail), {
      pairs: m.alignmentPairs,
      maxDeg: r3(maxDeg), maxAtTime: maxTime, maxFrameIndex,
      framesChecked, time,
      note: '0 do = doan xa nam dung mat phang gap (thang hang); lech la phan ngoai mat phang.',
    });
}

// --------------------------------------------------------- mesh (11-12) ----
function restMeshOf(resolved, opts = {}) {
  const mesh = opts.restMesh || resolved.meshes[0] || null;
  if (!mesh || !Array.isArray(mesh.positions) || !Array.isArray(mesh.indices)) return null;
  return mesh;
}
/**
 * rigidExpectedPositions(restMesh, resolved, jointName, pose, radius) —
 *   vi tri du kien neu da chi xoay cung theo khop: dinh trong vung khop,
 *   nam phia xa (doc theo huong xuong nghi) thi xoay quanh dau khop theo
 *   xoay world cua khop; dinh phia gan giu nguyen. Dung lam chuan de
 *   tinh bien dang that (deformed - expected) va lam proxy khi khong co
 *   skin that.
 */
export function rigidExpectedPositions(restMesh, resolved, jointName, pose, radius = 0.12) {
  const fk = computeFkWorld(resolved.profile, pose || {});
  const jointPos = fk.pos[jointName];
  const rot = fk.rot[jointName];
  const bone = boneByName(resolved, jointName);
  const child = firstChild(resolved, jointName);
  const restDirWorld = child
    ? norm(sub(resolved.restPos[child.name], jointPos))
    : norm(bone.pos);
  return restMesh.positions.map((p) => {
    if (dist(p, jointPos) > radius) return [...p];
    const rel = sub(p, jointPos);
    const along = dot(rel, restDirWorld);
    if (along <= 0) return [...p];
    return add(jointPos, matVec(rot, rel));
  });
}
function meshMissingResult(item, jointName, unit, threshold, what) {
  return resultEnvelope(item, jointName, null, unit, threshold, 'warn', {
    reason: `Khong co mesh de do ${what} — rig nay khong kem mesh (hoac mesh thieu positions/indices).`,
    note: 'Gan mesh (rig.meshes[0] = {positions, indices}) roi do lai; day la thieu du lieu, khong phai loi khop.',
  });
}

// -------------------------------------------------------------- muc 11 ------
/**
 * 11. Joint Volume — the tich vung khop (cm3), so rest pose vs pose hien
 *    tai (% giu the tich). Dung lai measureVolumePreservation (module 84,
 *    tetra fan module 83). value = % the tich giu duoc; threshold: mat
 *    > 5% warn, > 10% fail. opts: {radius=0.12, deformedPositions,
 *    restMesh}. Khong co deformedPositions -> proxy cung (bao toan the
 *    tich gan nhu tuyet doi — ghi ro).
 */
export function measureJointVolume(rig, jointName, input, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const mesh = restMeshOf(resolved, opts);
  const th = thresholdOf(opts, 'volumeLostPct', DEFAULT_THRESHOLDS.volumeLostPct);
  if (!mesh) return meshMissingResult('volume', jointName, '%', th, 'the tich');
  const { pose, time } = framePose(resolved, input, opts);
  const fk = computeFkWorld(resolved.profile, pose || {});
  const jointPos = fk.pos[jointName];
  const radius = opts.radius ?? 0.12;
  if (!(radius > 0)) throw new Error('measureJointVolume: radius phai > 0');
  const deformed = opts.deformedPositions
    || rigidExpectedPositions(mesh, resolved, jointName, pose, radius);
  const pres = measureVolumePreservation(mesh.positions, deformed, mesh.indices, jointPos, radius);
  const preservedPct = r2(pres.preservedRatio * 100);
  const lostPct = r2(pres.lostPct);
  return resultEnvelope('volume', jointName, preservedPct, '%', th,
    sevFrom(lostPct, th.warn, th.fail), {
      restVolumeCm3: pres.restVolumeCm3,
      deformedVolumeCm3: pres.deformedVolumeCm3,
      restVolumeM3: pres.restVolumeM3,
      deformedVolumeM3: pres.deformedVolumeM3,
      lostPct,
      regionTriangleCount: pres.regionTriangleCount,
      radius,
      deformedSource: opts.deformedPositions ? 'skinned (deformedPositions)' : 'rigid proxy (chua co skin that)',
      time,
      note: 'The tich tetra fan la proxy tren cung tap tam giac (module 83): so tuyet doi chi co nghia khi so tren cung vung; ti le giu the tich moi la so do chinh.',
    });
}

// -------------------------------------------------------------- muc 12 ------
/**
 * 12. Joint Deformation Area — vung da bien dang quanh khop: dien tich
 *    vung bien dang (cm2, dien tich tam giac rest cham dinh bien dang),
 *    do lech dinh max (mm), danh sach dinh bien dang manh (de viewport
 *    to mau). Bien dang = do lech so voi du kien xoay cung (residual) hoac
 *    xep xuyen tam (collapse, module 83); nguong dinh mac dinh 2 mm.
 *    value = dien tich cm2; severity theo maxResidualMm (warn > 10 mm,
 *    fail > 25 mm). opts: {radius=0.12, deformedPositions, restMesh,
 *    thresholdMm=2, maxVertices=50}.
 */
export function measureJointDeformationArea(rig, jointName, input, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const mesh = restMeshOf(resolved, opts);
  const th = thresholdOf(opts, 'deformationMm', DEFAULT_THRESHOLDS.deformationMm);
  if (!mesh) return meshMissingResult('deformation-area', jointName, 'cm²', th, 'bien dang');
  const { pose, time } = framePose(resolved, input, opts);
  const fk = computeFkWorld(resolved.profile, pose || {});
  const jointPos = fk.pos[jointName];
  const radius = opts.radius ?? 0.12;
  const thresholdMm = opts.thresholdMm ?? 2;
  if (!(radius > 0)) throw new Error('measureJointDeformationArea: radius phai > 0');
  if (!(thresholdMm >= 0)) throw new Error('measureJointDeformationArea: thresholdMm phai >= 0');
  const deformed = opts.deformedPositions
    || rigidExpectedPositions(mesh, resolved, jointName, pose, radius);
  const expected = rigidExpectedPositions(mesh, resolved, jointName, pose, radius);
  const [role] = roleOf(jointName);
  const hLocal = unitAxis(flexAxisLocal(resolved, jointName, role));
  const bone = boneByName(resolved, jointName);
  const parentRot = bone.parent ? fk.rot[bone.parent] : fk.rot[jointName];
  const hingeAxisWorld = norm(matVec(parentRot, hLocal));
  const collapse = measureRadialCollapse(mesh.positions, deformed, jointPos, hingeAxisWorld, radius);
  const collapseByVertex = new Map(collapse.perVertex.map((c) => [c.vertexIndex, c.collapseMm]));
  const perVertex = [];
  let maxResidualMm = 0;
  let maxCollapseMm = collapse.maxCollapseMm;
  mesh.positions.forEach((p, vi) => {
    const q = deformed[vi];
    if (!q || dist(p, jointPos) > radius) return;
    const residualMm = r3(dist(q, expected[vi]) * 1000);
    const collapseMm = collapseByVertex.get(vi) ?? 0;
    maxResidualMm = Math.max(maxResidualMm, residualMm);
    perVertex.push({
      vertexIndex: vi,
      position: roundVec(p),
      residualMm,
      collapseMm: r3(collapseMm),
      deformed: residualMm > thresholdMm || collapseMm > thresholdMm,
    });
  });
  maxResidualMm = r3(maxResidualMm);
  const flagged = perVertex.filter((v) => v.deformed);
  const flaggedSet = new Set(flagged.map((v) => v.vertexIndex));
  // Dien tich: tam giac rest co trong tam trong vung khop va cham >= 1 dinh bien dang.
  const tris = selectJointTriangles(mesh.positions, mesh.indices, jointPos, radius);
  let areaM2 = 0;
  let areaTriangles = 0;
  for (const [a, b, c] of tris) {
    if (!flaggedSet.has(a) && !flaggedSet.has(b) && !flaggedSet.has(c)) continue;
    const pa = mesh.positions[a], pb = mesh.positions[b], pc = mesh.positions[c];
    if (!pa || !pb || !pc) continue;
    areaM2 += len(cross(sub(pb, pa), sub(pc, pa))) / 2;
    areaTriangles++;
  }
  const areaCm2 = r2(areaM2 * 1e4);
  const maxVertices = opts.maxVertices ?? 50;
  const topVertices = [...flagged].sort((x, y) => Math.max(y.residualMm, y.collapseMm) - Math.max(x.residualMm, x.collapseMm)).slice(0, maxVertices);
  return resultEnvelope('deformation-area', jointName, areaCm2, 'cm²', th,
    sevFrom(Math.max(maxResidualMm, maxCollapseMm), th.warn, th.fail), {
      areaTriangles,
      regionTriangleCount: tris.length,
      maxResidualMm,
      maxCollapseMm: r3(maxCollapseMm),
      meanCollapseMm: collapse.meanCollapseMm,
      deformedVertexCount: flagged.length,
      regionVertexCount: perVertex.length,
      thresholdMm,
      radius,
      deformedVertices: topVertices,
      deformedSource: opts.deformedPositions ? 'skinned (deformedPositions)' : 'rigid proxy (chua co skin that)',
      time,
      note: 'Dinh bien dang = residual so voi xoay cung > nguong hoac xep xuyen tam > nguong; dien tich = tong dien tich tam giac rest cham dinh do.',
    });
}

// -------------------------------------------------------------- muc 13 ------
/**
 * listJointConstraints(rig, jointName) — rang buoc dang ap tren khop
 *   (source hoac target = khop), kem gia tri gioi han tu params.
 *   Tra [{id, type, source, target, influence, muted, locked, priority,
 *   params, limits}]. limits rut tu params (min/max, minDistance...).
 */
export function listJointConstraints(rig, jointName) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  return resolved.constraints
    .filter((c) => c && (c.source === jointName || c.target === jointName))
    .map((c) => {
      const p = c.params || {};
      const limits = {};
      if (p.min !== undefined || p.max !== undefined) { limits.min = p.min ?? null; limits.max = p.max ?? null; }
      if (p.minDistance !== undefined || p.maxDistance !== undefined) {
        limits.minDistance = p.minDistance ?? null; limits.maxDistance = p.maxDistance ?? null;
      }
      if (p.minDeg !== undefined || p.maxDeg !== undefined) { limits.minDeg = p.minDeg; limits.maxDeg = p.maxDeg; }
      return {
        id: c.id, type: c.type, source: c.source, target: c.target ?? null,
        axes: c.axes ? [...c.axes] : ['x', 'y', 'z'],
        influence: c.influence ?? 1, weight: c.weight ?? 1,
        priority: c.priority ?? 0, muted: !!c.muted, locked: !!c.locked,
        params: deepCopy(p), limits,
      };
    });
}
/**
 * toggleJointConstraint(rig, jointName, constraintId, enabled) — bat/tat
 *   1 constraint tren khop. Tra BAN COPY moi cua rig (input khong doi),
 *   kem {rig, constraint, enabled}. Throw neu khong co constraint do.
 */
export function toggleJointConstraint(rig, jointName, constraintId, enabled) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const idx = resolved.constraints.findIndex((c) => c && c.id === constraintId
    && (c.source === jointName || c.target === jointName));
  if (idx < 0) throw new Error(`toggleJointConstraint: khong co constraint '${constraintId}' tren khop '${jointName}'`);
  const next = deepCopy(rig);
  const list = Array.isArray(next.constraints)
    ? next.constraints
    : (next.constraintStack && Array.isArray(next.constraintStack.constraints)
      ? next.constraintStack.constraints : null);
  if (!list) throw new Error('toggleJointConstraint: rig khong giu duoc danh sach constraints de sua');
  const target = list.find((c) => c && c.id === constraintId);
  target.muted = !enabled;
  return { rig: next, constraint: deepCopy(target), enabled: !!enabled };
}
function romSummaryForFrames(resolved, jointName, frames, stack) {
  const compKeys = ['flexion', 'extension', 'abduction', 'adduction', 'internalRotation', 'externalRotation'];
  const acc = {};
  for (const k of compKeys) acc[k] = { min: Infinity, max: -Infinity };
  let applied = 0;
  let applyError = null;
  for (const f of frames) {
    let pose = ensurePoseEntries(resolved, f.pose);
    if (stack) {
      try { pose = applyConstraintStack(pose, stack); applied++; }
      catch (e) { if (!applyError) applyError = e.message; }
    }
    const m = measureJointFrame(resolved, jointName, pose);
    for (const k of compKeys) {
      acc[k].min = Math.min(acc[k].min, m.components[k]);
      acc[k].max = Math.max(acc[k].max, m.components[k]);
    }
  }
  for (const k of compKeys) {
    acc[k].min = r3(acc[k].min);
    acc[k].max = r3(acc[k].max);
    acc[k].range = r3(acc[k].max - acc[k].min);
  }
  return { perComponent: acc, appliedFrames: applied, applyError };
}
/**
 * 13. Joint Constraint — rang buoc tren khop + do lai chuyen dong khi
 *    tat constraint. value = do thay doi ROM lon nhat (do) truoc/sau khi
 *    tat. opts: {constraintId} (mac dinh: tat tat ca constraint cua khop).
 *    severity: pass neu doi <= 1 do, warn neu doi > 10 do (constraint
 *    dang gioi han manh — can xem lai), fail neu > 30 do.
 */
export function measureJointConstraint(rig, jointName, clip, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const frames = clipFrames(clip, resolved.profile);
  const all = listJointConstraints(rig, jointName);
  const th = thresholdOf(opts, 'constraintDeltaDeg', DEFAULT_THRESHOLDS.constraintDeltaDeg);
  const targetIds = opts.constraintId
    ? [opts.constraintId]
    : all.filter((c) => !c.muted).map((c) => c.id);
  if (opts.constraintId && !all.some((c) => c.id === opts.constraintId)) {
    throw new Error(`measureJointConstraint: khong co constraint '${opts.constraintId}' tren khop '${jointName}'`);
  }
  const fullStack = createConstraintStack();
  for (const c of resolved.constraints) {
    try { fullStack.constraints.push(deepCopy(c)); } catch { /* bo qua constraint loi */ }
  }
  const romBefore = romSummaryForFrames(resolved, jointName, frames, fullStack);
  const mutedStack = deepCopy(fullStack);
  for (const c of mutedStack.constraints) {
    if (targetIds.includes(c.id)) c.muted = true;
  }
  const romAfter = romSummaryForFrames(resolved, jointName, frames, mutedStack);
  const deltaPerComponent = {};
  let maxDelta = 0;
  for (const k of Object.keys(romBefore.perComponent)) {
    const d = {
      beforeRange: romBefore.perComponent[k].range,
      afterRange: romAfter.perComponent[k].range,
      beforeMax: romBefore.perComponent[k].max,
      afterMax: romAfter.perComponent[k].max,
      deltaRange: r3(romAfter.perComponent[k].range - romBefore.perComponent[k].range),
      deltaMax: r3(romAfter.perComponent[k].max - romBefore.perComponent[k].max),
    };
    deltaPerComponent[k] = d;
    maxDelta = Math.max(maxDelta, Math.abs(d.deltaRange), Math.abs(d.deltaMax));
  }
  maxDelta = r3(maxDelta);
  return resultEnvelope('constraint', jointName, maxDelta, 'deg', th,
    sevFrom(maxDelta, th.warn, th.fail), {
      constraints: all,
      disabledIds: targetIds,
      romBefore: romBefore.perComponent,
      romAfter: romAfter.perComponent,
      deltaPerComponent,
      framesChecked: frames.length,
      applyError: romBefore.applyError || romAfter.applyError || null,
      note: targetIds.length === 0
        ? 'Khop nay khong co constraint nao dang bat — ROM truoc/sau giong nhau.'
        : 'ROM truoc = ap dung day du stack (module 30); ROM sau = tat constraint da chon.',
    });
}

// -------------------------------------------------------------- muc 14 ------
/**
 * 14. Joint Limit — gioi han tung khop (min/max da dat) + canh bao khi
 *    clip vuot gioi han (frame nao, vuot bao nhieu do). value = do vuot
 *    lon nhat (0 neu khong vuot). severity: fail neu co vi pham, warn neu
 *    gan gioi han (trong 5 do), pass neu khong.
 */
export function measureJointLimit(rig, jointName, input, opts = {}) {
  const resolved = resolveRig(rig);
  boneByName(resolved, jointName);
  const { limits, source } = physiologicalLimitsFor(rig, jointName);
  const frames = isClipInput(input)
    ? clipFrames(input, resolved.profile)
    : [{ time: opts.time ?? 0, pose: input || {} }];
  const compKeys = ['flexion', 'extension', 'abduction', 'adduction', 'internalRotation', 'externalRotation'];
  const limitKey = { flexion: 'flexion', extension: 'extension', abduction: 'abduction', adduction: 'adduction', internalRotation: 'internalRotation', externalRotation: 'externalRotation' };
  const violations = [];
  const maxValues = {};
  for (const k of compKeys) maxValues[k] = 0;
  frames.forEach((f, i) => {
    const m = measureJointFrame(resolved, jointName, f.pose);
    for (const k of compKeys) {
      const v = m.components[k];
      if (v > maxValues[k]) maxValues[k] = r3(v);
      const lim = limits[limitKey[k]];
      if (v > lim) {
        violations.push({
          frame: i, time: f.time, component: k,
          valueDeg: r3(v), limitDeg: lim, excessDeg: r3(v - lim),
        });
      }
    }
  });
  const maxExcess = violations.length ? r3(Math.max(...violations.map((v) => v.excessDeg))) : 0;
  // Gan gioi han: chi xet thanh phan co gioi han > 0 (thanh phan gioi han
  // 0 nhu extension cua khuyu thi gia tri 0 o nghi la binh thuong, khong
  // phai "gan gioi han").
  const margins = compKeys
    .filter((k) => limits[limitKey[k]] > 0)
    .map((k) => limits[limitKey[k]] - maxValues[k]);
  const nearest = margins.length ? Math.min(...margins) : Infinity;
  let severity = 'pass';
  if (violations.length) severity = 'fail';
  else if (nearest <= 5) severity = 'warn';
  return resultEnvelope('limit', jointName, maxExcess, 'deg',
    { warn: 'gan gioi han (<= 5 do)', fail: 'vuot gioi han' }, severity, {
      limits: deepCopy(limits),
      limitSource: source,
      violations,
      violationCount: violations.length,
      maxValues,
      nearestMarginDeg: r3(nearest),
      framesChecked: frames.length,
    });
}
/**
 * resetJointLimitsToPhysiological(rig, jointName) — dat lai gioi han theo
 *   chuan sinh ly. Tra {joint, before, after, rig} — rig la BAN COPY moi
 *   (input khong doi) da ghi min/max xuong (chi khop ban le; khop cau chi
 *   tra gioi han thanh phan, khong ghi min/max xuong — ghi chu ro).
 */
export function resetJointLimitsToPhysiological(rig, jointName) {
  const resolved = resolveRig(rig);
  const bone = boneByName(resolved, jointName);
  const before = {
    minDeg: bone.minDeg ?? null,
    maxDeg: bone.maxDeg ?? null,
  };
  const { limits, role, source } = physiologicalLimitsFor(rig, jointName);
  const hingeRoles = ['elbow', 'knee', 'wrist', 'ankle', 'toe', 'finger'];
  const next = deepCopy(rig);
  let after;
  let note;
  const targetBone = next.profile?.bones?.find((b) => b.name === jointName)
    || next.skeleton?.bones?.find((b) => b.name === jointName)
    || (Array.isArray(next.bones) ? next.bones.find((b) => b.name === jointName) : null);
  if (hingeRoles.includes(role)) {
    // Gioi han ban le: flexion tu 0 (hoac -extension) toi maxFlexion.
    const sign = flexSign(resolved, jointName, role, sideOf(jointName));
    let minDeg, maxDeg;
    if (sign > 0) { minDeg = -limits.extension; maxDeg = limits.flexion; }
    else { minDeg = -limits.flexion; maxDeg = limits.extension; }
    after = { minDeg, maxDeg };
    if (targetBone) { targetBone.minDeg = minDeg; targetBone.maxDeg = maxDeg; }
    note = `Da ghi min/max xuong theo chuan sinh ly (${source}).`;
  } else {
    after = { minDeg: before.minDeg, maxDeg: before.maxDeg };
    note = 'Khop cau/khop truc: gioi han theo tung thanh phan (xem componentLimits), khong ghi min/max xuong.';
  }
  return {
    joint: jointName, role,
    before, after,
    componentLimits: deepCopy(limits),
    limitSource: source,
    rig: next,
    note,
  };
}

// ------------------------------------------- chay het 14 muc / xuat bao cao --
const ITEM_RUNNERS = {
  pivot: (resolved, joint, input, opts) => measureJointPivot({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  'rotation-axis': (resolved, joint, input, opts) => measureJointRotationAxis({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  'range-of-motion': (resolved, joint, input, opts) => measureJointRangeOfMotion({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  flexion: (resolved, joint, input, opts) => measureJointFlexion({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  extension: (resolved, joint, input, opts) => measureJointExtension({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  abduction: (resolved, joint, input, opts) => measureJointAbduction({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  adduction: (resolved, joint, input, opts) => measureJointAdduction({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  'internal-rotation': (resolved, joint, input, opts) => measureJointInternalRotation({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  'external-rotation': (resolved, joint, input, opts) => measureJointExternalRotation({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  alignment: (resolved, joint, input, opts) => measureJointAlignment({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  volume: (resolved, joint, input, opts) => measureJointVolume({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  'deformation-area': (resolved, joint, input, opts) => measureJointDeformationArea({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  constraint: (resolved, joint, input, opts) => measureJointConstraint({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
  limit: (resolved, joint, input, opts) => measureJointLimit({ profile: resolved.profile, pose: resolved.pose, meshes: resolved.meshes, constraints: resolved.constraints }, joint, input, opts),
};
function errorResult(item, jointName, err) {
  return {
    item, joint: jointName, value: null, unit: '', threshold: null,
    severity: 'fail', details: { error: err && err.message ? err.message : String(err) },
  };
}
/**
 * analyzeAllJoints(rig, clip, opts={}) — chay 14 muc cho moi khop 1 lan.
 *   clip: clip tracks kieu 13/68 hoac pose map (1 frame). opts: {time?
 *   (frame hien tai mac dinh = giua clip), radius?, deformedPositions?,
 *   thresholds?, onProgress({jointIndex, jointCount, joint, percent})}.
 *   Tra {window, jointCount, time, joints:[{joint, label, items,
 *   worstSeverity, passCount, warnCount, failCount}], summary}.
 *   Muc loi (vd thieu mesh thi volume/deformation tra warn, khong throw)
 *   duoc ghi lai chu khong dung ca bang.
 */
export function analyzeAllJoints(rig, clip, opts = {}) {
  const resolved = resolveRig(rig);
  const joints = listJoints(rig);
  const rigForItems = {
    profile: resolved.profile, pose: resolved.pose,
    meshes: resolved.meshes, constraints: resolved.constraints,
  };
  let frames = null;
  let time = opts.time;
  if (isClipInput(clip)) {
    frames = clipFrames(clip, resolved.profile);
    if (!Number.isFinite(time)) time = frames[Math.floor(frames.length / 2)].time;
  } else {
    time = time ?? 0;
  }
  // Input cho muc don-frame: pose tai `time`; muc quet-clip: clip goc.
  const singleInput = frames
    ? (() => { let best = frames[0]; for (const f of frames) if (Math.abs(f.time - time) < Math.abs(best.time - time)) best = f; return best.pose; })()
    : (clip || {});
  const singleFrameItems = new Set(['pivot', 'rotation-axis', 'volume', 'deformation-area']);
  // Cac muc con lai (ROM/limit/constraint + flexion/extension/abduction/
  // adduction/xoay/alignment) nhan clip: tra gia tri hien tai tai `time`
  // + max tren toan clip — dung nhu yeu cau "gia tri hien tai + max".
  const out = [];
  const summary = { pass: 0, warn: 0, fail: 0, total: 0 };
  joints.forEach((j, idx) => {
    const items = {};
    let worst = 'pass';
    let passCount = 0, warnCount = 0, failCount = 0;
    for (const { id } of JOINT_MOTION_ITEMS) {
      try {
        const useClip = !singleFrameItems.has(id) && frames ? clip : singleInput;
        const itemOpts = { ...opts, time };
        const r = ITEM_RUNNERS[id](resolved, j.name, useClip, itemOpts);
        items[id] = r;
      } catch (e) {
        items[id] = errorResult(id, j.name, e);
      }
      const s = items[id].severity;
      summary.total++;
      if (s === 'pass') { summary.pass++; passCount++; }
      else if (s === 'warn') { summary.warn++; warnCount++; }
      else { summary.fail++; failCount++; }
      if (s === 'fail') worst = 'fail';
      else if (s === 'warn' && worst !== 'fail') worst = 'warn';
    }
    out.push({
      joint: j.name, label: j.label, role: j.role, side: j.side,
      items, worstSeverity: worst, passCount, warnCount, failCount,
    });
    if (typeof opts.onProgress === 'function') {
      opts.onProgress({
        jointIndex: idx, jointCount: joints.length, joint: j.name,
        percent: Math.round(((idx + 1) / joints.length) * 100),
      });
    }
  });
  return {
    window: 'joint-motion', jointCount: joints.length, time,
    clipName: clip && clip.name ? clip.name : null,
    joints: out, summary,
  };
}

/**
 * exportJointAnalysisReport(results, opts={format:'json'|'text'}) — xuat
 *   bao cao phan tich khop: object thuan (JSON-serializable) hoac text
 *   tieng Viet. Khong ghi file, khong localStorage.
 */
export function exportJointAnalysisReport(results, opts = {}) {
  if (!results || !Array.isArray(results.joints)) {
    throw new Error('exportJointAnalysisReport: results phai la ket qua cua analyzeAllJoints()');
  }
  const format = opts.format || 'json';
  const generatedAt = new Date().toISOString();
  if (format === 'text') {
    const lines = [];
    lines.push('BAO CAO PHAN TICH CHUYEN DONG KHOP (RIGA 2.4 — Joint Motion Analysis)');
    lines.push(`Tao luc: ${generatedAt}`);
    lines.push(`Khop: ${results.jointCount} — Tong muc: ${results.summary.total} (pass ${results.summary.pass}, warn ${results.summary.warn}, fail ${results.summary.fail})`);
    lines.push('');
    for (const j of results.joints) {
      lines.push(`[${j.worstSeverity.toUpperCase()}] ${j.joint} — ${j.label} (pass ${j.passCount}, warn ${j.warnCount}, fail ${j.failCount})`);
      for (const { id, name } of JOINT_MOTION_ITEMS) {
        const it = j.items[id];
        const tag = (it.severity || 'fail').toUpperCase();
        const val = it.value === null || it.value === undefined ? '—' : `${it.value} ${it.unit || ''}`.trim();
        lines.push(`  [${tag}] ${name}: ${val}`);
      }
    }
    return lines.join('\n');
  }
  if (format !== 'json') throw new Error(`exportJointAnalysisReport: format phai la 'json' hoac 'text', nhan '${format}'`);
  return {
    window: 'joint-motion',
    generatedAt,
    jointCount: results.jointCount,
    time: results.time ?? null,
    clipName: results.clipName ?? null,
    summary: { ...results.summary },
    joints: results.joints.map((j) => ({
      joint: j.joint, label: j.label, role: j.role, side: j.side,
      worstSeverity: j.worstSeverity,
      passCount: j.passCount, warnCount: j.warnCount, failCount: j.failCount,
      items: Object.fromEntries(Object.entries(j.items).map(([id, it]) => [id, {
        value: it.value, unit: it.unit, threshold: it.threshold,
        severity: it.severity, details: it.details,
      }])),
    })),
  };
}

// ------------------------------------------------------------- mo ta cua so --
/**
 * describeJointMotionWindow() — cau truc cua so cho integrator noi UI:
 *   id, tieu de, 14 muc (do gi + don vi + nguong mac dinh).
 */
export function describeJointMotionWindow() {
  return {
    id: 'joint-motion',
    title: 'Phân tích chuyển động khớp',
    titleEn: 'Joint Motion Analysis',
    version: 'RIGA 2.4',
    itemCount: JOINT_MOTION_ITEMS.length,
    items: JOINT_MOTION_ITEMS.map((it) => {
      const th = {
        pivot: DEFAULT_THRESHOLDS.pivotLocalOffsetMm,
        'rotation-axis': DEFAULT_THRESHOLDS.rotationAxisDeg,
        'range-of-motion': { warn: 'vượt giới hạn sinh lý', fail: 'vượt > 5°' },
        flexion: { min: 0, max: 'giới hạn sinh lý theo khớp' },
        extension: { min: 0, max: 'giới hạn sinh lý theo khớp' },
        abduction: { min: 0, max: 'giới hạn sinh lý theo khớp' },
        adduction: { min: 0, max: 'giới hạn sinh lý theo khớp' },
        'internal-rotation': { min: 0, max: 'giới hạn sinh lý theo khớp' },
        'external-rotation': { min: 0, max: 'giới hạn sinh lý theo khớp' },
        alignment: DEFAULT_THRESHOLDS.alignmentDeg,
        volume: DEFAULT_THRESHOLDS.volumeLostPct,
        'deformation-area': DEFAULT_THRESHOLDS.deformationMm,
        constraint: DEFAULT_THRESHOLDS.constraintDeltaDeg,
        limit: DEFAULT_THRESHOLDS.limitOverDeg,
      }[it.id];
      return { id: it.id, name: it.name, unit: it.unit, threshold: th };
    }),
    functions: [
      'listJoints', 'measureJointPivot', 'measureJointRotationAxis',
      'measureJointRangeOfMotion', 'measureJointFlexion', 'measureJointExtension',
      'measureJointAbduction', 'measureJointAdduction',
      'measureJointInternalRotation', 'measureJointExternalRotation',
      'measureJointAlignment', 'measureJointVolume', 'measureJointDeformationArea',
      'listJointConstraints', 'toggleJointConstraint', 'measureJointConstraint',
      'measureJointLimit', 'resetJointLimitsToPhysiological',
      'analyzeAllJoints', 'exportJointAnalysisReport',
    ],
    notes: [
      'Muc don-frame (pivot, axis, flexion... alignment, volume, deformation) nhan pose hien tai — goi moi frame khi phat clip.',
      'ROM / Limit / Constraint quet het clip; analyzeAllJoints chay 14 muc cho moi khop 1 lan.',
      'Volume / Deformation can mesh; deformedPositions tu skin that la tot nhat, neu khong co thi dung proxy cung (ghi ro trong details).',
    ],
  };
}
