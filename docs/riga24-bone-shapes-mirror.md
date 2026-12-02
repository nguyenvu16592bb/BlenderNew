# RIGA 2.4 — Bone Shapes + Auto Mirror + Bone theo hướng (module 87–89)

Pha mở rộng ngoài 2.060 mục FEATURE_MAP (FEATURE_MAP giữ nguyên tổng —
pha này ghi riêng ở đây; integrator khác nối vào tab RIGA 2.3 sau).
Ngày: 2026-12-02. Chỉ tạo file mới, không sửa module cũ / Rigapro.html /
FEATURE_MAP / README_RIGA2.md. Không đẩy GitHub.

## File đã viết

| File | Dòng | Vai trò |
|---|---|---|
| `js/riga2/87-bone-shapes.js` | ~470 | Bone shapes (hình hiển thị của xương) |
| `js/riga2/88-auto-mirror.js` | ~640 | Automatic mirror |
| `js/riga2/89-bone-direction.js` | ~640 | Bone theo hướng |
| `tests/test-87-bone-shapes.mjs` | ~230 | Test module 87 (11 check) |
| `tests/test-88-89-mirror-direction.mjs` | ~430 | Test module 88–89 (23 check) |
| `docs/riga24-bone-shapes-mirror.md` | — | File này |

Quy ước chung (như module 27/85/86): hàm thuần, KHÔNG `three`, KHÔNG DOM,
KHÔNG fetch/localStorage; không mutate input (trả bản copy mới); đơn vị
mét, độ, ms; sai thì throw Error rõ ràng (hàm tổng hợp trả
`{ok, errors[]}`).

---

## 1. Module 87 — Bone Shapes (`87-bone-shapes.js`)

### Thư viện shape (13 loại)

`listBoneShapeTypes()` → `box, sphere, capsule, cylinder, cone, torus,
arrow, cross, octahedron, plane, diamond, bone, humanoid`.
Mỗi loại có `geometry` theo quy ước three.js (`BoxGeometry`,
`SphereGeometry`, `CapsuleGeometry`, `CylinderGeometry`, `ConeGeometry`,
`TorusGeometry`, `OctahedronGeometry`, `ArrowGeometry`, `CrossGeometry`,
`PlaneGeometry`, `DiamondGeometry`, `BoneGeometry`, `HumanoidGeometry`)
+ `defaultSize` (m) + mô tả.

Shape là object thuần:
`{type, size:[sx,sy,sz], rotationDeg:[rx,ry,rz], color, opacity, visible, wireframe, params?}`.

### Hàm chính

| Hàm | Làm gì |
|---|---|
| `createBoneShape(type, opts)` | Tạo shape (size số hoặc vec3, rotation, color, opacity kẹp 0..1) |
| `shapeToMeshSpec(shape)` | Mô tả mesh theo quy ước three (`{geometry:{type,args}, material:{color,transparent,opacity,wireframe}, scale, rotationDeg, visible}`) — KHÔNG tạo `THREE.*` thật |
| `shapeMaxSizeM(shape)` / `shapeBoundingRadiusM(shape)` | Chiều lớn nhất / bán kính bao (m) |
| `defaultShapeForRole(role, boneLengthM)` | Shape mặc định theo role |
| `assignShape(shapes, boneName, shape\|type)` | Gán shape vào map `{boneName: shape}` (trả map mới) |
| `assignShapeForBone(skeleton, shapes, boneName, shape?)` | Gán + kiểm tra xương có trong skeleton; mặc định theo role |
| `assignShapesForRoles(skeleton, shapes?)` | Gán mặc định theo role cho mọi xương → `{shapes, assigned, byRole}` |
| `removeShape` / `getShape` / `countShapedBones` | Gỡ / lấy / đếm xương đã gán |
| `setShapeSize` / `scaleShape` / `setShapeRotation` / `setShapeOpacity` / `setShapeColor` / `setShapeVisible` | Chỉnh thuộc tính (trả shape mới) |
| `measureShapes(shapes, skeleton?)` | `{assignedCount, totalBones, coveragePct, visibleCount, hiddenCount, avgSizeM, maxSizeM, byType, byRole?}` |
| `serializeShapes` / `deserializeShapes` | JSON round-trip cho map shapes |
| `saveShapePreset(shapes, name, opts)` / `loadShapePreset(preset)` | Preset object thuần `{name, version:1, shapes, createdAt?}` |
| `presetToJson` / `presetFromJson` | JSON round-trip cho preset |

### Shape theo loại xương (`ROLE_SHAPE_DEFAULTS`)

| Role | Shape | Size | Hiển thị |
|---|---|---|---|
| control | arrow | length × 1,6 | rõ, opacity 1 |
| deform | sphere | length × 0,6 | nhỏ, opacity 0,9 |
| mechanism | box | length × 0,5 | **ẩn** (`visible:false`, opacity 0,15) |
| helper | cross | length × 1,0 | opacity 0,85 |
| master | humanoid | length × 2,0 | rõ |
| root | box | length × 1,8 | rõ |
| bone | octahedron | length × 1,0 | opacity 0,9 |
| end | sphere | length × 0,4 | opacity 0,8 |

### Số đo (test `test-87-bone-shapes.mjs` — 11/11 PASS)

- Thư viện: **13 loại** shape.
- Control (arrow, xương dài 0,28 m) max **0,448 m** > deform (sphere)
  max **0,168 m** — control to gấp ~2,7× deform.
- `assignShapesForRoles` trên skeleton 10 xương: gán **10/10**,
  coverage **100%**, ẩn **1** (mechanism), max size **0,3 m** (spine),
  `byType`: arrow 2, sphere 4 (3 deform + 1 end).
- Preset round-trip: **10 shape, JSON 1.499 ký tự, khớp 100%**
  (`deepEqual` toàn bộ type/size/rotation/color/opacity/visible).
- `shapeToMeshSpec`: Box args = size; Sphere r = sx/2; `transparent`
  đúng khi opacity < 1; Cone args `[r, h, 16]`.

---

## 2. Module 88 — Auto Mirror (`88-auto-mirror.js`)

### Mặt phẳng + nhận dạng tên

- `MIRROR_PLANES`: `YZ` (đảo X — trái/phải, mặc định), `XZ` (đảo Y),
  `XY` (đảo Z).
- `mirrorBoneName(name)` hỗ trợ: hậu tố `_L/_R`, `.L/.R`, `-L/-R`;
  từ `Left/Right` ở cuối hoặc đầu tên (`armLeft`, `LeftLeg`);
  tiền tố `L_/R_`. Không theo quy ước → `{name:null, reason}` rõ ràng.
- `detectMirrorPairs(skeleton)` → `{pairs:[{left,right}], unpaired,
  center}`; `listUnmirrorable(skeleton)` → `[{name, reason}]`.

### Hàm chính

| Hàm | Làm gì |
|---|---|
| `mirrorPosition(pos, plane)` | Đảo tọa độ theo mặt phẳng |
| `mirrorEulerDeg(eulerDeg, plane)` | Gương xoay Euler XYZ: `M' = S·M·S` (S = diag phản xạ). Gương 2 lần về góc (~0 sai số) |
| `mirrorPose(pose, opts)` | Gương pose map: cặp `_L/_R` đổi tên + gương xoay; xương giữa giữ tên; xương lẻ → `skipped` + lý do |
| `mirrorSkeleton(skeleton, opts)` | Gương toàn bộ skeleton (đổi tên, đảo vị trí, gương `rollDeg`, parent đổi theo) → `{ok, skeleton, pairs, unpaired, center, changed, errors}` |
| `previewMirrorSkeleton(skeleton, opts)` | Bản xem trước: như `mirrorSkeleton` + `applied:false` + `summary` (tổng xương / cặp / xương giữa / không gương được). Input không đổi |
| `mirrorClip(clip, opts)` | Gương animation clip từng frame (`rotationsDeg` + `positions`); track lẻ → `skipped` |
| `measureMirrorSymmetry(poseA, poseB, plane, opts)` | So `poseB` với `mirror(poseA)`: `{maxAngleDiffDeg, maxPosDiffMm, meanAngleDiffDeg, meanPosDiffMm, perBone, missing, symmetric}` |
| `mirrorWeights(weights, opts)` | Gương weight: bone-map `{bone: w}` và per-vertex `{vi: {bone: w}}`; giữ nguyên giá trị |
| `mirrorConstraint(constraint, plane)` / `mirrorConstraints(list, plane)` | Gương constraint (đổi tên source/target/bone + đảo targetPos/polePos/position/offset) |
| `mirrorIkChain(chain, plane)` | Gương chuỗi IK: đổi tên root/mid/end/effector + tên chain, đảo pole/target position |
| `mirrorShape(shape, plane)` / `mirrorShapes(shapes, plane)` | Shape của xương mirror tự mirror theo (size giữ nguyên, rotation gương) |
| `verifyBlendPreserved(before, after)` | Kiểm tra IK/FK blend weight sau mirror không đổi (đổi tên chain nếu cần) → `{preserved, maxDelta, details}` |

### Số đo (test `test-88-89-mirror-direction.mjs`, phần 88)

- Skeleton 12 xương: **4 cặp** (`upperArm/lowerArm/hand/upperLeg`),
  **3 xương giữa** (hips/spine/tail), **1 xương lẻ** `wing_L`
  (lý do: `không tìm thấy xương đối xứng 'wing_R'`).
- Gương xoay đơn trục qua YZ: Rx giữ nguyên, Ry/Rz đảo dấu — đúng số.
- Gương Euler 2 lần (YZ/XZ/XY): về góc, sai số **< 0,001°**.
- Gương skeleton 2 lần: vị trí + roll về góc (**sai số < 1e-6 m/°**);
  roll `_L/_R` đổi nhau **10 / −10**.
- Gương clip: sai số đối xứng **góc 0°, vị trí 0 mm**
  (`measureMirrorSymmetry` trên pose đã gương → `symmetric: true`);
  đối chứng pose gốc so với chính nó: lệch góc **> 1°**, lệch vị trí **> 1 mm**
  (`symmetric: false`).
- `previewMirrorSkeleton`: `applied:false`, summary
  `{totalBones:12, mirroredPairs:4, mirroredBones:8, centerBones:3, unmirrorable:1}`.
- `verifyBlendPreserved`: weight giữ nguyên → `preserved:true, maxDelta:0`;
  đổi 1 weight 0,7→0,9 → `preserved:false, maxDelta:0,2`; thiếu chain →
  `preserved:false` + lý do rõ ràng.

---

## 3. Module 89 — Bone theo hướng (`89-bone-direction.js`)

Hướng xương = tới con đầu tiên; không có con thì từ cha tới xương;
không có cả hai thì `[0,1,0]` (quy ước module 27). Aim lưu thêm
`aimDir` (unit vector) trên xương để xương không con vẫn đo được hướng
sau aim.

### Hàm chính

| Hàm | Làm gì |
|---|---|
| `angleBetweenDeg(a, b)` | Góc giữa 2 vector (độ, 0..180) |
| `rotationBetweenVectors(from, to)` | Phép quay nhỏ nhất `{axis, angleDeg}` (xử lý trường hợp ngược nhau 180°) |
| `rotateVecByAxisAngle(v, axis, angleDeg)` | Xoay vector quanh trục (Rodrigues) |
| `boneDirectionOf(skel, bone)` / `boneTailOf(skel, bone)` | Hướng / tail xương (ưu tiên `aimDir`) |
| `aimDirectionResidualDeg(skeleton, boneName, targetPos)` | Đo góc lệch hiện tại tới target (không đổi skeleton) |
| `aimBone(skeleton, boneName, targetPos, opts)` | Aim: xoay toàn bộ cây con quanh HEAD về target; trả `{angleBeforeDeg, angleAfterDeg, axis, angleDeg, movedBones, durationMs}`; `opts.upVector` → tự chỉnh roll thêm |
| `updateAimStep(state, targetPos)` | Cập nhật 1 bước real-time khi kéo target: `{skeleton, residualDeg, angleBeforeDeg, durationMs}` |
| `velocityDirection(posA, posB, dt)` | Hướng di chuyển từ 2 vị trí liên tiếp → `{direction, speedMs, displacementMm}` (đứng yên → `direction:null`) |
| `boneVelocityDirection(worldA, worldB, boneName, dt)` | Như trên cho 1 xương (world pos 2 frame) |
| `alignBoneToGround(skeleton, boneName, groundNormal?)` | Xương theo pháp tuyến mặt đất (mặc định `[0,1,0]`) |
| `alignBoneToGravity(skeleton, boneName)` | Xương theo hướng trọng lực `[0,-1,0]` |
| `autoRollBone(skeleton, boneName, upVector?)` | Roll tự chỉnh theo up-vector → `{rollDeg, residualDeg}`; up song song trục xương → lỗi rõ ràng |
| `sampleCatmullRom(points, t)` | Điểm trên đường cong Catmull-Rom |
| `measureCurveDeviation(positions, curvePoints, samples?)` | Khoảng cách tới đường cong → `{maxDeviationMm, meanDeviationMm, perPoint}` |
| `curveFollowChain(skeleton, chainNames, curvePoints, opts)` | Đặt head chuỗi xương lên đường cong (t = i/(n−1)); xương giữa hướng về xương kế tiếp; trả `{deviationMm:{max,mean}, placed}` |
| `shapeForward(shape)` | Hướng trước của shape (local +Y xoay theo `rotationDeg`) |
| `rotateShapeWithAim(shape, axis, angleDeg)` | Xoay shape theo cùng phép aim để shape vẫn chỉ đúng hướng xương |
| `checkShapeDirectionAfterAim(shape, boneDir)` | Kiểm tra shape sau aim: `{angleDeg, aligned}` (`aligned = angleDeg < 1`) |

### Số đo (test `test-88-89-mirror-direction.mjs`, phần 89)

- **Aim** `upperArm_L` về target: lệch trước **90°** → lệch sau
  **0,000001°** (mục tiêu < 1°); khuỷu vẫn cách vai đúng **0,28 m**;
  chỉ cây con (`lowerArm_L`, `hand_L`) di chuyển; 1 bước aim chạy
  **~0,5–1,4 ms**.
- Aim xương không con (`hand_L`): lệch sau **< 0,001°**, `aimDir` lưu
  đúng hướng target.
- Aim + `upVector`: roll tự chỉnh, `rollResidualDeg < 1°`.
- `updateAimStep` (kéo target 2 bước liên tiếp): residual mỗi bước
  **< 0,001°**, `durationMs` đo thật từng bước (**0,21 ms** / **0,26 ms**
  trong 1 lần chạy; lần chạy khác 0,43 ms / 35,14 ms — lần 2 gồm cả
  `deepCopy` skeleton lớn hơn sau aim, vẫn là số đo thật).
- **Velocity**: di chuyển 0,1 m / 0,5 s → tốc độ **0,2 m/s**,
  displacement **100 mm**; đứng yên → `direction:null, speed 0`.
- **Ground / gravity**: `tail` aim theo pháp tuyến / trọng lực, lệch sau
  **< 0,001°**.
- **Roll**: xương dọc + up `[0,0,1]` → `rollDeg = −90°`, residual
  **< 0,001°**; up song song trục xương → lỗi rõ ràng
  (`upVector song song với trục xương`).
- **Curve follow**: chuỗi 3 xương, lệch trước **1.010,75 mm** → lệch sau
  **0 mm** (max và mean đều < 0,01 mm); head đặt đúng điểm Catmull-Rom
  tại t = 0 / 0,5 / 1; xương con ngoài chain (tip) dịch theo.
- **Shape theo hướng**: shape `arrow` forward mặc định `[0,1,0]`; sau
  aim 90° quanh Z, shape xoay theo → lệch với hướng xương mới
  **< 1°** (`aligned:true`); đối chứng shape chưa xoay lệch đúng **90°**.
  Luồng đầy đủ `aimBone` → lấy `axis/angleDeg` → `rotateShapeWithAim` →
  `checkShapeDirectionAfterAim` với `aimDir`: **< 1°**.

---

## Kết quả test

```
node tests/test-87-bone-shapes.mjs            → 11 passed, 0 failed
node tests/test-88-89-mirror-direction.mjs    → 23 passed, 0 failed
node tests/run-tests.mjs (harness)            → 89 passed, 0 failed, 0 skipped (giữ nguyên)
node tests/verify-final.mjs                   → 23 passed, 0 failed (giữ nguyên)
node --check 3 module mới                     → OK
```

## Giới hạn còn lại

- Shape chỉ là object mô tả + `shapeToMeshSpec` (quy ước three.js),
  **chưa tạo mesh `THREE.*` thật** — UI/renderer (integrator) dùng
  `shapeToMeshSpec` để dựng mesh; chưa kiểm trên trình duyệt thật.
- Euler XYZ mất chính xác gần gimbal lock (|ry| ≈ 90°) khi gương xoay —
  giới hạn của Euler (ghi trong module 88), dùng quaternion khi cần.
- `aimBone` xoay cây con quanh head bằng phép quay rigid: không xử lý
  giới hạn khớp (hinge min/max) hay va chạm — integrator/UI cần kẹp góc
  theo `hinge` của profile nếu muốn.
- `curveFollowChain` đặt head lên đường cong nhưng **không đổi
  `lengthM`** theo khoảng cách giữa các điểm cong — chain dài hơn/ngắn
  hơn đường cong thì xương sẽ chồng/giãn (đo được qua `aimDir`, chưa kẹp).
- `velocityDirection` cần world pos 2 frame do caller cung cấp
  (vd `computeFkWorld` module 68) — module 89 không tự tích lũy FK.
- Chưa nối UI: chưa sửa `Rigapro.html` / `FEATURE_MAP.md` (theo ràng buộc
  — integrator khác nối sau). Chưa kiểm trên điện thoại thật / Pages.
