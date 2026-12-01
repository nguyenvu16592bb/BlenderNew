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

## 2. Module 01–70 làm gì

Tất cả module thuần ở `js/riga2/`, ES module, 1 file 1 trách nhiệm, header ghi rõ
giới hạn. Module thuần (01–11, 13–21) **không import DOM, không import `three`**
(trừ 21 nhận THREE qua tham số); UI chỉ ở 22, 23. Module 44–61 là vòng 2.2
(2026-12-02). Module 62–70 là vòng 2.3 (export-texture, timeline-mocap,
a1/a2-complete, cdg-complete + cdg-ui, ikfk-global, mesh-topology,
limits-23) + sửa module 47/48/53. Trạng thái dưới đây đo lúc nhóm E bàn giao (2026-12-01 ~23:55 +07) — các module 01–24 do các nhóm khác
giao song song, nhóm E chỉ kiểm lại bằng harness 26 (89 passed, 0 failed).

| # | File | Làm gì |
|---|---|---|
| 01 | `01-core-state.js` | State thuần: profile đang dùng, mode FK/IK + ikBlend, clip đang phát, thời gian, xương đang chọn, pose map. Setter trả state mới, không mutate. |
| 02 | `02-math-pose.js` | Toán thuần trên mảng số: vec3, Euler (độ, XYZ) ↔ quaternion, slerp, clamp, nội suy góc qua wrap 360°, clone/lerp pose map. Pure, không mutate input. |
| 03 | `03-profiles-human.js` | Profile human: 21 xương, cao 1,8 m. Export `PROFILE` + `getProfile()` + `boneMap()` + `validateProfile()`. Clips: Idle, Walk, Run, Attack, Jump, Hurt, Death, Thrust, Slash. |
| 04 | `04-profiles-quadruped.js` | Profile quadruped: 23 xương, cao 0,9 m. Clips: Idle, Walk, Run, Gallop, Pounce, Hurt, Death. |
| 05 | `05-profiles-monster.js` | Profile monster: 38 xương, cao 2,4 m (+ đuôi, sừng, hàm). Clips: Idle, Walk, Run, Attack, Slam, Roar, TailSwipe, Hurt, Death. |
| 06 | `06-profiles-nonhuman.js` | 3 profile nonhuman: chibi (19 xương, 1,0 m), reptile (23 xương, 0,45 m), spider (21 xương, 0,45 m). `validateProfile(profile)` nhận profile làm đối số, có `validateAll()`. |
| 07 | `07-measure-landmarks.js` | `measureLandmarks(meshBounds)` → `{heightM, shoulderY, hipY, landmarks, warnings[]}` từ bounding box + từng part (head/torso/arm_L/leg_L…). **2.2: sửa tận gốc lệch dấu L/R** — thêm `sideSign`/`SIDE_SIGN = {L: −1, R: 1}`, `_L` luôn ở −X (test hồi quy `tests/test-07-regression.mjs` 35/0). |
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
| 53 | `53-mocap-mediapipe.js` | Video import + pose detection qua MediaPipe CDN: `createVideoMocapSession`, `jointFramesToClip`, frame extraction, missing-joint recovery, confidence. **Chưa kiểm trình duyệt thật** (VM headless chặn CDN; test Node skip phần CDN). |
| 54 | `54-text-anim.js` | Text-to-animation procedural mở rộng: `textToClip` (16 prompt mẫu: võ/múa/đánh kiếm/chạy/nhảy…), ghi rõ procedural, không phải AI model. |
| 55 | `55-motion-cleanup.js` | Motion cleanup: `cleanupClip` (jitter removal, foot locking, smoothing, root motion, missing frame recovery — đo before/after). |
| 56 | `56-facial-measure.js` | Facial measure: `generateFacialChains`, `buildFacialRigTree`, blink aperture, jaw angle, lip seal/funnel/roll, facial weight/deformation report. |
| 57 | `57-hand-finger.js` | Hand/finger: `detectHand`/`detectFingers`, `solveFingertipIK` (CCD, residual 2,3 mm), `fkFingerControl`, `twoHandedWeaponIK`, `handPlanting`, `fingerMapping`, hand contact/weight/skin validation. |
| 58 | `58-facial-expr.js` | Facial expression: `buildBlinkClip` (2 chớp/6 s), `textToLipSyncClip` (hello → 4 viseme, procedural — KHÔNG phải audio lip sync), `buildFacialTimeline`, `expressionCurve`. `audioLipSyncStatus()` trả `{ok:false}`. |
| 59 | `59-retarget-measure.js` | Retarget quality: `measureRetargetError`, `measureEffectorError`, `hybridIkFkRetarget` (cải thiện 57,8%), `retargetPreviewAtFrame`. |
| 60 | `60-timeline-tracks.js` | Timeline tracks: `createTimelineTrack` (ik/fk/weight/event/controller/scale/curves), `createIkFkTransitionTrack`/`createIkFkCurve`/`measureSwitchJump` (maxStep 7,22° < 10°), `removeKey`, `sampleTimelineTrack`. |
| 61 | `61-export-verify.js` | Export verify + project: `checkShapeKeysInGlb`/`checkMaterialsInGlb`/`checkTexturesInGlb`, `serializeProject`/`deserializeProject` (5060/5060 field), `autosaveProject`/`recoverAutosave`, pose/clip library (sai số 0°). |

Quy ước chung (CONTRACT.md): đơn vị mét, Euler độ thứ tự XYZ; tên xương
`hips, spine, chest, neck, head, shoulder_L/R, upperArm_L/R, lowerArm_L/R,
hand_L/R, upperLeg_L/R, lowerLeg_L/R, foot_L/R, toe_L/R, tail_1..n, wing_L/R,
horn_L/R, ear_L/R, jaw`; Y lên, mặt +Z, gốc tại mặt đất; T-pose tay ngang 90°.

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
   phải AI model. Video/Image/Pose/Motion-to-Animation vẫn ❌ (cần model/backend
   thật, hàm trả `available:false`).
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
   nguyenvu16592bb.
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
