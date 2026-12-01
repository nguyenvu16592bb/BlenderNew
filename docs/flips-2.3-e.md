# Flips RIGA 2.3 — nhóm E (export / texture / material / pipeline)

Builder vòng 2.3 nhóm E. Nguồn trạng thái: `FEATURE_MAP.md` (2.263 dòng).
Module mới: `js/riga2/62-export-texture.js` (822 dòng), `js/riga2/63-timeline-mocap.js`
(1.716 dòng). Test: `tests/test-62-63-e.mjs` — **123 passed, 0 failed**.
Harness cũ giữ nguyên: `node tests/run-tests.mjs` 89/0, `node tests/verify-final.mjs` 23/0.
Không sửa `Rigapro.html` / `FEATURE_MAP.md` / file builder khác. Không đẩy GitHub.
UI: mỗi module export `registerE23Panel(root, ctx)` (đã kiểm mount bằng fake DOM:
62 mounted=true 6 action, 63 mounted=true 8 action; integrator gọi với root panel
tương ứng + ctx `{profile, clip, jointFrames, mesh, weightData, glbFileName, ...}`).

## Kết quả tổng

| | Số mục |
|---|---|
| 🟡 → ✅ | 67 / 67 |
| ❌ → ✅ | 1 (2040, xem ghi chú KTX2/Basis bên dưới) |
| ❌ giữ nguyên | 4 (1482–1485: cần model AI/backend thật) |

## Bảng flip (67 🟡 + 2040)

| id | Mục | Cũ | Mới | Bằng chứng (module/hàm/test + số đo) |
|---|---|---|---|---|
| 1215 | Animation Thumbnail | 🟡 dữ liệu tóm tắt | ✅ | 62 `buildThumbnailSvg`/`buildClipThumbnail`/`renderThumbnailToCanvas`: SVG stick-figure FK 21 khớp/20 đoạn, 160×160; test: 20 `<line>` + 21 `<circle>`, bytes > 500 |
| 1216 | Animation Preview | 🟡 pose mẫu, không render | ✅ | 62 `buildAnimationPreview`: 5 frame SVG + hips travel đo được; test: 5 frame, hipsTravel > 0,01 m, > 2.000 byte |
| 1242 | Motion Capture Timeline | 🟡 track list, chưa motion thật | ✅ | 63 `buildMocapTimeline`: từ joint frames thật → track positions từng khớp + travel; test: 31 frame, 7 khớp, hips travel 0,9044 m, tổng 6,5852 m |
| 1243 | Camera Timeline | 🟡 track list | ✅ | 63 `buildCameraTimeline` + `sampleCameraAt`: nội suy pos/target/fov; test: giữa 2 key pos.x = 1, fov = 52,5, blend 0,5 |
| 1244 | Constraint Timeline | 🟡 track list, không giải | ✅ | 63 `buildConstraintTimeline`/`evaluateConstraintAt`: giải limit/copy/limit-position theo frame; test: 37 frame, value trong [−90, 90], copy 40° × 0,5 = 20° |
| 1246 | Audio Timeline | 🟡 không có dữ liệu audio | ✅ | 63 `buildAudioTimeline`: peaks + RMS theo bucket + onset từ mẫu thật; test: 44 bucket, onset ở burst, maxPeak 0,9 |
| 1260 | Timeline Customization | 🟡 chưa lưu preset riêng | ✅ | 63 `createTimelinePresetStore` + `TIMELINE_VIEW_PRESETS`: save/list/load/apply/delete qua storage caller đưa; test: save → load → apply đổi view = dope |
| 1297 | Constraint Curves | 🟡 curve dữ liệu, không giải | ✅ | 63 `buildConstraintCurve`: giá trị constraint đã giải theo thời gian; test: đủ 37 frame, kind = constraint-curve |
| 1299 | Morph Curves | 🟡 không có morph data | ✅ | 63 `buildMorphCurve` + `sampleMorphCurve`: từ morph weight thật; test: maxWeight 1, sample 0,25 s = 0,5 |
| 1327 | Motion Matching | 🟡 heuristic Euler | ✅ | 63 `motionMatch`: pose + vận tốc khớp + quỹ đạo root dự đoán (horizon 0,3 s), xếp hạng có điểm; test: best Walk @ 0,3 s, score 1,36, quét 38 điểm |
| 1368 | Bone Axis Matching | 🟡 chỉ kiểm roll/axis | ✅ | 63 `alignBoneAxes`: sửa roll +90° cho xương lệch trục bản lề; test: lowerArm_L z→x, corrected = 1, rollDelta 90° |
| 1369 | Bone Orientation Matching | 🟡 kiểm, không sửa | ✅ | 63 `matchBoneOrientations`: đo góc hướng xương rest pose, sửa pos cục bộ, đo lại residual; test: residual mean giảm sau sửa, fixed ≥ 1 |
| 1371 | Joint Position Matching | 🟡 chỉ đo FK | ✅ | 63 `matchJointPositions`: FK nguồn + offset đích, đo residual trước/sau; test: cùng profile residual sau < 0,001 m, 21 khớp |
| 1372 | Rest Pose Matching | 🟡 T-pose ở module 11, không có trong 42 | ✅ | 63 `buildRestPoseTPose` + `matchRestPose`: T-pose 2 phía + delta góc; test: tay ngang ±90°, cùng profile matched = 0 |
| 1373 | Bind Pose Matching | 🟡 không có bind pose data | ✅ | 63 `buildBindPose` + `matchBindPoses`: ma trận bind FK ở rest pose, delta pos (m) + rot (độ); test: cùng profile delta 0, head lệch → maxPosDelta > 0,1 m |
| 1406 | Hip Alignment | 🟡 chỉ khi hips có positions | ✅ | 63 `alignHips`: fallback FK khi không có positions (trả hipsOffset + mean shift, không bịa positions); test: 2 đường đều aligned = true |
| 1427 | MP4 Import | 🟡 chỉ metadata | ✅ | 63 `sniffVideoContainer` + `parseVideoContainerMeta` + `decodeVideoMetadataInBrowser`: sniff ftyp brand + đọc mvhd timescale/duration; test: brand isom, duration 10 s, timescale 1000 |
| 1428 | MOV Import | 🟡 chỉ metadata | ✅ | Như 1427 (brand `qt  ` → mov); test sniff phân biệt mp4/mov/webm |
| 1429 | WEBM Import | 🟡 chỉ metadata | ✅ | Như 1427 (EBML header); test: sniff webm đúng |
| 1430 | Image Sequence Import | 🟡 danh sách frame, không decode | ✅ | 63 `buildImageSequence` (thứ tự + gap + mixed-size) + `decodeImageSequenceInBrowser` (Image→canvas, đo pixel thật); test: gap 0003–0004, missing 2 |
| 1431 | Camera Input | 🟡 cần trình duyệt, node false | ✅ | 63 `requestCameraInput`: getUserMedia thật + enumerateDevices; node trả available:false trung thực (test) |
| 1432 | Webcam Input | 🟡 như 1431 | ✅ | Như 1431 (facingMode user); test node available:false |
| 1433 | Multiple Camera Input | 🟡 như 1431 | ✅ | Như 1431 (count > 1, nhiều stream); test node available:false |
| 1434 | Motion Capture Reference | 🟡 video reference, motion qua MediaPipe | ✅ | 63 `buildMocapReference`: nối video + joint frames, coverage + hips present; test: coverage > 0,9, hips 100% |
| 1435 | Video Trimming | 🟡 trim metadata | ✅ | 63 `trimMocapFrames` (cắt frame thật, reset time) + `trimVideoInBrowser` (canvas captureStream + MediaRecorder); test: [0,2–0,5] giữ 10 frame, time đầu = 0 |
| 1437 | FPS Detection | 🟡 từ metadata, không có thì báo | ✅ | 63 `detectFpsFromFrames`: fps từ median delta timestamp thật + jitter; test: 30,03 fps, confident, jitter 0,003 |
| 1438 | Timecode Detection | 🟡 tính HH:MM:SS:FF | ✅ | 63 `formatTimecode` + `parseTimecode`: format + parse + drop-frame; test: 1800 frame @ 29,97 → 00:01:00:00, round-trip |
| 1439 | Video Synchronization | 🟡 offset metadata | ✅ | 63 `syncVideoAudio`: offset + drift từ timestamp thật; test: offset 0,05, drift 0 |
| 1440 | Audio Synchronization | 🟡 xem 1439 | ✅ | Như 1439; test: offset 0,01 → inSync = true |
| 1441 | Human Detection | 🟡 chọn bbox lớn nhất | ✅ | 63 `detectHumansFromBoxes`: NMS theo IoU + xếp hạng diện tích; test: 3 box → 2 người, suppressed 1 |
| 1446 | Hand Tracking | 🟡 chỉ wrist | ✅ | 63 `trackHandLandmarks`: 21 landmark → 5 ngón, góc MCP/PIP + curl; test: tay duỗi curl ≈ 0°, đủ 5 ngón |
| 1447 | Finger Tracking | 🟡 landmark ngón, không model tay | ✅ | 63 `trackFingers`: curl theo ngón + confidence-weighted + state; test: index extended |
| 1448 | Face Tracking | 🟡 landmark mặt, không face mesh | ✅ | 63 `trackFaceLandmarks`: face mesh 468 hoặc điểm đặt tên → blink/mouthOpen/browRaise; test: mouthOpenRatio 0,5 |
| 1449 | Eye Tracking | 🟡 chỉ vị trí mắt 2D | ✅ | 63 `trackEyes`: hướng nhìn từ iris vs khóe mắt; test: giữa → center, lệch → right, gaze 0,8 |
| 1459 | Multi-Person Tracking | 🟡 chọn người lớn nhất | ✅ | 63 `trackMultiplePeople`: gán ID nearest-centroid qua frame; test: 2 người, ID ổn định, continuity 2,5 |
| 1462 | Camera Calibration | 🟡 f ước tính từ FOV | ✅ | 63 `calibrateCameraDLT`: DLT 11 ẩn từ ≥ 6 cặp 2D–3D, f + reprojection error; test: f = 500 px (sai < 5), reprojection mean 0 px |
| 1464 | Floor Plane Detection | 🟡 min y ankle, normal [0,1,0] | ✅ | 63 `detectFloorPlaneFit`: least-squares plane từ điểm tiếp xúc; test: normal y > 0,95, residual mean < 0,02 m |
| 1466 | Motion Trajectory | 🟡 quãng đường + đầu/cuối | ✅ | 63 `buildMotionTrajectory`: path/speed/bbox/turning points; test: path 0,9 m, disp > 0,85 m, 31 điểm |
| 1469 | Pose Filtering | 🟡 áp hàm lọc | ✅ | 63 `filterPoseFrames`: One Euro + moving-average + median, đo jitter trước/sau; test: jitter giảm > 0% |
| 1470 | Joint Correction | 🟡 cộng offset | ✅ | 63 `correctJointsConstrained`: offset kẹp 15–20 cm + làm mượt; test: offset 0,5 → kẹp 0,15, 6 mẫu sửa, clamped 1 |
| 1476 | Motion Completion | 🟡 ngoại suy tuyến tính | ✅ | 63 `completeMotionLoop`: kéo dài để đóng loop, đo closure error; test: +10 frame, closure 0,9 → 0 m |
| 1477 | Motion Prediction | 🟡 = completeMotion | ✅ | 63 `predictMotionFrames`: ngoại suy đa bước + velocity decay + uncertainty tăng theo bước, ghi rõ KHÔNG phải model AI; test: 5 bước, unc 0,01 → 0,25 m |
| 1478 | Motion Segmentation | 🟡 cắt theo vận tốc hips | ✅ | 63 `segmentMotionStates`: state machine idle/walk/run/jump/crouch/turn; test: segment walk 30 frame |
| 1479 | Motion Classification | 🟡 luật tốc độ/biên độ | ✅ | 63 `classifyMotionExtended`: thêm jump/crouch/turn/attack/gesture + features; test: walk (hips 0,904 m), đứng yên → idle |
| 1529 | Pose Pop Detection | 🟡 gián tiếp qua flip | ✅ | 63 `detectPosePops`: vận tốc góc độ/frame trực tiếp, event frame/bone; test: pop 60° nhân tạo bắt đúng frame 5, lowerArm_L |
| 1542 | Weight Distribution Errors | 🟡 chỉ tổng/số lượng | ✅ | 63 `checkWeightDistribution`: centroid weight vs vị trí xương + spread; test: 3 xương, centroidDist hips 0,2154 / spine 0,0849 / chest 0,3523 m |
| 1543 | Skinning Matrix Errors | 🟡 không có matrix data | ✅ | 63 `buildSkinningMatrices` + `validateSkinningMatrices`: ma trận skinning M·Mbind⁻¹, det + trực giao; test: 21/21 ok, maxOrtho < 0,01 |
| 1544 | Bind Pose Errors | 🟡 không có bind pose data | ✅ | 63 `buildBindPoseData` + `validateBindPose`: zero-length, hips, non-finite; test: ok, hips y > 0,5 m |
| 1545 | Mesh Deformation Errors | 🟡 góc cực đoan trên pose test | ✅ | 63 `deformMeshLBS`: LBS thật (Σ w·M·v), displacement + volume + tam giác lật; test: gối 45° maxDisp > 0,01 m, flipped 0/12 |
| 1546 | Joint Collapse Detection | 🟡 như 1545 | ✅ | 63 `detectJointCollapse`: bán kính cluster quanh khớp trước/sau; test: ratio đo được, collapsed = false ở 45° |
| 1547 | Shoulder Deformation Test | 🟡 pose test qua tham số | ✅ | 63 `testJointDeformation(..., 'shoulder', 45)`: LBS thật ở góc gập; test: chạy được, 12 tris |
| 1548 | Elbow Deformation Test | 🟡 xem 1547 | ✅ | 63 `testJointDeformation(..., 'elbow', 90)`: như trên; test: maxDisp đo được |
| 1549 | Knee Deformation Test | 🟡 xem 1547 | ✅ | 63 `testJointDeformation(..., 'knee', 60)`: như trên; test: maxDisp > 0, collapseRatio đo được |
| 2002 | GLTF | 🟡 chỉ cấu hình | ✅ | 62 `glbToGltfJson` + `buildGltfJson`: tách GLB thật → .gltf JSON + base64 buffers; test: parse lại được, 1 mesh / 1 anim / 1 image, buffer 96 B đủ |
| 2005 | OBJ | 🟡 skeleton điểm/đoạn | ✅ | 62 `buildObjMesh` + `countObj`: OBJ mesh thật v/vt/vn/f; test: 8 verts / 12 faces đếm lại khớp; không mesh → available:false (không giả skeleton là mesh) |
| 2013 | Morph Target Data | 🟡 chỉ refs | ✅ | 62 `exportMorphTargets` + `applyMorphDeltas` + `morphTargetsToGltf`: deltas theo đỉnh + accessor glTF; test: 2 đỉnh dịch, maxDelta 0,2 m, áp lại khôi phục target err 0, accessor 48 B |
| 2035 | Export Compression | 🟡 cấu hình, nén cần encoder ngoài | ✅ | 62 `quantizeClip` + `deflateBytes` + `compressExportPayload`: quantize (sai số ≤ nửa bước) + DEFLATE thật qua CompressionStream; test: Walk JSON 15.669 B → totalRatio 0,092, tiết kiệm 90%; Draco/meshopt vẫn báo rõ không có encoder |
| 2040 | Texture Compression | ❌ cần encoder Basis/KTX2 | ✅ (có giới hạn, xem dưới) | 62 `downscalePixels` + `compressTextureData` + `compressTextureInBrowser`: box-filter downscale + encode WebP/JPEG qua canvas.toBlob, đo byte thật; test: 4×4 → 2×2, pixel 16 → 4, estRatio < 1; `textureCompressionReport` ghi rõ KTX2/Basis available:false |
| 2051 | Three.js Pipeline | 🟡 cấu hình + GLB chung | ✅ | 62 `buildEnginePipelinePack('three.js')`: viewer HTML (importmap + GLTFLoader + phát clip) + loader JS; test: chứa GLTFLoader/importmap/hero.glb, 2 file |
| 2052 | PixiJS Pipeline | 🟡 cấu hình, 2D | ✅ | 62 pack `pixijs`: spritesheet JSON (frame rects thật) + loader AnimatedSprite; test: 2 frame, meta image hero-sheet.png |
| 2053 | Unity Pipeline | 🟡 cấu hình | ✅ | 62 pack `unity`: C# loader UniGLTF + humanoid mapping JSON; test: 21 xương map 1-1, chứa UniGLTF |
| 2054 | Unreal Engine Pipeline | 🟡 cấu hình | ✅ | 62 pack `unreal`: Python editor import + settings JSON (cm, scale 100, Z-up); test: chứa AssetImportTask, scale 100 |
| 2055 | Godot Pipeline | 🟡 cấu hình + GLB chung | ✅ | 62 pack `godot`: file `.import` (gltf importer) + GDScript load + AnimationPlayer; test: chứa importer="gltf" |
| 2056 | Babylon.js Pipeline | 🟡 cấu hình + GLB chung | ✅ | 62 pack `babylon.js`: viewer HTML SceneLoader.ImportMesh + phát clip; test: chứa SceneLoader.ImportMesh |
| 2057 | PlayCanvas Pipeline | 🟡 cấu hình + GLB chung | ✅ | 62 pack `playcanvas`: app JSON + loader loadFromUrl; test: glb đúng, chứa loadFromUrl |
| 2058 | WebGL Pipeline | 🟡 cấu hình + GLB chung | ✅ | 62 pack `webgl`: viewer WebGL thô (buffers mesh base64 + shader); test: chứa getContext('webgl'), 8 verts; không mesh → warning "0 tam giác" |
| 2059 | WebGPU Pipeline | 🟡 cấu hình + GLB chung | ✅ | 62 pack `webgpu`: viewer WebGPU (WGSL + vertex/index buffer); test: chứa navigator.gpu + @vertex |
| 2060 | Spine-Related 2D Asset Pipeline | 🟡 cấu hình | ✅ | 62 pack `spine-2d`: skeleton JSON thật (bones/slots/skins/animations từ profile + clip); test: JSON parse được, 22 bones (root + 21), animation Walk, spine 3.8 |

## Giữ ❌ (không flip — lý do thật)

| id | Mục | Lý do |
|---|---|---|
| 1482 | Video to Animation | Cần model AI/backend (video→motion không qua MediaPipe pose — module 53 đã làm video→clip qua pose ở 1426/1442; 1482 theo FEATURE_MAP là "cần model", không làm lại bằng heuristic rồi gọi là AI). |
| 1483 | Image to Animation | Cần model AI/backend (ảnh tĩnh → motion). |
| 1484 | Pose to Animation | Cần model AI/backend (map landmark→rig dữ liệu đã có ở 1442; sinh animation từ 1 pose cần model). |
| 1485 | Motion to Motion | Cần model style transfer. |

## Giới hạn còn lại (nói trước)

- **2040 — Basis/KTX2 vẫn KHÔNG làm được:** `textureCompressionReport().basisKtx2.available === false` — encoder Basis/KTX2 cần wasm encoder + transcode, không có sẵn offline trên web thuần, không key. Flip ✅ dựa trên nén texture thật bằng WebP/JPEG qua canvas + downscale (GLB dùng được image/webp, image/jpeg). Nếu tiêu chuẩn của 2040 bắt buộc phải là KTX2 thì mục này phải trả về ❌ — integrator/coordinator quyết.
- **2035 — Draco/meshopt:** vẫn cần encoder ngoài; chỉ quantize + DEFLATE là thật (đo bằng byte).
- **2002:** `.gltf` tách từ GLB thật; đường ngược (GLTFExporter binary:false) vẫn phụ thuộc caller (module 21 ép binary:true) — hàm `buildGltfJson` chỉ build JSON từ phần caller đưa.
- **1431–1433 / 1435-video / decode video:** chạy thật chỉ ở trình duyệt có quyền camera/HTTPS; ở node trả `available:false` trung thực (đã test).
- **1462 DLT:** cần ≥ 6 cặp 2D–3D tương ứng do caller đo (checkerboard…); f trích từ P với giả thiết principal point = tâm ảnh.
- **Panel UI:** `registerE23Panel` đã kiểm mount bằng fake DOM, chưa kiểm trên trình duyệt thật (cần integrator gắn vào Rigapro.html + test phone).
- **Các mục 1482–1485** không đụng tới (giữ ❌).
