# RIGA 2.0 — IK/FK Rig & Procedural Animation Studio

> Viết tiếp RIGA 1.0 theo hướng **IK/FK, chỉnh xương, animation procedural** cho
> human / quadruped / monster / non-human. Three.js **r187** (pinned qua
> importmap `three@0.187.0`), Blender **5.1** (addon Python). Giao diện dark Pro
> kế thừa riga1, gọn hơn, responsive điện thoại.
>
> **Mọi clip đều là procedural (tự sinh bằng code) — KHÔNG gọi là mocap.**
> Demo rig là **rigid-segment** như riga1 (xương + đoạn cứng) — **KHÔNG phải
> skinned mesh, KHÔNG có skin weight thật.**

## 1. Hướng mới so với RIGA 1.0

| RIGA 1.0 | RIGA 2.0 |
|---|---|
| 1 demo rig humanoid ~20 xương, pose tay bằng Transform | 6 body plan (human, quadruped, monster, chibi, reptile, spider) + profile schema chung (CONTRACT.md) |
| Không có IK | Two-bone IK + FABRIK + CCD (09), IK/FK blend 0..1 + snap không lệch tư thế ≤ 2° (10), pole target (12) |
| Không đo landmark | Đo landmark từ bounds (07) + đặt xương Auto-Rig (08) |
| Clip pose ghi tay | 18+ clip procedural: Idle/Walk/Run/Attack/Thrust/Slash/Jump/Hurt/Death/Slam/Roar/TailSwipe/Gallop/Pounce/Waddle/Slither/SpiderWalk (13–17) |
| Không làm mượt | Catmull-Rom smoothing + bake + secondary motion đuôi/tai/sừng (18) |
| Không retarget | Retarget giữa các plan + phát hiện đảo trái/phải (19) |
| Không validate | Đo góc khớp, travel cổ tay/bàn chân, bắt clip limb-dead (20) |
| Không có Blender addon | Addon Blender 5.1: armature + IK + pole + IK_FK + Idle procedural (25) |
| Test tay | Harness test Node 26: 89 test, chạy không cần trình duyệt |

## 2. Module 01–79 làm gì

Tất cả module thuần ở `js/riga2/`, ES module, 1 file 1 trách nhiệm, header ghi rõ
giới hạn. Module thuần (01–11, 13–21) **không import DOM, không import `three`**
(trừ 21 nhận THREE qua tham số); UI chỉ ở 22, 23. Module 44–61 là vòng 2.2
(2026-12-02). Module 62–70 là vòng 2.3 (export-texture, timeline-mocap,
a1/a2-complete, cdg-complete + cdg-ui, ikfk-global, mesh-topology,
limits-23) + sửa module 47/48/53. Module 71–75 là vòng 2.4
(basis-ktx2, mesh-rig + ai-rig, motion-ai, render-preview, multi-monitor)
+ sửa module 53/07/62 (xem §2.4). Module 76–79 là pha IK/FK mở rộng của
vòng 2.4, **ngoài 2.060 mục** (9 solver IK, FK mở rộng, IK↔FK match đo được,
đo reachability/góc/cảnh báo/preset — xem §2.5). Trạng thái dưới đây đo lúc nhóm E bàn giao (2026-12-01 ~23:55 +07) — các module 01–24 do các nhóm khác
giao song song, nhóm E chỉ kiểm lại bằng harness 26 (97 passed, 0 failed — gồm 8 check mới cho module 76–79).

| # | File | Làm gì |
|---|---|---|
| 01 | `01-core-state.js` | State thuần: profile đang dùng, mode FK/IK + ikBlend, clip đang phát, thời gian, xương đang chọn, pose map. Setter trả state mới, không mutate. |
| 02 | `02-math-pose.js` | Toán thuần trên mảng số: vec3, Euler (độ, XYZ) ↔ quaternion, slerp, clamp, nội suy góc qua wrap 360°, clone/lerp pose map. Pure, không mutate input. |
| 03 | `03-profiles-human.js` | Profile human: 21 xương, cao 1,8 m. Export `PROFILE` + `getProfile()` + `boneMap()` + `validateProfile()`. Clips: Idle, Walk, Run, Attack, Jump, Hurt, Death, Thrust, Slash. |
| 04 | `04-profiles-quadruped.js` | Profile quadruped: 23 xương, cao 0,9 m. Clips: Idle, Walk, Run, Gallop, Pounce, Hurt, Death. |
| 05 | `05-profiles-monster.js` | Profile monster: 38 xương, cao 2,4 m (+ đuôi, sừng, hàm). Clips: Idle, Walk, Run, Attack, Slam, Roar, TailSwipe, Hurt, Death. |
| 06 | `06-profiles-nonhuman.js` | 3 profile nonhuman: chibi (19 xương, 1,0 m), reptile (23 xương, 0,45 m), spider (21 xương, 0,45 m). `validateProfile(profile)` nhận profile làm đối số, có `validateAll()`. |
| 07 | `07-measure-landmarks.js` | `measureLandmarks(meshBounds)` → `{heightM, shoulderY, hipY, landmarks, warnings[]}` từ bounding box + từng part (head/torso/arm_L/leg_L…). **2.2: sửa tận gốc lệch dấu L/R** — thêm `sideSign`/`SIDE_SIGN = {L: −1, R: 1}`, `_L` luôn ở −X (test hồi quy `tests/test-07-regression.mjs` 35/0). **2.4: thêm `boundsFromVertices(positions)`** — bbox đo từ vertex thật (min/max + kiểm NaN + chiều cao > 0); không đổi chữ ký/hành vi cũ (hồi quy 07 vẫn 35/0). |
| 08 | `08-autorig-place.js` | `placeBones(profile, landmarks)` + `autoRig(profile, meshBounds)` = measure (07) + place một bước; chuẩn hoá chiều cao về `profile.heightM`; xương không có landmark giữ vị trí profile + warning, không đoán mò. |
| 09 | `09-ik-solver.js` | `solveTwoBone(root, mid, end, target, pole, lenA, lenB)` → `{midPos, endPos, reachable, clamped, elbowAngleDeg}`; `fabrik()`; `ccd()`. Toán thuần. |
| 10 | `10-ikfk-blend.js` | `blendIkFk(fkPose, ikPose, t)` nội suy Euler theo t 0..1; `ikToFk(chain, target, pole, lengths)` và `fkToIk(pose, chain)` — **chú ý thứ tự đối số: `fkToIk(pose, chain)`**, snap trả `{pose, maxDeviationDeg}` (≤ 2° mới đạt). |
| 11 | `11-fk-edit.js` | `setBoneRoll`, `setBoneLength`, `renameBone(pose, old, new, profile?)` (trả `{pose, profile}`), `mirrorPose`, `normalizeTPose(profile)`, `rotateBone` — làm việc trên pose map, không mutate input. |
| 12 | `12-controls.js` | Control thuần (dữ liệu, không DOM): `createIkTarget`, `createPoleTarget`, `createControlSet(profile)`, `moveIkTarget` / `movePoleTarget`, `getControlState` (deep copy) / `setControlState`. |
| 13 | `13-clip-idle-walk-run.js` | Clip procedural humanoid 2 chân: `buildIdleClip`, `buildWalkClip`, `buildRunClip` (+ `CLIPS`, `listClips`). Idle/Walk/Run lặp được (mẫu cuối ≈ mẫu đầu < 2°). |
| 14 | `14-clip-attack.js` | `buildAttackClip`, `buildThrustClip`, `buildSlashClip`, `buildJumpClip`, `buildHurtClip`, `buildDeathClip`. Attack/Jump/Hurt/Death chạy 1 lần, không cần loop. |
| 15 | `15-clip-monster.js` | Clip monster: `buildSlamClip`, `buildRoarClip`, `buildTailSwipeClip`. |
| 16 | `16-clip-quadruped.js` | Clip quadruped: `buildGallopClip`, `buildPounceClip`, `buildWalkQuadrupedClip`. |
| 17 | `17-clip-nonhuman.js` | Clip nonhuman: `buildWaddleClip` (chibi), `buildReptileSlitherClip`, `buildSpiderWalkClip`. |
| 18 | `18-smoothing-secondary.js` | `catmullRomSmooth(values, times, opts)` (giữ 2 đầu mút), `bakeClip(clip, fps)`, `addSecondaryMotion(clip, profile, {tailLag, earLag})` — trễ pha đuôi/tai/sừng. |
| 19 | `19-retarget.js` | `buildBoneMap(src, dst)`, `retargetClip(clip, src, dst)` (đổi tên track + scale biên độ theo tỉ lệ xương/chiều cao), `checkLeftRight(map)` phát hiện đảo L/R, `retargetPose`. |
| 20 | `20-validate-deform.js` | `jointAngleDeg`, `hingeTwistDeg`, `travelDistance`, `validateClip(clip, profile)` → `{ok, flags[], wristTravelM, footTravelM, tailTravelM, jointRanges}`. Quy tắc: travel cổ tay/bàn chân ≈ 0 trên clip phải cử động tay/chân = FAIL (limb-dead); góc khuỷu/gối vượt hinge limit = flag; twist > 15° = flag. Chuỗi chi lấy từ `profile.ikChains` (không chỉ tên human) — xem mục 9 về giới hạn hinge non-human. |
| 21 | `21-export-glb.js` | `plainClipToThreeClip(THREE, clip)`, `threeClipToPlain(clip)`, `exportGlb(THREE, GLTFExporter, root, clips)`, `validateExportedGlb(buffer)`. THREE/Exporter nhận qua tham số, không import cứng. Euler ↔ quaternion theo XYZ chuẩn three.js. **2.2: sửa bug track `.hips.quaternion`** (dấu chấm đầu làm three r187 `PropertyBinding` không bind được → clip procedural xuất GLB 0 channel, không cử động; nay tên track không dấu chấm, xuất 15 channel, test `tests/test-21-regression.mjs` 7/0). |
| 22 | `22-ui-ikfk.js` | Panel IK/FK cho `riga2.html`: `buildIkFkPanel(document, state, callbacks)` (slider blend, nút IK↔FK, nút snap FK từ IK), `updateIkFkPanel`. Chỉ tạo DOM khi được gọi; thiếu callback thì no-op. |
| 23 | `23-ui-profiles.js` | Panel plan + clip: `buildProfilePanel(document, profiles, callbacks)`, `buildClipList(document, clips, onSelect)`, `updateProfilePanel`, `normalizeProfiles`. Chỉ tạo DOM khi được gọi. |
| 24 | `24-demo-rigs.js` | `buildDemoRigData(profileId)` (dữ liệu thuần), `buildDemoRig(THREE, profileId)` → `THREE.Group`, `DEMO_PROFILES`. Rigid-segment: capsule + sphere khớp trên `THREE.Bone` — không skin, không weight. |
| 25 | `25-blender-addon.py` | **Blender 5.1 addon/script Python** (nhóm E) — xem mục 6. **2.2: lên 3.463 dòng** (v2.2.0, thêm operator `riga2.export_fbx` + F.7), test `tests/test-25-f.py` 106/0, smoke Blender 5.1.2 headless PASS. |
| 26 | `26-tests.js` + `run-tests.mjs` | **Harness test Node** (nhóm E) — xem mục 5. |
| 44 | `44-ik-advanced.js` | IK target nâng cao: `solveMultiTarget`, `solveWeightedIk`, `solveHierarchicalIk`, `solvePositionRotationIk`, `createIkTargetAdvanced` (offset/weight/influence/rotationDeg/scale/space), `createIkSettings` (tolerance/stretch), `solveIkDebug`, keyframe target/weight, target path. |
| 45 | `45-pole-advanced.js` | Pole vector nâng cao: `autoPolePlacement`, `detectPoleFlip`/`correctPoleFlip`, `shoulderPole`/`wristPole`, lock/rotate/delete pole, keyframe pole. |
| 46 | `46-ik-constraints.js` | IK constraints: `applyJointLimitsToChain`, `applyStretch`, `preventJointFlip`, `preventOverextension`, `clampWristAngle`/`clampAnkleAngle`, `preserveJointOrientation`, `chainInfluence`. |
| 47 | `47-ik-special.js` | IK đặc biệt: `solveSpineIk`/`solveFlexibleSpineIk`/`solveSplineIk`/`solveTailIk`/`solveTentacleIk`/`solveRopeIk`, `solveGroundContactIk`/`solveFootPlantIk`/`solveHandPlantIk`/`solveWallContactIk`, `solveTwoHandWeaponIk`, `solveObjectGrabIk`, `solveLookAtIk`, `solveBalanceIk`, `solveNeckHeadIk`, `solveFingerIk`, `solveToeIk`, `solveWholeBodyIk`, `createIkAnimationLibrary`, `bakeIkToClip`. `mocapIkCorrection()` trả `available:false` (cần mocap thật). |
| 48 | `48-weight-brush.js` | Brush vẽ weight theo chuột: `createWeightBrushSession`, `paintWeightsAtPoint` (raycast thật, world→local qua nghịch đảo `matrixWorld`), normalize, mirror, spacing/accumulation/stabilization/smoothing, pressure (`sizeDynamics`). |
| 49 | `49-constraint-playback.js` | Constraint nối vào playback: `bakeConstrainedClip` (materialize `positions` cho track xoay-only, tạo track cho xương bị constraint nhưng không có trong clip), `measureConstraintEffect`. Chỉ clip procedural. |
| 50 | `50-secondary-playback.js` | Secondary áp vào playback: `bakeSecondaryPlayback` (đuôi/tóc/vải rung theo clip). |
| 51 | `51-ground-contact.js` | Ground contact: `solveGroundContact` (Walk foot slide 0,858→0,0134 m/bước). |
| 52 | `52-profile-fixes.js` | Profile fixes: `fixQuadrupedRest` (hind feet −0,05/−0,02 m → 0,0 m), `fixNonhumanFrontLegHinge` (dấu gập +1), `applyProfileFixes`. |
| 53 | `53-mocap-mediapipe.js` | Video import + pose detection qua MediaPipe CDN: `createVideoMocapSession`, `jointFramesToClip`, frame extraction, missing-joint recovery, confidence. **2.3: đã kiểm trình duyệt thật** (Pose 20/20 frame, 33/33 landmark, mean vis 0,951; Hand 21; Face 478 + 52 blendshape). **2.4: session mobile** — `runVideoMocapSession` (% + tên bước + Hủy thật + lỗi `.mov` có hướng dẫn iPhone + tải `.mocap.json`), `sessionProgress`/`formatSessionStatus`/`validateVideoFileForMocap`/`buildClipFromFrames`; test `tests/test-53-mobile.mjs` 19/0; giữ 🟡 (1958) vì cần kiểm nút session trên điện thoại thật. **2.4 (sửa lúc tích hợp, probe thật): warm-up landmarker trước session** — lần detect đầu (delegate GPU) tốn 33,7 s trên VM trong khi video chỉ 10 s nên session cũ chỉ thu được 1 frame; nay pause + seek về 0 + detect warm-up 1 lần (bỏ kết quả) rồi mới phát + tạo session, thu được 6 frame trên VM (mỗi detect sau ~1,9 s do SwiftShader; trên điện thoại có GPU thật sẽ nhanh hơn nhiều). |
| 54 | `54-text-anim.js` | Text-to-animation procedural mở rộng: `textToClip` (16 prompt mẫu: võ/múa/đánh kiếm/chạy/nhảy…), ghi rõ procedural, không phải AI model. |
| 55 | `55-motion-cleanup.js` | Motion cleanup: `cleanupClip` (jitter removal, foot locking, smoothing, root motion, missing frame recovery — đo before/after). |
| 56 | `56-facial-measure.js` | Facial measure: `generateFacialChains`, `buildFacialRigTree`, blink aperture, jaw angle, lip seal/funnel/roll, facial weight/deformation report. |
| 57 | `57-hand-finger.js` | Hand/finger: `detectHand`/`detectFingers`, `solveFingertipIK` (CCD, residual 2,3 mm), `fkFingerControl`, `twoHandedWeaponIK`, `handPlanting`, `fingerMapping`, hand contact/weight/skin validation. |
| 58 | `58-facial-expr.js` | Facial expression: `buildBlinkClip` (2 chớp/6 s), `textToLipSyncClip` (hello → 4 viseme, procedural — KHÔNG phải audio lip sync), `buildFacialTimeline`, `expressionCurve`. `audioLipSyncStatus()` trả `{ok:false}`. |
| 59 | `59-retarget-measure.js` | Retarget quality: `measureRetargetError`, `measureEffectorError`, `hybridIkFkRetarget` (cải thiện 57,8%), `retargetPreviewAtFrame`. |
| 60 | `60-timeline-tracks.js` | Timeline tracks: `createTimelineTrack` (ik/fk/weight/event/controller/scale/curves), `createIkFkTransitionTrack`/`createIkFkCurve`/`measureSwitchJump` (maxStep 7,22° < 10°), `removeKey`, `sampleTimelineTrack`. |
| 61 | `61-export-verify.js` | Export verify + project: `checkShapeKeysInGlb`/`checkMaterialsInGlb`/`checkTexturesInGlb`, `serializeProject`/`deserializeProject` (5060/5060 field), `autosaveProject`/`recoverAutosave`, pose/clip library (sai số 0°). |
| 62 | `62-export-texture.js` | Export texture (vòng 2.3): thumbnail/preview, GLTF/OBJ/morph, nén quantize + DEFLATE + WebP, 10 engine pack. **2.4: thêm `textureCompressionReportWithBasis71(status)`** — báo cáo texture với trạng thái Basis/KTX2 thật từ module 71; không đổi hàm/chữ ký cũ nào. |

### 2.4. Module 71–75 (vòng RIGA 2.4, 2026-12-02) + sửa module 53/07/62

9 mục cuối sau 2.3 (❌ 8 + 🟡 1): 7 mục ❌→✅, 1485 giữ ❌, 1958 giữ 🟡.
Module 71–75 không có hàm `register*Panel` như 62–69 — shell tự dựng panel
nhỏ trong tab "RIGA 2.4" gọi đúng API từng module.

| # | File | Làm gì |
|---|---|---|
| 71 | `71-basis-ktx2.js` | Encoder Basis/KTX2 thật (mục 2040): `loadBasisEncoder`/`loadBasisTranscoder` (ktx2-encoder@0.6.0 qua CDN jsDelivr, WASM 3.288.143 B), `encodeKtx2` (ETC1S/UASTC) / `encodeBasis`, `decodeKtx2RoundTrip` (transcode về RGBA32, đo meanAbsErr/max/PSNR), `parseKtx2Header`/`parseBasisHeader`/`sniffTextureContainer`/`makeTestTexture`/`pixelErrorStats`, `basisKtx2ImportMap()`. Số đo: KTX2 ETC1S 65.536→1.918 B (PSNR 38,265 dB), UASTC 4.144 B (PSNR 58,234 dB), Basis 1.825 B; KTX2Loader three r160 load được cả 2. Test `tests/test-71-basis.mjs` 49/0. |
| 72 | `72-mesh-rig.js` + `72-ai-rig.js` | Mesh-Based Rig (198) + AI-Assisted Rig (195). `72-mesh-rig.js`: `measureFromVertices` (lát cắt ngang 2 cm + PCA trục chi + cực tiểu bán kính cổ tay, mesh không tách được tay/chân thì trả `ok:false`), `meshBasedRig`, `compareVertexVsBbox` — CesiumMan mean 15,9 mm / max 37,5 mm (tốt hơn bbox 07 ~10 lần). `72-ai-rig.js`: `loadPoseLandmarkerForImage`/`detectPoseOnImage`/`poseLandmarksToBoneSuggestions`/`suggestRigFromImage` (MediaPipe PoseLandmarker lite thật, 33 landmark, mean vis 0,956, gợi ý 22/22 joint; chỉ gợi ý để user xác nhận, không tự áp). Test `tests/test-72-airig.mjs` 12/0 (1 skip load model trong Node). |
| 73 | `73-motion-ai.js` | Video/Image → Animation (1482/1483) + Motion style (1485): `videoToAnimation` (wrapper pipeline MediaPipe thật của 53 — live ở trình duyệt + đường thuần `landmarkFrames`), `imageToAnimation` (PoseLandmarker IMAGE thật → clip pose tĩnh giữ `holdSeconds`, không bịa chuyển động), `retimeClip`/`mirrorClip`/`amplifyClip`/`phaseShiftClip`/`applyMotionStyle` (style tham số đo được), `motionStyleTransfer()` trả `available:false` (không có model neural style transfer nào chạy được trên web). Số đo: video múa quyền 10,03 s → clip 17 xương 9,63 s meanConf 0,957; ảnh → clip 51.371 B meanConf 0,972. Test `tests/test-73-motion-ai.mjs` 18/0. **2.4 (sửa lúc tích hợp, probe thật): `videoToAnimation` live thêm warm-up + quay lại đầu như 53** (trước đây không rewind: video chạy hết trong lúc chờ model nên session chỉ thu được 1 frame). |
| 74 | `74-render-preview.js` | Rendered Preview (1924): CPU path tracer Monte Carlo thuần JS — `buildBvh`, `createPathTracer` (progressive, `renderSamples`/`getPixels`/`stats`/`toPPM`/`toDataURL`), `sceneFromMesh`/`sceneFromJoints`, `toneMapACES`, `measureImage`/`regionLuminance`. Số đo: 128×96 2spp 482 ms; ảnh 320×180 8spp 467 màu, bóng đổ đo được, đã xem ảnh bằng mắt. Giới hạn: Lambertian + emissive, không specular/texture. Test `tests/test-74-75-render-multi.mjs` 17/0. |
| 75 | `75-multi-monitor.js` | Multi-Monitor Layout (1974): `openPopoutPanel` (`window.open` + phát hiện popup bị chặn), `openPanelOnScreen`, `getScreenDetailsSafe` (Window Management API + permission query + fallback `window.screen`), `pickScreen`/`computePopoutFeatures`, `serializeLayout`/`restoreLayout` (layout object thuần — caller tự persist, CONTRACT cấm localStorage). Số đo: pop-out 900×650 căn giữa màn 2 tại left=2430, top=215; headless mở thật 2 pop-out. Test `tests/test-74-75-render-multi.mjs` 17/0. |
| 53 | `53-mocap-mediapipe.js` (sửa 2.4) | Session mobile cho 1958 (xem hàng 53 ở bảng trên): `runVideoMocapSession` + `sessionProgress`/`formatSessionStatus`/`validateVideoFileForMocap`/`buildClipFromFrames` + `createVideoMocapSession` thêm onProgress/onError/onDone/cancel/promise/getState; giữ nguyên mọi hàm/chữ ký cũ. Test `tests/test-53-mobile.mjs` 19/0. **Sửa lúc tích hợp (probe thật): warm-up landmarker trước session** (xem hàng 53 ở bảng trên) + thêm bước `'warming-up'` vào `MOCAP_SESSION_STEPS`. |
| 07 | `07-measure-landmarks.js` (sửa 2.4) | Chỉ thêm `boundsFromVertices()` (xem hàng 07 ở bảng trên). |
| 62 | `62-export-texture.js` (sửa 2.4) | Chỉ thêm `textureCompressionReportWithBasis71(status)` (xem hàng 62 ở bảng trên). |
| 73 | `73-motion-ai.js` (sửa 2.4, lúc tích hợp) | `videoToAnimation` live thêm warm-up + quay lại đầu trước khi tạo session (xem hàng 73 ở bảng trên). Không đổi chữ ký/hành vi đường thuần `landmarkFrames`. |

### 2.5. Module 76–79 — IK/FK mở rộng (pha 2.4, NGOÀI 2.060 mục)

Pha mở rộng theo yêu cầu "2060 đầu mục tiếp IK FK nhiều nhất có thể".
**FEATURE_MAP 2.060 giữ nguyên tổng** — pha này ghi riêng ở đây + tab
"RIGA 2.4" (3 panel mới: 9 solver, FK mở rộng, kéo target). Module 76–79
không sửa logic module cũ nào (78/79 chỉ import từ 68/09, không đổi chữ ký
cũ). Test đầy đủ 65 check: `tests/test-76-ik-solvers.mjs` 26/0,
`tests/test-77-fk.mjs` 17/0, `tests/test-78-79-match-measure.mjs` 22/0;
harness chung `tests/26-tests.js` thêm 8 smoke check cho 76–79 (tổng 97/0).
Chi tiết: `docs/riga24-ikfk-expansion.md`.

| # | File | Làm gì (số đo thật) |
|---|---|---|
| 76 | `76-ik-solvers.js` (1.045 dòng, 9 solver) | `solveCcdLimited` (target trong tầm err 0,202 mm, 9 vòng; cap gap 60° maxBend đúng 60,0°); `solveFabrikTwistLimited` (err 0,798 mm, twist −55,7° → cap −45°); `solveJacobianDls` (err 0,252 mm, 10 vòng; **giới hạn thật: target sau lưng kẹt cực tiểu địa phương err 630,3 mm sau 50 vòng, converged=false**); `solveThreeBone` (err 0,000 mm giải tích, midBend 25,9° ≈ 25°); `solveFullBodyIk` (5 chain maxErr 0,744 mm, hips lệch 0,22 m → shift 29,881 mm về trong đa giác); `solveFingerChain3` (err 0,225 mm, curl 1,5°/45,9°/74,0°); `solveSplineIk2Target` (err 0,219 mm, drift 0 mm); `solveLookAtChainIk` (góc nhỏ residual 0°, góc 104° clamp residual ~14°); `solveBalanceRootIk` (shift 29,881 mm, 2 vòng, chân err 0,903 mm). `SOLVER_IDS_76` liệt kê 9 id. |
| 77 | `77-fk-extended.js` (455 dòng) | `createPoseLayer`/`applyPoseLayers` (add w=1: −60° + −30° = −90°; w=0,5: −75°; subtract; wrap 170°+30°−10° = −170°; scale w=0,5: 2^0,5 = 1,4142); `mirrorFkPoseSelective`/`mirrorFkPose` (matrix chính xác: [0,0,−60] → [0,0,60]; [30,0,0] → [30,0,0] bất biến; mirror 2 lần về gốc < 1e-6°; hips vào `skippedBones`); `copyPoseSide`/`pastePoseSideMirrored` (copy L → paste R mirrored, 2 xương); `bakeFkPosesToClip` (3 frame → clip, loopError 0° loopClosed=true, lệch 30° → loopError 30°); `isolateFkChain`/`mergeIsolatedEdit` (tách arm_L, xương khóa giữ nguyên); `fkEasePose`/`fkEasePoseSequence`/`retimeClipWithEase` (7 easing: smoothstep(0,25)=0,15625, easeInQuad(0,5)=0,25, easeOutBack(0,5)=1,0877 overshoot; t=0,5 smoothstep → −45°, easeInQuad → −22,5°). |
| 78 | `78-ikfk-match.js` (281 dòng) | Blend IK/FK theo từng khớp `blendIkFkPerJoint` (w=0,5 → −45° giữa 0° và −90°; từng khớp có t riêng; weight ngoài [0,1] throw) + `blendIkFkPerJointMeasured` (w=0,5 lệch hướng 45°, endErr 352,07 mm; w=1 lệch 0°/0 mm); snap đo theo xương `snapIkToFkMeasured` (pole auto-match maxDirDev 0°, maxPosErr 0 mm; pole cố định sai hướng inputDev 27,55°) / `snapFkToIkMeasured` (round-trip < 0,01°/< 0,01 mm); `blendWeightFromDistance` (0→0, 5→0, 50→1, 27,5→0,5 smoothstep); `autoSwitchByDistance`/`autoSwitchAllByDistance` (FK + target xa 652,84 mm → IK; IK + target sát 0 mm → FK; dist 10 mm giữa 5 và 20 → không đổi mode cả 2 chiều — hysteresis chống flap). |
| 79 | `79-ikfk-measure.js` (393 dòng) | `measureChainReachability`/`measureAllChainsReachability` (arm_L maxReach 0,46 m, minReach 0,10 m, 320/576 tới được 55,56%, vùng chết trong 128 + ngoài 128; 4 chain 1475/2304 = 64,02%; chân maxReach 0,84 m); `measureJointAngles`/`measureJointAnglesAlongPath` (rest elbow 180°/bend 0°; bent arm elbow 140°; bent leg knee 143,21°/bend 36,79° — không phải 150° vì foot_L offset +0,05 m); `checkOverextension`/`checkFlip`/`checkChainWarnings` (target [5,5,5] overextension 7.814,6 mm severity 1; rest nearStraight; gập 150° > max 145° limitViolated; flip gối poleAngle 179,77° severity 0,997); `createIkPreset`/`serializeIkPreset`/`parseIkPreset`/`applyIkPreset`/`ikPresetRoundTrip` (preset 2 target + weights + solver fabrik round-trip khớp 100%; object thuần + JSON string, **không localStorage**). |

**Giới hạn thật của pha IK/FK (đo được, không giấu):**
- **DLS kẹt cực tiểu địa phương** (target sau lưng, err 630,3 mm) — UI fallback
  theo thứ tự đo được: FABRIK (kẹt 30 mm, chưa converge hẳn) → **three-bone
  analytic (err 0 mm)**. CCD **không** cứu được case này: err 1.490 mm
  (trục xoay suy biến khi target đối diện 180°). Panel 76 chạy đủ 4 và ghi
  rõ từng mức, không giả vờ FABRIK/CCD xong.
- **Full-body:** vai chỉ dịch theo chest (`shoulderMode:'translate'`, không
  xoay theo spine); `solveFullBodyIk` chưa xử lý tay/chân chạm đất (xem
  thêm module 47/51).
- **Spline:** `prioritize:'target'` mặc định có thể cho maxBend vượt cap
  (báo qua `bendCapped:false`); muốn giữ cap thì dùng `prioritize:'bend'`
  (maxBend đúng 30,0°).
- **Reachability:** quét hình cầu Fibonacci quanh root cố định — chưa tính
  root di động (hips dịch khi đi) hay chướng ngại vật.
- **Kéo target (panel 78–79):** Rigapro.html vốn không có sự kiện kéo target
  trên viewport nên panel tự có 3 thanh trượt X/Y/Z (±2 m, bước 0,001) —
  sự kiện `input` chạy live mỗi lần kéo (FABRIK + góc khớp + cảnh báo +
  auto-switch). Thanh trượt ban đầu lấy vị trí tay FK theo **profile rest**
  (lúc mount chưa có rig); bấm "Đặt target = vị trí tay FK" để đồng bộ với
  pose FK live. Lưu ý đo được: tay FK live của demo rig cao hơn profile
  rest ~130 mm (tay 1,54 m so với 1,41 m) — panel đo theo pose live thật,
  không ép theo profile.
- **Chưa kiểm trên điện thoại thật** (chỉ Node + headless VM); cần bấm thử
  các nút 76–79 trên điện thoại sau khi đẩy.

Quy ước chung (CONTRACT.md): đơn vị mét, Euler độ thứ tự XYZ; tên xương
`hips, spine, chest, neck, head, shoulder_L/R, upperArm_L/R, lowerArm_L/R,
hand_L/R, upperLeg_L/R, lowerLeg_L/R, foot_L/R, toe_L/R, tail_1..n, wing_L/R,
horn_L/R, ear_L/R, jaw`; Y lên, mặt +Z, gốc tại mặt đất; T-pose tay ngang 90°.

### 2.6. Module 80–107 — pha mở rộng RIGA 2.4+ (NGOÀI 2.060 mục)

Pha mở rộng cuối vòng RIGA 2.4 (blend weight, da blend, bone shapes, đánh giá
lỗi 10.3, Rig Table, Character Prepared, Joint Motion, Bone Setup, Skinning,
Linkage 8.3, Extreme Leg Pose, Controller Settings, Control Rig 11.1, Auto
Rig, AI Rig Assistant, Viewport Views, Bone Edit & Generate, Skeleton
Editor Ops, Mesh Tools). **FEATURE_MAP 2.060 giữ nguyên tổng** — pha này ghi
riêng ở đây + tab "RIGA 2.4+" (18 panel, 51 nút) và card SKELETON EDITOR OPS
trong tab Skeleton (module 106, không tạo tab mới). Shell nối panel theo đúng
spec từng module; dữ liệu thật ưu tiên mesh/skeleton đang import (skin
weight từ `skinIndex`/`skinWeight`), fallback skeleton dữ liệu của plan +
bind distance (module 96) khi mesh không có skin. Harness chung thêm 28
smoke check cho 80–107 (tổng 125/0). Test đầy đủ **632 check, tất cả PASS**:
80: 13, 81–82: 21, 83–84: 18, 85–86: 17, 87: 11, 88–89: 23, 90: 23, 91: 13,
92: 37, 93: 35, 94: 33, 95: 33, 96: 22, 97: 13, 98: 32, 99: 21, 99b (RIGA
2.5): 17, 100: 32, 101: 32, 102: 49, 103: 25, 104: 23, 105: 30, 106: 38,
107: 38.
Số đo trình duyệt dưới đây đo trên RobotExpressive.glb (43 xương/14 clip,
mesh lớn nhất Torso_3: 1.344 đỉnh) + CesiumMan.glb (19 xương/1 clip,
3.273 đỉnh) trong probe headless VM (xem §10e).

| # | File | Làm gì (số đo thật) |
|---|---|---|
| 80 | `80-weight-blend.js` | `blendWeightsBetweenBones` (distance/smoothstep), `measureBlend`: trộn upperArm_R→lowerArm_R trên Torso_3: 438 đỉnh đổi, maxDelta 0,104114, maxSumError 0,000001. Fixture: blend distance 10/12 đỉnh đổi, maxDelta 0,3556. |
| 81 | `81-weight-edit.js` | Làm mượt + chuẩn hoá weight: 2 pass gradient 0,014118→0,013033 (max 0,692707→0,460754), 67 đỉnh đổi; fixture gradient 0,2452→0,1678 (−31,57%). |
| 82 | `82-weight-layers.js` | Weight layers (create/add/evaluate/flatten/merge): base + layer "Sửa tay", 1.344 đỉnh có weight. |
| 83 | `83-skin-compare.js` | So sánh LBS vs DQS gập khuỷu 90°: fixture ống LBS giữ 71,9% / DQS 97,14% (xẹp 14,809 mm→0 mm); Torso_3: LBS 54,09% / DQS 98,58% (xẹp 22,9953 mm→0 mm), lợi thế DQS +44,49%. |
| 84 | `84-volume-twist.js` | Giữ thể tích + phân bổ xoắn: Torso_3 giữ 54,1% (mất 45,9%), 280,8575→151,9118 cm³, 10 tam giác vùng khớp; xoắn 90°/3 đoạn linear [30,30,30]. |
| 85 | `85-corrective-shapes.js` | Corrective shapes từ biến dạng (pose-space deformation): build từ delta gập 90°, đo hiệu quả trước/sau (lệch max + % cải thiện). |
| 86 | `86-skin-slide-stretch.js` | Trượt da + giãn chi: gập 90° trượt max 0,0007 mm, giãn 0%, maxDisplacement 296,038 mm. |
| 87 | `87-bone-shapes.js` | 13 loại shape (box/sphere/capsule/cylinder/cone/torus/arrow/cross/octahedron/plane/diamond/bone/humanoid): gán theo vai trò 21/21 xương, kích thước max 0,42 m. |
| 88 | `88-auto-mirror.js` | Mirror L↔R (pairs/pose/weights/constraints): 8 cặp, 0 xương không mirror được; mirror pose trên rig import: 43 xương. |
| 89 | `89-bone-direction.js` | Đo hướng xương + aim (roll/Catmull-Rom curve-follow): lowerArm_L hướng [−1,00, 0, 0], tail [−1,09, 1,41, 0], aim residual 90°. |
| 90 | `90-error-checks.js` | 12 kiểm tra lỗi 10.3 (`runAllErrorChecks` → `{checks(12), passed, warned, failed, skipped, totalScore, grade}`; 100 = không lỗi, pass 90–100, warn 60–90, fail <60): Torso_3 pass 4/warn 1/fail 3/skipped 4 (Shoulder Collapse 100%, Elbow Pinching 22,9953 mm, Wrist Twisting 90°); CesiumMan pass 6/warn 1/fail 1/skipped 4. |
| 91 | `91-error-fixes.js` | Sửa lỗi sửa được + xuất báo cáo text (weight rò/influence/xoay clip); Torso_3 báo cáo 2.989 ký tự. |
| 92 | `92-rig-table.js` | Rig Table 7 bảng (facial/secondary/automation/validation/animation-testing/bake-optimize/glb-export); Automation 3/5 bước ok (60%); Validation chạy trên clip Idle (procedural) khi chưa phát clip: overall=fail, pass 2/warn 1/fail 1/skipped 0. **Giới hạn thật: preview facial (Surprised) không chạy được trên profile human — profile không có xương mí mắt (`eyelidUpper_L/Lower_L`) nên `measureExpression` throw; panel báo rõ lý do, không bịa số. Module đo được trên profile có xương mặt đầy đủ (test 92: Smile mouthCornerDeg 13,5°, Surprised jawOpenDeg 24,5°).** |
| 93 | `93-character-prepared.js` | 12 bước chuẩn bị nhân vật (root/ground/scale 1,8 m/rotation/tên/tách mesh/đối xứng/backup/T-A-pose/lưu phiên bản): Torso_3 10/12 pass, cao cuối 1,8 m, đã lưu `Character_Prepared`. Chạy với `continueOnFail: true` để đủ 12 bước. |
| 94 | `94-joint-motion.js` | Phân tích chuyển động khớp — 14 mục × 21 khớp: pass 250/warn 42/fail 2/total 294; flexion khuỷu trái hiện tại 0° (giới hạn 145°). |
| 95 | `95-bone-setup.js` | Bone Setup 12 bước: 3/12 pass, 0 fail (còn lại skipped — skeleton dữ liệu chưa có control/mechanism); hierarchy 21 xương 0 lỗi. |
| 96 | `96-skin-bind.js` | Skinning 6 cách bind: bind distance 1.344 đỉnh→21 xương, test gập 90° maxDisplacement 398,057 mm / mean 75,254 mm. **Audit 838 vấn đề "gắn xa" là số đo thật của độ lệch giữa skeleton dữ liệu (profile 1,8 m) và mesh import (RobotExpressive 1,576 m) — không phải lỗi bind.** |
| 97 | `97-skin-transfer.js` | Chuyển skinning + lưu/nạp JSON round-trip ok=true; chuyển sang mesh lệch +10 mm X: 1.344 đỉnh chuyển được. |
| 98 | `98-linkage-check.js` | Linkage Check 8.3 — 10 mục + verdict: Torso_3 pass 5/warn 1/fail 4, verdict KHÔNG ĐẠT, lệch mesh tệ nhất 0 mm. **Fail "Armature Modifier: 0 modifier" là artifact: GLB không có khái niệm modifier của Blender — kiểm này chỉ có nghĩa trên file Blender.** |
| 99 | `99-extreme-leg-pose.js` | 10 tư thế chân cực hạn (Deep Squat/High Kick/Side-Front Split/Kneel/Sit/Tiptoe/Lunge/Cross) × 12 lỗi: Deep Squat áp 6 xương lên rig import (map tên qua `canonicalBoneName` module 19: Hips→hips, UpperArm.L→upperArm_L…); gối L/R 140°, hông L 115°, cổ chân L −35°. Chạy kiểm 10 tư thế: 0/10 ĐẠT (mỗi tư thế 3 pass/1 fail trên 12 lỗi). |
| 100 | `100-controller-settings.js` | Controller Settings 12 mục: khóa hand_L rồi dời +100 mm → BỊ CHẶN, dời thực 0,000 mm; mở khóa dời đúng +100 mm; đổi space local→world sai số 0,000000 mm (<0,001 mm). |
| 101 | `101-control-rig.js` | Control Rig 11.1 — 15 controller (10 gốc + 5 mở rộng): Global +[0,5, 0, 0,3] → dời tối đa 583,095 mm; Ground +0,1 m → chân–đất giữ L=30/R=30 mm, mũi chân L=20/R=20 mm, hips đứng yên 0 mm; Reset về rest hips [0, 0,92, 0]. |
| 102 | `102-auto-rig.js` | Auto Rig — detect/generate/config bằng ĐO MESH, KHÔNG model AI: Torso_3 (chỉ có thân) detect 2/20 found, 16 missing, 2 skipped; full Auto Rig status=pass, tạo 65 xương, validation passed 1/skipped 12. Fixture demo 1,7 m: 19 found/0 missing/1 skipped (fingers). |
| 103 | `103-ai-rig-assistant.js` | AI Rig Assistant 12 tính năng — **quy tắc trung thực: mỗi tính năng ghi rõ chạy bằng gì (`runsOn`), tính năng cần model/backend/key trả `{available:false}`, không ghi "AI" cho nút giả**: Torso_3 8/12 available, 7 ok, 4 unavailable, 0 error, ~1,7 s. Character Analysis (đo vertex thật): dạng chibi, cao 1,576 m, confidence 0,891. |
| 104 | `104-viewport-views.js` | Viewport Views: Left yaw +90°, Top pitch −90°, Right yaw −90°, giữ khoảng cách 10,25969 m; Wireframe 1.527 cạnh/570 tam giác/1.344 đỉnh, bật/tắt trên 19 mesh. |
| 105 | `105-bone-edit-generate.js` | Bone Edit & Generate 15 mục: Generate Arm 2 bên 21→49 xương; Generate Chain 3×100 mm 21→24 xương (chain_1..3, tail [0, 1,30, 0]); chạy hết 15/15 pass, skeleton cuối 69 xương. |
| 106 | `106-skeleton-editor-ops.js` | Skeleton Editor Ops 6 nút trong card BONE OPS (tab Skeleton): Add/Delete (xác nhận 2 lần)/Duplicate/Mirror/Rename/Connect/Disconnect + Undo, trên skeleton dữ liệu (rig THREE đang nạp KHÔNG đổi), cây sau thao tác hiện ở `#ws-skTree`. Tên xương import được map qua `canonicalBoneName` (module 19); tên không khớp (vd 'Bone' — gốc armature RobotExpressive) thì nút báo rõ thay vì fail khó hiểu. |
| 107 | `107-mesh-tools.js` | Mesh Tools 8 nhóm: Torso_3 32/35 công cụ pass (1.344 đỉnh, 570 mặt). **Lệch thật đã ghi: `MESH_TOOLS_WINDOW` liệt kê 37 công cụ nhưng `runAllMeshTools` chạy 35** (nhóm splitMerge/optimize/material/cleanAll đếm khác nhau giữa WINDOW và runAll) — harness assert 35, không giấu. |

**Giới hạn thật của pha 80–107 (đo được, không giấu):**
- **Tên xương import ≠ tên profile:** nhiều panel đo trên skeleton dữ liệu (profile 1,8 m) trong khi mesh import dùng tên khác (RobotExpressive: Hips/UpperArm.L/…, CesiumMan: tên riêng) và cao khác (1,576 m). Panel 99/106 map tên qua `canonicalBoneName` (module 19) để áp/mở thao tác; panel 96/90–91/98 đo trên profile nên số fail phản ánh cả độ lệch profile↔import (vd audit 96: 838 "gắn xa", 98: Armature Modifier 0). Muốn số đo "sạch" thì đo trên mesh khớp profile hoặc dùng panel 102 (đo trực tiếp từ mesh).
- **92 facial cần xương mặt:** profile human không có xương mí mắt nên preview Surprised không đo được (panel báo rõ).
- **99 chạy kiểm 10 tư thế (RIGA 2.5 — đã sửa, xem §2.7):** vòng 2.4 đo
  0/10 ĐẠT trên Torso_3 (mỗi tư thế chỉ 3 pass/1 fail trong 12 lỗi 10.3)
  vì nút đo sai mesh + sai khung + thiếu dữ liệu. Sau vòng 2.5, đo trên
  mesh toàn thân gộp + skeleton thật: **CesiumMan 10/10 ĐẠT (12/12 chạy)**,
  **RobotExpressive 0/10 KHÔNG ĐẠT (11/12 chạy)** — Robot fail duy nhất
  weightLeakage 3.983 đỉnh (file không có skin thật + đầu rộng 2,6 m trên
  robot cao 4,46 m so với ngưỡng tuyệt đối 0,25 m) và ankle skipped (6
  đỉnh trong vùng). Chi tiết + bảng trước/sau: `docs/
  riga25-extreme-leg-thresholds.md`.
- **102 detect trên mesh lẻ bộ phận:** Torso_3 chỉ có thân nên detect 2/20; full Auto Rig vẫn pass bằng cách suy luận từ tỉ lệ (65 xương) — xương suy luận cần user kiểm lại vị trí trước khi dùng.
- **103:** 4/12 tính năng unavailable (cần model/backend/key) — ghi rõ từng cái, không giả vờ chạy.
- **Chưa kiểm trên điện thoại thật** (chỉ Node + headless VM); cần bấm thử các nút 80–107 trên điện thoại sau khi đẩy. Nút session 1958 vẫn 🟡 vì lý do này.

### 2.7. RIGA 2.5 — Sửa ngưỡng/hình học Extreme Leg Pose (module 99) trên rig import — CHƯA ĐẨY

Vòng sửa sau chẩn đoán vòng 2.4 (nút 99 đo 0/10 trên rig import). **Ngưỡng
số giữ nguyên hoàn toàn** — chỉ sửa hình học đo + điều kiện đủ dữ liệu +
tích hợp nút 99 (xem chi tiết + bảng trước/sau 10 tư thế × 12 kiểm tra:
`docs/riga25-extreme-leg-thresholds.md`):

- `weightLeakage`: đo tới ĐOẠN xương + đoạn terminal kéo dài tới extent
  mesh (`tail = head + dir × min(p99_proj, 2 × L_bone)`, có lật hướng khi
  vertex mass ngược phía) — weight thật CesiumMan 809 → **4 đỉnh WARN
  score 80** (ngưỡng 0,25 m / 0,1 giữ nguyên).
- Điều kiện đủ dữ liệu: kiểm tra thể tích skip khi 0 tam giác, kiểm tra
  xuyên tâm skip khi < 10 đỉnh trong vùng — thay vì trả 100% mất / 0 mm.
- `ankleDistortion`: stretch tách khỏi fail góc (chỉ nâng pass → warn, tối
  đa 85, không ép score 50); `volumeLoss`: mesh hở → tối đa warn + ghi chú
  "mesh hở — số chỉ tham khảo".
- Nút 99: đo trên mesh toàn thân gộp + skeleton thật đã chuẩn hoá (scale
  theo cao mesh thật, L/R theo X thật của xương GLB) + weight thật; alias
  CesiumMan + `torso1`/`torso2` → spine (three.js GLTFLoader đổi `Torso`
  → `Torso_1`); verdict thứ 3 CHƯA ĐỦ DỮ LIỆU; tự reset rig viewport về
  rest pose trước khi đo (pose/clip đang chạy không làm lệch số đo).
- Kết quả: fixture tốt 10/10 ĐẠT (99,41–99,98, y hệt trước sửa), fixture
  xấu squat vẫn KHÔNG ĐẠT (74,92); **CesiumMan 10/10 ĐẠT (12/12)**;
  **RobotExpressive 0/10 KHÔNG ĐẠT (11/12)** — fail thật do file không có
  skin + tỉ lệ khổng lồ so với ngưỡng tuyệt đối (xem doc 2.5 §2, §5).
  Node và trình duyệt headless VM khớp từng con số; 0 pageerror.
- Test: test-99b mới **17 passed, 0 failed**; toàn bộ test
  **1.937 passed / 0 failed / 2 skipped (CDN)**; harness 125/0;
  verify-final 23/0. FEATURE_MAP.md không đổi (module 99 ngoài 2.060).

## 3. Body plan + clip từng plan

Demo rig (module 24) — số xương / chiều cao đo thật bằng Node:

| Plan | Kind | Cao | Xương (demo) | Clip trong danh sách plan |
|---|---|---|---|---|
| human | human | 1,8 m | 21 | Idle, Walk, Run, Attack, Jump, Hurt, Death |
| quadruped | quadruped | 0,9 m | 23 | Idle, Walk, Run, Attack, Jump, Hurt, Death |
| monster | monster | 2,4 m | 38 | Idle, Walk, Run, Attack, Jump, Hurt, Death |
| chibi | human | 1,0 m | 19 | Idle, Walk, Run, Attack, Jump, Hurt, Death |
| reptile | quadruped | 0,45 m | 23 | Idle, Walk, Run, Attack, Jump, Hurt, Death |
| spider | nonhuman | 0,45 m | 21 | Idle, Walk, Run, Attack, Jump, Hurt, Death |

Clip builder thật theo module (tên clip phát được khi đủ module):

- **13** (humanoid 2 chân): Idle, Walk, Run — lặp được.
- **14**: Attack, Thrust, Slash, Jump, Hurt, Death — 1 lần.
- **15** (monster): Slam, Roar, TailSwipe.
- **16** (quadruped): Gallop, Pounce, WalkQuadruped.
- **17** (nonhuman): Waddle (chibi), ReptileSlither, SpiderWalk.

Lưu ý: danh sách clip của *plan* (profile.clips, vd human có thêm Thrust/Slash)
và clip *builder đã giao* (13–17) không khớp 1–1 — nút clip nào chưa có builder
sẽ báo toast "chưa có module builder" thay vì crash. Profile monster trong
module 05 có 38 xương (khớp demo rig 24), human 21 xương.

## 4. Cách mở từ điện thoại

**Đường chính: GitHub Pages — chỉ sau khi user phê duyệt đẩy.**
Repo BlenderNew hiện trống (chỉ README); entry chính **`Rigapro.html`** +
`riga2.css` + `js/riga2/` + `CONTRACT.md` (+ `riga2.html` cũ vẫn giữ nguyên)
chưa đẩy lên GitHub. Sau khi user phê duyệt, đẩy thư mục này lên repo rồi
bật GitHub Pages, mở bằng trình duyệt điện thoại:

```
https://<user>.github.io/<repo>/Rigapro.html
```

**Localhost KHÔNG phải đường chính** — chỉ là cách kiểm trên VM (xem dưới).
Không hướng dẫn user mở bằng localhost hay máy tính bàn.

### Kiểm nhanh trên VM (không phải đường user dùng)

```bash
cd ~/workspace/blendernew-rig-v2
python3 -m http.server 8000
# mở http://localhost:8000/Rigapro.html bằng trình duyệt trên VM
```

Trang cần mạng để lấy Three.js từ CDN jsdelivr (importmap pinned
`three@0.187.0`) và font Google Fonts; mất mạng thì viewport báo lỗi rõ
"Không nạp được Three.js" chứ không trắng trang. Các module `js/riga2/` được
nạp bằng import động có try/catch — module nào thiếu/lỗi hiện rõ ở mục
**MODULES** panel trái (OK / THIẾU / LỖI, hover xem chi tiết) và nút liên quan
báo toast thay vì crash.

## 5. Cách chạy test (nhóm E — module 26)

Không cần trình duyệt, không cần three thật:

```bash
cd ~/workspace/blendernew-rig-v2
node tests/run-tests.mjs
```

- `tests/26-tests.js` export danh sách test case (`MODULE_SPECS`,
  `SELF_TESTS`) + `runAllTests({ resolve })` dùng chung. Resolver của
  `run-tests.mjs` tìm file theo tiền tố số (`NN-*.js`) trong `js/riga2/`.
- Mỗi test in `PASS` / `FAIL` / `SKIP` + tổng `N passed, M failed, K skipped`,
  exit code 1 khi có FAIL.
- Module nào chưa có file → **SKIP** (không crash, không bịa PASS). Module
  import được nhưng gọi sai schema CONTRACT → FAIL thật kèm message. Test nào
  phụ thuộc chữ ký hàm mà CONTRACT không chốt (vd thứ tự đối số `fkToIk`)
  thì harness tự chuyển thành SKIP nếu gọi không được, kèm lý do.
- Harness có 5 self-test luôn chạy (helper `loopClosedDeg`, `sampleCount`,
  `isFiniteNumberArray`, fixture profile) để tự kiểm chính nó.

**Kết quả lúc bàn giao (2026-12-01 ~23:55 +07): 89 passed, 0 failed,
0 skipped (tổng 89), exit 0.** Trước đó trong lúc các nhóm giao song song
từng có 59 passed / 2 failed / 21 skipped, rồi 72/0/17 — các FAIL lúc đó đều
là lỗi ở phía harness (gọi `validateProfile()` không đối số trong khi module
06 bắt buộc có đối số; gọi `fkToIk(chain, pose)` trong khi module 10 chốt
`fkToIk(pose, chain)`; gọi `renameBone(profile, …)` trong khi module 11 làm
việc trên pose map và trả `{pose, profile}`), đã sửa harness theo chữ ký thật
của module và chạy lại sạch. Số liệu này là thật, đo bằng
`node tests/run-tests.mjs` trên VM.

Kiểm syntax riêng lẻ:

```bash
node --check tests/26-tests.js
node --check tests/run-tests.mjs
node --check js/riga2/*.js   # tat ca module JS (khong can three that)
```

## 6. Cách chạy addon Blender 5.1 (nhóm E — module 25)

File: `js/riga2/25-blender-addon.py` — `bpy` import trong try/except nên
`python3 -m py_compile` pass ngoài Blender; chạy bằng `python3` thường chỉ in
hướng dẫn + tự kiểm 2 profile (human 21 xương / 4 IK chain, monster 27 xương /
5 IK chain, đều valid).

**Trong Blender 5.1 — cách 1 (Text Editor):** mở file → Run Script → build
ngay rig `human` + action Idle procedural.

**Trong Blender 5.1 — cách 2 (cài addon):** Edit → Preferences → Add-ons →
Install → chọn file → bật addon → panel **RIGA 2.0** ở sidebar 3D Viewport
(phím N) → "Build Rig" / "Build Monster Rig".

Addon làm:

1. Tạo Armature + EditBones theo profile nhúng sẵn (dict xương
   name/parent/head/tail — human 21 xương, monster 27 xương gồm tail_1..3,
   horn_L/R, jaw).
2. IK constraint (Blender IK solver, `chain_count=2` tay/chân, `3` cho đuôi
   monster) lên hand/foot (+ tail_3), target là Empty đặt đúng tại tail xương
   (thêm IK không làm lệch pose hiện tại), pole target là Empty theo profile.
3. Custom property `IK_FK` 0..1 trên armature + driver điều khiển influence
   của từng IK constraint (`0 = FK thuần, 1 = IK thuần`). FK chain giữ nguyên
   — influence 0 thì constraint không làm gì.
4. T-pose chuẩn hoá: reset pose-bone về identity (rest pose trong profile đã
   là T-pose, tay ngang).
5. Action Idle procedural (loop được, frame đầu = frame cuối): chest thở
   xoay X 0→2°→0, head nghiêng Z 0→3°→0, vai đung đưa Z ∓4° ngược pha,
   upperArm xoay X 0→3°→0; monster thêm tail_2/tail_3 đung đưa trễ pha.

Tọa độ trong addon là không gian Blender (Z lên, mặt +Y); browser Y-lên
`[x, y, z]` map sang Blender `[x, z, -y]` — ghi trong header file.

**Giới hạn thật của addon (ghi trong header file):** bare armature only —
không mesh, không skin weight, không weight paint; không import mocap/FBX/GLB;
không đo landmark từ mesh (vị trí xương lấy từ profile nhúng sẵn, không đo
hình học); pole_angle là ước lượng cố định theo chain, không giải từ giải phẫu;
Idle là procedural, không phải mocap. Blender 5.1 thật chưa được chạy kiểm
trên VM (VM không có Blender) — chỉ kiểm `py_compile` + chạy ngoài Blender +
`validate_profile()` cho cả 2 profile.

## 7. Rigapro.html / riga2.html / riga2.css làm gì

- **`Rigapro.html` (entry chính — RIGA 1.0 PRO)**: shell studio gọn như riga1
  (topbar, modebar, 3 cột, viewport, transport) + **thanh tab 16 workspace**
  (Dashboard, Model Import, Skeleton Editor, Auto Rig, IK Rig, FK Rig,
  IK/FK Switch, Weight Paint, Skinning, Deformation, Control Rig, Pose
  Editor, Animation Timeline, Retarget, Validation, Export GLB — mỗi tab là
  1 panel thật, bấm được; Weight Paint/Skinning ghi rõ CHƯA CÓ TRÊN WEB +
  nút hướng dẫn Blender) + **import GLB/GLTF thật** (GLTFLoader + DRACO +
  Meshopt, SkeletonHelper, clip import phát được) + select body plan, slider
  IK/FK blend, nút IK↔FK snap, nút Auto-Rig (measure+place), nút Validate,
  danh sách clip theo plan, panel đo khớp/travel (wrist travel / foot travel
  / flags / PASS-FAIL từ module 20).
  Importmap three@0.187.0 pinned. Mọi module `js/riga2/` nạp bằng import động
  có try/catch + báo lỗi rõ trên UI (mục MODULES + toast), không crash trắng
  trang. Panel IK/FK dùng module 22 khi có (mount vào `#ikfkPanelContent`).
  Panel plan/clip dùng control tĩnh trong HTML — module 23 **không mount**
  (mount sẽ xoá `#clipListWrap`/`#planMeta` khiến clip list mất; xem ghi chú
  trong `riga2.html`); `buildClipList`/`updateProfilePanel` của 23 vẫn được
  test riêng bằng fake DOM. Nút Export GLB dùng module 21 + GLTFExporter.
- `riga2.html`: shell trước đó, giữ nguyên không đổi (đã kiểm trình duyệt
  thật trên VM: 6 plan + clip đặc trưng + validate PASS, ảnh ở `docs/shots/`).
  Entry chính từ nay là `Rigapro.html`.
- `riga2.css`: dark Pro giống riga1 (cùng biến màu, font Inter + DM Mono).
  Responsive điện thoại `@media (max-width: 720px)`: layout xếp dọc
  (viewport lên đầu), nút ≥ 44px, viewport cao tối thiểu 320px, trang cuộn
  dọc được (bỏ `overflow:hidden`).

## 8. Giới hạn thật còn lại (đọc trước khi test)

1. **Demo rigid-segment, chưa skin weight thật.** Demo rig là xương + capsule
   + sphere khớp; không có mesh nhân vật, không weight paint. Auto-Rig (07+08)
   đo từ bounding box của demo rig, không đo mesh thật.
2. **Mocap video (mới 2.2, ĐÃ kiểm trình duyệt thật ở vòng 2.3).** Module 53
   nhận video user tải lên, trích frame + pose qua MediaPipe CDN, ra clip
   procedural (đo confidence, missing-joint recovery). **Đã kiểm bằng
   trình duyệt thật (headless Chromium VM, module 70): video múa quyền 10 s
   thật của user — Pose 20/20 frame, 33/33 landmark, mean visibility 0,951;
   Hand 21 landmark/tay; Face 478 landmark, 52 blendshape.** Đã sửa 1 bug
   thật tìm được lúc kiểm: PoseLandmarker trả `presence = 0` nên
   `landmarkConfidence()` cũ trung bình (v+p)/2 ra 0,476 — đã sửa thành
   0,951, unrecoverable 19 → 0. Chưa kiểm nút phiên trên điện thoại thật
   (mục 1958 còn 🟡). Text-to-anim (module 54) là procedural, ghi rõ không
   phải AI model. Video-to-Animation (1482) và Image-to-Animation (1483) đã
   ✅ ở 2.4 (module 73, pipeline MediaPipe thật của 53); Motion-to-Motion
   (1485) vẫn ❌ — chỉ có style tham số, neural style transfer không có model
   web (`motionStyleTransfer()` trả `available:false`).
3. **Chưa kiểm điện thoại thật / GitHub Pages.** Đã kiểm bằng trình duyệt
   thật trên VM (headless Chromium, 2026-12-01 ~17:08 +07): Three.js r187
   READY, 18/18 module OK, cả 6 plan nạp demo rig + phát clip đặc trưng +
   validate PASS, 0 pageerror, 0 console error (trừ 1 lỗi font Google do VM
   chặn tunnel — không ảnh hưởng). Lưu ý: Chromium trên VM không ra được CDN
   jsdelivr nên lần kiểm đó chặn CDN và nạp three từ bản tải về local (chỉ
   phục vụ kiểm trên VM; trang giao vẫn dùng CDN pinned). Ảnh từng plan xem
   tại `docs/shots/` (human Walk, monster Slam, quadruped Gallop, chibi
   Waddle, reptile ReptileSlither, spider SpiderWalk). Chưa kiểm cảm ứng
   trên điện thoại thật, chưa kiểm GitHub Pages (repo chưa đẩy).
4. **Addon Blender đã chạy trong Blender 5.1.2 headless thật trên VM** (smoke
   PASS: addon nạp, operator đăng ký, rig human 21 xương / 4 IK chain,
   multi-target IK 4/4 chain, text-to-anim Dance map 10/10, mocap import map
   17 track; xuất FBX Kaydara thật 643.980 B). Chưa kiểm trên Blender GUI /
   máy user (user không dùng Blender trên PC).
5. **Module 22/23 là UI "defensive":** thiếu document/callback thì no-op —
   nút bấm trong panel đó không làm gì nếu caller không đưa callback; shell
   đã đưa đủ callback.
6. **Clip list của plan vs builder:** shell chỉ liệt kê clip theo plan
   (`24`, `CLIPS_BY_PLAN`) và mọi tên trong đó đều có builder 13–17 nên bấm
   là phát được. Riêng `profile.clips` (03–06) vẫn dài hơn và có tên chưa có
   builder riêng cho plan đó (vd `Run` của quadruped dùng builder humanoid)
   — đó là dữ liệu profile, không phải danh sách shell hiển thị.
7. **Ba module 22/23/24 dùng THREE qua tham số** nên test Node chỉ kiểm tồn
   tại export, không chạy được logic cần THREE thật.
8. **Phụ thuộc mạng:** Three.js + font lấy từ CDN; offline thì viewport báo
   lỗi rõ, các module local vẫn nạp được (status box sẽ ghi rõ).
9. **Repo BlenderNew — bản 2.1 ĐÃ ĐẨY thành công** 2026-12-02 ~03:47 +07
   (commit `22a59299`, 74 file text / 2.181.791 B, verify clone mới 74/74
   byte-exact, Pages 200 cho cả `Rigapro.html` lẫn `FEATURE_MAP.md`).
   Nguyên nhân 5 lần 403 trước đó: push-files mặc định dùng tài khoản
   nguyenvu133 (không có quyền ghi repo của nguyenvu16592bb) — đẩy đúng bằng
   `--account 8030fb7ff9c74d4eaa38c162bc3bbe09` (nguyenvu16592bb) thì thành
   công ngay. **Vòng 2.2 KHÔNG đẩy** — chỉ build local + manifest mới
   (`~/.push-manifests/blendernew-riga22.paths`, 35 file / 1.539.688 B);
   khi user phê duyệt thì đẩy bổ sung bằng manifest này + cùng `--account`
   nguyenvu16592bb. **Vòng 2.3 cũng CHƯA đẩy** (manifest
   `~/workspace/.push-manifests/blendernew-riga23.paths`, 26 file /
   1.627.957 B không tính README). **Vòng 2.4 + pha IK/FK cũng CHƯA đẩy** —
   manifest GỘP mới `~/workspace/.push-manifests/blendernew-riga24.paths`
   (52 file: 26 file 2.3 + 26 file mới/đổi 2.4; 2.238.447 B không tính
   README, dưới giới hạn ~3,5 MB; xem §10d). Khi user phê duyệt, đẩy 1 lần
   bằng manifest gộp này + cùng `--account` nguyenvu16592bb.
10. **Rigapro.html — giới hạn đã biết sau kiểm trình duyệt thật trên VM:**
    (a) Rig demo rigid-segment export ra GLB rồi import lại chỉ còn 0 xương
    (không có skin nên GLTFLoader không tạo `Bone`) — clip vẫn phát được
    theo tên node, còn rig skinned thật (Xbot.glb) import đủ 67 xương.
    (b) Validate trong shell cần `plainClip` (clip procedural) nên với clip
    import nó báo "cần module 20 + một clip đang chạy" thay vì bịa số đo.
    (c) Chain/control set theo plan demo đã chọn — tên xương có thể không
    khớp rig import; IK test và Control Rig báo rõ xương thiếu thay vì
    crash. (d) **ĐÃ SỬA 2.2:** dấu gập chân trước non-human đã thống nhất
    (+1, module 52 `fixNonhumanFrontLegHinge`, sửa cả profile lẫn clip);
    hind feet quadruped ở rest đã sửa về 0,0 m (module 52).
11. **Weight brush — giới hạn bind pose.** Brush vẽ thật trên mesh skinned
    bình thường (CesiumMan: 1 stroke 521 vertex). Mesh có bind pose tách khỏi
    pose hiện tại (vd RobotExpressive — tay là SkinnedMesh riêng, thân là
    mesh cứng, raycast three r187 chỉ test bind pose) cần CPU-skinned raycast
    — chưa làm; brush chỉ chính xác ở rest pose.
12. **Constraint bake chỉ trên clip procedural.** Clip import cần chuyển
    `threeClipToPlain` (module 21) trước khi bake — ngoài phạm vi vòng 2.2.
13. **Fingertip IK trong shell:** residual 10,2 mm (target ở rìa tầm với,
    tolerance 5 mm, `reached=false` — báo thật); solver trong module test
    residual 2,3 mm.
14. **Demo rigid-segment export GLB nhập lại 0 xương** (không có skin nên
    GLTFLoader không tạo `Bone`) — vẫn đúng ở 2.2; clip vẫn phát được theo tên
    node, còn rig skinned thật (Xbot.glb) import đủ 67 xương. Export bone node
    thật cho demo rigid-segment chưa làm (cần skin giả lập).
15. **Vòng 2.4 — giới hạn còn lại.** (a) Encoder Basis/KTX2 (module 71) cần
   mạng tới CDN jsDelivr lần đầu (WASM ~3,3 MB); đường CDN từ trình duyệt
   thật chưa kiểm được trong VM (proxy chặn HTTPS của Chromium) — đã kiểm
   bằng file byte-identical serve local + probe headless VM encode thật
   (ETC1S 65.536→1.918 B, PSNR 38,265 dB, link tải `.ktx2` hiện); cần user
   kiểm trên điện thoại thật.
   (b) Loader MediaPipe của mục 195 (module 72-ai) dùng cùng URL CDN như
   module 53 (đã kiểm trên điện thoại thật ở 2.3); probe VM 2.4 chạy thật
   với ảnh thật (22 joint, meanConf 0,972) — vẫn nên bấm thử 1 lần trên
   điện thoại thật để chắc. (c) 1485 giữ ❌ (xem mục 2). (d) 1958
   giữ 🟡 — nút session trên điện thoại thật chưa kiểm (hướng dẫn từng bước
   ở `docs/riga24-mocap-1958-mobile.md`); đã kiểm mô phỏng mobile 390×844
   trên VM: không tràn ngang, nút "Video → Animation" 215×44 px, nút Hủy
   ẩn lúc đầu, panel RIGA 2.4 mount đủ. (e) Multi-monitor (1974) cần
   desktop Chrome/Edge + bấm Allow quyền window-management + 2 màn hình mới
   thấy `multiMonitor: true`; trên điện thoại chỉ pop-out 1 cửa sổ nếu
   trình duyệt cho. (f) Render preview (1924) chỉ Lambertian + emissive,
   không specular/texture; preview nhỏ (≤320×180) + ít spp mới chạy trong
   vài giây trên CPU. (g) **Warm-up landmarker (sửa lúc tích hợp 2.4):**
   lần detect đầu bằng delegate GPU có thể rất lâu trên máy yếu (33,7 s
   trên VM SwiftShader) — session đã warm-up 1 lần khi video còn pause nên
   video không trôi mất; trên VM mỗi detect sau ~1,9 s nên video 10 s chỉ
   thu được 4–6 frame (đủ ra clip, span gần hết video); trên điện thoại
   có GPU thật mỗi detect ~30–100 ms nên sẽ thu đủ frame hơn. (h) **Pha
   IK/FK (ngoài 2.060):** DLS kẹt cực tiểu sau lưng (UI fallback FABRIK →
   three-bone, xem §2.5); full-body vai chỉ dịch theo chest, chưa xử lý
   chạm đất; spline `prioritize:'target'` có thể vượt cap; reachability
   quét root cố định; kéo target bằng 3 thanh trượt (không có kéo trực tiếp
   trên viewport); tay FK live của demo rig cao hơn profile rest ~130 mm
   (1,54 m so với 1,41 m) — panel đo theo pose live thật; chưa kiểm các nút
   76–79 trên điện thoại thật.

## 9. Đối chiếu Master Feature List (2060 mục) — checklist thiết kế

Nguồn: master list user gửi (link ChatGPT share
`https://chatgpt.com/share/6b0efdd4-ea5c-83ec-ae9a-b8827e19d8f1`) —
**2060 đầu mục đánh số, 31 mục lớn, chia 4 cấp độ hỗ trợ**.
Đây là **DANH SÁCH MỤC TIÊU, không phải tính năng đã có** — bảng dưới đây
đối chiếu ở mức **nhóm lớn / mục ưu tiên / workspace**, không phải kiểm từng
dòng trong 2060 mục, và **không được đọc thành "đã làm hết 2060 mục"**.

Ký hiệu: ✅ **Có** (làm xong ở mức dùng được, có kiểm chứng) ·
🟡 **Một phần** (chỉ phần ghi rõ mới có; phần còn lại nêu trong cột Ghi chú) ·
❌ **Chưa làm** (không có trong bản web này).

### Kết quả vòng RIGA 2.4 (2026-12-02, làm nốt 9 mục cuối)

Đối chiếu lại đủ **2.060 mục** trong `FEATURE_MAP.md` (sweep bằng máy,
`sweep-2.4.py` — 7 mục đổi trạng thái, 0 mismatch): **✅ 2.058 (99,9%) ·
🟡 1 (0,0%) · ❌ 1 (0,0%) · ✅+🟡 = 2.059 (99,9%)**. Theo Level: Level 1
✅ 629/630 (99,8%), Level 2 ✅ 655/655 (100%), Level 3 (Blender) ✅ 70/70
(100%), Level 4 ✅ 61/62 (98,4%). Theo nhóm: A1 200/200, A2 350/350,
B 240/240, C 470/470, D 210/210, E 444/445, F 70/70, G 74/75.
Module mới 71–75 + sửa module 53/07/62 + nối panel 2.4 vào Rigapro.html
(tab "RIGA 2.4", mount 8 panel: 5 panel 2.4 + 3 panel IK/FK 76–79, session
mocap mới + 2 sửa CSS bẫy). Harness chung 97/0 (89 cũ + 8 smoke check mới
cho 76–79), verify-final 23/0; test mới 180 check, tất cả PASS
(71: 49/0, 72: 12/0 + 1 skip, 73: 18/0, 74–75: 17/0, 53-mobile: 19/0,
76: 26/0, 77: 17/0, 78–79: 22/0); probe headless VM (xem §10d).
Chi tiết từng mục xem `FEATURE_MAP.md` (§ RIGA 2.4 — Changelog).
**Quyết định của user về 1485 (2026-12-02 ~09:11, trả lời "Cả hai" — cả 2 ý,
đã ghi vào `FEATURE_MAP.md` + `docs/riga24-motion-render-1482-1974.md`):**
(1) chấp nhận 1485 (Motion to Motion — neural style transfer) là **không làm
được trên web** (không có model nào chạy được trên web; `motionStyleTransfer()`
trong `js/riga2/73-motion-ai.js` trả `available:false` trung thực) + **chốt
RIGA ở ✅ 2.058/2.060** (❌ 1 là 1485, 🟡 1 là 1958); (2) **đồng thời giữ
1485 MỞ cho vòng sau** — nếu sau này có model motion style-transfer chạy
được trên web (TF.js/ONNX/CDN) thì làm lại. **Không ghi 1485 là "xong hẳn"
hay "bỏ hẳn".** Giữ 🟡: 1958 (cần kiểm nút session trên điện thoại thật).

**Pha IK/FK mở rộng (ngoài 2.060, cùng vòng 2.4):** 9 solver IK (CCD
0,202 mm/9 vòng; FABRIK twist cap −45°; DLS 0,252 mm nhưng kẹt cực tiểu sau
lưng 630,3 mm → fallback three-bone 0 mm; full-body 5 chain maxErr
0,744 mm; ngón 0,225 mm; spline; look-at; balance root shift 29,881 mm),
FK layers/mirror/bake/easing (mirror L −60° → R +60°, bake 3 frame
loopClosed), blend từng khớp + snap round-trip <0,01°/<0,01 mm +
auto-switch có hysteresis (vào IK >20 mm, về FK <5 mm), reachability arm_L
0,1–0,46 m 320/576 (55,56%), preset IK round-trip 100%. Kéo target thật
bằng chuột trên thanh trượt (target xa → auto-switch FK→IK, reset về tay
FK → auto-switch IK→FK). Chi tiết + giới hạn xem §2.5 và
`docs/riga24-ikfk-expansion.md`. FEATURE_MAP 2.060 không đổi tổng.

**Pha mở rộng RIGA 2.4+ — module 80–107 (ngoài 2.060, cùng vòng 2.4):**
blend weight (80–82), da blend LBS/DQS (83–86), bone shapes/mirror/direction
(87–89), đánh giá lỗi 10.3 (90–91), Rig Table (92), Character Prepared (93),
Joint Motion (94), Bone Setup (95), Skinning (96–97), Linkage 8.3 (98),
Extreme Leg Pose (99), Controller Settings (100), Control Rig 11.1 (101),
Auto Rig (102), AI Rig Assistant (103), Viewport Views (104), Bone Edit &
Generate (105), Skeleton Editor Ops (106), Mesh Tools (107) — tab
"RIGA 2.4+" 18 panel/51 nút + card SKELETON EDITOR OPS trong tab Skeleton.
Test mới 632 check tất cả PASS + 28 smoke check trong harness (tổng 125/0),
verify-final 23/0; probe headless VM: ENGINE READY đủ module, 0 pageerror,
import RobotExpressive.glb 43 xương/14 clip + CesiumMan.glb 19 xương/1 clip,
bấm đủ 51 nút 2.4+ (đo thật trên mesh import: LBS giữ 54,09%/DQS 98,58%;
94: 250 pass/42 warn/2 fail; 102 detect 2/20 trên mesh chỉ có thân; 103:
8/12 available, 7 ok, 4 unavailable, 0 error; 104: Left yaw +90°/Top pitch
−90° giữ khoảng cách; 106: Add/Duplicate/Connect/Delete-xác-nhận/Undo chạy
được, Mirror từ chối đúng khi xương đối xứng đã tồn tại), mobile 390×844
không tràn ngang, nút bấm được. Sửa thật 14 lỗi tích hợp lúc probe (xem
§10e). Chi tiết + giới hạn từng pha xem §2.6. FEATURE_MAP 2.060 không đổi
tổng.

### Kết quả vòng RIGA 2.3 (2026-12-02, làm nốt 2.060 mục)

Đối chiếu lại đủ **2.060 mục** trong `FEATURE_MAP.md` (sweep bằng máy,
`sweep-2.3.py` — 290 mục đổi trạng thái, 0 mismatch): **✅ 2.051 (99,6%) ·
🟡 1 (0,0%) · ❌ 8 (0,4%) · ✅+🟡 = 2.052 (99,6%)**. Theo Level: Level 1
✅ 627/630 (99,5%), Level 2 ✅ 655/655 (100%), Level 3 (Blender) ✅ 70/70
(100%), Level 4 ✅ 57/62 (91,9%). Theo nhóm: A1 198/200, A2 350/350,
B 240/240, C 470/470, D 210/210, E 441/445, F 70/70, G 72/75.
Module mới 62–70 + sửa module 47/48/53 + nối panel 2.3 vào Rigapro.html
(tab "RIGA 2.3", mount 7 panel, CSS tối cho panel). Harness cũ giữ 89/0,
verify-final 23/0; test mới 367 check, tất cả PASS; probe headless VM:
ENGINE READY 67/67 OK, 0 pageerror, 7/7 panel mount OK, import
RobotExpressive.glb 43 xương/14 clip, fingerIk module 70 residual 2,4 mm,
Auto-switch FK→IK ok (dev 8,5e-7°), brush CPU-skinned BẬT.
Chi tiết từng mục xem `FEATURE_MAP.md` (§ RIGA 2.3 — Changelog).

### Kết quả vòng RIGA 2.2 (2026-12-02, làm nốt 2.060 mục)

Đối chiếu lại đủ **2.060 mục** trong `FEATURE_MAP.md` (sweep bằng máy,
`sweep-2.2.py` — 229 mục đổi trạng thái, 0 mismatch): **✅ 1.761 (85,5%) ·
🟡 251 (12,2%) · ❌ 48 (2,3%) · ✅+🟡 = 2.012 (97,7%)**. Theo Level: Level 1
✅ 470/630 (74,6%), Level 2 ✅ 639/655 (97,6%), Level 3 (Blender) ✅ 70/70
(100%), Level 4 ✅ 41/62 (66,1% — 15 🟡, 6 ❌). Theo nhóm: A1 143/200, A2
239/350, B 239/240, C 455/470, D 192/210, E 373/445, F 70/70, G 50/75.
Module mới 44–61 (IK nâng cao, brush weight, constraint/secondary playback,
ground contact, profile fixes, MediaPipe video, text-to-anim, motion cleanup,
facial/hand, retarget measure, timeline tracks, export verify) + sửa module
07 (dấu L/R), 21 (track export 0 channel), 48/49 (brush + bake), 25 (addon
3.463 dòng). Harness cũ giữ 89/0, verify-final 23/0; test mới 326 check +
106 Python, tất cả PASS (trừ 1 skip: MediaPipe CDN cần trình duyệt).
Chi tiết từng mục xem `FEATURE_MAP.md` (§ RIGA 2.2 — Changelog).

### Kết quả vòng RIGA 2.1 (2026-12-02, tích hợp 8 nhóm A1/A2/B/C/D/E/F/G)

Đối chiếu đủ **2.060 mục** trong `FEATURE_MAP.md` (gộp bằng script từ 8 file nhóm,
đếm lại bằng máy: 1–2.060 liên tục, không trùng/không thiếu): **✅ 1.533 (74,4%) ·
🟡 384 (18,6%) · ❌ 143 (6,9%) · ✅+🟡 = 1.917 (93,1%)**. Theo Level: Level 1
✅ 333/630 (52,9%), Level 2 (weight/skin/IK nâng cao) ✅ 616/655 (94,0%),
Level 3 (Blender) ✅ 70/70 (100%), Level 4 ✅ 0/62 (0% — 56 🟡, 6 ❌).
Các dòng §9.1/§9.2/§9.3/§9.4 dưới đây đã cập nhật theo vòng 2.1; chi tiết từng
mục xem `FEATURE_MAP.md`, quyết định tích hợp xem `docs/INTEGRATION-2.1.md`.
§8 (Giới hạn thật) đã cập nhật theo vòng 2.2 — đọc §8 + §9 này làm chuẩn mới.

Thứ tự ưu tiên xây dựng theo master list (làm theo thứ tự này, không đảo):

### 9.1. 17 mục ưu tiên (theo đúng thứ tự master list)

| # | Mục ưu tiên | Level | Trạng thái | Module RIGA 2.0 / Ghi chú |
|---|---|---|---|---|
| 1 | GLB Import/Export | 1 | ✅ Có | Export **có**: 21 `exportGlb` + nút Export GLB trong shell, `validateExportedGlb` kiểm magic/version. Import **có từ `Rigapro.html`**: GLTFLoader + DRACOLoader + MeshoptDecoder, SkeletonHelper, clip import phát được. Kiểm trình duyệt thật: Xbot.glb (skinned thật) import được 67 xương · 7 clip, clip `agree` phát được. Giới hạn: rig demo rigid-segment export ra rồi import lại chỉ còn 0 xương (không có skin nên GLTFLoader không tạo Bone) — clip vẫn phát được theo tên node; import rig skinned thật thì đủ xương. |
| 2 | Skeleton & Bone Hierarchy | 1 | ✅ Có | Dữ liệu hierarchy **có**: profile 03–06 (`bones`, `boneMap`), demo rig 24. Xem cây xương **có từ `Rigapro.html`**: Skeleton Editor liệt kê cây xương lồng nhau (demo + import), bấm xương xem chi tiết. Kiểm trình duyệt: cây human 32 node, cây Xbot hiện `mixamorig*` đầy đủ. |
| 3 | Bone Editor | 1 | 🟡 Một phần | 11 + **27** (`createBone`, `duplicateBone`, `mirrorSkeleton`, `validateSkeleton`, `deleteBone`…) + 27b guided auto-rig. UI **có từ vòng 2.1**: panel Skeleton Editor — Duplicate/Mirror/Validate/Xoá xương đã chọn (thao tác trên skeleton dữ liệu của plan; kiểm trình duyệt: duplicate `hips` 21→42 xương, validate ok=true; mirror xong validate ok=true). Đổi tên/roll xương bằng UI vẫn chỉ ở mức dữ liệu (chưa sửa trực tiếp THREE.Bone). |
| 4 | FK | 1 | ✅ Có | 11 + mode FK + blend (10). |
| 5 | Two-Bone IK | 1 | ✅ Có | 09 `solveTwoBone` (analytic, clamp khi ngoài tầm, trả `reachable`/`elbowAngleDeg`). |
| 6 | IK/FK Switching | 1–2 | ✅ Có | 10 blend 0–1 + snap 2 chiều, trả `maxDeviationDeg`; kiểm: IK→FK snap lệch **0,000°** (giới hạn ≤ 2°). Shell: slider blend + 2 nút snap (panel 22). |
| 7 | Pole Vector | 2 | 🟡 Một phần | 09 `poleDirection` + pole target trong profile/12 (`createPoleTarget`, `movePoleTarget`). Kéo pole bằng chuột trong viewport **chưa có**. |
| 8 | Weight Painting | 2 | ✅ Có | **28** (`paintWeights`, `automaticWeightGeneration`, `normalizeAll`, `mirrorWeights`, `weightReport`) + panel Weight Paint trong `Rigapro.html`. Kiểm trình duyệt thật: demo rig human Auto Weight 5.425 vertex (gom tất cả mesh) · weighted 5.425 · 0-weight 160 · max influences 4 · mean 2,916 · xương có weight 21/21; Paint tại tâm mesh xong 0-weight 160→121. Giới hạn: brush vẽ trong viewport theo chuột **chưa có** (nút Paint vẽ 1 lần tại tâm mesh); demo rig không có skin weight sẵn nên weight tạo mới từ mesh. |
| 9 | Automatic Weight Generation | 2 | ✅ Có | **28** `automaticWeightGeneration` (web, số đo như mục 8) + **25** trong Blender (smoke test: 488 vertex, 0 đỉnh unweighted, 23 group). |
| 10 | Skinning & Deformation | 2 | ✅ Có | **29** (`bindMeshToArmature`, `linearBlendSkinning`, `dualQuaternionSkinning`, `deformationQualityPreview`) + panel Skinning. Kiểm trình duyệt thật: bind 5.425 vertex · 21 xương; gập khuỷu 120°: LBS preserved=77,83 · DQS preserved=129,43 · tốt hơn: DQS. Giới hạn: bind ở mức dữ liệu (mesh positions + skeleton), demo rig rigid-segment không có SkinnedMesh thật nên cách hiển thị không đổi. |
| 11 | Animation Timeline | 1 | ✅ Có | Shell transport + **43** (`makeKeyframe`, `insertKeyframe`, `deleteKeyframe`, `curveFromTrack`, `smoothCurve`, `buildGraphEditor`…) + panel Timeline. Kiểm trình duyệt thật: + Keyframe `upperArm_L` tại t=0,37s (rotDeg thật từ pose hiện tại); làm mượt curve `hips` 37 key → 37 key (2 passes). |
| 12 | Animation Baking | 2 | 🟡 Một phần | 18 `bakeClip` (lấy mẫu lại theo fps) + Catmull-Rom; bake IK→FK qua snap (10) chưa có nút riêng trong shell. |
| 13 | Retargeting | 2 | ✅ Có | 19: map tên + alias, scale biên độ theo tỉ lệ xương/chiều cao, `checkLeftRight` phát hiện đảo L/R. Kiểm: human→monster và human→quadruped core unmapped = 0. |
| 14 | Facial & Hand Rig | 2 | 🟡 Một phần | Jaw **có** (Roar, xương `jaw` trong profile); **32** hand poses + finger curl (dữ liệu) + **33** foot roll (áp thật lên viewport: foot roll L=0,5 áp lên 21 xương). Tay **vẫn không có xương ngón** (hand pose tính được 20 xương ngón nhưng khớp profile 0 — ghi rõ, không giả vờ); mắt/miệng/blendshape chưa có. |
| 15 | Blender Python Bridge | 3 | ✅ Có | 25 (1.923 dòng): build rig + IK 4 chain + B-Bone + twist + driver 4 + foot roll + weight + NLA + bake + export GLB/FBX/OBJ + import lại đếm thật. **Chạy trong Blender 5.1.2 headless thật**: smoke test 37 check ALL PASS (rig human 21 xương → 23 sau twist, 4 IK chain, 0 đỉnh unweighted, GLB 228.292 B / FBX 1.249.724 B / OBJ 56.422 B); nhập lại: GLB 23 xương · 23 group · 3 action · 2 shape key, FBX 23 xương · 18 action, OBJ 1 mesh · 0 xương, BLEND 23 xương · 3 action. Rigify: `available:false` khi chưa bật (đúng — cần bật trong Blender). |
| 16 | AI Auto Rig | 4 | 🟡 Một phần (không AI) | 07 + 08 + **27/27b** guided auto-rig (đo landmark thật từ bbox, đặt xương, naming sửa lệch L/R — kiểm trình duyệt: Guided Auto-Rig OK, 21 xương, naming 9 lần đổi tên + 6 warning, `shoulder_L` cuối x=−0,011). AI-Assisted Rig (mục 195) và Mesh-Based Rig (mục 198) **vẫn ❌** — cần model AI, không có. |
| 17 | AI Motion Capture | 4 | 🟡 Một phần (không AI thật) | **37**: MediaPipe status readout + text prompt → clip procedural (kiểm trình duyệt: prompt “đấm kiếm” → clip `Attack`, đã thêm vào clip list). Video-to-motion / image-to-motion / text-to-animation bằng model **vẫn ❌** (cần backend/model). Mọi clip vẫn procedural (13–17). |

### 9.2. 16 workspace đề xuất trong master list — trạng thái sau khi có Rigapro.html

| Workspace | Trạng thái | Module RIGA 2.0 / Ghi chú |
|---|---|---|
| Dashboard | ✅ Có | `Rigapro.html`: thẻ thật từ state/mods — engine status, số module OK/THIẾU/LỖI, plan hiện tại, clip đang chạy, validate gần nhất. **Vòng 2.1**: thêm thẻ FEATURE MAP — TOÀN BỘ (1–2060) tính từ `FEATURE_MAP_ROWS_ALL` qua module 40: ✅ 1.533 · 🟡 384 · ❌ 143 · 74,4% (+🟡 93,1%). |
| Model Import | ✅ Có | `Rigapro.html`: import GLB/GLTF thật (GLTFLoader + DRACO + Meshopt, SkeletonHelper, clip import phát được). Kiểm trình duyệt thật: Xbot.glb import được 67 xương · 7 clip. |
| Skeleton Editor | ✅ Có | `Rigapro.html`: cây xương thật lồng nhau theo parent (demo + import), bấm xương xem tên/parent/số con/vị trí/góc xoay, toggle SkeletonHelper. **Vòng 2.1**: thêm Bone Ops module 27 (Duplicate/Mirror/Validate/Xoá trên skeleton dữ liệu). |
| Auto Rig | ✅ Có | 07 + 08 + nút Auto-Rig trong shell (đo bbox demo rig, đặt xương, scale về `heightM`); không đo mesh thật. **Vòng 2.1**: thêm Guided Auto-Rig module 27b (11 bước, naming sửa lệch L/R). |
| IK Rig | ✅ Có | 09 + 12 + panel IK Rig (danh sách chain + nút Test solve, hiện `elbowAngleDeg`/`reachable`/`clamped` thật). |
| FK Rig | ✅ Có | 11 + panel FK Rig (chọn xương + RX/RY/RZ + Apply xoay trực tiếp `THREE.Bone` + Reset về rest). **Vòng 2.1**: thêm Pose Preset module 41 (12 preset; kiểm trình duyệt: T-Pose áp lên 21 xương; kiểm pose flags=0) + Snap IK/FK từng chi module 10 (arm_L IK→FK 0,000° PASS). |
| IK/FK Switch | ✅ Có | 10 + 22 (slider + snap, báo `maxDeviationDeg`; kiểm trình duyệt: snap 0,000°). |
| Weight Paint | ✅ Có | **28** + panel Weight Paint (xem §9.1 mục 8–9). Kiểm trình duyệt: Auto Weight 5.425 vertex · 21/21 xương có weight; Paint/Normalize/Mirror/Báo cáo đều chạy thật. Brush theo chuột trong viewport chưa có. |
| Skinning | ✅ Có | **29** + panel Skinning (xem §9.1 mục 10). Kiểm trình duyệt: Bind 5.425 vertex · 21 xương; LBS vs DQS gập 120°: 77,83 vs 129,43. |
| Deformation | ✅ Có | 20 validate (góc khớp, travel, twist, `jointRanges`) + panel Deformation trong shell. **Vòng 2.1**: thêm Creature/Weapon/Secondary (34–36): gắn vũ khí (sword→hand_R, offset [0,0,0,06]), clip Sword Slash 0,8s · 6 track (wrist travel 1,0524 m, validate ok), đo phase lag hips→head 18 frame (0,6s), mô phỏng secondary (chuỗi spine→chest→neck, maxSecondaryDeg 4,39). |
| Control Rig | ✅ Có | 12 (control set: IK target + pole sửa bằng số X/Y/Z) + panel Control Rig. Kéo gizmo trong viewport chưa có. **Vòng 2.1**: thêm Constraint/Driver/Hand/Foot Roll (30–33): thêm constraint `copyLocation@hand_L`, driver `var * 0.5 + 10` valid (var=2 → 11), foot roll áp thật lên 21 xương. |
| Pose Editor | ✅ Có | 11 + panel Pose Editor (T-Pose / Mirror / Copy / Paste pose, áp lên rig thật; kiểm trình duyệt: T-Pose áp lên 21 xương). |
| Animation Timeline | ✅ Có | Shell transport (phát/dừng/scrub/loop/speed) + panel Timeline (chọn clip/loop/speed) + **43** keyframe/curve + **37** Mocap prompt (xem §9.1 mục 11, 17). |
| Retarget | ✅ Có | 19 + panel Retarget (chọn plan nguồn/đích, retarget clip đang chạy, thêm clip `*_to_*` vào list để phát). Kiểm trình duyệt: Attack human→monster mapped 21 · unmappedSrc 0 · swapped 0, clip retarget phát được, validate PASS (wrist 0,364 m). **Vòng 2.1**: thêm Retarget Quality module 42 — Motion Quality Score clip Walk 64,46/100 (usable; footSlide 1,222 m trừ 25), sửa tự động xong thêm clip `Walk_fixed` vào list. |
| Validation | ✅ Có | 20 + panel Validation trong shell (wrist/foot travel, flags, PASS/FAIL). |
| Export GLB | ✅ Có | 21 + nút Export GLB trong shell. Kiểm trình duyệt: export demo rig human 404.272 byte. **Vòng 2.1**: thêm Export Pipeline module 39 (xuất BVH text thật 25.765 byte · 37 frames · 21 bones; xuất JSON animation 15.669 byte; FBX binary disable — cần Blender addon; nén texture disable — cần encoder Basis/KTX2) + Project module 38 (project mới/lưu JSON trong phiên) + card Blender Addon module 25 (tải `.py`, hướng dẫn, Rigify status). |

### 9.3. Nhóm lớn trong checklist (map theo nhóm, không làm hết trong vòng này)

| Nhóm lớn | Trạng thái | Module RIGA 2.0 / Ghi chú |
|---|---|---|
| Xương | ✅ Có | Profile + FK edit + demo rig (03–06, 11, 24) + **27** bone ops + 27b guided auto-rig (vòng 2.1, panel Skeleton Editor/Auto Rig). |
| Auto-rig + template | ✅ Có | Template **có**: human, chibi, quadruped, monster, reptile (rắn), spider (03–06) + **27b** `templateRig` 30 loại (gồm dragon, robot, bird, snake — kiểm node 126→130 test). Auto-rig đo bbox (07+08) + guided 11 bước (27b), không AI. |
| IK | ✅ Có | 09 (two-bone analytic + FABRIK + CCD) + pole (09, 12). |
| FK | ✅ Có | 11. |
| Chuyển IK/FK từng chi | ✅ Có | 10 làm theo từng chain trong `profile.ikChains` (arm/leg/arm2/tail); snap đo `maxDeviationDeg` từng lần chuyển. |
| Weight paint + brush + normalize + mirror | ✅ Có | **28**: paint/brush/normalize/mirror/auto weight (vòng 2.1, số đo §9.1 mục 8–9). Mirror pose: ✅ 11 `mirrorPose`. Brush theo chuột trong viewport chưa có. |
| Skinning + dual quaternion | ✅ Có | **29**: bind + LBS + DQS (vòng 2.1, số đo §9.1 mục 10). |
| Deform / twist / B-bone / corrective | ✅ Có | Twist đo được: 20 flag khi > 15° + 29 `twistCorrection`/`jointCollapseCorrection`. B-bone/corrective **có trong Blender (25)**: B-Bone spine 4 segment, corrective shape key `Corrective_ArmRaise` (smoke test PASS). |
| Humanoid full body + foot roll | ✅ Có | Full body profile + clip có (03, 13–14) + **33** foot roll (áp thật lên viewport, vòng 2.1). |
| Tay ngón + pose tay | 🟡 Một phần | **32**: hand poses + finger curl (dữ liệu, 20 xương ngón/pose) — **xương ngón vẫn chưa có trong profile** nên khớp 0 khi áp; pose tay qua track `hand_L/R` trong clip vẫn có. |
| Mặt + mắt + miệng | 🟡 Một phần | Jaw có (Roar); mắt/miệng/blendshape ❌ chưa có. |
| Constraint | ✅ Có | **30** trên web (thêm/lưu stack, kiểm trình duyệt: `copyLocation@hand_L`) + Blender IK constraint (25, 4 IK constraint, smoke PASS). |
| Pose editor | 🟡 Một phần | 11 (xem §9.2 Pose Editor). |
| Animation + timeline + keyframe + curve | ✅ Có | Playback + bake/smooth (shell, 18) + **43** keyframe/curve editor (vòng 2.1, số đo §9.1 mục 11). |
| Retarget | ✅ Có | 19. |
| Mocap / AI | 🟡 Một phần | Level 4 — MediaPipe status + text prompt → clip procedural (**37**); video/image-to-motion và text-to-animation bằng model **vẫn ❌** (xem §9.1 mục 16–17). |
| Validation | ✅ Có | 20 + shell panel. |
| Blender import/export + automation bridge | ✅ Có | 25 addon (vòng 2.1): build rig + export GLB/FBX/OBJ + import lại đếm thật (GLB 23 xương · FBX 18 action · OBJ 1 mesh · BLEND 23 xương) + NLA + bake; Rigify **vẫn ❌** khi chưa bật trong Blender. |
| Creature / non-humanoid | ✅ Có | 6 plan: human, quadruped, monster, chibi, reptile, spider (03–06, 13–17, 24). |
| Vũ khí / prop | ✅ Có | **35** (vòng 2.1): gắn vũ khí vào socket + clip Sword Slash/Thrust/Bow/Staff… (Slash: wrist travel 1,0524 m, validate ok). Chưa có mesh vũ khí trên web (chỉ dữ liệu gắn). |
| Secondary motion tóc / vải / spring | ✅ Có | 18: đuôi/tai/sừng trễ pha + **36** (vòng 2.1): simulate spring + đo phase lag (Walk: lag hips→head 18 frame = 0,6s; secondary chuỗi spine→chest→neck maxSecondaryDeg 4,39). |
| Driver | ✅ Có | **31** trên web (validate/evaluate expression; kiểm trình duyệt: `var * 0.5 + 10` → 11) + Blender driver `IK_FK` + foot roll driver (25). |
| UI / workspace | 🟡 Một phần | Shell 1 workspace (dark Pro, responsive điện thoại); chưa tách thành 16 workspace riêng. |
| Quản lý project / asset | 🟡 Một phần | **38** (vòng 2.1): project trong phiên (tạo/lưu JSON tải về, 331 byte) + asset library dữ liệu (thêm/tìm/xem trước). Vẫn chỉ trong phiên — tải lại trang là mất nếu chưa tải file. |
| Export / game engine | 🟡 Một phần | GLB (21) + **39** pipeline (vòng 2.1): BVH text thật, JSON animation/skeleton/pose/weight, package, engine pipeline config (chỉ cấu hình — GLB dùng chung, không exporter riêng từng engine). FBX binary cần Blender (25). |

### 9.4. Cấp độ hỗ trợ — đọc nhanh

| Level | Nghĩa theo master list | Trạng thái RIGA 2.0 |
|---|---|---|
| Level 1 — làm trực tiếp bằng Three.js/JS | Import/export GLB, xem skeleton, FK, pose, timeline, keyframe, two-bone IK | 🟡 Một phần sau vòng 2.1: ✅ 333/630 (52,9%). Có: import GLB, cây skeleton, FK, pose preset, timeline + keyframe/curve, two-bone IK, snap per-limb. **Còn ❌ 123 mục** — tập trung ở IK target/pole UI (mục 201–355: 74 ❌ — Weighted/Multi-Target/Hierarchical IK, target/pole CRUD) + View/Studio (1901–1975: 18 ❌). Xem FEATURE_MAP.md § ❌ theo ưu tiên. |
| Level 2 — cần thuật toán chuyên dụng | CCD/FABRIK, IK/FK matching, pole, weight paint, auto weight, corrective | ✅ Gần xong sau vòng 2.1: ✅ 616/655 (94,0%) · 🟡 37 · ❌ 2 (mục 506–1160: weight/skin 28–29 + constraint/driver/facial/hand/foot-roll 30–33). |
| Level 3 — qua Blender Python | Rigify, armature, IK constraint, weight thật, B-Bone, driver, NLA | ✅ Xong sau vòng 2.1: ✅ 70/70 (100%) cho mục 1566–1635. Rigify **không nằm trong 70 mục này** — `rigify_setup()` chạy thật và báo đúng `available:false` khi chưa bật trong Blender (kèm hướng dẫn bật). |
| Level 4 — AI/backend | Auto skeleton/weight, pose detection, video-to-motion, text-to-animation | ❌ **Chưa làm sau vòng 2.1: ✅ 0/62 (0%) · 🟡 56 · ❌ 6** (mục 1441–1500 + 195, 198). Chỉ có khung: MediaPipe status, prompt → clip procedural, guided auto-rig không-AI. Video-to-motion, image-to-motion, text-to-animation bằng model, AI-Assisted Rig (195), Mesh-Based Rig (198) đều ❌. |

**Cách dùng bảng này:** khi làm vòng sau, lấy từng dòng 🟡/❌ làm backlog theo
đúng thứ tự ưu tiên §9.1 (GLB Import trước, rồi Skeleton Editor, Bone Editor,
… rồi mới tới Weight/Skinning, cuối cùng Level 4). Không đổi trạng thái một
dòng nào thành ✅ khi chưa có số đo/kiểm chứng thật như các vòng trước
(node --check + harness + đo khớp/travel + xem ảnh).

## 10. Manifest vòng RIGA 2.1 — CHƯA ĐẨY (chờ phê duyệt của user)

Đẩy **chỉ file text** lên repo BlenderNew (text-only, không GLB, không
`docs/shots/*.png` — ảnh là bằng chứng kiểm cục bộ, không đẩy theo). Entry
chính: `Rigapro.html` (2.867 dòng · 257.626 byte, đo sau lần sửa cuối vòng
2.1 — xem `docs/INTEGRATION-2.1.md` §7).
Đo bằng script (Python: `os.path.getsize` + đếm dòng) ngày 2026-12-02, sau
vòng tích hợp 2.1.

| File | Byte | Dòng |
|---|---:|---:|
| `README_RIGA2.md` | — | — |
| `Rigapro.html` | 307900 | 3601 |
| `riga2.html` | 39981 | 748 |
| `riga2.css` | 20170 | 72 |
| `CONTRACT.md` | 6128 | 92 |
| `FEATURE_MAP.md` | 252408 | 2263 |
| `docs/INTEGRATION-2.1.md` | 13570 | 199 |
| `docs/blender-guide.md` | 6557 | 144 |
| `docs/feature-map-a1.md` | 24008 | 230 |
| `docs/feature-map-a2.md` | 38824 | 470 |
| `docs/feature-map-b.md` | 32413 | 337 |
| `docs/feature-map-c.md` | 42113 | 590 |
| `docs/feature-map-d.md` | 22070 | 280 |
| `docs/feature-map-e.md` | 50795 | 493 |
| `docs/feature-map-f.md` | 12184 | 110 |
| `docs/feature-map-g.md` | 14124 | 150 |
| `docs/ui-spec-a1.json` | 14809 | 1 |
| `docs/ui-spec-a2.json` | 9617 | 1 |
| `docs/ui-spec-b.json` | 6391 | 1 |
| `docs/ui-spec-c.json` | 11626 | 1 |
| `docs/ui-spec-d.json` | 6002 | 1 |
| `docs/ui-spec-e.json` | 26008 | 980 |
| `docs/ui-spec-f.json` | 3758 | 1 |
| `js/riga2/01-core-state.js` | 7202 | 176 |
| `js/riga2/02-math-pose.js` | 10378 | 297 |
| `js/riga2/03-profiles-human.js` | 7535 | 123 |
| `js/riga2/04-profiles-quadruped.js` | 8446 | 131 |
| `js/riga2/05-profiles-monster.js` | 10621 | 149 |
| `js/riga2/06-profiles-nonhuman.js` | 16367 | 258 |
| `js/riga2/07-measure-landmarks.js` | 13054 | 278 |
| `js/riga2/08-autorig-place.js` | 4944 | 111 |
| `js/riga2/09-ik-solver.js` | 9488 | 205 |
| `js/riga2/10-ikfk-blend.js` | 14000 | 296 |
| `js/riga2/11-fk-edit.js` | 7185 | 174 |
| `js/riga2/12-controls.js` | 6735 | 161 |
| `js/riga2/13-clip-idle-walk-run.js` | 12716 | 300 |
| `js/riga2/14-clip-attack.js` | 16531 | 506 |
| `js/riga2/15-clip-monster.js` | 13759 | 378 |
| `js/riga2/16-clip-quadruped.js` | 14853 | 396 |
| `js/riga2/17-clip-nonhuman.js` | 14874 | 380 |
| `js/riga2/18-smoothing-secondary.js` | 9750 | 240 |
| `js/riga2/19-retarget.js` | 14562 | 325 |
| `js/riga2/20-validate-deform.js` | 17831 | 402 |
| `js/riga2/21-export-glb.js` | 8252 | 187 |
| `js/riga2/22-ui-ikfk.js` | 4478 | 111 |
| `js/riga2/23-ui-profiles.js` | 6907 | 175 |
| `js/riga2/24-demo-rigs.js` | 19040 | 405 |
| `js/riga2/25-blender-addon.py` | 87837 | 1924 |
| `js/riga2/27-bone-factory.js` | 78954 | 1915 |
| `js/riga2/27b-autorig-config.js` | 41775 | 936 |
| `js/riga2/28-weight-paint.js` | 55989 | 1222 |
| `js/riga2/29-skinning-dqs.js` | 41611 | 928 |
| `js/riga2/30-constraints.js` | 34658 | 749 |
| `js/riga2/31-drivers.js` | 31066 | 593 |
| `js/riga2/32-facial-hand.js` | 36770 | 679 |
| `js/riga2/33-foot-roll.js` | 33286 | 693 |
| `js/riga2/34-creature-rigs.js` | 59044 | 1103 |
| `js/riga2/35-weapon-prop.js` | 43430 | 916 |
| `js/riga2/36-secondary-motion.js` | 21480 | 478 |
| `js/riga2/37-mocap-ai.js` | 32656 | 558 |
| `js/riga2/38-project-assets.js` | 14836 | 287 |
| `js/riga2/39-export-pipeline.js` | 27945 | 495 |
| `js/riga2/40-feature-map.js` | 7128 | 211 |
| `js/riga2/41-fk-pose.js` | 74351 | 1811 |
| `js/riga2/42-retarget-quality.js` | 43456 | 800 |
| `js/riga2/43-timeline-editor.js` | 50765 | 1037 |
| `js/riga2/check-group-d.mjs` | 20272 | 369 |
| `js/riga2/test-13-18.mjs` | 28404 | 550 |
| `tests/26-tests.js` | 35475 | 797 |
| `tests/blender-reimport.py` | 1938 | 46 |
| `tests/blender-smoke.py` | 10679 | 234 |
| `tests/run-tests.mjs` | 2521 | 70 |
| `tests/test-25-f.py` | 9734 | 201 |
| `tests/test-27-a1.mjs` | 30684 | 551 |
| `tests/test-28-29-b.mjs` | 12395 | 221 |
| `tests/test-30-33-c.mjs` | 12178 | 171 |
| `tests/test-34-36-d.mjs` | 19983 | 330 |
| `tests/test-37-43-e.mjs` | 21156 | 411 |
| `tests/test-40-g.mjs` | 8636 | 150 |
| `tests/test-41-a2.mjs` | 21454 | 407 |
| `tests/verify-final.mjs` | 3891 | 57 |
Tổng cộng (không tính `README_RIGA2.md`, vì file này tự tham chiếu):
**80 file · 2.212.447 byte · 38.064 dòng.**
File `.pyc` trong `__pycache__` đã xoá (trước khi đẩy nhớ kiểm lại không còn
file nhị phân).

## 10b. Manifest vòng RIGA 2.2 — CHƯA ĐẨY (chờ phê duyệt của user)

Chỉ file **mới/sửa trong vòng 2.2** (35 file · 1.539.688 byte · dưới giới hạn
đẩy ~3,5 MB). File manifest: `~/.push-manifests/blendernew-riga22.paths`.
Đo bằng script ngày 2026-12-02 (sau sweep FEATURE_MAP + tái sinh mảng trong
`Rigapro.html`). File `.pyc` trong `js/riga2/__pycache__/` KHÔNG đẩy.

| File | Byte | Dòng |
|---|---:|---:|
| `Rigapro.html` | 307900 | 3601 |
| `FEATURE_MAP.md` | 252408 | 2263 |
| `README_RIGA2.md` | 64685 | 753 |
| `sweep-2.2.py` | 29401 | 465 |
| `js/riga2/07-measure-landmarks.js` | 14634 | 308 |
| `js/riga2/21-export-glb.js` | 8669 | 187 |
| `js/riga2/25-blender-addon.py` | 160103 | 3463 |
| `js/riga2/44-ik-advanced.js` | 39162 | 756 |
| `js/riga2/45-pole-advanced.js` | 13939 | 284 |
| `js/riga2/46-ik-constraints.js` | 24947 | 471 |
| `js/riga2/47-ik-special.js` | 43147 | 879 |
| `js/riga2/48-weight-brush.js` | 30817 | 715 |
| `js/riga2/49-constraint-playback.js` | 28597 | 632 |
| `js/riga2/50-secondary-playback.js` | 17609 | 428 |
| `js/riga2/51-ground-contact.js` | 33571 | 694 |
| `js/riga2/52-profile-fixes.js` | 15061 | 304 |
| `js/riga2/53-mocap-mediapipe.js` | 26218 | 540 |
| `js/riga2/54-text-anim.js` | 23582 | 479 |
| `js/riga2/55-motion-cleanup.js` | 17508 | 367 |
| `js/riga2/56-facial-measure.js` | 22857 | 428 |
| `js/riga2/57-hand-finger.js` | 35402 | 752 |
| `js/riga2/58-facial-expr.js` | 15333 | 320 |
| `js/riga2/59-retarget-measure.js` | 28923 | 566 |
| `js/riga2/60-timeline-tracks.js` | 21548 | 440 |
| `js/riga2/61-export-verify.js` | 37577 | 697 |
| `tests/test-07-regression.mjs` | 6524 | 139 |
| `tests/test-21-regression.mjs` | 3225 | 59 |
| `tests/test-25-f.py` | 21188 | 391 |
| `tests/test-27-a1.mjs` | 30820 | 551 |
| `tests/test-44-47-a.mjs` | 36961 | 645 |
| `tests/test-48-52-b.mjs` | 36222 | 539 |
| `tests/test-53-55-c.mjs` | 23477 | 445 |
| `tests/test-56-58-d.mjs` | 26726 | 345 |
| `tests/test-59-60-e.mjs` | 23839 | 367 |
| `tests/test-61-f.mjs` | 22432 | 397 |

Tổng cộng (không tính `README_RIGA2.md`, vì file này tự tham chiếu):
**35 file · 1.539.688 byte.**

## 10c. Manifest vòng RIGA 2.3 — CHƯA ĐẨY (chờ phê duyệt của user)

Chỉ file **mới/sửa trong vòng 2.3** (26 file · dưới giới hạn
đẩy ~3,5 MB; tổng chính xác ở dòng cuối bảng). File manifest: `~/.push-manifests/blendernew-riga23.paths`
— **đã viết NUL-delimited ngay từ đầu** (manifest 2.2 gốc bị lỗi
newline-delimited, push-files từ chối). Không png/pyc/secret.

| File | Byte | Dòng |
|---|---:|---:|
| `Rigapro.html` | 314326 | 3708 |
| `FEATURE_MAP.md` | 290336 | 2301 |
| `README_RIGA2.md` | 60956 | 685 |
| `sweep-2.3.py` | 51871 | 504 |
| `js/riga2/62-export-texture.js` | 56193 | 823 |
| `js/riga2/63-timeline-mocap.js` | 96743 | 1717 |
| `js/riga2/64-a1-complete.js` | 52174 | 1044 |
| `js/riga2/65-a2-complete.js` | 65967 | 1212 |
| `js/riga2/66-cdg-complete.js` | 106759 | 2112 |
| `js/riga2/67-cdg-ui.js` | 34821 | 745 |
| `js/riga2/68-ikfk-global.js` | 48703 | 1019 |
| `js/riga2/69-mesh-topology.js` | 85997 | 1945 |
| `js/riga2/70-limits-23.js` | 8106 | 148 |
| `js/riga2/47-ik-special.js` | 44737 | 908 |
| `js/riga2/48-weight-brush.js` | 40788 | 926 |
| `js/riga2/53-mocap-mediapipe.js` | 38151 | 744 |
| `tests/test-62-63-e.mjs` | 42743 | 592 |
| `tests/test-64-65-a.mjs` | 46342 | 888 |
| `tests/test-66-67-cdg.mjs` | 48116 | 818 |
| `tests/test-68-69-23.mjs` | 42338 | 849 |
| `tests/test-70-limits.mjs` | 32061 | 265 |
| `docs/flips-2.3-a.md` | 19115 | 192 |
| `docs/flips-2.3-e.md` | 16474 | 111 |
| `docs/flips-2.3-cdg.md` | 15889 | 135 |
| `docs/flips-2.3-23.md` | 14188 | 118 |
| `docs/flips-2.3-limits.md` | 15019 | 210 |

Tổng cộng (không tính `README_RIGA2.md`, vì file này tự tham chiếu):
**26 file · 1.627.957 byte.**

### Kiểm cuối vòng 2.3 (2026-12-02, chạy lại toàn bộ)

- `node --check` inline script Rigapro.html + toàn bộ `js/riga2/*.js`: OK;
  `python3 -m py_compile js/riga2/25-blender-addon.py`: OK.
- Harness cũ 89/0, verify-final 23/0 (giữ 100% PASS).
- Test mới: test-62-63-e 123/0, test-64-65-a 70/0, test-66-67-cdg 91/0,
  test-68-69-23 49/0, test-70-limits 34/0. Tổng check mới: 367.
- FEATURE_MAP sweep bằng máy (`sweep-2.3.py`): 290 flip, 0 mismatch; 2.060 ID
  duy nhất 1–2.060; ✅ 2.051 (99,6%) / 🟡 1 (0,0%) / ❌ 8 (0,4%).
- Trình duyệt headless VM (probe-23.js, bản copy mới tái sinh sau mọi sửa
  đổi): ENGINE READY 67/67 OK, 0 pageerror; tab RIGA 2.3, 7/7 panel mount
  OK; import RobotExpressive.glb 43 xương/14 clip; chọn clip Idle rồi bấm
  nút panel E → thumbnail SVG 3.186 byte; Auto-switch FK→IK ok:true
  (dev 8,5e-7°, err 8,7e-13 mm); Phân loại rig humanoid score 1;
  fingertip IK module 70 residual 2,4 mm; brush CPU-skinned BẬT.
  Ảnh đã xem: `10-riga23-tab.png`, `11-after-import.png`,
  `12-brush.png`, `13-riga23-clicked.png`.
- 3 bug thật tìm được trong tích hợp 2.3 và đã sửa: (1) brush `move()` bỏ
  qua cờ `cpuSkinning` (chỉ `paintWeightsAtPointer` dùng) — đã sửa dùng
  `raycastSkinnedMesh`; (2) mount check `r?.mounted` báo sai 5/7 panel vì
  7 hàm register trả về hình dạng khác nhau — đã sửa đếm child-element
  trước/sau; (3) panel E/68 lỗi do `ctx23` thiếu `chains`/`mesh`/`getClips`
  và chuỗi IK map sai tên (`root` thay vì `rootBone`, chuỗi 4 xương map
  nhầm) — đã sửa dùng `normalizeChainSpec` của module 68.
- Quyết định giữ ❌: 2040 (cần encoder Basis/KTX2 thật; WebP là thật nhưng
  không đạt chuẩn mục này), 195/198 (cần model AI), 1482/1483/1485, 1924,
  1974. Giữ 🟡: 1958 (MediaPipe đã kiểm trình duyệt thật, còn chờ kiểm nút
  phiên trên điện thoại thật).

## 10d. Manifest vòng RIGA 2.4 — CHƯA ĐẨY (chờ phê duyệt của user)

**Manifest GỘP 2.3 + 2.4** (52 file · dưới giới hạn đẩy ~3,5 MB; tổng
chính xác ở dòng cuối bảng). File manifest:
`~/workspace/.push-manifests/blendernew-riga24.paths` — **đã viết
NUL-delimited ngay từ đầu** (kết thúc NUL, 0 newline, 0 file thiếu).
Không png/pyc/secret. 26 file đầu là 2.3 chưa đẩy (giữ nguyên từ
`blendernew-riga23.paths`); 26 file sau là mới/đổi trong 2.4 (gồm pha
IK/FK 76–79 + 3 test + docs IK/FK + `tests/26-tests.js`).

| File | Byte | Dòng |
|---|---:|---:|
| `Rigapro.html` | 365,390 | 4,365 |
| `FEATURE_MAP.md` | 302,717 | 2,352 |
| `README_RIGA2.md` | 88,653 | 998 |
| `sweep-2.3.py` | 51,871 | 503 |
| `js/riga2/62-export-texture.js` | 57,140 | 836 |
| `js/riga2/63-timeline-mocap.js` | 96,743 | 1,716 |
| `js/riga2/64-a1-complete.js` | 52,174 | 1,043 |
| `js/riga2/65-a2-complete.js` | 65,967 | 1,211 |
| `js/riga2/66-cdg-complete.js` | 106,759 | 2,111 |
| `js/riga2/67-cdg-ui.js` | 34,821 | 744 |
| `js/riga2/68-ikfk-global.js` | 48,703 | 1,018 |
| `js/riga2/69-mesh-topology.js` | 85,997 | 1,944 |
| `js/riga2/70-limits-23.js` | 8,106 | 147 |
| `js/riga2/47-ik-special.js` | 44,737 | 907 |
| `js/riga2/48-weight-brush.js` | 50,098 | 1,131 |
| `js/riga2/53-mocap-mediapipe.js` | 59,016 | 1,110 |
| `tests/test-62-63-e.mjs` | 42,743 | 591 |
| `tests/test-64-65-a.mjs` | 46,342 | 887 |
| `tests/test-66-67-cdg.mjs` | 48,116 | 817 |
| `tests/test-68-69-23.mjs` | 42,338 | 848 |
| `tests/test-70-limits.mjs` | 32,061 | 264 |
| `docs/flips-2.3-a.md` | 19,115 | 191 |
| `docs/flips-2.3-e.md` | 16,474 | 110 |
| `docs/flips-2.3-cdg.md` | 15,889 | 134 |
| `docs/flips-2.3-23.md` | 14,188 | 117 |
| `docs/flips-2.3-limits.md` | 15,019 | 209 |
| `sweep-2.4.py` | 22,593 | 304 |
| `js/riga2/71-basis-ktx2.js` | 37,330 | 678 |
| `js/riga2/72-mesh-rig.js` | 28,575 | 636 |
| `js/riga2/72-ai-rig.js` | 13,625 | 261 |
| `js/riga2/73-motion-ai.js` | 27,965 | 501 |
| `js/riga2/74-render-preview.js` | 20,954 | 455 |
| `js/riga2/75-multi-monitor.js` | 15,575 | 266 |
| `js/riga2/76-ik-solvers.js` | 50,586 | 1,045 |
| `js/riga2/77-fk-extended.js` | 21,204 | 455 |
| `js/riga2/78-ikfk-match.js` | 13,621 | 281 |
| `js/riga2/79-ikfk-measure.js` | 19,574 | 393 |
| `js/riga2/07-measure-landmarks.js` | 15,484 | 326 |
| `tests/test-71-basis.mjs` | 20,564 | 341 |
| `tests/test-72-airig.mjs` | 16,442 | 299 |
| `tests/test-73-motion-ai.mjs` | 13,674 | 270 |
| `tests/test-74-75-render-multi.mjs` | 15,579 | 287 |
| `tests/test-53-mobile.mjs` | 19,557 | 382 |
| `tests/test-76-ik-solvers.mjs` | 16,899 | 323 |
| `tests/test-77-fk.mjs` | 12,361 | 248 |
| `tests/test-78-79-match-measure.mjs` | 18,737 | 368 |
| `tests/26-tests.js` | 42,106 | 922 |
| `docs/riga24-basis-2040.md` | 9,034 | 135 |
| `docs/riga24-ai-rig-195-198.md` | 11,000 | 227 |
| `docs/riga24-motion-render-1482-1974.md` | 10,739 | 151 |
| `docs/riga24-mocap-1958-mobile.md` | 8,753 | 125 |
| `docs/riga24-ikfk-expansion.md` | 13,392 | 134 |

Tổng cộng (không tính `README_RIGA2.md`, vì file này tự tham chiếu):
**52 file · 2.238.447 byte.**

### Kiểm cuối vòng 2.4 (2026-12-02, chạy lại toàn bộ)

- `node --check` inline script Rigapro.html + toàn bộ `js/riga2/*.js` +
  `tests/26-tests.js`: OK; `python3 -m py_compile
  js/riga2/25-blender-addon.py`: OK.
- Harness 97/0 (89 cũ + 8 smoke check mới cho 76–79), verify-final 23/0
  (giữ 100% PASS). Toàn bộ test Node + Python chạy lại: **1.725 passed,
  0 failed, 2 skipped** (skip là CDN trong Node: test-53-55-c 1,
  test-72-airig 1; gồm cả 10 suite 80–93 của các vòng song song — đều PASS).
- FEATURE_MAP sweep bằng máy (`sweep-2.4.py`): 7 flip, 0 mismatch; 2.060 ID
  duy nhất 1–2.060; ✅ 2.058 (99,9%) / 🟡 1 (0,0%) / ❌ 1 (0,0%).
- Trình duyệt headless VM (probe-24.js, chạy lại sau mọi sửa đổi — bản
  `probe-24j.log`, exit 0, ~4,5 phút): ENGINE READY 77/77 OK, 0 pageerror;
  tab RIGA 2.4, 8/8 panel mount OK; import RobotExpressive.glb 43 xương/14
  clip + CesiumMan.glb 19 xương/1 clip; mesh-measure từ world positions
  (cao 1,51 m, 21 xương); AI-suggest 22 joint meanConf 0,972; ảnh → clip
  "ImagePose" 17 xương meanConf 0,968; KTX2 ETC1S 65.536→1.918 B PSNR
  38,265 dB + link tải `.ktx2`; CCD 0,202 mm/9 vòng; DLS sau lưng kẹt
  630,311 mm → fallback three-bone 0 mm; full-body maxErr 0,744 mm; kéo
  target thật bằng chuột (xa → auto-switch FK→IK, reset → IK→FK); snap
  round-trip 0°/0 mm; reachability arm_L 320/576; preset round-trip 100%.
  Ảnh đã xem: `20-riga24-tab.png`, `21-basis.png`,
  `22-after-import.png`, `23-panels-clicked.png`, `24-mocap-done.png`,
  `25-ikfk.png` (đều sạch, không lỗi layout).
- **2 bug thật tìm được trong tích hợp 2.4 và đã sửa:** (1) video chỉ thu
  được 1 frame — lần detect đầu delegate GPU tốn 33,7 s trên VM trong khi
  video chỉ 10 s; đã thêm warm-up landmarker (pause + seek về 0 + detect
  1 lần bỏ kết quả) vào module 53 (`runVideoMocapSession`) và module 73
  (`videoToAnimation` live) — chạy lại probe: VID-ANIM 4 frame/7,76 s
  meanConf 0,954, MOCAP-53 6 frame → clip "MocapVideo" + link tải
  `.mocap.json` 11.231 B. (2) mesh-measure đọc vị trí local (CesiumMan
  Z-UP) nên band logic fail — đã đổi panel sang world positions
  (`matrixWorld`), đo được cao 1,51 m/21 xương.
- Mô phỏng mobile 390×844 trên VM (`probe-24-mobile.js`): không tràn
  ngang (390 = 390), tab RIGA 2.4 mount đủ, nút "Video → Animation"
  215×44 px, nút Hủy ẩn lúc đầu, 0 pageerror (chỉ lỗi font Google do VM
  chặn tunnel + 404 favicon — không có favicon, cosmetic).
- Quyết định giữ ❌: 1485 (neural style transfer — không có model web;
  tiền lệ 1481 là ✅). Giữ 🟡: 1958 (cần kiểm nút session trên điện thoại
  thật). DLS fallback đo được khác gợi ý ban đầu (FABRIK → three-bone,
  không phải FABRIK → CCD — CCD tệ hơn ở case sau lưng, err 1.490 mm).

## 10e. Manifest vòng RIGA 2.4+ (pha mở rộng 80–107) — CHƯA ĐẨY (chờ phê duyệt của user)

**Manifest GỘP 2.3 + 2.4 + 80–107** (123 file · **VƯỢT giới hạn đẩy ~3,5 MB** — tổng chính xác ở dòng cuối bảng). File manifest:
`~/workspace/.push-manifests/blendernew-riga24-full.paths` — **đã viết NUL-delimited ngay từ đầu** (kết thúc NUL, 0 newline, 0 file thiếu).
Không png/pyc/secret. 52 file đầu là gộp 2.3+2.4 (giữ nguyên từ `blendernew-riga24.paths`, kể cả `FEATURE_MAP.md` đã cập nhật quyết định 1485 của user ngày 2026-12-02 ~09:11); 71 file sau là mới trong pha 80–107 (28 module + 24 test + 19 doc).

**Vượt giới hạn — đề xuất chia 2 lần đẩy (không bỏ file nào):**
- **Đẩy A — 2.3+2.4 (52 file · 2.337.657 B, không tính README):** đúng nội dung manifest cũ `blendernew-riga24.paths` (Rigapro.html nay 445.130 B, FEATURE_MAP.md 303.687 B — đã cập nhật quyết định 1485).
- **Đẩy B — pha 80–107 (71 file · 2.040.222 B, không tính README):** 28 module + 24 test + 19 doc mới. File lớn nhất: `107-mesh-tools.js` 77.557 B, `103-ai-rig-assistant.js` 74.708 B.
- Tổng cả hai: **4.377.879 B** (không tính README). Chờ user duyệt thứ tự đẩy (đề xuất A trước, B sau — B phụ thuộc Rigapro.html/26-tests.js của A).

| File | Byte | Dòng |
|---|---:|---:|
| `Rigapro.html` | 445.130 | 5.381 |
| `FEATURE_MAP.md` | 303.687 | 2.353 |
| `README_RIGA2.md` | 113.181 | 1.234 |
| `sweep-2.3.py` | 51.871 | 504 |
| `js/riga2/62-export-texture.js` | 57.140 | 837 |
| `js/riga2/63-timeline-mocap.js` | 96.743 | 1.717 |
| `js/riga2/64-a1-complete.js` | 52.174 | 1.044 |
| `js/riga2/65-a2-complete.js` | 65.967 | 1.212 |
| `js/riga2/66-cdg-complete.js` | 106.759 | 2.112 |
| `js/riga2/67-cdg-ui.js` | 34.821 | 745 |
| `js/riga2/68-ikfk-global.js` | 48.703 | 1.019 |
| `js/riga2/69-mesh-topology.js` | 85.997 | 1.945 |
| `js/riga2/70-limits-23.js` | 8.106 | 148 |
| `js/riga2/47-ik-special.js` | 44.737 | 908 |
| `js/riga2/48-weight-brush.js` | 50.098 | 1.132 |
| `js/riga2/53-mocap-mediapipe.js` | 59.016 | 1.111 |
| `tests/test-62-63-e.mjs` | 42.743 | 592 |
| `tests/test-64-65-a.mjs` | 46.342 | 888 |
| `tests/test-66-67-cdg.mjs` | 48.116 | 818 |
| `tests/test-68-69-23.mjs` | 42.338 | 849 |
| `tests/test-70-limits.mjs` | 32.061 | 265 |
| `docs/flips-2.3-a.md` | 19.115 | 192 |
| `docs/flips-2.3-e.md` | 16.474 | 111 |
| `docs/flips-2.3-cdg.md` | 15.889 | 135 |
| `docs/flips-2.3-23.md` | 14.188 | 118 |
| `docs/flips-2.3-limits.md` | 15.019 | 210 |
| `sweep-2.4.py` | 22.593 | 305 |
| `js/riga2/71-basis-ktx2.js` | 37.330 | 679 |
| `js/riga2/72-mesh-rig.js` | 28.575 | 637 |
| `js/riga2/72-ai-rig.js` | 13.625 | 262 |
| `js/riga2/73-motion-ai.js` | 27.965 | 502 |
| `js/riga2/74-render-preview.js` | 20.954 | 456 |
| `js/riga2/75-multi-monitor.js` | 15.575 | 267 |
| `js/riga2/76-ik-solvers.js` | 50.586 | 1.046 |
| `js/riga2/77-fk-extended.js` | 21.204 | 456 |
| `js/riga2/78-ikfk-match.js` | 13.621 | 282 |
| `js/riga2/79-ikfk-measure.js` | 19.574 | 394 |
| `js/riga2/07-measure-landmarks.js` | 15.484 | 327 |
| `tests/test-71-basis.mjs` | 20.564 | 342 |
| `tests/test-72-airig.mjs` | 16.442 | 300 |
| `tests/test-73-motion-ai.mjs` | 13.674 | 271 |
| `tests/test-74-75-render-multi.mjs` | 15.579 | 288 |
| `tests/test-53-mobile.mjs` | 19.557 | 383 |
| `tests/test-76-ik-solvers.mjs` | 16.899 | 324 |
| `tests/test-77-fk.mjs` | 12.361 | 249 |
| `tests/test-78-79-match-measure.mjs` | 18.737 | 369 |
| `tests/26-tests.js` | 60.196 | 1.340 |
| `docs/riga24-basis-2040.md` | 9.034 | 136 |
| `docs/riga24-ai-rig-195-198.md` | 11.000 | 228 |
| `docs/riga24-motion-render-1482-1974.md` | 11.149 | 153 |
| `docs/riga24-mocap-1958-mobile.md` | 8.753 | 126 |
| `docs/riga24-ikfk-expansion.md` | 13.392 | 135 |
| `js/riga2/80-weight-blend.js` | 21.320 | 432 |
| `js/riga2/81-weight-edit.js` | 31.393 | 653 |
| `js/riga2/82-weight-layers.js` | 16.772 | 344 |
| `js/riga2/83-skin-compare.js` | 13.243 | 259 |
| `js/riga2/84-volume-twist.js` | 11.703 | 224 |
| `js/riga2/85-corrective-shapes.js` | 13.078 | 289 |
| `js/riga2/86-skin-slide-stretch.js` | 18.879 | 381 |
| `js/riga2/87-bone-shapes.js` | 21.309 | 506 |
| `js/riga2/88-auto-mirror.js` | 25.566 | 634 |
| `js/riga2/89-bone-direction.js` | 24.781 | 563 |
| `js/riga2/90-error-checks.js` | 46.802 | 740 |
| `js/riga2/91-error-fixes.js` | 25.406 | 487 |
| `js/riga2/92-rig-table.js` | 47.701 | 940 |
| `js/riga2/93-character-prepared.js` | 64.732 | 1.353 |
| `js/riga2/94-joint-motion.js` | 70.831 | 1.442 |
| `js/riga2/95-bone-setup.js` | 63.325 | 1.229 |
| `js/riga2/96-skin-bind.js` | 58.777 | 1.300 |
| `js/riga2/97-skin-transfer.js` | 21.669 | 507 |
| `js/riga2/98-linkage-check.js` | 45.670 | 894 |
| `js/riga2/99-extreme-leg-pose.js` | 53.672 | 941 |
| `js/riga2/100-controller-settings.js` | 66.302 | 1.385 |
| `js/riga2/101-control-rig.js` | 70.344 | 1.548 |
| `js/riga2/102-auto-rig.js` | 67.368 | 1.444 |
| `js/riga2/103-ai-rig-assistant.js` | 74.708 | 1.441 |
| `js/riga2/104-viewport-views.js` | 35.837 | 721 |
| `js/riga2/105-bone-edit-generate.js` | 62.427 | 1.267 |
| `js/riga2/106-skeleton-editor-ops.js` | 40.467 | 827 |
| `js/riga2/107-mesh-tools.js` | 77.557 | 1.762 |
| `tests/test-80-weight-blend.mjs` | 14.544 | 265 |
| `tests/test-81-82-weight-layers.mjs` | 24.638 | 462 |
| `tests/test-83-84-skin.mjs` | 16.947 | 311 |
| `tests/test-85-86-corrective-slide.mjs` | 20.957 | 348 |
| `tests/test-87-bone-shapes.mjs` | 13.495 | 246 |
| `tests/test-88-89-mirror-direction.mjs` | 28.887 | 506 |
| `tests/test-90-error-checks.mjs` | 27.304 | 469 |
| `tests/test-91-error-fixes.mjs` | 20.012 | 353 |
| `tests/test-92-rig-table.mjs` | 22.086 | 453 |
| `tests/test-93-character-prepared.mjs` | 29.693 | 604 |
| `tests/test-94-joint-motion.mjs` | 28.175 | 550 |
| `tests/test-95-bone-setup.mjs` | 27.534 | 531 |
| `tests/test-96-skin-bind.mjs` | 28.437 | 569 |
| `tests/test-97-skin-transfer.mjs` | 16.974 | 350 |
| `tests/test-98-linkage-check.mjs` | 22.067 | 455 |
| `tests/test-99-extreme-leg-pose.mjs` | 33.739 | 593 |
| `tests/test-100-controller-settings.mjs` | 32.677 | 617 |
| `tests/test-101-control-rig.mjs` | 29.968 | 558 |
| `tests/test-102-auto-rig.mjs` | 26.960 | 596 |
| `tests/test-103-ai-rig-assistant.mjs` | 22.615 | 432 |
| `tests/test-104-viewport-views.mjs` | 25.559 | 512 |
| `tests/test-105-bone-edit-generate.mjs` | 35.021 | 616 |
| `tests/test-106-skeleton-editor-ops.mjs` | 22.658 | 481 |
| `tests/test-107-mesh-tools.mjs` | 30.743 | 635 |
| `docs/riga24-blend-weight.md` | 11.943 | 121 |
| `docs/riga24-skin-blend.md` | 13.107 | 124 |
| `docs/riga24-bone-shapes-mirror.md` | 14.437 | 225 |
| `docs/riga24-error-eval-103.md` | 13.830 | 145 |
| `docs/riga24-rig-table.md` | 9.482 | 156 |
| `docs/riga24-character-prepared.md` | 11.779 | 125 |
| `docs/riga24-joint-motion.md` | 14.198 | 173 |
| `docs/riga24-bone-setup.md` | 12.724 | 154 |
| `docs/riga24-skinning.md` | 18.509 | 189 |
| `docs/riga24-linkage-check-83.md` | 10.349 | 119 |
| `docs/riga24-extreme-leg-pose.md` | 16.498 | 257 |
| `docs/riga24-controller-settings.md` | 14.693 | 174 |
| `docs/riga24-control-rig-111.md` | 10.403 | 124 |
| `docs/riga24-auto-rig.md` | 14.824 | 167 |
| `docs/riga24-ai-rig-assistant.md` | 12.688 | 170 |
| `docs/riga24-viewport-views.md` | 8.501 | 114 |
| `docs/riga24-bone-edit-generate.md` | 9.466 | 121 |
| `docs/riga24-skeleton-editor-ops.md` | 12.730 | 146 |
| `docs/riga24-mesh-tools.md` | 16.732 | 190 |

Tổng cộng (không tính `README_RIGA2.md`, vì file này tự tham chiếu):
**123 file · 4.377.879 byte — VƯỢT ~3,5 MB, chia 2 lần đẩy như trên.**

### Kiểm cuối vòng RIGA 2.4+ (2026-12-02, chạy lại toàn bộ)

- `node --check` inline script Rigapro.html + toàn bộ `js/riga2/*.js` + `tests/26-tests.js`: OK.
- Harness 125/0 (97 cũ + 28 smoke check mới cho 80–107), verify-final 23/0 (giữ 100% PASS). Toàn bộ test Node chạy lại: **1.943 passed, 0 failed, 2 skipped** (skip là CDN trong Node: test-53-55-c 1, test-72-airig 1) + harness 125/0 riêng.
- FEATURE_MAP sweep bằng máy (`sweep-2.4.py`): 0 mismatch; 2.060 ID duy nhất 1–2.060; ✅ 2.058 (99,9%) / 🟡 1 (0,0%) / ❌ 1 (0,0%).
- Trình duyệt headless VM (probe-24x, chạy lại sau mọi sửa đổi — bản copy vendored three.js 0.187.0 local vì VM chặn CDN, repo thật không đổi): ENGINE READY đủ module, 0 pageerror, 1 lỗi console duy nhất là Google Fonts (VM chặn tunnel, trên điện thoại user tải được); import RobotExpressive.glb 43 xương/14 clip + CesiumMan.glb 19 xương/1 clip; bấm đủ 51 nút tab "RIGA 2.4+" + 6 nút Skeleton Editor Ops; mobile 390×844 không tràn ngang (390 = 390), nút bấm được. Ảnh đã xem bằng mắt: `shot-desktop-riga24x.png`, `shot-desktop-skeleton106.png` (robot RobotExpressive render rõ trên lưới, cây xương 43 xương), `shot-mobile-riga24x.png`, `shot-mobile-buttons.png`.
- **14 lỗi tích hợp tìm được lúc probe và đã sửa:** (1) 83 in `[object Object]` — `skinCompareSummary` trả object `{lbs, dqs}`; (2) 84 đọc field sai (`preservedRatio`/`lostPct`/`restVolumeCm3`/`deformedVolumeCm3`); (3) 85 thiếu `opts.bone` bắt buộc + `poseAngles` phải key theo tên xương; (4) 93 đọc chiều cao sai đường (`version.measurements.heightM`); (5) 94 throw `(x.items || []).some is not a function` — `items` là object, dùng `Object.values`; (6) 102 throw `boundsFromVertices: NaN/Infinity` — `meshData24x` trả mảng lồng `[[x,y,z]]`, phải `.flat()` trước khi detect/full Auto Rig; (7) 105 Chain thiếu `namePrefix` bắt buộc + key đúng là `segmentLengthMm`; (8) 106 xương import không map được (`Bone` — gốc armature) báo lỗi khó hiểu — nay map qua `canonicalBoneName` (module 19) + báo rõ khi không khớp + hiện cây skeleton ngay khi mở tab; (9) 99 tư thế áp 0 xương lên rig import — nay map tên qua `canonicalBoneName` (Deep Squat áp 6 xương); (10) 106 Delete xác nhận in `[object Object]` — field đúng là `child`/`newParent`; (11) 87 `assignShapesForRoles` trả `{shapes, assigned, byRole}` phải unwrap `.shapes`; (12) 89 `boneDirectionOf`/`boneTailOf` cần object xương, không phải tên; (13) 92 Facial throw trên profile human (thiếu xương mí mắt) + Validation throw khi `plainClip` null — nay báo rõ + dùng clip procedural; (14) **nút tab 2.4+ chữ trắng trên nền trắng (không đọc được)** — thiếu CSS `#riga24xPanelContent button` (tab 2.4 đã có, tab 2.4+ chưa) — đã thêm block CSS mirror, nút mobile giờ nền tím tối + chữ tím nhạt, đọc rõ.
- **2 "fail" còn lại KHÔNG phải bug:** (1) 106 Mirror trên `upperArm_L` từ chối đúng — xương đối xứng đã tồn tại (`upperArm_R`...), cần `replace=true` để ghi đè; Mirror trên `hips` (xương giữa, không có hậu tố L/R) cũng từ chối đúng. (2) 106 Connect trên `hips` từ chối đúng — xương gốc không có parent. 92 Facial không đo được trên profile human (thiếu xương mí mắt) — panel báo rõ, không bịa số. 99 chạy kiểm 10 tư thế: 0/10 ĐẠT (mỗi tư thế 3 pass/1 fail) — cần vòng riêng xem lại ngưỡng. 98 verdict KHÔNG ĐẠT một phần do kiểm "Armature Modifier" (khái niệm Blender, GLB không có).
- Quyết định của user về 1485 (2026-12-02 ~09:11, "Cả hai"): (1) chấp nhận 1485 là không làm được trên web + chốt RIGA ở ✅ 2.058/2.060; (2) đồng thời giữ 1485 MỞ cho vòng sau (nếu có model motion style-transfer chạy được trên web thì làm lại). Không ghi 1485 là "xong hẳn" hay "bỏ hẳn". Giữ 🟡: 1958 (cần kiểm nút session trên điện thoại thật).

### Kiểm cuối vòng 2.2 (2026-12-02, chạy lại toàn bộ)

- `node --check` inline script Rigapro.html + toàn bộ `js/riga2/*.js`: OK;
  `python3 -m py_compile js/riga2/25-blender-addon.py`: OK.
- Harness cũ 89/0, verify-final 23/0 (giữ 100% PASS).
- Test mới: test-44-47-a 50/0, test-48-52-b 60/0, test-07-regression 35/0,
  test-53-55-c 52/0 (1 skip: MediaPipe CDN), test-56-58-d 43/0,
  test-59-60-e 37/0, test-61-f 42/0, test-21-regression 7/0, test-25-f.py 106/0.
  Tổng check mới: 326 + 106 Python.
- FEATURE_MAP sweep bằng máy (`sweep-2.2.py`): 229 flip, 0 mismatch; 2.060 ID
  duy nhất 1–2.060; ✅ 1.761 (85,5%) / 🟡 251 (12,2%) / ❌ 48 (2,3%).
- Trình duyệt headless VM (probe-def.js + debug-cesium.js trên bản copy mới
  tái sinh sau mọi sửa đổi): ENGINE READY 58/58 module, 0 pageerror; Walk
  cử động thật (leg 0,28 → −0,42), export 15 channel, brush CesiumMan 521
  vertex/1 stroke. Ảnh đã xem: `20-def-facial.png`, `21-def-export.png`.
- Sửa UX import — bản cuối: listener delegation trên `document` trong
  `<head>` + pending handoff; kiểm bằng stream chậm (server throttle chỉ
  Rigapro.html, 1 KB/chunk): bấm tab import sớm → tab sáng + `pending=import`
  → sau READY bảng import active; bấm tab sau READY → status đúng
  ("Workspace: controls.", không còn bị ghi đè "Đang nạp module…").

### Kiểm cuối vòng 2.1 (2026-12-02, chạy lại toàn bộ — xem `docs/INTEGRATION-2.1.md`)

- [x] `node --check` 18 file `js/riga2/*.js` mới + inline script `Rigapro.html` — **OK, 0 lỗi**.
- [x] `python3 -m py_compile js/riga2/25-blender-addon.py` — OK; `tests/test-25-f.py` — **60 passed, 0 failed**.
- [x] Test nhóm: test-27-a1 **130/0** · test-41-a2 **38/0** · test-28-29-b **42/0** · test-30-33-c **45/0** · test-34-36-d **100/0** · test-37-43-e **22/0** · test-40-g **38/0**.
- [x] `node tests/run-tests.mjs` — **89 passed, 0 failed, 0 skipped**; `node tests/verify-final.mjs` — **23 passed, 0 failed**; `check-group-d.mjs` **64/0**; `test-13-18.mjs` **1.778/0**.
- [x] Blender 5.1.2 headless thật: `tests/blender-smoke.py` **ALL PASS (37 check)**; reimport GLB 23 xương · FBX 23 xương · OBJ 1 mesh · BLEND 23 xương · GLTF 21 xương.
- [x] Chromium headless (http server local, shim CDN three@0.187.0 vì proxy egress VM chặn jsdelivr — `Rigapro.html` không đổi CDN): **ENGINE: THREE R187 READY · 40/40 module OK · 17/17 tab · 0 pageerror · 0 failed request**. Import thật `RobotExpressive.glb`: **43 xương · 14 clip**, clip `Dance` phát được. Ảnh đã xem bằng mắt: `~/.shot-riga21/r21-1-dashboard.png`, `r21-2-weight.png`, `r21-3-walk.png`, `r21-5-imported.png`, `r21-6-imported-play.png`.
- [x] Đo khớp/travel (module 20): SwordSlash wrist **1,0524 m** · SwordThrust wrist **0,4607 m** · Gallop foot **0,8683 m** — đều `ok=true`, flags 0.
- [x] `FEATURE_MAP.md`: **2.060 mục, số 1–2.060 liên tục** — ✅ 1.533 (74,4%) · 🟡 384 (18,6%) · ❌ 143 (6,9%) · ✅+🟡 = 93,1%. Spot-check B (5 mục) + F (Blender): **0 mục ✅ bị hạ cấp**.
- [ ] Chưa kiểm điện thoại thật; chưa kiểm qua GitHub Pages (chưa đẩy).

### Kiểm cuối vòng RIGA 2.0 (giữ lại — một số mục đã cũ sau vòng 2.1)

- `node --check`: inline script của `Rigapro.html` + toàn bộ `js/riga2/*.js`,
  `tests/*`, `js/riga2/*.mjs`, `25-blender-addon.py` (`py_compile`) — PASS, 0 FAIL.
- `node tests/run-tests.mjs`: **89 passed / 0 failed / 0 skipped**.
- `node tests/verify-final.mjs`: **23 passed / 0 failed**.
- `node js/riga2/test-13-18.mjs`: **1.778 PASS / 0 FAIL**.
- `node js/riga2/check-group-d.mjs`: **64 PASS / 0 FAIL**.
- Trình duyệt thật trên VM (headless Chromium, CDN three chặn bằng local
  vendor — chỉ kiểm VM, chưa phải điện thoại thật): `Rigapro.html`
  ENGINE THREE R187 READY, 21/21 module OK, cả 16 tab workspace bấm được
  (panel hiện, 0 pageerror); demo human Walk validate PASS (wrist 0,059 m);
  Xbot.glb import thật: 67 xương · 7 clip, clip `agree` phát được, cây xương
  `mixamorig*` đầy đủ; export demo rig human 404.272 byte rồi import lại
  được (0 xương — xem §8.10a); FK xoay `upperArm_R` +30° không lỗi; IK test
  arm_L sau khi sửa target: reachable = true, elbow 158,92°; snap IK→FK
  0,000°; T-Pose áp lên 21 xương; retarget Attack human→monster: mapped 21 ·
  unmappedSrc 0 · swapped 0 · scale 1,333, clip `Attack_to_monster` phát
  được, validate PASS (wrist 0,364 m). 2 bug bắt được lúc kiểm và đã sửa
  (IK test đặt target ở bàn tay thay vì cổ tay; `loadDemoRig` không refresh
  clip list sau import) — đã kiểm lại sau sửa, PASS.
- Ảnh đã tự xem bằng mắt: `docs/shots/rigapro-xbot.png` (Xbot đứng, skin +
  skeleton), `docs/shots/rigapro-retarget.png` (Attack_to_monster: tay phải
  đấm về trước, không xoắn khớp), `docs/shots/rigapro-weight.png` (panel
  Weight Paint ghi rõ CHƯA CÓ TRÊN WEB — **đã cũ sau vòng 2.1: panel Weight
  Paint nay chạy module 28, xem §9.1 mục 8**), `docs/shots/rigapro-human-walk.png`
  (Walk), `docs/shots/rigapro-imported.png` (GLB export import lại, tư thế
  Walk), `docs/shots/rigapro-tpose.png` (T-Pose).
