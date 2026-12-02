# RIGA 2.4 — Cửa sổ "Viewport Views / Góc nhìn & hiển thị" (module 104)

Cửa sổ riêng vượt ngoài 2.060 mục FEATURE_MAP (tổng 2.060 giữ nguyên —
không sửa FEATURE_MAP, README_RIGA2.md hay Rigapro.html; integrator nối
tab RIGA 2.3 sau). Module `js/riga2/104-viewport-views.js` là ES module
thuần (không DOM, không three, không fetch/localStorage, node-safe, không
side-effect khi import): viewport là dữ liệu thuần (camera position/target,
FOV, projection, overlay flags) để integrator nối vào three.js viewer thật.
Mọi hàm trả state MỚI (không mutate input — test kiểm chứng sau 9 op).

## Kết quả test

| Suite | Kết quả |
|---|---|
| `tests/test-104-viewport-views.mjs` (mới) | **23 passed, 0 failed** |
| Hồi quy `tests/test-74-75-render-multi.mjs` (module 74 đã nối) | 17 passed, 0 failed |
| Hồi quy `tests/test-81-82-weight-layers.mjs` (module 81 đã nối) | 21 passed, 0 failed |
| `node --check` module + test mới | OK |

Chạy: `node tests/test-104-viewport-views.mjs`.

Dùng lại (import, chỉ đọc, KHÔNG sửa): module 81 (`weightHeatmap` —
heatmap weight) và module 74 (`createPathTracer`, `sceneFromMesh`,
`boxTriangles`, `createCamera` — đo FPS Rendered Preview). Không chạm
file của builder AI Rig Assistant (103) hay module nào khác.

## Fixture đo (tự tạo trong test, không file ngoài)

- Hộp kín 1×1×1 m, tâm (0, 0,5, 0): 8 đỉnh, 12 tam giác, **18 cạnh duy
  nhất** (12 cạnh hộp + 6 đường chéo mặt), 2 material (`skin`, `cloth`).
- Skeleton 5 xương: hips [0, 0,92, 0], spine [0, 1,1, 0],
  arm_L [−0,25, 1,35, 0], arm_R [0,25, 1,35, 0], leg_L [−0,11, 0,5, 0].
- Weight cho `arm_L`: đỉnh 0 → 1, đỉnh 1 → 0, đỉnh 2 → 0,5, còn lại 0.
- Camera mặc định: position [0, 1,2, 4], target [0, 0,9, 0],
  khoảng cách |pos−target| = **4,011234 m**, FOV 45°, perspective, solid,
  grid/gizmo bật, các overlay khác tắt.

## Cấu trúc cửa sổ — 17 mục + số đo từng cái

Quy ước trục: Y-up, mét, độ. Front = camera +Z nhìn −Z; Left = camera −X
nhìn +X (yaw +90°); Right = +X nhìn −X (yaw −90°); Top = +Y nhìn −Y
(pitch −90°); Bottom = −Y nhìn +Y (pitch +90°). Góc nhìn theo trục giữ
nguyên khoảng cách camera-target hiện tại, chỉ đổi hướng; up của
Top/Bottom là [0,0,−1] để tránh up song song hướng nhìn.

| # | Mục | Hàm | Số đo (test) |
|---|---|---|---|
| 1 | Left View | `setLeftView` | pos [−4,011234, 0,9, 0], yaw **+90°**, pitch 0°, giữ khoảng cách 4,011234 m |
| 2 | Right View | `setRightView` | pos [+4,011234, 0,9, 0], yaw **−90°**, pitch 0°; left.x = −right.x đúng 1e-6 |
| 3 | Top View | `setTopView` | pos [0, 4,911234, 0], pitch **−90°**, yaw 0°, up [0,0,−1] |
| 4 | Bottom View | `setBottomView` | pos [0, −3,111234, 0], pitch **+90°**; đối xứng Y với Top qua target |
| 5 | Perspective View | `setPerspectiveView(state, fovDeg)` | FOV đúng giá trị đặt: 30/45/60 đều khớp; mặc định 45; fov ≤ 0 hoặc ≥ 180 throw |
| 6 | Orthographic View | `setOrthographicView(state, orthoScale)` | zoom = 1/scale đúng: scale 0,5 → zoom **2**; scale 2 → zoom **0,5**; scale 1 → zoom 1 |
| 7 | Camera View | `saveCameraView` + `goToCameraView` | Lưu ở left/FOV 60 → đi top/ortho → về lại đúng vị trí/target/FOV, **sai số 0 m**; chưa lưu thì throw rõ ràng |
| 8 | Wireframe | `setWireframe(state, mesh)` | Hộp: **18 cạnh, 12 tam giác, 8 đỉnh** (đếm cạnh duy nhất thật từ indices); không mesh → 0 cạnh nhưng vẫn đổi mode |
| 9 | Solid | `setSolid` | Chế độ mặc định; toggle từ wireframe về solid đúng, `isDefault: true` |
| 10 | Material Preview | `setMaterialPreview(state, mesh)` | **2 material: skin, cloth**; không có materials → 0 |
| 11 | Rendered Preview | `setRenderedPreview` (+ `estimateRenderedFps`) | Đổi sang rendered + FPS ước tính đo thật bằng module 74 (render 1 sample 32×18 rồi ngoại suy lên 320×180): lần chạy này **~0,94–4,43 FPS** (CPU path tracer offline — dao động theo tải máy, test chỉ khẳng định hữu hạn > 0 và 2 lần đo cùng bậc độ lớn). Ghi rõ trong kết quả: đây KHÔNG phải FPS realtime của three.js viewer |
| 12 | Skeleton Overlay | `toggleSkeletonOverlay(state, skeleton)` | Bật → **5 xương hiện** đúng tên/vị trí; tắt → rỗng |
| 13 | Weight Paint Overlay | `toggleWeightPaintOverlay(state, data, bone)` | Xương `arm_L`, 8 đỉnh, w 0–1, mean 0,1875; đỉnh w=1 → **[1,0,0] đỏ**, w=0 → **[0,0,1] xanh dương**, w=0,5 → **[0,1,0] xanh lá** (ramp module 81); bật khi chưa chọn xương → throw; tắt → entries rỗng |
| 14 | Bone Names | `toggleBoneNames(state, skeleton)` | Bật → **5 label** đúng tên + vị trí khớp (arm_L [−0,25, 1,35, 0]); tắt → rỗng |
| 15 | Joint Markers | `toggleJointMarkers(state, skeleton)` | Bật → **5 marker** đúng vị trí khớp, bán kính **0,02 m**; tắt → rỗng |
| 16 | Grid | `toggleGrid` + `setGridCellSize(state, cellSizeM)` | Lưới 10 m: ô **0,5 m → 42 đường**, ô **0,25 m → 82 đường**, ô 1 m → 22 đường; tắt → 0 đường; ô ≤ 0 hoặc > 10 m throw |
| 17 | Axis Gizmo | `toggleAxisGizmo` | Góc **bottom-left**, 3 trục X đỏ [1,0,0] / Y xanh lá [0,1,0] / Z xanh dương [0,0,1]; tắt → axes rỗng |

## Hàm thêm (theo yêu cầu)

- `resetView(state)` — về camera mặc định [0, 1,2, 4] / target [0, 0,9, 0],
  FOV 45, perspective, view `front`; trả vị trí trước/sau; giữ nguyên
  display mode + overlay (test: từ top/ortho/rendered+skeleton về đúng
  mặc định, skeleton vẫn bật).
- Preset góc nhìn — `createViewPreset(state, name)` /
  `serializeViewPreset` / `parseViewPreset` / `applyViewPreset` /
  `viewPresetRoundTrip`: preset lưu camera + viewDirection + displayMode +
  overlays + grid + selectedBone; **round-trip identical = true (100%)**;
  JSON sai hoặc thiếu kind/name/camera throw rõ ràng.
- `getViewState(state)` — "hàng nào sáng lên": trả `activeItems` /
  `activeNames`. Mặc định: `[perspective, solid, grid, gizmo]`; sau
  left + wireframe + skeleton: `[left, perspective, wireframe, skeleton,
  grid, gizmo]`; sau khi về Camera View: có thêm `camera`.
- `runAllViewportViews(state, fixtures)` — chạy hết 17 mục tuần tự, trả
  bảng 17 hàng `{num, name, status, detail}` + state cuối + viewState:
  **17/17 pass**; state cuối: display `rendered`, các overlay skeleton /
  weight / boneNames / jointMarkers bật, grid + gizmo bị toggle tắt
  (mặc định bật → toggle 1 lần trong run-all).

## Hàm/const khác integrator dùng

`WINDOW_SPEC_104` (`id: 'viewport-views'`, tab `RIGA 2.3`, 17 mục),
`VIEW_ITEMS_104` (17 mục theo đúng thứ tự trên), `DEFAULT_CAMERA_104`,
`DEFAULT_GRID_104` (ô 0,5 m / lưới 10 m), `GIZMO_AXES_104`,
`GIZMO_CORNER_104` (`bottom-left`), `createViewportState`,
`selectBone104` (chọn xương cho Weight Overlay), `cameraAngles` /
`cameraDistance`, `setFrontView` (nội bộ cho reset), `countMeshEdges`,
`gridLineCount`.

## Giới hạn còn lại (nói thật)

- Logic thuần, chưa nối three.js viewer thật: chưa có render hình, chưa
  kiểm trên trình duyệt/phone — integrator nối UI + viewer sau (theo
  nhiệm vụ, không sửa Rigapro.html ở vòng này).
- FPS Rendered Preview là ước tính của engine path tracer CPU offline
  (module 74), không phải FPS realtime của viewer three.js; số tuyệt đối
  dao động theo tải CPU (0,94–4,43 FPS giữa 2 lần đo trong cùng 1 lần
  chạy test) — chỉ dùng để so sánh tương đối, không phải benchmark.
- `estimateRenderedFps` dùng box proxy khi mesh > 2000 triangle để đo
  không quá chậm; `countMeshEdges` với mesh không-indexed đếm 3 cạnh /
  tam giác (không biết cạnh chung).
- Camera View chỉ lưu 1 góc (snapshot gần nhất); preset chưa lưu vào
  localStorage (state thuần — integrator tự persist nếu cần).
- `runAllViewportViews` toggle grid/gizmo (mặc định bật → tắt); nếu
  integrator muốn run-all giữ nguyên trạng thái ban đầu thì gọi trên
  bản sao state hoặc toggle lại sau.
