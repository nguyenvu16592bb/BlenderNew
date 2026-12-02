# Mesh Tools — RIGA 2.4 (module 107, vượt 2.060 mục)

Cửa sổ **"Mesh Tools / Công cụ Mesh"** theo yêu cầu user *"Mở rộng nâng cấp
1 table windown mesh nhiều nhất dài nhất có thể hơn nữa"*. Một module logic
thuần mới + 1 file test; **không sửa** `Rigapro.html`, `FEATURE_MAP.md`,
`README_RIGA2.md` hay module nào khác — integrator nối tab/nút sau theo mục
"Nối UI" bên dưới.

- `js/riga2/107-mesh-tools.js` — 8 nhóm, 37 công cụ (hàm thuần, đo được).
- Test: `tests/test-107-mesh-tools.mjs` (**38 passed, 0 failed**).
- `node --check` cả 2 file mới: OK.
- Hồi quy liên quan: module độc lập (không import module nào khác, không ai
  import nó) nên không có gì để tụt; test 107 chạy độc lập 38/0.

## Quy ước dữ liệu

- Mesh thuần `{name?, vertices: [[x,y,z],...] (mét), faces: [[a,b,c],...]
  (chỉ số đỉnh, cho phép n-gon), uvs?: [[u,v],...] (1 UV / đỉnh),
  materials?: [{name, textures?: [{name, width, height, channels?}]}],
  faceMaterials?: [chỉ số material / mặt], visible?: true}`.
- Chấp nhận cả dạng `{positions, indices}` của module 69 (tự chuẩn hóa qua
  `normalizeMesh`).
- Mọi hàm **không mutate input** (trả bản copy mới); tham số sai kiểu thì
  throw lỗi rõ ràng.
- Đơn vị: mét cho hình học, mm khi ghi rõ, cm³/cm² cho thể tích/diện tích.

## Fixture đo (test 107 dùng chung)

- **Hộp 1×1×1 m** (8 đỉnh, 12 tam giác, winding hướng ra ngoài, UV
  `u=x+0,5, v=y+0,5`): thể tích **1.000.000 cm³**, diện tích **60.000 cm²**,
  bbox 1×1×1 m, đường chéo √3 ≈ 1,732051 m, cạnh TB 1.138,071 mm
  ((12×1 m + 6×√2 m)/18).
- **Mesh faulty cố tình lỗi** (11 đỉnh, 13 mặt): hộp + 2 đỉnh trùng (8, 9)
  + 1 đỉnh mồ côi (10, tại [2,2,2]) + 2 mặt 0 diện tích ([0,0,1], [2,2,2])
  + 1 mặt lật ngược (mặt 4) + 1 lỗ (bỏ mặt 11).
- **Mặt phẳng UV** (2 tam giác phủ kín [0,1]²), **mesh UV chồng** (2 tam giác
  UV giống hệt nhau), **tam giác UV lẻ** (đo lật/xoay/scale tọa độ),
  **hộp có material** (`da`: 1 texture 1024² RGBA; `vai`: 2 texture 512² RGB).

## 1. Xem mesh (4 công cụ)

| Công cụ | Hàm | Đo trên fixture |
|---|---|---|
| Liệt kê mesh trong scene | `listMeshes(scene)` | 2 mesh: `box` (8 đỉnh, 12 mặt, 8 UV, 0 material), `matBox` (8/12/8, 2 material `da, vai`); mesh lỗi ghi `error`, không throw |
| Chi tiết mesh đang chọn | `getMeshDetail(mesh)` | Hộp: 8 đỉnh/12 mặt/12 tam giác, 60.000 cm², 1.000.000 cm³, kín + watertight, 0 cạnh biên, 0 non-manifold, cạnh TB 1.138,071 mm |
| Ẩn/hiện từng mesh | `setMeshVisible / toggleMeshVisible / setAllMeshesVisible` | `set box false` → visible false (mesh còn lại vẫn true); toggle → true lại; `setAll false` → 2/2 mesh ẩn; không mutate scene gốc; tên không có → `found: false` |
| Đo bounding box | `measureBoundingBox(mesh)` | size [1,1,1] m, tâm [0,0,0], đường chéo 1,732051 m, thể tích bbox 1 m³ |

## 2. Dọn mesh (6 công cụ)

| Công cụ | Hàm | Đo trên fixture faulty (11 đỉnh, 13 mặt) |
|---|---|---|
| Xóa đỉnh trùng (nhập ngưỡng) | `mergeDuplicateVertices(mesh, thresholdM=1e-4)` | **11 → 9 đỉnh, xóa đúng 2 đỉnh [8, 9]**, mapping 8→0, 9→1; hộp sạch xóa 0; ngưỡng ≤ 0 throw |
| Xóa mặt 0 diện tích | `removeDegenerateFaces(mesh)` | **13 → 11 mặt, xóa đúng 2 mặt [11, 12]** (lý do: đỉnh lặp); hộp sạch xóa 0 |
| Xóa đỉnh mồ côi | `removeOrphanVertices(mesh)` | **11 → 10 đỉnh, xóa đúng đỉnh [10]**; hộp sạch xóa 0 |
| Sửa normal ngược | `recalculateNormals(mesh)` | **Lật đúng 1 mặt [4]** (mặt 4 về winding hướng ra ngoài, mặt khác không đổi); hộp sạch lật 0. Tâm tham chiếu = trung bình các đỉnh (bền hơn tâm bbox khi có đỉnh mồ côi lệch tâm) |
| Lấp lỗ | `fillHoles(mesh)` + `findBoundaryLoops(mesh)` | Faulty: **đúng 1 vòng kín 5 cạnh** (đường biên vòng qua đỉnh trùng 8/9 — chuỗi treo đã bị tỉa), fan thêm **3 mặt** (13 → 16). Hộp mất 1 mặt tam giác: 1 vòng 3 cạnh, lấp đúng 1 mặt (đúng 3 đỉnh mặt 11, đúng winding, watertight trở lại) |
| — | — | Mặt lấp được chỉnh hướng theo normal TB của các mặt kề vòng biên |

## 3. Tách/gộp mesh (5 công cụ)

| Công cụ | Hàm | Đo trên fixture |
|---|---|---|
| Tách theo vật liệu | `splitMeshByMaterial(mesh)` | `matBox` 1 → **2 mesh** (`da` 6 mặt/8 đỉnh, `vai` 6 mặt/8 đỉnh) |
| Tách theo vùng liên thông | `splitMeshByConnectedComponents(mesh)` | 2 hộp rời nhau gộp lại (16 đỉnh/24 mặt) → tách ra **2 mesh, mỗi mesh 12 mặt/8 đỉnh**; hộp liền 1 khối chỉ tách ra 1 mesh |
| Tách theo vùng chọn (hàm vùng) | `splitMeshByRegion(mesh, regionFn)` | Hàm vùng `x<0 ? left : right` trên hộp → **2 vùng, 6 + 6 mặt** |
| Tách mặt đã chọn | `splitSelectedFaces(mesh, [0,1])` | Mesh riêng **2 mặt**, còn lại **10 mặt**; chọn rỗng/không hợp lệ throw |
| Gộp nhiều mesh thành 1 | `mergeMeshes(meshes)` | 2 hộp → **1 mesh 16 đỉnh/24 mặt**, `sources` ghi đúng từng nguồn; gộp lại 2 nửa đã tách theo vật liệu → đúng 12 mặt |

## 4. Tối ưu mesh (5 công cụ)

| Công cụ | Hàm | Đo trên fixture |
|---|---|---|
| Giảm mặt (nhập tỉ lệ %) | `decimateMesh(mesh, keepRatio)` | Hộp 50%: **12 → 6 mặt, keptRatio 0,5, sai số hình dạng max 333,333 mm** (tâm mặt bị xóa cách bề mặt còn lại 1/3 m), TB > 0, mẫu = 8 đỉnh + 12 tâm mặt; giữ 100% → sai số 0; tỉ lệ ngoài (0,1] throw. `faceMaterials` giữ đồng bộ khi mesh toàn tam giác |
| Làm mượt/phẳng shading | `setShading(mesh, 'smooth'/'flat')` + `measureNormalAngle(mesh)` | Smooth hộp: góc TB đỉnh–mặt **51,968°** (tính tay: đường chéo chia mỗi mặt thành 2 tam giác — 2 đỉnh trên đường chéo cả 3 mặt (6 tam giác, góc 54,736°) + 6 đỉnh còn lại (4 tam giác, trọng số (2,1,1), góc TB 50,585°); (2×6×54,736 + 6×4×50,585)/36 = 51,968°). Flat = **0°**. Dihedral TB **60°** ((12 cạnh 90° + 6 đường chéo 0°)/18), max **90°**, 18 cặp |
| Tối ưu UV | `optimizeUVs(mesh)` + `countUVIslands(mesh)` | Mặt phẳng phủ kín [0,1]² → **dùng 100%**, không dùng 0%, **1 đảo**, bbox UV [1,1]; mesh không UV → `hasUVs: false` |
| Kiểm mesh manifold | `checkManifold(mesh)` | Hộp: manifold + watertight, 0 cạnh biên, 0 non-manifold, 18 cạnh. Thêm 1 mặt [0,1,4] → **2 cạnh non-manifold** ((0,1) và (0,4), đều dùng 3 lần — liệt kê đủ `a, b, count, faces`) |

## 5. Đo mesh (6 công cụ)

| Công cụ | Hàm | Đo trên fixture |
|---|---|---|
| Đo thể tích | `measureVolume(mesh)` | Hộp: **1.000.000 cm³** (1 m³, signed-tetra) |
| Đo diện tích bề mặt | `measureSurfaceArea(mesh)` | Hộp: **60.000 cm²** (6 m²) |
| Độ dày ước tính | `estimateThickness(mesh)` | Hộp: **333,333 mm** (2×V/A), cạnh bbox nhỏ nhất 1.000 mm để đối chiếu |
| Kiểm tra đối xứng | `checkSymmetry(mesh, {plane, toleranceM})` | Hộp đối xứng X tuyệt đối: **score 1, sai số TB 0 mm, max 0 mm**, 8/8 đỉnh khớp. Lệch 1 đỉnh 20 mm → **score 0,75** (phá cả 2 phía: đỉnh lệch gương sai + đỉnh đối gương về chỗ đỉnh đã lệch), sai số TB **5 mm** ((20+20)/8), max **20 mm** |
| Kiểm tra kín/không kín | `checkClosed(mesh)` | Hộp: kín + watertight, 0 lỗ, 0 mặt suy biến. Faulty: không kín, **1 lỗ, 9 cạnh biên** (5 cạnh vòng lỗ + 4 cạnh seam do đỉnh trùng/mặt suy biến), **2 mặt suy biến** |
| So sánh 2 mesh (Hausdorff) | `hausdorffDistance(meshA, meshB)` | Hộp vs chính nó: **0 mm**. Hộp dịch 10 mm theo X: **max 10 mm, TB 4 mm** (tính tay: 8 đỉnh có 4 đỉnh nằm trên mặt song song trục dịch (cách 0) + 4 đỉnh cách 10 mm; 12 tâm mặt có 8 tâm song song (cách 0) + 4 tâm vuông góc (cách 10 mm) → (4×10 + 4×10)/20 = 4 mm mỗi chiều), 40 mẫu |

## 6. Sửa UV (6 công cụ)

| Công cụ | Hàm | Đo trên fixture |
|---|---|---|
| Xem UV map | `getUVMap(mesh)` | Mặt phẳng: **4 UV, bbox [1,1], 1 đảo, dùng 100%**; mesh không UV → `hasUVs: false` |
| Lật UV (trục U/V) | `flipUV(mesh, 'u'/'v')` | [0,25, 0,5] lật U → **[0,75, 0,5]**; [0,0] lật V → **[0,1]**; không mutate input; trục lạ/không UV throw |
| Xoay UV | `rotateUV(mesh, angleDeg, center?)` | Xoay 90° quanh (0,5, 0,5): **[0,0] → [1,0]**, **[1,1] → [0,1]**, [0,25, 0,5] → [0,5, 0,25]; giá trị ~1e-17 do cos(90°) được snap về 0 |
| Scale UV | `scaleUV(mesh, su, sv?, center?)` | Scale 2×: [0,25, 0,5] → **[0,5, 1]**; `sv` mặc định = `su`; scale 0 throw |
| Kiểm UV chồng lấn | `checkUVOverlap(mesh)` | 2 tam giác UV giống hệt → **chồng 50%** (0,5/1,0 diện tích), **1 cặp** (mặt 0–1); 2 nửa mặt phẳng không chồng → 0% |
| Kiểm UV ngoài biên [0,1] | `checkUVOutOfBounds(mesh)` | 1 UV [1,5, −0,2] → **outCount 1, đúng index [3]**, trong biên **87,5%** (7/8), minU 0 / maxU 1,5 / minV −0,2 / maxV 1; hộp sạch 0 lỗi, 100% |

## 7. Material & texture trên mesh (5 công cụ)

| Công cụ | Hàm | Đo trên fixture `matBox` |
|---|---|---|
| Liệt kê material từng mesh | `listMaterials(mesh)` | **2 material**: `da` 6 mặt / 1 texture / **4.194.304 B** (1024²×4); `vai` 6 mặt / 2 texture / **1.572.864 B** (2×512²×3); hộp không material → danh sách rỗng |
| Đo dung lượng texture | `measureTextures(mesh)` + `textureBytes(tex)` | **3 texture, tổng 5.767.168 B = 5,5 MB** (`da_diff`, `vai_diff`, `vai_nrm`) |
| Đổi material | `assignMaterial(mesh, target, materialRef)` | Đổi hết sang `vai` → **6 mặt đổi**, tất cả `faceMaterials` = 1; đổi 1 mặt (mặt 0) → **1 mặt đổi**; đổi [6,7] → 2 mặt đổi; material không có / mặt ngoài phạm vi throw; không mutate input |
| Bật/tắt texture | `toggleTexture(mesh, materialRef, textureName, enabled)` | Tắt `da_diff` → **enabled false, found true**; bật lại → true; texture không có → `found: false` |
| Đổi tên material | `setMaterialName(mesh, materialRef, newName)` | `vai` → `vai2` (ghi trước/sau); tên trùng / tên rỗng throw |

## 8. Dọn hết mesh 1 lần (3 công cụ)

| Công cụ | Hàm | Đo trên fixture |
|---|---|---|
| Dọn hết 1 lần | `cleanAllMesh(mesh, {thresholdM, onProgress})` | Faulty: **5 bước, tiến trình 20/40/60/80/100** (callback nhận đúng dãy), **11 đỉnh/13 mặt → 8 đỉnh/12 mặt, watertight = true**. Bảng trước/sau từng bước: gộp đỉnh **xóa 2** (11→9), xóa mặt lỗi **xóa 2** (13→11), xóa đỉnh mồ côi **xóa 1** (9→8), sửa normal **lật 1**, lấp lỗ **lấp 1** (11→12 mặt). Hộp sạch: 5 bước xóa 0, vẫn 8 đỉnh/12 mặt |
| Xuất báo cáo mesh | `exportMeshReport(meshOrScene, {format: 'text'/'json'})` | Text có tiêu đề + tên mesh + `dinh 8, mat 12` + `1000000 cm3` + `60000 cm2` + `Watertight: co`. JSON: `meshCount 2, totalVertices 16, totalFaces 24`, mesh 0 `volumeCm3 1000000`, mesh 1 có 3 texture; JSON là **deep copy** (sửa bản trả về không đổi kết quả lần sau); format lạ throw |
| Chạy hết các nhóm | `runAllMeshTools(mesh)` | Trên `matBox`: **đủ 8 nhóm, 35 công cụ, 35 pass** (view 4, clean 5, splitMerge 4, optimize 5, measure 6, uv 6, material 3, cleanAll 2); `cleanAll` kèm trong kết quả đúng 8 đỉnh/12 mặt + watertight; có `report` text + `summaryTable` từng nhóm |

## Cấu trúc cửa sổ (để integrator nối UI)

`MESH_TOOLS_WINDOW` export từ module (id `mesh-tools`, tiêu đề
`Mesh Tools / Cong cu Mesh`, 8 nhóm, **37 công cụ** — `runAllMeshTools` chạy
35 công cụ; 2 công cụ chỉ có trong cửa sổ, không chạy trong `runAll`:
`splitMeshByRegion` (cần hàm vùng do UI cung cấp) và `assignMaterial`
(cần lựa chọn material của người dùng)):

1. **Xem mesh** (4): liệt kê mesh / chi tiết mesh / ẩn-hiện từng mesh /
   đo bounding box.
2. **Dọn mesh** (5): xóa đỉnh trùng (nhập ngưỡng) / xóa mặt 0 diện tích /
   xóa đỉnh mồ côi / sửa normal ngược / lấp lỗ.
3. **Tách/gộp mesh** (5): tách theo vật liệu / theo vùng liên thông / theo
   vùng chọn (hàm vùng) / tách mặt đã chọn / gộp nhiều mesh thành 1.
4. **Tối ưu mesh** (4): giảm mặt (nhập tỉ lệ %) / shading smooth-flat /
   tối ưu UV / kiểm manifold.
5. **Đo mesh** (6): thể tích cm³ / diện tích cm² / độ dày ước tính /
   đối xứng / kín-không kín / so sánh 2 mesh (Hausdorff mm).
6. **Sửa UV** (6): xem UV map / lật UV (U/V) / xoay UV / scale UV /
   kiểm UV chồng lấn (%) / kiểm UV ngoài biên [0,1].
7. **Material & texture** (4): liệt kê material / đổi material / bật-tắt
   texture / đo dung lượng texture.
8. **Dọn hết mesh 1 lần** (3): `cleanAllMesh` (tiến trình % + bảng
   trước/sau) / `exportMeshReport` (text/JSON) / `runAllMeshTools`.

Mỗi công cụ trong `MESH_TOOLS_WINDOW.groups[].tools[]` có `id`, `fn` (tên hàm
trong module), `label` (tiếng Việt) và `measures` (danh sách số đo UI hiển
thị).

## Nối UI (cho integrator — không làm trong vòng này)

- Thêm tab/panel "Mesh Tools" vào `Rigapro.html` (tab RIGA 2.3) theo
  `MESH_TOOLS_WINDOW`: 8 nhóm xếp dọc, mỗi nhóm là 1 section gấp/mở được;
  mỗi công cụ là 1 hàng (nút chạy + ô nhập tham số + vùng hiển thị số đo
  trước/sau).
- Nguồn mesh: mesh đang chọn trong scene (định dạng thuần như mục "Quy ước
  dữ liệu" — integrator chuyển từ mesh three/GLTF sang dạng thuần trước khi
  gọi hàm, và chuyển ngược lại sau khi nhận `mesh` mới).
- `cleanAllMesh`: nối `onProgress` vào thanh tiến trình (% + tên bước);
  hiển thị `steps[]` thành bảng trước/sau.
- `exportMeshReport`: nút tải text (.txt) / JSON (.json).
- `runAllMeshTools`: nút "Chạy hết" — hiển thị `summaryTable` (8 nhóm ×
  pass/fail) + `report`.

## Giới hạn còn lại (nói trước, không giấu)

- **Decimate** chỉ xóa mặt có diện tích nhỏ nhất trước (không collapse cạnh
  / không quadric) — mesh dày đặc thì sai số nhỏ, mesh thưa thì sai số lớn
  (hộp 50% sai số max 333,333 mm là đúng bản chất, không phải bug). Sai số
  đo bằng khoảng cách đỉnh + tâm mặt gốc tới bề mặt sau giảm (vertex-only
  Hausdorff sẽ báo 0 khi chỉ mất mặt mà đỉnh vẫn nằm trên mặt còn lại — vì
  vậy module đo cả tâm mặt).
- **Fill holes** lấp bằng fan từ đỉnh đầu vòng (lỗ phẳng); lỗ cong / lỗ có
  đỉnh trong thì chỉ lấp gần đúng, không bảo đảm bề mặt phẳng. Chỉ vòng
  **kín** mới được tính là lỗ — chuỗi biên treo (do đỉnh trùng / mặt suy
  biến) được tỉa trước khi tìm vòng.
- **Độ dày ước tính = 2×V/A** (công thức tấm phẳng) + cạnh bbox nhỏ nhất để
  đối chiếu — không phải độ dày thật từng điểm (cần raycast 2 phía).
- **UV chồng lấn** đo theo diện tích tam giác UV (cặp tam giác giao nhau);
  2 mặt dùng chung đỉnh UV thì tính riêng từng mặt.
- **RecalculateNormals** dùng trung bình các đỉnh làm tâm tham chiếu — đúng
  cho mesh kín/gần kín; mesh mở (vd tấm phẳng) thì "hướng ra ngoài" không
  có nghĩa rõ ràng, kết quả chỉ là quy ước.
- **Decimate trên mesh n-gon** sẽ triangulate trước và **bỏ `faceMaterials`**
  (ánh xạ mặt bị lệch sau triangulate); mesh toàn tam giác thì giữ nguyên
  `faceMaterials` đồng bộ.
- Không đọc/ghi file GLB/FBX, không three, không DOM trong module — integrator
  lo phần chuyển đổi mesh và render.
- Chưa kiểm trên trình duyệt thật / điện thoại thật (chỉ Node trên VM);
  O(n²) ở `checkSymmetry`, `hausdorffDistance`, `checkUVOverlap` — mesh
  > ~2.000 đỉnh sẽ chậm, nên chạy trên mesh đã decimate hoặc lấy mẫu trước.
