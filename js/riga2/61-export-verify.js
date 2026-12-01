// 61-export-verify.js — RIGA 2.2 (nhóm F)
// Verify export thật bằng số + project save/load/autosave/recovery +
// pose library + IK animation library + báo cáo trung thực FBX/Spine.
// ES module thuần: không DOM, không import three, không fetch, không
// side-effect top-level, không mutate input. Mọi hàm node-safe; phần cần
// trình duyệt (localStorage thật, GLTFExporter, encoder Draco/meshopt)
// nhận qua tham số (storage / buffer) hoặc trả {available:false, reason}.
//
// MỨC THẬT (đọc trước khi dùng):
// - GLB round-trip: THẬT — parse header + JSON chunk của file GLB nhị
//   phân thật (module 21 chỉ kiểm header; module này đếm xương/clip/
//   track/shape key/material/texture TRONG file đã export).
// - Shape keys / materials / textures: chỉ đếm được những gì CÓ trong
//   file GLB; module thuần không có morph/texture data nên không tạo ra
//   được chúng — caller (three.js / Blender addon 25) phải đưa vào.
// - Compression: đo thật kích thước trước/sau khi caller nén (Draco/
//   meshopt cần encoder ngoài) + minify JSON chunk của GLB (nén thật
//   bằng code, đo bằng byte). KHÔNG ước tính tỉ lệ nén Draco/meshopt.
// - FBX: web KHÔNG viết được FBX nhị phân thật (three.js GLTFExporter
//   chỉ viết GLB/GLTF). exportFbxReport() trả báo cáo trung thực +
//   đường đi qua Blender addon 25 (export_fbx / operator riga2.export_fbx);
//   chỉ available:true khi caller đưa blenderEvidence (FBX đã export
//   thật bằng Blender, magic 'Kaydara', validate_export_file ok).
// - Project save/load/autosave/recovery: THẬT trên JSON — serialize
//   toàn bộ project (profile + clip + weight + setting + library),
//   deserialize khôi phục + đo số field khôi phục được; autosave ghi
//   JSON vào storage caller đưa (localStorage ở trình duyệt, bộ nhớ
//   trong khi test Node) kèm version + timestamp; recovery đọc lại
//   sau "crash" giả lập và đo số field khôi phục.
// - Pose library (501): lưu/tải pose + trạng thái IK/FK kèm pose;
//   đo sai số góc khôi phục (độ) so với pose gốc.
// - IK animation library (355): lưu/tải clip + IK target keys; đo
//   sai số góc khôi phục (độ) + track/frame khôi phục.
// - Spine 2D (2060): web KHÔNG làm được pipeline Spine 2D đầy đủ
//   (không render/preview, không pack atlas, không xuất .spine).
//   Module này chỉ validate cấu trúc Spine skeleton JSON + map tên
//   xương sang tên chuẩn RIGA; spine2dPipelineReport() luôn trả
//   available:false kèm lý do — KHÔNG giả vờ ✅.
// - FEATURE_MAP: 355, 501, 1967, 1968, 1969, 2003, 2024, 2025, 2026,
//   2027, 2035, 2060.

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every(isNum); }

// ===========================================================================
// 1. Parse GLB nhị phân thật (header + JSON chunk + BIN chunk)
// ===========================================================================
export function parseGlb(buffer) {
  const errors = [];
  const out = { ok: false, magic: null, version: null, totalBytes: 0,
    jsonChunkBytes: 0, binChunkBytes: 0, json: null, errors };
  let bytes;
  if (buffer instanceof ArrayBuffer) bytes = new Uint8Array(buffer);
  else if (ArrayBuffer.isView(buffer)) bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  else { errors.push('not an ArrayBuffer/typed array'); return out; }
  out.totalBytes = bytes.length;
  if (bytes.length < 20) { errors.push(`too short: ${bytes.length} bytes`); return out; }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  out.magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (out.magic !== 'glTF') errors.push(`bad magic: ${JSON.stringify(out.magic)}`);
  out.version = view.getUint32(4, true);
  if (out.version !== 2) errors.push(`bad version: ${out.version}`);
  const length = view.getUint32(8, true);
  if (length !== bytes.length) errors.push(`length mismatch: header ${length} vs actual ${bytes.length}`);
  out.jsonChunkBytes = view.getUint32(12, true);
  const chunkType = String.fromCharCode(bytes[16], bytes[17], bytes[18], bytes[19]);
  if (chunkType !== 'JSON') errors.push(`bad first chunk type: ${JSON.stringify(chunkType)}`);
  if (20 + out.jsonChunkBytes > bytes.length) errors.push('JSON chunk overruns buffer');
  if (errors.length) return out;
  const jsonText = new TextDecoder('utf-8').decode(bytes.subarray(20, 20 + out.jsonChunkBytes));
  try {
    out.json = JSON.parse(jsonText);
  } catch (e) {
    errors.push(`JSON chunk parse failed: ${e.message}`);
    return out;
  }
  // BIN chunk (nếu có): nằm sau JSON chunk (đã pad 4 byte).
  const jsonPadded = 20 + Math.ceil(out.jsonChunkBytes / 4) * 4;
  if (jsonPadded + 8 <= bytes.length) {
    const binLen = view.getUint32(jsonPadded, true);
    const binType = String.fromCharCode(bytes[jsonPadded + 4], bytes[jsonPadded + 5], bytes[jsonPadded + 6], bytes[jsonPadded + 7]);
    if (binType === 'BIN\0') out.binChunkBytes = binLen;
    else errors.push(`bad second chunk type: ${JSON.stringify(binType)}`);
  }
  out.ok = errors.length === 0;
  return out;
}

// Đếm nội dung trong JSON chunk của GLB (không cần BIN chunk).
export function countGlbContents(json) {
  const skins = Array.isArray(json?.skins) ? json.skins : [];
  const joints = skins.reduce((s, sk) => s + (Array.isArray(sk.joints) ? sk.joints.length : 0), 0);
  const animations = Array.isArray(json?.animations) ? json.animations : [];
  const channels = animations.reduce((s, a) => s + (Array.isArray(a.channels) ? a.channels.length : 0), 0);
  const meshes = Array.isArray(json?.meshes) ? json.meshes : [];
  let primitives = 0;
  let morphTargets = 0;
  const morphPerMesh = [];
  for (const m of meshes) {
    const prims = Array.isArray(m.primitives) ? m.primitives : [];
    primitives += prims.length;
    let mt = 0;
    for (const p of prims) mt += Array.isArray(p.targets) ? p.targets.length : 0;
    morphTargets += mt;
    morphPerMesh.push({ name: m.name ?? null, primitives: prims.length, morphTargets: mt,
      weights: Array.isArray(m.weights) ? [...m.weights] : [] });
  }
  const materials = Array.isArray(json?.materials) ? json.materials : [];
  const textures = Array.isArray(json?.textures) ? json.textures : [];
  const images = Array.isArray(json?.images) ? json.images : [];
  const embeddedImages = images.filter((im) => Number.isInteger(im.bufferView)).length;
  return {
    skins: skins.length, joints,
    animations: animations.length,
    animationNames: animations.map((a) => a.name ?? null),
    channels,
    channelsPerAnimation: animations.map((a) => ({ name: a.name ?? null,
      channels: Array.isArray(a.channels) ? a.channels.length : 0 })),
    meshes: meshes.length, primitives, morphTargets, morphPerMesh,
    materials: materials.length,
    materialNames: materials.map((m) => m.name ?? null),
    textures: textures.length, images: images.length, embeddedImages,
    externalImages: images.length - embeddedImages,
    accessors: Array.isArray(json?.accessors) ? json.accessors.length : 0,
    bufferViews: Array.isArray(json?.bufferViews) ? json.bufferViews.length : 0,
    nodes: Array.isArray(json?.nodes) ? json.nodes.length : 0,
  };
}

// ===========================================================================
// 2. Round-trip verify: parse lại GLB đã export, đếm xương/clip/track/
//    shape key/material/texture còn đủ không (2001/2002 + 2024–2027).
// ===========================================================================
export function verifyExportedGlbRoundTrip(buffer, expected = {}) {
  const parsed = parseGlb(buffer);
  if (!parsed.ok) {
    return { ok: false, parseOk: false, errors: parsed.errors, counts: null,
      expected: { ...expected }, missing: ['glb parse failed'] };
  }
  const counts = countGlbContents(parsed.json);
  const missing = [];
  const checks = [];
  const want = (label, got, wantValue) => {
    if (wantValue === undefined || wantValue === null) return;
    const pass = got >= wantValue;
    checks.push({ label, got, expected: wantValue, pass });
    if (!pass) missing.push(`${label}: có ${got}, cần >= ${wantValue}`);
  };
  want('bones (skins.joints)', counts.joints, expected.bones);
  want('clips (animations)', counts.animations, expected.clips);
  want('tracks (animation channels)', counts.channels, expected.tracks);
  want('shape keys (morph targets)', counts.morphTargets, expected.shapeKeys);
  want('materials', counts.materials, expected.materials);
  want('textures', counts.textures, expected.textures);
  want('images', counts.images, expected.images);
  want('embedded images', counts.embeddedImages, expected.embeddedImages);
  return { ok: missing.length === 0, parseOk: true, errors: [],
    counts, expected: { ...expected }, checks, missing,
    bytes: parsed.totalBytes, jsonBytes: parsed.jsonChunkBytes,
    binBytes: parsed.binChunkBytes };
}

export function checkShapeKeysInGlb(buffer) {
  const parsed = parseGlb(buffer);
  if (!parsed.ok) return { present: false, ok: false, errors: parsed.errors, totalTargets: 0, meshes: [] };
  const counts = countGlbContents(parsed.json);
  return { present: counts.morphTargets > 0, ok: true, errors: [],
    totalTargets: counts.morphTargets, meshes: counts.morphPerMesh,
    note: counts.morphTargets > 0
      ? `GLB có ${counts.morphTargets} morph target(s) — shape key còn trong file.`
      : 'GLB không có morph target nào — shape key KHÔNG còn trong file (exporter không ghi morph).' };
}

export function checkMaterialsInGlb(buffer) {
  const parsed = parseGlb(buffer);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, count: 0, names: [] };
  const counts = countGlbContents(parsed.json);
  const pbr = (parsed.json.materials ?? []).map((m) => ({
    name: m.name ?? null,
    baseColorFactor: m.pbrMetallicRoughness?.baseColorFactor ?? null,
    baseColorTexture: Number.isInteger(m.pbrMetallicRoughness?.baseColorTexture?.index),
    metallicFactor: m.pbrMetallicRoughness?.metallicFactor ?? null,
    roughnessFactor: m.pbrMetallicRoughness?.roughnessFactor ?? null,
    doubleSided: m.doubleSided === true,
    alphaMode: m.alphaMode ?? 'OPAQUE',
  }));
  return { ok: true, errors: [], count: counts.materials, names: counts.materialNames,
    materials: pbr,
    note: counts.materials > 0
      ? `GLB có ${counts.materials} material(s).`
      : 'GLB không có material nào.' };
}

export function checkTexturesInGlb(buffer) {
  const parsed = parseGlb(buffer);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, images: 0, textures: 0, embedded: 0 };
  const counts = countGlbContents(parsed.json);
  const images = (parsed.json.images ?? []).map((im) => ({
    name: im.name ?? null, mimeType: im.mimeType ?? null,
    embedded: Number.isInteger(im.bufferView),
    uri: typeof im.uri === 'string' ? im.uri : null,
  }));
  return { ok: true, errors: [], images: counts.images, textures: counts.textures,
    embedded: counts.embeddedImages, external: counts.externalImages, imageDetails: images,
    note: counts.images === 0 ? 'GLB không có image nào.'
      : counts.embeddedImages === counts.images
        ? `Tất cả ${counts.images} image đều embedded (bufferView) trong GLB.`
        : `${counts.embeddedImages}/${counts.images} image embedded, ${counts.externalImages} image ngoài (uri).` };
}

// ===========================================================================
// 3. Compression — đo thật (2035)
// ===========================================================================
export function measureCompression(before, after) {
  const beforeBytes = before instanceof ArrayBuffer || ArrayBuffer.isView(before) ? before.byteLength : before;
  const afterBytes = after instanceof ArrayBuffer || ArrayBuffer.isView(after) ? after.byteLength : after;
  if (!isNum(beforeBytes) || !isNum(afterBytes) || beforeBytes <= 0 || afterBytes < 0) {
    throw new Error('measureCompression: cần beforeBytes > 0 và afterBytes >= 0 (số hoặc ArrayBuffer).');
  }
  const savedBytes = beforeBytes - afterBytes;
  return { beforeBytes, afterBytes, savedBytes,
    ratio: +(afterBytes / beforeBytes).toFixed(4),
    pctSaved: +((savedBytes / beforeBytes) * 100).toFixed(2),
    compressed: afterBytes < beforeBytes,
    note: afterBytes < beforeBytes
      ? `Nén thật: ${beforeBytes} -> ${afterBytes} B (tiết kiệm ${savedBytes} B, ${((savedBytes / beforeBytes) * 100).toFixed(1)}%).`
      : 'File sau không nhỏ hơn file trước — không tiết kiệm được byte nào.' };
}

// Minify JSON chunk của GLB thật: parse -> stringify không khoảng trắng ->
// rebuild GLB (giữ nguyên BIN chunk). Đo bằng byte, không ước tính.
export function minifyGlbJson(buffer) {
  const parsed = parseGlb(buffer);
  if (!parsed.ok) throw new Error(`minifyGlbJson: GLB không parse được: ${parsed.errors.join('; ')}`);
  const minJson = JSON.stringify(parsed.json);
  const jsonBytes = new TextEncoder().encode(minJson);
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const jsonChunkLen = jsonBytes.length + jsonPad;
  let binBytes = new Uint8Array(0);
  if (parsed.binChunkBytes > 0) {
    const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer)
      : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    const jsonPadded = 20 + Math.ceil(parsed.jsonChunkBytes / 4) * 4;
    binBytes = bytes.subarray(jsonPadded + 8, jsonPadded + 8 + parsed.binChunkBytes);
  }
  const totalLen = 12 + 8 + jsonChunkLen + (binBytes.length ? 8 + binBytes.length : 0);
  const out = new Uint8Array(totalLen);
  const view = new DataView(out.buffer);
  out[0] = 0x67; out[1] = 0x6c; out[2] = 0x54; out[3] = 0x46; // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLen, true);
  view.setUint32(12, jsonChunkLen, true);
  out[16] = 0x4a; out[17] = 0x53; out[18] = 0x4f; out[19] = 0x4e; // 'JSON'
  out.set(jsonBytes, 20);
  for (let i = 0; i < jsonPad; i++) out[20 + jsonBytes.length + i] = 0x20; // pad bằng space
  let off = 20 + jsonChunkLen;
  if (binBytes.length) {
    view.setUint32(off, binBytes.length, true);
    out[off + 4] = 0x42; out[off + 5] = 0x49; out[off + 6] = 0x4e; out[off + 7] = 0x00; // 'BIN\0'
    out.set(binBytes, off + 8);
  }
  const after = out.buffer;
  const m = measureCompression(parsed.totalBytes, after.byteLength);
  const reparse = parseGlb(after);
  return { buffer: after, beforeBytes: parsed.totalBytes, afterBytes: after.byteLength,
    savedBytes: m.savedBytes, ratio: m.ratio, pctSaved: m.pctSaved,
    jsonBeforeBytes: parsed.jsonChunkBytes, jsonAfterBytes: jsonBytes.length,
    reparseOk: reparse.ok,
    note: `Minify JSON chunk: ${parsed.jsonChunkBytes} -> ${jsonBytes.length} B; tổng ${parsed.totalBytes} -> ${after.byteLength} B.` };
}

export function measureGlbSizeParts(buffer) {
  const parsed = parseGlb(buffer);
  if (!parsed.ok) throw new Error(`measureGlbSizeParts: ${parsed.errors.join('; ')}`);
  return { totalBytes: parsed.totalBytes, jsonBytes: parsed.jsonChunkBytes,
    binBytes: parsed.binChunkBytes,
    jsonPct: +((parsed.jsonChunkBytes / parsed.totalBytes) * 100).toFixed(1),
    binPct: +((parsed.binChunkBytes / parsed.totalBytes) * 100).toFixed(1) };
}

// ===========================================================================
// 4. FBX — báo cáo TRUNG THỰC (2003)
// ===========================================================================
export const FBX_ADDON_PATH = 'js/riga2/25-blender-addon.py';
export const FBX_ADDON_FUNCTIONS = Object.freeze(['export_fbx', 'export_character']);
export const FBX_ADDON_OPERATOR = 'riga2.export_fbx';
export const FBX_ADDON_CLI = 'blender --background --python js/riga2/25-blender-addon.py -- --export out.fbx --export-fmt fbx';

export function exportFbxReport(profile, clips, opts = {}) {
  const bones = Array.isArray(profile?.bones) ? profile.bones.length : 0;
  const clipNames = (clips ?? []).map((c) => c?.name ?? '?');
  const evidence = opts.blenderEvidence ?? null;
  const evidenceOk = !!evidence && evidence.magicOk === true && evidence.validated === true
    && isNum(evidence.fbxBytes) && evidence.fbxBytes > 0;
  const intermediate = {
    profileId: profile?.id ?? null, bones,
    clips: (clips ?? []).map((c) => ({ name: c?.name ?? null, duration: c?.duration ?? null,
      fps: c?.fps ?? null, tracks: Object.keys(c?.tracks ?? {}) })),
    config: { format: 'fbx', upAxis: 'Z', forwardAxis: '-Y', unitScale: 1 },
  };
  const base = {
    format: 'fbx', available: evidenceOk,
    webCanWriteFbxBinary: false,
    reason: evidenceOk
      ? 'FBX nhị phân thật đã được Blender addon 25 export (bằng chứng kèm theo) — web chỉ làm cầu nối, không tự viết FBX.'
      : 'Web (three.js GLTFExporter) KHÔNG viết được file FBX nhị phân thật — chỉ xuất được dữ liệu trung gian JSON + cần Blender addon 25 để ghi FBX binary thật.',
    intermediate,
    addon: { file: FBX_ADDON_PATH, functions: [...FBX_ADDON_FUNCTIONS],
      operator: FBX_ADDON_OPERATOR, cli: FBX_ADDON_CLI,
      note: 'Trong Blender: operator riga2.export_fbx (panel RIGA 2.0) hoặc CLI --export/--export-fmt fbx; xuất qua bpy.ops.export_scene.fbx (bake_anim=True).' },
    steps: [
      '1. Web: exportFbxReport() xuất dữ liệu trung gian JSON (profile + clip) — không phải FBX.',
      '2. Blender: mở file .py addon 25, chạy export_fbx(armature, "out.fbx") hoặc operator riga2.export_fbx.',
      '3. Kiểm: validate_export_file("out.fbx") — magic "Kaydara", size > 0.',
      '4. Đưa blenderEvidence {fbxBytes, magicOk:true, validated:true} vào exportFbxReport() để báo cáo chuyển available:true.',
    ],
    clipNames,
  };
  if (evidenceOk) base.evidence = { ...evidence };
  return base;
}

// ===========================================================================
// 5. Project serialize / deserialize + đo field khôi phục (1968)
// ===========================================================================
export const PROJECT_SCHEMA_VERSION = 1;
export const PROJECT_REQUIRED_FIELDS = Object.freeze(['id', 'name', 'version']);

export function flattenPaths(obj, prefix = '') {
  const paths = [];
  const walk = (v, p) => {
    if (v !== null && typeof v === 'object') {
      const keys = Array.isArray(v) ? v.map((_, i) => String(i)) : Object.keys(v);
      if (keys.length === 0) { paths.push(p); return; }
      for (const k of keys) walk(v[k], p ? `${p}.${k}` : k);
    } else {
      paths.push(p);
    }
  };
  walk(obj, prefix);
  return paths;
}
function valueAt(obj, path) {
  let cur = obj;
  for (const k of path.split('.')) {
    if (cur === null || typeof cur !== 'object' || !(k in cur)) return { found: false };
    cur = cur[k];
  }
  return { found: true, value: cur };
}
export function countProjectFields(project) {
  const paths = flattenPaths(project ?? {});
  return { totalFields: paths.length, fields: paths };
}
export function measureProjectRestore(original, restored) {
  const origPaths = flattenPaths(original ?? {});
  let restoredCount = 0;
  const missingFields = [];
  for (const p of origPaths) {
    const r = valueAt(restored ?? {}, p);
    if (r.found && JSON.stringify(r.value) === JSON.stringify(valueAt(original, p).value)) restoredCount += 1;
    else missingFields.push(p);
  }
  return { totalFields: origPaths.length, restoredFields: restoredCount,
    missingFields: missingFields.slice(0, 50), missingCount: missingFields.length,
    restoredPct: origPaths.length ? +((restoredCount / origPaths.length) * 100).toFixed(2) : 100 };
}

export function validateProjectObject(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return { ok: false, errors: ['project không phải object'] };
  for (const f of PROJECT_REQUIRED_FIELDS) {
    if (f === 'version') { if (!isNum(data.version)) errors.push('thiếu version (số)'); }
    else if (typeof data[f] !== 'string' || !data[f]) errors.push(`thiếu ${f}`);
  }
  if (data.profile !== undefined && data.profile !== null) {
    if (!Array.isArray(data.profile.bones) || !data.profile.bones.length) errors.push('profile.bones thiếu/rỗng');
  }
  if (data.clips !== undefined && data.clips !== null) {
    if (!Array.isArray(data.clips)) errors.push('clips phải là mảng');
    else for (const c of data.clips) {
      if (!c?.name || !c.tracks || typeof c.tracks !== 'object') errors.push(`clip thiếu name/tracks: ${JSON.stringify(c?.name ?? null)}`);
    }
  }
  if (data.weights !== undefined && data.weights !== null && !Array.isArray(data.weights.vertices)) {
    errors.push('weights.vertices thiếu');
  }
  return { ok: errors.length === 0, errors };
}

// serializeProject(project) — project đầy đủ: {id, name, version,
// template, profileId, profile, clips, weights, settings, library,
// history, createdAt, updatedAt}. Trả {json, bytes, fieldCount, fields}.
export function serializeProject(project) {
  const v = validateProjectObject(project);
  if (!v.ok) throw new Error(`serializeProject: ${v.errors.join('; ')}`);
  const full = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: project.id, name: project.name, version: project.version,
    template: project.template ?? 'blank', profileId: project.profileId ?? null,
    profile: project.profile ?? null, clips: project.clips ?? [],
    weights: project.weights ?? null, settings: project.settings ?? {},
    library: project.library ?? null, history: project.history ?? [],
    createdAt: project.createdAt ?? Date.now(), updatedAt: Date.now(),
  };
  const json = JSON.stringify(full);
  const fields = flattenPaths(full);
  return { json, bytes: json.length, fieldCount: fields.length, fields,
    schemaVersion: PROJECT_SCHEMA_VERSION, id: full.id, name: full.name, version: full.version };
}

export function deserializeProject(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (data.schemaVersion !== undefined && data.schemaVersion !== PROJECT_SCHEMA_VERSION) {
    throw new Error(`deserializeProject: schemaVersion ${data.schemaVersion} != ${PROJECT_SCHEMA_VERSION} (không tự migrate).`);
  }
  const v = validateProjectObject(data);
  if (!v.ok) throw new Error(`deserializeProject: ${v.errors.join('; ')}`);
  const project = clone(data);
  delete project.schemaVersion;
  const fields = flattenPaths(project);
  return { project, fieldCount: fields.length, fields, ok: true };
}

// ===========================================================================
// 6. Autosave + recovery (1967, 1969)
// ===========================================================================
export function createMemoryStorage() {
  const map = new Map();
  const store = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    _riga61memory: true,
  };
  return store;
}
const __defaultMemoryStorage = createMemoryStorage();

export function autosaveKeyFor(projectId) { return `riga2-autosave-${projectId}`; }

export function autosaveProject(storage, project, { key = null, version = PROJECT_SCHEMA_VERSION } = {}) {
  const store = storage ?? __defaultMemoryStorage;
  if (typeof store.setItem !== 'function') throw new Error('autosaveProject: storage cần setItem(key, value).');
  const v = validateProjectObject(project);
  if (!v.ok) throw new Error(`autosaveProject: ${v.errors.join('; ')}`);
  const saveKey = key ?? autosaveKeyFor(project.id);
  const payload = { schemaVersion: version, savedAt: Date.now(), project: clone(project) };
  const json = JSON.stringify(payload);
  store.setItem(saveKey, json);
  return { key: saveKey, bytes: json.length, savedAt: payload.savedAt,
    schemaVersion: version,
    storageKind: store._riga61memory ? 'memory'
      : (typeof localStorage !== 'undefined' && store === localStorage ? 'localStorage' : 'custom') };
}

// Đọc lại autosave sau "crash" giả lập: caller chỉ cần drop tham chiếu
// project gốc rồi gọi hàm này — đo số field khôi phục được.
export function recoverAutosave(storage, key) {
  const store = storage ?? __defaultMemoryStorage;
  if (typeof store.getItem !== 'function') throw new Error('recoverAutosave: storage cần getItem(key).');
  const raw = store.getItem(key);
  if (raw === null || raw === undefined) {
    return { recovered: false, reason: 'no autosave found', project: null,
      restoredFields: 0, totalFields: 0, missingFields: [], savedAt: null, ageMs: null };
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { recovered: false, reason: 'corrupt autosave (JSON parse failed)', corrupt: true,
      project: null, restoredFields: 0, totalFields: 0, missingFields: [], savedAt: null, ageMs: null };
  }
  const savedAt = isNum(data.savedAt) ? data.savedAt : null;
  const v = validateProjectObject(data.project);
  if (!v.ok) {
    return { recovered: false, reason: `autosave project không hợp lệ: ${v.errors.join('; ')}`,
      project: null, restoredFields: 0, totalFields: 0, missingFields: [], savedAt, ageMs: savedAt === null ? null : Date.now() - savedAt };
  }
  const project = clone(data.project);
  const fields = flattenPaths(project);
  return { recovered: true, reason: '', project,
    restoredFields: fields.length, totalFields: fields.length, missingFields: [],
    savedAt, ageMs: savedAt === null ? null : Date.now() - savedAt,
    schemaVersion: data.schemaVersion ?? null };
}

// ===========================================================================
// 7. Pose library — pose + trạng thái IK/FK (501)
// ===========================================================================
export function createPoseLibrary() { return { poses: {}, order: [], version: 1 }; }

export function validatePoseObject(pose) {
  const errors = [];
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) return { ok: false, errors: ['pose không phải object'] };
  if (!Object.keys(pose).length) errors.push('pose rỗng');
  for (const [bone, j] of Object.entries(pose)) {
    if (!j || typeof j !== 'object') { errors.push(`${bone}: joint không phải object`); continue; }
    if (j.rotDeg !== undefined && !isVec3(j.rotDeg)) errors.push(`${bone}: rotDeg phải là [x,y,z] số`);
    if (j.pos !== undefined && !isVec3(j.pos)) errors.push(`${bone}: pos phải là [x,y,z] số`);
    if (j.rotDeg === undefined && j.pos === undefined) errors.push(`${bone}: cần rotDeg hoặc pos`);
  }
  return { ok: errors.length === 0, errors };
}

export function savePoseToLibrary(library, name, pose, { ikState = null, profileId = null, note = '' } = {}) {
  if (!library || typeof library !== 'object' || !library.poses) throw new Error('savePoseToLibrary: library phải là createPoseLibrary().');
  if (typeof name !== 'string' || !name) throw new Error('savePoseToLibrary: thiếu name.');
  const v = validatePoseObject(pose);
  if (!v.ok) throw new Error(`savePoseToLibrary: ${v.errors.join('; ')}`);
  const entry = { id: `pose_${Date.now().toString(36)}_${library.order.length + 1}`,
    name, profileId, pose: clone(pose), ikState: ikState === null ? null : clone(ikState),
    note, savedAt: Date.now(), boneCount: Object.keys(pose).length };
  library.poses[entry.id] = entry;
  if (!library.order.includes(entry.id)) library.order.push(entry.id);
  return { id: entry.id, name, boneCount: entry.boneCount, savedAt: entry.savedAt,
    hasIkState: entry.ikState !== null };
}

export function loadPoseFromLibrary(library, nameOrId) {
  if (!library?.poses) throw new Error('loadPoseFromLibrary: library không hợp lệ.');
  const entry = library.poses[nameOrId]
    ?? library.order.map((id) => library.poses[id]).find((e) => e?.name === nameOrId)
    ?? null;
  if (!entry) return { found: false, pose: null, ikState: null, profileId: null };
  return { found: true, id: entry.id, name: entry.name, pose: clone(entry.pose),
    ikState: entry.ikState === null ? null : clone(entry.ikState),
    profileId: entry.profileId, savedAt: entry.savedAt, boneCount: entry.boneCount };
}

// Sai số góc lớn nhất/trung bình (độ) giữa 2 pose — đo khôi phục pose.
export function measurePoseError(poseA, poseB) {
  const perBone = {};
  let max = 0, sum = 0, count = 0;
  const missingBones = [];
  for (const [bone, j] of Object.entries(poseA ?? {})) {
    const k = poseB?.[bone];
    if (!k || !Array.isArray(j.rotDeg) || !Array.isArray(k.rotDeg)) { missingBones.push(bone); continue; }
    const err = Math.max(...j.rotDeg.map((v, i) => Math.abs(v - k.rotDeg[i])));
    perBone[bone] = +err.toFixed(4);
    max = Math.max(max, err); sum += err; count += 1;
  }
  return { maxErrorDeg: +max.toFixed(4), meanErrorDeg: count ? +(sum / count).toFixed(4) : 0,
    bonesCompared: count, missingBones, perBone };
}

// ===========================================================================
// 8. IK animation library — clip + IK target keys (355)
// ===========================================================================
export function createClipLibrary() { return { clips: {}, order: [], version: 1 }; }

export function validateClipObject(clip) {
  const errors = [];
  if (!clip || typeof clip !== 'object') return { ok: false, errors: ['clip không phải object'] };
  if (typeof clip.name !== 'string' || !clip.name) errors.push('thiếu name');
  if (!Number.isInteger(clip.fps) || clip.fps < 1 || clip.fps > 240) errors.push('fps phải là số nguyên 1..240');
  if (!isNum(clip.duration) || clip.duration <= 0) errors.push('duration phải > 0');
  if (!clip.tracks || typeof clip.tracks !== 'object' || !Object.keys(clip.tracks).length) errors.push('thiếu tracks');
  else {
    for (const [bone, tr] of Object.entries(clip.tracks)) {
      if (!Array.isArray(tr.times) || !tr.times.length) { errors.push(`${bone}: thiếu times`); continue; }
      for (let i = 1; i < tr.times.length; i++) {
        if (!(tr.times[i] > tr.times[i - 1])) { errors.push(`${bone}: times không tăng`); break; }
      }
      if (!Array.isArray(tr.rotationsDeg) || tr.rotationsDeg.length !== tr.times.length) {
        errors.push(`${bone}: rotationsDeg lệch số mẫu`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function saveClipToLibrary(library, name, clip, { ikTargets = null, note = '' } = {}) {
  if (!library || typeof library !== 'object' || !library.clips) throw new Error('saveClipToLibrary: library phải là createClipLibrary().');
  if (typeof name !== 'string' || !name) throw new Error('saveClipToLibrary: thiếu name.');
  const v = validateClipObject(clip);
  if (!v.ok) throw new Error(`saveClipToLibrary: ${v.errors.join('; ')}`);
  const frames = Object.values(clip.tracks)[0]?.times.length ?? 0;
  const entry = { id: `clip_${Date.now().toString(36)}_${library.order.length + 1}`,
    name, clip: clone(clip), ikTargets: ikTargets === null ? null : clone(ikTargets),
    note, savedAt: Date.now(), trackCount: Object.keys(clip.tracks).length, frames };
  library.clips[entry.id] = entry;
  if (!library.order.includes(entry.id)) library.order.push(entry.id);
  return { id: entry.id, name, trackCount: entry.trackCount, frames,
    savedAt: entry.savedAt, hasIkTargets: entry.ikTargets !== null };
}

export function loadClipFromLibrary(library, nameOrId) {
  if (!library?.clips) throw new Error('loadClipFromLibrary: library không hợp lệ.');
  const entry = library.clips[nameOrId]
    ?? library.order.map((id) => library.clips[id]).find((e) => e?.name === nameOrId)
    ?? null;
  if (!entry) return { found: false, clip: null, ikTargets: null };
  return { found: true, id: entry.id, name: entry.name, clip: clone(entry.clip),
    ikTargets: entry.ikTargets === null ? null : clone(entry.ikTargets),
    savedAt: entry.savedAt, trackCount: entry.trackCount, frames: entry.frames };
}

// Sai số góc lớn nhất/trung bình (độ) giữa 2 clip — đo khôi phục clip.
export function measureClipError(clipA, clipB) {
  const perTrack = {};
  let max = 0, sum = 0, count = 0, framesCompared = 0;
  const missingTracks = [];
  for (const [bone, tr] of Object.entries(clipA?.tracks ?? {})) {
    const other = clipB?.tracks?.[bone];
    if (!other) { missingTracks.push(bone); continue; }
    const n = Math.min(tr.rotationsDeg.length, other.rotationsDeg.length);
    let trackMax = 0;
    for (let i = 0; i < n; i++) {
      const err = Math.max(...tr.rotationsDeg[i].map((v, k) => Math.abs(v - other.rotationsDeg[i][k])));
      trackMax = Math.max(trackMax, err);
      sum += err; count += 1;
    }
    perTrack[bone] = { maxErrorDeg: +trackMax.toFixed(4), frames: n };
    max = Math.max(max, trackMax);
    framesCompared = Math.max(framesCompared, n);
  }
  return { maxErrorDeg: +max.toFixed(4), meanErrorDeg: count ? +(sum / count).toFixed(4) : 0,
    tracksCompared: Object.keys(perTrack).length, missingTracks, framesCompared, perTrack };
}

// ===========================================================================
// 9. Spine 2D asset pipeline — kiểm tra TRUNG THỰC (2060)
// ===========================================================================
export const SPINE_BONE_ALIASES = Object.freeze({
  root: 'hips', pelvis: 'hips', torso: 'chest', spine: 'spine',
  chest: 'chest', neck: 'neck', head: 'head',
  'upper-arm-l': 'upperArm_L', 'upper-arm-r': 'upperArm_R',
  'fore-arm-l': 'lowerArm_L', 'fore-arm-r': 'lowerArm_R',
  'hand-l': 'hand_L', 'hand-r': 'hand_R',
  'thigh-l': 'upperLeg_L', 'thigh-r': 'upperLeg_R',
  'shin-l': 'lowerLeg_L', 'shin-r': 'lowerLeg_R',
  'foot-l': 'foot_L', 'foot-r': 'foot_R',
});

export function mapSpineBonesToRiga(spineBones) {
  const mapped = {};
  const unmapped = [];
  for (const b of spineBones ?? []) {
    const name = typeof b === 'string' ? b : b?.name;
    if (!name) continue;
    const key = String(name).toLowerCase().replace(/[^a-z0-9-]/g, '');
    const canon = SPINE_BONE_ALIASES[key] ?? SPINE_BONE_ALIASES[String(name).toLowerCase()];
    if (canon) mapped[name] = canon;
    else unmapped.push(name);
  }
  return { mapped, unmapped };
}

// Chỉ validate CẤU TRÚC Spine skeleton JSON (bones/slots/skins/animations).
// Không render, không pack atlas, không xuất .spine — web không làm được.
export function checkSpine2dAsset(data) {
  const errors = [];
  const warnings = [];
  if (!data || typeof data !== 'object') {
    return { structureOk: false, errors: ['Spine data không phải object (cần skeleton JSON: {skeleton, bones, slots, ...})'],
      warnings, bones: 0, slots: 0, skins: 0, animations: 0 };
  }
  const bones = Array.isArray(data.bones) ? data.bones : null;
  const slots = Array.isArray(data.slots) ? data.slots : null;
  if (!bones || !bones.length) errors.push('thiếu bones[] (mảng xương Spine)');
  else for (const b of bones) if (!b?.name) errors.push('bone thiếu name');
  if (!slots) errors.push('thiếu slots[] (mảng slot Spine)');
  if (data.skeleton && typeof data.skeleton.spine !== 'string') warnings.push('skeleton.spine không phải string "x.y" (phiên bản Spine không rõ).');
  if (!data.skins) warnings.push('không có skins — asset chỉ có skeleton, không có hình.');
  if (!data.animations) warnings.push('không có animations — skeleton tĩnh.');
  const boneNames = (bones ?? []).map((b) => b.name);
  const mapping = mapSpineBonesToRiga(boneNames);
  return { structureOk: errors.length === 0, errors, warnings,
    bones: boneNames.length, slots: (slots ?? []).length,
    skins: data.skins ? Object.keys(data.skins).length : 0,
    animations: data.animations ? Object.keys(data.animations).length : 0,
    boneMapping: mapping,
    note: 'Chỉ kiểm cấu trúc JSON — không kiểm được hình ảnh/atlas (cần file .atlas + ảnh PNG đi kèm).' };
}

export function spine2dPipelineReport(data = null) {
  const structure = data ? checkSpine2dAsset(data) : null;
  return { available: false, status: 'not-supported',
    reason: 'Spine là pipeline 2D (skeleton JSON + atlas + ảnh PNG + Spine runtime) — RIGA web là pipeline 3D (GLB/GLTF): '
      + 'không render/preview được skeleton Spine, không pack atlas, không xuất file .spine, và GLB 3D không dùng được trong Spine. '
      + 'Module này chỉ validate được cấu trúc Spine skeleton JSON + map tên xương sang tên chuẩn RIGA.',
    structure,
    whatWorks: [
      'validate cấu trúc Spine skeleton JSON (bones/slots/skins/animations)',
      'map tên xương Spine sang tên chuẩn RIGA (mapSpineBonesToRiga)',
    ],
    whatMissing: [
      'render/preview skeleton Spine (cần Spine runtime / spine-ts)',
      'pack atlas (cần texture packer + ảnh PNG)',
      'xuất project .spine',
      'retarget animation Spine <-> clip RIGA 3D',
    ],
    suggestion: 'Muốn pipeline Spine 2D thật: nạp spine-ts runtime + texture packer ở trình duyệt, hoặc xử lý atlas bằng công cụ ngoài rồi import skeleton JSON đã validate bằng checkSpine2dAsset().',
  };
}
