# RIGA 2.4 — Da Blend (Skin Blend) mở rộng (module 83–86)

Pha da blend vượt ngoài 2.060 mục FEATURE_MAP (tổng 2.060 giữ nguyên).
Module 83–86 là ES module thuần (không DOM, không three, không side-effect,
không fetch/localStorage), làm việc trên dữ liệu mesh thuần kiểu module 28/29
— mọi hàm trả dữ liệu MỚI, không mutate input. Dùng lại (import) module 29
(LBS/DQS, volume, twist, corrective) và module 83/85 nội bộ pha này; KHÔNG
sửa module 29, 80–82 hay module nào khác. Chưa nối UI: integrator nối tab
RIGA 2.3 sau.

## Kết quả test

| Suite | Kết quả |
|---|---|
| `tests/test-83-84-skin.mjs` (mới) | **18 passed, 0 failed** |
| `tests/test-85-86-corrective-slide.mjs` (mới) | **17 passed, 0 failed** |
| Hồi quy liên quan `tests/test-28-29-b.mjs` | 42 passed, 0 failed |
| Hồi quy liên quan `tests/test-80-weight-blend.mjs` | 13 passed, 0 failed |
| Hồi quy liên quan `tests/test-81-82-weight-layers.mjs` | 21 passed, 0 failed |
| `tests/verify-final.mjs` | **23 passed, 0 failed** |
| Harness đầy đủ `tests/run-tests.mjs` | **89 passed, 0 failed, 0 skipped** |
| `node --check` 4 module mới + 2 test mới | OK |

Chạy: `node tests/test-83-84-skin.mjs`, `node tests/test-85-86-corrective-slide.mjs`.

## Fixture đo (dùng chung cả 2 test)

Ống tay/chân 9 vòng × 8 đỉnh = 72 đỉnh, bán kính 0,05 m, dài 0,6 m;
weight trộn mượt qua khớp (wChild = clamp((0,1 − s)/0,2)); vùng khớp đo
bán kính 0,12 m (64 tam giác). Khuỷu: tay dọc X, trục bản lề Z. Gối: chân
dọc Y, trục bản lề X (đúng CONTRACT). Thể tích vùng khớp rest: **942,809 cm³**.
Đối chứng 0° (cả khuỷu/gối, cả LBS/DQS): giữ thể tích 1,000, xẹp 0 mm,
dịch chuyển 0 mm, trượt 0 mm, giãn 0%, 0 cảnh báo.

## Module 83 — `js/riga2/83-skin-compare.js`: so sánh LBS vs DQS thật

| Hàm | Làm gì | Số đo (fixture ống, khuỷu) |
|---|---|---|
| `buildBendPoseMatrices(bindPose, {jointPos, axis, angleDeg, rotatedBones})` | Ma trận pose khi gập 1 khớp: xương hạ lưu xoay quanh khớp, còn lại giữ bind pose | Góc 0 = bind pose (sai số < 1e-9); gập 90° cổ tay (−0,3, 0,05, 0) → (−0,05, −0,3, 0) đúng phép xoay Z |
| `measureJointVolume(positions, indices, jointPos, radius)` | Thể tích vùng khớp bằng tetra fan từ tâm khớp (proxy, so được trước/sau trên cùng tập tam giác) | Rest 942,809 cm³, 64 tam giác (r = 0,12 m) |
| `measureRadialCollapse(rest, deformed, jointPos, axis, radius)` | Độ xẹp xuyên tâm tới trục bản lề từng đỉnh (mm) | LBS 90°: max **14,809 mm**, mean 6,8608 mm; DQS 90°/120°: **0 mm** |
| `compareSkinning(meshData, binding, poseMatrices, joint)` | So LBS vs DQS cùng pose: thể tích, tỉ lệ giữ, xẹp max/mean, dịch chuyển, ops | **90°: LBS giữ 71,9% (677,644 cm³), DQS giữ 97,14% (916,114 cm³)**; **120°: LBS giữ 58,11%, xẹp 25 mm; DQS giữ 100,85%** (nhỉnh hơn 1 do DLB); better = dqs; volumeAdvantage 25,24% (90°), 42,74% (120°) |
| `compareBendAngles(meshData, binding, bend, [0,90,120])` | Gập từng góc rồi so | 3 kết quả; xẹp LBS tăng đơn điệu 0 < 14,809 < 25 mm; mọi góc better = dqs |
| `skinCompareSummary(result)` | Tóm tắt 1 dòng cho UI/log | 120°: "DQS giữ 100,85% thể tích, xẹp max 0 mm \| LBS giữ 58,11%, xẹp max 25 mm" |
| Gối 90° (chân dọc Y, trục X) | Cùng fixture đổi trục | Số đo khớp hệt khuỷu 90°: LBS 71,9% / 14,809 mm, DQS 97,14% / 0 mm |

## Module 84 — `js/riga2/84-volume-twist.js`: giữ thể tích + phân bổ xoắn

| Hàm | Làm gì | Số đo (LBS khuỷu 90°, đã mất 28,10% thể tích) |
|---|---|---|
| `bulgeFactorForBend(angleDeg, amount)` | Hệ số bù scale xuyên tâm 1/cos(θ/2), amount 0–1 | 90° amount 1 = **1,4142**; amount 0 = 1; 120° = 2,0; collapseFactor 90° = 0,7071 |
| `compensateJointVolume(deformed, rest, indices, joint, angleDeg, {amount})` | Bù xẹp cho vị trí đã deform + đo thể tích trước/sau bù | amount 0: restored **0%**; amount **0,3**: restored **67,55%**, preservedAfter 0,9088, overshoot 0; amount **1: bù quá tay — restored 255,47%, vượt rest 43,69%** (sau bù 1.355,262 cm³ > rest 942,809 cm³) |
| `measureVolumePreservation(rest, deformed, indices, jointPos, radius)` | Tỉ lệ giữ thể tích vùng khớp | LBS 90°: preservedRatio 0,719, lostPct **28,10%**; đối chứng 0% |
| `measureTwistDistribution(totalTwistDeg, segments, {mode, enabled})` | Góc xoắn từng đoạn + thống kê đều/dồn | 90°/3 linear: **[30, 30, 30]**, sum 90, maxDeviation 0, even, không dồn; smooth: **[0, 30, 60]**, concentrated (60° > 60% tổng); easeIn: [0, 18, 72] |
| `createTwistChain(chain, totalTwistDeg, segments, opts)` | Chuỗi xương twist (mô tả xương + góc từng đoạn) | lowerArm 90°/3: `lowerArm_twist_1..3`, góc [30, 30, 30]; tắt (enabled=false) → góc [0, 0, 0] nhưng vẫn liệt kê xương |
| `compareTwistModes(totalTwistDeg, segments)` | So 4 mode chia xoắn | 90°/3: mostEvenMode = **linear** (maxDeviation 0) |
| `measureSegmentTwist(angles)` | Thống kê góc từng đoạn đã đo | [30,30,30] không dồn; [90,0,0] concentrated = true, max 90° |
| 1 đoạn / tắt | Đối chứng | segments=1 → [90] dồn hết 1 khớp; enabled=false → [0,0,0], sum 0 |

## Module 85 — `js/riga2/85-corrective-shapes.js`: corrective blend shapes

| Hàm | Làm gì | Số đo (corrective khuỷu 90°, ref = vị trí DQS cùng pose) |
|---|---|---|
| `createCorrectiveShape(opts)` | Shape thuần: name/joint/bone/pose/angleDeg/deltaPositions/enabled/amount/driver | Mặc định enabled + amount 1, driver 0 → angleDeg; amount kẹp 0–1; thiếu bone / angleDeg ≤ 0 / delta sai dạng -> throw |
| `correctivePresetsForJoint(joint)` | Shape mẫu theo khớp (delta rỗng, điền sau) | elbow: 2 shape lowerArm_L/R, trigger 120°; knee: 2 shape; khớp lạ -> [] |
| `detectCorrectiveNeeds(poses, opts)` | Gợi ý shape khi gập > 70° (bọc module 29) | 90° -> 1 gợi ý, severity low, collapseFactor 0,7071; 100° -> medium; 120° -> high; 50° -> [] |
| `buildCorrectiveFromDeformation(deformed, reference, opts)` | delta = (reference − deformed) × strength trong vùng khớp, lọc < minDeltaMm | LBS 90° ref DQS: **22 đỉnh**, maxDelta **15,2102 mm**, meanDelta 12,7251 mm; ngưỡng minDeltaMm 20 mm -> 0 đỉnh |
| `applyCorrectiveShapes(positions, shapes, poseAngles)` | Áp shape enabled theo activation = góc hiện tại / góc trigger × amount | Góc 90° -> activation 1, 22 đỉnh đổi, totalMaxDelta 15,2102 mm; góc 45° -> activation 0,5 |
| `measureCorrectiveEffect(reference, before, after, jointPos, radius)` | Lệch đỉnh so với reference trước/sau corrective (mm) | Trước **15,2102 mm** -> sau **0,0005 mm**, improvement **99,9968%** (40 đỉnh vùng khớp); amount 0,5 -> improvement đúng 50%, còn 7,6052 mm |
| `toggleCorrectiveShape` / `setCorrectiveAmount` | Bật/tắt, mức 0–1 (trả bản copy, không mutate) | Tắt -> 0 đỉnh đổi, applied rỗng; amount 1,5 -> 1; −1 -> 0 |
| `serializeCorrectiveShapes` / `deserializeCorrectiveShapes` | JSON round-trip để project lưu (không localStorage) | Round-trip giữ nguyên name/bone/angleDeg/deltaPositions/amount/enabled; JSON sai / không phải mảng -> throw |
| `poseSpaceDeformationForShapes(shapes, poseAngles)` | Delta gộp theo pose (bọc module 29, chỉ shape enabled) | Góc 90°: 22 đỉnh, delta = đúng delta shape; góc 0 / shape tắt -> {} |

## Module 86 — `js/riga2/86-skin-slide-stretch.js`: trượt/kéo + so sánh trực quan

| Hàm | Làm gì | Số đo (fixture ống, khuỷu) |
|---|---|---|
| `measureSkinSlide(base, deformed, jointPos, boneAxis, radius)` | Độ trượt từng đỉnh = thành phần dọc trục của (deformed − base), mm | LBS-vs-DQS **90°: max 14,8942 mm**, mean 4,4282 mm; **120°: max 25,4715 mm** (tăng theo góc); đối chứng 0 mm. base = rest thì gồm cả chuyển động rigid; base = DQS/rigid thì chỉ còn trượt do biến dạng |
| `applySkinSlide(positions, {jointPos, axis, bendAngleDeg, amount, radius, falloff})` | Trượt da dọc trục chi khi gập (mô hình: θ × khoảng cách dọc trục × SLIDE_K = 0,1) | Gập 90° amount 1: max **9,7993 mm**, 32 đỉnh đổi; đo lại sau khi áp = 9,7993 mm; amount 0 -> 0 đỉnh đổi |
| `axialExtent` / `measureLimbStretch(rest, deformed, head, tail)` | % giãn chi theo độ dài hình chiếu dọc trục | Chi rest 0,6 m; kéo 1,2× -> **giãn 20%** (0,72 m); đối chứng 0% |
| `applyStretchClamp(positions, rest, head, tail, maxStretchPct)` | Nén dọc trục về đúng giới hạn giãn | 20% clamp về **đúng 10%** (clamped=true); giãn 5% <= giới hạn 10% -> không clamp, giữ 5% |
| `comparePosesSideBySide(meshData, binding, pose, joint, shapes, poseAngles)` | 4 biến thể LBS/DQS × có/không corrective, cùng pose | 90°: LBS 0,719 / xẹp 14,809 mm; DQS 0,9714 / 0 mm; **LBS+corrective 0,9714 / 0,0005 mm (= DQS)**; DQS+corrective **1,2927** (phồng quá do chồng delta). best = DQS không corrective (gần rest nhất, không phải cao nhất) |
| `heatmapColor(t)` / `deformationHeatmap(base, deformed)` | Màu từng đỉnh theo độ lệch: xanh dương -> lục -> vàng -> đỏ | LBS-vs-DQS 90°: maxDev 15,2102 mm, **đỉnh đỏ nhất nằm trong vùng blend khớp (vertex 40, vùng 24..47)**, đỉnh lạnh nhất xanh, lệch 0 mm; vs rest: maxDev 430,1163 mm, hottest = vòng cổ tay 64 (chuyển động rigid); đối chứng toàn xanh, maxDev 0 |
| `warnDeformedRegions(rest, deformed, regions, opts)` | Cảnh báo vùng xẹp/căng quá ngưỡng (mặc định xẹp 5 mm, lệch 20 mm) | LBS 90° ref DQS: **1 cảnh báo collapse HIGH 14,809 mm** (ratio 2,96); ref rest: thêm displacement HIGH 158,1139 mm; ngưỡng xẹp 20 mm -> 0 cảnh báo; 120° xẹp 25 mm (ratio cao hơn 90°); đối chứng 0 cảnh báo |

## Giới hạn còn lại (nói thật, chưa sửa)

1. **Thể tích đo bằng tetra fan là proxy** (mảnh bề mặt hở, không nắp): số tuyệt
   đối cm³ chỉ có nghĩa khi so trên cùng fixture/vùng; tỉ lệ giữ thể tích
   (preserved) mới là số đo so sánh chính.
2. **Bulge amount 1 bù quá tay**: factor 1/cos(θ/2) khôi phục đúng bán kính tại
   vòng blend 50/50 nhưng scale cả đỉnh ít xẹp nên thể tích vượt rest tới
   43,69% ở 90° — amount ~0,3 mới gần rest (khôi phục 67,55%, không vượt).
   Cần vặn amount theo từng khớp, hoặc bù theo weight từng đỉnh (chưa làm).
3. **DQS 120° giữ 100,85% (> 1)**: DLB của dual quaternion hơi phồng thể tích
   ở góc lớn — nhỏ (0,85%) nhưng là sai số thật của DQS, không phải 0.
4. **Corrective tự sinh = delta (DQS − LBS)**: sửa đúng phần xẹp đo được,
   không phải shape nặn tay của artist; driver chỉ theo 1 góc khớp (không
   theo tổ hợp 2 khớp như vai); shape chồng lên DQS sẽ phồng quá (1,2927).
5. **Slide**: `measureSkinSlide` với base = rest gồm cả chuyển động rigid của
   tư thế (150 mm ở 90°); muốn chỉ phần trượt do biến dạng phải đưa base =
   vị trí rigid/DQS. `applySkinSlide` là mô hình xấp xỉ (hệ số 0,1), không
   phải mô phỏng trượt da sinh học thật.
6. **Stretch** đo bằng độ dài hình chiếu dọc trục (extent), không phải độ giãn
   từng tam giác; heatmap/warn "displacement" với ref = rest gồm cả chuyển
   động rigid — dùng ref DQS/rigid khi chỉ muốn biến dạng không-rigid.
7. Chưa nối UI (integrator nối tab RIGA 2.3 sau); chưa kiểm trên điện thoại
   thật / trình duyệt thật — mới đo trên dữ liệu thuần bằng Node.
8. Không sửa `Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md`, module
   29/80–82 hay module nào khác; không đẩy GitHub.

## File đã viết (chỉ tạo mới, không sửa file cũ)

- `js/riga2/83-skin-compare.js` — so sánh LBS vs DQS, thể tích vùng khớp, xẹp xuyên tâm
- `js/riga2/84-volume-twist.js` — bù xẹp bulge (amount 0–1), phân bổ xoắn nhiều đoạn
- `js/riga2/85-corrective-shapes.js` — corrective blend shapes (object thuần, JSON được)
- `js/riga2/86-skin-slide-stretch.js` — skin slide/stretch + clamp, so sánh song song, heatmap, cảnh báo
- `tests/test-83-84-skin.mjs` — 18 check (khuỷu + gối, 0°/90°/120°)
- `tests/test-85-86-corrective-slide.mjs` — 17 check (corrective, slide, stretch, heatmap, warn)
- `docs/riga24-skin-blend.md` — file này

Probe/scratch: `~/workspace/.shot-riga24-skinblend/` (`probe-fixture.mjs`,
`probe2.mjs`, `probe3.mjs` — chỉ dùng để lấy số thật trước khi viết test).
