// tests/test-41-a2.mjs — RIGA 2.1 (nhom A2)
// Node-only test cho js/riga2/41-fk-pose.js + snap IK/FK per-limb (module 10).
//   node tests/test-41-a2.mjs
// Khong browser, khong three. Exit 1 neu co FAIL. In "N passed, M failed".
import assert from 'node:assert/strict';
import { PROFILE } from '../js/riga2/03-profiles-human.js';
import * as M from '../js/riga2/41-fk-pose.js';
import { createIkChain, ikToFk, fkToIk } from '../js/riga2/10-ikfk-blend.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
function matDiff(a, b) {
  return Math.max(...a.flatMap((r, i) => r.map((v, j) => Math.abs(v - b[i][j]))));
}
const tPose = () => M.getPosePreset('T-Pose', PROFILE);

// --- FK chain ---------------------------------------------------------------
check('chain: buildFkChain arm_L du 4 xuong + lengths tu lengthM', () => {
  const c = M.buildFkChain(PROFILE, 'arm_L');
  assert.deepEqual(c.bones, ['shoulder_L', 'upperArm_L', 'lowerArm_L', 'hand_L']);
  assert.deepEqual(c.lengths, [0.06, 0.3, 0.28]);
  assert.equal(c.controls.length, 4);
  assert.equal(c.controls[0].bone, 'shoulder_L');
});
check('chain: buildFkChain tu ten xuong (spine -> ... -> head)', () => {
  const c = M.buildFkChain(PROFILE, 'spine');
  assert.deepEqual(c.bones, ['spine', 'chest', 'neck', 'head']);
});
check('chain: buildFkChain ten la -> throw', () => {
  assert.throws(() => M.buildFkChain(PROFILE, 'khong_co'), /khong co chain/);
});
check('chain: duplicate doi ten, khong doi xuong', () => {
  const c = M.buildFkChain(PROFILE, 'arm_L');
  const d = M.duplicateFkChain(c, '_v2');
  assert.equal(d.name, 'arm_L_v2');
  assert.deepEqual(d.bones, c.bones);
  assert.notEqual(d, c);
});
check('chain: mirror doi L<->R + pole doi dau x', () => {
  const c = M.buildFkChain(PROFILE, 'arm_L');
  const m = M.mirrorFkChain(c, PROFILE);
  assert.deepEqual(m.bones, ['shoulder_R', 'upperArm_R', 'lowerArm_R', 'hand_R']);
  assert.equal(m.pole[0], -c.pole[0]);
  assert.equal(m.pole[1], c.pole[1]);
});
check('chain: mirror 2 lan tra ve chain goc', () => {
  const c = M.buildFkChain(PROFILE, 'leg_R');
  const m2 = M.mirrorFkChain(M.mirrorFkChain(c, PROFILE), PROFILE);
  assert.deepEqual(m2.bones, c.bones);
});
check('chain: reorder + weight', () => {
  const c = M.buildFkChain(PROFILE, 'arm_L');
  const r = M.reorderFkChain(c, ['hand_L', 'lowerArm_L', 'upperArm_L', 'shoulder_L']);
  assert.deepEqual(r.bones, ['hand_L', 'lowerArm_L', 'upperArm_L', 'shoulder_L']);
  assert.throws(() => M.reorderFkChain(c, ['hand_L', 'lowerArm_L']), /hoan vi/);
  const w = M.fkChainWeight(c, { upperArm_L: 0.5, lowerArm_L: 0.25 });
  assert.equal(w.weights.upperArm_L, 0.5);
  assert.equal(w.weights.lowerArm_L, 0.25);
  assert.equal(w.weights.hand_L, 1);
  assert.equal(c.weights.upperArm_L, 1, 'input khong bi mutate');
});

// --- FK batch / limits / lock / filter --------------------------------------
check('batch: fkBatchRotate cong xoay + weight + lock', () => {
  const pose = tPose();
  const out = M.fkBatchRotate(pose, ['upperArm_L', 'upperArm_R'], [0, 0, 30], {
    weights: { upperArm_L: 0.5 },
  });
  assert.deepEqual(out.upperArm_L.rotDeg, [0, 0, 15]);
  assert.deepEqual(out.upperArm_R.rotDeg, [0, 0, 30]);
  assert.deepEqual(pose.upperArm_L.rotDeg, [0, 0, 0], 'input khong bi mutate');
  const locks = M.fkLockBone(null, 'upperArm_L', ['z']);
  const out2 = M.fkBatchRotate(pose, ['upperArm_L'], [0, 0, 30], { locks });
  assert.deepEqual(out2.upperArm_L.rotDeg, [0, 0, 0], 'truc z da lock phai giu nguyen');
});
check('batch: fkBatchTransform cong rot + pos + scale', () => {
  const pose = tPose();
  const out = M.fkBatchTransform(pose, ['hips'], { rotDeg: [10, 0, 0], pos: [0, -0.1, 0], scale: [1.1, 1, 1] });
  assert.deepEqual(out.hips.rotDeg, [10, 0, 0]);
  assert.ok(Math.abs(out.hips.pos[1] - (0.92 - 0.1)) < 1e-9);
  assert.deepEqual(out.hips.scale, [1.1, 1, 1]);
});
check('limits: fkTransformLimits kep elbow vuot 145 ve 145', () => {
  let pose = tPose();
  pose = M.fkBatchRotate(pose, ['lowerArm_L'], [0, 0, 160]);
  const { pose: out, clamped } = M.fkTransformLimits(pose, PROFILE);
  assert.equal(out.lowerArm_L.rotDeg[2], 145);
  assert.ok(clamped.some((c) => c.bone === 'lowerArm_L' && c.kind === 'hinge-limit'));
  assert.deepEqual(pose.lowerArm_L.rotDeg, [0, 0, 160], 'input khong bi mutate');
  // -160 (wrap cua 200) kep ve gioi han duoi 0, khong phai 145.
  const neg = M.fkBatchRotate(tPose(), ['lowerArm_L'], [0, 0, 200]);
  assert.equal(M.fkTransformLimits(neg, PROFILE).pose.lowerArm_L.rotDeg[2], 0);
});
check('limits: fkTransformLimits kep twist khuỷu > 15 do', () => {
  let pose = tPose();
  pose = M.fkBatchRotate(pose, ['lowerArm_L'], [40, 0, 30]);
  const { pose: out } = M.fkTransformLimits(pose, PROFILE);
  const off = Math.hypot(out.lowerArm_L.rotDeg[0], out.lowerArm_L.rotDeg[1]);
  assert.ok(off <= 15.01, `twist sau kep phai <= 15, duoc ${off}`);
});
check('isolate/filter/control: fkIsolateBone + fkFilterBones + fkControlShape', () => {
  const pose = M.getPosePreset('Guard', PROFILE);
  const { pose: out, isolated, hidden } = M.fkIsolateBone(pose, 'upperArm_L', PROFILE);
  assert.ok(isolated.includes('upperArm_L') && isolated.includes('lowerArm_L') && isolated.includes('hand_L'));
  assert.ok(hidden.includes('upperArm_R'));
  assert.deepEqual(out.upperArm_R.rotDeg, [0, 0, 0]);
  assert.deepEqual(out.lowerArm_L.rotDeg, [0, 0, 90], 'cay con giu nguyen');
  assert.deepEqual(M.fkFilterBones(PROFILE, { side: 'L' }).length, 8);
  assert.ok(M.fkFilterBones(PROFILE, 'Arm').includes('upperArm_L'));
  assert.ok(M.fkFilterBones(PROFILE, '/^toe_/').includes('toe_R'));
  const shape = M.fkControlShape('upperArm_L');
  assert.equal(shape.type, 'circle');
  assert.equal(M.fkControlShape('hand_R').type, 'arrow');
  assert.throws(() => M.fkControlShape('hips', { type: 'tam_giac' }), /type phai la/);
  const vis = M.fkControlVisibility(null, 'hand_L', false);
  assert.equal(vis.hand_L, false);
});

// --- Rotation: quat / Euler / continuity / gimbal ---------------------------
check('rotation: quat round-trip dung ma tran moi order (6 order)', () => {
  for (const order of M.ROTATION_ORDERS) {
    for (const e of [[10, 20, 30], [-45, 15, 80], [0, 0, 0], [5, 75, -10], [120, -40, 5]]) {
      const q = M.eulerToQuat(e, order);
      assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-9, 'quat chuan hoa');
      const back = M.quatToEulerDeg(q, order);
      assert.ok(matDiff(M.eulerToMat(e, order), M.eulerToMat(back, order)) < 1e-9,
        `${order} ${JSON.stringify(e)} -> ${JSON.stringify(back)} lech ma tran`);
    }
  }
});
check('rotation: quat round-trip tra dung Euler khi goc trong mien chinh', () => {
  for (const order of M.ROTATION_ORDERS) {
    const e = [10, 20, 30];
    const back = M.quatToEulerDeg(M.eulerToQuat(e, order), order);
    assert.ok(Math.max(...e.map((v, i) => Math.abs(back[i] - v))) < 1e-9, `${order} lech Euler`);
  }
});
check('rotation: axis-angle round-trip + slerp giua', () => {
  const q = M.axisAngleToQuat([0, 1, 0], 90);
  const { axis, angleDeg } = M.quatToAxisAngle(q);
  assert.ok(Math.abs(angleDeg - 90) < 1e-9);
  assert.ok(Math.abs(axis[1] - 1) < 1e-9);
  const mid = M.quatSlerp(M.eulerToQuat([0, 0, 0]), M.eulerToQuat([0, 0, 90]), 0.5);
  const midE = M.quatToEulerDeg(mid);
  assert.ok(Math.abs(midE[2] - 45) < 1e-9, `slerp giua phai 45, duoc ${midE[2]}`);
});
check('rotation: rotationContinuity unwrap 179 -> -179 thanh 181', () => {
  const out = M.rotationContinuity([[0, 0, 170], [0, 0, -170], [0, 0, -150]]);
  assert.deepEqual(out[1], [0, 0, 190]);
  assert.deepEqual(out[2], [0, 0, 210]);
});
check('rotation: gimbalVisualization canh bao khi ry > 80', () => {
  const pose = tPose();
  pose.upperArm_R.rotDeg = [0, 85, 0];
  const g = M.gimbalVisualization(pose);
  assert.equal(g.nearGimbalCount, 1);
  assert.equal(g.worst.bone, 'upperArm_R');
  assert.ok(g.worst.warning.includes('gimbal'));
  const ok = M.gimbalVisualization(tPose());
  assert.equal(ok.nearGimbalCount, 0);
});
check('rotation: fkRotationInterpolation slerp + constraint + damping', () => {
  const mid = M.fkRotationInterpolation([0, 0, 0], [0, 0, 90], 0.5);
  assert.ok(Math.abs(mid[2] - 45) < 1e-9);
  const pose = tPose();
  const { pose: out, clamped } = M.fkRotationConstraint(pose, 'lowerArm_L', { axis: 'z', minDeg: 0, maxDeg: 145 });
  assert.equal(clamped, false);
  const pose2 = M.fkBatchRotate(pose, ['lowerArm_L'], [0, 0, 160]);
  const c2 = M.fkRotationConstraint(pose2, 'lowerArm_L', { axis: 'z', minDeg: 0, maxDeg: 145 });
  assert.equal(c2.pose.lowerArm_L.rotDeg[2], 145);
  assert.equal(c2.clamped, true);
  const d = M.fkRotationDamping(pose, 'upperArm_L', [0, 0, 90], 0.5);
  assert.ok(Math.abs(d.upperArm_L.rotDeg[2] - 45) < 1e-9, 'damping 0.5 di nua duong');
  const inh = M.fkRotationInheritance(pose, 'lowerArm_L', [0, 0, 30], true);
  assert.ok(Math.abs(inh.lowerArm_L.rotDeg[2] - 30) < 1e-9);
  const noInh = M.fkRotationInheritance(pose, 'lowerArm_L', [0, 0, 30], false);
  assert.deepEqual(noInh.lowerArm_L.rotDeg, [0, 0, 0]);
});

// --- Pose presets -----------------------------------------------------------
check('preset: 12 preset ton tai + validate ok (goc trong hinge limit)', () => {
  assert.deepEqual(M.listPosePresets(), ['T-Pose', 'A-Pose', 'Relaxed', 'Attention', 'Crouch', 'Wave', 'Point', 'Guard', 'SwordReady', 'BowDraw', 'Roar', 'Death']);
  for (const name of M.listPosePresets()) {
    const pose = M.getPosePreset(name, PROFILE);
    assert.equal(Object.keys(pose).length, PROFILE.bones.length, `${name}: du xuong`);
    const v = M.fkValidatePose(pose, PROFILE);
    assert.equal(v.ok, true, `${name}: flags=${JSON.stringify(v.flags)}`);
    assert.equal(v.gimbalWarnings.length, 0, `${name}: gimbal warn ${JSON.stringify(v.gimbalWarnings)}`);
  }
});
check('preset: getPosePreset ten la -> throw; poseValidate bat elbow vuot gioi han', () => {
  assert.throws(() => M.getPosePreset('KhongCo', PROFILE), /khong co preset/);
  const bad = tPose();
  bad.lowerArm_L.rotDeg = [0, 0, 160];
  const v = M.fkValidatePose(bad, PROFILE);
  assert.equal(v.ok, false);
  assert.ok(v.flags.some((f) => f.bone === 'lowerArm_L' && f.kind === 'hinge-limit'));
  assert.ok(v.maxDeviationDeg > 0);
});

// --- Pose editor: blend / breakdown / relax / symmetry / space -------------
check('pose: poseBlend t=0/0.5/1 + poseBreakdown + poseRelax', () => {
  const a = M.getPosePreset('T-Pose', PROFILE);
  const b = M.getPosePreset('Guard', PROFILE);
  assert.deepEqual(M.poseBlend(a, b, 0).lowerArm_L.rotDeg, [0, 0, 0]);
  assert.deepEqual(M.poseBlend(a, b, 1).lowerArm_L.rotDeg, [0, 0, 90]);
  assert.deepEqual(M.poseBlend(a, b, 0.5).lowerArm_L.rotDeg, [0, 0, 45]);
  assert.deepEqual(M.poseBreakdown(a, b, 0.5).lowerArm_L.rotDeg, [0, 0, 45]);
  const relaxed = M.poseRelax(b, a, 1);
  assert.deepEqual(relaxed.lowerArm_L.rotDeg, [0, 0, 0]);
  const half = M.poseRelax(b, a, 0.5);
  assert.deepEqual(half.lowerArm_L.rotDeg, [0, 0, 45]);
});
check('pose: poseExaggerate x2 + poseOffset + poseSymmetry 2 lan = goc', () => {
  const g = M.getPosePreset('Guard', PROFILE);
  const ex = M.poseExaggerate(g, 2);
  assert.deepEqual(ex.lowerArm_L.rotDeg, [0, 0, -180], '90 x2 = 180 wrap ve -180');
  const off = M.poseOffset(g, { lowerArm_L: [0, 0, 10] });
  assert.deepEqual(off.lowerArm_L.rotDeg, [0, 0, 100]);
  const m2 = M.poseSymmetry(M.poseSymmetry(g));
  for (const b of Object.keys(g)) {
    assert.deepEqual(m2[b].rotDeg, g[b].rotDeg, `${b} mirror 2 lan lech`);
  }
  const m1 = M.poseSymmetry(g);
  assert.deepEqual(m1.lowerArm_R.rotDeg, [0, 0, -90], 'Guard L 90 guong sang R -90');
});
check('pose: poseSpaceConvert local->world->local khong doi', () => {
  const pose = M.getPosePreset('Guard', PROFILE);
  const w = M.poseSpaceConvert(pose, PROFILE, 'local', 'world');
  const back = M.poseSpaceConvert(w, PROFILE, 'world', 'local');
  for (const b of Object.keys(pose)) {
    assert.ok(Math.max(...pose[b].rotDeg.map((v, i) => Math.abs(v - back[b].rotDeg[i]))) < 0.01, `${b} rot lech`);
    assert.ok(Math.max(...pose[b].pos.map((v, i) => Math.abs(v - back[b].pos[i]))) < 0.001, `${b} pos lech`);
  }
  assert.throws(() => M.poseSpaceConvert(pose, PROFILE, 'local', 'local'), /khac nhau/);
});
check('pose: poseCompare giong nhau = 0, khac nhau bat maxDev', () => {
  const a = M.getPosePreset('Guard', PROFILE);
  const same = M.fkComparePose(a, M.getPosePreset('Guard', PROFILE));
  assert.equal(same.maxDevDeg, 0);
  const b = M.getPosePreset('T-Pose', PROFILE);
  const diff = M.poseCompare(a, b);
  assert.equal(diff.maxDevDeg, 90);
  assert.equal(diff.diffs[0].devDeg, 90);
  assert.equal(diff.bonesCompared, PROFILE.bones.length);
});
check('pose: poseStabilize lam muot jitter giu trung binh', () => {
  const base = M.getPosePreset('Guard', PROFILE);
  const seq = [0, 1, 2].map((i) => {
    const p = JSON.parse(JSON.stringify(base));
    p.lowerArm_L.rotDeg = [0, 0, 90 + (i === 1 ? 12 : 0)];
    return p;
  });
  const sm = M.poseStabilize(seq, { window: 3 });
  assert.ok(Math.abs(sm[1].lowerArm_L.rotDeg[2] - 94) < 1e-9, `giua phai 94, duoc ${sm[1].lowerArm_L.rotDeg[2]}`);
  assert.ok(Math.abs(sm[0].lowerArm_L.rotDeg[2] - 96) < 1e-9);
});
check('pose: poseRetiming doi duration + giu so mau theo fps', () => {
  const clip = M.fkBakeAnimation([
    { t: 0, pose: M.getPosePreset('T-Pose', PROFILE) },
    { t: 1, pose: M.getPosePreset('Guard', PROFILE) },
  ], { fps: 30, duration: 1, name: 'T2G' });
  const re = M.poseRetiming(clip, 2, {});
  assert.equal(re.duration, 2);
  assert.equal(re.tracks.lowerArm_L.times.length, 61);
  assert.ok(Math.abs(re.tracks.lowerArm_L.rotationsDeg[60][2] - 90) < 0.01);
  assert.ok(Math.abs(re.tracks.lowerArm_L.rotationsDeg[0][2]) < 0.01);
});

// --- Record / bake / smooth / retarget --------------------------------------
check('bake: fkBakeAnimation du mau + fkRecordKey chen key dung thu tu', () => {
  const clip = M.fkBakeAnimation([
    { t: 0, pose: M.getPosePreset('T-Pose', PROFILE) },
    { t: 1, pose: M.getPosePreset('Guard', PROFILE) },
  ], { fps: 30, duration: 1, name: 'T2G' });
  assert.equal(clip.procedural, true);
  assert.equal(clip.tracks.lowerArm_L.times.length, 31);
  assert.ok(Math.abs(clip.tracks.lowerArm_L.rotationsDeg[15][2] - 45) < 0.01, 'giua clip ~45 do');
  const rec = M.fkRecordKey(clip, 0.5, M.getPosePreset('Wave', PROFILE));
  const tr = rec.tracks.upperArm_R;
  const idx = tr.times.findIndex((x) => Math.abs(x - 0.5) < 1e-9);
  assert.ok(idx >= 0, 'key 0.5 phai co trong times');
  assert.ok(Math.abs(tr.rotationsDeg[idx][2] - 110) < 0.01, 'key Wave upperArm_R rz 110');
  assert.ok(Math.abs(rec.tracks.lowerArm_R.rotationsDeg[idx][2] - -40) < 0.01, 'key Wave lowerArm_R rz -40');
  assert.ok(tr.times.every((v, i) => i === 0 || v > tr.times[i - 1]), 'times tang dan');
});
check('smooth: fkSmoothMotion giu 2 dau + giam spike giua', () => {
  const clip = M.fkBakeAnimation([
    { t: 0, pose: M.getPosePreset('T-Pose', PROFILE) },
    { t: 0.5, pose: M.getPosePreset('Guard', PROFILE) },
    { t: 1, pose: M.getPosePreset('T-Pose', PROFILE) },
  ], { fps: 30, duration: 1, name: 'spike' });
  // Chen spike nhan tao vao giua track.
  const spiked = JSON.parse(JSON.stringify(clip));
  spiked.tracks.lowerArm_L.rotationsDeg[15] = [0, 0, 150];
  const sm = M.fkSmoothMotion(spiked, { strength: 1, passes: 1 });
  assert.deepEqual(sm.tracks.lowerArm_L.rotationsDeg[0], [0, 0, 0]);
  assert.deepEqual(sm.tracks.lowerArm_L.rotationsDeg[30], [0, 0, 0]);
  assert.ok(sm.tracks.lowerArm_L.rotationsDeg[15][2] < 150, 'spike phai giam sau smooth');
  assert.ok(sm.tracks.lowerArm_L.rotationsDeg.every((r) => r.every(Number.isFinite)));
});
check('retarget: fkRetargetPose human->human giu rot, scale pos theo chieu cao', () => {
  const small = { ...PROFILE, id: 'small', heightM: 0.9, bones: PROFILE.bones };
  const pose = M.getPosePreset('Guard', PROFILE);
  const out = M.fkRetargetPose(pose, PROFILE, small, null);
  assert.deepEqual(out.lowerArm_L.rotDeg, [0, 0, 90]);
  assert.ok(Math.abs(out.hips.pos[1] - 0.46) < 1e-9, 'pos scale 0.5');
  // Map L->R tren pose chi co xuong L (tranh dung ten voi xuong R goc).
  const single = { lowerArm_L: { rotDeg: [0, 0, 90], pos: [0, 0, 0] } };
  const mapped = M.fkRetargetPose(single, PROFILE, PROFILE, { map: { lowerArm_L: 'lowerArm_R' } });
  assert.deepEqual(mapped.lowerArm_R.rotDeg, [0, 0, 90]);
  assert.ok(!mapped.lowerArm_L, 'xuong nguon da map thi khong con ten cu');
});

// --- Library / selection sets / thumbnail / hotkeys -------------------------
check('library: save/load/list/search/bookmark/tag/category/delete (Map, khong mutate)', () => {
  let lib = M.createPoseLibrary();
  const g = M.getPosePreset('Guard', PROFILE);
  lib = M.savePose(lib, 'guard', g, { category: 'combat', tags: ['kiem'] });
  lib = M.savePose(lib, 'wave', M.getPosePreset('Wave', PROFILE), { category: 'idle' });
  assert.equal(M.listPoses(lib).length, 2);
  assert.deepEqual(M.loadPose(lib, 'guard').lowerArm_L.rotDeg, [0, 0, 90]);
  assert.equal(M.loadPose(lib, 'khong_co'), null);
  assert.equal(M.poseSearch(lib, 'kiem').length, 1);
  assert.equal(M.poseSearch(lib, 'combat')[0].name, 'guard');
  lib = M.poseBookmark(lib, 'guard', true);
  assert.equal(M.listPoses(lib, { bookmarked: true }).length, 1);
  lib = M.poseSetCategory(lib, 'wave', 'emote');
  lib = M.poseAddTag(lib, 'wave', 'chao');
  assert.ok(M.listPoses(lib, { tag: 'chao' }).some((e) => e.name === 'wave'));
  lib = M.poseRemoveTag(lib, 'wave', 'chao');
  assert.equal(M.listPoses(lib, { tag: 'chao' }).length, 0);
  const lib2 = M.poseBatchApply(lib, ['guard'], (p) => M.poseExaggerate(p, 0.5));
  assert.deepEqual(M.loadPose(lib2, 'guard').lowerArm_L.rotDeg, [0, 0, 45]);
  assert.deepEqual(M.loadPose(lib, 'guard').lowerArm_L.rotDeg, [0, 0, 90], 'lib goc khong doi');
  lib = M.deletePose(lib, 'wave');
  assert.equal(M.listPoses(lib).length, 1);
});
check('selectionSets: add/get/list/remove', () => {
  let sets = M.createSelectionSets();
  sets = M.addSelectionSet(sets, 'left_arm', ['shoulder_L', 'upperArm_L', 'lowerArm_L', 'hand_L']);
  sets = M.addSelectionSet(sets, 'spine', ['hips', 'spine', 'chest']);
  assert.deepEqual(M.getSelectionSet(sets, 'left_arm'), ['shoulder_L', 'upperArm_L', 'lowerArm_L', 'hand_L']);
  assert.equal(M.getSelectionSet(sets, 'khong_co'), null);
  assert.equal(M.listSelectionSets(sets).length, 2);
  sets = M.removeSelectionSet(sets, 'spine');
  assert.equal(M.listSelectionSets(sets).length, 1);
});
check('thumbnail/hotkeys: poseThumbnail mo ta + poseHotkeys du lieu', () => {
  const th = M.poseThumbnail(M.getPosePreset('Guard', PROFILE), PROFILE);
  assert.equal(th.bones, PROFILE.bones.length);
  assert.equal(th.maxRotDeg, 90);
  assert.ok(th.summary.includes('90'));
  assert.equal(th.arms.L.elbowFlexDeg, 90);
  const keys = M.poseHotkeys();
  assert.ok(keys.length >= 10);
  assert.ok(keys.some((k) => k.key === 'M' && k.action === 'poseSymmetry'));
  assert.ok(keys.every((k) => k.key && k.action && k.description));
});
check('pose: poseInterpolation tra steps pose + poseBaking alias', () => {
  const a = M.getPosePreset('T-Pose', PROFILE);
  const b = M.getPosePreset('Guard', PROFILE);
  const seq = M.poseInterpolation(a, b, 5);
  assert.equal(seq.length, 5);
  assert.deepEqual(seq[2].lowerArm_L.rotDeg, [0, 0, 45]);
  assert.deepEqual(seq[4].lowerArm_L.rotDeg, [0, 0, 90]);
  const clip = M.poseBaking([{ t: 0, pose: a }, { t: 0.5, pose: b }], { fps: 10, duration: 0.5, name: 'x' });
  assert.equal(clip.tracks.lowerArm_L.times.length, 6);
});

// --- IK/FK per-limb snap (module 10) ----------------------------------------
check('per-limb: ikFkBlendPerLimb chi blend xuong cua chi', () => {
  const fk = M.getPosePreset('T-Pose', PROFILE);
  const ik = M.getPosePreset('Guard', PROFILE);
  const out = M.ikFkBlendPerLimb(fk, ik, 'arm_L', 1, PROFILE);
  assert.deepEqual(out.lowerArm_L.rotDeg, [0, 0, 90]);
  assert.deepEqual(out.lowerArm_R.rotDeg, [0, 0, 0], 'chi doi khong blend');
  const half = M.ikFkBlendPerLimb(fk, ik, 'arm_L', 0.5, PROFILE);
  assert.deepEqual(half.lowerArm_L.rotDeg, [0, 0, 45]);
  assert.deepEqual(M.perLimbBones(PROFILE, 'leg_R'), ['hips', 'upperLeg_R', 'lowerLeg_R', 'foot_R']);
  assert.deepEqual(M.listLimbs(PROFILE), ['arm_L', 'arm_R', 'leg_L', 'leg_R']);
});
for (const limb of ['arm_L', 'arm_R', 'leg_L', 'leg_R']) {
  check(`per-limb snap ${limb}: ikToFk -> fkToIk maxDev <= 2 do (module 10)`, () => {
    const chain = createIkChain(PROFILE, limb);
    assert.ok(chain, `khong tao duoc chain ${limb}`);
    const [lenA, lenB] = chain.lengths;
    const dir = [0, 0, 0];
    for (let i = 0; i < 3; i++) dir[i] = (chain.restDirA[i] || 0) + (chain.restDirB[i] || 0);
    const dl = Math.hypot(...dir) || 1;
    const reach = 0.8 * (lenA + lenB);
    const target = chain.rootPos.map((v, i) => v + (dir[i] / dl) * reach);
    const a = ikToFk(chain, target, chain.pole);
    assert.ok(a.maxDeviationDeg <= 2, `ikToFk lech ${a.maxDeviationDeg}`);
    const b = fkToIk(a.pose, chain);
    assert.ok(b.maxDeviationDeg <= 2, `fkToIk lech ${b.maxDeviationDeg} (limb ${limb})`);
  });
}

console.log('');
console.log(`TEST-41-A2: ${pass} passed, ${fail} failed`);
if (fail > 0) { console.log('FAILURES:'); for (const f of failures) console.log(`  - ${f}`); process.exit(1); }
