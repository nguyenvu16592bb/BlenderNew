# RIGA 2.4 — Mục 2040: Encoder Basis/KTX2 thật

**Kết luận: mục 2040 đổi được sang ✅** — encoder Basis Universal WASM thật
(`ktx2-encoder@0.6.0`), nén được texture thành `.basis` và `.ktx2`, đo được
byte trước/sau + thời gian, và file KTX2 parse lại được bằng KTX2Loader của
three (r160) + round-trip decode về RGBA32 khớp pixel trong ngưỡng.
Không dùng WebP/JPEG để giả vờ đạt chuẩn.

## File đã làm (CHỈ 4 file, không đẩy GitHub)

| File | Nội dung |
|---|---|
| `js/riga2/71-basis-ktx2.js` | Module mới 71 (xem API bên dưới) |
| `tests/test-71-basis.mjs` | Test mới — **49 passed, 0 failed, 0 skipped** |
| `docs/riga24-basis-2040.md` | File này (bằng chứng) |
| `js/riga2/62-export-texture.js` | CHỈ THÊM 1 hàm mới `textureCompressionReportWithBasis71(status)` — không đổi hàm/chữ ký cũ nào |

Không sửa `Rigapro.html`, `FEATURE_MAP.md`, `README_RIGA2.md`, module khác.

## Encoder đã dùng (URL + version, đã tải + chạy thật)

- **Encoder: `ktx2-encoder@0.6.0`** (MIT, upstream
  https://github.com/gz65555/ktx2-encoder, chạy trên
  BinomialLLC/basis_universal)
  - CDN: `https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0`
  - Browser entry: `dist/web/index.js` (WASM nạp tự động cùng origin qua
    `import.meta.url`); Node entry: `dist/node/index.js`
  - WASM: `dist/basis/basis_encoder.wasm` — **3.288.143 B**
  - Phụ thuộc duy nhất: `ktx-parse@1.1.0` (`dist/ktx-parse.esm.js`, 40.241 B)
- **Transcoder (decode round-trip): `three@0.160.0`**
  `examples/jsm/libs/basis/basis_transcoder.js` (62.337 B) +
  `basis_transcoder.wasm` (499.935 B) — cùng file KTX2Loader của three dùng.
- **Xác minh byte-identical:** file tải từ npm registry có SHA-256 khớp đúng
  hash jsDelivr công bố cho `basis_encoder.wasm`, `basis_encoder.js`,
  `encodeCore.js`; `ktx-parse.esm.js` tải từ jsDelivr `cmp` byte-identical
  với bản trong tarball registry. (Lần kiểm đầu ghi "MISMATCH" là do script
  kiểm tự gõ sai hash kỳ vọng — đã kiểm lại bằng `cmp` + SHA-256.)

## API module 71 (`js/riga2/71-basis-ktx2.js`)

- `basisKtx2Available()` — trạng thái encoder `{available, loaded, engine,
  version, reason}` (chưa nạp → `available:false` + reason rõ ràng).
- `loadBasisEncoder({cacheDir})` — trình duyệt: `import('ktx2-encoder')` qua
  importmap (dự phòng `+esm`); Node: tải 8 file dist về `cacheDir`, kiểm
  byte từng file rồi dynamic import entry Node. CDN chặn → `available:false`.
- `loadBasisTranscoder({cacheDir})` — nạp transcoder Basis (decode).
- `encodeKtx2(image, opts)` / `encodeBasis(image, opts)` — `image` khuyên
  dùng `{data, width, height}` RGBA thô (chạy cả Node lẫn browser);
  `opts.mode`: `'etc1s'` (mặc định, `qualityLevel` 1–255, mặc định 128) |
  `'uastc'`; `generateMipmap`, `compressionLevel`, `supercompression`, `srgb`.
- `decodeKtx2RoundTrip(bytes, original, opts)` — transcode KTX2/Basis về
  RGBA32 (không cần WebGL) rồi so pixel: `meanAbsErr`, `maxAbsErr`, `psnrDb`,
  `withinTolerance`.
- Thuần JS, node-safe: `isKtx2`, `isBasisFile`, `sniffTextureContainer`,
  `parseKtx2Header`, `parseBasisHeader`, `makeTestTexture`,
  `pixelErrorStats`, `basisKtx2ImportMap()`.
- `basisKtx2ImportMap()` — importmap trang host cần thêm:
  `ktx2-encoder` → `.../dist/web/index.js`,
  `ktx-parse` → `.../dist/ktx-parse.esm.js`.

## Số đo thật — Node (`node tests/test-71-basis.mjs`, ảnh test 128×128 RGBA 65.536 B, gradient + checker 16 px)

| Encode | Trước → Sau | Ratio | Thời gian* | Header / round-trip |
|---|---|---|---|---|
| KTX2 ETC1S (q128, không mip) | 65.536 → **1.918 B** | 0,029 | ~1.137 ms | magic KTX2 đúng, vkFormat 0, 1 level, supercompression 1 (BasisLZ), DFD 163 (ETC1S) |
| KTX2 UASTC (không mip) | 65.536 → **4.144 B** | 0,063 | ~549 ms | DFD 166 (UASTC), supercompression 2 (Zstd) |
| KTX2 ETC1S + mipmap | 65.536 → **3.510 B** | 0,054 | ~267 ms | **8 level** (128 → 1) |
| Basis `.basis` (ETC1S q128) | 65.536 → **1.825 B** | 0,028 | ~212 ms | magic `sB`, version 19, headerSize 77 B, 1 image, ETC1S |
| Round-trip ETC1S → RGBA32 | — | — | ~22–56 ms | **meanAbsErr 2,048, max 16, PSNR 38,265 dB** (ngưỡng test mean ≤ 5, max ≤ 32) |
| Round-trip UASTC → RGBA32 | — | — | — | **meanAbsErr 0,098, max 1, PSNR 58,234 dB** (ngưỡng mean ≤ 1, max ≤ 4) |
| Round-trip Basis → RGBA32 | — | — | — | **meanAbsErr 2,048, max 16, PSNR 38,265 dB** |
| `ktx-parse` đọc lại KTX2 thật | — | — | — | 128×128, 1 level, vkFormat 0, level0 775 B |

\* Thời gian lần encode đầu gồm init WASM (~1 s); các lần sau 130–800 ms.
Test: **49 passed, 0 failed, 0 skipped** (gồm 39 check thuần JS không mạng +
10 check CDN thật). Hồi quy module 62: `tests/test-62-63-e.mjs` chạy lại
**123 passed, 0 failed**.

## Số đo thật — trình duyệt headless Chromium (VM)

File CDN đã tải được serve qua `http://127.0.0.1:8765` (byte-identical với CDN,
xem giới hạn bên dưới). Trang probe dùng đúng module 71 + importmap:

| Kiểm | Kết quả |
|---|---|
| `loadBasisEncoder()` qua importmap | ✅ `available:true`, 119–321 ms |
| Encode ETC1S 128×128 | ✅ 1.918 B, ratio 0,029, ~1,6–3,9 s lần đầu (init WASM), header OK, DFD 163 |
| Encode UASTC 128×128 | ✅ 4.144 B, ratio 0,063, DFD 166, scheme 2 |
| Encode Basis | ✅ 1.825 B, ver 19, headerSize 77, 1 image |
| Round-trip ETC1S / UASTC / Basis (transcoder, RGBA32) | ✅ mean 2,048 / 0,098 / 2,048; max 16 / 1 / 16; PSNR 38,265 / 58,234 / 38,265 dB |
| **KTX2Loader three r160 `.load()`** trên file vừa encode | ✅ ETC1S → `CompressedTexture` 128×128, 1 mipmap, format **36492** (`RGBA_BPTC_Format` — SwiftShader báo hỗ trợ BPTC nên loader chọn transcode BC7); UASTC → 128×128, format **37808** (`RGBA_ASTC_4x4_Format`) |

Lưu ý: three r160 **chưa có `KTX2Loader.parse()`** (chỉ có `load(url)`) —
`Loader.parse` kế thừa là stub rỗng `parse(/* data */) {}` nên probe đầu
gọi `parse()` đã "treo" giả; đã sửa probe sang `load()` bằng blob URL và
chạy được. (Trên three mới hơn mới có `parse()`.)

## 2 bug thật tìm ra nhờ kiểm chứng bằng encode thật (đã sửa)

1. **Magic KTX2 sai 1 byte:** hằng số ghi byte 6 là `0x00`, đúng ra là
   `0x30` (ký tự `'0'` trong chuỗi ASCII `"KTX 20"`).
   Magic đúng: `AB 4B 54 58 20 32 30 BB 0D 0A 1A 0A`. Test thuần tự nhất quán
   nên không lộ — chỉ encode thật mới bắt được.
2. **DFD colorModel đọc sai offset:** code đọc ở DFD+4 (đó là vendorId),
   đúng theo spec Khronos Data Format là **DFD+12**
   (totalSize @+0, vendorId @+4, descriptorType @+6, version @+8,
   blockSize @+10, colorModel @+12, transferFunction @+14).
   Header `.basis` đã đối chiếu struct gốc
   `transcoder/basisu_file_headers.h` (BinomialLLC): sig `sB`, version u16
   @2 (=19), headerSize u16 @4 (=77), headerCrc16 @6, dataSize u32 @8,
   totalSlices u24 @14, totalImages u24 @17, texFormat u8 @20 (0=ETC1S).
3. Bug nhỏ trong lúc viết module: shorthand `isKTX2File` không khớp tên
   tham số `isKtx2File` (ReferenceError) — test encoder giả bắt được.

## Giới hạn / chưa kiểm được (nói thật)

- **VM browser chặn mọi HTTPS ngoài:** headless Chromium trong VM trả
  `ERR_TUNNEL_CONNECTION_FAILED` cho MỌI host ngoài (kể cả example.com) —
  proxy egress từ chối CONNECT từ trình duyệt, trong khi curl/Node vẫn tải
  được. Vì vậy **đường CDN jsDelivr từ trình duyệt thật chưa được chạy trong
  VM**; đã kiểm thay bằng file byte-identical serve qua localhost
  (importmap + WASM load cùng origin — đúng cơ chế như CDN). Cần parent/
  user kiểm trên điện thoại/trình duyệt thật với CDN jsDelivr.
- **`loadBasisTranscoder()` đường trình duyệt** (tải script + wasm three từ
  CDN trong trang) cũng chưa chạy được trong VM vì cùng lý do proxy; đường
  Node của nó đã chạy (test 49/0), và trong trình duyệt đã kiểm
  `decodeKtx2RoundTrip` bằng transcoder nạp thủ công từ file local.
- **Đường dự phòng `+esm`** chưa được thực thi trong trình duyệt thật; đã
  kiểm bằng curl rằng bundle jsDelivr viết lại đúng URL wasm
  (`/npm/ktx2-encoder@0.6.0/dist/basis/basis_encoder.wasm`) nên khả năng
  cao chạy được — đường chính vẫn là importmap.
- Chưa kiểm trên điện thoại thật / GitHub Pages (module 71 chưa gắn vào
  `Rigapro.html` — ngoài phạm vi vòng này; coordinator quyết định tích hợp).
- Ảnh test là ảnh tổng hợp 128×128; chưa encode texture thật của nhân vật
  (cần user đưa texture / tích hợp vào panel export).
