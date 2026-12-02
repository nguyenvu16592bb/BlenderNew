# RIGA 2.4 — AI-Assisted Rig (195) + Mesh-Based Rig (198)

Builder vong 2.4, nhom A1. Ngay 2026-12-02. Chi lam 2 muc ❌ nay; khong
day GitHub, khong sua Rigapro.html / FEATURE_MAP.md / module khac.

## Ket luan (noi that tung muc)

| Muc | Truoc | Sau | Ly do |
|-----|-------|-----|-------|
| 198 Mesh-Based Rig | ❌ | **✅** | Do vertex that chay duoc tren 2 mesh, mean 15,9 mm (CesiumMan GLB that) va 25,0 mm (mesh tong hop T-pose, ti le khac) — deu duoi nguong 50 mm cua probe 2.3; max 37,5 / 52,1 mm. Tot hon bbox 07 gap ~10 lan (185,4 mm). Probe 2.3 cu: mean 88,2 / max 180 mm. |
| 195 AI-Assisted Rig | ❌ | **✅** | Model ML that (MediaPipe PoseLandmarker lite) da nap + chay + detect that trong Chromium headless VM: 1 pose, 33 landmark, mean visibility 0,956 tren frame that video mua quyen cua user; goi y xuong chay qua module that, dung phia, du 22 joint. Khong procedural gia. |

Caveat (doc ky truoc khi parent flip FEATURE_MAP):
- 198: vai + hipsCenter van dung ho tro mep-than/prior nhe (ghi ro source
  + confidence 0.7); mesh ao choang / tay chan dinh nhau tra ok:false
  chu khong bia so. Chi kiem tren 2 mesh (1 GLB that + 1 tong hop).
- 195: CDN trong Chromium VM bi chan (proxy egress CONNECT fail — xem
  muc "Han che VM"); lan chay VM dung file giong het CDN (tai ve bang
  curl, cung URL, cung phien ban 0.10.14). Duong CDN cua loader giong
  het module 53, da kiem nap duoc tren trinh duyet dien thoai that
  o RIGA 2.3 (pose/hand/face). Can 1 lan bam that tren dien thoai de
  chac loader chay trong production — parent kiem them.
- Ca 2 muc: goi y/vi tri do la de user xac nhan, khong tu dong ap dung.

## 1. Muc 198 — Mesh-Based Rig (module `js/riga2/72-mesh-rig.js`)

### Phuong phap (khac probe 2.3)

Probe 2.3 (band + prior nhan trac) that bai vi: cuc X = dau ngon tay
chu khong phai co tay (sai 180 mm); khuyu/vai/hong khong co marker.

Vong nay do that tu vertex:
- Lat cat ngang 2 cm, cum 1D theo X -> crotch (2 cum chan nhap 1),
  torsoHalfW do that (trung vi rong band than duoi).
- Truc chi: lat cat DOC TAY — gom vertex tay theo bin X 3 cm (khong
  lay centroid band ngang: tay ngang T-pose thi moi band cat doc ca
  tay, centroid band nao cung o giua tay, PCA se dung), PCA 3D qua
  tam cac bin -> truc tay/chan do that.
- Co tay: cuc tieu ban kinh mat cat doc truc (ban tay toe ra sau co
  tay) + kiem flare; khong ro thi fallback 0.80 doan vai->dau ngon
  (ghi ro method + confidence 0.6).
- Khuyu/goi: buoc giam ban kinh (dui/canh tay day hon); khong ro thi
  midpoint vai->co tay / hong->co chan (ghi ro).
- Vai: nam TRONG silhouette than nen lay x = mep than, y = truc tay
  cat mep than, z = tam than (confidence 0.7, source
  'vertex+torso-edge'). HipsCenter = crotch + 4,5% H (chau co chieu
  cao, confidence 0.7). Cot song/nguc/dau: tam (min+max)/2 cua band
  than; co = tam "cao nguyen hep" giua vai va dinh dau.
- Ban chan: khop ban chan = co chan + 2% H ve truoc (khong phai tam
  ban chan hay mui chan — mui chan dai hon khop ~0,15 m); ngon chan
  = max z cua band day.
- Mesh khong tach duoc tay/chan (ao choang, ngoi, tay ep sat than)
  hoac < 200 vertex: tra `{ok:false, errors:[...]}` — khong bia so.

### So do — Mesh that 1: CesiumMan.glb (three.js sample)

3.273 vertex, cao 1,507 m, A-pose. Ground truth: vi tri joint the
gioi tu skin cua GLB (node world matrix, bind pose). Luu y: CesiumMan
dat ten L o +X, nguoc quy uoc RIGA (_L o -X) — khi so sanh da doi
phia theo hinh hoc. Ham `compareVertexVsBbox()` trong module 72.

| Khop | Vertex (mm) | BBox-07 (mm) |
|------|------------|--------------|
| shoulder_L / R | 37,5 / 28,3 | 204,1 / 199,5 |
| elbow_L / R | 27,2 / 37,0 | 359,6 / 353,1 |
| wrist_L / R | 13,5 / 21,7 | 551,9 / 544,5 |
| hip_L / R | 5,5 / 7,3 | 188,6 / 186,8 |
| knee_L / R | 14,2 / 16,8 | 95,1 / 92,4 |
| ankle_L / R | 6,4 / 4,4 | 46,3 / 40,7 |
| foot_L / R | 4,2 / 6,0 | 87,4 / 84,8 |
| hipsCenter | 7,0 | 122,2 |
| spine | 6,7 | 201,0 |
| chest | 23,0 | 69,9 |
| neck | 20,5 | 173,7 |
| headCenter | 17,7 | 87,9 |
| headTop | 12,3 | 17,7 |
| **Mean / max (19 khop)** | **15,9 / 37,5** | **185,4 / 551,9** |

(19 khop so duoc; `headBase` cua GLB khong phai landmark nen loai.)

### So do — Mesh 2: humanoid tong hop T-pose (trong test)

Cao 1,8 m, tay ngang T-pose, co tay thon (r 0,032) giua cang tay
(0,045) va ban tay rong hon, dui (0,075) day hon bap chan (0,055).
11.400 vertex, ground truth biet truoc (xem `tests/test-72-airig.mjs`).

| Khop | Sai so (mm) |
|------|-------------|
| shoulder L/R | 39,7 / 39,7 |
| elbow L/R | 46,1 / 48,9 |
| wrist L/R | 50,3 / 32,8 |
| hip L/R | 8,5 / 8,4 |
| knee L/R | 23,4 / 52,1 |
| ankle L/R | 22,6 / 17,5 |
| foot L/R | 18,1 / 12,9 |
| toe L/R | 0,4 / 0,7 |
| hipsCenter / spine / chest / neck / headCenter / headTop | 40,3 / 29,6 / 34,3 / 19,3 / 3,7 / 0,6 |
| **Mean / max (22 khop)** | **25,0 / 52,1** |
| BBox-07 cung mesh (mean / max) | 108,6 / 393,2 |

Vai (39,7 mm) van la khop kem nhat — dung nhu du doan (nam trong
silhouette). Go L/R 52,1 mm vuot nhe 50 mm o 1 khop; mean van dat.

### So voi probe 2.3

| | Probe 2.3 | Vong 2.4 (CesiumMan) | Vong 2.4 (T-pose tong hop) |
|---|---|---|---|
| Mean | 88,2 mm | 15,9 mm | 25,0 mm |
| Max | 180 mm (co tay) | 37,5 mm (vai) | 52,1 mm (goi R) |
| Co tay | 180 mm | 13,5 / 21,7 mm | 50,3 / 32,8 mm |

### Tai hien

```sh
# CesiumMan (can file GLB that o ~/workspace/3D-Model/models/)
node ~/workspace/.shot-riga24-airig/verify-72-cesium.mjs
# Test commit (mesh tong hop + edge case ao choang + 195)
node tests/test-72-airig.mjs
```

## 2. Muc 195 — AI-Assisted Rig (module `js/riga2/72-ai-rig.js`)

Model that, khong key, khong backend: MediaPipe PoseLandmarker lite
(`pose_landmarker_lite.task`, 5.777.746 B, tai tu
storage.googleapis.com) + tasks-vision 0.10.14, chay local on-device.

### Lan chay that — Chromium headless VM (Playwright)

- Anh: frame 0,5 s video mua quyen cua user
  (`~/workspace/user/media_library/video/ba/ba13cb...mp4`, 1280x720)
  scale 640x360 — vo su dang tay chu T.
  File: `~/workspace/.shot-riga24-airig/frame-tpose.png`.
- Moi truong chay: Chromium 1255 headless, CPU delegate (XNNPACK).
- `FilesetResolver` OK (4 ms) -> `PoseLandmarker created` 1.442 ms
  -> `detect` 1.588 ms -> **1 pose, 33 landmark, mean visibility
  0,956, min 0,648**.
- Landmark ghi lai: `~/workspace/.shot-riga24-airig/mp-landmarks-real.json`
  (33 diem; mui [0.489, 0.187], vai L/R [0.535 / 0.436] y 0.28,
  co tay L/R [0.674 / 0.300] y 0.31, hong y 0.54, goi y 0.71-0.73,
  co chan y 0.88-0.91 — dang tay chu T dung dang video).
- Goi y xuong qua module that `72-ai-rig.js` (`poseLandmarksToBoneSuggestions`,
  heightM 1.7): **ok, jointsUsed 22/22, meanConfidence 0,956,
  missing [], lowConfidence []**, scale 0,005546 m/px.
  Ket qua (`mp-bones-real.json`): shoulder_L [-0,124, 1,354],
  shoulder_R [0,229, 1,344] (dung phia -X/+X theo quy uoc 07);
  hand_L [-0,618, 1,280] < lowerArm_L [-0,344, 1,290] <
  shoulder_L [-0,124, 1,354] (tay dang ngang dung); hips y 0,817,
  chest y 1,349, head y 1,531. z la depth tuong doi (ghi ro warning).
- Loader CDN trong VM khong chay duoc (xem "Han che VM") — lan chay
  VM dung file giong het CDN phuc vu local. Loader dung cung URL CDN
  nhu module 53 (da kiem nap duoc tren trinh duyet dien thoai that
  o RIGA 2.3: pose 20/20 frame, hand 21 diem, face 478 diem).
- Node that (khong window/document): `loadPoseLandmarkerForImage()`
  tra `{available:false}` + ly do; test SKIP co ly do (khong fail gia).
  Thu truc tiep tasks-vision trong Node: `document is not defined`
  (bundle can DOM) — khong chay duoc trong Node, chi chay trong
  trinh duyet. Thu shim DOM toi thieu: doi `document.body.appendChild`
  roi treo o script onload — dung lai, chuyen sang Chromium that.

### Luong AI-assist (khong tu dong dat)

`loadPoseLandmarkerForImage()` (IMAGE mode, timeout 20 s, delegate
mac dinh CPU) -> `detectPoseOnImage()` -> `poseLandmarksToBoneSuggestions()`
-> `suggestRigFromImage(image, {profile})` (tron luong, tra
`needsReview:true`). Khop thieu / visibility < 0,5: loai khoi goi y,
ghi vao `missing[]` / `lowConfidence[]`, khong bia vi tri. Doi dau X
mac dinh (anh thuong -> khong gian RIGA); anh selfie truyen
`imageMirrored:true`. Khong co duong procedural nao trong module.

## 3. File thay doi (chi trong pham vi cho phep)

- `js/riga2/72-mesh-rig.js` (MOI): `measureFromVertices()`,
  `meshBasedRig()`, `compareVertexVsBbox()`, `boundsFromPositions`
  (re-export tu 07).
- `js/riga2/72-ai-rig.js` (MOI): `loadPoseLandmarkerForImage()`,
  `detectPoseOnImage()`, `poseLandmarksToBoneSuggestions()`,
  `suggestRigFromImage()`, `aiAssistStatus()`.
- `js/riga2/07-measure-landmarks.js` (THEM ham moi duy nhat):
  `boundsFromVertices()` — khong doi chu ky/hanh vi cu (hoi quy 07
  van 35/0).
- `tests/test-72-airig.mjs` (MOI).
- `docs/riga24-ai-rig-195-198.md` (file nay).
- Khong sua: Rigapro.html, FEATURE_MAP.md, README_RIGA2.md, module
  khac, khong day GitHub. Khong dung Meta Model API key / AutoClaw.

## 4. Ket qua test

```text
TEST 72-AIRIG: 12 passed, 0 failed, 1 skipped
TEST 07-REGRESSION: 35 passed, 0 failed
TEST 53-55-C: 52 passed, 0 failed, 1 skipped
TEST 68-69-23: 49 passed, 0 failed, 0 skipped
node --check js/riga2/72-mesh-rig.js js/riga2/72-ai-rig.js js/riga2/07-measure-landmarks.js tests/test-72-airig.mjs — OK
```

Test 72 gom: bbox/vertexCount, do vertex tren mesh tong hop
(mean < 50, max < 100), co tay khong phai dau ngon, vertex tot hon
bbox, `meshBasedRig` dat xuong theo profile human (21 xuong),
mesh rong + ao choang -> ok:false, mapping landmark gia, landmark
THAT tu model (33 diem frame that), thieu/kem tin cay, status node,
load model that / SKIP.

## 5. Han che VM (ghi that, de parent kiem them)

- Chromium VM khong ra duoc CDN: `ERR_TUNNEL_CONNECTION_FAILED`
  du da dua proxy + auth (curl/Node qua cung proxy thi 200; direct
  egress bi chan 000). Nguyen nhan kha nang: proxy chi chap nhan
  CONNECT cua curl/Node, khong chap nhan cua Chromium. Vi vay lan
  chay trinh duyet VM dung file local (cung URL, cung ban 0.10.14,
  cung model .task tai bang curl). **Can parent/user bam that 1 lan
  tren dien thoai de chac loader CDN chay trong production** (du 53
  da chung minh cung URL tren dien thoai that o 2.3).
- `tasks-vision` 0.10.14 khong chay trong Node (can `document`).
- 198: chi kiem 2 mesh; mesh dang ngoi/quy, thu 4 chan, tay chap
  truoc nguc, ao choang dinh than: chua ho tro (tra ok:false).
- 195: chi 1 nguoi/anh; chi co co tay (khong khop ngon); z tuong
  doi; ti le met uoc luong tu hong->mui ≈ 0,42 x H (sai so ~10%).

## 6. Scratch / bang chung (khong dua vao repo)

`~/workspace/.shot-riga24-airig/`: `cesium-verts.json`,
`verify-72-cesium.mjs`, `cesium-final.txt`, `frame-tpose.png`,
`mp-landmarks-real.json`, `mp-bones-real.json`,
`probe-mediapipe-browser.mjs`, `probe-ai-browser.mjs`,
`mp-page.html`, `mp-page2.html`, `probe-vertex*.mjs`,
`debug-*.mjs`, `package.json` (tasks-vision + playwright-core +
@napi-rs/canvas, chi phuc vu probe).
