/**
 * RIGA 2.0 — 06-profiles-nonhuman.js
 * Trách nhiệm: 3 PROFILE non-human trong 1 file, theo schema CONTRACT:
 * chibi (đầu to, tay ngắn, cao 1.0 m), bò sát đuôi dài (tail_1..5, chân ngắn),
 * nhện 6 chân (leg_FL/FR/ML/MR/BL/BR, không tay).
 * Giới hạn thật:
 * - Profile DỮ LIỆU thuần, không skin weight, không mesh.
 * - Y lên, mặt hướng +Z, gốc mặt đất; T-pose tay ngang 90° (chibi/bò sát).
 * - Nhện: mỗi chân là chuỗi 3 xương (leg_XX, leg_XX_mid, leg_XX_tip);
 *   tên chân trong task (leg_FL/FR/ML/MR/BL/BR) là xương gốc của mỗi chuỗi.
 * - Clip chỉ là TÊN; hàm build clip thật ở module 13–17.
 * - Hinge limit là ước lượng, không đo thật.
 */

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

function clone(p) {
  return JSON.parse(JSON.stringify(p));
}

function makeBoneMap(profile) {
  const map = {};
  for (const b of profile.bones) map[b.name] = b;
  return map;
}

// ---- CHIBI: cao 1.0 m, đầu to headRatio 0.28, tay ngắn ----
// Cộng dồn Y: hips 0.45 + spine 0.08 + chest 0.10 + neck 0.06 + head 0.06
// + head len 0.28 = 1.03 ≈ 1.0 m (đầu to nên tổng hơi vượt danh nghĩa).
// Chân: khớp hông 0.42 − 0.20 − 0.20 = cổ chân 0.02.
// Tay: upper 0.12 + lower 0.11 + hand 0.08 = 0.31 m (armRatio 0.31).
export const CHIBI_PROFILE = {
  id: 'chibi',
  kind: 'nonhuman',
  label: 'Chibi',
  heightM: 1.0,
  legCount: 2,
  armCount: 2,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.45, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.08, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.08, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.10, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.10, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.06, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.06, 0], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.06, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.06, 0], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.28, side: 'C' },
    { name: 'shoulder_L', parent: 'chest', pos: [-0.14, 0.04, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.04, side: 'L' },
    { name: 'upperArm_L', parent: 'shoulder_L', pos: [-0.12, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.12, side: 'L' },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.11, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: 0, maxDeg: 145, lengthM: 0.11, side: 'L' },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.08, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -70, maxDeg: 70, lengthM: 0.08, side: 'L' },
    { name: 'shoulder_R', parent: 'chest', pos: [0.14, 0.04, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.04, side: 'R' },
    { name: 'upperArm_R', parent: 'shoulder_R', pos: [0.12, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.12, side: 'R' },
    { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.11, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: -145, maxDeg: 0, lengthM: 0.11, side: 'R' },
    { name: 'hand_R', parent: 'lowerArm_R', pos: [0.08, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -70, maxDeg: 70, lengthM: 0.08, side: 'R' },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.07, -0.03, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.20, side: 'L' },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [0, -0.20, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 135, lengthM: 0.20, side: 'L' },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [0, -0.20, 0.03], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.08, side: 'L' },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.07, -0.03, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.20, side: 'R' },
    { name: 'lowerLeg_R', parent: 'upperLeg_R', pos: [0, -0.20, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 135, lengthM: 0.20, side: 'R' },
    { name: 'foot_R', parent: 'lowerLeg_R', pos: [0, -0.20, 0.03], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.08, side: 'R' },
  ],
  hinge: {
    elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
    wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
  },
  proportions: { headRatio: 0.28, armRatio: 0.31, legRatio: 0.42, torsoRatio: 0.24 },
  ikChains: {
    arm_L: { root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', effector: 'hand_L', pole: [-0.35, 0.6, -0.2] },
    arm_R: { root: 'shoulder_R', mid: 'upperArm_R', end: 'lowerArm_R', effector: 'hand_R', pole: [0.35, 0.6, -0.2] },
    leg_L: { root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', effector: 'foot_L', pole: [-0.1, 0.2, 0.25] },
    leg_R: { root: 'hips', mid: 'upperLeg_R', end: 'lowerLeg_R', effector: 'foot_R', pole: [0.1, 0.2, 0.25] },
  },
  clips: ['Idle', 'Walk', 'Waddle', 'Run', 'Jump', 'Hurt', 'Death'],
};

// ---- REPTILE (bò sát): thân ngang, chân ngắn, đuôi dài 5 đốt ----
// Vai cao ~0.45 m: chest y = 0.40 + 0.03 + 0.02 = 0.45; khớp chân trước
// 0.45 − 0.04 = 0.41; 0.41 − 0.20 − 0.18 = bàn chân 0.03.
// Đuôi: 5 đốt × ~0.30 m ≈ 1.5 m, dài hơn thân.
export const REPTILE_PROFILE = {
  id: 'reptile',
  kind: 'nonhuman',
  label: 'Reptile (long tail)',
  heightM: 0.45, // chiều cao vai
  legCount: 4,
  armCount: 0,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.40, -0.35], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.30, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.03, 0.30], rollDeg: 0, hingeAxis: null, minDeg: -25, maxDeg: 25, lengthM: 0.28, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.02, 0.28], rollDeg: 0, hingeAxis: null, minDeg: -25, maxDeg: 25, lengthM: 0.20, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.08, 0.20], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.16, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.10, 0.16], rollDeg: 0, hingeAxis: null, minDeg: -50, maxDeg: 50, lengthM: 0.22, side: 'C' },
    { name: 'jaw', parent: 'head', pos: [0, -0.05, 0.14], rollDeg: 0, hingeAxis: 'x', minDeg: -35, maxDeg: 5, lengthM: 0.10, side: 'C' },
    { name: 'tail_1', parent: 'hips', pos: [0, 0.02, -0.28], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.32, side: 'C' },
    { name: 'tail_2', parent: 'tail_1', pos: [0, 0.01, -0.32], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.32, side: 'C' },
    { name: 'tail_3', parent: 'tail_2', pos: [0, 0, -0.32], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.30, side: 'C' },
    { name: 'tail_4', parent: 'tail_3', pos: [0, -0.01, -0.30], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.26, side: 'C' },
    { name: 'tail_5', parent: 'tail_4', pos: [0, -0.01, -0.26], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.22, side: 'C' },
    { name: 'frontUpperLeg_L', parent: 'chest', pos: [-0.14, -0.04, 0.10], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.20, side: 'L' },
    { name: 'frontLowerLeg_L', parent: 'frontUpperLeg_L', pos: [-0.06, -0.20, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -120, maxDeg: 0, lengthM: 0.18, side: 'L' },
    { name: 'frontFoot_L', parent: 'frontLowerLeg_L', pos: [0, -0.18, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.08, side: 'L' },
    { name: 'frontUpperLeg_R', parent: 'chest', pos: [0.14, -0.04, 0.10], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.20, side: 'R' },
    { name: 'frontLowerLeg_R', parent: 'frontUpperLeg_R', pos: [0.06, -0.20, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -120, maxDeg: 0, lengthM: 0.18, side: 'R' },
    { name: 'frontFoot_R', parent: 'frontLowerLeg_R', pos: [0, -0.18, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.08, side: 'R' },
    { name: 'hindUpperLeg_L', parent: 'hips', pos: [-0.14, -0.04, -0.06], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.20, side: 'L' },
    { name: 'hindLowerLeg_L', parent: 'hindUpperLeg_L', pos: [-0.06, -0.20, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 120, lengthM: 0.18, side: 'L' },
    { name: 'hindFoot_L', parent: 'hindLowerLeg_L', pos: [0, -0.18, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.08, side: 'L' },
    { name: 'hindUpperLeg_R', parent: 'hips', pos: [0.14, -0.04, -0.06], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.20, side: 'R' },
    { name: 'hindLowerLeg_R', parent: 'hindUpperLeg_R', pos: [0.06, -0.20, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 120, lengthM: 0.18, side: 'R' },
    { name: 'hindFoot_R', parent: 'hindLowerLeg_R', pos: [0, -0.18, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.08, side: 'R' },
  ],
  hinge: {
    elbowFront: { axis: 'x', minDeg: -120, maxDeg: 0 },
    kneeHind: { axis: 'x', minDeg: 0, maxDeg: 120 },
    elbow: { axis: 'x', minDeg: -120, maxDeg: 0 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 120 },
    wrist: { axis: 'x', minDeg: -45, maxDeg: 45 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
  },
  proportions: { headRatio: 0.20, armRatio: 0, legRatio: 0.84, torsoRatio: 0.62 },
  ikChains: {
    leg_FL: { root: 'chest', mid: 'frontUpperLeg_L', end: 'frontLowerLeg_L', effector: 'frontFoot_L', pole: [-0.2, 0.2, 0.3] },
    leg_FR: { root: 'chest', mid: 'frontUpperLeg_R', end: 'frontLowerLeg_R', effector: 'frontFoot_R', pole: [0.2, 0.2, 0.3] },
    leg_BL: { root: 'hips', mid: 'hindUpperLeg_L', end: 'hindLowerLeg_L', effector: 'hindFoot_L', pole: [-0.2, 0.2, -0.5] },
    leg_BR: { root: 'hips', mid: 'hindUpperLeg_R', end: 'hindLowerLeg_R', effector: 'hindFoot_R', pole: [0.2, 0.2, -0.5] },
    tail: { root: 'hips', mid: 'tail_1', end: 'tail_3', effector: 'tail_5', pole: [0, 0.6, -1.0] },
  },
  clips: ['Idle', 'Walk', 'Run', 'Attack', 'Hurt', 'Death'],
};

// ---- SPIDER (nhện): 6 chân, không tay ----
// Thân: hips (bụng) y 0.35, chest (đầu-ngực) phía trước +Z, head nhỏ phía trước.
// Mỗi chân 3 xương: gốc leg_XX gắn thân, mid vươn ngang + xuống, tip chạm đất.
// Ví dụ chân trước-trái: gốc (−0.18, −0.02, 0.16) -> mid (−0.22, −0.12, 0.06)
// -> tip (−0.14, −0.18, 0.02): đầu tip y ≈ 0.35 − 0.02 − 0.12 − 0.18 = 0.03.
function spiderLegBones(prefix, side, attach, midOff, tipOff) {
  return [
    { name: `leg_${prefix}`, parent: 'chest', pos: attach, rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.26, side },
    { name: `leg_${prefix}_mid`, parent: `leg_${prefix}`, pos: midOff, rollDeg: 0, hingeAxis: 'x', minDeg: -120, maxDeg: 120, lengthM: 0.22, side },
    { name: `leg_${prefix}_tip`, parent: `leg_${prefix}_mid`, pos: tipOff, rollDeg: 0, hingeAxis: 'x', minDeg: -90, maxDeg: 90, lengthM: 0.10, side },
  ];
}

export const SPIDER_PROFILE = {
  id: 'spider',
  kind: 'nonhuman',
  label: 'Spider (6 legs)',
  heightM: 0.45, // chiều cao thân
  legCount: 6,
  armCount: 0,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.35, -0.12], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.22, side: 'C' },
    { name: 'chest', parent: 'hips', pos: [0, 0.02, 0.22], rollDeg: 0, hingeAxis: null, minDeg: -25, maxDeg: 25, lengthM: 0.18, side: 'C' },
    { name: 'head', parent: 'chest', pos: [0, 0.02, 0.18], rollDeg: 0, hingeAxis: null, minDeg: -40, maxDeg: 40, lengthM: 0.10, side: 'C' },
    ...spiderLegBones('FL', 'L', [-0.18, -0.02, 0.16], [-0.22, -0.12, 0.06], [-0.14, -0.18, 0.02]),
    ...spiderLegBones('FR', 'R', [0.18, -0.02, 0.16], [0.22, -0.12, 0.06], [0.14, -0.18, 0.02]),
    ...spiderLegBones('ML', 'L', [-0.20, -0.02, 0.0], [-0.24, -0.12, 0.0], [-0.16, -0.18, 0.0]),
    ...spiderLegBones('MR', 'R', [0.20, -0.02, 0.0], [0.24, -0.12, 0.0], [0.16, -0.18, 0.0]),
    ...spiderLegBones('BL', 'L', [-0.18, -0.02, -0.16], [-0.22, -0.12, -0.06], [-0.14, -0.18, -0.02]),
    ...spiderLegBones('BR', 'R', [0.18, -0.02, -0.16], [0.22, -0.12, -0.06], [0.14, -0.18, -0.02]),
  ],
  hinge: {
    knee: { axis: 'x', minDeg: -120, maxDeg: 120 },
    ankle: { axis: 'x', minDeg: -90, maxDeg: 90 },
  },
  proportions: { headRatio: 0.22, armRatio: 0, legRatio: 1.07, torsoRatio: 0.89 },
  ikChains: {
    leg_FL: { root: 'chest', mid: 'leg_FL', end: 'leg_FL_mid', effector: 'leg_FL_tip', pole: [-0.45, 0.2, 0.3] },
    leg_FR: { root: 'chest', mid: 'leg_FR', end: 'leg_FR_mid', effector: 'leg_FR_tip', pole: [0.45, 0.2, 0.3] },
    leg_ML: { root: 'chest', mid: 'leg_ML', end: 'leg_ML_mid', effector: 'leg_ML_tip', pole: [-0.5, 0.2, 0.0] },
    leg_MR: { root: 'chest', mid: 'leg_MR', end: 'leg_MR_mid', effector: 'leg_MR_tip', pole: [0.5, 0.2, 0.0] },
    leg_BL: { root: 'chest', mid: 'leg_BL', end: 'leg_BL_mid', effector: 'leg_BL_tip', pole: [-0.45, 0.2, -0.3] },
    leg_BR: { root: 'chest', mid: 'leg_BR', end: 'leg_BR_mid', effector: 'leg_BR_tip', pole: [0.45, 0.2, -0.3] },
  },
  clips: ['Idle', 'Walk', 'Attack'],
};

// ---- API chung cho file 06 ----
export const NONHUMAN_PROFILES = {
  chibi: CHIBI_PROFILE,
  reptile: REPTILE_PROFILE,
  spider: SPIDER_PROFILE,
};

export function getNonhumanProfile(id) {
  if (typeof id !== 'string' || !(id in NONHUMAN_PROFILES)) {
    throw new Error(`getNonhumanProfile: id không hợp lệ: ${String(id)} (chibi | reptile | spider)`);
  }
  return clone(NONHUMAN_PROFILES[id]);
}

export function getChibiProfile() { return clone(CHIBI_PROFILE); }
export function getReptileProfile() { return clone(REPTILE_PROFILE); }
export function getSpiderProfile() { return clone(SPIDER_PROFILE); }

export function boneMap(profile) {
  if (!profile || typeof profile !== 'object' || !Array.isArray(profile.bones)) {
    throw new Error('boneMap: cần truyền 1 profile hợp lệ');
  }
  return makeBoneMap(profile);
}

export function validateProfile(profile) {
  return validateProfileData(profile);
}

export function validateAll() {
  const results = {};
  let ok = true;
  for (const [id, p] of Object.entries(NONHUMAN_PROFILES)) {
    results[id] = validateProfileData(p);
    if (!results[id].ok) ok = false;
  }
  return { ok, results };
}
