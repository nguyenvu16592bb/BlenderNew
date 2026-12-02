# RIGA 2.4 — Kiểm mục 1958 (Motion Capture Workspace) trên điện thoại thật

> **Trạng thái:** code xong, đã kiểm bằng mô phỏng mobile trên VM (390×844, tap thật).
> **Chưa đẩy GitHub** — trang live vẫn chạy bản 2.3 cũ. Chỉ kiểm theo hướng dẫn này
> **SAU KHI** parent đẩy vòng 2.4 lên GitHub Pages (sẽ báo link khi đẩy xong).
> Link kiểm: `https://nguyenvu16592bb.github.io/BlenderNew/Rigapro.html`

## Đã sửa gì ở vòng 2.4 (module 53, `js/riga2/53-mocap-mediapipe.js`)

Nút phiên video→clip cũ chỉ có `stop()` + báo frame mỗi 30 frame — trên điện thoại:
bấm không thấy phản hồi ngay, không có %, không hủy được, lỗi chỉ hiện qua toast
(biến mất), video pause thì session chết im. Bản 2.4 thêm (giữ nguyên mọi hàm/chữ ký cũ):

- **`runVideoMocapSession({file, profile, onStatus})`** — chạy trọn gói video→clip:
  kiểm file → nạp model MediaPipe → detect từng frame → dựng clip.
  `onStatus(state)` báo liên tục, mỗi lần kèm `state.text` (chữ tiếng Việt) để ghi
  **lên panel** (không chỉ toast).
- **Tiến trình % + tên bước:** `Đang đọc frame 12/240 (5%)`, các bước
  `Đang kiểm tra file video…` → `Đang nạp MediaPipe…` → `Đang đọc video…` →
  `Đang detect pose…` → `Đang dựng clip…` → `Xong.` Thanh tiến trình lên 100% khi xong.
- **Nút Hủy thật:** dừng giữa chừng, pause video, dọn state sạch, chạy lại được ngay.
  Bấm đúp nút Video trong lúc đang chạy sẽ bị chặn kèm câu báo rõ.
- **Lỗi hiện bằng chữ trên panel, ở lại để đọc:** file `.mov` (iPhone quay ở chế độ
  "Hiệu quả cao") bị từ chối kèm hướng dẫn sửa; CDN chặn/offline, video hỏng,
  autoplay bị chặn đều có câu riêng.
- **Kết quả lưu được:** clip vào clip list (chọn để phát) + tải file `.mocap.json`.
- **Không dùng camera bắt buộc** — chỉ đọc file video user chọn (`.mp4` / `.webm`).
- Video phát **ngay trong lần chạm** để iOS/Android không chặn autoplay; model nạp
  song song. Nếu video ngắn chạy hết trước khi model nạp xong, session tự quay lại
  đầu và phát lại.

## Chuẩn bị video test

- Dùng **video .mp4 đã có trong máy** (khuyên dùng video múa quyền 10 s đã gửi trước —
  cả người trong khung hình, 1 người, sáng rõ). Hoặc quay mới: cả người trong khung,
  dài 5–10 s, quay dọc/ngang đều được.
- **iPhone:** vào Cài đặt → Camera → Định dạng → chọn **"Tương thích nhất"** rồi quay,
  để ra file .mp4. Nếu video cũ là .mov thì chuyển sang .mp4 trước (hoặc xem mục lỗi
  bên dưới để biết câu báo đúng).
- Cần **mạng** lần đầu (tải model MediaPipe từ CDN, vài MB, chỉ 1 lần).

## Các bước kiểm (làm theo thứ tự)

1. **Mở link** trên điện thoại (Chrome/Safari):
   `https://nguyenvu16592bb.github.io/BlenderNew/Rigapro.html`
   Đợi trang nạp xong hẳn (thanh công cụ hiện đủ, không còn xoay).
2. Bấm tab **02 ANIMATION** (hàng tab trên cùng), rồi bấm sub-tab
   **"Animation Timeline"**. Kéo xuống tới thẻ **Mocap** (có nút
   **"📹 Video → Animation (MediaPipe)"**).
3. Bấm nút **"Video → Animation (MediaPipe)"** → chọn video .mp4 trong máy.
4. **Đạt khi thấy, theo thứ tự:**
   - Ngay khi bấm: nút mờ đi (không bấm đúp được) + nút **Hủy** đỏ hiện ra +
     chữ `Đang kiểm tra file video…` rồi `Đang nạp MediaPipe PoseLandmarker (CDN)…`
     (lần đầu chờ vài giây để tải model).
   - Rồi chữ đổi thành `Đang detect pose… "tên-file.mp4" — Đang đọc frame 12/240 (5%)`
     — **số frame và % tăng dần**, thanh tiến trình đầy dần.
   - Khi xong: `Xong "tên-file.mp4": N frame bắt được → clip "MocapVideo" đã thêm
     vào clip list — chọn để phát, hoặc tải file .mocap.json để lưu.` Thanh 100%.
     Clip **MocapVideo** xuất hiện trong danh sách clip, bấm chọn rồi Play thì nhân
     vật cử động theo video.
5. **Thử Hủy:** bấm nút Video với 1 video dài (~10 s), đợi thấy % đang chạy,
   bấm **✕ Hủy phiên mocap**. Đạt khi thấy:
   `Đã hủy phiên mocap "tên-file.mp4" sau N frame — không lưu clip, có thể bấm lại
   nút Video để chạy phiên mới.` Nút Video sáng lại, bấm lại chạy được ngay.
6. **Thử lỗi .mov (nếu có file .mov):** chọn file .mov. Đạt khi thấy ngay:
   `Lỗi mocap "…mov": File .mov không chạy được trên web (iPhone quay ở chế độ
   "Hiệu quả cao" sẽ ra .mov). Cách sửa: trên iPhone vào Cài đặt → Camera →
   Định dạng → chọn "Tương thích nhất" rồi quay lại, hoặc chuyển file sang .mp4
   rồi chọn lại.` — và **không** phải chờ nạp model mới báo lỗi.

## Thấy gì là LỖI (báo lại cho parent, kèm ảnh chụp màn hình)

- Bấm nút Video mà **không có gì thay đổi** (không chữ, không nút Hủy) quá 3 s.
- Chữ đứng yên ở `Đang nạp MediaPipe…` quá 30 s (mạng yếu/CDN chặn — thử lại bằng
  Wi-Fi khác; nếu vẫn vậy thì báo).
- % đứng yên quá 10 s trong lúc video vẫn chạy, hoặc chữ biến mất giữa chừng.
- Bấm Hủy mà video vẫn chạy / % vẫn tăng / không bấm lại được nút Video.
- Chọn file .mov mà báo lỗi chung chung hoặc im lặng (không có câu hướng dẫn iPhone).
- Xong nhưng **không có clip** trong clip list, hoặc clip phát ra nhân vật đứng yên.
- Chữ tràn ra ngoài khung / nút quá nhỏ khó bấm (chụp ảnh lại).

## Bằng chứng đã kiểm trên VM (mô phỏng mobile, chưa phải điện thoại thật)

- Viewport 390×844, touch thật, DSF 2, Chromium headless: nút 340×48 px
  (chuẩn touch ≥ 44 px), chữ status 16 px, không tràn ngang.
- Tap nút → chạy ngay; giữa chừng thấy `Đang đọc frame 2/90 (2%)`; xong:
  `Xong "test-3s.mp4": 68 frame bắt được → clip "MocapVideo" … 17 track` +
  link tải `MocapVideo.mocap.json (98.479 B)`. Hủy sau 34 frame → chạy lại được.
  File .mov → lỗi đúng câu hướng dẫn iPhone. Đường chọn file thật (input file)
  cũng chạy xong.
- Landmarker thật (CDN) **không kiểm được trên VM** (VM chặn CDN — lỗi hiện rõ
  `Failed to fetch … jsdelivr … vision_bundle.mjs`, đúng đường lỗi đã thiết kế).
  Trên điện thoại thật có mạng, bước này phải qua được — đó chính là điều cần user
  kiểm ở bước 4.
- Test logic node: `tests/test-53-mobile.mjs` — **19 passed, 0 failed**
  (start/progress/cancel/error/save + bấm đúp + .mov + play bị chặn).
  Test cũ `test-53-55-c.mjs` vẫn **52 passed, 0 failed, 1 skipped**.
- Ảnh + log: `~/workspace/.shot-riga24-mocap1958/` (`01-before-tap.png`,
  `02-running-progress.png`, `03-done-clip.png`, `04-cancelled.png`,
  `05-mov-error.png`, `06-file-input-done.png`, `07-real-cdn.png`,
  `mobile-probe-report.json`).

## Ghi chú cho integrator (nối panel Rigapro.html sau — KHÔNG sửa ở vòng này)

- Thay `mocapVideoUpload`/`finishMocapVideo` cũ bằng:
  ```js
  const run = await mods.mocapMP.runVideoMocapSession({
    file, profile: profileForPlan(state.planId),
    onStatus: (s) => setText('ws-mcResult', s.text), // + cập nhật thanh % từ s.percent
  });
  // Nút Hủy (thêm vào panel): run.cancel()
  // Kết quả: const res = await run.promise;
  //   res.available -> registerProceduralClip(res.clip.name, res.clip)
  //   + link tải res.export.filename từ res.export.text
  ```
- Giữ `ws-mcResult` làm vùng chữ chính (đã có sẵn); thêm thanh tiến trình
  (đổi `width` theo `s.percent`, 100 khi `step === 'done'`) + nút Hủy đỏ
  (min-height 48 px, chỉ hiện khi đang chạy).
- **2 bẫy CSS gặp khi làm harness:** (1) `.ws-btn { display: block }` sẽ thắng
  thuộc tính `hidden` — nút Hủy không ẩn được nếu không có `.ws-btn[hidden]
  { display: none; }`. (2) Câu lỗi CDN chứa URL rất dài — `ws-mcResult` cần
  `overflow-wrap: break-word` kẻo tràn khung.
- `createVideoMocapSession` cũ vẫn giữ nguyên chữ ký + `onFrame`/`stop()`/
  `getFrames()` nên code cũ không vỡ; chỉ thêm `cancel`/`promise`/`getState`/
  `onProgress`/`onError`/`onDone` (tùy chọn).
