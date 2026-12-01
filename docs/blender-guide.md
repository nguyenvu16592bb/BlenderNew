# RIGA 2.1 — Hướng dẫn chạy addon trong Blender 5.1 thật

File addon: `js/riga2/25-blender-addon.py` (v2.1.0, nhóm F). Chạy được 2 cách:
trong giao diện Blender, hoặc bằng dòng lệnh headless (không cần mở cửa sổ).
Mọi lệnh dưới đây đã chạy thật trên Blender 5.1.2 (VM Linux).

## Cách 1 — Trong giao diện Blender (từng bước)

1. Mở Blender 5.1 (bản blender.org — bản này đã kèm Rigify).
2. Vào workspace **Scripting** (tab trên cùng), hoặc mở **Text Editor**.
3. **Text → Open**, chọn file `js/riga2/25-blender-addon.py`.
4. Bấm **Run Script** (nút ▶ trên thanh Text Editor).
   - Kết quả: rig human dựng sẵn trong scene (21 xương, 4 IK chain,
     action Idle procedural) + panel **RIGA 2.0** xuất hiện ở sidebar
     3D Viewport (phím `N`).
5. Để dùng panel: sidebar **RIGA 2.0 → Build Rig** (human) hoặc
   **Build Monster Rig** (27 xương + đuôi/sừng).
6. Cài đặt vĩnh viễn như addon: **Edit → Preferences → Add-ons →
   Install…** → chọn file `.py` → tick **RIGA 2.0 Rig Builder**.
   Lần sau mở Blender là có sẵn panel, không cần Run Script nữa.

## Cách 2 — Dòng lệnh headless (không mở cửa sổ)

Đường dẫn Blender trên VM này:

```bash
BL=~/workspace/blender/blender-5.1.2-linux-x64/blender
cd ~/workspace/blendernew-rig-v2
```

### Dựng rig human, lưu .blend

```bash
$BL --background --python js/riga2/25-blender-addon.py -- \
  --rig human --out /tmp/riga21-test.blend
```

Đã kiểm: in ra `RIGA2.1-REPORT {...}` (JSON), file `.blend` 100.717 B,
mở lại có đủ 21 xương + action Idle.

### Nhập file nhân vật, auto-rig, xuất GLB

```bash
$BL --background --python js/riga2/25-blender-addon.py -- \
  --import /tmp/nhanvat.glb --auto-rig \
  --export /tmp/nhanvat-rigged.glb --export-fmt glb
```

Đã kiểm với file GLB do chính addon xuất: import 23 xương/2 mesh,
auto-rig 21 xương, 0 đỉnh unweighted, GLB xuất 279.728 B, nhập lại đủ
2 shape key + 21 vertex group.

### Batch: xử lý cả thư mục (kèm manifest + log)

```bash
$BL --background --python js/riga2/25-blender-addon.py -- \
  --batch /tmp/input-dir --batch-out /tmp/output-dir \
  --manifest /tmp/manifest.json --log /tmp/run.log
```

- Mỗi file `.glb/.gltf/.fbx/.obj` trong thư mục thành 1 job.
- File hỏng không dừng cả hàng đợi: job đó `failed` (ghi lỗi vào log),
  các job sau vẫn chạy. Đã kiểm: 3 file (1 file GLB hỏng) → 2 done, 1 failed.
- Thêm `--retarget-clip clip.json` để retarget cùng 1 clip lên mọi rig
  trong batch (map theo alias tên xương + scale đều).
- Lưu ý: 2 file khác định dạng nhưng cùng tên (vd `a.glb` + `a.fbx`)
  sẽ xuất trùng 1 file đích `a.glb` (file sau ghi đè file trước) — đặt
  tên file đầu vào khác nhau nếu cần giữ cả hai.

### Các cờ CLI đầy đủ

| Cờ | Tác dụng |
|----|----------|
| `--rig human\|monster` | Dựng rig từ profile có sẵn |
| `--out FILE.blend` | Lưu scene thành file .blend |
| `--import FILE` | Nhập .glb/.gltf/.fbx/.obj/.blend |
| `--export FILE` | Xuất nhân vật (định dạng theo `--export-fmt` hoặc đuôi file) |
| `--export-fmt glb\|gltf\|fbx\|obj` | Định dạng xuất |
| `--auto-rig` | Auto-rig (kèm `--import` hoặc `--rig`): rig + weight tự động |
| `--weights` | Chỉ chạy automatic weights lên mesh (`--mesh TEN_MESH` để chọn mesh) |
| `--bake` | Bake action hiện tại thành action mới |
| `--retarget-clip FILE.json` | Retarget clip JSON lên rig (`--retarget-scale 1.0`) |
| `--batch DIR` | Xử lý batch cả thư mục |
| `--batch-out DIR` | Thư mục xuất của batch |
| `--manifest FILE.json` | Ghi manifest JSON (project sync) |
| `--log FILE.log` | Ghi log xử lý |
| `--no-idle` | Không tạo action Idle procedural |
| `--rigify` | Chỉ kiểm tra Rigify có bật không (không giả vờ chạy) |

Định dạng clip JSON cho `--retarget-clip` (Euler XYZ, độ, không gian Blender Z-up):

```json
{"name": "Walk", "fps": 30, "tracks": {
  "upperArm_L": {"times": [0, 0.5, 1.0],
                 "rotationsDeg": [[0, 0, 0], [12, 0, 0], [0, 0, 0]]},
  "pelvis": {"times": [0, 0.5, 1.0],
             "rotationsDeg": [[0, 0, 0], [0, 0, 4], [0, 0, 0]]}}}
```

Tên track được map theo alias (vd `pelvis` → `hips`, `thigh_L` →
`upperLeg_L`); tên không nhận ra sẽ vào `unmapped` và bị bỏ qua
(không tự bịa xương).

## Rigify — nói rõ

`rigify_setup()` chỉ **kiểm tra**, không tự tạo metarig:

- Blender 5.1.2 kiểm thật: module `rigify` import được, nhưng addon
  **chưa bật** → trả `{available: False, reason: 'Rigify chưa bật…'}`.
- Để bật: **Edit → Preferences → Add-ons → gõ `Rigify` → tick checkbox**,
  hoặc gọi `rigify_setup(enable=True)` trong Blender.
- Addon này KHÔNG tạo Rigify metarig, KHÔNG giả vờ Rigify đã chạy.

## Giới hạn thật (đã kiểm)

- Auto-rig dùng **profile xương có sẵn** (human/monster), không đo
  landmark từ mesh để fit xương. Mesh được parent vào rig profile.
- Automatic weights cần mesh kín, đủ dày: hộp 488 verts → 0 đỉnh
  unweighted; hộp 6 mặt cho weight rác.
- Weight mirror là **copy theo tên** `_L`→`_R`, không phải mirror
  topology qua trục X.
- FBX xuất ra nhân bản take (3 action gốc → 18 action khi nhập lại
  trong Blender, do NLA strips + all-actions bake); tên 3 action gốc
  vẫn đúng.
- OBJ không mang theo texture tạo bằng code (không có đường dẫn file);
  GLB/FBX thì có (texture nhúng).
- Retarget trong addon chỉ map theo alias + scale đều — không phải
  retarget đầy đủ của module 19 (js).
- Batch chạy **trong Blender/CLI**, không chạy trên web — trang web chỉ
  cho tải file `.py` và hiện lệnh (xem `docs/ui-spec-f.json`).

## Kiểm tra lại sau khi sửa addon

```bash
# Không cần Blender — kiểm cú pháp + hàm thuần (60 test):
python3 tests/test-25-f.py
# Trong Blender thật — smoke test đầy đủ (37 check):
~/workspace/blender/blender-5.1.2-linux-x64/blender --background \
  --python tests/blender-smoke.py
# Nhập lại file đã xuất để đếm xương/clip/group:
~/workspace/blender/blender-5.1.2-linux-x64/blender --background \
  --python tests/blender-reimport.py -- /tmp/riga21-test.glb /tmp/re.json
```
