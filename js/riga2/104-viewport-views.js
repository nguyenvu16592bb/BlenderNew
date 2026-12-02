// 104-viewport-views.js — RIGA 2.4 (vượt ngoài 2.060 mục): cửa sổ
// "Viewport Views / Góc nhìn & hiển thị" — 17 mục.
// CHI LOGIC THUẦN — integrator nối UI + three.js viewer thật sau;
// KHÔNG DOM, KHÔNG three, KHÔNG fetch, KHÔNG localStorage, node-safe,
// ES module. Không side-effect khi import; không mutate input: mọi hàm
// trả state MỚI (deep-clone JSON) kèm số đo.
//
// Viewport ở đây là dữ liệu thuần:
//   camera = { position:[x,y,z], target:[x,y,z], up:[x,y,z],
//              fovDeg, projection:'perspective'|'orthographic', orthoScale }
//   displayMode = 'solid' (mặc định) | 'wireframe' | 'material' | 'rendered'
//   overlays = { skeleton, weightPaint, boneNames, jointMarkers, grid, gizmo }
// Quy ước trục (giống module 02/101, Y-up, đơn vị mét, góc độ):
//   Front = camera ở +Z nhìn về -Z; Left = camera ở -X nhìn +X (yaw +90°);
//   Right = camera ở +X nhìn -X (yaw -90°); Top = camera ở +Y nhìn -Y
//   (pitch -90°); Bottom = camera ở -Y nhìn +Y (pitch +90°). Góc nhìn
//   theo trục giữ nguyên khoảng cách camera-target hiện tại (mặc định
//   ~4,011 m), chỉ đổi hướng; up của Top/Bottom là [0,0,-1] để tránh
//   up song song với hướng nhìn.
//   Orthographic: orthoScale = nửa chiều cao khung nhìn (m); zoom = 1/scale.
//   Weight heatmap: nối module 81 (weightHeatmap, chỉ đọc) —
//   weight 0 → xanh dương [0,0,1], 1 → đỏ [1,0,0].
//   Rendered Preview: nối module 74 (CPU path tracer, chỉ đọc) để ĐO
//   thật 1 sample nhỏ rồi ngoại suy FPS cho khung preview — đó là FPS
//   ước tính của engine path tracer offline, KHÔNG phải FPS realtime
//   của three.js viewer (ghi rõ trong kết quả).
//
// Dùng lại (import, chỉ đọc, KHÔNG sửa): 81-weight-edit, 74-render-preview.

import { weightHeatmap } from './81-weight-edit.js';
import {
  createPathTracer, createCamera, sceneFromMesh, boxTriangles,
} from './74-render-preview.js';

export const SOURCE_104 = 'riga2.4-viewport-views';

export const WINDOW_SPEC_104 = {
  id: 'viewport-views',
  title: 'Viewport Views / Góc nhìn & hiển thị',
  tab: 'RIGA 2.3',
  items: 17,
  note: 'Cửa sổ riêng vượt ngoài 2.060 mục FEATURE_MAP (tổng 2.060 giữ nguyên). '
    + 'Logic thuần — integrator nối UI + three.js viewer thật sau.',
};

// 17 mục của cửa sổ, theo đúng thứ tự user yêu cầu.
export const VIEW_ITEMS_104 = [
  { id: 'left', num: 1, name: 'Left View', kind: 'view' },
  { id: 'right', num: 2, name: 'Right View', kind: 'view' },
  { id: 'top', num: 3, name: 'Top View', kind: 'view' },
  { id: 'bottom', num: 4, name: 'Bottom View', kind: 'view' },
  { id: 'perspective', num: 5, name: 'Perspective View', kind: 'projection' },
  { id: 'orthographic', num: 6, name: 'Orthographic View', kind: 'projection' },
  { id: 'camera', num: 7, name: 'Camera View', kind: 'view' },
  { id: 'wireframe', num: 8, name: 'Wireframe', kind: 'display' },
  { id: 'solid', num: 9, name: 'Solid', kind: 'display' },
  { id: 'material', num: 10, name: 'Material Preview', kind: 'display' },
  { id: 'rendered', num: 11, name: 'Rendered Preview', kind: 'display' },
  { id: 'skeleton', num: 12, name: 'Skeleton Overlay', kind: 'overlay' },
  { id: 'weight', num: 13, name: 'Weight Paint Overlay', kind: 'overlay' },
  { id: 'boneNames', num: 14, name: 'Bone Names', kind: 'overlay' },
  { id: 'jointMarkers', num: 15, name: 'Joint Markers', kind: 'overlay' },
  { id: 'grid', num: 16, name: 'Grid', kind: 'overlay' },
  { id: 'gizmo', num: 17, name: 'Axis Gizmo', kind: 'overlay' },
];

export const DEFAULT_CAMERA_104 = {
  position: [0, 1.2, 4],
  target: [0, 0.9, 0],
  up: [0, 1, 0],
  fovDeg: 45,
  projection: 'perspective',
  orthoScale: 1,
};

export const DEFAULT_GRID_104 = { cellSizeM: 0.5, sizeM: 10 };

export const GIZMO_AXES_104 = [
  { axis: 'X', color: '#e63329', direction: [1, 0, 0] },
  { axis: 'Y', color: '#37b24d', direction: [0, 1, 0] },
  { axis: 'Z', color: '#1971c2', direction: [0, 0, 1] },
];

export const GIZMO_CORNER_104 = 'bottom-left';

// ---------------------------------------------------------------------------
// Tiện ích thuần
// ---------------------------------------------------------------------------
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function clone(v) { return JSON.parse(JSON.stringify(v)); }
function round6(n) { return Math.round(n * 1e6) / 1e6; }
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecLen(a) { return Math.hypot(a[0], a[1], a[2]); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

function assertViewportState(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) throw new Error('viewport state phải là object thuần');
  const c = s.camera;
  if (!c || !isVec3(c.position) || !isVec3(c.target) || !isVec3(c.up)) {
    throw new Error('state.camera cần position/target/up là vec3 hữu hạn');
  }
  if (typeof c.fovDeg !== 'number' || !Number.isFinite(c.fovDeg) || c.fovDeg <= 0 || c.fovDeg >= 180) {
    throw new Error(`state.camera.fovDeg phải trong (0, 180), nhận được: ${String(c.fovDeg)}`);
  }
  if (!['perspective', 'orthographic'].includes(c.projection)) {
    throw new Error(`state.camera.projection phải là 'perspective' hoặc 'orthographic', nhận được: ${String(c.projection)}`);
  }
  if (typeof c.orthoScale !== 'number' || !Number.isFinite(c.orthoScale) || c.orthoScale <= 0) {
    throw new Error(`state.camera.orthoScale phải là số > 0, nhận được: ${String(c.orthoScale)}`);
  }
  const modes = ['solid', 'wireframe', 'material', 'rendered'];
  if (!modes.includes(s.displayMode)) throw new Error(`state.displayMode phải là 1 trong ${modes.join(', ')}`);
  if (!s.overlays || typeof s.overlays !== 'object') throw new Error('state.overlays phải là object');
  for (const k of ['skeleton', 'weightPaint', 'boneNames', 'jointMarkers', 'grid', 'gizmo']) {
    if (typeof s.overlays[k] !== 'boolean') throw new Error(`state.overlays.${k} phải là boolean`);
  }
  if (!s.grid || typeof s.grid.cellSizeM !== 'number' || s.grid.cellSizeM <= 0
    || typeof s.grid.sizeM !== 'number' || s.grid.sizeM <= 0 || s.grid.cellSizeM > s.grid.sizeM) {
    throw new Error('state.grid cần cellSizeM/sizeM > 0 và cellSizeM <= sizeM');
  }
  return s;
}

/** Góc nhìn của camera: yaw/pitch (độ) của hướng target - position. */
export function cameraAngles(camera) {
  if (!camera || !isVec3(camera.position) || !isVec3(camera.target)) {
    throw new Error('cameraAngles: cần camera.position/target là vec3');
  }
  const d = vecSub(camera.target, camera.position);
  const horiz = Math.hypot(d[0], d[2]);
  return {
    yawDeg: round6(Math.atan2(d[0], d[2]) * 180 / Math.PI),
    pitchDeg: round6(Math.atan2(d[1], horiz) * 180 / Math.PI),
    distanceM: round6(vecLen(d)),
  };
}

export function cameraDistance(camera) {
  return cameraAngles(camera).distanceM;
}

/** Tạo state viewport mới. `overrides` chỉ ghi đè field hợp lệ; không mutate input. */
export function createViewportState(overrides = {}) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) {
    throw new Error('createViewportState: overrides phải là object thuần hoặc bỏ trống');
  }
  const state = {
    camera: clone(DEFAULT_CAMERA_104),
    viewDirection: 'front',
    displayMode: 'solid',
    overlays: { skeleton: false, weightPaint: false, boneNames: false, jointMarkers: false, grid: true, gizmo: true },
    grid: clone(DEFAULT_GRID_104),
    savedCameraView: null,
    selectedBone: null,
  };
  if (overrides.camera !== undefined) state.camera = { ...state.camera, ...clone(overrides.camera) };
  if (overrides.viewDirection !== undefined) state.viewDirection = overrides.viewDirection;
  if (overrides.displayMode !== undefined) state.displayMode = overrides.displayMode;
  if (overrides.overlays !== undefined) state.overlays = { ...state.overlays, ...clone(overrides.overlays) };
  if (overrides.grid !== undefined) state.grid = { ...state.grid, ...clone(overrides.grid) };
  if (overrides.savedCameraView !== undefined) state.savedCameraView = clone(overrides.savedCameraView);
  if (overrides.selectedBone !== undefined) state.selectedBone = overrides.selectedBone;
  assertViewportState(state);
  const validDirs = ['front', 'left', 'right', 'top', 'bottom', 'camera'];
  if (!validDirs.includes(state.viewDirection)) {
    throw new Error(`state.viewDirection phải là 1 trong ${validDirs.join(', ')}`);
  }
  return state;
}

/** Đặt xương đang chọn (để Weight Paint Overlay biết tô theo xương nào). Trả state mới. */
export function selectBone104(state, boneName) {
  assertViewportState(state);
  if (boneName !== null && typeof boneName !== 'string') {
    throw new Error('selectBone104: boneName phải là string hoặc null');
  }
  return { ...clone(state), selectedBone: boneName };
}

// ---------------------------------------------------------------------------
// 1–4. Góc nhìn theo trục (+ front nội bộ cho reset)
// ---------------------------------------------------------------------------
const AXIS_OFFSETS = {
  front: [0, 0, 1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0],
  bottom: [0, -1, 0],
};
const AXIS_UP = {
  front: [0, 1, 0], left: [0, 1, 0], right: [0, 1, 0],
  top: [0, 0, -1], bottom: [0, 0, -1],
};

/** Chuyển camera sang hướng trục `dir`; giữ nguyên khoảng cách camera-target. */
export function setViewDirection(state, dir) {
  assertViewportState(state);
  if (!AXIS_OFFSETS[dir]) {
    throw new Error(`setViewDirection: dir phải là 1 trong ${Object.keys(AXIS_OFFSETS).join(', ')}, nhận được: ${String(dir)}`);
  }
  const before = clone(state.camera);
  const dist = cameraDistance(state.camera) || 4;
  const off = AXIS_OFFSETS[dir];
  const position = [
    round6(state.camera.target[0] + off[0] * dist),
    round6(state.camera.target[1] + off[1] * dist),
    round6(state.camera.target[2] + off[2] * dist),
  ];
  const next = clone(state);
  next.camera = { ...next.camera, position, up: [...AXIS_UP[dir]] };
  next.viewDirection = dir;
  const angles = cameraAngles(next.camera);
  return {
    state: next, view: dir, before, after: clone(next.camera),
    distanceM: angles.distanceM, yawDeg: angles.yawDeg, pitchDeg: angles.pitchDeg,
  };
}

/** 1. Left View — camera sang trái (-X), nhìn +X. */
export function setLeftView(state) { return setViewDirection(state, 'left'); }
/** 2. Right View — camera sang phải (+X), nhìn -X. */
export function setRightView(state) { return setViewDirection(state, 'right'); }
/** 3. Top View — camera lên trên (+Y), nhìn -Y. */
export function setTopView(state) { return setViewDirection(state, 'top'); }
/** 4. Bottom View — camera xuống dưới (-Y), nhìn +Y. */
export function setBottomView(state) { return setViewDirection(state, 'bottom'); }
/** Front View (nội bộ — dùng cho resetView). */
export function setFrontView(state) { return setViewDirection(state, 'front'); }

// ---------------------------------------------------------------------------
// 5–6. Phối cảnh / trực giao
// ---------------------------------------------------------------------------
/** 5. Perspective View — chuyển sang phối cảnh, trả FOV đang dùng. */
export function setPerspectiveView(state, fovDeg = 45) {
  assertViewportState(state);
  if (typeof fovDeg !== 'number' || !Number.isFinite(fovDeg) || fovDeg <= 0 || fovDeg >= 180) {
    throw new Error(`setPerspectiveView: fovDeg phải trong (0, 180), nhận được: ${String(fovDeg)}`);
  }
  const next = clone(state);
  next.camera = { ...next.camera, projection: 'perspective', fovDeg };
  return { state: next, projection: 'perspective', fovDeg, orthoScale: next.camera.orthoScale, zoom: 1 };
}

/** 6. Orthographic View — chuyển sang trực giao; orthoScale = nửa chiều cao
 *  khung nhìn (m), zoom = 1 / orthoScale. */
export function setOrthographicView(state, orthoScale = 1) {
  assertViewportState(state);
  if (typeof orthoScale !== 'number' || !Number.isFinite(orthoScale) || orthoScale <= 0) {
    throw new Error(`setOrthographicView: orthoScale phải là số > 0, nhận được: ${String(orthoScale)}`);
  }
  const next = clone(state);
  next.camera = { ...next.camera, projection: 'orthographic', orthoScale };
  return {
    state: next, projection: 'orthographic', orthoScale,
    zoom: round6(1 / orthoScale),
    note: 'orthoScale là nửa chiều cao khung nhìn (m); zoom = 1 / orthoScale',
  };
}

// ---------------------------------------------------------------------------
// 7. Camera View — lưu / về lại góc camera đã lưu
// ---------------------------------------------------------------------------
/** 7a. Lưu vị trí camera hiện tại thành Camera View (kèm tên). */
export function saveCameraView(state, name = 'Camera View') {
  assertViewportState(state);
  if (typeof name !== 'string' || name === '') throw new Error('saveCameraView: name phải là string khác rỗng');
  const next = clone(state);
  next.savedCameraView = { name, camera: clone(state.camera), savedAtView: state.viewDirection };
  return { state: next, saved: true, name, camera: clone(state.camera) };
}

/** 7b. Về lại góc Camera View đã lưu; sai số 0 (khôi phục đúng snapshot). */
export function goToCameraView(state) {
  assertViewportState(state);
  if (!state.savedCameraView || !state.savedCameraView.camera) {
    throw new Error('goToCameraView: chưa lưu Camera View nào — gọi saveCameraView trước');
  }
  const before = clone(state.camera);
  const next = clone(state);
  next.camera = clone(state.savedCameraView.camera);
  next.viewDirection = 'camera';
  const maxErrorM = Math.max(...[0, 1, 2].map((i) => Math.abs(next.camera.position[i] - state.savedCameraView.camera.position[i])));
  return {
    state: next, restored: true, name: state.savedCameraView.name,
    before, after: clone(next.camera), maxErrorM,
  };
}

// ---------------------------------------------------------------------------
// Đếm cạnh / material của mesh thuần (dùng cho 8, 10)
// mesh = { positions: [[x,y,z],...], indices?: [i0,i1,i2,...],
//          materials?: [{name}] }
// ---------------------------------------------------------------------------
export function countMeshEdges(mesh) {
  if (!mesh || !Array.isArray(mesh.positions) || mesh.positions.length === 0) {
    throw new Error('countMeshEdges: mesh.positions bắt buộc, không rỗng');
  }
  const vertexCount = mesh.positions.length;
  let triangleCount;
  const edges = new Set();
  const addEdge = (a, b) => edges.add(a < b ? `${a}-${b}` : `${b}-${a}`);
  if (Array.isArray(mesh.indices) && mesh.indices.length >= 3) {
    if (mesh.indices.length % 3 !== 0) throw new Error('countMeshEdges: mesh.indices phải chia hết cho 3');
    triangleCount = mesh.indices.length / 3;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [mesh.indices[i], mesh.indices[i + 1], mesh.indices[i + 2]];
      for (const v of [a, b, c]) {
        if (!Number.isInteger(v) || v < 0 || v >= vertexCount) throw new Error(`countMeshEdges: index ngoài khoảng: ${String(v)}`);
      }
      addEdge(a, b); addEdge(b, c); addEdge(c, a);
    }
    return { vertexCount, triangleCount, edgeCount: edges.size, indexed: true };
  }
  if (vertexCount % 3 !== 0) throw new Error('countMeshEdges: mesh không-indexed cần số đỉnh chia hết cho 3');
  triangleCount = vertexCount / 3;
  // Không-indexed: không biết cạnh nào chung đỉnh → đếm 3 cạnh/tam giác.
  return { vertexCount, triangleCount, edgeCount: triangleCount * 3, indexed: false };
}

function countMaterials(mesh) {
  if (!mesh || !Array.isArray(mesh.materials)) return { materialCount: 0, materialNames: [] };
  return {
    materialCount: mesh.materials.length,
    materialNames: mesh.materials.map((m) => (m && typeof m.name === 'string' ? m.name : 'unnamed')),
  };
}

// ---------------------------------------------------------------------------
// 8–11. Chế độ hiển thị
// ---------------------------------------------------------------------------
/** 8. Wireframe — mesh dạng lưới; trả số cạnh hiện (đếm thật từ mesh). */
export function setWireframe(state, mesh = null) {
  assertViewportState(state);
  const counts = mesh ? countMeshEdges(mesh) : { vertexCount: 0, triangleCount: 0, edgeCount: 0, indexed: false };
  const next = clone(state);
  next.displayMode = 'wireframe';
  return { state: next, displayMode: 'wireframe', ...counts };
}

/** 9. Solid — mesh dạng solid (chế độ mặc định). */
export function setSolid(state) {
  assertViewportState(state);
  const next = clone(state);
  next.displayMode = 'solid';
  return { state: next, displayMode: 'solid', isDefault: true };
}

/** 10. Material Preview — mesh với material/texture thật; trả số material đang hiện. */
export function setMaterialPreview(state, mesh = null) {
  assertViewportState(state);
  const mats = countMaterials(mesh);
  const next = clone(state);
  next.displayMode = 'material';
  return { state: next, displayMode: 'material', ...mats };
}

/** Đo FPS ước tính cho Rendered Preview bằng module 74 (chỉ đọc):
 *  render thật 1 sample ở 32×18 rồi ngoại suy tuyến tính theo số pixel
 *  lên khung preview (mặc định 320×180). Dùng boxTriangles khi không có
 *  mesh, hoặc mesh quá nhiều triangle (> 2000) để đo không quá chậm. */
export function estimateRenderedFps(mesh = null, { previewWidth = 320, previewHeight = 180 } = {}) {
  if (!Number.isInteger(previewWidth) || previewWidth < 8 || !Number.isInteger(previewHeight) || previewHeight < 8) {
    throw new Error('estimateRenderedFps: previewWidth/previewHeight phải là số nguyên >= 8');
  }
  let scene;
  let sceneKind;
  if (mesh && Array.isArray(mesh.positions) && mesh.positions.length >= 3) {
    const flat = mesh.positions.flat();
    const triCount = Array.isArray(mesh.indices) ? mesh.indices.length / 3 : flat.length / 9;
    if (triCount <= 2000) {
      scene = sceneFromMesh({ positions: new Float32Array(flat), index: mesh.indices ?? null });
      sceneKind = 'mesh';
    } else {
      scene = { triangles: boxTriangles({}), spheres: [], lights: [], background: [0.05, 0.06, 0.08] };
      sceneKind = 'box-proxy (mesh > 2000 tri)';
    }
  } else {
    scene = { triangles: boxTriangles({}), spheres: [], lights: [], background: [0.05, 0.06, 0.08] };
    sceneKind = 'box';
  }
  scene.lights = [
    { type: 'point', position: [2.5, 4, 2.5], color: [1, 1, 1], intensity: 18 },
    { type: 'dir', direction: [0.4, 1, 0.3], color: [0.9, 0.95, 1], intensity: 0.35 },
  ];
  const camera = createCamera({ position: [0, 1.2, 4], lookAt: [0, 0.8, 0], fovDeg: 45, aspect: 16 / 9 });
  const tracer = createPathTracer(scene, camera, { width: 32, height: 18, maxBounces: 2 });
  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const result = tracer.renderSamples(1);
  const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const measuredMs = Math.max(t1 - t0, result.lastBatchMs > 0 ? result.lastBatchMs : 0, 0.001);
  const samplePixels = 32 * 18;
  const previewPixels = previewWidth * previewHeight;
  const msPerPixel = measuredMs / samplePixels;
  const estimatedMsPerFrame = msPerPixel * previewPixels;
  const estimatedFps = round6(clamp(1000 / estimatedMsPerFrame, 0.1, 240));
  return {
    estimatedFps, measuredMs: round6(measuredMs), samplePixels, previewPixels,
    previewWidth, previewHeight, sceneKind, triangleCount: scene.triangles.length,
    engine: '74-render-preview (CPU path tracer, offline)',
    note: 'FPS ước tính của engine path tracer offline module 74, KHÔNG phải FPS realtime của three.js viewer.',
  };
}

/** 11. Rendered Preview — đổ bóng + ánh sáng đầy đủ (toggle sang rendered);
 *  trả FPS ước tính đo bằng module 74. */
export function setRenderedPreview(state, mesh = null, opts = {}) {
  assertViewportState(state);
  const estimate = estimateRenderedFps(mesh, opts);
  const next = clone(state);
  next.displayMode = 'rendered';
  return { state: next, displayMode: 'rendered', ...estimate };
}

// ---------------------------------------------------------------------------
// 12–15. Lớp phủ (overlay) — toggle, trả dữ liệu hiện thật qua state
// ---------------------------------------------------------------------------
function boneListOf(skeleton) {
  if (!skeleton || !Array.isArray(skeleton.bones)) {
    throw new Error('cần skeleton = { bones: [{ name, pos:[x,y,z] }] }');
  }
  for (const b of skeleton.bones) {
    if (typeof b.name !== 'string' || b.name === '' || !isVec3(b.pos)) {
      throw new Error('mỗi bone cần name (string khác rỗng) và pos là vec3');
    }
  }
  return skeleton.bones;
}

/** 12. Skeleton Overlay — bật/tắt lớp phủ skeleton trên mesh. */
export function toggleSkeletonOverlay(state, skeleton = null, visible = null) {
  assertViewportState(state);
  const next = clone(state);
  next.overlays.skeleton = visible === null ? !state.overlays.skeleton : !!visible;
  const bones = skeleton ? boneListOf(skeleton) : [];
  return {
    state: next, visible: next.overlays.skeleton, boneCount: bones.length,
    bones: next.overlays.skeleton ? bones.map((b) => ({ name: b.name, pos: [...b.pos] })) : [],
  };
}

/** 13. Weight Paint Overlay — bật/tắt lớp phủ weight paint (heatmap theo
 *  xương chọn, nối module 81 chỉ đọc). data = { positions, weights } theo
 *  quy ước module 81: weights = { vertexIndex: { boneName: w } }. */
export function toggleWeightPaintOverlay(state, data = null, bone = null) {
  assertViewportState(state);
  const next = clone(state);
  next.overlays.weightPaint = !state.overlays.weightPaint;
  if (!next.overlays.weightPaint) {
    return { state: next, visible: false, bone: bone ?? state.selectedBone, entries: [], min: 0, max: 0, mean: 0 };
  }
  const boneName = bone ?? state.selectedBone;
  if (!boneName) {
    throw new Error('toggleWeightPaintOverlay: bật overlay cần chọn xương (selectBone104 hoặc tham số bone)');
  }
  if (!data) throw new Error('toggleWeightPaintOverlay: bật overlay cần data { positions, weights }');
  const heat = weightHeatmap(data, boneName);
  return {
    state: next, visible: true, bone: boneName,
    entries: heat.entries, min: heat.min, max: heat.max, mean: heat.mean,
    ramp: 'weight 0 → xanh dương [0,0,1]; 0.5 → xanh lá; 0.75 → vàng; 1 → đỏ [1,0,0] (module 81)',
  };
}

/** 14. Bone Names — bật/tắt hiện tên xương; trả danh sách tên + vị trí label. */
export function toggleBoneNames(state, skeleton = null, visible = null) {
  assertViewportState(state);
  const next = clone(state);
  next.overlays.boneNames = visible === null ? !state.overlays.boneNames : !!visible;
  const bones = skeleton ? boneListOf(skeleton) : [];
  return {
    state: next, visible: next.overlays.boneNames,
    labels: next.overlays.boneNames
      ? bones.map((b) => ({ name: b.name, position: [...b.pos] }))
      : [],
  };
}

/** 15. Joint Markers — bật/tắt dấu chấm khớp; trả marker tại vị trí khớp. */
export function toggleJointMarkers(state, skeleton = null, visible = null) {
  assertViewportState(state);
  const next = clone(state);
  next.overlays.jointMarkers = visible === null ? !state.overlays.jointMarkers : !!visible;
  const bones = skeleton ? boneListOf(skeleton) : [];
  return {
    state: next, visible: next.overlays.jointMarkers,
    markerRadiusM: 0.02,
    markers: next.overlays.jointMarkers
      ? bones.map((b) => ({ bone: b.name, position: [...b.pos], radiusM: 0.02 }))
      : [],
  };
}

// ---------------------------------------------------------------------------
// 16–17. Grid + Axis Gizmo
// ---------------------------------------------------------------------------
/** Số đường lưới: mỗi hướng có floor(size/cell)+1 đường, nhân 2 hướng. */
export function gridLineCount(grid) {
  const perDir = Math.floor(grid.sizeM / grid.cellSizeM) + 1;
  return perDir * 2;
}

/** 16a. Grid — bật/tắt lưới mặt đất. */
export function toggleGrid(state, visible = null) {
  assertViewportState(state);
  const next = clone(state);
  next.overlays.grid = visible === null ? !state.overlays.grid : !!visible;
  return {
    state: next, visible: next.overlays.grid,
    cellSizeM: next.grid.cellSizeM, gridSizeM: next.grid.sizeM,
    lineCount: next.overlays.grid ? gridLineCount(next.grid) : 0,
  };
}

/** 16b. Grid — chỉnh kích thước ô lưới (m). */
export function setGridCellSize(state, cellSizeM) {
  assertViewportState(state);
  if (typeof cellSizeM !== 'number' || !Number.isFinite(cellSizeM) || cellSizeM <= 0) {
    throw new Error(`setGridCellSize: cellSizeM phải là số > 0, nhận được: ${String(cellSizeM)}`);
  }
  if (cellSizeM > state.grid.sizeM) {
    throw new Error(`setGridCellSize: cellSizeM (${cellSizeM}) không được lớn hơn gridSizeM (${state.grid.sizeM})`);
  }
  const next = clone(state);
  next.grid = { ...next.grid, cellSizeM };
  return {
    state: next, cellSizeM, gridSizeM: next.grid.sizeM,
    lineCount: gridLineCount(next.grid), gridVisible: next.overlays.grid,
  };
}

/** 17. Axis Gizmo — bật/tắt trục tọa độ ở góc viewport (mặc định bottom-left). */
export function toggleAxisGizmo(state, visible = null) {
  assertViewportState(state);
  const next = clone(state);
  next.overlays.gizmo = visible === null ? !state.overlays.gizmo : !!visible;
  return {
    state: next, visible: next.overlays.gizmo, corner: GIZMO_CORNER_104,
    axes: next.overlays.gizmo ? clone(GIZMO_AXES_104) : [],
  };
}

// ---------------------------------------------------------------------------
// resetView / preset / getViewState / runAllViewportViews
// ---------------------------------------------------------------------------
/** Về góc nhìn mặc định (camera + phối cảnh mặc định); giữ nguyên chế độ
 *  hiển thị và overlay. Trả vị trí trước/sau. */
export function resetView(state) {
  assertViewportState(state);
  const before = clone(state.camera);
  const next = clone(state);
  next.camera = clone(DEFAULT_CAMERA_104);
  next.viewDirection = 'front';
  return { state: next, before, after: clone(next.camera), viewDirection: 'front' };
}

/** Tạo preset góc nhìn từ state hiện tại (tên + toàn bộ camera/display/overlay/grid). */
export function createViewPreset(state, name) {
  assertViewportState(state);
  if (typeof name !== 'string' || name === '') throw new Error('createViewPreset: name phải là string khác rỗng');
  return {
    version: 1, kind: 'viewport-views-preset', name,
    camera: clone(state.camera), viewDirection: state.viewDirection,
    displayMode: state.displayMode, overlays: clone(state.overlays),
    grid: clone(state.grid), selectedBone: state.selectedBone,
  };
}

/** Serialize preset thành chuỗi JSON. */
export function serializeViewPreset(preset) {
  if (!preset || preset.kind !== 'viewport-views-preset' || typeof preset.name !== 'string') {
    throw new Error('serializeViewPreset: preset không hợp lệ (cần createViewPreset)');
  }
  return JSON.stringify(preset);
}

/** Parse chuỗi JSON thành preset; throw rõ ràng khi JSON sai hoặc thiếu field. */
export function parseViewPreset(json) {
  if (typeof json !== 'string') throw new Error('parseViewPreset: input phải là chuỗi JSON');
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (e) {
    throw new Error(`parseViewPreset: JSON không hợp lệ: ${e.message}`);
  }
  if (!parsed || parsed.kind !== 'viewport-views-preset' || typeof parsed.name !== 'string' || !parsed.camera) {
    throw new Error('parseViewPreset: JSON không phải preset viewport-views (thiếu kind/name/camera)');
  }
  if (!isVec3(parsed.camera.position) || !isVec3(parsed.camera.target) || !isVec3(parsed.camera.up)) {
    throw new Error('parseViewPreset: preset.camera cần position/target/up là vec3');
  }
  return parsed;
}

/** Áp preset lên state (trả state mới). */
export function applyViewPreset(state, preset) {
  assertViewportState(state);
  if (!preset || preset.kind !== 'viewport-views-preset') {
    throw new Error('applyViewPreset: preset không hợp lệ (cần createViewPreset/parseViewPreset)');
  }
  const next = clone(state);
  next.camera = clone(preset.camera);
  next.viewDirection = preset.viewDirection;
  next.displayMode = preset.displayMode;
  next.overlays = clone(preset.overlays);
  next.grid = clone(preset.grid);
  next.selectedBone = preset.selectedBone ?? null;
  assertViewportState(next);
  return { state: next, applied: true, name: preset.name };
}

/** Round-trip: tạo preset → serialize → parse → áp; kiểm 100% khớp. */
export function viewPresetRoundTrip(state, name) {
  const preset = createViewPreset(state, name);
  const json = serializeViewPreset(preset);
  const parsed = parseViewPreset(json);
  const { state: applied } = applyViewPreset(createViewportState(), parsed);
  const identical = JSON.stringify({
    camera: applied.camera, viewDirection: applied.viewDirection,
    displayMode: applied.displayMode, overlays: applied.overlays,
    grid: applied.grid, selectedBone: applied.selectedBone,
  }) === JSON.stringify({
    camera: preset.camera, viewDirection: preset.viewDirection,
    displayMode: preset.displayMode, overlays: preset.overlays,
    grid: preset.grid, selectedBone: preset.selectedBone,
  });
  return { preset, json, parsed, applied, identical };
}

/** Chế độ hiển thị nào đang dùng — "hàng nào sáng lên" trong cửa sổ. */
export function getViewState(state) {
  assertViewportState(state);
  const activeItems = [];
  const push = (cond, id) => { if (cond) activeItems.push(id); };
  push(state.viewDirection === 'left', 'left');
  push(state.viewDirection === 'right', 'right');
  push(state.viewDirection === 'top', 'top');
  push(state.viewDirection === 'bottom', 'bottom');
  push(state.camera.projection === 'perspective', 'perspective');
  push(state.camera.projection === 'orthographic', 'orthographic');
  push(state.viewDirection === 'camera', 'camera');
  push(state.displayMode === 'wireframe', 'wireframe');
  push(state.displayMode === 'solid', 'solid');
  push(state.displayMode === 'material', 'material');
  push(state.displayMode === 'rendered', 'rendered');
  push(state.overlays.skeleton, 'skeleton');
  push(state.overlays.weightPaint, 'weight');
  push(state.overlays.boneNames, 'boneNames');
  push(state.overlays.jointMarkers, 'jointMarkers');
  push(state.overlays.grid, 'grid');
  push(state.overlays.gizmo, 'gizmo');
  return {
    viewDirection: state.viewDirection,
    projection: state.camera.projection,
    fovDeg: state.camera.fovDeg,
    orthoScale: state.camera.orthoScale,
    zoom: state.camera.projection === 'orthographic' ? round6(1 / state.camera.orthoScale) : 1,
    displayMode: state.displayMode,
    overlays: clone(state.overlays),
    grid: clone(state.grid),
    camera: clone(state.camera),
    angles: cameraAngles(state.camera),
    savedCameraViewName: state.savedCameraView ? state.savedCameraView.name : null,
    selectedBone: state.selectedBone,
    activeItems,
    activeNames: activeItems.map((id) => VIEW_ITEMS_104.find((it) => it.id === id).name),
  };
}

/** Chạy hết 17 mục tuần tự trên state, trả bảng trạng thái từng mục.
 *  fixtures = { mesh, skeleton, weightsData, bone }. */
export function runAllViewportViews(state, fixtures = {}) {
  assertViewportState(state);
  const { mesh = null, skeleton = null, weightsData = null, bone = null } = fixtures;
  const rows = [];
  let s = clone(state);
  const step = (id, fn) => {
    const item = VIEW_ITEMS_104.find((it) => it.id === id);
    try {
      const r = fn(s);
      s = r.state;
      rows.push({ id, num: item.num, name: item.name, status: 'pass', detail: r._detail || '' });
    } catch (e) {
      rows.push({ id, num: item.num, name: item.name, status: 'fail', detail: `Lỗi: ${e.message}` });
    }
  };
  step('left', (cur) => { const r = setLeftView(cur); return { ...r, _detail: `pos [${r.after.position.join(', ')}], yaw ${r.yawDeg}°` }; });
  step('right', (cur) => { const r = setRightView(cur); return { ...r, _detail: `pos [${r.after.position.join(', ')}], yaw ${r.yawDeg}°` }; });
  step('top', (cur) => { const r = setTopView(cur); return { ...r, _detail: `pos [${r.after.position.join(', ')}], pitch ${r.pitchDeg}°` }; });
  step('bottom', (cur) => { const r = setBottomView(cur); return { ...r, _detail: `pos [${r.after.position.join(', ')}], pitch ${r.pitchDeg}°` }; });
  step('perspective', (cur) => { const r = setPerspectiveView(cur, 45); return { ...r, _detail: `FOV ${r.fovDeg}°` }; });
  step('orthographic', (cur) => { const r = setOrthographicView(cur, 1); return { ...r, _detail: `orthoScale ${r.orthoScale}, zoom ${r.zoom}` }; });
  step('camera', (cur) => {
    const saved = saveCameraView(cur, 'RunAll Camera');
    const moved = setLeftView(saved.state);
    const back = goToCameraView(moved.state);
    return { state: back.state, _detail: `lưu "${saved.name}" rồi về lại, sai số ${back.maxErrorM} m` };
  });
  step('wireframe', (cur) => { const r = setWireframe(cur, mesh); return { ...r, _detail: `${r.edgeCount} cạnh, ${r.triangleCount} tam giác` }; });
  step('solid', (cur) => { const r = setSolid(cur); return { ...r, _detail: 'chế độ mặc định' }; });
  step('material', (cur) => { const r = setMaterialPreview(cur, mesh); return { ...r, _detail: `${r.materialCount} material: ${r.materialNames.join(', ') || '(không có)'}` }; });
  step('rendered', (cur) => { const r = setRenderedPreview(cur, mesh); return { ...r, _detail: `FPS ước tính ${r.estimatedFps} (${r.engine})` }; });
  step('skeleton', (cur) => { const r = toggleSkeletonOverlay(cur, skeleton); return { ...r, _detail: r.visible ? `${r.boneCount} xương hiện` : 'đã tắt' }; });
  step('weight', (cur) => {
    const withBone = bone ? selectBone104(cur, bone) : cur;
    const r = toggleWeightPaintOverlay(withBone, weightsData, bone);
    return { ...r, _detail: r.visible ? `xương ${r.bone}, ${r.entries.length} đỉnh, w ${r.min}–${r.max}` : 'đã tắt' };
  });
  step('boneNames', (cur) => { const r = toggleBoneNames(cur, skeleton); return { ...r, _detail: r.visible ? `${r.labels.length} label` : 'đã tắt' }; });
  step('jointMarkers', (cur) => { const r = toggleJointMarkers(cur, skeleton); return { ...r, _detail: r.visible ? `${r.markers.length} marker, r=${r.markerRadiusM} m` : 'đã tắt' }; });
  step('grid', (cur) => { const r = toggleGrid(cur); return { ...r, _detail: r.visible ? `ô ${r.cellSizeM} m, ${r.lineCount} đường` : 'đã tắt' }; });
  step('gizmo', (cur) => { const r = toggleAxisGizmo(cur); return { ...r, _detail: r.visible ? `góc ${r.corner}, ${r.axes.length} trục` : 'đã tắt' }; });
  const passed = rows.filter((r) => r.status === 'pass').length;
  return {
    rows, passed, failed: rows.length - passed, total: rows.length,
    state: s, viewState: getViewState(s),
    summary: `${passed}/${rows.length} mục pass`,
  };
}
