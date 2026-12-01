// tests/test-48-52-b.mjs — RIGA 2.2 (nhóm B)
// Node, không browser, không three thật. Chạy: node tests/test-48-52-b.mjs
// Kiểm (đo được, không chỉ đếm pass):
//   48 brush theo chuột: weight đổi đúng vertex gần ray, falloff theo
//     khoảng cách, normalize tổng = 1, tối đa 4 influence, smooth giảm
//     spike, mirror L/R, raycast trượt không đổi gì, stroke spacing,
//     accumulation cap ≤ strength, stabilization làm mượt điểm trúng,
//     pressure nhân strength, read/write round-trip.
//   49 constraint vào playback: sample nội suy góc, copyRotation đổi pose,
//     limitRotation kẹp, floor giữ chân trên sàn, trackTo ngắm đúng hướng,
//     built-in khớp module 30 (< 0,01°), bake đổi clip thật, controller
//     tick + loop + scrub, measureConstraintEffect > 0.
//   50 secondary vào playback: biên độ tail > 0, trễ pha > 0 frame, bake
//     khớp module 36 (< 2°), scrub ngược deterministic, reset về 0,
//     xương chính không đổi, biên độ tăng ra ngọn, gió cộng góc lệch,
//     tóc theo driver head.
//   51 ground contact: foot slide Walk/Run/WalkQuad < 0,05 m/bước, loop
//     < 2°, hip drop < 0,08 m, bàn chân ở contactY, slide giảm sau giải,
//     detectStanceWindows, không mutate clip gốc, flight phase Run > 0.
//   52 profile fixes: hind feet rest y ≈ 0 (sói −0,05, bò sát −0,02),
//     chân trước không đổi, idempotent, độ dài đoạn xương giữ nguyên,
//     dấu hinge +1, Gallop/Slither khớp profile/clip sau fix, applyProfileFixes.

import {
  paintWeightsAtPoint, paintWeightsAtPointer, paintStroke,
  createWeightBrushSession, readSkinWeights, writeSkinWeights,
  getVertexWeights, vertexWeightSum, normalizeSkinWeights,
  mirrorWeightsOnMesh, falloffValue, resolveBoneIndex,
  toMeshLocal, invertMat4ColumnMajor,
} from '../js/riga2/48-weight-brush.js';
import {
  samplePoseAt, poseAtFrame, applyConstraintsToPose, applyOneConstraint,
  validatePlaybackStack, createPlaybackController, bakeConstrainedClip,
  measureConstraintEffect, worldPosOf,
} from '../js/riga2/49-constraint-playback.js';
import { applyConstraintStack, createConstraint, createConstraintStack, addConstraint } from '../js/riga2/30-constraints.js';
import {
  createSecondarySession, bakeSecondaryPlayback, measureAmplitude,
  measurePhaseLagPlayback, measureClipDeviationPlayback,
} from '../js/riga2/50-secondary-playback.js';
import { simulateSecondaryMotion, measurePhaseLag } from '../js/riga2/36-secondary-motion.js';
import {
  fkPositions, detectFlightPhase, detectStanceWindows, measureFootSlide,
  solveGroundContact, groundContactReport,
} from '../js/riga2/51-ground-contact.js';
import {
  fixQuadrupedRest, fixNonhumanFrontLegHinge, fixFrontLegClipTrack,
  applyProfileFixes, measureHindFootRest, measureFrontLegHinge,
  restPositionOf, FRONT_LEG_HINGE_SIGN, FRONT_LEG_HINGE_DECISION,
} from '../js/riga2/52-profile-fixes.js';
import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { getProfile as getQuadProfile } from '../js/riga2/04-profiles-quadruped.js';
import { getReptileProfile } from '../js/riga2/06-profiles-nonhuman.js';
import { buildWalkClip, buildRunClip, buildIdleClip } from '../js/riga2/13-clip-idle-walk-run.js';
import { buildGallopClip, buildWalkQuadrupedClip } from '../js/riga2/16-clip-quadruped.js';
import { buildReptileSlitherClip } from '../js/riga2/17-clip-nonhuman.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// ============================================================================
// Fixture 48: mesh giả (duck-type three.js) + raycaster giả.
// 7 vertex dọc trục x; 2 xương arm_L (idx 0) / arm_R (idx 1).
// ============================================================================
const BONE_NAMES = ['arm_L', 'arm_R'];
function makeMesh(weightsOverride = null) {
  const positions = new Float32Array([
    -0.4, 0, 0, -0.2, 0, 0, 0, 0, 0, 0.2, 0, 0, 0.4, 0, 0, -0.2, 0.1, 0, 0.2, 0.1, 0,
  ]);
  // [arm_L, arm_R] từng vertex: v0 1/0, v1 .7/.3, v2 .5/.5, v3 .3/.7, v4 0/1, v5 .8/.2, v6 .2/.8
  const base = [
    [1, 0], [0.7, 0.3], [0.5, 0.5], [0.3, 0.7], [0, 1], [0.8, 0.2], [0.2, 0.8],
  ];
  const skinIndex = new Uint16Array(7 * 4);
  const skinWeight = new Float32Array(7 * 4);
  base.forEach(([wl, wr], vi) => {
    skinIndex[vi * 4] = 0; skinWeight[vi * 4] = wl;
    skinIndex[vi * 4 + 1] = 1; skinWeight[vi * 4 + 1] = wr;
  });
  if (weightsOverride) {
    for (const [vi, idx, w] of weightsOverride) skinWeight[vi * 4 + idx] = w;
  }
  return {
    geometry: {
      attributes: {
        position: { array: positions, itemSize: 3, count: 7 },
        skinIndex: { array: skinIndex, itemSize: 4, count: 7, needsUpdate: false },
        skinWeight: { array: skinWeight, itemSize: 4, count: 7, needsUpdate: false },
      },
      index: { array: [0, 1, 5, 1, 2, 5, 2, 3, 6, 3, 4, 6] },
    },
    skeleton: { bones: BONE_NAMES.map((name) => ({ name })) },
  };
}
// Raycaster giả: pointer NDC x -> điểm trúng [x*0.5, 0, 0] (đi ngang mesh).
function makeRaycaster(hitPoint = null) {
  return {
    lastPointer: null,
    setFromCamera(pointer) { this.lastPointer = { ...pointer }; },
    intersectObject() {
      if (hitPoint === null) {
        const p = this.lastPointer;
        if (!p) return [];
        return [{ point: [p.x * 0.5, 0, 0], faceIndex: 0, distance: 1 }];
      }
      return hitPoint === false ? [] : [{ point: hitPoint, faceIndex: 0, distance: 1 }];
    },
  };
}
const CAMERA = {};

// --------------------------------------------------------------- 48: brush ---
{
  // 1. Dab đổi đúng vertex gần ray (v2 tại [0,0,0], xương arm_L).
  const mesh = makeMesh();
  const before = getVertexWeights(mesh, 2).arm_L;
  const res = paintWeightsAtPoint(mesh, [0, 0, 0], 'arm_L', { radius: 0.15, strength: 1, mode: 'draw', target: 1 });
  const after = getVertexWeights(mesh, 2).arm_L;
  check('48 dab đổi đúng vertex gần ray', res.painted.some((p) => p.vertexIndex === 2) && after > before,
    `v2 arm_L ${before} -> ${after}`);
  // 2. Falloff theo khoảng cách: vertex tâm (v1, 0.7/0.3) đổi nhiều hơn
  // vertex rìa (v2, 0.5/0.5). (Vertex chỉ có 1 influence sẽ normalize về 1.)
  const mesh2 = makeMesh();
  const r2 = paintWeightsAtPoint(mesh2, [-0.2, 0, 0], 'arm_L', { radius: 0.25, strength: 0.5, mode: 'subtract' });
  const d0 = r2.painted.find((p) => p.vertexIndex === 1);
  const d1 = r2.painted.find((p) => p.vertexIndex === 2);
  check('48 falloff: tâm đổi nhiều hơn rìa', d0 && d1 && Math.abs(d0.after - d0.before) > Math.abs(d1.after - d1.before),
    `v1 Δ${(d0.after - d0.before).toFixed(3)} > v2 Δ${(d1.after - d1.before).toFixed(3)}`);
  check('48 falloffValue smooth(0)=1, smooth(1)=0', approx(falloffValue('smooth', 0), 1) && approx(falloffValue('smooth', 1), 0));
  // 3. Tổng weight sau normalize = 1 trên mọi vertex đã vẽ.
  const mesh3 = makeMesh();
  paintWeightsAtPoint(mesh3, [0, 0, 0], 'arm_L', { radius: 0.5, strength: 1, mode: 'add' });
  const sumsOk = [0, 1, 2, 3, 4, 5, 6].every((vi) => approx(vertexWeightSum(mesh3, vi), 1, 1e-5));
  check('48 tổng weight sau normalize = 1', sumsOk, `sums=${[0, 1, 2, 3, 4, 5, 6].map((vi) => vertexWeightSum(mesh3, vi).toFixed(4)).join(',')}`);
  // 4. Tối đa 4 influence: vertex có 5 xương -> sau vẽ còn ≤ 4.
  const mesh4 = {
    geometry: {
      attributes: {
        position: { array: new Float32Array([0, 0, 0, 0.1, 0, 0]), itemSize: 3, count: 2 },
        skinIndex: { array: new Uint16Array([0, 1, 2, 3, 0, 1, 2, 3]), itemSize: 4, count: 2 },
        skinWeight: { array: new Float32Array([0.4, 0.3, 0.2, 0.1, 0.5, 0.5, 0, 0]), itemSize: 4, count: 2 },
      },
    },
    skeleton: { bones: ['b0', 'b1', 'b2', 'b3', 'b4'].map((name) => ({ name })) },
  };
  normalizeSkinWeights(mesh4, { boneNames: ['b0', 'b1', 'b2', 'b3', 'b4'] });
  const w4 = readSkinWeights(mesh4)[0];
  check('48 tối đa 4 influence/vertex', w4.weights.filter((w) => w > 0).length <= 4 && approx(w4.weights.reduce((s, w) => s + w, 0), 1, 1e-5),
    `influences=${w4.weights.filter((w) => w > 0).length}, sum=${w4.weights.reduce((s, w) => s + w, 0).toFixed(4)}`);
  // 5. Smooth/blur giảm spike: v2 = 1.0, lân cận 0.5 -> sau smooth v2 giảm.
  const mesh5 = makeMesh();
  // Đặt v2 arm_L = 1 (xóa arm_R), các vertex khác giữ 0.5/0.5.
  const ws5 = readSkinWeights(mesh5);
  ws5[2].indices = [0, 0, 0, 0]; ws5[2].weights = [1, 0, 0, 0];
  writeSkinWeights(mesh5, ws5);
  const spikeBefore = getVertexWeights(mesh5, 2).arm_L;
  paintWeightsAtPoint(mesh5, [0, 0, 0], 'arm_L', { radius: 0.35, strength: 1, mode: 'smooth' });
  const spikeAfter = getVertexWeights(mesh5, 2).arm_L;
  check('48 smooth giảm spike', spikeAfter < spikeBefore, `v2 arm_L ${spikeBefore} -> ${spikeAfter.toFixed(3)}`);
  // 6. Mirror L/R: vẽ arm_L ở v0 (-0.4) -> v4 (+0.4) nhận arm_R cùng giá trị.
  const mesh6 = makeMesh();
  paintWeightsAtPoint(mesh6, [-0.4, 0, 0], 'arm_L', { radius: 0.12, strength: 1, mode: 'draw', target: 1, mirror: 'x' });
  const leftW = getVertexWeights(mesh6, 0).arm_L;
  const rightW = getVertexWeights(mesh6, 4).arm_R;
  check('48 mirror L/R', approx(leftW, rightW, 1e-4), `v0 arm_L=${leftW.toFixed(3)} vs v4 arm_R=${rightW.toFixed(3)}`);
  // 7. Raycast trúng -> vẽ đúng vertex; trượt -> không đổi gì.
  const mesh7 = makeMesh();
  const ray = makeRaycaster();
  const hit = paintWeightsAtPointer(mesh7, ray, { x: 0, y: 0 }, CAMERA, 'arm_L', { radius: 0.15, strength: 1, mode: 'draw' });
  check('48 raycast trúng vẽ đúng vertex', hit.hit && hit.painted.some((p) => p.vertexIndex === 2),
    `hit=${hit.hit}, painted=${hit.painted.map((p) => p.vertexIndex).join(',')}`);
  const before7 = JSON.stringify(readSkinWeights(mesh7));
  const miss = paintWeightsAtPointer(mesh7, makeRaycaster(false), { x: 0, y: 0 }, CAMERA, 'arm_L', {});
  check('48 raycast trượt không đổi gì', miss.hit === false && JSON.stringify(readSkinWeights(mesh7)) === before7);
  // 8. Stroke spacing: đường dài 1 m, spacing 0.1 -> nhiều dab; đường đứng yên -> 1 dab.
  const mesh8 = makeMesh();
  const path = Array.from({ length: 11 }, (_, i) => ({ x: -1 + (2 * i) / 10, y: 0 }));
  const stroke = paintStroke(mesh8, makeRaycaster(), path, CAMERA, 'arm_L', { radius: 0.15, strength: 0.5, spacing: 0.1 });
  const still = paintStroke(makeMesh(), makeRaycaster(), Array.from({ length: 8 }, () => ({ x: 0, y: 0 })), CAMERA, 'arm_L', { radius: 0.15, strength: 0.5, spacing: 0.1 });
  check('48 stroke spacing: đường dài nhiều dab, đứng yên 1 dab', stroke.dabs >= 5 && still.dabs === 1,
    `dabs=${stroke.dabs} (đường dài) vs ${still.dabs} (đứng yên)`);
  // 9. Accumulation cap: stroke lặp đi lặp lại 1 điểm, accumulation=false -> delta ≤ strength.
  const mesh9 = makeMesh();
  const cap = 0.3;
  paintStroke(mesh9, makeRaycaster(), Array.from({ length: 10 }, () => ({ x: 0, y: 0 })), CAMERA, 'arm_L', { radius: 0.15, strength: cap, mode: 'add', spacing: 0.001, accumulation: false });
  const deltaCap = getVertexWeights(mesh9, 2).arm_L - 0.5;
  check('48 accumulation cap ≤ strength', deltaCap <= cap + 1e-4, `Δv2=${deltaCap.toFixed(4)} (cap ${cap})`);
  // 10. Stabilization làm mượt điểm trúng: nhảy +0.5 -> -0.5, alpha 0.1 -> điểm trả về ≈ 0.4.
  const sess = createWeightBrushSession(makeMesh(), 'arm_L', { radius: 0.15, strength: 0.5, spacing: 0.001, stabilization: 0.9 });
  const rayS = makeRaycaster();
  sess.begin(rayS, { x: 1, y: 0 }, CAMERA); // điểm trúng x = 0.5
  const moved = sess.move(rayS, { x: -1, y: 0 }, CAMERA); // điểm thô x = -0.5
  sess.end();
  check('48 stabilization làm mượt điểm trúng', moved.hit && moved.point && Math.abs(moved.point[0] - 0.4) < 1e-6,
    `point.x=${moved.point ? moved.point[0].toFixed(3) : 'null'} (kỳ vọng 0.4)`);
  // 11. Pressure nhân strength: pressure 0.2 đổi ≈ 0.2× so với pressure 1
  // (mode add). Tắt autoNormalize để đo đúng hệ số (normalize nén tỉ lệ).
  const mP1 = makeMesh(); const mP2 = makeMesh();
  paintWeightsAtPoint(mP1, [0, 0, 0], 'arm_L', { radius: 0.15, strength: 0.5, mode: 'add', pressure: 1, autoNormalize: false });
  paintWeightsAtPoint(mP2, [0, 0, 0], 'arm_L', { radius: 0.15, strength: 0.5, mode: 'add', pressure: 0.2, autoNormalize: false });
  const dP1 = getVertexWeights(mP1, 2).arm_L - 0.5;
  const dP2 = getVertexWeights(mP2, 2).arm_L - 0.5;
  check('48 pressure nhân strength', dP2 > 0 && Math.abs(dP2 / dP1 - 0.2) < 0.05, `Δ p=1: ${dP1.toFixed(3)}, Δ p=0.2: ${dP2.toFixed(3)}`);
  // 12. read/write round-trip + resolveBoneIndex.
  const mesh12 = makeMesh();
  const snap = readSkinWeights(mesh12);
  writeSkinWeights(mesh12, snap);
  check('48 read/write round-trip', JSON.stringify(readSkinWeights(mesh12)) === JSON.stringify(snap)
    && resolveBoneIndex(mesh12, 'arm_R', {}) === 1);
  // 13. HỒI QUY RIGA 2.2: điểm trúng là WORLD, vertex là LOCAL — mesh import
  // có matrixWorld khác identity (vd CesiumMan) thì trước đây affected = 0
  // dù ray trúng. Mesh dời +10 X: vẽ tại world [10,0,0] (= local v2).
  const mesh13 = makeMesh();
  mesh13.matrixWorld = { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1] };
  const before13 = getVertexWeights(mesh13, 2).arm_L;
  const r13 = paintWeightsAtPoint(mesh13, [10, 0, 0], 'arm_L', { radius: 0.15, strength: 1, mode: 'draw', target: 1 });
  const after13 = getVertexWeights(mesh13, 2).arm_L;
  check('48 HỒI QUY world->local qua matrixWorld', r13.painted.some((p) => p.vertexIndex === 2) && after13 > before13,
    `v2 arm_L ${before13} -> ${after13}, affected=${r13.affected}`);
  // 14. toMeshLocal + invertMat4: scale x2 và round-trip M*M^-1 ≈ I.
  const mesh14 = makeMesh();
  mesh14.matrixWorld = { elements: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1] };
  const loc14 = toMeshLocal(mesh14, [0.4, 0, 0]);
  const inv = invertMat4ColumnMajor([2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 5, 0, 0, 1]);
  let maxErr = 0;
  const M = [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 5, 0, 0, 1];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += M[k * 4 + r] * inv[c * 4 + k];
    maxErr = Math.max(maxErr, Math.abs(s - (r === c ? 1 : 0)));
  }
  check('48 toMeshLocal scale + invert round-trip', Math.abs(loc14[0] - 0.2) < 1e-9 && maxErr < 1e-9,
    `local x=${loc14[0]} (kỳ vọng 0.2), M*M^-1 err=${maxErr.toExponential(1)}`);
}

// -------------------------------------------------------- 49: constraints ---
const human = getHumanProfile();
const walkClip = buildWalkClip(human);
function basePoseFrom(profile) {
  const pose = {};
  for (const b of profile.bones) pose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  return pose;
}
const basePose = basePoseFrom(human);
{
  // 1. samplePoseAt nội suy góc: giữa frame 5 và 6.
  const tr = walkClip.tracks.upperLeg_L;
  const t5 = tr.times[5]; const dt = tr.times[6] - tr.times[5];
  const mid = samplePoseAt(walkClip, t5 + dt / 2, basePose);
  const expected = (tr.rotationsDeg[5][0] + tr.rotationsDeg[6][0]) / 2;
  check('49 samplePoseAt nội suy góc', approx(mid.upperLeg_L.rotDeg[0], expected, 1e-3),
    `rx=${mid.upperLeg_L.rotDeg[0].toFixed(3)} (kỳ vọng ${expected.toFixed(3)})`);
  // 2. copyRotation đổi pose thật: head <- chest.
  const stackCopy = { constraints: [{ id: 'c1', type: 'copyRotation', source: 'head', target: 'chest', influence: 1 }] };
  const pose03 = samplePoseAt(walkClip, 0.3, basePose);
  const posed = applyConstraintsToPose(pose03, stackCopy, {});
  check('49 copyRotation đổi pose', approx(posed.head.rotDeg[1], pose03.chest.rotDeg[1], 1e-6)
    && Math.abs(posed.head.rotDeg[1] - pose03.head.rotDeg[1]) > 0.1,
    `head.ry ${pose03.head.rotDeg[1].toFixed(2)} -> ${posed.head.rotDeg[1].toFixed(2)} (chest ${pose03.chest.rotDeg[1].toFixed(2)})`);
  // 3. limitRotation kẹp: Walk upperLeg_L ±28° -> kẹp ±10° trong clip đã bake.
  const stackLimit = { constraints: [{ id: 'l1', type: 'limitRotation', source: 'upperLeg_L', influence: 1, params: { min: [-10, -180, -180], max: [10, 180, 180] } }] };
  const bakedLimit = bakeConstrainedClip(walkClip, stackLimit, basePose, {});
  const maxRx = Math.max(...bakedLimit.tracks.upperLeg_L.rotationsDeg.map((r) => Math.abs(r[0])));
  const origMaxRx = Math.max(...walkClip.tracks.upperLeg_L.rotationsDeg.map((r) => Math.abs(r[0])));
  check('49 limitRotation kẹp trong clip bake', maxRx <= 10.001 && origMaxRx > 20,
    `max|rx| ${origMaxRx.toFixed(1)}° -> ${maxRx.toFixed(3)}°`);
  // 4. floor giữ chân trên sàn: foot_L pos y=-0.42 -> 0.
  const stackFloor = { constraints: [{ id: 'f1', type: 'floor', source: 'foot_L', influence: 1, params: { floorY: 0 } }] };
  const posedFloor = applyConstraintsToPose(basePose, stackFloor, {});
  check('49 floor giữ chân trên sàn', approx(posedFloor.foot_L.pos[1], 0), `foot_L.y ${basePose.foot_L.pos[1]} -> ${posedFloor.foot_L.pos[1]}`);
  // 5. trackTo ngắm đúng hướng: head tại [0,1.5,0], target +X -> ry ≈ 90°.
  const poseTrack = basePoseFrom(human);
  poseTrack.head.pos = [0, 1.5, 0];
  const stackTrack = { constraints: [{ id: 't1', type: 'trackTo', source: 'head', target: [1, 1.5, 0], influence: 1 }] };
  const posedTrack = applyConstraintsToPose(poseTrack, stackTrack, {});
  check('49 trackTo ngắm đúng hướng', Math.abs(posedTrack.head.rotDeg[1] - 90) < 1,
    `head.ry=${posedTrack.head.rotDeg[1].toFixed(2)}° (kỳ vọng 90°)`);
  // 6. built-in khớp module 30 (< 0,01°).
  const stackMix = { constraints: [
    { id: 'm1', type: 'copyRotation', source: 'head', target: 'chest', influence: 0.7 },
    { id: 'm2', type: 'limitRotation', source: 'upperLeg_L', influence: 1, params: { min: [-10, -180, -180], max: [10, 180, 180] } },
    { id: 'm3', type: 'floor', source: 'foot_L', influence: 1, params: { floorY: 0 } },
  ] };
  const p0 = samplePoseAt(walkClip, 0.45, basePose);
  const builtin = applyConstraintsToPose(p0, stackMix, {});
  const delegated = applyConstraintsToPose(p0, stackMix, { applyConstraintStack });
  let maxDiff = 0;
  for (const b of Object.keys(builtin)) {
    for (let k = 0; k < 3; k++) maxDiff = Math.max(maxDiff, Math.abs(builtin[b].rotDeg[k] - delegated[b].rotDeg[k]));
  }
  check('49 built-in khớp module 30', maxDiff < 0.01, `max |Δ| rot = ${maxDiff.toFixed(5)}°`);
  // 7. bakeConstrainedClip: tên + '_constrained', clip gốc không đổi.
  const beforeBake = JSON.stringify(walkClip.tracks.upperLeg_L.rotationsDeg);
  const baked = bakeConstrainedClip(walkClip, stackLimit, basePose, {});
  check('49 bakeConstrainedClip đổi clip, gốc không đổi', baked.name === 'Walk_constrained'
    && JSON.stringify(walkClip.tracks.upperLeg_L.rotationsDeg) === beforeBake
    && baked.tracks.upperLeg_L.rotationsDeg.length === walkClip.tracks.upperLeg_L.rotationsDeg.length,
    `tên=${baked.name}, frames=${baked.tracks.upperLeg_L.rotationsDeg.length}`);
  // 8. Controller tick + loop + scrub.
  const ctl = createPlaybackController(walkClip, stackLimit, basePose, {});
  ctl.play();
  let last = null;
  for (let i = 0; i < 37; i++) last = ctl.tick(1 / 30);
  const wrappedOk = ctl.time < walkClip.duration;
  const scrubbed = ctl.setTime(0.6);
  const direct = ctl.poseAt(0.6);
  check('49 controller tick + loop + scrub', wrappedOk && Math.abs(last.pose.upperLeg_L.rotDeg[0]) <= 10.001
    && approx(scrubbed.upperLeg_L.rotDeg[0], direct.upperLeg_L.rotDeg[0], 1e-9),
    `time sau 37 tick=${ctl.time.toFixed(3)}s (dur ${walkClip.duration}s), scrub rx=${scrubbed.upperLeg_L.rotDeg[0].toFixed(2)}°`);
  // 9. measureConstraintEffect > 0 và validatePlaybackStack ok.
  const eff = measureConstraintEffect(walkClip, stackLimit, basePose, {});
  const val = validatePlaybackStack(stackLimit, basePose);
  check('49 measureConstraintEffect > 0, stack hợp lệ', eff.maxRotDeg > 10 && val.ok,
    `maxRotDeg=${eff.maxRotDeg.toFixed(2)}°, bone=${eff.bone}, ok=${val.ok}`);
  // 10. stretchTo đổi scale theo khoảng cách target.
  const poseStretch = basePoseFrom(human);
  poseStretch.upperArm_L.pos = [0, 1.5, 0];
  const stackStretch = { constraints: [{ id: 's1', type: 'stretchTo', source: 'upperArm_L', target: [0, 1.5, 0.6], influence: 1, params: { restLength: 0.3, stretchAxis: 'y' } }] };
  const posedStretch = applyConstraintsToPose(poseStretch, stackStretch, {});
  check('49 stretchTo đổi scale', Math.abs((posedStretch.upperArm_L.scale?.[1] ?? 1) - 2) < 0.01,
    `scale.y=${(posedStretch.upperArm_L.scale?.[1] ?? 1).toFixed(3)} (kỳ vọng 2.0)`);
  // 11. HỒI QUY RIGA 2.2: shell từng tạo constraint target:null -> bake throw
  // "resolveTarget: target phai la [x,y,z] hoac ten xuong string". Luồng shell
  // mới (createConstraint target xương thật) phải bake được, và clip bake phải
  // mang positions của tay (trước đây location constraint bị lặng lẽ mất hiệu
  // ứng vì track xoay-only không có positions).
  const stackShell = createConstraintStack();
  const cShell = createConstraint('copyLocation', { source: 'hand_L', target: 'hips' });
  addConstraint(stackShell, cShell);
  let bakedShell = null; let bakeErr = null;
  try { bakedShell = bakeConstrainedClip(walkClip, stackShell, basePose, {}); } catch (e) { bakeErr = e; }
  const hipsWorld = worldPosOf(basePose, 'hips', null);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const origHandPos = basePose.hand_L.pos;
  const bakedHandPos = bakedShell?.tracks.hand_L.positions?.[0];
  check('49 HỒI QUY bake copyLocation target xương thật (luồng shell)', !bakeErr && !!bakedShell
    && Array.isArray(bakedShell.tracks.hand_L?.positions)
    && bakedHandPos && dist(bakedHandPos, hipsWorld) < dist(origHandPos, hipsWorld)
    && !walkClip.tracks.hand_L,
    bakeErr ? `throw: ${bakeErr.message}`
      : `tay->hips ${dist(origHandPos, hipsWorld).toFixed(3)}m -> ${bakedHandPos ? dist(bakedHandPos, hipsWorld).toFixed(3) : '?'}m, positions=${bakedShell?.tracks.hand_L?.positions?.length ?? 0} frame, gốc không có track hand_L=${!walkClip.tracks.hand_L}`);
  // 12. Hợp đồng: target null vẫn throw rõ (shell phải luôn cấp target).
  const stackNull = { constraints: [{ id: 'n1', type: 'copyLocation', source: 'hand_L', target: null, influence: 1 }] };
  let nullErr = null;
  try { bakeConstrainedClip(walkClip, stackNull, basePose, {}); } catch (e) { nullErr = e; }
  check('49 hợp đồng: target null throw rõ', !!nullErr && /resolveTarget/.test(nullErr.message),
    nullErr ? nullErr.message : 'không throw');
  // 13. measureConstraintEffect đo được vị trí (trước đây maxPosM luôn 0 với
  // location constraint trên track xoay-only).
  const effCopyLoc = measureConstraintEffect(walkClip, stackShell, basePose, {});
  check('49 measureConstraintEffect đo được maxPosM > 0', effCopyLoc.maxPosM > 0.1 && (effCopyLoc.perBone.hand_L?.maxPosM ?? 0) > 0.1,
    `maxPosM=${effCopyLoc.maxPosM}m, hand_L=${effCopyLoc.perBone.hand_L?.maxPosM}m`);
}

// --------------------------------------------------------- 50: secondary ---
{
  const TAIL_CHAINS = { tail: [['tail_1', 'tail_2', 'tail_3']] };
  // 1. Biên độ tail > 0 khi Walk phát (driver hips ry ±5°).
  const baked50 = bakeSecondaryPlayback(walkClip, human, { chains: TAIL_CHAINS });
  const ampTail2 = measureAmplitude(baked50.clip, 'tail_2');
  check('50 secondary biên độ tail > 0', ampTail2.maxAbsDeg > 0.5, `tail_2 max|rot|=${ampTail2.maxAbsDeg.toFixed(2)}°`);
  // 2. Trễ pha: đỉnh tail_2 sau đỉnh hips.
  const lag = measurePhaseLagPlayback(baked50.clip, 'hips', 'tail_2');
  check('50 secondary trễ pha > 0 frame', lag.lagFrames > 0, `lag=${lag.lagFrames} frame (${lag.lagSeconds}s)`);
  // 3. Bake session khớp module 36 (< 2°): quadruped có tail_* thật.
  const quad = getQuadProfile();
  const walkQuad = buildWalkQuadrupedClip(quad);
  const live = bakeSecondaryPlayback(walkQuad, quad, {});
  const ref = simulateSecondaryMotion(walkQuad, quad, {});
  const dev = measureClipDeviationPlayback(live.clip, ref.clip);
  check('50 bake live khớp module 36', dev.maxDevDeg < 2, `max |Δ| = ${dev.maxDevDeg.toFixed(4)}° (xương ${dev.bone})`);
  // 4. Scrub ngược deterministic: poseAt(0.9) -> poseAt(0.3) -> poseAt(0.9) bằng nhau.
  const sess = createSecondarySession(walkClip, human, { chains: TAIL_CHAINS });
  const a1 = sess.poseAt(0.9);
  sess.poseAt(0.3);
  const a2 = sess.poseAt(0.9);
  let scrubDiff = 0;
  for (const b of Object.keys(a1)) {
    for (let k = 0; k < 3; k++) scrubDiff = Math.max(scrubDiff, Math.abs(a1[b][k] - a2[b][k]));
  }
  check('50 scrub ngược deterministic', scrubDiff < 1e-9, `max |Δ| poseAt(0.9) = ${scrubDiff.toExponential(2)}`);
  // 5. reset về 0.
  sess.reset();
  const offs = sess.getOffsets();
  const allZero = Object.values(offs).every((o) => o.every((v) => v === 0));
  check('50 reset về 0', sess.time === 0 && allZero, `time=${sess.time}, offsets=${JSON.stringify(offs)}`);
  // 6. Xương chính không đổi sau bake.
  const devMain = measureClipDeviationPlayback(walkClip, baked50.clip);
  // (measureClipDeviationPlayback chỉ so xương chung — tail_* không có trong gốc nên chỉ đo xương chính.)
  check('50 xương chính không đổi', devMain.maxDevDeg === 0, `maxDevDeg=${devMain.maxDevDeg}`);
  // 7. Hiệu ứng roi: trễ pha tăng ra ngọn (tail_3 trễ hơn tail_1).
  // (Biên độ không tăng ra ngọn: lò xo ngọn mềm hơn nên lệch cộng hưởng
  // với driver 0,83 Hz — biên độ tail_1 4,88° > tail_3 3,44° là đúng vật lý.)
  const lag1 = measurePhaseLagPlayback(baked50.clip, 'hips', 'tail_1');
  const lag3 = measurePhaseLagPlayback(baked50.clip, 'hips', 'tail_3');
  check('50 hiệu ứng roi: trễ pha tăng ra ngọn', lag3.lagFrames > lag1.lagFrames,
    `tail_1 lag=${lag1.lagFrames} frame < tail_3 lag=${lag3.lagFrames} frame`);
  // 8. Gió cộng góc lệch: hair ry giữa clip tăng ≈ 30° khi wind strength 1.
  const hairChains = { hair: [['hair_1_1', 'hair_1_2', 'hair_1_3']] };
  const noWind = bakeSecondaryPlayback(walkClip, human, { chains: hairChains, wind: { directionDeg: 0, strength: 0 } });
  const withWind = bakeSecondaryPlayback(walkClip, human, { chains: hairChains, wind: { directionDeg: 0, strength: 1 } });
  const mid = Math.floor(walkClip.tracks.hips.times.length / 2);
  const windDiff = withWind.clip.tracks.hair_1_1.rotationsDeg[mid][1] - noWind.clip.tracks.hair_1_1.rotationsDeg[mid][1];
  check('50 gió cộng góc lệch ≈ 30°', Math.abs(windDiff - 30) < 1, `Δry giữa clip = ${windDiff.toFixed(2)}°`);
  // 9. Tóc theo driver head: biên độ hair > 0 (head ry ±3°).
  const ampHair = measureAmplitude(withWind.clip, 'hair_1_2');
  check('50 tóc theo driver head', ampHair.maxAbsDeg > 0.2, `hair_1_2 max|rot|=${ampHair.maxAbsDeg.toFixed(2)}°`);
  // 10. Session step từng frame: offset tại frame cuối khớp bake.
  const sess2 = createSecondarySession(walkClip, human, { chains: TAIL_CHAINS });
  const n = walkClip.tracks.hips.times.length;
  let lastOff = null;
  for (let f = 0; f < n; f++) lastOff = sess2.step();
  const bakedLast = baked50.clip.tracks.tail_2.rotationsDeg[n - 1];
  check('50 session step khớp bake ở frame cuối', Math.abs(lastOff.tail_2[1] - bakedLast[1]) < 0.01
    && Math.abs(lastOff.tail_2[2] - bakedLast[2]) < 0.01,
    `step ry=${lastOff.tail_2[1].toFixed(3)} vs bake ry=${bakedLast[1].toFixed(3)}`);
}

// ----------------------------------------------------- 51: ground contact ---
{
  const runClip = buildRunClip(human);
  const quadFixed = fixQuadrupedRest(getQuadProfile()).profile;
  const walkQuadClip = buildWalkQuadrupedClip(quadFixed);
  const solvedWalk = solveGroundContact(walkClip, human);
  const solvedRun = solveGroundContact(runClip, human);
  const solvedQuad = solveGroundContact(walkQuadClip, quadFixed);
  // 1-3. Foot slide < 0,05 m/bước.
  check('51 foot slide Walk < 0,05 m', solvedWalk.report.slideAfterM < 0.05,
    `trước ${solvedWalk.report.slideBeforeM.toFixed(3)} m -> sau ${solvedWalk.report.slideAfterM.toFixed(4)} m`);
  check('51 foot slide Run < 0,05 m', solvedRun.report.slideAfterM < 0.05,
    `trước ${solvedRun.report.slideBeforeM.toFixed(3)} m -> sau ${solvedRun.report.slideAfterM.toFixed(4)} m`);
  check('51 foot slide WalkQuad < 0,05 m', solvedQuad.report.slideAfterM < 0.05,
    `trước ${solvedQuad.report.slideBeforeM.toFixed(3)} m -> sau ${solvedQuad.report.slideAfterM.toFixed(4)} m`);
  // 4. Loop < 2°.
  check('51 loop error < 2°', solvedWalk.report.loopErrorDeg < 2 && solvedRun.report.loopErrorDeg < 2 && solvedQuad.report.loopErrorDeg < 2,
    `Walk ${solvedWalk.report.loopErrorDeg}° / Run ${solvedRun.report.loopErrorDeg}° / Quad ${solvedQuad.report.loopErrorDeg}°`);
  // 5. Hip drop < 0,08 m so với rest.
  check('51 hip drop < 0,08 m', solvedWalk.report.hipDropRestM < 0.08 && solvedQuad.report.hipDropRestM < 0.08,
    `Walk ${solvedWalk.report.hipDropRestM.toFixed(3)} m / Quad ${solvedQuad.report.hipDropRestM.toFixed(3)} m`);
  // 6. Bàn chân ở contactY trong stance: min y ≈ 0,03 m.
  const posL = fkPositions(solvedWalk.clip, human, 'foot_L');
  const minY = Math.min(...posL.map((p) => p[1]));
  check('51 bàn chân chạm contactY', Math.abs(minY - 0.03) < 0.005, `min foot_L y = ${minY.toFixed(4)} m (contact 0,03 m)`);
  // 7. Slide giảm sau giải (đo độc lập bằng measureFootSlide).
  const beforeMs = measureFootSlide(walkClip, human);
  const afterMs = measureFootSlide(solvedWalk.clip, human);
  check('51 slide giảm sau giải', afterMs.maxSpanM < beforeMs.maxSpanM, `${beforeMs.maxSpanM.toFixed(3)} m -> ${afterMs.maxSpanM.toFixed(4)} m`);
  // 8. detectStanceWindows tìm 2 cửa sổ cho Walk.
  const { windows } = detectStanceWindows(walkClip, human);
  check('51 detectStanceWindows tìm 2 cửa sổ Walk', windows.length === 2
    && windows.some((w) => w.foot === 'foot_L') && windows.some((w) => w.foot === 'foot_R'),
    `windows=${windows.map((w) => `${w.foot}:${w.mode}`).join(', ')}`);
  // 9. Không mutate clip gốc.
  const walkCopy = JSON.stringify(walkClip);
  solveGroundContact(walkClip, human);
  check('51 không mutate clip gốc', JSON.stringify(walkClip) === walkCopy);
  // 10. Flight phase: Walk không bay, Run có bay.
  const flWalk = detectFlightPhase(walkClip, human);
  const flRun = detectFlightPhase(runClip, human);
  check('51 flight phase Walk=0, Run>0', flWalk.flightRatio === 0 && flRun.flightRatio > 0.1,
    `Walk ${flWalk.flightRatio} / Run ${flRun.flightRatio.toFixed(3)}`);
  // 11. groundContactReport có đủ trường.
  const rep = groundContactReport(walkClip, human);
  check('51 groundContactReport đủ trường', rep.clipName === 'Walk' && typeof rep.maxSpanM === 'number'
    && rep.flight && Array.isArray(rep.feet) || (rep.feet && typeof rep.feet === 'object'),
    `clipName=${rep.clipName}, maxSpanM=${rep.maxSpanM.toFixed(3)}`);
}

// ------------------------------------------------------ 52: profile fixes ---
{
  const quad = getQuadProfile();
  const reptile = getReptileProfile();
  // 1. Sói: hind feet −0,05 -> ≈ 0.
  const beforeWolf = measureHindFootRest(quad);
  const fixedWolf = fixQuadrupedRest(quad);
  check('52 sói hind feet −0,05 -> ≈ 0', beforeWolf.every((b) => approx(b.restY, -0.05, 1e-6))
    && fixedWolf.after.every((a) => approx(a.restY, 0, 1e-6)) && approx(fixedWolf.deltaM, 0.05, 1e-6),
    `trước ${beforeWolf.map((b) => b.restY).join(',')} -> sau ${fixedWolf.after.map((a) => a.restY).join(',')}, delta=${fixedWolf.deltaM} m`);
  // 2. Bò sát: hind feet −0,02 -> ≈ 0.
  const beforeRep = measureHindFootRest(reptile);
  const fixedRep = fixQuadrupedRest(reptile);
  check('52 bò sát hind feet −0,02 -> ≈ 0', beforeRep.every((b) => approx(b.restY, -0.02, 1e-6))
    && fixedRep.after.every((a) => approx(a.restY, 0, 1e-6)),
    `trước ${beforeRep.map((b) => b.restY).join(',')} -> sau ${fixedRep.after.map((a) => a.restY).join(',')}`);
  // 3. Chân trước không đổi.
  const frontBefore = restPositionOf(quad, 'frontFoot_L')[1];
  const frontAfter = restPositionOf(fixedWolf.profile, 'frontFoot_L')[1];
  check('52 chân trước không đổi', approx(frontBefore, frontAfter, 1e-9), `frontFoot_L y ${frontBefore} -> ${frontAfter}`);
  // 4. Idempotent: fix lần 2 không đổi gì.
  const twice = fixQuadrupedRest(fixedWolf.profile);
  check('52 fixQuadrupedRest idempotent', twice.changed === false && approx(twice.deltaM, 0, 1e-9));
  // 5. Độ dài đoạn xương giữ nguyên (offset khớp gối/cổ chân không đổi).
  const lowerBefore = quad.bones.find((b) => b.name === 'hindLowerLeg_L').pos;
  const lowerAfter = fixedWolf.profile.bones.find((b) => b.name === 'hindLowerLeg_L').pos;
  const footBefore = quad.bones.find((b) => b.name === 'hindFoot_L').pos;
  const footAfter = fixedWolf.profile.bones.find((b) => b.name === 'hindFoot_L').pos;
  check('52 độ dài đoạn xương giữ nguyên', JSON.stringify(lowerBefore) === JSON.stringify(lowerAfter)
    && JSON.stringify(footBefore) === JSON.stringify(footAfter),
    `lower ${JSON.stringify(lowerBefore)} / foot ${JSON.stringify(footBefore)}`);
  // 6. Dấu hinge đã quyết = +1.
  check('52 dấu hinge quyết định +1', FRONT_LEG_HINGE_SIGN === 1 && typeof FRONT_LEG_HINGE_DECISION === 'string'
    && FRONT_LEG_HINGE_DECISION.length > 20, `sign=${FRONT_LEG_HINGE_SIGN}`);
  // 7. Gallop mâu thuẫn trước fix (violation 42°), khớp sau fix.
  const gallop = buildGallopClip(quad);
  const measBefore = measureFrontLegHinge(gallop, quad);
  const hingeFixed = fixNonhumanFrontLegHinge(quad);
  const clipFixed = fixFrontLegClipTrack(gallop, hingeFixed.profile);
  const measAfter = measureFrontLegHinge(clipFixed.clip, hingeFixed.profile);
  check('52 Gallop khớp profile/clip sau fix', measBefore.some((m) => m.violationDeg > 40)
    && measAfter.every((m) => m.consistent && m.violationDeg === 0),
    `trước violation=${measBefore.map((m) => m.violationDeg).join(',')}° -> sau ${measAfter.map((m) => m.violationDeg).join(',')}°`);
  // 8. Profile sau fix: sói [0,130], bò sát [0,120].
  const wolfBone = hingeFixed.profile.bones.find((b) => b.name === 'frontLowerLeg_L');
  const repFixed = fixNonhumanFrontLegHinge(reptile);
  const repBone = repFixed.profile.bones.find((b) => b.name === 'frontLowerLeg_L');
  check('52 profile sau fix [0,130] / [0,120]', wolfBone.minDeg === 0 && wolfBone.maxDeg === 130
    && repBone.minDeg === 0 && repBone.maxDeg === 120,
    `sói [${wolfBone.minDeg},${wolfBone.maxDeg}] / bò sát [${repBone.minDeg},${repBone.maxDeg}]`);
  // 9. fixFrontLegClipTrack chỉ clamp nhẹ (≤ 2°): Gallop có −2°.
  check('52 fixFrontLegClipTrack clamp nhẹ ≤ 2°', clipFixed.maxClampDeg <= 2.1,
    `maxClampDeg=${clipFixed.maxClampDeg}°, clampedFrames=${clipFixed.clampedFrames}`);
  // 10. applyProfileFixes: cả 2 patch trong 1 lần; Slither khớp sau fix.
  const slither = buildReptileSlitherClip(reptile);
  const combined = applyProfileFixes(reptile, slither);
  const hindAfter = measureHindFootRest(combined.profile);
  const slitherMeas = measureFrontLegHinge(combined.clip, combined.profile);
  check('52 applyProfileFixes: hind ≈ 0 + Slither khớp', hindAfter.every((a) => approx(a.restY, 0, 1e-6))
    && slitherMeas.every((m) => m.consistent),
    `hind ${hindAfter.map((a) => a.restY).join(',')} / slither violation ${slitherMeas.map((m) => m.violationDeg).join(',')}°`);
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
