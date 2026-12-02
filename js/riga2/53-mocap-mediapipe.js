// 53-mocap-mediapipe.js — RIGA 2.2 (nhóm C)
// Mocap THẬT trên web bằng MediaPipe PoseLandmarker (tasks-vision) chạy
// LOCAL trên máy người dùng qua CDN — KHÔNG phải model AI riêng của RIGA,
// không backend, không API key, không gửi video đi đâu.
// ES module thuần: không DOM ở top-level, không import three, không eval,
// không side-effect khi import. Mọi hàm node-safe: phần cần trình duyệt
// (video/<video>, dynamic import CDN) trả {available:false, reason} rõ ràng.
//
// Luồng thật ở trình duyệt:
//   importVideoFile (metadata mp4/webm) -> loadPoseLandmarker() (dynamic
//   import CDN, timeout) -> createVideoMocapSession({video, landmarker})
//   -> từng frame: landmarker.detectForVideo -> analyzeLandmarkConfidence
//   -> landmarksToJoints (mét) -> recoverMissingJoints (nội suy)
//   -> jointFramesToClip (xoay xương, minimal-arc, twist = 0)
//   -> retargetMocapClip (module 19) -> exportMocapClip (JSON).
//
// Giới hạn thật (đọc trước khi dùng):
// - MediaPipe PoseLandmarker chỉ chạy khi trình duyệt nạp được CDN
//   (jsdelivr + storage.googleapis.com cho file .task). CDN bị chặn /
//   offline -> loadPoseLandmarker() trả available:false, KHÔNG giả vờ.
// - PoseLandmarker mặc định 1 người; nhiều người cần model khác.
// - z của landmark là độ sâu tương đối (gốc ở hông), KHÔNG phải depth đo
//   thật; scale mét ước tính từ khoảng hông->mũi ≈ 0.42 × chiều cao.
// - Xoay xương tính bằng minimal-arc từ hướng đoạn xương T-pose sang
//   hướng đo được: twist (xoay dọc trục xương) = 0 theo định nghĩa —
//   cổ tay/cổ chân xoay dọc trục KHÔNG đo được bằng cách này.
// - Tay/chân chỉ có khi landmark đủ tin cậy; khớp thiếu quá maxGap frame
//   thì để null và ghi vào unrecoverable, không bịa vị trí.
// - Tay/mat RIENG: 33 diem pose chi co co tay + 3 dau ngon (pinky/index/
//   thumb) + mui/mat/mom — KHONG du de track ngon/mat that. 2.3 them
//   HandLandmarker (21 diem/ban tay, co khop ngon — trackHandPose) va
//   FaceLandmarker (478 diem + 52 blendshape) that, cung bundle tasks-vision.
// - SUA 2.3: PoseLandmarker tra presence = 0 cho ca 33 landmark nen
//   landmarkConfidence() cu average (visibility+presence)/2 lam mean
//   confidence giam mot nua (0,951 -> 0,476) va pha recoverMissingJoints.
//   Nay chi average khi presence > 0; presence = 0 thi dung visibility.

import { retargetClip } from './19-retarget.js';

export const POSE_LANDMARKER_CDN = Object.freeze({
  // tasks-vision bundle (ESM) + wasm — nạp bằng dynamic import ở trình duyệt.
  visionBundle: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  wasm: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  // Model pose_landmarker_lite (.task) do Google host — chạy local sau khi tải.
  modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
});
// Model tay (21 landmark/ngon tay co khop) + mat (478 landmark + 52 blendshape),
// cung bundle tasks-vision 0.10.14, cung host storage.googleapis.com.
export const HAND_LANDMARKER_CDN = Object.freeze({
  modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
});
export const FACE_LANDMARKER_CDN = Object.freeze({
  modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
});
export const VIDEO_FORMATS = Object.freeze(['mp4', 'webm']);
export const SOURCE = 'mediapipe-poselandmarker-local';

// 33 landmark MediaPipe Pose, đúng thứ tự chuẩn của MediaPipe.
export const POSE_LANDMARKS = Object.freeze([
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
function hasBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}
function frameToTimecode(frame, fps) {
  const total = Math.floor(frame / fps);
  const f = frame % fps;
  const s = total % 60, m = Math.floor(total / 60) % 60, h = Math.floor(total / 3600);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

// --- Toán 3x3 (phục vụ jointFramesToClip) ----------------------------------
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function matTranspose(A) {
  return [[A[0][0], A[1][0], A[2][0]], [A[0][1], A[1][1], A[2][1]], [A[0][2], A[1][2], A[2][2]]];
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
// Ma trận xoay minimal-arc: quay vector đơn vị a sang b (twist = 0).
// a == b -> đơn vị; a == -b -> quay 180° quanh 1 trục vuông góc bất kỳ.
function rotationFromUnitVectors(a, b) {
  const v = cross(a, b);
  const c = clamp(dot(a, b), -1, 1);
  if (c > 1 - 1e-9) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  if (c < -1 + 1e-9) {
    const axis = Math.abs(a[0]) < 0.9 ? norm(cross(a, [1, 0, 0])) : norm(cross(a, [0, 1, 0]));
    const [x, y, z] = axis;
    return [
      [2 * x * x - 1, 2 * x * y, 2 * x * z],
      [2 * x * y, 2 * y * y - 1, 2 * y * z],
      [2 * x * z, 2 * y * z, 2 * z * z - 1],
    ];
  }
  const [x, y, z] = v;
  const s = 1 / (1 + c);
  return [
    [1 - s * (y * y + z * z), s * x * y - z, s * x * z + y],
    [s * x * y + z, 1 - s * (x * x + z * z), s * y * z - x],
    [s * x * z - y, s * y * z + x, 1 - s * (x * x + y * y)],
  ];
}
// R = Rx * Ry * Rz (khớp eulerMatXYZ của module 13) -> Euler XYZ (độ).
function matToEulerXYZDeg(R) {
  const sy = clamp(R[0][2], -1, 1);
  const y = Math.asin(sy);
  let x, z;
  if (Math.abs(Math.cos(y)) > 1e-6) {
    x = Math.atan2(-R[1][2], R[2][2]);
    z = Math.atan2(-R[0][1], R[0][0]);
  } else {
    x = Math.atan2(R[1][0], R[1][1]);
    z = 0;
  }
  const D = 180 / Math.PI;
  return [x * D, y * D, z * D];
}

// ---------------------------------------------------------------------------
// 1. Video import — metadata + kế hoạch frame (mp4/webm)
// ---------------------------------------------------------------------------
export function parseVideoFile(fileInfo) {
  const name = String(fileInfo?.name ?? '');
  const ext = (name.split('.').pop() ?? '').toLowerCase();
  const supported = VIDEO_FORMATS.includes(ext);
  return {
    name, ext, supported, size: fileInfo?.size ?? null,
    duration: fileInfo?.duration ?? null, fps: fileInfo?.fps ?? null,
    width: fileInfo?.width ?? null, height: fileInfo?.height ?? null,
    decodeNote: supported
      ? 'Decode thật cần trình duyệt (<video> + PoseLandmarker) — node chỉ giữ metadata.'
      : `Định dạng .${ext} không hỗ trợ (chỉ ${VIDEO_FORMATS.join(', ')}).`,
  };
}
export function planFrames(meta, { fps = null, maxFrames = 900 } = {}) {
  const srcFps = fps ?? meta?.fps ?? 30;
  const duration = meta?.duration ?? 0;
  if (!(duration > 0) || !(srcFps > 0)) {
    return { available: false, reason: 'Cần metadata.duration + fps để liệt kê frame.' };
  }
  const count = Math.min(Math.floor(duration * srcFps), maxFrames);
  const frames = Array.from({ length: count }, (_, i) => ({
    index: i, time: +(i / srcFps).toFixed(4), timecode: frameToTimecode(i, srcFps),
  }));
  return { available: true, fps: srcFps, duration, count, truncated: count >= maxFrames, frames,
    note: 'Danh sách frame sẽ trích ở trình duyệt; trích pixel thật cần <video>.' };
}
export function importVideoFile(fileInfo, opts = {}) {
  const meta = parseVideoFile(fileInfo);
  if (!meta.supported) return { available: false, ...meta, reason: meta.decodeNote };
  const plan = planFrames(meta, opts);
  return { available: true, kind: 'video-file', source: SOURCE, ...meta,
    framePlan: plan.available ? plan : null, framePlanError: plan.available ? null : plan.reason,
    note: 'Đã nhận file (metadata + kế hoạch frame). Pose detection chạy ở trình duyệt.' };
}

// ---------------------------------------------------------------------------
// 2. PoseLandmarker — nạp thật ở trình duyệt, node trả available:false
// ---------------------------------------------------------------------------
export function isPoseLandmarkerAvailable() {
  return { available: hasBrowser(),
    reason: hasBrowser() ? null : 'Không có window/document (node) — PoseLandmarker không chạy được.' };
}
export async function loadPoseLandmarker({ timeoutMs = 10000, modelAssetPath = POSE_LANDMARKER_CDN.modelAssetPath, delegate = 'GPU' } = {}) {
  if (!hasBrowser()) {
    return { available: false, source: SOURCE,
      reason: 'PoseLandmarker cần trình duyệt + nạp được CDN — trong node trả available:false.' };
  }
  const timeout = new Promise((resolve) => setTimeout(
    () => resolve({ available: false, source: SOURCE, reason: `Hết thời gian ${timeoutMs} ms chờ CDN MediaPipe (có thể CDN bị chặn/offline).` }),
    timeoutMs));
  const load = (async () => {
    try {
      const vision = await import(POSE_LANDMARKER_CDN.visionBundle);
      const fileset = await vision.FilesetResolver.forVisionTasks(POSE_LANDMARKER_CDN.wasm);
      const landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      return { available: true, source: SOURCE, landmarker, runningMode: 'VIDEO', numPoses: 1, delegate };
    } catch (e) {
      return { available: false, source: SOURCE,
        reason: `Không nạp được MediaPipe PoseLandmarker từ CDN: ${e?.message ?? String(e)}` };
    }
  })();
  return Promise.race([load, timeout]);
}

// ---------------------------------------------------------------------------
// 2b. HandLandmarker (21 landmark/ban tay, co khop ngon) + FaceLandmarker
// (478 landmark + 52 blendshape) — cung bundle tasks-vision, chay local.
// Kiem that tren Chromium headless + video mua quyen (xem docs/flips-2.3):
// tay R/L moi ben 1 ban tay, 21 landmark, handedness score 0,698/0,609;
// mat 1 mat, 478 landmark, 52 blendshape (mouthPucker 0,877 cao nhat).
// Luu y: handedness ca 2 crop deu tra 'Right' tren video nay (co the video
// bi lat guong truoc camera) — khong dung handedness de phan biet trai/phai
// khi chua kiem bang mat; vi tri co tay back-map moi la can cu.
// ---------------------------------------------------------------------------
async function loadVisionTask({ timeoutMs = 10000, modelAssetPath, create }) {
  if (!hasBrowser()) {
    return { available: false, source: SOURCE,
      reason: 'Landmarker cần trình duyệt + nạp được CDN — trong node trả available:false.' };
  }
  const timeout = new Promise((resolve) => setTimeout(
    () => resolve({ available: false, source: SOURCE, reason: `Hết thời gian ${timeoutMs} ms chờ CDN MediaPipe (có thể CDN bị chặn/offline).` }),
    timeoutMs));
  const load = (async () => {
    try {
      const vision = await import(POSE_LANDMARKER_CDN.visionBundle);
      const fileset = await vision.FilesetResolver.forVisionTasks(POSE_LANDMARKER_CDN.wasm);
      const landmarker = await create(vision, fileset, modelAssetPath);
      return { available: true, source: SOURCE, landmarker };
    } catch (e) {
      return { available: false, source: SOURCE,
        reason: `Không nạp được MediaPipe Landmarker từ CDN: ${e?.message ?? String(e)}` };
    }
  })();
  return Promise.race([load, timeout]);
}
/**
 * loadHandLandmarker({timeoutMs, modelAssetPath, delegate, numHands})
 * Tay: 21 landmark/ban tay (0 wrist, 1-4 thumb, 5-8 index, 9-12 middle,
 * 13-16 ring, 17-20 pinky). Tra {available, landmarker} (browser) hoac
 * {available:false, reason} (node/CDN chan).
 */
export async function loadHandLandmarker({ timeoutMs = 10000, modelAssetPath = HAND_LANDMARKER_CDN.modelAssetPath, delegate = 'GPU', numHands = 2 } = {}) {
  const r = await loadVisionTask({ timeoutMs, modelAssetPath,
    create: (vision, fileset, path) => vision.HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: path, delegate },
      runningMode: 'IMAGE', numHands,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    }),
  });
  return r.available ? { ...r, runningMode: 'IMAGE', numHands, delegate, model: 'HandLandmarker' } : r;
}
/**
 * loadFaceLandmarker({timeoutMs, modelAssetPath, delegate, numFaces,
 * outputFaceBlendshapes}) — mat: 478 landmark + 52 blendshape (khi bat
 * outputFaceBlendshapes). Tra {available, landmarker} hoac {available:false}.
 */
export async function loadFaceLandmarker({ timeoutMs = 10000, modelAssetPath = FACE_LANDMARKER_CDN.modelAssetPath, delegate = 'GPU', numFaces = 1, outputFaceBlendshapes = true } = {}) {
  const r = await loadVisionTask({ timeoutMs, modelAssetPath,
    create: (vision, fileset, path) => vision.FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: path, delegate },
      runningMode: 'IMAGE', numFaces, outputFaceBlendshapes,
      minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    }),
  });
  return r.available ? { ...r, runningMode: 'IMAGE', numFaces, outputFaceBlendshapes, delegate, model: 'FaceLandmarker' } : r;
}

// ---------------------------------------------------------------------------
// 3. Confidence từng khớp + landmark -> khớp (mét)
// ---------------------------------------------------------------------------
function landmarkConfidence(lm) {
  if (!lm) return 0;
  const v = isNum(lm.visibility) ? lm.visibility : null;
  const p = isNum(lm.presence) ? lm.presence : null;
  // SUA 2.3 (bug do that tren video that): PoseLandmarker tra presence = 0
  // cho CA 33 landmark (presence khong duoc dien cho pose — chi co
  // visibility moi co y nghia). Averaging cu (v+p)/2 ha mean confidence
  // xuong mot nua (0,951 -> 0,476) va lam recoverMissingJoints coi 28/33
  // khop la "thieu" (recovered 0, unrecoverable 19). Quy tac moi: chi
  // average khi presence that su duoc dien (> 0); presence = 0/absent thi
  // dung visibility. Test that: video mua quyen 20/20 frame, meanVis 0,951.
  if (v != null && p != null && p > 0) return (v + p) / 2;
  return v ?? p ?? 0;
}
// landmarks: 33 {x,y,z,visibility?,presence?} theo thứ tự POSE_LANDMARKS.
export function analyzeLandmarkConfidence(landmarks) {
  if (!Array.isArray(landmarks) || landmarks.length < 33) {
    return { available: false, reason: `Cần đủ 33 landmark, nhận được ${landmarks?.length ?? 0}.` };
  }
  const perJoint = {};
  const lowJoints = [];
  const missingJoints = [];
  let sum = 0;
  for (let i = 0; i < 33; i++) {
    const name = POSE_LANDMARKS[i];
    const c = landmarkConfidence(landmarks[i]);
    perJoint[name] = +c.toFixed(3);
    sum += c;
    if (c < 0.5) lowJoints.push(name);
    if (c <= 0) missingJoints.push(name);
  }
  const mean = sum / 33;
  return { available: true, source: SOURCE, perJoint,
    meanConfidence: +mean.toFixed(3),
    minConfidence: +Math.min(...Object.values(perJoint)).toFixed(3),
    lowJoints, missingJoints, occluded: lowJoints,
    note: 'visibility < 0.5 = che khuất / không tin cậy; = 0 = mất khớp.' };
}
const LM = (landmarks, name) => landmarks[POSE_LANDMARKS.indexOf(name)];
function mid2(a, b) {
  return [(a.x + b.x) / 2, (a.y + b.y) / 2, ((a.z ?? 0) + (b.z ?? 0)) / 2];
}
// landmarks 2D/3D chuẩn hoá (x,y 0..1) -> vị trí khớp theo mét.
// Scale: khoảng hông->mũi trong ảnh ≈ 0.42 × chiều cao (hông 0.53H, mũi ~0.95H).
export function landmarksToJoints(landmarks, { heightM = 1.7, imageWidth = 1280, imageHeight = 720 } = {}) {
  const conf = analyzeLandmarkConfidence(landmarks);
  if (!conf.available) return conf;
  const hip = mid2(LM(landmarks, 'left_hip'), LM(landmarks, 'right_hip'));
  const nose = LM(landmarks, 'nose');
  const distPx = Math.hypot((nose.x - hip[0]) * imageWidth, (nose.y - hip[1]) * imageHeight);
  let scaleMperPx = null;
  if (distPx > 1e-6) scaleMperPx = (0.42 * heightM) / distPx;
  const toM = (p) => {
    const px = p.x * imageWidth, py = p.y * imageHeight;
    if (scaleMperPx == null) return [px, py, 0];
    return [(px - imageWidth / 2) * scaleMperPx,
      (imageHeight / 2 - py) * scaleMperPx,
      (isNum(p.z) ? p.z * imageWidth * scaleMperPx : 0)];
  };
  const P = (name) => toM(LM(landmarks, name));
  const mid = (a, b) => { const A = P(a), B = P(b); return A.map((v, i) => (v + B[i]) / 2); };
  const joints = {
    hips: mid('left_hip', 'right_hip'),
    spine: mid('left_hip', 'right_hip').map((v, i) => (v + mid('left_shoulder', 'right_shoulder')[i]) / 2),
    chest: mid('left_shoulder', 'right_shoulder'),
    neck: mid('left_shoulder', 'right_shoulder').map((v, i) => v * 0.7 + P('nose')[i] * 0.3),
    head: P('nose'),
    nose: P('nose'),
    shoulder_L: P('left_shoulder'), shoulder_R: P('right_shoulder'),
    elbow_L: P('left_elbow'), elbow_R: P('right_elbow'),
    wrist_L: P('left_wrist'), wrist_R: P('right_wrist'),
    hip_L: P('left_hip'), hip_R: P('right_hip'),
    knee_L: P('left_knee'), knee_R: P('right_knee'),
    ankle_L: P('left_ankle'), ankle_R: P('right_ankle'),
    heel_L: P('left_heel'), heel_R: P('right_heel'),
    footIndex_L: P('left_foot_index'), footIndex_R: P('right_foot_index'),
  };
  const confidences = {};
  const jointLm = { hips: 'left_hip', spine: 'left_hip', chest: 'left_shoulder', neck: 'nose',
    head: 'nose', nose: 'nose', shoulder_L: 'left_shoulder', shoulder_R: 'right_shoulder',
    elbow_L: 'left_elbow', elbow_R: 'right_elbow', wrist_L: 'left_wrist', wrist_R: 'right_wrist',
    hip_L: 'left_hip', hip_R: 'right_hip', knee_L: 'left_knee', knee_R: 'right_knee',
    ankle_L: 'left_ankle', ankle_R: 'right_ankle', heel_L: 'left_heel', heel_R: 'right_heel',
    footIndex_L: 'left_foot_index', footIndex_R: 'right_foot_index' };
  for (const [joint, lmName] of Object.entries(jointLm)) {
    confidences[joint] = conf.perJoint[lmName];
  }
  return { available: true, source: SOURCE, joints, confidences,
    meanConfidence: conf.meanConfidence,
    scaleMperPx: scaleMperPx == null ? null : +scaleMperPx.toFixed(6),
    heightAssumedM: heightM,
    depthNote: 'z ước tính từ z tương đối của MediaPipe (gốc ở hông) — không phải depth đo thật.',
    scaleNote: 'Scale mét từ hông->mũi ≈ 0.42 × chiều cao (ước lượng, ghi rõ).' };
}

// ---------------------------------------------------------------------------
// 3b. Hand (21 landmark) + Face (478 landmark) tracking — toan thuan, node-safe
// HandLandmarker tra 21 diem/ban tay (khong co visibility/presence — ban tay
// detect duoc la tin cay, do tin cay nam o handedness.score). FaceLandmarker
// tra 478 diem + 52 blendshape (khi bat outputFaceBlendshapes).
// Chi so mat theo Face Mesh 478 chuan cua MediaPipe (da kiem bang mat tren
// frame that: mui 1 o giua, 2 khoe mieng 61/291 doi xung, 2 mat ngoai 33/263
// doi xung, cam 152 duoi mui): noseTip 1, chin 152, mouth 61/291,
// eyeOuter 33/263, mi tren/duoi trai 159/145, phai 386/374.
// ---------------------------------------------------------------------------
export const HAND_LANDMARK_FINGERS_53 = Object.freeze({
  thumb: [1, 2, 3, 4], index: [5, 6, 7, 8], middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20],
});
export const FACE_KEY_INDICES_53 = Object.freeze({
  noseTip: 1, chin: 152, mouthLeft: 61, mouthRight: 291,
  eyeOuterLeft: 33, eyeOuterRight: 263,
  lidUpperLeft: 159, lidLowerLeft: 145, lidUpperRight: 386, lidLowerRight: 374,
});
function handAngleDeg(a, b, c) {
  const v1 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const v2 = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  const l1 = Math.hypot(...v1), l2 = Math.hypot(...v2);
  if (l1 < 1e-12 || l2 < 1e-12) return NaN;
  return Math.acos(clamp((v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / (l1 * l2), -1, 1)) * 180 / Math.PI;
}
function handDist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
/**
 * analyzeHandLandmarks(handLandmarks, {handedness}={}) — 21 diem [x,y,z]
 * (chuan hoa 0..1) cua 1 ban tay -> goc gap tung ngon (mcp/pip/dip + tong
 * curl, giong phep do cua module 57 mapHandLandmarks), do xoe ngon,
 * vi tri co tay. Tra {available, fingers, spreadDeg, wristPos, ...}.
 * Kiem that: tay R video mua quyen: index curl 27,6°, thumb 81,9°,
 * spread 9,8°; tay L: index 11,9°, thumb 46,5°, spread 8,8°.
 */
export function analyzeHandLandmarks(handLandmarks, { handedness = null } = {}) {
  if (!Array.isArray(handLandmarks) || handLandmarks.length < 21) {
    return { available: false, reason: `Cần đủ 21 landmark tay, nhận được ${handLandmarks?.length ?? 0}.` };
  }
  const pts = handLandmarks.map((p) => {
    if (Array.isArray(p)) return [p[0], p[1], p[2] ?? 0];
    if (p && isNum(p.x) && isNum(p.y)) return [p.x, p.y, isNum(p.z) ? p.z : 0];
    return null;
  });
  if (pts.some((p) => !p || !p.every(isNum))) {
    return { available: false, reason: 'Landmark tay phải là [x,y,z] hoặc {x,y,z} số hữu hạn.' };
  }
  const fingers = {};
  for (const [finger, idx] of Object.entries(HAND_LANDMARK_FINGERS_53)) {
    const [mcp, pip, dip, tip] = idx.map((i) => pts[i]);
    const mcpDeg = +(180 - handAngleDeg(pts[0], mcp, pip)).toFixed(1);
    const pipDeg = +(180 - handAngleDeg(mcp, pip, dip)).toFixed(1);
    const dipDeg = +(180 - handAngleDeg(pip, dip, tip)).toFixed(1);
    fingers[finger] = {
      mcpDeg, pipDeg, dipDeg,
      curlDeg: +Math.min(270, Math.max(0, mcpDeg + pipDeg + dipDeg)).toFixed(1),
      tipPos: [...tip],
    };
  }
  const indexDir = pts[8].map((v, i) => v - pts[5][i]);
  const pinkyDir = pts[20].map((v, i) => v - pts[17][i]);
  const li = Math.hypot(...indexDir), lp = Math.hypot(...pinkyDir);
  const spreadDeg = (li > 1e-12 && lp > 1e-12)
    ? +(Math.acos(clamp((indexDir[0] * pinkyDir[0] + indexDir[1] * pinkyDir[1] + indexDir[2] * pinkyDir[2]) / (li * lp), -1, 1)) * 180 / Math.PI).toFixed(1)
    : 0;
  return {
    available: true, source: SOURCE, model: 'HandLandmarker',
    fingers, spreadDeg, wristPos: [...pts[0]],
    handedness: handedness ? { categoryName: handedness.categoryName ?? null, score: handedness.score ?? null } : null,
    handednessNote: 'HandLandmarker co the tra handedness sai khi video bi lat guong — kiem vi tri co tay truoc khi dung trai/phai.',
    note: 'Chi phan tich landmark DA detect — detection can HandLandmarker that o trinh duyet (loadHandLandmarker).',
  };
}
/**
 * analyzeFaceLandmarks(faceLandmarks) — 478 diem [x,y,z] chuan hoa 0..1
 * -> bbox, mui/cam/khoe mieng, khoang cach 2 mat, do mo mat 2 ben (lid gap),
 * tam mat. Khoang cach o don vi chuan hoa (0..1 cua anh), KHONG phai met.
 * Kiem that: 1 mat, 478 diem, mieng rong 0,0395, mat cach 0,0865 (don vi
 * chuan hoa), 52 blendshape (mouthPucker 0,877 cao nhat).
 */
export function analyzeFaceLandmarks(faceLandmarks) {
  if (!Array.isArray(faceLandmarks) || faceLandmarks.length < 478) {
    return { available: false, reason: `Cần đủ 478 landmark mặt, nhận được ${faceLandmarks?.length ?? 0}.` };
  }
  const pts = faceLandmarks.map((p) => {
    if (Array.isArray(p)) return [p[0], p[1], p[2] ?? 0];
    if (p && isNum(p.x) && isNum(p.y)) return [p.x, p.y, isNum(p.z) ? p.z : 0];
    return null;
  });
  if (pts.some((p) => !p || !p.every(isNum))) {
    return { available: false, reason: 'Landmark mặt phải là [x,y,z] hoặc {x,y,z} số hữu hạn.' };
  }
  const K = FACE_KEY_INDICES_53;
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = xs.reduce((a, b) => a + b, 0) / pts.length;
  const cy = ys.reduce((a, b) => a + b, 0) / pts.length;
  const round4 = (v) => +v.toFixed(4);
  return {
    available: true, source: SOURCE, model: 'FaceLandmarker',
    landmarkCount: pts.length,
    bbox: { minX: round4(Math.min(...xs)), maxX: round4(Math.max(...xs)), minY: round4(Math.min(...ys)), maxY: round4(Math.max(...ys)) },
    centroid: [round4(cx), round4(cy)],
    noseTip: pts[K.noseTip].map(round4),
    chin: pts[K.chin].map(round4),
    mouthLeft: pts[K.mouthLeft].map(round4),
    mouthRight: pts[K.mouthRight].map(round4),
    mouthWidth: round4(handDist(pts[K.mouthLeft], pts[K.mouthRight])),
    eyeDistance: round4(handDist(pts[K.eyeOuterLeft], pts[K.eyeOuterRight])),
    eyeApertureLeft: round4(handDist(pts[K.lidUpperLeft], pts[K.lidLowerLeft])),
    eyeApertureRight: round4(handDist(pts[K.lidUpperRight], pts[K.lidLowerRight])),
    unitNote: 'Khoang cach o don vi chuan hoa 0..1 cua anh (khong phai met); blendshape (52 muc, vd mouthPucker) nam o ket qua FaceLandmarker, khong phai o day.',
  };
}

// ---------------------------------------------------------------------------
// 4. Missing joint recovery — nội suy khớp thiếu giữa 2 frame kề
// frames: [{time, joints:{bone:[x,y,z]|null}, confidences?}]
// Khớp coi là thiếu khi null hoặc confidence < minConfidence.
// ---------------------------------------------------------------------------
export function recoverMissingJoints(frames, { minConfidence = 0.5, maxGap = 5 } = {}) {
  const out = frames.map((f) => ({ time: f.time,
    joints: { ...(f.joints ?? {}) },
    confidences: f.confidences ? { ...f.confidences } : undefined }));
  const isMissing = (f, bone) => {
    const v = f.joints?.[bone];
    if (!v) return true;
    const c = f.confidences?.[bone];
    return isNum(c) && c < minConfidence;
  };
  const bones = new Set(out.flatMap((f) => Object.keys(f.joints ?? {})));
  let recovered = 0;
  const unrecoverable = [];
  for (const bone of bones) {
    let i = 0;
    while (i < out.length) {
      if (!isMissing(out[i], bone)) { i += 1; continue; }
      let j = i;
      while (j < out.length && isMissing(out[j], bone)) j += 1;
      const gap = j - i;
      const prev = i > 0 ? out[i - 1].joints[bone] : null;
      const next = j < out.length ? out[j].joints[bone] : null;
      if (prev && next && gap <= maxGap) {
        for (let k = i; k < j; k++) {
          const u = (k - i + 1) / (gap + 1);
          out[k].joints[bone] = prev.map((v, d) => v + (next[d] - v) * u);
          if (out[k].confidences) out[k].confidences[bone] = 0.5;
          recovered += 1;
        }
      } else {
        unrecoverable.push({ bone, fromFrame: i, toFrame: j - 1, gap,
          reason: !prev && !next ? 'không có frame kề nào có khớp này'
            : gap > maxGap ? `gap ${gap} frame > maxGap ${maxGap}` : 'chỉ có 1 phía kề (đầu/cuối clip)' });
      }
      i = j;
    }
  }
  return { frames: out, recoveredJoints: recovered, unrecoverable,
    note: 'Chỉ nội suy khi có đủ 2 phía kề trong maxGap frame; còn lại để null + ghi rõ.' };
}
export function checkTemporalConsistency(frames, { maxJump = 0.3 } = {}) {
  const jumps = [];
  for (let i = 1; i < frames.length; i++) {
    for (const bone of Object.keys(frames[i].joints ?? {})) {
      const a = frames[i - 1].joints[bone], b = frames[i].joints[bone];
      if (!a || !b) continue;
      const d = Math.hypot(...a.map((v, k) => v - b[k]));
      if (d > maxJump) jumps.push({ frame: i, bone, jumpM: +d.toFixed(3) });
    }
  }
  return { jumps, jumpCount: jumps.length, consistent: jumps.length === 0 };
}

// ---------------------------------------------------------------------------
// 5. Joint frames -> clip xương (xoay local, minimal-arc, twist = 0)
// ---------------------------------------------------------------------------
// Khớp mocap -> xương: [originJoint, distalJoint, T-pose dir của xương].
// T-dir lấy từ profile: hướng offset của xương con kề (vd upperArm_L lấy
// theo lowerArm_L.pos) — riêng shoulder lấy theo chính nó (clavicle).
function tposeDirections(profile) {
  const byName = new Map((profile.bones ?? []).map((b) => [b.name, b]));
  const childOf = new Map();
  for (const b of profile.bones ?? []) {
    if (b.parent && !childOf.has(b.parent)) childOf.set(b.parent, b);
  }
  const dir = {};
  for (const b of profile.bones ?? []) {
    let v = null;
    if (b.name === 'shoulder_L' || b.name === 'shoulder_R') v = b.pos;
    else if (childOf.has(b.name)) v = childOf.get(b.name).pos;
    else if (b.name === 'head') v = [0, 0, 1]; // đầu hướng +Z (mặt)
    else v = b.pos;
    dir[b.name] = norm(v);
  }
  return { dir, byName };
}
const BONE_JOINTS = Object.freeze({
  hips: ['hips', 'chest'],
  spine: ['hips', 'chest'],
  chest: ['chest', 'neck'],
  neck: ['chest', 'neck'],
  head: ['neck', 'nose'],
  shoulder_L: ['chest', 'shoulder_L'],
  shoulder_R: ['chest', 'shoulder_R'],
  upperArm_L: ['shoulder_L', 'elbow_L'],
  upperArm_R: ['shoulder_R', 'elbow_R'],
  lowerArm_L: ['elbow_L', 'wrist_L'],
  lowerArm_R: ['elbow_R', 'wrist_R'],
  upperLeg_L: ['hip_L', 'knee_L'],
  upperLeg_R: ['hip_R', 'knee_R'],
  lowerLeg_L: ['knee_L', 'ankle_L'],
  lowerLeg_R: ['knee_R', 'ankle_R'],
  foot_L: ['ankle_L', 'footIndex_L'],
  foot_R: ['ankle_R', 'footIndex_R'],
});
// hand_L/toe_L: không có khớp xa hơn cổ tay/bàn chân trong 33 landmark -> bỏ.
export function jointFramesToClip(jointFrames, profile, { fps = 30, name = 'MocapClip' } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 2) {
    throw new Error('jointFramesToClip: cần ít nhất 2 joint frame.');
  }
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('jointFramesToClip: cần profile có bones[].');
  }
  // Hips là root bắt buộc: thiếu ở frame nào thì throw (không build clip
  // không root rồi để caller tự phát hiện).
  if (jointFrames.some((f) => !f.joints?.hips)) {
    throw new Error('jointFramesToClip: frame thiếu khớp hips (root bắt buộc).');
  }
  const { dir: tDir, byName } = tposeDirections(profile);
  const order = [...profile.bones]; // parents trước (profile đã sắp theo cây)
  const t0 = jointFrames[0].time;
  // Chuẩn hoá times về 0 (theo schema clip CONTRACT: times bắt đầu 0).
  const times = jointFrames.map((f) => +(f.time - t0).toFixed(4));
  const duration = times[times.length - 1];
  const tracks = {};
  const skippedBones = [];
  const travelM = {};
  const worldByBone = new Map(); // bone -> [R_world từng frame] (con dùng để world->local)
  for (const bone of order) {
    const pair = BONE_JOINTS[bone.name];
    if (!pair) { skippedBones.push({ bone: bone.name, reason: 'không có map khớp mocap' }); continue; }
    const [oKey, dKey] = pair;
    const rots = [];
    let ok = true;
    for (const f of jointFrames) {
      const o = f.joints?.[oKey], d = f.joints?.[dKey];
      if (!o || !d) { ok = false; break; }
      const obs = norm(sub(d, o));
      if (!Number.isFinite(obs[0] + obs[1] + obs[2])) { ok = false; break; }
      rots.push({ world: rotationFromUnitVectors(tDir[bone.name], obs), obs });
    }
    if (!ok) { skippedBones.push({ bone: bone.name, reason: `thiếu khớp ${oKey}/${dKey} ở 1+ frame` }); continue; }
    // World -> local: R_local = R_parentWorld^-1 * R_world (cha đã tính trước).
    const parent = byName.get(bone.name)?.parent;
    const parentWorld = parent ? worldByBone.get(parent) : null;
    const localRots = [];
    const myWorld = [];
    for (let i = 0; i < jointFrames.length; i++) {
      const w = rots[i].world;
      let local = w;
      if (parentWorld) local = matMul(matTranspose(parentWorld[i]), w);
      localRots.push(matToEulerXYZDeg(local));
      myWorld[i] = w;
    }
    worldByBone.set(bone.name, myWorld);
    // travel: quãng đường distal joint đi được so với frame đầu.
    const d0 = jointFrames[0].joints[dKey];
    let max = 0;
    for (const f of jointFrames) {
      const d = Math.hypot(...sub(f.joints[dKey], d0));
      if (d > max) max = d;
    }
    travelM[bone.name] = +max.toFixed(4);
    tracks[bone.name] = { times: [...times],
      rotationsDeg: localRots.map((r) => r.map((v) => +v.toFixed(4))) };
  }
  // Hips positions = vị trí khớp hips theo frame (root motion thật).
  if (tracks.hips) {
    tracks.hips.positions = jointFrames.map((f) => {
      const p = f.joints.hips;
      if (!p) throw new Error('jointFramesToClip: frame thiếu khớp hips.');
      return p.map((v) => +v.toFixed(5));
    });
  }
  if (!Object.keys(tracks).length) {
    throw new Error('jointFramesToClip: không build được track nào (thiếu khớp mocap).');
  }
  return {
    clip: { name, duration: +duration.toFixed(4), fps, procedural: false, mocap: true,
      source: SOURCE, tracks },
    skippedBones, travelM,
    note: 'Xoay minimal-arc từ T-pose (twist = 0); khớp thiếu thì bỏ track + ghi rõ.',
  };
}

// ---------------------------------------------------------------------------
// 6. Retarget qua module 19 + xuất clip
// ---------------------------------------------------------------------------
export function retargetMocapClip(clip, sourceProfile, targetProfile) {
  const out = retargetClip(clip, sourceProfile, targetProfile);
  return { ...out, source: SOURCE, retargetNote: 'Retarget clip thuần qua module 19 (đổi tên track + scale biên độ).' };
}
export function exportMocapClip(clip, { format = 'json' } = {}) {
  if (format === 'json') {
    const text = JSON.stringify(clip, null, 2);
    return { available: true, format: 'json', filename: `${clip?.name ?? 'MocapClip'}.mocap.json`,
      mime: 'application/json', text, byteLength: new TextEncoder().encode(text).length,
      note: 'Xuất JSON clip thuần (tracks rotationsDeg + positions).' };
  }
  if (format === 'glb') {
    return { available: false, format: 'glb',
      reason: 'Xuất GLB cần module 21 + three.js ở trình duyệt — 53 chỉ xuất JSON, caller tự đưa qua 21.' };
  }
  return { available: false, format, reason: `format ${format} không hỗ trợ (chỉ json, glb qua module 21).` };
}

// ---------------------------------------------------------------------------
// 7. Session chạy thật ở trình duyệt (<video> + landmarker đã nạp)
//
// RIGA 2.4 (mục 1958 — mobile): session cũ chỉ có stop()/getFrames() và
// onFrame(n) mỗi 30 frame — trên điện thoại: bấm không thấy phản hồi ngay,
// không có % tiến trình, không hủy được, lỗi chỉ hiện qua onFrame(null,n,e)
// mà caller cũ bỏ qua, video pause thì loop rAF chết im lặng.
// Bản mở rộng (GIỮ nguyên chữ ký + hành vi cũ: onFrame vẫn gọi như trước,
// stop() vẫn trả {frames}, getFrames() vẫn trả mảng frame):
//   - opts mới (tùy chọn): onProgress, onError, onDone, totalFrames, heightM.
//   - onProgress({frame,total,percent,step,label,elapsedMs}) mỗi frame mẫu.
//   - cancel(reason) thật: dừng rAF + pause video + resolve promise, dọn state.
//   - promise: resolve {status:'done'|'cancelled'|'error', frames, error?}
//     khi video chạy hết / bị hủy / lỗi (kể cả lỗi <video>).
//   - getState(): {status, frames, total, percent, step, elapsedMs, error}.
//   - loop rAF sống suốt khi status==='running' (video pause cũng không chết;
//     lúc pause thì progress báo step 'paused' để panel hiện rõ).
// ---------------------------------------------------------------------------
export function createVideoMocapSession({ video, landmarker, onFrame = null, sampleFps = 30, onProgress = null, onError = null, onDone = null, totalFrames = null, heightM = 1.7 } = {}) {
  if (!hasBrowser()) {
    return { available: false, reason: 'Session video mocap cần trình duyệt (video + requestAnimationFrame).' };
  }
  if (!video || typeof video !== 'object' || !landmarker || typeof landmarker.detectForVideo !== 'function') {
    return { available: false, reason: 'Cần {video: <video>, landmarker: kết quả loadPoseLandmarker()}.' };
  }
  const total = totalFrames > 0 ? Math.floor(totalFrames) : null;
  const startedAt = Date.now();
  let status = 'running'; // running | done | cancelled | error
  let error = null;
  let stopped = false;
  let lastVideoTime = -1;
  const jointFrames = [];
  let rafId = 0;
  const minIntervalMs = 1000 / sampleFps;
  let lastSampleMs = 0;
  let lastPausedEmitMs = 0;
  let resolvePromise = null;
  const promise = new Promise((resolve) => { resolvePromise = resolve; });
  const emitProgress = (step = 'detecting') => {
    if (typeof onProgress !== 'function') return;
    const p = sessionProgress(jointFrames.length, total);
    try {
      onProgress({ frame: jointFrames.length, total: p.total, percent: p.percent,
        step, label: p.label, elapsedMs: Date.now() - startedAt });
    } catch { /* callback của caller lỗi thì không làm chết session */ }
  };
  const finish = (nextStatus, err = null) => {
    if (status !== 'running') return { status, frames: jointFrames.length };
    status = nextStatus;
    stopped = true;
    error = err;
    if (rafId) { try { cancelAnimationFrame(rafId); } catch { /* noop */ } rafId = 0; }
    if (typeof video.removeEventListener === 'function') {
      video.removeEventListener('ended', onVideoEnded);
      video.removeEventListener('error', onVideoError);
    }
    const result = { status, frames: jointFrames, error };
    if (nextStatus === 'error') {
      if (typeof onFrame === 'function') { try { onFrame(null, jointFrames.length, err); } catch { /* noop */ } }
      if (typeof onError === 'function') { try { onError(err, jointFrames.length); } catch { /* noop */ } }
    }
    if (nextStatus === 'done' && typeof onDone === 'function') {
      try { onDone(jointFrames); } catch { /* noop */ }
    }
    if (resolvePromise) resolvePromise(result);
    return { status, frames: jointFrames.length };
  };
  const onVideoEnded = () => finish('done');
  const onVideoError = () => {
    const e = video.error;
    finish('error', new Error(e?.message ? `Video lỗi phát lại: ${e.message}` : 'Video lỗi phát lại (video.error) — file có thể hỏng hoặc codec không hỗ trợ.'));
  };
  if (typeof video.addEventListener === 'function') {
    video.addEventListener('ended', onVideoEnded);
    video.addEventListener('error', onVideoError);
  }
  const loop = (nowMs) => {
    if (stopped || status !== 'running') return;
    if (video.ended) { finish('done'); return; }
    if (video.readyState >= 2 && video.currentTime !== lastVideoTime && nowMs - lastSampleMs >= minIntervalMs) {
      lastVideoTime = video.currentTime;
      lastSampleMs = nowMs;
      try {
        const res = landmarker.detectForVideo(video, nowMs);
        const lm = res?.landmarks?.[0];
        if (lm) {
          const mapped = landmarksToJoints(lm, { heightM });
          if (mapped.available) {
            const frame = { time: +video.currentTime.toFixed(4), joints: mapped.joints, confidences: mapped.confidences };
            jointFrames.push(frame);
            if (typeof onFrame === 'function') onFrame(frame, jointFrames.length);
          }
        }
        emitProgress(video.paused ? 'paused' : 'detecting');
      } catch (e) {
        finish('error', e instanceof Error ? e : new Error(String(e)));
        return;
      }
    } else if (video.paused && !video.ended) {
      // Video tạm dừng (vd user bấm pause, điện thoại khóa màn hình):
      // báo 1 lần / 500 ms để panel hiện rõ, không spam callback 60 lần/s.
      if (nowMs - lastPausedEmitMs >= 500) { lastPausedEmitMs = nowMs; emitProgress('paused'); }
    }
    // Giữ loop sống suốt phiên (kể cả video pause) — chỉ dừng khi done/cancel/error.
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
  return { available: true, source: SOURCE,
    stop: () => { // compat cũ: dừng + trả {frames}; nay còn pause video + settle promise.
      const r = finish('cancelled');
      try { video.pause?.(); } catch { /* noop */ }
      return { frames: r.frames };
    },
    cancel: (reason = 'Đã hủy phiên mocap.') => {
      const r = finish('cancelled');
      try { video.pause?.(); } catch { /* noop */ }
      return { status: 'cancelled', frames: r.frames, reason };
    },
    getFrames: () => jointFrames,
    getState: () => {
      const p = sessionProgress(jointFrames.length, total);
      return { status, frames: jointFrames.length, total: p.total, percent: p.percent,
        step: status === 'running' ? (video.paused ? 'paused' : 'detecting') : status,
        elapsedMs: Date.now() - startedAt, error: error ? String(error?.message ?? error) : null };
    },
    promise,
    note: 'Session chạy trên <video> thật; dừng bằng cancel() (hoặc stop() cũ) rồi đưa frames qua buildClipFromFrames() — hoặc dùng runVideoMocapSession() để chạy trọn gói video→clip có tiến trình % + hủy + lỗi rõ.' };
}

// ---------------------------------------------------------------------------
// 8. Mobile session controller (RIGA 2.4, mục 1958) — chạy trọn gói
// video (file quay bằng điện thoại) -> clip, cho panel hiển thị trực tiếp.
// Toàn bộ là hàm thuần / node-safe trừ phần cần <video> + CDN (trả
// available:false rõ ràng trong node). Integrator (Rigapro.html) chỉ cần:
//   const run = await runVideoMocapSession({ file, profile, onStatus });
//   // onStatus(state) -> ghi state.text vào panel (CHỮ, không chỉ toast);
//   // nút Hủy gọi run.cancel(); kết quả: await run.promise.
// Không dùng camera bắt buộc: nguồn duy nhất là file video user chọn.
// ---------------------------------------------------------------------------
export const MOCAP_SESSION_STEPS = Object.freeze({
  validating: 'Đang kiểm tra file video…',
  'loading-model': 'Đang nạp MediaPipe PoseLandmarker (CDN)…',
  'warming-up': 'Đang khởi động model (lần detect đầu có thể lâu trên máy yếu)…',
  'reading-video': 'Đang đọc video…',
  detecting: 'Đang detect pose…',
  paused: 'Video đang tạm dừng — bấm Play trên video để tiếp tục.',
  'building-clip': 'Đang dựng clip từ frame…',
  done: 'Xong.',
  cancelled: 'Đã hủy phiên mocap.',
  error: 'Lỗi.',
});
// Tiến trình thuần: framesDone/totalFrames -> {percent, label}.
// totalFrames null (chưa biết duration) -> percent null, label chỉ đếm frame.
export function sessionProgress(framesDone, totalFrames) {
  const done = Math.max(0, Math.floor(framesDone) || 0);
  const total = totalFrames > 0 ? Math.floor(totalFrames) : null;
  const percent = total ? Math.min(100, Math.round((done / total) * 100)) : null;
  return { done, total, percent,
    label: total
      ? `Đang đọc frame ${done}/${total} (${percent}%)`
      : `Đã đọc ${done} frame`,
  };
}
// Câu chữ panel cho 1 trạng thái session: {step, framesDone, totalFrames,
// fileName, clipName, error, reason} -> chuỗi tiếng Việt hiển thị TRÊN PANEL
// (không chỉ toast — toast biến mất, chữ panel ở lại để user đọc).
export function formatSessionStatus(state = {}) {
  const step = state.step ?? 'detecting';
  const base = MOCAP_SESSION_STEPS[step] ?? step;
  const name = state.fileName ? ` "${state.fileName}"` : '';
  if (step === 'detecting' || step === 'paused') {
    const p = sessionProgress(state.framesDone ?? 0, state.totalFrames ?? null);
    return `${base}${name} — ${p.label}.`;
  }
  if (step === 'done') {
    return `Xong${name}: ${state.framesDone ?? 0} frame bắt được → clip "${state.clipName ?? 'MocapVideo'}" đã thêm vào clip list — chọn để phát, hoặc tải file .mocap.json để lưu.`;
  }
  if (step === 'cancelled') {
    return `Đã hủy phiên mocap${name} sau ${state.framesDone ?? 0} frame — không lưu clip, có thể bấm lại nút Video để chạy phiên mới.`;
  }
  if (step === 'error') {
    return `Lỗi mocap${name}: ${state.error ?? state.reason ?? 'không rõ nguyên nhân'} — thử lại hoặc chọn video khác.`;
  }
  return `${base}${name}`;
}
// Kiểm file video cho mocap trên điện thoại: chỉ .mp4/.webm.
// .mov (iPhone quay ở "Hiệu quả cao") bị từ chối CÓ HƯỚNG DẪN SỬA,
// không im lặng, không để user chờ nạp model rồi mới lỗi.
export function validateVideoFileForMocap(fileInfo) {
  if (!fileInfo || typeof fileInfo !== 'object' || !fileInfo.name) {
    return { available: false, reason: 'Chưa chọn file video — bấm nút Video rồi chọn 1 video .mp4 trong máy.' };
  }
  const meta = parseVideoFile(fileInfo);
  if (!meta.supported) {
    const isMov = meta.ext === 'mov';
    return { available: false, ...meta,
      reason: isMov
        ? 'File .mov không chạy được trên web (iPhone quay ở chế độ "Hiệu quả cao" sẽ ra .mov). Cách sửa: trên iPhone vào Cài đặt → Camera → Định dạng → chọn "Tương thích nhất" rồi quay lại, hoặc chuyển file sang .mp4 rồi chọn lại.'
        : `Định dạng .${meta.ext || '?'} không hỗ trợ — chỉ nhận video .mp4 hoặc .webm. Hãy chọn lại file .mp4.`,
    };
  }
  const warnings = [];
  const sizeMB = meta.size ? meta.size / 1048576 : null;
  if (sizeMB != null && sizeMB > 100) {
    warnings.push(`File lớn (${sizeMB.toFixed(0)} MB) — điện thoại có thể xử lý chậm; nên quay clip ngắn (< 30 s).`);
  }
  if (meta.duration != null && meta.duration > 60) {
    warnings.push(`Video dài (${meta.duration.toFixed(0)} s) — chỉ lấy tối đa 900 frame đầu (~30 s ở 30 fps).`);
  }
  return { available: true, ...meta, warnings,
    note: 'File hợp lệ (.mp4/.webm). Pose detection chạy local trên máy, không gửi video đi đâu.' };
}
// Frame pose -> clip + file JSON xuất được, 1 lần gọi (đường lưu kết quả).
// Trả {available, clip, export, framesUsed, recoveredJoints, ...} hoặc
// {available:false, reason} — KHÔNG throw, để panel hiện lý do.
export function buildClipFromFrames(frames, profile, { name = 'MocapVideo', fps = 30 } = {}) {
  if (!Array.isArray(frames) || frames.length < 2) {
    return { available: false,
      reason: `Cần ít nhất 2 frame pose, nhận được ${frames?.length ?? 0} — video không bắt được pose nào (không thấy người trong video, video quá ngắn, hoặc model chưa nạp xong).` };
  }
  if (!profile || !Array.isArray(profile.bones)) {
    return { available: false, reason: 'Cần profile rig (bones[]) để dựng clip.' };
  }
  const rec = recoverMissingJoints(frames);
  try {
    const { clip, skippedBones, travelM } = jointFramesToClip(rec.frames, profile, { fps, name });
    const exp = exportMocapClip(clip, { format: 'json' });
    return { available: true, clip, export: exp,
      framesCaptured: frames.length, framesUsed: rec.frames.length,
      recoveredJoints: rec.recoveredJoints, unrecoverable: rec.unrecoverable,
      skippedBones, travelM,
      note: 'Clip đã dựng xong — thêm vào clip list để phát, hoặc tải file .mocap.json để lưu.' };
  } catch (e) {
    return { available: false, reason: `Không dựng được clip từ frame: ${e?.message ?? String(e)}` };
  }
}

// Chỉ 1 phiên mocap chạy cùng lúc (chống bấm đúp trên điện thoại).
let activeMocapSession = null;
export function getActiveMocapSession() { return activeMocapSession; }

/**
 * runVideoMocapSession({file, landmarker?, loadLandmarker?, profile, video?,
 *   onStatus?, sampleFps?, heightM?, name?})
 * Chạy trọn gói video->clip cho panel mobile:
 *   1. validate file (thuần — lỗi file trả ngay, kể cả trong node).
 *   2. tạo <video> (muted + playsInline, phát NGAY trong gesture bấm nút
 *      để iOS/Android không chặn autoplay; model nạp song song).
 *   3. nạp PoseLandmarker (qua loadLandmarker đã truyền hoặc loadPoseLandmarker()).
 *   4. session detect từng frame, onStatus báo % + tên bước liên tục.
 *   5. video hết -> buildClipFromFrames -> onStatus done kèm clip + export JSON.
 * Trả {available:true, controller, promise, cancel, getState} — promise
 * resolve {available, status:'done'|'cancelled'|'error', clip?, export?, reason?}.
 * Hủy: controller.cancel() — pause video, revoke object URL, dọn state,
 * promise resolve {status:'cancelled'} (không throw, không treo).
 * Lỗi: mọi lỗi trả về qua onStatus({step:'error'}) + promise (không im lặng,
 * không chỉ toast). File .mov / không phải video / CDN chặn / video hỏng
 * đều có câu chữ riêng.
 */
export async function runVideoMocapSession({ file, landmarker = null, loadLandmarker = null, profile, video = null, onStatus = null, sampleFps = 30, heightM = 1.7, name = 'MocapVideo' } = {}) {
  const emit = (state) => {
    if (typeof onStatus !== 'function') return;
    try { onStatus({ ...state, text: formatSessionStatus(state) }); } catch { /* noop */ }
  };
  // 1. Validate file TRƯỚC mọi thứ (thuần — node cũng kiểm được lỗi file).
  const check = validateVideoFileForMocap(file);
  if (!check.available) {
    const st = { step: 'error', fileName: file?.name ?? null, error: check.reason };
    emit(st);
    return { available: false, reason: check.reason, controller: null };
  }
  if (!hasBrowser()) {
    const reason = 'Session video mocap cần trình duyệt (video + requestAnimationFrame).';
    emit({ step: 'error', fileName: file?.name ?? null, error: reason });
    return { available: false, reason, controller: null };
  }
  if (activeMocapSession) {
    const reason = 'Đang chạy 1 phiên mocap — bấm Hủy trước khi bắt đầu phiên mới.';
    emit({ step: 'error', fileName: file?.name ?? null, error: reason });
    return { available: false, reason, controller: null };
  }
  if (!profile || !Array.isArray(profile.bones)) {
    const reason = 'Cần profile rig (bones[]) để dựng clip — chưa có rig nào được nạp.';
    emit({ step: 'error', fileName: file?.name ?? null, error: reason });
    return { available: false, reason, controller: null };
  }
  const fileName = file.name;
  emit({ step: 'validating', fileName });
  // 2. Tạo <video> + object URL; phát NGAY (giữ gesture bấm nút cho mobile).
  const url = URL.createObjectURL(file);
  const vid = video ?? document.createElement('video');
  vid.src = url; vid.muted = true; vid.playsInline = true; vid.preload = 'auto';
  let settled = false;
  const cleanup = () => {
    try { vid.pause?.(); } catch { /* noop */ }
    try { URL.revokeObjectURL(url); } catch { /* noop */ }
  };
  const fail = (reason) => {
    if (settled) return { available: false, reason, controller: null };
    settled = true;
    cleanup();
    emit({ step: 'error', fileName, error: reason });
    return { available: false, reason, controller: null };
  };
  // Phát ngay; nếu bị chặn thì báo rõ (không chờ model nạp xong mới lỗi).
  let playErr = null;
  try { await vid.play(); } catch (e) { playErr = e; }
  if (playErr) {
    return fail('Video không phát được (trình duyệt chặn autoplay) — thử bấm lại nút Video; nếu vẫn lỗi, mở video trong ứng dụng Photos xem có phát được không.');
  }
  // 3. Nạp model (song song với video đang phát; frame trước khi model xong bị bỏ qua).
  emit({ step: 'loading-model', fileName });
  let lm = landmarker;
  if (!lm) {
    const loader = typeof loadLandmarker === 'function' ? loadLandmarker : loadPoseLandmarker;
    let loaded;
    try { loaded = await loader(); } catch (e) { loaded = { available: false, reason: String(e?.message ?? e) }; }
    if (!loaded?.available) {
      return fail(`Không nạp được PoseLandmarker: ${loaded?.reason ?? 'CDN chặn/offline'} — video mocap cần mạng tới CDN MediaPipe (jsdelivr + storage.googleapis.com).`);
    }
    lm = loaded.landmarker;
  }
  // Video có thể đã chạy hết trong lúc chờ model: quay lại đầu rồi phát lại.
  if (vid.ended) {
    try { vid.currentTime = 0; await vid.play(); } catch {
      return fail('Video đã chạy hết trước khi model nạp xong và không phát lại được — bấm lại nút Video để chạy lại từ đầu.');
    }
  }
  // 3b. Warm-up landmarker TRƯỚC khi session bắt đầu (SỬA 2.4 — probe thật):
  // lần detectForVideo đầu tiên (delegate GPU) có thể tốn vài chục giây trên
  // máy yếu — đo thật trên VM: detect đầu 33,7 s, video chỉ 10 s. Nếu để
  // session chạy ngay, video phát hết trong lúc chờ detect đầu, session chỉ
  // thu được 1 frame. Warm-up khi video đang pause ở frame đầu (bỏ kết quả),
  // rồi mới phát + tạo session; các lần detect sau chỉ ~0,15–2 s.
  emit({ step: 'warming-up', fileName });
  try {
    vid.pause();
    if (vid.currentTime > 0.1) vid.currentTime = 0;
    await new Promise((resolve) => {
      if (vid.readyState >= 2) return resolve();
      const to = setTimeout(resolve, 3000);
      if (typeof vid.addEventListener === 'function') vid.addEventListener('seeked', () => { clearTimeout(to); resolve(); }, { once: true });
      else setTimeout(resolve, 500);
    });
    if (vid.readyState >= 2) {
      try { lm.detectForVideo(vid, performance.now()); } catch { /* warm-up lỗi: session sẽ báo lỗi thật */ }
    }
    await vid.play();
  } catch { /* warm-up thất bại: cứ chạy session như cũ */ }
  // 4. Đợi metadata để biết tổng frame (timeout 10 s, không treo im).
  emit({ step: 'reading-video', fileName });
  const duration = await new Promise((resolve) => {
    if (vid.duration > 0 && Number.isFinite(vid.duration)) return resolve(vid.duration);
    let done = false;
    const to = setTimeout(() => { if (!done) { done = true; resolve(vid.duration > 0 ? vid.duration : null); } }, 10000);
    const onMeta = () => { if (done) return; done = true; clearTimeout(to); resolve(vid.duration); };
    if (typeof vid.addEventListener === 'function') vid.addEventListener('loadedmetadata', onMeta, { once: true });
    else vid.onloadedmetadata = onMeta;
  });
  const totalFrames = duration > 0 ? Math.min(Math.floor(duration * sampleFps), 900) : null;
  if (vid.error) {
    return fail('Video lỗi phát lại — file có thể hỏng hoặc codec không hỗ trợ trên trình duyệt này.');
  }
  // 5. Session detect + build clip khi xong.
  const session = createVideoMocapSession({ video: vid, landmarker: lm, sampleFps, heightM, totalFrames,
    onProgress: (p) => emit({ step: p.step === 'paused' ? 'paused' : 'detecting', fileName, framesDone: p.frame, totalFrames: p.total }),
    onError: (e) => emit({ step: 'error', fileName, error: e?.message ?? String(e) }),
  });
  if (!session?.available) {
    return fail(`Không tạo được session mocap: ${session?.reason ?? 'không rõ nguyên nhân'}`);
  }
  const controller = {
    cancel: (reason = 'Đã hủy phiên mocap.') => {
      const r = session.cancel(reason);
      return { status: 'cancelled', frames: r.frames, reason };
    },
    getState: () => session.getState(),
    promise: null,
  };
  controller.promise = (async () => {
    try {
      const res = await session.promise;
      if (res.status === 'cancelled') {
        emit({ step: 'cancelled', fileName, framesDone: res.frames.length });
        return { available: false, status: 'cancelled', frames: res.frames.length,
          reason: 'Đã hủy phiên mocap — không lưu clip.' };
      }
      if (res.status === 'error') {
        const reason = res.error?.message ?? String(res.error ?? 'lỗi không rõ');
        emit({ step: 'error', fileName, error: reason });
        return { available: false, status: 'error', reason };
      }
      emit({ step: 'building-clip', fileName, framesDone: res.frames.length, totalFrames });
      const built = buildClipFromFrames(res.frames, profile, { name, fps: sampleFps });
      if (!built.available) {
        emit({ step: 'error', fileName, error: built.reason });
        return { available: false, status: 'error', reason: built.reason };
      }
      emit({ step: 'done', fileName, framesDone: res.frames.length, totalFrames, percent: 100,
        clipName: built.clip.name, recoveredJoints: built.recoveredJoints });
      return { available: true, status: 'done', clip: built.clip, export: built.export,
        frames: res.frames.length, framesUsed: built.framesUsed,
        recoveredJoints: built.recoveredJoints, unrecoverable: built.unrecoverable,
        travelM: built.travelM };
    } finally {
      cleanup();
      if (activeMocapSession === controller) activeMocapSession = null;
    }
  })();
  activeMocapSession = controller;
  return { available: true, controller, promise: controller.promise,
    cancel: controller.cancel, getState: controller.getState };
}

export function mocapMediapipeStatus() {
  return { source: SOURCE, model: 'MediaPipe PoseLandmarker (tasks-vision, local, CDN)',
    browser: isPoseLandmarkerAvailable(), videoFormats: [...VIDEO_FORMATS],
    handModel: 'MediaPipe HandLandmarker (21 landmark/ban tay, local, CDN)',
    faceModel: 'MediaPipe FaceLandmarker (478 landmark + 52 blendshape, local, CDN)',
    handFaceLoaders: { loadHandLandmarker: typeof loadHandLandmarker === 'function', loadFaceLandmarker: typeof loadFaceLandmarker === 'function' },
    note: 'PoseLandmarker là thư viện MediaPipe chạy local — không phải model AI riêng của RIGA, không backend/key. Tay/mặt dùng Hand/Face Landmarker riêng (không phải 33 điểm pose).' };
}
