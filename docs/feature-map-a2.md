# Bản đồ tính năng A2 — RIGA 2.1 (FK đầy đủ + Pose Editor + IK/FK switching)

- Phạm vi: mục 201–505 (IK/FK) + mục 1161–1205 (Pose Editor).
- Nguồn đối chiếu: `js/riga2/09-ik-solver.js`, `10-ikfk-blend.js`, `11-fk-edit.js`,
  `12-controls.js`, `18-smoothing-secondary.js`, `19-retarget.js`,
  `20-validate-deform.js`, `01-core-state.js`, `02-math-pose.js`,
  `25-blender-addon.py`, `Rigapro.html` + `22-ui-ikfk.js`,
  và module mới `41-fk-pose.js` (1.810 dòng).
- Kiểm chứng chạy thật: `tests/test-41-a2.mjs` 38 passed / 0 failed;
  `tests/run-tests.mjs` 89 passed / 0 failed; `tests/verify-final.mjs` 23 passed / 0 failed.
- Chú thích trạng thái:
  - ✅ = có hàm thuần + đã nối UI/panel hoặc đã có test chạy thật.
  - 🟡 = chỉ có ở mức solver/dữ liệu thuần, chưa gắn viewport/UI, hoặc chỉ làm được
    gián tiếp qua hàm khác (chưa có hàm/API riêng).
  - ❌ = chưa có, hoặc cần mocap/AI, hoặc cần dữ liệu không tồn tại (vd xương ngón tay).
- Quy ước: "solver thuần" = hàm ES module Node, không DOM/three; "chưa gắn viewport" =
  Rigapro.html không có gizmo/kéo-thả cho mục đó (panel chỉ sửa số hoặc bấm nút).

## Mục 201–225 — IK Core Solver

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 201 | IK Solver Engine | ✅ | `09` `solveTwoBone`/`fabrik`/`ccd` + `10` `createIkChain`; Rigapro.html gọi `solveTwoBone` từ panel IK. |
| 202 | Two-Bone IK | ✅ | `09` `solveTwoBone` (định luật cos, clamp reach); harness 09 test reach + clamp. |
| 203 | Three-Bone IK | 🟡 | Không có solver analytic 3-bone riêng; giải được qua `09` `fabrik`/`ccd` đa điểm. |
| 204 | Multi-Bone IK | 🟡 | `09` `fabrik`/`ccd` nhận chuỗi N điểm; solver thuần, chưa gắn viewport. |
| 205 | Full Chain IK | 🟡 | `09` `fabrik`/`ccd` trên toàn chuỗi; chưa có API "full chain" riêng. |
| 206 | Partial Chain IK | 🟡 | Làm được bằng cách truyền tập điểm con cho `fabrik`/`ccd`; chưa có hàm riêng. |
| 207 | CCD IK Solver | ✅ | `09` `ccd`; harness 09 test `ccd()` tới đích. |
| 208 | FABRIK Solver | ✅ | `09` `fabrik`; harness 09 test `fabrik()` tới đích. |
| 209 | Analytical IK | ✅ | `09` `solveTwoBone` (analytic, định luật cos). |
| 210 | Numerical IK | 🟡 | `09` `fabrik`/`ccd` lặp số học; solver thuần, chưa gắn viewport. |
| 211 | Iterative IK | 🟡 | `fabrik`/`ccd` có tham số `iterations`, `tolerance`; chưa có UI chỉnh. |
| 212 | Weighted IK | ❌ | Solver 09 không có trọng số từng khớp; chỉ có `41` `fkChainWeight` cho FK chain. |
| 213 | Multi-Target IK | ❌ | Không có solver nhiều đích. |
| 214 | Hierarchical IK | ❌ | Không có solver phân cấp/ưu tiên; chỉ có cây parent trong profile. |
| 215 | Priority-Based IK | ❌ | Không có cơ chế ưu tiên. |
| 216 | Position-Based IK | 🟡 | `09` `fabrik` (position-based); solver thuần, chưa gắn viewport. |
| 217 | Rotation-Based IK | 🟡 | `09` `ccd` (xoay từng khớp); solver thuần, chưa gắn viewport. |
| 218 | Position + Rotation IK | ❌ | Solver chỉ giải vị trí end effector; hướng xoay effector chưa được giải. |
| 219 | Local Space IK | 🟡 | `41` `poseSpaceConvert` (local↔world); IK giải trong tọa độ caller đưa vào. |
| 220 | World Space IK | 🟡 | `09` `solveTwoBone` nhận tọa độ world; chưa có gizmo world trong viewport. |
| 221 | Parent Space IK | 🟡 | `41` `poseSpaceConvert` qua chuỗi parent; chưa có API space riêng cho IK. |
| 222 | Hybrid IK Solver | ❌ | Không có solver lai analytic + iterative. |
| 223 | Real-Time IK | 🟡 | Rigapro giải theo yêu cầu từ panel; không có vòng lặp giải mỗi frame. |
| 224 | Offline IK Baking | 🟡 | `18` `bakeClip` + `41` `fkBakeAnimation` bake pose thành clip thuần; chưa có bake IK→clip chuyên biệt. |
| 225 | IK Solver Debugger | ❌ | Không có debugger (step-through, hiển thị lỗi); chỉ có `converged`/`error` trả về từ `fabrik`/`ccd`. |

## Mục 226–250 — IK Target Controls

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 226 | Create IK Target | ✅ | `12` `createIkTarget` + `createControlSet` (1 target/chain); panel Rigapro hiển thị. |
| 227 | Delete IK Target | ❌ | Module 12 không có hàm xóa target. |
| 228 | Move IK Target | ✅ | `12` `moveIkTarget`; Rigapro sửa số X/Y/Z trong panel control set. |
| 229 | Rotate IK Target | ❌ | Target chỉ lưu `position`, không có rotation. |
| 230 | Scale IK Target | ❌ | Target không có scale. |
| 231 | Lock IK Target | ❌ | Chỉ có cờ `enabled`; không có lock riêng. |
| 232 | Hide IK Target | ❌ | Không có visibility cho IK target (chỉ `41` `fkControlVisibility` cho FK control). |
| 233 | Duplicate IK Target | ❌ | Không có hàm nhân bản target. |
| 234 | Mirror IK Target | ❌ | Không có mirror target (chỉ `41` `mirrorFkChain` cho FK chain). |
| 235 | Snap IK Target | 🟡 | Snap pose có qua `10` `fkToIk` (tính targetPos từ pose FK); chưa có hàm snap vị trí target riêng. |
| 236 | Reset IK Target | 🟡 | Chưa có hàm reset riêng; workaround là tạo lại control set mới bằng `12` `createControlSet`. |
| 237 | Target Position | ✅ | `12` `createIkTarget` lưu `position`; `moveIkTarget` đổi vị trí. |
| 238 | Target Rotation | ❌ | Target không lưu rotation. |
| 239 | Target Orientation | ❌ | Target không lưu orientation. |
| 240 | Target Offset | ❌ | Target không có trường offset. |
| 241 | Target Distance | ❌ | Chưa có hàm đo/khóa khoảng cách target (chỉ có clamp reach trong `09` `solveTwoBone`). |
| 242 | Target Space | 🟡 | Đổi space ở mức pose qua `41` `poseSpaceConvert`; chưa có space riêng cho target. |
| 243 | Target Influence | ❌ | Không có influence trên target; blend chỉ ở mức pose (`10` `blendIkFk`). |
| 244 | Target Weight | ❌ | Không có weight trên target. |
| 245 | Target Blending | 🟡 | Blend ở mức pose qua `10` `blendIkFk`; chưa có blend riêng cho target. |
| 246 | Target Priority | ❌ | Không có priority trên target. |
| 247 | Target Follow | ❌ | Không có follow/path cho target. |
| 248 | Target Parent | ❌ | Target chỉ lưu tên xương effector, không có parent link. |
| 249 | Target Switching | ❌ | Không có chuyển đổi giữa các target. |
| 250 | Target Animation | 🟡 | Chưa có keyframe cho target; key pose có qua `41` `fkRecordKey`. |

## Mục 251–270 — Pole Vector

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 251 | Create Pole Vector | ✅ | `12` `createPoleTarget` + `createControlSet` (1 pole/chain); panel Rigapro hiển thị. |
| 252 | Delete Pole Vector | ❌ | Module 12 không có hàm xóa pole. |
| 253 | Move Pole Vector | ✅ | `12` `movePoleTarget`; Rigapro sửa số trong panel. |
| 254 | Rotate Pole Vector | ❌ | Pole chỉ lưu `position`, không có rotation. |
| 255 | Pole Angle | 🟡 | Góc khuỷu tính được (`09` `solveTwoBone` trả `elbowAngleDeg`); chưa có API pole-angle riêng. |
| 256 | Pole Direction | 🟡 | `09` `poleDirection` (hàm thuần, dùng nội bộ trong solver); chưa có test riêng/UI. |
| 257 | Pole Distance | ❌ | Chưa có đo/khóa khoảng cách pole. |
| 258 | Pole Offset | ❌ | Pole không có trường offset. |
| 259 | Pole Alignment | 🟡 | `09` `poleDirection` định hướng mặt phẳng gập; chưa có API alignment riêng. |
| 260 | Pole Position Lock | ❌ | Không có lock vị trí pole. |
| 261 | Pole Rotation Lock | ❌ | Không có lock xoay pole. |
| 262 | Auto Pole Placement | 🟡 | `12` `createPoleTarget` lấy mặc định từ `chain.pole` (hoặc sau lưng root); chưa tính auto từ tư thế. |
| 263 | Elbow Pole Control | 🟡 | Pole chain tay có trong profile (`arm_L/R`); điều khiển qua `12` `movePoleTarget` thuần. |
| 264 | Knee Pole Control | 🟡 | Pole chain chân có trong profile (`leg_L/R`); điều khiển qua `12` `movePoleTarget` thuần. |
| 265 | Shoulder Pole Control | ❌ | Không có pole riêng cho vai; pole chỉ ở chain tay/chân/đuôi. |
| 266 | Wrist Pole Control | ❌ | Không có pole riêng cho cổ tay. |
| 267 | Pole Flip Correction | ❌ | Không xử lý flip khi pole đi qua trục root→target. |
| 268 | Pole Vector Reset | 🟡 | Chưa có hàm reset riêng; workaround là tạo lại control set mới bằng `12` `createControlSet`. |
| 269 | Pole Vector Mirror | 🟡 | `41` `mirrorFkChain` mirror pole của chain (đổi dấu x); pole target của module 12 chưa có mirror riêng. |
| 270 | Pole Vector Animation | ❌ | Không có keyframe cho pole. |

## Mục 271–290 — IK Chain Settings

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 271 | Chain Length | ✅ | `10` `createIkChain` + `41` `buildFkChain` tính `lengths` (từ `lengthM`); dùng trong snap. |
| 272 | Chain Root | ✅ | `10` `createIkChain` trả `root` + `rootPos`. |
| 273 | Chain Tip | ✅ | `end`/`effector` trong chain (`10`, `41`). |
| 274 | Chain Start Bone | ✅ | `root` của chain (`10`, `41`). |
| 275 | Chain End Bone | ✅ | `end` của chain (`10`, `41`). |
| 276 | Maximum Iterations | 🟡 | `09` `fabrik`/`ccd` có tham số `iterations`; chưa có UI setting. |
| 277 | Solver Precision | 🟡 | `09` `fabrik`/`ccd` có tham số `tolerance`; chưa có UI setting. |
| 278 | Position Tolerance | 🟡 | Cùng `tolerance` vị trí của `fabrik`/`ccd`; chưa có UI. |
| 279 | Rotation Tolerance | ❌ | `fabrik`/`ccd` chỉ có tolerance vị trí, không có tolerance xoay. |
| 280 | Stretch Enable | ❌ | Không có stretch. |
| 281 | Stretch Amount | ❌ | Không có stretch. |
| 282 | Stretch Limit | ❌ | Không có stretch. |
| 283 | Bone Length Preservation | 🟡 | FABRIK giữ độ dài đoạn theo `lengths` theo cấu trúc thuật toán; chưa có cờ riêng. |
| 284 | Chain Weight | 🟡 | `41` `fkChainWeight` chỉ cho FK chain; IK chain của module 10 chưa có weight. |
| 285 | Chain Influence | ❌ | Không có influence từng chain; chỉ có blend `t` toàn pose. |
| 286 | Chain Priority | ❌ | Không có priority chain. |
| 287 | Chain Lock | 🟡 | Lock ở mức xương FK qua `41` `fkLockBone`; chưa có lock chain IK. |
| 288 | Chain Rotation Lock | 🟡 | `41` `fkLockBone` khóa từng trục xoay của xương FK; chưa có cho chain IK. |
| 289 | Chain Position Lock | ❌ | Lock chỉ khóa xoay, không khóa vị trí. |
| 290 | Chain Scale Control | 🟡 | Scale ở mức pose entry qua `41` `fkBatchTransform` (`scale`); chưa có scale chain. |

## Mục 291–310 — IK Constraints

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 291 | Limit X Rotation | 🟡 | Kẹp Euler thuần qua `41` `fkTransformLimits`/`fkRotationConstraint`; solver IK 09 không tự kẹp. |
| 292 | Limit Y Rotation | 🟡 | Như 291, theo trục y. |
| 293 | Limit Z Rotation | 🟡 | Như 291, theo trục z. |
| 294 | Limit Joint Angle | 🟡 | Hinge limit trong profile + `41` `fkValidatePose`; chỉ kiểm/kẹp ở mức pose, solver không kẹp. |
| 295 | Limit Elbow Angle | 🟡 | Hinge elbow 0–145° trong profile; `41` `fkValidatePose` cờ `hinge-limit`; solver không tự kẹp. |
| 296 | Limit Knee Angle | 🟡 | Hinge knee 0–135°; như 295. |
| 297 | Limit Shoulder Rotation | 🟡 | `minDeg`/`maxDeg` ±120° của xương vai; kẹp qua `41` `fkTransformLimits`. |
| 298 | Limit Hip Rotation | 🟡 | Như 297 cho xương hông (`hips` ±120°). |
| 299 | Limit Wrist Rotation | 🟡 | Hinge wrist ±70°; `41` `fkValidatePose`/`fkTransformLimits`. |
| 300 | Limit Ankle Rotation | 🟡 | Hinge ankle ±45°; như 299. |
| 301 | Limit Twist | 🟡 | `20` `validatePose` + `41` `fkValidatePose` cờ twist > 15°; solver không kẹp twist lúc giải. |
| 302 | Limit Stretch | ❌ | Không có stretch nên không có giới hạn stretch. |
| 303 | Prevent Joint Flip | ❌ | Không có xử lý chống flip khớp. |
| 304 | Prevent Bone Collapse | 🟡 | `09` `solveTwoBone` clamp khoảng cách tối thiểu `|lenA-lenB|`; chưa có cơ chế riêng. |
| 305 | Prevent Overextension | 🟡 | `09` `solveTwoBone` clamp về `maxReach`, trả `reachable:false, clamped:true`. |
| 306 | Preserve Bone Length | 🟡 | FABRIK giữ độ dài đoạn theo `lengths`; chưa có cờ riêng. |
| 307 | Preserve Joint Orientation | ❌ | Không có bảo toàn hướng khớp. |
| 308 | Maintain End Effector | 🟡 | `09` `solveTwoBone` đặt `endPos` đúng target khi reachable. |
| 309 | Maintain Contact | ❌ | Không có ground/contact (xem 326). |
| 310 | Maintain Pole Direction | 🟡 | `09` `solveTwoBone` dùng `poleDirection` để định hướng mặt phẳng gập. |

## Mục 311–340 — Advanced IK

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 311 | Arm IK | ✅ | Chain `arm_L/R` (`03` profile) + snap `10`; test per-limb `test-41-a2.mjs` maxDev ≤ 2°. |
| 312 | Leg IK | ✅ | Chain `leg_L/R` + snap `10`; test per-limb maxDev ≤ 2°. |
| 313 | Spine IK | ❌ | Không có chain spine; FABRIK có thể chạy trên điểm spine nhưng chưa có chain/API. |
| 314 | Hand IK | 🟡 | Tay là effector của chain tay; chưa có chain tay riêng. |
| 315 | Finger IK | ❌ | Profile không có xương ngón tay. |
| 316 | Neck IK | ❌ | Không có chain cổ. |
| 317 | Head IK | ❌ | Không có chain đầu. |
| 318 | Foot IK | 🟡 | Bàn chân là effector của chain chân; chưa có chain chân riêng. |
| 319 | Toe IK | ❌ | Ngón chân không nằm trong chain (effector là `foot`). |
| 320 | Shoulder IK | 🟡 | Vai là root của chain tay; không giải riêng cho vai. |
| 321 | Finger Tip IK | ❌ | Profile không có xương ngón tay. |
| 322 | Multi-Arm IK | 🟡 | Profile monster (`05`) có 2 cặp tay (`arm_L/R`, `arm2_L/R`); giải từng chain, chưa giải đồng thời. |
| 323 | Multi-Leg IK | 🟡 | Profile quadruped (`04`) có 4 chain chân; giải từng chain, chưa giải đồng thời. |
| 324 | Whole Body IK | ❌ | Không có solver toàn thân. |
| 325 | Full Body Interaction IK | ❌ | Không có. |
| 326 | Ground Contact IK | ❌ | Không có ground/contact. |
| 327 | Wall Contact IK | ❌ | Không có. |
| 328 | Object Grabbing IK | ❌ | Không có. |
| 329 | Two-Handed Weapon IK | ❌ | Không có (cần ràng buộc 2 tay cùng lúc). |
| 330 | Foot Planting IK | ❌ | Không có (cần ground contact). |
| 331 | Hand Planting IK | ❌ | Không có. |
| 332 | Reach Target IK | 🟡 | `09` `solveTwoBone` giải target trong tầm với, clamp ngoài tầm; chưa có UI reach. |
| 333 | Look-at Target IK | ❌ | Không có. |
| 334 | Balance-Aware IK | ❌ | Không có. |
| 335 | Motion Capture IK Correction | ❌ | Cần dữ liệu mocap thật; clip hiện tại là procedural, không phải mocap. |
| 336 | Spline IK | ❌ | Không có. |
| 337 | Tail IK | 🟡 | Chain `tail` có trong profile quadruped (`04`) và monster (`05`); addon Blender 25 tạo IK tail; solver web chưa test snap tail. |
| 338 | Tentacle IK | ❌ | Không có. |
| 339 | Rope IK | ❌ | Không có. |
| 340 | Flexible Spine IK | ❌ | Không có. |

## Mục 341–355 — IK Animation

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 341 | IK Target Keyframe | ❌ | `41` `fkRecordKey` chỉ ghi key pose, không ghi key target. |
| 342 | IK Weight Keyframe | ❌ | Không có keyframe cho weight. |
| 343 | Pole Vector Keyframe | ❌ | Không có keyframe cho pole. |
| 344 | IK/FK Transition Keyframe | 🟡 | Blend key được qua bake pose (`41` `fkBakeAnimation`); chưa có keyframe transition chuyên biệt. |
| 345 | IK Animation Baking | 🟡 | `41` `fkBakeAnimation` bake pose (kể cả pose đã snap IK) thành clip thuần; chưa có hàm bake IK→FK riêng. |
| 346 | IK Motion Blending | 🟡 | `10` `blendIkFk` blend pose thuần; chưa nối timeline. |
| 347 | IK Target Follow Path | ❌ | Không có path cho target. |
| 348 | IK Target Recording | ❌ | Không có ghi chuyển động target. |
| 349 | IK Path Editing | ❌ | Không có. |
| 350 | IK Loop Animation | 🟡 | Clip lặp procedural Idle/Walk/Run (`13`, kiểm loop < 2°); loop IK target chưa có. |
| 351 | IK Cleanup | ❌ | Không có dọn key/cleanup. |
| 352 | IK Smoothing | 🟡 | `18` `smoothClip` + `41` `fkSmoothMotion` làm mượt clip đã bake; chưa nối timeline IK. |
| 353 | IK Retarget | 🟡 | `19` `retargetClip` retarget clip thuần; chưa có retarget IK target. |
| 354 | IK Pose Presets | 🟡 | 12 preset pose (`41`) dùng được cho cả 2 mode ở mức pose map; chưa có preset riêng cho IK. |
| 355 | IK Animation Library | ❌ | Library hiện có là pose library (`41`); không phải IK animation library. |

## Mục 356–375 — FK Core

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 356 | FK Solver | 🟡 | FK qua pose map + `41` `poseSpaceConvert`; chưa có hàm forward-kinematics riêng trả world pos. |
| 357 | FK Bone Rotation | ✅ | `11` `rotateBone`; harness 11 test không mutate input. |
| 358 | FK Bone Translation | 🟡 | Đổi `pos` qua `41` `fkBatchTransform`; chưa có hàm `translateBone` riêng. |
| 359 | FK Bone Scaling | 🟡 | `41` `fkBatchTransform` hỗ trợ `scale` (lưu `entry.scale`); chưa có hàm scale riêng. |
| 360 | FK Parent Transform | 🟡 | `41` `poseSpaceConvert` + `fkRotationInheritance` (cha→con qua ma trận). |
| 361 | FK Child Transform | 🟡 | `11` `setBoneLength` dịch cây con theo delta; chưa có API transform con riêng. |
| 362 | FK Hierarchy | 🟡 | Cây parent có trong profile; `41` `buildFkChain` đi theo cây; chưa có API hierarchy riêng. |
| 363 | FK Rotation Propagation | 🟡 | `41` `poseSpaceConvert` cộng dồn xoay cha→con; chưa có hàm propagation riêng. |
| 364 | FK Transform Inheritance | ✅ | `41` `fkRotationInheritance`; test-41 kiểm inherit true/false. |
| 365 | FK Local Transform | ✅ | `41` `poseSpaceConvert` (local→world); test round-trip. |
| 366 | FK World Transform | ✅ | `41` `poseSpaceConvert` (world→local); test round-trip. |
| 367 | FK Global Transform | ✅ | Cùng `41` `poseSpaceConvert` như world transform (global = world ở đây). |
| 368 | FK Pose Control | ✅ | `12` `fkControls` (đủ xương profile) + `41` `fkControlShape` cho từng control. |
| 369 | FK Rest Pose | ✅ | `11` `normalizeTPose` (rot 0, pos từ profile). |
| 370 | FK Pose Reset | ✅ | `11` `normalizeTPose`; preset `T-Pose` (`41`) cũng là reset. |
| 371 | FK Pose Mirror | ✅ | `11` `mirrorPose` + `41` `poseSymmetry`; test mirror 2 lần = gốc. |
| 372 | FK Pose Copy | ✅ | `02` `clonePose` + `41` `loadPose` trả deep copy. |
| 373 | FK Pose Paste | ✅ | `41` `loadPose` (paste pose đã lưu); copy/paste qua library. |
| 374 | FK Pose Duplicate | 🟡 | Nhân bản được qua `savePose` với tên mới; chưa có hàm `duplicatePose` riêng. |
| 375 | FK Pose Library | ✅ | `41` pose library (Map trong bộ nhớ): save/load/list/delete/search; test-41. |

## Mục 376–395 — FK Controllers

Ghi chú chung: controller ở đây là dữ liệu thuần — xương có trong profile human +
`12` `fkControls` + shape qua `41` `fkControlShape`; chưa có controller riêng từng
xương trong viewport (không gizmo kéo từng xương).

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 376 | FK Shoulder Control | 🟡 | Xương `shoulder_L/R` có trong profile + `fkControls`; shape `sphere`. |
| 377 | FK Upper Arm Control | 🟡 | `upperArm_L/R`; shape `circle`. |
| 378 | FK Forearm Control | 🟡 | `lowerArm_L/R`; shape `square`. |
| 379 | FK Wrist Control | 🟡 | `hand_L/R` (khớp cổ tay); shape `arrow`. |
| 380 | FK Hand Control | 🟡 | `hand_L/R`; shape `arrow`. |
| 381 | FK Finger Control | ❌ | Profile không có xương ngón tay. |
| 382 | FK Chest Control | 🟡 | `chest`; shape `square`. |
| 383 | FK Spine Control | 🟡 | `spine`; shape `square`. |
| 384 | FK Neck Control | 🟡 | `neck`; shape `sphere`. |
| 385 | FK Head Control | 🟡 | `head`; shape `sphere`. |
| 386 | FK Hip Control | 🟡 | `hips`; shape `sphere`. |
| 387 | FK Thigh Control | 🟡 | `upperLeg_L/R`; shape `circle`. |
| 388 | FK Knee Control | 🟡 | `lowerLeg_L/R` (khớp gối); shape `square`. |
| 389 | FK Shin Control | 🟡 | `lowerLeg_L/R`; shape `square`. |
| 390 | FK Ankle Control | 🟡 | `foot_L/R` (khớp cổ chân); shape `arrow`. |
| 391 | FK Foot Control | 🟡 | `foot_L/R`; shape `arrow`. |
| 392 | FK Toe Control | 🟡 | `toe_L/R`; shape `circle` (mặc định). |
| 393 | FK Root Control | 🟡 | `hips` là root; chưa có control root riêng ngoài `hips`. |
| 394 | FK Global Control | ❌ | Không có control global riêng; chỉ có root `hips`. |
| 395 | FK Master Control | ❌ | Không có master control. |

## Mục 396–415 — FK Rotation Settings

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 396 | Euler Rotation | ✅ | `41` `eulerToMat`/`matToEulerDeg`/`eulerToQuat`; test round-trip 6 order. |
| 397 | Quaternion Rotation | ✅ | `41` `eulerToQuat`/`quatToEulerDeg`/`quatSlerp`/`quatNormalize`; test round-trip. |
| 398 | Axis Angle Rotation | ✅ | `41` `axisAngleToQuat`/`quatToAxisAngle`; test round-trip 90° quanh Y. |
| 399 | Rotation Order | ✅ | `41` `ROTATION_ORDERS` (XYZ/XZY/YXZ/YZX/ZXY/ZYX); test đủ 6 order. |
| 400 | X Rotation Lock | ✅ | `41` `fkLockBone` khóa trục x; test-41 khóa z (cùng cơ chế trục). |
| 401 | Y Rotation Lock | ✅ | `41` `fkLockBone` khóa trục y (cùng cơ chế). |
| 402 | Z Rotation Lock | ✅ | `41` `fkLockBone` khóa trục z; test-41 khóa z giữ nguyên khi batch rotate. |
| 403 | Rotation Limits | ✅ | `41` `fkTransformLimits` + `fkRotationConstraint`; test kẹp elbow 160→145°. |
| 404 | Rotation Offset | ✅ | `41` `fkRotationOffset` (cộng offset Euler). |
| 405 | Rotation Pivot | 🟡 | `41` `fkRotationPivot` chỉ lưu dữ liệu pivot `{bone: [x,y,z]}`; chưa áp pivot vào phép xoay. |
| 406 | Rotation Inheritance | ✅ | `41` `fkRotationInheritance`; test inherit true/false. |
| 407 | Rotation Influence | ✅ | `41` `fkRotationInfluence` (kéo rot về đích theo 0..1). |
| 408 | Rotation Blending | ✅ | `41` `fkRotationBlend` + `poseBlend`; test blend t=0/0.5/1. |
| 409 | Rotation Interpolation | ✅ | `41` `fkRotationInterpolation` (slerp theo order); test 0→90° giữa = 45°. |
| 410 | Rotation Smoothing | ✅ | `41` `fkRotationSmoothing` (Catmull-Rom trên chuỗi Euler). |
| 411 | Rotation Damping | ✅ | `41` `fkRotationDamping`; test damping 0.5 đi nửa đường. |
| 412 | Rotation Constraint | ✅ | `41` `fkRotationConstraint` (`{axis,minDeg,maxDeg}` hoặc `{min,max}`); test kẹp 160→145°. |
| 413 | Rotation Correction | ✅ | `41` `fkRotationCorrection` (cộng góc hiệu chỉnh). |
| 414 | Gimbal Visualization | ✅ | `41` `gimbalVisualization` + `gimbalCheckEuler` (cảnh báo ry > 80°); test-41. |
| 415 | Rotation Continuity | ✅ | `41` `rotationContinuity` (unwrap tránh nhảy 360°); test 170→-170 thành 190°. |

## Mục 416–435 — FK Advanced

Tất cả trong `41-fk-pose.js`, đều có test trong `tests/test-41-a2.mjs` (38/0).

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 416 | FK Chain Builder | ✅ | `41` `buildFkChain` (từ `profile.ikChains` hoặc từ tên xương gốc). |
| 417 | FK Chain Duplication | ✅ | `41` `duplicateFkChain`. |
| 418 | FK Chain Mirroring | ✅ | `41` `mirrorFkChain` (đổi _L↔_R, pole đổi dấu x; mirror 2 lần = gốc). |
| 419 | FK Chain Reordering | ✅ | `41` `reorderFkChain` (kiểm hoán vị). |
| 420 | FK Chain Weight | ✅ | `41` `fkChainWeight` (số hoặc `{bone: w}` trong [0,1]). |
| 421 | FK Multi-Selection | ✅ | `41` `fkMultiSelect`. |
| 422 | FK Batch Rotation | ✅ | `41` `fkBatchRotate` (weight + lock từng trục). |
| 423 | FK Batch Transform | ✅ | `41` `fkBatchTransform` (rot + pos + scale). |
| 424 | FK Transform Limits | ✅ | `41` `fkTransformLimits` (hinge + twist ≤ 15°). |
| 425 | FK Bone Isolation | ✅ | `41` `fkIsolateBone` (giữ xương + cây con, còn lại rot 0). |
| 426 | FK Bone Locking | ✅ | `41` `fkLockBone` + `fkApplyLocks`. |
| 427 | FK Bone Filtering | ✅ | `41` `fkFilterBones` (string/regex/function/object). |
| 428 | FK Control Shape | ✅ | `41` `fkControlShape` (circle/square/sphere/arrow/cross + color + scale; dữ liệu thuần, không vẽ). |
| 429 | FK Control Visibility | ✅ | `41` `fkControlVisibility`. |
| 430 | FK Animation Recording | ✅ | `41` `fkRecordKey` (ghi key pose tại thời gian t vào clip thuần). |
| 431 | FK Animation Baking | ✅ | `41` `fkBakeAnimation` (keys → clip thuần, đủ mẫu theo fps). |
| 432 | FK Motion Smoothing | ✅ | `41` `fkSmoothMotion` (Catmull-Rom, giữ key đầu/cuối). |
| 433 | FK Motion Retarget | ✅ | `41` `fkRetargetPose` (qua bone map, scale pos theo tỉ lệ chiều cao). |
| 434 | FK Pose Comparison | ✅ | `41` `fkComparePose` (maxDevDeg theo ma trận + diff từng xương). |
| 435 | FK Pose Validation | ✅ | `41` `fkValidatePose` (hinge-limit, twist, gimbal warning). |

## Mục 436–455 — IK/FK Switching

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 436 | IK Mode | ✅ | `01` `setMode(state, 'ik')`; Rigapro panel IK/FK Switch. |
| 437 | FK Mode | ✅ | `01` `setMode(state, 'fk')`; Rigapro panel IK/FK Switch. |
| 438 | IK/FK Toggle | ✅ | `22` `buildIkFkPanel` (`onSwitchIkFk`) + Rigapro `switchMode`; slider + nút trong panel. |
| 439 | IK/FK Blend | ✅ | `10` `blendIkFk` (nội suy Euler theo t); `01` `setIkBlend`. |
| 440 | IK/FK Slider | ✅ | Rigapro `#ws-ikfkBlend` + panel module 22 (range 0..1, step 0.01). |
| 441 | IK/FK Weight | ✅ | `01` `setIkBlend` (t trong [0,1]) + `10` `blendIkFk`. |
| 442 | IK/FK Influence | 🟡 | Influence ở mức xương qua `41` `fkRotationInfluence`; chưa có influence riêng cho switch. |
| 443 | IK/FK Transition | 🟡 | Blend theo t thuần (`10`); chưa có transition theo thời gian/curve trong UI. |
| 444 | IK/FK Snap | ✅ | `10` `ikToFk`/`fkToIk` + nút snap trong Rigapro; test snap maxDev ≤ 2°. |
| 445 | IK/FK Auto Snap | ❌ | Không tự snap khi đổi mode; snap chỉ khi bấm nút. |
| 446 | IK to FK Match | ✅ | `10` `ikToFk` (trả `{pose, maxDeviationDeg}`). |
| 447 | FK to IK Match | ✅ | `10` `fkToIk` (trả `{pose, maxDeviationDeg}`). |
| 448 | IK/FK Pose Matching | ✅ | Snap giữ tư thế (maxDeviationDeg đo bằng ma trận, mục tiêu < 0.5°). |
| 449 | IK/FK Transform Matching | 🟡 | Snap khớp rot/pos qua pose; scale không tham gia khớp. |
| 450 | IK/FK Rotation Matching | ✅ | So lệch xoay bằng ma trận trong `10` `fkToIk` (`rotationDeviationDeg`). |
| 451 | IK/FK Position Matching | ✅ | `09`/`10`: `endPos` đúng target khi reachable. |
| 452 | IK/FK Scale Matching | ❌ | Scale không tham gia snap. |
| 453 | IK/FK Matrix Matching | 🟡 | So sánh qua ma trận trong `10` `fkToIk`; chưa có API matrix-match riêng. |
| 454 | IK/FK Offset Matching | ❌ | Không có offset matching. |
| 455 | IK/FK Continuity | 🟡 | `41` `rotationContinuity` cho Euler; chưa có continuity riêng cho switch. |

## Mục 456–475 — Advanced Switching

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 456 | Smooth IK/FK Transition | 🟡 | Blend `10` + làm mượt `41` `fkSmoothMotion`; chưa có transition mượt theo thời gian trong UI. |
| 457 | Instant IK/FK Transition | 🟡 | Đặt t=0/1 là instant; chưa có nút instant riêng. |
| 458 | Keyframed IK/FK Switch | ❌ | Không có keyframe cho switch. |
| 459 | Animated IK/FK Blend | ❌ | Không có track blend theo thời gian; chỉ blend 1 giá trị t. |
| 460 | Automatic Pole Matching | ❌ | Không tự khớp pole khi switch. |
| 461 | Automatic Target Matching | ❌ | `10` `fkToIk` là snap thủ công (bấm nút), không tự động. |
| 462 | Elbow Position Preservation | 🟡 | Pole giữ mặt phẳng gập trong two-bone solve; chưa có bảo toàn vị trí khuỷu tường minh khi switch. |
| 463 | Knee Position Preservation | 🟡 | Như 462 cho gối. |
| 464 | Hand Position Preservation | ✅ | Snap giữ end effector tại target (`10` `ikToFk`/`fkToIk`, test per-limb). |
| 465 | Foot Position Preservation | ✅ | Như 464 cho bàn chân (effector chain chân). |
| 466 | Wrist Orientation Preservation | 🟡 | Twist quanh trục dọc có thể mất khi snap (ghi rõ trong header module 10); lệch hiện trong maxDeviationDeg. |
| 467 | Ankle Orientation Preservation | 🟡 | Như 466 cho cổ chân. |
| 468 | Maintain World Transform | 🟡 | Giữ world ở mức solver (`41` `poseSpaceConvert` + snap); chưa có maintain tường minh. |
| 469 | Maintain Local Transform | 🟡 | Như 468 ở mức local. |
| 470 | Prevent Pose Pop | 🟡 | Blend theo t giảm pop; chưa có cơ chế chống pop riêng. |
| 471 | Prevent Rotation Pop | 🟡 | `02`/`10` `lerpAngleDeg` đi đường ngắn nhất; chưa có cơ chế riêng. |
| 472 | Prevent Position Pop | 🟡 | Nội suy pos tuyến tính trong `10` `blendIkFk`; chưa có cơ chế riêng. |
| 473 | Prevent Scale Pop | ❌ | Scale không tham gia switch. |
| 474 | Transition Curve | ❌ | Không có curve; blend tuyến tính theo t. |
| 475 | Transition Duration | ❌ | Không có duration cho transition. |

## Mục 476–490 — Per Limb Switching

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 476 | Left Arm IK/FK | ✅ | `41` `perLimbBones` + `ikFkBlendPerLimb` (`arm_L`) + snap `10`; test-41 maxDev ≤ 2°. |
| 477 | Right Arm IK/FK | ✅ | Như 476 cho `arm_R`. |
| 478 | Left Leg IK/FK | ✅ | Như 476 cho `leg_L`. |
| 479 | Right Leg IK/FK | ✅ | Như 476 cho `leg_R`. |
| 480 | Left Hand IK/FK | 🟡 | Tay là effector của chain tay (blend per-limb arm bao gồm tay); chưa có limb tay riêng. |
| 481 | Right Hand IK/FK | 🟡 | Như 480. |
| 482 | Left Foot IK/FK | 🟡 | Chân là effector của chain chân; chưa có limb chân riêng. |
| 483 | Right Foot IK/FK | 🟡 | Như 482. |
| 484 | Finger IK/FK | ❌ | Profile không có xương ngón tay. |
| 485 | Spine IK/FK | ❌ | Không có chain spine. |
| 486 | Neck IK/FK | ❌ | Không có chain cổ. |
| 487 | Tail IK/FK | 🟡 | Chain `tail` có trong profile `04`/`05`; `41` `ikFkBlendPerLimb` dùng được với limb `'tail'`; chưa test snap tail riêng. |
| 488 | Custom Limb IK/FK | 🟡 | `41` `buildFkChain` nhận tên xương bất kỳ → custom limb ở mức FK; IK chain custom chưa có. |
| 489 | Per-Bone IK/FK | 🟡 | Blend từng xương qua `41` `fkRotationInfluence`/`fkRotationBlend`; chưa có switch từng xương. |
| 490 | Global IK/FK | ✅ | `10` `blendIkFk` toàn pose + slider global (`01` `setIkBlend`, Rigapro). |

## Mục 491–505 — IK/FK Animation Tools

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 491 | Bake IK to FK | 🟡 | Bake pose đã snap IK thành clip qua `41` `fkBakeAnimation`; chưa có hàm bake IK→FK chuyên biệt. |
| 492 | Bake FK to IK | 🟡 | Như 491 theo chiều ngược (pose FK → bake); chưa có hàm chuyên biệt. |
| 493 | Bake Both Systems | ❌ | Không có bake cả 2 hệ cùng lúc. |
| 494 | Delete IK Keys | ❌ | Không có xóa key IK. |
| 495 | Delete FK Keys | ❌ | Không có xóa key khỏi clip thuần. |
| 496 | Match Selected Frame | ❌ | Không có timeline/frame để match. |
| 497 | Match Current Pose | 🟡 | Snap pose hiện tại qua `10` `ikToFk`/`fkToIk`; chưa gắn frame. |
| 498 | Match Animation Range | ❌ | Không có match theo khoảng animation. |
| 499 | Match Entire Animation | ❌ | Không có match toàn animation. |
| 500 | Batch IK/FK Conversion | ❌ | Không có chuyển đổi hàng loạt. |
| 501 | IK/FK Pose Library | 🟡 | Pose library `41` ở mức pose; chưa lưu trạng thái IK/FK kèm pose. |
| 502 | IK/FK Animation Presets | ❌ | Preset hiện có là pose, không phải animation. |
| 503 | IK/FK Curve Editor | ❌ | Không có curve editor. |
| 504 | IK/FK Timeline Track | ❌ | Không có track timeline cho IK/FK. |
| 505 | IK/FK Validation | 🟡 | Validate pose/clip thuần (`41` `fkValidatePose`, `20` `validateClip`); chưa có validate riêng cho switch. |

## Mục 1161–1190 — Pose Editor

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 1161 | Pose Mode | 🟡 | Không có mode `'pose'` riêng (`01` `setMode` chỉ nhận `'fk'`/`'ik'`); sửa pose thực hiện ở mode FK. |
| 1162 | Edit Mode | ❌ | Không có mode `'edit'`; chỉ có `'fk'`/`'ik'` (`01`). |
| 1163 | Rest Position | ✅ | `11` `normalizeTPose` (T-pose = rest, rot 0). |
| 1164 | Pose Position | ✅ | Pose map mang `pos` từng xương; `41` `getPosePreset` trả đủ pos từ profile. |
| 1165 | Pose Selection | ✅ | `01` `selectBone` + `41` `fkMultiSelect`. |
| 1166 | Select All Bones | 🟡 | Danh sách đủ xương có qua `12` `fkControls`; chưa có hàm `selectAll` riêng. |
| 1167 | Select Bone Chain | ✅ | `41` `buildFkChain` trả `bones` của chain; chọn theo chain. |
| 1168 | Select Parent | 🟡 | Parent có trong `profile.bones[].parent`; chưa có hàm `selectParent` riêng. |
| 1169 | Select Children | 🟡 | Lọc con qua `41` `fkFilterBones(profile, {parent})`; chưa có hàm `selectChildren` riêng. |
| 1170 | Select Similar Bones | 🟡 | `41` `fkFilterBones` theo side/tên/regex (vd `{side:'L'}`); chưa có hàm riêng. |
| 1171 | Pose Transform | ✅ | `41` `fkBatchTransform`. |
| 1172 | Pose Rotation | ✅ | `11` `rotateBone` + `41` `fkBatchRotate`. |
| 1173 | Pose Translation | ✅ | `41` `fkBatchTransform` (`pos`). |
| 1174 | Pose Scaling | ✅ | `41` `fkBatchTransform` (`scale`, lưu `entry.scale`). |
| 1175 | Pose Reset | ✅ | `11` `normalizeTPose` / preset `T-Pose` (`41`). |
| 1176 | Pose Mirror | ✅ | `11` `mirrorPose` + `41` `poseSymmetry`; test mirror 2 lần = gốc. |
| 1177 | Pose Copy | ✅ | `02` `clonePose` + `41` `loadPose` (deep copy). |
| 1178 | Pose Paste | ✅ | `41` `loadPose` (paste pose đã lưu trong library). |
| 1179 | Pose Duplicate | 🟡 | Nhân bản qua `41` `savePose` với tên mới; chưa có hàm `duplicatePose` riêng. |
| 1180 | Pose Library | ✅ | `41` pose library (Map): save/load/list/delete; test-41. |
| 1181 | Pose Search | ✅ | `41` `poseSearch` (tên/category/tag). |
| 1182 | Pose Thumbnail | ✅ | `41` `poseThumbnail` — dữ liệu mô tả pose (số xương, góc lớn nhất, tay/chân, tóm tắt); KHÔNG phải ảnh. |
| 1183 | Pose Bookmark | ✅ | `41` `poseBookmark`. |
| 1184 | Pose Category | ✅ | `41` `poseSetCategory` (+ `listPoses` lọc category). |
| 1185 | Pose Tag | ✅ | `41` `poseAddTag`/`poseRemoveTag` (+ lọc tag). |
| 1186 | Pose Batch Apply | ✅ | `41` `poseBatchApply` (áp `fn` lên nhiều pose đã lưu). |
| 1187 | Pose Blend | ✅ | `41` `poseBlend`; test t=0/0.5/1. |
| 1188 | Pose Interpolation | ✅ | `41` `poseInterpolation` (nội suy N bước, gồm 2 đầu). |
| 1189 | Pose Comparison | ✅ | `41` `poseCompare` (= `fkComparePose`, maxDevDeg theo ma trận). |
| 1190 | Pose Validation | ✅ | `41` `poseValidate` (= `fkValidatePose`). |

## Mục 1191–1205 — Pose Tools nâng cao

| Mục | Tính năng | Trạng thái | Module/hàm + ghi chú |
|-----|-----------|-----------|----------------------|
| 1191 | Pose Relax | ✅ | `41` `poseRelax` (kéo về rest theo trọng số). |
| 1192 | Pose Breakdown | ✅ | `41` `poseBreakdown` (pose giữa 2 pose). |
| 1193 | Pose Exaggeration | ✅ | `41` `poseExaggerate` (nhân biên độ xoay so với rest). |
| 1194 | Pose Offset | ✅ | `41` `poseOffset` (cộng offset từng xương). |
| 1195 | Pose Stabilization | ✅ | `41` `poseStabilize` (trung bình trượt chuỗi pose, unwrap Euler trước). |
| 1196 | Pose Correction | ✅ | `41` `poseCorrect` (kẹp về hinge limit qua `fkTransformLimits`). |
| 1197 | Pose Space Conversion | ✅ | `41` `poseSpaceConvert` (local↔world); test round-trip sai số < 0.01°. |
| 1198 | Pose Local Adjustment | 🟡 | Điều chỉnh ở mức local qua `41` `poseOffset`/`fkBatchTransform`; chưa phân biệt local/global trong UI. |
| 1199 | Pose Global Adjustment | 🟡 | Đổi sang world (`poseSpaceConvert`) rồi offset; chưa có hàm riêng. |
| 1200 | Pose Transform Lock | ✅ | `41` `fkLockBone` + `fkApplyLocks`. |
| 1201 | Pose Selection Sets | ✅ | `41` `createSelectionSets`/`addSelectionSet`/`getSelectionSet`/`listSelectionSets`/`removeSelectionSet` (Map). |
| 1202 | Pose Hotkeys | ✅ | `41` `poseHotkeys()` — bảng phím tắt dữ liệu (16 phím); UI tự gắn sự kiện. |
| 1203 | Pose Symmetry | ✅ | `41` `poseSymmetry`; test mirror 2 lần = gốc. |
| 1204 | Pose Retiming | ✅ | `41` `poseRetiming` (đổi duration, lấy mẫu lại theo fps). |
| 1205 | Pose Baking | ✅ | `41` `poseBaking` (= `fkBakeAnimation`). |

## Tổng kết

- Phạm vi 201–505 (IK/FK, 305 mục): ✅ 87 / 🟡 118 / ❌ 100.
- Phạm vi 1161–1205 (Pose Editor, 45 mục): ✅ 36 / 🟡 8 / ❌ 1.
- Toàn file (350 mục): ✅ 123 / 🟡 126 / ❌ 101.

A2: ✅ 87 / 🟡 118 / ❌ 100 (tổng 305)

Lưu ý về tổng 305: con số này đếm đúng các mục 201–505 theo yêu cầu; cộng thêm
45 mục Pose Editor 1161–1205 thì toàn file là 350 mục (✅ 123 / 🟡 126 / ❌ 101).
