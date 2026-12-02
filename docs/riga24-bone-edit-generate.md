# RIGA 2.4 — Cửa sổ "Bone Edit & Generate / Sửa & tạo xương" (module 105)

Cửa sổ riêng vượt ngoài 2.060 mục FEATURE_MAP (tổng 2.060 giữ nguyên —
không sửa FEATURE_MAP, README_RIGA2.md hay Rigapro.html; integrator nối
tab RIGA 2.3 sau). Module `js/riga2/105-bone-edit-generate.js` là ES module
thuần (không DOM, không three, không fetch/localStorage, node-safe, không
side-effect khi import): mọi thao tác là hàm logic thuần trên skeleton
`{bones:[...]}` (pos = vị trí ĐẦU xương TUYỆT ĐỐI, Y lên, đơn vị mét, roll
độ — quy ước module 27). Mọi thao tác trả `{status, skeleton (bản copy
mới), beforeSkeleton, before, after, unit, details, errors}` và KHÔNG
mutate input (test kiểm chứng sau 15 op + runAll).

## Kết quả test

| Suite | Kết quả |
|---|---|
| `tests/test-105-bone-edit-generate.mjs` (mới) | **30 passed, 0 failed** |
| `runAllBoneEditGenerate()` (trong test) | **15/15 mục pass** |
| `node --check` module + test mới | OK |

Chạy: `node tests/test-105-bone-edit-generate.mjs`.

Dùng lại (import, chỉ đọc / gọi, KHÔNG sửa): module 27
(`normalizeSkeleton`, `createBone`, `addBoneChain`, `renameBone`,
`setBoneHead/Tail/Length/Roll/Orientation`) và module 95
(`setBoneParentStep`, `findParentCycle`, `setBoneConnectedStep`,
`connectedGapMm`, `setBoneHeadStep`, `adjustBoneRollStep`). Số liệu ngón
tay (`FINGER_DEFS_105`: thumb 50 / index 80 / middle 90 / ring 85 /
pinky 65 mm ở chiều cao 1,7 m) sao từ module 102. Không chạm file của
builder AI Rig Assistant (103) hay module nào khác.

## Fixture đo (tự tạo trong test, không file ngoài)

Skeleton mẫu `createDemoSkeleton105()` — 20 xương, người 1,7 m đứng
thẳng, tay/chân dọc thân, nối liền nhau (head xương = tail xương cha,
gap 0 mm):

- Trục thân: root [0,0,0] → hips [0,0,95,0] → spine [0,1,05,0] →
  chest [0,1,25,0] → neck [0,1,45,0] → head [0,1,53,0], dài lần lượt
  0,10 / 0,20 / 0,20 / 0,08 / 0,22 m (connected=true từ spine trở xuống).
- Tay mỗi bên: shoulder [±0,24, 1,42, 0] → upperArm (0,28 m) →
  lowerArm [±0,24, 1,14, 0] (0,26 m, hinge z) → hand [±0,24, 0,88, 0]
  (0,09 m).
- Chân mỗi bên: upperLeg [±0,10, 0,95, 0] (0,45 m) → lowerLeg
  [±0,10, 0,50, 0] (0,45 m, hinge x) → foot [±0,10, 0,05, 0] (0,12 m).

## Cấu trúc cửa sổ — 15 mục + số đo từng cái

Quy ước: pos là vị trí thế giới (tuyệt đối) nên disconnect/parent/
unparent giữ nguyên pos → "sai số vị trí thế giới = 0 mm" là đo thật
pos trước/sau. Rotate: Euler XYZ (độ), ma trận R = Rz·Ry·Rx, xoay
hướng xương + toàn bộ cây con quanh head. Scale: tỉ lệ tuyệt đối
[sx,sy,sz] (đặt mới); lengthM nhân tỉ lệ Y (trục dọc xương = local Y);
cây con scale theo từng trục thế giới quanh head. Align/Orient: xoay
cây con quanh head bằng Rodrigues để hướng xương trùng hướng đích.
Roll sau Orient đặt theo quy ước 27 (atan2(dir.x, dir.y)).

| # | Mục | Hàm | Số đo (test) |
|---|---|---|---|
| 1 | Disconnect Bone | `disconnectBoneEdit` | spine: connected true→false, parent giữ `hips`, gap 0 mm, **worldPosError 0 mm**; undo về đúng skeleton gốc |
| 2 | Parent Bone | `parentBoneEdit` | neck: parent `chest`→`spine`, **worldPosError 0 mm**; vòng lặp `hips`→`spine` bị chặn, lỗi báo rõ chuỗi `spine -> hips`, skeleton giữ nguyên; tự làm cha của chính mình cũng bị chặn |
| 3 | Unparent Bone | `unparentBoneEdit` | neck: parent `chest`→`null`, **worldPosError 0 mm**, `head` vẫn là con của `neck`; unparent `root` (đã không có cha) thì pass không đổi gì |
| 4 | Edit Bone | `editBone` | `head`→`skull` + head [0,1,53,0]→[0,1,54,0] + tail [0,1,76,0] (length 220 mm) + roll 0°→15° trong 1 lần gọi; chỉ `lengthMm: 300` thì tail/con dịch theo; cho cả `tail` + `lengthMm` thì tail thắng + warning "lengthMm bị bỏ qua" |
| 5 | Move Bone | `moveBone` | spine → [0,1,06,0,01]: **delta 14,142 mm** đúng tọa độ nhập; **11 xương con** đi theo cùng delta (chest+neck+head+2 tay); undo về đúng |
| 6 | Rotate Bone | `rotateBone` | lowerArm_L [0,0,30]: rotationDeg [0,0,30], hướng [0,−1,0]→[0,5,−0,866,0] (**đổi đúng 30°**), head giữ nguyên, hand → [−0,11, 0,914833, 0] (xoay quanh head) |
| 7 | Scale Bone | `scaleBone` | lowerArm_L [1,1,2,1]: scale đúng, **length 260→312 mm** (nhân tỉ lệ Y 1,2), hand → [−0,24, 0,828, 0]; scale 0/âm thì fail |
| 8 | Align Bone | `alignBone` | theo parent: lệch **30°→0°** (sau khi xoay trước 30°); theo trục X: lệch 90°→0°, hướng [1,0,0]; theo khớp con: đã thẳng sẵn 0° thì không đổi skeleton; root không cha / hand không con thì fail rõ |
| 9 | Roll Bone | `rollBoneEdit` | neck roll **0°→45°**, trục xoay trả về = hướng xương [0,1,0]; roll 200° wrap về −160° |
| 10 | Orient Bone | `orientBone` | upperLeg_L theo trục Y: hướng **[0,−1,0]→[0,1,0]**, xoay 180°; theo trục X → [1,0,0]; trục `W` thì fail |
| 11 | Generate Chain | `generateChain` | 3 đốt × 100 mm = **300 mm**, tên `chain_1..3`, nối nhau, tail cuối [0,0,3,0]; count 0 / dài 0 thì fail |
| 12 | Generate Spine | `generateSpine` | **4 đốt sống**, hông [0,0,95,0]→cổ [0,1,45,0], tổng **500 mm**, mỗi đốt 125 mm, **sai số đầu cuối 0 mm** |
| 13 | Generate Arm | `generateArm` | cả 2 bên: **28 xương** (mỗi bên 14 = vai + upperArm + lowerArm + hand + 5 ngón × 2 đốt); vai L [−0,22,1,42,0], khuỷu L [−0,26,1,14,0], cổ tay L [−0,26,0,88,0]; chỉ bên L = 14; ngón 1 đốt thì 9 xương/bên |
| 14 | Generate Leg | `generateLeg` | cả 2 bên: **10 xương** (mỗi bên 5 = hông/gối/cổ chân/bàn chân/ngón); hông L [−0,1,0,901,0], gối L [−0,1,0,476,0], cổ chân L [−0,1,0,119,0]; upperLeg 0,425 m, lowerLeg 0,357 m; chỉ bên R = 5 |
| 15 | Generate Finger | `generateFinger` | index L 3 đốt = **3 xương, tổng 80 mm**, mỗi đốt 26,667 mm, gốc ở đầu bàn tay [−0,26,0,79,0]; thumb R 2 đốt = 50 mm; pinky 4 đốt = 65 mm; ngón lạ / segments 0 thì fail |

## Undo — snapshot từng thao tác + stack session

- `undoBoneEdit(result)`: hoàn tác 1 thao tác — trả skeleton về
  `beforeSkeleton` của kết quả đó (bản copy mới). Test: undo sau mỗi
  thao tác trong 10 mục Edit đều về đúng trạng thái trước (so sánh qua
  dạng chuẩn hóa `normalizeSkeleton` vì 27 tự thêm trường `side`).
- Session: `createBoneEditSession(skeleton)` →
  `applyBoneEdit(session, result, label)` (chỉ op pass mới vào stack;
  op fail vì vòng lặp không vào stack) → `undoLastBoneEdit(session)`.
  Test: apply 3 op (disconnect → move → roll) rồi undo 2 lần về đúng
  từng trạng thái trung gian, undo lần 3 về skeleton gốc, undo khi hết
  stack thì fail rõ "không còn thao tác để hoàn tác".
- `runAllBoneEditGenerate(skeleton?, opts?)`: chạy hết 15 mục tuần
  tự trên 1 skeleton (mặc định skeleton mẫu demo; skeleton truyền vào
  phải có đủ xương mẫu, nếu không mục đó fail rõ), mỗi mục qua session
  nên undo được sau khi chạy. Kết quả: `15/15 mục pass`, bảng 15 hàng
  `{num, id, name, status, detail}`, tiến trình `{done: 15, total: 15,
  percent: 100}`, **20 → 68 xương** (20 mẫu + 3 chain + 4 spine +
  28 arm + 10 leg + 3 finger), `undoStackDepth: 15`; undo sau run-all
  (mục finger) về 65 xương. Dừng ở mục lỗi đầu tiên (giống runAll
  module 95) + ghi `failedStep`.

## Giới hạn còn lại (nói trước, không giấu)

- Vị trí xương trong mô hình này là TUYỆT ĐỐI nên "sai số vị trí thế
  giới = 0 mm" ở disconnect/parent/unparent là hệ quả trực tiếp của
  mô hình (không có chuyển đổi local↔world) — test đo thật pos
  trước/sau để chứng minh, integrator đừng diễn giải thành đã kiểm
  chuyển đổi tọa độ.
- Rotate/Scale dùng trục thế giới quanh head (không có quaternion /
  local frame đầy đủ): scale X/Z scale cây con theo trục thế giới,
  không theo local frame của xương; roll của xương con không đổi khi
  xoay cha (chỉ vị trí xoay theo).
- Align/Orient xoay cây con theo hướng đích nhưng KHÔNG cập nhật
  `rotationDeg` của xương (chỉ đổi vị trí con + roll ở Orient) — UI
  muốn hiện góc xoay đã áp dụng thì đọc `details.rotationAngleDeg`.
- Generate Arm/Leg/Finger đặt vị trí theo tỉ lệ chiều cao (mặc định
  1,7 m), KHÔNG đo từ mesh (đo mesh thuộc module 07/102); ngón tay
  trong Generate Arm đặt theo hướng cẳng tay (ước lượng, như 102);
  `generateFinger` đặt gốc ở đầu bàn tay, không áp spread z theo từng
  ngón (spread z chỉ có ở `generateArm`).
- Chưa có UI: integrator nối tab RIGA 2.3 trong `Rigapro.html` sau
  (nút chọn xương, ô nhập tọa độ/góc/tỉ lệ, danh sách cha, nút
  Lưu/Hoàn tác, thanh tiến trình run-all). Chưa kiểm trên trình duyệt
  thật / điện thoại — module thuần Node, chỉ chạy test Node.
