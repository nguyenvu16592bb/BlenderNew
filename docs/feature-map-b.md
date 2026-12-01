# Feature map — Nhóm B: Weight Paint + Skinning + Deformation (RIGA 2.1)

Đối chiếu từng mục 506–745 với code thật trong `js/riga2/28-weight-paint.js`
(module 28, thuần) và `js/riga2/29-skinning-dqs.js` (module 29, thuần).
Trạng thái: ✅ = đã implement bằng hàm thật, chạy được trên dữ liệu thuần
(test nhóm B `tests/test-28-29-b.mjs` 42/0); 🟡 = có một phần (tham số có
trong settings nhưng hành vi đầy đủ nằm ở tầng stroke/panel hoặc phần cứng);
❌ = chưa có. Ghi chú nói rõ giới hạn thật, không bịa.

Quy ước chung: mọi hàm làm việc trên dữ liệu mesh thuần
`{positions, indices?, normals?, bonePositions, boneSegments?, weights, locked?}`,
trả dữ liệu mới, không mutate input. Muốn thấy trên mesh thật phải import GLB
có SkinnedMesh (hoặc mesh thường rồi gán weight bằng auto weight) — demo rig
rigid-segment (module 24) không có vertex để paint.

## 506–520 — Weight modes & views

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 506 | Weight Paint Mode | ✅ | 28 `paintWeights`, `describeWeightMode('WeightPaint')` | Brush chính, 20 mode. |
| 507 | Vertex Group Mode | ✅ | 29 `mapVertexGroups`; 28 weights theo từng xương | Nhóm vertex = tập vertex có weight cho 1 xương. |
| 508 | Bone Weight Mode | ✅ | 28 `weightInfluenceView(data, bone)` | Hiển thị/sửa weight của 1 xương đang chọn. |
| 509 | Auto Weight Mode | ✅ | 28 `automaticWeightGeneration` | Distance + envelope falloff. |
| 510 | Manual Weight Mode | ✅ | 28 `setWeight/addWeight/scaleWeight` | Nhập số tay từng vertex/nhóm vertex. |
| 511 | Interactive Weight Mode | ✅ | 28 `paintWeights` (`autoNormalize`, `symmetry` tức thì) | Mỗi lần gọi paint là normalize + mirror ngay. |
| 512 | Multi-Bone Weight Mode | ✅ | 28 `paintWeights` mode `multi-paint`, `paintMulti` | `opts.bones=[{bone, strength}]`. |
| 513 | Selected Bone Weight Mode | ✅ | 28 `paintWeights` với 1 `bone` + `restrictSelected` | Chỉ xương đang chọn được paint. |
| 514 | Symmetry Weight Mode | ✅ | 28 `paintWeights` (`symmetry: 'x'/'y'/'z'`), `mirrorWeights` | Mirror theo tên `_L`/`_R` + vị trí. |
| 515 | Advanced Weight Mode | ✅ | 28 `WEIGHT_PRESETS`, `JOINT_SOLVERS`; 29 DQS | Preset + joint solver + preview DQS. |
| 516 | Weight Preview | ✅ | 28 `weightPreview` | Trả `[{vertexIndex, position, weight, dominantBone}]`, không vẽ DOM. |
| 517 | Weight Heatmap | ✅ | 28 `influenceHeatmap`, `weightHeatmapView` | Trả `{vertexIndex, heat 0..1, dominantBone}`. |
| 518 | Weight Influence View | ✅ | 28 `weightInfluenceView` | Weight từng vertex cho 1 xương. |
| 519 | Weight Distribution View | ✅ | 28 `weightDistributionView` | Histogram 6 bucket theo max weight. |
| 520 | Weight Error View | ✅ | 28 `weightErrorView` (= `errorHighlight`) | Danh sách vertex lỗi + loại lỗi. |

## 521–540 — Brushes

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 521 | Draw Brush | ✅ | 28 `paintDraw` / mode `draw` | Blend về `target` (mặc định 1). |
| 522 | Add Brush | ✅ | 28 `paintAdd` / mode `add` | Cộng `strength*falloff`. |
| 523 | Subtract Brush | ✅ | 28 `paintSubtract` / mode `subtract` | Trừ `strength*falloff`. |
| 524 | Smooth Brush | ✅ | 28 `paintSmooth` / mode `smooth` | Trung bình weight với vertex kề (1-ring). |
| 525 | Blur Brush | ✅ | 28 `paintBlur` / mode `blur` | Smooth 2-ring (rộng hơn smooth). |
| 526 | Average Brush | ✅ | 28 `paintAverage` / mode `average` | Trung bình kề có tính chính nó. |
| 527 | Gradient Brush | ✅ | 28 `paintGradient` / mode `gradient` | Weight dọc `direction`, xoay bởi `angle`. |
| 528 | Replace Brush | ✅ | 28 `paintReplace` / mode `replace` | Gán `value` trong vùng brush. |
| 529 | Multiply Brush | ✅ | 28 `paintMultiply` / mode `multiply` | Nhân với `factor` (mặc định 0.5). |
| 530 | Normalize Brush | ✅ | 28 `paintNormalizeBrush` / mode `normalize` | Normalize các vertex trong bán kính. |
| 531 | Erase Brush | ✅ | 28 `paintErase` / mode `erase` | Kéo weight về 0. |
| 532 | Clean Brush | ✅ | 28 `paintClean` / mode `clean` | Xóa weight < `threshold` trong vùng brush. |
| 533 | Fill Weight Brush | ✅ | 28 `paintFill` / mode `fill` | Gán `value` (mặc định 1) trong vùng brush. |
| 534 | Mask Brush | ✅ | 28 `paintMask` / mode `mask` | Tự giới hạn theo `selectedVertices`. |
| 535 | Local Weight Brush | ✅ | 28 `paintLocal` / mode `local` | Chỉ trong bán kính brush. |
| 536 | Global Weight Brush | ✅ | 28 `paintGlobal` / mode `global` | Áp cho mọi vertex, không cần `center`. |
| 537 | Vertex Weight Brush | ✅ | 28 `paintVertex` / mode `vertex` | Chỉ vertex gần `center` nhất. |
| 538 | Surface Weight Brush | ✅ | 28 `paintSurface` / mode `surface` | Trong bán kính + tôn trọng `frontFaceOnly`. |
| 539 | Bone Influence Brush | ✅ | 28 `paintBoneInfluence` / mode `bone-influence` | Mạnh theo độ gần đoạn xương (`envelopeRadius`). |
| 540 | Multi-Paint Brush | ✅ | 28 `paintMulti` / mode `multi-paint` | Nhiều xương cùng lúc, mỗi xương 1 strength. |

## 541–560 — Brush settings

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 541 | Brush Radius | ✅ | 28 `defaultBrushSettings().radius`, `paintWeights` | Mét, mặc định 0.1. |
| 542 | Brush Strength | ✅ | 28 `defaultBrushSettings().strength` | Nhân với falloff, mặc định 0.5. |
| 543 | Brush Opacity | ✅ | 28 `defaultBrushSettings().opacity` | Nhân vào strength hiệu dụng. |
| 544 | Brush Falloff | ✅ | 28 `falloffValue` | `smooth`/`linear`/`constant`/`gaussian`. |
| 545 | Brush Pressure | ✅ | 28 `defaultBrushSettings().pressure` (0–1) | Nhân vào strength hiệu dụng. |
| 546 | Brush Hardness | ✅ | 28 `falloffValue(kind, t, hardness)` | Số mũ của falloff, 0.05–2. |
| 547 | Brush Spacing | 🟡 | 28 `defaultBrushSettings().spacing` | Tham số có trong settings; spacing là khoảng cách giữa các dab dọc một stroke — chỉ có nghĩa khi panel gọi `paintWeights` lặp lại dọc đường kéo, 1 lần gọi hàm là 1 dab duy nhất. |
| 548 | Brush Flow | ✅ | 28 `defaultBrushSettings().flow` | Nhân vào strength hiệu dụng. |
| 549 | Brush Accumulation | 🟡 | 28 `defaultBrushSettings().accumulation` | Cờ có trong settings; tích lũy chỉ có nghĩa qua nhiều lần gọi `paintWeights` liên tiếp trong một stroke (panel), 1 lần gọi hàm không đổi toán. |
| 550 | Brush Stabilization | 🟡 | 28 `defaultBrushSettings().stabilization` | Tham số có trong settings; làm mượt đường stroke là việc của panel (lọc vị trí `center` qua nhiều điểm), hàm paint 1 dab không dùng. |
| 551 | Brush Smoothing | 🟡 | 28 `defaultBrushSettings().smoothing` | Tham số có trong settings; smoothing đường stroke thuộc panel; làm mượt weight đã có brush Smooth riêng (524). |
| 552 | Brush Direction | ✅ | 28 `defaultBrushSettings().direction` | Hướng gradient (mặc định `[0,1,0]`). |
| 553 | Brush Angle | ✅ | 28 `paintWeights` (`angle`, xoay hướng gradient quanh Z) | Chỉ ảnh hưởng mode gradient. |
| 554 | Brush Size Dynamics | ✅ | 28 `paintWeights` (`sizeDynamics` đổi radius theo pressure) | `pressure=1` giữ nguyên radius. |
| 555 | Tablet Pressure Support | 🟡 | 28 `pressure` 0–1 trong `defaultBrushSettings` | Pressure chỉ là tham số hàm — web không có API phần cứng tablet/bút; panel muốn dùng phải tự đọc `PointerEvent.pressure` rồi truyền vào, không bịa là đã đọc được bút thật. |
| 556 | Invert Brush | ✅ | 28 `paintWeights` (`invert`: draw→erase, add→subtract) | Đảo ngược hiệu ứng. |
| 557 | Symmetry Brush | ✅ | 28 `paintWeights` (`symmetry: 'x'/'y'/'z'`) | Mirror theo tên `_L`/`_R` + vị trí. |
| 558 | Front Face Only | ✅ | 28 `paintWeights` (`frontFaceOnly`, `viewDirection`) | Cần `data.normals` + `viewDirection`; không có normals thì bỏ qua kiểm tra. |
| 559 | Through Mesh Painting | ✅ | 28 `throughMesh: true` (mặc định) | Paint theo khoảng cách Euclid nên xuyên mesh; đặt `false` + `frontFaceOnly` để chỉ mặt trước. |
| 560 | Restrict Selected Surface | ✅ | 28 `paintWeights` (`restrictSelected`, `selectedVertices`) | Chỉ paint vertex trong tập chọn. |

## 561–575 — Normalization

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 561 | Normalize All | ✅ | 28 `normalizeAll` | Mọi vertex, tổng về 1. |
| 562 | Normalize Active Group | ✅ | 28 `normalizeActiveGroup` | Chỉ vertex có xương đang chọn (`opts.bone`). |
| 563 | Auto Normalize | ✅ | 28 `autoNormalize`; `paintWeights` (`autoNormalize: true`) | Normalize ngay sau mỗi lần paint. |
| 564 | Normalize Selected Vertices | ✅ | 28 `normalizeSelectedVertices` | Theo `selectedVertices`. |
| 565 | Normalize Selected Bones | ✅ | 28 `normalizeSelectedBones` | Chỉ vertex chứa xương trong `selectedBones`. |
| 566 | Normalize Unlocked Groups | ✅ | 28 `normalizeUnlockedGroups` | Normalize phần không khóa; weight khóa giữ nguyên. |
| 567 | Preserve Locked Weights | ✅ | 28 `preserveLockedWeights`, `lockWeightGroup` | `data.locked` được giữ nguyên khi normalize. |
| 568 | Normalize by Influence | ✅ | 28 `normalizeByInfluence` | Normalize giữ thứ hạng influence. |
| 569 | Normalize by Distance | ✅ | 28 `normalizeByDistance` | Scale theo độ gần xương chọn rồi normalize. |
| 570 | Normalize by Bone Count | ✅ | 28 `normalizeByBoneCount` | Chia đều 1/n cho mỗi xương ảnh hưởng. |
| 571 | Maximum Weight Limit | ✅ | 28 `normalizeWeights` (`maxWeightLimit`) | Cắt weight vượt ngưỡng rồi normalize lại. |
| 572 | Minimum Weight Threshold | ✅ | 28 `normalizeWeights` (`minWeightThreshold`), `cleanSmallWeights` | Weight < ngưỡng → 0 rồi normalize lại. |
| 573 | Zero Weight Detection | ✅ | 28 `detectZeroWeights`, `detectUnweightedVertices` | Trả danh sách vertex tổng weight = 0. |
| 574 | Unnormalized Vertex Detection | ✅ | 28 `detectUnnormalizedVertices` | Trả `{vertexIndex, sum}` khi \|sum−1\| > tolerance (0.001). |
| 575 | Weight Distribution Validation | ✅ | 28 `validateWeightDistribution` | Gộp zero + unnormalized + overweighted, trả `{ok, ...}`. |

## 576–595 — Weight operations

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 576 | Set Weight | ✅ | 28 `setWeight` | Gán giá trị cho 1 xương, trên vertex chọn hoặc mọi vertex. |
| 577 | Add Weight | ✅ | 28 `addWeight` | Cộng lượng cho 1 xương. |
| 578 | Remove Weight | ✅ | 28 `removeWeight` | Trừ lượng cho 1 xương. |
| 579 | Multiply Weight | ✅ | 28 `multiplyWeight` | Nhân hệ số cho 1 xương. |
| 580 | Scale Weight | ✅ | 28 `scaleWeight` | Bí danh của multiply. |
| 581 | Smooth Weight | ✅ | 28 `smoothWeight` | Trung bình kề, nhiều pass, giữ tổng = 1. |
| 582 | Average Weight | ✅ | 28 `averageWeight` | Bí danh smooth. |
| 583 | Blur Weight | ✅ | 28 `blurWeight` | Smooth + 1 pass (rộng hơn). |
| 584 | Replace Weight | ✅ | 28 `replaceWeight` | Bí danh set. |
| 585 | Copy Weight | ✅ | 28 `copyWeight` | Trả `{bone, weights: {vi: w}}`. |
| 586 | Paste Weight | ✅ | 28 `pasteWeight` | Dán dữ liệu copy lên vertex đích. |
| 587 | Transfer Weight | ✅ | 28 `transferWeights` | Mesh nguồn → mesh đích theo vertex gần nhất. |
| 588 | Interpolate Weight | ✅ | 28 `interpolateWeights` | Nội suy dọc đoạn 2 vertex theo hình chiếu. |
| 589 | Fill Weight | ✅ | 28 `fillWeight` | Gán 1 giá trị cho mọi vertex (không auto-normalize). |
| 590 | Clear Weight | ✅ | 28 `clearWeight` | Về 0 cho 1 xương. |
| 591 | Delete Weight | ✅ | 28 `deleteWeight` | Bí danh clear. |
| 592 | Clean Small Weights | ✅ | 28 `cleanSmallWeights` | Xóa weight < ngưỡng (mặc định 0.01), trả `_cleanedCount`. |
| 593 | Limit Total Influences | ✅ | 28 `limitTotalInfluences` | Tối đa 4/vertex, giữ 4 lớn nhất + normalize lại. Test 42/0. |
| 594 | Quantize Weight | ✅ | 28 `quantizeWeight` | Làm tròn theo bước (mặc định 100 bước = 0.01). |
| 595 | Lock Weight Group | ✅ | 28 `lockWeightGroup` / `unlockWeightGroup` | Thêm/bớt xương khỏi `data.locked`. |

## 596–610 — Mirroring

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 596 | Mirror Weight Left to Right | ✅ | 28 `mirrorLeftToRight` | `_L` → `_R`. |
| 597 | Mirror Weight Right to Left | ✅ | 28 `mirrorRightToLeft` | `_R` → `_L`. |
| 598 | Mirror All Weights | ✅ | 28 `mirrorAllWeights` | Cả 2 chiều. |
| 599 | Mirror Selected Group | ✅ | 28 `mirrorSelectedGroup` | Chỉ 1 vertex group (`selectedGroup`). |
| 600 | Mirror Selected Bones | ✅ | 28 `mirrorSelectedBones` | Chỉ xương trong `selectedBones`. |
| 601 | Mirror Vertex Groups | ✅ | 28 `mirrorVertexGroups` | Mirror theo tên xương trên cùng vertex. |
| 602 | Automatic Bone Name Mapping | ✅ | 28 `autoBoneNameMapping` | Trả `{src: mirrored}` cho mọi xương có đối xứng (`_L`/`_R`, `.L`/`.R`, `left`/`right`). |
| 603 | X-Axis Symmetry | ✅ | 28 `mirrorWeights` (`axis: 'x'`) | Đảo dấu x khi ghép vertex. |
| 604 | Y-Axis Symmetry | ✅ | 28 `mirrorWeights` (`axis: 'y'`) | Đảo dấu y. |
| 605 | Z-Axis Symmetry | ✅ | 28 `mirrorWeights` (`axis: 'z'`) | Đảo dấu z. |
| 606 | Mirror by Topology | ✅ | 28 `mirrorWeights` (`by: 'topology'`) | Ghép vertex đối xứng + cùng số kề (valence); xấp xỉ, sai số vị trí 1e-4. |
| 607 | Mirror by Vertex Position | ✅ | 28 `mirrorWeights` (`by: 'vertexPosition'`) | Ghép vertex đối xứng theo vị trí. |
| 608 | Mirror by Bone Name | ✅ | 28 `mirrorWeights` (`by: 'boneName'`) | Đổi tên xương trên cùng vertex. |
| 609 | Mirror by Distance | ✅ | 28 `mirrorWeights` (`by: 'distance'`) | Ghép vertex đối xứng gần nhất theo khoảng cách. |
| 610 | Mirror Weight Validation | ✅ | 28 `mirrorWeightValidation` | So weight với bản mirror: `{ok, maxDiff, mismatches, checked}`. |

## 611–630 — Auto weight

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 611 | Automatic Weight Generation | ✅ | 28 `automaticWeightGeneration` | Distance-based + envelope falloff. |
| 612 | Heat Map Weight Generation | ✅ | 28 `heatMapWeights` | Gaussian theo khoảng cách + 1 pass làm mượt kề. |
| 613 | Bone Envelope Weights | ✅ | 28 `boneEnvelopeWeights` | Radius/falloff/weight riêng từng xương. |
| 614 | Distance-Based Weighting | ✅ | 28 `distanceBasedWeights` | Bí danh automaticWeightGeneration. |
| 615 | Geodesic Weighting | ✅ | 28 `geodesicWeights` | Xấp xỉ: Dijkstra/BFS trên lưới kề (adjacency), không phải geodesic chính xác trên bề mặt cong. |
| 616 | Surface Proximity Weighting | ✅ | 28 `surfaceProximityWeights` | Falloff bậc 2, sắc hơn distance-based. |
| 617 | Topology-Aware Weighting | ✅ | 28 `topologyAwareWeights` | Distance-based + làm mượt theo lưới kề (2 pass). |
| 618 | Automatic Joint Weighting | ✅ | 28 `automaticJointWeights` | Chạy mọi joint solver có trong `JOINT_SOLVERS`. |
| 619 | Shoulder Weight Solver | ✅ | 28 `solveShoulderWeights` | Blend shoulder↔upperArm quanh khớp vai. |
| 620 | Elbow Weight Solver | ✅ | 28 `solveElbowWeights` | Blend upperArm↔lowerArm quanh khuỷu. |
| 621 | Wrist Weight Solver | ✅ | 28 `solveWristWeights` | Blend lowerArm↔hand quanh cổ tay. |
| 622 | Hip Weight Solver | ✅ | 28 `solveHipWeights` | Blend hips↔upperLeg quanh hông. |
| 623 | Knee Weight Solver | ✅ | 28 `solveKneeWeights` | Blend upperLeg↔lowerLeg quanh gối. |
| 624 | Ankle Weight Solver | ✅ | 28 `solveAnkleWeights` | Blend lowerLeg↔foot quanh cổ chân. |
| 625 | Neck Weight Solver | ✅ | 28 `solveNeckWeights` | Blend chest↔neck và neck↔head. |
| 626 | Finger Weight Solver | ✅ | 28 `solveFingerWeights` | Blend hand↔xương ngón (tên chứa finger/thumb/index/middle/ring/pinky). |
| 627 | Facial Weight Solver | ✅ | 28 `solveFacialWeights` | Blend head↔jaw; chỉ có tác dụng khi skeleton có `jaw`. |
| 628 | Local Weight Recalculation | ✅ | 28 `recalculateWeightsLocal` | Tính lại weight chỉ cho vertex trong danh sách. |
| 629 | Global Weight Recalculation | ✅ | 28 `recalculateWeightsGlobal` | Tính lại weight toàn mesh. |
| 630 | Weight Painting Presets | ✅ | 28 `WEIGHT_PRESETS`, `applyWeightPreset` | 4 preset: smoothSkin, rigid, softCloth, mechanical. |

## 631–645 — Weight debugging

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 631 | Unweighted Vertex Detection | ✅ | 28 `detectUnweightedVertices` | Vertex tổng weight = 0. |
| 632 | Overweighted Vertex Detection | ✅ | 28 `detectOverweightedVertices` | Vertex > N influences (mặc định 4). |
| 633 | Missing Bone Weight Detection | ✅ | 28 `detectMissingBoneWeights` | Xương trong `bonePositions` nhưng không có vertex nào dùng. |
| 634 | Duplicate Weight Detection | ✅ | 28 `detectDuplicateWeights` | Vertex có cả `_L` và `_R` cùng > 0.4 — dấu hiệu mirror/gán nhầm bên. |
| 635 | Unexpected Influence Detection | ✅ | 28 `detectUnexpectedInfluences` | Weight thuộc xương ngoài danh sách cho phép. |
| 636 | Weight Discontinuity Detection | ✅ | 28 `detectWeightDiscontinuity` | Vertex kề lệch weight > ngưỡng (mặc định 0.5). |
| 637 | Weight Symmetry Check | ✅ | 28 `checkWeightSymmetry` | Bí danh `mirrorWeightValidation`. |
| 638 | Weight Normalization Check | ✅ | 28 `checkWeightNormalization` | Bí danh `detectUnnormalizedVertices`. |
| 639 | Weight Influence Heatmap | ✅ | 28 `influenceHeatmap` | `[{vertexIndex, heat 0..1, dominantBone}]`. |
| 640 | Weight Deformation Preview | ✅ | 28 `deformationPreview`; 29 `deformationPreview` (LBS/DQS) | Trả vị trí vertex sau khi áp pose + max/mean displacement. |
| 641 | Weight Error Highlight | ✅ | 28 `errorHighlight` | Danh sách `{vertexIndex, kind, value?}`. |
| 642 | Weight Cleanup Assistant | ✅ | 28 `weightCleanupAssistant` | Gợi ý hành động + số lượng từng loại lỗi. |
| 643 | Weight Repair | ✅ | 28 `weightRepair` | Clean small + limit influences + normalize + fill vertex 0 weight bằng xương gần nhất. |
| 644 | Weight Comparison | ✅ | 28 `weightComparison` | `{maxDiff, meanDiff, compared, differingVertices}` giữa 2 bộ weight. |
| 645 | Weight Report | ✅ | 28 `weightReport` | Tổng: vertex, 0 weight, max/mean influences, xương thiếu weight, per-bone. |

## 646–670 — Skin binding

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 646 | Automatic Skin Binding | ✅ | 29 `bindMeshToArmature` (mặc định) | Weight tự động theo khoảng cách tới đoạn xương. |
| 647 | Manual Skin Binding | ✅ | 29 `bindMeshToArmature` (`opts.weights`) | Truyền weight tự làm (vd từ module 28) thay vì auto. |
| 648 | Bind Mesh to Armature | ✅ | 29 `bindMeshToArmature` | Trả `{weights, bindPose, inverseBindMatrices, jointIndexMap, jointIndices, jointWeights}`. |
| 649 | Unbind Mesh | ✅ | 29 `unbindMesh` | Xóa weight + bind pose, giữ danh sách xương. |
| 650 | Rebind Mesh | ✅ | 29 `rebindMesh` | Bind lại từ đầu (bí danh bind có tham số mới). |
| 651 | Multiple Mesh Binding | ✅ | 29 `bindMultipleMeshes` | Nhiều mesh → cùng 1 armature, trả từng binding. |
| 652 | Single Mesh Binding | ✅ | 29 `bindMeshToArmature` | 1 mesh → 1 armature. |
| 653 | Multiple Armature Binding | ❌ | — | Chưa có: 1 mesh bind đồng thời nhiều armature (cần blend nhiều skeleton). Hiện chỉ có multi-mesh → 1 armature (651). |
| 654 | Mesh to Skeleton Mapping | ✅ | 29 `mapMeshToSkeleton` | Xương gần nhất cho mỗi vertex + khoảng cách. |
| 655 | Vertex Group Mapping | ✅ | 29 `mapVertexGroups` | `{bone: [vertexIndex...]}`. |
| 656 | Bone Influence Mapping | ✅ | 29 `mapBoneInfluence` | `{bone: {vertexCount, totalWeight, maxWeight}}`. |
| 657 | Skin Weight Transfer | ✅ | 29 `transferSkinWeights` | Mesh nguồn → mesh đích theo vertex gần nhất. |
| 658 | Bind Pose Creation | ✅ | 29 `createBindPose` | World matrix (translation) từng xương ở bind pose. |
| 659 | Rest Pose Setup | ✅ | 29 `setupRestPose` | Bind pose + ghi đè pose từng xương (`pos`/`quat`/`scale`). |
| 660 | Skinning Matrix | ✅ | 29 `skinningMatrix` | `M_bone * M_bindInv`, ma trận 4x4 row-major 16 số. |
| 661 | Joint Matrix | ✅ | 29 `jointMatrix` | Ma trận world của 1 khớp ở bind pose. |
| 662 | Inverse Bind Matrix | ✅ | 29 `inverseBindMatrix` | Nghịch đảo bind pose từng xương (Gauss-Jordan; suy biến → identity). |
| 663 | Joint Index Mapping | ✅ | 29 `jointIndexMapping` | `{boneName: index}` theo thứ tự skeleton. |
| 664 | Joint Weight Mapping | ✅ | 29 `jointWeightMapping` | Dạng phẳng kiểu GLTF `JOINTS_0`/`WEIGHTS_0`, tối đa 4 influence. |
| 665 | Skinning Validation | ✅ | 29 `validateSkinning` | 0 weight, chưa normalize, joint index ngoài khoảng, inverse bind suy biến. |
| 666 | Mesh Deformation Preview | ✅ | 29 `deformationPreview` | LBS hoặc DQS trên pose cho trước. |
| 667 | Skin Deformation Reset | ✅ | 29 `resetSkinDeformation` | Trả vị trí gốc (rest pose), `{positions, method: 'rest'}`. |
| 668 | Skinning Debugger | ✅ | 29 `skinningDebugger` | Validation + xương không dùng + per-bone influence. |
| 669 | Skinning Performance Monitor | ✅ | 29 `skinningPerformanceMonitor` | Đếm phép tính/vertex (ước lượng LBS ~21/influence, DQS ~28/influence + 40), không đo thời gian thật. |
| 670 | Skin Binding Report | ✅ | 29 `skinBindingReport` | Tổng: ok/issues, vertex, xương, 0 weight, max influences, per-bone. |

## 671–685 — Deformation (LBS / DQS / volume)

Ghi rõ: thuật toán chạy thật trên dữ liệu thuần (đã test: gập 120° DQS giữ
thể tích 1.0, LBS xẹp còn 0.5). Muốn thấy trên mesh thật phải có SkinnedMesh
khi import GLB — panel web dùng các hàm này để tính/preview, không tự sinh mesh.

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 671 | Linear Blend Skinning | ✅ | 29 `linearBlendSkinning` | `pos' = Σ w·(M_bone·M_bindInv)·pos`, toán thật. |
| 672 | Dual Quaternion Skinning | ✅ | 29 `dualQuaternionSkinning` | Blend dual quaternion + normalize, toán thật (quat/dual thuần). |
| 673 | Volume Preservation | ✅ | 29 `volumePreservationFactor`, `applyVolumePreservation` | Bù scale `1/cos(θ/2)` (capped 2.0) — xấp xỉ, không phải mô phỏng cơ thật. |
| 674 | Twist Correction | ✅ | 29 `twistCorrection` | Chia twist dọc xương, tổng đúng góc gốc, mode linear/easeIn/easeOut/smooth. |
| 675 | Bone Roll Correction | ✅ | 29 `boneRollCorrection` | Trả `{correctionDeg, currentRollDeg, targetRollDeg}`. |
| 676 | Joint Collapse Correction | ✅ | 29 `jointCollapseCorrection` | `{collapseFactor: cos(θ/2), scaleCompensation}`. |
| 677 | Shoulder Volume Correction | ✅ | 29 `shoulderVolumeCorrection` | Wrapper jointVolumeCorrection('shoulder'). |
| 678 | Elbow Volume Correction | ✅ | 29 `elbowVolumeCorrection` | Wrapper jointVolumeCorrection('elbow'). |
| 679 | Knee Volume Correction | ✅ | 29 `kneeVolumeCorrection` | Wrapper jointVolumeCorrection('knee'). |
| 680 | Hip Deformation Correction | ✅ | 29 `hipDeformationCorrection` | Wrapper jointVolumeCorrection('hip'). |
| 681 | Wrist Deformation Correction | ✅ | 29 `wristDeformationCorrection` | Wrapper jointVolumeCorrection('wrist'). |
| 682 | Ankle Deformation Correction | ✅ | 29 `ankleDeformationCorrection` | Wrapper jointVolumeCorrection('ankle'). |
| 683 | Joint Smoothness | ✅ | 29 `jointSmoothness` | Proxy: góc trong tam giác sau deform (mean/max) — không phải đo normal-based thật. |
| 684 | Deformation Interpolation | ✅ | 29 `deformationInterpolation` | Nội suy vị trí giữa 2 pose theo t 0..1. |
| 685 | Deformation Quality Preview | ✅ | 29 `deformationQualityPreview` | So LBS vs DQS: bán kính tiết diện quanh khớp, `preserved`, `better`. |

## 686–705 — Deform bone roles

Role là descriptor dữ liệu thuần (`createDeformBone` + `DEFORM_BONE_ROLES` +
`deformBoneInfluence`), chưa phải xương THREE sống — panel web map role này
sang xương thật khi có skeleton.

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 686 | Deform Bone | ✅ | 29 `createDeformBone('deform')` | `affectsMesh: true`, có weight. |
| 687 | Non-Deform Bone | ✅ | 29 `createDeformBone('nonDeform')` | Xương điều khiển, không weight. |
| 688 | Twist Bone | ✅ | 29 `createDeformBone('twist')`, `createAutomaticTwistBone` | Chia twist dọc chi. |
| 689 | Roll Bone | ✅ | 29 `createDeformBone('roll')`, `createAutomaticRollBone` | Bù roll quanh trục dài. |
| 690 | Helper Bone | ✅ | 29 `createDeformBone('helper')` | Phụ trợ định hướng/đo đạc. |
| 691 | Driver Bone | ✅ | 29 `createDeformBone('driver')` | Lái corrective/shape key bằng góc. |
| 692 | Support Bone | ✅ | 29 `createDeformBone('support')` | Đỡ vùng chuyển tiếp (nách, háng). |
| 693 | Volume Bone | ✅ | 29 `createDeformBone('volume')` | Giữ thể tích quanh khớp gập. |
| 694 | Corrective Bone | ✅ | 29 `createDeformBone('corrective')` | Sửa biến dạng ở tư thế cực đoan. |
| 695 | Pivot Bone | ✅ | 29 `createDeformBone('pivot')` | Tâm xoay cho nhóm xương con. |
| 696 | Bend Bone | ✅ | 29 `createDeformBone('bend')` | Xương cong 1 đoạn (B-Bone). |
| 697 | Bendy Bone | ✅ | 29 `createDeformBone('bendy')` | Xương cong nhiều đoạn (xương sống). |
| 698 | Stretch Bone | ✅ | 29 `createDeformBone('stretch')` | Co giãn theo khoảng cách 2 đầu. |
| 699 | Scale Compensation Bone | ✅ | 29 `createDeformBone('scaleCompensation')` | Bù scale để con không bị kéo theo cha. |
| 700 | Surface Attachment Bone | ✅ | 29 `createDeformBone('surfaceAttachment')` | Bám bề mặt mesh. |
| 701 | Secondary Motion Bone | ✅ | 29 `createDeformBone('secondaryMotion')` | Chuyển động phụ trễ pha (đuôi, tai). |
| 702 | Dynamic Bone | ✅ | 29 `createDeformBone('dynamic')` | Mô phỏng động đơn giản. |
| 703 | Spring Bone | ✅ | 29 `createDeformBone('spring')` | Dao động tắt dần quanh tư thế nghỉ. |
| 704 | Jiggle Bone | ✅ | 29 `createDeformBone('jiggle')` | Rung theo gia tốc chuyển động. |
| 705 | Physics Helper Bone | ✅ | 29 `createDeformBone('physicsHelper')` | Phụ cho tính toán vật lý, không vẽ. |

## 706–730 — B-Bone, envelope, twist

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 706 | B-Bone Segments | ✅ | 29 `createBBone` (`segments` 1–32) | Số đoạn cong. |
| 707 | B-Bone Curve In | ✅ | 29 `createBBone` (`curveIn`), `bbonePointAt` | Độ cong đầu vào (bezier bậc 3). |
| 708 | B-Bone Curve Out | ✅ | 29 `createBBone` (`curveOut`), `bbonePointAt` | Độ cong đầu ra. |
| 709 | B-Bone Scale In | ✅ | 29 `createBBone` (`scaleIn`), `bbonePointAt` | Scale dọc xương ở đầu vào. |
| 710 | B-Bone Scale Out | ✅ | 29 `createBBone` (`scaleOut`), `bbonePointAt` | Scale dọc xương ở đầu ra. |
| 711 | B-Bone Ease In | ✅ | 29 `createBBone` (`easeIn` −1..1) | Ease tham số t ở đầu vào. |
| 712 | B-Bone Ease Out | ✅ | 29 `createBBone` (`easeOut` −1..1) | Ease tham số t ở đầu ra. |
| 713 | B-Bone Handle Controls | ✅ | 29 `createBBone` (`handleControls: 'auto'/'manual'`) | Kiểu tay cầm điều khiển cong. |
| 714 | B-Bone Custom Shape | ✅ | 29 `createBBone` (`customShape`) | Shape tùy chọn (dữ liệu, panel tự vẽ). |
| 715 | B-Bone Display | ✅ | 29 `bboneDisplay` | Lấy mẫu polyline cong (`segments*4+1` điểm). |
| 716 | Bone Envelope | ✅ | 29 `createBoneEnvelope` | `{bone, radius, distance, weight, falloff}`. |
| 717 | Envelope Radius | ✅ | 29 `createBoneEnvelope` (`radius`) | Bán kính envelope, mặc định 0.25 m. |
| 718 | Envelope Distance | ✅ | 29 `createBoneEnvelope` (`distance`) | Độ lệch khoảng cách trước khi tính falloff. |
| 719 | Envelope Weight | ✅ | 29 `createBoneEnvelope` (`weight`), `envelopeWeightAt` | Trọng số envelope nhân vào falloff. |
| 720 | Envelope Falloff | ✅ | 29 `envelopeWeightAt` | `smooth`/`linear`/`constant`/`gaussian`. |
| 721 | Bone Influence Radius | ✅ | 29 `boneInfluenceRadius` | Trả `{bone, radius}`. |
| 722 | Bone Deformation Radius | ✅ | 29 `deformationRadius` | Trả `{bone, radius, falloff}`. |
| 723 | Joint Volume Preservation | ✅ | 29 `jointVolumePreservation` | Bí danh jointVolumeCorrection theo tên khớp. |
| 724 | Twist Distribution | ✅ | 29 `twistDistribution` | Chia twist cho N đoạn, tổng đúng. |
| 725 | Twist Interpolation | ✅ | 29 `twistInterpolation` | Nội suy góc twist có wrap ±180°. |
| 726 | Automatic Twist Bone | ✅ | 29 `createAutomaticTwistBone` | Sinh N twist bone cho 1 chuỗi xương. |
| 727 | Automatic Roll Bone | ✅ | 29 `createAutomaticRollBone` | Sinh 1 roll bone cho 1 xương. |
| 728 | Multi-Twist Distribution | ✅ | 29 `multiTwistDistribution` | Chia twist cho nhiều chuỗi xương theo số đoạn. |
| 729 | Joint Pinning | ✅ | 29 `jointPinning`, `applyJointPinning` | Ghim vertex gần khớp về rest pose theo strength. |
| 730 | Deformation Lock | ✅ | 29 `deformationLock`, `applyDeformationLock` | Khóa translation/rotation/scale của ma trận deform. |

## 731–745 — Corrective shapes

| Mục | Tên | TT | Module / hàm | Ghi chú |
|---|---|---|---|---|
| 731 | Corrective Shape Keys | ✅ | 29 `createCorrectiveShapeKey` | `{name, pose, bone, angleDeg, deltaPositions}` — dữ liệu thuần. |
| 732 | Corrective Pose Shapes | ✅ | 29 `CORRECTIVE_JOINT_PRESETS`, `correctiveShapesForJoint` | Preset shape theo tư thế từng khớp. |
| 733 | Pose Space Deformation | ✅ | 29 `poseSpaceDeformation` | Cộng delta theo mức kích hoạt = \|góc hiện tại\| / \|góc corrective\|. |
| 734 | Pose Corrective Drivers | ✅ | 29 `createCorrectiveDriver`, `evaluateCorrectiveDriver` | Driver theo góc xương, trả activation 0..1. |
| 735 | Shoulder Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('shoulder')` | Raise 90° cả 2 tay. |
| 736 | Elbow Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('elbow')` | Bend 120° cả 2 tay. |
| 737 | Wrist Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('wrist')` | Bend 60° cả 2 tay. |
| 738 | Hip Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('hip')` | Bend 100° cả 2 chân. |
| 739 | Knee Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('knee')` | Bend 120° cả 2 chân. |
| 740 | Ankle Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('ankle')` | Bend 40° cả 2 chân. |
| 741 | Spine Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('spine')` | Twist 30° spine, bend 25° chest. |
| 742 | Neck Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('neck')` | Bend 30° neck, twist 40° head. |
| 743 | Facial Corrective Shapes | ✅ | 29 `correctiveShapesForJoint('facial')` | Open 25° jaw. |
| 744 | Muscle Volume Correction | ✅ | 29 `muscleVolumeCorrection` | Hệ số phồng `1 + bulge·sin(θ)` — xấp xỉ, không mô phỏng cơ thật. |
| 745 | Automatic Corrective Pose Detection | ✅ | 29 `detectCorrectivePoses` | Góc gập > 70° → đề xuất shape key + severity (low/medium/high). |

Lưu ý chung cho 731–745: `deltaPositions` trong preset là `{}` rỗng — panel
hoặc vòng sau phải điền delta thật từ mesh (đo vị trí vertex ở tư thế gây xẹp
trừ đi vị trí LBS/DQS); hàm `poseSpaceDeformation` đã chạy thật với delta cho
trước (test 42/0).

---

B: ✅ 234 / 🟡 5 / ❌ 1 (tổng 240)
