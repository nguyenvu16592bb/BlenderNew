# RIGA 2.4 — Pha 10.3 Đánh giá lỗi biến dạng (module 90–91)

Pha đánh giá lỗi vượt ngoài 2.060 mục FEATURE_MAP (tổng 2.060 giữ nguyên —
không sửa FEATURE_MAP, README_RIGA2.md hay Rigapro.html; integrator nối
tab RIGA 2.3 sau). Module 90–91 là ES module thuần (không DOM, không three,
không side-effect, không fetch/localStorage), làm việc trên dữ liệu thuần
kiểu module 28/29 — mọi hàm trả dữ liệu MỚI, không mutate input. Dùng lại
(import, chỉ đọc) module 83 (thể tích vùng khớp, xẹp xuyên tâm) và module
84 (thống kê phân bổ xoắn); KHÔNG sửa module nào khác.

## Kết quả test

| Suite | Kết quả |
|---|---|
| `tests/test-90-error-checks.mjs` (mới) | **23 passed, 0 failed** |
| `tests/test-91-error-fixes.mjs` (mới) | **13 passed, 0 failed** |
| Hồi quy `tests/test-83-84-skin.mjs` | 18 passed, 0 failed |
| Hồi quy `tests/test-85-86-corrective-slide.mjs` | 17 passed, 0 failed |
| Hồi quy `tests/test-28-29-b.mjs` | 42 passed, 0 failed |
| Hồi quy `tests/test-78-79-match-measure.mjs` | 22 passed, 0 failed |
| `tests/verify-final.mjs` | **23 passed, 0 failed** |
| Harness đầy đủ `tests/run-tests.mjs` | **89 passed, 0 failed, 0 skipped** (giữ nguyên) |
| `node --check` 2 module + 2 test mới | OK |

Chạy: `node tests/test-90-error-checks.mjs`, `node tests/test-91-error-fixes.mjs`.

## Fixture đo (dùng chung cả 2 test, tự tạo trong test, không file ngoài)

- Ống tay/chân 9 vòng × 8 đỉnh = 72 đỉnh, bán kính 0,05 m; weight trộn mượt
  qua khớp (wChild = clamp((0,1 − d)/0,2), d = khoảng cách dọc trục tới
  khớp); vùng khớp đo bán kính 0,12–0,18 m. Gập qua `buildBendPoseMatrices`
  + `compareSkinning` (module 83) trên binding `bindMeshToArmature`
  (module 29): LBS = rig lỗi, DQS = rig tốt, rest = đối chứng.
- Hộp KÍN 0,2×0,1×0,1 m (8 đỉnh, 12 tam giác) cho mất thể tích toàn thân:
  thể tích thật 0,002 m³ = 2000 cm³ (đo bằng `closedMeshVolume`).
- Bàn chân 5 đỉnh, cột sống 4 điểm (dài rest 0,55 m), clip 3 frame
  (khuỷu 90°/160°/−20°, gối 30°/150°), weight rò 12 đỉnh, weight
  influence 5 đỉnh + 6 xương.

## 12 kiểm tra — ngưỡng, đơn vị, cách đo, số đo rig lỗi vs rig tốt

Mỗi hàm trả `{value, unit, threshold, severity, score, badVertices,
badBones, details, fixHint}`. Điểm: 100 = không lỗi; pass 90–100,
warn 60–90, fail 60→0 (vượt fail gấp đôi → 0). Mọi hàm nhận pose/rig
bất kỳ qua tham số thuần (không gắn cứng 1 rig demo) — pha "Extreme Leg
Pose" sau này dùng lại 12 hàm này trên tư thế chân cực hạn.

| # | Kiểm tra (module 90) | Đơn vị | Ngưỡng warn / fail | Cách đo | Rig lỗi | Rig tốt |
|---|---|---|---|---|---|---|
| 1 | Shoulder Collapse — vai xẹp khi giơ tay (`checkShoulderCollapse`) | % thể tích mất | 10 / 20 | Tetra fan vùng vai (module 83) rest vs giơ tay 90°/180°; đỉnh xẹp xuyên tâm > 5 mm vào `badVertices` | LBS 90°: **28,4314% fail, 34,71 điểm, 16 đỉnh**; LBS 180°: **49,3967% fail, 0 điểm** | rest: **0% pass, 100 điểm**; DQS 90°: 11,086% warn (đỡ hơn LBS) |
| 2 | Elbow Pinching — khuỷu bị kẹp (`checkElbowPinching`) | mm | 5 / 15 | Độ xẹp xuyên tâm mặt trong khuỷu (module 83) khi gập 90°/120°; `details.innerSideVertices` = đỉnh xẹp mặt trong | LBS 90°: **14,6447 mm warn, 61,07 điểm, 22 đỉnh (11 mặt trong)**; LBS 120°: **25 mm fail, 20 điểm** | DQS 90°: **0 mm pass, 100 điểm** |
| 3 | Wrist Twisting — cổ tay xoắn (`checkWristTwist`, `checkWristTwistTotal`) | °/đoạn | 60 / 90 | Góc xoắn lớn nhất 1 đoạn (module 84 `measureSegmentTwist`); xoắn dồn 1 đoạn (> 60% tổng) nâng pass→warn | [80, 5]: **80° warn, xoắn dồn 94%**; [100, 5]: **100° fail**; [30, 0]: **pass→warn, điểm kẹp 85** | [20, 20]: **20° pass, chia đều**; tổng 90°/2 đoạn = [45, 45] pass |
| 4 | Hip Collapse — hông xẹp (`checkHipCollapse`) | % thể tích mất | 10 / 20 | Tetra fan vùng hông rest vs giơ chân 90°/ngồi xổm; đỉnh xẹp > 5 mm vào `badVertices` | LBS 90°: **24,3697% fail, 46,89 điểm, 16 đỉnh** | DQS 90°: **9,5023% pass**; rest: **0% pass** |
| 5 | Knee Pinching — gối bị kẹp (`checkKneePinching`) | mm | 5 / 15 | Độ xẹp xuyên tâm mặt sau gối khi gập 90°/120°; `details.backSideVertices` = đỉnh xẹp mặt sau | LBS 120°: **25 mm fail, 11 đỉnh mặt sau** | DQS 90°: **0 mm pass, 100 điểm** |
| 6 | Ankle Distortion — cổ chân biến dạng (`checkAnkleDistortion`) | ° | 15 / 30 | Góc lệch hướng bàn chân rest vs xoay/gập + % giãn vùng cổ chân; giãn ≥ 10% nâng pass→warn, ≥ 20% nâng thành fail; đỉnh dịch chuyển > 10 mm vào `badVertices` | Xoay 35°: **35° fail**; xoay 5° nhưng giãn 24,55%: **fail vì giãn** | Xoay 5°: **5° pass** |
| 7 | Spine Stretching — cột sống giãn quá (`checkSpineStretch`) | % | 5 / 10 | Tổng độ dài đường cột sống (cộng từng đoạn) khi cúi/ngửa/xoay vs rest; đoạn giãn > 5% vào `badBones` | Giãn 12%: **12% fail, cả 3 đoạn lỗi** (rest 0,55 m → 0,616 m) | Giãn 3%: **3% pass**; rest: **0% pass** |
| 8 | Volume Loss — mất thể tích chung (`checkVolumeLoss`, `closedMeshVolume`) | % thể tích mất | 5 / 15 | Thể tích kín (tetra fan từ trọng tâm rest, chung origin cho rest/deformed) toàn mesh + từng vùng; `opts.frames` cho timeline từng frame khi chạy clip | Hộp co 0,9×: **27,1% fail**; vùng khuỷu LBS 90°: **31,2912% fail**; timeline frame tệ nhất = frame 2 (27,1% fail) | Hộp co 0,99×: **2,95% pass**; rest: **0% pass** |
| 9 | Mesh Intersection — mesh tự xuyên nhau (`checkMeshIntersection`) | đỉnh xuyên | 1 / 5 | Đếm đỉnh vùng A trong 2 mm của đỉnh vùng B theo từng cặp vùng (tay–thân, chân–chân, cằm–ngực…); liệt kê cặp vùng + đỉnh xuyên + khoảng cách nhỏ nhất mỗi cặp | 2 cụm cách 1 mm: **6 đỉnh xuyên fail** (3 tay + 3 thân), min 1 mm | 2 cụm cách 100 mm: **0 đỉnh pass**, min 100 mm; ngưỡng 0,5 mm < khoảng cách 1 mm → 0 |
| 10 | Weight Leakage — weight rò (`checkWeightLeakage`) | đỉnh rò | 1 / 10 | Đỉnh có weight ≥ 0,1 ở xương cách đỉnh > 0,25 m (khoảng cách điểm–xương, hoặc điểm–đoạn nếu có `boneSegments`); liệt kê đỉnh/xương rò + weight rò lớn nhất | 12 đỉnh dính farBone 0,5 (cách ~5 m): **12 đỉnh rò fail** | Rig tốt: **0 rò pass, 100 điểm**; weight rò 0,05 < ngưỡng 0,1 → không tính |
| 11 | Unexpected Rotation — xoay bất ngờ (`checkUnexpectedRotation`) | ° vượt giới hạn | 0 / 10 | So góc từng khớp theo từng frame clip với giới hạn sinh lý `PHYSIOLOGICAL_LIMITS_90` (khuỷu 0–145°, gối 0–140°, cổ tay ±70°, cổ chân ±50°, hông −30–120°, vai ±180°, cổ ±60°, cột sống ±40°); cờ frame xoay ngược (âm) / vượt giới hạn | Khuỷu 160° + gối 150° + khuỷu −20°: **3 cờ, vượt max 20° fail** (1 reversed, 2 over-limit) | Clip tốt (khuỷu 90°, gối 30°): **0 cờ pass, 100 điểm** |
| 12 | Bone Influence Errors — lỗi ảnh hưởng xương (`checkBoneInfluence`) | lỗi | 1 / 10 | Đếm đỉnh 0 influence + đỉnh tổng weight ≠ 1 (±0,001) + đỉnh quá 4 influence + xương không ảnh hưởng đỉnh nào; liệt kê từng đỉnh/xương | 1 đỉnh 0 influence + 1 đỉnh tổng 0,6 + 1 đỉnh 5 influence + 1 xương thừa = **4 lỗi warn** | Rig tốt: **0 lỗi pass, 100 điểm**; tổng lệch trong ±0,001 → pass |

## Chạy tổng + sửa tự động (module 91)

- `runAllErrorChecks(rig, clip)`: chạy hết 12 kiểm tra 1 lần, trả bảng kết
  quả + điểm tổng + hạng (A ≥ 90, B ≥ 75, C ≥ 60, D < 60) + tệ nhất.
  Kiểm tra thiếu dữ liệu thì `skipped: true` kèm lý do, không tính vào
  điểm tổng. Đo thật:
  - Rig lỗi (vai/hông LBS 90°, cổ tay [80,5], cổ chân xoay 35°, cột sống
    giãn 12%, thể tích co 0,9×, mesh xuyên 6 đỉnh, 12 đỉnh rò weight,
    clip 3 cờ xoay): **3 pass / 1 warn / 8 fail / 0 skipped — điểm tổng
    54,76/100, hạng D, tệ nhất Unexpected Rotation (fail, 0 điểm)**.
    (Khuỷu/gối pass 0 mm trên rig này là ĐÚNG: gập quanh [0,0,0] trên
    fixture vai là xoay cứng vùng weight 1, không xẹp — xem test-91.)
  - Rig tốt (mọi pose = rest, cổ tay [20,20], clip tốt, weight tốt):
    **12 pass / 0 warn / 0 fail — điểm tổng 99,72/100, hạng A**.
    (Không phải 100: điểm vùng pass giảm dần 100→90 khi giá trị tiến
    tới ngưỡng warn — cổ tay 20° pass nhưng 96,67 điểm.)
  - Rig rỗng `{}`: **12 skipped, điểm tổng null, hạng —**, không crash;
    rig chỉ có mesh rest: 12 skipped; thêm clip tốt → 11 skipped.
- `fixAllFixable(results, context)`: chỉ sửa 3 loại có thuật toán thật
  + đo lại sau sửa bằng đúng hàm kiểm tra module 90 (trước/sau):
  - `fixWeightsInfluence`: normalize tổng weight về 1, cắt về 4 influence
    mạnh nhất, đỉnh 0 influence gán xương gần nhất. Đo thật: **4 lỗi →
    2 lỗi** (đỉnh 0 gán xương a; đỉnh tổng 0,6 → 0,5/0,5; đỉnh 5
    influence → 4×0,25; còn lại 2 xương thừa `e` + `unusedBone` — không
    sửa tự động được bằng weight). Không đủ dữ liệu (thiếu
    bonePositions/vertexPositions) thì đỉnh 0 influence giữ nguyên, ghi
    `untouchedZeroVertices`.
  - `fixClipRotation`: clamp góc từng frame về giới hạn sinh lý. Đo thật:
    **3 góc clamp (khuỷu 160°→145°, −20°→0°, gối 150°→140°), đo lại
    0 cờ pass**.
  - `fixWeightLeakage`: xóa influence rò + normalize lại. Đo thật:
    **xóa 12 influence rò, đo lại 0 rò pass**.
  - Tổng trên rig lỗi: **điểm 2 loại sửa được 24 → 100 (+76)**;
    **7 loại lỗi còn lại chỉ trả hướng dẫn sửa tay** (vai, cổ tay, hông,
    cổ chân, cột sống, thể tích, xuyên nhau); khuỷu/gối pass nên không
    nằm trong danh sách. Rig tốt: fixed rỗng, unfixed rỗng. Thiếu
    context: fixed rỗng, unfixed ghi rõ lý do thiếu dữ liệu.
  - Input không bị mutate (weights/clip gốc giữ nguyên sau mọi fix).
- `exportErrorReport(results, {format})`: `text` (mặc định) = báo cáo
  đọc được 40 dòng trên rig lỗi (đủ 12 dòng kiểm tra + điểm tổng + tệ
  nhất + hướng dẫn sửa từng loại); `json` = object thuần deep copy
  (đủ 12 kiểm tra, điểm tổng 54,76); format lạ throw.

## 9 loại KHÔNG sửa tự động được (chỉ hướng dẫn tay)

Vai xẹp, khuỷu kẹp, cổ tay xoắn, hông xẹp, gối kẹp, cổ chân biến dạng,
cột sống giãn, mất thể tích chung, mesh tự xuyên nhau — cần corrective
shape / DQS / chia lại xoắn / stretch clamp / sửa clip bằng tay (xem
`fixHint` từng kiểm tra, trỏ đúng module 83–86). Không bịa thuật toán
sửa cho 9 loại này. Clamp góc xoay (loại 11) chỉ sửa triệu chứng, không
sửa nguyên nhân map trục sai khi retarget (ghi trong fixHint).

## Giới hạn còn lại (nói trước)

- Thể tích vùng khớp đo bằng tetra fan (module 83) là proxy mảnh hở:
  tỉ lệ giữ thể tích mới là số so sánh chính; số cm³ tuyệt đối chỉ có
  nghĩa trên cùng fixture/vùng. DQS 90° vai vẫn mất 11,086% (warn) dù
  xẹp xuyên tâm = 0 mm — phần mất này là artifact của proxy khi tam
  giác xoay quanh origin quạt, không phải xẹp thật; vì vậy test-90 lấy
  rest (0%) làm rig tốt cho vai, DQS chỉ dùng để chứng minh "đỡ hơn LBS".
- `checkMeshIntersection` kiểm theo KHOẢNG CÁCH ĐỈNH (đỉnh A trong 2 mm
  của đỉnh B), KHÔNG phải giao tam giác–tam giác đầy đủ: 2 tam giác có
  thể giao nhau mà không đỉnh nào gần nhau; mesh thưa thì giảm
  penetrationMm sẽ báo sót. Độ phức tạp O(n·m) theo cặp vùng.
- `checkWeightLeakage` đo khoảng cách đỉnh–ĐIỂM xương (hoặc đoạn xương
  nếu có `boneSegments`); xương cong/nhiều đoạn thì chỉ là xấp xỉ.
- `checkUnexpectedRotation` chỉ kiểm góc từng khớp theo bảng sinh lý;
  khớp tên lạ không có trong bảng thì bỏ qua (ghi `skippedBones`), không
  kiểm phối hợp nhiều khớp cùng lúc.
- `checkVolumeLoss`: giá trị âm = thể tích TĂNG (phồng), không tính là
  mất (severity pass); muốn cờ cả phồng quá thì dùng module 84
  (overshootPct). Mesh hở vẫn so được trước/sau nhưng số tuyệt đối là
  proxy — test dùng hộp KÍN cho số toàn thân chính xác.
- `fixWeightsInfluence` cắt influence thừa có thể làm 1 xương thành
  "thừa" (vd xương `e` sau khi bị cắt khỏi đỉnh duy nhất dùng nó) — lỗi
  influence còn lại sau sửa là xương thừa, cần user quyết giữ hay xóa
  xương, không tự xóa.
- Chưa nối UI/viewport: `badVertices`/`badBones` trả sẵn để integrator
  tô màu; chưa kiểm trên trình duyệt thật / điện thoại thật (module
  thuần Node, không cần browser).
- Không sửa `Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md`, không
  sửa module khác, không đẩy GitHub (theo ràng buộc pha).
