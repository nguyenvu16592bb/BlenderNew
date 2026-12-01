# Feature Map — Nhóm A1: Bone Factory + Auto-Rig (RIGA 2.1)

Đối chiếu 200 mục RIGA 2.1 với code thật trong `~/workspace/blendernew-rig-v2/`
(Rigapro.html + `js/riga2/01–27b`, test `tests/test-27-a1.mjs` 130/0 (126 gốc + 4 ghi nhận lệch dấu L/R, vòng tích hợp 2.1)).
Không bịa trạng thái: ✅ chỉ khi hàm chạy được và đã test bằng node;
🟡 khi chỉ có dữ liệu/cờ/truy vấn mà chưa có UI hoặc chưa đủ;
❌ khi không có gì.

## Chú giải

- **✅ làm thật** — hàm tồn tại, chạy được trên node, đã có test.
- **🟡 một phần** — có dữ liệu/cờ/truy vấn nhưng chưa có UI, hoặc chỉ làm được một phía.
- **❌ chưa có trên web** — không có hàm/UI nào làm việc này.
- **"Detection" ở mục 71–100 = suy từ bounding box/parts (module 07)**, KHÔNG phải
  nhận diện AI từ ảnh/video; không đọc mesh thật (không vertices/skin/weight).
- **Lưu ý L/R:** profile 03–06 đặt `_L` ở −X; module 07 khi KHÔNG có part box
  suy `_L` ở +X. `autoBonePlacement` giữ vị trí landmark theo TÊN; bước naming
  trong `guidedAutoRig` đổi tên theo dấu x (L=−X) và báo warning khi 2 phía
  cùng tranh 1 tên (vd arm_L đo ở −X, arm_R suy ra cũng ở −X).
- **Template rig (137–166)** = profile skeleton thuần (bones+proportions+hinge)
  theo schema CONTRACT — chưa có control rig, skin/weight, clip animation thật
  (clip chỉ là tên; build clip ở 13–17).

| # | Tên | TT | Module / Hàm | Ghi chú |
|---|-----|----|--------------|---------|
| 1 | Create Bone | ✅ | 27 `createBone` | Thêm 1 xương; pos mặc định = tail parent |
| 2 | Create Child Bone | ✅ | 27 `createChildBone` | Con của xương cho trước |
| 3 | Create Parent Bone | ✅ | 27 `createParentBone` | Chèn xương phía trên xương con |
| 4 | Insert Bone | ✅ | 27 `insertBone` | Chèn giữa parent–child tại tỉ lệ t |
| 5 | Duplicate Bone | ✅ | 27 `duplicateBone` | Nhân bản xương (+subtree), tên duy nhất |
| 6 | Delete Bone | ✅ | 27 `deleteBone` | Reparent con hoặc xóa cả subtree |
| 7 | Rename Bone | ✅ | 27 `renameBone` | Đổi tên + parent ref; trùng tên → lỗi |
| 8 | Mirror Bone | ✅ | 27 `mirrorBone` | Đổi _L↔_R, đảo x; `replace` để ghi đè |
| 9 | Connect Bone | ✅ | 27 `connectBone` | Snap head về tail parent, `connected=true` |
| 10 | Disconnect Bone | ✅ | 27 `disconnectBone` | Gỡ cờ connected, giữ vị trí |
| 11 | Separate Bone | ✅ | 27 `separateBone` | Tách xương (+cây con) ra skeleton riêng |
| 12 | Merge Bone | ✅ | 27 `mergeBone` | Gộp 2 xương cha–con, length cộng dồn |
| 13 | Split Bone | ✅ | 27 `splitBone` | Chia 1 xương thành 2 tại tỉ lệ t |
| 14 | Extend Bone | ✅ | 27 `extendBone` | Kéo dài/rút ngắn, cây con dịch theo |
| 15 | Extrude Bone | ✅ | 27 `extrudeBone` | Đẻ xương mới từ tail xương gốc |
| 16 | Subdivide Bone | ✅ | 27 `subdivideBone` | Chia thành N đoạn bằng nhau |
| 17 | Add Bone Chain | ✅ | 27 `addBoneChain` | Chuỗi N xương theo hướng/dài |
| 18 | Add Bone Segment | ✅ | 27 `addBoneSegment` | 1 đoạn xương tại tail parent |
| 19 | Add Helper Bone | ✅ | 27 `addHelperBone` | Xương role helper + metadata |
| 20 | Add Deform Bone | ✅ | 27 `addDeformBone` | Xương role deform |
| 21 | Add Control Bone | ✅ | 27 `addControlBone` | Xương role control |
| 22 | Add Mechanism Bone | ✅ | 27 `addMechanismBone` | Xương role mechanism |
| 23 | Add Master Bone | ✅ | 27 `addMasterBone` | Xương master, parent=null |
| 24 | Add Root Bone | ✅ | 27 `addRootBone` | Xương root, parent=null |
| 25 | Add End Bone | ✅ | 27 `addEndBone` | Xương cuối chuỗi tại tail parent |
| 26 | Bone Position | ✅ | 27 `setBoneHead` (+`pos`); 11 pose `pos` | Đổi head (+cây con) |
| 27 | Bone Rotation | ✅ | 11 `rotateBone`; 02 `lerpPose` | Euler độ, pose map |
| 28 | Bone Scale | ❌ | — | Không có scale transform trên xương/pose ở đâu cả; chỉ có cờ `inheritScale` (27) và `vec3Scale` toán vector (02). Rigapro.html cũng không có control scale xương |
| 29 | Bone Length | ✅ | 27 `setBoneLength`; 11 `setBoneLength` | Đổi lengthM, cây con dịch theo |
| 30 | Bone Head Position | ✅ | 27 `setBoneHead` | Đổi head, cây con dịch theo delta |
| 31 | Bone Tail Position | ✅ | 27 `setBoneTail` | Đổi tail → tính lại lengthM |
| 32 | Bone Roll | ✅ | 27 `setBoneRoll`; 11 `setBoneRoll` | Roll độ, wrap (−180,180] |
| 33 | Bone Orientation | ✅ | 27 `setBoneOrientation`; 27b `autoBoneOrientation` | Tính roll từ hướng (quy ước mặt phẳng trước) |
| 34 | Bone Local Axis | 🟡 | 02 Euler/quat + `rollDeg` | Trục local được định nghĩa ngầm qua roll/Euler; không có hàm lấy/đổi local axis tường minh |
| 35 | Bone World Axis | 🟡 | 27 `pos` tuyệt đối | Pos tuyệt đối = world; không có hàm đổi world axis tường minh |
| 36 | Bone Parent Space | 🟡 | 03–06 `pos` tương đối cha | Profile lưu pos tương đối cha; không có hàm toParentSpace/fromParentSpace |
| 37 | Bone Local Space | 🟡 | 03–06 + 27 | Như 36: local space chỉ tồn tại qua pos tương đối, không có API chuyển đổi |
| 38 | Bone Inherit Rotation | ✅ | 27 `setBoneInheritRotation` | Cờ `inheritRotation` trên xương |
| 39 | Bone Inherit Scale | ✅ | 27 `setBoneInheritScale` | Chỉ cờ dữ liệu; chưa có engine áp dụng scale kế thừa (xem 28) |
| 40 | Bone Transform Lock | ✅ | 27 `lockBone`/`unlockBone` | Khóa position/rotation/scale theo trục (cờ dữ liệu — UI phải tự tôn trọng) |
| 41 | Skeleton Tree | ✅ | 27 `skeletonToTree`/`treeToSkeleton` | Cây lồng nhau từ danh sách phẳng |
| 42 | Parent-Child Relationship | ✅ | 03–06 `parent`; 27 mọi op | Quan hệ cha–con qua `parent` |
| 43 | Multi-Level Hierarchy | ✅ | 03–06 + 27 | Profile nhiều tầng; factory giữ nguyên |
| 44 | Bone Group | ❌ | — | Không có khái niệm group xương |
| 45 | Bone Collection | ❌ | — | Không có collection |
| 46 | Bone Filtering | 🟡 | 27 `findBones` (predicate) | Lọc được ở tầng dữ liệu; chưa có UI filter |
| 47 | Bone Search | ✅ | 27 `findBones` | Tìm theo chuỗi/RegExp/hàm/object |
| 48 | Bone Visibility | 🟡 | 27 `setBoneVisible` + cờ `visible` | Chỉ cờ dữ liệu; renderer Rigapro.html chưa nối flag |
| 49 | Bone Lock | ✅ | 27 `lockBone` | Khóa transform theo trục |
| 50 | Bone Selection | 🟡 | Rigapro.html Skeleton Editor | Bấm 1 xương để chọn trên web; không có selection state trong module thuần |
| 51 | Multi-Bone Selection | ❌ | — | Không có multi-select ở đâu |
| 52 | Select Children | ✅ | 27 `selectChildren` | Trả danh sách tên con (đệ quy tùy chọn) |
| 53 | Select Parents | ✅ | 27 `selectParents` | Trả chuỗi cha lên tới root |
| 54 | Select Connected Bones | ✅ | 27 `selectConnectedBones` | Duyệt qua cạnh `connected=true` |
| 55 | Select Mirror Bones | ✅ | 27 `selectMirrorBones` | Trả tên đối xứng nếu tồn tại |
| 56 | Bone Rename Batch | ✅ | 27 `renameBones` | Đổi tên hàng loạt, hoán đổi được |
| 57 | Bone Naming Convention | ✅ | CONTRACT + 27b `autoBoneNaming` | Quy ước tên + hàm áp dụng |
| 58 | Left/Right Prefix | ✅ | 27 `mirrorName`/`mirrorBone` + 27b `autoBoneNaming` | Hậu tố _L/_R theo dấu x |
| 59 | Bone Color Groups | 🟡 | 27 `setBoneColor` + `color` | Chỉ trường dữ liệu; renderer chưa nối |
| 60 | Bone Metadata | ✅ | 27 `setBoneMetadata` + `metadata` | Metadata tự do trên xương |
| 61 | Skeleton Create | ✅ | 03–06 profile + 27 `createSkeleton` + 27b `templateRig` | Tạo skeleton từ profile/template/trống |
| 62 | Skeleton Duplicate | ✅ | 27 `duplicateSkeleton` | Deep copy toàn bộ skeleton |
| 63 | Skeleton Mirror | ✅ | 27 `mirrorSkeleton` | Gương toàn bộ (đổi _L↔_R, đảo x) |
| 64 | Skeleton Reset | 🟡 | 11 `normalizeTPose` + rebuild từ profile | Reset = về T-pose/profile gốc; không có reset về trạng thái đã sửa |
| 65 | Skeleton Rebuild | 🟡 | 27b `templateRig` / 27 `createBoneTemplate` | Dựng lại từ tham số; không rebuild từ mesh |
| 66 | Skeleton Compare | ✅ | 27 `compareSkeletons` | added/removed/changed/same theo từng field |
| 67 | Skeleton Mapping | ✅ | 19 `buildBoneMap` | Map tên xương nguồn→đích + unmapped |
| 68 | Skeleton Import | ✅ | Rigapro.html Model Import | Import GLB/GLTF thật, xương hiện trong Skeleton Editor |
| 69 | Skeleton Export | ✅ | 21 `exportGlb` | Xuất GLB (mesh + skeleton + clip) |
| 70 | Skeleton Validation | ✅ | 27 `validateSkeleton`; 03–06 `validateProfile`; 20 `validateProfileRig` | Trùng tên, parent thiếu, length≤0, chuỗi đứt, root thiếu, vòng parent |
| 71 | Auto Character Detection | 🟡 | 07 `measureLandmarks` | Suy từ bounding box + parts; KHÔNG phải nhận diện AI từ ảnh/video |
| 72 | Human Body Detection | 🟡 | 07 `measureLandmarks` | Bbox + giả định tỉ lệ human; không phân biệt người/vật |
| 73 | Humanoid Classification | ❌ | — | Không có phân loại humanoid vs creature |
| 74 | Character Topology Analysis | ❌ | — | Không phân tích topology mesh |
| 75 | Mesh Shape Analysis | ❌ | — | Không đọc vertices/triangles mesh |
| 76 | Character Symmetry Detection | ❌ | — | Không có metric đối xứng (chỉ đo L/R riêng) |
| 77 | Character Height Detection | ✅ | 07 `estimateHeight` | Cao = max.y − min.y của bbox |
| 78 | Body Proportion Detection | ✅ | 07 `PROPORTIONS` + estimate*Y | head/torso/leg/arm ratio + mốc chiều cao |
| 79 | Head Detection | ✅ | 07 landmark `headCenter`/`headTop` | Từ part head hoặc suy theo tỉ lệ |
| 80 | Neck Detection | ✅ | 07 landmark `neck` | Từ đáy part head hoặc tỉ lệ |
| 81 | Shoulder Detection | ✅ | 07 landmark `shoulder_L/R` | Từ part arm hoặc mép torso |
| 82 | Chest Detection | ✅ | 07 landmark `chest` | Từ part torso |
| 83 | Spine Detection | ✅ | 07 landmark `spine` | Từ tâm part torso |
| 84 | Hip Detection | ✅ | 07 landmark `hipsCenter`/`hip_L/R` | Từ đáy torso / part leg |
| 85 | Arm Detection | ✅ | 07 landmark `shoulder/elbow/wrist/hand_L/R` | Từ part arm_L/R |
| 86 | Elbow Detection | ✅ | 07 landmark `elbow_L/R` | Giữa đoạn tay (part arm) |
| 87 | Wrist Detection | ✅ | 07 landmark `wrist_L/R` | Đầu xa part arm |
| 88 | Hand Detection | 🟡 | 07 landmark `hand_L/R` | Hand = đầu xa part arm (không có part bàn tay riêng) |
| 89 | Finger Detection | ❌ | — | Không có landmark ngón tay |
| 90 | Thigh Detection | 🟡 | 07 `hip/knee_L/R` | Đùi chỉ suy từ đoạn hip→knee của part leg |
| 91 | Knee Detection | ✅ | 07 landmark `knee_L/R` | Giữa đoạn chân (part leg) |
| 92 | Ankle Detection | ✅ | 07 landmark `ankle_L/R` | Đầu xa part leg |
| 93 | Foot Detection | ✅ | 07 landmark `foot_L/R` | Từ cổ chân hướng +Z |
| 94 | Toe Detection | 🟡 | 07 landmark `toe_L/R` | Suy tiếp từ foot, confidence 0.45–0.6 |
| 95 | Joint Landmark Detection | ✅ | 07 `measureLandmarks` | Trả dict landmark + confidence + source |
| 96 | Bone Length Estimation | ✅ | 27b `autoBonePlacement` | lengthM = khoảng cách landmark (vd upperArm = \|elbow−shoulder\|); 08 chỉ giữ lengthM profile |
| 97 | Joint Orientation Estimation | 🟡 | 27b `autoBoneOrientation` | Roll suy từ hướng xương; trục hinge lấy từ profile, không đo từ mesh |
| 98 | Body Axis Detection | 🟡 | 07 `centerX`/`centerZ` | Trục Y lên + mặt +Z là giả định cố định; chỉ tâm bbox là đo thật |
| 99 | Root Position Detection | 🟡 | 07 `hipsCenter`/`groundY` | Gốc = hipsCenter + mặt đất min.y từ bbox |
| 100 | Rest Pose Detection | 🟡 | 27b `autoRestPose` | Trả T-pose rot 0 theo vị trí skeleton; không "phát hiện" rest pose từ mesh |
| 101 | Generate Humanoid Skeleton | ✅ | 03 profile + 27b `templateRig('standard')` | 21 xương, cao 1.8 m |
| 102 | Generate Basic Skeleton | ✅ | 27b `templateRig('game'/'lowpoly')` | Khung cơ bản 19–21 xương |
| 103 | Generate Advanced Skeleton | ✅ | 27b `templateRig('advanced')` | 46 xương (spine 2 đoạn, ngón tay, twist) |
| 104 | Generate Game Skeleton | ✅ | 27b `templateRig('game')` | 21 xương, tỉ lệ game |
| 105 | Generate Animation Skeleton | 🟡 | 03–06 + 13–17 clips | Profile + clip procedural; không có loại skeleton riêng cho animation |
| 106 | Generate Deform Skeleton | 🟡 | 27 `addDeformBone` | Chỉ tạo xương deform theo role; không có generator deform skeleton hoàn chỉnh |
| 107 | Generate Control Skeleton | 🟡 | 27 `addControlBone` + 12 `createControlSet` | Control dạng dữ liệu; không có control rig hoàn chỉnh |
| 108 | Generate Mechanism Skeleton | 🟡 | 27 `addMechanismBone` | Chỉ tạo xương mechanism theo role |
| 109 | Generate Helper Skeleton | 🟡 | 27 `addHelperBone` | Chỉ tạo xương helper theo role |
| 110 | Generate Custom Skeleton | ✅ | 27b `templateRig('custom')` + 27 factory | Khung 5 xương để mở rộng bằng factory |
| 111 | Generate Spine Chain | ✅ | 27b template realistic/highpoly (`spineSegments`) + 27 `addBoneChain` | Chuỗi spine nhiều đoạn |
| 112 | Generate Neck Chain | 🟡 | 27b highpoly `neckSegments:2` + 27 `addBoneChain` | Profile thường chỉ 1 xương neck; chain phải tạo thêm tay |
| 113 | Generate Arm Chains | ✅ | 03–06 + 27b templates | Chuỗi tay đầy đủ 2 bên |
| 114 | Generate Leg Chains | ✅ | 03–06 + 27b templates | Chuỗi chân đầy đủ 2 bên |
| 115 | Generate Finger Chains | ✅ | 27b advanced/realistic/highpoly | Ngón tay 2–3 đoạn (tới 5 ngón) |
| 116 | Generate Foot Chains | ✅ | 03 profile `foot`+`toe` | Chuỗi bàn chân + ngón chân |
| 117 | Generate Facial Chains | ❌ | — | Không có chuỗi mặt; `jaw` chỉ là 1 xương đơn trong 04/05/06 |
| 118 | Generate Twist Bones | ✅ | 27b advanced/highpoly | Twist bones tay/chân (role helper, metadata twist) |
| 119 | Generate Roll Bones | 🟡 | 27 `rollDeg` + 27b `autoBoneRoll` | Có roll từng xương; không có generator roll-bone chain riêng |
| 120 | Generate IK Targets | ✅ | 12 `createIkTarget` + `ikChains` | 1 target/chain, vị trí effector |
| 121 | Generate Pole Targets | ✅ | 12 `createPoleTarget` + `ikChains.pole` | Pole từ dữ liệu chain |
| 122 | Generate Master Controls | 🟡 | 27 `addMasterBone` | Chỉ xương master; không có master control rig hoàn chỉnh |
| 123 | Generate Global Controls | 🟡 | 27 `addMasterBone`/`addRootBone` | Chỉ xương master/root; không có global control rig |
| 124 | Generate Root Controls | ✅ | 27 `addRootBone` | Xương root + control root |
| 125 | Generate Hand Controls | 🟡 | 27 `addControlBone` tại hand | Chỉ tạo xương control tại tay; không có hand control rig riêng |
| 126 | Generate Foot Controls | 🟡 | 27 `addControlBone` tại foot | Như 125 cho chân |
| 127 | Generate Body Controls | 🟡 | 27 `addControlBone` | Chỉ tạo xương control; không có body control rig |
| 128 | Generate Head Controls | 🟡 | 27 `addControlBone` tại head | Như 125 cho đầu |
| 129 | Generate Shoulder Controls | 🟡 | 27 `addControlBone` tại shoulder | Như 125 cho vai |
| 130 | Generate Elbow Controls | 🟡 | 27 `addControlBone` tại elbow | Như 125 cho khuỷu |
| 131 | Generate Knee Controls | 🟡 | 27 `addControlBone` tại knee | Như 125 cho gối |
| 132 | Generate Toe Controls | 🟡 | 27 `addControlBone` tại toe | Như 125 cho ngón chân |
| 133 | Generate Secondary Controls | 🟡 | 18 `addSecondaryMotion` | Secondary motion đuôi/tai có; control cho nó chỉ một phần |
| 134 | Generate Deformation Helpers | 🟡 | 27 `addDeformBone` | Chỉ tạo xương helper deform theo role |
| 135 | Generate Rig Deform Groups | ❌ | — | Không có deform group (xem 44–45) |
| 136 | Generate Mirror Skeleton | ✅ | 27 `mirrorSkeleton` | Gương toàn bộ skeleton |
| 137 | Standard Human Rig | ✅ | 27b `templateRig('standard')` | 21 xương, cao 1.8 m (khớp profile 03) |
| 138 | Advanced Human Rig | ✅ | 27b `templateRig('advanced')` | 46 xương: spine 2 đoạn, 4 ngón × 2 đoạn, twist |
| 139 | Game Character Rig | ✅ | 27b `templateRig('game')` | 21 xương, tỉ lệ game |
| 140 | Realistic Character Rig | ✅ | 27b `templateRig('realistic')` | 64 xương: spine 3 đoạn, 5 ngón × 3 đoạn, twist, jaw, ear |
| 141 | Cartoon Character Rig | ✅ | 27b `templateRig('cartoon')` | 21 xương, cao 1.4 m, đầu to (headRatio 0.25) |
| 142 | Chibi Character Rig | ✅ | 27b `templateRig('chibi')` | 21 xương, cao 1.0 m, đầu to (headRatio 0.33) |
| 143 | Anime Character Rig | ✅ | 27b `templateRig('anime')` | 21 xương, cao 1.65 m, chân dài |
| 144 | Low Poly Character Rig | ✅ | 27b `templateRig('lowpoly')` | 19 xương (không toe) |
| 145 | High Poly Character Rig | ✅ | 27b `templateRig('highpoly')` | 65 xương: spine 3 đoạn, neck 2 đoạn, 5 ngón × 3 đoạn, twist, jaw, ear |
| 146 | Stylized Character Rig | ✅ | 27b `templateRig('stylized')` | 21 xương, cao 1.75 m, đầu 0.18 |
| 147 | Male Character Rig | ✅ | 27b `templateRig('male')` | 21 xương, vai rộng 0.26, hông 0.10 |
| 148 | Female Character Rig | ✅ | 27b `templateRig('female')` | 21 xương, cao 1.65 m, vai 0.20, hông 0.13 |
| 149 | Child Character Rig | ✅ | 27b `templateRig('child')` | 21 xương, cao 1.2 m, đầu 0.20 |
| 150 | Elderly Character Rig | ✅ | 27b `templateRig('elderly')` | 21 xương, cao 1.65 m, gù nhẹ (hunch 0.03) |
| 151 | Muscle Character Rig | ✅ | 27b `templateRig('muscle')` | 21 xương, cao 1.85 m, vai 0.28 |
| 152 | Slim Character Rig | ✅ | 27b `templateRig('slim')` | 21 xương, vai 0.19, hông 0.09 |
| 153 | Fat Character Rig | ✅ | 27b `templateRig('fat')` | 21 xương, cao 1.7 m, hông 0.16 |
| 154 | Warrior Character Rig | ✅ | 27b `templateRig('warrior')` | 21 xương, cao 1.85 m, vai 0.27, tay dài |
| 155 | Martial Arts Character Rig | ✅ | 27b `templateRig('martialarts')` | 21 xương, hinge rộng (elbow 160°, knee 150°) |
| 156 | Creature Rig | ✅ | 27b `templateRig('creature')` | 27 xương, cao 1.5 m, đuôi 3 đoạn, sừng, hàm |
| 157 | Quadruped Rig | ✅ | 27b `templateRig('quadruped')` | 23 xương, 4 chân, đuôi 3 đoạn |
| 158 | Bird Rig | ✅ | 27b `templateRig('bird')` | 19 xương: cánh 2 đoạn, mỏ, lông đuôi 3 đoạn |
| 159 | Dragon Rig | ✅ | 27b `templateRig('dragon')` | 41 xương, cao 2.5 m, cánh 2 đoạn, đuôi 4 đoạn, sừng, cổ 2 đoạn |
| 160 | Monster Rig | ✅ | 27b `templateRig('monster')` | 38 xương, cao 2.4 m, 4 tay, cánh, đuôi 4 đoạn, sừng |
| 161 | Robot Rig | ✅ | 27b `templateRig('robot')` | 21 xương, cao 1.9 m, khớp hinge cứng (elbow/knee 90°) |
| 162 | Mechanical Rig | ✅ | 27b `templateRig('mechanical')` | 19 xương, cao 1.9 m, hinge cứng, không toe |
| 163 | Snake Rig | ✅ | 27b `templateRig('snake')` | 10 xương: head + chuỗi spine 10 đoạn nằm ngang |
| 164 | Spider Rig | ✅ | 27b `templateRig('spider')` | 27 xương: 8 chân × 3 đoạn (06 chỉ có 6 chân — template này 8 chân theo yêu cầu 2.1) |
| 165 | Insect Rig | ✅ | 27b `templateRig('insect')` | 25 xương: 6 chân × 3 đoạn, râu, cánh |
| 166 | Custom Creature Rig | ✅ | 27b `templateRig('custom')` | 5 xương khung tối thiểu để mở rộng bằng factory |
| 167 | Auto Bone Placement | ✅ | 27b `autoBonePlacement` | Từ landmark 07 + lengthM ước lượng; 08 `placeBones` làm nền |
| 168 | Auto Bone Orientation | ✅ | 27b `autoBoneOrientation` | Roll từ hướng xương; hinge về 0 |
| 169 | Auto Bone Roll | ✅ | 27b `autoBoneRoll` | Roll 0 cho xương hinge |
| 170 | Auto Bone Naming | ✅ | 27b `autoBoneNaming` | Trùng tên, _L/_R theo dấu x, thiếu hậu tố |
| 171 | Auto Bone Parenting | ✅ | 27b `autoBoneParenting` | Gắn parent theo tail gần nhất (maxDist) |
| 172 | Auto Bone Connection | ✅ | 27b `autoBoneConnection` | Nối xương gần tail parent (tolerance) |
| 173 | Auto Bone Mirroring | ✅ | 27b `autoBoneMirroring` | Tạo phía đối xứng còn thiếu |
| 174 | Auto Joint Alignment | ✅ | 27b `autoJointAlignment` | Snap xương connected về tail parent |
| 175 | Auto Rest Pose | ✅ | 27b `autoRestPose` | Pose map T-pose rot 0 |
| 176 | Auto Bind Pose | ✅ | 27b `autoBindPose` | Rest pose + cờ `bindPose` |
| 177 | Auto Skin Binding | ❌ | — | Không có skin/weight; demo rig rigid-segment, không có mesh thật để bind |
| 178 | Auto Weight Generation | ❌ | — | Cần mesh thật để tính weight theo khoảng cách xương–đỉnh |
| 179 | Auto Weight Cleanup | ❌ | — | Như 178 (không có weight để cleanup) |
| 180 | Auto Weight Normalization | ❌ | — | Như 178 (không có weight để normalize) |
| 181 | Auto IK Setup | 🟡 | 09 solver + 12 `createControlSet` + `ikChains` | Dữ liệu chain + solver có; không có hàm one-click setup IK |
| 182 | Auto FK Setup | 🟡 | 11 FK edit | Thao tác FK có; không có hàm auto setup FK |
| 183 | Auto IK/FK Controls | 🟡 | 10 `blendIkFk`/`ikToFk`/`fkToIk` + 12 controls + 22 UI panel | Blend/snap có; panel UI 22 chỉ một phần |
| 184 | Auto Pole Vector Setup | 🟡 | 12 `createPoleTarget` + `ikChains.pole` | Pole có trong dữ liệu chain; không có hàm tự đặt pole từ tư thế |
| 185 | Auto Foot Controls | 🟡 | 27 `addControlBone` tại foot | Như 126 |
| 186 | Auto Hand Controls | 🟡 | 27 `addControlBone` tại hand | Như 125 |
| 187 | Auto Spine Controls | 🟡 | 27 `addControlBone` tại spine | Như 127 cho cột sống |
| 188 | Auto Shoulder Controls | 🟡 | 27 `addControlBone` tại shoulder | Như 129 |
| 189 | Auto Rig Validation | ✅ | 27 `validateSkeleton` + 20 `validateProfileRig` | Validate cấu trúc + clip |
| 190 | Auto Rig Repair | ✅ | 27b `autoRigRepair` | Sửa trùng tên, parent thiếu, length 0, vòng parent, chuỗi đứt |
| 191 | One-Click Auto Rig | ✅ | 27b `oneClickAutoRig` (= guided pipeline API) + 08 `autoRig` (nút web) | Pipeline đầy đủ chạy 1 lần gọi; chưa có nút UI cho pipeline đầy đủ (nút web hiện tại chỉ chạy 08 measure+place) |
| 192 | Guided Auto Rig | ✅ | 27b `guidedAutoRig` | Checklist 11 bước chạy thật, trạng thái từng bước; chưa có UI panel |
| 193 | Manual Rig | ✅ | 27 factory + 11 FK edit + Rigapro Skeleton Editor | Làm tay hoàn toàn được |
| 194 | Semi-Automatic Rig | ✅ | 08 `autoRig` + sửa tay bằng 27 | Auto đặt rồi sửa tay |
| 195 | AI-Assisted Rig | ❌ | 27b `aiAssistedRig()` → `{ok:false}` | Cần model AI/backend — hàm trả lỗi rõ ràng, KHÔNG giả vờ |
| 196 | Template-Based Rig | ✅ | 27b `templateRig` | 30 template (137–166) |
| 197 | Landmark-Based Rig | ✅ | 08 `autoRig` + 27b `autoBonePlacement` | Rig từ landmark bounding box |
| 198 | Mesh-Based Rig | ❌ | 27b `meshBasedRig()` → `{ok:false}` | Cần đọc mesh thật (vertices) — 07 chỉ đọc bbox, KHÔNG giả vờ |
| 199 | Symmetry-Based Rig | 🟡 | 27 `mirrorBone`/`mirrorSkeleton` + 27b `autoBoneMirroring` | Mirror có; phát hiện đối xứng từ mesh thì không (xem 76 ❌) |
| 200 | Custom Skeleton Mapping | ✅ | 19 `buildBoneMap` + 27 factory custom | Map xương nguồn→đích + dựng skeleton tùy ý |

## Tổng kết

A1: ✅ 136 / 🟡 47 / ❌ 17 (tổng 200)
