# RIGA 2.4 — Cửa sổ "Auto Rig / Tự động Rig" (module 102)

> Vượt ngoài FEATURE_MAP 2.060 — cửa sổ riêng, ghi ở đây + tab RIGA 2.3 (integrator nối UI sau).
> Chỉ tạo file mới, không sửa module cũ, không sửa `Rigapro.html` / `FEATURE_MAP.md` / `README_RIGA2.md`.

- Logic: `js/riga2/102-auto-rig.js` (1.418 dòng, pure ES module — không DOM, không three, không fetch)
- Test: `tests/test-102-auto-rig.mjs` — **49 PASS / 0 FAIL** (`node tests/test-102-auto-rig.mjs`)
- Hồi quy liên quan vẫn 100% PASS: test-07 (35/0), test-27-a1 (130/0), test-30-33-c (45/0),
  test-44-47-a (50/0), test-87 (11/0), test-90 (23/0), test-91 (13/0), verify-final (23/0)
- `node --check` cả 2 file mới: OK

## Phương pháp đo — ghi rõ, KHÔNG ghi "AI"

Mọi mục chạy bằng **đo mesh / thuật toán hình học**, không có model AI nào:

| Tầng | Thuật toán thật |
|---|---|
| Detection | Đo bounding box tổng + bounding box từng part (module 07 `measureLandmarks`) + tỉ lệ profile human. Một khớp chỉ tính là **tìm thấy** khi landmark của nó có source `measured:*` (đo thật từ part box); source `inferred:*` (suy từ tỉ lệ, part thiếu) = **không tìm thấy**, vẫn trả vị trí ước lượng + confidence thấp; `derived` (ngón chân suy từ bàn chân đo thật) = tìm thấy, confidence cap 0,70. |
| Skeleton | Vị trí xương = landmark đo thật; khớp nào chỉ ước lượng thì vẫn tạo xương ở vị trí ước lượng + ghi warning trong `details.warnings`. Tạo xương bằng module 27 `createBone` (chỉ đọc, không sửa module 27). |
| Configuration | Áp trực tiếp lên dữ liệu rig thuần: roll (27b `autoBoneRoll` + 27 `setBoneOrientation`), constraints (30 `createConstraint`), drivers (31 `createDriver`), giới hạn khớp (46 `jointLimitsFor`), shapes/colors (87 `assignShapesForRoles`), validation (91 `runAllErrorChecks` + 27 `validateSkeleton`). |

## A. Auto Character Detection — 20 mục

Mỗi mục trả `{status: 'pass'|'fail'|'skipped', value, unit, details}` + `{found, position, confidence}`.
`detectAllCharacter(mesh)` đo landmark 1 lần rồi chạy hết 20 mục, trả bảng tổng kết
`{results, found, missing, skipped, total: 20, jointsFound, heightM, landmarks, progress}`.

| # | Mục (hàm) | Đo bằng gì | Kết quả trên mesh demo 1,7 m (test A1–A18) |
|---|---|---|---|
| 1 | Detect Character Mesh (`detectCharacterMesh`) | bbox tổng hợp lệ, cao 0,3–3,0 m | pass, cao **1,700 m**, tâm [0, 0,85, 0], conf 0,95 |
| 2 | Detect Body Parts (`detectBodyParts`) | đếm part có box thật (head/torso/arm_L/arm_R/leg_L/leg_R) | pass, **6/6 part**; thiếu arm_L → fail, báo đúng `missingParts: ['arm_L']` |
| 3 | Detect Head (`detectHead`) | landmark headCenter | pass, [0, 1,59, 0] |
| 4 | Detect Neck (`detectNeck`) | landmark neck (đáy head box) | pass, [0, 1,48, 0] |
| 5 | Detect Shoulder (`detectShoulder`) | cặp vai đo thật; value = bề rộng vai | pass, **400 mm** |
| 6 | Detect Elbow (`detectElbow`) | cặp khuỷu | pass, **680 mm** |
| 7 | Detect Wrist (`detectWrist`) | cặp cổ tay | pass, **960 mm** |
| 8 | Detect Hand (`detectHand`) | cặp bàn tay | pass, **960 mm** |
| 9 | Detect Fingers (`detectFingers`) | **bbox không phân giải được ngón tay** → `skipped` (cần đo vertex, module 72); chỉ found khi mesh nạp riêng part `fingers_L/R` | skipped trên demo; pass (10 ngón) khi có part fingers |
| 10 | Detect Pelvis (`detectPelvis`) | landmark hipsCenter (đáy torso) | pass, [0, 0,90, 0] |
| 11 | Detect Hip (`detectHip`) | cặp hông | pass, **200 mm** |
| 12 | Detect Knee (`detectKnee`) | cặp gối | pass, **200 mm**, giữa [0, 0,45, 0] |
| 13 | Detect Ankle (`detectAnkle`) | cặp cổ chân | pass, **200 mm** |
| 14 | Detect Foot (`detectFoot`) | cặp bàn chân | pass, **200 mm** |
| 15 | Detect Toe (`detectToe`) | derived từ bàn chân đo thật, conf cap 0,70 | pass, conf **0,70** |
| 16 | Detect Left Side (`detectLeftSide`) | 8 khớp bên trái đều đo thật | pass, **8/8**; thiếu tay trái → fail, liệt kê đúng 4 khớp thiếu |
| 17 | Detect Right Side (`detectRightSide`) | 8 khớp bên phải | pass, **8/8** |
| 18 | Detect Symmetry (`detectSymmetry`) | gương khớp phải qua tâm X, đo lệch với khớp trái (chỉ tính cặp cả 2 bên đều đo thật); ngưỡng **25 mm** | demo đối xứng: **0 mm** pass; tay phải lệch +20 mm → lệch lớn nhất **40 mm** fail |
| 19 | Detect Joint Positions (`detectJointPositions`) | liệt kê 23 khớp (headCenter…toe_R) + vị trí + confidence + nguồn | demo: **23/23**; thiếu tay trái: **19/23** |
| 20 | Detect Character Orientation (`detectCharacterOrientation`) | hướng bàn chân (ngón − cổ chân) chiếu lên mặt XZ; 0° = mặt +Z | pass, **front (+Z), 0°**; chân chưa đo thì giả định +Z, conf 0,50 (ghi rõ) |

Tổng kết `detectAllCharacter` trên demo: **19 found / 0 missing / 1 skipped (fingers)**.
Trên mesh thiếu tay trái: **13 found / 6 missing** (`bodyParts, shoulder, elbow, wrist, hand, leftSide`) **/ 1 skipped**,
`jointsFound` 19/23. Mesh `null` → `detectCharacterMesh` trả fail (không ném); `detectAllCharacter` ném lỗi
để `runFullAutoRig` bắt và báo `stage: 'detection'`.

## B. Auto Skeleton Generate — 15 mục

Mỗi mục `generateX(skeleton, measured, opts?)` trả `{status, skeleton (copy mới), created:[tên], value, unit:'bones', details:{warnings}}`.
Lỗi khi: trùng tên, thiếu parent → `status: 'fail'`, skeleton giữ nguyên.
`generateFullSkeleton(mesh, detected, opts?)` tạo đủ bộ theo thứ tự root→…→hair, kiểm không trùng tên +
`validateSkeleton` (27); dừng ở bước lỗi và trả `failedStep`.

| # | Mục (hàm) | Xương tạo ra | Vị trí đặt |
|---|---|---|---|
| 1 | Generate Root | `root` (1) | tâm mặt đất [cx, 0, cz] |
| 2 | Generate Hips | `hips` (1) | hipsCenter đo thật |
| 3 | Generate Spine | `spine` (1) | landmark spine |
| 4 | Generate Chest | `chest` (1) | landmark chest |
| 5 | Generate Neck | `neck` (1) | landmark neck |
| 6 | Generate Head | `head` (1) | headCenter; dài = 2× (headCenter→headTop) |
| 7 | Generate Arms | 8: `shoulder/upperArm/lowerArm/hand × L/R` | vai/khuỷu/cổ tay đo thật; `lowerArm` hinge z 0–145° |
| 8 | Generate Fingers | 20: 5 ngón × 2 đốt × 2 tay | ước lượng từ cổ tay + hướng cẳng tay (ghi warning); dài ngón tỉ lệ chiều cao (thumb 0,05 m … middle 0,09 m ở 1,7 m) |
| 9 | Generate Legs | 4: `upperLeg/lowerLeg × L/R` | hông/gối đo thật; `lowerLeg` hinge x 0–135° |
| 10 | Generate Feet | 4: `foot/toe × L/R` | cổ chân/bàn chân đo thật |
| 11 | Generate Twist Bones | 8: `*Twist` cho upperArm/lowerArm/upperLeg/lowerLeg × 2 bên | giữa đoạn xương, role helper |
| 12 | Generate Facial Bones | 5: `jaw, eye_L/R, brow_L/R` | ước lượng từ tâm đầu + kích thước đầu (ghi warning) |
| 13 | Generate Auxiliary Bones | 4: `clavicle_L/R, spineLower, chestUpper` | giữa ngực–vai / hông–spine / ngực–cổ |
| 14 | Generate Weapon Bones | 3: `weapon_L/R, sheath` | tay (trước cổ tay 0,12 m) / hông; ghi rõ là xương phụ, mesh không có vũ khí thật |
| 15 | Generate Hair bones | 3: `hair_01→03` | chuỗi từ đỉnh đầu lên trên, mỗi đốt 0,08 m |

**Tổng: 65 xương** (`FULL_SKELETON_BONE_COUNT`), thứ tự `root … hair_03`, không trùng tên,
mọi parent đều tồn tại, `lengthM > 0` hết. Vị trí kiểm đúng mm: hips [0, 0,90, 0],
head [0, 1,59, 0], lowerArm_L (khuỷu) [−0,34, 1,43, 0], lowerLeg_R (gối) [0,10, 0,45, 0].
`opts: {includeWeapon: false}` → 62 xương; `{includeHair: false}` → 62; cả hai false → 59.
Gọi `generateArms` trên skeleton rỗng → fail (thiếu parent `chest`); gọi 2 lần → fail (trùng tên).
Mesh thiếu tay trái vẫn tạo đủ 65 xương (dùng vị trí ước lượng + warning `shoulder_L…`).

## C. Auto Rig Configuration — 12 mục

Mỗi mục `autoX(rig)` trả `{status, rig (copy mới), before, after, value, unit, details}`.
Rig thuần: `{skeleton, shapes?, constraints?, drivers?, ikChains?, fkChains?, ikfk?, poleVectors?, layers?, deformBones?, mesh?}`.
Thiếu dữ liệu tiên quyết → `status: 'fail'` + error rõ ràng, rig giữ nguyên.
`configureFullRig(rig)` chạy tuần tự 12 bước, dừng ở bước lỗi đầu tiên, trả `stoppedAt`.

| # | Mục (hàm) | Trước → Sau (đo trên rig 65 xương demo) |
|---|---|---|
| 1 | Auto Bone Roll (`autoBoneRollSetup`) | hinge (khủy/gối) roll → **0**; xương thường lấy roll từ hướng (27 `setBoneOrientation`, roll = atan2(dir.x, dir.y)); `changed` liệt kê tên + `maxDeltaDeg` |
| 2 | Auto Deform Setup (`autoDeformSetup`) | deform **0 → 53 xương** (chuỗi chính + twist + jaw + hair + spineLower/chestUpper); weapon/sheath/root/shoulder/clavicle/eye/brow không deform |
| 3 | Auto IK Setup (`autoIKSetup`) | **0 → 4 chuỗi IK** (arm_L/R, leg_L/R) + 4 xương target `IK_*` tại cổ tay/cổ chân; giới hạn elbow 0–145°, knee 0–135° (46) |
| 4 | Auto FK Setup (`autoFKSetup`) | **0 → 4 chuỗi FK** song song; xương chuỗi đánh dấu `fk: true` |
| 5 | Auto IK/FK Switching (`autoIKFKSwitching`) | **0 → 4 công tắc** blend 0 = FK, 1 = IK + xương điều khiển `CTRL_IKFK`; chưa có IK/FK → fail |
| 6 | Auto Pole Vector (`autoPoleVector`) | **0 → 4 pole** + 4 xương target `pole_*`; pole = khớp giữa + hướng gập × 0,5 độ dài chuỗi. Đo thật: pole tay [−0,34, 1,43, −0,14] (sau −Z), pole chân [−0,10, 0,45, 0,45] (trước +Z) |
| 7 | Auto Controller Shapes (`autoControllerShapes`) | **0 → 74 shape** (65 + 4 IK target + 1 CTRL + 4 pole), theo role (87) |
| 8 | Auto Controller Colors (`autoControllerColors`) | L **#2196f3** (xanh), R **#e63946** (đỏ), C màu theo role (87); chưa có shapes → fail |
| 9 | Auto Controller Layers (`autoControllerLayers`) | **0 → 4 layer**: 0 = 41 xương (deform + bone), 1 = 9 control, 3 = 23 helper, 4 = 1 root |
| 10 | Auto Constraints (`autoConstraints`) | **0 → 8 constraint**: 4 `ikSolver` (end → IK target) + 4 `limitRotation` (khớp giữa, giới hạn 46) |
| 11 | Auto Driver Setup (`autoDriverSetup`) | **0 → 4 driver** `blend_<chuỗi>` từ `CTRL_IKFK` (31); biểu thức `blend_arm_L` đánh giá đúng: `evaluateExpression('blend_arm_L', {blend_arm_L: 0.75}) === 0.75` |
| 12 | Auto Rig Validation (`autoRigValidation`) | bảng **13 hạng mục** = 12 mục 90–91 + 1 mục cấu trúc skeleton (27). Không có mesh/pose: 12 mục skipped (ghi rõ), chỉ mục cấu trúc kết luận chắc → pass 1/13, failed 0. Skeleton trùng tên → fail, `skeletonErrors` chứa "tên xương trùng" |

`configureFullRig` trên rig đầy đủ: **12/12 pass**, rig cuối 74 xương, 74 shape, 8 constraint, 4 driver.
Trên rig chỉ có `root`: dừng đúng ở **`ikSetup`** (2 bước đầu pass).

## Nút tổng — `runFullAutoRig(mesh, opts?)`

Detection → Skeleton → Configuration, 1 bấm. Trả `{status, stage, detection, skeleton,
configuration, totalBones, jointsFound, validation, value, unit, details}`.

- Demo 1,7 m: **pass, stage `done`, 65 xương, 23 khớp**, validation cuối pass (1/13, 12 skipped do không có mesh).
- Mesh thiếu tay trái: **pass** (dùng vị trí ước lượng + warnings), 65 xương.
- Mesh `null`: **fail, stage `detection`**, `totalBones: 0`.
- Skeleton/config lỗi: fail với `stage: 'skeleton'|'configuration'` + `failedStep` rõ ràng.

## Cấu trúc cửa sổ cho integrator

`AUTO_RIG_WINDOW` (export từ module, chỉ dữ liệu — integrator tự nối nút/tab vào `Rigapro.html`):

```js
AUTO_RIG_WINDOW = {
  id: 'autoRig', title: 'Auto Rig / Tự động Rig',
  sections: [
    { id: 'detection', title: 'Auto Character Detection',
      items: ['characterMesh','bodyParts','head','neck','shoulder','elbow','wrist','hand',
              'fingers','pelvis','hip','knee','ankle','foot','toe','leftSide','rightSide',
              'symmetry','jointPositions','orientation'] },            // 20
    { id: 'skeleton', title: 'Auto Skeleton Generate',
      items: ['root','hips','spine','chest','neck','head','arms','fingers','legs','feet',
              'twistBones','facialBones','auxiliaryBones','weaponBones','hairBones'] }, // 15
    { id: 'config', title: 'Auto Rig Configuration',
      items: ['boneRoll','deformSetup','ikSetup','fkSetup','ikfkSwitching','poleVector',
              'controllerShapes','controllerColors','controllerLayers','constraints',
              'driverSetup','rigValidation'] },                        // 12
  ],
}
```

Hàm export chính: `detectAllCharacter`, 20 `detect*`, 15 `generate*`, `generateFullSkeleton`,
12 `auto*Setup`/`auto*`, `configureFullRig`, `runFullAutoRig`, `normalizeAutoRigMesh`,
`AUTO_RIG_WINDOW`, `IK_CHAIN_DEFS`, `SYMMETRY_TOLERANCE_MM` (25 mm),
`JOINT_POSITION_MIN` (18/23), `FULL_SKELETON_BONE_COUNT` (65), `SIDE_COLORS`, `LAYER_BY_ROLE`.

## Giới hạn còn lại (nói thẳng)

1. **Detection chỉ đo bbox/part box, không đọc vertex thật** (trừ `boundsFromVertices` khi chỉ có
   `positions`): mesh chỉ có 1 bbox tổng (không có part box) thì mọi khớp đều "không tìm thấy"
   (chỉ ước lượng) — muốn đo thật từng bộ phận cần part box riêng hoặc đo vertex (module 72).
2. **Ngón tay không đo được từ bbox** — `detectFingers` trả `skipped` trừ khi mesh nạp part
   `fingers_L/R`; vị trí ngón tay lúc generate là ước lượng từ cổ tay (ghi warning).
3. **Ngón chân là derived** (bàn chân + hướng trước), không đo trực tiếp đầu ngón.
4. **Orientation giả định +Z** (conf 0,50) khi chân chưa đo thật.
5. **Validation cuối thiếu mesh/pose thì 12 mục 90–91 skipped** — chỉ kết luận chắc về cấu trúc
   skeleton; muốn chạy đủ 12 mục cần nạp `rig.mesh` (positions/indices) + `rig.poses` + `rig.regions`.
6. **Chưa có UI**: integrator nối `AUTO_RIG_WINDOW` + các hàm vào tab RIGA 2.3 / `Rigapro.html` sau;
   chưa kiểm trên trình duyệt thật / điện thoại (logic thuần Node đã pass 49/49).
7. **Không skin/weight, không xuất file** — skin thuộc module 96–97, xuất thuộc 21/39/61.
8. `createBone` (27) không giữ `spec.deform` — module 102 tự áp lại `deform` sau khi tạo xương
   trong `buildBones` (ghi chú để lần sửa 27 sau này khỏi lệch).
