// 93-character-prepared.js — RIGA 2.4 "Character Prepared" (cửa sổ riêng, vượt 2.060 mục)
// Cửa sổ 12 bước chuẩn bị nhân vật, logic THUẦN (không DOM, không three,
// không fetch/localStorage, không side-effect top-level, không mutate input):
// mỗi bước nhận rig thuần, trả {status, before, after, unit, details, rig}
// để integrator vẽ hàng + trạng thái trong tab RIGA 2.3 / Rigapro.html sau.
//   1. Đặt Root Position     2. Đưa chân về mặt đất   3. Chuẩn hóa Scale
//   4. Apply Rotation        5. Apply Scale           6. Chuẩn hóa tên Object
//   7. Phân tách Mesh theo bộ phận (chỉ khi cần)
//   8. Giữ đúng vị trí các bộ phận (kiểm lệch sau tách/đổi tên)
//   9. Kiểm tra đối xứng (chỉ đọc)   10. Tạo bản sao dự phòng (snapshot + restore)
//   11. Đặt T-Pose / A-Pose (có quay lại pose cũ)
//   12. Lưu phiên bản Character_Prepared + runAllPreparedSteps chạy hết 1 lần.
// DÙNG LẠI (import, KHÔNG sửa): 07 (bbox từ vertex), 27 (normalize skeleton),
//   69 (detectSymmetry mesh), 88 (detectMirrorPairs, measureMirrorSymmetry).
// HÌNH DẠNG RIG (thuần, JSON được):
//   rig = {
//     skeleton: { bones: [{name, parent, pos:[x,y,z] TUYỆT ĐỐI, rollDeg, lengthM, side}] },
//     pose:     { boneName: {rotDeg:[rx,ry,rz] (độ, Euler XYZ), pos?, scale?} },  // tùy chọn
//     meshes:   [{name, positions: [[x,y,z],...] hoặc [x0,y0,z0,...] phẳng,
//                indices?: [i0,i1,i2,...], weights?: [w0,w1,...] song song positions}],
//     root:     {position:[x,y,z], rotationDeg:[x,y,z], scale:[x,y,z]},           // tùy chọn
//     weights:  {...}  // passthrough, không đụng tới
//   }
// QUY ƯỚC: Y lên, mặt đất y=0, _L ở -X, _R ở +X (module 07/27/88); đơn vị
//   mét, độ; sai số vị trí đo bằng mm. Mọi hàm trả BẢN COPY MỚI của rig;
//   input sai cấu trúc thì throw Error rõ ràng (runAll bắt lại thành fail).
// GIỚI HẠN THẬT:
// - Bước 4/5 "apply" chỉ nướng root.rotationDeg / root.scale vào bone pos +
//   mesh positions (+ pose.pos); pose.rotDeg là xoay CỤC BỘ nên giữ nguyên —
//   tư thế không đổi. lengthM khi scale không đều nhân theo trung bình
//   cộng 3 trục (ghi rõ trong details) vì độ dài là vô hướng.
// - Bước 7 tách mesh bằng gán đỉnh theo đoạn xương gần nhất (không đọc
//   weight/UV); tam giác gán theo bộ phận của trọng tâm tam giác. Mesh
//   không có indices vẫn tách được (chỉ positions).
// - Bước 9 kiểm đối xứng XƯƠNG ở tư thế nghỉ (rollDeg), không kiểm pose
//   đang phát (pose có thể cố tình lệch, vd giơ 1 tay). Đối xứng MESH đo
//   trên TẤT CẢ mesh gộp lại (module 69): mesh từng bộ phận riêng lẻ
//   (vd chỉ tay trái) không bao giờ đối xứng gương nên không đo riêng.
// - Bước 9 đo trên tọa độ xương hiện tại; nếu bước 4 đã nướng root rotation
//   ≠ 0 (trừ 180° quanh Y), nhân vật nghiêng và không còn đối xứng gương qua
//   mặt YZ — bước 9 fail đúng và gợi ý kiểm lại (đo đối xứng trước khi nướng
//   xoay nghiêng, hoặc để rotation = 0).
// - Bước 3 đo chiều cao HIỆU DỤNG (local × root.scale Y) để bước 5 nướng
//   scale xong chiều cao cuối vẫn đúng chuẩn; bước 2 hạ chân trước bước 5
//   nên mặt đất y=0 cũng giữ nguyên sau khi nướng scale (0 × s = 0).
// - Bước 10 snapshot là deep copy JSON của rig — rig chứa function /
//   vòng tham chiếu thì JSON sẽ lỗi và bước này fail rõ ràng (không đoán).
// - Bước 11 đo góc tay bằng FK chuỗi cha→con với giả định xoay nghỉ là
//   đơn vị (đúng với mọi profile 03-06); góc tay = góc giữa hướng cẳng
//   tay trên và trục thân đi XUỐNG (T: 90°, A: 45°).

import { boundsFromVertices } from './07-measure-landmarks.js';
import { normalizeSkeleton } from './27-bone-factory.js';
import { detectSymmetry, meshPositions } from './69-mesh-topology.js';
import {
  detectMirrorPairs, measureMirrorSymmetry, mirrorBoneName, sideOfName,
} from './88-auto-mirror.js';

// --- Hằng số cửa sổ ----------------------------------------------------------

export const CHARACTER_PREPARED_VERSION = 'Character_Prepared';
export const PREPARED_HEIGHTS_M = Object.freeze([1.0, 1.7, 1.8]);
export const DEFAULT_PREPARED_HEIGHT_M = 1.8;
export const STANDARD_POSE_ANGLES_DEG = Object.freeze({ T: 90, A: 45 });
export const CHARACTER_PREPARED_STEPS = Object.freeze([
  { id: 'root-position', name: 'Đặt Root Position', modules: ['27'], description: 'Đưa root object về gốc tọa độ (0,0,0) / vị trí chuẩn.' },
  { id: 'ground-feet', name: 'Đưa chân về mặt đất', modules: ['07'], description: 'Hạ rig sao cho bàn chân chạm mặt đất y=0; liệt kê chân còn lơ lửng.' },
  { id: 'normalize-scale', name: 'Chuẩn hóa Scale', modules: ['07'], description: 'Đưa nhân vật về chiều cao chuẩn (mặc định 1,8 m; chọn 1,0 / 1,7 / 1,8 m).' },
  { id: 'apply-rotation', name: 'Apply Rotation', modules: [], description: 'Nướng rotation của root vào dữ liệu, root rotation về 0, giữ nguyên tư thế.' },
  { id: 'apply-scale', name: 'Apply Scale', modules: [], description: 'Nướng scale của root vào dữ liệu, root scale về 1, giữ nguyên kích thước.' },
  { id: 'normalize-names', name: 'Chuẩn hóa tên Object', modules: ['27', '88'], description: 'Đổi tên object/mesh/bone theo quy ước (loại ký tự lạ, prefix, trái/phải).' },
  { id: 'split-mesh', name: 'Phân tách Mesh theo bộ phận', modules: ['27'], description: 'Tách mesh gộp thành đầu/thân/tay/chân khi cần; không tách khi đã tách hoặc chỉ 1 bộ phận.' },
  { id: 'verify-part-positions', name: 'Giữ đúng vị trí các bộ phận', modules: [], description: 'So vị trí từng bộ phận trước/sau tách/đổi tên; lệch > 0,5 mm là cờ đỏ.' },
  { id: 'check-symmetry', name: 'Kiểm tra đối xứng', modules: ['69', '88'], description: 'Đo sai số đối xứng trái/phải của mesh + xương (mm/độ), chỉ đọc, gợi ý mirror sửa.' },
  { id: 'backup', name: 'Tạo bản sao dự phòng', modules: [], description: 'Snapshot JSON của rig (pose + mesh + weight); khôi phục lệch 0.' },
  { id: 'standard-pose', name: 'Đặt T-Pose hoặc A-Pose', modules: [], description: 'Chuyển rig về T-Pose (~90°) hoặc A-Pose (~45°); quay lại được pose cũ.' },
  { id: 'save-version', name: 'Lưu phiên bản Character_Prepared', modules: ['38'], description: 'Lưu toàn bộ kết quả 11 bước + rig thành phiên bản JSON để project lưu được.' },
]);

/** describeCharacterPreparedWindow() => khung cửa sổ để integrator vẽ tab. */
export function describeCharacterPreparedWindow() {
  return {
    id: 'character-prepared',
    title: 'Character Prepared',
    versionName: CHARACTER_PREPARED_VERSION,
    stepCount: CHARACTER_PREPARED_STEPS.length,
    steps: CHARACTER_PREPARED_STEPS.map((s) => ({ ...s })),
  };
}

// --- Tiện ích nội bộ ---------------------------------------------------------

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vDist(a, b) { return vLen(vSub(a, b)); }
function vNorm(a) { const l = vLen(a); return l < 1e-12 ? null : vScale(a, 1 / l); }
function approx(a, b, tol) { return Math.abs(a - b) <= tol; }

// Euler XYZ (độ) -> ma trận R = Rx * Ry * Rz (cùng quy ước module 88).
function eulerToMat(e) {
  const [x, y, z] = e.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(x), sx = Math.sin(x);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cz = Math.cos(z), sz = Math.sin(z);
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}
function matVec(m, v) {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}
function matMul3(a, b) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    }
  }
  return out;
}

/**
 * normalizeRigInput(rig) => rig đã deep copy + điền mặc định.
 * Throw khi thiếu skeleton/bones. root mặc định ở gốc, xoay 0, scale 1.
 */
export function normalizeRigInput(rig) {
  if (!rig || typeof rig !== 'object' || Array.isArray(rig)) {
    throw new Error('rig phải là object {skeleton, pose?, meshes?, root?, weights?}');
  }
  if (!rig.skeleton || !Array.isArray(rig.skeleton.bones) || rig.skeleton.bones.length === 0) {
    throw new Error('rig.skeleton cần bones[] không rỗng');
  }
  const { skeleton } = normalizeSkeleton(rig.skeleton);
  const out = deepCopy(rig);
  out.skeleton = skeleton;
  out.pose = out.pose && typeof out.pose === 'object' && !Array.isArray(out.pose) ? out.pose : {};
  out.meshes = Array.isArray(out.meshes) ? out.meshes : [];
  out.root = out.root && typeof out.root === 'object' ? out.root : {};
  out.root.position = isVec3(out.root.position) ? [...out.root.position] : [0, 0, 0];
  out.root.rotationDeg = isVec3(out.root.rotationDeg) ? [...out.root.rotationDeg] : [0, 0, 0];
  out.root.scale = isVec3(out.root.scale) ? [...out.root.scale] : [1, 1, 1];
  return out;
}

function stepResult(status, before, after, unit, details, rig) {
  return { status, before, after, unit, details, rig };
}
function boneByName(skeleton, name) {
  return skeleton.bones.find((b) => b.name === name) ?? null;
}
function childrenMap(skeleton) {
  const map = new Map();
  for (const b of skeleton.bones) {
    if (b.parent) {
      if (!map.has(b.parent)) map.set(b.parent, []);
      map.get(b.parent).push(b);
    }
  }
  return map;
}
/** tailOfBone: đuôi xương = đầu xương con đầu tiên, không có con thì pos + hướng cha->xương * lengthM, không có cả hai thì +Y. */
function tailOfBone(skeleton, bone, children) {
  const kids = children.get(bone.name) ?? [];
  if (kids.length > 0) return [...kids[0].pos];
  const parent = bone.parent ? boneByName(skeleton, bone.parent) : null;
  const dir = parent ? vNorm(vSub(bone.pos, parent.pos)) : [0, 1, 0];
  const len = isNum(bone.lengthM) && bone.lengthM > 0 ? bone.lengthM : 0.1;
  return vAdd(bone.pos, vScale(dir ?? [0, 1, 0], len));
}
function boneSegmentsOf(skeleton) {
  const children = childrenMap(skeleton);
  return skeleton.bones.map((b) => ({ bone: b, head: [...b.pos], tail: tailOfBone(skeleton, b, children) }));
}
function nearestSegmentPoint(p, a, b) {
  const ab = vSub(b, a);
  const denom = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = denom < 1e-12 ? 0 : Math.min(1, Math.max(0, ((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1] + (p[2] - a[2]) * ab[2]) / denom));
  return { point: vAdd(a, vScale(ab, t)), t, dist: vDist(p, vAdd(a, vScale(ab, t))) };
}

/** meshBounds(mesh) => {min, max, vertexCount} (dùng 07-boundsFromVertices). */
function meshBoundsOf(mesh) {
  const flat = meshPositions(mesh).flat();
  return boundsFromVertices(flat);
}
function allMeshBounds(meshes) {
  let out = null;
  for (const m of meshes) {
    const b = meshBoundsOf(m);
    out = out
      ? { min: [0, 1, 2].map((k) => Math.min(out.min[k], b.min[k])), max: [0, 1, 2].map((k) => Math.max(out.max[k], b.max[k])), vertexCount: out.vertexCount + b.vertexCount }
      : { ...b };
  }
  return out;
}

/**
 * measureRigHeightM(rig) — chiều cao (m) = đỉnh cao nhất - đáy thấp nhất.
 * Đỉnh: max(mesh maxY, đầu xương + lengthM). Đáy: min(mesh minY, đầu xương minY).
 */
export function measureRigHeightM(rig) {
  const r = normalizeRigInput(rig);
  let topY = -Infinity;
  let bottomY = Infinity;
  for (const b of r.skeleton.bones) {
    topY = Math.max(topY, b.pos[1] + (isNum(b.lengthM) ? b.lengthM : 0));
    bottomY = Math.min(bottomY, b.pos[1]);
  }
  if (r.meshes.length > 0) {
    const b = allMeshBounds(r.meshes);
    topY = Math.max(topY, b.max[1]);
    bottomY = Math.min(bottomY, b.min[1]);
  }
  if (!Number.isFinite(topY) || !Number.isFinite(bottomY) || topY <= bottomY) {
    throw new Error('measureRigHeightM: không đo được chiều cao (rig rỗng hoặc dẹt)');
  }
  return round6(topY - bottomY);
}

/** mapBoneToPart(bone) => 'head'|'torso'|'arm_L'|'arm_R'|'leg_L'|'leg_R'|'other'. */
export function mapBoneToPart(bone) {
  const name = typeof bone === 'string' ? bone : bone.name;
  const side = typeof bone === 'string' ? sideOfName(name) : (bone.side ?? sideOfName(name));
  const base = name.replace(/(_L|_R|\.L|\.R|-L|-R|Left|Right)$/, '').replace(/^(L_|R_)/, '').toLowerCase();
  const sfx = side === 'L' || side === 'R' ? `_${side}` : '';
  if (['head', 'neck', 'skull', 'jaw'].includes(base)) return 'head';
  if (['spine', 'chest', 'hips', 'pelvis', 'torso', 'waist', 'shoulder'].includes(base) && base !== 'shoulder') return 'torso';
  if (base === 'shoulder') return `arm${sfx}`;
  if (['upperarm', 'lowerarm', 'hand', 'finger', 'thumb', 'forearm', 'wrist', 'elbow'].includes(base)) return `arm${sfx}`;
  if (['upperleg', 'lowerleg', 'foot', 'toe', 'thigh', 'shin', 'ankle', 'knee'].includes(base)) return `leg${sfx}`;
  return 'other';
}
const PART_LABELS = Object.freeze({
  head: 'Đầu', torso: 'Thân', arm_L: 'Tay trái', arm_R: 'Tay phải',
  leg_L: 'Chân trái', leg_R: 'Chân phải', other: 'Khác',
});

// ===========================================================================
// BƯỚC 1 — Đặt Root Position
// ===========================================================================
/**
 * setRootPosition(rig, opts={target:[0,0,0]}) — đưa root object về vị trí
 * chuẩn. Chỉ đổi rig.root.position (xương/mesh giữ nguyên tọa độ cục bộ —
 * giống dời armature object trong Blender, không dời xương).
 */
export function setRootPosition(rig, opts = {}) {
  const r = normalizeRigInput(rig);
  const target = opts.target ?? [0, 0, 0];
  if (!isVec3(target)) throw new Error('setRootPosition: opts.target phải là [x, y, z] hữu hạn');
  const before = [...r.root.position];
  const alreadyThere = before.every((v, i) => approx(v, target[i], 1e-9));
  r.root.position = [...target];
  return stepResult('pass', before, [...target], 'm', {
    target: [...target],
    movedMm: round6(vDist(before, target) * 1000),
    note: alreadyThere ? 'root đã ở vị trí chuẩn, không cần dời' : `đã dời root ${round6(vDist(before, target) * 1000)} mm về vị trí chuẩn`,
  }, r);
}

// ===========================================================================
// BƯỚC 2 — Đưa chân về mặt đất
// ===========================================================================
const FOOT_NAME_RE = /(foot|toe|ankle|banchan)/i;

/** footBonesBySide(skeleton) => {L:[bone...], R:[bone...], unknown:[...]}. */
export function footBonesBySide(skeleton) {
  const out = { L: [], R: [], unknown: [] };
  for (const b of skeleton.bones) {
    if (!FOOT_NAME_RE.test(b.name)) continue;
    const side = b.side ?? sideOfName(b.name);
    if (side === 'L') out.L.push(b);
    else if (side === 'R') out.R.push(b);
    else out.unknown.push(b);
  }
  return out;
}

/**
 * groundFeet(rig, opts={groundY:0, toleranceMm:1}) — hạ toàn bộ rig sao cho
 * điểm thấp nhất (đáy mesh hoặc xương bàn chân/ngón chân) chạm groundY.
 * Đế giày (sole offset) = xương chân thấp nhất - đáy mesh (nếu có mesh),
 * để khoảng cách đo theo đế giày chứ không theo khớp cổ chân.
 */
export function groundFeet(rig, opts = {}) {
  const r = normalizeRigInput(rig);
  const groundY = isNum(opts.groundY) ? opts.groundY : 0;
  const toleranceMm = isNum(opts.toleranceMm) ? opts.toleranceMm : 1;
  const feet = footBonesBySide(r.skeleton);
  const footBones = [...feet.L, ...feet.R, ...feet.unknown];
  if (footBones.length === 0 && r.meshes.length === 0) {
    throw new Error('groundFeet: không tìm thấy xương bàn chân (foot/toe) và cũng không có mesh để đo đáy');
  }
  let meshMinY = Infinity;
  if (r.meshes.length > 0) meshMinY = allMeshBounds(r.meshes).min[1];
  const minFootBoneY = footBones.length > 0 ? Math.min(...footBones.map((b) => b.pos[1])) : Infinity;
  const lowestY = Math.min(meshMinY, minFootBoneY);
  const beforeGapMm = round6((lowestY - groundY) * 1000);
  // Đế giày: xương chân thấp nhất trừ đáy mesh (0 nếu không có mesh).
  const soleOffsetM = Number.isFinite(meshMinY) && Number.isFinite(minFootBoneY)
    ? Math.max(0, minFootBoneY - meshMinY) : 0;
  const dy = groundY - lowestY;
  const shift = (p) => [p[0], p[1] + dy, p[2]];
  for (const b of r.skeleton.bones) b.pos = shift(b.pos);
  for (const m of r.meshes) {
    m.positions = meshPositions(m).map((p) => shift(p));
  }
  for (const entry of Object.values(r.pose)) {
    if (entry && isVec3(entry.pos)) entry.pos = shift(entry.pos);
  }
  // Đo lại từng chân sau khi hạ: đế giày = xương chân thấp nhất của bên - soleOffset.
  const perFoot = [];
  const floating = [];
  for (const side of ['L', 'R']) {
    const bones = feet[side];
    if (bones.length === 0) continue;
    const soleY = Math.min(...bones.map((b) => b.pos[1])) - soleOffsetM;
    const gapMm = round6((soleY - groundY) * 1000);
    perFoot.push({ side, footBones: bones.map((b) => b.name), soleY: round6(soleY), gapMm });
    if (gapMm > toleranceMm) floating.push({ side, gapMm, reason: `bàn chân ${side === 'L' ? 'trái' : 'phải'} còn lơ lửng ${gapMm} mm trên mặt đất (chân bên kia thấp hơn)` });
  }
  if (feet.unknown.length > 0) {
    const soleY = Math.min(...feet.unknown.map((b) => b.pos[1])) - soleOffsetM;
    perFoot.push({ side: 'C', footBones: feet.unknown.map((b) => b.name), soleY: round6(soleY), gapMm: round6((soleY - groundY) * 1000) });
  }
  const afterGapMm = round6((Math.min(meshMinY + dy, minFootBoneY + dy) - groundY) * 1000);
  return stepResult(floating.length === 0 ? 'pass' : 'fail', beforeGapMm, afterGapMm, 'mm', {
    groundY,
    shiftMm: round6(dy * 1000),
    soleOffsetMm: round6(soleOffsetM * 1000),
    perFoot,
    floating,
    note: floating.length === 0
      ? 'mọi bàn chân đã chạm mặt đất'
      : `${floating.length} bàn chân còn lơ lửng — cần chỉnh tư thế chân hoặc mirror chiều cao chân`,
  }, r);
}

// ===========================================================================
// BƯỚC 3 — Chuẩn hóa Scale
// ===========================================================================
/**
 * normalizeScale(rig, opts={targetHeightM:1.8}) — scale toàn bộ rig (xương,
 * mesh, lengthM, pose.pos) quanh gốc tọa độ về chiều cao chuẩn.
 * Chiều cao đo là chiều cao HIỆU DỤNG = chiều cao local × root.scale Y,
 * để sau bước 5 (nướng root scale) chiều cao cuối vẫn đúng chuẩn.
 * targetHeightM phải > 0 (mặc định 1,8; các mức chuẩn 1,0 / 1,7 / 1,8).
 */
export function normalizeScale(rig, opts = {}) {
  const r = normalizeRigInput(rig);
  const target = isNum(opts.targetHeightM) ? opts.targetHeightM : DEFAULT_PREPARED_HEIGHT_M;
  if (target <= 0) throw new Error('normalizeScale: targetHeightM phải > 0');
  const scaleY = r.root.scale[1];
  if (!isNum(scaleY) || scaleY === 0) throw new Error('normalizeScale: root.scale Y phải khác 0');
  const localBefore = measureRigHeightM(r);
  const before = round6(localBefore * Math.abs(scaleY));
  const factor = target / before;
  for (const b of r.skeleton.bones) {
    b.pos = vScale(b.pos, factor);
    if (isNum(b.lengthM)) b.lengthM = b.lengthM * factor;
  }
  for (const m of r.meshes) {
    m.positions = meshPositions(m).map((p) => vScale(p, factor));
  }
  for (const entry of Object.values(r.pose)) {
    if (entry && isVec3(entry.pos)) entry.pos = vScale(entry.pos, factor);
  }
  const after = round6(measureRigHeightM(r) * Math.abs(scaleY));
  return stepResult(approx(after, target, 1e-6) ? 'pass' : 'fail', before, after, 'm', {
    targetHeightM: target,
    localHeightBeforeM: localBefore,
    rootScaleY: scaleY,
    scaleFactor: round6(factor),
    standardHeightsM: [...PREPARED_HEIGHTS_M],
    note: approx(factor, 1, 1e-9) ? 'chiều cao hiệu dụng đã đúng chuẩn, không cần scale' : `đã scale ×${round6(factor)} quanh gốc tọa độ (chiều cao hiệu dụng ${before} -> ${after} m)`,
  }, r);
}

// ===========================================================================
// BƯỚC 4 — Apply Rotation
// ===========================================================================
/**
 * applyRotation(rig) — nướng root.rotationDeg vào bone pos + mesh positions
 * (+ pose.pos), root rotation về [0,0,0]. pose.rotDeg là xoay cục bộ nên
 * giữ nguyên — tư thế không đổi.
 */
export function applyRotation(rig) {
  const r = normalizeRigInput(rig);
  const before = [...r.root.rotationDeg];
  if (before.every((v) => approx(v, 0, 1e-9))) {
    return stepResult('pass', before, [0, 0, 0], 'deg', {
      rotatedPoints: 0, note: 'root rotation đã là 0, không cần apply',
    }, r);
  }
  const m = eulerToMat(before);
  const rot = (p) => matVec(m, p).map(round6);
  let count = 0;
  for (const b of r.skeleton.bones) { b.pos = rot(b.pos); count++; }
  for (const mesh of r.meshes) {
    mesh.positions = meshPositions(mesh).map((p) => { count++; return rot(p); });
  }
  for (const entry of Object.values(r.pose)) {
    if (entry && isVec3(entry.pos)) entry.pos = rot(entry.pos);
  }
  r.root.rotationDeg = [0, 0, 0];
  return stepResult('pass', before, [0, 0, 0], 'deg', {
    rotatedPoints: count,
    note: `đã nướng rotation [${before.join(', ')}]° vào ${count} điểm, root rotation về 0; pose.rotDeg giữ nguyên nên tư thế không đổi`,
  }, r);
}

// ===========================================================================
// BƯỚC 5 — Apply Scale
// ===========================================================================
/**
 * applyScale(rig) — nướng root.scale vào bone pos + mesh positions + lengthM
 * (+ pose.pos), root scale về [1,1,1]. Scale không đều thì lengthM nhân
 * theo trung bình cộng 3 trục (ghi rõ trong details).
 */
export function applyScale(rig) {
  const r = normalizeRigInput(rig);
  const before = [...r.root.scale];
  if (before.every((v) => approx(v, 1, 1e-9))) {
    return stepResult('pass', before, [1, 1, 1], '×', {
      scaledPoints: 0, uniform: true, note: 'root scale đã là 1, không cần apply',
    }, r);
  }
  const uniform = approx(before[0], before[1], 1e-9) && approx(before[1], before[2], 1e-9);
  const lenFactor = (before[0] + before[1] + before[2]) / 3;
  const scl = (p) => [p[0] * before[0], p[1] * before[1], p[2] * before[2]].map(round6);
  let count = 0;
  for (const b of r.skeleton.bones) {
    b.pos = scl(b.pos);
    if (isNum(b.lengthM)) b.lengthM = round6(b.lengthM * lenFactor);
    count++;
  }
  for (const mesh of r.meshes) {
    mesh.positions = meshPositions(mesh).map((p) => { count++; return scl(p); });
  }
  for (const entry of Object.values(r.pose)) {
    if (entry && isVec3(entry.pos)) entry.pos = scl(entry.pos);
  }
  r.root.scale = [1, 1, 1];
  return stepResult('pass', before, [1, 1, 1], '×', {
    scaledPoints: count,
    uniform,
    lengthFactor: round6(lenFactor),
    note: uniform
      ? `đã nướng scale ×${before[0]} vào ${count} điểm, root scale về 1`
      : `scale không đều [${before.join(', ')}] — vị trí nướng theo từng trục, lengthM nhân trung bình ×${round6(lenFactor)} (xấp xỉ, kiểm lại độ dài xương)`,
  }, r);
}

// ===========================================================================
// BƯỚC 6 — Chuẩn hóa tên Object
// ===========================================================================
/**
 * normalizeOneName(name, side, prefix) => {name} hoặc {name:null, reason}.
 * Quy ước: chỉ giữ [A-Za-z0-9_.-]; ký tự lạ -> '_'; gọn '_' lặp; hậu tố
 * .L/.R/-L/-R/Left/Right -> _L/_R theo side (side L/R thắng tên cũ);
 * tên bắt đầu Left/Right -> đưa về hậu tố; thêm prefix nếu có.
 */
export function normalizeOneName(name, side = 'C', prefix = '') {
  if (typeof name !== 'string' || name === '') {
    return { name: null, reason: 'tên rỗng hoặc không phải chuỗi' };
  }
  let n = name;
  // Left/Right ở đầu hoặc cuối -> hậu tố _L/_R.
  const lead = n.match(/^(Left|Right)(?=[A-Z_])/);
  if (lead) n = n.slice(lead[0].length) + (lead[0] === 'Left' ? '_L' : '_R');
  const trail = n.match(/(Left|Right)$/);
  if (trail) n = n.slice(0, -trail[0].length) + (trail[0] === 'Left' ? '_L' : '_R');
  // Loại ký tự lạ, gọn '_' lặp, cắt '_' '.' ở 2 đầu.
  n = n.replace(/[^A-Za-z0-9_.-]/g, '_').replace(/_+/g, '_').replace(/^[_.]+|[_.]+$/g, '');
  // Chuẩn hậu tố trái/phải về _L/_R.
  n = n.replace(/([._-])(L|R)$/, '_$2');
  // Side thật thắng hậu tố cũ: xương side L nhưng tên _R (đặt nhầm) -> _L.
  if ((side === 'L' || side === 'R') && /_[LR]$/.test(n)) {
    n = n.slice(0, -1) + side;
  } else if ((side === 'L' || side === 'R') && !/_[LR]$/.test(n)) {
    n += `_${side}`;
  }
  if (prefix) n = `${prefix}${n}`;
  if (n === '' || n === '_' || /^_+$/.test(n)) {
    return { name: null, reason: `tên '${name}' rỗng sau khi loại ký tự lạ` };
  }
  return { name: n, reason: null };
}

/**
 * normalizeNames(rig, opts={prefix:''}) — đổi tên bone + mesh (+ cập nhật
 * parent ref, pose key, weights key). Tên đích trùng tên khác -> không đổi
 * được, ghi rõ lý do. status 'fail' khi có tên không đổi được.
 */
export function normalizeNames(rig, opts = {}) {
  const r = normalizeRigInput(rig);
  const prefix = typeof opts.prefix === 'string' ? opts.prefix : '';
  const renamed = [];
  const failed = [];
  // --- Bones (đổi tên trước, parent ref đổi theo sau). ---
  const boneNameMap = new Map();
  const taken = new Set(r.skeleton.bones.map((b) => b.name));
  for (const bone of r.skeleton.bones) {
    const side = bone.side ?? sideOfName(bone.name);
    const { name: next, reason } = normalizeOneName(bone.name, side, prefix);
    if (!next) {
      failed.push({ kind: 'bone', name: bone.name, reason });
      continue;
    }
    if (next !== bone.name && taken.has(next)) {
      failed.push({ kind: 'bone', name: bone.name, reason: `tên đích '${next}' đã bị xương khác dùng (trùng tên)` });
      continue;
    }
    if (next !== bone.name) {
      taken.delete(bone.name);
      taken.add(next);
      boneNameMap.set(bone.name, next);
      renamed.push({ kind: 'bone', before: bone.name, after: next });
      bone.name = next;
      bone.side = sideOfName(next);
    }
  }
  for (const bone of r.skeleton.bones) {
    if (bone.parent && boneNameMap.has(bone.parent)) bone.parent = boneNameMap.get(bone.parent);
  }
  // Pose key + weights key đổi theo tên xương.
  const remapKeys = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    for (const [oldName, next] of boneNameMap) {
      if (Object.prototype.hasOwnProperty.call(obj, oldName)) {
        obj[next] = obj[oldName];
        delete obj[oldName];
      }
    }
  };
  remapKeys(r.pose);
  remapKeys(r.weights);
  if (r.weights) {
    for (const entry of Object.values(r.weights)) {
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) remapKeys(entry);
    }
  }
  // --- Meshes. ---
  const meshTaken = new Set(r.meshes.map((m) => m.name).filter((n) => typeof n === 'string'));
  for (const mesh of r.meshes) {
    const oldName = typeof mesh.name === 'string' ? mesh.name : '';
    const { name: next, reason } = normalizeOneName(oldName, 'C', prefix);
    if (!next) {
      failed.push({ kind: 'mesh', name: oldName, reason });
      continue;
    }
    if (next !== oldName && meshTaken.has(next)) {
      failed.push({ kind: 'mesh', name: oldName, reason: `tên đích '${next}' đã bị mesh khác dùng (trùng tên)` });
      continue;
    }
    if (next !== oldName) {
      meshTaken.delete(oldName);
      meshTaken.add(next);
      renamed.push({ kind: 'mesh', before: oldName, after: next });
      mesh.name = next;
    }
  }
  const before = { bones: r.skeleton.bones.length, meshes: r.meshes.length };
  return stepResult(failed.length === 0 ? 'pass' : 'fail',
    { renamed: 0, failed: failed.length }, { renamed: renamed.length, failed: failed.length },
    'tên', {
      renamed,
      failed,
      unchanged: before.bones + before.meshes - renamed.length - failed.length,
      note: failed.length === 0
        ? `đã chuẩn hóa ${renamed.length} tên, ${before.bones + before.meshes - renamed.length} tên đã đúng quy ước`
        : `${failed.length} tên không đổi được — xem failed[].reason`,
    }, r);
}

// ===========================================================================
// BƯỚC 7 — Phân tách Mesh theo bộ phận (chỉ khi cần)
// ===========================================================================
/**
 * assignVertexToPart(pos, segments) => part của đoạn xương gần nhất.
 * assignMeshParts(mesh, skeleton) => {part: [vertexIndex...]}.
 */
export function assignMeshParts(mesh, skeleton) {
  const positions = meshPositions(mesh);
  const segments = boneSegmentsOf(skeleton);
  const byPart = {};
  positions.forEach((p, vi) => {
    let best = null;
    let bestDist = Infinity;
    for (const seg of segments) {
      const { dist } = nearestSegmentPoint(p, seg.head, seg.tail);
      if (dist < bestDist) { bestDist = dist; best = seg.bone; }
    }
    const part = mapBoneToPart(best);
    if (!byPart[part]) byPart[part] = [];
    byPart[part].push(vi);
  });
  return byPart;
}

/**
 * splitMeshByParts(rig, opts={}) — tách mesh gộp thành mesh theo bộ phận.
 * KHÔNG tách khi: đã có >1 mesh mang tên bộ phận (skipped), hoặc mọi đỉnh
 * chỉ thuộc 1 bộ phận (skipped). Tam giác gán theo bộ phận của trọng tâm.
 */
export function splitMeshByParts(rig, opts = {}) {
  const r = normalizeRigInput(rig);
  const beforeCount = r.meshes.length;
  if (beforeCount === 0) {
    throw new Error('splitMeshByParts: rig không có mesh nào để tách');
  }
  const partNames = new Set(Object.keys(PART_LABELS));
  const alreadySplit = r.meshes.length > 1
    && r.meshes.every((m) => typeof m.name === 'string' && [...partNames].some((p) => m.name.endsWith(`_${p}`) || m.name === p));
  if (alreadySplit) {
    return stepResult('skipped', beforeCount, beforeCount, 'mesh', {
      needed: false,
      reason: 'mesh đã tách sẵn theo bộ phận (tên mesh mang hậu tố bộ phận)',
      parts: [],
    }, r);
  }
  const outMeshes = [];
  const parts = [];
  for (const mesh of r.meshes) {
    const byPart = assignMeshParts(mesh, r.skeleton);
    const partKeys = Object.keys(byPart);
    if (partKeys.length <= 1) {
      outMeshes.push(mesh);
      const triCount = Array.isArray(mesh.indices) ? Math.floor(mesh.indices.length / 3) : 0;
      parts.push({ name: mesh.name, part: partKeys[0] ?? 'other', vertices: meshPositions(mesh).length, triangles: triCount, split: false });
      continue;
    }
    const positions = meshPositions(mesh);
    const indices = Array.isArray(mesh.indices) ? mesh.indices : null;
    const tris = indices && indices.length % 3 === 0
      ? Array.from({ length: indices.length / 3 }, (_, i) => [indices[i * 3], indices[i * 3 + 1], indices[i * 3 + 2]])
      : null;
    // Bộ phận của từng đỉnh + của từng tam giác (theo trọng tâm).
    const vertPart = new Array(positions.length);
    for (const [part, vis] of Object.entries(byPart)) for (const vi of vis) vertPart[vi] = part;
    const triPart = tris ? tris.map(([a, b, c]) => {
      const centroid = [
        (positions[a][0] + positions[b][0] + positions[c][0]) / 3,
        (positions[a][1] + positions[b][1] + positions[c][1]) / 3,
        (positions[a][2] + positions[b][2] + positions[c][2]) / 3,
      ];
      let best = 'other';
      let bestDist = Infinity;
      for (const seg of boneSegmentsOf(r.skeleton)) {
        const { dist } = nearestSegmentPoint(centroid, seg.head, seg.tail);
        if (dist < bestDist) { bestDist = dist; best = mapBoneToPart(seg.bone); }
      }
      return best;
    }) : null;
    for (const part of partKeys) {
      const vis = byPart[part];
      const remap = new Map(vis.map((vi, i) => [vi, i]));
      const sub = {
        name: `${mesh.name}_${part}`,
        part,
        positions: vis.map((vi) => [...positions[vi]]),
      };
      if (Array.isArray(mesh.weights) && mesh.weights.length === positions.length) {
        sub.weights = vis.map((vi) => mesh.weights[vi]);
      }
      if (tris) {
        const subTris = [];
        tris.forEach((tri, ti) => {
          if (triPart[ti] !== part) return;
          if (tri.every((vi) => remap.has(vi))) subTris.push(...tri.map((vi) => remap.get(vi)));
        });
        sub.indices = subTris;
        parts.push({ name: sub.name, part, vertices: vis.length, triangles: subTris.length / 3, split: true });
      } else {
        parts.push({ name: sub.name, part, vertices: vis.length, triangles: 0, split: true });
      }
      outMeshes.push(sub);
    }
  }
  const didSplit = parts.some((p) => p.split);
  r.meshes = outMeshes;
  return stepResult(didSplit ? 'pass' : 'skipped', beforeCount, outMeshes.length, 'mesh', {
    needed: didSplit,
    reason: didSplit
      ? `đã tách ${beforeCount} mesh gộp thành ${outMeshes.length} mesh theo bộ phận`
      : 'mọi đỉnh chỉ thuộc 1 bộ phận — không cần tách',
    parts,
  }, r);
}

// ===========================================================================
// BƯỚC 8 — Giữ đúng vị trí các bộ phận
// ===========================================================================
/**
 * partCentroids(rig) => {part: {centroid:[x,y,z], vertices}} — trọng tâm mesh
 * theo bộ phận (mesh chưa tách thì gán đỉnh theo xương như bước 7).
 */
export function partCentroids(rig) {
  const r = normalizeRigInput(rig);
  const acc = {};
  const add = (part, p) => {
    if (!acc[part]) acc[part] = { sum: [0, 0, 0], count: 0 };
    acc[part].sum = vAdd(acc[part].sum, p);
    acc[part].count++;
  };
  for (const mesh of r.meshes) {
    const positions = meshPositions(mesh);
    if (typeof mesh.part === 'string' && PART_LABELS[mesh.part]) {
      positions.forEach((p) => add(mesh.part, p));
    } else {
      const byPart = assignMeshParts(mesh, r.skeleton);
      for (const [part, vis] of Object.entries(byPart)) vis.forEach((vi) => add(part, positions[vi]));
    }
  }
  const out = {};
  for (const [part, a] of Object.entries(acc)) {
    out[part] = { centroid: vScale(a.sum, 1 / a.count).map(round6), vertices: a.count };
  }
  return out;
}

/**
 * verifyPartPositions(beforeRig, afterRig, opts={toleranceMm:0.5}) — so
 * trọng tâm từng bộ phận + vị trí từng xương (theo thứ tự) trước/sau
 * tách/đổi tên. Lệch > tolerance là cờ đỏ (status fail).
 */
export function verifyPartPositions(beforeRig, afterRig, opts = {}) {
  const toleranceMm = isNum(opts.toleranceMm) ? opts.toleranceMm : 0.5;
  const before = normalizeRigInput(beforeRig);
  const after = normalizeRigInput(afterRig);
  const beforeParts = partCentroids(before);
  const afterParts = partCentroids(after);
  const perPart = [];
  const redFlags = [];
  let maxDeviationMm = 0;
  const partNames = new Set([...Object.keys(beforeParts), ...Object.keys(afterParts)]);
  for (const part of partNames) {
    const b = beforeParts[part];
    const a = afterParts[part];
    if (!b || !a) {
      redFlags.push({ part, deviationMm: null, reason: `bộ phận '${part}' ${!b ? 'mới xuất hiện' : 'biến mất'} sau tách/đổi tên` });
      continue;
    }
    const devMm = round6(vDist(b.centroid, a.centroid) * 1000);
    maxDeviationMm = Math.max(maxDeviationMm, devMm);
    const ok = devMm <= toleranceMm;
    perPart.push({ part, label: PART_LABELS[part] ?? part, deviationMm: devMm, ok, beforeCentroid: b.centroid, afterCentroid: a.centroid });
    if (!ok) redFlags.push({ part, deviationMm: devMm, reason: `bộ phận '${part}' lệch ${devMm} mm (> ${toleranceMm} mm)` });
  }
  // Xương: so theo thứ tự (đổi tên không đổi thứ tự mảng bones).
  let perBoneMaxMm = 0;
  const boneFlags = [];
  const n = Math.min(before.skeleton.bones.length, after.skeleton.bones.length);
  for (let i = 0; i < n; i++) {
    const devMm = round6(vDist(before.skeleton.bones[i].pos, after.skeleton.bones[i].pos) * 1000);
    perBoneMaxMm = Math.max(perBoneMaxMm, devMm);
    if (devMm > toleranceMm) {
      boneFlags.push({ bone: after.skeleton.bones[i].name, deviationMm: devMm, reason: `xương '${after.skeleton.bones[i].name}' lệch ${devMm} mm` });
    }
  }
  if (before.skeleton.bones.length !== after.skeleton.bones.length) {
    redFlags.push({ part: null, deviationMm: null, reason: `số xương đổi ${before.skeleton.bones.length} -> ${after.skeleton.bones.length} sau tách/đổi tên` });
  }
  maxDeviationMm = Math.max(maxDeviationMm, perBoneMaxMm);
  redFlags.push(...boneFlags);
  return stepResult(redFlags.length === 0 ? 'pass' : 'fail',
    { parts: Object.keys(beforeParts).length, maxDeviationMm: 0 },
    { parts: Object.keys(afterParts).length, maxDeviationMm },
    'mm', {
      toleranceMm,
      maxDeviationMm,
      perBoneMaxMm,
      perPart,
      redFlags,
      note: redFlags.length === 0
        ? `mọi bộ phận giữ đúng vị trí (lệch tối đa ${maxDeviationMm} mm)`
        : `${redFlags.length} cờ đỏ — vị trí bộ phận/xương đã lệch sau tách/đổi tên`,
    }, after);
}

// ===========================================================================
// BƯỚC 9 — Kiểm tra đối xứng (chỉ đọc)
// ===========================================================================
/**
 * checkSymmetry(rig, opts={toleranceMm:1, toleranceDeg:0.5, checkMesh:true})
 * — đo sai số đối xứng xương (qua 88: mirror(pose) so với pose) + mesh
 * (qua 69: detectSymmetry). Chỉ đọc, không sửa rig. status fail khi có
 * lệch vượt ngưỡng hoặc xương thiếu đối xứng.
 */
export function checkSymmetry(rig, opts = {}) {
  const r = normalizeRigInput(rig);
  const toleranceMm = isNum(opts.toleranceMm) ? opts.toleranceMm : 1;
  const toleranceDeg = isNum(opts.toleranceDeg) ? opts.toleranceDeg : 0.5;
  const checkMesh = opts.checkMesh !== false;
  // Pose nghỉ từ skeleton: pos + rollDeg (xoay quanh X).
  const restPose = {};
  for (const b of r.skeleton.bones) {
    restPose[b.name] = { pos: [...b.pos], rotDeg: [isNum(b.rollDeg) ? b.rollDeg : 0, 0, 0] };
  }
  const { pairs, unpaired, center } = detectMirrorPairs(r.skeleton);
  const sym = measureMirrorSymmetry(restPose, restPose, 'YZ', { toleranceDeg, toleranceMm });
  const deviations = [];
  for (const [bone, d] of Object.entries(sym.perBone)) {
    if (d.posDiffMm > toleranceMm || d.angleDiffDeg > toleranceDeg) {
      const mirror = mirrorBoneName(bone).name;
      deviations.push({
        where: bone, kind: 'bone',
        posDiffMm: d.posDiffMm, angleDiffDeg: d.angleDiffDeg,
        suggestion: mirror
          ? `mirror xương '${bone}' từ đối xứng '${mirror}' (module 88 mirrorSkeleton) rồi đo lại`
          : `xương '${bone}' lệch khỏi trục đối xứng — kiểm tra lại vị trí đặt xương`,
      });
    }
  }
  for (const u of unpaired) {
    deviations.push({
      where: u.name, kind: 'unpaired', posDiffMm: null, angleDiffDeg: null,
      suggestion: `thêm xương đối xứng cho '${u.name}' (${u.reason}) hoặc đổi tên theo quy ước _L/_R`,
    });
  }
  const meshResults = [];
  if (checkMesh) {
    if (r.meshes.length === 0) {
      meshResults.push({ name: null, score: null, meanDistanceMm: null, symmetric: true, note: 'rig không có mesh — bỏ qua kiểm mesh' });
    } else {
      // Gộp TẤT CẢ mesh thành 1 mesh ảo để đo: mesh từng bộ phận riêng lẻ
      // (vd chỉ tay trái) không bao giờ đối xứng gương — đo riêng là sai.
      const combined = {
        name: r.meshes.length === 1 ? r.meshes[0].name : '(tất cả mesh)',
        positions: r.meshes.flatMap((m) => meshPositions(m)),
      };
      try {
        const s = detectSymmetry(combined, { plane: 'x', tolerance: toleranceMm / 1000 });
        meshResults.push({ name: combined.name, score: s.score, meanDistanceMm: round6(s.meanDistanceM * 1000), symmetric: s.symmetric, matchedCount: s.matchedCount, totalCount: s.totalCount });
        if (!s.symmetric) {
          deviations.push({
            where: combined.name, kind: 'mesh',
            posDiffMm: round6(s.meanDistanceM * 1000), angleDiffDeg: null,
            suggestion: `mesh không đối xứng (score ${s.score} < 0,95, lệch trung bình ${round6(s.meanDistanceM * 1000)} mm) — mirror nửa mesh tốt sang bên kia (module 88)`,
          });
        }
      } catch (e) {
        meshResults.push({ name: combined.name, score: null, meanDistanceMm: null, symmetric: false, error: e.message });
        deviations.push({ where: combined.name, kind: 'mesh', posDiffMm: null, angleDiffDeg: null, suggestion: `không đo được đối xứng mesh: ${e.message}` });
      }
    }
  }
  const status = deviations.length === 0 ? 'pass' : 'fail';
  return stepResult(status,
    { maxPosDiffMm: 0, maxAngleDiffDeg: 0 },
    { maxPosDiffMm: sym.maxPosDiffMm, maxAngleDiffDeg: sym.maxAngleDiffDeg },
    'mm/deg', {
      pairs: pairs.length,
      centerBones: center.length,
      unpaired: unpaired.map((u) => ({ name: u.name, reason: u.reason })),
      perBone: sym.perBone,
      mesh: meshResults,
      deviations,
      suggestions: deviations.map((d) => d.suggestion),
      symmetric: sym.symmetric && meshResults.every((m) => m.symmetric !== false),
      note: status === 'pass'
        ? `đối xứng: ${pairs.length} cặp xương, lệch tối đa ${sym.maxPosDiffMm} mm / ${sym.maxAngleDiffDeg}°`
        : `${deviations.length} chỗ lệch đối xứng — xem deviations[].suggestion để sửa bằng mirror`,
    }, r);
}

// ===========================================================================
// BƯỚC 10 — Tạo bản sao dự phòng (snapshot + restore)
// ===========================================================================
/**
 * measureRigDeviation(a, b) — độ lệch lớn nhất giữa 2 rig: vị trí xương
 * (mm, khớp theo tên), xoay pose (độ), đỉnh mesh (mm, khớp theo tên + chỉ số).
 */
export function measureRigDeviation(a, b) {
  const ra = normalizeRigInput(a);
  const rb = normalizeRigInput(b);
  let maxPosDevMm = 0;
  let maxRotDevDeg = 0;
  let maxVertexDevMm = 0;
  const missing = [];
  const mapB = new Map(rb.skeleton.bones.map((x) => [x.name, x]));
  for (const bone of ra.skeleton.bones) {
    const other = mapB.get(bone.name);
    if (!other) { missing.push({ kind: 'bone', name: bone.name }); continue; }
    maxPosDevMm = Math.max(maxPosDevMm, vDist(bone.pos, other.pos) * 1000);
  }
  // Pose: so theo HỢP các key 2 bên; entry thiếu nghĩa là xoay đơn vị [0,0,0].
  const poseNames = new Set([...Object.keys(ra.pose), ...Object.keys(rb.pose)]);
  for (const name of poseNames) {
    const entry = ra.pose[name];
    const other = rb.pose[name];
    const rotA = entry && isVec3(entry.rotDeg) ? entry.rotDeg : [0, 0, 0];
    const rotB = other && isVec3(other.rotDeg) ? other.rotDeg : [0, 0, 0];
    for (let k = 0; k < 3; k++) maxRotDevDeg = Math.max(maxRotDevDeg, Math.abs(wrapDeg(rotA[k] - rotB[k])));
    if (entry && other && isVec3(entry.pos) && isVec3(other.pos)) {
      maxPosDevMm = Math.max(maxPosDevMm, vDist(entry.pos, other.pos) * 1000);
    }
  }
  const meshB = new Map(rb.meshes.map((m) => [m.name, m]));
  for (const mesh of ra.meshes) {
    const other = meshB.get(mesh.name);
    if (!other) { missing.push({ kind: 'mesh', name: mesh.name }); continue; }
    const pa = meshPositions(mesh);
    const pb = meshPositions(other);
    const n = Math.min(pa.length, pb.length);
    for (let i = 0; i < n; i++) maxVertexDevMm = Math.max(maxVertexDevMm, vDist(pa[i], pb[i]) * 1000);
    if (pa.length !== pb.length) missing.push({ kind: 'mesh-vertices', name: mesh.name });
  }
  const maxDevMm = Math.max(maxPosDevMm, maxVertexDevMm);
  return {
    maxPosDevMm: round6(maxPosDevMm),
    maxRotDevDeg: round6(maxRotDevDeg),
    maxVertexDevMm: round6(maxVertexDevMm),
    maxDevMm: round6(maxDevMm),
    missing,
    equal: maxDevMm <= 1e-9 && maxRotDevDeg <= 1e-9 && missing.length === 0,
  };
}

/** countRigSize(rig) => {boneCount, vertexCount, triangleCount}. */
export function countRigSize(rig) {
  const r = normalizeRigInput(rig);
  let vertexCount = 0;
  let triangleCount = 0;
  for (const m of r.meshes) {
    vertexCount += meshPositions(m).length;
    if (Array.isArray(m.indices)) triangleCount += Math.floor(m.indices.length / 3);
  }
  return { boneCount: r.skeleton.bones.length, vertexCount, triangleCount };
}

/**
 * createBackup(rig) — snapshot JSON thuần của rig hiện tại (pose + mesh +
 * weight + skeleton + root). Trả {snapshot, bytes, createdAt, durationMs, ...}.
 */
export function createBackup(rig) {
  const t0 = Date.now();
  const r = normalizeRigInput(rig);
  let json;
  try {
    json = JSON.stringify(r);
  } catch (e) {
    throw new Error(`createBackup: rig không JSON được (snapshot yêu cầu object thuần): ${e.message}`);
  }
  const snapshot = JSON.parse(json);
  const size = countRigSize(r);
  const durationMs = Date.now() - t0;
  return stepResult('pass',
    { bones: 0, vertices: 0 }, { bones: size.boneCount, vertices: size.vertexCount },
    'xương/đỉnh', {
      snapshot,
      bytes: new TextEncoder().encode(json).length,
      jsonLength: json.length,
      createdAt: Date.now(),
      durationMs,
      ...size,
      note: `đã lưu bản sao ${size.boneCount} xương / ${size.vertexCount} đỉnh / ${new TextEncoder().encode(json).length} byte trong ${durationMs} ms`,
    }, r);
}

/**
 * restoreBackup(backup) — khôi phục rig từ snapshot (object snapshot thuần
 * hoặc kết quả createBackup). Đo độ lệch sau khôi phục (phải = 0).
 * backup: snapshot object | {snapshot} | chuỗi JSON.
 */
export function restoreBackup(backup) {
  const snapshot = typeof backup === 'string'
    ? JSON.parse(backup)
    : (backup && backup.snapshot ? backup.snapshot : backup);
  if (!snapshot || typeof snapshot !== 'object' || !snapshot.skeleton) {
    throw new Error('restoreBackup: backup phải là snapshot rig {skeleton, ...} hoặc {snapshot} hoặc chuỗi JSON');
  }
  const restored = normalizeRigInput(deepCopy(snapshot));
  const dev = measureRigDeviation(snapshot, restored);
  return stepResult(dev.equal ? 'pass' : 'fail',
    { maxDevMm: null }, { maxDevMm: dev.maxDevMm },
    'mm', {
      deviation: dev,
      restoredAt: Date.now(),
      note: dev.equal
        ? 'đã khôi phục đúng bản sao (lệch 0 mm / 0°)'
        : `khôi phục lệch ${dev.maxDevMm} mm / ${dev.maxRotDevDeg}° — xem deviation.missing`,
    }, restored);
}

// ===========================================================================
// BƯỚC 11 — Đặt T-Pose hoặc A-Pose
// ===========================================================================
const ARM_CHAINS = Object.freeze({
  L: { shoulder: 'shoulder_L', upperArm: 'upperArm_L', lowerArm: 'lowerArm_L', hand: 'hand_L' },
  R: { shoulder: 'shoulder_R', upperArm: 'upperArm_R', lowerArm: 'lowerArm_R', hand: 'hand_R' },
});

/**
 * measureArmAngle(rig, pose, side) — góc tay (độ) = góc giữa hướng cẳng tay
 * trên (FK chuỗi cha→con, xoay nghỉ là đơn vị) và trục thân đi XUỐNG
 * (hips -> chest đảo ngược). T-pose ~90°, A-pose ~45°.
 */
export function measureArmAngle(rig, pose, side) {
  const r = normalizeRigInput(rig);
  const chain = ARM_CHAINS[side];
  if (!chain) throw new Error(`measureArmAngle: side phải là 'L' hoặc 'R'`);
  const upper = boneByName(r.skeleton, chain.upperArm);
  const lower = boneByName(r.skeleton, chain.lowerArm);
  const hips = boneByName(r.skeleton, 'hips');
  const chest = boneByName(r.skeleton, 'chest');
  if (!upper || !lower) {
    throw new Error(`measureArmAngle: thiếu xương tay ${side} (${chain.upperArm}/${chain.lowerArm})`);
  }
  const restDir = vNorm(vSub(lower.pos, upper.pos));
  if (!restDir) throw new Error(`measureArmAngle: xương ${chain.upperArm} và ${chain.lowerArm} trùng vị trí`);
  // FK: nhân ma trận xoay dọc chuỗi cha -> upperArm (pose.rotDeg, mặc định 0).
  const chainNames = [];
  let cur = upper.name;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    seen.add(cur);
    chainNames.unshift(cur);
    const bone = boneByName(r.skeleton, cur);
    cur = bone ? bone.parent : null;
  }
  let m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (const name of chainNames) {
    const entry = pose?.[name];
    const rot = entry && isVec3(entry.rotDeg) ? entry.rotDeg : [0, 0, 0];
    m = matMul3(m, eulerToMat(rot));
  }
  const dir = vNorm(matVec(m, restDir));
  // Trục thân đi xuống: từ chest về hips (ngược hướng hips->chest).
  let down = [0, -1, 0];
  if (hips && chest) {
    const up = vNorm(vSub(chest.pos, hips.pos));
    if (up) down = vScale(up, -1);
  }
  const cos = Math.min(1, Math.max(-1, dir[0] * down[0] + dir[1] * down[1] + dir[2] * down[2]));
  return { angleDeg: round6((Math.acos(cos) * 180) / Math.PI), dir: dir.map(round6), torsoDown: down.map(round6) };
}

/**
 * setStandardPose(rig, kind='T', opts={toleranceDeg:2}) — chuyển rig về
 * T-Pose (góc tay ~90°) hoặc A-Pose (~45°). Tìm rz cho upperArm bằng quét
 * thô + tinh chỉnh sao cho góc đo được khớp mục tiêu. Trả previousPose để
 * quay lại bằng restorePose(). Tư thế các xương khác giữ nguyên.
 */
export function setStandardPose(rig, kind = 'T', opts = {}) {
  const r = normalizeRigInput(rig);
  const k = String(kind).toUpperCase();
  if (k !== 'T' && k !== 'A') throw new Error(`setStandardPose: kind phải là 'T' hoặc 'A', nhận được '${kind}'`);
  const targetDeg = STANDARD_POSE_ANGLES_DEG[k];
  const toleranceDeg = isNum(opts.toleranceDeg) ? opts.toleranceDeg : 2;
  const previousPose = deepCopy(r.pose);
  const newPose = deepCopy(r.pose);
  const measured = {};
  const failed = [];
  for (const side of ['L', 'R']) {
    const chain = ARM_CHAINS[side];
    const upper = boneByName(r.skeleton, chain.upperArm);
    if (!upper || !boneByName(r.skeleton, chain.lowerArm)) {
      failed.push({ side, reason: `thiếu xương tay ${side} (${chain.upperArm}/${chain.lowerArm})` });
      continue;
    }
    // Zero các xoay tay, chỉ tìm rz của upperArm.
    for (const name of [chain.shoulder, chain.lowerArm, chain.hand]) {
      if (boneByName(r.skeleton, name)) newPose[name] = { ...(newPose[name] ?? {}), rotDeg: [0, 0, 0] };
    }
    // Hướng ngang của tay lúc nghỉ (để loại nghiệm tay chéo qua thân:
    // rz=±180 cũng cho góc 90° nhưng tay chỉ ngược vào trong).
    const lowerBone = boneByName(r.skeleton, chain.lowerArm);
    const restDir = vNorm(vSub(lowerBone.pos, upper.pos));
    const outward = restDir ? vNorm([restDir[0], 0, restDir[2]]) : null;
    // Quét thô rz -180..180 (bước 2°) rồi tinh chỉnh quanh điểm tốt nhất.
    // Chỉ nhận nghiệm tay vẫn hướng ra ngoài (dir . outward > 0); hòa thì
    // chọn |rz| nhỏ nhất (vd T-pose: rz=0 chứ không phải ±180).
    let bestRz = 0;
    let bestErr = Infinity;
    for (let rz = -180; rz <= 180; rz += 2) {
      newPose[chain.upperArm] = { ...(newPose[chain.upperArm] ?? {}), rotDeg: [0, 0, rz] };
      const m = measureArmAngle(r, newPose, side);
      if (outward && (m.dir[0] * outward[0] + m.dir[1] * outward[1] + m.dir[2] * outward[2]) <= 0.01) continue;
      const err = Math.abs(m.angleDeg - targetDeg);
      if (err < bestErr - 1e-9 || (Math.abs(err - bestErr) <= 1e-9 && Math.abs(rz) < Math.abs(bestRz))) {
        bestErr = err;
        bestRz = rz;
      }
    }
    let lo = bestRz - 2;
    let hi = bestRz + 2;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      newPose[chain.upperArm] = { ...(newPose[chain.upperArm] ?? {}), rotDeg: [0, 0, mid] };
      const a = measureArmAngle(r, newPose, side).angleDeg;
      if (Math.abs(a - targetDeg) < 0.01) break;
      // Góc tay đơn điệu theo rz trong nhánh tay hướng ra ngoài, nhưng
      // CHIỀU ngược nhau 2 bên: nhánh L (bestRz >= 0) góc giảm khi rz tăng,
      // nhánh R (bestRz < 0) góc tăng khi rz tăng.
      if (a > targetDeg) { if (bestRz >= 0) lo = mid; else hi = mid; }
      else { if (bestRz >= 0) hi = mid; else lo = mid; }
    }
    const finalRz = round6((lo + hi) / 2);
    newPose[chain.upperArm] = { ...(newPose[chain.upperArm] ?? {}), rotDeg: [0, 0, finalRz] };
    const m = measureArmAngle(r, newPose, side);
    measured[side] = { angleDeg: m.angleDeg, upperArmRzDeg: finalRz };
    if (Math.abs(m.angleDeg - targetDeg) > toleranceDeg) {
      failed.push({ side, reason: `góc tay ${side} đạt ${m.angleDeg}°, lệch mục tiêu ${targetDeg}° quá ±${toleranceDeg}°` });
    }
  }
  r.pose = newPose;
  const status = failed.length === 0 ? 'pass' : 'fail';
  return stepResult(status,
    { kind: null, angleDeg: null }, { kind: k, angleDeg: measured },
    'deg', {
      previousPose,
      targetDeg,
      toleranceDeg,
      measured,
      failed,
      note: status === 'pass'
        ? `đã đặt ${k}-Pose: góc tay trái ${measured.L?.angleDeg}°, phải ${measured.R?.angleDeg}° (mục tiêu ${targetDeg}° ±${toleranceDeg}°)`
        : `${failed.length} tay không đặt được đúng góc — xem failed[].reason`,
    }, r);
}

/**
 * restorePose(rig, previousPose) — trả rig về pose trước đó (vd pose trước
 * khi đặt T/A-Pose). So pose sau khôi phục với previousPose phải khớp 0°.
 */
export function restorePose(rig, previousPose) {
  const r = normalizeRigInput(rig);
  if (!previousPose || typeof previousPose !== 'object' || Array.isArray(previousPose)) {
    throw new Error('restorePose: previousPose phải là object pose {bone: {rotDeg,...}}');
  }
  const before = deepCopy(r.pose);
  r.pose = deepCopy(previousPose);
  // Kiểm đúng: pose sau khôi phục phải bằng previousPose từng số.
  let maxDiffDeg = 0;
  for (const [name, entry] of Object.entries(previousPose)) {
    const got = r.pose[name];
    if (!got) { maxDiffDeg = Infinity; break; }
    if (isVec3(entry.rotDeg) && isVec3(got.rotDeg)) {
      for (let i = 0; i < 3; i++) maxDiffDeg = Math.max(maxDiffDeg, Math.abs(wrapDeg(entry.rotDeg[i] - got.rotDeg[i])));
    }
  }
  return stepResult(maxDiffDeg <= 1e-9 ? 'pass' : 'fail',
    { bones: Object.keys(before).length }, { bones: Object.keys(r.pose).length },
    'deg', {
      maxDiffDeg: round6(maxDiffDeg),
      note: maxDiffDeg <= 1e-9 ? 'đã quay lại đúng pose trước đó (lệch 0°)' : `pose sau khôi phục lệch ${round6(maxDiffDeg)}°`,
    }, r);
}

// ===========================================================================
// BƯỚC 12 — Lưu phiên bản Character_Prepared + chạy hết 12 bước
// ===========================================================================
/**
 * saveCharacterPrepared(rig, stepResults, opts={name}) — gói toàn bộ kết quả
 * chuẩn bị thành phiên bản tên "Character_Prepared" (object thuần, JSON
 * được, để project lưu được qua module 38). stepResults: mảng kết quả
 * 11 bước trước (mỗi phần tử {id?, name?, status, before, after, unit,
 * details?}). Không nhận rig có function/vòng tham chiếu (JSON lỗi -> throw).
 */
export function saveCharacterPrepared(rig, stepResults, opts = {}) {
  const r = normalizeRigInput(rig);
  if (!Array.isArray(stepResults)) {
    throw new Error('saveCharacterPrepared: stepResults phải là mảng kết quả các bước 1-11');
  }
  const steps = stepResults.map((s, i) => ({
    id: s.id ?? CHARACTER_PREPARED_STEPS[i]?.id ?? `step-${i + 1}`,
    name: s.name ?? CHARACTER_PREPARED_STEPS[i]?.name ?? `Bước ${i + 1}`,
    status: s.status ?? 'skipped',
    before: s.before ?? null,
    after: s.after ?? null,
    unit: s.unit ?? null,
    details: s.details ?? {},
  }));
  const summary = {
    total: steps.length,
    pass: steps.filter((s) => s.status === 'pass').length,
    fail: steps.filter((s) => s.status === 'fail').length,
    skipped: steps.filter((s) => s.status === 'skipped').length,
  };
  const version = {
    version: CHARACTER_PREPARED_VERSION,
    name: typeof opts.name === 'string' && opts.name ? opts.name : CHARACTER_PREPARED_VERSION,
    createdAt: Date.now(),
    summary,
    steps,
    rig: deepCopy(r),
    measurements: {
      heightM: measureRigHeightM(r),
      ...countRigSize(r),
    },
  };
  let json;
  try {
    json = JSON.stringify(version);
  } catch (e) {
    throw new Error(`saveCharacterPrepared: phiên bản không JSON được: ${e.message}`);
  }
  JSON.parse(json);
  return stepResult(summary.fail === 0 ? 'pass' : 'fail',
    { steps: 0 }, { steps: steps.length },
    'bước', {
      version: deepCopy(version),
      bytes: new TextEncoder().encode(json).length,
      summary,
      note: `đã lưu phiên bản '${version.name}': ${summary.pass}/${summary.total} bước pass, ${summary.fail} fail, ${summary.skipped} skipped (${new TextEncoder().encode(json).length} byte)`,
    }, r);
}

/**
 * attachCharacterPreparedToProject(project, version) — gắn phiên bản đã lưu
 * vào project.assets.characters (đúng hình dạng module 38: project có
 * {id, name, assets:{characters:[]}, history:[]}). Trả project copy mới.
 */
export function attachCharacterPreparedToProject(project, version) {
  if (!project || typeof project !== 'object' || !project.assets || !Array.isArray(project.assets.characters)) {
    throw new Error('attachCharacterPreparedToProject: project cần assets.characters[] (xem module 38 createProject)');
  }
  const v = version && version.version ? version : (version?.details?.version ?? null);
  if (!v || v.version !== CHARACTER_PREPARED_VERSION) {
    throw new Error(`attachCharacterPreparedToProject: version phải là phiên bản '${CHARACTER_PREPARED_VERSION}'`);
  }
  const out = deepCopy(project);
  out.assets.characters.push({
    id: `char-prepared-${Date.now()}`,
    name: v.name,
    version: v.version,
    createdAt: v.createdAt,
    summary: v.summary,
    data: v,
  });
  out.updatedAt = Date.now();
  return out;
}

// --- Chạy hết 12 bước ---------------------------------------------------------

const RUN_ALL_DEFS = [
  { id: 'root-position', run: (rig, o) => setRootPosition(rig, { target: o.rootTarget }) },
  { id: 'ground-feet', run: (rig, o) => groundFeet(rig, { groundY: o.groundY, toleranceMm: o.toleranceMm }) },
  { id: 'normalize-scale', run: (rig, o) => normalizeScale(rig, { targetHeightM: o.targetHeightM }) },
  { id: 'apply-rotation', run: (rig) => applyRotation(rig) },
  { id: 'apply-scale', run: (rig) => applyScale(rig) },
  { id: 'normalize-names', run: (rig, o) => normalizeNames(rig, { prefix: o.prefix ?? '' }) },
  { id: 'split-mesh', run: (rig) => splitMeshByParts(rig) },
  // Bước 8 đặc biệt: cần rig trước bước 6 — runAll truyền qua opts._preSplitRig.
  { id: 'verify-part-positions', run: (rig, o) => verifyPartPositions(o._preSplitRig, rig, { toleranceMm: o.toleranceMm }) },
  { id: 'check-symmetry', run: (rig, o) => checkSymmetry(rig, { toleranceMm: o.toleranceMm, toleranceDeg: o.toleranceDeg }) },
  { id: 'backup', run: (rig) => createBackup(rig) },
  { id: 'standard-pose', run: (rig, o) => setStandardPose(rig, o.poseKind ?? 'T', { toleranceDeg: o.poseToleranceDeg }) },
  // Bước 12 đặc biệt: cần danh sách kết quả 11 bước trước — runAll tự gọi riêng.
  { id: 'save-version', run: null },
];

/**
 * runAllPreparedSteps(rig, opts={}) — chạy tuần tự 12 bước, báo tiến trình
 * từng bước (% + tên bước) qua opts.onProgress({stepIndex, stepId, name,
 * percent, status}). Dừng ở bước lỗi đầu tiên (trừ khi
 * opts.continueOnFail=true), trả rõ bước nào lỗi + lý do.
 * opts: {targetHeightM=1.8, poseKind='T', groundY=0, prefix='', rootTarget=[0,0,0],
 *        toleranceMm=1, toleranceDeg=0.5, poseToleranceDeg=2, onProgress, continueOnFail=false}
 */
export function runAllPreparedSteps(rig, opts = {}) {
  const total = 12;
  const steps = [];
  let current = normalizeRigInput(rig);
  let failedStep = null;
  let backupResult = null;
  const onProgress = typeof opts.onProgress === 'function' ? opts.onProgress : null;
  const report = (i, id, name, status) => {
    if (onProgress) {
      onProgress({
        stepIndex: i + 1, stepId: id, name,
        percent: Math.round(((i + 1) / total) * 100), status,
      });
    }
  };
  for (let i = 0; i < total; i++) {
    const def = RUN_ALL_DEFS[i];
    const meta = CHARACTER_PREPARED_STEPS[i];
    // Chụp rig trước bước 6 để bước 8 so sánh vị trí bộ phận.
    if (def.id === 'normalize-names') opts = { ...opts, _preSplitRig: deepCopy(current) };
    let result;
    try {
      if (def.id === 'save-version') {
        result = saveCharacterPrepared(current, steps, { name: opts.versionName });
        result = { ...result, id: def.id, name: meta.name };
        steps.push(result);
        report(i, def.id, meta.name, result.status);
        if (result.status === 'fail') {
          if (failedStep === null) {
            failedStep = { id: def.id, name: meta.name, reason: result.details?.note ?? 'bước lưu phiên bản fail' };
          }
          if (!opts.continueOnFail) break;
        }
        continue;
      }
      const raw = def.run(current, opts);
      result = { ...raw, id: def.id, name: meta.name };
      current = raw.rig;
      if (def.id === 'backup') backupResult = raw;
    } catch (e) {
      result = {
        id: def.id, name: meta.name, status: 'fail',
        before: null, after: null, unit: null,
        details: { error: e.message },
        rig: current,
      };
    }
    steps.push(result);
    report(i, def.id, meta.name, result.status);
    if (result.status === 'fail') {
      if (failedStep === null) {
        failedStep = {
          id: def.id,
          name: meta.name,
          reason: result.details?.error
            ?? result.details?.note
            ?? (result.details?.failed?.[0]?.reason ?? `bước '${meta.name}' fail`),
        };
      }
      if (!opts.continueOnFail) break;
    }
  }
  const done = steps.length;
  const versionStep = steps.find((s) => s.id === 'save-version');
  return {
    ok: failedStep === null && done === total,
    done,
    total,
    percent: Math.round((done / total) * 100),
    steps,
    failedStep,
    rig: current,
    backup: backupResult,
    version: versionStep?.details?.version ?? null,
  };
}
