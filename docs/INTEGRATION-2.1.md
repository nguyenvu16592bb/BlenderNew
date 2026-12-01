# Tích hợp RIGA 2.1 — báo cáo vòng gộp (2026-12-02)

Người gộp: integrator vòng 2.1. Phạm vi: chỉ `~/workspace/blendernew-rig-v2/`.
**KHÔNG đẩy GitHub. CHƯA ĐẨY — chờ user phê duyệt.**

## 1. Quyết định sửa xung đột file 41 (bắt buộc, làm đầu tiên)

- Cả A2 và E đều tạo file bắt đầu `41-`: `41-fk-pose.js` (A2) và
  `41-timeline-editor.js` (E). `tests/run-tests.mjs` resolve theo prefix `41-`
  lấy file sort đầu tiên nên chỉ kiểm 1 file.
- **Đã đổi tên:** `js/riga2/41-timeline-editor.js` → `js/riga2/43-timeline-editor.js`
  (43 đang trống). Cập nhật: import trong test (đổi tên test thành
  `tests/test-37-43-e.mjs`, không để 2 file trùng nội dung), header comment
  trong module, `docs/feature-map-e.md`, `docs/ui-spec-e.json`
  (note + `"module": "43-timeline-editor.js"` + disabledReason “Module 43…”).
- Kiểm lại toàn bộ prefix số: `js/riga2/*.js` + `tests/test-*.mjs` — **không còn
  2 file cùng prefix số** (01–43, trừ 26 là harness cũ; 27b là file phụ).
- `27b-autorig-config.js` được harness bỏ qua (prefix `27-` lấy
  `27-bone-factory.js`) — **ghi rõ ở đây, không đổi tên 27b**.
- Lưu ý: `tests/26-tests.js` (`MODULE_SPECS`) chỉ liệt kê module tới 24, nên
  `run-tests.mjs` (89 test) không bao giờ cover module 27–43; các module mới
  được kiểm bằng test riêng từng nhóm (xem §5). Xung đột 41 vì vậy không làm
  sai `run-tests.mjs`, nhưng vẫn phải sửa để khỏi nhầm lẫn khi harness mở rộng.
- Test sau đổi tên: `node tests/test-37-43-e.mjs` → **22 passed, 0 failed**.

## 2. Gộp FEATURE_MAP.md — 2.060 mục

- Gộp bằng script (Python, parse bảng markdown) từ 8 file nhóm, giữ nguyên
  các file nhóm. Kiểm bằng máy: **2.060 dòng mục, số 1–2.060 liên tục, không
  trùng, không thiếu**.
- Tổng: **✅ 1.533 (74,4%) · 🟡 384 (18,6%) · ❌ 143 (6,9%) · ✅+🟡 = 1.917 (93,1%)**.
- Theo nhóm (đếm lại, khớp đúng số nhóm báo — trừ 2 chỗ đề bài ghi sai):
  A1 200 (136/47/17) · A2 350 (123/126/101 — file A2 chỉ ghi 305, số thật 350)
  · B 240 (234/5/1) · C 470 (437/32/1 — đề bài ghi sai 440) · D 210 (190/20/0)
  · E 445 (302/138/5 — đề bài ghi sai 560) · F 70 (70/0/0) · G 75 (41/16/18).
- Theo Level (chỉ tính theo khoảng đề bài nêu rõ, không tự bịa level từng mục):
  Level 1 ✅ 333/630 (52,9%) · Level 2 (506–1160) ✅ 616/655 (94,0%) ·
  Level 3 (1566–1635) ✅ 70/70 (100%) · Level 4 (1441–1500 + 195, 198)
  ✅ 0/62 (0% — 56 🟡, 6 ❌). Các khoảng chưa gán Level (71–200, 1341–1440,
  1501–1565, 1636–1845, 1846–1900, 1976–2060): ✅ 514 · 🟡 117 · ❌ 12.
- ❌ còn lại theo ưu tiên (30 mục đầu trong `FEATURE_MAP.md`): Level 1 trước
  (123 mục — tập trung IK target/pole 201–355), rồi Level 4 (6), Level 2 (2),
  chưa gán Level (12). Level 3: 0 ❌.

## 3. Phát hiện lệch dấu L/R (nhóm A1 — KHÔNG sửa module 07)

- Module 07 `measureLandmarks` khi **không có part box** suy `_L` ở **+X**
  (dòng 170: `sign = side === 'L' ? 1 : -1`, quay mặt +Z); profile 03–06 đặt
  `_L` ở **−X** (vd `shoulder_L` human ở x = −0,23).
- Đo thật vòng tích hợp: không part box → `shoulder_L.x = +0,130`
  (`inferred:torso-edge`); có part box `arm_L` ở −X → `shoulder_L.x = −0,425`
  (`measured:arm_L`, đúng phía).
- `guidedAutoRig` sửa lệch này ở bước naming (16 lần đổi tên trên bounds
  không part box; kiểm trình duyệt: 9 lần đổi tên + 6 warning,
  `shoulder_L` cuối x = −0,011, đúng phía).
- **Không sửa module 07** (nguy cơ regression). Đã thêm 4 test ghi nhận hành
  vi hiện tại vào `tests/test-27-a1.mjs` (126 → **130 PASS**): suy không part
  box (+X), đo có part box (−X), quy ước profile (−X), guidedAutoRig sửa
  về −X. Đã ghi vào `docs/feature-map-a1.md`, `FEATURE_MAP.md`,
  `README_RIGA2.md` §9 và panel Skeleton Editor trong `Rigapro.html`.
- Cách tránh lệch: nạp đủ part box, hoặc chạy `guidedAutoRig` (bước naming).

## 4. Spot-check vòng tích hợp (không tin báo cáo nhóm)

- **Nhóm B** (kiểm 5 mục): #615 Geodesic ✅ GIỮ (chạy thật: vertex gần `arm_L`
  có weight `arm_L 0,794 / arm_R 0,206`); #671 LBS ✅ GIỮ (gập 120° v0 →
  `[0,025, 0,0433, 0]`, xẹp như lý thuyết); #672 DQS ✅ GIỮ (cùng gập v0 →
  `[0,05, 0,0866, 0]`, giữ thể tích hơn); #555 🟡 và #653 ❌ đã đúng, không đổi.
- **Nhóm F** (chạy lại trong Blender 5.1.2 headless thật): smoke
  `tests/blender-smoke.py` **ALL PASS (37 check)**; nhập lại GLB 23 xương ·
  23 group · 3 action · 2 shape key · 1 material · 1 image (#1566 ✅);
  GLTF 21.287 B → nhập lại 21 xương · 1 clip (#1567 ✅); FBX 23 xương ·
  18 action (#1568 ✅); OBJ 1 mesh · 0 xương (#1569 ✅); BLEND 23 xương ·
  3 action (#1570 ✅); GLB xuất 228.292 B, `validate_export_file` OK (#1581 ✅).
- **Kết quả: 0 mục ✅ bị hạ cấp sau spot-check.**

## 5. Khuyết điểm bắt được lúc kiểm trình duyệt (đã sửa trong vòng này)

Kiểm bằng Chromium headless trên VM (CDN three.js của VM không ra được qua
proxy egress nên test harness shim bằng bản three@0.187.0 tải qua curl — cùng
phiên bản pin; `Rigapro.html` không sửa CDN):

1. **Dashboard FEATURE MAP — TOÀN BỘ hiện 0/0/2060** (bug của vòng tích hợp):
   `FEATURE_MAP_ROWS_ALL` lưu status dạng chuỗi `'done'/'partial'/'missing'`
   nhưng `refreshFeatureMapDashboard` index mảng bằng chuỗi → `undefined` →
   `'missing'`. Đã sửa mapping (dùng thẳng chuỗi status). Sau sửa:
   ✅ 1.533 · 🟡 384 · ❌ 143 / 2.060 · 74,4% (+🟡 93,1%).
2. **Xuất BVH tải file `[object Object]`**: `buildBvhText` trả object
   `{format, text, bytes, frames, bones}`, handler cũ tưởng là string
   (`text.length` → `undefined`). Đã sửa dùng `out.text`/`out.bytes`.
   Sau sửa: BVH 25.765 byte · 37 frames · 21 bones, file bắt đầu
   `HIERARCHY` / `ROOT hips` (đã đọc file tải về).
3. **Xuất JSON tải wrapper thay vì clip JSON**: `exportAnimationJson` trả
   `{format, json, bytes, clipName}`; handler cũ `JSON.stringify` cả wrapper.
   Đã sửa dùng `out.json`. Sau sửa: JSON 15.669 byte, parse được,
   `name: Walk`.
4. **Prompt “đấm kiếm” không tạo được clip**: `textToAnimation` (module 37)
   ghi đè `res.clip = null` (spread `...choice` rồi `clip: null`), nên
   handler không biết tên clip để build. **Không sửa module 37** — handler
   lấy tên clip từ `analyzePrompt(prompt).clip` (API có sẵn của module).
   Sau sửa: prompt “đấm kiếm” → clip `Attack`, đã thêm vào clip list.
   (Khuyết điểm này nên sửa ở module 37 trong vòng sau: `textToAnimation`
   nên giữ lại tên clip đã chọn thay vì ghi đè `null`.)
5. **Weight chỉ phủ 1 mesh đầu tiên**: `ensureWeightData` chỉ lấy mesh đầu
   (Head_Mesh, 475 vertex) → auto weight chỉ phủ 5/21 xương, skin compare
   `restRadius=0`. Đã sửa gom vertex từ **tất cả** mesh của rig. Sau sửa:
   5.425 vertex · 21/21 xương có weight; LBS preserved=77,83 · DQS=129,43.
6. **Secondary motion báo 0**: `simulateSecondaryMotion` với `chains: {}`
   mặc định không có chuỗi nào trên profile human. Đã truyền chuỗi cloth
   `spine→chest→neck` theo hips (xương có thật). Sau sửa: maxSecondaryDeg
   4,39 · 3 xương · driver hips.

## 6. Kết quả kiểm chứng thật toàn bộ (vòng tích hợp chạy lại hết)

- `node --check`: 18 file `js/riga2/*.js` mới + inline script `Rigapro.html`
  trích ra — **OK, 0 lỗi**.
- `python3 -m py_compile js/riga2/25-blender-addon.py` — OK.
  `python3 tests/test-25-f.py` — **60 passed, 0 failed**.
- Test nhóm: test-27-a1 **130/0** · test-41-a2 **38/0** · test-28-29-b **42/0** ·
  test-30-33-c **45/0** · test-34-36-d **100/0** · test-37-43-e **22/0** ·
  test-40-g **38/0**.
- `node tests/run-tests.mjs` — **89 passed, 0 failed, 0 skipped**.
  `node tests/verify-final.mjs` — **23 passed, 0 failed**.
  `node js/riga2/check-group-d.mjs` — **64 PASS / 0 FAIL**.
  `node js/riga2/test-13-18.mjs` — **1.778 PASS / 0 FAIL**.
- Blender 5.1.2 headless thật: smoke **37 check ALL PASS**; reimport GLB/FBX/
  OBJ/BLEND + probe GLTF (xem §4).
- Trình duyệt headless (Chromium 1255, http server local, 3 lần chạy):
  **ENGINE: THREE R187 READY · 40/40 module OK · 17/17 tab bấm được ·
  0 pageerror · 0 failed request** (lần chạy cuối, sau khi sửa §5).
  Import thật `RobotExpressive.glb`: **43 xương · 14 clip**, clip `Dance`
  phát được. Demo rig Walk phát được. Ảnh đã xem bằng mắt:
  `~/.shot-riga21/r21-1-dashboard.png` (dashboard + rig đứng T-pose),
  `r21-2-weight.png` (panel Weight Paint), `r21-3-walk.png` (Walk giữa
  chừng, tay/chân tự nhiên, không xoắn khớp), `r21-5-imported.png`,
  `r21-6-imported-play.png` (robot Dance, không biến dạng).
  LƯU Ý: lần chạy 1–2 ENGINE báo `THREE FAILED` do trình duyệt VM không ra
  được CDN qua proxy egress (`ERR_TUNNEL_CONNECTION_FAILED`) — không phải lỗi
  trang; đã shim CDN bằng bản three@0.187.0 tải qua curl trong harness kiểm
  (file `Rigapro.html` không đổi CDN). Trên máy user / GitHub Pages, CDN
  jsdelivr vẫn là đường chính.
- Đo khớp/travel (module 20 `validateClip`, đo lại vòng tích hợp):
  SwordSlash (35): 0,8s · 6 track · ok=true · wrist travel **1,0524 m** ·
  flags 0. SwordThrust (35): wrist **0,4607 m** · ok=true. Gallop (34):
  1s · 17 track · foot travel **0,8683 m** · ok=true · flags 0.
  `verify-final.mjs` giữ 23/0 (Walk wrist 0,0586 m · foot 0,6155 m;
  Attack wrist 0,2268 m, 1 flag limb-dead `hand_L` — cờ warn có sẵn của
  clip Attack, không phải lỗi vòng 2.1).

## 7. Rigapro.html — trước/sau

- Trước: 2.114 dòng · 126.377 byte (sau nhóm G).
- Sau: **2.867 dòng · 257.626 byte** (đo sau lần sửa cuối §5).
- Thêm: 1 thẻ Dashboard FEATURE MAP — TOÀN BỘ + mảng `FEATURE_MAP_ROWS_ALL`
  (2.060 dòng, sinh bằng script từ `FEATURE_MAP.md`, không gõ tay) + import
  18 module mới (27/27b/28/29/30–43, `tryImport` có try/catch như code cũ)
  + panel mới trong các tab sẵn có (không thêm tab, giữ 16 workspace + tab
  Views & Studio của G): Bone Ops + Guided Auto-Rig, Pose Preset + Snap
  per-limb, Weight Paint, Skinning, Constraint/Driver/Hand/Foot Roll,
  Creature/Weapon/Secondary, Keyframe/Curve + Mocap, Retarget Quality,
  Export Pipeline + Project + Blender Addon.
- Kiểm id: **240 id, 0 trùng**.
- Nút disable + lý do (không nút giả): Video→Animation (model),
  Webcam (MediaPipe), Xuất FBX binary, Nén texture.

## 8. Giới hạn còn lại

- **Lệch dấu L/R** (xem §3): module 07 chưa sửa; dùng `guidedAutoRig` hoặc
  đủ part box. Vòng sau nên sửa tận gốc ở module 07 (đổi dấu suy `_L` về −X)
  kèm chạy lại toàn bộ test A1 + verify-final.
- **Khuyết điểm module 37** `textToAnimation` ghi đè `res.clip = null`
  (xem §5.4) — handler đã workaround bằng `analyzePrompt`; vòng sau sửa module.
- **Demo rig rigid-segment**: không có SkinnedMesh/skin weight sẵn — weight
  tạo mới từ mesh, bind/skin đo ở mức dữ liệu; export GLB demo rig rồi
  import lại vẫn 0 xương (giới hạn cũ từ RIGA 2.0, không đổi).
- **Brush vẽ trong viewport theo chuột chưa có** (Weight Paint chỉ paint 1 lần
  tại tâm mesh); kéo gizmo IK/pole trong viewport chưa có; constraint stack
  chưa nối vào playback (chỉ thêm/liệt kê); clip mô phỏng secondary chưa áp
  vào playback (chỉ đo/báo số); creature clip chỉ thêm vào list khi đủ xương
  track (Gallop quadruped không thêm được trên rig human — đúng, không ép).
- **Chưa kiểm điện thoại thật** (chỉ Chromium headless trên VM); chưa kiểm
  qua GitHub Pages (chưa đẩy). Trình duyệt VM không ra được CDN jsdelivr
  (proxy egress) — trên máy user không bị.
- **Layout**: các card mới làm panel workspace cao hơn — phần dưới panel có
  thể bị che bởi khu vực viewport bên dưới khi panel dài (thấy ở ảnh
  Timeline: hàng nút KEYFRAME/CURVE bị che một nửa). Nút vẫn bấm được
  (Playwright đã bấm), nhưng vòng sau nên cho dock cuộn dọc rõ ràng.
- **§8 README** vẫn giữ nội dung trước vòng 2.1 (weight/skinning/Level 3/
  Level 4 đã cũ) — §9 đã cập nhật làm chuẩn mới; §8 cần rà lại ở vòng sau.
- **Không có file nhị phân mới** trong vòng tích hợp (chỉ text). Ảnh kiểm
  trình duyệt nằm ở `~/.shot-riga21/` (không đẩy theo).

## 9. Manifest sẵn sàng đẩy (CHƯA ĐẨY)

Xem `README_RIGA2.md` §10 (đã cập nhật: 80 file text, 2.212.447 byte,
38.064 dòng — không tính `README_RIGA2.md` vì tự tham chiếu).
Entry chính `Rigapro.html` (2.867 dòng). Chỉ file text, không GLB,
không `docs/shots/*.png`, không `__pycache__` (đã xoá).
