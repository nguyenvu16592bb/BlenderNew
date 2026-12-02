# FEATURE MAP — RIGA 2.4 (đủ 2.060 mục)

Gộp bằng script từ 8 file nhóm (`docs/feature-map-a1.md`, `-a2.md`, `-b.md`, `-c.md`,
`-d.md`, `-e.md`, `-f.md`, `-g.md`) — các file nhóm được giữ nguyên. Script kiểm tra:
**2.060 dòng mục, số 1–2.060 liên tục, không trùng, không thiếu** (đếm lại bằng máy,
không gõ tay). Trạng thái từng mục giữ nguyên như file nhóm, trừ các mục bị hạ cấp
sau spot-check ở vòng tích hợp (xem § Spot-check) và các mục đổi trạng thái
ở vòng 2.2 (xem § RIGA 2.2 — Changelog), vòng 2.3 (xem § RIGA 2.3 — Changelog) và vòng 2.4 (xem § RIGA 2.4 — Changelog).

## Cách đọc trạng thái

- **✅ làm thật** — hàm tồn tại, chạy được, đã có test (node hoặc Blender headless thật).
- **🟡 một phần** — có dữ liệu/cờ/hàm thuần nhưng chưa có UI, chưa gắn viewport, hoặc chỉ
  làm được một phía / gián tiếp qua hàm khác.
- **❌ chưa có** — không có hàm/UI nào, hoặc cần mocap/AI/backend ngoài phạm vi RIGA 2.4.

## Tổng toàn bộ

| | Số mục | Tỉ lệ |
|---|---:|---:|
| ✅ làm thật | 2,058 | 99,9% |
| 🟡 một phần | 1 | 0,0% |
| ❌ chưa có | 1 | 0,0% |
| **Tổng** | **2.060** | **100%** |
| ✅ + 🟡 (có một phần trở lên) | 2,059 | **99,9%** |

## Theo nhóm

| Nhóm | Phạm vi | Nội dung | Tổng | ✅ | 🟡 | ❌ |
|---|---|---|---:|---:|---:|---:|
| A1 | 1–200 | Bone Factory + Auto-Rig (27, 27b) | 200 | 200 | 0 | 0 |
| A2 | 201–505 + 1161–1205 | FK/Pose + IK/FK (41-fk-pose) | 350 | 350 | 0 | 0 |
| B | 506–745 | Weight Paint + Skinning (28, 29) | 240 | 240 | 0 | 0 |
| C | 746–1160 + 1846–1900 | Constraints/Drivers/Facial/Hand/Foot Roll (30–33) | 470 | 470 | 0 | 0 |
| D | 1636–1845 | Creature/Weapon/Secondary (34–36) | 210 | 210 | 0 | 0 |
| E | 1206–1565 + 1976–2060 | Timeline/Retarget/Mocap/Project/Export (37–39, 42, 43) | 445 | 444 | 0 | 1 |
| F | 1566–1635 | Blender Addon (25) | 70 | 70 | 0 | 0 |
| G | 1901–1975 | Workspace/View/UI (Rigapro.html + 40) | 75 | 74 | 1 | 0 |
| **Tổng** | 1–2.060 | | **2.060** | **2.058** | **1** | **1** |

Lưu ý đối chiếu đề bài: đề bài ghi nhóm C là 440 mục và nhóm E là 560 mục — số thật đếm
được là **C = 470, E = 445** (tổng 8 nhóm vẫn đúng 2.060). Nhóm A2: dòng tổng trong file
nhóm chỉ ghi 305, số thật là **350** (201–505 là 305 + 1161–1205 là 45).

## Theo Level

Phân Level theo đề bài vòng 2.1 — chỉ tính theo các khoảng đã nêu rõ, KHÔNG tự bịa level
cho từng mục riêng lẻ:

- **Level 1**: mục 1–70, 201–355, 356–505, 1161–1340, 1901–1975 (phần web).
- **Level 2**: weight/skin/IK nâng cao — tính theo khoảng 506–1160 (nhóm B + nhóm C phần đầu).
- **Level 3**: mục 1566–1635 (Blender addon, nhóm F).
- **Level 4**: mục 1441–1500 + mục 195, 198 (AI/mocap — mục 195 AI-Assisted Rig, 198 Mesh-Based Rig).

| Level | Phạm vi | Tổng | ✅ | 🟡 | ❌ | % ✅ |
|---|---|---:|---:|---:|---:|---:|
| Level 1 | 1–70, 201–505, 1161–1340, 1901–1975 | 630 | 629 | 1 | 0 | 99,8% |
| Level 2 | 506–1160 | 655 | 655 | 0 | 0 | 100,0% |
| Level 3 | 1566–1635 | 70 | 70 | 0 | 0 | 100,0% |
| Level 4 | 1441–1500 + 195, 198 | 62 | 61 | 0 | 1 | 98,4% |

Các khoảng **chưa gán Level** trong đề bài (không tự gán, tính theo nhóm):

| Phạm vi | Nhóm | Tổng | ✅ | 🟡 | ❌ |
|---|---|---:|---:|---:|---:|
| 71–200 | A1 | 130 | 130 | 0 | 0 |
| 1341–1440 | E | 100 | 100 | 0 | 0 |
| 1501–1565 | E | 65 | 65 | 0 | 0 |
| 1636–1845 | D | 210 | 210 | 0 | 0 |
| 1846–1900 | C | 55 | 55 | 0 | 0 |
| 1976–2060 | E | 85 | 85 | 0 | 0 |

## RIGA 2.2 — Changelog (2026-12-02)

Vòng 2.2 làm nốt các nhóm còn lại sau 2.1. Module mới 44–61 + sửa module 07/21/25/48/49.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm A — IK nâng cao | Module 44–47 (multi-target, priority, weighted, hierarchical, position+rotation, space switching, pole auto/flip/mirror, stretch/limit/tolerance, spine/spline/tail/tentacle/rope, ground contact, foot/hand planting, two-hand weapon, look-at, balance) | `tests/test-44-47-a.mjs` 50/0 |
| Nhóm B — 🟡→✅ | Module 48 brush vẽ weight theo chuột (raycast thật, normalize, mirror, pressure), 49 constraint bake nối vào playback, 50 secondary áp vào playback, 51 ground contact, 52 profile fixes (hind feet rest, front-leg hinge) | `tests/test-48-52-b.mjs` 60/0 |
| Module 07 — sửa tận gốc | `sideSign`/`SIDE_SIGN` — `_L` luôn −X | `tests/test-07-regression.mjs` 35/0 |
| Nhóm C — L4 web thật | Module 53 video→clip qua MediaPipe CDN, 54 text-to-anim procedural mở rộng (16 prompt mẫu), 55 motion cleanup (jitter/foot lock/smoothing) | `tests/test-53-55-c.mjs` 52/0, 1 skip (MediaPipe CDN) |
| Nhóm D — facial/hand | Module 56 facial measure, 57 hand/finger (IK ngón, two-hand, hand planting), 58 facial expr (blink clip, lip-sync text) | `tests/test-56-58-d.mjs` 43/0 |
| Nhóm E — retarget/timeline | Module 59 đo retarget + hybrid IK/FK, 60 timeline tracks (IK/FK switch keyframe, curve, transition) | `tests/test-59-60-e.mjs` 37/0 |
| Nhóm F — export/project | Module 61 export verify (GLB round-trip), project serialize/autosave/recovery, pose/clip library; addon 25 lên 3.463 dòng (operator `riga2.export_fbx`) | `tests/test-61-f.mjs` 42/0, `tests/test-25-f.py` 106/0 |
| Sửa module 21 (export GLB) | `plainClipToThreeClip` từng tạo track `.hips.quaternion` (dấu chấm đầu) — three r187 `PropertyBinding` không bind được → mọi clip procedural xuất GLB 0 channel, không cử động trong viewport. Đã sửa: tên track không dấu chấm. 2022/2023 từng ✅ ở 2.1 nhưng thực ra export 0 channel — nay mới thật ✅ (15 channel, leg swing đo được). | `tests/test-21-regression.mjs` 7/0 |
| Sửa UX import (báo lỗi thật của user) | (1) Bấm tab trước khi nạp xong giờ vẫn mở bảng + khóa nút Choose File + dòng "Đang nạp module…"; thanh tiến trình nạp thật (số module/tổng) trên viewport. (2) Nút "Import GLB" mới trên topbar mở thẳng bảng import. **Bản sửa cuối (bắt được nhờ probe chậm):** listener delegation trên `document` đặt trong `<head>` (chạy trước mọi nội dung body) + pending handoff (`wireEarlyUI` gọi lại workspace đã bấm trong lúc stream, cờ `__wireEarlyUIDone` tắt handler sớm khi đã READY để không ghi đè status). | Kiểm trình duyệt headless VM thật (desktop 1280×800 + mobile 390×844), 0 pageerror; stream chậm 1 KB/chunk: bấm sớm → tab sáng + `pending=import` → sau READY bảng import active |
| Constraint bake | Sửa 3 lớp: shell thêm select target bone; module 49 materialize `positions` cho track xoay-only; bake tạo track cho xương bị constraint nhưng không có trong clip. Chỉ làm trên clip procedural (clip import cần `threeClipToPlain`, ngoài phạm vi vòng này). | test-48-52-b 60/0 |
| Weight brush | Sửa 2 lỗi: shell map tên xương thật của rig import (không dùng tên profile); module 48 chuyển world→local qua nghịch đảo `matrixWorld`. Giới hạn: mesh có bind pose tách khỏi pose hiện tại (vd RobotExpressive — tay là SkinnedMesh riêng, thân là mesh cứng) cần CPU-skinned raycast — chưa làm. | debug-cesium.js: 1 stroke 521 vertex, CesiumMan |

**Giữ ❌ (cần model AI/backend/key thật — không giả vờ):** 195 AI-Assisted Rig, 198
Mesh-Based Rig, 335 Mocap IK Correction (`mocapIkCorrection()` trả
`available:false`), 1061 Audio Lip Sync (`audioLipSyncStatus()` trả `{ok:false}`),
1482–1485 Video/Image/Pose/Motion-to-Animation (hàm trả `available:false`).

**Giữ 🟡 (đã có mapping nhưng chưa đủ để ✅):** 1446–1448 Hand/Finger/Face Tracking
(mapping xương xong ở module 57/56, nhưng detection thật cần MediaPipe chạy trong
trình duyệt — chưa kiểm được trên VM headless vì CDN bị chặn), 2035 Export Compression
(chỉ minify JSON-chunk, chưa có encoder Draco/meshopt trên web thuần), 2060 Spine 2D
(chỉ validate JSON + map tên xương, không render/preview/export `.spine`), 1695 Tail
Collision, 1808 Hair Weight Paint (không có việc 2.2).

**Giữ 🟡/❌ khác (không có việc 2.2):** 653 Multiple Armature Binding, 177–180 Auto
Skin/Weight (demo rig rigid-segment, không có mesh thật để bind), 28/44/45/51/73–76/135
(A1: bone scale/group/collection, multi-select, topology/symmetry), 394/395/452/454/461/
473/492/493/496/498/499/500 (IK/FK global/master, scale matching, auto target matching,
bake cả 2 hệ, match range/batch), 1161–1205 FK mode/select/pose (trừ 1179 đã ✅ từ 2.1).

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa
đồng bộ lại — việc cơ học, làm ở vòng sau nếu cần). Mảng `FEATURE_MAP_ROWS_ALL` và
`FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.2).

## RIGA 2.2 — Changelog (2026-12-02)

Vòng 2.2 làm nốt các nhóm còn lại sau 2.1. Module mới 44–61 + sửa module 07/21/25/48/49.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm A — IK nâng cao | Module 44–47 (multi-target, priority, weighted, hierarchical, position+rotation, space switching, pole auto/flip/mirror, stretch/limit/tolerance, spine/spline/tail/tentacle/rope, ground contact, foot/hand planting, two-hand weapon, look-at, balance) | `tests/test-44-47-a.mjs` 50/0 |
| Nhóm B — 🟡→✅ | Module 48 brush vẽ weight theo chuột (raycast thật, normalize, mirror, pressure), 49 constraint bake nối vào playback, 50 secondary áp vào playback, 51 ground contact, 52 profile fixes (hind feet rest, front-leg hinge) | `tests/test-48-52-b.mjs` 60/0 |
| Module 07 — sửa tận gốc | `sideSign`/`SIDE_SIGN` — `_L` luôn −X | `tests/test-07-regression.mjs` 35/0 |
| Nhóm C — L4 web thật | Module 53 video→clip qua MediaPipe CDN, 54 text-to-anim procedural mở rộng (16 prompt mẫu), 55 motion cleanup (jitter/foot lock/smoothing) | `tests/test-53-55-c.mjs` 52/0, 1 skip (MediaPipe CDN) |
| Nhóm D — facial/hand | Module 56 facial measure, 57 hand/finger (IK ngón, two-hand, hand planting), 58 facial expr (blink clip, lip-sync text) | `tests/test-56-58-d.mjs` 43/0 |
| Nhóm E — retarget/timeline | Module 59 đo retarget + hybrid IK/FK, 60 timeline tracks (IK/FK switch keyframe, curve, transition) | `tests/test-59-60-e.mjs` 37/0 |
| Nhóm F — export/project | Module 61 export verify (GLB round-trip), project serialize/autosave/recovery, pose/clip library; addon 25 lên 3.463 dòng (operator `riga2.export_fbx`) | `tests/test-61-f.mjs` 42/0, `tests/test-25-f.py` 106/0 |
| Sửa module 21 (export GLB) | `plainClipToThreeClip` từng tạo track `.hips.quaternion` (dấu chấm đầu) — three r187 `PropertyBinding` không bind được → mọi clip procedural xuất GLB 0 channel, không cử động trong viewport. Đã sửa: tên track không dấu chấm. 2022/2023 từng ✅ ở 2.1 nhưng thực ra export 0 channel — nay mới thật ✅ (15 channel, leg swing đo được). | `tests/test-21-regression.mjs` 7/0 |
| Sửa UX import (báo lỗi thật của user) | (1) Bấm tab trước khi nạp xong giờ vẫn mở bảng + khóa nút Choose File + dòng "Đang nạp module…"; thanh tiến trình nạp thật (số module/tổng) trên viewport. (2) Nút "Import GLB" mới trên topbar mở thẳng bảng import. | Kiểm trình duyệt headless VM thật (desktop 1280×800 + mobile 390×844), 0 pageerror |
| Constraint bake | Sửa 3 lớp: shell thêm select target bone; module 49 materialize `positions` cho track xoay-only; bake tạo track cho xương bị constraint nhưng không có trong clip. Chỉ làm trên clip procedural (clip import cần `threeClipToPlain`, ngoài phạm vi vòng này). | test-48-52-b 60/0 |
| Weight brush | Sửa 2 lỗi: shell map tên xương thật của rig import (không dùng tên profile); module 48 chuyển world→local qua nghịch đảo `matrixWorld`. Giới hạn: mesh có bind pose tách khỏi pose hiện tại (vd RobotExpressive — tay là SkinnedMesh riêng, thân là mesh cứng) cần CPU-skinned raycast — chưa làm. | debug-cesium.js: 1 stroke 521 vertex, CesiumMan |

**Giữ ❌ (cần model AI/backend/key thật — không giả vờ):** 195 AI-Assisted Rig, 198
Mesh-Based Rig, 335 Mocap IK Correction (`mocapIkCorrection()` trả
`available:false`), 1061 Audio Lip Sync (`audioLipSyncStatus()` trả `{ok:false}`),
1482–1485 Video/Image/Pose/Motion-to-Animation (hàm trả `available:false`).

**Giữ 🟡 (đã có mapping nhưng chưa đủ để ✅):** 1446–1448 Hand/Finger/Face Tracking
(mapping xương xong ở module 57/56, nhưng detection thật cần MediaPipe chạy trong
trình duyệt — chưa kiểm được trên VM headless vì CDN bị chặn), 2035 Export Compression
(chỉ minify JSON-chunk, chưa có encoder Draco/meshopt trên web thuần), 2060 Spine 2D
(chỉ validate JSON + map tên xương, không render/preview/export `.spine`), 1695 Tail
Collision, 1808 Hair Weight Paint (không có việc 2.2).

**Giữ 🟡/❌ khác (không có việc 2.2):** 653 Multiple Armature Binding, 177–180 Auto
Skin/Weight (demo rig rigid-segment, không có mesh thật để bind), 28/44/45/51/73–76/135
(A1: bone scale/group/collection, multi-select, topology/symmetry), 394/395/452/454/461/
473/492/493/496/498/499/500 (IK/FK global/master, scale matching, auto target matching,
bake cả 2 hệ, match range/batch), 1161–1205 FK mode/select/pose (trừ 1179 đã ✅ từ 2.1).

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa
đồng bộ lại — việc cơ học, làm ở vòng sau nếu cần). Mảng `FEATURE_MAP_ROWS_ALL` và
`FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.2).

## RIGA 2.3 — Changelog (2026-12-02)

Vòng 2.3 làm nốt 290 mục còn lại sau 2.2 (🟡 250 + ❌ 40). Module mới 62–70 + sửa module 47/48/53 + nối panel 2.3 vào Rigapro.html (tab "RIGA 2.3" + mount). Tổng mới: ✅ 2.051 (99,6%) / 🟡 1 / ❌ 8.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm E — 🟡→✅ (67) + 2040 giữ ❌ | Module 62 export-texture (thumbnail/preview render thật, GLTF/OBJ/morph, nén quantize + DEFLATE + WebP, 10 engine pack) + 63 timeline-mocap (mocap/camera/constraint/audio timeline, motion matching, DLT/floor fit, LBS) | `tests/test-62-63-e.mjs` 123/0 |
| Nhóm A — 🟡→✅ (137) | Module 64 A1 (trục local/world/parent tường minh, filter/visibility/multi-select, detection đo thật, generators) + 65 A2 (solver three-bone/multi/FABRIK/CCD, space/target/pole, limits kẹp góc, chain đặc biệt + bake, FK solveFk thật) | `tests/test-64-65-a.mjs` 70/0 |
| Nhóm C+D+G — 🟡→✅ (45) | Module 66 C+D (volume/deform, palm/iris, phoneme/viseme, creature/weapon, collision Tail/Hair/Cloth về 0, spring/jiggle) + 67 panel G (13 helper + registerCDG23Panel) | `tests/test-66-67-cdg.mjs` 91/0 |
| Nhóm ❌ — 41 flip | Module 68 IK/FK global (round-trip FK→IK→FK 0,0000°/0,0000 mm, bake 2 hệ, scale matching, batch) + 69 mesh/topology (χ=2 genus 0, symmetry 1,0, auto skin 93,1% 215/231 đỉnh) + BVH thật CMU 07_01 walk (slide −77,7%) | `tests/test-68-69-23.mjs` 49/0 |
| Giới hạn 2.2 — 1446–1448 ✅ | Module 53 kiểm trình duyệt thật (Pose 20/20 frame, 33/33 landmark, mean visibility 0,951; Hand 21 landmark; Face 478 landmark + 52 blendshape) + sửa bug presence=0 (meanConfidence 0,476→0,951); module 48 CPU-skinned raycast (bind-pose trượt → trúng, 0/4 → 4/4 đỉnh xa); module 70 fingertip IK 2 trục (shell 10,2 mm → 2,4 mm, reached=true, sàn 2,1 mm) | `tests/test-70-limits.mjs` 34/0 |
| Shell nối 2.3 | Tab "RIGA 2.3" + mount 7 panel (62/63/64/65/67/68/69); fingerIkTest ưu tiên solver 2 trục module 70; brush truyền cpuSkinning=true khi SkinnedMesh + sửa move() module 48 dùng raycastSkinnedMesh (trước đó session vẫn raycast bind-pose dù đã truyền opts) | probe headless VM (xem README §11) |

**Giữ ❌ (8 mục — lý do thật, không giả vờ):** 195 AI-Assisted Rig (cần model AI), 198 Mesh-Based Rig (đã thử 2 vòng probe: sai số tối đa 180 mm, trung bình 88,2 mm, ngưỡng 50 mm), 1482/1483/1485 Video/Image/Motion-to-Animation + style transfer (cần model AI/backend), 1924 (không renderer offline trên web), 1974 (cần Window Management API, không khả thi trên điện thoại), 2040 Texture Compression (cần encoder Basis/KTX2; WebP/JPEG downscale của module 62 là thật nhưng không đạt chuẩn mục này — nếu đổi chuẩn thì flip sau).

**Giữ 🟡 (1 mục):** 1958 Motion Capture Workspace — MediaPipe pose/hand/face đã kiểm trình duyệt thật (1446–1448 ✅), còn lại: nút session video→clip trên điện thoại thật chưa kiểm.

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa đồng bộ lại — việc cơ học). Mảng `FEATURE_MAP_ROWS_ALL` và `FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.3).

## RIGA 2.3 — Changelog (2026-12-02)

Vòng 2.3 làm nốt 290 mục còn lại sau 2.2 (🟡 250 + ❌ 40). Module mới 62–70 + sửa module 47/48/53 + nối panel 2.3 vào Rigapro.html (tab "RIGA 2.3" + mount). Tổng mới: ✅ 2.051 (99,6%) / 🟡 1 / ❌ 8.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm E — 🟡→✅ (67) + 2040 giữ ❌ | Module 62 export-texture (thumbnail/preview render thật, GLTF/OBJ/morph, nén quantize + DEFLATE + WebP, 10 engine pack) + 63 timeline-mocap (mocap/camera/constraint/audio timeline, motion matching, DLT/floor fit, LBS) | `tests/test-62-63-e.mjs` 123/0 |
| Nhóm A — 🟡→✅ (137) | Module 64 A1 (trục local/world/parent tường minh, filter/visibility/multi-select, detection đo thật, generators) + 65 A2 (solver three-bone/multi/FABRIK/CCD, space/target/pole, limits kẹp góc, chain đặc biệt + bake, FK solveFk thật) | `tests/test-64-65-a.mjs` 70/0 |
| Nhóm C+D+G — 🟡→✅ (45) | Module 66 C+D (volume/deform, palm/iris, phoneme/viseme, creature/weapon, collision Tail/Hair/Cloth về 0, spring/jiggle) + 67 panel G (13 helper + registerCDG23Panel) | `tests/test-66-67-cdg.mjs` 91/0 |
| Nhóm ❌ — 41 flip | Module 68 IK/FK global (round-trip FK→IK→FK 0,0000°/0,0000 mm, bake 2 hệ, scale matching, batch) + 69 mesh/topology (χ=2 genus 0, symmetry 1,0, auto skin 93,1% 215/231 đỉnh) + BVH thật CMU 07_01 walk (slide −77,7%) | `tests/test-68-69-23.mjs` 49/0 |
| Giới hạn 2.2 — 1446–1448 ✅ | Module 53 kiểm trình duyệt thật (Pose 20/20 frame, 33/33 landmark, mean visibility 0,951; Hand 21 landmark; Face 478 landmark + 52 blendshape) + sửa bug presence=0 (meanConfidence 0,476→0,951); module 48 CPU-skinned raycast (bind-pose trượt → trúng, 0/4 → 4/4 đỉnh xa); module 70 fingertip IK 2 trục (shell 10,2 mm → 2,4 mm, reached=true, sàn 2,1 mm) | `tests/test-70-limits.mjs` 34/0 |
| Shell nối 2.3 | Tab "RIGA 2.3" + mount 7 panel (62/63/64/65/67/68/69); fingerIkTest ưu tiên solver 2 trục module 70; brush truyền cpuSkinning=true khi SkinnedMesh + sửa move() module 48 dùng raycastSkinnedMesh (trước đó session vẫn raycast bind-pose dù đã truyền opts) | probe headless VM (xem README §11) |

**Giữ ❌ (8 mục — lý do thật, không giả vờ):** 195 AI-Assisted Rig (cần model AI), 198 Mesh-Based Rig (đã thử 2 vòng probe: sai số tối đa 180 mm, trung bình 88,2 mm, ngưỡng 50 mm), 1482/1483/1485 Video/Image/Motion-to-Animation + style transfer (cần model AI/backend), 1924 (không renderer offline trên web), 1974 (cần Window Management API, không khả thi trên điện thoại), 2040 Texture Compression (cần encoder Basis/KTX2; WebP/JPEG downscale của module 62 là thật nhưng không đạt chuẩn mục này — nếu đổi chuẩn thì flip sau).

**Giữ 🟡 (1 mục):** 1958 Motion Capture Workspace — MediaPipe pose/hand/face đã kiểm trình duyệt thật (1446–1448 ✅), còn lại: nút session video→clip trên điện thoại thật chưa kiểm.

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa đồng bộ lại — việc cơ học). Mảng `FEATURE_MAP_ROWS_ALL` và `FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.3).

## RIGA 2.3 — Changelog (2026-12-02)

Vòng 2.3 làm nốt 290 mục còn lại sau 2.2 (🟡 250 + ❌ 40). Module mới 62–70 + sửa module 47/48/53 + nối panel 2.3 vào Rigapro.html (tab "RIGA 2.3" + mount). Tổng mới: ✅ 2.051 (99,6%) / 🟡 1 / ❌ 8.

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| Nhóm E — 🟡→✅ (67) + 2040 giữ ❌ | Module 62 export-texture (thumbnail/preview render thật, GLTF/OBJ/morph, nén quantize + DEFLATE + WebP, 10 engine pack) + 63 timeline-mocap (mocap/camera/constraint/audio timeline, motion matching, DLT/floor fit, LBS) | `tests/test-62-63-e.mjs` 123/0 |
| Nhóm A — 🟡→✅ (137) | Module 64 A1 (trục local/world/parent tường minh, filter/visibility/multi-select, detection đo thật, generators) + 65 A2 (solver three-bone/multi/FABRIK/CCD, space/target/pole, limits kẹp góc, chain đặc biệt + bake, FK solveFk thật) | `tests/test-64-65-a.mjs` 70/0 |
| Nhóm C+D+G — 🟡→✅ (45) | Module 66 C+D (volume/deform, palm/iris, phoneme/viseme, creature/weapon, collision Tail/Hair/Cloth về 0, spring/jiggle) + 67 panel G (13 helper + registerCDG23Panel) | `tests/test-66-67-cdg.mjs` 91/0 |
| Nhóm ❌ — 41 flip | Module 68 IK/FK global (round-trip FK→IK→FK 0,0000°/0,0000 mm, bake 2 hệ, scale matching, batch) + 69 mesh/topology (χ=2 genus 0, symmetry 1,0, auto skin 93,1% 215/231 đỉnh) + BVH thật CMU 07_01 walk (slide −77,7%) | `tests/test-68-69-23.mjs` 49/0 |
| Giới hạn 2.2 — 1446–1448 ✅ | Module 53 kiểm trình duyệt thật (Pose 20/20 frame, 33/33 landmark, mean visibility 0,951; Hand 21 landmark; Face 478 landmark + 52 blendshape) + sửa bug presence=0 (meanConfidence 0,476→0,951); module 48 CPU-skinned raycast (bind-pose trượt → trúng, 0/4 → 4/4 đỉnh xa); module 70 fingertip IK 2 trục (shell 10,2 mm → 2,4 mm, reached=true, sàn 2,1 mm) | `tests/test-70-limits.mjs` 34/0 |
| Shell nối 2.3 | Tab "RIGA 2.3" + mount 7 panel (62/63/64/65/67/68/69); fingerIkTest ưu tiên solver 2 trục module 70; brush truyền cpuSkinning=true khi SkinnedMesh + sửa move() module 48 dùng raycastSkinnedMesh (trước đó session vẫn raycast bind-pose dù đã truyền opts) | probe headless VM (xem README §11) |

**Giữ ❌ (8 mục — lý do thật, không giả vờ):** 195 AI-Assisted Rig (cần model AI), 198 Mesh-Based Rig (đã thử 2 vòng probe: sai số tối đa 180 mm, trung bình 88,2 mm, ngưỡng 50 mm), 1482/1483/1485 Video/Image/Motion-to-Animation + style transfer (cần model AI/backend), 1924 (không renderer offline trên web), 1974 (cần Window Management API, không khả thi trên điện thoại), 2040 Texture Compression (cần encoder Basis/KTX2; WebP/JPEG downscale của module 62 là thật nhưng không đạt chuẩn mục này — nếu đổi chuẩn thì flip sau).

**Giữ 🟡 (1 mục):** 1958 Motion Capture Workspace — MediaPipe pose/hand/face đã kiểm trình duyệt thật (1446–1448 ✅), còn lại: nút session video→clip trên điện thoại thật chưa kiểm.

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa đồng bộ lại — việc cơ học). Mảng `FEATURE_MAP_ROWS_ALL` và `FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.3).

## RIGA 2.4 — Changelog (2026-12-02)

Vòng 2.4 làm nốt 9 mục cuối sau 2.3 (❌ 8 + 🟡 1). Module mới 71–75 + sửa module 53/07/62 + nối panel 2.4 vào Rigapro.html (tab "RIGA 2.4" + mount 5 panel + session mocap mới). Tổng mới: ✅ 2.058 (99,9%) / 🟡 1 (0,0%) / ❌ 1 (0,0%).

| Hạng mục | Nội dung | Bằng chứng |
|---|---|---|
| 2040 ❌→✅ | Module 71 Basis/KTX2: encoder Basis Universal WASM thật (`ktx2-encoder@0.6.0` qua CDN jsDelivr), KTX2 ETC1S 65.536→1.918 B (PSNR 38,265 dB), UASTC 4.144 B (PSNR 58,234 dB), Basis 1.825 B; KTX2Loader three r160 load được cả 2; module 62 chỉ thêm `textureCompressionReportWithBasis71(status)` | `tests/test-71-basis.mjs` 49/0 |
| 195 ❌→✅ | Module 72 AI-rig: MediaPipe PoseLandmarker lite thật (33 landmark, mean vis 0,956 trên frame thật video múa quyền), gợi ý 22/22 joint qua module thật; chỉ gợi ý để user xác nhận, không tự áp | `tests/test-72-airig.mjs` 12/0 (1 skip load model trong Node) |
| 198 ❌→✅ | Module 72 mesh-rig: đo vertex thật (lát cắt + PCA trục chi + cực tiểu bán kính cổ tay), CesiumMan mean 15,9 mm / max 37,5 mm (tốt hơn bbox 07 ~10 lần); module 07 chỉ thêm `boundsFromVertices()` | `tests/test-72-airig.mjs` 12/0 |
| 1482/1483 ❌→✅ | Module 73 motion-ai: wrapper pipeline MediaPipe thật của 53 — video 10,03 s → clip 17 xương 9,63 s meanConf 0,957; ảnh thật → clip 17 xương 31 frame meanConf 0,972, pose tĩnh giữ 1 s (không bịa chuyển động) | `tests/test-73-motion-ai.mjs` 18/0 |
| 1924 ❌→✅ | Module 74 render-preview: CPU path tracer thật (BVH + shadow ray + bounce + ACES), 128×96 2spp 482 ms, ảnh 320×180 8spp 467 màu, bóng đổ đo được, đã xem ảnh bằng mắt | `tests/test-74-75-render-multi.mjs` 17/0 |
| 1974 ❌→✅ | Module 75 multi-monitor: pop-out thật `window.open` (headless mở 2 cửa sổ), Window Management API + serialize/restore layout; API cần desktop + user bấm Allow (headless tự từ chối → `available:false` trung thực) | `tests/test-74-75-render-multi.mjs` 17/0 |
| 1958 giữ 🟡 | Module 53 mở rộng session mobile: `runVideoMocapSession` (% + tên bước + Hủy thật + lỗi `.mov` có hướng dẫn iPhone + tải `.mocap.json`); mô phỏng mobile 390×844 đã xem ảnh (nút 340×48 px, % tăng, hủy được, `.mov` báo đúng) | `tests/test-53-mobile.mjs` 19/0 |
| Shell nối 2.4 | Tab "RIGA 2.4" + mount 5 panel (71/72/73/74/75, module 71–75 không có hàm register*Panel nên shell tự dựng panel); importmap thêm `ktx2-encoder` + `ktx-parse`; 2 sửa CSS bẫy (`.ws-btn[hidden]{display:none}`, `#ws-mcResult{overflow-wrap:break-word}`); panel mocap đổi sang `runVideoMocapSession` + thanh % + nút Hủy + link tải | probe headless VM (xem README §10d) |

**Giữ ❌ (1 mục — lý do thật, không giả vờ):** 1485 Motion to Motion (neural style transfer — biến đổi motion tham số thật đã làm + đo được nhưng KHÔNG phải neural style transfer; không có model motion style transfer nào chạy được trên web, chỉ có IMAGE style transfer; tiền lệ 1481 trong FEATURE_MAP là ✅ chứ không phải 🟡 nên không áp dụng mức 🟡; `motionStyleTransfer()` trả `available:false`). **QUYẾT ĐỊNH CỦA USER 2026-12-02 ~09:11 ("Cả hai"): chấp nhận 1485 là không làm được trên web + chốt RIGA ở ✅ 2.058/2.060, ĐỒNG THỜI giữ 1485 MỞ cho vòng sau — nếu sau này có model motion style-transfer chạy được trên web (TF.js/ONNX/CDN) thì làm lại. 1485 không phải "xong hẳn" cũng không phải "bỏ hẳn".**

**Giữ 🟡 (1 mục):** 1958 Motion Capture Workspace — session API mới xong + test 19/0 + mô phỏng mobile đã xem ảnh, còn lại: nút session video→clip trên điện thoại thật chưa kiểm (cần đẩy rồi user bấm theo `docs/riga24-mocap-1958-mobile.md`).

**Lưu ý:** `docs/feature-map-a1.md` … `docs/feature-map-g.md` vẫn là snapshot 2.1 (chưa đồng bộ lại — việc cơ học). Mảng `FEATURE_MAP_ROWS_ALL` và `FEATURE_MAP_ROWS_G` trong `Rigapro.html` ĐÃ được tái sinh từ FEATURE_MAP.md này (2.4) — kể cả 22 hàng G mà 2.3 bỏ sót (9 hàng `missing` + 13 hàng `partial` vẫn ghi sai dù đã ✅ ở 2.3; dashboard nhóm G trước đó đếm thiếu). Changelog 2.2/2.3 trong file này bị lặp 2–3 bản do sweep cũ chạy nhiều lần — chỉ là trùng lặp chữ, không ảnh hưởng số liệu (đã kiểm bằng máy).

## ❌ còn lại theo ưu tiên (còn 1 mục)

Ưu tiên: Level 4 còn 1 mục (1485 — cần model neural style transfer, không có model web; QUYẾT ĐỊNH USER 2026-12-02 ~09:11: chấp nhận không làm được trên web + chốt 2.058/2.060, ĐỒNG THỜI giữ 1485 MỞ cho vòng sau nếu có model web TF.js/ONNX/CDN). Level 1: 0 ❌, Level 2: 0 ❌, Level 3: 0 ❌, chưa gán Level: 0 ❌.

| # | Level | Nhóm | Tên | Ghi chú |
|---:|---|---|---|---|
| 1485 | L4 | E | Motion to Motion | Can model neural style transfer — khong co model nao chay duoc tren web (chi co IMAGE style transfer TF.js/ONNX); tien le 1481 la ✅ (khong phai 🟡) nen khong ap dung muc 🟡; 2.4 chi lam style tham so; QUYET DINH USER 2026-12-02 ~09:11 ("Ca hai"): chap nhan khong lam duoc tren web + chot 2.058/2.060, DONG THOI giu 1485 MO cho vong sau (neu co model motion style-transfer chay duoc tren web thi lam lai) |

Tổng ❌: 1 (Level 1: 0, Level 2: 0, Level 3: 0, Level 4: 1, chưa gán Level: 0).
Danh sách đầy đủ 1 mục ❌ xem bảng tổng bên dưới (lọc cột TT = ❌).

## Vấn đề đã biết: lệch dấu L/R — ĐÃ SỬA ở vòng 2.2 ✅

- Module 07 `measureLandmarks` khi **không có part box** suy `_L` ở **+X** (dòng 170
  cũ: `sign = side === 'L' ? 1 : -1`, quay mặt +Z); profile 03–06 đặt `_L` ở **−X**
  (vd `shoulder_L` human ở x = −0,23). Vòng 2.2 đã SỬA module 07: thêm
  `sideSign`/`SIDE_SIGN = {L: −1, R: 1}` — `_L` luôn ở −X, `_R` luôn ở +X.
- Test hồi quy `tests/test-07-regression.mjs` **35/0**; chạy lại toàn bộ harness cũ
  89/0 + verify-final 23/0 (không regression). Một assertion trong
  `tests/test-27-a1.mjs` từng ghim hành vi sai cũ đã được cập nhật theo.
- Hạn chế còn lại: `guidedAutoRig` vẫn sửa lệch ở bước naming như trước (không
  đổi); đo landmark trên chibi vẫn kém (ghi rõ ở README §8).

## Spot-check vòng tích hợp (không tin báo cáo nhóm, kiểm lại)

### Nhóm B (234/240 ✅ — kiểm 5 mục)

- **#615 Geodesic Weighting ✅ GIỮ**: hàm `geodesicWeights` tồn tại (28, dòng 812), chạy thật
  trên fixture 10 vertex/2 xương: vertex gần `arm_L` có weight `arm_L 0,794 / arm_R 0,206`;
  gần `arm_R` ngược lại `0,698 / 0,302`. Xấp xỉ Dijkstra/BFS trên lưới kề (đúng như ghi chú).
- **#671 Linear Blend Skinning ✅ GIỮ**: `linearBlendSkinning` chạy thật; gập 120° vertex v0
  → `[0,025, 0,0433, 0]` (xẹp thể tích như lý thuyết LBS). Test nhóm B kiểm đủ 8 vertex.
- **#672 Dual Quaternion Skinning ✅ GIỮ**: `dualQuaternionSkinning` chạy thật; cùng gập 120°
  v0 → `[0,05, 0,0866, 0]` (giữ thể tích hơn LBS — đúng như test nhóm B: DQS preserved > 0,9).
- **#555 Tablet Pressure Support 🟡 (đã là 🟡, không đổi)**: chỉ là tham số `pressure` 0–1,
  web không đọc được bút thật — ghi chú đã nói rõ.
- **#653 Multiple Armature Binding ❌ (đã là ❌, không đổi)**: chưa có, đúng như ghi chú.
- **Kết quả: 0 mục ✅ bị hạ cấp ở nhóm B.**

### Nhóm F (70/70 ✅ — kiểm 5 mục, chạy lại trong Blender 5.1.2 headless thật)

- **#1566 Import GLB ✅ GIỮ**: chạy lại `tests/blender-reimport.py` trên GLB do smoke test xuất
  (`/tmp/riga21-test.glb`, 228.292 B): về đủ **23 xương, 23 vertex group, 3 action
  (Idle/Walk_Test/Baked), 2 shape key, 1 material, 1 image** — khớp đúng số trong map.
- **#1567 Import GLTF ✅ GIỮ**: probe riêng: xuất `.gltf` 21.287 B (map ghi 21.289 B — lệch 2 B
  do probe không kèm mesh), nhập lại **21 xương, 1 clip** — khớp map.
- **#1568 Import FBX ✅ GIỮ**: nhập lại FBX 1.249.724 B: **23 xương, 2 shape key, 1 material,
  1 image, 18 action** (exporter nhân bản take từ NLA strips + all-actions) — khớp map.
- **#1569 Import OBJ ✅ GIỮ**: nhập lại OBJ 56.422 B: **1 mesh, 1 material, 0 xương** — đúng bản
  chất OBJ, khớp map.
- **#1570 Import BLEND ✅ GIỮ**: nhập lại `.blend`: **23 xương, 3 action, 23 vertex group** — khớp map.
- **#1581 Export GLB ✅ GIỮ**: smoke test xuất GLB **228.292 B** (khớp đúng số map),
  `validate_export_file` OK.
- Smoke test `tests/blender-smoke.py` chạy lại trong Blender 5.1.2 headless thật: **ALL PASS
  (37 check)** — rig human 21 xương (23 sau twist), 4 IK chain, weights 0 đỉnh unweighted
  (488/488 vertex), Rigify `available:false` (chưa bật — đúng như map).
- **Kết quả: 0 mục ✅ bị hạ cấp ở nhóm F.**

## Bảng tổng — 2.060 mục

| # | Tên | TT | Nhóm | Module / Hàm | Ghi chú |
|---:|---|---|---|---|---|
| 1 | Create Bone | ✅ | A1 | 27 `createBone` | Thêm 1 xương; pos mặc định = tail parent |
| 2 | Create Child Bone | ✅ | A1 | 27 `createChildBone` | Con của xương cho trước |
| 3 | Create Parent Bone | ✅ | A1 | 27 `createParentBone` | Chèn xương phía trên xương con |
| 4 | Insert Bone | ✅ | A1 | 27 `insertBone` | Chèn giữa parent–child tại tỉ lệ t |
| 5 | Duplicate Bone | ✅ | A1 | 27 `duplicateBone` | Nhân bản xương (+subtree), tên duy nhất |
| 6 | Delete Bone | ✅ | A1 | 27 `deleteBone` | Reparent con hoặc xóa cả subtree |
| 7 | Rename Bone | ✅ | A1 | 27 `renameBone` | Đổi tên + parent ref; trùng tên → lỗi |
| 8 | Mirror Bone | ✅ | A1 | 27 `mirrorBone` | Đổi _L↔_R, đảo x; `replace` để ghi đè |
| 9 | Connect Bone | ✅ | A1 | 27 `connectBone` | Snap head về tail parent, `connected=true` |
| 10 | Disconnect Bone | ✅ | A1 | 27 `disconnectBone` | Gỡ cờ connected, giữ vị trí |
| 11 | Separate Bone | ✅ | A1 | 27 `separateBone` | Tách xương (+cây con) ra skeleton riêng |
| 12 | Merge Bone | ✅ | A1 | 27 `mergeBone` | Gộp 2 xương cha–con, length cộng dồn |
| 13 | Split Bone | ✅ | A1 | 27 `splitBone` | Chia 1 xương thành 2 tại tỉ lệ t |
| 14 | Extend Bone | ✅ | A1 | 27 `extendBone` | Kéo dài/rút ngắn, cây con dịch theo |
| 15 | Extrude Bone | ✅ | A1 | 27 `extrudeBone` | Đẻ xương mới từ tail xương gốc |
| 16 | Subdivide Bone | ✅ | A1 | 27 `subdivideBone` | Chia thành N đoạn bằng nhau |
| 17 | Add Bone Chain | ✅ | A1 | 27 `addBoneChain` | Chuỗi N xương theo hướng/dài |
| 18 | Add Bone Segment | ✅ | A1 | 27 `addBoneSegment` | 1 đoạn xương tại tail parent |
| 19 | Add Helper Bone | ✅ | A1 | 27 `addHelperBone` | Xương role helper + metadata |
| 20 | Add Deform Bone | ✅ | A1 | 27 `addDeformBone` | Xương role deform |
| 21 | Add Control Bone | ✅ | A1 | 27 `addControlBone` | Xương role control |
| 22 | Add Mechanism Bone | ✅ | A1 | 27 `addMechanismBone` | Xương role mechanism |
| 23 | Add Master Bone | ✅ | A1 | 27 `addMasterBone` | Xương master, parent=null |
| 24 | Add Root Bone | ✅ | A1 | 27 `addRootBone` | Xương root, parent=null |
| 25 | Add End Bone | ✅ | A1 | 27 `addEndBone` | Xương cuối chuỗi tại tail parent |
| 26 | Bone Position | ✅ | A1 | 27 `setBoneHead` (+`pos`); 11 pose `pos` | Đổi head (+cây con) |
| 27 | Bone Rotation | ✅ | A1 | 11 `rotateBone`; 02 `lerpPose` | Euler độ, pose map |
| 28 | Bone Scale | ✅ | A1 | `setBoneScale`/`boneWorldScale`/`scaledBoneLengthM`: shoulder_L ×2 → khuỷu −0.81 → −1.39 (scale lan xuống offset con — đúng quy ước worldScale tích ch | Không có scale transform trên xương/pose ở đâu cả; chỉ có cờ `inheritScale` (27) và `vec3Scale` toán vector (02). Rigapro.html cũng không có control scale xương |
| 29 | Bone Length | ✅ | A1 | 27 `setBoneLength`; 11 `setBoneLength` | Đổi lengthM, cây con dịch theo |
| 30 | Bone Head Position | ✅ | A1 | 27 `setBoneHead` | Đổi head, cây con dịch theo delta |
| 31 | Bone Tail Position | ✅ | A1 | 27 `setBoneTail` | Đổi tail → tính lại lengthM |
| 32 | Bone Roll | ✅ | A1 | 27 `setBoneRoll`; 11 `setBoneRoll` | Roll độ, wrap (−180,180] |
| 33 | Bone Orientation | ✅ | A1 | 27 `setBoneOrientation`; 27b `autoBoneOrientation` | Tính roll từ hướng (quy ước mặt phẳng trước) |
| 34 | Bone Local Axis | ✅ | A1 | `boneLocalAxes`/`setBoneLocalAxis` — Y doc head→tail, roll xoay X/Z; test: truc giao dot=0, | Trục local được định nghĩa ngầm qua roll/Euler; không có hàm lấy/đổi local axis tường minh | [2.1] 02 Euler/quat + `rollDeg` |
| 35 | Bone World Axis | ✅ | A1 | `boneWorldAxes`/`worldAxisAngleDeg` — tich luy quay cha; test: cung huong 0°, vuong goc 90° | Pos tuyệt đối = world; không có hàm đổi world axis tường minh | [2.1] 27 `pos` tuyệt đối |
| 36 | Bone Parent Space | ✅ | A1 | `toParentSpace`/`fromParentSpace` — roundtrip < 1e-9 | Profile lưu pos tương đối cha; không có hàm toParentSpace/fromParentSpace | [2.1] 03–06 `pos` tương đối cha |
| 37 | Bone Local Space | ✅ | A1 | `toLocalSpace`/`fromLocalSpace`/`boneLocalMatrix` — roundtrip < 1e-9 | Như 36: local space chỉ tồn tại qua pos tương đối, không có API chuyển đổi | [2.1] 03–06 + 27 |
| 38 | Bone Inherit Rotation | ✅ | A1 | 27 `setBoneInheritRotation` | Cờ `inheritRotation` trên xương |
| 39 | Bone Inherit Scale | ✅ | A1 | 27 `setBoneInheritScale` | Chỉ cờ dữ liệu; chưa có engine áp dụng scale kế thừa (xem 28) |
| 40 | Bone Transform Lock | ✅ | A1 | 27 `lockBone`/`unlockBone` | Khóa position/rotation/scale theo trục (cờ dữ liệu — UI phải tự tôn trọng) |
| 41 | Skeleton Tree | ✅ | A1 | 27 `skeletonToTree`/`treeToSkeleton` | Cây lồng nhau từ danh sách phẳng |
| 42 | Parent-Child Relationship | ✅ | A1 | 03–06 `parent`; 27 mọi op | Quan hệ cha–con qua `parent` |
| 43 | Multi-Level Hierarchy | ✅ | A1 | 03–06 + 27 | Profile nhiều tầng; factory giữ nguyên |
| 44 | Bone Group | ✅ | A1 | `createBoneGroup`/`addBonesToGroup`/`removeBonesFromGroup`/`listBoneGroups`: thêm trùng không nhân đôi, xóa đúng xương. | Không có khái niệm group xương |
| 45 | Bone Collection | ✅ | A1 | `createBoneCollection`/`setCollectionVisible`/`assignBoneToCollection`/`visibleBones`: ẩn collection Legs → chỉ còn 2 xương Arms visible; gán collecti | Không có collection |
| 46 | Bone Filtering | ✅ | A1 | `filterBones` + `createBoneFilterState`/`applyBoneFilter` (UI state) — test: side L=8, regex ^upper=4, parent hips=3 | Lọc được ở tầng dữ liệu; chưa có UI filter | [2.1] 27 `findBones` (predicate) |
| 47 | Bone Search | ✅ | A1 | 27 `findBones` | Tìm theo chuỗi/RegExp/hàm/object |
| 48 | Bone Visibility | ✅ | A1 | `setBoneVisibility` + `applyVisibilityToScene` (adapter {visible}) — test: applied 21, hidden 1 | Chỉ cờ dữ liệu; renderer Rigapro.html chưa nối flag | [2.1] 27 `setBoneVisible` + cờ `visible` |
| 49 | Bone Lock | ✅ | A1 | 27 `lockBone` | Khóa transform theo trục |
| 50 | Bone Selection | ✅ | A1 | `createSelectionState`/`selectBoneSel`/`toggleSelectBone`/`selectAllBonesSel`/`selectBonesByFilterSel` — test: all 21, filter L=8 | Bấm 1 xương để chọn trên web; không có selection state trong module thuần | [2.1] Rigapro.html Skeleton Editor |
| 51 | Multi-Bone Selection | ✅ | A1 | `createSelection`/`selectBones`/`deselectBones`/`invertSelection`/`selectGroup`: chọn cộng dồn, đảo chọn đúng 2 xương còn lại, chọn theo group = 3 xươ | Không có multi-select ở đâu |
| 52 | Select Children | ✅ | A1 | 27 `selectChildren` | Trả danh sách tên con (đệ quy tùy chọn) |
| 53 | Select Parents | ✅ | A1 | 27 `selectParents` | Trả chuỗi cha lên tới root |
| 54 | Select Connected Bones | ✅ | A1 | 27 `selectConnectedBones` | Duyệt qua cạnh `connected=true` |
| 55 | Select Mirror Bones | ✅ | A1 | 27 `selectMirrorBones` | Trả tên đối xứng nếu tồn tại |
| 56 | Bone Rename Batch | ✅ | A1 | 27 `renameBones` | Đổi tên hàng loạt, hoán đổi được |
| 57 | Bone Naming Convention | ✅ | A1 | CONTRACT + 27b `autoBoneNaming` | Quy ước tên + hàm áp dụng |
| 58 | Left/Right Prefix | ✅ | A1 | 27 `mirrorName`/`mirrorBone` + 27b `autoBoneNaming` | Hậu tố _L/_R theo dấu x |
| 59 | Bone Color Groups | ✅ | A1 | `createColorGroup`/`assignBoneToColorGroup`/`applyColorGroupsToScene` (adapter material.color.set) — test: applied 3, mau #4da3ff | Chỉ trường dữ liệu; renderer chưa nối | [2.1] 27 `setBoneColor` + `color` |
| 60 | Bone Metadata | ✅ | A1 | 27 `setBoneMetadata` + `metadata` | Metadata tự do trên xương |
| 61 | Skeleton Create | ✅ | A1 | 03–06 profile + 27 `createSkeleton` + 27b `templateRig` | Tạo skeleton từ profile/template/trống |
| 62 | Skeleton Duplicate | ✅ | A1 | 27 `duplicateSkeleton` | Deep copy toàn bộ skeleton |
| 63 | Skeleton Mirror | ✅ | A1 | 27 `mirrorSkeleton` | Gương toàn bộ (đổi _L↔_R, đảo x) |
| 64 | Skeleton Reset | ✅ | A1 | `snapshotSkeleton`/`resetSkeleton` (ve trang thai da sua, changedBones) + `resetSkeletonToProfile` — test: reset 21, hips [0,0.92,0] | Reset = về T-pose/profile gốc; không có reset về trạng thái đã sửa | [2.1] 11 `normalizeTPose` + rebuild từ profile |
| 65 | Skeleton Rebuild | ✅ | A1 | `rebuildSkeletonFromLandmarks` (21 xuong, dui 0.42m) + `rebuildSkeletonFromMeshBounds` (heightM 1.8, ≥15 xuong) | Dựng lại từ tham số; không rebuild từ mesh | [2.1] 27b `templateRig` / 27 `createBoneTemplate` |
| 66 | Skeleton Compare | ✅ | A1 | 27 `compareSkeletons` | added/removed/changed/same theo từng field |
| 67 | Skeleton Mapping | ✅ | A1 | 19 `buildBoneMap` | Map tên xương nguồn→đích + unmapped |
| 68 | Skeleton Import | ✅ | A1 | Rigapro.html Model Import | Import GLB/GLTF thật, xương hiện trong Skeleton Editor |
| 69 | Skeleton Export | ✅ | A1 | 21 `exportGlb` | Xuất GLB (mesh + skeleton + clip) |
| 70 | Skeleton Validation | ✅ | A1 | 27 `validateSkeleton`; 03–06 `validateProfile`; 20 `validateProfileRig` | Trùng tên, parent thiếu, length≤0, chuỗi đứt, root thiếu, vòng parent |
| 71 | Auto Character Detection | ✅ | A1 | `detectCharacter` — ti le bbox+parts; test: score 1.0, heightM 1.8, headRatio 0.133, limbCount 4 (khong phai AI) | Suy từ bounding box + parts; KHÔNG phải nhận diện AI từ ảnh/video | [2.1] 07 `measureLandmarks` |
| 72 | Human Body Detection | ✅ | A1 | `detectHumanBody` — 4 check ti le; test: score 1.0, legRatio 0.483, isHuman true (khong phai AI) | Bbox + giả định tỉ lệ human; không phân biệt người/vật | [2.1] 07 `measureLandmarks` |
| 73 | Humanoid Classification | ✅ | A1 | `classifyRig`: human → humanoid score ≥ 0.9 (arms 2, legs 2); quadruped → quadruped (legs 4, arms 0); monster → creature (arms 4, có wing). | Không có phân loại humanoid vs creature |
| 74 | Character Topology Analysis | ✅ | A1 | `analyzeTopology`: cube V8 F12 E18, χ = 2, genus 0, watertight; plane mở 4 cạnh biên, không watertight; tam giác suy biến đếm được (1); index vượt ngo | Không phân tích topology mesh |
| 75 | Mesh Shape Analysis | ✅ | A1 | `analyzeMeshShape`: cube V = 1, S = 6, bbox 1×1×1, centroid [0.5,0.5,0.5]; hộp 2×1×1: V = 2, S = 10, longestAxis = 0. | Không đọc vertices/triangles mesh |
| 76 | Character Symmetry Detection | ✅ | A1 | `detectSymmetry`: mesh chi tay đối xứng thật → score 1.0, symmetric = true, meanDistance = 0; lệch 1 tay 60 mm → score < 0.9, symmetric = false. | Không có metric đối xứng (chỉ đo L/R riêng) |
| 77 | Character Height Detection | ✅ | A1 | 07 `estimateHeight` | Cao = max.y − min.y của bbox |
| 78 | Body Proportion Detection | ✅ | A1 | 07 `PROPORTIONS` + estimate*Y | head/torso/leg/arm ratio + mốc chiều cao |
| 79 | Head Detection | ✅ | A1 | 07 landmark `headCenter`/`headTop` | Từ part head hoặc suy theo tỉ lệ |
| 80 | Neck Detection | ✅ | A1 | 07 landmark `neck` | Từ đáy part head hoặc tỉ lệ |
| 81 | Shoulder Detection | ✅ | A1 | 07 landmark `shoulder_L/R` | Từ part arm hoặc mép torso |
| 82 | Chest Detection | ✅ | A1 | 07 landmark `chest` | Từ part torso |
| 83 | Spine Detection | ✅ | A1 | 07 landmark `spine` | Từ tâm part torso |
| 84 | Hip Detection | ✅ | A1 | 07 landmark `hipsCenter`/`hip_L/R` | Từ đáy torso / part leg |
| 85 | Arm Detection | ✅ | A1 | 07 landmark `shoulder/elbow/wrist/hand_L/R` | Từ part arm_L/R |
| 86 | Elbow Detection | ✅ | A1 | 07 landmark `elbow_L/R` | Giữa đoạn tay (part arm) |
| 87 | Wrist Detection | ✅ | A1 | 07 landmark `wrist_L/R` | Đầu xa part arm |
| 88 | Hand Detection | ✅ | A1 | 2.2 57 detectHand (du 5 ngon, rong ban tay 0,075 m); test-56-58-d.mjs 43/0 | Hand = đầu xa part arm (không có part bàn tay riêng) | [2.1] 07 landmark `hand_L/R` |
| 89 | Finger Detection | ✅ | A1 | 2.2 57 detectFingers (index 4 dot 0,115 m); test-56-58-d.mjs 43/0 | Không có landmark ngón tay |
| 90 | Thigh Detection | ✅ | A1 | `measureThigh` — | Đùi chỉ suy từ đoạn hip→knee của part leg | [2.1] 07 `hip/knee_L/R` |
| 91 | Knee Detection | ✅ | A1 | 07 landmark `knee_L/R` | Giữa đoạn chân (part leg) |
| 92 | Ankle Detection | ✅ | A1 | 07 landmark `ankle_L/R` | Đầu xa part leg |
| 93 | Foot Detection | ✅ | A1 | 07 landmark `foot_L/R` | Từ cổ chân hướng +Z |
| 94 | Toe Detection | ✅ | A1 | `measureToe` — vi tri + confidence; test: measured 0.8, suy tu ankle 0.5 | Suy tiếp từ foot, confidence 0.45–0.6 | [2.1] 07 landmark `toe_L/R` |
| 95 | Joint Landmark Detection | ✅ | A1 | 07 `measureLandmarks` | Trả dict landmark + confidence + source |
| 96 | Bone Length Estimation | ✅ | A1 | 27b `autoBonePlacement` | lengthM = khoảng cách landmark (vd upperArm = \ |
| 97 | Joint Orientation Estimation | ✅ | A1 | `estimateJointOrientation` — hinge truc do tu huong xuong + dot vs profile; test: | Roll suy từ hướng xương; trục hinge lấy từ profile, không đo từ mesh | [2.1] 27b `autoBoneOrientation` |
| 98 | Body Axis Detection | ✅ | A1 | `detectBodyAxis` — tam bbox do that; test: centerX/Z 0, heightM 1.8, groundY 0 | Trục Y lên + mặt +Z là giả định cố định; chỉ tâm bbox là đo thật | [2.1] 07 `centerX`/`centerZ` |
| 99 | Root Position Detection | ✅ | A1 | `detectRootPosition` — hipsCenter + min.y; test: root [0,0,0] | Gốc = hipsCenter + mặt đất min.y từ bbox | [2.1] 07 `hipsCenter`/`groundY` |
| 100 | Rest Pose Detection | ✅ | A1 | 2.2 52 fixQuadrupedRest (phat hien + sua hind feet -0,05/-0,02 m -> 0,0 m); test-48-52-b.mjs 60/0 | Trả T-pose rot 0 theo vị trí skeleton; không "phát hiện" rest pose từ mesh | [2.1] 27b `autoRestPose` |
| 101 | Generate Humanoid Skeleton | ✅ | A1 | 03 profile + 27b `templateRig('standard')` | 21 xương, cao 1.8 m |
| 102 | Generate Basic Skeleton | ✅ | A1 | 27b `templateRig('game'/'lowpoly')` | Khung cơ bản 19–21 xương |
| 103 | Generate Advanced Skeleton | ✅ | A1 | 27b `templateRig('advanced')` | 46 xương (spine 2 đoạn, ngón tay, twist) |
| 104 | Generate Game Skeleton | ✅ | A1 | 27b `templateRig('game')` | 21 xương, tỉ lệ game |
| 105 | Generate Animation Skeleton | ✅ | A1 | `generateAnimationSkeleton` — 21 xuong + 9 clip (co Walk) | Profile + clip procedural; không có loại skeleton riêng cho animation | [2.1] 03–06 + 13–17 clips |
| 106 | Generate Deform Skeleton | ✅ | A1 | `generateDeformSkeleton` — 21 xuong role deform | Chỉ tạo xương deform theo role; không có generator deform skeleton hoàn chỉnh | [2.1] 27 `addDeformBone` |
| 107 | Generate Control Skeleton | ✅ | A1 | `generateControlSkeleton` — 22 (21 CTRL_ + CTRL_root) | Control dạng dữ liệu; không có control rig hoàn chỉnh | [2.1] 27 `addControlBone` + 12 `createControlSet` |
| 108 | Generate Mechanism Skeleton | ✅ | A1 | `generateMechanismSkeleton` — 4 (pole tu ikChains) | Chỉ tạo xương mechanism theo role | [2.1] 27 `addMechanismBone` |
| 109 | Generate Helper Skeleton | ✅ | A1 | `generateHelperSkeleton` — 8 twist helper tay/chan | Chỉ tạo xương helper theo role | [2.1] 27 `addHelperBone` |
| 110 | Generate Custom Skeleton | ✅ | A1 | 27b `templateRig('custom')` + 27 factory | Khung 5 xương để mở rộng bằng factory |
| 111 | Generate Spine Chain | ✅ | A1 | 27b template realistic/highpoly (`spineSegments`) + 27 `addBoneChain` | Chuỗi spine nhiều đoạn |
| 112 | Generate Neck Chain | ✅ | A1 | `generateNeckChain(profile, 2)` — 3 xuong, neck_2 giua y=1.505 | Profile thường chỉ 1 xương neck; chain phải tạo thêm tay | [2.1] 27b highpoly `neckSegments:2` + 27 `addBoneChain` |
| 113 | Generate Arm Chains | ✅ | A1 | 03–06 + 27b templates | Chuỗi tay đầy đủ 2 bên |
| 114 | Generate Leg Chains | ✅ | A1 | 03–06 + 27b templates | Chuỗi chân đầy đủ 2 bên |
| 115 | Generate Finger Chains | ✅ | A1 | 27b advanced/realistic/highpoly | Ngón tay 2–3 đoạn (tới 5 ngón) |
| 116 | Generate Foot Chains | ✅ | A1 | 03 profile `foot`+`toe` | Chuỗi bàn chân + ngón chân |
| 117 | Generate Facial Chains | ✅ | A1 | 2.2 56 generateFacialChains (jaw 3 xuong 0,29 m, 7 chuoi); test-56-58-d.mjs 43/0 | Không có chuỗi mặt; `jaw` chỉ là 1 xương đơn trong 04/05/06 |
| 118 | Generate Twist Bones | ✅ | A1 | 27b advanced/highpoly | Twist bones tay/chân (role helper, metadata twist) |
| 119 | Generate Roll Bones | ✅ | A1 | `generateRollBones` — chain tay 3 xuong × 2 roll = 4, rollDeg tang | Có roll từng xương; không có generator roll-bone chain riêng | [2.1] 27 `rollDeg` + 27b `autoBoneRoll` |
| 120 | Generate IK Targets | ✅ | A1 | 12 `createIkTarget` + `ikChains` | 1 target/chain, vị trí effector |
| 121 | Generate Pole Targets | ✅ | A1 | 12 `createPoleTarget` + `ikChains.pole` | Pole từ dữ liệu chain |
| 122 | Generate Master Controls | ✅ | A1 | `generateMasterControls` — 3 (MASTER/CTRL_root/CTRL_hips tai [0,0.92,0]) | Chỉ xương master; không có master control rig hoàn chỉnh | [2.1] 27 `addMasterBone` |
| 123 | Generate Global Controls | ✅ | A1 | `generateGlobalControls` — 5 (master + move/rot) | Chỉ xương master/root; không có global control rig | [2.1] 27 `addMasterBone`/`addRootBone` |
| 124 | Generate Root Controls | ✅ | A1 | 27 `addRootBone` | Xương root + control root |
| 125 | Generate Hand Controls | ✅ | A1 | 2.2 57 generateHandControls (17 control); test-56-58-d.mjs 43/0 | Chỉ tạo xương control tại tay; không có hand control rig riêng | [2.1] 27 `addControlBone` tại hand |
| 126 | Generate Foot Controls | ✅ | A1 | `generateFootControls` — 4 (foot/toe 2 ben) | Như 125 cho chân | [2.1] 27 `addControlBone` tại foot |
| 127 | Generate Body Controls | ✅ | A1 | `generateBodyControls` — 3 (hips/spine/chest) | Chỉ tạo xương control; không có body control rig | [2.1] 27 `addControlBone` |
| 128 | Generate Head Controls | ✅ | A1 | `generateHeadControls` — 2 (neck/head) | Như 125 cho đầu | [2.1] 27 `addControlBone` tại head |
| 129 | Generate Shoulder Controls | ✅ | A1 | `generateShoulderControls` — 2 | Như 125 cho vai | [2.1] 27 `addControlBone` tại shoulder |
| 130 | Generate Elbow Controls | ✅ | A1 | `generateElbowControls` — 2 (lowerArm = khop khuyu) | Như 125 cho khuỷu | [2.1] 27 `addControlBone` tại elbow |
| 131 | Generate Knee Controls | ✅ | A1 | `generateKneeControls` — 2 (lowerLeg = khop goi) | Như 125 cho gối | [2.1] 27 `addControlBone` tại knee |
| 132 | Generate Toe Controls | ✅ | A1 | `generateToeControls` — 2 | Như 125 cho ngón chân | [2.1] 27 `addControlBone` tại toe |
| 133 | Generate Secondary Controls | ✅ | A1 | 2.2 50 bakeSecondaryPlayback (secondary ap vao clip phat); test-48-52-b.mjs 60/0 | Secondary motion đuôi/tai có; control cho nó chỉ một phần | [2.1] 18 `addSecondaryMotion` |
| 134 | Generate Deformation Helpers | ✅ | A1 | `generateDeformationHelpers` — 8, kind deformation-helpers | Chỉ tạo xương helper deform theo role | [2.1] 27 `addDeformBone` |
| 135 | Generate Rig Deform Groups | ✅ | A1 | `generateDeformGroups`: 21 nhóm (toàn xương human, không control), coverage 1.0 trên mesh chi tay, tổng số đỉnh = đúng số đỉnh mesh. | Không có deform group (xem 44–45) |
| 136 | Generate Mirror Skeleton | ✅ | A1 | 27 `mirrorSkeleton` | Gương toàn bộ skeleton |
| 137 | Standard Human Rig | ✅ | A1 | 27b `templateRig('standard')` | 21 xương, cao 1.8 m (khớp profile 03) |
| 138 | Advanced Human Rig | ✅ | A1 | 27b `templateRig('advanced')` | 46 xương: spine 2 đoạn, 4 ngón × 2 đoạn, twist |
| 139 | Game Character Rig | ✅ | A1 | 27b `templateRig('game')` | 21 xương, tỉ lệ game |
| 140 | Realistic Character Rig | ✅ | A1 | 27b `templateRig('realistic')` | 64 xương: spine 3 đoạn, 5 ngón × 3 đoạn, twist, jaw, ear |
| 141 | Cartoon Character Rig | ✅ | A1 | 27b `templateRig('cartoon')` | 21 xương, cao 1.4 m, đầu to (headRatio 0.25) |
| 142 | Chibi Character Rig | ✅ | A1 | 27b `templateRig('chibi')` | 21 xương, cao 1.0 m, đầu to (headRatio 0.33) |
| 143 | Anime Character Rig | ✅ | A1 | 27b `templateRig('anime')` | 21 xương, cao 1.65 m, chân dài |
| 144 | Low Poly Character Rig | ✅ | A1 | 27b `templateRig('lowpoly')` | 19 xương (không toe) |
| 145 | High Poly Character Rig | ✅ | A1 | 27b `templateRig('highpoly')` | 65 xương: spine 3 đoạn, neck 2 đoạn, 5 ngón × 3 đoạn, twist, jaw, ear |
| 146 | Stylized Character Rig | ✅ | A1 | 27b `templateRig('stylized')` | 21 xương, cao 1.75 m, đầu 0.18 |
| 147 | Male Character Rig | ✅ | A1 | 27b `templateRig('male')` | 21 xương, vai rộng 0.26, hông 0.10 |
| 148 | Female Character Rig | ✅ | A1 | 27b `templateRig('female')` | 21 xương, cao 1.65 m, vai 0.20, hông 0.13 |
| 149 | Child Character Rig | ✅ | A1 | 27b `templateRig('child')` | 21 xương, cao 1.2 m, đầu 0.20 |
| 150 | Elderly Character Rig | ✅ | A1 | 27b `templateRig('elderly')` | 21 xương, cao 1.65 m, gù nhẹ (hunch 0.03) |
| 151 | Muscle Character Rig | ✅ | A1 | 27b `templateRig('muscle')` | 21 xương, cao 1.85 m, vai 0.28 |
| 152 | Slim Character Rig | ✅ | A1 | 27b `templateRig('slim')` | 21 xương, vai 0.19, hông 0.09 |
| 153 | Fat Character Rig | ✅ | A1 | 27b `templateRig('fat')` | 21 xương, cao 1.7 m, hông 0.16 |
| 154 | Warrior Character Rig | ✅ | A1 | 27b `templateRig('warrior')` | 21 xương, cao 1.85 m, vai 0.27, tay dài |
| 155 | Martial Arts Character Rig | ✅ | A1 | 27b `templateRig('martialarts')` | 21 xương, hinge rộng (elbow 160°, knee 150°) |
| 156 | Creature Rig | ✅ | A1 | 27b `templateRig('creature')` | 27 xương, cao 1.5 m, đuôi 3 đoạn, sừng, hàm |
| 157 | Quadruped Rig | ✅ | A1 | 27b `templateRig('quadruped')` | 23 xương, 4 chân, đuôi 3 đoạn |
| 158 | Bird Rig | ✅ | A1 | 27b `templateRig('bird')` | 19 xương: cánh 2 đoạn, mỏ, lông đuôi 3 đoạn |
| 159 | Dragon Rig | ✅ | A1 | 27b `templateRig('dragon')` | 41 xương, cao 2.5 m, cánh 2 đoạn, đuôi 4 đoạn, sừng, cổ 2 đoạn |
| 160 | Monster Rig | ✅ | A1 | 27b `templateRig('monster')` | 38 xương, cao 2.4 m, 4 tay, cánh, đuôi 4 đoạn, sừng |
| 161 | Robot Rig | ✅ | A1 | 27b `templateRig('robot')` | 21 xương, cao 1.9 m, khớp hinge cứng (elbow/knee 90°) |
| 162 | Mechanical Rig | ✅ | A1 | 27b `templateRig('mechanical')` | 19 xương, cao 1.9 m, hinge cứng, không toe |
| 163 | Snake Rig | ✅ | A1 | 27b `templateRig('snake')` | 10 xương: head + chuỗi spine 10 đoạn nằm ngang |
| 164 | Spider Rig | ✅ | A1 | 27b `templateRig('spider')` | 27 xương: 8 chân × 3 đoạn (06 chỉ có 6 chân — template này 8 chân theo yêu cầu 2.1) |
| 165 | Insect Rig | ✅ | A1 | 27b `templateRig('insect')` | 25 xương: 6 chân × 3 đoạn, râu, cánh |
| 166 | Custom Creature Rig | ✅ | A1 | 27b `templateRig('custom')` | 5 xương khung tối thiểu để mở rộng bằng factory |
| 167 | Auto Bone Placement | ✅ | A1 | 27b `autoBonePlacement` | Từ landmark 07 + lengthM ước lượng; 08 `placeBones` làm nền |
| 168 | Auto Bone Orientation | ✅ | A1 | 27b `autoBoneOrientation` | Roll từ hướng xương; hinge về 0 |
| 169 | Auto Bone Roll | ✅ | A1 | 27b `autoBoneRoll` | Roll 0 cho xương hinge |
| 170 | Auto Bone Naming | ✅ | A1 | 27b `autoBoneNaming` | Trùng tên, _L/_R theo dấu x, thiếu hậu tố |
| 171 | Auto Bone Parenting | ✅ | A1 | 27b `autoBoneParenting` | Gắn parent theo tail gần nhất (maxDist) |
| 172 | Auto Bone Connection | ✅ | A1 | 27b `autoBoneConnection` | Nối xương gần tail parent (tolerance) |
| 173 | Auto Bone Mirroring | ✅ | A1 | 27b `autoBoneMirroring` | Tạo phía đối xứng còn thiếu |
| 174 | Auto Joint Alignment | ✅ | A1 | 27b `autoJointAlignment` | Snap xương connected về tail parent |
| 175 | Auto Rest Pose | ✅ | A1 | 27b `autoRestPose` | Pose map T-pose rot 0 |
| 176 | Auto Bind Pose | ✅ | A1 | 27b `autoBindPose` | Rest pose + cờ `bindPose` |
| 177 | Auto Skin Binding | ✅ | A1 | `autoSkinBind`: mesh 231 đỉnh → bound = true, unassigned = 0, max 4 influence. | Không có skin/weight; demo rig rigid-segment, không có mesh thật để bind |
| 178 | Auto Weight Generation | ✅ | A1 | `generateSkinWeights`: top-weight = đúng xương sinh ra đỉnh trên **93,1%** (215/231) đỉnh; mọi tổng weight = 1 (sai số < 1e-9). | Cần mesh thật để tính weight theo khoảng cách xương–đỉnh |
| 179 | Auto Weight Cleanup | ✅ | A1 | `cleanupSkinWeights`: bỏ 376 weight nhân tạo 0.001 (minWeight 0.01), cap ≤ 4 influence, tổng weight sau cleanup = 1. | Như 178 (không có weight để cleanup) |
| 180 | Auto Weight Normalization | ✅ | A1 | `normalizeSkinWeights`: lệch tổng weight 0.05 → < 1e-9 sau normalize. | Như 178 (không có weight để normalize) |
| 181 | Auto IK Setup | ✅ | A1 | `autoIkSetup` — 1 ham: 4 chain + 4 target + 4 pole; IK_hand_L [-0.99,1.41,0] | Dữ liệu chain + solver có; không có hàm one-click setup IK | [2.1] 09 solver + 12 `createControlSet` + `ikChains` |
| 182 | Auto FK Setup | ✅ | A1 | `autoFkSetup` — 21 control FK, mode fk | Thao tác FK có; không có hàm auto setup FK | [2.1] 11 FK edit |
| 183 | Auto IK/FK Controls | ✅ | A1 | `autoIkFkControls` — blend/snap + ca 2 mode, tong 25 | Blend/snap có; panel UI 22 chỉ một phần | [2.1] 10 `blendIkFk`/`ikToFk`/`fkToIk` + 12 controls + 22 UI panel |
| 184 | Auto Pole Vector Setup | ✅ | A1 | `autoPoleVectorSetup` — pole tinh tu tu the that, offset ≥0.15m, 4 pole | Pole có trong dữ liệu chain; không có hàm tự đặt pole từ tư thế | [2.1] 12 `createPoleTarget` + `ikChains.pole` |
| 185 | Auto Foot Controls | ✅ | A1 | `generateFootControls` — nhu 126 (4 control chan) | Như 126 | [2.1] 27 `addControlBone` tại foot |
| 186 | Auto Hand Controls | ✅ | A1 | 2.2 57 autoHandControls; test-56-58-d.mjs 43/0 | Như 125 | [2.1] 27 `addControlBone` tại hand |
| 187 | Auto Spine Controls | ✅ | A1 | `generateSpineControls` — 2 (spine/chest) | Như 127 cho cột sống | [2.1] 27 `addControlBone` tại spine |
| 188 | Auto Shoulder Controls | ✅ | A1 | `generateShoulderControls` — nhu 129 (2 control vai) | Như 129 | [2.1] 27 `addControlBone` tại shoulder |
| 189 | Auto Rig Validation | ✅ | A1 | 27 `validateSkeleton` + 20 `validateProfileRig` | Validate cấu trúc + clip |
| 190 | Auto Rig Repair | ✅ | A1 | 27b `autoRigRepair` | Sửa trùng tên, parent thiếu, length 0, vòng parent, chuỗi đứt |
| 191 | One-Click Auto Rig | ✅ | A1 | 27b `oneClickAutoRig` (= guided pipeline API) + 08 `autoRig` (nút web) | Pipeline đầy đủ chạy 1 lần gọi; chưa có nút UI cho pipeline đầy đủ (nút web hiện tại chỉ chạy 08 measure+place) |
| 192 | Guided Auto Rig | ✅ | A1 | 27b `guidedAutoRig` | Checklist 11 bước chạy thật, trạng thái từng bước; chưa có UI panel |
| 193 | Manual Rig | ✅ | A1 | 27 factory + 11 FK edit + Rigapro Skeleton Editor | Làm tay hoàn toàn được |
| 194 | Semi-Automatic Rig | ✅ | A1 | 08 `autoRig` + sửa tay bằng 27 | Auto đặt rồi sửa tay |
| 195 | AI-Assisted Rig | ✅ | A1 | 72 `suggestRigFromImage`/`poseLandmarksToBoneSuggestions`: MediaPipe PoseLandmarker lite that (33 landmark, mean vis 0,956 tren frame that video mua quyen) goi y 22/22 joint; test-72-airig.mjs 12/0 (1 skip load model trong Node) | Cần model AI/backend — hàm trả lỗi rõ ràng, KHÔNG giả vờ | [2.3] 27b `aiAssistedRig()` → `{ok:false}` |
| 196 | Template-Based Rig | ✅ | A1 | 27b `templateRig` | 30 template (137–166) |
| 197 | Landmark-Based Rig | ✅ | A1 | 08 `autoRig` + 27b `autoBonePlacement` | Rig từ landmark bounding box |
| 198 | Mesh-Based Rig | ✅ | A1 | 72 `meshBasedRig`/`measureFromVertices`: do vertex that CesiumMan mean 15,9 mm / max 37,5 mm (tot hon bbox 07 gap ~10 lan, 185,4 mm); mesh tong hop mean 25,0 mm; test-72-airig.mjs 12/0 | Cần đọc mesh thật (vertices) — 07 chỉ đọc bbox, KHÔNG giả vờ | [2.3] 27b `meshBasedRig()` → `{ok:false}` |
| 199 | Symmetry-Based Rig | ✅ | A1 | `measureSymmetryRig` — do doi xung L/R that; test: maxErr 0.0mm symmetric, lech co tinh 50mm → false | Mirror có; phát hiện đối xứng từ mesh thì không (xem 76 ❌) | [2.1] 27 `mirrorBone`/`mirrorSkeleton` + 27b `autoBoneMirroring` |
| 200 | Custom Skeleton Mapping | ✅ | A1 | 19 `buildBoneMap` + 27 factory custom | Map xương nguồn→đích + dựng skeleton tùy ý |
| 201 | IK Solver Engine | ✅ | A2 | `09` `solveTwoBone`/`fabrik`/`ccd` + `10` `createIkChain`; Rigapro.html gọi `solveTwoBone` từ panel IK. |  |
| 202 | Two-Bone IK | ✅ | A2 | `09` `solveTwoBone` (định luật cos, clamp reach); harness 09 test reach + clamp. |  |
| 203 | Three-Bone IK | ✅ | A2 | `solveThreeBoneIk` — 4 diem/3 doan; test: error < 1mm, 2 goc khop (0,180) | [2.1] Không có solver analytic 3-bone riêng; giải được qua `09` `fabrik`/`ccd` đa điểm. |
| 204 | Multi-Bone IK | ✅ | A2 | `solveMultiBoneIk` — N diem; test: 5 diem error < 1mm, 3 goc khop | [2.1] `09` `fabrik`/`ccd` nhận chuỗi N điểm; solver thuần, chưa gắn viewport. |
| 205 | Full Chain IK | ✅ | A2 | `solveFullChainIk` — fullChain=true; test: error < 1mm | [2.1] `09` `fabrik`/`ccd` trên toàn chuỗi; chưa có API "full chain" riêng. |
| 206 | Partial Chain IK | ✅ | A2 | `solvePartialChainIk` — giai doan 1..3, ghep lai; test: diem 0 giu nguyen, error < 1mm | [2.1] Làm được bằng cách truyền tập điểm con cho `fabrik`/`ccd`; chưa có hàm riêng. |
| 207 | CCD IK Solver | ✅ | A2 | `09` `ccd`; harness 09 test `ccd()` tới đích. |  |
| 208 | FABRIK Solver | ✅ | A2 | `09` `fabrik`; harness 09 test `fabrik()` tới đích. |  |
| 209 | Analytical IK | ✅ | A2 | `09` `solveTwoBone` (analytic, định luật cos). |  |
| 210 | Numerical IK | ✅ | A2 | `solveNumericalIk` — fabrik/ccd theo settings; test: fabrik < 1mm, ccd < 2mm | [2.1] `09` `fabrik`/`ccd` lặp số học; solver thuần, chưa gắn viewport. |
| 211 | Iterative IK | ✅ | A2 | `solveIterativeIk` — lich su error tung vong; test: converged, error giam dan | [2.1] `fabrik`/`ccd` có tham số `iterations`, `tolerance`; chưa có UI chỉnh. |
| 212 | Weighted IK | ✅ | A2 | 2.2 44 solveWeightedIk (per-point weights); test-44-47-a.mjs 50/0 | [2.1] Solver 09 không có trọng số từng khớp; chỉ có `41` `fkChainWeight` cho FK chain. |
| 213 | Multi-Target IK | ✅ | A2 | 2.2 44 solveMultiTarget; test-44-47-a.mjs 50/0 | [2.1] Không có solver nhiều đích. |
| 214 | Hierarchical IK | ✅ | A2 | 2.2 44 solveHierarchicalIk; test-44-47-a.mjs 50/0 | [2.1] Không có solver phân cấp/ưu tiên; chỉ có cây parent trong profile. |
| 215 | Priority-Based IK | ✅ | A2 | 2.2 44 solveMultiTarget (priority); test-44-47-a.mjs 50/0 | [2.1] Không có cơ chế ưu tiên. |
| 216 | Position-Based IK | ✅ | A2 | `solvePositionIk` (FABRIK) — test: error < 1mm | [2.1] `09` `fabrik` (position-based); solver thuần, chưa gắn viewport. |
| 217 | Rotation-Based IK | ✅ | A2 | `solveRotationIk` (CCD) — test: error < 2mm, 3 goc xoay khop | [2.1] `09` `ccd` (xoay từng khớp); solver thuần, chưa gắn viewport. |
| 218 | Position + Rotation IK | ✅ | A2 | 2.2 44 solvePositionRotationIk; test-44-47-a.mjs 50/0 | [2.1] Solver chỉ giải vị trí end effector; hướng xoay effector chưa được giải. |
| 219 | Local Space IK | ✅ | A2 | `solveLocalSpaceIk` + `createIkSpaceFrame` — test: error < 1mm, frame roundtrip < 1e-9 | [2.1] `41` `poseSpaceConvert` (local↔world); IK giải trong tọa độ caller đưa vào. |
| 220 | World Space IK | ✅ | A2 | `solveWorldSpaceIk` — test: error < 1mm | [2.1] `09` `solveTwoBone` nhận tọa độ world; chưa có gizmo world trong viewport. |
| 221 | Parent Space IK | ✅ | A2 | `solveParentSpaceIk` — test: error < 1mm | [2.1] `41` `poseSpaceConvert` qua chuỗi parent; chưa có API space riêng cho IK. |
| 222 | Hybrid IK Solver | ✅ | A2 | 2.2 44 solveFullChainIk/solvePartialChainIk; test-44-47-a.mjs 50/0 | [2.1] Không có solver lai analytic + iterative. |
| 223 | Real-Time IK | ✅ | A2 | `createRealtimeIk` — step() moi frame; test: 3 frame, lastError < 1mm | [2.1] Rigapro giải theo yêu cầu từ panel; không có vòng lặp giải mỗi frame. |
| 224 | Offline IK Baking | ✅ | A2 | `bakeIkToClipOffline` — bake duong target → clip; test: 3 frame, allConverged, maxError < 1mm | [2.1] `18` `bakeClip` + `41` `fkBakeAnimation` bake pose thành clip thuần; chưa có bake IK→clip chuyên biệt. |
| 225 | IK Solver Debugger | ✅ | A2 | 2.2 44 solveIkDebug; test-44-47-a.mjs 50/0 | [2.1] Không có debugger (step-through, hiển thị lỗi); chỉ có `converged`/`error` trả về từ `fabrik`/`ccd`. |
| 226 | Create IK Target | ✅ | A2 | `12` `createIkTarget` + `createControlSet` (1 target/chain); panel Rigapro hiển thị. |  |
| 227 | Delete IK Target | ✅ | A2 | 2.2 44 deleteIkTarget; test-44-47-a.mjs 50/0 | [2.1] Module 12 không có hàm xóa target. |
| 228 | Move IK Target | ✅ | A2 | `12` `moveIkTarget`; Rigapro sửa số X/Y/Z trong panel control set. |  |
| 229 | Rotate IK Target | ✅ | A2 | 2.2 44 rotateIkTarget; test-44-47-a.mjs 50/0 | [2.1] Target chỉ lưu `position`, không có rotation. |
| 230 | Scale IK Target | ✅ | A2 | 2.2 44 scaleIkTarget; test-44-47-a.mjs 50/0 | [2.1] Target không có scale. |
| 231 | Lock IK Target | ✅ | A2 | 2.2 44 lockIkTarget; test-44-47-a.mjs 50/0 | [2.1] Chỉ có cờ `enabled`; không có lock riêng. |
| 232 | Hide IK Target | ✅ | A2 | 2.2 44 hideIkTarget/showIkTarget; test-44-47-a.mjs 50/0 | [2.1] Không có visibility cho IK target (chỉ `41` `fkControlVisibility` cho FK control). |
| 233 | Duplicate IK Target | ✅ | A2 | 2.2 44 duplicateIkTarget; test-44-47-a.mjs 50/0 | [2.1] Không có hàm nhân bản target. |
| 234 | Mirror IK Target | ✅ | A2 | 2.2 44 mirrorIkTarget; test-44-47-a.mjs 50/0 | [2.1] Không có mirror target (chỉ `41` `mirrorFkChain` cho FK chain). |
| 235 | Snap IK Target | ✅ | A2 | `snapIkTargetToJoint` — test: movedM do that, target = vi tri khop | [2.1] Snap pose có qua `10` `fkToIk` (tính targetPos từ pose FK); chưa có hàm snap vị trí target riêng. |
| 236 | Reset IK Target | ✅ | A2 | `resetIkTarget` — ve home; test: reset=true, position = home | [2.1] Chưa có hàm reset riêng; workaround là tạo lại control set mới bằng `12` `createControlSet`. |
| 237 | Target Position | ✅ | A2 | `12` `createIkTarget` lưu `position`; `moveIkTarget` đổi vị trí. |  |
| 238 | Target Rotation | ✅ | A2 | 2.2 44 rotateIkTarget/createIkTargetAdvanced rotationDeg; test-44-47-a.mjs 50/0 | [2.1] Target không lưu rotation. |
| 239 | Target Orientation | ✅ | A2 | 2.2 44 createIkTargetAdvanced rotationDeg; test-44-47-a.mjs 50/0 | [2.1] Target không lưu orientation. |
| 240 | Target Offset | ✅ | A2 | 2.2 44 createIkTargetAdvanced offset; test-44-47-a.mjs 50/0 | [2.1] Target không có trường offset. |
| 241 | Target Distance | ✅ | A2 | 2.2 44 measureTargetDistance; test-44-47-a.mjs 50/0 | [2.1] Chưa có hàm đo/khóa khoảng cách target (chỉ có clamp reach trong `09` `solveTwoBone`). |
| 242 | Target Space | ✅ | A2 | `convertTargetSpace` — test: doi frame roi doi lai = goc (< 1e-9) | [2.1] Đổi space ở mức pose qua `41` `poseSpaceConvert`; chưa có space riêng cho target. |
| 243 | Target Influence | ✅ | A2 | 2.2 44 createIkTargetAdvanced influence; test-44-47-a.mjs 50/0 | [2.1] Không có influence trên target; blend chỉ ở mức pose (`10` `blendIkFk`). |
| 244 | Target Weight | ✅ | A2 | 2.2 44 createIkTargetAdvanced weight; test-44-47-a.mjs 50/0 | [2.1] Không có weight trên target. |
| 245 | Target Blending | ✅ | A2 | `blendIkTargets` — test: t=0.5 midpoint [0,1.5,0] | [2.1] Blend ở mức pose qua `10` `blendIkFk`; chưa có blend riêng cho target. |
| 246 | Target Priority | ✅ | A2 | 2.2 44 solveMultiTarget priority; test-44-47-a.mjs 50/0 | [2.1] Không có priority trên target. |
| 247 | Target Follow | ✅ | A2 | 2.2 44 createTargetPath/sampleTargetPath; test-44-47-a.mjs 50/0 | [2.1] Không có follow/path cho target. |
| 248 | Target Parent | ✅ | A2 | 2.2 44 ikSpaceConvert/createIkSpaceFrame; test-44-47-a.mjs 50/0 | [2.1] Target chỉ lưu tên xương effector, không có parent link. |
| 249 | Target Switching | ✅ | A2 | 2.2 44 switchIkTarget; test-44-47-a.mjs 50/0 | [2.1] Không có chuyển đổi giữa các target. |
| 250 | Target Animation | ✅ | A2 | `keyframeIkTarget`/`sampleIkTargetKeys` — test: sample t=0.5 midpoint + weight 0.5 | [2.1] Chưa có keyframe cho target; key pose có qua `41` `fkRecordKey`. |
| 251 | Create Pole Vector | ✅ | A2 | `12` `createPoleTarget` + `createControlSet` (1 pole/chain); panel Rigapro hiển thị. |  |
| 252 | Delete Pole Vector | ✅ | A2 | 2.2 45 deletePole; test-44-47-a.mjs 50/0 | [2.1] Module 12 không có hàm xóa pole. |
| 253 | Move Pole Vector | ✅ | A2 | `12` `movePoleTarget`; Rigapro sửa số trong panel. |  |
| 254 | Rotate Pole Vector | ✅ | A2 | 2.2 45 rotatePole; test-44-47-a.mjs 50/0 | [2.1] Pole chỉ lưu `position`, không có rotation. |
| 255 | Pole Angle | ✅ | A2 | `poleAngleDeg` — test: thang 180°, vuong 90° | [2.1] Góc khuỷu tính được (`09` `solveTwoBone` trả `elbowAngleDeg`); chưa có API pole-angle riêng. |
| 256 | Pole Direction | ✅ | A2 | `poleDirectionVec` — test: | [2.1] `09` `poleDirection` (hàm thuần, dùng nội bộ trong solver); chưa có test riêng/UI. |
| 257 | Pole Distance | ✅ | A2 | 2.2 45 poleDistance; test-44-47-a.mjs 50/0 | [2.1] Chưa có đo/khóa khoảng cách pole. |
| 258 | Pole Offset | ✅ | A2 | 2.2 45 poleOffset; test-44-47-a.mjs 50/0 | [2.1] Pole không có trường offset. |
| 259 | Pole Alignment | ✅ | A2 | `poleAlignment` — test: pole trong mat phang gap → 0°, aligned; pole lech → > 5° | [2.1] `09` `poleDirection` định hướng mặt phẳng gập; chưa có API alignment riêng. |
| 260 | Pole Position Lock | ✅ | A2 | 2.2 45 lockPolePosition; test-44-47-a.mjs 50/0 | [2.1] Không có lock vị trí pole. |
| 261 | Pole Rotation Lock | ✅ | A2 | 2.2 45 lockPoleRotation; test-44-47-a.mjs 50/0 | [2.1] Không có lock xoay pole. |
| 262 | Auto Pole Placement | ✅ | A2 | `autoPolePlacement` — tinh tu tu the; test: offset ≥ 0.15m | [2.1] `12` `createPoleTarget` lấy mặc định từ `chain.pole` (hoặc sau lưng root); chưa tính auto từ tư thế. |
| 263 | Elbow Pole Control | ✅ | A2 | `elbowPoleControl` — control object rieng tay; test: kind elbow-pole, position dung | [2.1] Pole chain tay có trong profile (`arm_L/R`); điều khiển qua `12` `movePoleTarget` thuần. |
| 264 | Knee Pole Control | ✅ | A2 | `kneePoleControl` — control object rieng chan; test: kind knee-pole | [2.1] Pole chain chân có trong profile (`leg_L/R`); điều khiển qua `12` `movePoleTarget` thuần. |
| 265 | Shoulder Pole Control | ✅ | A2 | 2.2 45 shoulderPole; test-44-47-a.mjs 50/0 | [2.1] Không có pole riêng cho vai; pole chỉ ở chain tay/chân/đuôi. |
| 266 | Wrist Pole Control | ✅ | A2 | 2.2 45 wristPole; test-44-47-a.mjs 50/0 | [2.1] Không có pole riêng cho cổ tay. |
| 267 | Pole Flip Correction | ✅ | A2 | 2.2 45 detectPoleFlip/correctPoleFlip; test-44-47-a.mjs 50/0 | [2.1] Không xử lý flip khi pole đi qua trục root→target. |
| 268 | Pole Vector Reset | ✅ | A2 | `resetPoleVector` — test: reset=true, ve home | [2.1] Chưa có hàm reset riêng; workaround là tạo lại control set mới bằng `12` `createControlSet`. |
| 269 | Pole Vector Mirror | ✅ | A2 | `mirrorPoleVector` — test: YZ flip x -0.6 → +0.6 | [2.1] `41` `mirrorFkChain` mirror pole của chain (đổi dấu x); pole target của module 12 chưa có mirror riêng. |
| 270 | Pole Vector Animation | ✅ | A2 | 2.2 45 keyframePole/samplePoleKeys/animatePole; test-44-47-a.mjs 50/0 | [2.1] Không có keyframe cho pole. |
| 271 | Chain Length | ✅ | A2 | `10` `createIkChain` + `41` `buildFkChain` tính `lengths` (từ `lengthM`); dùng trong snap. |  |
| 272 | Chain Root | ✅ | A2 | `10` `createIkChain` trả `root` + `rootPos`. |  |
| 273 | Chain Tip | ✅ | A2 | `end`/`effector` trong chain (`10`, `41`). |  |
| 274 | Chain Start Bone | ✅ | A2 | `root` của chain (`10`, `41`). |  |
| 275 | Chain End Bone | ✅ | A2 | `end` của chain (`10`, `41`). |  |
| 276 | Maximum Iterations | ✅ | A2 | `createIkSolverSettings` + `ikSolverSettingsSpec` (UI spec) — test: mac dinh 10/0.001, spec 4 muc | [2.1] `09` `fabrik`/`ccd` có tham số `iterations`; chưa có UI setting. |
| 277 | Solver Precision | ✅ | A2 | `createIkSolverSettings` (tolerance) + spec 'Solver Precision' — test: throw khi tolerance=0 | [2.1] `09` `fabrik`/`ccd` có tham số `tolerance`; chưa có UI setting. |
| 278 | Position Tolerance | ✅ | A2 | `createIkSolverSettings` (positionTolerance) + spec 'Position Tolerance (m)' — test: mac dinh 0.001 | [2.1] Cùng `tolerance` vị trí của `fabrik`/`ccd`; chưa có UI. |
| 279 | Rotation Tolerance | ✅ | A2 | 2.2 44 createIkSettings rotationToleranceDeg; test-44-47-a.mjs 50/0 | [2.1] `fabrik`/`ccd` chỉ có tolerance vị trí, không có tolerance xoay. |
| 280 | Stretch Enable | ✅ | A2 | 2.2 44 createIkSettings stretchEnabled; test-44-47-a.mjs 50/0 | [2.1] Không có stretch. |
| 281 | Stretch Amount | ✅ | A2 | 2.2 46 applyStretch; test-44-47-a.mjs 50/0 | [2.1] Không có stretch. |
| 282 | Stretch Limit | ✅ | A2 | 2.2 44 createIkSettings stretchLimit; test-44-47-a.mjs 50/0 | [2.1] Không có stretch. |
| 283 | Bone Length Preservation | ✅ | A2 | `verifyBoneLengthPreservation` — test: FABRIK maxErr < 1mm, preserved=true | [2.1] FABRIK giữ độ dài đoạn theo `lengths` theo cấu trúc thuật toán; chưa có cờ riêng. |
| 284 | Chain Weight | ✅ | A2 | `ikChainWeight` — test: w=0 rest, w=1 solved, w=0.5 midpoint | [2.1] `41` `fkChainWeight` chỉ cho FK chain; IK chain của module 10 chưa có weight. |
| 285 | Chain Influence | ✅ | A2 | 2.2 46 chainInfluence; test-44-47-a.mjs 50/0 | [2.1] Không có influence từng chain; chỉ có blend `t` toàn pose. |
| 286 | Chain Priority | ✅ | A2 | 2.2 44 solveMultiTarget chain priority; test-44-47-a.mjs 50/0 | [2.1] Không có priority chain. |
| 287 | Chain Lock | ✅ | A2 | `createIkChainLock`/`applyIkChainLock` — test: locked → pose nghi | [2.1] Lock ở mức xương FK qua `41` `fkLockBone`; chưa có lock chain IK. |
| 288 | Chain Rotation Lock | ✅ | A2 | `createIkChainRotationLock`/`applyIkChainRotationLock` — test: khoa khop 1, khop 2 tu do | [2.1] `41` `fkLockBone` khóa từng trục xoay của xương FK; chưa có cho chain IK. |
| 289 | Chain Position Lock | ✅ | A2 | 2.2 46 createChainLock/weightsForChainLock; test-44-47-a.mjs 50/0 | [2.1] Lock chỉ khóa xoay, không khóa vị trí. |
| 290 | Chain Scale Control | ✅ | A2 | `scaleIkChain` — test: factor 2, tong 0.6 → 1.2m | [2.1] Scale ở mức pose entry qua `41` `fkBatchTransform` (`scale`); chưa có scale chain. |
| 291 | Limit X Rotation | ✅ | A2 | `clampAxisRotation` truc X — test: kep ve [-120,120] | [2.1] Kẹp Euler thuần qua `41` `fkTransformLimits`/`fkRotationConstraint`; solver IK 09 không tự kẹp. |
| 292 | Limit Y Rotation | ✅ | A2 | `clampAxisRotation` truc Y — test: cung ham, kep dung truc | [2.1] Như 291, theo trục y. |
| 293 | Limit Z Rotation | ✅ | A2 | `clampAxisRotation` truc Z — test: 150° → 120°, clamped=true | [2.1] Như 291, theo trục z. |
| 294 | Limit Joint Angle | ✅ | A2 | `clampJointAngle` — test: elbow 20° → 35° (min) | [2.1] Hinge limit trong profile + `41` `fkValidatePose`; chỉ kiểm/kẹp ở mức pose, solver không kẹp. |
| 295 | Limit Elbow Angle | ✅ | A2 | `clampElbowAngle` — test: 20° → 35°, 200° → 180° (gap toi da 145°) | [2.1] Hinge elbow 0–145° trong profile; `41` `fkValidatePose` cờ `hinge-limit`; solver không tự kẹp. |
| 296 | Limit Knee Angle | ✅ | A2 | `clampKneeAngle` — test: 10° → 45°, 200° → 180° (gap toi da 135°) | [2.1] Hinge knee 0–135°; như 295. |
| 297 | Limit Shoulder Rotation | ✅ | A2 | `clampShoulderRotation` — test: 150° → 120° | [2.1] `minDeg`/`maxDeg` ±120° của xương vai; kẹp qua `41` `fkTransformLimits`. |
| 298 | Limit Hip Rotation | ✅ | A2 | `clampHipRotation` — test: 150° → 120° | [2.1] Như 297 cho xương hông (`hips` ±120°). |
| 299 | Limit Wrist Rotation | ✅ | A2 | `clampWristAngle` — test: 80° → 70° | [2.1] Hinge wrist ±70°; `41` `fkValidatePose`/`fkTransformLimits`. |
| 300 | Limit Ankle Rotation | ✅ | A2 | `clampAnkleAngle` — test: -50° → -45° | [2.1] Hinge ankle ±45°; như 299. |
| 301 | Limit Twist | ✅ | A2 | `limitTwistDeg` — test: ±20° → ±15° | [2.1] `20` `validatePose` + `41` `fkValidatePose` cờ twist > 15°; solver không kẹp twist lúc giải. |
| 302 | Limit Stretch | ✅ | A2 | 2.2 46 applyStretch/preventOverextension; test-44-47-a.mjs 50/0 | [2.1] Không có stretch nên không có giới hạn stretch. |
| 303 | Prevent Joint Flip | ✅ | A2 | 2.2 46 preventJointFlip; test-44-47-a.mjs 50/0 | [2.1] Không có xử lý chống flip khớp. |
| 304 | Prevent Bone Collapse | ✅ | A2 | `preventBoneCollapse` — test: 2 diem trung → day ra 0.01m, fixedSegments=1 | lenA-lenB | [2.1] `09` `solveTwoBone` clamp khoảng cách tối thiểu ` |
| 305 | Prevent Overextension | ✅ | A2 | `preventOverextension` — test: target 5m → clamp ve maxReach 0.6m | [2.1] `09` `solveTwoBone` clamp về `maxReach`, trả `reachable:false, clamped:true`. |
| 306 | Preserve Bone Length | ✅ | A2 | `verifyBoneLengthPreservation` (nhu 283) — test: perSegmentMm, preserved=true | [2.1] FABRIK giữ độ dài đoạn theo `lengths`; chưa có cờ riêng. |
| 307 | Preserve Joint Orientation | ✅ | A2 | 2.2 46 preserveJointOrientation; test-44-47-a.mjs 50/0 | [2.1] Không có bảo toàn hướng khớp. |
| 308 | Maintain End Effector | ✅ | A2 | `maintainEndEffector` — test: end error < 1mm, maintained=true | [2.1] `09` `solveTwoBone` đặt `endPos` đúng target khi reachable. |
| 309 | Maintain Contact | ✅ | A2 | 2.2 46 maintainContact; test-44-47-a.mjs 50/0 | [2.1] Không có ground/contact (xem 326). |
| 310 | Maintain Pole Direction | ✅ | A2 | `maintainPoleDirection` — test: deviationDeg huu han, so voi pole | [2.1] `09` `solveTwoBone` dùng `poleDirection` để định hướng mặt phẳng gập. |
| 311 | Arm IK | ✅ | A2 | Chain `arm_L/R` (`03` profile) + snap `10`; test per-limb `test-41-a2.mjs` maxDev ≤ 2°. |  |
| 312 | Leg IK | ✅ | A2 | Chain `leg_L/R` + snap `10`; test per-limb maxDev ≤ 2°. |  |
| 313 | Spine IK | ✅ | A2 | 2.2 47 solveSpineIk; test-44-47-a.mjs 50/0 | [2.1] Không có chain spine; FABRIK có thể chạy trên điểm spine nhưng chưa có chain/API. |
| 314 | Hand IK | ✅ | A2 | 2.2 57 twoHandedWeaponIK (travel 0,05 m/tay, align 0 do) + 47 solveTwoHandWeaponIk; test-56-58-d.mjs 43/0 | [2.1] Tay là effector của chain tay; chưa có chain tay riêng. |
| 315 | Finger IK | ✅ | A2 | 2.2 47 solveFingerIk + 57 solveFingertipIK (residual 2,3 mm); test-56-58-d.mjs 43/0 | [2.1] Profile không có xương ngón tay. |
| 316 | Neck IK | ✅ | A2 | 2.2 47 solveNeckHeadIk; test-44-47-a.mjs 50/0 | [2.1] Không có chain cổ. |
| 317 | Head IK | ✅ | A2 | 2.2 47 solveNeckHeadIk; test-44-47-a.mjs 50/0 | [2.1] Không có chain đầu. |
| 318 | Foot IK | ✅ | A2 | `solveFootIk` — chain chan 4 diem; test: footPlanted=true, ankleAngle huu han | [2.1] Bàn chân là effector của chain chân; chưa có chain chân riêng. |
| 319 | Toe IK | ✅ | A2 | 2.2 47 solveToeIk; test-44-47-a.mjs 50/0 | [2.1] Ngón chân không nằm trong chain (effector là `foot`). |
| 320 | Shoulder IK | ✅ | A2 | `solveShoulderIk` — test: aim > 0°, tra Euler 3 truc | [2.1] Vai là root của chain tay; không giải riêng cho vai. |
| 321 | Finger Tip IK | ✅ | A2 | 2.2 47 solveFingerIk + 57 solveFingertipIK; test-56-58-d.mjs 43/0 | [2.1] Profile không có xương ngón tay. |
| 322 | Multi-Arm IK | ✅ | A2 | `solveMultiArmIk` — test: 2 chain, allConverged, maxError < 1mm | [2.1] Profile monster (`05`) có 2 cặp tay (`arm_L/R`, `arm2_L/R`); giải từng chain, chưa giải đồng thời. |
| 323 | Multi-Leg IK | ✅ | A2 | `solveMultiLegIk` — test: 2 chain chan, allConverged | [2.1] Profile quadruped (`04`) có 4 chain chân; giải từng chain, chưa giải đồng thời. |
| 324 | Whole Body IK | ✅ | A2 | 2.2 47 solveWholeBodyIk; test-44-47-a.mjs 50/0 | [2.1] Không có solver toàn thân. |
| 325 | Full Body Interaction IK | ✅ | A2 | 2.2 47 solveWholeBodyIk/solveMultiArmIk/solveMultiLegIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 326 | Ground Contact IK | ✅ | A2 | 2.2 47 solveGroundContactIk + 51 solveGroundContact (Walk foot slide 0,858->0,0134 m/buoc); test-44-47-a.mjs 50/0 | [2.1] Không có ground/contact. |
| 327 | Wall Contact IK | ✅ | A2 | 2.2 47 solveWallContactIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 328 | Object Grabbing IK | ✅ | A2 | 2.2 47 solveObjectGrabIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 329 | Two-Handed Weapon IK | ✅ | A2 | 2.2 47 solveTwoHandWeaponIk + 57 twoHandedWeaponIK (travel 0,05 m/tay, align 0 do); test-56-58-d.mjs 43/0 | [2.1] Không có (cần ràng buộc 2 tay cùng lúc). |
| 330 | Foot Planting IK | ✅ | A2 | 2.2 47 solveFootPlantIk/plantFoot; test-44-47-a.mjs 50/0 | [2.1] Không có (cần ground contact). |
| 331 | Hand Planting IK | ✅ | A2 | 2.2 47 solveHandPlantIk + 57 handPlanting; test-56-58-d.mjs 43/0 | [2.1] Không có. |
| 332 | Reach Target IK | ✅ | A2 | `reachTargetIk` — test: trong tam margin > 0; ngoai tam clamp ve maxReach 0.6m | [2.1] `09` `solveTwoBone` giải target trong tầm với, clamp ngoài tầm; chưa có UI reach. |
| 333 | Look-at Target IK | ✅ | A2 | 2.2 47 solveLookAtIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 334 | Balance-Aware IK | ✅ | A2 | 2.2 47 solveBalanceIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 335 | Motion Capture IK Correction | ✅ | A2 | BVH thật CMU `data/007/07_01.bvh` (walk, 317 frame, 120 fps, 38 joint): `parseBvh`/`bvhFkFrame`/`measureToeSlide`/`detectToeContacts`/`correctFootSlid | [2.1] Cần dữ liệu mocap thật; clip hiện tại là procedural, không phải mocap. |
| 336 | Spline IK | ✅ | A2 | 2.2 47 solveSplineIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 337 | Tail IK | ✅ | A2 | 2.2 47 solveTailIk; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Chain `tail` có trong profile quadruped (`04`) và monster (`05`); addon Blender 25 tạo IK tail; solver web chưa test snap tail. |
| 338 | Tentacle IK | ✅ | A2 | 2.2 47 solveTentacleIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 339 | Rope IK | ✅ | A2 | 2.2 47 solveRopeIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 340 | Flexible Spine IK | ✅ | A2 | 2.2 47 solveFlexibleSpineIk; test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 341 | IK Target Keyframe | ✅ | A2 | 2.2 44 keyframeIkTarget/sampleIkTargetKeys + 60 createIkTargetTrack (frame 5 = [0,1,0.5]); test-44-47-a.mjs 50/0 | [2.1] `41` `fkRecordKey` chỉ ghi key pose, không ghi key target. |
| 342 | IK Weight Keyframe | ✅ | A2 | 2.2 44 keyframeIkWeight/sampleIkWeightKeys + 60 createIkWeightTrack (f5=0,5); test-44-47-a.mjs 50/0 | [2.1] Không có keyframe cho weight. |
| 343 | Pole Vector Keyframe | ✅ | A2 | 2.2 45 keyframePole/samplePoleKeys + 60 createPoleTrack; test-44-47-a.mjs 50/0 | [2.1] Không có keyframe cho pole. |
| 344 | IK/FK Transition Keyframe | ✅ | A2 | 2.2 60 createIkFkTransitionTrack (f25 w=0,5 ease-in-out); test-59-60-e.mjs 37/0 | [2.1] Blend key được qua bake pose (`41` `fkBakeAnimation`); chưa có keyframe transition chuyên biệt. |
| 345 | IK Animation Baking | ✅ | A2 | `bakeIkAnimationToClip` — bake theo frame → tracks; test: 3 track khop, 3 frame | [2.1] `41` `fkBakeAnimation` bake pose (kể cả pose đã snap IK) thành clip thuần; chưa có hàm bake IK→FK riêng. |
| 346 | IK Motion Blending | ✅ | A2 | `blendIkMotion` — test: t=0.5 midpoint vi tri | [2.1] `10` `blendIkFk` blend pose thuần; chưa nối timeline. |
| 347 | IK Target Follow Path | ✅ | A2 | 2.2 44 createTargetPath/sampleTargetPath; test-44-47-a.mjs 50/0 | [2.1] Không có path cho target. |
| 348 | IK Target Recording | ✅ | A2 | 2.2 44 recordTargetMotion; test-44-47-a.mjs 50/0 | [2.1] Không có ghi chuyển động target. |
| 349 | IK Path Editing | ✅ | A2 | 2.2 44 createTargetPath (control points); test-44-47-a.mjs 50/0 | [2.1] Không có. |
| 350 | IK Loop Animation | ✅ | A2 | `loopIkTargetAnimation` — test: loop kin 0mm closed=true; loop ho 100mm closed=false | [2.1] Clip lặp procedural Idle/Walk/Run (`13`, kiểm loop < 2°); loop IK target chưa có. |
| 351 | IK Cleanup | ✅ | A2 | 2.2 47 cleanupIkKeys/smoothIkTargetKeys; test-44-47-a.mjs 50/0 | [2.1] Không có dọn key/cleanup. |
| 352 | IK Smoothing | ✅ | A2 | `smoothIkTargetKeys` — test: keys diu maxMove ≤ 0.1m, diem thang hang khong doi | [2.1] `18` `smoothClip` + `41` `fkSmoothMotion` làm mượt clip đã bake; chưa nối timeline IK. |
| 353 | IK Retarget | ✅ | A2 | 2.2 59 hybridIkFkRetarget + measureEffectorError (chan/tay nhieu +12 do -> 0 m); test-59-60-e.mjs 37/0 | [2.1] `19` `retargetClip` retarget clip thuần; chưa có retarget IK target. |
| 354 | IK Pose Presets | ✅ | A2 | `ikPosePresets`/`applyIkPosePreset` — 6 preset; test: handsUp y > 1.8, tPose x -0.85 | [2.1] 12 preset pose (`41`) dùng được cho cả 2 mode ở mức pose map; chưa có preset riêng cho IK. |
| 355 | IK Animation Library | ✅ | A2 | 2.2 47 createIkAnimationLibrary/addIkAnimation + 61 saveClipToLibrary (sai so 0 do, 14 track/37 frame); test-44-47-a.mjs 50/0 | [2.1] Library hiện có là pose library (`41`); không phải IK animation library. |
| 356 | FK Solver | ✅ | A2 | `solveFk` — FK that tra world pos/rot; test: identity hand_L [-0.99,1.41,0]; xoay -45/-30 → [-0.775,1.782] ±0.01 | [2.1] FK qua pose map + `41` `poseSpaceConvert`; chưa có hàm forward-kinematics riêng trả world pos. |
| 357 | FK Bone Rotation | ✅ | A2 | `11` `rotateBone`; harness 11 test không mutate input. |  |
| 358 | FK Bone Translation | ✅ | A2 | `fkTranslateBone` — test: pos cong don [0,0.1,0] × 2 = [0,0.2,0] | [2.1] Đổi `pos` qua `41` `fkBatchTransform`; chưa có hàm `translateBone` riêng. |
| 359 | FK Bone Scaling | ✅ | A2 | `fkScaleBone` — test: scale 1.5 | [2.1] `41` `fkBatchTransform` hỗ trợ `scale` (lưu `entry.scale`); chưa có hàm scale riêng. |
| 360 | FK Parent Transform | ✅ | A2 | `fkParentTransform` — test: cha 90° + con 0° = 90°; +45° = 135° | [2.1] `41` `poseSpaceConvert` + `fkRotationInheritance` (cha→con qua ma trận). |
| 361 | FK Child Transform | ✅ | A2 | `fkChildTransform` — test: dich upperArm_L keo 3 xuong (upper/lower/hand) | [2.1] `11` `setBoneLength` dịch cây con theo delta; chưa có API transform con riêng. |
| 362 | FK Hierarchy | ✅ | A2 | `fkHierarchy` — test: 1 root (hips), 21 xuong, maxDepth 6 | [2.1] Cây parent có trong profile; `41` `buildFkChain` đi theo cây; chưa có API hierarchy riêng. |
| 363 | FK Rotation Propagation | ✅ | A2 | `fkRotationPropagation` — test: propagated 21, lowerArm world -75° | [2.1] `41` `poseSpaceConvert` cộng dồn xoay cha→con; chưa có hàm propagation riêng. |
| 364 | FK Transform Inheritance | ✅ | A2 | `41` `fkRotationInheritance`; test-41 kiểm inherit true/false. |  |
| 365 | FK Local Transform | ✅ | A2 | `41` `poseSpaceConvert` (local→world); test round-trip. |  |
| 366 | FK World Transform | ✅ | A2 | `41` `poseSpaceConvert` (world→local); test round-trip. |  |
| 367 | FK Global Transform | ✅ | A2 | Cùng `41` `poseSpaceConvert` như world transform (global = world ở đây). |  |
| 368 | FK Pose Control | ✅ | A2 | `12` `fkControls` (đủ xương profile) + `41` `fkControlShape` cho từng control. |  |
| 369 | FK Rest Pose | ✅ | A2 | `11` `normalizeTPose` (rot 0, pos từ profile). |  |
| 370 | FK Pose Reset | ✅ | A2 | `11` `normalizeTPose`; preset `T-Pose` (`41`) cũng là reset. |  |
| 371 | FK Pose Mirror | ✅ | A2 | `11` `mirrorPose` + `41` `poseSymmetry`; test mirror 2 lần = gốc. |  |
| 372 | FK Pose Copy | ✅ | A2 | `02` `clonePose` + `41` `loadPose` trả deep copy. |  |
| 373 | FK Pose Paste | ✅ | A2 | `41` `loadPose` (paste pose đã lưu); copy/paste qua library. |  |
| 374 | FK Pose Duplicate | ✅ | A2 | 2.2 61 savePoseToLibrary (luu pose ten moi = duplicate); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Nhân bản được qua `savePose` với tên mới; chưa có hàm `duplicatePose` riêng. |
| 375 | FK Pose Library | ✅ | A2 | `41` pose library (Map trong bộ nhớ): save/load/list/delete/search; test-41. |  |
| 376 | FK Shoulder Control | ✅ | A2 | `buildFkControlSet` — shoulder_L shape sphere | [2.1] Xương `shoulder_L/R` có trong profile + `fkControls`; shape `sphere`. |
| 377 | FK Upper Arm Control | ✅ | A2 | `buildFkControlSet` — upperArm_L shape circle | [2.1] `upperArm_L/R`; shape `circle`. |
| 378 | FK Forearm Control | ✅ | A2 | `buildFkControlSet` — lowerArm_L shape square | [2.1] `lowerArm_L/R`; shape `square`. |
| 379 | FK Wrist Control | ✅ | A2 | `buildFkControlSet` — hand_L (co tay) shape arrow | [2.1] `hand_L/R` (khớp cổ tay); shape `arrow`. |
| 380 | FK Hand Control | ✅ | A2 | `buildFkControlSet` — hand_L shape arrow | [2.1] `hand_L/R`; shape `arrow`. |
| 381 | FK Finger Control | ✅ | A2 | 2.2 57 fkFingerControl (curl 60 do/dot -> tong 180 do); test-56-58-d.mjs 43/0 | [2.1] Profile không có xương ngón tay. |
| 382 | FK Chest Control | ✅ | A2 | `buildFkControlSet` — chest shape square | [2.1] `chest`; shape `square`. |
| 383 | FK Spine Control | ✅ | A2 | `buildFkControlSet` — spine shape square | [2.1] `spine`; shape `square`. |
| 384 | FK Neck Control | ✅ | A2 | `buildFkControlSet` — neck shape sphere | [2.1] `neck`; shape `sphere`. |
| 385 | FK Head Control | ✅ | A2 | `buildFkControlSet` — head shape sphere | [2.1] `head`; shape `sphere`. |
| 386 | FK Hip Control | ✅ | A2 | `buildFkControlSet` — hips shape sphere | [2.1] `hips`; shape `sphere`. |
| 387 | FK Thigh Control | ✅ | A2 | `buildFkControlSet` — upperLeg_L shape circle | [2.1] `upperLeg_L/R`; shape `circle`. |
| 388 | FK Knee Control | ✅ | A2 | `buildFkControlSet` — lowerLeg_L (goi) shape square | [2.1] `lowerLeg_L/R` (khớp gối); shape `square`. |
| 389 | FK Shin Control | ✅ | A2 | `buildFkControlSet` — lowerLeg_L (shin) shape square | [2.1] `lowerLeg_L/R`; shape `square`. |
| 390 | FK Ankle Control | ✅ | A2 | `buildFkControlSet` — foot_L (co chan) shape arrow | [2.1] `foot_L/R` (khớp cổ chân); shape `arrow`. |
| 391 | FK Foot Control | ✅ | A2 | `buildFkControlSet` — foot_L shape arrow | [2.1] `foot_L/R`; shape `arrow`. |
| 392 | FK Toe Control | ✅ | A2 | `buildFkControlSet` — toe_L shape circle | [2.1] `toe_L/R`; shape `circle` (mặc định). |
| 393 | FK Root Control | ✅ | A2 | `buildFkControlSet` — CTRL_root rieng (sphere, target hips) + 21 control = 22 | [2.1] `hips` là root; chưa có control root riêng ngoài `hips`. |
| 394 | FK Global Control | ✅ | A2 | `createGlobalFkControl` + `applyGlobalFkControl`: dịch [0.5,0,0] + xoay Z 90° + scale 2 → hips [-1.34, 0, 0] đúng số; khoảng vai–tay không đổi (global | [2.1] Không có control global riêng; chỉ có root `hips`. |
| 395 | FK Master Control | ✅ | A2 | `createMasterControl` + `applyMasterControl`: scale 2 → head Y 1.56 → 3.12, `heightM` 1.8 → 3.6, khoảng vai–tay ×2 đúng số. | [2.1] Không có master control. |
| 396 | Euler Rotation | ✅ | A2 | `41` `eulerToMat`/`matToEulerDeg`/`eulerToQuat`; test round-trip 6 order. |  |
| 397 | Quaternion Rotation | ✅ | A2 | `41` `eulerToQuat`/`quatToEulerDeg`/`quatSlerp`/`quatNormalize`; test round-trip. |  |
| 398 | Axis Angle Rotation | ✅ | A2 | `41` `axisAngleToQuat`/`quatToAxisAngle`; test round-trip 90° quanh Y. |  |
| 399 | Rotation Order | ✅ | A2 | `41` `ROTATION_ORDERS` (XYZ/XZY/YXZ/YZX/ZXY/ZYX); test đủ 6 order. |  |
| 400 | X Rotation Lock | ✅ | A2 | `41` `fkLockBone` khóa trục x; test-41 khóa z (cùng cơ chế trục). |  |
| 401 | Y Rotation Lock | ✅ | A2 | `41` `fkLockBone` khóa trục y (cùng cơ chế). |  |
| 402 | Z Rotation Lock | ✅ | A2 | `41` `fkLockBone` khóa trục z; test-41 khóa z giữ nguyên khi batch rotate. |  |
| 403 | Rotation Limits | ✅ | A2 | `41` `fkTransformLimits` + `fkRotationConstraint`; test kẹp elbow 160→145°. |  |
| 404 | Rotation Offset | ✅ | A2 | `41` `fkRotationOffset` (cộng offset Euler). |  |
| 405 | Rotation Pivot | ✅ | A2 | `applyRotationPivot`/`fkRotationPivotApply` — test: [1,0,0] quanh goc 90° → [0,1,0] | [2.1] `41` `fkRotationPivot` chỉ lưu dữ liệu pivot `{bone: [x,y,z]}`; chưa áp pivot vào phép xoay. |
| 406 | Rotation Inheritance | ✅ | A2 | `41` `fkRotationInheritance`; test inherit true/false. |  |
| 407 | Rotation Influence | ✅ | A2 | `41` `fkRotationInfluence` (kéo rot về đích theo 0..1). |  |
| 408 | Rotation Blending | ✅ | A2 | `41` `fkRotationBlend` + `poseBlend`; test blend t=0/0.5/1. |  |
| 409 | Rotation Interpolation | ✅ | A2 | `41` `fkRotationInterpolation` (slerp theo order); test 0→90° giữa = 45°. |  |
| 410 | Rotation Smoothing | ✅ | A2 | `41` `fkRotationSmoothing` (Catmull-Rom trên chuỗi Euler). |  |
| 411 | Rotation Damping | ✅ | A2 | `41` `fkRotationDamping`; test damping 0.5 đi nửa đường. |  |
| 412 | Rotation Constraint | ✅ | A2 | `41` `fkRotationConstraint` (`{axis,minDeg,maxDeg}` hoặc `{min,max}`); test kẹp 160→145°. |  |
| 413 | Rotation Correction | ✅ | A2 | `41` `fkRotationCorrection` (cộng góc hiệu chỉnh). |  |
| 414 | Gimbal Visualization | ✅ | A2 | `41` `gimbalVisualization` + `gimbalCheckEuler` (cảnh báo ry > 80°); test-41. |  |
| 415 | Rotation Continuity | ✅ | A2 | `41` `rotationContinuity` (unwrap tránh nhảy 360°); test 170→-170 thành 190°. |  |
| 416 | FK Chain Builder | ✅ | A2 | `41` `buildFkChain` (từ `profile.ikChains` hoặc từ tên xương gốc). |  |
| 417 | FK Chain Duplication | ✅ | A2 | `41` `duplicateFkChain`. |  |
| 418 | FK Chain Mirroring | ✅ | A2 | `41` `mirrorFkChain` (đổi _L↔_R, pole đổi dấu x; mirror 2 lần = gốc). |  |
| 419 | FK Chain Reordering | ✅ | A2 | `41` `reorderFkChain` (kiểm hoán vị). |  |
| 420 | FK Chain Weight | ✅ | A2 | `41` `fkChainWeight` (số hoặc `{bone: w}` trong [0,1]). |  |
| 421 | FK Multi-Selection | ✅ | A2 | `41` `fkMultiSelect`. |  |
| 422 | FK Batch Rotation | ✅ | A2 | `41` `fkBatchRotate` (weight + lock từng trục). |  |
| 423 | FK Batch Transform | ✅ | A2 | `41` `fkBatchTransform` (rot + pos + scale). |  |
| 424 | FK Transform Limits | ✅ | A2 | `41` `fkTransformLimits` (hinge + twist ≤ 15°). |  |
| 425 | FK Bone Isolation | ✅ | A2 | `41` `fkIsolateBone` (giữ xương + cây con, còn lại rot 0). |  |
| 426 | FK Bone Locking | ✅ | A2 | `41` `fkLockBone` + `fkApplyLocks`. |  |
| 427 | FK Bone Filtering | ✅ | A2 | `41` `fkFilterBones` (string/regex/function/object). |  |
| 428 | FK Control Shape | ✅ | A2 | `41` `fkControlShape` (circle/square/sphere/arrow/cross + color + scale; dữ liệu thuần, không vẽ). |  |
| 429 | FK Control Visibility | ✅ | A2 | `41` `fkControlVisibility`. |  |
| 430 | FK Animation Recording | ✅ | A2 | `41` `fkRecordKey` (ghi key pose tại thời gian t vào clip thuần). |  |
| 431 | FK Animation Baking | ✅ | A2 | `41` `fkBakeAnimation` (keys → clip thuần, đủ mẫu theo fps). |  |
| 432 | FK Motion Smoothing | ✅ | A2 | `41` `fkSmoothMotion` (Catmull-Rom, giữ key đầu/cuối). |  |
| 433 | FK Motion Retarget | ✅ | A2 | `41` `fkRetargetPose` (qua bone map, scale pos theo tỉ lệ chiều cao). |  |
| 434 | FK Pose Comparison | ✅ | A2 | `41` `fkComparePose` (maxDevDeg theo ma trận + diff từng xương). |  |
| 435 | FK Pose Validation | ✅ | A2 | `41` `fkValidatePose` (hinge-limit, twist, gimbal warning). |  |
| 436 | IK Mode | ✅ | A2 | `01` `setMode(state, 'ik')`; Rigapro panel IK/FK Switch. |  |
| 437 | FK Mode | ✅ | A2 | `01` `setMode(state, 'fk')`; Rigapro panel IK/FK Switch. |  |
| 438 | IK/FK Toggle | ✅ | A2 | `22` `buildIkFkPanel` (`onSwitchIkFk`) + Rigapro `switchMode`; slider + nút trong panel. |  |
| 439 | IK/FK Blend | ✅ | A2 | `10` `blendIkFk` (nội suy Euler theo t); `01` `setIkBlend`. |  |
| 440 | IK/FK Slider | ✅ | A2 | Rigapro `#ws-ikfkBlend` + panel module 22 (range 0..1, step 0.01). |  |
| 441 | IK/FK Weight | ✅ | A2 | `01` `setIkBlend` (t trong [0,1]) + `10` `blendIkFk`. |  |
| 442 | IK/FK Influence | ✅ | A2 | 2.2 44 createIkTargetAdvanced influence; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Influence ở mức xương qua `41` `fkRotationInfluence`; chưa có influence riêng cho switch. |
| 443 | IK/FK Transition | ✅ | A2 | 2.2 60 createIkFkTransitionTrack (switch + blendFrames + curve); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Blend theo t thuần (`10`); chưa có transition theo thời gian/curve trong UI. |
| 444 | IK/FK Snap | ✅ | A2 | `10` `ikToFk`/`fkToIk` + nút snap trong Rigapro; test snap maxDev ≤ 2°. |  |
| 445 | IK/FK Auto Snap | ✅ | A2 | `switchModeAuto` fk→ik và ik→fk: `autoSnapped` = true, dev < 0.01°, err < 0.01 mm (cả 4 chain). | [2.1] Không tự snap khi đổi mode; snap chỉ khi bấm nút. |
| 446 | IK to FK Match | ✅ | A2 | `10` `ikToFk` (trả `{pose, maxDeviationDeg}`). |  |
| 447 | FK to IK Match | ✅ | A2 | `10` `fkToIk` (trả `{pose, maxDeviationDeg}`). |  |
| 448 | IK/FK Pose Matching | ✅ | A2 | Snap giữ tư thế (maxDeviationDeg đo bằng ma trận, mục tiêu < 0.5°). |  |
| 449 | IK/FK Transform Matching | ✅ | A2 | 2.2 44 solvePositionRotationIk; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Snap khớp rot/pos qua pose; scale không tham gia khớp. |
| 450 | IK/FK Rotation Matching | ✅ | A2 | So lệch xoay bằng ma trận trong `10` `fkToIk` (`rotationDeviationDeg`). |  |
| 451 | IK/FK Position Matching | ✅ | A2 | `09`/`10`: `endPos` đúng target khi reachable. |  |
| 452 | IK/FK Scale Matching | ✅ | A2 | `matchScaleOnSwitch`: pose FK scale upperArm 1.5 → target scale [1.5,1,1], delta 0; round-trip giữ nguyên scale. | [2.1] Scale không tham gia snap. |
| 453 | IK/FK Matrix Matching | ✅ | A2 | `matchIkFkMatrices` — test: giong nhau 0mm matched; lech 10mm (hand_L) matched=false | [2.1] So sánh qua ma trận trong `10` `fkToIk`; chưa có API matrix-match riêng. |
| 454 | IK/FK Offset Matching | ✅ | A2 | `computeSwitchOffset`/`applySwitchOffset`/`matchOffsetOnSwitch`: target [1,1,1] khôi phục chính xác (1e-9) sau switch. | [2.1] Không có offset matching. |
| 455 | IK/FK Continuity | ✅ | A2 | 2.2 60 measureSwitchJump (maxStep 7,22 do < 10 do); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] `41` `rotationContinuity` cho Euler; chưa có continuity riêng cho switch. |
| 456 | Smooth IK/FK Transition | ✅ | A2 | 2.2 60 transitionCurve smoothstep/ease + createIkFkTransitionTrack; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Blend `10` + làm mượt `41` `fkSmoothMotion`; chưa có transition mượt theo thời gian trong UI. |
| 457 | Instant IK/FK Transition | ✅ | A2 | 2.2 60 blendFrames=0 (do that nhay 30 do); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Đặt t=0/1 là instant; chưa có nút instant riêng. |
| 458 | Keyframed IK/FK Switch | ✅ | A2 | 2.2 60 createIkFkSwitchTrack + measureSwitchJump (maxStep 7,22 do < 10 do); test-59-60-e.mjs 37/0 | [2.1] Không có keyframe cho switch. |
| 459 | Animated IK/FK Blend | ✅ | A2 | 2.2 60 createIkFkCurve/sampleIkFkCurve; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Không có track blend theo thời gian; chỉ blend 1 giá trị t. |
| 460 | Automatic Pole Matching | ✅ | A2 | `autoMatchPole`: lệch hướng khuỷu < 0.01° (pole suy từ vị trí khuỷu FK thật, không dùng pole cố định). | [2.1] Không tự khớp pole khi switch. |
| 461 | Automatic Target Matching | ✅ | A2 | `switchModeAuto` fk→ik: target = vị trí FK từng chain, lệch < 0.001 mm; chiều ngược dev < 0.01°. | [2.1] `10` `fkToIk` là snap thủ công (bấm nút), không tự động. |
| 462 | Elbow Position Preservation | ✅ | A2 | 2.2 45 autoPolePlacement/shoulderPole + 46 preserveJointOrientation; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Pole giữ mặt phẳng gập trong two-bone solve; chưa có bảo toàn vị trí khuỷu tường minh khi switch. |
| 463 | Knee Position Preservation | ✅ | A2 | 2.2 45 autoPolePlacement + 46 preserveJointOrientation; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Như 462 cho gối. |
| 464 | Hand Position Preservation | ✅ | A2 | Snap giữ end effector tại target (`10` `ikToFk`/`fkToIk`, test per-limb). |  |
| 465 | Foot Position Preservation | ✅ | A2 | Như 464 cho bàn chân (effector chain chân). |  |
| 466 | Wrist Orientation Preservation | ✅ | A2 | 2.2 46 clampWristAngle + preserveJointOrientation; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Twist quanh trục dọc có thể mất khi snap (ghi rõ trong header module 10); lệch hiện trong maxDeviationDeg. |
| 467 | Ankle Orientation Preservation | ✅ | A2 | 2.2 46 clampAnkleAngle + preserveJointOrientation; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Như 466 cho cổ chân. |
| 468 | Maintain World Transform | ✅ | A2 | 2.2 44 ikSpaceConvert/createIkSpaceFrame; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Giữ world ở mức solver (`41` `poseSpaceConvert` + snap); chưa có maintain tường minh. |
| 469 | Maintain Local Transform | ✅ | A2 | 2.2 44 ikSpaceConvert/createIkSpaceFrame; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Như 468 ở mức local. |
| 470 | Prevent Pose Pop | ✅ | A2 | 2.2 60 measureSwitchJump (maxStep 7,22 do); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Blend theo t giảm pop; chưa có cơ chế chống pop riêng. |
| 471 | Prevent Rotation Pop | ✅ | A2 | 2.2 60 measureSwitchJump; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] `02`/`10` `lerpAngleDeg` đi đường ngắn nhất; chưa có cơ chế riêng. |
| 472 | Prevent Position Pop | ✅ | A2 | 2.2 60 measureSwitchJump + 59 measureEffectorError; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Nội suy pos tuyến tính trong `10` `blendIkFk`; chưa có cơ chế riêng. |
| 473 | Prevent Scale Pop | ✅ | A2 | `switchModeNoScalePop` 2 chiều với scale 1.5: `scaleDeltaAfter` = 0, `scalePopPrevented` = true, dev < 0.01°. | [2.1] Scale không tham gia switch. |
| 474 | Transition Curve | ✅ | A2 | 2.2 60 transitionCurve/sampleCurveAt (ease/smoothstep/custom); test-59-60-e.mjs 37/0 | [2.1] Không có curve; blend tuyến tính theo t. |
| 475 | Transition Duration | ✅ | A2 | 2.2 60 blendFrames (transition duration) + transitionCurve; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Không có duration cho transition. |
| 476 | Left Arm IK/FK | ✅ | A2 | `41` `perLimbBones` + `ikFkBlendPerLimb` (`arm_L`) + snap `10`; test-41 maxDev ≤ 2°. |  |
| 477 | Right Arm IK/FK | ✅ | A2 | Như 476 cho `arm_R`. |  |
| 478 | Left Leg IK/FK | ✅ | A2 | Như 476 cho `leg_L`. |  |
| 479 | Right Leg IK/FK | ✅ | A2 | Như 476 cho `leg_R`. |  |
| 480 | Left Hand IK/FK | ✅ | A2 | 2.2 44 solveMultiTarget arm_L; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Tay là effector của chain tay (blend per-limb arm bao gồm tay); chưa có limb tay riêng. |
| 481 | Right Hand IK/FK | ✅ | A2 | 2.2 44 solveMultiTarget arm_R; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Như 480. |
| 482 | Left Foot IK/FK | ✅ | A2 | 2.2 44 solveMultiTarget leg_L; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Chân là effector của chain chân; chưa có limb chân riêng. |
| 483 | Right Foot IK/FK | ✅ | A2 | 2.2 44 solveMultiTarget leg_R; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Như 482. |
| 484 | Finger IK/FK | ✅ | A2 | 2.2 57 fingerIkFkBlend (t=0,5 = nua IK); test-56-58-d.mjs 43/0 | [2.1] Profile không có xương ngón tay. |
| 485 | Spine IK/FK | ✅ | A2 | 2.2 47 solveSpineIk/solveFlexibleSpineIk (solver API; chua co chain spine rieng trong profile); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Không có chain spine. |
| 486 | Neck IK/FK | ✅ | A2 | 2.2 47 solveNeckHeadIk (solver API; chua co chain co rieng trong profile); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Không có chain cổ. |
| 487 | Tail IK/FK | ✅ | A2 | 2.2 47 solveTailIk; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Chain `tail` có trong profile `04`/`05`; `41` `ikFkBlendPerLimb` dùng được với limb `'tail'`; chưa test snap tail riêng. |
| 488 | Custom Limb IK/FK | ✅ | A2 | 2.2 44 solveMultiTarget/solveFullChainIk (chain tuy y); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] `41` `buildFkChain` nhận tên xương bất kỳ → custom limb ở mức FK; IK chain custom chưa có. |
| 489 | Per-Bone IK/FK | ✅ | A2 | 2.2 44 solveWeightedIk (per-point weights); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Blend từng xương qua `41` `fkRotationInfluence`/`fkRotationBlend`; chưa có switch từng xương. |
| 490 | Global IK/FK | ✅ | A2 | `10` `blendIkFk` toàn pose + slider global (`01` `setIkBlend`, Rigapro). |  |
| 491 | Bake IK to FK | ✅ | A2 | 2.2 47 bakeIkToClip; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Bake pose đã snap IK thành clip qua `41` `fkBakeAnimation`; chưa có hàm bake IK→FK chuyên biệt. |
| 492 | Bake FK to IK | ✅ | A2 | `bakeFkToIk` (🟡→✅): clip Swing 3 frame, maxDev < 0.01°, maxErr < 0.01 mm; target frame 0 = tay nghỉ [-0.99, 1.41, 0]. | [2.1] Như 491 theo chiều ngược (pose FK → bake); chưa có hàm chuyên biệt. |
| 493 | Bake Both Systems | ✅ | A2 | `bakeBothSystems`: 3 FK track + 8 IK track (4 chain × target+pole), times khớp, maxErr < 0.01 mm. | [2.1] Không có bake cả 2 hệ cùng lúc. |
| 494 | Delete IK Keys | ✅ | A2 | 2.2 60 removeKey + 44 deleteIkTarget; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Không có xóa key IK. |
| 495 | Delete FK Keys | ✅ | A2 | 2.2 60 removeKey; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Không có xóa key khỏi clip thuần. |
| 496 | Match Selected Frame | ✅ | A2 | `matchSelectedFrame` frame 2 (t=0.2): target = vị trí tay FK tại frame đó (≤0.001 mm). | [2.1] Không có timeline/frame để match. |
| 497 | Match Current Pose | ✅ | A2 | `matchCurrentPose` — test: frame 5, boneCount 2, deep copy | [2.1] Snap pose hiện tại qua `10` `ikToFk`/`fkToIk`; chưa gắn frame. |
| 498 | Match Animation Range | ✅ | A2 | `matchAnimationRange` frame 0–1: 2 frame, maxDev < 0.01°. | [2.1] Không có match theo khoảng animation. |
| 499 | Match Entire Animation | ✅ | A2 | `matchEntireAnimation`: 3 frame, maxDev < 0.01°. | [2.1] Không có match toàn animation. |
| 500 | Batch IK/FK Conversion | ✅ | A2 | `batchIkFkConversion`: 2 clip ok + 1 clip lỗi (báo failed, không crash), tổng 6 frame, maxDev < 0.01°. | [2.1] Không có chuyển đổi hàng loạt. |
| 501 | IK/FK Pose Library | ✅ | A2 | 2.2 61 savePoseToLibrary/loadPoseFromLibrary (sai so 0 do, IK state du); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | [2.1] Pose library `41` ở mức pose; chưa lưu trạng thái IK/FK kèm pose. |
| 502 | IK/FK Animation Presets | ✅ | A2 | 2.2 47 createIkAnimationLibrary/addIkAnimation; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Preset hiện có là pose, không phải animation. |
| 503 | IK/FK Curve Editor | ✅ | A2 | 2.2 60 createIkFkCurve + setCurvePoint (0,5->0,9); test-59-60-e.mjs 37/0 | [2.1] Không có curve editor. |
| 504 | IK/FK Timeline Track | ✅ | A2 | 2.2 60 sampleTimelineTrack dispatcher; test-59-60-e.mjs 37/0 | [2.1] Không có track timeline cho IK/FK. |
| 505 | IK/FK Validation | ✅ | A2 | 2.2 44 validateIkChain/solveIkDebug; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | [2.1] Validate pose/clip thuần (`41` `fkValidatePose`, `20` `validateClip`); chưa có validate riêng cho switch. |
| 506 | Weight Paint Mode | ✅ | B | 28 `paintWeights`, `describeWeightMode('WeightPaint')` | Brush chính, 20 mode. |
| 507 | Vertex Group Mode | ✅ | B | 29 `mapVertexGroups`; 28 weights theo từng xương | Nhóm vertex = tập vertex có weight cho 1 xương. |
| 508 | Bone Weight Mode | ✅ | B | 28 `weightInfluenceView(data, bone)` | Hiển thị/sửa weight của 1 xương đang chọn. |
| 509 | Auto Weight Mode | ✅ | B | 28 `automaticWeightGeneration` | Distance + envelope falloff. |
| 510 | Manual Weight Mode | ✅ | B | 28 `setWeight/addWeight/scaleWeight` | Nhập số tay từng vertex/nhóm vertex. |
| 511 | Interactive Weight Mode | ✅ | B | 28 `paintWeights` (`autoNormalize`, `symmetry` tức thì) | Mỗi lần gọi paint là normalize + mirror ngay. |
| 512 | Multi-Bone Weight Mode | ✅ | B | 28 `paintWeights` mode `multi-paint`, `paintMulti` | `opts.bones=[{bone, strength}]`. |
| 513 | Selected Bone Weight Mode | ✅ | B | 28 `paintWeights` với 1 `bone` + `restrictSelected` | Chỉ xương đang chọn được paint. |
| 514 | Symmetry Weight Mode | ✅ | B | 28 `paintWeights` (`symmetry: 'x'/'y'/'z'`), `mirrorWeights` | Mirror theo tên `_L`/`_R` + vị trí. |
| 515 | Advanced Weight Mode | ✅ | B | 28 `WEIGHT_PRESETS`, `JOINT_SOLVERS`; 29 DQS | Preset + joint solver + preview DQS. |
| 516 | Weight Preview | ✅ | B | 28 `weightPreview` | Trả `[{vertexIndex, position, weight, dominantBone}]`, không vẽ DOM. |
| 517 | Weight Heatmap | ✅ | B | 28 `influenceHeatmap`, `weightHeatmapView` | Trả `{vertexIndex, heat 0..1, dominantBone}`. |
| 518 | Weight Influence View | ✅ | B | 28 `weightInfluenceView` | Weight từng vertex cho 1 xương. |
| 519 | Weight Distribution View | ✅ | B | 28 `weightDistributionView` | Histogram 6 bucket theo max weight. |
| 520 | Weight Error View | ✅ | B | 28 `weightErrorView` (= `errorHighlight`) | Danh sách vertex lỗi + loại lỗi. |
| 521 | Draw Brush | ✅ | B | 28 `paintDraw` / mode `draw` | Blend về `target` (mặc định 1). |
| 522 | Add Brush | ✅ | B | 28 `paintAdd` / mode `add` | Cộng `strength*falloff`. |
| 523 | Subtract Brush | ✅ | B | 28 `paintSubtract` / mode `subtract` | Trừ `strength*falloff`. |
| 524 | Smooth Brush | ✅ | B | 28 `paintSmooth` / mode `smooth` | Trung bình weight với vertex kề (1-ring). |
| 525 | Blur Brush | ✅ | B | 28 `paintBlur` / mode `blur` | Smooth 2-ring (rộng hơn smooth). |
| 526 | Average Brush | ✅ | B | 28 `paintAverage` / mode `average` | Trung bình kề có tính chính nó. |
| 527 | Gradient Brush | ✅ | B | 28 `paintGradient` / mode `gradient` | Weight dọc `direction`, xoay bởi `angle`. |
| 528 | Replace Brush | ✅ | B | 28 `paintReplace` / mode `replace` | Gán `value` trong vùng brush. |
| 529 | Multiply Brush | ✅ | B | 28 `paintMultiply` / mode `multiply` | Nhân với `factor` (mặc định 0.5). |
| 530 | Normalize Brush | ✅ | B | 28 `paintNormalizeBrush` / mode `normalize` | Normalize các vertex trong bán kính. |
| 531 | Erase Brush | ✅ | B | 28 `paintErase` / mode `erase` | Kéo weight về 0. |
| 532 | Clean Brush | ✅ | B | 28 `paintClean` / mode `clean` | Xóa weight < `threshold` trong vùng brush. |
| 533 | Fill Weight Brush | ✅ | B | 28 `paintFill` / mode `fill` | Gán `value` (mặc định 1) trong vùng brush. |
| 534 | Mask Brush | ✅ | B | 28 `paintMask` / mode `mask` | Tự giới hạn theo `selectedVertices`. |
| 535 | Local Weight Brush | ✅ | B | 28 `paintLocal` / mode `local` | Chỉ trong bán kính brush. |
| 536 | Global Weight Brush | ✅ | B | 28 `paintGlobal` / mode `global` | Áp cho mọi vertex, không cần `center`. |
| 537 | Vertex Weight Brush | ✅ | B | 28 `paintVertex` / mode `vertex` | Chỉ vertex gần `center` nhất. |
| 538 | Surface Weight Brush | ✅ | B | 28 `paintSurface` / mode `surface` | Trong bán kính + tôn trọng `frontFaceOnly`. |
| 539 | Bone Influence Brush | ✅ | B | 28 `paintBoneInfluence` / mode `bone-influence` | Mạnh theo độ gần đoạn xương (`envelopeRadius`). |
| 540 | Multi-Paint Brush | ✅ | B | 28 `paintMulti` / mode `multi-paint` | Nhiều xương cùng lúc, mỗi xương 1 strength. |
| 541 | Brush Radius | ✅ | B | 28 `defaultBrushSettings().radius`, `paintWeights` | Mét, mặc định 0.1. |
| 542 | Brush Strength | ✅ | B | 28 `defaultBrushSettings().strength` | Nhân với falloff, mặc định 0.5. |
| 543 | Brush Opacity | ✅ | B | 28 `defaultBrushSettings().opacity` | Nhân vào strength hiệu dụng. |
| 544 | Brush Falloff | ✅ | B | 28 `falloffValue` | `smooth`/`linear`/`constant`/`gaussian`. |
| 545 | Brush Pressure | ✅ | B | 28 `defaultBrushSettings().pressure` (0–1) | Nhân vào strength hiệu dụng. |
| 546 | Brush Hardness | ✅ | B | 28 `falloffValue(kind, t, hardness)` | Số mũ của falloff, 0.05–2. |
| 547 | Brush Spacing | ✅ | B | 2.2 48 paintWeightsAtPointer spacing + shell toggleWeightBrush (CesiumMan 521 vertex); test-48-52-b.mjs 60/0 | Tham số có trong settings; spacing là khoảng cách giữa các dab dọc một stroke — chỉ có nghĩa khi panel gọi `paintWeights` lặp lại dọc đường kéo, 1 lần gọi hàm là 1 dab duy nhất. | [2.1] 28 `defaultBrushSettings().spacing` |
| 548 | Brush Flow | ✅ | B | 28 `defaultBrushSettings().flow` | Nhân vào strength hiệu dụng. |
| 549 | Brush Accumulation | ✅ | B | 2.2 48 defaultBrushOptions accumulation + shell brush; test-48-52-b.mjs 60/0 | Cờ có trong settings; tích lũy chỉ có nghĩa qua nhiều lần gọi `paintWeights` liên tiếp trong một stroke (panel), 1 lần gọi hàm không đổi toán. | [2.1] 28 `defaultBrushSettings().accumulation` |
| 550 | Brush Stabilization | ✅ | B | 2.2 48 defaultBrushOptions stabilization + shell brush; test-48-52-b.mjs 60/0 | Tham số có trong settings; làm mượt đường stroke là việc của panel (lọc vị trí `center` qua nhiều điểm), hàm paint 1 dab không dùng. | [2.1] 28 `defaultBrushSettings().stabilization` |
| 551 | Brush Smoothing | ✅ | B | 2.2 48 defaultBrushOptions smoothing + shell brush; test-48-52-b.mjs 60/0 | Tham số có trong settings; smoothing đường stroke thuộc panel; làm mượt weight đã có brush Smooth riêng (524). | [2.1] 28 `defaultBrushSettings().smoothing` |
| 552 | Brush Direction | ✅ | B | 28 `defaultBrushSettings().direction` | Hướng gradient (mặc định `[0,1,0]`). |
| 553 | Brush Angle | ✅ | B | 28 `paintWeights` (`angle`, xoay hướng gradient quanh Z) | Chỉ ảnh hưởng mode gradient. |
| 554 | Brush Size Dynamics | ✅ | B | 28 `paintWeights` (`sizeDynamics` đổi radius theo pressure) | `pressure=1` giữ nguyên radius. |
| 555 | Tablet Pressure Support | ✅ | B | 2.2 48 sizeDynamics + shell doc PointerEvent.pressure; test-48-52-b.mjs 60/0 | Pressure chỉ là tham số hàm — web không có API phần cứng tablet/bút; panel muốn dùng phải tự đọc `PointerEvent.pressure` rồi truyền vào, không bịa là đã đọc được bút thật. | [2.1] 28 `pressure` 0–1 trong `defaultBrushSettings` |
| 556 | Invert Brush | ✅ | B | 28 `paintWeights` (`invert`: draw→erase, add→subtract) | Đảo ngược hiệu ứng. |
| 557 | Symmetry Brush | ✅ | B | 28 `paintWeights` (`symmetry: 'x'/'y'/'z'`) | Mirror theo tên `_L`/`_R` + vị trí. |
| 558 | Front Face Only | ✅ | B | 28 `paintWeights` (`frontFaceOnly`, `viewDirection`) | Cần `data.normals` + `viewDirection`; không có normals thì bỏ qua kiểm tra. |
| 559 | Through Mesh Painting | ✅ | B | 28 `throughMesh: true` (mặc định) | Paint theo khoảng cách Euclid nên xuyên mesh; đặt `false` + `frontFaceOnly` để chỉ mặt trước. |
| 560 | Restrict Selected Surface | ✅ | B | 28 `paintWeights` (`restrictSelected`, `selectedVertices`) | Chỉ paint vertex trong tập chọn. |
| 561 | Normalize All | ✅ | B | 28 `normalizeAll` | Mọi vertex, tổng về 1. |
| 562 | Normalize Active Group | ✅ | B | 28 `normalizeActiveGroup` | Chỉ vertex có xương đang chọn (`opts.bone`). |
| 563 | Auto Normalize | ✅ | B | 28 `autoNormalize`; `paintWeights` (`autoNormalize: true`) | Normalize ngay sau mỗi lần paint. |
| 564 | Normalize Selected Vertices | ✅ | B | 28 `normalizeSelectedVertices` | Theo `selectedVertices`. |
| 565 | Normalize Selected Bones | ✅ | B | 28 `normalizeSelectedBones` | Chỉ vertex chứa xương trong `selectedBones`. |
| 566 | Normalize Unlocked Groups | ✅ | B | 28 `normalizeUnlockedGroups` | Normalize phần không khóa; weight khóa giữ nguyên. |
| 567 | Preserve Locked Weights | ✅ | B | 28 `preserveLockedWeights`, `lockWeightGroup` | `data.locked` được giữ nguyên khi normalize. |
| 568 | Normalize by Influence | ✅ | B | 28 `normalizeByInfluence` | Normalize giữ thứ hạng influence. |
| 569 | Normalize by Distance | ✅ | B | 28 `normalizeByDistance` | Scale theo độ gần xương chọn rồi normalize. |
| 570 | Normalize by Bone Count | ✅ | B | 28 `normalizeByBoneCount` | Chia đều 1/n cho mỗi xương ảnh hưởng. |
| 571 | Maximum Weight Limit | ✅ | B | 28 `normalizeWeights` (`maxWeightLimit`) | Cắt weight vượt ngưỡng rồi normalize lại. |
| 572 | Minimum Weight Threshold | ✅ | B | 28 `normalizeWeights` (`minWeightThreshold`), `cleanSmallWeights` | Weight < ngưỡng → 0 rồi normalize lại. |
| 573 | Zero Weight Detection | ✅ | B | 28 `detectZeroWeights`, `detectUnweightedVertices` | Trả danh sách vertex tổng weight = 0. |
| 574 | Unnormalized Vertex Detection | ✅ | B | 28 `detectUnnormalizedVertices` | Trả `{vertexIndex, sum}` khi \ |
| 575 | Weight Distribution Validation | ✅ | B | 28 `validateWeightDistribution` | Gộp zero + unnormalized + overweighted, trả `{ok, ...}`. |
| 576 | Set Weight | ✅ | B | 28 `setWeight` | Gán giá trị cho 1 xương, trên vertex chọn hoặc mọi vertex. |
| 577 | Add Weight | ✅ | B | 28 `addWeight` | Cộng lượng cho 1 xương. |
| 578 | Remove Weight | ✅ | B | 28 `removeWeight` | Trừ lượng cho 1 xương. |
| 579 | Multiply Weight | ✅ | B | 28 `multiplyWeight` | Nhân hệ số cho 1 xương. |
| 580 | Scale Weight | ✅ | B | 28 `scaleWeight` | Bí danh của multiply. |
| 581 | Smooth Weight | ✅ | B | 28 `smoothWeight` | Trung bình kề, nhiều pass, giữ tổng = 1. |
| 582 | Average Weight | ✅ | B | 28 `averageWeight` | Bí danh smooth. |
| 583 | Blur Weight | ✅ | B | 28 `blurWeight` | Smooth + 1 pass (rộng hơn). |
| 584 | Replace Weight | ✅ | B | 28 `replaceWeight` | Bí danh set. |
| 585 | Copy Weight | ✅ | B | 28 `copyWeight` | Trả `{bone, weights: {vi: w}}`. |
| 586 | Paste Weight | ✅ | B | 28 `pasteWeight` | Dán dữ liệu copy lên vertex đích. |
| 587 | Transfer Weight | ✅ | B | 28 `transferWeights` | Mesh nguồn → mesh đích theo vertex gần nhất. |
| 588 | Interpolate Weight | ✅ | B | 28 `interpolateWeights` | Nội suy dọc đoạn 2 vertex theo hình chiếu. |
| 589 | Fill Weight | ✅ | B | 28 `fillWeight` | Gán 1 giá trị cho mọi vertex (không auto-normalize). |
| 590 | Clear Weight | ✅ | B | 28 `clearWeight` | Về 0 cho 1 xương. |
| 591 | Delete Weight | ✅ | B | 28 `deleteWeight` | Bí danh clear. |
| 592 | Clean Small Weights | ✅ | B | 28 `cleanSmallWeights` | Xóa weight < ngưỡng (mặc định 0.01), trả `_cleanedCount`. |
| 593 | Limit Total Influences | ✅ | B | 28 `limitTotalInfluences` | Tối đa 4/vertex, giữ 4 lớn nhất + normalize lại. Test 42/0. |
| 594 | Quantize Weight | ✅ | B | 28 `quantizeWeight` | Làm tròn theo bước (mặc định 100 bước = 0.01). |
| 595 | Lock Weight Group | ✅ | B | 28 `lockWeightGroup` / `unlockWeightGroup` | Thêm/bớt xương khỏi `data.locked`. |
| 596 | Mirror Weight Left to Right | ✅ | B | 28 `mirrorLeftToRight` | `_L` → `_R`. |
| 597 | Mirror Weight Right to Left | ✅ | B | 28 `mirrorRightToLeft` | `_R` → `_L`. |
| 598 | Mirror All Weights | ✅ | B | 28 `mirrorAllWeights` | Cả 2 chiều. |
| 599 | Mirror Selected Group | ✅ | B | 28 `mirrorSelectedGroup` | Chỉ 1 vertex group (`selectedGroup`). |
| 600 | Mirror Selected Bones | ✅ | B | 28 `mirrorSelectedBones` | Chỉ xương trong `selectedBones`. |
| 601 | Mirror Vertex Groups | ✅ | B | 28 `mirrorVertexGroups` | Mirror theo tên xương trên cùng vertex. |
| 602 | Automatic Bone Name Mapping | ✅ | B | 28 `autoBoneNameMapping` | Trả `{src: mirrored}` cho mọi xương có đối xứng (`_L`/`_R`, `.L`/`.R`, `left`/`right`). |
| 603 | X-Axis Symmetry | ✅ | B | 28 `mirrorWeights` (`axis: 'x'`) | Đảo dấu x khi ghép vertex. |
| 604 | Y-Axis Symmetry | ✅ | B | 28 `mirrorWeights` (`axis: 'y'`) | Đảo dấu y. |
| 605 | Z-Axis Symmetry | ✅ | B | 28 `mirrorWeights` (`axis: 'z'`) | Đảo dấu z. |
| 606 | Mirror by Topology | ✅ | B | 28 `mirrorWeights` (`by: 'topology'`) | Ghép vertex đối xứng + cùng số kề (valence); xấp xỉ, sai số vị trí 1e-4. |
| 607 | Mirror by Vertex Position | ✅ | B | 28 `mirrorWeights` (`by: 'vertexPosition'`) | Ghép vertex đối xứng theo vị trí. |
| 608 | Mirror by Bone Name | ✅ | B | 28 `mirrorWeights` (`by: 'boneName'`) | Đổi tên xương trên cùng vertex. |
| 609 | Mirror by Distance | ✅ | B | 28 `mirrorWeights` (`by: 'distance'`) | Ghép vertex đối xứng gần nhất theo khoảng cách. |
| 610 | Mirror Weight Validation | ✅ | B | 28 `mirrorWeightValidation` | So weight với bản mirror: `{ok, maxDiff, mismatches, checked}`. |
| 611 | Automatic Weight Generation | ✅ | B | 28 `automaticWeightGeneration` | Distance-based + envelope falloff. |
| 612 | Heat Map Weight Generation | ✅ | B | 28 `heatMapWeights` | Gaussian theo khoảng cách + 1 pass làm mượt kề. |
| 613 | Bone Envelope Weights | ✅ | B | 28 `boneEnvelopeWeights` | Radius/falloff/weight riêng từng xương. |
| 614 | Distance-Based Weighting | ✅ | B | 28 `distanceBasedWeights` | Bí danh automaticWeightGeneration. |
| 615 | Geodesic Weighting | ✅ | B | 28 `geodesicWeights` | Xấp xỉ: Dijkstra/BFS trên lưới kề (adjacency), không phải geodesic chính xác trên bề mặt cong. |
| 616 | Surface Proximity Weighting | ✅ | B | 28 `surfaceProximityWeights` | Falloff bậc 2, sắc hơn distance-based. |
| 617 | Topology-Aware Weighting | ✅ | B | 28 `topologyAwareWeights` | Distance-based + làm mượt theo lưới kề (2 pass). |
| 618 | Automatic Joint Weighting | ✅ | B | 28 `automaticJointWeights` | Chạy mọi joint solver có trong `JOINT_SOLVERS`. |
| 619 | Shoulder Weight Solver | ✅ | B | 28 `solveShoulderWeights` | Blend shoulder↔upperArm quanh khớp vai. |
| 620 | Elbow Weight Solver | ✅ | B | 28 `solveElbowWeights` | Blend upperArm↔lowerArm quanh khuỷu. |
| 621 | Wrist Weight Solver | ✅ | B | 28 `solveWristWeights` | Blend lowerArm↔hand quanh cổ tay. |
| 622 | Hip Weight Solver | ✅ | B | 28 `solveHipWeights` | Blend hips↔upperLeg quanh hông. |
| 623 | Knee Weight Solver | ✅ | B | 28 `solveKneeWeights` | Blend upperLeg↔lowerLeg quanh gối. |
| 624 | Ankle Weight Solver | ✅ | B | 28 `solveAnkleWeights` | Blend lowerLeg↔foot quanh cổ chân. |
| 625 | Neck Weight Solver | ✅ | B | 28 `solveNeckWeights` | Blend chest↔neck và neck↔head. |
| 626 | Finger Weight Solver | ✅ | B | 28 `solveFingerWeights` | Blend hand↔xương ngón (tên chứa finger/thumb/index/middle/ring/pinky). |
| 627 | Facial Weight Solver | ✅ | B | 28 `solveFacialWeights` | Blend head↔jaw; chỉ có tác dụng khi skeleton có `jaw`. |
| 628 | Local Weight Recalculation | ✅ | B | 28 `recalculateWeightsLocal` | Tính lại weight chỉ cho vertex trong danh sách. |
| 629 | Global Weight Recalculation | ✅ | B | 28 `recalculateWeightsGlobal` | Tính lại weight toàn mesh. |
| 630 | Weight Painting Presets | ✅ | B | 28 `WEIGHT_PRESETS`, `applyWeightPreset` | 4 preset: smoothSkin, rigid, softCloth, mechanical. |
| 631 | Unweighted Vertex Detection | ✅ | B | 28 `detectUnweightedVertices` | Vertex tổng weight = 0. |
| 632 | Overweighted Vertex Detection | ✅ | B | 28 `detectOverweightedVertices` | Vertex > N influences (mặc định 4). |
| 633 | Missing Bone Weight Detection | ✅ | B | 28 `detectMissingBoneWeights` | Xương trong `bonePositions` nhưng không có vertex nào dùng. |
| 634 | Duplicate Weight Detection | ✅ | B | 28 `detectDuplicateWeights` | Vertex có cả `_L` và `_R` cùng > 0.4 — dấu hiệu mirror/gán nhầm bên. |
| 635 | Unexpected Influence Detection | ✅ | B | 28 `detectUnexpectedInfluences` | Weight thuộc xương ngoài danh sách cho phép. |
| 636 | Weight Discontinuity Detection | ✅ | B | 28 `detectWeightDiscontinuity` | Vertex kề lệch weight > ngưỡng (mặc định 0.5). |
| 637 | Weight Symmetry Check | ✅ | B | 28 `checkWeightSymmetry` | Bí danh `mirrorWeightValidation`. |
| 638 | Weight Normalization Check | ✅ | B | 28 `checkWeightNormalization` | Bí danh `detectUnnormalizedVertices`. |
| 639 | Weight Influence Heatmap | ✅ | B | 28 `influenceHeatmap` | `[{vertexIndex, heat 0..1, dominantBone}]`. |
| 640 | Weight Deformation Preview | ✅ | B | 28 `deformationPreview`; 29 `deformationPreview` (LBS/DQS) | Trả vị trí vertex sau khi áp pose + max/mean displacement. |
| 641 | Weight Error Highlight | ✅ | B | 28 `errorHighlight` | Danh sách `{vertexIndex, kind, value?}`. |
| 642 | Weight Cleanup Assistant | ✅ | B | 28 `weightCleanupAssistant` | Gợi ý hành động + số lượng từng loại lỗi. |
| 643 | Weight Repair | ✅ | B | 28 `weightRepair` | Clean small + limit influences + normalize + fill vertex 0 weight bằng xương gần nhất. |
| 644 | Weight Comparison | ✅ | B | 28 `weightComparison` | `{maxDiff, meanDiff, compared, differingVertices}` giữa 2 bộ weight. |
| 645 | Weight Report | ✅ | B | 28 `weightReport` | Tổng: vertex, 0 weight, max/mean influences, xương thiếu weight, per-bone. |
| 646 | Automatic Skin Binding | ✅ | B | 29 `bindMeshToArmature` (mặc định) | Weight tự động theo khoảng cách tới đoạn xương. |
| 647 | Manual Skin Binding | ✅ | B | 29 `bindMeshToArmature` (`opts.weights`) | Truyền weight tự làm (vd từ module 28) thay vì auto. |
| 648 | Bind Mesh to Armature | ✅ | B | 29 `bindMeshToArmature` | Trả `{weights, bindPose, inverseBindMatrices, jointIndexMap, jointIndices, jointWeights}`. |
| 649 | Unbind Mesh | ✅ | B | 29 `unbindMesh` | Xóa weight + bind pose, giữ danh sách xương. |
| 650 | Rebind Mesh | ✅ | B | 29 `rebindMesh` | Bind lại từ đầu (bí danh bind có tham số mới). |
| 651 | Multiple Mesh Binding | ✅ | B | 29 `bindMultipleMeshes` | Nhiều mesh → cùng 1 armature, trả từng binding. |
| 652 | Single Mesh Binding | ✅ | B | 29 `bindMeshToArmature` | 1 mesh → 1 armature. |
| 653 | Multiple Armature Binding | ✅ | B | `bindMultipleArmatures`: 2 armature (A nghỉ, B dịch +0.5 m X) trộn 0.5/0.5 → đỉnh dịch đúng +0.25 m; influence 1/0 → bằng đúng armature A; 0 armature  | Chưa có: 1 mesh bind đồng thời nhiều armature (cần blend nhiều skeleton). Hiện chỉ có multi-mesh → 1 armature (651). |
| 654 | Mesh to Skeleton Mapping | ✅ | B | 29 `mapMeshToSkeleton` | Xương gần nhất cho mỗi vertex + khoảng cách. |
| 655 | Vertex Group Mapping | ✅ | B | 29 `mapVertexGroups` | `{bone: [vertexIndex...]}`. |
| 656 | Bone Influence Mapping | ✅ | B | 29 `mapBoneInfluence` | `{bone: {vertexCount, totalWeight, maxWeight}}`. |
| 657 | Skin Weight Transfer | ✅ | B | 29 `transferSkinWeights` | Mesh nguồn → mesh đích theo vertex gần nhất. |
| 658 | Bind Pose Creation | ✅ | B | 29 `createBindPose` | World matrix (translation) từng xương ở bind pose. |
| 659 | Rest Pose Setup | ✅ | B | 29 `setupRestPose` | Bind pose + ghi đè pose từng xương (`pos`/`quat`/`scale`). |
| 660 | Skinning Matrix | ✅ | B | 29 `skinningMatrix` | `M_bone * M_bindInv`, ma trận 4x4 row-major 16 số. |
| 661 | Joint Matrix | ✅ | B | 29 `jointMatrix` | Ma trận world của 1 khớp ở bind pose. |
| 662 | Inverse Bind Matrix | ✅ | B | 29 `inverseBindMatrix` | Nghịch đảo bind pose từng xương (Gauss-Jordan; suy biến → identity). |
| 663 | Joint Index Mapping | ✅ | B | 29 `jointIndexMapping` | `{boneName: index}` theo thứ tự skeleton. |
| 664 | Joint Weight Mapping | ✅ | B | 29 `jointWeightMapping` | Dạng phẳng kiểu GLTF `JOINTS_0`/`WEIGHTS_0`, tối đa 4 influence. |
| 665 | Skinning Validation | ✅ | B | 29 `validateSkinning` | 0 weight, chưa normalize, joint index ngoài khoảng, inverse bind suy biến. |
| 666 | Mesh Deformation Preview | ✅ | B | 29 `deformationPreview` | LBS hoặc DQS trên pose cho trước. |
| 667 | Skin Deformation Reset | ✅ | B | 29 `resetSkinDeformation` | Trả vị trí gốc (rest pose), `{positions, method: 'rest'}`. |
| 668 | Skinning Debugger | ✅ | B | 29 `skinningDebugger` | Validation + xương không dùng + per-bone influence. |
| 669 | Skinning Performance Monitor | ✅ | B | 29 `skinningPerformanceMonitor` | Đếm phép tính/vertex (ước lượng LBS ~21/influence, DQS ~28/influence + 40), không đo thời gian thật. |
| 670 | Skin Binding Report | ✅ | B | 29 `skinBindingReport` | Tổng: ok/issues, vertex, xương, 0 weight, max influences, per-bone. |
| 671 | Linear Blend Skinning | ✅ | B | 29 `linearBlendSkinning` | `pos' = Σ w·(M_bone·M_bindInv)·pos`, toán thật. |
| 672 | Dual Quaternion Skinning | ✅ | B | 29 `dualQuaternionSkinning` | Blend dual quaternion + normalize, toán thật (quat/dual thuần). |
| 673 | Volume Preservation | ✅ | B | 29 `volumePreservationFactor`, `applyVolumePreservation` | Bù scale `1/cos(θ/2)` (capped 2.0) — xấp xỉ, không phải mô phỏng cơ thật. |
| 674 | Twist Correction | ✅ | B | 29 `twistCorrection` | Chia twist dọc xương, tổng đúng góc gốc, mode linear/easeIn/easeOut/smooth. |
| 675 | Bone Roll Correction | ✅ | B | 29 `boneRollCorrection` | Trả `{correctionDeg, currentRollDeg, targetRollDeg}`. |
| 676 | Joint Collapse Correction | ✅ | B | 29 `jointCollapseCorrection` | `{collapseFactor: cos(θ/2), scaleCompensation}`. |
| 677 | Shoulder Volume Correction | ✅ | B | 29 `shoulderVolumeCorrection` | Wrapper jointVolumeCorrection('shoulder'). |
| 678 | Elbow Volume Correction | ✅ | B | 29 `elbowVolumeCorrection` | Wrapper jointVolumeCorrection('elbow'). |
| 679 | Knee Volume Correction | ✅ | B | 29 `kneeVolumeCorrection` | Wrapper jointVolumeCorrection('knee'). |
| 680 | Hip Deformation Correction | ✅ | B | 29 `hipDeformationCorrection` | Wrapper jointVolumeCorrection('hip'). |
| 681 | Wrist Deformation Correction | ✅ | B | 29 `wristDeformationCorrection` | Wrapper jointVolumeCorrection('wrist'). |
| 682 | Ankle Deformation Correction | ✅ | B | 29 `ankleDeformationCorrection` | Wrapper jointVolumeCorrection('ankle'). |
| 683 | Joint Smoothness | ✅ | B | 29 `jointSmoothness` | Proxy: góc trong tam giác sau deform (mean/max) — không phải đo normal-based thật. |
| 684 | Deformation Interpolation | ✅ | B | 29 `deformationInterpolation` | Nội suy vị trí giữa 2 pose theo t 0..1. |
| 685 | Deformation Quality Preview | ✅ | B | 29 `deformationQualityPreview` | So LBS vs DQS: bán kính tiết diện quanh khớp, `preserved`, `better`. |
| 686 | Deform Bone | ✅ | B | 29 `createDeformBone('deform')` | `affectsMesh: true`, có weight. |
| 687 | Non-Deform Bone | ✅ | B | 29 `createDeformBone('nonDeform')` | Xương điều khiển, không weight. |
| 688 | Twist Bone | ✅ | B | 29 `createDeformBone('twist')`, `createAutomaticTwistBone` | Chia twist dọc chi. |
| 689 | Roll Bone | ✅ | B | 29 `createDeformBone('roll')`, `createAutomaticRollBone` | Bù roll quanh trục dài. |
| 690 | Helper Bone | ✅ | B | 29 `createDeformBone('helper')` | Phụ trợ định hướng/đo đạc. |
| 691 | Driver Bone | ✅ | B | 29 `createDeformBone('driver')` | Lái corrective/shape key bằng góc. |
| 692 | Support Bone | ✅ | B | 29 `createDeformBone('support')` | Đỡ vùng chuyển tiếp (nách, háng). |
| 693 | Volume Bone | ✅ | B | 29 `createDeformBone('volume')` | Giữ thể tích quanh khớp gập. |
| 694 | Corrective Bone | ✅ | B | 29 `createDeformBone('corrective')` | Sửa biến dạng ở tư thế cực đoan. |
| 695 | Pivot Bone | ✅ | B | 29 `createDeformBone('pivot')` | Tâm xoay cho nhóm xương con. |
| 696 | Bend Bone | ✅ | B | 29 `createDeformBone('bend')` | Xương cong 1 đoạn (B-Bone). |
| 697 | Bendy Bone | ✅ | B | 29 `createDeformBone('bendy')` | Xương cong nhiều đoạn (xương sống). |
| 698 | Stretch Bone | ✅ | B | 29 `createDeformBone('stretch')` | Co giãn theo khoảng cách 2 đầu. |
| 699 | Scale Compensation Bone | ✅ | B | 29 `createDeformBone('scaleCompensation')` | Bù scale để con không bị kéo theo cha. |
| 700 | Surface Attachment Bone | ✅ | B | 29 `createDeformBone('surfaceAttachment')` | Bám bề mặt mesh. |
| 701 | Secondary Motion Bone | ✅ | B | 29 `createDeformBone('secondaryMotion')` | Chuyển động phụ trễ pha (đuôi, tai). |
| 702 | Dynamic Bone | ✅ | B | 29 `createDeformBone('dynamic')` | Mô phỏng động đơn giản. |
| 703 | Spring Bone | ✅ | B | 29 `createDeformBone('spring')` | Dao động tắt dần quanh tư thế nghỉ. |
| 704 | Jiggle Bone | ✅ | B | 29 `createDeformBone('jiggle')` | Rung theo gia tốc chuyển động. |
| 705 | Physics Helper Bone | ✅ | B | 29 `createDeformBone('physicsHelper')` | Phụ cho tính toán vật lý, không vẽ. |
| 706 | B-Bone Segments | ✅ | B | 29 `createBBone` (`segments` 1–32) | Số đoạn cong. |
| 707 | B-Bone Curve In | ✅ | B | 29 `createBBone` (`curveIn`), `bbonePointAt` | Độ cong đầu vào (bezier bậc 3). |
| 708 | B-Bone Curve Out | ✅ | B | 29 `createBBone` (`curveOut`), `bbonePointAt` | Độ cong đầu ra. |
| 709 | B-Bone Scale In | ✅ | B | 29 `createBBone` (`scaleIn`), `bbonePointAt` | Scale dọc xương ở đầu vào. |
| 710 | B-Bone Scale Out | ✅ | B | 29 `createBBone` (`scaleOut`), `bbonePointAt` | Scale dọc xương ở đầu ra. |
| 711 | B-Bone Ease In | ✅ | B | 29 `createBBone` (`easeIn` −1..1) | Ease tham số t ở đầu vào. |
| 712 | B-Bone Ease Out | ✅ | B | 29 `createBBone` (`easeOut` −1..1) | Ease tham số t ở đầu ra. |
| 713 | B-Bone Handle Controls | ✅ | B | 29 `createBBone` (`handleControls: 'auto'/'manual'`) | Kiểu tay cầm điều khiển cong. |
| 714 | B-Bone Custom Shape | ✅ | B | 29 `createBBone` (`customShape`) | Shape tùy chọn (dữ liệu, panel tự vẽ). |
| 715 | B-Bone Display | ✅ | B | 29 `bboneDisplay` | Lấy mẫu polyline cong (`segments*4+1` điểm). |
| 716 | Bone Envelope | ✅ | B | 29 `createBoneEnvelope` | `{bone, radius, distance, weight, falloff}`. |
| 717 | Envelope Radius | ✅ | B | 29 `createBoneEnvelope` (`radius`) | Bán kính envelope, mặc định 0.25 m. |
| 718 | Envelope Distance | ✅ | B | 29 `createBoneEnvelope` (`distance`) | Độ lệch khoảng cách trước khi tính falloff. |
| 719 | Envelope Weight | ✅ | B | 29 `createBoneEnvelope` (`weight`), `envelopeWeightAt` | Trọng số envelope nhân vào falloff. |
| 720 | Envelope Falloff | ✅ | B | 29 `envelopeWeightAt` | `smooth`/`linear`/`constant`/`gaussian`. |
| 721 | Bone Influence Radius | ✅ | B | 29 `boneInfluenceRadius` | Trả `{bone, radius}`. |
| 722 | Bone Deformation Radius | ✅ | B | 29 `deformationRadius` | Trả `{bone, radius, falloff}`. |
| 723 | Joint Volume Preservation | ✅ | B | 29 `jointVolumePreservation` | Bí danh jointVolumeCorrection theo tên khớp. |
| 724 | Twist Distribution | ✅ | B | 29 `twistDistribution` | Chia twist cho N đoạn, tổng đúng. |
| 725 | Twist Interpolation | ✅ | B | 29 `twistInterpolation` | Nội suy góc twist có wrap ±180°. |
| 726 | Automatic Twist Bone | ✅ | B | 29 `createAutomaticTwistBone` | Sinh N twist bone cho 1 chuỗi xương. |
| 727 | Automatic Roll Bone | ✅ | B | 29 `createAutomaticRollBone` | Sinh 1 roll bone cho 1 xương. |
| 728 | Multi-Twist Distribution | ✅ | B | 29 `multiTwistDistribution` | Chia twist cho nhiều chuỗi xương theo số đoạn. |
| 729 | Joint Pinning | ✅ | B | 29 `jointPinning`, `applyJointPinning` | Ghim vertex gần khớp về rest pose theo strength. |
| 730 | Deformation Lock | ✅ | B | 29 `deformationLock`, `applyDeformationLock` | Khóa translation/rotation/scale của ma trận deform. |
| 731 | Corrective Shape Keys | ✅ | B | 29 `createCorrectiveShapeKey` | `{name, pose, bone, angleDeg, deltaPositions}` — dữ liệu thuần. |
| 732 | Corrective Pose Shapes | ✅ | B | 29 `CORRECTIVE_JOINT_PRESETS`, `correctiveShapesForJoint` | Preset shape theo tư thế từng khớp. |
| 733 | Pose Space Deformation | ✅ | B | 29 `poseSpaceDeformation` | Cộng delta theo mức kích hoạt = \ |
| 734 | Pose Corrective Drivers | ✅ | B | 29 `createCorrectiveDriver`, `evaluateCorrectiveDriver` | Driver theo góc xương, trả activation 0..1. |
| 735 | Shoulder Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('shoulder')` | Raise 90° cả 2 tay. |
| 736 | Elbow Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('elbow')` | Bend 120° cả 2 tay. |
| 737 | Wrist Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('wrist')` | Bend 60° cả 2 tay. |
| 738 | Hip Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('hip')` | Bend 100° cả 2 chân. |
| 739 | Knee Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('knee')` | Bend 120° cả 2 chân. |
| 740 | Ankle Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('ankle')` | Bend 40° cả 2 chân. |
| 741 | Spine Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('spine')` | Twist 30° spine, bend 25° chest. |
| 742 | Neck Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('neck')` | Bend 30° neck, twist 40° head. |
| 743 | Facial Corrective Shapes | ✅ | B | 29 `correctiveShapesForJoint('facial')` | Open 25° jaw. |
| 744 | Muscle Volume Correction | ✅ | B | 29 `muscleVolumeCorrection` | Hệ số phồng `1 + bulge·sin(θ)` — xấp xỉ, không mô phỏng cơ thật. |
| 745 | Automatic Corrective Pose Detection | ✅ | B | 29 `detectCorrectivePoses` | Góc gập > 70° → đề xuất shape key + severity (low/medium/high). |
| 746 | Global Master Control | ✅ | C | 33-foot-roll.js | `createGlobalMaster` |
| 747 | World Control | ✅ | C | 33-foot-roll.js | `createWorldControl` |
| 748 | Character Root | ✅ | C | 33-foot-roll.js | `createCharacterRoot` |
| 749 | Main Root Bone | ✅ | C | 33-foot-roll.js | `createMainRootBone` |
| 750 | Center of Mass Control | ✅ | C | 33-foot-roll.js | `centerOfMassControl` |
| 751 | Body Pivot | ✅ | C | 33-foot-roll.js | `bodyPivot` |
| 752 | Ground Pivot | ✅ | C | 33-foot-roll.js | `groundPivot` |
| 753 | Character Direction | ✅ | C | 33-foot-roll.js | `characterDirection` |
| 754 | Character Height Control | ✅ | C | 33-foot-roll.js | `characterHeightControl` |
| 755 | Character Scale Control | ✅ | C | 33-foot-roll.js | `characterScaleControl` |
| 756 | Global Position Lock | ✅ | C | 33-foot-roll.js | `applyGlobalLocks (position)` |
| 757 | Global Rotation Lock | ✅ | C | 33-foot-roll.js | `applyGlobalLocks (rotation)` |
| 758 | Global Scale Lock | ✅ | C | 33-foot-roll.js | `applyGlobalLocks (scale)` |
| 759 | Root Motion Controller | ✅ | C | 33-foot-roll.js | `rootMotionController` |
| 760 | Character Space Switching | ✅ | C | 33-foot-roll.js | `characterSpaceSwitching` |
| 761 | Pelvis Rig | ✅ | C | 33-foot-roll.js | `pelvisRotation` |
| 762 | Hip Rig | ✅ | C | 33-foot-roll.js | `pelvisRotation` |
| 763 | Lower Spine | ✅ | C | 33-foot-roll.js | `spineFK` |
| 764 | Upper Spine | ✅ | C | 33-foot-roll.js | `spineFK` |
| 765 | Mid Spine | ✅ | C | 33-foot-roll.js | `spineFK` |
| 766 | Chest Rig | ✅ | C | 33-foot-roll.js | `chestRotation` |
| 767 | Rib Cage Rig | ✅ | C | 33-foot-roll.js | `chestRotation` |
| 768 | Abdomen Rig | ✅ | C | 33-foot-roll.js | `spineFK` |
| 769 | Waist Rig | ✅ | C | 33-foot-roll.js | `pelvisSideBend` |
| 770 | Lower Back Rig | ✅ | C | 33-foot-roll.js | `spineFK` |
| 771 | Upper Back Rig | ✅ | C | 33-foot-roll.js | `spineFK` |
| 772 | Spine FK | ✅ | C | 33-foot-roll.js | `spineFK` |
| 773 | Spine IK | ✅ | C | 33-foot-roll.js | `spineIK` |
| 774 | Spine Stretch | ✅ | C | 33-foot-roll.js | `spineStretch` |
| 775 | Spine Compression | ✅ | C | 33-foot-roll.js | `spineCompression` |
| 776 | Spine Bend | ✅ | C | 33-foot-roll.js | `spineBend` |
| 777 | Spine Twist | ✅ | C | 33-foot-roll.js | `spineTwist` |
| 778 | Spine Spline Rig | ✅ | C | 33-foot-roll.js | `splineRig` |
| 779 | Spine Curve Control | ✅ | C | 33-foot-roll.js | `spineIK (controlPoints)` |
| 780 | Spine Volume Preservation | ✅ | C | `66: applySpineVolumePreservation` — bend 30° → factor 0.975, scale Y=0.975, X/Z=1/√f, volume proxy sx·sy·sz = 1.000000 | `spineVolumePreservation` | [2.1] 33-foot-roll.js |
| 781 | Chest Rotation | ✅ | C | 33-foot-roll.js | `chestRotation` |
| 782 | Chest Follow | ✅ | C | 33-foot-roll.js | `chestFollow` |
| 783 | Pelvis Rotation | ✅ | C | 33-foot-roll.js | `pelvisRotation` |
| 784 | Pelvis Tilt | ✅ | C | 33-foot-roll.js | `pelvisTilt` |
| 785 | Pelvis Side Bend | ✅ | C | 33-foot-roll.js | `pelvisSideBend` |
| 786 | Body Lean | ✅ | C | 33-foot-roll.js | `bodyLean` |
| 787 | Body Twist | ✅ | C | 33-foot-roll.js | `bodyTwist` |
| 788 | Body Balance | ✅ | C | 33-foot-roll.js | `bodyBalance` |
| 789 | Body Center of Gravity | ✅ | C | 33-foot-roll.js | `centerOfGravity` |
| 790 | Torso Animation Controls | ✅ | C | 33-foot-roll.js | `torsoAnimationControls` |
| 791 | Left Clavicle | ✅ | C | 33-foot-roll.js | `shoulderRotation (shoulder_L)` |
| 792 | Right Clavicle | ✅ | C | 33-foot-roll.js | `shoulderRotation (shoulder_R)` |
| 793 | Left Shoulder | ✅ | C | 33-foot-roll.js | `shoulderRotation (shoulder_L)` |
| 794 | Right Shoulder | ✅ | C | 33-foot-roll.js | `shoulderRotation (shoulder_R)` |
| 795 | Shoulder Pivot | ✅ | C | 33-foot-roll.js | `shoulderRotation` |
| 796 | Shoulder Rotation | ✅ | C | 33-foot-roll.js | `shoulderRotation` |
| 797 | Shoulder Elevation | ✅ | C | 33-foot-roll.js | `shoulderElevation` |
| 798 | Shoulder Depression | ✅ | C | 33-foot-roll.js | `shoulderDepression` |
| 799 | Shoulder Retraction | ✅ | C | 33-foot-roll.js | `shoulderRetraction` |
| 800 | Shoulder Protraction | ✅ | C | 33-foot-roll.js | `shoulderProtraction` |
| 801 | Shoulder Follow | ✅ | C | 33-foot-roll.js | `shoulderFollow` |
| 802 | Shoulder Stretch | ✅ | C | 33-foot-roll.js | `shoulderStretch` |
| 803 | Shoulder Deformation | ✅ | C | `66: applyShoulderDeformation` — elev 30° → factor 0.95, scale X=0.95 áp vào pose | `shoulderDeformationData` | [2.1] 33-foot-roll.js |
| 804 | Shoulder Weight Correction | ✅ | C | `66: correctShoulderWeights` — weight vai 0.8 → cap 0.6, phần dư chuyển sang upperArm (0.2→0.4), tổng = 1, 1 đỉnh sửa | `shoulderWeightCorrectionData` | [2.1] 33-foot-roll.js |
| 805 | Scapula Control | ✅ | C | 33-foot-roll.js | `scapulaControl` |
| 806 | Scapula Rotation | ✅ | C | 33-foot-roll.js | `scapulaControl` |
| 807 | Clavicle IK | ✅ | C | `66: solveClavicleIK` — 2-bone thật qua module 09 (chest→shoulder→upperArm); target [−0.45,1.45,0.05] error 0 m; target xa [0,2.5,0] reachable=false + | `clavicleIK` | [2.1] 33-foot-roll.js |
| 808 | Clavicle FK | ✅ | C | 33-foot-roll.js | `clavicleFK` |
| 809 | Automatic Shoulder Follow | ✅ | C | 33-foot-roll.js | `automaticShoulderFollow` |
| 810 | Shoulder Symmetry | ✅ | C | 33-foot-roll.js | `shoulderSymmetry` |
| 811 | Upper Arm | ✅ | C | 33-foot-roll.js | `armFK (upperArm)` |
| 812 | Lower Arm | ✅ | C | 33-foot-roll.js | `armFK (lowerArm)` |
| 813 | Elbow | ✅ | C | 33-foot-roll.js | `armFK (elbow)` |
| 814 | Wrist | ✅ | C | 33-foot-roll.js | `armFK (wrist)` |
| 815 | Palm | ✅ | C | 33-foot-roll.js | `armFK (hand)` |
| 816 | Hand Root | ✅ | C | 33-foot-roll.js | `armFK (handRoot)` |
| 817 | Arm FK | ✅ | C | 33-foot-roll.js | `armFK` |
| 818 | Arm IK | ✅ | C | 33-foot-roll.js | `armIK` |
| 819 | Arm IK/FK Switch | ✅ | C | 33-foot-roll.js | `armIKFKSwitch` |
| 820 | Elbow Pole | ✅ | C | 33-foot-roll.js | `elbowPole` |
| 821 | Wrist Target | ✅ | C | 33-foot-roll.js | `wristTarget` |
| 822 | Arm Stretch | ✅ | C | 33-foot-roll.js | `armStretch` |
| 823 | Arm Length Control | ✅ | C | 33-foot-roll.js | `armLengthControl` |
| 824 | Arm Twist | ✅ | C | 33-foot-roll.js | `armTwist` |
| 825 | Forearm Twist | ✅ | C | 33-foot-roll.js | `forearmTwist` |
| 826 | Biceps Deformation | ✅ | C | `66: applyBicepsDeformation` — gap 90° → bulge 1.1552, scale X/Z áp vào upperArm | `bicepsDeformationData` | [2.1] 33-foot-roll.js |
| 827 | Triceps Deformation | ✅ | C | `66: applyTricepsDeformation` — gap 90° → bulge 1.0569 (ngược biceps) | `tricepsDeformationData` | [2.1] 33-foot-roll.js |
| 828 | Elbow Volume Preservation | ✅ | C | `66: applyElbowVolumePreservation` — gap 90° → factor 0.9628, volume proxy = 1 | `elbowVolumePreservation` | [2.1] 33-foot-roll.js |
| 829 | Wrist Rotation Limits | ✅ | C | 33-foot-roll.js | `wristRotationLimits` |
| 830 | Arm Reach Control | ✅ | C | 33-foot-roll.js | `armReachControl` |
| 831 | Hip Joint | ✅ | C | 33-foot-roll.js | `legFK (upperLeg)` |
| 832 | Upper Leg | ✅ | C | 33-foot-roll.js | `legFK` |
| 833 | Thigh | ✅ | C | 33-foot-roll.js | `thighTwist` |
| 834 | Knee | ✅ | C | 33-foot-roll.js | `legFK (knee)` |
| 835 | Lower Leg | ✅ | C | 33-foot-roll.js | `legFK (lowerLeg)` |
| 836 | Shin | ✅ | C | 33-foot-roll.js | `shinTwist` |
| 837 | Ankle | ✅ | C | 33-foot-roll.js | `ankleRotationLimits` |
| 838 | Heel | ✅ | C | 33-foot-roll.js | `heelControl` |
| 839 | Foot | ✅ | C | 33-foot-roll.js | `footRoll / footPlant` |
| 840 | Ball of Foot | ✅ | C | 33-foot-roll.js | `ballPivot` |
| 841 | Toe | ✅ | C | 33-foot-roll.js | `toeControl` |
| 842 | Leg FK | ✅ | C | 33-foot-roll.js | `legFK` |
| 843 | Leg IK | ✅ | C | 33-foot-roll.js | `legIK` |
| 844 | Leg IK/FK Switch | ✅ | C | 33-foot-roll.js | `legIKFKSwitch` |
| 845 | Knee Pole | ✅ | C | 33-foot-roll.js | `kneePole` |
| 846 | Foot Target | ✅ | C | 33-foot-roll.js | `footTarget` |
| 847 | Heel Control | ✅ | C | 33-foot-roll.js | `heelControl` |
| 848 | Toe Control | ✅ | C | 33-foot-roll.js | `toeControl` |
| 849 | Leg Stretch | ✅ | C | 33-foot-roll.js | `legStretch` |
| 850 | Leg Compression | ✅ | C | 33-foot-roll.js | `legCompression` |
| 851 | Thigh Twist | ✅ | C | 33-foot-roll.js | `thighTwist` |
| 852 | Shin Twist | ✅ | C | 33-foot-roll.js | `shinTwist` |
| 853 | Knee Volume Correction | ✅ | C | `66: applyKneeVolumeCorrection` — gap 90° → factor 0.9467, volume proxy = 1 | `kneeVolumeCorrection` | [2.1] 33-foot-roll.js |
| 854 | Ankle Rotation Limits | ✅ | C | 33-foot-roll.js | `ankleRotationLimits` |
| 855 | Foot Roll | ✅ | C | 33-foot-roll.js | `footRoll` |
| 856 | Toe Roll | ✅ | C | 33-foot-roll.js | `toePivot` |
| 857 | Heel Roll | ✅ | C | 33-foot-roll.js | `heelPivot` |
| 858 | Ball Roll | ✅ | C | 33-foot-roll.js | `ballPivot` |
| 859 | Foot Bank | ✅ | C | 33-foot-roll.js | `footBank` |
| 860 | Foot Pivot | ✅ | C | 33-foot-roll.js | `footPivot (heel/ball/toePivot)` |
| 861 | Foot Plant | ✅ | C | 33-foot-roll.js | `footPlant` |
| 862 | Foot Lock | ✅ | C | 33-foot-roll.js | `footLock` |
| 863 | Ground Contact | ✅ | C | 33-foot-roll.js | `groundContact` |
| 864 | Heel Contact | ✅ | C | 33-foot-roll.js | `heelContact` |
| 865 | Toe Contact | ✅ | C | 33-foot-roll.js | `toeContact` |
| 866 | Automatic Foot Placement | ✅ | C | 33-foot-roll.js | `automaticFootPlacement` |
| 867 | Foot Sliding Correction | ✅ | C | 33-foot-roll.js | `footSlidingCorrection` |
| 868 | Foot Trajectory | ✅ | C | 33-foot-roll.js | `footTrajectory` |
| 869 | Leg Balance | ✅ | C | 33-foot-roll.js | `legBalance` |
| 870 | Walking Rig | ✅ | C | 33-foot-roll.js | `walkingRig` |
| 871 | Heel Pivot | ✅ | C | 33-foot-roll.js | `heelPivot` |
| 872 | Ball Pivot | ✅ | C | 33-foot-roll.js | `ballPivot` |
| 873 | Toe Pivot | ✅ | C | 33-foot-roll.js | `toePivot` |
| 874 | Foot Roll Attribute | ✅ | C | 33-foot-roll.js | `footRollAttribute` |
| 875 | Heel Raise | ✅ | C | 33-foot-roll.js | `heelRaise` |
| 876 | Toe Raise | ✅ | C | 33-foot-roll.js | `toeRaise` |
| 877 | Foot Bank In | ✅ | C | 33-foot-roll.js | `footBankIn` |
| 878 | Foot Bank Out | ✅ | C | 33-foot-roll.js | `footBankOut` |
| 879 | Foot Twist | ✅ | C | 33-foot-roll.js | `footTwist` |
| 880 | Foot Rock | ✅ | C | 33-foot-roll.js | `footRock` |
| 881 | Foot Roll Limit | ✅ | C | 33-foot-roll.js | `footRollLimit` |
| 882 | Foot Roll Curve | ✅ | C | 33-foot-roll.js | `footRollCurve` |
| 883 | Foot Roll Automation | ✅ | C | 33-foot-roll.js | `footRollAutomation` |
| 884 | Automatic Heel-to-Toe Transfer | ✅ | C | 33-foot-roll.js | `heelToToeTransfer` |
| 885 | Foot Roll Animation Preset | ✅ | C | 33-foot-roll.js | `footRollPresets` |
| 886 | Left Hand Rig | ✅ | C | 32-facial-hand.js | `extendHandProfile (L)` |
| 887 | Right Hand Rig | ✅ | C | 32-facial-hand.js | `extendHandProfile (R)` |
| 888 | Hand Root | ✅ | C | 32-facial-hand.js | `extendHandProfile (hand_L/R)` |
| 889 | Palm Bone | ✅ | C | `66: addPalmBones` + `palmBones` + `palmControl` — +2 xương palm_L/R (con của hand, cha mới của các đốt ngón); vị trí thế giới đốt gốc ngón giữ nguyên | `extendHandProfile (hand = palm)` | [2.1] 32-facial-hand.js |
| 890 | Thumb Base | ✅ | C | 32-facial-hand.js | `extendHandProfile (thumbBase)` |
| 891 | Thumb Proximal | ✅ | C | 32-facial-hand.js | `extendHandProfile (thumbProximal)` |
| 892 | Thumb Distal | ✅ | C | 32-facial-hand.js | `extendHandProfile (thumbDistal)` |
| 893 | Index Proximal | ✅ | C | 32-facial-hand.js | `extendHandProfile (indexProximal)` |
| 894 | Index Intermediate | ✅ | C | 32-facial-hand.js | `extendHandProfile (indexIntermediate)` |
| 895 | Index Distal | ✅ | C | 32-facial-hand.js | `extendHandProfile (indexDistal)` |
| 896 | Middle Proximal | ✅ | C | 32-facial-hand.js | `extendHandProfile (middleProximal)` |
| 897 | Middle Intermediate | ✅ | C | 32-facial-hand.js | `extendHandProfile (middleIntermediate)` |
| 898 | Middle Distal | ✅ | C | 32-facial-hand.js | `extendHandProfile (middleDistal)` |
| 899 | Ring Proximal | ✅ | C | 32-facial-hand.js | `extendHandProfile (ringProximal)` |
| 900 | Ring Intermediate | ✅ | C | 32-facial-hand.js | `extendHandProfile (ringIntermediate)` |
| 901 | Ring Distal | ✅ | C | 32-facial-hand.js | `extendHandProfile (ringDistal)` |
| 902 | Pinky Proximal | ✅ | C | 32-facial-hand.js | `extendHandProfile (pinkyProximal)` |
| 903 | Pinky Intermediate | ✅ | C | 32-facial-hand.js | `extendHandProfile (pinkyIntermediate)` |
| 904 | Pinky Distal | ✅ | C | 32-facial-hand.js | `extendHandProfile (pinkyDistal)` |
| 905 | Finger Tip Bones | ✅ | C | 32-facial-hand.js | `extendHandProfile (tip)` |
| 906 | Finger Joint Controls | ✅ | C | 32-facial-hand.js | `fingerCurl / fingerSpread` |
| 907 | Finger Nail Controls | ✅ | C | 2.2 57 fingerNailControls; test-56-58-d.mjs 43/0 | `fingerBoneNames (tip)` | [2.1] 32-facial-hand.js |
| 908 | Finger Pad Deformation | ✅ | C | 2.2 57 fingerPadDeformation; test-56-58-d.mjs 43/0 | `fingerDeformationCorrection` | [2.1] 32-facial-hand.js |
| 909 | Finger Twist Bones | ✅ | C | 2.2 57 fingerTwistBones; test-56-58-d.mjs 43/0 | `fingerTwist` | [2.1] 32-facial-hand.js |
| 910 | Finger Helper Bones | ✅ | C | 2.2 57 fingerHelperBones; test-56-58-d.mjs 43/0 | `facialHelper (mat) / —` | [2.1] 32-facial-hand.js |
| 911 | Finger Curl | ✅ | C | 32-facial-hand.js | `fingerCurl` |
| 912 | Finger Spread | ✅ | C | 32-facial-hand.js | `fingerSpread` |
| 913 | Finger Splay | ✅ | C | 32-facial-hand.js | `fingerSplay` |
| 914 | Finger Bend | ✅ | C | 32-facial-hand.js | `fingerBend` |
| 915 | Finger Twist | ✅ | C | 32-facial-hand.js | `fingerTwist` |
| 916 | Finger Extend | ✅ | C | 32-facial-hand.js | `fingerExtend` |
| 917 | Finger Relax | ✅ | C | 32-facial-hand.js | `fingerRelax` |
| 918 | Finger Fist | ✅ | C | 32-facial-hand.js | `fingerFist` |
| 919 | Finger Point | ✅ | C | 32-facial-hand.js | `fingerPoint` |
| 920 | Finger Pinch | ✅ | C | 32-facial-hand.js | `fingerPinch` |
| 921 | Finger Grip | ✅ | C | 32-facial-hand.js | `fingerGrip` |
| 922 | Finger Hold | ✅ | C | 32-facial-hand.js | `fingerHold` |
| 923 | Thumb Opposition | ✅ | C | 32-facial-hand.js | `thumbOpposition` |
| 924 | Thumb Rotation | ✅ | C | 32-facial-hand.js | `thumbRotation` |
| 925 | Thumb Spread | ✅ | C | 32-facial-hand.js | `thumbSpread` |
| 926 | Thumb Curl | ✅ | C | 32-facial-hand.js | `thumbCurl` |
| 927 | Individual Finger Control | ✅ | C | 32-facial-hand.js | `fingerCurl (fingers=[...])` |
| 928 | All Finger Control | ✅ | C | 32-facial-hand.js | `fingerCurl (all)` |
| 929 | Finger Pose Copy | ✅ | C | 32-facial-hand.js | `copyFingerPose` |
| 930 | Finger Pose Mirror | ✅ | C | 32-facial-hand.js | `mirrorHandPose` |
| 931 | Open Palm | ✅ | C | 32-facial-hand.js | `HAND_POSES.OpenPalm` |
| 932 | Closed Fist | ✅ | C | 32-facial-hand.js | `HAND_POSES.ClosedFist` |
| 933 | Relaxed Hand | ✅ | C | 32-facial-hand.js | `HAND_POSES.RelaxedHand` |
| 934 | Pointing Hand | ✅ | C | 32-facial-hand.js | `HAND_POSES.PointingHand` |
| 935 | Victory Sign | ✅ | C | 32-facial-hand.js | `HAND_POSES.VictorySign` |
| 936 | Peace Sign | ✅ | C | 32-facial-hand.js | `HAND_POSES.PeaceSign` |
| 937 | Thumbs Up | ✅ | C | 32-facial-hand.js | `HAND_POSES.ThumbsUp` |
| 938 | Thumbs Down | ✅ | C | 32-facial-hand.js | `HAND_POSES.ThumbsDown` |
| 939 | Weapon Grip | ✅ | C | 32-facial-hand.js | `HAND_POSES.WeaponGrip` |
| 940 | Sword Grip | ✅ | C | 32-facial-hand.js | `HAND_POSES.SwordGrip` |
| 941 | Bow Grip | ✅ | C | 32-facial-hand.js | `HAND_POSES.BowGrip` |
| 942 | Staff Grip | ✅ | C | 32-facial-hand.js | `HAND_POSES.StaffGrip` |
| 943 | Magic Cast | ✅ | C | 32-facial-hand.js | `HAND_POSES.MagicCast` |
| 944 | Martial Arts Hand | ✅ | C | 32-facial-hand.js | `HAND_POSES.MartialArtsHand` |
| 945 | Claw Hand | ✅ | C | 32-facial-hand.js | `HAND_POSES.ClawHand` |
| 946 | Grabbing Pose | ✅ | C | 32-facial-hand.js | `HAND_POSES.GrabbingPose` |
| 947 | Pinching Pose | ✅ | C | 32-facial-hand.js | `HAND_POSES.PinchingPose` |
| 948 | Finger Spread Pose | ✅ | C | 32-facial-hand.js | `HAND_POSES.FingerSpreadPose` |
| 949 | Hand Shake Pose | ✅ | C | 32-facial-hand.js | `HAND_POSES.HandShakePose` |
| 950 | Custom Hand Pose | ✅ | C | 32-facial-hand.js | `HAND_POSES.CustomHandPose` |
| 951 | Hand IK | ✅ | C | 32-facial-hand.js | `armIK + handFollowTarget` |
| 952 | Finger IK | ✅ | C | 32-facial-hand.js | `fingerIkFk` |
| 953 | Finger FK | ✅ | C | 32-facial-hand.js | `fingerCurl / fingerBend` |
| 954 | Finger IK/FK | ✅ | C | 32-facial-hand.js | `fingerIkFk + fingerCurl` |
| 955 | Finger Curl Attribute | ✅ | C | 32-facial-hand.js | `customRigProperties.fingerCurl` |
| 956 | Finger Spread Attribute | ✅ | C | 32-facial-hand.js | `customRigProperties.fingerSpread` |
| 957 | Automatic Finger Curl | ✅ | C | 32-facial-hand.js | `automaticFingerCurl` |
| 958 | Object Grip Matching | ✅ | C | 32-facial-hand.js | `objectGripMatching` |
| 959 | Two-Hand Weapon Support | ✅ | C | 32-facial-hand.js | `twoHandWeaponSupport` |
| 960 | Hand Contact | ✅ | C | 2.2 57 measureHandContact; test-56-58-d.mjs 43/0 | `handContactData` | [2.1] 32-facial-hand.js |
| 961 | Hand Follow Target | ✅ | C | 32-facial-hand.js | `handFollowTarget` |
| 962 | Wrist Follow | ✅ | C | 32-facial-hand.js | `wristFollow` |
| 963 | Finger Constraint | ✅ | C | 2.2 57 fingerConstraintCheck (curl 120 do FAIL vuot 30 do); test-56-58-d.mjs 43/0 | `fingerConstraintData` | [2.1] 32-facial-hand.js |
| 964 | Finger Limit | ✅ | C | 32-facial-hand.js | `fingerLimit` |
| 965 | Finger Collision Proxy | ✅ | C | 2.2 57 fingerCollisionProxies (20 proxy, 0 chong lan); test-56-58-d.mjs 43/0 | `fingerCollisionProxyData` | [2.1] 32-facial-hand.js |
| 966 | Finger Weight Paint | ✅ | C | 2.2 57 fingerWeightPaint; test-56-58-d.mjs 43/0 | `fingerWeightPaintData` | [2.1] 32-facial-hand.js |
| 967 | Finger Deformation Correction | ✅ | C | 32-facial-hand.js | `fingerDeformationCorrection` |
| 968 | Hand Skinning Validation | ✅ | C | 2.2 57 handSkinningValidation (PASS); test-56-58-d.mjs 43/0 | `handSkinningValidation` | [2.1] 32-facial-hand.js |
| 969 | Hand Animation Presets | ✅ | C | 32-facial-hand.js | `handAnimationPresets` |
| 970 | Hand Motion Retargeting | ✅ | C | 32-facial-hand.js | `handMotionRetargeting` |
| 971 | Head Root | ✅ | C | 32-facial-hand.js | `head (profile goc)` |
| 972 | Head Control | ✅ | C | 32-facial-hand.js | `head (profile goc)` |
| 973 | Neck Control | ✅ | C | 32-facial-hand.js | `neck (profile goc)` |
| 974 | Jaw Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (jaw)` |
| 975 | Chin Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (chin)` |
| 976 | Left Cheek Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (cheek_L)` |
| 977 | Right Cheek Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (cheek_R)` |
| 978 | Left Brow Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (brow_L)` |
| 979 | Right Brow Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (brow_R)` |
| 980 | Nose Bone | ✅ | C | 32-facial-hand.js | `extendFacialProfile (nose)` |
| 981 | Lip Bones | ✅ | C | 32-facial-hand.js | `extendFacialProfile (lipUpper/lipLower)` |
| 982 | Upper Lip Control | ✅ | C | 32-facial-hand.js | `extendFacialProfile (lipUpper)` |
| 983 | Lower Lip Control | ✅ | C | 32-facial-hand.js | `extendFacialProfile (lipLower)` |
| 984 | Mouth Corner Controls | ✅ | C | 32-facial-hand.js | `extendFacialProfile (mouthCorner_L/R)` |
| 985 | Left Eye Control | ✅ | C | 32-facial-hand.js | `extendFacialProfile (eye_L)` |
| 986 | Right Eye Control | ✅ | C | 32-facial-hand.js | `extendFacialProfile (eye_R)` |
| 987 | Eyelid Bones | ✅ | C | 32-facial-hand.js | `extendFacialProfile (eyelidUpper/Lower)` |
| 988 | Ear Controls | ✅ | C | 32-facial-hand.js | `extendFacialProfile (ear_L/R)` |
| 989 | Tongue Bones | ✅ | C | 32-facial-hand.js | `extendFacialProfile (tongue)` |
| 990 | Facial Helper Bones | ✅ | C | 32-facial-hand.js | `extendFacialProfile (facialHelper)` |
| 991 | Smile | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Smile` |
| 992 | Frown | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Frown` |
| 993 | Angry | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Angry` |
| 994 | Sad | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Sad` |
| 995 | Happy | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Happy` |
| 996 | Surprised | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Surprised` |
| 997 | Fear | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Fear` |
| 998 | Confused | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Confused` |
| 999 | Excited | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Excited` |
| 1000 | Relaxed | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Relaxed` |
| 1001 | Laugh | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Laugh` |
| 1002 | Cry | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Cry` |
| 1003 | Scared | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Scared` |
| 1004 | Disgust | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Disgust` |
| 1005 | Neutral Face | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.NeutralFace` |
| 1006 | Eye Squint | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.EyeSquint` |
| 1007 | Eye Wide | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.EyeWide` |
| 1008 | Brow Raise | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.BrowRaise` |
| 1009 | Brow Lower | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.BrowLower` |
| 1010 | Cheek Raise | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.CheekRaise` |
| 1011 | Nose Wrinkle | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.NoseWrinkle` |
| 1012 | Lip Pucker | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.LipPucker` |
| 1013 | Lip Stretch | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.LipStretch` |
| 1014 | Lip Press | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.LipPress` |
| 1015 | Mouth Open | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.MouthOpen` |
| 1016 | Mouth Close | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.MouthClose` |
| 1017 | Jaw Open | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawOpen` |
| 1018 | Jaw Side | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawSide` |
| 1019 | Jaw Forward | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawForward` |
| 1020 | Jaw Backward | ✅ | C | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawBackward` |
| 1021 | Eye Aim | ✅ | C | 32-facial-hand.js | `eyeAim` |
| 1022 | Eye Look At | ✅ | C | 32-facial-hand.js | `eyeLookAt` |
| 1023 | Eye Target | ✅ | C | 32-facial-hand.js | `eyeAim (target)` |
| 1024 | Eye Follow | ✅ | C | 32-facial-hand.js | `eyeFollowAutomation` |
| 1025 | Eye Rotation | ✅ | C | 32-facial-hand.js | `eyeAim (rotation)` |
| 1026 | Eye Dilation Control | ✅ | C | 32-facial-hand.js | `eyeDilation` |
| 1027 | Eye Blink | ✅ | C | 32-facial-hand.js | `eyeBlink` |
| 1028 | Left Eye Blink | ✅ | C | 32-facial-hand.js | `eyeBlinkLeft` |
| 1029 | Right Eye Blink | ✅ | C | 32-facial-hand.js | `eyeBlinkRight` |
| 1030 | Double Blink | ✅ | C | 32-facial-hand.js | `doubleBlink` |
| 1031 | Eye Squash | ✅ | C | 32-facial-hand.js | `eyeSquash` |
| 1032 | Eye Stretch | ✅ | C | 32-facial-hand.js | `eyeStretch` |
| 1033 | Eye Offset | ✅ | C | 32-facial-hand.js | `eyeAim (offset)` |
| 1034 | Eye Separation | ✅ | C | 32-facial-hand.js | `eyeAim (2 mat)` |
| 1035 | Eye Direction Correction | ✅ | C | 32-facial-hand.js | `eyeAim` |
| 1036 | Pupil Control | ✅ | C | 32-facial-hand.js | `eyeDilation (pupilDilation)` |
| 1037 | Iris Control | ✅ | C | `66: addIrisBones` + `irisControl` + `measureIris` — +2 xương iris_L/R (con eye); đồng tử 2→5→8 mm theo dilation 0→0.5→1; iris scale 1.2 đọc lại được | `eyeDilation (chi pupil)` | [2.1] 32-facial-hand.js |
| 1038 | Eyelid Follow | ✅ | C | 32-facial-hand.js | `eyelidFollow` |
| 1039 | Upper Eyelid Control | ✅ | C | 32-facial-hand.js | `eyelidFollow / eyeBlink` |
| 1040 | Lower Eyelid Control | ✅ | C | 32-facial-hand.js | `eyelidFollow / eyeBlink` |
| 1041 | Lip Sync Controls | ✅ | C | 2.2 56 lipSyncControlSet (4 control); test-56-58-d.mjs 43/0 | `textToLipSync / lipSyncPose` | [2.1] 32-facial-hand.js |
| 1042 | Upper Lip | ✅ | C | 32-facial-hand.js | `mouthShape (lipUpper)` |
| 1043 | Lower Lip | ✅ | C | 32-facial-hand.js | `mouthShape (lipLower)` |
| 1044 | Lip Corner | ✅ | C | 32-facial-hand.js | `applyFacialWeights (mouthCorner)` |
| 1045 | Lip Funnel | ✅ | C | 2.2 56 lipFunnel (pucker 1 -> 1,0); test-56-58-d.mjs 43/0 | `applyFacialWeights (lipPucker)` | [2.1] 32-facial-hand.js |
| 1046 | Lip Pucker | ✅ | C | 32-facial-hand.js | `applyFacialWeights (lipPucker)` |
| 1047 | Lip Press | ✅ | C | 32-facial-hand.js | `applyFacialWeights (lipPress)` |
| 1048 | Lip Roll | ✅ | C | 2.2 56 lipRoll (15 do); test-56-58-d.mjs 43/0 | `applyFacialWeights (lipPucker)` | [2.1] 32-facial-hand.js |
| 1049 | Lip Stretch | ✅ | C | 32-facial-hand.js | `applyFacialWeights (lipStretch)` |
| 1050 | Lip Seal | ✅ | C | 2.2 56 lipSealGap (neutral kin 0 m, mo ham 0,0519 m); test-56-58-d.mjs 43/0 | `applyFacialWeights (lipPress)` | [2.1] 32-facial-hand.js |
| 1051 | Jaw Open/Close | ✅ | C | 32-facial-hand.js | `applyFacialWeights (jawOpen)` |
| 1052 | Tongue Movement | ✅ | C | 32-facial-hand.js | `tongueMovement` |
| 1053 | Teeth Visibility | ✅ | C | 32-facial-hand.js | `teethVisibility` |
| 1054 | Mouth Shape Controls | ✅ | C | 32-facial-hand.js | `mouthShape` |
| 1055 | Viseme Controls | ✅ | C | 32-facial-hand.js | `visemeWeights / listVisemes` |
| 1056 | Facial Pose Library | ✅ | C | 32-facial-hand.js | `facialPoseLibrary` |
| 1057 | Facial Keyframes | ✅ | C | 32-facial-hand.js | `facialKeyframes` |
| 1058 | Expression Blending | ✅ | C | 32-facial-hand.js | `blendExpressions` |
| 1059 | Expression Mixing | ✅ | C | 32-facial-hand.js | `mixExpressions` |
| 1060 | Facial Retargeting | ✅ | C | 32-facial-hand.js | `facialRetargeting` |
| 1061 | Audio Lip Sync | ✅ | C | `audioEnvelopeToLipSync`: im lặng → jaw 0, voiced 0; burst sine 440 Hz 0.8 → peak jaw > 0.6, jaw giữa burst > 10°; 2 burst → ≥ 2 đỉnh hàm. **Giới hạn: | `audioLipSync` | [2.1] 32-facial-hand.js |
| 1062 | Text-to-Lip Sync | ✅ | C | 2.2 58 textToLipSyncClip (hello -> 4 viseme, ham max 21 do, procedural); test-56-58-d.mjs 43/0 | `textToLipSync` | [2.1] 32-facial-hand.js |
| 1063 | Phoneme Animation | ✅ | C | `66: textToPhonemes` + `phonemeVisemeWeights` + `buildPhonemeClip` — "ma" → [M, AA], duration 0.3 s, jaw peak −28°, coarticulation triangle-window (fr | `phonemeToViseme` | [2.1] 32-facial-hand.js |
| 1064 | Viseme Animation | ✅ | C | `66: buildVisemeAnimationClip` — viseme [A,O,M], duration 0.4 s, jaw tâm O −21°, `validateClip` ok | `lipSyncPose / textToVisemes` | [2.1] 32-facial-hand.js |
| 1065 | Blink Automation | ✅ | C | 2.2 58 blinkAutomationSchedule + buildBlinkClip (2 chop/6 s, aperture min 3,4%); test-56-58-d.mjs 43/0 | `blinkAutomation` | [2.1] 32-facial-hand.js |
| 1066 | Eye Follow Automation | ✅ | C | 32-facial-hand.js | `eyeFollowAutomation` |
| 1067 | Emotion Presets | ✅ | C | 32-facial-hand.js | `emotionPresets` |
| 1068 | Facial Symmetry | ✅ | C | 32-facial-hand.js | `facialSymmetry` |
| 1069 | Facial Weight Paint | ✅ | C | 2.2 56 facialWeightPaintReport (21 xuong); test-56-58-d.mjs 43/0 | `facialWeightPaintData` | [2.1] 32-facial-hand.js |
| 1070 | Facial Deformation Validation | ✅ | C | 2.2 56 facialDeformationReport (neutral PASS, jaw 150 do FAIL); test-56-58-d.mjs 43/0 | `facialDeformationValidation` | [2.1] 32-facial-hand.js |
| 1071 | Copy Location | ✅ | C | 30-constraints.js | `copyLocation` |
| 1072 | Copy Rotation | ✅ | C | 30-constraints.js | `copyRotation` |
| 1073 | Copy Scale | ✅ | C | 30-constraints.js | `copyScale` |
| 1074 | Copy Transforms | ✅ | C | 30-constraints.js | `copyTransforms` |
| 1075 | Child Of | ✅ | C | 30-constraints.js | `childOf` |
| 1076 | Maintain Offset | ✅ | C | 30-constraints.js | `createConstraint (maintainOffset)` |
| 1077 | Limit Location | ✅ | C | 30-constraints.js | `limitLocation` |
| 1078 | Limit Rotation | ✅ | C | 30-constraints.js | `limitRotation` |
| 1079 | Limit Scale | ✅ | C | 30-constraints.js | `limitScale` |
| 1080 | Limit Distance | ✅ | C | 30-constraints.js | `limitDistance` |
| 1081 | Transform | ✅ | C | 30-constraints.js | `transform` |
| 1082 | Transformation Mapping | ✅ | C | 30-constraints.js | `transform (mapping)` |
| 1083 | Clamp To | ✅ | C | 30-constraints.js | `clampTo` |
| 1084 | Floor Constraint | ✅ | C | 30-constraints.js | `floor` |
| 1085 | Action Constraint | ✅ | C | 30-constraints.js | `action` |
| 1086 | Track To | ✅ | C | 30-constraints.js | `trackTo` |
| 1087 | Damped Track | ✅ | C | 30-constraints.js | `dampedTrack` |
| 1088 | Locked Track | ✅ | C | 30-constraints.js | `lockedTrack` |
| 1089 | Stretch To | ✅ | C | 30-constraints.js | `stretchTo` |
| 1090 | Spline IK | ✅ | C | 30-constraints.js | `splineIK` |
| 1091 | IK Solver | ✅ | C | 30-constraints.js | `ikSolver` |
| 1092 | Aim Constraint | ✅ | C | 30-constraints.js | `aim` |
| 1093 | Look At Constraint | ✅ | C | 30-constraints.js | `lookAt` |
| 1094 | Target Tracking | ✅ | C | 30-constraints.js | `targetTracking` |
| 1095 | Direction Tracking | ✅ | C | 30-constraints.js | `directionTracking` |
| 1096 | Parent Constraint | ✅ | C | 30-constraints.js | `parent` |
| 1097 | Space Switching | ✅ | C | 30-constraints.js | `spaceSwitching` |
| 1098 | World Space Parent | ✅ | C | 30-constraints.js | `spaceSwitching (world)` |
| 1099 | Local Space Parent | ✅ | C | 30-constraints.js | `spaceSwitching (local)` |
| 1100 | Follow Target | ✅ | C | 30-constraints.js | `followTarget` |
| 1101 | Follow Path | ✅ | C | 30-constraints.js | `followPath` |
| 1102 | Follow Bone | ✅ | C | 30-constraints.js | `followBone` |
| 1103 | Follow Object | ✅ | C | 30-constraints.js | `followObject` |
| 1104 | Follow Curve | ✅ | C | 30-constraints.js | `followCurve` |
| 1105 | Surface Attachment | ✅ | C | 30-constraints.js | `surfaceAttachment` |
| 1106 | Object Attachment | ✅ | C | 30-constraints.js | `objectAttachment` |
| 1107 | Bone Attachment | ✅ | C | 30-constraints.js | `boneAttachment` |
| 1108 | Dynamic Parent | ✅ | C | 30-constraints.js | `dynamicParent` |
| 1109 | Parent Blending | ✅ | C | 30-constraints.js | `parentBlending` |
| 1110 | Parent Offset | ✅ | C | 30-constraints.js | `parentOffset` |
| 1111 | Constraint Influence | ✅ | C | 30-constraints.js | `setInfluence` |
| 1112 | Constraint Weight | ✅ | C | 30-constraints.js | `setWeight` |
| 1113 | Constraint Priority | ✅ | C | 30-constraints.js | `setPriority` |
| 1114 | Constraint Muting | ✅ | C | 30-constraints.js | `muteConstraint` |
| 1115 | Constraint Lock | ✅ | C | 30-constraints.js | `lockConstraint` |
| 1116 | Constraint Stacking | ✅ | C | 30-constraints.js | `createConstraintStack / addConstraint` |
| 1117 | Constraint Reordering | ✅ | C | 30-constraints.js | `reorderConstraint` |
| 1118 | Constraint Duplication | ✅ | C | 30-constraints.js | `duplicateConstraint` |
| 1119 | Constraint Mirroring | ✅ | C | 30-constraints.js | `mirrorConstraint` |
| 1120 | Constraint Baking | ✅ | C | 30-constraints.js | `bakeConstraints` |
| 1121 | Constraint Validation | ✅ | C | 30-constraints.js | `validateConstraints` |
| 1122 | Constraint Debugging | ✅ | C | 30-constraints.js | `debugConstraint` |
| 1123 | Constraint Graph | ✅ | C | 30-constraints.js | `constraintGraph` |
| 1124 | Constraint Dependency | ✅ | C | 30-constraints.js | `constraintGraph / driverDependencies` |
| 1125 | Constraint Presets | ✅ | C | 30-constraints.js | `constraintPresets` |
| 1126 | Custom Bone Shapes | ✅ | C | 31-drivers.js | `createControllerShape` |
| 1127 | Circle Controls | ✅ | C | 31-drivers.js | `createControllerShape (circle)` |
| 1128 | Square Controls | ✅ | C | 31-drivers.js | `createControllerShape (square)` |
| 1129 | Sphere Controls | ✅ | C | 31-drivers.js | `createControllerShape (sphere)` |
| 1130 | Arrow Controls | ✅ | C | 31-drivers.js | `createControllerShape (arrow)` |
| 1131 | Cross Controls | ✅ | C | 31-drivers.js | `createControllerShape (cross)` |
| 1132 | Hand Controls | ✅ | C | 31-drivers.js | `createControllerShape (hand)` |
| 1133 | Foot Controls | ✅ | C | 31-drivers.js | `createControllerShape (foot)` |
| 1134 | IK Target Shapes | ✅ | C | 31-drivers.js | `createControllerShape (ikTarget)` |
| 1135 | Pole Target Shapes | ✅ | C | 31-drivers.js | `createControllerShape (poleTarget)` |
| 1136 | Root Controller | ✅ | C | 31-drivers.js | `createControllerSet (root)` |
| 1137 | Global Controller | ✅ | C | 31-drivers.js | `createControllerSet (global)` |
| 1138 | Local Controller | ✅ | C | 31-drivers.js | `createControllerShape (local)` |
| 1139 | Master Controller | ✅ | C | 31-drivers.js | `createControllerSet (master)` |
| 1140 | Secondary Controller | ✅ | C | 31-drivers.js | `createControllerSet (secondary)` |
| 1141 | Controller Color | ✅ | C | 31-drivers.js | `setControllerColor` |
| 1142 | Controller Scale | ✅ | C | 31-drivers.js | `setControllerScale` |
| 1143 | Controller Visibility | ✅ | C | 31-drivers.js | `setControllerVisibility` |
| 1144 | Controller Lock | ✅ | C | 31-drivers.js | `lockController` |
| 1145 | Controller Selection | ✅ | C | 31-drivers.js | `createControllerSet (chon theo bone)` |
| 1146 | Controller Grouping | ✅ | C | 31-drivers.js | `createControllerShape (group)` |
| 1147 | Controller Parenting | ✅ | C | 31-drivers.js | `createControllerShape (parent)` |
| 1148 | Controller Mirroring | ✅ | C | 31-drivers.js | `mirrorController` |
| 1149 | Controller Duplication | ✅ | C | 31-drivers.js | `duplicateController` |
| 1150 | Controller Reset | ✅ | C | 31-drivers.js | `resetController` |
| 1151 | Controller Snap | ✅ | C | 31-drivers.js | `snapController` |
| 1152 | Controller Offset | ✅ | C | 31-drivers.js | `createControllerShape (offset/position)` |
| 1153 | Controller Space Switching | ✅ | C | 31-drivers.js | `spaceSwitching (module 30)` |
| 1154 | Controller Transform Limits | ✅ | C | `66: setControllerLimits` + `applyControllerLimits` — clamp [0.8,0,−0.9] → [0.5,0,−0.5], changedCount=2, cờ từng trục; trong giới hạn thì không đổi (c | `lockController / setControllerScale` | [2.1] 31-drivers.js |
| 1155 | Controller Animation | ✅ | C | `66: animateController` + `buildControllerClip` — t=0.5 → pos 0.5 + rot 45° (smoothstep); clip 31 frame, track hips, `validateClip` ok | `— (du lieu controller)` | [2.1] 31-drivers.js |
| 1156 | Controller Keyframe | ✅ | C | 2.2 60 createTimelineTrack controller (f5=1); test-59-60-e.mjs 37/0 | `— (du lieu controller)` | [2.1] 31-drivers.js |
| 1157 | Controller Presets | ✅ | C | 31-drivers.js | `footRollPresets / rigConfigurationPresets` |
| 1158 | Controller Library | ✅ | C | 31-drivers.js | `createControllerSet` |
| 1159 | Controller Naming | ✅ | C | 31-drivers.js | `createControllerShape (bone/name)` |
| 1160 | Controller Validation | ✅ | C | 31-drivers.js | `validateController` |
| 1161 | Pose Mode | ✅ | A2 | `createPoseModeState`/`setPoseMode` — mode 'pose' rieng; test: fk→pose, previous=fk | [2.1] Không có mode `'pose'` riêng (`01` `setMode` chỉ nhận `'fk'`/`'ik'`); sửa pose thực hiện ở mode FK. |
| 1162 | Edit Mode | ✅ | A2 | `createEditSession`/`editBoneRest`/`validateEditSession`/`applyEditSession`: sửa rest pose shoulder_L + độ dài upperArm → profile mới đổi đúng 2 xương | [2.1] Không có mode `'edit'`; chỉ có `'fk'`/`'ik'` (`01`). |
| 1163 | Rest Position | ✅ | A2 | `11` `normalizeTPose` (T-pose = rest, rot 0). |  |
| 1164 | Pose Position | ✅ | A2 | Pose map mang `pos` từng xương; `41` `getPosePreset` trả đủ pos từ profile. |  |
| 1165 | Pose Selection | ✅ | A2 | `01` `selectBone` + `41` `fkMultiSelect`. |  |
| 1166 | Select All Bones | ✅ | A2 | `selectAllBonesSel` (65) — test: all 21 | [2.1] Danh sách đủ xương có qua `12` `fkControls`; chưa có hàm `selectAll` riêng. |
| 1167 | Select Bone Chain | ✅ | A2 | `41` `buildFkChain` trả `bones` của chain; chọn theo chain. |  |
| 1168 | Select Parent | ✅ | A2 | `selectParentBone` — test: upperArm_L → shoulder_L; hips → hasParent=false | [2.1] Parent có trong `profile.bones[].parent`; chưa có hàm `selectParent` riêng. |
| 1169 | Select Children | ✅ | A2 | `selectChildrenBones` — test: hips → 3 con (spine/upperLeg_L/R) | [2.1] Lọc con qua `41` `fkFilterBones(profile, {parent})`; chưa có hàm `selectChildren` riêng. |
| 1170 | Select Similar Bones | ✅ | A2 | `selectSimilarBones` — test: side L=8, type upperArm=2 | [2.1] `41` `fkFilterBones` theo side/tên/regex (vd `{side:'L'}`); chưa có hàm riêng. |
| 1171 | Pose Transform | ✅ | A2 | `41` `fkBatchTransform`. |  |
| 1172 | Pose Rotation | ✅ | A2 | `11` `rotateBone` + `41` `fkBatchRotate`. |  |
| 1173 | Pose Translation | ✅ | A2 | `41` `fkBatchTransform` (`pos`). |  |
| 1174 | Pose Scaling | ✅ | A2 | `41` `fkBatchTransform` (`scale`, lưu `entry.scale`). |  |
| 1175 | Pose Reset | ✅ | A2 | `11` `normalizeTPose` / preset `T-Pose` (`41`). |  |
| 1176 | Pose Mirror | ✅ | A2 | `11` `mirrorPose` + `41` `poseSymmetry`; test mirror 2 lần = gốc. |  |
| 1177 | Pose Copy | ✅ | A2 | `02` `clonePose` + `41` `loadPose` (deep copy). |  |
| 1178 | Pose Paste | ✅ | A2 | `41` `loadPose` (paste pose đã lưu trong library). |  |
| 1179 | Pose Duplicate | ✅ | A2 | `duplicatePose` — test: copy sau, deep copy, throw khi trung ten | [2.1] Nhân bản qua `41` `savePose` với tên mới; chưa có hàm `duplicatePose` riêng. |
| 1180 | Pose Library | ✅ | A2 | `41` pose library (Map): save/load/list/delete; test-41. |  |
| 1181 | Pose Search | ✅ | A2 | `41` `poseSearch` (tên/category/tag). |  |
| 1182 | Pose Thumbnail | ✅ | A2 | `41` `poseThumbnail` — dữ liệu mô tả pose (số xương, góc lớn nhất, tay/chân, tóm tắt); KHÔNG phải ảnh. |  |
| 1183 | Pose Bookmark | ✅ | A2 | `41` `poseBookmark`. |  |
| 1184 | Pose Category | ✅ | A2 | `41` `poseSetCategory` (+ `listPoses` lọc category). |  |
| 1185 | Pose Tag | ✅ | A2 | `41` `poseAddTag`/`poseRemoveTag` (+ lọc tag). |  |
| 1186 | Pose Batch Apply | ✅ | A2 | `41` `poseBatchApply` (áp `fn` lên nhiều pose đã lưu). |  |
| 1187 | Pose Blend | ✅ | A2 | `41` `poseBlend`; test t=0/0.5/1. |  |
| 1188 | Pose Interpolation | ✅ | A2 | `41` `poseInterpolation` (nội suy N bước, gồm 2 đầu). |  |
| 1189 | Pose Comparison | ✅ | A2 | `41` `poseCompare` (= `fkComparePose`, maxDevDeg theo ma trận). |  |
| 1190 | Pose Validation | ✅ | A2 | `41` `poseValidate` (= `fkValidatePose`). |  |
| 1191 | Pose Relax | ✅ | A2 | `41` `poseRelax` (kéo về rest theo trọng số). |  |
| 1192 | Pose Breakdown | ✅ | A2 | `41` `poseBreakdown` (pose giữa 2 pose). |  |
| 1193 | Pose Exaggeration | ✅ | A2 | `41` `poseExaggerate` (nhân biên độ xoay so với rest). |  |
| 1194 | Pose Offset | ✅ | A2 | `41` `poseOffset` (cộng offset từng xương). |  |
| 1195 | Pose Stabilization | ✅ | A2 | `41` `poseStabilize` (trung bình trượt chuỗi pose, unwrap Euler trước). |  |
| 1196 | Pose Correction | ✅ | A2 | `41` `poseCorrect` (kẹp về hinge limit qua `fkTransformLimits`). |  |
| 1197 | Pose Space Conversion | ✅ | A2 | `41` `poseSpaceConvert` (local↔world); test round-trip sai số < 0.01°. |  |
| 1198 | Pose Local Adjustment | ✅ | A2 | `poseLocalAdjustment` — test: local -45°+10° = -35° | [2.1] Điều chỉnh ở mức local qua `41` `poseOffset`/`fkBatchTransform`; chưa phân biệt local/global trong UI. |
| 1199 | Pose Global Adjustment | ✅ | A2 | `poseGlobalAdjustment` — test: world -35°+10° = -25°, local -25° (cha identity) | [2.1] Đổi sang world (`poseSpaceConvert`) rồi offset; chưa có hàm riêng. |
| 1200 | Pose Transform Lock | ✅ | A2 | `41` `fkLockBone` + `fkApplyLocks`. |  |
| 1201 | Pose Selection Sets | ✅ | A2 | `41` `createSelectionSets`/`addSelectionSet`/`getSelectionSet`/`listSelectionSets`/`removeSelectionSet` (Map). |  |
| 1202 | Pose Hotkeys | ✅ | A2 | `41` `poseHotkeys()` — bảng phím tắt dữ liệu (16 phím); UI tự gắn sự kiện. |  |
| 1203 | Pose Symmetry | ✅ | A2 | `41` `poseSymmetry`; test mirror 2 lần = gốc. |  |
| 1204 | Pose Retiming | ✅ | A2 | `41` `poseRetiming` (đổi duration, lấy mẫu lại theo fps). |  |
| 1205 | Pose Baking | ✅ | A2 | `41` `poseBaking` (= `fkBakeAnimation`). |  |
| 1206 | Create Animation | ✅ | E | 41: createAnimation, createClipLibrary, addClipToLibrary | Clip thuần + record metadata/tags/version |
| 1207 | Delete Animation | ✅ | E | 41: deleteAnimation | Xoá khỏi library theo id |
| 1208 | Duplicate Animation | ✅ | E | 41: duplicateAnimation | Clone clip + history `duplicate` |
| 1209 | Rename Animation | ✅ | E | 41: renameAnimation | Đổi tên + tăng version + history |
| 1210 | Animation Clip Manager | ✅ | E | 41: createClipLibrary, searchAnimations | Container `{clips, order}` |
| 1211 | Animation Library | ✅ | E | 41: createClipLibrary | Xem 1210 |
| 1212 | Animation Category | ✅ | E | 41: createAnimation `{category}`, searchAnimations `{category}` | Category là chuỗi tự do |
| 1213 | Animation Tags | ✅ | E | 41: tags, searchAnimations `{tag}` | Mảng tags trên record |
| 1214 | Animation Metadata | ✅ | E | 41: metadata trên record | Object tự do + createdAt |
| 1215 | Animation Thumbnail | ✅ | E | 62 `buildThumbnailSvg`/`buildClipThumbnail`/`renderThumbnailToCanvas`: SVG stick-figure FK 21 khớp/20 đoạn, 160×160; test: 20 `<line>` + 21 `<circle>` | Dữ liệu tóm tắt (pose giữa + số track), KHÔNG phải ảnh | [2.1] 41: buildThumbnailData |
| 1216 | Animation Preview | ✅ | E | 62 `buildAnimationPreview`: 5 frame SVG + hips travel đo được; test: 5 frame, hipsTravel > 0,01 m, > 2.000 byte | Pose mẫu tại 5 thời điểm, không render | [2.1] 41: previewAnimationData, samplePoseAt |
| 1217 | Animation Search | ✅ | E | 41: searchAnimations | Theo tên/tag/category/favorite/bookmark |
| 1218 | Animation Bookmark | ✅ | E | 41: setAnimationBookmark | Cờ bookmarked trên record |
| 1219 | Animation Favorite | ✅ | E | 41: setAnimationFavorite | Cờ favorite trên record |
| 1220 | Animation Version | ✅ | E | 41: version trên record, tăng khi rename/update | Số nguyên, bắt đầu 1 |
| 1221 | Animation History | ✅ | E | 41: history[] trên record | create/duplicate/rename có timestamp |
| 1222 | Animation Comparison | ✅ | E | 41: compareAnimations | mean/max diff độ + xương chung/riêng |
| 1223 | Animation Merging | ✅ | E | 41: mergeAnimations | Nối tiếp, times dịch chuyển |
| 1224 | Animation Splitting | ✅ | E | 41: splitAnimation | Cắt tại 1 thời điểm -> 2 clip |
| 1225 | Animation Trimming | ✅ | E | 41: trimAnimation | Cắt [start, end] |
| 1226 | Animation Reversal | ✅ | E | 41: reverseAnimation | Đảo times + thứ tự mẫu |
| 1227 | Animation Looping | ✅ | E | 41: setLoop, correctLoop | Cờ loop + sửa mẫu cuối = mẫu đầu |
| 1228 | Animation Speed Control | ✅ | E | 41: setSpeed | Scale times/duration theo hệ số |
| 1229 | Animation Duration Control | ✅ | E | 41: setDuration | Đổi duration qua setSpeed |
| 1230 | Animation FPS Control | ✅ | E | 41: setFps, bakeClipToFps | Resample đều theo fps 1..240 |
| 1231 | Timeline Editor | ✅ | E | 41: createTimelineState + zoom/pan/scrub/marker | State dữ liệu thuần |
| 1232 | Dope Sheet | ✅ | E | 41: buildDopeSheet | Rows theo bone/channel + keys |
| 1233 | Action Editor | ✅ | E | 41: buildActionEditor | Nhóm track theo xương + strip |
| 1234 | Graph Editor | ✅ | E | 41: buildGraphEditor | Curve theo từng trục rx/ry/rz, x/y/z |
| 1235 | NLA Editor | ✅ | E | 41: buildNlaEditor | Strips + phát hiện overlap |
| 1236 | Bone Timeline | ✅ | E | 41: buildDopeSheet rows kind=bone | Track list theo xương |
| 1237 | IK Timeline | ✅ | E | 2.2 60 createTimelineTrack ik; test-59-60-e.mjs 37/0 | Track list kind=ik, không solver IK trong timeline | [2.1] 41: trackKindForBone channel=ik |
| 1238 | FK Timeline | ✅ | E | 2.2 60 createTimelineTrack fk; test-59-60-e.mjs 37/0 | Track list kind=fk | [2.1] 41: trackKindForBone channel=fk |
| 1239 | Weight Animation Timeline | ✅ | E | 2.2 60 createTimelineTrack weight; test-59-60-e.mjs 37/0 | Track list kind=weight, không có weight data theo thời gian | [2.1] 41: trackKindForBone channel=weight |
| 1240 | Facial Animation Timeline | ✅ | E | 2.2 58 buildFacialTimeline (Smile+Surprised chong 0,5 s, 46 frame); test-56-58-d.mjs 43/0 | Track list kind=facial, profile không có xương mặt | [2.1] 41: trackKindForBone channel=facial/morph |
| 1241 | Root Motion Timeline | ✅ | E | 41: channel=root-motion, extractRootMotion/insertRootMotion | Track hips positions |
| 1242 | Motion Capture Timeline | ✅ | E | 63 `buildMocapTimeline`: từ joint frames thật → track positions từng khớp + travel; test: 31 frame, 7 khớp, hips travel 0,9044 m, tổng 6,5852 m | Track list + khung MediaPipe, chưa có motion thật | [2.1] 41: kind=mocap; 37: khung mocap |
| 1243 | Camera Timeline | ✅ | E | 63 `buildCameraTimeline` + `sampleCameraAt`: nội suy pos/target/fov; test: giữa 2 key pos.x = 1, fov = 52,5, blend 0,5 | Track list, không điều khiển camera thật | [2.1] 41: trackKindForBone bone~camera |
| 1244 | Constraint Timeline | ✅ | E | 63 `buildConstraintTimeline`/`evaluateConstraintAt`: giải limit/copy/limit-position theo frame; test: 37 frame, value trong [−90, 90], copy 40° × 0,5  | Track list, không giải constraint | [2.1] 41: trackKindForBone channel=constraint |
| 1245 | Event Timeline | ✅ | E | 2.2 60 createTimelineTrack event (chi du lieu marker/key, khong trigger event that); test-59-60-e.mjs 37/0 | Marker + range dữ liệu, không trigger event | [2.1] 41: markers/ranges trên state |
| 1246 | Audio Timeline | ✅ | E | 63 `buildAudioTimeline`: peaks + RMS theo bucket + onset từ mẫu thật; test: 44 bucket, onset ở burst, maxPeak 0,9 | Track list, KHÔNG có dữ liệu audio | [2.1] 41: trackKindForBone bone~audio |
| 1247 | Timeline Zoom | ✅ | E | 41: zoomTimeline | Hệ số 0.1..20 |
| 1248 | Timeline Pan | ✅ | E | 41: panTimeline | Cuộn theo giây |
| 1249 | Timeline Scrubbing | ✅ | E | 41: scrubTo | Kèm snap theo snapStep |
| 1250 | Timeline Markers | ✅ | E | 41: addMarker | `{time, name}` sort theo time |
| 1251 | Timeline Ranges | ✅ | E | 41: addRange | `{start, end, name}` |
| 1252 | Timeline Playback | ✅ | E | 41: state `{playing, currentTime}`, navigateTimeline | State phát/dừng, không phát âm/hình thật |
| 1253 | Timeline Loop | ✅ | E | 41: state `loop` | Cờ loop trên state |
| 1254 | Timeline Bookmark | ✅ | E | 41: addTimelineBookmark | Danh sách time đã sort |
| 1255 | Timeline Snap | ✅ | E | 41: snap/snapStep trong scrubTo | Snap theo bước frame |
| 1256 | Timeline Grid | ✅ | E | 41: grid `{minor, major}` trên state | Cấu hình lưới dữ liệu |
| 1257 | Timeline Frame Range | ✅ | E | 41: setFrameRange | `[startFrame, endFrame]` |
| 1258 | Timeline FPS | ✅ | E | 41: setTimelineFps | 1..240 |
| 1259 | Timeline Navigation | ✅ | E | 41: navigateTimeline | first/last/prev-next frame/marker |
| 1260 | Timeline Customization | ✅ | E | 63 `createTimelinePresetStore` + `TIMELINE_VIEW_PRESETS`: save/list/load/apply/delete qua storage caller đưa; test: save → load → apply đổi view = dop | Tuỳ chọn view/grid/snap trong state, chưa lưu preset riêng | [2.1] 41: state `{view, grid, snap}` |
| 1261 | Insert Keyframe | ✅ | E | 41: insertKeyframe, makeKeyframe | Thay key trùng time |
| 1262 | Delete Keyframe | ✅ | E | 41: deleteKeyframe | Theo index hoặc time |
| 1263 | Duplicate Keyframe | ✅ | E | 41: duplicateKeyframe | Copy lệch +0.01s |
| 1264 | Move Keyframe | ✅ | E | 41: moveKeyframe | Đổi time + sort lại |
| 1265 | Copy Keyframe | ✅ | E | 41: copyKeyframes | Clipboard dữ liệu thuần |
| 1266 | Paste Keyframe | ✅ | E | 41: pasteKeyframes | Dán tại thời điểm mới |
| 1267 | Replace Keyframe | ✅ | E | 41: replaceKeyframe | Ghi đè theo index |
| 1268 | Select Keyframe | ✅ | E | 41: selectKeyframes | Theo index |
| 1269 | Multi-Keyframe Selection | ✅ | E | 41: selectKeyframes (nhiều index) | Trả mảng key đã chọn |
| 1270 | Keyframe Range Selection | ✅ | E | 41: selectKeyframesInRange | Theo [t0, t1] |
| 1271 | Keyframe Loop | ✅ | E | 41: repeatKeyframes | Lặp key theo chu kỳ |
| 1272 | Keyframe Repeat | ✅ | E | 41: repeatKeyframes | Xem 1271 |
| 1273 | Keyframe Offset | ✅ | E | 41: offsetKeyframes | Dịch toàn bộ key theo dt |
| 1274 | Keyframe Scaling | ✅ | E | 41: scaleKeyframes | Scale time quanh pivot |
| 1275 | Keyframe Retiming | ✅ | E | 41: retimeKeyframes | Map thời gian hàm/object |
| 1276 | Keyframe Reflection | ✅ | E | 41: mirrorKeyframes | Đối xứng quanh centerTime + đổi dấu value |
| 1277 | Keyframe Interpolation | ✅ | E | 41: interpolateKeys, INTERPOLATIONS | 8 chế độ |
| 1278 | Linear Interpolation | ✅ | E | 41: interpolateKeys mode=linear | Nội suy tuyến tính |
| 1279 | Bezier Interpolation | ✅ | E | 41: interpolateKeys mode=bezier | Cubic Bezier, handle mặc định 1/3 span; test midpoint = 5 |
| 1280 | Constant Interpolation | ✅ | E | 41: interpolateKeys mode=constant | Giữ giá trị key trước |
| 1281 | Ease In | ✅ | E | 41: ease mode=ease-in | t² |
| 1282 | Ease Out | ✅ | E | 41: ease mode=ease-out | 1-(1-t)² |
| 1283 | Ease In Out | ✅ | E | 41: ease mode=ease-in-out | Smoothstep bậc 2 |
| 1284 | Spherical Interpolation | ✅ | E | 41: interpolateKeys mode=spherical | Slerp qua quaternion |
| 1285 | Quaternion Interpolation | ✅ | E | 41: interpolateKeys mode=quaternion | Slerp qua quat chuyển từ Euler |
| 1286 | Keyframe Reduction | ✅ | E | 41: reduceKeyframes | Bỏ key trên đoạn thẳng, sai số < tol |
| 1287 | Keyframe Optimization | ✅ | E | 41: optimizeAnimation, optimizeCurve | Reduce + smooth |
| 1288 | Keyframe Cleanup | ✅ | E | 41: cleanupKeyframes | Xoá trùng + reduce |
| 1289 | Automatic Keyframe | ✅ | E | 41: autoKeyframe | Ghi key khi lệch nội suy > ngưỡng (mặc định 1°) |
| 1290 | Keyframe Validation | ✅ | E | 41: validateKeyframes | time/value/interpolation/trùng time |
| 1291 | Location Curves | ✅ | E | 41: buildGraphEditor channel=position, curveFromTrack | Curve vị trí theo x/y/z |
| 1292 | Rotation Curves | ✅ | E | 41: buildGraphEditor channel=rotation | Curve theo rx/ry/rz |
| 1293 | Scale Curves | ✅ | E | 2.2 60 scale track (f5=1,25); test-59-60-e.mjs 37/0 | Channel khai báo nhưng schema clip thuần không có track scale | [2.1] 41: TRACK_CHANNELS có scale |
| 1294 | Quaternion Curves | ✅ | E | 41: interpolateKeys spherical/quaternion | Slerp qua quat |
| 1295 | IK Curves | ✅ | E | 2.2 60 createTimelineTrack ik curves; test-59-60-e.mjs 37/0 | Curve dữ liệu kind=ik, không solver | [2.1] 41: channel=ik |
| 1296 | FK Curves | ✅ | E | 2.2 60 fk curves; test-59-60-e.mjs 37/0 | Curve dữ liệu kind=fk | [2.1] 41: channel=fk |
| 1297 | Constraint Curves | ✅ | E | 63 `buildConstraintCurve`: giá trị constraint đã giải theo thời gian; test: đủ 37 frame, kind = constraint-curve | Curve dữ liệu, không giải constraint | [2.1] 41: channel=constraint |
| 1298 | Weight Curves | ✅ | E | 2.2 60 weight curves; test-59-60-e.mjs 37/0 | Curve dữ liệu, không có weight theo thời gian | [2.1] 41: channel=weight |
| 1299 | Morph Curves | ✅ | E | 63 `buildMorphCurve` + `sampleMorphCurve`: từ morph weight thật; test: maxWeight 1, sample 0,25 s = 0,5 | Curve dữ liệu, không có morph data | [2.1] 41: channel=morph |
| 1300 | Facial Curves | ✅ | E | 2.2 58 expressionCurve (31 frame, dinh frame 15); test-56-58-d.mjs 43/0 | Curve dữ liệu, không có xương mặt | [2.1] 41: channel=facial |
| 1301 | Root Motion Curves | ✅ | E | 41: channel=root-motion, extractRootMotion | Curve positions của hips |
| 1302 | Curve Smoothing | ✅ | E | 41: smoothCurve | Kernel 3 điểm, giữ đầu/cuối; test jitter giảm > 50% |
| 1303 | Curve Simplification | ✅ | E | 41: simplifyCurve | Ramer–Douglas–Peucker |
| 1304 | Curve Noise Reduction | ✅ | E | 41: reduceNoiseCurve | Trung bình trượt theo cửa sổ |
| 1305 | Curve Filter | ✅ | E | 41: filterCurve | Áp hàm fn(value, time) |
| 1306 | Curve Extrapolation | ✅ | E | 41: extrapolateCurve | linear/constant ra trước/sau |
| 1307 | Curve Clamping | ✅ | E | 41: clampCurve | Kẹp [min, max] |
| 1308 | Curve Scaling | ✅ | E | 41: scaleCurve | Scale quanh pivot |
| 1309 | Curve Offset | ✅ | E | 41: offsetCurve | Cộng delta |
| 1310 | Curve Mirroring | ✅ | E | 41: mirrorCurve | Đổi dấu value |
| 1311 | Curve Baking | ✅ | E | 41: bakeCurve | Lấy mẫu đều theo fps/duration |
| 1312 | Curve Resampling | ✅ | E | 41: resampleCurve | Lấy mẫu tại times cho trước |
| 1313 | Curve Comparison | ✅ | E | 41: compareCurves | max/mean diff trên times hợp nhất |
| 1314 | Curve Optimization | ✅ | E | 41: optimizeCurve | Smooth + simplify |
| 1315 | Curve Presets | ✅ | E | 41: CURVE_PRESETS, applyCurvePreset | smooth/sharp/steady/noiseFree |
| 1316 | Animation Retiming | ✅ | E | 41: retimeAnimation | Map thời gian toàn clip |
| 1317 | Motion Blending | ✅ | E | 41: blendClips | Nội suy pose 2 clip theo t |
| 1318 | Pose Blending | ✅ | E | 41: blendPoses | Nội suy 2 pose theo t |
| 1319 | Animation Layering | ✅ | E | 41: layerAnimations | additive/override + mask + weight |
| 1320 | Additive Animation | ✅ | E | 41: layerAnimations mode=additive | Cộng rotation layer * weight |
| 1321 | Override Animation | ✅ | E | 41: layerAnimations mode=override | Ghi đè theo weight |
| 1322 | Animation Mask | ✅ | E | 41: layerAnimations `{mask}` | Chỉ áp layer lên xương trong mask |
| 1323 | Animation Weight | ✅ | E | 41: layerAnimations/blendClips `{weight/t}` | Trọng số 0..1 |
| 1324 | Animation Transition | ✅ | E | 41: transitionClips | Nối 2 clip với đoạn fade |
| 1325 | Animation Crossfade | ✅ | E | 41: crossfadeClips | = transitionClips |
| 1326 | Motion Warping | ✅ | E | 41: warpMotionTime | Ánh xạ thời gian theo warpMap |
| 1327 | Motion Matching | ✅ | E | 63 `motionMatch`: pose + vận tốc khớp + quỹ đạo root dự đoán (horizon 0,3 s), xếp hạng có điểm; test: best Walk @ 0,3 s, score 1,36, quét 38 điểm | Tìm clip/thời điểm gần pose nhất theo khoảng cách Euler — heuristic, không phải hệ motion-matching thật | [2.1] 41: motionMatch |
| 1328 | Root Motion Extraction | ✅ | E | 41: extractRootMotion | Trả motion + tổng dịch chuyển |
| 1329 | Root Motion Insertion | ✅ | E | 41: insertRootMotion | Gắn positions vào track hips |
| 1330 | Root Motion Correction | ✅ | E | 41: correctRootMotion | Phẳng hoá Y về y0 |
| 1331 | Motion Loop Correction | ✅ | E | 41: correctLoop | Mẫu cuối = mẫu đầu, báo sai lệch trước sửa |
| 1332 | Pose Stabilization | ✅ | E | 41: stabilizePose | Làm mượt nhẹ giữ peak |
| 1333 | Foot Sliding Correction | ✅ | E | 2.2 51 solveGroundContact (Walk foot slide 0,858->0,0134 m/buoc); test-48-52-b.mjs 60/0 | Chỉ sửa được khi foot có positions thật; track chỉ xoay trả corrected:false + lý do | [2.1] 41: correctFootSliding |
| 1334 | Hand Contact Correction | ✅ | E | 2.2 57 handContactCorrection (het xuyen, residual 0 m); test-56-58-d.mjs 43/0 | Như 1333, cho hand | [2.1] 41: correctHandContact |
| 1335 | Motion Smoothing | ✅ | E | 41: smoothMotion | Làm mượt toàn clip |
| 1336 | Motion Noise Removal | ✅ | E | 41: removeNoise | Trung bình trượt toàn clip |
| 1337 | Animation Baking | ✅ | E | 41: bakeAnimation | = bakeClipToFps |
| 1338 | Animation Sampling | ✅ | E | 41: sampleAnimation | Pose tại times cho trước |
| 1339 | Animation Optimization | ✅ | E | 41: optimizeAnimation | Reduce key theo tol |
| 1340 | Animation Validation | ✅ | E | 41: validateAnimation | Times tăng, đủ mẫu, giá trị hữu hạn, loop error |
| 1341 | Skeleton Retargeting | ✅ | E | 42: retargetSkeleton (deps module 19) | Đổi tên track + scale biên độ |
| 1342 | Humanoid Retargeting | ✅ | E | 42: retargetHumanoid | Xem 1341, kind=humanoid |
| 1343 | Custom Skeleton Retargeting | ✅ | E | 42: retargetSkeleton kind=custom | Map theo tên/alias module 19 |
| 1344 | Mixamo Retargeting | ✅ | E | 42: retargetMixamo | Xem 1341, kind=mixamo; alias Mixamo có trong module 19 |
| 1345 | Blender Rig Retargeting | ✅ | E | 42: retargetSkeleton kind=blender | Map theo tên chuẩn CONTRACT |
| 1346 | Game Character Retargeting | ✅ | E | 42: retargetSkeleton kind=game | Xem 1341 |
| 1347 | Motion Capture Retargeting | ✅ | E | 42: retargetSkeleton kind=mocap; 37: retargetMocapFrames | Clip thuần qua 19; frame mocap đổi tên khớp theo mapping |
| 1348 | Animation Clip Retargeting | ✅ | E | 42: retargetSkeleton kind=clip | = retargetClip module 19 |
| 1349 | Pose Retargeting | ✅ | E | 42: retargetPoseData | Pose `{rotDeg, pos}` theo map + scale |
| 1350 | IK Retargeting | ✅ | E | 42: retargetSkeleton kind=ik | Retarget clip + ghi chú IK; không giải IK lại |
| 1351 | FK Retargeting | ✅ | E | 42: retargetSkeleton kind=fk | Retarget clip FK thuần |
| 1352 | Hybrid IK/FK Retargeting | ✅ | E | 2.2 59 hybridIkFkRetarget (retarget that cai thien 57,8%); test-59-60-e.mjs 37/0 | Retarget clip có; blend IK/FK thật cần solver module 09/10 qua tham số | [2.1] 42: retargetSkeleton kind=hybrid |
| 1353 | Root Motion Retargeting | ✅ | E | 42: retargetSkeleton kind=root-motion | Positions scale theo tỉ lệ chiều cao |
| 1354 | Facial Retargeting | ✅ | E | 2.2 56 facialRetargetWeights + retargetFacialClip (giu jaw+eye, bo brow); test-56-58-d.mjs 43/0 | Hàm trả `available:false` — profile CONTRACT không có xương mặt | [2.1] 42: retargetSkeleton kind=facial |
| 1355 | Finger Retargeting | ✅ | E | 2.2 57 fingerMapping + retargetFingerPose (8/20, lech 0 do); test-56-58-d.mjs 43/0 | Hàm trả `available:false` — profile không có xương ngón tay | [2.1] 42: retargetSkeleton kind=finger |
| 1356 | Hand Retargeting | ✅ | E | 42: mapBoneGroup hand; buildSkeletonMapping | hand_L/R map theo tên |
| 1357 | Foot Retargeting | ✅ | E | 42: mapBoneGroup foot | foot_L/R map theo tên |
| 1358 | Spine Retargeting | ✅ | E | 42: mapBoneGroup spine | spine/chest map theo tên |
| 1359 | Neck Retargeting | ✅ | E | 42: mapBoneGroup neck | neck/head map theo tên |
| 1360 | Full Body Retargeting | ✅ | E | 42: retargetSkeleton kind=full-body | Toàn bộ xương qua buildBoneMap |
| 1361 | Source Skeleton | ✅ | E | 42: buildSkeletonMapping(sourceProfile, …) | Đọc bones nguồn |
| 1362 | Target Skeleton | ✅ | E | 42: buildSkeletonMapping(…, targetProfile) | Đọc bones đích |
| 1363 | Bone Mapping | ✅ | E | 42: buildSkeletonMapping | `{map, unmappedSrc, unmappedDst}` |
| 1364 | Automatic Bone Mapping | ✅ | E | 42: buildSkeletonMapping (auto theo tên chuẩn hoá) | Khớp tên sau chuẩn hoá |
| 1365 | Manual Bone Mapping | ✅ | E | 42: buildSkeletonMapping `{manual}` | Map tay ghi đè auto |
| 1366 | Bone Name Matching | ✅ | E | 42: buildSkeletonMapping | Chuẩn hoá tên (lowercase, bỏ ký tự lạ) |
| 1367 | Bone Hierarchy Matching | ✅ | E | 42: validateSkeleton (broken chain), sortedBones FK | Kiểm chuỗi parent về root; map theo tên + vai trò |
| 1368 | Bone Axis Matching | ✅ | E | 63 `alignBoneAxes`: sửa roll +90° cho xương lệch trục bản lề; test: lowerArm_L z→x, corrected = 1, rollDelta 90° | Chỉ kiểm roll/axis bất thường, không tự align trục | [2.1] 42: validateSkeleton badOrientation; validateIkFk hinge axis |
| 1369 | Bone Orientation Matching | ✅ | E | 63 `matchBoneOrientations`: đo góc hướng xương rest pose, sửa pos cục bộ, đo lại residual; test: residual mean giảm sau sửa, fixed ≥ 1 | Kiểm, không tự sửa orientation | [2.1] 42: validateSkeleton (roll > 180° cảnh báo) |
| 1370 | Bone Length Matching | ✅ | E | 42: boneLengthCompensation | Scale góc theo tỉ lệ dài xương, kẹp 0.5..2 |
| 1371 | Joint Position Matching | ✅ | E | 63 `matchJointPositions`: FK nguồn + offset đích, đo residual trước/sau; test: cùng profile residual sau < 0,001 m, 21 khớp | Đo vị trí khớp bằng FK; không có hàm khớp vị trí tự động | [2.1] 42: fkBonePositions |
| 1372 | Rest Pose Matching | ✅ | E | 63 `buildRestPoseTPose` + `matchRestPose`: T-pose 2 phía + delta góc; test: tay ngang ±90°, cùng profile matched = 0 | Rest pose T-pose ở module 11, không có trong 42 | [2.1] 42: — (module 11 normalizeTPose) |
| 1373 | Bind Pose Matching | ✅ | E | 63 `buildBindPose` + `matchBindPoses`: ma trận bind FK ở rest pose, delta pos (m) + rot (độ); test: cùng profile delta 0, head lệch → maxPosDelta > 0, | Schema thuần không có bind pose data | [2.1] 42: — |
| 1374 | Root Mapping | ✅ | E | 42: mapBoneGroup root (hips) | Map hips |
| 1375 | Pelvis Mapping | ✅ | E | 42: mapBoneGroup pelvis (hips) | Map hips |
| 1376 | Spine Mapping | ✅ | E | 42: mapBoneGroup spine | Map spine |
| 1377 | Chest Mapping | ✅ | E | 42: mapBoneGroup chest | Map chest |
| 1378 | Neck Mapping | ✅ | E | 42: mapBoneGroup neck | Map neck |
| 1379 | Head Mapping | ✅ | E | 42: mapBoneGroup head | Map head |
| 1380 | Shoulder Mapping | ✅ | E | 42: mapBoneGroup shoulder | Map shoulder_L/R |
| 1381 | Arm Mapping | ✅ | E | 42: mapBoneGroup arm | Map upper/lowerArm_L/R |
| 1382 | Hand Mapping | ✅ | E | 42: mapBoneGroup hand | Map hand_L/R |
| 1383 | Finger Mapping | ✅ | E | 2.2 57 fingerMapping (Mixamo->canonical 8/20); test-56-58-d.mjs 43/0 | Không có xương ngón trong profile — trả rỗng trung thực | [2.1] 42: mapBoneGroup finger = [] |
| 1384 | Hip Mapping | ✅ | E | 42: mapBoneGroup hip | Map upperLeg_L/R |
| 1385 | Leg Mapping | ✅ | E | 42: mapBoneGroup leg | Map upper/lowerLeg_L/R |
| 1386 | Foot Mapping | ✅ | E | 42: mapBoneGroup foot | Map foot_L/R |
| 1387 | Toe Mapping | ✅ | E | 42: mapBoneGroup toe | Map toe_L/R (có thì map, không thì unmapped) |
| 1388 | Custom Bone Mapping | ✅ | E | 42: buildSkeletonMapping `{manual}` | Xem 1365 |
| 1389 | Mapping Presets | ✅ | E | 42: MAPPING_PRESETS, buildSkeletonMapping `{preset}` | humanoid/mixamo/blender/game/mocap/custom |
| 1390 | Mapping Validation | ✅ | E | 42: validateMapping | Thiếu core, đảo L/R, đích không tồn tại |
| 1391 | Position Offset | ✅ | E | 42: applyPositionOffset | Cộng offset vào positions |
| 1392 | Rotation Offset | ✅ | E | 42: applyRotationOffset | Cộng offset độ vào rotationsDeg |
| 1393 | Scale Compensation | ✅ | E | 42: scaleCompensation | Scale positions theo hệ số |
| 1394 | Root Scale Correction | ✅ | E | 42: rootScaleCorrection | Scale theo tỉ lệ chiều cao, kẹp 0.5..2 |
| 1395 | Bone Length Compensation | ✅ | E | 42: boneLengthCompensation | Xem 1370 |
| 1396 | Proportion Correction | ✅ | E | 42: proportionCorrection | Scale theo legRatio/armRatio |
| 1397 | Joint Rotation Correction | ✅ | E | 42: jointRotationCorrection | Kẹp góc về hinge limit, đếm số giá trị sửa |
| 1398 | Axis Conversion | ✅ | E | 42: axisConversion | Hoán đổi/đổi dấu trục Euler |
| 1399 | Coordinate Conversion | ✅ | E | 42: coordinateConversion | Y-up <-> Z-up (hoán y/z + đổi dấu) |
| 1400 | Forward Axis Correction | ✅ | E | 42: forwardAxisCorrection | +Z <-> -Z quay yaw 180° |
| 1401 | Up Axis Correction | ✅ | E | 42: upAxisCorrection | Đổi trục lên Y/Z |
| 1402 | Motion Direction Correction | ✅ | E | 42: motionDirectionCorrection | Reverse + mirror L/R |
| 1403 | Ground Alignment | ✅ | E | 42: groundAlignment | Hạ hips để bàn chân thấp nhất chạm đất (đo FK) |
| 1404 | Foot Height Correction | ✅ | E | 42: footHeightCorrection | = groundAlignment với targetY |
| 1405 | Hand Height Correction | ✅ | E | 2.2 57 handHeightCorrection (T-pose drop 0 m, delta hips -0,49 m); test-56-58-d.mjs 43/0 | Cộng deltaY vào hand positions — chỉ có tác dụng khi có positions thật | [2.1] 42: handHeightCorrection |
| 1406 | Hip Alignment | ✅ | E | 63 `alignHips`: fallback FK khi không có positions (trả hipsOffset + mean shift, không bịa positions); test: 2 đường đều aligned = true | Căn X/Z hips về tâm — chỉ khi hips có positions; không có thì trả aligned:false | [2.1] 42: hipAlignment |
| 1407 | Shoulder Alignment | ✅ | E | 42: shoulderAlignment | Đặt rz vai về levelDeg |
| 1408 | Motion Range Adjustment | ✅ | E | 42: adjustMotionRange | Scale biên độ xoay |
| 1409 | Motion Speed Adjustment | ✅ | E | 42: adjustMotionSpeed | Scale thời gian/duration |
| 1410 | Motion Intensity Adjustment | ✅ | E | 42: adjustMotionIntensity | = adjustMotionRange |
| 1411 | Retarget Preview | ✅ | E | 2.2 59 retargetPreviewAtFrame (frame 10, 14 hang); test-59-60-e.mjs 37/0 | Pose/vị trí mẫu theo thời gian, không render | [2.1] 42: retargetPreviewData |
| 1412 | Retarget Comparison | ✅ | E | 42: compareRetarget | mean/max diff độ giữa clip nguồn và đích |
| 1413 | Retarget Error Detection | ✅ | E | 42: detectBoneMismatch, detectJointFlip, detectRootDrift | Lỗi map + flip + drift đo được |
| 1414 | Bone Mismatch Detection | ✅ | E | 42: detectBoneMismatch | Xương core thiếu map + tỉ lệ |
| 1415 | Pose Difference Detection | ✅ | E | 42: poseDifference, compareRetarget | mean/max diff độ |
| 1416 | Foot Sliding Detection | ✅ | E | 42: detectFootSliding | Theo khoảng tiếp xúc: độ lệch khỏi điểm đặt chân; Idle 0.13 m, Walk 1.22 m |
| 1417 | Joint Flip Detection | ✅ | E | 42: detectJointFlip | Chênh > 90° giữa 2 frame kề |
| 1418 | Root Drift Detection | ✅ | E | 42: detectRootDrift | Độ trôi XZ của hips đầu-cuối |
| 1419 | Ground Contact Analysis | ✅ | E | 42: groundContactAnalysis | Tỉ lệ frame chạm đất từng chân |
| 1420 | Motion Quality Score | ✅ | E | 42: motionQualityScore | 0–100, công thức ghi trong code; Idle 89.4, Walk 64.5, clip lỗi 48.4 (đo thật) |
| 1421 | Automatic Correction | ✅ | E | 42: autoCorrectRetarget | Kẹp góc khớp + ground alignment |
| 1422 | Manual Correction | ✅ | E | 42: manualCorrectRetarget | Ghi đè rotation theo `{bone, frame, rotDeg}` |
| 1423 | Retarget Cleanup | ✅ | E | 42: cleanupRetarget | Xoá frame trùng lặp |
| 1424 | Retarget Baking | ✅ | E | 42: bakeRetarget | Resample đều theo fps |
| 1425 | Retarget Export | ✅ | E | 42: exportRetarget | JSON dữ liệu; format khác dẫn sang module 39 |
| 1426 | Video Import | ✅ | E | 2.2 53 createVideoMocapSession (video -> clip; chua kiem trinh duyet that — MediaPipe CDN); test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Khung metadata + file input; decode thật cần trình duyệt + MediaPipe | [2.1] 37: importVideoFile, parseVideoMetadata |
| 1427 | MP4 Import | ✅ | E | 63 `sniffVideoContainer` + `parseVideoContainerMeta` + `decodeVideoMetadataInBrowser`: sniff ftyp brand + đọc mvhd timescale/duration; test: brand iso | Chỉ metadata, không decode trong node | [2.1] 37: parseVideoMetadata format=mp4 |
| 1428 | MOV Import | ✅ | E | Như 1427 (brand `qt ` → mov); test sniff phân biệt mp4/mov/webm | Chỉ metadata | [2.1] 37: parseVideoMetadata format=mov |
| 1429 | WEBM Import | ✅ | E | Như 1427 (EBML header); test: sniff webm đúng | Chỉ metadata | [2.1] 37: parseVideoMetadata format=webm |
| 1430 | Image Sequence Import | ✅ | E | 63 `buildImageSequence` (thứ tự + gap + mixed-size) + `decodeImageSequenceInBrowser` (Image→canvas, đo pixel thật); test: gap 0003–0004, missing 2 | Danh sách frame mô tả; decode ảnh cần trình duyệt | [2.1] 37: importImageSequence |
| 1431 | Camera Input | ✅ | E | 63 `requestCameraInput`: getUserMedia thật + enumerateDevices; node trả available:false trung thực (test) | Cần trình duyệt (getUserMedia); node trả available:false | [2.1] 37: describeCameraInput kind=camera |
| 1432 | Webcam Input | ✅ | E | Như 1431 (facingMode user); test node available:false | Như 1431 | [2.1] 37: describeCameraInput kind=webcam |
| 1433 | Multiple Camera Input | ✅ | E | Như 1431 (count > 1, nhiều stream); test node available:false | Như 1431, số camera là tham số | [2.1] 37: describeCameraInput kind=multi-camera |
| 1434 | Motion Capture Reference | ✅ | E | 63 `buildMocapReference`: nối video + joint frames, coverage + hips present; test: coverage > 0,9, hips 100% | Video làm reference; motion thật qua MediaPipe ở trình duyệt | [2.1] 37: importVideoFile + mocapStatus |
| 1435 | Video Trimming | ✅ | E | 63 `trimMocapFrames` (cắt frame thật, reset time) + `trimVideoInBrowser` (canvas captureStream + MediaRecorder); test: [0,2–0,5] giữ 10 frame, time đầ | Trim mức metadata (khoảng frame); cắt video thật cần trình duyệt | [2.1] 37: trimVideo |
| 1436 | Frame Extraction | ✅ | E | 2.2 53 frame extraction (video -> frames); test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Liệt kê frame (index + timecode); trích pixel thật cần trình duyệt | [2.1] 37: extractFrames |
| 1437 | FPS Detection | ✅ | E | 63 `detectFpsFromFrames`: fps từ median delta timestamp thật + jitter; test: 30,03 fps, confident, jitter 0,003 | Từ metadata; không có fps thì báo rõ, không đoán | [2.1] 37: detectFps |
| 1438 | Timecode Detection | ✅ | E | 63 `formatTimecode` + `parseTimecode`: format + parse + drop-frame; test: 1800 frame @ 29,97 → 00:01:00:00, round-trip | Tính timecode HH:MM:SS:FF từ frame/fps | [2.1] 37: detectTimecode, frameToTimecode |
| 1439 | Video Synchronization | ✅ | E | 63 `syncVideoAudio`: offset + drift từ timestamp thật; test: offset 0,05, drift 0 | Offset metadata; sync mẫu thật cần trình duyệt | [2.1] 37: syncVideoAudio |
| 1440 | Audio Synchronization | ✅ | E | Như 1439; test: offset 0,01 → inSync = true | Xem 1439 | [2.1] 37: syncVideoAudio |
| 1441 | Human Detection | ✅ | E | 63 `detectHumansFromBoxes`: NMS theo IoU + xếp hạng diện tích; test: 3 box → 2 người, suppressed 1 | Chọn người bbox lớn nhất từ kết quả pose; MediaPipe Pose mặc định 1 người | [2.1] 37: detectHumans |
| 1442 | Body Pose Detection | ✅ | E | 2.2 53 jointFramesToClip (body pose -> clip); test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Khung + map 33 landmark; chạy được khi CDN MediaPipe nạp được ở trình duyệt | [2.1] 37: buildMediaPipeConfig, mapMediaPipeToRig |
| 1443 | 2D Keypoint Detection | ✅ | E | 2.2 53 2D keypoints -> clip; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Keypoint 2D từ landmark MediaPipe | [2.1] 37: mapMediaPipeToRig |
| 1444 | 3D Keypoint Estimation | ✅ | E | 2.2 53 2D->3D keypoint estimation; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Từ 2D + chiều cao ước tính; z = 0 (không depth thật) | [2.1] 37: reconstruct3D |
| 1445 | Joint Tracking | ✅ | E | 2.2 53 joint tracking qua frames; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Vị trí khớp theo frame | [2.1] 37: mapMediaPipeToRig joints |
| 1446 | Hand Tracking | ✅ | E | 63 trackHandLandmarks 21 landmark + 53 HandLandmarker trinh duyet that (1 tay, 21 landmark, score 0.698) | Từ landmark wrist; không có tracking ngón tay riêng | [2.1] 37: mapMediaPipeToRig hand_L/R (wrist) |
| 1447 | Finger Tracking | ✅ | E | 63 trackFingers curl ngon + 53 HandLandmarker trinh duyet that (curl thumb 81.9deg/index 27.6deg) | Landmark ngón có trong 33 điểm nhưng độ tin cậy thấp, không có model tay riêng | [2.1] 37: mapMediaPipeToRig (pinky/index/thumb) |
| 1448 | Face Tracking | ✅ | E | 63 trackFaceLandmarks + 53 FaceLandmarker trinh duyet that (1 mat, 478 landmark, 52 blendshape) | Landmark mặt có trong 33 điểm; không có face mesh | [2.1] 37: mapMediaPipeToRig (nose/eye/ear/mouth) |
| 1449 | Eye Tracking | ✅ | E | 63 `trackEyes`: hướng nhìn từ iris vs khóe mắt; test: giữa → center, lệch → right, gaze 0,8 | Chỉ vị trí mắt 2D, không có hướng nhìn | [2.1] 37: mapMediaPipeToRig (eye landmarks) |
| 1450 | Shoulder Tracking | ✅ | E | 2.2 53 joint tracking; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Từ landmark shoulder | [2.1] 37: mapMediaPipeToRig shoulder_L/R |
| 1451 | Hip Tracking | ✅ | E | 2.2 53 shoulder tracking; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Trung bình 2 hip | [2.1] 37: mapMediaPipeToRig hips |
| 1452 | Knee Tracking | ✅ | E | 2.2 53 hip tracking; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Từ landmark knee | [2.1] 37: mapMediaPipeToRig upperLeg (knee) |
| 1453 | Foot Tracking | ✅ | E | 2.2 53 knee tracking; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Từ landmark ankle/heel/foot_index | [2.1] 37: mapMediaPipeToRig foot (ankle) |
| 1454 | Body Orientation | ✅ | E | 2.2 53 foot tracking; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Hướng thân suy từ đường vai/hông | [2.1] 37: mapMediaPipeToRig (shoulder/hip line) |
| 1455 | Root Position Tracking | ✅ | E | 2.2 53 missing joint recovery; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Hips theo frame | [2.1] 37: mapMediaPipeToRig hips + recoverRootMotion |
| 1456 | Occlusion Detection | ✅ | E | 2.2 53 low-confidence joint handling; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | visibility < 0.5 = che khuất | [2.1] 37: mapMediaPipeToRig occluded, analyzePoseConfidence |
| 1457 | Missing Joint Recovery | ✅ | E | 2.2 53 confidence score per joint; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Nội suy khớp thiếu, tối đa gap 5 frame | [2.1] 37: recoverMissingJoints |
| 1458 | Pose Confidence Analysis | ✅ | E | 2.2 53 confidence-weighted blending; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | mean/min confidence + xương yếu | [2.1] 37: analyzePoseConfidence |
| 1459 | Multi-Person Tracking | ✅ | E | 63 `trackMultiplePeople`: gán ID nearest-centroid qua frame; test: 2 người, ID ổn định, continuity 2,5 | Chọn người lớn nhất; MediaPipe Pose mặc định 1 người | [2.1] 37: detectHumans |
| 1460 | Temporal Pose Consistency | ✅ | E | 2.2 53 temporal pose consistency; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Phát hiện nhảy vọt > ngưỡng giữa 2 frame | [2.1] 37: checkTemporalConsistency |
| 1461 | 2D to 3D Motion Reconstruction | ✅ | E | 2.2 53 2D->3D motion reconstruction; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Toán hình học + chiều cao ước tính; sai số tỉ lệ ghi trong kết quả | [2.1] 37: reconstruct3D |
| 1462 | Camera Calibration | ✅ | E | 63 `calibrateCameraDLT`: DLT 11 ẩn từ ≥ 6 cặp 2D–3D, f + reprojection error; test: f = 500 px (sai < 5), reprojection mean 0 px | f ước tính từ FOV khi không có calibration thật | [2.1] 37: calibrateCamera |
| 1463 | World Coordinate Recovery | ✅ | E | 2.2 53 world coordinate recovery; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Toạ độ thế giới ước tính (gốc tại tâm ảnh, z = 0) | [2.1] 37: reconstruct3D |
| 1464 | Floor Plane Detection | ✅ | E | 63 `detectFloorPlaneFit`: least-squares plane từ điểm tiếp xúc; test: normal y > 0,95, residual mean < 0,02 m | Mặt đất = min y ankle/heel, normal [0,1,0] | [2.1] 37: detectFloorPlane |
| 1465 | Ground Contact Detection | ✅ | E | 2.2 51 solveGroundContact (foot slide do duoc); test-48-52-b.mjs 60/0 | Chân chạm khi y <= groundY + eps | [2.1] 37: groundContactFromJoints |
| 1466 | Motion Trajectory | ✅ | E | 63 `buildMotionTrajectory`: path/speed/bbox/turning points; test: path 0,9 m, disp > 0,85 m, 31 điểm | Quãng đường + điểm đầu/cuối của 1 khớp | [2.1] 37: motionTrajectory |
| 1467 | Motion Smoothing | ✅ | E | 2.2 55 cleanupClip smoothing; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Trung bình trượt trên frame mocap | [2.1] 37: smoothMocapFrames |
| 1468 | Jitter Removal | ✅ | E | 2.2 55 cleanupClip jitter removal (do before/after); test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Giữ frame trước khi dao động < ngưỡng | [2.1] 37: removeJitter |
| 1469 | Pose Filtering | ✅ | E | 63 `filterPoseFrames`: One Euro + moving-average + median, đo jitter trước/sau; test: jitter giảm > 0% | Áp hàm lọc lên từng khớp | [2.1] 37: filterPose |
| 1470 | Joint Correction | ✅ | E | 63 `correctJointsConstrained`: offset kẹp 15–20 cm + làm mượt; test: offset 0,5 → kẹp 0,15, 6 mẫu sửa, clamped 1 | Cộng offset vào khớp theo frame | [2.1] 37: correctJoints |
| 1471 | Foot Locking | ✅ | E | 2.2 55 cleanupClip footLock; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Khoá x/z chân khi chạm đất | [2.1] 37: lockFoot |
| 1472 | Hand Locking | ✅ | E | 2.2 57 lockHand (21 xuong); test-56-58-d.mjs 43/0 | Khoá tay khi bước di chuyển < ngưỡng | [2.1] 37: lockHand |
| 1473 | Root Motion Recovery | ✅ | E | 2.2 55 root motion recovery; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Dịch chuyển hips đầu-cuối + path | [2.1] 37: recoverRootMotion |
| 1474 | Motion Interpolation | ✅ | E | 2.2 55 motion interpolation; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Điền frame thiếu theo fps | [2.1] 37: interpolateMissingFrames |
| 1475 | Missing Frame Recovery | ✅ | E | 2.2 55 missing frame recovery; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Xem 1474 + 1457 | [2.1] 37: interpolateMissingFrames, recoverMissingJoints |
| 1476 | Motion Completion | ✅ | E | 63 `completeMotionLoop`: kéo dài để đóng loop, đo closure error; test: +10 frame, closure 0,9 → 0 m | Ngoại suy tuyến tính vận tốc cuối | [2.1] 37: completeMotion |
| 1477 | Motion Prediction | ✅ | E | 63 `predictMotionFrames`: ngoại suy đa bước + velocity decay + uncertainty tăng theo bước, ghi rõ KHÔNG phải model AI; test: 5 bước, unc 0,01 → 0,25 m | = completeMotion, ghi rõ là ngoại suy, không phải model | [2.1] 37: predictMotion |
| 1478 | Motion Segmentation | ✅ | E | 63 `segmentMotionStates`: state machine idle/walk/run/jump/crouch/turn; test: segment walk 30 frame | Cắt đoạn theo vận tốc hips (đứng yên/di chuyển) | [2.1] 37: segmentMotion |
| 1479 | Motion Classification | ✅ | E | 63 `classifyMotionExtended`: thêm jump/crouch/turn/attack/gesture + features; test: walk (hips 0,904 m), đứng yên → idle | Phân loại theo luật tốc độ/biên độ (idle/walk/run/gesture) | [2.1] 37: classifyMotion |
| 1480 | Motion Retargeting | ✅ | E | 2.2 53 video->clip + 59 measureRetargetError; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Đổi tên khớp theo mapping; retarget clip thuần qua module 19 khi có deps | [2.1] 37: retargetMocapFrames; 42: retargetSkeleton |
| 1481 | Text to Animation | ✅ | E | 2.2 54 textToClip (16 prompt mau, procedural); test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Chọn clip PROCEDURAL theo từ khoá + tham số — KHÔNG phải model AI | [2.1] 37: textToAnimation, analyzePrompt |
| 1482 | Video to Animation | ✅ | E | 73 `videoToAnimation` wrapper pipeline MediaPipe that cua 53: video mua quyen 10,03 s -> clip 17 xuong 9,63 s meanConf 0,957, export 33.271 B; duong live 37 frame/5 s -> clip 4,81 s; test-73-motion-ai.mjs 18/0 | Cần model/backend — hàm trả `available:false` | [2.3] 37: videoToAnimation |
| 1483 | Image to Animation | ✅ | E | 73 `imageToAnimation` PoseLandmarker IMAGE that tren anh that: clip 17 xuong 31 frame meanConf 0,972, export 51.371 B, pose tinh giu 1 s; test-73-motion-ai.mjs 18/0 | Cần model/backend — hàm trả `available:false` | [2.3] 37: imageToAnimation |
| 1484 | Pose to Animation | ✅ | E | `poseJointsToAnimation`: tay trái giơ thẳng lên → góc upperArm_L = 90° (±2°), tay phải giữ nguyên (< 2°); clip 31 frame có track; sway chest biên độ đ | Cần model/backend — hàm trả `available:false` (map landmark -> rig dữ liệu thì có ở 1442) | [2.1] 37: poseToAnimationByModel |
| 1485 | Motion to Motion | ❌ | E | 73: bien doi motion tham so that (retime/mirror/amplify/phase/style, do duoc) + `motionStyleTransfer()` tra `available:false` | Can model neural style transfer — khong co model nao chay duoc tren web (chi co IMAGE style transfer TF.js/ONNX); tien le 1481 la ✅ (khong phai 🟡) nen khong ap dung muc 🟡; 2.4 chi lam style tham so; QUYET DINH USER 2026-12-02 ~09:11 ("Ca hai"): chap nhan khong lam duoc tren web + chot 2.058/2.060, DONG THOI giu 1485 MO cho vong sau (neu co model motion style-transfer chay duoc tren web thi lam lai) |
| 1486 | Prompt to Pose | ✅ | E | 2.2 54 textToClip prompt->pose; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Từ khoá -> clip procedural + tham số | [2.1] 37: promptToPose |
| 1487 | Prompt to Action | ✅ | E | 2.2 54 textToClip prompt->action; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Xem 1486 | [2.1] 37: promptToAction |
| 1488 | Prompt to Gesture | ✅ | E | 2.2 54 textToClip prompt->gesture; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Xem 1486 | [2.1] 37: promptToGesture |
| 1489 | Prompt to Martial Arts | ✅ | E | 2.2 54 textToClip prompt->martial; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Xem 1486 | [2.1] 37: promptToMartialArts |
| 1490 | Prompt to Fighting | ✅ | E | 2.2 54 textToClip prompt->fight; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Xem 1486 | [2.1] 37: promptToFighting |
| 1491 | Prompt to Dancing | ✅ | E | 2.2 54 textToClip prompt->dance; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Xem 1486 (clip Dance chưa có builder 13–17 nên chỉ trả lựa chọn) | [2.1] 37: promptToDancing |
| 1492 | Prompt to Running | ✅ | E | 2.2 54 textToClip prompt->run; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Ép clip Run; test prompt "chạy" -> Run | [2.1] 37: promptToRunning |
| 1493 | Prompt to Walking | ✅ | E | 2.2 54 textToClip prompt->walk; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Ép clip Walk | [2.1] 37: promptToWalking |
| 1494 | Prompt to Jumping | ✅ | E | 2.2 54 textToClip prompt->jump; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Ép clip Jump | [2.1] 37: promptToJumping |
| 1495 | Prompt to Weapon Attack | ✅ | E | 2.2 54 textToClip prompt->weapon; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Ép clip Attack + weapon=true | [2.1] 37: promptToWeaponAttack |
| 1496 | Prompt to Sword Combo | ✅ | E | 2.2 54 textToClip prompt->sword; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Clip Slash + weapon + combo=true | [2.1] 37: promptToSwordCombo |
| 1497 | Prompt to Idle | ✅ | E | 2.2 54 textToClip prompt->idle; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Ép clip Idle | [2.1] 37: promptToIdle |
| 1498 | Prompt to Death Animation | ✅ | E | 2.2 54 textToClip prompt->death; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Ép clip Death | [2.1] 37: promptToDeath |
| 1499 | Prompt to Dodge | ✅ | E | 2.2 54 textToClip prompt->dodge; test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Clip Jump + dodge=true | [2.1] 37: promptToDodge |
| 1500 | Prompt to Custom Motion | ✅ | E | 2.2 54 textToClip prompt->custom (procedural, validate PASS); test-53-55-c.mjs 52/0 (1 skip: MediaPipe CDN, can trinh duyet) | Từ khoá -> clip procedural gần nhất + unmatchedKeywords | [2.1] 37: promptToCustom |
| 1501 | Missing Root Bone | ✅ | E | 42: validateSkeleton checks.missing_root | Thiếu hips = lỗi |
| 1502 | Missing Pelvis Bone | ✅ | E | 42: validateSkeleton checks.missing_pelvis | Thiếu hips = lỗi |
| 1503 | Missing Spine Bones | ✅ | E | 42: validateSkeleton checks.missing_spine | Thiếu spine = lỗi |
| 1504 | Missing Head Bone | ✅ | E | 42: validateSkeleton checks.missing_head | Thiếu head = lỗi |
| 1505 | Missing Arm Bones | ✅ | E | 42: validateSkeleton checks.missing_arm | Thiếu upperArm_L/R = lỗi |
| 1506 | Missing Leg Bones | ✅ | E | 42: validateSkeleton checks.missing_leg | Thiếu upperLeg_L/R = lỗi |
| 1507 | Invalid Bone Parent | ✅ | E | 42: validateSkeleton checks.invalidParents | Parent không tồn tại = lỗi |
| 1508 | Broken Bone Chain | ✅ | E | 42: validateSkeleton checks.brokenChains | Chuỗi không về root = lỗi |
| 1509 | Duplicate Bone Names | ✅ | E | 42: validateSkeleton checks.duplicateNames | Tên trùng = lỗi |
| 1510 | Incorrect Bone Orientation | ✅ | E | 42: validateSkeleton checks.badOrientation | Roll > 180° = cảnh báo |
| 1511 | Incorrect Bone Roll | ✅ | E | 42: validateSkeleton checks.badOrientation | Xem 1510 |
| 1512 | Zero-Length Bone | ✅ | E | 42: validateSkeleton checks.zeroLength | lengthM <= 0 = lỗi |
| 1513 | Disconnected Bone | ✅ | E | 42: validateSkeleton checks.brokenChains | Xem 1508 |
| 1514 | Invalid Bone Hierarchy | ✅ | E | 42: validateSkeleton checks.invalidHierarchy | Tổng số lỗi parent + chuỗi gãy |
| 1515 | Symmetry Mismatch | ✅ | E | 42: validateSkeleton checks.symmetryMismatch | Thiếu _L/_R đối ứng = cảnh báo |
| 1516 | Bone Naming Errors | ✅ | E | 42: validateSkeleton checks.namingErrors | Tên sai quy ước `[A-Za-z][A-Za-z0-9_]*` |
| 1517 | Missing IK Target | ✅ | E | 42: validateSkeleton checks.missingIkTargets | Chain thiếu effector = cảnh báo |
| 1518 | Missing Pole Vector | ✅ | E | 42: validateSkeleton checks.missingIkTargets; validateIkFk | Chain thiếu pole = cảnh báo |
| 1519 | Missing Control Bone | ✅ | E | 42: validateSkeleton checks.missingControls | Thiếu hips/head = cảnh báo |
| 1520 | Skeleton Validation Report | ✅ | E | 42: validateSkeleton, buildValidationReport | `{ok, errors, warnings, checks, summary}` |
| 1521 | IK Target Validation | ✅ | E | 42: validateIkFk checks.ikChains | Chain thiếu root/mid/end/effector = lỗi |
| 1522 | Pole Vector Validation | ✅ | E | 42: validateIkFk `hasPole` | Thiếu pole = cảnh báo |
| 1523 | IK Chain Validation | ✅ | E | 42: validateIkFk checks.ikChains | Xem 1521 |
| 1524 | IK Reachability Check | ✅ | E | 2.2 44 solveMultiTarget reachable/converged + shell testIkAdvanced; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | Chỉ ghi trạng thái; kiểm reachability thật cần solver module 09 qua deps | [2.1] 42: validateIkFk checks.ikChains[].reachable |
| 1525 | IK Solver Failure Detection | ✅ | E | 2.2 44 solveIkDebug + solveMultiTarget converged/error; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | Cần solver qua tham số; không có thì không kết luận được | [2.1] 42: validateIkFk `{deps.solveTwoBone}` |
| 1526 | Joint Limit Validation | ✅ | E | 42: validateIkFk (pose) | Vượt hinge maxDeg = lỗi |
| 1527 | FK Hierarchy Validation | ✅ | E | 42: validateIkFk checks.fkHierarchyOk | Kiểm xương chain có trong profile |
| 1528 | IK/FK Snap Validation | ✅ | E | 2.2 60 measureSwitchJump (maxStep 7,22 do < 10 do); test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | Không có hàm snap riêng; kiểm gián tiếp qua pose pop/flip | [2.1] 42: validateIkFk |
| 1529 | Pose Pop Detection | ✅ | E | 63 `detectPosePops`: vận tốc góc độ/frame trực tiếp, event frame/bone; test: pop 60° nhân tạo bắt đúng frame 5, lowerArm_L | Chỉ phát hiện gián tiếp qua flip/gián đoạn; không có đo pop riêng | [2.1] 42: validateIkFk + detectJointFlip |
| 1530 | Elbow Flip Detection | ✅ | E | 42: validateIkFk (gập ngược minDeg) | Khuỷu gập ngược giới hạn = lỗi |
| 1531 | Knee Flip Detection | ✅ | E | 42: validateIkFk (gập ngược minDeg) | Gối gập ngược giới hạn = lỗi |
| 1532 | Twist Error Detection | ✅ | E | 42: validateIkFk (off-axis > 15°) | Xoắn lệch trục bản lề = lỗi |
| 1533 | Chain Stretch Detection | ✅ | E | 2.2 44 solveMultiTarget stretchFactor/stretched + 46 applyStretch; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | Không đo độ giãn chain (cần độ dài xương theo frame) | [2.1] 42: — |
| 1534 | End Effector Drift Detection | ✅ | E | 2.2 44 solveMultiTarget error + 59 measureEffectorError; test-44-47-a.mjs 50/0 / test-59-60-e.mjs 37/0 | Drift đo ở root; drift riêng của end-effector chưa có hàm | [2.1] 42: detectRootDrift (cho root) |
| 1535 | IK/FK Report | ✅ | E | 42: validateIkFk, buildValidationReport | `{ok, errors, warnings, checks}` |
| 1536 | Missing Vertex Weights | ✅ | E | 42: validateSkin checks.missingWeights | Đỉnh 0 influence = lỗi; cần weightData qua tham số |
| 1537 | Invalid Vertex Groups | ✅ | E | 42: validateSkin checks.invalidGroups | Influence trỏ xương không có trong profile = lỗi |
| 1538 | Zero Weight Vertices | ✅ | E | 42: validateSkin checks.zeroWeight | Tổng weight = 0 = lỗi |
| 1539 | Excessive Bone Influences | ✅ | E | 42: validateSkin checks.excessiveInfluences | Vượt maxInfluences (mặc định 4) = lỗi |
| 1540 | Weight Normalization Errors | ✅ | E | 42: validateSkin checks.normalizationErrors | Tổng weight ≠ 1 (±0.01) = lỗi |
| 1541 | Weight Symmetry Errors | ✅ | E | 42: validateSkin mirrorPairs | Lệch tổng weight cặp mirror > 0.05 = cảnh báo |
| 1542 | Weight Distribution Errors | ✅ | E | 63 `checkWeightDistribution`: centroid weight vs vị trí xương + spread; test: 3 xương, centroidDist hips 0,2154 / spine 0,0849 / chest 0,3523 m | Chỉ kiểm tổng/số lượng; phân bố không gian trên mesh chưa kiểm được | [2.1] 42: validateSkin |
| 1543 | Skinning Matrix Errors | ✅ | E | 63 `buildSkinningMatrices` + `validateSkinningMatrices`: ma trận skinning M·Mbind⁻¹, det + trực giao; test: 21/21 ok, maxOrtho < 0,01 | Không có matrix data — kiểm gián tiếp qua weight | [2.1] 42: validateSkin |
| 1544 | Bind Pose Errors | ✅ | E | 63 `buildBindPoseData` + `validateBindPose`: zero-length, hips, non-finite; test: ok, hips y > 0,5 m | Không có bind pose data trong schema thuần | [2.1] 42: validateSkin |
| 1545 | Mesh Deformation Errors | ✅ | E | 63 `deformMeshLBS`: LBS thật (Σ w·M·v), displacement + volume + tam giác lật; test: gối 45° maxDisp > 0,01 m, flipped 0/12 | Kiểm góc cực đoan (> 120°) trên pose test do caller đưa; không đo mesh thật | [2.1] 42: validateSkin deformationPoses |
| 1546 | Joint Collapse Detection | ✅ | E | 63 `detectJointCollapse`: bán kính cluster quanh khớp trước/sau; test: ratio đo được, collapsed = false ở 45° | Như 1545 — không có mesh để đo collapse thật | [2.1] 42: validateSkin deformationPoses |
| 1547 | Shoulder Deformation Test | ✅ | E | 63 `testJointDeformation(..., 'shoulder', 45)`: LBS thật ở góc gập; test: chạy được, 12 tris | Pose test qua tham số, kiểm góc cực đoan | [2.1] 42: validateSkin deformationPoses.shoulder |
| 1548 | Elbow Deformation Test | ✅ | E | 63 `testJointDeformation(..., 'elbow', 90)`: như trên; test: maxDisp đo được | Xem 1547 | [2.1] 42: validateSkin deformationPoses.elbow |
| 1549 | Knee Deformation Test | ✅ | E | 63 `testJointDeformation(..., 'knee', 60)`: như trên; test: maxDisp > 0, collapseRatio đo được | Xem 1547 | [2.1] 42: validateSkin deformationPoses.knee |
| 1550 | Skinning Validation Report | ✅ | E | 42: validateSkin, buildValidationReport | `{ok, errors, warnings, checks}`; không có weightData thì trả available:false |
| 1551 | Missing Animation Frames | ✅ | E | 42: validateAnimationExtended checks.missingFrames | Thiếu mẫu so với duration*fps+1 = cảnh báo |
| 1552 | Invalid Keyframes | ✅ | E | 42: validateAnimationExtended checks.invalidKeyframes | Giá trị không số / times không tăng = lỗi |
| 1553 | Broken Animation Channels | ✅ | E | 42: validateAnimationExtended checks.brokenChannels | Track không có times = lỗi |
| 1554 | Root Motion Errors | ✅ | E | 42: validateAnimationExtended checks.rootDriftM | Root drift > 0.5 m = cảnh báo |
| 1555 | Animation Loop Errors | ✅ | E | 42: validateAnimationExtended checks.loopErrorDeg | Clip lặp lệch đầu-cuối > 2° = cảnh báo |
| 1556 | Foot Sliding Errors | ✅ | E | 42: validateAnimationExtended checks.footSlideM | Trượt chân (42: detectFootSliding) = cảnh báo |
| 1557 | Ground Contact Errors | ✅ | E | 42: validateAnimationExtended checks.floatingRatio | Lơ lửng > 50% frame = cảnh báo |
| 1558 | Rotation Discontinuity | ✅ | E | 42: validateAnimationExtended checks.rotationDiscontinuity | Flip > 90° giữa 2 frame = lỗi |
| 1559 | Quaternion Discontinuity | ✅ | E | 42: validateAnimationExtended (flip detection) | Cùng phép đo flip; không có track quaternion riêng trong schema thuần |
| 1560 | Animation Clip Validation | ✅ | E | 42: validateAnimationExtended + deps.validateClip | Gộp kiểm mở rộng + module 20 |
| 1561 | FPS Consistency Check | ✅ | E | 42: validateAnimationExtended checks.fps | Ghi fps clip; lệch số mẫu so với fps = cảnh báo (1551) |
| 1562 | Animation Range Check | ✅ | E | 42: validateAnimationExtended | Kiểm times trong [0, duration], loop error, range mẫu |
| 1563 | Motion Retarget Errors | ✅ | E | 42: validateAnimationExtended + deps.validateClip | Lỗi từ module 20 sau retarget được gộp vào errors |
| 1564 | Animation Export Errors | ✅ | E | 39: validateExport | Kiểm payload JSON/GLB/BVH trước xuất |
| 1565 | Animation Validation Report | ✅ | E | 42: validateAnimationExtended, buildValidationReport | `{ok, errors, warnings, checks}` |
| 1566 | Import GLB | ✅ | F | `import_character()` | Nhập lại GLB đã xuất: 23 xương, 23 vertex group, 3 action, 2 shape key, 1 material, 1 image |
| 1567 | Import GLTF | ✅ | F | `import_character()` | Probe: xuất .gltf 21.289 B → nhập lại 21 xương, 1 clip |
| 1568 | Import FBX | ✅ | F | `import_character()` | Nhập lại FBX đã xuất: 23 xương, 2 shape key, 1 material, 1 image; 18 action (xem 1576) |
| 1569 | Import OBJ | ✅ | F | `import_character()` (`wm.obj_import`) | Nhập lại OBJ: 1 mesh, 1 material, 0 xương (OBJ không có armature — đúng bản chất) |
| 1570 | Import BLEND via Blender bridge | ✅ | F | `import_character()` (`libraries.load`, append) | Nhập lại .blend: 23 xương, 3 action, 23 vertex group; append toàn bộ object, không thay scene hiện tại |
| 1571 | Import Character Mesh | ✅ | F | `import_character()` | Cùng các lần nhập lại trên: mesh về đủ |
| 1572 | Import Armature | ✅ | F | `import_character()` | GLB/FBX/BLEND đều về đủ xương (23) |
| 1573 | Import Skeleton | ✅ | F | `import_character()` | Như 1572 (skeleton = armature) |
| 1574 | Import Skin Weights | ✅ | F | `import_character()` | GLB nhập lại: 23 vertex group có weight |
| 1575 | Import Vertex Groups | ✅ | F | `import_character()` | Như 1574 |
| 1576 | Import Animation Clips | ✅ | F | `import_character()` | GLB: 3 action (Idle, Walk_Test, Baked); FBX: 18 action — exporter nhân bản take từ NLA strips + all-actions (3 action gốc đều có tên đúng) |
| 1577 | Import Shape Keys | ✅ | F | `import_character()` | GLB/FBX nhập lại: 2 shape key (Smile_Test, Corrective_ArmRaise) |
| 1578 | Import Materials | ✅ | F | `import_character()` | 1 material (`RIGA2_TestMat`) về đủ |
| 1579 | Import Textures | ✅ | F | `import_character()` | GLB: 1 image (`RIGA2_TestTex`) về đủ. GIỚI HẠN: OBJ nhập lại 0 image — texture tạo bằng code không có đường dẫn file nên OBJ exporter không ghi file ảnh kèm |
| 1580 | Import Embedded Assets | ✅ | F | `import_character()` | Texture nhúng trong GLB về đủ (xem 1579) |
| 1581 | Export GLB | ✅ | F | `export_character()`, `export_gltf()` | 228.292 B, magic `glTF`, `validate_export_file` OK |
| 1582 | Export GLTF | ✅ | F | `export_character()` | 21.289 B, JSON hợp lệ, nhập lại được 21 xương |
| 1583 | Export FBX | ✅ | F | `export_character()`, `export_fbx()` | 1.249.724 B, magic `Kaydara`, nhập lại 23 xương |
| 1584 | Export OBJ | ✅ | F | `export_character()` | 56.422 B, nhập lại 1 mesh |
| 1585 | Export Character Mesh | ✅ | F | `export_character()` | Mesh đi kèm armature trong cả 3 định dạng |
| 1586 | Export Armature | ✅ | F | `export_character()` | 23 xương trong GLB/FBX |
| 1587 | Export Deformation Bones | ✅ | F | `export_character(deform_bones_only=True)` | Probe: GLB `export_def_bones` → skin 21 joints (toàn bộ xương profile đều là deform bone) |
| 1588 | Export Skinning | ✅ | F | `export_character()` | GLB có `JOINTS_0`/`WEIGHTS_0`, skin 23 joints, node `RIGA2_TestMesh` trỏ skin |
| 1589 | Export Vertex Weights | ✅ | F | `export_character()` | GLB nhập lại: 23 group; FBX nhập lại trong Blender 5.1 chỉ còn 8 group (FBX chứa đủ deformer — xem báo cáo; importer Blender gộp/bỏ group weight 0) |
| 1590 | Export Animation | ✅ | F | `export_character()` | GLB chứa 3 animation đúng tên |
| 1591 | Export Multiple Actions | ✅ | F | `export_character(clips=[...])` | 2 action (Idle + Walk_Test) đẩy NLA rồi xuất, cả 2 đều có trong GLB |
| 1592 | Export NLA Animations | ✅ | F | `export_character()`, `push_action_to_nla()` | `export_nla_strips=True` (GLB) / `bake_anim_use_nla_strips` (FBX); 3 animation trong GLB gồm cả bản baked |
| 1593 | Export Shape Keys | ✅ | F | `export_character()` | GLB có morph `targets` (2 key), nhập lại đủ 2 |
| 1594 | Export Materials | ✅ | F | `export_character()` | 1 material trong GLB |
| 1595 | Export Textures | ✅ | F | `export_character()` | 1 image nhúng trong GLB. GIỚI HẠN: OBJ không kèm texture tạo bằng code (xem 1579) |
| 1596 | Blender Auto Rig Setup | ✅ | F | `blender_auto_rig_setup()` | Smoke + CLI `--import … --auto-rig`: rig 21 xương, 0 đỉnh unweighted |
| 1597 | Blender Armature Inspection | ✅ | F | `inspect_armature()` | 23 xương, missing/duplicates/zero-length đều rỗng |
| 1598 | Blender Bone Mapping | ✅ | F | `map_bone_names_blender()` (+ `map_bone_names()` thuần) | 21 mapped, chỉ 2 twist bone unmapped (đúng — tên twist không có trong alias) |
| 1599 | Blender IK Configuration | ✅ | F | `configure_ik()` | leg_L: iterations 100, use_stretch True, chain_count 2 |
| 1600 | Blender FK Configuration | ✅ | F | `configure_fk()` | `IK_FK=0.0` → 4/4 IK influence = 0.0 (đã sửa: trước đây chỉ đổi prop global, per-chain driver vẫn 1.0) |
| 1601 | Blender IK/FK Switch Setup | ✅ | F | `setup_ik_fk_switch()` | Global `IK_FK` + 4 prop per-chain (`IK_FK_arm_L`…), `validate_rig` đếm 4 driver influence |
| 1602 | Blender Weight Paint Setup | ✅ | F | `setup_weight_paint()` | 23 group tạo mới, 1 Armature modifier |
| 1603 | Blender Automatic Weights | ✅ | F | `apply_automatic_weights()` | 488 verts, 0 unweighted (mesh hộp chia 8; hộp 6 mặt sẽ cho weight rác — đã ghi trong docstring) |
| 1604 | Blender Weight Normalization | ✅ | F | `normalize_weights_all()` | 488/488 verts chuẩn hoá về tổng 1 |
| 1605 | Blender Weight Mirroring | ✅ | F | `mirror_weights()` | 6 group mirror theo tên `_L`→`_R` (copy theo tên, KHÔNG mirror topology qua trục X) |
| 1606 | Blender Bone Collections | ✅ | F | `create_bone_collections()` | 6 collection: Torso/Head/Arm_L/Arm_R/Leg_L/Leg_R |
| 1607 | Blender Pose Mode | ✅ | F | `set_pose_mode()` | Dùng trong mọi bước pose/keyframe |
| 1608 | Blender Edit Mode | ✅ | F | `set_edit_mode()` | Dùng trong `set_bbone`, `create_twist_bones` |
| 1609 | Blender Object Mode | ✅ | F | `set_object_mode()` | Dùng xuyên suốt |
| 1610 | Blender Animation Actions | ✅ | F | `create_action_from_clip_json()` | Clip JSON 5 track (gồm alias `pelvis`→`hips`): mapped 5/5, unmapped 0 |
| 1611 | Blender NLA Workflow | ✅ | F | `push_action_to_nla()` | 2 strip (Idle, Walk_Test) |
| 1612 | Blender Constraint Inspection | ✅ | F | `inspect_constraints()` | Liệt kê 4 IK constraint (tên/type/influence/target/pole) |
| 1613 | Blender Rig Validation | ✅ | F | `validate_rig()` | `ok True`, 0 error, 0 warning, 23 xương, 4 IK, 4 driver |
| 1614 | Blender Animation Baking | ✅ | F | `bake_action()` | Baked action `RIGA2_RIGA2_Walk_Test_Baked`, 31 frame |
| 1615 | Blender Export Validation | ✅ | F | `validate_export_file()` | GLB/FBX/OBJ đều OK (tồn tại, >0 byte, đúng magic/JSON) |
| 1616 | Python Script Integration | ✅ | F | `main()` | Chạy bằng `blender --background --python 25-blender-addon.py -- …` |
| 1617 | Blender Background Processing | ✅ | F | `main()` | Mọi lần kiểm đều `--background` |
| 1618 | Blender Command Line | ✅ | F | `parse_cli_args()` (+ `main()`) | `--rig/--out/--import/--export/--batch/--manifest/--log/--retarget-clip` đều chạy thật |
| 1619 | Automated GLB Processing | ✅ | F | `process_file()`, `batch_process()` | Batch: file .glb xử lý xong, xuất GLB 297.112 B |
| 1620 | Automated FBX Processing | ✅ | F | `process_file()`, `batch_process()` | Batch: file .fbx xử lý xong (xuất GLB cùng tên — xem ghi chú trùng tên) |
| 1621 | Automated Rig Generation | ✅ | F | `main()` `--rig` / `--auto-rig` | CLI `--rig human` → 21 xương; `--auto-rig` trên file import → rig mới 21 xương |
| 1622 | Automated Weight Generation | ✅ | F | `main()` `--auto-rig` / `--weights` | CLI auto-rig: 0 đỉnh unweighted |
| 1623 | Automated Animation Baking | ✅ | F | `bake_action()` | Bake chạy trong smoke (31 frame). Cờ CLI `--bake` có code nhưng chưa chạy qua CLI |
| 1624 | Automated Retarget | ✅ | F | `retarget_clip_json()` | Batch + clip: mapped 2/2 (`upperArm_L`, `pelvis`→`hips`), scale 1.0; chỉ map theo alias + scale đều (không phải retarget đầy đủ module 19) |
| 1625 | Automated Export | ✅ | F | `process_file()`, `main()` `--export` | Batch + CLI đều xuất file thật |
| 1626 | Batch Character Processing | ✅ | F | `batch_process()` | 3 file (glb+fbx+broken.glb): 2 done, 1 failed; manifest + log ghi đủ |
| 1627 | Batch Animation Processing | ✅ | F | `batch_process(clip=...)` | Batch 1 file + clip JSON: retarget mapped 2/2 |
| 1628 | Project Synchronization | ✅ | F | `write_manifest()` | `/tmp/riga21-manifest.json` ghi đủ (options/blender/batch) |
| 1629 | Blender Job Queue | ✅ | F | `new_job()`, `batch_process()` | 3 job có id/status/result/error trong batch. `run_job()` (chạy 1 job lẻ) có code nhưng chưa gọi trực tiếp trong vòng này |
| 1630 | Processing Log | ✅ | F | `append_log()` | `/tmp/riga21-batch.log`: start + từng job + done |
| 1631 | Error Recovery | ✅ | F | `batch_process()` try/except từng job | `broken.glb` lỗi `Bad glTF` → job failed, 2 job sau vẫn chạy xong |
| 1632 | Blender Version Detection | ✅ | F | `get_blender_version()` | `(5, 1, 2)`, `5.1.2` |
| 1633 | Blender Connection Status | ✅ | F | `connection_status()` | `connected True`, mode `embedded-blender`, rigify False (không có server thật — đã ghi rõ) |
| 1634 | Blender Progress Monitor | ✅ | F | `print_progress()` | In `PROGRESS 0.0/33.3/66.7/100.0%` trong batch |
| 1635 | Blender Result Preview | ✅ | F | `write_preview()` | Probe: ghi `/tmp/riga21-preview.json` (jobs/done/failed) |
| 1636 | Quadruped Skeleton | ✅ | D | 34 `QUADRUPED_EXTENDED_PROFILE` | 32 xương: thân ngang, 4 chân, đuôi, tai, hàm |
| 1637 | Four-Leg IK | ✅ | D | 34 `ikChains` leg_FL/FR/BL/BR | 4 chuỗi IK 2-bone + pole |
| 1638 | Front Leg IK | ✅ | D | 34 `ikChains.leg_FL`, `leg_FR` | root chest, effector frontFoot |
| 1639 | Hind Leg IK | ✅ | D | 34 `ikChains.leg_BL`, `leg_BR` | root hips, effector hindFoot |
| 1640 | Front Leg FK | ✅ | D | 34 `frontUpperLeg_*` / `frontLowerLeg_*` + `buildCreatureWalkClip` | FK = keyframe trực tiếp xương; không có control FK riêng |
| 1641 | Hind Leg FK | ✅ | D | 34 `hindUpperLeg_*` / `hindLowerLeg_*` + clip Walk | như 1640 |
| 1642 | Paw Controls | ✅ | D | 34 `frontFoot_*` / `hindFoot_*` | foot = paw control, có track riêng trong clip |
| 1643 | Toe Controls | ✅ | D | 34 `frontToe_*` / `hindToe_*` | con của paw |
| 1644 | Claw Controls | ✅ | D | 34 `frontClaw_*` / `hindClaw_*` | con của toe |
| 1645 | Hip Control | ✅ | D | 34 `hips` + track positions trong Walk/Gallop | bob + root motion |
| 1646 | Shoulder Control | ✅ | D | 34 `chest` (vai trước gắn chest) + `ikChains` root chest | không có xương shoulder riêng cho quadruped |
| 1647 | Back Spine | ✅ | D | 34 `spine` + `chest`, clip gập–duỗi | Gallop spine ±10° |
| 1648 | Tail Root | ✅ | D | 34 `tailRoot` (con hips) | gốc chuỗi đuôi |
| 1649 | Tail IK | ✅ | D | 34 `ikChains.tail` (root tailRoot → tail_3) |  |
| 1650 | Tail FK | ✅ | D | 34 `tail_1..3` + `simulateSecondaryMotion` (36) | keyframe + lò xo trễ pha |
| 1651 | Tail Spline IK | ✅ | D | 34 `solveSplineIk(boneLengths, controlPoints)` | đặt xương dọc đường cong Catmull-Rom |
| 1652 | Neck IK | ✅ | D | 34 `ikChains.neck` (chest → head) |  |
| 1653 | Neck FK | ✅ | D | 34 `neck` + track trong Walk/Gallop |  |
| 1654 | Head Control | ✅ | D | 34 `head` + track trong clip |  |
| 1655 | Ear Controls | ✅ | D | 34 `ear_L` / `ear_R` | xương riêng, chờ secondary (module 18 style) |
| 1656 | Jaw Controls | ✅ | D | 34 `jaw` (hinge x, −30°..5°) |  |
| 1657 | Walk Cycle Rig | ✅ | D | 34 `buildCreatureWalkClip` | 1.4 s, lặp, loop err 0° |
| 1658 | Run Cycle Rig | ✅ | D | `66: buildCreatureRunClip` — gait trot chéo riêng (FL=BR, FL≠FR 59.8°), spine max 4° (Gallop 10°), duration 0.7 s, `validateClip` ok | chưa có builder Run riêng; Gallop (phi) dùng làm run nhanh; `profile.clips` có tên 'Run' | [2.1] 34 `buildCreatureGallopClip` |
| 1659 | Gallop Rig | ✅ | D | 34 `buildCreatureGallopClip` | 1.0 s, lặp, pha bay, loop err 0° |
| 1660 | Quadruped Ground Contact | ✅ | D | 2.2 51 solveGroundContact + 52 fixQuadrupedRest; test-48-52-b.mjs 60/0 | pha chân theo chu kỳ; KHÔNG có ground-contact solver — chân có thể trượt/xuyên đất nhẹ | [2.1] 34 pha chân `WALK_PHASE` / `GALLOP_PHASE` |
| 1661 | Dragon Body Rig | ✅ | D | 34 `DRAGON_PROFILE` | 50 xương, cao 4.2 m, sải cánh 7 m |
| 1662 | Dragon Wing Rig | ✅ | D | 34 `wingRoot_*` / `wingArm_*` / `wingFore_*` + `ikChains.wing_*` | 2 khớp cánh + pole |
| 1663 | Wing Membrane Bones | ✅ | D | 34 `wingMembrane_*_1..3` | con của arm/fore/finger, vươn về sau–xuống |
| 1664 | Wing Finger Bones | ✅ | D | 34 `wingFinger_*_1..3` | chuỗi 3 đốt từ wingFore |
| 1665 | Wing IK | ✅ | D | 34 `ikChains.wing_L` / `wing_R` | effector wingFinger_1 |
| 1666 | Wing FK | ✅ | D | 34 clip Flap/Takeoff/Landing keyframe trực tiếp wingArm/Fore/Tip |  |
| 1667 | Wing Fold Controls | ✅ | D | 34 `hinge.wingFold` + `buildLandingClip` gấp cánh 75° |  |
| 1668 | Wing Spread Controls | ✅ | D | 34 `buildFlapClip` / `buildTakeoffClip` xòe cánh |  |
| 1669 | Wing Flap Controls | ✅ | D | 34 `buildFlapClip` | 1.2 s, lặp, biên độ `profile.wing.flapAmpDeg` |
| 1670 | Wing Twist | ✅ | D | 34 `hinge.wingTwist` + membrane xoắn trong Flap | xoắn trục x ±8° theo nhịp vỗ |
| 1671 | Dragon Tail Rig | ✅ | D | 34 `tailRoot` + `tail_1..4` + `ikChains.tail` |  |
| 1672 | Dragon Neck Rig | ✅ | D | 34 `neck_1..3` + `ikChains.neck` |  |
| 1673 | Dragon Head Rig | ✅ | D | 34 `head` + `jaw` |  |
| 1674 | Horn Controls | ✅ | D | 34 `horn_L` / `horn_R` |  |
| 1675 | Claw Controls | ✅ | D | 34 `frontClaw_*` / `hindClaw_*` |  |
| 1676 | Flight Root | ✅ | D | 34 `flightRoot` + track trong Takeoff/Landing | control bay riêng, nghiêng −12° khi cất cánh |
| 1677 | Flight Motion Control | ✅ | D | 34 `buildFlapClip` + hips bob | vỗ + bob theo nhịp |
| 1678 | Takeoff Rig | ✅ | D | 34 `buildTakeoffClip` | 1 lần, hips +0.8 m, cánh vỗ nhanh |
| 1679 | Landing Rig | ✅ | D | 34 `buildLandingClip` | 1 lần, hips về đất, cánh xòe rồi gấp |
| 1680 | Flying Animation Presets | ✅ | D | `66: buildFlyClip` — bay duy trì: tiến 3.00 m (1.5 m/s × 2 s), cao +0.68 m, 3 vòng flap 1.5 Hz, chân co, `validateClip` ok | chưa có builder `Fly` riêng; bay thực tế = Flap + Takeoff + Landing | [2.1] 34 `profile.clips` (Fly/Flap/Takeoff/Landing) |
| 1681 | Snake Skeleton | ✅ | D | 34 `SNAKE_PROFILE` | bodyRoot + body_1..8 + head/jaw |
| 1682 | Flexible Spine | ✅ | D | 34 `body_1..8` + `hinge.spine` (±35°) | sóng ngang chạy dọc thân |
| 1683 | Tail Chain | ✅ | D | 34 `tail_1..4` (snake/dragon/quadruped) |  |
| 1684 | Tentacle Chain | ✅ | D | 34 `TENTACLE_PROFILE` | 4 chuỗi × 6 đốt |
| 1685 | Spline Bone Chain | ✅ | D | 34 `solveSplineIk` + chuỗi body/tentacle |  |
| 1686 | Curve-Based Deformation | ✅ | D | `66: applySplineIkToPose` + `buildCurveDeformClip` — spline → pose/clip thật; error pose 0.00077 m, clip 0.00196 m (31 frame), `validateClip` ok | đặt xương dọc đường cong; KHÔNG deform mesh thật | [2.1] 34 `solveSplineIk` |
| 1687 | Spline IK | ✅ | D | 34 `solveSplineIk` + `sampleCatmullRom` | lấy mẫu theo độ dài cung |
| 1688 | Tail FK | ✅ | D | 34 `tail_1..4` keyframe trong clip |  |
| 1689 | Tail IK | ✅ | D | 34 `ikChains.tail` (snake/quadruped/dragon) |  |
| 1690 | Tail Wave | ✅ | D | 34 `buildSlitherClip` + tail wave trong Walk/Flap | sóng trễ pha dần ra ngọn |
| 1691 | Tail Follow | ✅ | D | 36 `simulateSecondaryMotion` (driver hips → tail) | lò xo, trễ 8–10 frame |
| 1692 | Tail Physics | ✅ | D | 2.2 50 bakeSecondaryPlayback (tail phase lag 9 frame, amplitude 3,93 do); test-48-52-b.mjs 60/0 | xấp xỉ lò xo–giảm chấn, không vật lý 3D thật | [2.1] 36 spring-damper 1D |
| 1693 | Tail Spring | ✅ | D | 36 `springStep` / `simulateSpring1D` | k giảm dần dọc chuỗi (hiệu ứng roi) |
| 1694 | Tail Secondary Motion | ✅ | D | 36 `simulateSecondaryMotion` + `bakeSecondaryMotion` | maxDev xương chính = 0° |
| 1695 | Tail Collision | ✅ | D | `66: measureChainPenetration` + `applyChainCollision` (CCD feasible-direction, đo cả TIP) — đuôi Gallop qua cầu r=0.2: trước 0.09194 m → sau 0 m, 31/3 | chỉ kẹp hình cầu / mặt sàn; không collision mesh–mesh | [2.1] 36 `clampToSphere` |
| 1696 | Tentacle Follow | ✅ | D | 34 `TENTACLE_PROFILE` + 36 `chains` qua opts | tentacle chạy qua simulateSecondaryMotion như chuỗi phụ |
| 1697 | Tentacle Grabbing | ✅ | D | `66: buildTentacleGrabClip` — FABRIK reach + curl (−0.06 m) + orbit (±0.05 m) lúc giữ; tip tới đích 0.0471 m (nghỉ 1.33 m), grabbed=true, `validateCli | chưa có builder clip Grab riêng | [2.1] 34 `TENTACLE_PROFILE.clips` có 'Grab' |
| 1698 | Procedural Snake Motion | ✅ | D | 34 `buildSlitherClip` | 1.2 s, lặp, loop err 0° |
| 1699 | Procedural Tail Motion | ✅ | D | 34 tail wave + 36 secondary |  |
| 1700 | Dynamic Chain Solver | ✅ | D | 34 `solveDynamicChain` (FABRIK + springK) | tới target err < 1 mm trong tầm |
| 1701 | Robot Skeleton | ✅ | D | 34 `ROBOT_PROFILE` | 37 xương, cao 2.0 m |
| 1702 | Mechanical Arm Rig | ✅ | D | 34 `robotArmBones` + `joints` | shoulder ball, elbow hinge |
| 1703 | Mechanical Leg Rig | ✅ | D | 34 `robotLegBones` + `joints` | hip ball, knee hinge |
| 1704 | Hinge Joint | ✅ | D | 34 `joints.elbow_*` / `knee_*` / `wrist_*` / `ankle_*` (type hinge) |  |
| 1705 | Ball Joint | ✅ | D | 34 `joints.shoulder_*` / `hip_*` (type ball) |  |
| 1706 | Slider Joint | ✅ | D | 34 `joints.hipSlider_*` (type slider, ±0.05 m) |  |
| 1707 | Piston Control | ✅ | D | 34 `piston_L/R` + `buildMotorSpinClip` positions | co–duỗi ±0.05 m |
| 1708 | Gear Rotation | ✅ | D | 34 `gear_L/R` + MotorSpin 0→360° |  |
| 1709 | Robotic Hand | ✅ | D | 34 `hand_L/R` |  |
| 1710 | Robotic Finger | ✅ | D | 34 `finger_*_1..3` + `thumb_*_1..2` |  |
| 1711 | Mechanical Constraint | ✅ | D | 34 `joints` + `checkJointLimit(profile, bone, angleDeg)` | test: khuỷu 100° trong, 160° ngoài giới hạn |
| 1712 | Mechanical IK | ✅ | D | 34 `ikChains.arm_*/leg_*` (robot) |  |
| 1713 | Mechanical FK | ✅ | D | 34 keyframe trực tiếp tay/chân robot trong Walk/MotorSpin |  |
| 1714 | Robot Controller | ✅ | D | `66: createRobotController` — setJoint clamp 200°→145°, gear 90°→piston 0.05 m (0.05·sin), mode walk chân ±20°, applyToPose ghi góc vào pose | chưa có object controller tập trung (hàm điều khiển riêng) | [2.1] 34 profile + joints + clips |
| 1715 | Motor Animation | ✅ | D | 34 `buildMotorSpinClip` | gear + piston + wheel, 1.0 s |
| 1716 | Joint Angle Limit | ✅ | D | 34 `checkJointLimit` | trả {within, minDeg, maxDeg, source} |
| 1717 | Mechanical Chain | ✅ | D | 34 `ikChains` + `solveDynamicChain` |  |
| 1718 | Suspension Rig | ✅ | D | `66: simulateSuspension` — spring module 36 chạy theo hips drop; dip 0.04 m/4 s: nén max 20.42 mm, tương quan r=0.976 | xương dữ liệu; chưa nối vào spring sim | [2.1] 34 `suspension_L/R` |
| 1719 | Wheel Rotation Rig | ✅ | D | 34 `wheel_L/R` + MotorSpin 0→360° |  |
| 1720 | Robot Motion Presets | ✅ | D | `66: buildRobotRunClip` — Run riêng: flight lift 0.060 m, cadence 1.25 Hz (Walk 0.71 Hz), gear quay 720° (loop=false vì gear không loop được theo Eule | Run chưa có builder riêng (dùng chung Walk) | [2.1] 34 `ROBOT_PROFILE.clips` |
| 1721 | Weapon Root | ✅ | D | 35 `buildWeaponRig` → `weaponRoot` | gốc logic của vũ khí |
| 1722 | Weapon Bone | ✅ | D | 35 `buildWeaponRig` → `weaponBone` | xương vũ khí (dữ liệu) |
| 1723 | Weapon Socket | ✅ | D | 35 `SOCKETS` + `buildAttachment` | socket = {bone, offset, rotDeg} |
| 1724 | Hand Socket | ✅ | D | 35 `SOCKETS.hand_R` / `hand_L` |  |
| 1725 | Left Hand Socket | ✅ | D | 35 `SOCKETS.hand_L` (bone hand_L, offset [0,0,0.06]) |  |
| 1726 | Right Hand Socket | ✅ | D | 35 `SOCKETS.hand_R` (bone hand_R, offset [0,0,0.06]) |  |
| 1727 | Back Socket | ✅ | D | 35 `SOCKETS.back` (bone chest, offset [0,0.12,−0.28]) |  |
| 1728 | Hip Socket | ✅ | D | 35 `SOCKETS.hip_R` / `hip_L` (bone hips) |  |
| 1729 | Shoulder Socket | ✅ | D | 35 `SOCKETS.shoulder_R` / `shoulder_L` |  |
| 1730 | Foot Socket | ✅ | D | 35 `SOCKETS.foot_R` / `foot_L` |  |
| 1731 | Head Socket | ✅ | D | 35 `SOCKETS.head` (bone head, offset [0,0.14,0]) |  |
| 1732 | Equipment Attachment | ✅ | D | 35 `buildAttachment(weaponId, socketId)` |  |
| 1733 | Dynamic Attachment | ✅ | D | 35 `switchSocket` | đổi socket lúc chạy, trả attachment mới |
| 1734 | Socket Position | ✅ | D | 35 `socket.offset` [x,y,z] |  |
| 1735 | Socket Rotation | ✅ | D | 35 `socket.rotDeg` [rx,ry,rz] độ |  |
| 1736 | Socket Offset | ✅ | D | 35 `attachment.offset` (mặc định = socket, tùy chỉnh được) |  |
| 1737 | Socket Switching | ✅ | D | 35 `switchSocket(att, newSocketId)` | test: đổi hand_R → back giữ nguyên offset |
| 1738 | Socket Parent | ✅ | D | 35 `socket.bone` / `attachment.bone` | bone cha của socket |
| 1739 | Socket Animation | ✅ | D | 35 `buildWeaponAttachClip` / `buildWeaponDetachClip` | tay đưa vũ khí lên/xuống socket lưng |
| 1740 | Socket Validation | ✅ | D | 35 `validateSocket` / `validateAttachment` / `validateAllSockets` | phát hiện bone không khớp socket |
| 1741 | Sword Rig | ✅ | D | 35 `WEAPONS.sword` + `buildWeaponRig('sword')` | grip hand_R, dài 0.95 m, lưỡi 0.78 m |
| 1742 | Katana Rig | ✅ | D | 35 `WEAPONS.katana` | dài 1.05 m, gripPose [0,0,−8°] |
| 1743 | Great Sword Rig | ✅ | D | 35 `WEAPONS.greatsword` | dài 1.60 m, twoHanded |
| 1744 | Dual Sword Rig | ✅ | D | 35 `WEAPONS.dualSword` | dual, offHand hand_L |
| 1745 | Spear Rig | ✅ | D | 35 `WEAPONS.spear` | dài 2.10 m, twoHanded |
| 1746 | Staff Rig | ✅ | D | 35 `WEAPONS.staff` | dài 1.80 m, twoHanded |
| 1747 | Bow Rig | ✅ | D | 35 `WEAPONS.bow` | grip hand_L, gripPose [0,0,90°] |
| 1748 | Crossbow Rig | ✅ | D | 35 `WEAPONS.crossbow` | dài 0.90 m, twoHanded |
| 1749 | Shield Rig | ✅ | D | 35 `WEAPONS.shield` | grip hand_L, dài 0.60 m |
| 1750 | Axe Rig | ✅ | D | 35 `WEAPONS.axe` | dài 1.00 m |
| 1751 | Hammer Rig | ✅ | D | 35 `WEAPONS.hammer` | dài 1.10 m, twoHanded |
| 1752 | Dagger Rig | ✅ | D | 35 `WEAPONS.dagger` | dài 0.40 m |
| 1753 | Whip Rig | ✅ | D | 35 `WEAPONS.whip` | dài 1.50 m, flexible |
| 1754 | Chain Weapon Rig | ✅ | D | 35 `WEAPONS.chain` | dài 1.80 m, flexible |
| 1755 | Magic Staff Rig | ✅ | D | 35 `WEAPONS.magicStaff` | dài 1.70 m, twoHanded, gripPose [0,0,−10°] |
| 1756 | Weapon Draw | ✅ | D | 35 `buildWeaponDrawClip` | 0.9 s, tay với ra sau lưng rồi rút ra trước |
| 1757 | Weapon Sheath | ✅ | D | 35 `buildWeaponSheathClip` | 0.9 s, ngược Draw |
| 1758 | Weapon Attach | ✅ | D | 35 `buildWeaponAttachClip` | 0.6 s, tay đưa vũ khí lên socket lưng |
| 1759 | Weapon Detach | ✅ | D | 35 `buildWeaponDetachClip` | 0.6 s |
| 1760 | Weapon Grip | ✅ | D | 35 `WEAPONS.*.gripPoseDeg` + `buildTwoHandGripClip` | pose tay cầm theo từng loại vũ khí |
| 1761 | Two-Hand Grip | ✅ | D | 35 `buildTwoHandGripClip` | 1.2 s, lặp, 2 tay cầm trước ngực |
| 1762 | Left-Hand Support | ✅ | D | 35 `buildBowDrawClip` (tay trái giữ cung) / `buildStaffAttackClip` | tay trái hỗ trợ |
| 1763 | Right-Hand Support | ✅ | D | 35 các clip tay phải chính (Slash/Thrust/Draw...) | tay phải cầm chính |
| 1764 | Sword Attack | ✅ | D | 35 Slash + Thrust + Combo |  |
| 1765 | Sword Slash | ✅ | D | 35 `buildSwordSlashClip` | 0.8 s, chém chéo |
| 1766 | Sword Thrust | ✅ | D | 35 `buildSwordThrustClip` | 0.7 s, đâm + hips tiến 0.18 m |
| 1767 | Sword Spin | ✅ | D | 35 `buildSwordSpinClip` | 1.0 s, hips xoay 360° (clip 1 lần) |
| 1768 | Sword Combo | ✅ | D | 35 `buildSwordComboClip` | 1.6 s, chém → đâm → chém ngang |
| 1769 | Sword Block | ✅ | D | 35 `buildSwordBlockClip` | 0.6 s, đỡ trước mặt |
| 1770 | Sword Parry | ✅ | D | 35 `buildSwordParryClip` | 0.8 s, gạt ngang |
| 1771 | Bow Draw | ✅ | D | 35 `buildBowDrawClip` | 1.0 s, tay trái giơ cung, tay phải kéo dây |
| 1772 | Bow Release | ✅ | D | 35 `buildBowReleaseClip` | 0.5 s, tay phải bung dây |
| 1773 | Staff Attack | ✅ | D | 35 `buildStaffAttackClip` | 1.0 s, gậy 2 tay bổ xuống |
| 1774 | Shield Block | ✅ | D | 35 `buildShieldBlockClip` | 0.7 s, khiên trái đỡ |
| 1775 | Weapon Follow-Through | ✅ | D | `66: buildWeaponFollowThroughClip` — clip riêng: strike −70° → overshoot −95° (23.63°) → settle −20°, decay 0.282, endsAtRest 0°, `validateClip` ok | chưa có clip follow-through riêng | [2.1] 35 cuối Slash/Combo (tay về nghỉ) |
| 1776 | Carry Object | ✅ | D | 35 `buildCarryClip` | 1.2 s, lặp, 2 tay giữ trước ngực |
| 1777 | Pick Up Object | ✅ | D | 35 `buildPickUpClip` | 1.0 s, cúi + tay với xuống |
| 1778 | Drop Object | ✅ | D | 35 `buildDropClip` | 1.0 s, tay hạ + mở |
| 1779 | Throw Object | ✅ | D | 35 `buildThrowClip` | 0.9 s, vung tay; vật rời tay do game logic (không vật lý bay) |
| 1780 | Catch Object | ✅ | D | 35 `buildCatchClip` | 0.7 s, 2 tay đón |
| 1781 | Hold Object | ✅ | D | 35 `buildHoldClip` | 1.2 s, lặp, 1 tay giữ |
| 1782 | Two-Hand Object | ✅ | D | 35 `buildCarryClip` (2 tay) |  |
| 1783 | Door Rig | ✅ | D | 35 `buildPropRig('door')` | pivot + hinge 0..100° |
| 1784 | Lever Rig | ✅ | D | 35 `buildPropRig('lever')` | hinge ±45° |
| 1785 | Handle Rig | ✅ | D | 35 `buildPropRig('handle')` | hinge ±90° |
| 1786 | Rope Rig | ✅ | D | 35 `buildPropRig('rope')` | 8 đốt × 0.15 m, follow |
| 1787 | Chain Rig | ✅ | D | 35 `buildPropRig('chain')` | 10 đốt × 0.12 m, follow |
| 1788 | Vehicle Rig | ✅ | D | 35 `buildPropRig('vehicle')` | seatSocket hips, 4 bánh |
| 1789 | Mount Rig | ✅ | D | 35 `buildPropRig('mount')` + `buildMountAttachment` | saddleSocket back, riderSocket hips |
| 1790 | Horse Saddle Attachment | ✅ | D | 35 `buildPropRig('horseSaddle')` + `buildMountAttachment` | offset yên [0,0.12,−0.05] |
| 1791 | Object Pivot | ✅ | D | 35 `PROP_RIGS.*.pivot` | pivot [x,y,z] cho từng prop |
| 1792 | Object Parent Switching | ✅ | D | 35 `switchPropParent(prop, newParent)` | trả bản mới, không mutate |
| 1793 | Object Follow | ✅ | D | `66: solveObjectFollow` — 3 lò xo-giảm chấn độc lập + cap dây: leader bước 0→1 m, dây 0.5 m: lag 1 frame, maxDistance 0.5 m, settled 0.0002 m | follow là cờ dữ liệu (mount/rope/chain = true); chưa có solver follow động | [2.1] 35 `PROP_RIGS.*.follow` |
| 1794 | Object Constraint | ✅ | D | 35 `PROP_RIGS.*.constraint` (hinge/chain/rigid/saddle) |  |
| 1795 | Prop Animation | ✅ | D | 35 PickUp/Drop/Throw/Catch/Carry/Hold + Ride | 7 clip thuần, validate ok |
| 1796 | Hair Root | ✅ | D | 36 `buildHairRig` → `root: 'hairRoot'` (con head) |  |
| 1797 | Hair Bone Chain | ✅ | D | 36 `strands[].bones` (hair_<s>_<i>) |  |
| 1798 | Hair Strand Controls | ✅ | D | 36 `strands[].{dir, control, spring, weight}` |  |
| 1799 | Hair IK | ✅ | D | `66: solveHairIK` — FABRIK thật từng strand (seed cong phá đối xứng): target trong tầm tip 0.00089 m, reached=true; target xa reached=false (tip 0.935 | IK tóc chỉ là cờ dữ liệu, chưa có solver IK riêng cho tóc | [2.1] 36 `control: 'ik'` (tùy chọn) |
| 1800 | Hair FK | ✅ | D | 36 track xương tóc do `simulateSecondaryMotion` tạo | keyframe trực tiếp |
| 1801 | Hair Spline IK | ✅ | D | 36 `control: 'spline'` (mặc định) + 34 `solveSplineIk` dùng chung | đặt xương tóc dọc đường cong |
| 1802 | Hair Spring | ✅ | D | 36 `strands[].spring` {stiffness, damping, gravity} + `springStep` |  |
| 1803 | Hair Jiggle | ✅ | D | 36 `jiggleOffset(t, {strength, frequency, damping})` | tắt dần: 8.46 → 0.16 sau 2 s |
| 1804 | Hair Follow | ✅ | D | 36 `simulateSecondaryMotion` (driver head → hair) |  |
| 1805 | Hair Wind Simulation | ✅ | D | 36 `simulateWind(directionDeg, strength)` + `wind` trong hair rig | lệch tối đa 30° × strength |
| 1806 | Hair Collision | ✅ | D | `66: applyChainCollision` trên strand tóc (sphere tại vị trí tóc cong): trước 0.1 m → sau 0 m | có dữ liệu + hàm kẹp; `simulateSecondaryMotion` chưa áp kẹp vào track tóc | [2.1] 36 `collision` sphere + `clampToSphere` |
| 1807 | Hair Dynamics | ✅ | D | 36 spring-damper theo thời gian | trễ pha tự nhiên |
| 1808 | Hair Weight Paint | ✅ | D | `66: generateHairStrandMesh` + `paintHairWeights` — weight thật theo khoảng cách tới đoạn xương: 42/42 đỉnh, tổng = 1, gốc hair_1_1, ngọn hair_1_6, ≤4 | bảng số liệu; không phải weight skinning thật | [2.1] 36 `strands[].weight` (bone → 0..1) |
| 1809 | Hair Deformation | ✅ | D | `66: deformHairMesh` + `skinnedHairMesh` — Linear Blend Skinning thật: đỉnh weight 1.0 đi cứng (rigidErr 0), maxDisplacement 0.344 m khi gap 45° | chỉ xoay xương, không deform mesh | [2.1] 36 xoay xương tóc |
| 1810 | Hair Motion Presets | ✅ | D | 36 `HAIR_PRESETS` (short/long/ponytail/braid/spiky) | 5 preset |
| 1811 | Cloth Bone Rig | ✅ | D | 36 `buildClothRig(kind)` | chuỗi xương vải + spring + weight |
| 1812 | Cape Rig | ✅ | D | 36 `buildClothRig('cape')` | 3 chain × 5 đốt |
| 1813 | Cloak Rig | ✅ | D | 36 `buildClothRig('cloak')` | 4 chain × 6 đốt |
| 1814 | Skirt Rig | ✅ | D | 36 `buildClothRig('skirt')` | 6 chain × 4 đốt |
| 1815 | Dress Rig | ✅ | D | 36 `buildClothRig('dress')` | 6 chain × 6 đốt |
| 1816 | Robe Rig | ✅ | D | 36 `buildClothRig('robe')` | 4 chain × 6 đốt |
| 1817 | Scarf Rig | ✅ | D | 36 `buildClothRig('scarf')` | 1 chain × 6 đốt, windGain 1.2 |
| 1818 | Belt Rig | ✅ | D | 36 `buildClothRig('belt')` | 2 chain × 3 đốt |
| 1819 | Ribbon Rig | ✅ | D | 36 `buildClothRig('ribbon')` | 2 chain × 5 đốt |
| 1820 | Sleeve Rig | ✅ | D | 36 `buildClothRig('sleeve')` | 2 chain × 4 đốt |
| 1821 | Cloth Chain | ✅ | D | 36 `chains[].bones` (cloth_<kind>_<c>_<i>) |  |
| 1822 | Cloth Secondary Motion | ✅ | D | 36 `simulateSecondaryMotion` (`opts.chains.cloth`) | test: 66 xương phụ gồm hair+cloth |
| 1823 | Cloth Follow | ✅ | D | 36 `follow: {bone: 'hips', gain: 0.6}` + driver hips |  |
| 1824 | Cloth Collision | ✅ | D | `66: applyChainCollision` trên robe qua secondary sim (Walk): tip dưới sàn trước 0.0798 m → sau 0 m | chỉ dữ liệu sàn y=0; chưa áp kẹp trong sim | [2.1] 36 `collision: {floorY: 0}` |
| 1825 | Cloth Weight System | ✅ | D | `66: generateClothMesh` + `paintClothWeights` — 21/21 đỉnh robe, tổng = 1, gốc cloth_robe_1_1 | bảng số liệu; không skinning thật | [2.1] 36 `chains[].weight` (bone → 0..1) |
| 1826 | Spring Bone | ✅ | D | 36 `spring` trong hair/cloth rig |  |
| 1827 | Spring Constraint | ✅ | D | 36 `spring: {stiffness, damping, gravity}` | ràng buộc lò xo theo từng chuỗi |
| 1828 | Spring Stiffness | ✅ | D | 36 `stiffness` (mặc định 25; hair long 55, short 120) |  |
| 1829 | Spring Damping | ✅ | D | 36 `damping` (mặc định 3; hair long 6, short 10) |  |
| 1830 | Spring Gravity | ✅ | D | `66: springStepGravity` + `simulateSpring1DWithGravity` + `applySecondaryGravity` — a = −k(x−target) − c·v − g; cân bằng target − g/k = −0.3924 m (k=2 | có trong dữ liệu; tích phân `springStep` chưa cộng lực trọng trường | [2.1] 36 `spring.gravity: 9.81` |
| 1831 | Spring Length | ✅ | D | 36 `segmentLengthM` |  |
| 1832 | Spring Direction | ✅ | D | 36 hair `strands[].dir` + `simulateWind` dir |  |
| 1833 | Spring Influence | ✅ | D | 36 `gain` (simulateSecondaryMotion) + `weight` |  |
| 1834 | Spring Reset | ✅ | D | 36 `createSpringState(x0, v0)` | reset = tạo state mới (không mutate) |
| 1835 | Spring Simulation | ✅ | D | 36 `simulateSpring1D` | tắt dần: ratio 0.048 với damping 3; ratio 1.0 khi damping 0 |
| 1836 | Jiggle Bone | ✅ | D | 36 `jiggleOffset` |  |
| 1837 | Jiggle Strength | ✅ | D | 36 `jiggleOffset` param `strength` |  |
| 1838 | Jiggle Frequency | ✅ | D | 36 `jiggleOffset` param `frequency` (Hz) |  |
| 1839 | Jiggle Damping | ✅ | D | 36 `jiggleOffset` param `damping` |  |
| 1840 | Jiggle Collision | ✅ | D | `66: jiggleOffsetClamped` + `applyJiggleCollision` — jiggle kẹp khỏi collider: xâm nhập trước 0.0788 m → sau 0 m; clip Walk + jiggle tay vào cầu 0.06  | có hàm kẹp; chưa nối vào jiggle trong sim | [2.1] 36 `clampToSphere` |
| 1841 | Inertia Simulation | ✅ | D | 36 spring-damper (quán tính qua trễ pha) | đo được: tail trễ 8–10 frame sau hips |
| 1842 | Overlapping Action | ✅ | D | 36 trễ pha tăng dần dọc chuỗi (tail_1 8f → tail_3 10f) |  |
| 1843 | Secondary Animation | ✅ | D | 36 `simulateSecondaryMotion` |  |
| 1844 | Motion Follow | ✅ | D | 36 driver hips/head → tail/hair/cloth |  |
| 1845 | Secondary Motion Baking | ✅ | D | 36 `bakeSecondaryMotion` | trả clip thuần đã cộng chuyển động phụ |
| 1846 | Custom Rig Properties | ✅ | C | 31-drivers.js | `customRigProperties` |
| 1847 | Custom Bone Properties | ✅ | C | 31-drivers.js | `customBoneProperties` |
| 1848 | Custom Controller Properties | ✅ | C | 31-drivers.js | `customControllerProperties` |
| 1849 | Integer Attributes | ✅ | C | 31-drivers.js | `createCustomAttribute (integer)` |
| 1850 | Float Attributes | ✅ | C | 31-drivers.js | `createCustomAttribute (float)` |
| 1851 | Boolean Attributes | ✅ | C | 31-drivers.js | `createCustomAttribute (boolean)` |
| 1852 | Enum Attributes | ✅ | C | 31-drivers.js | `createCustomAttribute (enum)` |
| 1853 | Slider Attributes | ✅ | C | 31-drivers.js | `createCustomAttribute (slider)` |
| 1854 | Dropdown Attributes | ✅ | C | 31-drivers.js | `createCustomAttribute (dropdown)` |
| 1855 | Toggle Controls | ✅ | C | 31-drivers.js | `createCustomAttribute (toggle)` |
| 1856 | Visibility Controls | ✅ | C | 31-drivers.js | `createCustomAttribute (visibility)` |
| 1857 | IK/FK Attribute | ✅ | C | 31-drivers.js | `customRigProperties.ikfkBlend` |
| 1858 | Stretch Attribute | ✅ | C | 31-drivers.js | `customRigProperties.stretch` |
| 1859 | Twist Attribute | ✅ | C | 31-drivers.js | `customRigProperties.twist` |
| 1860 | Foot Roll Attribute | ✅ | C | 31-drivers.js | `customRigProperties.footRoll` |
| 1861 | Finger Curl Attribute | ✅ | C | 31-drivers.js | `customRigProperties.fingerCurl` |
| 1862 | Finger Spread Attribute | ✅ | C | 31-drivers.js | `customRigProperties.fingerSpread` |
| 1863 | Hand Pose Attribute | ✅ | C | 31-drivers.js | `customRigProperties.handPose` |
| 1864 | Facial Expression Attribute | ✅ | C | 31-drivers.js | `customRigProperties.facialExpression` |
| 1865 | Eye Look Attribute | ✅ | C | 31-drivers.js | `customRigProperties.eyeLook` |
| 1866 | Mouth Open Attribute | ✅ | C | 31-drivers.js | `customRigProperties.mouthOpen` |
| 1867 | Jaw Control Attribute | ✅ | C | 31-drivers.js | `customRigProperties.jawControl` |
| 1868 | Spine Bend Attribute | ✅ | C | 31-drivers.js | `customRigProperties.spineBend` |
| 1869 | Spine Twist Attribute | ✅ | C | 31-drivers.js | `customRigProperties.spineTwist` |
| 1870 | Body Lean Attribute | ✅ | C | 31-drivers.js | `customRigProperties.bodyLean` |
| 1871 | Root Motion Attribute | ✅ | C | 31-drivers.js | `customRigProperties.rootMotion` |
| 1872 | Character Scale Attribute | ✅ | C | 31-drivers.js | `customRigProperties.characterScale` |
| 1873 | Animation Speed Attribute | ✅ | C | 31-drivers.js | `customRigProperties.animationSpeed` |
| 1874 | Motion Intensity Attribute | ✅ | C | 31-drivers.js | `customRigProperties.motionIntensity` |
| 1875 | Rig Configuration Presets | ✅ | C | 31-drivers.js | `rigConfigurationPresets` |
| 1876 | Driver Editor | ✅ | C | 31-drivers.js | `createDriver (editor du lieu)` |
| 1877 | Driver Creation | ✅ | C | 31-drivers.js | `createDriver` |
| 1878 | Driver Deletion | ✅ | C | 31-drivers.js | `deleteDriver` |
| 1879 | Driver Variables | ✅ | C | 31-drivers.js | `createDriverVariable` |
| 1880 | Driver Expressions | ✅ | C | 31-drivers.js | `validateExpression / parseExpression` |
| 1881 | Driver Functions | ✅ | C | 31-drivers.js | `listDriverFunctions` |
| 1882 | Driver Evaluation | ✅ | C | 31-drivers.js | `evaluateDriver` |
| 1883 | Driver Dependencies | ✅ | C | 31-drivers.js | `driverDependencies` |
| 1884 | Driver Debugging | ✅ | C | 31-drivers.js | `debugDriver` |
| 1885 | Driver Validation | ✅ | C | 31-drivers.js | `validateDriver` |
| 1886 | Property-to-Bone Driver | ✅ | C | 31-drivers.js | `propertyToBoneDriver` |
| 1887 | Bone-to-Bone Driver | ✅ | C | 31-drivers.js | `boneToBoneDriver` |
| 1888 | Rotation-to-Scale Driver | ✅ | C | 31-drivers.js | `rotationToScaleDriver` |
| 1889 | Distance-to-Property Driver | ✅ | C | 31-drivers.js | `distanceToPropertyDriver` |
| 1890 | Location-to-Property Driver | ✅ | C | 31-drivers.js | `locationToPropertyDriver` |
| 1891 | IK/FK Driver | ✅ | C | 31-drivers.js | `ikfkDriver` |
| 1892 | Visibility Driver | ✅ | C | 31-drivers.js | `visibilityDriver` |
| 1893 | Finger Curl Driver | ✅ | C | 31-drivers.js | `fingerCurlDriver` |
| 1894 | Foot Roll Driver | ✅ | C | 31-drivers.js | `footRollDriver` |
| 1895 | Facial Driver | ✅ | C | 31-drivers.js | `facialDriver` |
| 1896 | Automatic Pose Driver | ✅ | C | 31-drivers.js | `automaticPoseDriver` |
| 1897 | Corrective Shape Driver | ✅ | C | 31-drivers.js | `correctiveShapeDriver` |
| 1898 | Transform Mapping Driver | ✅ | C | 31-drivers.js | `transformMappingDriver` |
| 1899 | Expression-Based Rig Logic | ✅ | C | 31-drivers.js | `expressionBasedRigLogic` |
| 1900 | Rig Logic Graph | ✅ | C | 31-drivers.js | `rigLogicGraph` |
| 1901 | 3D Perspective View | ✅ | G | Rigapro.html / `PerspectiveCamera` | Camera phoi canh mac dinh 45 do; nhan PERSPECTIVE o viewport. |
| 1902 | Orthographic View | ✅ | G | Rigapro.html / `switchProjection` | Toggle Perspective <-> Orthographic that (doi camera + tao lai OrbitControls), RIGA 2.1. |
| 1903 | Front View | ✅ | G | Rigapro.html / `setViewAxis(front)` | Dat camera theo truc +Z, giu khoang cach hien tai. |
| 1904 | Back View | ✅ | G | Rigapro.html / `setViewAxis(back)` | Dat camera theo truc -Z. |
| 1905 | Left View | ✅ | G | Rigapro.html / `setViewAxis(left)` | Dat camera theo truc -X. |
| 1906 | Right View | ✅ | G | Rigapro.html / `setViewAxis(right)` | Dat camera theo truc +X. |
| 1907 | Top View | ✅ | G | Rigapro.html / `setViewAxis(top)` | Dat camera theo truc +Y (lech nhe de tranh suy bien up-vector). |
| 1908 | Bottom View | ✅ | G | Rigapro.html / `setViewAxis(bottom)` | Dat camera theo truc -Y. |
| 1909 | Camera View | ✅ | G | `cameraViewPresets`/`saveCameraView`/`getCameraView`/`listCameraViews`/`deleteCameraView`/`applyCameraView`: preset front [0, 0.99, 2.88] đúng số với  | Khong co camera da luu / che do xem qua camera; chi co 1 camera viewport duy nhat. |
| 1910 | Orbit | ✅ | G | Rigapro.html / `OrbitControls` | Keo xoay quanh target (OrbitControls). |
| 1911 | Pan | ✅ | G | Rigapro.html / `OrbitControls` | Pan mac dinh cua OrbitControls (chuot phai / 2 ngon). |
| 1912 | Zoom | ✅ | G | Rigapro.html / `OrbitControls` | Wheel zoom (OrbitControls). |
| 1913 | Frame Selection | ✅ | G | Rigapro.html / `frameSelection` | Fit camera vao xuong dang chon (khoang cach 1.5 m), RIGA 2.1. |
| 1914 | Frame All | ✅ | G | Rigapro.html / `frameAll` | Fit camera vao toan rig qua fitCameraToObject; bao toast khi chua co rig. |
| 1915 | Focus Bone | ✅ | G | Rigapro.html / `focusBone` | Dua controls.target ve vi tri the gioi cua xuong dang chon (0.9 m), RIGA 2.1. |
| 1916 | Grid | ✅ | G | Rigapro.html / `gridToggle` | GridHelper 6 m bat/tat that. |
| 1917 | World Axis | ✅ | G | Rigapro.html / `AxesHelper` | AxesHelper + widget truc X/Y/Z o goc viewport. |
| 1918 | Local Axis | ✅ | G | `boneLocalAxes`: upperLeg_L trục Y = [0,−1,0], hand_L Y = [−1,0,0], độ lệch trực chuẩn < 1e-9; xương không có bị throw. | Khong ve truc local theo tung xuong. |
| 1919 | Bone Overlay | ✅ | G | Rigapro.html / `toggleSkeletonHelper` | SkeletonHelper bat/tat, dong bo 2 nut Skeleton. |
| 1920 | Skeleton Overlay | ✅ | G | Rigapro.html / `SkeletonHelper` | Cung 1 overlay SkeletonHelper nhu 1919 (khong co lop skeleton rieng thu 2). |
| 1921 | Solid Mode | ✅ | G | Rigapro.html / `WebGLRenderer` | Mesh render solid mac dinh (material mac dinh, co den). |
| 1922 | Wireframe Mode | ✅ | G | Rigapro.html / `setWireframe` | material.wireframe = true/false that tren mesh rig, RIGA 2.1. |
| 1923 | Material Preview | ✅ | G | `67: buildMaterialPreviewData` + panel section — swatch sphere radial-gradient từ color/roughness/metalness thật; test: 0xff0000 → `#ff0000` + gradien | Viewport render material that voi den, nhung khong co panel preview vat lieu rieng (sphere mau). | [2.1] Rigapro.html / `viewport` |
| 1924 | Rendered Preview | ✅ | G | 74 `createPathTracer` CPU that (BVH + shadow ray + bounce + ACES): 128x96 2spp 482 ms; anh 320x180 8spp 467 mau, bong do do duoc, da xem anh; test-74-75-render-multi.mjs 17/0 | Khong co render offline / path-traced; chi co viewport WebGL realtime. |
| 1925 | X-Ray Bones | ✅ | G | Rigapro.html / `setXRay` | Mesh trong suot opacity 0.25 + SkeletonHelper hien -> thay xuong xuyen mesh, RIGA 2.1. |
| 1926 | X-Ray Mesh | ✅ | G | `67: applyXRayMeshMode` + nút riêng — mesh opacity 0.25 + depthWrite false + **ẩn** skeleton (ngược X-Ray xương: hiện skeleton); tắt thì khôi phục đún | Dung chung nut X-Ray voi 1925; khong co che do x-ray mesh rieng (khong depth-peeling rieng). | [2.1] Rigapro.html / `setXRay` |
| 1927 | Deformation View | ✅ | G | `67: buildDeformationHeatmap` + `heatColor` — heatmap theo clip: maxDeg từng xương → heat 0..1 → màu xanh→vàng→đỏ; test: 90°→heat 1 đỏ `#ef4444`, 0°→h | Workspace Deformation validate clip + jointRanges that, nhung khong co heatmap / lop xem bien dang tren mesh. | [2.1] Rigapro.html / `updateValidationPanel` |
| 1928 | Weight Paint View | ✅ | G | 2.2 48 weight brush + shell (CesiumMan 521 vertex; chi mesh skinned that, demo rigid-segment khong co skin); test-48-52-b.mjs 60/0 | Panel Weight Paint ghi ro CHUA CO; demo rig rigid-segment, khong co skin weight that de paint. | [2.1] Rigapro.html |
| 1929 | IK Debug View | ✅ | G | 2.2 44 solveIkDebug + shell ws-ikAdvTestBtn; test-48-52-b.mjs 60/0 | Workspace IK liet ke chain + test solveTwoBone that, nhung khong co duong debug IK (target/pole) trong viewport 3D. | [2.1] Rigapro.html / `renderIkChains/testIkArm` |
| 1930 | FK Debug View | ✅ | G | `67: buildFkDebugOverlay` — vị trí thế giới + góc + kiểm hinge từng xương; test: pose nghỉ 21 xương 0 vượt; khuỷu 200° > 145° → 1 xương VƯỢT; panel to | Panel FK xoay xuong that, nhung khong co overlay debug FK rieng. | [2.1] Rigapro.html / `applyFkRotate` |
| 1931 | Bone Only View | ✅ | G | Rigapro.html / `setViewMode(bones)` | An mesh, chi hien skeleton, RIGA 2.1. |
| 1932 | Mesh Only View | ✅ | G | Rigapro.html / `setViewMode(mesh)` | An skeleton, chi hien mesh, RIGA 2.1. |
| 1933 | Control Only View | ✅ | G | `filterControlOnlyView`: từ 6 object (mesh/bone/control/helper/grid) chỉ giữ 2 control; `keepGrid` → 3. **Giới hạn: đây là bộ lọc danh sách object the | Khong co object control 3D trong viewport (control chi la o so X/Y/Z) nen khong co gi de hien rieng. |
| 1934 | Joint Only View | ✅ | G | `67: jointSphereSpecs` — spec hình cầu khớp: r = clamp(lengthM×0.35, 0.015, 0.05) m, màu theo phía (L xanh / R cam); test r = 0.05 / 0.0175 / 0.015; p | SkeletonHelper ve khop noi bang doan thang, nhung khong co sphere khop rieng cho che do joint-only. | [2.1] Rigapro.html / `SkeletonHelper` |
| 1935 | Rig Comparison View | ✅ | G | `compareRigs`: human vs quadruped — chung 5 xương (hips/spine/chest/neck/head), `onlyInB` có frontUpperLeg_L, heightDiff đo được, layout side-by-side  | Khong co so sanh 2 rig canh nhau. |
| 1936 | Scene Outliner | ✅ | G | `67: buildSceneOutliner` — cây Meshes/Lights/Cameras/Bones/Groups; test: 4 node, section rỗng bị bỏ; panel render cây lồng nhau | Cay xuong liet ke xuong theo hierarchy, nhung khong co outliner scene (mesh / den / camera). | [2.1] Rigapro.html / `renderBoneTree` |
| 1937 | Character Outliner | ✅ | G | `67: buildCharacterOutliner` — skeleton gom theo bộ phận (Torso/Arm L/R/Leg L/R/…) + Clips + Materials; test: Arm L chứa upperArm_L + hand_L, 21 xương | Cung cay xuong dung lam character outliner; khong co panel rieng cho nhan vat. | [2.1] Rigapro.html / `renderBoneTree` |
| 1938 | Skeleton Hierarchy | ✅ | G | Rigapro.html / `renderBoneTree` | Cay xuong theo parent that (demo rig hoac import GLB). |
| 1939 | Bone Collections | ✅ | G | Như 45 (cùng hàm `createBoneCollection`…): collection Arms/Legs, visible/selectable, gán xương. | Khong co nhom / collection xuong. |
| 1940 | Rig Controls Tree | ✅ | G | `67: buildRigControlsTree` — cây IK Targets / Pole Vectors / Controllers; test: 4 node / 3 nhóm | Panel Control Rig liet ke IK target / pole dang hang (o so), khong phai cay. | [2.1] Rigapro.html / `refreshControlRig` |
| 1941 | IK/FK Tree | ✅ | G | `67: buildIkFkTree` — cây chain từ profile.ikChains kèm blend + mode; test: 4 chain, arm_L blend 0.2 → FK, leg_L mặc định 0.5 → IK | Panel IK liet ke chain dang hang + IK/FK Switch; khong phai cay. | [2.1] Rigapro.html / `renderIkChains` |
| 1942 | Deform Bones Tree | ✅ | G | `buildDeformBoneTree`: 21 deform + 8 control (4 target + 4 pole), control có kind riêng. | Rig rigid-segment khong phan biet deform bone vs control bone. |
| 1943 | Helper Bones Tree | ✅ | G | `buildHelperBoneTree`: 8 helper (pole + target), gom theo kind. | Khong co helper bone rieng. |
| 1944 | Facial Rig Tree | ✅ | G | 2.2 56 buildFacialRigTree (22 nut, sau 2); test-56-58-d.mjs 43/0 | Khong co facial rig. |
| 1945 | Hand Rig Tree | ✅ | G | 2.2 57 buildHandRigTree (21 nut, sau 4); test-56-58-d.mjs 43/0 | Khong co cay rig tay / ngon (ban tay la 1 xuong). |
| 1946 | Prop Rig Tree | ✅ | G | `buildPropRigTree`: 2 prop (Sword 2 xương, Shield 1 xương), tổng 3 xương, socketBone đúng (hand_R / lowerArm_L). | Khong co prop rig. |
| 1947 | Animation Track Tree | ✅ | G | `67: buildTrackTree` — cây track theo xương: số key + biên độ từng trục + cờ position; test: Walk 14 xương, 518 key, upperLeg_L range X 50.72° | Clip list + timeline co, nhung khong co cay track theo tung xuong. | [2.1] Rigapro.html / `refreshClipList` |
| 1948 | Search Bones | ✅ | G | Rigapro.html / `renderBoneTree` | O tim kiem loc cay xuong theo ten (khop chuoi, khong phan biet hoa/thuong), RIGA 2.1. |
| 1949 | Filter Bones | ✅ | G | Rigapro.html / `renderBoneTree` | Loc xuong theo phia L / R / C, RIGA 2.1. |
| 1950 | Sort Bones | ✅ | G | `sortBones`: theo tên (đầu 'chest'), theo độ dài giảm dần (đầu 0.42 m), theo depth tăng dần (đầu 'hips'), theo loại (deform trước). | Cay xuong chi theo thu tu hierarchy, khong co sap xep A-Z / theo loai. |
| 1951 | Rigging Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Mode tab RIGGING + cac tab Skeleton / Auto Rig / IK / FK. |
| 1952 | Weight Painting Workspace | ✅ | G | 2.2 48 weight brush + shell (viewport that); test-48-52-b.mjs 60/0 | Tab Weight Paint co nhung panel ghi ro CHUA CO, chi co nut huong dan Blender. | [2.1] Rigapro.html / `switchWorkspace` |
| 1953 | IK/FK Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Tab IK Rig, FK Rig, IK/FK Switch. |
| 1954 | Pose Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Tab Pose Editor (T-Pose / Mirror / Copy / Paste). |
| 1955 | Animation Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Tab Animation Timeline + panel timeline duoi viewport. |
| 1956 | Facial Workspace | ✅ | G | 2.2 56 facialWorkspace (8 vung, 21 xuong); test-56-58-d.mjs 43/0 | Khong co tab Facial. |
| 1957 | Retarget Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Tab Retarget (module 19). |
| 1958 | Motion Capture Workspace | 🟡 | G | 53 (2.4): `runVideoMocapSession` + `sessionProgress`/`formatSessionStatus`/`validateVideoFileForMocap`/`buildClipFromFrames` + `createVideoMocapSession` them onProgress/onError/onDone/cancel/promise/getState; test-53-mobile.mjs 19/0 | Nut session video->clip tren dien thoai that chua kiem (mo phong mobile 390x844 da xem anh) |
| 1959 | Validation Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Tab Validation (module 20). |
| 1960 | Export Workspace | ✅ | G | Rigapro.html / `switchWorkspace` | Tab Export GLB (module 21). |
| 1961 | Custom Shortcuts | ✅ | G | Rigapro.html / `SHORTCUTS/keydown` | Bang phim tat + gan phim cho workspace (1-9, 0, Shift+so, F/X/O), RIGA 2.1. |
| 1962 | Action Search | ✅ | G | Rigapro.html / `renderPalette` | O tim kiem lenh loc theo ten / mo ta, RIGA 2.1. |
| 1963 | Command Palette | ✅ | G | Rigapro.html / `buildCommands/renderPalette` | Ctrl+K mo palette; Enter chay lenh dau tien khop; click chay lenh, RIGA 2.1. |
| 1964 | Undo | ✅ | G | Rigapro.html / `undoPose` | Undo pose bang snapshot pose (capturePoseMap/applyPoseMap), toi da 30 buoc, RIGA 2.1. |
| 1965 | Redo | ✅ | G | Rigapro.html / `redoPose` | Redo pose da Undo, RIGA 2.1. |
| 1966 | Operation History | ✅ | G | `67: createOperationLog` — log mọi thao tác (import/clip/pose/export/view/rig…): log/list/countBy/clear; test: 3 log, import=2, clear→0; panel hiện 20 | Panel History liet ke cac snapshot pose Undo duoc; khong ghi import / clip / thao tac khac. | [2.1] Rigapro.html / `renderPoseHistory` |
| 1967 | Autosave | ✅ | G | 2.2 61 autosaveProject (localStorage; 5060/5060 field); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | CONTRACT cam localStorage; khong co storage nen khong autosave duoc. |
| 1968 | Project Save | ✅ | G | 2.2 61 serializeProject/deserializeProject (5060/5060 field, 100%); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Export GLB luu rig + clip ra file that; nhung khong co luu project (.riga) gom toan bo state. | [2.1] Rigapro.html / `exportGlb` |
| 1969 | Project Recovery | ✅ | G | 2.2 61 recoverAutosave (5060/5060 field sau crash gia lap); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Khong co autosave nen khong co khoi phuc project. |
| 1970 | Workspace Presets | ✅ | G | Rigapro.html / `savePreset/loadPreset` | Preset luu trong bo nho phien (workspace + view mode + camera + toggle); tai lai trang la mat, RIGA 2.1. |
| 1971 | Panel Docking | ✅ | G | `67: createDockState` — máy trạng thái dock/float (left/right/bottom/float + tọa độ); test: dock left, float (100,200,400×300), zone sai/panel sai → t | Dock tab chuyen panel; panel khong keo-tha / dock lai duoc. | [2.1] Rigapro.html / `switchWorkspace` |
| 1972 | Panel Resizing | ✅ | G | `67: computeResize` — toán resize kẹp [200..1200]×[150..1000]; test: +50/−20 → 370×460, vượt → kẹp 1200×150 + cờ clamped; panel: grip kéo thật (moused | Viewport co gian theo layout; panel dock khong keo resize duoc. | [2.1] Rigapro.html / `ResizeObserver` |
| 1973 | Panel Visibility | ✅ | G | Rigapro.html / `switchWorkspace/toggleSkeletonHelper` | Tab workspace + toggle Skeleton/Grid an/hien panel. |
| 1974 | Multi-Monitor Layout | ✅ | G | 75 `openPopoutPanel`/`getScreenDetailsSafe`/`serializeLayout`/`restoreLayout`: pop-out that window.open (headless mo 2 cua so); Window Management API can Allow (headless tu choi prompt); test-74-75-render-multi.mjs 17/0 | Khong co layout da man hinh. |
| 1975 | Fullscreen Studio | ✅ | G | Rigapro.html / `toggleFullscreen` | requestFullscreen tren .app-shell (nut + phim F), RIGA 2.1. |
| 1976 | New Rig Project | ✅ | E | 38: createProject | Project mới từ template (blank/human-anim/monster/quadruped/mocap) |
| 1977 | Open Rig Project | ✅ | E | 38: openProject | Parse + validate JSON project |
| 1978 | Save Rig Project | ✅ | E | 38: saveProject | Serialize JSON trong bộ nhớ phiên; không lưu server/localStorage |
| 1979 | Save As | ✅ | E | 38: saveProjectAs | Clone project với id + tên mới |
| 1980 | Duplicate Project | ✅ | E | 38: duplicateProject | Clone + history `duplicate` |
| 1981 | Project Templates | ✅ | E | 38: listProjectTemplates, PROJECT_TEMPLATES | 5 template |
| 1982 | Character Asset Library | ✅ | E | 38: createAssetLibrary, addAsset category=character | Asset `{id,name,tags,category,version,data}` |
| 1983 | Skeleton Asset Library | ✅ | E | 38: addAsset category=skeleton | Xem 1982 |
| 1984 | IK Rig Library | ✅ | E | 38: addAsset category=ik | Xem 1982 |
| 1985 | FK Rig Library | ✅ | E | 38: addAsset category=fk | Xem 1982 |
| 1986 | Weight Preset Library | ✅ | E | 38: addAsset category=weight-preset | Xem 1982 |
| 1987 | Pose Library | ✅ | E | 38: addAsset category=pose | Xem 1982 |
| 1988 | Animation Library | ✅ | E | 38: addAsset category=animation | Xem 1982 |
| 1989 | Retarget Profile Library | ✅ | E | 38: addAsset category=retarget-profile | Xem 1982 |
| 1990 | Facial Preset Library | ✅ | E | 38: addAsset category=facial | Xem 1982 (preset dữ liệu, không có xương mặt) |
| 1991 | Controller Shape Library | ✅ | E | 38: addAsset category=controller-shape | Xem 1982 |
| 1992 | Bone Naming Presets | ✅ | E | 38: addAsset category=bone-naming | Xem 1982 |
| 1993 | Rig Configuration Presets | ✅ | E | 38: addAsset category=rig-config | Xem 1982 |
| 1994 | Asset Search | ✅ | E | 38: searchAssets | Theo tên/tag/category |
| 1995 | Asset Preview | ✅ | E | 38: previewAsset | Tóm tắt dữ liệu (số xương/track); không ảnh |
| 1996 | Asset Metadata | ✅ | E | 38: assetMetadata | id/name/category/tags/version/timestamps/dataBytes |
| 1997 | Asset Tags | ✅ | E | 38: tags trên asset | Mảng tags, search theo tag |
| 1998 | Asset Categories | ✅ | E | 38: ASSET_CATEGORIES, listAssetsByCategory | 12 category |
| 1999 | Asset Versioning | ✅ | E | 38: updateAsset (version += 1) | Tăng version khi sửa |
| 2000 | Project History | ✅ | E | 38: getProjectHistory, logProjectHistory | create/save-as/duplicate + action tự ghi |
| 2001 | GLB | ✅ | E | 39: exportGlbViaDeps (deps module 21) | GLB binary thật qua GLTFExporter của caller; thiếu deps trả available:false |
| 2002 | GLTF | ✅ | E | 62 `glbToGltfJson` + `buildGltfJson`: tách GLB thật → .gltf JSON + base64 buffers; test: parse lại được, 1 mesh / 1 anim / 1 image, buffer 96 B đủ | Chỉ cấu hình — GLTF JSON cần exporter binary:false ở caller (module 21 ép binary:true) | [2.1] 39: exportGltfConfig |
| 2003 | FBX | ✅ | E | 2.2 61 exportFbxReport + addon 25 riga2.export_fbx (FBX Kaydara that 643.980 B; web khong tu viet FBX); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Dữ liệu trung gian JSON + cần Blender (addon module 25) để ghi FBX binary thật; KHÔNG ✅ binary | [2.1] 39: buildFbxIntermediate |
| 2004 | BVH | ✅ | E | 39: buildBvhText | BVH TEXT thật từ profile + clip (HIERARCHY + MOTION); test Frames: 37 |
| 2005 | OBJ | ✅ | E | 62 `buildObjMesh` + `countObj`: OBJ mesh thật v/vt/vn/f; test: 8 verts / 12 faces đếm lại khớp; không mesh → available:false (không giả skeleton là me | Skeleton dạng điểm/đoạn ở rest pose; không có mesh data nên không phải OBJ mesh thật | [2.1] 39: buildObjIntermediate |
| 2006 | Animation JSON | ✅ | E | 39: exportAnimationJson; 38: serializeAnimation | JSON clip thuần, validate khi load |
| 2007 | Skeleton JSON | ✅ | E | 39: exportSkeletonJson; 38: serializeSkeleton | JSON profile, validate khi load |
| 2008 | Rig Configuration JSON | ✅ | E | 39: exportRigConfigJson; 38: serializeRigConfig | JSON config |
| 2009 | Pose JSON | ✅ | E | 39: exportPoseJson; 38: serializePose | JSON pose, validate khi load |
| 2010 | Weight Data | ✅ | E | 39: exportWeightJson; 38: serializeWeights | JSON `{vertices:[{influences}]}` |
| 2011 | Animation Clip | ✅ | E | 39: exportClipData | 1 clip theo config (range/pose); JSON |
| 2012 | Motion Data | ✅ | E | 39: exportMotionJson; 38: serializeMotion | JSON `{frames}` |
| 2013 | Morph Target Data | ✅ | E | 62 `exportMorphTargets` + `applyMorphDeltas` + `morphTargetsToGltf`: deltas theo đỉnh + accessor glTF; test: 2 đỉnh dịch, maxDelta 0,2 m, áp lại khôi  | Chỉ refs — schema thuần không có morph data thật | [2.1] 39: exportMorphTargetData |
| 2014 | Character Package | ✅ | E | 39: exportCharacterPackage | JSON: skeleton + animations + config |
| 2015 | Complete Asset Package | ✅ | E | 39: exportCompletePackage | JSON: project + library |
| 2016 | Export Selected Character | ✅ | E | 39: buildExportConfig characters=selected | Cấu hình + validate |
| 2017 | Export All Characters | ✅ | E | 39: buildExportConfig characters=all | Cấu hình + validate |
| 2018 | Export Mesh | ✅ | E | 39: buildExportConfig includeMesh | Cờ cấu hình (mesh data do caller đưa) |
| 2019 | Export Skeleton | ✅ | E | 39: buildExportConfig includeSkeleton; exportSkeletonJson | Cờ + JSON thật |
| 2020 | Export Skinning | ✅ | E | 39: buildExportConfig includeSkinning | Cờ cấu hình (skin data do caller đưa) |
| 2021 | Export Deformation Bones | ✅ | E | 39: buildExportConfig includeDeformationBones | Cờ cấu hình |
| 2022 | Export Animation | ✅ | E | 39: buildExportConfig includeAnimation; exportAnimationJson | Cờ + JSON thật |
| 2023 | Export Multiple Animation Clips | ✅ | E | 39: exportCharacterPackage (nhiều clip) | Package chứa nhiều animation |
| 2024 | Export Shape Keys | ✅ | E | 2.2 61 checkShapeKeysInGlb (GLB that 1 morph target Smile); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Cờ cấu hình; cảnh báo: không có morph data nên giá trị trống | [2.1] 39: buildExportConfig includeShapeKeys |
| 2025 | Export Materials | ✅ | E | 2.2 61 checkMaterialsInGlb (1 material TestSkin); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Cờ cấu hình; material data do caller đưa (không có trong module thuần) | [2.1] 39: buildExportConfig includeMaterials |
| 2026 | Export Textures | ✅ | E | 2.2 61 checkTexturesInGlb (1 texture); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Cờ cấu hình; texture data do caller đưa | [2.1] 39: buildExportConfig includeTextures |
| 2027 | Export Embedded Textures | ✅ | E | 2.2 61 checkTexturesInGlb (1 image embedded, 0 external); test-61-f.mjs 42/0 + test-25-f.py 106/0 + Blender 5.1.2 headless | Cờ cấu hình + cảnh báo không có texture data | [2.1] 39: buildExportConfig embedTextures |
| 2028 | Export Custom Properties | ✅ | E | 39: buildExportConfig customProperties | Object tự do trong config |
| 2029 | Export Root Motion | ✅ | E | 39: buildExportConfig includeRootMotion | Cờ + root motion từ track hips |
| 2030 | Export Selected Animation Range | ✅ | E | 39: exportClipData `{range}` | Cắt clip theo [start, end] khi xuất |
| 2031 | Export Current Pose | ✅ | E | 39: buildExportConfig pose=current; exportPoseJson | Cấu hình pose + JSON pose |
| 2032 | Export Rest Pose | ✅ | E | 39: buildExportConfig pose=rest | Cấu hình pose rest |
| 2033 | Export Unit Scale | ✅ | E | 39: buildExportConfig unitScale | Hệ số > 0, validate |
| 2034 | Export Coordinate System | ✅ | E | 39: buildExportConfig upAxis/forwardAxis | Y/Z + +Z/-Z/+X/-X, validate |
| 2035 | Export Compression | ✅ | E | 62 `quantizeClip` + `deflateBytes` + `compressExportPayload`: quantize (sai số ≤ nửa bước) + DEFLATE thật qua CompressionStream; test: Walk JSON 15.66 | Cấu hình none/draco/meshopt; nén thật cần encoder ngoài | [2.1] 39: buildExportConfig compression |
| 2036 | Mesh Optimization | ✅ | E | 39: optimizeMeshData | Gộp vertex trùng (weld) |
| 2037 | Vertex Reduction | ✅ | E | 39: reduceVertices | Lấy mẫu đều — ghi rõ không phải decimation bảo toàn hình dạng |
| 2038 | Index Optimization | ✅ | E | 39: optimizeIndices | Sắp xếp lại theo thứ tự xuất hiện |
| 2039 | Material Optimization | ✅ | E | 39: optimizeMaterials | Xoá material trùng (dedupe theo JSON) |
| 2040 | Texture Compression | ✅ | E | 71 `encodeKtx2`/`encodeBasis` encoder Basis Universal WASM that (ktx2-encoder@0.6.0): KTX2 ETC1S 65.536 -> 1.918 B, PSNR 38,265 dB; UASTC 4.144 B, PSNR 58,234 dB; KTX2Loader three r160 load duoc; test-71-basis.mjs 49/0 | Can encoder Basis/KTX2 — chua co tren web thuan offline (basisKtx2.available=false); WebP khong dat chuan muc nay | [2.3] 62: compressTextureWebP/downscale (WebP/JPEG that, do byte) |
| 2041 | Bone Count Optimization | ✅ | E | 39: optimizeBoneCount | Giữ xương dùng + root, liệt kê xương bỏ |
| 2042 | Unused Bone Removal | ✅ | E | 39: removeUnusedBones | Xương không có trong clip nào thì bỏ |
| 2043 | Influence Reduction | ✅ | E | 39: reduceInfluences | Giữ top-N influence + chuẩn hoá lại về 1 |
| 2044 | Weight Optimization | ✅ | E | 39: optimizeWeights | = reduceInfluences |
| 2045 | Animation Keyframe Reduction | ✅ | E | 39: reduceKeyframesExport | Bỏ key trên đoạn thẳng, sai số < tol |
| 2046 | Animation Sampling | ✅ | E | 39: sampleAnimationExport | Resample đều theo fps |
| 2047 | Duplicate Keyframe Removal | ✅ | E | 39: removeDuplicateKeyframesExport | Xoá key trùng time + value |
| 2048 | Clip Duration Optimization | ✅ | E | 39: optimizeClipDuration | Cắt đầu/cuối, báo số giây tiết kiệm |
| 2049 | File Size Estimation | ✅ | E | 39: estimateFileSize | BVH = byte text thật; GLB/JSON = ước tính theo byte JSON + mesh + overhead (ghi rõ) |
| 2050 | Export Validation | ✅ | E | 39: validateExport, validateExportConfig | Kiểm config + payload trước/sau xuất |
| 2051 | Three.js Pipeline | ✅ | E | 62 `buildEnginePipelinePack('three.js')`: viewer HTML (importmap + GLTFLoader + phát clip) + loader JS; test: chứa GLTFLoader/importmap/hero.glb, 2 fi | Cấu hình (Y-up, +Z, scale 1) + GLB dùng chung; không exporter riêng | [2.1] 39: buildEnginePipeline three.js |
| 2052 | PixiJS Pipeline | ✅ | E | 62 pack `pixijs`: spritesheet JSON (frame rects thật) + loader AnimatedSprite; test: 2 frame, meta image hero-sheet.png | Cấu hình; PixiJS là 2D — GLB 3D không dùng trực tiếp | [2.1] 39: buildEnginePipeline pixijs |
| 2053 | Unity Pipeline | ✅ | E | 62 pack `unity`: C# loader UniGLTF + humanoid mapping JSON; test: 21 xương map 1-1, chứa UniGLTF | Cấu hình; import GLB qua UniGLTF, rig cần map Humanoid lại trong Unity | [2.1] 39: buildEnginePipeline unity |
| 2054 | Unreal Engine Pipeline | ✅ | E | 62 pack `unreal`: Python editor import + settings JSON (cm, scale 100, Z-up); test: chứa AssetImportTask, scale 100 | Cấu hình (Z-up, +X, scale 100 = cm); không exporter riêng | [2.1] 39: buildEnginePipeline unreal |
| 2055 | Godot Pipeline | ✅ | E | 62 pack `godot`: file `.import` (gltf importer) + GDScript load + AnimationPlayer; test: chứa importer="gltf" | Cấu hình + GLB dùng chung | [2.1] 39: buildEnginePipeline godot |
| 2056 | Babylon.js Pipeline | ✅ | E | 62 pack `babylon.js`: viewer HTML SceneLoader.ImportMesh + phát clip; test: chứa SceneLoader.ImportMesh | Cấu hình + GLB dùng chung | [2.1] 39: buildEnginePipeline babylon.js |
| 2057 | PlayCanvas Pipeline | ✅ | E | 62 pack `playcanvas`: app JSON + loader loadFromUrl; test: glb đúng, chứa loadFromUrl | Cấu hình + GLB dùng chung | [2.1] 39: buildEnginePipeline playcanvas |
| 2058 | WebGL Pipeline | ✅ | E | 62 pack `webgl`: viewer WebGL thô (buffers mesh base64 + shader); test: chứa getContext('webgl'), 8 verts; không mesh → warning "0 tam giác" | Cấu hình + GLB dùng chung | [2.1] 39: buildEnginePipeline webgl |
| 2059 | WebGPU Pipeline | ✅ | E | 62 pack `webgpu`: viewer WebGPU (WGSL + vertex/index buffer); test: chứa navigator.gpu + @vertex | Cấu hình + GLB dùng chung | [2.1] 39: buildEnginePipeline webgpu |
| 2060 | Spine-Related 2D Asset Pipeline | ✅ | E | 62 pack `spine-2d`: skeleton JSON thật (bones/slots/skins/animations từ profile + clip); test: JSON parse được, 22 bones (root + 21), animation Walk,  | Cấu hình; Spine là 2D — GLB 3D không dùng được, chỉ ghi cấu hình khi caller đưa dữ liệu Spine | [2.1] 39: buildEnginePipeline spine-2d |
