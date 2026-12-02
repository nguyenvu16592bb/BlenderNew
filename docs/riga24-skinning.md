# Skinning Nâng Cấp — RIGA 2.4 (module 96–97, vượt 2.060 mục)

Pha mở rộng **"Skinning – Gắn Mesh với Skeleton nhiều nhất có thể"** theo
yêu cầu user. Hai module logic thuần mới + 2 file test; **không sửa**
`Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md` hay module nào khác —
integrator nối tab/nút sau theo mục "Nối UI" bên dưới.

- `js/riga2/96-skin-bind.js` — 6 cách gắn + quản lý bind + chất lượng sau
  gắn + gắn từng phần + hiển thị (hàm thuần).
- `js/riga2/97-skin-transfer.js` — chuyển skinning mesh→mesh, copy giữa
  2 rig, lưu/tải file JSON, gắn skinning đã lưu vào rig mới.
- Test: `tests/test-96-skin-bind.mjs` (**22 passed, 0 failed**),
  `tests/test-97-skin-transfer.mjs` (**13 passed, 0 failed**).
- Hồi quy liên quan vẫn 100% PASS: 28–29 (42/0), 80 (13/0), 81–82 (21/0),
  83–84 (18/0), 85–86 (17/0), 95 (33/0). Không sửa module nào nên không
  có gì tụt.

## Quy ước dữ liệu

- Mesh thuần `{positions: [[x,y,z],...] (m), indices: [i0,i1,i2,...]?,
  name?}`; skeleton thuần `{bones:[{name, parent, pos (m, vị trí ĐẦU
  xương tuyệt đối), lengthM (m), rollDeg?, role?, deform?}]}` — module 27.
- Weights `{vertexIndex: {boneName: w}}` — w 0..1, tổng mỗi đỉnh ≈ 1
  (đúng định dạng module 28).
- Hướng xương = head → con đầu tiên; không con thì cha → xương; không có
  cả hai thì `[0,1,0]`; tail = head + dir × lengthM (module 89).
- Mọi hàm **không mutate input** (trả bản copy mới); tham số sai kiểu thì
  throw lỗi rõ ràng.
- Mặc định chỉ dùng **xương deform** để gắn (nếu skeleton có xương
  deform); không có xương deform nào thì dùng tất cả xương
  (`opts.onlyDeform: false` để ép dùng tất cả).

## Fixture đo (cả 2 file test dùng chung một fixture tổng hợp)

Người tổng hợp **57 đỉnh, skeleton 16 xương** (hips, spine, neck, head,
tay/chân L/R, bàn tay/bàn chân — tất cả đều là deform): đầu 9 đỉnh
(vòng r=0,09 m ở y=1,62/1,68 + đỉnh top), cổ 1, thân 15, tay 6+6,
chân 10+10. Số đo dưới đây đo trên fixture này bằng Node trên VM
(`~/workspace/.shot-riga24-skinning/measure.mjs`); thời gian là trung
bình 5 lần chạy — máy khác sẽ khác số, thứ hạng các cách thì giữ nguyên.

## 1. Sáu cách gắn (module 96)

Mọi cách trả `{weights, boundVertices, unboundVertices, timeMs, method,
vertexCount, perBone}` (+ chi tiết riêng).

| # | Cách | Hàm | Làm gì | Đo trên fixture 57 đỉnh |
|---|------|-----|--------|--------------------------|
| 1 | Xương gần nhất | `bindClosestBone(mesh, skel, opts?)` | Mỗi đỉnh gắn 100% vào xương có đoạn thẳng gần đỉnh nhất. Nhanh nhất, biên cứng. | **57/57 đỉnh**, 1 influence/đỉnh, **~3,2 ms** |
| 2 | Khoảng cách có trọng số | `bindDistanceWeighted(mesh, skel, {k?=4, power?=2, eps?=0,01, maxInfluences?=4, minWeight?=0,01})` | Weight ∝ 1/(d+eps)^power trên k xương gần nhất, chuẩn hóa về 1. | **57/57 đỉnh**, trung bình **2,23 influence/đỉnh**, **~2,3 ms** |
| 3 | Lan truyền nhiệt | `bindHeatDiffusion(mesh, skel, {iterations?=20, diffusion?=0,5, maxInfluences?=4})` | Gieo weight 1,0 tại đỉnh gần nhất mỗi xương rồi lan qua đồ thị kề (từ indices, hoặc kNN khi không có indices) N vòng; đo thời gian + độ mượt. | **57/57 đỉnh**, độ chênh weight đỉnh kề **0,937 → 0,228 (cải thiện 75,7%)**, **~32,3 ms** (chậm nhất, vẫn < 1 khung hình) |
| 4 | Vùng cơ thể | `bindBodyPartZones(mesh, skel, opts?)` | Đỉnh thuộc vùng nào chỉ gắn xương vùng đó (distance-weighted trong vùng). Vùng suy từ tên xương + mốc neck/hips/shoulder. | **57/57 đỉnh** — đầu 10/10, thân 15/15, tay L/R 6/6, chân L/R 10/10; đỉnh đầu chỉ gắn `head`/`neck`; **~3,0 ms** |
| 5 | Thủ công | `bindManual(mesh, skel, vertexIndices, boneNames, {weights?, existingWeights?})` | Gắn đỉnh đã chọn vào xương đã chọn; weight chia đều hoặc theo `opts.weights`. | 3 đỉnh chọn → gắn đúng 3 đỉnh, đúng xương, đúng weight (vd 0,7/0,3); xương không có / đỉnh ngoài mesh thì throw rõ |
| 6 | Nhiều mesh cùng lúc | `bindBatch(meshes, skel, {method?='distance'})` | Gắn nhiều mesh bằng cùng 1 cách, trả tổng hợp + kết quả từng mesh. | 2 mesh: **114/114 đỉnh**, **~4,6 ms** |

Dispatcher: `bind(mesh, skel, method, opts?)` — 4 cách tự động
(`closest`/`distance`/`heat`/`zones`; `manual`/`batch` gọi riêng).
Danh mục: `BIND_METHODS` (6 cách), `BODY_ZONES`
(`head, torso, arm_L, arm_R, leg_L, leg_R`), `zoneOfBone(boneName)`,
`zoneLandmarks(skeleton)` (mốc neckY/hipY/vai), `zoneOfVertex(pos,
landmarks)`, `boneSegmentsOf(skeleton)` (head/tail từng xương),
`buildAdjacency(mesh)` (kề từ indices hoặc kNN),
`meanNeighborWeightDelta(weights, adjacency)` (độ mượt).

**So sánh 6 cách trên cùng mesh:** cả 4 cách tự động đều gắn đủ 57/57
đỉnh; khác nhau ở độ mượt và số influence — closest cứng nhưng nhanh
nhất, heat mượt nhất (chênh đỉnh kề 0,228 so với 0,937 của closest),
distance cân bằng (2,23 influence/đỉnh).

## 2. Quản lý bind (module 96)

| Hàm | Làm gì | Đo |
|-----|--------|-----|
| `unbind(mesh, weights)` | Gỡ mesh khỏi skeleton, **giữ nguyên tư thế**: trả weights rỗng + pose trước/sau. | `poseDeviationMm = 0`, `poseKept = true`, gỡ 57/57 đỉnh |
| `rebind(mesh, skel, oldWeights, {method?})` | Gắn lại sau khi sửa xương/mesh; đếm đỉnh đổi weight + sai số weight. | Gắn lại cùng cách `closest` → **0 đỉnh đổi**; đổi sang `distance` → 33 đỉnh đổi, `maxWeightDiff` đo được |
| `captureBindPose(mesh, skel, opts?)` | Chụp/lưu tư thế bind thành **object JSON thuần** (`format: 'riga-bind-pose'`, version 1): vị trí đỉnh + head/tail từng xương. | 57 đỉnh + 16 xương, `JSON.stringify` được |
| `restoreBindPose(bindPose, currentMesh, currentSkel)` | Khôi phục bind pose 1 bấm: trả mesh/skeleton về đúng vị trí đã lưu + đo lệch sau khôi phục. | **`maxVertexDeviationMm = 0`, `maxBoneDeviationMm = 0`**; `maxBoneDeviationBeforeMm` ghi riêng độ lệch trước khi khôi phục (vd head dịch 50 mm → ghi 50) |
| `changeBindPose(oldBindPose, newMesh, newSkel, opts?)` | Đổi bind pose khi đổi rig: chụp pose mới + báo xương đổi/thêm/bớt. | Dịch head 50 mm → `changedBones = [{bone: 'head', headShiftMm: 50, …}]`, thêm xương `tail` → `addedBones: ['tail']` |

## 3. Chất lượng sau gắn (module 96)

| Hàm | Làm gì | Đo trên fixture |
|-----|--------|-----------------|
| `deformTest90(mesh, skel, weights, {testBone?, axis?='z', angleDeg?=90, stretchThresholdMm?=5})` | Xoay khớp test 90° (LBS: chỉ xương test xoay quanh head nó, xương khác đứng yên); đo đỉnh dịch chuyển + **stretch** = lệch so với xoay cứng của xương chủ đạo. | Closest: xương test `head`, `maxDisplacementMm = 268,7`, **`maxStretchMm = 0`, 0 đỉnh stretch** (mỗi đỉnh 1 xương nên không lệch cứng) |
| `auditBind(mesh, skel, weights, {maxDistanceM?=0,15, maxInfluences?=4, tolerance?=0,01})` | Kiểm mesh sau bind: đỉnh không gắn, đỉnh gắn xương quá xa, quá influence, tổng weight lệch 1, xương deform (có con) không có đỉnh, + `deformTest90`. | Rig tốt (closest): **0 vấn đề, `issueCount = 0`**; weights rỗng: `unboundCount = 57`; gỡ weight tay L: có đỉnh unbound + `bonesWithoutWeights` gồm `upperArm_L`/`lowerArm_L`. Xương lá (hand/foot) không đỉnh là bình thường — ghi riêng `leafBonesWithoutWeights`, không tính lỗi. |
| `bindQualityByRegion(mesh, skel, weights, opts?)` | Bảng điểm từng vùng 0–100 + lý do: trừ 100×tỉ lệ đỉnh không gắn, 50×tỉ lệ đỉnh gắn xa, 50×tỉ lệ đỉnh stretch, 20 nếu weight không mượt (chênh đỉnh kề > 0,5). | Rig tốt (closest): **tổng 80, 6 vùng đều 80** (chỉ trừ 20 do weight cứng không mượt). Rig chưa gắn: **tổng 0, mọi vùng 0**. Vùng không có đỉnh → `score: null` + lý do rõ. |
| `rebindErrorRegion(mesh, skel, weights, region, opts?)` | Chỉ bind lại đỉnh lỗi trong 1 vùng (không gắn / gắn xa / stretch), đo lại điểm vùng. | Gỡ weight 10 đỉnh chân L → điểm `leg_L` **0 → 80 sau khi bind lại, `fixedCount = 10`, `improved = true`, ~7,2 ms**. Vùng không có lỗi → `fixedCount = 0`, `improved = false`. |

**Đọc điểm thật, không giấu:** điểm của weight trộn (distance/heat)
thấp hơn closest trên fixture này — **tổng 66** so với 80 của closest —
vì bài kiểm stretch so với xoay **cứng**: đỉnh trộn 2 xương bao giờ cũng
lệch khỏi xoay cứng khi xoay 90° (vd vùng đầu của heat chỉ 50 điểm do
stretch), trong khi closest không trộn nên stretch = 0. Đây là tính chất
của thước đo (nghiêm với trộn), không phải kết luận "trộn là xấu":
trộn mượt hơn (heat 0,228 so với closest 0,937) nhưng mất điểm stretch.
Ngưỡng stretch mặc định 5 mm là ngưỡng nghiêm; integrator có thể nới
`stretchThresholdMm` khi chấm rig mềm.

## 4. Chuyển skinning (module 97)

| Hàm | Làm gì | Đo trên fixture |
|-----|--------|-----------------|
| `transferSkinning(srcMesh, srcWeights, dstMesh, {neighbors?=1, power?=2, maxDistanceM?=0,05, maxInfluences?=4})` | Chuyển skinning mesh→mesh theo vị trí gần nhất (k=1 copy y nguyên; k>1 trộn theo nghịch đảo khoảng cách). Sai số = chênh lệch so với weight của đỉnh nguồn gần nhất. | Mesh lệch 1 mm, k=1: **transfer 57/57, `meanAbsError = 0`, `maxAbsError = 0`** (~8,5 ms). k=3: **57/57, mean 0,000335, max 0,002334**. Mesh dịch xa 2 m (ngưỡng 0,05 m): **0/57 khớp, `unmatchedCount = 57`**; nới ngưỡng 2,5 m thì khớp lại 57/57. |
| `transferSkinningByBone(srcMesh, srcWeights, dstMesh, skeleton, opts?)` | Transfer có lọc xương: chỉ giữ weight của xương có trong skeleton đích, đo lượng weight mất. | Rig đích thiếu `hand_L`: **`droppedBones: ['hand_L']`, `meanLoss = 0,001754`, `maxLoss = 0,1`**; đủ xương thì mất mát 0. |
| `copySkinningBetweenRigs(srcWeights, srcSkel, dstSkel, {boneMap?, maxInfluences?})` | Copy skinning giữa 2 rig cùng tỉ lệ (trùng tên hoặc theo `boneMap`); xương đích thiếu thì weight đó mất — đo `meanLoss`/`maxLoss`/`lossRatio`. | 2 rig giống nhau: **mất mát 0, weight khớp 100%**. Rig thiếu `hand_L`/`hand_R`: `missingBones` đúng 2 tên, `meanLoss > 0`, `lossRatio` trong (0,1). `boneMap: {hand_L: lowerArm_L, …}` → **mất mát về 0**. |
| `saveSkinning(mesh, skel, weights, {includePositions?=true, meta?})` + `loadSkinning(saved)` + `serializeSkinning`/`parseSkinning` + `validateSavedSkinning` | Lưu/tải skinning thành file JSON thuần (`format: 'riga-skinning'`, version 1): `meshName`, `skeletonName`, `vertexCount`, `boneNames`, `weights`, `positions?` (để đối chiếu), `meta`. Validate chặt từng trường; sai thì throw lỗi rõ. | File fixture **3.725 byte JSON**; `skinningRoundTrip(saved).ok = true`, **`equal = true`, `diffs = []` (khớp 100%)**. Sai format/version/weight/vị trí → validate `ok: false` + lỗi ghi rõ trường. |
| `applySavedSkinning(saved, mesh, skeleton, {maxPositionShiftM?=0,05})` | Gắn skinning đã lưu vào rig mới: load + validate, lọc xương theo skeleton mới, chuẩn hóa lại; đỉnh nào lệch vị trí hơn ngưỡng so với vị trí đã lưu thì ghi vào `shiftedVertices` (cảnh báo, vẫn gắn). | Rig giống nhau: **57/57 đỉnh, `meanLoss = 0`, `missingBones: []`**. Rig thiếu `hand_L`: `missingBones: ['hand_L']`, `meanLoss = 0,001754`, `maxLoss = 0,1`. Mesh dịch 1 đỉnh 100 mm: **`shiftedCount = 1`, `shiftMm = 100`**. Mesh khác số đỉnh → throw rõ. |
| `compareWeights(a, b, {threshold?=0,001})` | So 2 bộ weight: mean/max abs diff + số đỉnh khác nhau. | Giống nhau: **0/0/0**; distance vs closest: **mean 0,382, max 1,305, 33/57 đỉnh khác**. |

## 5. Gắn từng phần (module 96)

8 bộ phận (`BIND_PARTS`): `head, torso, arm_L, arm_R, leg_L, leg_R,
hair, cloth`. `partBonesOf(skel, part)` trả xương của bộ phận theo mẫu
tên; `bindPart(mesh, skel, part, opts?)` gắn riêng 1 bộ phận bằng
distance-weighted trên xương của bộ phận đó; `bindParts(mesh, skel,
parts?, {partVerticesByPart?})` gắn lần lượt nhiều bộ phận, trả thời
gian từng phần; `setPartEnabled(allPartWeights, part, enabled)` bật/tắt
1 bộ phận (tắt → bỏ weight của phần đó, chuẩn hóa lại đỉnh còn lại về 1).

| Bộ phận | Đỉnh | Thời gian gắn (fixture) | Ghi chú |
|---------|------|------------------------|---------|
| head | 10/10 | ~2,5 ms | xương `head, neck` |
| torso | 15/15 | ~1,8 ms | xương `hips, spine` |
| arm_L | 6/6 | ~1,6 ms | |
| arm_R | 6/6 | ~1,5 ms | |
| leg_L | 10/10 | ~1,6 ms | |
| leg_R | 10/10 | ~1,3 ms | |
| hair | 4/4 | ~2,3 ms | cần `partVertices`; không có xương riêng → **fallback về xương đầu** (`fallbackUsed: 'head'`) |
| cloth | 6/6 | ~1,1 ms | cần `partVertices`; không có xương riêng → **fallback về xương thân** (`fallbackUsed: 'torso'`) |
| **Tổng 8 phần** | **57 đỉnh** | **~14,5 ms** | |

Tắt `arm_L` → weight tay L biến mất khỏi bộ weight gộp; bật lại →
có lại. `bindPart('hair')` không truyền `partVertices` thì throw rõ
(vì tóc/áo không xác định được từ vị trí).

## 6. Hiển thị — hàm thuần, integrator nối viewport sau (module 96)

| Hàm | Trả về (để UI vẽ) | Đo trên fixture |
|-----|-------------------|-----------------|
| `boneInfluenceHeatmap(mesh, weights, boneName, opts?)` | Màu từng đỉnh theo weight trên xương chọn (xanh → vàng → đỏ, `weightToColor(w)`), + min/max/mean weight, số đỉnh bị ảnh hưởng. | Xương `head`: đỉnh weight 1 → `[255,0,0]`, weight 0 → `[0,80,255]`; `colors.length = 57`. |
| `compareBindPoseVsCurrent(bindPose, currentPositions, {thresholdMm?=0,001})` | Độ lệch từng đỉnh (mm) + max/mean + số đỉnh đổi vị trí. | Dịch 1 đỉnh 10 mm → **`maxMm = 10`, `changedVertices = 1`, `unchangedVertices = 56`**. |
| `bindWarnings(mesh, skel, weights, opts?)` | Danh sách `{level: 'error'|'warn'|'info', code, message, vertices?/bones?}`. | Mesh chưa gắn → 1 cảnh báo `NOT_BOUND` (error, 57 đỉnh). Rig tốt → 1 dòng `BIND_OK` (info). Gỡ weight chân L → `UNBOUND_VERTICES` (error) + `BONE_WITHOUT_WEIGHTS` (error). |
| `isMeshBound(mesh, weights)` | `{bound, boundVertices, unboundVertices}` — kiểm nhanh mesh đã gắn chưa. | `{}` → `bound: false`; đủ weight → `bound: true`. |

## Nối UI (cho integrator — chưa nối trong pha này)

- Tab "RIGA 2.3" thêm nhóm "Skinning nâng cấp": 6 nút bind (mỗi nút gọi
  1 hàm mục 1, hiện `boundVertices/unboundVertices/timeMs` + `perBone`),
  nút Unbind / Rebind / Chụp bind pose / Khôi phục bind pose / Đổi bind
  pose (mục 2), bảng audit + bảng điểm vùng + nút "Bind lại vùng lỗi"
  (mục 3), 8 nút gắn từng phần có toggle bật/tắt + thời gian từng phần
  (mục 5), panel transfer (chọn mesh nguồn/đích, k, ngưỡng) + lưu/tải
  file `.json` + gắn vào rig mới (mục 4), viewport heatmap (tô màu
  `colors[]` lên mesh) + so sánh bind pose vs hiện tại + danh sách cảnh
  báo (mục 6).
- Mọi hàm đều thuần + không mutate input nên UI chỉ cần truyền
  `mesh`/`skeleton`/`weights` hiện tại vào và hiển thị kết quả trả về;
  không cần thay đổi gì trong 2 module này để nối.
- Dùng lại: module 27 (`normalizeSkeleton`), module 89
  (`boneDirectionOf`, `boneTailOf`, `rotateVecByAxisAngle`), module 28
  (`cloneWeightData` — cùng định dạng weights).

## Giới hạn còn lại (nói trước)

- **Heat diffusion là mô phỏng** lan weight trên đồ thị kề (adjacency
  từ indices, hoặc kNN khi không có indices) — không phải giải PDE
  nhiệt thật trên bề mặt; độ mượt đo bằng chênh weight đỉnh kề.
- **Bind pose chỉ lưu vị trí đỉnh + đầu/tail xương** (JSON thuần);
  không lưu ma trận/quaternion — khôi phục = gán lại đúng vị trí đã lưu.
- **Kiểm biến dạng xoay 90° là LBS đơn giản** (xoay quanh head xương,
  trục Z mặc định): đo lệch so với xoay cứng của xương chủ đạo — không
  phải mô phỏng cơ/khớp thật. Ngưỡng stretch 5 mm là ngưỡng nghiêm;
  weight trộn bao giờ cũng mất điểm stretch (xem mục 3).
- **Vùng cơ thể suy từ tên xương + vị trí tương đối** (mốc neck/hips/
  shoulder từ skeleton): mesh không có tên xương chuẩn thì vùng rơi về
  `torso` theo vị trí; tóc/áo không xác định được từ vị trí nên cần
  `partVertices`, và không có xương riêng nên fallback về xương đầu/thân.
- **Transfer theo vị trí gần nhất**: mesh đích khác dạng quá nhiều so
  với nguồn thì đỉnh không khớp (`unmatched`) sẽ không có weight; copy
  giữa 2 rig chỉ copy xương trùng tên (hoặc `boneMap`) — xương thiếu thì
  weight mất, không tự suy xương thay thế.
- **Lưu file chỉ lưu weights + (tùy chọn) positions**: không lưu mesh
  geometry đầy đủ (indices/normals/texture).
- Chưa kiểm trên trình duyệt thật / điện thoại thật — toàn bộ số đo trên
  là Node trên VM với fixture tổng hợp 57 đỉnh; mesh thật (50k đỉnh)
  sẽ chậm hơn theo O(đỉnh × xương) với closest/distance/zones và
  O(đỉnh × vòng lặp) với heat (heat 57 đỉnh đã ~32 ms; mesh lớn nên
  giảm `iterations` hoặc chỉ chạy heat trên vùng cần mượt).
