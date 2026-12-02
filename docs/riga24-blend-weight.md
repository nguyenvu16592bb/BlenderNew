# RIGA 2.4 — Blend Weight mở rộng (module 80–82 + nối brush 48)

Pha blend weight vượt ngoài 2.060 mục FEATURE_MAP (tổng 2.060 giữ nguyên).
Module 80–82 là ES module thuần (không DOM, không three, không side-effect),
làm việc trên dữ liệu mesh thuần kiểu module 28 — mọi hàm trả dữ liệu MỚI,
không mutate input. Chưa nối UI: integrator nối tab RIGA 2.3 sau.

## Kết quả test

| Suite | Kết quả |
|---|---|
| `tests/test-80-weight-blend.mjs` | **13 passed, 0 failed** |
| `tests/test-81-82-weight-layers.mjs` | **21 passed, 0 failed** |
| Hồi quy liên quan `tests/test-48-52-b.mjs` | 60 passed, 0 failed |
| Hồi quy liên quan `tests/test-28-29-b.mjs` | 42 passed, 0 failed |
| `tests/verify-final.mjs` | **23 passed, 0 failed** |
| `node --check` 3 module mới + 2 test + `48-weight-brush.js` | OK |

Chạy: `node tests/test-80-weight-blend.mjs`, `node tests/test-81-82-weight-layers.mjs`.

## Module 80 — `js/riga2/80-weight-blend.js`: trộn weight giữa các xương

| Hàm | Làm gì | Số đo (fixture lưới 6×2, 12 đỉnh) |
|---|---|---|
| `blendWeightsBetweenBones(data, {boneA, boneB, mode, curve, strength})` | Chia lại tổng (wA+wB) theo factor f: wA'=total·(1−f), wB'=total·f; các xương khác không đổi; normalize lại | distance: 10/12 đỉnh đổi, maxDelta 0,3556, **maxSumError 0**; v2 (−0,2 m) upperArm_L 0,8→0,4444, spine 0,2→0,5556 |
| mode `'distance'` | f = dA/(dA+dB), khoảng cách tới đoạn xương (boneSegments) hoặc điểm khớp | v0 f=0,1304 (cách đoạn 0,15 m / 1,15 m); v2 f=0,5556 |
| mode `'directional'` | f theo hình chiếu lên hướng (mặc định boneA→boneB), neo 0/1 tại 2 đầu khớp; `direction`/`anchorA`/`anchorB` tùy chỉnh | v2 f=0,714 (=0,5/0,7 m) |
| mode `'zone'` | Chỉ trộn trong hình cầu quanh khớp (tâm + `radius`); ngoài vùng giữ nguyên | khuỷu r=0,35 m: **2/12 đỉnh đổi, 10 đỉnh skip**; v0 lowerArm_L 0→0,8 |
| curve `'linear'` / `'smoothstep'` / `'curve'` | Dạng đường cong áp lên factor; `'curve'` = điểm kiểm soát user nhập `[[t,v],...]` nội suy tuyến tính | smoothstep(0,25)=0,15625; curve [[0,0],[0,5,0,2],[1,1]] tại 0,75 → 0,6; curve custom đổi wB v2 từ 0,714 → 0,943 |
| `strength` 0..1 | Trộn một phần: f = lerp(f_gốc, f_mục_tiêu, strength) | strength 0 → 0 đỉnh đổi; 0,5 → v2 spine 0,3778 (nửa đường 0,2→0,5556) |
| `blendWeightsMultiBone(data, {bones, power})` | Trộn N xương theo inverse-distance 1/(1+d)^power | 3 xương: 12/12 đỉnh đổi, maxDelta 0,4446, **maxSumError 0**; v0 wA=0,4872 |
| `blendPreview(data, opts)` | Danh sách đỉnh + factor + weight trước/sau trộn + màu (xanh dương boneA → đỏ boneB, ngoài vùng xám) — viewport tô màu | 12 entry; v2 factor 0,5556, blendedWeightB 0,5556 |
| `blendZoneSummary(data, opts)` | Số đỉnh trong vùng, factor trung bình/min/max | khuỷu: 2 đỉnh, meanFactor 1 |
| `measureBlend(before, after, {bones})` | Số đỉnh đổi, delta max/trung bình, sai số tổng weight | changed=10, maxDelta=0,3556, maxSumError=0 |
| `JOINT_ZONES_80` / `resolveZoneBones(zone, side)` | 7 vùng: shoulder, elbow, wrist, hip, knee, ankle, neck; suy `_L`/`_R` | elbow+L → upperArm_L/lowerArm_L |

## Module 81 — `js/riga2/81-weight-edit.js`: sửa weight nâng cao + đo/kiểm

| Hàm | Làm gì | Số đo |
|---|---|---|
| `smoothWeights(data, bone, {passes, strength, rings})` | Làm mượt qua k đỉnh kề | Gai 0,1 giữa vùng 0,8: gradient **0,2452 → 0,1678, giảm 31,57%** (2 pass) |
| `blurWeights(...)` | Smooth với rings≥2 | gradient giảm (rings≥2) |
| `sharpenWeights(...)` | Đẩy weight ra xa trung bình kề | Gai spine 0,5 giữa vùng 0,2: gradient **0,0643 → 0,1091 (tăng)** |
| `measureWeightGradient(data, bone)` | Trung bình/max \|Δw\| trên mọi cạnh kề | dùng trong report smooth/sharpen |
| `gradientAlongBone(data, bone, {from, to, curve})` | Weight chạy dọc đoạn xương head→tail | slope **1,667/m** (đoạn 0,6 m, 0→1); v0 tail 0,833, v1 0,625, v2 0 sau normalize |
| `normalizeWeightsMeasured(data)` | Normalize, giữ xương khóa + tối đa 4 influence | tổng 1,4 → **maxSumError 0,4 → 0** |
| `clampWeights(data, {min, max})` | Kẹp weight 0–1 rồi normalize | 1,5→0,9 và 0,005→0,05: **clampedCount 2, maxSumErrorAfter 0** |
| `pruneWeights(data, {threshold})` | Xóa influence < ngưỡng rồi normalize | threshold 0,01: xóa 1 influence 0,001, còn **24 influence** (mean 2,0/đỉnh), 0 đỉnh rỗng, maxSumError 0 |
| `mirrorWeightsMeasured(data, {axis, direction})` | Mirror L/R + đo sai số đối xứng | leftToRight sửa v5 lệch 0,5→0,8: **maxError 0, mismatches 0** (checked 6 cặp); dữ liệu đã đối xứng mirror 'all' → maxError 0 |
| `transferWeightsMeasured(source, target, {maxDistance})` | Chép weight theo vertex gần nhất | đích dịch 0,01 m: **meanDistance 0,01, maxDistance 0,01**, 12/12 đỉnh chuyển, weight khớp nguồn; maxDistance 0,001 → skip 12/12 |
| `weightTable(data)` | Bảng từng đỉnh: top influence, tổng, số xương | 12 rows; v0 top upperArm_L 0,8, sum 1, 2 influence; summary: 0 đỉnh 0-influence, maxSumError 0 |
| `weightHeatmap(data, bone)` | Màu từng đỉnh: xanh dương 0 → xanh lá 0,5 → vàng 0,75 → đỏ 1 | upperArm_L: min 0, max 0,8, **mean 0,4**; v5 weight 0 → [0,0,1] |
| `weightWarnings(data, {maxInfluences, tolerance})` | Cảnh báo đỉnh 0 influence / quá 4 influence / tổng ≠ 1 | dữ liệu sạch: 0 cảnh báo; hỏng 1 đỉnh 0-influence + 1 đỉnh tổng 1,5 → counts {zero 1, unnormalized 1, over 0} |
| `measureMeshStretch(data, boneMatrices)` | LBS với ma trận xương rồi đo độ giãn cạnh (đổi dài cạnh) | identity: **maxStretch 0** (21 cạnh); xoay upperArm_L 30°: **max 0,2776 (27,76%), mean 0,0272**, trả 10 cạnh giãn nhất |

Mọi hàm sửa/normalize/clamp/prune/mirror/transfer đều trả `{data, report}` —
report mang số đo (gradient, sai số tổng, số influence, sai số mirror/transfer)
thay vì phải đo riêng. Xương khóa (`locked`) thì smooth/sharpen/gradient/
blend đều throw, không sửa lén.

## Module 82 — `js/riga2/82-weight-layers.js`: weight layer

| Hàm | Làm gì | Số đo |
|---|---|---|
| `createWeightLayers(baseData)` | Stack mới: base (clone) + layers rỗng | — |
| `addLayer(stack, name, {weights, enabled, locked, opacity, blend})` | Thêm lớp (`override` mặc định, hoặc `add`) | id tăng dần |
| `setLayerWeight(stack, layerId, vi, bone, value)` | Ghi weight vào 1 lớp | lớp khóa → **throw "KHÓA"**; sai layer → throw; value ngoài [0,1] → throw |
| `evaluateLayers(stack, {autoNormalize, maxInfluences})` | Gộp base + lớp đang bật: override `w=w·(1−op)+w_layer·op`, add `w=clamp(w+w_layer·op)` | correction opacity 0,5: 0,8·0,5+1,0·0,5 = **0,9** (không normalize); normalize → tổng=1 |
| `setLayerEnabled / setLayerOpacity / setLayerLocked / setLayerBlend` | Bật/tắt, opacity, khóa, đổi blend | tắt lớp → về base 0,8; opacity 0 → về base |
| `flattenLayers(stack, {maxInfluences, pruneThreshold})` | Gộp thành 1 bộ weight + đo sai số do cắt/prune so với evaluate trực tiếp | không cắt: **maxError 0**; prune 0,05 cắt 1 influence: **maxError 0,0196, meanError 0,00157**, maxSumError 0 |
| `mergeLayers(stack, sourceId, targetId)` | Gộp lớp nguồn vào đích (theo opacity nguồn), xóa nguồn | A(1,0→1,0) gộp vào B → B giữ cả 2 đỉnh |
| `duplicateLayer / removeLayer / clearLayer` | Nhân bản (bản sao luôn mở khóa), xóa lớp, xóa weight trong lớp | lớp khóa: clear/remove → throw |
| `layerSummary(stack)` / `layerWeightAt(stack, id, vi, bone)` | Tổng quan stack / đọc 1 weight | layerCount, enabled/locked count, vertices + influences mỗi lớp |

## Nối brush 48 — thêm-không-đổi-cũ trong `js/riga2/48-weight-brush.js`

Không sửa chữ ký/hành vi cũ của 48 — chỉ thêm export mới ở cuối file:

| Hàm mới | Làm gì | Số đo |
|---|---|---|
| `BRUSH_BLEND_MODES_48` | `['distance','directional','zone','linear','smoothstep','curve']` — mode trộn brush dùng được (toán ở module 80) | — |
| `meshToWeightData(mesh, {bonePositions, boneSegments, locked})` | Mesh three → dữ liệu thuần 28 (bonePositions từ `bone.matrixWorld` translation; boneSegments từ bone→child duy nhất; opts ghi đè khi cần) | round-trip 12 đỉnh, weight v0 0,8 |
| `applyWeightsDataToMesh(mesh, data, {maxInfluences})` | Ghi dữ liệu thuần (kết quả blend/flatten) về skinIndex/skinWeight: giữ 4 influence lớn nhất, normalize tổng=1 | 12 đỉnh ghi, dropped 0, **maxSumError 0**; blend distance qua cầu nối: v2 upperArm_L 0,4444 trên mesh thật |
| `createWeightUndoStack(mesh, {limit=50})` | Stack snapshot (deep-copy skinIndex/skinWeight); `push/undo/redo/canUndo/canRedo/depth/position/clear` | limit mặc định 50 |
| `countChangedVertices(before, after, eps)` | Đếm đỉnh đổi giữa 2 snapshot | snapshot giống nhau → 0 |
| `paintWeightsAtPointWithUndo(mesh, point, bone, opts, stack)` | 1 dab + push snapshot trước/sau, trả `changedVertices` + `undoDepth` | dab r=0,5 tại (−0,7, 0,15, 0): **4 đỉnh đổi** |
| `paintStrokeWithUndo(mesh, raycaster, path, camera, bone, opts, stack)` | 1 stroke = 1 cặp snapshot (không phải mỗi dab) | stroke 2 điểm cùng hit: **1 dab, 4 đỉnh đổi**, undoDepth 2 |
| Luồng undo/redo | dab → undo → redo | undo trả đúng gốc `{upperArm_L: 0,8, spine: 0,2}` (0 đỉnh khác gốc); redo đổi lại 4 đỉnh; hết lịch sử undo → `undone: false` |

Luồng integrator (UI sau): `meshToWeightData(mesh)` → `blendWeightsBetweenBones` /
`smoothWeights` / `flattenLayers` → `applyWeightsDataToMesh(mesh, data)`; mỗi
nét vẽ bọc `paintWeightsAtPointWithUndo` / `paintStrokeWithUndo` với 1
`createWeightUndoStack` chung cho phiên làm việc.

## Giới hạn còn lại

- Distance/directional/zone dùng khoảng cách Euclid tới đoạn/thẳng xương —
  xấp xỉ, không phải geodesic trên bề mặt cong (như module 28).
- Zone là hình cầu quanh tâm khớp, không phải vùng giải phẫu thật.
- Transfer theo vertex gần nhất (Euclid): 2 mesh khác tỉ lệ/tư thế sẽ lệch —
  report `meanDistance`/`maxDistance` nói rõ độ lệch đó.
- Đo giãn mesh là LBS tuyến tính (như module 28), chưa tính DQS hay giữ thể tích.
- Snapshot undo là deep-copy toàn bộ skinIndex/skinWeight: mesh lớn + limit
  cao tốn RAM (mặc định 50 snapshot).
- `meshToWeightData` lấy boneSegments chỉ khi bone có đúng 1 child trong
  skeleton; không có thì blend distance dùng điểm khớp (kém chính xác hơn).
- Chưa có UI: `blendPreview` / `weightHeatmap` chỉ trả dữ liệu màu — viewport
  tô màu do integrator nối sau. Chưa kiểm trên trình duyệt thật / điện thoại.
- Không sửa `Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md` (integrator khác
  đang giữ); không đẩy GitHub.

## File đã viết/sửa

- Mới: `js/riga2/80-weight-blend.js`, `js/riga2/81-weight-edit.js`,
  `js/riga2/82-weight-layers.js`, `tests/test-80-weight-blend.mjs`,
  `tests/test-81-82-weight-layers.mjs`, `docs/riga24-blend-weight.md` (file này).
- Sửa thêm-không-đổi-cũ: `js/riga2/48-weight-brush.js` (chỉ thêm export ở cuối
  file — undo stack, đếm đỉnh đổi, `meshToWeightData`, `applyWeightsDataToMesh`,
  `BRUSH_BLEND_MODES_48`; không đổi hàm cũ nào).
- Bằng chứng chạy test: `~/workspace/.shot-riga24-blendweight/TEST-LOG.md`.
