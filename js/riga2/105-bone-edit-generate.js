// 105-bone-edit-generate.js — RIGA 2.4 CUA SO "Bone Edit & Generate / Sua & tao xuong"
//   (vuot ngoai 2.060 muc — FEATURE_MAP 2.060 giu nguyen, integrator noi tab RIGA 2.3 sau)
// Lam gi: 15 muc, moi muc la 1 ham logic THUAN tren skeleton {bones:[...]}
//   (pos = vi tri DAU xuong TUYET DOI, Y len, don vi met, roll do — quy uoc
//   module 27). Moi thao tac tra {status, skeleton (ban copy moi), beforeSkeleton,
//   before, after, unit, details, errors} + co ham undo tuong ung (tra skeleton
//   ve trang thai truoc thao tac) + stack undo qua session.
//   1. Disconnect Bone — ngat noi (connected=false), giu nguyen vi tri the gioi.
//   2. Parent Bone — dat cha (chon tu danh sach), chan vong lap.
//   3. Unparent Bone — bo cha, giu nguyen vi tri the gioi.
//   4. Edit Bone — doi ten + head/tail + length + roll trong 1 lan goi.
//   5. Move Bone — di chuyen (nhap toa do), con di theo.
//   6. Rotate Bone — xoay (nhap goc tung truc), con xoay theo quanh head.
//   7. Scale Bone — scale (nhap ti le tung truc), length theo ti le Y.
//   8. Align Bone — can thang theo cha / truc / khop con (goc lech ve 0).
//   9. Roll Bone — chinh roll, tra truc xoay (= huong xuong).
//   10. Orient Bone — chinh huong theo truc X/Y/Z.
//   11. Generate Chain — tao chuoi xuong (so dot + do dai moi dot + huong).
//   12. Generate Spine — tao cot song (so dot song, tu hong toi co).
//   13. Generate Arm — tao tay (trai/phai/ca 2: vai/khuyu/co tay/ban tay/ngon).
//   14. Generate Leg — tao chan (trai/phai/ca 2: hong/goi/co chan/ban chan/ngon).
//   15. Generate Finger — tao ngon tay (chon tay + ngon nao + so dot).
//   + undoLastBoneEdit (stack undo qua session) + runAllBoneEditGenerate
//     (chay het 15 muc tuan tu, bang trang thai + tien trinh).
// Dung lai (import, chi doc / goi, KHONG sua): module 27 (normalizeSkeleton,
//   createBone, addBoneChain, renameBone, setBoneHead/Tail/Length/Roll/
//   Orientation), module 95 (setBoneParentStep, findParentCycle,
//   setBoneConnectedStep, connectedGapMm, setBoneHeadStep, setBoneTailStep,
//   adjustBoneLengthStep, adjustBoneRollStep). FINGER_DEFS sao so lieu tu
//   module 102 (thumb/index/middle/ring/pinky, do dai o chieu cao 1,7 m).
// Gioi han (noi truoc, khong giau):
//   - Vi tri xuong trong mo hinh nay la TUYET DOI (pos = vi tri the gioi):
//     disconnect/parent/unparent giu nguyen pos nen "sai so vi tri the gioi
//     = 0 mm" la he qua truc tiep cua mo hinh, khong phai do chuyen doi
//     local<->world — test do that pos truoc/sau de chung minh.
//   - Rotate: Euler XYZ (do), ma tran R = Rz*Ry*Rx (ap Rx truoc, Rz sau);
//     xoay huong xuong + toan bo cay con quanh head. Scale: ti le tuyet doi
//     [sx,sy,sz] (dat moi, khong cong don); lengthM nhan ti le Y (truc doc
//     xuong = local Y); cay con scale theo tung truc the gioi quanh head.
//   - Align/Orient: xoay cay con quanh head bang Rodrigues de huong xuong
//     trung huong dich; roll sau Orient dat theo quy uoc 27 (atan2(dir.x,
//     dir.y)). Xuong khong co con va khong co cha thi huong mac dinh +Y.
//   - Generate Arm/Leg/Finger: vi tri dat theo ti le chieu cao (mac dinh
//     1,7 m) — KHONG do tu mesh (do mesh thuoc module 07/102); ngon tay
//     trong Generate Arm dat theo huong cang tay (uoc luong, nhu 102).
//   - KHONG DOM, KHONG three, KHONG fetch/localStorage, KHONG mutate input
//     (moi op tra ban copy moi; test kiem chung).

import {
  normalizeSkeleton,
  createBone,
  addBoneChain,
  renameBone,
  setBoneHead,
  setBoneTail,
  setBoneLength,
  setBoneRoll,
  setBoneOrientation,
} from './27-bone-factory.js';
import {
  setBoneParentStep,
  findParentCycle,
  setBoneConnectedStep,
  connectedGapMm,
  setBoneHeadStep,
  adjustBoneRollStep,
} from './95-bone-setup.js';

// --- Cau truc cua so (du lieu cho integrator, khong DOM) --------------------
export const BONE_EDIT_GENERATE_WINDOW = Object.freeze({
  id: 'bone-edit-generate',
  title: 'Bone Edit & Generate / Sửa & tạo xương',
  tab: 'RIGA 2.3',
  items: 15,
  sections: Object.freeze([
    {
      id: 'edit', title: 'Bone Edit / Sửa xương',
      method: 'Thao tac thuan tren skeleton (27/95); truoc/sau do that, undo = snapshot truoc thao tac',
      items: Object.freeze(['disconnect', 'parent', 'unparent', 'edit', 'move', 'rotate', 'scale', 'align', 'roll', 'orient']),
    },
    {
      id: 'generate', title: 'Bone Generate / Tạo xương',
      method: 'Tao xuong moi bang 27 createBone/addBoneChain; vi tri theo ti le chieu cao (mac dinh 1,7 m)',
      items: Object.freeze(['chain', 'spine', 'arm', 'leg', 'finger']),
    },
  ]),
});

export const BONE_EDIT_GENERATE_ITEMS = Object.freeze([
  Object.freeze({ num: 1, id: 'disconnect', name: 'Disconnect Bone' }),
  Object.freeze({ num: 2, id: 'parent', name: 'Parent Bone' }),
  Object.freeze({ num: 3, id: 'unparent', name: 'Unparent Bone' }),
  Object.freeze({ num: 4, id: 'edit', name: 'Edit Bone' }),
  Object.freeze({ num: 5, id: 'move', name: 'Move Bone' }),
  Object.freeze({ num: 6, id: 'rotate', name: 'Rotate Bone' }),
  Object.freeze({ num: 7, id: 'scale', name: 'Scale Bone' }),
  Object.freeze({ num: 8, id: 'align', name: 'Align Bone' }),
  Object.freeze({ num: 9, id: 'roll', name: 'Roll Bone' }),
  Object.freeze({ num: 10, id: 'orient', name: 'Orient Bone' }),
  Object.freeze({ num: 11, id: 'chain', name: 'Generate Chain' }),
  Object.freeze({ num: 12, id: 'spine', name: 'Generate Spine' }),
  Object.freeze({ num: 13, id: 'arm', name: 'Generate Arm' }),
  Object.freeze({ num: 14, id: 'leg', name: 'Generate Leg' }),
  Object.freeze({ num: 15, id: 'finger', name: 'Generate Finger' }),
]);

// Ngon tay: do dai (m) o chieu cao 1,7 m + do lech ngang (m) — sao tu 102.
export const FINGER_DEFS_105 = Object.freeze([
  Object.freeze({ key: 'thumb', spread: 0.035, length: 0.05 }),
  Object.freeze({ key: 'index', spread: 0.018, length: 0.08 }),
  Object.freeze({ key: 'middle', spread: 0, length: 0.09 }),
  Object.freeze({ key: 'ring', spread: -0.018, length: 0.085 }),
  Object.freeze({ key: 'pinky', spread: -0.035, length: 0.065 }),
]);
export const FINGER_KEYS_105 = Object.freeze(FINGER_DEFS_105.map((f) => f.key));

// --- Tien ich thuan ---------------------------------------------------------
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function round3(n) { const r = Math.round(n * 1000) / 1000; return r === 0 ? 0 : r; }
function roundVec(v) { return v.map(round6); }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) {
  const l = vLen(a);
  return l < 1e-12 ? null : [a[0] / l, a[1] / l, a[2] / l];
}
function vDist(a, b) { return vLen(vSub(a, b)); }
function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
/** Goc giua 2 vector (do, 0–180). */
export function angleBetweenDeg(a, b) {
  const na = vNorm(a);
  const nb = vNorm(b);
  if (!na || !nb) return null;
  return (Math.acos(clamp(vDot(na, nb), -1, 1)) * 180) / Math.PI;
}
function matMul(A, B) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
    }
  }
  return out;
}
function matVec(R, v) {
  return [
    R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2],
    R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2],
    R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2],
  ];
}
/** Ma tran xoay Euler XYZ (do): R = Rz*Ry*Rx (ap Rx truoc, Rz sau). */
function eulerMatrixDeg(eulerDeg) {
  const [x, y, z] = eulerDeg.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(x); const sx = Math.sin(x);
  const cy = Math.cos(y); const sy = Math.sin(y);
  const cz = Math.cos(z); const sz = Math.sin(z);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(Rz, matMul(Ry, Rx));
}
/** Ma tran xoay quanh truc don vi k mot goc (do) — cong thuc Rodrigues. */
function axisAngleMatrix(axis, angleDeg) {
  const [x, y, z] = axis;
  const t = (angleDeg * Math.PI) / 180;
  const c = Math.cos(t); const s = Math.sin(t);
  const C = 1 - c;
  return [
    [c + x * x * C, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, c + z * z * C],
  ];
}
/** Ma tran xoay dua vector cur ve target (goc nho nhat; 180 do thi chon truc phu). */
function rotationToAlign(cur, target) {
  const c = vNorm(cur);
  const t = vNorm(target);
  const dot = clamp(vDot(c, t), -1, 1);
  const angleDeg = (Math.acos(dot) * 180) / Math.PI;
  if (angleDeg < 1e-9) return { matrix: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], angleDeg: 0, axis: [0, 0, 1] };
  let axis = vCross(c, t);
  if (vLen(axis) < 1e-9) {
    // Nguoc nhau 180 do: chon truc bat ky vuong goc voi cur.
    axis = vCross(c, [0, 0, 1]);
    if (vLen(axis) < 1e-9) axis = vCross(c, [1, 0, 0]);
  }
  axis = vNorm(axis);
  return { matrix: axisAngleMatrix(axis, angleDeg), angleDeg, axis };
}

function boneMap(skel) { return new Map(skel.bones.map((b) => [b.name, b])); }
function childrenOf(skel, name) { return skel.bones.filter((b) => b.parent === name); }
function subtreeNames(skel, name) {
  const out = [];
  const walk = (n) => { for (const c of childrenOf(skel, n)) { out.push(c.name); walk(c.name); } };
  walk(name);
  return out;
}
/** Huong xuong (quy uoc 27): toi con dau tien; neu khong co con thi tu cha
 *  toi xuong; neu khong co ca hai thi [0,1,0]. */
export function boneDirectionVec(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`boneDirectionVec: không có xương '${boneName}'`);
  const kids = childrenOf(skel, boneName);
  if (kids.length > 0) {
    const d = vNorm(vSub(kids[0].pos, bone.pos));
    if (d) return d;
  }
  if (bone.parent) {
    const p = boneMap(skel).get(bone.parent);
    if (p) {
      const d = vNorm(vSub(bone.pos, p.pos));
      if (d) return d;
    }
  }
  return [0, 1, 0];
}
/** Vi tri tail xuong (m). */
export function boneTailPos(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`boneTailPos: không có xương '${boneName}'`);
  const dir = boneDirectionVec(skel, boneName);
  return vAdd(bone.pos, vScale(dir, bone.lengthM ?? 0));
}
/** Vi tri the gioi cua head xuong (mm) — pos trong mo hinh nay la tuyet doi. */
export function boneWorldPosMm(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`boneWorldPosMm: không có xương '${boneName}'`);
  return bone.pos.map((v) => round3(v * 1000));
}
function boneSnapshot(skel, name) {
  const bone = boneMap(skel).get(name);
  if (!bone) throw new Error(`không có xương '${name}'`);
  return {
    bone: name,
    name,
    parent: bone.parent ?? null,
    connected: !!bone.connected,
    head: roundVec([...bone.pos]),
    tail: roundVec(boneTailPos(skel, name)),
    lengthMm: round3((bone.lengthM ?? 0) * 1000),
    rollDeg: round6(isNum(bone.rollDeg) ? bone.rollDeg : 0),
    rotationDeg: (bone.rotationDeg ?? [0, 0, 0]).map(round6),
    scale: (bone.scale ?? [1, 1, 1]).map(round6),
    direction: roundVec(boneDirectionVec(skel, name)),
    worldPosMm: boneWorldPosMm(skel, name),
    gapMm: connectedGapMm(skel, name),
  };
}
function requireBone(skel, name, fn) {
  const b = boneMap(skel).get(name);
  if (!b) throw new Error(`${fn}: không có xương '${name}'`);
  return b;
}

/** Ket qua chuan moi thao tac. */
function okResult(skeleton, beforeSkeleton, before, after, unit, details) {
  return { status: 'pass', skeleton, beforeSkeleton, before, after, unit, details, errors: [] };
}
function failResult(input, beforeSkeleton, before, unit, details, message) {
  let copy = null;
  try { copy = normalizeSkeleton(input).skeleton; } catch { copy = beforeSkeleton ? deepCopy(beforeSkeleton) : null; }
  return {
    status: 'fail', skeleton: copy,
    beforeSkeleton: beforeSkeleton ? deepCopy(beforeSkeleton) : copy,
    before, after: null, unit, details, errors: [message],
  };
}
/** Xoay toan bo cay con cua bone quanh head theo ma tran R (bone goc giu head). */
function rotateSubtree(skel, name, R) {
  const head = [...boneMap(skel).get(name).pos];
  for (const sub of subtreeNames(skel, name)) {
    const b = boneMap(skel).get(sub);
    b.pos = vAdd(head, matVec(R, vSub(b.pos, head)));
  }
}

// ===========================================================================
// 1-3. DISCONNECT / PARENT / UNPARENT
// ===========================================================================

/**
 * 1. disconnectBoneEdit(skeleton, name) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Ngat noi xuong voi cha (connected=false, module 95 setBoneConnectedStep),
 * GIU NGUYEN vi tri the gioi: parent giu nguyen, pos khong doi.
 * before/after = {bone, parent, connected, worldPosMm, gapMm};
 * details.worldPosErrorMm = |pos sau - pos truoc| (phai = 0).
 */
export function disconnectBoneEdit(skeleton, name) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = requireBone(skel0, name, 'disconnectBoneEdit');
    before = boneSnapshot(skel0, name);
    const r = setBoneConnectedStep(skel0, name, false);
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'setBoneConnectedStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    const errMm = round3(vDist(before.head, after.head) * 1000);
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      bone: name, action: 'disconnect', connectedBefore: before.connected, connectedAfter: after.connected,
      gapMmBefore: before.gapMm, gapMmAfter: after.gapMm,
      worldPosErrorMm: errMm,
      note: errMm === 0 ? 'vị trí thế giới giữ nguyên (sai số 0 mm)' : `VỊ TRÍ ĐỔI ${errMm} mm — kiểm lại`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'mm', { bone: name ?? null, action: 'disconnect' }, e.message);
  }
}

/**
 * 2. parentBoneEdit(skeleton, name, newParent) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Dat xuong cha cho xuong da chon (module 95 setBoneParentStep): cha chon tu
 * danh sach (ten xuong co san) hoac null (= dua ve root). KIEM VONG LAP:
 * newParent nam trong cay con cua name (ke ca chinh name) thi FAIL + bao
 * ro chuoi vong, skeleton giu nguyen. Vi tri the gioi truoc/sau = khong doi.
 */
export function parentBoneEdit(skeleton, name, newParent) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'parentBoneEdit');
    before = boneSnapshot(skel0, name);
    if (newParent !== null && newParent !== undefined && !boneMap(skel0).has(newParent)) {
      throw new Error(`parentBoneEdit: không có xương cha '${newParent}' trong skeleton`);
    }
    const cycle = findParentCycle(skel0, name, newParent ?? null);
    if (cycle) {
      throw new Error(`parentBoneEdit: đặt parent '${newParent}' cho '${name}' tạo vòng lặp: ${cycle.join(' -> ')}`);
    }
    const r = setBoneParentStep(skel0, name, newParent ?? null);
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'setBoneParentStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    const errMm = round3(vDist(before.head, after.head) * 1000);
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      bone: name, action: 'parent', oldParent: before.parent, newParent: newParent ?? null,
      worldPosErrorMm: errMm, cycle: null,
      note: errMm === 0 ? 'vị trí thế giới giữ nguyên (sai số 0 mm)' : `VỊ TRÍ ĐỔI ${errMm} mm — kiểm lại`,
    });
  } catch (e) {
    const cycle = (() => { try { return findParentCycle(skel0, name, newParent ?? null); } catch { return null; } })();
    return failResult(skeleton, skel0, before, 'mm',
      { bone: name ?? null, action: 'parent', oldParent: before?.parent ?? null, newParent: newParent ?? null, cycle },
      e.message);
  }
}

/**
 * 3. unparentBoneEdit(skeleton, name) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Bo cha cua xuong da chon (parent=null), GIU NGUYEN vi tri the gioi.
 * before/after = snapshot xuong; details.worldPosErrorMm phai = 0.
 */
export function unparentBoneEdit(skeleton, name) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'unparentBoneEdit');
    before = boneSnapshot(skel0, name);
    if (before.parent === null) {
      return okResult(skel0, skel0, before, before, 'mm', {
        bone: name, action: 'unparent', oldParent: null, newParent: null,
        worldPosErrorMm: 0, note: 'xương đã không có cha — không đổi gì',
      });
    }
    const r = setBoneParentStep(skel0, name, null);
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'setBoneParentStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    const errMm = round3(vDist(before.head, after.head) * 1000);
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      bone: name, action: 'unparent', oldParent: before.parent, newParent: null,
      worldPosErrorMm: errMm,
      note: errMm === 0 ? 'vị trí thế giới giữ nguyên (sai số 0 mm)' : `VỊ TRÍ ĐỔI ${errMm} mm — kiểm lại`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'mm', { bone: name ?? null, action: 'unparent' }, e.message);
  }
}

// ===========================================================================
// 4-7. EDIT / MOVE / ROTATE / SCALE
// ===========================================================================

/**
 * 4. editBone(skeleton, name, edits) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mixed', details, errors}
 * Mo chinh xuong da chon: doi ten + head/tail + length + roll trong 1 lan goi.
 * edits: {newName?, head? [x,y,z] m, tail? [x,y,z] m, lengthMm?, rollDeg?}.
 * Thu tu ap dung: rename -> head (con di theo) -> tail (doi length theo)
 * -> length (chi khi KHONG cho tail) -> roll. Cho ca tail + lengthMm thi
 * tail thang, lengthMm bi bo qua + ghi warning. before/after = snapshot day
 * du {name, head, tail, lengthMm, rollDeg}. Nut luu = goi ham nay; nut hoan
 * tac = undoBoneEdit(ket qua).
 */
export function editBone(skeleton, name, edits = {}) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'editBone');
    if (!edits || typeof edits !== 'object' || Array.isArray(edits)) {
      throw new Error('editBone: edits phải là object {newName?, head?, tail?, lengthMm?, rollDeg?}');
    }
    before = boneSnapshot(skel0, name);
    const warnings = [];
    const changed = [];
    let work = skel0;
    let curName = name;
    // 1. Rename.
    if (edits.newName !== undefined && edits.newName !== name) {
      if (typeof edits.newName !== 'string' || edits.newName === '') {
        throw new Error('editBone: newName phải là chuỗi không rỗng');
      }
      const r = renameBone(work, curName, edits.newName);
      if (!r.ok) throw new Error(r.errors?.[0] ?? 'renameBone thất bại');
      work = r.skeleton;
      changed.push(`tên ${name} → ${edits.newName}`);
      curName = edits.newName;
    }
    // 2. Head (con di theo).
    if (edits.head !== undefined) {
      if (!isVec3(edits.head)) throw new Error('editBone: head phải là [x, y, z] hữu hạn (m)');
      const r = setBoneHead(work, curName, edits.head, { moveSubtree: true });
      if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneHead thất bại');
      work = r.skeleton;
      changed.push(`head → [${edits.head.map(round3).join(', ')}]`);
    }
    // 3. Tail (doi length theo) — thang neu co ca lengthMm.
    if (edits.tail !== undefined) {
      if (!isVec3(edits.tail)) throw new Error('editBone: tail phải là [x, y, z] hữu hạn (m)');
      if (edits.lengthMm !== undefined) {
        warnings.push('lengthMm bị bỏ qua: tail đã xác định độ dài');
      }
      const r = setBoneTail(work, curName, edits.tail);
      if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneTail thất bại');
      work = r.skeleton;
      changed.push(`tail → [${edits.tail.map(round3).join(', ')}]`);
    } else if (edits.lengthMm !== undefined) {
      // 4. Length (chi khi khong cho tail).
      if (!isNum(edits.lengthMm) || edits.lengthMm <= 0) {
        throw new Error(`editBone: lengthMm phải > 0, nhận được ${String(edits.lengthMm)}`);
      }
      const r = setBoneLength(work, curName, edits.lengthMm / 1000, { shiftSubtree: true });
      if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneLength thất bại');
      work = r.skeleton;
      changed.push(`length → ${edits.lengthMm} mm`);
    }
    // 5. Roll.
    if (edits.rollDeg !== undefined) {
      if (!isNum(edits.rollDeg)) throw new Error('editBone: rollDeg phải là số');
      const r = setBoneRoll(work, curName, edits.rollDeg);
      if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneRoll thất bại');
      work = r.skeleton;
      changed.push(`roll → ${wrapDeg(edits.rollDeg)}°`);
    }
    const after = boneSnapshot(work, curName);
    return okResult(work, skel0, before, after, 'mixed', {
      bone: curName, renamedFrom: curName !== name ? name : null, changed, warnings,
      note: changed.length === 0 ? 'không có trường nào đổi' : `đã đổi: ${changed.join('; ')}`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'mixed', { bone: name ?? null, action: 'edit' }, e.message);
  }
}

/**
 * 5. moveBone(skeleton, name, newPos) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Di chuyen xuong da chon: nhap toa do head moi [x,y,z] (m); xuong con di
 * theo cung delta (module 95 setBoneHeadStep, moveSubtree=true).
 * before/after = snapshot; details.deltaMm + childrenMoved (ten + delta).
 */
export function moveBone(skeleton, name, newPos) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'moveBone');
    if (!isVec3(newPos)) throw new Error('moveBone: newPos phải là [x, y, z] hữu hạn (m)');
    before = boneSnapshot(skel0, name);
    const subsBefore = subtreeNames(skel0, name).map((n) => ({ name: n, head: [...boneMap(skel0).get(n).pos] }));
    const r = setBoneHeadStep(skel0, name, newPos, { moveSubtree: true });
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'setBoneHeadStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    const deltaMm = round3(vDist(before.head, after.head) * 1000);
    const childrenMoved = subsBefore.map((s) => {
      const b1 = boneMap(r.skeleton).get(s.name);
      return { name: s.name, deltaMm: round3(vDist(s.head, b1.pos) * 1000) };
    });
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      bone: name, deltaMm, deltaVecM: roundVec(vSub(after.head, before.head)),
      childrenMoved, childrenCount: childrenMoved.length,
      note: `dời ${deltaMm} mm; ${childrenMoved.length} xương con đi theo cùng delta`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'mm', { bone: name ?? null, action: 'move' }, e.message);
  }
}

/**
 * 6. rotateBone(skeleton, name, eulerDeg=[x,y,z]) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'deg', details, errors}
 * Xoay xuong da chon: nhap goc tung truc (do). Ma tran R = Rz*Ry*Rx; huong
 * xuong + toan bo cay con xoay quanh head. Luu rotationDeg (cong don, wrap
 * (-180,180]). before/after = {rotationDeg, direction}.
 */
export function rotateBone(skeleton, name, eulerDeg = [0, 0, 0]) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = requireBone(skel0, name, 'rotateBone');
    if (!isVec3(eulerDeg)) throw new Error('rotateBone: eulerDeg phải là [x, y, z] (độ)');
    before = boneSnapshot(skel0, name);
    const R = eulerMatrixDeg(eulerDeg);
    const dir0 = boneDirectionVec(skel0, name);
    const dir1 = vNorm(matVec(R, dir0));
    const work = deepCopy(skel0);
    rotateSubtree(work, name, R);
    const bone = boneMap(work).get(name);
    const oldRot = bone.rotationDeg ?? [0, 0, 0];
    bone.rotationDeg = [
      wrapDeg(oldRot[0] + eulerDeg[0]),
      wrapDeg(oldRot[1] + eulerDeg[1]),
      wrapDeg(oldRot[2] + eulerDeg[2]),
    ];
    const after = boneSnapshot(work, name);
    return okResult(work, skel0, before, after, 'deg', {
      bone: name, eulerDegApplied: [...eulerDeg],
      directionBefore: roundVec(dir0), directionAfter: roundVec(dir1),
      angleChangedDeg: round3(angleBetweenDeg(dir0, dir1)),
      rotatedSubtree: subtreeNames(work, name),
      note: `xoay [${eulerDeg.join(', ')}]° — hướng xương đổi ${round3(angleBetweenDeg(dir0, dir1))}°`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'deg', { bone: name ?? null, action: 'rotate' }, e.message);
  }
}

/**
 * 7. scaleBone(skeleton, name, scale=[sx,sy,sz]) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'ratio', details, errors}
 * Scale xuong da chon: nhap ti le tung truc (ti le TUYET DOI moi, dat thay
 * gia tri cu). lengthM nhan ti le Y (truc doc xuong = local Y); cay con
 * scale theo tung truc the gioi quanh head theo ti le tuong doi (moi/cu).
 * before/after = {scale, lengthMm}.
 */
export function scaleBone(skeleton, name, scale = [1, 1, 1]) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = requireBone(skel0, name, 'scaleBone');
    if (!isVec3(scale) || scale.some((v) => v <= 0)) {
      throw new Error('scaleBone: scale phải là [sx, sy, sz], mỗi trục > 0');
    }
    before = boneSnapshot(skel0, name);
    const oldScale = bone0.scale ?? [1, 1, 1];
    const ratios = [scale[0] / oldScale[0], scale[1] / oldScale[1], scale[2] / oldScale[2]];
    if (ratios.some((v) => !Number.isFinite(v))) {
      throw new Error('scaleBone: scale cũ có trục = 0 nên không tính được tỉ lệ tương đối');
    }
    const work = deepCopy(skel0);
    const bone = boneMap(work).get(name);
    bone.scale = [...scale];
    const oldLen = bone.lengthM ?? 0;
    bone.lengthM = oldLen * ratios[1];
    // Cay con scale quanh head theo ti le tuong doi tung truc the gioi.
    const head = [...bone.pos];
    for (const sub of subtreeNames(work, name)) {
      const b = boneMap(work).get(sub);
      const rel = vSub(b.pos, head);
      b.pos = [head[0] + rel[0] * ratios[0], head[1] + rel[1] * ratios[1], head[2] + rel[2] * ratios[2]];
    }
    const after = boneSnapshot(work, name);
    return okResult(work, skel0, before, after, 'ratio', {
      bone: name, scaleBefore: [...oldScale], scaleAfter: [...scale],
      ratios: ratios.map(round6), lengthMmBefore: before.lengthMm, lengthMmAfter: after.lengthMm,
      lengthDeltaMm: round3(after.lengthMm - before.lengthMm),
      note: `scale [${scale.join(', ')}] — độ dài ${before.lengthMm} → ${after.lengthMm} mm (nhân tỉ lệ Y ${round3(ratios[1])})`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'ratio', { bone: name ?? null, action: 'scale' }, e.message);
  }
}

// ===========================================================================
// 8-10. ALIGN / ROLL / ORIENT
// ===========================================================================

/**
 * 8. alignBone(skeleton, name, mode, opts={}) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'deg', details, errors}
 * Can thang xuong da chon. mode:
 *   - 'parent': theo huong xuong cha (fail neu khong co cha).
 *   - 'axis': theo truc the gioi (opts.axis 'X'|'Y'|'Z', mac dinh 'Y').
 *   - 'child': theo huong toi khop con dau tien (fail neu khong co con).
 * Xoay cay con quanh head (Rodrigues) de huong xuong trung huong dich.
 * before/after = {direction, angleToTargetDeg} — sau can phai = 0°.
 */
export function alignBone(skeleton, name, mode = 'parent', opts = {}) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = requireBone(skel0, name, 'alignBone');
    if (!['parent', 'axis', 'child'].includes(mode)) {
      throw new Error(`alignBone: mode phải là 'parent'|'axis'|'child', nhận được '${mode}'`);
    }
    let target;
    let targetLabel;
    if (mode === 'parent') {
      if (!bone0.parent) throw new Error(`alignBone: xương '${name}' không có cha để căn theo`);
      target = boneDirectionVec(skel0, bone0.parent);
      targetLabel = `parent ${bone0.parent}`;
    } else if (mode === 'axis') {
      const axis = (opts.axis ?? 'Y').toUpperCase();
      if (!['X', 'Y', 'Z'].includes(axis)) throw new Error(`alignBone: opts.axis phải là 'X'|'Y'|'Z', nhận được '${opts.axis}'`);
      target = axis === 'X' ? [1, 0, 0] : axis === 'Y' ? [0, 1, 0] : [0, 0, 1];
      targetLabel = `trục ${axis}`;
    } else {
      const kids = childrenOf(skel0, name);
      if (kids.length === 0) throw new Error(`alignBone: xương '${name}' không có khớp con để căn theo`);
      const t = vNorm(vSub(kids[0].pos, bone0.pos));
      if (!t) throw new Error(`alignBone: khớp con '${kids[0].name}' trùng head — không xác định được hướng`);
      target = t;
      targetLabel = `khớp con ${kids[0].name}`;
    }
    const dir0 = boneDirectionVec(skel0, name);
    const angleBefore = angleBetweenDeg(dir0, target);
    before = {
      bone: name, mode, target: targetLabel, direction: roundVec(dir0),
      angleToTargetDeg: round6(angleBefore),
    };
    if (angleBefore < 1e-9) {
      return okResult(skel0, skel0, before, { ...before, angleToTargetDeg: 0 }, 'deg', {
        bone: name, mode, target: targetLabel, targetDirection: roundVec(target),
        rotationAngleDeg: 0, rotationAxis: null,
        note: 'đã thẳng sẵn (góc lệch 0°) — không đổi gì',
      });
    }
    const { matrix, angleDeg, axis } = rotationToAlign(dir0, target);
    const work = deepCopy(skel0);
    rotateSubtree(work, name, matrix);
    const dir1 = boneDirectionVec(work, name);
    const angleAfter = angleBetweenDeg(dir1, target);
    const after = {
      bone: name, mode, target: targetLabel, direction: roundVec(dir1),
      angleToTargetDeg: round6(angleAfter),
    };
    return okResult(work, skel0, before, after, 'deg', {
      bone: name, mode, target: targetLabel, targetDirection: roundVec(target),
      rotationAngleDeg: round3(angleDeg), rotationAxis: roundVec(axis),
      note: `góc lệch ${round3(angleBefore)}° → ${round6(angleAfter)}° theo ${targetLabel}`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'deg', { bone: name ?? null, action: 'align', mode }, e.message);
  }
}

/**
 * 9. rollBoneEdit(skeleton, name, rollDeg) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'deg', details, errors}
 * Chinh roll xuong da chon (so nhap, do; wrap (-180,180] — module 95
 * adjustBoneRollStep). Tra truc xoay = huong xuong hien tai.
 * before/after = {bone, rollDeg}.
 */
export function rollBoneEdit(skeleton, name, rollDeg) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'rollBoneEdit');
    if (!isNum(rollDeg)) throw new Error('rollBoneEdit: rollDeg phải là số (độ)');
    before = boneSnapshot(skel0, name);
    const r = adjustBoneRollStep(skel0, name, { rollDeg });
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'adjustBoneRollStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    return okResult(r.skeleton, skel0, before, after, 'deg', {
      bone: name, rollDegBefore: before.rollDeg, rollDegAfter: after.rollDeg,
      deltaDeg: round6(wrapDeg(after.rollDeg - before.rollDeg)),
      rotationAxis: roundVec(boneDirectionVec(r.skeleton, name)),
      note: `roll ${before.rollDeg}° → ${after.rollDeg}° quanh trục hướng xương ${JSON.stringify(roundVec(boneDirectionVec(r.skeleton, name)))}`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'deg', { bone: name ?? null, action: 'roll' }, e.message);
  }
}

/**
 * 10. orientBone(skeleton, name, axis) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'direction', details, errors}
 * Chinh huong xuong da chon: chon truc huong 'X'|'Y'|'Z' (hoac vector
 * [x,y,z] tuy y). Xoay cay con quanh head de huong xuong trung truc dich;
 * roll dat lai theo quy uoc 27 (atan2(dir.x, dir.y)).
 * before/after = {bone, axis, direction}.
 */
export function orientBone(skeleton, name, axis = 'Y') {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'orientBone');
    let target;
    let axisLabel;
    if (typeof axis === 'string') {
      const a = axis.toUpperCase();
      if (!['X', 'Y', 'Z'].includes(a)) throw new Error(`orientBone: axis phải là 'X'|'Y'|'Z' hoặc [x,y,z], nhận được '${axis}'`);
      target = a === 'X' ? [1, 0, 0] : a === 'Y' ? [0, 1, 0] : [0, 0, 1];
      axisLabel = a;
    } else if (isVec3(axis)) {
      target = vNorm(axis);
      if (!target) throw new Error('orientBone: vector hướng phải khác [0,0,0]');
      axisLabel = `[${axis.map(round3).join(', ')}]`;
    } else {
      throw new Error(`orientBone: axis phải là 'X'|'Y'|'Z' hoặc [x,y,z], nhận được ${String(axis)}`);
    }
    const dir0 = boneDirectionVec(skel0, name);
    const angleBefore = angleBetweenDeg(dir0, target);
    before = { bone: name, axis: axisLabel, direction: roundVec(dir0), angleToTargetDeg: round6(angleBefore) };
    const { matrix, angleDeg } = rotationToAlign(dir0, target);
    const work = deepCopy(skel0);
    if (angleDeg > 1e-9) rotateSubtree(work, name, matrix);
    // Roll theo quy uoc 27 (atan2(dir.x, dir.y)) cho huong moi.
    const r = setBoneOrientation(work, name, target);
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneOrientation thất bại');
    const dir1 = boneDirectionVec(r.skeleton, name);
    const after = {
      bone: name, axis: axisLabel, direction: roundVec(dir1),
      angleToTargetDeg: round6(angleBetweenDeg(dir1, target)),
      rollDeg: round6(boneMap(r.skeleton).get(name).rollDeg),
    };
    return okResult(r.skeleton, skel0, before, after, 'direction', {
      bone: name, axis: axisLabel, directionBefore: roundVec(dir0), directionAfter: roundVec(dir1),
      rotationAngleDeg: round3(angleDeg), rollDegAfter: after.rollDeg,
      note: `hướng [${roundVec(dir0).join(', ')}] → [${roundVec(dir1).join(', ')}] (trục ${axisLabel})`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'direction', { bone: name ?? null, action: 'orient' }, e.message);
  }
}

// ===========================================================================
// 11-15. GENERATE CHAIN / SPINE / ARM / LEG / FINGER
// ===========================================================================

/** Tao tuan tu nhieu xuong bang createBone (27); loi thi dung, tra ban loi. */
function buildBones(skeleton, specs) {
  let skel;
  try { skel = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton; }
  catch (e) { return { ok: false, skeleton: null, created: [], error: e.message }; }
  const created = [];
  for (const spec of specs) {
    const r = createBone(skel, spec);
    if (!r.ok) return { ok: false, skeleton: skel, created, error: r.errors.join('; ') };
    skel = r.skeleton;
    created.push(spec.name);
  }
  return { ok: true, skeleton: skel, created };
}
function totalLengthMm(skel, names) {
  return round3(names.reduce((s, n) => s + ((boneMap(skel).get(n)?.lengthM ?? 0) * 1000), 0));
}
function parseSide(side, fn) {
  if (side === 'L' || side === 'R') return [side];
  if (side === 'both') return ['L', 'R'];
  throw new Error(`${fn}: side phải là 'L'|'R'|'both', nhận được '${side}'`);
}

/**
 * 11. generateChain(skeleton, opts) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Tao chuoi xuong moi (module 27 addBoneChain).
 * opts: {namePrefix (bat buoc), count>=1, segmentLengthMm>0, direction=[0,1,0],
 *   startPos?, parent=null, rollDeg=0}.
 * Do: so xuong tao ra + tong do dai (mm) = count * segmentLengthMm.
 */
export function generateChain(skeleton, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
    if (!opts || typeof opts !== 'object') throw new Error('generateChain: opts phải là object');
    if (typeof opts.namePrefix !== 'string' || opts.namePrefix === '') {
      throw new Error('generateChain: namePrefix bắt buộc');
    }
    const count = opts.count ?? 1;
    if (!Number.isInteger(count) || count < 1) {
      throw new Error(`generateChain: count phải là số nguyên >= 1, nhận được ${String(count)}`);
    }
    const segMm = opts.segmentLengthMm ?? 100;
    if (!isNum(segMm) || segMm <= 0) {
      throw new Error(`generateChain: segmentLengthMm phải > 0, nhận được ${String(segMm)}`);
    }
    const before = { boneCount: skel0.bones.length };
    const r = addBoneChain(skel0, {
      namePrefix: opts.namePrefix,
      count,
      segmentLength: segMm / 1000,
      direction: opts.direction ?? [0, 1, 0],
      startPos: opts.startPos,
      parent: opts.parent ?? null,
      rollDeg: opts.rollDeg ?? 0,
    });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'addBoneChain thất bại');
    const totalMm = round3(count * segMm);
    const after = {
      boneCount: r.skeleton.bones.length, created: [...r.created], createdCount: r.created.length,
      totalLengthMm: totalMm,
      firstHead: roundVec([...boneMap(r.skeleton).get(r.created[0]).pos]),
      lastTail: roundVec(boneTailPos(r.skeleton, r.created[r.created.length - 1])),
    };
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      namePrefix: opts.namePrefix, count, segmentLengthMm: segMm, totalLengthMm: totalMm,
      note: `tạo ${r.created.length} xương, tổng dài ${totalMm} mm`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'mm',
      { action: 'generateChain', namePrefix: opts?.namePrefix ?? null }, e.message);
  }
}

/**
 * 12. generateSpine(skeleton, opts) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Tao cot song: nhap so dot song, vi tri tu hong toi co.
 * opts: {segments>=1, hipPos [x,y,z] m, neckPos [x,y,z] m,
 *   namePrefix='spine', parent=null}.
 * Do: so xuong tao ra, tong do dai (mm) = |neck-hip|, sai so dau cuoi (mm).
 */
export function generateSpine(skeleton, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
    if (!opts || typeof opts !== 'object') throw new Error('generateSpine: opts phải là object');
    const segments = opts.segments ?? 4;
    if (!Number.isInteger(segments) || segments < 1) {
      throw new Error(`generateSpine: segments phải là số nguyên >= 1, nhận được ${String(segments)}`);
    }
    if (!isVec3(opts.hipPos)) throw new Error('generateSpine: hipPos phải là [x, y, z] hữu hạn (m)');
    if (!isVec3(opts.neckPos)) throw new Error('generateSpine: neckPos phải là [x, y, z] hữu hạn (m)');
    const totalM = vDist(opts.hipPos, opts.neckPos);
    if (totalM < 1e-9) throw new Error('generateSpine: hipPos trùng neckPos — cột sống dài 0');
    const dir = vNorm(vSub(opts.neckPos, opts.hipPos));
    const segLen = totalM / segments;
    const before = { boneCount: skel0.bones.length };
    const r = addBoneChain(skel0, {
      namePrefix: opts.namePrefix ?? 'spine',
      count: segments,
      segmentLength: segLen,
      direction: dir,
      startPos: [...opts.hipPos],
      parent: opts.parent ?? null,
    });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'addBoneChain thất bại');
    const lastTail = boneTailPos(r.skeleton, r.created[r.created.length - 1]);
    const endErrorMm = round3(vDist(lastTail, opts.neckPos) * 1000);
    const after = {
      boneCount: r.skeleton.bones.length, created: [...r.created], createdCount: r.created.length,
      totalLengthMm: round3(totalM * 1000),
      firstHead: roundVec([...opts.hipPos]), lastTail: roundVec(lastTail), endErrorMm,
    };
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      segments, hipPos: roundVec([...opts.hipPos]), neckPos: roundVec([...opts.neckPos]),
      segmentLengthMm: round3(segLen * 1000), totalLengthMm: round3(totalM * 1000), endErrorMm,
      note: `tạo ${r.created.length} đốt sống, hông [${opts.hipPos.map(round3).join(', ')}] → cổ [${opts.neckPos.map(round3).join(', ')}], dài ${round3(totalM * 1000)} mm, sai số đầu cuối ${endErrorMm} mm`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'mm',
      { action: 'generateSpine' }, e.message);
  }
}

/**
 * 13. generateArm(skeleton, opts) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'bones', details, errors}
 * Tao tay. opts: {side 'L'|'R'|'both' (mac dinh 'both'), heightM=1.7,
 *   namePrefix='arm', segmentsPerFinger=2, parent=null}.
 * Moi ben: shoulder (noi ngan) + upperArm (vai→khuỷu) + lowerArm (khuỷu→cổ
 * tay) + hand (cổ tay→ban tay) + 5 ngon x segmentsPerFinger dot.
 * Vi tri theo ti le chieu cao (mac dinh 1,7 m): vai [±0,22, 1,42, 0],
 * khuỷu [±0,26, 1,14, 0], cổ tay [±0,26, 0,88, 0] (nhan ti le heightM/1,7).
 * Do: so xuong tao ra moi ben + tong, vi tri vai/khuỷu/cổ tay, tong do dai.
 */
export function generateArm(skeleton, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
    const sides = parseSide(opts.side ?? 'both', 'generateArm');
    const heightM = opts.heightM ?? 1.7;
    if (!isNum(heightM) || heightM <= 0) throw new Error(`generateArm: heightM phải > 0, nhận được ${String(heightM)}`);
    const segPerFinger = opts.segmentsPerFinger ?? 2;
    if (!Number.isInteger(segPerFinger) || segPerFinger < 1) {
      throw new Error(`generateArm: segmentsPerFinger phải là số nguyên >= 1, nhận được ${String(segPerFinger)}`);
    }
    const P = opts.namePrefix ?? 'arm';
    const s = heightM / 1.7;
    const specs = [];
    const joints = {};
    for (const side of sides) {
      const sx = side === 'L' ? -1 : 1;
      const shoulder = [sx * 0.22 * s, 1.42 * s, 0];
      const elbow = [sx * 0.26 * s, 1.14 * s, 0];
      const wrist = [sx * 0.26 * s, 0.88 * s, 0];
      joints[`shoulder_${side}`] = roundVec(shoulder);
      joints[`elbow_${side}`] = roundVec(elbow);
      joints[`wrist_${side}`] = roundVec(wrist);
      const armDir = vNorm(vSub(wrist, elbow));
      specs.push(
        { name: `${P}_shoulder_${side}`, parent: opts.parent ?? null, pos: shoulder, lengthM: 0.06 * s, role: 'bone' },
        { name: `${P}_upperArm_${side}`, parent: `${P}_shoulder_${side}`, pos: shoulder, lengthM: vDist(shoulder, elbow), role: 'deform', deform: true },
        { name: `${P}_lowerArm_${side}`, parent: `${P}_upperArm_${side}`, pos: elbow, lengthM: vDist(elbow, wrist), role: 'deform', deform: true, hingeAxis: 'z', minDeg: 0, maxDeg: 145 },
        { name: `${P}_hand_${side}`, parent: `${P}_lowerArm_${side}`, pos: wrist, lengthM: 0.09 * s, role: 'deform', deform: true },
      );
      for (const f of FINGER_DEFS_105) {
        const base = [wrist[0], wrist[1], wrist[2] + f.spread * s];
        const segLen = (f.length * s) / segPerFinger;
        for (let i = 1; i <= segPerFinger; i++) {
          specs.push({
            name: `${P}_${f.key}_${side}_${i}`,
            parent: i === 1 ? `${P}_hand_${side}` : `${P}_${f.key}_${side}_${i - 1}`,
            pos: vAdd(base, vScale(armDir, segLen * (i - 1))),
            lengthM: segLen, role: 'deform', deform: true,
          });
        }
      }
    }
    const before = { boneCount: skel0.bones.length };
    const r = buildBones(skel0, specs);
    if (!r.ok) throw new Error(r.error);
    const perSide = {};
    for (const side of sides) perSide[side] = 4 + 5 * segPerFinger;
    const after = {
      boneCount: r.skeleton.bones.length, created: [...r.created], createdCount: r.created.length,
      perSide, totalLengthMm: totalLengthMm(r.skeleton, r.created), joints,
    };
    return okResult(r.skeleton, skel0, before, after, 'bones', {
      side: opts.side ?? 'both', heightM, segmentsPerFinger: segPerFinger, perSide,
      joints, totalLengthMm: after.totalLengthMm,
      note: `tạo ${r.created.length} xương tay (${sides.map((sd) => `${sd}: ${perSide[sd]}`).join(', ')}) — vai/khuỷu/cổ tay/bàn tay + 5 ngón x ${segPerFinger} đốt`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'bones',
      { action: 'generateArm', side: opts?.side ?? null }, e.message);
  }
}

/**
 * 14. generateLeg(skeleton, opts) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'bones', details, errors}
 * Tao chan. opts: {side 'L'|'R'|'both' (mac dinh 'both'), heightM=1.7,
 *   namePrefix='leg', parent=null}.
 * Moi ben: hip (noi ngan) + upperLeg (hông→gối) + lowerLeg (gối→cổ chân)
 * + foot (cổ chân→bàn chân) + toe (ngón chân). Vi tri theo ti le chieu cao:
 * hông [±0,10, 0,53H, 0], gối [±0,10, 0,28H, 0], cổ chân [±0,10, 0,07H, 0],
 * bàn chân [±0,10, 0,03H, 0,08s].
 * Do: so xuong tao ra moi ben + tong, vi tri hong/goi/co chan, tong do dai.
 */
export function generateLeg(skeleton, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
    const sides = parseSide(opts.side ?? 'both', 'generateLeg');
    const heightM = opts.heightM ?? 1.7;
    if (!isNum(heightM) || heightM <= 0) throw new Error(`generateLeg: heightM phải > 0, nhận được ${String(heightM)}`);
    const P = opts.namePrefix ?? 'leg';
    const s = heightM / 1.7;
    const specs = [];
    const joints = {};
    for (const side of sides) {
      const sx = side === 'L' ? -1 : 1;
      const hip = [sx * 0.10 * s, 0.53 * heightM, 0];
      const knee = [sx * 0.10 * s, 0.28 * heightM, 0];
      const ankle = [sx * 0.10 * s, 0.07 * heightM, 0];
      const footTip = [sx * 0.10 * s, 0.03 * heightM, 0.08 * s];
      joints[`hip_${side}`] = roundVec(hip);
      joints[`knee_${side}`] = roundVec(knee);
      joints[`ankle_${side}`] = roundVec(ankle);
      joints[`foot_${side}`] = roundVec(footTip);
      specs.push(
        { name: `${P}_hip_${side}`, parent: opts.parent ?? null, pos: hip, lengthM: 0.05 * s, role: 'bone' },
        { name: `${P}_upperLeg_${side}`, parent: `${P}_hip_${side}`, pos: hip, lengthM: vDist(hip, knee), role: 'deform', deform: true },
        { name: `${P}_lowerLeg_${side}`, parent: `${P}_upperLeg_${side}`, pos: knee, lengthM: vDist(knee, ankle), role: 'deform', deform: true, hingeAxis: 'x', minDeg: 0, maxDeg: 135 },
        { name: `${P}_foot_${side}`, parent: `${P}_lowerLeg_${side}`, pos: ankle, lengthM: Math.max(0.02, vDist(ankle, footTip)), role: 'deform', deform: true },
        { name: `${P}_toe_${side}`, parent: `${P}_foot_${side}`, pos: footTip, lengthM: 0.06 * s, role: 'deform', deform: true },
      );
    }
    const before = { boneCount: skel0.bones.length };
    const r = buildBones(skel0, specs);
    if (!r.ok) throw new Error(r.error);
    const perSide = {};
    for (const side of sides) perSide[side] = 5;
    const after = {
      boneCount: r.skeleton.bones.length, created: [...r.created], createdCount: r.created.length,
      perSide, totalLengthMm: totalLengthMm(r.skeleton, r.created), joints,
    };
    return okResult(r.skeleton, skel0, before, after, 'bones', {
      side: opts.side ?? 'both', heightM, perSide, joints, totalLengthMm: after.totalLengthMm,
      note: `tạo ${r.created.length} xương chân (${sides.map((sd) => `${sd}: ${perSide[sd]}`).join(', ')}) — hông/gối/cổ chân/bàn chân/ngón`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'bones',
      { action: 'generateLeg', side: opts?.side ?? null }, e.message);
  }
}

/**
 * 15. generateFinger(skeleton, opts) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Tao ngon tay. opts: {side 'L'|'R' (mac dinh 'L'), finger
 *   'thumb'|'index'|'middle'|'ring'|'pinky' (mac dinh 'index'),
 *   segments>=1 (mac dinh 3), segmentLengthMm?, basePos?, direction?,
 *   heightM=1.7, namePrefix='finger', parent=null}.
 * Mac dinh: goc o dau ban tay (co tay + huong cang tay * 0,09 m), huong
 * [0,-1,0], do dai moi dot = (do dai ngon * ti le cao) / segments.
 * Do: so xuong tao ra (= segments) + tong do dai (mm).
 */
export function generateFinger(skeleton, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
    if (!opts || typeof opts !== 'object') throw new Error('generateFinger: opts phải là object');
    const side = opts.side ?? 'L';
    if (side !== 'L' && side !== 'R') throw new Error(`generateFinger: side phải là 'L'|'R', nhận được '${side}'`);
    const finger = opts.finger ?? 'index';
    const def = FINGER_DEFS_105.find((f) => f.key === finger);
    if (!def) throw new Error(`generateFinger: finger phải là một trong ${FINGER_KEYS_105.join('/')}, nhận được '${finger}'`);
    const segments = opts.segments ?? 3;
    if (!Number.isInteger(segments) || segments < 1) {
      throw new Error(`generateFinger: segments phải là số nguyên >= 1, nhận được ${String(segments)}`);
    }
    const heightM = opts.heightM ?? 1.7;
    if (!isNum(heightM) || heightM <= 0) throw new Error(`generateFinger: heightM phải > 0, nhận được ${String(heightM)}`);
    const s = heightM / 1.7;
    const sx = side === 'L' ? -1 : 1;
    const dir = vNorm(opts.direction ?? [0, -1, 0]);
    if (!dir) throw new Error('generateFinger: direction phải là [x, y, z] khác 0');
    const wrist = [sx * 0.26 * s, 0.88 * s, 0];
    const basePos = opts.basePos ?? vAdd(wrist, vScale(dir, 0.09 * s));
    if (!isVec3(basePos)) throw new Error('generateFinger: basePos phải là [x, y, z] hữu hạn (m)');
    const segMm = opts.segmentLengthMm ?? ((def.length * s * 1000) / segments);
    if (!isNum(segMm) || segMm <= 0) {
      throw new Error(`generateFinger: segmentLengthMm phải > 0, nhận được ${String(segMm)}`);
    }
    const before = { boneCount: skel0.bones.length };
    const r = addBoneChain(skel0, {
      namePrefix: `${opts.namePrefix ?? 'finger'}_${finger}_${side}`,
      count: segments,
      segmentLength: segMm / 1000,
      direction: dir,
      startPos: [...basePos],
      parent: opts.parent ?? null,
    });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'addBoneChain thất bại');
    const totalMm = round3(segments * segMm);
    const after = {
      boneCount: r.skeleton.bones.length, created: [...r.created], createdCount: r.created.length,
      totalLengthMm: totalMm,
      firstHead: roundVec([...basePos]),
      lastTail: roundVec(boneTailPos(r.skeleton, r.created[r.created.length - 1])),
    };
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      side, finger, segments, segmentLengthMm: round3(segMm), totalLengthMm: totalMm,
      basePos: roundVec([...basePos]), direction: roundVec(dir),
      note: `tạo ${r.created.length} đốt ngón ${finger} tay ${side}, tổng dài ${totalMm} mm`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'mm',
      { action: 'generateFinger', side: opts?.side ?? null, finger: opts?.finger ?? null }, e.message);
  }
}

// ===========================================================================
// UNDO (snapshot + session stack)
// ===========================================================================

/**
 * undoBoneEdit(result) — hoan tac 1 thao tac: tra skeleton ve beforeSkeleton
 * cua ket qua do (ban copy moi). Fail neu ket qua khong co beforeSkeleton.
 */
export function undoBoneEdit(result) {
  if (!result || typeof result !== 'object' || !result.beforeSkeleton) {
    return { status: 'fail', skeleton: null, undone: null, errors: ['undoBoneEdit: kết quả không có beforeSkeleton để hoàn tác'] };
  }
  return {
    status: 'pass', skeleton: deepCopy(result.beforeSkeleton),
    undone: result.details?.bone ?? result.details?.created?.[0] ?? result.details?.action ?? null,
    errors: [],
  };
}

/**
 * createBoneEditSession(skeleton) => {skeleton, undoStack:[], redoStack:[]}
 * Session giu skeleton hien tai + stack undo (moi muc: {label, skeleton}).
 */
export function createBoneEditSession(skeleton) {
  const skel = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
  return { skeleton: skel, undoStack: [], redoStack: [] };
}

/**
 * applyBoneEdit(session, result, label) — day ket qua thao tac vao session:
 * neu pass thi push snapshot truoc thao tac vao undoStack, doi
 * session.skeleton sang skeleton moi, xoa redoStack. Fail thi khong doi gi.
 * Tra lai result nguyen ven.
 */
export function applyBoneEdit(session, result, label = '') {
  if (!session || !Array.isArray(session.undoStack)) {
    throw new Error('applyBoneEdit: session phải tạo bằng createBoneEditSession');
  }
  if (!result || typeof result !== 'object' || result.status !== 'pass' || !result.beforeSkeleton) {
    return result;
  }
  session.undoStack.push({ label: label || result.details?.action || 'edit', skeleton: deepCopy(result.beforeSkeleton) });
  session.skeleton = deepCopy(result.skeleton);
  session.redoStack = [];
  return result;
}

/**
 * undoLastBoneEdit(session) — hoan tac thao tac CUOI trong stack undo:
 * khoi phuc session.skeleton ve snapshot truoc thao tac do, day trang thai
 * hien tai vao redoStack. Het stack thi fail ro rang.
 */
export function undoLastBoneEdit(session) {
  if (!session || !Array.isArray(session.undoStack)) {
    return { status: 'fail', skeleton: null, undone: null, remaining: 0, errors: ['undoLastBoneEdit: session không hợp lệ'] };
  }
  if (session.undoStack.length === 0) {
    return { status: 'fail', skeleton: deepCopy(session.skeleton), undone: null, remaining: 0, errors: ['undoLastBoneEdit: không còn thao tác để hoàn tác'] };
  }
  const last = session.undoStack.pop();
  session.redoStack.push({ label: last.label, skeleton: deepCopy(session.skeleton) });
  session.skeleton = deepCopy(last.skeleton);
  return {
    status: 'pass', skeleton: deepCopy(session.skeleton), undone: last.label,
    remaining: session.undoStack.length, errors: [],
  };
}

// ===========================================================================
// SKELETON MAU + RUN ALL
// ===========================================================================

/**
 * createDemoSkeleton105() — skeleton mau 20 xuong (nguoi 1,7 m, dung thang,
 * tay/chan doc than): root→hips→spine→chest→neck→head (noi lien nhau:
 * head xuong = tail xuong cha), 2 tay + 2 chan doc (connected=true).
 * Dung cho runAllBoneEditGenerate mac dinh va test.
 */
export function createDemoSkeleton105() {
  const bones = [
    { name: 'root', parent: null, pos: [0, 0, 0], lengthM: 0.1, rollDeg: 0 },
    { name: 'hips', parent: 'root', pos: [0, 0.95, 0], lengthM: 0.10, rollDeg: 0, connected: false },
    { name: 'spine', parent: 'hips', pos: [0, 1.05, 0], lengthM: 0.20, rollDeg: 0, connected: true },
    { name: 'chest', parent: 'spine', pos: [0, 1.25, 0], lengthM: 0.20, rollDeg: 0, connected: true },
    { name: 'neck', parent: 'chest', pos: [0, 1.45, 0], lengthM: 0.08, rollDeg: 0, connected: true },
    { name: 'head', parent: 'neck', pos: [0, 1.53, 0], lengthM: 0.22, rollDeg: 0, connected: true },
    { name: 'shoulder_L', parent: 'chest', pos: [-0.24, 1.42, 0], lengthM: 0.06, rollDeg: 0, connected: false },
    { name: 'upperArm_L', parent: 'shoulder_L', pos: [-0.24, 1.42, 0], lengthM: 0.28, rollDeg: 0, connected: true },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.24, 1.14, 0], lengthM: 0.26, rollDeg: 0, connected: true, hingeAxis: 'z', minDeg: 0, maxDeg: 145 },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.24, 0.88, 0], lengthM: 0.09, rollDeg: 0, connected: true },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.10, 0.95, 0], lengthM: 0.45, rollDeg: 0, connected: true },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [-0.10, 0.50, 0], lengthM: 0.45, rollDeg: 0, connected: true, hingeAxis: 'x', minDeg: 0, maxDeg: 135 },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [-0.10, 0.05, 0], lengthM: 0.12, rollDeg: 0, connected: true },
    { name: 'shoulder_R', parent: 'chest', pos: [0.24, 1.42, 0], lengthM: 0.06, rollDeg: 0, connected: false },
    { name: 'upperArm_R', parent: 'shoulder_R', pos: [0.24, 1.42, 0], lengthM: 0.28, rollDeg: 0, connected: true },
    { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.24, 1.14, 0], lengthM: 0.26, rollDeg: 0, connected: true, hingeAxis: 'z', minDeg: 0, maxDeg: 145 },
    { name: 'hand_R', parent: 'lowerArm_R', pos: [0.24, 0.88, 0], lengthM: 0.09, rollDeg: 0, connected: true },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.10, 0.95, 0], lengthM: 0.45, rollDeg: 0, connected: true },
    { name: 'lowerLeg_R', parent: 'upperLeg_R', pos: [0.10, 0.50, 0], lengthM: 0.45, rollDeg: 0, connected: true, hingeAxis: 'x', minDeg: 0, maxDeg: 135 },
    { name: 'foot_R', parent: 'lowerLeg_R', pos: [0.10, 0.05, 0], lengthM: 0.12, rollDeg: 0, connected: true },
  ];
  return { bones };
}

/**
 * runAllBoneEditGenerate(skeleton, opts={}) =>
 *   {status, summary, total, passed, failed, rows, progress, skeleton, session, errors}
 * Chay het 15 muc tuan tu tren 1 skeleton (mac dinh skeleton mau demo).
 * Moi muc dung session (applyBoneEdit) nen co the undoLastBoneEdit sau khi
 * chay. Dung o muc loi dau tien (giong runAll module 95) + ghi ro failedStep.
 * rows[i] = {num, id, name, status, detail}.
 */
export function runAllBoneEditGenerate(skeleton, opts = {}) {
  const start = skeleton ? normalizeSkeleton(skeleton).skeleton : createDemoSkeleton105();
  const session = createBoneEditSession(start);
  const steps = [
    ['disconnect', 'Disconnect Bone', () => disconnectBoneEdit(session.skeleton, 'spine')],
    ['parent', 'Parent Bone', () => parentBoneEdit(session.skeleton, 'neck', 'spine')],
    ['unparent', 'Unparent Bone', () => unparentBoneEdit(session.skeleton, 'neck')],
    ['edit', 'Edit Bone', () => editBone(session.skeleton, 'head', {
      newName: 'skull', head: [0, 1.54, 0], tail: [0, 1.76, 0], rollDeg: 15,
    })],
    ['move', 'Move Bone', () => moveBone(session.skeleton, 'spine', [0, 1.06, 0.01])],
    ['rotate', 'Rotate Bone', () => rotateBone(session.skeleton, 'lowerArm_L', [0, 0, 30])],
    ['scale', 'Scale Bone', () => scaleBone(session.skeleton, 'lowerArm_L', [1, 1.2, 1])],
    ['align', 'Align Bone', () => alignBone(session.skeleton, 'lowerArm_L', 'parent')],
    ['roll', 'Roll Bone', () => rollBoneEdit(session.skeleton, 'neck', 45)],
    ['orient', 'Orient Bone', () => orientBone(session.skeleton, 'upperLeg_L', 'Y')],
    ['chain', 'Generate Chain', () => generateChain(session.skeleton, {
      namePrefix: 'chain', count: 3, segmentLengthMm: 100, direction: [0, 1, 0], startPos: [0, 0, 0],
    })],
    ['spine', 'Generate Spine', () => generateSpine(session.skeleton, {
      segments: 4, hipPos: [0, 0.95, 0], neckPos: [0, 1.45, 0], namePrefix: 'genSpine',
    })],
    ['arm', 'Generate Arm', () => generateArm(session.skeleton, { side: 'both', heightM: 1.7, namePrefix: 'genArm' })],
    ['leg', 'Generate Leg', () => generateLeg(session.skeleton, { side: 'both', heightM: 1.7, namePrefix: 'genLeg' })],
    ['finger', 'Generate Finger', () => generateFinger(session.skeleton, {
      side: 'L', finger: 'index', segments: 3, namePrefix: 'genFinger',
    })],
  ];
  const rows = [];
  let failedStep = null;
  for (let i = 0; i < steps.length; i++) {
    const [id, name, fn] = steps[i];
    let r;
    try { r = fn(); } catch (e) {
      r = { status: 'fail', errors: [e.message], details: {} };
    }
    const detail = r.status === 'pass'
      ? (r.details?.note ?? r.details?.action ?? 'pass')
      : (r.errors?.[0] ?? 'fail');
    rows.push({ num: i + 1, id, name, status: r.status, detail });
    if (r.status !== 'pass') { failedStep = id; break; }
    applyBoneEdit(session, r, id);
  }
  const passed = rows.filter((x) => x.status === 'pass').length;
  const failed = rows.length - passed;
  const progress = {
    done: rows.length, total: steps.length,
    percent: Math.round((rows.length / steps.length) * 100),
  };
  return {
    status: failedStep ? 'fail' : 'pass',
    summary: `${passed}/${steps.length} mục pass`,
    total: steps.length, passed, failed, rows, progress,
    skeleton: session.skeleton, session,
    undoStackDepth: session.undoStack.length,
    boneCount: session.skeleton.bones.length,
    failedStep, errors: failedStep ? rows[rows.length - 1].detail : [],
  };
}
