// 100-controller-settings.js — RIGA 2.4 CONTROLLER SETTINGS (cua so rieng, ngoai 2.060 muc)
// Lam gi: CUA SO "Controller Settings / Cai dat Controller" dang du lieu THUAN:
//   12 muc: (1) Selectable State, (2) Transform Lock, (3) Rotation Lock,
//   (4) Scale Lock, (5) Custom Attributes, (6) Control Groups,
//   (7) Control Layers, (8) Parent Space, (9) World Space, (10) Local Space,
//   (11) Controller Naming, (12) Controller Mirroring —
//   + chon controller theo ten/id, preset (animator/rigger/review),
//   luu/tai cai dat (JSON round-trip), khoi phuc mac dinh.
// Gioi han:
//   - KHONG import 'three', KHONG DOM, KHONG fetch/localStorage, toan thuan.
//   - Moi ham KHONG mutate input (tra state/controller copy moi); sai thi
//     throw Error ro rang, ham tong hop tra {ok, errors[]/reason}.
//   - Don vi met, do, mm (sai so doi xung / vi tri the gioi do bang mm).
//   - Euler XYZ (do), ma tran R = Rx * Ry * Rz — cung quy uoc module 02/88;
//     gan gimbal lock (|ry| ~ 90°) Euler mat chinh xac (gioi han cua Euler).
//   - Controller chi la DU LIEU mo ta (vi tri/xoay/scale/khoa/attribute);
//     viec ve gizmo, mo tren viewport, chan chon tren UI thuoc integrator
//     (dung isSelectable / visible / locked tra ve o day de mo + chan).
//   - Mirror dung lai module 88 (mirrorBoneName/mirrorEulerDeg/
//     mirrorPosition/measureMirrorSymmetry); tay dung lai
//     module 32 (fingerCurl — gập ngón quanh truc Z, 0..90°).
//   - Space: controller luu position/rotationDeg theo `space` hien tai:
//     'world' = toa do the gioi; 'local' = tuong doi voi `parentId`
//     (null = goc rig). Doi space GIU NGUYEN vi tri the gioi (sai so ~0).

import {
  mirrorBoneName, mirrorEulerDeg, mirrorPosition,
  measureMirrorSymmetry,
} from './88-auto-mirror.js';
import { fingerCurl, FINGERS, FINGER_SEGMENTS } from './32-facial-hand.js';

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}
function isNum(n) { return typeof n === 'number' && Number.isFinite(n); }
function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function round6(n) { const r = Math.round(n * 1e6) / 1e6; return r === 0 ? 0 : r; }
function round3(n) { const r = Math.round(n * 1e3) / 1e3; return r === 0 ? 0 : r; }

/** 12 muc cua cua so Controller Settings (de integrator ve tab/panel). */
export const CONTROLLER_SETTINGS_ITEMS = Object.freeze([
  { id: 'selectable', title: 'Selectable State', desc: 'Bật/tắt chọn được từng controller; controller không chọn được thì selectable:false (integrator mờ đi + chặn chọn).' },
  { id: 'transform-lock', title: 'Transform Lock', desc: 'Khóa/mở toàn bộ transform (vị trí + xoay + scale); thử đổi trên controller đã khóa trả lỗi "đã khóa" + giữ nguyên giá trị.' },
  { id: 'rotation-lock', title: 'Rotation Lock', desc: 'Khóa/mở riêng rotation từng trục X/Y/Z; đo góc trước/sau khi thử xoay trục đã khóa (= 0 đổi).' },
  { id: 'scale-lock', title: 'Scale Lock', desc: 'Khóa/mở riêng scale từng trục X/Y/Z; đo scale trước/sau khi thử đổi (= không đổi khi khóa).' },
  { id: 'custom-attributes', title: 'Custom Attributes', desc: 'Thêm/sửa/xóa attribute tùy chỉnh (số/chuỗi/bật-tắt); attribute áp được vào pose thật (vd độ mở bàn tay → góc ngón).' },
  { id: 'control-groups', title: 'Control Groups', desc: 'Gom controller thành nhóm: tạo nhóm, thêm/bớt, chọn cả nhóm 1 bấm, ẩn/hiện cả nhóm.' },
  { id: 'control-layers', title: 'Control Layers', desc: 'Lớp controller: tạo lớp, gán, bật/tắt, khóa; lớp tắt thì controller trong lớp visible:false + không chọn được.' },
  { id: 'parent-space', title: 'Parent Space', desc: 'Đặt không gian cha cho controller từ danh sách; giữ nguyên vị trí thế giới (sai số ~0).' },
  { id: 'world-space', title: 'World Space', desc: 'Chuyển controller sang world space (giữ nguyên vị trí thế giới); chuyển về trả đúng space cũ.' },
  { id: 'local-space', title: 'Local Space', desc: 'Chuyển controller sang local space (đo vị trí theo local); chuyển về trả đúng space cũ.' },
  { id: 'naming', title: 'Controller Naming', desc: 'Đổi tên theo quy ước (prefix/suffix, trái/phải); kiểm trùng tên, tự sửa thành tên không trùng.' },
  { id: 'mirroring', title: 'Controller Mirroring', desc: 'Mirror controller sang phía đối diện (tạo controller đối xứng + mirror pose/attribute); đo sai số đối xứng (độ/mm), liệt kê controller không mirror được + lý do.' },
]);

export const WINDOW_SPEC_100 = Object.freeze({
  id: 'controller-settings',
  title: 'Controller Settings / Cài đặt Controller',
  tab: 'RIGA 2.3',
  items: CONTROLLER_SETTINGS_ITEMS,
  inputs: ['state {controllers[], groups[], layers[], selection[]} hoac controller don', 'pose {bone: {rotDeg, pos?, scale?}} (muc 5/12)'],
  outputs: ['state moi (khong mutate input)', 'ket qua {ok, before, after, errorMm/angleDeg, blocked[], reason}'],
  criterion: 'Khoa thi doi khong duoc (gi tri giu nguyen + bao "da khoa"); doi space giu nguyen vi tri the gioi (sai so < 0,001 mm); mirror doi xung sai so ~0',
});

export const AXES = Object.freeze(['X', 'Y', 'Z']);
export const AXIS_INDEX = Object.freeze({ X: 0, Y: 1, Z: 2 });
export const CONTROLLER_ROLES = Object.freeze(['control', 'mechanism', 'master', 'deform', 'helper']);

// --- Toan Euler <-> ma tran (XYZ, do; cung quy uoc module 02/88) --------------

function eulerToMat(e) {
  const [x, y, z] = e.map((d) => (d * Math.PI) / 180);
  const cx = Math.cos(x), sx = Math.sin(x);
  const cy = Math.cos(y), sy = Math.sin(y);
  const cz = Math.cos(z), sz = Math.sin(z);
  return [
    [cy * cz, -cy * sz, sy],
    [cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy],
    [sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy],
  ];
}
function matToEuler(m) {
  const sy = clamp(m[0][2], -1, 1);
  const y = Math.asin(sy);
  let x, z;
  if (Math.abs(sy) < 0.999999) {
    x = Math.atan2(-m[1][2], m[2][2]);
    z = Math.atan2(-m[0][1], m[0][0]);
  } else {
    z = 0;
    x = Math.atan2(m[1][0], m[1][1]);
  }
  return [x, y, z].map((r) => round6(wrapDeg((r * 180) / Math.PI)));
}
function matMul3(a, b) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  }
  return out;
}
function matTranspose3(m) {
  return [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
}
function matVec3(m, v) {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ].map(round6);
}
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }

// --- Tao controller / state ---------------------------------------------------

/**
 * createController(opts) => controller moi (object thuan).
 * opts: {id, name, bone?, role='control', side='C', position=[0,0,0],
 *   rotationDeg=[0,0,0], scale=[1,1,1], space='local', parentId=null,
 *   selectable=true, visible=true, shape?, color?}
 * locked mac dinh tat ca false; customAttributes mac dinh {}.
 */
export function createController(opts = {}) {
  if (!opts || typeof opts !== 'object') throw new Error('createController: opts phải là object');
  if (typeof opts.id !== 'string' || !opts.id) throw new Error('createController: id phải là chuỗi không rỗng');
  if (typeof opts.name !== 'string' || !opts.name) throw new Error('createController: name phải là chuỗi không rỗng');
  if (opts.position !== undefined && !isVec3(opts.position)) throw new Error('createController: position phải là [x,y,z]');
  if (opts.rotationDeg !== undefined && !isVec3(opts.rotationDeg)) throw new Error('createController: rotationDeg phải là [rx,ry,rz]');
  if (opts.scale !== undefined && !isVec3(opts.scale)) throw new Error('createController: scale phải là [sx,sy,sz]');
  const role = opts.role ?? 'control';
  if (!CONTROLLER_ROLES.includes(role)) throw new Error(`createController: role phải là một trong: ${CONTROLLER_ROLES.join(', ')}`);
  const side = opts.side ?? 'C';
  if (!['L', 'R', 'C'].includes(side)) throw new Error("createController: side phải là 'L', 'R' hoặc 'C'");
  const space = opts.space ?? 'local';
  if (!['world', 'local'].includes(space)) throw new Error("createController: space phải là 'world' hoặc 'local'");
  return {
    id: opts.id,
    name: opts.name,
    bone: opts.bone ?? null,
    role,
    side,
    position: [...(opts.position ?? [0, 0, 0])],
    rotationDeg: [...(opts.rotationDeg ?? [0, 0, 0])],
    scale: [...(opts.scale ?? [1, 1, 1])],
    space,
    parentId: opts.parentId ?? null,
    spaceMemory: null,
    selectable: opts.selectable ?? true,
    visible: opts.visible ?? true,
    locked: {
      position: [false, false, false],
      rotation: [false, false, false],
      scale: [false, false, false],
    },
    customAttributes: deepCopy(opts.customAttributes ?? {}),
    shape: opts.shape ?? null,
    color: opts.color ?? null,
  };
}

/**
 * createControllerState(controllers, opts={}) => state moi.
 * controllers: mang controller (object thuan, se duoc chuan hoa qua
 *   createController neu thieu truong). State luu `defaults` = snapshot
 *   sau khoi tao de resetToDefaults() khoi phuc dung trang thai ban dau.
 * opts: {name?} ten bo cai dat.
 */
export function createControllerState(controllers = [], opts = {}) {
  if (!Array.isArray(controllers)) throw new Error('createControllerState: controllers phải là mảng');
  const seen = new Set();
  const ctrls = controllers.map((c) => {
    const ctrl = c.spaceMemory !== undefined && c.locked !== undefined
      ? deepCopy(c)
      : createController(c);
    if (seen.has(ctrl.id)) throw new Error(`createControllerState: trùng id controller '${ctrl.id}'`);
    seen.add(ctrl.id);
    return ctrl;
  });
  const state = {
    name: opts.name ?? 'ControllerSettings',
    version: 1,
    controllers: ctrls,
    groups: [],
    layers: [],
    selection: [],
    defaults: null,
  };
  state.defaults = {
    controllers: deepCopy(ctrls),
    groups: [],
    layers: [],
    selection: [],
  };
  return state;
}

function validateState(state) {
  if (!state || !Array.isArray(state.controllers)) {
    throw new Error('state cần controllers[] (tạo bằng createControllerState)');
  }
}
function cloneState(state) {
  validateState(state);
  const out = deepCopy(state);
  return out;
}

/** findController(state, nameOrId) => controller (ban copy) hoac null. Tim theo id truoc, roi theo name. */
export function findController(state, nameOrId) {
  validateState(state);
  if (typeof nameOrId !== 'string' || !nameOrId) return null;
  const byId = state.controllers.find((c) => c.id === nameOrId);
  if (byId) return deepCopy(byId);
  const byName = state.controllers.find((c) => c.name === nameOrId);
  return byName ? deepCopy(byName) : null;
}

/** listControllers(state, filter?) => mang controller (ban copy). filter: {role?, side?, selectable?, visible?, groupId?, layerId?} */
export function listControllers(state, filter = {}) {
  validateState(state);
  return state.controllers
    .filter((c) => (filter.role === undefined || c.role === filter.role)
      && (filter.side === undefined || c.side === filter.side)
      && (filter.selectable === undefined || c.selectable === filter.selectable)
      && (filter.visible === undefined || isControllerVisible(state, c) === filter.visible)
      && (filter.groupId === undefined || groupOf(state, c.id) === filter.groupId)
      && (filter.layerId === undefined || layerOf(state, c.id) === filter.layerId))
    .map((c) => deepCopy(c));
}

function groupOf(state, ctrlId) {
  const g = (state.groups || []).find((gr) => (gr.controllerIds || []).includes(ctrlId));
  return g ? g.id : null;
}
function layerOf(state, ctrlId) {
  const l = (state.layers || []).find((ly) => (ly.controllerIds || []).includes(ctrlId));
  return l ? l.id : null;
}

// --- 1. Selectable State ------------------------------------------------------

/** isControllerVisible(state, ctrl) => false neu nhom an hoac lop tat; nguoc lai theo ctrl.visible. */
export function isControllerVisible(state, ctrl) {
  validateState(state);
  const c = typeof ctrl === 'string' ? state.controllers.find((x) => x.id === ctrl || x.name === ctrl) : ctrl;
  if (!c) throw new Error('isControllerVisible: không tìm thấy controller');
  if (!c.visible) return false;
  const g = (state.groups || []).find((gr) => (gr.controllerIds || []).includes(c.id));
  if (g && g.visible === false) return false;
  const l = (state.layers || []).find((ly) => (ly.controllerIds || []).includes(c.id));
  if (l && l.enabled === false) return false;
  return true;
}

/** isSelectable(state, ctrl) => false neu co selectable=false, an, lop tat, lop khoa, nhom an. */
export function isSelectable(state, ctrl) {
  validateState(state);
  const c = typeof ctrl === 'string' ? state.controllers.find((x) => x.id === ctrl || x.name === ctrl) : ctrl;
  if (!c) throw new Error('isSelectable: không tìm thấy controller');
  if (!c.selectable) return false;
  if (!isControllerVisible(state, c)) return false;
  const l = (state.layers || []).find((ly) => (ly.controllerIds || []).includes(c.id));
  if (l && l.locked) return false;
  return true;
}

/**
 * setSelectable(state, nameOrId, selectable) => {state, controller, selectable}
 * Khong mutate input. Toggle theo controller da chon / tat ca: dung
 * setSelectableAll(state, selectable).
 */
export function setSelectable(state, nameOrId, selectable) {
  validateState(state);
  if (typeof selectable !== 'boolean') throw new Error('setSelectable: selectable phải là boolean');
  const out = cloneState(state);
  const c = out.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`setSelectable: không có controller '${nameOrId}'`);
  c.selectable = selectable;
  return { state: out, controller: deepCopy(c), selectable };
}

/** toggleSelectable(state, nameOrId) => {state, controller, selectable} (dao co). */
export function toggleSelectable(state, nameOrId) {
  validateState(state);
  const cur = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!cur) throw new Error(`toggleSelectable: không có controller '${nameOrId}'`);
  return setSelectable(state, nameOrId, !cur.selectable);
}

/** setSelectableAll(state, selectable) => {state, changed} — bat/tat chon duoc cho TAT CA controller. */
export function setSelectableAll(state, selectable) {
  validateState(state);
  if (typeof selectable !== 'boolean') throw new Error('setSelectableAll: selectable phải là boolean');
  const out = cloneState(state);
  let changed = 0;
  for (const c of out.controllers) {
    if (c.selectable !== selectable) { c.selectable = selectable; changed++; }
  }
  return { state: out, changed, selectable };
}

/**
 * selectController(state, nameOrId) => {ok, state, selected:[id], reason?}
 * Chon 1 controller: chi chon duoc neu isSelectable=true; khong chon duoc
 * thi ok:false + reason ro rang, selection giu nguyen (integrator mo di
 * tren viewport + chan chon dua tren co nay).
 */
export function selectController(state, nameOrId) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) return { ok: false, state: cloneState(state), selected: [...(state.selection || [])], reason: `không có controller '${nameOrId}'` };
  if (!isSelectable(state, c)) {
    const why = !c.selectable ? 'selectable=false (đã tắt chọn)'
      : !isControllerVisible(state, c) ? 'đang ẩn (nhóm/lớp tắt hoặc visible=false)'
      : 'lớp đang khóa';
    return { ok: false, state: cloneState(state), selected: [...(state.selection || [])], reason: `controller '${c.name}' không chọn được: ${why}` };
  }
  const out = cloneState(state);
  out.selection = [c.id];
  return { ok: true, state: out, selected: [c.id], reason: null };
}

/** getSelectedControllers(state) => mang controller dang duoc chon (ban copy). */
export function getSelectedControllers(state) {
  validateState(state);
  const sel = new Set(state.selection || []);
  return state.controllers.filter((c) => sel.has(c.id)).map((c) => deepCopy(c));
}

// --- 2/3/4. Transform / Rotation / Scale Lock --------------------------------

/** setTransformLock(state, nameOrId, locked, axes?) — khoa/mở TOAN BO transform (position+rotation+scale). axes: {position?:[bool...], rotation?:[...], scale?:[...]} de khoa rieng. */
export function setTransformLock(state, nameOrId, locked, axes = null) {
  validateState(state);
  if (typeof locked !== 'boolean') throw new Error('setTransformLock: locked phải là boolean');
  const out = cloneState(state);
  const c = out.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`setTransformLock: không có controller '${nameOrId}'`);
  const fill = (arr) => (Array.isArray(arr) && arr.length === 3 ? arr.map((v) => !!v) : [locked, locked, locked]);
  c.locked.position = fill(axes?.position);
  c.locked.rotation = fill(axes?.rotation);
  c.locked.scale = fill(axes?.scale);
  return { state: out, controller: deepCopy(c), locked };
}

/** lockRotationAxis(state, nameOrId, axis 'X'|'Y'|'Z', locked=true) — khoa/mở RIENG 1 truc xoay. */
export function lockRotationAxis(state, nameOrId, axis, locked = true) {
  return lockAxis(state, nameOrId, 'rotation', axis, locked);
}
/** lockScaleAxis(state, nameOrId, axis, locked=true) — khoa/mở RIENG 1 truc scale. */
export function lockScaleAxis(state, nameOrId, axis, locked = true) {
  return lockAxis(state, nameOrId, 'scale', axis, locked);
}
/** lockPositionAxis(state, nameOrId, axis, locked=true) — khoa/mở RIENG 1 truc vi tri. */
export function lockPositionAxis(state, nameOrId, axis, locked = true) {
  return lockAxis(state, nameOrId, 'position', axis, locked);
}
function lockAxis(state, nameOrId, kind, axis, locked) {
  validateState(state);
  if (!['position', 'rotation', 'scale'].includes(kind)) throw new Error('lockAxis: kind phải là position/rotation/scale');
  if (AXIS_INDEX[axis] === undefined) throw new Error("lockAxis: axis phải là 'X', 'Y' hoặc 'Z'");
  if (typeof locked !== 'boolean') throw new Error('lockAxis: locked phải là boolean');
  const out = cloneState(state);
  const c = out.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`lockAxis: không có controller '${nameOrId}'`);
  c.locked[kind][AXIS_INDEX[axis]] = locked;
  return { state: out, controller: deepCopy(c), kind, axis, locked };
}

/** isTransformLocked(state, nameOrId) => {position:[bool...], rotation:[...], scale:[...], all, any} */
export function isTransformLocked(state, nameOrId) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`isTransformLocked: không có controller '${nameOrId}'`);
  const all = [...c.locked.position, ...c.locked.rotation, ...c.locked.scale];
  return {
    position: [...c.locked.position],
    rotation: [...c.locked.rotation],
    scale: [...c.locked.scale],
    all: all.every(Boolean),
    any: all.some(Boolean),
  };
}

/** measureTransformDelta(before, after) => {positionMm, rotationDeg, scaleDelta, changedAxes} — do truoc/sau. */
export function measureTransformDelta(before, after) {
  if (!before || !after) throw new Error('measureTransformDelta: cần before và after');
  const posMm = Math.hypot(
    after.position[0] - before.position[0],
    after.position[1] - before.position[1],
    after.position[2] - before.position[2],
  ) * 1000;
  const rotDeg = Math.max(
    Math.abs(after.rotationDeg[0] - before.rotationDeg[0]),
    Math.abs(after.rotationDeg[1] - before.rotationDeg[1]),
    Math.abs(after.rotationDeg[2] - before.rotationDeg[2]),
  );
  const scaleDelta = Math.max(
    Math.abs(after.scale[0] - before.scale[0]),
    Math.abs(after.scale[1] - before.scale[1]),
    Math.abs(after.scale[2] - before.scale[2]),
  );
  const changedAxes = { position: [], rotation: [], scale: [] };
  for (let i = 0; i < 3; i++) {
    if (after.position[i] !== before.position[i]) changedAxes.position.push(AXES[i]);
    if (after.rotationDeg[i] !== before.rotationDeg[i]) changedAxes.rotation.push(AXES[i]);
    if (after.scale[i] !== before.scale[i]) changedAxes.scale.push(AXES[i]);
  }
  return {
    positionMm: round6(posMm),
    rotationDeg: round6(rotDeg),
    scaleDelta: round6(scaleDelta),
    changedAxes,
  };
}

/**
 * tryApplyTransform(state, nameOrId, patch) => {ok, error?, applied, blocked, controller, before, after, delta}
 * patch: {position?:[x,y,z]|null, rotationDeg?:[rx,ry,rz]|null, scale?:[sx,sy,sz]|null}
 *   — chi ap cac truc KHONG khoa; truc khoa giu nguyen gia tri cu.
 *   — neu khong ap duoc truc nao (tat ca truc yeu cau deu khoa):
 *     ok:false, error chua "đã khóa". Neu ap duoc 1 phan: ok:true + blocked liet ke truc khoa.
 * Khong mutate input.
 */
export function tryApplyTransform(state, nameOrId, patch = {}) {
  validateState(state);
  if (!patch || typeof patch !== 'object') throw new Error('tryApplyTransform: patch phải là object');
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`tryApplyTransform: không có controller '${nameOrId}'`);
  const before = deepCopy(c);
  const out = cloneState(state);
  const target = out.controllers.find((x) => x.id === c.id);
  const applied = { position: [], rotation: [], scale: [] };
  const blocked = { position: [], rotation: [], scale: [] };
  const kinds = [
    { key: 'position', field: 'position' },
    { key: 'rotationDeg', field: 'rotation' },
    { key: 'scale', field: 'scale' },
  ];
  for (const { key, field } of kinds) {
    const values = patch[key];
    if (values === undefined || values === null) continue;
    if (!isVec3(values)) throw new Error(`tryApplyTransform: ${key} phải là [x,y,z] số hữu hạn`);
    for (let i = 0; i < 3; i++) {
      if (target.locked[field][i]) {
        blocked[field].push(AXES[i]);
      } else if (target[key][i] !== values[i]) {
        // Chi dem la "ap dung" khi gia tri that su doi: patch vec3 day du
        // luon gui ca truc khong doi — dem chung se lam truc khoa duy nhat
        // trong patch van tra ok:true (sai).
        target[key][i] = values[i];
        applied[field].push(AXES[i]);
      }
    }
  }
  const after = deepCopy(target);
  const delta = measureTransformDelta(before, after);
  const totalApplied = applied.position.length + applied.rotation.length + applied.scale.length;
  const totalBlocked = blocked.position.length + blocked.rotation.length + blocked.scale.length;
  if (totalApplied === 0 && totalBlocked > 0) {
    return {
      ok: false,
      error: `controller '${c.name}' đã khóa: không đổi được ${describeBlocked(blocked)}`,
      applied, blocked, controller: deepCopy(after), before, after: deepCopy(after), delta, state: out,
    };
  }
  if (totalApplied === 0 && totalBlocked === 0) {
    return { ok: true, error: null, applied, blocked, controller: deepCopy(after), before, after: deepCopy(after), delta, state: out, note: 'patch rỗng — không đổi gì' };
  }
  return { ok: true, error: null, applied, blocked, controller: deepCopy(after), before, after: deepCopy(after), delta, state: out };
}
function describeBlocked(blocked) {
  const parts = [];
  for (const [kind, axes] of Object.entries(blocked)) {
    if (axes.length) parts.push(`${kind} ${axes.join('/')}`);
  }
  return parts.join(', ') || 'transform';
}

/** tryMove(state, id, position) — doi vi tri (tuan thu khoa position tung truc). */
export function tryMove(state, nameOrId, position) {
  return tryApplyTransform(state, nameOrId, { position });
}
/** tryRotate(state, id, rotationDeg) — doi xoay (tuan thu khoa rotation tung truc). */
export function tryRotate(state, nameOrId, rotationDeg) {
  return tryApplyTransform(state, nameOrId, { rotationDeg });
}
/** tryRotateAxis(state, id, axis, deg) — xoay them `deg` quanh 1 truc (do truoc/sau = deg neu khong khoa, = 0 neu khoa). */
export function tryRotateAxis(state, nameOrId, axis, deg) {
  validateState(state);
  if (AXIS_INDEX[axis] === undefined) throw new Error("tryRotateAxis: axis phải là 'X', 'Y' hoặc 'Z'");
  if (!isNum(deg)) throw new Error('tryRotateAxis: deg phải là số hữu hạn');
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`tryRotateAxis: không có controller '${nameOrId}'`);
  const next = [...c.rotationDeg];
  next[AXIS_INDEX[axis]] = wrapDeg(next[AXIS_INDEX[axis]] + deg);
  return tryApplyTransform(state, nameOrId, { rotationDeg: next });
}
/** tryScale(state, id, scale) — doi scale (tuan thu khoa scale tung truc). */
export function tryScale(state, nameOrId, scale) {
  return tryApplyTransform(state, nameOrId, { scale });
}
/** tryScaleAxis(state, id, axis, value) — doi scale 1 truc. */
export function tryScaleAxis(state, nameOrId, axis, value) {
  validateState(state);
  if (AXIS_INDEX[axis] === undefined) throw new Error("tryScaleAxis: axis phải là 'X', 'Y' hoặc 'Z'");
  if (!isNum(value)) throw new Error('tryScaleAxis: value phải là số hữu hạn');
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`tryScaleAxis: không có controller '${nameOrId}'`);
  const next = [...c.scale];
  next[AXIS_INDEX[axis]] = value;
  return tryApplyTransform(state, nameOrId, { scale: next });
}

// --- 5. Custom Attributes ------------------------------------------------------

export const ATTRIBUTE_TYPES = Object.freeze(['number', 'string', 'boolean']);

function validateAttributeValue(attr) {
  if (!attr || typeof attr !== 'object') throw new Error('attribute phải là object');
  if (typeof attr.name !== 'string' || !attr.name) throw new Error('attribute cần name (chuỗi không rỗng)');
  if (!ATTRIBUTE_TYPES.includes(attr.type)) throw new Error(`attribute type phải là một trong: ${ATTRIBUTE_TYPES.join(', ')}`);
  if (attr.type === 'number' && !isNum(attr.value)) throw new Error(`attribute '${attr.name}' kiểu number cần value là số hữu hạn`);
  if (attr.type === 'string' && typeof attr.value !== 'string') throw new Error(`attribute '${attr.name}' kiểu string cần value là chuỗi`);
  if (attr.type === 'boolean' && typeof attr.value !== 'boolean') throw new Error(`attribute '${attr.name}' kiểu boolean cần value là boolean`);
  if (attr.type === 'number') {
    if (attr.min !== undefined && !isNum(attr.min)) throw new Error(`attribute '${attr.name}': min phải là số`);
    if (attr.max !== undefined && !isNum(attr.max)) throw new Error(`attribute '${attr.name}': max phải là số`);
    if (isNum(attr.min) && isNum(attr.max) && attr.min > attr.max) throw new Error(`attribute '${attr.name}': min > max`);
  }
}

/**
 * addCustomAttribute(state, nameOrId, attr) => {state, attribute}
 * attr: {name, type:'number'|'string'|'boolean', value, min?, max?, default?}
 * So kẹp vào [min,max] (ghi ro clamped:true neu bi kẹp). Trung ten -> throw.
 */
export function addCustomAttribute(state, nameOrId, attr) {
  validateState(state);
  validateAttributeValue(attr);
  const out = cloneState(state);
  const c = out.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`addCustomAttribute: không có controller '${nameOrId}'`);
  if (c.customAttributes[attr.name]) throw new Error(`addCustomAttribute: controller '${c.name}' đã có attribute '${attr.name}' (dùng setCustomAttribute để sửa)`);
  const stored = { ...deepCopy(attr), default: attr.default !== undefined ? attr.default : deepCopy(attr.value) };
  let clamped = false;
  if (stored.type === 'number' && isNum(stored.min) && isNum(stored.max)) {
    const v = clamp(stored.value, stored.min, stored.max);
    clamped = v !== stored.value;
    stored.value = v;
  }
  c.customAttributes[stored.name] = stored;
  return { state: out, attribute: deepCopy(stored), clamped };
}

/** setCustomAttribute(state, nameOrId, attrName, value) => {state, attribute, clamped} — sua gia tri (kieu + min/max van tuan thu). */
export function setCustomAttribute(state, nameOrId, attrName, value) {
  validateState(state);
  const out = cloneState(state);
  const c = out.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`setCustomAttribute: không có controller '${nameOrId}'`);
  const attr = c.customAttributes[attrName];
  if (!attr) throw new Error(`setCustomAttribute: controller '${c.name}' không có attribute '${attrName}'`);
  const next = { ...deepCopy(attr), value };
  validateAttributeValue(next);
  let clamped = false;
  if (next.type === 'number' && isNum(next.min) && isNum(next.max)) {
    const v = clamp(next.value, next.min, next.max);
    clamped = v !== next.value;
    next.value = v;
  }
  c.customAttributes[attrName] = next;
  return { state: out, attribute: deepCopy(next), clamped };
}

/** removeCustomAttribute(state, nameOrId, attrName) => {state, removed} */
export function removeCustomAttribute(state, nameOrId, attrName) {
  validateState(state);
  const out = cloneState(state);
  const c = out.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`removeCustomAttribute: không có controller '${nameOrId}'`);
  if (!c.customAttributes[attrName]) throw new Error(`removeCustomAttribute: controller '${c.name}' không có attribute '${attrName}'`);
  delete c.customAttributes[attrName];
  return { state: out, removed: attrName };
}

/** getCustomAttribute(state, nameOrId, attrName) => attribute (ban copy) hoac null. */
export function getCustomAttribute(state, nameOrId, attrName) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`getCustomAttribute: không có controller '${nameOrId}'`);
  return c.customAttributes[attrName] ? deepCopy(c.customAttributes[attrName]) : null;
}

/** listCustomAttributes(state, nameOrId) => mang attribute (ban copy). */
export function listCustomAttributes(state, nameOrId) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`listCustomAttributes: không có controller '${nameOrId}'`);
  return Object.values(c.customAttributes).map((a) => deepCopy(a));
}

/**
 * applyHandOpenAttribute(pose, side, openValue) => {pose, fingerAnglesDeg, changedBones}
 * Dung lai fingerCurl module 32: open 1 = tay mo het (goc ngon 0°),
 * open 0 = nam chat (goc ngon 90°); goc = (1 - open) * 90.
 * pose: {boneName: {rotDeg}} — chi doi rotDeg[2] cua dot ngon (khong phai tip).
 */
export function applyHandOpenAttribute(pose, side, openValue) {
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) throw new Error('applyHandOpenAttribute: pose phải là object {bone: {rotDeg}}');
  if (!['L', 'R'].includes(side)) throw new Error("applyHandOpenAttribute: side phải là 'L' hoặc 'R'");
  if (!isNum(openValue) || openValue < 0 || openValue > 1) throw new Error('applyHandOpenAttribute: openValue phải là số 0..1');
  const curlDeg = round6((1 - openValue) * 90);
  const out = fingerCurl(pose, side, curlDeg);
  const fingerAnglesDeg = {};
  for (const f of FINGERS) {
    const seg = FINGER_SEGMENTS[f][0];
    const bone = `${f}${seg[0].toUpperCase() + seg.slice(1)}_${side}`;
    fingerAnglesDeg[f] = out[bone] && isVec3(out[bone].rotDeg) ? round6(out[bone].rotDeg[2]) : null;
  }
  const changedBones = Object.keys(out).filter((b) => JSON.stringify(out[b]) !== JSON.stringify(pose[b]));
  return { pose: out, fingerAnglesDeg, curlDeg, changedBones };
}

/**
 * applyControllerAttributeToHandPose(state, nameOrId, attrName, pose, side)
 *   => {pose, appliedValue, fingerAnglesDeg, curlDeg, changedBones, attribute}
 * Doc gia tri attribute number 0..1 tu controller roi ap vao pose tay.
 * Mac dinh attrName='handOpen'. Attribute khong phai number 0..1 -> throw.
 */
export function applyControllerAttributeToHandPose(state, nameOrId, attrName = 'handOpen', pose, side = 'L') {
  validateState(state);
  const attr = getCustomAttribute(state, nameOrId, attrName);
  if (!attr) throw new Error(`applyControllerAttributeToHandPose: controller '${nameOrId}' không có attribute '${attrName}'`);
  if (attr.type !== 'number') throw new Error(`applyControllerAttributeToHandPose: attribute '${attrName}' phải kiểu number (đang ${attr.type})`);
  if (attr.value < 0 || attr.value > 1) throw new Error(`applyControllerAttributeToHandPose: attribute '${attrName}' = ${attr.value} ngoài 0..1`);
  const r = applyHandOpenAttribute(pose, side, attr.value);
  return { ...r, appliedValue: attr.value, attribute: deepCopy(attr) };
}

// --- 6. Control Groups ---------------------------------------------------------

/** createGroup(state, name, controllerIds=[]) => {state, group} */
export function createGroup(state, name, controllerIds = []) {
  validateState(state);
  if (typeof name !== 'string' || !name) throw new Error('createGroup: name phải là chuỗi không rỗng');
  if (!Array.isArray(controllerIds)) throw new Error('createGroup: controllerIds phải là mảng');
  const out = cloneState(state);
  if (out.groups.some((g) => g.name === name)) throw new Error(`createGroup: đã có nhóm tên '${name}'`);
  const ids = [];
  for (const id of controllerIds) {
    const c = out.controllers.find((x) => x.id === id || x.name === id);
    if (!c) throw new Error(`createGroup: không có controller '${id}'`);
    if (!ids.includes(c.id)) ids.push(c.id);
  }
  const group = { id: `group_${out.groups.length + 1}_${name.replace(/[^A-Za-z0-9_]/g, '_')}`, name, controllerIds: ids, visible: true };
  out.groups.push(group);
  return { state: out, group: deepCopy(group) };
}

/** addControllerToGroup(state, groupId, ctrlId) => {state, group} */
export function addControllerToGroup(state, groupId, ctrlId) {
  validateState(state);
  const out = cloneState(state);
  const g = out.groups.find((x) => x.id === groupId || x.name === groupId);
  if (!g) throw new Error(`addControllerToGroup: không có nhóm '${groupId}'`);
  const c = out.controllers.find((x) => x.id === ctrlId || x.name === ctrlId);
  if (!c) throw new Error(`addControllerToGroup: không có controller '${ctrlId}'`);
  if (!g.controllerIds.includes(c.id)) g.controllerIds.push(c.id);
  return { state: out, group: deepCopy(g) };
}

/** removeControllerFromGroup(state, groupId, ctrlId) => {state, group, removed} */
export function removeControllerFromGroup(state, groupId, ctrlId) {
  validateState(state);
  const out = cloneState(state);
  const g = out.groups.find((x) => x.id === groupId || x.name === groupId);
  if (!g) throw new Error(`removeControllerFromGroup: không có nhóm '${groupId}'`);
  const c = out.controllers.find((x) => x.id === ctrlId || x.name === ctrlId);
  if (!c) throw new Error(`removeControllerFromGroup: không có controller '${ctrlId}'`);
  const before = g.controllerIds.length;
  g.controllerIds = g.controllerIds.filter((id) => id !== c.id);
  return { state: out, group: deepCopy(g), removed: before - g.controllerIds.length };
}

/**
 * selectGroup(state, groupId) => {ok, state, selected:[id], reason?}
 * Chon ca nhom 1 bam: chi chon cac controller chon duoc (isSelectable);
 * tra danh sach da chon + so bi bo qua (an/khoa) neu co.
 */
export function selectGroup(state, groupId) {
  validateState(state);
  const g = state.groups.find((x) => x.id === groupId || x.name === groupId);
  if (!g) return { ok: false, state: cloneState(state), selected: [], skipped: [], reason: `không có nhóm '${groupId}'` };
  const selected = [];
  const skipped = [];
  for (const id of g.controllerIds) {
    const c = state.controllers.find((x) => x.id === id);
    if (!c) { skipped.push({ id, reason: 'controller không còn trong state' }); continue; }
    if (isSelectable(state, c)) selected.push(c.id);
    else skipped.push({ id: c.id, name: c.name, reason: 'không chọn được (ẩn/khóa/selectable=false)' });
  }
  if (!selected.length) {
    return { ok: false, state: cloneState(state), selected: [], skipped, reason: `nhóm '${g.name}' không có controller nào chọn được` };
  }
  const out = cloneState(state);
  out.selection = selected;
  return { ok: true, state: out, selected, skipped, reason: null };
}

/** setGroupVisible(state, groupId, visible) => {state, group, affected:[id]} — an/hien ca nhom. */
export function setGroupVisible(state, groupId, visible) {
  validateState(state);
  if (typeof visible !== 'boolean') throw new Error('setGroupVisible: visible phải là boolean');
  const out = cloneState(state);
  const g = out.groups.find((x) => x.id === groupId || x.name === groupId);
  if (!g) throw new Error(`setGroupVisible: không có nhóm '${groupId}'`);
  g.visible = visible;
  for (const id of g.controllerIds) {
    const c = out.controllers.find((x) => x.id === id);
    if (c) c.visible = visible;
  }
  return { state: out, group: deepCopy(g), affected: [...g.controllerIds] };
}

/** deleteGroup(state, groupId) => {state, deleted} — xoa nhom, controller giu nguyen. */
export function deleteGroup(state, groupId) {
  validateState(state);
  const out = cloneState(state);
  const idx = out.groups.findIndex((x) => x.id === groupId || x.name === groupId);
  if (idx < 0) throw new Error(`deleteGroup: không có nhóm '${groupId}'`);
  const [deleted] = out.groups.splice(idx, 1);
  return { state: out, deleted: deepCopy(deleted) };
}

// --- 7. Control Layers ---------------------------------------------------------

/** createLayer(state, name, controllerIds=[], opts={}) => {state, layer} — opts: {enabled=true, locked=false} */
export function createLayer(state, name, controllerIds = [], opts = {}) {
  validateState(state);
  if (typeof name !== 'string' || !name) throw new Error('createLayer: name phải là chuỗi không rỗng');
  if (!Array.isArray(controllerIds)) throw new Error('createLayer: controllerIds phải là mảng');
  const out = cloneState(state);
  if (out.layers.some((l) => l.name === name)) throw new Error(`createLayer: đã có lớp tên '${name}'`);
  const ids = [];
  for (const id of controllerIds) {
    const c = out.controllers.find((x) => x.id === id || x.name === id);
    if (!c) throw new Error(`createLayer: không có controller '${id}'`);
    if (!ids.includes(c.id)) ids.push(c.id);
  }
  const layer = {
    id: `layer_${out.layers.length + 1}_${name.replace(/[^A-Za-z0-9_]/g, '_')}`,
    name,
    controllerIds: ids,
    enabled: opts.enabled ?? true,
    locked: opts.locked ?? false,
  };
  out.layers.push(layer);
  return { state: out, layer: deepCopy(layer) };
}

/** assignControllerToLayer(state, layerId, ctrlId) => {state, layer} */
export function assignControllerToLayer(state, layerId, ctrlId) {
  validateState(state);
  const out = cloneState(state);
  const l = out.layers.find((x) => x.id === layerId || x.name === layerId);
  if (!l) throw new Error(`assignControllerToLayer: không có lớp '${layerId}'`);
  const c = out.controllers.find((x) => x.id === ctrlId || x.name === ctrlId);
  if (!c) throw new Error(`assignControllerToLayer: không có controller '${ctrlId}'`);
  // 1 controller chi o 1 lop: go khoi lop cu truoc.
  for (const other of out.layers) {
    if (other !== l) other.controllerIds = other.controllerIds.filter((id) => id !== c.id);
  }
  if (!l.controllerIds.includes(c.id)) l.controllerIds.push(c.id);
  return { state: out, layer: deepCopy(l) };
}

/**
 * setLayerEnabled(state, layerId, enabled) => {state, layer, affected}
 * Lop tat thi controller trong lop visible:false + khong chon duoc
 * (isControllerVisible / isSelectable doc co nay).
 */
export function setLayerEnabled(state, layerId, enabled) {
  validateState(state);
  if (typeof enabled !== 'boolean') throw new Error('setLayerEnabled: enabled phải là boolean');
  const out = cloneState(state);
  const l = out.layers.find((x) => x.id === layerId || x.name === layerId);
  if (!l) throw new Error(`setLayerEnabled: không có lớp '${layerId}'`);
  l.enabled = enabled;
  const affected = [];
  for (const id of l.controllerIds) {
    const c = out.controllers.find((x) => x.id === id);
    if (c) {
      c.visible = enabled;
      affected.push({ id: c.id, name: c.name, visible: c.visible, selectable: isSelectable(out, c) });
    }
  }
  return { state: out, layer: deepCopy(l), affected };
}

/** setLayerLocked(state, layerId, locked) => {state, layer} — lop khoa thi controller trong lop khong chon duoc. */
export function setLayerLocked(state, layerId, locked) {
  validateState(state);
  if (typeof locked !== 'boolean') throw new Error('setLayerLocked: locked phải là boolean');
  const out = cloneState(state);
  const l = out.layers.find((x) => x.id === layerId || x.name === layerId);
  if (!l) throw new Error(`setLayerLocked: không có lớp '${layerId}'`);
  l.locked = locked;
  return { state: out, layer: deepCopy(l) };
}

/** layerStatus(state, layerId) => {layer, controllers:[{id,name,visible,selectable}], enabled, locked} */
export function layerStatus(state, layerId) {
  validateState(state);
  const l = state.layers.find((x) => x.id === layerId || x.name === layerId);
  if (!l) throw new Error(`layerStatus: không có lớp '${layerId}'`);
  return {
    layer: deepCopy(l),
    enabled: l.enabled,
    locked: l.locked,
    controllers: l.controllerIds.map((id) => {
      const c = state.controllers.find((x) => x.id === id);
      return c
        ? { id: c.id, name: c.name, visible: isControllerVisible(state, c), selectable: isSelectable(state, c) }
        : { id, name: null, visible: false, selectable: false };
    }),
  };
}

// --- 8/9/10. Parent Space / World Space / Local Space ---------------------------

/**
 * computeWorldTransform(state, ctrl) => {position, rotationDeg}
 * Di theo chuoi parentId (chi khi space='local'): worldPos = parentWorldPos
 *   + R_parent * localPos; worldRot = R_parent * R_local.
 * space='world' thi position/rotationDeg chinh la the gioi. Chu trinh parent
 * -> throw loi ro rang. Don vi met / do.
 */
export function computeWorldTransform(state, ctrl) {
  validateState(state);
  const c = typeof ctrl === 'string'
    ? state.controllers.find((x) => x.id === ctrl || x.name === ctrl)
    : ctrl;
  if (!c) throw new Error('computeWorldTransform: không tìm thấy controller');
  if (c.space === 'world') {
    return { position: [...c.position], rotationDeg: [...c.rotationDeg] };
  }
  // local: di chuoi parent tu goc xuong.
  const chain = [];
  const seen = new Set();
  let cur = c;
  while (cur) {
    if (seen.has(cur.id)) throw new Error(`computeWorldTransform: chu trình parent tại '${cur.id}'`);
    seen.add(cur.id);
    chain.unshift(cur);
    if (!cur.parentId) break;
    const parent = state.controllers.find((x) => x.id === cur.parentId);
    if (!parent) throw new Error(`computeWorldTransform: parent '${cur.parentId}' không có trong state`);
    if (parent.space === 'world') { chain.unshift(parent); break; }
    cur = parent;
  }
  let pos = [0, 0, 0];
  let rotMat = eulerToMat([0, 0, 0]);
  for (const node of chain) {
    pos = vecAdd(pos, matVec3(rotMat, node.position));
    rotMat = matMul3(rotMat, eulerToMat(node.rotationDeg));
  }
  return { position: pos.map(round6), rotationDeg: matToEuler(rotMat) };
}

/** descendantsOf(state, id) => tap id con/chau (de loai khoi danh sach parent). */
export function descendantsOf(state, id) {
  validateState(state);
  const out = new Set();
  let frontier = [id];
  while (frontier.length) {
    const next = [];
    for (const c of state.controllers) {
      if (c.parentId && frontier.includes(c.parentId) && !out.has(c.id)) {
        out.add(c.id);
        next.push(c.id);
      }
    }
    frontier = next;
  }
  return [...out];
}

/**
 * listParentSpaces(state, nameOrId) => [{id:'world', label:'World'}, ...controller khac]
 * Loai chinh no + hau due cua no (tranh chu trinh parent).
 */
export function listParentSpaces(state, nameOrId) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`listParentSpaces: không có controller '${nameOrId}'`);
  const banned = new Set([c.id, ...descendantsOf(state, c.id)]);
  const spaces = [{ id: 'world', label: 'World (không cha)' }];
  for (const other of state.controllers) {
    if (!banned.has(other.id)) spaces.push({ id: other.id, label: `${other.name} (${other.id})` });
  }
  return spaces;
}

function localFromWorld(parentWorld, world) {
  const parentRot = eulerToMat(parentWorld.rotationDeg);
  const inv = matTranspose3(parentRot);
  const localPos = matVec3(inv, vecSub(world.position, parentWorld.position));
  const localRot = matToEuler(matMul3(inv, eulerToMat(world.rotationDeg)));
  return { position: localPos, rotationDeg: localRot };
}

/**
 * setParentSpace(state, nameOrId, parentId) => {state, controller, worldBefore, worldAfter, errorMm}
 * parentId: null hoac 'world' = khong cha (goc rig); hoac id controller khac.
 * Giu nguyen vi tri the gioi: tinh lai position/rotationDeg local theo cha moi.
 * Neu controller dang o space='world' thi doi ve 'local' truoc (ghi spaceMemory).
 */
export function setParentSpace(state, nameOrId, parentId) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`setParentSpace: không có controller '${nameOrId}'`);
  const targetParentId = parentId === 'world' ? null : parentId;
  if (targetParentId !== null) {
    const parent = state.controllers.find((x) => x.id === targetParentId);
    if (!parent) throw new Error(`setParentSpace: không có parent '${parentId}'`);
    if (targetParentId === c.id) throw new Error('setParentSpace: controller không thể làm cha của chính nó');
    if (descendantsOf(state, c.id).includes(targetParentId)) {
      throw new Error(`setParentSpace: '${parentId}' là hậu duệ của '${c.name}' — sẽ tạo chu trình`);
    }
  }
  const worldBefore = computeWorldTransform(state, c);
  const out = cloneState(state);
  const target = out.controllers.find((x) => x.id === c.id);
  if (target.space === 'world') {
    target.spaceMemory = { space: 'world', parentId: target.parentId, position: [...target.position], rotationDeg: [...target.rotationDeg] };
    target.space = 'local';
  }
  target.parentId = targetParentId;
  if (targetParentId === null) {
    target.position = [...worldBefore.position];
    target.rotationDeg = [...worldBefore.rotationDeg];
  } else {
    const parentWorld = computeWorldTransform(out, out.controllers.find((x) => x.id === targetParentId));
    const local = localFromWorld(parentWorld, worldBefore);
    target.position = local.position;
    target.rotationDeg = local.rotationDeg;
  }
  const worldAfter = computeWorldTransform(out, target);
  const errorMm = round6(Math.hypot(
    worldAfter.position[0] - worldBefore.position[0],
    worldAfter.position[1] - worldBefore.position[1],
    worldAfter.position[2] - worldBefore.position[2],
  ) * 1000);
  return { state: out, controller: deepCopy(target), worldBefore, worldAfter, errorMm };
}

/**
 * toWorldSpace(state, nameOrId) => {state, controller, previousSpace, worldBefore, worldAfter, errorMm}
 * Chuyen sang world: position/rotationDeg := gia tri the gioi, parentId giu
 * lai trong spaceMemory de toLocalSpace() tra ve dung space cu.
 */
export function toWorldSpace(state, nameOrId) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`toWorldSpace: không có controller '${nameOrId}'`);
  const worldBefore = computeWorldTransform(state, c);
  const out = cloneState(state);
  const target = out.controllers.find((x) => x.id === c.id);
  const previousSpace = { space: target.space, parentId: target.parentId, position: [...target.position], rotationDeg: [...target.rotationDeg] };
  target.spaceMemory = previousSpace;
  target.space = 'world';
  target.position = [...worldBefore.position];
  target.rotationDeg = [...worldBefore.rotationDeg];
  const worldAfter = computeWorldTransform(out, target);
  const errorMm = round6(Math.hypot(
    worldAfter.position[0] - worldBefore.position[0],
    worldAfter.position[1] - worldBefore.position[1],
    worldAfter.position[2] - worldBefore.position[2],
  ) * 1000);
  return { state: out, controller: deepCopy(target), previousSpace: deepCopy(previousSpace), worldBefore, worldAfter, errorMm };
}

/**
 * toLocalSpace(state, nameOrId, parentId?) => {state, controller, previousSpace, worldBefore, worldAfter, errorMm}
 * Chuyen ve local: parent mac dinh = spaceMemory.parentId (space cu truoc
 * khi sang world); neu khong co thi parentId truyen vao, roi null (goc rig).
 * Tra dung space cu (space='local', parentId cu).
 */
export function toLocalSpace(state, nameOrId, parentId = undefined) {
  validateState(state);
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`toLocalSpace: không có controller '${nameOrId}'`);
  const previousSpace = { space: c.space, parentId: c.parentId, position: [...c.position], rotationDeg: [...c.rotationDeg] };
  const restoreParentId = parentId !== undefined
    ? (parentId === 'world' ? null : parentId)
    : (c.spaceMemory ? c.spaceMemory.parentId : c.parentId);
  const worldBefore = computeWorldTransform(state, c);
  const out = cloneState(state);
  const target = out.controllers.find((x) => x.id === c.id);
  target.space = 'local';
  target.parentId = restoreParentId;
  if (restoreParentId === null) {
    target.position = [...worldBefore.position];
    target.rotationDeg = [...worldBefore.rotationDeg];
  } else {
    const parent = out.controllers.find((x) => x.id === restoreParentId);
    if (!parent) throw new Error(`toLocalSpace: không có parent '${restoreParentId}'`);
    if (descendantsOf(out, target.id).includes(restoreParentId)) {
      throw new Error(`toLocalSpace: '${restoreParentId}' là hậu duệ của '${target.name}' — sẽ tạo chu trình`);
    }
    const parentWorld = computeWorldTransform(out, parent);
    const local = localFromWorld(parentWorld, worldBefore);
    target.position = local.position;
    target.rotationDeg = local.rotationDeg;
  }
  target.spaceMemory = null;
  const worldAfter = computeWorldTransform(out, target);
  const errorMm = round6(Math.hypot(
    worldAfter.position[0] - worldBefore.position[0],
    worldAfter.position[1] - worldBefore.position[1],
    worldAfter.position[2] - worldBefore.position[2],
  ) * 1000);
  return { state: out, controller: deepCopy(target), previousSpace: deepCopy(previousSpace), worldBefore, worldAfter, errorMm };
}

// --- 11. Controller Naming -----------------------------------------------------

/**
 * renameController(state, nameOrId, newName) => {ok, state, controller, error?, suggested?}
 * Trung ten voi controller khac -> ok:false + error + suggested (ten khong trung).
 */
export function renameController(state, nameOrId, newName) {
  validateState(state);
  if (typeof newName !== 'string' || !newName) throw new Error('renameController: newName phải là chuỗi không rỗng');
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`renameController: không có controller '${nameOrId}'`);
  const clash = state.controllers.find((x) => x.id !== c.id && x.name === newName);
  if (clash) {
    return {
      ok: false, state: cloneState(state), controller: deepCopy(c),
      error: `trùng tên với controller '${clash.id}' (tên '${newName}' đã có)`,
      suggested: suggestUniqueName(state, newName, c.id),
    };
  }
  const out = cloneState(state);
  const target = out.controllers.find((x) => x.id === c.id);
  target.name = newName;
  return { ok: true, state: out, controller: deepCopy(target), error: null, suggested: null };
}

function suggestUniqueName(state, base, excludeId = null) {
  const names = new Set(state.controllers.filter((c) => c.id !== excludeId).map((c) => c.name));
  if (!names.has(base)) return base;
  let i = 1;
  while (names.has(`${base}_${String(i).padStart(2, '0')}`)) i++;
  return `${base}_${String(i).padStart(2, '0')}`;
}

/**
 * renameWithConvention(state, opts) => {state, renamed:[{id, from, to}]}
 * opts: {prefix?, suffix?, sideSuffix=true, separator='_'}
 *   - prefix: them dau (vd 'CTRL_'); suffix: them cuoi (vd '_anim').
 *   - sideSuffix: doi hau to trai/phai theo side (L->'_L', R->'_R', C-> bo
 *     hau to _L/_R cu neu co). Ten goc co hau to _L/_R cu se duoc thay,
 *     khong cong don.
 */
export function renameWithConvention(state, opts = {}) {
  validateState(state);
  const prefix = opts.prefix ?? '';
  const suffix = opts.suffix ?? '';
  const sideSuffix = opts.sideSuffix ?? true;
  const out = cloneState(state);
  const renamed = [];
  for (const c of out.controllers) {
    let base = c.name;
    // Bo prefix/suffix cu trung voi prefix/suffix moi (tranh cong don khi chay 2 lan).
    if (prefix && base.startsWith(prefix)) base = base.slice(prefix.length);
    if (suffix && base.endsWith(suffix)) base = base.slice(0, -suffix.length);
    if (sideSuffix) {
      base = base.replace(/(_L|_R|\.L|\.R|-L|-R)$/, '');
      if (c.side === 'L') base += '_L';
      else if (c.side === 'R') base += '_R';
    }
    const next = `${prefix}${base}${suffix}`;
    if (next !== c.name) {
      renamed.push({ id: c.id, from: c.name, to: next });
      c.name = next;
    }
  }
  // Trung ten sau khi doi quy uoc -> tu sua (chi cac ten vua doi).
  const fix = ensureUniqueNames(out);
  return { state: fix.state, renamed: [...renamed, ...fix.renamed.filter((r) => !renamed.some((x) => x.id === r.id))] };
}

/**
 * ensureUniqueNames(state) => {state, renamed:[{id, from, to}], duplicates:[{name, ids}]}
 * Quet toan bo controller: ten trung nhau thi giu ten goc cho controller
 * dau tien, cac ten sau doi thanh ten_01, ten_02... (khong trung).
 */
export function ensureUniqueNames(state) {
  validateState(state);
  const out = cloneState(state);
  const seen = new Map();
  const renamed = [];
  const duplicates = [];
  for (const c of out.controllers) {
    if (!seen.has(c.name)) {
      seen.set(c.name, [c.id]);
      continue;
    }
    seen.get(c.name).push(c.id);
    const from = c.name;
    c.name = suggestUniqueName(out, from, c.id);
    // suggestUniqueName doc state cu (out dang sua) — dam bao khong trung voi ten vua doi.
    seen.set(c.name, [c.id]);
    renamed.push({ id: c.id, from, to: c.name });
  }
  for (const [name, ids] of seen.entries()) {
    if (ids.length > 1) duplicates.push({ name, ids: [...ids] });
  }
  return { state: out, renamed, duplicates };
}

// --- 12. Controller Mirroring ---------------------------------------------------

/**
 * mirrorController(state, nameOrId, opts={}) => {ok, controller?, reason?, mirrored?}
 * Tao controller doi xung (KHONG them vao state — caller dung
 * mirrorControllers de them): ten = mirrorBoneName (module 88);
 * vi tri guong qua mat phang (mac dinh YZ — dao X); xoay guong
 * (mirrorEulerDeg); scale giu nguyen; attribute giu nguyen gia tri;
 * selectable/visible/locked copy theo goc.
 * Khong mirror duoc -> ok:false + reason ro rang (vd khong co hau to trai/phai).
 */
export function mirrorController(state, nameOrId, opts = {}) {
  validateState(state);
  const plane = opts.plane ?? 'YZ';
  const c = state.controllers.find((x) => x.id === nameOrId || x.name === nameOrId);
  if (!c) throw new Error(`mirrorController: không có controller '${nameOrId}'`);
  const { name: mirrorName, reason } = mirrorBoneName(c.name);
  if (!mirrorName) {
    return { ok: false, controller: null, reason: `controller '${c.name}' không mirror được: ${reason}`, mirrored: null };
  }
  const world = computeWorldTransform(state, c);
  const mirroredWorldPos = mirrorPosition(world.position, plane);
  const mirroredWorldRot = mirrorEulerDeg(world.rotationDeg, plane);
  const mirrored = deepCopy(c);
  mirrored.id = `${c.id}_mirrored`;
  mirrored.name = mirrorName;
  mirrored.side = c.side === 'L' ? 'R' : c.side === 'R' ? 'L' : 'C';
  // Dat mirrored o world space (vi tri the gioi da guong) — integrator co
  // the goi setParentSpace/toLocalSpace sau de gan lai cha doi xung.
  mirrored.space = 'world';
  mirrored.parentId = null;
  mirrored.spaceMemory = null;
  mirrored.position = mirroredWorldPos;
  mirrored.rotationDeg = mirroredWorldRot;
  return {
    ok: true,
    controller: mirrored,
    reason: null,
    mirrored: {
      from: { id: c.id, name: c.name, worldPosition: world.position, worldRotationDeg: world.rotationDeg },
      to: { id: mirrored.id, name: mirrored.name, worldPosition: mirroredWorldPos, worldRotationDeg: mirroredWorldRot },
      plane,
    },
  };
}

/**
 * mirrorControllers(state, nameOrIds?, opts={}) => {state, created:[], unmirrorable:[{id?, name, reason}], symmetry}
 * Mirror 1 danh sach (mac dinh: tat ca controller): controller doi xung
 * duoc THEM vao state (id = <id>_mirrored; neu id da ton tai thi bo qua
 * + ghi vao unmirrorable voi ly do trung id); controller khong mirror
 * duoc liet ke + ly do. symmetry: do sai so doi xung giua pose goc va
 * pose da mirror (module 88 — goc do / vi tri mm).
 * opts: {plane='YZ', toleranceDeg=0.5, toleranceMm=0.5}
 */
export function mirrorControllers(state, nameOrIds = null, opts = {}) {
  validateState(state);
  const plane = opts.plane ?? 'YZ';
  const targets = nameOrIds
    ? nameOrIds.map((n) => state.controllers.find((x) => x.id === n || x.name === n)).filter(Boolean)
    : [...state.controllers];
  const out = cloneState(state);
  const created = [];
  const unmirrorable = [];
  const poseA = {};
  const poseB = {};
  for (const c of targets) {
    const r = mirrorController(out, c.id, { plane });
    if (!r.ok) {
      unmirrorable.push({ id: c.id, name: c.name, reason: r.reason });
      continue;
    }
    if (out.controllers.some((x) => x.id === r.controller.id || x.name === r.controller.name)) {
      unmirrorable.push({ id: c.id, name: c.name, reason: `controller đối xứng '${r.controller.name}' đã tồn tại trong state — bỏ qua, không ghi đè` });
      continue;
    }
    out.controllers.push(deepCopy(r.controller));
    created.push(deepCopy(r.controller));
    poseA[c.name] = { rotDeg: [...c.rotationDeg], pos: [...computeWorldTransform(state, c).position] };
    poseB[r.controller.name] = { rotDeg: [...r.controller.rotationDeg], pos: [...r.controller.position] };
  }
  // Doi xung: pose DAY DU (goc + guong, ca 2 phia) phai la diem bat dong
  // cua phep guong: mirror(poseFull) == poseFull. (Khong dung
  // measureMirrorSymmetry(poseA, poseB) truc tiep: poseA chi co 1 phia
  // nen mirrorPose xem cac xuong la le -> skipped -> comparedBones = 0.)
  let symmetry = { maxAngleDiffDeg: 0, maxPosDiffMm: 0, meanAngleDiffDeg: 0, meanPosDiffMm: 0, perBone: {}, missing: [], comparedBones: 0, symmetric: true };
  if (Object.keys(poseA).length > 0) {
    const poseFull = { ...poseA, ...poseB };
    symmetry = measureMirrorSymmetry(poseFull, poseFull, plane, {
      toleranceDeg: opts.toleranceDeg ?? 0.5,
      toleranceMm: opts.toleranceMm ?? 0.5,
    });
  }
  return { state: out, created, unmirrorable, symmetry };
}

// --- Preset ---------------------------------------------------------------------

export const CONTROLLER_PRESETS = Object.freeze({
  animator: {
    label: 'Animator',
    description: 'Mở khóa transform + ẩn mechanism, chỉ để lại control để animate.',
    transformLocked: false,
    selectable: true,
    hideRoles: ['mechanism'],
    showRoles: null,
  },
  rigger: {
    label: 'Rigger',
    description: 'Hiện hết + mở khóa tất cả để dựng/sửa rig.',
    transformLocked: false,
    selectable: true,
    hideRoles: [],
    showRoles: null,
  },
  review: {
    label: 'Review',
    description: 'Khóa tất cả + chỉ xem (không chọn, không đổi transform).',
    transformLocked: true,
    selectable: false,
    hideRoles: [],
    showRoles: null,
  },
});

/** listPresets() => ['animator', 'rigger', 'review'] */
export function listPresets() { return Object.keys(CONTROLLER_PRESETS); }

/**
 * applyPreset(state, presetName) => {state, preset, summary}
 * animator: mo khoa transform tat ca, an role mechanism, selectable=true.
 * rigger: hien het + mo khoa tat ca + selectable=true.
 * review: khoa tat ca transform + selectable=false (chi xem), hien het.
 * Tra summary {locked, unlocked, visible, hidden, selectable, unselectable}
 * de UI hien so luong doi.
 */
export function applyPreset(state, presetName) {
  validateState(state);
  const preset = CONTROLLER_PRESETS[presetName];
  if (!preset) throw new Error(`applyPreset: preset phải là một trong: ${Object.keys(CONTROLLER_PRESETS).join(', ')}`);
  const out = cloneState(state);
  let locked = 0, unlocked = 0, visible = 0, hidden = 0, selectable = 0, unselectable = 0;
  for (const c of out.controllers) {
    c.locked.position = [preset.transformLocked, preset.transformLocked, preset.transformLocked];
    c.locked.rotation = [preset.transformLocked, preset.transformLocked, preset.transformLocked];
    c.locked.scale = [preset.transformLocked, preset.transformLocked, preset.transformLocked];
    if (preset.transformLocked) locked++; else unlocked++;
    c.selectable = preset.selectable;
    if (preset.selectable) selectable++; else unselectable++;
    const hide = preset.hideRoles.includes(c.role);
    c.visible = !hide;
    if (hide) hidden++; else visible++;
  }
  // Preset khong doi group/layer visible — chi doi controller; nhom/lop
  // van co the an controller (isControllerVisible doc ca nhom/lop).
  return {
    state: out,
    preset: presetName,
    summary: { locked, unlocked, visible, hidden, selectable, unselectable, total: out.controllers.length },
  };
}

// --- Luu / tai / khoi phuc mac dinh ----------------------------------------------

/** serializeControllerSettings(state) => JSON string (object thuan, co version). */
export function serializeControllerSettings(state) {
  validateState(state);
  const payload = {
    kind: 'riga2-controller-settings',
    version: 1,
    name: state.name,
    controllers: state.controllers,
    groups: state.groups,
    layers: state.layers,
    selection: state.selection,
  };
  return JSON.stringify(payload);
}

/** deserializeControllerSettings(json) => state (khoi phuc ca defaults snapshot). */
export function deserializeControllerSettings(json) {
  let payload;
  try {
    payload = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (e) {
    throw new Error(`deserializeControllerSettings: JSON không hợp lệ (${e.message})`);
  }
  if (!payload || payload.kind !== 'riga2-controller-settings') {
    throw new Error("deserializeControllerSettings: payload phải có kind='riga2-controller-settings'");
  }
  if (payload.version !== 1) throw new Error(`deserializeControllerSettings: version không hỗ trợ (${payload.version})`);
  if (!Array.isArray(payload.controllers)) throw new Error('deserializeControllerSettings: payload cần controllers[]');
  const state = createControllerState(payload.controllers, { name: payload.name ?? 'ControllerSettings' });
  state.groups = deepCopy(payload.groups ?? []);
  state.layers = deepCopy(payload.layers ?? []);
  state.selection = deepCopy(payload.selection ?? []);
  // Defaults = trang thai vua tai (de reset ve dung ban da luu).
  state.defaults = {
    controllers: deepCopy(state.controllers),
    groups: deepCopy(state.groups),
    layers: deepCopy(state.layers),
    selection: deepCopy(state.selection),
  };
  return state;
}

/**
 * resetToDefaults(state) => {state, restored, summary}
 * Khoi phuc dung trang thai mac dinh ban dau (snapshot luc
 * createControllerState, hoac luc deserialize gan nhat).
 */
export function resetToDefaults(state) {
  validateState(state);
  if (!state.defaults) throw new Error('resetToDefaults: state không có snapshot defaults');
  const out = cloneState(state);
  out.controllers = deepCopy(state.defaults.controllers);
  out.groups = deepCopy(state.defaults.groups);
  out.layers = deepCopy(state.defaults.layers);
  out.selection = deepCopy(state.defaults.selection);
  return {
    state: out,
    restored: true,
    summary: {
      controllers: out.controllers.length,
      groups: out.groups.length,
      layers: out.layers.length,
      selected: out.selection.length,
    },
  };
}

/** getControllerSettingsSummary(state) => {total, byRole, bySide, selectable, locked, visible, groups, layers, selected} */
export function getControllerSettingsSummary(state) {
  validateState(state);
  const byRole = {};
  const bySide = { L: 0, R: 0, C: 0 };
  let selectable = 0, locked = 0, visible = 0;
  for (const c of state.controllers) {
    byRole[c.role] = (byRole[c.role] ?? 0) + 1;
    bySide[c.side] = (bySide[c.side] ?? 0) + 1;
    if (isSelectable(state, c)) selectable++;
    if (isTransformLocked(state, c.id).any) locked++;
    if (isControllerVisible(state, c)) visible++;
  }
  return {
    total: state.controllers.length,
    byRole,
    bySide,
    selectable,
    locked,
    visible,
    groups: (state.groups || []).length,
    layers: (state.layers || []).length,
    selected: (state.selection || []).length,
  };
}
