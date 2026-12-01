// 30-constraints.js — RIGA 2.1 (nhom C)
// Lam gi: CONSTRAINT THUAN tren pose map {boneName:{rotDeg:[rx,ry,rz], pos:[x,y,z]}}:
//   copy/childOf/limit/distance/transform/clampTo/floor/action/track/stretch/
//   splineIK/ikSolver/aim/lookAt/follow/attachment/dynamicParent/spaceSwitching
//   + constraint stack (add/remove/reorder/duplicate/mirror), influence/
//   weight/priority/mute/lock, bake thanh clip thuan, validate/debug/graph,
//   preset IK arm/leg, foot plant, look-at, stretchy.
// Gioi han that:
//   - KHONG DOM, KHONG three, KHONG import module khac (solver IK nhan qua
//     tham so ham, theo CONTRACT: khong import cheo cung). Muc tieu (target)
//     la vi tri [x,y,z] hoac ten xuong trong pose/context.targets — khong co
//     scene/object that.
//   - pose.pos o day duoc xu ly nhu VI TRI THE GIOI cua xuong khi khong co
//     profile; khi co profile, worldPos = tong pos doc chuoi parent (pos
//     profile la offset tuong doi). childOf/spaceSwitching giu world transform
//     theo mo hinh do — khong phai ma tran 4x4 day du cua three.js.
//   - Euler XYZ (do); trackTo/aim dung quaternion noi bo (cong thuc giong
//     three.js) roi doi ve Euler — gan gimbal lock (|ry| ~ 90°) Euler co the
//     khong duy nhat.
//   - splineIK/followPath dung Catmull-Rom tren diem dieu khien cho san;
//     khong co mesh/curve that. actionConstraint doc frame tu clip thuan
//     (tracks.rotationsDeg) — clip phai dung schema CONTRACT.
//   - Don vi met, do. Khong mutate input: moi ham tra ban copy moi.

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
  if (!pose || typeof pose !== 'object' || Array.isArray(pose)) throw new Error(`${fn}: pose phai la pose map object`);
}
function checkBone(pose, bone, fn) {
  checkPose(pose, fn);
  if (!pose[bone]) throw new Error(`${fn}: pose khong co xuong '${bone}'`);
}
function entryOf(pose, bone) {
  const e = pose[bone] || {};
  return {
    rotDeg: isVec3(e.rotDeg) ? [...e.rotDeg] : [0, 0, 0],
    pos: isVec3(e.pos) ? [...e.pos] : [0, 0, 0],
    ...(e.scale !== undefined ? { scale: Array.isArray(e.scale) ? [...e.scale] : e.scale } : {}),
  };
}
// Vi tri the gioi cua xuong: neu co profile thi tong pos doc chuoi parent,
// neu khong thi lay thang pose pos (coi nhu world).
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
// Quaternion -> Euler XYZ (do), cong thuc nhu module 02.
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
// Quaternion quay truc +Z ve huong dir (don vi). Dung cho trackTo/aim/lookAt.
function quatFromDir(dir) {
  const d = norm(dir);
  if (len(d) < 1e-12) return [0, 0, 0, 1];
  const z = [0, 0, 1];
  const axis = cross(z, d);
  const al = len(axis);
  const c = clamp(dot(z, d), -1, 1);
  if (al < 1e-12) return c > 0 ? [0, 0, 0, 1] : [1, 0, 0, 0]; // cung/nguoc huong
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
// Giai target: string = ten xuong trong pose / context.targets; [x,y,z] = vi tri truc tiep.
export function resolveTarget(pose, target, context = {}) {
  if (isVec3(target)) return [...target];
  if (typeof target === 'string') {
    if (context.targets && isVec3(context.targets[target])) return [...context.targets[target]];
    if (pose[target]) return worldPosOf(pose, target, context.profile || null);
    throw new Error(`resolveTarget: khong tim thay target '${target}' trong pose/context.targets`);
  }
  throw new Error('resolveTarget: target phai la [x,y,z] hoac ten xuong string');
}

// ---- Dinh nghia loai constraint ----
export const CONSTRAINT_TYPES = [
  'copyLocation', 'copyRotation', 'copyScale', 'copyTransforms', 'childOf',
  'limitLocation', 'limitRotation', 'limitScale', 'limitDistance',
  'transform', 'clampTo', 'floor', 'action',
  'trackTo', 'dampedTrack', 'lockedTrack', 'stretchTo', 'splineIK',
  'ikSolver', 'aim', 'lookAt', 'targetTracking', 'directionTracking',
  'parent', 'spaceSwitching',
  'followTarget', 'followPath', 'followBone', 'followObject', 'followCurve',
  'surfaceAttachment', 'objectAttachment', 'boneAttachment',
  'dynamicParent', 'parentBlending', 'parentOffset',
];
const AXES = ['x', 'y', 'z'];
function checkAxes(axes, fn) {
  if (axes === undefined) return ['x', 'y', 'z'];
  if (!Array.isArray(axes) || axes.length === 0 || axes.some((a) => !AXES.includes(a))) {
    throw new Error(`${fn}: axes phai la tap con cua ['x','y','z']`);
  }
  return [...axes];
}

/**
 * createConstraint(type, opts) => constraint data thuần:
 * {id, type, source, target, axes, influence (0..1), weight, priority,
 *  muted, locked, maintainOffset, params, offset}
 * - source: xuong bi rang buoc; target: ten xuong / [x,y,z] / null tuy loai.
 * - offset: gia tri giu khi maintainOffset (tinh luc apply neu chua co).
 * - params: tuy loai (min/max, minDistance/maxDistance, map, floorY,
 *   clip, frame, curve points, space, ...).
 */
export function createConstraint(type, opts = {}) {
  if (!CONSTRAINT_TYPES.includes(type)) throw new Error(`createConstraint: loai khong ho tro: '${type}'`);
  if (!opts.source || typeof opts.source !== 'string') throw new Error('createConstraint: can opts.source (ten xuong)');
  const influence = opts.influence === undefined ? 1 : opts.influence;
  if (!isFiniteNum(influence) || influence < 0 || influence > 1) throw new Error('createConstraint: influence phai trong [0,1]');
  const c = {
    id: opts.id || `${type}_${opts.source}_${Date.now().toString(36)}`,
    type,
    source: opts.source,
    target: opts.target !== undefined ? opts.target : null,
    axes: checkAxes(opts.axes, 'createConstraint'),
    influence,
    weight: isFiniteNum(opts.weight) ? opts.weight : 1,
    priority: Number.isInteger(opts.priority) ? opts.priority : 0,
    muted: !!opts.muted,
    locked: !!opts.locked,
    maintainOffset: opts.maintainOffset !== false,
    offset: opts.offset !== undefined ? deepCopy(opts.offset) : null,
    params: deepCopy(opts.params || {}),
  };
  return c;
}

// ---- Ap dung tung constraint (tra pose copy moi) ----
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

export function applyConstraint(pose, constraint, context = {}) {
  checkPose(pose, 'applyConstraint');
  if (!constraint || typeof constraint !== 'object') throw new Error('applyConstraint: constraint phai la object');
  if (!CONSTRAINT_TYPES.includes(constraint.type)) throw new Error(`applyConstraint: loai khong ho tro: '${constraint.type}'`);
  if (constraint.muted || constraint.influence === 0) return deepCopy(pose);
  checkBone(pose, constraint.source, 'applyConstraint');
  const out = deepCopy(pose);
  const inf = clamp(constraint.influence, 0, 1);
  const src = entryOf(out, constraint.source);
  const axes = constraint.axes || ['x', 'y', 'z'];
  const p = constraint.params || {};
  const off = constraint.offset;
  const offVec = isVec3(off) ? off : [0, 0, 0];
  const offRot = isVec3(off) ? off : [0, 0, 0];

  switch (constraint.type) {
    case 'copyLocation': {
      const t = resolveTarget(pose, constraint.target, context);
      src.pos = blendVec(src.pos, add(t, constraint.maintainOffset ? offVec : [0, 0, 0]), inf, axes);
      break;
    }
    case 'copyRotation': {
      let goal;
      if (typeof constraint.target === 'string' && pose[constraint.target]) goal = entryOf(pose, constraint.target).rotDeg;
      else if (isVec3(constraint.target)) goal = [...constraint.target];
      else throw new Error('copyRotation: target phai la ten xuong hoac Euler [rx,ry,rz]');
      src.rotDeg = blendEuler(src.rotDeg, add(goal, constraint.maintainOffset ? offRot : [0, 0, 0]), inf, axes);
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
      src.pos = blendVec(src.pos, add(t, constraint.maintainOffset ? offVec : [0, 0, 0]), inf, axes);
      if (typeof constraint.target === 'string' && pose[constraint.target]) {
        src.rotDeg = blendEuler(src.rotDeg, entryOf(pose, constraint.target).rotDeg, inf, axes);
      }
      break;
    }
    case 'childOf':
    case 'parent': {
      // Doi parent giu world transform: dat pos sao cho worldPos(source)
      // == worldPos(target) + offset. Voi mo hinh tong-pos doc chuoi, neu
      // khong co profile thi pos = targetPos + offset.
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
      // Map 1 dai gia tri nguon -> dich: params {fromMin, fromMax, toMin, toMax, sourceValue}
      // sourceValue: so truc tiep, hoac {bone, axis:'x'|'rotX', ...} lay tu pose.
      let v;
      if (isFiniteNum(p.sourceValue)) v = p.sourceValue;
      else if (p.sourceBone && pose[p.sourceBone]) {
        const e = entryOf(pose, p.sourceBone);
        v = p.sourceAxis === 'rotX' ? e.rotDeg[0] : p.sourceAxis === 'rotY' ? e.rotDeg[1]
          : p.sourceAxis === 'rotZ' ? e.rotDeg[2] : e.pos[{ x: 0, y: 1, z: 2 }[p.sourceAxis] ?? 1];
      } else throw new Error('transform: can params.sourceValue hoac params.sourceBone');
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
      // Kep vi tri len doan thang [a,b] (params.a, params.b) hoac duong thang qua a huong dir.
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
    case 'action': {
      // Pose theo frame cua clip khac: params.clip (clip thuan), frame (so),
      // frameRange [start,end] map tu driver value (params.driverValue 0..1).
      const clip = p.clip;
      if (!clip || !clip.tracks || !clip.tracks[constraint.source]) throw new Error('action: can params.clip co track cho source');
      const track = clip.tracks[constraint.source];
      let frame = isFiniteNum(p.frame) ? p.frame : 0;
      if (Array.isArray(p.frameRange) && isFiniteNum(p.driverValue)) {
        frame = p.frameRange[0] + (p.frameRange[1] - p.frameRange[0]) * clamp(p.driverValue, 0, 1);
      }
      const idx = clamp(Math.round(frame), 0, track.rotationsDeg.length - 1);
      const goal = track.rotationsDeg[idx];
      if (isVec3(goal)) src.rotDeg = blendEuler(src.rotDeg, goal, inf, axes);
      if (Array.isArray(track.positions) && isVec3(track.positions[idx])) {
        src.pos = blendVec(src.pos, track.positions[idx], inf, axes);
      }
      break;
    }
    case 'trackTo':
    case 'dampedTrack':
    case 'lockedTrack':
    case 'aim':
    case 'lookAt':
    case 'targetTracking':
    case 'directionTracking': {
      const t = resolveTarget(pose, constraint.target, context);
      const dir = sub(t, src.pos);
      if (len(dir) < 1e-12) break;
      const goalQuat = quatFromDir(dir);
      const goalEuler = quatToEulerDeg(goalQuat);
      if (constraint.type === 'dampedTrack') {
        // Noi suy co trong so: slerp tu quat hien tai toi quat dich theo influence.
        const curQuat = eulerDegToQuat(src.rotDeg);
        const mixed = quatSlerp(curQuat, goalQuat, inf);
        src.rotDeg = quatToEulerDeg(mixed);
      } else if (constraint.type === 'lockedTrack') {
        // Khoa 1 truc (params.lockAxis, mac dinh 'y'): chi xoay quanh truc con lai.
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
      // Giu the tich tuy chon: khi keo dai truc Y thi thu nho X/Z theo 1/sqrt(stretch).
      const axisIdx = { x: 0, y: 1, z: 2 }[p.stretchAxis || 'y'];
      goal[axisIdx] = capped;
      if (p.preserveVolume) {
        const s = 1 / Math.sqrt(Math.max(capped, 1e-6));
        for (let i = 0; i < 3; i++) if (i !== axisIdx) goal[i] = cur[i] * s;
      }
      src.scale = blendVec(cur, goal, inf, axes);
      break;
    }
    case 'splineIK': {
      // Chuoi xuong bam duong cong Catmull-Rom qua diem dieu khien
      // (params.controlPoints [[x,y,z]...], params.boneChain [names...],
      //  params.t 0..1 vi tri cua source tren duong cong).
      const pts = p.controlPoints;
      const chain = p.boneChain || [constraint.source];
      if (!Array.isArray(pts) || pts.length < 2) throw new Error('splineIK: can params.controlPoints >= 2 diem');
      const t01 = clamp(isFiniteNum(p.t) ? p.t : 0, 0, 1);
      const goal = catmullRomPoint(pts, t01);
      src.pos = blendVec(src.pos, goal, inf, axes);
      // Cac xuong con lai trong chain dat cach deu doc duong cong (du lieu vi tri).
      const n = chain.length;
      for (let i = 0; i < n; i++) {
        const b = chain[i];
        if (!out[b] || b === constraint.source) continue;
        const ti = clamp(t01 + (i / Math.max(n - 1, 1)) * 0.1, 0, 1);
        out[b] = entryOf(out, b);
        out[b].pos = blendVec(out[b].pos, catmullRomPoint(pts, ti), inf, axes);
      }
      break;
    }
    case 'ikSolver': {
      // Goi solveTwoBone module 09 QUA THAM SO: context.solveTwoBone.
      // context: {solveTwoBone, rootPos, midPos, endPos, polePos, lenA, lenB}
      if (typeof context.solveTwoBone !== 'function') {
        throw new Error('ikSolver: can context.solveTwoBone (ham solveTwoBone cua module 09) — khong import cung');
      }
      const rootPos = context.rootPos || src.pos;
      const midPos = context.midPos || src.pos;
      const endPos = context.endPos || src.pos;
      const target = resolveTarget(pose, constraint.target, context);
      const solved = context.solveTwoBone(rootPos, midPos, endPos, target, context.polePos || null,
        context.lenA || 0.3, context.lenB || 0.3);
      src.pos = blendVec(src.pos, solved.endPos, inf, axes);
      break;
    }
    case 'followTarget':
    case 'followBone':
    case 'followObject':
    case 'followCurve':
    case 'followPath': {
      if (constraint.type === 'followPath' || constraint.type === 'followCurve') {
        const pts = p.controlPoints || p.pathPoints;
        if (!Array.isArray(pts) || pts.length < 2) throw new Error(`${constraint.type}: can params.controlPoints >= 2 diem`);
        const goal = catmullRomPoint(pts, clamp(isFiniteNum(p.t) ? p.t : 0, 0, 1));
        src.pos = blendVec(src.pos, goal, inf, axes);
      } else {
        const t = resolveTarget(pose, constraint.target, context);
        src.pos = blendVec(src.pos, add(t, offVec), inf, axes);
      }
      break;
    }
    case 'surfaceAttachment':
    case 'objectAttachment':
    case 'boneAttachment': {
      // Gan len be mat/vat/xuong: dat pos = target + offset; surface them
      // params.surfaceNormal de xoay theo phap tuyen (du lieu, khong co mesh that).
      const t = resolveTarget(pose, constraint.target, context);
      src.pos = blendVec(src.pos, add(t, offVec), inf, axes);
      if (constraint.type === 'surfaceAttachment' && isVec3(p.surfaceNormal)) {
        src.rotDeg = blendEuler(src.rotDeg, quatToEulerDeg(quatFromDir(p.surfaceNormal)), inf, axes);
      }
      break;
    }
    case 'dynamicParent': {
      // Doi parent theo key: params.parents = [{key, target, offset}], params.key hien tai.
      const list = Array.isArray(p.parents) ? p.parents : [];
      const entry = list.find((e) => e.key === p.key) || list[0];
      if (!entry) break;
      const t = resolveTarget(pose, entry.target, context);
      src.pos = blendVec(src.pos, add(t, isVec3(entry.offset) ? entry.offset : [0, 0, 0]), inf, axes);
      break;
    }
    case 'parentBlending': {
      // Tron giua 2 parent: params.parentA, params.parentB, params.blend 0..1.
      const a = resolveTarget(pose, p.parentA, context);
      const b = resolveTarget(pose, p.parentB, context);
      const t01 = clamp(isFiniteNum(p.blend) ? p.blend : 0, 0, 1);
      const goal = [lerp(a[0], b[0], t01), lerp(a[1], b[1], t01), lerp(a[2], b[2], t01)];
      src.pos = blendVec(src.pos, goal, inf, axes);
      break;
    }
    case 'parentOffset': {
      const t = constraint.target ? resolveTarget(pose, constraint.target, context) : src.pos;
      src.pos = blendVec(src.pos, add(t, isVec3(p.offset) ? p.offset : offVec), inf, axes);
      break;
    }
    case 'spaceSwitching': {
      // Doi space giu world transform: params.space 'world'|'local'|'parent',
      // params.spaceOrigin [x,y,z] (goc cua space moi). pos moi = worldPos - origin.
      const origin = isVec3(p.spaceOrigin) ? p.spaceOrigin : [0, 0, 0];
      const world = worldPosOf(pose, constraint.source, context.profile || null);
      const goal = sub(world, origin);
      src.pos = blendVec(src.pos, goal, inf, axes);
      break;
    }
    default:
      throw new Error(`applyConstraint: chua cai dat loai '${constraint.type}'`);
  }
  out[constraint.source] = src;
  return out;
}

// Catmull-Rom qua cac diem dieu khien, t 0..1.
export function catmullRomPoint(points, t) {
  if (!Array.isArray(points) || points.length < 2) throw new Error('catmullRomPoint: can >= 2 diem');
  const tt = clamp(t, 0, 1);
  const n = points.length - 1;
  const seg = Math.min(Math.floor(tt * n), n - 1);
  const u = tt * n - seg;
  const p0 = points[Math.max(seg - 1, 0)];
  const p1 = points[seg];
  const p2 = points[seg + 1];
  const p3 = points[Math.min(seg + 2, n)];
  const u2 = u * u, u3 = u2 * u;
  return [0, 1, 2].map((i) => 0.5 * (
    2 * p1[i] + (-p0[i] + p2[i]) * u + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * u2
    + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * u3
  ));
}

// ---- Constraint stack ----
export function createConstraintStack(source = null) {
  return { source, constraints: [] };
}
export function addConstraint(stack, constraint) {
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('addConstraint: stack phai co constraints[]');
  if (stack.constraints.some((c) => c.id === constraint.id)) throw new Error(`addConstraint: trung id '${constraint.id}'`);
  stack.constraints.push(deepCopy(constraint));
  sortStack(stack);
  return stack;
}
export function removeConstraint(stack, id) {
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('removeConstraint: stack khong hop le');
  const before = stack.constraints.length;
  stack.constraints = stack.constraints.filter((c) => c.id !== id);
  if (stack.constraints.length === before) throw new Error(`removeConstraint: khong co constraint '${id}'`);
  return stack;
}
export function reorderConstraint(stack, id, newIndex) {
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('reorderConstraint: stack khong hop le');
  const i = stack.constraints.findIndex((c) => c.id === id);
  if (i < 0) throw new Error(`reorderConstraint: khong co constraint '${id}'`);
  const [c] = stack.constraints.splice(i, 1);
  const idx = clamp(newIndex, 0, stack.constraints.length);
  stack.constraints.splice(idx, 0, c);
  // Priority duoc danh lai theo thu tu moi (0 = chay truoc).
  stack.constraints.forEach((cc, k) => { cc.priority = k; });
  return stack;
}
export function duplicateConstraint(stack, id, newId = null) {
  const src = stack.constraints.find((c) => c.id === id);
  if (!src) throw new Error(`duplicateConstraint: khong co constraint '${id}'`);
  const copy = deepCopy(src);
  copy.id = newId || `${src.id}_copy`;
  if (stack.constraints.some((c) => c.id === copy.id)) throw new Error(`duplicateConstraint: trung id '${copy.id}'`);
  stack.constraints.push(copy);
  return copy;
}
export function mirrorConstraint(constraint) {
  const c = deepCopy(constraint);
  const mirrorName = (n) => (typeof n === 'string'
    ? (n.endsWith('_L') ? n.slice(0, -2) + '_R' : n.endsWith('_R') ? n.slice(0, -2) + '_L' : n) : n);
  c.source = mirrorName(c.source);
  if (typeof c.target === 'string') c.target = mirrorName(c.target);
  if (isVec3(c.offset)) c.offset = [-c.offset[0], c.offset[1], c.offset[2]];
  c.id = `${c.id}_mirrored`;
  return c;
}
export function setInfluence(stack, id, influence) {
  const c = findConstraint(stack, id);
  if (!isFiniteNum(influence) || influence < 0 || influence > 1) throw new Error('setInfluence: influence phai trong [0,1]');
  c.influence = influence;
  return c;
}
export function setWeight(stack, id, weight) {
  const c = findConstraint(stack, id);
  if (!isFiniteNum(weight) || weight < 0) throw new Error('setWeight: weight phai >= 0');
  c.weight = weight;
  return c;
}
export function setPriority(stack, id, priority) {
  const c = findConstraint(stack, id);
  if (!Number.isInteger(priority)) throw new Error('setPriority: priority phai la so nguyen');
  c.priority = priority;
  sortStack(stack);
  return c;
}
export function muteConstraint(stack, id, muted = true) {
  const c = findConstraint(stack, id);
  c.muted = !!muted;
  return c;
}
export function lockConstraint(stack, id, locked = true) {
  const c = findConstraint(stack, id);
  c.locked = !!locked;
  return c;
}
export function findConstraint(stack, id) {
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('findConstraint: stack khong hop le');
  const c = stack.constraints.find((x) => x.id === id);
  if (!c) throw new Error(`findConstraint: khong co constraint '${id}'`);
  return c;
}
function sortStack(stack) {
  stack.constraints.sort((a, b) => (a.priority - b.priority) || (a.weight - b.weight));
}
export function applyConstraintStack(pose, stack, context = {}) {
  checkPose(pose, 'applyConstraintStack');
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('applyConstraintStack: stack phai co constraints[]');
  let out = deepCopy(pose);
  const ordered = [...stack.constraints].sort((a, b) => (a.priority - b.priority) || (a.weight - b.weight));
  for (const c of ordered) {
    if (c.muted || c.influence === 0) continue;
    out = applyConstraint(out, c, context);
  }
  return out;
}
export function validateConstraints(stack, pose = null) {
  const errors = [];
  if (!stack || !Array.isArray(stack.constraints)) return { ok: false, errors: ['stack phai co constraints[]'] };
  const ids = new Set();
  for (const c of stack.constraints) {
    if (!c || typeof c !== 'object') { errors.push('constraint khong phai object'); continue; }
    if (ids.has(c.id)) errors.push(`trung id: ${c.id}`);
    ids.add(c.id);
    if (!CONSTRAINT_TYPES.includes(c.type)) errors.push(`${c.id}: loai khong ho tro '${c.type}'`);
    if (!c.source) errors.push(`${c.id}: thieu source`);
    if (pose && c.source && !pose[c.source]) errors.push(`${c.id}: source '${c.source}' khong co trong pose`);
    if (c.influence < 0 || c.influence > 1) errors.push(`${c.id}: influence ngoai [0,1]`);
    if (c.weight < 0) errors.push(`${c.id}: weight am`);
    if (typeof c.target === 'string' && pose && !pose[c.target] && !c.target.startsWith('__')) {
      errors.push(`${c.id}: target '${c.target}' khong co trong pose`);
    }
  }
  return { ok: errors.length === 0, errors };
}
export function debugConstraint(stack, id) {
  const c = findConstraint(stack, id);
  const deps = [];
  if (typeof c.target === 'string') deps.push(c.target);
  if (c.params) {
    for (const k of ['parentA', 'parentB', 'sourceBone']) if (typeof c.params[k] === 'string') deps.push(c.params[k]);
    if (Array.isArray(c.params.parents)) for (const e of c.params.parents) if (e.target) deps.push(e.target);
  }
  return {
    id: c.id, type: c.type, source: c.source, target: c.target,
    influence: c.influence, weight: c.weight, priority: c.priority,
    muted: c.muted, locked: c.locked, dependencies: [...new Set(deps)],
    errors: validateConstraints(stack).errors.filter((e) => e.startsWith(c.id)),
  };
}
export function constraintGraph(stack) {
  if (!stack || !Array.isArray(stack.constraints)) throw new Error('constraintGraph: stack khong hop le');
  const nodes = stack.constraints.map((c) => c.source);
  const edges = [];
  for (const c of stack.constraints) {
    const targets = [];
    if (typeof c.target === 'string') targets.push(c.target);
    if (c.params) {
      for (const k of ['parentA', 'parentB', 'sourceBone']) if (typeof c.params[k] === 'string') targets.push(c.params[k]);
    }
    for (const t of [...new Set(targets)]) edges.push({ from: t, to: c.source, via: c.id, type: c.type });
  }
  // Phat hien vong lap don gian (DFS).
  const adj = {};
  for (const e of edges) { (adj[e.from] = adj[e.from] || []).push(e.to); }
  const cycles = [];
  const visited = new Set();
  const path = [];
  const dfs = (n) => {
    if (path.includes(n)) { cycles.push([...path.slice(path.indexOf(n)), n]); return; }
    if (visited.has(n)) return;
    visited.add(n);
    path.push(n);
    for (const m of adj[n] || []) dfs(m);
    path.pop();
  };
  for (const n of [...new Set([...nodes, ...edges.map((e) => e.from)])]) dfs(n);
  return { nodes: [...new Set(nodes)], edges, cycles };
}

/**
 * bakeConstraints(clip, stack, basePose, context) — ap constraint len tung
 * frame cua clip thuan, tra clip moi (procedural: true, name + '_baked').
 * Clip chi co rotationsDeg thi bake tren pose rot; co positions thi bake ca pos.
 */
export function bakeConstraints(clip, stack, basePose, context = {}) {
  if (!clip || !clip.tracks) throw new Error('bakeConstraints: clip can co tracks');
  checkPose(basePose, 'bakeConstraints');
  const out = deepCopy(clip);
  out.name = `${clip.name || 'clip'}_baked`;
  out.procedural = true;
  const boneNames = Object.keys(clip.tracks);
  const frames = boneNames.length ? clip.tracks[boneNames[0]].rotationsDeg.length : 0;
  for (let f = 0; f < frames; f++) {
    const pose = deepCopy(basePose);
    for (const b of boneNames) {
      const tr = clip.tracks[b];
      if (!pose[b]) pose[b] = { rotDeg: [0, 0, 0], pos: [0, 0, 0] };
      if (Array.isArray(tr.rotationsDeg) && isVec3(tr.rotationsDeg[f])) pose[b].rotDeg = [...tr.rotationsDeg[f]];
      if (Array.isArray(tr.positions) && isVec3(tr.positions[f])) pose[b].pos = [...tr.positions[f]];
    }
    const baked = applyConstraintStack(pose, stack, context);
    for (const b of boneNames) {
      if (!baked[b]) continue;
      out.tracks[b].rotationsDeg[f] = [...baked[b].rotDeg];
      if (Array.isArray(out.tracks[b].positions) && isVec3(baked[b].pos)) out.tracks[b].positions[f] = [...baked[b].pos];
    }
  }
  return out;
}

// ---- Preset ----
export function constraintPresets(kind, source, target, opts = {}) {
  const stack = createConstraintStack(source);
  const mk = (type, extra = {}) => createConstraint(type, { source, target, ...opts, ...extra });
  if (kind === 'ikArm' || kind === 'ikLeg') {
    addConstraint(stack, mk('ikSolver', { id: `${kind}_${source}_ik` }));
    addConstraint(stack, mk('limitRotation', {
      id: `${kind}_${source}_limit`,
      params: { min: kind === 'ikArm' ? [0, -90, -145] : [0, -45, -135], max: kind === 'ikArm' ? [145, 90, 0] : [135, 45, 0] },
    }));
  } else if (kind === 'footPlant') {
    addConstraint(stack, mk('floor', { id: `footPlant_${source}_floor`, params: { floorY: 0 } }));
    addConstraint(stack, mk('copyLocation', { id: `footPlant_${source}_copy`, influence: 0.5 }));
  } else if (kind === 'lookAt') {
    addConstraint(stack, mk('dampedTrack', { id: `lookAt_${source}_track` }));
  } else if (kind === 'stretchy') {
    addConstraint(stack, mk('stretchTo', { id: `stretchy_${source}_stretch`, params: { preserveVolume: true, stretchAxis: 'y' } }));
  } else {
    throw new Error(`constraintPresets: kind khong ho tro: '${kind}' (ikArm/ikLeg/footPlant/lookAt/stretchy)`);
  }
  return stack;
}
export function listConstraintPresets() { return ['ikArm', 'ikLeg', 'footPlant', 'lookAt', 'stretchy']; }
export function listConstraintTypes() { return [...CONSTRAINT_TYPES]; }
