/**
 * RIGA 2.0 — 05-profiles-monster.js
 * Trách nhiệm: PROFILE monster cao 2.4 m theo schema CONTRACT: tay dài,
 * 4 tay (2 cặp), sừng, đuôi dài 4 đốt, cánh (tùy chọn).
 * Giới hạn thật:
 * - Profile DỮ LIỆU thuần, không skin weight, không mesh.
 * - Y lên, mặt hướng +Z, gốc mặt đất; T-pose tay ngang 90° (cả 2 cặp tay).
 * - Cánh wing_L/R là xương tùy chọn: có trong bones nhưng clip không bắt
 *   buộc phải keyframe chúng; module clip có thể bỏ qua nếu muốn.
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

// ---- PROFILE monster ----
// Chiều cao danh nghĩa 2.4 m (đỉnh đầu, chưa tính sừng):
// hips 1.15 + spine 0.22 + chest 0.28 + neck 0.20 + head 0.14 + head len 0.30 = 2.29;
// sừng dài 0.35 vươn chéo lên, đỉnh sừng ≈ 2.5 m.
// Tay chính dài: upper 0.50 + lower 0.45 + hand 0.25 = 1.20 m (armRatio 0.50).
// Tay phụ (cặp dưới, gắn thấp hơn ở chest): 0.42 + 0.38 + 0.22 = 1.02 m.
// Chân: khớp hông 1.10 − 0.52 − 0.52 = cổ chân 0.06.
export const PROFILE = {
  id: 'monster',
  kind: 'monster',
  label: 'Monster (4 arms, horns, wings)',
  heightM: 2.4,
  legCount: 2,
  armCount: 4,
  bones: [
    { name: 'hips', parent: null, pos: [0, 1.15, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.22, side: 'C' },
    { name: 'spine', parent: 'hips', pos: [0, 0.22, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.28, side: 'C' },
    { name: 'chest', parent: 'spine', pos: [0, 0.28, 0], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.20, side: 'C' },
    { name: 'neck', parent: 'chest', pos: [0, 0.20, 0], rollDeg: 0, hingeAxis: null, minDeg: -45, maxDeg: 45, lengthM: 0.14, side: 'C' },
    { name: 'head', parent: 'neck', pos: [0, 0.14, 0], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.30, side: 'C' },
    { name: 'jaw', parent: 'head', pos: [0, -0.08, 0.16], rollDeg: 0, hingeAxis: 'x', minDeg: -40, maxDeg: 5, lengthM: 0.16, side: 'C' },
    { name: 'horn_L', parent: 'head', pos: [-0.12, 0.22, -0.02], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.35, side: 'L' },
    { name: 'horn_R', parent: 'head', pos: [0.12, 0.22, -0.02], rollDeg: 0, hingeAxis: null, minDeg: -30, maxDeg: 30, lengthM: 0.35, side: 'R' },
    // Cánh (tùy chọn): gắn sau lưng ở chest, vươn ngang ra sau.
    { name: 'wing_L', parent: 'chest', pos: [-0.20, 0.10, -0.18], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.90, side: 'L' },
    { name: 'wing_R', parent: 'chest', pos: [0.20, 0.10, -0.18], rollDeg: 0, hingeAxis: null, minDeg: -90, maxDeg: 90, lengthM: 0.90, side: 'R' },
    // Đuôi dài 4 đốt từ hông về −Z.
    { name: 'tail_1', parent: 'hips', pos: [0, 0.05, -0.28], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.40, side: 'C' },
    { name: 'tail_2', parent: 'tail_1', pos: [0, 0.02, -0.40], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.38, side: 'C' },
    { name: 'tail_3', parent: 'tail_2', pos: [0, 0, -0.38], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.34, side: 'C' },
    { name: 'tail_4', parent: 'tail_3', pos: [0, -0.02, -0.34], rollDeg: 0, hingeAxis: null, minDeg: -60, maxDeg: 60, lengthM: 0.30, side: 'C' },
    // Cặp tay chính (trên).
    { name: 'shoulder_L', parent: 'chest', pos: [-0.30, 0.14, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.08, side: 'L' },
    { name: 'upperArm_L', parent: 'shoulder_L', pos: [-0.50, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.50, side: 'L' },
    { name: 'lowerArm_L', parent: 'upperArm_L', pos: [-0.45, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: 0, maxDeg: 150, lengthM: 0.45, side: 'L' },
    { name: 'hand_L', parent: 'lowerArm_L', pos: [-0.25, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -80, maxDeg: 80, lengthM: 0.25, side: 'L' },
    { name: 'shoulder_R', parent: 'chest', pos: [0.30, 0.14, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.08, side: 'R' },
    { name: 'upperArm_R', parent: 'shoulder_R', pos: [0.50, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.50, side: 'R' },
    { name: 'lowerArm_R', parent: 'upperArm_R', pos: [0.45, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: -150, maxDeg: 0, lengthM: 0.45, side: 'R' },
    { name: 'hand_R', parent: 'lowerArm_R', pos: [0.25, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -80, maxDeg: 80, lengthM: 0.25, side: 'R' },
    // Cặp tay phụ (dưới, gắn thấp hơn ở chest).
    { name: 'shoulder2_L', parent: 'chest', pos: [-0.28, -0.06, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.07, side: 'L' },
    { name: 'upperArm2_L', parent: 'shoulder2_L', pos: [-0.42, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.42, side: 'L' },
    { name: 'lowerArm2_L', parent: 'upperArm2_L', pos: [-0.38, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: 0, maxDeg: 150, lengthM: 0.38, side: 'L' },
    { name: 'hand2_L', parent: 'lowerArm2_L', pos: [-0.22, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -80, maxDeg: 80, lengthM: 0.22, side: 'L' },
    { name: 'shoulder2_R', parent: 'chest', pos: [0.28, -0.06, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.07, side: 'R' },
    { name: 'upperArm2_R', parent: 'shoulder2_R', pos: [0.42, 0, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.42, side: 'R' },
    { name: 'lowerArm2_R', parent: 'upperArm2_R', pos: [0.38, 0, 0], rollDeg: 0, hingeAxis: 'z', minDeg: -150, maxDeg: 0, lengthM: 0.38, side: 'R' },
    { name: 'hand2_R', parent: 'lowerArm2_R', pos: [0.22, 0, 0], rollDeg: 0, hingeAxis: 'x', minDeg: -80, maxDeg: 80, lengthM: 0.22, side: 'R' },
    // Chân.
    { name: 'upperLeg_L', parent: 'hips', pos: [-0.16, -0.05, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.52, side: 'L' },
    { name: 'lowerLeg_L', parent: 'upperLeg_L', pos: [0, -0.52, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 140, lengthM: 0.52, side: 'L' },
    { name: 'foot_L', parent: 'lowerLeg_L', pos: [0, -0.52, 0.08], rollDeg: 0, hingeAxis: 'x', minDeg: -50, maxDeg: 50, lengthM: 0.20, side: 'L' },
    { name: 'toe_L', parent: 'foot_L', pos: [0, -0.02, 0.18], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.14, side: 'L' },
    { name: 'upperLeg_R', parent: 'hips', pos: [0.16, -0.05, 0], rollDeg: 0, hingeAxis: null, minDeg: -120, maxDeg: 120, lengthM: 0.52, side: 'R' },
    { name: 'lowerLeg_R', parent: 'upperLeg_R', pos: [0, -0.52, 0], rollDeg: 0, hingeAxis: 'x', minDeg: 0, maxDeg: 140, lengthM: 0.52, side: 'R' },
    { name: 'foot_R', parent: 'lowerLeg_R', pos: [0, -0.52, 0.08], rollDeg: 0, hingeAxis: 'x', minDeg: -50, maxDeg: 50, lengthM: 0.20, side: 'R' },
    { name: 'toe_R', parent: 'foot_R', pos: [0, -0.02, 0.18], rollDeg: 0, hingeAxis: 'x', minDeg: -30, maxDeg: 50, lengthM: 0.14, side: 'R' },
  ],
  hinge: {
    elbow: { axis: 'z', minDeg: 0, maxDeg: 150 },
    knee: { axis: 'x', minDeg: 0, maxDeg: 140 },
    wrist: { axis: 'x', minDeg: -80, maxDeg: 80 },
    ankle: { axis: 'x', minDeg: -50, maxDeg: 50 },
  },
  proportions: { headRatio: 0.13, armRatio: 0.50, legRatio: 0.46, torsoRatio: 0.29 },
  ikChains: {
    arm_L: { root: 'shoulder_L', mid: 'upperArm_L', end: 'lowerArm_L', effector: 'hand_L', pole: [-0.9, 1.6, -0.6] },
    arm_R: { root: 'shoulder_R', mid: 'upperArm_R', end: 'lowerArm_R', effector: 'hand_R', pole: [0.9, 1.6, -0.6] },
    arm2_L: { root: 'shoulder2_L', mid: 'upperArm2_L', end: 'lowerArm2_L', effector: 'hand2_L', pole: [-0.8, 1.2, -0.5] },
    arm2_R: { root: 'shoulder2_R', mid: 'upperArm2_R', end: 'lowerArm2_R', effector: 'hand2_R', pole: [0.8, 1.2, -0.5] },
    leg_L: { root: 'hips', mid: 'upperLeg_L', end: 'lowerLeg_L', effector: 'foot_L', pole: [-0.2, 0.55, 0.7] },
    leg_R: { root: 'hips', mid: 'upperLeg_R', end: 'lowerLeg_R', effector: 'foot_R', pole: [0.2, 0.55, 0.7] },
    tail: { root: 'hips', mid: 'tail_1', end: 'tail_2', effector: 'tail_4', pole: [0, 1.4, -1.6] },
  },
  clips: ['Idle', 'Walk', 'Run', 'Attack', 'Slam', 'Roar', 'TailSwipe', 'Hurt', 'Death'],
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
