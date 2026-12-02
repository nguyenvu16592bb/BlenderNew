// tests/test-77-fk.mjs — RIGA 2.4 IK/FK MO RONG (module 77)
// Node-only, khong browser, khong three. Chay: node tests/test-77-fk.mjs
// Exit 1 khi co FAIL. Do that: goc (do), trong so, so xuong, loop error —
// khong chi "ton tai".
import assert from 'node:assert/strict';

import {
  createPoseLayer, applyPoseLayers, composePoseLayers,
  mirrorRotDeg, mirrorFkPoseSelective, mirrorFkPose,
  copyPoseSide, pastePoseSideMirrored,
  bakeFkPosesToClip, isolateFkChain, mergeIsolatedEdit,
  FK_EASINGS, easeValue, fkEasePose, fkEasePoseSequence, retimeClipWithEase,
} from '../js/riga2/77-fk-extended.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    pass++;
    console.log(`PASS ${name}`);
  } catch (e) {
    fail++;
    failures.push(name);
    console.log(`FAIL ${name} — ${e.message}`);
  }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};
const approxVec = (a, b, tol, label) => {
  assert.equal(a.length, b.length, `${label}: do dai vec khac`);
  a.forEach((v, i) => approx(v, b[i], tol, `${label}[${i}]`));
};

const BASE = {
  upperArm_L: { rotDeg: [0, 0, -60] },
  lowerArm_L: { rotDeg: [0, 0, -40] },
  upperArm_R: { rotDeg: [0, 0, 30] },
  hips: { rotDeg: [0, 0, 0], pos: [0, 0.92, 0] },
};

// --- 1. Pose layers ------------------------------------------------------------
check('77 layers: add w=1 cong goc (-60 + -30 = -90); w=0.5 cong nua (-75)', () => {
  const layer = createPoseLayer('Raise', { upperArm_L: { rotDeg: [0, 0, -30] } }, { weight: 1 });
  const r1 = applyPoseLayers(BASE, [layer]);
  approx(r1.pose.upperArm_L.rotDeg[2], -90, 1e-9, 'w=1');
  const layerHalf = createPoseLayer('Raise', { upperArm_L: { rotDeg: [0, 0, -30] } }, { weight: 0.5 });
  const r2 = applyPoseLayers(BASE, [layerHalf]);
  approx(r2.pose.upperArm_L.rotDeg[2], -75, 1e-9, 'w=0.5');
  assert.equal(r1.layerCount, 1);
  assert.deepEqual(r1.layerNames, ['Raise']);
  assert.deepEqual(r1.appliedBones, ['upperArm_L']);
});

check('77 layers: subtract tru goc (-60 - -30 = -30); lop chi ap xuong duoc chon', () => {
  const layer = createPoseLayer('Lower', { upperArm_L: { rotDeg: [0, 0, -30] }, lowerArm_L: { rotDeg: [0, 0, -20] } }, { weight: 1, mode: 'subtract', bones: ['upperArm_L'] });
  const r = applyPoseLayers(BASE, [layer]);
  approx(r.pose.upperArm_L.rotDeg[2], -30, 1e-9, 'upperArm tru');
  approx(r.pose.lowerArm_L.rotDeg[2], -40, 1e-9, 'lowerArm khong doi (khong trong bones)');
});

check('77 layers: 2 lop chong nhau theo thu tu (add roi subtract); wrap 170+30=200->-160', () => {
  const base = { upperArm_L: { rotDeg: [0, 0, 170] } };
  const layers = [
    createPoseLayer('A', { upperArm_L: { rotDeg: [0, 0, 30] } }),
    createPoseLayer('B', { upperArm_L: { rotDeg: [0, 0, 10] } }, { mode: 'subtract' }),
  ];
  const r = applyPoseLayers(base, layers);
  approx(r.pose.upperArm_L.rotDeg[2], -170, 1e-9, '170+30=200->-160, -160-10=-170');
  assert.equal(r.layerCount, 2);
});

check('77 layers: scale nhan theo trong so (w=0.5: 2^0.5=1.4142)', () => {
  const base = { upperArm_L: { rotDeg: [0, 0, 0], scale: [1, 1, 1] } };
  const layer = createPoseLayer('Big', { upperArm_L: { scale: [2, 1, 1] } }, { weight: 0.5 });
  const r = applyPoseLayers(base, [layer]);
  approx(r.pose.upperArm_L.scale[0], Math.SQRT2, 1e-9, 'scale x');
  approx(r.pose.upperArm_L.scale[1], 1, 1e-9, 'scale y giu nguyen');
});

check('77 layers: weight/ mode sai thi throw; composePoseLayers la alias', () => {
  assert.throws(() => createPoseLayer('X', { a: { rotDeg: [0, 0, 0] } }, { mode: 'multiply' }), /mode/);
  assert.throws(() => createPoseLayer('X', { a: { rotDeg: [0, 0, 0] } }, { weight: NaN }), /weight/);
  const r = composePoseLayers(BASE, [createPoseLayer('L', { upperArm_L: { rotDeg: [0, 0, 10] } })]);
  approx(r.pose.upperArm_L.rotDeg[2], -50, 1e-9, 'alias cong dung');
});

// --- 2. Mirror -----------------------------------------------------------------
check('77 mirrorRotDeg chinh xac qua matrix: [0,0,-60]->[0,0,60]; [30,0,0]->[30,0,0]; [0,45,0]->[0,-45,0]', () => {
  approxVec(mirrorRotDeg([0, 0, -60]), [0, 0, 60], 1e-9, 'Rz mirror');
  // Rx BAT BIEN duoi mirror YZ: xoay quanh X (phap tuyen mat mirror) khong doi.
  approxVec(mirrorRotDeg([30, 0, 0]), [30, 0, 0], 1e-9, 'Rx mirror (bat bien)');
  approxVec(mirrorRotDeg([0, 45, 0]), [0, -45, 0], 1e-9, 'Ry mirror');
  approxVec(mirrorRotDeg([10, 20, 30]), [10, -20, -30], 1e-6, 'XYZ mirror');
});

check('77 mirror selective: chi xuong duoc chon duoc mirror, xuong goc giu nguyen', () => {
  const r = mirrorFkPoseSelective(BASE, ['upperArm_L']);
  approxVec(r.pose.upperArm_R.rotDeg, [0, 0, 60], 1e-9, 'upperArm_R = mirror cua L');
  approxVec(r.pose.upperArm_L.rotDeg, [0, 0, -60], 1e-9, 'upperArm_L giu nguyen');
  assert.equal(r.pose.lowerArm_R, undefined, 'lowerArm_R khong duoc chon nen khong tao');
  assert.deepEqual(r.mirroredBones, [{ from: 'upperArm_L', to: 'upperArm_R' }]);
  assert.deepEqual(r.skippedBones, []);
});

check('77 mirror: xuong trung tam (hips) vao skipped; mirror 2 lan tro ve goc (<1e-6)', () => {
  const r = mirrorFkPoseSelective(BASE, ['hips', 'upperArm_L', 'lowerArm_L']);
  assert.deepEqual(r.skippedBones, ['hips']);
  const once = mirrorFkPose(BASE);
  const twice = mirrorFkPose(once.pose);
  for (const bone of Object.keys(BASE)) {
    approxVec(twice.pose[bone].rotDeg, BASE[bone].rotDeg, 1e-6, `round-trip ${bone}`);
  }
  console.log('  (mirror round-trip: sai lech < 1e-6 do)');
});

check('77 copy/paste side: copy L -> paste mirrored sang R, pastedBones dung', () => {
  const clip = copyPoseSide(BASE, 'L');
  assert.equal(clip.side, 'L');
  assert.equal(clip.boneCount, 2);
  const target = { upperArm_R: { rotDeg: [0, 0, 0] }, lowerArm_R: { rotDeg: [0, 0, 0] } };
  const r = pastePoseSideMirrored(clip, target);
  approxVec(r.pose.upperArm_R.rotDeg, [0, 0, 60], 1e-9, 'upperArm_R mirrored');
  approxVec(r.pose.lowerArm_R.rotDeg, [0, 0, 40], 1e-9, 'lowerArm_R mirrored');
  assert.equal(r.pastedBones.length, 2);
  assert.throws(() => copyPoseSide(BASE, 'C'), /side/);
  assert.throws(() => pastePoseSideMirrored(null, {}), /clipboard/);
});

// --- 3. Bake -------------------------------------------------------------------
check('77 bake: 3 frame -> clip 3 frame, track du do dai, loopClosed khi dau=cuoi', () => {
  const frames = [
    { time: 0, pose: BASE },
    { time: 0.1, pose: { ...BASE, upperArm_L: { rotDeg: [0, 0, -75] } } },
    { time: 0.2, pose: BASE },
  ];
  const r = bakeFkPosesToClip(frames, { name: 'Swing', fps: 30 });
  assert.equal(r.frames, 3);
  assert.equal(r.clip.name, 'Swing');
  assert.equal(r.clip.procedural, true);
  assert.equal(r.clip.duration, 0.2);
  assert.equal(r.clip.tracks.upperArm_L.rotationsDeg.length, 3);
  assert.deepEqual(r.clip.tracks.upperArm_L.rotationsDeg[1], [0, 0, -75]);
  assert.equal(r.clip.tracks.hips.positions.length, 3, 'hips co positions (root motion)');
  assert.equal(r.loopErrorDeg, 0);
  assert.equal(r.loopClosed, true);
  console.log(`  (bake: ${r.frames} frame, loopError ${r.loopErrorDeg} do, loopClosed=${r.loopClosed})`);
});

check('77 bake: dau/cuoi lech 30 do -> loopErrorDeg 30, loopClosed=false', () => {
  const frames = [
    { time: 0, pose: { upperArm_L: { rotDeg: [0, 0, -60] } } },
    { time: 0.1, pose: { upperArm_L: { rotDeg: [0, 0, -90] } } },
  ];
  const r = bakeFkPosesToClip(frames);
  approx(r.loopErrorDeg, 30, 1e-9, 'loopError');
  assert.equal(r.loopClosed, false);
  assert.throws(() => bakeFkPosesToClip([{ time: 0, pose: {} }]), /it nhat 2 frame/);
  assert.throws(() => bakeFkPosesToClip([{ time: 0.1, pose: {} }, { time: 0.1, pose: {} }]), /tang dan/);
});

// --- 4. Isolation ---------------------------------------------------------------
check('77 isolate: tach arm_L, lockedBones la cac xuong khac; merge chi ghi de xuong mo', () => {
  const all = Object.keys(BASE);
  const iso = isolateFkChain(BASE, ['upperArm_L', 'lowerArm_L'], { allBones: all });
  assert.deepEqual(Object.keys(iso.isolatedPose).sort(), ['lowerArm_L', 'upperArm_L']);
  assert.deepEqual(iso.lockedBones.sort(), ['hips', 'upperArm_R']);
  const edited = { ...iso.isolatedPose, upperArm_L: { rotDeg: [0, 0, -90] } };
  const merged = mergeIsolatedEdit(BASE, edited, iso.lockedBones);
  approx(merged.pose.upperArm_L.rotDeg[2], -90, 1e-9, 'upperArm_L da sua duoc ghep');
  approx(merged.pose.upperArm_R.rotDeg[2], 30, 1e-9, 'upperArm_R (khoa) giu nguyen');
  assert.deepEqual(merged.mergedBones.sort(), ['lowerArm_L', 'upperArm_L']);
  assert.deepEqual(merged.ignoredBones, []);
});

check('77 isolate: xuong bi khoa trong isolatedPose thi bi bo qua khi merge', () => {
  const merged = mergeIsolatedEdit(BASE, { upperArm_R: { rotDeg: [0, 0, 99] } }, ['upperArm_R']);
  approx(merged.pose.upperArm_R.rotDeg[2], 30, 1e-9, 'bi khoa nen khong ghep');
  assert.deepEqual(merged.ignoredBones, ['upperArm_R']);
  assert.deepEqual(merged.mergedBones, []);
});

// --- 5. Easing ------------------------------------------------------------------
check('77 easing: bang gia tri — linear 0.5=0.5, smoothstep 0.25=0.15625, easeInQuad 0.5=0.25', () => {
  approx(easeValue(0.5, 'linear'), 0.5, 1e-9, 'linear');
  approx(easeValue(0.25, 'smoothstep'), 0.15625, 1e-9, 'smoothstep');
  approx(easeValue(0.5, 'easeInQuad'), 0.25, 1e-9, 'easeInQuad');
  approx(easeValue(0.5, 'easeOutQuad'), 0.75, 1e-9, 'easeOutQuad');
  approx(easeValue(0.5, 'easeInOutCubic'), 0.5, 1e-9, 'easeInOutCubic');
  approx(easeValue(0.5, 'easeInOutSine'), 0.5, 1e-9, 'easeInOutSine');
  approx(easeValue(0.5, 'easeOutBack'), 1.0877, 1e-4, 'easeOutBack vuot 1 (overshoot)');
  assert.ok(FK_EASINGS.includes('smoothstep') && FK_EASINGS.length === 7, '7 easing');
  assert.throws(() => easeValue(0.5, 'bounce'), /khong ho tro/);
});

check('77 fkEasePose: t=0 giong A, t=1 giong B, t=0.5 smoothstep = giua; easeInQuad cham hon', () => {
  const A = { upperArm_L: { rotDeg: [0, 0, 0] } };
  const B = { upperArm_L: { rotDeg: [0, 0, -90] } };
  const r0 = fkEasePose(A, B, 0);
  approx(r0.pose.upperArm_L.rotDeg[2], 0, 1e-9, 't=0');
  const r1 = fkEasePose(A, B, 1);
  approx(r1.pose.upperArm_L.rotDeg[2], -90, 1e-9, 't=1');
  const rm = fkEasePose(A, B, 0.5, 'smoothstep');
  approx(rm.easedT, 0.5, 1e-9, 'smoothstep(0.5)=0.5');
  approx(rm.pose.upperArm_L.rotDeg[2], -45, 1e-9, 'giua');
  const rq = fkEasePose(A, B, 0.5, 'easeInQuad');
  approx(rq.easedT, 0.25, 1e-9, 'easeInQuad(0.5)=0.25');
  approx(rq.pose.upperArm_L.rotDeg[2], -22.5, 1e-9, 'cham hon (slow-in that)');
  console.log(`  (easing: t=0.5 smoothstep -> -45 do, easeInQuad -> -22.5 do)`);
});

check('77 fkEasePoseSequence: 4 step -> 5 pose, dau=A cuoi=B', () => {
  const A = { upperArm_L: { rotDeg: [0, 0, 0] } };
  const B = { upperArm_L: { rotDeg: [0, 0, -90] } };
  const r = fkEasePoseSequence(A, B, 4, 'smoothstep');
  assert.equal(r.poses.length, 5);
  approx(r.poses[0].upperArm_L.rotDeg[2], 0, 1e-9, 'dau');
  approx(r.poses[4].upperArm_L.rotDeg[2], -90, 1e-9, 'cuoi');
  approx(r.poses[2].upperArm_L.rotDeg[2], -45, 1e-9, 'giua');
  assert.throws(() => fkEasePoseSequence(A, B, 0), /steps/);
});

check('77 retimeClipWithEase: easeInQuad, dau/cuoi giong goc tuyet doi, giua lech 22.5 do', () => {
  const clip = {
    name: 'Swing', duration: 0.2, fps: 30, procedural: true,
    tracks: {
      upperArm_L: { times: [0, 0.1, 0.2], rotationsDeg: [[0, 0, 0], [0, 0, -45], [0, 0, -90]] },
      hips: { times: [0, 0.1, 0.2], rotationsDeg: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], positions: [[0, 0.92, 0], [0, 0.92, 0], [0, 0.92, 0]] },
    },
  };
  const r = retimeClipWithEase(clip, 'easeInQuad');
  assert.equal(r.frames, 3);
  assert.equal(r.startEndExact, true);
  approx(r.midDeviationDeg, 22.5, 0.01, 'lech giua clip');
  assert.ok(r.clip.name.includes('easeInQuad'), 'ten clip ghi easing');
  assert.throws(() => retimeClipWithEase({ name: 'X', tracks: {} }), /duration/);
  console.log(`  (retime easeInQuad: startEndExact=${r.startEndExact}, midDeviation ${r.midDeviationDeg} do)`);
});

// ===========================================================================
console.log('');
console.log(`TEST 77-fk: ${pass} passed, ${fail} failed (total ${pass + fail})`);
if (fail > 0) {
  console.log('FAILURES:');
  for (const name of failures) console.log(`  - ${name}`);
  process.exit(1);
}
