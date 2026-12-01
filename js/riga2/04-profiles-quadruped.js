/**
 * RIGA 2.0 — 04-profiles-quadruped.js
 * Trách nhiệm: PROFILE quadruped (sói/thú 4 chân) theo schema CONTRACT.
 * Giới hạn thật:
 * - Profile DỮ LIỆU thuần, không skin weight, không mesh.
 * - Y lên, mặt hướng +Z, gốc mặt đất; thân nằm ngang (cột sống dọc +Z),
 *   vai cao ~0.9 m. Chân trước gập NGƯỢC chân sau: khuỷu trước gập về
 *   phía sau (minDeg âm), gối sau gập về phía trước (minDeg 0, maxDeg dương)
 *   — xem hinge.elbowFront / hinge.kneeHind.
 * - Clip chỉ là TÊN; hàm build clip thật ở module 13–17.
 * - Hinge limit là ước lượng sinh lý, không đo thật trên thú.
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

// ---- PROFILE quadruped (sói) ----
// Vai cao ~0.9 m: chest y = 0.85 + 0.05 + 0.03 = 0.93; khớp vai trước
// 0.93 − 0.05 = 0.88; 0.88 − 0.45 (upper) − 0.40 (lower) = bàn chân 0.03.
// Chiều dài thân: hips z −0.45 -> head z +0.35+0.25+0.20 ≈ +0.80 (dài ~1.25 m).
export const PROFILE = {
  id: 'quadruped',
  kind: 'quadruped',
  label: 'Quadruped (Wolf)',
  heightM: 0.9, // chiều cao vai, không phải chiều cao đầu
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
    // Đuôi: từ hông đi ngược về −Z, 3 đốt.
    { name: 'tail_1', parent: 'hips', pos: [0, 0.05, -0.30], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.28, side: 'C' },
    { name: 'tail_2', parent: 'tail_1', pos: [0, 0.02, -0.28], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.26, side: 'C' },
    { name: 'tail_3', parent: 'tail_2', pos: [0, 0, -0.26], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.22, side: 'C' },
    // Chân trước: khuỷu gập NGƯỢC (về phía sau, minDeg âm).
    { name: 'frontUpperLeg_L', parent: 'chest', pos: [-0.16, -0.05, 0.12], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.45, side: 'L' },
    { name: 'frontLowerLeg_L', parent: 'frontUpperLeg_L', pos: [0, -0.45, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -130, maxDeg: 0, lengthM: 0.40, side: 'L' },
    { name: 'frontFoot_L', parent: 'frontLowerLeg_L', pos: [0, -0.40, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.10, side: 'L' },
    { name: 'frontUpperLeg_R', parent: 'chest', pos: [0.16, -0.05, 0.12], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.45, side: 'R' },
    { name: 'frontLowerLeg_R', parent: 'frontUpperLeg_R', pos: [0, -0.45, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -130, maxDeg: 0, lengthM: 0.40, side: 'R' },
    { name: 'frontFoot_R', parent: 'frontLowerLeg_R', pos: [0, -0.40, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.10, side: 'R' },
    // Chân sau: gối gập về phía trước (minDeg 0, maxDeg dương) — ngược chân trước.
    { name: 'hindUpperLeg_L', parent: 'hips', pos: [-0.16, -0.05, -0.08], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.45, side: 'L' },
    { name: 'hindLowerLeg_L', parent: 'hindUpperLeg_L', pos: [0, -0.45, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 130, lengthM: 0.40, side: 'L' },
    { name: 'hindFoot_L', parent: 'hindLowerLeg_L', pos: [0, -0.40, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.10, side: 'L' },
    { name: 'hindUpperLeg_R', parent: 'hips', pos: [0.16, -0.05, -0.08], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.45, side: 'R' },
    { name: 'hindLowerLeg_R', parent: 'hindUpperLeg_R', pos: [0, -0.45, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 130, lengthM: 0.40, side: 'R' },
    { name: 'hindFoot_R', parent: 'hindLowerLeg_R', pos: [0, -0.40, 0.06], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.10, side: 'R' },
  ],
  hinge: {
    // Chân trước gập ngược chân sau — dấu min/max đối nhau là có chủ ý.
    elbowFront: { axis: 'x', minDeg: -130, maxDeg: 0 },
    kneeHind: { axis: 'x', minDeg: 0, maxDeg: 130 },
    wrist: { axis: 'x', minDeg: -45, maxDeg: 45 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
    // Alias theo tên CONTRACT để module khác tra cứu chung được:
    elbow: { axis: 'x', minDeg: -130, maxDeg: 0 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 130 },
  },
  proportions: { headRatio: 0.22, armRatio: 0, legRatio: 0.94, torsoRatio: 0.78 },
  ikChains: {
    leg_FL: { root: 'chest', mid: 'frontUpperLeg_L', end: 'frontLowerLeg_L', effector: 'frontFoot_L', pole: [-0.25, 0.45, 0.45] },
    leg_FR: { root: 'chest', mid: 'frontUpperLeg_R', end: 'frontLowerLeg_R', effector: 'frontFoot_R', pole: [0.25, 0.45, 0.45] },
    leg_BL: { root: 'hips', mid: 'hindUpperLeg_L', end: 'hindLowerLeg_L', effector: 'hindFoot_L', pole: [-0.25, 0.45, -0.75] },
    leg_BR: { root: 'hips', mid: 'hindUpperLeg_R', end: 'hindLowerLeg_R', effector: 'hindFoot_R', pole: [0.25, 0.45, -0.75] },
    tail: { root: 'hips', mid: 'tail_1', end: 'tail_2', effector: 'tail_3', pole: [0, 1.1, -1.2] },
  },
  clips: ['Idle', 'Walk', 'Run', 'Gallop', 'Pounce', 'Hurt', 'Death'],
};

export function getProfile() {
  return JSON.parse(JSON.stringify(PROFILE));
}

export function boneMap() {
  const map = {};
  for (const b of PROFILE.bones) map[b.name] = b;
  return map;
}

export function validateProfile() {
  return validateProfileData(PROFILE);
}
