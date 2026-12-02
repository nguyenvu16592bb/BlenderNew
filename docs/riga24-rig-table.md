# RIGA 2.4 — Rig Table window (module 92, vượt 2.060 mục)

Cửa sổ riêng **"Rig Table"** — 1 tab/workspace với 7 bảng logic thuần.
Chỉ có logic + test + docs này; **không sửa** `Rigapro.html`, `FEATURE_MAP.md`,
`README_RIGA2.md` hay bất kỳ module nào khác. Integrator nối nút/tab sau
dựa trên `describeRigTableWindow()` + các hàm dưới đây (mỗi hàm trả object
thuần có trạng thái + số đo để vẽ bảng).

- Module: `js/riga2/92-rig-table.js` (939 dòng, ES module thuần — không DOM,
  không three, không side-effect, không mutate input)
- Test: `tests/test-92-rig-table.mjs` — **37 passed, 0 failed**
- Hồi quy giữ nguyên: harness `tests/run-tests.mjs` **89 passed, 0 failed**,
  `tests/verify-final.mjs` **23 passed, 0 failed**
- Chạy: `node tests/test-92-rig-table.mjs`

## Cấu trúc cửa sổ (7 bảng)

| # | Bảng | Hàm chính (module 92) | Nối module |
|---|------|-----------------------|------------|
| 1 | Facial Rig | `listFacialTable`, `setExpression`, `previewExpression`, `buildExpressionClipTable`, `listHandTable` | 32 (biểu cảm + tay), 56 (đo), 58 (clip) |
| 2 | Secondary Rig | `listSecondaryItems`, `createSecondaryTableState`, `toggleSecondaryItem`, `setSecondaryParams`, `measureSecondaryTable`, `bakeSecondaryTable` | 36 (tóc/vải/lò xo), 50 (playback/đo), 35 (vũ khí) |
| 3 | Rig Automation | `runAutomationStep`, `runRigAutomation`, `AUTOMATION_STEPS` | 07/08, 10/68/78, 88, 81, 20/42/90-91 |
| 4 | Rig Validation | `runRigValidationTable`, `listAutoFixable`, `applyValidationFixes` | 20, 42, 90-91 |
| 5 | Animation Testing | `listRigTableClips`, `playClip`, `sampleClipFrame`, `testClip`, `testAllClips` | 13/14, 58, 20/42, 43 |
| 6 | Bake & Optimization | `bakePoseClip`, `bakeIkToFkTable`, `reduceClipKeys`, `optimizeProjectSize`, `bakeAllTable` | 18, 43, 68, 39, 61 |
| 7 | GLB Export | `previewGlbExport`, `exportGlb` (+ `buildGlbBytes` nội bộ) | 21, 39, 61 |

`describeRigTableWindow()` trả `{id:'rig-table', title:'Rig Table',
version:'2.4', panels:[7 panel {id, title, modules, description}]}`.

## 1. Facial Rig — bằng chứng đo

- Liệt kê **30 biểu cảm** (module 32 `FACIAL_EXPRESSIONS`), nhóm theo vùng
  mắt / miệng / lông mày / hàm / má / mũi (`FACIAL_WEIGHT_REGIONS`).
- `setExpression(pose, profile, 'JawOpen', 0.5)` → hàm `rotDeg[0] = -17,5°`,
  đo lại bằng module 56: `jawOpenDeg = 17,5`, `jawOpen01 = 0,5`.
  `Smile 1.0` → `mouthCornerDeg = 13,5°`, `jawOpenDeg = 3,5°`.
  Amount ngoài 0..1 thì clamp + báo `clamped: true`.
- `previewExpression(profile, 'Surprised', 1)` → đo `jawOpenDeg 24,5°`,
  `browRaise01 0,9`, phân loại lại (module 56 `classifyExpression`) đúng
  `Surprised` (`matchesTarget: true`).
- Clip biểu cảm `Laugh`: 55 frame, peak hàm > 20°, `loopErrorDeg < 0,01°`.
- **Tay tách riêng**: `listHandTable()` trả 20 pose tay module 32
  (`ClosedFist`, `OpenPalm`, `SwordGrip`… + 5 ngón) — test khẳng định
  không pose tay nào trùng tên biểu cảm mặt.

## 2. Secondary Rig — bằng chứng đo

- Liệt kê: 5 preset tóc (long = 8 strand × 6 đốt = 48 xương), 9 loại vải
  (cape/cloak/skirt/dress/robe/scarf/belt/ribbon/sleeve), đuôi `tail_*`
  (nếu profile có), vũ khí module 35 (ghi rõ **cứng — không lò xo**).
- `toggleSecondaryItem` bật/tắt đúng, trả state mới (state cũ không đổi);
  `setSecondaryParams` kiểm khoảng: stiffness 0..500, damping 0..50,
  gain 0..2; chỉnh vũ khí thì throw (không có lò xo).
- Đo rung trên clip Walk (tóc long + váy bật): `maxSecondaryDeg = 4,39°`,
  ≥ 10 xương phụ có biên độ, trễ pha tóc đo được (`lagSeconds` hữu hạn,
  driver head → ngọn tóc). Chưa bật mục nào → `maxSecondaryDeg = 0`.
- `bakeSecondaryTable` bake rung vào clip: track `hair_1_1` có trong clip,
  biên độ > 0°.

## 3. Rig Automation — 5 bước, có %

`runRigAutomation(profile, inputs)` trả `{steps, done, total, percent, ok,
failed}`; mỗi bước `{id, label, status, percent, measured, detail}`.
Thiếu input → bước đó `fail` kèm lý do, các bước khác vẫn chạy.

| Bước | Gọi | Số đo thật |
|------|-----|-----------|
| auto-rig | 08 `autoRig` | 21 xương đặt, scale 1, 27 cảnh báo (chỉ có meshBounds, không landmark) |
| ikfk-snap | 78 `snapFkToIkMeasured` + `snapIkToFkMeasured` | 4 chain, round-trip 0° / 0 mm |
| mirror | 88 `mirrorPose` | ≥ 8 xương gương, gương 2 lần lệch < 0,001° |
| weight-normalize | 81 `normalizeWeightsMeasured` | sai số tổng 0,5 → 0; 3/3 đỉnh đổi |
| validate | 20 + 42 + 91 | Walk PASS (0 fail), profile 82 xương PASS, 10.3: 0 fail / 12 skipped (thiếu dữ liệu) |

Chạy hết 5 bước: `done 5/5, percent 100, ok true`.

## 4. Rig Validation — 4 hạng mục 1 bấm

`runRigValidationTable(profile, clip, rig)`:

1. `profile-rig` (20): profile mở rộng 82 xương PASS, 0 lỗi.
2. `clip-deform` (20): Walk PASS, 0 fail, `wristTravelM 0,0586`,
   `footTravelM 0,6155`.
3. `animation-extended` (42): Walk **warn** — cảnh báo 1556 trượt chân
   1,22 m (clip procedural tại chỗ, trượt thật).
4. `error-checks-103` (90-91): 12 kiểm tra; rig rỗng → 12 skipped,
   `totalScore null` (không giả pass).

Clip xấu (khuỷu 200°): hạng mục 2 fail đúng `hinge-limit 200° vs 145°`,
`overall: fail`. `listAutoFixable` → chỉ `unexpectedRotation` sửa được;
`applyValidationFixes` (91): khuỷu 200° → 145°, điểm **0 → 100**.

## 5. Animation Testing — 12 clip

12 clip = 9 body (13: Idle/Walk/Run; 14: Attack/Thrust/Slash/Jump/Hurt/
Death) + 3 mặt (58: `Expr_Smile`, `Expr_Laugh`, `Expr_Surprised`).
`listRigTableClips` trả tên/kind/frames/duration/fps/tracks/keys,
vd. Walk 37 frame / 1,2 s / 30 fps; Expr_Smile 55 frame.

- `playClip(walk, {time: 0.5})` → `playing true, frame 15`, pose mẫu
  (module 43 `samplePoseAt`).
- `testClip`: pass = `validateClip.ok && flipCount === 0`. Walk pass,
  quality **64,46 usable**, `footSlideM 1,2225`, 0 flip. Clip xấu fail
  (hinge 200°).
- `testAllClips`: **12/12 pass, 100%**, điểm quality trung bình > 60.
  (Attack/Thrust/Slash có 1 warn `limb-dead` tay trái — tay không cầm
  vũ khí đứng yên trong đòn 1 tay, đúng theo module 20.)

## 6. Bake & Optimization — số đo

| Hàm | Số đo trên Walk (profile human 21 xương) |
|-----|------------------------------------------|
| `bakePoseClip(walk, 30)` | 37 frame, key = 37 × 14 track |
| `bakeIkToFkTable` | FK→IK 37 frame, 8 track IK; IK→FK 21 track; lệch hướng < 0,01° cả 2 chiều |
| `reduceClipKeys(walk, 0.5)` | **518 → 28 key**, bỏ 490 (> 90%) |
| `optimizeProjectSize` | tiết kiệm byte thật (> 0 B, > 0%), bỏ 490 key |
| `bakeAllTable` | 3 giai đoạn (pose → IK→FK → giảm key), key cuối **134** (bake IK→FK sinh 21 track rồi mới giảm) |

## 7. GLB Export — GLB thật, parse lại được

- `previewGlbExport`: profile mở rộng 82 xương / 2 clip (Walk +
  Expr_Smile) / channels = tổng track; ước tính byte (module 39).
  Profile thường (21 xương) + clip mặt → báo `skippedTracks > 0` + cảnh báo.
- `exportGlb` viết GLB tối thiểu bằng tay (không three): node 1/xương,
  skin (inverse bind identity), 1 mesh tam giác gắn skin, animation
  rotation (Euler độ → quat, module 21). Kiểm lại bằng module 61 + 21:
  `header ok, magic 'glTF', version 2`; `parseGlb ok`; `joints 82`,
  `skins 1`, `animations 2 ['Walk','Expr_Smile']`,
  `channels = preview.channels`, `roundTrip ok`, `meshes 1`.
  GLB 1 clip Walk trên profile thường cũng `ok` (21 joints, 1 clip).

## Giới hạn còn lại (nói thẳng)

1. **"Phát clip" chỉ lấy mẫu pose thuần** — không render, không có viewer;
   integrator phải nối pose này vào viewer three.js của Rigapro.
2. **GLB là file tối thiểu** (mesh tam giác proxy, không có mesh nhân vật
   thật, không texture): đủ để parse/đếm/xác minh round-trip bằng module
   61 + 21, nhưng **chưa kiểm bằng GLTFLoader thật của three** — cần kiểm
   ở trình duyệt sau khi integrator nối (GLB mesh thật phải đi qua
   GLTFExporter/three ở UI).
3. **Bake IK→FK**: lệch hướng ~0° nhưng `maxPosErrMm = 72,55 mm` (đo thật,
   không làm tròn về 0) — cần xem chain nào lệch trước khi dùng cho clip
   quan trọng; hàm trả cả 2 số để UI hiện.
4. **Foot slide Walk/Run** là trượt thật của clip procedural tại chỗ
   (Walk 1,22 m) nên chỉ trừ điểm quality, không tính fail — nếu user
   muốn fail khi trượt thì đổi ngưỡng ở `testClip`.
5. **10.3 error checks**: không có mesh/pose/weight thật thì 12 kiểm tra
   skipped (điểm null) — integrator phải đưa `rig` đầy đủ vào
   `runRigValidationTable(profile, clip, rig)` mới có điểm thật.
6. **12 clip là bộ mặc định** (9 body + 3 mặt trên profile human mở rộng);
   muốn thêm clip khác (monster/quadruped) thì thêm def vào
   `RIG_TABLE_CLIP_DEFS` + builder tương ứng — hàm `testClip`/`testAllClips`
   đã nhận clip bất kỳ.
7. Chưa kiểm trên trình duyệt/điện thoại thật (chỉ Node) — integrator
   kiểm UI sau khi nối tab.
