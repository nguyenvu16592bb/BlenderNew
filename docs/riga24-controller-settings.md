# RIGA 2.4 — Controller Settings / Cài đặt Controller (module 100)

Cửa sổ riêng ngoài 2.060 mục FEATURE_MAP (FEATURE_MAP giữ nguyên tổng —
cửa sổ này ghi riêng ở đây; integrator khác nối UI vào tab RIGA 2.3 sau).
Ngày: 2026-12-02. Chỉ tạo file mới, không sửa module cũ / Rigapro.html /
FEATURE_MAP / README_RIGA2.md. Không đẩy GitHub.

## File đã viết

| File | Dòng | Vai trò |
|---|---|---|
| `js/riga2/100-controller-settings.js` | ~1.380 | Logic thuần 12 mục + preset + save/load + reset |
| `tests/test-100-controller-settings.mjs` | ~616 | Test module 100 (32 check) |
| `docs/riga24-controller-settings.md` | — | File này |

Quy ước chung (như module 87/88/98): hàm thuần, KHÔNG `three`, KHÔNG DOM,
KHÔNG fetch/localStorage; không mutate input (trả state/controller copy mới);
đơn vị mét, độ, mm; sai thì throw Error rõ ràng (hàm tổng hợp trả
`{ok, reason/error}`). Dùng lại module 88 (mirror) và module 32
(`fingerCurl` — gập ngón quanh trục Z, 0..90°).

## Mô hình dữ liệu

Controller là object thuần:

```js
{
  id, name, bone?, role: 'control'|'mechanism'|'master'|'deform'|'helper',
  side: 'L'|'R'|'C',
  position: [x,y,z], rotationDeg: [rx,ry,rz], scale: [sx,sy,sz],
  space: 'world'|'local', parentId: null|id, spaceMemory: null|{...},
  selectable: true, visible: true,
  locked: { position: [bool,bool,bool], rotation: [bool,bool,bool], scale: [bool,bool,bool] },
  customAttributes: { handOpen: { name, type: 'number', value, min, max, default } },
  shape?, color?
}
```

State là object thuần: `{name, version:1, controllers[], groups[], layers[],
selection[], defaults}` — `defaults` là snapshot lúc
`createControllerState` (hoặc lúc `deserialize`) để `resetToDefaults()`
khôi phục đúng trạng thái ban đầu. Euler XYZ (độ), ma trận
R = Rx·Ry·Rz — cùng quy ước module 02/88.

`WINDOW_SPEC_100` (`id: 'controller-settings'`, tab `RIGA 2.3`) +
`CONTROLLER_SETTINGS_ITEMS` (12 mục) mô tả cấu trúc cửa sổ để integrator
vẽ tab/panel.

## Cấu trúc cửa sổ — 12 mục làm gì

| # | Mục | Làm gì (logic) |
|---|---|---|
| 1 | Selectable State | `setSelectable` / `toggleSelectable` / `setSelectableAll` bật-tắt chọn được từng controller hoặc tất cả. `isSelectable` = false khi `selectable=false`, đang ẩn, lớp khóa. `selectController` chỉ chọn khi chọn được, không thì `ok:false` + reason rõ ràng (integrator mờ đi trên viewport + chặn chọn dựa trên cờ này). |
| 2 | Transform Lock | `setTransformLock` khóa/mở toàn bộ transform (vị trí + xoay + scale). `tryApplyTransform` / `tryMove` / `tryRotate` / `tryScale` thử đổi: trục khóa giữ nguyên giá trị; không đổi được trục nào → `ok:false`, error chứa "đã khóa"; đổi được 1 phần → `ok:true` + `blocked` liệt kê trục khóa. Trả `before` / `after` / `delta` (`measureTransformDelta`: vị trí mm, xoay độ, scale). |
| 3 | Rotation Lock | `lockRotationAxis(state, id, 'X'\|'Y'\|'Z', locked)` khóa/mở riêng 1 trục xoay. `tryRotateAxis` xoay thêm `deg` quanh 1 trục: đo góc trước/sau = `deg` nếu không khóa, = 0 nếu khóa. |
| 4 | Scale Lock | `lockScaleAxis` / `tryScaleAxis` — như mục 3 cho scale từng trục. |
| 5 | Custom Attributes | `addCustomAttribute` / `setCustomAttribute` / `removeCustomAttribute` / `getCustomAttribute` / `listCustomAttributes`: tên + kiểu `number`/`string`/`boolean` + giá trị; số kẹp vào `[min,max]` (báo `clamped:true`). Attribute dùng được: `applyHandOpenAttribute(pose, side, open)` (dùng lại `fingerCurl` module 32) — open 1 = tay mở hết (góc ngón 0°), open 0 = nắm chặt (90°), góc = (1−open)×90; `applyControllerAttributeToHandPose` đọc giá trị attribute từ controller rồi áp vào pose tay. |
| 6 | Control Groups | `createGroup` / `addControllerToGroup` / `removeControllerFromGroup` / `deleteGroup`. `selectGroup` chọn cả nhóm 1 bấm — chỉ chọn controller chọn được, trả `selected[]` + `skipped[]` (kèm lý do). `setGroupVisible` ẩn/hiện cả nhóm (controller trong nhóm `visible` đổi theo). |
| 7 | Control Layers | `createLayer` / `assignControllerToLayer` (1 controller chỉ ở 1 lớp — gán lớp mới tự gỡ khỏi lớp cũ) / `setLayerLocked`. `setLayerEnabled(false)` → controller trong lớp `visible:false` + không chọn được (`isControllerVisible` / `isSelectable` đọc cờ này). `layerStatus` trả trạng thái từng controller trong lớp. |
| 8 | Parent Space | `listParentSpaces` (World + controller khác, loại chính nó + hậu duệ để tránh chu trình). `setParentSpace` đổi cha — tính lại position/rotationDeg local theo cha mới, giữ nguyên vị trí thế giới. Chu trình / tự làm cha / parent không có → throw rõ ràng. |
| 9 | World Space | `toWorldSpace` — position/rotationDeg := giá trị thế giới, `space='world'`; `spaceMemory` lưu space cũ. `toLocalSpace` chuyển về trả đúng space cũ (`space='local'`, `parentId` cũ). Cả hai trả `worldBefore` / `worldAfter` / `errorMm`. |
| 10 | Local Space | `toLocalSpace(state, id, parentId?)` — parent mặc định = `spaceMemory.parentId` (space cũ trước khi sang world), nếu không có thì parent truyền vào, rồi `null` (gốc rig — local = world). Đo vị trí theo local, vị trí thế giới không đổi. |
| 11 | Controller Naming | `renameController` — trùng tên → `ok:false` + error + `suggested` (tên không trùng). `renameWithConvention({prefix, suffix, sideSuffix})` — thêm prefix/suffix, thay hậu tố trái/phải theo `side` (không cộng dồn khi chạy 2 lần). `ensureUniqueNames` quét toàn bộ: giữ tên gốc cho controller đầu, các tên sau tự sửa thành `tên_01`, `tên_02`…; trả `duplicates:[{name, ids}]`. |
| 12 | Controller Mirroring | `mirrorController` (dùng lại `mirrorBoneName` / `mirrorEulerDeg` / `mirrorPosition` module 88): tạo controller đối xứng — tên đổi phía, vị trí thế giới gương qua mặt phẳng (mặc định YZ — đảo X), xoay gương, scale/attribute/lock copy theo gốc; đặt ở world space để integrator gán lại cha đối xứng sau. Không mirror được → `ok:false` + reason (vd không có hậu tố trái/phải). `mirrorControllers` mirror cả danh sách (mặc định tất cả): thêm controller đối xứng vào state (trùng tên/id đã có → bỏ qua + ghi lý do), trả `created[]`, `unmirrorable:[{name, reason}]`, `symmetry` (đo bằng `measureMirrorSymmetry` module 88 trên pose đầy đủ cả 2 phía — pose đầy đủ phải là điểm bất động của phép gương). |

### Thêm (ngoài 12 mục)

| Hàm | Làm gì |
|---|---|
| `findController` / `listControllers` / `selectController` / `getSelectedControllers` | Chọn controller từ danh sách theo tên/id; lọc theo role/side/selectable/visible/group/layer. |
| `listPresets` / `applyPreset` | Preset `animator` / `rigger` / `review` (xem bảng dưới). Trả `summary {locked, unlocked, visible, hidden, selectable, unselectable, total}`. |
| `serializeControllerSettings` / `deserializeControllerSettings` | Lưu/tải cài đặt thành JSON string (object thuần, có `kind` + `version:1`); round-trip khớp 100% (deepEqual controllers/groups/layers/selection). |
| `resetToDefaults` | Khôi phục đúng trạng thái mặc định ban đầu (snapshot `defaults`); trả `summary {controllers, groups, layers, selected}`. |
| `computeWorldTransform` | Vị trí/xoay thế giới qua chuỗi parent (kể cả cha xoay — nhân ma trận, không chỉ cộng vector); chu trình parent → throw. |
| `getControllerSettingsSummary` | Đếm tổng / theo role / theo side / chọn được / đang khóa / đang hiện / nhóm / lớp / đang chọn. |

### Preset

| Preset | Transform | Hiển thị | Chọn được |
|---|---|---|---|
| `animator` | Mở khóa tất cả | Ẩn role `mechanism`, còn lại hiện | Tất cả |
| `rigger` | Mở khóa tất cả | Hiện hết | Tất cả |
| `review` | Khóa tất cả | Hiện hết | Không (chỉ xem) |

## Số đo (test `test-100-controller-settings.mjs` — 32/32 PASS)

Fixture: rig 9 controller, chuỗi cha `master → spine → arm_L (xoay Z 90°) →
hand_L`; vị trí thế giới `hand_L = [-0.2, 1.4, 0]` (đã tính qua ma trận xoay,
không chỉ cộng vector).

- **Selectable:** tắt chọn → `selectController` `ok:false`, reason "không chọn
  được"; `setSelectableAll(false)` đổi đúng **9/9**, bật lại **9/9**.
- **Transform lock:** khóa rồi `tryApplyTransform` (position + rotation +
  scale) → `ok:false`, error chứa "đã khóa", `before == after`,
  `delta = 0 mm / 0° / 0`. Khóa 1 phần (position X,Z): `blocked=[X,Z]`,
  `applied=[Y]`, X giữ −0,2, Z giữ 0, Y đổi thành 9.
- **Rotation lock:** khóa riêng Y — xoay X **30°** được, xoay Y `ok:false`,
  góc sau = 0 (delta 0°), xoay Z **−15°** được; `tryRotate` vector đầy đủ khi
  X,Y khóa → chỉ Z áp dụng (`blocked=[X,Y]`, `applied=[Z]`).
- **Scale lock:** khóa riêng X — scale X `ok:false` (giữ 1), Y → 1,5, Z → 0,5;
  mở khóa X → đổi được thành 2.
- **Custom attribute:** đủ 3 kiểu số/chuỗi/bật-tắt; số kẹp `[0,1]`: set 5 →
  kẹp về 1, `clamped:true`. `handOpen`: **1 → góc ngón 0°**, **0,5 → 45°**,
  **0 → 90°**; 0,25 → **67,5°**; `changedBones = 15` (5 ngón × 3 đốt, không
  tính tip); đọc attribute từ controller rồi áp vào pose đúng giá trị.
- **Group:** tạo nhóm 2 controller → `selectGroup` trả đúng **2 id**; thêm →
  3, bớt → 2. Ẩn nhóm → controller `visible:false` + không chọn được,
  `selectGroup` `ok:false`; hiện lại → chọn đủ 2.
- **Layer:** tắt lớp 2 controller → cả 2 `visible:false` + `selectable:false`,
  controller ngoài lớp vẫn chọn được; bật lại → chọn được. Lớp khóa → không
  chọn được nhưng vẫn hiện; gán lớp mới tự gỡ khỏi lớp cũ.
- **Parent space:** đổi cha `arm_L → spine → world → arm_L`: `errorMm < 0,001`
  cả 3 lần; vị trí local về đúng `[-0.3, 0, 0]` khi về `arm_L`. Chu trình /
  tự làm cha / parent không có → throw.
- **World space:** sang world → position đúng `[-0.2, 1.4, 0]`,
  rotation thế giới `[0, 0, 90]`, `errorMm < 0,001`; về local → đúng space cũ
  (`local`, parent `arm_L`), local `[-0.3, 0, 0]`, xoay `[0, 0, 0]`.
- **Local space:** world → local theo `arm_L` → local `[-0.3, 0, 0]`,
  `errorMm < 0,001`; local không cha (gốc rig) = đúng giá trị thế giới.
- **Naming:** `renameWithConvention({prefix:'CTRL_'})` → `CTRL_arm_L`,
  `CTRL_hand_R`, `CTRL_hips` (C không thêm hậu tố), đủ **9** tên đổi; chạy
  lần 2 không cộng dồn (`renamed = 0`). Trùng tên → `ok:false` + gợi ý
  `arm_R_01`. 3 controller cùng tên `ctrl` → tự sửa thành
  `ctrl, ctrl_01, ctrl_02`, `duplicates` liệt kê đúng 3 id.
- **Mirror:** mirror 1 controller `hand_L` → `hand_R`, vị trí gương
  `[0.2, 1.4, 0]`, attribute `handOpen` copy đúng 0,25. Mirror cả rig 4
  controller → tạo đúng **2** (`arm_R`, `hand_R`), không mirror được đúng
  **2** (`hips`, `mech_01` — không có hậu tố trái/phải, kèm lý do);
  sai số đối xứng **góc < 0,001°, vị trí < 0,001 mm**, `symmetric:true`,
  `comparedBones = 4` (2 cặp × 2 phía). Mirror lần 2 → tạo 0, báo "đã tồn
  tại". Mirror 2 lần về đúng tên + vị trí gốc.
- **Preset:** animator ẩn đúng **1** (mechanism), khóa 0, chọn được 9;
  rigger hiện **9/9**, khóa 0; review khóa **9/9**, chọn được 0, hiện 9/9.
  3 summary khác nhau.
- **Save/load:** JSON round-trip `deepEqual` 100% (controllers + groups +
  layers + selection); round-trip lần 2 vẫn khớp; JSON sai / kind sai → throw.
- **Reset:** sửa lung tung (khóa + đổi tên + tắt chọn + thêm nhóm) rồi
  `resetToDefaults` → controllers khớp đúng snapshot ban đầu, nhóm về 0.
- **Không mutate input:** snapshot JSON của state giữ nguyên sau
  `setSelectable` / `setSelectableAll` / `selectController`.

## Kết quả test

```
node --check js/riga2/100-controller-settings.js       → OK
node --check tests/test-100-controller-settings.mjs    → OK
node tests/test-100-controller-settings.mjs             → 32 passed, 0 failed
node tests/test-88-89-mirror-direction.mjs             → 23 passed, 0 failed (giữ nguyên)
node tests/verify-final.mjs                           → 23 passed, 0 failed (giữ nguyên)
node tests/run-tests.mjs (harness)                    → 97 passed, 0 failed, 0 skipped (giữ nguyên)
```

## Giới hạn còn lại

- Logic thuần, **chưa nối UI**: chưa sửa `Rigapro.html` / `FEATURE_MAP.md` /
  `README_RIGA2.md` (theo ràng buộc — integrator khác nối sau, dùng
  `WINDOW_SPEC_100` + `CONTROLLER_SETTINGS_ITEMS` để vẽ tab/panel).
  Chưa kiểm trên trình duyệt thật / điện thoại thật / Pages.
- Controller chỉ là dữ liệu mô tả — việc mờ controller không chọn được trên
  viewport, chặn chọn bằng chuột, vẽ gizmo/group/layer thuộc integrator/UI
  (dùng `isSelectable` / `isControllerVisible` / `locked` trả về ở đây).
- `mirrorController` đặt controller đối xứng ở **world space** (chưa gán cha
  đối xứng) — integrator gọi thêm `setParentSpace`/`toLocalSpace` để gắn lại
  cha phía đối diện nếu cần.
- Euler XYZ mất chính xác gần gimbal lock (|ry| ≈ 90°) khi đổi space / gương
  xoay — giới hạn của Euler (ghi trong module 100), dùng quaternion khi cần.
- `applyHandOpenAttribute` chỉ gập ngón quanh trục Z theo `fingerCurl`
  module 32 (không xử lý spread/twist ngón); pose tay truyền vào phải có đủ
  tên xương ngón theo module 32 (`indexProximal_L`…).
- Preset không đổi `visible` của group/layer — chỉ đổi controller;
  `isControllerVisible` vẫn đọc cả nhóm/lớp nên nhóm/lớp ẩn vẫn ẩn controller.
- `tryApplyTransform` chỉ đếm trục là "áp dụng" khi giá trị thật sự đổi
  (patch vec3 đầy đủ luôn gửi cả trục không đổi) — xem ghi chú trong code.
