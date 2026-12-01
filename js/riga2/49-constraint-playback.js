// 49-constraint-playback.js — RIGA 2.2 (nhóm B)
// Constraint stack NỐI VÀO playback: khi phát clip, các constraint
// (copy location/rotation, limit, track-to, stretch-to theo module 30)
// ảnh hưởng thật lên tư thế từng frame.
// ES module thuần: không DOM, không import three, không import module khác,
// không mutate input (mọi hàm trả pose/clip mới).
//
// Pose map (theo module 30):
//   pose = { boneName: { rotDeg: [rx,ry,rz] (độ, Euler XYZ), pos: [x,y,z],
//                        scale?: [sx,sy,sz] } }
// Clip thuần (CONTRACT.md):
//   clip = { name, duration, fps, procedural, tracks: { bone: {
//     times: [t...], rotationsDeg: [[rx,ry,rz]...], positions?: [[x,y,z]...] } } }
//
// Áp constraint có 2 đường:
//   (a) built-in: applyConstraintsToPose dùng bộ applier nội bộ cho các
//       loại hay dùng (copyLocation/copyRotation/copyScale/copyTransforms,
//       limitLocation/limitRotation/limitScale/limitDistance, floor,
//       clampTo, transform, childOf/parent, trackTo/dampedTrack/lockedTrack/
//       aim/lookAt, stretchTo). Không cần module 30.
//   (b) delegate: nếu context.applyConstraintStack là hàm (truyền
//       applyConstraintStack của module 30 qua tham số, theo CONTRACT
//       không import chéo) thì dùng nó — kể cả các loại built-in không có
//       (action, splineIK, ikSolver, follow*, attachment, dynamicParent...).
//       context.applyConstraintStack phải có chữ ký
//       (pose, stack, context) => pose mới.
//   Mặc định dùng built-in; loại không hỗ trợ -> throw rõ ràng.
//
// Controller live: createPlaybackController(clip, stack, basePose, opts)
//   tick(dt) tiến thời gian, sample clip, áp constraint, trả pose hiện tại.
//   Loop: time quấn modulo duration. Scrub: setTime(t) đặt lại thời gian.
//   Pose ở t không đổi khi phát lại cùng t (deterministic, không trạng thái
//   tích lũy — constraint ở đây là hàm của pose tức thời, không như spring).
//
// Giới hạn thật:
// - Constraint chỉ tác động lên pose đã sample — không có IK/FK thật:
//   copyLocation đổi pos của xương, không kéo theo xương con (muốn kéo
//   theo phải dùng profile để cộng pos dọc chuỗi — xem worldPosOf).
// - trackTo/aim tính Euler từ hướng +Z -> target bằng quaternion nội bộ,
//   gần gimbal lock (|ry| ~ 90°) Euler có thể không duy nhất (như module 30).
// - stretchTo đổi scale, không đổi độ dài xương thật trong FK (scale chỉ
//   là dữ liệu pose; Rigapro.html phải áp scale khi vẽ).
// - Bake qua clip lấy mẫu theo fps của clip gốc (không resample).

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function deepCopy(v) { return JSON.parse(JSON.stringify(v)); }
function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
function wrapDeg(a) { return ((a + 180) % 360 + 360) % 360 - 180; }
function isVec3(v) { return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n)); }
function isFiniteNum(v) { return typeof v === 'number' && Number.isFinite(v); }
function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function len(a) { return Math.hypot(a[0], a[1], a[2]); }
function norm(a) { const l = len(a); return l < 1e-12 ? [0, 0, 0] : scale(a, 1 / l); }
function lerp(a, b, t) { return a + (b - a) * t; }
function lerpAngleDeg(a, b, t) { const d = ((b - a + 540) % 360) - 180; return a + d * t; }

function checkPose(pose, fn) {
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) throw new Error(`${fn}: pose phải là pose map object`);
}
function checkBone(pose, bone, fn) {
  checkPose(pose, fn);
  if (!pose[bone]) throw new Error(`${fn}: pose không có xương '${bone}'`);
}
function entryOf(pose, bone) {
  const e = pose[bone] || {};
  return {
    rotDeg: isVec3(e.rotDeg) ? [...e.rotDeg] : [0, 0, 0],
    pos: isVec3(e.pos) ? [...e.pos] : [0, 0, 0],
    ...(e.scale !== undefined ? { scale: Array.isArray(e.scale) ? [...e.scale] : e.scale } : {}),
  };
}

// Vị trí thế giới của xương: có profile thì cộng pos dọc chuỗi parent,
// không có profile thì lấy thẳng pose pos (coi như world).
export function worldPosOf(pose, bone, profile = null) {
  checkBone(pose, bone, 'worldPosOf');
  if (!profile || !Array.isArray(profile.bones)) return entryOf(pose, bone).pos;
  const byName = {};
  for (const b of profile.bones) byName[b.name] = b;
  let p = [0, 0, 0];
  let cur = bone;
  const seen = new Set();
  while (cur && byName[cur] && !seen.has(cur)) {
    seen.add(cur);
    const e = pose[cur];
    if (e && isVec3(e.pos)) p = add(p, e.pos);
    cur = byName[cur].parent;
  }
  return p;
}

function quatToEulerDeg(q) {
  const [x, y, z, w] = q;
  const l = Math.hypot(x, y, z, w);
  if (l === 0) throw new Error('quatToEulerDeg: quaternion 0');
  const nx = x / l, ny = y / l, nz = z / l, nw = w / l;
  const rx = Math.atan2(2 * (nw * nx - ny * nz), 1 - 2 * (nx * nx + ny * ny));
  const sinp = clamp(2 * (nw * ny + nz * nx), -1, 1);
  const ry = Math.abs(sinp) >= 1 ? Math.sign(sinp) * Math.PI / 2 : Math.asin(sinp);
  const rz = Math.atan2(2 * (nw * nz - nx * ny), 1 - 2 * (ny * ny + nz * nz));
  return [rx * RAD, ry * RAD, rz * RAD];
}
function quatFromDir(dir) {
  const d = norm(dir);
  if (len(d) < 1e-12) return [0, 0, 0, 1];
  const z = [0, 0, 1];
  const axis = cross(z, d);
  const al = len(axis);
  const c = clamp(dot(z, d), -1, 1);
  if (al < 1e-12) return c > 0 ? [0, 0, 0, 1] : [1, 0, 0, 0];
  const angle = Math.acos(c);
  const k = scale(axis, 1 / al);
  const s = Math.sin(angle / 2);
  return [k[0] * s, k[1] * s, k[2] * s, Math.cos(angle / 2)];
}
function quatMultiply(a, b) {
  const [ax, ay, az, aw] = a; const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}
function quatSlerp(a, b, t) {
  let [bx, by, bz, bw] = b;
  let d = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (d < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; d = -d; }
  if (d > 0.9995) {
    const o = [a[0] + (bx - a[0]) * t, a[1] + (by - a[1]) * t, a[2] + (bz - a[2]) * t, a[3] + (bw - a[3]) * t];
    const l = Math.hypot(...o) || 1;
    return o.map((v) => v / l);
  }
  const th0 = Math.acos(clamp(d, -1, 1));
  const s0 = Math.sin(th0);
  const th = th0 * t;
  const s1 = Math.sin(th) / s0;
  const sA = Math.cos(th) - d * s1;
  return [a[0] * sA + bx * s1, a[1] * sA + by * s1, a[2] * sA + bz * s1, a[3] * sA + bw * s1];
}
function eulerDegToQuat(e) {
  const hx = e[0] * DEG / 2, hy = e[1] * DEG / 2, hz = e[2] * DEG / 2;
  const cx = Math.cos(hx), sx = Math.sin(hx);
  const cy = Math.cos(hy), sy = Math.sin(hy);
  const cz = Math.cos(hz), sz = Math.sin(hz);
  return [
    sx * cy * cz + cx * sy * sz,
    cx * sy * cz - sx * cy * sz,
    cx * cy * sz + sx * sy * cz,
    cx * cy * cz - sx * sy * sz,
  ];
}

function resolveTarget(pose, target, context = {}) {
  if (isVec3(target)) return [...target];
  if (typeof target === 'string') {
    if (context.targets && isVec3(context.targets[target])) return [...context.targets[target]];
    if (pose[target]) return worldPosOf(pose, target, context.profile || null);
    throw new Error(`resolveTarget: không tìm thấy target '${target}' trong pose/context.targets`);
  }
  throw new Error('resolveTarget: target phải là [x,y,z] hoặc tên xương string');
}

// Các loại constraint built-in (không cần module 30).
export const PLAYBACK_CONSTRAINT_TYPES = [
  'copyLocation', 'copyRotation', 'copyScale', 'copyTransforms',
  'childOf', 'parent',
  'limitLocation', 'limitRotation', 'limitScale', 'limitDistance',
  'transform', 'clampTo', 'floor',
  'trackTo', 'dampedTrack', 'lockedTrack', 'aim', 'lookAt',
  'stretchTo',
];

function blendVec(cur, goal, inf, axes) {
  const out = [...cur];
  const idx = { x: 0, y: 1, z: 2 };
  for (const a of axes) { const i = idx[a]; out[i] = lerp(cur[i], goal[i], inf); }
  return out;
}
function blendEuler(cur, goal, inf, axes) {
  const out = [...cur];
  const idx = { x: 0, y: 1, z: 2 };
  for (const a of axes) { const i = idx[a]; out[i] = wrapDeg(lerpAngleDeg(cur[i], goal[i], inf)); }
  return out;
}

// Áp 1 constraint (built-in) lên pose, trả pose mới.
export function applyOneConstraint(pose, constraint, context = {}) {
  checkPose(pose, 'applyOneConstraint');
  if (!constraint || typeof constraint !== 'object') throw new Error('applyOneConstraint: constraint phải là object');
  if (!PLAYBACK_CONSTRAINT_TYPES.includes(constraint.type)) {
    throw new Error(`applyOneConstraint: loại '${constraint.type}' không có trong built-in — truyền context.applyConstraintStack (module 30) để dùng loại này`);
  }
  if (constraint.muted || constraint.influence === 0) return deepCopy(pose);
  checkBone(pose, constraint.source, 'applyOneConstraint');
  const out = deepCopy(pose);
  const inf = clamp(constraint.influence ?? 1, 0, 1);
  const src = entryOf(out, constraint.source);
  const axes = Array.isArray(constraint.axes) && constraint.axes.length ? constraint.axes : ['x', 'y', 'z'];
  const p = constraint.params || {};
  const off = constraint.offset;
  const offVec = isVec3(off) ? off : [0, 0, 0];

  switch (constraint.type) {
    case 'copyLocation': {
      const t = resolveTarget(pose, constraint.target, context);
      src.pos = blendVec(src.pos, add(t, constraint.maintainOffset !== false ? offVec : [0, 0, 0]), inf, axes);
      break;
    }
    case 'copyRotation': {
      let goal;
      if (typeof constraint.target === 'string' && pose[constraint.target]) goal = entryOf(pose, constraint.target).rotDeg;
      else if (isVec3(constraint.target)) goal = [...constraint.target];
      else throw new Error('copyRotation: target phải là tên xương hoặc Euler [rx,ry,rz]');
      src.rotDeg = blendEuler(src.rotDeg, add(goal, constraint.maintainOffset !== false ? offVec : [0, 0, 0]), inf, axes);
      break;
    }
    case 'copyScale': {
      const cur = Array.isArray(src.scale) ? src.scale : [1, 1, 1];
      let goal = [1, 1, 1];
      if (typeof constraint.target === 'string' && pose[constraint.target]?.scale) goal = [...pose[constraint.target].scale];
      else if (isVec3(constraint.target)) goal = [...constraint.target];
      src.scale = blendVec(cur, goal, inf, axes);
      break;
    }
    case 'copyTransforms': {
      const t = resolveTarget(pose, constraint.target, context);
      src.pos = blendVec(src.pos, add(t, constraint.maintainOffset !== false ? offVec : [0, 0, 0]), inf, axes);
      if (typeof constraint.target === 'string' && pose[constraint.target]) {
        src.rotDeg = blendEuler(src.rotDeg, entryOf(pose, constraint.target).rotDeg, inf, axes);
      }
      break;
    }
    case 'childOf':
    case 'parent': {
      const t = resolveTarget(pose, constraint.target, context);
      const goal = add(t, isVec3(constraint.offset) ? constraint.offset : [0, 0, 0]);
      src.pos = blendVec(src.pos, goal, inf, axes);
      if (constraint.type === 'parent' && typeof constraint.target === 'string' && pose[constraint.target]) {
        src.rotDeg = blendEuler(src.rotDeg, entryOf(pose, constraint.target).rotDeg, inf, axes);
      }
      break;
    }
    case 'limitLocation': {
      const mn = p.min || [-Infinity, -Infinity, -Infinity];
      const mx = p.max || [Infinity, Infinity, Infinity];
      src.pos = src.pos.map((v, i) => clamp(v, mn[i], mx[i]));
      break;
    }
    case 'limitRotation': {
      const mn = p.min || [-180, -180, -180];
      const mx = p.max || [180, 180, 180];
      src.rotDeg = src.rotDeg.map((v, i) => clamp(wrapDeg(v), mn[i], mx[i]));
      break;
    }
    case 'limitScale': {
      const cur = Array.isArray(src.scale) ? src.scale : [1, 1, 1];
      const mn = p.min || [0.01, 0.01, 0.01];
      const mx = p.max || [10, 10, 10];
      src.scale = cur.map((v, i) => clamp(v, mn[i], mx[i]));
      break;
    }
    case 'limitDistance': {
      const t = resolveTarget(pose, constraint.target, context);
      const minD = isFiniteNum(p.minDistance) ? p.minDistance : 0;
      const maxD = isFiniteNum(p.maxDistance) ? p.maxDistance : Infinity;
      const d = sub(src.pos, t);
      const dist = len(d);
      if (dist > maxD || (dist < minD && dist > 1e-12)) {
        const goalDist = dist > maxD ? maxD : minD;
        const goal = add(t, scale(norm(d), goalDist));
        src.pos = blendVec(src.pos, goal, inf, axes);
      }
      break;
    }
    case 'transform': {
      let v;
      if (isFiniteNum(p.sourceValue)) v = p.sourceValue;
      else if (p.sourceBone && pose[p.sourceBone]) {
        const e = entryOf(pose, p.sourceBone);
        v = p.sourceAxis === 'rotX' ? e.rotDeg[0] : p.sourceAxis === 'rotY' ? e.rotDeg[1]
          : p.sourceAxis === 'rotZ' ? e.rotDeg[2] : e.pos[{ x: 0, y: 1, z: 2 }[p.sourceAxis] ?? 1];
      } else throw new Error('transform: cần params.sourceValue hoặc params.sourceBone');
      const fromMin = p.fromMin ?? 0, fromMax = p.fromMax ?? 1;
      const toMin = p.toMin ?? 0, toMax = p.toMax ?? 1;
      const t01 = fromMax === fromMin ? 0 : clamp((v - fromMin) / (fromMax - fromMin), 0, 1);
      const mapped = toMin + (toMax - toMin) * t01;
      const axisIdx = { x: 0, y: 1, z: 2 }[p.targetAxis || 'x'];
      const goal = [...src.rotDeg];
      goal[axisIdx] = mapped;
      src.rotDeg = blendEuler(src.rotDeg, goal, inf, axes);
      break;
    }
    case 'clampTo': {
      const a = p.a || [0, 0, 0];
      const b = p.b || [0, 1, 0];
      const ab = sub(b, a);
      const t01 = len(ab) < 1e-12 ? 0 : clamp(dot(sub(src.pos, a), ab) / dot(ab, ab), 0, 1);
      const goal = add(a, scale(ab, t01));
      src.pos = blendVec(src.pos, goal, inf, axes);
      break;
    }
    case 'floor': {
      const floorY = isFiniteNum(p.floorY) ? p.floorY : 0;
      const goal = [...src.pos];
      goal[1] = Math.max(goal[1], floorY);
      src.pos = blendVec(src.pos, goal, inf, ['y']);
      break;
    }
    case 'trackTo':
    case 'dampedTrack':
    case 'lockedTrack':
    case 'aim':
    case 'lookAt': {
      const t = resolveTarget(pose, constraint.target, context);
      const dir = sub(t, src.pos);
      if (len(dir) < 1e-12) break;
      const goalQuat = quatFromDir(dir);
      const goalEuler = quatToEulerDeg(goalQuat);
      if (constraint.type === 'dampedTrack') {
        const curQuat = eulerDegToQuat(src.rotDeg);
        const mixed = quatSlerp(curQuat, goalQuat, inf);
        src.rotDeg = quatToEulerDeg(mixed);
      } else if (constraint.type === 'lockedTrack') {
        const lockAxis = p.lockAxis || 'y';
        const goal = [...src.rotDeg];
        const idx = { x: 0, y: 1, z: 2 };
        for (const a of axes) {
          if (a === lockAxis) continue;
          goal[idx[a]] = goalEuler[idx[a]];
        }
        src.rotDeg = blendEuler(src.rotDeg, goal, inf, axes);
      } else {
        src.rotDeg = blendEuler(src.rotDeg, goalEuler, inf, axes);
      }
      break;
    }
    case 'stretchTo': {
      const t = resolveTarget(pose, constraint.target, context);
      const restLen = isFiniteNum(p.restLength) ? p.restLength : len(sub(t, src.pos));
      const d = len(sub(t, src.pos));
      const stretch = restLen > 1e-12 ? d / restLen : 1;
      const capped = p.maxStretch ? Math.min(stretch, p.maxStretch) : stretch;
      const cur = Array.isArray(src.scale) ? src.scale : [1, 1, 1];
      const goal = [cur[0], cur[1], cur[2]];
      const axisIdx = { x: 0, y: 1, z: 2 }[p.stretchAxis || 'y'];
      goal[axisIdx] = capped;
      if (p.preserveVolume) {
        const s = 1 / Math.sqrt(Math.max(capped, 1e-6));
        for (let i = 0; i < 3; i++) if (i !== axisIdx) goal[i] = cur[i] * s;
      }
      src.scale = blendVec(cur, goal, inf, axes);
      break;
    }
    default:
      throw new Error(`applyOneConstraint: chưa cài đặt loại '${constraint.type}'`);
  }
  out[constraint.source] = src;
  return out;
}

// Áp cả stack lên pose (theo priority rồi weight, như module 30).
// Nếu context.applyConstraintStack là hàm thì delegate cho nó (module 30).
export function applyConstraintsToPose(pose, stack, context = {}) {
  checkPose(pose, 'applyConstraintsToPose');
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('applyConstraintsToPose: stack phải có constraints[]');
  if (typeof context.applyConstraintStack === 'function') {
    return context.applyConstraintStack(pose, stack, context);
  }
  let out = deepCopy(pose);
  const ordered = [...stack.constraints].sort((a, b) => ((a.priority ?? 0) - (b.priority ?? 0)) || ((a.weight ?? 1) - (b.weight ?? 1)));
  for (const c of ordered) {
    if (c.muted || (c.influence ?? 1) === 0) continue;
    out = applyOneConstraint(out, c, context);
  }
  return out;
}

// Kiểm stack trước khi phát: source có trong pose, loại hỗ trợ (built-in
// hoặc delegate), influence trong [0,1]. Trả {ok, errors}.
export function validatePlaybackStack(stack, pose = null) {
  const errors = [];
  if (!stack || !Array.isArray(stack.constraints)) return { ok: false, errors: ['stack phải có constraints[]'] };
  const ids = new Set();
  for (const c of stack.constraints) {
    if (!c || typeof c !== 'object') { errors.push('constraint không phải object'); continue; }
    if (ids.has(c.id)) errors.push(`trùng id: ${c.id}`);
    ids.add(c.id);
    if (!PLAYBACK_CONSTRAINT_TYPES.includes(c.type)) errors.push(`${c.id}: loại '${c.type}' không có trong built-in (cần delegate module 30)`);
    if (!c.source) errors.push(`${c.id}: thiếu source`);
    if (pose && c.source && !pose[c.source]) errors.push(`${c.id}: source '${c.source}' không có trong pose`);
    const inf = c.influence ?? 1;
    if (inf < 0 || inf > 1) errors.push(`${c.id}: influence ngoài [0,1]`);
    if ((c.weight ?? 1) < 0) errors.push(`${c.id}: weight âm`);
  }
  return { ok: errors.length === 0, errors };
}

// ------------------------------------------------------------- sampling ----
// Nội suy tuyến tính 1 vec tại thời điểm t (kẹp 2 đầu).
function sampleVecAt(times, values, t) {
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[times.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i]);
  return values[i].map((v, k) => v + (values[i + 1][k] - v) * u);
}
// Nội suy góc theo vòng tròn (tránh quay ngược 359° -> 0°).
function sampleAngleVecAt(times, values, t) {
  if (t <= times[0]) return [...values[0]];
  if (t >= times[times.length - 1]) return [...values[times.length - 1]];
  let i = 0;
  while (i < times.length - 2 && times[i + 1] < t) i++;
  const u = (t - times[i]) / (times[i + 1] - times[i]);
  return values[i].map((v, k) => wrapDeg(lerpAngleDeg(v, values[i + 1][k], u)));
}

// Sample clip tại thời điểm t (giây) -> pose map. basePose cung cấp xương
// không có track và pos mặc định; track positions (nếu có) ghi đè pos.
export function samplePoseAt(clip, t, basePose = {}) {
  if (!clip || !clip.tracks) throw new Error('samplePoseAt: clip cần có tracks');
  const dur = clip.duration ?? 0;
  const tt = dur > 0 ? clamp(t, 0, dur) : Math.max(0, t);
  const pose = deepCopy(basePose);
  for (const [name, tr] of Object.entries(clip.tracks)) {
    if (!pose[name]) pose[name] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
    if (Array.isArray(tr.rotationsDeg) && Array.isArray(tr.times) && tr.rotationsDeg.length) {
      pose[name].rotDeg = sampleAngleVecAt(tr.times, tr.rotationsDeg, tt);
    }
    if (Array.isArray(tr.positions) && Array.isArray(tr.times) && tr.positions.length) {
      pose[name].pos = sampleVecAt(tr.times, tr.positions, tt);
    }
  }
  return pose;
}

// Pose từ frame nguyên (không nội suy) — dùng khi bake theo frame.
export function poseAtFrame(clip, frame, basePose = {}) {
  if (!clip || !clip.tracks) throw new Error('poseAtFrame: clip cần có tracks');
  const pose = deepCopy(basePose);
  for (const [name, tr] of Object.entries(clip.tracks)) {
    if (!pose[name]) pose[name] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
    if (Array.isArray(tr.rotationsDeg) && tr.rotationsDeg[frame]) pose[name].rotDeg = [...tr.rotationsDeg[frame]];
    if (Array.isArray(tr.positions) && tr.positions[frame]) pose[name].pos = [...tr.positions[frame]];
  }
  return pose;
}

// ------------------------------------------------------------ controller ---
// Controller phát clip + constraint theo thời gian thực.
// opts: {loop:true, timeScale:1, context:{...}}.
// tick(dt): tiến time, trả {pose, time, frame, wrapped}.
// poseAt(t): pose đã áp constraint tại t (không đổi trạng thái phát).
export function createPlaybackController(clip, stack, basePose = {}, opts = {}) {
  if (!clip || !clip.tracks) throw new Error('createPlaybackController: clip cần có tracks');
  const dur = clip.duration ?? 0;
  const loop = opts.loop !== false;
  const timeScale = opts.timeScale ?? 1;
  const context = opts.context || {};
  let time = 0;
  let playing = false;
  let lastPose = null;

  const poseAt = (t) => {
    const tt = dur > 0 ? (loop ? ((t % dur) + dur) % dur : clamp(t, 0, dur)) : 0;
    const raw = samplePoseAt(clip, tt, basePose);
    return applyConstraintsToPose(raw, stack, context);
  };

  return {
    get time() { return time; },
    get duration() { return dur; },
    get playing() { return playing; },
    get loop() { return loop; },
    play() { playing = true; return this; },
    pause() { playing = false; return this; },
    stop() { playing = false; time = 0; lastPose = null; return this; },
    setTime(t) {
      time = dur > 0 ? (loop ? ((t % dur) + dur) % dur : clamp(t, 0, dur)) : 0;
      lastPose = poseAt(time);
      return lastPose;
    },
    poseAt,
    tick(dt) {
      if (!playing || !(dt > 0)) return lastPose ? { pose: lastPose, time, frame: 0, wrapped: false } : { pose: poseAt(time), time, frame: 0, wrapped: false };
      const prev = time;
      time += dt * timeScale;
      let wrapped = false;
      if (dur > 0) {
        if (loop) {
          if (time >= dur) { time %= dur; wrapped = true; }
        } else if (time >= dur) {
          time = dur;
          playing = false;
          wrapped = true;
        }
      }
      void prev;
      lastPose = poseAt(time);
      const fps = clip.fps ?? 30;
      return { pose: lastPose, time, frame: Math.floor(time * fps), wrapped };
    },
    getPose() { return lastPose ?? poseAt(time); },
  };
}

// --------------------------------------------------------------- baking ----
// Bake constraint qua toàn bộ frame của clip (lấy mẫu theo fps gốc).
// Trả clip mới {name+'_constrained', procedural:true, tracks}.
export function bakeConstrainedClip(clip, stack, basePose = {}, context = {}) {
  if (!clip || !clip.tracks) throw new Error('bakeConstrainedClip: clip cần có tracks');
  const out = deepCopy(clip);
  out.name = `${clip.name || 'clip'}_constrained`;
  out.procedural = true;
  const boneNames = Object.keys(clip.tracks);
  const frames = boneNames.length ? clip.tracks[boneNames[0]].rotationsDeg.length : 0;
  // RIGA 2.2 fix: xương bị constraint nhưng không có track trong clip (vd
  // hand_L trong clip Walk) vẫn phải có track trong clip bake — nếu không
  // constraint lặng lẽ mất hiệu ứng dù bake không throw.
  const constrainedBones = new Set();
  for (const c of stack.constraints || []) if (c.source) constrainedBones.add(c.source);
  for (const b of constrainedBones) {
    if (!out.tracks[b]) {
      const base = basePose[b] || { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
      out.tracks[b] = {
        times: [...clip.tracks[boneNames[0]].times],
        rotationsDeg: Array.from({ length: frames }, () => [...base.rotDeg]),
      };
      boneNames.push(b);
    }
  }
  const materializedPos = new Set();
  for (let f = 0; f < frames; f++) {
    const pose = poseAtFrame(clip, f, basePose);
    const baked = applyConstraintsToPose(pose, stack, context);
    for (const b of boneNames) {
      if (!baked[b]) continue;
      out.tracks[b].rotationsDeg[f] = [...baked[b].rotDeg];
      if (!isVec3(baked[b].pos)) continue;
      if (Array.isArray(out.tracks[b].positions)) {
        out.tracks[b].positions[f] = [...baked[b].pos];
      } else if (!materializedPos.has(b)) {
        const origPos = pose[b] && isVec3(pose[b].pos) ? pose[b].pos : null;
        const changed = origPos && (Math.abs(baked[b].pos[0] - origPos[0]) > 1e-9
          || Math.abs(baked[b].pos[1] - origPos[1]) > 1e-9
          || Math.abs(baked[b].pos[2] - origPos[2]) > 1e-9);
        if (changed) {
          // RIGA 2.2 fix: track chưa có positions thì location constraint bị
          // lặng lẽ mất hiệu ứng (không throw nhưng tay không nhúc nhích).
          // Tạo mảng positions từ pose gốc từng frame rồi ghi frame này.
          out.tracks[b].positions = out.tracks[b].times.map((_, i) => {
            const p = poseAtFrame(clip, i, basePose)[b];
            return [...(p && isVec3(p.pos) ? p.pos : [0, 0, 0])];
          });
          out.tracks[b].positions[f] = [...baked[b].pos];
          materializedPos.add(b);
        }
      } else {
        out.tracks[b].positions[f] = [...baked[b].pos];
      }
    }
  }
  return out;
}

// ------------------------------------------------------------ measuring ----
// Đo ảnh hưởng của constraint: max |Δ| độ (rot) và mét (pos) giữa clip gốc
// và clip đã bake, theo từng xương + toàn cục. Trả {maxRotDeg, maxPosM,
// bone, perBone:{bone:{maxRotDeg, maxPosM}}, frames}.
export function measureConstraintEffect(clip, stack, basePose = {}, context = {}) {
  const baked = bakeConstrainedClip(clip, stack, basePose, context);
  let maxRotDeg = 0;
  let maxPosM = 0;
  let bone = null;
  let posBone = null;
  const perBone = {};
  const totalFrames = clip.tracks[Object.keys(clip.tracks)[0]]?.rotationsDeg.length ?? 0;
  // Pose gốc từng frame — để đo vị trí khi track gốc không có positions
  // (trước đây maxPosM luôn = 0 với location constraint trên track xoay-only).
  const origPoses = Array.from({ length: totalFrames }, (_, i) => poseAtFrame(clip, i, basePose));
  // Duyệt cả track mới xuất hiện trong clip bake (xương bị constraint nhưng
  // không có track gốc) — so với basePose tĩnh.
  for (const [name, tb] of Object.entries(baked.tracks)) {
    const tr = clip.tracks[name];
    let br = 0; let bp = 0;
    const m = tb.rotationsDeg.length;
    for (let i = 0; i < m; i++) {
      for (let k = 0; k < 3; k++) {
        const origRot = tr?.rotationsDeg?.[i]?.[k] ?? basePose[name]?.rotDeg?.[k] ?? 0;
        const d = Math.abs(((tb.rotationsDeg[i][k] - origRot + 540) % 360) - 180);
        if (d > br) br = d;
        if (Array.isArray(tb.positions) && tb.positions[i]) {
          const orig = (Array.isArray(tr?.positions) && tr.positions[i])
            ? tr.positions[i]
            : origPoses[i]?.[name]?.pos;
          if (orig) {
            const dp = Math.abs(tb.positions[i][k] - orig[k]);
            if (dp > bp) bp = dp;
          }
        }
      }
    }
    perBone[name] = { maxRotDeg: +br.toFixed(4), maxPosM: +bp.toFixed(5) };
    if (br > maxRotDeg) { maxRotDeg = br; bone = name; }
    if (bp > maxPosM) { maxPosM = bp; posBone = name; }
  }
  return {
    maxRotDeg: +maxRotDeg.toFixed(4),
    maxPosM: +maxPosM.toFixed(5),
    bone,
    posBone,
    perBone,
    frames: clip.tracks[Object.keys(clip.tracks)[0]]?.rotationsDeg.length ?? 0,
  };
}

// Đo đóng góp riêng từng constraint trong stack (áp 1 mình nó lên clip).
export function measurePerConstraintEffect(clip, stack, basePose = {}, context = {}) {
  const out = {};
  for (const c of stack.constraints || []) {
    const single = { source: stack.source, constraints: [c] };
    out[c.id] = measureConstraintEffect(clip, single, basePose, context);
  }
  return out;
}
