# RIGA 2.4 — Cửa sổ "Extreme Leg Pose / Tư thế chân cực hạn" (module 99)

Cửa sổ riêng đánh giá lỗi biến dạng ở 10 tư thế chân cực hạn, chạy lại 12
kiểm tra lỗi của pha 10.3 (module 90–91) trên từng tư thế. Vượt ngoài 2.060
mục FEATURE_MAP (tổng 2.060 giữ nguyên — không sửa FEATURE_MAP,
README_RIGA2.md hay Rigapro.html; integrator nối tab RIGA 2.3 sau).
Module 99 là ES module thuần (không DOM, không three, không side-effect,
không fetch/localStorage), làm việc trên dữ liệu thuần như module 28/29 —
mọi hàm trả dữ liệu MỚI, không mutate input.

## Kết quả test

| Suite | Kết quả |
|---|---|
| `tests/test-99-extreme-leg-pose.mjs` (mới) | **21 passed, 0 failed** |
| Hồi quy `tests/test-90-error-checks.mjs` | 23 passed, 0 failed |
| Hồi quy `tests/test-91-error-fixes.mjs` | 13 passed, 0 failed |
| Hồi quy `tests/test-83-84-skin.mjs` | 18 passed, 0 failed |
| Hồi quy `tests/test-78-79-match-measure.mjs` | 22 passed, 0 failed |
| Hồi quy `tests/test-28-29-b.mjs` | 42 passed, 0 failed |
| `tests/verify-final.mjs` | **23 passed, 0 failed** |
| `node --check` module + test mới | OK |

Chạy: `node tests/test-99-extreme-leg-pose.mjs`.

## Cấu trúc cửa sổ (để integrator nối UI sau)

- **Danh sách tư thế (10 + preset tự định nghĩa):** mỗi tư thế là 1 hàm
  pose thuần nhận rig, trả `{id, name, pose, jointAngles}` — góc khớp đo
  thật bằng số (FK, xem "Cách đo" dưới). User thêm tư thế qua preset:
  `createLegPosePreset(name, angles)` → `saveLegPosePreset` (object thuần
  JSON, KHÔNG localStorage) → `serialize/parseLegPosePreset` →
  `loadLegPosePreset` → `applyLegPosePreset`. Góc ngoài giới hạn sinh lý
  được clamp + ghi rõ trong `clamped`.
- **Chạy kiểm tra:** `runAllExtremeLegPoses(rig, opts)` kiểm hết mọi tư thế
  1 lần, tuần tự, gọi `opts.onProgress({index, total, poseId, poseName,
  percent, verdict})` sau mỗi tư thế (10% → 100%). Mỗi tư thế chạy đủ
  12 kiểm tra qua `runAllErrorChecks` (module 91) — KHÔNG viết lại kiểm tra.
- **Bảng tổng hợp:** `extremeLegSummaryTable(allResults)` trả object thuần
  `{poses, checks, cells, values, scores}` — `cells[poseId][checkId]` là
  `'pass' | 'warn' | 'fail' | 'skipped'` để UI vẽ màu (xem mẫu dưới).
- **Kết luận:** `verdictExtremeLegPose(poseResults)` trả bảng từng tư thế
  ĐẠT/KHÔNG ĐẠT + lỗi nghiêm trọng + `overallVerdict`.
- **Sửa + đo lại:** `fixAndRecheckExtremeLegPose(rig, poseResult,
  checkResult)` gọi `fixAllFixable` (91) rồi chạy lại đủ 12 kiểm tra.
- **Báo cáo:** `exportExtremeLegReport(results, {format: 'text'|'json'})`.
- **Tô màu viewport:** `extremeLegErrorVertices(poseCheck)` /
  `allExtremeLegErrorVertices(allResults)` trả `badVertices`/`badBones`
  từng kiểm tra từng tư thế (chỉ số đỉnh trên mesh).

## Tiêu chuẩn kết luận — "nghiêm trọng" là gì

**ĐẠT = không có kiểm tra nghiêm trọng nào trong số kiểm tra đã chạy.
KHÔNG ĐẠT = có ít nhất 1 kiểm tra nghiêm trọng.**

Nghiêm trọng (`SEVERE_SCORE_THRESHOLD_99 = 50`, xuất ra để UI/docs dùng):
**severity `fail` VÀ score < 50.** Fail nhẹ (score 50–60, vượt ngưỡng fail
chưa tới 17%) được ghi nhận nhưng không kết luận KHÔNG ĐẠT một mình nó.
Ngưỡng 50 là quy ước của cửa sổ này (fail = 60 điểm trừ dần về 0 khi càng
vượt ngưỡng; score < 50 nghĩa là vượt ngưỡng fail trên ~17%), không phải
ngưỡng của module 90. `verdictForPose` trả kèm `complete` (false khi có
kiểm tra skipped — kết luận đó kém tin cậy, UI nên hiện cảnh báo).

## 10 tư thế chân cực hạn

Góc độ, gập dương. Hông tối đa sinh lý 120°, gối 140°, cổ chân ±50°
(`PHYSIOLOGICAL_LIMITS_90`).

| # | Tư thế | Góc chính (độ) |
|---|---|---|
| 1 | Ngồi xổm sâu (`deepSquat`) | hông 115/115, gối 140/140, cổ chân −35/−35, cột sống 25 |
| 2 | Đá cao (`highKick`) | hông trái 115, gối trái 10, cổ chân trái 30; chân phải trụ |
| 3 | Xoạc ngang (`sideSplit`) | dạng hông 75/75, hông gập 10/10, gối 5/5 |
| 4 | Xoạc dọc (`frontSplit`) | hông trái 110, hông phải −25 (duỗi sau), gối 5/5 |
| 5 | Quỳ 1 gối (`kneelOne`) | gối phải 90/135/40; chân trái 90/90/−10 |
| 6 | Quỳ 2 gối (`kneelBoth`) | hông 85/85, gối 135/135, cổ chân 45/45 |
| 7 | Ngồi bệt (`sitFloor`) | hông 115/115, gối 140/140, cổ chân 30/30, cột sống 30 |
| 8 | Đứng kiễng (`tiptoe`) | cổ chân 45/45, gối 5/5 |
| 9 | Gập gối 1 chân — lunge sâu (`deepLunge`) | trái 100/120/−25; phải −25/110/45 |
| 10 | Bắt chéo chân (`crossLegs`) | trái 75/khép −20/70; phải 40/dạng 15/80, cổ chân phải xoắn 15 |

## Cách đo (3 đường đo độc lập, đối chiếu chéo)

1. **Góc khớp — FK thật:** pose map module 02 `{bone: {rotDeg}}` →
   `computeFkWorld` (68) → đo từ ma trận xoay FK: hông phân rã Rz·Rx,
   gối phân rã xoay tương đối cẳng/đùi, cổ chân phân rã xoay tương đối
   bàn chân/cẳng, cột sống phân rã xoay tương đối ngực/hips. Test: góc
   đo = góc đặt, sai số **0,000°** trên cả 10 tư thế.
2. **Góc gối đối chiếu (module 79):** `measureJointAngles` cho
   `kneeBendDeg` = 180 − góc trong giữa 2 đoạn xương. Squat:
   **133,211°** (không phải 140°) vì mắt cá 03-profile lệch trước 0,05 m
   so với trục cẳng — góc trong tại gối lúc rest đã là 173,2° chứ không
   phải 180°. Cả 2 số đều trả trong `measureDetail`, không giấu số nào.
3. **Vị trí khớp — deformer độc lập:** `deformLegPose` gập mesh qua
   `buildBendPoseMatrices` (83) + `deformationPreview` (29, DQS mặc định,
   LBS để đối chứng). Vị trí khớp sau deform khớp vị trí FK **< 1 mm**
   (max 0,64 mm) trên cả 10 tư thế — 2 đường đo đồng ý với nhau.

Hai xử lý bắt buộc để 12 kiểm tra 10.3 đo đúng trên tư thế NHIỀU khớp
(đã kiểm bằng số, xem "Bài học đo" dưới):

- **Căn khung khớp:** gối/cổ chân di chuyển theo hông nên module 90 (đo
  xẹp quanh khớp CỐ ĐỊNH) sẽ tính cả quãng khớp di chuyển thành "xẹp"
  (sai tới −476 mm). `buildPoseCheckRig` căn vị trí deform về khung khớp
  rest (căn khớp + trục bản lề, `alignPositionsToJointFrame`) cho ô đo
  gối và cổ chân trước khi gọi kiểm tra. Hông không cần căn (chậu đứng yên).
- **Cổ chân so với tư thế, không so với rest:** hướng bàn chân đo TƯƠNG
  ĐỐI theo khung cẳng chân (world cộng dồn cả hông+gối — lunge ra 180°),
  và so với hướng DỰ KIẾN của tư thế (rest xoay theo góc cổ chân đặt).
  Nếu không, tư thế kiễng 45° hợp lệ cũng bị tính là biến dạng. Sai lệch
  đo được sau xử lý này là lỗi mesh quanh cổ chân (≈0° trên rig tốt).

## Số đo rig tốt (DQS) — cả 10 tư thế ĐẠT, 12 pass, 0 fail

Fixture: 2 ống chân liền 1 mạch (21 vòng × 8 đỉnh, bịt 2 đầu → KÍN) +
hộp thân = 348 đỉnh, 684 tam giác; blend weight trải 4 vòng/khớp.

| Tư thế | Điểm tổng | Hông mất % | Gối kẹp mm | Cổ chân lệch ° | Thể tích mất % |
|---|---|---|---|---|---|
| Ngồi xổm sâu | 99,41 | −36,6642 | 0,6056 | 0,0011 | 2,9419 |
| Đá cao | 99,76 | −37,4724 | 0,5892 | 0,0174 | 0,7481 |
| Xoạc ngang | 99,80 | −9,8457 | 0,4492 | 0,3467 | 0,6538 |
| Xoạc dọc | 99,78 | −34,9743 | 0,4807 | 0,3274 | 0,7103 |
| Quỳ 1 gối | 99,69 | −24,5408 | 0 | 0,2371 | 1,8104 |
| Quỳ 2 gối | 99,54 | −22,0426 | 0,5627 | 0,2443 | 2,043 |
| Ngồi bệt | 99,42 | −36,6642 | 0,6056 | 0,1569 | 2,8099 |
| Đứng kiễng | 99,98 | 0 | 0 | 0,3013 | −0,0189 |
| Lunge sâu | 99,69 | −30,0514 | 0,3348 | 0 | 1,515 |
| Bắt chéo chân | 99,83 | −15,5033 | 0,1488 | 0,3995 | 0,6789 |

Các kiểm tra còn lại trên rig tốt đều 0: xuyên mesh 0 đỉnh, giãn cột sống
≈0%, rò weight 0 đỉnh, lỗi influence 0, xoay bất ngờ 0°. Hông âm
(−10% đến −37%) = thể tích vùng hông TĂNG do DQS phồng ở góc lớn (xem
"Giới hạn thật") — kiểm tra 90 chỉ cờ mất thể tích nên vẫn pass 100 điểm.

### Bảng tổng hợp mẫu (rig tốt — mọi ô đều pass)

```
Tư thế            SHO ELB WRI HIP KNE ANK SPI VOL INT LEK ROT INF  Điểm  Kết luận
Ngồi xổm sâu       P   P   P   P   P   P   P   P   P   P   P   P   99,41  ĐẠT
Đá cao             P   P   P   P   P   P   P   P   P   P   P   P   99,76  ĐẠT
Xoạc ngang         P   P   P   P   P   P   P   P   P   P   P   P   99,80  ĐẠT
Xoạc dọc           P   P   P   P   P   P   P   P   P   P   P   P   99,78  ĐẠT
Quỳ 1 gối          P   P   P   P   P   P   P   P   P   P   P   P   99,69  ĐẠT
Quỳ 2 gối          P   P   P   P   P   P   P   P   P   P   P   99,54  ĐẠT
Ngồi bệt           P   P   P   P   P   P   P   P   P   P   P   P   99,42  ĐẠT
Đứng kiễng         P   P   P   P   P   P   P   P   P   P   P   P   99,98  ĐẠT
Lunge sâu          P   P   P   P   P   P   P   P   P   P   P   P   99,69  ĐẠT
Bắt chéo chân      P   P   P   P   P   P   P   P   P   P   P   P   99,83  ĐẠT
```
P=pass, W=warn, F=fail, S=skipped. (`exportExtremeLegReport` in ra đúng
bảng này + dòng kết luận từng tư thế.)

## Rig xấu ở ngồi xổm sâu — KHÔNG ĐẠT, đúng lỗi nghiêm trọng

Rig xấu (fixture test): LBS thay DQS + collapse cố tình (đỉnh vùng
hông/gối kéo 50% về điểm khớp deformed) + 3 đỉnh dính xương xa `farBone`
0,5 + 2 đỉnh tổng weight 0,6.

| Kiểm tra | Rig xấu squat | Rig tốt squat |
|---|---|---|
| Hip Collapse | **44,673% fail, 0 điểm** | −36,6642% pass |
| Knee Pinching | **58,2288 mm fail, 0 điểm** | 0,6056 mm pass |
| Volume Loss | **22,7496% fail, 29 điểm** | 2,9419% pass |
| Weight Leakage | 3 đỉnh warn | 0 pass |
| Bone Influence | 2 lỗi warn | 0 pass |
| **Tổng / kết luận** | **74,92 — KHÔNG ĐẠT** (7 pass / 2 warn / 3 fail) | 99,41 — ĐẠT |

Đối chứng: chỉ đổi DQS → LBS (không collapse cố tình) ở squat cũng đã
KHÔNG ĐẠT — severe duy nhất `kneePinching` 30,5461 mm (0 điểm), tổng
88,98; hông LBS chỉ mất 8,5231% (pass — fan vùng hông loãng do hộp thân
tĩnh), thể tích mất 9,5927% (warn).

## Sửa tự động + đo lại

`fixAndRecheckExtremeLegPose` trên rig xấu squat (gọi `fixAllFixable` 91):

- Sửa được: `boneInfluence` + `weightLeakage` — điểm 2 loại này
  **85 → 100** (+15); rò 3 → 0 đỉnh; influence 2 → 1 lỗi (còn lại là
  `farBone` thành xương thừa sau khi gỡ rò — đúng hành vi module 91).
- Không sửa được (trả hướng dẫn tay): `hipCollapse`, `kneePinching`,
  `volumeLoss` — cần corrective shape / DQS, không có thuật toán sửa tự
  động ở tầng dữ liệu thuần.
- Điểm tổng **74,92 → 76,28** (+1,36, `improved: true`), nhưng kết luận
  vẫn **KHÔNG ĐẠT** — xẹp hông/gối còn nguyên (hông 44,673% → 46,9508%
  sau khi weight sửa xong làm deform thay đổi nhẹ). Đây là kết quả đúng
  và trung thực: sửa weight không sửa được xẹp.

## Fixture đo (tự tạo trong test, không file ngoài)

- Ống chân liền 1 mạch hip→knee→ankle→toe: 21 vòng × 8 đỉnh, bán kính
  0,05 → 0,042 → 0,035 m, vòng chung ở khớp, bịt 2 đầu → mesh KÍN
  (winding ngoài); hộp thân 0,18×0,2×0,14 m. Tổng 348 đỉnh, 684 tam giác.
- Weight trộn mượt qua khớp (trải 4 vòng/khớp; blend hông chỉ 0,15 m để
  weight `hips` < 0,1 trước khi đỉnh cách đoạn xương hips quá 0,25 m —
  nếu không `weightLeakage` báo rò oan). Xương weight: hips, upper/lower/
  foot mỗi bên; `boneSegments` đầy đủ để đo rò theo điểm–đoạn.
- Vùng đo: hông (tâm khớp hông, r 0,18), gối (r 0,12), cổ chân (r 0,1)
  theo từng bên (bên gập mạnh hơn được chọn khi tư thế bất đối xứng);
  vai/khuỷu đo vùng thân trên ở rest (tay không cử động). Cột sống rest
  4 điểm hips→spine→chest→neck. Cặp xuyên mesh: đùi–đùi, cẳng–cẳng,
  bàn chân–bàn chân.

## Bài học đo (đã kiểm bằng số, ghi lại để vòng sau khỏi lặp lại)

1. **Khớp di chuyển thì phải căn khung trước khi đo xẹp.** Đo trực tiếp
   `measureRadialCollapse` quanh gối khi hông gập 115° cho −476 mm (gối
   đã di chuyển 0,7 m theo hông) — căn khung xong còn 0,6 mm.
2. **Hướng bàn chân phải đo tương đối theo khung cẳng + so với tư thế.**
   Đo world cho 180° ở lunge (cộng dồn hông+gối); đo tương đối + so với
   hướng dự kiến cho ~0° trên rig tốt.
3. **Mesh hở làm `closedMeshVolume` thành artifact.** Ống hở + winding
   lẫn lộn cho thể tích mất ±80–98% khi chân vung xa; mesh kín (bịt đầu,
   winding ngoài thống nhất) cho 0,5–2,9% trên rig tốt.
4. **Blend weight dồn 1 vòng đỉnh làm fan vùng hông sai lớn.** Trải blend
   qua 4 vòng/khớp (đúng lời khuyên module 90) thì hông DQS 115° còn
   −37% (phồng) thay vì mất 22,5%.
5. **Góc đoạn xương ≠ góc xoay khớp** khi mắt cá lệch trục (6,789° trên
   profile này) — đo cả 2 số, ghi rõ số nào là số nào.

## Giới hạn thật (nói trước, không giấu)

- **DQS phồng ở góc lớn:** `hipCollapse` âm (−10% đến −37%, tức thể
  tích vùng hông tăng) trên rig tốt là bulge của nội suy dual-quaternion
  ở 90–115°. Kiểm tra 90 chỉ cờ MẤT thể tích nên vẫn pass 100 điểm.
  Nếu cần cờ cả tăng thể tích thì thêm ngưỡng ở vòng sau — không tự ý
  đổi ngưỡng module 90 trong cửa sổ này.
- **3 kiểm tra tay (vai/khuỷu/cổ tay) đo vùng thân trên ở rest** vì tay
  không cử động trong tư thế chân — chúng luôn pass và chỉ có ý nghĩa
  "đủ 12 kiểm tra cho bảng tổng hợp", không phải bằng chứng tay tốt.
- **LBS hông ít nhạy trên fixture này:** LBS 115° chỉ mất 8,5% thể tích
  vùng hông (pass) vì fan vùng hông loãng do hộp thân tĩnh — bắt LBS
  bằng gối (30,5 mm fail) và thể tích chung (9,6% warn), không phải bằng hông.
- **`meshIntersection` là kiểm theo khoảng cách đỉnh** (module 90),
  không phải giao tam giác–tam giác; `volumeLoss`/`hipCollapse` là proxy
  tetra fan — số tuyệt đối chỉ có nghĩa khi so cùng fixture.
- **Đường deform ngoài** (`opts.deform` / `opts.deformedPositions`):
  không có `poseMatrices` nên không căn khung khớp và không có hướng bàn
  chân tương đối — kiểm tra gối/cổ chân kém chính xác; thiếu
  `footDirDeformed` thì cổ chân skipped (không bịa số 0).
- **Ngưỡng nghiêm trọng 50 là quy ước cửa sổ**, không phải ngưỡng y khoa
  hay ngưỡng module 90 — ghi rõ trong code (`SEVERE_SCORE_THRESHOLD_99`)
  và ở đây để vòng sau điều chỉnh có căn cứ.

## File đã viết (chỉ 3 file mới, không sửa file nào khác)

- `js/riga2/99-extreme-leg-pose.js` — module mới (10 tư thế, preset,
  deformer, chạy 12 kiểm tra, verdict, sửa + đo lại, bảng/báo cáo/đỉnh lỗi).
- `tests/test-99-extreme-leg-pose.mjs` — test mới (21 passed, 0 failed).
- `docs/riga24-extreme-leg-pose.md` — file này.

Dùng lại (import, chỉ đọc): 90–91 (12 kiểm tra + sửa), 02 (`clonePose`),
68 (`computeFkWorld`, `normalizeChainSpec`, `restWorldPositions`), 79
(`measureJointAngles`), 83 (`buildBendPoseMatrices`), 29
(`deformationPreview`, `extractTranslation`). Không sửa `Rigapro.html`,
`FEATURE_MAP.md`, `README_RIGA2.md`, không đẩy GitHub.
