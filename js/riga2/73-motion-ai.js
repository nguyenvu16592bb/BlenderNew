// 73-motion-ai.js — RIGA 2.4 (nhóm E: 1482 / 1483 / 1485)
// Video / Image -> Animation + Motion -> Motion (biến đổi motion thật).
// ES module thuần: không DOM ở top-level, không import three, không fetch,
// không localStorage, không API key, không backend. Mọi hàm node-safe: phần
// cần trình duyệt (MediaPipe CDN, <video>/<img>) trả {available:false, reason}.
//
// 1482 Video to Animation — WRAPPER trên pipeline thật của module 53
// (đã kiểm trình duyệt thật ở 2.3: Pose 20/20 frame, 33/33 landmark,
// mean visibility 0,951 trên video múa quyền 10 s của user):
//   importVideoFile -> loadPoseLandmarker (VIDEO) -> createVideoMocapSession
//   -> recoverMissingJoints -> jointFramesToClip -> exportMocapClip (JSON).
// videoToAnimation() có 2 đường vào:
//   - live: {video, profile} — chạy thật ở trình duyệt, trả controller
//     {stop, finish} (finish() mới build clip, vì session chạy theo rAF).
//   - landmarkFrames: [{time, landmarks}] hoặc [{time, joints, confidences}]
//     — đường thuần (node/probe): frame đã detect sẵn (vd ffmpeg tách frame
//     + PoseLandmarker IMAGE chạy trên Node), build clip + export ngay.
// Cả 2 đường đều dùng đúng hàm của 53, KHÔNG re-implement pipeline.
//
// 1483 Image to Animation — 1 ẢNH tĩnh -> pose thật bằng MediaPipe
// PoseLandmarker (model thật của Google, chạy local qua CDN, KHÔNG phải
// model riêng của RIGA) ở chế độ IMAGE -> landmarksToJoints (53) ->
// giữ pose đó thành clip tĩnh (holdSeconds, mặc định 1 s @ 30 fps) ->
// jointFramesToClip -> export JSON. Loader riêng loadImagePoseLandmarker()
// (53 chỉ có loader VIDEO); nhận override bundle/model để probe dùng bản
// local khi CDN bị chặn. Ảnh không có người / detect 0 pose -> available:false.
//
// 1485 Motion to Motion — PHÂN BIỆT RÕ 2 tầng:
//   (a) BIẾN ĐỔI MOTION THẬT (làm được, đo được): retimeClip (đổi tốc độ),
//       mirrorClip (đổi bên trái/phải, đúng phép phản xạ M·R·M với Euler XYZ:
//       [rx, -ry, -rz] + đổi track _L/_R + đảo x của positions),
//       amplifyClip (scale biên độ quanh frame đầu), phaseShiftClip (dịch pha
//       vòng tròn cho clip lặp), applyMotionStyle (gộp amplitude + speed +
//       phase + crouch thành "style" tham số, đo được tỉ lệ biên độ/thời gian).
//       Đây là biến đổi tham số, KHÔNG phải neural style transfer.
//   (b) NEURAL STYLE TRANSFER (motion content A + style B -> motion mới):
//       motionStyleTransfer() trả {available:false} TRUNG THỰC — đã kiểm:
//       model style transfer chạy được trên web (TF.js/ONNX, Magenta...)
//       đều là IMAGE style transfer; KHÔNG có model motion style transfer
//       nào public chạy được trên trình duyệt (Aberman et al. 2020 chỉ có
//       code PyTorch nghiên cứu, không có model host sẵn). Không bịa model.

import {
  POSE_LANDMARKER_CDN,
  importVideoFile,
  loadPoseLandmarker,
  createVideoMocapSession,
  landmarksToJoints,
  recoverMissingJoints,
  jointFramesToClip,
  exportMocapClip,
  analyzeLandmarkConfidence,
} from './53-mocap-mediapipe.js';
import { travelDistance } from './20-validate-deform.js';

export const SOURCE_73 = 'riga2.4-motion-ai';

function hasBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function cloneClip(clip) { return JSON.parse(JSON.stringify(clip)); }
function round4(v) { return +v.toFixed(4); }

// ---------------------------------------------------------------------------
// Chung: joint frames -> clip + export + đo
// ---------------------------------------------------------------------------
// jointFrames: [{time, joints, confidences?}] (đã qua landmarksToJoints).
// Trả clip mocap + export JSON + số đo. Throw khi không build được track nào
// (jointFramesToClip throw) — caller bắt và trả available:false có lý do.
export function buildClipFromJointFrames(jointFrames, profile, { fps = 30, name = 'MocapClip' } = {}) {
  if (!Array.isArray(jointFrames) || jointFrames.length < 2) {
    return { available: false, reason: `Cần ít nhất 2 joint frame, nhận được ${jointFrames?.length ?? 0}.` };
  }
  const recovered = recoverMissingJoints(jointFrames, { minConfidence: 0.5, maxGap: 5 });
  const built = jointFramesToClip(recovered.frames, profile, { fps, name });
  const exported = exportMocapClip(built.clip, { format: 'json' });
  const meanConf = (() => {
    const cs = recovered.frames.flatMap((f) => Object.values(f.confidences ?? {}).filter(isNum));
    return cs.length ? +(cs.reduce((a, b) => a + b, 0) / cs.length).toFixed(3) : null;
  })();
  return {
    available: true, source: SOURCE_73, clip: built.clip,
    framesUsed: recovered.frames.length,
    bones: Object.keys(built.clip.tracks),
    boneCount: Object.keys(built.clip.tracks).length,
    duration: built.clip.duration, fps: built.clip.fps,
    travelM: built.travelM, skippedBones: built.skippedBones,
    recoveredJoints: recovered.recoveredJoints,
    unrecoverable: recovered.unrecoverable,
    meanConfidence: meanConf,
    export: { format: 'json', byteLength: exported.byteLength ?? null, filename: exported.filename ?? null },
    exportJson: exported.text ?? null,
  };
}

// landmarks: 33 {x,y,z,visibility?,presence?} -> 1 joint frame.
export function landmarkFrameToJoints(landmarks, { time = 0, heightM = 1.7, imageWidth = 1280, imageHeight = 720 } = {}) {
  const mapped = landmarksToJoints(landmarks, { heightM, imageWidth, imageHeight });
  if (!mapped.available) return mapped;
  return { available: true, time, joints: mapped.joints, confidences: mapped.confidences,
    meanConfidence: mapped.meanConfidence, scaleMperPx: mapped.scaleMperPx };
}

// ---------------------------------------------------------------------------
// 1482 — Video to Animation (wrapper trên module 53)
// ---------------------------------------------------------------------------
// input live: {video, landmarker?, profile, sampleFps?, heightM?, name?}
// input thuần: {landmarkFrames, profile, fps?, heightM?, name?,
//               imageWidth?, imageHeight?}
// landmarkFrames[i]: {time, landmarks} | {time, joints, confidences?}
export async function videoToAnimation(input = {}, opts = {}) {
  const profile = input.profile ?? opts.profile;
  if (!profile || !Array.isArray(profile.bones)) {
    return { available: false, reason: 'videoToAnimation: cần profile có bones[].' };
  }
  const name = input.name ?? opts.name ?? 'VideoMocap';
  const fps = input.fps ?? opts.fps ?? 30;
  const heightM = input.heightM ?? opts.heightM ?? 1.7;

  // --- Đường thuần: landmark frames đã detect sẵn -------------------------
  if (Array.isArray(input.landmarkFrames)) {
    const frames = [];
    let detected = 0;
    let confSum = 0;
    for (const lf of input.landmarkFrames) {
      if (lf?.joints) {
        frames.push({ time: lf.time ?? frames.length / fps, joints: lf.joints, confidences: lf.confidences });
        detected += 1;
        const cs = Object.values(lf.confidences ?? {}).filter(isNum);
        if (cs.length) confSum += cs.reduce((a, b) => a + b, 0) / cs.length;
      } else if (Array.isArray(lf?.landmarks)) {
        const m = landmarkFrameToJoints(lf.landmarks, {
          time: lf.time ?? frames.length / fps, heightM,
          imageWidth: lf.imageWidth ?? input.imageWidth ?? 1280,
          imageHeight: lf.imageHeight ?? input.imageHeight ?? 720 });
        if (m.available) {
          frames.push({ time: m.time, joints: m.joints, confidences: m.confidences });
          detected += 1; confSum += m.meanConfidence ?? 0;
        }
      }
    }
    if (frames.length < 2) {
      return { available: false, framesIn: input.landmarkFrames.length, framesDetected: detected,
        reason: `Chỉ detect được ${detected}/${input.landmarkFrames.length} frame có pose — cần ít nhất 2 frame.` };
    }
    const out = buildClipFromJointFrames(frames, profile, { fps, name });
    if (!out.available) return { ...out, framesIn: input.landmarkFrames.length, framesDetected: detected };
    return { ...out, mode: 'landmark-frames', framesIn: input.landmarkFrames.length,
      framesDetected: detected, meanConfidence: +(confSum / detected).toFixed(3),
      pipeline: 'landmarks -> landmarksToJoints(53) -> recoverMissingJoints(53) -> jointFramesToClip(53) -> exportMocapClip(53)' };
  }

  // --- Đường live: <video> + PoseLandmarker ở trình duyệt ------------------
  if (input.video) {
    if (!hasBrowser()) {
      return { available: false, mode: 'live',
        reason: 'Đường live cần trình duyệt (<video> + PoseLandmarker). Trong node dùng landmarkFrames (frame đã detect sẵn).' };
    }
    const meta = importVideoFile({ name: input.videoName ?? 'video.mp4',
      duration: input.duration ?? null, fps: input.fps ?? null });
    let landmarker = input.landmarker ?? null;
    if (!landmarker) {
      const loaded = await loadPoseLandmarker({ timeoutMs: opts.timeoutMs ?? 15000 });
      if (!loaded.available) return { available: false, mode: 'live', reason: loaded.reason };
      landmarker = loaded.landmarker;
    }
    // Warm-up + quay lại đầu TRƯỚC khi tạo session (SỬA 2.4 — probe thật,
    // giống 53 runVideoMocapSession): video có thể đã chạy gần hết trong lúc
    // chờ model, và lần detectForVideo đầu tiên (delegate GPU) có thể tốn
    // vài chục giây trên máy yếu (đo thật trên VM: 33,7 s, video 10 s) —
    // không warm-up thì session chỉ thu được 1 frame. Warm-up khi video đang
    // pause ở frame đầu (bỏ kết quả), rồi mới phát + tạo session.
    try {
      input.video.pause();
      if (input.video.currentTime > 0.1) input.video.currentTime = 0;
      await new Promise((resolve) => {
        if (input.video.readyState >= 2) return resolve();
        const to = setTimeout(resolve, 3000);
        if (typeof input.video.addEventListener === 'function') input.video.addEventListener('seeked', () => { clearTimeout(to); resolve(); }, { once: true });
        else setTimeout(resolve, 500);
      });
      if (input.video.readyState >= 2) {
        try { landmarker.detectForVideo(input.video, performance.now()); } catch { /* warm-up lỗi: session sẽ báo lỗi thật */ }
      }
      await input.video.play();
    } catch { /* warm-up thất bại: cứ tạo session như cũ */ }
    const session = createVideoMocapSession({ video: input.video, landmarker,
      sampleFps: input.sampleFps ?? fps, onFrame: input.onFrame ?? null });
    if (!session.available) return { available: false, mode: 'live', reason: session.reason };
    const finish = () => {
      const stopped = session.stop();
      const frames = session.getFrames();
      if (frames.length < 2) {
        return { available: false, mode: 'live', framesCollected: frames.length,
          reason: `Session chỉ thu được ${frames.length} frame có pose — cần ít nhất 2 (video đã phát hết? người có trong khung hình?)` };
      }
      const out = buildClipFromJointFrames(frames, profile, { fps, name });
      return { ...out, mode: 'live', framesCollected: stopped.frames ?? frames.length, videoMeta: meta,
        pipeline: 'importVideoFile(53) -> loadPoseLandmarker(53) -> createVideoMocapSession(53) -> recoverMissingJoints(53) -> jointFramesToClip(53) -> exportMocapClip(53)' };
    };
    return { available: true, mode: 'live', session,
      stop: session.stop, getFrames: session.getFrames, finish,
      note: 'Session đang chạy theo <video>; gọi finish() sau khi video phát xong để build clip.' };
  }

  return { available: false,
    reason: 'videoToAnimation: cần {video} (live, trình duyệt) hoặc {landmarkFrames} (đường thuần).' };
}

// ---------------------------------------------------------------------------
// 1483 — Image to Animation
// ---------------------------------------------------------------------------
// Loader PoseLandmarker chế độ IMAGE (53 chỉ có loader VIDEO). Dynamic import
// CDN giống 53; opts cho phép override bundle/wasm/model để probe dùng bản
// local khi CDN bị chặn — mặc định vẫn là CDN của 53.
export async function loadImagePoseLandmarker({ timeoutMs = 10000,
  visionBundle = POSE_LANDMARKER_CDN.visionBundle, wasm = POSE_LANDMARKER_CDN.wasm,
  modelAssetPath = POSE_LANDMARKER_CDN.modelAssetPath, delegate = 'GPU' } = {}) {
  if (!hasBrowser()) {
    return { available: false, source: SOURCE_73,
      reason: 'PoseLandmarker IMAGE cần trình duyệt + nạp được CDN — trong node trả available:false.' };
  }
  const timeout = new Promise((resolve) => setTimeout(
    () => resolve({ available: false, source: SOURCE_73,
      reason: `Hết thời gian ${timeoutMs} ms chờ CDN MediaPipe (có thể CDN bị chặn/offline).` }), timeoutMs));
  const load = (async () => {
    try {
      const vision = await import(visionBundle);
      const fileset = await vision.FilesetResolver.forVisionTasks(wasm);
      const landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'IMAGE', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      return { available: true, source: SOURCE_73, landmarker, runningMode: 'IMAGE', numPoses: 1, delegate };
    } catch (e) {
      return { available: false, source: SOURCE_73,
        reason: `Không nạp được MediaPipe PoseLandmarker (IMAGE) từ CDN: ${e?.message ?? String(e)}` };
    }
  })();
  return Promise.race([load, timeout]);
}

// input thuần: {landmarks, profile, holdSeconds?, fps?, heightM?, imageWidth?, imageHeight?, name?}
// input trình duyệt: {image, landmarker?, profile, ...} — image là <img>/<canvas>/ImageData.
export async function imageToAnimation(input = {}, opts = {}) {
  const profile = input.profile ?? opts.profile;
  if (!profile || !Array.isArray(profile.bones)) {
    return { available: false, reason: 'imageToAnimation: cần profile có bones[].' };
  }
  const name = input.name ?? opts.name ?? 'ImagePose';
  const fps = input.fps ?? opts.fps ?? 30;
  const holdSeconds = input.holdSeconds ?? opts.holdSeconds ?? 1;
  const heightM = input.heightM ?? opts.heightM ?? 1.7;
  const imageWidth = input.imageWidth ?? opts.imageWidth ?? 1280;
  const imageHeight = input.imageHeight ?? opts.imageHeight ?? 720;

  let landmarks = input.landmarks ?? null;
  let detectedBy = 'caller';
  if (!landmarks) {
    if (!input.image) {
      return { available: false, reason: 'imageToAnimation: cần {image} (trình duyệt) hoặc {landmarks} (33 landmark MediaPipe).' };
    }
    if (!hasBrowser()) {
      return { available: false, reason: 'Detect từ {image} cần trình duyệt — trong node đưa {landmarks} đã detect sẵn.' };
    }
    let landmarker = input.landmarker ?? null;
    if (!landmarker) {
      const loaded = await loadImagePoseLandmarker(opts);
      if (!loaded.available) return { available: false, reason: loaded.reason };
      landmarker = loaded.landmarker;
    }
    let res;
    try { res = landmarker.detect(input.image); }
    catch (e) { return { available: false, reason: `PoseLandmarker.detect lỗi: ${e?.message ?? String(e)}` }; }
    landmarks = res?.landmarks?.[0] ?? null;
    detectedBy = 'mediapipe-poselandmarker-image';
    if (!landmarks) {
      return { available: false, detectedBy, posesFound: res?.landmarks?.length ?? 0,
        reason: 'Không detect được người nào trong ảnh (0 pose).' };
    }
  }
  const conf = analyzeLandmarkConfidence(landmarks);
  if (!conf.available) return { available: false, reason: conf.reason };
  const mapped = landmarkFrameToJoints(landmarks, { time: 0, heightM, imageWidth, imageHeight });
  if (!mapped.available) return { available: false, reason: mapped.reason };
  // Clip tĩnh: giữ đúng pose đó qua holdSeconds (mẫu cuối = mẫu đầu -> loop được).
  const n = Math.max(2, Math.round(holdSeconds * fps) + 1);
  const frames = [];
  for (let i = 0; i < n; i++) {
    frames.push({ time: +(i / fps).toFixed(4), joints: mapped.joints, confidences: mapped.confidences });
  }
  frames[n - 1].time = +holdSeconds.toFixed(4);
  const out = buildClipFromJointFrames(frames, profile, { fps, name });
  if (!out.available) return out;
  const maxTravel = Math.max(0, ...Object.values(out.travelM ?? {}));
  return { ...out, mode: 'image-static-pose', detectedBy,
    landmarksDetected: 33, meanConfidence: conf.meanConfidence,
    lowJoints: conf.lowJoints, missingJoints: conf.missingJoints,
    holdSeconds, staticPose: maxTravel === 0, maxJointTravelM: maxTravel,
    pipeline: 'PoseLandmarker IMAGE (model thật) -> landmarksToJoints(53) -> jointFramesToClip(53, pose giữ nguyên) -> exportMocapClip(53)',
    note: '1 ảnh chỉ cho 1 pose — clip là pose tĩnh giữ trong holdSeconds, KHÔNG phải chuyển động (không bịa chuyển động từ 1 ảnh).' };
}

// ---------------------------------------------------------------------------
// 1485 (a) — Biến đổi motion thật (tham số, đo được)
// ---------------------------------------------------------------------------
// Nội suy tuyến tính 1 track tại thời điểm t (times bắt đầu 0, tăng dần).
export function sampleTrackAt(track, t) {
  const times = track.times;
  const rots = track.rotationsDeg;
  if (!times?.length || !rots?.length) return null;
  if (t <= times[0]) return { rot: [...rots[0]], pos: track.positions ? [...track.positions[0]] : null };
  if (t >= times[times.length - 1]) {
    const i = times.length - 1;
    return { rot: [...rots[i]], pos: track.positions ? [...track.positions[i]] : null };
  }
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i += 1;
  const u = (t - times[i]) / (times[i + 1] - times[i] || 1);
  const lerp = (a, b) => a.map((v, k) => v + (b[k] - v) * u);
  return { rot: lerp(rots[i], rots[i + 1]),
    pos: track.positions ? lerp(track.positions[i], track.positions[i + 1]) : null };
}
export function sampleClipAt(clip, t) {
  const pose = {};
  for (const [bone, track] of Object.entries(clip.tracks ?? {})) {
    const s = sampleTrackAt(track, t);
    if (s) pose[bone] = s;
  }
  return pose;
}
// Lấy mẫu lại toàn bộ clip tại times mới (giữ fps cho trước).
// timeMap: thời gian mới -> thời gian cũ (mặc định đồng nhất; retime dùng t*speed).
function resampleClip(clip, newTimes, name, timeMap = (t) => t) {
  const tracks = {};
  for (const [bone, track] of Object.entries(clip.tracks ?? {})) {
    const rotationsDeg = [];
    const positions = track.positions ? [] : null;
    for (const t of newTimes) {
      const s = sampleTrackAt(track, timeMap(t));
      rotationsDeg.push(s.rot.map(round4));
      if (positions) positions.push(s.pos.map((v) => +v.toFixed(5)));
    }
    tracks[bone] = { times: [...newTimes], rotationsDeg, ...(positions ? { positions } : {}) };
  }
  return { ...cloneClip(clip), name: name ?? clip.name, duration: newTimes[newTimes.length - 1],
    tracks };
}

// Đo chuyển động của clip: biên độ xoay (max-min từng thành phần) + travel hips.
export function measureClipMotion(clip) {
  const perBone = {};
  let maxAmplitudeDeg = 0;
  for (const [bone, track] of Object.entries(clip.tracks ?? {})) {
    const rots = track.rotationsDeg ?? [];
    if (!rots.length) continue;
    let amp = 0;
    for (let k = 0; k < 3; k++) {
      const vs = rots.map((r) => r[k]);
      amp = Math.max(amp, Math.max(...vs) - Math.min(...vs));
    }
    perBone[bone] = +amp.toFixed(2);
    maxAmplitudeDeg = Math.max(maxAmplitudeDeg, amp);
  }
  const hips = clip.tracks?.hips?.positions;
  return { name: clip.name, duration: clip.duration, fps: clip.fps,
    bones: Object.keys(clip.tracks ?? {}).length,
    frames: clip.tracks ? Math.max(0, ...Object.values(clip.tracks).map((t) => t.times.length)) : 0,
    perBoneAmplitudeDeg: perBone, maxAmplitudeDeg: +maxAmplitudeDeg.toFixed(2),
    hipsTravelM: hips ? +travelDistance(hips).toFixed(4) : null };
}

// Đổi tốc độ: speed=2 -> clip nhanh gấp đôi, duration còn một nửa.
export function retimeClip(clip, speed, { fps = null } = {}) {
  if (!(speed > 0) || !Number.isFinite(speed)) throw new Error('retimeClip: speed phải > 0.');
  const useFps = fps ?? clip.fps ?? 30;
  const newDuration = clip.duration / speed;
  const n = Math.max(2, Math.round(newDuration * useFps) + 1);
  const newTimes = Array.from({ length: n }, (_, i) => +(i / useFps).toFixed(4));
  newTimes[n - 1] = +newDuration.toFixed(4);
  const out = resampleClip(clip, newTimes, `${clip.name}@${speed}x`, (t) => t * speed);
  out.fps = useFps;
  out.procedural = clip.procedural;
  return { clip: out, speed, durationBefore: clip.duration, durationAfter: out.duration,
    durationRatio: +(out.duration / clip.duration).toFixed(4),
    note: `Tốc độ x${speed} — thời lượng ${clip.duration}s -> ${out.duration}s.` };
}

// Đổi bên: track _L <-> _R + phản xạ Euler XYZ [rx, -ry, -rz] (M·R·M với
// M = diag(-1,1,1)) + đảo x của positions. Đúng phép phản xạ qua mặt YZ.
export function mirrorClip(clip) {
  const out = cloneClip(clip);
  const tracks = out.tracks ?? {};
  const swapped = {};
  const mirrorRot = (r) => [round4(r[0]), round4(-r[1]), round4(-r[2])];
  for (const [bone, track] of Object.entries(tracks)) {
    let target = bone;
    if (bone.endsWith('_L')) target = bone.slice(0, -2) + '_R';
    else if (bone.endsWith('_R')) target = bone.slice(0, -2) + '_L';
    const nt = { times: [...track.times], rotationsDeg: track.rotationsDeg.map(mirrorRot) };
    if (track.positions) nt.positions = track.positions.map((p) => [+(-p[0]).toFixed(5), p[1], p[2]]);
    swapped[target] = nt;
  }
  out.tracks = swapped;
  out.name = `${clip.name}-mirrored`;
  return { clip: out, note: 'Mirror qua mặt YZ: đổi _L/_R, Euler [rx,-ry,-rz], đảo x positions.' };
}

// Scale biên độ quanh frame đầu: out = first + (v - first) * factor.
// Đo được: amplitude sau / trước ≈ factor (đúng bằng factor khi không kẹp).
export function amplifyClip(clip, factor, { bones = null } = {}) {
  if (!Number.isFinite(factor)) throw new Error('amplifyClip: factor phải là số hữu hạn.');
  const out = cloneClip(clip);
  const before = measureClipMotion(clip);
  for (const [bone, track] of Object.entries(out.tracks ?? {})) {
    if (bones && !bones.includes(bone)) continue;
    const r0 = track.rotationsDeg[0];
    track.rotationsDeg = track.rotationsDeg.map((r) => r.map((v, k) => round4(r0[k] + (v - r0[k]) * factor)));
    if (track.positions) {
      const p0 = track.positions[0];
      track.positions = track.positions.map((p) => p.map((v, k) => +(p0[k] + (v - p0[k]) * factor).toFixed(5)));
    }
  }
  out.name = `${clip.name}-amp${factor}`;
  const after = measureClipMotion(out);
  return { clip: out, factor,
    amplitudeBeforeDeg: before.maxAmplitudeDeg, amplitudeAfterDeg: after.maxAmplitudeDeg,
    amplitudeRatio: before.maxAmplitudeDeg > 0 ? +(after.maxAmplitudeDeg / before.maxAmplitudeDeg).toFixed(3) : null,
    note: `Biên độ xoay scale x${factor} quanh frame đầu (positions cũng scale quanh frame đầu).` };
}

// Dịch pha vòng tròn (clip lặp): mẫu tại t mới = mẫu cũ tại (t + phase*duration) % duration.
export function phaseShiftClip(clip, phase, { fps = null } = {}) {
  if (!Number.isFinite(phase)) throw new Error('phaseShiftClip: phase phải là số hữu hạn.');
  const useFps = fps ?? clip.fps ?? 30;
  const n = Math.max(2, Math.round(clip.duration * useFps) + 1);
  const times = Array.from({ length: n }, (_, i) => +(i / useFps).toFixed(4));
  times[n - 1] = +clip.duration.toFixed(4);
  const shift = ((phase % 1) + 1) % 1 * clip.duration;
  const tracks = {};
  for (const [bone, track] of Object.entries(clip.tracks ?? {})) {
    const rotationsDeg = [];
    const positions = track.positions ? [] : null;
    for (const t of times) {
      const src = (t + shift) % clip.duration;
      const s = sampleTrackAt(track, src === 0 && t > 0 ? 0 : src);
      rotationsDeg.push(s.rot.map(round4));
      if (positions) positions.push(s.pos.map((v) => +v.toFixed(5)));
    }
    tracks[bone] = { times: [...times], rotationsDeg, ...(positions ? { positions } : {}) };
  }
  const out = { ...cloneClip(clip), name: `${clip.name}-phase${phase}`, tracks };
  return { clip: out, phase, shiftSeconds: +shift.toFixed(4),
    note: `Dịch pha ${phase} chu kỳ (${shift.toFixed(3)} s) — clip lặp vẫn loop được.` };
}

// "Style" tham số: gộp amplify + retime + phase + crouch (hạ hips y).
// Đây KHÔNG phải neural style transfer — mọi tham số đều đo được.
export function applyMotionStyle(clip, { amplitude = 1, speed = 1, phase = 0, crouchM = 0 } = {}) {
  const before = measureClipMotion(clip);
  let cur = cloneClip(clip);
  if (amplitude !== 1) cur = amplifyClip(cur, amplitude).clip;
  if (speed !== 1) cur = retimeClip(cur, speed).clip;
  if (phase !== 0) cur = phaseShiftClip(cur, phase).clip;
  if (crouchM !== 0) {
    const hips = cur.tracks?.hips?.positions;
    if (hips) {
      for (const p of hips) p[1] = +(p[1] - crouchM).toFixed(5);
    }
  }
  cur.name = `${clip.name}-style`;
  const after = measureClipMotion(cur);
  return { clip: cur, applied: { amplitude, speed, phase, crouchM },
    amplitudeRatio: before.maxAmplitudeDeg > 0 ? +(after.maxAmplitudeDeg / before.maxAmplitudeDeg).toFixed(3) : null,
    durationRatio: +(after.duration / before.duration).toFixed(3),
    durationBefore: before.duration, durationAfter: after.duration,
    note: 'Style tham số (amplitude/speed/phase/crouch) — KHÔNG phải neural style transfer.' };
}

// ---------------------------------------------------------------------------
// 1485 (b) — Neural style transfer: KHÔNG có model chạy được trên web
// ---------------------------------------------------------------------------
export function motionStyleTransfer() {
  return { available: false, source: SOURCE_73,
    reason: 'Motion-to-motion neural style transfer cần model đã huấn luyện — không có model nào chạy được trên web: '
      + 'model style transfer chạy được trên trình duyệt (TF.js/ONNX, Magenta, fast_neural_style) đều là IMAGE style transfer; '
      + 'motion style transfer (Aberman et al. 2020) chỉ có code PyTorch nghiên cứu, không có model host sẵn (không CDN, không TF.js/ONNX). '
      + 'Dùng applyMotionStyle() cho style tham số đo được thay thế.' };
}

export function motionAiStatus() {
  return { source: SOURCE_73,
    item1482_videoToAnimation: 'wrapper pipeline MediaPipe thật của module 53 (VIDEO mode) — live ở trình duyệt, landmarkFrames ở node/probe',
    item1483_imageToAnimation: 'PoseLandmarker IMAGE thật (model Google, chạy local qua CDN) -> clip pose tĩnh giữ holdSeconds',
    item1485_motionToMotion: 'biến đổi motion tham số thật (retime/mirror/amplify/phase/style); neural style transfer available:false (không có model web)',
    browserNeeded: ['videoToAnimation live', 'imageToAnimation từ {image}', 'loadImagePoseLandmarker'],
    nodeOk: ['videoToAnimation từ landmarkFrames', 'imageToAnimation từ landmarks', 'retime/mirror/amplify/phaseShift/applyMotionStyle', 'measureClipMotion'] };
}
