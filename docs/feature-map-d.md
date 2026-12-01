# RIGA 2.1 — Bản đồ tính năng nhóm D (Creature / Weapon-Prop / Secondary Motion)

Đối chiếu mục 1636–1845 trong RIGA 1.0 PRO MASTER FEATURE LIST với code nhóm D
vòng 2.1 (`js/riga2/34-creature-rigs.js`, `35-weapon-prop.js`, `36-secondary-motion.js`).

- ✅ = có đủ: profile/xương + IK chain/hàm + clip (đo được bằng test).
- 🟡 = có dữ liệu/hàm nhưng giới hạn thật (không vật lý thật / không mesh /
  chỉ là cờ dữ liệu / chưa có builder riêng).
- ❌ = chưa có gì.
- Mọi clip đều là clip thuần procedural theo CONTRACT.md (không phải mocap).

## 1636–1660 — Quadruped

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1636 | Quadruped Skeleton | ✅ | 34 `QUADRUPED_EXTENDED_PROFILE` | 32 xương: thân ngang, 4 chân, đuôi, tai, hàm |
| 1637 | Four-Leg IK | ✅ | 34 `ikChains` leg_FL/FR/BL/BR | 4 chuỗi IK 2-bone + pole |
| 1638 | Front Leg IK | ✅ | 34 `ikChains.leg_FL`, `leg_FR` | root chest, effector frontFoot |
| 1639 | Hind Leg IK | ✅ | 34 `ikChains.leg_BL`, `leg_BR` | root hips, effector hindFoot |
| 1640 | Front Leg FK | ✅ | 34 `frontUpperLeg_*` / `frontLowerLeg_*` + `buildCreatureWalkClip` | FK = keyframe trực tiếp xương; không có control FK riêng |
| 1641 | Hind Leg FK | ✅ | 34 `hindUpperLeg_*` / `hindLowerLeg_*` + clip Walk | như 1640 |
| 1642 | Paw Controls | ✅ | 34 `frontFoot_*` / `hindFoot_*` | foot = paw control, có track riêng trong clip |
| 1643 | Toe Controls | ✅ | 34 `frontToe_*` / `hindToe_*` | con của paw |
| 1644 | Claw Controls | ✅ | 34 `frontClaw_*` / `hindClaw_*` | con của toe |
| 1645 | Hip Control | ✅ | 34 `hips` + track positions trong Walk/Gallop | bob + root motion |
| 1646 | Shoulder Control | ✅ | 34 `chest` (vai trước gắn chest) + `ikChains` root chest | không có xương shoulder riêng cho quadruped |
| 1647 | Back Spine | ✅ | 34 `spine` + `chest`, clip gập–duỗi | Gallop spine ±10° |
| 1648 | Tail Root | ✅ | 34 `tailRoot` (con hips) | gốc chuỗi đuôi |
| 1649 | Tail IK | ✅ | 34 `ikChains.tail` (root tailRoot → tail_3) | |
| 1650 | Tail FK | ✅ | 34 `tail_1..3` + `simulateSecondaryMotion` (36) | keyframe + lò xo trễ pha |
| 1651 | Tail Spline IK | ✅ | 34 `solveSplineIk(boneLengths, controlPoints)` | đặt xương dọc đường cong Catmull-Rom |
| 1652 | Neck IK | ✅ | 34 `ikChains.neck` (chest → head) | |
| 1653 | Neck FK | ✅ | 34 `neck` + track trong Walk/Gallop | |
| 1654 | Head Control | ✅ | 34 `head` + track trong clip | |
| 1655 | Ear Controls | ✅ | 34 `ear_L` / `ear_R` | xương riêng, chờ secondary (module 18 style) |
| 1656 | Jaw Controls | ✅ | 34 `jaw` (hinge x, −30°..5°) | |
| 1657 | Walk Cycle Rig | ✅ | 34 `buildCreatureWalkClip` | 1.4 s, lặp, loop err 0° |
| 1658 | Run Cycle Rig | 🟡 | 34 `buildCreatureGallopClip` | chưa có builder Run riêng; Gallop (phi) dùng làm run nhanh; `profile.clips` có tên 'Run' |
| 1659 | Gallop Rig | ✅ | 34 `buildCreatureGallopClip` | 1.0 s, lặp, pha bay, loop err 0° |
| 1660 | Quadruped Ground Contact | 🟡 | 34 pha chân `WALK_PHASE` / `GALLOP_PHASE` | pha chân theo chu kỳ; KHÔNG có ground-contact solver — chân có thể trượt/xuyên đất nhẹ |

## 1661–1680 — Dragon

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1661 | Dragon Body Rig | ✅ | 34 `DRAGON_PROFILE` | 50 xương, cao 4.2 m, sải cánh 7 m |
| 1662 | Dragon Wing Rig | ✅ | 34 `wingRoot_*` / `wingArm_*` / `wingFore_*` + `ikChains.wing_*` | 2 khớp cánh + pole |
| 1663 | Wing Membrane Bones | ✅ | 34 `wingMembrane_*_1..3` | con của arm/fore/finger, vươn về sau–xuống |
| 1664 | Wing Finger Bones | ✅ | 34 `wingFinger_*_1..3` | chuỗi 3 đốt từ wingFore |
| 1665 | Wing IK | ✅ | 34 `ikChains.wing_L` / `wing_R` | effector wingFinger_1 |
| 1666 | Wing FK | ✅ | 34 clip Flap/Takeoff/Landing keyframe trực tiếp wingArm/Fore/Tip | |
| 1667 | Wing Fold Controls | ✅ | 34 `hinge.wingFold` + `buildLandingClip` gấp cánh 75° | |
| 1668 | Wing Spread Controls | ✅ | 34 `buildFlapClip` / `buildTakeoffClip` xòe cánh | |
| 1669 | Wing Flap Controls | ✅ | 34 `buildFlapClip` | 1.2 s, lặp, biên độ `profile.wing.flapAmpDeg` |
| 1670 | Wing Twist | ✅ | 34 `hinge.wingTwist` + membrane xoắn trong Flap | xoắn trục x ±8° theo nhịp vỗ |
| 1671 | Dragon Tail Rig | ✅ | 34 `tailRoot` + `tail_1..4` + `ikChains.tail` | |
| 1672 | Dragon Neck Rig | ✅ | 34 `neck_1..3` + `ikChains.neck` | |
| 1673 | Dragon Head Rig | ✅ | 34 `head` + `jaw` | |
| 1674 | Horn Controls | ✅ | 34 `horn_L` / `horn_R` | |
| 1675 | Claw Controls | ✅ | 34 `frontClaw_*` / `hindClaw_*` | |
| 1676 | Flight Root | ✅ | 34 `flightRoot` + track trong Takeoff/Landing | control bay riêng, nghiêng −12° khi cất cánh |
| 1677 | Flight Motion Control | ✅ | 34 `buildFlapClip` + hips bob | vỗ + bob theo nhịp |
| 1678 | Takeoff Rig | ✅ | 34 `buildTakeoffClip` | 1 lần, hips +0.8 m, cánh vỗ nhanh |
| 1679 | Landing Rig | ✅ | 34 `buildLandingClip` | 1 lần, hips về đất, cánh xòe rồi gấp |
| 1680 | Flying Animation Presets | 🟡 | 34 `profile.clips` (Fly/Flap/Takeoff/Landing) | chưa có builder `Fly` riêng; bay thực tế = Flap + Takeoff + Landing |

## 1681–1700 — Snake / Tail / Tentacle

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1681 | Snake Skeleton | ✅ | 34 `SNAKE_PROFILE` | bodyRoot + body_1..8 + head/jaw |
| 1682 | Flexible Spine | ✅ | 34 `body_1..8` + `hinge.spine` (±35°) | sóng ngang chạy dọc thân |
| 1683 | Tail Chain | ✅ | 34 `tail_1..4` (snake/dragon/quadruped) | |
| 1684 | Tentacle Chain | ✅ | 34 `TENTACLE_PROFILE` | 4 chuỗi × 6 đốt |
| 1685 | Spline Bone Chain | ✅ | 34 `solveSplineIk` + chuỗi body/tentacle | |
| 1686 | Curve-Based Deformation | 🟡 | 34 `solveSplineIk` | đặt xương dọc đường cong; KHÔNG deform mesh thật |
| 1687 | Spline IK | ✅ | 34 `solveSplineIk` + `sampleCatmullRom` | lấy mẫu theo độ dài cung |
| 1688 | Tail FK | ✅ | 34 `tail_1..4` keyframe trong clip | |
| 1689 | Tail IK | ✅ | 34 `ikChains.tail` (snake/quadruped/dragon) | |
| 1690 | Tail Wave | ✅ | 34 `buildSlitherClip` + tail wave trong Walk/Flap | sóng trễ pha dần ra ngọn |
| 1691 | Tail Follow | ✅ | 36 `simulateSecondaryMotion` (driver hips → tail) | lò xo, trễ 8–10 frame |
| 1692 | Tail Physics | 🟡 | 36 spring-damper 1D | xấp xỉ lò xo–giảm chấn, không vật lý 3D thật |
| 1693 | Tail Spring | ✅ | 36 `springStep` / `simulateSpring1D` | k giảm dần dọc chuỗi (hiệu ứng roi) |
| 1694 | Tail Secondary Motion | ✅ | 36 `simulateSecondaryMotion` + `bakeSecondaryMotion` | maxDev xương chính = 0° |
| 1695 | Tail Collision | 🟡 | 36 `clampToSphere` | chỉ kẹp hình cầu / mặt sàn; không collision mesh–mesh |
| 1696 | Tentacle Follow | ✅ | 34 `TENTACLE_PROFILE` + 36 `chains` qua opts | tentacle chạy qua simulateSecondaryMotion như chuỗi phụ |
| 1697 | Tentacle Grabbing | 🟡 | 34 `TENTACLE_PROFILE.clips` có 'Grab' | chưa có builder clip Grab riêng |
| 1698 | Procedural Snake Motion | ✅ | 34 `buildSlitherClip` | 1.2 s, lặp, loop err 0° |
| 1699 | Procedural Tail Motion | ✅ | 34 tail wave + 36 secondary | |
| 1700 | Dynamic Chain Solver | ✅ | 34 `solveDynamicChain` (FABRIK + springK) | tới target err < 1 mm trong tầm |

## 1701–1720 — Robot / Mechanical

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1701 | Robot Skeleton | ✅ | 34 `ROBOT_PROFILE` | 37 xương, cao 2.0 m |
| 1702 | Mechanical Arm Rig | ✅ | 34 `robotArmBones` + `joints` | shoulder ball, elbow hinge |
| 1703 | Mechanical Leg Rig | ✅ | 34 `robotLegBones` + `joints` | hip ball, knee hinge |
| 1704 | Hinge Joint | ✅ | 34 `joints.elbow_*` / `knee_*` / `wrist_*` / `ankle_*` (type hinge) | |
| 1705 | Ball Joint | ✅ | 34 `joints.shoulder_*` / `hip_*` (type ball) | |
| 1706 | Slider Joint | ✅ | 34 `joints.hipSlider_*` (type slider, ±0.05 m) | |
| 1707 | Piston Control | ✅ | 34 `piston_L/R` + `buildMotorSpinClip` positions | co–duỗi ±0.05 m |
| 1708 | Gear Rotation | ✅ | 34 `gear_L/R` + MotorSpin 0→360° | |
| 1709 | Robotic Hand | ✅ | 34 `hand_L/R` | |
| 1710 | Robotic Finger | ✅ | 34 `finger_*_1..3` + `thumb_*_1..2` | |
| 1711 | Mechanical Constraint | ✅ | 34 `joints` + `checkJointLimit(profile, bone, angleDeg)` | test: khuỷu 100° trong, 160° ngoài giới hạn |
| 1712 | Mechanical IK | ✅ | 34 `ikChains.arm_*/leg_*` (robot) | |
| 1713 | Mechanical FK | ✅ | 34 keyframe trực tiếp tay/chân robot trong Walk/MotorSpin | |
| 1714 | Robot Controller | 🟡 | 34 profile + joints + clips | chưa có object controller tập trung (hàm điều khiển riêng) |
| 1715 | Motor Animation | ✅ | 34 `buildMotorSpinClip` | gear + piston + wheel, 1.0 s |
| 1716 | Joint Angle Limit | ✅ | 34 `checkJointLimit` | trả {within, minDeg, maxDeg, source} |
| 1717 | Mechanical Chain | ✅ | 34 `ikChains` + `solveDynamicChain` | |
| 1718 | Suspension Rig | 🟡 | 34 `suspension_L/R` | xương dữ liệu; chưa nối vào spring sim |
| 1719 | Wheel Rotation Rig | ✅ | 34 `wheel_L/R` + MotorSpin 0→360° | |
| 1720 | Robot Motion Presets | 🟡 | 34 `ROBOT_PROFILE.clips` | Run chưa có builder riêng (dùng chung Walk) |

## 1721–1740 — Socket System

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1721 | Weapon Root | ✅ | 35 `buildWeaponRig` → `weaponRoot` | gốc logic của vũ khí |
| 1722 | Weapon Bone | ✅ | 35 `buildWeaponRig` → `weaponBone` | xương vũ khí (dữ liệu) |
| 1723 | Weapon Socket | ✅ | 35 `SOCKETS` + `buildAttachment` | socket = {bone, offset, rotDeg} |
| 1724 | Hand Socket | ✅ | 35 `SOCKETS.hand_R` / `hand_L` | |
| 1725 | Left Hand Socket | ✅ | 35 `SOCKETS.hand_L` (bone hand_L, offset [0,0,0.06]) | |
| 1726 | Right Hand Socket | ✅ | 35 `SOCKETS.hand_R` (bone hand_R, offset [0,0,0.06]) | |
| 1727 | Back Socket | ✅ | 35 `SOCKETS.back` (bone chest, offset [0,0.12,−0.28]) | |
| 1728 | Hip Socket | ✅ | 35 `SOCKETS.hip_R` / `hip_L` (bone hips) | |
| 1729 | Shoulder Socket | ✅ | 35 `SOCKETS.shoulder_R` / `shoulder_L` | |
| 1730 | Foot Socket | ✅ | 35 `SOCKETS.foot_R` / `foot_L` | |
| 1731 | Head Socket | ✅ | 35 `SOCKETS.head` (bone head, offset [0,0.14,0]) | |
| 1732 | Equipment Attachment | ✅ | 35 `buildAttachment(weaponId, socketId)` | |
| 1733 | Dynamic Attachment | ✅ | 35 `switchSocket` | đổi socket lúc chạy, trả attachment mới |
| 1734 | Socket Position | ✅ | 35 `socket.offset` [x,y,z] | |
| 1735 | Socket Rotation | ✅ | 35 `socket.rotDeg` [rx,ry,rz] độ | |
| 1736 | Socket Offset | ✅ | 35 `attachment.offset` (mặc định = socket, tùy chỉnh được) | |
| 1737 | Socket Switching | ✅ | 35 `switchSocket(att, newSocketId)` | test: đổi hand_R → back giữ nguyên offset |
| 1738 | Socket Parent | ✅ | 35 `socket.bone` / `attachment.bone` | bone cha của socket |
| 1739 | Socket Animation | ✅ | 35 `buildWeaponAttachClip` / `buildWeaponDetachClip` | tay đưa vũ khí lên/xuống socket lưng |
| 1740 | Socket Validation | ✅ | 35 `validateSocket` / `validateAttachment` / `validateAllSockets` | phát hiện bone không khớp socket |

## 1741–1755 — Weapon Rig

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1741 | Sword Rig | ✅ | 35 `WEAPONS.sword` + `buildWeaponRig('sword')` | grip hand_R, dài 0.95 m, lưỡi 0.78 m |
| 1742 | Katana Rig | ✅ | 35 `WEAPONS.katana` | dài 1.05 m, gripPose [0,0,−8°] |
| 1743 | Great Sword Rig | ✅ | 35 `WEAPONS.greatsword` | dài 1.60 m, twoHanded |
| 1744 | Dual Sword Rig | ✅ | 35 `WEAPONS.dualSword` | dual, offHand hand_L |
| 1745 | Spear Rig | ✅ | 35 `WEAPONS.spear` | dài 2.10 m, twoHanded |
| 1746 | Staff Rig | ✅ | 35 `WEAPONS.staff` | dài 1.80 m, twoHanded |
| 1747 | Bow Rig | ✅ | 35 `WEAPONS.bow` | grip hand_L, gripPose [0,0,90°] |
| 1748 | Crossbow Rig | ✅ | 35 `WEAPONS.crossbow` | dài 0.90 m, twoHanded |
| 1749 | Shield Rig | ✅ | 35 `WEAPONS.shield` | grip hand_L, dài 0.60 m |
| 1750 | Axe Rig | ✅ | 35 `WEAPONS.axe` | dài 1.00 m |
| 1751 | Hammer Rig | ✅ | 35 `WEAPONS.hammer` | dài 1.10 m, twoHanded |
| 1752 | Dagger Rig | ✅ | 35 `WEAPONS.dagger` | dài 0.40 m |
| 1753 | Whip Rig | ✅ | 35 `WEAPONS.whip` | dài 1.50 m, flexible |
| 1754 | Chain Weapon Rig | ✅ | 35 `WEAPONS.chain` | dài 1.80 m, flexible |
| 1755 | Magic Staff Rig | ✅ | 35 `WEAPONS.magicStaff` | dài 1.70 m, twoHanded, gripPose [0,0,−10°] |

## 1756–1775 — Weapon Animation

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1756 | Weapon Draw | ✅ | 35 `buildWeaponDrawClip` | 0.9 s, tay với ra sau lưng rồi rút ra trước |
| 1757 | Weapon Sheath | ✅ | 35 `buildWeaponSheathClip` | 0.9 s, ngược Draw |
| 1758 | Weapon Attach | ✅ | 35 `buildWeaponAttachClip` | 0.6 s, tay đưa vũ khí lên socket lưng |
| 1759 | Weapon Detach | ✅ | 35 `buildWeaponDetachClip` | 0.6 s |
| 1760 | Weapon Grip | ✅ | 35 `WEAPONS.*.gripPoseDeg` + `buildTwoHandGripClip` | pose tay cầm theo từng loại vũ khí |
| 1761 | Two-Hand Grip | ✅ | 35 `buildTwoHandGripClip` | 1.2 s, lặp, 2 tay cầm trước ngực |
| 1762 | Left-Hand Support | ✅ | 35 `buildBowDrawClip` (tay trái giữ cung) / `buildStaffAttackClip` | tay trái hỗ trợ |
| 1763 | Right-Hand Support | ✅ | 35 các clip tay phải chính (Slash/Thrust/Draw...) | tay phải cầm chính |
| 1764 | Sword Attack | ✅ | 35 Slash + Thrust + Combo | |
| 1765 | Sword Slash | ✅ | 35 `buildSwordSlashClip` | 0.8 s, chém chéo |
| 1766 | Sword Thrust | ✅ | 35 `buildSwordThrustClip` | 0.7 s, đâm + hips tiến 0.18 m |
| 1767 | Sword Spin | ✅ | 35 `buildSwordSpinClip` | 1.0 s, hips xoay 360° (clip 1 lần) |
| 1768 | Sword Combo | ✅ | 35 `buildSwordComboClip` | 1.6 s, chém → đâm → chém ngang |
| 1769 | Sword Block | ✅ | 35 `buildSwordBlockClip` | 0.6 s, đỡ trước mặt |
| 1770 | Sword Parry | ✅ | 35 `buildSwordParryClip` | 0.8 s, gạt ngang |
| 1771 | Bow Draw | ✅ | 35 `buildBowDrawClip` | 1.0 s, tay trái giơ cung, tay phải kéo dây |
| 1772 | Bow Release | ✅ | 35 `buildBowReleaseClip` | 0.5 s, tay phải bung dây |
| 1773 | Staff Attack | ✅ | 35 `buildStaffAttackClip` | 1.0 s, gậy 2 tay bổ xuống |
| 1774 | Shield Block | ✅ | 35 `buildShieldBlockClip` | 0.7 s, khiên trái đỡ |
| 1775 | Weapon Follow-Through | 🟡 | 35 cuối Slash/Combo (tay về nghỉ) | chưa có clip follow-through riêng |

## 1776–1795 — Prop Rig

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1776 | Carry Object | ✅ | 35 `buildCarryClip` | 1.2 s, lặp, 2 tay giữ trước ngực |
| 1777 | Pick Up Object | ✅ | 35 `buildPickUpClip` | 1.0 s, cúi + tay với xuống |
| 1778 | Drop Object | ✅ | 35 `buildDropClip` | 1.0 s, tay hạ + mở |
| 1779 | Throw Object | ✅ | 35 `buildThrowClip` | 0.9 s, vung tay; vật rời tay do game logic (không vật lý bay) |
| 1780 | Catch Object | ✅ | 35 `buildCatchClip` | 0.7 s, 2 tay đón |
| 1781 | Hold Object | ✅ | 35 `buildHoldClip` | 1.2 s, lặp, 1 tay giữ |
| 1782 | Two-Hand Object | ✅ | 35 `buildCarryClip` (2 tay) | |
| 1783 | Door Rig | ✅ | 35 `buildPropRig('door')` | pivot + hinge 0..100° |
| 1784 | Lever Rig | ✅ | 35 `buildPropRig('lever')` | hinge ±45° |
| 1785 | Handle Rig | ✅ | 35 `buildPropRig('handle')` | hinge ±90° |
| 1786 | Rope Rig | ✅ | 35 `buildPropRig('rope')` | 8 đốt × 0.15 m, follow |
| 1787 | Chain Rig | ✅ | 35 `buildPropRig('chain')` | 10 đốt × 0.12 m, follow |
| 1788 | Vehicle Rig | ✅ | 35 `buildPropRig('vehicle')` | seatSocket hips, 4 bánh |
| 1789 | Mount Rig | ✅ | 35 `buildPropRig('mount')` + `buildMountAttachment` | saddleSocket back, riderSocket hips |
| 1790 | Horse Saddle Attachment | ✅ | 35 `buildPropRig('horseSaddle')` + `buildMountAttachment` | offset yên [0,0.12,−0.05] |
| 1791 | Object Pivot | ✅ | 35 `PROP_RIGS.*.pivot` | pivot [x,y,z] cho từng prop |
| 1792 | Object Parent Switching | ✅ | 35 `switchPropParent(prop, newParent)` | trả bản mới, không mutate |
| 1793 | Object Follow | 🟡 | 35 `PROP_RIGS.*.follow` | follow là cờ dữ liệu (mount/rope/chain = true); chưa có solver follow động |
| 1794 | Object Constraint | ✅ | 35 `PROP_RIGS.*.constraint` (hinge/chain/rigid/saddle) | |
| 1795 | Prop Animation | ✅ | 35 PickUp/Drop/Throw/Catch/Carry/Hold + Ride | 7 clip thuần, validate ok |

## 1796–1810 — Hair

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1796 | Hair Root | ✅ | 36 `buildHairRig` → `root: 'hairRoot'` (con head) | |
| 1797 | Hair Bone Chain | ✅ | 36 `strands[].bones` (hair_<s>_<i>) | |
| 1798 | Hair Strand Controls | ✅ | 36 `strands[].{dir, control, spring, weight}` | |
| 1799 | Hair IK | 🟡 | 36 `control: 'ik'` (tùy chọn) | IK tóc chỉ là cờ dữ liệu, chưa có solver IK riêng cho tóc |
| 1800 | Hair FK | ✅ | 36 track xương tóc do `simulateSecondaryMotion` tạo | keyframe trực tiếp |
| 1801 | Hair Spline IK | ✅ | 36 `control: 'spline'` (mặc định) + 34 `solveSplineIk` dùng chung | đặt xương tóc dọc đường cong |
| 1802 | Hair Spring | ✅ | 36 `strands[].spring` {stiffness, damping, gravity} + `springStep` | |
| 1803 | Hair Jiggle | ✅ | 36 `jiggleOffset(t, {strength, frequency, damping})` | tắt dần: 8.46 → 0.16 sau 2 s |
| 1804 | Hair Follow | ✅ | 36 `simulateSecondaryMotion` (driver head → hair) | |
| 1805 | Hair Wind Simulation | ✅ | 36 `simulateWind(directionDeg, strength)` + `wind` trong hair rig | lệch tối đa 30° × strength |
| 1806 | Hair Collision | 🟡 | 36 `collision` sphere + `clampToSphere` | có dữ liệu + hàm kẹp; `simulateSecondaryMotion` chưa áp kẹp vào track tóc |
| 1807 | Hair Dynamics | ✅ | 36 spring-damper theo thời gian | trễ pha tự nhiên |
| 1808 | Hair Weight Paint | 🟡 | 36 `strands[].weight` (bone → 0..1) | bảng số liệu; không phải weight skinning thật |
| 1809 | Hair Deformation | 🟡 | 36 xoay xương tóc | chỉ xoay xương, không deform mesh |
| 1810 | Hair Motion Presets | ✅ | 36 `HAIR_PRESETS` (short/long/ponytail/braid/spiky) | 5 preset |

## 1811–1825 — Cloth / Accessories

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1811 | Cloth Bone Rig | ✅ | 36 `buildClothRig(kind)` | chuỗi xương vải + spring + weight |
| 1812 | Cape Rig | ✅ | 36 `buildClothRig('cape')` | 3 chain × 5 đốt |
| 1813 | Cloak Rig | ✅ | 36 `buildClothRig('cloak')` | 4 chain × 6 đốt |
| 1814 | Skirt Rig | ✅ | 36 `buildClothRig('skirt')` | 6 chain × 4 đốt |
| 1815 | Dress Rig | ✅ | 36 `buildClothRig('dress')` | 6 chain × 6 đốt |
| 1816 | Robe Rig | ✅ | 36 `buildClothRig('robe')` | 4 chain × 6 đốt |
| 1817 | Scarf Rig | ✅ | 36 `buildClothRig('scarf')` | 1 chain × 6 đốt, windGain 1.2 |
| 1818 | Belt Rig | ✅ | 36 `buildClothRig('belt')` | 2 chain × 3 đốt |
| 1819 | Ribbon Rig | ✅ | 36 `buildClothRig('ribbon')` | 2 chain × 5 đốt |
| 1820 | Sleeve Rig | ✅ | 36 `buildClothRig('sleeve')` | 2 chain × 4 đốt |
| 1821 | Cloth Chain | ✅ | 36 `chains[].bones` (cloth_<kind>_<c>_<i>) | |
| 1822 | Cloth Secondary Motion | ✅ | 36 `simulateSecondaryMotion` (`opts.chains.cloth`) | test: 66 xương phụ gồm hair+cloth |
| 1823 | Cloth Follow | ✅ | 36 `follow: {bone: 'hips', gain: 0.6}` + driver hips | |
| 1824 | Cloth Collision | 🟡 | 36 `collision: {floorY: 0}` | chỉ dữ liệu sàn y=0; chưa áp kẹp trong sim |
| 1825 | Cloth Weight System | 🟡 | 36 `chains[].weight` (bone → 0..1) | bảng số liệu; không skinning thật |

## 1826–1845 — Spring / Jiggle / Secondary Motion

| Mục | Tên | TT | Module / Hàm | Ghi chú |
|---|---|---|---|---|
| 1826 | Spring Bone | ✅ | 36 `spring` trong hair/cloth rig | |
| 1827 | Spring Constraint | ✅ | 36 `spring: {stiffness, damping, gravity}` | ràng buộc lò xo theo từng chuỗi |
| 1828 | Spring Stiffness | ✅ | 36 `stiffness` (mặc định 25; hair long 55, short 120) | |
| 1829 | Spring Damping | ✅ | 36 `damping` (mặc định 3; hair long 6, short 10) | |
| 1830 | Spring Gravity | 🟡 | 36 `spring.gravity: 9.81` | có trong dữ liệu; tích phân `springStep` chưa cộng lực trọng trường |
| 1831 | Spring Length | ✅ | 36 `segmentLengthM` | |
| 1832 | Spring Direction | ✅ | 36 hair `strands[].dir` + `simulateWind` dir | |
| 1833 | Spring Influence | ✅ | 36 `gain` (simulateSecondaryMotion) + `weight` | |
| 1834 | Spring Reset | ✅ | 36 `createSpringState(x0, v0)` | reset = tạo state mới (không mutate) |
| 1835 | Spring Simulation | ✅ | 36 `simulateSpring1D` | tắt dần: ratio 0.048 với damping 3; ratio 1.0 khi damping 0 |
| 1836 | Jiggle Bone | ✅ | 36 `jiggleOffset` | |
| 1837 | Jiggle Strength | ✅ | 36 `jiggleOffset` param `strength` | |
| 1838 | Jiggle Frequency | ✅ | 36 `jiggleOffset` param `frequency` (Hz) | |
| 1839 | Jiggle Damping | ✅ | 36 `jiggleOffset` param `damping` | |
| 1840 | Jiggle Collision | 🟡 | 36 `clampToSphere` | có hàm kẹp; chưa nối vào jiggle trong sim |
| 1841 | Inertia Simulation | ✅ | 36 spring-damper (quán tính qua trễ pha) | đo được: tail trễ 8–10 frame sau hips |
| 1842 | Overlapping Action | ✅ | 36 trễ pha tăng dần dọc chuỗi (tail_1 8f → tail_3 10f) | |
| 1843 | Secondary Animation | ✅ | 36 `simulateSecondaryMotion` | |
| 1844 | Motion Follow | ✅ | 36 driver hips/head → tail/hair/cloth | |
| 1845 | Secondary Motion Baking | ✅ | 36 `bakeSecondaryMotion` | trả clip thuần đã cộng chuyển động phụ |

## Tổng

D: ✅ 190 / 🟡 20 / ❌ 0 (tổng 210)
