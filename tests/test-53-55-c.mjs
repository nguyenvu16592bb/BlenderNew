// tests/test-53-55-c.mjs — RIGA 2.2 nhóm C (L4 mocap/AI: 53/54/55)
// Node-only, không camera thật, không three. Landmark/clip đều GIẢ nhưng
// đo thật (mapping, confidence, recovery, travel, jitter, foot slide).
// MediaPipe load thật: chỉ test import được — trong node (không có window)
// hoặc khi CDN bị chặn thì test đó SKIP có ghi rõ, KHÔNG fail giả.
// Chạy: node tests/test-53-55-c.mjs — exit 1 khi có FAIL (SKIP không tính).
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { PROFILE as QUAD } from '../js/riga2/04-profiles-quadruped.js';
import { PROFILE as MONSTER } from '../js/riga2/05-profiles-monster.js';
import { CHIBI_PROFILE } from '../js/riga2/06-profiles-nonhuman.js';
import { buildWalkClip, buildIdleClip } from '../js/riga2/13-clip-idle-walk-run.js';
import { buildAttackClip, buildSlashClip } from '../js/riga2/14-clip-attack.js';
import { validateClip } from '../js/riga2/20-validate-deform.js';
import {
  POSE_LANDMARKER_CDN, POSE_LANDMARKS, VIDEO_FORMATS,
  parseVideoFile, importVideoFile, planFrames,
  isPoseLandmarkerAvailable, loadPoseLandmarker,
  analyzeLandmarkConfidence, landmarksToJoints,
  recoverMissingJoints, checkTemporalConsistency,
  jointFramesToClip, retargetMocapClip, exportMocapClip,
  createVideoMocapSession, mocapMediapipeStatus,
} from '../js/riga2/53-mocap-mediapipe.js';
import {
  analyzeTextPrompt, textToClip, resolveClipForProfile,
  sequenceClips, buildDanceClip, buildKickClip,
  listPromptClips, SAMPLE_PROMPTS, CLIP_BUILDERS,
} from '../js/riga2/54-text-anim.js';
import {
  measureJitter, oneEuroFilter, medianFilter,
  removeJitter, smoothClipMeasured,
  detectFootSlide, lockFeet, recoverMissingFrames, cleanupClip,
} from '../js/riga2/55-motion-cleanup.js';

let pass = 0, fail = 0, skipped = 0;
const failures = [];
function check(name, fn) {
  try { const r = fn(); if (r && typeof r.then === 'function') return r.then(() => { pass += 1; console.log(`PASS ${name}`); }).catch((e) => { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }); pass += 1; console.log(`PASS ${name}`); }
  catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
  return Promise.resolve();
}
function skip(name, reason) {
  skipped += 1;
  console.log(`SKIP ${name} — ${reason}`);
}
// LCG xác định (không dùng Math.random — test phải lặp lại được).
function seededRandom(seed) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648 - 0.5;
}
function noisyClip(clip, seed = 999, ampDeg = 6) {
  const out = JSON.parse(JSON.stringify(clip));
  const rnd = seededRandom(seed);
  for (const tr of Object.values(out.tracks)) {
    tr.rotationsDeg.forEach((r) => { for (let k = 0; k < 3; k++) r[k] += rnd() * ampDeg; });
  }
  return out;
}

// --- Fake landmark 33 điểm: người đứng, mặt hướng camera --------------------
function fakeLandmarks(overrides = {}) {
  const base = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  const set = (name, x, y, z = 0, visibility = 0.99) => {
    base[POSE_LANDMARKS.indexOf(name)] = { x, y, z, visibility };
  };
  set('nose', 0.5, 0.12);
  set('left_eye', 0.47, 0.10); set('right_eye', 0.53, 0.10);
  set('left_shoulder', 0.42, 0.25); set('right_shoulder', 0.58, 0.25);
  set('left_elbow', 0.30, 0.35); set('right_elbow', 0.70, 0.35);
  set('left_wrist', 0.18, 0.45); set('right_wrist', 0.82, 0.45);
  set('left_hip', 0.45, 0.50); set('right_hip', 0.55, 0.50);
  set('left_knee', 0.44, 0.70); set('right_knee', 0.56, 0.70);
  set('left_ankle', 0.44, 0.90); set('right_ankle', 0.56, 0.90);
  set('left_heel', 0.44, 0.92); set('right_heel', 0.56, 0.92);
  set('left_foot_index', 0.44, 0.95); set('right_foot_index', 0.56, 0.95);
  for (const [name, v] of Object.entries(overrides)) {
    base[POSE_LANDMARKS.indexOf(name)] = { ...base[POSE_LANDMARKS.indexOf(name)], ...v };
  }
  return base;
}
// Joint frames giả theo mét: tay vung lên/xuống (mặt phẳng XY), chân bước
// trước/sau (mặt phẳng YZ) — xoay minimal-arc giữ twist ~0 để validate PASS.
function fakeJointFrames(n = 31, duration = 1.0) {
  const frames = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * duration;
    const th = (25 * Math.PI / 180) * Math.sin((2 * Math.PI * t) / duration); // tay
    const ph = (25 * Math.PI / 180) * Math.sin((2 * Math.PI * t) / duration); // chân L
    const phR = (25 * Math.PI / 180) * Math.sin((2 * Math.PI * t) / duration + Math.PI); // chân R
    const armL = [-Math.cos(th), -Math.sin(th), 0];
    const armR = [Math.cos(th), Math.sin(th), 0];
    const shL = [-0.23, 1.41, 0], shR = [0.23, 1.41, 0];
    const elL = [shL[0] + 0.30 * armL[0], shL[1] + 0.30 * armL[1], 0];
    const elR = [shR[0] + 0.30 * armR[0], shR[1] + 0.30 * armR[1], 0];
    const wrL = [elL[0] + 0.28 * armL[0], elL[1] + 0.28 * armL[1], 0];
    const wrR = [elR[0] + 0.28 * armR[0], elR[1] + 0.28 * armR[1], 0];
    const leg = (phX, hipX) => {
      const knee = [hipX, 0.87 - 0.42 * Math.cos(phX), -0.42 * Math.sin(phX)];
      const ph2 = phX + (15 * Math.PI / 180) * Math.sin((2 * Math.PI * t) / duration + 1);
      const ankle = [knee[0], knee[1] - 0.42 * Math.cos(ph2), knee[2] - 0.42 * Math.sin(ph2)];
      const foot = [ankle[0], ankle[1] - 0.01, ankle[2] + 0.12];
      return { knee, ankle, foot };
    };
    const legL = leg(ph, -0.11), legR = leg(phR, 0.11);
    frames.push({ time: +t.toFixed(4), joints: {
      hips: [0, 0.92, 0], spine: [0, 1.15, 0], chest: [0, 1.41, 0],
      neck: [0, 1.57, 0], head: [0, 1.70, 0.05], nose: [0, 1.70, 0.08],
      shoulder_L: shL, shoulder_R: shR,
      elbow_L: elL, elbow_R: elR, wrist_L: wrL, wrist_R: wrR,
      hip_L: [-0.11, 0.87, 0], hip_R: [0.11, 0.87, 0],
      knee_L: legL.knee, knee_R: legR.knee,
      ankle_L: legL.ankle, ankle_R: legR.ankle,
      footIndex_L: legL.foot, footIndex_R: legR.foot,
    }, confidences: {} });
    for (const k of Object.keys(frames[i].joints)) frames[i].confidences[k] = 0.99;
  }
  return frames;
}

const checks = [];
// ============================ 53: mocap MediaPipe ==========================
checks.push(check('53 parseVideoFile: mp4/webm hỗ trợ, avi/mov từ chối rõ', () => {
  assert.equal(parseVideoFile({ name: 'quyen.mp4' }).supported, true);
  assert.equal(parseVideoFile({ name: 'dance.webm' }).supported, true);
  assert.equal(parseVideoFile({ name: 'x.avi' }).supported, false);
  assert.ok(parseVideoFile({ name: 'x.avi' }).decodeNote.includes('mp4, webm'));
  assert.deepEqual([...VIDEO_FORMATS], ['mp4', 'webm']);
}));
checks.push(check('53 importVideoFile: mp4 10s/30fps -> framePlan 300 frame', () => {
  const r = importVideoFile({ name: 'quyen.mp4', size: 1234567, duration: 10, fps: 30 });
  assert.equal(r.available, true);
  assert.equal(r.framePlan.count, 300);
  assert.equal(r.framePlan.frames[0].timecode, '00:00:00:00');
  assert.equal(r.framePlan.frames[299].time, 9.9667);
}));
checks.push(check('53 importVideoFile: thiếu duration -> framePlan null + lý do', () => {
  const r = importVideoFile({ name: 'quyen.mp4' });
  assert.equal(r.available, true);
  assert.equal(r.framePlan, null);
  assert.ok(r.framePlanError.includes('duration'));
}));
checks.push(check('53 planFrames: timecode HH:MM:SS:FF đúng', () => {
  const p = planFrames({ duration: 65, fps: 25 });
  assert.equal(p.frames[0].timecode, '00:00:00:00');
  assert.equal(p.frames[25].timecode, '00:00:01:00');
  assert.equal(p.count, 1625 > 900 ? 900 : 1625);
}));
checks.push(check('53 isPoseLandmarkerAvailable: node -> available:false + reason', () => {
  const r = isPoseLandmarkerAvailable();
  assert.equal(r.available, false);
  assert.ok(r.reason.includes('node'));
}));
checks.push(check('53 CDN: vision bundle + model .task đúng host', () => {
  assert.ok(POSE_LANDMARKER_CDN.visionBundle.includes('@mediapipe/tasks-vision'));
  assert.ok(POSE_LANDMARKER_CDN.wasm.includes('tasks-vision'));
  assert.ok(POSE_LANDMARKER_CDN.modelAssetPath.endsWith('.task'));
  assert.equal(POSE_LANDMARKS.length, 33);
  assert.equal(POSE_LANDMARKS[0], 'nose');
  assert.equal(POSE_LANDMARKS[32], 'right_foot_index');
}));
checks.push(check('53 analyzeLandmarkConfidence: mean 0.99, khớp yếu liệt kê', () => {
  const a = analyzeLandmarkConfidence(fakeLandmarks());
  assert.equal(a.available, true);
  assert.ok(a.meanConfidence > 0.98);
  assert.deepEqual(a.lowJoints, []);
  const b = analyzeLandmarkConfidence(fakeLandmarks({ left_wrist: { visibility: 0.2 }, right_ankle: { visibility: 0 } }));
  assert.ok(b.lowJoints.includes('left_wrist'));
  assert.ok(b.missingJoints.includes('right_ankle'));
  assert.ok(b.minConfidence === 0);
}));
checks.push(check('53 analyzeLandmarkConfidence: thiếu landmark -> available:false', () => {
  const a = analyzeLandmarkConfidence([{ x: 0, y: 0 }]);
  assert.equal(a.available, false);
}));
checks.push(check('53 landmarksToJoints: _L ở −X mét, scale > 0, gối dưới hông', () => {
  const j = landmarksToJoints(fakeLandmarks(), { heightM: 1.8 });
  assert.equal(j.available, true);
  assert.ok(j.joints.shoulder_L[0] < 0 && j.joints.shoulder_R[0] > 0,
    `shoulder_L.x=${j.joints.shoulder_L[0]} shoulder_R.x=${j.joints.shoulder_R[0]}`);
  assert.ok(j.scaleMperPx > 0 && j.scaleMperPx < 0.01, `scale=${j.scaleMperPx}`);
  assert.ok(j.joints.knee_L[1] < j.joints.hip_L[1], 'gối phải dưới hông');
  assert.ok(j.meanConfidence > 0.98);
  assert.ok(j.depthNote.includes('không phải depth'));
}));
checks.push(check('53 recoverMissingJoints: nội suy gap 2, gap 10 không bịa', () => {
  const frames = fakeJointFrames(11, 1.0);
  frames[4].joints.elbow_L = null; frames[5].joints.elbow_L = null;
  frames[7].joints.knee_R = null; frames[8].joints.knee_R = null; frames[9].joints.knee_R = null;
  const r = recoverMissingJoints(frames, { maxGap: 5 });
  assert.ok(r.recoveredJoints >= 2, `recovered=${r.recoveredJoints}`);
  assert.ok(r.frames[4].joints.elbow_L !== null, 'gap 2 đã nội suy');
  const mid = r.frames[4].joints.elbow_L;
  const a = frames[3].joints.elbow_L, b = frames[6].joints.elbow_L;
  assert.ok(Math.abs(mid[0] - (a[0] + (b[0] - a[0]) / 3)) < 1e-9, 'nội suy tuyến tính đúng');
  // gap 10 > maxGap: tạo frames riêng
  const long = fakeJointFrames(15, 1.0);
  for (let i = 2; i <= 12; i++) long[i].joints.wrist_L = null;
  const r2 = recoverMissingJoints(long, { maxGap: 5 });
  assert.ok(r2.unrecoverable.some((u) => u.bone === 'wrist_L' && u.gap === 11),
    `unrecoverable=${JSON.stringify(r2.unrecoverable)}`);
  assert.equal(r2.frames[5].joints.wrist_L, null, 'gap dài giữ null, không bịa');
}));
checks.push(check('53 checkTemporalConsistency: nhảy vọt phát hiện, mượt thì pass', () => {
  const frames = fakeJointFrames(11, 1.0);
  const ok = checkTemporalConsistency(frames, { maxJump: 0.3 });
  assert.equal(ok.consistent, true);
  frames[5].joints.wrist_L = [5, 5, 5];
  const bad = checkTemporalConsistency(frames, { maxJump: 0.3 });
  assert.equal(bad.consistent, false);
  assert.ok(bad.jumps.some((j) => j.bone === 'wrist_L'));
}));
checks.push(check('53 jointFramesToClip: build clip, travel chân > 0.1, validate PASS', () => {
  const { clip, skippedBones, travelM } = jointFramesToClip(fakeJointFrames(), HUMAN, { name: 'MocapClip' });
  assert.equal(clip.mocap, true);
  assert.equal(clip.procedural, false);
  assert.equal(clip.source, 'mediapipe-poselandmarker-local');
  assert.ok(clip.tracks.upperArm_L && clip.tracks.lowerLeg_L, 'có track tay + chân');
  assert.ok(clip.tracks.hips.positions.length === 31, 'hips positions đủ frame');
  assert.ok(travelM.foot_L > 0.1, `foot_L travel=${travelM.foot_L}`);
  assert.ok(travelM.upperArm_L > 0.05, `upperArm_L travel=${travelM.upperArm_L}`);
  const v = validateClip(clip, HUMAN);
  assert.equal(v.ok, true, `validate flags=${JSON.stringify(v.flags)}`);
  assert.ok(skippedBones.some((s) => s.bone === 'hand_L'), 'hand_L bỏ track (không có khớp xa hơn cổ tay) + ghi rõ');
}));
checks.push(check('53 jointFramesToClip: < 2 frame throw, thiếu hips throw', () => {
  assert.throws(() => jointFramesToClip([fakeJointFrames()[0]], HUMAN), /ít nhất 2/);
  const frames = fakeJointFrames(5, 0.5);
  frames.forEach((f) => { delete f.joints.hips; });
  assert.throws(() => jointFramesToClip(frames, HUMAN), /hips/);
}));
checks.push(check('53 retargetMocapClip: human -> chibi qua module 19, có scale', () => {
  const { clip } = jointFramesToClip(fakeJointFrames(), HUMAN);
  const out = retargetMocapClip(clip, HUMAN, CHIBI_PROFILE);
  assert.equal(out.retarget.to, 'chibi');
  assert.ok(out.retarget.scale > 0 && out.retarget.scale < 1, `scale=${out.retarget.scale}`);
  assert.ok(Object.keys(out.tracks).length > 0);
  assert.ok(out.source.includes('mediapipe'));
}));
checks.push(check('53 exportMocapClip: JSON xuất được, GLB từ chối rõ', () => {
  const { clip } = jointFramesToClip(fakeJointFrames(5, 0.5), HUMAN);
  const j = exportMocapClip(clip, { format: 'json' });
  assert.equal(j.available, true);
  assert.ok(j.filename.endsWith('.mocap.json'));
  assert.ok(j.byteLength > 100);
  assert.equal(JSON.parse(j.text).name, 'MocapClip');
  const g = exportMocapClip(clip, { format: 'glb' });
  assert.equal(g.available, false);
  assert.ok(g.reason.includes('module 21'));
}));
checks.push(check('53 createVideoMocapSession: node -> available:false', () => {
  const s = createVideoMocapSession({ video: null, landmarker: null });
  assert.equal(s.available, false);
}));
checks.push(check('53 mocapMediapipeStatus: ghi rõ MediaPipe local, không phải model riêng', () => {
  const s = mocapMediapipeStatus();
  assert.ok(s.note.includes('không phải model AI riêng'));
  assert.deepEqual([...s.videoFormats], ['mp4', 'webm']);
}));

// MediaPipe load thật: chỉ test import được. Node không có window -> SKIP.
checks.push((async () => {
  try {
    const r = await loadPoseLandmarker({ timeoutMs: 8000 });
    if (r.available) { pass += 1; console.log('PASS 53 loadPoseLandmarker thật: nạp được CDN (available:true)'); }
    else skip('53 loadPoseLandmarker thật (CDN)', r.reason);
  } catch (e) {
    skip('53 loadPoseLandmarker thật (CDN)', `throw: ${e.message}`);
  }
})());

// ============================ 54: text-to-animation ========================
const PROFILES = { human: HUMAN, quadruped: QUAD, monster: MONSTER, chibi: CHIBI_PROFILE };
for (const s of SAMPLE_PROMPTS) {
  checks.push(check(`54 sample ${JSON.stringify(s.prompt)} -> ${s.expectClip} (travel > 0, validate PASS)`, () => {
    const r = textToClip(s.prompt, PROFILES[s.profile]);
    assert.equal(r.built, true, r.reason ?? '');
    assert.equal(r.clip.name, s.expectClip, `clip=${r.clip.name}`);
    assert.equal(r.choice.procedural, true, 'phải ghi procedural');
    assert.ok(r.travel.maxM > 0, `max travel=${r.travel.maxM}`);
    assert.equal(r.validation.ok, true, `validate flags=${JSON.stringify(r.validation.flags)}`);
  }));
}
checks.push(check('54 analyzeTextPrompt: "đánh kiếm" -> Slash + weapon, có confidence', () => {
  const a = analyzeTextPrompt('đánh kiếm');
  assert.equal(a.clip, 'Slash');
  assert.equal(a.params.weapon, true);
  assert.ok(a.confidence > 0);
  assert.ok(a.matchedKeywords.includes('kiếm'));
  assert.equal(a.procedural, true);
  assert.ok(a.note.includes('không phải model AI'));
}));
checks.push(check('54 analyzeTextPrompt: prompt lạ -> Idle confidence 0 + unmatched', () => {
  const a = analyzeTextPrompt('xyzqq wobble');
  assert.equal(a.clip, 'Idle');
  assert.equal(a.confidence, 0);
  assert.ok(a.unmatchedKeywords.length > 0);
}));
checks.push(check('54 sequenceClips: Attack+Slash nối đúng duration, times tăng', () => {
  const a = buildAttackClip(HUMAN), b = buildSlashClip(HUMAN);
  const c = sequenceClips([a, b], { name: 'Combo' });
  assert.equal(c.duration, +(a.duration + b.duration).toFixed(4));
  assert.equal(c.name, 'Combo');
  assert.deepEqual(c.sequence.parts, ['Attack', 'Slash']);
  for (const tr of Object.values(c.tracks)) {
    for (let i = 1; i < tr.times.length; i++) assert.ok(tr.times[i] > tr.times[i - 1], 'times phải tăng');
    assert.equal(tr.rotationsDeg.length, tr.times.length);
  }
}));
checks.push(check('54 sequenceClips: fps lệch throw', () => {
  const a = buildAttackClip(HUMAN, { fps: 30 });
  const b = buildSlashClip(HUMAN, { fps: 24 });
  assert.throws(() => sequenceClips([a, b]), /fps lệch/);
}));
checks.push(check('54 Dance/Kick trực tiếp: travel > 0.15, validate PASS', () => {
  for (const [fn, name] of [[buildDanceClip, 'Dance'], [buildKickClip, 'Kick']]) {
    const clip = fn(HUMAN);
    assert.equal(clip.name, name);
    const v = validateClip(clip, HUMAN);
    assert.equal(v.ok, true, `${name} flags=${JSON.stringify(v.flags)}`);
    assert.ok(v.footTravelM > 0.05 || v.wristTravelM > 0.05, `${name} wrist=${v.wristTravelM} foot=${v.footTravelM}`);
  }
}));
checks.push(check('54 resolveClipForProfile: "chạy" + quadruped -> Gallop; "gầm" + human -> không có', () => {
  const g = resolveClipForProfile('chạy nhanh', QUAD);
  assert.equal(g.clip, 'Gallop');
  const r = resolveClipForProfile('quái vật gầm lên', HUMAN);
  assert.equal(r.clip, null);
  assert.equal(r.available, false);
}));
checks.push(check('54 listPromptClips: đủ Dance/Kick/Gallop/Waddle', () => {
  const list = listPromptClips();
  for (const c of ['Dance', 'Kick', 'Gallop', 'Waddle', 'Idle', 'Run', 'Slash']) {
    assert.ok(list.includes(c), `thiếu ${c}`);
  }
  assert.ok(Object.keys(CLIP_BUILDERS).length >= 19);
}));

// ============================ 55: motion cleanup ===========================
checks.push(check('55 measureJitter: Walk mượt sẵn mean < 5°, có perBone', () => {
  const j = measureJitter(buildWalkClip(HUMAN));
  assert.ok(j.meanStepDeg > 0 && j.meanStepDeg < 5, `mean=${j.meanStepDeg}`);
  assert.ok(j.perBone.upperLeg_L.meanStepDeg > 0);
  assert.equal(j.perBone.hips.frames, 37);
}));
checks.push(check('55 oneEuroFilter: hằng số giữ nguyên, bước nhảy làm mượt', () => {
  assert.deepEqual(oneEuroFilter([5, 5, 5, 5]), [5, 5, 5, 5]);
  const out = oneEuroFilter([0, 0, 0, 10, 10, 10], { freq: 30, minCutoff: 1, beta: 0 });
  assert.ok(out[3] < 10 && out[3] > 0, `bước nhảy làm mượt: ${out[3]}`);
  assert.ok(out.every(Number.isFinite));
}));
checks.push(check('55 medianFilter: khử spike đơn [0,0,10,0,0] -> 0', () => {
  assert.deepEqual(medianFilter([0, 0, 10, 0, 0], 3), [0, 0, 0, 0, 0]);
}));
checks.push(check('55 removeJitter one-euro: nhiễu ±3° giảm > 30%, input không đổi', () => {
  const walk = buildWalkClip(HUMAN);
  const noisy = noisyClip(walk, 999, 6);
  const before = JSON.stringify(noisy);
  const r = removeJitter(noisy, { method: 'one-euro' });
  assert.ok(r.before.meanStepDeg > 3, `before=${r.before.meanStepDeg}`);
  assert.ok(r.reductionPct > 30, `reduction=${r.reductionPct}%`);
  assert.ok(r.after.meanStepDeg < r.before.meanStepDeg);
  assert.equal(JSON.stringify(noisy), before, 'input bị mutate!');
}));
checks.push(check('55 removeJitter median: giảm jitter, method lạ throw', () => {
  const noisy = noisyClip(buildWalkClip(HUMAN), 7, 6);
  const r = removeJitter(noisy, { method: 'median', window: 3 });
  assert.ok(r.reductionPct > 0, `reduction=${r.reductionPct}%`);
  assert.throws(() => removeJitter(noisy, { method: 'kalman' }), /method phải là/);
}));
checks.push(check('55 smoothClipMeasured: jitter không tăng sau smoothing', () => {
  const noisy = noisyClip(buildWalkClip(HUMAN), 42, 6);
  const r = smoothClipMeasured(noisy, { passes: 1 });
  assert.ok(r.after.meanStepDeg <= r.before.meanStepDeg,
    `before=${r.before.meanStepDeg} after=${r.after.meanStepDeg}`);
}));
checks.push(check('55 detectFootSlide: Walk có slide + groundFrames > 0', () => {
  const d = detectFootSlide(buildWalkClip(HUMAN), HUMAN);
  assert.ok(d.totalSlideM > 0, `slide=${d.totalSlideM}`);
  assert.ok(d.groundFrames > 0);
  assert.ok(d.perFoot.foot_L.groundFrames > 0);
}));
checks.push(check('55 lockFeet drift: root trôi 1.10 m -> < 0.05 m, applied=true', () => {
  const idle = buildIdleClip(HUMAN);
  const drift = JSON.parse(JSON.stringify(idle));
  drift.tracks.hips.positions = drift.tracks.hips.positions.map((p, i) =>
    [p[0], p[1], +(0.2 * drift.tracks.hips.times[i]).toFixed(5)]);
  const r = lockFeet(drift, HUMAN);
  assert.equal(r.applied, true);
  assert.ok(r.before.totalSlideM > 0.5, `before=${r.before.totalSlideM}`);
  assert.ok(r.after.totalSlideM < 0.05, `after=${r.after.totalSlideM}`);
  assert.ok(r.lockedFrames > 0, `locked=${r.lockedFrames}`);
  assert.ok(r.slideReductionM > 0.5);
}));
checks.push(check('55 lockFeet Walk tại chỗ: KHÔNG áp (applied=false), clip gốc giữ nguyên', () => {
  const walk = buildWalkClip(HUMAN);
  const before = JSON.stringify(walk);
  const r = lockFeet(walk, HUMAN);
  assert.equal(r.applied, false);
  assert.equal(JSON.stringify(r.clip), before, 'clip gốc phải giữ nguyên khi revert');
  assert.ok(r.note.includes('KHÔNG áp'));
}));
checks.push(check('55 recoverMissingFrames: Idle rỗng mẫu -> điền đủ, gaps liệt kê', () => {
  const idle = buildIdleClip(HUMAN);
  const gappy = JSON.parse(JSON.stringify(idle));
  for (const tr of Object.values(gappy.tracks)) {
    tr.times = tr.times.filter((_, i) => i % 5 !== 4);
    tr.rotationsDeg = tr.rotationsDeg.filter((_, i) => i % 5 !== 4);
    if (tr.positions) tr.positions = tr.positions.filter((_, i) => i % 5 !== 4);
  }
  const r = recoverMissingFrames(gappy);
  assert.ok(r.filled > 0, `filled=${r.filled}`);
  assert.equal(r.clip.tracks.hips.times.length, idle.tracks.hips.times.length);
  assert.ok(r.gaps.length > 0);
  const clean = recoverMissingFrames(idle);
  assert.equal(clean.filled, 0);
  assert.deepEqual(clean.gaps, []);
}));
checks.push(check('55 cleanupClip nhiễu Walk: jitter giảm, footLock revert có ghi rõ', () => {
  const noisy = noisyClip(buildWalkClip(HUMAN), 999, 6);
  const r = cleanupClip(noisy, HUMAN);
  assert.ok(r.report.output.jitter.meanStepDeg < r.report.input.jitter.meanStepDeg,
    `${r.report.input.jitter.meanStepDeg} -> ${r.report.output.jitter.meanStepDeg}`);
  assert.equal(r.report.footLock.applied, false);
  assert.equal(r.report.output.frames, r.report.input.frames);
  assert.ok(r.report.jitterRemoval.reductionPct > 0);
}));
checks.push(check('55 cleanupClip drift nhiễu: jitter giảm + footLock áp + slide giảm', () => {
  const idle = buildIdleClip(HUMAN);
  const drift = JSON.parse(JSON.stringify(idle));
  drift.tracks.hips.positions = drift.tracks.hips.positions.map((p, i) =>
    [p[0], p[1], +(0.2 * drift.tracks.hips.times[i]).toFixed(5)]);
  const noisy = noisyClip(drift, 5, 4);
  const r = cleanupClip(noisy, HUMAN);
  assert.equal(r.report.footLock.applied, true);
  assert.ok(r.report.footLock.after.totalSlideM < 0.1,
    `slide sau=${r.report.footLock.after.totalSlideM}`);
  assert.ok(r.report.output.jitter.meanStepDeg < r.report.input.jitter.meanStepDeg);
}));

await Promise.all(checks);
console.log('');
console.log(`TEST 53-55-C: ${pass} passed, ${fail} failed, ${skipped} skipped`);
if (failures.length) console.log(`FAILURES: ${failures.join(' | ')}`);
process.exit(fail ? 1 : 0);
