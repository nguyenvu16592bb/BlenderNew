// tests/test-53-mobile.mjs — RIGA 2.4 (mục 1958, mobile)
// Kiểm logic session mocap cho ĐIỆN THOẠI: start/progress/cancel/error/save.
// Node-only, KHÔNG cần trình duyệt thật, không camera, không CDN:
// trình duyệt được GIẢ bằng stub (window/document/rAF/<video>/URL).
// Chạy: node tests/test-53-mobile.mjs — exit 1 khi có FAIL.
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import {
  POSE_LANDMARKS,
  sessionProgress, formatSessionStatus, MOCAP_SESSION_STEPS,
  validateVideoFileForMocap, buildClipFromFrames,
  createVideoMocapSession, runVideoMocapSession, getActiveMocapSession,
} from '../js/riga2/53-mocap-mediapipe.js';

let pass = 0, fail = 0;
const failures = [];
async function check(name, fn) {
  try { await fn(); pass += 1; console.log(`PASS ${name}`); }
  catch (e) { fail += 1; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Fake 33 landmark: người đứng, mặt hướng camera (như test-53-55-c) -----
function fakeLandmarks() {
  const base = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.99 }));
  const set = (name, x, y) => { base[POSE_LANDMARKS.indexOf(name)] = { x, y, z: 0, visibility: 0.99 }; };
  set('nose', 0.5, 0.12);
  set('left_shoulder', 0.42, 0.25); set('right_shoulder', 0.58, 0.25);
  set('left_elbow', 0.30, 0.35); set('right_elbow', 0.70, 0.35);
  set('left_wrist', 0.18, 0.45); set('right_wrist', 0.82, 0.45);
  set('left_hip', 0.45, 0.50); set('right_hip', 0.55, 0.50);
  set('left_knee', 0.44, 0.70); set('right_knee', 0.56, 0.70);
  set('left_ankle', 0.44, 0.90); set('right_ankle', 0.56, 0.90);
  set('left_heel', 0.44, 0.92); set('right_heel', 0.56, 0.92);
  set('left_foot_index', 0.44, 0.95); set('right_foot_index', 0.56, 0.95);
  return base;
}
const fakeLandmarker = { detectForVideo: () => ({ landmarks: [fakeLandmarks()] }) };
// Joint frames giả (mét): tư thế đứng, tay hơi vung theo sin để có travel.
function fakeJointFrames(n = 11, duration = 1.0) {
  const frames = [];
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * duration;
    const s = Math.sin((2 * Math.PI * t) / duration) * 0.05;
    frames.push({ time: +t.toFixed(4), joints: {
      hips: [0, 0.92, 0], spine: [0, 1.15, 0], chest: [0, 1.41, 0],
      neck: [0, 1.57, 0], head: [0, 1.70, 0.05], nose: [0, 1.70, 0.08],
      shoulder_L: [-0.23, 1.41, 0], shoulder_R: [0.23, 1.41, 0],
      elbow_L: [-0.50, 1.15 + s, 0], elbow_R: [0.50, 1.15 - s, 0],
      wrist_L: [-0.55, 0.90 + s, 0], wrist_R: [0.55, 0.90 - s, 0],
      hip_L: [-0.11, 0.87, 0], hip_R: [0.11, 0.87, 0],
      knee_L: [-0.11, 0.45, 0], knee_R: [0.11, 0.45, 0],
      ankle_L: [-0.11, 0.08, 0.02], ankle_R: [0.11, 0.08, 0.02],
      footIndex_L: [-0.11, 0.02, 0.14], footIndex_R: [0.11, 0.02, 0.14],
    }, confidences: {} });
    for (const k of Object.keys(frames[i].joints)) frames[i].confidences[k] = 0.99;
  }
  return frames;
}
// --- Stub trình duyệt (điều khiển được rAF theo tay, không dùng thời gian thật)
let rafId = 0;
const rafQueue = new Map();
function installBrowserStubs() {
  globalThis.window = {};
  globalThis.document = { createElement: (tag) => (tag === 'video' ? makeFakeVideo() : {}) };
  globalThis.requestAnimationFrame = (cb) => { const id = ++rafId; rafQueue.set(id, cb); return id; };
  globalThis.cancelAnimationFrame = (id) => { rafQueue.delete(id); };
  globalThis.URL.createObjectURL = () => 'blob:fake-video';
  globalThis.URL.revokeObjectURL = () => {};
}
function pumpRaf(nowMs) {
  const cbs = [...rafQueue.values()];
  rafQueue.clear();
  for (const cb of cbs) cb(nowMs);
}
function makeFakeVideo({ duration = 2 } = {}) {
  const handlers = {};
  const v = {
    src: '', muted: false, playsInline: false, preload: '',
    readyState: 4, currentTime: 0, duration, paused: true, ended: false,
    error: null, pauseCalls: 0, playCalls: 0, onloadedmetadata: null,
    addEventListener(type, fn) { (handlers[type] ??= []).push(fn); },
    removeEventListener(type, fn) { handlers[type] = (handlers[type] ?? []).filter((f) => f !== fn); },
    dispatch(type) { (handlers[type] ?? []).forEach((f) => f()); },
    async play() { v.playCalls += 1; v.paused = false; return undefined; },
    pause() { v.pauseCalls += 1; v.paused = true; },
  };
  return v;
}

// ============================ 1. sessionProgress ===========================
await check('mobile sessionProgress: 12/240 -> 5%, label có frame + %', () => {
  const p = sessionProgress(12, 240);
  assert.equal(p.percent, 5);
  assert.equal(p.done, 12);
  assert.equal(p.total, 240);
  assert.ok(p.label.includes('12/240') && p.label.includes('5%'), p.label);
});
await check('mobile sessionProgress: chưa biết tổng -> percent null, chỉ đếm frame', () => {
  const p = sessionProgress(7, null);
  assert.equal(p.percent, null);
  assert.equal(p.total, null);
  assert.ok(p.label.includes('7 frame'), p.label);
});
await check('mobile sessionProgress: done vượt tổng -> chặn ở 100%', () => {
  assert.equal(sessionProgress(300, 240).percent, 100);
  assert.equal(sessionProgress(0, 240).percent, 0);
});

// ============================ 2. formatSessionStatus =======================
await check('mobile formatSessionStatus: đủ bước, chữ tiếng Việt, lỗi giữ nguyên văn', () => {
  for (const step of Object.keys(MOCAP_SESSION_STEPS)) {
    const text = formatSessionStatus({ step, fileName: 'quyen.mp4', framesDone: 12, totalFrames: 240, clipName: 'MocapVideo', error: 'CDN chặn' });
    assert.ok(typeof text === 'string' && text.length > 5, `${step}: ${text}`);
  }
  assert.ok(formatSessionStatus({ step: 'detecting', framesDone: 12, totalFrames: 240 }).includes('12/240'));
  assert.ok(formatSessionStatus({ step: 'error', error: 'CDN chặn' }).includes('CDN chặn'));
  assert.ok(formatSessionStatus({ step: 'done', clipName: 'MocapVideo', framesDone: 240 }).includes('MocapVideo'));
  assert.ok(formatSessionStatus({ step: 'cancelled', framesDone: 30 }).includes('Đã hủy'));
  assert.ok(formatSessionStatus({ step: 'paused' }).includes('tạm dừng'));
});

// ============================ 3. validateVideoFileForMocap =================
await check('mobile validate file: mp4 OK; .mov từ chối + hướng dẫn iPhone; avi từ chối; chưa chọn file', () => {
  const ok = validateVideoFileForMocap({ name: 'quyen.mp4', size: 3538832, duration: 10, fps: 30 });
  assert.equal(ok.available, true);
  const mov = validateVideoFileForMocap({ name: 'IMG_1234.mov', size: 50000000 });
  assert.equal(mov.available, false);
  assert.ok(mov.reason.includes('.mov') && mov.reason.includes('Cài đặt'), mov.reason);
  assert.ok(mov.reason.includes('Tương thích nhất'), mov.reason);
  const avi = validateVideoFileForMocap({ name: 'x.avi' });
  assert.equal(avi.available, false);
  assert.ok(avi.reason.includes('mp4'));
  const none = validateVideoFileForMocap(null);
  assert.equal(none.available, false);
  assert.ok(none.reason.includes('Chưa chọn'));
});
await check('mobile validate file: file >100MB có cảnh báo, không chặn', () => {
  const r = validateVideoFileForMocap({ name: 'dai.mp4', size: 150 * 1048576, duration: 90 });
  assert.equal(r.available, true);
  assert.ok(r.warnings.length >= 1 && r.warnings.some((w) => w.includes('lớn')));
});

// ============================ 4. buildClipFromFrames =======================
await check('mobile buildClipFromFrames: frames giả -> clip mocap + export JSON tải được', () => {
  const b = buildClipFromFrames(fakeJointFrames(), HUMAN, { name: 'MocapVideo', fps: 30 });
  assert.equal(b.available, true);
  assert.equal(b.clip.mocap, true);
  assert.equal(b.clip.procedural, false);
  assert.ok(b.clip.tracks.upperArm_L && b.clip.tracks.lowerLeg_L, 'có track tay + chân');
  assert.equal(b.export.available, true);
  assert.ok(b.export.filename.endsWith('.mocap.json'));
  assert.ok(b.export.byteLength > 100);
  assert.equal(JSON.parse(b.export.text).name, 'MocapVideo');
  assert.equal(b.framesUsed, 11);
});
await check('mobile buildClipFromFrames: 0-1 frame -> available:false + lý do (không throw)', () => {
  const b0 = buildClipFromFrames([], HUMAN);
  assert.equal(b0.available, false);
  assert.ok(b0.reason.includes('2 frame'));
  const b1 = buildClipFromFrames(fakeJointFrames(1), HUMAN);
  assert.equal(b1.available, false);
  const b2 = buildClipFromFrames(fakeJointFrames(), null);
  assert.equal(b2.available, false);
  assert.ok(b2.reason.includes('profile'));
});

// ============================ 5. runVideoMocapSession (node, chưa có browser)
await check('mobile runVideoMocapSession node: file .mov -> lỗi ngay, onStatus nhận step error', async () => {
  const seen = [];
  const r = await runVideoMocapSession({ file: { name: 'IMG_1.mov' }, profile: HUMAN, onStatus: (s) => seen.push(s) });
  assert.equal(r.available, false);
  assert.ok(r.reason.includes('.mov'), r.reason);
  assert.ok(seen.some((s) => s.step === 'error' && s.text.includes('.mov')), JSON.stringify(seen));
});
await check('mobile runVideoMocapSession node: mp4 hợp lệ nhưng không có trình duyệt -> lỗi rõ', async () => {
  const seen = [];
  const r = await runVideoMocapSession({ file: { name: 'quyen.mp4', duration: 10 }, profile: HUMAN, onStatus: (s) => seen.push(s) });
  assert.equal(r.available, false);
  assert.ok(r.reason.includes('trình duyệt'), r.reason);
  assert.ok(seen.some((s) => s.step === 'error'));
});

// ============================ 6. Session thật với stub browser ==============
installBrowserStubs();

await check('mobile session start/progress: bấm là chạy, onProgress có % + tên bước, onFrame cũ vẫn gọi', async () => {
  const video = makeFakeVideo({ duration: 2 });
  await video.play();
  const progress = [];
  const frames = [];
  const s = createVideoMocapSession({ video, landmarker: fakeLandmarker, sampleFps: 30, totalFrames: 60,
    onFrame: (f, n) => { if (f) frames.push(n); },
    onProgress: (p) => progress.push(p) });
  assert.equal(s.available, true);
  assert.equal(typeof s.cancel, 'function');
  assert.equal(typeof s.promise, 'object');
  let now = 100;
  for (let i = 0; i < 10; i++) { now += 50; video.currentTime = +(video.currentTime + 1 / 30).toFixed(4); pumpRaf(now); }
  assert.ok(frames.length >= 5, `frames=${frames.length}`);
  assert.ok(progress.length >= 5, `progress events=${progress.length}`);
  const last = progress[progress.length - 1];
  assert.ok(last.percent != null && last.percent > 0 && last.percent <= 100, `percent=${last.percent}`);
  assert.equal(last.step, 'detecting');
  assert.ok(last.label.includes('frame'), last.label);
  assert.ok(typeof last.elapsedMs === 'number');
  s.cancel();
  await s.promise;
});

await check('mobile session cancel: hủy giữa chừng -> promise cancelled, video pause, không thêm frame', async () => {
  const video = makeFakeVideo({ duration: 10 });
  await video.play();
  const progress = [];
  const s = createVideoMocapSession({ video, landmarker: fakeLandmarker, sampleFps: 30, totalFrames: 300,
    onProgress: (p) => progress.push(p) });
  let now = 100;
  for (let i = 0; i < 6; i++) { now += 50; video.currentTime = +(video.currentTime + 1 / 30).toFixed(4); pumpRaf(now); }
  const framesBefore = s.getFrames().length;
  assert.ok(framesBefore >= 3, `framesBefore=${framesBefore}`);
  const cancelled = s.cancel('User bấm Hủy.');
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(video.pauseCalls >= 1, true, 'cancel phải pause video');
  const res = await s.promise;
  assert.equal(res.status, 'cancelled');
  assert.equal(s.getState().status, 'cancelled');
  const progressAfterCancel = progress.length;
  for (let i = 0; i < 5; i++) { now += 50; video.currentTime += 1 / 30; pumpRaf(now); }
  assert.equal(s.getFrames().length, framesBefore, 'sau hủy không thêm frame');
  assert.equal(progress.length, progressAfterCancel, 'sau hủy không thêm progress');
});

await check('mobile session done: video chạy hết -> promise done, đủ frame, stop() cũ vẫn trả {frames}', async () => {
  const video = makeFakeVideo({ duration: 2 });
  await video.play();
  let doneFrames = null;
  const s = createVideoMocapSession({ video, landmarker: fakeLandmarker, sampleFps: 30, totalFrames: 60,
    onDone: (frames) => { doneFrames = frames.length; } });
  let now = 100;
  for (let i = 0; i < 8; i++) { now += 50; video.currentTime = +(video.currentTime + 1 / 30).toFixed(4); pumpRaf(now); }
  video.ended = true; video.paused = true;
  pumpRaf(now + 50);
  const res = await s.promise;
  assert.equal(res.status, 'done');
  assert.ok(res.frames.length >= 5, `frames=${res.frames.length}`);
  assert.equal(doneFrames, res.frames.length);
  assert.equal(s.getState().status, 'done');
  const stopped = s.stop();
  assert.equal(stopped.frames, res.frames.length, 'stop() cũ vẫn trả {frames}');
});

await check('mobile session error: landmarker throw -> onError + promise error, không treo', async () => {
  const video = makeFakeVideo({ duration: 2 });
  await video.play();
  const errors = [];
  const bad = { detectForVideo: () => { throw new Error('WASM lỗi'); } };
  const s = createVideoMocapSession({ video, landmarker: bad, sampleFps: 30,
    onError: (e) => errors.push(e), onFrame: (f, n, e) => { if (e) errors.push(e); } });
  pumpRaf(200);
  const res = await Promise.race([s.promise, sleep(2000).then(() => ({ status: 'TIMEOUT' }))]);
  assert.notEqual(res.status, 'TIMEOUT', 'promise phải settle, không treo');
  assert.equal(res.status, 'error');
  assert.ok(errors.length >= 1, 'onError/onFrame(null,n,e) phải được gọi');
  assert.equal(s.getState().status, 'error');
});

await check('mobile session paused: video pause giữa chừng -> progress báo paused, không chết', async () => {
  const video = makeFakeVideo({ duration: 5 });
  await video.play();
  const steps = [];
  const s = createVideoMocapSession({ video, landmarker: fakeLandmarker, sampleFps: 30, totalFrames: 150,
    onProgress: (p) => steps.push(p.step) });
  let now = 100;
  for (let i = 0; i < 4; i++) { now += 50; video.currentTime += 1 / 30; pumpRaf(now); }
  video.pause();
  for (let i = 0; i < 12; i++) { now += 600; pumpRaf(now); } // pause 7,2 s giả lập
  assert.ok(steps.includes('paused'), `steps=${[...new Set(steps)].join(',')}`);
  assert.equal(s.getState().status, 'running', 'session vẫn sống khi video pause');
  assert.equal(s.getState().step, 'paused');
  s.cancel();
  await s.promise;
});

// ============================ 7. runVideoMocapSession trọn gói (stub) =======
await check('mobile runVideoMocapSession: file mp4 + landmarker giả -> done, clip + export, onStatus đủ bước', async () => {
  const seen = [];
  const video = makeFakeVideo({ duration: 2 });
  const run = await runVideoMocapSession({
    file: { name: 'quyen.mp4', size: 3538832, duration: 2, fps: 30 },
    landmarker: fakeLandmarker, profile: HUMAN, video,
    onStatus: (s) => seen.push(s),
  });
  assert.equal(run.available, true, run.reason ?? '');
  assert.equal(typeof run.cancel, 'function');
  assert.equal(getActiveMocapSession(), run.controller, 'đang chạy thì active session phải trỏ đúng controller');
  // Video giả không tự tăng currentTime: đẩy tay trong lúc session chạy.
  let now = 1000;
  const driver = setInterval(() => {
    now += 50;
    if (!video.ended) video.currentTime = +(video.currentTime + 1 / 30).toFixed(4);
    pumpRaf(now);
  }, 5);
  await sleep(120);
  video.ended = true; video.paused = true;
  video.dispatch('ended');
  pumpRaf(now + 100);
  clearInterval(driver);
  const res = await Promise.race([run.promise, sleep(3000).then(() => ({ status: 'TIMEOUT' }))]);
  assert.notEqual(res.status, 'TIMEOUT', 'run.promise phải settle');
  assert.equal(res.status, 'done', res.reason ?? '');
  assert.equal(res.available, true);
  assert.ok(res.clip && res.clip.mocap === true, 'có clip mocap');
  assert.ok(res.clip.tracks.upperArm_L, 'clip có track tay');
  assert.ok(res.export && res.export.filename.endsWith('.mocap.json'), 'clip export được JSON');
  assert.ok(res.frames >= 2, `frames=${res.frames}`);
  const steps = seen.map((s) => s.step);
  for (const need of ['validating', 'loading-model', 'reading-video', 'detecting', 'building-clip', 'done']) {
    assert.ok(steps.includes(need), `thiếu bước ${need} trong [${steps.join(',')}]`);
  }
  const det = seen.find((s) => s.step === 'detecting');
  assert.ok(det && det.text.includes('frame'), `detecting phải có chữ frame: ${det?.text}`);
  assert.ok(seen.every((s) => typeof s.text === 'string' && s.text.length > 0), 'mọi status đều có text panel');
  assert.equal(getActiveMocapSession(), null, 'xong thì active session phải null');
});

await check('mobile runVideoMocapSession: bấm đúp -> phiên 2 bị chặn, hủy phiên 1 xong thì chạy lại được', async () => {
  const video1 = makeFakeVideo({ duration: 30 });
  const run1 = await runVideoMocapSession({
    file: { name: 'a.mp4', duration: 30 }, landmarker: fakeLandmarker, profile: HUMAN, video: video1,
    onStatus: () => {},
  });
  assert.equal(run1.available, true);
  const run2 = await runVideoMocapSession({
    file: { name: 'b.mp4', duration: 30 }, landmarker: fakeLandmarker, profile: HUMAN, video: makeFakeVideo({ duration: 30 }),
    onStatus: () => {},
  });
  assert.equal(run2.available, false);
  assert.ok(run2.reason.includes('Đang chạy 1 phiên'), run2.reason);
  run1.cancel();
  const res1 = await run1.promise;
  assert.equal(res1.status, 'cancelled');
  assert.equal(getActiveMocapSession(), null);
  const video3 = makeFakeVideo({ duration: 2 });
  const run3 = await runVideoMocapSession({
    file: { name: 'c.mp4', duration: 2 }, landmarker: fakeLandmarker, profile: HUMAN, video: video3,
    onStatus: () => {},
  });
  assert.equal(run3.available, true, 'sau khi hủy phải chạy phiên mới được');
  run3.cancel();
  await run3.promise;
});

await check('mobile runVideoMocapSession: loadLandmarker fail -> lỗi rõ, không treo, dọn active', async () => {
  const seen = [];
  const run = await runVideoMocapSession({
    file: { name: 'quyen.mp4', duration: 10 },
    loadLandmarker: async () => ({ available: false, reason: 'CDN chặn/offline' }),
    profile: HUMAN, video: makeFakeVideo({ duration: 10 }),
    onStatus: (s) => seen.push(s),
  });
  assert.equal(run.available, false);
  assert.ok(run.reason.includes('CDN'), run.reason);
  assert.ok(seen.some((s) => s.step === 'error' && s.text.includes('CDN')));
  assert.equal(getActiveMocapSession(), null);
});

await check('mobile runVideoMocapSession: video không phát được (play throw) -> lỗi autoplay rõ', async () => {
  const video = makeFakeVideo({ duration: 10 });
  video.play = async () => { throw new Error('play() failed: NotAllowedError'); };
  const run = await runVideoMocapSession({
    file: { name: 'quyen.mp4', duration: 10 }, landmarker: fakeLandmarker, profile: HUMAN, video,
    onStatus: () => {},
  });
  assert.equal(run.available, false);
  assert.ok(run.reason.includes('không phát được'), run.reason);
});

console.log('');
console.log(`TEST 53-MOBILE: ${pass} passed, ${fail} failed`);
if (failures.length) console.log(`FAILURES: ${failures.join(' | ')}`);
process.exit(fail ? 1 : 0);
