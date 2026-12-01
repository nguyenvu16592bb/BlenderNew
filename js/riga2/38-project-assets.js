// 38-project-assets.js — RIGA 2.1 (nhóm E)
// Project + asset library DỮ LIỆU, BỘ NHỚ TRONG (Map trong object do caller
// sở hữu). ES module thuần: không DOM, không import three, không fetch,
// KHÔNG localStorage, không lưu server, không side-effect top-level.
// Save/load = serialize/deserialize JSON trong bộ nhớ phiên; muốn giữ lâu dài
// thì caller xuất JSON (module 39) rồi lưu file. Không mutate input.
//
// GIỚI HẠN (thật):
// - Project chỉ tồn tại trong phiên (Map) — tải lại trang là mất, trừ khi
//   caller đã xuất JSON ra file. Không có autosave, không có đồng bộ.
// - Asset preview là DỮ LIỆU tóm tắt (số xương/track, pose mẫu) — không ảnh.
// - Validate khi load kiểm schema JSON (tên, duration, fps, tracks, times
//   tăng, giá trị hữu hạn); không kiểm được mesh thật vì không có mesh data.

function clone(v) { return JSON.parse(JSON.stringify(v)); }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }

let __idSeq = 0;
export function newId(prefix = 'id') {
  __idSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${__idSeq}`;
}

export const ASSET_CATEGORIES = Object.freeze([
  'character', 'skeleton', 'ik', 'fk', 'weight-preset', 'pose', 'animation',
  'retarget-profile', 'facial', 'controller-shape', 'bone-naming', 'rig-config',
]);
export const PROJECT_TEMPLATES = Object.freeze([
  { id: 'blank', name: 'Blank Project', description: 'Project trống, 1 nhân vật human.' },
  { id: 'human-anim', name: 'Human Animation', description: 'Human + Idle/Walk/Run/Attack.' },
  { id: 'monster', name: 'Monster Rig', description: 'Monster + Slam/Roar/TailSwipe.' },
  { id: 'quadruped', name: 'Quadruped Rig', description: 'Quadruped + Gallop/Pounce.' },
  { id: 'mocap', name: 'Mocap Import', description: 'Khung import video + MediaPipe.' },
]);

// ---------------------------------------------------------------------------
// 1. Project (1976–1981, 2000)
// ---------------------------------------------------------------------------
export function createProject(name = 'Untitled', { template = 'blank', profileId = 'human' } = {}) {
  const tpl = PROJECT_TEMPLATES.find((t) => t.id === template);
  if (!tpl) throw new Error(`createProject: template ${template} không có.`);
  return { id: newId('proj'), name, template: tpl.id, profileId,
    createdAt: Date.now(), updatedAt: Date.now(), version: 1,
    assets: { characters: [], skeletons: [], poses: [], animations: [], rigConfigs: [] },
    history: [{ action: 'create', version: 1, at: Date.now(), note: `template ${tpl.id}` }] };
}
export function openProject(serialized) {
  const data = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
  const v = validateProjectData(data);
  if (!v.ok) throw new Error(`openProject: dữ liệu project không hợp lệ: ${v.errors.join('; ')}`);
  return clone(data);
}
export function saveProject(project) {
  const v = validateProjectData(project);
  if (!v.ok) throw new Error(`saveProject: project không hợp lệ: ${v.errors.join('; ')}`);
  project.updatedAt = Date.now();
  const json = JSON.stringify(project);
  return { json, bytes: json.length, id: project.id, name: project.name, version: project.version };
}
export function saveProjectAs(project, newName) {
  const copy = clone(project);
  copy.id = newId('proj');
  copy.name = newName;
  copy.version = 1;
  copy.history = [...(project.history ?? []), { action: 'save-as', version: 1, at: Date.now(), note: `from ${project.id}` }];
  return copy;
}
export function duplicateProject(project, newName) {
  const copy = clone(project);
  copy.id = newId('proj');
  copy.name = newName ?? `${project.name} copy`;
  copy.history = [...(project.history ?? []), { action: 'duplicate', version: copy.version, at: Date.now(), note: `from ${project.id}` }];
  return copy;
}
export function listProjectTemplates() { return clone(PROJECT_TEMPLATES); }
export function logProjectHistory(project, action, note = '') {
  project.history.push({ action, version: project.version, at: Date.now(), note });
  project.updatedAt = Date.now();
  return project;
}
export function getProjectHistory(project) {
  return [...(project.history ?? [])].sort((a, b) => a.at - b.at);
}
export function validateProjectData(data) {
  const errors = [];
  if (!data || typeof data !== 'object') return { ok: false, errors: ['project không phải object'] };
  if (typeof data.id !== 'string' || !data.id) errors.push('thiếu id');
  if (typeof data.name !== 'string' || !data.name) errors.push('thiếu name');
  if (!data.assets || typeof data.assets !== 'object') errors.push('thiếu assets');
  if (!Array.isArray(data.history)) errors.push('thiếu history');
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// 2. Asset library (1982–1999) — mỗi asset = {id,name,tags,category,version,data}
// ---------------------------------------------------------------------------
export function createAssetLibrary() {
  return { assets: {}, order: [], version: 1 };
}
export function addAsset(library, { name, category, tags = [], data = null, version = 1 } = {}) {
  if (!name) throw new Error('addAsset: thiếu name.');
  if (!ASSET_CATEGORIES.includes(category)) throw new Error(`addAsset: category ${category} không hỗ trợ.`);
  const asset = { id: newId('asset'), name, category, tags: [...tags], version,
    data: data == null ? null : clone(data), createdAt: Date.now(), updatedAt: Date.now() };
  library.assets[asset.id] = asset;
  library.order.push(asset.id);
  return asset;
}
export function getAsset(library, id) { return library.assets[id] ?? null; }
export function removeAsset(library, id) {
  if (!library.assets[id]) return false;
  delete library.assets[id];
  library.order = library.order.filter((x) => x !== id);
  return true;
}
export function updateAsset(library, id, patch) {
  const a = library.assets[id];
  if (!a) throw new Error(`updateAsset: không có asset ${id}.`);
  if (patch.name !== undefined) a.name = patch.name;
  if (patch.tags !== undefined) a.tags = [...patch.tags];
  if (patch.category !== undefined) {
    if (!ASSET_CATEGORIES.includes(patch.category)) throw new Error(`updateAsset: category ${patch.category} không hỗ trợ.`);
    a.category = patch.category;
  }
  if (patch.data !== undefined) a.data = clone(patch.data);
  a.version += 1;
  a.updatedAt = Date.now();
  return a;
}
export function searchAssets(library, query, { category, tag } = {}) {
  const q = String(query ?? '').toLowerCase();
  return library.order.map((id) => library.assets[id]).filter((a) => {
    if (!a) return false;
    if (category && a.category !== category) return false;
    if (tag && !a.tags.includes(tag)) return false;
    if (!q) return true;
    return a.name.toLowerCase().includes(q) || a.tags.some((t) => t.toLowerCase().includes(q));
  });
}
export function previewAsset(library, id) {
  const a = library.assets[id];
  if (!a) throw new Error(`previewAsset: không có asset ${id}.`);
  const data = a.data;
  let summary = { kind: 'generic', size: data == null ? 0 : JSON.stringify(data).length };
  if (a.category === 'animation' && data?.tracks) {
    summary = { kind: 'animation', clipName: data.name, duration: data.duration, fps: data.fps,
      trackCount: Object.keys(data.tracks).length, bones: Object.keys(data.tracks).slice(0, 12) };
  } else if (a.category === 'skeleton' && Array.isArray(data?.bones)) {
    summary = { kind: 'skeleton', boneCount: data.bones.length, bones: data.bones.map((b) => b.name).slice(0, 12) };
  } else if (a.category === 'pose' && data && typeof data === 'object') {
    summary = { kind: 'pose', bones: Object.keys(data).slice(0, 12), boneCount: Object.keys(data).length };
  }
  return { id: a.id, name: a.name, category: a.category, tags: [...a.tags], version: a.version, summary };
}
export function assetMetadata(library, id) {
  const a = library.assets[id];
  if (!a) throw new Error(`assetMetadata: không có asset ${id}.`);
  return { id: a.id, name: a.name, category: a.category, tags: [...a.tags],
    version: a.version, createdAt: a.createdAt, updatedAt: a.updatedAt,
    dataBytes: a.data == null ? 0 : JSON.stringify(a.data).length };
}
export function listAssetsByCategory(library, category) {
  return searchAssets(library, '', { category });
}
export function exportLibraryJson(library) {
  const json = JSON.stringify(library);
  return { json, bytes: json.length, count: library.order.length };
}
export function importLibraryJson(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || typeof data !== 'object' || !data.assets || !Array.isArray(data.order)) {
    throw new Error('importLibraryJson: dữ liệu library không hợp lệ.');
  }
  return clone(data);
}

// ---------------------------------------------------------------------------
// 3. Serialize / deserialize dữ liệu (2006–2012) — JSON, validate khi load
// ---------------------------------------------------------------------------
export function validateClipData(clip) {
  const errors = [];
  if (!clip || typeof clip !== 'object') return { ok: false, errors: ['clip không phải object'] };
  if (typeof clip.name !== 'string' || !clip.name) errors.push('thiếu name');
  if (!isNum(clip.duration) || clip.duration <= 0) errors.push('duration phải > 0');
  if (!Number.isInteger(clip.fps) || clip.fps < 1 || clip.fps > 240) errors.push('fps phải là số nguyên 1..240');
  if (!clip.tracks || typeof clip.tracks !== 'object') errors.push('thiếu tracks');
  else {
    for (const [bone, tr] of Object.entries(clip.tracks)) {
      if (!Array.isArray(tr.times) || !tr.times.length) { errors.push(`${bone}: thiếu times`); continue; }
      for (let i = 1; i < tr.times.length; i++) if (!(tr.times[i] > tr.times[i - 1])) { errors.push(`${bone}: times không tăng`); break; }
      if (!Array.isArray(tr.rotationsDeg) || tr.rotationsDeg.length !== tr.times.length) errors.push(`${bone}: rotationsDeg lệch số mẫu`);
      else for (const r of tr.rotationsDeg) if (!Array.isArray(r) || r.length !== 3 || !r.every(isNum)) { errors.push(`${bone}: rotation không phải vec3 số`); break; }
    }
  }
  return { ok: errors.length === 0, errors };
}
export function serializeAnimation(clip) {
  const v = validateClipData(clip);
  if (!v.ok) throw new Error(`serializeAnimation: ${v.errors.join('; ')}`);
  const json = JSON.stringify(clip);
  return { format: 'animation-json', json, bytes: json.length };
}
export function deserializeAnimation(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const v = validateClipData(data);
  if (!v.ok) throw new Error(`deserializeAnimation: ${v.errors.join('; ')}`);
  return clone(data);
}
export function validateSkeletonData(skeleton) {
  const errors = [];
  if (!skeleton || typeof skeleton !== 'object') return { ok: false, errors: ['skeleton không phải object'] };
  if (!Array.isArray(skeleton.bones) || !skeleton.bones.length) errors.push('thiếu bones');
  else {
    const names = skeleton.bones.map((b) => b.name);
    if (new Set(names).size !== names.length) errors.push('tên xương trùng');
    for (const b of skeleton.bones) {
      if (typeof b.name !== 'string' || !b.name) errors.push('xương thiếu name');
      if (b.parent != null && !names.includes(b.parent)) errors.push(`${b.name}: parent ${b.parent} không tồn tại`);
      if (typeof b.lengthM === 'number' && b.lengthM <= 0) errors.push(`${b.name}: lengthM <= 0`);
    }
  }
  return { ok: errors.length === 0, errors };
}
export function serializeSkeleton(profile) {
  const v = validateSkeletonData(profile);
  if (!v.ok) throw new Error(`serializeSkeleton: ${v.errors.join('; ')}`);
  const json = JSON.stringify(profile);
  return { format: 'skeleton-json', json, bytes: json.length };
}
export function deserializeSkeleton(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const v = validateSkeletonData(data);
  if (!v.ok) throw new Error(`deserializeSkeleton: ${v.errors.join('; ')}`);
  return clone(data);
}
export function serializeRigConfig(config) {
  if (!config || typeof config !== 'object') throw new Error('serializeRigConfig: config thiếu.');
  const json = JSON.stringify(config);
  return { format: 'rig-config-json', json, bytes: json.length };
}
export function deserializeRigConfig(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || typeof data !== 'object') throw new Error('deserializeRigConfig: config không hợp lệ.');
  return clone(data);
}
export function validatePoseData(pose) {
  const errors = [];
  if (!pose || typeof pose !== 'object') return { ok: false, errors: ['pose không phải object'] };
  for (const [bone, j] of Object.entries(pose)) {
    if (j.rotDeg && (!Array.isArray(j.rotDeg) || j.rotDeg.length !== 3 || !j.rotDeg.every(isNum))) errors.push(`${bone}: rotDeg sai`);
    if (j.pos && (!Array.isArray(j.pos) || j.pos.length !== 3 || !j.pos.every(isNum))) errors.push(`${bone}: pos sai`);
  }
  return { ok: errors.length === 0, errors };
}
export function serializePose(pose) {
  const v = validatePoseData(pose);
  if (!v.ok) throw new Error(`serializePose: ${v.errors.join('; ')}`);
  const json = JSON.stringify(pose);
  return { format: 'pose-json', json, bytes: json.length };
}
export function deserializePose(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  const v = validatePoseData(data);
  if (!v.ok) throw new Error(`deserializePose: ${v.errors.join('; ')}`);
  return clone(data);
}
export function serializeWeights(weightData) {
  if (!weightData || !Array.isArray(weightData.vertices)) throw new Error('serializeWeights: cần {vertices:[...]}.');
  const json = JSON.stringify(weightData);
  return { format: 'weight-json', json, bytes: json.length };
}
export function deserializeWeights(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || !Array.isArray(data.vertices)) throw new Error('deserializeWeights: weight data không hợp lệ.');
  return clone(data);
}
export function serializeMotion(frames) {
  if (!Array.isArray(frames)) throw new Error('serializeMotion: frames phải là mảng.');
  const json = JSON.stringify({ frames });
  return { format: 'motion-json', json, bytes: json.length, frameCount: frames.length };
}
export function deserializeMotion(json) {
  const data = typeof json === 'string' ? JSON.parse(json) : json;
  if (!data || !Array.isArray(data.frames)) throw new Error('deserializeMotion: motion data không hợp lệ.');
  return clone(data.frames);
}
