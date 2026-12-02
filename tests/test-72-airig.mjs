// tests/test-72-airig.mjs — RIGA 2.4 nhom A1 (muc 195 + 198)
// (a) 198 Mesh-Based Rig: do vertex that tren mesh TONG HOP co ground truth
//     biet truoc (T-pose, cao 1.8 m, ti le khac CesiumMan) — mesh that
//     CesiumMan.glb (3.273 vertex, ground truth tu skin) chi dung o probe
//     ngoai repo (docs/riga24-ai-rig-195-198.md), khong dua GLB vao repo.
// (b) 195 AI-Assisted Rig: mapping landmark MediaPipe -> xuong (thuan);
//     model load that: neu CDN/model khong nap duoc trong node thi SKIP
//     co ly do, KHONG fail gia, KHONG tu ket luan ✅.
// Chay: node tests/test-72-airig.mjs — exit 1 khi co FAIL (SKIP khong tinh).
import assert from 'node:assert/strict';

import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { measureLandmarks } from '../js/riga2/07-measure-landmarks.js';
import {
  measureFromVertices, meshBasedRig, compareVertexVsBbox,
  boundsFromPositions,
} from '../js/riga2/72-mesh-rig.js';
import {
  poseLandmarksToBoneSuggestions, aiAssistStatus,
} from '../js/riga2/72-ai-rig.js';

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
// LCG xac dinh (khong dung Math.random — test phai lap lai duoc).
function seededRandom(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

// --- Mesh tong hop: humanoid T-pose, cao 1.8 m (_L o -X, quy uoc 07) ------
// Capsule / sphere / ellipsoid / box lay mau be mat co dinh huong.
// Co tay thon (r 0.032) giua cang tay (0.045) va ban tay (rong hon co tay)
// de radius-profile tim duoc cuc tieu co tay; dui (0.075) day hon
// bap chan (0.055) de tim goi.
function buildSyntheticHumanoid() {
  const rnd = seededRandom(20261202);
  const pts = [];
  const push = (x, y, z) => pts.push(x, y, z);
  function capsule(a, b, r, count) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = Math.hypot(...d) || 1;
    const u = [d[0] / len, d[1] / len, d[2] / len];
    // 2 vector vuong goc voi u
    const tmp = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const v1 = [u[1] * tmp[2] - u[2] * tmp[1], u[2] * tmp[0] - u[0] * tmp[2], u[0] * tmp[1] - u[1] * tmp[0]];
    const l1 = Math.hypot(...v1) || 1; v1[0] /= l1; v1[1] /= l1; v1[2] /= l1;
    const v2 = [u[1] * v1[2] - u[2] * v1[1], u[2] * v1[0] - u[0] * v1[2], u[0] * v1[1] - u[1] * v1[0]];
    for (let i = 0; i < count; i++) {
      const t = rnd();
      const th = rnd() * Math.PI * 2;
      const cx = a[0] + d[0] * t, cy = a[1] + d[1] * t, cz = a[2] + d[2] * t;
      const co = Math.cos(th), si = Math.sin(th);
      push(cx + r * (co * v1[0] + si * v2[0]), cy + r * (co * v1[1] + si * v2[1]), cz + r * (co * v1[2] + si * v2[2]));
    }
  }
  function sphere(c, r, count) {
    for (let i = 0; i < count; i++) {
      const th = rnd() * Math.PI * 2;
      const ph = Math.acos(2 * rnd() - 1);
      push(c[0] + r * Math.sin(ph) * Math.cos(th), c[1] + r * Math.cos(ph), c[2] + r * Math.sin(ph) * Math.sin(th));
    }
  }
  function torsoEllipsoid(count) {
    for (let i = 0; i < count; i++) {
      const y = 0.95 + rnd() * 0.55;
      const th = rnd() * Math.PI * 2;
      push(0.19 * Math.cos(th), y, 0.12 * Math.sin(th));
    }
  }
  function box(c, hx, hy, hz, count) {
    for (let i = 0; i < count; i++) {
      const face = Math.floor(rnd() * 6);
      const u = (rnd() * 2 - 1), v = (rnd() * 2 - 1);
      if (face === 0) push(c[0] + hx, c[1] + u * hy, c[2] + v * hz);
      else if (face === 1) push(c[0] - hx, c[1] + u * hy, c[2] + v * hz);
      else if (face === 2) push(c[0] + u * hx, c[1] + hy, c[2] + v * hz);
      else if (face === 3) push(c[0] + u * hx, c[1] - hy, c[2] + v * hz);
      else if (face === 4) push(c[0] + u * hx, c[1] + v * hy, c[2] + hz);
      else push(c[0] + u * hx, c[1] + v * hy, c[2] - hz);
    }
  }
  sphere([0, 1.71, 0], 0.11, 700); // dau
  capsule([0, 1.50, 0], [0, 1.60, 0], 0.05, 200); // co
  torsoEllipsoid(2500); // than y 0.95..1.50
  for (const s of [-1, 1]) {
    capsule([s * 0.21, 1.50, 0], [s * 0.46, 1.50, 0], 0.055, 700); // canh tay
    capsule([s * 0.46, 1.50, 0], [s * 0.60, 1.50, 0], 0.045, 500); // cang tay
    capsule([s * 0.60, 1.50, 0], [s * 0.69, 1.50, 0], 0.032, 400); // co tay thon
    box([s * 0.78, 1.50, 0], 0.09, 0.02, 0.06, 500); // ban tay
    capsule([s * 0.10, 0.95, 0], [s * 0.10, 0.50, 0.01], 0.075, 800); // dui
    capsule([s * 0.10, 0.50, 0.01], [s * 0.10, 0.08, 0], 0.055, 700); // bap chan
    box([s * 0.10, 0.03, 0.055], 0.05, 0.03, 0.105, 400); // ban chan
  }
  return { positions: new Float32Array(pts), count: pts.length / 3 };
}

const SYNTH_TRUTH = {
  shoulder_L: [-0.21, 1.50, 0], shoulder_R: [0.21, 1.50, 0],
  elbow_L: [-0.46, 1.50, 0], elbow_R: [0.46, 1.50, 0],
  wrist_L: [-0.69, 1.50, 0], wrist_R: [0.69, 1.50, 0],
  hip_L: [-0.10, 0.95, 0], hip_R: [0.10, 0.95, 0],
  knee_L: [-0.10, 0.50, 0.01], knee_R: [0.10, 0.50, 0.01],
  ankle_L: [-0.10, 0.08, 0], ankle_R: [0.10, 0.08, 0],
  foot_L: [-0.10, 0.02, 0.04], foot_R: [0.10, 0.02, 0.04],
  toe_L: [-0.10, 0.02, 0.16], toe_R: [0.10, 0.02, 0.16],
  hipsCenter: [0, 1.00, 0], spine: [0, 1.22, 0], chest: [0, 1.50, 0],
  neck: [0, 1.57, 0], headCenter: [0, 1.71, 0], headTop: [0, 1.82, 0],
};
const SYNTH_KEYS = Object.keys(SYNTH_TRUTH);

function errMm(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1000; }

const mesh = buildSyntheticHumanoid();
const m = measureFromVertices(mesh.positions);

// --- (a) 198: do vertex that tren mesh tong hop ------------------------------
await check('72 boundsFromPositions: bbox + vertexCount dung', () => {
  const B = boundsFromPositions(mesh.positions);
  assert.equal(B.vertexCount, mesh.count);
  assert.ok(Math.abs((B.max[1] - B.min[1]) - 1.82) < 0.01, `cao ${B.max[1] - B.min[1]}`);
  assert.equal(B.min[1], 0);
});

await check('72 measureFromVertices: ok + du 21 landmark + doc 11.400 vertex', () => {
  assert.equal(m.ok, true);
  assert.equal(m.vertexCount, mesh.count);
  assert.ok(Math.abs(m.heightM - 1.82) < 0.01);
  for (const k of ['shoulder_L', 'elbow_L', 'wrist_L', 'hip_L', 'knee_L', 'ankle_L', 'hipsCenter', 'neck', 'headTop']) {
    assert.ok(m.landmarks[k], `thieu ${k}`);
  }
  console.log(`    stats: crotchY=${m.stats.crotchY.toFixed(3)} shoulderY=${m.stats.shoulderY.toFixed(3)} torsoHalfW=${m.stats.torsoHalfW.toFixed(3)}`);
});

await check('72 vertex vs ground truth (T-pose tong hop): mean < 50 mm, max < 100 mm', () => {
  const errs = {};
  let sum = 0; let mx = 0;
  for (const k of SYNTH_KEYS) {
    const e = errMm(m.landmarks[k].pos, SYNTH_TRUTH[k]);
    errs[k] = +e.toFixed(1);
    sum += e; mx = Math.max(mx, e);
  }
  console.log(`    mean=${(sum / SYNTH_KEYS.length).toFixed(1)}mm max=${mx.toFixed(1)}mm errs=${JSON.stringify(errs)}`);
  assert.ok(sum / SYNTH_KEYS.length < 50, `mean ${(sum / SYNTH_KEYS.length).toFixed(1)}mm vuot 50mm`);
  assert.ok(mx < 100, `max ${mx.toFixed(1)}mm vuot 100mm`);
});

await check('72 co tay tot hon cuc X (loi probe 2.3: lay dau ngon lam co tay)', () => {
  // Cuc X cua mesh la dau ngon tay (|x| ~0.87); co tay that o 0.69.
  // Do vertex phai gan co tay that chu khong phai dau ngon.
  for (const side of ['L', 'R']) {
    const e = errMm(m.landmarks[`wrist_${side}`].pos, SYNTH_TRUTH[`wrist_${side}`]);
    assert.ok(e < 60, `wrist_${side} sai ${e.toFixed(1)}mm (nguong 60mm)`);
    assert.ok(Math.abs(m.landmarks[`wrist_${side}`].pos[0]) < 0.78, 'co tay phai nam trong dau ngon (0.87)');
  }
});

await check('72 compareVertexVsBbox: vertex tot hon bbox tren cung mesh', () => {
  const cmp = compareVertexVsBbox(mesh.positions, SYNTH_TRUTH);
  assert.equal(cmp.ok, true);
  console.log(`    vertex mean=${cmp.meanVertexMm.toFixed(1)}mm max=${cmp.maxVertexMm.toFixed(1)}mm | bbox mean=${cmp.meanBboxMm.toFixed(1)}mm max=${cmp.maxBboxMm.toFixed(1)}mm`);
  assert.ok(cmp.meanVertexMm < cmp.meanBboxMm, 'vertex phai tot hon bbox');
  assert.ok(cmp.meanVertexMm < 50, 'vertex mean < 50mm');
});

await check('72 meshBasedRig: dat xuong theo profile human, du 21 xuong', () => {
  const rig = meshBasedRig(mesh.positions, HUMAN);
  assert.equal(rig.ok, true);
  assert.equal(rig.skeleton.bones.length, HUMAN.bones.length);
  assert.ok(Math.abs(rig.skeleton.heightM - 1.82) < 0.01);
  const hips = rig.skeleton.bones.find((b) => b.name === 'hips');
  assert.ok(hips && Math.abs(hips.pos[1] - 1.00) < 0.08, `hips y=${hips?.pos[1]}`);
  const shL = rig.skeleton.bones.find((b) => b.name === 'shoulder_L');
  assert.ok(shL && shL.pos[0] < 0, 'shoulder_L o -X (quy uoc 07)');
});

await check('72 mesh rong / mesh dinh nhau: ok:false + ly do ro, KHONG bia so', () => {
  const empty = measureFromVertices(new Float32Array(0));
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.length > 0);
  // Mesh "ao choang": 1 khoi tru dung, khong tach chan/tay.
  const robe = [];
  const rnd = seededRandom(7);
  for (let i = 0; i < 3000; i++) {
    const y = rnd() * 1.8;
    const th = rnd() * Math.PI * 2;
    const r = 0.15 + (y > 1.4 ? 0.05 * Math.sin(th) : 0);
    robe.push(r * Math.cos(th), y, r * Math.sin(th));
  }
  const robeM = measureFromVertices(new Float32Array(robe));
  assert.equal(robeM.ok, false, 'ao choang khong tach chan phai tra ok:false');
  assert.ok(robeM.errors.length > 0);
  // 07 cu van chay (khong doi hanh vi): bbox cua mesh tong hop.
  const B = boundsFromPositions(mesh.positions);
  const b07 = measureLandmarks({ min: B.min, max: B.max });
  assert.ok(b07.landmarks.shoulder_L, '07 measureLandmarks van chay');
});

// --- (b) 195: AI-assist tu landmark MediaPipe (thuan) ------------------------
const FAKE_POSE_33 = (() => {
  // 33 landmark MediaPipe dang T-pose (x, y chuan hoa anh 0..1, z tuong doi).
  // y anh tang xuong duoi; chuyen sang met o poseLandmarksToBoneSuggestions.
  const L = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 }));
  const set = (i, x, y, z = 0, v = 0.95) => { L[i] = { x, y, z, visibility: v }; };
  set(0, 0.50, 0.06); // mui
  set(7, 0.52, 0.05); set(8, 0.48, 0.05); // tai
  // Anh THUONG (nguoi doi dien camera): tay trai cua ho o PHAI anh (x > 0.5).
  set(11, 0.56, 0.17); set(12, 0.44, 0.17); // vai
  set(13, 0.70, 0.17); set(14, 0.30, 0.17); // khuyu (T-pose ngang)
  set(15, 0.86, 0.17); set(16, 0.14, 0.17); // co tay
  set(23, 0.56, 0.48); set(24, 0.44, 0.48); // hong
  set(25, 0.56, 0.72); set(26, 0.44, 0.72); // goi
  set(27, 0.56, 0.95); set(28, 0.44, 0.95); // co chan
  set(29, 0.56, 0.97); set(30, 0.44, 0.97); // got
  set(31, 0.60, 0.97); set(32, 0.40, 0.97); // ngon chan
  return L;
})();

await check('72-ai poseLandmarksToBoneSuggestions: T-pose -> xuong dung phia + ti le', () => {
  const s = poseLandmarksToBoneSuggestions(FAKE_POSE_33, { heightM: 1.8 });
  assert.equal(s.ok, true);
  assert.equal(s.source, 'mediapipe-poselandmarker-local');
  // Vai L (MediaPipe left = tay trai nguoi; anh thuong: o phai anh x=0.56)
  // -> sau khi doi dau X sang khong gian RIGA phai o -X (quy uoc 07).
  assert.ok(s.bones.shoulder_L[0] < 0, `shoulder_L x=${s.bones.shoulder_L[0]}`);
  assert.ok(s.bones.shoulder_R[0] > 0, `shoulder_R x=${s.bones.shoulder_R[0]}`);
  assert.ok(s.joints.wrist_L[0] < s.joints.elbow_L[0], 'co tay L xa hon khuyu L');
  assert.ok(Math.abs(s.joints.hip_L[1] - 0.95) < 0.15, `hip_L y=${s.joints.hip_L[1]}`);
  assert.ok(s.jointsUsed >= 10, `jointsUsed=${s.jointsUsed}`);
  console.log(`    jointsUsed=${s.jointsUsed} lowConfidence=${JSON.stringify(s.lowConfidence)}`);
});

await check('72-ai thieu landmark / visibility thap: ghi ro, khong bia', () => {
  const bad = FAKE_POSE_33.map((l) => ({ ...l }));
  bad[15] = { x: 0.1, y: 0.17, z: 0, visibility: 0.2 }; // co tay L mo
  bad[16] = null; // co tay R mat
  const s = poseLandmarksToBoneSuggestions(bad, { heightM: 1.8 });
  assert.equal(s.ok, true); // van goi y phan con lai
  assert.ok(s.missing.includes('wrist_R'), 'ghi wrist_R missing');
  assert.ok(s.lowConfidence.includes('wrist_L'), 'ghi wrist_L low confidence');
  assert.equal(s.bones.hand_R, undefined, 'khong goi y xuong tay R khi co tay R mat');
});

await check('72-ai landmark THAT tu model (frame video mua quyen cua user, Chromium headless): goi y dung phia', () => {
  // 33 landmark THAT do PoseLandmarker lite detect tren frame 0.5s video
  // ba13cb...mp4 (vo su dang tay chu T), ghi lai tu lan chay trinh duyet
  // that — xem docs/riga24-ai-rig-195-198.md. [x, y, z, visibility].
  const REAL = [[0.4893, 0.1874, -0.2478, 1], [0.4933, 0.1693, -0.2287, 0.999], [0.4963, 0.1691, -0.2287, 0.999], [0.4996, 0.1693, -0.2288, 0.999], [0.4827, 0.1698, -0.2329, 0.999], [0.4783, 0.1701, -0.233, 0.999], [0.474, 0.1704, -0.233, 0.999], [0.5026, 0.1769, -0.1159, 0.998], [0.4677, 0.1765, -0.1329, 0.999], [0.4962, 0.2068, -0.2047, 0.999], [0.4831, 0.2069, -0.2098, 0.999], [0.535, 0.276, -0.0294, 0.999], [0.4356, 0.281, -0.0841, 0.999], [0.597, 0.3082, -0.0393, 0.972], [0.3665, 0.3149, -0.0849, 0.994], [0.6741, 0.3128, -0.1834, 0.962], [0.2996, 0.3195, -0.1818, 0.987], [0.6944, 0.312, -0.2086, 0.925], [0.2793, 0.3178, -0.2026, 0.97], [0.6958, 0.3083, -0.2429, 0.931], [0.2795, 0.3155, -0.2378, 0.973], [0.6855, 0.3123, -0.204, 0.933], [0.2891, 0.3192, -0.2004, 0.972], [0.5169, 0.5461, 0.0174, 0.998], [0.4693, 0.5438, -0.0173, 0.998], [0.5035, 0.7316, 0.0346, 0.907], [0.4766, 0.7125, 0.0105, 0.884], [0.4943, 0.9072, 0.1354, 0.95], [0.491, 0.8816, 0.1446, 0.884], [0.4859, 0.9373, 0.1368, 0.836], [0.4915, 0.8911, 0.1499, 0.648], [0.5009, 0.9498, 0.0059, 0.944], [0.4895, 0.9371, 0.0255, 0.885]]
    .map(([x, y, z, v]) => ({ x, y, z, visibility: v }));
  const s = poseLandmarksToBoneSuggestions(REAL, { heightM: 1.7, imageWidth: 640, imageHeight: 360 });
  assert.equal(s.ok, true);
  assert.equal(s.jointsUsed, 22, `jointsUsed=${s.jointsUsed}`);
  assert.ok(s.meanConfidence > 0.9, `meanConf=${s.meanConfidence}`);
  assert.deepEqual(s.missing, []);
  assert.deepEqual(s.lowConfidence, []);
  // Tay trai nguoi (landmark 11, x=0.535 phai anh) -> shoulder_L o -X.
  assert.ok(s.bones.shoulder_L[0] < 0, `shoulder_L x=${s.bones.shoulder_L[0]}`);
  assert.ok(s.bones.shoulder_R[0] > 0, `shoulder_R x=${s.bones.shoulder_R[0]}`);
  // Tay dang chu T: co tay xa hon khuyu xa hon vai (moi ben).
  assert.ok(s.joints.wrist_L[0] < s.joints.elbow_L[0] && s.joints.elbow_L[0] < s.joints.shoulder_L[0], 'tay L dang ngang');
  assert.ok(s.joints.wrist_R[0] > s.joints.elbow_R[0] && s.joints.elbow_R[0] > s.joints.shoulder_R[0], 'tay R dang ngang');
  assert.ok(s.joints.hip_L[1] > 0.6 && s.joints.hip_L[1] < 1.1, `hip_L y=${s.joints.hip_L[1]}`);
  console.log(`    real-frame: jointsUsed=${s.jointsUsed} meanConf=${s.meanConfidence} shoulder_L=[${s.bones.shoulder_L.map((v) => v.toFixed(3))}] hand_L=[${s.bones.hand_L.map((v) => v.toFixed(3))}]`);
});

await check('72-ai aiAssistStatus: node -> chua co model, ly do ro', () => {
  const st = aiAssistStatus();
  assert.equal(st.available, false);
  assert.ok(st.reason.length > 0);
  console.log(`    status: ${st.reason}`);
});

// Model load that: chi chay khi nap duoc (trong node: dynamic import CDN
// khong ho tro -> SKIP; o trinh duyet that parent kiem lai — KHONG tu flip).
await check('72-ai loadPoseLandmarker that (neu nap duoc) / SKIP neu khong', async () => {
  const { loadPoseLandmarkerForImage } = await import('../js/riga2/72-ai-rig.js');
  try {
    const r = await loadPoseLandmarkerForImage({ timeoutMs: 15000 });
    if (!r.available) { skip('72-ai loadPoseLandmarker that (CDN/model)', r.reason); return; }
    assert.ok(r.landmarker, 'co landmarker that');
    console.log('    MODEL LOAD DUOC trong node — can test detect tren anh that o buoc sau');
  } catch (e) {
    skip('72-ai loadPoseLandmarker that (CDN/model)', `throw: ${e.message}`);
  }
});

console.log(`\nTEST 72-AIRIG: ${pass} passed, ${fail} failed, ${skipped} skipped`);
if (fail > 0) { console.log(`FAILURES: ${failures.join(', ')}`); process.exit(1); }
