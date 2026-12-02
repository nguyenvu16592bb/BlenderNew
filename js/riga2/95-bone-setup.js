// 95-bone-setup.js — RIGA 2.4 BONE SETUP WINDOW (vượt 2.060 mục)
// Lam gi: CUA SO "Bone Setup / Tao & chinh xuong" — 12 buoc logic THUAN
//   tren skeleton {bones:[...]} (pos = vi tri DAU xuong TUYET DOI, Y len,
//   don vi met, roll do — quy uoc module 27). Moi buoc la 1 ham doc lap,
//   nhan skeleton + tham so, tra {status:'pass'|'fail'|'skipped',
//   skeleton (ban copy moi), before, after, unit, details, errors} de
//   integrator noi nut/tab sau. KHONG DOM, KHONG three, KHONG fetch/
//   localStorage, KHONG mutate input.
//   1. Tao Deform Bones — tu xuong control da chon.
//   2. Tao Auxiliary Bones — helper/twist/end theo mau chon.
//   3. Dat Bone Head — nhap toa do dau xuong.
//   4. Dat Bone Tail — nhap toa do duoi xuong (doi length theo).
//   5. Dieu chinh Bone Length — keo dai theo huong xuong (mm).
//   6. Dieu chinh Bone Roll — doi roll (do).
//   7. Dat Parent — chon cha tu danh sach, chan vong lap.
//   8. Dat Connected — noi/khong noi con voi cha (khoang cach head-tail).
//   9. Dat Deform — bat/tat deform + canh bao deform khong co weight.
//   10. Kiem tra huong xuong — goc lech so voi huong chuan + huong sua.
//   11. Kiem tra doi xung — sai so vi tri/dai/roll tung cap L/R.
//   12. Kiem tra toan bo Hierarchy — vong lap, mo coi, trung ten,
//       0 do dai, parent thieu + sua tu dong.
//   + chon xuong tu danh sach/cay (selectBone) + chay het 12 buoc 1 lan
//     (runAllBoneSetupSteps: tuan tu, % tung buoc, dung o buoc loi).
// Dung lai (import, chi doc / goi, KHONG sua): module 27 (tao xuong,
//   set head/tail/length/roll, connect, skeletonToTree), module 88
//   (nhan cap trai/phai, guong Euler/vi tri), module 89 (huong xuong,
//   aim, goc giua 2 vector).
// Gioi han (noi truoc, khong giau):
//   - Buoc 9: neu khong truyen weights thi trang thai weight la 'unknown'
//     ro rang — KHONG bia rang xuong co/khong co weight.
//   - Buoc 10: "huong chuan" mac dinh = huong head -> con dau tien
//     (quy uoc module 27/89); xuong khong co aimDir va khong co con thi
//     huong chuan mac dinh [0,1,0]. Chi khi xuong da aim (co aimDir) hoac
//     caller truyen expectedDirs thi moi do duoc lech that.
//   - Buoc 11: fix mirror chi sua ban than xuong trong cap (pos/length/
//     roll), KHONG dich cay con theo — giong mirrorSkeleton module 88.
//   - Buoc 12: "mo coi" = xuong khong toi duoc tu root chinh (root dau
//     tien co parent=null); sua tu dong chi sua nhung gi co thuat toan
//     xac dinh (doi ten trung, cat vong lap, gan lai parent thieu/mo coi,
//     dat lai length 0) — xem fixHierarchy.

import {
  normalizeSkeleton,
  createBone,
  addDeformBone,
  addHelperBone,
  addEndBone,
  setBoneHead,
  setBoneTail,
  setBoneLength,
  setBoneRoll,
  connectBone,
  disconnectBone,
  skeletonToTree,
} from './27-bone-factory.js';
import {
  detectMirrorPairs,
  mirrorEulerDeg,
  mirrorPosition,
} from './88-auto-mirror.js';
import {
  boneDirectionOf,
  boneTailOf,
  angleBetweenDeg,
} from './89-bone-direction.js';

// --- helper noi bo -----------------------------------------------------------

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function round3(n) { const r = Math.round(n * 1000) / 1000; return r === 0 ? 0 : r; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vNorm(a) { const l = vLen(a); if (l < 1e-12) return null; return [a[0] / l, a[1] / l, a[2] / l]; }
function vDist(a, b) { return vLen(vSub(a, b)); }

function boneMap(skel) { return new Map(skel.bones.map((b) => [b.name, b])); }
function childrenOf(skel, name) { return skel.bones.filter((b) => b.parent === name); }

/** stepResult(status, skeleton, before, after, unit, details, errors=[]) */
function stepResult(status, skeleton, before, after, unit, details, errors = []) {
  return { status, skeleton, before, after, unit, details, errors };
}
function failStep(skeleton, before, unit, details, message) {
  return stepResult('fail', skeleton ? deepCopy(skeleton) : null, before, null, unit, details, [message]);
}

/** isDeformBone(bone) — deform khi co deform=true hoac role='deform'. */
export function isDeformBone(bone) {
  return bone && (bone.deform === true || bone.role === 'deform');
}

/** countDeformBones(skeleton) => so xuong deform hien tai. */
export function countDeformBones(skeleton) {
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('countDeformBones: skeleton cần bones[]');
  return skeleton.bones.filter(isDeformBone).length;
}

/** boneHeadPos(skeleton, name) => [x,y,z] (m) — head = pos. */
export function boneHeadPos(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`boneHeadPos: không có xương '${boneName}'`);
  return [...bone.pos];
}

/** boneTailPos(skeleton, name) => [x,y,z] (m) — tail = head + dir*lengthM. */
export function boneTailPos(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`boneTailPos: không có xương '${boneName}'`);
  return boneTailOf(skel, bone).map(round6);
}

/** boneLengthMm(skeleton, name) => do dai xuong (mm). */
export function boneLengthMm(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`boneLengthMm: không có xương '${boneName}'`);
  return round3((bone.lengthM ?? 0) * 1000);
}

// --- Danh muc 12 buoc (de UI/integrator dung) --------------------------------

export const BONE_SETUP_STEPS = Object.freeze([
  { id: 1, key: 'createDeform', name: 'Tạo Deform Bones', measure: 'số xương tạo ra + tên' },
  { id: 2, key: 'createAuxiliary', name: 'Tạo Auxiliary Bones', measure: 'số xương tạo ra + tên theo mẫu' },
  { id: 3, key: 'setHead', name: 'Đặt Bone Head', measure: 'tọa độ trước/sau (m)' },
  { id: 4, key: 'setTail', name: 'Đặt Bone Tail', measure: 'tọa độ trước/sau (m) + độ dài đổi theo (mm)' },
  { id: 5, key: 'adjustLength', name: 'Điều chỉnh Bone Length', measure: 'độ dài trước/sau (mm)' },
  { id: 6, key: 'adjustRoll', name: 'Điều chỉnh Bone Roll', measure: 'roll trước/sau (độ)' },
  { id: 7, key: 'setParent', name: 'Đặt Parent', measure: 'hierarchy sau khi đặt + chặn vòng lặp' },
  { id: 8, key: 'setConnected', name: 'Đặt Connected', measure: 'khoảng cách head con – tail cha (mm), = 0 khi connected' },
  { id: 9, key: 'setDeform', name: 'Đặt Deform', measure: 'số xương deform + cảnh báo deform không weight' },
  { id: 10, key: 'checkDirections', name: 'Kiểm tra hướng xương', measure: 'góc lệch từng xương (độ) + hướng sửa về khớp con' },
  { id: 11, key: 'checkSymmetry', name: 'Kiểm tra đối xứng', measure: 'sai số vị trí/dài/roll từng cặp L/R (mm/độ)' },
  { id: 12, key: 'checkHierarchy', name: 'Kiểm tra toàn bộ Hierarchy', measure: 'bảng lỗi (tên, loại, mức độ) + sửa tự động' },
]);

// --- Chon xuong ----------------------------------------------------------------

/**
 * selectBone(skeleton, nameOrId) => {found, bone, reason}
 * Tim theo name truoc, roi theo id (neu bone co truong id). Tra ban copy
 * cua bone; khong tim thay -> {found:false, bone:null, reason}.
 */
export function selectBone(skeleton, nameOrId) {
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('selectBone: skeleton cần bones[]');
  }
  if (typeof nameOrId !== 'string' || nameOrId === '') {
    throw new Error('selectBone: nameOrId phải là chuỗi tên/id không rỗng');
  }
  const byName = skeleton.bones.find((b) => b.name === nameOrId);
  if (byName) return { found: true, bone: deepCopy(byName), reason: null };
  const byId = skeleton.bones.find((b) => b.id === nameOrId);
  if (byId) return { found: true, bone: deepCopy(byId), reason: null };
  return { found: false, bone: null, reason: `không có xương tên/id '${nameOrId}' trong skeleton (${skeleton.bones.length} xương)` };
}

/**
 * listBones(skeleton, filter={}) => [bone...] (ban copy).
 * filter: {role?, side?, parent?, deform?} — chi loc theo truong co san.
 */
export function listBones(skeleton, filter = {}) {
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('listBones: skeleton cần bones[]');
  }
  return skeleton.bones
    .filter((b) => {
      if (filter.role !== undefined && b.role !== filter.role) return false;
      if (filter.side !== undefined && b.side !== filter.side) return false;
      if (filter.parent !== undefined && b.parent !== filter.parent) return false;
      if (filter.deform !== undefined && isDeformBone(b) !== filter.deform) return false;
      return true;
    })
    .map((b) => deepCopy(b));
}

/**
 * boneTree(skeleton) => cay long nhau {name, children:[...]} (module 27
 * skeletonToTree; nhieu root thi ve node '__forest__'). De UI ve cay xuong.
 */
export function boneTree(skeleton) {
  return skeletonToTree(skeleton);
}

// ===========================================================================
// BUOC 1 — Tao Deform Bones
// ===========================================================================

/**
 * createDeformBones(skeleton, controlNames, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Tao 1 xuong deform cho moi xuong control da chon: ten `${control}_DEF`
 * (trung ten thi `_DEF2`, `_DEF3`...), head/length/roll giong control,
 * parent = parent cua control, role 'deform'. Dung module 27 addDeformBone.
 * before = {controlCount, deformCount}; after = {created:[ten...],
 *   deformCount, totalBones}. controlNames rong -> skipped.
 */
export function createDeformBones(skeleton, controlNames, opts = {}) {
  const before = { deformCount: null, controlCount: Array.isArray(controlNames) ? controlNames.length : 0 };
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('createDeformBones: skeleton cần bones[]');
    before.deformCount = countDeformBones(skeleton);
    if (!Array.isArray(controlNames) || controlNames.length === 0) {
      return stepResult('skipped', deepCopy(skeleton), before, null, 'bones',
        { reason: 'không chọn xương control nào — không tạo xương deform', created: [] });
    }
    let skel = normalizeSkeleton(skeleton).skeleton;
    const created = [];
    const skipped = [];
    for (const controlName of controlNames) {
      const control = boneMap(skel).get(controlName);
      if (!control) {
        skipped.push({ bone: controlName, reason: `không có xương '${controlName}' trong skeleton` });
        continue;
      }
      const suffix = opts.suffix ?? '_DEF';
      let name = `${controlName}${suffix}`;
      let n = 2;
      while (boneMap(skel).has(name)) { name = `${controlName}${suffix}${n}`; n++; }
      const lengthM = isNum(control.lengthM) && control.lengthM > 0 ? control.lengthM : 0.1;
      const r = addDeformBone(skel, {
        name, parent: control.parent ?? null, pos: [...control.pos],
        lengthM, rollDeg: isNum(control.rollDeg) ? control.rollDeg : 0,
      });
      if (!r.ok) {
        skipped.push({ bone: controlName, reason: r.errors?.[0] ?? 'tạo deform thất bại' });
        continue;
      }
      skel = r.skeleton;
      created.push(name);
    }
    if (created.length === 0) {
      return failStep(skeleton, before, 'bones',
        { created: [], skipped },
        `createDeformBones: không tạo được xương deform nào — ${skipped.map((s) => s.reason).join('; ')}`);
    }
    return stepResult('pass', skel, before,
      { created, deformCount: countDeformBones(skel), totalBones: skel.bones.length },
      'bones', { created, skipped });
  } catch (e) {
    return failStep(skeleton, before, 'bones', { created: [] }, e.message);
  }
}

// ===========================================================================
// BUOC 2 — Tao Auxiliary Bones
// ===========================================================================

/** AUX_PATTERNS — mau xuong phu: ten, mo ta, cach dat. */
export const AUX_PATTERNS = Object.freeze({
  twist: { label: 'Twist — chuỗi xương xoắn dọc xương nguồn', defaultCount: 2 },
  helper: { label: 'Helper — 1 xương phụ ở giữa xương nguồn', defaultCount: 1 },
  end: { label: 'End — 1 xương cuối ở tail xương nguồn', defaultCount: 1 },
});

/**
 * createAuxiliaryBones(skeleton, sourceName, pattern, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * pattern: 'twist' (opts.count, mac dinh 2: chuoi xuong xoan doc xuong
 *   nguon, twist_i head o head + dir*length*(i-1)/count, length =
 *   length/count, parent noi chuoi, twist_1 parent = xuong nguon);
 *   'helper' (1 xuong `${src}_helper` o giua xuong nguon, length =
 *   length/2, parent = xuong nguon — module 27 addHelperBone);
 *   'end' (1 xuong `${src}_end` o tail xuong nguon, length 0.05 m,
 *   parent = xuong nguon — module 27 addEndBone).
 * Ten trung thi them hau to so (_2, _3...). pattern la -> fail ro rang.
 */
export function createAuxiliaryBones(skeleton, sourceName, pattern, opts = {}) {
  const before = { source: sourceName ?? null, pattern: pattern ?? null, totalBones: Array.isArray(skeleton?.bones) ? skeleton.bones.length : null };
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('createAuxiliaryBones: skeleton cần bones[]');
    if (typeof sourceName !== 'string' || sourceName === '') throw new Error('createAuxiliaryBones: sourceName phải là tên xương không rỗng');
    if (!AUX_PATTERNS[pattern]) {
      throw new Error(`createAuxiliaryBones: pattern phải là một trong: ${Object.keys(AUX_PATTERNS).join(', ')} — nhận được '${String(pattern)}'`);
    }
    let skel = normalizeSkeleton(skeleton).skeleton;
    const source = boneMap(skel).get(sourceName);
    if (!source) throw new Error(`createAuxiliaryBones: không có xương nguồn '${sourceName}'`);
    const dir = boneDirectionOf(skel, source);
    const lengthM = isNum(source.lengthM) && source.lengthM > 0 ? source.lengthM : 0.1;
    const created = [];
    const uniqueName = (base) => {
      let name = base; let n = 2;
      while (boneMap(skel).has(name)) { name = `${base}_${n}`; n++; }
      return name;
    };
    if (pattern === 'twist') {
      const count = opts.count ?? AUX_PATTERNS.twist.defaultCount;
      if (!Number.isInteger(count) || count < 1) throw new Error(`createAuxiliaryBones(twist): count phải là số nguyên >= 1, nhận được ${String(count)}`);
      const segLen = lengthM / count;
      let parentName = sourceName;
      for (let i = 1; i <= count; i++) {
        const name = uniqueName(`${sourceName}_twist_${i}`);
        const head = vAdd(source.pos, vScale(dir, segLen * (i - 1)));
        const r = createBone(skel, {
          name, parent: parentName, pos: head.map(round6), lengthM: round6(segLen),
          rollDeg: isNum(source.rollDeg) ? source.rollDeg : 0, role: 'helper',
        });
        if (!r.ok) throw new Error(`createAuxiliaryBones(twist): ${r.errors?.[0] ?? 'tạo twist thất bại'}`);
        skel = r.skeleton;
        created.push(name);
        parentName = name;
      }
    } else if (pattern === 'helper') {
      const name = uniqueName(`${sourceName}_helper`);
      const head = vAdd(source.pos, vScale(dir, lengthM / 2));
      const r = addHelperBone(skel, {
        name, parent: sourceName, pos: head.map(round6), lengthM: round6(lengthM / 2),
        rollDeg: isNum(source.rollDeg) ? source.rollDeg : 0,
      });
      if (!r.ok) throw new Error(`createAuxiliaryBones(helper): ${r.errors?.[0] ?? 'tạo helper thất bại'}`);
      skel = r.skeleton;
      created.push(name);
    } else if (pattern === 'end') {
      const tail = boneTailOf(skel, source);
      const r = addEndBone(skel, {
        parent: sourceName, pos: tail.map(round6), lengthM: opts.lengthM ?? 0.05,
      });
      if (!r.ok) throw new Error(`createAuxiliaryBones(end): ${r.errors?.[0] ?? 'tạo end thất bại'}`);
      skel = r.skeleton;
      created.push(r.skeleton.bones[r.skeleton.bones.length - 1].name);
    }
    return stepResult('pass', skel, before,
      { created, count: created.length, totalBones: skel.bones.length },
      'bones', { created, pattern });
  } catch (e) {
    return failStep(skeleton, before, 'bones', { created: [] }, e.message);
  }
}

// ===========================================================================
// BUOC 3 — Dat Bone Head
// ===========================================================================

/**
 * setBoneHeadStep(skeleton, boneName, newPos, opts={moveSubtree:true}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Dat vi tri dau xuong (nhap toa do [x,y,z] m). Dung module 27 setBoneHead
 * (mac dinh dich ca cay con theo cung delta, giu tu the tuong doi).
 * before/after = {head:[x,y,z], tail:[x,y,z], lengthMm}.
 */
export function setBoneHeadStep(skeleton, boneName, newPos, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('setBoneHeadStep: skeleton cần bones[]');
    if (!isVec3(newPos)) throw new Error('setBoneHeadStep: newPos phải là [x, y, z] hữu hạn (m)');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`setBoneHeadStep: không có xương '${boneName}'`);
    before = { bone: boneName, head: [...bone0.pos], tail: boneTailOf(skel0, bone0).map(round6), lengthMm: round3((bone0.lengthM ?? 0) * 1000) };
    const r = setBoneHead(skeleton, boneName, newPos, { moveSubtree: opts.moveSubtree ?? true });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneHead thất bại');
    const bone1 = boneMap(r.skeleton).get(boneName);
    return stepResult('pass', r.skeleton, before,
      { bone: boneName, head: [...bone1.pos], tail: boneTailOf(r.skeleton, bone1).map(round6), lengthMm: round3((bone1.lengthM ?? 0) * 1000) },
      'm', { bone: boneName, movedSubtree: opts.moveSubtree ?? true });
  } catch (e) {
    return failStep(skeleton, before, 'm', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 4 — Dat Bone Tail
// ===========================================================================

/**
 * setBoneTailStep(skeleton, boneName, newTailPos) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Dat vi tri duoi xuong (nhap toa do [x,y,z] m). Dung module 27 setBoneTail:
 * lengthM moi = |tail moi - head| (phai > 0); cac con truc tiep dich theo
 * delta tail de van noi o tail moi.
 * before/after = {head, tail, lengthMm} — lengthMm doi theo tail moi.
 */
export function setBoneTailStep(skeleton, boneName, newTailPos) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('setBoneTailStep: skeleton cần bones[]');
    if (!isVec3(newTailPos)) throw new Error('setBoneTailStep: newTailPos phải là [x, y, z] hữu hạn (m)');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`setBoneTailStep: không có xương '${boneName}'`);
    before = { bone: boneName, head: [...bone0.pos], tail: boneTailOf(skel0, bone0).map(round6), lengthMm: round3((bone0.lengthM ?? 0) * 1000) };
    const r = setBoneTail(skeleton, boneName, newTailPos);
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneTail thất bại');
    const bone1 = boneMap(r.skeleton).get(boneName);
    return stepResult('pass', r.skeleton, before,
      { bone: boneName, head: [...bone1.pos], tail: boneTailOf(r.skeleton, bone1).map(round6), lengthMm: round3((bone1.lengthM ?? 0) * 1000) },
      'm', { bone: boneName, lengthDeltaMm: round3(((bone1.lengthM ?? 0) - (bone0.lengthM ?? 0)) * 1000) });
  } catch (e) {
    return failStep(skeleton, before, 'm', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 5 — Dieu chinh Bone Length
// ===========================================================================

/**
 * adjustBoneLengthStep(skeleton, boneName, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * opts: {lengthMm} (do dai moi, mm) hoac {deltaMm} (them/bot, mm).
 * Keo dai theo huong xuong; cay con dich theo (module 27 setBoneLength,
 * shiftSubtree mac dinh true). before/after = {lengthMm} + tail.
 */
export function adjustBoneLengthStep(skeleton, boneName, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('adjustBoneLengthStep: skeleton cần bones[]');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`adjustBoneLengthStep: không có xương '${boneName}'`);
    const oldMm = round3((bone0.lengthM ?? 0) * 1000);
    let newMm;
    if (isNum(opts.lengthMm)) newMm = opts.lengthMm;
    else if (isNum(opts.deltaMm)) newMm = oldMm + opts.deltaMm;
    else throw new Error('adjustBoneLengthStep: cần opts.lengthMm (mm) hoặc opts.deltaMm (mm)');
    if (!(newMm > 0)) throw new Error(`adjustBoneLengthStep: độ dài mới phải > 0 mm, nhận được ${newMm} mm`);
    before = { bone: boneName, lengthMm: oldMm, tail: boneTailOf(skel0, bone0).map(round6) };
    const r = setBoneLength(skeleton, boneName, newMm / 1000, { shiftSubtree: opts.shiftSubtree ?? true });
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneLength thất bại');
    const bone1 = boneMap(r.skeleton).get(boneName);
    return stepResult('pass', r.skeleton, before,
      { bone: boneName, lengthMm: round3((bone1.lengthM ?? 0) * 1000), tail: boneTailOf(r.skeleton, bone1).map(round6) },
      'mm', { bone: boneName, deltaMm: round3(newMm - oldMm) });
  } catch (e) {
    return failStep(skeleton, before, 'mm', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 6 — Dieu chinh Bone Roll
// ===========================================================================

/**
 * adjustBoneRollStep(skeleton, boneName, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * opts: {rollDeg} (roll moi, do) hoac {deltaDeg} (them/bot, do).
 * Roll wrap ve (-180,180] (module 27 setBoneRoll).
 * before/after = {rollDeg}.
 */
export function adjustBoneRollStep(skeleton, boneName, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('adjustBoneRollStep: skeleton cần bones[]');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`adjustBoneRollStep: không có xương '${boneName}'`);
    const oldRoll = isNum(bone0.rollDeg) ? bone0.rollDeg : 0;
    let newRoll;
    if (isNum(opts.rollDeg)) newRoll = opts.rollDeg;
    else if (isNum(opts.deltaDeg)) newRoll = oldRoll + opts.deltaDeg;
    else throw new Error('adjustBoneRollStep: cần opts.rollDeg (độ) hoặc opts.deltaDeg (độ)');
    before = { bone: boneName, rollDeg: round6(oldRoll) };
    const r = setBoneRoll(skeleton, boneName, newRoll);
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneRoll thất bại');
    const bone1 = boneMap(r.skeleton).get(boneName);
    return stepResult('pass', r.skeleton, before,
      { bone: boneName, rollDeg: round6(bone1.rollDeg) },
      'deg', { bone: boneName, deltaDeg: round6(wrapDeg(bone1.rollDeg - oldRoll)) });
  } catch (e) {
    return failStep(skeleton, before, 'deg', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 7 — Dat Parent
// ===========================================================================

/**
 * findParentCycle(skeleton, boneName, newParent) => chuoi vong neu co, null neu khong.
 * Vong xay ra khi newParent nam trong cay con cua boneName (ke ca chinh
 * boneName): di tu newParent len theo parent, gap boneName la vong.
 */
export function findParentCycle(skeleton, boneName, newParent) {
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('findParentCycle: skeleton cần bones[]');
  if (newParent === null || newParent === undefined) return null;
  const map = boneMap(skeleton);
  const trail = [newParent];
  let cur = map.get(newParent)?.parent ?? null;
  while (cur !== null && cur !== undefined) {
    if (cur === boneName) return [...trail, cur];
    if (trail.includes(cur)) return [...trail, cur]; // vong co san trong cay
    trail.push(cur);
    cur = map.get(cur)?.parent ?? null;
  }
  return null;
}

/**
 * setBoneParentStep(skeleton, boneName, newParent) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Dat xuong cha cho xuong da chon (newParent = ten xuong cha, hoac null
 * de dua ve root). Kiem tra: xuong ton tai, cha ton tai (neu khac null),
 * cha khac chinh no, KHONG tao vong lap — vong lap thi fail voi loi ro
 * rang (ke ca chuoi vong). after.hierarchy = cay long nhau (module 27
 * skeletonToTree) + parentMap {bone: parent}.
 */
export function setBoneParentStep(skeleton, boneName, newParent) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('setBoneParentStep: skeleton cần bones[]');
    if (typeof boneName !== 'string' || boneName === '') throw new Error('setBoneParentStep: boneName phải là tên xương không rỗng');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`setBoneParentStep: không có xương '${boneName}'`);
    if (newParent !== null && newParent !== undefined && typeof newParent !== 'string') {
      throw new Error('setBoneParentStep: newParent phải là tên xương hoặc null');
    }
    before = { bone: boneName, parent: bone0.parent ?? null };
    if (newParent === boneName) {
      return failStep(skeleton, before, 'hierarchy', { bone: boneName, parent: before.parent },
        `setBoneParentStep: xương '${boneName}' không thể làm cha của chính nó`);
    }
    if (newParent !== null && newParent !== undefined && !boneMap(skel0).has(newParent)) {
      return failStep(skeleton, before, 'hierarchy', { bone: boneName, parent: before.parent },
        `setBoneParentStep: không có xương cha '${newParent}' trong skeleton`);
    }
    const cycle = findParentCycle(skel0, boneName, newParent ?? null);
    if (cycle) {
      return failStep(skeleton, before, 'hierarchy', { bone: boneName, parent: before.parent, cycle },
        `setBoneParentStep: đặt parent '${newParent}' cho '${boneName}' tạo vòng lặp: ${cycle.join(' -> ')}`);
    }
    const skel = deepCopy(skel0);
    boneMap(skel).get(boneName).parent = newParent ?? null;
    const parentMap = {};
    for (const b of skel.bones) parentMap[b.name] = b.parent ?? null;
    return stepResult('pass', skel, before,
      { bone: boneName, parent: newParent ?? null, parentMap, hierarchy: skeletonToTree(skel) },
      'hierarchy', { bone: boneName, oldParent: before.parent, newParent: newParent ?? null });
  } catch (e) {
    return failStep(skeleton, before, 'hierarchy', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 8 — Dat Connected
// ===========================================================================

/**
 * connectedGapMm(skeleton, boneName) => khoang cach head con – tail cha (mm).
 * tail cha = cha.pos + huong(cha->con) * cha.lengthM (cung cong thuc
 * validateSkeleton module 27). Khong co cha -> null (khong do duoc).
 * Head trung head cha -> null (khong xac dinh huong).
 */
export function connectedGapMm(skeleton, boneName) {
  const skel = normalizeSkeleton(skeleton).skeleton;
  const bone = boneMap(skel).get(boneName);
  if (!bone) throw new Error(`connectedGapMm: không có xương '${boneName}'`);
  if (!bone.parent) return null;
  const parent = boneMap(skel).get(bone.parent);
  if (!parent) return null;
  const dir = vNorm(vSub(bone.pos, parent.pos));
  if (!dir) return null;
  const tail = vAdd(parent.pos, vScale(dir, parent.lengthM ?? 0));
  return round3(vDist(bone.pos, tail) * 1000);
}

/**
 * setBoneConnectedStep(skeleton, boneName, connected, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Toggle noi/khong noi xuong con voi xuong cha. connected=true: module 27
 * connectBone dich head con ve dung tail cha -> gap = 0 mm. connected=
 * false: disconnectBone, chi go co, giu nguyen vi tri -> gap giu nguyen.
 * before/after = {connected, gapMm}. Khong co cha ma doi connected=true
 * thi fail ro rang.
 */
export function setBoneConnectedStep(skeleton, boneName, connected, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('setBoneConnectedStep: skeleton cần bones[]');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`setBoneConnectedStep: không có xương '${boneName}'`);
    const toleranceMm = opts.toleranceMm ?? 0.001;
    before = { bone: boneName, connected: !!bone0.connected, gapMm: connectedGapMm(skel0, boneName) };
    let r;
    if (connected) {
      if (!bone0.parent) {
        return failStep(skeleton, before, 'mm', { bone: boneName, connected: false },
          `setBoneConnectedStep: xương '${boneName}' không có parent để nối`);
      }
      r = connectBone(skeleton, boneName);
    } else {
      r = disconnectBone(skeleton, boneName);
    }
    if (!r.ok) throw new Error(r.errors?.[0] ?? 'setBoneConnected thất bại');
    const bone1 = boneMap(r.skeleton).get(boneName);
    const gapAfter = connectedGapMm(r.skeleton, boneName);
    const ok = connected ? (gapAfter !== null && gapAfter <= toleranceMm) : true;
    if (!ok) {
      return failStep(r.skeleton, before, 'mm', { bone: boneName, connected: !!bone1.connected, gapMm: gapAfter },
        `setBoneConnectedStep: đã nối nhưng head con vẫn cách tail cha ${gapAfter} mm (> ${toleranceMm} mm)`);
    }
    return stepResult('pass', r.skeleton, before,
      { bone: boneName, connected: !!bone1.connected, gapMm: gapAfter },
      'mm', { bone: boneName, toleranceMm });
  } catch (e) {
    return failStep(skeleton, before, 'mm', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 9 — Dat Deform
// ===========================================================================

/**
 * sumWeightsPerBone(weights) => {bone: tongWeight} — ho tro 2 dang:
 *   (a) {boneName: tongWeight} (so); (b) per-vertex {vi: {bone: w}}.
 */
export function sumWeightsPerBone(weights) {
  if (!weights || typeof weights !== 'object' || Array.isArray(weights)) {
    throw new Error('sumWeightsPerBone: weights phải là object {bone: weight} hoặc {vertexIndex: {bone: weight}}');
  }
  const totals = {};
  for (const [key, value] of Object.entries(weights)) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      totals[key] = (totals[key] ?? 0) + value;
    } else if (value && typeof value === 'object') {
      for (const [bone, w] of Object.entries(value)) {
        if (typeof w === 'number' && Number.isFinite(w)) totals[bone] = (totals[bone] ?? 0) + w;
      }
    } else {
      throw new Error(`sumWeightsPerBone: weight của '${key}' phải là số hoặc object {bone: weight}`);
    }
  }
  return totals;
}

/**
 * setBoneDeformStep(skeleton, boneName, deform, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Bat/tat deform cho xuong da chon: dat co `deform` (boolean) + dong bo
 * role ('deform' khi bat; 'bone' khi tat va role cu la 'deform').
 * after = {deformCount, deformBones:[ten...]}. Canh bao: xuong deform
 * khong co weight — CAN opts.weights ({bone: tong} hoac per-vertex);
 * neu KHONG co weights thi details.weightStatus='unknown' + canh bao ro
 * rang "không có dữ liệu weight — không kiểm được", KHONG bia.
 * Neu co weights: deform nao tong weight <= 0 hoac vang mat -> warnings.
 */
export function setBoneDeformStep(skeleton, boneName, deform, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('setBoneDeformStep: skeleton cần bones[]');
    if (typeof deform !== 'boolean') throw new Error('setBoneDeformStep: deform phải là boolean (true/false)');
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const bone0 = boneMap(skel0).get(boneName);
    if (!bone0) throw new Error(`setBoneDeformStep: không có xương '${boneName}'`);
    before = { bone: boneName, deform: isDeformBone(bone0), deformCount: countDeformBones(skel0) };
    const skel = deepCopy(skel0);
    const bone = boneMap(skel).get(boneName);
    bone.deform = deform;
    if (deform) bone.role = 'deform';
    else if (bone.role === 'deform') bone.role = 'bone';
    const deformBones = skel.bones.filter(isDeformBone).map((b) => b.name);
    const details = { bone: boneName, deform, deformBones };
    if (opts.weights === undefined || opts.weights === null) {
      details.weightStatus = 'unknown';
      details.warnings = [
        'không có dữ liệu weight — không kiểm được xương deform nào thiếu weight (truyền opts.weights {bone: tổng weight} hoặc {vertexIndex: {bone: weight}} để kiểm)',
      ];
      details.weightlessDeformBones = null;
    } else {
      const totals = sumWeightsPerBone(opts.weights);
      const weightless = deformBones.filter((name) => !(totals[name] > 0));
      details.weightStatus = 'checked';
      details.weightlessDeformBones = weightless;
      details.warnings = weightless.map(
        (name) => `xương deform '${name}' không có weight (tổng weight = ${totals[name] ?? 0}) — mesh sẽ không bị xương này kéo`,
      );
    }
    return stepResult('pass', skel, before,
      { bone: boneName, deform, deformCount: deformBones.length, deformBones },
      'bones', details);
  } catch (e) {
    return failStep(skeleton, before, 'bones', { bone: boneName ?? null }, e.message);
  }
}

// ===========================================================================
// BUOC 10 — Kiem tra huong xuong
// ===========================================================================

/**
 * referenceDirectionOf(skel, bone, expectedDirs) => huong chuan cua xuong:
 *   expectedDirs[bone] (neu caller truyen) > huong head -> con dau tien >
 *   huong cha -> xuong > [0,1,0] (quy uoc module 27).
 */
function referenceDirectionOf(skel, bone, expectedDirs) {
  if (expectedDirs && isVec3(expectedDirs[bone.name])) {
    const d = vNorm(expectedDirs[bone.name]);
    if (d) return d;
  }
  const kids = childrenOf(skel, bone.name);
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

/**
 * currentDirectionOf(skel, bone) => huong hien tai cua xuong:
 *   aimDir (neu da aim — module 89) > huong head -> con (KHONG dung
 *   expectedDirs: huong hien tai phai do doc lap voi huong chuan truyen
 *   vao, khong thi lech luon = 0).
 *   Xuong chua aim thi huong hien tai == huong head -> con -> lech 0
 *   khi khong co expectedDirs.
 */
function currentDirectionOf(skel, bone) {
  if (isVec3(bone.aimDir)) {
    const d = vNorm(bone.aimDir);
    if (d) return d;
  }
  return referenceDirectionOf(skel, bone, null);
}

/**
 * checkBoneDirections(skeleton, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Do goc lech (do) giua huong hien tai va huong chuan tung xuong.
 * opts: {expectedDirs?: {bone: [x,y,z]}, toleranceDeg? (mac dinh 1),
 *   fix?: boolean (mac dinh false — chi kiem tra, tra huong sua)}.
 * details.perBone = [{bone, deviationDeg, currentDir, referenceDir,
 *   misaligned, fixTarget}] — fixTarget = vi tri khop con (head con dau
 *   tien) hoac head + referenceDir*lengthM (xuong khong con).
 * status: 'pass' neu khong xuong nao lech > tolerance; 'fail' neu co
 *   (ke ca khi fix=false — de runAll dung o buoc loi). Neu fix=true:
 *   aim tung xuong lech ve fixTarget, do lai; status 'pass' neu sau
 *   sua het lech, 'fail' neu van con. CACH SUA: dat lai bone.aimDir =
 *   huong chuan (ve khop con), KHONG xoay cay con — aimBone xoay ca cay
 *   con quanh head nen con dich khoi target, do lai se lech tiep; dat
 *   aimDir thi huong truc xuong (theo module 89 boneDirectionOf) chi
 *   dung ve khop con, con giu nguyen vi tri.
 * before = {maxDeviationDeg, misaligned:[ten...]} (truoc sua);
 * after = {maxDeviationDeg, misaligned:[ten...]} (sau sua, hoac giong
 *   before neu fix=false).
 */
export function checkBoneDirections(skeleton, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('checkBoneDirections: skeleton cần bones[]');
    const toleranceDeg = opts.toleranceDeg ?? 1;
    if (!isNum(toleranceDeg) || toleranceDeg < 0) throw new Error('checkBoneDirections: toleranceDeg phải >= 0');
    const expectedDirs = opts.expectedDirs ?? null;
    const measure = (skel) => {
      const perBone = [];
      for (const bone of skel.bones) {
        const ref = referenceDirectionOf(skel, bone, expectedDirs);
        const cur = currentDirectionOf(skel, bone);
        const deviationDeg = (() => {
          const a = angleBetweenDeg(cur, ref);
          return a < 1e-4 ? 0 : round6(a); // lech < 0,0001 do la nhieu float, snap ve 0
        })();
        const kids = childrenOf(skel, bone.name);
        // fixTarget = vi tri dich cua huong sua: neu co expectedDirs rieng
        // thi dich = head + huong chuan * length; khong thi dich = head
        // khop con dau tien ("huong sua ve khop con").
        const fixTarget = (kids.length > 0 && !(expectedDirs && isVec3(expectedDirs[bone.name])))
          ? [...kids[0].pos]
          : vAdd(bone.pos, vScale(ref, isNum(bone.lengthM) && bone.lengthM > 0 ? bone.lengthM : 0.1)).map(round6);
        perBone.push({
          bone: bone.name, deviationDeg, currentDir: cur.map(round6), referenceDir: ref.map(round6),
          misaligned: deviationDeg > toleranceDeg, fixTarget,
        });
      }
      const misaligned = perBone.filter((p) => p.misaligned).map((p) => p.bone);
      const maxDeviationDeg = perBone.length ? round6(Math.max(...perBone.map((p) => p.deviationDeg))) : 0;
      return { perBone, misaligned, maxDeviationDeg };
    };
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const beforeMeasure = measure(skel0);
    before = { maxDeviationDeg: beforeMeasure.maxDeviationDeg, misaligned: beforeMeasure.misaligned, toleranceDeg };
    let skel = skel0;
    let afterMeasure = beforeMeasure;
    let fixed = [];
    if (opts.fix && beforeMeasure.misaligned.length > 0) {
      skel = deepCopy(skel0);
      const map = boneMap(skel);
      for (const entry of beforeMeasure.perBone) {
        if (!entry.misaligned) continue;
        // Dat aimDir = huong chuan (ve khop con); khong xoay cay con.
        map.get(entry.bone).aimDir = [...entry.referenceDir];
        fixed.push(entry.bone);
      }
      afterMeasure = measure(skel);
    }
    const after = { maxDeviationDeg: afterMeasure.maxDeviationDeg, misaligned: afterMeasure.misaligned, toleranceDeg };
    const status = afterMeasure.misaligned.length === 0 ? 'pass' : 'fail';
    return stepResult(status, skel, before, after, 'deg',
      { perBone: afterMeasure.perBone, misaligned: afterMeasure.misaligned, fixed, toleranceDeg },
      status === 'fail' ? [`${afterMeasure.misaligned.length} xương lệch hướng > ${toleranceDeg}°: ${afterMeasure.misaligned.join(', ')}`] : []);
  } catch (e) {
    return failStep(skeleton, before, 'deg', { perBone: [], misaligned: [] }, e.message);
  }
}

/**
 * fixBoneDirections(skeleton, opts={}) — chi sua, khong kiem tra them:
 *   dat aimDir tung xuong lech ve huong chuan (khop con) roi tra ket qua
 *   giong checkBoneDirections.
 */
export function fixBoneDirections(skeleton, opts = {}) {
  return checkBoneDirections(skeleton, { ...opts, fix: true });
}

// ===========================================================================
// BUOC 11 — Kiem tra doi xung
// ===========================================================================

/**
 * checkMirrorSymmetry(skeleton, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Dung module 88 detectMirrorPairs: tung cap L/R do 3 sai so —
 *   posErrorMm: |mirror(head_L) - head_R| (guong qua mat phang YZ, dao X);
 *   lengthDiffMm: |length_L - length_R|; rollDiffDeg: |roll_L -
 *   mirrorRoll_R| (roll guong qua module 88 mirrorEulerDeg — theo quy
 *   uoc module 88, roll guong = mirrorEulerDeg([roll,0,0])[0], tuc cap
 *   doi xung co rollDeg BANG nhau; skeleton do 88 mirrorSkeleton tao ra
 *   se do duoc 0 lech o buoc nay).
 * opts: {toleranceMm? (mac dinh 1), toleranceDeg? (mac dinh 1),
 *   plane? ('YZ' mac dinh), fix?: boolean, fixSource?: 'L'|'R' ('L')}.
 * details.pairs = [{left, right, posErrorMm, lengthDiffMm, rollDiffDeg,
 *   deviated, fixHint}] + unpaired (xuong le khong co doi xuong — ghi ro,
 *   khong tinh vao loi) + center (xuong giua).
 * status 'pass' neu khong cap nao lech qua nguong; 'fail' neu co.
 * Neu fix=true: copy phia nguon (mac dinh L) guong sang phia kia cho
 * tung cap lech, do lai; 'pass' neu sau sua het lech.
 */
export function checkMirrorSymmetry(skeleton, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('checkMirrorSymmetry: skeleton cần bones[]');
    const toleranceMm = opts.toleranceMm ?? 1;
    const toleranceDeg = opts.toleranceDeg ?? 1;
    const plane = opts.plane ?? 'YZ';
    if (!isNum(toleranceMm) || toleranceMm < 0) throw new Error('checkMirrorSymmetry: toleranceMm phải >= 0');
    if (!isNum(toleranceDeg) || toleranceDeg < 0) throw new Error('checkMirrorSymmetry: toleranceDeg phải >= 0');
    const measure = (skel) => {
      const { pairs, unpaired, center } = detectMirrorPairs(skel);
      const map = boneMap(skel);
      const measured = pairs.map(({ left, right }) => {
        const lb = map.get(left); const rb = map.get(right);
        const mirroredHead = mirrorPosition(lb.pos, plane);
        const posErrorMm = round3(vDist(mirroredHead, rb.pos) * 1000);
        const lengthDiffMm = round3(Math.abs((lb.lengthM ?? 0) - (rb.lengthM ?? 0)) * 1000);
        const mirroredRoll = mirrorEulerDeg([isNum(lb.rollDeg) ? lb.rollDeg : 0, 0, 0], plane)[0];
        const rollDiffDeg = round6(Math.abs(wrapDeg(mirroredRoll - (isNum(rb.rollDeg) ? rb.rollDeg : 0))));
        const deviated = posErrorMm > toleranceMm || lengthDiffMm > toleranceMm || rollDiffDeg > toleranceDeg;
        return {
          left, right, posErrorMm, lengthDiffMm, rollDiffDeg, deviated,
          fixHint: deviated
            ? `mirror '${left}' sang '${right}': head [${mirroredHead.map(round6).join(', ')}], length ${(lb.lengthM ?? 0) * 1000} mm, roll ${round6(mirroredRoll)}°`
            : null,
        };
      });
      const deviated = measured.filter((p) => p.deviated);
      return {
        pairs: measured, unpaired, center,
        deviatedPairs: deviated.map((p) => `${p.left}↔${p.right}`),
        maxPosErrorMm: measured.length ? round3(Math.max(...measured.map((p) => p.posErrorMm))) : 0,
        maxLengthDiffMm: measured.length ? round3(Math.max(...measured.map((p) => p.lengthDiffMm))) : 0,
        maxRollDiffDeg: measured.length ? round6(Math.max(...measured.map((p) => p.rollDiffDeg))) : 0,
      };
    };
    const skel0 = normalizeSkeleton(skeleton).skeleton;
    const beforeMeasure = measure(skel0);
    before = {
      pairCount: beforeMeasure.pairs.length,
      deviatedPairs: beforeMeasure.deviatedPairs,
      maxPosErrorMm: beforeMeasure.maxPosErrorMm,
      maxLengthDiffMm: beforeMeasure.maxLengthDiffMm,
      maxRollDiffDeg: beforeMeasure.maxRollDiffDeg,
    };
    let skel = skel0;
    let afterMeasure = beforeMeasure;
    let fixed = [];
    if (opts.fix && beforeMeasure.deviatedPairs.length > 0) {
      const fixSource = opts.fixSource ?? 'L';
      if (fixSource !== 'L' && fixSource !== 'R') throw new Error(`checkMirrorSymmetry(fix): fixSource phải là 'L' hoặc 'R', nhận được '${fixSource}'`);
      skel = deepCopy(skel0);
      const map = boneMap(skel);
      for (const pair of beforeMeasure.pairs) {
        if (!pair.deviated) continue;
        const srcName = fixSource === 'L' ? pair.left : pair.right;
        const dstName = fixSource === 'L' ? pair.right : pair.left;
        const src = map.get(srcName); const dst = map.get(dstName);
        dst.pos = mirrorPosition(src.pos, plane);
        dst.lengthM = src.lengthM;
        dst.rollDeg = mirrorEulerDeg([isNum(src.rollDeg) ? src.rollDeg : 0, 0, 0], plane)[0];
        fixed.push(`${srcName}→${dstName}`);
      }
      afterMeasure = measure(skel);
    }
    const after = {
      pairCount: afterMeasure.pairs.length,
      deviatedPairs: afterMeasure.deviatedPairs,
      maxPosErrorMm: afterMeasure.maxPosErrorMm,
      maxLengthDiffMm: afterMeasure.maxLengthDiffMm,
      maxRollDiffDeg: afterMeasure.maxRollDiffDeg,
    };
    const status = afterMeasure.deviatedPairs.length === 0 ? 'pass' : 'fail';
    return stepResult(status, skel, before, after, 'mm/deg',
      {
        pairs: afterMeasure.pairs, unpaired: afterMeasure.unpaired, center: afterMeasure.center,
        fixed, toleranceMm, toleranceDeg, plane,
      },
      status === 'fail' ? [`${afterMeasure.deviatedPairs.length} cặp lệch đối xứng: ${afterMeasure.deviatedPairs.join(', ')}`] : []);
  } catch (e) {
    return failStep(skeleton, before, 'mm/deg', { pairs: [], unpaired: [], center: [] }, e.message);
  }
}

/** fixMirrorSymmetry(skeleton, opts={}) — chi sua doi xung, tra ket qua giong checkMirrorSymmetry. */
export function fixMirrorSymmetry(skeleton, opts = {}) {
  return checkMirrorSymmetry(skeleton, { ...opts, fix: true });
}

// ===========================================================================
// BUOC 12 — Kiem tra toan bo Hierarchy
// ===========================================================================

/** HIERARCHY_ERROR_TYPES — 5 loai loi buoc 12. */
export const HIERARCHY_ERROR_TYPES = Object.freeze({
  cycle: { label: 'Vòng lặp parent', severity: 'error' },
  orphan: { label: 'Xương mồ côi (không tới được root chính)', severity: 'warn' },
  duplicate: { label: 'Xương trùng tên', severity: 'error' },
  zeroLength: { label: 'Xương 0 độ dài', severity: 'error' },
  missingParent: { label: 'Parent thiếu trong skeleton', severity: 'error' },
});

/**
 * checkHierarchy(skeleton, opts={}) =>
 *   {status, skeleton, before, after, unit, details, errors}
 * Kiem 1 bam toan bo cay xuong, tra bang loi:
 *   rows = [{bone, type, severity, message}] voi 5 loai:
 *   - cycle: chuoi parent lap lai ten (vd A -> B -> A);
 *   - orphan: xuong khong toi duoc tu root chinh (root dau tien co
 *     parent=null) — bao gom xuong duoi root phu, duoi parent thieu,
 *     trong vong lap;
 *   - duplicate: ten xuat hien > 1 lan (moi lan xuat hien sau lan dau
 *     la 1 dong loi);
 *   - zeroLength: lengthM <= 0 (hoac thieu/khong phai so);
 *   - missingParent: parent la ten khong co trong skeleton.
 * opts: {fix?: boolean, defaultLengthM?: 0.1} — fix=true thi sua tu dong
 *   (xem fixHierarchy) roi do lai; status 'pass' neu sau sua het loi
 *   muc 'error' (orphan muc 'warn' van cho pass neu fix xong con root
 *   phu? — khong: fix gan root phu ve root chinh nen het ca warn).
 * before/after = {errorCount, warnCount, rows:[...]}.
 */
export function checkHierarchy(skeleton, opts = {}) {
  let before = null;
  try {
    if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('checkHierarchy: skeleton cần bones[]');
    const measure = (skel) => {
      const rows = [];
      const names = new Map(); // name -> so lan xuat hien
      for (const b of skel.bones) names.set(b.name, (names.get(b.name) ?? 0) + 1);
      const seen = new Set();
      for (const b of skel.bones) {
        if (seen.has(b.name)) {
          rows.push({ bone: b.name, type: 'duplicate', severity: HIERARCHY_ERROR_TYPES.duplicate.severity, message: `tên '${b.name}' xuất hiện lần thứ ${names.get(b.name) > 0 ? [...skel.bones].filter((x) => x.name === b.name).indexOf(b) + 1 : '?'} trong skeleton` });
        }
        seen.add(b.name);
        if (!isNum(b.lengthM) || b.lengthM <= 0) {
          rows.push({ bone: b.name, type: 'zeroLength', severity: HIERARCHY_ERROR_TYPES.zeroLength.severity, message: `lengthM = ${String(b.lengthM)} (phải > 0)` });
        }
        if (b.parent !== null && b.parent !== undefined && !names.has(b.parent)) {
          rows.push({ bone: b.name, type: 'missingParent', severity: HIERARCHY_ERROR_TYPES.missingParent.severity, message: `parent '${b.parent}' không có trong skeleton` });
        }
      }
      // Vong lap: di chuoi parent tung xuong, gap lai ten da thay la vong.
      const firstByName = new Map();
      for (const b of skel.bones) if (!firstByName.has(b.name)) firstByName.set(b.name, b);
      const cycleReported = new Set();
      for (const b of skel.bones) {
        const trail = [b.name];
        let cur = b.parent;
        while (cur !== null && cur !== undefined && firstByName.has(cur)) {
          if (trail.includes(cur)) {
            const cycle = [...trail, cur].join(' -> ');
            if (!cycleReported.has(cycle)) {
              cycleReported.add(cycle);
              rows.push({ bone: b.name, type: 'cycle', severity: HIERARCHY_ERROR_TYPES.cycle.severity, message: `vòng parent: ${cycle}` });
            }
            break;
          }
          trail.push(cur);
          cur = firstByName.get(cur).parent;
        }
      }
      // Mo coi: khong toi duoc tu root chinh (root dau tien parent=null).
      const roots = skel.bones.filter((b) => b.parent === null || b.parent === undefined);
      if (roots.length > 0) {
        const primaryRoot = roots[0].name;
        const reachable = new Set([primaryRoot]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const b of skel.bones) {
            if (b.parent !== null && b.parent !== undefined && reachable.has(b.parent) && !reachable.has(b.name)) {
              reachable.add(b.name);
              grew = true;
            }
          }
        }
        for (const b of skel.bones) {
          if (!reachable.has(b.name)) {
            rows.push({ bone: b.name, type: 'orphan', severity: HIERARCHY_ERROR_TYPES.orphan.severity, message: `'${b.name}' không tới được root chính '${primaryRoot}'` });
          }
        }
      }
      const errorCount = rows.filter((r) => r.severity === 'error').length;
      const warnCount = rows.filter((r) => r.severity === 'warn').length;
      return { rows, errorCount, warnCount };
    };
    const skel0 = deepCopy(skeleton);
    const beforeMeasure = measure(skel0);
    before = { errorCount: beforeMeasure.errorCount, warnCount: beforeMeasure.warnCount, rows: beforeMeasure.rows };
    let skel = skel0;
    let afterMeasure = beforeMeasure;
    let fixed = [];
    if (opts.fix && (beforeMeasure.errorCount > 0 || beforeMeasure.warnCount > 0)) {
      const fixedResult = fixHierarchy(skel0, opts);
      skel = fixedResult.skeleton;
      fixed = fixedResult.fixed;
      afterMeasure = measure(skel);
    }
    const after = { errorCount: afterMeasure.errorCount, warnCount: afterMeasure.warnCount, rows: afterMeasure.rows };
    const status = after.errorCount === 0 && after.warnCount === 0 ? 'pass' : 'fail';
    return stepResult(status, skel, before, after, 'errors',
      { rows: afterMeasure.rows, fixed },
      status === 'fail'
        ? [`còn ${after.errorCount} lỗi error + ${after.warnCount} cảnh báo: ${afterMeasure.rows.map((r) => `${r.bone} (${r.type})`).join(', ')}`]
        : []);
  } catch (e) {
    return failStep(skeleton, before, 'errors', { rows: [], fixed: [] }, e.message);
  }
}

/**
 * fixHierarchy(skeleton, opts={}) => {skeleton, fixed:[mo ta...]}
 * Sua tu dong nhung gi sua duoc (theo thu tu — moi buoc deu xac dinh):
 *   1. duplicate: giu lan dau, doi ten cac lan sau thanh `name_2`,
 *      `name_3`... (parent tro toi ten cu van tro lan dau — dung);
 *   2. cycle: cat vong bang cach dat parent cua xuong bat dau chuoi vong
 *      ve root chinh (hoac null neu chua co root);
 *   3. missingParent: gan parent ve root chinh (hoac null);
 *   4. orphan: root phu (parent=null, khong phai root chinh) gan parent
 *      ve root chinh;
 *   5. zeroLength: dat lengthM = opts.defaultLengthM (mac dinh 0.1 m).
 * Tra skeleton moi + danh sach da sua (truoc/sau tung muc).
 */
export function fixHierarchy(skeleton, opts = {}) {
  if (!skeleton || !Array.isArray(skeleton.bones)) throw new Error('fixHierarchy: skeleton cần bones[]');
  const defaultLengthM = opts.defaultLengthM ?? 0.1;
  if (!isNum(defaultLengthM) || defaultLengthM <= 0) throw new Error('fixHierarchy: defaultLengthM phải > 0');
  const skel = deepCopy(skeleton);
  const fixed = [];
  const firstByName = () => {
    const m = new Map();
    for (const b of skel.bones) if (!m.has(b.name)) m.set(b.name, b);
    return m;
  };
  const primaryRootName = () => {
    const roots = skel.bones.filter((b) => b.parent === null || b.parent === undefined);
    return roots.length ? roots[0].name : null;
  };
  // 1. Trung ten.
  {
    const seen = new Map();
    for (const b of skel.bones) {
      const n = seen.get(b.name) ?? 0;
      seen.set(b.name, n + 1);
      if (n >= 1) {
        let newName = `${b.name}_${n + 1}`;
        let k = n + 1;
        while (skel.bones.some((x) => x.name === newName)) { k++; newName = `${b.name}_${k}`; }
        fixed.push(`duplicate: '${b.name}' → '${newName}'`);
        b.name = newName;
      }
    }
  }
  // 2. Vong lap — lap toi khi het (toi da N lan).
  for (let iter = 0; iter < skel.bones.length + 1; iter++) {
    const map = firstByName();
    let broke = false;
    for (const b of skel.bones) {
      const trail = [b.name];
      let cur = b.parent;
      while (cur !== null && cur !== undefined && map.has(cur)) {
        if (trail.includes(cur)) {
          const root = primaryRootName();
          const newParent = root !== null && root !== b.name ? root : null;
          fixed.push(`cycle: '${b.name}' parent '${b.parent}' → '${newParent ?? 'null (root)'}' (cắt vòng ${[...trail, cur].join(' -> ')})`);
          b.parent = newParent;
          broke = true;
          break;
        }
        trail.push(cur);
        cur = map.get(cur).parent;
      }
      if (broke) break;
    }
    if (!broke) break;
  }
  // 3. Parent thieu.
  {
    const names = new Set(skel.bones.map((b) => b.name));
    const root = primaryRootName();
    for (const b of skel.bones) {
      if (b.parent !== null && b.parent !== undefined && !names.has(b.parent)) {
        const newParent = root !== null && root !== b.name ? root : null;
        fixed.push(`missingParent: '${b.name}' parent '${b.parent}' → '${newParent ?? 'null (root)'}'`);
        b.parent = newParent;
      }
    }
  }
  // 4. Mo coi — root phu gan ve root chinh.
  {
    const root = primaryRootName();
    if (root !== null) {
      for (const b of skel.bones) {
        if ((b.parent === null || b.parent === undefined) && b.name !== root) {
          fixed.push(`orphan: root phụ '${b.name}' parent null → '${root}'`);
          b.parent = root;
        }
      }
    }
  }
  // 5. 0 do dai.
  for (const b of skel.bones) {
    if (!isNum(b.lengthM) || b.lengthM <= 0) {
      fixed.push(`zeroLength: '${b.name}' lengthM ${String(b.lengthM)} → ${defaultLengthM} m`);
      b.lengthM = defaultLengthM;
    }
  }
  return { skeleton: skel, fixed };
}

// ===========================================================================
// CHAY HET 12 BUOC 1 LAN
// ===========================================================================

/**
 * runAllBoneSetupSteps(skeleton, opts={}) =>
 *   {status, steps, stoppedAtStep, skeleton, summary, progressPct}
 * Chay tuan tu 12 buoc, moi buoc tra {step, id, name, status, progressPct
 * (%), before, after, unit, details, errors}. Dung o buoc 'fail' dau
 * tien (tra ro buoc nao loi + loi gi); buoc 'skipped' (thieu tham so
 * dau vao) thi bo qua, khong dung. progressPct = round(i/12*100).
 * opts theo tung buoc:
 *   deform: {controlNames:[...]}, aux: {source, pattern, count?},
 *   head: {bone, pos, moveSubtree?}, tail: {bone, pos},
 *   length: {bone, lengthMm?, deltaMm?}, roll: {bone, rollDeg?, deltaDeg?},
 *   parent: {bone, parent}, connected: {bone, connected},
 *   deformToggle: {bone, deform, weights?},
 *   directions: {expectedDirs?, toleranceDeg?, fix?},
 *   symmetry: {toleranceMm?, toleranceDeg?, plane?, fix?, fixSource?},
 *   hierarchy: {fix?, defaultLengthM?}.
 * Buoc 10/11/12 la kiem tra: khong co loi -> pass; co loi va fix=false
 * -> fail (dung luon); fix=true -> sua roi do lai.
 */
export function runAllBoneSetupSteps(skeleton, opts = {}) {
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('runAllBoneSetupSteps: skeleton cần bones[]');
  }
  const stepDefs = [
    { id: 1, key: 'createDeform', name: BONE_SETUP_STEPS[0].name, run: (sk) => createDeformBones(sk, opts.deform?.controlNames, opts.deform ?? {}) },
    { id: 2, key: 'createAuxiliary', name: BONE_SETUP_STEPS[1].name, run: (sk) => (opts.aux?.source && opts.aux?.pattern ? createAuxiliaryBones(sk, opts.aux.source, opts.aux.pattern, opts.aux) : stepResult('skipped', deepCopy(sk), { source: opts.aux?.source ?? null, pattern: opts.aux?.pattern ?? null }, null, 'bones', { reason: 'thiếu opts.aux.source/pattern — không tạo xương phụ', created: [] })) },
    { id: 3, key: 'setHead', name: BONE_SETUP_STEPS[2].name, run: (sk) => (opts.head?.bone && isVec3(opts.head?.pos) ? setBoneHeadStep(sk, opts.head.bone, opts.head.pos, opts.head) : stepResult('skipped', deepCopy(sk), { bone: opts.head?.bone ?? null }, null, 'm', { reason: 'thiếu opts.head.bone/pos — không đặt head' })) },
    { id: 4, key: 'setTail', name: BONE_SETUP_STEPS[3].name, run: (sk) => (opts.tail?.bone && isVec3(opts.tail?.pos) ? setBoneTailStep(sk, opts.tail.bone, opts.tail.pos) : stepResult('skipped', deepCopy(sk), { bone: opts.tail?.bone ?? null }, null, 'm', { reason: 'thiếu opts.tail.bone/pos — không đặt tail' })) },
    { id: 5, key: 'adjustLength', name: BONE_SETUP_STEPS[4].name, run: (sk) => (opts.length?.bone && (isNum(opts.length?.lengthMm) || isNum(opts.length?.deltaMm)) ? adjustBoneLengthStep(sk, opts.length.bone, opts.length) : stepResult('skipped', deepCopy(sk), { bone: opts.length?.bone ?? null }, null, 'mm', { reason: 'thiếu opts.length.bone/lengthMm|deltaMm — không chỉnh length' })) },
    { id: 6, key: 'adjustRoll', name: BONE_SETUP_STEPS[5].name, run: (sk) => (opts.roll?.bone && (isNum(opts.roll?.rollDeg) || isNum(opts.roll?.deltaDeg)) ? adjustBoneRollStep(sk, opts.roll.bone, opts.roll) : stepResult('skipped', deepCopy(sk), { bone: opts.roll?.bone ?? null }, null, 'deg', { reason: 'thiếu opts.roll.bone/rollDeg|deltaDeg — không chỉnh roll' })) },
    { id: 7, key: 'setParent', name: BONE_SETUP_STEPS[6].name, run: (sk) => (opts.parent?.bone && (typeof opts.parent?.parent === 'string' || opts.parent?.parent === null) ? setBoneParentStep(sk, opts.parent.bone, opts.parent.parent) : stepResult('skipped', deepCopy(sk), { bone: opts.parent?.bone ?? null }, null, 'hierarchy', { reason: 'thiếu opts.parent.bone/parent — không đặt parent' })) },
    { id: 8, key: 'setConnected', name: BONE_SETUP_STEPS[7].name, run: (sk) => (opts.connected?.bone && typeof opts.connected?.connected === 'boolean' ? setBoneConnectedStep(sk, opts.connected.bone, opts.connected.connected, opts.connected) : stepResult('skipped', deepCopy(sk), { bone: opts.connected?.bone ?? null }, null, 'mm', { reason: 'thiếu opts.connected.bone/connected — không đặt connected' })) },
    { id: 9, key: 'setDeform', name: BONE_SETUP_STEPS[8].name, run: (sk) => (opts.deformToggle?.bone && typeof opts.deformToggle?.deform === 'boolean' ? setBoneDeformStep(sk, opts.deformToggle.bone, opts.deformToggle.deform, opts.deformToggle) : stepResult('skipped', deepCopy(sk), { bone: opts.deformToggle?.bone ?? null }, null, 'bones', { reason: 'thiếu opts.deformToggle.bone/deform — không đặt deform' })) },
    { id: 10, key: 'checkDirections', name: BONE_SETUP_STEPS[9].name, run: (sk) => checkBoneDirections(sk, opts.directions ?? {}) },
    { id: 11, key: 'checkSymmetry', name: BONE_SETUP_STEPS[10].name, run: (sk) => checkMirrorSymmetry(sk, opts.symmetry ?? {}) },
    { id: 12, key: 'checkHierarchy', name: BONE_SETUP_STEPS[11].name, run: (sk) => checkHierarchy(sk, opts.hierarchy ?? {}) },
  ];
  const steps = [];
  let skel = deepCopy(skeleton);
  let stoppedAtStep = null;
  for (let i = 0; i < stepDefs.length; i++) {
    const def = stepDefs[i];
    const progressPct = Math.round(((i + 1) / stepDefs.length) * 100);
    const r = def.run(skel);
    if (r.skeleton) skel = r.skeleton;
    steps.push({
      step: def.id, id: def.key, name: def.name, status: r.status,
      progressPct, before: r.before, after: r.after, unit: r.unit,
      details: r.details, errors: r.errors ?? [],
    });
    if (r.status === 'fail') {
      stoppedAtStep = { step: def.id, id: def.key, name: def.name, errors: r.errors ?? [] };
      break;
    }
  }
  const passed = steps.filter((s) => s.status === 'pass').length;
  const failed = steps.filter((s) => s.status === 'fail').length;
  const skipped = steps.filter((s) => s.status === 'skipped').length;
  return {
    status: failed > 0 ? 'fail' : 'pass',
    steps,
    stoppedAtStep,
    skeleton: skel,
    summary: { passed, failed, skipped, total: stepDefs.length, ran: steps.length },
    progressPct: steps.length ? steps[steps.length - 1].progressPct : 0,
  };
}
