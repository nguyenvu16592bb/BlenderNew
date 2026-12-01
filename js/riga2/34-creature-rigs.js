// 34-creature-rigs.js
// RIGA 2.1 (nhóm D) — Profile + clip PROCEDURAL cho creature / non-humanoid:
// quadruped mở rộng (paw/toe/claw), dragon (wing rig đầy đủ), snake,
// tentacle, robot/mechanical, bird, spider 8 chân.
// ES module thuần: không DOM, không import three, không mutate input.
// Theo schema PROFILE + CLIP thuần trong CONTRACT.md (mét, độ, Y lên,
// mặt hướng +Z, gốc mặt đất). Mọi clip tự sinh bằng sin/cos theo phase
// hoặc keyframe smoothstep — KHÔNG phải mocap.
//
// Export chính:
//   buildCreatureProfile(kind) — 'quadruped' | 'dragon' | 'snake' |
//     'tentacle' | 'robot' | 'bird' | 'spider8' (trả bản clone).
//   listCreatureKinds(), validateCreatureProfile(profile), boneMap(profile),
//   checkJointLimit(profile, boneName, angleDeg).
//   buildCreatureWalkClip / buildCreatureGallopClip / buildFlapClip /
//   buildSlitherClip / buildTakeoffClip / buildLandingClip /
//   buildMotorSpinClip (clip thuần, loop đúng với clip lặp).
//   solveDynamicChain(points, target, lengths, opts) — FABRIK + lò xo.
//   solveSplineIk(boneLengths, controlPoints, opts) — đặt xương dọc
//     đường cong Catmull-Rom (spline IK cho đuôi / xúc tu / rắn).
//   sampleCatmullRom(p0, p1, p2, p3, t).
//
// GIỚI HẠN (thật):
// - Profile là DỮ LIỆU thuần, không skin weight, không mesh.
// - Không có ground-contact solver: bàn chân có thể trượt / xuyên đất nhẹ
//   ở Walk/Gallop (giới hạn đã biết của procedural).
// - Wing membrane / feather / piston / gear là xương dữ liệu: clip chỉ
//   xoay chúng, không mô phỏng khí động học hay cơ học thật.
// - solveDynamicChain là FABRIK hình học + làm mượt lò xo đơn giản,
//   không có khối lượng / va chạm thật.
// - Hinge limit là ước lượng, không đo thật trên thú / robot thật.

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

function makeClip(name, duration, fps, tracks) {
  return { name, duration, fps, procedural: true, tracks };
}

function clone(p) {
  return JSON.parse(JSON.stringify(p));
}

function hasBone(profile, name) {
  return (profile.bones || []).some((b) => b.name === name);
}

function hipY(profile) {
  const hips = (profile.bones || []).find((b) => b.name === 'hips');
  if (hips && Array.isArray(hips.pos)) return hips.pos[1];
  return (profile.proportions?.legRatio ?? 0.53) * (profile.heightM ?? 1.8);
}

function validateProfileData(p) {
  const errors = [];
  if (!p || typeof p !== 'object') return { ok: false, errors: ['profile phải là object'] };
  if (typeof p.id !== 'string' || p.id === '') errors.push('id thiếu hoặc không phải string');
  if (!Array.isArray(p.bones) || p.bones.length === 0) {
    errors.push('bones phải là mảng không rỗng');
    return { ok: false, errors };
  }
  const names = new Set();
  for (const b of p.bones) {
    if (!b || typeof b.name !== 'string' || b.name === '') {
      errors.push(`bone không có name hợp lệ: ${JSON.stringify(b)}`);
      continue;
    }
    if (names.has(b.name)) errors.push(`tên xương trùng: ${b.name}`);
    names.add(b.name);
    if (!Array.isArray(b.pos) || b.pos.length !== 3 || b.pos.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
      errors.push(`bone ${b.name}: pos phải là [x, y, z] hữu hạn`);
    }
    if (typeof b.lengthM !== 'number' || !Number.isFinite(b.lengthM) || b.lengthM <= 0) {
      errors.push(`bone ${b.name}: lengthM phải > 0, nhận được ${String(b.lengthM)}`);
    }
    if (b.parent !== null && b.parent !== undefined && typeof b.parent !== 'string') {
      errors.push(`bone ${b.name}: parent phải là string hoặc null`);
    }
  }
  for (const b of p.bones) {
    if (b.parent !== null && b.parent !== undefined && !names.has(b.parent)) {
      errors.push(`bone ${b.name}: parent thiếu trong profile: ${b.parent}`);
    }
  }
  if (!Array.isArray(p.clips) || p.clips.length === 0) errors.push('clips phải là mảng không rỗng');
  if (p.ikChains && typeof p.ikChains === 'object') {
    for (const [chainName, chain] of Object.entries(p.ikChains)) {
      for (const key of ['root', 'mid', 'end', 'effector']) {
        if (chain[key] !== undefined && !names.has(chain[key])) {
          errors.push(`ikChain ${chainName}: ${key}='${chain[key]}' không có trong bones`);
        }
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

// ===========================================================================
// QUADRUPED MỞ RỘNG (sói) — từ module 04 + paw/toe/claw + tailRoot.
// Vai cao ~0.9 m; frontFoot_* là paw control, frontToe_* / frontClaw_*
// là con của paw. Chân trước gập ngược chân sau (xem hinge).
// ===========================================================================
function quadLegBones(prefix, side, attachZ, front) {
  const up = `${prefix}UpperLeg_${side}`;
  const lo = `${prefix}LowerLeg_${side}`;
  const ft = `${prefix}Foot_${side}`;
  const toe = `${prefix}Toe_${side}`;
  const claw = `${prefix}Claw_${side}`;
  const lowerHinge = front ? { axis: 'x', minDeg: -130, maxDeg: 0 } : { axis: 'x', minDeg: 0, maxDeg: 130 };
  return [
    { name: up, parent: front ? 'chest' : 'hips', pos: [side === 'L' ? -0.16 : 0.16, -0.05, attachZ], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.45, side },
    { name: lo, parent: up, pos: [0, -0.45, 0], rollDeg: 0, hingeAxis: lowerHinge.axis, minDeg: lowerHinge.minDeg, maxDeg: lowerHinge.maxDeg, lengthM: 0.40, side },
    { name: ft, parent: lo, pos: [0, -0.40, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.10, side },
    { name: toe, parent: ft, pos: [0, -0.01, 0.09], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.06, side },
    { name: claw, parent: toe, pos: [0, -0.01, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -20, maxDeg: 30, lengthM: 0.04, side },
  ];
}

export const QUADRUPED_EXTENDED_PROFILE = {
  id: 'quadruped-ext',
  kind: 'quadruped',
  label: 'Quadruped Extended (Wolf, paw/toe/claw)',
  heightM: 0.9,
  legCount: 4,
  armCount: 0,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.85, -0.45], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.35, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.05, 0.35], rollDeg: 0, hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.35, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.03, 0.35], rollDeg: 0, hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.25, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.10, 0.25], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.20, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.12, 0.20], rollDeg: 0, hingeAxis: null, minDeg: -50, maxDeg: 50, lengthM: 0.28, side: 'C' },
    { name: 'jaw', parent: 'head', pos: [0, -0.06, 0.18], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 5, lengthM: 0.12, side: 'C' },
    { name: 'ear_L', parent: 'head', pos: [-0.08, 0.14, -0.02], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.10, side: 'L' },
    { name: 'ear_R', parent: 'head', pos: [0.08, 0.14, -0.02], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.10, side: 'R' },
    { name: 'tailRoot', parent: 'hips', pos: [0, 0.05, -0.28], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.10, side: 'C' },
    { name: 'tail_1', parent: 'tailRoot', pos: [0, 0, -0.05], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.28, side: 'C' },
    { name: 'tail_2', parent: 'tail_1', pos: [0, 0.02, -0.28], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.26, side: 'C' },
    { name: 'tail_3', parent: 'tail_2', pos: [0, 0, -0.26], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.22, side: 'C' },
    ...quadLegBones('front', 'L', 0.12, true),
    ...quadLegBones('front', 'R', 0.12, true),
    ...quadLegBones('hind', 'L', -0.08, false),
    ...quadLegBones('hind', 'R', -0.08, false),
  ],
  hinge: {
    elbowFront: { axis: 'x', minDeg: -130, maxDeg: 0 },
    kneeHind: { axis: 'x', minDeg: 0, maxDeg: 130 },
    elbow: { axis: 'x', minDeg: -130, maxDeg: 0 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 130 },
    wrist: { axis: 'x', minDeg: -45, maxDeg: 45 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
  },
  proportions: { headRatio: 0.22, armRatio: 0, legRatio: 0.94, torsoRatio: 0.78 },
  ikChains: {
    leg_FL: { root: 'chest', mid: 'frontUpperLeg_L', end: 'frontLowerLeg_L', effector: 'frontFoot_L', pole: [-0.25, 0.45, 0.45] },
    leg_FR: { root: 'chest', mid: 'frontUpperLeg_R', end: 'frontLowerLeg_R', effector: 'frontFoot_R', pole: [0.25, 0.45, 0.45] },
    leg_BL: { root: 'hips', mid: 'hindUpperLeg_L', end: 'hindLowerLeg_L', effector: 'hindFoot_L', pole: [-0.25, 0.45, -0.75] },
    leg_BR: { root: 'hips', mid: 'hindUpperLeg_R', end: 'hindLowerLeg_R', effector: 'hindFoot_R', pole: [0.25, 0.45, -0.75] },
    tail: { root: 'tailRoot', mid: 'tail_1', end: 'tail_2', effector: 'tail_3', pole: [0, 1.1, -1.2] },
    neck: { root: 'chest', mid: 'neck', end: 'head', effector: 'head', pole: [0, 1.3, 0.9] },
  },
  clips: ['Idle', 'Walk', 'Run', 'Gallop', 'Pounce', 'Hurt', 'Death'],
};

// ===========================================================================
// DRAGON — thân lớn, 4 chân + cánh 2 khớp (wingArm/wingFore) + ngón cánh
// + màng cánh, cổ 3 đốt, sừng, đuôi 4 đốt, flightRoot (control bay).
// Chiều cao vai ~2.4 m (hips y 1.9 + thân); sải cánh ~7 m.
// ===========================================================================
function dragonWingBones(side) {
  const s = side === 'L' ? -1 : 1;
  const root = `wingRoot_${side}`;
  const arm = `wingArm_${side}`;
  const fore = `wingFore_${side}`;
  return [
    { name: root, parent: 'chest', pos: [0.35 * s, 0.15, -0.10], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.20, side },
    { name: arm, parent: root, pos: [0.90 * s, 0.10, 0], rollDeg: 0, hingeAxis: 'z', minDeg: -100, maxDeg: 100, lengthM: 0.90, side },
    { name: fore, parent: arm, pos: [0.90 * s, 0, 0.05], rollDeg: 0, hingeAxis: 'z', minDeg: -120, maxDeg: 120, lengthM: 0.90, side },
    { name: `wingFinger_${side}_1`, parent: fore, pos: [0.70 * s, 0, 0.15], rollDeg: 0, hingeAxis: 'z', minDeg: -60, maxDeg: 60, lengthM: 0.70, side },
    { name: `wingFinger_${side}_2`, parent: `wingFinger_${side}_1`, pos: [0.60 * s, 0, 0.12], rollDeg: 0, hingeAxis: 'z', minDeg: -60, maxDeg: 60, lengthM: 0.60, side },
    { name: `wingFinger_${side}_3`, parent: `wingFinger_${side}_2`, pos: [0.50 * s, 0, 0.10], rollDeg: 0, hingeAxis: 'z', minDeg: -60, maxDeg: 60, lengthM: 0.50, side },
    // Màng cánh: xương ngắn vươn về phía sau–xuống từ arm/fore/finger.
    { name: `wingMembrane_${side}_1`, parent: arm, pos: [0.30 * s, -0.15, -0.35], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.50, side },
    { name: `wingMembrane_${side}_2`, parent: fore, pos: [0.30 * s, -0.12, -0.30], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.45, side },
    { name: `wingMembrane_${side}_3`, parent: `wingFinger_${side}_1`, pos: [0.25 * s, -0.10, -0.25], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.40, side },
  ];
}

function dragonLegBones(prefix, side, attachZ, front) {
  const up = `${prefix}UpperLeg_${side}`;
  const lo = `${prefix}LowerLeg_${side}`;
  const ft = `${prefix}Foot_${side}`;
  const claw = `${prefix}Claw_${side}`;
  return [
    { name: up, parent: front ? 'chest' : 'hips', pos: [side === 'L' ? -0.30 : 0.30, -0.10, attachZ], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.90, side },
    { name: lo, parent: up, pos: [0, -0.90, 0], rollDeg: 0, hingeAxis: 'x', minDeg: front ? -130 : 0, maxDeg: front ? 0 : 130, lengthM: 0.80, side },
    { name: ft, parent: lo, pos: [0, -0.80, 0.10], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.20, side },
    { name: claw, parent: ft, pos: [0, -0.02, 0.18], rollDeg: 0, hingeAxis: 'x', minDeg: -20, maxDeg: 30, lengthM: 0.12, side },
  ];
}

export const DRAGON_PROFILE = {
  id: 'dragon',
  kind: 'dragon',
  label: 'Dragon (wings, horns, flight root)',
  heightM: 4.2,
  legCount: 4,
  armCount: 0,
  wingSpanM: 7.0,
  bones: [
    { name: 'flightRoot', parent: null, pos: [0, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -180, maxDeg: 180, lengthM: 0.10, side: 'C' },
    { name: 'hips', parent: null, pos: [0, 1.90, -0.60], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.60, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.35, 0.55], rollDeg: 0, hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.60, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.25, 0.55], rollDeg: 0, hingeAxis: null, minDeg: -20, maxDeg: 20, lengthM: 0.45, side: 'C' },
    { name: 'neck_1', parent: 'chest', pos: [0, 0.25, 0.45], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.40, side: 'C' },
    { name: 'neck_2', parent: 'neck_1', pos: [0, 0.25, 0.40], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.38, side: 'C' },
    { name: 'neck_3', parent: 'neck_2', pos: [0, 0.22, 0.35], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.35, side: 'C' },
    { name: 'head', parent: 'neck_3', pos: [0, 0.20, 0.30], rollDeg: 0, hingeAxis: null, minDeg: -50, maxDeg: 50, lengthM: 0.55, side: 'C' },
    { name: 'jaw', parent: 'head', pos: [0, -0.10, 0.30], rollDeg: 0, hingeAxis: 'x', minDeg: -35, maxDeg: 5, lengthM: 0.25, side: 'C' },
    { name: 'horn_L', parent: 'head', pos: [-0.18, 0.30, -0.05], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.60, side: 'L' },
    { name: 'horn_R', parent: 'head', pos: [0.18, 0.30, -0.05], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.60, side: 'R' },
    ...dragonWingBones('L'),
    ...dragonWingBones('R'),
    { name: 'tailRoot', parent: 'hips', pos: [0, 0.10, -0.55], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.15, side: 'C' },
    { name: 'tail_1', parent: 'tailRoot', pos: [0, 0, -0.10], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.55, side: 'C' },
    { name: 'tail_2', parent: 'tail_1', pos: [0, 0.02, -0.55], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.50, side: 'C' },
    { name: 'tail_3', parent: 'tail_2', pos: [0, 0, -0.50], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.45, side: 'C' },
    { name: 'tail_4', parent: 'tail_3', pos: [0, -0.02, -0.45], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.40, side: 'C' },
    ...dragonLegBones('front', 'L', 0.20, true),
    ...dragonLegBones('front', 'R', 0.20, true),
    ...dragonLegBones('hind', 'L', -0.15, false),
    ...dragonLegBones('hind', 'R', -0.15, false),
  ],
  hinge: {
    elbowFront: { axis: 'x', minDeg: -130, maxDeg: 0 },
    kneeHind: { axis: 'x', minDeg: 0, maxDeg: 130 },
    wingFold: { axis: 'z', minDeg: -100, maxDeg: 100 },
    wingFlap: { axis: 'z', minDeg: -70, maxDeg: 70 },
    wingTwist: { axis: 'x', minDeg: -35, maxDeg: 35 },
    elbow: { axis: 'x', minDeg: -130, maxDeg: 0 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 130 },
  },
  wing: { foldDeg: 75, spreadDeg: 0, flapAmpDeg: 35, twistDeg: 15 },
  proportions: { headRatio: 0.13, armRatio: 0, legRatio: 0.43, torsoRatio: 0.36 },
  ikChains: {
    wing_L: { root: 'wingRoot_L', mid: 'wingArm_L', end: 'wingFore_L', effector: 'wingFinger_L_1', pole: [-2.0, 2.5, 0.5] },
    wing_R: { root: 'wingRoot_R', mid: 'wingArm_R', end: 'wingFore_R', effector: 'wingFinger_R_1', pole: [2.0, 2.5, 0.5] },
    leg_FL: { root: 'chest', mid: 'frontUpperLeg_L', end: 'frontLowerLeg_L', effector: 'frontFoot_L', pole: [-0.5, 1.0, 0.8] },
    leg_FR: { root: 'chest', mid: 'frontUpperLeg_R', end: 'frontLowerLeg_R', effector: 'frontFoot_R', pole: [0.5, 1.0, 0.8] },
    leg_BL: { root: 'hips', mid: 'hindUpperLeg_L', end: 'hindLowerLeg_L', effector: 'hindFoot_L', pole: [-0.5, 1.0, -1.2] },
    leg_BR: { root: 'hips', mid: 'hindUpperLeg_R', end: 'hindLowerLeg_R', effector: 'hindFoot_R', pole: [0.5, 1.0, -1.2] },
    tail: { root: 'tailRoot', mid: 'tail_1', end: 'tail_2', effector: 'tail_4', pole: [0, 2.4, -2.5] },
    neck: { root: 'chest', mid: 'neck_1', end: 'neck_2', effector: 'head', pole: [0, 3.0, 1.5] },
  },
  clips: ['Idle', 'Walk', 'Fly', 'Flap', 'Takeoff', 'Landing', 'Attack', 'Hurt', 'Death'],
};

// ===========================================================================
// SNAKE — xương sống linh hoạt: bodyRoot + body_1..8 (dọc +Z, nằm sát đất)
// + đầu + đuôi 4 đốt đi về −Z. Không chân.
// ===========================================================================
const SNAKE_BODY = [];
{
  let parent = 'bodyRoot';
  for (let i = 1; i <= 8; i++) {
    SNAKE_BODY.push({
      name: `body_${i}`, parent, pos: [0, 0, i === 1 ? 0.05 : 0.28],
      rollDeg: 0, hingeAxis: null, minDeg: -35, maxDeg: 35, lengthM: 0.28, side: 'C',
    });
    parent = `body_${i}`;
  }
}

export const SNAKE_PROFILE = {
  id: 'snake',
  kind: 'snake',
  label: 'Snake (flexible spine, tail chain)',
  heightM: 0.25,
  legCount: 0,
  armCount: 0,
  lengthM: 2.5,
  bones: [
    { name: 'bodyRoot', parent: null, pos: [0, 0.12, -0.90], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.20, side: 'C' },
    ...SNAKE_BODY,
    { name: 'head', parent: 'body_8', pos: [0, 0.02, 0.28], rollDeg: 0, hingeAxis: null, minDeg: -50, maxDeg: 50, lengthM: 0.22, side: 'C' },
    { name: 'jaw', parent: 'head', pos: [0, -0.04, 0.14], rollDeg: 0, hingeAxis: 'x', minDeg: -40, maxDeg: 5, lengthM: 0.12, side: 'C' },
    { name: 'tail_1', parent: 'bodyRoot', pos: [0, 0, -0.05], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.30, side: 'C' },
    { name: 'tail_2', parent: 'tail_1', pos: [0, 0, -0.30], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.28, side: 'C' },
    { name: 'tail_3', parent: 'tail_2', pos: [0, 0, -0.28], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.24, side: 'C' },
    { name: 'tail_4', parent: 'tail_3', pos: [0, 0, -0.24], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.20, side: 'C' },
  ],
  hinge: {
    spine: { axis: 'y', minDeg: -35, maxDeg: 35 },
    tail: { axis: 'y', minDeg: -60, maxDeg: 60 },
  },
  proportions: { headRatio: 0.09, armRatio: 0, legRatio: 0, torsoRatio: 1.0 },
  ikChains: {
    spine: { root: 'bodyRoot', mid: 'body_3', end: 'body_6', effector: 'head', pole: [0, 0.8, 1.5] },
    tail: { root: 'bodyRoot', mid: 'tail_1', end: 'tail_2', effector: 'tail_4', pole: [0, 0.6, -1.8] },
  },
  clips: ['Idle', 'Slither', 'Strike', 'Coil', 'Hurt', 'Death'],
};

// ===========================================================================
// TENTACLE — thân trung tâm + 4 chuỗi xúc tu, mỗi chuỗi 6 đốt.
// ===========================================================================
function tentacleChain(id, dir) {
  const bones = [];
  let parent = 'bodyRoot';
  for (let i = 1; i <= 6; i++) {
    bones.push({
      name: `tentacle_${id}_${i}`, parent,
      pos: i === 1 ? [dir[0] * 0.12, -0.05, dir[1] * 0.12] : [dir[0] * 0.16, -0.04, dir[1] * 0.16],
      rollDeg: 0, hingeAxis: null, minDeg: -50, maxDeg: 50, lengthM: 0.18, side: 'C',
    });
    parent = `tentacle_${id}_${i}`;
  }
  return bones;
}

export const TENTACLE_PROFILE = {
  id: 'tentacle',
  kind: 'tentacle',
  label: 'Tentacle Creature (4 chains x 6)',
  heightM: 0.8,
  legCount: 0,
  armCount: 0,
  bones: [
    { name: 'bodyRoot', parent: null, pos: [0, 0.55, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.30, side: 'C' },
    { name: 'head', parent: 'bodyRoot', pos: [0, 0.18, 0.10], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.20, side: 'C' },
    ...tentacleChain('A', [-0.7, 0.7]),
    ...tentacleChain('B', [0.7, 0.7]),
    ...tentacleChain('C', [-0.7, -0.7]),
    ...tentacleChain('D', [0.7, -0.7]),
  ],
  hinge: {
    tentacle: { axis: null, minDeg: -50, maxDeg: 50 },
  },
  proportions: { headRatio: 0.25, armRatio: 0, legRatio: 0, torsoRatio: 0.4 },
  ikChains: {
    tentacle_A: { root: 'bodyRoot', mid: 'tentacle_A_2', end: 'tentacle_A_4', effector: 'tentacle_A_6', pole: [-0.8, 0.2, 0.8] },
    tentacle_B: { root: 'bodyRoot', mid: 'tentacle_B_2', end: 'tentacle_B_4', effector: 'tentacle_B_6', pole: [0.8, 0.2, 0.8] },
    tentacle_C: { root: 'bodyRoot', mid: 'tentacle_C_2', end: 'tentacle_C_4', effector: 'tentacle_C_6', pole: [-0.8, 0.2, -0.8] },
    tentacle_D: { root: 'bodyRoot', mid: 'tentacle_D_2', end: 'tentacle_D_4', effector: 'tentacle_D_6', pole: [0.8, 0.2, -0.8] },
  },
  clips: ['Idle', 'Wave', 'Grab', 'Hurt', 'Death'],
};

// ===========================================================================
// ROBOT — khung cơ khí: khớp hinge/ball/slider (bảng joints), piston,
// gear, tay robot (ngón 3 đốt), bánh xe, giảm xóc (suspension).
// ===========================================================================
function robotArmBones(side) {
  const s = side === 'L' ? -1 : 1;
  const elbowMin = side === 'L' ? 0 : -145;
  const elbowMax = side === 'L' ? 145 : 0;
  return [
    { name: `shoulder_${side}`, parent: 'chest', pos: [0.28 * s, 0.18, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.08, side },
    { name: `upperArm_${side}`, parent: `shoulder_${side}`, pos: [0.30 * s, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.30, side },
    { name: `lowerArm_${side}`, parent: `upperArm_${side}`, pos: [0.30 * s, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: elbowMin, maxDeg: elbowMax, lengthM: 0.28, side },
    { name: `hand_${side}`, parent: `lowerArm_${side}`, pos: [0.20 * s, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -70, maxDeg: 70, lengthM: 0.12, side },
    { name: `finger_${side}_1`, parent: `hand_${side}`, pos: [0.10 * s, 0, 0.02], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 90, lengthM: 0.07, side },
    { name: `finger_${side}_2`, parent: `finger_${side}_1`, pos: [0.07 * s, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 90, lengthM: 0.06, side },
    { name: `finger_${side}_3`, parent: `finger_${side}_2`, pos: [0.06 * s, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 90, lengthM: 0.05, side },
    { name: `thumb_${side}_1`, parent: `hand_${side}`, pos: [0.06 * s, 0, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 80, lengthM: 0.06, side },
    { name: `thumb_${side}_2`, parent: `thumb_${side}_1`, pos: [0.05 * s, 0, 0.02], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 80, lengthM: 0.05, side },
  ];
}

function robotLegBones(side) {
  const s = side === 'L' ? -1 : 1;
  return [
    { name: `upperLeg_${side}`, parent: 'hips', pos: [0.14 * s, -0.05, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.45, side },
    { name: `lowerLeg_${side}`, parent: `upperLeg_${side}`, pos: [0, -0.45, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 135, lengthM: 0.45, side },
    { name: `foot_${side}`, parent: `lowerLeg_${side}`, pos: [0, -0.45, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.16, side },
    { name: `piston_${side}`, parent: `upperLeg_${side}`, pos: [0, -0.10, -0.08], rollDeg: 0, hingeAxis: null, minDeg: -10, maxDeg: 10, lengthM: 0.30, side },
    { name: `wheel_${side}`, parent: `foot_${side}`, pos: [0, -0.05, -0.12], rollDeg: 0, hingeAxis: 'x', minDeg: -180, maxDeg: 180, lengthM: 0.10, side },
    { name: `suspension_${side}`, parent: 'hips', pos: [0.12 * s, -0.02, -0.06], rollDeg: 0, hingeAxis: null, minDeg: -15, maxDeg: 15, lengthM: 0.20, side },
  ];
}

export const ROBOT_PROFILE = {
  id: 'robot',
  kind: 'robot',
  label: 'Robot (mechanical, hinge/ball/slider)',
  heightM: 2.0,
  legCount: 2,
  armCount: 2,
  bones: [
    { name: 'hips', parent: null, pos: [0, 1.00, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.20, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.20, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.25, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.25, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.18, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.18, 0], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.12, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.12, 0], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.24, side: 'C' },
    { name: 'gear_L', parent: 'chest', pos: [-0.20, 0.05, -0.16], rollDeg: 0, hingeAxis: 'z', minDeg: -180, maxDeg: 180, lengthM: 0.12, side: 'L' },
    { name: 'gear_R', parent: 'chest', pos: [0.20, 0.05, -0.16], rollDeg: 0, hingeAxis: 'z', minDeg: -180, maxDeg: 180, lengthM: 0.12, side: 'R' },
    ...robotArmBones('L'),
    ...robotArmBones('R'),
    ...robotLegBones('L'),
    ...robotLegBones('R'),
  ],
  // Bảng khớp cơ khí: loại khớp + giới hạn góc (độ) / trượt (m).
  joints: {
    shoulder_L: { type: 'ball', axis: null, minDeg: -120, maxDeg: 120 },
    shoulder_R: { type: 'ball', axis: null, minDeg: -120, maxDeg: 120 },
    elbow_L: { type: 'hinge', axis: 'z', minDeg: 0, maxDeg: 145 },
    elbow_R: { type: 'hinge', axis: 'z', minDeg: -145, maxDeg: 0 },
    wrist_L: { type: 'hinge', axis: 'x', minDeg: -70, maxDeg: 70 },
    wrist_R: { type: 'hinge', axis: 'x', minDeg: -70, maxDeg: 70 },
    hip_L: { type: 'ball', axis: null, minDeg: -120, maxDeg: 120 },
    hip_R: { type: 'ball', axis: null, minDeg: -120, maxDeg: 120 },
    knee_L: { type: 'hinge', axis: 'x', minDeg: 0, maxDeg: 135 },
    knee_R: { type: 'hinge', axis: 'x', minDeg: 0, maxDeg: 135 },
    ankle_L: { type: 'hinge', axis: 'x', minDeg: -45, maxDeg: 45 },
    ankle_R: { type: 'hinge', axis: 'x', minDeg: -45, maxDeg: 45 },
    hipSlider_L: { type: 'slider', axis: 'y', minM: -0.05, maxM: 0.05 },
    hipSlider_R: { type: 'slider', axis: 'y', minM: -0.05, maxM: 0.05 },
  },
  hinge: {
    elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
    wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
  },
  proportions: { headRatio: 0.12, armRatio: 0.38, legRatio: 0.50, torsoRatio: 0.32 },
  ikChains: {
    arm_L: { root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', effector: 'hand_L', pole: [-0.8, 1.4, -0.4] },
    arm_R: { root: 'shoulder_R', mid: 'upperArm_R', end: 'lowerArm_R', effector: 'hand_R', pole: [0.8, 1.4, -0.4] },
    leg_L: { root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', effector: 'foot_L', pole: [-0.2, 0.5, 0.6] },
    leg_R: { root: 'hips', mid: 'upperLeg_R', end: 'lowerLeg_R', effector: 'foot_R', pole: [0.2, 0.5, 0.6] },
  },
  clips: ['Idle', 'Walk', 'Run', 'MotorSpin', 'Attack', 'Hurt', 'Death'],
};

// ===========================================================================
// BIRD — cánh 3 khớp + lông cánh, mỏ trên/dưới, lông đuôi, chân 2 đốt + ngón.
// ===========================================================================
function birdWingBones(side) {
  const s = side === 'L' ? -1 : 1;
  return [
    { name: `wingRoot_${side}`, parent: 'chest', pos: [0.12 * s, 0.10, -0.02], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.08, side },
    { name: `wingArm_${side}`, parent: `wingRoot_${side}`, pos: [0.35 * s, 0.05, 0], rollDeg: 0, hingeAxis: 'z', minDeg: -100, maxDeg: 100, lengthM: 0.35, side },
    { name: `wingFore_${side}`, parent: `wingArm_${side}`, pos: [0.32 * s, 0, 0.03], rollDeg: 0, hingeAxis: 'z', minDeg: -120, maxDeg: 120, lengthM: 0.32, side },
    { name: `wingTip_${side}`, parent: `wingFore_${side}`, pos: [0.28 * s, 0, 0.05], rollDeg: 0, hingeAxis: 'z', minDeg: -60, maxDeg: 60, lengthM: 0.28, side },
    { name: `feather_${side}_1`, parent: `wingFore_${side}`, pos: [0.15 * s, -0.02, -0.12], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.18, side },
    { name: `feather_${side}_2`, parent: `wingTip_${side}`, pos: [0.12 * s, -0.02, -0.10], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.16, side },
    { name: `feather_${side}_3`, parent: `wingTip_${side}`, pos: [0.10 * s, -0.02, -0.14], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.14, side },
  ];
}

export const BIRD_PROFILE = {
  id: 'bird',
  kind: 'bird',
  label: 'Bird (wings, beak, tail feathers)',
  heightM: 0.6,
  legCount: 2,
  armCount: 0,
  wingSpanM: 1.9,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.32, -0.05], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.12, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.06, 0.08], rollDeg: 0, hingeAxis: null, minDeg: -25, maxDeg: 25, lengthM: 0.10, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.05, 0.08], rollDeg: 0, hingeAxis: null, minDeg: -25, maxDeg: 25, lengthM: 0.08, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.06, 0.08], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.08, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.06, 0.04], rollDeg: 0, hingeAxis: null, minDeg: -50, maxDeg: 50, lengthM: 0.10, side: 'C' },
    { name: 'beakUpper', parent: 'head', pos: [0, 0.0, 0.10], rollDeg: 0, hingeAxis: null, minDeg: -10, maxDeg: 10, lengthM: 0.08, side: 'C' },
    { name: 'beakLower', parent: 'head', pos: [0, -0.03, 0.09], rollDeg: 0, hingeAxis: 'x', minDeg: -25, maxDeg: 5, lengthM: 0.07, side: 'C' },
    ...birdWingBones('L'),
    ...birdWingBones('R'),
    { name: 'tailFeather_1', parent: 'hips', pos: [0, 0.02, -0.12], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.16, side: 'C' },
    { name: 'tailFeather_2', parent: 'tailFeather_1', pos: [0, 0, -0.16], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.15, side: 'C' },
    { name: 'tailFeather_3', parent: 'tailFeather_2', pos: [0, 0, -0.15], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.13, side: 'C' },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.05, -0.03, 0.02], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.12, side: 'L' },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [0, -0.12, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 120, lengthM: 0.12, side: 'L' },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [0, -0.12, 0.03], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.06, side: 'L' },
    { name: 'toe_L', parent: 'foot_L', pos: [0, -0.01, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.04, side: 'L' },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.05, -0.03, 0.02], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.12, side: 'R' },
    { name: 'lowerLeg_R', parent: 'upperLeg_R', pos: [0, -0.12, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 120, lengthM: 0.12, side: 'R' },
    { name: 'foot_R', parent: 'lowerLeg_R', pos: [0, -0.12, 0.03], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.06, side: 'R' },
    { name: 'toe_R', parent: 'foot_R', pos: [0, -0.01, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.04, side: 'R' },
  ],
  hinge: {
    knee: { axis: 'x', minDeg: 0, maxDeg: 120 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
    wingFold: { axis: 'z', minDeg: -100, maxDeg: 100 },
    wingFlap: { axis: 'z', minDeg: -70, maxDeg: 70 },
    beak: { axis: 'x', minDeg: -25, maxDeg: 5 },
  },
  wing: { foldDeg: 80, spreadDeg: 0, flapAmpDeg: 40, twistDeg: 12 },
  proportions: { headRatio: 0.17, armRatio: 0, legRatio: 0.40, torsoRatio: 0.33 },
  ikChains: {
    wing_L: { root: 'wingRoot_L', mid: 'wingArm_L', end: 'wingFore_L', effector: 'wingTip_L', pole: [-0.8, 0.8, 0.2] },
    wing_R: { root: 'wingRoot_R', mid: 'wingArm_R', end: 'wingFore_R', effector: 'wingTip_R', pole: [0.8, 0.8, 0.2] },
    leg_L: { root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', effector: 'foot_L', pole: [-0.1, 0.15, 0.2] },
    leg_R: { root: 'hips', mid: 'upperLeg_R', end: 'lowerLeg_R', effector: 'foot_R', pole: [0.1, 0.15, 0.2] },
    tail: { root: 'hips', mid: 'tailFeather_1', end: 'tailFeather_2', effector: 'tailFeather_3', pole: [0, 0.5, -0.5] },
  },
  clips: ['Idle', 'Walk', 'Fly', 'Flap', 'Takeoff', 'Landing', 'Peck', 'Hurt', 'Death'],
};

// ===========================================================================
// SPIDER 8 CHÂN — 4 cặp chân (FL / FML / BML / BL) × L/R, mỗi chân 3 xương.
// Thân: hips (bụng) y 0.35, chest phía trước +Z, head nhỏ.
// ===========================================================================
function spider8LegBones(prefix, side, attach, midOff, tipOff) {
  return [
    { name: `leg_${prefix}`, parent: 'chest', pos: attach, rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.26, side },
    { name: `leg_${prefix}_mid`, parent: `leg_${prefix}`, pos: midOff, rollDeg: 0, hingeAxis: 'x', minDeg: -120, maxDeg: 120, lengthM: 0.22, side },
    { name: `leg_${prefix}_tip`, parent: `leg_${prefix}_mid`, pos: tipOff, rollDeg: 0, hingeAxis: 'x', minDeg: -90, maxDeg: 90, lengthM: 0.10, side },
  ];
}

export const SPIDER8_PROFILE = {
  id: 'spider8',
  kind: 'spider8',
  label: 'Spider (8 legs)',
  heightM: 0.45,
  legCount: 8,
  armCount: 0,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.35, -0.12], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.22, side: 'C' },
    { name: 'chest', parent: 'hips', pos: [0, 0.02, 0.22], rollDeg: 0, hingeAxis: null, minDeg: -25, maxDeg: 25, lengthM: 0.18, side: 'C' },
    { name: 'head', parent: 'chest', pos: [0, 0.02, 0.18], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.10, side: 'C' },
    ...spider8LegBones('FL', 'L', [-0.18, -0.02, 0.16], [-0.22, -0.12, 0.06], [-0.14, -0.18, 0.02]),
    ...spider8LegBones('FR', 'R', [0.18, -0.02, 0.16], [0.22, -0.12, 0.06], [0.14, -0.18, 0.02]),
    ...spider8LegBones('FML', 'L', [-0.20, -0.02, 0.06], [-0.24, -0.12, 0.02], [-0.16, -0.18, 0.0]),
    ...spider8LegBones('FMR', 'R', [0.20, -0.02, 0.06], [0.24, -0.12, 0.02], [0.16, -0.18, 0.0]),
    ...spider8LegBones('BML', 'L', [-0.20, -0.02, -0.06], [-0.24, -0.12, -0.02], [-0.16, -0.18, 0.0]),
    ...spider8LegBones('BMR', 'R', [0.20, -0.02, -0.06], [0.24, -0.12, -0.02], [0.16, -0.18, 0.0]),
    ...spider8LegBones('BL', 'L', [-0.18, -0.02, -0.16], [-0.22, -0.12, -0.06], [-0.14, -0.18, -0.02]),
    ...spider8LegBones('BR', 'R', [0.18, -0.02, -0.16], [0.22, -0.12, -0.06], [0.14, -0.18, -0.02]),
  ],
  hinge: {
    knee: { axis: 'x', minDeg: -120, maxDeg: 120 },
    ankle: { axis: 'x', minDeg: -90, maxDeg: 90 },
  },
  proportions: { headRatio: 0.22, armRatio: 0, legRatio: 1.07, torsoRatio: 0.89 },
  ikChains: {
    leg_FL: { root: 'chest', mid: 'leg_FL', end: 'leg_FL_mid', effector: 'leg_FL_tip', pole: [-0.45, 0.2, 0.3] },
    leg_FR: { root: 'chest', mid: 'leg_FR', end: 'leg_FR_mid', effector: 'leg_FR_tip', pole: [0.45, 0.2, 0.3] },
    leg_FML: { root: 'chest', mid: 'leg_FML', end: 'leg_FML_mid', effector: 'leg_FML_tip', pole: [-0.5, 0.2, 0.1] },
    leg_FMR: { root: 'chest', mid: 'leg_FMR', end: 'leg_FMR_mid', effector: 'leg_FMR_tip', pole: [0.5, 0.2, 0.1] },
    leg_BML: { root: 'chest', mid: 'leg_BML', end: 'leg_BML_mid', effector: 'leg_BML_tip', pole: [-0.5, 0.2, -0.1] },
    leg_BMR: { root: 'chest', mid: 'leg_BMR', end: 'leg_BMR_mid', effector: 'leg_BMR_tip', pole: [0.5, 0.2, -0.1] },
    leg_BL: { root: 'chest', mid: 'leg_BL', end: 'leg_BL_mid', effector: 'leg_BL_tip', pole: [-0.45, 0.2, -0.3] },
    leg_BR: { root: 'chest', mid: 'leg_BR', end: 'leg_BR_mid', effector: 'leg_BR_tip', pole: [0.45, 0.2, -0.3] },
  },
  clips: ['Idle', 'Walk', 'Attack'],
};

// ---- API chung ----
export const CREATURE_PROFILES = {
  quadruped: QUADRUPED_EXTENDED_PROFILE,
  dragon: DRAGON_PROFILE,
  snake: SNAKE_PROFILE,
  tentacle: TENTACLE_PROFILE,
  robot: ROBOT_PROFILE,
  bird: BIRD_PROFILE,
  spider8: SPIDER8_PROFILE,
};

export function listCreatureKinds() {
  return Object.keys(CREATURE_PROFILES);
}

export function buildCreatureProfile(kind) {
  if (typeof kind !== 'string' || !(kind in CREATURE_PROFILES)) {
    throw new Error(`buildCreatureProfile: kind không hợp lệ: ${String(kind)} (${listCreatureKinds().join(' | ')})`);
  }
  return clone(CREATURE_PROFILES[kind]);
}

export function validateCreatureProfile(profile) {
  return validateProfileData(profile);
}

export function validateAllCreatureProfiles() {
  const results = {};
  let ok = true;
  for (const [id, p] of Object.entries(CREATURE_PROFILES)) {
    results[id] = validateProfileData(p);
    if (!results[id].ok) ok = false;
  }
  return { ok, results };
}

export function boneMap(profile) {
  if (!profile || typeof profile !== 'object' || !Array.isArray(profile.bones)) {
    throw new Error('boneMap: cần truyền 1 profile hợp lệ');
  }
  const map = {};
  for (const b of profile.bones) map[b.name] = b;
  return map;
}

// Kiểm tra góc khớp có trong giới hạn của xương (minDeg/maxDeg của chính
// xương đó, fallback bảng hinge của profile theo tên khớp).
export function checkJointLimit(profile, boneName, angleDeg) {
  const bone = (profile.bones || []).find((b) => b.name === boneName);
  let minDeg = -180;
  let maxDeg = 180;
  let source = 'default';
  if (bone && typeof bone.minDeg === 'number' && typeof bone.maxDeg === 'number') {
    minDeg = bone.minDeg;
    maxDeg = bone.maxDeg;
    source = 'bone';
  } else if (profile.hinge) {
    const key = /lowerArm|elbow/i.test(boneName) ? 'elbow'
      : /lowerLeg|knee/i.test(boneName) ? 'knee'
      : /hand|wrist/i.test(boneName) ? 'wrist'
      : /foot|ankle/i.test(boneName) ? 'ankle' : null;
    if (key && profile.hinge[key]) {
      minDeg = profile.hinge[key].minDeg;
      maxDeg = profile.hinge[key].maxDeg;
      source = `hinge.${key}`;
    }
  }
  return { bone: boneName, angleDeg, minDeg, maxDeg, within: angleDeg >= minDeg && angleDeg <= maxDeg, source };
}

// ===========================================================================
// Chuỗi chân / cánh / thân (phát hiện từ profile.ikChains, fallback regex).
// ===========================================================================
export function legChains(profile) {
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/^leg/i.test(id) || !ch || typeof ch !== 'object') continue;
    if (!ch.mid || !hasBone(profile, ch.mid)) continue;
    chains.push({ id, suffix: id.replace(/^leg_?/i, '') || id, upper: ch.mid, lower: ch.end, foot: ch.effector });
  }
  if (chains.length) return chains;
  for (const b of profile.bones || []) {
    const m = /^(front|hind)?[Uu]pperLeg_(.+)$/.exec(b.name);
    if (!m) continue;
    const s = m[2];
    const prefix = m[1] ? m[1] : '';
    chains.push({
      id: `leg_${s}`, suffix: s, upper: b.name,
      lower: prefix ? `${prefix}LowerLeg_${s}` : `lowerLeg_${s}`,
      foot: prefix ? `${prefix}Foot_${s}` : `foot_${s}`,
    });
  }
  return chains;
}

export function wingChains(profile) {
  const chains = [];
  const ik = profile.ikChains || {};
  for (const [id, ch] of Object.entries(ik)) {
    if (!/^wing/i.test(id) || !ch || typeof ch !== 'object') continue;
    if (!ch.mid || !hasBone(profile, ch.mid)) continue;
    chains.push({ id, suffix: id.replace(/^wing_?/i, '') || id, root: ch.root, arm: ch.mid, fore: ch.end, tip: ch.effector });
  }
  return chains;
}

export function bodySegments(profile) {
  return (profile.bones || [])
    .filter((b) => /^body_\d+$/.test(b.name))
    .map((b) => b.name)
    .sort((a, b) => parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10));
}

export function tailBones(profile) {
  return (profile.bones || [])
    .filter((b) => /^tail_\d+$/.test(b.name))
    .map((b) => b.name)
    .sort((a, b) => parseInt(a.split('_')[1], 10) - parseInt(b.split('_')[1], 10));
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

const WALK_PHASE = { FL: 0, FR: 0.5, BL: 0.75, BR: 0.25, FML: 0.25, FMR: 0.75, BML: 0.5, BMR: 0, L: 0, R: 0.5, F: 0, B: 0.5 };
const GALLOP_PHASE = { FL: 0, FR: 0.08, BL: 0.5, BR: 0.58, FML: 0.04, FMR: 0.12, BML: 0.54, BMR: 0.62, L: 0, R: 0.5, F: 0, B: 0.5 };

function phaseOf(suffix, table, index) {
  if (suffix in table) return table[suffix];
  return (index % 2) * 0.5;
}

function isFrontLeg(suffix) {
  return suffix === 'FL' || suffix === 'FR' || suffix === 'F' || suffix === 'L' || suffix === 'FML' || suffix === 'FMR';
}

// ===========================================================================
// buildCreatureWalkClip — đi chung cho quadruped / robot / bird / spider8.
// 1.4 s, lặp. Chân xen kẽ, cột sống lắc nhẹ, đuôi vẫy theo.
// ===========================================================================
export function buildCreatureWalkClip(profile, { fps = 30 } = {}) {
  const duration = 1.4;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = legChains(profile);
  const tails = tailBones(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 2 * Math.sin((TAU * t) / duration)],
      (t) => [0, hipY0 + 0.012 * ((1 - Math.cos(2 * (TAU * t) / duration)) / 2), 0],
    ),
  };
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [0, 3 * Math.sin((TAU * t) / duration), 0]);
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [0, -2 * Math.sin((TAU * t) / duration), 0]);
  if (hasBone(profile, 'head')) tracks.head = track(times, (t) => [2 * Math.sin((TAU * t) / duration), 0, 0]);
  chains.forEach((ch, i) => {
    const phase = phaseOf(ch.suffix, WALK_PHASE, i);
    const p = (t) => (TAU * t) / duration - TAU * phase;
    tracks[ch.upper] = track(times, (t) => [-20 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, ch.lower)) tracks[ch.lower] = track(times, (t) => [10 + 10 * Math.sin(p(t) + 1.0), 0, 0]);
    if (hasBone(profile, ch.foot)) tracks[ch.foot] = track(times, (t) => [6 * Math.sin(p(t) + 0.7), 0, 0]);
  });
  tails.forEach((name, i) => {
    tracks[name] = track(times, (t) => [0, 8 * Math.sin((TAU * t) / duration - 0.5 * (i + 1)), 0]);
  });
  const clip = makeClip('Walk', duration, fps, tracks);
  assertLoop(clip);
  return clip;
}

// ===========================================================================
// buildCreatureGallopClip — phi nước đại cho quadruped / dragon.
// 1.0 s, lặp. Cột sống gập–duỗi, 1 pha bay / chu kỳ.
// ===========================================================================
export function buildCreatureGallopClip(profile, { fps = 30 } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const chains = legChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [4 * Math.sin((TAU * t) / duration), 0, 2 * Math.sin((TAU * t) / duration)],
      (t) => [0, hipY0 + 0.05 * ((1 - Math.cos((TAU * t) / duration)) / 2), 0],
    ),
    spine: track(times, (t) => [10 * Math.sin((TAU * t) / duration - 0.6), 0, 0]),
    chest: track(times, (t) => [6 * Math.sin((TAU * t) / duration - 0.3), 0, 0]),
    neck: track(times, (t) => [-4 * Math.sin((TAU * t) / duration), 0, 0]),
    head: track(times, (t) => [-3 * Math.sin((TAU * t) / duration + 0.4), 0, 0]),
  };
  // Chỉ giữ track của xương có trong profile (dragon dùng neck_1..3, không có neck).
  for (const name of ['spine', 'chest', 'neck', 'head']) {
    if (!hasBone(profile, name)) delete tracks[name];
  }
  chains.forEach((ch, i) => {
    const phase = phaseOf(ch.suffix, GALLOP_PHASE, i);
    const p = (t) => (TAU * t) / duration - TAU * phase;
    tracks[ch.upper] = track(times, (t) => [-34 * Math.sin(p(t)), 0, 0]);
    if (hasBone(profile, ch.lower)) tracks[ch.lower] = track(times, (t) => [20 + 22 * Math.sin(p(t) + 1.3), 0, 0]);
    if (hasBone(profile, ch.foot)) tracks[ch.foot] = track(times, (t) => [8 * Math.sin(p(t) + 0.7), 0, 0]);
  });
  const clip = makeClip('Gallop', duration, fps, tracks);
  assertLoop(clip);
  return clip;
}

// ===========================================================================
// buildFlapClip — vỗ cánh cho dragon / bird. 1.2 s, lặp.
// Cánh vẫy đối xứng (rz trái +, phải −), lông/màng cánh xoắn theo,
// thân bob nhẹ, đuôi/lông đuôi vẫy trễ pha.
// ===========================================================================
export function buildFlapClip(profile, { fps = 30, flapAmpDeg = null } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const wings = wingChains(profile);
  const amp = flapAmpDeg ?? profile.wing?.flapAmpDeg ?? 35;
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [0, 0, 0],
      (t) => [0, hipY0 + 0.04 * ((1 - Math.cos((TAU * t) / duration)) / 2), 0],
    ),
  };
  if (hasBone(profile, 'spine')) tracks.spine = track(times, (t) => [3 * Math.sin((TAU * t) / duration), 0, 0]);
  if (hasBone(profile, 'chest')) tracks.chest = track(times, (t) => [2 * Math.sin((TAU * t) / duration), 0, 0]);
  wings.forEach((w) => {
    const s = w.suffix === 'L' ? 1 : -1;
    const flap = (t) => amp * Math.sin((TAU * t) / duration);
    if (hasBone(profile, w.arm)) tracks[w.arm] = track(times, (t) => [0, 0, s * flap(t)]);
    if (hasBone(profile, w.fore)) tracks[w.fore] = track(times, (t) => [0, 0, s * (0.5 * flap(t) + 10 * Math.sin((TAU * t) / duration + 0.5))]);
    if (hasBone(profile, w.tip)) tracks[w.tip] = track(times, (t) => [0, 0, s * (0.3 * flap(t))]);
    // Màng / lông cánh: xoắn nhẹ theo nhịp vỗ (trục x).
    for (const b of profile.bones || []) {
      if (!b.name.startsWith(`wingMembrane_${w.suffix}_`) && !b.name.startsWith(`feather_${w.suffix}_`)) continue;
      tracks[b.name] = track(times, (t) => [8 * Math.sin((TAU * t) / duration + 0.8), 0, 0]);
    }
  });
  const tails = tailBones(profile);
  tails.forEach((name, i) => {
    tracks[name] = track(times, (t) => [0, 10 * Math.sin((TAU * t) / duration - 0.6 * (i + 1)), 0]);
  });
  if (hasBone(profile, 'tailFeather_1')) {
    for (const b of profile.bones || []) {
      if (!/^tailFeather_\d+$/.test(b.name)) continue;
      const i = parseInt(b.name.split('_')[1], 10);
      tracks[b.name] = track(times, (t) => [6 * Math.sin((TAU * t) / duration - 0.5 * i), 0, 0]);
    }
  }
  const clip = makeClip('Flap', duration, fps, tracks);
  assertLoop(clip);
  return clip;
}

// ===========================================================================
// buildSlitherClip — rắn / đuôi trườn: sóng ngang chạy dọc chuỗi body_1..n.
// 1.2 s, lặp (sóng đủ 1 chu kỳ dọc thân nên đầu–cuối khớp nhau).
// ===========================================================================
export function buildSlitherClip(profile, { fps = 30, ampDeg = 22 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const segs = bodySegments(profile);
  const tails = tailBones(profile);
  const tracks = {};
  const n = Math.max(segs.length, 1);
  segs.forEach((name, i) => {
    tracks[name] = track(times, (t) => [0, ampDeg * Math.sin((TAU * t) / duration - (TAU * i) / n), 0]);
  });
  if (hasBone(profile, 'head')) {
    tracks.head = track(times, (t) => [0, ampDeg * 0.7 * Math.sin((TAU * t) / duration - TAU), 0]);
  }
  tails.forEach((name, i) => {
    tracks[name] = track(times, (t) => [0, ampDeg * 0.8 * Math.sin((TAU * t) / duration + (TAU * (i + 1)) / 4), 0]);
  });
  const clip = makeClip('Slither', duration, fps, tracks);
  assertLoop(clip);
  return clip;
}

// ===========================================================================
// buildTakeoffClip — cất cánh, 1 lần, 1.2 s: hips bay lên +0.8 m,
// cánh vỗ nhanh, chân co lại, flightRoot nghiêng về trước.
// ===========================================================================
export function buildTakeoffClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const wings = wingChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [kf(t, [[0, 0], [0.4, -8], [1.2, -14]]), 0, 0],
      (t) => [0, kf(t, [[0, hipY0], [0.4, hipY0 - 0.10], [1.2, hipY0 + 0.80]]), kf(t, [[0, 0], [1.2, 0.30]])],
    ),
  };
  if (hasBone(profile, 'flightRoot')) {
    tracks.flightRoot = track(times, (t) => [kf(t, [[0, 0], [0.4, -4], [1.2, -12]]), 0, 0]);
  }
  wings.forEach((w) => {
    const s = w.suffix === 'L' ? 1 : -1;
    if (hasBone(profile, w.arm)) tracks[w.arm] = track(times, (t) => [0, 0, s * (10 + 35 * Math.sin((2 * TAU * t) / duration))]);
    if (hasBone(profile, w.fore)) tracks[w.fore] = track(times, (t) => [0, 0, s * (5 + 18 * Math.sin((2 * TAU * t) / duration + 0.5))]);
    if (hasBone(profile, w.tip)) tracks[w.tip] = track(times, (t) => [0, 0, s * 10 * Math.sin((2 * TAU * t) / duration + 0.3)]);
  });
  for (const ch of legChains(profile)) {
    tracks[ch.upper] = track(times, (t) => [kf(t, [[0, 0], [0.4, 15], [1.2, 25]]), 0, 0]);
    if (hasBone(profile, ch.lower)) tracks[ch.lower] = track(times, (t) => [kf(t, [[0, 5], [0.4, 45], [1.2, 60]]), 0, 0]);
  }
  return makeClip('Takeoff', duration, fps, tracks);
}

// ===========================================================================
// buildLandingClip — hạ cánh, 1 lần, 1.2 s: hips từ +0.8 m về mặt đất,
// cánh xòe rồi gấp, chân duỗi đón đất.
// ===========================================================================
export function buildLandingClip(profile, { fps = 30 } = {}) {
  const duration = 1.2;
  const times = timesFor(duration, fps);
  const hipY0 = hipY(profile);
  const wings = wingChains(profile);
  const tracks = {
    hips: trackWithPos(
      times,
      (t) => [kf(t, [[0, -14], [0.8, -4], [1.2, 0]]), 0, 0],
      (t) => [0, kf(t, [[0, hipY0 + 0.80], [0.8, hipY0 + 0.05], [1.2, hipY0]]), kf(t, [[0, 0.30], [1.2, 0]])],
    ),
  };
  if (hasBone(profile, 'flightRoot')) {
    tracks.flightRoot = track(times, (t) => [kf(t, [[0, -12], [0.8, -4], [1.2, 0]]), 0, 0]);
  }
  wings.forEach((w) => {
    const s = w.suffix === 'L' ? 1 : -1;
    if (hasBone(profile, w.arm)) tracks[w.arm] = track(times, (t) => [0, 0, s * kf(t, [[0, 30], [0.6, 55], [0.9, 20], [1.2, 75]])]); // 75° = gấp cánh
    if (hasBone(profile, w.fore)) tracks[w.fore] = track(times, (t) => [0, 0, s * kf(t, [[0, 15], [0.6, 30], [1.2, 60]])]);
  });
  for (const ch of legChains(profile)) {
    tracks[ch.upper] = track(times, (t) => [kf(t, [[0, 25], [0.8, 10], [1.2, 0]]), 0, 0]);
    if (hasBone(profile, ch.lower)) tracks[ch.lower] = track(times, (t) => [kf(t, [[0, 60], [0.8, 25], [1.2, 5]]), 0, 0]);
  }
  return makeClip('Landing', duration, fps, tracks);
}

// ===========================================================================
// buildMotorSpinClip — robot: gear quay 1 vòng + piston co–duỗi.
// 1 lần, 1.0 s (gear quay 0→360° nên KHÔNG loop theo nghĩa Euler).
// ===========================================================================
export function buildMotorSpinClip(profile, { fps = 30 } = {}) {
  const duration = 1.0;
  const times = timesFor(duration, fps);
  const tracks = {};
  for (const b of profile.bones || []) {
    if (/^gear_[LR]$/.test(b.name)) {
      tracks[b.name] = track(times, (t) => [0, 0, (360 * t) / duration]);
    }
    if (/^piston_[LR]$/.test(b.name)) {
      tracks[b.name] = trackWithPos(
        times,
        () => [0, 0, 0],
        (t) => [0, 0.05 * Math.sin((TAU * t) / duration), 0],
      );
    }
    if (/^wheel_[LR]$/.test(b.name)) {
      tracks[b.name] = track(times, (t) => [(360 * t) / duration, 0, 0]);
    }
  }
  if (hasBone(profile, 'hips')) {
    tracks.hips = track(times, (t) => [0, 0, 2 * Math.sin((TAU * t) / duration)]);
  }
  return makeClip('MotorSpin', duration, fps, tracks);
}

export const CLIPS = {
  Walk: buildCreatureWalkClip,
  Gallop: buildCreatureGallopClip,
  Flap: buildFlapClip,
  Slither: buildSlitherClip,
  Takeoff: buildTakeoffClip,
  Landing: buildLandingClip,
  MotorSpin: buildMotorSpinClip,
};

export function listClips() {
  return Object.keys(CLIPS);
}

// ===========================================================================
// Dynamic chain solver — FABRIK hình học + làm mượt lò xo.
// points: mảng [x,y,z] (gốc chuỗi + 1 điểm / khớp). lengths: độ dài từng đốt.
// Trả {points, reached, iterations, maxErrorM}.
// ===========================================================================
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vecScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vecLen(a) { return Math.hypot(a[0], a[1], a[2]); }

export function solveDynamicChain(points, target, lengths, { iterations = 10, toleranceM = 0.001, springK = 0 } = {}) {
  if (!Array.isArray(points) || points.length < 2) {
    throw new Error('solveDynamicChain: points cần >= 2 điểm');
  }
  if (!Array.isArray(lengths) || lengths.length !== points.length - 1) {
    throw new Error('solveDynamicChain: lengths.length phải = points.length - 1');
  }
  const pts = points.map((p) => [...p]);
  const root = [...pts[0]];
  const totalLen = lengths.reduce((a, b) => a + b, 0);
  const distToTarget = vecLen(vecSub(target, root));
  let reached = false;
  let it = 0;
  if (distToTarget > totalLen) {
    // Ngoài tầm: duỗi thẳng về phía target.
    const dir = vecScale(vecSub(target, root), 1 / (distToTarget || 1));
    for (let i = 1; i < pts.length; i++) {
      pts[i] = vecAdd(pts[i - 1], vecScale(dir, lengths[i - 1]));
    }
    reached = false;
  } else {
    for (it = 0; it < iterations; it++) {
      // Backward: đặt đầu cuối = target, kéo ngược về gốc.
      pts[pts.length - 1] = [...target];
      for (let i = pts.length - 2; i >= 0; i--) {
        const d = vecLen(vecSub(pts[i + 1], pts[i])) || 1e-9;
        const r = lengths[i] / d;
        pts[i] = vecAdd(pts[i + 1], vecScale(vecSub(pts[i], pts[i + 1]), r));
      }
      // Forward: cố định gốc, kéo xuôi ra đầu cuối.
      pts[0] = [...root];
      for (let i = 0; i < pts.length - 1; i++) {
        const d = vecLen(vecSub(pts[i + 1], pts[i])) || 1e-9;
        const r = lengths[i] / d;
        pts[i + 1] = vecAdd(pts[i], vecScale(vecSub(pts[i + 1], pts[i]), r));
      }
      const err = vecLen(vecSub(pts[pts.length - 1], target));
      if (err <= toleranceM) { reached = true; break; }
    }
  }
  // Làm mượt lò xo (tùy chọn): kéo mỗi điểm về vị trí FABRIK với hệ số k.
  let out = pts;
  if (springK > 0 && springK < 1) {
    out = points.map((p, i) => [
      p[0] + (pts[i][0] - p[0]) * springK,
      p[1] + (pts[i][1] - p[1]) * springK,
      p[2] + (pts[i][2] - p[2]) * springK,
    ]);
    out[0] = [...root];
  }
  const maxErrorM = vecLen(vecSub(out[out.length - 1], target));
  return { points: out, reached, iterations: it + 1, maxErrorM };
}

// Điểm trên đoạn Catmull-Rom qua p0..p3 tại t (0..1).
export function sampleCatmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [0, 1, 2].map((k) => 0.5 * (
    2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
    + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
  ));
}

// Spline IK: đặt các đốt xương (độ dài boneLengths) dọc đường cong
// Catmull-Rom qua controlPoints, lấy mẫu theo độ dài cung.
// Trả {points, totalLengthM} — points[0] = gốc, points[i] = khớp thứ i.
export function solveSplineIk(boneLengths, controlPoints, { samplesPerSegment = 20 } = {}) {
  if (!Array.isArray(boneLengths) || boneLengths.length === 0) {
    throw new Error('solveSplineIk: boneLengths rỗng');
  }
  if (!Array.isArray(controlPoints) || controlPoints.length < 2) {
    throw new Error('solveSplineIk: controlPoints cần >= 2 điểm');
  }
  const pts = controlPoints.map((p) => [...p]);
  // Lấy mẫu dày dọc đường cong (nội suy Catmull-Rom từng đoạn).
  const dense = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 1; s <= samplesPerSegment; s++) {
      dense.push(sampleCatmullRom(p0, p1, p2, p3, s / samplesPerSegment));
    }
  }
  // Độ dài cung tích lũy.
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + vecLen(vecSub(dense[i], dense[i - 1])));
  const totalLengthM = cum[cum.length - 1];
  const pointAt = (dist) => {
    if (dist <= 0) return [...dense[0]];
    if (dist >= totalLengthM) return [...dense[dense.length - 1]];
    let i = 0;
    while (i < cum.length - 2 && cum[i + 1] < dist) i++;
    const u = (dist - cum[i]) / (cum[i + 1] - cum[i] || 1);
    return dense[i].map((v, k) => v + (dense[i + 1][k] - v) * u);
  };
  const points = [[...dense[0]]];
  let d = 0;
  for (const len of boneLengths) {
    d += len;
    points.push(pointAt(d));
  }
  return { points, totalLengthM };
}
