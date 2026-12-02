// 106-skeleton-editor-ops.js — RIGA 2.4 BỔ SUNG SKELETON EDITOR (6 THAO TÁC XƯƠNG)
//   (vuot ngoai 2.060 muc — FEATURE_MAP 2.060 giu nguyen; integrator noi UI sau;
//   file nay CHI LOGIC + khong sua Rigapro.html / FEATURE_MAP / README.)
// Lam gi: 6 thao tac tren Skeleton Editor DA CO trong Rigapro.html (cay xuong
//   + module bone factory 27). Moi thao tac la 1 ham logic THUAN tren skeleton
//   {bones:[...]} (pos = vi tri DAU xuong TUYET DOI, Y len, don vi met, roll do
//   — quy uoc module 27). Moi thao tac tra {status, skeleton (ban copy moi),
//   beforeSkeleton, before, after, unit, details, errors} + co ham undo tuong
//   ung (tra skeleton ve trang thai truoc thao tac) + stack undo qua session.
//   1. Add Bone — them xuong moi (con cua xuong dang chon, hoac root neu chua
//      chon gi), ten tu dong khong trung, do so xuong truoc/sau.
//   2. Delete Bone — xoa xuong dang chon: 2 buoc (chua confirmed thi tra
//      needsConfirm:true + danh sach con se noi lai; confirmed:true moi xoa
//      that, con noi len cha cua xuong bi xoa).
//   3. Duplicate Bone — nhan doi xuong dang chon (kem cay con neu chon),
//      ten moi khong trung, do so xuong tao them.
//   4. Mirror Bone — mirror xuong dang chon sang phia doi dien (doi ten
//      _L<->_R..., mirror vi tri qua mat phang da chon), do sai so doi xung,
//      bao xuong nao khong mirror duoc + ly do (vd xuong giua).
//   5. Rename Bone — doi ten xuong dang chon (kiem trung ten + ky tu khong
//      hop le, liet ke ten truoc/sau + danh sach tham chieu can cap nhat
//      trong clip/weight/constraint — tra `references` de integrator cap nhat).
//   6. Connect Bone — noi xuong dang chon voi cha (head con = tail cha, do
//      khoang cach truoc/sau -> ve 0); kem ham ngat noi neu da noi.
//   + undoLastSkeletonOp (stack undo) + getSkeletonTree (cay long nhau de UI
//     ve lai ngay sau thao tac) + runAllSkeletonEditorOps (chay het 6 thao tac
//     tuan tu tren xuong demo, bang trang thai + tien trinh).
// Dung lai (import, chi doc / goi, KHONG sua): module 27 (normalizeSkeleton,
//   createBone, duplicateBone, deleteBone, renameBone, connectBone,
//   disconnectBone, skeletonToTree), module 88 (mirrorBoneName,
//   mirrorPosition, mirrorEulerDeg, MIRROR_PLANES), module 95
//   (connectedGapMm, setBoneConnectedStep). Module 100 chi co rename
//   CONTROLLER (renameController), khong co rename xuong — rename xuong dung
//   module 27 renameBone (cap nhat ca parent ref + ikChains ref).
// Gioi han (noi truoc, khong giau):
//   - Vi tri xuong trong mo hinh nay la TUYET DOI (pos = vi tri the gioi):
//     connect/disconnect giu nguyen pos cua cay con theo dung mo hinh 27/95;
//     "sai so doi xung 0 mm" cua mirror la he qua truc tiep cua phep dao dau
//     truc — test do that pos truoc/sau de chung minh.
//   - Mirror chi sao chep CAY CON cua xuong duoc chon; parent cua ban mirror
//     goc giu nguyen parent goc (vd mirror upperArm_L -> upperArm_R van co
//     parent shoulder_L, giong hanh vi module 27) — muon doi ca ben thi
//     mirror tung xuong goc hoac reparent sau; xem docs.
//   - Roll giu nguyen khi mirror (quy uoc module 27: roll la xoay quanh truc
//     doc xuong, guong khong doi roll); chi rotationDeg (neu co) moi duoc
//     guong qua 88 mirrorEulerDeg.
//   - Rename: module 27 da cap nhat parent ref + ikChains ref TRONG skeleton;
//     `references` tra ve de integrator cap nhat them clip/weight/constraint
//     NGOAI skeleton (truyen vao qua `context`).
//   - KHONG DOM, KHONG three, KHONG fetch/localStorage, KHONG mutate input
//     (moi op tra ban copy moi; test kiem chung).

import {
  normalizeSkeleton,
  createBone,
  duplicateBone as duplicateBone27,
  deleteBone as deleteBone27,
  renameBone as renameBone27,
  skeletonToTree,
} from './27-bone-factory.js';
import {
  mirrorBoneName,
  mirrorPosition,
  mirrorEulerDeg,
  MIRROR_PLANES,
} from './88-auto-mirror.js';
import {
  connectedGapMm,
  setBoneConnectedStep,
} from './95-bone-setup.js';

// --- Cau truc cua so (du lieu cho integrator, khong DOM) --------------------
export const SKELETON_EDITOR_OPS_WINDOW = Object.freeze({
  id: 'skeleton-editor-ops',
  title: 'Skeleton Editor — Bổ sung 6 thao tác xương',
  tab: 'Skeleton Editor (ws-panel-skeleton, da co)',
  items: 6,
  sections: Object.freeze([
    {
      id: 'ops', title: 'Skeleton Editor Ops / Thao tác xương',
      method: 'Thao tac thuan tren skeleton (27/88/95); truoc/sau do that, undo = snapshot truoc thao tac',
      items: Object.freeze(['add', 'delete', 'duplicate', 'mirror', 'rename', 'connect']),
    },
    {
      id: 'companion', title: 'Thao tác đi kèm (không đếm vào 6)',
      method: 'disconnectSkeletonBone (ngat noi) + undoLastSkeletonOp + getSkeletonTree',
      items: Object.freeze(['disconnect', 'undo', 'tree']),
    },
  ]),
});

export const SKELETON_EDITOR_OPS = Object.freeze([
  Object.freeze({ num: 1, id: 'add', name: 'Add Bone' }),
  Object.freeze({ num: 2, id: 'delete', name: 'Delete Bone' }),
  Object.freeze({ num: 3, id: 'duplicate', name: 'Duplicate Bone' }),
  Object.freeze({ num: 4, id: 'mirror', name: 'Mirror Bone' }),
  Object.freeze({ num: 5, id: 'rename', name: 'Rename Bone' }),
  Object.freeze({ num: 6, id: 'connect', name: 'Connect Bone' }),
]);

// Ten xuong hop le: khong rong, khong khoang trang, khong / \ : * ? " < > |
// va khong ky tu dieu khien; '.' / '..' rieng cung bi cam.
const INVALID_BONE_NAME_RE = /[\s/\\:*?"<>|\x00-\x1f]/;
export function isValidBoneName(name) {
  if (typeof name !== 'string' || name === '') return { ok: false, reason: 'tên rỗng' };
  if (name === '.' || name === '..') return { ok: false, reason: `tên '${name}' không hợp lệ` };
  if (INVALID_BONE_NAME_RE.test(name)) {
    return { ok: false, reason: `tên '${name}' chứa khoảng trắng hoặc ký tự không hợp lệ (/ \\ : * ? " < > |)` };
  }
  return { ok: true, reason: null };
}

// --- Tien ich thuan ---------------------------------------------------------
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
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

function boneMap(skel) { return new Map(skel.bones.map((b) => [b.name, b])); }
function childrenOf(skel, name) { return skel.bones.filter((b) => b.parent === name); }
function subtreeNames(skel, name) {
  const out = [];
  const walk = (n) => { for (const c of childrenOf(skel, n)) { out.push(c.name); walk(c.name); } };
  walk(name);
  return out;
}
/** Ten duy nhat theo quy uoc 27: base neu chua co, khong thi base_2, _3... */
function uniqueName(skel, base) {
  const names = new Set(skel.bones.map((b) => b.name));
  if (!names.has(base)) return base;
  let i = 2;
  while (names.has(`${base}_${i}`)) i++;
  return `${base}_${i}`;
}
/** Huong xuong (quy uoc 27): toi con dau tien; neu khong co con thi tu cha
 *  toi xuong; neu khong co ca hai thi [0,1,0]. */
function boneDirectionVec(skel, boneName) {
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`không có xương '${boneName}'`);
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
function boneTailPos(skel, boneName) {
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`không có xương '${boneName}'`);
  const dir = boneDirectionVec(skel, boneName);
  return vAdd(bone.pos, vScale(dir, bone.lengthM ?? 0));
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

// ===========================================================================
// 1. ADD BONE
// ===========================================================================

/**
 * addSkeletonBone(skeleton, selectedName, opts={}) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'bones', details, errors}
 * Them xuong moi lam con cua xuong dang chon (selectedName=null/undefined thi
 * them vao root, parent=null). Ten tu dong khong trung: opts.name (neu cho
 * san, trung thi FAIL ro rang) hoac `${selected}_child` / 'bone' + hau to
 * _2, _3... Vi tri: opts.pos neu cho, khong thi tail cua cha (mac dinh cua
 * module 27 createBone). Do dai: opts.lengthM (mac dinh 0,1 m).
 * before/after = {boneCount}; details = {bone, parent, head, lengthMm}.
 */
export function addSkeletonBone(skeleton, selectedName, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
    const parent = selectedName ?? null;
    if (parent !== null) requireBone(skel0, parent, 'addSkeletonBone');
    if (opts.pos !== undefined && !isVec3(opts.pos)) {
      throw new Error('addSkeletonBone: opts.pos phải là [x, y, z] hữu hạn (m)');
    }
    if (opts.lengthM !== undefined && (!isNum(opts.lengthM) || opts.lengthM <= 0)) {
      throw new Error(`addSkeletonBone: opts.lengthM phải > 0, nhận được ${String(opts.lengthM)}`);
    }
    let name;
    if (opts.name !== undefined) {
      if (typeof opts.name !== 'string' || opts.name === '') {
        throw new Error('addSkeletonBone: opts.name phải là chuỗi không rỗng');
      }
      const v = isValidBoneName(opts.name);
      if (!v.ok) throw new Error(`addSkeletonBone: ${v.reason}`);
      if (boneMap(skel0).has(opts.name)) {
        throw new Error(`addSkeletonBone: tên xương đã tồn tại: ${opts.name}`);
      }
      name = opts.name;
    } else {
      name = uniqueName(skel0, parent !== null ? `${parent}_child` : 'bone');
    }
    const before = { boneCount: skel0.bones.length };
    const r = createBone(skel0, {
      name,
      parent,
      pos: opts.pos,
      lengthM: opts.lengthM ?? 0.1,
      rollDeg: opts.rollDeg ?? 0,
      role: opts.role ?? 'bone',
    });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'createBone thất bại');
    const created = boneMap(r.skeleton).get(name);
    const after = { boneCount: r.skeleton.bones.length, created: name };
    return okResult(r.skeleton, skel0, before, after, 'bones', {
      bone: name, parent, action: 'add',
      head: roundVec([...created.pos]), lengthMm: round3(created.lengthM * 1000),
      note: `thêm xương '${name}' dưới '${parent ?? '(root)'}' — số xương ${before.boneCount} → ${after.boneCount}`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'bones',
      { action: 'add', parent: selectedName ?? null }, e.message);
  }
}

// ===========================================================================
// 2. DELETE BONE (2 buoc: needsConfirm -> confirmed)
// ===========================================================================

/**
 * deleteSkeletonBone(skeleton, name, opts={confirmed:false}) =>
 *   Neu opts.confirmed !== true: tra {status:'needsConfirm', needsConfirm:true,
 *     skeleton: ban copy KHONG DOI, before, after:null, details} — details
 *     liet ke xuong con se duoc noi lai len cha cua xuong bi xoa
 *     (details.reparentedChildren: [{child, oldParent, newParent}]) de UI
 *     hien hop xac nhan. Khong xoa gi o buoc nay.
 *   Neu opts.confirmed === true: xoa that (module 27 deleteBone,
 *     reparentChildren=true — con noi len cha cua xuong bi xoa; xoa root thi
 *     con thanh root). before/after = {boneCount}; details.reparentedChildren
 *     la danh sach that da noi lai. Do so xuong truoc/sau.
 */
export function deleteSkeletonBone(skeleton, name, opts = {}) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = requireBone(skel0, name, 'deleteSkeletonBone');
    const kids = childrenOf(skel0, name);
    const newParent = bone0.parent ?? null;
    const reparentedChildren = kids.map((c) => ({ child: c.name, oldParent: name, newParent }));
    before = { boneCount: skel0.bones.length, bone: name, childCount: kids.length };
    if (opts.confirmed !== true) {
      return {
        status: 'needsConfirm', needsConfirm: true,
        skeleton: deepCopy(skel0), beforeSkeleton: deepCopy(skel0),
        before, after: null, unit: 'bones',
        details: {
          bone: name, parent: newParent, action: 'delete',
          children: kids.map((c) => c.name), childCount: kids.length,
          reparentedChildren,
          note: `xóa '${name}' sẽ nối lại ${kids.length} xương con lên '${newParent ?? '(root)'}' — cần xác nhận (confirmed:true)`,
        },
        errors: [],
      };
    }
    const r = deleteBone27(skel0, name, { reparentChildren: true });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'deleteBone thất bại');
    const after = { boneCount: r.skeleton.bones.length, removed: [name] };
    // Kiem chung con da noi dung cha moi.
    const verified = reparentedChildren.every((rc) => boneMap(r.skeleton).get(rc.child)?.parent === rc.newParent);
    if (!verified) throw new Error('deleteSkeletonBone: xương con không nối đúng cha mới — kiểm lại');
    return okResult(r.skeleton, skel0, before, after, 'bones', {
      bone: name, parent: newParent, action: 'delete',
      removed: [name], reparentedChildren,
      note: `đã xóa '${name}' — số xương ${before.boneCount} → ${after.boneCount}; ${reparentedChildren.length} xương con nối lại lên '${newParent ?? '(root)'}'`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'bones',
      { bone: name ?? null, action: 'delete' }, e.message);
  }
}

// ===========================================================================
// 3. DUPLICATE BONE
// ===========================================================================

/**
 * duplicateSkeletonBone(skeleton, name, opts={includeSubtree:true}) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'bones', details, errors}
 * Nhan doi xuong dang chon (module 27 duplicateBone): kem toan bo cay con
 * neu opts.includeSubtree !== false; ban sao la anh em (cung parent voi
 * xuong goc); ten moi `${name}_copy` (+ so neu trung) va tuong tu cho con.
 * opts.offset [x,y,z] (m) dich vi tri tat ca ban sao (mac dinh [0,0,0]).
 * before/after = {boneCount, created}; details.createdCount = so xuong tao
 * them (= 1 + so con neu includeSubtree).
 */
export function duplicateSkeletonBone(skeleton, name, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'duplicateSkeletonBone');
    const includeSubtree = opts.includeSubtree !== false;
    const expected = 1 + (includeSubtree ? subtreeNames(skel0, name).length : 0);
    const before = { boneCount: skel0.bones.length };
    const r = duplicateBone27(skel0, name, {
      includeSubtree,
      newName: opts.newName,
      offset: opts.offset ?? [0, 0, 0],
    });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'duplicateBone thất bại');
    const after = { boneCount: r.skeleton.bones.length, created: [...r.created] };
    if (after.boneCount - before.boneCount !== expected) {
      throw new Error(`duplicateSkeletonBone: tạo ${after.boneCount - before.boneCount} xương, kỳ vọng ${expected}`);
    }
    return okResult(r.skeleton, skel0, before, after, 'bones', {
      bone: name, action: 'duplicate', includeSubtree,
      created: [...r.created], createdCount: r.created.length,
      nameMap: r.nameMap ?? {},
      note: `nhân đôi '${name}'${includeSubtree ? ' kèm cây con' : ''} — tạo thêm ${r.created.length} xương (${before.boneCount} → ${after.boneCount})`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'bones',
      { bone: name ?? null, action: 'duplicate' }, e.message);
  }
}

// ===========================================================================
// 4. MIRROR BONE
// ===========================================================================

/**
 * mirrorSkeletonBone(skeleton, name, opts={plane:'YZ', includeSubtree:true}) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Mirror xuong dang chon sang phia doi dien qua mat phang da chon
 * (mac dinh YZ: dao X — trai/phai; XZ dao Y, XY dao Z — module 88
 * MIRROR_PLANES). Ten doi xung theo 88 mirrorBoneName (_L<->_R, .L/.R,
 * -L/-R, Left/Right, L_/R_); vi tri mirror qua 88 mirrorPosition;
 * rotationDeg (neu co) guong qua 88 mirrorEulerDeg; roll giu nguyen
 * (quy uoc 27). Xuong khong doi duoc ten thi vao details.unmirrorable
 * [{bone, reason}]:
 *   - xuong DUOC CHON khong mirror duoc (vd xuong giua 'spine') -> FAIL,
 *     skeleton giu nguyen, errors ghi ro ly do.
 *   - con trong cay khong mirror duoc -> PASS kem canh bao (details.partial
 *     = true), chi mirror cac xuong doi duoc, unmirrorable duoc liet ke.
 * Ban doi xuong da ton tai (tru khi opts.replace=true) -> FAIL ro rang.
 * Do: details.maxSymmetryErrorMm = sai so lon nhat giua vi tri ban mirror
 *   va vi tri doi xung ly tuong (phai = 0 mm tren skeleton demo).
 */
export function mirrorSkeletonBone(skeleton, name, opts = {}) {
  let skel0 = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'mirrorSkeletonBone');
    const plane = opts.plane ?? 'YZ';
    if (!MIRROR_PLANES[plane]) {
      throw new Error(`mirrorSkeletonBone: plane phải là một trong ${Object.keys(MIRROR_PLANES).join('/')}, nhận được '${plane}'`);
    }
    const includeSubtree = opts.includeSubtree !== false;
    const targets = [name, ...(includeSubtree ? subtreeNames(skel0, name) : [])];
    const nameMap = new Map();
    const unmirrorable = [];
    for (const old of targets) {
      const { name: mirrored, reason } = mirrorBoneName(old);
      if (!mirrored) unmirrorable.push({ bone: old, reason });
      else nameMap.set(old, mirrored);
    }
    const selfBad = unmirrorable.find((u) => u.bone === name);
    if (selfBad) {
      return failResult(skeleton, skel0, { boneCount: skel0.bones.length }, 'mm',
        { bone: name, action: 'mirror', plane, unmirrorable },
        `mirrorSkeletonBone: xương '${name}' không mirror được — ${selfBad.reason}`);
    }
    const existing = [...nameMap.values()].filter((n) => boneMap(skel0).has(n) && !nameMap.has(n));
    if (existing.length > 0 && !opts.replace) {
      return failResult(skeleton, skel0, { boneCount: skel0.bones.length }, 'mm',
        { bone: name, action: 'mirror', plane, unmirrorable, existing },
        `mirrorSkeletonBone: xương đối xứng đã tồn tại: ${existing.join(', ')} (dùng replace=true để ghi đè)`);
    }
    const before = { boneCount: skel0.bones.length };
    const work = deepCopy(skel0);
    if (opts.replace) {
      for (const n of existing) {
        const gone = boneMap(work).get(n);
        for (const c of childrenOf(work, n)) c.parent = gone.parent;
        work.bones = work.bones.filter((b) => b.name !== n);
      }
    }
    const created = [];
    const symmetryErrors = [];
    for (const old of targets) {
      if (!nameMap.has(old)) continue; // con khong mirror duoc -> bo qua, da bao cao
      const orig = boneMap(skel0).get(old);
      const copy = deepCopy(orig);
      copy.name = nameMap.get(old);
      copy.parent = old === name ? orig.parent : (nameMap.get(orig.parent) ?? orig.parent);
      copy.pos = mirrorPosition(orig.pos, plane);
      if (Array.isArray(orig.rotationDeg)) copy.rotationDeg = mirrorEulerDeg(orig.rotationDeg, plane);
      copy.side = copy.name.endsWith('_R') || copy.name.endsWith('.R') || copy.name.endsWith('-R') ? 'R'
        : copy.name.endsWith('_L') || copy.name.endsWith('.L') || copy.name.endsWith('-L') ? 'L' : 'C';
      work.bones.push(copy);
      created.push(copy.name);
      const expected = mirrorPosition(orig.pos, plane);
      symmetryErrors.push({ bone: copy.name, errorMm: round3(vDist(copy.pos, expected) * 1000) });
    }
    const maxSymmetryErrorMm = symmetryErrors.length === 0
      ? 0 : round3(Math.max(...symmetryErrors.map((s) => s.errorMm)));
    const after = { boneCount: work.bones.length, created: [...created] };
    return okResult(work, skel0, before, after, 'mm', {
      bone: name, action: 'mirror', plane, planeLabel: MIRROR_PLANES[plane].label,
      created, createdCount: created.length,
      unmirrorable, partial: unmirrorable.length > 0,
      symmetryErrors, maxSymmetryErrorMm,
      note: unmirrorable.length > 0
        ? `mirror '${name}' → tạo ${created.length} xương, sai số đối xứng tối đa ${maxSymmetryErrorMm} mm; ${unmirrorable.length} xương không mirror được: ${unmirrorable.map((u) => `${u.bone} (${u.reason})`).join('; ')}`
        : `mirror '${name}' → tạo ${created.length} xương, sai số đối xứng tối đa ${maxSymmetryErrorMm} mm`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, skel0 ? { boneCount: skel0.bones.length } : null, 'mm',
      { bone: name ?? null, action: 'mirror', plane: opts?.plane ?? 'YZ' }, e.message);
  }
}

// ===========================================================================
// 5. RENAME BONE
// ===========================================================================

/**
 * Quet tham chieu toi oldName trong context NGOAI skeleton:
 * context = {clips?, weights?, constraints?} (tat ca tuy chon).
 *   clips: [{name, tracks:[ten xuong...]}] hoac {clipName: [track...]}.
 *   weights: {boneName: tongWeight} hoac per-vertex {vi: {bone: w}}.
 *   constraints: [{name?, bone?, target?}].
 * Tra [{kind, ...}] — integrator cap nhat cac tham chieu nay; tham chieu
 * TRONG skeleton (parent ref cua con + ikChains) da duoc module 27
 * renameBone cap nhat san va cung duoc liet ke (kind 'parent'/'ikChain',
 * updatedInSkeleton:true).
 */
export function collectRenameReferences(skeleton, oldName, context = {}) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const refs = [];
  for (const b of skel.bones) {
    if (b.parent === oldName) refs.push({ kind: 'parent', bone: b.name, field: 'parent', updatedInSkeleton: true });
  }
  if (skel.ikChains && typeof skel.ikChains === 'object') {
    for (const [chain, c] of Object.entries(skel.ikChains)) {
      for (const k of ['root', 'mid', 'end', 'effector']) {
        if (c && c[k] === oldName) refs.push({ kind: 'ikChain', chain, field: k, updatedInSkeleton: true });
      }
    }
  }
  if (context.clips) {
    const list = Array.isArray(context.clips)
      ? context.clips
      : Object.entries(context.clips).map(([clipName, tracks]) => ({ name: clipName, tracks }));
    for (const clip of list) {
      if (!clip || !Array.isArray(clip.tracks)) continue;
      for (const t of clip.tracks) {
        if (t === oldName) refs.push({ kind: 'clip', clip: clip.name, track: t, updatedInSkeleton: false });
      }
    }
  }
  if (context.weights && typeof context.weights === 'object') {
    for (const [key, val] of Object.entries(context.weights)) {
      if (typeof val === 'number' && key === oldName) {
        refs.push({ kind: 'weight', bone: oldName, updatedInSkeleton: false });
      } else if (val && typeof val === 'object') {
        for (const bone of Object.keys(val)) {
          if (bone === oldName) refs.push({ kind: 'weight', bone: oldName, vertex: key, updatedInSkeleton: false });
        }
      }
    }
  }
  if (Array.isArray(context.constraints)) {
    for (const con of context.constraints) {
      if (!con || typeof con !== 'object') continue;
      for (const field of ['bone', 'target']) {
        if (con[field] === oldName) {
          refs.push({ kind: 'constraint', name: con.name ?? null, field, updatedInSkeleton: false });
        }
      }
    }
  }
  return refs;
}

/**
 * renameSkeletonBone(skeleton, oldName, newName, context={}) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'name', details, errors}
 * Doi ten xuong dang chon (module 27 renameBone — cap nhat ca parent ref
 * cua con + ikChains ref trong skeleton). Kiem tra truoc khi doi:
 *   - newName rong / chua ky tu khong hop le (khoang trang, / \ : * ? " < > |,
 *     ky tu dieu khien) -> FAIL + ly do.
 *   - newName da ton tai (kha xuong khac) -> FAIL + ten trung.
 *   - newName === oldName -> PASS no-op (khong doi gi).
 * before/after = {oldName, newName}; details.references = danh sach tham
 * chieu can cap nhat (trong skeleton: da cap nhat; clip/weight/constraint
 * ngoai skeleton: integrator cap nhat theo danh sach nay).
 */
export function renameSkeletonBone(skeleton, oldName, newName, context = {}) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, oldName, 'renameSkeletonBone');
    before = { oldName, newName };
    if (newName === oldName) {
      const refs = collectRenameReferences(skel0, oldName, context);
      return okResult(skel0, skel0, before, { oldName, newName }, 'name', {
        bone: oldName, action: 'rename', changed: false, references: refs,
        note: `tên '${oldName}' giữ nguyên (tên mới trùng tên cũ) — không đổi gì`,
      });
    }
    const v = isValidBoneName(newName);
    if (!v.ok) throw new Error(`renameSkeletonBone: ${v.reason}`);
    if (boneMap(skel0).has(newName)) {
      throw new Error(`renameSkeletonBone: tên xương đã tồn tại: ${newName}`);
    }
    const references = collectRenameReferences(skel0, oldName, context);
    const r = renameBone27(skel0, oldName, newName);
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'renameBone thất bại');
    const external = references.filter((x) => !x.updatedInSkeleton);
    return okResult(r.skeleton, skel0, before, { oldName, newName }, 'name', {
      bone: newName, renamedFrom: oldName, action: 'rename', changed: true,
      references, referencesInSkeleton: references.filter((x) => x.updatedInSkeleton).length,
      referencesNeedingIntegrator: external.length,
      note: `đổi tên '${oldName}' → '${newName}'; ${references.length} tham chiếu (${references.filter((x) => x.updatedInSkeleton).length} trong skeleton đã cập nhật, ${external.length} ngoài skeleton cần integrator cập nhật)`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'name',
      { bone: oldName ?? null, action: 'rename', oldName, newName: newName ?? null }, e.message);
  }
}

// ===========================================================================
// 6. CONNECT BONE (+ DISCONNECT di kem)
// ===========================================================================

/**
 * connectSkeletonBone(skeleton, name) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Noi xuong dang chon voi cha (module 95 setBoneConnectedStep -> module 27
 * connectBone): head con dich ve dung tail cha, connected=true, cay con
 * dich theo. before/after = {bone, parent, connected, gapMm} — gapMm sau
 * phai = 0 mm. Khong co cha -> FAIL ro rang. Da noi san + gap 0 -> PASS
 * no-op.
 */
export function connectSkeletonBone(skeleton, name) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = requireBone(skel0, name, 'connectSkeletonBone');
    before = boneSnapshot(skel0, name);
    const r = setBoneConnectedStep(skel0, name, true);
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'setBoneConnectedStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      bone: name, parent: before.parent, action: 'connect',
      connectedBefore: before.connected, connectedAfter: after.connected,
      gapMmBefore: before.gapMm, gapMmAfter: after.gapMm,
      note: after.gapMm === 0
        ? `đã nối '${name}' vào '${before.parent}' — khoảng cách ${before.gapMm} mm → 0 mm`
        : `ĐÃ NỐI nhưng khoảng cách còn ${after.gapMm} mm — kiểm lại`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'mm',
      { bone: name ?? null, action: 'connect' }, e.message);
  }
}

/**
 * disconnectSkeletonBone(skeleton, name) =>
 *   {status, skeleton, beforeSkeleton, before, after, unit:'mm', details, errors}
 * Ngat noi xuong dang chon voi cha (module 95 setBoneConnectedStep ->
 * module 27 disconnectBone): chi go co connected, GIU NGUYEN vi tri the
 * gioi (gapMm giu nguyen). before/after = {bone, parent, connected, gapMm}.
 */
export function disconnectSkeletonBone(skeleton, name) {
  let skel0 = null;
  let before = null;
  try {
    skel0 = normalizeSkeleton(skeleton).skeleton;
    requireBone(skel0, name, 'disconnectSkeletonBone');
    before = boneSnapshot(skel0, name);
    const r = setBoneConnectedStep(skel0, name, false);
    if (r.status !== 'pass') throw new Error(r.errors?.[0] ?? 'setBoneConnectedStep thất bại');
    const after = boneSnapshot(r.skeleton, name);
    const errMm = round3(vDist(before.head, after.head) * 1000);
    return okResult(r.skeleton, skel0, before, after, 'mm', {
      bone: name, parent: before.parent, action: 'disconnect',
      connectedBefore: before.connected, connectedAfter: after.connected,
      gapMmBefore: before.gapMm, gapMmAfter: after.gapMm,
      worldPosErrorMm: errMm,
      note: errMm === 0 ? `đã ngắt nối '${name}' — vị trí thế giới giữ nguyên (sai số 0 mm)` : `VỊ TRÍ ĐỔI ${errMm} mm — kiểm lại`,
    });
  } catch (e) {
    return failResult(skeleton, skel0, before, 'mm',
      { bone: name ?? null, action: 'disconnect' }, e.message);
  }
}

// ===========================================================================
// UNDO (snapshot + session stack)
// ===========================================================================

/**
 * undoSkeletonOp(result) — hoan tac 1 thao tac: tra skeleton ve beforeSkeleton
 * cua ket qua do (ban copy moi). Fail neu ket qua khong co beforeSkeleton.
 */
export function undoSkeletonOp(result) {
  if (!result || typeof result !== 'object' || !result.beforeSkeleton) {
    return { status: 'fail', skeleton: null, undone: null, errors: ['undoSkeletonOp: kết quả không có beforeSkeleton để hoàn tác'] };
  }
  return {
    status: 'pass', skeleton: deepCopy(result.beforeSkeleton),
    undone: result.details?.bone ?? result.details?.created?.[0] ?? result.details?.action ?? null,
    errors: [],
  };
}

/**
 * createSkeletonEditorSession(skeleton) => {skeleton, undoStack:[]}
 * Session giu skeleton hien tai + stack undo (moi muc: {label, skeleton}).
 */
export function createSkeletonEditorSession(skeleton) {
  const skel = normalizeSkeleton(skeleton ?? { bones: [] }).skeleton;
  return { skeleton: skel, undoStack: [] };
}

/**
 * applySkeletonOp(session, result, label) — day ket qua thao tac vao session:
 * neu pass thi push snapshot truoc thao tac vao undoStack, doi
 * session.skeleton sang skeleton moi. Fail / needsConfirm thi khong doi gi.
 * Tra lai result nguyen ven.
 */
export function applySkeletonOp(session, result, label = '') {
  if (!session || !Array.isArray(session.undoStack)) {
    throw new Error('applySkeletonOp: session phải tạo bằng createSkeletonEditorSession');
  }
  if (!result || typeof result !== 'object' || result.status !== 'pass' || !result.beforeSkeleton) {
    return result;
  }
  session.undoStack.push({ label: label || result.details?.action || 'op', skeleton: deepCopy(result.beforeSkeleton) });
  session.skeleton = deepCopy(result.skeleton);
  return result;
}

/**
 * undoLastSkeletonOp(session) — hoan tac thao tac CUOI trong stack undo:
 * khoi phuc session.skeleton ve snapshot truoc thao tac do. Het stack thi
 * fail ro rang. Tra {status, skeleton, undone, remaining, errors}.
 */
export function undoLastSkeletonOp(session) {
  if (!session || !Array.isArray(session.undoStack)) {
    return { status: 'fail', skeleton: null, undone: null, remaining: 0, errors: ['undoLastSkeletonOp: session không hợp lệ'] };
  }
  if (session.undoStack.length === 0) {
    return { status: 'fail', skeleton: deepCopy(session.skeleton), undone: null, remaining: 0, errors: ['undoLastSkeletonOp: không còn thao tác để hoàn tác'] };
  }
  const last = session.undoStack.pop();
  session.skeleton = deepCopy(last.skeleton);
  return {
    status: 'pass', skeleton: deepCopy(session.skeleton), undone: last.label,
    remaining: session.undoStack.length, errors: [],
  };
}

// ===========================================================================
// CAY XUONG (de UI ve lai ngay sau thao tac)
// ===========================================================================

/**
 * getSkeletonTree(skeleton) => cay long nhau {name, parent, pos, lengthMm,
 * rollDeg, connected, side, children:[...]} (dung module 27 skeletonToTree
 * roi gon node ve cac truong UI can). Nhieu root thi tra node bao
 * {name:'__forest__', children:[root...]} (quy uoc 27).
 */
export function getSkeletonTree(skeleton) {
  const tree = skeletonToTree(skeleton);
  const trim = (node) => ({
    name: node.name,
    parent: node.parent ?? null,
    pos: roundVec([...(node.pos ?? [0, 0, 0])]),
    lengthMm: round3((node.lengthM ?? 0) * 1000),
    rollDeg: round6(isNum(node.rollDeg) ? node.rollDeg : 0),
    connected: !!node.connected,
    side: node.side ?? 'C',
    children: (node.children ?? []).map(trim),
  });
  return trim(tree);
}

// ===========================================================================
// SKELETON MAU + RUN ALL
// ===========================================================================

/**
 * createDemoSkeleton106() — skeleton mau 13 xuong (nguoi 1,7 m, CHI CO BEN
 * TRAI de mirror co dich: root→hips→spine→chest→neck→head, tay trai
 * shoulder_L→upperArm_L→lowerArm_L→hand_L, chan trai upperLeg_L→lowerLeg_L
 * →foot_L). Co tinh neck dat lech 20 mm khoi tail chest (gap 20 mm,
 * connected=false) de thao tac Connect do duoc 20 → 0 mm.
 */
export function createDemoSkeleton106() {
  const bones = [
    { name: 'root', parent: null, pos: [0, 0, 0], lengthM: 0.1, rollDeg: 0 },
    { name: 'hips', parent: 'root', pos: [0, 0.95, 0], lengthM: 0.10, rollDeg: 0, connected: false },
    { name: 'spine', parent: 'hips', pos: [0, 1.05, 0], lengthM: 0.20, rollDeg: 0, connected: true },
    { name: 'chest', parent: 'spine', pos: [0, 1.25, 0], lengthM: 0.20, rollDeg: 0, connected: true },
    { name: 'neck', parent: 'chest', pos: [0, 1.47, 0], lengthM: 0.08, rollDeg: 0, connected: false },
    { name: 'head', parent: 'neck', pos: [0, 1.55, 0], lengthM: 0.22, rollDeg: 0, connected: true },
    { name: 'shoulder_L', parent: 'chest', pos: [-0.24, 1.42, 0], lengthM: 0.06, rollDeg: 0, connected: false },
    { name: 'upperArm_L', parent: 'shoulder_L', pos: [-0.24, 1.42, 0], lengthM: 0.28, rollDeg: 0, connected: true },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.24, 1.14, 0], lengthM: 0.26, rollDeg: 0, connected: true, hingeAxis: 'z', minDeg: 0, maxDeg: 145 },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.24, 0.88, 0], lengthM: 0.09, rollDeg: 0, connected: true },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.10, 0.95, 0], lengthM: 0.45, rollDeg: 0, connected: true },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [-0.10, 0.50, 0], lengthM: 0.45, rollDeg: 0, connected: true, hingeAxis: 'x', minDeg: 0, maxDeg: 135 },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [-0.10, 0.05, 0], lengthM: 0.12, rollDeg: 0, connected: true },
  ];
  return { bones };
}

/**
 * runAllSkeletonEditorOps(skeleton, opts={}) =>
 *   {status, summary, total, passed, failed, rows, progress, skeleton, session,
 *    undoStackDepth, boneCount, failedStep, errors}
 * Chay het 6 thao tac tuan tu tren 1 skeleton (mac dinh skeleton mau demo 106,
 * 13 xuong). Moi thao tac dung session (applySkeletonOp) nen co the
 * undoLastSkeletonOp sau khi chay. Dung o muc loi dau tien (giong runAll
 * module 95/105) + ghi ro failedStep. rows[i] = {num, id, name, status, detail}.
 * Luong demo (so xuong): 13 --add hand_L--> 14 --delete lowerArm_L--> 13
 *   --duplicate upperArm_L (+3)--> 16 --mirror upperArm_L (+2, 1 con khong
 *   mirror duoc)--> 18 --rename head->skull--> 18 --connect neck (20->0 mm)--> 18.
 */
export function runAllSkeletonEditorOps(skeleton, opts = {}) {
  const start = skeleton ? normalizeSkeleton(skeleton).skeleton : createDemoSkeleton106();
  const session = createSkeletonEditorSession(start);
  const demoContext = {
    clips: [{ name: 'Walk', tracks: ['head', 'hand_L'] }],
    weights: { head: 0.9, hand_L: 0.5 },
    constraints: [{ name: 'look_head', bone: 'head' }],
  };
  const steps = [
    ['add', 'Add Bone', () => addSkeletonBone(session.skeleton, 'hand_L')],
    ['delete', 'Delete Bone', () => deleteSkeletonBone(session.skeleton, 'lowerArm_L', { confirmed: true })],
    ['duplicate', 'Duplicate Bone', () => duplicateSkeletonBone(session.skeleton, 'upperArm_L', { includeSubtree: true })],
    ['mirror', 'Mirror Bone', () => mirrorSkeletonBone(session.skeleton, 'upperArm_L', { plane: 'YZ' })],
    ['rename', 'Rename Bone', () => renameSkeletonBone(session.skeleton, 'head', 'skull', demoContext)],
    ['connect', 'Connect Bone', () => connectSkeletonBone(session.skeleton, 'neck')],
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
    applySkeletonOp(session, r, id);
  }
  const passed = rows.filter((x) => x.status === 'pass').length;
  const failed = rows.length - passed;
  const progress = {
    done: rows.length, total: steps.length,
    percent: Math.round((rows.length / steps.length) * 100),
  };
  return {
    status: failedStep ? 'fail' : 'pass',
    summary: `${passed}/${steps.length} thao tác pass`,
    total: steps.length, passed, failed, rows, progress,
    skeleton: session.skeleton, session,
    undoStackDepth: session.undoStack.length,
    boneCount: session.skeleton.bones.length,
    failedStep, errors: failedStep ? [rows[rows.length - 1].detail] : [],
  };
}
