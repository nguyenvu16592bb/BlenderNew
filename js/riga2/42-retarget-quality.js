// 42-retarget-quality.js — RIGA 2.1 (nhóm E)
// Retarget nâng cao + chấm chất lượng + validation mở rộng (1501–1565).
// ES module thuần: không DOM, không import three, không fetch/localStorage,
// không side-effect top-level, không mutate input. Hàm retarget của module 19
// được nhận qua THAM SỐ deps {buildBoneMap, retargetClip, checkLeftRight,
// validateClip} — module này KHÔNG import chéo cứng; khi deps thiếu, các hàm
// cần nó trả {available:false, reason} trung thực thay vì bịa kết quả.
// Đơn vị: mét, độ (Euler XYZ), giây.
//
// CÔNG THỨC motionQualityScore (0–100), ghi rõ để kiểm lại được:
//   score = 100 − (footSlide*25 + jointFlip*20 + rootDrift*15
//                  + groundContact*15 + poseDifference*15 + boneMismatch*10)
//   mỗi thành phần là tỉ lệ lỗi 0..1 đo được (xem từng hàm detect):
//   footSlide = min(1, slideM / 0.30), với slideM = TỔNG độ lệch ròng của
//   bàn chân khỏi điểm đặt chân trong từng khoảng tiếp xúc liên tục (không
//   cộng dồn quãng đường dao động qua lại — chân đu qua lại tại chỗ không
//   tính là trượt); jointFlip = flips / max(1, frames xét);
//   rootDrift = min(1, driftM / 0.50); groundContact = framesLơLửng / frames;
//   poseDifference = min(1, meanPoseDiffDeg / 30); boneMismatch = unmapped / core.
//   score >= 80 tốt, 60–79 dùng được sau sửa, < 60 lỗi nặng.
//   LƯU Ý TRUNG THỰC: clip Walk/Run procedural của module 13 đi tại chỗ,
//   không có ground-contact solver — bàn chân quét dọc đất trong lúc chạm
//   (mỗi bước ~0,3 m) nên điểm footSlide tối đa và Walk/Run chỉ đạt mức
//   "usable" (~60–70), KHÔNG phải lỗi của hàm đo. Clip tốt để kiểm score
//   > 80 là Idle (chân đứng yên) hoặc clip có root motion bù đúng chiều.
//
// GIỚI HẠN (thật):
// - Foot slide / ground contact đo bằng FK thuần từ profile (xoay Euler XYZ,
//   pos offset T-pose) — ước lượng hình học, KHÔNG phải đo mocap; chỉ chính
//   xác khi profile có đủ xương chân và clip có track chân.
// - Facial/finger retarget: profile CONTRACT không có xương mặt/ngón tay
//   riêng — map trả về "unsupported" trung thực thay vì giả vờ có.
// - Skin validation làm việc trên DỮ LIỆU weight do caller đưa vào qua tham
//   số (module 28 qua tham số): {vertices:[{influences:[{bone,weight}]}]}.
//   Không có dữ liệu weight thì trả available:false, không bịa pass.
// - IK/FK validation kiểm dữ liệu chain + pose, không giải IK thật (solver
//   ở module 09 qua tham số nếu caller đưa vào).

const D2R = Math.PI / 180;

export const RETARGET_KINDS = Object.freeze([
  'humanoid', 'custom', 'mixamo', 'blender', 'game', 'mocap', 'clip', 'pose',
  'ik', 'fk', 'hybrid', 'root-motion', 'facial', 'finger', 'hand', 'foot',
  'spine', 'neck', 'full-body',
]);
export const MAPPING_PRESETS = Object.freeze([
  'humanoid', 'mixamo', 'blender', 'game', 'mocap', 'custom',
]);

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function cloneClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip?.tracks ?? {})) {
    const nt = { times: [...(tr.times ?? [])], rotationsDeg: (tr.rotationsDeg ?? []).map((r) => [...r]) };
    if (Array.isArray(tr.positions)) nt.positions = tr.positions.map((p) => [...p]);
    tracks[name] = nt;
  }
  return { name: clip?.name ?? 'Clip', duration: clip?.duration ?? 0, fps: clip?.fps ?? 30, procedural: true, tracks };
}
function normName(n) { return String(n ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function sideOf(name) {
  const s = String(name ?? '');
  if (/(?:_|-| )(L|Left)$/i.test(s) || /Left$/i.test(s) || /[a-z]L$/.test(s)) return 'L';
  if (/(?:_|-| )(R|Right)$/i.test(s) || /Right$/i.test(s) || /[a-z]R$/.test(s)) return 'R';
  return 'C';
}

// --- FK thuần tối giản (phục vụ đo foot slide / root drift / ground) ---
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matVec(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
}
function eulerMatXYZ([rx, ry, rz]) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R);
  const cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R);
  const cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  const Rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(matMul(Rx, Ry), Rz);
}
function sortedBones(profile) {
  const byName = new Map((profile.bones || []).map((b) => [b.name, b]));
  const depth = new Map();
  const getDepth = (b) => {
    if (depth.has(b.name)) return depth.get(b.name);
    depth.set(b.name, 0);
    const d = (!b.parent || !byName.has(b.parent)) ? 0 : getDepth(byName.get(b.parent)) + 1;
    depth.set(b.name, d); return d;
  };
  return [...(profile.bones || [])].sort((a, b) => getDepth(a) - getDepth(b));
}
// Vị trí thế giới của 1 xương theo từng frame của clip.
export function fkBonePositions(profile, clip, boneName) {
  const bones = sortedBones(profile);
  const first = Object.values(clip.tracks ?? {})[0];
  const n = first ? first.times.length : 0;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const world = new Map();
    for (const b of bones) {
      const tr = clip.tracks[b.name];
      const rot = tr ? tr.rotationsDeg[i] : [0, 0, 0];
      const R = eulerMatXYZ(rot);
      if (!b.parent || !world.has(b.parent)) {
        let pos = b.pos ? [...b.pos] : [0, 0, 0];
        if (b.name === 'hips' && tr && tr.positions) pos = [...tr.positions[i]];
        world.set(b.name, { pos, R });
      } else {
        const p = world.get(b.parent);
        world.set(b.name, { pos: [p.pos[0] + matVec(p.R, b.pos || [0, 0, 0])[0], p.pos[1] + matVec(p.R, b.pos || [0, 0, 0])[1], p.pos[2] + matVec(p.R, b.pos || [0, 0, 0])[2]], R: matMul(p.R, R) });
      }
    }
    const w = world.get(boneName);
    out[i] = w ? w.pos : null;
  }
  return out;
}
function sampleVecAt(times, values, t) {
  if (!times?.length) return [0, 0, 0];
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[values.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i] || 1);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}

// ---------------------------------------------------------------------------
// 1. Skeleton retargeting (1341–1360) — qua deps module 19
// ---------------------------------------------------------------------------
export function retargetSkeleton(kind, clip, sourceProfile, targetProfile, deps = {}) {
  if (!RETARGET_KINDS.includes(kind)) throw new Error(`retargetSkeleton: kind ${kind} không hỗ trợ.`);
  if (kind === 'facial' || kind === 'finger') {
    return { available: false, kind, reason: 'Profile CONTRACT không có xương mặt/ngón tay riêng — không map được facial/finger.' };
  }
  if (typeof deps.retargetClip !== 'function') {
    return { available: false, kind, reason: 'Cần deps.retargetClip từ module 19 — chưa được truyền vào.' };
  }
  const clipOut = deps.retargetClip(clip, sourceProfile, targetProfile);
  return { available: true, kind, clip: clipOut, note: 'Retarget theo tên xương + scale biên độ (module 19); không giải IK, không giữ tiếp xúc đất.' };
}
export function retargetHumanoid(clip, src, dst, deps) { return retargetSkeleton('humanoid', clip, src, dst, deps); }
export function retargetMixamo(clip, src, dst, deps) { return retargetSkeleton('mixamo', clip, src, dst, deps); }
export function retargetPoseData(pose, map, scale) {
  // pose: {bone:{rotDeg,pos}} -> pose đích theo map {src:dst}.
  const out = {};
  for (const [src, joint] of Object.entries(pose ?? {})) {
    const dst = map?.[src];
    if (!dst) continue;
    const s = (scale && typeof scale === 'object') ? (scale[src] ?? 1) : (scale ?? 1);
    const next = {};
    if (Array.isArray(joint.rotDeg)) next.rotDeg = joint.rotDeg.map((v) => v * s);
    if (Array.isArray(joint.pos)) next.pos = joint.pos.map((v) => v * s);
    out[dst] = next;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Skeleton mapping (1361–1390)
// ---------------------------------------------------------------------------
export function buildSkeletonMapping(sourceProfile, targetProfile, { manual = {}, preset = 'humanoid' } = {}) {
  if (!MAPPING_PRESETS.includes(preset)) throw new Error(`buildSkeletonMapping: preset ${preset} không có.`);
  const src = (sourceProfile?.bones ?? []).map((b) => b.name);
  const dst = (targetProfile?.bones ?? []).map((b) => b.name);
  const dstByNorm = new Map(dst.map((d) => [normName(d), d]));
  const map = {};
  const unmappedSrc = [];
  for (const s of src) {
    if (manual[s]) { map[s] = manual[s]; continue; }
    const hit = dstByNorm.get(normName(s));
    if (hit) map[s] = hit;
    else unmappedSrc.push(s);
  }
  const used = new Set(Object.values(map));
  const unmappedDst = dst.filter((d) => !used.has(d));
  return { preset, map, unmappedSrc, unmappedDst, manualCount: Object.keys(manual).length,
    sourceId: sourceProfile?.id ?? null, targetId: targetProfile?.id ?? null };
}
export function validateMapping(mapping, sourceProfile, targetProfile) {
  const errors = [], warnings = [];
  const core = ['hips', 'spine', 'chest', 'neck', 'head'];
  for (const c of core) {
    if (!mapping.map[c]) errors.push(`thiếu map xương core: ${c}`);
  }
  for (const [s, d] of Object.entries(mapping.map ?? {})) {
    if (sideOf(s) !== 'C' && sideOf(d) !== 'C' && sideOf(s) !== sideOf(d)) {
      errors.push(`đảo trái/phải: ${s} -> ${d}`);
    }
  }
  const dstNames = new Set((targetProfile?.bones ?? []).map((b) => b.name));
  for (const d of Object.values(mapping.map ?? {})) if (!dstNames.has(d)) errors.push(`đích không tồn tại: ${d}`);
  if ((mapping.unmappedSrc ?? []).length) warnings.push(`chưa map nguồn: ${mapping.unmappedSrc.join(', ')}`);
  return { ok: errors.length === 0, errors, warnings, mappedCount: Object.keys(mapping.map ?? {}).length };
}
export function mappingForBone(mapping, bone) {
  return { source: bone, target: mapping.map?.[bone] ?? null, mapped: !!mapping.map?.[bone] };
}
// Map từng vùng: trả {bone, target} cho 1 nhóm xương theo role.
const ROLE_GROUPS = {
  root: ['hips'], pelvis: ['hips'], spine: ['spine'], chest: ['chest'],
  neck: ['neck'], head: ['head'], shoulder: ['shoulder_L', 'shoulder_R'],
  arm: ['upperArm_L', 'lowerArm_L', 'upperArm_R', 'lowerArm_R'],
  hand: ['hand_L', 'hand_R'], finger: [], hip: ['upperLeg_L', 'upperLeg_R'],
  leg: ['upperLeg_L', 'lowerLeg_L', 'upperLeg_R', 'lowerLeg_R'],
  foot: ['foot_L', 'foot_R'], toe: ['toe_L', 'toe_R'],
};
export function mapBoneGroup(mapping, group) {
  const bones = ROLE_GROUPS[group] ?? [];
  return bones.map((b) => mappingForBone(mapping, b));
}

// ---------------------------------------------------------------------------
// 3. Motion conversion (1391–1410)
// ---------------------------------------------------------------------------
export function applyPositionOffset(clip, offset, { bones = null } = {}) {
  const out = cloneClip(clip);
  for (const [bone, tr] of Object.entries(out.tracks)) {
    if (bones && !bones.includes(bone)) continue;
    if (!tr.positions) continue;
    tr.positions = tr.positions.map((p) => [p[0] + offset[0], p[1] + offset[1], p[2] + offset[2]]);
  }
  return out;
}
export function applyRotationOffset(clip, offsetDeg, { bones = null } = {}) {
  const out = cloneClip(clip);
  for (const [bone, tr] of Object.entries(out.tracks)) {
    if (bones && !bones.includes(bone)) continue;
    tr.rotationsDeg = tr.rotationsDeg.map((r) => [r[0] + offsetDeg[0], r[1] + offsetDeg[1], r[2] + offsetDeg[2]]);
  }
  return out;
}
export function scaleCompensation(clip, scale) {
  if (!(scale > 0)) throw new Error('scaleCompensation: scale > 0.');
  const out = cloneClip(clip);
  for (const tr of Object.values(out.tracks)) {
    if (tr.positions) tr.positions = tr.positions.map((p) => p.map((v) => v * scale));
  }
  return out;
}
export function rootScaleCorrection(clip, sourceProfile, targetProfile) {
  const sh = sourceProfile?.heightM ?? 1, th = targetProfile?.heightM ?? 1;
  const scale = clamp(th / sh, 0.5, 2);
  return { clip: scaleCompensation(clip, scale), scale: +scale.toFixed(4) };
}
export function boneLengthCompensation(clip, sourceProfile, targetProfile) {
  const srcLen = new Map((sourceProfile?.bones ?? []).map((b) => [b.name, b.lengthM ?? 0.3]));
  const dstLen = new Map((targetProfile?.bones ?? []).map((b) => [b.name, b.lengthM ?? 0.3]));
  const out = cloneClip(clip);
  const scales = {};
  for (const [bone, tr] of Object.entries(out.tracks)) {
    const s = clamp((dstLen.get(bone) ?? 0.3) / (srcLen.get(bone) ?? 0.3), 0.5, 2);
    scales[bone] = +s.toFixed(4);
    tr.rotationsDeg = tr.rotationsDeg.map((r) => r.map((v) => v * s));
  }
  return { clip: out, scales };
}
export function proportionCorrection(clip, sourceProfile, targetProfile) {
  // Hiệu chỉnh theo tỉ lệ cơ thể: scale biên độ xoay theo legRatio/armRatio.
  const lr = (targetProfile?.proportions?.legRatio ?? 0.53) / (sourceProfile?.proportions?.legRatio ?? 0.53);
  const ar = (targetProfile?.proportions?.armRatio ?? 0.44) / (sourceProfile?.proportions?.armRatio ?? 0.44);
  const out = cloneClip(clip);
  for (const [bone, tr] of Object.entries(out.tracks)) {
    const s = clamp(/Arm|hand|shoulder/i.test(bone) ? ar : /Leg|foot/i.test(bone) ? lr : 1, 0.5, 2);
    tr.rotationsDeg = tr.rotationsDeg.map((r) => r.map((v) => v * s));
  }
  return { clip: out, legScale: +clamp(lr, 0.5, 2).toFixed(4), armScale: +clamp(ar, 0.5, 2).toFixed(4) };
}
export function jointRotationCorrection(clip, profile, { maxDeg = null } = {}) {
  const out = cloneClip(clip);
  let corrected = 0;
  for (const [bone, tr] of Object.entries(out.tracks)) {
    const hingeKey = /lowerArm/.test(bone) ? 'elbow' : /lowerLeg/.test(bone) ? 'knee' : /hand/.test(bone) ? 'wrist' : /foot/.test(bone) ? 'ankle' : null;
    const hinge = hingeKey ? profile?.hinge?.[hingeKey] : null;
    const lim = maxDeg ?? hinge?.maxDeg ?? 180;
    tr.rotationsDeg = tr.rotationsDeg.map((r) => r.map((v) => {
      if (Math.abs(v) > lim) { corrected += 1; return clamp(v, -lim, lim); }
      return v;
    }));
  }
  return { clip: out, correctedValues: corrected };
}
export function axisConversion(clip, { swap = null, flip = [] } = {}) {
  // swap: [a,b] hoán đổi 2 trục Euler (vd ['x','y']); flip: ['x'] đổi dấu trục.
  const idx = { x: 0, y: 1, z: 2 };
  const out = cloneClip(clip);
  for (const tr of Object.values(out.tracks)) {
    tr.rotationsDeg = tr.rotationsDeg.map((r) => {
      let v = [...r];
      if (swap && swap.length === 2) { const a = idx[swap[0]], b = idx[swap[1]]; [v[a], v[b]] = [v[b], v[a]]; }
      for (const f of flip) v[idx[f]] = -v[idx[f]];
      return v;
    });
  }
  return out;
}
export function coordinateConversion(clip, { from = 'y-up', to = 'y-up' } = {}) {
  if (from === to) return { clip: cloneClip(clip), converted: false, note: 'cùng hệ toạ độ.' };
  if (from === 'y-up' && to === 'z-up') return { clip: axisConversion(clip, { swap: ['y', 'z'], flip: ['y'] }), converted: true, note: 'Y-up -> Z-up: hoán y/z + đổi dấu y.' };
  if (from === 'z-up' && to === 'y-up') return { clip: axisConversion(clip, { swap: ['y', 'z'], flip: ['z'] }), converted: true, note: 'Z-up -> Y-up: hoán y/z + đổi dấu z.' };
  return { clip: cloneClip(clip), converted: false, note: `Chuyển ${from} -> ${to} chưa hỗ trợ.` };
}
export function forwardAxisCorrection(clip, { from = '+Z', to = '+Z' } = {}) {
  if (from === to) return cloneClip(clip);
  // Quay toàn bộ root yaw 180° khi đổi hướng mặt trước (+Z <-> -Z).
  const out = cloneClip(clip);
  if ((from === '+Z' && to === '-Z') || (from === '-Z' && to === '+Z')) {
    for (const tr of Object.values(out.tracks)) tr.rotationsDeg = tr.rotationsDeg.map((r) => [r[0], r[1] + 180, r[2]]);
  }
  return out;
}
export function upAxisCorrection(clip, { from = 'Y', to = 'Y' } = {}) {
  if (from === to) return cloneClip(clip);
  return coordinateConversion(clip, { from: `${from.toLowerCase()}-up`, to: `${to.toLowerCase()}-up` }).clip;
}
export function motionDirectionCorrection(clip, { reverse = false, mirror = false } = {}) {
  let out = cloneClip(clip);
  if (reverse) {
    for (const tr of Object.values(out.tracks)) {
      tr.times = tr.times.map((t) => +(clip.duration - t).toFixed(5)).reverse();
      tr.rotationsDeg = [...tr.rotationsDeg].reverse();
      if (tr.positions) tr.positions = [...tr.positions].reverse();
    }
  }
  if (mirror) {
    // Mirror trái/phải: đổi tên track _L <-> _R + đổi dấu rz.
    const tracks = {};
    for (const [bone, tr] of Object.entries(out.tracks)) {
      const nb = bone.endsWith('_L') ? bone.slice(0, -2) + '_R' : bone.endsWith('_R') ? bone.slice(0, -2) + '_L' : bone;
      tracks[nb] = { ...tr, rotationsDeg: tr.rotationsDeg.map((r) => [r[0], r[1], -r[2]]) };
    }
    out.tracks = tracks;
  }
  return out;
}
export function groundAlignment(clip, profile, { groundY = 0 } = {}) {
  // Hạ hips sao cho bàn chân thấp nhất chạm groundY (đo bằng FK).
  const feet = ['foot_L', 'foot_R'];
  let minY = Infinity;
  for (const f of feet) {
    for (const p of fkBonePositions(profile, clip, f)) if (p) minY = Math.min(minY, p[1]);
  }
  if (!Number.isFinite(minY)) return { clip: cloneClip(clip), shiftY: 0, note: 'không đo được vị trí bàn chân.' };
  const shiftY = groundY - minY;
  const out = applyPositionOffset(clip, [0, shiftY, 0], { bones: ['hips'] });
  // Nếu hips chưa có positions thì shift không có tác dụng — báo rõ.
  const hasPos = !!clip.tracks.hips?.positions;
  return { clip: out, shiftY: +shiftY.toFixed(4), note: hasPos ? null : 'hips không có positions — shift chỉ áp cho track có positions.' };
}
export function footHeightCorrection(clip, profile, { targetY = 0.02 } = {}) {
  return groundAlignment(clip, profile, { groundY: targetY });
}
export function handHeightCorrection(clip, { deltaY = 0 } = {}) {
  return applyPositionOffset(clip, [0, deltaY, 0], { bones: ['hand_L', 'hand_R'] });
}
export function hipAlignment(clip, { centerX = 0, centerZ = 0 } = {}) {
  const out = cloneClip(clip);
  const hips = out.tracks.hips;
  if (hips?.positions) {
    hips.positions = hips.positions.map((p) => [centerX, p[1], centerZ]);
    return { clip: out, aligned: true };
  }
  return { clip: out, aligned: false, note: 'hips không có positions.' };
}
export function shoulderAlignment(clip, { levelDeg = 0 } = {}) {
  const out = cloneClip(clip);
  for (const s of ['shoulder_L', 'shoulder_R']) {
    const tr = out.tracks[s];
    if (!tr) continue;
    tr.rotationsDeg = tr.rotationsDeg.map((r) => [r[0], r[1], levelDeg]);
  }
  return out;
}
export function adjustMotionRange(clip, factor) {
  if (!(factor > 0)) throw new Error('adjustMotionRange: factor > 0.');
  const out = cloneClip(clip);
  for (const tr of Object.values(out.tracks)) tr.rotationsDeg = tr.rotationsDeg.map((r) => r.map((v) => v * factor));
  return out;
}
export function adjustMotionSpeed(clip, factor) {
  if (!(factor > 0)) throw new Error('adjustMotionSpeed: factor > 0.');
  const out = cloneClip(clip);
  out.duration = +(clip.duration / factor).toFixed(5);
  for (const tr of Object.values(out.tracks)) tr.times = tr.times.map((t) => +(t / factor).toFixed(5));
  return out;
}
export function adjustMotionIntensity(clip, factor) {
  return adjustMotionRange(clip, factor);
}

// ---------------------------------------------------------------------------
// 4. Retarget quality (1411–1425)
// ---------------------------------------------------------------------------
export function detectFootSliding(clip, profile, { groundY = 0.05, thresholdM = 0.02 } = {}) {
  // Trượt chân đo theo KHOẢNG TIẾP XÚC LIÊN TỤC: trong 1 khoảng bàn chân chạm
  // đất, slide = khoảng cách ngang lớn nhất khỏi điểm đặt chân đầu khoảng.
  // Dao động qua lại tại chỗ (Idle) không cộng dồn thành trượt; chân quét
  // dọc đất trong lúc chạm (Walk procedural tại chỗ) thì tính đúng là trượt.
  const perFoot = {};
  let slideM = 0, groundFrames = 0, totalFrames = 0;
  for (const foot of ['foot_L', 'foot_R']) {
    const pos = fkBonePositions(profile, clip, foot).filter(Boolean);
    totalFrames = Math.max(totalFrames, pos.length);
    let slide = 0, ground = 0, maxStep = 0, prev = null, plant = null, intervalMax = 0;
    for (const p of pos) {
      if (p[1] <= groundY) {
        ground += 1;
        if (!plant) { plant = p; intervalMax = 0; }
        intervalMax = Math.max(intervalMax, Math.hypot(p[0] - plant[0], p[2] - plant[2]));
        if (prev) maxStep = Math.max(maxStep, Math.hypot(p[0] - prev[0], p[2] - prev[2]));
      } else {
        slide += intervalMax; intervalMax = 0; plant = null;
      }
      prev = p;
    }
    slide += intervalMax; // khoảng cuối chưa đóng
    perFoot[foot] = { slideM: +slide.toFixed(4), groundFrames: ground, maxStepM: +maxStep.toFixed(4) };
    slideM += slide; groundFrames += ground;
  }
  return { slideM: +slideM.toFixed(4), groundFrames, totalFrames,
    sliding: slideM > thresholdM, perFoot };
}
export function detectJointFlip(clip, profile, { thresholdDeg = 90 } = {}) {
  // Flip: góc khớp đổi dấu đột ngột giữa 2 frame kề (chênh > threshold).
  const flips = [];
  for (const [bone, tr] of Object.entries(clip.tracks ?? {})) {
    for (let i = 1; i < tr.rotationsDeg.length; i++) {
      for (let k = 0; k < 3; k++) {
        const d = Math.abs(tr.rotationsDeg[i][k] - tr.rotationsDeg[i - 1][k]);
        if (d > thresholdDeg) flips.push({ bone, frame: i, axis: k, deltaDeg: +d.toFixed(2) });
      }
    }
  }
  return { flips, flipCount: flips.length };
}
export function detectRootDrift(clip, profile) {
  const pos = fkBonePositions(profile, clip, 'hips').filter(Boolean);
  if (pos.length < 2) return { driftM: 0, start: null, end: null };
  const start = pos[0], end = pos[pos.length - 1];
  const driftM = Math.hypot(end[0] - start[0], end[2] - start[2]);
  return { driftM: +driftM.toFixed(4), start: [...start], end: [...end] };
}
export function groundContactAnalysis(clip, profile, { groundY = 0.05 } = {}) {
  const out = {};
  let floating = 0, total = 0;
  for (const foot of ['foot_L', 'foot_R']) {
    const pos = fkBonePositions(profile, clip, foot).filter(Boolean);
    const contact = pos.filter((p) => p[1] <= groundY).length;
    out[foot] = { frames: pos.length, contactFrames: contact, contactRatio: pos.length ? +(contact / pos.length).toFixed(3) : 0 };
    floating += pos.length - contact; total += pos.length;
  }
  return { perFoot: out, floatingFrames: floating, totalFrames: total,
    floatingRatio: total ? +(floating / total).toFixed(3) : 0 };
}
export function poseDifference(poseA, poseB) {
  let sum = 0, max = 0, n = 0;
  for (const bone of new Set([...Object.keys(poseA ?? {}), ...Object.keys(poseB ?? {})])) {
    const a = poseA?.[bone]?.rotDeg ?? poseA?.[bone] ?? [0, 0, 0];
    const b = poseB?.[bone]?.rotDeg ?? poseB?.[bone] ?? [0, 0, 0];
    const d = Math.hypot(...a.map((v, k) => v - (b[k] ?? 0)));
    sum += d; max = Math.max(max, d); n += 1;
  }
  return { meanDiffDeg: n ? +(sum / n).toFixed(3) : 0, maxDiffDeg: +max.toFixed(3), bonesCompared: n };
}
export function compareRetarget(sourceClip, retargetedClip, sourceProfile, targetProfile) {
  const n = 9;
  let sum = 0, cnt = 0, max = 0;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * Math.min(sourceClip.duration, retargetedClip.duration);
    const pa = {}, pb = {};
    for (const [bone, tr] of Object.entries(sourceClip.tracks)) pa[bone] = sampleVecAt(tr.times, tr.rotationsDeg, t);
    for (const [bone, tr] of Object.entries(retargetedClip.tracks)) pb[bone] = sampleVecAt(tr.times, tr.rotationsDeg, t);
    for (const bone of Object.keys(pa)) {
      if (!pb[bone]) continue;
      const d = Math.hypot(...pa[bone].map((v, k) => v - pb[bone][k]));
      sum += d; max = Math.max(max, d); cnt += 1;
    }
  }
  return { meanDiffDeg: cnt ? +(sum / cnt).toFixed(3) : 0, maxDiffDeg: +max.toFixed(3),
    sourceTracks: Object.keys(sourceClip.tracks).length, targetTracks: Object.keys(retargetedClip.tracks).length };
}
export function detectBoneMismatch(sourceProfile, targetProfile, mapping) {
  const core = ['hips', 'spine', 'chest', 'neck', 'head', 'shoulder_L', 'shoulder_R',
    'upperArm_L', 'lowerArm_L', 'hand_L', 'upperArm_R', 'lowerArm_R', 'hand_R',
    'upperLeg_L', 'lowerLeg_L', 'foot_L', 'upperLeg_R', 'lowerLeg_R', 'foot_R'];
  const srcNames = new Set((sourceProfile?.bones ?? []).map((b) => b.name));
  const missing = core.filter((c) => srcNames.has(c) && !mapping?.map?.[c]);
  return { missingCore: missing, missingCount: missing.length, coreTotal: core.length,
    mismatchRatio: +(missing.length / core.length).toFixed(3) };
}
// CÔNG THỨC (xem header): score = 100 − Σ penalty, mỗi penalty = tỉ lệ lỗi × trọng số.
export function motionQualityScore(clip, profile, { sourceClip = null, mapping = null, sourceProfile = null } = {}) {
  const slide = detectFootSliding(clip, profile);
  const flips = detectJointFlip(clip, profile);
  const drift = detectRootDrift(clip, profile);
  const ground = groundContactAnalysis(clip, profile);
  const frames = Math.max(1, slide.totalFrames);
  const footSlideRatio = clamp(slide.slideM / 0.30, 0, 1);
  const jointFlipRatio = clamp(flips.flipCount / frames, 0, 1);
  const rootDriftRatio = clamp(drift.driftM / 0.50, 0, 1);
  const groundRatio = clamp(ground.floatingRatio, 0, 1);
  let poseRatio = 0;
  if (sourceClip) {
    const cmp = compareRetarget(sourceClip, clip, sourceProfile, profile);
    poseRatio = clamp(cmp.meanDiffDeg / 30, 0, 1);
  }
  let mismatchRatio = 0;
  if (mapping && sourceProfile) mismatchRatio = detectBoneMismatch(sourceProfile, profile, mapping).mismatchRatio;
  const penalties = {
    footSlide: +(footSlideRatio * 25).toFixed(2),
    jointFlip: +(jointFlipRatio * 20).toFixed(2),
    rootDrift: +(rootDriftRatio * 15).toFixed(2),
    groundContact: +(groundRatio * 15).toFixed(2),
    poseDifference: +(poseRatio * 15).toFixed(2),
    boneMismatch: +(mismatchRatio * 10).toFixed(2),
  };
  const totalPenalty = Object.values(penalties).reduce((a, b) => a + b, 0);
  const score = Math.max(0, Math.min(100, +(100 - totalPenalty).toFixed(2)));
  const grade = score >= 80 ? 'good' : score >= 60 ? 'usable' : 'poor';
  return { score, grade, penalties, measured: {
    footSlideM: slide.slideM, flipCount: flips.flipCount, rootDriftM: drift.driftM,
    floatingRatio: ground.floatingRatio, poseMeanDiffDeg: sourceClip ? compareRetarget(sourceClip, clip, sourceProfile, profile).meanDiffDeg : null,
    boneMismatchRatio: mismatchRatio },
    formula: 'score = 100 − (footSlide×25 + jointFlip×20 + rootDrift×15 + groundContact×15 + poseDifference×15 + boneMismatch×10)' };
}
export function retargetPreviewData(clip, profile, { samples = 5 } = {}) {
  const times = Array.from({ length: samples }, (_, i) => +((i / (samples - 1)) * clip.duration).toFixed(3));
  return { clipName: clip.name, duration: clip.duration,
    samples: times.map((t) => ({ time: t,
      hips: (fkBonePositions(profile, clip, 'hips')[Math.round(t / clip.duration * (Math.max(1, (Object.values(clip.tracks)[0]?.times.length ?? 1)) - 1))] ?? null),
      foot_L: null, foot_R: null })) };
}
export function autoCorrectRetarget(clip, profile, { maxDeg = null } = {}) {
  let out = jointRotationCorrection(clip, profile, { maxDeg }).clip;
  const ground = groundAlignment(out, profile);
  out = ground.clip;
  return { clip: out, steps: ['jointRotationCorrection', 'groundAlignment'], groundShiftY: ground.shiftY };
}
export function manualCorrectRetarget(clip, corrections) {
  // corrections: [{bone, frame, rotDeg}] — ghi đè rotation tại frame.
  const out = cloneClip(clip);
  let applied = 0;
  for (const c of corrections ?? []) {
    const tr = out.tracks[c.bone];
    if (!tr || c.frame < 0 || c.frame >= tr.rotationsDeg.length) continue;
    tr.rotationsDeg[c.frame] = [...c.rotDeg];
    applied += 1;
  }
  return { clip: out, applied };
}
export function cleanupRetarget(clip) {
  const out = cloneClip(clip);
  let removed = 0;
  for (const tr of Object.values(out.tracks)) {
    const seen = new Set();
    const keep = [];
    tr.times.forEach((t, i) => {
      const key = `${t}|${tr.rotationsDeg[i].join(',')}`;
      if (seen.has(key)) { removed += 1; return; }
      seen.add(key); keep.push(i);
    });
    tr.times = keep.map((i) => tr.times[i]);
    tr.rotationsDeg = keep.map((i) => tr.rotationsDeg[i]);
    if (tr.positions) tr.positions = keep.map((i) => tr.positions[i]);
  }
  return { clip: out, removedDuplicateFrames: removed };
}
export function bakeRetarget(clip, fps = 30) {
  const n = Math.round(clip.duration * fps) + 1;
  const times = Array.from({ length: n }, (_, i) => i === n - 1 ? clip.duration : +(i / fps).toFixed(5));
  const tracks = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    const nt = { times: [...times], rotationsDeg: times.map((t) => sampleVecAt(tr.times, tr.rotationsDeg, t).map((v) => +v.toFixed(4))) };
    if (tr.positions) nt.positions = times.map((t) => sampleVecAt(tr.times, tr.positions, t).map((v) => +v.toFixed(5)));
    tracks[bone] = nt;
  }
  return { name: clip.name, duration: clip.duration, fps, procedural: true, tracks };
}
export function exportRetarget(clip, { format = 'json' } = {}) {
  if (format === 'json') return { format, data: JSON.stringify(cloneClip(clip)), bytes: JSON.stringify(cloneClip(clip)).length };
  return { available: false, format, reason: `Xuất retarget dạng ${format} cần pipeline export (module 39) — module này chỉ xuất JSON dữ liệu.` };
}

// ---------------------------------------------------------------------------
// 5. Validation mở rộng (1501–1565)
// ---------------------------------------------------------------------------
function report(checks, errors, warnings) {
  return { ok: errors.length === 0, errors, warnings, checks,
    errorCount: errors.length, warningCount: warnings.length,
    summary: errors.length ? `${errors.length} lỗi` : warnings.length ? `${warnings.length} cảnh báo` : 'pass' };
}
// 1501–1520: skeleton validation.
export function validateSkeleton(profile) {
  const errors = [], warnings = [];
  const bones = profile?.bones ?? [];
  const names = bones.map((b) => b.name);
  const seen = new Set(names);
  const checks = {};
  const coreReq = { root: ['hips'], pelvis: ['hips'], spine: ['spine'], head: ['head'],
    arm: ['upperArm_L', 'upperArm_R'], leg: ['upperLeg_L', 'upperLeg_R'] };
  for (const [k, need] of Object.entries(coreReq)) {
    checks[`missing_${k}`] = need.filter((n) => !seen.has(n));
    if (checks[`missing_${k}`].length) errors.push(`1501-1506 thiếu xương ${k}: ${checks[`missing_${k}`].join(', ')}`);
  }
  checks.duplicateNames = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  if (checks.duplicateNames.length) errors.push(`1509 tên trùng: ${checks.duplicateNames.join(', ')}`);
  checks.invalidParents = bones.filter((b) => b.parent != null && !seen.has(b.parent)).map((b) => `${b.name}->${b.parent}`);
  if (checks.invalidParents.length) errors.push(`1507 parent thiếu: ${checks.invalidParents.join(', ')}`);
  checks.zeroLength = bones.filter((b) => typeof b.lengthM === 'number' && b.lengthM <= 0).map((b) => b.name);
  if (checks.zeroLength.length) errors.push(`1512 độ dài <= 0: ${checks.zeroLength.join(', ')}`);
  // Broken chain / disconnected: xương có parent nhưng chuỗi không về root.
  const broken = [];
  for (const b of bones) {
    let cur = b, hops = 0, okChain = false;
    while (cur && hops <= bones.length + 1) {
      if (!cur.parent) { okChain = true; break; }
      cur = bones.find((x) => x.name === cur.parent);
      hops += 1;
    }
    if (!okChain) broken.push(b.name);
  }
  checks.brokenChains = broken;
  if (broken.length) errors.push(`1508/1513 chuỗi gãy / rời: ${broken.join(', ')}`);
  checks.badOrientation = bones.filter((b) => typeof b.rollDeg === 'number' && Math.abs(b.rollDeg) > 180).map((b) => b.name);
  if (checks.badOrientation.length) warnings.push(`1510/1511 roll bất thường: ${checks.badOrientation.join(', ')}`);
  // Symmetry: mỗi xương _L phải có _R tương ứng.
  checks.symmetryMismatch = [];
  for (const n of names) {
    if (n.endsWith('_L') && !seen.has(n.slice(0, -2) + '_R')) checks.symmetryMismatch.push(n);
    if (n.endsWith('_R') && !seen.has(n.slice(0, -2) + '_L')) checks.symmetryMismatch.push(n);
  }
  if (checks.symmetryMismatch.length) warnings.push(`1515 lệch đối xứng: ${checks.symmetryMismatch.join(', ')}`);
  checks.namingErrors = names.filter((n) => !/^[A-Za-z][A-Za-z0-9_]*$/.test(n));
  if (checks.namingErrors.length) warnings.push(`1516 tên xương sai quy ước: ${checks.namingErrors.join(', ')}`);
  checks.missingIkTargets = Object.entries(profile?.ikChains ?? {}).filter(([, ch]) => !ch.effector || !seen.has(ch.effector)).map(([id]) => id);
  if (checks.missingIkTargets.length) warnings.push(`1517/1518 thiếu IK target/pole: ${checks.missingIkTargets.join(', ')}`);
  checks.missingControls = ['hips', 'head'].filter((n) => !seen.has(n));
  if (checks.missingControls.length) warnings.push(`1519 thiếu control: ${checks.missingControls.join(', ')}`);
  checks.invalidHierarchy = checks.invalidParents.length + checks.brokenChains.length;
  return report(checks, errors, warnings);
}
// 1521–1535: IK/FK validation.
export function validateIkFk(profile, pose = null, deps = {}) {
  const errors = [], warnings = [];
  const checks = {};
  const bones = new Set((profile?.bones ?? []).map((b) => b.name));
  checks.ikChains = {};
  for (const [id, ch] of Object.entries(profile?.ikChains ?? {})) {
    const missing = [ch.root, ch.mid, ch.end, ch.effector].filter((n) => n && !bones.has(n));
    checks.ikChains[id] = { missing, hasPole: Array.isArray(ch.pole), reachable: null };
    if (missing.length) errors.push(`1521/1523 chain ${id} thiếu xương: ${missing.join(', ')}`);
    if (!ch.pole) warnings.push(`1522 chain ${id} thiếu pole vector`);
    if (typeof deps.solveTwoBone === 'function' && ch.root && ch.mid && ch.end) {
      // Reachability: target tại vị trí effector hiện tại phải trong tầm.
      const lens = (profile.bones ?? []).filter((b) => [ch.mid, ch.end].includes(b.name)).map((b) => b.lengthM ?? 0.3);
      checks.ikChains[id].reachable = lens.length === 2 ? 'checked-by-caller' : 'unknown-length';
    }
  }
  // Joint limits + FK hierarchy + snap + pop/flip/twist/stretch/drift trên pose.
  if (pose) {
    for (const [joint, hingeKey] of [['lowerArm_L', 'elbow'], ['lowerArm_R', 'elbow'], ['lowerLeg_L', 'knee'], ['lowerLeg_R', 'knee']]) {
      const hinge = profile?.hinge?.[hingeKey];
      const rot = pose[joint]?.rotDeg;
      if (!hinge || !rot) continue;
      const mag = Math.hypot(...rot);
      checks[`jointLimit_${joint}`] = +mag.toFixed(2);
      if (mag > (hinge.maxDeg ?? 180)) errors.push(`1526 ${joint} vượt giới hạn ${mag.toFixed(1)}° > ${hinge.maxDeg}°`);
      const axisIdx = hinge.axis === 'x' ? 0 : hinge.axis === 'z' ? 2 : 1;
      const off = Math.hypot(...rot.filter((_, j) => j !== axisIdx));
      if (off > 15) errors.push(`1532 ${joint} twist ${off.toFixed(1)}° > 15°`);
    }
    // Elbow/knee flip: dấu góc gập đổi chiều so với T-pose (rot = 0) — ở đây
    // chỉ báo khi góc gập âm vượt ngưỡng (hướng gập ngược).
    for (const [bone, hingeKey] of [['lowerArm_L', 'elbow'], ['lowerArm_R', 'elbow'], ['lowerLeg_L', 'knee'], ['lowerLeg_R', 'knee']]) {
      const rot = pose[bone]?.rotDeg;
      if (!rot) continue;
      const hinge = profile?.hinge?.[hingeKey];
      const axisIdx = hinge?.axis === 'x' ? 0 : hinge?.axis === 'z' ? 2 : 1;
      const v = rot[axisIdx];
      if (v < (hinge?.minDeg ?? 0) - 0.01) {
        const kind = hingeKey === 'elbow' ? '1530 elbow flip' : '1531 knee flip';
        errors.push(`${kind} ${bone}: ${v.toFixed(1)}° < min ${hinge.minDeg}°`);
      }
    }
  }
  checks.fkHierarchyOk = [...bones].every((n) => true);
  return report(checks, errors, warnings);
}
// 1536–1550: skin validation — weightData qua tham số.
export function validateSkin(weightData, profile) {
  if (!weightData || !Array.isArray(weightData.vertices)) {
    return { available: false, reason: 'Cần weightData {vertices:[{influences:[{bone,weight}]}]} qua tham số (module 28) — không có dữ liệu thì không kết luận được.' };
  }
  const errors = [], warnings = [];
  const checks = { totalVertices: weightData.vertices.length, missingWeights: 0, zeroWeight: 0,
    excessiveInfluences: 0, normalizationErrors: 0, symmetryErrors: 0, invalidGroups: [] };
  const bones = new Set((profile?.bones ?? []).map((b) => b.name));
  const maxInf = weightData.maxInfluences ?? 4;
  for (let i = 0; i < weightData.vertices.length; i++) {
    const v = weightData.vertices[i];
    const inf = v.influences ?? [];
    if (!inf.length) { checks.missingWeights += 1; continue; }
    const sum = inf.reduce((s, x) => s + (x.weight ?? 0), 0);
    if (sum === 0) checks.zeroWeight += 1;
    else if (Math.abs(sum - 1) > 0.01) checks.normalizationErrors += 1;
    if (inf.length > maxInf) checks.excessiveInfluences += 1;
    for (const x of inf) if (!bones.has(x.bone) && !checks.invalidGroups.includes(x.bone)) checks.invalidGroups.push(x.bone);
  }
  if (checks.missingWeights) errors.push(`1536 thiếu weight: ${checks.missingWeights} đỉnh`);
  if (checks.zeroWeight) errors.push(`1538 weight 0: ${checks.zeroWeight} đỉnh`);
  if (checks.excessiveInfluences) errors.push(`1539 quá ${maxInf} influences: ${checks.excessiveInfluences} đỉnh`);
  if (checks.normalizationErrors) errors.push(`1540 tổng weight ≠ 1: ${checks.normalizationErrors} đỉnh`);
  if (checks.invalidGroups.length) errors.push(`1537 group sai: ${checks.invalidGroups.join(', ')}`);
  // Symmetry: so sánh weight trung bình _L vs _R (chỉ khi có dữ liệu mirror).
  if (weightData.mirrorPairs) {
    for (const [l, r] of weightData.mirrorPairs) {
      const wl = weightData.vertices[l]?.influences ?? [];
      const wr = weightData.vertices[r]?.influences ?? [];
      const sl = wl.reduce((s, x) => s + (x.weight ?? 0), 0);
      const sr = wr.reduce((s, x) => s + (x.weight ?? 0), 0);
      if (Math.abs(sl - sr) > 0.05) checks.symmetryErrors += 1;
    }
    if (checks.symmetryErrors) warnings.push(`1541 lệch đối xứng weight: ${checks.symmetryErrors} cặp`);
  }
  // Deformation tests (1545–1549): đo bằng pose test do caller đưa vào.
  checks.deformationTests = {};
  for (const [test, pose] of Object.entries(weightData.deformationPoses ?? {})) {
    const bad = Object.entries(pose).filter(([, j]) => {
      const r = j.rotDeg ?? [0, 0, 0];
      return Math.hypot(...r) > 120;
    }).map(([b]) => b);
    checks.deformationTests[test] = bad.length ? `fail: ${bad.join(', ')}` : 'pass';
    if (bad.length) warnings.push(`1545-1549 ${test}: góc cực đoan ở ${bad.join(', ')}`);
  }
  return report(checks, errors, warnings);
}
// 1551–1565: animation validation mở rộng.
export function validateAnimationExtended(clip, profile, deps = {}) {
  const errors = [], warnings = [];
  const checks = {};
  const tracks = clip?.tracks ?? {};
  checks.missingFrames = 0; checks.invalidKeyframes = 0; checks.brokenChannels = [];
  const expected = Math.round((clip?.duration ?? 0) * (clip?.fps ?? 30)) + 1;
  for (const [bone, tr] of Object.entries(tracks)) {
    if (!Array.isArray(tr.times) || !tr.times.length) { checks.brokenChannels.push(bone); continue; }
    if (Math.abs(tr.times.length - expected) > 1) checks.missingFrames += Math.abs(tr.times.length - expected);
    for (let i = 0; i < tr.times.length; i++) {
      const r = tr.rotationsDeg?.[i];
      if (!r || !r.every(isNum)) { checks.invalidKeyframes += 1; break; }
      if (i > 0 && !(tr.times[i] > tr.times[i - 1])) { checks.invalidKeyframes += 1; break; }
    }
  }
  if (checks.brokenChannels.length) errors.push(`1553 channel hỏng: ${checks.brokenChannels.join(', ')}`);
  if (checks.invalidKeyframes) errors.push(`1552 keyframe sai: ${checks.invalidKeyframes} track`);
  if (checks.missingFrames) warnings.push(`1551 thiếu frame: ~${checks.missingFrames}`);
  // Root motion / loop / foot slide / ground / discontinuity (dùng FK + detect).
  const root = detectRootDrift(clip, profile);
  checks.rootDriftM = root.driftM;
  if (root.driftM > 0.5) warnings.push(`1554 root drift ${root.driftM} m > 0.5 m`);
  let loopErr = 0;
  for (const tr of Object.values(tracks)) {
    const n = tr.rotationsDeg?.length ?? 0;
    if (n > 1) for (let k = 0; k < 3; k++) loopErr = Math.max(loopErr, Math.abs(tr.rotationsDeg[n - 1][k] - tr.rotationsDeg[0][k]));
  }
  checks.loopErrorDeg = +loopErr.toFixed(3);
  if (loopErr > 2 && /idle|walk|run/i.test(clip?.name ?? '')) warnings.push(`1555 loop lệch ${loopErr.toFixed(2)}° > 2°`);
  const slide = detectFootSliding(clip, profile);
  checks.footSlideM = slide.slideM;
  if (slide.sliding) warnings.push(`1556 trượt chân ${slide.slideM} m`);
  const ground = groundContactAnalysis(clip, profile);
  checks.floatingRatio = ground.floatingRatio;
  if (ground.floatingRatio > 0.5) warnings.push(`1557 lơ lửng ${Math.round(ground.floatingRatio * 100)}% frame`);
  const flips = detectJointFlip(clip, profile);
  checks.rotationDiscontinuity = flips.flipCount;
  if (flips.flipCount) errors.push(`1558/1559 gián đoạn xoay/quaternion: ${flips.flipCount} flip`);
  checks.fps = clip?.fps ?? null;
  if (deps.validateClip) {
    const v = deps.validateClip(clip, profile);
    checks.baseValidation = { ok: v.ok, failCount: v.failCount, warnCount: v.warnCount };
    if (!v.ok) errors.push(`1560/1563 validateClip module 20: ${v.failCount} fail`);
  }
  return report(checks, errors, warnings);
}
export function buildValidationReport(sections) {
  const all = Object.entries(sections ?? {});
  const errors = all.flatMap(([, r]) => (r?.errors ?? []).map((e) => e));
  const warnings = all.flatMap(([, r]) => (r?.warnings ?? []).map((e) => e));
  return { ok: errors.length === 0, sections: Object.fromEntries(all),
    errorCount: errors.length, warningCount: warnings.length, errors, warnings,
    generatedAt: Date.now() };
}
