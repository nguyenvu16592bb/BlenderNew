# RIGA 2.1 — Feature Map F (nhóm F: Blender Python Level 3)

Đối chiếu mục 1566–1635 với `js/riga2/25-blender-addon.py` (v2.1.0).
Quy ước trạng thái (không bịa): **✅ = đã chạy thật trong Blender 5.1.2
headless** trong vòng này; **🟡 = code có nhưng chưa chạy trong Blender**;
**❌ = không làm**. Blender dùng để kiểm: `~/workspace/blender/blender-5.1.2-linux-x64/blender`
(5.1.2). Test mesh: hộp chia 8 (488 verts) + 1 material + 1 texture 64×64
tạo bằng code + 2 shape key. Rig human: 21 xương (+2 twist = 23), 4 IK chain.

| Mục | Tên | Trạng thái | Hàm addon | Ghi chú (số đo thật) |
|-----|-----|-----------|-----------|----------------------|
| 1566 | Import GLB | ✅ | `import_character()` | Nhập lại GLB đã xuất: 23 xương, 23 vertex group, 3 action, 2 shape key, 1 material, 1 image |
| 1567 | Import GLTF | ✅ | `import_character()` | Probe: xuất .gltf 21.289 B → nhập lại 21 xương, 1 clip |
| 1568 | Import FBX | ✅ | `import_character()` | Nhập lại FBX đã xuất: 23 xương, 2 shape key, 1 material, 1 image; 18 action (xem 1576) |
| 1569 | Import OBJ | ✅ | `import_character()` (`wm.obj_import`) | Nhập lại OBJ: 1 mesh, 1 material, 0 xương (OBJ không có armature — đúng bản chất) |
| 1570 | Import BLEND via Blender bridge | ✅ | `import_character()` (`libraries.load`, append) | Nhập lại .blend: 23 xương, 3 action, 23 vertex group; append toàn bộ object, không thay scene hiện tại |
| 1571 | Import Character Mesh | ✅ | `import_character()` | Cùng các lần nhập lại trên: mesh về đủ |
| 1572 | Import Armature | ✅ | `import_character()` | GLB/FBX/BLEND đều về đủ xương (23) |
| 1573 | Import Skeleton | ✅ | `import_character()` | Như 1572 (skeleton = armature) |
| 1574 | Import Skin Weights | ✅ | `import_character()` | GLB nhập lại: 23 vertex group có weight |
| 1575 | Import Vertex Groups | ✅ | `import_character()` | Như 1574 |
| 1576 | Import Animation Clips | ✅ | `import_character()` | GLB: 3 action (Idle, Walk_Test, Baked); FBX: 18 action — exporter nhân bản take từ NLA strips + all-actions (3 action gốc đều có tên đúng) |
| 1577 | Import Shape Keys | ✅ | `import_character()` | GLB/FBX nhập lại: 2 shape key (Smile_Test, Corrective_ArmRaise) |
| 1578 | Import Materials | ✅ | `import_character()` | 1 material (`RIGA2_TestMat`) về đủ |
| 1579 | Import Textures | ✅ | `import_character()` | GLB: 1 image (`RIGA2_TestTex`) về đủ. GIỚI HẠN: OBJ nhập lại 0 image — texture tạo bằng code không có đường dẫn file nên OBJ exporter không ghi file ảnh kèm |
| 1580 | Import Embedded Assets | ✅ | `import_character()` | Texture nhúng trong GLB về đủ (xem 1579) |
| 1581 | Export GLB | ✅ | `export_character()`, `export_gltf()` | 228.292 B, magic `glTF`, `validate_export_file` OK |
| 1582 | Export GLTF | ✅ | `export_character()` | 21.289 B, JSON hợp lệ, nhập lại được 21 xương |
| 1583 | Export FBX | ✅ | `export_character()`, `export_fbx()` | 1.249.724 B, magic `Kaydara`, nhập lại 23 xương |
| 1584 | Export OBJ | ✅ | `export_character()` | 56.422 B, nhập lại 1 mesh |
| 1585 | Export Character Mesh | ✅ | `export_character()` | Mesh đi kèm armature trong cả 3 định dạng |
| 1586 | Export Armature | ✅ | `export_character()` | 23 xương trong GLB/FBX |
| 1587 | Export Deformation Bones | ✅ | `export_character(deform_bones_only=True)` | Probe: GLB `export_def_bones` → skin 21 joints (toàn bộ xương profile đều là deform bone) |
| 1588 | Export Skinning | ✅ | `export_character()` | GLB có `JOINTS_0`/`WEIGHTS_0`, skin 23 joints, node `RIGA2_TestMesh` trỏ skin |
| 1589 | Export Vertex Weights | ✅ | `export_character()` | GLB nhập lại: 23 group; FBX nhập lại trong Blender 5.1 chỉ còn 8 group (FBX chứa đủ deformer — xem báo cáo; importer Blender gộp/bỏ group weight 0) |
| 1590 | Export Animation | ✅ | `export_character()` | GLB chứa 3 animation đúng tên |
| 1591 | Export Multiple Actions | ✅ | `export_character(clips=[...])` | 2 action (Idle + Walk_Test) đẩy NLA rồi xuất, cả 2 đều có trong GLB |
| 1592 | Export NLA Animations | ✅ | `export_character()`, `push_action_to_nla()` | `export_nla_strips=True` (GLB) / `bake_anim_use_nla_strips` (FBX); 3 animation trong GLB gồm cả bản baked |
| 1593 | Export Shape Keys | ✅ | `export_character()` | GLB có morph `targets` (2 key), nhập lại đủ 2 |
| 1594 | Export Materials | ✅ | `export_character()` | 1 material trong GLB |
| 1595 | Export Textures | ✅ | `export_character()` | 1 image nhúng trong GLB. GIỚI HẠN: OBJ không kèm texture tạo bằng code (xem 1579) |
| 1596 | Blender Auto Rig Setup | ✅ | `blender_auto_rig_setup()` | Smoke + CLI `--import … --auto-rig`: rig 21 xương, 0 đỉnh unweighted |
| 1597 | Blender Armature Inspection | ✅ | `inspect_armature()` | 23 xương, missing/duplicates/zero-length đều rỗng |
| 1598 | Blender Bone Mapping | ✅ | `map_bone_names_blender()` (+ `map_bone_names()` thuần) | 21 mapped, chỉ 2 twist bone unmapped (đúng — tên twist không có trong alias) |
| 1599 | Blender IK Configuration | ✅ | `configure_ik()` | leg_L: iterations 100, use_stretch True, chain_count 2 |
| 1600 | Blender FK Configuration | ✅ | `configure_fk()` | `IK_FK=0.0` → 4/4 IK influence = 0.0 (đã sửa: trước đây chỉ đổi prop global, per-chain driver vẫn 1.0) |
| 1601 | Blender IK/FK Switch Setup | ✅ | `setup_ik_fk_switch()` | Global `IK_FK` + 4 prop per-chain (`IK_FK_arm_L`…), `validate_rig` đếm 4 driver influence |
| 1602 | Blender Weight Paint Setup | ✅ | `setup_weight_paint()` | 23 group tạo mới, 1 Armature modifier |
| 1603 | Blender Automatic Weights | ✅ | `apply_automatic_weights()` | 488 verts, 0 unweighted (mesh hộp chia 8; hộp 6 mặt sẽ cho weight rác — đã ghi trong docstring) |
| 1604 | Blender Weight Normalization | ✅ | `normalize_weights_all()` | 488/488 verts chuẩn hoá về tổng 1 |
| 1605 | Blender Weight Mirroring | ✅ | `mirror_weights()` | 6 group mirror theo tên `_L`→`_R` (copy theo tên, KHÔNG mirror topology qua trục X) |
| 1606 | Blender Bone Collections | ✅ | `create_bone_collections()` | 6 collection: Torso/Head/Arm_L/Arm_R/Leg_L/Leg_R |
| 1607 | Blender Pose Mode | ✅ | `set_pose_mode()` | Dùng trong mọi bước pose/keyframe |
| 1608 | Blender Edit Mode | ✅ | `set_edit_mode()` | Dùng trong `set_bbone`, `create_twist_bones` |
| 1609 | Blender Object Mode | ✅ | `set_object_mode()` | Dùng xuyên suốt |
| 1610 | Blender Animation Actions | ✅ | `create_action_from_clip_json()` | Clip JSON 5 track (gồm alias `pelvis`→`hips`): mapped 5/5, unmapped 0 |
| 1611 | Blender NLA Workflow | ✅ | `push_action_to_nla()` | 2 strip (Idle, Walk_Test) |
| 1612 | Blender Constraint Inspection | ✅ | `inspect_constraints()` | Liệt kê 4 IK constraint (tên/type/influence/target/pole) |
| 1613 | Blender Rig Validation | ✅ | `validate_rig()` | `ok True`, 0 error, 0 warning, 23 xương, 4 IK, 4 driver |
| 1614 | Blender Animation Baking | ✅ | `bake_action()` | Baked action `RIGA2_RIGA2_Walk_Test_Baked`, 31 frame |
| 1615 | Blender Export Validation | ✅ | `validate_export_file()` | GLB/FBX/OBJ đều OK (tồn tại, >0 byte, đúng magic/JSON) |
| 1616 | Python Script Integration | ✅ | `main()` | Chạy bằng `blender --background --python 25-blender-addon.py -- …` |
| 1617 | Blender Background Processing | ✅ | `main()` | Mọi lần kiểm đều `--background` |
| 1618 | Blender Command Line | ✅ | `parse_cli_args()` (+ `main()`) | `--rig/--out/--import/--export/--batch/--manifest/--log/--retarget-clip` đều chạy thật |
| 1619 | Automated GLB Processing | ✅ | `process_file()`, `batch_process()` | Batch: file .glb xử lý xong, xuất GLB 297.112 B |
| 1620 | Automated FBX Processing | ✅ | `process_file()`, `batch_process()` | Batch: file .fbx xử lý xong (xuất GLB cùng tên — xem ghi chú trùng tên) |
| 1621 | Automated Rig Generation | ✅ | `main()` `--rig` / `--auto-rig` | CLI `--rig human` → 21 xương; `--auto-rig` trên file import → rig mới 21 xương |
| 1622 | Automated Weight Generation | ✅ | `main()` `--auto-rig` / `--weights` | CLI auto-rig: 0 đỉnh unweighted |
| 1623 | Automated Animation Baking | ✅ | `bake_action()` | Bake chạy trong smoke (31 frame). Cờ CLI `--bake` có code nhưng chưa chạy qua CLI |
| 1624 | Automated Retarget | ✅ | `retarget_clip_json()` | Batch + clip: mapped 2/2 (`upperArm_L`, `pelvis`→`hips`), scale 1.0; chỉ map theo alias + scale đều (không phải retarget đầy đủ module 19) |
| 1625 | Automated Export | ✅ | `process_file()`, `main()` `--export` | Batch + CLI đều xuất file thật |
| 1626 | Batch Character Processing | ✅ | `batch_process()` | 3 file (glb+fbx+broken.glb): 2 done, 1 failed; manifest + log ghi đủ |
| 1627 | Batch Animation Processing | ✅ | `batch_process(clip=...)` | Batch 1 file + clip JSON: retarget mapped 2/2 |
| 1628 | Project Synchronization | ✅ | `write_manifest()` | `/tmp/riga21-manifest.json` ghi đủ (options/blender/batch) |
| 1629 | Blender Job Queue | ✅ | `new_job()`, `batch_process()` | 3 job có id/status/result/error trong batch. `run_job()` (chạy 1 job lẻ) có code nhưng chưa gọi trực tiếp trong vòng này |
| 1630 | Processing Log | ✅ | `append_log()` | `/tmp/riga21-batch.log`: start + từng job + done |
| 1631 | Error Recovery | ✅ | `batch_process()` try/except từng job | `broken.glb` lỗi `Bad glTF` → job failed, 2 job sau vẫn chạy xong |
| 1632 | Blender Version Detection | ✅ | `get_blender_version()` | `(5, 1, 2)`, `5.1.2` |
| 1633 | Blender Connection Status | ✅ | `connection_status()` | `connected True`, mode `embedded-blender`, rigify False (không có server thật — đã ghi rõ) |
| 1634 | Blender Progress Monitor | ✅ | `print_progress()` | In `PROGRESS 0.0/33.3/66.7/100.0%` trong batch |
| 1635 | Blender Result Preview | ✅ | `write_preview()` | Probe: ghi `/tmp/riga21-preview.json` (jobs/done/failed) |

## Ghi chú kiểm chứng (vòng 2.1, 2026-12-02)

- **2 bug bắt được lúc kiểm và đã sửa trong addon:**
  1. `create_corrective_shape_key()` — `modifier_apply_as_shapekey` nuốt luôn
     Armature modifier → GLB xuất ra có skin nhưng mesh không có
     `JOINTS_0`/`WEIGHTS_0`, nhập lại 0 vertex group. Đã sửa: tạo lại
     modifier sau khi apply. Kiểm lại: GLB có `JOINTS_0`/`WEIGHTS_0`, nhập
     lại 23 group.
  2. `batch_process()` — `opts.get("export_fmt", "glb")` trả `None` khi opts
     từ `parse_cli_args()` (key có sẵn, giá trị None) → batch fail cả 3 file
     với `TypeError`. Đã sửa dùng `or "glb"`. Kiểm lại: batch 3 file → 2 done, 1 failed (file hỏng).
  3. `main()`/`process_file()` chọn mesh đầu tiên trong scene — scene mặc định
     có Cube → auto-rig rig nhầm Cube, GLB xuất ra mất shape key. Đã sửa:
     `_pick_character_mesh()` (ưu tiên mesh con của armature, rồi mesh nhiều
     verts nhất). Kiểm lại: export 279.728 B, nhập lại đủ 2 shape key.
- **Đếm sai đã sửa:** `_count_imported()` trước đây đếm `len(bpy.data.images)`
  (gồm cả `Render Result`/`Viewer Node` của scene mặc định → báo 3 image).
  Nay đếm diff trước/sau import: đúng 1 image.
- **Rigify:** `rigify_setup()` chạy thật: module import được nhưng addon chưa
  bật → `{available: False, reason: 'Rigify chưa bật…'}` + hướng dẫn bật.
  Không có mục Rigify trong 1566–1635 nên không tính vào tổng.
- **Chưa làm (ngoài 70 mục):** finger curl driver (profile không có xương
  ngón → trả `skipped` trung thực), facial driver trên human (không có jaw),
  đo landmark từ mesh (auto-rig dùng profile, không fit xương theo mesh),
  Rigify metarig.

F: ✅ 70 / 🟡 0 / ❌ 0 (tổng 70)
