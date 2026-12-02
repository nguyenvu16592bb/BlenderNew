// tests/test-71-basis.mjs — RIGA 2.4 (mục 2040: encoder Basis/KTX2 thật)
// Node, không cần browser. Chạy: node tests/test-71-basis.mjs
// Kiểm:
//   (A) Thuần JS, không mạng — luôn chạy: magic/sniff, parse header KTX2 +
//       Basis (header tổng hợp + header thật), ảnh mẫu xác định, pixelErrorStats,
//       trạng thái chưa nạp (available:false + reason), encode/decode khi chưa
//       nạp (available:false, không throw), wrapper encode với encoder giả
//       (KTX2 tổng hợp -> parse đúng; rác -> available:false), mode lạ,
//       input sai, liên kết module 62 (reportWithBasis71).
//   (B) Encode THẬT qua CDN jsDelivr (ktx2-encoder@0.6.0 + transcoder three
//       0.160.0): ETC1S/UASTC/mipmap/.basis, magic đúng, byte giảm thật,
//       header parse được, round-trip decode về RGBA32 khớp pixel trong ngưỡng.
//       Nếu CDN chặn/không có mạng: SKIP có lý do, KHÔNG FAIL giả.
// Cache tải về đặt ở os.tmpdir() (tải lại mỗi lần chạy test, không ghi vào repo).

import {
  BASIS_ENCODER_CDN, BASIS_ENCODER_NODE_FILES,
  KTX2_MAGIC, BASIS_MAGIC, KTX2_DFD_ETC1S, KTX2_DFD_UASTC,
  TRANSCODER_FORMAT_RGBA32, BASIS_MAX_SOURCE_TEXELS,
  basisKtx2Available, basisTranscoderAvailable, _resetBasisKtx2State,
  basisKtx2ImportMap, loadBasisEncoder, loadBasisTranscoder,
  isKtx2, isBasisFile, sniffTextureContainer,
  parseKtx2Header, parseBasisHeader,
  makeTestTexture, pixelErrorStats,
  encodeKtx2, encodeBasis, decodeKtx2RoundTrip,
} from '../js/riga2/71-basis-ktx2.js';
import { textureCompressionReportWithBasis71 } from '../js/riga2/62-export-texture.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let pass = 0; let fail = 0; let skipped = 0;
const failures = [];
function check(name, cond, detail = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (cond) pass++; else { fail++; failures.push(name); }
}
function skip(name, reason) {
  console.log(`SKIP ${name} — ${reason}`);
  skipped++;
}

// ------------------------------------------------------------ fixtures ---
function buildSyntheticKtx2({ width = 128, height = 128, levelCount = 1, supercompressionScheme = 1 } = {}) {
  const totalLen = 80 + levelCount * 24 + 64; // header + level index + DFD giả 64 B
  const out = new Uint8Array(totalLen);
  out.set(KTX2_MAGIC, 0);
  const v = new DataView(out.buffer);
  v.setUint32(12, 0, true); // vkFormat = UNDEFINED (Basis supercompressed)
  v.setUint32(16, 1, true); // typeSize
  v.setUint32(20, width, true); v.setUint32(24, height, true);
  v.setUint32(28, 0, true); // depth
  v.setUint32(32, 0, true); // layerCount (0 = 1 layer theo spec? ktx2-encoder ghi 0)
  v.setUint32(36, 1, true); // faceCount
  v.setUint32(40, levelCount, true);
  v.setUint32(44, supercompressionScheme, true);
  v.setUint32(48, 80 + levelCount * 24, true); // dfdByteOffset
  v.setUint32(52, 64, true); // dfdByteLength
  v.setUint32(56, 0, true); v.setUint32(60, 0, true); // kvd
  v.setUint32(64, 0, true); v.setUint32(68, 0, true); // sgd
  for (let i = 0; i < levelCount; i++) {
    const o = 80 + i * 24;
    v.setBigUint64(o, BigInt(80 + levelCount * 24 + 64), true);
    v.setBigUint64(o + 8, BigInt(810 - i * 100), true);
    v.setBigUint64(o + 16, BigInt(1024), true);
  }
  // DFD: totalSize u32 @dfd, vendorId u16 @+4, descriptorType u16 @+6,
  // version u16 @+8, blockSize u16 @+10, colorModel u8 @+12, transfer u8 @+14.
  const dfdOff = 80 + levelCount * 24;
  v.setUint32(dfdOff, 64, true);
  out[dfdOff + 12] = KTX2_DFD_ETC1S;
  out[dfdOff + 14] = 2; // transferFunction sRGB
  return out;
}
function buildSyntheticBasis({ totalImages = 1, totalSlices = 1, texFormat = 0 } = {}) {
  const headerSize = 77;
  const dataSize = 146;
  const out = new Uint8Array(headerSize + dataSize);
  out[0] = 0x73; out[1] = 0x42; // 'sB'
  const v = new DataView(out.buffer);
  v.setUint16(2, 19, true); // version 0x13
  v.setUint16(4, headerSize, true);
  v.setUint16(6, 0, true); // crc (không kiểm ở đây)
  v.setUint32(8, dataSize, true);
  v.setUint16(12, 0, true);
  out[14] = totalSlices & 0xff; out[15] = (totalSlices >> 8) & 0xff; out[16] = (totalSlices >> 16) & 0xff;
  out[17] = totalImages & 0xff; out[18] = (totalImages >> 8) & 0xff; out[19] = (totalImages >> 16) & 0xff;
  out[20] = texFormat;
  return out;
}

// ------------------------------------------------- (A) hằng số + CDN ---
{
  check('71 KTX2_MAGIC: 12 byte đúng chuẩn', KTX2_MAGIC.length === 12 && KTX2_MAGIC[0] === 0xab && KTX2_MAGIC[1] === 0x4b,
    KTX2_MAGIC.map((b) => b.toString(16).padStart(2, '0')).join(' '));
  check('71 KTX2_MAGIC byte 6 là 0x30 (\'0\' ASCII trong "KTX 20", không phải 0x00)',
    KTX2_MAGIC[6] === 0x30 && KTX2_MAGIC[5] === 0x32);
  check('71 BASIS_MAGIC: "sB"', BASIS_MAGIC[0] === 0x73 && BASIS_MAGIC[1] === 0x42);
  check('71 CDN pin: ktx2-encoder@0.6.0 + wasm 3288143 B',
    BASIS_ENCODER_CDN.package === 'ktx2-encoder' && BASIS_ENCODER_CDN.version === '0.6.0'
    && BASIS_ENCODER_CDN.wasmBytes === 3288143 && BASIS_ENCODER_CDN.wasm.includes('ktx2-encoder@0.6.0'),
    BASIS_ENCODER_CDN.cdnBase);
  check('71 CDN pin: transcoder three@0.160.0 + wasm 499935 B',
    BASIS_ENCODER_CDN.transcoder.package === 'three' && BASIS_ENCODER_CDN.transcoder.version === '0.160.0'
    && BASIS_ENCODER_CDN.transcoder.wasmBytes === 499935);
  check('71 NODE_FILES: 8 file dist (kể cả wasm)', BASIS_ENCODER_NODE_FILES.length === 8
    && BASIS_ENCODER_NODE_FILES.some((f) => f.path.endsWith('basis_encoder.wasm') && f.bytes === 3288143),
    BASIS_ENCODER_NODE_FILES.map((f) => f.path).join(','));
  check('71 TRANSCODER_FORMAT_RGBA32 = 13 (như three KTX2Loader)', TRANSCODER_FORMAT_RGBA32 === 13);
  check('71 BASIS_MAX_SOURCE_TEXELS = 12 Mpix', BASIS_MAX_SOURCE_TEXELS === 12 * 1024 * 1024);
  const im = basisKtx2ImportMap();
  check('71 importmap: đủ ktx2-encoder + ktx-parse đúng version',
    im.imports['ktx2-encoder'].includes('ktx2-encoder@0.6.0/dist/web/index.js')
    && im.imports['ktx-parse'].includes('ktx-parse@1.1.0/dist/ktx-parse.esm.js'),
    JSON.stringify(im.imports));
}

// ------------------------------------------------- (A) ảnh mẫu + sai số ---
{
  const t1 = makeTestTexture(128, 128);
  const t2 = makeTestTexture(128, 128);
  check('71 makeTestTexture: 128x128 RGBA, xác định (2 lần giống nhau)',
    t1.data.length === 128 * 128 * 4 && t1.data.every((v, i) => v === t2.data[i]),
    `len=${t1.data.length} kind=${t1.kind}`);
  check('71 makeTestTexture pixel (0,0)=[0,0,40,255], (16,0) checker 220',
    t1.data[0] === 0 && t1.data[1] === 0 && t1.data[2] === 40 && t1.data[3] === 255
    && t1.data[(16 * 4) + 2] === 220,
    `p00=[${t1.data.slice(0, 4)}] p16,0b=${t1.data[16 * 4 + 2]}`);
  const flat = makeTestTexture(4, 4, 'flat');
  check('71 makeTestTexture flat: mọi pixel [200,100,50,255]',
    flat.data.every((v, i) => v === [200, 100, 50, 255][i % 4]));
  const s0 = pixelErrorStats(new Uint8Array([10, 20, 30, 40]), new Uint8Array([10, 20, 30, 40]));
  check('71 pixelErrorStats (giống nhau): mean 0, max 0, psnr Infinity',
    s0.meanAbsErr === 0 && s0.maxAbsErr === 0 && s0.psnrDb === Infinity);
  const s1 = pixelErrorStats(new Uint8Array([0, 0, 0, 0]), new Uint8Array([10, 0, 0, 0]));
  check('71 pixelErrorStats (lệch 10 ở 1/4 kênh): mean 2.5, max 10',
    s1.meanAbsErr === 2.5 && s1.maxAbsErr === 10, `mean=${s1.meanAbsErr} max=${s1.maxAbsErr} psnr=${s1.psnrDb}`);
  let threw = false;
  try { pixelErrorStats(new Uint8Array(4), new Uint8Array(8)); } catch { threw = true; }
  check('71 pixelErrorStats (độ dài khác): throw', threw);
}

// ------------------------------------------------- (A) sniff + parse ---
{
  const ktx = buildSyntheticKtx2();
  check('71 isKtx2/sniff: nhận KTX2 tổng hợp', isKtx2(ktx) && sniffTextureContainer(ktx).format === 'ktx2');
  const bas = buildSyntheticBasis();
  check('71 isBasisFile/sniff: nhận Basis tổng hợp', isBasisFile(bas) && sniffTextureContainer(bas).format === 'basis');
  const garbage = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  check('71 sniff (rác): format null + reason', sniffTextureContainer(garbage).format === null
    && /Không phải KTX2/.test(sniffTextureContainer(garbage).reason));
  check('71 sniff (quá ngắn): format null', sniffTextureContainer(new Uint8Array(2)).format === null);
  const h = parseKtx2Header(ktx);
  check('71 parseKtx2Header: 128x128, 1 level, BasisLZ, DFD ETC1S',
    h.ok && h.pixelWidth === 128 && h.pixelHeight === 128 && h.levelCount === 1
    && h.supercompressionScheme === 1 && h.dfdColorModel === KTX2_DFD_ETC1S
    && h.levels[0].byteLength === 810 && h.vkFormat === 0,
    `w=${h.pixelWidth} levels=${h.levelCount} scheme=${h.supercompressionScheme} dfd=${h.dfdColorModel}`);
  const hBad = parseKtx2Header(garbage);
  check('71 parseKtx2Header (rác): ok=false', hBad.ok === false && hBad.errors.length > 0);
  const hb = parseBasisHeader(bas);
  check('71 parseBasisHeader: ver 19, headerSize 77, 1 slice/image, ETC1S',
    hb.ok && hb.version === 19 && hb.headerSize === 77 && hb.totalSlices === 1
    && hb.totalImages === 1 && hb.texFormat === 0 && hb.texFormatName === 'ETC1S'
    && hb.dataSize === 146,
    `ver=${hb.version} header=${hb.headerSize} data=${hb.dataSize} slices=${hb.totalSlices}`);
  const hbBad = parseBasisHeader(garbage);
  check('71 parseBasisHeader (rác): ok=false', hbBad.ok === false);
  const basUastc = buildSyntheticBasis({ texFormat: 1 });
  check('71 parseBasisHeader (UASTC): texFormatName UASTC4x4',
    parseBasisHeader(basUastc).texFormatName === 'UASTC4x4');
}

// ------------------------------------------- (A) chưa nạp: fail rõ ràng ---
{
  _resetBasisKtx2State();
  const st = basisKtx2Available();
  check('71 basisKtx2Available() ban đầu: available=false + reason',
    st.available === false && st.loaded === false && typeof st.reason === 'string' && st.reason.length > 10,
    st.reason);
  const tst = basisTranscoderAvailable();
  check('71 basisTranscoderAvailable() ban đầu: available=false', tst.available === false);
  const tex = makeTestTexture(32, 32);
  const noEnc = await encodeKtx2(tex, { autoLoad: false });
  check('71 encodeKtx2 (chưa nạp, autoLoad=false): available=false, không throw',
    noEnc.available === false && /Chưa nạp/.test(noEnc.reason), noEnc.reason);
  const noBas = await encodeBasis(tex, { autoLoad: false });
  check('71 encodeBasis (chưa nạp): available=false', noBas.available === false);
  const noDec = await decodeKtx2RoundTrip(buildSyntheticKtx2(), tex, { autoLoad: false });
  check('71 decodeKtx2RoundTrip (chưa nạp transcoder): available=false',
    noDec.available === false && typeof noDec.reason === 'string');
  const decGarbage = await decodeKtx2RoundTrip(new Uint8Array([9, 9, 9, 9]), tex, { autoLoad: false });
  check('71 decodeKtx2RoundTrip (bytes rác): available=false + reason',
    decGarbage.available === false && /Không phải KTX2/.test(decGarbage.reason));
  const badInput = await encodeKtx2({ data: new Uint8Array(10), width: 4, height: 4 }, { autoLoad: false });
  check('71 encodeKtx2 (data thiếu byte): available=false + reason',
    badInput.available === false && /data.length/.test(badInput.reason));
  const noLoadNode = await loadBasisEncoder({});
  check('71 loadBasisEncoder({}) ở Node (không cacheDir): available=false + lý do cacheDir',
    noLoadNode.available === false && /cacheDir/.test(noLoadNode.reason), noLoadNode.reason);
}

// --------------------------------- (A) wrapper encode với encoder giả ---
{
  _resetBasisKtx2State();
  const fakeKtx2 = buildSyntheticKtx2();
  const fakeEncoder = {
    encodeToKTX2: async (bytes, libOpts) => {
      if (libOpts.isKTX2File === false) return buildSyntheticBasis();
      return fakeKtx2;
    },
  };
  const tex = makeTestTexture(128, 128);
  const r = await encodeKtx2(tex, { encoder: fakeEncoder, mode: 'etc1s' });
  check('71 encodeKtx2 (encoder giả trả KTX2 hợp lệ): available + header parse đúng',
    r.available === true && r.format === 'ktx2' && r.byteLength === fakeKtx2.length
    && r.header.pixelWidth === 128 && r.header.supercompressionScheme === 1
    && r.mode === 'etc1s' && r.ratio !== null && r.encodeMs >= 0,
    `bytes=${r.byteLength} ratio=${r.ratio} mode=${r.mode} ms=${r.encodeMs}`);
  const rb = await encodeBasis(tex, { encoder: fakeEncoder, mode: 'etc1s' });
  check('71 encodeBasis (encoder giả trả .basis): available + header Basis đúng',
    rb.available === true && rb.format === 'basis' && rb.header.version === 19
    && rb.header.texFormatName === 'ETC1S',
    `bytes=${rb.byteLength} ver=${rb.header.version}`);
  const badMode = await encodeKtx2(tex, { encoder: fakeEncoder, mode: 'xxx' });
  check("71 encodeKtx2 (mode 'xxx'): available=false + reason mode",
    badMode.available === false && /mode/.test(badMode.reason), badMode.reason);
  const garbageEncoder = { encodeToKTX2: async () => new Uint8Array([1, 2, 3, 4]) };
  _resetBasisKtx2State();
  const rg = await encodeKtx2(tex, { encoder: garbageEncoder });
  check('71 encodeKtx2 (encoder trả rác): available=false, không nhận vơ là KTX2',
    rg.available === false && /không đúng định dạng/.test(rg.reason), rg.reason);
  const emptyEncoder = { encodeToKTX2: async () => new Uint8Array(0) };
  _resetBasisKtx2State();
  const re = await encodeKtx2(tex, { encoder: emptyEncoder });
  check('71 encodeKtx2 (encoder trả 0 byte): available=false',
    re.available === false && /0 byte/.test(re.reason));
  const oddTex = makeTestTexture(130, 130);
  _resetBasisKtx2State();
  const ro = await encodeKtx2(oddTex, { encoder: fakeEncoder });
  check('71 encodeKtx2 (130x130 không chia hết cho 4): warning pad block',
    ro.available === true && ro.warnings.some((w) => /không chia hết cho 4/.test(w)),
    ro.warnings.join(' | '));
  _resetBasisKtx2State();
}

// ------------------------------------------------- (A) liên kết module 62 ---
{
  const base = textureCompressionReportWithBasis71(null);
  check('62 reportWithBasis71(null): giữ báo cáo cũ (KTX2 false)',
    base.basisKtx2.available === false && base.available === true);
  const live = textureCompressionReportWithBasis71(
    { available: true, engine: 'ktx2-encoder', version: '0.6.0', source: 'test' });
  check('62 reportWithBasis71(live): KTX2 true + functions có encodeKtx2',
    live.basisKtx2.available === true && live.basisKtx2.engine === 'ktx2-encoder'
    && live.functions.includes('encodeKtx2') && live.functions.includes('decodeKtx2RoundTrip'),
    JSON.stringify(live.basisKtx2));
}

// --------------------------------------- (B) encode THẬT qua CDN (SKIP nếu chặn) ---
{
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'riga71-basis-'));
  const tex = makeTestTexture(128, 128);
  const encStatus = await loadBasisEncoder({ cacheDir });
  if (!encStatus.available) {
    skip('71 [CDN] loadBasisEncoder', encStatus.reason);
    skip('71 [CDN] encodeKtx2 ETC1S thật', 'encoder chưa nạp — ' + encStatus.reason);
    skip('71 [CDN] encodeKtx2 UASTC thật', 'encoder chưa nạp — ' + encStatus.reason);
    skip('71 [CDN] encodeKtx2 mipmap thật', 'encoder chưa nạp — ' + encStatus.reason);
    skip('71 [CDN] encodeBasis thật', 'encoder chưa nạp — ' + encStatus.reason);
    skip('71 [CDN] parse KTX2 thật bằng ktx-parse', 'encoder chưa nạp — ' + encStatus.reason);
    skip('71 [CDN] round-trip decode thật', 'encoder/transcoder chưa nạp — ' + encStatus.reason);
  } else {
    check('71 [CDN] loadBasisEncoder: available, engine ktx2-encoder 0.6.0',
      encStatus.available === true && encStatus.engine === 'ktx2-encoder' && encStatus.version === '0.6.0',
      `source=${encStatus.source}`);
    const t0 = Date.now();
    const etc = await encodeKtx2(tex, { mode: 'etc1s', qualityLevel: 128, generateMipmap: false });
    check('71 [CDN] encodeKtx2 ETC1S 128x128: magic KTX2, byte giảm thật (ratio < 0.1)',
      etc.available === true && etc.format === 'ktx2' && isKtx2(etc.bytes)
      && etc.byteLength < tex.data.length && etc.ratio < 0.1
      && etc.header.ok && etc.header.pixelWidth === 128 && etc.header.pixelHeight === 128
      && etc.header.supercompressionScheme === 1 && etc.header.dfdColorModel === KTX2_DFD_ETC1S,
      `rgba=${tex.data.length}B -> ktx2=${etc.byteLength}B ratio=${etc.ratio} saved=${etc.savedPct}% ms=${etc.encodeMs} levels=${etc.levelCount} wallMs=${Date.now() - t0}`);
    const uas = await encodeKtx2(tex, { mode: 'uastc', generateMipmap: false });
    check('71 [CDN] encodeKtx2 UASTC 128x128: magic KTX2, DFD UASTC, byte giảm thật',
      uas.available === true && isKtx2(uas.bytes) && uas.byteLength < tex.data.length
      && uas.header.dfdColorModel === KTX2_DFD_UASTC && uas.header.supercompressionScheme === 2,
      `rgba=${tex.data.length}B -> ktx2=${uas.byteLength}B ratio=${uas.ratio} ms=${uas.encodeMs}`);
    const mip = await encodeKtx2(tex, { mode: 'etc1s', qualityLevel: 128, generateMipmap: true });
    check('71 [CDN] encodeKtx2 ETC1S + mipmap: 8 level (128 -> 1)',
      mip.available === true && mip.levelCount === 8 && mip.header.levels.length === 8,
      `bytes=${mip.byteLength} levels=${mip.levelCount} ms=${mip.encodeMs}`);
    const bas = await encodeBasis(tex, { mode: 'etc1s', qualityLevel: 128 });
    check('71 [CDN] encodeBasis 128x128: magic "sB", header Basis thật (ver 19, 77 B, 1 image, ETC1S)',
      bas.available === true && bas.format === 'basis' && isBasisFile(bas.bytes)
      && bas.header.ok && bas.header.version === 19 && bas.header.headerSize === 77
      && bas.header.totalImages === 1 && bas.header.texFormatName === 'ETC1S'
      && bas.byteLength < tex.data.length,
      `rgba=${tex.data.length}B -> basis=${bas.byteLength}B ratio=${bas.ratio} ms=${bas.encodeMs}`);
    // KTX2 thật parse lại bằng ktx-parse (thư viện của chính encoder).
    try {
      const ktxParse = await import(pathToFileURL(path.join(cacheDir, 'ktx2-encoder', 'node_modules', 'ktx-parse', 'dist', 'ktx-parse.esm.js')).href);
      const container = ktxParse.read(etc.bytes);
      check('71 [CDN] ktx-parse đọc lại KTX2 thật: 128x128, 1 level, vkFormat 0',
        container.pixelWidth === 128 && container.pixelHeight === 128
        && container.levels.length === 1 && container.vkFormat === 0,
        `levels=${container.levels.length} level0=${container.levels[0].levelData.byteLength}B`);
    } catch (e) {
      check('71 [CDN] ktx-parse đọc lại KTX2 thật', false, String(e?.message ?? e));
    }
    // Round-trip decode bằng transcoder three.
    const trStatus = await loadBasisTranscoder({ cacheDir });
    if (!trStatus.available) {
      skip('71 [CDN] round-trip ETC1S', trStatus.reason);
      skip('71 [CDN] round-trip UASTC', trStatus.reason);
      skip('71 [CDN] round-trip Basis', trStatus.reason);
    } else {
      const rtEtc = await decodeKtx2RoundTrip(etc.bytes, tex, {});
      check('71 [CDN] round-trip ETC1S: decode về RGBA32, meanAbsErr ≤ 5, max ≤ 32',
        rtEtc.available === true && rtEtc.withinTolerance
        && rtEtc.meanAbsErr <= 5 && rtEtc.maxAbsErr <= 32 && rtEtc.psnrDb > 30,
        `mean=${rtEtc.meanAbsErr} max=${rtEtc.maxAbsErr} psnr=${rtEtc.psnrDb}dB ms=${rtEtc.decodeMs}`);
      const rtUas = await decodeKtx2RoundTrip(uas.bytes, tex, {});
      check('71 [CDN] round-trip UASTC: gần như không mất mát (mean ≤ 1, max ≤ 4)',
        rtUas.available === true && rtUas.meanAbsErr <= 1 && rtUas.maxAbsErr <= 4,
        `mean=${rtUas.meanAbsErr} max=${rtUas.maxAbsErr} psnr=${rtUas.psnrDb}dB`);
      const rtBas = await decodeKtx2RoundTrip(bas.bytes, tex, {});
      check('71 [CDN] round-trip Basis: decode về RGBA32, meanAbsErr ≤ 5',
        rtBas.available === true && rtBas.format === 'basis' && rtBas.meanAbsErr <= 5 && rtBas.maxAbsErr <= 32,
        `mean=${rtBas.meanAbsErr} max=${rtBas.maxAbsErr} psnr=${rtBas.psnrDb}dB`);
    }
  }
  try { fs.rmSync(cacheDir, { recursive: true, force: true }); } catch { /* dọn cache test, lỗi thì thôi */ }
}

// ------------------------------------------------------------------ summary ---
console.log('');
console.log(`${pass} passed, ${fail} failed, ${skipped} skipped`);
if (fail > 0) { console.log(`FAILURES: ${failures.join(' | ')}`); process.exit(1); }
