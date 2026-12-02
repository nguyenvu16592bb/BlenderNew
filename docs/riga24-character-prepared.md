# RIGA 2.4 — Cửa sổ "Character Prepared" (module 93)

Cửa sổ riêng chuẩn bị nhân vật, 12 bước, **vượt ngoài 2.060 mục FEATURE_MAP**
(giống module 92 Rig Table: chỉ viết LOGIC + TEST, integrator nối UI/tab
RIGA 2.3 sau — **không sửa `Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md`**).

- Logic: `js/riga2/93-character-prepared.js` (thuần: không DOM, không three,
  không fetch/localStorage, không mutate input — mọi hàm trả bản copy mới).
- Test: `tests/test-93-character-prepared.mjs` — **35 passed, 0 failed**
  (`node tests/test-93-character-prepared.mjs`).
- Hồi quy giữ nguyên: `verify-final` 23/0, `test-88-89` 23/0, `test-92` 37/0.

## Hình dạng rig (thuần, JSON được)

```js
rig = {
  skeleton: { bones: [{ name, parent, pos: [x,y,z] TUYỆT ĐỐI, rollDeg, lengthM, side }] },
  pose:     { boneName: { rotDeg: [rx,ry,rz] (độ, Euler XYZ), pos?, scale? } },
  meshes:   [{ name, positions: [[x,y,z],...] | [x0,y0,z0,...], indices?, weights? }],
  root:     { position: [x,y,z], rotationDeg: [x,y,z], scale: [x,y,z] },
  weights:  { /* passthrough */ },
}
```

Quy ước: Y lên, mặt đất y=0, `_L` ở -X, `_R` ở +X (module 07/27/88);
đơn vị mét, độ; sai số vị trí đo bằng mm. Mọi bước trả
`{status: 'pass'|'fail'|'skipped', before, after, unit, details, rig}`
(`rig` là bản copy đã xử lý để `runAllPreparedSteps` nối tiếp).

## 12 bước làm gì + số đo

| # | Bước (id) | Làm gì | Số đo test |
|---|-----------|--------|-----------|
| 1 | Đặt Root Position (`root-position`) | Đưa `root.position` về gốc (0,0,0) / target tùy chọn. Chỉ dời object root, xương/mesh giữ tọa độ cục bộ. | [0.3,0.1,-0.2] → (0,0,0), dời 374,17 mm |
| 2 | Đưa chân về mặt đất (`ground-feet`) | Hạ toàn bộ rig sao cho điểm thấp nhất (đáy mesh hoặc xương foot/toe) chạm y=0. Đo theo **đế giày** (xương chân thấp nhất − đáy mesh), không đo theo khớp cổ chân. Liệt kê chân còn lơ lửng. | Nổi 50 mm → sau 0 mm, 0 chân lơ lửng; chân phải cao 30 mm → fail, báo đúng bên R, gap 30 mm |
| 3 | Chuẩn hóa Scale (`normalize-scale`) | Scale toàn bộ rig (xương, mesh, lengthM, pose.pos) về chiều cao chuẩn — mặc định 1,8 m, chọn 1,0 / 1,7 / 1,8 m. Chiều cao đo là **hiệu dụng** (local × root.scale Y) để sau bước 5 nướng scale, chiều cao cuối vẫn đúng chuẩn. | 1,62 m → 1,8 m (×10/9); 1,0 m và 1,7 m đúng số; root scale 1,5 → hiệu dụng 2,7 m, scale local 2/3 |
| 4 | Apply Rotation (`apply-rotation`) | Nướng `root.rotationDeg` vào bone pos + mesh positions (+ pose.pos), root rotation về [0,0,0]. `pose.rotDeg` là xoay cục bộ nên giữ nguyên — tư thế không đổi. | Rz 30° → 0; hips (0,0.92,0) → (-0.46, 0.796743, 0); pose.rotDeg giữ nguyên |
| 5 | Apply Scale (`apply-scale`) | Nướng `root.scale` vào bone pos + mesh + lengthM (+ pose.pos), root scale về [1,1,1]. Scale không đều: lengthM nhân trung bình cộng 3 trục (ghi rõ xấp xỉ). | ×1,5 → 1; hips y 0,92 → 1,38; lengthM 0,16 → 0,24 |
| 6 | Chuẩn hóa tên Object (`normalize-names`) | Đổi tên bone + mesh theo quy ước: loại ký tự lạ → `_`, `.L`/`.R`/`-L`/`-R`/`Left`/`Right` → `_L`/`_R`, side thật thắng hậu tố cũ, thêm prefix tùy chọn. Cập nhật parent ref, pose key, weights key. Tên đích trùng tên khác / rỗng sau khi loại ký tự → không đổi được + lý do. | `upperArm L!` → `Char_upperArm_L`, `Body Mesh@` → `Char_Body_Mesh` (22 tên); `Arm.L` trùng `Arm_L` → fail + lý do; `!!!` → fail (rỗng) |
| 7 | Phân tách Mesh theo bộ phận (`split-mesh`) | Tách mesh gộp thành đầu/thân/tay/chân... bằng gán đỉnh theo **đoạn xương gần nhất** (tam giác gán theo bộ phận của trọng tâm). **Chỉ tách khi cần**: đã tách sẵn → `skipped`; mọi đỉnh chỉ thuộc 1 bộ phận → `skipped`. | 1 mesh 29 đỉnh → 6 mesh (đầu 4, thân 5, tay 4+4, chân 6+6; mỗi bộ phận 2 tam giác); đã tách → skipped |
| 8 | Giữ đúng vị trí các bộ phận (`verify-part-positions`) | So trọng tâm từng bộ phận + vị trí từng xương (theo thứ tự) trước/sau tách/đổi tên. Lệch > 0,5 mm là **cờ đỏ** (fail). | Tách + đổi tên xong lệch 0 mm (pass, 6 bộ phận); dời 1 đỉnh 5 mm → fail, cờ đỏ `head` lệch 1,25 mm |
| 9 | Kiểm tra đối xứng (`check-symmetry`) | **Chỉ đọc.** Xương: qua module 88 (`mirror(pose)` so với pose, nghỉ rollDeg) — đo mm/độ từng xương + cặp thiếu đối xứng. Mesh: qua module 69 (`detectSymmetry`) trên **tất cả mesh gộp lại** (mesh từng bộ phận riêng lẻ không bao giờ đối xứng nên không đo riêng). Liệt kê chỗ lệch + gợi ý mirror sửa. | Rig đối xứng: 0 mm / 0°, 8 cặp; tay trái lệch 10 mm → fail + gợi ý mirror từ `hand_R`; mesh lệch 2 đỉnh 10 mm → score 0,931 < 0,95 → fail; thiếu `hand_R` → unpaired + gợi ý thêm xương |
| 10 | Tạo bản sao dự phòng (`backup`) | Snapshot JSON thuần của rig (pose + mesh + weight + skeleton + root): trả số xương/đỉnh/tam giác/byte + thời gian. `restoreBackup(snapshot)` khôi phục lại, đo độ lệch sau khôi phục (= 0). | 21 xương / 29 đỉnh / 12 tam giác / >1000 byte; restore lệch 0 mm / 0°; `measureRigDeviation` đo đúng lệch 10 mm / 5° |
| 11 | Đặt T-Pose hoặc A-Pose (`standard-pose`) | Chuyển rig về T-Pose (góc tay ~90°) hoặc A-Pose (~45°): tìm rz cho `upperArm` bằng quét thô + tinh chỉnh, đo góc tay bằng **FK chuỗi cha→con** so với trục thân đi xuống. Chỉ nhận nghiệm tay hướng ra ngoài (loại rz=±180 tay chéo qua thân). Trả `previousPose`; `restorePose()` quay lại đúng pose cũ (lệch 0°). | Tay buông (0°) → T-pose 90° (rz 0), A-pose 45° (rz +45°/−45°), đều trong ±2°; restore đúng pose buông |
| 12 | Lưu phiên bản Character_Prepared (`save-version`) | Gói toàn bộ kết quả 11 bước (pass/fail + số đo từng bước) + rig thành object thuần tên `Character_Prepared` (JSON được, gắn vào `project.assets.characters` qua `attachCharacterPreparedToProject`, đúng hình dạng module 38). | 11 bước pass → version `summary {pass:11}`, `heightM: 1.8`, `boneCount: 21`, gắn project được, project gốc không mutate |

## Chạy hết 12 bước — `runAllPreparedSteps(rig, opts)`

```js
runAllPreparedSteps(rig, {
  targetHeightM: 1.8, poseKind: 'T', groundY: 0, prefix: '',
  rootTarget: [0, 0, 0], toleranceMm: 1, toleranceDeg: 0.5,
  onProgress: ({ stepIndex, stepId, name, percent, status }) => { /* vẽ tiến trình */ },
  continueOnFail: false,   // true: chạy hết dù có bước fail (vẫn ghi bước lỗi đầu tiên)
})
// => { ok, done, total: 12, percent, steps[12], failedStep: {id, name, reason}|null,
//      rig (cuối), backup (bước 10), version (bước 12, null nếu chưa tới bước 12) }
```

- Chạy tuần tự 1→12, báo tiến trình từng bước: 8, 17, 25, 33, 42, 50, 58, 67, 75, 83, 92, 100%.
- **Dừng ở bước lỗi đầu tiên** (mặc định), trả rõ `failedStep.id/name/reason`.
- Bước 8 tự lấy rig chụp trước bước 6 để so vị trí bộ phận.

Số đo test run-all:

- Rig đầy đủ (nổi 50 mm, root dời [0.3,0.1,-0.2], root scale 1,5, pose tay buông):
  **12/12 pass, 100%**; cuối: root (0,0,0), scale 1, cao 1,8 m, 6 mesh, T-pose 90°;
  version `Character_Prepared` 11/11 bước pass; backup restore được.
- Rig không chân không mesh → **dừng đúng bước 2** (`ground-feet`, 17%, lý do
  "không tìm thấy xương bàn chân"), `version: null`.
- Rig xoay nghiêng Rz 30° → **dừng đúng bước 9** (`check-symmetry`, 75%):
  nướng xoay nghiêng làm nhân vật mất đối xứng gương qua mặt YZ (đúng hình học).
- `continueOnFail: true` → chạy hết 12 bước, vẫn ghi `failedStep` đầu tiên,
  version lưu với `summary.fail: 1`.

## Dùng lại module cũ (import, không sửa)

| Module | Dùng cho |
|--------|----------|
| 07 `boundsFromVertices` | bbox mesh từ vertex (bước 2, 3) |
| 27 `normalizeSkeleton` | chuẩn hóa/validate skeleton đầu vào |
| 69 `detectSymmetry`, `meshPositions` | đối xứng mesh (bước 9), đọc positions mesh |
| 88 `detectMirrorPairs`, `measureMirrorSymmetry`, `mirrorBoneName`, `sideOfName` | đối xứng xương (bước 9), nhận diện trái/phải (bước 6, 7) |
| 38 (hình dạng) | version gắn vào `project.assets.characters` (bước 12) |

## Giới hạn còn lại (nói thật)

1. **Bước 4/5** chỉ nướng `root.rotationDeg` / `root.scale` vào bone pos + mesh
   (+ `pose.pos`); `pose.rotDeg` giữ nguyên vì là xoay cục bộ. `lengthM` khi
   scale không đều nhân theo trung bình cộng — là xấp xỉ, cần kiểm lại độ dài
   xương (đã ghi trong `details.note`).
2. **Bước 7** gán đỉnh theo đoạn xương gần nhất, không đọc weight/UV; tam giác
   biên (đỉnh thuộc 2 bộ phận) gán theo trọng tâm và có thể bị rớt khỏi cả 2
   phía nếu đỉnh không cùng bộ phận — fixture test dùng tam giác trong 1 bộ
   phận nên không chạm trường hợp này. Mesh không có `indices` vẫn tách được.
3. **Bước 9** đo đối xứng xương ở tư thế nghỉ (rollDeg), không đo pose đang
   phát. Nếu bước 4 đã nướng root rotation ≠ 0 (trừ 180° quanh Y), nhân vật
   nghiêng → bước 9 fail đúng (đo đối xứng trước khi nướng xoay nghiêng,
   hoặc để rotation = 0).
4. **Bước 10** snapshot yêu cầu rig JSON được (không function / vòng tham chiếu)
   — rig chứa function thì `createBackup` throw rõ ràng.
5. **Bước 11** đo góc tay bằng FK với giả định xoay nghỉ là đơn vị (đúng với
   mọi profile 03–06); góc tay = góc giữa hướng cẳng tay trên và trục thân
   đi xuống. Rig tay không phải human (vd 4 tay, thú 4 chân) dùng tên xương
   `shoulder_L/upperArm_L/...` — thiếu xương tay thì bước fail có lý do.
6. **Chưa kiểm trình duyệt thật / điện thoại thật** — module thuần Node, chưa
   nối vào `Rigapro.html` (integrator làm sau); chưa kiểm GLB xuất ra sau
   chuẩn bị (bước 12 chỉ lưu JSON version, chưa qua module 21 export).
7. Thứ tự bước là cố định theo yêu cầu (1→12): bước 3 đo chiều cao hiệu dụng
   (local × root.scale Y) và bước 2 hạ chân trước bước 5 để sau khi nướng
   scale, chiều cao 1,8 m và mặt đất y=0 vẫn giữ nguyên — đã kiểm bằng test
   run-all với root scale 1,5.

## Hàm export chính (cho integrator)

`describeCharacterPreparedWindow()` (khung cửa sổ 12 bước),
`CHARACTER_PREPARED_STEPS`, `CHARACTER_PREPARED_VERSION`, `PREPARED_HEIGHTS_M`,
`setRootPosition`, `groundFeet`, `normalizeScale`, `applyRotation`, `applyScale`,
`normalizeOneName`, `normalizeNames`, `splitMeshByParts`, `assignMeshParts`,
`verifyPartPositions`, `partCentroids`, `checkSymmetry`, `createBackup`,
`restoreBackup`, `measureRigDeviation`, `countRigSize`, `measureArmAngle`,
`setStandardPose`, `restorePose`, `saveCharacterPrepared`,
`attachCharacterPreparedToProject`, `runAllPreparedSteps`, `measureRigHeightM`,
`mapBoneToPart`, `normalizeRigInput`, `footBonesBySide`.
