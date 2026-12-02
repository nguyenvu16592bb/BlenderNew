# Cửa sổ "Phân tích chuyển động khớp" — RIGA 2.4 (module 94)

> Vòng RIGA 2.4, vượt ngoài 2.060 mục của FEATURE_MAP 2.060 (tổng giữ
> nguyên — cửa sổ này ghi riêng ở đây + tab RIGA 2.3, integrator nối UI
> sau). Module logic thuần + test; **không sửa** `Rigapro.html`,
> `FEATURE_MAP.md`, `README_RIGA2.md` hay module khác.

## File

| File | Nội dung |
|---|---|
| `js/riga2/94-joint-motion.js` | Logic 14 mục + chọn khớp + chạy tất cả + xuất báo cáo |
| `tests/test-94-joint-motion.mjs` | 33 test, đo thật bằng fixture tổng hợp — **33 passed, 0 failed** |
| `docs/riga24-joint-motion.md` | Tài liệu này |

## Cấu trúc cửa sổ

- **ID:** `joint-motion` — tiêu đề: **Phân tích chuyển động khớp**
  (Joint Motion Analysis). Mô tả cho integrator: `describeJointMotionWindow()`.
- **Chọn khớp:** `listJoints(rig)` trả 21 khớp trên profile human
  (vai, khuỷu, cổ tay, hông, gối, cổ chân, cột sống, cổ, đầu…), mỗi khớp
  `{name, label, labelShort, role, side, parent, child, boneLengthM}`.
  Nhãn tiếng Việt có bên: vd `lowerArm_L` → "Khuỷu tay trái".
  Vai có 2 mục (đai vai `shoulder_*` + cánh tay trên `upperArm_*`) vì
  profile tách 2 xương này; cả 2 đều đo chuyển động vai.
- **Chạy tất cả:** `analyzeAllJoints(rig, clip, {time?, onProgress?})`
  chạy 14 mục cho mọi khớp 1 lần, trả bảng tổng + tiến trình từng khớp
  (`onProgress({jointIndex, jointCount, joint, percent})`).
- **Xuất báo cáo:** `exportJointAnalysisReport(results, {format:'json'|'text'})`
  — object thuần (JSON-serializable) hoặc text tiếng Việt.

## 14 mục — đo gì, đơn vị, ngưỡng, severity

Mọi mục trả envelope `{item, joint, value, unit, threshold,
severity: 'pass'|'warn'|'fail', details}`. Các mục đơn-frame nhận pose
hiện tại (gọi mỗi frame khi phát clip — realtime); ROM / Limit /
Constraint quét hết clip.

| # | Mục (hàm) | Đo gì | Đơn vị | Ngưỡng mặc định / severity |
|---|---|---|---|---|
| 1 | Joint Pivot — `measureJointPivot` | Vị trí pivot (tọa độ world, m) + độ lệch pivot khỏi vị trí chuẩn (mm). Mặc định chuẩn = rest pose; truyền `opts.referencePositions` để so với file gốc. `value` = lệch cấu trúc (tương đối với cha) — 0 khi FK đúng; `details.worldDeviationMm` bao gồm cả root motion. Drift pivot trên clip cũng được báo. | mm | warn > 1, fail > 5 |
| 2 | Joint Rotation Axis — `measureJointRotationAxis` | Trục xoay (vector local + world) + góc trục so với trục chuẩn = trục gấp của profile (hingeAxis) hoặc bảng trục (độ). Trục là đường thẳng vô hướng (xoay quanh −Z = cùng trục +Z). Không xoay → trục null, pass. | deg | warn > 5, fail > 15 |
| 3 | Joint Range of Motion — `measureJointRangeOfMotion` | Biên độ khi chạy hết clip: min/max/range theo từng trục Euler (rx/ry/rz) + từng thành phần giải phẫu + góc gấp FK. `value` = biên độ lớn nhất. | deg | pass nếu mọi biên độ trong giới hạn sinh lý; vượt ≤ 5° warn, > 5° fail |
| 4 | Flexion — `measureJointFlexion` | Góc gập hiện tại + max trên clip (+ frame/time đạt max) so với giới hạn sinh lý. Kèm góc gấp FK để đối chiếu. | deg | trong giới hạn pass; vượt ≤ 5° warn, > 5° fail |
| 5 | Extension — `measureJointExtension` | Góc duỗi hiện tại + max trên clip (chiều ngược của flexion). | deg | như mục 4 |
| 6 | Abduction — `measureJointAbduction` | Góc dạng hiện tại + max (tay/chân dạng ra khỏi thân). | deg | như mục 4 |
| 7 | Adduction — `measureJointAdduction` | Góc khép hiện tại + max (chiều ngược của abduction). | deg | như mục 4 |
| 8 | Internal Rotation — `measureJointInternalRotation` | Góc xoay trong hiện tại + max (xoay quanh trục dọc xương). | deg | như mục 4 |
| 9 | External Rotation — `measureJointExternalRotation` | Góc xoay ngoài hiện tại + max (chiều ngược của xoay trong). | deg | như mục 4 |
| 10 | Joint Alignment — `measureJointAlignment` | Độ thẳng hàng chuỗi xương: góc lệch **ngoài mặt phẳng gấp** (độ). Gập đúng mặt phẳng = 0° (kể cả gập 90° — đó là flexion, không phải lệch). Cờ khi lệch quá ngưỡng; kèm từng cặp xương kề + max trên clip. | deg | warn > 5, fail > 15 |
| 11 | Joint Volume — `measureJointVolume` | Thể tích vùng khớp (cm³, kèm m³), so rest vs pose hiện tại (% giữ thể tích). Dùng lại `measureVolumePreservation` (module 84, tetra fan module 83). | % | mất > 5% warn, > 10% fail |
| 12 | Joint Deformation Area — `measureJointDeformationArea` | Vùng da biến dạng quanh khớp: diện tích vùng biến dạng (cm² — tổng diện tích tam giác rest chạm đỉnh biến dạng), độ lệch đỉnh max (mm), danh sách đỉnh biến dạng mạnh `{vertexIndex, residualMm, collapseMm, position}` để viewport tô màu. Biến dạng = lệch so với xoay cứng dự kiến (residual) hoặc xẹp xuyên tâm (collapse, module 83); ngưỡng đỉnh mặc định 2 mm. | cm² | max lệch > 10 mm warn, > 25 mm fail |
| 13 | Joint Constraint — `measureJointConstraint` (+ `listJointConstraints`, `toggleJointConstraint`) | Liệt kê ràng buộc trên khớp (loại, giới hạn từ `params` min/max…, influence, muted) + đo lại chuyển động: ROM trước/sau khi tắt constraint (áp stack module 30). `value` = thay đổi ROM lớn nhất (độ). Tắt/mở 1 constraint trả rig copy mới (không mutate input). | deg | đổi ≤ 1° pass; > 10° warn (constraint đang giới hạn mạnh); > 30° fail |
| 14 | Joint Limit — `measureJointLimit` (+ `resetJointLimitsToPhysiological`) | Giới hạn từng khớp (min/max đã đặt) + cảnh báo khi clip vượt giới hạn: frame nào, thời gian nào, vượt bao nhiêu độ (`details.violations`). `value` = độ vượt lớn nhất (0 nếu không vượt). Gần giới hạn (≤ 5°) → warn. `resetJointLimitsToPhysiological` đặt lại giới hạn theo chuẩn sinh lý, trả rig copy + giới hạn mới. | deg | có vi phạm fail; gần giới hạn warn; không thì pass |

## Cách đo (quy ước — đọc trước khi nối UI)

- **Rig đầu vào:** `resolveRig(rig)` chấp nhận profile `{bones}` (kiểu 03,
  pos tương đối cha), `{profile, pose, meshes, constraints}`,
  `{skeleton:{bones}}` (kiểu 27, pos tuyệt đối — tự đổi về tương đối),
  hoặc `{bones}`. Pose: `{bone: {rotDeg:[rx,ry,rz], pos?, scale?}}`
  (quy ước module 02/68). Clip: tracks kiểu 13/68
  `{tracks:{bone:{times, rotationsDeg}}}`, `{frames:[{time,pose}]}`,
  array pose/frame, hoặc 1 pose map (1 frame).
- **Góc giải phẫu (mục 4–9):** ánh xạ thành phần Euler cục bộ của xương
  khớp qua `JOINT_AXIS_TABLE` + hướng gấp lấy từ `profile.hinge` /
  `minDeg`/`maxDeg` (vd khuỷu L: flexion = +Rz; khuỷu R: flexion = −Rz —
  đúng như clip Walk module 13). **Chính xác với pose xoay 1 trục**;
  pose xoay kết hợp nhiều trục thì là xấp xỉ Euler (giống module 57/70).
  Dấu đối xứng gương: pose bên phải là ảnh gương của bên trái cho cùng
  giá trị giải phẫu.
- **Góc gấp FK** (bend = 180° − góc trong, module 46/79) là số đo hình học
  độc lập để đối chiếu, có trong `details.bendDegFk`. Với xương cuối
  (bàn tay: không có xương con) bend FK chỉ đo swing vị trí, còn flexion
  theo hinge `'x'` của profile là xoay định hướng — 2 số khác nhau là
  đúng, không phải bug.
- **Trục xoay (mục 2)** lấy từ ma trận FK của module 68 (Euler
  `Rz·Ry·Rx`). Lưu ý: module 02 dùng thứ tự ngược lại (three.js
  `Rx·Ry·Rz`) nên **không** dùng quaternion module 02 ở đây — đã kiểm
  bằng test: pose `[0,30,90]` cho alignment đúng 30° theo quy ước 68.
- **Giới hạn sinh lý** (`PHYSIOLOGICAL_LIMITS`, hàm
  `physiologicalLimitsFor`): ưu tiên `profile.hinge` (module 46:
  elbow 0–145°, knee 0–135°, wrist ±70°, ankle ±45°), còn lại dùng bảng
  ước lượng chuẩn (shoulder flex 180°, hip flex 120°…). Đây là số tham
  khảo, không phải đo thật trên người (giống disclaimer module 03).
- **Thể tích / biến dạng (mục 11–12):** cần mesh (`rig.meshes[0] =
  {positions, indices}`) + tốt nhất là `deformedPositions` từ skin thật
  (opts). Không có deformedPositions thì dùng **proxy cứng**: xoay vùng
  đỉnh theo xoay khớp — xoay cứng bảo toàn thể tích nên volume ≈ 100%,
  biến dạng = 0, ghi rõ `deformedSource: 'rigid proxy'` trong details.
  Thiếu mesh → 2 mục này trả `value: null, severity: 'warn'` (thiếu dữ
  liệu, không phải lỗi khớp) và `analyzeAllJoints` vẫn chạy hết.
- **Alignment (mục 10):** đo trên chuỗi `[ông, cha, khớp, con, cháu]`,
  trục gấp của từng khớp giữa lấy từ profile/bảng trục.

## Bằng chứng test (khớp tính tay ở đâu)

`tests/test-94-joint-motion.mjs` — **33 passed, 0 failed** (chạy:
`node tests/test-94-joint-motion.mjs`). Fixture tổng hợp, số nào cũng
tính tay trước trong test:

- **Khớp tính tay:** khuỷu L (đầu `lowerArm_L`) = `[−0.81, 1.41, 0]`
  (cộng dồn pos tương đối profile human 1,8 m).
- **Flexion:** khuỷu gập 90° → flexion = **90° ±1°**, cả 2 bên (L Rz +90,
  R Rz −90 — đối xứng gương); gối Rx 90 → 90°; góc gấp FK đối chiếu cũng
  90°. Max trên clip 0→90→0: max 90° tại **t = 0,5, frame 1**.
- **Clip thật:** Walk module 13 — khuỷu max **~16°** (10+6), gối max
  **~28°** (14+14).
- **Phân biệt hướng:** vai trái Rz −45 → abduction 45 / adduction 0;
  Rz +45 → adduction 45 / abduction 0; vai phải ngược dấu (gương).
  Vai trái Rx +90 → external 90 / internal 0; vai phải Rx +90 →
  internal 90. Cổ tay: xoay trong/ngoài = 0 + ghi chú (trục gấp song
  song trục dọc — không tách được).
- **Trục xoay:** xoay đúng trục gấp Z → lệch **0°** (cả 2 bên); xoay
  lệch trục Rx 45 → lệch **90°** (fail); không xoay → trục null, pass.
- **Alignment:** gập đúng mặt phẳng (Rz 90) → **0°**; nghỉ → 0°; cố
  tình lệch `[0,30,90]` → **30° ±0,5°** (fail), đúng cặp khớp giữa.
- **Volume:** mesh vùng khuỷu 2 mặt vuông 0,06×0,06 m (tính tay rest
  **144 cm³**): proxy cứng giữ **100%**; skin xẹp thật (2 đỉnh lui vào
  30 mm) → **108 cm³, giữ 75%, mất 25%** (fail).
- **Deformation:** cùng mesh xẹp → diện tích **36 cm²** (2 tam giác ×
  18 cm²), lệch đỉnh max **30 mm**, đúng 2 đỉnh (index 2, 6).
- **Constraint:** `limitRotation` kẹp Rz khuỷu ≤ 45° trên clip 0→90:
  ROM trước **45°**, sau khi tắt **90°**, delta **45°**; toggle đổi
  `muted`, không mutate rig gốc.
- **Limit:** clip 0→90 trong giới hạn 145 → pass; clip 0→**160** →
  fail, vi phạm đúng **frame 1, t = 0,5, vượt 15°**; clip 140 → warn
  (cách giới hạn 5°). Reset: min/max xương 0–90 → **0–145**; vai →
  flexion 180 (bảng), không ghi min/max xương (khớp cầu).
- **analyzeAllJoints:** đủ **14 mục × 21 khớp = 294 mục**, tiến trình
  21 bước lên 100%, khớp cuối `toe_R`; export JSON đủ số +
  JSON-serializable, text có đủ khớp + tag `[PASS]/[WARN]/[FAIL]`.
- `node --check` cả 2 file mới: OK.

## Hồi quy

Không sửa module nào khác; chạy lại test liên quan vẫn 100% pass:
`test-78-79` 22/0, `test-70` 34/0, `test-83-84` 18/0, `test-68-69` 49/0,
`test-30-33` 45/0, `test-44-47` 50/0 (tổng 218/0).

## Gợi ý nối UI (cho integrator)

- Panel trái: `listJoints()` → dropdown/tìm khớp (nhóm theo vai/tay/
  chân/cột sống). Panel phải: 14 hàng, mỗi hàng hiện `value + unit` +
  chip severity + `details` mở rộng (vi phạm limit, đỉnh biến dạng…).
- Realtime: mỗi frame phát clip, gọi các mục đơn-frame với pose hiện
  tại (`opts.time` = thời gian hiện tại); ROM/Limit/Constraint chỉ
  chạy lại khi đổi clip/khớp (quét hết clip).
- Volume/Deformation: truyền `deformedPositions` từ SkinnedMesh thật
  (integrator lấy từ viewer); `opts.radius` mặc định 0,12 m.
- Constraint: `listJointConstraints()` → danh sách có toggle;
  `toggleJointConstraint()` rồi gọi lại `measureJointConstraint()`.
- Limit: nút "Đặt lại theo chuẩn sinh lý" → `resetJointLimitsToPhysiological()`.
- Export: `exportJointAnalysisReport(analyzeAllJoints(...))` → nút tải
  JSON / copy text.

## Giới hạn còn lại

1. Góc giải phẫu là xấp xỉ Euler với pose xoay kết hợp nhiều trục
   (chính xác với pose 1 trục — mọi test đều dùng pose 1 trục).
2. Thể tích tetra fan là proxy trên cùng tập tam giác (module 83): số
   tuyệt đối chỉ có nghĩa khi so trên cùng vùng; tỉ lệ giữ thể tích mới
   là số đo chính. Không mô phỏng cơ/mô mềm thật.
3. Xoay trong/ngoài của cổ tay/ngón tay không tách được (trục gấp song
   song trục dọc xương) — trả 0 + ghi chú, không chế số.
4. Pivot world bao gồm root motion (đi bộ làm hông dịch chuyển) — xem
   `localOffsetDeviationMm` khi cần kiểm cấu trúc.
5. Chưa kiểm trên trình duyệt thật / điện thoại (logic thuần Node) —
   integrator kiểm sau khi nối UI.
6. `analyzeAllJoints` trên clip dài × 21 khớp chạy 14 mục/khớp (mỗi mục
   quét lại clip): clip 37 frame Walk chạy ~2 s trên Node — UI nên chạy
   nền + hiện tiến trình `onProgress`.
