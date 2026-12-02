// 77-fk-extended.js — RIGA 2.4 IK/FK MO RONG (nhom IK/FK, ngoai 2.060 muc)
// Lam gi: FK layer (nhieu lop pose chong nhau, cong/tru theo trong so),
//   mirror FK chon loc + copy/paste pose doi xung, FK bake thanh clip,
//   FK isolation (khoa 1 chuoi khi chinh chuoi khac), FK slow-in/out
//   (noi suy co easing).
// Khac gi voi cai da co:
//   - 11 mirrorPose: mirror TOAN pose, khong chon loc, khong co clipboard
//     copy/paste mot ben; 41 poseBlend/poseBreakdown: blend 2 pose don,
//     khong co lop chong nhau co trong so theo tung xuong; 41 fkBakeAnimation:
//     bake tu key da ghi (fkRecordKey), khong bake tu danh sach pose frame;
//     41 fkIsolateBone/fkLockBone: khoa tung xuong, khong co workflow
//     isolate chuoi -> sua -> merge tra ve; 41 poseInterpolation: noi suy
//     tuyen tinh, khong co easing (slow-in/out).
// Pose model: nhu 68 — localPose = {bone: {rotDeg:[x,y,z] (Euler XYZ,
//   R = Rz*Ry*Rx nhu three.js), pos?:[x,y,z], scale?:[sx,sy,sz]}}.
// Don vi met, do. ES module, khong DOM, khong three, khong import.

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function lerpAngleDeg(a, b, t) {
  const d = ((b - a + 540) % 360) - 180;
  return a + d * t;
}
function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function checkPose(pose, name = 'pose') {
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) throw new Error(`fk-extended-77: ${name} phai la object {bone: entry}`);
  return pose;
}
function checkBoneEntry(entry, name) {
  if (!entry || typeof entry !== 'object') throw new Error(`fk-extended-77: ${name} phai la object {rotDeg?, pos?, scale?}`);
  if (entry.rotDeg !== undefined && !isVec3(entry.rotDeg)) throw new Error(`fk-extended-77: ${name}.rotDeg phai la [x,y,z]`);
  if (entry.pos !== undefined && !isVec3(entry.pos)) throw new Error(`fk-extended-77: ${name}.pos phai la [x,y,z]`);
  if (entry.scale !== undefined && !isVec3(entry.scale)) throw new Error(`fk-extended-77: ${name}.scale phai la [x,y,z]`);
}
// --- Euler <-> mat (XYZ, R = Rz*Ry*Rx, nhu 68) ------------------------------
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
  return [rx, ry, rz];
}
function mirrorMatXYZ(R) {
  // Mirror qua mat YZ (x -> -x): R' = M R M, M = diag(-1,1,1).
  const s = [-1, 1, 1];
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) out[i][j] = s[i] * s[j] * R[i][j];
  return out;
}
/** mirrorRotDeg(rotDeg) — mirror Euler qua mat YZ, chinh xac qua matrix. */
export function mirrorRotDeg(rotDeg) {
  return matToEuler(mirrorMatXYZ(eulerToMat(rotDeg || [0, 0, 0]))).map((v) => +v.toFixed(6));
}
/** counterpartBone(name) — doi _L <-> _R; tra null neu khong co doi tac. */
export function counterpartBone(name) {
  if (typeof name !== 'string') return null;
  if (name.endsWith('_L')) return `${name.slice(0, -2)}_R`;
  if (name.endsWith('_R')) return `${name.slice(0, -2)}_L`;
  return null;
}

// ===========================================================================
// 1. POSE LAYERS (nhieu lop chong nhau)
// ===========================================================================
/**
 * createPoseLayer(name, pose, opts={}) — lop pose thuan.
 * opts: {weight=1 (0..1, co the >1 de khuech dai), mode='add'|'subtract',
 *   bones?: [ten xuong] (chi ap cho cac xuong nay, mac dinh tat ca xuong co trong pose)}.
 * Tra {name, pose, weight, mode, bones}.
 */
export function createPoseLayer(name, pose, opts = {}) {
  if (typeof name !== 'string' || !name) throw new Error('createPoseLayer: name phai la chuoi khong rong');
  checkPose(pose, 'layer.pose');
  const weight = opts.weight ?? 1;
  if (!Number.isFinite(weight)) throw new Error('createPoseLayer: weight phai la so huu han');
  const mode = opts.mode ?? 'add';
  if (mode !== 'add' && mode !== 'subtract') throw new Error("createPoseLayer: mode phai la 'add' hoac 'subtract'");
  const bones = opts.bones ? [...opts.bones] : Object.keys(pose);
  for (const b of bones) if (pose[b] === undefined) throw new Error(`createPoseLayer: lop khong co xuong ${b}`);
  return { name, pose: deepCopy(pose), weight, mode, bones };
}
/**
 * applyPoseLayers(basePose, layers) — chong cac lop len pose nen, theo thu tu.
 * Moi lop: rotDeg cong/tru theo trong so (wrap-aware); pos cong/tru theo
 * trong so (tuyen tinh); scale nhan theo (weight=1 -> scale lop, weight=0
 * -> giu nguyen). Lop 'subtract' tru di delta so voi pose nghi (rot 0).
 * Tra {pose, appliedBones, layerCount, layerNames}.
 */
export function applyPoseLayers(basePose, layers = []) {
  checkPose(basePose, 'basePose');
  if (!Array.isArray(layers)) throw new Error('applyPoseLayers: layers phai la array');
  const out = deepCopy(basePose);
  const applied = new Set();
  for (const layer of layers) {
    if (!layer || typeof layer !== 'object') throw new Error('applyPoseLayers: moi layer phai la object');
    const sign = layer.mode === 'subtract' ? -1 : 1;
    const w = layer.weight ?? 1;
    const bones = layer.bones || Object.keys(layer.pose || {});
    for (const bone of bones) {
      const entry = layer.pose?.[bone];
      if (!entry) continue;
      checkBoneEntry(entry, `layer[${bone}]`);
      if (!out[bone]) out[bone] = { rotDeg: [0, 0, 0] };
      const cur = out[bone];
      if (entry.rotDeg) {
        const base = cur.rotDeg || [0, 0, 0];
        cur.rotDeg = base.map((v, i) => wrapDeg(v + sign * w * wrapDeg(entry.rotDeg[i])));
      }
      if (entry.pos) {
        const base = cur.pos || [0, 0, 0];
        cur.pos = base.map((v, i) => v + sign * w * entry.pos[i]);
      }
      if (entry.scale) {
        const base = cur.scale || [1, 1, 1];
        cur.scale = base.map((v, i) => v * Math.pow(entry.scale[i], sign * w));
      }
      applied.add(bone);
    }
  }
  return {
    pose: out,
    appliedBones: [...applied].sort(),
    layerCount: layers.length,
    layerNames: layers.map((l) => l.name),
  };
}
/**
 * composePoseLayers(basePose, layers) — alias doc ro hon cua applyPoseLayers.
 */
export function composePoseLayers(basePose, layers = []) {
  return applyPoseLayers(basePose, layers);
}

// ===========================================================================
// 2. MIRROR FK CHON LOC + COPY/PASTE POSE DOI XUNG
// ===========================================================================
/**
 * mirrorFkPoseSelective(pose, bones, opts={}) — mirror chi cac xuong duoc
 * liet ke sang phia doi dien (_L <-> _R), dung matrix chinh xac (khong
 * xap xi dau Euler). Xuong goc GIU NGUYEN (khong xoa); xuong doi tac
 * duoc ghi de. opts.includeRootPos: mirror ca hips.pos.x neu 'hips'
 * nam trong danh sach.
 * Tra {pose, mirroredBones:[{from, to}], skippedBones}.
 */
export function mirrorFkPoseSelective(pose, bones, opts = {}) {
  checkPose(pose, 'pose');
  if (!Array.isArray(bones) || bones.length === 0) throw new Error('mirrorFkPoseSelective: bones phai la array khong rong');
  const out = deepCopy(pose);
  const mirroredBones = [];
  const skippedBones = [];
  for (const bone of bones) {
    const other = counterpartBone(bone);
    if (!other) { skippedBones.push(bone); continue; }
    const entry = pose[bone];
    if (!entry) { skippedBones.push(bone); continue; }
    checkBoneEntry(entry, `pose[${bone}]`);
    const next = {};
    if (entry.rotDeg) next.rotDeg = mirrorRotDeg(entry.rotDeg);
    if (entry.pos) {
      next.pos = [-entry.pos[0], entry.pos[1], entry.pos[2]];
      if (bone === 'hips' && !opts.includeRootPos) next.pos = [...entry.pos];
    }
    if (entry.scale) next.scale = [...entry.scale];
    out[other] = next;
    mirroredBones.push({ from: bone, to: other });
  }
  return { pose: out, mirroredBones, skippedBones };
}
/**
 * mirrorFkPose(pose) — mirror toan bo xuong co doi tac (tien ich tren
 * mirrorFkPoseSelective). Xuong trung tam (khong _L/_R) giu nguyen.
 */
export function mirrorFkPose(pose) {
  checkPose(pose, 'pose');
  return mirrorFkPoseSelective(pose, Object.keys(pose));
}
/**
 * copyPoseSide(pose, side) — copy cac xuong mot ben ('L'|'R') thanh
 * clipboard thuan {side, bones:{bone: entry}}. Xuong trung tam khong copy.
 */
export function copyPoseSide(pose, side) {
  checkPose(pose, 'pose');
  if (side !== 'L' && side !== 'R') throw new Error("copyPoseSide: side phai la 'L' hoac 'R'");
  const bones = {};
  for (const [name, entry] of Object.entries(pose)) {
    if (name.endsWith(`_${side}`)) bones[name] = deepCopy(entry);
  }
  return { side, bones, boneCount: Object.keys(bones).length };
}
/**
 * pastePoseSideMirrored(clipboard, pose, opts={}) — dan clipboard sang ben
 * doi dien, co mirror (mat YZ). Tra {pose, pastedBones:[{from, to}]}.
 */
export function pastePoseSideMirrored(clipboard, pose, opts = {}) {
  checkPose(pose, 'pose');
  if (!clipboard || typeof clipboard !== 'object' || !clipboard.bones) {
    throw new Error('pastePoseSideMirrored: clipboard phai la ket qua cua copyPoseSide');
  }
  const targetSide = clipboard.side === 'L' ? 'R' : 'L';
  const out = deepCopy(pose);
  const pastedBones = [];
  for (const [name, entry] of Object.entries(clipboard.bones)) {
    const other = counterpartBone(name);
    if (!other || !other.endsWith(`_${targetSide}`)) continue;
    checkBoneEntry(entry, `clipboard[${name}]`);
    const next = {};
    if (entry.rotDeg) next.rotDeg = mirrorRotDeg(entry.rotDeg);
    if (entry.pos) next.pos = [-entry.pos[0], entry.pos[1], entry.pos[2]];
    if (entry.scale) next.scale = [...entry.scale];
    out[other] = next;
    pastedBones.push({ from: name, to: other });
  }
  return { pose: out, pastedBones };
}

// ===========================================================================
// 3. FK BAKE THANH CLIP
// ===========================================================================
/**
 * bakeFkPosesToClip(poseFrames, opts={})
 * poseFrames: [{time, pose}] (times tang dan, it nhat 2 frame).
 * Build clip theo schema CONTRACT: {name, duration, fps, procedural:true,
 *   tracks:{bone:{times, rotationsDeg, positions?}}} — positions chi cho
 *   root (hips, bone dau tien trong opts.rootBone || 'hips').
 * Kiem tra loop: sai lech goc lon nhat giua frame dau/cuoi (loopErrorDeg).
 * Tra {clip, frames, loopErrorDeg, loopClosed (loopErrorDeg < 2)}.
 */
export function bakeFkPosesToClip(poseFrames, opts = {}) {
  if (!Array.isArray(poseFrames) || poseFrames.length < 2) {
    throw new Error('bakeFkPosesToClip: can it nhat 2 frame {time, pose}');
  }
  const times = poseFrames.map((f) => f.time);
  for (let i = 0; i < times.length; i++) {
    if (!Number.isFinite(times[i])) throw new Error(`bakeFkPosesToClip: frame[${i}].time phai la so`);
    if (i > 0 && times[i] <= times[i - 1]) throw new Error('bakeFkPosesToClip: times phai tang dan');
    checkPose(poseFrames[i].pose, `frame[${i}].pose`);
  }
  const rootBone = opts.rootBone || 'hips';
  const fps = opts.fps ?? 30;
  const name = opts.name || 'FkBaked';
  const tracks = {};
  const boneNames = new Set();
  for (const f of poseFrames) for (const b of Object.keys(f.pose)) boneNames.add(b);
  for (const bone of boneNames) {
    tracks[bone] = { times: [...times], rotationsDeg: [] };
    if (bone === rootBone) tracks[bone].positions = [];
    for (const f of poseFrames) {
      const entry = f.pose[bone] || {};
      tracks[bone].rotationsDeg.push([...(entry.rotDeg || [0, 0, 0])]);
      if (bone === rootBone && tracks[bone].positions) {
        tracks[bone].positions.push([...(entry.pos || [0, 0, 0])]);
      }
    }
  }
  // Loop check: goc lech lon nhat giua frame dau va cuoi.
  let loopErrorDeg = 0;
  const first = poseFrames[0].pose, last = poseFrames[poseFrames.length - 1].pose;
  for (const bone of boneNames) {
    const r0 = first[bone]?.rotDeg || [0, 0, 0];
    const r1 = last[bone]?.rotDeg || [0, 0, 0];
    for (let i = 0; i < 3; i++) loopErrorDeg = Math.max(loopErrorDeg, Math.abs(wrapDeg(r1[i] - r0[i])));
  }
  const clip = {
    name, duration: times[times.length - 1], fps, procedural: true,
    bakedBy: 'fk-extended/77', tracks,
  };
  return { clip, frames: poseFrames.length, loopErrorDeg: +loopErrorDeg.toFixed(4), loopClosed: loopErrorDeg < 2 };
}

// ===========================================================================
// 4. FK ISOLATION
// ===========================================================================
/**
 * isolateFkChain(pose, chainBones, opts={}) — tach 1 chuoi ra de sua rieng.
 * Tra {isolatedPose (chi xuong chain, cac xuong khac ve rest = khong co
 * trong pose), lockedBones (tat ca xuong khac co trong pose goc),
 * chainBones}. opts.allBones: danh sach day du xuong cua rig de tinh
 * lockedBones ca xuong khong co trong pose.
 */
export function isolateFkChain(pose, chainBones, opts = {}) {
  checkPose(pose, 'pose');
  if (!Array.isArray(chainBones) || chainBones.length === 0) {
    throw new Error('isolateFkChain: chainBones phai la array khong rong');
  }
  const isolatedPose = {};
  for (const b of chainBones) if (pose[b] !== undefined) isolatedPose[b] = deepCopy(pose[b]);
  const allBones = opts.allBones || Object.keys(pose);
  const lockedBones = allBones.filter((b) => !chainBones.includes(b));
  return { isolatedPose, lockedBones, chainBones: [...chainBones] };
}
/**
 * mergeIsolatedEdit(fullPose, isolatedPose, lockedBones) — ghep pose da sua
 * rieng tro lai pose day du: chi cac xuong KHONG bi khoa moi duoc ghi de.
 * Tra {pose, mergedBones, ignoredBones (bi khoa nen khong ghep)}.
 */
export function mergeIsolatedEdit(fullPose, isolatedPose, lockedBones = []) {
  checkPose(fullPose, 'fullPose');
  checkPose(isolatedPose, 'isolatedPose');
  const locked = new Set(lockedBones);
  const out = deepCopy(fullPose);
  const mergedBones = [], ignoredBones = [];
  for (const [bone, entry] of Object.entries(isolatedPose)) {
    checkBoneEntry(entry, `isolatedPose[${bone}]`);
    if (locked.has(bone)) { ignoredBones.push(bone); continue; }
    out[bone] = deepCopy(entry);
    mergedBones.push(bone);
  }
  return { pose: out, mergedBones, ignoredBones };
}

// ===========================================================================
// 5. FK SLOW-IN/OUT (EASING)
// ===========================================================================
export const FK_EASINGS = ['linear', 'smoothstep', 'easeInQuad', 'easeOutQuad', 'easeInOutCubic', 'easeInOutSine', 'easeOutBack'];
/** easeValue(t, easing) — t trong [0,1], tra gia tri da easing trong [0,1] (easeOutBack co the vuot 1). */
export function easeValue(t, easing = 'smoothstep') {
  const x = clamp(t, 0, 1);
  switch (easing) {
    case 'linear': return x;
    case 'smoothstep': return x * x * (3 - 2 * x);
    case 'easeInQuad': return x * x;
    case 'easeOutQuad': return 1 - (1 - x) * (1 - x);
    case 'easeInOutCubic': return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'easeInOutSine': return -(Math.cos(Math.PI * x) - 1) / 2;
    case 'easeOutBack': { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }
    default: throw new Error(`easeValue: easing khong ho tro: ${easing} (chon trong ${FK_EASINGS.join(', ')})`);
  }
}
/**
 * fkEasePose(poseA, poseB, t, easing='smoothstep') — noi suy 2 pose voi easing.
 * rotDeg lerp wrap-aware; pos lerp tuyen tinh; scale lerp tuyen tinh.
 * Tra {pose, t, easedT, easing}.
 */
export function fkEasePose(poseA, poseB, t, easing = 'smoothstep') {
  checkPose(poseA, 'poseA'); checkPose(poseB, 'poseB');
  if (!Number.isFinite(t) || t < 0 || t > 1) throw new Error('fkEasePose: t phai trong [0,1]');
  const u = easeValue(t, easing);
  const out = {};
  const bones = new Set([...Object.keys(poseA), ...Object.keys(poseB)]);
  for (const bone of bones) {
    const a = poseA[bone] || {};
    const b = poseB[bone] || {};
    const entry = {};
    const ra = a.rotDeg || [0, 0, 0], rb = b.rotDeg || [0, 0, 0];
    entry.rotDeg = ra.map((v, i) => +lerpAngleDeg(v, rb[i], u).toFixed(6));
    if (a.pos || b.pos) {
      const pa = a.pos || [0, 0, 0], pb = b.pos || [0, 0, 0];
      entry.pos = pa.map((v, i) => +lerp(v, pb[i], u).toFixed(6));
    }
    if (a.scale || b.scale) {
      const sa = a.scale || [1, 1, 1], sb = b.scale || [1, 1, 1];
      entry.scale = sa.map((v, i) => +lerp(v, sb[i], u).toFixed(6));
    }
    out[bone] = entry;
  }
  return { pose: out, t, easedT: +u.toFixed(6), easing };
}
/**
 * fkEasePoseSequence(poseA, poseB, steps, easing='smoothstep') — chuoi pose
 * noi suy (steps+1 pose, bao gom 2 dau). Tra {poses, steps, easing}.
 */
export function fkEasePoseSequence(poseA, poseB, steps, easing = 'smoothstep') {
  if (!Number.isInteger(steps) || steps < 1) throw new Error('fkEasePoseSequence: steps phai la so nguyen >= 1');
  const poses = [];
  for (let i = 0; i <= steps; i++) poses.push(fkEasePose(poseA, poseB, i / steps, easing).pose);
  return { poses, steps, easing };
}
/**
 * retimeClipWithEase(clip, easing='smoothstep', opts={}) — re-time clip:
 * gia tri tai thoi diem t moi = gia tri goc tai ease(t/duration)*duration
 * (slow-in/out tren toan clip). Noi suy Euler wrap-aware; positions tuyen tinh.
 * Tra {clip (ten moi + '_eased'), frames, easing, startEndExact (frame dau/cuoi
 * giong goc tuyet doi), midDeviationDeg (lech tai giua clip so voi noi suy
 * tuyen tinh — > 0 chung to easing co tac dung that)}.
 */
export function retimeClipWithEase(clip, easing = 'smoothstep', opts = {}) {
  if (!clip || !clip.tracks) throw new Error('retimeClipWithEase: can clip co tracks');
  const duration = clip.duration ?? 0;
  if (!(duration > 0)) throw new Error('retimeClipWithEase: clip.duration phai > 0');
  const sampleAt = (times, values, t, isAngle) => {
    if (!times || times.length === 0) return null;
    if (t <= times[0]) return [...values[0]];
    if (t >= times[times.length - 1]) return [...values[values.length - 1]];
    let i = 0;
    while (i < times.length - 2 && times[i + 1] < t) i++;
    const u = (t - times[i]) / (times[i + 1] - times[i] || 1);
    return values[i].map((v, k) => (isAngle ? lerpAngleDeg(v, values[i + 1][k], u) : lerp(v, values[i + 1][k], u)));
  };
  const times = new Set();
  for (const tr of Object.values(clip.tracks)) for (const t of tr.times || []) times.add(t);
  const outTimes = [...times].sort((a, b) => a - b);
  if (outTimes.length === 0) throw new Error('retimeClipWithEase: clip khong co keyframe nao');
  const tracks = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    const nt = { times: [...outTimes] };
    if (tr.rotationsDeg) {
      nt.rotationsDeg = outTimes.map((t) => {
        const src = easeValue(t / duration, easing) * duration;
        return sampleAt(tr.times, tr.rotationsDeg, src, true).map((v) => +v.toFixed(4));
      });
    }
    if (tr.positions) {
      nt.positions = outTimes.map((t) => {
        const src = easeValue(t / duration, easing) * duration;
        return sampleAt(tr.times, tr.positions, src, false).map((v) => +v.toFixed(5));
      });
    }
    tracks[bone] = nt;
  }
  const newClip = {
    name: `${clip.name || 'Clip'}_eased_${easing}`,
    duration, fps: clip.fps || 30, procedural: clip.procedural !== false,
    easedBy: `fk-extended/77:${easing}`, tracks,
  };
  // Kiem chung: frame dau/cuoi giong goc tuyet doi; giua lech khoi tuyen tinh.
  let startEndExact = true;
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    if (!tr.rotationsDeg) continue;
    const nt = tracks[bone].rotationsDeg;
    for (let i = 0; i < 3; i++) {
      if (Math.abs(nt[0][i] - tr.rotationsDeg[0][i]) > 1e-6) startEndExact = false;
      if (Math.abs(nt[nt.length - 1][i] - tr.rotationsDeg[tr.rotationsDeg.length - 1][i]) > 1e-6) startEndExact = false;
    }
  }
  // Lech tai giua clip: so gia tri eased voi gia tri tuyen tinh tai cung t.
  let midDeviationDeg = 0;
  const midT = duration / 2;
  const midIdx = outTimes.reduce((best, t, i) => (Math.abs(t - midT) < Math.abs(outTimes[best] - midT) ? i : best), 0);
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    if (!tr.rotationsDeg) continue;
    const eased = tracks[bone].rotationsDeg[midIdx];
    const linear = sampleAt(tr.times, tr.rotationsDeg, midT, true);
    for (let i = 0; i < 3; i++) midDeviationDeg = Math.max(midDeviationDeg, Math.abs(wrapDeg(eased[i] - linear[i])));
  }
  return {
    clip: newClip, frames: outTimes.length, easing,
    startEndExact, midDeviationDeg: +midDeviationDeg.toFixed(4),
  };
}
