// tests/test-56-58-d.mjs — RIGA 2.2 (nhom D)
// Node, khong browser, khong three that. Chay: node tests/test-56-58-d.mjs
// Kiem (do duoc, khong chi dem pass):
//   56 do bieu cam: blink aperture %, goc mo ham do, khoang moi m,
//     funnel/roll, chuoi mat, cay rig mat, workspace, weight paint,
//     deformation validation, map landmark mat, retarget weights.
//   57 tay/ngon: detect tay/ngon, chuoi 3 xuong, fingertip IK (residual
//     mm + curl do), IK/FK blend, vu khi 2 tay, dat tay, map/retarget
//     ngon, nail/pad/twist/helper, constraint/collision/weight/skin,
//     chieu cao tay, map landmark tay, lock, cay rig tay.
//   58 clip bieu cam procedural: blink clip (so lan chop, aperture toi
//     thieu), expression clip (peak ham), text lip sync (so viseme, ham
//     toi da), curve, timeline, retarget clip, audio lip sync giu ❌.
//     Ca 3 clip validateClip PASS (module 20).

import {
  blinkAperture, blinkSymmetry, jawOpenAngle, lipSealGap, lipFunnel,
  lipRoll, tongueMeasure, browMeasure, measureExpression,
  scoreExpression, classifyExpression, generateFacialChains,
  buildFacialRigTree, facialWorkspace, lipSyncControlSet,
  facialWeightPaintReport, facialDeformationReport,
  facialRetargetWeights, mapFaceLandmarks,
} from '../js/riga2/56-facial-measure.js';
import {
  detectHand, detectFingers, fingerChain, fingerCurlAngles,
  generateHandControls, autoHandControls, solveFingertipIK,
  fingertipTarget, fingertipEndPos, fingerIkFkBlend, fkFingerControl,
  twoHandedWeaponIK, handPlanting, measureHandContact,
  handContactCorrection, fingerMapping, retargetFingerPose,
  fingerNailControls, fingerPadDeformation, fingerTwistBones,
  fingerHelperBones, fingerConstraintCheck, fingerCollisionProxies,
  fingerWeightPaint, handSkinningValidation, handHeightCorrection,
  mapHandLandmarks, lockHand, unlockHand, buildHandRigTree,
  fkWorldPositions,
} from '../js/riga2/57-hand-finger.js';
import {
  blinkAutomationSchedule, buildBlinkClip, buildExpressionClip,
  textToVisemes, textToLipSyncClip, expressionCurve,
  sampleExpressionCurve, buildFacialTimeline, retargetFacialClip,
  audioLipSyncStatus, listExpressionClips,
} from '../js/riga2/58-facial-expr.js';
import {
  extendHumanProfile, applyFacialWeights, eyeBlink, handPoseMap,
  applyHandPose, FACIAL_EXPRESSIONS,
} from '../js/riga2/32-facial-hand.js';
import { getProfile as getHumanProfile } from '../js/riga2/03-profiles-human.js';
import { validateClip } from '../js/riga2/20-validate-deform.js';

let pass = 0; let fail = 0;
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else fail++;
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

const human = getHumanProfile();
const profile = extendHumanProfile(human);
function basePose() {
  const pose = {};
  for (const b of profile.bones) pose[b.name] = { rotDeg: [0, 0, 0], pos: [...b.pos] };
  return pose;
}

// ------------------------------------------------------------ 56: do mat ---
{
  const neutral = basePose();
  // 1. Blink neutral: aperture 100%, gap 0,03 m; nham kin: 0%.
  const apOpen = blinkAperture(neutral, profile, 'L');
  const closed = eyeBlink(neutral, 1);
  const apClosed = blinkAperture(closed, profile, 'L');
  const half = eyeBlink(neutral, 0.5);
  const apHalf = blinkAperture(half, profile, 'L');
  check('56 blink aperture 100% -> 0%', apOpen.aperturePct === 100 && apClosed.aperturePct === 0 && apOpen.gapM === 0.03 && apClosed.gapM === 0,
    `mo ${apOpen.aperturePct}% gap ${apOpen.gapM} m / nua ${apHalf.aperturePct}% / kin ${apClosed.aperturePct}%`);
  // 2. Blink doi xung: nham 1 ben lech 100%.
  const wink = eyeBlink(neutral, 1, 'L');
  const sym = blinkSymmetry(wink, profile);
  check('56 blink doi xung: nham 1 ben lech 100%', sym.symmetric === false && sym.diffPct === 100,
    `L ${sym.apertureL}% vs R ${sym.apertureR}%, diff ${sym.diffPct}%`);
  // 3. Jaw open: weight 0.5 -> 17,5 do; weight 1 -> 35 do.
  const jawHalf = applyFacialWeights(neutral, { jawOpen: 0.5 });
  const jawFull = applyFacialWeights(neutral, { jawOpen: 1 });
  const j1 = jawOpenAngle(jawHalf);
  const j2 = jawOpenAngle(jawFull);
  check('56 jaw open 0.5 -> 17,5° / 1.0 -> 35°', approx(j1.jawOpenDeg, 17.5) && approx(j2.jawOpenDeg, 35),
    `0.5 -> ${j1.jawOpenDeg}° / 1.0 -> ${j2.jawOpenDeg}°`);
  // 4. Lip seal: neutral kin (delta 0); mo ham 35° mo doc ~0,052 m.
  const sealNeutral = lipSealGap(neutral, profile);
  const sealOpen = lipSealGap(jawFull, profile);
  check('56 lip seal: neutral kin, mo ham mo doc > 0,04 m', sealNeutral.sealed === true && sealNeutral.deltaM === 0 && sealOpen.sealed === false && sealOpen.verticalGapM > 0.04,
    `neutral gap doc ${sealNeutral.verticalGapM} m sealed=${sealNeutral.sealed} / mo ham ${sealOpen.verticalGapM} m sealed=${sealOpen.sealed}`);
  // 5. Lip funnel: pucker 1 -> 1.0; lip roll: mouthCorner 1 -> 15°.
  const pucker = applyFacialWeights(neutral, { lipPucker: 1 });
  const funnel = lipFunnel(pucker);
  const smile = applyFacialWeights(neutral, { mouthCorner: 1 });
  const roll = lipRoll(smile);
  check('56 lip funnel pucker 1 -> 1.0, roll corner 1 -> 15°', funnel.funnel01 === 1 && approx(roll.rollDeg, 15),
    `funnel=${funnel.funnel01} (up ${funnel.lipUpperRxDeg}° / low ${funnel.lipLowerRxDeg}°) / roll=${roll.rollDeg}°`);
  // 6. Brow: raise 1 -> -15°; lower 1 -> +12°; luoi do duoc.
  const browUp = applyFacialWeights(neutral, { browRaise: 1 });
  const browDown = applyFacialWeights(neutral, { browLower: 1 });
  const bUp = browMeasure(browUp);
  const bDown = browMeasure(browDown);
  const tonguePose = basePose();
  tonguePose.tongue.rotDeg = [20, 10, 0];
  const tongue = tongueMeasure(tonguePose, profile);
  check('56 brow raise -15° / lower +12°, luoi pitch 20°', approx(bUp.browLDeg, -15) && approx(bDown.browLDeg, 12) && approx(tongue.pitchDeg, 20) && approx(tongue.lengthM, 0.08),
    `raise ${bUp.browLDeg}° / lower ${bDown.browLDeg}° / luoi pitch ${tongue.pitchDeg}° dai ${tongue.lengthM} m`);
  // 7. Chuoi mat: jaw chain 3 xuong, tong dai 0,29 m.
  const chains = generateFacialChains(profile);
  const jawChain = chains.chains.find((c) => c.id === 'jawChain');
  check('56 facial chains: jaw 3 xuong dai 0,29 m', jawChain.boneCount === 3 && approx(jawChain.totalLengthM, 0.29) && chains.chainCount === 7 && chains.missingBones.length === 0,
    `jaw [${jawChain.bones.join(',')}] = ${jawChain.totalLengthM} m, ${chains.chainCount} chuoi, thieu ${chains.missingBones.length}`);
  // 8. Cay rig mat: 21 xuong mat + head = 22 nut, sau toi da 2.
  const tree = buildFacialRigTree(profile);
  check('56 facial rig tree: 22 nut, sau 2', tree.nodeCount === 22 && tree.maxDepth === 2 && tree.facialBoneCount === 21,
    `nodes=${tree.nodeCount}, depth=${tree.maxDepth}, leaves=${tree.leafCount}, facial=${tree.facialBoneCount}`);
  // 9. Workspace: 8 vung, 21 xuong.
  const ws = facialWorkspace(profile);
  check('56 facial workspace: 8 vung, 21 xuong', ws.regionCount === 8 && ws.totalBones === 21 && ws.missing.length === 0,
    `vung=${Object.keys(ws.regions).join(',')}, total=${ws.totalBones}`);
  // 10. Lip sync controls: 4 control, jaw hien 0 o neutral.
  const ctrls = lipSyncControlSet(neutral, profile);
  check('56 lip sync controls: 4 control, jaw 0° neutral', ctrls.controlCount === 4 && ctrls.controls[0].currentDeg === 0,
    `controls=${ctrls.controls.map((c) => c.id).join(',')}`);
  // 11. Weight paint: 21 xuong; deformation: neutral PASS, goc 150° FAIL.
  const wp = facialWeightPaintReport(profile, neutral);
  const defOk = facialDeformationReport(neutral, profile);
  const badPose = basePose();
  badPose.jaw.rotDeg = [150, 0, 0];
  const defBad = facialDeformationReport(badPose, profile);
  check('56 weight paint 21 xuong; deform neutral PASS, jaw 150° FAIL', wp.boneCount === 21 && defOk.ok === true && defBad.ok === false && defBad.violations.some((v) => v.bone === 'jaw'),
    `wp=${wp.boneCount} xuong / neutral ok=${defOk.ok} / jaw 150° violations=${defBad.violationCount}`);
  // 12. Phan loai bieu cam: Smile cham cao nhat cho pose Smile.
  const smilePose = applyFacialWeights(neutral, FACIAL_EXPRESSIONS.Smile);
  const cls = classifyExpression(smilePose, profile);
  const smileScore = scoreExpression(cls.measured, 'Smile');
  check('56 classify Smile dung + diem > 70', cls.best.expression === 'Smile' && smileScore.score > 70,
    `best=${cls.best.expression} ${cls.best.score} / Smile=${smileScore.score}, Neutral=${scoreExpression(cls.measured, 'NeutralFace').score}`);
  // 13. Retarget weights: profile khong co brow -> mat browRaise/browLower.
  const noBrow = { bones: profile.bones.filter((b) => !b.name.startsWith('brow_')) };
  const rt = facialRetargetWeights({ browRaise: 0.9, jawOpen: 0.7, eyeWide: 0.5 }, noBrow);
  check('56 facial retarget: thieu brow -> bo 2 weight, giu jaw+eye', rt.dropped.includes('browRaise') && rt.kept.includes('jawOpen') && rt.kept.includes('eyeWide') && rt.droppedCount === 1,
    `giu=[${rt.kept.join(',')}] bo=[${rt.dropped.join(',')}]`);
  // 14. Map landmark mat: mat mo 100%, nham 16,7%, ham mo tu khoang moi.
  const lmOpen = {
    eyeUpper_L: [0, 0.03, 0], eyeLower_L: [0, 0, 0], eyeUpper_R: [0.05, 0.03, 0], eyeLower_R: [0.05, 0, 0],
    brow_L: [0, 0.07, 0], brow_R: [0.05, 0.07, 0], eyeCenter_L: [0, 0.015, 0], eyeCenter_R: [0.05, 0.015, 0],
    lipUpper: [0.025, -0.05, 0], lipLower: [0.025, -0.053, 0], mouthCorner_L: [0, -0.05, 0], mouthCorner_R: [0.05, -0.05, 0],
  };
  const mapped = mapFaceLandmarks(lmOpen, { eyeHeightM: 0.03, browEyeM: 0.055, mouthOpenM: 0.003, mouthWidthM: 0.05 });
  const lmBlink = { ...lmOpen, eyeUpper_L: [0, 0.005, 0], eyeUpper_R: [0.05, 0.005, 0] };
  const mappedBlink = mapFaceLandmarks(lmBlink, { eyeHeightM: 0.03, browEyeM: 0.055, mouthOpenM: 0.003, mouthWidthM: 0.05 });
  check('56 map face landmark: mo 100% / nham 16,7%', mapped.aperturePctL === 100 && approx(mappedBlink.aperturePctL, 16.7, 0.1) && mapped.source === 'landmark-da-co',
    `mo L=${mapped.aperturePctL}% / nham L=${mappedBlink.aperturePctL}% / jaw=${mapped.jawOpenDeg}°`);
}

// ------------------------------------------------------------ 57: tay/ngon ---
{
  const neutral = basePose();
  // 1. Detect tay L: du 5 ngon, rong ban tay > 0.
  const detL = detectHand(profile, 'L');
  check('57 detect hand L: 5 ngon, rong ban tay > 0', detL.found === true && detL.fingerCount === 5 && detL.palmWidthM > 0.05 && detL.missing.length === 0,
    `ngon=${detL.fingersPresent.join(',')}, palm=${detL.palmWidthM} m, wrist=${detL.wristBone}`);
  // 2. Detect ngon: index du 4 dot, dai 0,115 m; ca 2 tay du 5 ngon.
  const detF = detectFingers(profile, 'L');
  const idx = detF.fingers.find((f) => f.finger === 'index');
  check('57 detect fingers: index 4 dot dai 0,115 m', idx.complete === true && approx(idx.totalLengthM, 0.115) && detF.completeFingers === 5,
    `index=${idx.totalLengthM} m, complete=${detF.completeFingers}/5`);
  // 3. Chuoi ngon: 3 khop xoay + tip, tong dai middle 0,125 m.
  const chain = fingerChain(profile, 'L', 'middle');
  check('57 finger chain middle: 3 khop + tip, dai 0,125 m', chain.joints.length === 3 && chain.tipBone === 'middleTip_L' && approx(chain.totalLengthM, 0.125),
    `joints=[${chain.joints.join(',')}], lengths=[${chain.lengths.join(',')}]`);
  // 4. Fingertip IK tay L: muc tieu duoi/trong ngon, residual < 5 mm, curl trong [0,90].
  const tipRestL = fingertipEndPos(profile, neutral, 'L', 'index');
  const targetL = [tipRestL[0] + 0.03, tipRestL[1] - 0.04, tipRestL[2]];
  const ikL = solveFingertipIK(profile, neutral, 'L', 'index', targetL);
  check('57 fingertip IK L: residual < 5 mm, curl trong [0,90]', ikL.reached === true && ikL.residualM < 0.005 && ikL.curlDeg.every((c) => c >= 0 && c <= 90) && ikL.totalCurlDeg > 30,
    `residual=${(ikL.residualM * 1000).toFixed(1)} mm, curl=[${ikL.curlDeg.join(', ')}]° tong ${ikL.totalCurlDeg}°`);
  // 5. Fingertip IK tay R: muc tieu tren ngon (quy uoc dau curl module 32), residual < 5 mm.
  const tipRestR = fingertipEndPos(profile, neutral, 'R', 'index');
  const targetR = [tipRestR[0] - 0.03, tipRestR[1] + 0.04, tipRestR[2]];
  const ikR = solveFingertipIK(profile, neutral, 'R', 'index', targetR);
  check('57 fingertip IK R: residual < 5 mm', ikR.reached === true && ikR.residualM < 0.005,
    `residual=${(ikR.residualM * 1000).toFixed(1)} mm, curl=[${ikR.curlDeg.join(', ')}]°`);
  // 6. Fingertip travel: 2 muc tieu cach nhau > 0,02 m.
  const ikL2 = solveFingertipIK(profile, neutral, 'L', 'index', [tipRestL[0] + 0.01, tipRestL[1] - 0.01, tipRestL[2]]);
  const travel = Math.hypot(ikL.tipPos[0] - ikL2.tipPos[0], ikL.tipPos[1] - ikL2.tipPos[1], ikL.tipPos[2] - ikL2.tipPos[2]);
  check('57 fingertip travel 2 muc tieu > 0,02 m', travel > 0.02, `travel=${travel.toFixed(4)} m`);
  // 7. IK/FK blend t=0.5: curl = trung binh FK/IK, maxDiff do duoc.
  const fkPose = fkFingerControl(neutral, 'L', 'index', 0).pose;
  const blend = fingerIkFkBlend(fkPose, ikL.pose, 0.5, 'L', 'index');
  check('57 finger IK/FK blend t=0.5: curl = nua IK', blend.blendedCurlDeg.every((c, i) => approx(c, ikL.curlDeg[i] / 2, 0.01)) && blend.maxDiffDeg > 0,
    `blend=[${blend.blendedCurlDeg.join(', ')}]° vs IK=[${ikL.curlDeg.join(', ')}]°, maxDiff=${blend.maxDiffDeg}°`);
  // 8. FK finger control: curl 60° -> tong 180°, tip di chuyen.
  const fk60 = fkFingerControl(neutral, 'L', 'middle', 60);
  const tipFk60 = fingertipEndPos(profile, fk60.pose, 'L', 'middle');
  const tipRestM = fingertipEndPos(profile, neutral, 'L', 'middle');
  const fkTravel = Math.hypot(tipFk60[0] - tipRestM[0], tipFk60[1] - tipRestM[1], tipFk60[2] - tipRestM[2]);
  check('57 FK finger curl 60°: tong 180°, tip di chuyen > 0,05 m', approx(fk60.totalCurlDeg, 180) && fkTravel > 0.05,
    `tong curl=${fk60.totalCurlDeg}°, tip travel=${fkTravel.toFixed(4)} m`);
  // 9. Vu khi 2 tay: grip cach tay 0,05 m moi ben, truc thang hang 0°.
  const w = fkWorldPositions(profile, neutral);
  const handLPos = w.get('hand_L').pos;
  const handRPos = w.get('hand_R').pos;
  const weapon = {
    gripLPos: [handLPos[0], handLPos[1], handLPos[2] + 0.05],
    gripRPos: [handRPos[0], handRPos[1], handRPos[2] + 0.05],
  };
  const twoHand = twoHandedWeaponIK(neutral, profile, weapon);
  check('57 two-handed weapon: travel 0,05 m moi tay, align 0°', approx(twoHand.travelML, 0.05) && approx(twoHand.travelMR, 0.05) && approx(twoHand.alignmentDeg, 0) && twoHand.aligned === true,
    `travel L/R=${twoHand.travelML}/${twoHand.travelMR} m, align=${twoHand.alignmentDeg}°, gripSpread=${twoHand.gripSpreadM} m`);
  // 10. Hand planting: mat phang tren tay 0,05 m; dau ngon thap nhat la
  // thumb (1,39 m) nen xuyen = 1,46 - 1,39 = 0,07 m, contact true.
  const plant = handPlanting(neutral, profile, 'L', handLPos[1] + 0.05);
  const contact = measureHandContact(neutral, profile, 'L', handLPos[1] + 0.05);
  check('57 hand planting: xuyen 0,07 m (dau thumb), contact true', approx(plant.penetrationM, 0.07) && plant.contact === true && contact.contact === true && plant.tipMinFinger === 'thumb',
    `penetration=${plant.penetrationM} m, tipMinY=${plant.tipMinY} m (${plant.tipMinFinger}), lift=${plant.liftM} m`);
  // 11. Hand contact correction: ngon gap 60° xuyen mat -> sau sua het xuyen.
  const curled = fkFingerControl(neutral, 'L', 'index', 60).pose;
  const tipCurled = fingertipEndPos(profile, curled, 'L', 'index');
  const planeY = tipCurled[1] + 0.02; // mat phang cao hon dau ngon 2 cm -> xuyen
  const corrected = handContactCorrection(curled, profile, 'L', planeY);
  const idxCorr = corrected.corrections.find((c) => c.finger === 'index');
  check('57 hand contact correction: het xuyen sau sua', idxCorr.corrected === true && idxCorr.tipYAfterM >= planeY - 1e-9 && idxCorr.curlAfterDeg < idxCorr.curlBeforeDeg && corrected.residualPenetrationM === 0,
    `index curl ${idxCorr.curlBeforeDeg}° -> ${idxCorr.curlAfterDeg}°, tip ${idxCorr.tipYBeforeM} -> ${idxCorr.tipYAfterM} m, residual=${corrected.residualPenetrationM} m`);
  // 12. Finger mapping Mixamo -> canonical: index map du 4 dot.
  const srcNames = ['LeftHandIndex1', 'LeftHandIndex2', 'LeftHandIndex3', 'LeftHandThumb1', 'LeftHandThumb2', 'LeftHandThumb3', 'LeftHandFoo1'];
  const tgtNames = ['indexProximal_L', 'indexIntermediate_L', 'indexDistal_L', 'indexTip_L', 'thumbBase_L', 'thumbProximal_L', 'thumbDistal_L', 'thumbTip_L'];
  const mapping = fingerMapping(srcNames, tgtNames, 'L');
  const idxMapped = mapping.mapped.filter((m) => m.finger === 'index');
  const thumbMapped = mapping.mapped.filter((m) => m.finger === 'thumb');
  check('57 finger mapping Mixamo: index 4 + thumb 4, Foo khong map', idxMapped.length === 4 && thumbMapped.length === 4 && mapping.mappedCount === 8 && mapping.unmappedSource.length === 1 && mapping.unmappedSource[0] === 'LeftHandFoo1',
    `mapped=${mapping.mappedCount}/${mapping.totalCount} ratio=${mapping.ratio}, index=${idxMapped.length}, thumb=${thumbMapped.length}, unmappedSrc=[${mapping.unmappedSource.join(',')}]`);
  // 13. Finger retarget: copy pose ngon, chuyen du so map, lech 0°.
  const srcPose = {};
  for (const m of mapping.mapped) srcPose[m.source] = { rotDeg: [0, 5, 40], pos: [0, 0, 0] };
  const rt = retargetFingerPose(srcPose, mapping);
  check('57 finger retarget: chuyen du map, lech 0°', rt.transferredCount === mapping.mappedCount && rt.maxDiffDeg === 0 && rt.pose.indexProximal_L.rotDeg[2] === 40,
    `transferred=${rt.transferredCount}/${mapping.mappedCount}, indexProximal_L rz=${rt.pose.indexProximal_L.rotDeg[2]}°`);
  // 14. Nail/pad/twist/helper: 5 nail, pad nen theo curl, twist chia 3, helper 3/ngon.
  const nails = fingerNailControls(profile, neutral, 'L');
  const pad = fingerPadDeformation(fk60.pose, 'L', 'middle');
  const twist = fingerTwistBones(neutral, 'L', 'index', 30);
  const helpers = fingerHelperBones(profile, 'L', 'index');
  check('57 nail 5 / pad nen 0,2 / twist 10° moi dot / helper 3', nails.nailCount === 5 && approx(pad.segments[0].compression01, 0.2) && approx(twist.perSegmentDeg, 10) && helpers.helperCount === 3,
    `nails=${nails.nailCount}, pad=${pad.segments[0].compression01}, twist/dot=${twist.perSegmentDeg}°, helpers=${helpers.helperCount}`);
  // 15. Constraint/collision/weight/skin: curl 120° vi pham; proxy 20 khong chong; skin PASS.
  const badFinger = basePose();
  badFinger.indexProximal_L.rotDeg = [0, 0, 120];
  const cc = fingerConstraintCheck(badFinger, 'L');
  const proxies = fingerCollisionProxies(profile, 'L');
  const fw = fingerWeightPaint(profile, 'L');
  const skin = handSkinningValidation(profile, neutral, 'L');
  check('57 constraint FAIL curl 120° / proxy 20 khong chong / skin PASS', cc.ok === false && cc.maxExcessDeg === 30 && proxies.proxyCount === 20 && proxies.overlapCount === 0 && fw.boneCount === 20 && skin.ok === true,
    `violations=${cc.violationCount} excess=${cc.maxExcessDeg}° / proxies=${proxies.proxyCount} overlaps=${proxies.overlapCount} / weights=${fw.boneCount} / skin ok=${skin.ok}`);
  // 16. Chieu cao tay: tay T-pose ngang vai (drop ~0), target hips -> delta am.
  const height = handHeightCorrection(neutral, profile, 'L');
  check('57 hand height: drop vai ~0, delta ve hips am', Math.abs(height.dropFromShoulderM) < 0.05 && height.deltaM < 0 && height.armLengthM > 0.3,
    `handY=${height.handY} m, shoulderY=${height.shoulderY} m, drop=${height.dropFromShoulderM} m, delta=${height.deltaM} m, arm=${height.armLengthM} m`);
  // 17. Map landmark tay: ngon thang curl ~0; ngon gap 90° o PIP -> curl ~90.
  const lmStraight = Array.from({ length: 21 }, () => [0, 0, 0]);
  lmStraight[0] = [0, 0, 0];
  lmStraight[5] = [0.05, 0, 0]; lmStraight[6] = [0.09, 0, 0]; lmStraight[7] = [0.12, 0, 0]; lmStraight[8] = [0.14, 0, 0];
  lmStraight[17] = [0.05, 0, 0.02]; lmStraight[18] = [0.09, 0, 0.02]; lmStraight[19] = [0.12, 0, 0.02]; lmStraight[20] = [0.14, 0, 0.02];
  const mappedHand = mapHandLandmarks(lmStraight);
  const lmBent = lmStraight.map((p) => [...p]);
  lmBent[7] = [0.09, -0.03, 0]; lmBent[8] = [0.09, -0.06, 0]; // gap 90° o PIP, DIP thang
  const mappedBent = mapHandLandmarks(lmBent);
  check('57 map hand landmark: thang curl ~0, gap PIP curl ~90', mappedHand.fingers.index.curlDeg < 5 && mappedBent.fingers.index.curlDeg > 80 && mappedBent.fingers.index.curlDeg < 100,
    `thang index curl=${mappedHand.fingers.index.curlDeg}° / gap curl=${mappedBent.fingers.index.curlDeg}° (pip=${mappedBent.fingers.index.pipDeg}°)`);
  // 18. Lock tay: 21 xuong khoa, curl giu nguyen; unlock mo khoa.
  const gripPose = applyHandPose(neutral, 'WeaponGrip', 'L');
  const locked = lockHand(gripPose, 'L');
  const unlocked = unlockHand(locked);
  check('57 hand lock: 21 xuong khoa, unlock mo', locked.locked === true && locked.lockedBoneCount === 21 && unlocked.locked === false && locked.curlDeg.indexProximal_L === 75,
    `locked=${locked.lockedBoneCount} xuong, index curl khoa=${locked.curlDeg.indexProximal_L}°, unlocked=${unlocked.locked}`);
  // 19. Cay rig tay: 1 hand + 20 xuong ngon = 21 nut, sau 4.
  const handTree = buildHandRigTree(profile, 'L');
  check('57 hand rig tree: 21 nut, sau 4', handTree.nodeCount === 21 && handTree.maxDepth === 4 && handTree.fingerCount === 5,
    `nodes=${handTree.nodeCount}, depth=${handTree.maxDepth}, leaves=${handTree.leafCount}`);
  // 20. Auto hand controls: 17 control (16 ngon + wrist), ngon thieu bi bo.
  const autoCtrls = autoHandControls(profile, 'L');
  const genCtrls = generateHandControls(profile, 'L');
  const noPinky = { bones: profile.bones.filter((b) => !b.name.startsWith('pinky')) };
  const autoNoPinky = autoHandControls(noPinky, 'L');
  check('57 hand controls: 17 control, thieu pinky bo 3 control', genCtrls.controlCount === 17 && autoCtrls.controls.length === 17 && autoNoPinky.skippedFingers.includes('pinky') && autoNoPinky.controls.length === 14,
    `gen=${genCtrls.controlCount}, auto=${autoCtrls.controls.length}, thieu pinky -> ${autoNoPinky.controls.length} control, skipped=[${autoNoPinky.skippedFingers.join(',')}]`);
  // 21. Hand pose map: WeaponGrip curl 75-80 do tung ngon.
  const gripMap = handPoseMap('WeaponGrip', 'L');
  check('57 hand pose WeaponGrip: index curl 75°', gripMap.indexProximal_L.rotDeg[2] === 75 && gripMap.middleProximal_L.rotDeg[2] === 80,
    `index=${gripMap.indexProximal_L.rotDeg[2]}°, middle=${gripMap.middleProximal_L.rotDeg[2]}°`);
}

// --------------------------------------------------------- 58: clip mat ---
{
  // 1. Blink schedule: 6 s / 3000 ms -> 2 lan chop, khoang ~3000 ms.
  const sched = blinkAutomationSchedule(6, 3000);
  check('58 blink schedule: 6 s -> 2 chop, khoang ~3000 ms', sched.blinkCount === 2 && sched.meanIntervalMs >= 2400 && sched.meanIntervalMs <= 3600,
    `blinks=[${sched.blinks.map((b) => b.startS).join(', ')}] s, meanInterval=${sched.meanIntervalMs} ms`);
  // 2. Blink clip: min aperture < 5% (lay mau 30 fps khong trung dung dinh
  // 35° — dinh lay mau duoc >= 33°), loop 0°, validate PASS.
  const blink = buildBlinkClip(profile, { fps: 30, durationS: 6, intervalMs: 3000 });
  const vBlink = validateClip(blink.clip, profile);
  check('58 blink clip: min aperture < 5%, validate PASS', blink.minAperturePct < 5 && blink.peakLidRotDeg >= 33 && blink.blinkCount === 2 && blink.loopErrorDeg === 0 && vBlink.ok === true && vBlink.failCount === 0,
    `minAperture=${blink.minAperturePct}%, peakLid=${blink.peakLidRotDeg}°, frames=${blink.clip.frames}, validate ok=${vBlink.ok} fails=${vBlink.failCount}`);
  // 3. Expression clip Surprised: peak ham 24,5°, loop 0°, validate PASS.
  const expr = buildExpressionClip(profile, 'Surprised', { fps: 30 });
  const vExpr = validateClip(expr.clip, profile);
  check('58 expression Surprised: peak ham 24,5°, validate PASS', approx(expr.peakJawDeg, 24.5) && expr.loopErrorDeg === 0 && vExpr.ok === true,
    `peakJaw=${expr.peakJawDeg}° frame=${expr.peakFrame}, frames=${expr.clip.frames}, validate ok=${vExpr.ok}`);
  // 4. Text lip sync "hello": 4 viseme (h bo qua), ham toi da 21° (O).
  const vis = textToVisemes('hello');
  const lip = textToLipSyncClip('hello', profile, { fps: 30, msPerViseme: 120 });
  const vLip = validateClip(lip.clip, profile);
  check('58 text lip sync hello: 4 viseme, ham max 21°, validate PASS', vis.length === 4 && vis.map((v) => v.viseme).join('') === 'ELLO' && approx(lip.maxJawDeg, 21) && lip.visemeCount === 4 && vLip.ok === true,
    `visemes=${vis.map((v) => v.viseme).join(',')}, duration=${lip.durationS} s, maxJaw=${lip.maxJawDeg}°, validate ok=${vLip.ok}`);
  // 5. Facial curve: 31 frame, dinh o giua, envelope dinh 1, mau frame 0 = 0.
  const curve = expressionCurve({ jawOpen: 0.8, mouthCorner: 0.9 }, 31);
  const s0 = sampleExpressionCurve(curve, 0);
  const sPeak = sampleExpressionCurve(curve, curve.peakFrame);
  check('58 facial curve: 31 frame, dinh giua envelope 1', curve.frames === 31 && curve.peakFrame === 15 && curve.peakEnvelope === 1 && s0.envelope === 0 && approx(sPeak.weights.jawOpen, 0.8),
    `peakFrame=${curve.peakFrame}, peak jawOpen=${sPeak.weights.jawOpen}, frame0 envelope=${s0.envelope}`);
  // 6. Timeline: Smile [0,1] + Surprised [0,5,1,5] chong 0,5 s, tong 46 frame.
  const tl = buildFacialTimeline([
    { expression: 'Smile', startS: 0, endS: 1 },
    { expression: 'Surprised', startS: 0.5, endS: 1.5 },
  ], { fps: 30 });
  check('58 facial timeline: chong 0,5 s, 46 frame', tl.overlapCount === 1 && approx(tl.overlaps[0].overlapS, 0.5) && tl.frames === 46 && tl.eventCount === 2,
    `overlaps=${tl.overlapCount} (${tl.overlaps[0].overlapS} s), frames=${tl.frames}, duration=${tl.durationS} s`);
  // 7. Retarget clip: profile dich thieu brow -> bo 2 track brow.
  const noBrow = { bones: profile.bones.filter((b) => !b.name.startsWith('brow_')) };
  const rtClip = retargetFacialClip(expr.clip, profile, noBrow);
  check('58 facial retarget clip: bo 2 track brow, giu jaw', rtClip.droppedCount === 2 && rtClip.keptBones.includes('jaw') && rtClip.droppedBones.includes('brow_L'),
    `giu=${rtClip.keptCount} track, bo=[${rtClip.droppedBones.join(',')}]`);
  // 8. Audio lip sync GIU ❌ + ly do that; list expression co 11 muc.
  const audio = audioLipSyncStatus();
  check('58 audio lip sync GIU ❌ (can audio backend)', audio.ok === false && /audio backend/.test(audio.reason) && listExpressionClips().length === 11,
    `ok=${audio.ok}, ly do: ${audio.reason.slice(0, 60)}…, expressions=${listExpressionClips().length}`);
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
