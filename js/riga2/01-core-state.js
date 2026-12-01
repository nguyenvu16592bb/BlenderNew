/**
 * RIGA 2.0 — 01-core-state.js
 * Trách nhiệm: state thuần (không DOM, không three) cho rig/animation:
 * profile đang dùng, chế độ FK/IK + ikBlend, clip đang phát, thời gian,
 * xương đang chọn, danh sách profile đã đăng ký, pose map.
 * Giới hạn thật:
 * - State là dữ liệu thuần, KHÔNG chứa THREE object, KHÔNG tự chạy animation.
 * - Mọi setter trả về state MỚI (không mutate state hay input truyền vào).
 * - serializeState/deserializeState chỉ làm việc với JSON thuần; profile
 *   đăng ký phải là object JSON được (không function/class).
 * - Không validate nội dung profile ở đây (validateProfile ở 03–06).
 */

const VALID_MODES = ['fk', 'ik'];

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function deepCloneJson(v) {
  if (v === undefined) return undefined;
  return JSON.parse(JSON.stringify(v));
}

/**
 * Tạo state mới. `overrides` (nếu có) chỉ ghi đè các field hợp lệ;
 * input không bị mutate.
 */
export function createState(overrides = {}) {
  if (!isPlainObject(overrides)) {
    throw new Error('createState: overrides phải là object thuần hoặc bỏ trống');
  }
  const base = {
    profileId: null,
    mode: 'fk',
    ikBlend: 0,
    activeClip: null,
    time: 0,
    fps: 30,
    selectedBone: null,
    profiles: {},
    poses: {},
  };
  const out = { ...base };
  if (overrides.profileId !== undefined) out.profileId = overrides.profileId;
  if (overrides.mode !== undefined) out.mode = overrides.mode;
  if (overrides.ikBlend !== undefined) out.ikBlend = overrides.ikBlend;
  if (overrides.activeClip !== undefined) out.activeClip = overrides.activeClip;
  if (overrides.time !== undefined) out.time = overrides.time;
  if (overrides.fps !== undefined) out.fps = overrides.fps;
  if (overrides.selectedBone !== undefined) out.selectedBone = overrides.selectedBone;
  if (overrides.profiles !== undefined) out.profiles = deepCloneJson(overrides.profiles);
  if (overrides.poses !== undefined) out.poses = deepCloneJson(overrides.poses);
  assertValidState(out);
  return out;
}

function assertValidState(s) {
  if (!isPlainObject(s)) throw new Error('state phải là object thuần');
  if (s.profileId !== null && typeof s.profileId !== 'string') {
    throw new Error('state.profileId phải là string hoặc null');
  }
  if (!VALID_MODES.includes(s.mode)) {
    throw new Error(`state.mode phải là 'fk' hoặc 'ik', nhận được: ${String(s.mode)}`);
  }
  if (typeof s.ikBlend !== 'number' || !Number.isFinite(s.ikBlend) || s.ikBlend < 0 || s.ikBlend > 1) {
    throw new Error(`state.ikBlend phải là số hữu hạn trong [0, 1], nhận được: ${String(s.ikBlend)}`);
  }
  if (s.activeClip !== null && typeof s.activeClip !== 'string') {
    throw new Error('state.activeClip phải là string hoặc null');
  }
  if (typeof s.time !== 'number' || !Number.isFinite(s.time) || s.time < 0) {
    throw new Error(`state.time phải là số hữu hạn >= 0, nhận được: ${String(s.time)}`);
  }
  if (typeof s.fps !== 'number' || !Number.isFinite(s.fps) || s.fps <= 0) {
    throw new Error(`state.fps phải là số hữu hạn > 0, nhận được: ${String(s.fps)}`);
  }
  if (s.selectedBone !== null && typeof s.selectedBone !== 'string') {
    throw new Error('state.selectedBone phải là string hoặc null');
  }
  if (!isPlainObject(s.profiles)) throw new Error('state.profiles phải là object');
  if (!isPlainObject(s.poses)) throw new Error('state.poses phải là object');
  return s;
}

/** Đăng ký 1 profile vào state (profile phải có id là string). Trả state mới. */
export function registerProfile(state, profile) {
  assertValidState(state);
  if (!isPlainObject(profile) || typeof profile.id !== 'string' || profile.id === '') {
    throw new Error('registerProfile: profile phải là object có id là string khác rỗng');
  }
  const next = { ...state, profiles: { ...state.profiles, [profile.id]: deepCloneJson(profile) } };
  return next;
}

/** Lấy profile theo id từ state; trả null nếu chưa đăng ký. */
export function getProfile(state, id) {
  assertValidState(state);
  if (typeof id !== 'string') throw new Error('getProfile: id phải là string');
  const p = state.profiles[id];
  return p === undefined ? null : deepCloneJson(p);
}

/**
 * Chọn profile đang dùng (phải đã đăng ký trước). Trả state mới,
 * đồng thời reset selectedBone/activeClip/time về mặc định của profile mới.
 */
export function setProfile(state, profileId) {
  assertValidState(state);
  if (typeof profileId !== 'string' || !(profileId in state.profiles)) {
    throw new Error(`setProfile: profile chưa đăng ký: ${String(profileId)}`);
  }
  return { ...state, profileId, selectedBone: null, activeClip: null, time: 0 };
}

/** Chọn xương (null = bỏ chọn). Trả state mới. */
export function selectBone(state, boneName) {
  assertValidState(state);
  if (boneName !== null && typeof boneName !== 'string') {
    throw new Error('selectBone: boneName phải là string hoặc null');
  }
  return { ...state, selectedBone: boneName };
}

/** Đổi chế độ 'fk' | 'ik'. Trả state mới. */
export function setMode(state, mode) {
  assertValidState(state);
  if (!VALID_MODES.includes(mode)) {
    throw new Error(`setMode: mode phải là 'fk' hoặc 'ik', nhận được: ${String(mode)}`);
  }
  return { ...state, mode };
}

/** Đặt ikBlend trong [0, 1] (0 = FK thuần, 1 = IK thuần). Trả state mới. */
export function setIkBlend(state, t) {
  assertValidState(state);
  if (typeof t !== 'number' || !Number.isFinite(t) || t < 0 || t > 1) {
    throw new Error(`setIkBlend: t phải là số hữu hạn trong [0, 1], nhận được: ${String(t)}`);
  }
  return { ...state, ikBlend: t };
}

/** Ghi pose của 1 xương vào state.poses (pose = {rotDeg:[...], pos:[...]}). Trả state mới. */
export function setBonePose(state, boneName, pose) {
  assertValidState(state);
  if (typeof boneName !== 'string' || boneName === '') {
    throw new Error('setBonePose: boneName phải là string khác rỗng');
  }
  if (!isPlainObject(pose)) throw new Error('setBonePose: pose phải là object');
  return { ...state, poses: { ...state.poses, [boneName]: deepCloneJson(pose) } };
}

/** Serialize state thành chuỗi JSON (JSON được). */
export function serializeState(state) {
  assertValidState(state);
  return JSON.stringify(state);
}

/** Parse chuỗi JSON thành state; throw Error rõ ràng khi JSON sai hoặc field sai. */
export function deserializeState(json) {
  if (typeof json !== 'string') {
    throw new Error('deserializeState: input phải là chuỗi JSON');
  }
  let parsed;
  try {
    parsed = JSON.parse(json);
  } catch (e) {
    throw new Error(`deserializeState: JSON không hợp lệ: ${e.message}`);
  }
  if (!isPlainObject(parsed)) {
    throw new Error('deserializeState: JSON phải là object state');
  }
  // Bổ sung field thiếu bằng mặc định rồi validate toàn bộ.
  return createState(parsed);
}
