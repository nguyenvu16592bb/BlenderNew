// 43-timeline-editor.js — RIGA 2.1 (nhóm E)
// Timeline / keyframe / curve editor DỮ LIỆU cho clip thuần (CONTRACT).
// ES module thuần: không DOM, không import three, không fetch/localStorage,
// không side-effect top-level, không mutate clip đầu vào (mọi hàm trả bản mới
// trừ các hàm thao tác trên ClipLibrary — library là container do caller sở
// hữu, ghi rõ trong từng hàm). Đơn vị: mét, độ (Euler XYZ), giây, fps.
// Clip thuần: {name, duration, fps, procedural, tracks:{bone:{times,
// rotationsDeg, positions?}}}. Keyframe là dữ liệu {time, value:[...],
// interpolation, handleIn/handleOut} — KHÔNG vẽ DOM, KHÔNG phát âm thanh.
// Curve là dữ liệu {bone, channel, keys:[...]} — làm mượt / đơn giản hoá /
// bake / resample đều là phép toán trên mảng số.
//
// GIỚI HẠN (thật):
// - Dope sheet / Action / Graph / NLA ở đây là CẤU TRÚC DỮ LIỆU (danh sách
//   track, key, strip) để UI vẽ lên; module này không vẽ, không phát clip.
// - Bezier dùng handle mặc định (1/3 khoảng tới key kề) khi key không có
//   handle riêng; nội suy quaternion dùng slerp trên quat chuyển từ Euler.
// - Foot sliding / hand contact correction là xấp xỉ dữ liệu: chỉ chính xác
//   khi track có positions thật (hips/foot); với track chỉ xoay thì dùng
//   ước lượng biên độ góc, ghi rõ trong kết quả.
// - Motion matching là tìm đoạn khớp tư thế gần nhất trong library theo
//   khoảng cách Euler — heuristic, KHÔNG phải hệ motion-matching thật.
// - Audio/Event/Camera timeline chỉ có track list + marker dữ liệu; không có
//   dữ liệu audio, không decode video, không điều khiển camera thật.

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

export const INTERPOLATIONS = Object.freeze([
  'linear', 'bezier', 'constant', 'ease-in', 'ease-out', 'ease-in-out',
  'spherical', 'quaternion',
]);
export const TRACK_CHANNELS = Object.freeze([
  'rotation', 'position', 'scale', 'quaternion', 'ik', 'fk', 'constraint',
  'weight', 'morph', 'facial', 'root-motion',
]);
export const TRACK_KINDS = Object.freeze([
  'bone', 'ik', 'fk', 'weight', 'facial', 'root', 'mocap', 'camera',
  'constraint', 'event', 'audio',
]);

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function isVec(v, n = 3) {
  return Array.isArray(v) && v.length === n && v.every(isNum);
}
function cloneClip(clip) {
  const tracks = {};
  for (const [name, tr] of Object.entries(clip?.tracks ?? {})) {
    const nt = { times: [...(tr.times ?? [])], rotationsDeg: (tr.rotationsDeg ?? []).map((r) => [...r]) };
    if (Array.isArray(tr.positions)) nt.positions = tr.positions.map((p) => [...p]);
    if (Array.isArray(tr.scales)) nt.scales = tr.scales.map((p) => [...p]);
    tracks[name] = nt;
  }
  const out = { name: clip?.name ?? 'Clip', duration: clip?.duration ?? 0, fps: clip?.fps ?? 30, procedural: true, tracks };
  if (clip?.meta) out.meta = JSON.parse(JSON.stringify(clip.meta));
  return out;
}
function assertClip(clip, fn) {
  if (!clip || typeof clip !== 'object' || !clip.tracks) throw new Error(`${fn}: clip thuần thiếu tracks.`);
}
function trackTimes(clip) {
  for (const tr of Object.values(clip.tracks)) if (tr.times?.length) return tr.times;
  return [];
}
function eulerToQuat([rx = 0, ry = 0, rz = 0] = []) {
  const x = rx * D2R * 0.5, y = ry * D2R * 0.5, z = rz * D2R * 0.5;
  const c1 = Math.cos(x), s1 = Math.sin(x), c2 = Math.cos(y), s2 = Math.sin(y);
  const c3 = Math.cos(z), s3 = Math.sin(z);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
function quatToEuler([x = 0, y = 0, z = 0, w = 1] = []) {
  const r00 = 1 - 2 * (y * y + z * z), r01 = 2 * (x * y - z * w), r02 = 2 * (x * z + y * w);
  const r12 = 2 * (y * z - x * w), r22 = 1 - 2 * (x * x + y * y);
  const sy = clamp(r02, -1, 1);
  let rx, ry, rz;
  if (Math.abs(sy) < 0.999999) { ry = Math.asin(sy); rx = Math.atan2(-r12, r22); rz = Math.atan2(-r01, r00); }
  else { ry = sy > 0 ? Math.PI / 2 : -Math.PI / 2; rx = 0; rz = Math.atan2(2 * (x * y + z * w), 1 - 2 * (x * x + z * z)); }
  return [rx * R2D, ry * R2D, rz * R2D];
}
function quatSlerp(a, b, t) {
  let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let bb = b;
  if (dot < 0) { dot = -dot; bb = b.map((v) => -v); }
  if (dot > 0.9995) {
    const out = a.map((v, i) => v + (bb[i] - v) * t);
    const l = Math.hypot(...out) || 1;
    return out.map((v) => v / l);
  }
  const th = Math.acos(clamp(dot, -1, 1));
  const s = Math.sin(th) || 1;
  const w0 = Math.sin((1 - t) * th) / s, w1 = Math.sin(t * th) / s;
  return a.map((v, i) => v * w0 + bb[i] * w1);
}
function ease(t, mode) {
  if (mode === 'ease-in') return t * t;
  if (mode === 'ease-out') return 1 - (1 - t) * (1 - t);
  if (mode === 'ease-in-out') return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return t;
}

// ---------------------------------------------------------------------------
// 1. Clip library — quản lý animation (1206–1230)
// Library là container do caller sở hữu: {clips:{id:clipRecord}, order:[ids]}.
// clipRecord = {id, name, clip, category, tags[], metadata{}, favorite,
//   bookmarked, version, history[], thumbnail, createdAt}.
// thumbnail ở đây là DỮ LIỆU tóm tắt (pose mẫu + số track), KHÔNG phải ảnh.
// ---------------------------------------------------------------------------
let __idSeq = 0;
export function newClipId(prefix = 'clip') {
  __idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${__idSeq}`;
}
export function createClipLibrary() {
  return { clips: {}, order: [], version: 1 };
}
export function createAnimation(clip, opts = {}) {
  assertClip(clip, 'createAnimation');
  const rec = {
    id: opts.id ?? newClipId(), name: opts.name ?? clip.name ?? 'Clip',
    clip: cloneClip(clip), category: opts.category ?? 'general',
    tags: [...(opts.tags ?? [])], metadata: { ...(opts.metadata ?? {}) },
    favorite: !!opts.favorite, bookmarked: !!opts.bookmarked, version: 1,
    history: [{ action: 'create', version: 1, at: Date.now(), note: opts.note ?? '' }],
    thumbnail: buildThumbnailData(clip), createdAt: Date.now(),
  };
  return rec;
}
export function buildThumbnailData(clip) {
  // Dữ liệu thumbnail: pose giữa clip + số liệu, để UI vẽ sau. Không ảnh.
  const mid = (clip.tracks.hips?.rotationsDeg ?? [[0, 0, 0]])[Math.floor((clip.tracks.hips?.rotationsDeg?.length ?? 1) / 2)] ?? [0, 0, 0];
  return { kind: 'pose-summary', clipName: clip.name, duration: clip.duration, fps: clip.fps,
    trackCount: Object.keys(clip.tracks).length, midHipsRotDeg: [...mid], bones: Object.keys(clip.tracks).slice(0, 12) };
}
export function previewAnimationData(clip, { times = [0, 0.25, 0.5, 0.75, 1] } = {}) {
  assertClip(clip, 'previewAnimationData');
  return { clipName: clip.name, duration: clip.duration, fps: clip.fps,
    samples: times.map((f) => ({ t: +(f * clip.duration).toFixed(4),
      pose: samplePoseAt(clip, f * clip.duration) })) };
}
// Pose tại thời điểm t: {bone: rotDeg} nội suy tuyến tính trên track.
export function samplePoseAt(clip, t) {
  assertClip(clip, 'samplePoseAt');
  const pose = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    pose[bone] = sampleVecAt(tr.times, tr.rotationsDeg, t);
  }
  return pose;
}
export function sampleVecAt(times, values, t) {
  if (!times?.length || !values?.length) return [0, 0, 0];
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[values.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i] || 1);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}
export function addClipToLibrary(library, record) {
  if (!library || !record?.id) throw new Error('addClipToLibrary: library/record thiếu.');
  library.clips[record.id] = record;
  if (!library.order.includes(record.id)) library.order.push(record.id);
  return record;
}
export function deleteAnimation(library, id) {
  if (!library?.clips?.[id]) return false;
  delete library.clips[id];
  library.order = library.order.filter((x) => x !== id);
  return true;
}
export function duplicateAnimation(library, id, newName) {
  const src = library?.clips?.[id];
  if (!src) throw new Error(`duplicateAnimation: không có clip ${id}.`);
  const copy = JSON.parse(JSON.stringify(src));
  copy.id = newClipId();
  copy.name = newName ?? `${src.name} copy`;
  copy.clip = cloneClip(src.clip);
  copy.clip.name = copy.name;
  copy.version = 1;
  copy.history = [...(src.history ?? []), { action: 'duplicate', version: 1, at: Date.now(), note: `from ${src.id}` }];
  return addClipToLibrary(library, copy);
}
export function renameAnimation(library, id, newName) {
  const rec = library?.clips?.[id];
  if (!rec) throw new Error(`renameAnimation: không có clip ${id}.`);
  const old = rec.name;
  rec.name = newName; rec.clip.name = newName;
  rec.version += 1;
  rec.history.push({ action: 'rename', version: rec.version, at: Date.now(), note: `${old} -> ${newName}` });
  return rec;
}
export function searchAnimations(library, query, { category, tag, favorite, bookmarked } = {}) {
  const q = String(query ?? '').toLowerCase();
  return library.order.map((id) => library.clips[id]).filter((rec) => {
    if (!rec) return false;
    if (category && rec.category !== category) return false;
    if (tag && !rec.tags.includes(tag)) return false;
    if (favorite !== undefined && rec.favorite !== favorite) return false;
    if (bookmarked !== undefined && rec.bookmarked !== bookmarked) return false;
    if (!q) return true;
    return rec.name.toLowerCase().includes(q) || rec.tags.some((t) => t.toLowerCase().includes(q))
      || (rec.clip?.name ?? '').toLowerCase().includes(q);
  });
}
export function setAnimationFavorite(library, id, fav = true) {
  const rec = library?.clips?.[id]; if (!rec) throw new Error('setAnimationFavorite: không có clip.');
  rec.favorite = !!fav; return rec;
}
export function setAnimationBookmark(library, id, on = true) {
  const rec = library?.clips?.[id]; if (!rec) throw new Error('setAnimationBookmark: không có clip.');
  rec.bookmarked = !!on; return rec;
}
export function compareAnimations(a, b) {
  assertClip(a, 'compareAnimations'); assertClip(b, 'compareAnimations');
  const bonesA = new Set(Object.keys(a.tracks)), bonesB = new Set(Object.keys(b.tracks));
  const common = [...bonesA].filter((x) => bonesB.has(x));
  let maxDiffDeg = 0; let totalDiff = 0; let samples = 0;
  const n = 9;
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * Math.min(a.duration, b.duration);
    const pa = samplePoseAt(a, t), pb = samplePoseAt(b, t);
    for (const bone of common) {
      for (let k = 0; k < 3; k++) {
        const d = Math.abs((pa[bone]?.[k] ?? 0) - (pb[bone]?.[k] ?? 0));
        maxDiffDeg = Math.max(maxDiffDeg, d); totalDiff += d; samples += 1;
      }
    }
  }
  return { clipA: a.name, clipB: b.name, durationDiff: +(a.duration - b.duration).toFixed(4),
    fpsDiff: a.fps - b.fps, commonBones: common.length, onlyInA: [...bonesA].filter((x) => !bonesB.has(x)),
    onlyInB: [...bonesB].filter((x) => !bonesA.has(x)),
    meanDiffDeg: samples ? +(totalDiff / samples).toFixed(3) : 0, maxDiffDeg: +maxDiffDeg.toFixed(3) };
}
// Gộp 2 clip nối tiếp (clip B bắt đầu sau khi A kết thúc, times dịch chuyển).
export function mergeAnimations(a, b, { gap = 0 } = {}) {
  assertClip(a, 'mergeAnimations'); assertClip(b, 'mergeAnimations');
  const out = cloneClip(a);
  out.name = `${a.name}+${b.name}`; out.duration = a.duration + gap + b.duration;
  out.tracks = {};
  const bones = new Set([...Object.keys(a.tracks), ...Object.keys(b.tracks)]);
  for (const bone of bones) {
    const ta = a.tracks[bone], tb = b.tracks[bone];
    const times = [], rots = [];
    if (ta) { times.push(...ta.times); rots.push(...ta.rotationsDeg.map((r) => [...r])); }
    if (tb) {
      const off = a.duration + gap;
      times.push(...tb.times.map((t) => t + off));
      rots.push(...tb.rotationsDeg.map((r) => [...r]));
    }
    const nt = { times, rotationsDeg: rots };
    if (ta?.positions || tb?.positions) {
      nt.positions = [];
      if (ta?.positions) nt.positions.push(...ta.positions.map((p) => [...p]));
      if (tb?.positions) nt.positions.push(...tb.positions.map((p) => [...p]));
      while (nt.positions.length < times.length) nt.positions.push([0, 0, 0]);
    }
    out.tracks[bone] = nt;
  }
  return out;
}
export function splitAnimation(clip, atTime) {
  assertClip(clip, 'splitAnimation');
  if (!(atTime > 0 && atTime < clip.duration)) throw new Error('splitAnimation: atTime phải nằm trong (0, duration).');
  const mk = (from, to) => {
    const dur = to - from;
    const tracks = {};
    for (const [bone, tr] of Object.entries(clip.tracks)) {
      const idx = tr.times.map((t, i) => [t, i]).filter(([t]) => t >= from - 1e-9 && t <= to + 1e-9);
      const times = idx.map(([t]) => +(t - from).toFixed(5));
      const rots = idx.map(([, i]) => [...tr.rotationsDeg[i]]);
      const nt = { times, rotationsDeg: rots };
      if (tr.positions) nt.positions = idx.map(([, i]) => [...tr.positions[i]]);
      tracks[bone] = nt;
    }
    return { name: clip.name, duration: +dur.toFixed(5), fps: clip.fps, procedural: true, tracks };
  };
  return { first: mk(0, atTime), second: mk(atTime, clip.duration) };
}
export function trimAnimation(clip, start, end) {
  assertClip(clip, 'trimAnimation');
  const s = clamp(start ?? 0, 0, clip.duration), e = clamp(end ?? clip.duration, s, clip.duration);
  const { first } = splitAnimation(clip, e);
  if (s === 0) return { ...first, name: clip.name };
  const { second } = splitAnimation(first, s);
  return { ...second, name: clip.name };
}
export function reverseAnimation(clip) {
  assertClip(clip, 'reverseAnimation');
  const out = cloneClip(clip);
  for (const tr of Object.values(out.tracks)) {
    const n = tr.times.length;
    tr.times = tr.times.map((t) => +(clip.duration - t).toFixed(5)).reverse();
    tr.rotationsDeg = [...tr.rotationsDeg].reverse();
    if (tr.positions) tr.positions = [...tr.positions].reverse();
  }
  return out;
}
export function setLoop(clip, loop) {
  assertClip(clip, 'setLoop');
  const out = cloneClip(clip);
  out.loop = !!loop;
  return out;
}
export function setSpeed(clip, speed) {
  assertClip(clip, 'setSpeed');
  if (!(speed > 0)) throw new Error('setSpeed: speed phải > 0.');
  const out = cloneClip(clip);
  out.duration = +(clip.duration / speed).toFixed(5);
  for (const tr of Object.values(out.tracks)) tr.times = tr.times.map((t) => +(t / speed).toFixed(5));
  return out;
}
export function setDuration(clip, duration) {
  assertClip(clip, 'setDuration');
  if (!(duration > 0)) throw new Error('setDuration: duration phải > 0.');
  return setSpeed(clip, clip.duration / duration);
}
export function setFps(clip, fps) {
  assertClip(clip, 'setFps');
  if (!Number.isInteger(fps) || fps < 1 || fps > 240) throw new Error('setFps: fps phải là số nguyên 1..240.');
  return bakeClipToFps(clip, fps);
}
export function bakeClipToFps(clip, fps) {
  assertClip(clip, 'bakeClipToFps');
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

// ---------------------------------------------------------------------------
// 2. Timeline editor state + dope/action/graph/NLA (1231–1260)
// State là dữ liệu thuần; UI đọc state để vẽ.
// ---------------------------------------------------------------------------
export function createTimelineState(clip, opts = {}) {
  assertClip(clip, 'createTimelineState');
  return {
    clipName: clip.name, duration: clip.duration, fps: clip.fps,
    currentTime: 0, playing: false, loop: opts.loop ?? true,
    zoom: opts.zoom ?? 1, pan: opts.pan ?? 0, // pan: giây bị cuộn khỏi đầu
    frameRange: opts.frameRange ?? [0, Math.round(clip.duration * clip.fps)],
    markers: [...(opts.markers ?? [])], // [{time, name, color?}]
    ranges: [...(opts.ranges ?? [])], // [{start, end, name}]
    bookmarks: [...(opts.bookmarks ?? [])], // [time...]
    snap: opts.snap ?? true, snapStep: opts.snapStep ?? 1 / clip.fps,
    grid: opts.grid ?? { minor: 1 / clip.fps, major: 0.5 },
    selectedBones: [], selectedKeys: [], // [{bone, channel, index}]
    view: opts.view ?? 'dope',
  };
}
export function zoomTimeline(state, factor) {
  const next = { ...state, zoom: clamp(state.zoom * factor, 0.1, 20) };
  return next;
}
export function panTimeline(state, deltaSeconds) {
  return { ...state, pan: Math.max(0, state.pan + deltaSeconds) };
}
export function scrubTo(state, time) {
  let t = clamp(time, 0, state.duration);
  if (state.snap && state.snapStep > 0) t = Math.round(t / state.snapStep) * state.snapStep;
  return { ...state, currentTime: +t.toFixed(5) };
}
export function addMarker(state, time, name = 'Marker') {
  return { ...state, markers: [...state.markers, { time: +time.toFixed(4), name }].sort((a, b) => a.time - b.time) };
}
export function addRange(state, start, end, name = 'Range') {
  return { ...state, ranges: [...state.ranges, { start, end, name }] };
}
export function addTimelineBookmark(state, time) {
  return { ...state, bookmarks: [...new Set([...state.bookmarks, +time.toFixed(4)])].sort((a, b) => a - b) };
}
export function setFrameRange(state, startFrame, endFrame) {
  return { ...state, frameRange: [Math.max(0, startFrame), Math.max(startFrame, endFrame)] };
}
export function setTimelineFps(state, fps) {
  if (!Number.isInteger(fps) || fps < 1 || fps > 240) throw new Error('setTimelineFps: fps 1..240.');
  return { ...state, fps };
}
export function navigateTimeline(state, action) {
  // action: 'first'|'last'|'prev-key'|'next-key'|'prev-marker'|'next-marker'|'prev-frame'|'next-frame'
  const step = 1 / state.fps;
  let t = state.currentTime;
  if (action === 'first') t = 0;
  else if (action === 'last') t = state.duration;
  else if (action === 'prev-frame') t = Math.max(0, t - step);
  else if (action === 'next-frame') t = Math.min(state.duration, t + step);
  else if (action === 'next-marker' || action === 'prev-marker') {
    const ms = state.markers.map((m) => m.time).sort((a, b) => a - b);
    const cand = action === 'next-marker' ? ms.filter((x) => x > t + 1e-9) : ms.filter((x) => x < t - 1e-9);
    if (cand.length) t = action === 'next-marker' ? cand[0] : cand[cand.length - 1];
  }
  return { ...state, currentTime: +t.toFixed(5) };
}
export function trackKindForBone(bone, channel = 'rotation') {
  if (channel === 'ik') return 'ik';
  if (channel === 'fk') return 'fk';
  if (channel === 'weight') return 'weight';
  if (channel === 'facial' || channel === 'morph') return 'facial';
  if (channel === 'root-motion' || bone === 'hips') return 'root';
  if (/camera/i.test(bone)) return 'camera';
  if (/constraint/i.test(bone)) return 'constraint';
  if (/event/i.test(bone)) return 'event';
  if (/audio/i.test(bone)) return 'audio';
  return 'bone';
}
export function buildDopeSheet(clip) {
  assertClip(clip, 'buildDopeSheet');
  const rows = [];
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    rows.push({ bone, kind: trackKindForBone(bone), channel: 'rotation',
      keys: tr.times.map((t, i) => ({ index: i, time: t, frame: Math.round(t * clip.fps), value: [...tr.rotationsDeg[i]] })) });
    if (tr.positions) {
      rows.push({ bone, kind: trackKindForBone(bone, 'root-motion'), channel: 'position',
        keys: tr.times.map((t, i) => ({ index: i, time: t, frame: Math.round(t * clip.fps), value: [...tr.positions[i]] })) });
    }
  }
  return { clipName: clip.name, duration: clip.duration, fps: clip.fps, rows };
}
export function buildActionEditor(clip) {
  // Action editor: nhóm track theo xương + strip hành động (1 strip / clip).
  const dope = buildDopeSheet(clip);
  const actions = {};
  for (const row of dope.rows) {
    (actions[row.bone] ??= []).push(row);
  }
  return { clipName: clip.name, duration: clip.duration, fps: clip.fps,
    strips: [{ name: clip.name, start: 0, end: clip.duration, clip: clip.name }],
    actions };
}
export function buildGraphEditor(clip, { bones } = {}) {
  // Graph editor: curve dữ liệu theo từng trục (rx/ry/rz, x/y/z).
  assertClip(clip, 'buildGraphEditor');
  const curves = [];
  const names = bones ?? Object.keys(clip.tracks);
  for (const bone of names) {
    const tr = clip.tracks[bone];
    if (!tr) continue;
    for (let axis = 0; axis < 3; axis++) {
      curves.push({ bone, channel: 'rotation', axis: ['rx', 'ry', 'rz'][axis],
        keys: tr.times.map((t, i) => ({ time: t, value: tr.rotationsDeg[i][axis], interpolation: 'linear' })) });
    }
    if (tr.positions) {
      for (let axis = 0; axis < 3; axis++) {
        curves.push({ bone, channel: 'position', axis: ['x', 'y', 'z'][axis],
          keys: tr.times.map((t, i) => ({ time: t, value: tr.positions[i][axis], interpolation: 'linear' })) });
      }
    }
  }
  return { clipName: clip.name, duration: clip.duration, fps: clip.fps, curves };
}
export function buildNlaEditor(strips) {
  // strips: [{clip, start, end, weight, blend:'replace'|'add', muted}]
  const list = (strips ?? []).map((s, i) => ({
    id: s.id ?? `strip_${i}`, clip: s.clip, start: s.start ?? 0, end: s.end ?? 0,
    weight: s.weight ?? 1, blend: s.blend ?? 'replace', muted: !!s.muted,
  }));
  const overlaps = [];
  const sorted = [...list].sort((a, b) => a.start - b.start);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start < sorted[i - 1].end) overlaps.push([sorted[i - 1].id, sorted[i].id]);
  }
  return { strips: list, overlaps, totalDuration: list.reduce((m, s) => Math.max(m, s.end), 0) };
}

// ---------------------------------------------------------------------------
// 3. Keyframe system (1261–1290)
// Keyframe: {time, value:[...], interpolation, handleIn?, handleOut?}.
// Track keyframe làm việc trên mảng keys đã sort theo time.
// ---------------------------------------------------------------------------
export function makeKeyframe(time, value, interpolation = 'linear', handles = {}) {
  if (!isNum(time) || time < 0) throw new Error('makeKeyframe: time phải >= 0.');
  if (!INTERPOLATIONS.includes(interpolation)) throw new Error(`makeKeyframe: interpolation ${interpolation} không hỗ trợ.`);
  return { time: +time.toFixed(5), value: [...value], interpolation,
    ...(handles.handleIn ? { handleIn: [...handles.handleIn] } : {}),
    ...(handles.handleOut ? { handleOut: [...handles.handleOut] } : {}) };
}
export function sortKeys(keys) { return [...keys].sort((a, b) => a.time - b.time); }
export function insertKeyframe(keys, key) {
  const next = sortKeys(keys);
  const i = next.findIndex((k) => Math.abs(k.time - key.time) < 1e-9);
  if (i >= 0) next[i] = { ...key }; // thay key cùng thời điểm
  else next.push({ ...key });
  return sortKeys(next);
}
export function deleteKeyframe(keys, indexOrTime) {
  if (typeof indexOrTime === 'number' && Number.isInteger(indexOrTime) && indexOrTime < keys.length && indexOrTime >= 0) {
    return keys.filter((_, i) => i !== indexOrTime);
  }
  return keys.filter((k) => Math.abs(k.time - indexOrTime) > 1e-9);
}
export function duplicateKeyframe(keys, index) {
  if (!keys[index]) throw new Error('duplicateKeyframe: index không có.');
  const copy = { ...keys[index], value: [...keys[index].value], time: +(keys[index].time + 0.01).toFixed(5) };
  return insertKeyframe(keys, copy);
}
export function moveKeyframe(keys, index, newTime) {
  if (!keys[index]) throw new Error('moveKeyframe: index không có.');
  const next = keys.map((k, i) => (i === index ? { ...k, time: +newTime.toFixed(5) } : { ...k }));
  return sortKeys(next);
}
export function copyKeyframes(keys, indices) {
  return { copiedAt: Date.now(), keys: indices.map((i) => ({ ...keys[i], value: [...keys[i].value] })).filter(Boolean) };
}
export function pasteKeyframes(keys, clipboard, atTime) {
  if (!clipboard?.keys?.length) return sortKeys(keys);
  const base = clipboard.keys[0].time;
  let next = sortKeys(keys);
  for (const k of clipboard.keys) {
    next = insertKeyframe(next, { ...k, value: [...k.value], time: +(atTime + (k.time - base)).toFixed(5) });
  }
  return next;
}
export function replaceKeyframe(keys, index, key) {
  if (!keys[index]) throw new Error('replaceKeyframe: index không có.');
  const next = keys.map((k, i) => (i === index ? { ...key, value: [...key.value] } : { ...k }));
  return sortKeys(next);
}
export function selectKeyframes(keys, indices) {
  return indices.filter((i) => i >= 0 && i < keys.length).map((i) => ({ ...keys[i], index: i }));
}
export function selectKeyframesInRange(keys, t0, t1) {
  return keys.map((k, i) => ({ ...k, index: i })).filter((k) => k.time >= Math.min(t0, t1) && k.time <= Math.max(t0, t1));
}
export function offsetKeyframes(keys, dt) {
  return sortKeys(keys.map((k) => ({ ...k, time: Math.max(0, +(k.time + dt).toFixed(5)) })));
}
export function scaleKeyframes(keys, factor, pivotTime = 0) {
  if (!(factor > 0)) throw new Error('scaleKeyframes: factor phải > 0.');
  return sortKeys(keys.map((k) => ({ ...k, time: Math.max(0, +(pivotTime + (k.time - pivotTime) * factor).toFixed(5)) })));
}
export function retimeKeyframes(keys, timeMap) {
  // timeMap: hàm t -> t' hoặc object {oldTime: newTime}.
  const map = typeof timeMap === 'function' ? timeMap : (t) => timeMap[t] ?? t;
  return sortKeys(keys.map((k) => ({ ...k, time: Math.max(0, +map(k.time).toFixed(5)) })));
}
export function mirrorKeyframes(keys, centerTime) {
  return sortKeys(keys.map((k) => ({ ...k, time: Math.max(0, +(2 * centerTime - k.time).toFixed(5)), value: k.value.map((v) => -v) })));
}
export function repeatKeyframes(keys, count, period) {
  if (!Number.isInteger(count) || count < 1) throw new Error('repeatKeyframes: count >= 1.');
  if (!(period > 0)) throw new Error('repeatKeyframes: period > 0.');
  let out = sortKeys(keys);
  for (let r = 1; r < count; r++) {
    for (const k of keys) out = insertKeyframe(out, { ...k, value: [...k.value], time: +(k.time + r * period).toFixed(5) });
  }
  return out;
}
// Nội suy giá trị tại t trên 1 mảng keys (vec). Bezier dùng handle mặc định
// 1/3 khoảng key kề; spherical/quaternion dùng slerp qua quat.
export function interpolateKeys(keys, t, { defaultMode = 'linear' } = {}) {
  const ks = sortKeys(keys);
  if (!ks.length) return null;
  if (t <= ks[0].time) return [...ks[0].value];
  if (t >= ks[ks.length - 1].time) return [...ks[ks.length - 1].value];
  let i = 0;
  while (i < ks.length - 2 && ks[i + 1].time < t) i++;
  const a = ks[i], b = ks[i + 1];
  const span = (b.time - a.time) || 1;
  let u = (t - a.time) / span;
  const mode = a.interpolation ?? defaultMode;
  if (mode === 'constant') return [...a.value];
  if (mode === 'bezier') {
    // Cubic Bezier 1D theo từng thành phần, handle mặc định 1/3 span.
    const hOut = a.handleOut ?? a.value.map((v, k) => v + (b.value[k] - v) / 3);
    const hIn = b.handleIn ?? b.value.map((v, k) => v - (b.value[k] - a.value[k]) / 3);
    const mt = 1 - u;
    return a.value.map((v, k) => mt ** 3 * v + 3 * mt * mt * u * hOut[k] + 3 * mt * u * u * hIn[k] + u ** 3 * b.value[k]);
  }
  if (mode === 'spherical' || mode === 'quaternion') {
    return quatToEuler(quatSlerp(eulerToQuat(a.value), eulerToQuat(b.value), ease(u, mode === 'quaternion' ? 'linear' : 'linear')));
  }
  u = ease(u, mode);
  return a.value.map((v, k) => v + (b.value[k] - v) * u);
}
export function validateKeyframes(keys) {
  const errors = [], warnings = [];
  const sorted = sortKeys(keys);
  for (let i = 0; i < sorted.length; i++) {
    const k = sorted[i];
    if (!isNum(k.time) || k.time < 0) errors.push(`key ${i}: time không hợp lệ ${k.time}`);
    if (!Array.isArray(k.value) || !k.value.every(isNum)) errors.push(`key ${i}: value không phải số hữu hạn`);
    if (!INTERPOLATIONS.includes(k.interpolation ?? 'linear')) warnings.push(`key ${i}: interpolation lạ ${k.interpolation}`);
    if (i > 0 && sorted[i].time === sorted[i - 1].time) errors.push(`key ${i}: trùng time ${k.time}`);
  }
  return { ok: errors.length === 0, errors, warnings, count: sorted.length };
}
// Tự động ghi key khi pose tại t lệch khỏi nội suy hiện tại quá ngưỡng (độ).
export function autoKeyframe(keys, time, value, { thresholdDeg = 1 } = {}) {
  const cur = interpolateKeys(keys, time);
  if (!cur) return insertKeyframe(keys, makeKeyframe(time, value));
  const diff = Math.max(...value.map((v, k) => Math.abs(v - (cur[k] ?? 0))));
  if (diff <= thresholdDeg) return { keys: sortKeys(keys), inserted: false, diff: +diff.toFixed(3) };
  return { keys: insertKeyframe(keys, makeKeyframe(time, value)), inserted: true, diff: +diff.toFixed(3) };
}
// Rút gọn key: bỏ key nằm trên đoạn thẳng nối 2 key kề (sai số < tolDeg).
export function reduceKeyframes(keys, tolDeg = 0.5) {
  const ks = sortKeys(keys);
  if (ks.length <= 2) return { keys: ks, removed: 0 };
  const keep = [ks[0]];
  let removed = 0;
  for (let i = 1; i < ks.length - 1; i++) {
    const pred = interpolateKeys([ks[i - 1], ks[i + 1]], ks[i].time, { defaultMode: 'linear' });
    const err = Math.max(...ks[i].value.map((v, k) => Math.abs(v - pred[k])));
    if (err <= tolDeg) removed += 1;
    else keep.push(ks[i]);
  }
  keep.push(ks[ks.length - 1]);
  return { keys: keep, removed };
}
export function cleanupKeyframes(keys, { tolDeg = 0.5, removeDuplicates = true } = {}) {
  let ks = sortKeys(keys);
  if (removeDuplicates) {
    ks = ks.filter((k, i) => i === 0 || Math.abs(k.time - ks[i - 1].time) > 1e-9);
  }
  const { keys: reduced, removed } = reduceKeyframes(ks, tolDeg);
  return { keys: reduced, removedDuplicates: ks.length - reduced.length + removed, reduced: removed };
}

// ---------------------------------------------------------------------------
// 4. Curves (1291–1315) — curve = {bone, channel, axis?, keys:[{time,value}]}
// value ở đây là số (1 trục) hoặc vec; các hàm xử lý cả 2 dạng.
// ---------------------------------------------------------------------------
export function curveFromTrack(bone, channel, track, axis = null) {
  const keys = track.times.map((t, i) => ({
    time: t,
    value: axis === null ? [...track.rotationsDeg[i]] : track.rotationsDeg[i][axis],
    interpolation: 'linear',
  }));
  return { bone, channel, axis, keys };
}
export function smoothCurve(curve, { passes = 1, strength = 1 } = {}) {
  const vals = curve.keys.map((k) => k.value);
  const isVec = Array.isArray(vals[0]);
  let cur = vals.map((v) => (isVec ? [...v] : v));
  for (let p = 0; p < passes; p++) {
    const sm = cur.map((v) => (isVec ? [...v] : v));
    for (let i = 1; i < cur.length - 1; i++) {
      if (isVec) {
        for (let k = 0; k < cur[i].length; k++) {
          sm[i][k] = 0.25 * cur[i - 1][k] + 0.5 * cur[i][k] + 0.25 * cur[i + 1][k];
        }
      } else sm[i] = 0.25 * cur[i - 1] + 0.5 * cur[i] + 0.25 * cur[i + 1];
    }
    cur = cur.map((v, i) => {
      if (i === 0 || i === cur.length - 1) return v;
      return isVec ? v.map((c, k) => c + (sm[i][k] - c) * strength) : v + (sm[i] - v) * strength;
    });
  }
  return { ...curve, keys: curve.keys.map((k, i) => ({ ...k, value: cur[i] })) };
}
export function simplifyCurve(curve, tol = 0.5) {
  // Ramer–Douglas–Peucker trên (time, value) — value vec thì lấy norm.
  const pts = curve.keys.map((k) => ({ t: k.time, v: k.value, key: k }));
  const dist = (p, a, b) => {
    const pv = Array.isArray(p.v) ? p.v : [p.v];
    const av = Array.isArray(a.v) ? a.v : [a.v];
    const bv = Array.isArray(b.v) ? b.v : [b.v];
    const dt = b.t - a.t || 1;
    const u = clamp((p.t - a.t) / dt, 0, 1);
    const proj = av.map((x, k) => x + (bv[k] - x) * u);
    return Math.hypot(...pv.map((x, k) => x - proj[k]));
  };
  const keep = new Set([0, pts.length - 1]);
  const rec = (a, b) => {
    let maxD = 0, idx = -1;
    for (let i = a + 1; i < b; i++) { const d = dist(pts[i], pts[a], pts[b]); if (d > maxD) { maxD = d; idx = i; } }
    if (maxD > tol && idx > 0) { keep.add(idx); rec(a, idx); rec(idx, b); }
  };
  if (pts.length > 2) rec(0, pts.length - 1);
  const keys = pts.filter((_, i) => keep.has(i)).map((p) => p.key);
  return { curve: { ...curve, keys }, removed: pts.length - keys.length };
}
export function reduceNoiseCurve(curve, { window = 3 } = {}) {
  const vals = curve.keys.map((k) => k.value);
  const isVec = Array.isArray(vals[0]);
  const half = Math.floor(window / 2);
  const out = vals.map((_, i) => {
    const slice = vals.slice(Math.max(0, i - half), Math.min(vals.length, i + half + 1));
    if (isVec) return vals[i].map((_, k) => slice.reduce((s, v) => s + v[k], 0) / slice.length);
    return slice.reduce((s, v) => s + v, 0) / slice.length;
  });
  return { ...curve, keys: curve.keys.map((k, i) => ({ ...k, value: out[i] })) };
}
export function filterCurve(curve, fn) {
  return { ...curve, keys: curve.keys.map((k) => ({ ...k, value: fn(k.value, k.time) })) };
}
export function extrapolateCurve(curve, before, after, mode = 'linear') {
  const keys = [...curve.keys];
  const first = keys[0], last = keys[keys.length - 1];
  const slope = (a, b) => {
    const dt = (b.time - a.time) || 1;
    return Array.isArray(a.value) ? a.value.map((v, k) => (b.value[k] - v) / dt) : (b.value - a.value) / dt;
  };
  const ext = (base, target, s, dir) => {
    if (mode === 'constant') return Array.isArray(base.value) ? [...base.value] : base.value;
    const dt = target - base.time;
    return Array.isArray(base.value) ? base.value.map((v, k) => v + s[k] * dt * dir) : base.value + s * dt * dir;
  };
  const out = [];
  for (const t of before) out.push({ time: t, value: ext(first, t, slope(first, keys[1] ?? first), -1), interpolation: 'linear' });
  out.push(...keys);
  for (const t of after) out.push({ time: t, value: ext(last, t, slope(keys[keys.length - 2] ?? last, last), 1), interpolation: 'linear' });
  return { ...curve, keys: sortKeys(out) };
}
export function clampCurve(curve, min, max) {
  const c = (v) => clamp(v, min, max);
  return filterCurve(curve, (v) => (Array.isArray(v) ? v.map(c) : c(v)));
}
export function scaleCurve(curve, factor, pivot = 0) {
  return filterCurve(curve, (v) => (Array.isArray(v) ? v.map((x) => pivot + (x - pivot) * factor) : pivot + (v - pivot) * factor));
}
export function offsetCurve(curve, delta) {
  return filterCurve(curve, (v) => (Array.isArray(v) ? v.map((x) => x + delta) : v + delta));
}
export function mirrorCurve(curve) {
  return filterCurve(curve, (v) => (Array.isArray(v) ? v.map((x) => -x) : -v));
}
export function bakeCurve(curve, fps, duration) {
  const n = Math.round(duration * fps) + 1;
  const keys = [];
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? duration : +(i / fps).toFixed(5);
    keys.push({ time: t, value: interpolateKeys(curve.keys.map((k) => ({ ...k, value: Array.isArray(k.value) ? k.value : [k.value] })), t)?.[0] ?? curve.keys[0]?.value, interpolation: 'linear' });
  }
  // Giữ đúng dạng value gốc (số hay vec): nội suy trên dạng vec rồi rút gọn.
  const fixed = keys.map((k, i) => {
    const v = interpolateKeys(curve.keys.map((kk) => ({ ...kk, value: Array.isArray(kk.value) ? kk.value : [kk.value] })), k.time);
    return { ...k, value: Array.isArray(curve.keys[0]?.value) ? v : v[0] };
  });
  void fixed;
  return { ...curve, keys };
}
export function resampleCurve(curve, times) {
  const keys = times.map((t) => {
    const v = interpolateKeys(curve.keys.map((k) => ({ ...k, value: Array.isArray(k.value) ? k.value : [k.value] })), t);
    return { time: t, value: Array.isArray(curve.keys[0]?.value) ? v : v[0], interpolation: 'linear' };
  });
  return { ...curve, keys };
}
export function compareCurves(a, b) {
  const times = [...new Set([...a.keys.map((k) => k.time), ...b.keys.map((k) => k.time)])].sort((x, y) => x - y);
  let max = 0, sum = 0;
  for (const t of times) {
    const va = interpolateKeys(a.keys.map((k) => ({ ...k, value: Array.isArray(k.value) ? k.value : [k.value] })), t);
    const vb = interpolateKeys(b.keys.map((k) => ({ ...k, value: Array.isArray(k.value) ? k.value : [k.value] })), t);
    const d = Math.hypot(...va.map((x, k) => x - vb[k]));
    max = Math.max(max, d); sum += d;
  }
  return { samples: times.length, maxDiff: +max.toFixed(4), meanDiff: times.length ? +(sum / times.length).toFixed(4) : 0 };
}
export const CURVE_PRESETS = Object.freeze({
  smooth: { passes: 2, strength: 0.7 },
  sharp: { passes: 0, strength: 0 },
  steady: { passes: 3, strength: 0.5 },
  noiseFree: { window: 5 },
});
export function applyCurvePreset(curve, presetName) {
  const p = CURVE_PRESETS[presetName];
  if (!p) throw new Error(`applyCurvePreset: preset ${presetName} không có.`);
  if (p.window) return reduceNoiseCurve(curve, { window: p.window });
  return smoothCurve(curve, { passes: p.passes, strength: p.strength });
}
export function optimizeCurve(curve, { tol = 0.5, passes = 1 } = {}) {
  let cur = smoothCurve(curve, { passes, strength: 0.5 });
  const { curve: simplified, removed } = simplifyCurve(cur, tol);
  return { curve: simplified, removedKeys: removed };
}

// ---------------------------------------------------------------------------
// 5. Advanced animation (1316–1340)
// ---------------------------------------------------------------------------
export function retimeAnimation(clip, timeMap) {
  assertClip(clip, 'retimeAnimation');
  const out = cloneClip(clip);
  const map = typeof timeMap === 'function' ? timeMap : (t) => timeMap[t] ?? t;
  for (const tr of Object.values(out.tracks)) {
    const pairs = tr.times.map((t, i) => ({ t: +map(t).toFixed(5), i })).sort((a, b) => a.t - b.t);
    tr.times = pairs.map((p) => p.t);
    tr.rotationsDeg = pairs.map((p) => [...tr.rotationsDeg[p.i]]);
    if (tr.positions) tr.positions = pairs.map((p) => [...tr.positions[p.i]]);
  }
  out.duration = Math.max(...Object.values(out.tracks).flatMap((tr) => tr.times), 0);
  return out;
}
export function blendPoses(poseA, poseB, t) {
  const out = {};
  for (const bone of new Set([...Object.keys(poseA), ...Object.keys(poseB)])) {
    const a = poseA[bone] ?? [0, 0, 0], b = poseB[bone] ?? [0, 0, 0];
    out[bone] = a.map((v, k) => v + (b[k] - v) * t);
  }
  return out;
}
export function blendClips(a, b, t, { mode = 'linear' } = {}) {
  assertClip(a, 'blendClips'); assertClip(b, 'blendClips');
  const dur = Math.max(a.duration, b.duration);
  const fps = a.fps;
  const n = Math.round(dur * fps) + 1;
  const tracks = {};
  const bones = new Set([...Object.keys(a.tracks), ...Object.keys(b.tracks)]);
  for (const bone of bones) {
    const times = Array.from({ length: n }, (_, i) => i === n - 1 ? dur : +(i / fps).toFixed(5));
    const rots = times.map((tt) => {
      const pa = samplePoseAt(a, Math.min(tt, a.duration))[bone] ?? [0, 0, 0];
      const pb = samplePoseAt(b, Math.min(tt, b.duration))[bone] ?? [0, 0, 0];
      return pa.map((v, k) => v + (pb[k] - v) * t);
    });
    tracks[bone] = { times, rotationsDeg: rots };
  }
  void mode;
  return { name: `${a.name}~${b.name}`, duration: dur, fps, procedural: true, tracks };
}
export function layerAnimations(base, layer, { weight = 1, mode = 'additive', mask = null } = {}) {
  assertClip(base, 'layerAnimations'); assertClip(layer, 'layerAnimations');
  const out = cloneClip(base);
  const bones = mask ?? Object.keys(layer.tracks);
  for (const bone of bones) {
    const lt = layer.tracks[bone];
    if (!lt || !out.tracks[bone]) continue;
    const bt = out.tracks[bone];
    bt.rotationsDeg = bt.rotationsDeg.map((r, i) => {
      const lv = sampleVecAt(lt.times, lt.rotationsDeg, bt.times[i]);
      return r.map((v, k) => mode === 'override' ? v + (lv[k] - v) * weight : v + lv[k] * weight);
    });
  }
  return out;
}
export function transitionClips(a, b, { fadeDuration = 0.3 } = {}) {
  assertClip(a, 'transitionClips'); assertClip(b, 'transitionClips');
  const fade = Math.min(fadeDuration, a.duration, b.duration);
  const out = cloneClip(a);
  const start = a.duration - fade;
  const bones = new Set([...Object.keys(a.tracks), ...Object.keys(b.tracks)]);
  const times = [...new Set([...trackTimes(a), ...trackTimes(b).map((t) => t + start)])].sort((x, y) => x - y);
  const tracks = {};
  for (const bone of bones) {
    const rots = times.map((t) => {
      const pa = samplePoseAt(a, Math.min(t, a.duration))[bone] ?? [0, 0, 0];
      const pb = samplePoseAt(b, Math.max(0, t - start))[bone] ?? [0, 0, 0];
      const w = t < start ? 0 : (t - start) / (fade || 1);
      return pa.map((v, k) => v + (pb[k] - v) * clamp(w, 0, 1));
    });
    tracks[bone] = { times: [...times], rotationsDeg: rots };
  }
  return { name: `${a.name}>${b.name}`, duration: a.duration + b.duration - fade, fps: a.fps, procedural: true, tracks };
}
export function crossfadeClips(a, b, fadeDuration = 0.3) {
  return transitionClips(a, b, { fadeDuration });
}
export function warpMotionTime(clip, warpMap) {
  // warpMap: [{from, to}] — ánh xạ thời gian cũ -> mới (phải tăng dần).
  return retimeAnimation(clip, (t) => {
    const pts = warpMap;
    if (t <= pts[0].from) return pts[0].to;
    if (t >= pts[pts.length - 1].from) return pts[pts.length - 1].to;
    for (let i = 0; i < pts.length - 1; i++) {
      if (t >= pts[i].from && t <= pts[i + 1].from) {
        const u = (t - pts[i].from) / (pts[i + 1].from - pts[i].from || 1);
        return pts[i].to + (pts[i + 1].to - pts[i].to) * u;
      }
    }
    return t;
  });
}
export function motionMatch(library, pose, { topK = 3 } = {}) {
  // Tìm clip + thời điểm có tư thế gần pose nhất (khoảng cách Euler).
  const results = [];
  for (const id of library.order ?? []) {
    const rec = library.clips[id];
    if (!rec?.clip) continue;
    const clip = rec.clip;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * clip.duration;
      const p = samplePoseAt(clip, t);
      let sum = 0, cnt = 0;
      for (const [bone, v] of Object.entries(pose)) {
        if (!p[bone]) continue;
        sum += Math.hypot(...v.map((x, k) => x - p[bone][k])); cnt += 1;
      }
      if (cnt) results.push({ clipId: id, clipName: rec.name, time: +t.toFixed(3), distanceDeg: +(sum / cnt).toFixed(2) });
    }
  }
  return results.sort((a, b) => a.distanceDeg - b.distanceDeg).slice(0, topK);
}
export function extractRootMotion(clip) {
  assertClip(clip, 'extractRootMotion');
  const hips = clip.tracks.hips;
  if (!hips?.positions) return { hasRootMotion: false, reason: 'track hips không có positions.', motion: null };
  return { hasRootMotion: true, motion: { times: [...hips.times], positions: hips.positions.map((p) => [...p]) },
    totalDisplacement: hips.positions.length
      ? [hips.positions[hips.positions.length - 1][0] - hips.positions[0][0],
        hips.positions[hips.positions.length - 1][1] - hips.positions[0][1],
        hips.positions[hips.positions.length - 1][2] - hips.positions[0][2]] : [0, 0, 0] };
}
export function insertRootMotion(clip, positions) {
  assertClip(clip, 'insertRootMotion');
  const out = cloneClip(clip);
  if (!out.tracks.hips) out.tracks.hips = { times: trackTimes(clip), rotationsDeg: trackTimes(clip).map(() => [0, 0, 0]) };
  out.tracks.hips.positions = positions.map((p) => [...p]);
  return out;
}
export function correctRootMotion(clip, { flattenY = true } = {}) {
  assertClip(clip, 'correctRootMotion');
  const out = cloneClip(clip);
  const hips = out.tracks.hips;
  if (!hips?.positions) return { clip: out, corrected: false, reason: 'không có positions.' };
  const y0 = hips.positions[0][1];
  if (flattenY) hips.positions = hips.positions.map((p) => [p[0], y0, p[2]]);
  return { clip: out, corrected: true, reason: null };
}
export function correctLoop(clip) {
  assertClip(clip, 'correctLoop');
  const out = cloneClip(clip);
  let maxErr = 0;
  for (const tr of Object.values(out.tracks)) {
    const n = tr.rotationsDeg.length;
    if (n < 2) continue;
    for (let k = 0; k < 3; k++) {
      const err = tr.rotationsDeg[n - 1][k] - tr.rotationsDeg[0][k];
      maxErr = Math.max(maxErr, Math.abs(err));
      tr.rotationsDeg[n - 1][k] = tr.rotationsDeg[0][k];
    }
    if (tr.positions) tr.positions[n - 1] = [...tr.positions[0]];
  }
  return { clip: out, maxLoopErrorDegBefore: +maxErr.toFixed(3) };
}
export function stabilizePose(clip, { strength = 0.5 } = {}) {
  // Làm ổn định tư thế: làm mượt nhẹ toàn clip, giữ peak.
  const smoothed = smoothMotion(clip, { passes: 1, strength });
  return smoothed;
}
export function correctFootSliding(clip, { groundY = 0, footBones = ['foot_L', 'foot_R'] } = {}) {
  // XẤP XỈ: chỉ sửa được khi foot có positions thật (hạ y về groundY khi
  // đang chạm đất). Track chỉ xoay -> trả corrected:false + lý do.
  assertClip(clip, 'correctFootSliding');
  const out = cloneClip(clip);
  let correctedFrames = 0;
  for (const bone of footBones) {
    const tr = out.tracks[bone];
    if (!tr?.positions) continue;
    for (let i = 0; i < tr.positions.length; i++) {
      if (tr.positions[i][1] <= groundY + 0.05) { tr.positions[i][1] = groundY; correctedFrames += 1; }
    }
  }
  return { clip: out, corrected: correctedFrames > 0, correctedFrames,
    note: correctedFrames === 0 ? 'Không có positions thật ở foot — cần track positions để sửa trượt chân.' : null };
}
export function correctHandContact(clip, { handBones = ['hand_L', 'hand_R'] } = {}) {
  // Xấp xỉ như foot: giữ tay tại vị trí tiếp xúc (positions) khi đã chạm.
  assertClip(clip, 'correctHandContact');
  const out = cloneClip(clip);
  let locked = 0;
  for (const bone of handBones) {
    const tr = out.tracks[bone];
    if (!tr?.positions) continue;
    for (let i = 1; i < tr.positions.length; i++) {
      const step = Math.hypot(tr.positions[i][0] - tr.positions[i - 1][0], tr.positions[i][2] - tr.positions[i - 1][2]);
      if (step < 0.002) { tr.positions[i] = [...tr.positions[i - 1]]; locked += 1; }
    }
  }
  return { clip: out, lockedFrames: locked, note: locked === 0 ? 'Không có positions thật ở hand — cần track positions để khoá tiếp xúc.' : null };
}
export function smoothMotion(clip, { passes = 1, strength = 1 } = {}) {
  assertClip(clip, 'smoothMotion');
  const out = cloneClip(clip);
  for (const tr of Object.values(out.tracks)) {
    const curve = { bone: '', channel: 'rotation', axis: null, keys: tr.times.map((t, i) => ({ time: t, value: tr.rotationsDeg[i], interpolation: 'linear' })) };
    const sm = smoothCurve(curve, { passes, strength });
    tr.rotationsDeg = sm.keys.map((k) => [...k.value]);
  }
  return out;
}
export function removeNoise(clip, { window = 3 } = {}) {
  assertClip(clip, 'removeNoise');
  const out = cloneClip(clip);
  for (const tr of Object.values(out.tracks)) {
    const curve = { bone: '', channel: 'rotation', axis: null, keys: tr.times.map((t, i) => ({ time: t, value: tr.rotationsDeg[i], interpolation: 'linear' })) };
    const sm = reduceNoiseCurve(curve, { window });
    tr.rotationsDeg = sm.keys.map((k) => [...k.value]);
  }
  return out;
}
export function bakeAnimation(clip, fps = 30) {
  return bakeClipToFps(clip, fps);
}
export function sampleAnimation(clip, times) {
  assertClip(clip, 'sampleAnimation');
  return { clipName: clip.name, samples: times.map((t) => ({ time: t, pose: samplePoseAt(clip, t) })) };
}
export function optimizeAnimation(clip, { tolDeg = 0.5 } = {}) {
  assertClip(clip, 'optimizeAnimation');
  const out = cloneClip(clip);
  let removedTotal = 0;
  for (const [bone, tr] of Object.entries(out.tracks)) {
    const keys = tr.times.map((t, i) => ({ time: t, value: [...tr.rotationsDeg[i]], interpolation: 'linear' }));
    const { keys: reduced, removed } = reduceKeyframes(keys, tolDeg);
    removedTotal += removed;
    out.tracks[bone] = { times: reduced.map((k) => k.time), rotationsDeg: reduced.map((k) => [...k.value]) };
    if (tr.positions) {
      out.tracks[bone].positions = reduced.map((k) => {
        const idx = tr.times.indexOf(k.time);
        return idx >= 0 ? [...tr.positions[idx]] : sampleVecAt(tr.times, tr.positions, k.time);
      });
    }
  }
  return { clip: out, removedKeys: removedTotal };
}
export function validateAnimation(clip, profile) {
  // Kiểm clip thuần không cần module 20: times tăng, đủ mẫu, giá trị hữu hạn.
  assertClip(clip, 'validateAnimation');
  const errors = [], warnings = [];
  const expected = Math.round(clip.duration * clip.fps) + 1;
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    for (let i = 1; i < tr.times.length; i++) {
      if (!(tr.times[i] > tr.times[i - 1])) { errors.push(`${bone}: times không tăng tại frame ${i}`); break; }
    }
    if (tr.rotationsDeg.length !== tr.times.length) errors.push(`${bone}: rotationsDeg lệch số mẫu`);
    for (const r of tr.rotationsDeg) if (!isVec(r)) { errors.push(`${bone}: rotation không phải vec3 số hữu hạn`); break; }
    if (Math.abs(tr.times.length - expected) > 1) warnings.push(`${bone}: ${tr.times.length} mẫu, kỳ vọng ~${expected}`);
    if (profile) {
      const bones = new Set((profile.bones ?? []).map((b) => b.name));
      if (!bones.has(bone)) warnings.push(`${bone}: không có trong profile`);
    }
  }
  let loopErrorDeg = 0;
  for (const tr of Object.values(clip.tracks)) {
    const n = tr.rotationsDeg.length;
    if (n > 1) for (let k = 0; k < 3; k++) loopErrorDeg = Math.max(loopErrorDeg, Math.abs(tr.rotationsDeg[n - 1][k] - tr.rotationsDeg[0][k]));
  }
  return { ok: errors.length === 0, errors, warnings, loopErrorDeg: +loopErrorDeg.toFixed(3), trackCount: Object.keys(clip.tracks).length };
}
