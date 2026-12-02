// tests/test-73-motion-ai.mjs — RIGA 2.4 nhóm E (1482 / 1483 / 1485)
// Node, không browser, không three. Landmark GIẢ nhưng đo thật (mapping,
// confidence, recovery, travel, export bytes); motion transform đo thật
// trên clip Walk procedural (biên độ / thời lượng / mirror / pha).
// MediaPipe load thật: chỉ test available:false ở node — model thật chạy
// ở probe trình duyệt/Node (xem docs/riga24-motion-render-1482-1974.md).
// Chạy: node tests/test-73-motion-ai.mjs — exit 1 khi có FAIL.
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { buildWalkClip } from '../js/riga2/13-clip-idle-walk-run.js';
import {
  videoToAnimation, imageToAnimation, loadImagePoseLandmarker,
  buildClipFromJointFrames, landmarkFrameToJoints,
  retimeClip, mirrorClip, amplifyClip, phaseShiftClip, applyMotionStyle,
  measureClipMotion, sampleClipAt, motionStyleTransfer, motionAiStatus,
} from '../js/riga2/73-motion-ai.js';

let pass = 0, fail = 0, skipped = 0;
const failures = [];
function check(name, fn) {
  try {
    const r = fn();
    if (r && typeof r.then === 'function') {
      return r.then(() => { pass += 1; console.log(`PASS ${name}`); })
        .catch((e) => { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); });
    }
    pass += 1; console.log(`PASS ${name}`);
  } catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
  return Promise.resolve();
}
function skip(name, reason) { skipped += 1; console.log(`SKIP ${name} — ${reason}`); }

// --- Landmark giả 33 điểm (thứ tự POSE_LANDMARKS của 53), visibility 1,
// presence 0 (giống MediaPipe Pose thật — xem fix 2.3 trong 53). --------
// Pose đứng: tay xuôi; frame 2: tay trái giơ cao (để travel > 0).
function lm(x, y, z = 0) { return { x, y, z, visibility: 1, presence: 0 }; }
function syntheticLandmarks(armRaised = false) {
  const L = new Array(33);
  const P = {
    nose: [0.5, 0.15], left_eye_inner: [0.48, 0.13], left_eye: [0.47, 0.13],
    left_eye_outer: [0.46, 0.13], right_eye_inner: [0.52, 0.13], right_eye: [0.53, 0.13],
    right_eye_outer: [0.54, 0.13], left_ear: [0.44, 0.15], right_ear: [0.56, 0.15],
    mouth_left: [0.48, 0.19], mouth_right: [0.52, 0.19],
    left_shoulder: [0.42, 0.32], right_shoulder: [0.58, 0.32],
    left_elbow: armRaised ? [0.30, 0.35] : [0.36, 0.50],
    right_elbow: [0.64, 0.50],
    left_wrist: armRaised ? [0.25, 0.16] : [0.32, 0.68],
    right_wrist: [0.68, 0.68],
    left_pinky: [0.31, 0.70], right_pinky: [0.69, 0.70],
    left_index: [0.32, 0.71], right_index: [0.68, 0.71],
    left_thumb: [0.33, 0.69], right_thumb: [0.67, 0.69],
    left_hip: [0.46, 0.62], right_hip: [0.54, 0.62],
    left_knee: [0.45, 0.80], right_knee: [0.55, 0.80],
    left_ankle: [0.45, 0.95], right_ankle: [0.55, 0.95],
    left_heel: [0.44, 0.96], right_heel: [0.56, 0.96],
    left_foot_index: [0.45, 0.97], right_foot_index: [0.55, 0.97],
  };
  const order = ['nose', 'left_eye_inner', 'left_eye', 'left_eye_outer', 'right_eye_inner',
    'right_eye', 'right_eye_outer', 'left_ear', 'right_ear', 'mouth_left', 'mouth_right',
    'left_shoulder', 'right_shoulder', 'left_elbow', 'right_elbow', 'left_wrist',
    'right_wrist', 'left_pinky', 'right_pinky', 'left_index', 'right_index',
    'left_thumb', 'right_thumb', 'left_hip', 'right_hip', 'left_knee', 'right_knee',
    'left_ankle', 'right_ankle', 'left_heel', 'right_heel', 'left_foot_index', 'right_foot_index'];
  order.forEach((name, i) => { const [x, y] = P[name]; L[i] = lm(x, y, -0.05); });
  return L;
}
function maxRotDiff(a, b) {
  let m = 0;
  for (const bone of Object.keys(a.tracks)) {
    const ta = a.tracks[bone], tb = b.tracks[bone];
    if (!ta || !tb) continue;
    ta.rotationsDeg.forEach((r, i) => {
      if (!tb.rotationsDeg[i]) return;
      r.forEach((v, k) => { m = Math.max(m, Math.abs(v - tb.rotationsDeg[i][k])); });
    });
  }
  return m;
}

await check('1482 videoToAnimation landmarkFrames: 2 frame -> clip + export JSON', async () => {
  const out = await videoToAnimation({
    landmarkFrames: [
      { time: 0, landmarks: syntheticLandmarks(false) },
      { time: 1 / 30, landmarks: syntheticLandmarks(true) },
      { time: 2 / 30, landmarks: syntheticLandmarks(true) },
    ],
    profile: HUMAN, name: 'TestVideo',
  });
  assert.equal(out.available, true, out.reason ?? 'not available');
  assert.equal(out.mode, 'landmark-frames');
  assert.equal(out.framesDetected, 3);
  assert.equal(out.framesUsed, 3);
  assert.ok(out.bones.includes('hips'), 'thiếu track hips');
  assert.ok(out.bones.includes('upperArm_L'), 'thiếu track upperArm_L');
  assert.ok(out.bones.includes('upperLeg_L'), 'thiếu track upperLeg_L');
  assert.ok(out.boneCount >= 10, `chỉ có ${out.boneCount} xương`);
  assert.ok(out.clip.mocap === true && out.clip.procedural === false, 'clip phải là mocap, không phải procedural');
  assert.ok(out.travelM.upperArm_L > 0.05, `tay trái phải di chuyển, travel=${out.travelM.upperArm_L}`);
  assert.ok(out.export.byteLength > 500, `export JSON quá nhỏ: ${out.export.byteLength}`);
  const parsed = JSON.parse(out.exportJson);
  assert.equal(parsed.name, 'TestVideo');
  assert.ok(parsed.tracks.hips.rotationsDeg.every((r) => r.every(Number.isFinite)), 'rotations phải hữu hạn');
  assert.equal(out.meanConfidence, 1, `meanConfidence phải 1, nhận ${out.meanConfidence}`);
  console.log(`    -> bones=${out.boneCount} frames=${out.framesUsed} travelArmL=${out.travelM.upperArm_L}m export=${out.export.byteLength}B`);
});

await check('1482 videoToAnimation landmarkFrames dạng joints trực tiếp', async () => {
  const m = landmarkFrameToJoints(syntheticLandmarks(false), { time: 0 });
  const m2 = landmarkFrameToJoints(syntheticLandmarks(true), { time: 1 / 30 });
  assert.equal(m.available, true);
  const out = await videoToAnimation({
    landmarkFrames: [
      { time: 0, joints: m.joints, confidences: m.confidences },
      { time: 1 / 30, joints: m2.joints, confidences: m2.confidences },
    ],
    profile: HUMAN,
  });
  assert.equal(out.available, true, out.reason ?? '');
  assert.equal(out.framesDetected, 2);
});

await check('1482 videoToAnimation: 1 frame -> available:false', async () => {
  const out = await videoToAnimation({
    landmarkFrames: [{ time: 0, landmarks: syntheticLandmarks(false) }],
    profile: HUMAN,
  });
  assert.equal(out.available, false);
  assert.match(out.reason, /ít nhất 2/);
});

await check('1482 videoToAnimation live ở node -> available:false (cần trình duyệt)', async () => {
  const out = await videoToAnimation({ video: {}, profile: HUMAN });
  assert.equal(out.available, false);
  assert.match(out.reason, /trình duyệt/);
});

await check('1482 videoToAnimation: không video, không landmarkFrames -> available:false', async () => {
  const out = await videoToAnimation({ profile: HUMAN });
  assert.equal(out.available, false);
});

await check('1482 buildClipFromJointFrames: <2 frame -> available:false', () => {
  const out = buildClipFromJointFrames([{ time: 0, joints: { hips: [0, 1, 0] } }], HUMAN);
  assert.equal(out.available, false);
});

await check('1483 imageToAnimation landmarks: 1 pose -> clip tĩnh 1s/31 frame', async () => {
  const out = await imageToAnimation({ landmarks: syntheticLandmarks(false), profile: HUMAN, holdSeconds: 1, fps: 30 });
  assert.equal(out.available, true, out.reason ?? '');
  assert.equal(out.mode, 'image-static-pose');
  assert.equal(out.landmarksDetected, 33);
  assert.equal(out.meanConfidence, 1);
  assert.equal(out.staticPose, true);
  assert.equal(out.maxJointTravelM, 0);
  assert.equal(out.duration, 1);
  assert.equal(out.clip.tracks.hips.times.length, 31);
  assert.ok(out.bones.includes('head') && out.bones.includes('upperArm_L'), 'clip phải có xương head + tay');
  assert.ok(out.export.byteLength > 500);
  const first = out.clip.tracks.upperArm_L.rotationsDeg[0];
  const last = out.clip.tracks.upperArm_L.rotationsDeg[30];
  assert.deepEqual(first, last, 'pose tĩnh: frame đầu = frame cuối');
  console.log(`    -> bones=${out.boneCount} frames=31 export=${out.export.byteLength}B meanConf=${out.meanConfidence}`);
});

await check('1483 imageToAnimation holdSeconds=2 -> 61 frame, duration 2', async () => {
  const out = await imageToAnimation({ landmarks: syntheticLandmarks(true), profile: HUMAN, holdSeconds: 2, fps: 30 });
  assert.equal(out.available, true);
  assert.equal(out.duration, 2);
  assert.equal(out.clip.tracks.hips.times.length, 61);
});

await check('1483 imageToAnimation: 5 landmark -> available:false', async () => {
  const out = await imageToAnimation({ landmarks: syntheticLandmarks(false).slice(0, 5), profile: HUMAN });
  assert.equal(out.available, false);
});

await check('1483 loadImagePoseLandmarker ở node -> available:false', async () => {
  const out = await loadImagePoseLandmarker();
  assert.equal(out.available, false);
  assert.match(out.reason, /trình duyệt/);
});

await check('1485 retimeClip Walk x2: duration 1.2 -> 0.6, tỉ lệ 0.5', () => {
  const walk = buildWalkClip(HUMAN);
  const r = retimeClip(walk, 2);
  assert.equal(r.durationBefore, 1.2);
  assert.equal(r.durationAfter, 0.6);
  assert.equal(r.durationRatio, 0.5);
  assert.equal(r.clip.tracks.upperLeg_L.times.length, 19, '0.6s @30fps = 19 mẫu');
  const slow = retimeClip(walk, 0.5);
  assert.equal(slow.durationAfter, 2.4);
  assert.throws(() => retimeClip(walk, 0), /speed phải > 0/);
});

await check('1485 amplifyClip Walk x2: amplitudeRatio ~2.0; x0 -> amplitude 0', () => {
  const walk = buildWalkClip(HUMAN);
  const a2 = amplifyClip(walk, 2);
  assert.ok(Math.abs(a2.amplitudeRatio - 2) < 0.05, `amplitudeRatio=${a2.amplitudeRatio}, cần ~2`);
  assert.ok(a2.amplitudeAfterDeg > 20, `amplitude sau=${a2.amplitudeAfterDeg}`);
  const a0 = amplifyClip(walk, 0);
  assert.equal(a0.amplitudeAfterDeg, 0);
  console.log(`    -> amplitude ${a2.amplitudeBeforeDeg}° -> ${a2.amplitudeAfterDeg}° (x${a2.amplitudeRatio})`);
});

await check('1485 mirrorClip: đổi _L/_R + [rx,-ry,-rz]; mirror 2 lần = gốc', () => {
  const walk = buildWalkClip(HUMAN);
  const m1 = mirrorClip(walk).clip;
  // track upperLeg_L sau mirror = conjugate của upperLeg_R gốc.
  const origR = walk.tracks.upperLeg_R.rotationsDeg[5];
  const mirrL = m1.tracks.upperLeg_L.rotationsDeg[5];
  assert.ok(Math.abs(mirrL[0] - origR[0]) < 0.001, 'rx giữ nguyên');
  assert.ok(Math.abs(mirrL[1] + origR[1]) < 0.001, 'ry đảo dấu');
  assert.ok(Math.abs(mirrL[2] + origR[2]) < 0.001, 'rz đảo dấu');
  // hips positions x đảo dấu (walk hips x = 0 nên kiểm bằng clip có x != 0).
  const withX = JSON.parse(JSON.stringify(walk));
  withX.tracks.hips.positions = withX.tracks.hips.positions.map((p, i) => [0.1 + i * 0.01, p[1], p[2]]);
  const mX = mirrorClip(withX).clip;
  assert.ok(Math.abs(mX.tracks.hips.positions[3][0] + withX.tracks.hips.positions[3][0]) < 1e-4, 'hips x đảo dấu');
  const m2 = mirrorClip(m1).clip;
  assert.ok(maxRotDiff(walk, m2) < 0.002, `mirror 2 lần phải về gốc, maxDiff=${maxRotDiff(walk, m2)}`);
});

await check('1485 phaseShiftClip 0.5: mẫu t=0 = mẫu gốc t=0.6s', () => {
  const walk = buildWalkClip(HUMAN);
  const shifted = phaseShiftClip(walk, 0.5).clip;
  const a = sampleClipAt(shifted, 0).upperLeg_L.rot;
  const b = sampleClipAt(walk, 0.6).upperLeg_L.rot;
  a.forEach((v, k) => assert.ok(Math.abs(v - b[k]) < 0.5, `kênh ${k}: ${v} vs ${b[k]}`));
  assert.equal(shifted.tracks.upperLeg_L.times.length, walk.tracks.upperLeg_L.times.length);
});

await check('1485 applyMotionStyle: amplitude 1.5 + speed 2 + crouch 0.05', () => {
  const walk = buildWalkClip(HUMAN);
  const y0 = walk.tracks.hips.positions[0][1];
  const s = applyMotionStyle(walk, { amplitude: 1.5, speed: 2, phase: 0, crouchM: 0.05 });
  assert.ok(Math.abs(s.amplitudeRatio - 1.5) < 0.05, `amplitudeRatio=${s.amplitudeRatio}`);
  assert.equal(s.durationRatio, 0.5);
  assert.equal(s.durationAfter, 0.6);
  const y1 = s.clip.tracks.hips.positions[0][1];
  assert.ok(Math.abs((y0 - y1) - 0.05) < 1e-4, `crouch phải hạ hips 0.05, thực tế ${y0 - y1}`);
  console.log(`    -> amp x${s.amplitudeRatio}, duration x${s.durationRatio}, crouch -0.05m`);
});

await check('1485 measureClipMotion Walk: biên độ > 10°, hips travel >= 0', () => {
  const m = measureClipMotion(buildWalkClip(HUMAN));
  assert.ok(m.maxAmplitudeDeg > 10, `maxAmplitude=${m.maxAmplitudeDeg}`);
  assert.ok(m.hipsTravelM >= 0);
  assert.equal(m.bones, Object.keys(buildWalkClip(HUMAN).tracks).length);
});

await check('1485 motionStyleTransfer: available:false, lý do nêu rõ không có model web', () => {
  const r = motionStyleTransfer();
  assert.equal(r.available, false);
  assert.match(r.reason, /không có model nào chạy được trên web/);
  assert.match(r.reason, /IMAGE style transfer/);
});

await check('73 motionAiStatus: liệt kê đúng đường node-ok / cần trình duyệt', () => {
  const s = motionAiStatus();
  assert.ok(s.nodeOk.includes('retime/mirror/amplify/phaseShift/applyMotionStyle'));
  assert.ok(s.browserNeeded.includes('videoToAnimation live'));
  assert.match(s.item1485_motionToMotion, /available:false/);
});

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed${skipped ? `, ${skipped} skipped` : ''}`);
if (failures.length) console.log(`failures: ${failures.join(', ')}`);
process.exit(fail ? 1 : 0);
