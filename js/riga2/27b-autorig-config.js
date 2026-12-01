// 27b-autorig-config.js — RIGA 2.1 (nhom A1: Bone Factory + Auto-Rig)
// Lam gi: lop Auto-Rig MO RONG tren 07 (measure) + 08 (place) + 27 (factory),
//   KHONG sua 07/08: autoBonePlacement (ke ca uoc luong lengthM tu landmark),
//   autoBoneOrientation/Roll/Naming/Parenting/Connection/Mirroring,
//   autoJointAlignment, autoRestPose/autoBindPose, autoRigRepair,
//   guidedAutoRig (checklist tung buoc chay that), oneClickAutoRig,
//   templateRig(kind) cho 30 template (xem TEMPLATE_KINDS).
// Gioi han:
//   - Detection = suy tu bounding box/parts (module 07), KHONG phai AI nhan
//     dien anh/video; khong doc mesh that (khong vertices/skin/weight).
//   - AI-Assisted Rig (195) va Mesh-Based Rig (198) CHUA CO: aiAssistedRig()
//     / meshBasedRig() tra {ok:false, errors:[...]} — can AI/backend, khong gia vo.
//   - Khong co skin/weight: 177-180 (Auto Skin Binding / Weight ...) CHUA CO.
//   - Luu y L/R: module 07 suy landmark dat _L o +X khi KHONG co part box,
//     con profile 03-06 dat _L o -X. autoBonePlacement giu vi tri landmark
//     theo TEN (L/R theo nhan part box neu co); buoc naming trong
//     guidedAutoRig doi ten theo dau x (L=-X) nen sua duoc lech nay.
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Khong mutate input: moi ham tra ban copy moi (tru autoRestPose tra
//     pose map moi; autoBindPose tra {pose, skeleton}).

import { measureLandmarks, BONE_LANDMARK_MAP } from './07-measure-landmarks.js';
import { placeBones } from './08-autorig-place.js';
import {
  normalizeSkeleton, profileToSkeleton, skeletonToProfile, createBoneTemplate, createSkeleton,
  renameBone, renameBones, mirrorBone, connectBone, addBoneChain,
  validateSkeleton,
} from './27-bone-factory.js';

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function vDist(a, b) { return vLen(vSub(a, b)); }
function vNorm(a) {
  const l = vLen(a);
  if (l < 1e-12) return null;
  return [a[0] / l, a[1] / l, a[2] / l];
}
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function mirrorName(name) {
  if (name.endsWith('_L')) return name.slice(0, -2) + '_R';
  if (name.endsWith('_R')) return name.slice(0, -2) + '_L';
  return null;
}
function sideOf(name) {
  if (name.endsWith('_L')) return 'L';
  if (name.endsWith('_R')) return 'R';
  return 'C';
}

/** Lay pos [x,y,z] tu 1 landmark entry ({pos} hoac [x,y,z] tran). */
function landmarkPos(dict, name) {
  if (!dict) return null;
  const e = dict[name];
  if (!e) return null;
  if (Array.isArray(e)) return isVec3(e) ? [...e] : null;
  if (isVec3(e.pos)) return [...e.pos];
  return null;
}

/** Chuan hoa input landmarks: meshBounds {min,max} | ket qua measure | dict tran. */
function resolveMeasurements(input) {
  if (!input || typeof input !== 'object') {
    throw new Error('autoBonePlacement: cần meshBounds {min,max} hoặc kết quả measureLandmarks()');
  }
  if (isVec3(input.min) && isVec3(input.max)) return measureLandmarks(input);
  if (input.landmarks && typeof input.landmarks === 'object') return input;
  // Dict tran {landmarkName: {pos}|[x,y,z]}.
  return { landmarks: input, heightM: null };
}

// --- Auto bone placement ----------------------------------------------------

/**
 * autoBonePlacement(profile, input, opts={}) =>
 *   {ok, skeleton, warnings, measurements, scale, lengthsEstimated}
 * input: meshBounds {min,max,parts?} | ket qua measureLandmarks() | dict landmark.
 * Dat vi tri xuong tu landmark (07+08) + UOC LUONG lengthM tu khoang cach
 * landmark (vd upperArm = |elbow - shoulder|); xuong khong co landmark
 * giu vi tri/lengthM profile (scale ve chieu cao do neu biet).
 */
export function autoBonePlacement(profile, input, opts = {}) {
  try {
    if (!profile || !Array.isArray(profile.bones)) {
      throw new Error('autoBonePlacement: profile cần bones[]');
    }
    const measurements = resolveMeasurements(input);
    const placed = placeBones(profile, measurements, opts);
    const skel = profileToSkeleton(profile);
    const dict = measurements.landmarks ?? measurements;
    const scale = placed.scale ?? 1;
    const byName = new Map(skel.bones.map((b) => [b.name, b]));
    const placedByName = new Map(placed.bones.map((b) => [b.name, b]));
    const lengthsEstimated = [];
    const warnings = [...(measurements.warnings ?? []), ...placed.warnings];
    for (const bone of skel.bones) {
      const lmName = BONE_LANDMARK_MAP[bone.name];
      const hasLm = lmName ? landmarkPos(dict, lmName) !== null : false;
      if (hasLm) {
        // Vi tri landmark (placeBones da scale ve chieu cao profile).
        const pb = placedByName.get(bone.name);
        if (pb && isVec3(pb.pos)) bone.pos = [...pb.pos];
        // lengthM tu landmark cua xuong nay va xuong con dau tien.
        const kids = skel.bones.filter((b) => b.parent === bone.name);
        for (const kid of kids) {
          const kidLm = BONE_LANDMARK_MAP[kid.name];
          const p0 = landmarkPos(dict, lmName);
          const p1 = kidLm ? landmarkPos(dict, kidLm) : null;
          if (p0 && p1) {
            const len = vDist(p0, p1) * scale;
            if (len > 0.01) {
              bone.lengthM = len;
              lengthsEstimated.push(bone.name);
              break;
            }
          }
        }
      }
      // Khong co landmark: giu vi tri tuyet doi + lengthM profile (da co san).
    }
    return { ok: true, skeleton: skel, warnings, measurements, scale, lengthsEstimated };
  } catch (e) {
    return { ok: false, skeleton: null, warnings: [], measurements: null, scale: 1, lengthsEstimated: [], errors: [e.message] };
  }
}

// --- Auto orientation / roll --------------------------------------------------

function boneDirection(skel, bone) {
  const kids = skel.bones.filter((b) => b.parent === bone.name);
  if (kids.length > 0) {
    const d = vNorm(vSub(kids[0].pos, bone.pos));
    if (d) return d;
  }
  if (bone.parent) {
    const p = skel.bones.find((b) => b.name === bone.parent);
    if (p) {
      const d = vNorm(vSub(bone.pos, p.pos));
      if (d) return d;
    }
  }
  return [0, 1, 0];
}

/**
 * autoBoneOrientation(skeleton) => {ok, skeleton, adjustments}
 * Tinh rollDeg tung xuong tu huong (roll = atan2(dir.x, dir.y), do);
 * xuong hinge (hingeAxis != null) dat roll 0. Input la skeleton (pos
 * tuyet doi); dung profileToSkeleton(profile) de doi tu profile truoc.
 */
export function autoBoneOrientation(skeleton) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const adjustments = [];
    for (const bone of skel.bones) {
      const oldRoll = bone.rollDeg;
      let next;
      if (bone.hingeAxis) next = 0;
      else {
        const dir = boneDirection(skel, bone);
        next = wrapDeg((Math.atan2(dir[0], dir[1]) * 180) / Math.PI);
      }
      if (Math.abs(wrapDeg(next - oldRoll)) > 0.01) {
        adjustments.push({ bone: bone.name, oldRollDeg: oldRoll, newRollDeg: next });
      }
      bone.rollDeg = next;
    }
    return { ok: true, skeleton: skel, adjustments, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, adjustments: [], errors: [e.message] };
  }
}

/**
 * autoBoneRoll(skeleton) => {ok, skeleton, adjusted}
 * Dat roll 0 cho xuong hinge (khuyu/goi/co tay/co chan...); xuong khac giu nguyen.
 */
export function autoBoneRoll(skeleton) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const adjusted = [];
    for (const bone of skel.bones) {
      if (bone.hingeAxis && bone.rollDeg !== 0) {
        bone.rollDeg = 0;
        adjusted.push(bone.name);
      }
    }
    return { ok: true, skeleton: skel, adjusted, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, adjusted: [], errors: [e.message] };
  }
}

// --- Auto naming / parenting / connection / mirroring --------------------------

/**
 * autoBoneNaming(skeleton, opts={}) => {ok, skeleton, renames, warnings}
 * - Ten trung -> them _2, _3...
 * - _L/_R sai dau x (quy uoc L=-X, R=+X) -> doi ten (hoan doi duoc).
 * - Xuong co |x|>0.01 nhung thieu hau to -> them _L/_R theo dau x.
 * Cap nhat ca side. Parent ref duoc renameBones cap nhat theo.
 */
export function autoBoneNaming(skeleton, opts = {}) {
  try {
    let { skeleton: skel } = normalizeSkeleton(skeleton);
    const renames = [];
    const warnings = [];
    // 1. Trung ten.
    const seen = new Set();
    const taken = new Set(skel.bones.map((b) => b.name));
    for (const b of skel.bones) {
      if (seen.has(b.name)) {
        let i = 2;
        let cand = `${b.name}_${i}`;
        while (taken.has(cand)) { i++; cand = `${b.name}_${i}`; }
        taken.add(cand);
        renames.push({ from: b.name, to: cand, reason: 'duplicate' });
        b.name = cand;
        // Parent ref tro toi ban trung nay van tro ve ban dau tien (ghi chu).
        warnings.push(`tên trùng '${renames[renames.length - 1].from}' đổi thành '${cand}'; parent ref giữ về bản đầu tiên`);
      } else seen.add(b.name);
    }
    // 2. _L/_R sai dau x + 3. thieu hau to.
    const candidates = [];
    for (const b of skel.bones) {
      const m = mirrorName(b.name);
      if (m) {
        const want = b.pos[0] < -0.01 ? '_L' : b.pos[0] > 0.01 ? '_R' : null;
        if (want && !b.name.endsWith(want)) candidates.push([b.name, m]);
      } else if (Math.abs(b.pos[0]) > 0.01) {
        const suffix = b.pos[0] < 0 ? '_L' : '_R';
        candidates.push([b.name, `${b.name}${suffix}`]);
      }
    }
    // Chi doi ten khi ten dich trong, hoac ten dich cung duoc doi di (hoan doi).
    // Ten dich da ton tai ma khong doi -> bo qua cap do + warning (khong fail
    // ca loat): truong hop nay xay ra khi landmark do (07) va suy luan mac
    // dinh lech nhau (vd arm_L do o -X, arm_R suy ra cung o -X).
    const fromSet = new Set(candidates.map(([f]) => f));
    const seenTo = new Set();
    const pairs = [];
    for (const [from, to] of candidates) {
      if (seenTo.has(to)) {
        warnings.push(`2 xương cùng muốn tên '${to}' — chỉ đổi '${from}' sau, xương còn lại giữ nguyên`);
        continue;
      }
      if (taken.has(to) && !fromSet.has(to)) {
        warnings.push(`xương '${from}' ở phía ${to.endsWith('_L') ? 'trái' : 'phải'} nhưng tên '${to}' đã tồn tại — giữ nguyên tên`);
        continue;
      }
      seenTo.add(to);
      pairs.push([from, to]);
      taken.add(to);
    }
    if (pairs.length > 0) {
      const res = renameBones(skel, pairs);
      if (!res.ok) return { ok: false, skeleton: null, renames, warnings, errors: res.errors };
      skel = res.skeleton;
      for (const { from, to } of res.renamed) renames.push({ from, to, reason: 'side' });
    }
    for (const b of skel.bones) b.side = sideOf(b.name);
    return { ok: true, skeleton: skel, renames, warnings, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, renames: [], warnings: [], errors: [e.message] };
  }
}

/**
 * autoBoneParenting(skeleton, opts={maxDist:0.5}) => {ok, skeleton, parented}
 * Gan parent cho xuong thieu parent hoac root thua (giu root dau tien):
 * chon xuong gan nhat theo khoang cach head -> tail (trong maxDist),
 * khong co thi gan ve root chinh. Khong gan xuong vao chinh cay con cua no.
 */
export function autoBoneParenting(skeleton, opts = {}) {
  try {
    const { skeleton: skel } = normalizeSkeleton(skeleton);
    const maxDist = opts.maxDist ?? 0.5;
    if (!isNum(maxDist) || maxDist <= 0) throw new Error('autoBoneParenting: maxDist phải > 0');
    const names = new Set(skel.bones.map((b) => b.name));
    let roots = skel.bones.filter((b) => !b.parent);
    if (roots.length === 0 && skel.bones.length > 0) {
      skel.bones[0].parent = null;
      roots = [skel.bones[0]];
    }
    const mainRoot = roots[0] ? roots[0].name : null;
    const descendants = (name) => {
      const out = new Set();
      const walk = (n) => {
        for (const c of skel.bones.filter((b) => b.parent === n)) {
          if (!out.has(c.name)) { out.add(c.name); walk(c.name); }
        }
      };
      walk(name);
      return out;
    };
    const parented = [];
    const needParent = skel.bones.filter((b) => {
      if (b.parent !== null && b.parent !== undefined && !names.has(b.parent)) return true;
      if (!b.parent && b.name !== mainRoot) return true;
      return false;
    });
    for (const bone of needParent) {
      const oldParent = bone.parent ?? null;
      const blocked = new Set([bone.name, ...descendants(bone.name)]);
      let best = null;
      let bestD = Infinity;
      for (const cand of skel.bones) {
        if (blocked.has(cand.name)) continue;
        const dir = boneDirection(skel, cand);
        const tail = vAdd(cand.pos, vScale(dir, cand.lengthM));
        const d = vDist(bone.pos, tail);
        if (d < bestD) { bestD = d; best = cand.name; }
      }
      let next = null;
      if (best !== null && bestD <= maxDist) next = best;
      else if (mainRoot && bone.name !== mainRoot) next = mainRoot;
      if (next !== null && next !== bone.parent) {
        bone.parent = next;
        parented.push({ bone: bone.name, oldParent, newParent: next, distanceM: bestD });
      } else if (next === null && bone.parent) {
        bone.parent = null;
        parented.push({ bone: bone.name, oldParent, newParent: null, distanceM: bestD });
      }
    }
    return { ok: true, skeleton: skel, parented, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, parented: [], errors: [e.message] };
  }
}

/**
 * autoBoneConnection(skeleton, opts={tolerance:0.02}) => {ok, skeleton, connected}
 * Noi cac xuong co head nam gan tail parent (trong tolerance): snap head
 * ve tail + connected=true (dung connectBone cua 27).
 */
export function autoBoneConnection(skeleton, opts = {}) {
  try {
    let { skeleton: skel } = normalizeSkeleton(skeleton);
    const tolerance = opts.tolerance ?? 0.02;
    if (!isNum(tolerance) || tolerance < 0) throw new Error('autoBoneConnection: tolerance phải >= 0');
    const connected = [];
    const byName = new Map(skel.bones.map((b) => [b.name, b]));
    for (const bone of [...skel.bones]) {
      if (!bone.parent || !byName.has(bone.parent)) continue;
      const p = byName.get(bone.parent);
      const dir = vNorm(vSub(bone.pos, p.pos));
      if (!dir) continue;
      const tail = vAdd(p.pos, vScale(dir, p.lengthM));
      const d = vDist(bone.pos, tail);
      if (d <= tolerance) {
        const res = connectBone(skel, bone.name);
        if (!res.ok) return { ok: false, skeleton: null, connected, errors: res.errors };
        skel = res.skeleton;
        connected.push({ bone: bone.name, distanceM: d });
      }
    }
    return { ok: true, skeleton: skel, connected, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, connected: [], errors: [e.message] };
  }
}

/**
 * autoBoneMirroring(skeleton) => {ok, skeleton, created}
 * Voi moi xuong _L/_R chua co ban doi xung, tao ban guong (ca cay con)
 * bang mirrorBone cua 27. Xuong trung tam (khong hau to) khong guong.
 */
export function autoBoneMirroring(skeleton) {
  try {
    let { skeleton: skel } = normalizeSkeleton(skeleton);
    const created = [];
    const warnings = [];
    // Quet nhieu vong: moi vong guong 1 goc cay con thieu doi xung.
    for (let round = 0; round < 10; round++) {
      const names = new Set(skel.bones.map((b) => b.name));
      const missing = skel.bones.filter((b) => {
        const m = mirrorName(b.name);
        return m && !names.has(m);
      });
      if (missing.length === 0) break;
      // Chi guong goc cay: parent khong nam trong danh sach thieu.
      const missingNames = new Set(missing.map((b) => b.name));
      const roots = missing.filter((b) => !b.parent || !missingNames.has(b.parent));
      let progressed = false;
      for (const r of roots) {
        const res = mirrorBone(skel, r.name, { mirrorSubtree: true });
        if (!res.ok) { warnings.push(...res.errors); continue; }
        skel = res.skeleton;
        created.push(...res.created);
        progressed = true;
      }
      if (!progressed) break;
    }
    return { ok: true, skeleton: skel, created, warnings, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, created: [], errors: [e.message] };
  }
}

/**
 * autoJointAlignment(skeleton, opts={}) => {ok, skeleton, adjustments}
 * Can khop: snap moi xuong connected ve dung tail parent (connectBone),
 * ghi khoang cach da can. Xuong khong connected khong doi.
 */
export function autoJointAlignment(skeleton, opts = {}) {
  try {
    let { skeleton: skel } = normalizeSkeleton(skeleton);
    const adjustments = [];
    const byName = new Map(skel.bones.map((b) => [b.name, b]));
    for (const bone of [...skel.bones]) {
      if (!bone.connected || !bone.parent || !byName.has(bone.parent)) continue;
      const p = byName.get(bone.parent);
      const dir = vNorm(vSub(bone.pos, p.pos));
      if (!dir) continue;
      const tail = vAdd(p.pos, vScale(dir, p.lengthM));
      const d = vDist(bone.pos, tail);
      if (d > 1e-9) {
        const res = connectBone(skel, bone.name);
        if (!res.ok) return { ok: false, skeleton: null, adjustments, errors: res.errors };
        skel = res.skeleton;
        adjustments.push({ bone: bone.name, distanceM: d });
      }
    }
    return { ok: true, skeleton: skel, adjustments, errors: [] };
  } catch (e) {
    return { ok: false, skeleton: null, adjustments: [], errors: [e.message] };
  }
}

// --- Rest / bind pose -----------------------------------------------------------

/**
 * autoRestPose(skeleton) => pose map {boneName: {rotDeg:[0,0,0], pos:[...]}}
 * Rest pose = T-pose: rot 0, pos lay tu skeleton (gia dinh skeleton von
 * luu vi tri T-pose). Tra pose map TRUC TIEP (khong boc {ok}).
 */
export function autoRestPose(skeleton) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  const pose = {};
  for (const b of skel.bones) {
    pose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  }
  return pose;
}

/**
 * autoBindPose(skeleton) => {pose, skeleton}
 * Bind pose = rest pose + danh dau skeleton.bindPose=true (ban copy).
 */
export function autoBindPose(skeleton) {
  const { skeleton: skel } = normalizeSkeleton(skeleton);
  const pose = autoRestPose(skel);
  skel.bindPose = true;
  return { pose, skeleton: skel };
}

// --- Repair ---------------------------------------------------------------------

/**
 * autoRigRepair(skeleton, opts={defaultLengthM:0.1}) =>
 *   {ok, skeleton, fixes[], errors[]}
 * Sua loi validateSkeleton thuong gap: ten trung -> doi ten _2/_3...;
 * parent thieu -> gan root; length 0 -> length mac dinh (hoac khoang cach
 * toi con dau tien); vong parent -> cat (parent=null); thieu root -> dat
 * xuong dau lam root; chuoi connected dut -> snap ve tail parent.
 * Lap toi da 3 vong; errors con lai (neu co) tra ve that.
 */
export function autoRigRepair(skeleton, opts = {}) {
  const defaultLengthM = opts.defaultLengthM ?? 0.1;
  let work;
  try {
    work = normalizeSkeleton(skeleton).skeleton;
  } catch (e) {
    return { ok: false, skeleton: null, fixes: [], errors: [e.message] };
  }
  const fixes = [];
  for (let pass = 0; pass < 3; pass++) {
    const v = validateSkeleton(work);
    if (v.ok) return { ok: true, skeleton: work, fixes, errors: [] };
    let changed = false;
    // Ten trung.
    const seen = new Set();
    for (const b of work.bones) {
      if (seen.has(b.name)) {
        const taken = new Set(work.bones.map((x) => x.name));
        let i = 2;
        let cand = `${b.name}_${i}`;
        while (taken.has(cand)) { i++; cand = `${b.name}_${i}`; }
        fixes.push(`đổi tên trùng '${b.name}' -> '${cand}'`);
        b.name = cand;
        changed = true;
      } else seen.add(b.name);
    }
    // Thieu root.
    let roots = work.bones.filter((b) => !b.parent);
    if (roots.length === 0 && work.bones.length > 0) {
      work.bones[0].parent = null;
      fixes.push(`đặt '${work.bones[0].name}' làm root (thiếu root)`);
      changed = true;
      roots = [work.bones[0]];
    }
    const rootName = roots[0] ? roots[0].name : null;
    const names = new Set(work.bones.map((b) => b.name));
    // Parent thieu.
    for (const b of work.bones) {
      if (b.parent !== null && b.parent !== undefined && !names.has(b.parent)) {
        fixes.push(`gắn parent thiếu của '${b.name}' ('${b.parent}') -> '${rootName ?? 'null'}'`);
        b.parent = rootName;
        changed = true;
      }
    }
    // Vong parent.
    const byName = new Map(work.bones.map((b) => [b.name, b]));
    for (const b of work.bones) {
      const trail = new Set([b.name]);
      let cur = b.parent;
      let cyclic = false;
      while (cur && byName.has(cur)) {
        if (trail.has(cur)) { cyclic = true; break; }
        trail.add(cur);
        cur = byName.get(cur).parent;
      }
      if (cyclic) {
        fixes.push(`cắt vòng parent tại '${b.name}' (parent -> null)`);
        b.parent = null;
        changed = true;
      }
    }
    // lengthM <= 0.
    for (const b of work.bones) {
      if (!isNum(b.lengthM) || b.lengthM <= 0) {
        const kids = work.bones.filter((x) => x.parent === b.name);
        let len = defaultLengthM;
        if (kids.length > 0) {
          const d = vDist(b.pos, kids[0].pos);
          if (d > 0) len = d;
        }
        fixes.push(`đặt lengthM '${b.name}' (${String(b.lengthM)}) -> ${len.toFixed(3)}`);
        b.lengthM = len;
        changed = true;
      }
    }
    // Chuoi connected dut: snap.
    const broken = [];
    for (const b of work.bones) {
      if (!b.connected || !b.parent) continue;
      const p = byName.get(b.parent);
      if (!p) continue;
      const dir = vNorm(vSub(b.pos, p.pos));
      if (!dir) continue;
      const tail = vAdd(p.pos, vScale(dir, p.lengthM));
      const d = vDist(b.pos, tail);
      if (d > 1e-6) broken.push({ name: b.name, d });
    }
    for (const { name, d } of broken) {
      const res = connectBone(work, name);
      if (res.ok) {
        work = res.skeleton;
        fixes.push(`nối lại '${name}' vào tail parent (lệch ${d.toFixed(4)} m)`);
        changed = true;
      }
    }
    if (!changed) break;
  }
  const final = validateSkeleton(work);
  return { ok: final.ok, skeleton: work, fixes, errors: final.errors };
}

// --- Guided / one-click -----------------------------------------------------------

const GUIDED_STEPS = [
  ['measure', 'Measure Landmarks (07)'],
  ['place', 'Auto Bone Placement'],
  ['orient', 'Auto Bone Orientation'],
  ['naming', 'Auto Bone Naming'],
  ['parenting', 'Auto Bone Parenting'],
  ['connection', 'Auto Bone Connection'],
  ['mirroring', 'Auto Bone Mirroring'],
  ['alignment', 'Auto Joint Alignment'],
  ['restPose', 'Auto Rest Pose'],
  ['validate', 'Auto Rig Validation'],
  ['repair', 'Auto Rig Repair'],
];

/**
 * guidedAutoRig(profile, meshBounds, opts={}) =>
 *   {ok, steps, skeleton, pose, errors}
 * Chay that tung buoc, tra checklist [{id, name, status, detail}]:
 * status 'done' | 'failed' | 'skipped' (repair duoc skip khi validate da ok).
 * Dung o buoc nao thi cac buoc sau la 'skipped' + errors ghi ro.
 */
export function guidedAutoRig(profile, meshBounds, opts = {}) {
  const steps = GUIDED_STEPS.map(([id, name]) => ({ id, name, status: 'skipped', detail: '' }));
  const setStep = (id, status, detail = '') => {
    const s = steps.find((x) => x.id === id);
    if (s) { s.status = status; s.detail = detail; }
  };
  const failOut = (errors) => ({ ok: false, steps, skeleton: null, pose: null, errors });
  try {
    if (!profile || !Array.isArray(profile.bones)) {
      setStep('measure', 'failed', 'profile cần bones[]');
      return failOut(['guidedAutoRig: profile cần bones[]']);
    }
    let measurements;
    try {
      measurements = measureLandmarks(meshBounds);
      setStep('measure', 'done', `cao ${measurements.heightM.toFixed(2)} m, ${Object.keys(measurements.landmarks).length} landmark, ${measurements.warnings.length} warning`);
    } catch (e) {
      setStep('measure', 'failed', e.message);
      return failOut([e.message]);
    }
    let skel;
    const placed = autoBonePlacement(profile, measurements, opts);
    if (!placed.ok) {
      setStep('place', 'failed', (placed.errors || ['place lỗi']).join('; '));
      return failOut(placed.errors || ['place lỗi']);
    }
    skel = placed.skeleton;
    setStep('place', 'done', `${skel.bones.length} xương, ${placed.lengthsEstimated.length} length ước lượng từ landmark, scale ${placed.scale.toFixed(3)}`);
    const orient = autoBoneOrientation(skel);
    if (!orient.ok) { setStep('orient', 'failed', orient.errors.join('; ')); return failOut(orient.errors); }
    skel = orient.skeleton;
    setStep('orient', 'done', `${orient.adjustments.length} xương đổi roll`);
    const naming = autoBoneNaming(skel);
    if (!naming.ok) { setStep('naming', 'failed', naming.errors.join('; ')); return failOut(naming.errors); }
    skel = naming.skeleton;
    setStep('naming', 'done', `${naming.renames.length} lần đổi tên${naming.warnings.length ? `, ${naming.warnings.length} warning` : ''}`);
    const parenting = autoBoneParenting(skel, opts);
    if (!parenting.ok) { setStep('parenting', 'failed', parenting.errors.join('; ')); return failOut(parenting.errors); }
    skel = parenting.skeleton;
    setStep('parenting', 'done', `${parenting.parented.length} xương được gắn parent`);
    const connection = autoBoneConnection(skel, opts);
    if (!connection.ok) { setStep('connection', 'failed', connection.errors.join('; ')); return failOut(connection.errors); }
    skel = connection.skeleton;
    setStep('connection', 'done', `${connection.connected.length} xương được nối`);
    const mirroring = autoBoneMirroring(skel);
    if (!mirroring.ok) { setStep('mirroring', 'failed', mirroring.errors.join('; ')); return failOut(mirroring.errors); }
    skel = mirroring.skeleton;
    setStep('mirroring', 'done', `${mirroring.created.length} xương đối xứng được tạo`);
    const alignment = autoJointAlignment(skel);
    if (!alignment.ok) { setStep('alignment', 'failed', alignment.errors.join('; ')); return failOut(alignment.errors); }
    skel = alignment.skeleton;
    setStep('alignment', 'done', `${alignment.adjustments.length} khớp được căn lại`);
    let pose = null;
    try {
      pose = autoRestPose(skel);
      setStep('restPose', 'done', `${Object.keys(pose).length} xương, rot 0 (T-pose)`);
    } catch (e) {
      setStep('restPose', 'failed', e.message);
      return failOut([e.message]);
    }
    const validation = validateSkeleton(skel);
    if (validation.ok) {
      setStep('validate', 'done', '0 lỗi');
      setStep('repair', 'skipped', 'không cần sửa');
      return { ok: true, steps, skeleton: skel, pose, errors: [] };
    }
    setStep('validate', 'done', `${validation.errors.length} lỗi — chuyển sang repair`);
    const repaired = autoRigRepair(skel, opts);
    if (repaired.ok) {
      setStep('repair', 'done', `${repaired.fixes.length} chỗ đã sửa: ${repaired.fixes.slice(0, 3).join('; ')}${repaired.fixes.length > 3 ? '...' : ''}`);
      return { ok: true, steps, skeleton: repaired.skeleton, pose, errors: [] };
    }
    setStep('repair', 'failed', `${repaired.errors.length} lỗi còn lại: ${repaired.errors.slice(0, 3).join('; ')}`);
    return { ok: false, steps, skeleton: repaired.skeleton, pose, errors: repaired.errors };
  } catch (e) {
    return failOut([e.message]);
  }
}

/**
 * oneClickAutoRig(profile, meshBounds, opts={}) — alias cua guidedAutoRig:
 * 1 lan goi chay het pipeline (measure -> place -> ... -> validate/repair).
 * Tra {ok, skeleton, pose, steps, errors}.
 */
export function oneClickAutoRig(profile, meshBounds, opts = {}) {
  return guidedAutoRig(profile, meshBounds, opts);
}

// --- Chua co (ghi ro, khong gia vo) -----------------------------------------------

export const NOT_IMPLEMENTED = Object.freeze({
  aiAssistedRig: {
    status: 'not-implemented',
    reason: 'Cần model AI / backend suy rig từ ảnh/mesh — không có trong repo, không giả vờ bằng heuristic.',
  },
  meshBasedRig: {
    status: 'not-implemented',
    reason: 'Cần đọc mesh thật (vertices/triangles) để đặt xương theo hình dạng — module 07 chỉ đọc bounding box, không có vertices.',
  },
  autoSkinBinding: {
    status: 'not-implemented',
    reason: 'Cần mesh + skin weights thật — demo rig là rigid-segment, không có skin.',
  },
  autoWeightGeneration: {
    status: 'not-implemented',
    reason: 'Cần mesh thật để tính weight theo khoảng cách xương-đỉnh.',
  },
});

/** aiAssistedRig() — CHUA CO (can AI/backend). Tra {ok:false, errors:[...]}. */
export function aiAssistedRig() {
  return { ok: false, skeleton: null, errors: [NOT_IMPLEMENTED.aiAssistedRig.reason] };
}

/** meshBasedRig() — CHUA CO (can mesh that). Tra {ok:false, errors:[...]}. */
export function meshBasedRig() {
  return { ok: false, skeleton: null, errors: [NOT_IMPLEMENTED.meshBasedRig.reason] };
}

// --- Template rig (30 loai) -----------------------------------------------------

// Builder rieng cho cac loai khong co trong createBoneTemplate cua 27.
function buildBirdSkeleton(p) {
  const H = p.heightM ?? 1.0;
  const s = H / 1.0;
  const B = (name, parent, pos, lengthM, extra = {}) => ({
    name, parent, pos: pos.map((v) => v * s), rollDeg: 0, lengthM: lengthM * s,
    side: name.endsWith('_L') ? 'L' : name.endsWith('_R') ? 'R' : 'C',
    hingeAxis: extra.hingeAxis ?? null,
    minDeg: extra.minDeg ?? -120, maxDeg: extra.maxDeg ?? 120,
    role: 'bone', connected: false, inheritRotation: true, inheritScale: true,
  });
  const bones = [
    B('hips', null, [0, 0.55, 0], 0.12),
    B('spine', 'hips', [0, 0.67, 0], 0.12),
    B('chest', 'spine', [0, 0.79, 0], 0.12),
    B('neck', 'chest', [0, 0.91, 0.02], 0.10),
    B('head', 'neck', [0, 1.01, 0.05], 0.12),
    B('beak', 'head', [0, 0.99, 0.17], 0.08),
    B('wing_L', 'chest', [-0.15, 0.82, -0.05], 0.35),
    B('wing_L_2', 'wing_L', [-0.48, 0.86, -0.08], 0.30),
    B('wing_R', 'chest', [0.15, 0.82, -0.05], 0.35),
    B('wing_R_2', 'wing_R', [0.48, 0.86, -0.08], 0.30),
    B('tail_1', 'hips', [0, 0.55, -0.12], 0.15),
    B('tail_2', 'tail_1', [0, 0.55, -0.27], 0.12),
    B('tail_3', 'tail_2', [0, 0.55, -0.39], 0.10),
    B('upperLeg_L', 'hips', [-0.08, 0.50, 0], 0.25),
    B('lowerLeg_L', 'upperLeg_L', [-0.08, 0.25, 0], 0.22, { hingeAxis: 'x', minDeg: 0, maxDeg: 135 }),
    B('foot_L', 'lowerLeg_L', [-0.08, 0.03, 0.03], 0.10, { hingeAxis: 'x', minDeg: -45, maxDeg: 45 }),
    B('upperLeg_R', 'hips', [0.08, 0.50, 0], 0.25),
    B('lowerLeg_R', 'upperLeg_R', [0.08, 0.25, 0], 0.22, { hingeAxis: 'x', minDeg: 0, maxDeg: 135 }),
    B('foot_R', 'lowerLeg_R', [0.08, 0.03, 0.03], 0.10, { hingeAxis: 'x', minDeg: -45, maxDeg: 45 }),
  ];
  return createSkeleton(bones, {
    id: 'bird', kind: 'nonhuman', label: 'Bird', heightM: H, legCount: 2, armCount: 0,
    proportions: { headRatio: 0.12, armRatio: 0.35, legRatio: 0.55, torsoRatio: 0.24 },
    hinge: {
      knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
      ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
    },
    ikChains: {
      leg_L: { root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', effector: 'foot_L', pole: [-0.15, 0.25, 0.3] },
      leg_R: { root: 'hips', mid: 'upperLeg_R', end: 'lowerLeg_R', effector: 'foot_R', pole: [0.15, 0.25, 0.3] },
    },
    clips: ['Idle', 'Walk', 'Fly', 'Attack', 'Death'],
  });
}

function buildSnakeSkeleton(p) {
  const H = p.heightM ?? 0.3;
  let skel = createSkeleton([], {
    id: 'snake', kind: 'nonhuman', label: 'Snake', heightM: H, legCount: 0, armCount: 0,
    proportions: { headRatio: 0.08, armRatio: 0, legRatio: 0, torsoRatio: 0.92 },
    hinge: { spine: { axis: 'x', minDeg: -30, maxDeg: 30 } },
    ikChains: {},
    clips: ['Idle', 'Slither', 'Attack', 'Death'],
  });
  const chained = addBoneChain(skel, {
    namePrefix: 'spine', count: 10, segmentLength: 0.15,
    startPos: [0, 0.08, 0], direction: [0, 0, 1],
  });
  if (!chained.ok) throw new Error(`buildSnakeSkeleton: ${chained.errors.join('; ')}`);
  skel = chained.skeleton;
  const renamed = renameBone(skel, 'spine_1', 'head');
  if (!renamed.ok) throw new Error(`buildSnakeSkeleton: ${renamed.errors.join('; ')}`);
  return renamed.skeleton;
}

function buildInsectSkeleton(p) {
  const H = p.heightM ?? 0.3;
  const s = H / 0.3;
  const B = (name, parent, pos, lengthM, extra = {}) => ({
    name, parent, pos: pos.map((v) => v * s), rollDeg: 0, lengthM: lengthM * s,
    side: name.endsWith('_L') ? 'L' : name.endsWith('_R') ? 'R' : 'C',
    hingeAxis: extra.hingeAxis ?? null,
    minDeg: extra.minDeg ?? -120, maxDeg: extra.maxDeg ?? 120,
    role: 'bone', connected: false, inheritRotation: true, inheritScale: true,
  });
  const bones = [
    B('hips', null, [0, 0.18, -0.06], 0.12),
    B('chest', 'hips', [0, 0.18, 0.06], 0.10),
    B('head', 'chest', [0, 0.18, 0.16], 0.08),
    B('antenna_L', 'head', [-0.03, 0.22, 0.22], 0.08),
    B('antenna_R', 'head', [0.03, 0.22, 0.22], 0.08),
    B('wing_L', 'chest', [-0.06, 0.24, -0.02], 0.15),
    B('wing_R', 'chest', [0.06, 0.24, -0.02], 0.15),
  ];
  const legs = [
    { tag: 'FL', parent: 'chest', z: 0.10 },
    { tag: 'ML', parent: 'chest', z: 0.02 },
    { tag: 'BL', parent: 'hips', z: -0.06 },
  ];
  const ikChains = {};
  for (const leg of legs) {
    for (const side of ['L', 'R']) {
      const sign = side === 'L' ? -1 : 1;
      const tag = `${leg.tag}${side === 'L' ? 'L' : 'R'}`;
      bones.push(B(`leg_${tag}`, leg.parent, [sign * 0.10, 0.16, leg.z], 0.10, { side }));
      bones.push(B(`leg_${tag}_mid`, `leg_${tag}`, [sign * 0.18, 0.08, leg.z], 0.10,
        { hingeAxis: 'x', minDeg: -120, maxDeg: 120, side }));
      bones.push(B(`leg_${tag}_tip`, `leg_${tag}_mid`, [sign * 0.24, 0.02, leg.z + 0.02], 0.06,
        { hingeAxis: 'x', minDeg: -90, maxDeg: 90, side }));
      ikChains[`leg_${tag}`] = {
        root: leg.parent, mid: `leg_${tag}`, end: `leg_${tag}_mid`, effector: `leg_${tag}_tip`,
        pole: [sign * 0.3, 0.1, leg.z],
      };
    }
  }
  return createSkeleton(bones, {
    id: 'insect', kind: 'nonhuman', label: 'Insect', heightM: H, legCount: 6, armCount: 0,
    proportions: { headRatio: 0.2, armRatio: 0, legRatio: 0.6, torsoRatio: 0.5 },
    hinge: {
      knee: { axis: 'x', minDeg: -120, maxDeg: 120 },
      ankle: { axis: 'x', minDeg: -90, maxDeg: 90 },
    },
    ikChains,
    clips: ['Idle', 'Walk', 'Fly', 'Attack'],
  });
}

function buildCustomSkeleton(p) {
  const H = p.heightM ?? 1.8;
  const s = H / 1.8;
  const B = (name, parent, pos, lengthM) => ({
    name, parent, pos: pos.map((v) => v * s), rollDeg: 0, lengthM: lengthM * s,
    side: 'C', hingeAxis: null, minDeg: -120, maxDeg: 120,
    role: 'bone', connected: false, inheritRotation: true, inheritScale: true,
  });
  // Khung toi thieu de nguoi dung mo rong bang Bone Factory (27).
  const bones = [
    B('hips', null, [0, 0.92, 0], 0.16),
    B('spine', 'hips', [0, 1.08, 0], 0.21),
    B('chest', 'spine', [0, 1.29, 0], 0.16),
    B('neck', 'chest', [0, 1.45, 0], 0.11),
    B('head', 'neck', [0, 1.56, 0], 0.24),
  ];
  return createSkeleton(bones, {
    id: 'custom', kind: 'custom', label: 'Custom Creature', heightM: H, legCount: 0, armCount: 0,
    proportions: { headRatio: 0.13, armRatio: 0.44, legRatio: 0.53, torsoRatio: 0.30 },
    hinge: {
      elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
      knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
      wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
      ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
    },
    ikChains: {},
    clips: ['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death'],
  });
}

const HUMAN = (params = {}) => createBoneTemplate('human', params);
const MONSTER = (params = {}) => createBoneTemplate('monster', params);

const TEMPLATE_DEFS = {
  standard: { label: 'Standard Human Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8 }) },
  advanced: { label: 'Advanced Human Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, spineSegments: 2, fingers: 4, fingerSegments: 2, twist: true }) },
  game: { label: 'Game Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, headRatio: 0.14, legRatio: 0.52 }) },
  realistic: { label: 'Realistic Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, spineSegments: 3, fingers: 5, fingerSegments: 3, twist: true, jaw: true, ear: true }) },
  cartoon: { label: 'Cartoon Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.4, headRatio: 0.25, legRatio: 0.42, armRatio: 0.36, torsoRatio: 0.28 }) },
  chibi: { label: 'Chibi Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.0, headRatio: 0.33, legRatio: 0.40, armRatio: 0.32, torsoRatio: 0.25 }) },
  anime: { label: 'Anime Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.65, headRatio: 0.16, legRatio: 0.55, armRatio: 0.46 }) },
  lowpoly: { label: 'Low Poly Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, toe: false }) },
  highpoly: { label: 'High Poly Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, spineSegments: 3, fingers: 5, fingerSegments: 3, twist: true, jaw: true, ear: true, neckSegments: 2 }) },
  stylized: { label: 'Stylized Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.75, headRatio: 0.18, legRatio: 0.52 }) },
  male: { label: 'Male Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, shoulderHalfW: 0.26, hipHalfW: 0.10 }) },
  female: { label: 'Female Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.65, shoulderHalfW: 0.20, hipHalfW: 0.13 }) },
  child: { label: 'Child Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.2, headRatio: 0.20, legRatio: 0.46 }) },
  elderly: { label: 'Elderly Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.65, headRatio: 0.14, torsoRatio: 0.28, hunch: 0.03 }) },
  muscle: { label: 'Muscle Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.85, shoulderHalfW: 0.28, hipHalfW: 0.12 }) },
  slim: { label: 'Slim Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.8, shoulderHalfW: 0.19, hipHalfW: 0.09 }) },
  fat: { label: 'Fat Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.7, shoulderHalfW: 0.26, hipHalfW: 0.16, torsoRatio: 0.32 }) },
  warrior: { label: 'Warrior Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.85, shoulderHalfW: 0.27, hipHalfW: 0.12, armRatio: 0.46 }) },
  martialarts: { label: 'Martial Arts Character Rig', kind: 'human', build: () => HUMAN({ heightM: 1.75, hingeWide: true }) },
  creature: { label: 'Creature Rig', kind: 'monster', build: () => MONSTER({ heightM: 1.5, extraArms: 0, wingSegments: 0, tailSegments: 3, tailLength: 0.9, horn: true, jaw: true }) },
  quadruped: { label: 'Quadruped Rig', kind: 'quadruped', build: () => createBoneTemplate('quadruped', { heightM: 0.9 }) },
  bird: { label: 'Bird Rig', kind: 'nonhuman', build: () => buildBirdSkeleton({ heightM: 1.0 }) },
  dragon: { label: 'Dragon Rig', kind: 'monster', build: () => MONSTER({ heightM: 2.5, wingSegments: 2, wingLength: 1.6, tailSegments: 4, tailLength: 1.8, horn: true, neckSegments: 2 }) },
  monster: { label: 'Monster Rig', kind: 'monster', build: () => MONSTER({ heightM: 2.4 }) },
  robot: { label: 'Robot Rig', kind: 'human', build: () => HUMAN({ heightM: 1.9, hingeStiff: true }) },
  mechanical: { label: 'Mechanical Rig', kind: 'human', build: () => HUMAN({ heightM: 1.9, hingeStiff: true, toe: false }) },
  snake: { label: 'Snake Rig', kind: 'nonhuman', build: () => buildSnakeSkeleton({ heightM: 0.3 }) },
  spider: { label: 'Spider Rig', kind: 'nonhuman', build: () => createBoneTemplate('spider', { heightM: 0.5 }) },
  insect: { label: 'Insect Rig', kind: 'nonhuman', build: () => buildInsectSkeleton({ heightM: 0.3 }) },
  custom: { label: 'Custom Creature Rig', kind: 'custom', build: () => buildCustomSkeleton({ heightM: 1.8 }) },
};

/** Danh sach 30 template: [{id, label, kind}]. */
export const TEMPLATE_KINDS = Object.freeze(
  Object.entries(TEMPLATE_DEFS).map(([id, def]) => ({ id, label: def.label, kind: def.kind })),
);

/** listTemplateKinds() => [id, ...] (30 id). */
export function listTemplateKinds() {
  return TEMPLATE_KINDS.map((t) => t.id);
}

/**
 * templateRig(kind) — tra PROFILE skeleton thuan theo schema CONTRACT
 * (bones+proportions+hinge+ikChains+clips), pos tuong doi cha.
 * kind: 1 trong 30 id cua TEMPLATE_KINDS. Throw neu kind khong co.
 * Gioi han: chi la profile skeleton (du lieu) — chua co control rig,
 * skin/weight, clip animation that (clip chi la ten; build clip o 13-17).
 */
export function templateRig(kind) {
  const def = TEMPLATE_DEFS[kind];
  if (!def) {
    throw new Error(`templateRig: kind không hợp lệ: ${String(kind)} (xem TEMPLATE_KINDS: ${listTemplateKinds().join(', ')})`);
  }
  const skel = def.build();
  skel.id = kind;
  skel.label = def.label;
  skel.kind = def.kind;
  const profile = skeletonToProfile(skel);
  profile.id = kind;
  profile.label = def.label;
  profile.kind = def.kind;
  return profile;
}
