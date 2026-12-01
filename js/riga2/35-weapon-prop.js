// 35-weapon-prop.js
// RIGA 2.1 (nhóm D) — Socket system + weapon rig + prop rig + mount,
// kèm clip PROCEDURAL cho vũ khí / vật cầm (clip thuần theo CONTRACT.md).
// ES module thuần: không DOM, không import three, không mutate input.
// Đơn vị mét / độ; socket = {bone, offset:[x,y,z], rotDeg:[rx,ry,rz]}.
//
// Export chính:
//   SOCKETS / getSocket(id) / listSockets() — hand/back/hip/shoulder/foot/head.
//   WEAPONS / getWeapon(id) / listWeapons() — 15 loại vũ khí.
//   buildWeaponRig(typeId) — dữ liệu rig vũ khí (grip bone, chiều dài, pose tay cầm).
//   buildAttachment(weaponId, socketId, {offset, rotDeg}) — gắn vũ khí vào socket.
//   validateSocket(socket) / validateAttachment(att) / switchSocket(att, newSocketId)
//     — đổi socket GIỮ NGUYÊN offset/rotDeg (chỉ đổi bone cha).
//   buildWeaponDrawClip / buildWeaponSheathClip / buildWeaponAttachClip /
//   buildWeaponDetachClip / buildTwoHandGripClip / buildSwordSlashClip /
//   buildSwordThrustClip / buildSwordSpinClip / buildSwordComboClip /
//   buildSwordBlockClip / buildSwordParryClip / buildBowDrawClip /
//   buildBowReleaseClip / buildStaffAttackClip / buildShieldBlockClip
//     — clip thuần (chỉ keyframe xương của profile; vũ khí theo tay qua
//     socket lúc runtime, không có xương weaponBone trong profile).
//   PROP_RIGS / buildPropRig(kind, opts) — door/lever/handle/rope/chain/
//     vehicle/mount/horseSaddle (pivot, parent, follow, constraint).
//   switchPropParent(prop, newParent) — đổi parent của prop.
//   buildPickUpClip / buildDropClip / buildThrowClip / buildCatchClip /
//   buildCarryClip / buildHoldClip / buildRideClip (mount) — clip thuần.
//   validateWeaponClip(clip, profile) — kiểm schema clip thuần + loop.
//   CLIPS / listClips().
//
// GIỚI HẠN (thật):
// - Vũ khí / prop là DỮ LIỆU + pose tay cầm, không có mesh, không có
//   va chạm vũ khí–mục tiêu, không có vật lý ném / rơi (clip Throw chỉ
//   có động tác tay, vật rời tay do game logic xử lý).
// - Socket chỉ lưu offset/rotation tương đối so với bone cha; vị trí thế
//   giới của vũ khí phải tính bằng FK lúc runtime (module này không làm FK).
// - Clip vũ khí giả định profile humanoid có tay (upperArm_/lowerArm_/
//   hand_ qua ikChains arm_*); profile không có tay thì clip chỉ còn
//   hips/spine/chest/head.
// - Whip / chain là vũ khí mềm: clip chỉ vung tay, không mô phỏng dây
//   uốn thật (xem module 36 cho chain solver gần đúng).

const TAU = Math.PI * 2;

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(u) {
  u = clamp(u, 0, 1);
  return u * u * (3 - 2 * u);
}

function kf(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const u = (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]);
      return lerp(keys[i - 1][1], keys[i][1], smoothstep(u));
    }
  }
  return keys[keys.length - 1][1];
}

function timesFor(duration, fps) {
  const n = Math.round(duration * fps) + 1;
  const times = new Array(n);
  for (let i = 0; i < n; i++) times[i] = i / fps;
  times[n - 1] = duration;
  return times;
}

function track(times, fn) {
  const rotationsDeg = new Array(times.length);
  for (let i = 0; i < times.length; i++) {
    const r = fn(times[i]);
    rotationsDeg[i] = [+r[0].toFixed(4), +r[1].toFixed(4), +r[2].toFixed(4)];
  }
  return { times, rotationsDeg };
}

function trackWithPos(times, rotFn, posFn) {
  const tr = track(times, rotFn);
  tr.positions = times.map((t) => posFn(t).map((v) => +v.toFixed(5)));
  return tr;
}

function makeClip(name, duration, fps, tracks, loop = false) {
  return { name, duration, fps, procedural: true, loop, tracks };
}

function clone(o) {
  return JSON.parse(JSON.stringify(o));
}

function hasBone(profile, name) {
  return (profile.bones || []).some((b) => b.name === name);
}

function hipY(profile) {
  const hips = (profile.bones || []).find((b) => b.name === 'hips');
  if (hips && Array.isArray(hips.pos)) return hips.pos[1];
  return (profile.proportions?.legRatio ?? 0.53) * (profile.heightM ?? 1.8);
}

function isFiniteVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'number' && Number.isFinite(x));
}

// ===========================================================================
// SOCKET SYSTEM — socket = {id, bone, offset, rotDeg, label}.
// weaponRoot: gốc logic của vũ khí; weaponBone: xương vũ khí (dữ liệu);
// weaponSocket: socket đang gắn vũ khí.
// ===========================================================================
export const SOCKETS = {
  hand_R: { id: 'hand_R', bone: 'hand_R', offset: [0, 0, 0.06], rotDeg: [0, 0, 0], label: 'Right Hand Socket' },
  hand_L: { id: 'hand_L', bone: 'hand_L', offset: [0, 0, 0.06], rotDeg: [0, 0, 0], label: 'Left Hand Socket' },
  back: { id: 'back', bone: 'chest', offset: [0, 0.12, -0.28], rotDeg: [0, 0, 0], label: 'Back Socket' },
  hip_R: { id: 'hip_R', bone: 'hips', offset: [0.26, -0.08, 0.06], rotDeg: [0, 0, 0], label: 'Right Hip Socket' },
  hip_L: { id: 'hip_L', bone: 'hips', offset: [-0.26, -0.08, 0.06], rotDeg: [0, 0, 0], label: 'Left Hip Socket' },
  shoulder_R: { id: 'shoulder_R', bone: 'shoulder_R', offset: [0.10, 0.06, 0], rotDeg: [0, 0, 0], label: 'Right Shoulder Socket' },
  shoulder_L: { id: 'shoulder_L', bone: 'shoulder_L', offset: [-0.10, 0.06, 0], rotDeg: [0, 0, 0], label: 'Left Shoulder Socket' },
  foot_R: { id: 'foot_R', bone: 'foot_R', offset: [0, -0.02, 0.10], rotDeg: [0, 0, 0], label: 'Right Foot Socket' },
  foot_L: { id: 'foot_L', bone: 'foot_L', offset: [0, -0.02, 0.10], rotDeg: [0, 0, 0], label: 'Left Foot Socket' },
  head: { id: 'head', bone: 'head', offset: [0, 0.14, 0], rotDeg: [0, 0, 0], label: 'Head Socket' },
};

export function listSockets() {
  return Object.keys(SOCKETS);
}

export function getSocket(id) {
  if (typeof id !== 'string' || !(id in SOCKETS)) {
    throw new Error(`getSocket: socket không hợp lệ: ${String(id)} (${listSockets().join(' | ')})`);
  }
  return clone(SOCKETS[id]);
}

export function validateSocket(socket) {
  const errors = [];
  if (!socket || typeof socket !== 'object') return { ok: false, errors: ['socket phải là object'] };
  if (typeof socket.id !== 'string' || socket.id === '') errors.push('socket.id thiếu');
  if (typeof socket.bone !== 'string' || socket.bone === '') errors.push('socket.bone thiếu');
  if (!isFiniteVec3(socket.offset)) errors.push(`socket ${socket.id}: offset phải là [x,y,z] hữu hạn`);
  if (!isFiniteVec3(socket.rotDeg)) errors.push(`socket ${socket.id}: rotDeg phải là [rx,ry,rz] hữu hạn`);
  return { ok: errors.length === 0, errors };
}

export function validateAllSockets() {
  const results = {};
  let ok = true;
  for (const [id, s] of Object.entries(SOCKETS)) {
    results[id] = validateSocket(s);
    if (!results[id].ok) ok = false;
  }
  return { ok, results };
}

// ===========================================================================
// WEAPON RIG — dữ liệu thuần cho 15 loại vũ khí.
// gripBone: xương tay cầm; lengthM: tổng chiều dài; gripPoseDeg: pose tay
// cầm (Euler độ, áp vào hand); twoHanded / dual / flexible: cờ hành vi.
// ===========================================================================
export const WEAPONS = {
  sword: { id: 'sword', label: 'Sword', gripBone: 'hand_R', lengthM: 0.95, bladeM: 0.78, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: false, flexible: false, socket: 'hand_R' },
  katana: { id: 'katana', label: 'Katana', gripBone: 'hand_R', lengthM: 1.05, bladeM: 0.72, gripPoseDeg: [0, 0, -8], twoHanded: false, dual: false, flexible: false, socket: 'hand_R' },
  greatsword: { id: 'greatsword', label: 'Great Sword', gripBone: 'hand_R', lengthM: 1.60, bladeM: 1.25, gripPoseDeg: [0, 0, -5], twoHanded: true, dual: false, flexible: false, socket: 'hand_R' },
  dualSword: { id: 'dualSword', label: 'Dual Sword', gripBone: 'hand_R', offHandBone: 'hand_L', lengthM: 0.85, bladeM: 0.68, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: true, flexible: false, socket: 'hand_R' },
  spear: { id: 'spear', label: 'Spear', gripBone: 'hand_R', lengthM: 2.10, bladeM: 0.35, gripPoseDeg: [0, 0, 0], twoHanded: true, dual: false, flexible: false, socket: 'hand_R' },
  staff: { id: 'staff', label: 'Staff', gripBone: 'hand_R', lengthM: 1.80, bladeM: 0, gripPoseDeg: [0, 0, 0], twoHanded: true, dual: false, flexible: false, socket: 'hand_R' },
  bow: { id: 'bow', label: 'Bow', gripBone: 'hand_L', lengthM: 1.20, bladeM: 0, gripPoseDeg: [0, 0, 90], twoHanded: true, dual: false, flexible: false, socket: 'hand_L' },
  crossbow: { id: 'crossbow', label: 'Crossbow', gripBone: 'hand_R', lengthM: 0.90, bladeM: 0, gripPoseDeg: [0, 0, 0], twoHanded: true, dual: false, flexible: false, socket: 'hand_R' },
  shield: { id: 'shield', label: 'Shield', gripBone: 'hand_L', lengthM: 0.60, bladeM: 0, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: false, flexible: false, socket: 'hand_L' },
  axe: { id: 'axe', label: 'Axe', gripBone: 'hand_R', lengthM: 1.00, bladeM: 0.30, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: false, flexible: false, socket: 'hand_R' },
  hammer: { id: 'hammer', label: 'Hammer', gripBone: 'hand_R', lengthM: 1.10, bladeM: 0, gripPoseDeg: [0, 0, 0], twoHanded: true, dual: false, flexible: false, socket: 'hand_R' },
  dagger: { id: 'dagger', label: 'Dagger', gripBone: 'hand_R', lengthM: 0.40, bladeM: 0.28, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: false, flexible: false, socket: 'hand_R' },
  whip: { id: 'whip', label: 'Whip', gripBone: 'hand_R', lengthM: 1.50, bladeM: 0, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: false, flexible: true, socket: 'hand_R' },
  chain: { id: 'chain', label: 'Chain Weapon', gripBone: 'hand_R', lengthM: 1.80, bladeM: 0, gripPoseDeg: [0, 0, 0], twoHanded: false, dual: false, flexible: true, socket: 'hand_R' },
  magicStaff: { id: 'magicStaff', label: 'Magic Staff', gripBone: 'hand_R', lengthM: 1.70, bladeM: 0, gripPoseDeg: [0, 0, -10], twoHanded: true, dual: false, flexible: false, socket: 'hand_R' },
};

export function listWeapons() {
  return Object.keys(WEAPONS);
}

export function getWeapon(id) {
  if (typeof id !== 'string' || !(id in WEAPONS)) {
    throw new Error(`getWeapon: vũ khí không hợp lệ: ${String(id)} (${listWeapons().join(' | ')})`);
  }
  return clone(WEAPONS[id]);
}

// Rig vũ khí: weaponRoot (gốc logic) + weaponBone (xương vũ khí) +
// gripPose + socket mặc định. Trả dữ liệu thuần, không mesh.
export function buildWeaponRig(typeId) {
  const w = getWeapon(typeId);
  return {
    type: w.id,
    label: w.label,
    weaponRoot: 'weaponRoot',
    weaponBone: 'weaponBone',
    gripBone: w.gripBone,
    offHandBone: w.offHandBone || null,
    lengthM: w.lengthM,
    bladeM: w.bladeM,
    gripPoseDeg: [...w.gripPoseDeg],
    twoHanded: w.twoHanded,
    dual: w.dual,
    flexible: w.flexible,
    socket: w.socket,
  };
}

// ===========================================================================
// ATTACHMENT — gắn vũ khí vào socket.
// {weapon, socket, bone, offset, rotDeg, gripPoseDeg}
// switchSocket: đổi socket, GIỮ NGUYÊN offset + rotDeg, không mutate input.
// ===========================================================================
export function buildAttachment(weaponId, socketId, { offset = null, rotDeg = null } = {}) {
  const weapon = buildWeaponRig(weaponId);
  const socket = getSocket(socketId);
  return {
    weapon: weapon.type,
    weaponRig: weapon,
    socket: socket.id,
    bone: socket.bone,
    offset: offset ? [...offset] : [...socket.offset],
    rotDeg: rotDeg ? [...rotDeg] : [...socket.rotDeg],
    gripPoseDeg: [...weapon.gripPoseDeg],
  };
}

export function validateAttachment(att) {
  const errors = [];
  if (!att || typeof att !== 'object') return { ok: false, errors: ['attachment phải là object'] };
  if (typeof att.weapon !== 'string' || !(att.weapon in WEAPONS)) errors.push(`attachment.weapon không hợp lệ: ${String(att.weapon)}`);
  if (typeof att.socket !== 'string' || !(att.socket in SOCKETS)) errors.push(`attachment.socket không hợp lệ: ${String(att.socket)}`);
  if (typeof att.bone !== 'string' || att.bone === '') errors.push('attachment.bone thiếu');
  if (!isFiniteVec3(att.offset)) errors.push('attachment.offset phải là [x,y,z] hữu hạn');
  if (!isFiniteVec3(att.rotDeg)) errors.push('attachment.rotDeg phải là [rx,ry,rz] hữu hạn');
  if (att.socket && SOCKETS[att.socket] && att.bone !== SOCKETS[att.socket].bone) {
    errors.push(`attachment.bone '${att.bone}' không khớp socket '${att.socket}' (cần '${SOCKETS[att.socket].bone}')`);
  }
  return { ok: errors.length === 0, errors };
}

export function switchSocket(att, newSocketId) {
  if (!att || typeof att !== 'object') throw new Error('switchSocket: cần 1 attachment hợp lệ');
  const socket = getSocket(newSocketId); // throw nếu socket lạ
  return {
    ...clone(att),
    socket: socket.id,
    bone: socket.bone,
    // GIỮ NGUYÊN offset + rotDeg của attachment cũ (không lấy offset mặc định của socket mới).
  };
}

// ===========================================================================
// Chuỗi tay (từ profile.ikChains arm_*, fallback regex upperArm_*).
// ===========================================================================
function armChains(profile) {
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/^arm/i.test(id) || !ch || typeof ch !== 'object') continue;
    if (!ch.mid || !hasBone(profile, ch.mid)) continue;
    chains.push({
      suffix: id.replace(/^arm2?_?/i, '') || id,
      shoulder: ch.root, upper: ch.mid, lower: ch.end, hand: ch.effector,
      primary: !/^arm2/i.test(id),
    });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    const m = /^upperArm(2?)_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[2];
    const second = m[1] === '2';
    chains.push({
      suffix: s,
      shoulder: second ? `shoulder2_${s}` : `shoulder_${s}`,
      upper: b.name,
      lower: second ? `lowerArm2_${s}` : `lowerArm_${s}`,
      hand: second ? `hand2_${s}` : `hand_${s}`,
      primary: !second,
    });
  }
  return chains;
}

function armBySide(chains, side) {
  return chains.find((c) => c.suffix === side && c.primary) || chains.find((c) => c.suffix === side) || null;
}

function loopErrorDeg(clip) {
  let max = 0;
  for (const tr of Object.values(clip.tracks)) {
    const a = tr.rotationsDeg[0];
    const b = tr.rotationsDeg[tr.rotationsDeg.length - 1];
    for (let k = 0; k < 3; k++) max = Math.max(max, Math.abs(b[k] - a[k]));
  }
  return max;
}

function assertLoop(clip) {
  const e = loopErrorDeg(clip);
  if (!(e < 2)) throw new Error(`${clip.name}: loop sai lệch đầu-cuối ${e.toFixed(2)}° >= 2°`);
}

// Kiểm schema clip thuần: times bắt đầu 0, đủ mẫu, số hữu hạn,
// tên track có trong profile, clip lặp thì đầu–cuối < 2°.
export function validateWeaponClip(clip, profile) {
  const errors = [];
  if (!clip || typeof clip !== 'object') return { ok: false, errors: ['clip phải là object'] };
  if (clip.procedural !== true) errors.push('clip.procedural phải là true (clip tự sinh, không phải mocap)');
  if (typeof clip.duration !== 'number' || !(clip.duration > 0)) errors.push('clip.duration phải > 0');
  if (typeof clip.fps !== 'number' || !(clip.fps > 0)) errors.push('clip.fps phải > 0');
  const expected = Math.round(clip.duration * clip.fps) + 1;
  const boneSet = new Set((profile?.bones || []).map((b) => b.name));
  for (const [name, tr] of Object.entries(clip.tracks || {})) {
    if (profile && !boneSet.has(name)) errors.push(`track '${name}' không có trong profile`);
    if (!Array.isArray(tr.times) || tr.times.length === 0 || Math.abs(tr.times[0]) > 1e-9) {
      errors.push(`track '${name}': times phải bắt đầu 0`);
    }
    if (tr.times.length !== expected) errors.push(`track '${name}': ${tr.times.length} mẫu, cần ${expected}`);
    if (!Array.isArray(tr.rotationsDeg) || tr.rotationsDeg.length !== tr.times.length) {
      errors.push(`track '${name}': rotationsDeg lệch số mẫu`);
      continue;
    }
    for (let i = 0; i < tr.times.length; i++) {
      if (!Number.isFinite(tr.times[i])) errors.push(`track '${name}': times[${i}] không hữu hạn`);
      if (!isFiniteVec3(tr.rotationsDeg[i])) errors.push(`track '${name}': rotationsDeg[${i}] không hữu hạn`);
      if (i > 0 && tr.times[i] <= tr.times[i - 1]) errors.push(`track '${name}': times không tăng dần tại ${i}`);
    }
  }
  if (clip.loop === true) {
    const e = loopErrorDeg(clip);
    if (!(e < 2)) errors.push(`clip loop sai lệch đầu-cuối ${e.toFixed(2)}° >= 2°`);
  }
  return { ok: errors.length === 0, errors, loopErrorDeg: clip.loop === true ? loopErrorDeg(clip) : null };
}

// Track tay phải / tay trái tiện ích: xoay vai + khuỷu + cổ tay theo keyframe.
function armTrack(times, chain, { shoulder, elbow, wrist }) {
  const out = {};
  if (chain.upper) out[chain.upper] = track(times, (t) => [shoulder(t)[0], shoulder(t)[1], shoulder(t)[2]]);
  if (chain.lower) out[chain.lower] = track(times, (t) => [elbow(t)[0], elbow(t)[1], elbow(t)[2]]);
  if (chain.hand) out[chain.hand] = track(times, (t) => [wrist(t)[0], wrist(t)[1], wrist(t)[2]]);
  return out;
}

function baseTracks(profile, times, hipY0) {
  const tracks = {};
  if (hasBone(profile, 'hips')) {
    tracks.hips = trackWithPos(times, () => [0, 0, 0], () => [0, hipY0, 0]);
  }
  return tracks;
}

// ===========================================================================
// Weapon Draw / Sheath / Attach / Detach — 1 lần.
// Draw: tay phải từ nghỉ → với ra sau lưng (socket back) → rút ra trước.
// Sheath: ngược lại. Attach/Detach: tay đưa vũ khí lên socket lưng.
// ===========================================================================
export function buildWeaponDrawClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.9;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [0, kf(t, [[0, 0], [0.45, -12], [0.9, 0]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, 0], [0.3, -35], [0.55, -60], [0.9, -25]]), 0, kf(t, [[0, 0], [0.3, -20], [0.55, -45], [0.9, -10]])],
      elbow: (t) => [0, 0, kf(t, [[0, -10], [0.3, -70], [0.55, -30], [0.9, -15]])],
      wrist: (t) => [kf(t, [[0, 0], [0.55, 15], [0.9, 0]]), 0, 0],
    }));
  }
  return makeClip('WeaponDraw', duration, fps, tracks, false);
}

export function buildWeaponSheathClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.9;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [0, kf(t, [[0, 0], [0.45, 12], [0.9, 0]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -25], [0.35, -60], [0.6, -35], [0.9, 0]]), 0, kf(t, [[0, -10], [0.35, -45], [0.6, -20], [0.9, 0]])],
      elbow: (t) => [0, 0, kf(t, [[0, -15], [0.35, -30], [0.6, -70], [0.9, -10]])],
      wrist: (t) => [kf(t, [[0, 0], [0.35, 15], [0.9, 0]]), 0, 0],
    }));
  }
  return makeClip('WeaponSheath', duration, fps, tracks, false);
}

export function buildWeaponAttachClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.6;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -10], [0.3, -50], [0.6, -20]]), 0, kf(t, [[0, 0], [0.3, -30], [0.6, -5]])],
      elbow: (t) => [0, 0, kf(t, [[0, -15], [0.3, -45], [0.6, -10]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('WeaponAttach', duration, fps, tracks, false);
}

export function buildWeaponDetachClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.6;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -20], [0.3, -50], [0.6, -10]]), 0, kf(t, [[0, -5], [0.3, -30], [0.6, 0]])],
      elbow: (t) => [0, 0, kf(t, [[0, -10], [0.3, -45], [0.6, -15]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('WeaponDetach', duration, fps, tracks, false);
}

// ===========================================================================
// Two-Hand Grip — tư thế cầm 2 tay, lặp 1.2 s (sway nhẹ).
// ===========================================================================
export function buildTwoHandGripClip(profile, { fps = 30, weapon = 'greatsword' } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [4 * Math.sin((TAU * t) / duration), 0, 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [-35 + 3 * Math.sin((TAU * t) / duration), 0, -15],
      elbow: (t) => [0, 0, -25 + 3 * Math.sin((TAU * t) / duration)],
      wrist: () => [0, 0, 0],
    }));
  }
  if (left) {
    Object.assign(tracks, armTrack(times, left, {
      shoulder: (t) => [-30 + 3 * Math.sin((TAU * t) / duration), 0, 15],
      elbow: (t) => [0, 0, 25 - 3 * Math.sin((TAU * t) / duration)],
      wrist: () => [0, 0, 0],
    }));
  }
  const clip = makeClip('TwoHandGrip', duration, fps, tracks, true);
  assertLoop(clip);
  return clip;
}

// ===========================================================================
// Sword Slash / Thrust / Spin / Combo / Block / Parry — 1 lần (trừ Spin
// ghi chú: xoay 360° nên là clip 1 lần, không loop theo nghĩa Euler).
// ===========================================================================
export function buildSwordSlashClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.8;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, [[0, 0], [0.3, -6], [0.5, 10], [0.8, 0]]), kf(t, [[0, 0], [0.3, 25], [0.5, -20], [0.8, 0]]), 0]);
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [0, kf(t, [[0, 0], [0.3, 10], [0.5, -8], [0.8, 0]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -20], [0.3, -70], [0.5, 10], [0.8, -20]]), 0, kf(t, [[0, -10], [0.3, -55], [0.5, 20], [0.8, -10]])],
      elbow: (t) => [0, 0, kf(t, [[0, -20], [0.3, -95], [0.5, -10], [0.8, -20]])],
      wrist: (t) => [kf(t, [[0, 0], [0.5, 20], [0.8, 0]]), 0, 0],
    }));
  }
  return makeClip('SwordSlash', duration, fps, tracks, false);
}

export function buildSwordThrustClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.7;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, [[0, 0], [0.35, 8], [0.7, 0]]), 0, 0]);
  if (hasBone(profile, 'hips')) {
    tracks.hips = trackWithPos(times, () => [0, 0, 0], (t) => [0, hipY(profile), kf(t, [[0, 0], [0.35, 0.18], [0.7, 0]])]);
  }
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -20], [0.35, -75], [0.7, -20]]), 0, kf(t, [[0, -10], [0.35, 0], [0.7, -10]])],
      elbow: (t) => [0, 0, kf(t, [[0, -40], [0.35, -5], [0.7, -40]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('SwordThrust', duration, fps, tracks, false);
}

export function buildSwordSpinClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, (360 * t) / duration, 0],
      (t) => [0, hipY(profile), 0],
    ),
  };
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [0, kf(t, [[0, 0], [0.5, -25], [1.0, 0]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: () => [-70, 0, -30],
      elbow: () => [0, 0, -15],
      wrist: () => [0, 0, 0],
    }));
  }
  if (left) {
    Object.assign(tracks, armTrack(times, left, {
      shoulder: () => [-40, 0, 25],
      elbow: () => [0, 0, 35],
      wrist: () => [0, 0, 0],
    }));
  }
  // Xoay 360° quanh Y: mẫu cuối 360° ≠ mẫu đầu 0° theo Euler thô, nhưng là
  // cùng tư thế; clip ghi loop=false (1 lần) để không vi phạm quy tắc loop.
  return makeClip('SwordSpin', duration, fps, tracks, false);
}

export function buildSwordComboClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 1.6;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [
    kf(t, [[0, 0], [0.4, -6], [0.8, 8], [1.2, -4], [1.6, 0]]),
    kf(t, [[0, 0], [0.4, 25], [0.8, -20], [1.2, 15], [1.6, 0]]),
    0,
  ]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      // Đòn 1 chém chéo (0–0.5 s), đòn 2 đâm (0.6–1.0 s), đòn 3 chém ngang (1.1–1.6 s).
      shoulder: (t) => [
        kf(t, [[0, -20], [0.25, -70], [0.5, 10], [0.8, -75], [1.0, -20], [1.3, -45], [1.6, -20]]),
        0,
        kf(t, [[0, -10], [0.25, -55], [0.5, 20], [0.8, 0], [1.0, -10], [1.3, -35], [1.6, -10]]),
      ],
      elbow: (t) => [0, 0, kf(t, [[0, -20], [0.25, -95], [0.5, -10], [0.8, -5], [1.0, -40], [1.3, -20], [1.6, -20]])],
      wrist: (t) => [kf(t, [[0, 0], [0.5, 20], [1.0, 0], [1.6, 0]]), 0, 0],
    }));
  }
  return makeClip('SwordCombo', duration, fps, tracks, false);
}

export function buildSwordBlockClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.6;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, [[0, 0], [0.3, 6], [0.6, 4]]), kf(t, [[0, 0], [0.3, -15], [0.6, -10]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -20], [0.3, -55], [0.6, -50]]), 0, kf(t, [[0, -10], [0.3, 10], [0.6, 8]])],
      elbow: (t) => [0, 0, kf(t, [[0, -20], [0.3, -80], [0.6, -75]])],
      wrist: (t) => [kf(t, [[0, 0], [0.3, -20], [0.6, -18]]), 0, 0],
    }));
  }
  return makeClip('SwordBlock', duration, fps, tracks, false);
}

export function buildSwordParryClip(profile, { fps = 30, weapon = 'sword' } = {}) {
  const duration = 0.8;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [0, kf(t, [[0, 0], [0.25, -18], [0.5, 12], [0.8, 0]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -20], [0.25, -50], [0.5, -35], [0.8, -20]]), 0, kf(t, [[0, -10], [0.25, 25], [0.5, -20], [0.8, -10]])],
      elbow: (t) => [0, 0, kf(t, [[0, -20], [0.25, -70], [0.5, -30], [0.8, -20]])],
      wrist: (t) => [kf(t, [[0, 0], [0.25, -25], [0.5, 10], [0.8, 0]]), 0, 0],
    }));
  }
  return makeClip('SwordParry', duration, fps, tracks, false);
}

// ===========================================================================
// Bow Draw / Release — tay trái giơ cung, tay phải kéo dây.
// Staff Attack — gậy 2 tay bổ xuống. Shield Block — khiên trái đỡ.
// ===========================================================================
export function buildBowDrawClip(profile, { fps = 30, weapon = 'bow' } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [0, kf(t, [[0, 0], [0.5, -12], [1.0, -10]]), 0]);
  if (left) {
    Object.assign(tracks, armTrack(times, left, {
      shoulder: (t) => [kf(t, [[0, -10], [0.5, -80], [1.0, -80]]), 0, kf(t, [[0, 5], [0.5, 80], [1.0, 80]])],
      elbow: (t) => [0, 0, kf(t, [[0, 20], [0.5, 5], [1.0, 5]])],
      wrist: () => [0, 0, 0],
    }));
  }
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -10], [0.5, -35], [1.0, -35]]), 0, kf(t, [[0, -5], [0.5, -45], [1.0, -45]])],
      elbow: (t) => [0, 0, kf(t, [[0, -20], [0.5, -95], [1.0, -95]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('BowDraw', duration, fps, tracks, false);
}

export function buildBowReleaseClip(profile, { fps = 30, weapon = 'bow' } = {}) {
  const duration = 0.5;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (left) {
    Object.assign(tracks, armTrack(times, left, {
      shoulder: () => [-80, 0, 80],
      elbow: () => [0, 0, 5],
      wrist: () => [0, 0, 0],
    }));
  }
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -35], [0.1, -15], [0.5, -10]]), 0, kf(t, [[0, -45], [0.1, -15], [0.5, -5]])],
      elbow: (t) => [0, 0, kf(t, [[0, -95], [0.1, -25], [0.5, -20]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('BowRelease', duration, fps, tracks, false);
}

export function buildStaffAttackClip(profile, { fps = 30, weapon = 'staff' } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, [[0, 0], [0.4, -10], [0.6, 14], [1.0, 0]]), 0, 0]);
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [kf(t, [[0, 0], [0.4, -6], [0.6, 10], [1.0, 0]]), 0, 0]);
  for (const ch of [right, left]) {
    if (!ch) continue;
    const s = ch === right ? -1 : 1;
    Object.assign(tracks, armTrack(times, ch, {
      shoulder: (t) => [kf(t, [[0, -20], [0.4, -120], [0.6, 10], [1.0, -20]]), 0, s * kf(t, [[0, 15], [0.4, 25], [0.6, 10], [1.0, 15]])],
      elbow: (t) => [0, 0, s * kf(t, [[0, -25], [0.4, -60], [0.6, -10], [1.0, -25]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('StaffAttack', duration, fps, tracks, false);
}

export function buildShieldBlockClip(profile, { fps = 30, weapon = 'shield' } = {}) {
  const duration = 0.7;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, [[0, 0], [0.35, 5], [0.7, 3]]), kf(t, [[0, 0], [0.35, 12], [0.7, 8]]), 0]);
  if (left) {
    Object.assign(tracks, armTrack(times, left, {
      shoulder: (t) => [kf(t, [[0, -10], [0.35, -65], [0.7, -60]]), 0, kf(t, [[0, 5], [0.35, 55], [0.7, 50]])],
      elbow: (t) => [0, 0, kf(t, [[0, 20], [0.35, 70], [0.7, 65]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('ShieldBlock', duration, fps, tracks, false);
}

// ===========================================================================
// PROP RIG — dữ liệu thuần cho vật tương tác.
// door/lever/handle: pivot + trục xoay + giới hạn góc.
// rope/chain: chuỗi đốt + độ dài. vehicle: ghế + bánh. mount/horseSaddle:
// socket yên + tư thế cưỡi.
// ===========================================================================
export const PROP_RIGS = {
  door: { kind: 'door', pivot: [0, 0, 0], axis: 'y', minDeg: 0, maxDeg: 100, parent: null, follow: false, constraint: 'hinge' },
  lever: { kind: 'lever', pivot: [0, 0, 0], axis: 'x', minDeg: -45, maxDeg: 45, parent: null, follow: false, constraint: 'hinge' },
  handle: { kind: 'handle', pivot: [0, 0, 0], axis: 'z', minDeg: -90, maxDeg: 90, parent: null, follow: false, constraint: 'hinge' },
  rope: { kind: 'rope', segments: 8, segmentLengthM: 0.15, pivot: [0, 0, 0], parent: null, follow: true, constraint: 'chain' },
  chain: { kind: 'chain', segments: 10, segmentLengthM: 0.12, pivot: [0, 0, 0], parent: null, follow: true, constraint: 'chain' },
  vehicle: { kind: 'vehicle', pivot: [0, 0, 0], seatSocket: 'hips', wheels: 4, parent: null, follow: false, constraint: 'rigid' },
  mount: { kind: 'mount', pivot: [0, 0, 0], saddleSocket: 'back', riderSocket: 'hips', parent: null, follow: true, constraint: 'saddle' },
  horseSaddle: { kind: 'horseSaddle', pivot: [0, 0, 0], saddleSocket: 'back', offset: [0, 0.12, -0.05], rotDeg: [0, 0, 0], parent: null, follow: true, constraint: 'saddle' },
};

export function listPropKinds() {
  return Object.keys(PROP_RIGS);
}

export function buildPropRig(kind, { pivot = null, parent = null, segments = null } = {}) {
  if (typeof kind !== 'string' || !(kind in PROP_RIGS)) {
    throw new Error(`buildPropRig: kind không hợp lệ: ${String(kind)} (${listPropKinds().join(' | ')})`);
  }
  const rig = clone(PROP_RIGS[kind]);
  if (pivot) rig.pivot = [...pivot];
  if (parent !== null) rig.parent = parent;
  if (segments !== null && typeof rig.segments === 'number') rig.segments = segments;
  return rig;
}

// Đổi parent của prop (parent switching): trả bản mới, không mutate.
export function switchPropParent(prop, newParent) {
  if (!prop || typeof prop !== 'object') throw new Error('switchPropParent: cần 1 prop rig hợp lệ');
  return { ...clone(prop), parent: newParent };
}

// ===========================================================================
// Prop clips — clip thuần theo tay IK target (tay phải làm chính).
// PickUp: cúi + tay với xuống. Drop: mở tay, tay hạ. Throw: vung tay.
// Catch: 2 tay đón. Carry/Hold: giữ vật trước ngực (loop nhẹ).
// ===========================================================================
function pickUpDropTracks(profile, times, { pickUp }) {
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [kf(t, pickUp ? [[0, 0], [0.5, 18], [1.0, 0]] : [[0, 18], [0.5, 8], [1.0, 0]]), 0, 0],
      (t) => [0, kf(t, pickUp ? [[0, hipY0], [0.5, hipY0 - 0.22], [1.0, hipY0]] : [[0, hipY0 - 0.22], [0.5, hipY0 - 0.05], [1.0, hipY0]]), 0],
    ),
  };
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, pickUp ? [[0, 0], [0.5, 22], [1.0, 0]] : [[0, 22], [0.5, 10], [1.0, 0]]), 0, 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, pickUp ? [[0, -10], [0.5, -70], [1.0, -25]] : [[0, -70], [0.5, -40], [1.0, -10]]), 0, 0],
      elbow: (t) => [0, 0, kf(t, pickUp ? [[0, -15], [0.5, -10], [1.0, -30]] : [[0, -10], [0.5, -15], [1.0, -15]])],
      wrist: (t) => [kf(t, pickUp ? [[0, 0], [0.5, 25], [1.0, 0]] : [[0, 25], [0.5, 0], [1.0, 0]]), 0, 0],
    }));
  }
  return tracks;
}

export function buildPickUpClip(profile, { fps = 30 } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  return makeClip('PickUp', duration, fps, pickUpDropTracks(profile, times, { pickUp: true }), false);
}

export function buildDropClip(profile, { fps = 30 } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  return makeClip('Drop', duration, fps, pickUpDropTracks(profile, times, { pickUp: false }), false);
}

export function buildThrowClip(profile, { fps = 30 } = {}) {
  const duration = 0.9;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [kf(t, [[0, 0], [0.45, -8], [0.6, 12], [0.9, 0]]), kf(t, [[0, 0], [0.45, 20], [0.6, -25], [0.9, 0]]), 0]);
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [kf(t, [[0, -30], [0.45, -110], [0.6, -20], [0.9, -10]]), 0, kf(t, [[0, -10], [0.45, -20], [0.6, 5], [0.9, 0]])],
      elbow: (t) => [0, 0, kf(t, [[0, -40], [0.45, -100], [0.6, -10], [0.9, -15]])],
      wrist: (t) => [kf(t, [[0, 0], [0.45, -20], [0.6, 30], [0.9, 0]]), 0, 0],
    }));
  }
  return makeClip('Throw', duration, fps, tracks, false);
}

export function buildCatchClip(profile, { fps = 30 } = {}) {
  const duration = 0.7;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  for (const ch of [right, left]) {
    if (!ch) continue;
    const s = ch === right ? -1 : 1;
    Object.assign(tracks, armTrack(times, ch, {
      shoulder: (t) => [kf(t, [[0, -60], [0.3, -45], [0.7, -55]]), 0, s * kf(t, [[0, 20], [0.3, 10], [0.7, 15]])],
      elbow: (t) => [0, 0, s * kf(t, [[0, -50], [0.3, -70], [0.7, -55]])],
      wrist: () => [0, 0, 0],
    }));
  }
  return makeClip('Catch', duration, fps, tracks, false);
}

export function buildCarryClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const left = armBySide(chains, 'L');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [6 + 2 * Math.sin((TAU * t) / duration), 0, 0]);
  for (const ch of [right, left]) {
    if (!ch) continue;
    const s = ch === right ? -1 : 1;
    Object.assign(tracks, armTrack(times, ch, {
      shoulder: (t) => [-45 + 2 * Math.sin((TAU * t) / duration), 0, s * 12],
      elbow: (t) => [0, 0, s * (70 + 2 * Math.sin((TAU * t) / duration))],
      wrist: () => [0, 0, 0],
    }));
  }
  const clip = makeClip('Carry', duration, fps, tracks, true);
  assertLoop(clip);
  return clip;
}

export function buildHoldClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const chains = armChains(profile);
  const right = armBySide(chains, 'R');
  const tracks = baseTracks(profile, times, hipY(profile));
  if (right) {
    Object.assign(tracks, armTrack(times, right, {
      shoulder: (t) => [-40 + 2 * Math.sin((TAU * t) / duration), 0, -12],
      elbow: (t) => [0, 0, -55 + 2 * Math.sin((TAU * t) / duration)],
      wrist: () => [0, 0, 0],
    }));
  }
  const clip = makeClip('Hold', duration, fps, tracks, true);
  assertLoop(clip);
  return clip;
}

// ===========================================================================
// Mount / Ride — gắn nhân vật lên ngựa: 2 chân dạng ra (cưỡi), tay cầm
// dây cương, hips bob theo nhịp phi. 1.4 s, lặp.
// ===========================================================================
export function buildRideClip(profile, { fps = 30 } = {}) {
  const duration = 1.4;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [4 * Math.sin((TAU * t) / duration), 0, 0],
      (t) => [0, hipY0 + 0.03 * ((1 - Math.cos(2 * (TAU * t) / duration)) / 2), 0],
    ),
  };
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [5 * Math.sin((TAU * t) / duration), 0, 0]);
  // Chân cưỡi: dạng ra 2 bên (rz), gối gập cố định.
  for (const side of ['L', 'R']) {
    const s = side === 'L' ? -1 : 1;
    if (hasBone(profile, `upperLeg_${side}`)) tracks[`upperLeg_${side}`] = track(times, (t) => [-15 + 3 * Math.sin((TAU * t) / duration), 0, s * 25]);
    if (hasBone(profile, `lowerLeg_${side}`)) tracks[`lowerLeg_${side}`] = track(times, (t) => [45 + 4 * Math.sin((TAU * t) / duration), 0, 0]);
    if (hasBone(profile, `foot_${side}`)) tracks[`foot_${side}`] = track(times, (t) => [10 * Math.sin((TAU * t) / duration), 0, 0]);
  }
  // Tay cầm dây cương phía trước.
  const chains = armChains(profile);
  for (const ch of chains) {
    if (!ch.primary) continue;
    const s = ch.suffix === 'L' ? -1 : 1;
    Object.assign(tracks, armTrack(times, ch, {
      shoulder: (t) => [-50 + 3 * Math.sin((TAU * t) / duration), 0, s * 10],
      elbow: (t) => [0, 0, s * (40 + 3 * Math.sin((TAU * t) / duration))],
      wrist: () => [0, 0, 0],
    }));
  }
  const clip = makeClip('Ride', duration, fps, tracks, true);
  assertLoop(clip);
  return clip;
}

// Mount attachment: nhân vật -> yên ngựa (socket back của ngựa + offset yên).
export function buildMountAttachment({ saddleSocket = 'back', offset = [0, 0.55, -0.05], rotDeg = [0, 0, 0] } = {}) {
  return {
    kind: 'mount',
    saddleSocket,
    riderSocket: 'hips',
    bone: 'hips',
    offset: [...offset],
    rotDeg: [...rotDeg],
    prop: buildPropRig('horseSaddle'),
  };
}

export const CLIPS = {
  WeaponDraw: buildWeaponDrawClip,
  WeaponSheath: buildWeaponSheathClip,
  WeaponAttach: buildWeaponAttachClip,
  WeaponDetach: buildWeaponDetachClip,
  TwoHandGrip: buildTwoHandGripClip,
  SwordSlash: buildSwordSlashClip,
  SwordThrust: buildSwordThrustClip,
  SwordSpin: buildSwordSpinClip,
  SwordCombo: buildSwordComboClip,
  SwordBlock: buildSwordBlockClip,
  SwordParry: buildSwordParryClip,
  BowDraw: buildBowDrawClip,
  BowRelease: buildBowReleaseClip,
  StaffAttack: buildStaffAttackClip,
  ShieldBlock: buildShieldBlockClip,
  PickUp: buildPickUpClip,
  Drop: buildDropClip,
  Throw: buildThrowClip,
  Catch: buildCatchClip,
  Carry: buildCarryClip,
  Hold: buildHoldClip,
  Ride: buildRideClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}
