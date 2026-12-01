# Feature Map — Nhóm E (RIGA 2.1)

Đối chiếu từng mục RIGA 1.0 PRO MASTER FEATURE LIST thuộc nhóm E:
Timeline/Keyframe/Curve (1206–1340), Retarget Quality (1341–1425),
Mocap/AI khung (1426–1500), Validation mở rộng (1501–1565),
Project/Assets (1976–2000), Export (2001–2060).

Ký hiệu: ✅ = có thật (hàm dữ liệu chạy được, đã test hoặc kiểm cú pháp) ·
🟡 = khung / một phần (có hàm dữ liệu nhưng cần thêm điều kiện: trình duyệt,
CDN, dữ liệu qua tham số, hoặc chỉ là cấu hình) · ❌ = chưa có (cần model /
backend / encoder ngoài, hàm trả `available:false` trung thực).

Module: 43 = `js/riga2/43-timeline-editor.js` · 42 = `js/riga2/42-retarget-quality.js` ·
37 = `js/riga2/37-mocap-ai.js` · 38 = `js/riga2/38-project-assets.js` ·
39 = `js/riga2/39-export-pipeline.js` · 19/20/21 = module 2.0 dùng qua tham số.

Lưu ý chung: mọi module E đều thuần dữ liệu (không DOM, không import three,
không fetch/localStorage). Timeline/curve/keyframe là dữ liệu để UI vẽ lên,
không phát clip, không render. Save/load project là bộ nhớ phiên (Map) +
xuất JSON — không lưu server/localStorage.

| # | Mục | Trạng thái | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1206 | Create Animation | ✅ | 41: createAnimation, createClipLibrary, addClipToLibrary | Clip thuần + record metadata/tags/version |
| 1207 | Delete Animation | ✅ | 41: deleteAnimation | Xoá khỏi library theo id |
| 1208 | Duplicate Animation | ✅ | 41: duplicateAnimation | Clone clip + history `duplicate` |
| 1209 | Rename Animation | ✅ | 41: renameAnimation | Đổi tên + tăng version + history |
| 1210 | Animation Clip Manager | ✅ | 41: createClipLibrary, searchAnimations | Container `{clips, order}` |
| 1211 | Animation Library | ✅ | 41: createClipLibrary | Xem 1210 |
| 1212 | Animation Category | ✅ | 41: createAnimation `{category}`, searchAnimations `{category}` | Category là chuỗi tự do |
| 1213 | Animation Tags | ✅ | 41: tags, searchAnimations `{tag}` | Mảng tags trên record |
| 1214 | Animation Metadata | ✅ | 41: metadata trên record | Object tự do + createdAt |
| 1215 | Animation Thumbnail | 🟡 | 41: buildThumbnailData | Dữ liệu tóm tắt (pose giữa + số track), KHÔNG phải ảnh |
| 1216 | Animation Preview | 🟡 | 41: previewAnimationData, samplePoseAt | Pose mẫu tại 5 thời điểm, không render |
| 1217 | Animation Search | ✅ | 41: searchAnimations | Theo tên/tag/category/favorite/bookmark |
| 1218 | Animation Bookmark | ✅ | 41: setAnimationBookmark | Cờ bookmarked trên record |
| 1219 | Animation Favorite | ✅ | 41: setAnimationFavorite | Cờ favorite trên record |
| 1220 | Animation Version | ✅ | 41: version trên record, tăng khi rename/update | Số nguyên, bắt đầu 1 |
| 1221 | Animation History | ✅ | 41: history[] trên record | create/duplicate/rename có timestamp |
| 1222 | Animation Comparison | ✅ | 41: compareAnimations | mean/max diff độ + xương chung/riêng |
| 1223 | Animation Merging | ✅ | 41: mergeAnimations | Nối tiếp, times dịch chuyển |
| 1224 | Animation Splitting | ✅ | 41: splitAnimation | Cắt tại 1 thời điểm -> 2 clip |
| 1225 | Animation Trimming | ✅ | 41: trimAnimation | Cắt [start, end] |
| 1226 | Animation Reversal | ✅ | 41: reverseAnimation | Đảo times + thứ tự mẫu |
| 1227 | Animation Looping | ✅ | 41: setLoop, correctLoop | Cờ loop + sửa mẫu cuối = mẫu đầu |
| 1228 | Animation Speed Control | ✅ | 41: setSpeed | Scale times/duration theo hệ số |
| 1229 | Animation Duration Control | ✅ | 41: setDuration | Đổi duration qua setSpeed |
| 1230 | Animation FPS Control | ✅ | 41: setFps, bakeClipToFps | Resample đều theo fps 1..240 |
| 1231 | Timeline Editor | ✅ | 41: createTimelineState + zoom/pan/scrub/marker | State dữ liệu thuần |
| 1232 | Dope Sheet | ✅ | 41: buildDopeSheet | Rows theo bone/channel + keys |
| 1233 | Action Editor | ✅ | 41: buildActionEditor | Nhóm track theo xương + strip |
| 1234 | Graph Editor | ✅ | 41: buildGraphEditor | Curve theo từng trục rx/ry/rz, x/y/z |
| 1235 | NLA Editor | ✅ | 41: buildNlaEditor | Strips + phát hiện overlap |
| 1236 | Bone Timeline | ✅ | 41: buildDopeSheet rows kind=bone | Track list theo xương |
| 1237 | IK Timeline | 🟡 | 41: trackKindForBone channel=ik | Track list kind=ik, không solver IK trong timeline |
| 1238 | FK Timeline | 🟡 | 41: trackKindForBone channel=fk | Track list kind=fk |
| 1239 | Weight Animation Timeline | 🟡 | 41: trackKindForBone channel=weight | Track list kind=weight, không có weight data theo thời gian |
| 1240 | Facial Animation Timeline | 🟡 | 41: trackKindForBone channel=facial/morph | Track list kind=facial, profile không có xương mặt |
| 1241 | Root Motion Timeline | ✅ | 41: channel=root-motion, extractRootMotion/insertRootMotion | Track hips positions |
| 1242 | Motion Capture Timeline | 🟡 | 41: kind=mocap; 37: khung mocap | Track list + khung MediaPipe, chưa có motion thật |
| 1243 | Camera Timeline | 🟡 | 41: trackKindForBone bone~camera | Track list, không điều khiển camera thật |
| 1244 | Constraint Timeline | 🟡 | 41: trackKindForBone channel=constraint | Track list, không giải constraint |
| 1245 | Event Timeline | 🟡 | 41: markers/ranges trên state | Marker + range dữ liệu, không trigger event |
| 1246 | Audio Timeline | 🟡 | 41: trackKindForBone bone~audio | Track list, KHÔNG có dữ liệu audio |
| 1247 | Timeline Zoom | ✅ | 41: zoomTimeline | Hệ số 0.1..20 |
| 1248 | Timeline Pan | ✅ | 41: panTimeline | Cuộn theo giây |
| 1249 | Timeline Scrubbing | ✅ | 41: scrubTo | Kèm snap theo snapStep |
| 1250 | Timeline Markers | ✅ | 41: addMarker | `{time, name}` sort theo time |
| 1251 | Timeline Ranges | ✅ | 41: addRange | `{start, end, name}` |
| 1252 | Timeline Playback | ✅ | 41: state `{playing, currentTime}`, navigateTimeline | State phát/dừng, không phát âm/hình thật |
| 1253 | Timeline Loop | ✅ | 41: state `loop` | Cờ loop trên state |
| 1254 | Timeline Bookmark | ✅ | 41: addTimelineBookmark | Danh sách time đã sort |
| 1255 | Timeline Snap | ✅ | 41: snap/snapStep trong scrubTo | Snap theo bước frame |
| 1256 | Timeline Grid | ✅ | 41: grid `{minor, major}` trên state | Cấu hình lưới dữ liệu |
| 1257 | Timeline Frame Range | ✅ | 41: setFrameRange | `[startFrame, endFrame]` |
| 1258 | Timeline FPS | ✅ | 41: setTimelineFps | 1..240 |
| 1259 | Timeline Navigation | ✅ | 41: navigateTimeline | first/last/prev-next frame/marker |
| 1260 | Timeline Customization | 🟡 | 41: state `{view, grid, snap}` | Tuỳ chọn view/grid/snap trong state, chưa lưu preset riêng |
| 1261 | Insert Keyframe | ✅ | 41: insertKeyframe, makeKeyframe | Thay key trùng time |
| 1262 | Delete Keyframe | ✅ | 41: deleteKeyframe | Theo index hoặc time |
| 1263 | Duplicate Keyframe | ✅ | 41: duplicateKeyframe | Copy lệch +0.01s |
| 1264 | Move Keyframe | ✅ | 41: moveKeyframe | Đổi time + sort lại |
| 1265 | Copy Keyframe | ✅ | 41: copyKeyframes | Clipboard dữ liệu thuần |
| 1266 | Paste Keyframe | ✅ | 41: pasteKeyframes | Dán tại thời điểm mới |
| 1267 | Replace Keyframe | ✅ | 41: replaceKeyframe | Ghi đè theo index |
| 1268 | Select Keyframe | ✅ | 41: selectKeyframes | Theo index |
| 1269 | Multi-Keyframe Selection | ✅ | 41: selectKeyframes (nhiều index) | Trả mảng key đã chọn |
| 1270 | Keyframe Range Selection | ✅ | 41: selectKeyframesInRange | Theo [t0, t1] |
| 1271 | Keyframe Loop | ✅ | 41: repeatKeyframes | Lặp key theo chu kỳ |
| 1272 | Keyframe Repeat | ✅ | 41: repeatKeyframes | Xem 1271 |
| 1273 | Keyframe Offset | ✅ | 41: offsetKeyframes | Dịch toàn bộ key theo dt |
| 1274 | Keyframe Scaling | ✅ | 41: scaleKeyframes | Scale time quanh pivot |
| 1275 | Keyframe Retiming | ✅ | 41: retimeKeyframes | Map thời gian hàm/object |
| 1276 | Keyframe Reflection | ✅ | 41: mirrorKeyframes | Đối xứng quanh centerTime + đổi dấu value |
| 1277 | Keyframe Interpolation | ✅ | 41: interpolateKeys, INTERPOLATIONS | 8 chế độ |
| 1278 | Linear Interpolation | ✅ | 41: interpolateKeys mode=linear | Nội suy tuyến tính |
| 1279 | Bezier Interpolation | ✅ | 41: interpolateKeys mode=bezier | Cubic Bezier, handle mặc định 1/3 span; test midpoint = 5 |
| 1280 | Constant Interpolation | ✅ | 41: interpolateKeys mode=constant | Giữ giá trị key trước |
| 1281 | Ease In | ✅ | 41: ease mode=ease-in | t² |
| 1282 | Ease Out | ✅ | 41: ease mode=ease-out | 1-(1-t)² |
| 1283 | Ease In Out | ✅ | 41: ease mode=ease-in-out | Smoothstep bậc 2 |
| 1284 | Spherical Interpolation | ✅ | 41: interpolateKeys mode=spherical | Slerp qua quaternion |
| 1285 | Quaternion Interpolation | ✅ | 41: interpolateKeys mode=quaternion | Slerp qua quat chuyển từ Euler |
| 1286 | Keyframe Reduction | ✅ | 41: reduceKeyframes | Bỏ key trên đoạn thẳng, sai số < tol |
| 1287 | Keyframe Optimization | ✅ | 41: optimizeAnimation, optimizeCurve | Reduce + smooth |
| 1288 | Keyframe Cleanup | ✅ | 41: cleanupKeyframes | Xoá trùng + reduce |
| 1289 | Automatic Keyframe | ✅ | 41: autoKeyframe | Ghi key khi lệch nội suy > ngưỡng (mặc định 1°) |
| 1290 | Keyframe Validation | ✅ | 41: validateKeyframes | time/value/interpolation/trùng time |
| 1291 | Location Curves | ✅ | 41: buildGraphEditor channel=position, curveFromTrack | Curve vị trí theo x/y/z |
| 1292 | Rotation Curves | ✅ | 41: buildGraphEditor channel=rotation | Curve theo rx/ry/rz |
| 1293 | Scale Curves | 🟡 | 41: TRACK_CHANNELS có scale | Channel khai báo nhưng schema clip thuần không có track scale |
| 1294 | Quaternion Curves | ✅ | 41: interpolateKeys spherical/quaternion | Slerp qua quat |
| 1295 | IK Curves | 🟡 | 41: channel=ik | Curve dữ liệu kind=ik, không solver |
| 1296 | FK Curves | 🟡 | 41: channel=fk | Curve dữ liệu kind=fk |
| 1297 | Constraint Curves | 🟡 | 41: channel=constraint | Curve dữ liệu, không giải constraint |
| 1298 | Weight Curves | 🟡 | 41: channel=weight | Curve dữ liệu, không có weight theo thời gian |
| 1299 | Morph Curves | 🟡 | 41: channel=morph | Curve dữ liệu, không có morph data |
| 1300 | Facial Curves | 🟡 | 41: channel=facial | Curve dữ liệu, không có xương mặt |
| 1301 | Root Motion Curves | ✅ | 41: channel=root-motion, extractRootMotion | Curve positions của hips |
| 1302 | Curve Smoothing | ✅ | 41: smoothCurve | Kernel 3 điểm, giữ đầu/cuối; test jitter giảm > 50% |
| 1303 | Curve Simplification | ✅ | 41: simplifyCurve | Ramer–Douglas–Peucker |
| 1304 | Curve Noise Reduction | ✅ | 41: reduceNoiseCurve | Trung bình trượt theo cửa sổ |
| 1305 | Curve Filter | ✅ | 41: filterCurve | Áp hàm fn(value, time) |
| 1306 | Curve Extrapolation | ✅ | 41: extrapolateCurve | linear/constant ra trước/sau |
| 1307 | Curve Clamping | ✅ | 41: clampCurve | Kẹp [min, max] |
| 1308 | Curve Scaling | ✅ | 41: scaleCurve | Scale quanh pivot |
| 1309 | Curve Offset | ✅ | 41: offsetCurve | Cộng delta |
| 1310 | Curve Mirroring | ✅ | 41: mirrorCurve | Đổi dấu value |
| 1311 | Curve Baking | ✅ | 41: bakeCurve | Lấy mẫu đều theo fps/duration |
| 1312 | Curve Resampling | ✅ | 41: resampleCurve | Lấy mẫu tại times cho trước |
| 1313 | Curve Comparison | ✅ | 41: compareCurves | max/mean diff trên times hợp nhất |
| 1314 | Curve Optimization | ✅ | 41: optimizeCurve | Smooth + simplify |
| 1315 | Curve Presets | ✅ | 41: CURVE_PRESETS, applyCurvePreset | smooth/sharp/steady/noiseFree |
| 1316 | Animation Retiming | ✅ | 41: retimeAnimation | Map thời gian toàn clip |
| 1317 | Motion Blending | ✅ | 41: blendClips | Nội suy pose 2 clip theo t |
| 1318 | Pose Blending | ✅ | 41: blendPoses | Nội suy 2 pose theo t |
| 1319 | Animation Layering | ✅ | 41: layerAnimations | additive/override + mask + weight |
| 1320 | Additive Animation | ✅ | 41: layerAnimations mode=additive | Cộng rotation layer * weight |
| 1321 | Override Animation | ✅ | 41: layerAnimations mode=override | Ghi đè theo weight |
| 1322 | Animation Mask | ✅ | 41: layerAnimations `{mask}` | Chỉ áp layer lên xương trong mask |
| 1323 | Animation Weight | ✅ | 41: layerAnimations/blendClips `{weight/t}` | Trọng số 0..1 |
| 1324 | Animation Transition | ✅ | 41: transitionClips | Nối 2 clip với đoạn fade |
| 1325 | Animation Crossfade | ✅ | 41: crossfadeClips | = transitionClips |
| 1326 | Motion Warping | ✅ | 41: warpMotionTime | Ánh xạ thời gian theo warpMap |
| 1327 | Motion Matching | 🟡 | 41: motionMatch | Tìm clip/thời điểm gần pose nhất theo khoảng cách Euler — heuristic, không phải hệ motion-matching thật |
| 1328 | Root Motion Extraction | ✅ | 41: extractRootMotion | Trả motion + tổng dịch chuyển |
| 1329 | Root Motion Insertion | ✅ | 41: insertRootMotion | Gắn positions vào track hips |
| 1330 | Root Motion Correction | ✅ | 41: correctRootMotion | Phẳng hoá Y về y0 |
| 1331 | Motion Loop Correction | ✅ | 41: correctLoop | Mẫu cuối = mẫu đầu, báo sai lệch trước sửa |
| 1332 | Pose Stabilization | ✅ | 41: stabilizePose | Làm mượt nhẹ giữ peak |
| 1333 | Foot Sliding Correction | 🟡 | 41: correctFootSliding | Chỉ sửa được khi foot có positions thật; track chỉ xoay trả corrected:false + lý do |
| 1334 | Hand Contact Correction | 🟡 | 41: correctHandContact | Như 1333, cho hand |
| 1335 | Motion Smoothing | ✅ | 41: smoothMotion | Làm mượt toàn clip |
| 1336 | Motion Noise Removal | ✅ | 41: removeNoise | Trung bình trượt toàn clip |
| 1337 | Animation Baking | ✅ | 41: bakeAnimation | = bakeClipToFps |
| 1338 | Animation Sampling | ✅ | 41: sampleAnimation | Pose tại times cho trước |
| 1339 | Animation Optimization | ✅ | 41: optimizeAnimation | Reduce key theo tol |
| 1340 | Animation Validation | ✅ | 41: validateAnimation | Times tăng, đủ mẫu, giá trị hữu hạn, loop error |

| 1341 | Skeleton Retargeting | ✅ | 42: retargetSkeleton (deps module 19) | Đổi tên track + scale biên độ |
| 1342 | Humanoid Retargeting | ✅ | 42: retargetHumanoid | Xem 1341, kind=humanoid |
| 1343 | Custom Skeleton Retargeting | ✅ | 42: retargetSkeleton kind=custom | Map theo tên/alias module 19 |
| 1344 | Mixamo Retargeting | ✅ | 42: retargetMixamo | Xem 1341, kind=mixamo; alias Mixamo có trong module 19 |
| 1345 | Blender Rig Retargeting | ✅ | 42: retargetSkeleton kind=blender | Map theo tên chuẩn CONTRACT |
| 1346 | Game Character Retargeting | ✅ | 42: retargetSkeleton kind=game | Xem 1341 |
| 1347 | Motion Capture Retargeting | ✅ | 42: retargetSkeleton kind=mocap; 37: retargetMocapFrames | Clip thuần qua 19; frame mocap đổi tên khớp theo mapping |
| 1348 | Animation Clip Retargeting | ✅ | 42: retargetSkeleton kind=clip | = retargetClip module 19 |
| 1349 | Pose Retargeting | ✅ | 42: retargetPoseData | Pose `{rotDeg, pos}` theo map + scale |
| 1350 | IK Retargeting | ✅ | 42: retargetSkeleton kind=ik | Retarget clip + ghi chú IK; không giải IK lại |
| 1351 | FK Retargeting | ✅ | 42: retargetSkeleton kind=fk | Retarget clip FK thuần |
| 1352 | Hybrid IK/FK Retargeting | 🟡 | 42: retargetSkeleton kind=hybrid | Retarget clip có; blend IK/FK thật cần solver module 09/10 qua tham số |
| 1353 | Root Motion Retargeting | ✅ | 42: retargetSkeleton kind=root-motion | Positions scale theo tỉ lệ chiều cao |
| 1354 | Facial Retargeting | 🟡 | 42: retargetSkeleton kind=facial | Hàm trả `available:false` — profile CONTRACT không có xương mặt |
| 1355 | Finger Retargeting | 🟡 | 42: retargetSkeleton kind=finger | Hàm trả `available:false` — profile không có xương ngón tay |
| 1356 | Hand Retargeting | ✅ | 42: mapBoneGroup hand; buildSkeletonMapping | hand_L/R map theo tên |
| 1357 | Foot Retargeting | ✅ | 42: mapBoneGroup foot | foot_L/R map theo tên |
| 1358 | Spine Retargeting | ✅ | 42: mapBoneGroup spine | spine/chest map theo tên |
| 1359 | Neck Retargeting | ✅ | 42: mapBoneGroup neck | neck/head map theo tên |
| 1360 | Full Body Retargeting | ✅ | 42: retargetSkeleton kind=full-body | Toàn bộ xương qua buildBoneMap |
| 1361 | Source Skeleton | ✅ | 42: buildSkeletonMapping(sourceProfile, …) | Đọc bones nguồn |
| 1362 | Target Skeleton | ✅ | 42: buildSkeletonMapping(…, targetProfile) | Đọc bones đích |
| 1363 | Bone Mapping | ✅ | 42: buildSkeletonMapping | `{map, unmappedSrc, unmappedDst}` |
| 1364 | Automatic Bone Mapping | ✅ | 42: buildSkeletonMapping (auto theo tên chuẩn hoá) | Khớp tên sau chuẩn hoá |
| 1365 | Manual Bone Mapping | ✅ | 42: buildSkeletonMapping `{manual}` | Map tay ghi đè auto |
| 1366 | Bone Name Matching | ✅ | 42: buildSkeletonMapping | Chuẩn hoá tên (lowercase, bỏ ký tự lạ) |
| 1367 | Bone Hierarchy Matching | ✅ | 42: validateSkeleton (broken chain), sortedBones FK | Kiểm chuỗi parent về root; map theo tên + vai trò |
| 1368 | Bone Axis Matching | 🟡 | 42: validateSkeleton badOrientation; validateIkFk hinge axis | Chỉ kiểm roll/axis bất thường, không tự align trục |
| 1369 | Bone Orientation Matching | 🟡 | 42: validateSkeleton (roll > 180° cảnh báo) | Kiểm, không tự sửa orientation |
| 1370 | Bone Length Matching | ✅ | 42: boneLengthCompensation | Scale góc theo tỉ lệ dài xương, kẹp 0.5..2 |
| 1371 | Joint Position Matching | 🟡 | 42: fkBonePositions | Đo vị trí khớp bằng FK; không có hàm khớp vị trí tự động |
| 1372 | Rest Pose Matching | 🟡 | 42: — (module 11 normalizeTPose) | Rest pose T-pose ở module 11, không có trong 42 |
| 1373 | Bind Pose Matching | 🟡 | 42: — | Schema thuần không có bind pose data |
| 1374 | Root Mapping | ✅ | 42: mapBoneGroup root (hips) | Map hips |
| 1375 | Pelvis Mapping | ✅ | 42: mapBoneGroup pelvis (hips) | Map hips |
| 1376 | Spine Mapping | ✅ | 42: mapBoneGroup spine | Map spine |
| 1377 | Chest Mapping | ✅ | 42: mapBoneGroup chest | Map chest |
| 1378 | Neck Mapping | ✅ | 42: mapBoneGroup neck | Map neck |
| 1379 | Head Mapping | ✅ | 42: mapBoneGroup head | Map head |
| 1380 | Shoulder Mapping | ✅ | 42: mapBoneGroup shoulder | Map shoulder_L/R |
| 1381 | Arm Mapping | ✅ | 42: mapBoneGroup arm | Map upper/lowerArm_L/R |
| 1382 | Hand Mapping | ✅ | 42: mapBoneGroup hand | Map hand_L/R |
| 1383 | Finger Mapping | 🟡 | 42: mapBoneGroup finger = [] | Không có xương ngón trong profile — trả rỗng trung thực |
| 1384 | Hip Mapping | ✅ | 42: mapBoneGroup hip | Map upperLeg_L/R |
| 1385 | Leg Mapping | ✅ | 42: mapBoneGroup leg | Map upper/lowerLeg_L/R |
| 1386 | Foot Mapping | ✅ | 42: mapBoneGroup foot | Map foot_L/R |
| 1387 | Toe Mapping | ✅ | 42: mapBoneGroup toe | Map toe_L/R (có thì map, không thì unmapped) |
| 1388 | Custom Bone Mapping | ✅ | 42: buildSkeletonMapping `{manual}` | Xem 1365 |
| 1389 | Mapping Presets | ✅ | 42: MAPPING_PRESETS, buildSkeletonMapping `{preset}` | humanoid/mixamo/blender/game/mocap/custom |
| 1390 | Mapping Validation | ✅ | 42: validateMapping | Thiếu core, đảo L/R, đích không tồn tại |
| 1391 | Position Offset | ✅ | 42: applyPositionOffset | Cộng offset vào positions |
| 1392 | Rotation Offset | ✅ | 42: applyRotationOffset | Cộng offset độ vào rotationsDeg |
| 1393 | Scale Compensation | ✅ | 42: scaleCompensation | Scale positions theo hệ số |
| 1394 | Root Scale Correction | ✅ | 42: rootScaleCorrection | Scale theo tỉ lệ chiều cao, kẹp 0.5..2 |
| 1395 | Bone Length Compensation | ✅ | 42: boneLengthCompensation | Xem 1370 |
| 1396 | Proportion Correction | ✅ | 42: proportionCorrection | Scale theo legRatio/armRatio |
| 1397 | Joint Rotation Correction | ✅ | 42: jointRotationCorrection | Kẹp góc về hinge limit, đếm số giá trị sửa |
| 1398 | Axis Conversion | ✅ | 42: axisConversion | Hoán đổi/đổi dấu trục Euler |
| 1399 | Coordinate Conversion | ✅ | 42: coordinateConversion | Y-up <-> Z-up (hoán y/z + đổi dấu) |
| 1400 | Forward Axis Correction | ✅ | 42: forwardAxisCorrection | +Z <-> -Z quay yaw 180° |
| 1401 | Up Axis Correction | ✅ | 42: upAxisCorrection | Đổi trục lên Y/Z |
| 1402 | Motion Direction Correction | ✅ | 42: motionDirectionCorrection | Reverse + mirror L/R |
| 1403 | Ground Alignment | ✅ | 42: groundAlignment | Hạ hips để bàn chân thấp nhất chạm đất (đo FK) |
| 1404 | Foot Height Correction | ✅ | 42: footHeightCorrection | = groundAlignment với targetY |
| 1405 | Hand Height Correction | 🟡 | 42: handHeightCorrection | Cộng deltaY vào hand positions — chỉ có tác dụng khi có positions thật |
| 1406 | Hip Alignment | 🟡 | 42: hipAlignment | Căn X/Z hips về tâm — chỉ khi hips có positions; không có thì trả aligned:false |
| 1407 | Shoulder Alignment | ✅ | 42: shoulderAlignment | Đặt rz vai về levelDeg |
| 1408 | Motion Range Adjustment | ✅ | 42: adjustMotionRange | Scale biên độ xoay |
| 1409 | Motion Speed Adjustment | ✅ | 42: adjustMotionSpeed | Scale thời gian/duration |
| 1410 | Motion Intensity Adjustment | ✅ | 42: adjustMotionIntensity | = adjustMotionRange |
| 1411 | Retarget Preview | 🟡 | 42: retargetPreviewData | Pose/vị trí mẫu theo thời gian, không render |
| 1412 | Retarget Comparison | ✅ | 42: compareRetarget | mean/max diff độ giữa clip nguồn và đích |
| 1413 | Retarget Error Detection | ✅ | 42: detectBoneMismatch, detectJointFlip, detectRootDrift | Lỗi map + flip + drift đo được |
| 1414 | Bone Mismatch Detection | ✅ | 42: detectBoneMismatch | Xương core thiếu map + tỉ lệ |
| 1415 | Pose Difference Detection | ✅ | 42: poseDifference, compareRetarget | mean/max diff độ |
| 1416 | Foot Sliding Detection | ✅ | 42: detectFootSliding | Theo khoảng tiếp xúc: độ lệch khỏi điểm đặt chân; Idle 0.13 m, Walk 1.22 m |
| 1417 | Joint Flip Detection | ✅ | 42: detectJointFlip | Chênh > 90° giữa 2 frame kề |
| 1418 | Root Drift Detection | ✅ | 42: detectRootDrift | Độ trôi XZ của hips đầu-cuối |
| 1419 | Ground Contact Analysis | ✅ | 42: groundContactAnalysis | Tỉ lệ frame chạm đất từng chân |
| 1420 | Motion Quality Score | ✅ | 42: motionQualityScore | 0–100, công thức ghi trong code; Idle 89.4, Walk 64.5, clip lỗi 48.4 (đo thật) |
| 1421 | Automatic Correction | ✅ | 42: autoCorrectRetarget | Kẹp góc khớp + ground alignment |
| 1422 | Manual Correction | ✅ | 42: manualCorrectRetarget | Ghi đè rotation theo `{bone, frame, rotDeg}` |
| 1423 | Retarget Cleanup | ✅ | 42: cleanupRetarget | Xoá frame trùng lặp |
| 1424 | Retarget Baking | ✅ | 42: bakeRetarget | Resample đều theo fps |
| 1425 | Retarget Export | ✅ | 42: exportRetarget | JSON dữ liệu; format khác dẫn sang module 39 |
| 1426 | Video Import | 🟡 | 37: importVideoFile, parseVideoMetadata | Khung metadata + file input; decode thật cần trình duyệt + MediaPipe |
| 1427 | MP4 Import | 🟡 | 37: parseVideoMetadata format=mp4 | Chỉ metadata, không decode trong node |
| 1428 | MOV Import | 🟡 | 37: parseVideoMetadata format=mov | Chỉ metadata |
| 1429 | WEBM Import | 🟡 | 37: parseVideoMetadata format=webm | Chỉ metadata |
| 1430 | Image Sequence Import | 🟡 | 37: importImageSequence | Danh sách frame mô tả; decode ảnh cần trình duyệt |
| 1431 | Camera Input | 🟡 | 37: describeCameraInput kind=camera | Cần trình duyệt (getUserMedia); node trả available:false |
| 1432 | Webcam Input | 🟡 | 37: describeCameraInput kind=webcam | Như 1431 |
| 1433 | Multiple Camera Input | 🟡 | 37: describeCameraInput kind=multi-camera | Như 1431, số camera là tham số |
| 1434 | Motion Capture Reference | 🟡 | 37: importVideoFile + mocapStatus | Video làm reference; motion thật qua MediaPipe ở trình duyệt |
| 1435 | Video Trimming | 🟡 | 37: trimVideo | Trim mức metadata (khoảng frame); cắt video thật cần trình duyệt |
| 1436 | Frame Extraction | 🟡 | 37: extractFrames | Liệt kê frame (index + timecode); trích pixel thật cần trình duyệt |
| 1437 | FPS Detection | 🟡 | 37: detectFps | Từ metadata; không có fps thì báo rõ, không đoán |
| 1438 | Timecode Detection | 🟡 | 37: detectTimecode, frameToTimecode | Tính timecode HH:MM:SS:FF từ frame/fps |
| 1439 | Video Synchronization | 🟡 | 37: syncVideoAudio | Offset metadata; sync mẫu thật cần trình duyệt |
| 1440 | Audio Synchronization | 🟡 | 37: syncVideoAudio | Xem 1439 |
| 1441 | Human Detection | 🟡 | 37: detectHumans | Chọn người bbox lớn nhất từ kết quả pose; MediaPipe Pose mặc định 1 người |
| 1442 | Body Pose Detection | 🟡 | 37: buildMediaPipeConfig, mapMediaPipeToRig | Khung + map 33 landmark; chạy được khi CDN MediaPipe nạp được ở trình duyệt |
| 1443 | 2D Keypoint Detection | 🟡 | 37: mapMediaPipeToRig | Keypoint 2D từ landmark MediaPipe |
| 1444 | 3D Keypoint Estimation | 🟡 | 37: reconstruct3D | Từ 2D + chiều cao ước tính; z = 0 (không depth thật) |
| 1445 | Joint Tracking | 🟡 | 37: mapMediaPipeToRig joints | Vị trí khớp theo frame |
| 1446 | Hand Tracking | 🟡 | 37: mapMediaPipeToRig hand_L/R (wrist) | Từ landmark wrist; không có tracking ngón tay riêng |
| 1447 | Finger Tracking | 🟡 | 37: mapMediaPipeToRig (pinky/index/thumb) | Landmark ngón có trong 33 điểm nhưng độ tin cậy thấp, không có model tay riêng |
| 1448 | Face Tracking | 🟡 | 37: mapMediaPipeToRig (nose/eye/ear/mouth) | Landmark mặt có trong 33 điểm; không có face mesh |
| 1449 | Eye Tracking | 🟡 | 37: mapMediaPipeToRig (eye landmarks) | Chỉ vị trí mắt 2D, không có hướng nhìn |
| 1450 | Shoulder Tracking | 🟡 | 37: mapMediaPipeToRig shoulder_L/R | Từ landmark shoulder |
| 1451 | Hip Tracking | 🟡 | 37: mapMediaPipeToRig hips | Trung bình 2 hip |
| 1452 | Knee Tracking | 🟡 | 37: mapMediaPipeToRig upperLeg (knee) | Từ landmark knee |
| 1453 | Foot Tracking | 🟡 | 37: mapMediaPipeToRig foot (ankle) | Từ landmark ankle/heel/foot_index |
| 1454 | Body Orientation | 🟡 | 37: mapMediaPipeToRig (shoulder/hip line) | Hướng thân suy từ đường vai/hông |
| 1455 | Root Position Tracking | 🟡 | 37: mapMediaPipeToRig hips + recoverRootMotion | Hips theo frame |
| 1456 | Occlusion Detection | 🟡 | 37: mapMediaPipeToRig occluded, analyzePoseConfidence | visibility < 0.5 = che khuất |
| 1457 | Missing Joint Recovery | 🟡 | 37: recoverMissingJoints | Nội suy khớp thiếu, tối đa gap 5 frame |
| 1458 | Pose Confidence Analysis | 🟡 | 37: analyzePoseConfidence | mean/min confidence + xương yếu |
| 1459 | Multi-Person Tracking | 🟡 | 37: detectHumans | Chọn người lớn nhất; MediaPipe Pose mặc định 1 người |
| 1460 | Temporal Pose Consistency | 🟡 | 37: checkTemporalConsistency | Phát hiện nhảy vọt > ngưỡng giữa 2 frame |
| 1461 | 2D to 3D Motion Reconstruction | 🟡 | 37: reconstruct3D | Toán hình học + chiều cao ước tính; sai số tỉ lệ ghi trong kết quả |
| 1462 | Camera Calibration | 🟡 | 37: calibrateCamera | f ước tính từ FOV khi không có calibration thật |
| 1463 | World Coordinate Recovery | 🟡 | 37: reconstruct3D | Toạ độ thế giới ước tính (gốc tại tâm ảnh, z = 0) |
| 1464 | Floor Plane Detection | 🟡 | 37: detectFloorPlane | Mặt đất = min y ankle/heel, normal [0,1,0] |
| 1465 | Ground Contact Detection | 🟡 | 37: groundContactFromJoints | Chân chạm khi y <= groundY + eps |
| 1466 | Motion Trajectory | 🟡 | 37: motionTrajectory | Quãng đường + điểm đầu/cuối của 1 khớp |
| 1467 | Motion Smoothing | 🟡 | 37: smoothMocapFrames | Trung bình trượt trên frame mocap |
| 1468 | Jitter Removal | 🟡 | 37: removeJitter | Giữ frame trước khi dao động < ngưỡng |
| 1469 | Pose Filtering | 🟡 | 37: filterPose | Áp hàm lọc lên từng khớp |
| 1470 | Joint Correction | 🟡 | 37: correctJoints | Cộng offset vào khớp theo frame |
| 1471 | Foot Locking | 🟡 | 37: lockFoot | Khoá x/z chân khi chạm đất |
| 1472 | Hand Locking | 🟡 | 37: lockHand | Khoá tay khi bước di chuyển < ngưỡng |
| 1473 | Root Motion Recovery | 🟡 | 37: recoverRootMotion | Dịch chuyển hips đầu-cuối + path |
| 1474 | Motion Interpolation | 🟡 | 37: interpolateMissingFrames | Điền frame thiếu theo fps |
| 1475 | Missing Frame Recovery | 🟡 | 37: interpolateMissingFrames, recoverMissingJoints | Xem 1474 + 1457 |
| 1476 | Motion Completion | 🟡 | 37: completeMotion | Ngoại suy tuyến tính vận tốc cuối |
| 1477 | Motion Prediction | 🟡 | 37: predictMotion | = completeMotion, ghi rõ là ngoại suy, không phải model |
| 1478 | Motion Segmentation | 🟡 | 37: segmentMotion | Cắt đoạn theo vận tốc hips (đứng yên/di chuyển) |
| 1479 | Motion Classification | 🟡 | 37: classifyMotion | Phân loại theo luật tốc độ/biên độ (idle/walk/run/gesture) |
| 1480 | Motion Retargeting | 🟡 | 37: retargetMocapFrames; 42: retargetSkeleton | Đổi tên khớp theo mapping; retarget clip thuần qua module 19 khi có deps |
| 1481 | Text to Animation | 🟡 | 37: textToAnimation, analyzePrompt | Chọn clip PROCEDURAL theo từ khoá + tham số — KHÔNG phải model AI |
| 1482 | Video to Animation | ❌ | 37: videoToAnimation | Cần model/backend — hàm trả `available:false` |
| 1483 | Image to Animation | ❌ | 37: imageToAnimation | Cần model/backend — hàm trả `available:false` |
| 1484 | Pose to Animation | ❌ | 37: poseToAnimationByModel | Cần model/backend — hàm trả `available:false` (map landmark -> rig dữ liệu thì có ở 1442) |
| 1485 | Motion to Motion | ❌ | 37: motionToMotion | Cần model style transfer — hàm trả `available:false` |
| 1486 | Prompt to Pose | 🟡 | 37: promptToPose | Từ khoá -> clip procedural + tham số |
| 1487 | Prompt to Action | 🟡 | 37: promptToAction | Xem 1486 |
| 1488 | Prompt to Gesture | 🟡 | 37: promptToGesture | Xem 1486 |
| 1489 | Prompt to Martial Arts | 🟡 | 37: promptToMartialArts | Xem 1486 |
| 1490 | Prompt to Fighting | 🟡 | 37: promptToFighting | Xem 1486 |
| 1491 | Prompt to Dancing | 🟡 | 37: promptToDancing | Xem 1486 (clip Dance chưa có builder 13–17 nên chỉ trả lựa chọn) |
| 1492 | Prompt to Running | 🟡 | 37: promptToRunning | Ép clip Run; test prompt "chạy" -> Run |
| 1493 | Prompt to Walking | 🟡 | 37: promptToWalking | Ép clip Walk |
| 1494 | Prompt to Jumping | 🟡 | 37: promptToJumping | Ép clip Jump |
| 1495 | Prompt to Weapon Attack | 🟡 | 37: promptToWeaponAttack | Ép clip Attack + weapon=true |
| 1496 | Prompt to Sword Combo | 🟡 | 37: promptToSwordCombo | Clip Slash + weapon + combo=true |
| 1497 | Prompt to Idle | 🟡 | 37: promptToIdle | Ép clip Idle |
| 1498 | Prompt to Death Animation | 🟡 | 37: promptToDeath | Ép clip Death |
| 1499 | Prompt to Dodge | 🟡 | 37: promptToDodge | Clip Jump + dodge=true |
| 1500 | Prompt to Custom Motion | 🟡 | 37: promptToCustom | Từ khoá -> clip procedural gần nhất + unmatchedKeywords |

| 1501 | Missing Root Bone | ✅ | 42: validateSkeleton checks.missing_root | Thiếu hips = lỗi |
| 1502 | Missing Pelvis Bone | ✅ | 42: validateSkeleton checks.missing_pelvis | Thiếu hips = lỗi |
| 1503 | Missing Spine Bones | ✅ | 42: validateSkeleton checks.missing_spine | Thiếu spine = lỗi |
| 1504 | Missing Head Bone | ✅ | 42: validateSkeleton checks.missing_head | Thiếu head = lỗi |
| 1505 | Missing Arm Bones | ✅ | 42: validateSkeleton checks.missing_arm | Thiếu upperArm_L/R = lỗi |
| 1506 | Missing Leg Bones | ✅ | 42: validateSkeleton checks.missing_leg | Thiếu upperLeg_L/R = lỗi |
| 1507 | Invalid Bone Parent | ✅ | 42: validateSkeleton checks.invalidParents | Parent không tồn tại = lỗi |
| 1508 | Broken Bone Chain | ✅ | 42: validateSkeleton checks.brokenChains | Chuỗi không về root = lỗi |
| 1509 | Duplicate Bone Names | ✅ | 42: validateSkeleton checks.duplicateNames | Tên trùng = lỗi |
| 1510 | Incorrect Bone Orientation | ✅ | 42: validateSkeleton checks.badOrientation | Roll > 180° = cảnh báo |
| 1511 | Incorrect Bone Roll | ✅ | 42: validateSkeleton checks.badOrientation | Xem 1510 |
| 1512 | Zero-Length Bone | ✅ | 42: validateSkeleton checks.zeroLength | lengthM <= 0 = lỗi |
| 1513 | Disconnected Bone | ✅ | 42: validateSkeleton checks.brokenChains | Xem 1508 |
| 1514 | Invalid Bone Hierarchy | ✅ | 42: validateSkeleton checks.invalidHierarchy | Tổng số lỗi parent + chuỗi gãy |
| 1515 | Symmetry Mismatch | ✅ | 42: validateSkeleton checks.symmetryMismatch | Thiếu _L/_R đối ứng = cảnh báo |
| 1516 | Bone Naming Errors | ✅ | 42: validateSkeleton checks.namingErrors | Tên sai quy ước `[A-Za-z][A-Za-z0-9_]*` |
| 1517 | Missing IK Target | ✅ | 42: validateSkeleton checks.missingIkTargets | Chain thiếu effector = cảnh báo |
| 1518 | Missing Pole Vector | ✅ | 42: validateSkeleton checks.missingIkTargets; validateIkFk | Chain thiếu pole = cảnh báo |
| 1519 | Missing Control Bone | ✅ | 42: validateSkeleton checks.missingControls | Thiếu hips/head = cảnh báo |
| 1520 | Skeleton Validation Report | ✅ | 42: validateSkeleton, buildValidationReport | `{ok, errors, warnings, checks, summary}` |
| 1521 | IK Target Validation | ✅ | 42: validateIkFk checks.ikChains | Chain thiếu root/mid/end/effector = lỗi |
| 1522 | Pole Vector Validation | ✅ | 42: validateIkFk `hasPole` | Thiếu pole = cảnh báo |
| 1523 | IK Chain Validation | ✅ | 42: validateIkFk checks.ikChains | Xem 1521 |
| 1524 | IK Reachability Check | 🟡 | 42: validateIkFk checks.ikChains[].reachable | Chỉ ghi trạng thái; kiểm reachability thật cần solver module 09 qua deps |
| 1525 | IK Solver Failure Detection | 🟡 | 42: validateIkFk `{deps.solveTwoBone}` | Cần solver qua tham số; không có thì không kết luận được |
| 1526 | Joint Limit Validation | ✅ | 42: validateIkFk (pose) | Vượt hinge maxDeg = lỗi |
| 1527 | FK Hierarchy Validation | ✅ | 42: validateIkFk checks.fkHierarchyOk | Kiểm xương chain có trong profile |
| 1528 | IK/FK Snap Validation | 🟡 | 42: validateIkFk | Không có hàm snap riêng; kiểm gián tiếp qua pose pop/flip |
| 1529 | Pose Pop Detection | 🟡 | 42: validateIkFk + detectJointFlip | Chỉ phát hiện gián tiếp qua flip/gián đoạn; không có đo pop riêng |
| 1530 | Elbow Flip Detection | ✅ | 42: validateIkFk (gập ngược minDeg) | Khuỷu gập ngược giới hạn = lỗi |
| 1531 | Knee Flip Detection | ✅ | 42: validateIkFk (gập ngược minDeg) | Gối gập ngược giới hạn = lỗi |
| 1532 | Twist Error Detection | ✅ | 42: validateIkFk (off-axis > 15°) | Xoắn lệch trục bản lề = lỗi |
| 1533 | Chain Stretch Detection | 🟡 | 42: — | Không đo độ giãn chain (cần độ dài xương theo frame) |
| 1534 | End Effector Drift Detection | 🟡 | 42: detectRootDrift (cho root) | Drift đo ở root; drift riêng của end-effector chưa có hàm |
| 1535 | IK/FK Report | ✅ | 42: validateIkFk, buildValidationReport | `{ok, errors, warnings, checks}` |
| 1536 | Missing Vertex Weights | ✅ | 42: validateSkin checks.missingWeights | Đỉnh 0 influence = lỗi; cần weightData qua tham số |
| 1537 | Invalid Vertex Groups | ✅ | 42: validateSkin checks.invalidGroups | Influence trỏ xương không có trong profile = lỗi |
| 1538 | Zero Weight Vertices | ✅ | 42: validateSkin checks.zeroWeight | Tổng weight = 0 = lỗi |
| 1539 | Excessive Bone Influences | ✅ | 42: validateSkin checks.excessiveInfluences | Vượt maxInfluences (mặc định 4) = lỗi |
| 1540 | Weight Normalization Errors | ✅ | 42: validateSkin checks.normalizationErrors | Tổng weight ≠ 1 (±0.01) = lỗi |
| 1541 | Weight Symmetry Errors | ✅ | 42: validateSkin mirrorPairs | Lệch tổng weight cặp mirror > 0.05 = cảnh báo |
| 1542 | Weight Distribution Errors | 🟡 | 42: validateSkin | Chỉ kiểm tổng/số lượng; phân bố không gian trên mesh chưa kiểm được |
| 1543 | Skinning Matrix Errors | 🟡 | 42: validateSkin | Không có matrix data — kiểm gián tiếp qua weight |
| 1544 | Bind Pose Errors | 🟡 | 42: validateSkin | Không có bind pose data trong schema thuần |
| 1545 | Mesh Deformation Errors | 🟡 | 42: validateSkin deformationPoses | Kiểm góc cực đoan (> 120°) trên pose test do caller đưa; không đo mesh thật |
| 1546 | Joint Collapse Detection | 🟡 | 42: validateSkin deformationPoses | Như 1545 — không có mesh để đo collapse thật |
| 1547 | Shoulder Deformation Test | 🟡 | 42: validateSkin deformationPoses.shoulder | Pose test qua tham số, kiểm góc cực đoan |
| 1548 | Elbow Deformation Test | 🟡 | 42: validateSkin deformationPoses.elbow | Xem 1547 |
| 1549 | Knee Deformation Test | 🟡 | 42: validateSkin deformationPoses.knee | Xem 1547 |
| 1550 | Skinning Validation Report | ✅ | 42: validateSkin, buildValidationReport | `{ok, errors, warnings, checks}`; không có weightData thì trả available:false |
| 1551 | Missing Animation Frames | ✅ | 42: validateAnimationExtended checks.missingFrames | Thiếu mẫu so với duration*fps+1 = cảnh báo |
| 1552 | Invalid Keyframes | ✅ | 42: validateAnimationExtended checks.invalidKeyframes | Giá trị không số / times không tăng = lỗi |
| 1553 | Broken Animation Channels | ✅ | 42: validateAnimationExtended checks.brokenChannels | Track không có times = lỗi |
| 1554 | Root Motion Errors | ✅ | 42: validateAnimationExtended checks.rootDriftM | Root drift > 0.5 m = cảnh báo |
| 1555 | Animation Loop Errors | ✅ | 42: validateAnimationExtended checks.loopErrorDeg | Clip lặp lệch đầu-cuối > 2° = cảnh báo |
| 1556 | Foot Sliding Errors | ✅ | 42: validateAnimationExtended checks.footSlideM | Trượt chân (42: detectFootSliding) = cảnh báo |
| 1557 | Ground Contact Errors | ✅ | 42: validateAnimationExtended checks.floatingRatio | Lơ lửng > 50% frame = cảnh báo |
| 1558 | Rotation Discontinuity | ✅ | 42: validateAnimationExtended checks.rotationDiscontinuity | Flip > 90° giữa 2 frame = lỗi |
| 1559 | Quaternion Discontinuity | ✅ | 42: validateAnimationExtended (flip detection) | Cùng phép đo flip; không có track quaternion riêng trong schema thuần |
| 1560 | Animation Clip Validation | ✅ | 42: validateAnimationExtended + deps.validateClip | Gộp kiểm mở rộng + module 20 |
| 1561 | FPS Consistency Check | ✅ | 42: validateAnimationExtended checks.fps | Ghi fps clip; lệch số mẫu so với fps = cảnh báo (1551) |
| 1562 | Animation Range Check | ✅ | 42: validateAnimationExtended | Kiểm times trong [0, duration], loop error, range mẫu |
| 1563 | Motion Retarget Errors | ✅ | 42: validateAnimationExtended + deps.validateClip | Lỗi từ module 20 sau retarget được gộp vào errors |
| 1564 | Animation Export Errors | ✅ | 39: validateExport | Kiểm payload JSON/GLB/BVH trước xuất |
| 1565 | Animation Validation Report | ✅ | 42: validateAnimationExtended, buildValidationReport | `{ok, errors, warnings, checks}` |
| 1976 | New Rig Project | ✅ | 38: createProject | Project mới từ template (blank/human-anim/monster/quadruped/mocap) |
| 1977 | Open Rig Project | ✅ | 38: openProject | Parse + validate JSON project |
| 1978 | Save Rig Project | ✅ | 38: saveProject | Serialize JSON trong bộ nhớ phiên; không lưu server/localStorage |
| 1979 | Save As | ✅ | 38: saveProjectAs | Clone project với id + tên mới |
| 1980 | Duplicate Project | ✅ | 38: duplicateProject | Clone + history `duplicate` |
| 1981 | Project Templates | ✅ | 38: listProjectTemplates, PROJECT_TEMPLATES | 5 template |
| 1982 | Character Asset Library | ✅ | 38: createAssetLibrary, addAsset category=character | Asset `{id,name,tags,category,version,data}` |
| 1983 | Skeleton Asset Library | ✅ | 38: addAsset category=skeleton | Xem 1982 |
| 1984 | IK Rig Library | ✅ | 38: addAsset category=ik | Xem 1982 |
| 1985 | FK Rig Library | ✅ | 38: addAsset category=fk | Xem 1982 |
| 1986 | Weight Preset Library | ✅ | 38: addAsset category=weight-preset | Xem 1982 |
| 1987 | Pose Library | ✅ | 38: addAsset category=pose | Xem 1982 |
| 1988 | Animation Library | ✅ | 38: addAsset category=animation | Xem 1982 |
| 1989 | Retarget Profile Library | ✅ | 38: addAsset category=retarget-profile | Xem 1982 |
| 1990 | Facial Preset Library | ✅ | 38: addAsset category=facial | Xem 1982 (preset dữ liệu, không có xương mặt) |
| 1991 | Controller Shape Library | ✅ | 38: addAsset category=controller-shape | Xem 1982 |
| 1992 | Bone Naming Presets | ✅ | 38: addAsset category=bone-naming | Xem 1982 |
| 1993 | Rig Configuration Presets | ✅ | 38: addAsset category=rig-config | Xem 1982 |
| 1994 | Asset Search | ✅ | 38: searchAssets | Theo tên/tag/category |
| 1995 | Asset Preview | ✅ | 38: previewAsset | Tóm tắt dữ liệu (số xương/track); không ảnh |
| 1996 | Asset Metadata | ✅ | 38: assetMetadata | id/name/category/tags/version/timestamps/dataBytes |
| 1997 | Asset Tags | ✅ | 38: tags trên asset | Mảng tags, search theo tag |
| 1998 | Asset Categories | ✅ | 38: ASSET_CATEGORIES, listAssetsByCategory | 12 category |
| 1999 | Asset Versioning | ✅ | 38: updateAsset (version += 1) | Tăng version khi sửa |
| 2000 | Project History | ✅ | 38: getProjectHistory, logProjectHistory | create/save-as/duplicate + action tự ghi |
| 2001 | GLB | ✅ | 39: exportGlbViaDeps (deps module 21) | GLB binary thật qua GLTFExporter của caller; thiếu deps trả available:false |
| 2002 | GLTF | 🟡 | 39: exportGltfConfig | Chỉ cấu hình — GLTF JSON cần exporter binary:false ở caller (module 21 ép binary:true) |
| 2003 | FBX | 🟡 | 39: buildFbxIntermediate | Dữ liệu trung gian JSON + cần Blender (addon module 25) để ghi FBX binary thật; KHÔNG ✅ binary |
| 2004 | BVH | ✅ | 39: buildBvhText | BVH TEXT thật từ profile + clip (HIERARCHY + MOTION); test Frames: 37 |
| 2005 | OBJ | 🟡 | 39: buildObjIntermediate | Skeleton dạng điểm/đoạn ở rest pose; không có mesh data nên không phải OBJ mesh thật |
| 2006 | Animation JSON | ✅ | 39: exportAnimationJson; 38: serializeAnimation | JSON clip thuần, validate khi load |
| 2007 | Skeleton JSON | ✅ | 39: exportSkeletonJson; 38: serializeSkeleton | JSON profile, validate khi load |
| 2008 | Rig Configuration JSON | ✅ | 39: exportRigConfigJson; 38: serializeRigConfig | JSON config |
| 2009 | Pose JSON | ✅ | 39: exportPoseJson; 38: serializePose | JSON pose, validate khi load |
| 2010 | Weight Data | ✅ | 39: exportWeightJson; 38: serializeWeights | JSON `{vertices:[{influences}]}` |
| 2011 | Animation Clip | ✅ | 39: exportClipData | 1 clip theo config (range/pose); JSON |
| 2012 | Motion Data | ✅ | 39: exportMotionJson; 38: serializeMotion | JSON `{frames}` |
| 2013 | Morph Target Data | 🟡 | 39: exportMorphTargetData | Chỉ refs — schema thuần không có morph data thật |
| 2014 | Character Package | ✅ | 39: exportCharacterPackage | JSON: skeleton + animations + config |
| 2015 | Complete Asset Package | ✅ | 39: exportCompletePackage | JSON: project + library |
| 2016 | Export Selected Character | ✅ | 39: buildExportConfig characters=selected | Cấu hình + validate |
| 2017 | Export All Characters | ✅ | 39: buildExportConfig characters=all | Cấu hình + validate |
| 2018 | Export Mesh | ✅ | 39: buildExportConfig includeMesh | Cờ cấu hình (mesh data do caller đưa) |
| 2019 | Export Skeleton | ✅ | 39: buildExportConfig includeSkeleton; exportSkeletonJson | Cờ + JSON thật |
| 2020 | Export Skinning | ✅ | 39: buildExportConfig includeSkinning | Cờ cấu hình (skin data do caller đưa) |
| 2021 | Export Deformation Bones | ✅ | 39: buildExportConfig includeDeformationBones | Cờ cấu hình |
| 2022 | Export Animation | ✅ | 39: buildExportConfig includeAnimation; exportAnimationJson | Cờ + JSON thật |
| 2023 | Export Multiple Animation Clips | ✅ | 39: exportCharacterPackage (nhiều clip) | Package chứa nhiều animation |
| 2024 | Export Shape Keys | 🟡 | 39: buildExportConfig includeShapeKeys | Cờ cấu hình; cảnh báo: không có morph data nên giá trị trống |
| 2025 | Export Materials | 🟡 | 39: buildExportConfig includeMaterials | Cờ cấu hình; material data do caller đưa (không có trong module thuần) |
| 2026 | Export Textures | 🟡 | 39: buildExportConfig includeTextures | Cờ cấu hình; texture data do caller đưa |
| 2027 | Export Embedded Textures | 🟡 | 39: buildExportConfig embedTextures | Cờ cấu hình + cảnh báo không có texture data |
| 2028 | Export Custom Properties | ✅ | 39: buildExportConfig customProperties | Object tự do trong config |
| 2029 | Export Root Motion | ✅ | 39: buildExportConfig includeRootMotion | Cờ + root motion từ track hips |
| 2030 | Export Selected Animation Range | ✅ | 39: exportClipData `{range}` | Cắt clip theo [start, end] khi xuất |
| 2031 | Export Current Pose | ✅ | 39: buildExportConfig pose=current; exportPoseJson | Cấu hình pose + JSON pose |
| 2032 | Export Rest Pose | ✅ | 39: buildExportConfig pose=rest | Cấu hình pose rest |
| 2033 | Export Unit Scale | ✅ | 39: buildExportConfig unitScale | Hệ số > 0, validate |
| 2034 | Export Coordinate System | ✅ | 39: buildExportConfig upAxis/forwardAxis | Y/Z + +Z/-Z/+X/-X, validate |
| 2035 | Export Compression | 🟡 | 39: buildExportConfig compression | Cấu hình none/draco/meshopt; nén thật cần encoder ngoài |
| 2036 | Mesh Optimization | ✅ | 39: optimizeMeshData | Gộp vertex trùng (weld) |
| 2037 | Vertex Reduction | ✅ | 39: reduceVertices | Lấy mẫu đều — ghi rõ không phải decimation bảo toàn hình dạng |
| 2038 | Index Optimization | ✅ | 39: optimizeIndices | Sắp xếp lại theo thứ tự xuất hiện |
| 2039 | Material Optimization | ✅ | 39: optimizeMaterials | Xoá material trùng (dedupe theo JSON) |
| 2040 | Texture Compression | ❌ | 39: textureCompressionInfo | Cần encoder Basis/KTX2 — hàm trả `available:false` |
| 2041 | Bone Count Optimization | ✅ | 39: optimizeBoneCount | Giữ xương dùng + root, liệt kê xương bỏ |
| 2042 | Unused Bone Removal | ✅ | 39: removeUnusedBones | Xương không có trong clip nào thì bỏ |
| 2043 | Influence Reduction | ✅ | 39: reduceInfluences | Giữ top-N influence + chuẩn hoá lại về 1 |
| 2044 | Weight Optimization | ✅ | 39: optimizeWeights | = reduceInfluences |
| 2045 | Animation Keyframe Reduction | ✅ | 39: reduceKeyframesExport | Bỏ key trên đoạn thẳng, sai số < tol |
| 2046 | Animation Sampling | ✅ | 39: sampleAnimationExport | Resample đều theo fps |
| 2047 | Duplicate Keyframe Removal | ✅ | 39: removeDuplicateKeyframesExport | Xoá key trùng time + value |
| 2048 | Clip Duration Optimization | ✅ | 39: optimizeClipDuration | Cắt đầu/cuối, báo số giây tiết kiệm |
| 2049 | File Size Estimation | ✅ | 39: estimateFileSize | BVH = byte text thật; GLB/JSON = ước tính theo byte JSON + mesh + overhead (ghi rõ) |
| 2050 | Export Validation | ✅ | 39: validateExport, validateExportConfig | Kiểm config + payload trước/sau xuất |
| 2051 | Three.js Pipeline | 🟡 | 39: buildEnginePipeline three.js | Cấu hình (Y-up, +Z, scale 1) + GLB dùng chung; không exporter riêng |
| 2052 | PixiJS Pipeline | 🟡 | 39: buildEnginePipeline pixijs | Cấu hình; PixiJS là 2D — GLB 3D không dùng trực tiếp |
| 2053 | Unity Pipeline | 🟡 | 39: buildEnginePipeline unity | Cấu hình; import GLB qua UniGLTF, rig cần map Humanoid lại trong Unity |
| 2054 | Unreal Engine Pipeline | 🟡 | 39: buildEnginePipeline unreal | Cấu hình (Z-up, +X, scale 100 = cm); không exporter riêng |
| 2055 | Godot Pipeline | 🟡 | 39: buildEnginePipeline godot | Cấu hình + GLB dùng chung |
| 2056 | Babylon.js Pipeline | 🟡 | 39: buildEnginePipeline babylon.js | Cấu hình + GLB dùng chung |
| 2057 | PlayCanvas Pipeline | 🟡 | 39: buildEnginePipeline playcanvas | Cấu hình + GLB dùng chung |
| 2058 | WebGL Pipeline | 🟡 | 39: buildEnginePipeline webgl | Cấu hình + GLB dùng chung |
| 2059 | WebGPU Pipeline | 🟡 | 39: buildEnginePipeline webgpu | Cấu hình + GLB dùng chung |
| 2060 | Spine-Related 2D Asset Pipeline | 🟡 | 39: buildEnginePipeline spine-2d | Cấu hình; Spine là 2D — GLB 3D không dùng được, chỉ ghi cấu hình khi caller đưa dữ liệu Spine |

## Tổng kết

E: ✅ 302 / 🟡 138 / ❌ 5 (tổng 445)

Lưu ý về tổng: các khoảng mục liệt kê trong nhiệm vụ (1206–1565 và
1976–2060) cộng lại là 445 mục, không phải 560 — dòng tổng trên đếm thật từ
445 dòng bảng (đếm bằng script, không thiếu/không thừa mục nào).

## Ghi chú kiểm chứng

- Test nhóm E: `node tests/test-37-43-e.mjs` — 22 passed, 0 failed.
- Harness cũ: `node tests/run-tests.mjs` — 89 passed, 0 failed, 0 skipped.
- Verify-final: `node tests/verify-final.mjs` — 23 passed, 0 failed.
- Điểm chất lượng đo thật (module 42): Idle 89.4 (good), Walk 64.5 (usable —
  Walk procedural tại chỗ quét chân dọc đất, không có ground-contact solver
  ở module 13), clip lỗi (drift + flip) 48.4 (poor).
- Text-to-animation: prompt "đấm kiếm" -> Attack + weapon=true; "chạy" -> Run
  (test thật). Đây là chọn clip procedural theo từ khoá, KHÔNG phải model AI.
- MediaPipe trong node: `buildMediaPipeConfig()` trả `available:false` +
  reason (không có window/document); map 33 landmark vẫn test được trên dữ
  liệu giả.
