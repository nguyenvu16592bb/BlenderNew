# RIGA 2.0 — CONTRACT CHUNG (bắt buộc cho mọi module)

Mục tiêu: viết tiếp RIGA 1.0 theo hướng IK/FK, chỉnh xương, animation procedural cho
human / quadruped / monster / non-human. Repo BlenderNew trống (chỉ README), RIGA 1.0
đã đọc tại ~/workspace/blendernew-review/riga1/riga1_studio/ (riga1.js 799 dòng,
Three.js r187, demo rig rigid-segment ~20 xương, import/export GLB, ghi keyframe).
KHÔNG sửa file riga1 gốc. Làm việc chỉ trong ~/workspace/blendernew-rig-v2/.

## Quy ước toàn cục
- ES module, mỗi file 1 trách nhiệm, header ghi rõ làm gì + giới hạn thật.
- KHÔNG import DOM ở module thuần (01–11, 13–21, 24-data, 26). UI chỉ ở 22, 23.
- KHÔNG import 'three' ở module thuần. Chỉ 21-export-glb.js và 24-demo-rigs.js
  được import three (21 đổi clip thuần -> THREE.AnimationClip; 24 build demo THREE).
- Không side-effect ở top-level. Không fetch, không localStorage, không push GitHub.
- Đơn vị: mét, độ (degrees) cho Euler, radian chỉ trong hàm math nội bộ.
- Tên xương: `hips, spine, chest, neck, head, shoulder_L/R, upperArm_L/R,
  lowerArm_L/R, hand_L/R, upperLeg_L/R, lowerLeg_L/R, foot_L/R, toe_L/R,
  tail_1..n, wing_L/R, horn_L/R, ear_L/R, jaw`. Hậu tố `_L`/`_R`, giữa là `_C` hoặc không hậu tố.
- Vector = mảng `[x, y, z]`; quaternion = `[x, y, z, w]`; Euler = `[rx, ry, rz]` độ, thứ tự XYZ.
- Ghi rõ "procedural" cho mọi clip tự sinh — KHÔNG gọi là mocap.
- Demo rig là rigid-segment như riga1 demo — KHÔNG giả vờ là skinned/weight thật.

## Schema PROFILE (03–06, dùng chung)
```js
{
  id: 'human', kind: 'human'|'quadruped'|'monster'|'nonhuman',
  label: 'Human', heightM: 1.8, legCount: 2, armCount: 2,
  bones: [{ name, parent: null|'hips', pos: [x,y,z], rollDeg: 0,
            hingeAxis: 'x'|'z'|null, minDeg: -120, maxDeg: 120,
            lengthM: 0.3, side: 'L'|'R'|'C' }],
  hinge: { elbow: {axis:'z', minDeg:0, maxDeg:145}, knee:{axis:'x',minDeg:0,maxDeg:135},
           wrist:{axis:'x',minDeg:-70,maxDeg:70}, ankle:{axis:'x',minDeg:-45,maxDeg:45} },
  proportions: { headRatio: 0.13, armRatio: 0.44, legRatio: 0.53, torsoRatio: 0.30 },
  ikChains: { arm_L: {root:'shoulder_L', mid:'upperArm_L', end:'lowerArm_L',
              effector:'hand_L', pole:[x,y,z]}, leg_L: {...}, tail: {...} },
  clips: ['Idle','Walk','Run','Attack','Jump','Hurt','Death']
}
```
- Mỗi profile export: `export const PROFILE = {...}` + `export function getProfile(){return PROFILE}`
  + `export function boneMap(){...}` (name -> bone) + `export function validateProfile(){...}`
  trả `{ok, errors[]}` (tên trùng, parent thiếu, độ dài <= 0).
- Tọa độ: Y lên, nhân vật quay mặt +Z, gốc tại mặt đất (hips.y ≈ legLength). T-pose: tay ngang 90°.

## Schema CLIP thuần (13–17, dùng chung)
```js
buildClip(profile, {fps:30}) => {
  name: 'Walk', duration: 1.2, fps: 30, procedural: true,
  tracks: { boneName: { times: [0, 0.033, ...],
                        rotationsDeg: [[rx,ry,rz], ...],
                        positions: [[x,y,z], ...] } } // positions chỉ khi bone có root motion
}
```
- Mọi clip: times tăng dần, bắt đầu 0, đủ số mẫu = round(duration*fps)+1,
  rotationsDeg là mảng số hữu hạn. Loop được: mẫu cuối ≈ mẫu đầu (sai lệch < 2°)
  với clip lặp (Idle/Walk/Run). Clip 1 lần (Attack/Jump/Death) không cần loop.
- Mỗi clip module export ít nhất `buildXxxClip(profile, opts)` cho từng clip của nó
  + `export const CLIPS = {Idle: buildIdleClip, ...}` + `export function listClips(){return Object.keys(CLIPS)}`.
- Smoothing (18) export `catmullRomSmooth(values, times, opts)`, `bakeClip(clip, fps)`,
  `addSecondaryMotion(clip, profile, {tailLag, earLag})` — trễ pha đuôi/tai/sừng.

## Schema IK (09–10)
- `solveTwoBone(rootPos, midPos, endPos, targetPos, polePos, lenA, lenB)` =>
  `{midPos, endPos, reachable, clamped, elbowAngleDeg}` (toán thuần, mảng số).
- `fabrik(points, target, lengths, iterations)` và `ccd(points, target, ...)` tương tự.
- `ikToFk(chain, ikTarget)` / `fkToIk(...)` ở 10: snap không lệch tư thế — hàm trả
  `{pose, maxDeviationDeg}`; blend `blendIkFk(fkPose, ikPose, t)` nội suy Euler theo t 0..1.
- 11-fk-edit export: `setBoneRoll`, `setBoneLength`, `renameBone`, `mirrorPose`,
  `normalizeTPose(profile)`, `rotateBone(pose, bone, eulerDeg)` — làm việc trên
  pose map `{boneName: {rotDeg:[...], pos:[...]}}`, không mutate input (trả bản copy).

## Schema MEASURE / VALIDATE (07, 20)
- 07 export `measureLandmarks(meshBounds)` với meshBounds =
  `{min:[x,y,z], max:[x,y,z], parts:{head:{min,max}, torso:{...}, arm_L:{...}, leg_L:{...}}}`
  => `{heightM, shoulderY, hipY, landmarks:{...}, warnings[]}`.
- 20 export `jointAngleDeg(p0,p1,p2)`, `hingeTwistDeg(...)`, `travelDistance(positions)`,
  `validateClip(clip, profile)` => `{ok, flags:[{bone, frame, kind, value, limit}], wristTravelM, footTravelM}`.
  Quy tắc: travel cổ tay/bàn chân ≈ 0 trên clip phải cử động tay/chân = FAIL (limb-dead),
  góc khuỷu/gối vượt hinge limit = flag, twist > 15° = flag.

## Schema RETARGET (19) / EXPORT (21)
- 19 export `buildBoneMap(sourceProfile, targetProfile)` => `{map:{srcName: dstName}, unmappedSrc[], unmappedDst[]}`,
  `retargetClip(clip, sourceProfile, targetProfile)` => clip thuần theo tên xương đích,
  `checkLeftRight(map)` => `{swapped: [], ok}`.
- 21 export `plainClipToThreeClip(THREE, clip)` và `exportGlb(THREE, GLTFExporter, root, clips)`.
  21 nhận THREE/Exporter qua tham số, không import cứng ngoài `import * as THREE from 'three'`
  cho kiểu AnimationClip (chấp nhận được; node --check chỉ kiểm syntax).

## Kiểm tra trước khi báo xong (mỗi builder)
- `node --check <từng file .js>` phải PASS. File .py: `python3 -m py_compile`.
- Chạy được test của nhóm mình (nếu có) và ghi số PASS/FAIL thật vào báo cáo.
- Không bịa số đo. File nào FAIL thì nói FAIL.
