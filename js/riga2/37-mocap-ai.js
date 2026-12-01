// 37-mocap-ai.js — RIGA 2.1 (nhóm E)
// Khung mocap / AI TRUNG THỰC cho clip thuần (CONTRACT).
// ES module thuần: không DOM, không import three, không fetch/localStorage,
// không side-effect top-level, không mutate input. Module này KHÔNG decode
// video, KHÔNG chạy model AI trong node, KHÔNG gọi backend/key nào.
//
// Ranh giới thật (đọc trước khi dùng):
// - Video import = METADATA + khung file input (tên, định dạng, fps, timecode,
//   danh sách frame mô tả). Decode video thật cần <video> + MediaPipe ở
//   trình duyệt — trong node mọi hàm decode trả {available:false, reason}.
// - MediaPipe Pose: chỉ chạy khi trình duyệt nạp được MediaPipe qua CDN.
//   Trong node (không có window/navigator) buildMediaPipeConfig() trả
//   available:false trung thực; mapMediaPipeToRig() vẫn chạy được trên dữ
//   liệu landmark do caller đưa vào (dùng để test + dùng ở trình duyệt).
// - Text-to-animation = PHÂN TÍCH TỪ KHOÁ (Việt + Anh) -> chọn clip
//   PROCEDURAL có sẵn (13–17) + tham số. Đây KHÔNG phải model AI — kết quả
//   ghi rõ procedural + confidence theo từ khoá khớp, từ khoá không khớp
//   liệt kê ở unmatchedKeywords. Text/video/image/pose/motion-to-animation
//   bằng model thật: ❌, hàm trả {available:false, reason}.
// - 2D->3D reconstruction là toán hình học trên keypoint 2D + chiều cao ước
//   tính (không phải depth thật): sai số tỉ lệ được ghi trong kết quả.

export const VIDEO_FORMATS = Object.freeze(['mp4', 'mov', 'webm']);
export const IMAGE_SEQUENCE_FORMATS = Object.freeze(['png', 'jpg', 'jpeg', 'webp']);
export const MEDIAPIPE_CDN = Object.freeze({
  poseJs: 'https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5/pose.js',
  cameraUtils: 'https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils@0.3/camera_utils.js',
  wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/pose@0.5/pose_solution_simd_wasm_bin.wasm',
});

// 33 landmark MediaPipe Pose (thứ tự chuẩn của MediaPipe).
export const MEDIAPIPE_LANDMARKS = Object.freeze([
  'nose', 'left_eye_inner', 'left_eye', 'left_eye_outer', 'right_eye_inner',
  'right_eye', 'right_eye_outer', 'left_ear', 'right_ear', 'mouth_left',
  'mouth_right', 'left_shoulder', 'right_shoulder', 'left_elbow',
  'right_elbow', 'left_wrist', 'right_wrist', 'left_pinky', 'right_pinky',
  'left_index', 'right_index', 'left_thumb', 'right_thumb', 'left_hip',
  'right_hip', 'left_knee', 'right_knee', 'left_ankle', 'right_ankle',
  'left_heel', 'right_heel', 'left_foot_index', 'right_foot_index',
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
function hasBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

// ---------------------------------------------------------------------------
// 1. Video import — metadata + khung (1426–1440)
// ---------------------------------------------------------------------------
export function parseVideoMetadata(fileInfo) {
  // fileInfo: {name, size, type?, duration?, fps?, width?, height?}
  const name = String(fileInfo?.name ?? '');
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const formatOk = VIDEO_FORMATS.includes(ext);
  return { name, size: fileInfo?.size ?? null, format: ext,
    supported: formatOk, canDecodeInNode: false,
    decodeNote: formatOk
      ? 'Decode thật cần trình duyệt (<video> + MediaPipe) — node chỉ giữ metadata.'
      : `Định dạng .${ext} không hỗ trợ (chỉ ${VIDEO_FORMATS.join(', ')}).`,
    duration: fileInfo?.duration ?? null, fps: fileInfo?.fps ?? null,
    width: fileInfo?.width ?? null, height: fileInfo?.height ?? null };
}
export function importVideoFile(fileInfo) {
  const meta = parseVideoMetadata(fileInfo);
  if (!meta.supported) return { available: false, ...meta, reason: meta.decodeNote };
  return { available: true, kind: 'video-metadata-frame', ...meta,
    frames: null, note: 'Đã nhận file (metadata). Frame extraction chạy ở trình duyệt.' };
}
export function importImageSequence(files) {
  const list = (files ?? []).map((f) => ({ name: f.name, size: f.size ?? null }));
  const bad = list.filter((f) => !IMAGE_SEQUENCE_FORMATS.includes((f.name.split('.').pop() ?? '').toLowerCase()));
  return { count: list.length, files: list, supported: bad.length === 0,
    unsupported: bad.map((f) => f.name),
    note: 'Image sequence: danh sách frame mô tả; decode ảnh cần trình duyệt.' };
}
export function describeCameraInput({ kind = 'webcam', cameras = 1 } = {}) {
  const supportedKinds = ['webcam', 'camera', 'multi-camera', 'reference'];
  if (!supportedKinds.includes(kind)) return { available: false, kind, reason: `kind ${kind} không hỗ trợ.` };
  return { available: hasBrowser(), kind, cameras,
    reason: hasBrowser() ? null : 'Camera input cần trình duyệt (getUserMedia) — node không có camera.' };
}
export function trimVideo(metadata, start, end) {
  if (!(start >= 0 && end > start)) throw new Error('trimVideo: cần 0 <= start < end.');
  return { ...metadata, trim: { start, end, duration: +(end - start).toFixed(3) },
    note: 'Trim ở mức metadata (cắt khoảng frame); cắt video thật cần trình duyệt.' };
}
export function extractFrames(metadata, { fps = null, maxFrames = 600 } = {}) {
  // Chỉ TÍNH danh sách frame sẽ trích (index + timecode) — không decode.
  const srcFps = fps ?? metadata?.fps ?? 30;
  const duration = metadata?.duration ?? 0;
  if (!(duration > 0) || !(srcFps > 0)) {
    return { available: false, reason: 'Cần metadata.duration + fps để liệt kê frame.' };
  }
  const count = Math.min(Math.floor(duration * srcFps), maxFrames);
  const frames = Array.from({ length: count }, (_, i) => ({
    index: i, time: +(i / srcFps).toFixed(4), timecode: frameToTimecode(i, srcFps),
  }));
  return { available: true, fps: srcFps, duration, count, truncated: count >= maxFrames, frames,
    note: 'Danh sách frame mô tả; trích pixel thật cần trình duyệt.' };
}
export function frameToTimecode(frame, fps) {
  const total = Math.floor(frame / fps);
  const f = frame % fps;
  const s = total % 60, m = Math.floor(total / 60) % 60, h = Math.floor(total / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}
export function detectFps(metadata) {
  if (isNum(metadata?.fps) && metadata.fps > 0) return { fps: metadata.fps, source: 'metadata', confident: true };
  return { fps: null, source: null, confident: false, reason: 'metadata không có fps — cần đọc header video ở trình duyệt.' };
}
export function detectTimecode(metadata, frame, fps = 30) {
  return { frame, fps, timecode: frameToTimecode(frame, fps), source: 'computed' };
}
export function syncVideoAudio(videoMeta, audioMeta) {
  const vStart = videoMeta?.startOffset ?? 0, aStart = audioMeta?.startOffset ?? 0;
  return { offsetSeconds: +(aStart - vStart).toFixed(4), videoDuration: videoMeta?.duration ?? null,
    audioDuration: audioMeta?.duration ?? null,
    note: 'Sync ở mức offset metadata; sync mẫu âm thanh thật cần trình duyệt.' };
}

// ---------------------------------------------------------------------------
// 2. MediaPipe Pose — khung + map (1441–1460)
// ---------------------------------------------------------------------------
export function buildMediaPipeConfig({ modelComplexity = 1, smoothLandmarks = true, minDetectionConfidence = 0.5, minTrackingConfidence = 0.5 } = {}) {
  const available = hasBrowser();
  return { available,
    reason: available ? null : 'MediaPipe cần trình duyệt + nạp được CDN — trong node trả available:false.',
    cdn: MEDIAPIPE_CDN,
    options: { modelComplexity, smoothLandmarks, minDetectionConfidence, minTrackingConfidence },
    landmarkCount: 33,
    usage: available ? 'new Pose({locateFile}) + pose.onResults(mapMediaPipeToRig)' : 'chỉ dùng ở trình duyệt' };
}
export function isMediaPipeAvailable() {
  return { available: hasBrowser(), reason: hasBrowser() ? null : 'Không có window/document (node) — MediaPipe không chạy được.' };
}
// Map 33 landmark MediaPipe -> xương profile (vị trí 3D chuẩn hoá [x,y,z]).
// landmarks: [{x,y,z,visibility}] theo thứ tự MEDIAPIPE_LANDMARKS (x,y 0..1).
export function mapMediaPipeToRig(landmarks, profile) {
  if (!Array.isArray(landmarks) || landmarks.length < 33) {
    return { available: false, reason: `Cần đủ 33 landmark MediaPipe, nhận được ${landmarks?.length ?? 0}.` };
  }
  const L = (name) => landmarks[MEDIAPIPE_LANDMARKS.indexOf(name)];
  const mid = (a, b) => { const A = L(a), B = L(b); return [(A.x + B.x) / 2, (A.y + B.y) / 2, ((A.z ?? 0) + (B.z ?? 0)) / 2]; };
  const conf = (name) => L(name)?.visibility ?? 0;
  const joints = {
    hips: mid('left_hip', 'right_hip'),
    spine: mid('left_hip', 'right_hip').map((v, i) => (v + mid('left_shoulder', 'right_shoulder')[i]) / 2),
    chest: mid('left_shoulder', 'right_shoulder'),
    neck: mid('left_shoulder', 'right_shoulder').map((v, i) => (v + L('nose')[i]) / 2 * 0 + (v * 0.7 + L('nose')[i] * 0.3)),
    head: [L('nose').x, L('nose').y, L('nose').z ?? 0],
    shoulder_L: [L('left_shoulder').x, L('left_shoulder').y, L('left_shoulder').z ?? 0],
    shoulder_R: [L('right_shoulder').x, L('right_shoulder').y, L('right_shoulder').z ?? 0],
    upperArm_L: [L('left_elbow').x, L('left_elbow').y, L('left_elbow').z ?? 0],
    upperArm_R: [L('right_elbow').x, L('right_elbow').y, L('right_elbow').z ?? 0],
    hand_L: [L('left_wrist').x, L('left_wrist').y, L('left_wrist').z ?? 0],
    hand_R: [L('right_wrist').x, L('right_wrist').y, L('right_wrist').z ?? 0],
    upperLeg_L: [L('left_knee').x, L('left_knee').y, L('left_knee').z ?? 0],
    upperLeg_R: [L('right_knee').x, L('right_knee').y, L('right_knee').z ?? 0],
    foot_L: [L('left_ankle').x, L('left_ankle').y, L('left_ankle').z ?? 0],
    foot_R: [L('right_ankle').x, L('right_ankle').y, L('right_ankle').z ?? 0],
  };
  const confidences = {};
  const occluded = [];
  const missing = [];
  for (const [bone, lm] of Object.entries({
    head: 'nose', shoulder_L: 'left_shoulder', shoulder_R: 'right_shoulder',
    upperArm_L: 'left_elbow', upperArm_R: 'right_elbow', hand_L: 'left_wrist',
    hand_R: 'right_wrist', upperLeg_L: 'left_knee', upperLeg_R: 'right_knee',
    foot_L: 'left_ankle', foot_R: 'right_ankle', hips: 'left_hip',
  })) {
    const c = conf(lm);
    confidences[bone] = +c.toFixed(3);
    if (c < 0.5) occluded.push(bone);
    if (c <= 0) missing.push(bone);
  }
  const profileBones = new Set((profile?.bones ?? []).map((b) => b.name));
  const mappedBones = Object.keys(joints).filter((b) => profileBones.size === 0 || profileBones.has(b));
  return { available: true, source: 'mediapipe-pose-33', joints,
    confidences, occluded, missing,
    meanConfidence: +(Object.values(confidences).reduce((a, b) => a + b, 0) / Math.max(1, Object.values(confidences).length)).toFixed(3),
    mappedBones, unmappedProfileBones: [...profileBones].filter((b) => !mappedBones.includes(b)),
    note: 'Vị trí landmark chuẩn hoá (x,y 0..1, z tương đối) — cần reconstruct3D để ra mét.' };
}
export function detectHumans(poseResults) {
  // poseResults: [{landmarks, score}] — chọn người lớn nhất (bbox lớn nhất).
  const list = (poseResults ?? []).map((r, i) => {
    const xs = (r.landmarks ?? []).map((l) => l.x ?? 0);
    const ys = (r.landmarks ?? []).map((l) => l.y ?? 0);
    const area = xs.length ? (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) : 0;
    return { index: i, area: +area.toFixed(4), score: r.score ?? null };
  }).sort((a, b) => b.area - a.area);
  return { count: list.length, largest: list[0] ?? null, all: list,
    note: 'Multi-person: chọn người có bbox lớn nhất; MediaPipe Pose mặc định 1 người — nhiều người cần model khác.' };
}
export function recoverMissingJoints(frames, { maxGap = 5 } = {}) {
  // frames: [{time, joints:{bone:[x,y,z]|null}}] — nội suy tuyến tính khớp thiếu.
  const out = frames.map((f) => ({ time: f.time, joints: { ...f.joints } }));
  const bones = new Set(out.flatMap((f) => Object.keys(f.joints)));
  let recovered = 0;
  for (const bone of bones) {
    let i = 0;
    while (i < out.length) {
      if (out[i].joints[bone]) { i += 1; continue; }
      let j = i;
      while (j < out.length && !out[j].joints[bone]) j += 1;
      const gap = j - i;
      const prev = i > 0 ? out[i - 1].joints[bone] : null;
      const next = j < out.length ? out[j].joints[bone] : null;
      if (prev && next && gap <= maxGap) {
        for (let k = i; k < j; k++) {
          const u = (k - i + 1) / (gap + 1);
          out[k].joints[bone] = prev.map((v, d) => v + (next[d] - v) * u);
          recovered += 1;
        }
      }
      i = j;
    }
  }
  return { frames: out, recoveredJoints: recovered };
}
export function checkTemporalConsistency(frames, { maxJump = 0.3 } = {}) {
  const jumps = [];
  for (let i = 1; i < frames.length; i++) {
    for (const bone of Object.keys(frames[i].joints ?? {})) {
      const a = frames[i - 1].joints[bone], b = frames[i].joints[bone];
      if (!a || !b) continue;
      const d = Math.hypot(...a.map((v, k) => v - b[k]));
      if (d > maxJump) jumps.push({ frame: i, bone, jump: +d.toFixed(3) });
    }
  }
  return { jumps, jumpCount: jumps.length, consistent: jumps.length === 0 };
}
export function analyzePoseConfidence(mapped) {
  if (!mapped?.confidences) return { available: false, reason: 'Cần kết quả mapMediaPipeToRig.' };
  const vals = Object.values(mapped.confidences);
  return { mean: +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(3),
    min: +Math.min(...vals).toFixed(3), lowBones: Object.entries(mapped.confidences).filter(([, v]) => v < 0.5).map(([b]) => b),
    occluded: mapped.occluded ?? [], missing: mapped.missing ?? [] };
}

// ---------------------------------------------------------------------------
// 3. 2D -> 3D reconstruction (1461–1480)
// ---------------------------------------------------------------------------
export function calibrateCamera({ focalLengthPx = null, imageWidth = 1280, imageHeight = 720, fovDeg = 60 } = {}) {
  const f = focalLengthPx ?? (imageWidth / 2) / Math.tan((fovDeg * Math.PI / 180) / 2);
  return { focalLengthPx: +f.toFixed(1), principalPoint: [imageWidth / 2, imageHeight / 2],
    imageWidth, imageHeight, fovDeg, note: 'f ước tính từ FOV khi không có calibration thật.' };
}
export function reconstruct3D(keypoints2D, { heightM = 1.7, camera = null, imageWidth = 1280, imageHeight = 720 } = {}) {
  // keypoints2D: {bone: [x01, y01]} hoặc [{x,y}]. Scale bằng chiều cao ước
  // tính: khoảng hip->head trong ảnh ~ 0.5*height. Sai số tỉ lệ ghi rõ.
  const pts = {};
  const entries = Array.isArray(keypoints2D)
    ? keypoints2D.map((p, i) => [MEDIAPIPE_LANDMARKS[i] ?? `lm${i}`, p])
    : Object.entries(keypoints2D);
  for (const [name, p] of entries) {
    const x = Array.isArray(p) ? p[0] : p.x;
    const y = Array.isArray(p) ? p[1] : p.y;
    if (!isNum(x) || !isNum(y)) continue;
    pts[name] = [x, y];
  }
  const hipY = pts.left_hip && pts.right_hip ? (pts.left_hip[1] + pts.right_hip[1]) / 2 : null;
  const headY = pts.nose ? pts.nose[1] : null;
  let scaleMperPx = null;
  if (hipY != null && headY != null && Math.abs(hipY - headY) > 1e-6) {
    // hip->head ≈ 0.5 * heightM (tỉ lệ người chuẩn, xem CONTRACT proportions).
    scaleMperPx = (0.5 * heightM) / (Math.abs(hipY - headY) * imageHeight);
  }
  const joints3D = {};
  for (const [name, [x, y]] of Object.entries(pts)) {
    const px = x * imageWidth, py = y * imageHeight;
    const z = 0; // không có depth thật — z = 0, ghi rõ.
    joints3D[name] = scaleMperPx == null ? [px, py, z] : [(px - imageWidth / 2) * scaleMperPx, (imageHeight / 2 - py) * scaleMperPx, z];
  }
  return { joints3D, scaleMperPx: scaleMperPx == null ? null : +scaleMperPx.toFixed(5),
    heightAssumedM: heightM, depthNote: 'z = 0 cho mọi khớp — không có depth thật từ 1 camera 2D; cần 2 camera hoặc model depth mới có z thật.',
    camera: camera ?? calibrateCamera({ imageWidth, imageHeight }) };
}
export function detectFloorPlane(joints3D, { footKeys = ['left_ankle', 'right_ankle', 'left_heel', 'right_heel'] } = {}) {
  const ys = footKeys.map((k) => joints3D[k]?.[1]).filter(isNum);
  if (!ys.length) return { available: false, reason: 'Không có khớp chân để xác định mặt đất.' };
  const y = Math.min(...ys);
  return { available: true, groundY: +y.toFixed(4), normal: [0, 1, 0], method: 'min ankle/heel y' };
}
export function groundContactFromJoints(joints3D, { groundY = 0, eps = 0.05 } = {}) {
  const out = {};
  for (const foot of ['left_ankle', 'right_ankle']) {
    const y = joints3D[foot]?.[1];
    out[foot] = y == null ? null : y <= groundY + eps;
  }
  return out;
}
export function motionTrajectory(frames, { bone = 'hips' } = {}) {
  const pts = frames.map((f) => f.joints?.[bone]).filter(Boolean);
  let length = 0;
  for (let i = 1; i < pts.length; i++) length += Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k]));
  return { bone, points: pts.length, pathLengthM: +length.toFixed(4),
    start: pts[0] ?? null, end: pts[pts.length - 1] ?? null };
}
export function smoothMocapFrames(frames, { window = 3 } = {}) {
  const half = Math.floor(window / 2);
  return frames.map((f, i) => {
    const slice = frames.slice(Math.max(0, i - half), Math.min(frames.length, i + half + 1));
    const joints = {};
    for (const bone of Object.keys(f.joints ?? {})) {
      const vs = slice.map((s) => s.joints?.[bone]).filter(Boolean);
      if (vs.length) joints[bone] = vs[0].map((_, k) => vs.reduce((s, v) => s + v[k], 0) / vs.length);
      else joints[bone] = f.joints[bone];
    }
    return { time: f.time, joints };
  });
}
export function removeJitter(frames, { threshold = 0.005 } = {}) {
  // Bỏ dao động nhỏ hơn ngưỡng (giữ nguyên giá trị frame trước).
  const out = frames.map((f) => ({ time: f.time, joints: { ...f.joints } }));
  let removed = 0;
  for (let i = 1; i < out.length; i++) {
    for (const bone of Object.keys(out[i].joints ?? {})) {
      const a = out[i - 1].joints[bone], b = out[i].joints[bone];
      if (!a || !b) continue;
      const d = Math.hypot(...a.map((v, k) => v - b[k]));
      if (d < threshold) { out[i].joints[bone] = [...a]; removed += 1; }
    }
  }
  return { frames: out, removedJitterJoints: removed };
}
export function filterPose(frames, fn) {
  return frames.map((f) => ({ time: f.time, joints: Object.fromEntries(Object.entries(f.joints ?? {}).map(([b, v]) => [b, fn(v, b, f.time)])) }));
}
export function correctJoints(frames, corrections) {
  // corrections: {bone: [dx,dy,dz]} cộng vào mọi frame.
  return frames.map((f) => ({ time: f.time,
    joints: Object.fromEntries(Object.entries(f.joints ?? {}).map(([b, v]) => {
      const c = corrections[b];
      return [b, c ? v.map((x, k) => x + c[k]) : [...v]];
    })) }));
}
export function lockFoot(frames, { foot = 'left_ankle', groundY = 0 } = {}) {
  // Khoá chân: khi y <= groundY + eps thì giữ nguyên x/z frame trước.
  const out = frames.map((f) => ({ time: f.time, joints: { ...f.joints } }));
  let locked = 0;
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1].joints[foot], cur = out[i].joints[foot];
    if (!prev || !cur) continue;
    if (cur[1] <= groundY + 0.05) { out[i].joints[foot] = [prev[0], groundY, prev[2]]; locked += 1; }
  }
  return { frames: out, lockedFrames: locked };
}
export function lockHand(frames, { hand = 'left_wrist' } = {}) {
  const out = frames.map((f) => ({ time: f.time, joints: { ...f.joints } }));
  let locked = 0;
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1].joints[hand], cur = out[i].joints[hand];
    if (!prev || !cur) continue;
    const step = Math.hypot(cur[0] - prev[0], cur[2] - prev[2]);
    if (step < 0.002) { out[i].joints[hand] = [...prev]; locked += 1; }
  }
  return { frames: out, lockedFrames: locked };
}
export function recoverRootMotion(frames, { bone = 'hips' } = {}) {
  const positions = frames.map((f) => f.joints?.[bone]).filter(Boolean);
  if (positions.length < 2) return { available: false, reason: 'Không đủ frame có hips.' };
  const start = positions[0], end = positions[positions.length - 1];
  return { available: true, bone, displacement: end.map((v, k) => +(v - start[k]).toFixed(4)),
    path: positions };
}
export function interpolateMissingFrames(frames, fps = 30) {
  // Điền frame thiếu theo thời gian (nội suy tuyến tính giữa 2 frame kề).
  if (frames.length < 2) return { frames, filled: 0 };
  const out = [frames[0]];
  let filled = 0;
  for (let i = 1; i < frames.length; i++) {
    const dt = frames[i].time - frames[i - 1].time;
    const steps = Math.max(1, Math.round(dt * fps));
    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const joints = {};
      for (const bone of Object.keys(frames[i].joints ?? {})) {
        const a = frames[i - 1].joints[bone], b = frames[i].joints[bone];
        joints[bone] = a && b ? a.map((v, k) => v + (b[k] - v) * u) : (b ?? a);
      }
      out.push({ time: +(frames[i - 1].time + (dt * s) / steps).toFixed(4), joints });
      filled += 1;
    }
    out.push(frames[i]);
  }
  return { frames: out, filled };
}
export function completeMotion(frames, { extendSeconds = 0, fps = 30 } = {}) {
  // Hoàn thiện: ngoại suy tuyến tính vận tốc cuối để kéo dài clip.
  if (extendSeconds <= 0 || frames.length < 2) return { frames, extended: 0 };
  const out = [...frames];
  const last = frames[frames.length - 1], prev = frames[frames.length - 2];
  const dt = last.time - prev.time || 1 / fps;
  const steps = Math.round(extendSeconds / dt);
  for (let s = 1; s <= steps; s++) {
    const joints = {};
    for (const bone of Object.keys(last.joints ?? {})) {
      const a = prev.joints[bone], b = last.joints[bone];
      joints[bone] = a && b ? b.map((v, k) => v + (b[k] - a[k]) * s) : [...b];
    }
    out.push({ time: +(last.time + dt * s).toFixed(4), joints });
  }
  return { frames: out, extended: steps };
}
export function predictMotion(frames, { horizonSeconds = 0.5, fps = 30 } = {}) {
  // Dự đoán = completeMotion với chú thích rõ là ngoại suy, không phải model.
  const r = completeMotion(frames, { extendSeconds: horizonSeconds, fps });
  return { ...r, method: 'linear-extrapolation', note: 'Dự đoán bằng ngoại suy vận tốc — heuristic, không phải model AI.' };
}
export function segmentMotion(frames, { minSegmentSeconds = 0.5, fps = 30 } = {}) {
  // Cắt đoạn theo vận tốc hips: đứng yên (< 0.02 m/s) vs di chuyển.
  const segments = [];
  let cur = null;
  for (let i = 0; i < frames.length; i++) {
    const v = i === 0 ? 0 : (() => {
      const a = frames[i - 1].joints?.hips, b = frames[i].joints?.hips;
      if (!a || !b) return 0;
      const dt = frames[i].time - frames[i - 1].time || 1 / fps;
      return Math.hypot(...a.map((x, k) => b[k] - x)) / dt;
    })();
    const moving = v > 0.02;
    if (!cur || cur.moving !== moving) {
      if (cur) segments.push(cur);
      cur = { start: frames[i].time, end: frames[i].time, moving, frames: 1 };
    } else { cur.end = frames[i].time; cur.frames += 1; }
  }
  if (cur) segments.push(cur);
  return segments.filter((s) => s.end - s.start >= minSegmentSeconds || s.frames >= 2);
}
export function classifyMotion(frames, { fps = 30 } = {}) {
  // Phân loại theo luật (không phải model): tốc độ hips + biên độ tay/chân.
  const traj = motionTrajectory(frames, { bone: 'hips' });
  const duration = frames.length > 1 ? frames[frames.length - 1].time - frames[0].time : 0;
  const speed = duration > 0 ? traj.pathLengthM / duration : 0;
  let handAmp = 0;
  for (const hand of ['left_wrist', 'right_wrist']) {
    const t = motionTrajectory(frames, { bone: hand });
    handAmp = Math.max(handAmp, t.pathLengthM);
  }
  let label = 'idle';
  if (speed > 1.5) label = 'run';
  else if (speed > 0.3) label = 'walk';
  else if (handAmp > 0.5) label = 'gesture';
  return { label, speedMps: +speed.toFixed(3), handTravelM: +handAmp.toFixed(3),
    method: 'rule-based', note: 'Phân loại theo luật tốc độ/biên độ — không phải model AI.' };
}
export function retargetMocapFrames(frames, mapping, deps = {}) {
  // Đổi tên khớp theo mapping {src:dst}; retarget clip thuần qua module 19
  // khi caller truyền deps.retargetClip + clip đã build.
  const out = frames.map((f) => ({ time: f.time,
    joints: Object.fromEntries(Object.entries(f.joints ?? {}).filter(([b]) => mapping[b]).map(([b, v]) => [mapping[b], [...v]])) }));
  return { frames: out, mappedJoints: Object.keys(mapping).length,
    clipNote: deps.retargetClip ? 'Có thể retarget clip thuần bằng deps.retargetClip (module 19).' : 'Chưa có deps.retargetClip — chỉ đổi tên khớp.' };
}

// ---------------------------------------------------------------------------
// 4. Text-to-animation bằng PROCEDURAL (1481, 1486–1500)
// Bảng từ khoá Việt + Anh -> clip procedural có sẵn (13–17) + tham số.
// ---------------------------------------------------------------------------
export const PROMPT_CLIP_TABLE = Object.freeze([
  { clip: 'Attack', keywords: ['đấm', 'đánh', 'tấn công', 'attack', 'punch', 'strike', 'hit', 'chém', 'slash', 'đâm', 'thrust', 'stab'], params: { weapon: false } },
  { clip: 'Attack', keywords: ['kiếm', 'sword', 'đao', 'gươm', 'vũ khí', 'weapon'], params: { weapon: true } },
  { clip: 'Slash', keywords: ['chém', 'slash', 'cắt', 'cut'], params: { weapon: true } },
  { clip: 'Thrust', keywords: ['đâm', 'thrust', 'stab', 'xuyên'], params: { weapon: true } },
  { clip: 'Run', keywords: ['chạy', 'run', 'chạy nhanh', 'sprint', 'chạy bộ'], params: { speed: 1.5 } },
  { clip: 'Walk', keywords: ['đi', 'walk', 'đi bộ', 'bước'], params: { speed: 1 } },
  { clip: 'Jump', keywords: ['nhảy', 'jump', 'bật', 'leap'], params: {} },
  { clip: 'Idle', keywords: ['đứng', 'idle', 'đứng yên', 'nghỉ', 'stand', 'thở'], params: {} },
  { clip: 'Death', keywords: ['chết', 'death', 'ngã', 'die', 'gục', 'fall'], params: {} },
  { clip: 'Hurt', keywords: ['đau', 'hurt', 'bị thương', 'trúng đòn', 'injured'], params: {} },
  { clip: 'Jump', keywords: ['né', 'dodge', 'tránh', 'lách'], params: {} },
  { clip: 'Slam', keywords: ['đập', 'slam', 'nện', 'smash', 'quái'], params: {} },
  { clip: 'Roar', keywords: ['gầm', 'roar', 'hét', 'shout'], params: {} },
  { clip: 'Gallop', keywords: ['phi', 'gallop', 'chạy ngựa', 'horse'], params: {} },
  { clip: 'Waddle', keywords: ['lạch bạch', 'waddle', 'chibi'], params: {} },
  { clip: 'TailSwipe', keywords: ['quét đuôi', 'tail', 'đuôi'], params: {} },
  { clip: 'Dance', keywords: ['nhảy múa', 'múa', 'dance', 'nhảy nhót'], params: {} },
]);
export function analyzePrompt(prompt) {
  const text = String(prompt ?? '').toLowerCase();
  const words = text.split(/[^a-zà-ỹ0-9]+/i).filter(Boolean);
  let best = null, bestScore = 0;
  const matched = [];
  for (const row of PROMPT_CLIP_TABLE) {
    let score = 0;
    for (const kw of row.keywords) {
      if (text.includes(kw)) { score += kw.length; matched.push(kw); }
    }
    if (score > bestScore) { bestScore = score; best = row; }
  }
  const unmatched = words.filter((w) => !PROMPT_CLIP_TABLE.some((r) => r.keywords.some((k) => k.includes(w) || w.includes(k))));
  if (!best) {
    return { clip: 'Idle', confidence: 0, matchedKeywords: [], unmatchedKeywords: unmatched,
      params: {}, procedural: true, note: 'Không khớp từ khoá nào — mặc định Idle procedural.' };
  }
  const confidence = clamp(bestScore / Math.max(4, text.length * 0.5), 0.05, 0.95);
  return { clip: best.clip, confidence: +confidence.toFixed(2), matchedKeywords: [...new Set(matched)],
    unmatchedKeywords: unmatched, params: { ...best.params }, procedural: true,
    note: 'Chọn clip PROCEDURAL theo từ khoá — không phải model AI.' };
}
export function promptToPose(prompt) { return { ...analyzePrompt(prompt), kind: 'pose' }; }
export function promptToAction(prompt) { return { ...analyzePrompt(prompt), kind: 'action' }; }
export function promptToGesture(prompt) { return { ...analyzePrompt(prompt), kind: 'gesture' }; }
export function promptToMartialArts(prompt) { return { ...analyzePrompt(prompt), kind: 'martial-arts' }; }
export function promptToFighting(prompt) { return { ...analyzePrompt(prompt), kind: 'fighting' }; }
export function promptToDancing(prompt) { return { ...analyzePrompt(prompt), kind: 'dancing' }; }
export function promptToRunning(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Run', kind: 'running' }; }
export function promptToWalking(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Walk', kind: 'walking' }; }
export function promptToJumping(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Jump', kind: 'jumping' }; }
export function promptToWeaponAttack(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Attack', params: { ...r.params, weapon: true }, kind: 'weapon-attack' }; }
export function promptToSwordCombo(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Slash', params: { ...r.params, weapon: true, combo: true }, kind: 'sword-combo' }; }
export function promptToIdle(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Idle', kind: 'idle' }; }
export function promptToDeath(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Death', kind: 'death' }; }
export function promptToDodge(prompt) { const r = analyzePrompt(prompt); return { ...r, clip: 'Jump', params: { ...r.params, dodge: true }, kind: 'dodge' }; }
export function promptToCustom(prompt) { return { ...analyzePrompt(prompt), kind: 'custom' }; }
export function textToAnimation(prompt, { clipBuilders = null } = {}) {
  // Trả lựa chọn procedural; nếu caller đưa clipBuilders {Idle: fn...} thì
  // build clip thật, nếu không chỉ trả lựa chọn + tham số.
  const choice = analyzePrompt(prompt);
  if (!clipBuilders || typeof clipBuilders[choice.clip] !== 'function') {
    return { ...choice, built: false, reason: 'Chưa build clip — cần clipBuilders (module 13–17) qua tham số.' };
  }
  return { ...choice, built: true, clip: null, note: 'Caller build clip bằng clipBuilders[choice.clip](profile).' };
}
// Model AI thật — ❌ không có trong RIGA 2.1.
export function textToAnimationByModel() {
  return { available: false, reason: 'Text-to-animation bằng model AI cần backend/model + key — không có trong RIGA 2.1.' };
}
export function videoToAnimation() {
  return { available: false, reason: 'Video-to-motion bằng model cần backend/model — không có trong RIGA 2.1. Chỉ có khung MediaPipe + reconstruct 2D->3D.' };
}
export function imageToAnimation() {
  return { available: false, reason: 'Image-to-animation bằng model cần backend/model — không có trong RIGA 2.1.' };
}
export function poseToAnimationByModel() {
  return { available: false, reason: 'Pose-to-animation bằng model cần backend/model — không có trong RIGA 2.1. Chỉ có map landmark -> rig dữ liệu.' };
}
export function motionToMotion() {
  return { available: false, reason: 'Motion-to-motion (style transfer) cần model — không có trong RIGA 2.1.' };
}
export function mocapStatus() {
  return { mediaPipe: isMediaPipeAvailable(), videoDecodeInNode: false,
    textToProcedural: true, modelBased: false,
    note: 'MediaPipe chạy ở trình duyệt khi CDN nạp được; node chỉ test được map + toán 2D->3D.' };
}
