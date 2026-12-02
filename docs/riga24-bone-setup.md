# Bone Setup Window — RIGA 2.4 (module 95, vượt 2.060 mục)

Cửa sổ riêng **"Bone Setup / Tạo & chỉnh xương"** — 12 bước logic thuần,
module `js/riga2/95-bone-setup.js`, test `tests/test-95-bone-setup.mjs`.
Không sửa `Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md` hay module
nào khác — integrator nối tab/nút sau theo mục "Nối UI" bên dưới.

## Quy ước dữ liệu

- Skeleton thuần `{bones:[...]}`, bone `{name, parent, pos:[x,y,z] (m,
  vị trí ĐẦU xương tuyệt đối), rollDeg (độ), lengthM (m), role,
  connected, deform?}` — đúng quy ước module 27.
- Hướng xương = head → con đầu tiên; không con thì cha → xương; không
  có cả hai thì `[0,1,0]` (module 27/89). Tail = head + dir × lengthM.
- Mọi hàm **không mutate input** (trả bản copy mới); sai thì trả
  `status:'fail'` + `errors[]` với lỗi rõ ràng (không throw ra ngoài
  trừ tham số sai kiểu ở hàm chọn/xem như `selectBone`).
- Mọi bước trả `{status:'pass'|'fail'|'skipped', skeleton, before,
  after, unit, details, errors}`.

## Cấu trúc cửa sổ — 12 bước làm gì + đo gì

| # | Bước | Hàm | Làm gì | Đo (before → after) |
|---|------|-----|--------|---------------------|
| 1 | Tạo Deform Bones | `createDeformBones(skel, controlNames, opts?)` | Tạo 1 xương deform cho mỗi control đã chọn: tên `${control}_DEF` (trùng thì `_DEF2`…), head/length/roll giống control, parent = parent control, role `deform` (module 27 `addDeformBone`) | số xương tạo ra + tên; `deformCount` trước/sau |
| 2 | Tạo Auxiliary Bones | `createAuxiliaryBones(skel, sourceName, pattern, opts?)` | Mẫu `twist` (chuỗi `count` xương xoắn dọc xương nguồn, dài = length/count, nối chuỗi), `helper` (1 xương `${src}_helper` ở giữa, dài = length/2), `end` (1 xương `${src}_end` ở tail nguồn, dài 0,05 m) | số xương tạo ra + tên theo mẫu |
| 3 | Đặt Bone Head | `setBoneHeadStep(skel, bone, newPos, opts?)` | Nhập tọa độ đầu xương (m); mặc định dịch cả cây con theo cùng delta (module 27 `setBoneHead`) | tọa độ head/tail trước/sau (m); length không đổi |
| 4 | Đặt Bone Tail | `setBoneTailStep(skel, bone, newTailPos)` | Nhập tọa độ đuôi xương (m); length mới = \|tail mới − head\|, con trực tiếp dịch theo delta tail (module 27 `setBoneTail`) | tọa độ tail trước/sau (m) + độ dài đổi theo (mm) |
| 5 | Điều chỉnh Bone Length | `adjustBoneLengthStep(skel, bone, {lengthMm? \| deltaMm?})` | Kéo dài theo hướng xương; cây con dịch theo (module 27 `setBoneLength`) | độ dài trước/sau (mm) |
| 6 | Điều chỉnh Bone Roll | `adjustBoneRollStep(skel, bone, {rollDeg? \| deltaDeg?})` | Đặt roll tuyệt đối hoặc cộng/trừ; wrap về (−180,180] (module 27 `setBoneRoll`) | roll trước/sau (độ) |
| 7 | Đặt Parent | `setBoneParentStep(skel, bone, newParent \| null)` | Chọn cha từ danh sách (null = về root); kiểm tra: xương tồn tại, cha tồn tại, cha ≠ chính nó, **không tạo vòng lặp** — vòng thì fail + trả rõ chuỗi vòng (vd `spine -> hand_L -> … -> spine`) | hierarchy sau khi đặt: `parentMap` + cây lồng nhau (`skeletonToTree` module 27) |
| 8 | Đặt Connected | `setBoneConnectedStep(skel, bone, connected)` | Toggle nối/không nối con với cha. `true`: dịch head con về đúng tail cha (module 27 `connectBone`). `false`: chỉ gỡ cờ, giữ nguyên vị trí | khoảng cách head con − tail cha (mm): **= 0 khi connected** |
| 9 | Đặt Deform | `setBoneDeformStep(skel, bone, deform, {weights?})` | Bật/tắt deform: đặt cờ `deform` + đồng bộ role (`deform`/`bone`) | số xương deform hiện tại + danh sách; cảnh báo xương deform không có weight |
| 10 | Kiểm tra hướng xương | `checkBoneDirections(skel, {expectedDirs?, toleranceDeg?=1, fix?})` | Đo góc lệch (độ) giữa hướng hiện tại và hướng chuẩn từng xương; liệt kê xương lệch + `fixTarget` (vị trí khớp con). `fix=true` đặt lại `aimDir` về hướng chuẩn → đo lại | góc lệch lớn nhất + danh sách lệch; sau sửa về **0°** |
| 11 | Kiểm tra đối xứng | `checkMirrorSymmetry(skel, {toleranceMm?=1, toleranceDeg?=1, plane?='YZ', fix?, fixSource?='L'})` | Dùng module 88 `detectMirrorPairs`: từng cặp L/R đo sai số vị trí (mm), dài (mm), roll (độ); xương lẻ ghi rõ `unpaired`, không tính lỗi. `fix=true` mirror phía nguồn sang phía kia → đo lại | sai số lớn nhất từng loại; cặp lệch + gợi ý mirror sửa (`fixHint`) |
| 12 | Kiểm tra toàn bộ Hierarchy | `checkHierarchy(skel, {fix?, defaultLengthM?=0.1})` + `fixHierarchy(skel, opts?)` | Kiểm 1 bấm toàn cây, trả bảng lỗi `{bone, type, severity, message}` đủ **5 loại**: `cycle` (vòng lặp parent, error), `orphan` (không tới được root chính, warn), `duplicate` (trùng tên, error), `zeroLength` (length ≤ 0, error), `missingParent` (parent thiếu, error). `fix=true` sửa tự động những gì sửa được (xem dưới) rồi đo lại | số lỗi error/warn + bảng trước/sau |

### Sửa tự động bước 12 (`fixHierarchy`, theo thứ tự)

1. `duplicate`: giữ lần đầu, đổi tên các lần sau `name_2`, `name_3`…
   (parent trỏ tên cũ vẫn trỏ lần đầu — đúng).
2. `cycle`: cắt vòng bằng cách đặt parent của xương bắt đầu chuỗi vòng
   về root chính (hoặc `null` nếu chưa có root).
3. `missingParent`: gán parent về root chính (hoặc `null`).
4. `orphan`: root phụ (parent=null, không phải root chính) gán parent về
   root chính.
5. `zeroLength`: đặt `lengthM = defaultLengthM` (mặc định 0,1 m).

### Chọn xương + chạy hết 12 bước

- `selectBone(skel, nameOrId)` → `{found, bone, reason}` (tìm theo
  `name` trước, rồi `id`).
- `listBones(skel, {role?, side?, parent?, deform?})` — lọc danh sách
  cho UI chọn xương; `boneTree(skel)` — cây lồng nhau (module 27
  `skeletonToTree`) để vẽ cây xương.
- `runAllBoneSetupSteps(skel, opts)` — chạy tuần tự 12 bước, mỗi bước
  trả `progressPct = round(i/12*100)` (8, 17, 25, 33, 42, 50, 58, 67,
  75, 83, 92, 100). **Dừng ở bước `fail` đầu tiên**, trả rõ
  `stoppedAtStep = {step, id, name, errors}`. Bước thiếu tham số đầu
  vào → `skipped` (không dừng). `opts` theo từng bước: `deform:
  {controlNames}`, `aux: {source, pattern, count?}`, `head: {bone,
  pos, moveSubtree?}`, `tail: {bone, pos}`, `length: {bone,
  lengthMm?|deltaMm?}`, `roll: {bone, rollDeg?|deltaDeg?}`, `parent:
  {bone, parent}`, `connected: {bone, connected}`, `deformToggle:
  {bone, deform, weights?}`, `directions: {expectedDirs?,
  toleranceDeg?, fix?}`, `symmetry: {toleranceMm?, toleranceDeg?,
  plane?, fix?, fixSource?}`, `hierarchy: {fix?, defaultLengthM?}`.
  Bước 10/11/12 là kiểm tra: có lỗi và `fix=false` → `fail` (dừng
  luôn); `fix=true` → sửa rồi đo lại.

## Số đo test (thật, `node tests/test-95-bone-setup.mjs`)

**33 passed, 0 failed (total 33).** Fixture sạch: 11 xương đối xứng
L/R (hips/spine/tay/chân/tail), tay nối đúng tail nhau.

- Bước 1: tạo 2 deform `spine_DEF`, `tail_DEF` (deform 8 → 10); chạy
  2 lần dedupe thành `spine_DEF2`; rỗng → skipped; tên sai → fail.
- Bước 2: twist 2 xương (`twist_1` head = head nguồn, `twist_2` head
  = giữa xương, dài 0,14 m = 0,28/2); helper ở giữa xương, dài 0,14 m;
  end head = tail nguồn `[-0.48, 1.4, 0]`; pattern lạ/count 0 → fail rõ.
- Bước 3: head `[-0.2,1.4,0]` → `[-0.25,1.45,0.05]`, con dịch theo
  cùng delta, length giữ 280 mm.
- Bước 4: tail `[-0.48,1.4,0]` → `[-0.6,1.4,0]`, length 280 → **400 mm**
  (+120 mm), head không đổi; tail trùng head → fail.
- Bước 5: length 280 → 350 mm (delta +70); delta −80 → 200 mm.
- Bước 6: roll 10 → 45°; delta +200° → wrap **−150°**.
- Bước 7: đặt parent `tail → spine` pass + trả hierarchy; đặt
  `spine → hand_L` (hậu duệ) **fail đúng** với chuỗi vòng lặp; tự làm
  cha / cha không tồn tại → fail.
- Bước 8: gap trước nối **60 mm** → sau nối **0 mm** đúng; disconnect
  giữ gap 0; nối xương không parent → fail.
- Bước 9: toggle deform 8 → 9 → 8 đúng số lượng + đồng bộ role;
  **không weights → `weightStatus:'unknown'`** + cảnh báo rõ (không
  bịa); có weights `{upperArm_L:1.5, lowerArm_L:2.0}` → cảnh báo đúng
  7 xương deform không weight (gồm `spine`, `hand_L`).
- Bước 10: skeleton sạch lệch lớn nhất **0°**; `aimDir` sai → đo đúng
  **90°**, `fixTarget` = head khớp con `[-0.48,1.4,0]`; fix → **0°**,
  con không bị dịch; `expectedDirs` sai cũng đo đúng 90°.
- Bước 11: skeleton đối xứng sai số **0 mm / 0°**; lệch cố tình
  (R dịch +50 mm, dài +20 mm, roll +10°) → đo đúng **50 mm / 20 mm /
  10°** + gợi ý mirror; fix → **0**, R về đúng gương của L.
- Bước 12: skeleton cố tình làm lỗi bắt đủ **5 loại**
  (`cycle`, `orphan`, `duplicate`, `zeroLength`, `missingParent`);
  fix → **pass 0 lỗi**, 9 xương còn đủ, trùng tên thành `a_2`,
  length 0 → 0,1 m, parent thiếu + root phụ về `root`, vòng lặp bị cắt.
- `runAll`: skeleton sạch + đủ opts → **pass 12/12, progress 100**,
  tích lũy đúng (có `spine_DEF`, `tail_end`, tail 320 mm, roll 15°);
  không opts → 9 skipped + 3 pass; skeleton lệch đối xứng → dừng ở
  **bước 11**; vòng lặp parent → dừng ở **bước 7**; `fix=true` ở
  10–12 → vượt qua skeleton lỗi.
- Không mutate: chạy hết các bước + runAll, input giữ nguyên từng byte.

Hồi quy: `tests/run-tests.mjs` giữ **97 passed, 0 failed**;
`verify-final` **23/0**; test 87/88-89/90/91 đều 0 fail. `node
--check` qua cho cả 2 file mới.

## Nối UI (cho integrator)

- Tab "Bone Setup" trong Rigapro.html: 12 panel theo `BONE_SETUP_STEPS`
  (`id, key, name, measure` đã export sẵn); mỗi panel gọi 1 hàm bước
  trên rồi hiển thị `before/after + unit + details`.
- Nút "Chạy hết 12 bước": gọi `runAllBoneSetupSteps(skeleton, opts)`
  với `opts` gom từ các panel; hiển thị `progressPct` từng bước
  (8→100%) + dừng ở `stoppedAtStep` khi fail.
- Chọn xương: dropdown/cây từ `listBones` / `boneTree`; chi tiết
  xương đã chọn từ `selectBone`.
- Bước 9 cần dữ liệu weight thật để kiểm: truyền
  `opts.weights = {bone: tổngWeight}` hoặc per-vertex
  `{vertexIndex: {bone: weight}}` (xem `sumWeightsPerBone`); không
  truyền thì UI phải hiện cảnh báo "chưa kiểm được weight" như
  `details.warnings` trả về — không hiện "0 xương thiếu weight".

## Giới hạn còn lại (nói trước)

- Bước 9: không có `weights` thì trạng thái weight là `unknown` — cửa
  sổ không tự biết xương deform nào thiếu weight khi chưa nạp weight.
- Bước 10: "hướng chuẩn" mặc định = head → con đầu tiên; xương chưa
  aim (không có `aimDir`) và không có con thì hướng chuẩn mặc định
  `[0,1,0]` nên lệch luôn 0 — chỉ đo được lệch thật khi xương đã aim
  hoặc caller truyền `expectedDirs` (vd hướng rest-pose mẫu).
- Bước 10 fix chỉ đặt lại `aimDir` về hướng chuẩn, **không xoay/dịch
  cây con** — cố tình, vì `aimBone` (module 89) xoay cả cây con quanh
  head nên con dịch khỏi target, đo lại sẽ lệch tiếp.
- Bước 11: roll đối xứng tính theo module 88 `mirrorEulerDeg` — tức
  cặp đối xứng có `rollDeg` **bằng nhau** theo quy ước này; skeleton
  do 88 `mirrorSkeleton` tạo ra sẽ đo được 0 lệch ở bước này. Fix
  mirror chỉ sửa bản thân xương trong cặp (pos/length/roll), không
  dịch cây con theo (giống module 88).
- Bước 12: `orphan` = xương không tới được từ root chính (root đầu
  tiên có parent=null); skeleton nhiều root hợp lệ theo module 27 vẫn
  bị tính là mồ côi ở bước này — fix sẽ gán root phụ về root chính.
- Chưa kiểm trên trình duyệt thật / điện thoại (logic thuần Node-only);
  chưa nối UI (integrator làm sau theo mục trên).
