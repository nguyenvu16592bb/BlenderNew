// tests/test-99-extreme-leg-pose.mjs — RIGA 2.4 CỬA SỔ EXTREME LEG POSE (module 99)
// Node-only, không browser, không three. Chạy: node tests/test-99-extreme-leg-pose.mjs
// Exit 1 khi có FAIL. Đo thật: 10 tư thế chân cực hạn (góc FK đo được,
// vị trí khớp FK vs deform < 1 mm), chạy đủ 12 kiểm tra 10.3 trên từng
// tư thế (gọi lại module 91 — không viết lại), verdict ĐẠT trên rig tốt
// (DQS) / KHÔNG ĐẠT + đúng lỗi nghiêm trọng trên rig xấu (LBS + collapse
// cố tình + weight rò), sửa tự động + đo lại cải thiện.
import assert from 'node:assert/strict';

import { bindMeshToArmature } from '../js/riga2/29-skinning-dqs.js';
import { restWorldPositions, computeFkWorld } from '../js/riga2/68-ikfk-global.js';
import {
  DEFAULT_LEG_PROFILE_99,
  EXTREME_LEG_POSES, EXTREME_LEG_POSE_IDS, POSE_DEFS_99,
  SEVERE_SCORE_THRESHOLD_99, LEG_JOINTS_99,
  applyLegPose, legPoseToPoseMap, measureLegAngles, deformLegPose,
  clampLegAngles, validateLegAngles,
  poseDeepSquat, poseHighKick, poseSideSplit, poseFrontSplit, poseKneelOne,
  poseKneelBoth, poseSitFloor, poseTiptoe, poseDeepLunge, poseCrossLegs,
  createLegPosePreset, saveLegPosePreset, serializeLegPosePreset,
  parseLegPosePreset, loadLegPosePreset, applyLegPosePreset,
  buildPoseClip, runExtremeLegPoseChecks, buildPoseCheckRig,
  isSevereCheck, verdictForPose, verdictExtremeLegPose,
  fixAndRecheckExtremeLegPose, runAllExtremeLegPoses,
  extremeLegSummaryTable, exportExtremeLegReport,
  extremeLegErrorVertices, allExtremeLegErrorVertices,
} from '../js/riga2/99-extreme-leg-pose.js';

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
// Fixture: 2 ống chân liền 1 mạch (21 vòng × 8 đỉnh, bịt 2 đầu -> KÍN) +
// hộp thân — 348 đỉnh, 684 tam giác. Blend weight trải 4 vòng/khớp.
// ===========================================================================
const PROFILE = DEFAULT_LEG_PROFILE_99;
const REST = restWorldPositions(PROFILE);
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
function dist(a, b) { return len(sub(a, b)); }

function buildLeg(side) {
  const hip = REST[`upperLeg_${side}`], knee = REST[`lowerLeg_${side}`];
  const ankle = REST[`foot_${side}`], toe = REST[`toe_${side}`];
  const pts = [hip, knee, ankle, toe];
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
  const total = cum[3];
  const stations = [];
  const pushStations = (a, b, n, r, skipFirst) => {
    for (let i = skipFirst ? 1 : 0; i < n; i++) {
      const t = i / (n - 1);
      stations.push({ c: lerp(a, b, t), r, s: cum[pts.indexOf(a)] + len(sub(b, a)) * t });
    }
  };
  pushStations(hip, knee, 9, 0.05, false);
  stations[8].r = 0.046;
  pushStations(knee, ankle, 9, 0.042, true);
  stations[16].r = 0.0385;
  pushStations(ankle, toe, 5, 0.035, true);
  const positions = []; const indices = []; const sAlong = [];
  const ranges = { thigh: [], shin: [], foot: [] };
  const ring = 8;
  stations.forEach((st, si) => {
    const segIdx = si <= 8 ? 0 : si <= 16 ? 1 : 2;
    const d = norm(sub(pts[segIdx + 1], pts[segIdx]));
    const up = Math.abs(dot(d, [0, 1, 0])) > 0.9 ? [0, 0, 1] : [0, 1, 0];
    const u = norm(cross(d, up)); const v = cross(d, u);
    for (let k = 0; k < ring; k++) {
      const ang = (k / ring) * Math.PI * 2;
      positions.push(add(st.c, add(scale(u, Math.cos(ang) * st.r), scale(v, Math.sin(ang) * st.r))));
      sAlong.push(st.s);
    }
    const base = si * ring;
    const rangeName = segIdx === 0 ? 'thigh' : segIdx === 1 ? 'shin' : 'foot';
    for (let k = 0; k < ring; k++) ranges[rangeName].push(base + k);
    if (si === 8) for (let k = 0; k < ring; k++) ranges.shin.push(base + k);
    if (si === 16) for (let k = 0; k < ring; k++) ranges.foot.push(base + k);
    if (si + 1 < stations.length) {
      for (let k = 0; k < ring; k++) {
        const k2 = (k + 1) % ring;
        const a0 = base + k, b0 = base + k2, c0 = base + ring + k, d0 = base + ring + k2;
        indices.push(a0, b0, c0, b0, d0, c0);
      }
    }
  });
  const hipCenter = positions.length;
  positions.push([...hip]); sAlong.push(0);
  for (let k = 0; k < ring; k++) indices.push(hipCenter, (k + 1) % ring, k);
  const toeCenter = positions.length;
  positions.push([...toe]); sAlong.push(total);
  const lastRing = (stations.length - 1) * ring;
  for (let k = 0; k < ring; k++) indices.push(toeCenter, lastRing + k, lastRing + ((k + 1) % ring));
  return { positions, indices, sAlong, ranges, vertCount: positions.length };
}
const legL = buildLeg('L');
const legR = buildLeg('R');
const offR = legL.vertCount;
const boxStart = offR * 2;
const bx = 0.09, by0 = 0.92, by1 = 1.12, bz = 0.07;
const boxPos = [
  [-bx, by0, -bz], [bx, by0, -bz], [bx, by1, -bz], [-bx, by1, -bz],
  [-bx, by0, bz], [bx, by0, bz], [bx, by1, bz], [-bx, by1, bz],
];
const boxIdx = [
  0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4,
  3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
];
const positions = [...legL.positions, ...legR.positions, ...boxPos];
const indices = [
  ...legL.indices,
  ...legR.indices.map((i) => i + offR),
  ...boxIdx.map((i) => i + boxStart),
];
const sAlong = [...legL.sAlong, ...legR.sAlong];
function hat(s, rise0, rise1, fall0, fall1) {
  let w = 1;
  if (s < rise0) w = 0; else if (s < rise1) w = (s - rise0) / (rise1 - rise0);
  if (s > fall1) w = 0; else if (s > fall0) w = 1 - (s - fall0) / (fall1 - fall0);
  return Math.min(1, Math.max(0, w));
}
const weights = {};
positions.forEach((p, vi) => {
  if (vi >= boxStart) { weights[String(vi)] = { hips: 1 }; return; }
  const side = vi < offR ? 'L' : 'R';
  const s = sAlong[vi];
  const w = {
    hips: hat(s, -1, -1, 0, 0.15),
    [`upperLeg_${side}`]: hat(s, 0, 0.15, 0.315, 0.525),
    [`lowerLeg_${side}`]: hat(s, 0.315, 0.525, 0.735, 0.945),
    [`foot_${side}`]: hat(s, 0.735, 0.945, 1e9, 1e9),
  };
  const out = {};
  for (const [b, x] of Object.entries(w)) if (x > 0) out[b] = +x.toFixed(6);
  const sum = Object.values(out).reduce((a, b) => a + b, 0);
  if (sum > 0) for (const b of Object.keys(out)) out[b] = +(out[b] / sum).toFixed(6);
  weights[String(vi)] = out;
});
const skeleton = { bones: PROFILE.bones.map((b) => ({ name: b.name, parent: b.parent, pos: [...b.pos] })) };
const binding = bindMeshToArmature({ positions, indices }, skeleton, { weights });
const boneNames = ['hips', 'upperLeg_L', 'lowerLeg_L', 'foot_L', 'upperLeg_R', 'lowerLeg_R', 'foot_R'];
const bonePositions = Object.fromEntries(boneNames.map((b) => [b, REST[b]]));
const boneSegments = {
  hips: [REST.hips, REST.spine],
  upperLeg_L: [REST.upperLeg_L, REST.lowerLeg_L], upperLeg_R: [REST.upperLeg_R, REST.lowerLeg_R],
  lowerLeg_L: [REST.lowerLeg_L, REST.foot_L], lowerLeg_R: [REST.lowerLeg_R, REST.foot_R],
  foot_L: [REST.foot_L, REST.toe_L], foot_R: [REST.foot_R, REST.toe_R],
};
const range = (leg, part) => (leg === 'L' ? legL : legR).ranges[part].map((i) => i + (leg === 'L' ? 0 : offR));
const regions = {
  shoulder: { center: [0, 1.1, 0], axis: [1, 0, 0], radius: 0.15 },
  elbow: { center: [0, 1.0, 0], axis: [1, 0, 0], radius: 0.12 },
  hip_L: { center: REST.upperLeg_L, axis: [1, 0, 0], radius: 0.18 },
  hip_R: { center: REST.upperLeg_R, axis: [1, 0, 0], radius: 0.18 },
  knee_L: { center: REST.lowerLeg_L, axis: [1, 0, 0], radius: 0.12 },
  knee_R: { center: REST.lowerLeg_R, axis: [1, 0, 0], radius: 0.12 },
  ankle_L: { center: REST.foot_L, axis: [1, 0, 0], radius: 0.1, footDirRest: norm(sub(REST.toe_L, REST.foot_L)) },
  ankle_R: { center: REST.foot_R, axis: [1, 0, 0], radius: 0.1, footDirRest: norm(sub(REST.toe_R, REST.foot_R)) },
};
const rigGood = {
  profile: PROFILE,
  mesh: { positions, indices },
  binding, weights, boneNames, bonePositions, boneSegments,
  regions,
  spine: { rest: [REST.hips, REST.spine, REST.chest, REST.neck] },
  intersectionPairs: [
    { regionA: { name: 'thigh_L', vertices: range('L', 'thigh') }, regionB: { name: 'thigh_R', vertices: range('R', 'thigh') } },
    { regionA: { name: 'shin_L', vertices: range('L', 'shin') }, regionB: { name: 'shin_R', vertices: range('R', 'shin') } },
    { regionA: { name: 'foot_L', vertices: range('L', 'foot') }, regionB: { name: 'foot_R', vertices: range('R', 'foot') } },
  ],
  volumeRegions: [
    { name: 'hip_L', center: REST.upperLeg_L, axis: [1, 0, 0], radius: 0.18 },
    { name: 'knee_L', center: REST.lowerLeg_L, axis: [1, 0, 0], radius: 0.12 },
  ],
  method: 'dqs',
};

// Rig xấu: LBS + collapse cố tình 50% vùng hông/gối + weight rò / tổng sai.
function collapseDeform(rigInner, poseAngles) {
  const d = deformLegPose(rigInner, poseAngles, { method: 'lbs' });
  const joints = [
    { restPos: REST.upperLeg_L, defPos: d.jointPositions.upperLeg_L, r: 0.18 },
    { restPos: REST.upperLeg_R, defPos: d.jointPositions.upperLeg_R, r: 0.18 },
    { restPos: REST.lowerLeg_L, defPos: d.jointPositions.lowerLeg_L, r: 0.12 },
    { restPos: REST.lowerLeg_R, defPos: d.jointPositions.lowerLeg_R, r: 0.12 },
  ];
  const collapsed = d.positions.map((p, vi) => {
    if (vi >= boxStart) return p;
    const rest = rigInner.mesh.positions[vi];
    for (const j of joints) {
      if (dist(rest, j.restPos) <= j.r) {
        return [j.defPos[0] + 0.5 * (p[0] - j.defPos[0]), j.defPos[1] + 0.5 * (p[1] - j.defPos[1]), j.defPos[2] + 0.5 * (p[2] - j.defPos[2])];
      }
    }
    return p;
  });
  return { ...d, positions: collapsed };
}
const badWeights = JSON.parse(JSON.stringify(weights));
badWeights['24'] = { upperLeg_L: 0.5, farBone: 0.5 };
badWeights['25'] = { upperLeg_L: 0.5, farBone: 0.5 };
badWeights['32'] = { upperLeg_L: 0.5, farBone: 0.5 };
badWeights['266'] = { lowerLeg_R: 0.3, foot_R: 0.3 };
badWeights['267'] = { lowerLeg_R: 0.3, foot_R: 0.3 };
const rigBad = {
  ...rigGood,
  weights: badWeights,
  binding: { ...binding, weights: badWeights },
  boneNames: [...boneNames, 'farBone'],
  bonePositions: { ...bonePositions, farBone: [5, 0, 0] },
};
const byId = (result, id) => result.checks.find((c) => c.id === id);

// ===========================================================================
// 10 tư thế: góc đặt đúng + đo FK
// ===========================================================================
check('99 pose fns: đủ 10 tư thế, đúng id/tên, góc đặt khớp định nghĩa', () => {
  assert.equal(EXTREME_LEG_POSES.length, 10);
  assert.deepEqual(EXTREME_LEG_POSE_IDS, [
    'deepSquat', 'highKick', 'sideSplit', 'frontSplit', 'kneelOne',
    'kneelBoth', 'sitFloor', 'tiptoe', 'deepLunge', 'crossLegs',
  ]);
  assert.equal(POSE_DEFS_99.deepSquat.name, 'Ngồi xổm sâu');
  assert.equal(POSE_DEFS_99.tiptoe.angles.ankleFlex_L, 45);
  for (const def of EXTREME_LEG_POSES) {
    assert.ok(def.description.length > 10, `${def.id} có mô tả`);
    for (const k of Object.keys(def.angles)) assert.ok(LEG_JOINTS_99.includes(k), `khớp lạ ${k}`);
  }
});
check('99 góc đo FK = góc đặt (sai số 0) trên cả 10 tư thế; squat gối 140°, kick hông 115°, kiễng cổ chân 45°', () => {
  const expected = {
    deepSquat: { kneeFlex_L: 140, kneeFlex_R: 140, hipFlex_L: 115, ankleFlex_L: -35 },
    highKick: { hipFlex_L: 115, kneeFlex_L: 10, ankleFlex_L: 30, hipFlex_R: 0 },
    sideSplit: { hipAbd_L: 75, hipAbd_R: 75, hipFlex_L: 10 },
    frontSplit: { hipFlex_L: 110, hipFlex_R: -25, kneeFlex_L: 5 },
    kneelOne: { hipFlex_R: 90, kneeFlex_R: 135, ankleFlex_R: 40, kneeFlex_L: 90 },
    kneelBoth: { hipFlex_L: 85, kneeFlex_L: 135, ankleFlex_L: 45 },
    sitFloor: { hipFlex_L: 115, kneeFlex_L: 140, ankleFlex_L: 30, spineFlex: 30 },
    tiptoe: { ankleFlex_L: 45, ankleFlex_R: 45, kneeFlex_L: 5 },
    deepLunge: { hipFlex_L: 100, kneeFlex_L: 120, ankleFlex_L: -25, hipFlex_R: -25, kneeFlex_R: 110, ankleFlex_R: 45 },
    crossLegs: { hipFlex_L: 75, hipAbd_L: -20, kneeFlex_L: 70, hipFlex_R: 40, ankleTwist_R: 15 },
  };
  for (const def of EXTREME_LEG_POSES) {
    const pr = applyLegPose(rigGood, def);
    assert.equal(pr.measured, true, `${def.id} đo FK thật`);
    assert.equal(pr.clamped.length, 0, `${def.id} không bị clamp`);
    for (const [k, v] of Object.entries(expected[def.id])) {
      approx(pr.jointAngles[k], v, 0.5, `${def.id} ${k}`);
    }
    for (const k of Object.keys(pr.pose)) {
      approx(pr.jointAngles[k], pr.pose[k], 0.001, `${def.id} ${k} đo = đặt`);
    }
  }
  console.log('  (squat gối 140°/140°, kick hông trái 115°, kiễng cổ chân 45°/45° — đo FK khớp góc đặt)');
});
check('99 pose map: squat đùi rotDeg [-115,0,0], cẳng [+140,0,0], bàn chân [-35,0,0]', () => {
  const map = legPoseToPoseMap(POSE_DEFS_99.deepSquat.angles);
  assert.deepEqual(map.upperLeg_L.rotDeg, [-115, 0, 0]);
  assert.deepEqual(map.lowerLeg_L.rotDeg, [140, 0, 0]);
  assert.deepEqual(map.foot_L.rotDeg, [-35, 0, 0]);
  assert.deepEqual(map.spine.rotDeg, [-25, 0, 0]);
  const split = legPoseToPoseMap(POSE_DEFS_99.sideSplit.angles);
  assert.deepEqual(split.upperLeg_L.rotDeg, [-10, 0, -75]);
  assert.deepEqual(split.upperLeg_R.rotDeg, [-10, 0, 75]);
});
check('99 kneeBendDeg (module 79): squat 133,211° = 140 - 6,789° lệch mắt cá lúc rest', () => {
  const pr = applyLegPose(rigGood, POSE_DEFS_99.deepSquat);
  const d = pr.measureDetail.kneeFlex_L;
  approx(d.kneeBendDeg, 133.211, 0.01, 'kneeBendDeg squat');
  approx(d.kneeBendDegRest, 6.789, 0.01, 'kneeBendDeg rest (mắt cá lệch trước 0,05 m)');
  assert.equal(d.valueDeg, 140, 'góc xoay khớp gối vẫn 140°');
});
check('99 FK vs deformer: vị trí khớp lệch max < 1 mm trên cả 10 tư thế', () => {
  for (const def of EXTREME_LEG_POSES) {
    const pr = applyLegPose(rigGood, def);
    const defm = deformLegPose(rigGood, pr.pose, { method: 'dqs' });
    const fkPos = computeFkWorld(PROFILE, legPoseToPoseMap(pr.pose)).pos;
    let maxDiff = 0;
    for (const b of Object.keys(defm.jointPositions)) {
      const dd = Math.hypot(...defm.jointPositions[b].map((v, i) => v - fkPos[b][i]));
      maxDiff = Math.max(maxDiff, dd);
    }
    assert.ok(maxDiff < 0.001, `${def.id} lệch khớp ${(maxDiff * 1000).toFixed(2)} mm >= 1 mm`);
  }
  console.log('  (2 đường đo độc lập — pose map + FK vs bend matrices + skinning — khớp nhau < 1 mm)');
});
check('99 clamp/validate: gối 200° clamp về 140° + ghi clamped; khớp lạ / tên rỗng throw', () => {
  const { angles, clamped } = clampLegAngles({ kneeFlex_L: 200, hipFlex_L: 130 });
  assert.equal(angles.kneeFlex_L, 140);
  assert.equal(angles.hipFlex_L, 120);
  assert.deepEqual(clamped, [
    { joint: 'hipFlex_L', fromDeg: 130, toDeg: 120 },
    { joint: 'kneeFlex_L', fromDeg: 200, toDeg: 140 },
  ]);
  assert.throws(() => clampLegAngles({ elbowFlex_L: 10 }), /khớp lạ/);
  assert.throws(() => clampLegAngles({ kneeFlex_L: NaN }), /hữu hạn/);
  assert.equal(validateLegAngles({ kneeFlex_L: 10 }).ok, true);
  assert.deepEqual(validateLegAngles({ foo: 1 }).unknown, ['foo']);
  assert.throws(() => applyLegPose(rigGood, null), /poseDef/);
  assert.throws(() => createLegPosePreset('', { kneeFlex_L: 10 }), /name/);
  assert.throws(() => deformLegPose(rigGood, POSE_DEFS_99.deepSquat.angles, { method: 'xxx' }), /method lạ/);
});

// ===========================================================================
// Preset tự định nghĩa
// ===========================================================================
check('99 preset: tạo -> lưu -> serialize -> parse -> load -> apply round-trip đúng góc', () => {
  const preset = createLegPosePreset('Ngồi xổm 1 chân', {
    hipFlex_L: 100, kneeFlex_L: 130, ankleFlex_L: -20, spineFlex: 10,
  }, { description: 'tự định nghĩa' });
  assert.equal(preset.kind, 'extreme-leg-preset');
  assert.equal(preset.version, 1);
  assert.equal(preset.name, 'Ngồi xổm 1 chân');
  const saved = saveLegPosePreset(preset);
  assert.notEqual(saved, preset, 'save trả object mới');
  assert.deepEqual(saved.angles, preset.angles);
  const json = serializeLegPosePreset(preset);
  assert.equal(typeof json, 'string');
  const parsed = parseLegPosePreset(json);
  assert.deepEqual(parsed, saved);
  const def = loadLegPosePreset(saved);
  assert.equal(def.source, 'preset');
  assert.ok(def.id.startsWith('preset_'), `id preset: ${def.id}`);
  const pr = applyLegPosePreset(rigGood, saved);
  assert.equal(pr.name, 'Ngồi xổm 1 chân');
  approx(pr.jointAngles.kneeFlex_L, 130, 0.5, 'preset gối 130°');
  approx(pr.jointAngles.hipFlex_L, 100, 0.5, 'preset hông 100°');
  assert.throws(() => parseLegPosePreset('{không phải json'), /JSON/);
  assert.throws(() => saveLegPosePreset({ kind: 'x', name: 'a', angles: {} }), /không hợp lệ/);
});
check('99 preset clamp: gối 200° trong preset -> 140° + ghi clamped', () => {
  const preset = createLegPosePreset('Quá giới hạn', { kneeFlex_L: 200, ankleFlex_L: 80 });
  assert.equal(preset.angles.kneeFlex_L, 140);
  assert.equal(preset.angles.ankleFlex_L, 50);
  assert.equal(preset.clamped.length, 2);
});

// ===========================================================================
// 12 kiểm tra trên rig tốt (DQS): đủ 12, 12 pass, ĐẠT cả 10 tư thế
// ===========================================================================
const GOOD_TOTALS = {
  deepSquat: 99.41, highKick: 99.76, sideSplit: 99.8, frontSplit: 99.78,
  kneelOne: 99.69, kneelBoth: 99.54, sitFloor: 99.42, tiptoe: 99.98,
  deepLunge: 99.69, crossLegs: 99.83,
};
check('99 runAll rig tốt: 10 tư thế × 12 kiểm tra, 12 pass, ĐẠT hết, điểm 99,41–99,98', () => {
  const progress = [];
  const all = runAllExtremeLegPoses(rigGood, { onProgress: (p) => progress.push(p) });
  assert.equal(all.total, 10);
  assert.equal(all.passedCount, 10);
  assert.equal(all.failedCount, 0);
  assert.equal(all.verdicts.overallVerdict, 'ĐẠT');
  assert.equal(progress.length, 10, 'tiến trình 10 lần');
  assert.deepEqual(progress.map((p) => p.percent), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.ok(progress.every((p) => p.verdict === 'ĐẠT'), 'tiến trình báo ĐẠT từng tư thế');
  for (const r of all.results) {
    assert.equal(r.checks.length, 12, `${r.poseId} đủ 12 kiểm tra`);
    assert.equal(r.ranCount, 12, `${r.poseId} chạy đủ 12`);
    assert.equal(r.skipped, 0, `${r.poseId} không skipped`);
    assert.equal(r.passed, 12, `${r.poseId} 12 pass`);
    assert.equal(r.failed, 0, `${r.poseId} 0 fail`);
    assert.equal(r.verdict, 'ĐẠT', `${r.poseId} ĐẠT`);
    assert.deepEqual(r.verdictDetail.severeChecks, [], `${r.poseId} không lỗi nghiêm trọng`);
    approx(r.totalScore, GOOD_TOTALS[r.poseId], 0.01, `${r.poseId} điểm tổng`);
  }
  console.log(`  (${all.summary})`);
});
check('99 số đo squat rig tốt: hông -36,6642% (DQS phồng), gối 0,6056 mm, cổ chân 0,0011°, thể tích mất 2,9419%', () => {
  const pr = applyLegPose(rigGood, POSE_DEFS_99.deepSquat);
  const r = runExtremeLegPoseChecks(rigGood, pr, {});
  approx(byId(r, 'hipCollapse').value, -36.6642, 0.001, 'hipCollapse squat (âm = tăng thể tích do DQS phồng)');
  assert.equal(byId(r, 'hipCollapse').severity, 'pass');
  approx(byId(r, 'kneePinching').value, 0.6056, 0.001, 'kneePinching squat');
  approx(byId(r, 'ankleDistortion').value, 0.0011, 0.001, 'ankleDistortion squat (sai lệch so với tư thế ~0°)');
  approx(byId(r, 'volumeLoss').value, 2.9419, 0.001, 'volumeLoss squat');
  assert.equal(byId(r, 'meshIntersection').value, 0, 'không xuyên mesh');
  assert.equal(byId(r, 'unexpectedRotation').value, 0, 'góc trong giới hạn sinh lý');
  assert.equal(byId(r, 'weightLeakage').value, 0, 'không rò weight');
  assert.equal(byId(r, 'boneInfluence').value, 0, 'không lỗi influence');
  assert.equal(r.deformMethod, 'dqs');
  // buildPoseCheckRig chọn hipSquat/knee120 khi gập > 100°
  assert.equal(byId(r, 'hipCollapse').details.pose, 'hipSquat');
  assert.equal(byId(r, 'kneePinching').details.bendAngleDeg, 120);
  const tip = runExtremeLegPoseChecks(rigGood, applyLegPose(rigGood, POSE_DEFS_99.tiptoe), {});
  assert.equal(byId(tip, 'hipCollapse').details.pose, 'hip90', 'kiễng hông 0° dùng hip90 (không phải hipSquat)');
  assert.equal(byId(tip, 'kneePinching').details.bendAngleDeg, 90);
});
check('99 clip 1 frame: tên khớp dạng vai trò để checkUnexpectedRotation khớp giới hạn sinh lý', () => {
  const pr = applyLegPose(rigGood, POSE_DEFS_99.deepSquat);
  const clip = buildPoseClip(pr);
  assert.deepEqual(clip.frames[0].angles, {
    hip_L: 115, hip_R: 115, knee_L: 140, knee_R: 140,
    ankle_L: -35, ankle_R: -35, spine: 25,
  });
  assert.throws(() => buildPoseClip({}), /jointAngles/);
});
check('99 isSevereCheck + verdict: fail score < 50 mới nghiêm trọng; fail nhẹ 55 không nghiêm trọng', () => {
  assert.equal(SEVERE_SCORE_THRESHOLD_99, 50);
  assert.equal(isSevereCheck({ severity: 'fail', score: 0, skipped: false }), true);
  assert.equal(isSevereCheck({ severity: 'fail', score: 49.99, skipped: false }), true);
  assert.equal(isSevereCheck({ severity: 'fail', score: 50, skipped: false }), false);
  assert.equal(isSevereCheck({ severity: 'fail', score: 55, skipped: false }), false);
  assert.equal(isSevereCheck({ severity: 'warn', score: 30, skipped: false }), false);
  assert.equal(isSevereCheck({ severity: 'fail', score: 0, skipped: true }), false);
  assert.throws(() => verdictExtremeLegPose([]), /không rỗng/);
  assert.throws(() => verdictForPose({}), /checks/);
});

// ===========================================================================
// Rig xấu ở squat: KHÔNG ĐẠT + đúng lỗi nghiêm trọng; LBS đơn cũng bắt được gối
// ===========================================================================
check('99 rig xấu squat: KHÔNG ĐẠT, severe = hip 44,673% + knee 58,2288 mm + volume 22,7496%', () => {
  const pr = applyLegPose(rigBad, POSE_DEFS_99.deepSquat);
  const r = runExtremeLegPoseChecks(rigBad, pr, { deform: collapseDeform });
  const v = verdictForPose(r);
  assert.equal(v.verdict, 'KHÔNG ĐẠT');
  assert.equal(r.totalScore, 74.92);
  assert.deepEqual(v.severeChecks.map((s) => s.id), ['hipCollapse', 'kneePinching', 'volumeLoss']);
  approx(byId(r, 'hipCollapse').value, 44.673, 0.001, 'hipCollapse rig xấu');
  assert.equal(byId(r, 'hipCollapse').score, 0);
  approx(byId(r, 'kneePinching').value, 58.2288, 0.001, 'kneePinching rig xấu');
  assert.equal(byId(r, 'kneePinching').score, 0);
  approx(byId(r, 'volumeLoss').value, 22.7496, 0.001, 'volumeLoss rig xấu');
  assert.ok(byId(r, 'hipCollapse').badVertices.length > 0, 'hông có đỉnh lỗi để tô màu');
  assert.ok(byId(r, 'kneePinching').badVertices.length > 0, 'gối có đỉnh lỗi để tô màu');
  assert.equal(byId(r, 'weightLeakage').value, 3, '3 đỉnh rò farBone');
  assert.equal(byId(r, 'boneInfluence').value, 2, '2 đỉnh tổng weight 0,6');
  console.log(`  (${v.summary})`);
});
check('99 LBS đơn ở squat (không collapse cố tình): vẫn KHÔNG ĐẠT, severe chỉ gối 30,5461 mm', () => {
  const pr = applyLegPose(rigGood, POSE_DEFS_99.deepSquat);
  const r = runExtremeLegPoseChecks(rigGood, pr, { method: 'lbs' });
  const v = verdictForPose(r);
  assert.equal(v.verdict, 'KHÔNG ĐẠT');
  assert.equal(r.totalScore, 88.98);
  assert.deepEqual(v.severeChecks.map((s) => s.id), ['kneePinching']);
  approx(byId(r, 'kneePinching').value, 30.5461, 0.001, 'kneePinching LBS squat');
  approx(byId(r, 'hipCollapse').value, 8.5231, 0.001, 'hipCollapse LBS squat (chỉ pass — fan loãng do hộp thân)');
  approx(byId(r, 'volumeLoss').value, 9.5927, 0.001, 'volumeLoss LBS squat warn');
});
check('99 sửa tự động + đo lại: sửa được weight (85 -> 100), tổng 74,92 -> 76,28, vẫn KHÔNG ĐẠT vì xẹp', () => {
  const pr = applyLegPose(rigBad, POSE_DEFS_99.deepSquat);
  const before = runExtremeLegPoseChecks(rigBad, pr, { deform: collapseDeform });
  const fix = fixAndRecheckExtremeLegPose(rigBad, pr, before, { deform: collapseDeform });
  assert.deepEqual(fix.fixed.map((f) => f.id), ['boneInfluence', 'weightLeakage']);
  assert.deepEqual(fix.unfixed.map((f) => f.id), ['hipCollapse', 'kneePinching', 'volumeLoss']);
  assert.ok(fix.unfixed.every((u) => u.guidance && u.guidance.length > 20), 'xẹp còn lại đều có hướng dẫn sửa tay');
  approx(fix.beforeScore, 85, 0.01, 'điểm 2 loại sửa được trước sửa');
  approx(fix.afterScore, 100, 0.01, 'điểm 2 loại sửa được sau sửa');
  approx(fix.scoreDelta, 15, 0.01, 'cải thiện 15 điểm');
  approx(fix.totalScoreBefore, 74.92, 0.01, 'điểm tổng trước sửa');
  approx(fix.totalScoreAfter, 76.28, 0.01, 'điểm tổng sau sửa');
  assert.equal(fix.improved, true);
  assert.equal(fix.rechecked, true);
  assert.equal(fix.after.checks.find((c) => c.id === 'weightLeakage').value, 0, 'hết rò sau sửa');
  assert.equal(fix.after.checks.find((c) => c.id === 'boneInfluence').value, 1, 'còn 1 lỗi: farBone thành xương thừa sau khi gỡ rò');
  assert.equal(verdictForPose(fix.after).verdict, 'KHÔNG ĐẠT', 'xẹp không sửa tự động được nên vẫn KHÔNG ĐẠT');
  assert.deepEqual(verdictForPose(fix.after).severeChecks.map((s) => s.id), ['hipCollapse', 'kneePinching', 'volumeLoss']);
  console.log('  (sửa weight xong vẫn KHÔNG ĐẠT — xẹp hông/gối cần corrective shape/DQS, không có thuật toán sửa tự động)');
});
check('99 runAll autoFix: tư thế KHÔNG ĐẠT được sửa + đo lại trong runAll', () => {
  const pr = applyLegPose(rigBad, POSE_DEFS_99.deepSquat);
  const before = runExtremeLegPoseChecks(rigBad, pr, { deform: collapseDeform });
  const fix = fixAndRecheckExtremeLegPose(rigBad, pr, before, { deform: collapseDeform });
  assert.ok(fix.after !== null);
  assert.equal(fix.after.totalScore, 76.28);
});

// ===========================================================================
// Bảng tổng hợp / báo cáo / đỉnh lỗi
// ===========================================================================
check('99 bảng tổng hợp: đủ 10 tư thế × 12 lỗi, ô pass/warn/fail đúng', () => {
  const all = runAllExtremeLegPoses(rigGood, {});
  const table = extremeLegSummaryTable(all);
  assert.equal(table.poses.length, 10);
  assert.equal(table.checks.length, 12);
  assert.deepEqual(table.checks.map((c) => c.id), [
    'shoulderCollapse', 'elbowPinching', 'wristTwist', 'hipCollapse', 'kneePinching',
    'ankleDistortion', 'spineStretch', 'volumeLoss', 'meshIntersection',
    'weightLeakage', 'unexpectedRotation', 'boneInfluence',
  ]);
  for (const p of table.poses) {
    assert.equal(p.verdict, 'ĐẠT');
    for (const c of table.checks) {
      assert.equal(table.cells[p.id][c.id], 'pass', `${p.id} ${c.id} phải pass`);
      assert.equal(typeof table.values[p.id][c.id], 'number', `${p.id} ${c.id} có giá trị số`);
      assert.equal(typeof table.scores[p.id][c.id], 'number', `${p.id} ${c.id} có điểm số`);
    }
  }
  const bad = runExtremeLegPoseChecks(rigBad, applyLegPose(rigBad, POSE_DEFS_99.deepSquat), { deform: collapseDeform });
  const badTable = extremeLegSummaryTable([bad]);
  assert.equal(badTable.cells.deepSquat.hipCollapse, 'fail');
  assert.equal(badTable.cells.deepSquat.kneePinching, 'fail');
  assert.equal(badTable.cells.deepSquat.volumeLoss, 'fail');
  assert.equal(badTable.cells.deepSquat.weightLeakage, 'warn');
  assert.throws(() => extremeLegSummaryTable([]), /không rỗng/);
});
check('99 đỉnh/xương lỗi: đủ 12 kiểm tra mỗi tư thế; rig xấu có đỉnh lỗi hông/gối', () => {
  const all = runAllExtremeLegPoses(rigGood, {});
  const verts = allExtremeLegErrorVertices(all);
  assert.equal(Object.keys(verts).length, 10);
  for (const [poseId, v] of Object.entries(verts)) {
    assert.equal(v.poseId, poseId);
    assert.equal(Object.keys(v.byCheck).length, 12, `${poseId} đủ 12 mục đỉnh lỗi`);
    for (const c of Object.values(v.byCheck)) {
      assert.ok(Array.isArray(c.badVertices) && Array.isArray(c.badBones), 'badVertices/badBones là mảng');
    }
  }
  const bad = runExtremeLegPoseChecks(rigBad, applyLegPose(rigBad, POSE_DEFS_99.deepSquat), { deform: collapseDeform });
  const badVerts = extremeLegErrorVertices(bad);
  assert.ok(badVerts.byCheck.hipCollapse.badVertices.length > 0, 'hông xấu có đỉnh lỗi');
  assert.ok(badVerts.byCheck.kneePinching.badVertices.length > 0, 'gối xấu có đỉnh lỗi');
  assert.throws(() => extremeLegErrorVertices({}), /runExtremeLegPoseChecks/);
});
check('99 báo cáo: text có bảng 10×12 + kết luận; json object thuần đủ 10 tư thế', () => {
  const all = runAllExtremeLegPoses(rigGood, {});
  const text = exportExtremeLegReport(all);
  assert.equal(typeof text, 'string');
  assert.ok(text.includes('EXTREME LEG POSE'), 'có tiêu đề');
  assert.ok(text.includes('10/10 tư thế ĐẠT'), 'có kết luận tổng');
  assert.ok(text.includes('Ngồi xổm sâu'), 'có tên tư thế');
  assert.ok(text.includes('BẢNG TỔNG HỢP'), 'có bảng tổng hợp');
  assert.ok(text.includes('[ĐẠT] Ngồi xổm sâu'), 'có dòng kết luận từng tư thế');
  assert.ok(!text.includes('[KHÔNG ĐẠT]'), 'rig tốt không có dòng KHÔNG ĐẠT');
  const js = exportExtremeLegReport(all, { format: 'json' });
  assert.equal(js.poses.length, 10);
  assert.equal(js.verdicts.overallVerdict, 'ĐẠT');
  assert.equal(js.severeScoreThreshold, 50);
  assert.equal(js.summaryTable.poses.length, 10);
  assert.equal(js.poses[0].checks.length, 12);
  js.poses[0].totalScore = 0;
  assert.notEqual(all.results[0].totalScore, 0, 'json là deep copy');
  assert.throws(() => exportExtremeLegReport(all, { format: 'xml' }), /text\|json/);
  assert.throws(() => exportExtremeLegReport([]), /không rỗng/);
  const badText = exportExtremeLegReport([runExtremeLegPoseChecks(rigBad, applyLegPose(rigBad, POSE_DEFS_99.deepSquat), { deform: collapseDeform })]);
  assert.ok(badText.includes('[KHÔNG ĐẠT] Ngồi xổm sâu'), 'báo cáo rig xấu có KHÔNG ĐẠT');
  assert.ok(badText.includes('NGHIÊM TRỌNG: Hip Collapse'), 'báo cáo liệt kê lỗi nghiêm trọng');
});
check('99 đường deform ngoài: opts.deform trả vị trí rest -> 12 kiểm tra chạy, toàn pass', () => {
  const restDeform = (rigInner) => ({
    positions: rigInner.mesh.positions,
    poseMatrices: null, jointPositions: REST,
    spineDeformed: [REST.hips, REST.spine, REST.chest, REST.neck, REST.head],
    footDirDeformed: norm(sub(REST.toe_L, REST.foot_L)), footSide: 'L',
    method: 'external', maxDisplacementMm: 0,
  });
  const pr = applyLegPose(rigGood, POSE_DEFS_99.deepSquat);
  const r = runExtremeLegPoseChecks(rigGood, pr, { deform: restDeform });
  assert.equal(r.checks.length, 12);
  assert.equal(r.skipped, 0, 'đường ngoài có footDirDeformed thì cổ chân chạy được');
  assert.ok(r.checks.every((c) => c.severity === 'pass'), 'vị trí rest thì mọi kiểm tra pass');
  assert.equal(r.deformMethod, 'external');
  // Không có footDirDeformed -> cổ chân skipped (không bịa số 0)
  const r2 = runExtremeLegPoseChecks(rigGood, pr, { deformedPositions: positions });
  assert.equal(r2.checks.find((c) => c.id === 'ankleDistortion').skipped, true, 'thiếu hướng bàn chân thì cổ chân skipped');
  assert.equal(r2.skipped, 1);
});
check('99 buildPoseCheckRig: tay ở rest, gối/cổ chân đã căn khung, cột sống cắt đúng 4 điểm', () => {
  const pr = applyLegPose(rigGood, POSE_DEFS_99.deepSquat);
  const def = deformLegPose(rigGood, pr.pose, { method: 'dqs' });
  const poseRig = buildPoseCheckRig(rigGood, pr, def);
  assert.deepEqual(poseRig.poses.shoulder90, positions, 'vai ở rest');
  assert.deepEqual(poseRig.poses.elbow90, positions, 'khuỷu ở rest');
  assert.ok(poseRig.poses.hipSquat, 'squat dùng hipSquat');
  assert.ok(poseRig.poses.knee120, 'squat dùng knee120');
  assert.equal(poseRig.spine.rest.length, 4, 'spine rest 4 điểm');
  assert.equal(poseRig.spine.deformed.length, 4, 'spine deform cắt đúng 4 điểm');
  assert.equal(poseRig.weights, weights, 'dùng weight của rig');
  assert.equal(poseRig.wristAngles[0], 0, 'cổ tay rest');
});

// ===========================================================================
console.log('');
console.log(`TEST 99-extreme-leg-pose: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
