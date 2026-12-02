// 101-control-rig.js — RIGA 2.4 CUA SO "Control Rig — 11.1 Global Controllers"
// (cua so rieng, ngoai 2.060 muc — FEATURE_MAP giu nguyen tong)
// Lam gi: 10 GLOBAL CONTROLLER + 5 MO RONG cho Animator, dang du lieu THUAN:
//   Global, Master, Root, Character, Ground, World, Center of Mass,
//   Trajectory, Orientation, Scale
//   + mo rong: Hip, Chest, Head, Prop, Camera.
// NGUYEN TAC (user ghi ro): Control Rig KHONG nhat thiet trung voi Deform
// Skeleton. Control rig la lop dieu khien danh cho Animator; deform skeleton
// di theo sau qua lop trung gian (ham drive o day). Moi ham tra CA 2 LOP:
//   - controlRig: transform cua controller (vi tri/xoay/scale, met/do)
//   - deformSkeleton: pose + vi tri world cua xuong sau khi drive (FK)
//   - measure: so do truoc/sau (mm/do) de integrator hien len viewport.
// Gioi han:
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Moi ham KHONG mutate input (tra state moi); sai thi throw Error ro rang.
//   - Don vi met, do, mm. Euler XYZ theo quy uoc module 68 (R = Rz*Ry*Rx,
//     giong three.js); gan gimbal lock (|ry| ~ 90°) Euler mat chinh xac.
//   - FK dung lai computeFkWorld module 68 (profile human 1.8 m mac dinh,
//     nhung ham nhan bat ky profile nao theo schema CONTRACT 03-06).
//   - Foot lock (Root/Ground): giai IK 2-bone giai tich trong mat phang
//     doc (sagittal) cua tung chan, o he hips-local — CHINH XAC khi root
//     chi dich chuyen / xoay yaw (truong hop test); root pitch/roll lon thi
//     solver chieu len mat phang doc va bao lateralResidualMm (do that sau
//     FK, khong giau). Co chan (foot) duoc bu de GIU PHANG (world rx ~ 0,
//     nhu module 51) — khong thi ngon chan choc qua dat khi goi gap.
//     Chan chi vua cham dat khi thang dung (hip 0.87 m, chan dai 0.843 m):
//     rest gap toe-dat = 20 mm, foot joint-dat = 30 mm.
//   - footPlants luu o HE CHARACTER: global/master/world/character doi thi
//     chan doi theo (toan than dich chuyen); chi root/hip doi thi chan
//     GHIM (do la y nghia cua foot lock). Ground doi thi plant y doi theo
//     (chinh xac khi master scale = 1).
//   - Ground: mat dat la mat phang y = groundY (he master); chan "cham dat"
//     = giu NGUYEN khoang cach chan-dat luc rest (30 mm foot joint) sau khi
//     dat doi — neu dat nang qua tam voi thi bao reachable:false + gap that.
//   - COM: lean than tren (spine 40% / chest 60%) de dich khoi tam; de chan
//     la hinh chu nhat bao 2 ban chan (x ±0.07 m, z -0.05..+0.17 m).
//   - Trajectory: diem duong luu o HE MASTER (master doi thi duong doi theo);
//     nhan vat di theo duong voi toc do deu, heading = tiep tuyen.
//   - Camera/Prop: tinh tu pose FK — camera di theo nhan vat, prop di theo
//     nhan vat hoac 1 xuong cu the.
//   - Ve gizmo, keo/xoay/scale tren viewport, luu file: thuoc integrator.

import { computeFkWorld } from './68-ikfk-global.js';

// --- Tien ich ---------------------------------------------------------------
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function round3(n) { const r = Math.round(n * 1e3) / 1e3; return r === 0 ? 0 : r; }
function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vecLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vecDist(a, b) { return vecLen(vecSub(a, b)); }

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

// --- Euler <-> ma tran (quy uoc module 68: R = Rz*Ry*Rx) ---------------------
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
  return [round6(rx), round6(ry), round6(rz)];
}
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matTranspose(A) {
  return [[A[0][0], A[1][0], A[2][0]], [A[0][1], A[1][1], A[2][1]], [A[0][2], A[1][2], A[2][2]]];
}
function matVec3(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}
function applyTransform(R, t, p) { return vecAdd(matVec3(R, p), t); }

// --- Dinh nghia cua so -------------------------------------------------------

/** 10 Global Controller goc (11.1). */
export const GLOBAL_CONTROLLERS = Object.freeze([
  { id: 'global', title: 'Global Control', desc: 'Điều khiển toàn bộ nhân vật: di chuyển/xoay/scale tất cả (áp lên hips + toàn bộ xương con). Đo vị trí toàn thân trước/sau (mm).' },
  { id: 'master', title: 'Master Control', desc: 'Controller tổng cao nhất: di chuyển cả nhân vật + ground + trajectory. Đo vị trí master, ground (world) và điểm đường đi trước/sau.' },
  { id: 'root', title: 'Root Control', desc: 'Điều khiển root (hips): thân trên đi theo, chân IK giữ nguyên nếu bật foot lock. Đo chân có trượt không (mm).' },
  { id: 'character', title: 'Character Control', desc: 'Điều khiển nhân vật tách khỏi ground/world: vị trí + hướng nhân vật trên mặt đất. Đo hướng nhân vật (độ).' },
  { id: 'ground', title: 'Ground Control', desc: 'Điều khiển mặt đất: nâng/hạ mặt đất, nhân vật tự điều chỉnh chân chạm đất (IK 2-bone). Đo khoảng cách chân–đất sau khi đổi (mm).' },
  { id: 'world', title: 'World Control', desc: 'Điều khiển world: xoay/dời toàn bộ cảnh gồm nhân vật + ground + trajectory. Đo vị trí world trước/sau.' },
  { id: 'com', title: 'Center of Mass', desc: 'Controller khối tâm: di chuyển khối tâm, thân nghiêng theo để giữ thăng bằng. Đo vị trí khối tâm + góc nghiêng thân; cảnh báo mất thăng bằng khi khối tâm ra khỏi đế chân.' },
  { id: 'trajectory', title: 'Trajectory Control', desc: 'Điều khiển quỹ đạo di chuyển: vẽ/sửa đường đi; nhân vật đi theo đường khi phát clip. Trả vị trí nhân vật theo thời gian trên đường, độ lệch khỏi đường (mm), danh sách điểm đường để viewport vẽ.' },
  { id: 'orientation', title: 'Orientation Control', desc: 'Điều khiển hướng: xoay hướng nhân vật không đổi vị trí. Đo góc hướng trước/sau (độ) + độ dời vị trí (~0).' },
  { id: 'scale', title: 'Scale Control', desc: 'Điều khiển scale toàn nhân vật: scale cả control rig + deform skeleton theo. Đo chiều cao trước/sau (m) + tỉ lệ.' },
]);

/** 5 controller MO RONG ngoai 10 muc goc (ghi rieng la mo rong). */
export const EXTENDED_CONTROLLERS = Object.freeze([
  { id: 'hip', title: 'Hip Control (mở rộng)', desc: 'Điều khiển hông: dời/xoay hông trên root; thân trên + chân đi theo qua FK/IK. Đo vị trí/góc hông.' },
  { id: 'chest', title: 'Chest Control (mở rộng)', desc: 'Điều khiển ngực: xoay ngực (spine nhận 40% góc để cong tự nhiên). Đo góc ngực + vị trí đầu.' },
  { id: 'head', title: 'Head Control (mở rộng)', desc: 'Điều khiển đầu: xoay đầu (neck nhận 50% góc). Đo góc đầu (world).' },
  { id: 'prop', title: 'Prop Control (mở rộng)', desc: 'Điều khiển đạo cụ theo nhân vật: prop bám nhân vật hoặc 1 xương cụ thể; di chuyển/xoay đạo cụ, nhân vật đi thì đạo cụ đi theo. Đo vị trí đạo cụ (world).' },
  { id: 'camera', title: 'Camera Control (mở rộng)', desc: 'Controller gắn camera theo nhân vật: vị trí/góc camera tính từ nhân vật (offset theo hướng nhân vật, nhìn về xương lookAt). Đo vị trí/góc camera trước/sau khi nhân vật di chuyển.' },
]);

export const ALL_CONTROLLER_IDS = Object.freeze([
  ...GLOBAL_CONTROLLERS.map((c) => c.id),
  ...EXTENDED_CONTROLLERS.map((c) => c.id),
]);

export const WINDOW_SPEC_101 = Object.freeze({
  id: 'control-rig',
  title: 'Control Rig — 11.1 Global Controllers',
  tab: 'RIGA 2.3',
  items: GLOBAL_CONTROLLERS,
  extendedItems: EXTENDED_CONTROLLERS,
  layers: ['control (control rig — animator cầm)', 'deform (deform skeleton — đi theo sau qua drive)'],
  inputs: ['state tao bang createControlRig(profile)', 'profile theo schema CONTRACT (03-06)'],
  outputs: ['state moi (khong mutate input)', '{controlRig, deformSkeleton, measure} moi lan doi'],
  criterion: 'Global doi dung so mm; root + foot lock giu chan truot ~0 mm; ground doi xong chan-dat giu nguyen 30 mm; trajectory lech < 1 mm; orientation xoay dung goc, vi tri ~0; scale doi chieu cao dung ti le; preset round-trip khop 100%; reset ve dung mac dinh',
});

// Trong so khoi luong uoc luong cho khoi tam (tong = 1.00).
const COM_WEIGHTS = Object.freeze({
  hips: 0.22, spine: 0.10, chest: 0.14, neck: 0.02, head: 0.06,
  shoulder_L: 0.02, shoulder_R: 0.02,
  upperArm_L: 0.025, upperArm_R: 0.025,
  lowerArm_L: 0.015, lowerArm_R: 0.015,
  hand_L: 0.01, hand_R: 0.01,
  upperLeg_L: 0.09, upperLeg_R: 0.09,
  lowerLeg_L: 0.05, lowerLeg_R: 0.05,
  foot_L: 0.015, foot_R: 0.015,
  toe_L: 0.005, toe_R: 0.005,
});

// De chan: hinh chu nhat bao 2 ban chan (nua rong 0.07 m, got -0.05 m, mui +0.17 m).
const FOOT_HALF_WIDTH_M = 0.07;
const FOOT_HEEL_M = -0.05;
const FOOT_TOE_M = 0.17;

// --- Tao state ---------------------------------------------------------------

function checkProfile(profile) {
  if (!profile || !Array.isArray(profile.bones) || !profile.bones.length) {
    throw new Error('createControlRig: profile cần bones[] (schema CONTRACT 03-06)');
  }
  const names = new Set(profile.bones.map((b) => b.name));
  for (const need of ['hips', 'spine', 'chest', 'neck', 'head']) {
    if (!names.has(need)) throw new Error(`createControlRig: profile thiếu xương '${need}'`);
  }
}

function defaultController(id, title, extra = {}) {
  return {
    id,
    name: title,
    layer: 'control',
    position: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    shape: null,
    color: null,
    ...extra,
  };
}

/**
 * createControlRig(profile, opts={}) => state moi.
 * opts: {name?, footLockL?, footLockR?, groundY?}
 * State gom: controllers (15), selection, groundY, world, footLock,
 * footPlants (vi tri cua 2 ban chan khi lock, luu o HE CHARACTER — giong
 * he dat cua nhan vat: global/master/world/character doi thi plant doi theo
 * de chan di theo than; chi root/hip doi thi plant dung yen trong world de
 * chan ghim), trajectory, props, camera, defaults (snapshot de reset).
 */
export function createControlRig(profile, opts = {}) {
  checkProfile(profile);
  const rest = computeFkWorld(profile, {}).pos;
  const controllers = {};
  for (const c of GLOBAL_CONTROLLERS) controllers[c.id] = defaultController(c.id, c.title);
  for (const c of EXTENDED_CONTROLLERS) controllers[c.id] = defaultController(c.id, c.title);
  controllers.trajectory.points = [];
  controllers.trajectory.closed = false;
  controllers.trajectory.speedMps = 1.0;
  controllers.ground.position = [0, opts.groundY ?? 0, 0];
  const state = {
    version: 1,
    kind: 'control-rig',
    name: opts.name ?? 'ControlRig',
    profileId: profile.id ?? 'unknown',
    heightM: profile.heightM ?? 1.8,
    controllers,
    selection: [],
    groundY: opts.groundY ?? 0,
    world: { position: [0, 0, 0], rotationDeg: [0, 0, 0] },
    footLock: { leg_L: opts.footLockL ?? true, leg_R: opts.footLockR ?? true },
    footPlants: {
      leg_L: [...(rest.foot_L || [0, 0.03, 0])],
      leg_R: [...(rest.foot_R || [0, 0.03, 0])],
    },
    trajectory: { points: [], closed: false, speedMps: 1.0 },
    props: [],
    camera: { offset: [0, 0.4, -2.5], lookAtBone: 'head', fovDeg: 50 },
    defaults: null,
  };
  state.defaults = {
    controllers: deepCopy(controllers),
    selection: [],
    groundY: state.groundY,
    world: deepCopy(state.world),
    footLock: deepCopy(state.footLock),
    footPlants: deepCopy(state.footPlants),
    trajectory: deepCopy(state.trajectory),
    props: [],
    camera: deepCopy(state.camera),
  };
  return state;
}

function validateState(state) {
  if (!state || state.kind !== 'control-rig' || !state.controllers) {
    throw new Error('state phải tạo bằng createControlRig');
  }
}
function cloneState(state) {
  validateState(state);
  return deepCopy(state);
}
function validatePatch(patch, fields) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('patch phải là object');
  for (const f of fields) {
    if (patch[f] !== undefined && !isVec3(patch[f])) throw new Error(`patch.${f} phải là [x,y,z] số hữu hạn`);
  }
}

/** getController(state, id) => controller (ban copy) hoac null. */
export function getController(state, id) {
  validateState(state);
  const c = state.controllers[id];
  return c ? deepCopy(c) : null;
}

/** listControllers(state, filter?) => mang controller (ban copy). filter: {kind?: 'global'|'extension'} */
export function listControllers(state, filter = {}) {
  validateState(state);
  const ids = ALL_CONTROLLER_IDS.filter((id) => {
    if (filter.kind === 'global') return GLOBAL_CONTROLLERS.some((c) => c.id === id);
    if (filter.kind === 'extension') return EXTENDED_CONTROLLERS.some((c) => c.id === id);
    return true;
  });
  return ids.map((id) => deepCopy(state.controllers[id]));
}

// --- Drive: control rig -> deform skeleton -----------------------------------

function scaleFactor(state) {
  const s = state.controllers.scale.scale[0];
  if (!isNum(s) || s <= 0) throw new Error('scale control: scale phải > 0');
  return s;
}

function scaledProfile(profile, s) {
  return {
    ...profile,
    bones: profile.bones.map((b) => ({ ...b, pos: b.pos.map((v) => v * s) })),
  };
}

/**
 * solveLeg2BoneRx(upperLenM, lowerLenM, hipJointLocal, footTargetLocal)
 *   => {upperRx, lowerRx, kneeLocal:[y,z], reachable, clampedMm, lateralResidualMm}
 * IK 2-bone giai tich trong mat phang doc (y,z) he hips-local.
 * hipJointLocal / footTargetLocal: [x,y,z] he hips-local (goc = hips).
 * upperLenM: do dai upperLeg; lowerLenM: |offset foot tu lowerLeg|.
 * Goi chon ve phia truoc (+z, pole mac dinh). Target vuot tam voi thi kep
 * ve bien tam voi va bao clampedMm > 0 (khong giau).
 */
export function solveLeg2BoneRx(upperLenM, lowerLenM, hipJointLocal, footTargetLocal, baseAngleRad = Math.atan2(0.05, -0.42)) {
  if (!isNum(upperLenM) || upperLenM <= 0) throw new Error('solveLeg2BoneRx: upperLenM phải > 0');
  if (!isNum(lowerLenM) || lowerLenM <= 0) throw new Error('solveLeg2BoneRx: lowerLenM phải > 0');
  if (!isVec3(hipJointLocal) || !isVec3(footTargetLocal)) throw new Error('solveLeg2BoneRx: hipJointLocal/footTargetLocal phải là [x,y,z]');
  if (!isNum(baseAngleRad)) throw new Error('solveLeg2BoneRx: baseAngleRad phải là số');
  const a = upperLenM;
  const b = lowerLenM;
  const lateralResidualMm = round6(Math.abs(footTargetLocal[0] - hipJointLocal[0]) * 1000);
  // Giai trong mat phang (y,z); x lay theo hip joint.
  const ty = footTargetLocal[1] - hipJointLocal[1];
  const tz = footTargetLocal[2] - hipJointLocal[2];
  let d = Math.hypot(ty, tz);
  const dMin = Math.abs(a - b) + 1e-6;
  const dMax = a + b - 1e-6;
  let clampedMm = 0;
  let reachable = true;
  if (d > dMax) { clampedMm = round6((d - dMax) * 1000); d = dMax; reachable = false; }
  else if (d < dMin) { clampedMm = round6((dMin - d) * 1000); d = dMin; reachable = false; }
  if (d < 1e-9) {
    return { upperRx: 0, lowerRx: 0, kneeLocal: [hipJointLocal[1], hipJointLocal[2] - a], reachable: false, clampedMm, lateralResidualMm };
  }
  const thetaT = Math.atan2(tz, ty); // goc cua target trong mat phang (y,z)
  const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
  const A = Math.acos(cosA);
  // 2 nghiem goi: thetaT ± A; chon goi co z lon hon (ve truoc).
  const k1 = [a * Math.cos(thetaT + A), a * Math.sin(thetaT + A)];
  const k2 = [a * Math.cos(thetaT - A), a * Math.sin(thetaT - A)];
  const knee = k1[1] > k2[1] ? k1 : k2; // [y,z] tuong doi hip joint
  const u1y = knee[0] / a, u1z = knee[1] / a;
  const upperRx = Math.atan2(-u1z, -u1y) * RAD; // Rx(rx)·(0,-1) = (u1y,u1z)
  // Doan 2: tu goi toi target; huong goc cua doan 2 (lowerLeg -> foot) trong
  // mat phang (y,z) la baseAngleRad (vd human: atan2(0.05, -0.42) — foot
  // lech +0.05 m ve truoc so voi duong co chan).
  const baseAngle = baseAngleRad;
  const v2y = ty - knee[0], v2z = tz - knee[1];
  const thetaTotal = Math.atan2(v2z, v2y) - baseAngle;
  const lowerRx = (thetaTotal * RAD) - upperRx;
  return {
    upperRx: round6(wrapDeg(upperRx)),
    lowerRx: round6(wrapDeg(lowerRx)),
    kneeLocal: [round6(hipJointLocal[1] + knee[0]), round6(hipJointLocal[2] + knee[1])],
    reachable,
    clampedMm,
    lateralResidualMm,
  };
}

/**
 * buildDeformPose(state, profile) => {pose, fk, measurements}
 * Drive control rig -> deform skeleton:
 *   1. scaleCtrl doi kich thuoc profile (bone pos * s).
 *   2. Chuoi transform: character (yaw + pos) -> global (TRS) -> master (TRS)
 *      -> world (TR) ap len hips.pos; rotation hips = R_world*R_master*
 *      R_global*R_char*R_root*R_hip.
 *   3. COM lean: spine 40% / chest 60% goc nghieng tu com.position.
 *   4. Chest/head: chestCtrl -> chest (+spine 40% goc chest), headCtrl ->
 *      head (+neck 50%).
 *   5. Chan: footLock thi IK 2-bone ve footPlants (world); khong lock thi
 *      chan giu pose nghi (di theo hips).
 * measurements: vi tri hips/head/chan, chieu cao, khoi tam, de chan,
 * can bang, heading, khoang cach chan-dat, tinh trang IK tung chan.
 */
export function buildDeformPose(state, profile) {
  validateState(state);
  checkProfile(profile);
  const s = scaleFactor(state);
  const prof = scaledProfile(profile, s);
  const byName = new Map(prof.bones.map((b) => [b.name, b]));
  const ctr = state.controllers;

  // --- Chuoi transform cho hips ---
  const hipsRest = [...byName.get('hips').pos];
  const rootPos = ctr.root.position;
  const hipPos = ctr.hip.position;
  const q = vecAdd(vecAdd(hipsRest, rootPos), hipPos); // he character-local
  const charYaw = (ctr.character.rotationDeg[1] || 0) + (ctr.orientation.rotationDeg[1] || 0);
  const Rchar = eulerToMat([0, charYaw, 0]);
  const Rroot = eulerToMat(ctr.root.rotationDeg);
  const Rhip = eulerToMat(ctr.hip.rotationDeg);
  const Rglobal = eulerToMat(ctr.global.rotationDeg);
  const Rmaster = eulerToMat(ctr.master.rotationDeg);
  const Rworld = eulerToMat(state.world.rotationDeg);
  const sGlobal = ctr.global.scale[0];
  const sMaster = ctr.master.scale[0];
  let p = applyTransform(Rchar, ctr.character.position, q);
  p = applyTransform(Rglobal, ctr.global.position, vecScale(p, sGlobal));
  p = applyTransform(Rmaster, ctr.master.position, vecScale(p, sMaster));
  p = applyTransform(Rworld, state.world.position, p);
  const Rhips = matMul(matMul(matMul(matMul(matMul(Rworld, Rmaster), Rglobal), Rchar), Rroot), Rhip);
  const hipsRotDeg = matToEuler(Rhips);

  // --- COM lean: goc nghieng tu com.position (dx, dz) ---
  const comOff = ctr.com.position;
  const comHeight = 0.6 * s; // khoi tam than tren cao hon hips ~0.6 m
  const leanFwdDeg = Math.atan2(comOff[2], Math.max(comHeight, 0.05)) * RAD; // xoay quanh X
  const leanSideDeg = Math.atan2(-comOff[0], Math.max(comHeight, 0.05)) * RAD; // xoay quanh Z
  const chestRot = ctr.chest.rotationDeg;
  const headRot = ctr.head.rotationDeg;

  const pose = {
    hips: { pos: p.map(round6), rotDeg: hipsRotDeg },
    spine: { rotDeg: [round6(leanFwdDeg * 0.4 + chestRot[0] * 0.4), 0, round6(leanSideDeg * 0.4 + chestRot[2] * 0.4)] },
    chest: { rotDeg: [round6(leanFwdDeg * 0.6 + chestRot[0]), round6(chestRot[1]), round6(leanSideDeg * 0.6 + chestRot[2])] },
    neck: { rotDeg: [round6(headRot[0] * 0.5), round6(headRot[1] * 0.5), round6(headRot[2] * 0.5)] },
    head: { rotDeg: [...headRot] },
  };

  // --- Chan: foot lock -> IK 2-bone ve plant (world) ---
  const fkPre = computeFkWorld(prof, pose);
  const legInfo = {};
  for (const side of ['L', 'R']) {
    const legKey = `leg_${side}`;
    const upperName = `upperLeg_${side}`;
    const lowerName = `lowerLeg_${side}`;
    const footName = `foot_${side}`;
    const upperLen = byName.get(upperName).lengthM;
    const footOff = byName.get(footName).pos; // offset tu lowerLeg
    const lowerLen = Math.hypot(footOff[0], footOff[1], footOff[2]);
    if (!state.footLock[legKey]) {
      legInfo[legKey] = { locked: false, reachable: true, clampedMm: 0, lateralResidualMm: 0, upperRx: 0, lowerRx: 0 };
      continue;
    }
    // Hip joint world -> he hips-local: F_local = Rhips^-1 (F_world - H_world)
    const hipJointWorld = fkPre.pos[upperName];
    const plantWorld = footPlantWorld(state, legKey);
    const rel = vecSub(plantWorld, hipJointWorld);
    const relLocal = matVec3(matTranspose(Rhips), rel);
    const hipJointLocal = byName.get(upperName).pos; // offset upperLeg tu hips
    const footTargetLocal = vecAdd(hipJointLocal, relLocal);
    // Huong goc cua doan 2 (lowerLeg -> foot) trong mat phang (y,z):
    const baseAngle = Math.atan2(footOff[2], footOff[1]);
    const solved = solveLeg2BoneRx(upperLen, lowerLen, hipJointLocal, footTargetLocal, baseAngle);
    pose[upperName] = { rotDeg: [solved.upperRx, 0, 0] };
    pose[lowerName] = { rotDeg: [solved.lowerRx, 0, 0] };
    // Bu co chan de ban chan GIU PHANG (world rx ~ 0): foot rx = -(hips rx
    // + upper rx + lower rx). Khong bu thi ngon chan chui xuong dat khi goi
    // gap (do that: toe-dat -40 mm khi ground +0.1 m).
    const hipsRx = fkPre.euler.hips[0];
    pose[footName] = { rotDeg: [round6(-(hipsRx + solved.upperRx + solved.lowerRx)), 0, 0] };
    legInfo[legKey] = { locked: true, ...solved, footRx: pose[footName].rotDeg[0] };
  }

  const fk = computeFkWorld(prof, pose);
  const measurements = measureFromFk(state, prof, fk, legInfo);
  return { pose, fk: { pos: fk.pos, rot: fk.rot, euler: fk.euler }, measurements, legInfo };
}

function measureFromFk(state, prof, fk, legInfo) {
  const s = scaleFactor(state);
  const groundWorldY = groundWorldPositionY(state);
  const headTopY = fk.pos.head[1] + 0.24 * s;
  const heightM = round6(headTopY - groundWorldY);
  // Khoi tam: trung binh co trong so theo COM_WEIGHTS.
  let com = [0, 0, 0];
  let wSum = 0;
  for (const [bone, w] of Object.entries(COM_WEIGHTS)) {
    if (!fk.pos[bone]) continue;
    com = vecAdd(com, vecScale(fk.pos[bone], w));
    wSum += w;
  }
  com = vecScale(com, 1 / (wSum || 1)).map(round6);
  const footPos = {
    leg_L: [...fk.pos.foot_L].map(round6),
    leg_R: [...fk.pos.foot_R].map(round6),
  };
  const footGroundDistanceMm = {
    leg_L: round6((fk.pos.foot_L[1] - groundWorldY) * 1000),
    leg_R: round6((fk.pos.foot_R[1] - groundWorldY) * 1000),
  };
  const toeGroundDistanceMm = {
    leg_L: round6((fk.pos.toe_L[1] - groundWorldY) * 1000),
    leg_R: round6((fk.pos.toe_R[1] - groundWorldY) * 1000),
  };
  const support = supportBaseFromFeet(footPos);
  const balance = checkBalance(com, support);
  const headingDeg = round6(wrapDeg(fk.euler.hips[1]));
  const leanDeg = {
    forward: round6(Math.atan2(state.controllers.com.position[2], 0.6 * s) * RAD),
    side: round6(Math.atan2(-state.controllers.com.position[0], 0.6 * s) * RAD),
  };
  return {
    hipsPos: [...fk.pos.hips].map(round6),
    headPos: [...fk.pos.head].map(round6),
    heightM,
    scaleFactor: s,
    comPos: com,
    footPos,
    footGroundDistanceMm,
    toeGroundDistanceMm,
    groundWorldY: round6(groundWorldY),
    supportBase: support,
    balance,
    headingDeg,
    leanDeg,
    hipsWorldRotDeg: [...fk.euler.hips].map(round6),
    chestWorldRotDeg: [...fk.euler.chest].map(round6),
    headWorldRotDeg: [...fk.euler.head].map(round6),
    legInfo: deepCopy(legInfo),
  };
}

/** transformMasterWorld(state, p): diem he master -> he world (qua master + world). */
function transformMasterWorld(state, p) {
  const Rm = eulerToMat(state.controllers.master.rotationDeg);
  const Rw = eulerToMat(state.world.rotationDeg);
  let q = applyTransform(Rm, state.controllers.master.position, vecScale(p, state.controllers.master.scale[0]));
  q = applyTransform(Rw, state.world.position, q);
  return q;
}

/** transformCharacterWorld(state, p): diem he character -> he world (qua character + global + master + world). */
function transformCharacterWorld(state, p) {
  const ctr = state.controllers;
  const charYaw = (ctr.character.rotationDeg[1] || 0) + (ctr.orientation.rotationDeg[1] || 0);
  const Rchar = eulerToMat([0, charYaw, 0]);
  const Rglobal = eulerToMat(ctr.global.rotationDeg);
  const Rmaster = eulerToMat(ctr.master.rotationDeg);
  const Rworld = eulerToMat(state.world.rotationDeg);
  let q = applyTransform(Rchar, ctr.character.position, p);
  q = applyTransform(Rglobal, ctr.global.position, vecScale(q, ctr.global.scale[0]));
  q = applyTransform(Rmaster, ctr.master.position, vecScale(q, ctr.master.scale[0]));
  q = applyTransform(Rworld, state.world.position, q);
  return q;
}

/** footPlantWorld(state, legKey): vi tri world cua plant chan (he character -> world). */
function footPlantWorld(state, legKey) {
  return transformCharacterWorld(state, state.footPlants[legKey]);
}
/** groundWorldPositionY(state): y the gioi cua mat dat (qua master + world). */
export function groundWorldPositionY(state) {
  validateState(state);
  return transformMasterWorld(state, [0, state.groundY, 0])[1];
}

/** supportBaseFromFeet(footPos): de chan = hinh chu nhat bao 2 ban chan. */
export function supportBaseFromFeet(footPos) {
  const xs = [footPos.leg_L[0], footPos.leg_R[0]];
  const zs = [footPos.leg_L[2], footPos.leg_R[2]];
  return {
    xMin: round6(Math.min(...xs) - FOOT_HALF_WIDTH_M),
    xMax: round6(Math.max(...xs) + FOOT_HALF_WIDTH_M),
    zMin: round6(Math.min(...zs) + FOOT_HEEL_M),
    zMax: round6(Math.max(...zs) + FOOT_TOE_M),
  };
}

/** checkBalance(comPos, support): khoi tam trong de chan? margin mm. */
export function checkBalance(comPos, support) {
  const margins = {
    xMin: (comPos[0] - support.xMin) * 1000,
    xMax: (support.xMax - comPos[0]) * 1000,
    zMin: (comPos[2] - support.zMin) * 1000,
    zMax: (support.zMax - comPos[2]) * 1000,
  };
  const marginMm = round6(Math.min(margins.xMin, margins.xMax, margins.zMin, margins.zMax));
  const inside = marginMm >= 0;
  return {
    inside,
    marginMm,
    warnings: inside
      ? []
      : [`mất thăng bằng: khối tâm (${round3(comPos[0])}, ${round3(comPos[2])}) ra khỏi đế chân (x ${support.xMin}..${support.xMax}, z ${support.zMin}..${support.zMax}), thiếu ${round6(-marginMm)} mm`],
  };
}

/** measureControlRig(state, profile) => measurements hien tai (khong doi state). */
export function measureControlRig(state, profile) {
  return buildDeformPose(state, profile).measurements;
}

// --- 2 lop: control rig vs deform skeleton ----------------------------------

/**
 * layerView(state, profile, layer) => mo ta 1 lop de integrator ve.
 * layer 'control': toan bo controller + transform hien tai + dang chon.
 * layer 'deform': pose + vi tri world tung xuong cua deform skeleton.
 */
export function layerView(state, profile, layer) {
  validateState(state);
  checkProfile(profile);
  if (layer === 'control') {
    return {
      layer: 'control',
      label: 'Control Rig — lớp điều khiển dành cho Animator (không nhất thiết trùng deform skeleton)',
      controllers: listControllers(state).map((c) => ({
        id: c.id,
        name: c.name,
        kind: GLOBAL_CONTROLLERS.some((g) => g.id === c.id) ? 'global' : 'extension',
        position: c.position,
        rotationDeg: c.rotationDeg,
        scale: c.scale,
        selected: state.selection.includes(c.id),
      })),
      selection: [...state.selection],
      groundY: state.groundY,
      world: deepCopy(state.world),
      footLock: deepCopy(state.footLock),
    };
  }
  if (layer === 'deform') {
    const { pose, fk, measurements } = buildDeformPose(state, profile);
    return {
      layer: 'deform',
      label: 'Deform Skeleton — xương biến dạng, đi theo sau control rig qua drive',
      pose: deepCopy(pose),
      boneWorldPositions: deepCopy(fk.pos),
      boneWorldRotationsDeg: deepCopy(fk.euler),
      measurements,
    };
  }
  throw new Error("layerView: layer phải là 'control' hoặc 'deform'");
}

/** describeControlVsDeform(state, profile) => tom tat ca 2 lop + cach drive noi. */
export function describeControlVsDeform(state, profile) {
  const control = layerView(state, profile, 'control');
  const deform = layerView(state, profile, 'deform');
  return {
    controlRig: {
      controllers: control.controllers.length,
      selection: control.selection,
      groundY: control.groundY,
      footLock: control.footLock,
    },
    deformSkeleton: {
      bones: Object.keys(deform.boneWorldPositions).length,
      heightM: deform.measurements.heightM,
      hipsPos: deform.measurements.hipsPos,
      comPos: deform.measurements.comPos,
    },
    drive: 'control rig -> drive (chuỗi transform character/global/master/world + COM lean + chest/head + IK 2-bone chân khi foot lock) -> deform skeleton pose -> FK world',
    note: 'Control rig KHÔNG nhất thiết trùng deform skeleton: controller là tay cầm của animator; deform skeleton chỉ là xương đi theo sau qua drive.',
  };
}

// --- Helper dung chung cho cac op -------------------------------------------

function snapshot(state, profile) {
  const built = buildDeformPose(state, profile);
  return {
    controlRig: {
      controllers: deepCopy(state.controllers),
      groundY: state.groundY,
      world: deepCopy(state.world),
      footLock: deepCopy(state.footLock),
      footPlants: deepCopy(state.footPlants),
      trajectory: deepCopy(state.trajectory),
      props: deepCopy(state.props),
      camera: deepCopy(state.camera),
    },
    deformSkeleton: {
      pose: deepCopy(built.pose),
      boneWorldPositions: deepCopy(built.fk.pos),
    },
    measure: deepCopy(built.measurements),
  };
}

function applyPatchToController(out, id, patch) {
  const c = out.controllers[id];
  if (patch.position !== undefined) c.position = [...patch.position];
  if (patch.rotationDeg !== undefined) c.rotationDeg = [...patch.rotationDeg];
  if (patch.scale !== undefined) c.scale = [...patch.scale];
}

// --- 1. Global Control -------------------------------------------------------

/**
 * applyGlobal(state, profile, patch) => {state, before, after, movedMm}
 * patch: {position?, rotationDeg?, scale?} (gia tri TUYET DOI cua controller).
 * Do: vi tri hips/head/chan truoc/sau + do doi lon nhat cua bat ky xuong nao.
 */
export function applyGlobal(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg', 'scale']);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  applyPatchToController(out, 'global', patch);
  const after = snapshot(out, profile);
  const movedMm = round6(Math.max(
    ...Object.keys(before.deformSkeleton.boneWorldPositions).map((b) =>
      vecDist(before.deformSkeleton.boneWorldPositions[b], after.deformSkeleton.boneWorldPositions[b]) * 1000),
  ));
  return { state: out, before, after, movedMm, hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000) };
}

// --- 2. Master Control -------------------------------------------------------

/**
 * applyMaster(state, profile, patch) => {state, before, after, ...}
 * Master doi ca nhan vat + ground (world) + trajectory (world).
 * Do: hips, groundWorldY, diem duong dau tien (world) truoc/sau.
 */
export function applyMaster(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg', 'scale']);
  const before = snapshot(state, profile);
  const beforeTraj = trajectoryWorldPoints(state);
  const out = cloneState(state);
  applyPatchToController(out, 'master', patch);
  const after = snapshot(out, profile);
  const afterTraj = trajectoryWorldPoints(out);
  return {
    state: out,
    before,
    after,
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
    groundWorldYBefore: before.measure.groundWorldY,
    groundWorldYAfter: after.measure.groundWorldY,
    groundMovedMm: round6(Math.abs(after.measure.groundWorldY - before.measure.groundWorldY) * 1000),
    trajectoryBefore: beforeTraj,
    trajectoryAfter: afterTraj,
    trajectoryMovedMm: beforeTraj.length
      ? round6(vecDist(beforeTraj[0], afterTraj[0]) * 1000) : 0,
  };
}

// --- 3. Root Control ---------------------------------------------------------

/**
 * applyRoot(state, profile, patch) => {state, before, after, footSlideMm, upperBodyMovedMm}
 * Root doi hips: than tren (chest/head) di theo qua FK; chan giu plant khi
 * foot lock bat (slide ~0 mm), truot theo khi tat (slide = do doi root).
 */
export function applyRoot(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg', 'scale']);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  applyPatchToController(out, 'root', patch);
  const after = snapshot(out, profile);
  const slide = {};
  for (const leg of ['leg_L', 'leg_R']) {
    const b = before.measure.footPos[leg];
    const a = after.measure.footPos[leg];
    // Truot = do doi NGANG (x,z) cua ban chan so voi truoc khi doi.
    slide[leg] = round6(Math.hypot(a[0] - b[0], a[2] - b[2]) * 1000);
  }
  return {
    state: out,
    before,
    after,
    footSlideMm: slide,
    footLock: deepCopy(out.footLock),
    upperBodyMovedMm: {
      chest: round6(vecDist(before.deformSkeleton.boneWorldPositions.chest, after.deformSkeleton.boneWorldPositions.chest) * 1000),
      head: round6(vecDist(before.deformSkeleton.boneWorldPositions.head, after.deformSkeleton.boneWorldPositions.head) * 1000),
    },
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
  };
}

// --- 4. Character Control ----------------------------------------------------

/**
 * applyCharacter(state, profile, patch) => {state, before, after, headingDegBefore/After, headingDeltaDeg}
 * patch: {position?, rotationDeg?} — rotationDeg[1] = heading (yaw).
 * Nhan vat tach khoi ground/world: chi doi vi tri + huong nhan vat.
 */
export function applyCharacter(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg']);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  applyPatchToController(out, 'character', patch);
  const after = snapshot(out, profile);
  return {
    state: out,
    before,
    after,
    headingDegBefore: before.measure.headingDeg,
    headingDegAfter: after.measure.headingDeg,
    headingDeltaDeg: round6(wrapDeg(after.measure.headingDeg - before.measure.headingDeg)),
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
    groundWorldYBefore: before.measure.groundWorldY,
    groundWorldYAfter: after.measure.groundWorldY,
  };
}

// --- 5. Ground Control -------------------------------------------------------

/**
 * setGround(state, profile, groundY) => {state, before, after, footGroundDistanceMm, reachable}
 * Dat groundY moi (tuyet doi, he master): plant chan doi theo y moi,
 * chan giai lai IK; hips KHONG doi. Do khoang cach chan-dat sau khi doi.
 */
export function setGround(state, profile, groundY) {
  validateState(state);
  checkProfile(profile);
  if (!isNum(groundY)) throw new Error('setGround: groundY phải là số hữu hạn');
  const before = snapshot(state, profile);
  const out = cloneState(state);
  const dy = groundY - out.groundY;
  out.groundY = groundY;
  out.controllers.ground.position = [0, groundY, 0];
  for (const leg of ['leg_L', 'leg_R']) out.footPlants[leg][1] += dy;
  const after = snapshot(out, profile);
  return {
    state: out,
    before,
    after,
    groundYBefore: before.controlRig.groundY,
    groundYAfter: groundY,
    groundDeltaMm: round6(dy * 1000),
    footGroundDistanceMm: after.measure.footGroundDistanceMm,
    toeGroundDistanceMm: after.measure.toeGroundDistanceMm,
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
    reachable: after.measure.legInfo.leg_L.reachable && after.measure.legInfo.leg_R.reachable,
    legInfo: after.measure.legInfo,
  };
}

/** moveGroundBy(state, profile, dyM) => setGround(groundY + dyM). */
export function moveGroundBy(state, profile, dyM) {
  validateState(state);
  if (!isNum(dyM)) throw new Error('moveGroundBy: dyM phải là số hữu hạn');
  return setGround(state, profile, state.groundY + dyM);
}

// --- 6. World Control --------------------------------------------------------

/**
 * applyWorld(state, profile, patch) => {state, before, after, ...}
 * patch: {position?, rotationDeg?} — doi toan bo canh (nhan vat + ground
 * + trajectory). Do hips, groundWorldY, diem duong dau tien truoc/sau.
 */
export function applyWorld(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg']);
  const before = snapshot(state, profile);
  const beforeTraj = trajectoryWorldPoints(state);
  const out = cloneState(state);
  if (patch.position !== undefined) out.world.position = [...patch.position];
  if (patch.rotationDeg !== undefined) out.world.rotationDeg = [...patch.rotationDeg];
  // Dong bo controller 'world' (lop control) voi state.world (gia tri drive).
  if (patch.position !== undefined) out.controllers.world.position = [...patch.position];
  if (patch.rotationDeg !== undefined) out.controllers.world.rotationDeg = [...patch.rotationDeg];
  const after = snapshot(out, profile);
  const afterTraj = trajectoryWorldPoints(out);
  return {
    state: out,
    before,
    after,
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
    groundWorldYBefore: before.measure.groundWorldY,
    groundWorldYAfter: after.measure.groundWorldY,
    trajectoryBefore: beforeTraj,
    trajectoryAfter: afterTraj,
    trajectoryMovedMm: beforeTraj.length
      ? round6(vecDist(beforeTraj[0], afterTraj[0]) * 1000) : 0,
  };
}

// --- 7. Center of Mass -------------------------------------------------------

/**
 * moveCenterOfMass(state, profile, offset) => {state, before, after, comMovedMm, leanDeg, balance, warnings}
 * offset: [dx, dy, dz] (m) — dich khoi tam mong muon so voi rest.
 * Than nghieng theo (spine 40% / chest 60%); do khoi tam thuc + goc nghieng
 * + can bang (canh bao khi khoi tam ra khoi de chan).
 */
export function moveCenterOfMass(state, profile, offset) {
  validateState(state);
  checkProfile(profile);
  if (!isVec3(offset)) throw new Error('moveCenterOfMass: offset phải là [dx,dy,dz]');
  const before = snapshot(state, profile);
  const out = cloneState(state);
  out.controllers.com.position = [...offset];
  const after = snapshot(out, profile);
  return {
    state: out,
    before,
    after,
    comBefore: before.measure.comPos,
    comAfter: after.measure.comPos,
    comMovedMm: round6(vecDist(before.measure.comPos, after.measure.comPos) * 1000),
    comMovedHorizontalMm: round6(Math.hypot(
      after.measure.comPos[0] - before.measure.comPos[0],
      after.measure.comPos[2] - before.measure.comPos[2]) * 1000),
    leanDeg: after.measure.leanDeg,
    balance: after.measure.balance,
    warnings: after.measure.balance.warnings,
  };
}

// --- 8. Trajectory Control ---------------------------------------------------

function checkTrajectoryPoints(points) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error('trajectory cần ít nhất 2 điểm [x,y,z]');
  }
  for (const p of points) {
    if (!isVec3(p)) throw new Error('trajectory: mỗi điểm phải là [x,y,z] số hữu hạn');
  }
}

function trajectoryLength(points, closed) {
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) total += vecDist(points[i], points[i + 1]);
  if (closed && points.length > 2) total += vecDist(points[points.length - 1], points[0]);
  return total;
}

/**
 * setTrajectoryPoints(state, points, opts={}) => {state, totalLengthM, points}
 * points: [[x,y,z], ...] o HE MASTER (master doi thi duong doi theo).
 * opts: {closed?, speedMps?}
 */
export function setTrajectoryPoints(state, points, opts = {}) {
  validateState(state);
  checkTrajectoryPoints(points);
  if (opts.speedMps !== undefined && (!isNum(opts.speedMps) || opts.speedMps <= 0)) {
    throw new Error('setTrajectoryPoints: speedMps phải > 0');
  }
  const out = cloneState(state);
  out.trajectory.points = points.map((p) => [...p]);
  out.trajectory.closed = opts.closed ?? false;
  if (opts.speedMps !== undefined) out.trajectory.speedMps = opts.speedMps;
  out.controllers.trajectory.points = points.map((p) => [...p]);
  out.controllers.trajectory.closed = out.trajectory.closed;
  out.controllers.trajectory.speedMps = out.trajectory.speedMps;
  return { state: out, totalLengthM: round6(trajectoryLength(points, out.trajectory.closed)), points: deepCopy(out.trajectory.points) };
}

/** trajectoryWorldPoints(state) => diem duong o HE WORLD (qua master + world). */
export function trajectoryWorldPoints(state) {
  validateState(state);
  return state.trajectory.points.map((p) => transformMasterWorld(state, p).map(round6));
}

/**
 * getTrajectoryPoints(state) => {points (master), worldPoints, sampledPoints, totalLengthM}
 * sampledPoints: diem lay mau doc duong (20/doan) de viewport ve.
 */
export function getTrajectoryPoints(state) {
  validateState(state);
  const pts = state.trajectory.points;
  const world = trajectoryWorldPoints(state);
  const sampled = [];
  if (pts.length >= 2) {
    const nSeg = pts.length - 1 + (state.trajectory.closed ? 1 : 0);
    for (let i = 0; i < nSeg; i++) {
      const a = world[i % pts.length];
      const b = world[(i + 1) % pts.length];
      for (let k = 0; k < 20; k++) {
        const t = k / 20;
        sampled.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(round6));
      }
    }
    sampled.push([...world[0]]);
  }
  return {
    points: deepCopy(pts),
    worldPoints: world,
    sampledPoints: sampled,
    totalLengthM: round6(trajectoryLength(pts, state.trajectory.closed)),
    closed: state.trajectory.closed,
    speedMps: state.trajectory.speedMps,
  };
}

function samplePolyline(points, closed, distanceM) {
  const total = trajectoryLength(points, closed);
  if (total <= 0) throw new Error('sampleTrajectoryAt: đường đi có độ dài 0');
  let d = closed ? ((distanceM % total) + total) % total : clamp(distanceM, 0, total);
  const nSeg = points.length - 1 + (closed ? 1 : 0);
  for (let i = 0; i < nSeg; i++) {
    const a = points[i % points.length];
    const b = points[(i + 1) % points.length];
    const segLen = vecDist(a, b);
    if (d <= segLen || i === nSeg - 1) {
      const t = segLen > 0 ? clamp(d / segLen, 0, 1) : 0;
      const pos = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const dir = vecSub(b, a);
      const headingDeg = vecLen(dir) > 1e-9 ? round6(wrapDeg(Math.atan2(dir[0], dir[2]) * RAD)) : 0;
      return { position: pos.map(round6), headingDeg, segmentIndex: i, distanceAlongM: round6(distanceM), totalLengthM: round6(total), t: round6(t) };
    }
    d -= segLen;
  }
  const last = points[points.length - 1];
  return { position: [...last], headingDeg: 0, segmentIndex: nSeg - 1, distanceAlongM: round6(distanceM), totalLengthM: round6(total), t: 1 };
}

/**
 * sampleTrajectoryAt(state, timeSec, opts={}) => {position, headingDeg, segmentIndex, distanceAlongM, totalLengthM, deviationMm}
 * Vi tri GOC NHAN VAT tren mat dat (chan) tai thoi diem timeSec, toc do deu
 * = speedMps (mac dinh state.trajectory.speedMps); hips = position +
 * [0, 0.92*s, 0]. deviationMm = 0 theo dinh nghia (diem nam ngay tren
 * duong); dung measureTrajectoryDeviation de do diem bat ky so voi duong.
 */
export function sampleTrajectoryAt(state, timeSec, opts = {}) {
  validateState(state);
  if (!isNum(timeSec) || timeSec < 0) throw new Error('sampleTrajectoryAt: timeSec phải là số >= 0');
  const pts = trajectoryWorldPoints(state);
  if (pts.length < 2) throw new Error('sampleTrajectoryAt: chưa có đường đi (dùng setTrajectoryPoints trước)');
  const speed = opts.speedMps ?? state.trajectory.speedMps;
  if (!isNum(speed) || speed <= 0) throw new Error('sampleTrajectoryAt: speedMps phải > 0');
  const r = samplePolyline(pts, state.trajectory.closed, speed * timeSec);
  return { ...r, deviationMm: 0, speedMps: speed };
}

/** measureTrajectoryDeviation(state, pos) => {deviationMm, closestPoint, segmentIndex} — khoang cach diem bat ky toi duong (world). */
export function measureTrajectoryDeviation(state, pos) {
  validateState(state);
  if (!isVec3(pos)) throw new Error('measureTrajectoryDeviation: pos phải là [x,y,z]');
  const pts = trajectoryWorldPoints(state);
  if (pts.length < 2) throw new Error('measureTrajectoryDeviation: chưa có đường đi');
  let best = Infinity;
  let bestPoint = null;
  let bestSeg = 0;
  const nSeg = pts.length - 1 + (state.trajectory.closed ? 1 : 0);
  for (let i = 0; i < nSeg; i++) {
    const a = pts[i % pts.length];
    const b = pts[(i + 1) % pts.length];
    const ab = vecSub(b, a);
    const len2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    const t = len2 > 0 ? clamp(((pos[0] - a[0]) * ab[0] + (pos[1] - a[1]) * ab[1] + (pos[2] - a[2]) * ab[2]) / len2, 0, 1) : 0;
    const q = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
    const d = vecDist(pos, q);
    if (d < best) { best = d; bestPoint = q; bestSeg = i; }
  }
  return { deviationMm: round6(best * 1000), closestPoint: bestPoint.map(round6), segmentIndex: bestSeg };
}

/**
 * moveCharacterAlongTrajectory(state, profile, timeSec, opts={}) => {state, before, after, sample, deviationMm}
 * Dat nhan vat len duong tai thoi diem timeSec (character.position + heading
 * theo tiep tuyen). Do do lech cua hips (x,z) so voi duong sau khi dat.
 */
export function moveCharacterAlongTrajectory(state, profile, timeSec, opts = {}) {
  validateState(state);
  checkProfile(profile);
  const sample = sampleTrajectoryAt(state, timeSec, opts);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  // Diem duong o MAT DAT (chan); hips = diem + chieu cao hips (0.92*s).
  const s0 = scaleFactor(out);
  const hipsRestY = (profile.bones.find((b) => b.name === 'hips') || { pos: [0, 0.92, 0] }).pos[1] * s0;
  const hipsTarget = [sample.position[0], sample.position[1] + hipsRestY, sample.position[2]];
  // Giai character.position sao cho hips world = hipsTarget:
  // hips world = W(M(G(R_char*(hipsRest+root+hip) + charPos))).
  const s = scaleFactor(out);
  const prof = scaledProfile(profile, s);
  const byName = new Map(prof.bones.map((b) => [b.name, b]));
  const q = vecAdd(vecAdd([...byName.get('hips').pos], out.controllers.root.position), out.controllers.hip.position);
  const charYaw = out.controllers.orientation.rotationDeg[1] || 0;
  // heading moi = sample.headingDeg (orientation giu 0, character cam heading)
  const Rchar = eulerToMat([0, sample.headingDeg, 0]);
  const Rglobal = eulerToMat(out.controllers.global.rotationDeg);
  const Rmaster = eulerToMat(out.controllers.master.rotationDeg);
  const Rworld = eulerToMat(out.world.rotationDeg);
  const sG = out.controllers.global.scale[0];
  const sM = out.controllers.master.scale[0];
  // Dao chuoi: P3 = Rchar*q + charPos  ->  charPos = P3 - Rchar*q
  let p = vecSub(hipsTarget, out.world.position);
  p = matVec3(matTranspose(Rworld), p);
  p = vecSub(p, out.controllers.master.position);
  p = matVec3(matTranspose(Rmaster), p);
  p = vecScale(p, 1 / sM);
  p = vecSub(p, out.controllers.global.position);
  p = matVec3(matTranspose(Rglobal), p);
  p = vecScale(p, 1 / sG);
  const charPos = vecSub(p, matVec3(Rchar, q));
  out.controllers.character.position = charPos.map(round6);
  out.controllers.character.rotationDeg = [0, sample.headingDeg, 0];
  // Orientation ve 0 de heading chi nam o character (tranh cong 2 lan).
  out.controllers.orientation.rotationDeg = [0, 0, 0];
  const after = snapshot(out, profile);
  const dev = measureTrajectoryDeviation(out, [after.measure.hipsPos[0], sample.position[1], after.measure.hipsPos[2]]);
  return {
    state: out,
    before,
    after,
    sample,
    deviationMm: dev.deviationMm,
    headingDeg: after.measure.headingDeg,
  };
}

// --- 9. Orientation Control --------------------------------------------------

/**
 * applyOrientation(state, profile, headingDeg) => {state, before, after, headingDeltaDeg, positionMovedMm}
 * Xoay huong nhan vat (yaw tuyet doi), KHONG doi vi tri.
 */
export function applyOrientation(state, profile, headingDeg) {
  validateState(state);
  checkProfile(profile);
  if (!isNum(headingDeg)) throw new Error('applyOrientation: headingDeg phải là số hữu hạn');
  const before = snapshot(state, profile);
  const out = cloneState(state);
  out.controllers.orientation.rotationDeg = [0, wrapDeg(headingDeg), 0];
  const after = snapshot(out, profile);
  return {
    state: out,
    before,
    after,
    headingDegBefore: before.measure.headingDeg,
    headingDegAfter: after.measure.headingDeg,
    headingDeltaDeg: round6(wrapDeg(after.measure.headingDeg - before.measure.headingDeg)),
    positionMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
  };
}

// --- 10. Scale Control -------------------------------------------------------

/**
 * applyScale(state, profile, factor) => {state, before, after, heightBeforeM, heightAfterM, ratio}
 * Scale deu toan nhan vat: control rig + deform skeleton cung ti le.
 */
export function applyScale(state, profile, factor) {
  validateState(state);
  checkProfile(profile);
  if (!isNum(factor) || factor <= 0) throw new Error('applyScale: factor phải > 0');
  const before = snapshot(state, profile);
  const out = cloneState(state);
  out.controllers.scale.scale = [factor, factor, factor];
  const after = snapshot(out, profile);
  return {
    state: out,
    before,
    after,
    heightBeforeM: before.measure.heightM,
    heightAfterM: after.measure.heightM,
    ratio: round6(after.measure.heightM / before.measure.heightM),
    factor,
  };
}

// --- Mo rong: Hip / Chest / Head ---------------------------------------------

/**
 * applyHip(state, profile, patch) => {state, before, after, hipsMovedMm, hipsRotDeltaDeg}
 * Dieu khien hong: doi them tren root; than tren + chan di theo.
 */
export function applyHip(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg']);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  applyPatchToController(out, 'hip', patch);
  const after = snapshot(out, profile);
  return {
    state: out,
    before,
    after,
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
    hipsRotDeltaDeg: round6(Math.max(
      ...after.measure.hipsWorldRotDeg.map((v, i) => Math.abs(wrapDeg(v - before.measure.hipsWorldRotDeg[i]))))),
    footSlideMm: {
      leg_L: round6(Math.hypot(after.measure.footPos.leg_L[0] - before.measure.footPos.leg_L[0], after.measure.footPos.leg_L[2] - before.measure.footPos.leg_L[2]) * 1000),
      leg_R: round6(Math.hypot(after.measure.footPos.leg_R[0] - before.measure.footPos.leg_R[0], after.measure.footPos.leg_R[2] - before.measure.footPos.leg_R[2]) * 1000),
    },
  };
}

/**
 * applyChest(state, profile, patch) => {state, before, after, chestRotDeltaDeg, headMovedMm}
 * Dieu khien nguc: xoay nguc (spine nhan 40% goc de cong tu nhien).
 */
export function applyChest(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg']);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  applyPatchToController(out, 'chest', patch);
  const after = snapshot(out, profile);
  const delta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  return {
    state: out,
    before,
    after,
    chestRotDeltaDeg: round6(delta(after.measure.chestWorldRotDeg, before.measure.chestWorldRotDeg)),
    headMovedMm: round6(vecDist(before.measure.headPos, after.measure.headPos) * 1000),
    hipsMovedMm: round6(vecDist(before.measure.hipsPos, after.measure.hipsPos) * 1000),
  };
}

/**
 * applyHead(state, profile, patch) => {state, before, after, headRotDeltaDeg}
 * Dieu khien dau: xoay dau (neck nhan 50% goc).
 */
export function applyHead(state, profile, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['position', 'rotationDeg']);
  const before = snapshot(state, profile);
  const out = cloneState(state);
  applyPatchToController(out, 'head', patch);
  const after = snapshot(out, profile);
  const delta = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  return {
    state: out,
    before,
    after,
    headRotDeltaDeg: round6(delta(after.measure.headWorldRotDeg, before.measure.headWorldRotDeg)),
    headMovedMm: round6(vecDist(before.measure.headPos, after.measure.headPos) * 1000),
  };
}

// --- Mo rong: Prop Control ---------------------------------------------------

/**
 * addProp(state, prop) => {state, prop}
 * prop: {id, name, follow: 'character' | ten xuong, offset?: [x,y,z],
 *   rotationDeg?: [rx,ry,rz], scale?: [sx,sy,sz]}
 * follow='character': prop bam goc nhan vat (di theo global/master/world).
 * follow=ten xuong: prop bam xuong do (vd 'hand_L' — kiem, sung).
 */
export function addProp(state, prop) {
  validateState(state);
  if (!prop || typeof prop !== 'object') throw new Error('addProp: prop phải là object');
  if (typeof prop.id !== 'string' || !prop.id) throw new Error('addProp: prop cần id (chuỗi không rỗng)');
  if (typeof prop.name !== 'string' || !prop.name) throw new Error('addProp: prop cần name');
  if (typeof prop.follow !== 'string' || !prop.follow) throw new Error("addProp: follow phải là 'character' hoặc tên xương");
  if (prop.offset !== undefined && !isVec3(prop.offset)) throw new Error('addProp: offset phải là [x,y,z]');
  if (prop.rotationDeg !== undefined && !isVec3(prop.rotationDeg)) throw new Error('addProp: rotationDeg phải là [rx,ry,rz]');
  const out = cloneState(state);
  if (out.props.some((p) => p.id === prop.id)) throw new Error(`addProp: đã có prop id '${prop.id}'`);
  const stored = {
    id: prop.id,
    name: prop.name,
    follow: prop.follow,
    offset: [...(prop.offset ?? [0, 0, 0])],
    rotationDeg: [...(prop.rotationDeg ?? [0, 0, 0])],
    scale: [...(prop.scale ?? [1, 1, 1])],
  };
  out.props.push(stored);
  return { state: out, prop: deepCopy(stored) };
}

/** removeProp(state, id) => {state, removed} */
export function removeProp(state, id) {
  validateState(state);
  const out = cloneState(state);
  const idx = out.props.findIndex((p) => p.id === id);
  if (idx < 0) throw new Error(`removeProp: không có prop '${id}'`);
  const [removed] = out.props.splice(idx, 1);
  return { state: out, removed: deepCopy(removed) };
}

/**
 * propWorldPosition(state, profile, propId) => {position, rotationDeg, follow}
 * Vi tri world cua prop: follow 'character' thi qua chuoi transform nhu hips
 * (nhung tu goc nhan vat); follow xuong thi fk.pos[xuong] + R_xuong*offset.
 */
export function propWorldPosition(state, profile, propId) {
  validateState(state);
  checkProfile(profile);
  const prop = state.props.find((p) => p.id === propId);
  if (!prop) throw new Error(`propWorldPosition: không có prop '${propId}'`);
  const { fk } = buildDeformPose(state, profile);
  if (prop.follow === 'character') {
    const s = scaleFactor(state);
    const ctr = state.controllers;
    const Rchar = eulerToMat([0, (ctr.character.rotationDeg[1] || 0) + (ctr.orientation.rotationDeg[1] || 0), 0]);
    const Rglobal = eulerToMat(ctr.global.rotationDeg);
    const Rmaster = eulerToMat(ctr.master.rotationDeg);
    const Rworld = eulerToMat(state.world.rotationDeg);
    let p = applyTransform(Rchar, ctr.character.position, vecScale(prop.offset, s));
    p = applyTransform(Rglobal, ctr.global.position, vecScale(p, ctr.global.scale[0]));
    p = applyTransform(Rmaster, ctr.master.position, vecScale(p, ctr.master.scale[0]));
    p = applyTransform(Rworld, state.world.position, p);
    const Rprop = matMul(matMul(matMul(matMul(Rworld, Rmaster), Rglobal), Rchar), eulerToMat(prop.rotationDeg));
    return { position: p.map(round6), rotationDeg: matToEuler(Rprop), follow: 'character' };
  }
  if (!fk.pos[prop.follow]) throw new Error(`propWorldPosition: follow '${prop.follow}' không phải tên xương trong profile`);
  const bonePos = fk.pos[prop.follow];
  const boneRot = fk.rot[prop.follow];
  const p = vecAdd(bonePos, matVec3(boneRot, prop.offset));
  const Rprop = matMul(boneRot, eulerToMat(prop.rotationDeg));
  return { position: p.map(round6), rotationDeg: matToEuler(Rprop), follow: prop.follow };
}

/** moveProp(state, profile, propId, patch) => {state, before, after, movedMm} */
export function moveProp(state, profile, propId, patch) {
  validateState(state);
  checkProfile(profile);
  validatePatch(patch, ['offset', 'rotationDeg', 'scale']);
  const before = propWorldPosition(state, profile, propId);
  const out = cloneState(state);
  const prop = out.props.find((p) => p.id === propId);
  if (!prop) throw new Error(`moveProp: không có prop '${propId}'`);
  if (patch.offset !== undefined) prop.offset = [...patch.offset];
  if (patch.rotationDeg !== undefined) prop.rotationDeg = [...patch.rotationDeg];
  if (patch.scale !== undefined) prop.scale = [...patch.scale];
  const after = propWorldPosition(out, profile, propId);
  return { state: out, before, after, movedMm: round6(vecDist(before.position, after.position) * 1000) };
}

// --- Mo rong: Camera Control -------------------------------------------------

/**
 * setCamera(state, patch) => {state, camera}
 * patch: {offset?, lookAtBone?, fovDeg?} — offset he nhan vat (xoay theo
 * heading), lookAtBone ten xuong (mac dinh 'head').
 */
export function setCamera(state, patch) {
  validateState(state);
  if (!patch || typeof patch !== 'object') throw new Error('setCamera: patch phải là object');
  if (patch.offset !== undefined && !isVec3(patch.offset)) throw new Error('setCamera: offset phải là [x,y,z]');
  if (patch.lookAtBone !== undefined && typeof patch.lookAtBone !== 'string') throw new Error('setCamera: lookAtBone phải là chuỗi');
  if (patch.fovDeg !== undefined && (!isNum(patch.fovDeg) || patch.fovDeg <= 0 || patch.fovDeg >= 180)) throw new Error('setCamera: fovDeg phải trong (0, 180)');
  const out = cloneState(state);
  if (patch.offset !== undefined) out.camera.offset = [...patch.offset];
  if (patch.lookAtBone !== undefined) out.camera.lookAtBone = patch.lookAtBone;
  if (patch.fovDeg !== undefined) out.camera.fovDeg = patch.fovDeg;
  return { state: out, camera: deepCopy(out.camera) };
}

/**
 * computeCamera(state, profile) => {position, lookAtPos, yawDeg, pitchDeg, distanceM, fovDeg, lookAtBone}
 * Camera gan theo nhan vat: vi tri = anchor (hips) + R_heading * offset;
 * nhin ve lookAtBone (world). Yaw/pitch la huong nhin tu camera toi lookAt.
 */
export function computeCamera(state, profile) {
  validateState(state);
  checkProfile(profile);
  const { fk, measurements } = buildDeformPose(state, profile);
  const anchor = fk.pos.hips;
  const lookAtBone = state.camera.lookAtBone;
  if (!fk.pos[lookAtBone]) throw new Error(`computeCamera: lookAtBone '${lookAtBone}' không có trong profile`);
  const lookAtPos = [...fk.pos[lookAtBone]];
  const heading = measurements.headingDeg;
  const Rhead = eulerToMat([0, heading, 0]);
  const camPos = vecAdd(anchor, matVec3(Rhead, state.camera.offset));
  const dir = vecSub(lookAtPos, camPos);
  const horiz = Math.hypot(dir[0], dir[2]);
  const yawDeg = round6(wrapDeg(Math.atan2(dir[0], dir[2]) * RAD));
  const pitchDeg = round6(Math.atan2(dir[1], horiz) * RAD);
  return {
    position: camPos.map(round6),
    lookAtPos: lookAtPos.map(round6),
    yawDeg,
    pitchDeg,
    distanceM: round6(vecLen(dir)),
    fovDeg: state.camera.fovDeg,
    lookAtBone,
    headingDeg: heading,
  };
}

// --- Chon controller ---------------------------------------------------------

/** selectController(state, id) => {ok, state, selected:[id], reason?} — chon 1 controller. */
export function selectController(state, id) {
  validateState(state);
  if (!state.controllers[id]) {
    return { ok: false, state: cloneState(state), selected: [...state.selection], reason: `không có controller '${id}'` };
  }
  const out = cloneState(state);
  out.selection = [id];
  return { ok: true, state: out, selected: [id], reason: null };
}

/** getSelectedController(state) => controller dang chon (ban copy) hoac null. */
export function getSelectedController(state) {
  validateState(state);
  if (!state.selection.length) return null;
  const c = state.controllers[state.selection[0]];
  return c ? deepCopy(c) : null;
}

/** getSelectedControllers(state) => mang controller dang chon (ban copy). */
export function getSelectedControllers(state) {
  validateState(state);
  return state.selection.map((id) => state.controllers[id]).filter(Boolean).map((c) => deepCopy(c));
}

/** selectAllGlobalControllers(state) => {state, selected:[10 id]} — chon het 10 global controller. */
export function selectAllGlobalControllers(state) {
  validateState(state);
  const out = cloneState(state);
  out.selection = GLOBAL_CONTROLLERS.map((c) => c.id);
  return { state: out, selected: [...out.selection] };
}

/** selectAllControllers(state) => {state, selected:[15 id]} — chon het ca 15 controller. */
export function selectAllControllers(state) {
  validateState(state);
  const out = cloneState(state);
  out.selection = [...ALL_CONTROLLER_IDS];
  return { state: out, selected: [...out.selection] };
}

/** clearSelection(state) => {state, selected: []} */
export function clearSelection(state) {
  validateState(state);
  const out = cloneState(state);
  out.selection = [];
  return { state: out, selected: [] };
}

// --- Preset control rig (save/load JSON round-trip) --------------------------

/**
 * createControlRigPreset(state, name) => preset object thuan (JSON duoc).
 * Gom: controllers, groundY, world, footLock, footPlants, trajectory, props, camera.
 */
export function createControlRigPreset(state, name) {
  validateState(state);
  if (typeof name !== 'string' || !name) throw new Error('createControlRigPreset: name phải là chuỗi không rỗng');
  return {
    kind: 'control-rig-preset',
    version: 1,
    name,
    profileId: state.profileId,
    controllers: deepCopy(state.controllers),
    groundY: state.groundY,
    world: deepCopy(state.world),
    footLock: deepCopy(state.footLock),
    footPlants: deepCopy(state.footPlants),
    trajectory: deepCopy(state.trajectory),
    props: deepCopy(state.props),
    camera: deepCopy(state.camera),
    selection: [...state.selection],
  };
}

/** serializeControlRigPreset(preset) => JSON string. */
export function serializeControlRigPreset(preset) {
  if (!preset || preset.kind !== 'control-rig-preset' || preset.version !== 1) {
    throw new Error('serializeControlRigPreset: preset không hợp lệ (kind control-rig-preset, version 1)');
  }
  return JSON.stringify(preset);
}

/** parseControlRigPreset(json) => preset object (validate ky). */
export function parseControlRigPreset(json) {
  let obj;
  try {
    obj = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (e) {
    throw new Error(`parseControlRigPreset: JSON không hợp lệ (${e.message})`);
  }
  if (!obj || obj.kind !== 'control-rig-preset') throw new Error("parseControlRigPreset: kind phải là 'control-rig-preset'");
  if (obj.version !== 1) throw new Error('parseControlRigPreset: version phải là 1');
  if (!obj.controllers || typeof obj.controllers !== 'object') throw new Error('parseControlRigPreset: thiếu controllers');
  for (const id of ALL_CONTROLLER_IDS) {
    const c = obj.controllers[id];
    if (!c) throw new Error(`parseControlRigPreset: thiếu controller '${id}'`);
    if (!isVec3(c.position) || !isVec3(c.rotationDeg) || !isVec3(c.scale)) {
      throw new Error(`parseControlRigPreset: controller '${id}' thiếu position/rotationDeg/scale [x,y,z]`);
    }
  }
  if (!isNum(obj.groundY)) throw new Error('parseControlRigPreset: thiếu groundY (số)');
  if (!obj.world || !isVec3(obj.world.position) || !isVec3(obj.world.rotationDeg)) throw new Error('parseControlRigPreset: thiếu world {position, rotationDeg}');
  if (!obj.footLock || typeof obj.footLock.leg_L !== 'boolean' || typeof obj.footLock.leg_R !== 'boolean') throw new Error('parseControlRigPreset: thiếu footLock {leg_L, leg_R} boolean');
  if (!obj.trajectory || !Array.isArray(obj.trajectory.points)) throw new Error('parseControlRigPreset: thiếu trajectory.points[]');
  if (!Array.isArray(obj.props)) throw new Error('parseControlRigPreset: thiếu props[]');
  if (!obj.camera || !isVec3(obj.camera.offset)) throw new Error('parseControlRigPreset: thiếu camera.offset');
  return deepCopy(obj);
}

/**
 * applyControlRigPreset(state, preset) => {state, preset}
 * Ap preset len state hien tai (profileId khac thi van ap nhung bao
 * profileMismatch:true — integrator tu quyet dinh co dung khong).
 */
export function applyControlRigPreset(state, preset) {
  validateState(state);
  const p = parseControlRigPreset(typeof preset === 'string' ? preset : deepCopy(preset));
  const out = cloneState(state);
  out.controllers = deepCopy(p.controllers);
  out.groundY = p.groundY;
  out.world = deepCopy(p.world);
  out.footLock = deepCopy(p.footLock);
  out.footPlants = deepCopy(p.footPlants);
  out.trajectory = deepCopy(p.trajectory);
  out.props = deepCopy(p.props);
  out.camera = deepCopy(p.camera);
  out.selection = Array.isArray(p.selection) ? [...p.selection] : [];
  return { state: out, preset: deepCopy(p), profileMismatch: p.profileId !== state.profileId };
}

/** controlRigPresetRoundTrip(preset) => {ok, equal} — serialize -> parse -> so sanh JSON. */
export function controlRigPresetRoundTrip(preset) {
  const json = serializeControlRigPreset(preset);
  const back = parseControlRigPreset(json);
  const equal = JSON.stringify(back) === JSON.stringify(preset);
  return { ok: equal, equal, jsonLength: json.length };
}

// --- Reset -------------------------------------------------------------------

/**
 * resetController(state, id) => {state, controller, before, after}
 * Tra 1 controller ve dung gia tri mac dinh (snapshot luc tao rig).
 */
export function resetController(state, id) {
  validateState(state);
  if (!state.controllers[id]) throw new Error(`resetController: không có controller '${id}'`);
  const before = deepCopy(state.controllers[id]);
  const out = cloneState(state);
  out.controllers[id] = deepCopy(state.defaults.controllers[id]);
  // Dong bo cac gia tri drive nam ngoai controllers[]:
  if (id === 'ground') {
    out.groundY = state.defaults.groundY;
    out.controllers.ground.position = [0, state.defaults.groundY, 0];
    out.footPlants = deepCopy(state.defaults.footPlants);
  }
  if (id === 'trajectory') out.trajectory = deepCopy(state.defaults.trajectory);
  if (id === 'world') out.world = deepCopy(state.defaults.world);
  return { state: out, controller: deepCopy(out.controllers[id]), before, after: deepCopy(out.controllers[id]) };
}

/** resetAllControllers(state) => {state, reset:[id], before, after} — reset het ve mac dinh. */
export function resetAllControllers(state) {
  validateState(state);
  const before = {
    controllers: deepCopy(state.controllers),
    groundY: state.groundY,
    world: deepCopy(state.world),
    footLock: deepCopy(state.footLock),
    footPlants: deepCopy(state.footPlants),
    trajectory: deepCopy(state.trajectory),
    props: deepCopy(state.props),
    camera: deepCopy(state.camera),
    selection: [...state.selection],
  };
  const out = cloneState(state);
  out.controllers = deepCopy(state.defaults.controllers);
  out.groundY = state.defaults.groundY;
  out.world = deepCopy(state.defaults.world);
  out.footLock = deepCopy(state.defaults.footLock);
  out.footPlants = deepCopy(state.defaults.footPlants);
  out.trajectory = deepCopy(state.defaults.trajectory);
  out.props = deepCopy(state.defaults.props);
  out.camera = deepCopy(state.defaults.camera);
  out.selection = [...state.defaults.selection];
  const after = {
    controllers: deepCopy(out.controllers),
    groundY: out.groundY,
    world: deepCopy(out.world),
    footLock: deepCopy(out.footLock),
    footPlants: deepCopy(out.footPlants),
    trajectory: deepCopy(out.trajectory),
    props: deepCopy(out.props),
    camera: deepCopy(out.camera),
    selection: [...out.selection],
  };
  return { state: out, reset: [...ALL_CONTROLLER_IDS], before, after };
}
