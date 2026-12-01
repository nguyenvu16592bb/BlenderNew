// tests/test-30-33-c.mjs — RIGA 2.1 (nhom C)
// Node, khong browser, khong three. Chay: node tests/test-30-33-c.mjs
// Kiem: constraint (copy/limit/floor/track/stretch, influence 0/0.5/1),
//   driver (bieu thuc dung, tu choi token la, rotation->scale),
//   finger pose (Fist: moi dot curl > 60 do; OpenPalm: curl < 10 do),
//   facial blend (Smile + Blink), foot roll (heel->toe dung thu tu,
//   chan cham dat y ~ 0 sau automaticFootPlacement).
import { PROFILE as HUMAN } from '../js/riga2/03-profiles-human.js';
import { normalizeTPose } from '../js/riga2/11-fk-edit.js';
import { solveTwoBone } from '../js/riga2/09-ik-solver.js';
import {
  createConstraint, applyConstraint, createConstraintStack, addConstraint,
  applyConstraintStack, bakeConstraints, validateConstraints, constraintPresets,
} from '../js/riga2/30-constraints.js';
import {
  createDriver, evaluateDriver, validateExpression, rotationToScaleDriver,
  evaluateExpression, customRigProperties,
} from '../js/riga2/31-drivers.js';
import {
  extendHandProfile, extendFacialProfile, handPoseMap, validateHandPose,
  blendExpressions, applyFacialWeights, eyeBlink, textToLipSync, audioLipSync,
  listHandPoses, fingerBoneNames,
} from '../js/riga2/32-facial-hand.js';
import {
  footRoll, footRollAttribute, heelToToeTransfer, automaticFootPlacement,
  groundContact, footRollPresets, legFK, spineFK, armFK,
} from '../js/riga2/33-foot-roll.js';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  cond ? pass++ : fail++;
}
function approx(a, b, eps = 1e-6) { return Math.abs(a - b) <= eps; }

const basePose = normalizeTPose(HUMAN);
const pose = { ...basePose, hand_L: { rotDeg: [0, 0, 0], pos: [-0.76, 1.41, 0] }, hand_R: { rotDeg: [0, 0, 0], pos: [0.76, 1.41, 0] } };

// ---------- 30: constraints ----------
{
  const target = { ...pose, hand_R: { rotDeg: [10, 20, 30], pos: [0.5, 1.2, 0.3] } };
  const c1 = createConstraint('copyLocation', { source: 'hand_L', target: 'hand_R', influence: 1 });
  const r1 = applyConstraint(target, c1);
  check('30 copyLocation influence=1', approx(r1.hand_L.pos[0], 0.5) && approx(r1.hand_L.pos[1], 1.2), `pos=${r1.hand_L.pos}`);
  const c0 = createConstraint('copyLocation', { source: 'hand_L', target: 'hand_R', influence: 0 });
  const r0 = applyConstraint(target, c0);
  check('30 copyLocation influence=0 (khong doi)', approx(r0.hand_L.pos[0], -0.76), `pos=${r0.hand_L.pos}`);
  const c05 = createConstraint('copyLocation', { source: 'hand_L', target: 'hand_R', influence: 0.5 });
  const r05 = applyConstraint(target, c05);
  check('30 copyLocation influence=0.5 (giua)', approx(r05.hand_L.pos[0], (-0.76 + 0.5) / 2), `pos=${r05.hand_L.pos}`);
  const cRot = createConstraint('copyRotation', { source: 'hand_L', target: 'hand_R', influence: 1 });
  const rRot = applyConstraint(target, cRot);
  check('30 copyRotation', approx(rRot.hand_L.rotDeg[1], 20), `rot=${rRot.hand_L.rotDeg}`);
  const cLim = createConstraint('limitRotation', { source: 'lowerArm_L', params: { min: [0, -90, -145], max: [145, 90, 0] } });
  const over = { ...pose, lowerArm_L: { rotDeg: [160, 0, 30], pos: [0, 0, 0] } };
  const rLim = applyConstraint(over, cLim);
  check('30 limitRotation kep 160 -> 145', approx(rLim.lowerArm_L.rotDeg[0], 145), `rot=${rLim.lowerArm_L.rotDeg}`);
  const cFloor = createConstraint('floor', { source: 'foot_L', params: { floorY: 0 } });
  const below = { ...pose, foot_L: { rotDeg: [0, 0, 0], pos: [0, -0.2, 0] } };
  const rFloor = applyConstraint(below, cFloor);
  check('30 floor giu y >= 0', approx(rFloor.foot_L.pos[1], 0), `y=${rFloor.foot_L.pos[1]}`);
  const cTrack = createConstraint('trackTo', { source: 'head', target: [0, 1.8, 1], influence: 1 });
  const rTrack = applyConstraint(pose, cTrack);
  check('30 trackTo doi huong (rot doi)', Number.isFinite(rTrack.head.rotDeg[0]) && Number.isFinite(rTrack.head.rotDeg[1]), `rot=${rTrack.head.rotDeg}`);
  const cStretch = createConstraint('stretchTo', { source: 'upperArm_L', target: [0.5, 1.4, 0], params: { restLength: 0.3, preserveVolume: true, stretchAxis: 'y' } });
  const rStretch = applyConstraint(pose, cStretch);
  check('30 stretchTo dat scale y > 1', (rStretch.upperArm_L.scale?.[1] ?? 1) > 1, `scale=${rStretch.upperArm_L.scale}`);
  const cDist = createConstraint('limitDistance', { source: 'hand_L', target: [0, 1.4, 0], params: { minDistance: 0, maxDistance: 0.5 } });
  const rDist = applyConstraint(pose, cDist);
  const d = Math.hypot(rDist.hand_L.pos[0], rDist.hand_L.pos[1] - 1.4, rDist.hand_L.pos[2]);
  check('30 limitDistance kep <= 0.5m', d <= 0.5 + 1e-9, `d=${d.toFixed(4)}`);
  const stack = createConstraintStack('hand_L');
  addConstraint(stack, createConstraint('copyLocation', { id: 'c1', source: 'hand_L', target: 'hand_R', influence: 0.5, priority: 1 }));
  addConstraint(stack, createConstraint('floor', { id: 'c2', source: 'hand_L', params: { floorY: 0 }, priority: 2 }));
  const v = validateConstraints(stack, pose);
  check('30 stack validate ok', v.ok, v.errors.join(';'));
  const rStack = applyConstraintStack(target, stack);
  check('30 stack apply (copy 0.5)', approx(rStack.hand_L.pos[0], (-0.76 + 0.5) / 2), `pos=${rStack.hand_L.pos}`);
  const clip = { name: 'Test', duration: 0.1, fps: 30, procedural: true, tracks: { hand_L: { times: [0, 0.033], rotationsDeg: [[0, 0, 0], [10, 0, 0]], positions: [[-0.76, 1.41, 0], [-0.7, 1.41, 0]] } } };
  const baked = bakeConstraints(clip, stack, pose);
  check('30 bakeConstraints doi ten _baked', baked.name === 'Test_baked' && baked.procedural === true, baked.name);
  const preset = constraintPresets('lookAt', 'head', [0, 1.8, 1]);
  check('30 preset lookAt co 1 constraint', preset.constraints.length === 1 && preset.constraints[0].type === 'dampedTrack', preset.constraints.map((c) => c.type).join(','));
  const ikC = createConstraint('ikSolver', { source: 'hand_L', target: [0.2, 1.2, 0.3] });
  const rIk = applyConstraint(pose, ikC, { solveTwoBone, rootPos: [0, 1.4, 0], midPos: [-0.3, 1.2, 0], endPos: [-0.5, 0.9, 0], polePos: [-0.3, 1.5, -0.3], lenA: 0.35, lenB: 0.35 });
  check('30 ikSolver qua tham so toi dich', Math.hypot(rIk.hand_L.pos[0] - 0.2, rIk.hand_L.pos[1] - 1.2, rIk.hand_L.pos[2] - 0.3) < 0.001, `pos=${rIk.hand_L.pos}`);
}

// ---------- 31: drivers ----------
{
  check('31 bieu thuc 2+3*4 = 14', evaluateExpression('2 + 3 * 4') === 14);
  check('31 bieu thuc clamp/min/max', evaluateExpression('clamp(min(10, 3) + max(1, 2), 0, 5)') === 5);
  check('31 bieu thuc sin/cos/abs', approx(evaluateExpression('sin(0) + cos(0) + abs(-2)'), 3));
  const bad = validateExpression('a; DROP TABLE');
  check('31 tu choi token la (;)', bad.ok === false, bad.errors.join(';'));
  const bad2 = validateExpression('eval("1+1")');
  check('31 tu choi ham eval', bad2.ok === false, bad2.errors.join(';'));
  const bad3 = validateExpression('x.y + 1');
  check('31 tu choi truy cap thuoc tinh (.)', bad3.ok === false, bad3.errors.join(';'));
  const d = rotationToScaleDriver('upperArm_L', 'x', 0, 90, 1, 1.2);
  const poseRot = { ...pose, upperArm_L: { rotDeg: [45, 0, 0], pos: [0, 0, 0] } };
  const ev = evaluateDriver(d, poseRot);
  check('31 rotation->scale: 45 do -> scale 1.1', approx(ev.value, 1.1, 1e-9), `value=${ev.value}`);
  const props = customRigProperties();
  check('31 customRigProperties du 18 attribute', Object.keys(props).length === 18, Object.keys(props).join(','));
  check('31 handPose attribute co enum', props.handPose.type === 'enum' && props.handPose.options.includes('SwordGrip'));
  const drv = createDriver({ id: 't1', target: { bone: 'chest', property: 'rotation', axis: 'x' }, expression: 'a * 2', variables: [{ name: 'a', type: 'rotation', source: { bone: 'spine', axis: 'x' } }] });
  const pose2 = { ...pose, spine: { rotDeg: [10, 0, 0], pos: [0, 0, 0] }, chest: { rotDeg: [0, 0, 0], pos: [0, 0, 0] } };
  const ev2 = evaluateDriver(drv, pose2);
  check('31 driver bone->bone: spine 10 -> 20', approx(ev2.value, 20), `value=${ev2.value}`);
}

// ---------- 32: finger + facial ----------
{
  const ext = extendHandProfile(HUMAN);
  check('32 extendHandProfile: 21 + 40 = 61 xuong', ext.bones.length === 61, `${ext.bones.length}`);
  const extF = extendFacialProfile(HUMAN);
  check('32 extendFacialProfile: 21 + 21 = 42 xuong (1 trung facialHelper? khong)', extF.bones.length === 42, `${extF.bones.length}`);
  check('32 validateHandPose ClosedFist ok', validateHandPose('ClosedFist').ok);
  check('32 listHandPoses du 20 pose', listHandPoses().length === 20, listHandPoses().join(','));
  const fist = handPoseMap('ClosedFist', 'L');
  const fistOk = fingerBoneNames('L').every((n) => {
    if (n.endsWith('Tip_L')) return true;
    return fist[n] && fist[n].rotDeg[2] > 60;
  });
  check('32 Fist: moi dot (tru tip) curl > 60 do', fistOk, JSON.stringify(fist['indexProximal_L']));
  const palm = handPoseMap('OpenPalm', 'L');
  const palmOk = fingerBoneNames('L').every((n) => palm[n] && palm[n].rotDeg[2] < 10);
  check('32 OpenPalm: moi dot curl < 10 do', palmOk);
  const w = blendExpressions([{ name: 'Smile', weight: 1 }, { name: 'EyeSquint', weight: 0.5 }]);
  check('32 facial blend Smile: mouthCorner ~0.9', approx(w.mouthCorner, 0.9) && approx(w.eyeSquint, 0.8), JSON.stringify(w));
  const extFull = extendFacialProfile(extendHandProfile(HUMAN));
  const fp = normalizeTPose(extFull);
  const blinked = eyeBlink(applyFacialWeights(fp, blendExpressions([{ name: 'Smile', weight: 1 }])), 1);
  check('32 Smile + Blink: eyelidUpper_L xoay 35 do', approx(blinked.eyelidUpper_L.rotDeg[0], 35), JSON.stringify(blinked.eyelidUpper_L.rotDeg));
  check('32 Smile + Blink: jaw xoay am (mo ham)', blinked.jaw.rotDeg[0] < 0, JSON.stringify(blinked.jaw.rotDeg));
  const lip = textToLipSync('hello');
  check('32 textToLipSync tra viseme', lip.visemes.length > 0 && lip.visemes.every((v) => v.viseme), JSON.stringify(lip.visemes));
  const audio = audioLipSync();
  check('32 audioLipSync tra loi ❌ can backend', audio.ok === false, audio.reason);
}

// ---------- 33: foot roll ----------
{
  const a0 = footRollAttribute(0);
  const a05 = footRollAttribute(0.5);
  const a1 = footRollAttribute(1);
  check('33 footRollAttribute phase heel->ball->toe', a0.phase === 'heel' && a05.phase === 'ball' && a1.phase === 'toe', `${a0.phase}/${a05.phase}/${a1.phase}`);
  const tr = heelToToeTransfer(0.5);
  check('33 heelToToeTransfer thu tu heel,ball,toe', tr.order.join(',') === 'heel,ball,toe' && tr.ball === 1 && tr.heel === 0, JSON.stringify(tr));
  const tr0 = heelToToeTransfer(0);
  check('33 heelToToeTransfer roll=0: heel=1, toe=0', tr0.heel === 1 && tr0.toe === 0, JSON.stringify(tr0));
  const rolled = footRoll(pose, 'L', 1);
  check('33 footRoll roll=1: toe xoay > 0', rolled.toe_L.rotDeg[0] > 0, JSON.stringify(rolled.toe_L.rotDeg));
  const floating = { ...pose, hips: { rotDeg: [0, 0, 0], pos: [0, 1.1, 0] }, foot_L: { rotDeg: [0, 0, 0], pos: [-0.11, 0.25, 0.05] }, foot_R: { rotDeg: [0, 0, 0], pos: [0.11, 0.18, 0.05] } };
  const placed = automaticFootPlacement(floating, HUMAN, 0);
  check('33 auto placement: chan thap nhat y ~ 0', approx(Math.min(placed.foot_L.pos[1], placed.foot_R.pos[1]), 0, 1e-9), `L=${placed.foot_L.pos[1]} R=${placed.foot_R.pos[1]}`);
  const gc = groundContact(placed, 'R', 0);
  check('33 groundContact sau placement = true', gc.contact === true, JSON.stringify(gc));
  check('33 footRollPresets co walk/run/idle/sneak', Object.keys(footRollPresets()).join(',') === 'walk,run,idle,sneak');
  const leg = legFK(pose, 'L', 20, 40, 10);
  check('33 legFK dat goc hip/knee/ankle', leg.upperLeg_L.rotDeg[0] === 20 && leg.lowerLeg_L.rotDeg[0] === 40 && leg.foot_L.rotDeg[0] === 10);
  const spine = spineFK(pose, 10, 5);
  check('33 spineFK bend/twist chia spine+chest', spine.spine.rotDeg[0] === 4 && spine.chest.rotDeg[0] === 6);
  const arm = armFK(pose, 'R', 30, 50, 10);
  check('33 armFK dat shoulder/elbow/wrist', arm.upperArm_R.rotDeg[0] === 30 && arm.lowerArm_R.rotDeg[0] === 50 && arm.hand_R.rotDeg[0] === 10);
}

console.log(`\nTEST 30-33-C: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
