// 99-extreme-leg-pose.js — RIGA 2.4 CỬA SỔ "EXTREME LEG POSE / TƯ THẾ
// CHÂN CỰC HẠN" (vượt 2.060 mục — FEATURE_MAP giữ nguyên tổng 2.060).
// 10 tư thế chân cực hạn + chạy lại 12 kiểm tra lỗi của pha 10.3 trên từng
// tư thế, kết luận ĐẠT/KHÔNG ĐẠT theo tiêu chuẩn "không có biến dạng nghiêm
// trọng ở các tư thế giới hạn chuyển động dự kiến của nhân vật".
//
// DÙNG LẠI, KHÔNG VIẾT LẠI: 12 kiểm tra gọi qua module 91
// runAllErrorChecks (nó gọi 12 hàm module 90); sửa tự động gọi
// fixAllFixable (91). Đo góc khớp qua module 79 measureJointAngles +
// module 68 computeFkWorld. Biến dạng mesh qua module 83
// buildBendPoseMatrices + module 29 deformationPreview /
// bindMeshToArmature (LBS/DQS). Pose map theo module 02
// {bone: {rotDeg}} — tương thích clip module 13/14.
// ES module thuần: không DOM, không three, không side-effect, không
// fetch/localStorage. Mọi hàm trả dữ liệu MỚI, không mutate input.
//
// Quy ước tọa độ (như module 03 profile người): Y lên, Z ra trước,
// X sang ngang; chân trái ở -X, chân phải ở +X. Góc gập dương:
//   hipFlex: đùi đưa ra trước (0 = đứng thẳng, 120 = tối đa sinh lý);
//   hipAbd: đùi dạng ra ngoài (+ = dạng, - = khép/chéo qua đường giữa);
//   kneeFlex: gối gập (0 = duỗi thẳng, 140 = tối đa);
//   ankleFlex: cổ chân (+ = duỗi mu/kiễng, - = gập mu);
//   ankleTwist: cổ chân xoắn quanh trục dọc bàn chân;
//   spineFlex: cột sống cúi ra trước (+).
// Pose map: đùi rotDeg [-hipFlex, 0, ∓hipAbd] (trái -, phải +),
// cẳng chân [+kneeFlex, 0, 0], bàn chân [+ankleFlex, 0, +ankleTwist],
// cột sống [-spineFlex, 0, 0] — khớp euler Rz·Ry·Rx của module 68.
// Deformer dùng cùng dấu quay đó qua buildBendPoseMatrices (83): gập
// hông -hipFlex quanh X, dạng ±hipAbd quanh Z, gập gối +kneeFlex quanh
// trục X hiện tại của đùi, xoắn cổ chân quanh trục Z hiện tại của cẳng,
// gập cổ chân +ankleFlex quanh trục X hiện tại của bàn chân.
//
// TIÊU CHUẨN KẾT LUẬN — "NGHIÊM TRỌNG" (SEVERE_SCORE_THRESHOLD_99 = 50):
// một kiểm tra là nghiêm trọng khi severity === 'fail' VÀ score < 50
// (fail nhẹ 50–60 điểm = vượt ngưỡng fail nhưng chưa sập: ghi nhận,
// không kết luận KHÔNG ĐẠT một mình nó). Tư thế ĐẠT khi KHÔNG có kiểm
// tra nghiêm trọng nào trong số kiểm tra đã chạy VÀ chạy đủ 12 kiểm tra.
// RIGA 2.5 — trạng thái thứ 3 "CHƯA ĐỦ DỮ LIỆU": skipped > 0 và không
// có kiểm tra nghiêm trọng thì KHÔNG kết luận ĐẠT (trước đây skipped bị
// giấu nên rig import thiếu 7/12 kiểm tra vẫn hiển thị như chỉ có 1 fail).
// Tư thế KHÔNG ĐẠT khi có ít nhất 1 kiểm tra nghiêm trọng. Ngưỡng 50 là
// quy ước của cửa sổ này (ghi rõ ở đây + docs), không phải ngưỡng của
// module 90.
//
// Cách đo xẹp/biến dạng quanh khớp ở tư thế NHIỀU khớp (quan trọng):
// module 90 đo xẹp xuyên tâm / thể tích vùng quanh khớp CỐ ĐỊNH
// (jointPos rest). Trong tư thế chân, gối và cổ chân DI CHUYỂN theo
// hông — đo trực tiếp trên vị trí deform sẽ tính cả quãng khớp di
// chuyển thành "xẹp" (sai tới hàng trăm mm). Vì vậy buildPoseCheckRig
// CĂN vị trí deform về khung khớp rest (căn khớp + trục bản lề, phép
// biến đổi cứng alignPositionsToJointFrame) cho 2 ô đo gối và cổ chân
// trước khi gọi 12 kiểm tra — phần còn lại sau căn mới là biến dạng
// cục bộ quanh khớp (LBS xẹp / DQS giữ). Hông không cần căn (chậu
// đứng yên trong mọi tư thế chân).
// Hướng bàn chân cho kiểm tra cổ chân: đo TƯƠNG ĐỐI theo khung cẳng
// chân (không phải world — world cộng dồn cả hông+gối, lunge ra 180°),
// và so với hướng DỰ KIẾN của tư thế (rest xoay theo góc cổ chân đặt)
// thay vì so với rest — nếu không, tư thế kiễng 45° hợp lệ cũng bị
// tính là biến dạng. Sai lệch đo được = lỗi mesh quanh cổ chân, còn
// góc tư thế đã đo riêng ở jointAngles.
// Góc gối: góc xoay khớp chính đo bằng phân rã xoay tương đối
// đùi/cẳng (như hông/cổ chân); số đo 79 measureJointAngles (góc trong
// giữa 2 đoạn xương) giữ làm kneeBendDeg đối chiếu — 2 số lệch nhau
// ~6,8° do mắt cá 03-profile lệch trước 0,05 m so với trục cẳng, đã
// ghi rõ trong measureLegAngles (không giấu).
//
// Giới hạn thật (nói trước, không giấu):
// - 3 kiểm tra tay/cột sống trên (shoulderCollapse, elbowPinching,
//   wristTwist) đo trên tư thế chân: tay không cử động nên chúng đo
//   vùng thân trên ở rest (0% mất = pass). Chúng vẫn chạy đủ 12 để
//   bảng tổng hợp đủ 10×12, nhưng ý nghĩa thật nằm ở 9 kiểm tra còn
//   lại — đặc biệt hipCollapse / kneePinching / ankleDistortion.
// - Deformer mặc định cần rig có profile + binding (bindMeshToArmature
//   module 29) + mesh. Rig thật chưa có binding thì truyền
//   opts.deform(rig, poseResult) tự viết, hoặc nạp sẵn vị trí deform
//   vào rig.poses[poseId] rồi truyền opts.deformedPositions.
// - checkMeshIntersection là kiểm theo khoảng cách đỉnh (module 90),
//   không phải giao tam giác–tam giác; thể tích là proxy tetra fan
//   (module 83/90) — số tuyệt đối chỉ có nghĩa khi so cùng fixture.
// - Góc hông/cổ chân đo từ ma trận xoay FK (phân rã Rz·Rx), góc gối đo
//   từ vị trí FK qua module 79 (góc trong tại gối) — 2 đường đo độc
//   lập, test đối chiếu chéo với vị trí khớp sau deform.

import {
  ERROR_CHECKS_90,
  PHYSIOLOGICAL_LIMITS_90,
} from './90-error-checks.js';
import { runAllErrorChecks, fixAllFixable } from './91-error-fixes.js';
import { clonePose } from './02-math-pose.js';
import { computeFkWorld, normalizeChainSpec, restWorldPositions } from './68-ikfk-global.js';
import { measureJointAngles } from './79-ikfk-measure.js';
import { buildBendPoseMatrices } from './83-skin-compare.js';
import {
  deformationPreview,
  extractTranslation,
} from './29-skinning-dqs.js';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const round2 = (v) => +v.toFixed(2);
const round3 = (v) => { const r = +v.toFixed(3); return r === 0 ? 0 : r; };
const nz = (v) => (v === 0 ? 0 : v); // chuẩn hoá -0 -> 0 (deepEqual phân biệt -0/0)
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isFiniteNumber(v) { return typeof v === 'number' && Number.isFinite(v); }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function angleBetweenDeg(a, b) {
  const la = len(a), lb = len(b);
  if (la < 1e-12 || lb < 1e-12) return 0;
  return (Math.acos(clamp(dot(a, b) / (la * lb), -1, 1))) * RAD;
}
// Xoay vector quanh trục X / Z (độ, quy tắc bàn tay phải).
function rotX(v, deg) {
  const a = deg * DEG; const c = Math.cos(a); const s = Math.sin(a);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}
function rotZ(v, deg) {
  const a = deg * DEG; const c = Math.cos(a); const s = Math.sin(a);
  return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}
// Cột trục cục bộ từ ma trận 4×4 (row-major module 29): cột 0 = trục X,
// cột 2 = trục Z của xương trong không gian world.
function matColX(m) { return norm([m[0], m[4], m[8]]); }
function matColZ(m) { return norm([m[2], m[6], m[10]]); }
// Phần xoay 3×3 của ma trận 4×4 row-major.
function matRot3(m) { return [[m[0], m[1], m[2]], [m[4], m[5], m[6]], [m[8], m[9], m[10]]]; }
// R^T · v (đưa vector world về khung cục bộ của xương có ma trận xoay R):
// (R^T·v)_i = tích vô hướng của CỘT i của R với v (không phải hàng i).
function applyTransposeRot(R, v) {
  return [
    R[0][0] * v[0] + R[1][0] * v[1] + R[2][0] * v[2],
    R[0][1] * v[0] + R[1][1] * v[1] + R[2][1] * v[2],
    R[0][2] * v[0] + R[1][2] * v[1] + R[2][2] * v[2],
  ];
}
// mat3 (mảng 3×3) — chuyển vị / nhân, để đo góc tương đối giữa 2 xương.
function mat3Transpose(m) {
  return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
}
function mat3Mul(a, b) {
  const c = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    c[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  }
  return c;
}
// Phân rã ma trận Rz(rz)·Rx(rx) (ry = 0, đúng dạng euler module 68):
// rx = atan2(R[2][1], R[2][2]), rz = atan2(R[1][0], R[0][0]).
function decomposeRzRx(m) {
  return { rxDeg: Math.atan2(m[2][1], m[2][2]) * RAD, rzDeg: Math.atan2(m[1][0], m[0][0]) * RAD };
}

// ------------------------------------------------------------------ hằng --
// Ngưỡng "nghiêm trọng": fail VÀ score < 50 (xem tiêu chuẩn ở đầu file).
export const SEVERE_SCORE_THRESHOLD_99 = 50;
// Khớp chân của 1 tư thế (độ). spineFlex là khớp thân đi kèm tư thế.
export const LEG_JOINTS_99 = Object.freeze([
  'hipFlex_L', 'hipFlex_R', 'hipAbd_L', 'hipAbd_R',
  'kneeFlex_L', 'kneeFlex_R',
  'ankleFlex_L', 'ankleFlex_R', 'ankleTwist_L', 'ankleTwist_R',
  'spineFlex',
]);
// Giới hạn từng khớp (độ): lấy từ PHYSIOLOGICAL_LIMITS_90 nếu có,
// còn hipAbd / ankleTwist / spineFlex đặt theo sinh lý chân người.
export const LEG_LIMITS_99 = Object.freeze({
  hipFlex_L: { minDeg: PHYSIOLOGICAL_LIMITS_90.hip.minDeg, maxDeg: PHYSIOLOGICAL_LIMITS_90.hip.maxDeg },
  hipFlex_R: { minDeg: PHYSIOLOGICAL_LIMITS_90.hip.minDeg, maxDeg: PHYSIOLOGICAL_LIMITS_90.hip.maxDeg },
  hipAbd_L: { minDeg: -45, maxDeg: 90 },
  hipAbd_R: { minDeg: -45, maxDeg: 90 },
  kneeFlex_L: { minDeg: PHYSIOLOGICAL_LIMITS_90.knee.minDeg, maxDeg: PHYSIOLOGICAL_LIMITS_90.knee.maxDeg },
  kneeFlex_R: { minDeg: PHYSIOLOGICAL_LIMITS_90.knee.minDeg, maxDeg: PHYSIOLOGICAL_LIMITS_90.knee.maxDeg },
  ankleFlex_L: { minDeg: PHYSIOLOGICAL_LIMITS_90.ankle.minDeg, maxDeg: PHYSIOLOGICAL_LIMITS_90.ankle.maxDeg },
  ankleFlex_R: { minDeg: PHYSIOLOGICAL_LIMITS_90.ankle.minDeg, maxDeg: PHYSIOLOGICAL_LIMITS_90.ankle.maxDeg },
  ankleTwist_L: { minDeg: -30, maxDeg: 30 },
  ankleTwist_R: { minDeg: -30, maxDeg: 30 },
  spineFlex: { minDeg: -20, maxDeg: 40 },
});
// Profile chân người mặc định (tên + vị trí như module 03, Y lên,
// Z ra trước): dùng khi rig không đưa profile riêng.
export const DEFAULT_LEG_PROFILE_99 = Object.freeze({
  name: 'human-leg-default-99',
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.92, 0], side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.16, 0], side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.21, 0], side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.16, 0], side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.11, 0], side: 'C' },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.11, -0.05, 0], side: 'L' },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [0, -0.42, 0], side: 'L' },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [0, -0.42, 0.05], side: 'L' },
    { name: 'toe_L', parent: 'foot_L', pos: [0, -0.01, 0.12], side: 'L' },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.11, -0.05, 0], side: 'R' },
    { name: 'lowerLeg_R', parent: 'upperLeg_R', pos: [0, -0.42, 0], side: 'R' },
    { name: 'foot_R', parent: 'lowerLeg_R', pos: [0, -0.42, 0.05], side: 'R' },
    { name: 'toe_R', parent: 'foot_R', pos: [0, -0.01, 0.12], side: 'R' },
  ],
});

// ------------------------------------------------------- kiểm tra góc ---
// validateLegAngles(angles): kiểm tên khớp + số hữu hạn. Trả {ok, unknown}.
// clampLegAngles(angles, limits): clamp từng góc về giới hạn, trả
// {angles (mới), clamped: [{joint, fromDeg, toDeg}]}.
export function validateLegAngles(angles) {
  if (!angles || typeof angles !== 'object' || Array.isArray(angles)) {
    throw new Error('validateLegAngles: angles phải là object {khớp: độ}.');
  }
  const unknown = Object.keys(angles).filter((k) => !LEG_JOINTS_99.includes(k));
  for (const [k, v] of Object.entries(angles)) {
    if (!isFiniteNumber(v)) throw new Error(`validateLegAngles: góc ${k} phải là số hữu hạn (nhận ${v}).`);
  }
  return { ok: unknown.length === 0, unknown };
}
export function clampLegAngles(angles, limits = LEG_LIMITS_99) {
  const { unknown } = validateLegAngles(angles);
  if (unknown.length) throw new Error(`clampLegAngles: khớp lạ ${unknown.join(', ')} (cho phép: ${LEG_JOINTS_99.join(', ')}).`);
  const out = {}; const clamped = [];
  for (const joint of LEG_JOINTS_99) {
    const raw = angles[joint] ?? 0;
    const lim = limits[joint] || LEG_LIMITS_99[joint];
    const c = clamp(raw, lim.minDeg, lim.maxDeg);
    out[joint] = round3(c);
    if (c !== raw) clamped.push({ joint, fromDeg: raw, toDeg: round3(c) });
  }
  return { angles: out, clamped };
}

// ------------------------------------------------------------- pose map --
// legPoseToPoseMap(angles): góc chân phẳng -> pose map module 02
// {bone: {rotDeg}} (tương thích computeFkWorld module 68, lerpPose
// module 02, clip module 13/14).
export function legPoseToPoseMap(angles) {
  const { angles: a } = clampLegAngles(angles);
  return {
    upperLeg_L: { rotDeg: [nz(-a.hipFlex_L), 0, nz(-a.hipAbd_L)] },
    upperLeg_R: { rotDeg: [nz(-a.hipFlex_R), 0, nz(a.hipAbd_R)] },
    lowerLeg_L: { rotDeg: [nz(a.kneeFlex_L), 0, 0] },
    lowerLeg_R: { rotDeg: [nz(a.kneeFlex_R), 0, 0] },
    foot_L: { rotDeg: [nz(a.ankleFlex_L), 0, nz(a.ankleTwist_L)] },
    foot_R: { rotDeg: [nz(a.ankleFlex_R), 0, nz(a.ankleTwist_R)] },
    spine: { rotDeg: [nz(-a.spineFlex), 0, 0] },
  };
}

// ---------------------------------------------------------- đo góc FK ---
// measureLegAngles(profile, poseMap): đo góc khớp THẬT từ FK (module 68
// computeFkWorld; module 79 measureJointAngles làm số đối chiếu gối):
//  - hông: phân rã ma trận xoay world của đùi (Rz·Rx) so với hips;
//  - gối: phân rã xoay tương đối cẳng/đùi (góc xoay khớp). Số đo 79
//    (bendDeg = 180 - góc trong giữa 2 đoạn xương) giữ trong detail
//    làm kneeBendDeg — nó nhỏ hơn góc xoay khớp ~6,8° vì mắt cá
//    03-profile lệch trước 0,05 m so với trục cẳng (góc trong tại
//    gối lúc rest đã là 173,2° chứ không phải 180°); restBendDeg ghi
//    rõ độ lệch này để không ai nhầm là lỗi đo;
//  - cổ chân: phân rã xoay tương đối bàn chân so với cẳng chân;
//  - cột sống: phân rã xoay tương đối ngực so với hips.
// Trả {angles, detail: {khớp: {valueDeg, method, ...}}}.
export function measureLegAngles(profile, poseMap) {
  if (!profile || !Array.isArray(profile.bones) || !profile.bones.length) {
    throw new Error('measureLegAngles: cần profile có bones[] không rỗng.');
  }
  const map = clonePose(poseMap || {});
  const fk = computeFkWorld(profile, map);
  const rel = (parent, child) => mat3Mul(mat3Transpose(fk.rot[parent]), fk.rot[child]);
  const angles = {}; const detail = {};
  for (const side of ['L', 'R']) {
    const hip = decomposeRzRx(rel('hips', `upperLeg_${side}`));
    angles[`hipFlex_${side}`] = round3(-hip.rxDeg);
    angles[`hipAbd_${side}`] = round3(side === 'L' ? -hip.rzDeg : hip.rzDeg);
    detail[`hipFlex_${side}`] = { valueDeg: angles[`hipFlex_${side}`], method: 'phân rã ma trận xoay FK đùi (Rz·Rx)' };
    detail[`hipAbd_${side}`] = { valueDeg: angles[`hipAbd_${side}`], method: 'phân rã ma trận xoay FK đùi (Rz·Rx)' };
    const kneeRel = decomposeRzRx(rel(`upperLeg_${side}`, `lowerLeg_${side}`));
    angles[`kneeFlex_${side}`] = round3(kneeRel.rxDeg);
    const chain = normalizeChainSpec(profile, {
      name: `knee_${side}`, rootBone: `upperLeg_${side}`,
      midBone: `lowerLeg_${side}`, endBone: `foot_${side}`,
    });
    const knee = measureJointAngles(profile, map, chain);
    const kneeRest = measureJointAngles(profile, {}, chain);
    detail[`kneeFlex_${side}`] = {
      valueDeg: angles[`kneeFlex_${side}`],
      method: 'phân rã xoay tương đối cẳng/đùi FK (Rz·Rx)',
      kneeBendDeg: knee.bendDeg,
      kneeBendDegRest: kneeRest.bendDeg,
      kneeBendMethod: 'module 79 measureJointAngles: 180 - góc trong FK tại gối (nhỏ hơn góc xoay khớp vì mắt cá lệch trước 0,05 m)',
    };
    const ankle = decomposeRzRx(rel(`lowerLeg_${side}`, `foot_${side}`));
    angles[`ankleFlex_${side}`] = round3(ankle.rxDeg);
    angles[`ankleTwist_${side}`] = round3(ankle.rzDeg);
    detail[`ankleFlex_${side}`] = { valueDeg: angles[`ankleFlex_${side}`], method: 'phân rã xoay tương đối bàn chân/cẳng chân FK' };
    detail[`ankleTwist_${side}`] = { valueDeg: angles[`ankleTwist_${side}`], method: 'phân rã xoay tương đối bàn chân/cẳng chân FK' };
  }
  const spine = decomposeRzRx(rel('hips', 'chest'));
  angles.spineFlex = round3(-spine.rxDeg);
  detail.spineFlex = { valueDeg: angles.spineFlex, method: 'phân rã xoay tương đối ngực/hips FK' };
  return { angles, detail };
}

// ------------------------------------------------------- 10 tư thế ---
// Mỗi tư thế là 1 định nghĩa thuần {id, name, description, angles} +
// 1 hàm pose*(rig) nhận rig, trả {id, name, pose, jointAngles}.
// jointAngles = góc ĐO ĐƯỢC (FK qua measureLegAngles khi rig có
// profile; không có profile thì = góc đặt đã clamp, measured: false).
export const POSE_DEFS_99 = Object.freeze({
  deepSquat: {
    id: 'deepSquat', name: 'Ngồi xổm sâu', nameEn: 'Deep Squat',
    description: 'Ngồi xổm sâu: hông gập 115°, gối gập tối đa 140°, cổ chân gập mu -35°, cột sống cúi 25°.',
    angles: { hipFlex_L: 115, hipFlex_R: 115, kneeFlex_L: 140, kneeFlex_R: 140, ankleFlex_L: -35, ankleFlex_R: -35, spineFlex: 25 },
  },
  highKick: {
    id: 'highKick', name: 'Đá cao', nameEn: 'High Kick',
    description: 'Đá cao: chân trái hông gập 115° gần thẳng (gối 10°), mu chân duỗi 30°; chân phải trụ gần thẳng.',
    angles: { hipFlex_L: 115, kneeFlex_L: 10, ankleFlex_L: 30, hipFlex_R: 0, kneeFlex_R: 5, ankleFlex_R: 0, spineFlex: -5 },
  },
  sideSplit: {
    id: 'sideSplit', name: 'Xoạc ngang', nameEn: 'Side Split',
    description: 'Xoạc ngang: 2 đùi dạng 75° mỗi bên, hông gập nhẹ 10°, gối gần thẳng.',
    angles: { hipAbd_L: 75, hipAbd_R: 75, hipFlex_L: 10, hipFlex_R: 10, kneeFlex_L: 5, kneeFlex_R: 5, ankleFlex_L: 10, ankleFlex_R: 10 },
  },
  frontSplit: {
    id: 'frontSplit', name: 'Xoạc dọc', nameEn: 'Front Split',
    description: 'Xoạc dọc: chân trái ra trước hông gập 110°, chân phải ra sau hông duỗi -25°, gối gần thẳng.',
    angles: { hipFlex_L: 110, kneeFlex_L: 5, ankleFlex_L: 20, hipFlex_R: -25, kneeFlex_R: 5, ankleFlex_R: 20, spineFlex: 10 },
  },
  kneelOne: {
    id: 'kneelOne', name: 'Quỳ 1 gối', nameEn: 'Kneel One Knee',
    description: 'Quỳ 1 gối: gối phải chạm đất (hông 90°, gối 135°, mu chân duỗi 40°); chân trái bước trước (hông 90°, gối 90°).',
    angles: { hipFlex_R: 90, kneeFlex_R: 135, ankleFlex_R: 40, hipFlex_L: 90, kneeFlex_L: 90, ankleFlex_L: -10 },
  },
  kneelBoth: {
    id: 'kneelBoth', name: 'Quỳ 2 gối', nameEn: 'Kneel Both Knees',
    description: 'Quỳ 2 gối: hông gập 85°, gối gập 135°, mu chân duỗi 45°.',
    angles: { hipFlex_L: 85, hipFlex_R: 85, kneeFlex_L: 135, kneeFlex_R: 135, ankleFlex_L: 45, ankleFlex_R: 45, spineFlex: 5 },
  },
  sitFloor: {
    id: 'sitFloor', name: 'Ngồi bệt', nameEn: 'Sit Floor',
    description: 'Ngồi bệt: hông + gối gập tối đa (115°/140°), mu chân duỗi 30° ra sau, cột sống cúi 30°.',
    angles: { hipFlex_L: 115, hipFlex_R: 115, kneeFlex_L: 140, kneeFlex_R: 140, ankleFlex_L: 30, ankleFlex_R: 30, spineFlex: 30 },
  },
  tiptoe: {
    id: 'tiptoe', name: 'Đứng kiễng', nameEn: 'Tiptoe',
    description: 'Đứng kiễng: cổ chân duỗi tối đa 45° cả 2 bên, chân gần thẳng.',
    angles: { hipFlex_L: 0, hipFlex_R: 0, kneeFlex_L: 5, kneeFlex_R: 5, ankleFlex_L: 45, ankleFlex_R: 45 },
  },
  deepLunge: {
    id: 'deepLunge', name: 'Gập gối 1 chân (lunge sâu)', nameEn: 'Deep Lunge',
    description: 'Lunge sâu: chân trái trước (hông 100°, gối 120°, cổ chân gập mu -25°); chân phải sau (hông duỗi -25°, gối 110°, mu chân duỗi 45°).',
    angles: { hipFlex_L: 100, kneeFlex_L: 120, ankleFlex_L: -25, hipFlex_R: -25, kneeFlex_R: 110, ankleFlex_R: 45, spineFlex: 15 },
  },
  crossLegs: {
    id: 'crossLegs', name: 'Bắt chéo chân', nameEn: 'Cross Legs',
    description: 'Bắt chéo chân: chân trái khép qua đường giữa (hipAbd -20°) gập 75° ra trước, chân phải gập 40° dạng nhẹ, cổ chân phải xoắn 15°.',
    angles: { hipFlex_L: 75, hipAbd_L: -20, kneeFlex_L: 70, ankleFlex_L: 10, hipFlex_R: 40, hipAbd_R: 15, kneeFlex_R: 80, ankleFlex_R: 15, ankleTwist_R: 15, spineFlex: 5 },
  },
});
export const EXTREME_LEG_POSES = Object.freeze(Object.values(POSE_DEFS_99));
export const EXTREME_LEG_POSE_IDS = Object.freeze(EXTREME_LEG_POSES.map((p) => p.id));

// applyLegPose(rig, poseDef): đặt tư thế lên rig, trả pose + góc đo.
// rig.limits (tùy chọn) ghi đè LEG_LIMITS_99; rig.profile (tùy chọn)
// cho phép đo FK thật — không có profile thì jointAngles = góc đặt.
export function applyLegPose(rig = {}, poseDef) {
  if (!poseDef || typeof poseDef !== 'object' || !poseDef.id || !poseDef.angles) {
    throw new Error('applyLegPose: poseDef cần {id, angles}.');
  }
  const limits = rig.limits || LEG_LIMITS_99;
  const { angles, clamped } = clampLegAngles(poseDef.angles, limits);
  const poseMap = legPoseToPoseMap(angles);
  const profile = rig.profile || null;
  let jointAngles = { ...angles };
  let measured = false; let measureDetail = null;
  if (profile) {
    const m = measureLegAngles(profile, poseMap);
    jointAngles = m.angles; measured = true; measureDetail = m.detail;
  }
  return {
    id: poseDef.id, name: poseDef.name || poseDef.id, nameEn: poseDef.nameEn || '',
    description: poseDef.description || '',
    source: poseDef.source || 'builtin',
    pose: angles, poseMap, jointAngles, measured, measureDetail,
    clamped,
  };
}
function poseFn(def) {
  return (rig = {}) => applyLegPose(rig, def);
}
export const poseDeepSquat = poseFn(POSE_DEFS_99.deepSquat);
export const poseHighKick = poseFn(POSE_DEFS_99.highKick);
export const poseSideSplit = poseFn(POSE_DEFS_99.sideSplit);
export const poseFrontSplit = poseFn(POSE_DEFS_99.frontSplit);
export const poseKneelOne = poseFn(POSE_DEFS_99.kneelOne);
export const poseKneelBoth = poseFn(POSE_DEFS_99.kneelBoth);
export const poseSitFloor = poseFn(POSE_DEFS_99.sitFloor);
export const poseTiptoe = poseFn(POSE_DEFS_99.tiptoe);
export const poseDeepLunge = poseFn(POSE_DEFS_99.deepLunge);
export const poseCrossLegs = poseFn(POSE_DEFS_99.crossLegs);

// ------------------------------------------------------------- preset --
// Preset tư thế tự định nghĩa: object thuần JSON được (KHÔNG
// localStorage — theo CONTRACT). create -> save (deep copy JSON-safe)
// -> serialize (chuỗi JSON) -> parse -> load (thành poseDef dùng được
// như 10 tư thế có sẵn) -> apply.
export function createLegPosePreset(name, angles, opts = {}) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new Error('createLegPosePreset: name phải là chuỗi không rỗng.');
  }
  const { angles: clampedAngles, clamped } = clampLegAngles(angles);
  return {
    kind: 'extreme-leg-preset', version: 1,
    name: name.trim(),
    description: typeof opts.description === 'string' ? opts.description : '',
    angles: clampedAngles, clamped,
  };
}
export function saveLegPosePreset(preset) {
  if (!preset || preset.kind !== 'extreme-leg-preset' || typeof preset.name !== 'string' || !preset.angles) {
    throw new Error('saveLegPosePreset: preset không hợp lệ (cần kind extreme-leg-preset + name + angles).');
  }
  const { angles: clampedAngles, clamped } = clampLegAngles(preset.angles);
  return deepCopy({ ...preset, angles: clampedAngles, clamped });
}
export function serializeLegPosePreset(preset) {
  return JSON.stringify(saveLegPosePreset(preset));
}
export function parseLegPosePreset(json) {
  let parsed;
  try {
    parsed = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (e) {
    throw new Error(`parseLegPosePreset: JSON không parse được (${e.message}).`);
  }
  return saveLegPosePreset(parsed);
}
export function loadLegPosePreset(saved) {
  const preset = parseLegPosePreset(saved);
  const id = `preset_${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'custom'}`;
  return {
    id, name: preset.name, nameEn: '', description: preset.description || '',
    angles: preset.angles, source: 'preset', preset,
  };
}
export function applyLegPosePreset(rig = {}, preset) {
  return applyLegPose(rig, loadLegPosePreset(preset));
}

// ------------------------------------------------------------ deform ---
// legJointsFromProfile(profile): suy ra khớp + xương hạ lưu + trục gập
// từ profile (vị trí rest qua module 68 restWorldPositions).
export function legJointsFromProfile(profile) {
  if (!profile || !Array.isArray(profile.bones) || !profile.bones.length) {
    throw new Error('legJointsFromProfile: cần profile có bones[] không rỗng.');
  }
  const rest = restWorldPositions(profile);
  const children = {};
  for (const b of profile.bones) {
    if (b.parent) (children[b.parent] = children[b.parent] || []).push(b.name);
  }
  const descendants = (root) => {
    const out = [root]; const queue = [root];
    while (queue.length) {
      for (const c of children[queue.shift()] || []) { out.push(c); queue.push(c); }
    }
    return out;
  };
  const need = ['hips', 'spine', 'upperLeg_L', 'lowerLeg_L', 'foot_L', 'toe_L',
    'upperLeg_R', 'lowerLeg_R', 'foot_R', 'toe_R'];
  for (const n of need) {
    if (!rest[n]) throw new Error(`legJointsFromProfile: profile thiếu xương ${n}.`);
  }
  const leg = (side) => ({
    hip: { jointBone: `upperLeg_${side}`, pos: rest[`upperLeg_${side}`], rotatedBones: descendants(`upperLeg_${side}`) },
    knee: { jointBone: `lowerLeg_${side}`, pos: rest[`lowerLeg_${side}`], rotatedBones: descendants(`lowerLeg_${side}`) },
    ankle: { jointBone: `foot_${side}`, pos: rest[`foot_${side}`], rotatedBones: descendants(`foot_${side}`) },
  });
  return {
    hip_L: leg('L').hip, knee_L: leg('L').knee, ankle_L: leg('L').ankle,
    hip_R: leg('R').hip, knee_R: leg('R').knee, ankle_R: leg('R').ankle,
    spine: { jointBone: 'spine', pos: rest.spine, rotatedBones: descendants('spine') },
    rest,
  };
}
// alignPositionsToJointFrame(positions, restFrame, defFrame): đưa vị
// trí deform về khung khớp rest bằng phép biến đổi cứng (xoay + tịnh
// tiến): khớp deform -> khớp rest, trục bản lề deform -> trục rest,
// hướng đoạn xương deform -> hướng rest. frame = {joint, axis,
// segDir} (segDir = hướng từ khớp về xương cha). Dùng để đo xẹp quanh
// gối/cổ chân — 2 khớp này di chuyển theo hông trong tư thế nhiều khớp
// nên không căn thì module 90 đo cả quãng khớp di chuyển thành "xẹp".
export function alignPositionsToJointFrame(positions, restFrame, defFrame) {
  const basis = (f) => {
    const a1 = norm(f.axis);
    const a2 = norm(sub(f.segDir, scale(a1, dot(f.segDir, a1))));
    const a3 = cross(a1, a2);
    return [a1, a2, a3];
  };
  const B0 = basis(restFrame); const B1 = basis(defFrame);
  return positions.map((q) => {
    const rel = sub(q, defFrame.joint);
    const c = [dot(rel, B1[0]), dot(rel, B1[1]), dot(rel, B1[2])];
    return [
      restFrame.joint[0] + c[0] * B0[0][0] + c[1] * B0[1][0] + c[2] * B0[2][0],
      restFrame.joint[1] + c[0] * B0[0][1] + c[1] * B0[1][1] + c[2] * B0[2][1],
      restFrame.joint[2] + c[0] * B0[0][2] + c[1] * B0[1][2] + c[2] * B0[2][2],
    ];
  });
}
// deformLegPose(rig, poseAngles, opts): biến dạng mesh theo góc chân.
// rig cần {profile, mesh {positions, indices}, binding (module 29)}.
// opts {method 'dqs' (mặc định — rig tốt) | 'lbs' (rig lỗi để đối
// chứng), deform (hàm tự viết thay thế, nhận (rig, poseAngles))}.
// Trả {positions, poseMatrices, jointPositions, spineDeformed,
// footDirDeformed (hướng bàn chân TƯƠNG ĐỐI theo khung cẳng chân —
// để kiểm tra cổ chân đo sai lệch so với tư thế, không cộng dồn
// hông+gối), footDirWorld, footDirIntended (hướng bàn chân DỰ KIẾN
// của tư thế = rest xoay theo góc cổ chân đặt), footSide, method,
// maxDisplacementMm}.
export function deformLegPose(rig, poseAngles, opts = {}) {
  if (typeof opts.deform === 'function') return opts.deform(rig, poseAngles);
  const { angles: a } = clampLegAngles(poseAngles);
  if (!rig?.mesh?.positions?.length) throw new Error('deformLegPose: cần rig.mesh.positions không rỗng.');
  if (!rig?.binding?.bindPose) throw new Error('deformLegPose: cần rig.binding.bindPose (bindMeshToArmature module 29).');
  const profile = rig.profile || DEFAULT_LEG_PROFILE_99;
  const joints = legJointsFromProfile(profile);
  const method = opts.method || rig.method || 'dqs';
  if (method !== 'dqs' && method !== 'lbs') throw new Error(`deformLegPose: method lạ '${method}' (dqs|lbs).`);
  let poseMatrices = { ...rig.binding.bindPose };
  const bend = (jointBone, axisBone, axisLocal, angleDeg, rotatedBones) => {
    if (!angleDeg) return;
    const jointPos = extractTranslation(poseMatrices[jointBone]);
    const axis = axisLocal === 'x' ? matColX(poseMatrices[axisBone]) : matColZ(poseMatrices[axisBone]);
    poseMatrices = buildBendPoseMatrices(poseMatrices, { jointPos, axis, angleDeg, rotatedBones });
  };
  // Thứ tự mỗi khớp: xoay Z trước (dạng/xoắn, trong khung xương cha),
  // rồi xoay X (gập, quanh trục X hiện tại của xương) — khớp đúng
  // thứ tự euler Rz·Rx của pose map module 68.
  for (const side of ['L', 'R']) {
    const abdZ = side === 'L' ? -a[`hipAbd_${side}`] : a[`hipAbd_${side}`];
    bend(`upperLeg_${side}`, 'hips', 'z', abdZ, joints[`hip_${side}`].rotatedBones);
    bend(`upperLeg_${side}`, `upperLeg_${side}`, 'x', -a[`hipFlex_${side}`], joints[`hip_${side}`].rotatedBones);
    bend(`lowerLeg_${side}`, `upperLeg_${side}`, 'x', a[`kneeFlex_${side}`], joints[`knee_${side}`].rotatedBones);
    bend(`foot_${side}`, `lowerLeg_${side}`, 'z', a[`ankleTwist_${side}`], joints[`ankle_${side}`].rotatedBones);
    bend(`foot_${side}`, `foot_${side}`, 'x', a[`ankleFlex_${side}`], joints[`ankle_${side}`].rotatedBones);
  }
  bend('spine', 'hips', 'x', -a.spineFlex, joints.spine.rotatedBones);
  const preview = deformationPreview(rig.mesh, rig.binding, poseMatrices, method);
  const jointPositions = Object.fromEntries(
    Object.entries(poseMatrices).map(([b, m]) => [b, extractTranslation(m).map((v) => round3(v))]),
  );
  const spineDeformed = ['hips', 'spine', 'chest', 'neck', 'head']
    .filter((b) => jointPositions[b]).map((b) => jointPositions[b]);
  // Hướng bàn chân sau deform: chân có |ankleFlex| lớn hơn.
  const footSide = Math.abs(a.ankleFlex_L) >= Math.abs(a.ankleFlex_R) ? 'L' : 'R';
  const footDirWorld = norm(sub(jointPositions[`toe_${footSide}`], jointPositions[`foot_${footSide}`]));
  // Hướng bàn chân TƯƠNG ĐỐI theo khung cẳng chân: đưa hướng world về
  // khung cục bộ của cẳng (R_shin^T · dir) — loại phần xoay do hông+gối.
  const footDirDeformed = norm(applyTransposeRot(
    matRot3(poseMatrices[`lowerLeg_${footSide}`]), footDirWorld));
  // Hướng bàn chân DỰ KIẾN của tư thế: hướng rest xoay theo đúng góc
  // cổ chân đặt (Rz(twist)·Rx(flex), cùng thứ tự euler pose map).
  const rest = joints.rest;
  const footDirRestLocal = norm(sub(rest[`toe_${footSide}`], rest[`foot_${footSide}`]));
  const footDirIntended = norm(rotZ(rotX(footDirRestLocal, a[`ankleFlex_${footSide}`]), a[`ankleTwist_${footSide}`]));
  return {
    positions: preview.positions,
    poseMatrices, jointPositions, spineDeformed,
    footDirDeformed, footDirWorld, footDirIntended, footDirRestLocal, footSide,
    method, maxDisplacementMm: round2(preview.maxDisplacement * 1000),
  };
}

// ------------------------------------------------- clip 1 frame (11) ---
// buildPoseClip(poseResult): clip 1 frame {frame, angles} với tên khớp
// dạng vai trò (hip_L/knee_L/ankle_L/spine) để checkUnexpectedRotation
// (module 90) khớp theo chuỗi con với PHYSIOLOGICAL_LIMITS_90.
export function buildPoseClip(poseResult) {
  if (!poseResult?.jointAngles) throw new Error('buildPoseClip: cần poseResult.jointAngles.');
  const j = poseResult.jointAngles;
  return { frames: [{ frame: 0, angles: {
    hip_L: j.hipFlex_L, hip_R: j.hipFlex_R,
    knee_L: j.kneeFlex_L, knee_R: j.kneeFlex_R,
    ankle_L: j.ankleFlex_L, ankle_R: j.ankleFlex_R, spine: j.spineFlex,
  } }] };
}

// ------------------------------------------------- chạy 12 kiểm tra ---
// buildPoseCheckRig(rig, poseResult, deformed): dựng rig kiểu module 91
// cho 1 tư thế — tay ở rest (không cử động), chân ở vị trí deform.
// hip90 vs hipSquat / knee90 vs knee120 chọn theo độ gập (ngưỡng 100°)
// để details ghi đúng tên tư thế đo.
export function buildPoseCheckRig(rig, poseResult, deformed) {
  const rest = rig.mesh.positions;
  const j = poseResult.jointAngles;
  const maxHip = Math.max(Math.abs(j.hipFlex_L), Math.abs(j.hipFlex_R));
  const maxKnee = Math.max(Math.abs(j.kneeFlex_L), Math.abs(j.kneeFlex_R));
  const profile = rig.profile || DEFAULT_LEG_PROFILE_99;
  const bonePositions = rig.bonePositions || restWorldPositions(profile);
  // Căn vị trí deform về khung khớp rest cho ô đo gối + cổ chân (xem
  // ghi chú ở đầu file): gối/cổ chân di chuyển theo hông nên đo trực
  // tiếp sẽ tính cả quãng khớp di chuyển thành "xẹp". Không có
  // poseMatrices (đường deform ngoài) thì dùng vị trí thô (ghi rõ
  // trong docs: kiểm tra gối/cổ chân kém chính xác ở đường này).
  const restJoints = restWorldPositions(profile);
  let kneePositions = deformed.positions;
  let anklePositions = deformed.positions;
  if (deformed.poseMatrices && deformed.jointPositions) {
    const dj = deformed.jointPositions;
    const kneeSide = Math.abs(j.kneeFlex_L) >= Math.abs(j.kneeFlex_R) ? 'L' : 'R';
    const ankleSide = Math.abs(j.ankleFlex_L) >= Math.abs(j.ankleFlex_R) ? 'L' : 'R';
    kneePositions = alignPositionsToJointFrame(deformed.positions, {
      joint: restJoints[`lowerLeg_${kneeSide}`], axis: [1, 0, 0],
      segDir: sub(restJoints[`upperLeg_${kneeSide}`], restJoints[`lowerLeg_${kneeSide}`]),
    }, {
      joint: dj[`lowerLeg_${kneeSide}`], axis: matColX(deformed.poseMatrices[`upperLeg_${kneeSide}`]),
      segDir: sub(dj[`upperLeg_${kneeSide}`], dj[`lowerLeg_${kneeSide}`]),
    });
    anklePositions = alignPositionsToJointFrame(deformed.positions, {
      joint: restJoints[`foot_${ankleSide}`], axis: [1, 0, 0],
      segDir: sub(restJoints[`lowerLeg_${ankleSide}`], restJoints[`foot_${ankleSide}`]),
    }, {
      joint: dj[`foot_${ankleSide}`], axis: matColX(deformed.poseMatrices[`lowerLeg_${ankleSide}`]),
      segDir: sub(dj[`lowerLeg_${ankleSide}`], dj[`foot_${ankleSide}`]),
    });
  }
  const poses = {
    shoulder90: rest, elbow90: rest, ankle: anklePositions, clipWorst: deformed.positions,
    ...(maxHip > 100 ? { hipSquat: deformed.positions } : { hip90: deformed.positions }),
    ...(maxKnee > 100 ? { knee120: kneePositions } : { knee90: kneePositions }),
  };
  // Vùng đo theo bên gập mạnh hơn (tư thế bất đối xứng như đá cao,
  // lunge): rig có thể đưa regions.hip_L/hip_R, knee_L/knee_R,
  // ankle_L/ankle_R; không có thì dùng regions.hip/knee/ankle chung.
  const hipSide = Math.abs(j.hipFlex_L) >= Math.abs(j.hipFlex_R) ? 'L' : 'R';
  const kneeSide = Math.abs(j.kneeFlex_L) >= Math.abs(j.kneeFlex_R) ? 'L' : 'R';
  const ankleSide = Math.abs(j.ankleFlex_L) >= Math.abs(j.ankleFlex_R) ? 'L' : 'R';
  const regions = { ...(rig.regions || {}) };
  if (regions[`hip_${hipSide}`]) regions.hip = regions[`hip_${hipSide}`];
  if (regions[`knee_${kneeSide}`]) regions.knee = regions[`knee_${kneeSide}`];
  const ankleRegion = { ...(regions[`ankle_${ankleSide}`] || regions.ankle || {}) };
  // Kiểm tra cổ chân so hướng bàn chân THỰC (tương đối theo khung cẳng
  // chân) với hướng DỰ KIẾN của tư thế — không so với rest (xem ghi
  // chú đầu file). Đường deform ngoài không có 2 hướng này thì giữ
  // footDirRest gốc của rig + footDirDeformed truyền qua opts.
  if (deformed.footDirIntended) ankleRegion.footDirRest = deformed.footDirIntended;
  if (deformed.footDirDeformed) ankleRegion.footDirDeformed = deformed.footDirDeformed;
  else delete ankleRegion.footDirDeformed;
  regions.ankle = ankleRegion;
  // Cột sống deform cắt theo đúng số điểm rest (tránh lệch độ dài).
  const spineRest = rig.spine?.rest || null;
  const spineDeformed = spineRest
    ? deformed.spineDeformed.slice(0, spineRest.length)
    : deformed.spineDeformed;
  return {
    mesh: rig.mesh,
    poses,
    regions,
    spine: { rest: spineRest, deformed: spineDeformed },
    wristAngles: rig.wristAngles || [0, 0],
    volumeFrames: [rest, deformed.positions],
    volumeRegions: rig.volumeRegions || [],
    intersectionPositions: deformed.positions,
    intersectionPairs: rig.intersectionPairs || [],
    weights: rig.weights || rig.binding?.weights,
    boneNames: rig.boneNames || rig.binding?.boneNames,
    bonePositions, boneSegments: rig.boneSegments,
  };
}
// runExtremeLegPoseChecks(rig, poseResult, opts): chạy đủ 12 kiểm tra
// 10.3 trên 1 tư thế (GỌI LẠI runAllErrorChecks module 91, không viết
// lại). opts {method, deform, checkOpts, clipOverride, deformedPositions
// (vị trí deform có sẵn — bỏ qua deformer), weightsOverride}.
// Trả kết quả runAll + poseId/poseName/jointAngles/vị trí deform.
export function runExtremeLegPoseChecks(rig, poseResult, opts = {}) {
  if (!rig?.mesh?.positions?.length) throw new Error('runExtremeLegPoseChecks: cần rig.mesh.positions không rỗng.');
  if (!poseResult?.id || !poseResult.jointAngles) throw new Error('runExtremeLegPoseChecks: cần poseResult {id, jointAngles} (dùng applyLegPose).');
  const rigEff = opts.weightsOverride ? { ...rig, weights: opts.weightsOverride } : rig;
  let deformed;
  if (opts.deformedPositions) {
    // Đường ngoài: vị trí deform có sẵn (integrator/studio tự deform
    // mesh thật). Không có poseMatrices nên KHÔNG căn khung khớp
    // (gối/cổ chân đo trên vị trí thô — kém chính xác, xem docs) và
    // không có hướng bàn chân tương đối: nếu opts không đưa
    // footDirDeformed thì kiểm tra cổ chân skipped (không bịa số 0).
    const profile = rig.profile || DEFAULT_LEG_PROFILE_99;
    const rest = restWorldPositions(profile);
    const footSide = Math.abs(poseResult.jointAngles.ankleFlex_L) >= Math.abs(poseResult.jointAngles.ankleFlex_R) ? 'L' : 'R';
    deformed = {
      positions: opts.deformedPositions, poseMatrices: null, jointPositions: rest,
      spineDeformed: opts.spineDeformed || ['hips', 'spine', 'chest', 'neck', 'head'].map((b) => rest[b]),
      footDirDeformed: opts.footDirDeformed || null, footDirIntended: null,
      footSide, method: 'external', maxDisplacementMm: null,
    };
  } else {
    deformed = deformLegPose(rigEff, poseResult.pose, { method: opts.method, deform: opts.deform });
  }
  const poseRig = buildPoseCheckRig(rigEff, poseResult, deformed);
  const clip = opts.clipOverride || buildPoseClip(poseResult);
  const result = runAllErrorChecks(poseRig, clip, opts.checkOpts || {});
  return {
    poseId: poseResult.id, poseName: poseResult.name, pose: deepCopy(poseResult.pose),
    jointAngles: deepCopy(poseResult.jointAngles), measured: !!poseResult.measured,
    checks: result.checks, totalScore: result.totalScore, grade: result.grade,
    passed: result.passed, warned: result.warned, failed: result.failed,
    skipped: result.skipped, ranCount: result.ranCount, worst: result.worst,
    summary: result.summary,
    deformedPositions: deformed.positions,
    deformedJointPositions: deformed.jointPositions,
    maxDisplacementMm: deformed.maxDisplacementMm,
    deformMethod: deformed.method,
  };
}

// ------------------------------------------------------------- verdict --
// isSevereCheck(check): nghiêm trọng = fail VÀ score < ngưỡng (50).
export function isSevereCheck(check) {
  if (!check || check.skipped) return false;
  return check.severity === 'fail' && typeof check.score === 'number' && check.score < SEVERE_SCORE_THRESHOLD_99;
}
// verdictForPose(poseCheck): kết luận 1 tư thế.
export function verdictForPose(poseCheck) {
  if (!poseCheck?.checks) throw new Error('verdictForPose: cần kết quả runExtremeLegPoseChecks (checks[]).');
  const severeChecks = poseCheck.checks.filter(isSevereCheck).map((c) => ({
    id: c.id, name: c.name, value: c.value, unit: c.unit, score: c.score,
    badVertices: [...(c.badVertices || [])], badBones: [...(c.badBones || [])],
    fixHint: c.fixHint || '',
  }));
  const failChecks = poseCheck.checks
    .filter((c) => !c.skipped && c.severity === 'fail')
    .map((c) => ({ id: c.id, name: c.name, value: c.value, unit: c.unit, score: c.score, severe: isSevereCheck(c) }));
  const skippedChecks = poseCheck.checks
    .filter((c) => c.skipped)
    .map((c) => ({ id: c.id, name: c.name, note: c.details?.note || '' }));
  // RIGA 2.5: 3 trạng thái — ĐẠT (đủ 12 + không severe), CHƯA ĐỦ DỮ LIỆU
  // (skipped > 0 và không severe), KHÔNG ĐẠT (có severe).
  const verdict = severeChecks.length > 0
    ? 'KHÔNG ĐẠT'
    : poseCheck.skipped > 0 ? 'CHƯA ĐỦ DỮ LIỆU' : 'ĐẠT';
  return {
    poseId: poseCheck.poseId, poseName: poseCheck.poseName,
    verdict, complete: poseCheck.skipped === 0,
    incomplete: poseCheck.skipped > 0,
    totalScore: poseCheck.totalScore, grade: poseCheck.grade,
    passed: poseCheck.passed, warned: poseCheck.warned, failed: poseCheck.failed,
    skipped: poseCheck.skipped,
    severeChecks, failChecks, skippedChecks,
    summary: `${poseCheck.poseName}: ${verdict} — ${poseCheck.passed} pass / ${poseCheck.warned} warn / ${poseCheck.failed} fail / ${poseCheck.skipped} skipped`
      + (severeChecks.length ? ` — lỗi nghiêm trọng: ${severeChecks.map((s) => `${s.name} (${s.value} ${s.unit}, ${s.score} điểm)`).join('; ')}` : ' — không có lỗi nghiêm trọng')
      + (severeChecks.length === 0 && poseCheck.skipped > 0 ? ` — thiếu dữ liệu: ${skippedChecks.map((s) => s.id).join(', ')}` : ''),
  };
}
// verdictExtremeLegPose(poseResults): bảng kết luận tất cả tư thế.
// poseResults = mảng kết quả runExtremeLegPoseChecks (mỗi phần tử có
// thể đã kèm verdictDetail). Không tự sửa — sửa qua
// fixAndRecheckExtremeLegPose (xem dưới).
export function verdictExtremeLegPose(poseResults) {
  if (!Array.isArray(poseResults) || !poseResults.length) {
    throw new Error('verdictExtremeLegPose: cần mảng kết quả tư thế không rỗng.');
  }
  const perPose = poseResults.map((r) => (r.verdictDetail && r.poseId === r.verdictDetail.poseId
    ? r.verdictDetail : verdictForPose(r)));
  const passedPoses = perPose.filter((p) => p.verdict === 'ĐẠT').map((p) => p.poseId);
  const failedPoses = perPose.filter((p) => p.verdict === 'KHÔNG ĐẠT').map((p) => p.poseId);
  const incompletePoses = perPose.filter((p) => p.verdict === 'CHƯA ĐỦ DỮ LIỆU').map((p) => p.poseId);
  const severeByPose = {};
  for (const p of perPose) {
    if (p.severeChecks.length) severeByPose[p.poseId] = p.severeChecks.map((s) => s.id);
  }
  return {
    perPose, passedPoses, failedPoses, incompletePoses,
    passedCount: passedPoses.length, failedCount: failedPoses.length,
    incompleteCount: incompletePoses.length, total: perPose.length,
    overallVerdict: failedPoses.length > 0
      ? 'KHÔNG ĐẠT'
      : incompletePoses.length > 0 ? 'CHƯA ĐỦ DỮ LIỆU' : 'ĐẠT',
    severeByPose,
    summary: `Extreme Leg Pose: ${passedPoses.length}/${perPose.length} tư thế ĐẠT`
      + (failedPoses.length ? ` — KHÔNG ĐẠT: ${failedPoses.join(', ')}` : ' — mọi tư thế đều không có biến dạng nghiêm trọng')
      + (incompletePoses.length ? ` — CHƯA ĐỦ DỮ LIỆU: ${incompletePoses.join(', ')}` : ''),
  };
}
// fixAndRecheckExtremeLegPose(rig, poseResult, checkResult, opts): sửa
// tự động những gì sửa được (GỌI fixAllFixable module 91 — chỉ 3 loại
// boneInfluence / unexpectedRotation / weightLeakage có thuật toán
// thật; 9 loại còn lại trả hướng dẫn tay) rồi ĐO LẠI toàn bộ 12 kiểm
// tra trên rig đã sửa (deform lại với weight đã sửa). Trả
// trước/sau + fixed/unfixed + cải thiện điểm.
export function fixAndRecheckExtremeLegPose(rig, poseResult, checkResult, opts = {}) {
  if (!checkResult?.checks) throw new Error('fixAndRecheckExtremeLegPose: cần kết quả runExtremeLegPoseChecks.');
  const profile = rig.profile || DEFAULT_LEG_PROFILE_99;
  const clip = buildPoseClip(poseResult);
  const fix = fixAllFixable(checkResult, {
    weights: rig.weights || rig.binding?.weights,
    clip,
    boneNames: rig.boneNames || rig.binding?.boneNames,
    bonePositions: rig.bonePositions || restWorldPositions(profile),
    boneSegments: rig.boneSegments,
    vertexPositions: rig.mesh.positions,
  });
  const totalBefore = checkResult.totalScore;
  let after = null; let totalAfter = totalBefore;
  if (fix.fixed.length > 0) {
    const rigFixed = { ...rig };
    if (fix.weights !== undefined) {
      rigFixed.weights = fix.weights;
      if (rig.binding) rigFixed.binding = { ...rig.binding, weights: fix.weights };
    }
    after = runExtremeLegPoseChecks(rigFixed, poseResult, {
      ...opts, clipOverride: fix.clip !== undefined ? fix.clip : undefined,
    });
    totalAfter = after.totalScore;
  }
  return {
    poseId: poseResult.id, poseName: poseResult.name,
    fixed: fix.fixed, unfixed: fix.unfixed,
    beforeScore: fix.beforeScore, afterScore: fix.afterScore, scoreDelta: fix.scoreDelta,
    totalScoreBefore: totalBefore, totalScoreAfter: totalAfter,
    totalScoreDelta: (totalBefore === null || totalAfter === null) ? null : round2(totalAfter - totalBefore),
    improved: totalAfter !== null && totalBefore !== null && totalAfter > totalBefore,
    rechecked: after !== null,
    after,
  };
}

// ------------------------------------------------------- chạy tất cả ---
// runAllExtremeLegPoses(rig, opts): kiểm hết mọi tư thế 1 lần, tuần tự.
// opts {presets: [preset đã save], method, deform, checkOpts,
//   autoFix: false (true = tự sửa + đo lại tư thế KHÔNG ĐẠT),
//   onProgress: ({index, total, poseId, poseName, percent, verdict})}.
export function runAllExtremeLegPoses(rig, opts = {}) {
  const defs = [...EXTREME_LEG_POSES];
  for (const p of opts.presets || []) defs.push(loadLegPosePreset(p));
  const results = [];
  defs.forEach((def, i) => {
    const poseResult = applyLegPose(rig, def);
    const checked = runExtremeLegPoseChecks(rig, poseResult, opts);
    const v = verdictForPose(checked);
    let fix = null;
    if (opts.autoFix && v.verdict === 'KHÔNG ĐẠT') {
      fix = fixAndRecheckExtremeLegPose(rig, poseResult, checked, opts);
    }
    results.push({ ...checked, verdict: v.verdict, verdictDetail: v, fix });
    if (typeof opts.onProgress === 'function') {
      opts.onProgress({
        index: i, total: defs.length, poseId: def.id, poseName: def.name,
        percent: Math.round(((i + 1) / defs.length) * 100), verdict: v.verdict,
      });
    }
  });
  const verdicts = verdictExtremeLegPose(results);
  return {
    results, verdicts, total: results.length,
    passedCount: verdicts.passedCount, failedCount: verdicts.failedCount,
    summary: verdicts.summary,
  };
}

// ------------------------------------------------ bảng tổng hợp / báo cáo --
// extremeLegSummaryTable(allResults): bảng tư thế × 12 lỗi — object
// thuần để UI vẽ màu (ô pass/warn/fail/skipped + giá trị + điểm).
export function extremeLegSummaryTable(allResults) {
  const results = Array.isArray(allResults) ? allResults : (allResults?.results || []);
  if (!results.length) throw new Error('extremeLegSummaryTable: cần mảng kết quả tư thế không rỗng.');
  const checks = ERROR_CHECKS_90.map((c) => ({ id: c.id, name: c.name, unit: c.unit }));
  const cells = {}; const values = {}; const scores = {};
  for (const r of results) {
    cells[r.poseId] = {}; values[r.poseId] = {}; scores[r.poseId] = {};
    for (const c of r.checks) {
      cells[r.poseId][c.id] = c.skipped ? 'skipped' : c.severity;
      values[r.poseId][c.id] = c.value;
      scores[r.poseId][c.id] = c.score;
    }
  }
  return {
    poses: results.map((r) => ({
      id: r.poseId, name: r.poseName,
      verdict: r.verdict ?? verdictForPose(r).verdict, totalScore: r.totalScore,
    })),
    checks, cells, values, scores,
  };
}
// extremeLegErrorVertices(poseCheck): đỉnh/xương lỗi từng kiểm tra của
// 1 tư thế (để viewport tô màu). allExtremeLegErrorVertices: tất cả.
export function extremeLegErrorVertices(poseCheck) {
  if (!poseCheck?.checks) throw new Error('extremeLegErrorVertices: cần kết quả runExtremeLegPoseChecks.');
  const byCheck = {};
  for (const c of poseCheck.checks) {
    byCheck[c.id] = {
      name: c.name, severity: c.skipped ? 'skipped' : c.severity,
      score: c.score, value: c.value, unit: c.unit,
      badVertices: [...(c.badVertices || [])], badBones: [...(c.badBones || [])],
    };
  }
  return { poseId: poseCheck.poseId, poseName: poseCheck.poseName, byCheck };
}
export function allExtremeLegErrorVertices(allResults) {
  const results = Array.isArray(allResults) ? allResults : (allResults?.results || []);
  const out = {};
  for (const r of results) out[r.poseId] = extremeLegErrorVertices(r);
  return out;
}
// exportExtremeLegReport(results, opts {format 'text'|'json'}):
// text = báo cáo đọc được (bảng tổng hợp + kết luận + lỗi nghiêm
// trọng); json = object thuần (deep copy).
export function exportExtremeLegReport(allResults, opts = {}) {
  const format = opts.format || 'text';
  const results = Array.isArray(allResults) ? allResults : (allResults?.results || []);
  if (!results.length) throw new Error('exportExtremeLegReport: cần mảng kết quả tư thế không rỗng.');
  const verdicts = verdictExtremeLegPose(results);
  const table = extremeLegSummaryTable(results);
  if (format === 'json') {
    return deepCopy({
      title: 'Extreme Leg Pose — báo cáo 12 kiểm tra 10.3 trên 10 tư thế chân cực hạn',
      severeScoreThreshold: SEVERE_SCORE_THRESHOLD_99,
      severeDefinition: 'fail VÀ score < 50',
      verdicts, summaryTable: table,
      poses: results.map((r) => ({
        poseId: r.poseId, poseName: r.poseName, jointAngles: r.jointAngles,
        totalScore: r.totalScore, grade: r.grade,
        passed: r.passed, warned: r.warned, failed: r.failed, skipped: r.skipped,
        checks: r.checks,
      })),
    });
  }
  if (format !== 'text') throw new Error(`exportExtremeLegReport: format lạ '${format}' (text|json).`);
  const lines = [];
  lines.push('BÁO CÁO EXTREME LEG POSE — 12 KIỂM TRA 10.3 TRÊN 10 TƯ THẾ CHÂN CỰC HẠN');
  lines.push('='.repeat(72));
  lines.push(verdicts.summary);
  lines.push(`Tiêu chuẩn: ĐẠT = không có kiểm tra nghiêm trọng (fail VÀ score < ${SEVERE_SCORE_THRESHOLD_99}) VÀ chạy đủ 12 kiểm tra; CHƯA ĐỦ DỮ LIỆU = có kiểm tra skipped và không có lỗi nghiêm trọng.`);
  lines.push('');
  lines.push('BẢNG TỔNG HỢP (tư thế × 12 lỗi: P=pass, W=warn, F=fail, S=skipped)');
  const short = { shoulderCollapse: 'SHO', elbowPinching: 'ELB', wristTwist: 'WRI', hipCollapse: 'HIP', kneePinching: 'KNE', ankleDistortion: 'ANK', spineStretch: 'SPI', volumeLoss: 'VOL', meshIntersection: 'INT', weightLeakage: 'LEK', unexpectedRotation: 'ROT', boneInfluence: 'INF' };
  const letter = { pass: 'P', warn: 'W', fail: 'F', skipped: 'S' };
  lines.push(`Tư thế            ${Object.keys(short).map((k) => short[k]).join(' ')}  Điểm  Kết luận`);
  for (const r of results) {
    const row = Object.keys(short).map((k) => letter[table.cells[r.poseId][k]] || '?').join('   ');
    const v = verdictForPose(r);
    lines.push(`${r.poseName.padEnd(18)} ${row}  ${String(r.totalScore ?? '—').padStart(6)}  ${v.verdict}`);
  }
  lines.push('');
  for (const r of results) {
    const v = verdictForPose(r);
    lines.push(`[${v.verdict}] ${r.poseName} — ${r.summary}`);
    if (v.severeChecks.length) {
      for (const s of v.severeChecks) {
        lines.push(`    NGHIÊM TRỌNG: ${s.name}: ${s.value} ${s.unit} (${s.score} điểm) — đỉnh lỗi: ${s.badVertices.slice(0, 10).join(', ')}${s.badVertices.length > 10 ? ` … +${s.badVertices.length - 10}` : ''}`);
        if (s.fixHint) lines.push(`    Sửa: ${s.fixHint}`);
      }
    }
  }
  return lines.join('\n');
}
