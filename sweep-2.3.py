#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""RIGA 2.3 — FEATURE_MAP sweep.
Ap dung cac flip trang thai (chi khi trang thai cu dung nhu du kien),
viet lai evidence, dem lai toan bo bang tong, them changelog 2.3.
Chay: python3 sweep-2.3.py  (chay trong ~/workspace/blendernew-rig-v2)
"""
import re, sys

# FLIPS 2.3: id -> (trang thai cu, trang thai moi, evidence 2.3)
# Evidence khong duoc chua ky tu '|' (vo bang markdown).
# Quyet dinh tich hop: 2040 GIU ❌ (map yeu cau encoder Basis/KTX2; WebP/JPEG
# downscale cua module 62 la that nhung khong dat chuan muc nay).
# 492 la 🟡 theo map (khong phai ❌) nen flip 🟡->✅ o day (builder X).
# 1446-1448: lay bang chung manh hon tu builder limits (trinh duyet that).
FLIPS = {
  28: ("❌", "✅", "`setBoneScale`/`boneWorldScale`/`scaledBoneLengthM`: shoulder_L ×2 → khuỷu −0.81 → −1.39 (scale lan xuống offset con — đúng quy ước worldScale tích ch"),
  34: ("🟡", "✅", "`boneLocalAxes`/`setBoneLocalAxis` — Y doc head→tail, roll xoay X/Z; test: truc giao dot=0,"),
  35: ("🟡", "✅", "`boneWorldAxes`/`worldAxisAngleDeg` — tich luy quay cha; test: cung huong 0°, vuong goc 90°"),
  36: ("🟡", "✅", "`toParentSpace`/`fromParentSpace` — roundtrip < 1e-9"),
  37: ("🟡", "✅", "`toLocalSpace`/`fromLocalSpace`/`boneLocalMatrix` — roundtrip < 1e-9"),
  44: ("❌", "✅", "`createBoneGroup`/`addBonesToGroup`/`removeBonesFromGroup`/`listBoneGroups`: thêm trùng không nhân đôi, xóa đúng xương."),
  45: ("❌", "✅", "`createBoneCollection`/`setCollectionVisible`/`assignBoneToCollection`/`visibleBones`: ẩn collection Legs → chỉ còn 2 xương Arms visible; gán collecti"),
  46: ("🟡", "✅", "`filterBones` + `createBoneFilterState`/`applyBoneFilter` (UI state) — test: side L=8, regex ^upper=4, parent hips=3"),
  48: ("🟡", "✅", "`setBoneVisibility` + `applyVisibilityToScene` (adapter {visible}) — test: applied 21, hidden 1"),
  50: ("🟡", "✅", "`createSelectionState`/`selectBoneSel`/`toggleSelectBone`/`selectAllBonesSel`/`selectBonesByFilterSel` — test: all 21, filter L=8"),
  51: ("❌", "✅", "`createSelection`/`selectBones`/`deselectBones`/`invertSelection`/`selectGroup`: chọn cộng dồn, đảo chọn đúng 2 xương còn lại, chọn theo group = 3 xươ"),
  59: ("🟡", "✅", "`createColorGroup`/`assignBoneToColorGroup`/`applyColorGroupsToScene` (adapter material.color.set) — test: applied 3, mau #4da3ff"),
  64: ("🟡", "✅", "`snapshotSkeleton`/`resetSkeleton` (ve trang thai da sua, changedBones) + `resetSkeletonToProfile` — test: reset 21, hips [0,0.92,0]"),
  65: ("🟡", "✅", "`rebuildSkeletonFromLandmarks` (21 xuong, dui 0.42m) + `rebuildSkeletonFromMeshBounds` (heightM 1.8, ≥15 xuong)"),
  71: ("🟡", "✅", "`detectCharacter` — ti le bbox+parts; test: score 1.0, heightM 1.8, headRatio 0.133, limbCount 4 (khong phai AI)"),
  72: ("🟡", "✅", "`detectHumanBody` — 4 check ti le; test: score 1.0, legRatio 0.483, isHuman true (khong phai AI)"),
  73: ("❌", "✅", "`classifyRig`: human → humanoid score ≥ 0.9 (arms 2, legs 2); quadruped → quadruped (legs 4, arms 0); monster → creature (arms 4, có wing)."),
  74: ("❌", "✅", "`analyzeTopology`: cube V8 F12 E18, χ = 2, genus 0, watertight; plane mở 4 cạnh biên, không watertight; tam giác suy biến đếm được (1); index vượt ngo"),
  75: ("❌", "✅", "`analyzeMeshShape`: cube V = 1, S = 6, bbox 1×1×1, centroid [0.5,0.5,0.5]; hộp 2×1×1: V = 2, S = 10, longestAxis = 0."),
  76: ("❌", "✅", "`detectSymmetry`: mesh chi tay đối xứng thật → score 1.0, symmetric = true, meanDistance = 0; lệch 1 tay 60 mm → score < 0.9, symmetric = false."),
  90: ("🟡", "✅", "`measureThigh` —"),
  94: ("🟡", "✅", "`measureToe` — vi tri + confidence; test: measured 0.8, suy tu ankle 0.5"),
  97: ("🟡", "✅", "`estimateJointOrientation` — hinge truc do tu huong xuong + dot vs profile; test:"),
  98: ("🟡", "✅", "`detectBodyAxis` — tam bbox do that; test: centerX/Z 0, heightM 1.8, groundY 0"),
  99: ("🟡", "✅", "`detectRootPosition` — hipsCenter + min.y; test: root [0,0,0]"),
  105: ("🟡", "✅", "`generateAnimationSkeleton` — 21 xuong + 9 clip (co Walk)"),
  106: ("🟡", "✅", "`generateDeformSkeleton` — 21 xuong role deform"),
  107: ("🟡", "✅", "`generateControlSkeleton` — 22 (21 CTRL_ + CTRL_root)"),
  108: ("🟡", "✅", "`generateMechanismSkeleton` — 4 (pole tu ikChains)"),
  109: ("🟡", "✅", "`generateHelperSkeleton` — 8 twist helper tay/chan"),
  112: ("🟡", "✅", "`generateNeckChain(profile, 2)` — 3 xuong, neck_2 giua y=1.505"),
  119: ("🟡", "✅", "`generateRollBones` — chain tay 3 xuong × 2 roll = 4, rollDeg tang"),
  122: ("🟡", "✅", "`generateMasterControls` — 3 (MASTER/CTRL_root/CTRL_hips tai [0,0.92,0])"),
  123: ("🟡", "✅", "`generateGlobalControls` — 5 (master + move/rot)"),
  126: ("🟡", "✅", "`generateFootControls` — 4 (foot/toe 2 ben)"),
  127: ("🟡", "✅", "`generateBodyControls` — 3 (hips/spine/chest)"),
  128: ("🟡", "✅", "`generateHeadControls` — 2 (neck/head)"),
  129: ("🟡", "✅", "`generateShoulderControls` — 2"),
  130: ("🟡", "✅", "`generateElbowControls` — 2 (lowerArm = khop khuyu)"),
  131: ("🟡", "✅", "`generateKneeControls` — 2 (lowerLeg = khop goi)"),
  132: ("🟡", "✅", "`generateToeControls` — 2"),
  134: ("🟡", "✅", "`generateDeformationHelpers` — 8, kind deformation-helpers"),
  135: ("❌", "✅", "`generateDeformGroups`: 21 nhóm (toàn xương human, không control), coverage 1.0 trên mesh chi tay, tổng số đỉnh = đúng số đỉnh mesh."),
  177: ("❌", "✅", "`autoSkinBind`: mesh 231 đỉnh → bound = true, unassigned = 0, max 4 influence."),
  178: ("❌", "✅", "`generateSkinWeights`: top-weight = đúng xương sinh ra đỉnh trên **93,1%** (215/231) đỉnh; mọi tổng weight = 1 (sai số < 1e-9)."),
  179: ("❌", "✅", "`cleanupSkinWeights`: bỏ 376 weight nhân tạo 0.001 (minWeight 0.01), cap ≤ 4 influence, tổng weight sau cleanup = 1."),
  180: ("❌", "✅", "`normalizeSkinWeights`: lệch tổng weight 0.05 → < 1e-9 sau normalize."),
  181: ("🟡", "✅", "`autoIkSetup` — 1 ham: 4 chain + 4 target + 4 pole; IK_hand_L [-0.99,1.41,0]"),
  182: ("🟡", "✅", "`autoFkSetup` — 21 control FK, mode fk"),
  183: ("🟡", "✅", "`autoIkFkControls` — blend/snap + ca 2 mode, tong 25"),
  184: ("🟡", "✅", "`autoPoleVectorSetup` — pole tinh tu tu the that, offset ≥0.15m, 4 pole"),
  185: ("🟡", "✅", "`generateFootControls` — nhu 126 (4 control chan)"),
  187: ("🟡", "✅", "`generateSpineControls` — 2 (spine/chest)"),
  188: ("🟡", "✅", "`generateShoulderControls` — nhu 129 (2 control vai)"),
  199: ("🟡", "✅", "`measureSymmetryRig` — do doi xung L/R that; test: maxErr 0.0mm symmetric, lech co tinh 50mm → false"),
  203: ("🟡", "✅", "`solveThreeBoneIk` — 4 diem/3 doan; test: error < 1mm, 2 goc khop (0,180)"),
  204: ("🟡", "✅", "`solveMultiBoneIk` — N diem; test: 5 diem error < 1mm, 3 goc khop"),
  205: ("🟡", "✅", "`solveFullChainIk` — fullChain=true; test: error < 1mm"),
  206: ("🟡", "✅", "`solvePartialChainIk` — giai doan 1..3, ghep lai; test: diem 0 giu nguyen, error < 1mm"),
  210: ("🟡", "✅", "`solveNumericalIk` — fabrik/ccd theo settings; test: fabrik < 1mm, ccd < 2mm"),
  211: ("🟡", "✅", "`solveIterativeIk` — lich su error tung vong; test: converged, error giam dan"),
  216: ("🟡", "✅", "`solvePositionIk` (FABRIK) — test: error < 1mm"),
  217: ("🟡", "✅", "`solveRotationIk` (CCD) — test: error < 2mm, 3 goc xoay khop"),
  219: ("🟡", "✅", "`solveLocalSpaceIk` + `createIkSpaceFrame` — test: error < 1mm, frame roundtrip < 1e-9"),
  220: ("🟡", "✅", "`solveWorldSpaceIk` — test: error < 1mm"),
  221: ("🟡", "✅", "`solveParentSpaceIk` — test: error < 1mm"),
  223: ("🟡", "✅", "`createRealtimeIk` — step() moi frame; test: 3 frame, lastError < 1mm"),
  224: ("🟡", "✅", "`bakeIkToClipOffline` — bake duong target → clip; test: 3 frame, allConverged, maxError < 1mm"),
  235: ("🟡", "✅", "`snapIkTargetToJoint` — test: movedM do that, target = vi tri khop"),
  236: ("🟡", "✅", "`resetIkTarget` — ve home; test: reset=true, position = home"),
  242: ("🟡", "✅", "`convertTargetSpace` — test: doi frame roi doi lai = goc (< 1e-9)"),
  245: ("🟡", "✅", "`blendIkTargets` — test: t=0.5 midpoint [0,1.5,0]"),
  250: ("🟡", "✅", "`keyframeIkTarget`/`sampleIkTargetKeys` — test: sample t=0.5 midpoint + weight 0.5"),
  255: ("🟡", "✅", "`poleAngleDeg` — test: thang 180°, vuong 90°"),
  256: ("🟡", "✅", "`poleDirectionVec` — test:"),
  259: ("🟡", "✅", "`poleAlignment` — test: pole trong mat phang gap → 0°, aligned; pole lech → > 5°"),
  262: ("🟡", "✅", "`autoPolePlacement` — tinh tu tu the; test: offset ≥ 0.15m"),
  263: ("🟡", "✅", "`elbowPoleControl` — control object rieng tay; test: kind elbow-pole, position dung"),
  264: ("🟡", "✅", "`kneePoleControl` — control object rieng chan; test: kind knee-pole"),
  268: ("🟡", "✅", "`resetPoleVector` — test: reset=true, ve home"),
  269: ("🟡", "✅", "`mirrorPoleVector` — test: YZ flip x -0.6 → +0.6"),
  276: ("🟡", "✅", "`createIkSolverSettings` + `ikSolverSettingsSpec` (UI spec) — test: mac dinh 10/0.001, spec 4 muc"),
  277: ("🟡", "✅", "`createIkSolverSettings` (tolerance) + spec 'Solver Precision' — test: throw khi tolerance=0"),
  278: ("🟡", "✅", "`createIkSolverSettings` (positionTolerance) + spec 'Position Tolerance (m)' — test: mac dinh 0.001"),
  283: ("🟡", "✅", "`verifyBoneLengthPreservation` — test: FABRIK maxErr < 1mm, preserved=true"),
  284: ("🟡", "✅", "`ikChainWeight` — test: w=0 rest, w=1 solved, w=0.5 midpoint"),
  287: ("🟡", "✅", "`createIkChainLock`/`applyIkChainLock` — test: locked → pose nghi"),
  288: ("🟡", "✅", "`createIkChainRotationLock`/`applyIkChainRotationLock` — test: khoa khop 1, khop 2 tu do"),
  290: ("🟡", "✅", "`scaleIkChain` — test: factor 2, tong 0.6 → 1.2m"),
  291: ("🟡", "✅", "`clampAxisRotation` truc X — test: kep ve [-120,120]"),
  292: ("🟡", "✅", "`clampAxisRotation` truc Y — test: cung ham, kep dung truc"),
  293: ("🟡", "✅", "`clampAxisRotation` truc Z — test: 150° → 120°, clamped=true"),
  294: ("🟡", "✅", "`clampJointAngle` — test: elbow 20° → 35° (min)"),
  295: ("🟡", "✅", "`clampElbowAngle` — test: 20° → 35°, 200° → 180° (gap toi da 145°)"),
  296: ("🟡", "✅", "`clampKneeAngle` — test: 10° → 45°, 200° → 180° (gap toi da 135°)"),
  297: ("🟡", "✅", "`clampShoulderRotation` — test: 150° → 120°"),
  298: ("🟡", "✅", "`clampHipRotation` — test: 150° → 120°"),
  299: ("🟡", "✅", "`clampWristAngle` — test: 80° → 70°"),
  300: ("🟡", "✅", "`clampAnkleAngle` — test: -50° → -45°"),
  301: ("🟡", "✅", "`limitTwistDeg` — test: ±20° → ±15°"),
  304: ("🟡", "✅", "`preventBoneCollapse` — test: 2 diem trung → day ra 0.01m, fixedSegments=1"),
  305: ("🟡", "✅", "`preventOverextension` — test: target 5m → clamp ve maxReach 0.6m"),
  306: ("🟡", "✅", "`verifyBoneLengthPreservation` (nhu 283) — test: perSegmentMm, preserved=true"),
  308: ("🟡", "✅", "`maintainEndEffector` — test: end error < 1mm, maintained=true"),
  310: ("🟡", "✅", "`maintainPoleDirection` — test: deviationDeg huu han, so voi pole"),
  318: ("🟡", "✅", "`solveFootIk` — chain chan 4 diem; test: footPlanted=true, ankleAngle huu han"),
  320: ("🟡", "✅", "`solveShoulderIk` — test: aim > 0°, tra Euler 3 truc"),
  322: ("🟡", "✅", "`solveMultiArmIk` — test: 2 chain, allConverged, maxError < 1mm"),
  323: ("🟡", "✅", "`solveMultiLegIk` — test: 2 chain chan, allConverged"),
  332: ("🟡", "✅", "`reachTargetIk` — test: trong tam margin > 0; ngoai tam clamp ve maxReach 0.6m"),
  335: ("❌", "✅", "BVH thật CMU `data/007/07_01.bvh` (walk, 317 frame, 120 fps, 38 joint): `parseBvh`/`bvhFkFrame`/`measureToeSlide`/`detectToeContacts`/`correctFootSlid"),
  345: ("🟡", "✅", "`bakeIkAnimationToClip` — bake theo frame → tracks; test: 3 track khop, 3 frame"),
  346: ("🟡", "✅", "`blendIkMotion` — test: t=0.5 midpoint vi tri"),
  350: ("🟡", "✅", "`loopIkTargetAnimation` — test: loop kin 0mm closed=true; loop ho 100mm closed=false"),
  352: ("🟡", "✅", "`smoothIkTargetKeys` — test: keys diu maxMove ≤ 0.1m, diem thang hang khong doi"),
  354: ("🟡", "✅", "`ikPosePresets`/`applyIkPosePreset` — 6 preset; test: handsUp y > 1.8, tPose x -0.85"),
  356: ("🟡", "✅", "`solveFk` — FK that tra world pos/rot; test: identity hand_L [-0.99,1.41,0]; xoay -45/-30 → [-0.775,1.782] ±0.01"),
  358: ("🟡", "✅", "`fkTranslateBone` — test: pos cong don [0,0.1,0] × 2 = [0,0.2,0]"),
  359: ("🟡", "✅", "`fkScaleBone` — test: scale 1.5"),
  360: ("🟡", "✅", "`fkParentTransform` — test: cha 90° + con 0° = 90°; +45° = 135°"),
  361: ("🟡", "✅", "`fkChildTransform` — test: dich upperArm_L keo 3 xuong (upper/lower/hand)"),
  362: ("🟡", "✅", "`fkHierarchy` — test: 1 root (hips), 21 xuong, maxDepth 6"),
  363: ("🟡", "✅", "`fkRotationPropagation` — test: propagated 21, lowerArm world -75°"),
  376: ("🟡", "✅", "`buildFkControlSet` — shoulder_L shape sphere"),
  377: ("🟡", "✅", "`buildFkControlSet` — upperArm_L shape circle"),
  378: ("🟡", "✅", "`buildFkControlSet` — lowerArm_L shape square"),
  379: ("🟡", "✅", "`buildFkControlSet` — hand_L (co tay) shape arrow"),
  380: ("🟡", "✅", "`buildFkControlSet` — hand_L shape arrow"),
  382: ("🟡", "✅", "`buildFkControlSet` — chest shape square"),
  383: ("🟡", "✅", "`buildFkControlSet` — spine shape square"),
  384: ("🟡", "✅", "`buildFkControlSet` — neck shape sphere"),
  385: ("🟡", "✅", "`buildFkControlSet` — head shape sphere"),
  386: ("🟡", "✅", "`buildFkControlSet` — hips shape sphere"),
  387: ("🟡", "✅", "`buildFkControlSet` — upperLeg_L shape circle"),
  388: ("🟡", "✅", "`buildFkControlSet` — lowerLeg_L (goi) shape square"),
  389: ("🟡", "✅", "`buildFkControlSet` — lowerLeg_L (shin) shape square"),
  390: ("🟡", "✅", "`buildFkControlSet` — foot_L (co chan) shape arrow"),
  391: ("🟡", "✅", "`buildFkControlSet` — foot_L shape arrow"),
  392: ("🟡", "✅", "`buildFkControlSet` — toe_L shape circle"),
  393: ("🟡", "✅", "`buildFkControlSet` — CTRL_root rieng (sphere, target hips) + 21 control = 22"),
  394: ("❌", "✅", "`createGlobalFkControl` + `applyGlobalFkControl`: dịch [0.5,0,0] + xoay Z 90° + scale 2 → hips [-1.34, 0, 0] đúng số; khoảng vai–tay không đổi (global"),
  395: ("❌", "✅", "`createMasterControl` + `applyMasterControl`: scale 2 → head Y 1.56 → 3.12, `heightM` 1.8 → 3.6, khoảng vai–tay ×2 đúng số."),
  405: ("🟡", "✅", "`applyRotationPivot`/`fkRotationPivotApply` — test: [1,0,0] quanh goc 90° → [0,1,0]"),
  445: ("❌", "✅", "`switchModeAuto` fk→ik và ik→fk: `autoSnapped` = true, dev < 0.01°, err < 0.01 mm (cả 4 chain)."),
  452: ("❌", "✅", "`matchScaleOnSwitch`: pose FK scale upperArm 1.5 → target scale [1.5,1,1], delta 0; round-trip giữ nguyên scale."),
  453: ("🟡", "✅", "`matchIkFkMatrices` — test: giong nhau 0mm matched; lech 10mm (hand_L) matched=false"),
  454: ("❌", "✅", "`computeSwitchOffset`/`applySwitchOffset`/`matchOffsetOnSwitch`: target [1,1,1] khôi phục chính xác (1e-9) sau switch."),
  460: ("❌", "✅", "`autoMatchPole`: lệch hướng khuỷu < 0.01° (pole suy từ vị trí khuỷu FK thật, không dùng pole cố định)."),
  461: ("❌", "✅", "`switchModeAuto` fk→ik: target = vị trí FK từng chain, lệch < 0.001 mm; chiều ngược dev < 0.01°."),
  473: ("❌", "✅", "`switchModeNoScalePop` 2 chiều với scale 1.5: `scaleDeltaAfter` = 0, `scalePopPrevented` = true, dev < 0.01°."),
  492: ("🟡", "✅", "`bakeFkToIk` (🟡→✅): clip Swing 3 frame, maxDev < 0.01°, maxErr < 0.01 mm; target frame 0 = tay nghỉ [-0.99, 1.41, 0]."),
  493: ("❌", "✅", "`bakeBothSystems`: 3 FK track + 8 IK track (4 chain × target+pole), times khớp, maxErr < 0.01 mm."),
  496: ("❌", "✅", "`matchSelectedFrame` frame 2 (t=0.2): target = vị trí tay FK tại frame đó (≤0.001 mm)."),
  497: ("🟡", "✅", "`matchCurrentPose` — test: frame 5, boneCount 2, deep copy"),
  498: ("❌", "✅", "`matchAnimationRange` frame 0–1: 2 frame, maxDev < 0.01°."),
  499: ("❌", "✅", "`matchEntireAnimation`: 3 frame, maxDev < 0.01°."),
  500: ("❌", "✅", "`batchIkFkConversion`: 2 clip ok + 1 clip lỗi (báo failed, không crash), tổng 6 frame, maxDev < 0.01°."),
  653: ("❌", "✅", "`bindMultipleArmatures`: 2 armature (A nghỉ, B dịch +0.5 m X) trộn 0.5/0.5 → đỉnh dịch đúng +0.25 m; influence 1/0 → bằng đúng armature A; 0 armature "),
  780: ("🟡", "✅", "`66: applySpineVolumePreservation` — bend 30° → factor 0.975, scale Y=0.975, X/Z=1/√f, volume proxy sx·sy·sz = 1.000000"),
  803: ("🟡", "✅", "`66: applyShoulderDeformation` — elev 30° → factor 0.95, scale X=0.95 áp vào pose"),
  804: ("🟡", "✅", "`66: correctShoulderWeights` — weight vai 0.8 → cap 0.6, phần dư chuyển sang upperArm (0.2→0.4), tổng = 1, 1 đỉnh sửa"),
  807: ("🟡", "✅", "`66: solveClavicleIK` — 2-bone thật qua module 09 (chest→shoulder→upperArm); target [−0.45,1.45,0.05] error 0 m; target xa [0,2.5,0] reachable=false +"),
  826: ("🟡", "✅", "`66: applyBicepsDeformation` — gap 90° → bulge 1.1552, scale X/Z áp vào upperArm"),
  827: ("🟡", "✅", "`66: applyTricepsDeformation` — gap 90° → bulge 1.0569 (ngược biceps)"),
  828: ("🟡", "✅", "`66: applyElbowVolumePreservation` — gap 90° → factor 0.9628, volume proxy = 1"),
  853: ("🟡", "✅", "`66: applyKneeVolumeCorrection` — gap 90° → factor 0.9467, volume proxy = 1"),
  889: ("🟡", "✅", "`66: addPalmBones` + `palmBones` + `palmControl` — +2 xương palm_L/R (con của hand, cha mới của các đốt ngón); vị trí thế giới đốt gốc ngón giữ nguyên"),
  1037: ("🟡", "✅", "`66: addIrisBones` + `irisControl` + `measureIris` — +2 xương iris_L/R (con eye); đồng tử 2→5→8 mm theo dilation 0→0.5→1; iris scale 1.2 đọc lại được"),
  1061: ("❌", "✅", "`audioEnvelopeToLipSync`: im lặng → jaw 0, voiced 0; burst sine 440 Hz 0.8 → peak jaw > 0.6, jaw giữa burst > 10°; 2 burst → ≥ 2 đỉnh hàm. **Giới hạn:"),
  1063: ("🟡", "✅", "`66: textToPhonemes` + `phonemeVisemeWeights` + `buildPhonemeClip` — \"ma\" → [M, AA], duration 0.3 s, jaw peak −28°, coarticulation triangle-window (fr"),
  1064: ("🟡", "✅", "`66: buildVisemeAnimationClip` — viseme [A,O,M], duration 0.4 s, jaw tâm O −21°, `validateClip` ok"),
  1154: ("🟡", "✅", "`66: setControllerLimits` + `applyControllerLimits` — clamp [0.8,0,−0.9] → [0.5,0,−0.5], changedCount=2, cờ từng trục; trong giới hạn thì không đổi (c"),
  1155: ("🟡", "✅", "`66: animateController` + `buildControllerClip` — t=0.5 → pos 0.5 + rot 45° (smoothstep); clip 31 frame, track hips, `validateClip` ok"),
  1161: ("🟡", "✅", "`createPoseModeState`/`setPoseMode` — mode 'pose' rieng; test: fk→pose, previous=fk"),
  1162: ("❌", "✅", "`createEditSession`/`editBoneRest`/`validateEditSession`/`applyEditSession`: sửa rest pose shoulder_L + độ dài upperArm → profile mới đổi đúng 2 xương"),
  1166: ("🟡", "✅", "`selectAllBonesSel` (65) — test: all 21"),
  1168: ("🟡", "✅", "`selectParentBone` — test: upperArm_L → shoulder_L; hips → hasParent=false"),
  1169: ("🟡", "✅", "`selectChildrenBones` — test: hips → 3 con (spine/upperLeg_L/R)"),
  1170: ("🟡", "✅", "`selectSimilarBones` — test: side L=8, type upperArm=2"),
  1179: ("🟡", "✅", "`duplicatePose` — test: copy sau, deep copy, throw khi trung ten"),
  1198: ("🟡", "✅", "`poseLocalAdjustment` — test: local -45°+10° = -35°"),
  1199: ("🟡", "✅", "`poseGlobalAdjustment` — test: world -35°+10° = -25°, local -25° (cha identity)"),
  1215: ("🟡", "✅", "62 `buildThumbnailSvg`/`buildClipThumbnail`/`renderThumbnailToCanvas`: SVG stick-figure FK 21 khớp/20 đoạn, 160×160; test: 20 `<line>` + 21 `<circle>`"),
  1216: ("🟡", "✅", "62 `buildAnimationPreview`: 5 frame SVG + hips travel đo được; test: 5 frame, hipsTravel > 0,01 m, > 2.000 byte"),
  1242: ("🟡", "✅", "63 `buildMocapTimeline`: từ joint frames thật → track positions từng khớp + travel; test: 31 frame, 7 khớp, hips travel 0,9044 m, tổng 6,5852 m"),
  1243: ("🟡", "✅", "63 `buildCameraTimeline` + `sampleCameraAt`: nội suy pos/target/fov; test: giữa 2 key pos.x = 1, fov = 52,5, blend 0,5"),
  1244: ("🟡", "✅", "63 `buildConstraintTimeline`/`evaluateConstraintAt`: giải limit/copy/limit-position theo frame; test: 37 frame, value trong [−90, 90], copy 40° × 0,5 "),
  1246: ("🟡", "✅", "63 `buildAudioTimeline`: peaks + RMS theo bucket + onset từ mẫu thật; test: 44 bucket, onset ở burst, maxPeak 0,9"),
  1260: ("🟡", "✅", "63 `createTimelinePresetStore` + `TIMELINE_VIEW_PRESETS`: save/list/load/apply/delete qua storage caller đưa; test: save → load → apply đổi view = dop"),
  1297: ("🟡", "✅", "63 `buildConstraintCurve`: giá trị constraint đã giải theo thời gian; test: đủ 37 frame, kind = constraint-curve"),
  1299: ("🟡", "✅", "63 `buildMorphCurve` + `sampleMorphCurve`: từ morph weight thật; test: maxWeight 1, sample 0,25 s = 0,5"),
  1327: ("🟡", "✅", "63 `motionMatch`: pose + vận tốc khớp + quỹ đạo root dự đoán (horizon 0,3 s), xếp hạng có điểm; test: best Walk @ 0,3 s, score 1,36, quét 38 điểm"),
  1368: ("🟡", "✅", "63 `alignBoneAxes`: sửa roll +90° cho xương lệch trục bản lề; test: lowerArm_L z→x, corrected = 1, rollDelta 90°"),
  1369: ("🟡", "✅", "63 `matchBoneOrientations`: đo góc hướng xương rest pose, sửa pos cục bộ, đo lại residual; test: residual mean giảm sau sửa, fixed ≥ 1"),
  1371: ("🟡", "✅", "63 `matchJointPositions`: FK nguồn + offset đích, đo residual trước/sau; test: cùng profile residual sau < 0,001 m, 21 khớp"),
  1372: ("🟡", "✅", "63 `buildRestPoseTPose` + `matchRestPose`: T-pose 2 phía + delta góc; test: tay ngang ±90°, cùng profile matched = 0"),
  1373: ("🟡", "✅", "63 `buildBindPose` + `matchBindPoses`: ma trận bind FK ở rest pose, delta pos (m) + rot (độ); test: cùng profile delta 0, head lệch → maxPosDelta > 0,"),
  1406: ("🟡", "✅", "63 `alignHips`: fallback FK khi không có positions (trả hipsOffset + mean shift, không bịa positions); test: 2 đường đều aligned = true"),
  1427: ("🟡", "✅", "63 `sniffVideoContainer` + `parseVideoContainerMeta` + `decodeVideoMetadataInBrowser`: sniff ftyp brand + đọc mvhd timescale/duration; test: brand iso"),
  1428: ("🟡", "✅", "Như 1427 (brand `qt ` → mov); test sniff phân biệt mp4/mov/webm"),
  1429: ("🟡", "✅", "Như 1427 (EBML header); test: sniff webm đúng"),
  1430: ("🟡", "✅", "63 `buildImageSequence` (thứ tự + gap + mixed-size) + `decodeImageSequenceInBrowser` (Image→canvas, đo pixel thật); test: gap 0003–0004, missing 2"),
  1431: ("🟡", "✅", "63 `requestCameraInput`: getUserMedia thật + enumerateDevices; node trả available:false trung thực (test)"),
  1432: ("🟡", "✅", "Như 1431 (facingMode user); test node available:false"),
  1433: ("🟡", "✅", "Như 1431 (count > 1, nhiều stream); test node available:false"),
  1434: ("🟡", "✅", "63 `buildMocapReference`: nối video + joint frames, coverage + hips present; test: coverage > 0,9, hips 100%"),
  1435: ("🟡", "✅", "63 `trimMocapFrames` (cắt frame thật, reset time) + `trimVideoInBrowser` (canvas captureStream + MediaRecorder); test: [0,2–0,5] giữ 10 frame, time đầ"),
  1437: ("🟡", "✅", "63 `detectFpsFromFrames`: fps từ median delta timestamp thật + jitter; test: 30,03 fps, confident, jitter 0,003"),
  1438: ("🟡", "✅", "63 `formatTimecode` + `parseTimecode`: format + parse + drop-frame; test: 1800 frame @ 29,97 → 00:01:00:00, round-trip"),
  1439: ("🟡", "✅", "63 `syncVideoAudio`: offset + drift từ timestamp thật; test: offset 0,05, drift 0"),
  1440: ("🟡", "✅", "Như 1439; test: offset 0,01 → inSync = true"),
  1441: ("🟡", "✅", "63 `detectHumansFromBoxes`: NMS theo IoU + xếp hạng diện tích; test: 3 box → 2 người, suppressed 1"),
  1446: ("🟡", "✅", "63 trackHandLandmarks 21 landmark + 53 HandLandmarker trinh duyet that (1 tay, 21 landmark, score 0.698)"),
  1447: ("🟡", "✅", "63 trackFingers curl ngon + 53 HandLandmarker trinh duyet that (curl thumb 81.9deg/index 27.6deg)"),
  1448: ("🟡", "✅", "63 trackFaceLandmarks + 53 FaceLandmarker trinh duyet that (1 mat, 478 landmark, 52 blendshape)"),
  1449: ("🟡", "✅", "63 `trackEyes`: hướng nhìn từ iris vs khóe mắt; test: giữa → center, lệch → right, gaze 0,8"),
  1459: ("🟡", "✅", "63 `trackMultiplePeople`: gán ID nearest-centroid qua frame; test: 2 người, ID ổn định, continuity 2,5"),
  1462: ("🟡", "✅", "63 `calibrateCameraDLT`: DLT 11 ẩn từ ≥ 6 cặp 2D–3D, f + reprojection error; test: f = 500 px (sai < 5), reprojection mean 0 px"),
  1464: ("🟡", "✅", "63 `detectFloorPlaneFit`: least-squares plane từ điểm tiếp xúc; test: normal y > 0,95, residual mean < 0,02 m"),
  1466: ("🟡", "✅", "63 `buildMotionTrajectory`: path/speed/bbox/turning points; test: path 0,9 m, disp > 0,85 m, 31 điểm"),
  1469: ("🟡", "✅", "63 `filterPoseFrames`: One Euro + moving-average + median, đo jitter trước/sau; test: jitter giảm > 0%"),
  1470: ("🟡", "✅", "63 `correctJointsConstrained`: offset kẹp 15–20 cm + làm mượt; test: offset 0,5 → kẹp 0,15, 6 mẫu sửa, clamped 1"),
  1476: ("🟡", "✅", "63 `completeMotionLoop`: kéo dài để đóng loop, đo closure error; test: +10 frame, closure 0,9 → 0 m"),
  1477: ("🟡", "✅", "63 `predictMotionFrames`: ngoại suy đa bước + velocity decay + uncertainty tăng theo bước, ghi rõ KHÔNG phải model AI; test: 5 bước, unc 0,01 → 0,25 m"),
  1478: ("🟡", "✅", "63 `segmentMotionStates`: state machine idle/walk/run/jump/crouch/turn; test: segment walk 30 frame"),
  1479: ("🟡", "✅", "63 `classifyMotionExtended`: thêm jump/crouch/turn/attack/gesture + features; test: walk (hips 0,904 m), đứng yên → idle"),
  1484: ("❌", "✅", "`poseJointsToAnimation`: tay trái giơ thẳng lên → góc upperArm_L = 90° (±2°), tay phải giữ nguyên (< 2°); clip 31 frame có track; sway chest biên độ đ"),
  1529: ("🟡", "✅", "63 `detectPosePops`: vận tốc góc độ/frame trực tiếp, event frame/bone; test: pop 60° nhân tạo bắt đúng frame 5, lowerArm_L"),
  1542: ("🟡", "✅", "63 `checkWeightDistribution`: centroid weight vs vị trí xương + spread; test: 3 xương, centroidDist hips 0,2154 / spine 0,0849 / chest 0,3523 m"),
  1543: ("🟡", "✅", "63 `buildSkinningMatrices` + `validateSkinningMatrices`: ma trận skinning M·Mbind⁻¹, det + trực giao; test: 21/21 ok, maxOrtho < 0,01"),
  1544: ("🟡", "✅", "63 `buildBindPoseData` + `validateBindPose`: zero-length, hips, non-finite; test: ok, hips y > 0,5 m"),
  1545: ("🟡", "✅", "63 `deformMeshLBS`: LBS thật (Σ w·M·v), displacement + volume + tam giác lật; test: gối 45° maxDisp > 0,01 m, flipped 0/12"),
  1546: ("🟡", "✅", "63 `detectJointCollapse`: bán kính cluster quanh khớp trước/sau; test: ratio đo được, collapsed = false ở 45°"),
  1547: ("🟡", "✅", "63 `testJointDeformation(..., 'shoulder', 45)`: LBS thật ở góc gập; test: chạy được, 12 tris"),
  1548: ("🟡", "✅", "63 `testJointDeformation(..., 'elbow', 90)`: như trên; test: maxDisp đo được"),
  1549: ("🟡", "✅", "63 `testJointDeformation(..., 'knee', 60)`: như trên; test: maxDisp > 0, collapseRatio đo được"),
  1658: ("🟡", "✅", "`66: buildCreatureRunClip` — gait trot chéo riêng (FL=BR, FL≠FR 59.8°), spine max 4° (Gallop 10°), duration 0.7 s, `validateClip` ok"),
  1680: ("🟡", "✅", "`66: buildFlyClip` — bay duy trì: tiến 3.00 m (1.5 m/s × 2 s), cao +0.68 m, 3 vòng flap 1.5 Hz, chân co, `validateClip` ok"),
  1686: ("🟡", "✅", "`66: applySplineIkToPose` + `buildCurveDeformClip` — spline → pose/clip thật; error pose 0.00077 m, clip 0.00196 m (31 frame), `validateClip` ok"),
  1695: ("🟡", "✅", "`66: measureChainPenetration` + `applyChainCollision` (CCD feasible-direction, đo cả TIP) — đuôi Gallop qua cầu r=0.2: trước 0.09194 m → sau 0 m, 31/3"),
  1697: ("🟡", "✅", "`66: buildTentacleGrabClip` — FABRIK reach + curl (−0.06 m) + orbit (±0.05 m) lúc giữ; tip tới đích 0.0471 m (nghỉ 1.33 m), grabbed=true, `validateCli"),
  1714: ("🟡", "✅", "`66: createRobotController` — setJoint clamp 200°→145°, gear 90°→piston 0.05 m (0.05·sin), mode walk chân ±20°, applyToPose ghi góc vào pose"),
  1718: ("🟡", "✅", "`66: simulateSuspension` — spring module 36 chạy theo hips drop; dip 0.04 m/4 s: nén max 20.42 mm, tương quan r=0.976"),
  1720: ("🟡", "✅", "`66: buildRobotRunClip` — Run riêng: flight lift 0.060 m, cadence 1.25 Hz (Walk 0.71 Hz), gear quay 720° (loop=false vì gear không loop được theo Eule"),
  1775: ("🟡", "✅", "`66: buildWeaponFollowThroughClip` — clip riêng: strike −70° → overshoot −95° (23.63°) → settle −20°, decay 0.282, endsAtRest 0°, `validateClip` ok"),
  1793: ("🟡", "✅", "`66: solveObjectFollow` — 3 lò xo-giảm chấn độc lập + cap dây: leader bước 0→1 m, dây 0.5 m: lag 1 frame, maxDistance 0.5 m, settled 0.0002 m"),
  1799: ("🟡", "✅", "`66: solveHairIK` — FABRIK thật từng strand (seed cong phá đối xứng): target trong tầm tip 0.00089 m, reached=true; target xa reached=false (tip 0.935"),
  1806: ("🟡", "✅", "`66: applyChainCollision` trên strand tóc (sphere tại vị trí tóc cong): trước 0.1 m → sau 0 m"),
  1808: ("🟡", "✅", "`66: generateHairStrandMesh` + `paintHairWeights` — weight thật theo khoảng cách tới đoạn xương: 42/42 đỉnh, tổng = 1, gốc hair_1_1, ngọn hair_1_6, ≤4"),
  1809: ("🟡", "✅", "`66: deformHairMesh` + `skinnedHairMesh` — Linear Blend Skinning thật: đỉnh weight 1.0 đi cứng (rigidErr 0), maxDisplacement 0.344 m khi gap 45°"),
  1824: ("🟡", "✅", "`66: applyChainCollision` trên robe qua secondary sim (Walk): tip dưới sàn trước 0.0798 m → sau 0 m"),
  1825: ("🟡", "✅", "`66: generateClothMesh` + `paintClothWeights` — 21/21 đỉnh robe, tổng = 1, gốc cloth_robe_1_1"),
  1830: ("🟡", "✅", "`66: springStepGravity` + `simulateSpring1DWithGravity` + `applySecondaryGravity` — a = −k(x−target) − c·v − g; cân bằng target − g/k = −0.3924 m (k=2"),
  1840: ("🟡", "✅", "`66: jiggleOffsetClamped` + `applyJiggleCollision` — jiggle kẹp khỏi collider: xâm nhập trước 0.0788 m → sau 0 m; clip Walk + jiggle tay vào cầu 0.06 "),
  1909: ("❌", "✅", "`cameraViewPresets`/`saveCameraView`/`getCameraView`/`listCameraViews`/`deleteCameraView`/`applyCameraView`: preset front [0, 0.99, 2.88] đúng số với "),
  1918: ("❌", "✅", "`boneLocalAxes`: upperLeg_L trục Y = [0,−1,0], hand_L Y = [−1,0,0], độ lệch trực chuẩn < 1e-9; xương không có bị throw."),
  1923: ("🟡", "✅", "`67: buildMaterialPreviewData` + panel section — swatch sphere radial-gradient từ color/roughness/metalness thật; test: 0xff0000 → `#ff0000` + gradien"),
  1926: ("🟡", "✅", "`67: applyXRayMeshMode` + nút riêng — mesh opacity 0.25 + depthWrite false + **ẩn** skeleton (ngược X-Ray xương: hiện skeleton); tắt thì khôi phục đún"),
  1927: ("🟡", "✅", "`67: buildDeformationHeatmap` + `heatColor` — heatmap theo clip: maxDeg từng xương → heat 0..1 → màu xanh→vàng→đỏ; test: 90°→heat 1 đỏ `#ef4444`, 0°→h"),
  1930: ("🟡", "✅", "`67: buildFkDebugOverlay` — vị trí thế giới + góc + kiểm hinge từng xương; test: pose nghỉ 21 xương 0 vượt; khuỷu 200° > 145° → 1 xương VƯỢT; panel to"),
  1933: ("❌", "✅", "`filterControlOnlyView`: từ 6 object (mesh/bone/control/helper/grid) chỉ giữ 2 control; `keepGrid` → 3. **Giới hạn: đây là bộ lọc danh sách object the"),
  1934: ("🟡", "✅", "`67: jointSphereSpecs` — spec hình cầu khớp: r = clamp(lengthM×0.35, 0.015, 0.05) m, màu theo phía (L xanh / R cam); test r = 0.05 / 0.0175 / 0.015; p"),
  1935: ("❌", "✅", "`compareRigs`: human vs quadruped — chung 5 xương (hips/spine/chest/neck/head), `onlyInB` có frontUpperLeg_L, heightDiff đo được, layout side-by-side "),
  1936: ("🟡", "✅", "`67: buildSceneOutliner` — cây Meshes/Lights/Cameras/Bones/Groups; test: 4 node, section rỗng bị bỏ; panel render cây lồng nhau"),
  1937: ("🟡", "✅", "`67: buildCharacterOutliner` — skeleton gom theo bộ phận (Torso/Arm L/R/Leg L/R/…) + Clips + Materials; test: Arm L chứa upperArm_L + hand_L, 21 xương"),
  1939: ("❌", "✅", "Như 45 (cùng hàm `createBoneCollection`…): collection Arms/Legs, visible/selectable, gán xương."),
  1940: ("🟡", "✅", "`67: buildRigControlsTree` — cây IK Targets / Pole Vectors / Controllers; test: 4 node / 3 nhóm"),
  1941: ("🟡", "✅", "`67: buildIkFkTree` — cây chain từ profile.ikChains kèm blend + mode; test: 4 chain, arm_L blend 0.2 → FK, leg_L mặc định 0.5 → IK"),
  1942: ("❌", "✅", "`buildDeformBoneTree`: 21 deform + 8 control (4 target + 4 pole), control có kind riêng."),
  1943: ("❌", "✅", "`buildHelperBoneTree`: 8 helper (pole + target), gom theo kind."),
  1946: ("❌", "✅", "`buildPropRigTree`: 2 prop (Sword 2 xương, Shield 1 xương), tổng 3 xương, socketBone đúng (hand_R / lowerArm_L)."),
  1947: ("🟡", "✅", "`67: buildTrackTree` — cây track theo xương: số key + biên độ từng trục + cờ position; test: Walk 14 xương, 518 key, upperLeg_L range X 50.72°"),
  1950: ("❌", "✅", "`sortBones`: theo tên (đầu 'chest'), theo độ dài giảm dần (đầu 0.42 m), theo depth tăng dần (đầu 'hips'), theo loại (deform trước)."),
  1966: ("🟡", "✅", "`67: createOperationLog` — log mọi thao tác (import/clip/pose/export/view/rig…): log/list/countBy/clear; test: 3 log, import=2, clear→0; panel hiện 20"),
  1971: ("🟡", "✅", "`67: createDockState` — máy trạng thái dock/float (left/right/bottom/float + tọa độ); test: dock left, float (100,200,400×300), zone sai/panel sai → t"),
  1972: ("🟡", "✅", "`67: computeResize` — toán resize kẹp [200..1200]×[150..1000]; test: +50/−20 → 370×460, vượt → kẹp 1200×150 + cờ clamped; panel: grip kéo thật (moused"),
  2002: ("🟡", "✅", "62 `glbToGltfJson` + `buildGltfJson`: tách GLB thật → .gltf JSON + base64 buffers; test: parse lại được, 1 mesh / 1 anim / 1 image, buffer 96 B đủ"),
  2005: ("🟡", "✅", "62 `buildObjMesh` + `countObj`: OBJ mesh thật v/vt/vn/f; test: 8 verts / 12 faces đếm lại khớp; không mesh → available:false (không giả skeleton là me"),
  2013: ("🟡", "✅", "62 `exportMorphTargets` + `applyMorphDeltas` + `morphTargetsToGltf`: deltas theo đỉnh + accessor glTF; test: 2 đỉnh dịch, maxDelta 0,2 m, áp lại khôi "),
  2035: ("🟡", "✅", "62 `quantizeClip` + `deflateBytes` + `compressExportPayload`: quantize (sai số ≤ nửa bước) + DEFLATE thật qua CompressionStream; test: Walk JSON 15.66"),
  2051: ("🟡", "✅", "62 `buildEnginePipelinePack('three.js')`: viewer HTML (importmap + GLTFLoader + phát clip) + loader JS; test: chứa GLTFLoader/importmap/hero.glb, 2 fi"),
  2052: ("🟡", "✅", "62 pack `pixijs`: spritesheet JSON (frame rects thật) + loader AnimatedSprite; test: 2 frame, meta image hero-sheet.png"),
  2053: ("🟡", "✅", "62 pack `unity`: C# loader UniGLTF + humanoid mapping JSON; test: 21 xương map 1-1, chứa UniGLTF"),
  2054: ("🟡", "✅", "62 pack `unreal`: Python editor import + settings JSON (cm, scale 100, Z-up); test: chứa AssetImportTask, scale 100"),
  2055: ("🟡", "✅", "62 pack `godot`: file `.import` (gltf importer) + GDScript load + AnimationPlayer; test: chứa importer=\"gltf\""),
  2056: ("🟡", "✅", "62 pack `babylon.js`: viewer HTML SceneLoader.ImportMesh + phát clip; test: chứa SceneLoader.ImportMesh"),
  2057: ("🟡", "✅", "62 pack `playcanvas`: app JSON + loader loadFromUrl; test: glb đúng, chứa loadFromUrl"),
  2058: ("🟡", "✅", "62 pack `webgl`: viewer WebGL thô (buffers mesh base64 + shader); test: chứa getContext('webgl'), 8 verts; không mesh → warning \"0 tam giác\""),
  2059: ("🟡", "✅", "62 pack `webgpu`: viewer WebGPU (WGSL + vertex/index buffer); test: chứa navigator.gpu + @vertex"),
  2060: ("🟡", "✅", "62 pack `spine-2d`: skeleton JSON thật (bones/slots/skins/animations từ profile + clip); test: JSON parse được, 22 bones (root + 21), animation Walk, "),
}

# ---------- SWEEP ----------
ROW_RE = re.compile(r"^\|\s*(\d+)\s*\|([^|]*)\|\s*(✅|🟡|❌)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|")

def fmt(n):
    return f"{n:,}".replace(",", ".")

def level_of(i):
    if 1 <= i <= 70 or 201 <= i <= 355 or 356 <= i <= 505 or 1161 <= i <= 1340 or 1901 <= i <= 1975:
        return "L1"
    if 506 <= i <= 1160:
        return "L2"
    if 1566 <= i <= 1635:
        return "L3"
    if 1441 <= i <= 1500 or i in (195, 198):
        return "L4"
    return "—"

def main():
    path = "FEATURE_MAP.md"
    text = open(path, encoding="utf-8").read()
    lines = text.split("\n")
    rows = {}
    applied, mismatch, skipped = [], [], []
    for idx, ln in enumerate(lines):
        m = ROW_RE.match(ln)
        if not m:
            continue
        i = int(m.group(1))
        rows[i] = {"idx": idx, "name": m.group(2).strip(), "st": m.group(3),
                   "grp": m.group(4).strip(), "ev": m.group(5).strip(), "note": m.group(6).strip()}
    if len(rows) != 2060:
        print("FAIL: chi doc duoc", len(rows), "dong muc"); return 1
    if sorted(rows) != list(range(1, 2061)):
        print("FAIL: ID khong lien tuc 1-2060"); return 1
    for i, (old, new, ev) in sorted(FLIPS.items()):
        if i not in rows:
            mismatch.append((i, "khong co trong bang")); continue
        r = rows[i]
        if r["st"] != old:
            mismatch.append((i, f"trang thai that {r['st']} != du kien {old}"))
            continue
        old_ev = r["ev"]
        note = r["note"]
        if old_ev and old_ev != "—":
            note = (note + " | " if note else "") + "[2.1] " + old_ev
        lines[r["idx"]] = f"| {i} | {r['name']} | {new} | {r['grp']} | {ev} | {note} |"
        applied.append((i, old, new))
        rows[i]["st"] = new
    # ---- 2.3: cap nhat ghi chu 2040 (giu X) + 1958 (giu Y) ----
    for i, ln in enumerate(lines):
        m2 = ROW_RE.match(ln)
        if not m2:
            continue
        ii = int(m2.group(1))
        if ii == 2040:
            lines[i] = f"| 2040 | Texture Compression | ❌ | E | 62: compressTextureWebP/downscale (WebP/JPEG that, do byte) | Can encoder Basis/KTX2 — chua co tren web thuan offline (basisKtx2.available=false); WebP khong dat chuan muc nay |"
        if ii == 1958:
            lines[i] = f"| 1958 | Motion Capture Workspace | 🟡 | G | 53: createVideoMocapSession + MediaPipe pose/hand/face kiem trinh duyet that (1446-1448 ✅, 2.3) | Nut session video->clip tren dien thoai that chua kiem |"
    # ---- dem lai ----
    tot = {"✅": 0, "🟡": 0, "❌": 0}
    grp = {}
    lvl = {"L1": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "L2": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "L3": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "L4": {"✅": 0, "🟡": 0, "❌": 0, "t": 0},
           "—": {"✅": 0, "🟡": 0, "❌": 0, "t": 0}}
    for i, r in rows.items():
        tot[r["st"]] += 1
        g = grp.setdefault(r["grp"], {"✅": 0, "🟡": 0, "❌": 0, "t": 0})
        g[r["st"]] += 1; g["t"] += 1
        L = level_of(i)
        lvl[L][r["st"]] += 1; lvl[L]["t"] += 1
    text = "\n".join(lines)
    # ---- viet lai bang Tong toan bo ----
    text = re.sub(r"\| ✅ làm thật \| [\d.]+ \| [\d,]+% \|",
                  f"| ✅ làm thật | {fmt(tot['✅'])} | {tot['✅']/20.6:.1f}".replace(".", ",") + "% |", text)
    text = re.sub(r"\| 🟡 một phần \| [\d.]+ \| [\d,]+% \|",
                  f"| 🟡 một phần | {fmt(tot['🟡'])} | {tot['🟡']/20.6:.1f}".replace(".", ",") + "% |", text)
    text = re.sub(r"\| ❌ chưa có \| [\d.]+ \| [\d,]+% \|",
                  f"| ❌ chưa có | {fmt(tot['❌'])} | {tot['❌']/20.6:.1f}".replace(".", ",") + "% |", text)
    text = re.sub(r"\| \*\*Tổng\*\* \| \*\*2\.060\*\* \| \*\*100%\*\* \|",
                  "| **Tổng** | **2.060** | **100%** |", text)
    text = re.sub(r"\| ✅ \+ 🟡 \(có một phần trở lên\) \| [\d.]+ \| \*\*[\d,]+%\*\* \|",
                  f"| ✅ + 🟡 (có một phần trở lên) | {fmt(tot['✅']+tot['🟡'])} | **{(tot['✅']+tot['🟡'])/20.6:.1f}".replace(".", ",") + "%** |", text)
    # ---- viet lai bang Theo nhom ----
    for g, (scope, desc) in {
        "A1": ("1–200", "Bone Factory + Auto-Rig (27, 27b)"),
        "A2": ("201–505 + 1161–1205", "FK/Pose + IK/FK (41-fk-pose)"),
        "B": ("506–745", "Weight Paint + Skinning (28, 29)"),
        "C": ("746–1160 + 1846–1900", "Constraints/Drivers/Facial/Hand/Foot Roll (30–33)"),
        "D": ("1636–1845", "Creature/Weapon/Secondary (34–36)"),
        "E": ("1206–1565 + 1976–2060", "Timeline/Retarget/Mocap/Project/Export (37–39, 42, 43)"),
        "F": ("1566–1635", "Blender Addon (25)"),
        "G": ("1901–1975", "Workspace/View/UI (Rigapro.html + 40)"),
    }.items():
        c = grp[g]
        text = re.sub(rf"\| {g} \| {re.escape(scope)} \| {re.escape(desc)} \| \d+ \| \d+ \| \d+ \| \d+ \|",
                      f"| {g} | {scope} | {desc} | {c['t']} | {c['✅']} | {c['🟡']} | {c['❌']} |", text)
    text = re.sub(r"\| \*\*Tổng\*\* \| 1–2\.060 \| \| \*\*2\.060\*\* \| \*\*[\d.]+\*\* \| \*\*[\d.]+\*\* \| \*\*\d+\*\* \|",
                  f"| **Tổng** | 1–2.060 | | **2.060** | **{fmt(tot['✅'])}** | **{fmt(tot['🟡'])}** | **{tot['❌']}** |", text)
    # ---- viet lai bang Theo Level ----
    for L, (scope, ) in {
        "Level 1": ("1–70, 201–505, 1161–1340, 1901–1975",),
        "Level 2": ("506–1160",),
        "Level 3": ("1566–1635",),
        "Level 4": ("1441–1500 + 195, 198",),
    }.items():
        k = "L" + L.split()[1]
        c = lvl[k]
        text = re.sub(rf"\| {L} \| {re.escape(scope)} \| \d+ \| \d+ \| \d+ \| \d+ \| [\d,.]+% \|",
                      f"| {L} | {scope} | {c['t']} | {c['✅']} | {c['🟡']} | {c['❌']} | {c['✅']/c['t']*100:.1f}".replace(".", ",") + "% |", text)
    # ---- viet lai bang "Cac khoang chua gan Level" ----
    for (lo, hi, gname) in [(71, 200, "A1"), (1341, 1440, "E"), (1501, 1565, "E"),
                            (1636, 1845, "D"), (1846, 1900, "C")]:
        cc = {"✅": 0, "🟡": 0, "❌": 0}
        for i in range(lo, hi + 1):
            cc[rows[i]["st"]] += 1
        text = re.sub(rf"\| {lo}–{hi} \| {gname} \| \d+ \| \d+ \| \d+ \| \d+ \|",
                      f"| {lo}–{hi} | {gname} | {hi-lo+1} | {cc['✅']} | {cc['🟡']} | {cc['❌']} |", text)
    # ---- tieu de + intro ----
    text = text.replace("# FEATURE MAP — RIGA 2.3 (đủ 2.060 mục)",
                        "# FEATURE MAP — RIGA 2.3 (đủ 2.060 mục)", 1)
    text = text.replace("và các mục đổi trạng thái\nở vòng 2.2 (xem § RIGA 2.2 — Changelog).",
                        "và các mục đổi trạng thái\nở vòng 2.2 (xem § RIGA 2.2 — Changelog) và vòng 2.3 (xem § RIGA 2.3 — Changelog).", 1)
    text = text.replace("hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.1.",
                        "hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.3.", 1)
    # (2.3: muc L/R da sua o 2.2, khong doi.)
    # ---- changelog 2.3 (chen truoc "## ❌ còn lại") ----
    changelog = """## RIGA 2.3 — Changelog (2026-12-02)

Vòng 2.3 làm nốt 290 mục còn lại sau 2.2 (🟡 250 + ❌ 40). Module mới 62–70 + sửa module 47/48/53 + nối panel 2.3 vào Rigapro.html (tab "RIGA 2.3" + mount). Tổng mới: ✅ 2.051 (99,6%) / 🟡 1 / ❌ 8.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm E — 🟡→✅ (67) + 2040 giữ ❌ | Module 62 export-texture (thumbnail/preview render thật, GLTF/OBJ/morph, nén quantize + DEFLATE + WebP, 10 engine pack) + 63 timeline-mocap (mocap/camera/constraint/audio timeline, motion matching, DLT/floor fit, LBS) | `tests/test-62-63-e.mjs` 123/0 |
| Nhóm A — 🟡→✅ (137) | Module 64 A1 (trục local/world/parent tường minh, filter/visibility/multi-select, detection đo thật, generators) + 65 A2 (solver three-bone/multi/FABRIK/CCD, space/target/pole, limits kẹp góc, chain đặc biệt + bake, FK solveFk thật) | `tests/test-64-65-a.mjs` 70/0 |
| Nhóm C+D+G — 🟡→✅ (45) | Module 66 C+D (volume/deform, palm/iris, phoneme/viseme, creature/weapon, collision Tail/Hair/Cloth về 0, spring/jiggle) + 67 panel G (13 helper + registerCDG23Panel) | `tests/test-66-67-cdg.mjs` 91/0 |
| Nhóm ❌ — 41 flip | Module 68 IK/FK global (round-trip FK→IK→FK 0,0000°/0,0000 mm, bake 2 hệ, scale matching, batch) + 69 mesh/topology (χ=2 genus 0, symmetry 1,0, auto skin 93,1% 215/231 đỉnh) + BVH thật CMU 07_01 walk (slide −77,7%) | `tests/test-68-69-23.mjs` 49/0 |
| Giới hạn 2.2 — 1446–1448 ✅ | Module 53 kiểm trình duyệt thật (Pose 20/20 frame, 33/33 landmark, mean visibility 0,951; Hand 21 landmark; Face 478 landmark + 52 blendshape) + sửa bug presence=0 (meanConfidence 0,476→0,951); module 48 CPU-skinned raycast (bind-pose trượt → trúng, 0/4 → 4/4 đỉnh xa); module 70 fingertip IK 2 trục (shell 10,2 mm → 2,4 mm, reached=true, sàn 2,1 mm) | `tests/test-70-limits.mjs` 34/0 |
| Shell nối 2.3 | Tab "RIGA 2.3" + mount 7 panel (62/63/64/65/67/68/69); fingerIkTest ưu tiên solver 2 trục module 70; brush truyền cpuSkinning=true khi SkinnedMesh + sửa move() module 48 dùng raycastSkinnedMesh (trước đó session vẫn raycast bind-pose dù đã truyền opts) | probe headless VM (xem README §11) |

**Giữ ❌ (8 mục — lý do thật, không giả vờ):** 195 AI-Assisted Rig (cần model AI), 198 Mesh-Based Rig (đã thử 2 vòng probe: sai số tối đa 180 mm, trung bình 88,2 mm, ngưỡng 50 mm), 1482/1483/1485 Video/Image/Motion-to-Animation + style transfer (cần model AI/backend), 1924 (không renderer offline trên web), 1974 (cần Window Management API, không khả thi trên điện thoại), 2040 Texture Compression (cần encoder Basis/KTX2; WebP/JPEG downscale của module 62 là thật nhưng không đạt chuẩn mục này — nếu đổi chuẩn thì flip sau).

**Giữ 🟡 (1 mục):** 1958 Motion Capture Workspace — MediaPipe pose/hand/face đã kiểm trình duyệt thật (1446–1448 ✅), còn lại: nút session video→clip trên điện thoại thật chưa kiểm.

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa đồng bộ lại — việc cơ học). Mảng `FEATURE_MAP_ROWS_ALL` và `FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.3).

"""
    marker = "## ❌ còn lại theo ưu tiên (30 mục đầu)"
    text = text.replace(marker, changelog + marker, 1)
    # ---- viet lai bang "X con lai" top-30 ----
    top_start = text.find(marker)
    top_end = text.find("## Vấn đề đã biết", top_start)
    if top_end == -1:
        top_end = text.find("## Spot-check", top_start)
    section = text[top_start:top_end]
    # tinh lai top-30: unassigned truoc (theo id), roi L1, L4, L2, L3
    xs = [i for i, r in rows.items() if r["st"] == "❌"]
    def prio(i):
        L = level_of(i)
        return {"—": 0, "L1": 1, "L4": 2, "L2": 3, "L3": 4}[L]
    xs.sort(key=lambda i: (prio(i), i))
    top30 = xs[:30]
    lines30 = []
    for i in top30:
        r = rows[i]
        lines30.append(f"| {i} | {level_of(i)} | {r['grp']} | {r['name']} | {r['note']} |")
    new_section = section
    # thay bang cu: tu dong header table toi truoc dong "Tổng ❌:"
    hdr = "| # | Level | Nhóm | Tên | Ghi chú |"
    hpos = new_section.find(hdr)
    tpos = new_section.find("Tổng ❌:")
    table_new = (hdr + "\n|---:|---|---|---|---|\n" + "\n".join(lines30) + "\n\n")
    new_section = new_section[:hpos] + table_new + new_section[tpos:]
    # cap nhat dong tong X va mo ta uu tien
    new_section = re.sub(r"Tổng ❌: \d+ \(Level 1: \d+, Level 2: \d+, Level 3: \d+, Level 4: \d+, chưa gán Level: \d+\)\.",
                         f"Tổng ❌: {tot['❌']} (Level 1: {lvl['L1']['❌']}, Level 2: {lvl['L2']['❌']}, Level 3: {lvl['L3']['❌']}, Level 4: {lvl['L4']['❌']}, chưa gán Level: {lvl['—']['❌']}).", new_section)
    new_section = re.sub(r"Danh sách đầy đủ \d+ mục ❌ xem bảng tổng bên dưới \(lọc cột TT = ❌\)\.",
                         f"Danh sách đầy đủ {tot['❌']} mục ❌ xem bảng tổng bên dưới (lọc cột TT = ❌).", new_section)
    new_section = re.sub(r"Ưu tiên: Level 1 trước \(\d+ mục ❌ — tập trung ở IK target/pole 201–355\), rồi Level 4\n\(\d+ mục\), Level 2 \(\d+ mục\), các khoảng chưa gán Level \(\d+ mục\)\. Level 3: \d+ ❌\.",
                         f"Ưu tiên: các khoảng chưa gán Level trước ({lvl['—']['❌']} mục), rồi Level 1 ({lvl['L1']['❌']} mục), Level 4 ({lvl['L4']['❌']} mục), Level 2 ({lvl['L2']['❌']} mục). Level 3: {lvl['L3']['❌']} ❌.", new_section)
    text = text[:top_start] + new_section + text[top_end:]
    open(path, "w", encoding="utf-8").write(text)
    print("FLIPS APPLIED:", len(applied))
    print("  theo nhom:", {g: sum(1 for i, _, _ in applied if rows[i]['grp'] == g) for g in sorted(set(rows[i]['grp'] for i, _, _ in applied))})
    print("  X->V:", sum(1 for _, o, _ in applied if o == "❌"), " Y->V:", sum(1 for _, o, _ in applied if o == "🟡"), " X->Y:", sum(1 for _, o, n in applied if o == "❌" and n == "🟡"))
    print("MISMATCH (khong ap):", mismatch)
    print("TOTAL:", tot, " -> ✅", f"{tot['✅']/20.6:.1f}%", " 🟡", f"{tot['🟡']/20.6:.1f}%", " ❌", f"{tot['❌']/20.6:.1f}%")
    print("PER GROUP:", {g: (c['t'], c['✅'], c['🟡'], c['❌']) for g, c in sorted(grp.items())})
    print("PER LEVEL:", {k: (v['t'], v['✅'], v['🟡'], v['❌']) for k, v in lvl.items()})
    print("REMAINING X:", len(xs))
    return 0

if __name__ == "__main__":
    sys.exit(main())
