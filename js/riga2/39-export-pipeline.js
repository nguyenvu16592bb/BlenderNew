// 39-export-pipeline.js — RIGA 2.1 (nhóm E)
// Export pipeline DỮ LIỆU cho clip/profile thuần (CONTRACT).
// ES module thuần: không DOM, không import three, không fetch/localStorage,
// không side-effect top-level, không mutate input, KHÔNG tạo file nhị phân.
// GLB/GLTF đi qua module 21 qua THAM SỐ deps {plainClipToThreeClip,
// exportGlb, validateExportedGlb} — không import chéo cứng; thiếu deps thì
// trả {available:false, reason} trung thực.
// Đơn vị: mét, độ, giây.
//
// MỨC THẬT từng định dạng (đọc trước khi dùng):
// - GLB: thật, qua GLTFExporter của caller (module 21). GLTF (JSON): cần
//   exporter chạy binary:false — hàm trả cấu hình + ghi rõ cần caller.
// - BVH: TEXT thật, sinh từ profile (hierarchy) + clip (motion) — đọc được
//   bằng Blender/MotionBuilder.
// - OBJ: TEXT trung gian — skeleton dạng điểm/đoạn thẳng ở rest pose (không
//   có mesh data trong module thuần nên không xuất mesh thật).
// - FBX: ❌ binary trên web thuần — chỉ xuất DỮ LIỆU TRUNG GIAN (JSON: mesh
//   refs + skeleton + clip) + ghi rõ cần Blender (addon module 25) để ghi
//   FBX binary thật. Không giả vờ đã xuất FBX.
// - Texture compression: ❌ cần encoder (basis/ktx2) — chỉ ghi cấu hình.
// - Morph target: dữ liệu trung gian (shape key refs) — không có morph data
//   trong schema thuần nên không xuất giá trị thật.

export const EXPORT_FORMATS = Object.freeze([
  'glb', 'gltf', 'fbx', 'bvh', 'obj', 'animation-json', 'skeleton-json',
  'rig-config-json', 'pose-json', 'weight-json', 'animation-clip',
  'motion-json', 'morph-target', 'character-package', 'complete-package',
]);
export const GAME_ENGINES = Object.freeze([
  'three.js', 'pixijs', 'unity', 'unreal', 'godot', 'babylon.js',
  'playcanvas', 'webgl', 'webgpu', 'spine-2d',
]);

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

// ---------------------------------------------------------------------------
// 1. Export config + validate (2016–2035)
// ---------------------------------------------------------------------------
export function buildExportConfig(format, opts = {}) {
  if (!EXPORT_FORMATS.includes(format)) throw new Error(`buildExportConfig: format ${format} không hỗ trợ.`);
  return {
    format,
    characters: opts.characters ?? 'selected', // 'selected' | 'all'
    includeMesh: opts.includeMesh ?? true,
    includeSkeleton: opts.includeSkeleton ?? true,
    includeSkinning: opts.includeSkinning ?? true,
    includeDeformationBones: opts.includeDeformationBones ?? true,
    includeAnimation: opts.includeAnimation ?? true,
    clips: opts.clips ?? 'all', // 'all' | [names] | 'current'
    includeShapeKeys: opts.includeShapeKeys ?? false,
    includeMaterials: opts.includeMaterials ?? true,
    includeTextures: opts.includeTextures ?? true,
    embedTextures: opts.embedTextures ?? false,
    customProperties: opts.customProperties ?? {},
    includeRootMotion: opts.includeRootMotion ?? true,
    range: opts.range ?? null, // {start, end} giây | null = toàn clip
    pose: opts.pose ?? 'current', // 'current' | 'rest'
    unitScale: opts.unitScale ?? 1,
    upAxis: opts.upAxis ?? 'Y',
    forwardAxis: opts.forwardAxis ?? '+Z',
    compression: opts.compression ?? 'none', // 'none' | 'draco' | 'meshopt'
  };
}
export function validateExportConfig(config) {
  const errors = [], warnings = [];
  if (!config || typeof config !== 'object') return { ok: false, errors: ['config thiếu'], warnings };
  if (!EXPORT_FORMATS.includes(config.format)) errors.push(`format ${config.format} không hỗ trợ`);
  if (!['selected', 'all'].includes(config.characters)) errors.push(`characters ${config.characters} sai`);
  if (!(config.unitScale > 0)) errors.push('unitScale phải > 0');
  if (!['Y', 'Z'].includes(config.upAxis)) errors.push(`upAxis ${config.upAxis} sai (Y/Z)`);
  if (!['+Z', '-Z', '+X', '-X'].includes(config.forwardAxis)) errors.push(`forwardAxis ${config.forwardAxis} sai`);
  if (!['none', 'draco', 'meshopt'].includes(config.compression)) errors.push(`compression ${config.compression} sai`);
  if (config.range) {
    if (!(config.range.start >= 0 && config.range.end > config.range.start)) errors.push('range start/end sai');
  }
  if (config.includeShapeKeys) warnings.push('Shape keys: không có morph data trong schema thuần — chỉ ghi cờ, giá trị trống.');
  if (config.embedTextures) warnings.push('Embedded textures: không có texture data trong module thuần — cờ chỉ có tác dụng khi caller đưa texture vào.');
  if (config.compression !== 'none') warnings.push(`Compression ${config.compression}: cần encoder ngoài (Draco/meshopt) — config chỉ ghi yêu cầu, không nén thật.`);
  if (config.format === 'fbx') warnings.push('FBX: chỉ xuất dữ liệu trung gian JSON — cần Blender để ghi FBX binary thật.');
  if (config.format === 'obj') warnings.push('OBJ: chỉ xuất skeleton dạng điểm/đoạn (không có mesh data) — không phải mesh thật.');
  return { ok: errors.length === 0, errors, warnings };
}

// ---------------------------------------------------------------------------
// 2. Export dữ liệu JSON (2006–2012) — thật, text
// ---------------------------------------------------------------------------
export function exportAnimationJson(clip) {
  if (!clip?.tracks) throw new Error('exportAnimationJson: clip thiếu tracks.');
  const json = JSON.stringify(clip);
  return { format: 'animation-json', json, bytes: json.length, clipName: clip.name };
}
export function exportSkeletonJson(profile) {
  if (!profile?.bones) throw new Error('exportSkeletonJson: profile thiếu bones.');
  const json = JSON.stringify(profile);
  return { format: 'skeleton-json', json, bytes: json.length, boneCount: profile.bones.length };
}
export function exportRigConfigJson(config) {
  if (!config || typeof config !== 'object') throw new Error('exportRigConfigJson: config thiếu.');
  const json = JSON.stringify(config);
  return { format: 'rig-config-json', json, bytes: json.length };
}
export function exportPoseJson(pose) {
  if (!pose || typeof pose !== 'object') throw new Error('exportPoseJson: pose thiếu.');
  const json = JSON.stringify(pose);
  return { format: 'pose-json', json, bytes: json.length, boneCount: Object.keys(pose).length };
}
export function exportWeightJson(weightData) {
  if (!weightData || !Array.isArray(weightData.vertices)) throw new Error('exportWeightJson: cần {vertices:[...]}.');
  const json = JSON.stringify(weightData);
  return { format: 'weight-json', json, bytes: json.length, vertexCount: weightData.vertices.length };
}
export function exportMotionJson(frames) {
  if (!Array.isArray(frames)) throw new Error('exportMotionJson: frames phải là mảng.');
  const json = JSON.stringify({ frames });
  return { format: 'motion-json', json, bytes: json.length, frameCount: frames.length };
}
export function exportClipData(clip, config = {}) {
  // Xuất 1 clip theo config (range, fps, pose rest/current).
  const cfg = buildExportConfig('animation-clip', config);
  const v = validateExportConfig(cfg);
  if (!v.ok) throw new Error(`exportClipData: ${v.errors.join('; ')}`);
  let out = clone(clip);
  if (cfg.range) {
    const { start, end } = cfg.range;
    for (const tr of Object.values(out.tracks)) {
      const idx = tr.times.map((t, i) => [t, i]).filter(([t]) => t >= start && t <= end);
      tr.times = idx.map(([t]) => +(t - start).toFixed(5));
      tr.rotationsDeg = idx.map(([, i]) => tr.rotationsDeg[i]);
      if (tr.positions) tr.positions = idx.map(([, i]) => tr.positions[i]);
    }
    out.duration = +(end - start).toFixed(5);
  }
  const json = JSON.stringify(out);
  return { format: 'animation-clip', json, bytes: json.length, clipName: out.name, warnings: v.warnings };
}
export function exportMorphTargetData(morphRefs) {
  // Chỉ refs — không có morph data thật trong schema thuần.
  return { format: 'morph-target', available: false,
    reason: 'Schema thuần không có morph/shape-key data — chỉ xuất được refs.',
    refs: (morphRefs ?? []).map((m) => ({ name: m.name ?? m, weight: m.weight ?? 0 })) };
}
export function exportCharacterPackage(profile, clips, { config = {} } = {}) {
  const skel = exportSkeletonJson(profile);
  const anims = (clips ?? []).map((c) => exportAnimationJson(c));
  const pkg = { kind: 'character-package', profileId: profile?.id ?? null,
    skeleton: JSON.parse(skel.json), animations: anims.map((a) => JSON.parse(a.json)),
    config: buildExportConfig('character-package', config) };
  const json = JSON.stringify(pkg);
  return { format: 'character-package', json, bytes: json.length, clipCount: anims.length };
}
export function exportCompletePackage(project, library) {
  const pkg = { kind: 'complete-asset-package', exportedAt: Date.now(),
    project: project ?? null, assets: library ?? null };
  const json = JSON.stringify(pkg);
  return { format: 'complete-package', json, bytes: json.length };
}

// ---------------------------------------------------------------------------
// 3. GLB / GLTF qua module 21 (deps) — 2001, 2002
// ---------------------------------------------------------------------------
export async function exportGlbViaDeps(deps, THREE, GLTFExporter, root, clips, config = {}) {
  if (typeof deps?.exportGlb !== 'function' || typeof deps?.plainClipToThreeClip !== 'function') {
    return { available: false, format: 'glb', reason: 'Cần deps module 21 {plainClipToThreeClip, exportGlb} qua tham số — chưa được truyền.' };
  }
  const cfg = buildExportConfig('glb', config);
  const v = validateExportConfig(cfg);
  if (!v.ok) throw new Error(`exportGlbViaDeps: ${v.errors.join('; ')}`);
  const threeClips = (clips ?? []).map((c) => deps.plainClipToThreeClip(THREE, c));
  const buffer = await deps.exportGlb(THREE, GLTFExporter, root, threeClips, { binary: true });
  const valid = typeof deps.validateExportedGlb === 'function' ? deps.validateExportedGlb(buffer) : null;
  return { available: true, format: 'glb', bytes: buffer.byteLength, valid, warnings: v.warnings };
}
export function exportGltfConfig(config = {}) {
  // GLTF JSON: cần exporter binary:false của caller — chỉ trả cấu hình.
  const cfg = buildExportConfig('gltf', config);
  const v = validateExportConfig(cfg);
  return { format: 'gltf', available: 'needs-caller-exporter', config: cfg, validation: v,
    note: 'GLTF JSON cần GLTFExporter chạy binary:false ở caller (module 21 exportGlb ép binary:true) — chưa có hàm xuất GLTF JSON trực tiếp.' };
}

// ---------------------------------------------------------------------------
// 4. FBX / BVH / OBJ — dữ liệu trung gian + BVH text thật (2003–2005)
// ---------------------------------------------------------------------------
export function buildFbxIntermediate(profile, clips, config = {}) {
  const cfg = buildExportConfig('fbx', config);
  const v = validateExportConfig(cfg);
  return { format: 'fbx-intermediate', available: false,
    reason: 'FBX binary cần Blender (addon module 25) — đây chỉ là dữ liệu trung gian JSON để addon đọc.',
    data: { profileId: profile?.id ?? null, bones: (profile?.bones ?? []).map((b) => ({ name: b.name, parent: b.parent, pos: b.pos })),
      clips: (clips ?? []).map((c) => ({ name: c.name, duration: c.duration, fps: c.fps, tracks: Object.keys(c.tracks) })),
      config: cfg }, warnings: v.warnings };
}
function eulerToQuatDeg([rx = 0, ry = 0, rz = 0] = []) {
  const D2R = Math.PI / 180;
  const x = rx * D2R * 0.5, y = ry * D2R * 0.5, z = rz * D2R * 0.5;
  const c1 = Math.cos(x), s1 = Math.sin(x), c2 = Math.cos(y), s2 = Math.sin(y);
  const c3 = Math.cos(z), s3 = Math.sin(z);
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
// BVH text thật: hierarchy từ profile + motion từ clip (Euler XYZ -> BVH
// dùng thứ tự ZXY? BVH chuẩn dùng Zrotation Xrotation Yrotation — ở đây ghi
// theo thứ tự X/Y/Z của clip và ghi rõ trong header comment).
export function buildBvhText(profile, clip) {
  if (!profile?.bones?.length) throw new Error('buildBvhText: profile thiếu bones.');
  if (!clip?.tracks) throw new Error('buildBvhText: clip thiếu tracks.');
  const bones = profile.bones;
  const children = new Map(bones.map((b) => [b.name, []]));
  let root = null;
  for (const b of bones) {
    if (b.parent && children.has(b.parent)) children.get(b.parent).push(b.name);
    else if (!root) root = b.name;
  }
  const byName = new Map(bones.map((b) => [b.name, b]));
  const fmt = (n) => (Number.isFinite(n) ? n.toFixed(6) : '0.000000');
  const lines = [];
  lines.push('# BVH generated by RIGA 2.1 (procedural clip, Euler XYZ order)');
  lines.push(`HIERARCHY`);
  const writeBone = (name, depth) => {
    const b = byName.get(name);
    const ind = '  '.repeat(depth);
    const isRoot = depth === 0;
    lines.push(`${ind}${isRoot ? 'ROOT' : 'JOINT'} ${name}`);
    lines.push(`${ind}{`);
    const off = b.pos ?? [0, 0, 0];
    lines.push(`${ind}  OFFSET ${fmt(off[0])} ${fmt(off[1])} ${fmt(off[2])}`);
    lines.push(`${ind}  CHANNELS ${isRoot ? '6 Xposition Yposition Zposition Xrotation Yrotation Zrotation' : '3 Xrotation Yrotation Zrotation'}`);
    const kids = children.get(name) ?? [];
    if (!kids.length) {
      lines.push(`${ind}  End Site`);
      lines.push(`${ind}  {`);
      lines.push(`${ind}    OFFSET 0.000000 ${fmt((b.lengthM ?? 0.1) * -1)} 0.000000`);
      lines.push(`${ind}  }`);
    } else for (const k of kids) writeBone(k, depth + 1);
    lines.push(`${ind}}`);
  };
  writeBone(root ?? bones[0].name, 0);
  const first = Object.values(clip.tracks)[0];
  const n = first ? first.times.length : 0;
  lines.push('MOTION');
  lines.push(`Frames: ${n}`);
  lines.push(`Frame Time: ${clip.fps > 0 ? (1 / clip.fps).toFixed(6) : '0.033333'}`);
  const order = [];
  const collect = (name) => { order.push(name); for (const k of children.get(name) ?? []) collect(k); };
  collect(root ?? bones[0].name);
  for (let i = 0; i < n; i++) {
    const vals = [];
    for (const name of order) {
      const tr = clip.tracks[name];
      const isRoot = name === (root ?? bones[0].name);
      if (isRoot) {
        const p = tr?.positions?.[i] ?? [0, 0, 0];
        vals.push(fmt(p[0]), fmt(p[1]), fmt(p[2]));
      }
      const r = tr?.rotationsDeg?.[i] ?? [0, 0, 0];
      vals.push(fmt(r[0]), fmt(r[1]), fmt(r[2]));
    }
    lines.push(vals.join(' '));
  }
  const text = lines.join('\n');
  return { format: 'bvh', text, bytes: text.length, frames: n, bones: order.length,
    note: 'BVH text thật; rotation theo thứ tự X/Y/Z của clip (BVH reader mặc định ZXY — kiểm lại khi import nếu thấy lệch trục).' };
}
export function buildObjIntermediate(profile, { pose = null } = {}) {
  // Skeleton ở rest pose (hoặc pose cho trước): vertices = vị trí xương,
  // lines = đoạn cha-con. Không phải mesh.
  const bones = profile?.bones ?? [];
  const byName = new Map(bones.map((b) => [b.name, b]));
  const posOf = (b) => {
    if (pose?.[b.name]?.pos) return pose[b.name].pos;
    // Vị trí tuyệt đối: cộng dồn offset cha (T-pose, không xoay).
    let p = [0, 0, 0];
    let cur = b;
    const chain = [];
    while (cur) { chain.unshift(cur); cur = cur.parent ? byName.get(cur.parent) : null; }
    for (const c of chain) { p = [p[0] + (c.pos?.[0] ?? 0), p[1] + (c.pos?.[1] ?? 0), p[2] + (c.pos?.[2] ?? 0)]; }
    return p;
  };
  const lines = ['# OBJ skeleton intermediate — RIGA 2.1 (points + lines, not a mesh)'];
  bones.forEach((b, i) => { const p = posOf(b); lines.push(`v ${p[0].toFixed(4)} ${p[1].toFixed(4)} ${p[2].toFixed(4)} # ${b.name} (${i + 1})`); });
  const idx = new Map(bones.map((b, i) => [b.name, i + 1]));
  for (const b of bones) if (b.parent && idx.has(b.parent)) lines.push(`l ${idx.get(b.parent)} ${idx.get(b.name)}`);
  const text = lines.join('\n');
  return { format: 'obj-intermediate', text, bytes: text.length, vertices: bones.length,
    note: 'OBJ trung gian: skeleton dạng điểm/đoạn — không có mesh, cần mesh data thật để xuất OBJ mesh.' };
}

// ---------------------------------------------------------------------------
// 5. Export optimization (2036–2050) — dữ liệu
// ---------------------------------------------------------------------------
export function optimizeMeshData(mesh, { weldEps = 1e-5 } = {}) {
  // mesh: {positions:[[x,y,z]...], indices:[...]} — gộp vertex trùng.
  if (!mesh || !Array.isArray(mesh.positions)) throw new Error('optimizeMeshData: cần {positions, indices}.');
  const map = new Map();
  const newPos = [];
  const remap = [];
  let merged = 0;
  mesh.positions.forEach((p, i) => {
    const key = p.map((v) => Math.round(v / weldEps)).join(',');
    if (map.has(key)) { remap[i] = map.get(key); merged += 1; }
    else { map.set(key, newPos.length); remap[i] = newPos.length; newPos.push([...p]); }
  });
  const newIdx = (mesh.indices ?? []).map((i) => remap[i]);
  return { mesh: { positions: newPos, indices: newIdx }, originalVertices: mesh.positions.length,
    optimizedVertices: newPos.length, mergedVertices: merged };
}
export function reduceVertices(mesh, targetCount) {
  // Giảm vertex bằng lấy mẫu đều (xấp xỉ nhanh, không phải decimation thật).
  if (!mesh?.positions?.length) throw new Error('reduceVertices: mesh thiếu positions.');
  if (targetCount >= mesh.positions.length) return { mesh: clone(mesh), reduced: 0, method: 'none' };
  const step = mesh.positions.length / targetCount;
  const keep = new Set();
  for (let i = 0; i < targetCount; i++) keep.add(Math.floor(i * step));
  const remap = new Map();
  const newPos = [];
  mesh.positions.forEach((p, i) => { if (keep.has(i)) { remap.set(i, newPos.length); newPos.push([...p]); } });
  const newIdx = (mesh.indices ?? []).filter((i) => remap.has(i)).map((i) => remap.get(i));
  return { mesh: { positions: newPos, indices: newIdx }, reduced: mesh.positions.length - newPos.length,
    method: 'uniform-sample', note: 'Lấy mẫu đều — không phải decimation bảo toàn hình dạng.' };
}
export function optimizeIndices(indices) {
  // Sắp xếp lại index theo thứ tự xuất hiện đầu tiên (tăng cache locality).
  const seen = new Map();
  const out = [];
  let next = 0;
  for (const i of indices ?? []) {
    if (!seen.has(i)) seen.set(i, next++);
    out.push(seen.get(i));
  }
  return { indices: out, uniqueVertices: seen.size };
}
export function optimizeMaterials(materials) {
  const seen = new Map();
  const out = [];
  let deduped = 0;
  for (const m of materials ?? []) {
    const key = JSON.stringify(m);
    if (seen.has(key)) deduped += 1;
    else { seen.set(key, true); out.push(m); }
  }
  return { materials: out, deduped };
}
export function textureCompressionInfo() {
  return { available: false, reason: 'Texture compression (Basis/KTX2) cần encoder — không có trên web thuần RIGA 2.1.',
    suggestion: 'Nén texture bằng công cụ ngoài (gltf-transform / Blender) trước khi import.' };
}
export function optimizeBoneCount(profile, usedBones) {
  const used = new Set(usedBones ?? []);
  const kept = (profile?.bones ?? []).filter((b) => used.has(b.name) || !b.parent);
  const removed = (profile?.bones ?? []).filter((b) => !used.has(b.name) && b.parent).map((b) => b.name);
  return { bones: kept, removed, removedCount: removed.length };
}
export function removeUnusedBones(profile, clips) {
  const used = new Set();
  for (const c of clips ?? []) for (const b of Object.keys(c.tracks ?? {})) used.add(b);
  return optimizeBoneCount(profile, [...used]);
}
export function reduceInfluences(weightData, maxInfluences = 4) {
  if (!weightData?.vertices) throw new Error('reduceInfluences: cần weightData {vertices}.');
  let reduced = 0;
  const vertices = weightData.vertices.map((v) => {
    const inf = [...(v.influences ?? [])].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0)).slice(0, maxInfluences);
    reduced += Math.max(0, (v.influences ?? []).length - inf.length);
    const sum = inf.reduce((s, x) => s + (x.weight ?? 0), 0) || 1;
    return { ...v, influences: inf.map((x) => ({ bone: x.bone, weight: +(x.weight / sum).toFixed(4) })) };
  });
  return { weightData: { ...weightData, vertices }, reducedInfluences: reduced };
}
export function optimizeWeights(weightData, { maxInfluences = 4 } = {}) {
  return reduceInfluences(weightData, maxInfluences);
}
export function reduceKeyframesExport(clip, tolDeg = 0.5) {
  // Bỏ key nằm trên đoạn thẳng nối 2 key kề (sai số < tol).
  const out = clone(clip);
  let removed = 0;
  for (const tr of Object.values(out.tracks)) {
    const keep = [0];
    for (let i = 1; i < tr.times.length - 1; i++) {
      const a = tr.rotationsDeg[i - 1], b = tr.rotationsDeg[i + 1], c = tr.rotationsDeg[i];
      const u = (tr.times[i] - tr.times[i - 1]) / (tr.times[i + 1] - tr.times[i - 1] || 1);
      const pred = a.map((v, k) => v + (b[k] - v) * u);
      const err = Math.max(...c.map((v, k) => Math.abs(v - pred[k])));
      if (err > tolDeg) keep.push(i); else removed += 1;
    }
    keep.push(tr.times.length - 1);
    tr.times = keep.map((i) => tr.times[i]);
    tr.rotationsDeg = keep.map((i) => tr.rotationsDeg[i]);
    if (tr.positions) tr.positions = keep.map((i) => tr.positions[i]);
  }
  return { clip: out, removedKeys: removed };
}
export function sampleAnimationExport(clip, fps) {
  if (!Number.isInteger(fps) || fps < 1) throw new Error('sampleAnimationExport: fps >= 1.');
  const n = Math.round(clip.duration * fps) + 1;
  const times = Array.from({ length: n }, (_, i) => i === n - 1 ? clip.duration : +(i / fps).toFixed(5));
  const sample = (ts, vs, t) => {
    if (t <= ts[0]) return [...vs[0]];
    if (t >= ts[ts.length - 1]) return [...vs[vs.length - 1]];
    let i = 0; while (i < ts.length - 2 && ts[i + 1] < t) i++;
    const u = (t - ts[i]) / (ts[i + 1] - ts[i] || 1);
    return vs[i].map((v, k) => v + (vs[i + 1][k] - v) * u);
  };
  const tracks = {};
  for (const [bone, tr] of Object.entries(clip.tracks)) {
    const nt = { times: [...times], rotationsDeg: times.map((t) => sample(tr.times, tr.rotationsDeg, t).map((v) => +v.toFixed(4))) };
    if (tr.positions) nt.positions = times.map((t) => sample(tr.times, tr.positions, t).map((v) => +v.toFixed(5)));
    tracks[bone] = nt;
  }
  return { name: clip.name, duration: clip.duration, fps, procedural: true, tracks };
}
export function removeDuplicateKeyframesExport(clip) {
  const out = clone(clip);
  let removed = 0;
  for (const tr of Object.values(out.tracks)) {
    const keep = [];
    for (let i = 0; i < tr.times.length; i++) {
      if (i > 0 && tr.times[i] === tr.times[i - 1] && JSON.stringify(tr.rotationsDeg[i]) === JSON.stringify(tr.rotationsDeg[i - 1])) { removed += 1; continue; }
      keep.push(i);
    }
    tr.times = keep.map((i) => tr.times[i]);
    tr.rotationsDeg = keep.map((i) => tr.rotationsDeg[i]);
    if (tr.positions) tr.positions = keep.map((i) => tr.positions[i]);
  }
  return { clip: out, removedKeys: removed };
}
export function optimizeClipDuration(clip, { trimStart = 0, trimEnd = null } = {}) {
  const end = trimEnd ?? clip.duration;
  const out = clone(clip);
  for (const tr of Object.values(out.tracks)) {
    const idx = tr.times.map((t, i) => [t, i]).filter(([t]) => t >= trimStart && t <= end);
    tr.times = idx.map(([t]) => +(t - trimStart).toFixed(5));
    tr.rotationsDeg = idx.map(([, i]) => tr.rotationsDeg[i]);
    if (tr.positions) tr.positions = idx.map(([, i]) => tr.positions[i]);
  }
  out.duration = +(end - trimStart).toFixed(5);
  return { clip: out, savedSeconds: +(clip.duration - out.duration).toFixed(4) };
}
export function estimateFileSize({ format, clip = null, profile = null, mesh = null, textureBytes = 0 } = {}) {
  // Ước tính bằng byte JSON/text thực tế khi tính được; GLB ước tính theo
  // công thức ghi rõ (không phải đo file thật).
  let bytes = 0; const parts = {};
  if (clip) { parts.animationJson = JSON.stringify(clip).length; bytes += parts.animationJson; }
  if (profile) { parts.skeletonJson = JSON.stringify(profile).length; bytes += parts.skeletonJson; }
  if (mesh?.positions) {
    parts.meshEstimate = mesh.positions.length * 12 + (mesh.indices?.length ?? 0) * 4;
    bytes += parts.meshEstimate;
  }
  parts.textures = textureBytes; bytes += textureBytes;
  if (format === 'glb') { parts.glbOverhead = 20 + 128; bytes += parts.glbOverhead; }
  if (format === 'bvh' && clip && profile) {
    const bvh = buildBvhText(profile, clip);
    return { format, estimatedBytes: bvh.bytes, exact: true, parts: { bvhText: bvh.bytes }, note: 'BVH: byte text thật.' };
  }
  return { format: format ?? 'json', estimatedBytes: bytes, exact: format !== 'glb', parts,
    note: format === 'glb' ? 'GLB: ước tính JSON + mesh + overhead header/chunk — không phải đo file thật.' : 'Ước tính từ byte JSON/text thực tế.' };
}
export function validateExport(payload, { format = 'json' } = {}) {
  const errors = [], warnings = [];
  if (payload == null) errors.push('payload trống');
  if (format === 'glb' && !(payload instanceof ArrayBuffer) && !ArrayBuffer.isView(payload)) errors.push('GLB phải là ArrayBuffer');
  if (format === 'json' && typeof payload === 'string') {
    try { JSON.parse(payload); } catch { errors.push('JSON không parse được'); }
  }
  if (format === 'bvh' && typeof payload === 'string' && !payload.includes('HIERARCHY')) errors.push('BVH thiếu HIERARCHY');
  return { ok: errors.length === 0, errors, warnings, format };
}

// ---------------------------------------------------------------------------
// 6. Game engine integration (2051–2060) — cấu hình pipeline, GLB dùng chung
// ---------------------------------------------------------------------------
export function buildEnginePipeline(engine, opts = {}) {
  if (!GAME_ENGINES.includes(engine)) throw new Error(`buildEnginePipeline: engine ${engine} không hỗ trợ.`);
  const base = { engine, scale: opts.scale ?? 1, upAxis: 'Y', forwardAxis: '+Z',
    clipNaming: opts.clipNaming ?? 'original', format: 'glb',
    note: 'GLB dùng chung cho mọi engine — không có exporter riêng từng engine.' };
  const per = {
    'three.js': { upAxis: 'Y', forwardAxis: '+Z', scale: 1 },
    pixijs: { upAxis: 'Y', forwardAxis: '+Z', scale: 1, note2: 'PixiJS là 2D — GLB 3D không dùng trực tiếp; chỉ dùng sprite/Spine.' },
    unity: { upAxis: 'Y', forwardAxis: '+Z', scale: 1, note2: 'Unity import GLB qua package (UniGLTF) — rig cần Humanoid mapping lại trong Unity.' },
    unreal: { upAxis: 'Z', forwardAxis: '+X', scale: 100, note2: 'Unreal dùng cm + Z-up — scale 100 và đổi trục khi import.' },
    godot: { upAxis: 'Y', forwardAxis: '+Z', scale: 1 },
    'babylon.js': { upAxis: 'Y', forwardAxis: '+Z', scale: 1 },
    playcanvas: { upAxis: 'Y', forwardAxis: '+Z', scale: 1 },
    webgl: { upAxis: 'Y', forwardAxis: '+Z', scale: 1 },
    webgpu: { upAxis: 'Y', forwardAxis: '+Z', scale: 1 },
    'spine-2d': { upAxis: 'Y', forwardAxis: '+Z', scale: 1, note2: 'Spine là 2D — GLB 3D không dùng được; pipeline này chỉ ghi cấu hình 2D (atlas/skeleton JSON) khi caller đưa dữ liệu Spine.' },
  };
  return { ...base, ...(per[engine] ?? {}), ...opts };
}
export function listEnginePipelines() {
  return GAME_ENGINES.map((e) => buildEnginePipeline(e));
}
