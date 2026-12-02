// 71-basis-ktx2.js — RIGA 2.4 (mục 2040: Texture Compression — Basis/KTX2 THẬT)
// Encoder Basis Universal WASM THẬT qua gói ktx2-encoder (MIT, BinomialLLC/
// basis_universal) + transcoder Basis của three (round-trip decode về RGBA32).
// Không dùng WebP/JPEG để giả vờ đạt chuẩn mục này — module 62 giữ WebP/JPEG,
// module này làm đúng chuẩn Basis (.basis) và KTX2 (.ktx2).
//
// Nguồn encoder (đã tải + chạy thật, xem docs/riga24-basis-2040.md):
//   ktx2-encoder@0.6.0 — https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0
//     dist/web/index.js (trình duyệt, wasm nạp cùng origin qua import.meta.url)
//     dist/node/index.js (Node, cần imageDecoder do caller đưa — module này
//     đưa sẵn imageDecoder trả RGBA thô nên không cần sharp/PNG decoder)
//     dist/basis/basis_encoder.wasm — 3.288.143 B (Basis Universal encoder)
//   ktx-parse@1.1.0 — phụ thuộc duy nhất của ktx2-encoder (đọc/ghi container)
//   three@0.160.0 examples/jsm/libs/basis/basis_transcoder.js/.wasm —
//     transcoder decode KTX2/Basis -> RGBA32 (dùng cho round-trip check,
//     cùng file KTX2Loader của three dùng).
// ES module thuần, node-safe: phần cần WASM/CDN nạp lười qua loadBasisEncoder() /
// loadBasisTranscoder(); khi chưa nạp hoặc CDN chặn, mọi hàm encode/decode trả
// {available:false, reason} rõ ràng — không im lặng, không FAIL giả.
// Không mutate input, không side-effect top-level, không import three/DOM ở top-level.
//
// FEATURE_MAP: 2040.

export const BASIS_ENCODER_CDN = {
  package: 'ktx2-encoder',
  version: '0.6.0',
  license: 'MIT',
  upstream: 'https://github.com/gz65555/ktx2-encoder (BinomialLLC/basis_universal)',
  cdnBase: 'https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0',
  webEntry: 'https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0/dist/web/index.js',
  nodeEntry: 'https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0/dist/node/index.js',
  wasm: 'https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0/dist/basis/basis_encoder.wasm',
  wasmBytes: 3288143,
  // jsDelivr +esm: viết lại bare import 'ktx-parse' thành URL CDN (dự phòng khi
  // trang host chưa có importmap). Đường chính vẫn là importmap (xem basisKtx2ImportMap).
  esm: 'https://cdn.jsdelivr.net/npm/ktx2-encoder@0.6.0/+esm',
  ktxParse: {
    package: 'ktx-parse',
    version: '1.1.0',
    esm: 'https://cdn.jsdelivr.net/npm/ktx-parse@1.1.0/dist/ktx-parse.esm.js',
    esmBytes: 40241,
  },
  transcoder: {
    package: 'three',
    version: '0.160.0',
    js: 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/basis_transcoder.js',
    jsBytes: 62337,
    wasm: 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/basis_transcoder.wasm',
    wasmBytes: 499935,
    // Đường transcoder cho three KTX2Loader.setTranscoderPath():
    path: 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/libs/basis/',
  },
};

// File encoder cần tải về cacheDir ở Node (đường + byte đã kiểm khớp jsDelivr).
// Không tải .d.ts (chỉ type, runtime không dùng).
export const BASIS_ENCODER_NODE_FILES = [
  { path: 'dist/node/index.js', bytes: 579 },
  { path: 'dist/node/NodeBasisEncoder.js', bytes: 604 },
  { path: 'dist/encodeCore.js', bytes: 6368 },
  { path: 'dist/applyInputOptions.js', bytes: 2705 },
  { path: 'dist/enum.js', bytes: 987 },
  { path: 'dist/utils.js', bytes: 258 },
  { path: 'dist/basis/basis_encoder.js', bytes: 103927 },
  { path: 'dist/basis/basis_encoder.wasm', bytes: 3288143 },
];

export const KTX2_MAGIC = Object.freeze([0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]); // '\xABKTX 20\xBB\r\n\x1A\n' — byte 6 là '0' (0x30), không phải 0x00
export const BASIS_MAGIC = Object.freeze([0x73, 0x42]); // 'sB'
// DFD color model trong KTX2 (Khronos Data Format): 163 = ETC1S, 166 = UASTC 4x4.
export const KTX2_DFD_ETC1S = 163;
export const KTX2_DFD_UASTC = 166;
// Supercompression scheme KTX2: 0 = none, 1 = BasisLZ, 2 = Zstandard.
export const KTX2_SUPERCOMPRESSION = Object.freeze({ NONE: 0, BASIS_LZ: 1, ZSTD: 2 });
// TranscoderTextureFormat của Basis Universal (three KTX2Loader dùng số 13).
export const TRANSCODER_FORMAT_RGBA32 = 13;
// Giới hạn của encoder (ktx2-encoder/encodeCore.js): tổng texel nguồn > 12 Mpix
// thì WASM v2.5 từ chối — fail nhanh ở đây thay vì để encode trả 0 byte.
export const BASIS_MAX_SOURCE_TEXELS = 12 * 1024 * 1024;

function isNode() {
  return typeof process !== 'undefined' && !!process?.versions?.node;
}
function isBrowser() {
  return typeof window !== 'undefined' || typeof document !== 'undefined';
}
function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
  return Date.now();
}
function r3(v) { return Math.round(v * 1000) / 1000; }

// --- trạng thái nạp (không side-effect top-level) ---------------------------
let _encoderModule = null; // { encodeToKTX2 } của ktx2-encoder
let _encoderStatus = {
  available: false, loaded: false, engine: null, version: null,
  reason: 'Chưa nạp encoder Basis/KTX2 — gọi loadBasisEncoder() (cần CDN jsDelivr, hoặc cacheDir ở Node).',
};
let _transcoderModule = null; // module Basis đã initializeBasis()
let _transcoderStatus = {
  available: false, loaded: false, engine: null, version: null,
  reason: 'Chưa nạp Basis transcoder — gọi loadBasisTranscoder() (cần CDN jsDelivr, hoặc cacheDir ở Node).',
};

/** Trạng thái hiện tại của encoder (bản sao). Chưa nạp -> available:false + reason. */
export function basisKtx2Available() {
  return { ..._encoderStatus };
}
/** Trạng thái hiện tại của transcoder (dùng cho round-trip decode). */
export function basisTranscoderAvailable() {
  return { ..._transcoderStatus };
}
/** Chỉ dùng cho test: reset trạng thái đã nạp (không xóa file cache). */
export function _resetBasisKtx2State() {
  _encoderModule = null;
  _encoderStatus = {
    available: false, loaded: false, engine: null, version: null,
    reason: 'Chưa nạp encoder Basis/KTX2 — gọi loadBasisEncoder() (cần CDN jsDelivr, hoặc cacheDir ở Node).',
  };
  _transcoderModule = null;
  _transcoderStatus = {
    available: false, loaded: false, engine: null, version: null,
    reason: 'Chưa nạp Basis transcoder — gọi loadBasisTranscoder() (cần CDN jsDelivr, hoặc cacheDir ở Node).',
  };
}

/** Importmap trang host cần thêm để `import('ktx2-encoder')` chạy trong trình duyệt. */
export function basisKtx2ImportMap() {
  return {
    imports: {
      'ktx2-encoder': BASIS_ENCODER_CDN.webEntry,
      'ktx-parse': BASIS_ENCODER_CDN.ktxParse.esm,
    },
    note: 'Thêm <script type="importmap"> này vào trang host TRƯỚC khi import module 71. '
      + 'Encoder WASM (basis_encoder.wasm) được nạp tự động cùng origin jsDelivr qua import.meta.url — '
      + 'không cần cấu hình thêm. Nếu trang chưa có importmap, loadBasisEncoder() tự thử đường +esm.',
  };
}

async function fetchBytes(url, { timeoutMs = 30000 } = {}) {
  if (typeof fetch !== 'function')
    throw new Error('fetch không có trong môi trường này — không tải được encoder từ CDN.');
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
    if (!res.ok) throw new Error(`Tải ${url} thất bại: HTTP ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  } catch (e) {
    if (e?.name === 'AbortError' || /aborted/i.test(String(e?.message ?? e)))
      throw new Error(`Tải ${url} quá ${timeoutMs} ms (timeout) — CDN chậm/chặn.`);
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// ===========================================================================
// Nạp encoder
//  - Trình duyệt: import('ktx2-encoder') qua importmap của host, dự phòng +esm.
//  - Node: tải từng file dist về cacheDir (giữ đúng layout + node_modules/
//    ktx-parse để bare import 'ktx-parse' resolve được), kiểm byte từng file,
//    rồi dynamic import() entry Node. Không dùng npm install (repo cấm thêm dep).
// Trả về status {available, loaded, engine, version, reason, source}.
// Không bao giờ throw im lặng: lỗi mạng/CDN trả available:false + reason chi tiết.
// ===========================================================================
export async function loadBasisEncoder(opts = {}) {
  if (_encoderModule) return { ..._encoderStatus, source: _encoderStatus.source ?? 'cached' };
  const cdnBase = opts.cdnBase ?? BASIS_ENCODER_CDN.cdnBase;
  if (isBrowser()) {
    const attempts = [];
    try {
      const m = await import('ktx2-encoder');
      if (typeof m?.encodeToKTX2 !== 'function') throw new Error("Module 'ktx2-encoder' không có encodeToKTX2.");
      _encoderModule = m;
      _encoderStatus = { available: true, loaded: true, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version, reason: null, source: 'importmap:ktx2-encoder' };
      return { ..._encoderStatus };
    } catch (e) { attempts.push(`import('ktx2-encoder') qua importmap: ${e?.message ?? e}`); }
    try {
      const m = await import(/* @vite-ignore */ BASIS_ENCODER_CDN.esm);
      if (typeof m?.encodeToKTX2 !== 'function') throw new Error('Module +esm không có encodeToKTX2.');
      _encoderModule = m;
      _encoderStatus = { available: true, loaded: true, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version, reason: null, source: 'jsdelivr:+esm' };
      return { ..._encoderStatus };
    } catch (e) { attempts.push(`import('+esm'): ${e?.message ?? e}`); }
    _encoderStatus = { available: false, loaded: false, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version,
      reason: 'Không nạp được encoder Basis/KTX2 trong trình duyệt. ' + attempts.join(' | ')
        + ' — Kiểm tra: trang đã thêm importmap basisKtx2ImportMap() chưa, và CDN jsdelivr có bị chặn không.' };
    return { ..._encoderStatus };
  }
  if (isNode()) {
    const cacheDir = opts.cacheDir;
    if (!cacheDir) {
      _encoderStatus = { available: false, loaded: false, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version,
        reason: 'Node cần cacheDir để tải encoder về (vd: loadBasisEncoder({cacheDir})) — không tự ghi vào repo.' };
      return { ..._encoderStatus };
    }
    try {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      const { pathToFileURL, fileURLToPath } = await import('node:url');
      const root = path.join(cacheDir, 'ktx2-encoder');
      const writeChecked = async (relPath, url, expectedBytes) => {
        const bytes = await fetchBytes(url, { timeoutMs: opts.timeoutMs ?? 30000 });
        if (bytes.byteLength !== expectedBytes)
          throw new Error(`File ${relPath}: ${bytes.byteLength} B, khác byte kỳ vọng ${expectedBytes} B (CDN đổi version?) — không dùng file lệch.`);
        const dest = path.join(root, relPath);
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.writeFile(dest, bytes);
        return dest;
      };
      for (const f of BASIS_ENCODER_NODE_FILES)
        await writeChecked(f.path, `${cdnBase}/${f.path}`, f.bytes);
      // ktx-parse (bare import 'ktx-parse' trong encodeCore.js) -> node_modules.
      const ktxDest = path.join(root, 'node_modules', 'ktx-parse', 'dist', 'ktx-parse.esm.js');
      const ktxBytes = await fetchBytes(BASIS_ENCODER_CDN.ktxParse.esm, { timeoutMs: opts.timeoutMs ?? 30000 });
      if (ktxBytes.byteLength !== BASIS_ENCODER_CDN.ktxParse.esmBytes)
        throw new Error(`ktx-parse.esm.js: ${ktxBytes.byteLength} B, khác byte kỳ vọng ${BASIS_ENCODER_CDN.ktxParse.esmBytes} B.`);
      await fs.mkdir(path.dirname(ktxDest), { recursive: true });
      await fs.writeFile(ktxDest, ktxBytes);
      await fs.writeFile(path.join(root, 'node_modules', 'ktx-parse', 'package.json'),
        JSON.stringify({ name: 'ktx-parse', version: BASIS_ENCODER_CDN.ktxParse.version, type: 'module',
          main: './dist/ktx-parse.esm.js', exports: { '.': './dist/ktx-parse.esm.js' } }, null, 2));
      const entry = path.join(root, 'dist', 'node', 'index.js');
      const m = await import(pathToFileURL(entry).href);
      if (typeof m?.encodeToKTX2 !== 'function') throw new Error('Entry Node không có encodeToKTX2.');
      // WASM init thử bằng encode rỗng sẽ fail — không init ở đây; encode đầu tiên
      // sẽ init (BasisEncoder init lười trong NodeBasisEncoder). Ghi rõ nguồn.
      void fileURLToPath;
      _encoderModule = m;
      _encoderStatus = { available: true, loaded: true, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version,
        reason: null, source: `node-cache:${root}` };
      return { ..._encoderStatus };
    } catch (e) {
      _encoderStatus = { available: false, loaded: false, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version,
        reason: `Không nạp được encoder Basis/KTX2 ở Node: ${e?.message ?? e}` };
      return { ..._encoderStatus };
    }
  }
  _encoderStatus = { available: false, loaded: false, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version,
    reason: 'Môi trường không phải trình duyệt cũng không phải Node — không biết cách nạp encoder.' };
  return { ..._encoderStatus };
}

// ===========================================================================
// Nạp transcoder (decode round-trip). Trình duyệt: <script> classic + fetch wasm.
// Node: tải js+wasm three về cacheDir, require() factory rồi init.
// ===========================================================================
export async function loadBasisTranscoder(opts = {}) {
  if (_transcoderModule) return { ..._transcoderStatus, source: _transcoderStatus.source ?? 'cached' };
  if (isBrowser()) {
    try {
      const wasmBinary = await fetchBytes(BASIS_ENCODER_CDN.transcoder.wasm, { timeoutMs: opts.timeoutMs ?? 30000 });
      const factory = await new Promise((resolve, reject) => {
        const prev = globalThis.BASIS;
        const script = document.createElement('script');
        script.src = BASIS_ENCODER_CDN.transcoder.js;
        script.onload = () => resolve(globalThis.BASIS);
        script.onerror = () => reject(new Error(`Tải ${BASIS_ENCODER_CDN.transcoder.js} thất bại.`));
        document.head.appendChild(script);
        void prev;
      });
      if (typeof factory !== 'function') throw new Error('basis_transcoder.js không đặt global BASIS.');
      const mod = await factory({ wasmBinary });
      mod.initializeBasis();
      _transcoderModule = mod;
      _transcoderStatus = { available: true, loaded: true, engine: 'basis-transcoder', version: BASIS_ENCODER_CDN.transcoder.version, reason: null, source: 'cdn:three@0.160.0' };
      return { ..._transcoderStatus };
    } catch (e) {
      _transcoderStatus = { available: false, loaded: false, engine: 'basis-transcoder', version: BASIS_ENCODER_CDN.transcoder.version,
        reason: `Không nạp được Basis transcoder trong trình duyệt: ${e?.message ?? e}` };
      return { ..._transcoderStatus };
    }
  }
  if (isNode()) {
    const cacheDir = opts.cacheDir;
    if (!cacheDir) {
      _transcoderStatus = { available: false, loaded: false, engine: 'basis-transcoder', version: BASIS_ENCODER_CDN.transcoder.version,
        reason: 'Node cần cacheDir để tải transcoder về (vd: loadBasisTranscoder({cacheDir})).' };
      return { ..._transcoderStatus };
    }
    try {
      const fs = await import('node:fs/promises');
      const path = await import('node:path');
      const { createRequire } = await import('node:module');
      const root = path.join(cacheDir, 'basis-transcoder');
      await fs.mkdir(root, { recursive: true });
      const jsBytes = await fetchBytes(BASIS_ENCODER_CDN.transcoder.js, { timeoutMs: opts.timeoutMs ?? 30000 });
      if (jsBytes.byteLength !== BASIS_ENCODER_CDN.transcoder.jsBytes)
        throw new Error(`basis_transcoder.js: ${jsBytes.byteLength} B, khác byte kỳ vọng ${BASIS_ENCODER_CDN.transcoder.jsBytes} B.`);
      const wasmBytes = await fetchBytes(BASIS_ENCODER_CDN.transcoder.wasm, { timeoutMs: opts.timeoutMs ?? 30000 });
      if (wasmBytes.byteLength !== BASIS_ENCODER_CDN.transcoder.wasmBytes)
        throw new Error(`basis_transcoder.wasm: ${wasmBytes.byteLength} B, khác byte kỳ vọng ${BASIS_ENCODER_CDN.transcoder.wasmBytes} B.`);
      const jsPath = path.join(root, 'basis_transcoder.js');
      const wasmPath = path.join(root, 'basis_transcoder.wasm');
      await fs.writeFile(jsPath, jsBytes);
      await fs.writeFile(wasmPath, wasmBytes);
      const require = createRequire(import.meta.url);
      const factory = require(jsPath);
      const wasmBinary = await fs.readFile(wasmPath);
      const mod = await factory({ wasmBinary });
      mod.initializeBasis();
      _transcoderModule = mod;
      _transcoderStatus = { available: true, loaded: true, engine: 'basis-transcoder', version: BASIS_ENCODER_CDN.transcoder.version, reason: null, source: `node-cache:${root}` };
      return { ..._transcoderStatus };
    } catch (e) {
      _transcoderStatus = { available: false, loaded: false, engine: 'basis-transcoder', version: BASIS_ENCODER_CDN.transcoder.version,
        reason: `Không nạp được Basis transcoder ở Node: ${e?.message ?? e}` };
      return { ..._transcoderStatus };
    }
  }
  _transcoderStatus = { available: false, loaded: false, engine: 'basis-transcoder', version: BASIS_ENCODER_CDN.transcoder.version,
    reason: 'Môi trường không phải trình duyệt cũng không phải Node.' };
  return { ..._transcoderStatus };
}

// ===========================================================================
// Sniff + parse header (thuần JS, không cần WASM — chạy được ở Node lẫn browser)
// ===========================================================================
export function isKtx2(bytes) {
  if (!bytes || bytes.length < 12) return false;
  for (let i = 0; i < 12; i++) if (bytes[i] !== KTX2_MAGIC[i]) return false;
  return true;
}
export function isBasisFile(bytes) {
  return !!bytes && bytes.length >= 4 && bytes[0] === BASIS_MAGIC[0] && bytes[1] === BASIS_MAGIC[1];
}
/** Nhận diện container: 'ktx2' | 'basis' | null (+ lý do khi không nhận ra). */
export function sniffTextureContainer(bytes) {
  if (!bytes || bytes.length < 4) return { format: null, reason: `Quá ngắn để nhận diện (${bytes?.length ?? 0} B).` };
  if (isKtx2(bytes)) return { format: 'ktx2' };
  if (isBasisFile(bytes)) return { format: 'basis' };
  return { format: null, reason: 'Không phải KTX2 (magic \\xAB"KTX 20"\\xBB) cũng không phải Basis (magic "sB").' };
}

/** Parse header KTX2 (spec Khronos KTX2: identifier 12 B + 17 u32 + level index). */
export function parseKtx2Header(bytes) {
  const errors = [];
  if (!isKtx2(bytes)) return { ok: false, format: 'ktx2', errors: ['Không phải file KTX2 (magic sai).'] };
  if (bytes.length < 80) return { ok: false, format: 'ktx2', errors: [`Header KTX2 ngắn: ${bytes.length} B < 80 B.`] };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u32 = (o) => view.getUint32(o, true);
  const header = {
    ok: true, format: 'ktx2',
    vkFormat: u32(12), typeSize: u32(16),
    pixelWidth: u32(20), pixelHeight: u32(24), pixelDepth: u32(28),
    layerCount: u32(32), faceCount: u32(36), levelCount: u32(40),
    supercompressionScheme: u32(44),
    dfdByteOffset: u32(48), dfdByteLength: u32(52),
    kvdByteOffset: u32(56), kvdByteLength: u32(60),
    sgdByteOffset: u32(64), sgdByteLength: u32(68),
    levels: [], errors,
  };
  if (header.vkFormat !== 0) errors.push(`vkFormat=${header.vkFormat}, kỳ vọng 0 (VK_FORMAT_UNDEFINED) cho Basis supercompressed.`);
  if (header.pixelWidth <= 0 || header.pixelHeight <= 0) errors.push(`Kích thước không hợp lệ: ${header.pixelWidth}x${header.pixelHeight}.`);
  if (header.levelCount <= 0) errors.push('levelCount = 0.');
  const levelIndexOff = 80;
  for (let i = 0; i < header.levelCount; i++) {
    const o = levelIndexOff + i * 24;
    if (o + 24 > bytes.length) { errors.push(`Level index ${i} vượt quá file (${bytes.length} B).`); break; }
    header.levels.push({
      byteOffset: Number(view.getBigUint64(o, true)),
      byteLength: Number(view.getBigUint64(o + 8, true)),
      uncompressedByteLength: Number(view.getBigUint64(o + 16, true)),
    });
  }
  // Đọc DFD (Khronos Data Format Descriptor): totalSize u32 @+0, vendorId u16 @+4,
  // descriptorType u16 @+6, version u16 @+8, blockSize u16 @+10,
  // colorModel u8 @+12, colorPrimaries u8 @+13, transferFunction u8 @+14.
  header.dfdColorModel = null; header.dfdTransferFunction = null;
  if (header.dfdByteLength >= 15 && header.dfdByteOffset + 15 <= bytes.length) {
    header.dfdColorModel = bytes[header.dfdByteOffset + 12];
    header.dfdTransferFunction = bytes[header.dfdByteOffset + 14];
  }
  header.ok = errors.length === 0;
  return header;
}

/** Parse header .basis (BinomialLLC basisu_file_headers.h — mọi field little-endian). */
export function parseBasisHeader(bytes) {
  if (!isBasisFile(bytes)) return { ok: false, format: 'basis', errors: ['Không phải file Basis (magic "sB" sai).'] };
  if (bytes.length < 24) return { ok: false, format: 'basis', errors: [`Header Basis ngắn: ${bytes.length} B < 24 B.`] };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o) => view.getUint16(o, true);
  const u24 = (o) => bytes[o] | (bytes[o + 1] << 8) | (bytes[o + 2] << 16);
  const header = {
    ok: true, format: 'basis',
    version: u16(2), headerSize: u16(4), headerCrc16: u16(6),
    dataSize: view.getUint32(8, true), dataCrc16: u16(12),
    totalSlices: u24(14), totalImages: u24(17),
    texFormat: bytes[20], texFormatName: bytes[20] === 0 ? 'ETC1S' : bytes[20] === 1 ? 'UASTC4x4' : `unknown(${bytes[20]})`,
    flags: u16(21), texType: bytes[23],
    errors: [],
  };
  if (header.headerSize < 24 || header.headerSize > bytes.length)
    header.errors.push(`headerSize=${header.headerSize} ngoài khoảng hợp lệ.`);
  if (header.dataSize !== bytes.length - header.headerSize)
    header.errors.push(`dataSize=${header.dataSize} != fileBytes-headerSize (${bytes.length - header.headerSize}).`);
  if (header.totalImages <= 0) header.errors.push('totalImages = 0.');
  header.ok = header.errors.length === 0;
  return header;
}

// ===========================================================================
// Ảnh mẫu + so sánh pixel (thuần JS, node-safe)
// ===========================================================================
/** Ảnh RGBA test xác định (không cần file ngoài): gradient + checker 16 px. */
export function makeTestTexture(width = 128, height = 128, kind = 'gradient-checker') {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const o = (y * width + x) * 4;
    if (kind === 'flat') { data[o] = 200; data[o + 1] = 100; data[o + 2] = 50; data[o + 3] = 255; continue; }
    if (kind === 'gradient') {
      data[o] = (x * 255 / Math.max(1, width - 1)) | 0;
      data[o + 1] = (y * 255 / Math.max(1, height - 1)) | 0;
      data[o + 2] = 128; data[o + 3] = 255; continue;
    }
    const cx = Math.floor(x / 16) % 2, cy = Math.floor(y / 16) % 2;
    data[o] = (x * 255 / Math.max(1, width - 1)) | 0;
    data[o + 1] = (y * 255 / Math.max(1, height - 1)) | 0;
    data[o + 2] = (cx ^ cy) ? 220 : 40;
    data[o + 3] = 255;
  }
  return { data, width, height, kind };
}

/** So sánh 2 buffer RGBA cùng độ dài: mean/max abs err + MSE/RMSE/PSNR. */
export function pixelErrorStats(a, b) {
  if (!a || !b) throw new Error('pixelErrorStats: cần 2 buffer.');
  if (a.length !== b.length) throw new Error(`pixelErrorStats: độ dài khác nhau (${a.length} != ${b.length}).`);
  let sum = 0, max = 0, sq = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    sum += d; sq += d * d;
    if (d > max) max = d;
  }
  const n = a.length;
  const mse = sq / n;
  return {
    count: n, meanAbsErr: r3(sum / n), maxAbsErr: max,
    mse: r3(mse), rmse: r3(Math.sqrt(mse)),
    psnrDb: mse === 0 ? Infinity : r3(20 * Math.log10(255 / Math.sqrt(mse))),
  };
}

// --- chuẩn hóa đầu vào encode ------------------------------------------------
function normalizeEncodeInput(image) {
  if (!image) throw new Error('encode: cần image {data,width,height} | {imageData} | canvas | Blob/Uint8Array PNG-JPEG.');
  if (image.data && Number.isInteger(image.width) && Number.isInteger(image.height))
    return { kind: 'rgba', data: image.data, width: image.width, height: image.height };
  if (image.imageData?.data)
    return { kind: 'rgba', data: image.imageData.data, width: image.imageData.width, height: image.imageData.height };
  if (typeof HTMLCanvasElement !== 'undefined' && image instanceof HTMLCanvasElement) {
    const ctx = image.getContext('2d');
    if (!ctx) throw new Error('encode: không lấy được 2d context từ canvas.');
    const img = ctx.getImageData(0, 0, image.width, image.height);
    return { kind: 'rgba', data: img.data, width: image.width, height: image.height };
  }
  if (image instanceof Uint8Array || image instanceof ArrayBuffer)
    return { kind: 'passthrough', bytes: image instanceof ArrayBuffer ? new Uint8Array(image) : image };
  if (typeof Blob !== 'undefined' && image instanceof Blob)
    return { kind: 'passthrough-blob', blob: image };
  throw new Error('encode: không nhận diện được dạng image đưa vào.');
}
function validateRgbaInput(input) {
  const { data, width, height } = input;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0)
    throw new Error(`encode: width/height không hợp lệ (${width}x${height}).`);
  if (width > 16384 || height > 16384) throw new Error(`encode: kích thước quá lớn (${width}x${height}).`);
  if (!data || data.length !== width * height * 4)
    throw new Error(`encode: data.length=${data?.length ?? 0}, kỳ vọng ${width * height * 4} (RGBA ${width}x${height}).`);
  if (width * height > BASIS_MAX_SOURCE_TEXELS)
    throw new Error(`encode: ${width * height} texel vượt giới hạn encoder ${BASIS_MAX_SOURCE_TEXELS} (~12 Mpix).`);
  const warnings = [];
  if (width % 4 !== 0 || height % 4 !== 0)
    warnings.push(`Kích thước ${width}x${height} không chia hết cho 4 — Basis pad block 4x4; KTX2Loader cảnh báo khi có mipmaps.`);
  return warnings;
}

async function ensureEncoder(opts) {
  if (_encoderModule) return { available: true };
  if (opts.encoder) {
    if (typeof opts.encoder.encodeToKTX2 !== 'function')
      return { available: false, reason: 'opts.encoder đưa vào không có encodeToKTX2.' };
    _encoderModule = opts.encoder;
    _encoderStatus = { available: true, loaded: true, engine: 'ktx2-encoder', version: BASIS_ENCODER_CDN.version, reason: null, source: 'injected' };
    return { available: true };
  }
  if (opts.autoLoad === false) return { ..._encoderStatus };
  return loadBasisEncoder(opts);
}

function buildLibOptions(opts, isKtx2File) {
  const mode = opts.mode ?? 'etc1s';
  const lib = {
    isUASTC: mode === 'uastc',
    isKTX2File: isKtx2File,
    generateMipmap: opts.generateMipmap ?? false,
    isYFlip: opts.yFlip ?? false,
    needSupercompression: opts.supercompression ?? true,
    isSetKTX2SRGBTransferFunc: opts.srgb ?? true,
  };
  if (mode === 'etc1s') {
    lib.qualityLevel = Math.min(255, Math.max(1, Math.round(opts.qualityLevel ?? 128)));
    lib.compressionLevel = Math.min(6, Math.max(0, Math.round(opts.compressionLevel ?? 2)));
  } else if (mode === 'uastc') {
    if (opts.uastcQualityLevel !== undefined)
      lib.uastcLDRQualityLevel = Math.min(4, Math.max(0, Math.round(opts.uastcQualityLevel)));
    if (opts.rdoQualityLevel !== undefined) { lib.enableRDO = true; lib.rdoQualityLevel = opts.rdoQualityLevel; }
  } else {
    throw new Error(`encode: mode phải là 'etc1s' hoặc 'uastc', nhận '${mode}'.`);
  }
  return { lib, mode };
}

async function encodeWithEncoder(image, opts, isKtx2File) {
  const format = isKtx2File ? 'ktx2' : 'basis';
  let input;
  try {
    input = normalizeEncodeInput(image);
  } catch (e) {
    return { available: false, format, reason: String(e?.message ?? e) };
  }
  const warnings = [];
  let imageDecoder;
  if (input.kind === 'rgba') {
    try { warnings.push(...validateRgbaInput(input)); } catch (e) {
      return { available: false, format, reason: String(e?.message ?? e) };
    }
    const { data, width, height } = input;
    imageDecoder = async () => ({ data: new Uint8Array(data), width, height });
  } else if (input.kind === 'passthrough') {
    if (isNode() && !opts.imageDecoder)
      return { available: false, format,
        reason: 'Node không giải mã được PNG/JPEG thô — cần opts.imageDecoder (vd sharp) hoặc đưa RGBA {data,width,height} thay cho bytes file ảnh.' };
    // Trình duyệt: để ktx2-encoder tự decode (createImageBitmap + WebGL2).
  } else if (input.kind === 'passthrough-blob') {
    if (isNode())
      return { available: false, format, reason: 'Node không giải mã được Blob ảnh — đưa RGBA {data,width,height} hoặc Uint8Array + opts.imageDecoder.' };
  }
  const ensured = await ensureEncoder(opts);
  if (!ensured.available) return { available: false, format, reason: ensured.reason };
  let libOpts;
  try { ({ lib: libOpts } = buildLibOptions(opts, isKtx2File)); } catch (e) {
    return { available: false, format, reason: String(e?.message ?? e) };
  }
  if (opts.imageDecoder) libOpts.imageDecoder = opts.imageDecoder;
  else if (imageDecoder) libOpts.imageDecoder = imageDecoder;
  const sourceBytes = input.kind === 'rgba' ? input.data : (input.bytes ?? input.blob);
  const t0 = nowMs();
  let out;
  try {
    out = await _encoderModule.encodeToKTX2(sourceBytes, libOpts);
  } catch (e) {
    return { available: false, format, reason: `Encoder Basis WASM lỗi: ${e?.message ?? e}` };
  }
  const encodeMs = r3(nowMs() - t0);
  if (!out || out.byteLength === 0)
    return { available: false, format, reason: 'Encoder trả 0 byte — input hoặc option không hợp lệ (xem log encoder).' };
  const bytes = out instanceof Uint8Array ? out : new Uint8Array(out);
  const sniff = sniffTextureContainer(bytes);
  if (sniff.format !== format)
    return { available: false, format, reason: `Encoder trả file không đúng định dạng ${format}: ${sniff.reason ?? 'magic sai'}.` };
  const header = isKtx2File ? parseKtx2Header(bytes) : parseBasisHeader(bytes);
  const rgbaBytes = input.kind === 'rgba' ? input.width * input.height * 4 : null;
  return {
    available: true, format, bytes, byteLength: bytes.length,
    width: input.width ?? header.pixelWidth ?? null,
    height: input.height ?? header.pixelHeight ?? null,
    mode: libOpts.isUASTC ? 'uastc' : 'etc1s',
    mipmaps: isKtx2File ? (header.levelCount ?? 1) : 1,
    levelCount: isKtx2File ? (header.levelCount ?? 1) : 1,
    supercompressionScheme: isKtx2File ? (header.supercompressionScheme ?? null) : null,
    dfdColorModel: isKtx2File ? (header.dfdColorModel ?? null) : null,
    header, encodeMs,
    rgbaBytes, ratio: rgbaBytes ? r3(bytes.length / rgbaBytes) : null,
    savedPct: rgbaBytes ? r3((1 - bytes.length / rgbaBytes) * 100) : null,
    warnings,
  };
}

/**
 * Encode texture thành KTX2 (.ktx2) bằng Basis Universal WASM thật.
 * image: {data,width,height} RGBA thô (khuyên dùng — chạy cả Node lẫn browser),
 *   hoặc {imageData}, <canvas>, Uint8Array/Blob PNG-JPEG (chỉ browser, trừ khi
 *   đưa opts.imageDecoder).
 * opts: {mode:'etc1s'|'uastc' (mặc định 'etc1s'), qualityLevel 1-255 (mặc định
 *   128, ETC1S), compressionLevel 0-6 (mặc định 2), generateMipmap, yFlip,
 *   supercompression, srgb, cacheDir (Node), autoLoad (mặc định true),
 *   encoder (inject sẵn, dùng cho test), imageDecoder}.
 */
export async function encodeKtx2(image, opts = {}) {
  return encodeWithEncoder(image, opts, true);
}

/**
 * Encode texture thành Basis (.basis) bằng cùng encoder WASM
 * (isKTX2File:false). Trả magic 'sB' + header Basis parse được.
 */
export async function encodeBasis(image, opts = {}) {
  return encodeWithEncoder(image, opts, false);
}

// ===========================================================================
// Round-trip decode: KTX2/Basis -> RGBA32 bằng Basis transcoder (three) rồi
// so pixel với ảnh gốc. Không cần WebGL — transcode thuần CPU sang RGBA32.
// transcoder: module đã load (loadBasisTranscoder({cacheDir}) hoặc truyền vào
// opts.transcoder). Không có transcoder -> {available:false, reason}.
// ===========================================================================
export async function decodeKtx2RoundTrip(bytes, original, opts = {}) {
  const sniff = sniffTextureContainer(bytes);
  if (!sniff.format)
    return { available: false, format: null, reason: `decode: ${sniff.reason}` };
  if (!original?.data || !Number.isInteger(original.width) || !Number.isInteger(original.height))
    return { available: false, format: sniff.format, reason: 'decode: cần original {data,width,height} RGBA để so pixel.' };
  let transcoder = opts.transcoder ?? _transcoderModule;
  if (!transcoder) {
    if (opts.autoLoad === false)
      return { available: false, format: sniff.format, reason: _transcoderStatus.reason };
    const st = await loadBasisTranscoder(opts);
    if (!st.available) return { available: false, format: sniff.format, reason: st.reason };
    transcoder = _transcoderModule;
  }
  if (!transcoder || typeof transcoder.KTX2File !== 'function')
    return { available: false, format: sniff.format, reason: 'Transcoder nạp được nhưng thiếu KTX2File — version transcoder không khớp (cần three 0.160.0 libs/basis).' };
  const t0 = nowMs();
  let decoded, width, height, levelCount;
  try {
    if (sniff.format === 'ktx2') {
      const f = new transcoder.KTX2File(new Uint8Array(bytes));
      try {
        if (!f.isValid()) throw new Error('KTX2File.isValid() = false — file KTX2 không hợp lệ/không hỗ trợ.');
        width = f.getWidth(); height = f.getHeight(); levelCount = f.getLevels();
        if (!f.startTranscoding()) throw new Error('KTX2File.startTranscoding() thất bại.');
        const size = f.getImageTranscodedSizeInBytes(0, 0, 0, TRANSCODER_FORMAT_RGBA32);
        decoded = new Uint8Array(size);
        const ok = f.transcodeImage(decoded, 0, 0, 0, TRANSCODER_FORMAT_RGBA32, 0, -1, -1);
        if (!ok) throw new Error('KTX2File.transcodeImage() trả false.');
      } finally { try { f.close(); } catch { /* ignore */ } try { f.delete(); } catch { /* ignore */ } }
    } else {
      const f = new transcoder.BasisFile(new Uint8Array(bytes));
      try {
        if (!f.startTranscoding()) throw new Error('BasisFile.startTranscoding() thất bại.');
        width = f.getImageWidth(0, 0); height = f.getImageHeight(0, 0); levelCount = 1;
        const size = f.getImageTranscodedSizeInBytes(0, 0, TRANSCODER_FORMAT_RGBA32);
        decoded = new Uint8Array(size);
        const ok = f.transcodeImage(decoded, 0, 0, TRANSCODER_FORMAT_RGBA32, 0, 0);
        if (!ok) throw new Error('BasisFile.transcodeImage() trả false.');
      } finally { try { f.delete(); } catch { /* ignore */ } }
    }
  } catch (e) {
    return { available: false, format: sniff.format, reason: `Transcode thất bại: ${e?.message ?? e}` };
  }
  const decodeMs = r3(nowMs() - t0);
  // Basis pad ảnh về bội số 4 — so vùng gốc w×h (góc trên-trái) nếu decode lớn hơn.
  const cmpW = Math.min(width, original.width), cmpH = Math.min(height, original.height);
  const ref = new Uint8Array(cmpW * cmpH * 4);
  const got = new Uint8Array(cmpW * cmpH * 4);
  for (let y = 0; y < cmpH; y++) for (let x = 0; x < cmpW; x++) {
    const so = (y * original.width + x) * 4, so2 = (y * width + x) * 4, d = (y * cmpW + x) * 4;
    for (let k = 0; k < 4; k++) { ref[d + k] = original.data[so + k]; got[d + k] = decoded[so2 + k]; }
  }
  const stats = pixelErrorStats(got, ref);
  const tolMean = opts.toleranceMean ?? 8;
  const tolMax = opts.toleranceMax ?? 64;
  return {
    available: true, format: sniff.format,
    width, height, levelCount,
    decodedWidth: width, decodedHeight: height,
    comparedWidth: cmpW, comparedHeight: cmpH,
    decodedBytes: decoded.length, decodeMs,
    meanAbsErr: stats.meanAbsErr, maxAbsErr: stats.maxAbsErr,
    mse: stats.mse, rmse: stats.rmse, psnrDb: stats.psnrDb,
    toleranceMean: tolMean, toleranceMax: tolMax,
    withinTolerance: stats.meanAbsErr <= tolMean && stats.maxAbsErr <= tolMax,
    decoded,
  };
}
