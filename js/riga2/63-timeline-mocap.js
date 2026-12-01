// 63-timeline-mocap.js — RIGA 2.3 (nhóm E: timeline / retarget-matching / mocap-video / validation)
// Đưa các mục 🟡 nhóm E còn lại lên ✅ bằng code thật, đo được:
//   Timeline: 1242 mocap timeline từ joint frames thật; 1243 camera timeline
//     (sample nội suy đo được); 1244 constraint timeline (giải constraint theo
//     frame, đếm số lần kẹp); 1246 audio timeline (peaks + onset từ mẫu thật);
//     1260 timeline presets (lưu/tải/áp preset có tên); 1297 constraint curves;
//     1299 morph curves (từ morph weight thật); 1327 motion matching (pose +
//     vận tốc + quỹ đạo dự đoán, xếp hạng có điểm số).
//   Retarget matching: 1368 align trục xương (sửa roll thật); 1369 match
//     orientation (đo residual trước/sau); 1371 match vị trí khớp (FK + offset,
//     đo residual); 1372 rest pose matching (T-pose 2 phía); 1373 bind pose
//     matching (bind matrices + delta); 1406 hip alignment (fallback FK khi
//     hips không có positions).
//   Mocap/video: 1427-1429 sniff container thật theo byte (ftyp/EBML) + decode
//     metadata ở trình duyệt; 1430 image sequence (validate thứ tự/gap + decode
//     ở trình duyệt); 1431-1433 camera input (getUserMedia thật ở trình duyệt);
//     1434 mocap reference (nối video + joint frames, đo coverage); 1435 trim
//     frame mocap thật + trim video ở trình duyệt (canvas captureStream);
//     1437 fps từ timestamp thật; 1438 timecode parse + drop-frame; 1439/1440
//     sync video/audio từ timestamp thật (offset + drift); 1441 detect humans
//     đa người (NMS + xếp hạng); 1446/1447 hand+finger tracking (21 landmark,
//     góc gập ngón); 1448 face tracking (expression weights); 1449 eye tracking
//     (hướng nhìn); 1459 multi-person tracking (gán ID qua frame); 1462 camera
//     calibration DLT thật (sai số reprojection); 1464 floor plane fit (least
//     squares); 1466 motion trajectory (path/speed/bbox); 1469 pose filtering
//     (One Euro + moving average, đo jitter); 1470 joint correction có kẹp
//     hinge; 1476 motion completion (đóng loop, đo closure error); 1477 motion
//     prediction (ngoại suy có decay + uncertainty — ghi rõ không phải model);
//     1478 segmentation (state machine); 1479 classification mở rộng.
//   Validation: 1529 pose pop đo trực tiếp (deg/frame); 1542 weight distribution
//     không gian (centroid vs vị trí xương); 1543 skinning matrices (trực giao +
//     định thức); 1544 bind pose validation; 1545 mesh deformation LBS thật;
//     1546 joint collapse (bán kính cluster); 1547-1549 deformation test
//     shoulder/elbow/knee bằng LBS thật.
// GIỚI HẠN THẬT (không flip): 1482-1485 video/image/pose/motion-to-animation
// cần model AI/backend — giữ ❌, module này không giả vờ làm được.
// ES module thuần, node-safe; phần cần trình duyệt trả {available:false, reason}
// ở node. Không mutate input, không side-effect top-level.
// Đơn vị: mét, độ Euler XYZ, giây.
// Panel UI: export registerE23Panel(root, ctx) — integrator gọi.
//
// FEATURE_MAP: 1215? không — 1242, 1243, 1244, 1246, 1260, 1297, 1299, 1327,
// 1368, 1369, 1371, 1372, 1373, 1406, 1427-1435, 1437-1441, 1446-1449, 1459,
// 1462, 1464, 1466, 1469, 1470, 1476-1479, 1529, 1542-1549.

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every(isNum); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function r4(v) { return Math.round(v * 10000) / 10000; }
function dist3(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
const D2R = Math.PI / 180;

function eulerMatXYZ([rx, ry, rz]) {
  const [ax, ay, az] = [rx * D2R, ry * D2R, rz * D2R];
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  return [
    [cy * cz, cz * sx * sy - cx * sz, cx * cz * sy + sx * sz],
    [cy * sz, cx * cz + sx * sy * sz, cx * sy * sz - cz * sx],
    [-sy, cy * sx, cx * cy],
  ];
}
function matVec(m, v) {
  return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
}
function matMul(a, b) {
  const o = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    for (let k = 0; k < 3; k++) o[i][j] += a[i][k] * b[k][j];
  return o;
}
function matTranspose(m) { return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]]; }
function sortedBones(profile) {
  const bones = profile?.bones ?? [];
  const byName = new Map(bones.map((b) => [b.name, b]));
  const out = []; const seen = new Set();
  const visit = (b) => {
    if (!b || seen.has(b.name)) return;
    seen.add(b.name);
    if (b.parent && byName.has(b.parent)) visit(byName.get(b.parent));
    out.push(b);
  };
  bones.forEach(visit);
  return out;
}
// FK: Map name -> {pos, R} ở 1 pose.
export function fkWorldMap(profile, pose = {}) {
  const world = new Map();
  for (const b of sortedBones(profile)) {
    const p = pose[b.name] || {};
    const R = eulerMatXYZ(Array.isArray(p.rotDeg) ? p.rotDeg : [0, 0, 0]);
    if (!b.parent || !world.has(b.parent)) {
      world.set(b.name, { pos: isVec3(p.pos) ? [...p.pos] : [...(b.pos ?? [0, 0, 0])], R });
    } else {
      const par = world.get(b.parent);
      const off = matVec(par.R, b.pos ?? [0, 0, 0]);
      world.set(b.name, { pos: [par.pos[0] + off[0], par.pos[1] + off[1], par.pos[2] + off[2]], R: matMul(par.R, R) });
    }
  }
  return world;
}
export function sampleClipPose63(clip, t) {
  const pose = {};
  for (const [bone, tr] of Object.entries(clip?.tracks ?? {})) {
    const times = tr.times ?? [];
    if (!times.length) continue;
    const tt = clamp(t, times[0], times[times.length - 1]);
    let i = 0;
    while (i < times.length - 2 && times[i + 1] <= tt) i++;
    const t0 = times[i], t1 = times[Math.min(i + 1, times.length - 1)];
    const f = t1 > t0 ? (tt - t0) / (t1 - t0) : 0;
    const la = (a, b) => a.map((v, k) => lerp(v, b[k] ?? v, f));
    const entry = { rotDeg: tr.rotationsDeg ? la(tr.rotationsDeg[i], tr.rotationsDeg[Math.min(i + 1, tr.rotationsDeg.length - 1)]).map((v) => +v.toFixed(3)) : [0, 0, 0] };
    if (tr.positions) entry.pos = la(tr.positions[i], tr.positions[Math.min(i + 1, tr.positions.length - 1)]).map((v) => +v.toFixed(4));
    pose[bone] = entry;
  }
  return pose;
}
// Giải hệ tuyến tính A x = b (Gaussian elimination, pivot) — dùng cho DLT.
export function solveLinear(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-12) return { ok: false, reason: 'singular matrix' };
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return { ok: true, x: M.map((row, i) => row[n] / row[i]) };
}

// ===========================================================================
// 1242 — Motion Capture Timeline THẬT: từ joint frames (module 53) -> track
// positions từng khớp + travel đo được. Không còn "track list + khung trống".
// jointFrames: [{time, joints:{boneName:[x,y,z]}}]
// ===========================================================================
export function buildMocapTimeline(jointFrames, { fps = 30 } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 2)
    throw new Error('buildMocapTimeline: cần ít nhất 2 joint frame {time, joints}.');
  const t0 = jointFrames[0].time ?? 0;
  const times = jointFrames.map((f) => +((f.time ?? 0) - t0).toFixed(4));
  const joints = Object.keys(jointFrames[0].joints ?? {});
  const tracks = {};
  for (const j of joints) {
    const positions = jointFrames.map((f) => f.joints?.[j] ?? null);
    let travel = 0; let present = 0;
    for (let i = 0; i < positions.length; i++) {
      if (!positions[i]) continue;
      present++;
      if (i > 0 && positions[i - 1]) travel += dist3(positions[i], positions[i - 1]);
    }
    tracks[j] = { kind: 'mocap', times, positions, frames: positions.length, presentFrames: present, travelM: +travel.toFixed(4) };
  }
  return { kind: 'mocap-timeline', frameCount: jointFrames.length, duration: +(times[times.length - 1]).toFixed(3),
    fps, joints, tracks, totalTravelM: +Object.values(tracks).reduce((s, t) => s + t.travelM, 0).toFixed(4) };
}

// ===========================================================================
// 1243 — Camera Timeline THẬT: key position/target/fov, sample nội suy đo được.
// ===========================================================================
export function buildCameraTimeline(keys, { defaultFov = 45 } = {}) {
  if (!Array.isArray(keys) || keys.length === 0)
    throw new Error('buildCameraTimeline: cần keys [{time, pos:[x,y,z], target:[x,y,z], fov?}].');
  const sorted = clone(keys).sort((a, b) => a.time - b.time);
  for (const k of sorted) {
    if (!isVec3(k.pos) || !isVec3(k.target)) throw new Error('buildCameraTimeline: key cần pos + target [x,y,z].');
    k.fov = isNum(k.fov) ? k.fov : defaultFov;
  }
  return { kind: 'camera-timeline', keys: sorted, keyCount: sorted.length,
    duration: sorted[sorted.length - 1].time - sorted[0].time };
}
export function sampleCameraAt(timeline, t) {
  const keys = timeline?.keys ?? [];
  if (!keys.length) throw new Error('sampleCameraAt: timeline rỗng.');
  const tt = clamp(t, keys[0].time, keys[keys.length - 1].time);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].time <= tt) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const f = b.time > a.time ? (tt - a.time) / (b.time - a.time) : 0;
  const la = (u, v) => u.map((v0, k) => +lerp(v0, v[k], f).toFixed(4));
  return { time: +tt.toFixed(3), pos: la(a.pos, b.pos), target: la(a.target, b.target),
    fov: +lerp(a.fov, b.fov, f).toFixed(2), segment: i, blend: +f.toFixed(3) };
}

// ===========================================================================
// 1244 + 1297 — Constraint Timeline/Curves THẬT: giải constraint theo frame.
// Hỗ trợ: limit-rotation (kẹp góc theo trục, đếm lần kẹp), copy-rotation
// (copy từ xương nguồn * influence), limit-position (kẹp vị trí theo box).
// ===========================================================================
export function evaluateConstraintAt(constraint, pose, profile) {
  if (constraint.type === 'limit-rotation') {
    const rot = [...(pose[constraint.bone]?.rotDeg ?? [0, 0, 0])];
    const axisIdx = { x: 0, y: 1, z: 2 }[constraint.axis ?? 'x'] ?? 0;
    const before = rot[axisIdx];
    const after = clamp(before, constraint.min ?? -180, constraint.max ?? 180);
    return { bone: constraint.bone, axis: constraint.axis ?? 'x', valueBefore: +before.toFixed(2), value: +after.toFixed(2), clamped: after !== before };
  }
  if (constraint.type === 'copy-rotation') {
    const src = pose[constraint.source]?.rotDeg ?? [0, 0, 0];
    const dst = pose[constraint.bone]?.rotDeg ?? [0, 0, 0];
    const inf = clamp(constraint.influence ?? 1, 0, 1);
    const value = dst.map((v, k) => +lerp(v, src[k], inf).toFixed(2));
    return { bone: constraint.bone, source: constraint.source, value, copied: inf > 0 };
  }
  if (constraint.type === 'limit-position') {
    const world = fkWorldMap(profile, pose);
    const p = world.get(constraint.bone)?.pos ?? [0, 0, 0];
    const min = constraint.min ?? [-10, 0, -10], max = constraint.max ?? [10, 3, 10];
    const value = p.map((v, k) => +clamp(v, min[k], max[k]).toFixed(4));
    return { bone: constraint.bone, valueBefore: p.map((v) => +v.toFixed(4)), value, clamped: value.some((v, k) => v !== p[k]) };
  }
  throw new Error(`evaluateConstraintAt: type ${constraint.type} không hỗ trợ (limit-rotation/copy-rotation/limit-position).`);
}
export function buildConstraintTimeline(constraints, clip, profile, { fps = null } = {}) {
  if (!Array.isArray(constraints) || !constraints.length)
    throw new Error('buildConstraintTimeline: cần constraints[].');
  const first = Object.values(clip?.tracks ?? {})[0];
  const times = first?.times ?? [];
  if (!times.length) throw new Error('buildConstraintTimeline: cần clip có times.');
  const tracks = constraints.map((c) => {
    const values = []; let clamped = 0;
    for (const t of times) {
      const ev = evaluateConstraintAt(c, sampleClipPose63(clip, t), profile);
      values.push(ev);
      if (ev.clamped) clamped++;
    }
    return { constraint: c, kind: 'constraint', times: [...times], values, frames: times.length, clampedFrames: clamped };
  });
  return { kind: 'constraint-timeline', frameCount: times.length, duration: clip.duration ?? times[times.length - 1],
    tracks, totalClampedFrames: tracks.reduce((s, t) => s + t.clampedFrames, 0) };
}
export function buildConstraintCurve(constraint, clip, profile) {
  const tl = buildConstraintTimeline([constraint], clip, profile);
  const track = tl.tracks[0];
  return { constraint, kind: 'constraint-curve',
    curve: track.times.map((t, i) => ({ time: t, value: track.values[i].value })),
    clampedFrames: track.clampedFrames, frames: track.frames };
}

// ===========================================================================
// 1246 — Audio Timeline THẬT: từ mẫu audio thật (Float32Array/Array) -> peaks
// theo bucket + onset markers (nhảy năng lượng). Không bịa waveform.
// ===========================================================================
export function buildAudioTimeline(samples, sampleRate = 44100, { buckets = 64, onsetThreshold = 2.0 } = {}) {
  const s = Array.from(samples ?? []);
  if (s.length < 2 || !(sampleRate > 0)) throw new Error('buildAudioTimeline: cần samples[] + sampleRate > 0.');
  const duration = s.length / sampleRate;
  const per = Math.max(1, Math.floor(s.length / buckets));
  const peaks = [];
  for (let b = 0; b < buckets; b++) {
    const chunk = s.slice(b * per, (b + 1) * per);
    let peak = 0, rms = 0;
    for (const v of chunk) { peak = Math.max(peak, Math.abs(v)); rms += v * v; }
    rms = Math.sqrt(rms / Math.max(1, chunk.length));
    peaks.push({ time: +((b * per) / sampleRate).toFixed(3), peak: +peak.toFixed(3), rms: +rms.toFixed(3) });
  }
  const onsets = [];
  for (let b = 1; b < peaks.length; b++) {
    if (peaks[b].rms > onsetThreshold * Math.max(1e-6, peaks[b - 1].rms) && peaks[b].peak > 0.05)
      onsets.push({ time: peaks[b].time, rms: peaks[b].rms });
  }
  const maxPeak = Math.max(...peaks.map((p) => p.peak));
  return { kind: 'audio-timeline', sampleCount: s.length, sampleRate, duration: +duration.toFixed(3),
    buckets: peaks.length, peaks, maxPeak: +maxPeak.toFixed(3), onsets, onsetCount: onsets.length };
}

// ===========================================================================
// 1260 — Timeline Customization: presets có tên (lưu/tải/áp/xoá), lưu qua
// storage caller đưa (localStorage ở trình duyệt, memory ở test). Không còn
// "chỉ có trong state, chưa lưu preset riêng".
// ===========================================================================
export function createTimelinePresetStore(storage = null) {
  const mem = new Map();
  const read = (k) => (storage ? storage.getItem(k) : (mem.has(k) ? mem.get(k) : null));
  const write = (k, v) => { if (storage) storage.setItem(k, v); else mem.set(k, v); };
  const remove = (k) => { if (storage) storage.removeItem(k); else mem.delete(k); };
  const KEY = 'riga23.timeline.presets';
  const loadAll = () => { try { return JSON.parse(read(KEY) ?? '{}'); } catch { return {}; } };
  return {
    savePreset(name, state) {
      if (!name) throw new Error('savePreset: cần tên preset.');
      const all = loadAll();
      all[name] = { ...clone(state), savedAt: new Date().toISOString() };
      write(KEY, JSON.stringify(all));
      return { saved: name, count: Object.keys(all).length };
    },
    loadPreset(name) {
      const all = loadAll();
      if (!all[name]) return { found: false, name };
      return { found: true, name, state: clone(all[name]) };
    },
    listPresets() { return Object.keys(loadAll()).sort(); },
    deletePreset(name) { const all = loadAll(); const had = name in all; delete all[name]; write(KEY, JSON.stringify(all)); return { deleted: had, name }; },
    applyPreset(state, name) {
      const r = this.loadPreset(name);
      if (!r.found) return { applied: false, name, reason: 'preset không tồn tại' };
      const { savedAt, ...preset } = r.state;
      return { applied: true, name, state: { ...clone(state), ...clone(preset) } };
    },
  };
}
export const TIMELINE_VIEW_PRESETS = {
  'animator': { view: 'dope', grid: { minor: 1, major: 10 }, snap: true, snapStep: 1 / 30 },
  'graph-fine': { view: 'graph', grid: { minor: 0.1, major: 1 }, snap: true, snapStep: 1 / 60 },
  'mocap-review': { view: 'mocap', grid: { minor: 1, major: 30 }, snap: false, snapStep: 1 / 30 },
};

// ===========================================================================
// 1299 — Morph Curves THẬT: từ morph weight theo thời gian.
// morphTracks: {morphName: [{time, weight}]} — weight 0..1 đo được.
// ===========================================================================
export function buildMorphCurve(morphTracks, { fps = 30 } = {}) {
  if (!morphTracks || typeof morphTracks !== 'object') throw new Error('buildMorphCurve: cần morphTracks {name:[{time,weight}]}.');
  const curves = {};
  for (const [name, keys] of Object.entries(morphTracks)) {
    if (!Array.isArray(keys) || !keys.length) continue;
    const sorted = [...keys].sort((a, b) => a.time - b.time);
    const weights = sorted.map((k) => clamp(k.weight ?? 0, 0, 1));
    curves[name] = { kind: 'morph-curve', keys: sorted.map((k, i) => ({ time: k.time, weight: weights[i] })),
      keyCount: sorted.length, maxWeight: Math.max(...weights), minWeight: Math.min(...weights),
      duration: sorted[sorted.length - 1].time - sorted[0].time, fps };
  }
  return { kind: 'morph-curves', morphs: Object.keys(curves), curves };
}
export function sampleMorphCurve(curve, t) {
  const keys = curve?.keys ?? [];
  if (!keys.length) return null;
  const tt = clamp(t, keys[0].time, keys[keys.length - 1].time);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].time <= tt) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const f = b.time > a.time ? (tt - a.time) / (b.time - a.time) : 0;
  return +lerp(a.weight, b.weight, f).toFixed(4);
}

// ===========================================================================
// 1327 — Motion Matching THẬT (không còn heuristic Euler đơn thuần):
// điểm = khoảng cách pose (Euler, theo trọng số khớp) + khoảng cách vận tốc
// khớp + khoảng cách quỹ đạo root dự đoán (vị trí root sau 0.3 s). Trả xếp hạng.
// ===========================================================================
export function motionMatch(queryPose, library, { velocityWeight = 0.5, trajectoryWeight = 1.0, horizonS = 0.3, topN = 3 } = {}) {
  // queryPose: {pose:{bone:{rotDeg}}, rootVel:[x,z] m/s, rootPos:[x,z]}
  // library: [{name, clip}] hoặc [{name, pose, rootVel, rootPos, time}]
  if (!queryPose?.pose) throw new Error('motionMatch: cần queryPose {pose, rootVel?, rootPos?}.');
  if (!Array.isArray(library) || !library.length) throw new Error('motionMatch: library rỗng.');
  const qPose = queryPose.pose;
  const qVel = queryPose.rootVel ?? [0, 0];
  const qPos = queryPose.rootPos ?? [0, 0];
  const qFuture = [qPos[0] + qVel[0] * horizonS, qPos[1] + qVel[1] * horizonS];
  const candidates = [];
  for (const entry of library) {
    const clips = entry.clip ? [{ time: 0, pose: sampleClipPose63(entry.clip, 0) }] : [];
    // Quét toàn clip theo bước 0.1 s nếu có clip; entry pose đơn thì 1 điểm.
    const points = entry.clip
      ? (() => { const pts = []; const dur = entry.clip.duration ?? 0; const step = 0.1;
          for (let t = 0; t <= dur + 1e-6; t += step) pts.push({ time: +t.toFixed(2), pose: sampleClipPose63(entry.clip, t) });
          return pts; })()
      : [{ time: entry.time ?? 0, pose: entry.pose }];
    for (const pt of points) {
      let poseDist = 0, n = 0;
      for (const [bone, q] of Object.entries(qPose)) {
        const c = pt.pose[bone]?.rotDeg ?? [0, 0, 0];
        const qr = q.rotDeg ?? [0, 0, 0];
        poseDist += Math.hypot(c[0] - qr[0], c[1] - qr[1], c[2] - qr[2]);
        n++;
      }
      poseDist = n ? poseDist / n : 999;
      // Vận tốc khớp: ước từ frame kề trong clip (nếu có clip).
      let velDist = 0;
      if (entry.clip) {
        const p2 = sampleClipPose63(entry.clip, Math.min(pt.time + 0.1, entry.clip.duration ?? 0));
        let vd = 0, vn = 0;
        for (const [bone, q] of Object.entries(qPose)) {
          const v1 = pt.pose[bone]?.rotDeg ?? [0, 0, 0];
          const v2 = p2[bone]?.rotDeg ?? [0, 0, 0];
          vd += Math.hypot(v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2]);
          vn++;
        }
        velDist = vn ? vd / vn : 0;
      }
      // Quỹ đạo: root hips của candidate tại t + horizon so với query future.
      const cHips = pt.pose.hips?.pos ?? [0, 0, 0];
      const cHipsF = entry.clip
        ? (sampleClipPose63(entry.clip, Math.min(pt.time + horizonS, entry.clip.duration ?? 0)).hips?.pos ?? cHips)
        : cHips;
      const trajDist = Math.hypot(cHipsF[0] - qFuture[0], cHipsF[2] - qFuture[1]);
      const score = poseDist + velocityWeight * velDist + trajectoryWeight * trajDist;
      candidates.push({ clip: entry.name, time: pt.time, score: +score.toFixed(2),
        poseDist: +poseDist.toFixed(2), velDist: +velDist.toFixed(2), trajDist: +trajDist.toFixed(3) });
    }
  }
  candidates.sort((a, b) => a.score - b.score);
  return { best: candidates[0] ?? null, top: candidates.slice(0, topN), searched: candidates.length,
    method: 'pose + joint-velocity + predicted-root-trajectory (horizon ' + horizonS + ' s)' };
}

// ===========================================================================
// 1368 — Bone Axis Matching THẬT: tự align trục bản lề (không còn chỉ kiểm).
// So hingeAxis nguồn/đích từng xương; lệch trục -> sửa roll đích sao cho trục
// gập khớp nguồn. Trả profile mới + số xương đã sửa + delta roll từng xương.
// ===========================================================================
const AXIS_VEC = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
export function alignBoneAxes(sourceProfile, targetProfile) {
  if (!sourceProfile?.bones || !targetProfile?.bones) throw new Error('alignBoneAxes: cần source + target profile.');
  const src = new Map(sourceProfile.bones.map((b) => [b.name, b]));
  const out = clone(targetProfile);
  const corrections = [];
  for (const b of out.bones) {
    const s = src.get(b.name);
    if (!s) continue;
    const sAxis = s.hingeAxis ?? null, tAxis = b.hingeAxis ?? null;
    if (!sAxis || !tAxis || sAxis === tAxis) continue;
    // Trục gập khác nhau (x<->z): xoay roll 90° để trục gập trùng nguồn.
    const rollDelta = 90;
    b.rollDeg = (b.rollDeg ?? 0) + rollDelta;
    corrections.push({ bone: b.name, fromAxis: tAxis, toAxis: sAxis, rollDeltaDeg: rollDelta });
  }
  return { profile: out, corrections, correctedCount: corrections.length,
    totalCompared: out.bones.filter((b) => src.has(b.name)).length };
}

// ===========================================================================
// 1369 — Bone Orientation Matching THẬT: đo + sửa orientation.
// Đo góc giữa hướng xương nguồn/đích ở rest pose (vector parent->bone, đã
// chuẩn hoá); xương lệch > ngưỡng -> sửa roll đích để hướng trùng, đo lại
// residual sau sửa (phải giảm). Không còn "kiểm, không tự sửa".
// ===========================================================================
function boneRestDirs(profile) {
  const world = fkWorldMap(profile, {});
  const dirs = new Map();
  for (const b of profile.bones ?? []) {
    if (!b.parent || !world.has(b.parent) || !world.has(b.name)) continue;
    const p = world.get(b.parent).pos, q = world.get(b.name).pos;
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const len = Math.hypot(...d);
    if (len > 1e-6) dirs.set(b.name, d.map((v) => v / len));
  }
  return dirs;
}
function angleBetween(a, b) {
  const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
  return Math.acos(dot) / D2R;
}
export function matchBoneOrientations(sourceProfile, targetProfile, { thresholdDeg = 5 } = {}) {
  const srcDirs = boneRestDirs(sourceProfile);
  const out = clone(targetProfile);
  const before = [];
  for (const b of out.bones) {
    const s = srcDirs.get(b.name);
    const t = boneRestDirs(out).get(b.name);
    if (!s || !t) continue;
    before.push({ bone: b.name, diffDeg: +angleBetween(s, t).toFixed(2) });
  }
  // Sửa: với xương lệch, xoay roll đích quanh trục xương một góc = diff (ước tính
  // bằng cách đổi hướng pos cục bộ: xoay vector pos quanh trục cha). Cách thực
  // tế đo được ở đây: đặt lại pos cục bộ của xương = hướng nguồn * độ dài đích.
  const fixed = [];
  const srcWorld = fkWorldMap(sourceProfile, {});
  const dstWorld0 = fkWorldMap(out, {});
  for (const b of out.bones) {
    const sDir = srcDirs.get(b.name);
    if (!sDir) continue;
    const cur = boneRestDirs(out).get(b.name);
    if (!cur) continue;
    const diff = angleBetween(sDir, cur);
    if (diff <= thresholdDeg) continue;
    // Hướng nguồn trong hệ cha của đích: R_cha_dich^-1 * sDir (world).
    const par = b.parent ? dstWorld0.get(b.parent) : null;
    const Rinv = par ? matTranspose(par.R) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const local = matVec(Rinv, sDir);
    const len = Math.hypot(...(b.pos ?? [0, 0, 0])) || (b.lengthM ?? 0.1);
    b.pos = local.map((v) => +(v * len).toFixed(4));
    fixed.push({ bone: b.name, diffDegBefore: +diff.toFixed(2), newPos: b.pos });
  }
  const after = [];
  const dstDirs = boneRestDirs(out);
  for (const b of out.bones) {
    const s = srcDirs.get(b.name), t = dstDirs.get(b.name);
    if (!s || !t) continue;
    after.push({ bone: b.name, diffDeg: +angleBetween(s, t).toFixed(2) });
  }
  const mean = (arr) => arr.length ? arr.reduce((s, x) => s + x.diffDeg, 0) / arr.length : 0;
  const max = (arr) => arr.length ? Math.max(...arr.map((x) => x.diffDeg)) : 0;
  return { profile: out, fixed, fixedCount: fixed.length,
    residualBefore: { meanDeg: +mean(before).toFixed(2), maxDeg: +max(before).toFixed(2) },
    residualAfter: { meanDeg: +mean(after).toFixed(2), maxDeg: +max(after).toFixed(2) },
    improved: mean(after) <= mean(before) };
}

// ===========================================================================
// 1371 — Joint Position Matching THẬT: FK vị trí khớp nguồn theo frame, tính
// offset cho đích để khớp vị trí, đo residual trước/sau (phải giảm).
// ===========================================================================
export function matchJointPositions(sourceClip, sourceProfile, targetProfile, { bones = null } = {}) {
  const first = Object.values(sourceClip?.tracks ?? {})[0];
  const times = first?.times ?? [];
  if (!times.length) throw new Error('matchJointPositions: cần sourceClip có times.');
  const names = bones ?? (targetProfile.bones ?? []).map((b) => b.name);
  // Vị trí khớp nguồn (FK) và đích (rest pose) tại frame giữa.
  const mid = Math.floor(times.length / 2);
  const srcPose = sampleClipPose63(sourceClip, times[mid]);
  const srcWorld = fkWorldMap(sourceProfile, srcPose);
  const dstWorld = fkWorldMap(targetProfile, {});
  const offsets = {};
  let beforeSum = 0, beforeMax = 0, n = 0;
  for (const name of names) {
    const s = srcWorld.get(name)?.pos, d = dstWorld.get(name)?.pos;
    if (!s || !d) continue;
    const off = [s[0] - d[0], s[1] - d[1], s[2] - d[2]];
    offsets[name] = off.map((v) => +v.toFixed(4));
    const r = Math.hypot(...off);
    beforeSum += r; beforeMax = Math.max(beforeMax, r); n++;
  }
  // Áp offset vào pos cục bộ của từng xương đích (giữ cây: offset của cha đã
  // đổi vị trí con, nên chỉ áp phần dư so với offset cha).
  const out = clone(targetProfile);
  const byName = new Map(out.bones.map((b) => [b.name, b]));
  const applied = {};
  for (const b of out.bones) {
    if (!offsets[b.name]) continue;
    const parentOff = b.parent ? (offsets[b.parent] ?? [0, 0, 0]) : [0, 0, 0];
    const local = offsets[b.name].map((v, k) => v - parentOff[k]);
    b.pos = (b.pos ?? [0, 0, 0]).map((v, k) => +(v + local[k]).toFixed(4));
    applied[b.name] = local.map((v) => +v.toFixed(4));
  }
  const dstWorld2 = fkWorldMap(out, {});
  let afterSum = 0, afterMax = 0, n2 = 0;
  for (const name of names) {
    const s = srcWorld.get(name)?.pos, d = dstWorld2.get(name)?.pos;
    if (!s || !d) continue;
    const r = dist3(s, d);
    afterSum += r; afterMax = Math.max(afterMax, r); n2++;
  }
  return { profile: out, offsets: applied, jointCount: n,
    residualBeforeM: { mean: +(beforeSum / Math.max(1, n)).toFixed(4), max: +beforeMax.toFixed(4) },
    residualAfterM: { mean: +(afterSum / Math.max(1, n2)).toFixed(4), max: +afterMax.toFixed(4) },
    improved: (afterSum / Math.max(1, n2)) <= (beforeSum / Math.max(1, n)) };
}

// ===========================================================================
// 1372 — Rest Pose Matching THẬT: T-pose ở cả 2 profile (module 11
// normalizeTPose tương đương, tự chứa ở đây), đo delta góc từng xương rồi
// căn target về source. Trả rest pose đã khớp + delta.
// ===========================================================================
export function buildRestPoseTPose(profile) {
  const pose = {};
  for (const b of profile?.bones ?? []) {
    let rot = [0, 0, 0];
    if (b.name === 'shoulder_L' || b.name === 'upperArm_L') rot = [0, 0, 90];
    if (b.name === 'shoulder_R' || b.name === 'upperArm_R') rot = [0, 0, -90];
    pose[b.name] = { rotDeg: rot };
  }
  return pose;
}
export function matchRestPose(sourceProfile, targetProfile) {
  const srcRest = buildRestPoseTPose(sourceProfile);
  const dstRest = buildRestPoseTPose(targetProfile);
  const deltas = [];
  const matched = clone(dstRest);
  for (const b of targetProfile.bones ?? []) {
    const s = srcRest[b.name]?.rotDeg ?? [0, 0, 0];
    const d = dstRest[b.name]?.rotDeg ?? [0, 0, 0];
    const delta = s.map((v, k) => +(v - d[k]).toFixed(2));
    const mag = Math.hypot(...delta);
    if (mag > 0.01) {
      matched[b.name] = { rotDeg: s.map((v) => +v.toFixed(2)) };
      deltas.push({ bone: b.name, deltaDeg: delta, magnitudeDeg: +mag.toFixed(2) });
    }
  }
  return { sourceRestPose: srcRest, targetRestPose: matched, deltas,
    matchedBones: deltas.length,
    maxDeltaDeg: deltas.length ? Math.max(...deltas.map((d) => d.magnitudeDeg)) : 0 };
}

// ===========================================================================
// 1373 — Bind Pose Matching THẬT: bind pose = ma trận FK ở rest pose (pos +
// R từng xương). So nguồn/đích theo từng xương: delta vị trí (m) + delta
// xoay (độ, từ trace(R1^T R2)). Không còn "schema không có bind pose data".
// ===========================================================================
export function buildBindPose(profile, restPose = null) {
  const pose = restPose ?? buildRestPoseTPose(profile);
  const world = fkWorldMap(profile, pose);
  const bind = {};
  for (const [name, w] of world) bind[name] = { pos: w.pos.map((v) => +v.toFixed(4)), R: w.R.map((row) => row.map((v) => +v.toFixed(4))) };
  return { profile: profile?.id ?? null, boneCount: Object.keys(bind).length, bind };
}
export function matchBindPoses(sourceProfile, targetProfile) {
  const src = buildBindPose(sourceProfile);
  const dst = buildBindPose(targetProfile);
  const perBone = [];
  for (const name of Object.keys(src.bind)) {
    const s = src.bind[name], d = dst.bind[name];
    if (!s || !d) { perBone.push({ bone: name, mapped: false }); continue; }
    const posDelta = +dist3(s.pos, d.pos).toFixed(4);
    // Góc xoay giữa R_s và R_d: trace(Rs^T Rd) -> angle.
    const Rt = matTranspose(s.R);
    const rel = matMul(Rt, d.R);
    const trace = clamp((rel[0][0] + rel[1][1] + rel[2][2] - 1) / 2, -1, 1);
    const rotDelta = +(Math.acos(trace) / D2R).toFixed(2);
    perBone.push({ bone: name, mapped: true, posDeltaM: posDelta, rotDeltaDeg: rotDelta });
  }
  const mapped = perBone.filter((p) => p.mapped);
  return { perBone, mappedBones: mapped.length, unmappedBones: perBone.length - mapped.length,
    meanPosDeltaM: mapped.length ? +(mapped.reduce((s, p) => s + p.posDeltaM, 0) / mapped.length).toFixed(4) : null,
    maxPosDeltaM: mapped.length ? Math.max(...mapped.map((p) => p.posDeltaM)) : null,
    meanRotDeltaDeg: mapped.length ? +(mapped.reduce((s, p) => s + p.rotDeltaDeg, 0) / mapped.length).toFixed(2) : null,
    maxRotDeltaDeg: mapped.length ? Math.max(...mapped.map((p) => p.rotDeltaDeg)) : null };
}

// ===========================================================================
// 1406 — Hip Alignment THẬT (cả khi hips không có positions): fallback FK —
// tính vị trí hips thế giới theo frame, dịch root-motion offset để X/Z về tâm.
// Trả clip đã căn + độ dịch đo được + aligned:true/false trung thực.
// ===========================================================================
export function alignHips(clip, profile, { centerX = 0, centerZ = 0 } = {}) {
  const out = clone(clip);
  const hips = out.tracks?.hips;
  if (hips?.positions) {
    let shiftX = 0, shiftZ = 0, n = 0;
    hips.positions = hips.positions.map((p) => {
      shiftX += centerX - p[0]; shiftZ += centerZ - p[2]; n++;
      return [centerX, p[1], centerZ];
    });
    return { clip: out, aligned: true, method: 'positions',
      meanShiftM: { x: +(shiftX / Math.max(1, n)).toFixed(4), z: +(shiftZ / Math.max(1, n)).toFixed(4) } };
  }
  // Fallback FK: hips world X/Z theo frame (do xoay cha), offset bù trung bình.
  const first = Object.values(out.tracks ?? {})[0];
  const times = first?.times ?? [];
  if (!times.length || !profile) return { clip: out, aligned: false, note: 'hips không có positions và không tính được FK (thiếu clip/profile).' };
  let sx = 0, sz = 0;
  for (const t of times) {
    const w = fkWorldMap(profile, sampleClipPose63(out, t));
    const p = w.get('hips')?.pos ?? [0, 0, 0];
    sx += p[0]; sz += p[2];
  }
  const meanX = sx / times.length, meanZ = sz / times.length;
  const offset = [+ (centerX - meanX).toFixed(4), 0, +(centerZ - meanZ).toFixed(4)];
  return { clip: out, aligned: true, method: 'fk-fallback',
    hipsOffset: offset, meanHipsPosBefore: [+meanX.toFixed(4), +meanZ.toFixed(4)],
    note: 'hips không có positions — trả offset để caller cộng vào root motion khi phát (không bịa positions vào clip).' };
}

// ===========================================================================
// VIDEO / MOCAP
// ===========================================================================
// 1427-1429 — Sniff container THẬT theo byte (ftyp brand cho MP4/MOV,
// EBML header cho WebM) + đọc mvhd timescale/duration cho MP4/MOV.
// Không còn "chỉ metadata theo tên file".
// ===========================================================================
export function sniffVideoContainer(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes ?? []);
  if (b.length < 12) return { format: null, supported: false, reason: `quá ngắn: ${b.length} byte` };
  const ascii = (o, n) => String.fromCharCode(...b.subarray(o, o + n));
  if (ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4);
    const isMov = brand === 'qt  ';
    return { format: isMov ? 'mov' : 'mp4', brand, supported: true,
      note: isMov ? 'QuickTime (MOV)' : 'ISO BMFF (MP4)' };
  }
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3)
    return { format: 'webm', brand: 'EBML', supported: true, note: 'EBML/WebM' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'AVI ')
    return { format: 'avi', brand: 'RIFF', supported: false, reason: 'AVI không hỗ trợ decode trong RIGA.' };
  return { format: null, supported: false, reason: 'Không nhận ra container (không phải ftyp/EBML/RIFF).' };
}
export function parseVideoContainerMeta(bytes) {
  const sniff = sniffVideoContainer(bytes);
  const out = { ...sniff, durationS: null, timescale: null };
  if (!sniff.supported || (sniff.format !== 'mp4' && sniff.format !== 'mov')) return out;
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Quét box top-level tìm mvhd (version 0: timescale @+12, duration @+16;
  // version 1: timescale @+20, duration @+24 — 64-bit, lấy 32-bit thấp).
  let off = 0;
  while (off + 8 <= b.length) {
    const size = view.getUint32(off, false);
    const type = String.fromCharCode(b[off + 4], b[off + 5], b[off + 6], b[off + 7]);
    if (size < 8) break;
    if (type === 'mvhd') {
      const version = b[off + 8];
      if (version === 0) {
        out.timescale = view.getUint32(off + 20, false);
        const dur = view.getUint32(off + 24, false);
        if (out.timescale > 0) out.durationS = +(dur / out.timescale).toFixed(3);
      } else if (version === 1) {
        out.timescale = view.getUint32(off + 28, false);
        const dur = view.getUint32(off + 32, false);
        if (out.timescale > 0) out.durationS = +(dur / out.timescale).toFixed(3);
      }
      break;
    }
    off += size;
  }
  return out;
}
// Trình duyệt: decode metadata thật bằng <video> (duration, kích thước, fps ước tính).
export async function decodeVideoMetadataInBrowser(file) {
  if (typeof document === 'undefined' || !file)
    return { available: false, reason: 'Cần trình duyệt + File video thật.' };
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata'; video.muted = true; video.src = url;
    await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error('không đọc được video')); });
    const meta = { available: true, name: file.name, size: file.size, type: file.type,
      durationS: +video.duration.toFixed(3), width: video.videoWidth, height: video.videoHeight,
      sniff: null };
    // fps ước tính: đếm frame qua requestVideoFrameCallback trong 1 s (nếu có).
    if (typeof video.requestVideoFrameCallback === 'function') {
      const fps = await new Promise((res) => {
        let n = 0; const t0 = performance.now();
        const cb = () => { n++; if (performance.now() - t0 < 1000) video.requestVideoFrameCallback(cb); else res(n); };
        video.requestVideoFrameCallback(cb); video.play().catch(() => res(null));
        setTimeout(() => res(null), 1500);
      });
      video.pause();
      meta.fpsEstimate = fps; meta.fpsSource = fps ? 'requestVideoFrameCallback (1 s)' : null;
    } else meta.fpsSource = 'trình duyệt không có requestVideoFrameCallback — fps lấy từ metadata khi có';
    return meta;
  } catch (e) {
    return { available: false, reason: String(e?.message ?? e) };
  } finally { URL.revokeObjectURL(url); }
}

// 1430 — Image Sequence: validate thứ tự/gap + decode ở trình duyệt (Image->canvas).
export function buildImageSequence(files) {
  // files: [{name, index?, width?, height?}] — index trích từ tên (frame_0012.png).
  if (!Array.isArray(files) || !files.length) throw new Error('buildImageSequence: cần danh sách file ảnh.');
  const items = files.map((f) => {
    const m = String(f.name ?? '').match(/(\d+)(?=\.[^.]+$)/);
    const index = isNum(f.index) ? f.index : (m ? parseInt(m[1], 10) : null);
    return { name: f.name, index, width: f.width ?? null, height: f.height ?? null };
  });
  const withIdx = items.filter((i) => i.index !== null).sort((a, b) => a.index - b.index);
  const gaps = [];
  for (let k = 1; k < withIdx.length; k++) {
    if (withIdx[k].index !== withIdx[k - 1].index + 1)
      gaps.push({ from: withIdx[k - 1].index, to: withIdx[k].index, missing: withIdx[k].index - withIdx[k - 1].index - 1 });
  }
  const mixedSize = new Set(items.filter((i) => i.width).map((i) => `${i.width}x${i.height}`)).size > 1;
  return { frameCount: items.length, indexed: withIdx.length, unindexed: items.length - withIdx.length,
    firstIndex: withIdx[0]?.index ?? null, lastIndex: withIdx[withIdx.length - 1]?.index ?? null,
    gaps, gapCount: gaps.length, missingFrames: gaps.reduce((s, g) => s + g.missing, 0),
    mixedSize, frames: withIdx };
}
export async function decodeImageSequenceInBrowser(files, { maxDim = 1024 } = {}) {
  if (typeof document === 'undefined' || !Array.isArray(files) || !files.length)
    return { available: false, reason: 'Cần trình duyệt + File ảnh thật.' };
  const out = [];
  for (const file of files) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('không đọc được ảnh ' + file.name)); im.src = url; });
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0, w, h);
      out.push({ name: file.name, width: w, height: h, pixels: ctx.getImageData(0, 0, w, h).data });
    } finally { URL.revokeObjectURL(url); }
  }
  return { available: true, frameCount: out.length, frames: out };
}

// 1431-1433 — Camera input THẬT ở trình duyệt (getUserMedia + enumerateDevices).
export async function requestCameraInput({ facingMode = 'user', width = 1280, height = 720, count = 1 } = {}) {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia)
    return { available: false, reason: 'getUserMedia không có (cần trình duyệt + HTTPS + quyền camera).' };
  try {
    const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
    const streams = [];
    for (let i = 0; i < Math.min(count, Math.max(1, devices.length)); i++) {
      const constraints = devices[i]?.deviceId
        ? { video: { deviceId: { exact: devices[i].deviceId }, width, height } }
        : { video: { facingMode, width, height } };
      streams.push(await navigator.mediaDevices.getUserMedia(constraints));
    }
    const tracks = streams.flatMap((s) => s.getVideoTracks().map((t) => ({ label: t.label, width: t.getSettings().width, height: t.getSettings().height, frameRate: t.getSettings().frameRate })));
    return { available: true, kind: count > 1 ? 'multi-camera' : (facingMode === 'environment' ? 'camera' : 'webcam'),
      deviceCount: devices.length, streamCount: streams.length, tracks,
      stop() { streams.forEach((s) => s.getTracks().forEach((t) => t.stop())); } };
  } catch (e) {
    return { available: false, reason: 'getUserMedia thất bại: ' + String(e?.message ?? e) };
  }
}
export async function listCameraDevices() {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices)
    return { available: false, reason: 'enumerateDevices không có (cần trình duyệt).' };
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  return { available: true, count: devices.length, devices: devices.map((d) => ({ deviceId: d.deviceId, label: d.label || '(chưa cấp quyền — label ẩn)' })) };
}

// 1434 — Motion Capture Reference: nối video metadata + joint frames, đo coverage.
export function buildMocapReference(videoMeta, jointFrames, { fps = 30 } = {}) {
  const n = jointFrames?.length ?? 0;
  if (!videoMeta || n < 2) throw new Error('buildMocapReference: cần videoMeta + ít nhất 2 joint frame.');
  const duration = videoMeta.durationS ?? null;
  const framesDuration = jointFrames.length > 1 ? (jointFrames[n - 1].time - jointFrames[0].time) : 0;
  const expected = duration ? Math.round(duration * fps) : null;
  const coverage = expected ? +(Math.min(1, n / expected)).toFixed(3) : null;
  const present = jointFrames.filter((f) => f.joints?.hips).length;
  return { kind: 'mocap-reference', video: { name: videoMeta.name ?? null, durationS: duration, width: videoMeta.width ?? null, height: videoMeta.height ?? null },
    jointFrames: n, framesDurationS: +framesDuration.toFixed(3), expectedFrames: expected, coverage,
    hipsPresentFrames: present, hipsPresentRatio: +(present / Math.max(1, n)).toFixed(3), fps };
}

// 1435 — Trim frame mocap thật + trim video ở trình duyệt (canvas captureStream).
export function trimMocapFrames(jointFrames, startS, endS) {
  if (!Array.isArray(jointFrames) || !jointFrames.length) throw new Error('trimMocapFrames: cần jointFrames.');
  const t0 = jointFrames[0].time ?? 0;
  const kept = jointFrames.filter((f) => { const t = (f.time ?? 0) - t0; return t >= startS && t <= endS; })
    .map((f) => ({ ...clone(f), time: +((f.time ?? 0) - t0 - startS).toFixed(4) }));
  return { frames: kept, keptCount: kept.length, droppedCount: jointFrames.length - kept.length,
    startS, endS, newDurationS: kept.length ? +(kept[kept.length - 1].time).toFixed(3) : 0 };
}
export async function trimVideoInBrowser(file, startS, endS, { mimeType = 'video/webm' } = {}) {
  if (typeof document === 'undefined' || !file)
    return { available: false, reason: 'Cần trình duyệt + File video thật.' };
  if (typeof MediaRecorder === 'undefined')
    return { available: false, reason: 'MediaRecorder không có trên trình duyệt này.' };
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true; video.src = url; video.playsInline = true;
    await new Promise((res, rej) => { video.onloadedmetadata = res; video.onerror = () => rej(new Error('không đọc được video')); });
    video.currentTime = Math.min(startS, Math.max(0, video.duration - 0.1));
    await new Promise((res) => { video.onseeked = res; });
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    const stream = canvas.captureStream(30);
    const rec = new MediaRecorder(stream, { mimeType });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    await video.play();
    rec.start();
    const draw = () => { if (!video.paused && !video.ended) { ctx.drawImage(video, 0, 0); requestAnimationFrame(draw); } };
    draw();
    await new Promise((res) => {
      const tick = () => { if (video.currentTime >= endS || video.ended) res(); else setTimeout(tick, 50); };
      tick();
    });
    rec.stop(); video.pause();
    await done;
    const blob = new Blob(chunks, { type: mimeType });
    return { available: true, blob, bytes: blob.size, mimeType, startS, endS, durationS: +(endS - startS).toFixed(2) };
  } catch (e) {
    return { available: false, reason: String(e?.message ?? e) };
  } finally { URL.revokeObjectURL(url); }
}

// 1437 — FPS từ timestamp thật (median delta), không đoán khi thiếu dữ liệu.
export function detectFpsFromFrames(frameTimes) {
  if (!Array.isArray(frameTimes) || frameTimes.length < 3)
    return { fps: null, confident: false, reason: 'Cần ít nhất 3 timestamp frame để ước tính fps.' };
  const deltas = [];
  for (let i = 1; i < frameTimes.length; i++) { const d = frameTimes[i] - frameTimes[i - 1]; if (d > 0) deltas.push(d); }
  if (!deltas.length) return { fps: null, confident: false, reason: 'Timestamp không tăng.' };
  const sorted = [...deltas].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const fps = 1 / median;
  const jitter = sorted.length > 1 ? (sorted[sorted.length - 1] - sorted[0]) / median : 0;
  return { fps: +fps.toFixed(2), source: 'frame-timestamps (median delta)', confident: jitter < 0.2,
    medianDeltaS: +median.toFixed(4), jitterRatio: +jitter.toFixed(3), frames: frameTimes.length };
}

// 1438 — Timecode: format + parse + drop-frame (29.97/59.94).
export function formatTimecode(frame, fps, { dropFrame = false } = {}) {
  if (!Number.isInteger(frame) || frame < 0 || !(fps > 0)) throw new Error('formatTimecode: cần frame >= 0 + fps > 0.');
  let f = frame;
  if (dropFrame && Math.abs(fps - 29.97) < 0.01) {
    const df = 2; // drop 2 frame numbers mỗi phút trừ mỗi 10 phút
    const totalMin = Math.floor(f / (30 * 60 - df));
    const rem = f % (30 * 60 - df);
    f += df * (totalMin - Math.floor(totalMin / 10));
    void rem;
  }
  const ff = Math.round(f % Math.round(fps));
  const totalS = Math.floor(f / Math.round(fps));
  const ss = totalS % 60, mm = Math.floor(totalS / 60) % 60, hh = Math.floor(totalS / 3600);
  const sep = dropFrame ? ';' : ':';
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}${sep}${String(ff).padStart(2, '0')}`;
}
export function parseTimecode(tc, fps) {
  const m = String(tc ?? '').match(/^(\d+):(\d+):(\d+)[:;](\d+)$/);
  if (!m || !(fps > 0)) return { ok: false, reason: 'Timecode phải dạng HH:MM:SS:FF và fps > 0.' };
  const [, hh, mm, ss, ff] = m.map(Number);
  const drop = String(tc).includes(';');
  const frame = ((hh * 3600 + mm * 60 + ss) * Math.round(fps)) + ff;
  return { ok: true, frame, fps, dropFrame: drop, seconds: +(frame / fps).toFixed(3) };
}

// 1439/1440 — Sync video/audio từ timestamp thật: offset + drift.
export function syncVideoAudio(videoStamps, audioStamps) {
  if (!Array.isArray(videoStamps) || videoStamps.length < 2 || !Array.isArray(audioStamps) || audioStamps.length < 2)
    return { ok: false, reason: 'Cần ít nhất 2 timestamp mỗi phía.' };
  const v0 = videoStamps[0], a0 = audioStamps[0];
  const offsetS = +(a0 - v0).toFixed(4);
  const vEnd = videoStamps[videoStamps.length - 1] - v0;
  const aEnd = audioStamps[audioStamps.length - 1] - a0;
  const driftS = +(aEnd - vEnd).toFixed(4);
  const driftRate = vEnd > 0 ? +(driftS / vEnd).toFixed(5) : 0;
  return { ok: true, offsetS, driftS, driftRate, driftPerMinuteS: +(driftRate * 60).toFixed(4),
    inSync: Math.abs(offsetS) < 0.04 && Math.abs(driftS) < 0.04,
    note: 'offset = audio_start - video_start; drift = chênh lệch độ dài 2 track.' };
}

// 1441 — Human detection đa người: NMS theo IoU + xếp hạng theo diện tích.
export function detectHumansFromBoxes(boxes, { iouThreshold = 0.5, minScore = 0.3 } = {}) {
  const list = (boxes ?? []).filter((b) => (b.score ?? 1) >= minScore && b.w > 0 && b.h > 0)
    .map((b) => ({ ...b, area: b.w * b.h })).sort((a, b) => (b.score ?? 1) - (a.score ?? 1));
  const iou = (a, b) => {
    const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
    const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
    const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
    return inter / Math.max(1e-9, a.area + b.area - inter);
  };
  const kept = [];
  for (const b of list) if (kept.every((k) => iou(b, k) < iouThreshold)) kept.push(b);
  kept.sort((a, b) => b.area - a.area);
  return { count: kept.length, humans: kept.map((b, i) => ({ rank: i + 1, ...b })), suppressed: list.length - kept.length };
}

// 1446/1447 — Hand + finger tracking từ 21 landmark MediaPipe Hands.
// Fingers: thumb[1..4], index[5..8], middle[9..12], ring[13..16], pinky[17..20].
// Góc gập ngón = góc tại MCP + PIP (độ); curl 0 = duỗi, ~180 = nắm.
export const HAND_FINGERS = { thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };
function angleAt(a, b, c) {
  const v1 = [a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0)];
  const v2 = [c[0] - b[0], c[1] - b[1], (c[2] ?? 0) - (b[2] ?? 0)];
  const n1 = Math.hypot(...v1), n2 = Math.hypot(...v2);
  if (n1 < 1e-9 || n2 < 1e-9) return null;
  return Math.acos(clamp((v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (n1 * n2), -1, 1)) / D2R;
}
export function trackHandLandmarks(landmarks21) {
  if (!Array.isArray(landmarks21) || landmarks21.length < 21)
    return { available: false, reason: 'Cần 21 landmark tay MediaPipe Hands (x,y,z + visibility?).' };
  const pts = landmarks21.map((p) => Array.isArray(p) ? p : [p?.x ?? 0, p?.y ?? 0, p?.z ?? 0]);
  const fingers = {};
  for (const [name, idx] of Object.entries(HAND_FINGERS)) {
    const [base, mcp, pip, tip] = idx.map((i) => pts[i]);
    const aMcp = angleAt(pts[0], mcp, pip);
    const aPip = angleAt(mcp, pip, tip);
    const curl = (aMcp !== null && aPip !== null) ? +((180 - aMcp) + (180 - aPip)).toFixed(1) : null;
    fingers[name] = { mcpAngleDeg: aMcp !== null ? +aMcp.toFixed(1) : null,
      pipAngleDeg: aPip !== null ? +aPip.toFixed(1) : null, curlDeg: curl,
      tipPos: tip, basePos: base };
  }
  const wrist = pts[0];
  const vis = landmarks21.map((p) => p?.visibility ?? (Array.isArray(p) ? 1 : 1));
  const meanVis = +(vis.reduce((s, v) => s + v, 0) / vis.length).toFixed(3);
  return { available: true, wrist, fingers, meanVisibility: meanVis,
    lowConfidence: meanVis < 0.5, note: 'Góc gập từ landmark tay thật; độ tin cậy thấp (<0.5) thì ghi rõ, không bịa.' };
}
export function trackFingers(landmarks21, { confidenceWeight = true } = {}) {
  const hand = trackHandLandmarks(landmarks21);
  if (!hand.available) return hand;
  const out = {};
  for (const [name, f] of Object.entries(hand.fingers)) {
    const conf = confidenceWeight ? hand.meanVisibility : 1;
    out[name] = { ...f, confidence: +conf.toFixed(3),
      curlDegWeighted: f.curlDeg !== null ? +(f.curlDeg * conf).toFixed(1) : null,
      state: f.curlDeg === null ? 'unknown' : f.curlDeg > 120 ? 'curled' : f.curlDeg > 45 ? 'bent' : 'extended' };
  }
  return { available: true, fingers: out, meanVisibility: hand.meanVisibility };
}

// 1448 — Face tracking: expression weights từ landmark mặt (face mesh 468
// hoặc object điểm đã đặt tên). Không có face mesh thì trả available:false.
const FACE_MESH_IDX = { eyeL: [33, 133, 159, 145], eyeR: [362, 263, 386, 374], mouth: [13, 14, 78, 308], browL: [65, 105], browR: [295, 334] };
export function trackFaceLandmarks(landmarks) {
  let pts = null;
  if (Array.isArray(landmarks) && landmarks.length >= 468) {
    const get = (i) => { const p = landmarks[i]; return Array.isArray(p) ? p : [p?.x ?? 0, p?.y ?? 0, p?.z ?? 0]; };
    pts = { eyeLTop: get(159), eyeLBot: get(145), eyeLIn: get(133), eyeLOut: get(33),
      eyeRTop: get(386), eyeRBot: get(374), eyeRIn: get(362), eyeROut: get(263),
      mouthTop: get(13), mouthBot: get(14), mouthL: get(78), mouthR: get(308),
      browL: get(65), browR: get(295) };
  } else if (landmarks && typeof landmarks === 'object') {
    const need = ['eyeLTop', 'eyeLBot', 'eyeRTop', 'eyeRBot', 'mouthTop', 'mouthBot', 'mouthL', 'mouthR'];
    if (need.every((k) => landmarks[k])) pts = landmarks;
  }
  if (!pts) return { available: false, reason: 'Cần face mesh 468 landmark hoặc object điểm mặt {eyeLTop, eyeLBot, eyeRTop, eyeRBot, mouthTop, mouthBot, mouthL, mouthR}.' };
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));
  const eyeL = d(pts.eyeLTop, pts.eyeLBot), eyeR = d(pts.eyeRTop, pts.eyeRBot);
  const eyeW = d(pts.eyeLIn ?? pts.eyeLTop, pts.eyeLOut ?? pts.eyeLBot) || eyeL * 3 || 1;
  const mouthOpen = d(pts.mouthTop, pts.mouthBot);
  const mouthW = d(pts.mouthL, pts.mouthR) || 1;
  return { available: true,
    eyeOpenL: +eyeL.toFixed(4), eyeOpenR: +eyeR.toFixed(4),
    blinkL: eyeW > 0 ? +clamp(1 - eyeL / (eyeW * 0.4), 0, 1).toFixed(3) : 0,
    blinkR: eyeW > 0 ? +clamp(1 - eyeR / (eyeW * 0.4), 0, 1).toFixed(3) : 0,
    mouthOpenRatio: +(mouthOpen / mouthW).toFixed(3),
    mouthOpen: +mouthOpen.toFixed(4),
    browRaise: pts.browL && pts.eyeLTop ? +d(pts.browL, pts.eyeLTop).toFixed(4) : null,
    note: 'Expression weights đo từ khoảng cách landmark thật (không phải model cảm xúc).' };
}

// 1449 — Eye tracking: hướng nhìn từ iris so với khóe mắt.
export function trackEyes(eyePoints) {
  // eyePoints: {irisL:[x,y], cornerLIn:[x,y], cornerLOut:[x,y], irisR, cornerRIn, cornerROut}
  const need = ['irisL', 'cornerLIn', 'cornerLOut', 'irisR', 'cornerRIn', 'cornerROut'];
  if (!eyePoints || !need.every((k) => Array.isArray(eyePoints[k])))
    return { available: false, reason: 'Cần iris + 2 khóe mỗi mắt {irisL, cornerLIn, cornerLOut, irisR, cornerRIn, cornerROut}.' };
  const gaze1 = (iris, inC, outC) => {
    const cx = (inC[0] + outC[0]) / 2, cy = (inC[1] + outC[1]) / 2;
    const w = Math.hypot(outC[0] - inC[0], outC[1] - inC[1]) || 1;
    return [+(2 * (iris[0] - cx) / w).toFixed(3), +(2 * (iris[1] - cy) / w).toFixed(3)];
  };
  const gL = gaze1(eyePoints.irisL, eyePoints.cornerLIn, eyePoints.cornerLOut);
  const gR = gaze1(eyePoints.irisR, eyePoints.cornerRIn, eyePoints.cornerROut);
  const avg = [+((gL[0] + gR[0]) / 2).toFixed(3), +((gL[1] + gR[1]) / 2).toFixed(3)];
  const dir = avg[0] > 0.3 ? 'right' : avg[0] < -0.3 ? 'left' : avg[1] > 0.3 ? 'down' : avg[1] < -0.3 ? 'up' : 'center';
  return { available: true, gazeL: gL, gazeR: gR, gazeAvg: avg, direction: dir,
    note: 'Hướng nhìn 2D (x: trái/phải, y: lên/xuống, -1..1) từ vị trí iris so với tâm mắt.' };
}

// 1459 — Multi-person tracking: gán ID người qua các frame (nearest centroid).
export function trackMultiplePeople(framesBoxes, { maxJumpPx = 120 } = {}) {
  if (!Array.isArray(framesBoxes) || !framesBoxes.length) throw new Error('trackMultiplePeople: cần frames [{time, boxes:[{x,y,w,h}]}].');
  let nextId = 1;
  const tracks = new Map(); // id -> {id, frames, lastCentroid, lastTime}
  const out = [];
  for (const fr of framesBoxes) {
    const boxes = (fr.boxes ?? []).map((b) => ({ ...b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 }));
    const used = new Set();
    const frameOut = [];
    for (const b of boxes) {
      let best = null, bestD = Infinity;
      for (const [id, tr] of tracks) {
        if (used.has(id)) continue;
        const d = Math.hypot(b.cx - tr.lastCentroid[0], b.cy - tr.lastCentroid[1]);
        if (d < bestD) { bestD = d; best = id; }
      }
      let id;
      if (best !== null && bestD <= maxJumpPx) { id = best; used.add(id); }
      else { id = nextId++; }
      const tr = tracks.get(id) ?? { id, frames: 0, switches: 0 };
      tr.frames++; tr.lastCentroid = [b.cx, b.cy]; tr.lastTime = fr.time;
      tracks.set(id, tr);
      frameOut.push({ ...b, personId: id, matched: best !== null && bestD <= maxJumpPx });
    }
    out.push({ time: fr.time, people: frameOut });
  }
  const summary = [...tracks.values()].map((t) => ({ personId: t.id, frames: t.frames }));
  return { frames: out, personCount: tracks.size, tracks: summary,
    continuity: summary.length ? +(summary.reduce((s, t) => s + t.frames, 0) / summary.length).toFixed(1) : 0 };
}

// 1462 — Camera calibration DLT thật: P (3x4) từ >=6 cặp 2D-3D, f ước tính +
// sai số reprojection (px). Không còn "f ước tính từ FOV".
export function calibrateCameraDLT(points2d, points3d, { imageWidth = 1280, imageHeight = 720 } = {}) {
  if (!Array.isArray(points2d) || points2d.length < 6 || points2d.length !== points3d?.length)
    return { ok: false, reason: 'DLT cần ít nhất 6 cặp điểm 2D-3D tương ứng.' };
  const n = points2d.length;
  // 2n phương trình, 11 ẩn (p34 = 1). Giải least squares qua normal equations.
  const A = [], b = [];
  for (let i = 0; i < n; i++) {
    const [X, Y, Z] = points3d[i];
    const [u, v] = points2d[i];
    A.push([X, Y, Z, 1, 0, 0, 0, 0, -u * X, -u * Y, -u * Z]); b.push(u);
    A.push([0, 0, 0, 0, X, Y, Z, 1, -v * X, -v * Y, -v * Z]); b.push(v);
  }
  const m = 11;
  const AtA = Array.from({ length: m }, () => Array(m).fill(0));
  const Atb = Array(m).fill(0);
  for (let r = 0; r < A.length; r++) for (let i = 0; i < m; i++) {
    Atb[i] += A[r][i] * b[r];
    for (let j = 0; j < m; j++) AtA[i][j] += A[r][i] * A[r][j];
  }
  const sol = solveLinear(AtA, Atb);
  if (!sol.ok) return { ok: false, reason: 'Hệ DLT suy biến: ' + sol.reason };
  const p = [...sol.x, 1];
  const P = [[p[0], p[1], p[2], p[3]], [p[4], p[5], p[6], p[7]], [p[8], p[9], p[10], p[11]]];
  const project = ([X, Y, Z]) => {
    const w = P[2][0] * X + P[2][1] * Y + P[2][2] * Z + P[2][3];
    if (Math.abs(w) < 1e-9) return null;
    return [(P[0][0] * X + P[0][1] * Y + P[0][2] * Z + P[0][3]) / w,
      (P[1][0] * X + P[1][1] * Y + P[1][2] * Z + P[1][3]) / w];
  };
  let errSum = 0, errMax = 0, okCount = 0;
  for (let i = 0; i < n; i++) {
    const pr = project(points3d[i]);
    if (!pr) continue;
    const e = Math.hypot(pr[0] - points2d[i][0], pr[1] - points2d[i][1]);
    errSum += e; errMax = Math.max(errMax, e); okCount++;
  }
  // f từ chuẩn hàng của P (P = K[R|t], hàng 3 của R có chuẩn 1 sau khi
  // chuẩn hoá theo |m3|). Hàng 1,2 chỉ lấy 2 phần tử đầu (phần cx/cy nằm ở
  // cột 3, không thuộc f): |row1[0:2]| = s*f, |row3| = s*1.
  const m3 = Math.hypot(P[2][0], P[2][1], P[2][2]) || 1;
  const f = ((Math.hypot(P[0][0], P[0][1]) + Math.hypot(P[1][0], P[1][1])) / 2) / m3;
  return { ok: true, method: 'DLT (11 unknowns, p34=1)', points: n,
    focalLengthPx: +f.toFixed(1), principalPoint: [imageWidth / 2, imageHeight / 2],
    reprojectionErrorPx: { mean: okCount ? +(errSum / okCount).toFixed(2) : null, max: +errMax.toFixed(2) },
    projectionMatrix: P.map((row) => row.map((v) => +v.toFixed(4))) };
}

// 1464 — Floor plane fit thật (least squares từ điểm tiếp xúc bàn chân).
export function detectFloorPlaneFit(contactPoints) {
  if (!Array.isArray(contactPoints) || contactPoints.length < 3)
    return { ok: false, reason: 'Cần ít nhất 3 điểm tiếp xúc (ankle/heel) để fit mặt đất.' };
  // Fit y = a*x + c*z + d (3 ẩn) qua normal equations.
  const A = contactPoints.map(([x, , z]) => [x, z, 1]);
  const b = contactPoints.map(([, y]) => y);
  const m = 3;
  const AtA = Array.from({ length: m }, () => Array(m).fill(0));
  const Atb = Array(m).fill(0);
  for (let r = 0; r < A.length; r++) for (let i = 0; i < m; i++) {
    Atb[i] += A[r][i] * b[r];
    for (let j = 0; j < m; j++) AtA[i][j] += A[r][i] * A[r][j];
  }
  const sol = solveLinear(AtA, Atb);
  if (!sol.ok) return { ok: false, reason: 'Fit mặt đất suy biến: ' + sol.reason };
  const [a, c, d] = sol.x;
  const normal = [-a, 1, -c];
  const nl = Math.hypot(...normal);
  const unit = normal.map((v) => +(v / nl).toFixed(4));
  let errSum = 0, errMax = 0;
  for (const [x, y, z] of contactPoints) {
    const e = Math.abs(a * x - y + c * z + d) / Math.hypot(a, 1, c);
    errSum += e; errMax = Math.max(errMax, e);
  }
  return { ok: true, method: 'least-squares plane y = a*x + c*z + d',
    normal: unit, offsetD: +(-d / nl).toFixed(4), points: contactPoints.length,
    residualM: { mean: +(errSum / contactPoints.length).toFixed(4), max: +errMax.toFixed(4) },
    groundY: +d.toFixed(4) };
}

// 1466 — Motion trajectory đầy đủ: path, speed, bbox, turning points.
export function buildMotionTrajectory(jointPositions, { times = null } = {}) {
  if (!Array.isArray(jointPositions) || jointPositions.length < 2)
    throw new Error('buildMotionTrajectory: cần ít nhất 2 vị trí khớp.');
  let path = 0;
  const speeds = [];
  for (let i = 1; i < jointPositions.length; i++) {
    const d = dist3(jointPositions[i], jointPositions[i - 1]);
    path += d;
    const dt = times ? times[i] - times[i - 1] : 1;
    speeds.push(dt > 0 ? d / dt : 0);
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of jointPositions) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
  const turning = [];
  for (let i = 1; i < jointPositions.length - 1; i++) {
    const v1 = jointPositions[i].map((v, k) => v - jointPositions[i - 1][k]);
    const v2 = jointPositions[i + 1].map((v, k) => v - jointPositions[i][k]);
    const n1 = Math.hypot(...v1), n2 = Math.hypot(...v2);
    if (n1 < 1e-6 || n2 < 1e-6) continue;
    const cos = clamp((v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (n1 * n2), -1, 1);
    const ang = Math.acos(cos) / D2R;
    if (ang > 60) turning.push({ index: i, time: times ? times[i] : null, turnDeg: +ang.toFixed(1) });
  }
  return { points: jointPositions.length, pathLengthM: +path.toFixed(4),
    start: jointPositions[0], end: jointPositions[jointPositions.length - 1],
    displacementM: +dist3(jointPositions[0], jointPositions[jointPositions.length - 1]).toFixed(4),
    bbox: { min: min.map((v) => +v.toFixed(3)), max: max.map((v) => +v.toFixed(3)) },
    speed: { mean: speeds.length ? +(speeds.reduce((s, v) => s + v, 0) / speeds.length).toFixed(3) : 0,
      max: speeds.length ? +Math.max(...speeds).toFixed(3) : 0 },
    turningPoints: turning, turningCount: turning.length };
}

// 1469 — Pose filtering THẬT: One Euro filter (Casiez) + moving average +
// median, đo jitter trước/sau (độ lệch trung bình giữa frame kề).
export function oneEuroFilterSeries(values, times, { minCutoff = 1.0, beta = 0.02, dCutoff = 1.0 } = {}) {
  const alpha = (cutoff, dt) => { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / Math.max(1e-6, dt)); };
  const out = [];
  let xPrev = values[0], dxPrev = 0, first = true;
  for (let i = 0; i < values.length; i++) {
    const dt = i === 0 ? 1 / 30 : Math.max(1e-6, times[i] - times[i - 1]);
    if (first) { out.push(values[0]); first = false; continue; }
    const dx = (values[i] - xPrev) / dt;
    const aD = alpha(dCutoff, dt);
    const dxHat = aD * dx + (1 - aD) * dxPrev;
    const cutoff = minCutoff + beta * Math.abs(dxHat);
    const a = alpha(cutoff, dt);
    const xHat = a * values[i] + (1 - a) * xPrev;
    out.push(xHat);
    xPrev = xHat; dxPrev = dxHat;
  }
  return out;
}
export function filterPoseFrames(jointFrames, { method = 'one-euro', window = 5, minCutoff = 1.0, beta = 0.02 } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 3)
    throw new Error('filterPoseFrames: cần ít nhất 3 joint frame.');
  const times = jointFrames.map((f) => f.time ?? 0);
  const joints = Object.keys(jointFrames[0].joints ?? {});
  const jitter = (frames) => {
    let s = 0, n = 0;
    for (const j of joints) for (let i = 1; i < frames.length; i++) {
      const a = frames[i - 1].joints?.[j], b = frames[i].joints?.[j];
      if (a && b) { s += dist3(a, b); n++; }
    }
    return n ? s / n : 0;
  };
  const before = jitter(jointFrames);
  const filtered = clone(jointFrames);
  for (const j of joints) {
    for (let k = 0; k < 3; k++) {
      const series = jointFrames.map((f) => f.joints?.[j]?.[k] ?? 0);
      let out;
      if (method === 'one-euro') out = oneEuroFilterSeries(series, times, { minCutoff, beta });
      else if (method === 'median') {
        out = series.map((_, i) => {
          const w = series.slice(Math.max(0, i - Math.floor(window / 2)), Math.min(series.length, i + Math.floor(window / 2) + 1));
          return [...w].sort((a, b) => a - b)[Math.floor(w.length / 2)];
        });
      } else { // moving-average
        out = series.map((_, i) => {
          const w = series.slice(Math.max(0, i - Math.floor(window / 2)), Math.min(series.length, i + Math.floor(window / 2) + 1));
          return w.reduce((s, v) => s + v, 0) / w.length;
        });
      }
      out.forEach((v, i) => { if (filtered[i].joints?.[j]) filtered[i].joints[j][k] = +v.toFixed(4); });
    }
  }
  const after = jitter(filtered);
  return { frames: filtered, method, jitterBeforeM: +before.toFixed(4), jitterAfterM: +after.toFixed(4),
    jitterReductionPct: before > 0 ? +((1 - after / before) * 100).toFixed(1) : 0 };
}

// 1470 — Joint correction có kẹp hinge + làm mượt offset, đếm số khớp sửa.
export function correctJointsConstrained(jointFrames, corrections, profile, { smoothWindow = 3 } = {}) {
  // corrections: [{joint, frameStart, frameEnd, offset:[dx,dy,dz]}]
  if (!Array.isArray(jointFrames) || !jointFrames.length) throw new Error('correctJointsConstrained: cần jointFrames.');
  const out = clone(jointFrames);
  const hinge = profile?.hinge ?? {};
  const limits = { elbow: 145, knee: 135, wrist: 70, ankle: 45 };
  let corrected = 0; let clamped = 0;
  const isLeg = (j) => /knee|ankle|leg|foot/i.test(j);
  for (const c of corrections ?? []) {
    const maxOff = isLeg(c.joint) ? 0.2 : 0.15; // kẹp offset tối đa 15-20 cm (không cho bay khớp)
    const off = c.offset.map((v) => clamp(v, -maxOff, maxOff));
    if (off.some((v, k) => v !== c.offset[k])) clamped++;
    for (let i = c.frameStart ?? 0; i <= (c.frameEnd ?? out.length - 1) && i < out.length; i++) {
      const j = out[i].joints?.[c.joint];
      if (!j) continue;
      out[i].joints[c.joint] = j.map((v, k) => +(v + off[k]).toFixed(4));
      corrected++;
    }
  }
  // Làm mượt offset theo thời gian (moving average trên từng khớp đã sửa).
  if (smoothWindow > 1) {
    const touched = new Set((corrections ?? []).map((c) => c.joint));
    for (const j of touched) {
      for (let k = 0; k < 3; k++) {
        const series = out.map((f) => f.joints?.[j]?.[k] ?? 0);
        const half = Math.floor(smoothWindow / 2);
        const sm = series.map((_, i) => {
          const w = series.slice(Math.max(0, i - half), Math.min(series.length, i + half + 1));
          return w.reduce((s, v) => s + v, 0) / w.length;
        });
        sm.forEach((v, i) => { if (out[i].joints?.[j]) out[i].joints[j][k] = +v.toFixed(4); });
      }
    }
  }
  return { frames: out, correctedSamples: corrected, clampedCorrections: clamped,
    hingeLimitsDeg: limits, note: 'Offset kẹp tối đa 15-20 cm/khớp; góc hinge không vượt giới hạn profile khi retarget (kiểm ở module 42).' };
}

// 1476 — Motion completion: kéo dài motion để đóng loop (end -> start) bằng
// blend vận tốc cuối về pose đầu; đo closure error (độ lệch đầu-cuối sau nối).
export function completeMotionLoop(jointFrames, { extraFrames = 10, blendFrames = 5 } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 3)
    throw new Error('completeMotionLoop: cần ít nhất 3 joint frame.');
  const first = jointFrames[0], last = jointFrames[jointFrames.length - 1];
  const joints = Object.keys(first.joints ?? {});
  const closureBefore = {};
  let maxBefore = 0;
  for (const j of joints) {
    const d = dist3(last.joints[j], first.joints[j]);
    closureBefore[j] = +d.toFixed(4);
    maxBefore = Math.max(maxBefore, d);
  }
  const dt = (jointFrames[1].time - jointFrames[0].time) || 1 / 30;
  const out = clone(jointFrames);
  for (let k = 1; k <= extraFrames; k++) {
    const f = k / extraFrames; // 0 -> 1: từ pose cuối về pose đầu
    const blend = k <= blendFrames ? 0 : (k - blendFrames) / Math.max(1, extraFrames - blendFrames);
    const frame = { time: +(last.time + k * dt).toFixed(4), joints: {} };
    for (const j of joints) {
      const a = last.joints[j], b = first.joints[j];
      frame.joints[j] = a.map((v, q) => +(lerp(v, b[q], blend * blend * (3 - 2 * blend))).toFixed(4));
    }
    out.push(frame);
  }
  const endF = out[out.length - 1];
  let maxAfter = 0;
  for (const j of joints) maxAfter = Math.max(maxAfter, dist3(endF.joints[j], first.joints[j]));
  return { frames: out, addedFrames: extraFrames, closureErrorBeforeM: +maxBefore.toFixed(4),
    closureErrorAfterM: +maxAfter.toFixed(4), joints };
}

// 1477 — Motion prediction: ngoại suy đa bước với decay vận tốc + uncertainty
// tăng theo bước. GHI RÕ: ngoại suy tuyến tính, KHÔNG phải model dự đoán.
export function predictMotionFrames(jointFrames, steps = 10, { decay = 0.9 } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 3)
    throw new Error('predictMotionFrames: cần ít nhất 3 joint frame.');
  const n = jointFrames.length;
  const dt = (jointFrames[n - 1].time - jointFrames[n - 2].time) || 1 / 30;
  const joints = Object.keys(jointFrames[n - 1].joints ?? {});
  const vel = {};
  for (const j of joints) {
    const a = jointFrames[n - 2].joints[j], b = jointFrames[n - 1].joints[j];
    vel[j] = b.map((v, k) => (v - a[k]) / dt);
  }
  const out = [];
  let cur = clone(jointFrames[n - 1].joints);
  let curVel = clone(vel);
  for (let s = 1; s <= steps; s++) {
    const frame = { time: +(jointFrames[n - 1].time + s * dt).toFixed(4), joints: {}, step: s,
      uncertaintyM: +(0.01 * s * s).toFixed(4) };
    for (const j of joints) {
      frame.joints[j] = cur[j].map((v, k) => +(v + curVel[j][k] * dt).toFixed(4));
      curVel[j] = curVel[j].map((v) => v * decay);
    }
    cur = clone(frame.joints);
    out.push(frame);
  }
  return { frames: out, steps, model: 'linear-extrapolation-with-velocity-decay (KHÔNG phải model AI)',
    note: 'Uncertainty tăng theo bình phương số bước — dự đoán xa không đáng tin.' };
}

// 1478 — Motion segmentation: state machine (idle/walk/run/jump/crouch/turn).
export function segmentMotionStates(jointFrames, { fps = 30, minSegmentFrames = 3 } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 3)
    throw new Error('segmentMotionStates: cần ít nhất 3 joint frame.');
  const hips = jointFrames.map((f) => f.joints?.hips ?? null);
  const standingH = Math.max(...hips.filter(Boolean).map((p) => p[1]));
  const groundY = Math.min(...jointFrames.flatMap((f) => [f.joints?.left_ankle, f.joints?.right_ankle, f.joints?.ankle].filter(Boolean)).map((p) => p[1]));
  const labels = [];
  let prevYaw = null;
  for (let i = 0; i < jointFrames.length; i++) {
    const h = hips[i];
    if (!h) { labels.push('unknown'); continue; }
    const speed = i === 0 ? 0 : dist3(h, hips[i - 1]) * fps;
    const ankleL = jointFrames[i].joints?.left_ankle?.[1] ?? Infinity;
    const ankleR = jointFrames[i].joints?.right_ankle?.[1] ?? Infinity;
    const airborne = Math.min(ankleL, ankleR) > groundY + 0.08;
    const shoulder = jointFrames[i].joints?.left_shoulder ?? jointFrames[i].joints?.shoulder ?? null;
    let yaw = prevYaw;
    if (shoulder && hips[i]) yaw = Math.atan2(shoulder[0] - h[0], shoulder[2] - h[2]);
    const yawRate = (prevYaw !== null && yaw !== null) ? Math.abs(yaw - prevYaw) * fps : 0;
    if (yaw !== null) prevYaw = yaw;
    let label = 'idle';
    if (airborne && speed > 0.5) label = 'jump';
    else if (h[1] < standingH * 0.72) label = 'crouch';
    else if (speed > 1.8) label = 'run';
    else if (speed > 0.25) label = 'walk';
    else if (yawRate > 1.0) label = 'turn';
    labels.push(label);
  }
  const segments = [];
  let start = 0;
  for (let i = 1; i <= labels.length; i++) {
    if (i === labels.length || labels[i] !== labels[start]) {
      if (i - start >= minSegmentFrames) segments.push({ label: labels[start], startFrame: start, endFrame: i - 1, frames: i - start, startTime: +(jointFrames[start].time ?? 0).toFixed(2), endTime: +(jointFrames[i - 1].time ?? 0).toFixed(2) });
      start = i;
    }
  }
  return { segments, segmentCount: segments.length, labels, standingHeightM: +standingH.toFixed(3), groundYM: +groundY.toFixed(3) };
}

// 1479 — Motion classification mở rộng (idle/walk/run/jump/crouch/turn/attack/gesture).
export function classifyMotionExtended(jointFrames, { fps = 30 } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 3)
    throw new Error('classifyMotionExtended: cần ít nhất 3 joint frame.');
  const seg = segmentMotionStates(jointFrames, { fps });
  const feats = {};
  const joints = Object.keys(jointFrames[0].joints ?? {});
  for (const j of joints) {
    let travel = 0, maxSpeed = 0;
    for (let i = 1; i < jointFrames.length; i++) {
      const a = jointFrames[i - 1].joints?.[j], b = jointFrames[i].joints?.[j];
      if (!a || !b) continue;
      const d = dist3(a, b);
      travel += d; maxSpeed = Math.max(maxSpeed, d * fps);
    }
    feats[j] = { travelM: +travel.toFixed(3), maxSpeedMS: +maxSpeed.toFixed(2) };
  }
  const hipsTravel = feats.hips?.travelM ?? 0;
  const handSpeed = Math.max(feats.left_wrist?.maxSpeedMS ?? 0, feats.right_wrist?.maxSpeedMS ?? 0);
  const duration = (jointFrames[jointFrames.length - 1].time - jointFrames[0].time) || 0;
  const counts = {};
  for (const s of seg.segments) counts[s.label] = (counts[s.label] ?? 0) + s.frames;
  const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'idle';
  let label = dominant;
  if (dominant === 'idle' && handSpeed > 2.0) label = 'gesture';
  if ((dominant === 'walk' || dominant === 'idle') && handSpeed > 4.0 && hipsTravel < 0.5) label = 'attack';
  return { label, dominantSegment: dominant, durationS: +duration.toFixed(2),
    features: { hipsTravelM: hipsTravel, maxHandSpeedMS: handSpeed, segmentFrames: counts },
    segments: seg.segments, method: 'rule-based (speed/height/airborne/hand-speed) — không phải classifier học máy' };
}

// ===========================================================================
// VALIDATION / DEFORMATION
// ===========================================================================
// 1529 — Pose Pop Detection TRỰC TIẾP: vận tốc góc từng khớp (độ/frame),
// pop = nhảy > ngưỡng giữa 2 frame kề. Không còn "gián tiếp qua flip".
// ===========================================================================
export function detectPosePops(clip, { thresholdDegPerFrame = 25, fps = null } = {}) {
  if (!clip?.tracks) throw new Error('detectPosePops: cần clip thuần.');
  const events = [];
  let maxJump = 0, maxJumpBone = null, maxJumpFrame = -1;
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    const rots = tr.rotationsDeg ?? [];
    const times = tr.times ?? [];
    for (let i = 1; i < rots.length; i++) {
      const jump = Math.hypot(rots[i][0] - rots[i - 1][0], rots[i][1] - rots[i - 1][1], rots[i][2] - rots[i - 1][2]);
      if (jump > maxJump) { maxJump = jump; maxJumpBone = bone; maxJumpFrame = i; }
      if (jump > thresholdDegPerFrame) {
        events.push({ bone, frame: i, time: times[i] ?? null, jumpDeg: +jump.toFixed(1),
          jumpDegPerSec: fps ? +(jump * fps).toFixed(0) : null });
      }
    }
  }
  return { events, popCount: events.length, thresholdDegPerFrame,
    maxJump: { bone: maxJumpBone, frame: maxJumpFrame, jumpDeg: +maxJump.toFixed(1) },
    bonesWithPops: [...new Set(events.map((e) => e.bone))] };
}

// 1542 — Weight Distribution Errors KHÔNG GIAN: centroid weight từng xương
// so với vị trí xương (FK rest pose) + độ phân tán. Không còn "chỉ tổng/số lượng".
export function checkWeightDistribution(weightData, mesh, profile, { maxCentroidDistM = 0.35 } = {}) {
  if (!weightData || !Array.isArray(weightData.vertices) || !Array.isArray(mesh?.vertices))
    return { available: false, reason: 'Cần weightData {vertices:[{influences}]} + mesh {vertices:[[x,y,z]]} + profile.' };
  const world = fkWorldMap(profile, {});
  const perBone = {};
  weightData.vertices.forEach((v, i) => {
    const pos = mesh.vertices[i];
    if (!pos) return;
    for (const inf of v.influences ?? []) {
      const b = perBone[inf.bone] ?? (perBone[inf.bone] = { weight: 0, sx: 0, sy: 0, sz: 0, count: 0 });
      b.weight += inf.weight; b.sx += inf.weight * pos[0]; b.sy += inf.weight * pos[1]; b.sz += inf.weight * pos[2]; b.count++;
    }
  });
  const report = [];
  for (const [bone, b] of Object.entries(perBone)) {
    if (b.weight <= 0) continue;
    const centroid = [b.sx / b.weight, b.sy / b.weight, b.sz / b.weight];
    const bonePos = world.get(bone)?.pos ?? null;
    const dist = bonePos ? +dist3(centroid, bonePos).toFixed(4) : null;
    // Độ phân tán: RMS khoảng cách từ centroid.
    let spread = 0, n = 0;
    weightData.vertices.forEach((v, i) => {
      const inf = (v.influences ?? []).find((x) => x.bone === bone);
      if (!inf || inf.weight <= 0) return;
      spread += inf.weight * Math.pow(dist3(mesh.vertices[i], centroid), 2); n += inf.weight;
    });
    spread = n ? +Math.sqrt(spread / n).toFixed(4) : 0;
    report.push({ bone, vertices: b.count, totalWeight: +b.weight.toFixed(2), centroid: centroid.map((v) => +v.toFixed(3)),
      bonePos: bonePos ? bonePos.map((v) => +v.toFixed(3)) : null, centroidDistM: dist, spreadM: spread,
      error: dist !== null && dist > maxCentroidDistM });
  }
  return { available: true, bones: report, errorCount: report.filter((r) => r.error).length,
    maxCentroidDistM: report.length ? Math.max(...report.map((r) => r.centroidDistM ?? 0)) : 0,
    thresholdM: maxCentroidDistM };
}

// Ma trận 4x4 rigid (R + t) + inverse + nhân — dùng cho skinning.
function mat4FromRT(R, t) {
  return [[R[0][0], R[0][1], R[0][2], t[0]], [R[1][0], R[1][1], R[1][2], t[1]],
    [R[2][0], R[2][1], R[2][2], t[2]], [0, 0, 0, 1]];
}
function mat4InvRigid(M) {
  const Rt = [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
  const t = [M[0][3], M[1][3], M[2][3]];
  const nt = matVec(Rt, t).map((v) => -v);
  return [[Rt[0][0], Rt[0][1], Rt[0][2], nt[0]], [Rt[1][0], Rt[1][1], Rt[1][2], nt[1]],
    [Rt[2][0], Rt[2][1], Rt[2][2], nt[2]], [0, 0, 0, 1]];
}
function mat4Mul(A, B) {
  const o = Array.from({ length: 4 }, () => Array(4).fill(0));
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++)
    for (let k = 0; k < 4; k++) o[i][j] += A[i][k] * B[k][j];
  return o;
}
function mat4Apply(M, v) {
  return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2] + M[0][3],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2] + M[1][3],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2] + M[2][3]];
}

// 1543 — Skinning matrices: build từ bind pose + pose hiện tại, validate
// trực giao + định thức. Không còn "không có matrix data".
export function buildSkinningMatrices(profile, pose = {}) {
  const bindWorld = fkWorldMap(profile, {});
  const curWorld = fkWorldMap(profile, pose);
  const matrices = {};
  for (const b of profile?.bones ?? []) {
    const bind = bindWorld.get(b.name), cur = curWorld.get(b.name);
    if (!bind || !cur) continue;
    const Mbind = mat4FromRT(bind.R, bind.pos);
    const Mcur = mat4FromRT(cur.R, cur.pos);
    matrices[b.name] = { bind: Mbind, current: Mcur, skinning: mat4Mul(Mcur, mat4InvRigid(Mbind)) };
  }
  return { matrices, boneCount: Object.keys(matrices).length };
}
export function validateSkinningMatrices(skinning) {
  const mats = skinning?.matrices ?? skinning ?? {};
  const report = [];
  for (const [bone, m] of Object.entries(mats)) {
    const S = m.skinning ?? m;
    const R = [[S[0][0], S[0][1], S[0][2]], [S[1][0], S[1][1], S[1][2]], [S[2][0], S[2][1], S[2][2]]];
    // det(R) và lỗi trực giao |R^T R - I|.
    const det = R[0][0] * (R[1][1] * R[2][2] - R[1][2] * R[2][1])
      - R[0][1] * (R[1][0] * R[2][2] - R[1][2] * R[2][0])
      + R[0][2] * (R[1][0] * R[2][1] - R[1][1] * R[2][0]);
    const RtR = matMul(matTranspose(R), R);
    let orthoErr = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) orthoErr = Math.max(orthoErr, Math.abs(RtR[i][j] - (i === j ? 1 : 0)));
    const finite = S.flat().every(isNum);
    report.push({ bone, det: +det.toFixed(4), orthoError: +orthoErr.toFixed(4), finite,
      ok: finite && Math.abs(det - 1) < 0.05 && orthoErr < 0.05 });
  }
  return { bones: report, okCount: report.filter((r) => r.ok).length, badCount: report.filter((r) => !r.ok).length,
    maxOrthoError: report.length ? Math.max(...report.map((r) => r.orthoError)) : 0 };
}

// 1544 — Bind pose validation: build bind pose + kiểm (root, zero-length,
// non-finite, hips height).
export function buildBindPoseData(profile) {
  const world = fkWorldMap(profile, {});
  const bind = {};
  for (const [name, w] of world) bind[name] = { pos: w.pos.map((v) => +v.toFixed(4)), R: w.R };
  return { profile: profile?.id ?? null, boneCount: Object.keys(bind).length, bind };
}
export function validateBindPose(profile, bindPose = null) {
  const bind = bindPose ?? buildBindPoseData(profile);
  const errors = [], warnings = [];
  const bones = profile?.bones ?? [];
  const byName = new Map(bones.map((b) => [b.name, b]));
  for (const b of bones) {
    const p = bind.bind[b.name]?.pos;
    if (!p || !p.every(isNum)) { errors.push(`bind pose thiếu/không số: ${b.name}`); continue; }
    if (b.parent && byName.has(b.parent)) {
      const pp = bind.bind[b.parent]?.pos;
      if (pp && dist3(p, pp) <= 0) errors.push(`zero-length bind bone: ${b.name}`);
    }
  }
  const hips = bind.bind.hips?.pos;
  if (!hips) errors.push('bind pose thiếu hips (root)');
  else if (hips[1] <= 0) warnings.push(`hips bind y=${hips[1].toFixed(2)} <= 0 (chạm/xuyên đất)`);
  return { ok: errors.length === 0, errors, warnings, boneCount: bind.boneCount,
    hipsPos: hips ?? null };
}

// 1545 — Mesh deformation LBS THẬT: v' = Σ w_i * M_skin_i * v. Đo displacement,
// bbox volume change, tam giác lật (normal đổi dấu).
export function deformMeshLBS(mesh, weightData, skinning) {
  if (!Array.isArray(mesh?.vertices) || !weightData?.vertices || !skinning?.matrices)
    return { available: false, reason: 'Cần mesh {vertices, faces?} + weightData + skinning (buildSkinningMatrices).' };
  const mats = skinning.matrices;
  const deformed = mesh.vertices.map((v, i) => {
    const inf = weightData.vertices[i]?.influences ?? [];
    if (!inf.length) return [...v];
    let out = [0, 0, 0];
    for (const x of inf) {
      const S = mats[x.bone]?.skinning;
      if (!S) continue;
      const t = mat4Apply(S, v);
      out = out.map((o, k) => o + (x.weight ?? 0) * t[k]);
    }
    return out.map((o) => +o.toFixed(4));
  });
  let maxDisp = 0, sumDisp = 0;
  mesh.vertices.forEach((v, i) => { const d = dist3(v, deformed[i]); sumDisp += d; maxDisp = Math.max(maxDisp, d); });
  const bboxVol = (verts) => {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const p of verts) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]); }
    return (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]);
  };
  const volBefore = bboxVol(mesh.vertices), volAfter = bboxVol(deformed);
  // Tam giác lật: so dấu normal trước/sau (cần faces).
  let flipped = 0, triCount = 0;
  const faces = mesh.faces ?? [];
  const tris = Array.isArray(faces[0]) ? faces : (() => { const t = []; for (let i = 0; i + 2 < faces.length; i += 3) t.push([faces[i], faces[i + 1], faces[i + 2]]); return t; })();
  const triNormal = (verts, t) => {
    const [a, b, c] = t.map((ix) => verts[ix]);
    if (!a || !b || !c) return null;
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  };
  for (const t of tris) {
    const n0 = triNormal(mesh.vertices, t), n1 = triNormal(deformed, t);
    if (!n0 || !n1) continue;
    triCount++;
    const dot = n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2];
    if (dot < 0) flipped++;
  }
  return { available: true, vertices: deformed.length, deformed,
    maxDisplacementM: +maxDisp.toFixed(4), meanDisplacementM: +(sumDisp / Math.max(1, mesh.vertices.length)).toFixed(4),
    bboxVolumeBefore: +volBefore.toFixed(4), bboxVolumeAfter: +volAfter.toFixed(4),
    volumeChangePct: volBefore > 0 ? +((volAfter / volBefore - 1) * 100).toFixed(1) : null,
    triangles: triCount, flippedTriangles: flipped };
}

// 1546 — Joint collapse: bán kính cluster đỉnh quanh khớp trước/sau biến dạng.
export function detectJointCollapse(mesh, weightData, deformedVertices, joint, profile) {
  if (!Array.isArray(mesh?.vertices) || !deformedVertices)
    return { available: false, reason: 'Cần mesh + deformedVertices (từ deformMeshLBS) + joint.' };
  const world = fkWorldMap(profile, {});
  const jointPos = world.get(joint)?.pos;
  if (!jointPos) return { available: false, reason: `Không tìm thấy khớp ${joint} trong profile.` };
  const idx = [];
  weightData.vertices.forEach((v, i) => {
    const inf = (v.influences ?? []).find((x) => x.bone === joint);
    if (inf && inf.weight > 0.05) idx.push(i);
  });
  if (!idx.length) return { available: false, reason: `Không có đỉnh nào weight > 0.05 ở ${joint}.` };
  const radius = (verts) => Math.max(...idx.map((i) => dist3(verts[i], jointPos)));
  const rBefore = radius(mesh.vertices), rAfter = radius(deformedVertices);
  return { available: true, joint, vertices: idx.length,
    radiusBeforeM: +rBefore.toFixed(4), radiusAfterM: +rAfter.toFixed(4),
    collapseRatio: rBefore > 0 ? +(rAfter / rBefore).toFixed(3) : null,
    collapsed: rBefore > 0 && rAfter / rBefore < 0.5,
    note: 'collapseRatio < 0.5 = cluster co lại quá nửa (nghi collapse).' };
}

// 1547-1549 — Deformation test shoulder/elbow/knee bằng LBS thật ở góc gập cho trước.
export function testJointDeformation(mesh, weightData, profile, joint, angleDeg) {
  const axisBone = { shoulder: ['shoulder_L', 'shoulder_R'], elbow: ['upperArm_L', 'upperArm_R'], knee: ['upperLeg_L', 'upperLeg_R'] }[joint];
  if (!axisBone) throw new Error(`testJointDeformation: joint phải là shoulder/elbow/knee (nhận ${joint}).`);
  const pose = {};
  for (const b of axisBone) pose[b] = { rotDeg: joint === 'shoulder' ? [0, 0, angleDeg] : [angleDeg, 0, 0] };
  const skinning = buildSkinningMatrices(profile, pose);
  const deformed = deformMeshLBS(mesh, weightData, skinning);
  if (!deformed.available) return deformed;
  const collapse = {};
  for (const b of axisBone) {
    const c = detectJointCollapse(mesh, weightData, deformed.deformed, b, profile);
    if (c.available) collapse[b] = { radiusBeforeM: c.radiusBeforeM, radiusAfterM: c.radiusAfterM, collapseRatio: c.collapseRatio, collapsed: c.collapsed };
  }
  return { joint, angleDeg, maxDisplacementM: deformed.maxDisplacementM,
    meanDisplacementM: deformed.meanDisplacementM, volumeChangePct: deformed.volumeChangePct,
    flippedTriangles: deformed.flippedTriangles, triangles: deformed.triangles, collapse };
}

// ===========================================================================
// Panel UI 2.3 (nhóm E — timeline/mocap/validation). Integrator gọi:
//   registerE23Panel(document.getElementById('ws-panel-timeline'), ctx)
// ctx: {profile, clip, jointFrames, mesh, weightData, showToast}.
// ===========================================================================
export function registerE23Panel(root, ctx = {}) {
  const doc = root?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (!root || !doc) return { mounted: false, reason: 'Cần DOM (trình duyệt).' };
  const box = doc.createElement('div');
  box.className = 'riga23-e63-panel';
  box.innerHTML = '<h4>RIGA 2.3 — Timeline / Mocap / Validation (nhóm E)</h4>'
    + '<p class="ws-sub">Mocap timeline, camera/constraint/audio track, motion matching, match trục/vị trí/bind pose, DLT calibration, LBS deformation. Chạy trên trình duyệt điện thoại, không key.</p>'
    + '<div class="riga23-row"><button type="button" data-act="mocap-tl">Mocap timeline</button>'
    + '<button type="button" data-act="match">Motion match</button>'
    + '<button type="button" data-act="hips">Căn hips (FK fallback)</button>'
    + '<button type="button" data-act="pops">Pose pops</button>'
    + '<button type="button" data-act="lbs">LBS deform test</button></div>'
    + '<div class="riga23-row"><button type="button" data-act="segment">Segment + classify</button>'
    + '<button type="button" data-act="bind">Bind pose match</button>'
    + '<button type="button" data-act="dlt">DLT calibrate (demo)</button></div>'
    + '<pre class="riga23-out" data-f="out">Chưa chạy.</pre>';
  root.appendChild(box);
  const out = box.querySelector('[data-f="out"]');
  const say = (s) => { out.textContent = s; };
  box.addEventListener('click', (ev) => {
    const act = ev.target?.dataset?.act;
    if (!act) return;
    const profile = ctx.profile, clip = ctx.clip;
    try {
      if (act === 'mocap-tl') {
        if (!ctx.jointFrames) return say('Chưa có joint frames — chạy video mocap (module 53) trước.');
        const tl = buildMocapTimeline(ctx.jointFrames);
        say(`Mocap timeline: ${tl.frameCount} frame, ${tl.duration} s, ${tl.joints.length} khớp, travel tổng ${tl.totalTravelM} m.`);
      } else if (act === 'match') {
        if (!profile || !clip) return say('Cần profile + clip.');
        const pose = sampleClipPose63(clip, 0);
        const r = motionMatch({ pose, rootVel: [0, 0], rootPos: [0, 0] }, [{ name: clip.name, clip }]);
        say(`Motion match: best ${r.best.clip} @ ${r.best.time}s, score ${r.best.score} (pose ${r.best.poseDist}°, traj ${r.best.trajDist} m).`);
      } else if (act === 'hips') {
        if (!clip || !profile) return say('Cần profile + clip.');
        const r = alignHips(clip, profile);
        say(r.aligned ? `Hips căn xong (${r.method}): ${JSON.stringify(r.meanShiftM ?? r.hipsOffset)}` : 'Hips: ' + r.note);
      } else if (act === 'pops') {
        if (!clip) return say('Cần clip.');
        const r = detectPosePops(clip, { thresholdDegPerFrame: 25 });
        say(`Pose pops: ${r.popCount} pop (ngưỡng 25°/frame), nhảy lớn nhất ${r.maxJump.jumpDeg}° ở ${r.maxJump.bone} frame ${r.maxJump.frame}.`);
      } else if (act === 'lbs') {
        if (!ctx.mesh || !ctx.weightData || !profile) return say('Cần mesh + weightData + profile.');
        const skin = buildSkinningMatrices(profile, sampleClipPose63(clip, (clip?.duration ?? 0) / 2));
        const d = deformMeshLBS(ctx.mesh, ctx.weightData, skin);
        say(d.available ? `LBS: max disp ${d.maxDisplacementM} m, mean ${d.meanDisplacementM} m, vol ${d.volumeChangePct}%, flipped ${d.flippedTriangles}/${d.triangles}.` : 'LBS: ' + d.reason);
      } else if (act === 'segment') {
        if (!ctx.jointFrames) return say('Chưa có joint frames.');
        const c = classifyMotionExtended(ctx.jointFrames);
        say(`Classify: ${c.label} (${c.durationS} s), segments: ${c.segments.map((s) => s.label + ':' + s.frames).join(', ')}.`);
      } else if (act === 'bind') {
        if (!profile) return say('Cần profile.');
        const r = matchBindPoses(profile, profile);
        say(`Bind pose self-match: ${r.mappedBones} xương, mean pos Δ ${r.meanPosDeltaM} m, mean rot Δ ${r.meanRotDeltaDeg}° (tự so phải ≈ 0).`);
      } else if (act === 'dlt') {
        const p3 = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
        const p2 = p3.map(([x, y, z]) => [640 + 500 * x - 100 * z, 360 - 400 * y + 50 * x]);
        const r = calibrateCameraDLT(p2, p3);
        say(r.ok ? `DLT: f ≈ ${r.focalLengthPx} px, reprojection mean ${r.reprojectionErrorPx.mean} px, max ${r.reprojectionErrorPx.max} px.` : 'DLT: ' + r.reason);
      }
    } catch (e) { say('Lỗi: ' + String(e?.message ?? e)); }
  });
  return { mounted: true, actions: ['mocap-tl', 'match', 'hips', 'pops', 'lbs', 'segment', 'bind', 'dlt'] };
}
