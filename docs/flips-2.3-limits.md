# RIGA 2.3 — Bảng flip + giới hạn còn lại (3 giới hạn của vòng 2.2)

Ngày: 2026-12-02. Builder vòng 2.3 (nhóm giới hạn còn lại).
KHÔNG đẩy GitHub. KHÔNG sửa `Rigapro.html` / `FEATURE_MAP.md` / file builder khác.
Test mới: `tests/test-70-limits.mjs` **34/34 PASS**; harness cũ **89/0**;
`verify-final.mjs` **23/0**; test-48-52 **60/0**, test-53-55 **52/0** (1 skip
MediaPipe CDN như cũ), test-56-58 **43/0**, test-44-47 **50/0**.

## 0. Cách kiểm (bằng chứng gốc)

Trình duyệt thật = Chromium headless 1255 trên VM (Playwright), model thật
`@mediapipe/tasks-vision@0.10.14`, video thật của user
(`video/ba/ba13cb19…beb.mp4`, múa quyền 10 s, 1280×720, 24 fps).
Bundle/wasm/model phục vụ từ local qua `http://127.0.0.1:8901` — vì proxy
egress của VM chặn CONNECT của Chromium (`ERR_TUNNEL_CONNECTION_FAILED`)
trong khi `curl` qua cùng proxy tới `cdn.jsdelivr.net` +
`storage.googleapis.com` đều HTTP 200. Bundle local **byte-identical**
với CDN: sha256 `e77f281f…` cho `vision_bundle.mjs`. Model `.task` tải từ
đúng URL mà module 53 dùng. Code chạy (dynamic import, FilesetResolver,
`detectForVideo`) giống hệt đường module 53.
Delegate: **CPU** trên VM headless (không có GPU); module 53 mặc định GPU
trên máy user — thời gian detect dưới đây là số CPU, trên điện thoại (GPU)
sẽ nhanh hơn, chưa đo.
Script kiểm + kết quả thô: `~/workspace/.shot-riga23-mediapipe/`
(`run-browser.mjs`, `run-face.mjs`, `browser-results.json`,
`face-results.json`).

## 1. MediaPipe video mocap (module 53, mục 1446–1448) — KIỂM ĐƯỢC, ĐỀ XUẤT FLIP

### 1.1 Pose (đã ✅ từ 2.2, nay có số thật)
- 20/20 frame detect được (mỗi 0,5 s trong 10 s), 33/33 landmark/frame,
  mean visibility 0,951; detect trung bình ~220–250 ms/frame (CPU).
- Module 53 chạy thật trên landmark detect được: clip `MonkForm_MediaPipe`
  17 track, duration 9,63 s, `mocap:true`, travel đầu 0,52 m / tay
  0,19–0,37 m / chân 0,07–0,22 m (tay chân cử động thật, không phải
  procedural). 7 jump > 0,3 m — là do lấy mẫu thưa 2 fps, không phải lỗi
  (frame cách nhau 0,5 s).

### 1.2 Bug thật tìm ra lúc kiểm (ĐÃ SỬA trong `53-mocap-mediapipe.js`)
PoseLandmarker trả `presence = 0` cho **cả 33 landmark** (presence không
được điền cho pose — chỉ visibility mới có ý nghĩa). Hàm
`landmarkConfidence()` cũ average `(visibility+presence)/2` nên:
- meanConfidence **0,476** dù mean visibility **0,951**;
- `recoverMissingJoints` coi **28/33 khớp là "thiếu"**, recovered 0,
  unrecoverable **19** (pipeline recovery coi như hỏng trên dữ liệu thật).
Sau sửa (chỉ average khi `presence > 0`, còn `presence = 0` thì dùng
visibility): meanConfidence **0,951**, lowJoints **0**, unrecoverable **0**
(đo lại trên cùng dữ liệu, cả node lẫn trình duyệt).

### 1.3 Tay / ngón / mặt — ĐỀ XUẤT FLIP 1446–1448 LÊN ✅
Đã thêm vào module 53 (không chỉ map như 2.2): `loadHandLandmarker()`,
`loadFaceLandmarker()` (cùng bundle tasks-vision 0.10.14, model
`hand_landmarker.task` 7,8 MB / `face_landmarker.task` 3,7 MB trên
`storage.googleapis.com`), `analyzeHandLandmarks()` (curl từng ngón +
spread + cổ tay), `analyzeFaceLandmarks()` (478 điểm: miệng/mắt/cằm/
aperture), `HAND_LANDMARKER_CDN` / `FACE_LANDMARKER_CDN`.

Bằng chứng đo trên video thật (frame t≈4,76 s):
| Mục | Trước (2.2) | Sau kiểm thật 2.3 |
|---|---|---|
| 1446 Hand Tracking | 🟡 chỉ cổ tay (wrist) | **✅** HandLandmarker: tay R **1 bàn tay, 21 landmark**, handedness score **0,698**; tay L **1 bàn tay, 21 landmark**, score **0,609** |
| 1447 Finger Tracking | 🟡 landmark ngón độ tin cậy thấp, không model tay riêng | **✅** 21 landmark có khớp ngón thật: tay R curl **thumb 81,9° / index 27,6° / middle 17,7° / ring 18,4° / pinky 14,6°**, spread **9,8°**; tay L thumb 46,5° / index 11,9°, spread 8,8° (khớp số của module 57 `mapHandLandmarks` tới 0,1°) |
| 1448 Face Tracking | 🟡 chỉ nose/eye/ear/mouth từ 33 điểm pose, không face mesh | **✅** FaceLandmarker: **1 mặt, 478 landmark**, **52 blendshape** (cao nhất `mouthPucker` 0,877, `eyeLookDown` 0,803, `eyeSquint` 0,763/0,715); miệng rộng 0,0403 / 2 mắt cách 0,0871 (đơn vị chuẩn hoá), aperture mắt 0,0014/0,0012 — khớp blendshape eyeSquint (mắt nhíu) |

### 1.4 Giới hạn còn lại (nói thật, KHÔNG flip)
- **Handedness L/R chưa tin được:** cả 2 crop (cổ tay trái/phải) đều được
  phân loại `Right` (score 0,698/0,609). Vị trí cổ tay back-map về
  full-frame thì đúng tay cần tìm (crop R → cổ tay R 0,301; crop L → cổ
  tay L 0,675), nên detection là thật, nhưng nhãn trái/phải có thể sai do
  video bị lật gương (camera trước). **Đừng dùng handedness để phân biệt
  tay trái/phải khi chưa kiểm bằng mắt.** Ghi rõ trong code
  (`handednessNote`) + hàm `analyzeHandLandmarks`.
- **Chưa kiểm trên điện thoại thật / GPU delegate:** VM headless dùng CPU
  (~220–250 ms/frame pose, 231–543 ms/hand, 297–361 ms/face). Trên điện
  thoại user (GPU delegate, như module 53 mặc định) tốc độ chưa đo; cần
  user mở trang blender-addons/mocap trên điện thoại kiểm lại.
- **Chưa kiểm VIDEO mode session end-to-end trong Rigapro.html:**
  `createVideoMocapSession` vẫn chỉ chạy khi user bấm trong trình duyệt
  (cần `<video>` + `requestAnimationFrame`); ở đây kiểm `detectForVideo`
  trực tiếp + `jointFramesToClip` qua module 53 thật, chưa qua nút bấm
  của shell (không sửa `Rigapro.html` theo lệnh vòng này).
- **Chưa kiểm trên máy user:** CDN jsdelivr/storage.googleapis từ VM
  `curl` 200 nhưng Chromium trên VM bị proxy chặn — trên điện thoại user
  (mạng thường) CDN nạp bình thường theo thiết kế; nếu điện thoại cũng
  chặn thì `loadPoseLandmarker()` trả `available:false` rõ ràng, không
  giả vờ (đã có sẵn).

### Cách kiểm lại trên điện thoại (cho user)
1. Mở trang video mocap, nạp video múa quyền 10 s.
2. Bấm chạy: phải thấy pose detect được (≥ 30/33 landmark/frame), clip
   xuất ra có 17 track, `mocap:true`.
3. Tay: crop tay phải thấy 21 landmark + curl ngón thay đổi theo tay;
   mặt: 478 landmark + blendshape `mouthPucker`/`eyeSquint` đổi khi biểu
   cảm đổi. Nếu handedness báo cả 2 tay đều `Right` thì đó là lỗi đã biết
   (video lật gương), không phải lỗi detect.

## 2. Brush trên mesh bind-pose tách khỏi pose hiện tại (module 48) — LÀM ĐƯỢC, ĐỀ XUẤT FLIP

### Trước (2.2)
Raycast của three r187 chỉ test **bind pose** của SkinnedMesh. Mesh có
bind pose tách khỏi pose hiện tại (vd RobotExpressive) thì brush trượt
hoặc vẽ nhầm vertex. Ghi chú ở `FEATURE_MAP.md` dòng 89 + `README_RIGA2.md`
mục 11.

### Sau (2.3) — `48-weight-brush.js`
Thêm CPU-skinned raycast (không cần three):
- `computeSkinnedPositions(mesh)` — `Σ w·(bone.matrixWorld·boneInverse)·bindPos`
  (đúng công thức three.js, không gian local của mesh).
- `raycastSkinnedTriangles()` (Möller–Trumbore, 2 mặt) +
  `raycastSkinnedMesh()` (tia world → local qua nghịch đảo matrixWorld,
  hit point đổi lại world) + `paintWeightsAtRaySkinned()`.
- `paintWeightsAtPoint()` nhận thêm `opts.skinnedPositions` (so khoảng
  cách trên vị trí đã skin); `paintWeightsAtPointer()` nhận thêm
  `opts.cpuSkinning` (mặc định `false` — giữ hành vi cũ; shell chỉ cần
  truyền `{cpuSkinning:true}` là dùng đường mới, không cần đổi gì khác).

### Số đo (cánh tay hộp 2 xương, xương 1 gập +90° quanh Z — `test-70-limits.mjs`)
| Đo | Trước (bind pose) | Sau (CPU-skinned) |
|---|---|---|
| Raycast vào đoạn xa đã gập (tia từ trước, y=0,05) | **TRƯỢT** (hit=false) | **TRÚNG** tại [0,10, 0,05, 0,01], face 11 |
| Vị trí đỉnh xa (x=0,2 bind) sau skin | — | [0,09–0,11, 0,10, ±0,01] (đúng hình học gập 90°) |
| Vẽ 1 dab (radius 0,08, xương bone0) | 0/4 đỉnh xa (vẽ nhầm đoạn giữa: đỉnh 1,4,7,10) | **4/4 đỉnh xa (2,5,8,11)**, affected 8 |
| `matrixWorld` dịch +1 X | — | hit x≈1,10 (đúng) |
| Không skeleton | — | throw rõ ràng |

Đề xuất flip: ghi chú giới hạn ở `FEATURE_MAP.md` dòng 89 +
`README_RIGA2.md` mục 11 → ✅ (ghi rõ: dùng `cpuSkinning:true` /
`paintWeightsAtRaySkinned`; mặc định brush cũ không đổi).
Chưa làm: **chưa nối vào `Rigapro.html`** (không sửa shell theo lệnh vòng
này) — brush trên trang live vẫn dùng đường bind-pose cũ cho tới khi shell
truyền `{cpuSkinning:true}`; chưa kiểm trên RobotExpressive thật (chỉ mô
hình hộp tổng hợp 12 đỉnh — hình học đúng nhưng chưa phải mesh thật).

## 3. Fingertip IK shell residual 10,2 mm (module 47 + 70 mới) — GIẢM ĐƯỢC, ĐỀ XUẤT GHI NHẬN

### Nguyên nhân thật (đo được, không phải do iteration)
Solver CCD của module 57 chỉ xoay quanh **trục Z cục bộ** nên đầu ngón
không bao giờ rời khỏi mặt phẳng curl. Mục tiêu của shell
(`Rigapro.html` `fingerIkTest`: tip + [0, +0,02, +0,01]) lệch **+Z 10 mm**
— đúng bằng residual 10,2 mm đo được. Lỗi nằm ở **trục xoay**, không phải
ở số vòng lặp hay tolerance.

### Sửa (module mới `js/riga2/70-limits-23.js` + `solveFingertipChainIk` ở 47)
- `solveFingertipIk2Axis()` (module 70): CCD 2 trục — Z = curl (giới hạn
  min/maxDeg của profile) + Y = spread (chỉ khớp proximal, ±30° theo
  control spread của module 57); bước xoay thích ứng (mặc định **5°** —
  đo được tốt hơn 15°: shell 2,41 mm so với 3,15 mm); giữ pose tốt nhất
  gặp được thay vì pose cuối vòng lặp. Trả về cùng định dạng pose như
  module 57 (`rotDeg [rx,ry,rz]`) nên shell chỉ cần đổi 1 dòng gọi hàm.
- `solveFingertipChainIk()` (module 47): FABRIK 3D trên chain điểm, không
  cap trục — làm **oracle**: cho biết mục tiêu có thật sự ngoài tầm
  không. Module 70 gọi oracle này và trả kèm `oracleReachable` /
  `oracleResidualM`.

### Số đo (ngón index R, profile human mở rộng — `test-70-limits.mjs`)
| Mục tiêu | Solver cũ (57) | Solver mới (70) | Sàn vật lý (oracle 47) |
|---|---|---|---|
| **Shell: +Y 0,02 +Z 0,01** | **10,2 mm, reached=false** | **2,4 mm, reached=true** (5 iter, curl [4,9, 5,2, 4,0]°, spread −5,0°) | 2,1 mm — mục tiêu nằm **ngoài tầm tối đa 2,1 mm**, không solver nào về 0 được |
| In-plane +Y 0,02 | 2,1 mm, reached=true | **2,0 mm**, reached=true (không tụt) | 1,7 mm |
| +Y 0,02 −X 0,01 | 4,7 mm | 4,7 mm | 0,6 mm |
| −Z 0,01 (spread ngược) | 10,0 mm, reached=false | **1,1 mm**, reached=true | 0,9 mm |
| Xa +Y 0,05 | 10,5 mm, reached=false | 11,0 mm, reached=false | 10,4 mm (ngoài tầm thật) |
| Ngoài tầm hẳn +Y 0,30 | 206,3 mm | 206,3 mm | 206,3 mm (oracle đồng ý) |
| Tay L gương (−Y +Z) | — | **2,4 mm**, reached=true | — |

### Giới hạn còn lại (nói thật)
- Shell còn **2,4 mm**, không về 0 được — vì mục tiêu shell nằm ngoài tầm
  tối đa của ngón tay **2,1 mm** (tổng dài ngón 0,115 m; khoảng cách từ
  khớp proximal tới mục tiêu 0,117 m). Đây là **sàn vật lý**, không phải
  lỗi solver: solver mới chỉ còn cách sàn 0,3 mm. Muốn residual 0 thì
  phải đổi mục tiêu shell (đặt gần hơn) hoặc đưa cả bàn tay tới gần hơn
  (IK cánh tay, thuộc module 44–47) — ngoài phạm vi vòng này.
- Mục tiêu xa (+Y 0,05): solver mới **11,0 mm, tệ hơn cũ 0,5 mm** (cũ
  10,5 mm) — cả 2 đều ngồi quanh sàn 10,4 mm; chênh lệch là nhiễu cực
  tiểu cục bộ của CCD, không phải regression có ý nghĩa (cùng
  `reached=false` trung thực).
- **Chưa nối vào `Rigapro.html`:** hàm mới trả cùng định dạng pose nên
  shell chỉ cần đổi `solveFingertipIK` → `solveFingertipIk2Axis` ở
  `fingerIkTest()` (1 dòng) — việc này thuộc về người sửa shell, không
  làm ở vòng này theo lệnh. Số 10,2 mm trên trang live vẫn còn cho tới
  khi đổi dòng đó.
- `FEATURE_MAP.md` mục 315/321 vốn đã ✅ (residual module test 2,3 mm) —
  không flip thêm; đề xuất chỉ **cập nhật `README_RIGA2.md` mục 13**
  (ghi residual shell mới 2,4 mm + sàn oracle 2,1 mm) khi có vòng sửa
  README/shell.

## File thay đổi (không đẩy GitHub)

| File | Thay đổi |
|---|---|
| `js/riga2/53-mocap-mediapipe.js` | 540 → **743 dòng** (+203): sửa bug `landmarkConfidence` presence=0; thêm `HAND_LANDMARKER_CDN`, `FACE_LANDMARKER_CDN`, `loadHandLandmarker()`, `loadFaceLandmarker()`, `analyzeHandLandmarks()`, `analyzeFaceLandmarks()`; `loadPoseLandmarker` thêm opt `delegate`; `mocapMediapipeStatus` thêm tay/mặt |
| `js/riga2/48-weight-brush.js` | 715 → **914 dòng** (+199): `computeSkinnedPositions`, `raycastSkinnedTriangles`, `raycastSkinnedMesh`, `paintWeightsAtRaySkinned`, `mat4MultiplyColumnMajor`, `transformPointMat4`, `cross`; `paintWeightsAtPoint` thêm `opts.skinnedPositions`; `paintWeightsAtPointer` thêm `opts.cpuSkinning` |
| `js/riga2/47-ik-special.js` | 879 → **907 dòng** (+28): thêm `solveFingertipChainIk()` (FABRIK 3D, oracle) |
| `js/riga2/70-limits-23.js` | **MỚI, 147 dòng, 8.106 B**: `solveFingertipIk2Axis()` (CCD curl+spread, bước thích ứng, giữ pose tốt nhất, kèm oracle) |
| `tests/test-70-limits.mjs` | **MỚI, 264 dòng, 32.061 B**: 34 check (53: 13, 48: 11, 47+70: 10), gồm dữ liệu thật nhúng (33 landmark pose frame 0 + 21 landmark tay R + 478 landmark mặt) |
| `docs/flips-2.3-limits.md` | **MỚI**: file này |

Không sửa: `Rigapro.html`, `FEATURE_MAP.md`, mọi file của builder khác.
`node --check` OK cho cả 5 file JS mới/sửa.

## Việc còn lại cho parent / vòng sau
1. Flip `FEATURE_MAP.md` 1446–1448 → ✅ (bằng chứng mục 1.3) + cập nhật
   ghi chú dòng 89 (brush CPU-skinned) + `README_RIGA2.md` mục 11, 13.
   (Vòng này không được sửa 2 file đó.)
2. Nối shell (1 dòng mỗi chỗ, cần sửa `Rigapro.html`): `fingerIkTest()`
   dùng `solveFingertipIk2Axis` (module 70); brush truyền
   `{cpuSkinning:true}` khi mesh là SkinnedMesh đang pose.
3. Kiểm trên điện thoại thật: MediaPipe GPU delegate + video múa quyền
   (mục 1.4) và brush trên RobotExpressive thật (mục 2).
