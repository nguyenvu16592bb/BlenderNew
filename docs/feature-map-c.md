# Feature Map C — Constraints + Drivers + Tay/Mat + Foot Roll + Humanoid (RIGA 2.1)

Nhom C: module `js/riga2/30-constraints.js`, `31-drivers.js`, `32-facial-hand.js`, `33-foot-roll.js`; test `tests/test-30-33-c.mjs` (45/0).
Quy uoc: ✅ = da cai dat (ham thuan, test duoc); 🟡 = mot phan / chi du lieu (ghi ro gioi han); ❌ = chua co.
Tat ca module thuan: khong DOM, khong three, khong import cheo cung (IK solver / blend IK-FK / weightFn nhan qua tham so ham). Don vi met / do.
Luu y dem: cac khoang trong nhiem vu cong lai la **470 muc** (khong phai 440) — tong cuoi file ghi theo so muc thuc te dem duoc.

## 746-760 — Root / Global

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 746 | Global Master Control | ✅ | 33-foot-roll.js | `createGlobalMaster` |  |
| 747 | World Control | ✅ | 33-foot-roll.js | `createWorldControl` |  |
| 748 | Character Root | ✅ | 33-foot-roll.js | `createCharacterRoot` |  |
| 749 | Main Root Bone | ✅ | 33-foot-roll.js | `createMainRootBone` |  |
| 750 | Center of Mass Control | ✅ | 33-foot-roll.js | `centerOfMassControl` |  |
| 751 | Body Pivot | ✅ | 33-foot-roll.js | `bodyPivot` |  |
| 752 | Ground Pivot | ✅ | 33-foot-roll.js | `groundPivot` |  |
| 753 | Character Direction | ✅ | 33-foot-roll.js | `characterDirection` |  |
| 754 | Character Height Control | ✅ | 33-foot-roll.js | `characterHeightControl` |  |
| 755 | Character Scale Control | ✅ | 33-foot-roll.js | `characterScaleControl` |  |
| 756 | Global Position Lock | ✅ | 33-foot-roll.js | `applyGlobalLocks (position)` |  |
| 757 | Global Rotation Lock | ✅ | 33-foot-roll.js | `applyGlobalLocks (rotation)` |  |
| 758 | Global Scale Lock | ✅ | 33-foot-roll.js | `applyGlobalLocks (scale)` |  |
| 759 | Root Motion Controller | ✅ | 33-foot-roll.js | `rootMotionController` |  |
| 760 | Character Space Switching | ✅ | 33-foot-roll.js | `characterSpaceSwitching` |  |

## 761-790 — Spine / Torso

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 761 | Pelvis Rig | ✅ | 33-foot-roll.js | `pelvisRotation` |  |
| 762 | Hip Rig | ✅ | 33-foot-roll.js | `pelvisRotation` |  |
| 763 | Lower Spine | ✅ | 33-foot-roll.js | `spineFK` |  |
| 764 | Upper Spine | ✅ | 33-foot-roll.js | `spineFK` |  |
| 765 | Mid Spine | ✅ | 33-foot-roll.js | `spineFK` |  |
| 766 | Chest Rig | ✅ | 33-foot-roll.js | `chestRotation` |  |
| 767 | Rib Cage Rig | ✅ | 33-foot-roll.js | `chestRotation` |  |
| 768 | Abdomen Rig | ✅ | 33-foot-roll.js | `spineFK` |  |
| 769 | Waist Rig | ✅ | 33-foot-roll.js | `pelvisSideBend` |  |
| 770 | Lower Back Rig | ✅ | 33-foot-roll.js | `spineFK` |  |
| 771 | Upper Back Rig | ✅ | 33-foot-roll.js | `spineFK` |  |
| 772 | Spine FK | ✅ | 33-foot-roll.js | `spineFK` |  |
| 773 | Spine IK | ✅ | 33-foot-roll.js | `spineIK` |  |
| 774 | Spine Stretch | ✅ | 33-foot-roll.js | `spineStretch` |  |
| 775 | Spine Compression | ✅ | 33-foot-roll.js | `spineCompression` |  |
| 776 | Spine Bend | ✅ | 33-foot-roll.js | `spineBend` |  |
| 777 | Spine Twist | ✅ | 33-foot-roll.js | `spineTwist` |  |
| 778 | Spine Spline Rig | ✅ | 33-foot-roll.js | `splineRig` |  |
| 779 | Spine Curve Control | ✅ | 33-foot-roll.js | `spineIK (controlPoints)` |  |
| 780 | Spine Volume Preservation | 🟡 | 33-foot-roll.js | `spineVolumePreservation` | Chi he so volumeFactor du lieu — can mesh de ap that. |
| 781 | Chest Rotation | ✅ | 33-foot-roll.js | `chestRotation` |  |
| 782 | Chest Follow | ✅ | 33-foot-roll.js | `chestFollow` |  |
| 783 | Pelvis Rotation | ✅ | 33-foot-roll.js | `pelvisRotation` |  |
| 784 | Pelvis Tilt | ✅ | 33-foot-roll.js | `pelvisTilt` |  |
| 785 | Pelvis Side Bend | ✅ | 33-foot-roll.js | `pelvisSideBend` |  |
| 786 | Body Lean | ✅ | 33-foot-roll.js | `bodyLean` |  |
| 787 | Body Twist | ✅ | 33-foot-roll.js | `bodyTwist` |  |
| 788 | Body Balance | ✅ | 33-foot-roll.js | `bodyBalance` |  |
| 789 | Body Center of Gravity | ✅ | 33-foot-roll.js | `centerOfGravity` |  |
| 790 | Torso Animation Controls | ✅ | 33-foot-roll.js | `torsoAnimationControls` |  |

## 791-810 — Shoulder / Clavicle

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 791 | Left Clavicle | ✅ | 33-foot-roll.js | `shoulderRotation (shoulder_L)` |  |
| 792 | Right Clavicle | ✅ | 33-foot-roll.js | `shoulderRotation (shoulder_R)` |  |
| 793 | Left Shoulder | ✅ | 33-foot-roll.js | `shoulderRotation (shoulder_L)` |  |
| 794 | Right Shoulder | ✅ | 33-foot-roll.js | `shoulderRotation (shoulder_R)` |  |
| 795 | Shoulder Pivot | ✅ | 33-foot-roll.js | `shoulderRotation` |  |
| 796 | Shoulder Rotation | ✅ | 33-foot-roll.js | `shoulderRotation` |  |
| 797 | Shoulder Elevation | ✅ | 33-foot-roll.js | `shoulderElevation` |  |
| 798 | Shoulder Depression | ✅ | 33-foot-roll.js | `shoulderDepression` |  |
| 799 | Shoulder Retraction | ✅ | 33-foot-roll.js | `shoulderRetraction` |  |
| 800 | Shoulder Protraction | ✅ | 33-foot-roll.js | `shoulderProtraction` |  |
| 801 | Shoulder Follow | ✅ | 33-foot-roll.js | `shoulderFollow` |  |
| 802 | Shoulder Stretch | ✅ | 33-foot-roll.js | `shoulderStretch` |  |
| 803 | Shoulder Deformation | 🟡 | 33-foot-roll.js | `shoulderDeformationData` | Chi he so deformFactor du lieu — can mesh de ap that. |
| 804 | Shoulder Weight Correction | 🟡 | 33-foot-roll.js | `shoulderWeightCorrectionData` | Chi du lieu goi y — can mesh + module 28 de sua weight that. |
| 805 | Scapula Control | ✅ | 33-foot-roll.js | `scapulaControl` |  |
| 806 | Scapula Rotation | ✅ | 33-foot-roll.js | `scapulaControl` |  |
| 807 | Clavicle IK | 🟡 | 33-foot-roll.js | `clavicleIK` | Don gian: dat vi tri dich shoulder — chua giai 2 xuong that. |
| 808 | Clavicle FK | ✅ | 33-foot-roll.js | `clavicleFK` |  |
| 809 | Automatic Shoulder Follow | ✅ | 33-foot-roll.js | `automaticShoulderFollow` |  |
| 810 | Shoulder Symmetry | ✅ | 33-foot-roll.js | `shoulderSymmetry` |  |

## 811-830 — Arm

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 811 | Upper Arm | ✅ | 33-foot-roll.js | `armFK (upperArm)` |  |
| 812 | Lower Arm | ✅ | 33-foot-roll.js | `armFK (lowerArm)` |  |
| 813 | Elbow | ✅ | 33-foot-roll.js | `armFK (elbow)` |  |
| 814 | Wrist | ✅ | 33-foot-roll.js | `armFK (wrist)` |  |
| 815 | Palm | ✅ | 33-foot-roll.js | `armFK (hand)` |  |
| 816 | Hand Root | ✅ | 33-foot-roll.js | `armFK (handRoot)` |  |
| 817 | Arm FK | ✅ | 33-foot-roll.js | `armFK` |  |
| 818 | Arm IK | ✅ | 33-foot-roll.js | `armIK` |  |
| 819 | Arm IK/FK Switch | ✅ | 33-foot-roll.js | `armIKFKSwitch` |  |
| 820 | Elbow Pole | ✅ | 33-foot-roll.js | `elbowPole` |  |
| 821 | Wrist Target | ✅ | 33-foot-roll.js | `wristTarget` |  |
| 822 | Arm Stretch | ✅ | 33-foot-roll.js | `armStretch` |  |
| 823 | Arm Length Control | ✅ | 33-foot-roll.js | `armLengthControl` |  |
| 824 | Arm Twist | ✅ | 33-foot-roll.js | `armTwist` |  |
| 825 | Forearm Twist | ✅ | 33-foot-roll.js | `forearmTwist` |  |
| 826 | Biceps Deformation | 🟡 | 33-foot-roll.js | `bicepsDeformationData` | Chi he so bulgeFactor du lieu — can mesh de ap that. |
| 827 | Triceps Deformation | 🟡 | 33-foot-roll.js | `tricepsDeformationData` | Chi he so bulgeFactor du lieu — can mesh de ap that. |
| 828 | Elbow Volume Preservation | 🟡 | 33-foot-roll.js | `elbowVolumePreservation` | Chi he so volumeFactor du lieu — can mesh de ap that. |
| 829 | Wrist Rotation Limits | ✅ | 33-foot-roll.js | `wristRotationLimits` |  |
| 830 | Arm Reach Control | ✅ | 33-foot-roll.js | `armReachControl` |  |

## 831-870 — Leg / Foot

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 831 | Hip Joint | ✅ | 33-foot-roll.js | `legFK (upperLeg)` |  |
| 832 | Upper Leg | ✅ | 33-foot-roll.js | `legFK` |  |
| 833 | Thigh | ✅ | 33-foot-roll.js | `thighTwist` |  |
| 834 | Knee | ✅ | 33-foot-roll.js | `legFK (knee)` |  |
| 835 | Lower Leg | ✅ | 33-foot-roll.js | `legFK (lowerLeg)` |  |
| 836 | Shin | ✅ | 33-foot-roll.js | `shinTwist` |  |
| 837 | Ankle | ✅ | 33-foot-roll.js | `ankleRotationLimits` |  |
| 838 | Heel | ✅ | 33-foot-roll.js | `heelControl` |  |
| 839 | Foot | ✅ | 33-foot-roll.js | `footRoll / footPlant` |  |
| 840 | Ball of Foot | ✅ | 33-foot-roll.js | `ballPivot` |  |
| 841 | Toe | ✅ | 33-foot-roll.js | `toeControl` |  |
| 842 | Leg FK | ✅ | 33-foot-roll.js | `legFK` |  |
| 843 | Leg IK | ✅ | 33-foot-roll.js | `legIK` |  |
| 844 | Leg IK/FK Switch | ✅ | 33-foot-roll.js | `legIKFKSwitch` |  |
| 845 | Knee Pole | ✅ | 33-foot-roll.js | `kneePole` |  |
| 846 | Foot Target | ✅ | 33-foot-roll.js | `footTarget` |  |
| 847 | Heel Control | ✅ | 33-foot-roll.js | `heelControl` |  |
| 848 | Toe Control | ✅ | 33-foot-roll.js | `toeControl` |  |
| 849 | Leg Stretch | ✅ | 33-foot-roll.js | `legStretch` |  |
| 850 | Leg Compression | ✅ | 33-foot-roll.js | `legCompression` |  |
| 851 | Thigh Twist | ✅ | 33-foot-roll.js | `thighTwist` |  |
| 852 | Shin Twist | ✅ | 33-foot-roll.js | `shinTwist` |  |
| 853 | Knee Volume Correction | 🟡 | 33-foot-roll.js | `kneeVolumeCorrection` | Chi he so volumeFactor du lieu — can mesh de ap that. |
| 854 | Ankle Rotation Limits | ✅ | 33-foot-roll.js | `ankleRotationLimits` |  |
| 855 | Foot Roll | ✅ | 33-foot-roll.js | `footRoll` |  |
| 856 | Toe Roll | ✅ | 33-foot-roll.js | `toePivot` |  |
| 857 | Heel Roll | ✅ | 33-foot-roll.js | `heelPivot` |  |
| 858 | Ball Roll | ✅ | 33-foot-roll.js | `ballPivot` |  |
| 859 | Foot Bank | ✅ | 33-foot-roll.js | `footBank` |  |
| 860 | Foot Pivot | ✅ | 33-foot-roll.js | `footPivot (heel/ball/toePivot)` |  |
| 861 | Foot Plant | ✅ | 33-foot-roll.js | `footPlant` |  |
| 862 | Foot Lock | ✅ | 33-foot-roll.js | `footLock` |  |
| 863 | Ground Contact | ✅ | 33-foot-roll.js | `groundContact` |  |
| 864 | Heel Contact | ✅ | 33-foot-roll.js | `heelContact` |  |
| 865 | Toe Contact | ✅ | 33-foot-roll.js | `toeContact` |  |
| 866 | Automatic Foot Placement | ✅ | 33-foot-roll.js | `automaticFootPlacement` |  |
| 867 | Foot Sliding Correction | ✅ | 33-foot-roll.js | `footSlidingCorrection` |  |
| 868 | Foot Trajectory | ✅ | 33-foot-roll.js | `footTrajectory` |  |
| 869 | Leg Balance | ✅ | 33-foot-roll.js | `legBalance` |  |
| 870 | Walking Rig | ✅ | 33-foot-roll.js | `walkingRig` |  |

## 871-885 — Foot Roll

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 871 | Heel Pivot | ✅ | 33-foot-roll.js | `heelPivot` |  |
| 872 | Ball Pivot | ✅ | 33-foot-roll.js | `ballPivot` |  |
| 873 | Toe Pivot | ✅ | 33-foot-roll.js | `toePivot` |  |
| 874 | Foot Roll Attribute | ✅ | 33-foot-roll.js | `footRollAttribute` |  |
| 875 | Heel Raise | ✅ | 33-foot-roll.js | `heelRaise` |  |
| 876 | Toe Raise | ✅ | 33-foot-roll.js | `toeRaise` |  |
| 877 | Foot Bank In | ✅ | 33-foot-roll.js | `footBankIn` |  |
| 878 | Foot Bank Out | ✅ | 33-foot-roll.js | `footBankOut` |  |
| 879 | Foot Twist | ✅ | 33-foot-roll.js | `footTwist` |  |
| 880 | Foot Rock | ✅ | 33-foot-roll.js | `footRock` |  |
| 881 | Foot Roll Limit | ✅ | 33-foot-roll.js | `footRollLimit` |  |
| 882 | Foot Roll Curve | ✅ | 33-foot-roll.js | `footRollCurve` |  |
| 883 | Foot Roll Automation | ✅ | 33-foot-roll.js | `footRollAutomation` |  |
| 884 | Automatic Heel-to-Toe Transfer | ✅ | 33-foot-roll.js | `heelToToeTransfer` |  |
| 885 | Foot Roll Animation Preset | ✅ | 33-foot-roll.js | `footRollPresets` |  |

## 886-910 — Hand Rig / Finger Bones

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 886 | Left Hand Rig | ✅ | 32-facial-hand.js | `extendHandProfile (L)` |  |
| 887 | Right Hand Rig | ✅ | 32-facial-hand.js | `extendHandProfile (R)` |  |
| 888 | Hand Root | ✅ | 32-facial-hand.js | `extendHandProfile (hand_L/R)` |  |
| 889 | Palm Bone | 🟡 | 32-facial-hand.js | `extendHandProfile (hand = palm)` | Khong co xuong palm rieng — hand_L/R dong vai tro palm. |
| 890 | Thumb Base | ✅ | 32-facial-hand.js | `extendHandProfile (thumbBase)` |  |
| 891 | Thumb Proximal | ✅ | 32-facial-hand.js | `extendHandProfile (thumbProximal)` |  |
| 892 | Thumb Distal | ✅ | 32-facial-hand.js | `extendHandProfile (thumbDistal)` |  |
| 893 | Index Proximal | ✅ | 32-facial-hand.js | `extendHandProfile (indexProximal)` |  |
| 894 | Index Intermediate | ✅ | 32-facial-hand.js | `extendHandProfile (indexIntermediate)` |  |
| 895 | Index Distal | ✅ | 32-facial-hand.js | `extendHandProfile (indexDistal)` |  |
| 896 | Middle Proximal | ✅ | 32-facial-hand.js | `extendHandProfile (middleProximal)` |  |
| 897 | Middle Intermediate | ✅ | 32-facial-hand.js | `extendHandProfile (middleIntermediate)` |  |
| 898 | Middle Distal | ✅ | 32-facial-hand.js | `extendHandProfile (middleDistal)` |  |
| 899 | Ring Proximal | ✅ | 32-facial-hand.js | `extendHandProfile (ringProximal)` |  |
| 900 | Ring Intermediate | ✅ | 32-facial-hand.js | `extendHandProfile (ringIntermediate)` |  |
| 901 | Ring Distal | ✅ | 32-facial-hand.js | `extendHandProfile (ringDistal)` |  |
| 902 | Pinky Proximal | ✅ | 32-facial-hand.js | `extendHandProfile (pinkyProximal)` |  |
| 903 | Pinky Intermediate | ✅ | 32-facial-hand.js | `extendHandProfile (pinkyIntermediate)` |  |
| 904 | Pinky Distal | ✅ | 32-facial-hand.js | `extendHandProfile (pinkyDistal)` |  |
| 905 | Finger Tip Bones | ✅ | 32-facial-hand.js | `extendHandProfile (tip)` |  |
| 906 | Finger Joint Controls | ✅ | 32-facial-hand.js | `fingerCurl / fingerSpread` |  |
| 907 | Finger Nail Controls | 🟡 | 32-facial-hand.js | `fingerBoneNames (tip)` | Khong co xuong nail rieng — nail la du lieu tren tip. |
| 908 | Finger Pad Deformation | 🟡 | 32-facial-hand.js | `fingerDeformationCorrection` | Chi kep/lam tron qua fingerDeformationCorrection — khong mesh that. |
| 909 | Finger Twist Bones | 🟡 | 32-facial-hand.js | `fingerTwist` | Twist ap len rotDeg dot ngon — khong co xuong twist rieng. |
| 910 | Finger Helper Bones | 🟡 | 32-facial-hand.js | `facialHelper (mat) / —` | Khong co xuong helper ngon rieng (chi facialHelper o mat). |

## 911-930 — Finger Control

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 911 | Finger Curl | ✅ | 32-facial-hand.js | `fingerCurl` |  |
| 912 | Finger Spread | ✅ | 32-facial-hand.js | `fingerSpread` |  |
| 913 | Finger Splay | ✅ | 32-facial-hand.js | `fingerSplay` |  |
| 914 | Finger Bend | ✅ | 32-facial-hand.js | `fingerBend` |  |
| 915 | Finger Twist | ✅ | 32-facial-hand.js | `fingerTwist` |  |
| 916 | Finger Extend | ✅ | 32-facial-hand.js | `fingerExtend` |  |
| 917 | Finger Relax | ✅ | 32-facial-hand.js | `fingerRelax` |  |
| 918 | Finger Fist | ✅ | 32-facial-hand.js | `fingerFist` |  |
| 919 | Finger Point | ✅ | 32-facial-hand.js | `fingerPoint` |  |
| 920 | Finger Pinch | ✅ | 32-facial-hand.js | `fingerPinch` |  |
| 921 | Finger Grip | ✅ | 32-facial-hand.js | `fingerGrip` |  |
| 922 | Finger Hold | ✅ | 32-facial-hand.js | `fingerHold` |  |
| 923 | Thumb Opposition | ✅ | 32-facial-hand.js | `thumbOpposition` |  |
| 924 | Thumb Rotation | ✅ | 32-facial-hand.js | `thumbRotation` |  |
| 925 | Thumb Spread | ✅ | 32-facial-hand.js | `thumbSpread` |  |
| 926 | Thumb Curl | ✅ | 32-facial-hand.js | `thumbCurl` |  |
| 927 | Individual Finger Control | ✅ | 32-facial-hand.js | `fingerCurl (fingers=[...])` |  |
| 928 | All Finger Control | ✅ | 32-facial-hand.js | `fingerCurl (all)` |  |
| 929 | Finger Pose Copy | ✅ | 32-facial-hand.js | `copyFingerPose` |  |
| 930 | Finger Pose Mirror | ✅ | 32-facial-hand.js | `mirrorHandPose` |  |

## 931-950 — Hand Pose Library

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 931 | Open Palm | ✅ | 32-facial-hand.js | `HAND_POSES.OpenPalm` |  |
| 932 | Closed Fist | ✅ | 32-facial-hand.js | `HAND_POSES.ClosedFist` |  |
| 933 | Relaxed Hand | ✅ | 32-facial-hand.js | `HAND_POSES.RelaxedHand` |  |
| 934 | Pointing Hand | ✅ | 32-facial-hand.js | `HAND_POSES.PointingHand` |  |
| 935 | Victory Sign | ✅ | 32-facial-hand.js | `HAND_POSES.VictorySign` |  |
| 936 | Peace Sign | ✅ | 32-facial-hand.js | `HAND_POSES.PeaceSign` |  |
| 937 | Thumbs Up | ✅ | 32-facial-hand.js | `HAND_POSES.ThumbsUp` |  |
| 938 | Thumbs Down | ✅ | 32-facial-hand.js | `HAND_POSES.ThumbsDown` |  |
| 939 | Weapon Grip | ✅ | 32-facial-hand.js | `HAND_POSES.WeaponGrip` |  |
| 940 | Sword Grip | ✅ | 32-facial-hand.js | `HAND_POSES.SwordGrip` |  |
| 941 | Bow Grip | ✅ | 32-facial-hand.js | `HAND_POSES.BowGrip` |  |
| 942 | Staff Grip | ✅ | 32-facial-hand.js | `HAND_POSES.StaffGrip` |  |
| 943 | Magic Cast | ✅ | 32-facial-hand.js | `HAND_POSES.MagicCast` |  |
| 944 | Martial Arts Hand | ✅ | 32-facial-hand.js | `HAND_POSES.MartialArtsHand` |  |
| 945 | Claw Hand | ✅ | 32-facial-hand.js | `HAND_POSES.ClawHand` |  |
| 946 | Grabbing Pose | ✅ | 32-facial-hand.js | `HAND_POSES.GrabbingPose` |  |
| 947 | Pinching Pose | ✅ | 32-facial-hand.js | `HAND_POSES.PinchingPose` |  |
| 948 | Finger Spread Pose | ✅ | 32-facial-hand.js | `HAND_POSES.FingerSpreadPose` |  |
| 949 | Hand Shake Pose | ✅ | 32-facial-hand.js | `HAND_POSES.HandShakePose` |  |
| 950 | Custom Hand Pose | ✅ | 32-facial-hand.js | `HAND_POSES.CustomHandPose` |  |

## 951-970 — Hand IK / Grip / Validation

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 951 | Hand IK | ✅ | 32-facial-hand.js | `armIK + handFollowTarget` |  |
| 952 | Finger IK | ✅ | 32-facial-hand.js | `fingerIkFk` |  |
| 953 | Finger FK | ✅ | 32-facial-hand.js | `fingerCurl / fingerBend` |  |
| 954 | Finger IK/FK | ✅ | 32-facial-hand.js | `fingerIkFk + fingerCurl` |  |
| 955 | Finger Curl Attribute | ✅ | 32-facial-hand.js | `customRigProperties.fingerCurl` |  |
| 956 | Finger Spread Attribute | ✅ | 32-facial-hand.js | `customRigProperties.fingerSpread` |  |
| 957 | Automatic Finger Curl | ✅ | 32-facial-hand.js | `automaticFingerCurl` |  |
| 958 | Object Grip Matching | ✅ | 32-facial-hand.js | `objectGripMatching` |  |
| 959 | Two-Hand Weapon Support | ✅ | 32-facial-hand.js | `twoHandWeaponSupport` |  |
| 960 | Hand Contact | 🟡 | 32-facial-hand.js | `handContactData` | Chi du lieu tiep xuc — can mesh/vat ly de kiem that. |
| 961 | Hand Follow Target | ✅ | 32-facial-hand.js | `handFollowTarget` |  |
| 962 | Wrist Follow | ✅ | 32-facial-hand.js | `wristFollow` |  |
| 963 | Finger Constraint | 🟡 | 32-facial-hand.js | `fingerConstraintData` | Chi du lieu gioi han min/max — chua rang buoc that tren pose. |
| 964 | Finger Limit | ✅ | 32-facial-hand.js | `fingerLimit` |  |
| 965 | Finger Collision Proxy | 🟡 | 32-facial-hand.js | `fingerCollisionProxyData` | Chi proxy hinh cau du lieu — can mesh de kiem va cham that. |
| 966 | Finger Weight Paint | 🟡 | 32-facial-hand.js | `fingerWeightPaintData` | Chi du lieu weight goi y (weightFn qua tham so) — can mesh + module 28. |
| 967 | Finger Deformation Correction | ✅ | 32-facial-hand.js | `fingerDeformationCorrection` |  |
| 968 | Hand Skinning Validation | 🟡 | 32-facial-hand.js | `handSkinningValidation` | Chi kiem ten xuong — khong co mesh/weight that de kiem skinning. |
| 969 | Hand Animation Presets | ✅ | 32-facial-hand.js | `handAnimationPresets` |  |
| 970 | Hand Motion Retargeting | ✅ | 32-facial-hand.js | `handMotionRetargeting` |  |

## 971-990 — Facial Skeleton

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 971 | Head Root | ✅ | 32-facial-hand.js | `head (profile goc)` |  |
| 972 | Head Control | ✅ | 32-facial-hand.js | `head (profile goc)` |  |
| 973 | Neck Control | ✅ | 32-facial-hand.js | `neck (profile goc)` |  |
| 974 | Jaw Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (jaw)` |  |
| 975 | Chin Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (chin)` |  |
| 976 | Left Cheek Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (cheek_L)` |  |
| 977 | Right Cheek Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (cheek_R)` |  |
| 978 | Left Brow Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (brow_L)` |  |
| 979 | Right Brow Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (brow_R)` |  |
| 980 | Nose Bone | ✅ | 32-facial-hand.js | `extendFacialProfile (nose)` |  |
| 981 | Lip Bones | ✅ | 32-facial-hand.js | `extendFacialProfile (lipUpper/lipLower)` |  |
| 982 | Upper Lip Control | ✅ | 32-facial-hand.js | `extendFacialProfile (lipUpper)` |  |
| 983 | Lower Lip Control | ✅ | 32-facial-hand.js | `extendFacialProfile (lipLower)` |  |
| 984 | Mouth Corner Controls | ✅ | 32-facial-hand.js | `extendFacialProfile (mouthCorner_L/R)` |  |
| 985 | Left Eye Control | ✅ | 32-facial-hand.js | `extendFacialProfile (eye_L)` |  |
| 986 | Right Eye Control | ✅ | 32-facial-hand.js | `extendFacialProfile (eye_R)` |  |
| 987 | Eyelid Bones | ✅ | 32-facial-hand.js | `extendFacialProfile (eyelidUpper/Lower)` |  |
| 988 | Ear Controls | ✅ | 32-facial-hand.js | `extendFacialProfile (ear_L/R)` |  |
| 989 | Tongue Bones | ✅ | 32-facial-hand.js | `extendFacialProfile (tongue)` |  |
| 990 | Facial Helper Bones | ✅ | 32-facial-hand.js | `extendFacialProfile (facialHelper)` |  |

## 991-1020 — Facial Expressions

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 991 | Smile | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Smile` |  |
| 992 | Frown | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Frown` |  |
| 993 | Angry | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Angry` |  |
| 994 | Sad | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Sad` |  |
| 995 | Happy | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Happy` |  |
| 996 | Surprised | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Surprised` |  |
| 997 | Fear | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Fear` |  |
| 998 | Confused | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Confused` |  |
| 999 | Excited | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Excited` |  |
| 1000 | Relaxed | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Relaxed` |  |
| 1001 | Laugh | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Laugh` |  |
| 1002 | Cry | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Cry` |  |
| 1003 | Scared | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Scared` |  |
| 1004 | Disgust | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.Disgust` |  |
| 1005 | Neutral Face | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.NeutralFace` |  |
| 1006 | Eye Squint | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.EyeSquint` |  |
| 1007 | Eye Wide | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.EyeWide` |  |
| 1008 | Brow Raise | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.BrowRaise` |  |
| 1009 | Brow Lower | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.BrowLower` |  |
| 1010 | Cheek Raise | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.CheekRaise` |  |
| 1011 | Nose Wrinkle | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.NoseWrinkle` |  |
| 1012 | Lip Pucker | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.LipPucker` |  |
| 1013 | Lip Stretch | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.LipStretch` |  |
| 1014 | Lip Press | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.LipPress` |  |
| 1015 | Mouth Open | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.MouthOpen` |  |
| 1016 | Mouth Close | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.MouthClose` |  |
| 1017 | Jaw Open | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawOpen` |  |
| 1018 | Jaw Side | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawSide` |  |
| 1019 | Jaw Forward | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawForward` |  |
| 1020 | Jaw Backward | ✅ | 32-facial-hand.js | `FACIAL_EXPRESSIONS.JawBackward` |  |

## 1021-1040 — Eye Rig

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1021 | Eye Aim | ✅ | 32-facial-hand.js | `eyeAim` |  |
| 1022 | Eye Look At | ✅ | 32-facial-hand.js | `eyeLookAt` |  |
| 1023 | Eye Target | ✅ | 32-facial-hand.js | `eyeAim (target)` |  |
| 1024 | Eye Follow | ✅ | 32-facial-hand.js | `eyeFollowAutomation` |  |
| 1025 | Eye Rotation | ✅ | 32-facial-hand.js | `eyeAim (rotation)` |  |
| 1026 | Eye Dilation Control | ✅ | 32-facial-hand.js | `eyeDilation` |  |
| 1027 | Eye Blink | ✅ | 32-facial-hand.js | `eyeBlink` |  |
| 1028 | Left Eye Blink | ✅ | 32-facial-hand.js | `eyeBlinkLeft` |  |
| 1029 | Right Eye Blink | ✅ | 32-facial-hand.js | `eyeBlinkRight` |  |
| 1030 | Double Blink | ✅ | 32-facial-hand.js | `doubleBlink` |  |
| 1031 | Eye Squash | ✅ | 32-facial-hand.js | `eyeSquash` |  |
| 1032 | Eye Stretch | ✅ | 32-facial-hand.js | `eyeStretch` |  |
| 1033 | Eye Offset | ✅ | 32-facial-hand.js | `eyeAim (offset)` |  |
| 1034 | Eye Separation | ✅ | 32-facial-hand.js | `eyeAim (2 mat)` |  |
| 1035 | Eye Direction Correction | ✅ | 32-facial-hand.js | `eyeAim` |  |
| 1036 | Pupil Control | ✅ | 32-facial-hand.js | `eyeDilation (pupilDilation)` |  |
| 1037 | Iris Control | 🟡 | 32-facial-hand.js | `eyeDilation (chi pupil)` | Khong co dieu khien iris rieng — chi pupilDilation qua eyeDilation. |
| 1038 | Eyelid Follow | ✅ | 32-facial-hand.js | `eyelidFollow` |  |
| 1039 | Upper Eyelid Control | ✅ | 32-facial-hand.js | `eyelidFollow / eyeBlink` |  |
| 1040 | Lower Eyelid Control | ✅ | 32-facial-hand.js | `eyelidFollow / eyeBlink` |  |

## 1041-1055 — Mouth / Lip

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1041 | Lip Sync Controls | 🟡 | 32-facial-hand.js | `textToLipSync / lipSyncPose` | Chi khung viseme tu text — audio lip sync ❌ can backend. |
| 1042 | Upper Lip | ✅ | 32-facial-hand.js | `mouthShape (lipUpper)` |  |
| 1043 | Lower Lip | ✅ | 32-facial-hand.js | `mouthShape (lipLower)` |  |
| 1044 | Lip Corner | ✅ | 32-facial-hand.js | `applyFacialWeights (mouthCorner)` |  |
| 1045 | Lip Funnel | 🟡 | 32-facial-hand.js | `applyFacialWeights (lipPucker)` | Funnel anh xa gan dung qua lipPucker — khong co weight funnel rieng. |
| 1046 | Lip Pucker | ✅ | 32-facial-hand.js | `applyFacialWeights (lipPucker)` |  |
| 1047 | Lip Press | ✅ | 32-facial-hand.js | `applyFacialWeights (lipPress)` |  |
| 1048 | Lip Roll | 🟡 | 32-facial-hand.js | `applyFacialWeights (lipPucker)` | Lip roll chua co weight rieng — anh xa gan dung qua lipPucker. |
| 1049 | Lip Stretch | ✅ | 32-facial-hand.js | `applyFacialWeights (lipStretch)` |  |
| 1050 | Lip Seal | 🟡 | 32-facial-hand.js | `applyFacialWeights (lipPress)` | Lip seal anh xa gan dung qua lipPress — khong co weight seal rieng. |
| 1051 | Jaw Open/Close | ✅ | 32-facial-hand.js | `applyFacialWeights (jawOpen)` |  |
| 1052 | Tongue Movement | ✅ | 32-facial-hand.js | `tongueMovement` |  |
| 1053 | Teeth Visibility | ✅ | 32-facial-hand.js | `teethVisibility` |  |
| 1054 | Mouth Shape Controls | ✅ | 32-facial-hand.js | `mouthShape` |  |
| 1055 | Viseme Controls | ✅ | 32-facial-hand.js | `visemeWeights / listVisemes` |  |

## 1056-1070 — Facial Animation

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1056 | Facial Pose Library | ✅ | 32-facial-hand.js | `facialPoseLibrary` |  |
| 1057 | Facial Keyframes | ✅ | 32-facial-hand.js | `facialKeyframes` |  |
| 1058 | Expression Blending | ✅ | 32-facial-hand.js | `blendExpressions` |  |
| 1059 | Expression Mixing | ✅ | 32-facial-hand.js | `mixExpressions` |  |
| 1060 | Facial Retargeting | ✅ | 32-facial-hand.js | `facialRetargeting` |  |
| 1061 | Audio Lip Sync | ❌ | 32-facial-hand.js | `audioLipSync` | CAN audio backend (giai ma am thanh + phan tich phoneme) — chua co; dung textToLipSync lay khung viseme tu text. |
| 1062 | Text-to-Lip Sync | 🟡 | 32-facial-hand.js | `textToLipSync` | Khung viseme tu text — khong phai audio that. |
| 1063 | Phoneme Animation | 🟡 | 32-facial-hand.js | `phonemeToViseme` | Anh xa chu cai -> viseme don gian — khong phan tich am that. |
| 1064 | Viseme Animation | 🟡 | 32-facial-hand.js | `lipSyncPose / textToVisemes` | Khung viseme tu text — khong co audio that. |
| 1065 | Blink Automation | 🟡 | 32-facial-hand.js | `blinkAutomation` | Chi lich chop du lieu {totalFrames, blinkFrames} — UI tu ap eyeBlink. |
| 1066 | Eye Follow Automation | ✅ | 32-facial-hand.js | `eyeFollowAutomation` |  |
| 1067 | Emotion Presets | ✅ | 32-facial-hand.js | `emotionPresets` |  |
| 1068 | Facial Symmetry | ✅ | 32-facial-hand.js | `facialSymmetry` |  |
| 1069 | Facial Weight Paint | 🟡 | 32-facial-hand.js | `facialWeightPaintData` | Chi du lieu weight goi y — can mesh de paint that. |
| 1070 | Facial Deformation Validation | 🟡 | 32-facial-hand.js | `facialDeformationValidation` | Chi kiem goc + ten xuong — khong co mesh de kiem bien dang that. |

## 1071-1085 — Constraints (co ban)

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1071 | Copy Location | ✅ | 30-constraints.js | `copyLocation` |  |
| 1072 | Copy Rotation | ✅ | 30-constraints.js | `copyRotation` |  |
| 1073 | Copy Scale | ✅ | 30-constraints.js | `copyScale` |  |
| 1074 | Copy Transforms | ✅ | 30-constraints.js | `copyTransforms` |  |
| 1075 | Child Of | ✅ | 30-constraints.js | `childOf` |  |
| 1076 | Maintain Offset | ✅ | 30-constraints.js | `createConstraint (maintainOffset)` |  |
| 1077 | Limit Location | ✅ | 30-constraints.js | `limitLocation` |  |
| 1078 | Limit Rotation | ✅ | 30-constraints.js | `limitRotation` |  |
| 1079 | Limit Scale | ✅ | 30-constraints.js | `limitScale` |  |
| 1080 | Limit Distance | ✅ | 30-constraints.js | `limitDistance` |  |
| 1081 | Transform | ✅ | 30-constraints.js | `transform` |  |
| 1082 | Transformation Mapping | ✅ | 30-constraints.js | `transform (mapping)` |  |
| 1083 | Clamp To | ✅ | 30-constraints.js | `clampTo` |  |
| 1084 | Floor Constraint | ✅ | 30-constraints.js | `floor` |  |
| 1085 | Action Constraint | ✅ | 30-constraints.js | `action` |  |

## 1086-1095 — Constraints (track / IK)

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1086 | Track To | ✅ | 30-constraints.js | `trackTo` |  |
| 1087 | Damped Track | ✅ | 30-constraints.js | `dampedTrack` |  |
| 1088 | Locked Track | ✅ | 30-constraints.js | `lockedTrack` |  |
| 1089 | Stretch To | ✅ | 30-constraints.js | `stretchTo` |  |
| 1090 | Spline IK | ✅ | 30-constraints.js | `splineIK` |  |
| 1091 | IK Solver | ✅ | 30-constraints.js | `ikSolver` |  |
| 1092 | Aim Constraint | ✅ | 30-constraints.js | `aim` |  |
| 1093 | Look At Constraint | ✅ | 30-constraints.js | `lookAt` |  |
| 1094 | Target Tracking | ✅ | 30-constraints.js | `targetTracking` |  |
| 1095 | Direction Tracking | ✅ | 30-constraints.js | `directionTracking` |  |

## 1096-1110 — Constraints (parent / follow)

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1096 | Parent Constraint | ✅ | 30-constraints.js | `parent` |  |
| 1097 | Space Switching | ✅ | 30-constraints.js | `spaceSwitching` |  |
| 1098 | World Space Parent | ✅ | 30-constraints.js | `spaceSwitching (world)` |  |
| 1099 | Local Space Parent | ✅ | 30-constraints.js | `spaceSwitching (local)` |  |
| 1100 | Follow Target | ✅ | 30-constraints.js | `followTarget` |  |
| 1101 | Follow Path | ✅ | 30-constraints.js | `followPath` |  |
| 1102 | Follow Bone | ✅ | 30-constraints.js | `followBone` |  |
| 1103 | Follow Object | ✅ | 30-constraints.js | `followObject` |  |
| 1104 | Follow Curve | ✅ | 30-constraints.js | `followCurve` |  |
| 1105 | Surface Attachment | ✅ | 30-constraints.js | `surfaceAttachment` |  |
| 1106 | Object Attachment | ✅ | 30-constraints.js | `objectAttachment` |  |
| 1107 | Bone Attachment | ✅ | 30-constraints.js | `boneAttachment` |  |
| 1108 | Dynamic Parent | ✅ | 30-constraints.js | `dynamicParent` |  |
| 1109 | Parent Blending | ✅ | 30-constraints.js | `parentBlending` |  |
| 1110 | Parent Offset | ✅ | 30-constraints.js | `parentOffset` |  |

## 1111-1125 — Constraint Stack / Quan ly

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1111 | Constraint Influence | ✅ | 30-constraints.js | `setInfluence` |  |
| 1112 | Constraint Weight | ✅ | 30-constraints.js | `setWeight` |  |
| 1113 | Constraint Priority | ✅ | 30-constraints.js | `setPriority` |  |
| 1114 | Constraint Muting | ✅ | 30-constraints.js | `muteConstraint` |  |
| 1115 | Constraint Lock | ✅ | 30-constraints.js | `lockConstraint` |  |
| 1116 | Constraint Stacking | ✅ | 30-constraints.js | `createConstraintStack / addConstraint` |  |
| 1117 | Constraint Reordering | ✅ | 30-constraints.js | `reorderConstraint` |  |
| 1118 | Constraint Duplication | ✅ | 30-constraints.js | `duplicateConstraint` |  |
| 1119 | Constraint Mirroring | ✅ | 30-constraints.js | `mirrorConstraint` |  |
| 1120 | Constraint Baking | ✅ | 30-constraints.js | `bakeConstraints` |  |
| 1121 | Constraint Validation | ✅ | 30-constraints.js | `validateConstraints` |  |
| 1122 | Constraint Debugging | ✅ | 30-constraints.js | `debugConstraint` |  |
| 1123 | Constraint Graph | ✅ | 30-constraints.js | `constraintGraph` |  |
| 1124 | Constraint Dependency | ✅ | 30-constraints.js | `constraintGraph / driverDependencies` |  |
| 1125 | Constraint Presets | ✅ | 30-constraints.js | `constraintPresets` |  |

## 1126-1160 — Custom Bone Shapes / Controllers

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1126 | Custom Bone Shapes | ✅ | 31-drivers.js | `createControllerShape` |  |
| 1127 | Circle Controls | ✅ | 31-drivers.js | `createControllerShape (circle)` |  |
| 1128 | Square Controls | ✅ | 31-drivers.js | `createControllerShape (square)` |  |
| 1129 | Sphere Controls | ✅ | 31-drivers.js | `createControllerShape (sphere)` |  |
| 1130 | Arrow Controls | ✅ | 31-drivers.js | `createControllerShape (arrow)` |  |
| 1131 | Cross Controls | ✅ | 31-drivers.js | `createControllerShape (cross)` |  |
| 1132 | Hand Controls | ✅ | 31-drivers.js | `createControllerShape (hand)` |  |
| 1133 | Foot Controls | ✅ | 31-drivers.js | `createControllerShape (foot)` |  |
| 1134 | IK Target Shapes | ✅ | 31-drivers.js | `createControllerShape (ikTarget)` |  |
| 1135 | Pole Target Shapes | ✅ | 31-drivers.js | `createControllerShape (poleTarget)` |  |
| 1136 | Root Controller | ✅ | 31-drivers.js | `createControllerSet (root)` |  |
| 1137 | Global Controller | ✅ | 31-drivers.js | `createControllerSet (global)` |  |
| 1138 | Local Controller | ✅ | 31-drivers.js | `createControllerShape (local)` |  |
| 1139 | Master Controller | ✅ | 31-drivers.js | `createControllerSet (master)` |  |
| 1140 | Secondary Controller | ✅ | 31-drivers.js | `createControllerSet (secondary)` |  |
| 1141 | Controller Color | ✅ | 31-drivers.js | `setControllerColor` |  |
| 1142 | Controller Scale | ✅ | 31-drivers.js | `setControllerScale` |  |
| 1143 | Controller Visibility | ✅ | 31-drivers.js | `setControllerVisibility` |  |
| 1144 | Controller Lock | ✅ | 31-drivers.js | `lockController` |  |
| 1145 | Controller Selection | ✅ | 31-drivers.js | `createControllerSet (chon theo bone)` |  |
| 1146 | Controller Grouping | ✅ | 31-drivers.js | `createControllerShape (group)` |  |
| 1147 | Controller Parenting | ✅ | 31-drivers.js | `createControllerShape (parent)` |  |
| 1148 | Controller Mirroring | ✅ | 31-drivers.js | `mirrorController` |  |
| 1149 | Controller Duplication | ✅ | 31-drivers.js | `duplicateController` |  |
| 1150 | Controller Reset | ✅ | 31-drivers.js | `resetController` |  |
| 1151 | Controller Snap | ✅ | 31-drivers.js | `snapController` |  |
| 1152 | Controller Offset | ✅ | 31-drivers.js | `createControllerShape (offset/position)` |  |
| 1153 | Controller Space Switching | ✅ | 31-drivers.js | `spaceSwitching (module 30)` |  |
| 1154 | Controller Transform Limits | 🟡 | 31-drivers.js | `lockController / setControllerScale` | Chua co min/max transform rieng — gioi han qua lock/scale. |
| 1155 | Controller Animation | 🟡 | 31-drivers.js | `— (du lieu controller)` | Controller chi la du lieu — chua co binding animation/keyframe that. |
| 1156 | Controller Keyframe | 🟡 | 31-drivers.js | `— (du lieu controller)` | Controller chi la du lieu — chua co luu keyframe that. |
| 1157 | Controller Presets | ✅ | 31-drivers.js | `footRollPresets / rigConfigurationPresets` |  |
| 1158 | Controller Library | ✅ | 31-drivers.js | `createControllerSet` |  |
| 1159 | Controller Naming | ✅ | 31-drivers.js | `createControllerShape (bone/name)` |  |
| 1160 | Controller Validation | ✅ | 31-drivers.js | `validateController` |  |

## 1846-1875 — Custom Rig Properties / Attributes

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1846 | Custom Rig Properties | ✅ | 31-drivers.js | `customRigProperties` |  |
| 1847 | Custom Bone Properties | ✅ | 31-drivers.js | `customBoneProperties` |  |
| 1848 | Custom Controller Properties | ✅ | 31-drivers.js | `customControllerProperties` |  |
| 1849 | Integer Attributes | ✅ | 31-drivers.js | `createCustomAttribute (integer)` |  |
| 1850 | Float Attributes | ✅ | 31-drivers.js | `createCustomAttribute (float)` |  |
| 1851 | Boolean Attributes | ✅ | 31-drivers.js | `createCustomAttribute (boolean)` |  |
| 1852 | Enum Attributes | ✅ | 31-drivers.js | `createCustomAttribute (enum)` |  |
| 1853 | Slider Attributes | ✅ | 31-drivers.js | `createCustomAttribute (slider)` |  |
| 1854 | Dropdown Attributes | ✅ | 31-drivers.js | `createCustomAttribute (dropdown)` |  |
| 1855 | Toggle Controls | ✅ | 31-drivers.js | `createCustomAttribute (toggle)` |  |
| 1856 | Visibility Controls | ✅ | 31-drivers.js | `createCustomAttribute (visibility)` |  |
| 1857 | IK/FK Attribute | ✅ | 31-drivers.js | `customRigProperties.ikfkBlend` |  |
| 1858 | Stretch Attribute | ✅ | 31-drivers.js | `customRigProperties.stretch` |  |
| 1859 | Twist Attribute | ✅ | 31-drivers.js | `customRigProperties.twist` |  |
| 1860 | Foot Roll Attribute | ✅ | 31-drivers.js | `customRigProperties.footRoll` |  |
| 1861 | Finger Curl Attribute | ✅ | 31-drivers.js | `customRigProperties.fingerCurl` |  |
| 1862 | Finger Spread Attribute | ✅ | 31-drivers.js | `customRigProperties.fingerSpread` |  |
| 1863 | Hand Pose Attribute | ✅ | 31-drivers.js | `customRigProperties.handPose` |  |
| 1864 | Facial Expression Attribute | ✅ | 31-drivers.js | `customRigProperties.facialExpression` |  |
| 1865 | Eye Look Attribute | ✅ | 31-drivers.js | `customRigProperties.eyeLook` |  |
| 1866 | Mouth Open Attribute | ✅ | 31-drivers.js | `customRigProperties.mouthOpen` |  |
| 1867 | Jaw Control Attribute | ✅ | 31-drivers.js | `customRigProperties.jawControl` |  |
| 1868 | Spine Bend Attribute | ✅ | 31-drivers.js | `customRigProperties.spineBend` |  |
| 1869 | Spine Twist Attribute | ✅ | 31-drivers.js | `customRigProperties.spineTwist` |  |
| 1870 | Body Lean Attribute | ✅ | 31-drivers.js | `customRigProperties.bodyLean` |  |
| 1871 | Root Motion Attribute | ✅ | 31-drivers.js | `customRigProperties.rootMotion` |  |
| 1872 | Character Scale Attribute | ✅ | 31-drivers.js | `customRigProperties.characterScale` |  |
| 1873 | Animation Speed Attribute | ✅ | 31-drivers.js | `customRigProperties.animationSpeed` |  |
| 1874 | Motion Intensity Attribute | ✅ | 31-drivers.js | `customRigProperties.motionIntensity` |  |
| 1875 | Rig Configuration Presets | ✅ | 31-drivers.js | `rigConfigurationPresets` |  |

## 1876-1900 — Drivers

| So | Ten | Trang thai | Module | Ham | Ghi chu |
|---:|---|---|---|---|---|
| 1876 | Driver Editor | ✅ | 31-drivers.js | `createDriver (editor du lieu)` |  |
| 1877 | Driver Creation | ✅ | 31-drivers.js | `createDriver` |  |
| 1878 | Driver Deletion | ✅ | 31-drivers.js | `deleteDriver` |  |
| 1879 | Driver Variables | ✅ | 31-drivers.js | `createDriverVariable` |  |
| 1880 | Driver Expressions | ✅ | 31-drivers.js | `validateExpression / parseExpression` |  |
| 1881 | Driver Functions | ✅ | 31-drivers.js | `listDriverFunctions` |  |
| 1882 | Driver Evaluation | ✅ | 31-drivers.js | `evaluateDriver` |  |
| 1883 | Driver Dependencies | ✅ | 31-drivers.js | `driverDependencies` |  |
| 1884 | Driver Debugging | ✅ | 31-drivers.js | `debugDriver` |  |
| 1885 | Driver Validation | ✅ | 31-drivers.js | `validateDriver` |  |
| 1886 | Property-to-Bone Driver | ✅ | 31-drivers.js | `propertyToBoneDriver` |  |
| 1887 | Bone-to-Bone Driver | ✅ | 31-drivers.js | `boneToBoneDriver` |  |
| 1888 | Rotation-to-Scale Driver | ✅ | 31-drivers.js | `rotationToScaleDriver` |  |
| 1889 | Distance-to-Property Driver | ✅ | 31-drivers.js | `distanceToPropertyDriver` |  |
| 1890 | Location-to-Property Driver | ✅ | 31-drivers.js | `locationToPropertyDriver` |  |
| 1891 | IK/FK Driver | ✅ | 31-drivers.js | `ikfkDriver` |  |
| 1892 | Visibility Driver | ✅ | 31-drivers.js | `visibilityDriver` |  |
| 1893 | Finger Curl Driver | ✅ | 31-drivers.js | `fingerCurlDriver` |  |
| 1894 | Foot Roll Driver | ✅ | 31-drivers.js | `footRollDriver` |  |
| 1895 | Facial Driver | ✅ | 31-drivers.js | `facialDriver` |  |
| 1896 | Automatic Pose Driver | ✅ | 31-drivers.js | `automaticPoseDriver` |  |
| 1897 | Corrective Shape Driver | ✅ | 31-drivers.js | `correctiveShapeDriver` |  |
| 1898 | Transform Mapping Driver | ✅ | 31-drivers.js | `transformMappingDriver` |  |
| 1899 | Expression-Based Rig Logic | ✅ | 31-drivers.js | `expressionBasedRigLogic` |  |
| 1900 | Rig Logic Graph | ✅ | 31-drivers.js | `rigLogicGraph` |  |

C: ✅ 437 / 🟡 32 / ❌ 1 (tổng 470)

Gioi han chung: cac muc 🟡 ve deformation / weight / skinning / collision chi la du lieu he so vi khong co mesh that trong RIGA 2.0 (demo rigid-segment); muc ❌ duy nhat la 1061 Audio Lip Sync (can audio backend).