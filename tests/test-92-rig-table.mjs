// tests/test-92-rig-table.mjs — RIGA 2.4 Rig Table window (module 92)
// Node-only, không browser, không three. Chạy: node tests/test-92-rig-table.mjs
// Exit 1 khi có FAIL. Đo thật, không chỉ đếm pass:
//   facial: giá trị biểu cảm đặt đúng (jaw 0.5 -> 17,5°), tay tách riêng.
//   secondary: bật/tắt đúng, đặt stiffness/damping đúng, rung đo được > 0°.
//   automation: 5 bước chạy hết, có số đo (auto-rig 21 xương, snap 0°,
//     mirror 2 lần ~0°, weight sai số tổng 0,5 -> 0).
//   validation: đủ 4 hạng mục; clip xấu fail đúng; fix tự động 0 -> 100.
//   animation: 12 clip liệt kê đúng; clip tốt pass, clip xấu fail.
//   bake: Walk 518 -> 28 key (tol 0,5°); bake IK->FK 37 frame, lệch ~0°.
//   export: GLB thật parse lại được (header + JSON + joints/clips/channels).
import assert from 'node:assert/strict';

import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { extendHumanProfile } from '../js/riga2/32-facial-hand.js';
import { CLIPS as CLIPS_13 } from '../js/riga2/13-clip-idle-walk-run.js';
import { validateClip } from '../js/riga2/20-validate-deform.js';
import {
  RIG_TABLE_PANELS, describeRigTableWindow, restPose,
  listFacialTable, listHandTable, setExpression, previewExpression,
  buildExpressionClipTable,
  listSecondaryItems, createSecondaryTableState, toggleSecondaryItem,
  setSecondaryParams, measureSecondaryTable, bakeSecondaryTable,
  AUTOMATION_STEPS, runAutomationStep, runRigAutomation,
  runRigValidationTable, listAutoFixable, applyValidationFixes,
  RIG_TABLE_CLIP_DEFS, buildRigTableClip, listRigTableClips,
  playClip, sampleClipFrame, testClip, testAllClips,
  bakePoseClip, bakeIkToFkTable, reduceClipKeys, optimizeProjectSize,
  bakeAllTable, previewGlbExport, exportGlb,
} from '../js/riga2/92-rig-table.js';

let pass = 0, fail = 0;
const failures = [];
function check(name, fn) {
  try { fn(); pass++; console.log(`PASS ${name}`); }
  catch (e) { fail++; failures.push(name); console.log(`FAIL ${name} — ${e.message}`); }
}
const approx = (a, b, tol, label) => {
  assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} != ${b} (tol ${tol})`);
};

const human = getHumanProfile();
const profile = extendHumanProfile(human);
const walk = CLIPS_13.Walk(human);
const meshBounds = { min: [-0.5, 0, -0.3], max: [0.5, 1.8, 0.3] };
const weightData = { positions: [[0, 0, 0], [1, 0, 0], [2, 0, 0]],
  weights: { 0: { hips: 0.5 }, 1: { hips: 0.9, spine: 0.6 }, 2: { hips: 0.8 } } };
const badClip90 = { frames: [
  { frame: 0, angles: { elbow_L: 200, knee_L: 10 } },
  { frame: 1, angles: { elbow_L: 30, knee_L: 10 } }] };
const badWalk = JSON.parse(JSON.stringify(walk));
badWalk.name = 'BadWalk';
badWalk.tracks.lowerArm_L.rotationsDeg = badWalk.tracks.lowerArm_L.rotationsDeg.map(() => [0, 0, 200]);

// ===========================================================================
// 0. Khung cửa sổ
// ===========================================================================
check('92 khung: 7 panel đúng id/thứ tự', () => {
  const w = describeRigTableWindow();
  assert.equal(w.panelCount, 7);
  assert.deepEqual(w.panels.map((p) => p.id),
    ['facial', 'secondary', 'automation', 'validation', 'animation-testing', 'bake-optimize', 'glb-export']);
  assert.equal(RIG_TABLE_PANELS.length, 7);
});

// ===========================================================================
// 1. Facial Rig
// ===========================================================================
check('92 facial: liệt kê 30 biểu cảm, có vùng mắt/miệng/mày/hàm', () => {
  const t = listFacialTable(profile);
  assert.equal(t.expressionCount, 30);
  assert.equal(t.handSeparated, true);
  const smile = t.expressions.find((e) => e.name === 'Smile');
  assert.ok(smile.regions.includes('mouth') && smile.regions.includes('cheek'));
  assert.ok(smile.weights.mouthCorner === 0.9);
  const jaw = t.expressions.find((e) => e.name === 'JawOpen');
  assert.ok(jaw.regions.includes('jaw'));
  assert.ok(t.bonesByRegion.eye.inProfileCount > 0, 'xương mắt có trong profile mở rộng');
});
check('92 facial: tay tách riêng — hand poses không nằm trong bảng mặt', () => {
  const facial = listFacialTable(profile);
  const hand = listHandTable();
  assert.ok(hand.poseCount > 0, `hand poses ${hand.poseCount}`);
  assert.ok(hand.poses.some((p) => p.name === 'ClosedFist'));
  for (const hp of hand.poses) {
    assert.ok(!facial.expressions.some((e) => e.name === hp.name), `tay '${hp.name}' lẫn vào bảng mặt`);
  }
  assert.deepEqual(hand.fingers, ['thumb', 'index', 'middle', 'ring', 'pinky']);
});
check('92 facial: set JawOpen 0.5 -> hàm 17,5° (đo lại bằng module 56)', () => {
  const base = restPose(profile);
  const r = setExpression(base, profile, 'JawOpen', 0.5);
  assert.equal(r.ok, true);
  approx(r.pose.jaw.rotDeg[0], -17.5, 1e-9, 'jaw rx');
  approx(r.jawOpenDeg, 17.5, 1e-9, 'jawOpenDeg đo lại');
  approx(r.jawOpen01, 0.5, 1e-9, 'jawOpen01');
  assert.equal(r.clamped, false);
  // Không mutate pose vào.
  assert.deepEqual(base.jaw.rotDeg, [0, 0, 0]);
});
check('92 facial: set Smile 1 -> đo đúng (miệng 13,5°, hàm 3,5°)', () => {
  const r = setExpression(restPose(profile), profile, 'Smile', 1);
  approx(r.measured.mouthCornerDeg, 13.5, 0.01, 'mouthCornerDeg');
  approx(r.measured.jawOpenDeg, 3.5, 0.01, 'jawOpenDeg');
  assert.ok(r.score !== null && r.score > 50, `score Smile ${r.score}`);
});
check('92 facial: set amount ngoài 0..1 thì clamp + báo clamped', () => {
  const r = setExpression(restPose(profile), profile, 'JawOpen', 2);
  assert.equal(r.amount, 1);
  assert.equal(r.clamped, true);
  approx(r.jawOpenDeg, 35, 1e-9, 'jawOpenDeg clamp 1.0');
});
check('92 facial: preview Surprised phân loại lại đúng Surprised', () => {
  const r = previewExpression(profile, 'Surprised', 1);
  assert.equal(r.preview, true);
  assert.equal(r.classifiedBest, 'Surprised');
  assert.equal(r.matchesTarget, true);
  approx(r.measured.jawOpenDeg, 24.5, 0.01, 'jawOpenDeg Surprised');
  approx(r.measured.browRaise01, 0.9, 0.01, 'browRaise01 Surprised');
});
check('92 facial: clip biểu cảm Laugh peak hàm > 20°, loop ~0°', () => {
  const b = buildExpressionClipTable(profile, 'Laugh');
  assert.equal(b.frames, 55);
  assert.ok(b.peakJawDeg > 20, `peakJawDeg ${b.peakJawDeg}`);
  assert.ok(b.loopErrorDeg < 0.01, `loopErrorDeg ${b.loopErrorDeg}`);
});

// ===========================================================================
// 2. Secondary Rig
// ===========================================================================
check('92 secondary: liệt kê 5 tóc + 9 vải + vũ khí', () => {
  const l = listSecondaryItems(profile);
  assert.equal(l.kinds.hair, 5);
  assert.equal(l.kinds.cloth, 9);
  assert.ok(l.kinds.accessory > 0, `vũ khí ${l.kinds.accessory}`);
  const long = l.items.find((i) => i.id === 'hair:long');
  assert.equal(long.boneCount, 48, 'long: 8 strand x 6 đốt');
  assert.equal(long.spring, true);
  const sword = l.items.find((i) => i.id === 'weapon:sword');
  assert.equal(sword.spring, false);
  assert.equal(sword.rigid, true);
});
check('92 secondary: bật/tắt đúng + đặt stiffness/damping/gain đúng', () => {
  let s = createSecondaryTableState(profile);
  assert.equal(s.enabledCount, 0);
  let r1 = toggleSecondaryItem(s, 'hair:long', true);
  assert.equal(r1.item.enabled, true);
  assert.equal(r1.state.enabledCount, 1);
  // State cũ không đổi (không mutate).
  assert.equal(s.enabledCount, 0);
  s = r1.state;
  const r2 = setSecondaryParams(s, 'hair:long', { stiffness: 60, damping: 6, gain: 1.2 });
  assert.equal(r2.item.stiffness, 60);
  assert.equal(r2.item.damping, 6);
  assert.equal(r2.item.gain, 1.2);
  assert.deepEqual(Object.keys(r2.changed).sort(), ['damping', 'gain', 'stiffness']);
  assert.throws(() => setSecondaryParams(s, 'hair:long', { stiffness: -1 }), /stiffness/);
  assert.throws(() => setSecondaryParams(s, 'weapon:sword', { stiffness: 10 }), /cứng/);
});
check('92 secondary: đo rung Walk (tóc long + váy) > 0° + trễ pha đo được', () => {
  let s = createSecondaryTableState(profile);
  s = toggleSecondaryItem(s, 'hair:long', true).state;
  s = toggleSecondaryItem(s, 'cloth:skirt', true).state;
  const m = measureSecondaryTable(walk, profile, s);
  assert.equal(m.enabledItems, 2);
  assert.ok(m.maxSecondaryDeg > 0, `maxSecondaryDeg ${m.maxSecondaryDeg}`);
  assert.ok(m.perBone.length >= 10, `perBone ${m.perBone.length}`);
  const hair = m.perItem.find((i) => i.id === 'hair:long');
  assert.ok(hair.maxAbsDeg > 0, `hair maxAbsDeg ${hair.maxAbsDeg}`);
  const lag = m.lag.find((l) => l.id === 'hair:long');
  assert.ok(Number.isFinite(lag.lagSeconds), `lag ${lag.lagSeconds}s`);
  // Chưa bật gì -> 0, không crash.
  const empty = measureSecondaryTable(walk, profile, createSecondaryTableState(profile));
  assert.equal(empty.maxSecondaryDeg, 0);
  assert.equal(empty.enabledItems, 0);
});
check('92 secondary: bake rung vào clip — xương phụ có track, biên độ > 0', () => {
  let s = createSecondaryTableState(profile);
  s = toggleSecondaryItem(s, 'hair:long', true).state;
  const b = bakeSecondaryTable(walk, profile, s);
  assert.ok(b.maxSecondaryDeg > 0, `maxSecondaryDeg ${b.maxSecondaryDeg}`);
  assert.ok(b.bones.includes('hair_1_1'));
  assert.ok(b.clip.tracks.hair_1_1, 'track hair_1_1 có trong clip bake');
});

// ===========================================================================
// 3. Rig Automation
// ===========================================================================
check('92 automation: 5 bước đúng thứ tự + module nối', () => {
  assert.deepEqual(AUTOMATION_STEPS.map((s) => s.id),
    ['auto-rig', 'ikfk-snap', 'mirror', 'weight-normalize', 'validate']);
  assert.ok(AUTOMATION_STEPS[0].modules.includes('08'));
  assert.ok(AUTOMATION_STEPS[1].modules.includes('78'));
});
check('92 automation: auto-rig đặt 21 xương, scale 1', () => {
  const r = runAutomationStep(human, { meshBounds }, 'auto-rig');
  assert.equal(r.status, 'ok');
  assert.equal(r.measured.bonesPlaced, 21);
  assert.equal(r.measured.scale, 1);
  assert.equal(r.percent, 100);
});
check('92 automation: IK/FK snap 4 chain, round-trip 0°/0mm', () => {
  const r = runAutomationStep(human, {}, 'ikfk-snap');
  assert.equal(r.status, 'ok');
  assert.equal(r.measured.chains, 4);
  assert.equal(r.measured.maxRoundTripDevDeg, 0);
  assert.equal(r.measured.maxRoundTripErrMm, 0);
});
check('92 automation: mirror 8 xương, gương 2 lần lệch ~0°', () => {
  const r = runAutomationStep(human, {}, 'mirror');
  assert.equal(r.status, 'ok');
  assert.ok(r.measured.mirroredBones >= 8, `mirrored ${r.measured.mirroredBones}`);
  assert.ok(r.measured.roundTripErrDeg < 0.001, `roundTrip ${r.measured.roundTripErrDeg}°`);
});
check('92 automation: weight normalize sai số tổng 0,5 -> 0', () => {
  const r = runAutomationStep(human, { weightData }, 'weight-normalize');
  assert.equal(r.status, 'ok');
  assert.equal(r.measured.maxSumErrorBefore, 0.5);
  assert.equal(r.measured.maxSumErrorAfter, 0);
  assert.equal(r.measured.changedVertices, 3);
});
check('92 automation: chạy hết 5 bước, 100%, có tiến trình từng bước', () => {
  const inputs = { meshBounds, weightData, clip: walk };
  const r = runRigAutomation(human, inputs);
  assert.equal(r.total, 5);
  assert.equal(r.done, 5);
  assert.equal(r.percent, 100);
  assert.equal(r.ok, true);
  assert.deepEqual(r.failed, []);
  assert.ok(r.steps.every((s) => s.percent === 100 && s.status === 'ok'));
  assert.ok(r.steps[4].measured.clipOk === true, 'bước validate: Walk PASS');
});
check('92 automation: thiếu input -> bước fail có lý do, các bước khác vẫn chạy', () => {
  const r = runRigAutomation(human, {});
  const autoRigStep = r.steps.find((s) => s.id === 'auto-rig');
  assert.equal(autoRigStep.status, 'fail');
  assert.match(autoRigStep.error, /meshBounds/);
  assert.ok(r.percent < 100);
  assert.ok(r.done >= 2, `vẫn chạy được ${r.done} bước`);
});

// ===========================================================================
// 4. Rig Validation
// ===========================================================================
check('92 validation: đủ 4 hạng mục, Walk pass hết (10.3 skipped vì thiếu dữ liệu)', () => {
  const v = runRigValidationTable(profile, walk, {});
  assert.equal(v.categories.length, 4);
  assert.deepEqual(v.categories.map((c) => c.id),
    ['profile-rig', 'clip-deform', 'animation-extended', 'error-checks-103']);
  assert.equal(v.categories[0].status, 'pass');
  assert.equal(v.categories[0].measured.boneCount, 82);
  assert.equal(v.categories[1].status, 'pass');
  assert.equal(v.categories[1].measured.failCount, 0);
  assert.equal(v.categories[1].measured.wristTravelM, 0.0586);
  // animation-extended: Walk trượt chân thật (1,22 m, clip tại chỗ) nên
  // chỉ warn (1556), không fail.
  assert.equal(v.categories[2].status, 'warn');
  assert.ok(v.categories[2].measured.warnings.some((w) => /trượt chân/.test(w)),
    `warnings: ${v.categories[2].measured.warnings.join(' | ')}`);
  const err103 = v.categories[3].measured;
  assert.equal(err103.checks.length, 12);
  assert.equal(err103.skipped, 12);
  assert.equal(err103.totalScore, null);
  assert.equal(v.summary.pass, 2);
  assert.equal(v.summary.warn, 1);
  assert.equal(v.overall, 'warn');
});
check('92 validation: clip xấu (khuỷu 200°) fail đúng hạng mục clip-deform', () => {
  const v = runRigValidationTable(profile, badWalk, {});
  assert.equal(v.overall, 'fail');
  assert.equal(v.categories[1].status, 'fail');
  assert.equal(v.categories[1].measured.failCount, 1);
  assert.equal(v.categories[1].measured.flags[0].kind, 'hinge-limit');
  assert.equal(v.categories[1].measured.flags[0].value, 200);
});
check('92 validation: liệt kê fixable — unexpectedRotation sửa được, 9 loại kia chỉ hướng dẫn', () => {
  const v = runRigValidationTable(profile, walk, { clip: badClip90 });
  const err103 = v.categories[3].measured;
  assert.equal(err103.failed, 1, 'chỉ unexpectedRotation fail');
  const fix = listAutoFixable(v);
  assert.equal(fix.fixableCount, 1);
  assert.equal(fix.fixable[0].id, 'unexpectedRotation');
  assert.equal(fix.fixable[0].severity, 'fail');
});
check('92 validation: fix tự động 200° -> 145°, điểm 0 -> 100', () => {
  const v = runRigValidationTable(profile, walk, { clip: badClip90 });
  const fixed = applyValidationFixes(v, { clip: badClip90 });
  assert.equal(fixed.fixedCount, 1);
  assert.equal(fixed.beforeScore, 0);
  assert.equal(fixed.afterScore, 100);
  assert.equal(fixed.scoreDelta, 100);
  assert.equal(fixed.clip.frames[0].angles.elbow_L, 145);
  assert.equal(fixed.unfixedCount, 0);
});

// ===========================================================================
// 5. Animation Testing — 12 clip
// ===========================================================================
check('92 anim: 12 clip đúng tên/kind, có frame + độ dài', () => {
  assert.equal(RIG_TABLE_CLIP_DEFS.length, 12);
  const list = listRigTableClips(profile);
  assert.equal(list.length, 12);
  assert.deepEqual(list.map((c) => c.name),
    ['Idle', 'Walk', 'Run', 'Attack', 'Thrust', 'Slash', 'Jump', 'Hurt', 'Death',
      'Expr_Smile', 'Expr_Laugh', 'Expr_Surprised']);
  const walkRow = list.find((c) => c.name === 'Walk');
  assert.equal(walkRow.frames, 37);
  assert.equal(walkRow.durationS, 1.2);
  assert.equal(walkRow.fps, 30);
  assert.equal(walkRow.kind, 'body');
  const expr = list.find((c) => c.name === 'Expr_Smile');
  assert.equal(expr.kind, 'facial');
  assert.equal(expr.frames, 55);
  assert.ok(list.every((c) => c.frames > 0 && c.durationS > 0));
});
check('92 anim: playClip lấy mẫu đúng frame/pose tại t=0,5s', () => {
  const p = playClip(walk, { time: 0.5 });
  assert.equal(p.playing, true);
  assert.equal(p.clipName, 'Walk');
  assert.equal(p.frame, 15);
  // samplePoseAt (module 43) trả {bone: [rx,ry,rz]}; Walk không có track
  // upperArm_L, chỉ có lowerArm_L.
  assert.ok(p.pose.lowerArm_L, 'pose có lowerArm_L');
  assert.ok(Array.isArray(p.pose.lowerArm_L) && p.pose.lowerArm_L.length === 3);
  const f0 = sampleClipFrame(walk, 0);
  assert.equal(f0.frame, 0);
  assert.deepEqual(f0.pose.hips, [0, 0, 0]);
});
check('92 anim: testClip Walk pass, quality 64,46 usable, slide đo thật', () => {
  const r = testClip(walk, profile);
  assert.equal(r.pass, true);
  assert.equal(r.status, 'pass');
  assert.equal(r.failCount, 0);
  assert.equal(r.flipCount, 0);
  assert.equal(r.qualityScore, 64.46);
  assert.equal(r.qualityGrade, 'usable');
  assert.equal(r.footSlideM, 1.2225);
});
check('92 anim: testClip clip xấu fail (hinge 200°)', () => {
  const r = testClip(badWalk, profile);
  assert.equal(r.pass, false);
  assert.equal(r.status, 'fail');
  assert.equal(r.failCount, 1);
});
check('92 anim: testAllClips 12/12 pass, điểm trung bình > 60', () => {
  const t = testAllClips(profile);
  assert.equal(t.total, 12);
  assert.equal(t.passed, 12);
  assert.equal(t.failed, 0);
  assert.equal(t.passRatePct, 100);
  assert.ok(t.meanQualityScore > 60, `meanQuality ${t.meanQualityScore}`);
});

// ===========================================================================
// 6. Bake & Optimization
// ===========================================================================
check('92 bake: bakePoseClip Walk 30fps -> 37 frame', () => {
  const b = bakePoseClip(walk, 30);
  assert.equal(b.frames, 37);
  assert.equal(b.fps, 30);
  assert.equal(b.keysAfter, 37 * Object.keys(walk.tracks).length);
});
check('92 bake: bake IK->FK Walk 37 frame, lệch hướng ~0°, 21 track FK', () => {
  const b = bakeIkToFkTable(walk, human);
  assert.equal(b.frames, 37);
  assert.deepEqual(b.chains, ['arm_L', 'arm_R', 'leg_L', 'leg_R']);
  assert.equal(b.ikTracks, 8);
  assert.equal(b.fkTracks, 21);
  assert.ok(b.fkToIkMaxDeviationDeg < 0.01, `fk->ik dev ${b.fkToIkMaxDeviationDeg}°`);
  assert.ok(b.ikToFkMaxDeviationDeg < 0.01, `ik->fk dev ${b.ikToFkMaxDeviationDeg}°`);
  assert.ok(Number.isFinite(b.ikToFkMaxPosErrMm), `ik->fk err ${b.ikToFkMaxPosErrMm} mm (đo thật)`);
});
check('92 bake: giảm key Walk 518 -> 28 (tol 0,5°), đúng số key', () => {
  const r = reduceClipKeys(walk, 0.5);
  assert.equal(r.keysBefore, 518);
  assert.equal(r.keysAfter, 28);
  assert.equal(r.removedKeys, 490);
  assert.equal(r.check, true);
  assert.ok(r.removedPct > 90, `removedPct ${r.removedPct}%`);
});
check('92 bake: tối ưu project tiết kiệm byte thật, số field không đổi', () => {
  const project = { id: 'p1', name: 'test', version: 1, profile, clips: [walk] };
  const o = optimizeProjectSize(project, { tolDeg: 0.5 });
  assert.ok(o.savedBytes > 0, `saved ${o.savedBytes} B`);
  assert.ok(o.savedPct > 0, `savedPct ${o.savedPct}%`);
  assert.equal(o.removedKeys, 490);
  // Ít key hơn -> ít đường dẫn lá hơn trong project đã serialize.
  assert.ok(o.fieldCountAfter < o.fieldCountBefore,
    `fields ${o.fieldCountBefore} -> ${o.fieldCountAfter}`);
  assert.equal(o.project.clips.length, 1);
});
check('92 bake: bakeAll 3 giai đoạn có số đo, key cuối = 134 (bake IK->FK thêm track)', () => {
  const b = bakeAllTable(walk, human, { fps: 30, tolDeg: 0.5 });
  assert.equal(b.stages.length, 3);
  assert.deepEqual(b.stages.map((s) => s.id), ['bake-pose', 'bake-ikfk', 'reduce-keys']);
  assert.equal(b.keysBefore, 518);
  // Bake IK->FK sinh 21 track (777 key) rồi giảm còn 134 — ít hơn 518 gốc.
  assert.equal(b.keysAfter, 134);
  assert.equal(b.removedKeys, 384);
  assert.ok(b.keysAfter < b.keysBefore);
});

// ===========================================================================
// 7. GLB Export
// ===========================================================================
check('92 export: xem trước 82 xương / 2 clip / ước tính byte', () => {
  const expr = buildRigTableClip(profile, 'Expr_Smile');
  const p = previewGlbExport(profile, [walk, expr]);
  assert.equal(p.boneCount, 82);
  assert.equal(p.clipCount, 2);
  assert.deepEqual(p.clipNames, ['Walk', 'Expr_Smile']);
  assert.ok(p.channels > 0, `channels ${p.channels}`);
  assert.equal(p.skippedTracks, 0, 'profile mở rộng mặt nên không bỏ track nào');
  assert.ok(p.estimatedBytes > 0);
});
check('92 export: profile thường + clip mặt -> báo track bị bỏ', () => {
  const expr = buildRigTableClip(profile, 'Expr_Smile');
  const p = previewGlbExport(human, [expr]);
  assert.equal(p.boneCount, 21);
  assert.ok(p.skippedTracks > 0, `skipped ${p.skippedTracks}`);
  assert.ok(p.warning !== null);
});
check('92 export: GLB thật parse lại được — header + joints 82 + 2 clip', () => {
  const expr = buildRigTableClip(profile, 'Expr_Smile');
  const e = exportGlb(profile, [walk, expr]);
  assert.equal(e.ok, true);
  assert.ok(e.bytes instanceof Uint8Array);
  assert.equal(e.byteLength, e.bytes.length);
  assert.equal(e.header.ok, true);
  assert.equal(e.header.magic, 'glTF');
  assert.equal(e.header.version, 2);
  assert.equal(e.parseOk, true);
  assert.equal(e.counts.joints, 82);
  assert.equal(e.counts.skins, 1);
  assert.equal(e.counts.animations, 2);
  assert.deepEqual(e.counts.animationNames, ['Walk', 'Expr_Smile']);
  assert.equal(e.counts.channels, e.preview.channels);
  assert.equal(e.roundTrip.ok, true);
  assert.equal(e.roundTrip.counts.meshes, 1);
  assert.equal(e.skippedTracks, 0);
});
check('92 export: GLB 1 clip Walk trên profile thường vẫn ok', () => {
  const e = exportGlb(human, [walk]);
  assert.equal(e.ok, true);
  assert.equal(e.counts.joints, 21);
  assert.equal(e.counts.animations, 1);
  assert.equal(e.roundTrip.ok, true);
});

console.log('');
console.log(`${pass} passed, ${fail} failed`);
if (fail) { console.log(`FAILURES: ${failures.join(', ')}`); process.exit(1); }
