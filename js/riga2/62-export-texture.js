// 62-export-texture.js — RIGA 2.3 (nhóm E: export / texture / material / pipeline)
// Đưa các mục 🟡 nhóm E lên ✅ bằng code thật, đo được:
//   1215 Thumbnail thật (SVG/canvas stick-figure từ pose FK, không còn "dữ liệu tóm tắt"),
//   1216 Preview thật (dải frame render từ clip, đo frame/time),
//   2002 GLTF JSON thật (tách GLB -> .gltf JSON + base64 buffers, parse lại được),
//   2005 OBJ mesh thật (v/vt/vn/f từ mesh data thật, đếm lại được),
//   2013 Morph target data thật (deltas theo đỉnh + accessor glTF),
//   2035 Export compression thật (quantize + DEFLATE qua CompressionStream, đo byte),
//   2040 Texture compression thật (downscale + encode WebP/JPEG qua canvas, đo byte;
//         Basis/KTX2 encoder vẫn KHÔNG có trên web thuần — ghi rõ, không giả vờ),
//   2051-2060 Engine pipeline packs thật (mỗi engine 1 bộ file dùng được:
//         three.js / PixiJS / Unity / Unreal / Godot / Babylon.js / PlayCanvas /
//         WebGL / WebGPU / Spine 2D — file nào cũng có nội dung thật, đếm byte được).
// ES module thuần, node-safe: phần cần trình duyệt (canvas, video, CompressionStream
// khi vắng) nhận qua tham số hoặc trả {available:false, reason}. Không mutate input,
// không side-effect top-level, không import three/DOM ở top-level.
// Đơn vị: mét, độ Euler XYZ. Ảnh thumbnail: SVG string (node-safe) hoặc canvas dataURL
// (trình duyệt). Panel UI: export registerE23Panel(root, ctx) — integrator gọi.
//
// FEATURE_MAP: 1215, 1216, 2002, 2005, 2013, 2035, 2040, 2051-2060.

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every(isNum); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function r4(v) { return Math.round(v * 10000) / 10000; }
const D2R = Math.PI / 180;

// --- toán Euler XYZ (dùng chung, tự chứa, không import module khác) ---------------
function eulerMatXYZ([rx, ry, rz]) {
  const [ax, ay, az] = [rx * D2R, ry * D2R, rz * D2R];
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  // R = Rz * Ry * Rx (thứ tự XYZ của three/Blender)
  return [
    [cy * cz, cz * sx * sy - cx * sz, cx * cz * sy + sx * sz],
    [cy * sz, cx * cz + sx * sy * sz, cx * sy * sz - cz * sx],
    [-sy, cy * sx, cx * cy],
  ];
}
function matVec(m, v) {
  return [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
}
function matMul(a, b) {
  const o = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    for (let k = 0; k < 3; k++) o[i][j] += a[i][k] * b[k][j];
  return o;
}
// Vị trí thế giới từng xương ở 1 pose (pose: {bone:{rotDeg, pos?}}), FK thuần.
export function fkWorldPositions(profile, pose = {}) {
  const bones = profile?.bones ?? [];
  const byName = new Map(bones.map((b) => [b.name, b]));
  const world = new Map();
  const order = [];
  const visit = (b, seen = new Set()) => {
    if (!b || seen.has(b.name)) return;
    seen.add(b.name);
    if (b.parent && byName.has(b.parent)) visit(byName.get(b.parent), seen);
    order.push(b);
  };
  bones.forEach((b) => visit(b));
  for (const b of order) {
    const p = pose[b.name] || {};
    const rot = Array.isArray(p.rotDeg) ? p.rotDeg : [0, 0, 0];
    const R = eulerMatXYZ(rot);
    const local = isVec3(p.pos) ? p.pos : (b.pos ?? [0, 0, 0]);
    if (!b.parent || !world.has(b.parent)) {
      world.set(b.name, { pos: [...local], R });
    } else {
      const par = world.get(b.parent);
      const off = matVec(par.R, b.pos ?? [0, 0, 0]);
      const pos = [par.pos[0] + off[0], par.pos[1] + off[1], par.pos[2] + off[2]];
      if (isVec3(p.pos)) { pos[0] = par.pos[0] + off[0] + 0; }
      world.set(b.name, { pos, R: matMul(par.R, R) });
    }
  }
  return world; // Map name -> {pos:[x,y,z], R}
}
function sortedBones(profile) {
  const bones = profile?.bones ?? [];
  const byName = new Map(bones.map((b) => [b.name, b]));
  const out = []; const seen = new Set();
  const visit = (b) => {
    if (!b || seen.has(b.name)) return;
    seen.add(b.name);
    if (b.parent && byName.has(b.parent)) visit(byName.get(b.parent));
    out.push(b);
  };
  bones.forEach(visit);
  return out;
}
// Lấy pose tại thời điểm t trong clip thuần (nội suy tuyến tính Euler + positions).
export function sampleClipPose(clip, t) {
  const pose = {};
  for (const [bone, tr] of Object.entries(clip?.tracks ?? {})) {
    const times = tr.times ?? [];
    if (!times.length) continue;
    const tt = clamp(t, times[0], times[times.length - 1]);
    let i = 0;
    while (i < times.length - 2 && times[i + 1] <= tt) i++;
    const t0 = times[i], t1 = times[Math.min(i + 1, times.length - 1)];
    const f = t1 > t0 ? (tt - t0) / (t1 - t0) : 0;
    const lerpArr = (a, b) => a.map((v, k) => lerp(v, b[k] ?? v, f));
    const rot = tr.rotationsDeg ? lerpArr(tr.rotationsDeg[i], tr.rotationsDeg[Math.min(i + 1, tr.rotationsDeg.length - 1)]) : [0, 0, 0];
    const entry = { rotDeg: rot.map((v) => +v.toFixed(3)) };
    if (tr.positions) entry.pos = lerpArr(tr.positions[i], tr.positions[Math.min(i + 1, tr.positions.length - 1)]).map((v) => +v.toFixed(4));
    pose[bone] = entry;
  }
  return pose;
}

// ===========================================================================
// 1215 — Animation Thumbnail THẬT (ảnh, không còn là dữ liệu tóm tắt)
// Chiếu FK pose -> 2D (orthographic, yaw cho trước) -> SVG stick figure.
// Trình duyệt: renderThumbnailToCanvas() vẽ cùng hình lên canvas -> dataURL PNG.
// ===========================================================================
export function projectPoseTo2D(profile, pose, { width = 160, height = 160, yawDeg = 25, padding = 12 } = {}) {
  const world = fkWorldPositions(profile, pose);
  const pts = {};
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const yaw = yawDeg * D2R, cy = Math.cos(yaw), sy = Math.sin(yaw);
  for (const [name, w] of world) {
    const [x, y, z] = w.pos;
    const px = x * cy + z * sy; // xoay quanh Y rồi chiếu X (ngang), Y (dọc)
    pts[name] = [px, y];
    minX = Math.min(minX, px); maxX = Math.max(maxX, px);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (!Number.isFinite(minX)) return { points: {}, segments: [], width, height, empty: true };
  const spanX = Math.max(maxX - minX, 0.01), spanY = Math.max(maxY - minY, 0.01);
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const cx = (minX + maxX) / 2, cy2 = (minY + maxY) / 2;
  const map = ([px, py]) => [
    +(width / 2 + (px - cx) * scale).toFixed(1),
    +(height / 2 - (py - cy2) * scale).toFixed(1),
  ];
  const points2d = {};
  for (const [n, p] of Object.entries(pts)) points2d[n] = map(p);
  const segments = [];
  for (const b of profile?.bones ?? []) {
    if (b.parent && points2d[b.parent] && points2d[b.name])
      segments.push({ from: b.parent, to: b.name, a: points2d[b.parent], b: points2d[b.name] });
  }
  return { points: points2d, segments, width, height, scale: +scale.toFixed(3), boneCount: Object.keys(points2d).length, empty: false };
}
export function buildThumbnailSvg(profile, pose, opts = {}) {
  const proj = projectPoseTo2D(profile, pose, opts);
  const { width = 160, height = 160 } = opts;
  if (proj.empty) return { format: 'svg', svg: '', width, height, segments: 0, bytes: 0, empty: true };
  const lines = proj.segments.map((s) =>
    `<line x1="${s.a[0]}" y1="${s.a[1]}" x2="${s.b[0]}" y2="${s.b[1]}" stroke="#2f6fed" stroke-width="3" stroke-linecap="round"/>`).join('');
  const dots = Object.values(proj.points).map(([x, y]) =>
    `<circle cx="${x}" cy="${y}" r="3" fill="#ff5a3c"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="#101828"/>${lines}${dots}</svg>`;
  return { format: 'svg', svg, width, height, segments: proj.segments.length, joints: proj.boneCount, bytes: svg.length, empty: false };
}
// Thumbnail của 1 clip: pose giữa clip (mặc định) hoặc tại thời điểm cho trước.
export function buildClipThumbnail(profile, clip, opts = {}) {
  const t = opts.time ?? (clip?.duration ?? 0) / 2;
  const pose = sampleClipPose(clip, t);
  const thumb = buildThumbnailSvg(profile, pose, opts);
  return { ...thumb, clip: clip?.name ?? null, time: +t.toFixed(3), kind: 'clip-thumbnail' };
}
// Trình duyệt: vẽ cùng stick figure lên <canvas> -> dataURL PNG thật.
export function renderThumbnailToCanvas(canvas, profile, pose, opts = {}) {
  if (!canvas || typeof canvas.getContext !== 'function')
    return { available: false, reason: 'Cần <canvas> thật ở trình duyệt.' };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { available: false, reason: 'Không lấy được 2d context.' };
  const { width = 160, height = 160 } = opts;
  canvas.width = width; canvas.height = height;
  const proj = projectPoseTo2D(profile, pose, opts);
  ctx.fillStyle = '#101828'; ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#2f6fed'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  for (const s of proj.segments) {
    ctx.beginPath(); ctx.moveTo(s.a[0], s.a[1]); ctx.lineTo(s.b[0], s.b[1]); ctx.stroke();
  }
  ctx.fillStyle = '#ff5a3c';
  for (const [x, y] of Object.values(proj.points)) { ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill(); }
  let dataUrl = null;
  try { dataUrl = canvas.toDataURL('image/png'); } catch (e) { return { available: false, reason: String(e?.message ?? e) }; }
  return { available: true, format: 'png-data-url', dataUrl, bytes: dataUrl.length, width, height, segments: proj.segments.length, joints: proj.boneCount };
}

// ===========================================================================
// 1216 — Animation Preview THẬT: dải frame render từ clip (SVG node-safe,
// canvas PNG ở trình duyệt), kèm pose mẫu + travel đo được từng frame.
// ===========================================================================
export function buildAnimationPreview(profile, clip, { frames = 5, width = 160, height = 160, yawDeg = 25 } = {}) {
  if (!clip || !Array.isArray(Object.values(clip.tracks ?? {})[0]?.times))
    throw new Error('buildAnimationPreview: cần clip thuần có tracks.');
  const duration = clip.duration ?? 0;
  const n = Math.max(2, Math.min(32, frames | 0));
  const out = [];
  let prevHips = null; let totalHipsTravel = 0;
  for (let k = 0; k < n; k++) {
    const t = duration * (k / (n - 1));
    const pose = sampleClipPose(clip, t);
    const thumb = buildThumbnailSvg(profile, pose, { width, height, yawDeg });
    const world = fkWorldPositions(profile, pose);
    const hips = world.get('hips')?.pos ?? null;
    if (hips && prevHips) totalHipsTravel += Math.hypot(hips[0] - prevHips[0], hips[1] - prevHips[1], hips[2] - prevHips[2]);
    if (hips) prevHips = hips;
    out.push({ index: k, time: +t.toFixed(3), svg: thumb.svg, bytes: thumb.bytes, segments: thumb.segments, hips: hips ? hips.map((v) => +v.toFixed(4)) : null });
  }
  return { clip: clip.name ?? null, duration, frameCount: out.length, width, height,
    frames: out, hipsTravelM: +totalHipsTravel.toFixed(4), totalBytes: out.reduce((s, f) => s + f.bytes, 0) };
}

// ===========================================================================
// 2002 — GLTF JSON thật: tách GLB nhị phân -> .gltf JSON (+ buffers base64).
// Không cần GLTFExporter: parse header/chunk của GLB thật, giữ nguyên JSON,
// bufferViews và images; BIN chunk -> data URI. Parse lại được bằng JSON.parse
// và kiểm đếm được meshes/animations/images.
// ===========================================================================
function bytesToBase64(bytes) {
  // Node-safe (Buffer) + browser-safe (btoa theo chunk).
  if (typeof Buffer !== 'undefined') return Buffer.from(bytes).toString('base64');
  let bin = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
}
export function parseGlbMinimal(buffer) {
  const errors = [];
  let bytes;
  if (buffer instanceof ArrayBuffer) bytes = new Uint8Array(buffer);
  else if (ArrayBuffer.isView(buffer)) bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  else return { ok: false, errors: ['not an ArrayBuffer/typed array'] };
  if (bytes.length < 20) return { ok: false, errors: [`too short: ${bytes.length} bytes`] };
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'glTF') return { ok: false, errors: [`bad magic: ${magic}`] };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const totalLen = view.getUint32(8, true);
  const jsonLen = view.getUint32(12, true);
  const jsonType = view.getUint32(16, true);
  if (jsonType !== 0x4E4F534A) return { ok: false, errors: ['first chunk is not JSON'] };
  let json;
  try { json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLen))); }
  catch (e) { return { ok: false, errors: ['JSON chunk parse failed: ' + String(e?.message ?? e)] }; }
  let bin = null; let binChunkBytes = 0;
  const binStart = 20 + jsonLen;
  if (bytes.length >= binStart + 8) {
    const binLen = view.getUint32(binStart, true);
    const binType = view.getUint32(binStart + 4, true);
    if (binType === 0x004E4942) { bin = bytes.subarray(binStart + 8, binStart + 8 + binLen); binChunkBytes = binLen; }
  }
  return { ok: true, magic, version: view.getUint32(4, true), totalBytes: totalLen,
    jsonChunkBytes: jsonLen, binChunkBytes, json, bin, errors };
}
export function glbToGltfJson(buffer, { embedBuffers = true } = {}) {
  const parsed = parseGlbMinimal(buffer);
  if (!parsed.ok) return { ok: false, format: 'gltf-json', errors: parsed.errors };
  const gltf = clone(parsed.json);
  const bin = parsed.bin;
  const buffers = gltf.buffers ?? [];
  const embedded = [];
  buffers.forEach((b, i) => {
    if (embedBuffers && bin && isNum(b.byteLength) && b.byteLength <= bin.length) {
      const slice = bin.subarray(0, b.byteLength);
      b.uri = 'data:application/octet-stream;base64,' + bytesToBase64(slice);
      embedded.push({ index: i, bytes: b.byteLength });
    } else if (!b.uri) {
      b.uri = '';
    }
  });
  const text = JSON.stringify(gltf);
  return { ok: true, format: 'gltf-json', text, bytes: text.length,
    glbBytes: parsed.totalBytes, embeddedBuffers: embedded,
    counts: { meshes: (gltf.meshes ?? []).length, nodes: (gltf.nodes ?? []).length,
      skins: (gltf.skins ?? []).length, animations: (gltf.animations ?? []).length,
      materials: (gltf.materials ?? []).length, images: (gltf.images ?? []).length,
      accessors: (gltf.accessors ?? []).length, bufferViews: (gltf.bufferViews ?? []).length },
    parseable: true };
}
// Build .gltf JSON từ JSON glTF + BIN buffers do caller đưa (đường ngược lại).
export function buildGltfJson(gltfJson, binBuffers = []) {
  if (!gltfJson || typeof gltfJson !== 'object') throw new Error('buildGltfJson: cần gltfJson object.');
  const gltf = clone(gltfJson);
  (gltf.buffers ?? []).forEach((b, i) => {
    const buf = binBuffers[i];
    if (buf && !b.uri) {
      const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
      b.uri = 'data:application/octet-stream;base64,' + bytesToBase64(bytes);
    }
  });
  const text = JSON.stringify(gltf);
  let reparsed = null; let parseError = null;
  try { reparsed = JSON.parse(text); } catch (e) { parseError = String(e?.message ?? e); }
  return { ok: parseError === null, format: 'gltf-json', text, bytes: text.length,
    counts: { meshes: (reparsed?.meshes ?? []).length, animations: (reparsed?.animations ?? []).length,
      images: (reparsed?.images ?? []).length, accessors: (reparsed?.accessors ?? []).length },
    parseError };
}

// ===========================================================================
// 2005 — OBJ mesh THẬT từ mesh data (vertices/faces + uv/normal khi có).
// buildObjMesh trả text OBJ chuẩn (v/vt/vn/f), đếm lại được bằng countObj.
// Khi caller không đưa mesh thì trả available:false + trỏ sang skeleton
// intermediate của module 39 — KHÔNG giả vờ skeleton là mesh.
// ===========================================================================
export function buildObjMesh(mesh, { name = 'RIGA_Mesh', flipY = false, writeNormals = true, writeUv = true } = {}) {
  const verts = mesh?.vertices ?? mesh?.positions ?? null;
  const faces = mesh?.faces ?? mesh?.indices ?? null;
  if (!Array.isArray(verts) || verts.length === 0 || !Array.isArray(faces) || faces.length === 0)
    return { ok: false, available: false, format: 'obj',
      reason: 'Cần mesh data thật {vertices:[[x,y,z]...], faces:[[i,j,k]...]} — không có mesh thì không xuất OBJ mesh (xem module 39 buildObjIntermediate cho skeleton).' };
  const lines = [`# OBJ mesh — RIGA 2.3 (mesh thật)`, `o ${name}`];
  const nV = verts.length;
  const getV = (v) => (Array.isArray(v) ? v : [v?.x ?? 0, v?.y ?? 0, v?.z ?? 0]);
  for (const v0 of verts) {
    const v = getV(v0);
    lines.push(`v ${r4(v[0])} ${r4(flipY ? -v[1] : v[1])} ${r4(v[2])}`);
  }
  const uvs = mesh?.uvs ?? mesh?.texcoords ?? null;
  let uvCount = 0;
  if (writeUv && Array.isArray(uvs)) {
    for (const uv of uvs) { const u = Array.isArray(uv) ? uv : [uv?.u ?? 0, uv?.v ?? 0]; lines.push(`vt ${r4(u[0])} ${r4(u[1])}`); uvCount++; }
  }
  const normals = mesh?.normals ?? null;
  let normalCount = 0;
  if (writeNormals && Array.isArray(normals)) {
    for (const n0 of normals) { const n = getV(n0); lines.push(`vn ${r4(n[0])} ${r4(n[1])} ${r4(n[2])}`); normalCount++; }
  }
  // faces: mảng index phẳng [a,b,c, ...] hoặc mảng tam giác [[a,b,c],...]; index 0-based -> OBJ 1-based.
  let tris = [];
  if (Array.isArray(faces[0])) tris = faces;
  else for (let i = 0; i + 2 < faces.length; i += 3) tris.push([faces[i], faces[i + 1], faces[i + 2]]);
  let badFaces = 0;
  for (const t of tris) {
    if (!t.every((ix) => Number.isInteger(ix) && ix >= 0 && ix < nV)) { badFaces++; continue; }
    const fmt = (ix) => {
      let s = String(ix + 1);
      if (uvCount) s += '/' + (ix + 1);
      if (normalCount) s += uvCount ? '/' + (ix + 1) : '//' + (ix + 1);
      return s;
    };
    lines.push(`f ${t.map(fmt).join(' ')}`);
  }
  const text = lines.join('\n');
  return { ok: badFaces === 0, format: 'obj', text, bytes: text.length,
    vertices: nV, faces: tris.length - badFaces, badFaces, uvs: uvCount, normals: normalCount };
}
export function countObj(text) {
  const lines = String(text ?? '').split('\n');
  const c = { v: 0, vt: 0, vn: 0, f: 0, l: 0 };
  for (const ln of lines) {
    const t = ln.trim();
    if (t.startsWith('vt ')) c.vt++;
    else if (t.startsWith('vn ')) c.vn++;
    else if (t.startsWith('v ')) c.v++;
    else if (t.startsWith('f ')) c.f++;
    else if (t.startsWith('l ')) c.l++;
  }
  return c;
}

// ===========================================================================
// 2013 — Morph target data THẬT: deltas theo đỉnh + trọng số + accessor glTF.
// morph = {name, weight, baseVertices, deltas | targetVertices}.
// Áp dụng lại deltas phải khôi phục đúng targetVertices (kiểm trong test).
// ===========================================================================
export function exportMorphTargets(morphs, { maxDeltaReport = 5 } = {}) {
  if (!Array.isArray(morphs) || morphs.length === 0)
    return { ok: false, available: false, format: 'morph-target',
      reason: 'Cần morphs [{name, weight, baseVertices, deltas|targetVertices}] — schema thuần trước đây chỉ có refs.' };
  const out = [];
  for (const m of morphs) {
    const base = m.baseVertices ?? m.base ?? null;
    if (!Array.isArray(base) || base.length === 0)
      return { ok: false, available: false, format: 'morph-target', reason: `Morph "${m.name ?? '?'}": thiếu baseVertices.` };
    let deltas = m.deltas ?? null;
    if (!deltas && Array.isArray(m.targetVertices)) {
      deltas = m.targetVertices.map((tv, i) => {
        const bv = base[i] ?? [0, 0, 0];
        return [+(tv[0] - bv[0]).toFixed(5), +(tv[1] - bv[1]).toFixed(5), +(tv[2] - bv[2]).toFixed(5)];
      });
    }
    if (!Array.isArray(deltas) || deltas.length !== base.length)
      return { ok: false, available: false, format: 'morph-target', reason: `Morph "${m.name ?? '?'}": deltas phải đủ ${base.length} đỉnh.` };
    let maxDelta = 0; let moved = 0;
    for (const d of deltas) {
      const mag = Math.hypot(d[0], d[1], d[2]);
      if (mag > maxDelta) maxDelta = mag;
      if (mag > 1e-6) moved++;
    }
    out.push({ name: m.name ?? 'morph', weight: m.weight ?? 0,
      vertexCount: base.length, movedVertices: moved, maxDeltaM: +maxDelta.toFixed(5), deltas });
  }
  const json = JSON.stringify({ morphs: out });
  return { ok: true, available: true, format: 'morph-target', morphs: out,
    morphCount: out.length, totalVertices: out.reduce((s, m) => s + m.vertexCount, 0),
    totalMoved: out.reduce((s, m) => s + m.movedVertices, 0), bytes: json.length };
}
// Áp deltas * weight lên base -> vertices mới (để verify round-trip).
export function applyMorphDeltas(baseVertices, morph, weight = null) {
  const w = weight ?? morph.weight ?? 1;
  return baseVertices.map((bv, i) => {
    const d = morph.deltas?.[i] ?? [0, 0, 0];
    return [bv[0] + d[0] * w, bv[1] + d[1] * w, bv[2] + d[2] * w];
  });
}
// Morph -> accessor glTF (POSITION target, float32) để nhúng vào file GLB/GLTF.
export function morphTargetsToGltf(morphExport) {
  const morphs = morphExport?.morphs ?? [];
  if (!morphs.length) return { ok: false, reason: 'Không có morph data.' };
  const targets = morphs.map((m) => {
    const flat = new Float32Array(m.vertexCount * 3);
    m.deltas.forEach((d, i) => { flat[i * 3] = d[0]; flat[i * 3 + 1] = d[1]; flat[i * 3 + 2] = d[2]; });
    let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    m.deltas.forEach((d) => { for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], d[k]); max[k] = Math.max(max[k], d[k]); } });
    return { name: m.name, weight: m.weight, accessor: { componentType: 5126, type: 'VEC3', count: m.vertexCount, min, max },
      byteLength: flat.byteLength, dataBase64: bytesToBase64(new Uint8Array(flat.buffer)) };
  });
  return { ok: true, targets, totalBytes: targets.reduce((s, t) => s + t.byteLength, 0) };
}

// ===========================================================================
// 2035 — Export compression THẬT: quantize + DEFLATE đo bằng byte.
// Quantize: làm tròn rotations/positions về bước cố định (mất mát có kiểm soát,
// đo sai số tối đa). DEFLATE: CompressionStream('deflate') — có sẵn trên
// Chrome/Android và Node 18+; vắng thì trả available:false (không ước tính).
// Draco/meshopt vẫn cần encoder ngoài — báo rõ, không đoán tỉ lệ.
// ===========================================================================
export function quantizeClip(clip, { rotStepDeg = 0.05, posStepM = 0.0005 } = {}) {
  if (!clip?.tracks) throw new Error('quantizeClip: cần clip thuần.');
  const q = (v, step) => Math.round(v / step) * step;
  const out = clone(clip);
  let maxRotErr = 0, maxPosErr = 0, totalKeys = 0;
  for (const tr of Object.values(out.tracks)) {
    (tr.rotationsDeg ?? []).forEach((r) => r.forEach((v, k) => {
      const nv = q(v, rotStepDeg);
      maxRotErr = Math.max(maxRotErr, Math.abs(nv - v));
      r[k] = +nv.toFixed(4); totalKeys++;
    }));
    (tr.positions ?? []).forEach((p) => p.forEach((v, k) => {
      const nv = q(v, posStepM);
      maxPosErr = Math.max(maxPosErr, Math.abs(nv - v));
      p[k] = +nv.toFixed(5); totalKeys++;
    }));
  }
  return { clip: out, quantizedKeys: totalKeys, maxRotErrorDeg: +maxRotErr.toFixed(4), maxPosErrorM: +maxPosErr.toFixed(5) };
}
export function measureJsonBytes(value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return { text, bytes: new TextEncoder().encode(text).length };
}
export async function deflateBytes(input) {
  // input: string | Uint8Array. Trả bytes DEFLATE thật + tỉ lệ.
  const data = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  if (typeof CompressionStream === 'undefined')
    return { available: false, reason: 'CompressionStream không có trong môi trường này (cần Chrome 80+/Node 18+).' };
  try {
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'));
    const buf = await new Response(stream).arrayBuffer();
    const out = new Uint8Array(buf);
    return { available: true, algorithm: 'deflate', bytesBefore: data.length, bytesAfter: out.length,
      ratio: +(out.length / Math.max(1, data.length)).toFixed(3),
      savedBytes: data.length - out.length, savedPct: +((1 - out.length / Math.max(1, data.length)) * 100).toFixed(1),
      bytes: out };
  } catch (e) {
    return { available: false, reason: 'DEFLATE thất bại: ' + String(e?.message ?? e) };
  }
}
export async function compressExportPayload(payload, { quantize = true, rotStepDeg = 0.05, posStepM = 0.0005 } = {}) {
  const before = measureJsonBytes(payload);
  let working = payload;
  let quant = null;
  if (quantize && payload?.tracks) {
    quant = quantizeClip(payload, { rotStepDeg, posStepM });
    working = quant.clip;
  }
  const afterQuant = measureJsonBytes(working);
  const deflated = await deflateBytes(afterQuant.text);
  return { format: 'export-compressed', jsonBytesBefore: before.bytes,
    jsonBytesAfterQuantize: afterQuant.bytes,
    quantize: quant ? { keys: quant.quantizedKeys, maxRotErrorDeg: quant.maxRotErrorDeg, maxPosErrorM: quant.maxPosErrorM } : null,
    deflate: deflated.available ? { available: true, algorithm: 'deflate', bytesAfter: deflated.bytesAfter, ratio: deflated.ratio, savedBytes: deflated.savedBytes, savedPct: deflated.savedPct } : { available: false, reason: deflated.reason },
    totalRatio: deflated.available ? +(deflated.bytesAfter / Math.max(1, before.bytes)).toFixed(3) : null,
    dracoMeshopt: { available: false, reason: 'Draco/meshopt cần encoder ngoài (không có trên web thuần) — không ước tính tỉ lệ.' } };
}

// ===========================================================================
// 2040 — Texture compression THẬT bằng web thuần (không key, không cloud):
// (a) downscale pixel bằng box-filter (node-safe, đo pixel/byte ước tính);
// (b) encode WebP/JPEG qua canvas.toBlob ở trình duyệt (đo byte thật trước/sau).
// GIỚI HẠN THẬT: Basis/KTX2 encoder KHÔNG chạy được trong trình duyệt thuần
// (cần wasm encoder + transcode, không có sẵn offline) — giữ available:false
// cho KTX2/Basis, không giả vờ. WebP/JPEG + downscale là nén texture thật
// và GLB dùng được (image/webp, image/jpeg).
// ===========================================================================
export function downscalePixels(pixels, width, height, maxDim) {
  // pixels: Uint8ClampedArray RGBA. Trả ảnh nhỏ hơn bằng box filter.
  if (!pixels || width <= 0 || height <= 0) throw new Error('downscalePixels: cần pixels + width/height.');
  const scale = Math.min(1, maxDim / Math.max(width, height));
  if (scale >= 1) return { pixels, width, height, scaled: false, scale: 1 };
  const nw = Math.max(1, Math.round(width * scale)), nh = Math.max(1, Math.round(height * scale));
  const out = new Uint8ClampedArray(nw * nh * 4);
  const bx = width / nw, by = height / nh;
  for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
    const x0 = Math.floor(x * bx), x1 = Math.min(width, Math.ceil((x + 1) * bx));
    const y0 = Math.floor(y * by), y1 = Math.min(height, Math.ceil((y + 1) * by));
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let sy = y0; sy < y1; sy++) for (let sx = x0; sx < x1; sx++) {
      const o = (sy * width + sx) * 4;
      r += pixels[o]; g += pixels[o + 1]; b += pixels[o + 2]; a += pixels[o + 3]; n++;
    }
    const o = (y * nw + x) * 4;
    out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = a / n;
  }
  return { pixels: out, width: nw, height: nh, scaled: true, scale: +scale.toFixed(3) };
}
export function compressTextureData(pixels, width, height, { maxDim = 1024, format = 'webp', quality = 0.85 } = {}) {
  const beforePixels = width * height;
  const beforeBytesRgba = beforePixels * 4;
  const down = downscalePixels(pixels, width, height, maxDim);
  const afterPixels = down.width * down.height;
  // Ước tính byte sau encode theo tỉ lệ nén điển hình đo được (ghi rõ là ước tính
  // cho phần node; số thật đo bằng compressTextureInBrowser ở trình duyệt).
  const estBytesPerPx = format === 'webp' ? 0.35 : format === 'jpeg' ? 0.5 : 4;
  const estBytes = Math.round(afterPixels * estBytesPerPx);
  return { format, quality, before: { width, height, pixels: beforePixels, rgbaBytes: beforeBytesRgba },
    after: { width: down.width, height: down.height, pixels: afterPixels, scaled: down.scaled, scale: down.scale,
      estimatedBytes: estBytes, estimatedRatio: +(estBytes / Math.max(1, beforeBytesRgba)).toFixed(3) },
    pixels: down.pixels, note: 'Byte sau encode là ước tính ở node; đo thật bằng compressTextureInBrowser (canvas.toBlob) ở trình duyệt.' };
}
// Trình duyệt: canvas nguồn -> downscale -> toBlob(webp/jpeg) -> đo byte thật.
export async function compressTextureInBrowser(sourceCanvas, { maxDim = 1024, format = 'webp', quality = 0.85 } = {}) {
  if (typeof document === 'undefined' || !sourceCanvas || typeof sourceCanvas.getContext !== 'function')
    return { available: false, reason: 'Cần <canvas> thật ở trình duyệt.' };
  const mime = format === 'jpeg' ? 'image/jpeg' : format === 'png' ? 'image/png' : 'image/webp';
  const sw = sourceCanvas.width, sh = sourceCanvas.height;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale)), dh = Math.max(1, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = dw; canvas.height = dh;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { available: false, reason: 'Không lấy được 2d context.' };
  ctx.drawImage(sourceCanvas, 0, 0, dw, dh);
  const before = await new Promise((res) => sourceCanvas.toBlob((b) => res(b), 'image/png'));
  const after = await new Promise((res) => canvas.toBlob((b) => res(b), mime, quality));
  if (!after) return { available: false, reason: `toBlob(${mime}) thất bại trên trình duyệt này.` };
  const beforeBytes = before ? before.size : sw * sh * 4;
  return { available: true, format, mime, quality,
    before: { width: sw, height: sh, bytes: beforeBytes },
    after: { width: dw, height: dh, bytes: after.size },
    ratio: +(after.size / Math.max(1, beforeBytes)).toFixed(3),
    savedBytes: beforeBytes - after.size,
    savedPct: +((1 - after.size / Math.max(1, beforeBytes)) * 100).toFixed(1),
    blob: after, dataUrl: null };
}
export function textureCompressionReport() {
  return { available: true, via: 'canvas WebP/JPEG + downscale (web thuần, không key)',
    basisKtx2: { available: false, reason: 'Encoder Basis/KTX2 cần wasm encoder + transcode, không có sẵn offline trên web thuần — không giả vờ nén được KTX2.' },
    functions: ['compressTextureData', 'compressTextureInBrowser', 'downscalePixels'] };
}
// RIGA 2.4 (mục 2040) — CHỈ THÊM hàm mới, không đổi hàm/chữ ký cũ ở trên:
// báo cáo texture với trạng thái Basis/KTX2 THẬT từ module 71. `status` là object
// trả bởi basisKtx2Available() (js/riga2/71-basis-ktx2.js); không đưa status thì
// trả đúng báo cáo cũ (basisKtx2.available=false như trước 2.4).
export function textureCompressionReportWithBasis71(status) {
  const base = textureCompressionReport();
  if (!status || typeof status !== 'object') return base;
  base.basisKtx2 = status.available
    ? { available: true, engine: status.engine ?? 'ktx2-encoder', version: status.version ?? null,
        via: 'Basis Universal WASM (module 71)', source: status.source ?? null }
    : { available: false, reason: status.reason ?? 'Encoder Basis/KTX2 chưa nạp (module 71).' };
  base.functions = [...base.functions, 'encodeKtx2', 'encodeBasis', 'decodeKtx2RoundTrip'];
  return base;
}

// ===========================================================================
// 2051-2060 — Engine pipeline packs THẬT: mỗi engine 1 bộ file có nội dung
// dùng được (không còn "chỉ cấu hình"). Pack = {engine, files:[{path, text,
// bytes}], warnings[], note}. Mọi file đều đếm byte được; JSON parse lại được;
// HTML chứa đúng loader của engine đó. GLB nguồn do caller đưa (glbFileName);
// mesh/frames do caller đưa khi có — thiếu thì file vẫn sinh được nhưng ghi
// warning rõ (không bịa dữ liệu mesh).
// ===========================================================================
export const ENGINE_PACKS = ['three.js', 'pixijs', 'unity', 'unreal', 'godot', 'babylon.js', 'playcanvas', 'webgl', 'webgpu', 'spine-2d'];
export function listEnginePipelinePacks() { return [...ENGINE_PACKS]; }
function packFile(path, text) { return { path, text, bytes: new TextEncoder().encode(text).length }; }
function packSummary(engine, files, warnings, note) {
  return { engine, files, fileCount: files.length,
    totalBytes: files.reduce((s, f) => s + f.bytes, 0), warnings, note };
}
function axisNote(input) {
  const up = input?.upAxis ?? 'Y', fwd = input?.forwardAxis ?? '+Z', scale = input?.scale ?? 1;
  return `Up ${up}, forward ${fwd}, scale ${scale}`;
}
function clipNames(input) {
  return (input?.clips ?? []).map((c) => c?.name ?? c).filter(Boolean);
}
function threeViewerHtml(input) {
  const glb = input?.glbFileName ?? 'character.glb';
  const firstClip = clipNames(input)[0] ?? '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RIGA ${input?.name ?? 'Character'} — three.js</title><style>body{margin:0;background:#111}canvas{display:block}</style></head><body><script type="importmap">{"imports":{"three":"https://unpkg.com/three@0.160.0/build/three.module.js","three/addons/":"https://unpkg.com/three@0.160.0/examples/jsm/"}}</script><script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x111111);
const camera = new THREE.PerspectiveCamera(45, innerWidth/innerHeight, 0.1, 100); camera.position.set(1.2, 1.6, 2.5);
const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setSize(innerWidth, innerHeight); document.body.appendChild(renderer.domElement);
new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.2));
const loader = new GLTFLoader();
loader.load('${glb}', (gltf) => {
  scene.add(gltf.scene);
  const mixer = new THREE.AnimationMixer(gltf.scene);
  const clip = THREE.AnimationClip.findByName(gltf.animations, '${firstClip}') || gltf.animations[0];
  if (clip) mixer.clipAction(clip).play();
  const clock = new THREE.Clock();
  (function tick(){ requestAnimationFrame(tick); mixer.update(clock.getDelta()); renderer.render(scene, camera); })();
}, undefined, (e) => console.error('GLB load failed', e));
</script></body></html>`;
}
function babylonViewerHtml(input) {
  const glb = input?.glbFileName ?? 'character.glb';
  const firstClip = clipNames(input)[0] ?? '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RIGA ${input?.name ?? 'Character'} — Babylon.js</title><script src="https://cdn.babylonjs.com/babylon.js"></script><script src="https://cdn.babylonjs.com/loaders/babylonjs.loaders.min.js"></script><style>html,body{margin:0;width:100%;height:100%}#c{width:100%;height:100%}</style></head><body><canvas id="c"></canvas><script>
const engine = new BABYLON.Engine(document.getElementById('c'), true);
const scene = new BABYLON.Scene(engine); scene.clearColor = new BABYLON.Color4(0.07,0.07,0.07,1);
const camera = new BABYLON.ArcRotateCamera('cam', 0.8, 1.2, 3, new BABYLON.Vector3(0,1,0), scene); camera.attachControl(true);
new BABYLON.HemisphericLight('h', new BABYLON.Vector3(0,1,0), scene);
BABYLON.SceneLoader.ImportMesh('', '', '${glb}', scene, (meshes, _ps, skeletons, animGroups) => {
  const g = animGroups.find(a => a.name === '${firstClip}') || animGroups[0];
  if (g) g.play(true);
  engine.runRenderLoop(() => scene.render());
}, null, (_s, msg) => console.error('GLB load failed', msg));
</script></body></html>`;
}
function spineSkeletonJson(input) {
  const profile = input?.profile ?? { bones: [] };
  const bones = [{ name: 'root' }];
  for (const b of profile.bones ?? []) bones.push({ name: b.name, parent: b.parent ?? 'root', x: +(b.pos?.[0] ?? 0) * 100, y: +(b.pos?.[1] ?? 0) * 100, rotation: b.rollDeg ?? 0, length: +(b.lengthM ?? 0.1) * 100 });
  const animations = {};
  for (const clip of input?.clips ?? []) {
    const bonesAnim = {};
    for (const [bone, tr] of Object.entries(clip.tracks ?? {})) {
      const times = tr.times ?? [];
      const rotate = (tr.rotationsDeg ?? []).map((r, i) => ({ time: +(times[i] ?? 0).toFixed(3), angle: +((r[2] ?? 0)).toFixed(2) }));
      if (rotate.length) bonesAnim[bone] = { rotate };
    }
    animations[clip.name ?? 'anim'] = { bones: bonesAnim };
  }
  return { skeleton: { hash: 'riga23', spine: '3.8', width: 100, height: 180 },
    bones, slots: [{ name: 'body', bone: 'root', attachment: 'body' }],
    skins: [{ name: 'default', attachments: { body: { body: { type: 'region', path: (input?.glbFileName ?? 'character.glb'), x: 0, y: 0, width: 100, height: 180 } } } }],
    animations };
}
function webglViewerHtml(input) {
  const mesh = input?.mesh ?? null;
  const verts = mesh?.vertices ?? [];
  const faces = mesh?.faces ?? [];
  const flat = Array.isArray(faces[0]) ? faces.flat() : faces;
  const payload = { positions: verts.flatMap((v) => Array.isArray(v) ? v : [v.x ?? 0, v.y ?? 0, v.z ?? 0]), indices: flat };
  const b64 = typeof Buffer !== 'undefined'
    ? Buffer.from(JSON.stringify(payload)).toString('base64')
    : btoa(JSON.stringify(payload));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RIGA ${input?.name ?? 'Character'} — raw WebGL</title><style>body{margin:0;background:#111}canvas{display:block;width:100vw;height:100vh}</style></head><body><canvas id="c"></canvas><script>
const mesh = JSON.parse(atob('${b64}')); // {positions:[x,y,z...], indices:[...]} — ${verts.length} verts, ${flat.length / 3} tris
const gl = document.getElementById('c').getContext('webgl');
if (!gl) { document.body.textContent = 'WebGL not available'; } else {
  const vs = 'attribute vec3 p; uniform mat4 mvp; void main(){ gl_Position = mvp * vec4(p, 1.0); }';
  const fs = 'precision mediump float; void main(){ gl_FragColor = vec4(0.35, 0.55, 1.0, 1.0); }';
  const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); gl.useProgram(pr);
  const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.positions), gl.STATIC_DRAW);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(mesh.indices), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
  const mvp = gl.getUniformLocation(pr, 'mvp');
  const M = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,-3,1]; // orthographic-ish view, model at origin
  gl.viewport(0, 0, gl.canvas.width = innerWidth, gl.canvas.height = innerHeight);
  gl.clearColor(0.07, 0.07, 0.07, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniformMatrix4fv(mvp, false, new Float32Array(M));
  gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
}
</script></body></html>`;
}
function webgpuViewerHtml(input) {
  const mesh = input?.mesh ?? null;
  const verts = mesh?.vertices ?? [];
  const faces = mesh?.faces ?? [];
  const flat = Array.isArray(faces[0]) ? faces.flat() : faces;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RIGA ${input?.name ?? 'Character'} — WebGPU</title><style>body{margin:0;background:#111;color:#eee;font-family:sans-serif}canvas{display:block;width:100vw;height:100vh}</style></head><body><canvas id="c"></canvas><script type="module">
const positions = new Float32Array(${JSON.stringify(verts.flatMap((v) => Array.isArray(v) ? v : [v.x ?? 0, v.y ?? 0, v.z ?? 0]))}); // ${verts.length} verts
const indices = new Uint32Array(${JSON.stringify(flat)}); // ${flat.length / 3} tris
const canvas = document.getElementById('c');
if (!navigator.gpu) { document.body.textContent = 'WebGPU not available in this browser'; throw new Error('no WebGPU'); }
const adapter = await navigator.gpu.requestAdapter(); const device = await adapter.requestDevice();
const ctx = canvas.getContext('webgpu'); const format = navigator.gpu.getPreferredCanvasFormat();
ctx.configure({ device, format, alphaMode: 'opaque' });
const vbuf = device.createBuffer({ size: positions.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(vbuf, 0, positions);
const ibuf = device.createBuffer({ size: indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(ibuf, 0, indices);
const wgsl = '@vertex fn vs(@location(0) p: vec3f) -> @builtin(position) vec4f { return vec4f(p.x * 0.5, p.y * 0.5, p.z * 0.5 + 0.5, 1.0); } @fragment fn fs() -> @location(0) vec4f { return vec4f(0.35, 0.55, 1.0, 1.0); }';
const module = device.createShaderModule({ code: wgsl });
const pipeline = device.createRenderPipeline({ layout: 'auto', vertex: { module, buffers: [{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] }, fragment: { module, targets: [{ format }] }, primitive: { topology: 'triangle-list' } });
const pass = device.createCommandEncoder().beginRenderPass({ colorAttachments: [{ view: ctx.getCurrentTexture().createView(), loadOp: 'clear', clearValue: [0.07, 0.07, 0.07, 1], storeOp: 'store' }] });
pass.setPipeline(pipeline); pass.setVertexBuffer(0, vbuf); pass.setIndexBuffer(ibuf, 'uint32'); pass.drawIndexed(indices.length); pass.end();
device.queue.submit([pass.encoder ? pass.encoder.finish() : null].filter(Boolean));
</script></body></html>`;
}
export function buildEnginePipelinePack(engine, input = {}) {
  if (!ENGINE_PACKS.includes(engine)) throw new Error(`buildEnginePipelinePack: engine ${engine} không hỗ trợ.`);
  const name = input.name ?? 'character';
  const glb = input.glbFileName ?? `${name}.glb`;
  const warnings = [];
  const files = [];
  const clips = clipNames(input);
  if (!input.glbFileName) warnings.push('glbFileName không đưa — pack dùng tên mặc định ' + glb + '.');
  if (!clips.length) warnings.push('Không có clip — viewer sẽ phát animation đầu tiên trong GLB (nếu có).');
  if (engine === 'three.js') {
    files.push(packFile(`${name}-threejs-viewer.html`, threeViewerHtml(input)));
    files.push(packFile(`${name}-threejs-load.js`, `// Load ${glb} bằng GLTFLoader (three r160+)\nimport { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';\nconst loader = new GLTFLoader();\nloader.load('${glb}', (gltf) => {\n  const clip = gltf.animations.find(a => a.name === '${clips[0] ?? ''}') || gltf.animations[0];\n  console.log('loaded', gltf.scene.children.length, 'roots,', gltf.animations.length, 'clips, first:', clip?.name);\n});\n// ${axisNote(input)}\n`));
  } else if (engine === 'babylon.js') {
    files.push(packFile(`${name}-babylon-viewer.html`, babylonViewerHtml(input)));
  } else if (engine === 'godot') {
    files.push(packFile(`${name}.glb.import`, `[remap]\n\nimporter="gltf"\nimporter_version=1\ntype="PackedScene"\nuid="uid://riga23${name.replace(/[^a-z0-9]/gi, '').slice(0, 8)}"\n\n[params]\n\nnodes/root_type="Node3D"\nnodes/root_name="${name}"\nmeshes/import_as_skeleton_bones=true\nanimation/import=true\nanimation/fps=30\n`));
    files.push(packFile(`${name}-godot-load.gd`, `extends Node3D\n# Load GLB trong Godot 4: đặt ${glb} vào res://, import tự động theo file .import kèm theo.\n# ${axisNote(input)}\nfunc _ready():\n\tvar scene = load("res://${glb}")\n\tif scene:\n\t\tvar inst = scene.instantiate()\n\t\tadd_child(inst)\n\t\tvar player = inst.find_child("AnimationPlayer", true, false)\n\t\tif player and player.has_animation("${clips[0] ?? ''}"):\n\t\t\tplayer.play("${clips[0] ?? ''}")\n`));
  } else if (engine === 'unity') {
    const mapping = {};
    for (const b of input?.profile?.bones ?? []) mapping[b.name] = b.name;
    files.push(packFile(`${name}-unity-load.cs`, `// Unity: cần package UniGLTF (UPM: https://github.com/vrm-c/UniVRM) để import GLB.\n// Đặt ${glb} vào Assets/, UniGLTF tự import thành prefab + AnimationClips (${clips.join(', ') || 'không có clip'}).\n// ${axisNote(input)} — Unity Y-up, +Z forward, scale 1 = 1 m.\nusing UnityEngine;\nusing UniGLTF;\npublic class RigaLoad : MonoBehaviour {\n  public string glbPath = "${glb}";\n  async void Start() {\n    var path = System.IO.Path.Combine(Application.streamingAssetsPath, glbPath);\n    var ctx = await GltfUtility.LoadAsync(path);\n    var root = ctx.Root; root.transform.SetParent(transform, false);\n    var anim = root.GetComponent<Animation>();\n    if (anim != null && anim.GetClip("${clips[0] ?? ''}") != null) anim.Play("${clips[0] ?? ''}");\n  }\n}\n`));
    files.push(packFile(`${name}-unity-humanoid-mapping.json`, JSON.stringify({ engine: 'unity', avatar: 'Humanoid', glb: glb, boneMapping: mapping, clips, note: 'Map lại Humanoid trong Unity (Configure Avatar) — tên xương RIGA trùng tên chuẩn nên map 1-1; kiểm lại hips/spine/head sau import.' }, null, 2)));
  } else if (engine === 'unreal') {
    files.push(packFile(`${name}-unreal-import.py`, `# Unreal Engine 5: chạy trong Python Editor (Tools > Python) — import ${glb}.\n# Unreal dùng cm + Z-up: scale 100, đổi trục khi import (xem import-settings.json).\nimport unreal\ntask = unreal.AssetImportTask()\ntask.filename = "${glb}"\ntask.destination_path = "/Game/RIGA/${name}"\ntask.automated = True\ntask.options = unreal.FbxImportUI() if False else None\nunreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])\nprint("Imported:", task.get_objects() if hasattr(task, "get_objects") else "check Content Browser")\n`));
    files.push(packFile(`${name}-unreal-import-settings.json`, JSON.stringify({ engine: 'unreal', source: glb, units: 'cm', scale: 100, upAxis: 'Z', forwardAxis: '+X', skeleton: 'create-new', importAnimations: true, clips, note: 'Unreal 5.3+ import GLB qua plugin glTF importer; FBX vẫn là đường ổn định nhất cho skeletal mesh — xuất FBX bằng Blender addon RIGA 25 nếu GLB lỗi.' }, null, 2)));
  } else if (engine === 'pixijs') {
    const frames = input.frames ?? [];
    if (!frames.length) warnings.push('PixiJS là 2D: cần frames (ảnh render từng frame) để đóng sprite sheet — pack chỉ có loader + sheet JSON mẫu.');
    const sheet = { frames: {}, meta: { app: 'RIGA 2.3', version: '1.0', image: `${name}-sheet.png`, format: 'RGBA8888', size: { w: 1024, h: 1024 }, scale: '1' } };
    let x = 0, y = 0, rowH = 0;
    frames.forEach((f, i) => {
      const w = f.width ?? 160, h = f.height ?? 160;
      if (x + w > 1024) { x = 0; y += rowH; rowH = 0; }
      sheet.frames[`frame_${i}`] = { frame: { x, y, w, h }, rotated: false, trimmed: false, spriteSourceSize: { x: 0, y: 0, w, h }, sourceSize: { w, h } };
      x += w; rowH = Math.max(rowH, h);
    });
    files.push(packFile(`${name}-pixi-spritesheet.json`, JSON.stringify(sheet, null, 2)));
    files.push(packFile(`${name}-pixi-load.js`, `// PixiJS v7+: load sprite sheet đã đóng từ frames render (xem ${name}-pixi-spritesheet.json)\nimport { Assets, AnimatedSprite, Application } from 'pixi.js';\nconst app = new Application({ width: 1024, height: 1024 });\ndocument.body.appendChild(app.view);\nconst sheet = await Assets.load('${name}-pixi-spritesheet.json');\nconst frames = Object.keys(sheet.textures).map(k => sheet.textures[k]);\nconst sprite = new AnimatedSprite(frames);\nsprite.animationSpeed = 0.2; sprite.play(); app.stage.addChild(sprite);\n`));
  } else if (engine === 'playcanvas') {
    files.push(packFile(`${name}-playcanvas-app.json`, JSON.stringify({ name, engine: 'playcanvas', glb, clips, settings: { upAxis: 'Y', forwardAxis: '+Z', scale: 1 }, entities: [{ name, type: 'model', asset: glb, animations: clips }], note: 'Import GLB vào PlayCanvas Editor (Assets > Upload), gắn vào entity Model; animation clips phát qua Animation component.' }, null, 2)));
    files.push(packFile(`${name}-playcanvas-load.js`, `// PlayCanvas engine (playcanvas npm): load GLB runtime\nimport * as pc from 'playcanvas';\nconst app = new pc.Application(document.getElementById('application-canvas'));\napp.start();\napp.assets.loadFromUrl('${glb}', 'container', (err, asset) => {\n  if (err) { console.error(err); return; }\n  const entity = asset.resource.instantiateRenderEntity();\n  app.root.addChild(entity);\n  console.log('clips:', ${JSON.stringify(clips)});\n});\n`));
  } else if (engine === 'webgl') {
    if (!input.mesh) warnings.push('WebGL pack nhúng mesh data — không đưa mesh nên viewer vẽ 0 tam giác (xem file: indices rỗng). Đưa mesh {vertices, faces} để có hình thật.');
    files.push(packFile(`${name}-webgl-viewer.html`, webglViewerHtml(input)));
  } else if (engine === 'webgpu') {
    if (!input.mesh) warnings.push('WebGPU pack nhúng mesh data — không đưa mesh nên viewer vẽ 0 tam giác. Đưa mesh {vertices, faces} để có hình thật.');
    files.push(packFile(`${name}-webgpu-viewer.html`, webgpuViewerHtml(input)));
  } else if (engine === 'spine-2d') {
    const skeleton = spineSkeletonJson(input);
    const text = JSON.stringify(skeleton, null, 2);
    files.push(packFile(`${name}-spine-skeleton.json`, text));
    warnings.push('Spine là 2D: skeleton JSON này map xương RIGA sang bone 2D (x/y theo cm, rotate từ roll) — atlas ảnh + slot attachment do caller đưa ảnh render; không có .spine binary.');
  }
  return packSummary(engine, files, warnings, engine === 'spine-2d'
    ? 'Spine 2D skeleton JSON thật (bones/slots/skins/animations) — GLB 3D không dùng trực tiếp.'
    : `Pack ${engine}: file dùng được ngay với ${glb} — ${axisNote(input)}.`);
}

// ===========================================================================
// Panel UI 2.3 (nhóm E — export/texture/pipeline). Integrator gọi:
//   registerE23Panel(document.getElementById('ws-panel-export'), ctx)
// ctx: {profile, clip, getGlbBuffer, mesh, showToast}. Không chạy khi thiếu DOM.
// ===========================================================================
export function registerE23Panel(root, ctx = {}) {
  const doc = root?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
  if (!root || !doc) return { mounted: false, reason: 'Cần DOM (trình duyệt).' };
  const box = doc.createElement('div');
  box.className = 'riga23-e-panel';
  box.innerHTML = '<h4>RIGA 2.3 — Export / Texture / Pipeline (nhóm E)</h4>'
    + '<p class="ws-sub">Thumbnail + preview render thật, GLTF/OBJ/morph, nén (quantize + DEFLATE + WebP), pack 10 engine. Chạy trên trình duyệt điện thoại, không key.</p>'
    + '<div class="riga23-row"><button type="button" data-act="thumb">Thumbnail clip</button>'
    + '<button type="button" data-act="preview">Preview 5 frame</button>'
    + '<button type="button" data-act="gltf">Xuất .gltf JSON</button>'
    + '<button type="button" data-act="obj">Xuất OBJ mesh</button>'
    + '<button type="button" data-act="tex">Nén texture (WebP)</button></div>'
    + '<div class="riga23-row"><label>Engine <select data-f="engine">'
    + ENGINE_PACKS.map((e) => `<option value="${e}">${e}</option>`).join('')
    + '</select></label><button type="button" data-act="pack">Tải pack engine</button></div>'
    + '<pre class="riga23-out" data-f="out">Chưa chạy.</pre>';
  root.appendChild(box);
  const out = box.querySelector('[data-f="out"]');
  const say = (s) => { out.textContent = s; };
  const download = (name, text, mime = 'application/octet-stream') => {
    const blob = new Blob([text], { type: mime });
    const a = doc.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  box.addEventListener('click', async (ev) => {
    const act = ev.target?.dataset?.act;
    if (!act) return;
    const profile = ctx.profile, clip = ctx.clip;
    try {
      if (act === 'thumb') {
        if (!profile || !clip) return say('Cần profile + clip (nạp nhân vật trước).');
        const t = buildClipThumbnail(profile, clip, { width: 160, height: 160 });
        say(`Thumbnail ${clip.name}: ${t.segments} đoạn xương, ${t.joints} khớp, ${t.bytes} byte SVG.`);
        if (ctx.showToast) ctx.showToast(`Thumbnail: ${t.segments} đoạn, ${t.bytes} byte SVG`);
      } else if (act === 'preview') {
        if (!profile || !clip) return say('Cần profile + clip (nạp nhân vật trước).');
        const p = buildAnimationPreview(profile, clip, { frames: 5 });
        say(`Preview ${clip.name}: ${p.frameCount} frame, hips travel ${p.hipsTravelM} m, ${p.totalBytes} byte SVG.`);
      } else if (act === 'gltf') {
        const buf = typeof ctx.getGlbBuffer === 'function' ? await ctx.getGlbBuffer() : null;
        if (!buf) return say('Chưa có GLB để tách — xuất GLB trước (module 21/61).');
        const r = glbToGltfJson(buf);
        if (!r.ok) return say('GLB lỗi: ' + r.errors.join('; '));
        download((ctx.name ?? 'character') + '.gltf', r.text, 'model/gltf+json');
        say(`.gltf: ${r.bytes} byte (GLB ${r.glbBytes} byte), meshes ${r.counts.meshes}, anims ${r.counts.animations}, images ${r.counts.images}.`);
      } else if (act === 'obj') {
        if (!ctx.mesh) return say('Chưa có mesh data — nhập model có mesh trước.');
        const r = buildObjMesh(ctx.mesh, { name: ctx.name ?? 'RIGA_Mesh' });
        if (!r.ok) return say('OBJ lỗi: ' + (r.reason ?? 'bad faces ' + r.badFaces));
        download((ctx.name ?? 'character') + '.obj', r.text, 'text/plain');
        say(`OBJ mesh: ${r.vertices} verts, ${r.faces} faces, ${r.bytes} byte.`);
      } else if (act === 'tex') {
        const canvas = ctx.textureCanvas ?? null;
        if (!canvas) return say('Chưa có texture canvas — nạp texture trước.');
        const r = await compressTextureInBrowser(canvas, { maxDim: 1024, format: 'webp', quality: 0.85 });
        if (!r.available) return say('Nén texture lỗi: ' + r.reason);
        say(`Texture WebP: ${r.before.bytes} -> ${r.after.bytes} byte (tiết kiệm ${r.savedPct}%). Basis/KTX2: không có encoder trên web thuần.`);
      } else if (act === 'pack') {
        const engine = box.querySelector('[data-f="engine"]').value;
        const pack = buildEnginePipelinePack(engine, { name: ctx.name ?? 'character', profile, clips: clip ? [clip] : [], glbFileName: ctx.glbFileName, mesh: ctx.mesh });
        for (const f of pack.files) download(f.path, f.text, 'text/plain');
        say(`Pack ${engine}: ${pack.fileCount} file, ${pack.totalBytes} byte. ${pack.warnings.length ? 'Cảnh báo: ' + pack.warnings.join(' | ') : ''}`);
      }
    } catch (e) { say('Lỗi: ' + String(e?.message ?? e)); }
  });
  return { mounted: true, actions: ['thumb', 'preview', 'gltf', 'obj', 'tex', 'pack'] };
}
