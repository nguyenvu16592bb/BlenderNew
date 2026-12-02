# RIGA 2.4 — Cửa sổ "Control Rig — 11.1 Global Controllers" (module 101)

Cửa sổ riêng, **ngoài 2.060 mục** (FEATURE_MAP giữ nguyên tổng — integrator khác
nối UI sau; module này chỉ viết LOGIC + TEST, không sửa `Rigapro.html` /
`FEATURE_MAP.md` / `README_RIGA2.md`).

- Module: `js/riga2/101-control-rig.js` (ES module thuần, không DOM, không
  `three`, không fetch/localStorage; import duy nhất `computeFkWorld` từ
  module 68).
- Test: `tests/test-101-control-rig.mjs` — **32 passed, 0 failed**.
- Hồi quy: `tests/test-100-controller-settings.mjs` 32/0, `verify-final.mjs`
  23/0, toàn bộ test suite 1.951 passed / 0 failed (47 file test + verify-final).

## 1. Nguyên tắc: 2 lớp — Control Rig ≠ Deform Skeleton

User ghi rõ: *"Control Rig là bộ điều khiển dành cho Animator. Nó không nhất
thiết phải trùng với Deform Skeleton."*

| Lớp | Là gì | Ai cầm |
|---|---|---|
| **Control Rig** (`layer: 'control'`) | 15 controller thuần: vị trí / xoay / scale, ground, foot lock, trajectory, props, camera. Animator kéo/xoay/scale controller trên viewport. | Animator |
| **Deform Skeleton** (`layer: 'deform'`) | 21 xương profile (human 1.8 m), pose + vị trí world từng xương sau FK. Xương chỉ **đi theo sau** qua drive. | Đi theo |

Drive (hàm `buildDeformPose`): control rig → chuỗi transform
character → global → master → world áp lên hips → COM lean (spine 40% /
chest 60%) → chest/head → IK 2-bone chân khi foot lock → pose deform →
`computeFkWorld` (module 68). Mọi hàm op trả **cả 2 lớp**:
`{controlRig, deformSkeleton, measure}` — xem `layerView(state, profile,
'control' | 'deform')` và `describeControlVsDeform()`.

## 2. Cấu trúc cửa sổ (tab RIGA 2.3 — integrator vẽ theo `WINDOW_SPEC_101`)

### 10 Global Controller gốc (11.1)

| # | Controller | Làm gì | Đo được (test) |
|---|---|---|---|
| 1 | **Global Control** | Di chuyển / xoay / scale toàn bộ nhân vật (áp lên hips + toàn bộ xương con) | Toàn thân dời đúng số: +[0,5, 0, 0,3] → 583,095 mm (hips/head/chân); yaw 90° → heading 90°, hips đứng yên |
| 2 | **Master Control** | Controller tổng cao nhất: dời cả nhân vật + ground + trajectory | +[1, 0,2, 0] → nhân vật 1.019,804 mm, ground +200 mm, điểm đường 1.019,804 mm; chân vẫn chạm đất 30 mm |
| 3 | **Root Control** | Điều khiển root (hips): thân trên đi theo qua FK, chân IK giữ nguyên nếu bật foot lock | Root xuống 0,05 + tới 0,1 m, lock bật → chân trượt **0 mm**, thân trên dời 111,803 mm; lock tắt → chân trượt **100 mm** |
| 4 | **Character Control** | Vị trí + hướng nhân vật, tách khỏi ground/world | Xoay heading 45° → đúng 45°, hips đứng yên, ground không đổi; chân xoay theo heading (plant ở hệ character) |
| 5 | **Ground Control** | Nâng/hạ mặt đất; nhân vật tự điều chỉnh chân chạm đất (IK 2-bone + bù cổ chân giữ bàn chân phẳng) | Nâng +0,1 / +0,2 m → chân–đất giữ nguyên **30 mm**, hips đứng yên; hạ −0,05 m → **vượt tầm với** (hip 0,87 m, chân dài 0,843 m), gap 78,366 mm, `reachable: false` |
| 6 | **World Control** | Xoay/dời toàn bộ cảnh: nhân vật + ground + trajectory | +[2, 0, −1] → cả cảnh dời 2.236,068 mm, ground Y không đổi, chân vẫn trên đất |
| 7 | **Center of Mass** | Di chuyển khối tâm; thân nghiêng theo (spine 40% / chest 60%) để giữ thăng bằng | Dịch [0,3, 0, 0] → COM dịch ngang 30,13 mm, nghiêng −26,565°, vẫn thăng bằng (margin 8,182 mm); dịch [0, 0, −0,3] (nghiêng lùi) → **mất thăng bằng**, cảnh báo rõ: `mất thăng bằng: khối tâm (0, -0.022) ra khỏi đế chân (x -0.18..0.18, z 0..0.22), thiếu 21.947 mm` |
| 8 | **Trajectory Control** | Vẽ/sửa đường đi (điểm lưu ở hệ master — master dời thì đường dời theo); nhân vật đi theo đường với tốc độ đều, heading = tiếp tuyến; trả danh sách điểm + điểm lấy mẫu (20/đoạn) để viewport vẽ | Đường [[0,0,0],[0,0,4],[2,0,4]] dài 6 m; t=2 s → [0,0,2] heading 0°; t=5 s → [1,0,4] heading 90°; đặt nhân vật lên đường → **lệch < 1 mm**; điểm lệch 0,5 m đo được 500 mm |
| 9 | **Orientation Control** | Xoay hướng nhân vật, không đổi vị trí | Xoay 30° → hướng 30°, vị trí dời **0 mm** |
| 10 | **Scale Control** | Scale đều toàn nhân vật: control rig + deform skeleton cùng tỉ lệ | ×1,5 → cao 1,8 → **2,7 m**, tỉ lệ 1,5; ×0,5 → **0,9 m** |

### 5 controller MỞ RỘNG (ghi riêng là mở rộng ngoài 10 mục gốc)

| Controller | Làm gì | Đo được (test) |
|---|---|---|
| **Hip Control** | Dời/xoay hông trên root; thân trên + chân đi theo | Dời [0, −0,03, 0,05] → hông dời 58,31 mm, chân trượt 0 mm; xoay 10° → đúng 10° |
| **Chest Control** | Xoay ngực (spine nhận 40% góc để cong tự nhiên) | Xoay [20, 0, 0] → controller 20°, **ngực world 28°** (20 + spine 8), đầu dời 159,572 mm, hông đứng yên |
| **Head Control** | Xoay đầu (neck nhận 50% góc) | Xoay [0, 0, 30] → **đầu world 45°** (neck 15 + head 30) |
| **Prop Control** | Đạo cụ bám nhân vật hoặc 1 xương cụ thể (`follow: 'character'` hoặc tên xương); nhân vật đi thì đạo cụ đi theo | Kiếm bám `hand_L` ở [−0,99, 1,31, 0]; nhân vật +1 m X → kiếm [0,01, 1,31, 0]; `moveProp` đổi offset 0,1 m → đúng 100 mm |
| **Camera Control** | Camera gắn theo nhân vật: vị trí = hips + R_heading·offset, nhìn về xương `lookAtBone` | Mặc định [0, 1,32, −2,5], nhìn head, cách 2,511 m, pitch 5,484°; nhân vật +1 m X → camera +1 m X, khoảng cách không đổi |

### Chức năng chung (để UI nối)

- **Chọn:** `selectController` (1 cái, sai id → `ok: false` + lý do),
  `getSelectedController` / `getSelectedControllers` (UI tô màu riêng),
  `selectAllGlobalControllers` (đúng 10 id), `selectAllControllers` (15 id),
  `clearSelection`.
- **Preset:** `createControlRigPreset` → `serialize` → `parse` →
  `applyControlRigPreset`; **round-trip khớp 100%** (test: hips/cao/ground/
  trajectory/props khớp sau load; JSON hỏng / thiếu controller / kind sai →
  throw). Preset khác `profileId` vẫn áp nhưng báo `profileMismatch: true`.
- **Reset:** `resetController(id)` về đúng mặc định; `resetAllControllers`
  về rest (cao 1,8 m, ground 0, chọn rỗng, trajectory rỗng).

## 3. Số đo gốc (rest, profile human 1.8 m)

- Cao 1,8 m; hips [0, 0,92, 0]; chân L/R [∓0,11, 0,03, 0,05].
- Chân–đất (foot joint) **30 mm**, ngón–đất (toe) **20 mm**, heading 0°.
- COM [0, 1,013997, 0,008182]; đế chân x −0,18..0,18, z 0..0,22;
  **thăng bằng, margin 8,182 mm** (gót — COM gần mép gót do bàn chân chĩa
  về trước; lean lùi nhẹ là mất thăng bằng).
- IK 2-bone trực tiếp: mục tiêu thẳng xuống → tới được, clamp 0 mm, chân
  đặt đúng plant **< 0,01 mm**; target [5,5,5] → không tới được,
  clamp 6.263,546 mm.

## 4. Quyết định kỹ thuật đáng chú ý (đo được, không giấu)

1. **footPlants lưu ở hệ character** (không phải master/world): global /
   master / world / character dời thì chân đi theo toàn thân; chỉ root/hip
   dời thì chân mới ghim — đó mới là ý nghĩa thật của foot lock. (Bản đầu
   lưu ở hệ master làm global dời +0,5 m thì chân trượt 500 mm — sai, đã
   sửa và test bắt được.)
2. **Bù cổ chân giữ bàn chân phẳng** (world rx ~ 0, như module 51): không
   bù thì gối gập làm ngón chân chọc qua đất (đo thật: toe–đất −40,7 mm
   khi ground +0,1 m). Sau khi bù: toe–đất giữ 20 mm.
3. **Gối hơi gập ở rest** (upperRx −6,81°, lowerRx +13,58°): vì foot offset
   lệch +0,05 m về trước so với đường cổ chân — solver chọn gối về trước
   (pole +Z, tự nhiên hơn gối lùi), chân vẫn đặt đúng plant < 0,01 mm.
4. **Trajectory: điểm đường ở mặt đất**; `sampleTrajectoryAt` trả vị trí
   gốc nhân vật trên mặt đất, hips = điểm + 0,92·s.
5. **COM lean gain nhỏ**: lean 26,565° chỉ dịch COM ~30 mm (xoay quanh
   khớp spine/chest, không quanh hips) — lean ngang tối đa cũng không đẩy
   COM ra khỏi đế chân theo X; mất thăng bằng chỉ xảy ra khi lean lùi
   (mép gót chỉ 8,182 mm) hoặc nhân vật dời khỏi đế chân.
6. **Mọi op không mutate input** (test riêng: state gốc giữ nguyên sau
   5 op); sai thì throw Error rõ ràng.

## 5. Giới hạn còn lại (thật, chưa làm)

- **Foot lock chỉ chính xác trong mặt phẳng dọc** (sagittal): root
  pitch/roll lớn hoặc chân dạng ngang (X) thì solver chiếu lên mặt phẳng
  dọc và báo `lateralResidualMm` (đo thật sau FK, không giấu) — chân sẽ
  lệch ngang đúng số đó.
- **Ground hạ quá ~3 mm là vượt tầm với**: chân profile đã gần thẳng ở
  rest (hip 0,87 m vs chân dài 0,843 m) — ground hạ thì chân treo, cần
  vòng riêng hạ hips theo nếu muốn chân vẫn chạm.
- **COM lean không cứu được mất thăng bằng**: lean chỉ nghiêng thân trên;
  không có bước chân / dịch hips tự động để đưa COM về đế chân.
- **Trajectory tốc độ đều, không ease-in/out**, không bo góc (polyline
  thẳng từng đoạn); đường cong mượt (Catmull-Rom) chưa có.
- **Camera**: chỉ tính vị trí/góc (offset + lookAt), không xử lý va chạm /
  kẹp góc / rung; **Prop** bám xương nhưng không có ràng buộc va chạm.
- **Chưa kiểm trình duyệt thật / điện thoại**: module là logic thuần
  (node-only); integrator cần nối kéo/xoay/scale + gizmo trên viewport rồi
  kiểm bằng trình duyệt thật với video/clip thật.
- Euler XYZ (quy ước module 68, R = Rz·Ry·Rx): gần gimbal lock
  (|ry| ~ 90°) Euler mất chính xác — giới hạn chung của Euler.
