# RIGA 2.4 — Cửa sổ "AI Rig Assistant" (module 103, vượt 2.060 mục)

> **Nói thật về "AI" trước tiên.** Trang web này **không có model AI / cloud /
> API key**. Không tính năng nào dưới đây chạy bằng một model học máy được
> huấn luyện riêng. Mỗi tính năng chỉ được ghi là làm được khi nó chạy bằng
> một trong: **(a)** đo thật trên vertex mesh của user (module 72-mesh-rig),
> **(b)** MediaPipe PoseLandmarker chạy local trên máy user qua CDN (module
> 72-ai-rig — chỉ khi user tải ảnh/video lên; trong node trả
> `available:false`), **(c)** thuật toán heuristic + bảng hiệu chuẩn từ số đo
> thật (module 07, 27, 68, 81, 83–86, 90–91, 95–97). Mỗi hàm trả thêm trường
> `runsOn` ghi rõ chạy bằng gì, và `available`. Cái nào thật sự cần model
> huấn luyện riêng / backend / key thì trả `{available:false, reason}` rõ
> ràng — **không ghi "AI" cho thứ chỉ là nút bấm giả**. Xem
> `aiAssistantCapabilities()` trong module.

## File

| File | Nội dung |
|---|---|
| `js/riga2/103-ai-rig-assistant.js` (1.431 dòng) | Logic thuần 12 tính năng + `runAllAiAssistant()` — KHÔNG DOM, KHÔNG three, KHÔNG fetch, KHÔNG key, node-safe. Chỉ tạo file mới; KHÔNG sửa module nào khác, KHÔNG sửa `Rigapro.html` / `FEATURE_MAP.md` / `README_RIGA2.md`. |
| `tests/test-103-ai-rig-assistant.mjs` (431 dòng) | 25 test, fixture tổng hợp (người 1.8 m / chibi 1.0 m / 4 chân + skeleton thật từ profile module 03). |
| `docs/riga24-ai-rig-assistant.md` | File này. |

Chạy: `node --check js/riga2/103-ai-rig-assistant.js` và
`node tests/test-103-ai-rig-assistant.mjs` — **25 passed, 0 failed**
(~12 s, chủ yếu là lan truyền nhiệt trên 1.387 đỉnh).

## Cấu trúc cửa sổ (12 tính năng — để integrator nối UI sau)

| # | Tính năng | Hàm chính (+ hàm áp dụng) | Chạy bằng gì thật (`runsOn`) |
|---|---|---|---|
| 1 | AI Character Analysis | `analyzeCharacter(mesh)` | Đo vertex thật: band profile Y + cụm X (module 72 hỗ trợ landmark khi đo được) |
| 2 | AI Joint Detection | `detectJoints(mesh, {poseLandmarks})` | Đo vertex thật (72); + MediaPipe PoseLandmarker local nếu user đưa 33 landmark ảnh/video |
| 3 | AI Skeleton Recommendation | `recommendSkeleton(analysis)` → `applySkeletonRecommendation(rec)` | Bảng mẫu skeleton theo tỉ lệ đo được + profile thật module 03–06 + module 27 |
| 4 | AI Bone Placement | `suggestBonePlacement(mesh, skeleton)` → `applyBonePlacement(sugg, skeleton)` | Landmark đo thật + module 07 `suggestBonePositions` |
| 5 | AI Weight Prediction | `predictWeights(mesh, skeleton)` → `applyWeightPrediction(pred)` | Lan truyền nhiệt trên đồ thị kề (module 96 `bindHeatDiffusion`; fallback distance-weighted) |
| 6 | AI Weight Correction | `findWeightErrors(...)` → `correctWeights(mesh, skeleton, weights)` | Kiểm weight module 81/90 + thuật toán sửa thật (cắt rò, normalize lại) |
| 7 | AI Deformation Analysis | `analyzeDeformation(mesh, skeleton, weights, deformedPositions)` → `fixDeformation(...)` | Đo biến dạng module 83/86 (kéo giãn trục, thể tích vùng khớp, heatmap lệch đỉnh) + kẹp giãn module 86 |
| 8 | AI Rig Error Detection | `detectRigErrors(rig, clip)` → `fixRigErrors(rig, clip, detection)` | Bộ kiểm module 90/91/95 (hierarchy, hướng xương, đối xứng, weight, clip) |
| 9 | AI IK/FK Setup Recommendation | `recommendIkFk(analysis, skeleton, clip)` → `applyIkFkRecommendation(rec)` | Hình học chuỗi xương + module 68 (`derivePolePos` / `createIkState`) |
| 10 | AI Retarget Mapping | `suggestRetargetMap(src, dst)` → `applyRetargetMap(mapping, clip)` | So khớp tên + tỉ lệ xương (module 19 `normalizeBoneName`) |
| 11 | AI Animation Compatibility | `checkAnimationCompatibility(clip, skeleton)` | So khớp xương clip vs rig + giới hạn sinh lý module 90 |
| 12 | AI Rig Optimization | `suggestRigOptimizations(rig, clip)` → `applyOptimization(rig, clip, id)` | Đếm thật: byte JSON, số xương, số keyframe trước/sau khi áp |
| — | Chạy hết | `runAllAiAssistant(rig, mesh, clip, opts)` | Tuần tự 12 tính năng; mỗi hàng `{available, runsOn, status, value, details}`; `opts.onProgress(i, total, row)`; `opts.deformedPositions`, `opts.targetSkeleton`, `opts.poseLandmarks` |

Quy ước dữ liệu (giống module 27/28/96): `mesh = {positions:[[x,y,z]...], indices?}`,
`skeleton = {bones:[{name, parent, pos (tuyệt đối, m), lengthM}]}`,
`weights = {vertexIndex:{boneName:w}}`, `clip = {frames:[{bone:[rx,ry,rz]°}]}` hoặc
`{tracks:{bone:[{t, rot}]}}`, `rig = {skeleton?, mesh?, weights?, clip?}`.
Các hàm apply* không mutate input — trả bản mới. Mọi hàm thiếu dữ liệu trả
`{available:false, reason}` thay vì bịa số.

## Bằng chứng đo được (fixture tổng hợp, test 25/25)

### 1. Character Analysis — đúng dạng cả 3 fixture
- Người 1.8 m: `form=humanoid`, cao **1.799 m**, headRatio **0.127**, legRatio
  **0.539**, shoulderRatio **0.209**, symmetry **0.986**.
- Chibi 1.0 m: `form=chibi`, cao **1.039 m**, headRatio **0.336** (≥ 15%).
- 4 chân: `form=quadruped`, cao 0.728 m < sâu **1.696 m** (thân nằm ngang).
- Không mesh → `available:false` + reason.

### 2. Joint Detection — 17/17 khớp, độ tin cậy trung bình 73.8%
Khớp đo trực tiếp từ vertex (vai / cổ tay / gối / cổ chân) đúng trong
**≤ 100 mm** so với ground truth của fixture (vai ~1–3 mm, cổ tay ~6 mm,
gối ~18 mm, cổ chân ~90 mm). **Nói thật:** khuỷu và hông của module 72 chỉ
là ước lượng (bước bán kính / trục chân tại crotch) — trên fixture capsule
mỏng này khuỷu từng lệch tới **704 mm** ở một seed ngẫu nhiên (bước bán kính
8 mm bị nhiễu); trên CesiumMan thật, module 72 đo mean 17,5 mm. Test chỉ
khẳng định khuỷu/hông *có mặt + đúng bên + đúng trục*, không giả vờ chính
xác 80 mm. Không mesh và không landmark → `available:false`. Nhận 33
landmark MediaPipe giả lập không crash, vẫn `available:true`.

### 3. Skeleton Recommendation — đúng mẫu + đủ số xương
Người → `humanoid`, **21 xương** (đúng profile module 03), áp dụng tạo đúng
21 xương, cao 1.8 m. Chibi → `chibi`, áp dụng đúng số xương gợi ý. 4 chân →
`quadruped`, ≥ 20 xương.

### 4. Bone Placement — gợi ý từ landmark, áp dụng lệch ~0
19/21 xương lấy vị trí từ landmark đo thật (2 xương còn lại giữ template,
ghi rõ `source`); vai trái gợi ý lệch **~1 mm** so với ground truth;
`applyBonePlacement` → `maxDeviationAfterMm = 0` (đo lại trên skeleton mới).

### 5. Weight Prediction — heat, tổng = 1
`bindHeatDiffusion` trên 1.387 đỉnh: `method=heat`, bound **1.387/1.387**,
unbound 0, `maxSumError = 0`, ~2 s; heatmap mỗi đỉnh có xương mạnh nhất +
màu `#rrggbb`. Áp dụng → `allNormalized=true`, tổng mỗi đỉnh = 1.
Ghi chú trung thực (từ module 96): heat diffusion là mô phỏng lan weight
trên đồ thị kề — KHÔNG phải giải PDE nhiệt thật trên bề mặt.

### 6. Weight Correction — lỗi giảm về 0
Fixture hỏng 4 đỉnh (tổng 0.5; rò 0.5 sang `foot_L` ở đỉnh thân; 1 đỉnh 0
influence; 1 đỉnh 6 influence): `findWeightErrors` đếm đúng cả 4 loại;
`sửa xong: errorScore 9.0 → 0 (giảm 100%), bad 18 → 0, 14 đỉnh được sửa`.
Định nghĩa "rò" là tương đối (xa hơn 0.15 m VÀ hơn 3× khoảng cách tới xương
gần nhất) — khoảng cách tuyệt đối đơn thuần là sai, vì đỉnh bề mặt thân cách
trục xương sống 0.19 m là bình thường.

### 7. Deformation Analysis — đúng vùng, kẹp giãn có tác dụng
Kéo cẳng tay trái ×1.3: vùng xấu nhất `upperArm_L`, giãn **6.5%** (> ngưỡng
5%), `maxDeviationM = 0.127 m`; `fixDeformation` kẹp về **5.0%**, sửa 4 vùng
chi. Không có `deformedPositions` → `available:false`. Lưu ý: đo giãn trên
đám mây điểm lấy mẫu có nhiễu nền ~5% — ngưỡng warn đặt ở 5% là có chủ ý.

### 8. Rig Error Detection — bắt đủ loại, chỉ sửa cái sửa được
Xương `ghost` có parent không tồn tại → lỗi `hierarchy` bắt được; weights
chỉ phủ nửa số đỉnh → cảnh báo `96:unbound` bắt được. `fixRigErrors`:
hướng xương (95) + weight/clip (91) sửa được; **lỗi hierarchy KHÔNG tự sửa
được — trả trong `unfixed` rõ ràng**, không giấu.

### 9. IK/FK — 4 chuỗi, pole + blend bằng số
Người + clip: 4 chuỗi (arm_L/R, leg_L/R), mỗi chuỗi có `pole` [x,y,z],
`poleDistanceM`, `blend` (tay 0.5 / chân 0.7, tăng khi clip biên độ lớn),
`limbLengthM`; áp dụng qua `createIkState` → đủ 4 target có pole.

### 10. Retarget Mapping — 21/21 cặp, sai số 0
Nguồn human → đích human đổi tên kiểu Mixamo (`mixamorig:Hips`, …):
**21 cặp, coverage 100%, meanScore 0.91** (điểm = 0.6×khớp tên — dice token
+ chứa chuỗi sau chuẩn hóa module 19 — + 0.4×gần tỉ lệ xương). Áp dụng lên
clip 3 xương: map 3/3, dropped 0, `meanLengthRatioError = 0`, clip đích 10
frame.

### 11. Animation Compatibility — 100% vs có lỗi
Clip hợp (xương đủ, góc trong giới hạn) → **100%**, 0 issue. Clip lỗi
(track `wing_L` thừa + `lowerArm_L` xoay 170° > giới hạn khuỷu 145°) →
< 100%, liệt kê đủ `missing-bone` + `over-limit` + gợi ý sửa từng chỗ.
Xương rig không có track là bình thường — KHÔNG trừ điểm.

### 12. Rig Optimization — đo byte/xương/key trước–sau
Rig có xương thừa + đỉnh 6 influence + clip 20 key thừa: gợi ý đủ 3 loại
(`remove-unused-bones`, `merge-influences`, `reduce-keyframes`).
Áp dụng: bỏ xương thừa → **5 xương bị bỏ (gồm `tail`), tiết kiệm 708
byte**; gộp influence → tối đa 4 influence/đỉnh; giảm keyframe →
**20 → 4 key (bỏ 16 key)**.

### runAll — 12/12 hàng, 0 unavailable (đủ dữ liệu)
`runAllAiAssistant` với đủ mesh + skeleton + weights + clip +
`deformedPositions` + `targetSkeleton`: **12 hàng, 11 ok + 1 warn
(deform), 0 unavailable, 0 error, ~1,9 s**, `onProgress` gọi đủ 12 lần.
Khi thiếu dữ liệu (vd không có rig đích / không có pose biến dạng), các
hàng tương ứng trả `available:false` + reason thay vì bịa kết quả.

### Cái KHÔNG có — `aiAssistantCapabilities().unavailable`
- `textToRig`: gợi ý rig từ mô tả văn bản tự nhiên — cần LLM / backend / key.
- `photoOnlyRig`: tự sinh rig đầy đủ chỉ từ 1 ảnh 2D — cần model ước lượng
  dáng 3D (vd SMPL) chạy backend; MediaPipe chỉ cho landmark, không đủ đặt
  xương chính xác.
- `cloudAutoRig`: auto-rig bằng model AI trên cloud — cần backend + tài
  khoản dịch vụ AI; đường thay thế là đo vertex thật (module 72) + UniRig
  trên Colab.
Test khẳng định cả 3 trả `available:false` + reason dài rõ ràng.

## Giới hạn còn lại (nói trước cho integrator + user)
- Phân tích dạng chỉ tin cậy với mesh **đứng, Y lên, tay/chân tách khỏi
  thân** (giống giới hạn module 72): mesh ngồi/nằm, áo choàng dính thân,
  tay ép sát thân → `available:false` hoặc confidence thấp + warning.
- Khuỷu/hông đo từ landmark vertex là ước lượng — xem mục 2.
- MediaPipe chỉ chạy trong trình duyệt (CDN `tasks-vision`); trong node,
  `aiAssistStatus()` trả `available:false` có lý do — integrator phải hiện
  trạng thái này trên UI, không hiện "AI đang chạy" giả.
- Deformation cần `deformedPositions` (pose biến dạng thật); không tự sinh
  pose từ clip trong module này — integrator nối pose từ timeline khi có.
- `fixDeformation` chỉ kẹp giãn; vùng cần corrective shape (module 85) thì
  hàm ghi rõ là chưa sửa, không tự nhận đã sửa hết.
- Chưa nối UI: integrator (vòng khác) nối 12 tính năng vào tab RIGA 2.3 /
  `Rigapro.html` + README; module này chỉ cung cấp logic + test.

## Probe / scratch
`~/workspace/.shot-riga24-airigassistant/` — `probe-fixture.mjs`,
`evidence.mjs` (số đo dùng trong file này). Không để gì ở `/tmp`.
