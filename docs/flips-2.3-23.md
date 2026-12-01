# RIGA 2.3 — Nhóm ❌ (builder 3207cdf1) — flips + giữ ❌

Phạm vi: chỉ tạo/sửa `js/riga2/68-ikfk-global.js`, `js/riga2/69-mesh-topology.js`,
`tests/test-68-69-23.mjs`, file này. KHÔNG đẩy GitHub, KHÔNG sửa Rigapro.html /
FEATURE_MAP.md / file builder khác. Không API key / model cloud / AutoClaw.

**Test:** `node tests/test-68-69-23.mjs` → **49 passed, 0 failed, 0 skipped**
(`node tests/run-tests.mjs` 89/0, `node tests/verify-final.mjs` 23/0 — giữ nguyên 100%).

**Tổng kết:** 41 mục flip ❌→✅ (nhóm a: 14, nhóm b: 13, nhóm c: 14), 7 mục GIỮ ❌
có lý do đo được, 8 mục đã ✅ từ trước (không làm), 1 mục 🟡 giữ nguyên (1958).

**Lưu ý mount:** `registerIkFkGlobal23Panel` và `registerMeshTopology23Panel` đã
export + test bằng fake-DOM, nhưng CHƯA mount trong Rigapro.html (cần sửa file đó —
quyền của parent/coordinator, không phải builder này).

## Flips ✅ — nhóm (a) IK/FK global (module 68, `js/riga2/68-ikfk-global.js`, 1.014 dòng)

| id | Mục | Bằng chứng (test-68-69-23.mjs) |
|---|---|---|
| 394 | FK Global Control | `createGlobalFkControl` + `applyGlobalFkControl`: dịch [0.5,0,0] + xoay Z 90° + scale 2 → hips [-1.34, 0, 0] đúng số; khoảng vai–tay không đổi (global không scale độ dài xương). |
| 395 | FK Master Control | `createMasterControl` + `applyMasterControl`: scale 2 → head Y 1.56 → 3.12, `heightM` 1.8 → 3.6, khoảng vai–tay ×2 đúng số. |
| 452 | IK/FK Scale Matching | `matchScaleOnSwitch`: pose FK scale upperArm 1.5 → target scale [1.5,1,1], delta 0; round-trip giữ nguyên scale. |
| 454 | IK/FK Offset Matching | `computeSwitchOffset`/`applySwitchOffset`/`matchOffsetOnSwitch`: target [1,1,1] khôi phục chính xác (1e-9) sau switch. |
| 461 | Automatic Target Matching | `switchModeAuto` fk→ik: target = vị trí FK từng chain, lệch < 0.001 mm; chiều ngược dev < 0.01°. |
| 473 | Prevent Scale Pop | `switchModeNoScalePop` 2 chiều với scale 1.5: `scaleDeltaAfter` = 0, `scalePopPrevented` = true, dev < 0.01°. |
| 492 | Bake FK to IK | `bakeFkToIk` (🟡→✅): clip Swing 3 frame, maxDev < 0.01°, maxErr < 0.01 mm; target frame 0 = tay nghỉ [-0.99, 1.41, 0]. |
| 493 | Bake Both Systems | `bakeBothSystems`: 3 FK track + 8 IK track (4 chain × target+pole), times khớp, maxErr < 0.01 mm. |
| 496 | Match Selected Frame | `matchSelectedFrame` frame 2 (t=0.2): target = vị trí tay FK tại frame đó (≤0.001 mm). |
| 498 | Match Animation Range | `matchAnimationRange` frame 0–1: 2 frame, maxDev < 0.01°. |
| 499 | Match Entire Animation | `matchEntireAnimation`: 3 frame, maxDev < 0.01°. |
| 500 | Batch IK/FK Conversion | `batchIkFkConversion`: 2 clip ok + 1 clip lỗi (báo failed, không crash), tổng 6 frame, maxDev < 0.01°. |
| 445 | IK/FK Auto Snap | `switchModeAuto` fk→ik và ik→fk: `autoSnapped` = true, dev < 0.01°, err < 0.01 mm (cả 4 chain). |
| 460 | Automatic Pole Matching | `autoMatchPole`: lệch hướng khuỷu < 0.01° (pole suy từ vị trí khuỷu FK thật, không dùng pole cố định). |

Đồng hồ đo được kiểm chứng không kẹt ở 0: round-trip FK→IK→FK = 0.0000°/0.0000 mm
trên cả 4 chain, NHƯNG pole cố định (không auto-match) cho lệch > 1° và target ngoài
tầm với cho `clamped` = true, `reachable` = false, sai số effector **7.814,6 mm**
(đo với target gốc [5,5,5], không phải vị trí đã clamp).

## Flips ✅ — nhóm (b) mesh/topology/skin (module 69, `js/riga2/69-mesh-topology.js`, 1.916 dòng)

| id | Mục | Bằng chứng |
|---|---|---|
| 28 | Bone Scale | `setBoneScale`/`boneWorldScale`/`scaledBoneLengthM`: shoulder_L ×2 → khuỷu −0.81 → −1.39 (scale lan xuống offset con — đúng quy ước worldScale tích chuỗi); độ dài upperArm hiệu dụng 0.30 → 0.60; scale 0 bị throw. |
| 44 | Bone Group | `createBoneGroup`/`addBonesToGroup`/`removeBonesFromGroup`/`listBoneGroups`: thêm trùng không nhân đôi, xóa đúng xương. |
| 45 | Bone Collection | `createBoneCollection`/`setCollectionVisible`/`assignBoneToCollection`/`visibleBones`: ẩn collection Legs → chỉ còn 2 xương Arms visible; gán collection không có bị throw. |
| 51 | Multi-Bone Selection | `createSelection`/`selectBones`/`deselectBones`/`invertSelection`/`selectGroup`: chọn cộng dồn, đảo chọn đúng 2 xương còn lại, chọn theo group = 3 xương. |
| 73 | Humanoid Classification | `classifyRig`: human → humanoid score ≥ 0.9 (arms 2, legs 2); quadruped → quadruped (legs 4, arms 0); monster → creature (arms 4, có wing). |
| 74 | Character Topology Analysis | `analyzeTopology`: cube V8 F12 E18, χ = 2, genus 0, watertight; plane mở 4 cạnh biên, không watertight; tam giác suy biến đếm được (1); index vượt ngoài bị throw. |
| 75 | Mesh Shape Analysis | `analyzeMeshShape`: cube V = 1, S = 6, bbox 1×1×1, centroid [0.5,0.5,0.5]; hộp 2×1×1: V = 2, S = 10, longestAxis = 0. |
| 76 | Character Symmetry Detection | `detectSymmetry`: mesh chi tay đối xứng thật → score 1.0, symmetric = true, meanDistance = 0; lệch 1 tay 60 mm → score < 0.9, symmetric = false. |
| 135 | Generate Rig Deform Groups | `generateDeformGroups`: 21 nhóm (toàn xương human, không control), coverage 1.0 trên mesh chi tay, tổng số đỉnh = đúng số đỉnh mesh. |
| 177 | Auto Skin Binding | `autoSkinBind`: mesh 231 đỉnh → bound = true, unassigned = 0, max 4 influence. |
| 178 | Auto Weight Generation | `generateSkinWeights`: top-weight = đúng xương sinh ra đỉnh trên **93,1%** (215/231) đỉnh; mọi tổng weight = 1 (sai số < 1e-9). |
| 179 | Auto Weight Cleanup | `cleanupSkinWeights`: bỏ 376 weight nhân tạo 0.001 (minWeight 0.01), cap ≤ 4 influence, tổng weight sau cleanup = 1. |
| 180 | Auto Weight Normalization | `normalizeSkinWeights`: lệch tổng weight 0.05 → < 1e-9 sau normalize. |

## Flips ✅ — nhóm (c) (module 69, trừ khi ghi khác)

| id | Mục | Bằng chứng |
|---|---|---|
| 335 | Motion Capture IK Correction | BVH thật CMU `data/007/07_01.bvh` (walk, 317 frame, 120 fps, 38 joint): `parseBvh`/`bvhFkFrame`/`measureToeSlide`/`detectToeContacts`/`correctFootSlideBvh`/`serializeBvh`. Contact slide **2.041u → 0.456u = −77,7%** (151 mm → 34 mm với 1u ≈ 74 mm), 141 frame sửa, serialize round-trip giữ nguyên frame + giá trị. Giới hạn thật: góc gối lệch tối đa **23,8°** (chân gần duỗi thẳng lúc stance nên kéo nhỏ cũng đổi góc lớn); 41 frame vượt tầm với (clamp, sửa một phần); frame 0 là frame glitch (teleport 4.4u) nên metric toàn cục chỉ giảm 17,5% — không dùng metric đó làm chính. 1 unit ≈ 0.074 m chỉ là giả định subject 1,73 m để báo mm; tỉ lệ giảm slide không phụ thuộc đơn vị. |
| 653 | Multiple Armature Binding | `bindMultipleArmatures`: 2 armature (A nghỉ, B dịch +0.5 m X) trộn 0.5/0.5 → đỉnh dịch đúng +0.25 m; influence 1/0 → bằng đúng armature A; 0 armature bị throw. |
| 1061 | Audio Lip Sync | `audioEnvelopeToLipSync`: im lặng → jaw 0, voiced 0; burst sine 440 Hz 0.8 → peak jaw > 0.6, jaw giữa burst > 10°; 2 burst → ≥ 2 đỉnh hàm. **Giới hạn: envelope RMS → hàm (theo biên độ), KHÔNG phải nhận dạng phoneme.** Module 32 `audioLipSync()` vẫn trả ok:false — hàm này là hàm riêng, không thay thế 32. |
| 1162 | Edit Mode | `createEditSession`/`editBoneRest`/`validateEditSession`/`applyEditSession`: sửa rest pose shoulder_L + độ dài upperArm → profile mới đổi đúng 2 xương, profile gốc không đổi, restHeightM đo được; lengthM âm / xương không có bị throw. Mode 'edit' là session riêng (module 01 chỉ có fk/ik, không sửa 01). |
| 1484 | Pose to Animation | `poseJointsToAnimation`: tay trái giơ thẳng lên → góc upperArm_L = 90° (±2°), tay phải giữ nguyên (< 2°); clip 31 frame có track; sway chest biên độ đúng ±2°; **cross-check với module 53 `jointFramesToClip` trên cùng pose: rotation frame đầu khớp trong 0.5°.** Đây là chuyển đổi khớp 3D → clip bằng minimal-arc (đầu vào là joints từ 53 hoặc nhập tay), KHÔNG phải model AI. |
| 1909 | Camera View | `cameraViewPresets`/`saveCameraView`/`getCameraView`/`listCameraViews`/`deleteCameraView`/`applyCameraView`: preset front [0, 0.99, 2.88] đúng số với cao 1.8 m; save/get/list/delete đủ. |
| 1918 | Local Axis | `boneLocalAxes`: upperLeg_L trục Y = [0,−1,0], hand_L Y = [−1,0,0], độ lệch trực chuẩn < 1e-9; xương không có bị throw. |
| 1933 | Control Only View | `filterControlOnlyView`: từ 6 object (mesh/bone/control/helper/grid) chỉ giữ 2 control; `keepGrid` → 3. **Giới hạn: đây là bộ lọc danh sách object theo kind; viewport hiện không có object control 3D thật (ghi chú gốc của mục) nên bộ lọc chạy trên danh sách object viewport cung cấp.** |
| 1935 | Rig Comparison View | `compareRigs`: human vs quadruped — chung 5 xương (hips/spine/chest/neck/head), `onlyInB` có frontUpperLeg_L, heightDiff đo được, layout side-by-side 2 viewport; cùng pose → góc lệch < 0.01°. |
| 1939 | Bone Collections | Như 45 (cùng hàm `createBoneCollection`…): collection Arms/Legs, visible/selectable, gán xương. |
| 1942 | Deform Bones Tree | `buildDeformBoneTree`: 21 deform + 8 control (4 target + 4 pole), control có kind riêng. |
| 1943 | Helper Bones Tree | `buildHelperBoneTree`: 8 helper (pole + target), gom theo kind. |
| 1946 | Prop Rig Tree | `buildPropRigTree`: 2 prop (Sword 2 xương, Shield 1 xương), tổng 3 xương, socketBone đúng (hand_R / lowerArm_L). |
| 1950 | Sort Bones | `sortBones`: theo tên (đầu 'chest'), theo độ dài giảm dần (đầu 0.42 m), theo depth tăng dần (đầu 'hips'), theo loại (deform trước). |

## GIỮ ❌ — lý do thật từng mục

| id | Mục | Lý do (đã thử / đã đo) |
|---|---|---|
| 195 | AI-Assisted Rig | Cần model AI/backend/key thật. `27b aiAssistedRig()` trả `{ok:false}` — giữ nguyên, không viết hàm giả. |
| 198 | Mesh-Based Rig | **Đã thử 2 vòng probe** (`~/workspace/.shot-riga23/probe-198.mjs`, `probe-198b.mjs`): band + prior nhân trắc trên point cloud T-pose đối xứng cho sai số **tối đa 180 mm, trung bình 88,2 mm** (ngưỡng 50 mm): cổ tay 180 mm (cực X của mesh là đầu ngón tay, không phải cổ tay), khuỷu 158,8 mm, vai 124 mm (đoạn clavicle + tay là đường điểm liên tục, khớp vai không có marker), hông 128,4 mm. Chỉ khớp thân (đầu/cổ/ngực/hông) qua prior đạt ~16–19 mm — đó là prior, không phải đo. Kết luận: khớp không có marker trong mesh thô; cần landmark detection thật (model) hoặc gợi ý tay — không làm được bằng web không key. **Không đưa hàm giả vào module 69.** |
| 1482 | Video to Animation | Pipeline 53 (landmark → joints → clip) tồn tại nhưng **nạp model MediaPipe qua CDN trong trình duyệt thật chưa được kiểm chứng** — test chỉ kiểm đường chuyển đổi bằng landmark giả (33 landmark T-pose → joints → clip có track, cổ tay dịch chuyển). Không flip khi model chưa chạy thật. Cùng lý do 1958 vẫn 🟡. |
| 1483 | Image to Animation | Cần model nhận diện landmark từ ảnh trong trình duyệt (như 1482, chưa kiểm chứng) — không làm bằng web không key. |
| 1485 | Motion to Motion | Cần model style transfer motion — không có trên web không key. |
| 1924 | Rendered Preview | Không có renderer offline/path-traced trong web; chỉ có viewport WebGL realtime. |
| 1974 | Multi-Monitor Layout | Cần Window Management API / màn hình vật lý; không khả thi trên điện thoại (thiết bị chính của user). |

## Không làm (đã ✅ / 🟡 từ trước)

89 Finger Detection, 117 Generate Facial Chains, 1928 Weight Paint View, 1944 Facial
Rig Tree, 1945 Hand Rig Tree, 1956 Facial Workspace, 1967 Autosave, 1969 Project
Recovery — đã ✅ ở 2.2, chỉ báo cáo. 1958 Motion Capture Workspace — 🟡 giữ nguyên
(cùng lý do 1482: MediaPipe CDN chưa kiểm trình duyệt thật).

## File giao

| File | Nội dung |
|---|---|
| `js/riga2/68-ikfk-global.js` | 1.018 dòng / 48.703 B — IK/FK global/master, scale/offset matching, auto switch, pole, bake 2 hệ, match frame/range/entire, batch, panel `registerIkFkGlobal23Panel`. |
| `js/riga2/69-mesh-topology.js` | 1.944 dòng / 85.997 B — bone scale/group/collection/select, classify, topology/shape/symmetry, deform groups, skin/weight/normalize/cleanup, multi-armature, edit mode, camera, local axis, control-only, compare, trees, sort, audio lip sync, pose→anim, BVH parse/correct/serialize, panel `registerMeshTopology23Panel`. |
| `tests/test-68-69-23.mjs` | 848 dòng / 42.338 B — 49 check đo được (góc/mm/số lượng/tỉ lệ), 0 skip. |
| `docs/flips-2.3-23.md` | File này. |

## Sửa lỗi phát hiện trong lúc làm (ghi thật)

- 68 `snapFkToIk`: pole của profile là cố định → round-trip lệch 27–37°; đã sửa
  auto-match pole từ vị trí khuỷu FK (pole cố định chỉ là fallback khi hướng gập suy biến).
- 68 `snapIkToFk`: độ dài nghỉ làm target không tới được khi xương bị scale (lệch 230 mm);
  đã sửa dùng độ dài hiệu dụng `len × |worldScale ⊙ restDir|`.
- 68 `snapIkToFk`: `maxPosErrMm` cũ đo với vị trí đã clamp nên luôn ~0 khi target ngoài
  tầm với; đã sửa đo với target gốc + thêm trường `targetErrMm`.
- 69 `poseJointsToAnimation`: `void i;` nằm ngoài callback `.map()` gây lỗi
  `i is not defined`; đã bỏ.
- 69 `detectToeContacts`: ngưỡng tốc độ 0.1 → 0.05 u/frame, gộp gap ≤ 2, cận dưới Y
  ground−0.3, frame 0 dùng forward difference (loại frame glitch f0).
