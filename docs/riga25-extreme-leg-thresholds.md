# RIGA 2.5 — Sửa ngưỡng/hình học cửa sổ Extreme Leg Pose (module 99) trên rig import

Vòng sửa sau chẩn đoán `~/workspace/.shot-riga25/REPORT.md` (đo thật bằng
`probe-import.mjs` / `probe-fixture.mjs`). **Ngưỡng số giữ nguyên hoàn toàn**
— chỉ sửa hình học đo + điều kiện đủ dữ liệu + tích hợp nút 99. Không sửa
module 96/98, không sửa double-count module 27/29 (ngoài phạm vi vòng này).

## 1. Chẩn đoán → sửa (bảng fix)

| # | Kiểm tra / chỗ sửa | Vấn đề (đo thật) | Sửa (công thức / hành vi) | File |
|---|---|---|---|---|
| A | `weightLeakage` (90) | Đo tới ĐIỂM xương (nút 99 không truyền `boneSegments`); weight thật CesiumMan vẫn fail 809/3.273 đỉnh | Luôn đo tới ĐOẠN xương khi có `boneSegments`; đoạn terminal kéo dài theo hướng xương tới extent mesh: `tail = head + dir × min(p99_proj, 2 × L_bone)` (p99 projection của đỉnh thuộc xương, cáp 2×L để 1 đỉnh rò thật không kéo đoạn vô hạn; chỉ kéo dài, không rút ngắn). Đoạn terminal ngược hướng (vertex mass ở phía ngược, p50 < 0, có đỉnh gần head ≤ 0,25 m) thì lật hướng rồi kéo dài. Kết quả: 809 → **4 đỉnh WARN score 80** | `js/riga2/90-error-checks.js` (`extendBoneSegments`, `normalizeBoneSegment`, `checkWeightLeakage`); `fixWeightLeakage` (91) đo lại bằng cùng luật |
| B | Điều kiện đủ dữ liệu (90/91) | Vùng 0 đỉnh vẫn trả 100% mất / 0 mm (pass rỗng, fail giả) | Vùng thể tích (shoulder/hipCollapse): skip khi **0 tam giác**; vùng xuyên tâm (kneePinching/ankleDistortion): skip khi **< 10 đỉnh** (`MIN_REGION_VERTICES_90 = 10`). Trả `skipped` + ghi chú "không đủ đỉnh trong vùng", không tính vào `totalScore` | `90-error-checks.js`, `91-error-fixes.js` (`requireRegionData`) |
| C | `ankleDistortion` (90) | Stretch ≥ 20% ép severity fail, score đúng 50 (kề ranh nghiêm trọng < 50) dù góc lệch = 0° (deepLunge CesiumMan 0° vẫn fail chỉ vì stretch 41,79%) | Tách stretch thành điểm thành phần riêng: `details.stretchSeverity` (fail ≥ 20%, warn ≥ 10%, pass còn lại); stretch ≥ 10% chỉ nâng pass → warn (score tối đa 85), **không bao giờ** đặt score = 50 hay ép fail. Ngưỡng góc giữ 15°/30° | `90-error-checks.js` |
| D | `volumeLoss` (90) | Tetra-fan trên mesh hở cho số vô nghĩa (CesiumMan −507% vẫn pass 100 vì value ≤ 0 → pass) | Kiểm mesh kín (watertight: mọi cạnh xuất hiện đúng 2 lần) trước khi đo; mesh hở → severity tối đa warn (fail → warn, score kẹp [60, 85]; pass → warn, score tối đa 85) + `openMeshNote = 'mesh hở — số chỉ tham khảo'`. Mesh kín giữ ngưỡng 5%/15% | `90-error-checks.js` |
| E1 | Nút 99 (`Rigapro.html`) | Dựng rig thiếu `regions`, `spine`, `intersectionPairs`, `boneNames`, `bonePositions`, `boneSegments` → 7/12 skipped | `importRig99()`: truyền đủ 6 trường; đo trên mesh **toàn thân gộp** mọi part (Robot: 7.214 đỉnh thay vì Torso 1.344); `regions`/`spine`/`pairs`/`boneSegments` từ skeleton thật | `Rigapro.html` (`mergedMeshData24x`, `importRig99`) |
| E2 | Skeleton thật | Lệch khung profile 1,8 m ↔ import 1,507 m (lệch tâm khớp 96–508 mm) + hoán L/R | Tâm vùng đo + `bonePositions` từ skeleton THẬT của GLB đã chuẩn hoá: scale theo cao mesh thật, L/R theo vị trí X thật của xương GLB; xương profile không có trong GLB thì lấy vị trí profile đã scale. Binding module 29 dùng skeleton TƯƠNG ĐỐI (tránh double-count 27/29); vị trí tuyệt đối chỉ dùng cho regions/spine/segments | `Rigapro.html` (`canonicalSkeleton24x`, `mergedWeights24x`) |
| E3 | `canonicalBoneName` (19) | Map 0/19 xương CesiumMan (`leg_joint_L_1`, `Skeleton_torso_joint_1`…) | Thêm alias CesiumMan (19/19 map được); thêm alias `torso1`/`torso2` → `spine` (xem §4 — three.js GLTFLoader đổi `Torso` → `Torso_1`) | `js/riga2/19-retarget.js` |
| E4 | Verdict (99) | Chỉ có ĐẠT / KHÔNG ĐẠT; thiếu dữ liệu vẫn bị kết KHÔNG ĐẠT | Thêm trạng thái thứ 3 **CHƯA ĐỦ DỮ LIỆU**: skipped > 0 và không có severe → `CHƯA ĐỦ DỮ LIỆU` (per-pose + overall); UI hiện `ranCount/12` + `complete` + ngưỡng đang dùng + cách chuẩn hoá (vd "ngưỡng đã chuẩn hóa theo cao 1,576 m") | `js/riga2/99-extreme-leg-pose.js`, nút 99 trong `Rigapro.html` |
| E5 | Đo nhiễm pose viewport (phát hiện khi kiểm trình duyệt, §4) | Bấm "Deep Squat" rồi "Chạy kiểm" → CesiumMan đo 9/12 + 1 fail (khung squat ↔ mesh rest lệch nhau); Robot cao mesh 4,534 m thay vì 4,461 m | `importRig99()` tự đưa rig viewport về rest pose trước khi đo (`resetRigToRest24x`: trả lại quaternion + vị trí local đã lưu lúc nạp vào `boneRest`/`boneRestPos`, dừng clip đang phát, `updateMatrixWorld`); UI ghi rõ số xương đã reset | `Rigapro.html` (`resetRigToRest24x`, `boneRestPos`, 2 site lưu rest pose lúc nạp) |

**Quyết định diễn giải (lệch chữ nhiệm vụ, đã ghi rõ):** nhiệm vụ B viết
"regionVertexCount < 10 (hoặc 0 tam giác với kiểm tra thể tích) → skipped".
Áp đúng chữ cho kiểm tra thể tích sẽ làm fixture tốt bị skip shoulder
(4 đỉnh nhưng 2 tam giác) → 11/12 chạy, verdict CHƯA ĐỦ DỮ LIỆU, trái
tiêu chí đạt "fixture tốt vẫn 10/10 ĐẠT (99,41–99,98)". Đã áp: kiểm tra
thể tích gate theo **0 tam giác**, kiểm tra xuyên tâm gate theo **< 10
đỉnh** — đơn vị dữ liệu có ý nghĩa của từng loại kiểm tra. Fixture tốt
giữ nguyên số tuyệt đối (xem §2), trường hợp Robot variant-C (vùng 0 tam
giác) vẫn skip đúng.

**Ngưỡng KHÔNG đổi** (module 90 `THRESHOLDS_90`): shoulder/hipCollapse
10%/20%; elbow/kneePinching 5/15 mm; wristTwist 60°/90°; ankleDistortion
15°/30° (+ stretch thành phần riêng, §C); spineStretch 5%/10%;
volumeLoss 5%/15%; meshIntersection 1/5 đỉnh (2 mm); weightLeakage 1/10
đỉnh (0,25 m + weight ≥ 0,1); unexpectedRotation 0°/10°; boneInfluence
1/10 lỗi. Score 100→90→60→0; severe = fail VÀ score < 50.

## 2. Trước / sau (đo lại bằng đúng script chẩn đoán + trình duyệt)

**Fixture** (`probe-fixture.mjs`, không đổi sau sửa — số tuyệt đối giữ nguyên):

| Fixture | Trước | Sau |
|---|---|---|
| Tốt (DQS) | 10/10 ĐẠT, 99,41–99,98 | **10/10 ĐẠT, 99,41–99,98 (y hệt)** |
| Xấu (LBS + collapse 50%) | 0/10, squat 74,92 | **0/10, squat 74,92 (y hệt; hip 44,673% / knee 58,2288 mm / vol 22,7496% vẫn fail nặng)** |

**CesiumMan import** (mesh toàn thân thật 3.273 đỉnh, cao 1,507 m, scale
0,837; skeleton thật 19/21 map được; weight thật 3.273/3.273 đỉnh):

| Tư thế | Trước (variant A) | Sau (Node = trình duyệt, khớp từng con số) |
|---|---|---|
| deepSquat | 76,00 (3P/1W/1F/7S) | **93,67 ĐẠT (8P/4W/0F/0S, 12/12)** |
| highKick | 75,75 (3P/1W/1F/7S) | **94,33 ĐẠT (8P/4W/0F/0S, 12/12)** |
| sideSplit | 76,00 (3P/1W/1F/7S) | **95,67 ĐẠT (9P/3W/0F/0S, 12/12)** |
| frontSplit | 74,10 (3P/1W/1F/7S) | **94,25 ĐẠT (8P/4W/0F/0S, 12/12)** |
| kneelOne | 76,00 (3P/1W/1F/7S) | **94,06 ĐẠT (8P/4W/0F/0S, 12/12)** |
| kneelBoth | 76,00 (3P/1W/1F/7S) | **94,06 ĐẠT (8P/4W/0F/0S, 12/12)** |
| sitFloor | 76,00 (3P/1W/1F/7S) | **93,67 ĐẠT (8P/4W/0F/0S, 12/12)** |
| tiptoe | 71,89 (2P/2W/1F/7S) | **94,91 ĐẠT (8P/4W/0F/0S, 12/12)** |
| deepLunge | 76,00 (3P/1W/1F/7S) | **94,09 ĐẠT (8P/4W/0F/0S, 12/12)** |
| crossLegs | 76,00 (3P/1W/1F/7S) | **95,39 ĐẠT (9P/3W/0F/0S, 12/12)** |
| **Tổng** | **0/10 KHÔNG ĐẠT** | **10/10 ĐẠT, 12/12 chạy, 0 skipped** |

Warn còn lại trên CesiumMan (không severe, đúng bản chất file): weightLeakage
4 đỉnh score 80 (2 vai, maxLeakW 0,1042 sát ngưỡng 0,1); volumeLoss warn 85
mọi tư thế (mesh hở — số chỉ tham khảo); kneePinching warn 5,7–10,7 mm
(DQS pinching thật trên mesh thật); boneInfluence warn 2 lỗi (`hand_L`/
`hand_R` không có khớp trong GLB); ankleDistortion 0,72–1,04° (trước đây
0,001–0,35° và giống hệt mọi tư thế — artifact khung sai).

**RobotExpressive import** (mesh toàn thân gộp 19 part, 7.214 đỉnh, cao
4,461 m, scale 2,478; skeleton thật 16/21 map được từ 43 xương GLB; weight
thật 1.108/7.214 đỉnh — chỉ tay có skin, còn lại bind distance):

| Tư thế | Trước (variant A) | Sau (Node = trình duyệt) |
|---|---|---|
| deepSquat | 72,67 (3P/1W/1F/7S) | **87,75 KHÔNG ĐẠT (8P/2W/1F/1S, 11/12)** |
| highKick | 72,67 (3P/1W/1F/7S) | **89,43 KHÔNG ĐẠT (9P/1W/1F/1S, 11/12)** |
| sideSplit | 72,67 (3P/1W/1F/7S) | **87,37 KHÔNG ĐẠT (8P/2W/1F/1S, 11/12)** |
| frontSplit | 72,67 (3P/1W/1F/7S) | **86,41 KHÔNG ĐẠT (8P/1W/2F/1S, 11/12)** |
| kneelOne | 72,67 (3P/1W/1F/7S) | **82,64 KHÔNG ĐẠT (7P/3W/1F/1S, 11/12)** |
| kneelBoth | 72,67 (3P/1W/1F/7S) | **81,68 KHÔNG ĐẠT (7P/2W/2F/1S, 11/12)** |
| sitFloor | 72,67 (3P/1W/1F/7S) | **79,38 KHÔNG ĐẠT (7P/2W/2F/1S, 11/12)** |
| tiptoe | 72,67 (3P/1W/1F/7S) | **89,49 KHÔNG ĐẠT (9P/1W/1F/1S, 11/12)** |
| deepLunge | 72,67 (3P/1W/1F/7S) | **80,66 KHÔNG ĐẠT (7P/2W/2F/1S, 11/12)** |
| crossLegs | 72,67 (3P/1W/1F/7S) | **85,50 KHÔNG ĐẠT (8P/2W/1F/1S, 11/12)** |
| **Tổng** | **0/10 KHÔNG ĐẠT** | **0/10 KHÔNG ĐẠT — 11/12 chạy, severe duy nhất là weightLeakage** |

Robot KHÔNG ĐẠT là kết quả đúng và trung thực, không phải lỗi đo còn sót:
file **không có skin thật** (chỉ 2 tay có skin) nên 6.106/7.214 đỉnh mang
weight bind-distance tổng hợp, và robot cao 4,461 m với đầu rộng 2,6 m —
đỉnh đầu/ngực cách đoạn xương gần nhất > 0,25 m dù weight nào (histogram rò:
head 1.922, chest 1.642, neck 1.390, shoulder ~900 mỗi bên, maxLeakW 1,0;
tổng 3.983 đỉnh, score 0). Luật tuyệt đối 0,25 m không thể pass trên file
này nếu không nới ngưỡng — vòng này từ chối nới. Ankle skipped thật (chỉ
6 đỉnh trong vùng cổ chân bán kính 0,1 m — mesh thưa trên robot 4,46 m).
Hip/knee/ankle-angle nay đo có ý nghĩa (hip fail 30–37% ở kneelBoth/
sitFloor/deepLunge là DQS collapse thật của bind distance, không còn đảo
ngược với góc gập).

Bảng 10 tư thế × 12 kiểm tra đầy đủ: Node `~/workspace/.shot-riga25/
out-after.txt`; trình duyệt `~/workspace/.shot-riga25/browser/
panel99-{robot,cesium}-rest.txt` (khớp Node từng con số).

## 3. Test

| Suite | Kết quả |
|---|---|
| `tests/test-99b-extreme-leg-thresholds.mjs` (mới, 17 check: terminal extension + flip, ground truth CesiumMan ≤ 10 đỉnh, alias CesiumMan 19/19, alias `Torso_1` → spine, region rỗng → skipped, mesh hở volumeLoss tối đa warn, ankle stretch tách khỏi fail góc, verdict 3 trạng thái, hồi quy fixture) | **17 passed, 0 failed** |
| `tests/test-90-error-checks.mjs` (ankle stretch nay expect warn 85, không score 50) | 23 passed, 0 failed |
| `tests/test-91-error-fixes.mjs` (rigBad 58,8; rigGood 98,47 — volumeLoss mesh hở → warn) | 13 passed, 0 failed |
| `tests/test-99-extreme-leg-pose.mjs` (không đổi) | 21 passed, 0 failed |
| `tests/run-tests.mjs` | **125 passed, 0 failed, 0 skipped** |
| `tests/verify-final.mjs` | **23 passed, 0 failed** |
| Toàn bộ `tests/test-*.mjs` (53 file, chỉ đếm dòng tổng kết cuối mỗi file) | **1.937 passed, 0 failed, 2 skipped (CDN)** — baseline 1.920 + 17 check mới của test-99b (test-99b chạy cả hồi quy test-99 + test-90 trong subprocess) |
| `node --check` mọi module sửa + test mới | OK |

Trình duyệt headless VM (`~/workspace/.shot-riga25/probe-riga25-browser.mjs`,
bản copy repo vendored three.js 0.187.0 local vì VM chặn CDN): ENGINE READY,
import RobotExpressive 43 xương/14 clip + CesiumMan 19 xương/1 clip, **0
pageerror**, 1 console error duy nhất `ERR_TUNNEL_CONNECTION_FAILED` (1
resource CDN bị VM chặn — cùng loại với ghi chú Google Fonts vòng 2.4,
không ảnh hưởng chạy vì three.js đã vendored local). Nút 99 chạy 2 lần mỗi
file (rest, rồi sau khi áp Deep Squat): **output giống hệt nhau** (rest ==
after-pose, kiểm bằng diff file panel) — chứng minh reset rest pose hoạt
động. Lần chạy cuối bị ngắt bởi restart runtime ở bước chụp ảnh cuối cùng
(chỉ thiếu `shot-desktop-final.png` + `report.json` của lần đó); lần chạy
đầy đủ trước đó ghi `report.json` 15/15 bước PASS, 0 pageerror, và mọi
file panel/screenshot của lần cuối đều đã ghi đủ + khớp Node từng con số.
Ảnh đã tự xem:
`~/workspace/.shot-riga25/browser/shot-{robot,cesium}-squat-viewport.png`
(tư thế squat áp lên viewport: gối L/R 140°, hông L 115°, cổ chân L −35°),
`shot-{robot,cesium}-panel99.png` (output panel 99 đọc được: verdict +
meta mesh/skeleton/weight + ngưỡng + dòng reset rest pose).

## 4. Hai lỗi phát hiện thêm khi kiểm trình duyệt (không có trong chẩn đoán ban đầu)

1. **Đo nhiễm pose viewport (§E5):** nút 99 đọc `matrixWorld` của part gắn
   xương + `getWorldPosition` của skeleton ở pose HIỆN TẠI, trong khi nó
   phải đo trên rest rig. Lần probe đầu (áp squat trước khi chạy kiểm):
   CesiumMan 9/12 chạy + 1 fail (tổng 82,96–85,74), Robot cao mesh 4,534 m.
   Đã sửa bằng reset rest pose trong `importRig99()`; sau sửa rest ==
   after-pose (output giống hệt nhau) và số khớp Node.
2. **three.js GLTFLoader đổi tên xương:** tên GLB thô `Torso` (xương) bị
   đổi thành `Torso_1` trong trình duyệt (trùng tên với 2 mesh node
   `Torso`; `.` cũng bị bỏ: `Foot.L` → `FootL`). Node probe đọc tên thô
   nên map đủ 16/21, trình duyệt chỉ 15/21 (mất `spine`, rơi về vị trí
   profile scale — tổng Robot lệch tới ~4 điểm ở frontSplit). Đã thêm alias
   `torso1`/`torso2` → `spine` (module 19) + test hồi quy trong test-99b.
   Sau sửa: trình duyệt 16/21, khớp Node từng con số. Probe Node
   (`probe-after.mjs`) nay mô phỏng đúng việc đổi tên của three.js.

## 5. Giới hạn còn lại (nói thật)

- **RobotExpressive 0/10 KHÔNG ĐẠT** — do file không có skin thật +
  tỉ lệ khổng lồ so với ngưỡng tuyệt đối 0,25 m (§2). Muốn Robot ĐẠT cần
  hoặc skin thật, hoặc quyết định riêng về ngưỡng theo tỉ lệ (vòng này
  từ chối nới ngưỡng).
- **Bán kính vùng đo vẫn tuyệt đối** (ankle 0,1 m, knee 0,12 m, hip
  0,18 m): trên robot 4,46 m, vùng ankle chỉ có 6 đỉnh → skipped. Scale
  bán kính theo cao mesh là hướng sửa tiếp theo nếu coordinator muốn
  (chưa làm — ngoài nhiệm vụ giao).
- **elbowPinching KHÔNG gate** (nhiệm vụ B chỉ liệt kê 4 kiểm tra) — cùng
  lỗi vùng rỗng vẫn còn với elbow.
- **Flip heuristic** trong `extendBoneSegments` là heuristic dựa trên dữ
  liệu (p50/p99 + đỉnh gần head), bảo thủ nhưng vẫn là heuristic.
- **Double-count module 27/29 KHÔNG sửa** (theo nhiệm vụ); **module 96/98
  không động**.
- **Chưa kiểm trên điện thoại thật / GitHub Pages** (chưa đẩy). Ảnh
  viewport squat trong probe headless bị zoom sát dù đã bấm Frame All —
  khung hình camera sau import trên VM chưa fit đẹp; tư thế đã áp đúng
  (7 xương, góc khớp đúng) nhưng ảnh chưa thấy toàn thân. Cần user kiểm
  lại framing trên điện thoại sau khi đẩy.
- Verdict "CHƯA ĐỦ DỮ LIỆU" chỉ xuất hiện khi skipped > 0 và không có
  severe; Robot có severe (weightLeakage) nên vẫn KHÔNG ĐẠT dù ankle
  skipped — đúng luật đã định.

## 6. File đổi (manifest đẩy — CHƯA ĐẨY)

`~/workspace/.push-manifests/blendernew-riga25.paths` (NUL-delimited,
text-only): `Rigapro.html`, `js/riga2/90-error-checks.js`,
`js/riga2/91-error-fixes.js`, `js/riga2/19-retarget.js`,
`js/riga2/99-extreme-leg-pose.js`, `tests/test-90-error-checks.mjs`,
`tests/test-91-error-fixes.mjs`, `tests/test-99-extreme-leg-thresholds.mjs`,
`tests/test-99b-extreme-leg-thresholds.mjs` (mới),
`docs/riga25-extreme-leg-thresholds.md` (mới), `README_RIGA2.md`.
FEATURE_MAP.md không đổi (module 99 ngoài 2.060; tổng 2.060 giữ nguyên,
kiểm bằng `python3 sweep-2.4.py` verify-only).
