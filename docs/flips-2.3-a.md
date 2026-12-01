# Flips RIGA 2.3 — Nhom A (Bone Factory + Auto-Rig + FK/Pose + IK/FK)

Nguon trang thai: `FEATURE_MAP.md` (2.060 muc; A1 🟡 42, A2 🟡 96).
Vong nay flip **137 muc**: A1 42/42, A2 95/96 (tru 492 — xem muc Luu y).

## File

| File | Dong | Byte | Noi dung |
|---|---|---:|---|
| `js/riga2/64-a1-complete.js` | 1043 | 52.174 | API + UI A1 (truc/space, filter/visibility/selection/color, reset/rebuild, detection, generators, auto setup) |
| `js/riga2/65-a2-complete.js` | 1211 | 65.967 | API + UI A2 (solver rieng, space, realtime, target, pole, limits, chain, FK, controls, pose) |
| `tests/test-64-65-a.mjs` | 887 | 46.342 | 70 test do that bang so (goc/truc, m/mm, so luong) |
| `docs/flips-2.3-a.md` | — | — | File nay |

Khong sua `Rigapro.html`, `FEATURE_MAP.md`, hay file cua builder khac. Khong day GitHub.
Ca 2 module DOC LAP (khong import module khac, theo convention 44), Node-only, khong DOM/three
khi import; chi tao DOM trong `registerA23Panel(root, ctx)` (tra null khi khong co document).
Profile CONTRACT: `pos` tuong doi cha (nhu 27 `profileToSkeleton`); module 64 giai head tuyet doi
qua `profileAbsoluteHeads`, module 65 `solveFk` dung offset tuong doi.

## Ket qua kiem chung

- `node --check` ca 2 module moi: OK.
- `node tests/test-64-65-a.mjs`: **70 passed, 0 failed**.
- `node tests/run-tests.mjs` (harness cu): **89 passed, 0 failed, 0 skipped** — giu 100%.
- `node tests/verify-final.mjs`: **23 passed, 0 failed**.
- 7 FAIL ban dau deu la fixture test sai (target IK ngoai tam voi, nguong smooth sai,
  preset -0.8 khong thoa `< -0.8`, hinge key khong khop ten bone) — da sua test + 1 gia tri
  preset (`tPose` arm_L -0.8 → -0.85), khong sua logic solver.

## Bang flip

| id | Ten | Cu | Moi | Nhom | Bang chung (module/ham/test + so do) |
|---:|---|---|---|---|---|
| 34 | Bone Local Axis | 🟡 | ✅ | A1 | `boneLocalAxes`/`setBoneLocalAxis` — Y doc head→tail, roll xoay X/Z; test: truc giao dot=0, |axis|=1, roll 90° X→Z |
| 35 | Bone World Axis | 🟡 | ✅ | A1 | `boneWorldAxes`/`worldAxisAngleDeg` — tich luy quay cha; test: cung huong 0°, vuong goc 90° |
| 36 | Bone Parent Space | 🟡 | ✅ | A1 | `toParentSpace`/`fromParentSpace` — roundtrip < 1e-9 |
| 37 | Bone Local Space | 🟡 | ✅ | A1 | `toLocalSpace`/`fromLocalSpace`/`boneLocalMatrix` — roundtrip < 1e-9 |
| 46 | Bone Filtering | 🟡 | ✅ | A1 | `filterBones` + `createBoneFilterState`/`applyBoneFilter` (UI state) — test: side L=8, regex ^upper=4, parent hips=3 |
| 48 | Bone Visibility | 🟡 | ✅ | A1 | `setBoneVisibility` + `applyVisibilityToScene` (adapter {visible}) — test: applied 21, hidden 1 |
| 50 | Bone Selection | 🟡 | ✅ | A1 | `createSelectionState`/`selectBoneSel`/`toggleSelectBone`/`selectAllBonesSel`/`selectBonesByFilterSel` — test: all 21, filter L=8 |
| 59 | Bone Color Groups | 🟡 | ✅ | A1 | `createColorGroup`/`assignBoneToColorGroup`/`applyColorGroupsToScene` (adapter material.color.set) — test: applied 3, mau #4da3ff |
| 64 | Skeleton Reset | 🟡 | ✅ | A1 | `snapshotSkeleton`/`resetSkeleton` (ve trang thai da sua, changedBones) + `resetSkeletonToProfile` — test: reset 21, hips [0,0.92,0] |
| 65 | Skeleton Rebuild | 🟡 | ✅ | A1 | `rebuildSkeletonFromLandmarks` (21 xuong, dui 0.42m) + `rebuildSkeletonFromMeshBounds` (heightM 1.8, ≥15 xuong) |
| 71 | Auto Character Detection | 🟡 | ✅ | A1 | `detectCharacter` — ti le bbox+parts; test: score 1.0, heightM 1.8, headRatio 0.133, limbCount 4 (khong phai AI) |
| 72 | Human Body Detection | 🟡 | ✅ | A1 | `detectHumanBody` — 4 check ti le; test: score 1.0, legRatio 0.483, isHuman true (khong phai AI) |
| 90 | Thigh Detection | 🟡 | ✅ | A1 | `measureThigh` — |hip→knee|; test: 0.42m 2 ben, doi xung 0.0mm |
| 94 | Toe Detection | 🟡 | ✅ | A1 | `measureToe` — vi tri + confidence; test: measured 0.8, suy tu ankle 0.5 |
| 97 | Joint Orientation Estimation | 🟡 | ✅ | A1 | `estimateJointOrientation` — hinge truc do tu huong xuong + dot vs profile; test: |direction|=1, hingeDot=1 |
| 98 | Body Axis Detection | 🟡 | ✅ | A1 | `detectBodyAxis` — tam bbox do that; test: centerX/Z 0, heightM 1.8, groundY 0 |
| 99 | Root Position Detection | 🟡 | ✅ | A1 | `detectRootPosition` — hipsCenter + min.y; test: root [0,0,0] |
| 105 | Generate Animation Skeleton | 🟡 | ✅ | A1 | `generateAnimationSkeleton` — 21 xuong + 9 clip (co Walk) |
| 106 | Generate Deform Skeleton | 🟡 | ✅ | A1 | `generateDeformSkeleton` — 21 xuong role deform |
| 107 | Generate Control Skeleton | 🟡 | ✅ | A1 | `generateControlSkeleton` — 22 (21 CTRL_ + CTRL_root) |
| 108 | Generate Mechanism Skeleton | 🟡 | ✅ | A1 | `generateMechanismSkeleton` — 4 (pole tu ikChains) |
| 109 | Generate Helper Skeleton | 🟡 | ✅ | A1 | `generateHelperSkeleton` — 8 twist helper tay/chan |
| 112 | Generate Neck Chain | 🟡 | ✅ | A1 | `generateNeckChain(profile, 2)` — 3 xuong, neck_2 giua y=1.505 |
| 119 | Generate Roll Bones | 🟡 | ✅ | A1 | `generateRollBones` — chain tay 3 xuong × 2 roll = 4, rollDeg tang |
| 122 | Generate Master Controls | 🟡 | ✅ | A1 | `generateMasterControls` — 3 (MASTER/CTRL_root/CTRL_hips tai [0,0.92,0]) |
| 123 | Generate Global Controls | 🟡 | ✅ | A1 | `generateGlobalControls` — 5 (master + move/rot) |
| 126 | Generate Foot Controls | 🟡 | ✅ | A1 | `generateFootControls` — 4 (foot/toe 2 ben) |
| 127 | Generate Body Controls | 🟡 | ✅ | A1 | `generateBodyControls` — 3 (hips/spine/chest) |
| 128 | Generate Head Controls | 🟡 | ✅ | A1 | `generateHeadControls` — 2 (neck/head) |
| 129 | Generate Shoulder Controls | 🟡 | ✅ | A1 | `generateShoulderControls` — 2 |
| 130 | Generate Elbow Controls | 🟡 | ✅ | A1 | `generateElbowControls` — 2 (lowerArm = khop khuyu) |
| 131 | Generate Knee Controls | 🟡 | ✅ | A1 | `generateKneeControls` — 2 (lowerLeg = khop goi) |
| 132 | Generate Toe Controls | 🟡 | ✅ | A1 | `generateToeControls` — 2 |
| 134 | Generate Deformation Helpers | 🟡 | ✅ | A1 | `generateDeformationHelpers` — 8, kind deformation-helpers |
| 181 | Auto IK Setup | 🟡 | ✅ | A1 | `autoIkSetup` — 1 ham: 4 chain + 4 target + 4 pole; IK_hand_L [-0.99,1.41,0] |
| 182 | Auto FK Setup | 🟡 | ✅ | A1 | `autoFkSetup` — 21 control FK, mode fk |
| 183 | Auto IK/FK Controls | 🟡 | ✅ | A1 | `autoIkFkControls` — blend/snap + ca 2 mode, tong 25 |
| 184 | Auto Pole Vector Setup | 🟡 | ✅ | A1 | `autoPoleVectorSetup` — pole tinh tu tu the that, offset ≥0.15m, 4 pole |
| 185 | Auto Foot Controls | 🟡 | ✅ | A1 | `generateFootControls` — nhu 126 (4 control chan) |
| 187 | Auto Spine Controls | 🟡 | ✅ | A1 | `generateSpineControls` — 2 (spine/chest) |
| 188 | Auto Shoulder Controls | 🟡 | ✅ | A1 | `generateShoulderControls` — nhu 129 (2 control vai) |
| 199 | Symmetry-Based Rig | 🟡 | ✅ | A1 | `measureSymmetryRig` — do doi xung L/R that; test: maxErr 0.0mm symmetric, lech co tinh 50mm → false |
| 203 | Three-Bone IK | 🟡 | ✅ | A2 | `solveThreeBoneIk` — 4 diem/3 doan; test: error < 1mm, 2 goc khop (0,180) |
| 204 | Multi-Bone IK | 🟡 | ✅ | A2 | `solveMultiBoneIk` — N diem; test: 5 diem error < 1mm, 3 goc khop |
| 205 | Full Chain IK | 🟡 | ✅ | A2 | `solveFullChainIk` — fullChain=true; test: error < 1mm |
| 206 | Partial Chain IK | 🟡 | ✅ | A2 | `solvePartialChainIk` — giai doan 1..3, ghep lai; test: diem 0 giu nguyen, error < 1mm |
| 210 | Numerical IK | 🟡 | ✅ | A2 | `solveNumericalIk` — fabrik/ccd theo settings; test: fabrik < 1mm, ccd < 2mm |
| 211 | Iterative IK | 🟡 | ✅ | A2 | `solveIterativeIk` — lich su error tung vong; test: converged, error giam dan |
| 216 | Position-Based IK | 🟡 | ✅ | A2 | `solvePositionIk` (FABRIK) — test: error < 1mm |
| 217 | Rotation-Based IK | 🟡 | ✅ | A2 | `solveRotationIk` (CCD) — test: error < 2mm, 3 goc xoay khop |
| 219 | Local Space IK | 🟡 | ✅ | A2 | `solveLocalSpaceIk` + `createIkSpaceFrame` — test: error < 1mm, frame roundtrip < 1e-9 |
| 220 | World Space IK | 🟡 | ✅ | A2 | `solveWorldSpaceIk` — test: error < 1mm |
| 221 | Parent Space IK | 🟡 | ✅ | A2 | `solveParentSpaceIk` — test: error < 1mm |
| 223 | Real-Time IK | 🟡 | ✅ | A2 | `createRealtimeIk` — step() moi frame; test: 3 frame, lastError < 1mm |
| 224 | Offline IK Baking | 🟡 | ✅ | A2 | `bakeIkToClipOffline` — bake duong target → clip; test: 3 frame, allConverged, maxError < 1mm |
| 235 | Snap IK Target | 🟡 | ✅ | A2 | `snapIkTargetToJoint` — test: movedM do that, target = vi tri khop |
| 236 | Reset IK Target | 🟡 | ✅ | A2 | `resetIkTarget` — ve home; test: reset=true, position = home |
| 242 | Target Space | 🟡 | ✅ | A2 | `convertTargetSpace` — test: doi frame roi doi lai = goc (< 1e-9) |
| 245 | Target Blending | 🟡 | ✅ | A2 | `blendIkTargets` — test: t=0.5 midpoint [0,1.5,0] |
| 250 | Target Animation | 🟡 | ✅ | A2 | `keyframeIkTarget`/`sampleIkTargetKeys` — test: sample t=0.5 midpoint + weight 0.5 |
| 255 | Pole Angle | 🟡 | ✅ | A2 | `poleAngleDeg` — test: thang 180°, vuong 90° |
| 256 | Pole Direction | 🟡 | ✅ | A2 | `poleDirectionVec` — test: |v|=1, pole sau lung → [0,0,-1] |
| 259 | Pole Alignment | 🟡 | ✅ | A2 | `poleAlignment` — test: pole trong mat phang gap → 0°, aligned; pole lech → > 5° |
| 262 | Auto Pole Placement | 🟡 | ✅ | A2 | `autoPolePlacement` — tinh tu tu the; test: offset ≥ 0.15m |
| 263 | Elbow Pole Control | 🟡 | ✅ | A2 | `elbowPoleControl` — control object rieng tay; test: kind elbow-pole, position dung |
| 264 | Knee Pole Control | 🟡 | ✅ | A2 | `kneePoleControl` — control object rieng chan; test: kind knee-pole |
| 268 | Pole Vector Reset | 🟡 | ✅ | A2 | `resetPoleVector` — test: reset=true, ve home |
| 269 | Pole Vector Mirror | 🟡 | ✅ | A2 | `mirrorPoleVector` — test: YZ flip x -0.6 → +0.6 |
| 276 | Maximum Iterations | 🟡 | ✅ | A2 | `createIkSolverSettings` + `ikSolverSettingsSpec` (UI spec) — test: mac dinh 10/0.001, spec 4 muc |
| 277 | Solver Precision | 🟡 | ✅ | A2 | `createIkSolverSettings` (tolerance) + spec 'Solver Precision' — test: throw khi tolerance=0 |
| 278 | Position Tolerance | 🟡 | ✅ | A2 | `createIkSolverSettings` (positionTolerance) + spec 'Position Tolerance (m)' — test: mac dinh 0.001 |
| 283 | Bone Length Preservation | 🟡 | ✅ | A2 | `verifyBoneLengthPreservation` — test: FABRIK maxErr < 1mm, preserved=true |
| 284 | Chain Weight | 🟡 | ✅ | A2 | `ikChainWeight` — test: w=0 rest, w=1 solved, w=0.5 midpoint |
| 287 | Chain Lock | 🟡 | ✅ | A2 | `createIkChainLock`/`applyIkChainLock` — test: locked → pose nghi |
| 288 | Chain Rotation Lock | 🟡 | ✅ | A2 | `createIkChainRotationLock`/`applyIkChainRotationLock` — test: khoa khop 1, khop 2 tu do |
| 290 | Chain Scale Control | 🟡 | ✅ | A2 | `scaleIkChain` — test: factor 2, tong 0.6 → 1.2m |
| 291 | Limit X Rotation | 🟡 | ✅ | A2 | `clampAxisRotation` truc X — test: kep ve [-120,120] |
| 292 | Limit Y Rotation | 🟡 | ✅ | A2 | `clampAxisRotation` truc Y — test: cung ham, kep dung truc |
| 293 | Limit Z Rotation | 🟡 | ✅ | A2 | `clampAxisRotation` truc Z — test: 150° → 120°, clamped=true |
| 294 | Limit Joint Angle | 🟡 | ✅ | A2 | `clampJointAngle` — test: elbow 20° → 35° (min) |
| 295 | Limit Elbow Angle | 🟡 | ✅ | A2 | `clampElbowAngle` — test: 20° → 35°, 200° → 180° (gap toi da 145°) |
| 296 | Limit Knee Angle | 🟡 | ✅ | A2 | `clampKneeAngle` — test: 10° → 45°, 200° → 180° (gap toi da 135°) |
| 297 | Limit Shoulder Rotation | 🟡 | ✅ | A2 | `clampShoulderRotation` — test: 150° → 120° |
| 298 | Limit Hip Rotation | 🟡 | ✅ | A2 | `clampHipRotation` — test: 150° → 120° |
| 299 | Limit Wrist Rotation | 🟡 | ✅ | A2 | `clampWristAngle` — test: 80° → 70° |
| 300 | Limit Ankle Rotation | 🟡 | ✅ | A2 | `clampAnkleAngle` — test: -50° → -45° |
| 301 | Limit Twist | 🟡 | ✅ | A2 | `limitTwistDeg` — test: ±20° → ±15° |
| 304 | Prevent Bone Collapse | 🟡 | ✅ | A2 | `preventBoneCollapse` — test: 2 diem trung → day ra 0.01m, fixedSegments=1 |
| 305 | Prevent Overextension | 🟡 | ✅ | A2 | `preventOverextension` — test: target 5m → clamp ve maxReach 0.6m |
| 306 | Preserve Bone Length | 🟡 | ✅ | A2 | `verifyBoneLengthPreservation` (nhu 283) — test: perSegmentMm, preserved=true |
| 308 | Maintain End Effector | 🟡 | ✅ | A2 | `maintainEndEffector` — test: end error < 1mm, maintained=true |
| 310 | Maintain Pole Direction | 🟡 | ✅ | A2 | `maintainPoleDirection` — test: deviationDeg huu han, so voi pole |
| 318 | Foot IK | 🟡 | ✅ | A2 | `solveFootIk` — chain chan 4 diem; test: footPlanted=true, ankleAngle huu han |
| 320 | Shoulder IK | 🟡 | ✅ | A2 | `solveShoulderIk` — test: aim > 0°, tra Euler 3 truc |
| 322 | Multi-Arm IK | 🟡 | ✅ | A2 | `solveMultiArmIk` — test: 2 chain, allConverged, maxError < 1mm |
| 323 | Multi-Leg IK | 🟡 | ✅ | A2 | `solveMultiLegIk` — test: 2 chain chan, allConverged |
| 332 | Reach Target IK | 🟡 | ✅ | A2 | `reachTargetIk` — test: trong tam margin > 0; ngoai tam clamp ve maxReach 0.6m |
| 345 | IK Animation Baking | 🟡 | ✅ | A2 | `bakeIkAnimationToClip` — bake theo frame → tracks; test: 3 track khop, 3 frame |
| 346 | IK Motion Blending | 🟡 | ✅ | A2 | `blendIkMotion` — test: t=0.5 midpoint vi tri |
| 350 | IK Loop Animation | 🟡 | ✅ | A2 | `loopIkTargetAnimation` — test: loop kin 0mm closed=true; loop ho 100mm closed=false |
| 352 | IK Smoothing | 🟡 | ✅ | A2 | `smoothIkTargetKeys` — test: keys diu maxMove ≤ 0.1m, diem thang hang khong doi |
| 354 | IK Pose Presets | 🟡 | ✅ | A2 | `ikPosePresets`/`applyIkPosePreset` — 6 preset; test: handsUp y > 1.8, tPose x -0.85 |
| 356 | FK Solver | 🟡 | ✅ | A2 | `solveFk` — FK that tra world pos/rot; test: identity hand_L [-0.99,1.41,0]; xoay -45/-30 → [-0.775,1.782] ±0.01 |
| 358 | FK Bone Translation | 🟡 | ✅ | A2 | `fkTranslateBone` — test: pos cong don [0,0.1,0] × 2 = [0,0.2,0] |
| 359 | FK Bone Scaling | 🟡 | ✅ | A2 | `fkScaleBone` — test: scale 1.5 |
| 360 | FK Parent Transform | 🟡 | ✅ | A2 | `fkParentTransform` — test: cha 90° + con 0° = 90°; +45° = 135° |
| 361 | FK Child Transform | 🟡 | ✅ | A2 | `fkChildTransform` — test: dich upperArm_L keo 3 xuong (upper/lower/hand) |
| 362 | FK Hierarchy | 🟡 | ✅ | A2 | `fkHierarchy` — test: 1 root (hips), 21 xuong, maxDepth 6 |
| 363 | FK Rotation Propagation | 🟡 | ✅ | A2 | `fkRotationPropagation` — test: propagated 21, lowerArm world -75° |
| 376 | FK Shoulder Control | 🟡 | ✅ | A2 | `buildFkControlSet` — shoulder_L shape sphere |
| 377 | FK Upper Arm Control | 🟡 | ✅ | A2 | `buildFkControlSet` — upperArm_L shape circle |
| 378 | FK Forearm Control | 🟡 | ✅ | A2 | `buildFkControlSet` — lowerArm_L shape square |
| 379 | FK Wrist Control | 🟡 | ✅ | A2 | `buildFkControlSet` — hand_L (co tay) shape arrow |
| 380 | FK Hand Control | 🟡 | ✅ | A2 | `buildFkControlSet` — hand_L shape arrow |
| 382 | FK Chest Control | 🟡 | ✅ | A2 | `buildFkControlSet` — chest shape square |
| 383 | FK Spine Control | 🟡 | ✅ | A2 | `buildFkControlSet` — spine shape square |
| 384 | FK Neck Control | 🟡 | ✅ | A2 | `buildFkControlSet` — neck shape sphere |
| 385 | FK Head Control | 🟡 | ✅ | A2 | `buildFkControlSet` — head shape sphere |
| 386 | FK Hip Control | 🟡 | ✅ | A2 | `buildFkControlSet` — hips shape sphere |
| 387 | FK Thigh Control | 🟡 | ✅ | A2 | `buildFkControlSet` — upperLeg_L shape circle |
| 388 | FK Knee Control | 🟡 | ✅ | A2 | `buildFkControlSet` — lowerLeg_L (goi) shape square |
| 389 | FK Shin Control | 🟡 | ✅ | A2 | `buildFkControlSet` — lowerLeg_L (shin) shape square |
| 390 | FK Ankle Control | 🟡 | ✅ | A2 | `buildFkControlSet` — foot_L (co chan) shape arrow |
| 391 | FK Foot Control | 🟡 | ✅ | A2 | `buildFkControlSet` — foot_L shape arrow |
| 392 | FK Toe Control | 🟡 | ✅ | A2 | `buildFkControlSet` — toe_L shape circle |
| 393 | FK Root Control | 🟡 | ✅ | A2 | `buildFkControlSet` — CTRL_root rieng (sphere, target hips) + 21 control = 22 |
| 405 | Rotation Pivot | 🟡 | ✅ | A2 | `applyRotationPivot`/`fkRotationPivotApply` — test: [1,0,0] quanh goc 90° → [0,1,0] |
| 453 | IK/FK Matrix Matching | 🟡 | ✅ | A2 | `matchIkFkMatrices` — test: giong nhau 0mm matched; lech 10mm (hand_L) matched=false |
| 497 | Match Current Pose | 🟡 | ✅ | A2 | `matchCurrentPose` — test: frame 5, boneCount 2, deep copy |
| 1161 | Pose Mode | 🟡 | ✅ | A2 | `createPoseModeState`/`setPoseMode` — mode 'pose' rieng; test: fk→pose, previous=fk |
| 1166 | Select All Bones | 🟡 | ✅ | A2 | `selectAllBonesSel` (65) — test: all 21 |
| 1168 | Select Parent | 🟡 | ✅ | A2 | `selectParentBone` — test: upperArm_L → shoulder_L; hips → hasParent=false |
| 1169 | Select Children | 🟡 | ✅ | A2 | `selectChildrenBones` — test: hips → 3 con (spine/upperLeg_L/R) |
| 1170 | Select Similar Bones | 🟡 | ✅ | A2 | `selectSimilarBones` — test: side L=8, type upperArm=2 |
| 1179 | Pose Duplicate | 🟡 | ✅ | A2 | `duplicatePose` — test: copy sau, deep copy, throw khi trung ten |
| 1198 | Pose Local Adjustment | 🟡 | ✅ | A2 | `poseLocalAdjustment` — test: local -45°+10° = -35° |
| 1199 | Pose Global Adjustment | 🟡 | ✅ | A2 | `poseGlobalAdjustment` — test: world -35°+10° = -25°, local -25° (cha identity) |

## Luu y / gioi han con lai

- **492 Bake FK to IK — KHONG lam, giu 🟡.** FEATURE_MAP.md ghi 492 la 🟡, nhung task vong nay
  liet ke 492 trong danh sach muc ❌ khong lam (thuoc builder khac). Ton trong lenh skip cua
  parent: khong flip 492. Parent can xac nhan lai trang thai that cua 492 (🟡 theo map hay ❌).
- Detection 71/72 la do ti le hinh hoc tu bbox + parts, KHONG phai nhan dien AI tu anh/video
  (muc 73–76 ❌ thuoc builder khac).
- Rebuild tu mesh (65) dung landmark da do / bbox+parts; khong tu suy topology mesh (117/135 ❌).
- Multi-arm/multi-leg (322/323) giai tung chain doc lap, root moi chain ghim co dinh; khop chung
  giua 2 chain KHONG giai lien ket (nhu module 44).
- Real-time IK (223) la `step()` giai moi frame theo yeu cau; module thuan khong tu chay
  requestAnimationFrame — panel/integrator goi `step()` moi frame.
- Panel UI (`registerA23Panel`) chua duoc tich hop vao `Rigapro.html` (khong sua file do theo
  lenh) — integrator goi `registerA23Panel(root, {profile, meshBounds, landmarks})` sau khi nap
  2 module. Chua kiem tren trinh duyet that / dien thoai (chi Node).
- `applyJointLimitsToChain` kep goc bang cach xoay doan sau khop (giu do dai doan); cac diem sau
  duoc dich theo — goc sau kep dung ±0.5° nhung vi tri tuyet doi cua effector co the lech
  khoi target goc (tra ve that qua `clampedJoints`, khong gia vo converged).

