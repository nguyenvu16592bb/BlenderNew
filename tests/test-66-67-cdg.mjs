// tests/test-66-67-cdg.mjs — RIGA 2.3 (nhom C + D + G)
// Node, khong browser, khong three that. Chay: node tests/test-66-67-cdg.mjs
// Kiem (do duoc, khong chi dem pass): moi muc 🟡 flip phai co SO DO that:
//   C: volume proxy ~1 sau ap scale; weight vai cap 0.6 + tong 1;
//      clavicle IK error < 1 mm; palm/iris them xuong that + do mm;
//      phoneme/viseme clip: duration, jaw peak do, do muot chuyen;
//      controller limits clamp + clip animation validate.
//   D: Run/Fly/Grab/FollowThrough/RobotRun builder rieng (validateClip
//      PASS, khac biet do duoc voi clip dung chung); spline IK ap pose
//      (error mm); robot controller clamp + gear->piston; suspension
//      tuong quan r; object follow lag + rang buoc day + settle;
//      collision truoc/sau (m); hair IK tip error mm; hair/cloth weight
//      tong = 1; LBS bien dang (m); spring gravity can bang g/k; jiggle
//      kep xam nhap ve 0.
//   G: (phan 67) helper thuan + panel DOM qua shim — xem cuoi file.

import {
  fkPoseWorld, fkCrossCheck56, chainDirectionsToPose, chainRestPoints,
  applySpineVolumePreservation, applyShoulderDeformation,
  correctShoulderWeights, solveClavicleIK,
  applyBicepsDeformation, applyTricepsDeformation,
  applyElbowVolumePreservation, applyKneeVolumeCorrection,
  addPalmBones, palmBones, palmControl,
  addIrisBones, irisControl, measureIris,
  textToPhonemes, phonemeVisemeWeights, buildPhonemeClip, buildVisemeAnimationClip,
  setControllerLimits, applyControllerLimits, animateController, buildControllerClip,
  buildCreatureRunClip, buildFlyClip, applySplineIkToPose, buildCurveDeformClip,
  buildTentacleGrabClip, createRobotController, simulateSuspension,
  buildRobotRunClip, countSwingCycles,
  buildWeaponFollowThroughClip, solveObjectFollow,
  tailChainDescriptor, hairChainDescriptors, clothChainDescriptors,
  extendedProfileWithChains, measureChainPenetration, applyChainCollision,
  solveHairIK, generateHairStrandMesh, paintHairWeights,
  deformHairMesh, skinnedHairMesh, generateClothMesh, paintClothWeights,
  springStepGravity, simulateSpring1DWithGravity, applySecondaryGravity,
  jiggleOffsetClamped, applyJiggleCollision,
} from '../js/riga2/66-cdg-complete.js';
import { PROFILE as HUMAN, getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { PROFILE as QUAD } from '../js/riga2/04-profiles-quadruped.js';
import { validateClip } from '../js/riga2/20-validate-deform.js';
import { createWeightData } from '../js/riga2/28-weight-paint.js';
import { extendHumanProfile, applyFacialWeights } from '../js/riga2/32-facial-hand.js';
import { createControllerShape } from '../js/riga2/31-drivers.js';
import {
  buildCreatureProfile, buildCreatureWalkClip, buildCreatureGallopClip, ROBOT_PROFILE,
} from '../js/riga2/34-creature-rigs.js';
import { buildWalkClip } from '../js/riga2/13-clip-idle-walk-run.js';
import { buildHairRig, buildClothRig, simulateSecondaryMotion } from '../js/riga2/36-secondary-motion.js';
import {
  buildMaterialPreviewData, applyXRayMeshMode, heatColor, buildDeformationHeatmap,
  buildFkDebugOverlay, jointSphereSpecs, buildSceneOutliner, buildCharacterOutliner,
  buildRigControlsTree, buildIkFkTree, buildTrackTree, createOperationLog,
  createDockState, computeResize, registerCDG23Panel,
} from '../js/riga2/67-cdg-ui.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;
function restPoseOf(profile) {
  const pose = {};
  for (const b of profile.bones) pose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  return pose;
}
function maxAbsDiff(a, b) {
  return Math.max(...a.map((v, i) => Math.abs(v - b[i])));
}

// ============================================================ 0. FK dung chung ====
{
  const pose = restPoseOf(HUMAN);
  const x = fkCrossCheck56(HUMAN, pose);
  check('66 FK khop module 56 (rest pose)', x.checked === HUMAN.bones.length && x.maxErrM < 1e-9,
    `${x.checked} xuong, maxErr=${x.maxErrM} m`);
  // chainDirectionsToPose: round-trip — pose biet truoc -> FK lay diem
  // khop + tip -> giai lai tu pose nghi -> FK do lai (diem phai cach
  // nhau dung do dai doan: upperArm 0.3 / lowerArm 0.28 / hand 0.18).
  const bent = restPoseOf(HUMAN);
  bent.upperArm_L.rotDeg = [0, 0, 40];
  bent.lowerArm_L.rotDeg = [0, 0, -60];
  const wBent = fkPoseWorld(HUMAN, bent);
  const handLen = HUMAN.bones.find((b) => b.name === 'hand_L').lengthM;
  const pU = wBent.get('upperArm_L').pos;
  const pL = wBent.get('lowerArm_L').pos;
  const pH = wBent.get('hand_L').pos;
  const segHL = Math.hypot(...pH.map((v, i) => v - pL[i]));
  const dirHL = pH.map((v, i) => (v - pL[i]) / segHL);
  const tip = pH.map((v, i) => v + dirHL[i] * handLen);
  const solved = chainDirectionsToPose(HUMAN, pose, ['upperArm_L', 'lowerArm_L', 'hand_L'],
    [pU, pL, pH, tip]);
  check('66 chainDirectionsToPose round-trip error < 2 mm', solved.maxErrorM < 0.002,
    `maxError=${solved.maxErrorM} m`);
}

// ============================================================ C: volume (780/803/826/827/828/853) ====
{
  const pose = restPoseOf(HUMAN);
  const s780 = applySpineVolumePreservation(pose, 30);
  check('780 spine volume: factor 0.975 + proxy ~1', approx(s780.volumeFactor, 0.975, 1e-9) && approx(s780.volumeProxy, 1, 1e-6)
    && approx(s780.pose.spine.scale[1], 0.975, 1e-9),
    `factor=${s780.volumeFactor}, proxy=${s780.volumeProxy}, scaleY=${s780.pose.spine.scale[1]}`);
  const s803 = applyShoulderDeformation(pose, 'L', 30);
  check('803 shoulder deform: factor 0.95 + scale ap that', approx(s803.deformFactor, 0.95, 1e-9)
    && approx(s803.pose.shoulder_L.scale[0], 0.95, 1e-9),
    `factor=${s803.deformFactor}, scaleX=${s803.pose.shoulder_L.scale[0]}`);
  const s826 = applyBicepsDeformation(pose, 'L', 90);
  check('826 biceps: gap 90° -> bulge 1.155', approx(s826.bulgeFactor, 1 + (90 / 145) * 0.25, 1e-9)
    && approx(s826.pose.upperArm_L.scale[0], s826.bulgeFactor, 1e-4),
    `bulge=${s826.bulgeFactor}`);
  const s827 = applyTricepsDeformation(pose, 'L', 90);
  check('827 triceps: gap 90° -> bulge 1.057', approx(s827.bulgeFactor, 1 + (1 - 90 / 145) * 0.15, 1e-9),
    `bulge=${s827.bulgeFactor}`);
  const s828 = applyElbowVolumePreservation(pose, 'L', 90);
  check('828 elbow volume: factor 0.963 + proxy ~1', approx(s828.volumeFactor, 1 - (90 / 145) * 0.06, 1e-9) && approx(s828.volumeProxy, 1, 1e-6),
    `factor=${s828.volumeFactor}, proxy=${s828.volumeProxy}`);
  const s853 = applyKneeVolumeCorrection(pose, 'L', 90);
  check('853 knee volume: factor 0.947 + proxy ~1', approx(s853.volumeFactor, 1 - (90 / 135) * 0.08, 1e-9) && approx(s853.volumeProxy, 1, 1e-6),
    `factor=${s853.volumeFactor}, proxy=${s853.volumeProxy}`);
  // 804: weight vai cap 0.6 + tong 1.
  const wd = createWeightData(
    [[0, 1.4, 0], [0.1, 1.4, 0], [0, 1.0, 0]],
    { shoulder_L: [0, 1.4, 0], upperArm_L: [0, 1.1, 0], chest: [0, 1.3, 0] },
    { weights: { 0: { shoulder_L: 0.8, upperArm_L: 0.2 }, 1: { shoulder_L: 0.3, chest: 0.7 }, 2: { chest: 1 } } },
  );
  const fixed = correctShoulderWeights(wd, 'L', { maxShoulder: 0.6 });
  const w0 = fixed.data.weights['0'];
  const sum0 = Object.values(w0).reduce((s, v) => s + v, 0);
  check('804 shoulder weight: cap 0.6 + tong 1 + 1 dinh sua', fixed.correctedVertices === 1
    && approx(fixed.maxShoulderAfter, 0.6, 1e-6) && approx(sum0, 1, 1e-6)
    && approx(w0.shoulder_L, 0.6, 1e-6) && approx(w0.upperArm_L, 0.4, 1e-6),
    `truoc max=${fixed.maxShoulderBefore} sau max=${fixed.maxShoulderAfter} w0=${JSON.stringify(w0)}`);
  // 807: clavicle IK that.
  const target = [-0.45, 1.45, 0.05];
  const ik = solveClavicleIK(pose, 'L', target, { profile: HUMAN, polePos: [-0.3, 1.5, -0.3] });
  check('807 clavicle IK: toi target < 1 mm', ik.reachable === true && ik.errorM < 0.001,
    `reachable=${ik.reachable}, error=${ik.errorM} m, chainErr=${ik.chainErrorM} m`);
  const far = solveClavicleIK(pose, 'L', [0, 2.5, 0], { profile: HUMAN });
  check('807 clavicle IK: target xa -> reachable=false', far.reachable === false && far.solved.clamped === true,
    `reachable=${far.reachable}, clamped=${far.solved.clamped}`);
}

// ============================================================ C: palm/iris (889/1037) ====
{
  const ext = extendHumanProfile(getHumanProfile());
  const palmProfile = addPalmBones(ext);
  check('889 palm: +2 xuong palm_L/R', palmBones(palmProfile).length === 2
    && palmProfile.bones.length === ext.bones.length + 2,
    `palm=[${palmBones(palmProfile)}], bones ${ext.bones.length} -> ${palmProfile.bones.length}`);
  // Vi tri the gioi dot goc ngon GIU NGUYEN sau khi doi parent sang palm.
  const poseBefore = restPoseOf(ext);
  const poseAfter = restPoseOf(palmProfile);
  const wBefore = fkPoseWorld(ext, poseBefore);
  const wAfter = fkPoseWorld(palmProfile, poseAfter);
  let maxShift = 0;
  for (const n of ['indexProximal_L', 'middleProximal_R', 'thumbBase_L', 'pinkyProximal_R']) {
    maxShift = Math.max(maxShift, maxAbsDiff(wBefore.get(n).pos, wAfter.get(n).pos));
  }
  check('889 palm: dot goc ngon giu nguyen vi tri the gioi', maxShift < 1e-9,
    `maxShift=${maxShift} m`);
  const pc = palmControl(poseAfter, 'L', [10, 0, 5]);
  check('889 palmControl: xoay palm_L [10,0,5]', pc.palm_L.rotDeg[0] === 10 && pc.palm_L.rotDeg[2] === 5,
    `rotDeg=[${pc.palm_L.rotDeg}]`);
  // 1037: iris.
  const irisProfile = addIrisBones(ext);
  const irisNames = irisProfile.bones.filter((b) => /^iris_[LR]$/.test(b.name)).map((b) => b.name);
  check('1037 iris: +2 xuong iris_L/R (con eye)', irisNames.length === 2
    && irisProfile.bones.find((b) => b.name === 'iris_L').parent === 'eye_L',
    `iris=[${irisNames}]`);
  const poseI = restPoseOf(irisProfile);
  const ic0 = irisControl(poseI, 'L', { dilation01: 0 });
  const ic1 = irisControl(poseI, 'L', { dilation01: 1 });
  const icH = irisControl(poseI, 'L', { dilation01: 0.5, irisScale: 1.2 });
  check('1037 iris: dong tu 2 -> 8 mm theo dilation', ic0.pupilDiameterMm === 2 && ic1.pupilDiameterMm === 8
    && icH.pupilDiameterMm === 5 && icH.pose.iris_L.scale[0] === 1.2,
    `0->${ic0.pupilDiameterMm}mm, 1->${ic1.pupilDiameterMm}mm, 0.5->${icH.pupilDiameterMm}mm scale=${icH.pose.iris_L.scale[0]}`);
  const m = measureIris(icH.pose, 'L');
  check('1037 measureIris: doc lai 5 mm + scale 1.2', m.pupilDiameterMm === 5 && m.irisScale === 1.2 && m.hasIrisBone === true,
    `pupil=${m.pupilDiameterMm}mm, scale=${m.irisScale}`);
}

// ============================================================ C: phoneme/viseme (1063/1064) ====
{
  const facial = extendHumanProfile(getHumanProfile());
  const ph = textToPhonemes('ma');
  check('1063 textToPhonemes: "ma" -> M + AA', ph.length === 2 && ph[0].phoneme === 'M' && ph[1].phoneme === 'AA'
    && ph[0].viseme === 'M' && ph[1].viseme === 'A',
    `phonemes=[${ph.map((p) => p.phoneme)}], visemes=[${ph.map((p) => p.viseme)}]`);
  const pv = phonemeVisemeWeights('AA');
  check('1063 phonemeVisemeWeights: AA -> viseme A, jawOpen 0.8', pv.viseme === 'A' && pv.weights.jawOpen === 0.8,
    `viseme=${pv.viseme}, jawOpen=${pv.weights.jawOpen}`);
  const built = buildPhonemeClip('ma', facial, { framesPerPhoneme: 4 });
  const jawTrack = built.clip.tracks.jaw.rotationsDeg.map((r) => r[0]);
  const jawPeak = Math.min(...jawTrack); // am: -35*w
  const maxStep = Math.max(...jawTrack.slice(1).map((v, i) => Math.abs(v - jawTrack[i])));
  const v1063 = validateClip(built.clip, facial);
  check('1063 buildPhonemeClip: duration + jaw peak -28° + muot + validate', built.phonemes.length === 2
    && approx(built.clip.duration, 9 / 30, 1e-9) && approx(jawPeak, -28, 0.6)
    && maxStep <= 22 && v1063.ok === true,
    `dur=${built.clip.duration}s, jawPeak=${jawPeak}°, maxStep=${maxStep.toFixed(1)}°, validate ok=${v1063.ok} flags=${v1063.flags.length}`);
  // Frame ranh gioi M/A phai la tron (khong phai 0 hoac -28 cung).
  const boundaryJaw = jawTrack[4];
  check('1063 coarticulation: frame ranh gioi la tron (-14°)', approx(boundaryJaw, -14, 1.5),
    `jaw[4]=${boundaryJaw}° (M=0°, A=-28°)`);
  const vis = buildVisemeAnimationClip(['A', 'O', 'M'], facial, { framesPerViseme: 4 });
  const jawV = vis.clip.tracks.jaw.rotationsDeg.map((r) => r[0]);
  const oCenter = jawV[5];
  const v1064 = validateClip(vis.clip, facial);
  check('1064 buildVisemeAnimationClip: O tam -21° + validate', vis.sequence.join(',') === 'A,O,M'
    && approx(vis.clip.duration, 12 / 30, 1e-9) && approx(oCenter, -21, 1.5) && v1064.ok === true,
    `dur=${vis.clip.duration}s, jaw[5]=${oCenter}° (O=-21°), validate ok=${v1064.ok}`);
}

// ============================================================ C: controller (1154/1155) ====
{
  const ctrl = createControllerShape('circle', { kind: 'local', bone: 'hips', position: [0.8, 0, -0.9] });
  const limited = setControllerLimits(ctrl, { position: { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] } });
  const applied = applyControllerLimits(limited);
  check('1154 controller limits: clamp [0.8,0,-0.9] -> [0.5,0,-0.5]', applied.controller.position[0] === 0.5
    && applied.controller.position[2] === -0.5 && applied.changedCount === 2
    && applied.clamped.position[0] === true && applied.clamped.position[1] === false,
    `pos=[${applied.controller.position}], changed=${applied.changedCount}`);
  const inRange = applyControllerLimits(setControllerLimits(
    createControllerShape('circle', { kind: 'local', bone: 'hips', position: [0.2, 0, 0] }),
    { position: { min: [-0.5, -0.5, -0.5], max: [0.5, 0.5, 0.5] } }));
  check('1154 controller limits: trong gioi han thi khong doi', inRange.changedCount === 0 && inRange.controller.position[0] === 0.2,
    `changed=${inRange.changedCount}`);
  const c2 = createControllerShape('circle', { kind: 'local', bone: 'hips', position: [0, 0, 0] });
  const keys = [
    { t: 0, position: [0, 0, 0], rotationDeg: [0, 0, 0] },
    { t: 1, position: [1, 0, 0], rotationDeg: [0, 90, 0] },
  ];
  const mid = animateController(c2, keys, 0.5);
  check('1155 animateController: t=0.5 -> pos 0.5 + rot 45°', approx(mid.position[0], 0.5, 1e-9) && approx(mid.rotationDeg[1], 45, 1e-9),
    `pos=[${mid.position}], rot=[${mid.rotationDeg}]`);
  const cc = buildControllerClip(c2, keys, {});
  const v1155 = validateClip(cc.clip, HUMAN);
  check('1155 buildControllerClip: duration 1s + track hips + validate', cc.duration === 1
    && cc.clip.tracks.hips.times.length === 31 && v1155.ok === true,
    `dur=${cc.duration}s, frames=${cc.clip.tracks.hips.times.length}, validate ok=${v1155.ok}`);
}

// ============================================================ D: creature run/fly (1658/1680) ====
{
  const quad = buildCreatureProfile('quadruped');
  const run = buildCreatureRunClip(quad);
  const vRun = validateClip(run.clip, quad);
  const gallop = buildCreatureGallopClip(quad);
  const spineRun = Math.max(...run.clip.tracks.spine.rotationsDeg.map((r) => Math.abs(r[0])));
  const spineGallop = Math.max(...gallop.tracks.spine.rotationsDeg.map((r) => Math.abs(r[0])));
  const fl = run.clip.tracks.frontUpperLeg_L.rotationsDeg.map((r) => r[0]);
  const br = run.clip.tracks.hindUpperLeg_R.rotationsDeg.map((r) => r[0]);
  const fr = run.clip.tracks.frontUpperLeg_R.rotationsDeg.map((r) => r[0]);
  const diagDiff = Math.max(...fl.map((v, i) => Math.abs(v - br[i])));
  const oppDiff = Math.max(...fl.map((v, i) => Math.abs(v - fr[i])));
  check('1658 Run rieng: validate + cheo dong pha + spine 4° < Gallop 10°', vRun.ok === true
    && approx(run.clip.duration, 0.7, 1e-9) && diagDiff < 0.01 && oppDiff > 10
    && approx(spineRun, 4, 0.1) && approx(spineGallop, 10, 0.1),
    `dur=${run.clip.duration}s, FL-BR diff=${diagDiff.toFixed(3)}°, FL-FR diff=${oppDiff.toFixed(1)}°, spine run=${spineRun}° gallop=${spineGallop}°`);
  const dragon = buildCreatureProfile('dragon');
  const fly = buildFlyClip(dragon);
  const vFly = validateClip(fly.clip, dragon);
  const hipsZ = fly.clip.tracks.hips.positions;
  const fwd = hipsZ[hipsZ.length - 1][2] - hipsZ[0][2];
  const alt = Math.max(...hipsZ.map((p) => p[1])) - (dragon.bones.find((b) => b.name === 'hips').pos[1]);
  check('1680 Fly rieng: tien 3.0 m + cao +0.6 m + validate', vFly.ok === true
    && approx(fwd, 3.0, 0.01) && approx(alt, 0.68, 0.05) && fly.flapCycles === 3,
    `fwd=${fwd.toFixed(2)} m, alt max=${alt.toFixed(2)} m, flap=${fly.flapCycles} vong`);
}

// ============================================================ D: spline/grab (1686/1697) ====
{
  const tent = buildCreatureProfile('tentacle');
  const chainA = [1, 2, 3, 4, 5, 6].map((i) => `tentacle_A_${i}`);
  const rest = restPoseOf(tent);
  const rootW = fkPoseWorld(tent, rest).get('tentacle_A_1').pos;
  const curve = [rootW, [-0.35, 0.4, 0.35], [-0.65, 0.45, 0.65], [-0.9, 0.6, 0.95]];
  const applied = applySplineIkToPose(tent, rest, chainA, curve);
  check('1686 spline IK ap pose: error < 2 mm', applied.maxErrorM < 0.002,
    `maxError=${applied.maxErrorM} m, points=${applied.points.length}`);
  const keys = [
    { t: 0, points: [rootW, [-0.35, 0.4, 0.35], [-0.65, 0.45, 0.65], [-0.9, 0.6, 0.95]] },
    { t: 1.0, points: [rootW, [-0.2, 0.4, 0.35], [-0.45, 0.35, 0.7], [-0.6, 0.5, 1.0]] },
  ];
  const deform = buildCurveDeformClip(tent, chainA, keys, {});
  const vDeform = validateClip(deform.clip, tent);
  check('1686 curve deform clip: 31 frame + error < 5 mm + validate', deform.frames === 31
    && deform.maxErrorM < 0.005 && vDeform.ok === true,
    `frames=${deform.frames}, maxError=${deform.maxErrorM} m, validate ok=${vDeform.ok}`);
  const grab = buildTentacleGrabClip(tent, { target: [0.55, 0.35, 0.65] });
  const vGrab = validateClip(grab.clip, tent);
  const restTip = chainRestPoints(tent, chainA)[chainA.length];
  const restDist = Math.hypot(restTip[0] - 0.55, restTip[1] - 0.35, restTip[2] - 0.65);
  check('1697 Tentacle Grab: toi dich + giu + validate', grab.grabReached === true
    && grab.tipDistanceAtGrabM < 0.12 && grab.tipDistanceAtGrabM < restDist / 5 && vGrab.ok === true,
    `tipDist=${grab.tipDistanceAtGrabM} m (nghi ${restDist.toFixed(2)} m), reached=${grab.grabReached}`);
}

// ============================================================ D: robot controller/suspension/run (1714/1718/1720) ====
{
  const robot = cloneRobot();
  function cloneRobot() { return JSON.parse(JSON.stringify(ROBOT_PROFILE)); }
  const rc = createRobotController(robot);
  const clampJoint = rc.setJoint('lowerArm_L', 200);
  check('1714 robot controller: clamp khop 200° -> 145°', clampJoint.appliedDeg === 145 && clampJoint.clamped === true,
    `requested=200°, applied=${clampJoint.appliedDeg}°`);
  const gear = rc.setJoint('gear_L', 90);
  const piston = rc.getJoint('piston_L');
  check('1714 gear->piston: gear 90° -> piston 0.05 m', gear.appliedDeg === 90 && approx(piston.offsetM, 0.05, 1e-9),
    `piston offset=${piston.offsetM} m`);
  const mode = rc.setMode('walk');
  check('1714 robot mode walk: chan ±20°', mode.applied.upperLeg_L === -20 && mode.applied.upperLeg_R === 20,
    `upperLeg_L=${mode.applied.upperLeg_L}°, upperLeg_R=${mode.applied.upperLeg_R}°`);
  const pose = restPoseOf(robot);
  const posed = rc.applyToPose(pose);
  check('1714 applyToPose: ghi goc vao pose (truc z cua upperLeg_L)', posed.upperLeg_L.rotDeg[2] === -20,
    `upperLeg_L rz=${posed.upperLeg_L.rotDeg[2]}°`);
  // 1718: suspension — clip hips ha 0.04 m trong 4.0 s (cham hon tan so
  // rieng lo xo ~1.2 Hz de tuong quan khong bi pha lag keo xuong).
  const hipY0 = robot.bones.find((b) => b.name === 'hips').pos[1];
  const dur = 4.0; const fps = 30;
  const times = [];
  for (let i = 0; i <= 120; i++) times.push(i / fps);
  const dipClip = {
    name: 'Dip', duration: dur, fps,
    tracks: {
      hips: {
        times,
        rotationsDeg: times.map(() => [0, 0, 0]),
        positions: times.map((t) => [0, hipY0 - 0.04 * ((1 - Math.cos((Math.PI * 2 * t) / dur)) / 2), 0]),
      },
    },
  };
  const susp = simulateSuspension(dipClip, robot, {});
  check('1718 suspension: nen > 10 mm + tuong quan r > 0.9', susp.report.maxCompressionMm > 10
    && susp.report.correlation > 0.9 && susp.report.bones.length === 2,
    `maxComp=${susp.report.maxCompressionMm} mm, r=${susp.report.correlation}, bones=${susp.report.bones}`);
  // 1720: robot run.
  const run = buildRobotRunClip(robot);
  const vRun = validateClip(run.clip, robot);
  const hipsY = run.clip.tracks.hips.positions.map((p) => p[1]);
  const lift = Math.max(...hipsY) - hipY0;
  const cycles = countSwingCycles(run.clip.tracks.upperLeg_L);
  const gearEnd = run.clip.tracks.gear_L.rotationsDeg[run.clip.tracks.gear_L.rotationsDeg.length - 1][2];
  const walk = buildCreatureWalkClip(robot);
  check('1720 Robot Run rieng: validate + flight 0.06 m + cadence 1.25 Hz > Walk 0.71 Hz', vRun.ok === true
    && approx(lift, 0.06, 0.005) && cycles === 1 && run.cadenceHz === 1.25 && walk.duration === 1.4
    && approx(gearEnd, 720, 0.01),
    `lift=${lift.toFixed(3)} m, cycles=${cycles}, cadence=${run.cadenceHz} Hz, gear cuoi=${gearEnd}°`);
}

// ============================================================ D: weapon follow + object follow (1775/1793) ====
{
  const ft = buildWeaponFollowThroughClip(HUMAN, {});
  const vFt = validateClip(ft.clip, HUMAN);
  check('1775 FollowThrough rieng: overshoot 25° + decay 0.28 + ve nghi + validate', vFt.ok === true
    && ft.overshootDeg > 15 && ft.decayRatio < 0.8 && ft.endsAtRestDeg < 0.5,
    `overshoot=${ft.overshootDeg}°, decay=${ft.decayRatio}, endsAtRest=${ft.endsAtRestDeg}°, validate ok=${vFt.ok}`);
  // 1793: leader buoc 0 -> 1 m, day 0.5 m.
  const times = [];
  const leader = [];
  for (let i = 0; i < 90; i++) {
    times.push(i / 30);
    const u = i < 30 ? 0 : i < 40 ? (i - 30) / 10 : 1;
    leader.push([u, 0, 0]);
  }
  const fol = solveObjectFollow(leader, times, { stiffness: 25, damping: 8, ropeLengthM: 0.5 });
  check('1793 object follow: lag >= 1 frame + day <= 0.5 m + settle <= 1 cm', fol.lagFrames >= 1
    && fol.maxDistanceM <= 0.5 + 1e-9 && fol.settledErrorM <= 0.01,
    `lag=${fol.lagFrames} frame, maxDist=${fol.maxDistanceM} m, settled=${fol.settledErrorM} m`);
}

// ============================================================ D: tail/hair/cloth collision (1695/1806/1824) ====
{
  const quad = buildCreatureProfile('quadruped');
  const gallop = buildCreatureGallopClip(quad);
  const desc = tailChainDescriptor(quad);
  const sphere = { center: [0, 0.92, -1.2], radiusM: 0.2 };
  const tailRes = applyChainCollision(gallop, quad, [desc], { spheres: [sphere] }, {});
  check('1695 Tail Collision: truoc 0.04+ m -> sau < 1 mm', tailRes.beforeM > 0.02 && tailRes.afterM < 0.001,
    `truoc=${tailRes.beforeM} m, sau=${tailRes.afterM} m, frames sua=${tailRes.correctedFrames}/${tailRes.totalFrames}`);
  // 1806: hair — clip toc gap 60°, sphere dat dung vi tri toc.
  const human = getHumanProfile();
  const hairRig = buildHairRig(human, 'long', {});
  const hDesc = hairChainDescriptors(hairRig)[0];
  const hairTimes = [];
  for (let i = 0; i <= 30; i++) hairTimes.push(i / 30);
  const hairClip = { name: 'HairBend', duration: 1.0, fps: 30, tracks: {} };
  hDesc.bones.forEach((n, i) => {
    hairClip.tracks[n] = { times: hairTimes, rotationsDeg: hairTimes.map(() => [i === 0 ? 60 : 0, 0, 0]) };
  });
  hairClip.tracks.hips = { times: hairTimes, rotationsDeg: hairTimes.map(() => [0, 0, 0]), positions: hairTimes.map(() => [0, 0.92, 0]) };
  const extH = extendedProfileWithChains(human, [hDesc]);
  const poseH = poseFromClipFrameLocal(hairClip, 0);
  const wH = fkPoseWorld(extH, poseH);
  const hairTarget = wH.get('hair_1_4').pos;
  const hairRes = applyChainCollision(hairClip, human, [hDesc], { spheres: [{ center: hairTarget, radiusM: 0.1 }] }, {});
  check('1806 Hair Collision: truoc ~0.1 m -> sau < 1 mm', hairRes.beforeM > 0.05 && hairRes.afterM < 0.001,
    `truoc=${hairRes.beforeM} m, sau=${hairRes.afterM} m`);
  // 1824: cloth — robe qua secondary, tip cham san.
  const clothRig = buildClothRig('robe', {});
  const cDescs = clothChainDescriptors(clothRig, { attachBone: 'hips' });
  const walk = buildWalkClip(HUMAN);
  const sec = simulateSecondaryMotion(walk, HUMAN, { chains: { cloth: cDescs.map((d) => d.bones) } });
  const clothBefore = measureChainPenetration(sec.clip, HUMAN, cDescs, { floorY: 0 });
  const clothRes = applyChainCollision(sec.clip, HUMAN, cDescs, { floorY: 0 }, {});
  check('1824 Cloth Collision: tip duoi san -> sau >= -1 mm', clothBefore.maxPenetrationM > 0.02 && clothRes.afterM < 0.001,
    `truoc=${clothBefore.maxPenetrationM} m, sau=${clothRes.afterM} m`);
  function poseFromClipFrameLocal(clip, fi) {
    const pose = {};
    for (const [name, tr] of Object.entries(clip.tracks)) {
      pose[name] = { rotDeg: [...tr.rotationsDeg[fi]] };
      if (tr.positions) pose[name].pos = [...tr.positions[fi]];
    }
    return pose;
  }
}

// ============================================================ D: hair IK / weight / deform (1799/1808/1809/1825) ====
{
  const human = getHumanProfile();
  const hairRig = buildHairRig(human, 'long', {});
  const rootW = [0, 1.615, -0.05];
  const dir = [0, -0.5145, 0.8575];
  const target = [rootW[0] + dir[0] * 0.36, rootW[1] + dir[1] * 0.36, rootW[2] + dir[2] * 0.36];
  const ik = solveHairIK(hairRig, 'strand_1', target, { profile: human });
  check('1799 Hair IK: toi target < 1 mm', ik.reached === true && ik.tipDistanceM < 0.001,
    `reached=${ik.reached}, tipDist=${ik.tipDistanceM} m, iters=${ik.iterations}`);
  const far = solveHairIK(hairRig, 'strand_1', [0, 3.0, 0], { profile: human });
  check('1799 Hair IK: target xa -> reached=false', far.reached === false && far.tipDistanceM > 0.5,
    `reached=${far.reached}, tipDist=${far.tipDistanceM} m`);
  // 1808: weight that tren mesh ong.
  const mesh = generateHairStrandMesh(hairRig, 'strand_1', {});
  const painted = paintHairWeights(mesh, hairRig, 'strand_1', {});
  let worstSum = 0;
  let maxInf = 0;
  for (const w of Object.values(painted.data.weights)) {
    worstSum = Math.max(worstSum, Math.abs(Object.values(w).reduce((s, v) => s + v, 0) - 1));
    maxInf = Math.max(maxInf, Object.keys(w).length);
  }
  const ring0Bone = Object.entries(painted.data.weights['0']).sort((a, b) => b[1] - a[1])[0][0];
  const lastVi = String(mesh.positions.length - 1);
  const tipBone = Object.entries(painted.data.weights[lastVi]).sort((a, b) => b[1] - a[1])[0][0];
  check('1808 Hair Weight: tong=1 + goc hair_1_1 + ngon hair_1_6 + <=4 anh huong', painted.weightedVertices === 42
    && worstSum < 1e-5 && maxInf <= 4 && ring0Bone === 'hair_1_1' && tipBone === 'hair_1_6',
    `verts=${painted.weightedVertices}/42, sumErr=${worstSum.toExponential(1)}, maxInf=${maxInf}, goc=${ring0Bone}, ngon=${tipBone}`);
  // 1809: LBS bien dang that.
  const skinned = skinnedHairMesh(hairRig, 'strand_1', { hair_1_1: { rotDeg: [45, 0, 0] } }, { profile: human });
  // Dinh vong 0 weight 1.0 tren hair_1_1 phai di chuyen cung (rigid).
  const v0 = mesh.positions[0];
  const rest = [0, 1.615, -0.05];
  const c45 = Math.cos(45 * Math.PI / 180); const s45 = Math.sin(45 * Math.PI / 180);
  const rel = [v0[0] - rest[0], v0[1] - rest[1], v0[2] - rest[2]];
  const expected = [rest[0] + rel[0], rest[1] + rel[1] * c45 - rel[2] * s45, rest[2] + rel[1] * s45 + rel[2] * c45];
  const rigidErr = Math.max(...skinned.deformed[0].map((v, i) => Math.abs(v - expected[i])));
  check('1809 Hair Deform LBS: dinh weight 1.0 di cung + dich tip > 5 cm', rigidErr < 1e-5 && skinned.maxDisplacementM > 0.05,
    `rigidErr=${rigidErr.toExponential(1)} m, maxDisp=${skinned.maxDisplacementM} m`);
  // 1825: cloth weight (robe: 6 xuong -> 7 hang x 3 cot = 21 dinh).
  const clothRig = buildClothRig('robe', {});
  const cmesh = generateClothMesh(clothRig, 'robe_1', {});
  const cpainted = paintClothWeights(cmesh, clothRig, 'robe_1', { maxDistM: 0.15 });
  let cWorstSum = 0;
  for (const w of Object.values(cpainted.data.weights)) {
    cWorstSum = Math.max(cWorstSum, Math.abs(Object.values(w).reduce((s, v) => s + v, 0) - 1));
  }
  const cRootBone = Object.entries(cpainted.data.weights['0']).sort((a, b) => b[1] - a[1])[0][0];
  check('1825 Cloth Weight: 21/21 dinh + tong=1 + goc cloth_robe_1_1', cpainted.weightedVertices === 21
    && cWorstSum < 1e-5 && cRootBone === 'cloth_robe_1_1',
    `verts=${cpainted.weightedVertices}/21, sumErr=${cWorstSum.toExponential(1)}, goc=${cRootBone}`);
}

// ============================================================ D: spring gravity + jiggle (1830/1840) ====
{
  const g = simulateSpring1DWithGravity({ target: 0, stiffness: 25, damping: 3, gravity: 9.81, steps: 300 });
  check('1830 spring gravity: can bang target - g/k = -0.3924 m', g.settled === true
    && approx(g.equilibriumM, -0.3924, 1e-4) && Math.abs(g.finalErrorM) < 0.01,
    `eq=${g.equilibriumM} m, finalErr=${g.finalErrorM} m`);
  const s0 = springStepGravity({ x: 0, v: 0 }, 0, 25, 3, 1 / 60, 9.81);
  check('1830 springStepGravity: buoc dau roi -g*dt^2', s0.x < 0 && approx(s0.x, -9.81 / 3600, 1e-6),
    `x1=${s0.x.toExponential(3)} m`);
  const quad = buildCreatureProfile('quadruped');
  const walk = buildCreatureWalkClip(quad);
  const sag = applySecondaryGravity(walk, quad, { stiffness: 25, segmentLengthM: 0.28 });
  const sag2 = applySecondaryGravity(walk, quad, { stiffness: 50, segmentLengthM: 0.28 });
  const sag0 = applySecondaryGravity(walk, quad, { gravity: 0, stiffness: 25, segmentLengthM: 0.28 });
  check('1830 secondary gravity: tip > goc + k x2 -> sag /2 + g=0 -> 0', sag.report.tipSagDeg > sag.report.rootSagDeg
    && approx(sag2.report.tipSagDeg, sag.report.tipSagDeg / 2, 0.5) && sag0.report.maxSagDeg === 0,
    `tip=${sag.report.tipSagDeg}° goc=${sag.report.rootSagDeg}° k50 tip=${sag2.report.tipSagDeg}° g0 max=${sag0.report.maxSagDeg}°`);
  // 1840: jiggle kep.
  let bestT = 0; let bestPen = 0;
  for (let i = 0; i <= 50; i++) {
    const t = i * 0.01;
    const r = jiggleOffsetClamped(t, [0, 1, 0], { spheres: [{ center: [0, 1.12, 0], radiusM: 0.08 }] }, { direction: [0, 1, 0], strengthM: 0.2 });
    if (r.penetrationBeforeM > bestPen) { bestPen = r.penetrationBeforeM; bestT = t; }
  }
  const clamped = jiggleOffsetClamped(bestT, [0, 1, 0], { spheres: [{ center: [0, 1.12, 0], radiusM: 0.08 }] }, { direction: [0, 1, 0], strengthM: 0.2 });
  check('1840 jiggleOffsetClamped: xam nhap truoc > 1 cm -> sau = 0', bestPen > 0.01
    && clamped.clamped === true && clamped.penetrationAfterM === 0,
    `t=${bestT}, truoc=${clamped.penetrationBeforeM} m, sau=${clamped.penetrationAfterM} m`);
  const walkH = buildWalkClip(HUMAN);
  const handRest = fkPoseWorld(HUMAN, restPoseOf(HUMAN)).get('hand_L').pos;
  const jig = applyJiggleCollision(walkH, HUMAN, 'lowerArm_L', {
    colliders: { spheres: [{ center: handRest, radiusM: 0.06 }] }, strengthDeg: 10,
  });
  check('1840 applyJiggleCollision: tay trong cau 0.06 m -> sau < 1 mm', jig.penetrationAfterJiggleM > 0.02
    && jig.penetrationAfterM < 0.001 && jig.correctedFrames > 0,
    `sau jiggle=${jig.penetrationAfterJiggleM} m, sau kep=${jig.penetrationAfterM} m, frames=${jig.correctedFrames}`);
  const noCol = applyJiggleCollision(walkH, HUMAN, 'lowerArm_L', { colliders: {}, strengthDeg: 10 });
  const dev = Math.max(...Object.values(noCol.clip.tracks.lowerArm_L.rotationsDeg).map((r, i) =>
    Math.abs(r[0] - walkH.tracks.lowerArm_L.rotationsDeg[i][0])));
  check('1840 jiggle khong va cham: clip chi them jiggle, khong kep', noCol.penetrationAfterM === 0 && dev > 0,
    `jiggle dev max=${dev.toFixed(2)}°`);
}

// ============================================================ G: helper thuan (67) ====
{
  // 1923
  const mats = buildMaterialPreviewData([
    { name: 'body', material: { color: 0xff0000, roughness: 0.5, metalness: 0.2 } },
    { name: 'armor', color: '#336699', roughness: 0.9, metalness: 0.8 },
  ]);
  check('1923 material preview: hex + sphere gradient', mats[0].hex === '#ff0000'
    && mats[0].sphereCss.startsWith('radial-gradient(circle at 35% 30%')
    && mats[0].sphereCss.includes('#ff0000') && mats[1].hex === '#336699'
    && mats[0].roughness === 0.5 && mats[1].metalness === 0.8,
    `body=${mats[0].hex}, armor=${mats[1].hex}`);
  // 1926
  const meshA = { material: { transparent: false, opacity: 1, depthWrite: true } };
  const meshB = { material: [{ transparent: false, opacity: 1, depthWrite: true }] };
  const skel = { visible: true };
  const xOn = applyXRayMeshMode({ meshes: [meshA, meshB], skeletonHelper: skel }, true);
  check('1926 x-ray mesh bat: opacity 0.25 + an skeleton', xOn.materialsChanged === 2
    && meshA.material.opacity === 0.25 && meshA.material.transparent === true
    && meshA.material.depthWrite === false && skel.visible === false && xOn.skeletonHidden === true,
    `materials=${xOn.materialsChanged}, opacity=${meshA.material.opacity}, skel visible=${skel.visible}`);
  const xOff = applyXRayMeshMode({ meshes: [meshA, meshB], skeletonHelper: skel }, false);
  check('1926 x-ray mesh tat: khoi phuc trang thai cu', xOff.materialsChanged === 2
    && meshA.material.opacity === 1 && meshA.material.transparent === false
    && meshA.material.depthWrite === true && skel.visible === true,
    `opacity=${meshA.material.opacity}, skel visible=${skel.visible}`);
  // 1927
  check('1927 heatColor: 0 xanh / 0.5 vang / 1 do', heatColor(0) === '#22c55e'
    && heatColor(0.5) === '#eab308' && heatColor(1) === '#ef4444',
    `0=${heatColor(0)}, 0.5=${heatColor(0.5)}, 1=${heatColor(1)}`);
  const heatClip = {
    name: 'Test', duration: 0.1, fps: 30,
    tracks: {
      upperArm_L: { times: [0, 0.033, 0.066], rotationsDeg: [[0, 0, 0], [0, 0, 45], [0, 0, 90]] },
      spine: { times: [0, 0.033, 0.066], rotationsDeg: [[0, 0, 0], [0, 0, 0], [0, 0, 0]] },
    },
  };
  const heat = buildDeformationHeatmap(heatClip, HUMAN);
  check('1927 heatmap: 90° -> heat 1 do, 0° -> heat 0 xanh', heat.worstBone === 'upperArm_L'
    && heat.maxDeg === 90 && heat.maxHeat === 1
    && heat.bones[0].color === '#ef4444' && heat.bones[1].heat === 0 && heat.bones[1].color === '#22c55e',
    `worst=${heat.worstBone} ${heat.maxDeg}°, heat=${heat.maxHeat}, spine heat=${heat.bones[1].heat}`);
  // 1930
  const restOv = buildFkDebugOverlay(restPoseOf(HUMAN), HUMAN);
  check('1930 FK debug: pose nghi 0 xuong vuot hinge', restOv.bones.length === 21 && restOv.outOfRangeCount === 0,
    `bones=${restOv.bones.length}, vuot=${restOv.outOfRangeCount}`);
  const badPose = restPoseOf(HUMAN);
  badPose.lowerArm_L.rotDeg = [0, 0, 200];
  const badOv = buildFkDebugOverlay(badPose, HUMAN);
  check('1930 FK debug: khuyu 200° > 145° -> VUOT', badOv.outOfRangeCount === 1
    && badOv.outOfRange[0] === 'lowerArm_L'
    && badOv.bones.find((b) => b.name === 'lowerArm_L').hinge.within === false,
    `vuot=[${badOv.outOfRange}], goc=${badOv.bones.find((b) => b.name === 'lowerArm_L').hinge.angle}°`);
  // 1934
  const specs = jointSphereSpecs([
    { name: 'a_L', pos: [0, 1, 0], lengthM: 0.3 },
    { name: 'b', pos: [0, 1, 0], lengthM: 0.05 },
    { name: 'c_R', pos: [0, 1, 0], lengthM: 0.01 },
  ]);
  check('1934 joint spheres: r kep [0.015, 0.05] + mau theo phia', specs[0].radiusM === 0.05
    && specs[1].radiusM === 0.0175 && specs[2].radiusM === 0.015
    && specs[0].color === '#3b82f6' && specs[2].color === '#f97316',
    `r=[${specs.map((s) => s.radiusM)}], mau=[${specs.map((s) => s.color)}]`);
  // 1936
  const scene = buildSceneOutliner({ meshes: ['m1', 'm2'], lights: ['sun'], cameras: [], bones: ['hips'] });
  check('1936 scene outliner: 4 node, section rong bi bo', scene.total === 4 && scene.sections.length === 3
    && scene.sections[0].title === 'Meshes' && scene.sections[0].count === 2,
    `total=${scene.total}, sections=${scene.sections.map((s) => s.title).join(',')}`);
  // 1937
  const charOut = buildCharacterOutliner(HUMAN, [{ name: 'Walk' }, 'Run'], ['skin', 'armor']);
  const armL = charOut.parts.find((p) => p.part === 'Arm L');
  check('1937 character outliner: Arm L gom tay + clip + material', charOut.boneCount === 21
    && armL && armL.bones.includes('upperArm_L') && armL.bones.includes('hand_L')
    && charOut.clips.join(',') === 'Walk,Run' && charOut.materials.length === 2,
    `Arm L=[${armL?.bones.join(',')}], clips=[${charOut.clips}], materials=${charOut.materials.length}`);
  // 1940
  const rigTree = buildRigControlsTree({ ikTargets: ['hand_L'], poles: ['pole_arm_L'], controllers: ['hips_ctrl', 'chest_ctrl'] });
  check('1940 rig controls tree: 4 node / 3 nhom', rigTree.total === 4 && rigTree.children.length === 3
    && rigTree.children[2].count === 2,
    `total=${rigTree.total}, controllers=${rigTree.children[2].count}`);
  // 1941
  const ikfk = buildIkFkTree(HUMAN, { arm_L: 0.2 });
  const armChain = ikfk.find((c) => c.id === 'arm_L');
  check('1941 IK/FK tree: 4 chuoi + blend 0.2 -> FK', ikfk.length === 4
    && armChain.bones.join(',') === 'shoulder_L,upperArm_L,lowerArm_L,hand_L'
    && armChain.mode === 'FK' && armChain.blend === 0.2
    && ikfk.find((c) => c.id === 'leg_L').mode === 'IK',
    `chains=${ikfk.map((c) => `${c.id}:${c.mode}`).join(', ')}`);
  // 1947
  const walk = buildWalkClip(HUMAN);
  const trackTree = buildTrackTree(walk);
  const legTrack = trackTree.bones.find((b) => b.name === 'upperLeg_L');
  check('1947 track tree: Walk co track tung xuong + range > 0', trackTree.bones.length === Object.keys(walk.tracks).length
    && trackTree.totalKeys > 0 && legTrack && legTrack.keys === walk.tracks.upperLeg_L.times.length && legTrack.rangeDeg[0] > 10,
    `bones=${trackTree.bones.length}, totalKeys=${trackTree.totalKeys}, upperLeg_L keys=${legTrack?.keys} range=${legTrack?.rangeDeg}`);
  // 1966
  const oplog = createOperationLog();
  oplog.log('import', 'nhanvat2.glb');
  oplog.log('clip', 'Walk');
  oplog.log('import', 'boss1.glb');
  check('1966 operation log: log + dem theo loai + clear', oplog.count === 3
    && oplog.countBy('import') === 2 && oplog.countBy('clip') === 1
    && oplog.list()[0].seq === 1 && oplog.list()[2].detail === 'boss1.glb',
    `count=${oplog.count}, import=${oplog.countBy('import')}`);
  oplog.clear();
  check('1966 operation log: clear ve 0', oplog.count === 0 && oplog.list().length === 0,
    `count=${oplog.count}`);
  // 1971
  const dock = createDockState(['a', 'b']);
  dock.dock('a', 'left');
  dock.float('b', 100, 200, 400, 300);
  check('1971 dock state: dock left + float co toa do', dock.get('a').zone === 'left'
    && dock.get('b').zone === 'float' && dock.get('b').x === 100 && dock.get('b').w === 400,
    `a=${dock.get('a').zone}, b=${JSON.stringify(dock.get('b'))}`);
  let dockErr = '';
  try { dock.dock('a', 'top'); } catch (e) { dockErr = e.message; }
  let dockErr2 = '';
  try { dock.dock('nope', 'left'); } catch (e) { dockErr2 = e.message; }
  check('1971 dock state: zone sai / panel sai -> throw', dockErr.includes('zone') && dockErr2.includes('khong co panel'),
    `err1=${dockErr.slice(0, 40)}, err2=${dockErr2.slice(0, 40)}`);
  // 1972
  const r1 = computeResize({ w: 320, h: 480 }, { dx: 50, dy: -20 });
  const r2 = computeResize({ w: 320, h: 480 }, { dx: 2000, dy: -2000 });
  check('1972 resize math: trong gioi han chinh xac, vuot thi kep', r1.w === 370 && r1.h === 460
    && r1.clampedW === false && r2.w === 1200 && r2.h === 150 && r2.clampedW === true && r2.clampedH === true,
    `r1=${r1.w}x${r1.h}, r2=${r2.w}x${r2.h} clamped=${r2.clampedW}/${r2.clampedH}`);
}

// ============================================================ G: panel DOM qua shim (67) ====
function makeFakeDocument() {
  const listeners = {};
  function makeEl(tag) {
    const el = {
      tagName: tag.toUpperCase(), children: [], style: {}, dataset: {},
      className: '', _text: '', _handlers: {}, parentNode: null,
      ownerDocument: doc,
      appendChild(child) { child.parentNode = el; el.children.push(child); return child; },
      setAttribute(k, v) { el[k] = v; },
      addEventListener(type, fn) { (el._handlers[type] ||= []).push(fn); },
      removeEventListener(type, fn) { el._handlers[type] = (el._handlers[type] || []).filter((f) => f !== fn); },
    };
    Object.defineProperty(el, 'textContent', {
      get() { return el._text; },
      set(v) { el._text = String(v ?? ''); if (v === '') el.children.length = 0; },
    });
    return el;
  }
  const doc = {
    createElement: (tag) => makeEl(tag),
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter((f) => f !== fn); },
    _listeners: listeners,
  };
  return doc;
}
function fire(el, type, event = {}) {
  for (const fn of el._handlers[type] || []) fn({ preventDefault() {}, ...event });
}
function findAction(root, action) {
  const q = [root];
  while (q.length) {
    const el = q.shift();
    if (el.dataset && el.dataset.action === action) return el;
    q.push(...el.children);
  }
  return null;
}
function sectionText(root, sectionId) {
  const q = [root];
  while (q.length) {
    const el = q.shift();
    if (el.dataset && el.dataset.section === sectionId) {
      const texts = [];
      const walk = (n) => { if (n._text) texts.push(n._text); for (const c of n.children) walk(c); };
      walk(el);
      return texts.join(' | ');
    }
    q.push(...el.children);
  }
  return '';
}
{
  const doc = makeFakeDocument();
  const root = doc.createElement('div');
  const fakeMeshes = [
    { name: 'body', material: { color: 0xff0000, roughness: 0.5, metalness: 0.2, transparent: false, opacity: 1, depthWrite: true } },
    { name: 'armor', material: { color: '#336699', roughness: 0.9, metalness: 0.8, transparent: false, opacity: 1, depthWrite: true } },
  ];
  const fakeSkel = { visible: true };
  const walkClip = buildWalkClip(HUMAN);
  const ctx = {
    profile: HUMAN,
    meshes: fakeMeshes,
    clips: [walkClip],
    skeletonHelper: fakeSkel,
    controlData: { ikTargets: ['hand_L'], poles: ['pole_arm_L'], controllers: ['hips_ctrl'] },
    pose: restPoseOf(HUMAN),
  };
  const api = registerCDG23Panel(root, ctx);
  check('G panel: dang ky duoc + tra API', root.children.length === 1
    && api.element === root.children[0] && api.version === '2.3-cdg'
    && api.log.count > 0,
    `children=${root.children.length}, log count=${api.log.count}`);
  // 1923: swatch hien hex that.
  check('G panel 1923: material preview hien #ff0000 + body', sectionText(root, 'material-preview').includes('#ff0000')
    && sectionText(root, 'material-preview').includes('body'),
    sectionText(root, 'material-preview').slice(0, 80));
  // 1926: bat/tat x-ray mesh that tren mesh gia.
  const xrayBtn = findAction(root, 'xray-mesh');
  fire(xrayBtn, 'click');
  check('G panel 1926: click bat -> opacity 0.25 + skeleton an', fakeMeshes[0].material.opacity === 0.25
    && fakeSkel.visible === false && xrayBtn.textContent === 'Tắt X-Ray Mesh',
    `opacity=${fakeMeshes[0].material.opacity}, skel=${fakeSkel.visible}`);
  fire(xrayBtn, 'click');
  check('G panel 1926: click tat -> khoi phuc', fakeMeshes[0].material.opacity === 1
    && fakeSkel.visible === true && xrayBtn.textContent === 'Bật X-Ray Mesh',
    `opacity=${fakeMeshes[0].material.opacity}, skel=${fakeSkel.visible}`);
  // 1927: heatmap Walk.
  const heatText = sectionText(root, 'deform-view');
  check('G panel 1927: heatmap hien clip Walk + xuong lech nhat', heatText.includes('Walk')
    && /xương lệch nhiều nhất: \S+ \(\d/.test(heatText),
    heatText.slice(0, 90));
  // 1930: FK debug overlay.
  fire(findAction(root, 'fk-debug'), 'click');
  const fkText = sectionText(root, 'fk-debug');
  check('G panel 1930: FK overlay hien 21 xuong, 0 vuot', fkText.includes('21 xương')
    && fkText.includes('0 xương vượt giới hạn hinge') && fkText.includes('lowerArm_L'),
    fkText.slice(0, 90));
  // 1934: joint spheres (khong THREE -> danh sach spec).
  fire(findAction(root, 'joint-spheres'), 'click');
  const jointText = sectionText(root, 'joint-only');
  check('G panel 1934: joint list hien r + phia', jointText.includes('lowerArm_L — r 0.05 m')
    && jointText.includes('#3b82f6'),
    jointText.slice(0, 90));
  // 1936/1937: outliner.
  const sceneText = sectionText(root, 'scene-outliner');
  check('G panel 1936: scene outliner co Meshes + Bones', sceneText.includes('Meshes (2)')
    && sceneText.includes('Bones (21)'),
    sceneText.slice(0, 90));
  const charText = sectionText(root, 'character-outliner');
  check('G panel 1937: character outliner co Arm L + Clips', charText.includes('Arm L')
    && charText.includes('Clips (1)') && charText.includes('Walk'),
    charText.slice(0, 90));
  // 1940/1941/1947: tree.
  const rigText = sectionText(root, 'rig-controls-tree');
  check('G panel 1940: rig tree co IK Targets + Controllers', rigText.includes('IK Targets (1)')
    && rigText.includes('Controllers (1)') && rigText.includes('hand_L'),
    rigText.slice(0, 90));
  const ikfkText = sectionText(root, 'ikfk-tree');
  check('G panel 1941: IK/FK tree co arm_L IK 50%', ikfkText.includes('arm_L — IK (50%)')
    && ikfkText.includes('leg_L — IK (50%)'),
    ikfkText.slice(0, 90));
  const trackText = sectionText(root, 'track-tree');
  check('G panel 1947: track tree co Walk + key', trackText.includes('Walk')
    && /key/.test(trackText) && trackText.includes('upperLeg_L'),
    trackText.slice(0, 90));
  // 1966: history ghi thao tac + clear.
  const histBefore = api.log.count;
  check('G panel 1966: history ghi thao tac panel', histBefore > 0
    && api.log.countBy('view') > 0 && sectionText(root, 'op-history').includes('[view]'),
    `log count=${histBefore}, view=${api.log.countBy('view')}`);
  fire(findAction(root, 'history-clear'), 'click');
  check('G panel 1966: nut Xoa lich su -> log ve 0', api.log.count === 0,
    `log count=${api.log.count}`);
  // 1971: dock.
  fire(findAction(root, 'dock-left'), 'click');
  check('G panel 1971: dock Trai doi state + dataset', api.dock.get('cdg23').zone === 'left'
    && api.element.dataset.dock === 'left',
    `zone=${api.dock.get('cdg23').zone}`);
  fire(findAction(root, 'dock-float'), 'click');
  check('G panel 1971: dock Noi -> position absolute', api.dock.get('cdg23').zone === 'float'
    && api.element.style.position === 'absolute',
    `zone=${api.dock.get('cdg23').zone}, position=${api.element.style.position}`);
  // 1972: resize bang keo.
  const grip = findAction(root, 'resize-grip');
  fire(grip, 'mousedown', { clientX: 100, clientY: 100 });
  const move = doc._listeners.mousemove && doc._listeners.mousemove[0];
  check('G panel 1972: mousedown dang ky mousemove', typeof move === 'function',
    `mousemove handlers=${(doc._listeners.mousemove || []).length}`);
  if (typeof move === 'function') move({ clientX: 150, clientY: 120 });
  check('G panel 1972: keo +50/+20 -> 370x500', api.element.style.width === '370px'
    && api.element.style.height === '500px' && api.resizeState.w === 370 && api.resizeState.h === 500,
    `style=${api.element.style.width}x${api.element.style.height}`);
  const up = doc._listeners.mouseup && doc._listeners.mouseup[0];
  if (typeof up === 'function') up({});
  check('G panel 1972: mouseup go listener + log resize', (doc._listeners.mousemove || []).length === 0
    && api.log.countBy('view') > 0,
    `mousemove handlers=${(doc._listeners.mousemove || []).length}`);
  // Panel thieu ctx: khong crash, hien ghi chu.
  const doc2 = makeFakeDocument();
  const root2 = doc2.createElement('div');
  let emptyOk = true;
  try { registerCDG23Panel(root2, {}); } catch (e) { emptyOk = false; }
  check('G panel: ctx rong van dang ky duoc (degrade)', emptyOk && root2.children.length === 1
    && sectionText(root2, 'material-preview').includes('Chưa có mesh'),
    `children=${root2.children.length}`);
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
