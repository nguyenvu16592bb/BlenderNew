# RIGA 2.4 — IK/FK MỞ RỘNG (ngoài 2.060 mục)

Pha mở rộng IK/FK theo yêu cầu "2060 đầu mục tiếp IK FK nhiều nhất có thể".
**FEATURE_MAP 2.060 giữ nguyên tổng** — pha này ghi riêng ở đây + tab RIGA 2.3
(integrator nối sau). Không sửa `Rigapro.html`, `FEATURE_MAP.md`,
`README_RIGA2.md`; không sửa module cũ nào (68/70 không cần đổi — chỉ thêm
hàm mới, không đổi chữ ký/hành vi cũ). Không đẩy GitHub.

Chạy test: `node tests/test-76-ik-solvers.mjs`, `node tests/test-77-fk.mjs`,
`node tests/test-78-79-match-measure.mjs` (Node-only, không browser, không three).

## Kết quả test

| File test | Pass / Fail |
|---|---|
| `tests/test-76-ik-solvers.mjs` | 26 / 0 |
| `tests/test-77-fk.mjs` | 17 / 0 |
| `tests/test-78-79-match-measure.mjs` | 22 / 0 |
| **Tổng mới** | **65 / 0** |

Hồi quy liên quan (không sửa file của chúng, chỉ chạy lại để chắc không ảnh
hưởng): `test-68-69-23.mjs` 49/0, `test-44-47-a.mjs` 50/0,
`test-70-limits.mjs` 34/0. `node --check` OK cả 7 file mới.

## 1. Module 76 — `js/riga2/76-ik-solvers.js` (1.045 dòng, 9 solver)

Standalone, không import (như 09/68). Mọi solver trả sai số end-effector (mm)
+ số vòng lặp + góc khớp (độ). Fixture đo: tay rest HUMAN
(vai [-0.23,1.41,0] → khuyu → cổ tay → bàn tay [-0.99,1.41,0],
đoạn [0.30, 0.28, 0.18] m), target [-0.5, 1.1, 0.3].

| # | Solver / hàm | Số đo thật |
|---|---|---|
| 1 | CCD có giới hạn — `solveCcdLimited` | Target trong tầm: **err 0,202 mm, 9 vòng**, góc trong 128,7°/102,1°, maxBend 77,9°. Target ngoài tầm: converged=false, reachable=false, err 7.317 mm. Cap gap 60°: maxBend = 60,0°, limited 89 lần, err 102,5 mm (báo không tới được thật). |
| 2 | FABRIK + giới hạn góc + twist — `solveFabrikTwistLimited` | Pole gần hướng gập: **err 0,798 mm**, twist −55,7° → **−45°** (đúng cap), limited=true. Pole ngược hướng: twist 97,1° → **30,0°** (cap 30°). Cap gap 40°: maxBend ≤ 40,5° (cap là cam kết cứng — vòng FABRIK sau cap không được phá cap nữa). |
| 3 | Jacobian DLS — `solveJacobianDls` | Target trong tầm: **err 0,252 mm, 10 vòng**, góc khớp 2,0°/73,5°/48,3°, damping 0,1. Target gần thẳng hàng (9,4 mm dưới max reach): err 0,417 mm, 31 vòng, converge. **Giới hạn thật:** target sau lưng [0.5,1.41,0] (tới được, cần xoay ~180°) → kẹt cực tiểu địa phương, **err 630,3 mm sau 50 vòng**, converged=false — dùng FABRIK/CCD cho case này. |
| 4 | Three-bone analytic — `solveThreeBone` | Target trong tầm: **err 0,000 mm** (giải tích), 69 ứng viên quét, elbow 73,0°, wrist 154,1°, **midBend 25,9°** (≈ preferred 25° ±5°), độ dài 3 đoạn giữ tuyệt đối. Target ngoài tầm: clamped=true, err = khoảng vượt (>1000 mm). |
| 5 | Full-body IK liên kết khớp chung — `solveFullBodyIk` | 5 chain (spine + 2 chân + 2 tay): **maxErr 0,744 mm**, allConverged, balanced, shift 0, 1 pass. Hips lệch 0,22 m: **shift 29,881 mm** về trong đa giác hỗ trợ, balanced=true, maxErr 1,026 mm. Khác 47.solveWholeBodyIk (chain độc lập, root ghim): ở đây hips là root CHUNG của spine + 2 chân, vai dịch theo chest, giải lại toàn bộ mỗi pass. Vai chỉ dịch theo chest (translation, `shoulderMode:'translate'`). |
| 6 | IK ngón tay 3 đốt — `solveFingerChain3` | Target +Y: **err 0,225 mm, 8 vòng**, curl 1,5°/45,9°/74,0°, spread 0°. Target −Y đối xứng: curl âm đối xứng (±0,5°), err 0,225 mm. Target ngoài tầm: reachable=false, err 410 mm. (Target khó −Y+Z: spread chạm cap 30°, err 8,6 mm — báo thật, không ép converge.) |
| 7 | Spline IK 2 target — `solveSplineIk2Target` | End tới được: **err 0,219 mm**, drift 0 mm, curveErr 13,6 mm (đánh đổi cong/dịch), overflow 9,8 mm (chain dài hơn đường cong — khớp tràn theo tiếp tuyến, không throw). `prioritize:'bend'`: maxBend = 30,0° (đúng cap), err 3,871 mm. |
| 8 | Look-at phân bổ theo chuỗi — `solveLookAtChainIk` | Góc nhỏ: **residual 0°**, không clamp, pitch −11,2° ×3. Góc lớn 104° (vượt cap 90°): clamped=true, residual ≈ 14°. Yaw sang phải (chain nghiêng): **residual 0°, tổng yaw 73,3°** (43,2°/19,4°/10,7°). |
| 9 | Balance IK lặp trên root — `solveBalanceRootIk` | Hips lệch 0,22 m: **balanced=true, shift 29,881 mm, 2 vòng, chân err 0,903 mm**. Đã cân bằng sẵn: shift 0, 1 vòng. Khác 47.solveBalanceIk (dịch hips 1 lần, không giải lại chân): ở đây lặp dịch + giải lại chân tới khi COM vào đa giác. COM trên biên đa giác (±1e-6 m) vẫn tính là trong. |

`SOLVER_IDS_76` liệt kê 9 id để integrator/UI dùng.

### Bug thật bắt được khi đo (đã sửa trong 76)
- **Three-bone:** hướng gập dùng cho two-bone con phải vuông góc với trục
  root→P2 (không phải root→target) — bản đầu |P1−root| = 0,3302 m thay vì
  0,30 m.
- **FABRIK-twist:** vòng FABRIK sau cap gập lại quá cap (maxBend 78,9° dù cap
  40°) — đã thêm cap cuối cùng (không giải lại sau đó).
- **Look-at:** pitch sai dấu (xoay quanh lateral phải dùng −pitch); yaw đo
  trên hướng joint→tip cho ra 0 sai (forward thẳng đứng có XZ = 0) — đã
  chuyển sang axis-angle + đo yaw/pitch trên đoạn cuối.
- **Finger:** curl tích lũy chỉ cho 1 chiều — target −Y không bao giờ tới
  được; đã cho 2 chiều [−max, +max].
- **Spline:** đường cong ngắn hơn chain thì throw — đã đổi thành tràn theo
  tiếp tuyến + `overflowMm`; FABRIK làm thẳng chain — đã ưu tiên target
  (`prioritize:'target'` mặc định) / giữ cap (`prioritize:'bend'`).
- **Balance:** COM hạ cánh đúng biên đa giác bị ray-casting tính là ngoài —
  đã chấp nhận biên ±1e-6 m.

## 2. Module 77 — `js/riga2/77-fk-extended.js` (455 dòng, FK mở rộng)

Pose model như 68 (local Euler XYZ, `R = Rz·Ry·Rx`).

| Công cụ / hàm | Số đo thật |
|---|---|
| Pose layers — `createPoseLayer` / `applyPoseLayers` | Add w=1: −60° + −30° = **−90°**; w=0,5: **−75°**; subtract: −60° − −30° = **−30°**; 2 lớp: 170°+30°−10° = **−170°** (wrap đúng); scale w=0,5: 2^0,5 = **1,4142**. Lớp có `bones` riêng thì xương khác giữ nguyên. |
| Mirror FK chọn lọc — `mirrorFkPoseSelective` / `mirrorFkPose` | Mirror qua matrix chính xác (M·R·M): [0,0,−60] → **[0,0,60]**; [0,45,0] → [0,−45,0]; **[30,0,0] → [30,0,0]** (Rx bất biến — xoay quanh pháp tuyến mặt mirror); [10,20,30] → [10,−20,−30]. Mirror 2 lần về gốc **< 1e-6°**. Xương trung tâm (hips) vào `skippedBones`. |
| Copy/paste pose đối xứng — `copyPoseSide` / `pastePoseSideMirrored` | Copy L (2 xương) → paste sang R: upperArm_R [0,0,60], lowerArm_R [0,0,40], `pastedBones` = 2. |
| FK bake thành clip — `bakeFkPosesToClip` | 3 frame → clip 3 frame, track đủ dài, hips có positions; đầu=cuối → **loopError 0°, loopClosed=true**; lệch 30° → loopError **30°**, loopClosed=false. |
| FK isolation — `isolateFkChain` / `mergeIsolatedEdit` | Tách arm_L: isolated 2 xương, locked = hips + upperArm_R; merge sửa upperArm_L → −90° được ghép, xương khóa giữ nguyên; xương khóa lọt vào isolated thì vào `ignoredBones`. |
| FK slow-in/out — `fkEasePose` / `fkEasePoseSequence` / `retimeClipWithEase` | 7 easing, giá trị đúng bảng: smoothstep(0,25)=0,15625, easeInQuad(0,5)=0,25, easeOutBack(0,5)=1,0877 (overshoot). t=0,5: smoothstep → −45°, easeInQuad → **−22,5°** (slow-in thật). Retime easeInQuad: đầu/cuối giống gốc tuyệt đối (`startEndExact=true`), giữa lệch **22,5°**. |

## 3. Module 78 — `js/riga2/78-ikfk-match.js` (281 dòng, match theo khớp)

Import từ 68 (`computeFkWorld`, `snapIkToFk`, `snapFkToIk`, …). **Không đổi
chữ ký/hành vi cũ của 68.**

| Công cụ / hàm | Số đo thật |
|---|---|
| Blend theo từng khớp — `blendIkFkPerJoint` | w=0 giữ FK, w=1 lấy IK, w=0,5 → **−45°** (giữa 0° và −90°); từng khớp có t riêng (vai 0,5 + khuỷu 1); xương không có weight giữ FK; weight ngoài [0,1] throw. `blendIkFkPerJointMeasured`: w=0,5 lệch hướng **45°** so với IK đủ, endErr 352,07 mm; w=1 lệch 0° / 0 mm. |
| Snap IK→FK đo theo xương — `snapIkToFkMeasured` | Pole auto-match: **maxDirDev 0°, maxPosErr 0 mm** (per-bone 2 xương lowerArm_L/hand_L, đều < 0,01). Pole cố định sai hướng: **inputDev 27,55°** (pose gốc vs snap) — đồng hồ không kẹt ở 0; inputEndErr = 0 là đúng (tay giữ nguyên tại target, chỉ khuỷu xoay). |
| Snap FK→IK đo round-trip — `snapFkToIkMeasured` | **roundTripDev < 0,01°, roundTripErr < 0,01 mm**. |
| Blend theo khoảng cách — `blendWeightFromDistance` | 0 mm → 0; 5 mm → 0; 50 mm → 1; 27,5 mm → **0,5**; 16,25 mm → 0,15625 (smoothstep). |
| Auto-switch theo ngưỡng — `autoSwitchByDistance` | FK + target xa **652,84 mm** (> enter 20 mm) → IK, switched, target = vị trí FK. IK + target sát 0 mm (< exit 5 mm) → FK. Dist **10 mm** (giữa 5 và 20) → **không đổi mode cả 2 chiều** (hysteresis chống flap). `autoSwitchAllByDistance`: 4 chain target xa → cả 4 sang IK, maxDist > 100 mm. |

## 4. Module 79 — `js/riga2/79-ikfk-measure.js` (393 dòng, đo + preset)

Import từ 68 (`computeFkWorld`, `normalizeChainSpec`) và 09 (`solveTwoBone`).

| Công cụ / hàm | Số đo thật |
|---|---|
| Reachability — `measureChainReachability` | arm_L: **maxReach 0,46 m, minReach 0,10 m, 320/576 mẫu tới được (55,56%)**, vùng chết trong 128 + ngoài 128 mẫu. 4 chain: **1475/2304 = 64,02%**; chân maxReach 0,84 m. Lưu ý: bán kính đúng = maxReach nhạy với float (hướng Fibonacci không dài đúng 1) — test dùng radiiFrac tránh biên 1,0. |
| Góc khớp realtime — `measureJointAngles` | Rest: elbow **180°**, bend 0°, wrist 0°. Bent arm: elbow **140°** (180−40), wrist 0°. Bent leg: knee **143,21°** / bend 36,79° — không phải 150° vì foot_L có offset [0,−0,42,+0,05] (bàn chân lệch +0,05 m về trước). `measureJointAnglesAlongPath`: 3 pose → min elbow 140°, max 180°, maxBend 40°. |
| Cảnh báo — `checkOverextension` / `checkFlip` / `checkChainWarnings` | Target [5,5,5]: overextension **7.814,6 mm, severity 1**. Rest (elbow 180°): nearStraight, severity > 0. Gập khuỷu 150° > max 145°: limitViolated. Bent bình thường: 0 cảnh báo, severity 0. Flip gối đổi hướng: **poleAngle 179,77°, severity 0,997** (gập khuỷu tay đối xứng chỉ lệch pole ~29° — không phải flip). Gom cảnh báo: flip + overextension, severity = max = 1. |
| Preset IK — `createIkPreset` / `serializeIkPreset` / `parseIkPreset` / `applyIkPreset` / `ikPresetRoundTrip` | Preset 2 target + weights + solver `fabrik`: **round-trip khớp 100%** (targets/weights/solver/name/poleDistance/meta); apply ra ikState dạng 68 (targets + weights + solver). Solver lạ, weight ngoài [0,1], JSON hỏng, thiếu target → throw. **Không localStorage** (object thuần + JSON string). |

## File đã viết (chỉ 8 file, không chạm file khác)

```
js/riga2/76-ik-solvers.js        (1.045 dòng, 9 solver)
js/riga2/77-fk-extended.js       (455 dòng)
js/riga2/78-ikfk-match.js        (281 dòng)
js/riga2/79-ikfk-measure.js      (393 dòng)
tests/test-76-ik-solvers.mjs     (26 test)
tests/test-77-fk.mjs             (17 test)
tests/test-78-79-match-measure.mjs (22 test)
docs/riga24-ikfk-expansion.md    (file này)
```

Probe/scratch: `~/workspace/.shot-riga24-ikfk/` (`probe-76.mjs`,
`probe-76b.mjs`, `probe-76c.mjs`, `probe-flip.mjs`).

## Giới hạn còn lại (cho integrator / vòng sau)

- **Chưa có UI:** các hàm đo 79 (`measureJointAnglesAlongPath`,
  `checkChainWarnings`) và auto-switch 78 là hàm thuần — integrator nối vào
  panel/tab RIGA 2.3 và sự kiện kéo target sau.
- **Chưa kiểm trình duyệt thật / điện thoại:** chỉ test Node (toán thuần).
  Cần kiểm trên Rigapro.html live sau khi integrator nối (không chạy probe
  lên bản Rigapro.html đang sửa — dùng bản copy riêng nếu cần).
- **DLS kẹt cực tiểu địa phương** (target sau lưng, err 630 mm) — UI nên
  fallback sang FABRIK/CCD khi DLS báo `converged:false`.
- **Full-body:** vai chỉ dịch theo chest (không xoay theo spine);
  `solveFullBodyIk` chưa xử lý tay/chân chạm đất (xem thêm module 47/51).
- **Spline:** `prioritize:'target'` mặc định có thể cho maxBend vượt cap
  (báo qua `bendCapped:false`); muốn giữ cap thì dùng `prioritize:'bend'`.
- **Reachability:** quét hình cầu Fibonacci quanh root cố định — chưa tính
  root di động (hips dịch khi đi) hay chướng ngại vật.
- **Không nối vào `tests/run-tests.mjs` / `tests/26-tests.js`** (ngoài phạm vi
  file được phép sửa) — integrator thêm 3 file test mới vào runner nếu muốn
  chạy chung với harness 89/0.
