# RIGA 2.4 — Bổ sung Skeleton Editor: 6 thao tác xương (module 106)

> Vượt ngoài 2.060 mục — FEATURE_MAP 2.060 giữ nguyên tổng. Module này CHỈ
> viết logic + test; KHÔNG sửa `Rigapro.html`, `FEATURE_MAP.md`,
> `README_RIGA2.md`, không sửa module khác, không đẩy GitHub. Integrator nối
> UI sau theo mục "Vị trí 6 nút" bên dưới.

## File đã viết (chỉ 3 file mới)

| File | Nội dung | Cỡ |
|---|---|---|
| `js/riga2/106-skeleton-editor-ops.js` | Logic thuần 6 thao tác + undo + tree + runAll | 40.467 B |
| `tests/test-106-skeleton-editor-ops.mjs` | Test đo được, Node-only, không browser/three | 22.658 B |
| `docs/riga24-skeleton-editor-ops.md` | File này (bằng chứng + vị trí nút) | — |

## Kết quả kiểm

```
$ node --check js/riga2/106-skeleton-editor-ops.js   # OK
$ node --check tests/test-106-skeleton-editor-ops.mjs # OK
$ node tests/test-106-skeleton-editor-ops.mjs
TEST 106-skeleton-editor-ops: 38 passed, 0 failed (total 38)
```

Suite kề chạy lại sau khi thêm file (không sửa module nào nên không vỡ):
`test-100-controller-settings` 32/0, `test-95-bone-setup` 33/0.

## Quy ước chung (giống module 27/105)

- Skeleton thuần `{bones:[...]}`, `pos` = vị trí ĐẦU xương TUYỆT ĐỐI (m),
  Y lên, `lengthM` (m), `rollDeg` (độ). Không DOM, không three, không
  fetch/localStorage, không mutate input (mỗi op trả bản copy mới).
- Mỗi thao tác trả `{status, skeleton, beforeSkeleton, before, after, unit,
  details, errors}`; `status` = `'pass'` / `'fail'` (riêng Delete bước 1 là
  `'needsConfirm'` + `needsConfirm:true`).
- Dùng lại (import, chỉ đọc): 27 (`normalizeSkeleton`, `createBone`,
  `duplicateBone`, `deleteBone`, `renameBone`, `skeletonToTree`), 88
  (`mirrorBoneName`, `mirrorPosition`, `mirrorEulerDeg`, `MIRROR_PLANES`),
  95 (`connectedGapMm`, `setBoneConnectedStep`). Module 100 chỉ có rename
  CONTROLLER (`renameController`), không có rename xương — rename xương dùng
  27 `renameBone` (cập nhật cả parent ref + ikChains ref trong skeleton).

## Số đo từng thao tác (skeleton demo 106: 13 xương, chỉ có bên trái, neck lệch 20 mm)

| # | Thao tác | Hàm | Số đo thật trên demo |
|---|---|---|---|
| 1 | Add Bone | `addSkeletonBone(skel, selected, opts)` | 13 → **14 xương**; tên tự động `hand_L_child` (add lần 2 → `hand_L_child_2`, không trùng); head mới = tail cha `[-0.24, 0.79, 0]`; chưa chọn gì (`null`) → thêm vào root, `parent=null`, tên `bone`; dài mặc định 100 mm |
| 2 | Delete Bone | `deleteSkeletonBone(skel, name, {confirmed})` | Chưa confirm → `status:'needsConfirm'`, `needsConfirm:true`, **không xóa** (vẫn 13 xương), liệt kê con sẽ nối lại: `hand_L: lowerArm_L → upperArm_L`. `confirmed:true` → **13 → 12 xương**, `hand_L.parent === 'upperArm_L'` (đúng cha mới); xóa `root` → `hips.parent === null` |
| 3 | Duplicate Bone | `duplicateSkeletonBone(skel, name, {includeSubtree})` | `upperArm_L` + cây con → **+3 xương** (`upperArm_L_copy`, `lowerArm_L_copy`, `hand_L_copy`, 13 → 16), bản sao giữ đúng vị trí + đúng parent (`hand_L_copy.parent === 'lowerArm_L_copy'`); `includeSubtree:false` → +1; duplicate lá `foot_L` 2 lần → `foot_L_copy`, `foot_L_copy_2`, không trùng |
| 4 | Mirror Bone | `mirrorSkeletonBone(skel, name, {plane:'YZ'})` | `upperArm_L` → tạo `upperArm_R [0.24,1.42,0]`, `lowerArm_R [0.24,1.14,0]`, `hand_R [0.24,0.88,0]`; **sai số đối xứng tối đa 0 mm**; xương giữa `spine` → FAIL + lý do `không có hậu tố/tiền tố trái-phải (_L/_R, .L/.R, -L/-R, Left/Right, L_/R_)`, skeleton không đổi; đích đã tồn tại → FAIL rõ tên (`upperArm_R`); con không mirror được (vd `hand_L_child`) → PASS kèm `partial:true` + `unmirrorable:[{bone, reason}]`, các xương đổi được vẫn tạo |
| 5 | Rename Bone | `renameSkeletonBone(skel, old, new, context)` | `head → skull` đúng; `neck → cervical` thì `head.parent === 'cervical'` (parent ref con cập nhật); trùng tên (`head → spine`) → FAIL, skeleton không đổi; ký tự lạ (`bad name`, `a/b`, `a:b`, `a"b`, `a?b`, `a*b`, `a\|b`, `''`, `a<b`) → FAIL + lý do; tên mới = tên cũ → PASS no-op; `references` liệt kê đúng 3 tham chiếu ngoài skeleton (clip `Walk` track `head`, weight `head`, constraint `look_head`) — xem chi tiết dưới |
| 6 | Connect Bone | `connectSkeletonBone(skel, name)` | `neck`: gap **20 mm → 0 mm**, `connected:false → true`, head `neck [0,1.47,0] → [0,1.45,0]` (= tail chest), `head` dời theo −20 mm → `[0,1.53,0]`; đã nối sẵn + gap 0 → PASS no-op; `root` (không cha) → FAIL rõ ràng. Đi kèm `disconnectSkeletonBone`: sau connect, ngắt nối → `connected:false`, vị trí giữ nguyên (**sai số 0 mm**) |

## Hàm phụ

- `undoSkeletonOp(result)` — hoàn tác 1 thao tác về `beforeSkeleton`.
  Test: sau `add`, undo trả đúng skeleton ban đầu (so với bản normalized —
  `normalizeSkeleton` thêm trường `side` vào bone).
- `createSkeletonEditorSession` / `applySkeletonOp` / `undoLastSkeletonOp`
  — stack undo qua session. Test: chạy 5 thao tác (add → duplicate →
  mirror → rename → connect, 13 → 18 xương), undo ngược từng bước về đúng
  snapshot trước đó (`remaining` 4→0); hết stack → FAIL rõ
  `không còn thao tác để hoàn tác`; `applySkeletonOp` không đẩy
  fail/needsConfirm vào stack.
- `getSkeletonTree(skeleton)` — cây lồng nhau `{name, parent, pos,
  lengthMm, rollDeg, connected, side, children:[...]}` để UI vẽ lại ngay sau
  thao tác (dùng 27 `skeletonToTree` rồi gọn node). Test: sau add,
  `hand_L_child` nằm dưới `hand_L`; sau delete `lowerArm_L`, `hand_L` dời lên
  dưới `upperArm_L`; sau rename, `skull` có trong cây, `head` mất.
- `runAllSkeletonEditorOps(skeleton?)` — chạy hết 6 thao tác tuần tự trên
  skeleton demo 106 (mặc định), dừng ở mục lỗi đầu tiên, trả bảng trạng thái
  + tiến trình. **Kết quả: 6/6 pass, tiến trình 100%, số xương 13 → 18**
  (add +1 → 14, delete −1 → 13, duplicate +3 → 16, mirror +2 → 18, rename
  18, connect 18), `undoStackDepth: 6`. Undo sau runAll về đúng từng bước.

## Rename — danh sách tham chiếu (`details.references`)

`renameSkeletonBone(skel, oldName, newName, context)` với
`context = {clips?, weights?, constraints?}` (tùy chọn):

- Trong skeleton (module 27 đã cập nhật sẵn, `updatedInSkeleton:true`):
  `parent` của các con trỏ tới tên cũ, `ikChain` (`root`/`mid`/`end`/
  `effector` trong `skel.ikChains`).
- Ngoài skeleton (`updatedInSkeleton:false`, integrator cập nhật theo danh
  sách): `clip` (`{kind:'clip', clip, track}`), `weight`
  (`{kind:'weight', bone}` — hỗ trợ cả `{bone: tổng}` lẫn per-vertex
  `{vi: {bone: w}}`), `constraint` (`{kind:'constraint', name, field}`
  với `field` = `'bone'` hoặc `'target'`).
- `details.referencesInSkeleton` / `details.referencesNeedingIntegrator` đếm
  riêng 2 nhóm. Test demo: rename `head → skull` với context có clip Walk
  (track `head`), weight `head`, constraint `look_head` → đúng 3 tham chiếu
  cần integrator cập nhật, không lẫn track/constraint của xương khác.

## Vị trí 6 nút trong Skeleton Editor (để integrator nối — KHÔNG tạo tab mới)

Skeleton Editor đã có là `<section id="ws-panel-skeleton">` trong
`Rigapro.html` (tab `Skeleton Editor`, `data-ws="skeleton"`): tiêu đề +
`#ws-boneCount`, nút `#ws-skeletonToggle`, ô tìm `#ws-boneSearch` + lọc
`#ws-boneFilter`, cây xương `#ws-boneTree`, thông tin xương chọn
`#ws-boneInfo`, và card **BONE OPS — MODULE 27** với 4 nút đã có:
`#ws-boneDuplicate`, `#ws-boneMirror` (mirror TOÀN skeleton),
`#ws-boneValidate`, `#ws-boneDelete`, kết quả `#ws-boneOpsResult`.

**Đặt 6 nút mới vào đúng card BONE OPS đó** (dưới hàng 4 nút đã có), trong
một `<div class="ws-card">` mới với tiêu đề
`SKELETON EDITOR OPS — MODULE 106`, để không lẫn với 4 nút module 27.
Không dùng lại id cũ — các nút mới có id riêng:

| # | Nút (nhãn gợi ý) | id gợi ý | Hành vi nối (xương đang chọn lấy từ `#ws-boneTree` / `#ws-boneInfo`) |
|---|---|---|---|
| 1 | ➕ Add Bone | `ws-skAdd` | Gọi `addSkeletonBone(skel, selectedName)` (chưa chọn gì → `null` = thêm vào root). Hiện tên mới + số xương vào `#ws-boneOpsResult`, vẽ lại cây bằng `getSkeletonTree`. |
| 2 | 🗑 Delete Bone | `ws-skDelete` | Bấm lần 1 → `deleteSkeletonBone(skel, name)` trả `needsConfirm:true` → hiện hộp xác nhận ghi rõ xương con sẽ nối lại lên đâu (lấy từ `details.reparentedChildren`). Bấm Xác nhận → gọi lại với `{confirmed:true}` rồi vẽ lại cây. (Khác `#ws-boneDelete` đã có: nút cũ xóa ngay không xác nhận/không báo con nối lại.) |
| 3 | ⧉ Duplicate Bone | `ws-skDuplicate` | Gọi `duplicateSkeletonBone(skel, selectedName, {includeSubtree:true})` (+ checkbox "kèm xương con" nếu muốn). Hiện số xương tạo thêm + tên mới. (Khác `#ws-boneDuplicate` đã có ở chỗ đo số xương tạo thêm + tên mới không trùng được trả về rõ ràng.) |
| 4 | ⇄ Mirror Bone | `ws-skMirror` | Gọi `mirrorSkeletonBone(skel, selectedName, {plane})` với `<select>` mặt phẳng `YZ / XZ / XY` đặt cạnh nút (mặc định YZ). Hiện sai số đối xứng (mm) + danh sách xương không mirror được + lý do. (Khác `#ws-boneMirror` đã có: nút cũ mirror toàn skeleton, nút này chỉ mirror xương đang chọn + cây con.) |
| 5 | ✎ Rename Bone | `ws-skRename` | Ô `<input id="ws-skRenameInput">` đặt cạnh nút để nhập tên mới + nút gọi `renameSkeletonBone(skel, selectedName, newName, context)` (context = clip/weight/constraint hiện tại của trang). Lỗi trùng tên / ký tự lạ hiện thẳng vào `#ws-boneOpsResult`; `details.references` dùng để cập nhật clip/weight/constraint sau khi đổi tên. |
| 6 | 🔗 Connect Bone | `ws-skConnect` | Gọi `connectSkeletonBone(skel, selectedName)`; hiện khoảng cách trước/sau (mm, về 0). Kèm nút phụ **⛓ Disconnect** (`ws-skDisconnect`, gọi `disconnectSkeletonBone`) đặt ngay cạnh — chỉ bật khi xương đang nối (`connected:true`). |
| + | ↩ Undo | `ws-skUndo` | Gọi `undoLastSkeletonOp(session)` (session tạo bằng `createSkeletonEditorSession`, mỗi thao tác pass đưa vào bằng `applySkeletonOp`); hiện tên thao tác vừa hoàn tác + số còn lại. |

Luồng chung sau mỗi thao tác pass: `applySkeletonOp(session, result, id)`
→ `getSkeletonTree(session.skeleton)` vẽ lại `#ws-boneTree` → cập nhật
`#ws-boneCount` + `#ws-boneOpsResult` bằng `result.details.note`.
Thao tác fail / `needsConfirm` thì KHÔNG đổi session, không vẽ lại cây.

## Giới hạn còn lại (nói trước, không giấu)

- Mirror chỉ sao chép CÂY CON của xương được chọn; parent của bản mirror
  gốc giữ nguyên parent gốc (vd mirror `upperArm_L` → `upperArm_R` vẫn có
  parent `shoulder_L`) — giống hành vi module 27. Muốn đổi cả bên thì
  mirror từng xương gốc hoặc reparent sau.
- Roll giữ nguyên khi mirror (quy ước 27: roll là xoay quanh trục dọc
  xương); chỉ `rotationDeg` (nếu có) mới được gương qua 88
  `mirrorEulerDeg`.
- "Sai số đối xứng 0 mm" và "vị trí thế giới giữ nguyên 0 mm" là hệ quả trực
  tiếp của mô hình pos tuyệt đối (đảo dấu trục / giữ nguyên pos) — test đo
  thật pos trước/sau để chứng minh, không phải đo qua chuyển đổi
  local↔world.
- Rename: `references` chỉ liệt kê được clip/weight/constraint nào integrator
  truyền vào qua `context`; tham chiếu ở nơi khác (vd tên xương trong chuỗi
  text của UI) không quét được.
- Chưa kiểm trên trình duyệt thật / điện thoại (chỉ test Node). UI nối sau
  cần kiểm: 6 nút hiện đúng trong `#ws-panel-skeleton`, chạy trên rig demo
  + rig import, hộp xác nhận Delete, Undo sau mỗi thao tác.
- Không chạm file của builder Bone Edit & Generate (105): module 106 chỉ
  import 27/88/95, không import 105 (demo skeleton 106 tự định nghĩa, 13
  xương chỉ-bên-trái để mirror có đích).
