# RIGA 2.3 — Flips nhóm C + D + G (builder C+D+G)

Ngày: 2026-12-02. Phạm vi: chỉ các mục 🟡 nhóm C (14), D (18), G (13) trong
FEATURE_MAP.md. **Không làm mục ❌, không sửa Rigapro.html / FEATURE_MAP.md,
không đẩy GitHub.** Nhóm G viết UI vào module 67, export `registerCDG23Panel`
cho integrator gọi.

**Kết quả: 45/45 mục 🟡 → ✅ (0 mục giữ 🟡).** Mục 1958 (Motion Capture
Workspace) KHÔNG làm — FEATURE_MAP.md ghi 🟡 nhưng task giao thuộc builder
khác (nhóm ❌), nên giữ nguyên trạng thái, không flip.

## File

| File | Dòng | Byte | Nội dung |
|---|---|---|---|
| `js/riga2/66-cdg-complete.js` | 2.111 | 106.759 | Nhóm C + D: volume/deform, palm/iris, phoneme/viseme, controller, creature, weapon/prop, collision, hair/cloth, spring/jiggle |
| `js/riga2/67-cdg-ui.js` | 744 | 34.821 | Nhóm G: 13 helper thuần + `registerCDG23Panel(root, ctx)` |
| `tests/test-66-67-cdg.mjs` | 817 | 48.116 | 91 check đo được (không chỉ "tồn tại") |

## Kiểm chứng

- `node --check` cả 3 file: PASS.
- `node tests/test-66-67-cdg.mjs`: **91 passed, 0 failed**.
- `node tests/run-tests.mjs` (harness cũ): **89 passed, 0 failed** — không regression.
- `node tests/verify-final.mjs`: **23 passed, 0 failed** — không regression.

## Bảng flip — nhóm C (Constraints / Drivers / Facial / Hand / Foot Roll)

| id | Cũ | Mới | Bằng chứng (module / hàm / test + số đo) |
|---|---|---|---|
| 780 Spine Volume Preservation | 🟡 data-only factor | ✅ | `66: applySpineVolumePreservation` — bend 30° → factor 0.975, scale Y=0.975, X/Z=1/√f, volume proxy sx·sy·sz = 1.000000 |
| 803 Shoulder Deformation | 🟡 data-only | ✅ | `66: applyShoulderDeformation` — elev 30° → factor 0.95, scale X=0.95 áp vào pose |
| 804 Shoulder Weight Correction | 🟡 chưa sửa weight thật | ✅ | `66: correctShoulderWeights` — weight vai 0.8 → cap 0.6, phần dư chuyển sang upperArm (0.2→0.4), tổng = 1, 1 đỉnh sửa |
| 807 Clavicle IK | 🟡 position-only | ✅ | `66: solveClavicleIK` — 2-bone thật qua module 09 (chest→shoulder→upperArm); target [−0.45,1.45,0.05] error 0 m; target xa [0,2.5,0] reachable=false + clamped |
| 826 Biceps Deformation | 🟡 data-only | ✅ | `66: applyBicepsDeformation` — gap 90° → bulge 1.1552, scale X/Z áp vào upperArm |
| 827 Triceps Deformation | 🟡 data-only | ✅ | `66: applyTricepsDeformation` — gap 90° → bulge 1.0569 (ngược biceps) |
| 828 Elbow Volume Preservation | 🟡 data-only | ✅ | `66: applyElbowVolumePreservation` — gap 90° → factor 0.9628, volume proxy = 1 |
| 853 Knee Volume Correction | 🟡 data-only | ✅ | `66: applyKneeVolumeCorrection` — gap 90° → factor 0.9467, volume proxy = 1 |
| 889 Palm Bone | 🟡 hand = palm | ✅ | `66: addPalmBones` + `palmBones` + `palmControl` — +2 xương palm_L/R (con của hand, cha mới của các đốt ngón); vị trí thế giới đốt gốc ngón giữ nguyên 0 m (maxShift=0); palmControl xoay palm_L [10,0,5] |
| 1037 Iris Control | 🟡 pupil-only | ✅ | `66: addIrisBones` + `irisControl` + `measureIris` — +2 xương iris_L/R (con eye); đồng tử 2→5→8 mm theo dilation 0→0.5→1; iris scale 1.2 đọc lại được |
| 1063 Phoneme Animation | 🟡 chưa có clip | ✅ | `66: textToPhonemes` + `phonemeVisemeWeights` + `buildPhonemeClip` — "ma" → [M, AA], duration 0.3 s, jaw peak −28°, coarticulation triangle-window (frame ranh giới −14°, max step 10.5°), `validateClip` ok |
| 1064 Viseme Animation | 🟡 chưa có clip | ✅ | `66: buildVisemeAnimationClip` — viseme [A,O,M], duration 0.4 s, jaw tâm O −21°, `validateClip` ok |
| 1154 Controller Transform Limits | 🟡 chưa clamp | ✅ | `66: setControllerLimits` + `applyControllerLimits` — clamp [0.8,0,−0.9] → [0.5,0,−0.5], changedCount=2, cờ từng trục; trong giới hạn thì không đổi (changed=0) |
| 1155 Controller Animation | 🟡 controller data-only | ✅ | `66: animateController` + `buildControllerClip` — t=0.5 → pos 0.5 + rot 45° (smoothstep); clip 31 frame, track hips, `validateClip` ok |

## Bảng flip — nhóm D (Creature / Weapon / Secondary)

| id | Cũ | Mới | Bằng chứng (module / hàm / test + số đo) |
|---|---|---|---|
| 1658 Run Cycle Rig | 🟡 dùng Gallop làm run nhanh | ✅ | `66: buildCreatureRunClip` — gait trot chéo riêng (FL=BR, FL≠FR 59.8°), spine max 4° (Gallop 10°), duration 0.7 s, `validateClip` ok |
| 1680 Flying Animation Presets | 🟡 chỉ Flap+Takeoff+Landing | ✅ | `66: buildFlyClip` — bay duy trì: tiến 3.00 m (1.5 m/s × 2 s), cao +0.68 m, 3 vòng flap 1.5 Hz, chân co, `validateClip` ok |
| 1686 Curve-Based Deformation | 🟡 solveSplineIk chỉ trả điểm | ✅ | `66: applySplineIkToPose` + `buildCurveDeformClip` — spline → pose/clip thật; error pose 0.00077 m, clip 0.00196 m (31 frame), `validateClip` ok |
| 1695 Tail Collision | 🟡 clampToSphere sphere/floor, không mesh–mesh | ✅ | `66: measureChainPenetration` + `applyChainCollision` (CCD feasible-direction, đo cả TIP) — đuôi Gallop qua cầu r=0.2: trước 0.09194 m → sau 0 m, 31/31 frame sửa. Ghi chú: `clampToSphere` module 36 là CONTAINMENT (kẹp điểm VÀO trong cầu), không phải loại trừ — engine dùng `pushOutOfSphere` riêng |
| 1697 Tentacle Grabbing | 🟡 clips có 'Grab', không builder | ✅ | `66: buildTentacleGrabClip` — FABRIK reach + curl (−0.06 m) + orbit (±0.05 m) lúc giữ; tip tới đích 0.0471 m (nghỉ 1.33 m), grabbed=true, `validateClip` ok |
| 1714 Robot Controller | 🟡 không có controller tập trung | ✅ | `66: createRobotController` — setJoint clamp 200°→145°, gear 90°→piston 0.05 m (0.05·sin), mode walk chân ±20°, applyToPose ghi góc vào pose |
| 1718 Suspension Rig | 🟡 xương suspension_L/R, không nối spring sim | ✅ | `66: simulateSuspension` — spring module 36 chạy theo hips drop; dip 0.04 m/4 s: nén max 20.42 mm, tương quan r=0.976 |
| 1720 Robot Motion Presets | 🟡 Run dùng Walk | ✅ | `66: buildRobotRunClip` — Run riêng: flight lift 0.060 m, cadence 1.25 Hz (Walk 0.71 Hz), gear quay 720° (loop=false vì gear không loop được theo Euler — cùng tiền lệ MotorSpin/SwordSpin), legLoopErrorDeg đo riêng, `validateClip` ok |
| 1775 Weapon Follow-Through | 🟡 chỉ đuôi Slash/Combo | ✅ | `66: buildWeaponFollowThroughClip` — clip riêng: strike −70° → overshoot −95° (23.63°) → settle −20°, decay 0.282, endsAtRest 0°, `validateClip` ok |
| 1793 Object Follow | 🟡 PROP_RIGS.follow là cờ data | ✅ | `66: solveObjectFollow` — 3 lò xo-giảm chấn độc lập + cap dây: leader bước 0→1 m, dây 0.5 m: lag 1 frame, maxDistance 0.5 m, settled 0.0002 m |
| 1799 Hair IK | 🟡 cờ `control:'ik'` | ✅ | `66: solveHairIK` — FABRIK thật từng strand (seed cong phá đối xứng): target trong tầm tip 0.00089 m, reached=true; target xa reached=false (tip 0.9359 m) |
| 1806 Hair Collision | 🟡 clamp có, không áp vào sim tóc | ✅ | `66: applyChainCollision` trên strand tóc (sphere tại vị trí tóc cong): trước 0.1 m → sau 0 m |
| 1808 Hair Weight Paint | 🟡 bảng strands[].weight | ✅ | `66: generateHairStrandMesh` + `paintHairWeights` — weight thật theo khoảng cách tới đoạn xương: 42/42 đỉnh, tổng = 1, gốc hair_1_1, ngọn hair_1_6, ≤4 ảnh hưởng |
| 1809 Hair Deformation | 🟡 chỉ xoay xương | ✅ | `66: deformHairMesh` + `skinnedHairMesh` — Linear Blend Skinning thật: đỉnh weight 1.0 đi cứng (rigidErr 0), maxDisplacement 0.344 m khi gap 45° |
| 1824 Cloth Collision | 🟡 floorY=0 data-only | ✅ | `66: applyChainCollision` trên robe qua secondary sim (Walk): tip dưới sàn trước 0.0798 m → sau 0 m |
| 1825 Cloth Weight System | 🟡 bảng weight | ✅ | `66: generateClothMesh` + `paintClothWeights` — 21/21 đỉnh robe, tổng = 1, gốc cloth_robe_1_1 |
| 1830 Spring Gravity | 🟡 spring.gravity data, integrator không cộng g | ✅ | `66: springStepGravity` + `simulateSpring1DWithGravity` + `applySecondaryGravity` — a = −k(x−target) − c·v − g; cân bằng target − g/k = −0.3924 m (k=25), settled, finalErr 0.00006 m; secondary: tip sag 18.89° > gốc 6.30°, k×2 → sag /2, g=0 → 0 |
| 1840 Jiggle Collision | 🟡 clamp có, không nối vào jiggle | ✅ | `66: jiggleOffsetClamped` + `applyJiggleCollision` — jiggle kẹp khỏi collider: xâm nhập trước 0.0788 m → sau 0 m; clip Walk + jiggle tay vào cầu 0.06 m: sau 0 m, 4 frame sửa; không va chạm thì chỉ thêm jiggle (dev 8.32°) |

## Bảng flip — nhóm G (Workspace / View / UI)

UI thật trong `js/riga2/67-cdg-ui.js`, export `registerCDG23Panel(root, ctx)` cho
integrator gọi. Tất cả field ctx đều tùy chọn — thiếu field nào, mục đó hiện
ghi chú "chưa có dữ liệu" thay vì giả vờ có. Panel tự log thao tác của mình
(1966); dock/resize áp style thật lên panel.

| id | Cũ | Mới | Bằng chứng (module / hàm / test + số đo) |
|---|---|---|---|
| 1923 Material Preview | 🟡 viewport render material, không panel preview riêng | ✅ | `67: buildMaterialPreviewData` + panel section — swatch sphere radial-gradient từ color/roughness/metalness thật; test: 0xff0000 → `#ff0000` + gradient chứa hex; panel hiện `body · #ff0000` |
| 1926 X-Ray Mesh | 🟡 chung nút X-Ray với 1925 | ✅ | `67: applyXRayMeshMode` + nút riêng — mesh opacity 0.25 + depthWrite false + **ẩn** skeleton (ngược X-Ray xương: hiện skeleton); tắt thì khôi phục đúng trạng thái cũ (opacity 1, skeleton hiện); test click 2 chiều qua panel |
| 1927 Deformation View | 🟡 validation panel chỉ validate clip + jointRanges | ✅ | `67: buildDeformationHeatmap` + `heatColor` — heatmap theo clip: maxDeg từng xương → heat 0..1 → màu xanh→vàng→đỏ; test: 90°→heat 1 đỏ `#ef4444`, 0°→heat 0 xanh; panel hiện worst bone + 12 hàng heat bar |
| 1930 FK Debug View | 🟡 FK panel xoay xương, không overlay debug | ✅ | `67: buildFkDebugOverlay` — vị trí thế giới + góc + kiểm hinge từng xương; test: pose nghỉ 21 xương 0 vượt; khuỷu 200° > 145° → 1 xương VƯỢT; panel toggle hiện/ẩn overlay |
| 1934 Joint Only View | 🟡 SkeletonHelper vẽ đoạn thẳng | ✅ | `67: jointSphereSpecs` — spec hình cầu khớp: r = clamp(lengthM×0.35, 0.015, 0.05) m, màu theo phía (L xanh / R cam); test r = 0.05 / 0.0175 / 0.015; panel vẽ sphere 3D thật nếu có THREE+scene, không thì hiện spec dạng danh sách |
| 1936 Scene Outliner | 🟡 chỉ bone tree | ✅ | `67: buildSceneOutliner` — cây Meshes/Lights/Cameras/Bones/Groups; test: 4 node, section rỗng bị bỏ; panel render cây lồng nhau |
| 1937 Character Outliner | 🟡 dùng lại bone tree | ✅ | `67: buildCharacterOutliner` — skeleton gom theo bộ phận (Torso/Arm L/R/Leg L/R/…) + Clips + Materials; test: Arm L chứa upperArm_L + hand_L, 21 xương, 1 clip |
| 1940 Rig Controls Tree | 🟡 Control Rig panel liệt kê hàng | ✅ | `67: buildRigControlsTree` — cây IK Targets / Pole Vectors / Controllers; test: 4 node / 3 nhóm |
| 1941 IK/FK Tree | 🟡 IK panel liệt kê chain + switch | ✅ | `67: buildIkFkTree` — cây chain từ profile.ikChains kèm blend + mode; test: 4 chain, arm_L blend 0.2 → FK, leg_L mặc định 0.5 → IK |
| 1947 Animation Track Tree | 🟡 clip list + timeline, không track tree | ✅ | `67: buildTrackTree` — cây track theo xương: số key + biên độ từng trục + cờ position; test: Walk 14 xương, 518 key, upperLeg_L range X 50.72° |
| 1966 Operation History | 🟡 History panel chỉ snapshot pose | ✅ | `67: createOperationLog` — log mọi thao tác (import/clip/pose/export/view/rig…): log/list/countBy/clear; test: 3 log, import=2, clear→0; panel hiện 20 mục gần nhất + nút Xóa |
| 1971 Panel Docking | 🟡 dock tab chỉ đổi panel, không kéo/re-dock | ✅ | `67: createDockState` — máy trạng thái dock/float (left/right/bottom/float + tọa độ); test: dock left, float (100,200,400×300), zone sai/panel sai → throw; panel: 4 nút dock đổi style + state thật |
| 1972 Panel Resizing | 🟡 viewport resize qua ResizeObserver, dock panel không kéo được | ✅ | `67: computeResize` — toán resize kẹp [200..1200]×[150..1000]; test: +50/−20 → 370×460, vượt → kẹp 1200×150 + cờ clamped; panel: grip kéo thật (mousedown→mousemove→mouseup) đổi width/height |

## Sửa bug tìm ra trong lúc test (đều có test đo lại)

1. **CCD va chạm (1695/1806/1824):** bản đầu "chỉ vào điểm đã kẹp" đứng yên khi
   tâm cầu nằm trên đường chuỗi (điểm kẹp gần như cùng hướng với đoạn xương)
   và không xử lý được TIP (đầu đoạn cuối — vạt vải vẫn chìm dù các khớp đã
   trên sàn). Đổi sang **feasible-direction**: hướng đoạn gần nhất thỏa ràng
   buộc (góc tối đa φ₀ = acos((L²+D²−r²)/2LD) với cầu; d.y ≥ (floorY−P.y)/L
   với sàn), phá đối xứng bằng hướng ngang xác định khi cần. Kết quả: đuôi
   0.09194→0 m, tóc 0.1→0 m, vải 0.0798→0 m.
2. **FABRIK thẳng hàng (1799):** điểm nghỉ thẳng hàng + target trên cùng đường
   thẳng → forward/backward dao động, không gap được (tip 0.06 m). Thêm cong
   seed 2% (sin) → tip 0.00089 m, 4 vòng lặp.
3. **Đo tip Grab sai (1697):** bản đầu đo vị trí joint cuối thay vì TIP (sai
   1 đoạn xương ~0.18 m → 0.2238 m). Đo TIP thật (joint + R·hướng nghỉ·độ dài)
   → 0.0471 m.
4. **Coarticulation (1063):** đổi edge-blend 25/50/25 + frame SIL cuối (nhảy
   28° trong 1 frame) sang **triangle-window** (đỉnh tại tâm mỗi phoneme,
   giảm dần về 2 bên + 2 frame nhả về nghỉ): frame ranh giới −14° (trộn thật),
   max step 10.5°.
5. **`buildRobotRunClip` (1720):** trả `cadencePerClip: 2` (sai đơn vị) →
   `cadenceHz: 1.25`.

## Giới hạn còn lại (nói thẳng, không giấu)

- **1718 Suspension:** tương quan r đo được **0.976 với dip 4 s** (nén max
  20.42 mm). Với dip nhanh (2 s) r chỉ 0.891 do pha lag của lò xo k=60 ở tần
  số dip — là tính chất vật lý của lò xo, không phải bug; muốn r cao với dip
  nhanh thì tăng stiffness khi gọi `simulateSuspension(..., {stiffness})`.
- **1063/1064:** `applyFacialWeights` (module 32) không có map cho `lipPress`
  nên viseme M hiện qua jaw (đóng hàm) chứ không qua môi — đã ghi chú trong
  code, không workaround bằng số giả.
- **1695:** va chạm là cầu + sàn (mesh–mesh thật chưa có — cần BVH/collider
  mesh, ngoài phạm vi web thuần của vòng này); engine đã tách `pushOutOfSphere`
  khỏi `clampToSphere` (containment) của module 36.
- **1720:** Robot Run `loop=false` (gear quay 720° không loop được theo
  Euler) — cùng tiền lệ MotorSpin/SwordSpin; leg/arm loop riêng vẫn đo được
  (legLoopErrorDeg).
- **1934:** panel vẽ sphere 3D chỉ khi ctx có THREE + scene thật (integrator
  truyền vào); không có thì hiện spec dạng danh sách — đã test cả 2 đường.
- **1966:** panel log thao tác của chính nó + ctx.logOperation nếu có; các
  thao tác ngoài panel (import ở shell, v.v.) cần integrator nối
  `ctx.logOperation` vào log chung — đã ghi trong chú thích ctx.
- **1958 Motion Capture Workspace:** KHÔNG flip (thuộc builder khác theo task).
