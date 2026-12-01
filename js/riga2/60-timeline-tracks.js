// 60-timeline-tracks.js — RIGA 2.2 (nhóm E)
// Timeline track THẬT cho IK + curve editor + IK/FK switch keyframe.
// ES module thuần: không DOM, không import three, không import module khác,
// không mutate input (mọi hàm add/remove/update trả track mới).
// Đơn vị: frame (số nguyên, fps của track, mặc định 30), mét, độ.
// Key: {frame, time, value, interpolation} — time = frame / fps.
//
// PHẠM VI (mục 341–344, 458, 474, 503, 504 + 🟡 1156, 1237–1246, 1260,
// 1293, 1295–1300):
// - 341 IK Target Keyframe: createIkTargetTrack + addKey/removeKey/sample.
// - 342 IK Weight Keyframe: createIkWeightTrack (weight 0..1 theo frame).
// - 343 Pole Vector Keyframe: createPoleTrack.
// - 344 IK/FK Transition Keyframe: createIkFkTransitionTrack (switch key +
//   blend N frame + transition curve).
// - 458 Keyframed IK/FK Switch: createIkFkSwitchTrack + sampleIkFkSwitchAt
//   + measureSwitchJump (đo góc khớp tại frame chuyển).
// - 474 Transition Curve: transitionCurve (ease/smoothstep/custom) +
//   sampleCurveAt / sampleCurveAtFrame.
// - 503 IK/FK Curve Editor: createIkFkCurve + setCurvePoint/addCurvePoint.
// - 504 IK/FK Timeline Track: createIkFkSwitchTrack / sampleTimelineTrack.
// - 🟡 chung (1237 IK, 1238 FK, 1239 weight, 1242 mocap, 1243 camera,
//   1244 constraint, 1245 event, 1246 audio, 1260 customization,
//   1293 scale, 1295 IK curves, 1296 FK curves, 1297 constraint curves,
//   1298 weight curves, 1299 morph curves, 1156 controller keyframe):
//   createTimelineTrack(kind, ...) — track/curve DỮ LIỆU chung, sample
//   nội suy đúng; KHÔNG giải IK/constraint, KHÔNG có dữ liệu audio/mocap
//   thật, KHÔNG điều khiển camera thật (xem giới hạn dưới).
// - 1240/1300 Facial Timeline/Curves: RANH GIỚI — module này chỉ làm
//   track/curve CHUNG (kind 'facial'/'morph' lưu giá trị scalar/vec theo
//   frame); nội dung biểu cảm + xương mặt thuộc Nhóm D.
// - 1686 Curve-Based Deformation: thuộc Nhóm D (spline IK, module 34) —
//   module này chỉ cung cấp curve sampling dùng chung, không deform mesh.
//
// GIỚI HẠN (thật):
// - Track là DỮ LIỆU (danh sách key), không phát clip, không vẽ timeline.
// - Nội suy: linear / smoothstep / ease-* / constant; custom curve nội
//   suy tuyến tính giữa các điểm (hoặc smoothstep từng đoạn).
// - IK/FK switch đo "nhảy góc" bằng nội suy pose tuyến tính theo
//   ikWeight — đó là thước đo độ mượt của blend, không phải giải IK thật.
// - Event/audio track: sample trả giá trị key gần nhất (constant) —
//   không trigger event, không phát âm thanh.

const DEFAULT_FPS = 30;

export const TIMELINE_TRACK_KINDS = Object.freeze([
  'ik-target', 'ik-weight', 'pole', 'ikfk-switch', 'ikfk-curve',
  'fk', 'weight', 'scale', 'constraint', 'morph', 'facial',
  'camera', 'event', 'audio', 'controller', 'mocap', 'root-motion',
]);
export const TRACK_INTERPOLATIONS = Object.freeze([
  'linear', 'smoothstep', 'constant', 'ease-in', 'ease-out', 'ease-in-out',
]);
export const CURVE_TYPES = Object.freeze([
  'linear', 'ease-in', 'ease-out', 'ease-in-out', 'smoothstep', 'custom',
]);

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function cloneValue(v) {
  return Array.isArray(v) ? [...v] : v;
}
function sortKeys(keys) {
  return [...keys].sort((a, b) => a.frame - b.frame);
}
function normKey(key, fps) {
  if (!key || typeof key !== 'object') throw new Error('key phải là object {frame|time, value}.');
  let frame = key.frame;
  if (frame === undefined && isNum(key.time)) frame = Math.round(key.time * fps);
  if (!Number.isInteger(frame) || frame < 0) throw new Error(`key.frame phải là số nguyên >= 0, nhận được ${String(key.frame)}.`);
  const value = cloneValue(key.value);
  if (value === undefined) throw new Error('key.value thiếu.');
  const interpolation = key.interpolation ?? 'linear';
  if (!TRACK_INTERPOLATIONS.includes(interpolation)) throw new Error(`interpolation ${interpolation} không hỗ trợ.`);
  return { frame, time: +(frame / fps).toFixed(5), value, interpolation };
}
function normKeys(keys, fps) {
  const out = (keys ?? []).map((k) => normKey(k, fps));
  const seen = new Set();
  for (const k of out) {
    if (seen.has(k.frame)) throw new Error(`trùng key frame ${k.frame}.`);
    seen.add(k.frame);
  }
  return sortKeys(out);
}
function validateTrackValue(kind, value) {
  if (kind === 'ik-weight' || kind === 'weight') {
    if (!isNum(value) || value < 0 || value > 1) throw new Error(`${kind}: weight phải là số trong [0,1], nhận được ${String(value)}.`);
  }
  if (kind === 'ik-target' || kind === 'pole') {
    if (!Array.isArray(value) || value.length !== 3 || !value.every(isNum)) {
      throw new Error(`${kind}: value phải là [x,y,z] số hữu hạn.`);
    }
  }
  if (kind === 'scale') {
    if (!isNum(value) || !(value > 0)) throw new Error(`scale: value phải là số > 0, nhận được ${String(value)}.`);
  }
  if (kind === 'ikfk-switch') {
    if (value !== 'ik' && value !== 'fk') throw new Error(`ikfk-switch: mode phải là 'ik' hoặc 'fk', nhận được ${String(value)}.`);
  }
}
function baseTrack(kind, opts = {}) {
  const fps = opts.fps ?? DEFAULT_FPS;
  if (!Number.isInteger(fps) || fps < 1 || fps > 240) throw new Error('fps phải là số nguyên 1..240.');
  const keys = normKeys(opts.keys ?? [], fps);
  for (const k of keys) validateTrackValue(kind, k.value);
  return {
    kind,
    name: opts.name ?? kind,
    bone: opts.bone ?? null,
    chainId: opts.chainId ?? null,
    fps,
    defaultInterpolation: opts.defaultInterpolation ?? 'linear',
    keys,
  };
}

// ---------------------------------------------------------------------------
// 1. Tạo track chuyên biệt (341, 342, 343, 504)
// ---------------------------------------------------------------------------
export function createIkTargetTrack(opts = {}) {
  // keys: [{frame, value:[x,y,z], interpolation?}] — vị trí target IK.
  return baseTrack('ik-target', opts);
}
export function createIkWeightTrack(opts = {}) {
  // keys: [{frame, value: 0..1}] — trọng số IK của chain.
  return baseTrack('ik-weight', opts);
}
export function createPoleTrack(opts = {}) {
  // keys: [{frame, value:[x,y,z]}] — vị trí pole vector.
  return baseTrack('pole', opts);
}
export function createIkFkSwitchTrack(opts = {}) {
  // keys: [{frame, value:'ik'|'fk'}]. blendFrames: số frame blend mượt
  // quanh key chuyển. curve: transitionCurve (mặc định smoothstep).
  // defaultMode: mode trước key đầu tiên (mặc định 'fk').
  const track = baseTrack('ikfk-switch', opts);
  track.blendFrames = opts.blendFrames ?? 6;
  if (!Number.isInteger(track.blendFrames) || track.blendFrames < 0) {
    throw new Error('blendFrames phải là số nguyên >= 0.');
  }
  track.curve = opts.curve ?? transitionCurve({ type: 'smoothstep' });
  track.defaultMode = opts.defaultMode ?? 'fk';
  if (track.defaultMode !== 'ik' && track.defaultMode !== 'fk') {
    throw new Error(`defaultMode phải là 'ik' hoặc 'fk'.`);
  }
  return track;
}
// 344: transition keyframe = switch track + blendFrames + curve riêng.
export function createIkFkTransitionTrack(opts = {}) {
  return createIkFkSwitchTrack(opts);
}
// Track chung cho các mục 🟡 (1237, 1238, 1239, 1242–1246, 1260, 1293,
// 1295–1300, 1156): kind quyết định dạng value (xem validateTrackValue;
// kind khác nhận scalar/vec tuỳ caller, sample nội suy số/vec).
export function createTimelineTrack(kind, opts = {}) {
  if (!TIMELINE_TRACK_KINDS.includes(kind)) throw new Error(`createTimelineTrack: kind ${kind} không hỗ trợ.`);
  if (kind === 'ikfk-switch') return createIkFkSwitchTrack(opts);
  if (kind === 'ik-target') return createIkTargetTrack(opts);
  if (kind === 'ik-weight') return createIkWeightTrack(opts);
  if (kind === 'pole') return createPoleTrack(opts);
  return baseTrack(kind, opts);
}

// ---------------------------------------------------------------------------
// 2. Thêm / xóa / sửa key (không mutate track gốc)
// ---------------------------------------------------------------------------
export function addKey(track, key) {
  const fps = track.fps ?? DEFAULT_FPS;
  const nk = normKey(key, fps);
  validateTrackValue(track.kind, nk.value);
  const next = track.keys.filter((k) => k.frame !== nk.frame);
  next.push(nk);
  return { ...track, keys: sortKeys(next) };
}
export function removeKey(track, frame) {
  const before = track.keys.length;
  const keys = track.keys.filter((k) => k.frame !== frame);
  return { track: { ...track, keys }, removed: keys.length < before };
}
export function updateKey(track, frame, patch = {}) {
  const i = track.keys.findIndex((k) => k.frame === frame);
  if (i < 0) throw new Error(`updateKey: không có key frame ${frame}.`);
  const merged = normKey({ ...track.keys[i], ...patch, frame }, track.fps ?? DEFAULT_FPS);
  validateTrackValue(track.kind, merged.value);
  const keys = track.keys.map((k, j) => (j === i ? merged : k));
  return { ...track, keys: sortKeys(keys) };
}
export function keyCount(track) { return track.keys?.length ?? 0; }
export function trackDurationFrames(track) {
  if (!track.keys?.length) return 0;
  return track.keys[track.keys.length - 1].frame - track.keys[0].frame;
}

// ---------------------------------------------------------------------------
// 3. Nội suy (linear + smoothstep + ease + constant)
// ---------------------------------------------------------------------------
function applyEase(u, mode) {
  if (mode === 'smoothstep') return u * u * (3 - 2 * u);
  if (mode === 'ease-in') return u * u;
  if (mode === 'ease-out') return 1 - (1 - u) * (1 - u);
  if (mode === 'ease-in-out') return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  return u; // linear
}
function lerpValue(a, b, u) {
  if (isNum(a) && isNum(b)) return a + (b - a) * u;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.map((v, k) => v + ((b[k] ?? v) - v) * u);
  }
  return cloneValue(a); // string/marker: constant (key trước)
}
export function sampleTrackAt(track, frame) {
  const keys = sortKeys(track.keys ?? []);
  if (!keys.length) return null;
  if (frame <= keys[0].frame) return cloneValue(keys[0].value);
  if (frame >= keys[keys.length - 1].frame) return cloneValue(keys[keys.length - 1].value);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].frame < frame) i++;
  const a = keys[i], b = keys[i + 1];
  const span = (b.frame - a.frame) || 1;
  let u = (frame - a.frame) / span;
  const mode = a.interpolation ?? track.defaultInterpolation ?? 'linear';
  if (mode === 'constant') return cloneValue(a.value);
  u = applyEase(clamp(u, 0, 1), mode);
  return lerpValue(a.value, b.value, u);
}
// Đo sai số nội suy: so sample track với hàm truth(frame) tại các frame cho
// trước. truth trả số hoặc vec3. Trả {meanErr, maxErr, worstFrame, samples}.
export function measureInterpolationError(track, truthFn, frames) {
  if (typeof truthFn !== 'function') throw new Error('measureInterpolationError: cần truthFn(frame).');
  const list = Array.isArray(frames) && frames.length ? frames : defaultSampleFrames(track);
  let sum = 0, max = 0, worst = null;
  const samples = [];
  for (const f of list) {
    const got = sampleTrackAt(track, f);
    const truth = truthFn(f);
    let err;
    if (isNum(got) && isNum(truth)) err = Math.abs(got - truth);
    else if (Array.isArray(got) && Array.isArray(truth)) {
      err = Math.hypot(...got.map((v, k) => v - (truth[k] ?? 0)));
    } else err = got === truth ? 0 : NaN;
    if (!Number.isFinite(err)) continue;
    sum += err;
    if (err > max) { max = err; worst = f; }
    samples.push({ frame: f, sampled: got, truth, err: +err.toFixed(6) });
  }
  return { meanErr: samples.length ? +(sum / samples.length).toFixed(6) : 0,
    maxErr: +max.toFixed(6), worstFrame: worst, samples };
}
function defaultSampleFrames(track) {
  const keys = track.keys ?? [];
  if (keys.length < 2) return [];
  const out = [];
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i].frame, b = keys[i + 1].frame;
    out.push((a + b) / 2);
    if (b - a >= 4) out.push(a + (b - a) * 0.25, a + (b - a) * 0.75);
  }
  return out;
}
export function validateTrack(track) {
  const errors = [], warnings = [];
  const keys = track.keys ?? [];
  if (!keys.length) errors.push('track không có key nào.');
  const frames = keys.map((k) => k.frame);
  for (let i = 1; i < frames.length; i++) {
    if (frames[i] <= frames[i - 1]) errors.push(`key frame không tăng: ${frames[i - 1]} -> ${frames[i]}.`);
  }
  for (const k of keys) {
    try { validateTrackValue(track.kind, k.value); }
    catch (e) { errors.push(`frame ${k.frame}: ${e.message}`); }
    if (Array.isArray(k.value) && !k.value.every(isNum)) errors.push(`frame ${k.frame}: value có phần tử không phải số.`);
    if (isNum(k.value) && !Number.isFinite(k.value)) errors.push(`frame ${k.frame}: value không hữu hạn.`);
    if (!TRACK_INTERPOLATIONS.includes(k.interpolation ?? 'linear')) {
      warnings.push(`frame ${k.frame}: interpolation lạ ${k.interpolation}.`);
    }
  }
  if (track.kind === 'ikfk-switch' && !(track.blendFrames >= 0)) errors.push('blendFrames thiếu/không hợp lệ.');
  return { ok: errors.length === 0, errors, warnings, keyCount: keys.length };
}

// ---------------------------------------------------------------------------
// 4. Transition curve (474) + IK/FK curve editor (503)
//    curve = {type, points?} — t, v đều trong [0,1].
// ---------------------------------------------------------------------------
export function transitionCurve(opts = {}) {
  const type = opts.type ?? 'smoothstep';
  if (!CURVE_TYPES.includes(type)) throw new Error(`transitionCurve: type ${type} không hỗ trợ.`);
  if (type === 'custom') {
    const points = (opts.points ?? []).map((p) => {
      if (!isNum(p.t) || !isNum(p.v)) throw new Error('custom curve point cần {t, v} số.');
      return { t: clamp(p.t, 0, 1), v: clamp(p.v, 0, 1) };
    }).sort((a, b) => a.t - b.t);
    if (points.length < 2) throw new Error('custom curve cần ít nhất 2 điểm.');
    if (points[0].t !== 0 || points[points.length - 1].t !== 1) {
      throw new Error('custom curve phải bắt đầu t=0 và kết thúc t=1.');
    }
    return { type, points, interpolation: opts.interpolation ?? 'linear' };
  }
  return { type };
}
export function sampleCurveAt(curve, t) {
  const u = clamp(t, 0, 1);
  const type = curve?.type ?? 'linear';
  if (type === 'custom') {
    const pts = curve.points ?? [];
    if (u <= pts[0].t) return pts[0].v;
    if (u >= pts[pts.length - 1].t) return pts[pts.length - 1].v;
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1].t < u) i++;
    const a = pts[i], b = pts[i + 1];
    let w = (u - a.t) / (b.t - a.t || 1);
    if (curve.interpolation === 'smoothstep') w = w * w * (3 - 2 * w);
    return a.v + (b.v - a.v) * w;
  }
  return applyEase(u, type === 'linear' ? 'linear' : type);
}
export function sampleCurveAtFrame(curve, frame, startFrame, endFrame) {
  const span = (endFrame - startFrame) || 1;
  return sampleCurveAt(curve, (frame - startFrame) / span);
}
// 503: IK/FK curve editor — đường cong ikWeight theo frame cho 1 chain.
export function createIkFkCurve(chainId, curve, opts = {}) {
  const fps = opts.fps ?? DEFAULT_FPS;
  const startFrame = opts.startFrame ?? 0;
  const endFrame = opts.endFrame ?? startFrame + 30;
  if (!(endFrame > startFrame)) throw new Error('createIkFkCurve: endFrame phải > startFrame.');
  return { kind: 'ikfk-curve', chainId, curve: curve ?? transitionCurve({ type: 'smoothstep' }),
    startFrame, endFrame, fps };
}
export function sampleIkFkCurve(editor, frame) {
  return sampleCurveAtFrame(editor.curve, frame, editor.startFrame, editor.endFrame);
}
export function setCurvePoint(editor, t, v) {
  // Chỉ sửa được curve custom; curve preset được chuyển thành custom bằng
  // cách lấy 9 mẫu (ghi rõ trong kết quả), không bịa điểm.
  let curve = editor.curve;
  let converted = false;
  if (curve.type !== 'custom') {
    const points = Array.from({ length: 9 }, (_, i) => {
      const tt = i / 8;
      return { t: tt, v: +sampleCurveAt(curve, tt).toFixed(4) };
    });
    curve = { type: 'custom', points, interpolation: 'linear' };
    converted = true;
  }
  const points = curve.points.map((p) => ({ ...p }));
  const i = points.findIndex((p) => Math.abs(p.t - t) < 1e-9);
  if (i >= 0) points[i] = { t, v: clamp(v, 0, 1) };
  else points.push({ t: clamp(t, 0, 1), v: clamp(v, 0, 1) });
  points.sort((a, b) => a.t - b.t);
  return { editor: { ...editor, curve: { ...curve, points } }, converted };
}
export function addCurvePoint(editor, t, v) { return setCurvePoint(editor, t, v); }
export function removeCurvePoint(editor, t) {
  if (editor.curve.type !== 'custom') {
    return { editor, removed: false, reason: 'curve preset (không phải custom) — không có điểm để xoá.' };
  }
  const points = editor.curve.points.filter((p) => Math.abs(p.t - t) > 1e-9);
  if (points.length < 2) {
    return { editor, removed: false, reason: 'custom curve cần giữ ít nhất 2 điểm.' };
  }
  return { editor: { ...editor, curve: { ...editor.curve, points } }, removed: true };
}

// ---------------------------------------------------------------------------
// 5. IK/FK switch sampling (458) + đo nhảy góc tại frame chuyển
//    sampleIkFkSwitchAt trả {mode, fromMode, ikWeight, blending, blendProgress}.
//    mode = mode đang hướng tới; ikWeight 1 = full IK, 0 = full FK.
// ---------------------------------------------------------------------------
export function sampleIkFkSwitchAt(track, frame) {
  const keys = sortKeys(track.keys ?? []);
  const blend = track.blendFrames ?? 0;
  const curve = track.curve ?? transitionCurve({ type: 'smoothstep' });
  const defMode = track.defaultMode ?? 'fk';
  const weightOf = (m) => (m === 'ik' ? 1 : 0);
  if (!keys.length) return { mode: defMode, fromMode: defMode, ikWeight: weightOf(defMode), blending: false, blendProgress: 0 };
  if (frame < keys[0].frame) {
    return { mode: defMode, fromMode: defMode, ikWeight: weightOf(defMode), blending: false, blendProgress: 0 };
  }
  let idx = 0;
  for (let i = 0; i < keys.length; i++) if (keys[i].frame <= frame) idx = i;
  const cur = keys[idx];
  const prevMode = idx > 0 ? keys[idx - 1].value : defMode;
  const targetMode = cur.value;
  if (prevMode === targetMode || blend === 0 || frame >= cur.frame + blend) {
    return { mode: targetMode, fromMode: prevMode, ikWeight: weightOf(targetMode), blending: false, blendProgress: 1 };
  }
  const p = (frame - cur.frame) / blend;
  const c = sampleCurveAt(curve, p);
  const w = weightOf(prevMode) + (weightOf(targetMode) - weightOf(prevMode)) * c;
  return { mode: targetMode, fromMode: prevMode, ikWeight: +w.toFixed(5), blending: true, blendProgress: +p.toFixed(4) };
}
// Dispatcher chung cho mọi kind (504 + các track 🟡).
export function sampleTimelineTrack(track, frame) {
  if (track.kind === 'ikfk-switch') return sampleIkFkSwitchAt(track, frame);
  if (track.kind === 'ikfk-curve') return sampleIkFkCurve(track, frame);
  return sampleTrackAt(track, frame);
}
// Blend 2 pose {bone:[rx,ry,rz]} theo trọng số w (0 = poseA, 1 = poseB).
export function blendPosesByWeight(poseA, poseB, w) {
  const out = {};
  for (const bone of new Set([...Object.keys(poseA ?? {}), ...Object.keys(poseB ?? {})])) {
    const a = poseA?.[bone] ?? [0, 0, 0];
    const b = poseB?.[bone] ?? [0, 0, 0];
    out[bone] = a.map((v, k) => v + ((b[k] ?? 0) - v) * w);
  }
  return out;
}
// Đo nhảy góc khi chuyển IK/FK: nội suy poseA (FK) -> poseB (IK) theo
// ikWeight tại từng frame trong cửa sổ chuyển, đo bước góc lớn nhất
// giữa 2 frame kề (°). Ngưỡng gợi ý: maxStepDeg < 10° là mượt.
export function measureSwitchJump(poseA, poseB, switchTrack, { frames = null } = {}) {
  const keys = sortKeys(switchTrack.keys ?? []);
  if (!keys.length) return { maxStepDeg: 0, meanStepDeg: 0, frames: [], note: 'không có key chuyển.' };
  const blend = switchTrack.blendFrames ?? 0;
  const start = keys[0].frame;
  const end = keys[keys.length - 1].frame + Math.max(blend, 1);
  const list = frames ?? Array.from({ length: end - start + 1 }, (_, i) => start + i);
  let prevPose = null, maxStep = 0, sum = 0, count = 0;
  const weights = [];
  for (const f of list) {
    const s = sampleIkFkSwitchAt(switchTrack, f);
    weights.push({ frame: f, ikWeight: s.ikWeight, mode: s.mode, blending: s.blending });
    const pose = blendPosesByWeight(poseA, poseB, s.ikWeight);
    if (prevPose) {
      let step = 0;
      for (const bone of Object.keys(pose)) {
        const d = Math.hypot(...pose[bone].map((v, k) => v - (prevPose[bone]?.[k] ?? 0)));
        step = Math.max(step, d);
      }
      maxStep = Math.max(maxStep, step);
      sum += step; count += 1;
    }
    prevPose = pose;
  }
  return { maxStepDeg: +maxStep.toFixed(4),
    meanStepDeg: count ? +(sum / count).toFixed(4) : 0,
    frames: weights,
    note: 'Bước góc lớn nhất giữa 2 frame kề trong cửa sổ chuyển IK/FK.' };
}
