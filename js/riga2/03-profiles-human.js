/**
 * RIGA 2.0 — 03-profiles-human.js
 * Trách nhiệm: PROFILE human 1.8 m theo schema CONTRACT (xương, hinge,
 * tỉ lệ, ikChains tay/chân, danh sách clip procedural).
 * Giới hạn thật:
 * - Đây là profile DỮ LIỆU thuần (tọa độ + giới hạn), không phải rig thật:
 *   không có skin weight, không có mesh; demo rig rigid-segment như riga1.
 * - Tọa độ Y lên, mặt hướng +Z, gốc mặt đất; hips.y ≈ chiều dài chân (0.92 m).
 * - T-pose: tay ngang 90° (upperArm/lowerArm/hand nằm ngang theo ±X).
 * - Clip chỉ là TÊN trong danh sách; hàm build clip thật ở module 13–17.
 * - Hinge limit là giới hạn gập sinh lý ước lượng, không phải đo thật trên người.
 */

// ---- Validator dùng chung cho mọi profile (03–06) ----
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

// ---- PROFILE human ----
// Chiều cao danh nghĩa 1.8 m. Kiểm tra cộng dồn trục Y:
// hips 0.92 + spine 0.16 + chest 0.21 + neck 0.16 + head 0.11 + head len 0.24 = 1.80.
// Chân: khớp hông 0.87 (= 0.92 − 0.05) − upperLeg 0.42 − lowerLeg 0.42 = cổ chân 0.03.
// Tay: vai 1.41 m, upper 0.30 + lower 0.28 + hand 0.18 = 0.76 m (armRatio 0.42).
export const PROFILE = {
  id: 'human',
  kind: 'human',
  label: 'Human',
  heightM: 1.8,
  legCount: 2,
  armCount: 2,
  bones: [
    { name: 'hips', parent: null, pos: [0, 0.92, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.16, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.16, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.21, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.21, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.16, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.16, 0], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.11, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.11, 0], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.24, side: 'C' },
    { name: 'shoulder_L', parent: 'chest', pos: [-0.23, 0.12, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.06, side: 'L' },
    { name: 'upperArm_L', parent: 'shoulder_L', pos: [-0.30, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.30, side: 'L' },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.28, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: 0, maxDeg: 145, lengthM: 0.28, side: 'L' },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.18, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -70, maxDeg: 70, lengthM: 0.18, side: 'L' },
    { name: 'shoulder_R', parent: 'chest', pos: [0.23, 0.12, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.06, side: 'R' },
    { name: 'upperArm_R', parent: 'shoulder_R', pos: [0.30, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.30, side: 'R' },
    { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.28, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: -145, maxDeg: 0, lengthM: 0.28, side: 'R' },
    { name: 'hand_R', parent: 'lowerArm_R', pos: [0.18, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -70, maxDeg: 70, lengthM: 0.18, side: 'R' },
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.11, -0.05, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.42, side: 'L' },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [0, -0.42, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 135, lengthM: 0.42, side: 'L' },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [0, -0.42, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.14, side: 'L' },
    { name: 'toe_L', parent: 'foot_L', pos: [0, -0.01, 0.12], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.10, side: 'L' },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.11, -0.05, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.42, side: 'R' },
    { name: 'lowerLeg_R', parent: 'upperLeg_R', pos: [0, -0.42, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 135, lengthM: 0.42, side: 'R' },
    { name: 'foot_R', parent: 'lowerLeg_R', pos: [0, -0.42, 0.05], rollDeg: 0, hingeAxis: 'x', minDeg: -45, maxDeg: 45, lengthM: 0.14, side: 'R' },
    { name: 'toe_R', parent: 'foot_R', pos: [0, -0.01, 0.12], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.10, side: 'R' },
  ],
  hinge: {
    elbow: { axis: 'z', minDeg: 0, maxDeg: 145 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 135 },
    wrist: { axis: 'x', minDeg: -70, maxDeg: 70 },
    ankle: { axis: 'x', minDeg: -45, maxDeg: 45 },
  },
  proportions: { headRatio: 0.13, armRatio: 0.42, legRatio: 0.48, torsoRatio: 0.29 },
  ikChains: {
    arm_L: { root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', effector: 'hand_L', pole: [-0.6, 1.1, -0.4] },
    arm_R: { root: 'shoulder_R', mid: 'upperArm_R', end: 'lowerArm_R', effector: 'hand_R', pole: [0.6, 1.1, -0.4] },
    leg_L: { root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', effector: 'foot_L', pole: [-0.15, 0.45, 0.5] },
    leg_R: { root: 'hips', mid: 'upperLeg_R', end: 'lowerLeg_R', effector: 'foot_R', pole: [0.15, 0.45, 0.5] },
  },
  clips: ['Idle', 'Walk', 'Run', 'Attack', 'Jump', 'Hurt', 'Death', 'Thrust', 'Slash'],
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
