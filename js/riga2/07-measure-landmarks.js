// 07-measure-landmarks.js — RIGA 2.0 (nhom B)
// Lam gi: uoc luong landmark khop (vai, khuyu, co tay, hong, goi, co chan...)
//   tu bounding box tong + bounding box tung part (head/torso/arm_L/leg_L...).
// Gioi han:
//   - Chi lam viec tren bounding box, KHONG doc mesh that (khong vertices,
//     khong skin, khong weight). Vi tri khop la uoc luong hinh hoc.
//   - Part thieu thi suy ra tu bounding box tong + ti le profile mac dinh
//     (human, CONTRACT proportions) va ghi warning + confidence thap.
//   - He toa do: Y len, mat dat y = min.y, nhan vat quay mat +Z,
//     trai (L) o phia -X, phai (R) o phia +X. Don vi met, do.
//     QUY UOC DUY NHAT (khop profile 03-06: shoulder_L/upperArm_L/... deu
//     co pos.x < 0, pole arm_L/leg_L co x < 0): _L LUON o -X, _R LUON o +X.
//     Moi suy luan trai/phai trong file nay deu qua sideSign() — khong
//     hard-code dau +/- o tung cho nua (bug cu: suy _L o +X khi thieu
//     part box, nguoc profile; sua goc 2026-12-02, RIGA 2.2 nhom C).
//   - Khong DOM, khong import three, toan thuan, ES module.

const DEFAULT_PROPORTIONS = Object.freeze({
  headRatio: 0.13, // chieu cao dau / chieu cao tong
  torsoRatio: 0.30, // than (hong -> vai) / chieu cao tong
  legRatio: 0.53, // chan (dat -> hong) / chieu cao tong
  armRatio: 0.44, // tay (vai -> co tay) / chieu cao tong
});

function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(n));
}
function isBox(b) {
  return b && isVec3(b.min) && isVec3(b.max);
}
function boxCenter(b) {
  return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
}
function boxSize(b) {
  return [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
}
function clamp01(x) { return Math.min(1, Math.max(0, x)); }

// Quy uoc trai/phai DUY NHAT cua module 07 (khop profile 03-06):
// _L o -X, _R o +X. Moi cho suy luan phia deu goi ham nay.
export const SIDE_SIGN = Object.freeze({ L: -1, R: 1 });
export function sideSign(side) {
  if (side === 'L') return -1;
  if (side === 'R') return 1;
  throw new Error(`sideSign: side phai la 'L' hoac 'R', nhan duoc ${String(side)}`);
}

// Part box do that nam sai phia so voi ten cua no (vd arm_L nhung box
// o +X) thi tra warning; tra null khi dung phia hoac lech qua nho (< 2 cm).
// Chi dung de canh bao — vi tri do that van giu nguyen, khong doi ten.
function partSideWarning(partKey, box, torsoCenter, side) {
  const c = boxCenter(box);
  const dx = c[0] - torsoCenter[0];
  if (Math.abs(dx) < 0.02) return null;
  if (dx * sideSign(side) < 0) {
    return `part '${partKey}' nam o ${dx > 0 ? '+' : '-'}X, trai quy uoc _${side} o ${sideSign(side) < 0 ? '-' : '+'}X — kiem tra ten part (vi tri do that van giu nguyen)`;
  }
  return null;
}

function assertBounds(meshBounds) {
  if (!meshBounds || !isBox(meshBounds)) {
    throw new Error('measureLandmarks: meshBounds can co {min:[x,y,z], max:[x,y,z]} hop le');
  }
  if (meshBounds.max[1] <= meshBounds.min[1]) {
    throw new Error('measureLandmarks: chieu cao bounding box phai > 0');
  }
}

// Chieu cao (m) tu bounding box tong. Nhan meshBounds hoac so heightM.
export function estimateHeight(meshBounds) {
  if (typeof meshBounds === 'number') {
    if (!Number.isFinite(meshBounds) || meshBounds <= 0) throw new Error('estimateHeight: heightM phai > 0');
    return meshBounds;
  }
  assertBounds(meshBounds);
  return meshBounds.max[1] - meshBounds.min[1];
}

// Cac moc chieu cao suy ra tu ti le (khi khong co part do that).
// Moi ham nhan heightM (so) hoac meshBounds (object).
export function estimateShoulderY(input, proportions = DEFAULT_PROPORTIONS) {
  const h = estimateHeight(input);
  return h * (proportions.legRatio + proportions.torsoRatio); // 0.83 * H (human)
}
export function estimateHipY(input, proportions = DEFAULT_PROPORTIONS) {
  return estimateHeight(input) * proportions.legRatio; // 0.53 * H
}
export function estimateKneeY(input, proportions = DEFAULT_PROPORTIONS) {
  // Goi nam giua hong va co chan (~0.07*H); lay ~54% doan chan tu hong xuong.
  const h = estimateHeight(input);
  return h * proportions.legRatio * 0.54; // ~0.286 * H
}
export function estimateAnkleY(input) {
  return estimateHeight(input) * 0.07;
}
export function estimateElbowY(input, proportions = DEFAULT_PROPORTIONS) {
  // Tay buong doc than: khuyu o giua vai -> co tay.
  const h = estimateHeight(input);
  return h * (proportions.legRatio + proportions.torsoRatio - proportions.armRatio / 2);
}
// Re-export ti le mac dinh (de 08 va test dung chung, khong can hard-code lai).
export const PROPORTIONS = DEFAULT_PROPORTIONS;

// --- Suy khop tay/chan tu 1 part box ---------------------------------------
// Tra {shoulder|hip, mid, end}: dau gan than, giua, dau xa than.
// Truc dai nhat cua box la huong chi; dau nao gan tam than hon la goc chi.
function limbFromBox(box, torsoCenter, label) {
  const c = boxCenter(box);
  const size = boxSize(box);
  let axis = 0;
  if (size[1] >= size[0] && size[1] >= size[2]) axis = 1;
  else if (size[2] >= size[0] && size[2] >= size[1]) axis = 2;
  const half = size[axis] / 2;
  const e0 = [...c]; e0[axis] = c[axis] - half;
  const e1 = [...c]; e1[axis] = c[axis] + half;
  const d0 = Math.hypot(e0[0] - torsoCenter[0], e0[1] - torsoCenter[1], e0[2] - torsoCenter[2]);
  const d1 = Math.hypot(e1[0] - torsoCenter[0], e1[1] - torsoCenter[1], e1[2] - torsoCenter[2]);
  const near = d0 <= d1 ? e0 : e1; // goc chi (vai/hong)
  const far = d0 <= d1 ? e1 : e0; // ngon chi (co tay/co chan)
  const mid = [(near[0] + far[0]) / 2, (near[1] + far[1]) / 2, (near[2] + far[2]) / 2];
  return { near, mid, far, label };
}

function lm(pos, confidence, source) {
  return { pos: [...pos], confidence: clamp01(confidence), source };
}

/**
 * measureLandmarks(meshBounds) => {heightM, shoulderY, hipY, kneeY, elbowY,
 *   ankleY, centerX, centerZ, landmarks:{name:{pos,confidence,source}}, warnings[]}
 * meshBounds = {min, max, parts?: {head, torso, arm_L, arm_R, leg_L, leg_R, ...}}
 * Moi part (neu co) la {min, max}. Part thieu -> suy ra, confidence ~0.5-0.6.
 */
export function measureLandmarks(meshBounds) {
  assertBounds(meshBounds);
  const warnings = [];
  const { min, max } = meshBounds;
  const heightM = max[1] - min[1];
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const groundY = min[1];
  const p = DEFAULT_PROPORTIONS;
  const parts = (meshBounds.parts && typeof meshBounds.parts === 'object') ? meshBounds.parts : {};

  const has = (name) => isBox(parts[name]);
  for (const name of ['head', 'torso', 'arm_L', 'arm_R', 'leg_L', 'leg_R']) {
    if (parts[name] && !isBox(parts[name])) warnings.push(`part '${name}' khong hop le (thieu min/max) — bo qua, suy ra tu bbox tong`);
    else if (!parts[name]) warnings.push(`thieu part '${name}' — suy ra tu bounding box tong + ti le profile`);
  }

  // --- Moc chieu cao co ban (tu part that neu co, khong thi ti le) ---------
  let shoulderY = estimateShoulderY(heightM, p) + groundY;
  let hipY = estimateHipY(heightM, p) + groundY;
  let kneeY = estimateKneeY(heightM, p) + groundY;
  let ankleY = estimateAnkleY(heightM) + groundY;
  let elbowY = estimateElbowY(heightM, p) + groundY;
  let neckY = (1 - p.headRatio) * heightM + groundY;
  let headCenterY = (1 - p.headRatio / 2) * heightM + groundY;

  const landmarks = {};
  const torsoC = has('torso') ? boxCenter(parts.torso) : [cx, (shoulderY + hipY) / 2, cz];

  // --- Dau / co ------------------------------------------------------------
  if (has('head')) {
    const hc = boxCenter(parts.head);
    landmarks.headCenter = lm(hc, 0.95, 'measured:head');
    landmarks.headTop = lm([hc[0], parts.head.max[1], hc[2]], 0.95, 'measured:head');
    landmarks.neck = lm([hc[0], parts.head.min[1], hc[2]], 0.85, 'measured:head-bottom');
    neckY = parts.head.min[1];
    headCenterY = hc[1];
  } else {
    landmarks.headCenter = lm([cx, headCenterY, cz], 0.55, 'inferred:proportions');
    landmarks.headTop = lm([cx, max[1], cz], 0.6, 'inferred:bbox-top');
    landmarks.neck = lm([cx, neckY, cz], 0.55, 'inferred:proportions');
  }

  // --- Than ----------------------------------------------------------------
  if (has('torso')) {
    const tc = boxCenter(parts.torso);
    shoulderY = parts.torso.max[1];
    hipY = parts.torso.min[1];
    landmarks.chest = lm([tc[0], shoulderY - (shoulderY - hipY) * 0.25, tc[2]], 0.9, 'measured:torso');
    landmarks.spine = lm(tc, 0.9, 'measured:torso');
    landmarks.shoulderCenter = lm([tc[0], shoulderY, tc[2]], 0.85, 'measured:torso-top');
  } else {
    landmarks.chest = lm([cx, shoulderY - (shoulderY - hipY) * 0.25, cz], 0.55, 'inferred:proportions');
    landmarks.spine = lm([cx, (shoulderY + hipY) / 2, cz], 0.55, 'inferred:proportions');
    landmarks.shoulderCenter = lm([cx, shoulderY, cz], 0.55, 'inferred:proportions');
  }
  landmarks.hipsCenter = lm([torsoC[0], hipY, torsoC[2]], has('torso') ? 0.9 : 0.55, has('torso') ? 'measured:torso-bottom' : 'inferred:proportions');
  landmarks.hipCenter = landmarks.hipsCenter; // alias, cung diem

  // --- Tay -----------------------------------------------------------------
  const torsoHalfW = has('torso') ? boxSize(parts.torso)[0] / 2 : (max[0] - min[0]) * 0.18;
  for (const side of ['L', 'R']) {
    const sign = sideSign(side); // _L o -X, _R o +X (quy uoc profile 03-06)
    const key = `arm_${side}`;
    if (has(key)) {
      const w = partSideWarning(key, parts[key], torsoC, side);
      if (w) warnings.push(w);
      const seg = limbFromBox(parts[key], torsoC, key);
      landmarks[`shoulder_${side}`] = lm(seg.near, 0.9, `measured:${key}`);
      landmarks[`elbow_${side}`] = lm(seg.mid, 0.85, `measured:${key}-mid`);
      landmarks[`wrist_${side}`] = lm(seg.far, 0.9, `measured:${key}`);
      landmarks[`hand_${side}`] = lm(seg.far, 0.8, `measured:${key}-end`);
      if (side === 'L') elbowY = seg.mid[1];
    } else {
      // T-pose suy ra: vai o mep than, khuyu giua doan tay ngang, co tay o xa.
      const armLen = p.armRatio * heightM;
      const sx = cx + sign * torsoHalfW * 0.9;
      landmarks[`shoulder_${side}`] = lm([sx, shoulderY, cz], 0.6, 'inferred:torso-edge');
      landmarks[`elbow_${side}`] = lm([sx + sign * armLen / 2, shoulderY, cz], 0.5, 'inferred:proportions');
      landmarks[`wrist_${side}`] = lm([sx + sign * armLen, shoulderY, cz], 0.5, 'inferred:proportions');
      landmarks[`hand_${side}`] = lm([sx + sign * armLen, shoulderY, cz], 0.5, 'inferred:proportions');
    }
  }

  // --- Chan ----------------------------------------------------------------
  const legHalfSpread = (max[0] - min[0]) * 0.09;
  for (const side of ['L', 'R']) {
    const sign = sideSign(side); // _L o -X, _R o +X (quy uoc profile 03-06)
    const key = `leg_${side}`;
    if (has(key)) {
      const w = partSideWarning(key, parts[key], torsoC, side);
      if (w) warnings.push(w);
      const seg = limbFromBox(parts[key], torsoC, key);
      landmarks[`hip_${side}`] = lm(seg.near, 0.9, `measured:${key}`);
      landmarks[`knee_${side}`] = lm(seg.mid, 0.85, `measured:${key}-mid`);
      landmarks[`ankle_${side}`] = lm(seg.far, 0.9, `measured:${key}`);
      const footLen = Math.max(0.08, heightM * 0.09);
      const foot = [seg.far[0], groundY + 0.03 * heightM, seg.far[2] + footLen * 0.6];
      landmarks[`foot_${side}`] = lm(foot, 0.75, `measured:${key}-forward`);
      landmarks[`toe_${side}`] = lm([foot[0], foot[1], foot[2] + footLen * 0.4], 0.6, `inferred:foot-forward`);
      if (side === 'L') { kneeY = seg.mid[1]; ankleY = seg.far[1]; hipY = Math.max(hipY, seg.near[1]); }
    } else {
      const hx = cx + sign * legHalfSpread;
      const footLen = heightM * 0.09;
      landmarks[`hip_${side}`] = lm([hx, hipY, cz], 0.6, 'inferred:proportions');
      landmarks[`knee_${side}`] = lm([hx, kneeY, cz], 0.5, 'inferred:proportions');
      landmarks[`ankle_${side}`] = lm([hx, ankleY, cz], 0.5, 'inferred:proportions');
      landmarks[`foot_${side}`] = lm([hx, groundY + 0.03 * heightM, cz + footLen * 0.6], 0.5, 'inferred:proportions');
      landmarks[`toe_${side}`] = lm([hx, groundY + 0.03 * heightM, cz + footLen], 0.45, 'inferred:proportions');
    }
  }

  // Neck neu torso co ma head khong: lay dinh torso.
  if (!landmarks.neck || landmarks.neck.source.startsWith('inferred')) {
    if (has('torso')) {
      landmarks.neck = lm([torsoC[0], parts.torso.max[1] + (headCenterY - parts.torso.max[1]) * 0.15, torsoC[2]], 0.7, 'measured:torso-top');
    }
  }

  return {
    heightM, shoulderY, hipY, kneeY, elbowY, ankleY,
    centerX: cx, centerZ: cz, groundY,
    proportions: { ...p },
    landmarks, warnings,
  };
}

// Ban do xuong -> landmark (dung chung cho 08).
export const BONE_LANDMARK_MAP = Object.freeze({
  hips: 'hipsCenter', spine: 'spine', chest: 'chest', neck: 'neck', head: 'headCenter',
  shoulder_L: 'shoulder_L', shoulder_R: 'shoulder_R',
  upperArm_L: 'shoulder_L', upperArm_R: 'shoulder_R',
  lowerArm_L: 'elbow_L', lowerArm_R: 'elbow_R',
  hand_L: 'wrist_L', hand_R: 'wrist_R',
  upperLeg_L: 'hip_L', upperLeg_R: 'hip_R',
  lowerLeg_L: 'knee_L', lowerLeg_R: 'knee_R',
  foot_L: 'ankle_L', foot_R: 'ankle_R',
  toe_L: 'foot_L', toe_R: 'foot_R',
});

function landmarkPos(landmarks, name) {
  if (!landmarks) return null;
  const dict = landmarks.landmarks || landmarks; // nhan ca ket qua measure lan dict tran
  const e = dict[name];
  if (!e) return null;
  return Array.isArray(e) ? e : e.pos;
}

// --- Do bbox tu vertex that (them o RIGA 2.4, muc 198) ----------------------
// Tinh {min, max, vertexCount} tu mang vertex [x0,y0,z0, x1,y1,z1, ...]
// (Float32Array hoac Array so) de nap vao measureLandmarks() khi khong co
// bbox san. CHI THEM HAM MOI — khong doi chu ky / hanh vi cua ham cu nao.
// Module 72 dung ham nay de lay bbox truoc khi do chi tiet tu vertex.
export function boundsFromVertices(positions) {
  const n = Math.floor((positions ? positions.length : 0) / 3);
  if (!positions || positions.length < 3 || n < 1) {
    throw new Error('boundsFromVertices: can it nhat 1 vertex (3 so)');
  }
  const mn = [Infinity, Infinity, Infinity];
  const mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) {
      const v = positions[i * 3 + k];
      if (!Number.isFinite(v)) throw new Error('boundsFromVertices: vertex chua so khong hop le (NaN/Infinity)');
      if (v < mn[k]) mn[k] = v;
      if (v > mx[k]) mx[k] = v;
    }
  }
  if (mx[1] <= mn[1]) throw new Error('boundsFromVertices: chieu cao mesh phai > 0');
  return { min: mn, max: mx, vertexCount: n };
}

export function suggestBonePositions(profile, landmarks) {
  if (!profile || !Array.isArray(profile.bones)) {
    throw new Error('suggestBonePositions: profile can co bones[]');
  }
  const measuredH = landmarks && typeof landmarks.heightM === 'number' ? landmarks.heightM : null;
  const scale = measuredH && profile.heightM ? measuredH / profile.heightM : 1;
  const out = {};
  for (const bone of profile.bones) {
    const lmName = BONE_LANDMARK_MAP[bone.name];
    const pos = lmName ? landmarkPos(landmarks, lmName) : null;
    if (pos) {
      out[bone.name] = [...pos];
    } else {
      // Fallback: vi tri profile, scale ve chieu cao do duoc (neu biet).
      const base = Array.isArray(bone.pos) ? bone.pos : [0, 0, 0];
      out[bone.name] = scale === 1 ? [...base] : [base[0] * scale, base[1] * scale, base[2] * scale];
    }
  }
  return out;
}
