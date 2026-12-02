# RIGA 2.4 — Cửa sổ 8.3 Kiểm tra liên kết / Linkage Check

> Vượt 2.060 mục FEATURE_MAP (ghi riêng, không đổi tổng). Chỉ viết LOGIC +
> TEST — integrator khác nối UI vào tab RIGA 2.3 (không sửa `Rigapro.html`,
> `FEATURE_MAP.md`, `README_RIGA2.md` trong vòng này).

## File

| File | Nội dung |
|---|---|
| `js/riga2/98-linkage-check.js` | Logic thuần 10 mục + `runAllLinkageChecks` + `runLinkageVerdict` + `exportLinkageReport` + `WINDOW_SPEC_83` |
| `tests/test-98-linkage-check.mjs` | 32 test, fixture tổng hợp tự tạo |
| `docs/riga24-linkage-check-83.md` | File này |

## Cấu trúc cửa sổ 8.3 (cho integrator nối UI)

- **Vị trí:** tab RIGA 2.3, cửa sổ riêng "8.3 Kiểm tra liên kết / Linkage Check".
- **Đầu vào:** mesh (`positions` m, `indices?`, `modifiers?`, `vertexGroups?`),
  skeleton (`{name?, bones: [{name, parent, pos, lengthM, deform?}]}` — chuẩn
  module 27/96), weights (`{vertexIndex: {bone: w}}`), clip test
  (`{name?, frames: [{joints: {bone: {axis, angleDeg}}}]}` — Walk/Idle).
- **Đầu ra:** bảng 10 mục, mỗi mục `{status: 'pass'|'warn'|'fail', value, unit, details}`;
  verdict `ĐẠT / KHÔNG ĐẠT`; report text + JSON thuần (`exportLinkageReport`).
- **Đặc tả cho UI:** `WINDOW_SPEC_83` + `LINKAGE_CHECKS` (id/tên/mô tả 10 mục)
  export sẵn từ module — UI chỉ việc render, không hard-code danh sách.
- **Tiến trình:** `runAllLinkageChecks(..., {onProgress: ({index, total, id, name, status}) => ...})`
  gọi callback sau từng mục (10 lần).

## 10 mục kiểm gì + số đo

| # | Mục (hàm) | Kiểm gì | Số đo trả về |
|---|---|---|---|
| 1 | Mesh Deform (`checkMeshDeform`) | Xoay khớp test (mặc định khuỷu/gối, 90°) rồi đo đỉnh mesh di chuyển. Mesh đứng yên = fail. | max/mean displacement (mm), số đỉnh di chuyển / số đỉnh chịu ảnh hưởng của khớp test. Ngưỡng: max < 1 mm fail; mean < 5 mm hoặc < 50% đỉnh ảnh hưởng di chuyển = warn. |
| 2 | Armature Modifier (`checkArmatureModifier`) | Mesh có modifier ARMATURE không, trỏ đúng skeleton không, có bật không, có đứng đầu danh sách không; bật/tắt thử đo chênh lệch. | Số modifier + danh sách `{index, name, type, object, enabled}`; toggle test: max/mean displacement khi bật (mm), khi tắt = 0 mm (bind pose). Thiếu/sai trỏ/tắt = fail; không đứng đầu = warn. |
| 3 | Vertex Group Mapping (`checkVertexGroupMapping`) | Group nào map đúng bone, group nào không có bone, bone nào không có group. | Số group map đúng / tổng số (%), danh sách orphan groups + bones without group. < 80% map đúng = fail. |
| 4 | Bone Influence (`checkBoneInfluence`) | Từng xương ảnh hưởng bao nhiêu đỉnh; xương 0 đỉnh; đỉnh chịu ảnh hưởng của xương xa. | `perBone` (vertexCount/totalWeight/maxWeight từng xương), zeroInfluenceBones, farInfluencedVertices (khoảng cách đỉnh–đoạn xương > 0,35 m và weight ≥ 0,5). Xương 0 đỉnh hoặc weight trỏ xương lạ = fail. |
| 5 | Weight Normalization (`checkWeightNormalization` + `normalizeAllWeights`) | Tổng weight mỗi đỉnh = 1 (tolerance 0,001). Dùng lại logic module 81 (`normalizeWeightsMeasured`). | Số đỉnh lệch, đỉnh lệch nhiều nhất + sai số lớn nhất, `normalizeAllWeights` trả weights mới + `changedVertices` + sai số trước/sau + đo lại sau khi làm (về 0). Lệch > 5% số đỉnh = fail. |
| 6 | Weight Distribution (`checkWeightDistribution`) | Weight có tập trung 1 xương quá mức không; vùng chuyển tiếp có mượt không (gradient weight qua đỉnh kề). | meanGradient (chỉ trên cạnh topology thật từ `indices`; không có indices mới dùng kNN), smoothEdgeFraction, số đỉnh single-bone / dominated (> 0,95), heatmap từng đỉnh `{vertexIndex, dominantBone, weight, color}`. Gradient > 0,8 = fail. |
| 7 | Unused Vertex Groups (`findUnusedVertexGroups` / `removeUnusedVertexGroups`) | Group 0 đỉnh hoặc không map bone. | Số group thừa + danh sách (lý do `empty`/`no-bone`); hàm xóa trả số group trước/sau + danh sách đã xóa. |
| 8 | Missing Bone Groups (`findMissingBoneGroups` / `createMissingBoneGroups`) | Xương có trong skeleton nhưng không có vertex group. | Số xương thiếu + danh sách; hàm tạo trả số group trước/sau + danh sách đã tạo. Có xương thiếu = fail. |
| 9 | Duplicate Groups (`findDuplicateGroups` / `mergeDuplicateGroups`) | Group trùng tên (chuẩn hóa case/dấu `_.- `) / trùng nội dung (cùng tập đỉnh + weight). | Số cặp trùng, từng cặp + số đỉnh trùng; hàm gộp trả số group trước/sau + map đã gộp vào đâu. Có trùng = fail. |
| 10 | Incorrect Bone Mapping (`checkIncorrectBoneMapping` / `autoFixIncorrectMapping`) | Group map nhầm bone khác phía (vd tay trái → xương phải) / khác bộ phận — đo khoảng cách group–bone. | Danh sách map sai `{group, mappedBone, suggestedBone, reason: 'side-swap'|'far-from-bone', meanDistanceM, maxDistanceM}`; hàm sửa chuyển weight sang xương gợi ý (gần nhất / đổi phía) rồi đo lại (số map sai trước/sau). Có map sai = fail. |

## Kết luận cuối — `runLinkageVerdict(mesh, skeleton, weights, clip)`

Tiêu chí user ghi rõ: **"Mesh phải đi theo Skeleton đúng vị trí, không bị
tách rời hoặc biến dạng bất thường"**.

- Phát clip test (Walk/Idle, khung thuần) qua LBS phân cấp; mỗi frame đo độ
  lệch mesh so với skeleton = độ TĂNG THÊM (so với bind pose) của khoảng cách
  đỉnh → đoạn xương chiếm ưu thế của nó (mm).
- Trả `verdict: 'ĐẠT' | 'KHÔNG ĐẠT'`, `maxDeviationMm` + `worstFrame`,
  `frameResults` từng frame, `failingFrames`, `failingChecks` (mục nào trong
  10 mục làm hỏng kết luận), kèm toàn bộ bảng 10 mục + summary.
- ĐẠT khi và chỉ khi: không frame nào lệch quá ngưỡng (mặc định 50 mm) VÀ
  không mục nào trong 10 mục ở trạng thái fail (warn vẫn ĐẠT).

## Bằng chứng test — `node tests/test-98-linkage-check.mjs`

**32 passed, 0 failed (total 32).** `node --check` OK cho cả 2 file mới.
Hồi quy liên quan vẫn 100%: test-81-82 (21/0), test-90 (23/0), test-91
(13/0), test-95 (33/0). Không sửa file nào khác (chỉ tạo mới 3 file).

Số đo thật trên fixture tổng hợp (skeleton 10 xương, mesh 17 đỉnh, m):

- Deform: xoay `lowerArm_L` 90° → max displacement **> 300 mm** (pass);
  weights rỗng → **0 mm, fail**.
- Modifier: đúng skeleton + đứng đầu + bật → pass, toggle on **> 300 mm** /
  off **0 mm**; trỏ `OtherRig` → fail; không có modifier → fail, value 0.
- Mapping: rig tốt **10/10 group = 100%** pass; thêm group `cape` + xương
  `finger_L` thiếu group → bắt đúng cả hai.
- Influence: `lowerArm_L` đúng **3 đỉnh**; xương `finger_L` 0 đỉnh → fail;
  đỉnh xa [2,0, 1,45, 0] weight 1,0 → far, khoảng cách **> 0,35 m**.
- Normalization: 2 đỉnh lệch đếm đúng (tệ nhất sai số **0,3**); normalize
  xong lệch về **0**, `changedVertices = 1`.
- Distribution: dải mượt meanGradient **0,45** < dải gắt **0,625**; heatmap
  đủ 6 đỉnh, màu theo xương chiếm ưu thế.
- Unused: 2 group thừa (`cape`, `empty1`) → xóa **12 → 10** group.
- Missing: thiếu `finger_L` → tạo thêm **10 → 11** group.
- Duplicate: trùng tên `upperArm_L`/`upperarm_l` + trùng nội dung
  `capeA`/`capeB` → gộp **13 → 11** group.
- Incorrect mapping: tay trái gán `upperArm_R` → bắt đúng, gợi ý
  `upperArm_L` (side-swap, meanDistance **> 0,35 m**); sửa tự động → sai
  **1 → 0**.
- Verdict: rig tốt + clip Walk (3 frame) → **ĐẠT** (maxDeviation < 50 mm);
  rig map sai → **KHÔNG ĐẠT**, `failingChecks` chứa `incorrect-bone-mapping`;
  rig weights rỗng → **KHÔNG ĐẠT**, `failingChecks` chứa `mesh-deform`.
- `runAllLinkageChecks`: đủ 10 mục, callback tiến trình 10 lần, rig tốt
  **fail = 0**; `exportLinkageReport` trả text + JSON có đủ 10 mục + verdict.
- Không mutate input: weights/mesh giữ nguyên sau mọi hàm sửa.

## 3 lỗi đã sửa trong lúc làm test (ghi lại để integrator khỏi vấp lại)

1. **Mesh Deform warn sai:** lúc đầu tính mean/movedFraction trên TOÀN mesh —
   xoay khuỷu chỉ tay di chuyển nên tỉ lệ < 50% → warn oan. Đã sửa: chỉ tính
   trên đỉnh chịu ảnh hưởng của khớp test (weight > 0).
2. **Bone Influence far sai:** weight nhỏ (spine 0,2 ở tay) cũng bị tính là
   "xương xa" vì đoạn spine nghiêng theo con đầu tiên. Đã sửa: chỉ tính far
   khi weight ≥ 0,5 (mặc định, chỉnh được qua `opts.minWeightForFar`).
3. **Weight Distribution gradient sai:** kề kNN nối cả đỉnh xa nhau → cạnh
   dài cho |Δw| ~ 1, dải mượt đo ra gắt hơn dải gắt. Đã sửa: gradient chỉ đo
   trên cạnh topology thật từ `indices`; không có `indices` mới dùng kNN.

## Giới hạn còn lại

- LBS tuyến tính, chưa tính DQS / volume preservation / corrective shapes
  (module 29/83–86 lo phần đó).
- Khoảng cách đỉnh–xương đo tới ĐOẠN xương (head–tail); xương cong nhiều
  đoạn chỉ là xấp xỉ; đoạn spine lấy hướng theo con đầu tiên (module 89)
  nên có thể nghiêng — ngưỡng far 0,35 m + weight ≥ 0,5 đã tránh báo oan
  trong fixture, nhưng rig thật có xương dài/lệch hướng vẫn cần integrator
  kiểm bằng mắt.
- Gradient weight đo trên kề topology, không phải geodesic chính xác.
- Clip test là xoay khớp thuần (axis-angle); chưa đọc file BVH/FBX thật.
- Chưa kiểm trên trình duyệt thật / điện thoại thật — module thuần Node,
  UI nối sau; integrator cần kiểm mục 8.3 trên Rigapro.html sau khi nối.
- Module 96–97 (skinning) chỉ đọc `96-skin-bind.js` (`boneSegmentsOf`,
  `distToSegment`); không chờ, không chạm file của builder Skinning.
