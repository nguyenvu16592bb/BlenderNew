// tests/test-99b-extreme-leg-thresholds.mjs — RIGA 2.5 NGƯỠNG/HÌNH HỌC
// CỬA SỔ EXTREME LEG POSE (module 99) TRÊN RIG IMPORT
// Node-only, không browser, không three. Chạy: node tests/test-99b-extreme-leg-thresholds.mjs
// Exit 1 khi có FAIL.
// Ngưỡng số THRESHOLDS_90 KHÔNG đổi trong vòng này — chỉ sửa hình học đo
// + điều kiện đủ dữ liệu + tách stretch + mesh kín + verdict 3 trạng thái.
// Đo thật: weight THẬT CesiumMan (GLB thật, parser tối thiểu trong file)
// + fixture tốt/xấu của test-99 (chạy lại test-99/test-90 bằng subprocess).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import {
  checkWeightLeakage, checkAnkleDistortion, checkVolumeLoss,
  checkHipCollapse, checkKneePinching,
  extendBoneSegments, normalizeBoneSegment, isWatertightMesh,
  THRESHOLDS_90,
} from '../js/riga2/90-error-checks.js';
import { runAllErrorChecks } from '../js/riga2/91-error-fixes.js';
import { canonicalBoneName } from '../js/riga2/19-retarget.js';
import {
  verdictForPose, verdictExtremeLegPose,
} from '../js/riga2/99-extreme-leg-pose.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const CESIUM = '/home/hatch/workspace/3D-Model/models/CesiumMan.glb';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

// ===========================================================================
// A — weightLeakage: kéo dài đoạn terminal + lật đoạn ngược hướng
// ===========================================================================
check('99b extendBoneSegments: đoạn terminal kéo tới p99 (cáp 2×L), đoạn thường không đổi', () => {
  const segs = {
    neck: [[0, 1.19, 0], [0, 1.242, 0]],
    thigh: [[0, 0.6, 0], [0, 0.35, 0]],
  };
  // Đỉnh thuộc neck vươn tới y=1.51 (đầu), đỉnh thuộc thigh trong đoạn.
  const weights = { 0: { neck: 1 }, 1: { neck: 1 }, 2: { neck: 0.5 }, 3: { thigh: 1 } };
  const pos = [[0, 1.51, 0], [0, 1.45, 0], [0, 1.30, 0], [0, 0.45, 0]];
  const ext = extendBoneSegments(segs, weights, pos, {});
  // neck: L=0,052, p99≈0,32 -> min(0,32, 2×0,052=0,104) = 0,104
  approx(ext.neck[1][1], 1.19 + 0.104, 0.001, 'neck kéo dài tới head+2L');
  assert.deepEqual(ext.thigh, segs.thigh, 'thigh không kéo (đỉnh trong đoạn)');
  assert.deepEqual(segs.neck, [[0, 1.19, 0], [0, 1.242, 0]], 'input không bị mutate');
});
check('99b extendBoneSegments: 1 đỉnh rò thật 5 m không kéo đoạn vô hạn (cáp 2×L)', () => {
  const segs = { bone: [[0, 0, 0], [0, 0.1, 0]] };
  // 99 đỉnh trong đoạn + 2 đỉnh rò ở 5 m: p99 = 5 -> min(5, 2×0,1) = 0,2.
  const weights = {}; const pos = [];
  for (let i = 0; i < 99; i++) { weights[String(i)] = { bone: 1 }; pos.push([0, 0.05, 0]); }
  weights['99'] = { bone: 1 }; pos.push([0, 5, 0]);
  weights['100'] = { bone: 1 }; pos.push([0, 5, 0]);
  const ext = extendBoneSegments(segs, weights, pos, {});
  approx(ext.bone[1][1], 0.2, 0.001, 'cáp 2×L');
  const r = checkWeightLeakage(weights, pos, { bone: [0, 0, 0] }, { boneSegments: segs });
  assert.equal(r.value, 2, '2 đỉnh 5 m vẫn tính rò');
});
check('99b extendBoneSegments: đoạn ngược hướng (tail y-0,1, khối đỉnh phía ngược) được lật', () => {
  const segs = { neck: [[0, 1.19, 0], [0, 1.09, 0]] }; // tail chỉ xuống (bogus)
  const weights = { 0: { neck: 1 }, 1: { neck: 1 }, 2: { neck: 1 } };
  const pos = [[0, 1.51, 0], [0, 1.45, 0], [0, 1.30, 0]];
  const ext = extendBoneSegments(segs, weights, pos, {});
  assert.ok(ext.neck[1][1] > 1.19, `tail lật lên trên head (nhận ${ext.neck[1][1]})`);
  approx(ext.neck[1][1], 1.19 + 0.2, 0.001, 'lật + kéo tới head+2L (L=0,1)');
});
check('99b extendBoneSegments: xương xa thật (đỉnh cách head 4,9 m) KHÔNG bị lật', () => {
  const segs = { farBone: [[4.9, 0, 0], [5.1, 0, 0]] };
  const weights = { 0: { farBone: 0.5 } };
  const pos = [[0, 0, 0]];
  const ext = extendBoneSegments(segs, weights, pos, {});
  assert.deepEqual(ext.farBone, segs.farBone, 'không lật xương xa thật');
  const r = checkWeightLeakage(weights, pos, { farBone: [4.9, 0, 0] }, { boneSegments: segs });
  assert.equal(r.value, 1, 'vẫn bắt được rò');
  approx(r.details.leaked[0].distanceM, 4.9, 0.01, 'khoảng cách tới đoạn gốc 4,9 m');
});
check('99b normalizeBoneSegment: chấp nhận cả [head,tail] và {head,tail} (Rigapro)', () => {
  assert.deepEqual(normalizeBoneSegment([[0, 0, 0], [0, 1, 0]]), [[0, 0, 0], [0, 1, 0]]);
  assert.deepEqual(normalizeBoneSegment({ head: [0, 0, 0], tail: [0, 1, 0] }), [[0, 0, 0], [0, 1, 0]]);
  assert.equal(normalizeBoneSegment([[0, 0, 0]]), null);
  assert.equal(normalizeBoneSegment(null), null);
  const r = checkWeightLeakage({ 0: { b: 1 } }, [[0, 0.05, 0]], { b: [0, 0, 0] },
    { boneSegments: { b: { head: [0, 0, 0], tail: [0, 0.1, 0] } } });
  assert.equal(r.value, 0, 'đo tới đoạn dạng {head,tail} vẫn đúng');
});

// --- Parser GLB tối thiểu (chỉ CesiumMan: 1 mesh, 1 skin) ---
function loadCesium() {
  const buf = fs.readFileSync(CESIUM);
  const jl = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jl));
  let off = 20 + jl;
  const binLen = buf.readUInt32LE(off + 4);
  const bin = buf.subarray(off + 8, off + 8 + binLen);
  const COMP = { 5121: ['Uint8', 1], 5123: ['Uint16', 2], 5125: ['Uint32', 4], 5126: ['Float32', 4] };
  const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const accessor = (idx) => {
    const a = json.accessors[idx];
    const bv = json.bufferViews[a.bufferView];
    const [ctor] = COMP[a.componentType];
    const n = NCOMP[a.type];
    return new globalThis[`${ctor}Array`](bin.buffer, bin.byteOffset + (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * n);
  };
  const ident = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const quatToMat = (q) => { const [x, y, z, w] = q; const x2 = x + x, y2 = y + y, z2 = z + z; const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2; return [1 - (yy + zz), xy + wz, xz - wy, 0, xy - wz, 1 - (xx + zz), yz + wx, 0, xz + wy, yz - wx, 1 - (xx + yy), 0, 0, 0, 0, 1]; };
  const nodeLocal = (nd) => {
    if (nd.matrix) return [...nd.matrix];
    let m = ident();
    if (nd.scale) { const s = nd.scale; m = mul(m, [s[0], 0, 0, 0, 0, s[1], 0, 0, 0, 0, s[2], 0, 0, 0, 0, 1]); }
    if (nd.rotation) m = mul(m, quatToMat(nd.rotation));
    if (nd.translation) { const t = nd.translation; m[12] += t[0]; m[13] += t[1]; m[14] += t[2]; }
    return m;
  };
  const world = {};
  const walk = (ni, pm) => { const m = mul(pm, nodeLocal(json.nodes[ni])); world[ni] = m; for (const c of json.nodes[ni].children || []) walk(c, m); };
  for (const s of json.scenes) for (const r of s.nodes) walk(r, ident());
  const applyMat = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
  const meshNode = json.nodes.findIndex((n) => n.mesh !== undefined);
  const prim = json.meshes[json.nodes[meshNode].mesh].primitives[0];
  const posA = accessor(prim.attributes.POSITION);
  const positions = [];
  for (let i = 0; i < posA.length / 3; i++) positions.push(applyMat(world[meshNode], [posA[i * 3], posA[i * 3 + 1], posA[i * 3 + 2]]));
  const skin = json.skins[0];
  const jointNames = skin.joints.map((ji) => json.nodes[ji].name);
  const jointPos = Object.fromEntries(skin.joints.map((ji) => [json.nodes[ji].name, [world[ji][12], world[ji][13], world[ji][14]]]));
  const jA = accessor(prim.attributes.JOINTS_0);
  const wA = accessor(prim.attributes.WEIGHTS_0);
  const weights = {};
  for (let vi = 0; vi < positions.length; vi++) {
    const w = {};
    for (let k = 0; k < 4; k++) { const bi = jA[vi * 4 + k], v = wA[vi * 4 + k]; if (v > 0) w[jointNames[bi]] = +v.toFixed(6); }
    if (Object.keys(w).length) weights[String(vi)] = w;
  }
  // Đoạn naive như probe chẩn đoán: tail = child đầu tiên, xương cuối tail = y-0,1.
  const parentOf = {};
  json.nodes.forEach((nd, ni) => { for (const c of nd.children || []) parentOf[c] = ni; });
  const segNaive = {};
  for (const name of jointNames) {
    const ji = skin.joints.find((j) => json.nodes[j].name === name);
    const kids = (json.nodes[ji].children || []).filter((c) => jointNames.includes(json.nodes[c].name));
    const head = jointPos[name];
    segNaive[name] = kids.length ? [head, jointPos[json.nodes[kids[0]].name]] : [head, [head[0], head[1] - 0.1, head[2]]];
  }
  return { positions, weights, jointNames, jointPos, segNaive };
}
const ces = loadCesium();

check('99b CesiumMan ground truth: weight THẬT + skeleton THẬT + đoạn naive -> weightLeakage ≤ 10 đỉnh (warn trở xuống)', () => {
  assert.equal(ces.positions.length, 3273, 'CesiumMan 3.273 đỉnh');
  assert.equal(ces.jointNames.length, 19, '19 xương');
  const r = checkWeightLeakage(ces.weights, ces.positions, ces.jointPos, { boneSegments: ces.segNaive });
  console.log(`  (ground truth: ${r.value} đỉnh rò, severity=${r.severity}, score=${r.score}, maxLeakW=${r.details.maxLeakWeight} — trước sửa: 809 đỉnh fail score 0)`);
  assert.ok(r.value <= 10, `rò ${r.value} > 10 đỉnh`);
  assert.notEqual(r.severity, 'fail', 'không còn fail');
  assert.equal(r.value, 4, 'đúng 4 đỉnh (2 vai, maxLeakW ~0,104 sát ngưỡng 0,1 — nhiễu biên)');
  approx(r.details.maxLeakWeight, 0.1042, 0.001, 'maxLeakWeight');
});
check('99b CesiumMan ground truth: đo thô không kéo dài (extendTerminalSegments:false) vẫn fail 809 — chứng minh sửa nằm ở hình học đo', () => {
  const raw = checkWeightLeakage(ces.weights, ces.positions, ces.jointPos, { boneSegments: ces.segNaive, extendTerminalSegments: false });
  assert.equal(raw.value, 809, 'đo thô vẫn 809 đỉnh (luật cũ)');
  assert.equal(raw.severity, 'fail');
});
check('99b CesiumMan: canonicalBoneName map đủ 19/19 xương (alias leg_joint_*/Skeleton_*_joint_*)', () => {
  const unmapped = ces.jointNames.filter((n) => !canonicalBoneName(n));
  assert.deepEqual(unmapped, [], `chưa map: ${unmapped.join(', ')}`);
  assert.equal(canonicalBoneName('leg_joint_L_1'), 'upperLeg_L');
  assert.equal(canonicalBoneName('leg_joint_L_2'), 'lowerLeg_L');
  assert.equal(canonicalBoneName('leg_joint_L_3'), 'foot_L');
  assert.equal(canonicalBoneName('leg_joint_L_5'), 'toe_L');
  assert.equal(canonicalBoneName('Skeleton_torso_joint_1'), 'hips');
  assert.equal(canonicalBoneName('Skeleton_neck_joint_2'), 'head');
  assert.equal(canonicalBoneName('Skeleton_arm_joint_L__4_'), 'shoulder_L');
  assert.equal(canonicalBoneName('Skeleton_arm_joint_R'), 'shoulder_R');
  assert.equal(canonicalBoneName('Skeleton_arm_joint_L__3_'), 'upperArm_L');
  assert.equal(canonicalBoneName('Skeleton_arm_joint_R__2_'), 'upperArm_R');
  assert.equal(canonicalBoneName('Skeleton_arm_joint_L__2_'), 'lowerArm_L');
  assert.equal(canonicalBoneName('Skeleton_arm_joint_R__3_'), 'lowerArm_R');
});
check('99b Robot: tên xương SAU KHI three.js GLTFLoader đổi tên vẫn map 16/21 (Torso -> Torso_1, Foot.L -> FootL)', () => {
  // GLTFLoader đổi tên: '.' bị bỏ ('Foot.L' -> 'FootL'), tên trùng được thêm
  // hậu tố _1 ('Torso' xương -> 'Torso_1' vì có 2 mesh node cùng tên 'Torso').
  // Đo thật trong trình duyệt (dbg-map2): xương 'Torso_1' làm mất spine
  // (15/21) trước khi thêm alias torso1/torso2 vào module 19.
  const renamed = ['Bone', 'FootL', 'Body', 'Hips', 'Abdomen', 'Torso_1', 'Neck', 'Head',
    'ShoulderL', 'UpperArmL', 'LowerArmL', 'Palm2L', 'Middle1L', 'Middle2L', 'ThumbL',
    'Thumb2L', 'Palm1L', 'IndexL', 'Index2L', 'Palm3L', 'Ring1L', 'Ring2L',
    'ShoulderR', 'UpperArmR', 'LowerArmR', 'Palm2R', 'Middle1R', 'Middle2R', 'ThumbR',
    'Thumb2R', 'Palm1R', 'IndexR', 'Index2R', 'Palm3R', 'Ring1R', 'Ring2R',
    'UpperLegL', 'LowerLegL', 'UpperLegR', 'LowerLegR', 'PoleTargetL', 'FootR', 'PoleTargetR'];
  assert.equal(renamed.length, 43, '43 xương GLB');
  assert.equal(canonicalBoneName('Torso_1'), 'spine', 'Torso_1 (three.js dedup) -> spine');
  assert.equal(canonicalBoneName('Torso_2'), 'spine', 'Torso_2 dự phòng -> spine');
  assert.equal(canonicalBoneName('FootL'), 'foot_L');
  assert.equal(canonicalBoneName('ShoulderL'), 'shoulder_L');
  assert.equal(canonicalBoneName('UpperArmL'), 'upperArm_L');
  const mapped = new Set(renamed.map((n) => canonicalBoneName(n)).filter(Boolean));
  assert.equal(mapped.size, 16, `map ${mapped.size}/21, thiếu: ${['hips', 'spine', 'chest', 'neck', 'head', 'shoulder_L', 'upperArm_L', 'lowerArm_L', 'hand_L', 'shoulder_R', 'upperArm_R', 'lowerArm_R', 'hand_R', 'upperLeg_L', 'lowerLeg_L', 'foot_L', 'toe_L', 'upperLeg_R', 'lowerLeg_R', 'foot_R', 'toe_R'].filter((n) => !mapped.has(n)).join(', ')}`);
  assert.ok(mapped.has('spine'), 'spine phải map được từ Torso_1');
});

// ===========================================================================
// B — điều kiện đủ dữ liệu vùng đo (module 91)
// ===========================================================================
function tubeRig(regionOverrides) {
  // Ống 9 vòng × 8 đỉnh quanh khớp [0,0,0] (như test-91) + hộp kín nhỏ.
  const positions = []; const indices = [];
  for (let s = 0; s < 9; s++) for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    positions.push([-0.3 + s * 0.075, 0.05 * Math.cos(a), 0.05 * Math.sin(a)]);
  }
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) {
    const k2 = (k + 1) % 8;
    const a = r * 8 + k, b = r * 8 + k2, c = (r + 1) * 8 + k, d = (r + 1) * 8 + k2;
    indices.push(a, c, b, b, c, d);
  }
  const regions = {
    shoulder: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.15 },
    elbow: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.12 },
    hip: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.18 },
    knee: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.12 },
    ankle: { center: [0, 0, 0], axis: [0, 0, 1], radius: 0.1, footDirRest: [1, 0, 0], footDirDeformed: [1, 0, 0] },
    ...(regionOverrides || {}),
  };
  return {
    mesh: { positions, indices },
    poses: { shoulder90: positions, elbow90: positions, hip90: positions, knee90: positions, ankle: positions, clipWorst: positions },
    regions, spine: { rest: [[0, 0, 0], [0, 0.2, 0]], deformed: [[0, 0, 0], [0, 0.2, 0]] },
    wristAngles: [0, 0],
    intersectionPairs: [{ regionA: { name: 'a', vertices: [0, 1] }, regionB: { name: 'b', vertices: [2, 3] } }],
    weights: { 0: { bone: 1 } }, boneNames: ['bone'], bonePositions: { bone: [0, 0, 0] },
  };
}
check('99b vùng rỗng -> skipped: hip/shoulder 0 tam giác, knee/ankle < 10 đỉnh (không 100% mất / 0 mm giả)', () => {
  const empty = tubeRig({
    hip: { center: [5, 5, 5], axis: [0, 0, 1], radius: 0.18 },
    shoulder: { center: [5, 5, 5], axis: [0, 0, 1], radius: 0.15 },
    knee: { center: [5, 5, 5], axis: [0, 0, 1], radius: 0.12 },
    ankle: { center: [5, 5, 5], axis: [0, 0, 1], radius: 0.1, footDirRest: [1, 0, 0], footDirDeformed: [1, 0, 0] },
  });
  const r = runAllErrorChecks(empty, { frames: [{ frame: 0, angles: {} }] });
  const byId = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.equal(byId.hipCollapse.skipped, true, 'hip vùng rỗng skipped (trước đây fail 100%)');
  assert.equal(byId.shoulderCollapse.skipped, true, 'shoulder vùng rỗng skipped');
  assert.equal(byId.kneePinching.skipped, true, 'knee vùng rỗng skipped (trước đây pass rỗng 0 mm)');
  assert.equal(byId.ankleDistortion.skipped, true, 'ankle vùng rỗng skipped (trước đây pass rỗng)');
  assert.ok(byId.hipCollapse.details.note.includes('không đủ đỉnh') || byId.hipCollapse.details.note.includes('0 tam giác'), 'ghi rõ lý do thiếu dữ liệu');
  // Vùng đủ dữ liệu thì vẫn chạy.
  const full = runAllErrorChecks(tubeRig(), { frames: [{ frame: 0, angles: {} }] });
  const fullById = Object.fromEntries(full.checks.map((c) => [c.id, c]));
  assert.equal(fullById.hipCollapse.skipped, false);
  assert.equal(fullById.kneePinching.skipped, false);
  assert.equal(fullById.ankleDistortion.skipped, false);
});
check('99b thể tích: vùng 4 đỉnh nhưng có tam giác vẫn đo được (fixture tốt vai 4 đỉnh/2 tam giác)', () => {
  // Hộp kín 8 đỉnh: vùng vai chỉ chạm 4 đỉnh trên nhưng có 2 tam giác.
  const box = {
    positions: [[0, 0, 0], [0.2, 0, 0], [0.2, 0.1, 0], [0, 0.1, 0], [0, 0, 0.1], [0.2, 0, 0.1], [0.2, 0.1, 0.1], [0, 0.1, 0.1]],
    indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5],
  };
  const r = checkHipCollapse(box.positions, box.positions, box.indices, [0.1, 0.1, 0.05], { radius: 0.12 });
  assert.equal(r.value, 0, 'hộp không deform -> mất 0%');
  const rig = tubeRig({ hip: { center: [0.1, 0.1, 0.05], axis: [0, 0, 1], radius: 0.12 } });
  rig.mesh = box;
  rig.poses.hip90 = box.positions;
  const all = runAllErrorChecks(rig, { frames: [{ frame: 0, angles: {} }] });
  assert.equal(all.checks.find((c) => c.id === 'hipCollapse').skipped, false, 'vùng có tam giác thì chạy (dù < 10 đỉnh)');
});

// ===========================================================================
// C — ankle stretch tách khỏi fail góc
// ===========================================================================
check('99b ankle: giãn 24,55% + góc 5° -> warn (không fail), score 85 (không rơi ranh 50)', () => {
  assert.deepEqual(THRESHOLDS_90.ankleDistortion, { warn: 15, fail: 30, unit: '°' }, 'ngưỡng góc giữ nguyên 15°/30°');
  const footRest = [[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0], [0.05, 0.02, 0], [0.15, -0.02, 0]];
  const stretched = footRest.map((p) => [p[0] * 1.25, p[1], p[2]]);
  const r = checkAnkleDistortion(footRest, stretched, [0, 0, 0], [0, 0, 1], { rotationDeg: 5, radius: 0.25 });
  assert.equal(r.value, 5);
  approx(r.details.stretchPct, 24.55, 0.1, 'stretch 24,55%');
  assert.equal(r.details.stretchSeverity, 'fail', 'điểm thành phần stretch ghi fail riêng');
  assert.equal(r.severity, 'warn', 'severity chung chỉ warn');
  assert.equal(r.score, 85);
  assert.notEqual(r.score, 50);
});
check('99b ankle: góc 35° vẫn fail vì góc (không phụ thuộc stretch)', () => {
  const footRest = [[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0]];
  const rotZ = (p, deg) => { const a = (deg * Math.PI) / 180; return [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]]; };
  const footDir = (pts) => { const c = [0, 0, 0]; pts.forEach((p) => { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }); return [c[0] / pts.length, c[1] / pts.length, c[2] / pts.length]; };
  const r = checkAnkleDistortion(footRest, footRest.map((p) => rotZ(p, 35)), [0, 0, 0], [0, 0, 1],
    { footDirRest: footDir(footRest), footDirDeformed: footDir(footRest.map((p) => rotZ(p, 35))), radius: 0.25 });
  assert.equal(r.severity, 'fail');
  approx(r.value, 35, 0.01, 'góc 35°');
});

// ===========================================================================
// D — volumeLoss chỉ tin khi mesh kín
// ===========================================================================
check('99b volumeLoss: hộp KÍN giữ nguyên (co 0,9× fail 27,1%; co 0,99× pass); mesh HỞ tối đa warn + ghi chú', () => {
  assert.deepEqual(THRESHOLDS_90.volumeLoss, { warn: 5, fail: 15, unit: '% thể tích mất' }, 'ngưỡng giữ nguyên 5%/15%');
  const box = {
    positions: [[0, 0, 0], [0.2, 0, 0], [0.2, 0.1, 0], [0, 0.1, 0], [0, 0, 0.1], [0.2, 0, 0.1], [0.2, 0.1, 0.1], [0, 0.1, 0.1]],
    indices: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 2, 3, 7, 2, 7, 6, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5],
  };
  assert.equal(isWatertightMesh(box.positions, box.indices).watertight, true, 'hộp kín');
  const bad = checkVolumeLoss(box.positions, box.positions.map((p) => [p[0] * 0.9, p[1] * 0.9, p[2] * 0.9]), box.indices);
  approx(bad.value, 27.1, 0.01, 'hộp kín co 0,9× mất 27,1%');
  assert.equal(bad.severity, 'fail', 'mesh kín vẫn fail');
  const good = checkVolumeLoss(box.positions, box.positions.map((p) => [p[0] * 0.99, p[1] * 0.99, p[2] * 0.99]), box.indices);
  assert.equal(good.severity, 'pass');
  // Ống HỞ (không bịt 2 đầu): co 0,9× vẫn mất 27,1% nhưng chỉ warn.
  const tube = { positions: [], indices: [] };
  for (let s = 0; s < 9; s++) for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    tube.positions.push([s * 0.1, 0.05 * Math.cos(a), 0.05 * Math.sin(a)]);
  }
  for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) {
    const k2 = (k + 1) % 8;
    tube.indices.push(r * 8 + k, (r + 1) * 8 + k, r * 8 + k2, r * 8 + k2, (r + 1) * 8 + k, (r + 1) * 8 + k2);
  }
  assert.equal(isWatertightMesh(tube.positions, tube.indices).watertight, false, 'ống hở');
  const open = checkVolumeLoss(tube.positions, tube.positions.map((p) => [p[0] * 0.9, p[1] * 0.9, p[2] * 0.9]), tube.indices);
  approx(open.value, 27.1, 0.5, 'ống hở co 0,9× vẫn đo 27,1%');
  assert.equal(open.severity, 'warn', 'mesh hở tối đa warn (không fail)');
  assert.equal(open.details.openMeshNote, 'mesh hở — số chỉ tham khảo');
  assert.equal(open.details.watertight, false);
  const openRest = checkVolumeLoss(tube.positions, tube.positions, tube.indices);
  assert.equal(openRest.severity, 'warn', 'mesh hở mất 0% cũng warn (không pass 100 vô nghĩa)');
  assert.equal(openRest.score, 85);
});

// ===========================================================================
// E — verdict 3 trạng thái
// ===========================================================================
function fakePoseCheck({ skippedIds = [], severeIds = [] } = {}) {
  const ids = ['shoulderCollapse', 'elbowPinching', 'wristTwist', 'hipCollapse', 'kneePinching',
    'ankleDistortion', 'spineStretch', 'volumeLoss', 'meshIntersection',
    'weightLeakage', 'unexpectedRotation', 'boneInfluence'];
  const checks = ids.map((id) => (skippedIds.includes(id)
    ? { id, name: id, skipped: true, details: { note: 'Không đủ dữ liệu' } }
    : severeIds.includes(id)
      ? { id, name: id, skipped: false, severity: 'fail', score: 0, value: 99, unit: '%', badVertices: [], badBones: [], fixHint: '' }
      : { id, name: id, skipped: false, severity: 'pass', score: 100, value: 0, unit: '%', badVertices: [], badBones: [], fixHint: '' }));
  const ran = checks.filter((c) => !c.skipped);
  return {
    poseId: 'deepSquat', poseName: 'Ngồi xổm sâu', checks,
    totalScore: 100, grade: 'A',
    passed: ran.filter((c) => c.severity === 'pass').length,
    warned: 0, failed: ran.filter((c) => c.severity === 'fail').length,
    skipped: skippedIds.length,
  };
}
check('99b verdict: skipped > 0 + không severe -> CHƯA ĐỦ DỮ LIỆU (không ĐẠT, không KHÔNG ĐẠT)', () => {
  const v = verdictForPose(fakePoseCheck({ skippedIds: ['hipCollapse', 'kneePinching'] }));
  assert.equal(v.verdict, 'CHƯA ĐỦ DỮ LIỆU');
  assert.equal(v.complete, false);
  assert.equal(v.incomplete, true);
  assert.deepEqual(v.severeChecks, []);
  assert.deepEqual(v.skippedChecks.map((s) => s.id), ['hipCollapse', 'kneePinching']);
  const full = verdictForPose(fakePoseCheck());
  assert.equal(full.verdict, 'ĐẠT');
  assert.equal(full.complete, true);
});
check('99b verdict: có severe -> KHÔNG ĐẠT dù còn skipped; overall phân biệt 3 nhóm', () => {
  const v = verdictForPose(fakePoseCheck({ skippedIds: ['hipCollapse'], severeIds: ['kneePinching'] }));
  assert.equal(v.verdict, 'KHÔNG ĐẠT');
  assert.deepEqual(v.severeChecks.map((s) => s.id), ['kneePinching']);
  const all = verdictExtremeLegPose([
    fakePoseCheck(),
    fakePoseCheck({ skippedIds: ['hipCollapse'] }),
    fakePoseCheck({ severeIds: ['kneePinching'] }),
  ]);
  assert.deepEqual(all.passedPoses, ['deepSquat'], '1 tư thế ĐẠT');
  assert.equal(all.passedCount, 1);
  assert.equal(all.failedCount, 1);
  assert.equal(all.incompleteCount, 1);
  assert.deepEqual(all.incompletePoses, ['deepSquat']);
  assert.equal(all.overallVerdict, 'KHÔNG ĐẠT', 'có 1 KHÔNG ĐẠT thì overall KHÔNG ĐẠT');
  const onlyIncomplete = verdictExtremeLegPose([fakePoseCheck({ skippedIds: ['hipCollapse'] })]);
  assert.equal(onlyIncomplete.overallVerdict, 'CHƯA ĐỦ DỮ LIỆU');
  assert.equal(onlyIncomplete.passedCount, 0);
});

// ===========================================================================
// F — hồi quy fixture test-99 / test-90 (chạy lại file test gốc)
// ===========================================================================
check('99b hồi quy: test-99 fixture tốt 10/10 ĐẠT + fixture xấu squat KHÔNG ĐẠT; test-90 xanh', () => {
  for (const f of ['test-99-extreme-leg-pose.mjs', 'test-90-error-checks.mjs']) {
    const out = execFileSync('node', [path.join(REPO, 'tests', f)], { encoding: 'utf8', timeout: 120000 });
    const line = out.trim().split('\n').filter((l) => /passed, .* failed/.test(l)).pop();
    assert.ok(line, `${f}: không tìm được dòng tổng kết`);
    assert.ok(/, 0 failed/.test(line), `${f}: còn fail — ${line}`);
    console.log(`  (${f}: ${line.trim()})`);
  }
});

// ===========================================================================
console.log('');
console.log(`TEST 99b-extreme-leg-thresholds: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
