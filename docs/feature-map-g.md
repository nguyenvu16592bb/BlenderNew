# Feature Map — Nhóm G: Workspace / UI + View (mục 1901–1975)

Đối chiếu TỪNG mục trong danh sách RIGA 2.0 với `Rigapro.html` hiện có (sau vòng RIGA 2.1, nhóm G).
Mọi trạng thái đều có module/hàm thật đứng sau hoặc ghi rõ lý do chưa có — không bịa số.
Nguồn dữ liệu chung với Dashboard: mảng `FEATURE_MAP_ROWS_G` trong `Rigapro.html` (75 mục),
tính % qua `js/riga2/40-feature-map.js` (`featureMapSummary` / `featureMapByGroup` /
`featureMapSearch` / `featureMapGaps`). File này được sinh từ đúng mảng đó nên hai nơi không lệch nhau.

Ký hiệu: ✅ = có thật (nút bấm được, hàm chạy thật) · 🟡 = một phần (có UI hoặc hàm liên quan nhưng thiếu chế độ/panel riêng)
· ❌ = chưa có (không tạo nút giả).

## 1901–1920 — View / Camera — ✅ 18 / 🟡 0 / ❌ 2 (tổng 20)

| ID | Tên | TT | Module / Hàm | Ghi chú |
|---:|---|---|---|---|
| 1901 | 3D Perspective View | ✅ | Rigapro.html / `PerspectiveCamera` | Camera phoi canh mac dinh 45 do; nhan PERSPECTIVE o viewport. |
| 1902 | Orthographic View | ✅ | Rigapro.html / `switchProjection` | Toggle Perspective <-> Orthographic that (doi camera + tao lai OrbitControls), RIGA 2.1. |
| 1903 | Front View | ✅ | Rigapro.html / `setViewAxis(front)` | Dat camera theo truc +Z, giu khoang cach hien tai. |
| 1904 | Back View | ✅ | Rigapro.html / `setViewAxis(back)` | Dat camera theo truc -Z. |
| 1905 | Left View | ✅ | Rigapro.html / `setViewAxis(left)` | Dat camera theo truc -X. |
| 1906 | Right View | ✅ | Rigapro.html / `setViewAxis(right)` | Dat camera theo truc +X. |
| 1907 | Top View | ✅ | Rigapro.html / `setViewAxis(top)` | Dat camera theo truc +Y (lech nhe de tranh suy bien up-vector). |
| 1908 | Bottom View | ✅ | Rigapro.html / `setViewAxis(bottom)` | Dat camera theo truc -Y. |
| 1909 | Camera View | ❌ | — | Khong co camera da luu / che do xem qua camera; chi co 1 camera viewport duy nhat. |
| 1910 | Orbit | ✅ | Rigapro.html / `OrbitControls` | Keo xoay quanh target (OrbitControls). |
| 1911 | Pan | ✅ | Rigapro.html / `OrbitControls` | Pan mac dinh cua OrbitControls (chuot phai / 2 ngon). |
| 1912 | Zoom | ✅ | Rigapro.html / `OrbitControls` | Wheel zoom (OrbitControls). |
| 1913 | Frame Selection | ✅ | Rigapro.html / `frameSelection` | Fit camera vao xuong dang chon (khoang cach 1.5 m), RIGA 2.1. |
| 1914 | Frame All | ✅ | Rigapro.html / `frameAll` | Fit camera vao toan rig qua fitCameraToObject; bao toast khi chua co rig. |
| 1915 | Focus Bone | ✅ | Rigapro.html / `focusBone` | Dua controls.target ve vi tri the gioi cua xuong dang chon (0.9 m), RIGA 2.1. |
| 1916 | Grid | ✅ | Rigapro.html / `gridToggle` | GridHelper 6 m bat/tat that. |
| 1917 | World Axis | ✅ | Rigapro.html / `AxesHelper` | AxesHelper + widget truc X/Y/Z o goc viewport. |
| 1918 | Local Axis | ❌ | — | Khong ve truc local theo tung xuong. |
| 1919 | Bone Overlay | ✅ | Rigapro.html / `toggleSkeletonHelper` | SkeletonHelper bat/tat, dong bo 2 nut Skeleton. |
| 1920 | Skeleton Overlay | ✅ | Rigapro.html / `SkeletonHelper` | Cung 1 overlay SkeletonHelper nhu 1919 (khong co lop skeleton rieng thu 2). |

## 1921–1935 — View Modes — ✅ 5 / 🟡 6 / ❌ 4 (tổng 15)

| ID | Tên | TT | Module / Hàm | Ghi chú |
|---:|---|---|---|---|
| 1921 | Solid Mode | ✅ | Rigapro.html / `WebGLRenderer` | Mesh render solid mac dinh (material mac dinh, co den). |
| 1922 | Wireframe Mode | ✅ | Rigapro.html / `setWireframe` | material.wireframe = true/false that tren mesh rig, RIGA 2.1. |
| 1923 | Material Preview | 🟡 | Rigapro.html / `viewport` | Viewport render material that voi den, nhung khong co panel preview vat lieu rieng (sphere mau). |
| 1924 | Rendered Preview | ❌ | — | Khong co render offline / path-traced; chi co viewport WebGL realtime. |
| 1925 | X-Ray Bones | ✅ | Rigapro.html / `setXRay` | Mesh trong suot opacity 0.25 + SkeletonHelper hien -> thay xuong xuyen mesh, RIGA 2.1. |
| 1926 | X-Ray Mesh | 🟡 | Rigapro.html / `setXRay` | Dung chung nut X-Ray voi 1925; khong co che do x-ray mesh rieng (khong depth-peeling rieng). |
| 1927 | Deformation View | 🟡 | Rigapro.html / `updateValidationPanel` | Workspace Deformation validate clip + jointRanges that, nhung khong co heatmap / lop xem bien dang tren mesh. |
| 1928 | Weight Paint View | ❌ | Rigapro.html | Panel Weight Paint ghi ro CHUA CO; demo rig rigid-segment, khong co skin weight that de paint. |
| 1929 | IK Debug View | 🟡 | Rigapro.html / `renderIkChains/testIkArm` | Workspace IK liet ke chain + test solveTwoBone that, nhung khong co duong debug IK (target/pole) trong viewport 3D. |
| 1930 | FK Debug View | 🟡 | Rigapro.html / `applyFkRotate` | Panel FK xoay xuong that, nhung khong co overlay debug FK rieng. |
| 1931 | Bone Only View | ✅ | Rigapro.html / `setViewMode(bones)` | An mesh, chi hien skeleton, RIGA 2.1. |
| 1932 | Mesh Only View | ✅ | Rigapro.html / `setViewMode(mesh)` | An skeleton, chi hien mesh, RIGA 2.1. |
| 1933 | Control Only View | ❌ | — | Khong co object control 3D trong viewport (control chi la o so X/Y/Z) nen khong co gi de hien rieng. |
| 1934 | Joint Only View | 🟡 | Rigapro.html / `SkeletonHelper` | SkeletonHelper ve khop noi bang doan thang, nhung khong co sphere khop rieng cho che do joint-only. |
| 1935 | Rig Comparison View | ❌ | — | Khong co so sanh 2 rig canh nhau. |

## 1936–1950 — Outliner / Cây xương — ✅ 3 / 🟡 5 / ❌ 7 (tổng 15)

| ID | Tên | TT | Module / Hàm | Ghi chú |
|---:|---|---|---|---|
| 1936 | Scene Outliner | 🟡 | Rigapro.html / `renderBoneTree` | Cay xuong liet ke xuong theo hierarchy, nhung khong co outliner scene (mesh / den / camera). |
| 1937 | Character Outliner | 🟡 | Rigapro.html / `renderBoneTree` | Cung cay xuong dung lam character outliner; khong co panel rieng cho nhan vat. |
| 1938 | Skeleton Hierarchy | ✅ | Rigapro.html / `renderBoneTree` | Cay xuong theo parent that (demo rig hoac import GLB). |
| 1939 | Bone Collections | ❌ | — | Khong co nhom / collection xuong. |
| 1940 | Rig Controls Tree | 🟡 | Rigapro.html / `refreshControlRig` | Panel Control Rig liet ke IK target / pole dang hang (o so), khong phai cay. |
| 1941 | IK/FK Tree | 🟡 | Rigapro.html / `renderIkChains` | Panel IK liet ke chain dang hang + IK/FK Switch; khong phai cay. |
| 1942 | Deform Bones Tree | ❌ | — | Rig rigid-segment khong phan biet deform bone vs control bone. |
| 1943 | Helper Bones Tree | ❌ | — | Khong co helper bone rieng. |
| 1944 | Facial Rig Tree | ❌ | — | Khong co facial rig. |
| 1945 | Hand Rig Tree | ❌ | — | Khong co cay rig tay / ngon (ban tay la 1 xuong). |
| 1946 | Prop Rig Tree | ❌ | — | Khong co prop rig. |
| 1947 | Animation Track Tree | 🟡 | Rigapro.html / `refreshClipList` | Clip list + timeline co, nhung khong co cay track theo tung xuong. |
| 1948 | Search Bones | ✅ | Rigapro.html / `renderBoneTree` | O tim kiem loc cay xuong theo ten (khop chuoi, khong phan biet hoa/thuong), RIGA 2.1. |
| 1949 | Filter Bones | ✅ | Rigapro.html / `renderBoneTree` | Loc xuong theo phia L / R / C, RIGA 2.1. |
| 1950 | Sort Bones | ❌ | — | Cay xuong chi theo thu tu hierarchy, khong co sap xep A-Z / theo loai. |

## 1951–1960 — Workspace — ✅ 7 / 🟡 1 / ❌ 2 (tổng 10)

| ID | Tên | TT | Module / Hàm | Ghi chú |
|---:|---|---|---|---|
| 1951 | Rigging Workspace | ✅ | Rigapro.html / `switchWorkspace` | Mode tab RIGGING + cac tab Skeleton / Auto Rig / IK / FK. |
| 1952 | Weight Painting Workspace | 🟡 | Rigapro.html / `switchWorkspace` | Tab Weight Paint co nhung panel ghi ro CHUA CO, chi co nut huong dan Blender. |
| 1953 | IK/FK Workspace | ✅ | Rigapro.html / `switchWorkspace` | Tab IK Rig, FK Rig, IK/FK Switch. |
| 1954 | Pose Workspace | ✅ | Rigapro.html / `switchWorkspace` | Tab Pose Editor (T-Pose / Mirror / Copy / Paste). |
| 1955 | Animation Workspace | ✅ | Rigapro.html / `switchWorkspace` | Tab Animation Timeline + panel timeline duoi viewport. |
| 1956 | Facial Workspace | ❌ | — | Khong co tab Facial. |
| 1957 | Retarget Workspace | ✅ | Rigapro.html / `switchWorkspace` | Tab Retarget (module 19). |
| 1958 | Motion Capture Workspace | ❌ | — | Khong co tab Mocap; clip deu procedural, khong nhan mocap. |
| 1959 | Validation Workspace | ✅ | Rigapro.html / `switchWorkspace` | Tab Validation (module 20). |
| 1960 | Export Workspace | ✅ | Rigapro.html / `switchWorkspace` | Tab Export GLB (module 21). |

## 1961–1975 — Studio / Lệnh / Lưu trữ — ✅ 8 / 🟡 4 / ❌ 3 (tổng 15)

| ID | Tên | TT | Module / Hàm | Ghi chú |
|---:|---|---|---|---|
| 1961 | Custom Shortcuts | ✅ | Rigapro.html / `SHORTCUTS/keydown` | Bang phim tat + gan phim cho workspace (1-9, 0, Shift+so, F/X/O), RIGA 2.1. |
| 1962 | Action Search | ✅ | Rigapro.html / `renderPalette` | O tim kiem lenh loc theo ten / mo ta, RIGA 2.1. |
| 1963 | Command Palette | ✅ | Rigapro.html / `buildCommands/renderPalette` | Ctrl+K mo palette; Enter chay lenh dau tien khop; click chay lenh, RIGA 2.1. |
| 1964 | Undo | ✅ | Rigapro.html / `undoPose` | Undo pose bang snapshot pose (capturePoseMap/applyPoseMap), toi da 30 buoc, RIGA 2.1. |
| 1965 | Redo | ✅ | Rigapro.html / `redoPose` | Redo pose da Undo, RIGA 2.1. |
| 1966 | Operation History | 🟡 | Rigapro.html / `renderPoseHistory` | Panel History liet ke cac snapshot pose Undo duoc; khong ghi import / clip / thao tac khac. |
| 1967 | Autosave | ❌ | — | CONTRACT cam localStorage; khong co storage nen khong autosave duoc. |
| 1968 | Project Save | 🟡 | Rigapro.html / `exportGlb` | Export GLB luu rig + clip ra file that; nhung khong co luu project (.riga) gom toan bo state. |
| 1969 | Project Recovery | ❌ | — | Khong co autosave nen khong co khoi phuc project. |
| 1970 | Workspace Presets | ✅ | Rigapro.html / `savePreset/loadPreset` | Preset luu trong bo nho phien (workspace + view mode + camera + toggle); tai lai trang la mat, RIGA 2.1. |
| 1971 | Panel Docking | 🟡 | Rigapro.html / `switchWorkspace` | Dock tab chuyen panel; panel khong keo-tha / dock lai duoc. |
| 1972 | Panel Resizing | 🟡 | Rigapro.html / `ResizeObserver` | Viewport co gian theo layout; panel dock khong keo resize duoc. |
| 1973 | Panel Visibility | ✅ | Rigapro.html / `switchWorkspace/toggleSkeletonHelper` | Tab workspace + toggle Skeleton/Grid an/hien panel. |
| 1974 | Multi-Monitor Layout | ❌ | — | Khong co layout da man hinh. |
| 1975 | Fullscreen Studio | ✅ | Rigapro.html / `toggleFullscreen` | requestFullscreen tren .app-shell (nut + phim F), RIGA 2.1. |

## Tổng kết

G: ✅ 41 / 🟡 16 / ❌ 18 (tổng 75)

- Hoàn thành (✅): 41/75 = 54.7%. Tính cả một phần (✅+🟡): 57/75 = 76.0%.
- Nhóm yếu nhất: Outliner (✅ 3/15 — cây xương có thật nhưng chưa có Bone Collections / cây Facial / Hand / Prop / Deform / Helper).
- Nhóm mạnh nhất: View/Camera (✅ 18/20 — chỉ thiếu Camera View và Local Axis).

## Đã làm thật trong vòng 2.1 (nhóm G)

- View theo trục Front/Back/Left/Right/Top/Bottom (`setViewAxis`), Orthographic toggle thật (`switchProjection`: đổi camera + tạo lại OrbitControls), Frame All / Frame Selection / Focus Bone, X-Ray bones (mesh transparent 0.25 + SkeletonHelper), Wireframe thật, Bone-only / Mesh-only, Fullscreen.
- Undo/Redo pose bằng snapshot pose có sẵn (`capturePoseMap`/`applyPoseMap`, tối đa 30 bước, chỉ undo pose — không undo import/clip/export), panel Operation History liệt kê snapshot.
- Command Palette / Action Search (Ctrl+K, gõ tên workspace/chức năng → chạy hàm), Custom Shortcuts (bảng phím + gán phím 1–9/0, Shift+số, F/X/O), Workspace Presets lưu trong bộ nhớ phiên.
- Search Bones + Filter Bones (L/R/C) trong panel Skeleton; card Feature Map trên Dashboard tính % từ mảng rows qua module 40.

## Chưa làm + lý do (để ❌, không tạo nút giả)

- 1909 Camera View: không có camera đã lưu / chế độ xem qua camera; chỉ có 1 camera viewport.
- 1918 Local Axis: không vẽ trục local theo từng xương.
- 1924 Rendered Preview: cần render offline/path-traced; chỉ có viewport WebGL realtime.
- 1928 Weight Paint View: demo rig là rigid-segment, không có skin weight thật để paint (panel ghi rõ CHƯA CÓ).
- 1933 Control Only View: không có object control 3D trong viewport (control chỉ là ô số X/Y/Z).
- 1935 Rig Comparison View: không có so sánh 2 rig cạnh nhau.
- 1939 Bone Collections, 1942 Deform Bones Tree, 1943 Helper Bones Tree, 1944 Facial Rig Tree, 1945 Hand Rig Tree, 1946 Prop Rig Tree: không có dữ liệu/cây tương ứng trên rig hiện tại.
- 1950 Sort Bones: cây xương chỉ theo thứ tự hierarchy.
- 1956 Facial Workspace, 1958 Motion Capture Workspace: không có facial rig / mocap (clip đều procedural).
- 1967 Autosave: CONTRACT cấm localStorage, không có storage nên không autosave được.
- 1969 Project Recovery: không có autosave nên không có khôi phục.
- 1974 Multi-Monitor Layout: không có layout đa màn hình.

## Ghi chú về các mục 🟡 (một phần — không tính là xong)

- 1923 Material Preview, 1926 X-Ray Mesh, 1927 Deformation View, 1929 IK Debug View, 1930 FK Debug View, 1934 Joint Only View: có hàm/UI liên quan thật nhưng thiếu chế độ/panel/overlay riêng (xem ghi chú từng mục).
- 1936 Scene Outliner, 1937 Character Outliner, 1940 Rig Controls Tree, 1941 IK/FK Tree, 1947 Animation Track Tree: có cây/danh sách thật nhưng chỉ là dạng hàng hoặc thiếu panel riêng.
- 1952 Weight Painting Workspace: tab có nhưng panel ghi rõ CHƯA CÓ.
- 1966 Operation History: chỉ ghi snapshot pose, không ghi import/clip/thao tác khác.
- 1968 Project Save: Export GLB lưu file thật nhưng không có lưu project (.riga) gồm toàn bộ state.
- 1971 Panel Docking, 1972 Panel Resizing: tab chuyển panel có thật nhưng panel không kéo-thả/dock/resize được.
