// 72-ai-rig.js — RIGA 2.4 (nhom A1: muc 195 AI-Assisted Rig)
// Lam gi: AI-Assisted Rig bang model ML THAT chay on-device — MediaPipe
//   PoseLandmarker (tasks-vision 0.10.14, CDN, KHONG key, KHONG backend,
//   KHONG gui anh/video di dau). Anh upload -> detect pose 2D (33 landmark)
//   -> de xuat vi tri dat xuong (AI-ASSISTED: GOI Y — user xac nhan/sua
//   truoc khi dat, KHONG tu dat xuong).
//
// Luong: loadPoseLandmarkerForImage() (IMAGE mode, dynamic import CDN)
//   -> detectPoseOnImage(landmarker, image) -> poseLandmarksToBoneSuggestions()
//   -> suggestRigFromImage(image, {profile, heightM}) (tron luong, browser).
//
// Doi chieu khong gian (quan trong, de khong nguoc trai/phai):
//   - landmarksToJoints() cua 53 tra toa do CAMERA (x tang ve phai anh).
//     Nguoi doi dien camera: tay trai cua ho nam o PHAI anh (x lon) nhung
//     theo quy uoc RIGA (07) _L phai o -X. Nen mac dinh DOI DAU x khi
//     chuyen sang khong gian RIGA. Anh selfie (lat guong) thi truyen
//     imageMirrored:true de KHONG doi dau.
//   - z cua MediaPipe chi la depth tuong doi (goc o hong), KHONG phai
//     depth do that — ghi ro trong warnings + depthNote.
//   - y duoc dich de co chan o ~0.07*H (muc mat dat uoc luong); vi tri
//     tuyet doi theo chieu doc chi la goi y, user can chinh.
//
// Gioi han that:
//   - Chi chay khi trinh duyet nap duoc CDN (jsdelivr + storage.googleapis.com).
//     CDN bi chan/offline -> {available:false, reason} ro rang, KHONG gia vo.
//   - Trong node (khong window/document) -> available:false (model that chi
//     chay duoc trong trinh duyet; tasks-vision can document.createElement).
//     Da kiem that: Chromium headless VM (Playwright, file phuc vu local vi
//     proxy VM chan CONNECT cua Chromium): model nap 1.442 ms, detect
//     1.588 ms, 1 pose, 33 landmark, mean visibility 0,956 tren frame that
//     video mua quyen cua user (xem docs/riga24-ai-rig-195-198.md).
//   - PoseLandmarker chi co co tay (khong khop ngon tay), 1 nguoi/anh.
//   - Procedural thuan (khong model) KHONG duoc dung de doi 195 sang ✅ —
//     module nay KHONG co duong procedural nao.
//   - Khong DOM o top-level, khong import three, ES module, node-safe
//     (phan can trinh duyet tra available:false).

import { suggestBonePositions } from './07-measure-landmarks.js';
import {
  POSE_LANDMARKER_CDN, POSE_LANDMARKS, SOURCE,
  landmarksToJoints,
} from './53-mocap-mediapipe.js';

export const AI_RIG_SOURCE = SOURCE; // 'mediapipe-poselandmarker-local'
export const AI_RIG_MODEL = 'pose_landmarker_lite';
export const MIN_CONFIDENCE_DEFAULT = 0.5;

function hasBrowser() {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

/** Trang thai AI-assist (node-safe, khong nap model). */
export function aiAssistStatus() {
  if (!hasBrowser()) {
    return { available: false, model: AI_RIG_MODEL, source: AI_RIG_SOURCE,
      reason: 'AI-Assisted Rig can trinh duyet + nap duoc CDN MediaPipe — trong node tra available:false (tasks-vision can document).' };
  }
  return { available: true, model: AI_RIG_MODEL, source: AI_RIG_SOURCE,
    reason: null, note: 'Model PoseLandmarker lite chay local tren may user, khong key, khong backend.' };
}

/**
 * loadPoseLandmarkerForImage({timeoutMs, modelAssetPath, delegate})
 * Nap model PoseLandmarker o che do IMAGE (detect 1 anh). Tra
 * {available:true, landmarker, runningMode:'IMAGE', delegate} hoac
 * {available:false, source, reason}. Delegate mac dinh 'CPU' (on dinh
 * hon 'GPU' tren dien thoai; user co the truyen 'GPU').
 * Luu y: 53 loadPoseLandmarker() la che do VIDEO (detectForVideo) —
 * khong dung duoc cho detect() 1 anh nen viet loader rieng o day
 * (khong sua module 53).
 */
export async function loadPoseLandmarkerForImage({ timeoutMs = 20000, modelAssetPath = POSE_LANDMARKER_CDN.modelAssetPath, delegate = 'CPU' } = {}) {
  if (!hasBrowser()) {
    return { available: false, source: AI_RIG_SOURCE,
      reason: 'PoseLandmarker can trinh duyet + nap duoc CDN — trong node tra available:false.' };
  }
  const timeout = new Promise((resolve) => setTimeout(
    () => resolve({ available: false, source: AI_RIG_SOURCE,
      reason: `Het thoi gian ${timeoutMs} ms cho CDN MediaPipe (co the CDN bi chan/offline).` }),
    timeoutMs));
  const load = (async () => {
    try {
      const vision = await import(POSE_LANDMARKER_CDN.visionBundle);
      const fileset = await vision.FilesetResolver.forVisionTasks(POSE_LANDMARKER_CDN.wasm);
      const landmarker = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'IMAGE', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      return { available: true, source: AI_RIG_SOURCE, landmarker, runningMode: 'IMAGE', numPoses: 1, delegate, model: AI_RIG_MODEL };
    } catch (e) {
      return { available: false, source: AI_RIG_SOURCE,
        reason: `Khong nap duoc MediaPipe PoseLandmarker tu CDN: ${e?.message ?? String(e)}` };
    }
  })();
  return Promise.race([load, timeout]);
}

/**
 * detectPoseOnImage(landmarker, image) => {available, landmarks} |
 *   {available:false, reason}. image: HTMLImageElement | HTMLCanvasElement |
 *   HTMLVideoElement | ImageData (theo API tasks-vision). Tra ve 33 landmark
 *   {x, y, z, visibility} (x, y chuan hoa 0..1 theo anh).
 */
export function detectPoseOnImage(landmarker, image) {
  if (!landmarker || typeof landmarker.detect !== 'function') {
    return { available: false, reason: 'detectPoseOnImage: can landmarker da nap (loadPoseLandmarkerForImage).' };
  }
  if (!image) return { available: false, reason: 'detectPoseOnImage: thieu anh (image).' };
  try {
    const result = landmarker.detect(image);
    const landmarks = result && Array.isArray(result.landmarks) ? result.landmarks[0] : null;
    if (!landmarks || landmarks.length < 33) {
      return { available: false, reason: `Model khong tim thay nguoi trong anh (pose: ${result?.landmarks?.length ?? 0}).` };
    }
    return { available: true, source: AI_RIG_SOURCE, landmarks };
  } catch (e) {
    return { available: false, reason: `detect that bai: ${e?.message ?? String(e)}` };
  }
}

// Joint 53 -> xuong profile 03-06 (ten xuong theo BONE_LANDMARK_MAP cua 07).
const JOINT_TO_BONE = Object.freeze({
  hips: 'hips', spine: 'spine', chest: 'chest', neck: 'neck', head: 'head',
  shoulder_L: 'shoulder_L', shoulder_R: 'shoulder_R',
  elbow_L: 'lowerArm_L', elbow_R: 'lowerArm_R',
  wrist_L: 'hand_L', wrist_R: 'hand_R',
  hip_L: 'upperLeg_L', hip_R: 'upperLeg_R',
  knee_L: 'lowerLeg_L', knee_R: 'lowerLeg_R',
  ankle_L: 'foot_L', ankle_R: 'foot_R',
  heel_L: null, heel_R: null, // got: khong co xuong rieng, dung lam tham chieu
  footIndex_L: 'toe_L', footIndex_R: 'toe_R',
});
// Xuong goc chi lay vi tri goc gan than (upperArm = vai, upperLeg = hong).
const LIMB_ROOT_BONE = Object.freeze({
  upperArm_L: 'shoulder_L', upperArm_R: 'shoulder_R',
  upperLeg_L: 'hip_L', upperLeg_R: 'hip_R',
});

/**
 * poseLandmarksToBoneSuggestions(landmarks, opts) => {ok, bones, joints, ...}
 * landmarks: 33 landmark MediaPipe {x,y,z,visibility} (x,y 0..1).
 * opts: {heightM (mac dinh 1.7), imageWidth, imageHeight,
 *   imageMirrored (mac dinh false: anh thuong -> doi dau x sang RIGA),
 *   minConfidence (mac dinh 0.5)}.
 * Tra: bones = {tenXuongProfile: [x,y,z] met} CHI voi joint du tin cay;
 *   joints = {tenJoint53: [x,y,z]} (da doi sang RIGA); missing[] =
 *   joint mat (visibility 0 / khong co); lowConfidence[] = joint duoi
 *   nguong; meanConfidence; scaleMperPx; warnings[] (can user xac nhan).
 * Khop thieu/kem tin cay KHONG duoc bia vi tri — bi loai khoi bones.
 */
export function poseLandmarksToBoneSuggestions(landmarks, { heightM = 1.7, imageWidth = 1280, imageHeight = 720, imageMirrored = false, minConfidence = MIN_CONFIDENCE_DEFAULT } = {}) {
  if (!Array.isArray(landmarks) || landmarks.length < 33) {
    return { ok: false, bones: {}, joints: {}, errors: [`Can du 33 landmark MediaPipe, nhan duoc ${landmarks?.length ?? 0}.`] };
  }
  // Ve sinh: null -> {visibility:0} de landmarksToJoints (53) khong crash;
  // joint do se bi loai o buoc loc confidence ben duoi.
  const clean = landmarks.map((lm) => (lm && typeof lm.x === 'number' && typeof lm.y === 'number'
    ? lm : { x: 0, y: 0, z: 0, visibility: 0 }));
  const conv = landmarksToJoints(clean, { heightM, imageWidth, imageHeight });
  if (!conv.available) {
    return { ok: false, bones: {}, joints: {}, errors: [conv.reason || 'landmarksToJoints that bai'] };
  }
  const mirrorX = imageMirrored ? 1 : -1; // anh thuong: doi dau x (camera -> RIGA)
  // Dich y de co chan o ~0.07*H (mat dat uoc luong).
  const ankleMidY = (conv.joints.ankle_L[1] + conv.joints.ankle_R[1]) / 2;
  const yShift = 0.07 * heightM - ankleMidY;
  const toRiga = (p) => [p[0] * mirrorX, p[1] + yShift, p[2]];

  const joints = {};
  const bones = {};
  const missing = [];
  const lowConfidence = [];
  let used = 0;
  for (const [joint, pos] of Object.entries(conv.joints)) {
    const c = conv.confidences[joint];
    if (c === undefined || c === null || c <= 0) { missing.push(joint); continue; }
    if (c < minConfidence) { lowConfidence.push(joint); continue; }
    joints[joint] = toRiga(pos);
    used += 1;
    const bone = JOINT_TO_BONE[joint];
    if (bone) bones[bone] = toRiga(pos);
  }
  // Xuong goc chi (upperArm/upperLeg): lay vi tri vai/hong.
  for (const [bone, joint] of Object.entries(LIMB_ROOT_BONE)) {
    if (joints[joint]) bones[bone] = joints[joint];
  }
  const warnings = [];
  if (lowConfidence.length) warnings.push(`Khop kem tin cay (visibility < ${minConfidence}), KHONG goi y: ${lowConfidence.join(', ')} — user tu chinh.`);
  if (missing.length) warnings.push(`Khop mat, KHONG goi y: ${missing.join(', ')} — user tu dat.`);
  warnings.push('z chi la depth tuong doi cua MediaPipe (goc o hong), khong phai depth do that — kiem tra chieu sau truoc khi dat.');
  if (!imageMirrored) warnings.push('Da doi dau X (anh thuong -> khong gian RIGA). Neu anh la selfie lat guong thi truyen imageMirrored:true keo nguoc trai/phai.');
  else warnings.push('Anh selfie (imageMirrored:true): khong doi dau X. Kiem tra trai/phai bang mat truoc khi dat.');
  warnings.push('GOI Y cua AI — user XAC NHAN/SUA truoc khi dat xuong, khong tu dong ap dung.');
  return {
    ok: true, source: AI_RIG_SOURCE, model: AI_RIG_MODEL,
    bones, joints, jointsUsed: used,
    missing, lowConfidence,
    meanConfidence: conv.meanConfidence,
    scaleMperPx: conv.scaleMperPx,
    heightAssumedM: heightM,
    warnings, errors: [],
  };
}

/**
 * suggestRigFromImage(image, opts) => {ok, bones, joints, landmarks07, ...}
 * Tron luong o trinh duyet: nap model (hoac dung landmarker co san) ->
 * detect tren anh -> goi y xuong theo profile (qua suggestBonePositions
 * cua 07). opts: {heightM, profile, landmarker?, imageWidth, imageHeight,
 * imageMirrored, minConfidence, timeoutMs, delegate}.
 * Tra ok:false + reason ro khi: khong co trinh duyet, CDN chan, khong
 * thay nguoi, thieu landmark. KHONG bao gio tra goi y gia.
 */
export async function suggestRigFromImage(image, { heightM = 1.7, profile = null, landmarker: given = null, imageWidth = 1280, imageHeight = 720, imageMirrored = false, minConfidence = MIN_CONFIDENCE_DEFAULT, timeoutMs = 20000, delegate = 'CPU' } = {}) {
  if (!hasBrowser()) {
    return { ok: false, bones: {}, errors: ['AI-Assisted Rig can trinh duyet — trong node khong chay duoc model.'] };
  }
  let landmarker = given;
  let loadedHere = false;
  if (!landmarker) {
    const r = await loadPoseLandmarkerForImage({ timeoutMs, delegate });
    if (!r.available) return { ok: false, bones: {}, errors: [r.reason] };
    landmarker = r.landmarker;
    loadedHere = true;
  }
  try {
    const det = detectPoseOnImage(landmarker, image);
    if (!det.available) return { ok: false, bones: {}, errors: [det.reason] };
    const sug = poseLandmarksToBoneSuggestions(det.landmarks, { heightM, imageWidth, imageHeight, imageMirrored, minConfidence });
    if (!sug.ok) return { ok: false, bones: {}, errors: sug.errors };
    let bones = sug.bones;
    let landmarks07 = null;
    if (profile && Array.isArray(profile.bones)) {
      // Chuyen joints (ten joint 53) -> dict landmark 07 de dat xuong profile.
      const lm07 = {};
      const J2L = { hips: 'hipsCenter', spine: 'spine', chest: 'chest', neck: 'neck', head: 'headCenter',
        shoulder_L: 'shoulder_L', shoulder_R: 'shoulder_R',
        elbow_L: 'elbow_L', elbow_R: 'elbow_R',
        wrist_L: 'wrist_L', wrist_R: 'wrist_R',
        hip_L: 'hip_L', hip_R: 'hip_R',
        knee_L: 'knee_L', knee_R: 'knee_R',
        ankle_L: 'ankle_L', ankle_R: 'ankle_R',
        heel_L: 'foot_L', heel_R: 'foot_R',
        footIndex_L: 'toe_L', footIndex_R: 'toe_R' };
      for (const [j, pos] of Object.entries(sug.joints)) {
        if (J2L[j]) lm07[J2L[j]] = { pos, confidence: 0.85, source: 'ai:mediapipe' };
      }
      landmarks07 = lm07;
      bones = suggestBonePositions(profile, { landmarks: lm07, heightM });
    }
    return { ok: true, source: AI_RIG_SOURCE, model: AI_RIG_MODEL,
      bones, joints: sug.joints, landmarks07,
      jointsUsed: sug.jointsUsed, missing: sug.missing, lowConfidence: sug.lowConfidence,
      meanConfidence: sug.meanConfidence, scaleMperPx: sug.scaleMperPx,
      needsReview: true, warnings: sug.warnings, errors: [] };
  } finally {
    if (loadedHere && landmarker && typeof landmarker.close === 'function') landmarker.close();
  }
}
