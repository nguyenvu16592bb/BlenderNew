# RIGA 2.4 — 1482 / 1483 / 1485 / 1924 / 1974 (bằng chứng)

Ngày: 2026-12-02. Chỉ tạo/sửa 6 file (không chạm `Rigapro.html`,
`FEATURE_MAP.md`, `README_RIGA2.md`, không sửa module khác, không đẩy GitHub):
`js/riga2/73-motion-ai.js`, `js/riga2/74-render-preview.js`,
`js/riga2/75-multi-monitor.js`, `tests/test-73-motion-ai.mjs`,
`tests/test-74-75-render-multi.mjs`, `docs/riga24-motion-render-1482-1974.md`.
Scratch/probe: `~/workspace/.shot-riga24-motion/`.

## Kết luận từng mục (nói thật)

| Mục | Kết luận | Lý do ngắn |
|---|---|---|
| 1482 Video to Animation | **✅ flip được** | Wrapper trên pipeline MediaPipe thật của module 53; kiểm trình duyệt thật: video 10 s → clip 17 xương, 9,63 s, export JSON 33.271 B; đường live phát video thật thu 37 frame/5 s → clip 4,81 s, 61.628 B. |
| 1483 Image to Animation | **✅ flip được** | PoseLandmarker IMAGE thật (model Google, chạy local) trên ảnh thật → clip pose tĩnh 17 xương, 31 frame, export 51.371 B, meanConfidence 0,972. |
| 1485 Motion to Motion | **Giữ ❌** (neural style transfer) | Biến đổi motion tham số thật đã làm + đo được (retime/mirror/amplify/phase/style), nhưng đó KHÔNG phải neural style transfer — mục yêu cầu model style transfer; đã kiểm web search: không có model motion style transfer nào chạy được trên trình duyệt (chỉ có IMAGE style transfer TF.js/ONNX). |
| 1924 Rendered Preview | **✅ flip được** | CPU path tracer tiến bộ thật (BVH + shadow ray + bounce gián tiếp + ACES), KHÔNG phải chụp viewport WebGL: ảnh 320×180 8spp, 467 màu, bóng đổ đo được, đã xem ảnh bằng mắt. |
| 1974 Multi-Monitor Layout | **✅ flip được (giới hạn: cần desktop + cấp quyền)** | Pop-out thật bằng `window.open` (headless mở được 2 cửa sổ pop-out thật, context có 3 pages); Window Management API có trên Chromium nhưng cần user gesture + user bấm Allow (headless từ chối → `available:false` trung thực); trên điện thoại không có API này. |

## 1482 — Video to Animation (module 73, wrapper trên 53)

- Pipeline 53 đã đúng bản chất mục: video bất kỳ → pose → clip dùng được +
  export được. `videoToAnimation()` có 2 đường: live (`{video, landmarker?}`)
  và thuần (`{landmarkFrames}`).
- Landmark THẬT đã ghi lại (`.shot-riga23-mediapipe/browser-results.json`,
  MediaPipe 2026-12-01, video múa quyền user 10,03 s 1280×720) chạy qua
  đường thuần ở node (`probe-recorded-landmarks-node.mjs`):
  **20/20 frame → clip 17 xương, duration 9,63 s, export JSON 33.242 B,
  meanConfidence 0,957, recovered 0, unrecoverable 0**;
  travel lớn nhất: head 0,521 m, lowerArm_R 0,369 m, upperArm_R 0,357 m
  (tay chân cử động thật, không phải clip tĩnh). Skipped chỉ hand_L/R +
  toe_L/R (53 không có map khớp mocap — giới hạn đã ghi trong 53).
- Trình duyệt thật (headless Chromium, `probe-browser.mjs`,
  `riga24-browser.json`): seek 20/20 frame → clip 17 xương, 9,63 s,
  33.271 B, meanConf 0,957. **Đường live: video phát thật (`playing=true`),
  session thu 37 frame trong 5 s (@10 fps), `finish()` → clip 17 xương,
  duration 4,81 s, export 61.628 B, meanConf 0,958.**

## 1483 — Image to Animation (module 73)

- `loadImagePoseLandmarker()` mới: PoseLandmarker chế độ IMAGE (53 chỉ có
  loader VIDEO), dynamic import cùng CDN bundle như 53; nhận override
  bundle/wasm/model để probe dùng bản local.
- Trình duyệt thật (`probe-browser.mjs`): loader **CDN mặc định FAIL trên
  Chromium của VM** (`ERR_TUNNEL_CONNECTION_FAILED` — proxy egress chặn
  CONNECT của Chromium, đã ghi từ 2.3; curl qua cùng proxy thì 200).
  Loader **local override OK (1.313 ms)** → `imageToAnimation({image})`
  trên frame3.jpg thật: **17 xương, 31 frame, duration 1 s, export
  51.371 B, meanConfidence 0,972, staticPose=true** (1 ảnh = 1 pose giữ
  1 s, không bịa chuyển động).
- Node với landmark thật đã ghi lại: 17 xương, 31 frame, 51.154 B,
  meanConf 0,951, static=true (`riga24-recorded.json`).
- Giới hạn: ảnh không có người → `available:false` (0 pose), không bịa pose.

## 1485 — Motion to Motion (module 73)

- Biến đổi motion tham số THẬT, đo được trên clip Walk (test-73):
  - `retimeClip` x2: duration 1,2 → 0,6 s, tỉ lệ 0,5 (x0,5 → 2,4 s).
  - `amplifyClip` x2: biên độ 50,72° → 101,43° (tỉ lệ 2,0); x0 → 0°.
  - `mirrorClip`: đổi `_L/_R` + Euler `[rx, -ry, -rz]` (đúng phép phản xạ
    M·R·M) + đảo x positions; mirror 2 lần = gốc (maxDiff < 0,002°).
  - `phaseShiftClip` 0,5: mẫu t=0 = mẫu gốc t=0,6 s.
  - `applyMotionStyle` {amplitude 1,5, speed 2, crouch 0,05}: tỉ lệ biên độ
    1,5, tỉ lệ thời lượng 0,5, hips hạ đúng 0,05 m.
  - Bug thật tìm được lúc test: `retimeClip` ban đầu lấy mẫu sai miền thời
    gian (amplitudeRatio ra 0,75 thay vì 1,5) — đã sửa bằng `timeMap`
    (t → t×speed), test lại PASS.
- Neural style transfer: `motionStyleTransfer()` trả `available:false`.
  Đã kiểm bằng web search: model style transfer chạy được trên web
  (TF.js/ONNX, Magenta, fast_neural_style) **đều là IMAGE style transfer**;
  motion style transfer (Aberman et al. 2020) chỉ có code PyTorch nghiên
  cứu, không có model host sẵn (không CDN, không TF.js/ONNX). Không bịa model.
- Đề xuất cho coordinator: nếu chấp nhận "style tham số" thì 1485 có thể
  lên 🟡 (như tiền lệ 1481 text-to-animation 🟡 vì là keyword→procedural,
  không phải model); **không nên ✅** vì ghi chú mục yêu cầu model style transfer.
- **QUYẾT ĐỊNH CỦA USER 2026-12-02 ~09:11 ("Cả hai"): chấp nhận 1485 là không làm được trên web + chốt RIGA ở ✅ 2.058/2.060, ĐỒNG THỜI giữ 1485 MỞ cho vòng sau — nếu sau này có model motion style-transfer chạy được trên web (TF.js/ONNX/CDN) thì làm lại. 1485 giữ ❌ với lý do trung thực trên đây; không ghi là "xong hẳn" hay "bỏ hẳn".**

## 1924 — Rendered Preview (module 74, CPU path tracer)

- Không phải chụp viewport WebGL: Monte Carlo path tracing thuần JS —
  BVH (median split), ray-triangle Möller–Trumbore, ray-sphere, shadow ray
  (next-event estimation, đèn point/dir), bounce gián tiếp cosine-weighted,
  progressive cộng dồn theo sample, tone map ACES + gamma, xuất PPM (node)
  / PNG dataURL (trình duyệt). Cảnh từ mesh thật (`sceneFromMesh`) hoặc từ
  vị trí khớp (`sceneFromJoints`).
- Số đo (test-74-75 + probe-render-png.mjs):
  - 64×48 1spp: meanLum 133,1, **99 màu distinct, 3.070 pixel khác nền**.
  - Progressive: 1spp → 8spp đổi ảnh meanAbsDiff 2,66 (hội tụ, không đứng yên).
  - Determinism: cùng seed → pixel giống hệt; seed khác → ảnh khác.
  - Bóng đổ: **>100 pixel tối hơn hẳn (>10 mức sáng) khi có sphere** so với
    không sphere, tâm vùng tối quanh giữa ảnh.
  - Perf: mesh 1.472 tri, 128×96, 2spp = **482 ms** (188 ms/sample).
  - Trình duyệt thật: 64×48 4spp, 182 tri, 63 BVH node, meanLum 133,43,
    143 màu, 387 ms, `toDataURL: true`.
  - 320×180 8spp: 718 tri, 467 màu, 5.616 ms.
- Đã xem ảnh bằng mắt (`render-preview.png`, `render-joints.png`):
  hộp đỏ + sphere xanh/lục + mặt đất, bóng đổ thấy rõ dưới vật thể;
  preview khớp: 8 sphere đúng vị trí đầu/vai/hông/gối/cổ chân + bóng trên đất.
  Noise hạt ở 8spp là đúng bản chất Monte Carlo ít sample (hội tụ khi thêm spp).
- Giới hạn: chỉ Lambertian + emissive (không specular/texture); CPU nên
  preview nhỏ (≤320×180) + ít spp mới chạy trong vài giây.

## 1974 — Multi-Monitor Layout (module 75)

- `getScreenDetailsSafe()` (Window Management API + permission query),
  `pickScreen()`, `computePopoutFeatures()` (căn giữa panel trên màn hình
  đích), `openPopoutPanel()` (`window.open` + phát hiện popup bị chặn),
  `openPanelOnScreen()`, `serializeLayout()` / `restoreLayout()` (layout
  object thuần — CONTRACT cấm localStorage nên caller tự persist).
- Số đo thuần (test-74-75): màn hình 2 (availLeft 1920) → pop-out 900×650
  căn giữa tại **left=2430, top=215**; width kẹp theo availWidth; chọn màn
  hình theo label/index/primary; serialize 2 cửa sổ 2 màn → multiMonitor=true;
  restore với fake opener ghi đúng 2 lời gọi + features `left=2430,top=215`;
  opener trả null → failed 2, lý do popup.
- Trình duyệt thật (headless Chromium, `probe-browser.mjs`):
  **pop-out mở được thật — context có 3 pages** (chính + 2 pop-out),
  cả khi không có gesture lẫn khi click thật (`popupClosed: false`).
  `getScreenDetails`: API **có** (`api: true`) nhưng cần transient
  activation; từ click thật: permission state `prompt`, gọi API →
  **"Permission denied"** (headless tự từ chối prompt, không có UI để bấm
  Allow) → module trả `available:false` + fallback `window.screen`
  (1 màn hình) trung thực (`riga24-multimonitor-gesture.json`).
- Giới hạn: cần desktop Chrome/Edge + user bấm Allow quyền
  window-management + có 2 màn hình mới thấy `multiMonitor: true`;
  trên điện thoại không có API này (chỉ pop-out 1 cửa sổ nếu trình duyệt cho).
  Kiểm thật trên desktop 2 màn hình còn chờ parent/user.

## Test

- `node tests/test-73-motion-ai.mjs`: **18 passed, 0 failed**.
- `node tests/test-74-75-render-multi.mjs`: **17 passed, 0 failed**.
- `node --check` cả 5 file mới: OK.
- Hồi quy (không sửa module cũ): `tests/test-53-55-c.mjs` **52 passed,
  0 failed, 1 skipped**; `tests/verify-final.mjs` **23 passed, 0 failed**.
- Lưu ý: module 53 local hiện 1.088 dòng / 57.670 B (builder khác vòng 2.4
  đang mở rộng session mobile cho mục 1958; remote 38.151 B là bản 2.3).
  Module 73 chỉ đọc/import các export ổn định của 53, không sửa 53;
  test 53-55-c vẫn PASS trên bản local này.

## File bằng chứng (scratch)

- `~/workspace/.shot-riga24-motion/riga24-browser.json` — kết quả trình
  duyệt thật (1482 live + seek, 1483, 1924, 1974).
- `~/workspace/.shot-riga24-motion/riga24-recorded.json` — landmark thật
  qua đường thuần ở node (1482/1483).
- `~/workspace/.shot-riga24-motion/riga24-multimonitor-gesture.json` —
  getScreenDetails từ click thật (permission prompt → denied trên headless).
- `~/workspace/.shot-riga24-motion/render-preview.png` /
  `render-joints.png` — ảnh path tracer đã xem bằng mắt.
- `~/workspace/.shot-riga24-motion/probe-browser.mjs`,
  `probe-mm-gesture.mjs`, `probe-recorded-landmarks-node.mjs`,
  `probe-render-png.mjs`, `probe.html` — script probe (tái chạy được).
